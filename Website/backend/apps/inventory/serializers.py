import re

from django.db import transaction
from rest_framework import serializers

from apps.core.models import Company

from .models import (
    InventoryMovement,
    Product,
    ProductCategory,
    ProductVariant,
    RawMaterial,
    ShipmentBatch,
    ShipmentItem,
    StockLocation,
)


def _rate(context):
    company = context.get("company")
    if company is None:
        company = Company.objects.get_solo()
        context["company"] = company
    return company.sar_to_pkr_rate


class ProductCategorySerializer(serializers.ModelSerializer):
    product_count = serializers.SerializerMethodField()

    class Meta:
        model = ProductCategory
        fields = ("id", "name", "description", "icon", "display_order", "product_count", "is_active", "created_at")
        read_only_fields = ("id", "is_active", "created_at")

    def get_product_count(self, obj):
        return obj.products.filter(is_active=True).count()

    def validate_name(self, value):
        value = value.strip()
        qs = ProductCategory.objects.filter(name__iexact=value)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("A category with this name already exists.")
        return value


class ProductVariantSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    effective_price = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    stock_quantity = serializers.IntegerField(read_only=True)

    class Meta:
        model = ProductVariant
        fields = (
            "id", "product", "product_name", "size", "color", "color_hex", "shoe_model", "sku", "barcode",
            "stock_pk", "stock_transit", "stock_ksa", "stock_quantity",
            "price_override", "effective_price", "is_active", "created_at",
        )
        # Stock can only change through stock adjustments, production, shipments and sales.
        read_only_fields = ("id", "sku", "stock_pk", "stock_transit", "stock_ksa", "is_active", "created_at")

    def validate_color_hex(self, value):
        if value and not re.fullmatch(r"#[0-9A-Fa-f]{6}", value):
            raise serializers.ValidationError("Use a hex colour such as #1A2B3C.")
        return value

    def validate(self, attrs):
        product = attrs.get("product") or getattr(self.instance, "product", None)
        if product is not None and not product.is_active:
            raise serializers.ValidationError({"product": "This product is archived."})
        key = {
            "product": product,
            "size": attrs.get("size", getattr(self.instance, "size", None)),
            "color": attrs.get("color", getattr(self.instance, "color", None)),
            "shoe_model": attrs.get("shoe_model", getattr(self.instance, "shoe_model", "")),
        }
        qs = ProductVariant.objects.filter(**key)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("This size / colour / model combination already exists for the product.")
        return attrs


class VariantInlineSerializer(serializers.ModelSerializer):
    effective_price = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    stock_quantity = serializers.IntegerField(read_only=True)

    class Meta:
        model = ProductVariant
        fields = (
            "id", "size", "color", "color_hex", "shoe_model", "sku",
            "stock_pk", "stock_transit", "stock_ksa", "stock_quantity",
            "price_override", "effective_price", "is_active",
        )
        read_only_fields = fields


class NewVariantSerializer(serializers.Serializer):
    size = serializers.CharField(max_length=20)
    color = serializers.CharField(max_length=50)
    color_hex = serializers.CharField(max_length=7, required=False, allow_blank=True, default="")
    shoe_model = serializers.CharField(max_length=50, required=False, allow_blank=True, default="")


class ProductSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)
    variants = serializers.SerializerMethodField()
    new_variants = NewVariantSerializer(many=True, write_only=True, required=False)
    total_stock = serializers.SerializerMethodField()
    stock_pk = serializers.SerializerMethodField()
    stock_transit = serializers.SerializerMethodField()
    stock_ksa = serializers.SerializerMethodField()
    total_cost = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    profit_per_dozen_pkr = serializers.SerializerMethodField()
    profit_margin_percent = serializers.SerializerMethodField()
    is_low_stock = serializers.SerializerMethodField()
    upper_pool_dozens = serializers.SerializerMethodField()
    sku_prefix = serializers.CharField(max_length=20, required=False, allow_blank=True)

    class Meta:
        model = Product
        fields = (
            "id", "name", "sku_prefix", "category", "category_name", "description", "image",
            "base_material_cost", "labor_cost", "shipping_cost", "overhead_cost", "total_cost",
            "wholesale_price", "profit_per_dozen_pkr", "profit_margin_percent",
            "min_stock_threshold", "total_stock", "stock_pk", "stock_transit", "stock_ksa",
            "is_low_stock", "upper_pool_dozens", "is_active", "created_at", "variants", "new_variants",
        )
        read_only_fields = ("id", "is_active", "created_at")

    # Stock totals are computed from active variants once per product.
    def _stock(self, obj):
        cache = getattr(obj, "_stock_cache", None)
        if cache is None:
            pk = transit = ksa = 0
            for v in obj.variants.all():
                if v.is_active:
                    pk += v.stock_pk
                    transit += v.stock_transit
                    ksa += v.stock_ksa
            cache = obj._stock_cache = {"pk": pk, "transit": transit, "ksa": ksa}
        return cache

    def get_variants(self, obj):
        active = [v for v in obj.variants.all() if v.is_active]
        return VariantInlineSerializer(active, many=True).data

    def get_total_stock(self, obj):
        s = self._stock(obj)
        return s["pk"] + s["transit"] + s["ksa"]

    def get_stock_pk(self, obj):
        return self._stock(obj)["pk"]

    def get_stock_transit(self, obj):
        return self._stock(obj)["transit"]

    def get_stock_ksa(self, obj):
        return self._stock(obj)["ksa"]

    def get_is_low_stock(self, obj):
        return self.get_total_stock(obj) <= obj.min_stock_threshold

    def get_profit_per_dozen_pkr(self, obj):
        value = obj.profit_per_dozen_pkr(_rate(self.context))
        return float(value) if value is not None else None

    def get_profit_margin_percent(self, obj):
        value = obj.profit_margin_percent(_rate(self.context))
        return float(value) if value is not None else None

    def get_upper_pool_dozens(self, obj):
        pool = getattr(obj, "upper_pool", None)
        return float(pool.available_dozens) if pool is not None else 0.0

    def validate_name(self, value):
        return value.strip()

    def validate_category(self, value):
        if not value.is_active:
            raise serializers.ValidationError("This category is archived.")
        return value

    def validate_sku_prefix(self, value):
        value = (value or "").strip().upper()
        if value and not re.fullmatch(r"[A-Z0-9]{2,20}", value):
            raise serializers.ValidationError("Use 2–20 letters or digits.")
        if value:
            qs = Product.objects.filter(sku_prefix=value)
            if self.instance is not None:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError("This SKU prefix is already used by another product.")
        return value

    @staticmethod
    def _generate_prefix(name):
        letters = "".join(word[0] for word in re.findall(r"[A-Za-z0-9]+", name.upper()))[:4] or "PRD"
        if len(letters) < 2:
            letters = (re.sub(r"[^A-Z0-9]", "", name.upper()) + "XX")[:3]
        n = 1
        while True:
            candidate = f"{letters}{n:02d}"
            if not Product.objects.filter(sku_prefix=candidate).exists():
                return candidate
            n += 1

    @transaction.atomic
    def create(self, validated_data):
        new_variants = validated_data.pop("new_variants", [])
        if not validated_data.get("sku_prefix"):
            validated_data["sku_prefix"] = self._generate_prefix(validated_data["name"])
        product = Product.objects.create(**validated_data)
        seen = set()
        for v in new_variants:
            key = (v["size"].strip(), v["color"].strip(), v.get("shoe_model", "").strip())
            if key in seen:
                continue
            seen.add(key)
            ProductVariant.objects.create(product=product, size=key[0], color=key[1], shoe_model=key[2],
                                          color_hex=v.get("color_hex", ""))
        return product

    def update(self, instance, validated_data):
        validated_data.pop("new_variants", None)
        if "sku_prefix" in validated_data and not validated_data["sku_prefix"]:
            validated_data.pop("sku_prefix")
        return super().update(instance, validated_data)


class StockAdjustmentSerializer(serializers.Serializer):
    REASONS = (
        ("PURCHASE", "Purchase"),
        ("DAMAGE", "Damaged/Lost"),
        ("ADJUSTMENT", "Stock count correction"),
        ("RETURN", "Return from buyer"),
    )
    quantity = serializers.IntegerField()
    reason = serializers.ChoiceField(choices=REASONS)
    # Transit stock only changes through shipments, so it is not offered here.
    location = serializers.ChoiceField(choices=[(StockLocation.PK, "Pakistan"), (StockLocation.KSA, "KSA")])
    notes = serializers.CharField(required=False, allow_blank=True, max_length=1000, default="")

    def validate(self, attrs):
        qty, reason = attrs["quantity"], attrs["reason"]
        if qty == 0:
            raise serializers.ValidationError({"quantity": "Quantity must not be zero."})
        if reason == "DAMAGE" and qty > 0:
            raise serializers.ValidationError({"quantity": "Damaged stock must be a negative quantity."})
        if reason in ("PURCHASE", "RETURN") and qty < 0:
            raise serializers.ValidationError({"quantity": "Purchases and returns add stock (positive quantity)."})
        if reason == "ADJUSTMENT" and not attrs.get("notes", "").strip():
            raise serializers.ValidationError({"notes": "Explain the reason for a manual correction."})
        return attrs


class InventoryMovementSerializer(serializers.ModelSerializer):
    variant_sku = serializers.CharField(source="variant.sku", read_only=True)
    product_name = serializers.CharField(source="variant.product.name", read_only=True)
    movement_type_display = serializers.CharField(source="get_movement_type_display", read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default=None)

    class Meta:
        model = InventoryMovement
        fields = ("id", "variant", "variant_sku", "product_name", "movement_type", "movement_type_display",
                  "location", "quantity", "stock_before", "stock_after", "reference_type", "reference_id",
                  "notes", "created_by", "created_by_name", "created_at")
        read_only_fields = fields


class RawMaterialSerializer(serializers.ModelSerializer):
    is_low_stock = serializers.BooleanField(read_only=True)

    class Meta:
        model = RawMaterial
        fields = ("id", "name", "unit", "unit_cost", "current_stock", "min_stock_threshold",
                  "supplier_name", "supplier_contact", "is_low_stock", "is_active", "created_at")
        read_only_fields = ("id", "is_active", "created_at")

    def validate_current_stock(self, value):
        if value < 0:
            raise serializers.ValidationError("Stock cannot be negative.")
        return value


class ShipmentItemSerializer(serializers.ModelSerializer):
    sku = serializers.CharField(source="variant.sku", read_only=True)
    product_id = serializers.UUIDField(source="variant.product_id", read_only=True)
    product_name = serializers.CharField(source="variant.product.name", read_only=True)
    size = serializers.CharField(source="variant.size", read_only=True)
    color = serializers.CharField(source="variant.color", read_only=True)
    quantity_remaining = serializers.IntegerField(read_only=True)

    class Meta:
        model = ShipmentItem
        fields = ("id", "variant", "sku", "product_id", "product_name", "size", "color",
                  "quantity_dozens", "quantity_sold_in_transit", "quantity_remaining")
        read_only_fields = fields


class ShipmentBatchSerializer(serializers.ModelSerializer):
    items = ShipmentItemSerializer(many=True, read_only=True)
    total_dozens = serializers.IntegerField(read_only=True)
    total_cost_sar = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default=None)

    class Meta:
        model = ShipmentBatch
        fields = ("id", "batch_number", "status", "shipment_cost_per_dozen_sar", "departure_date",
                  "arrival_date", "notes", "total_dozens", "total_cost_sar", "created_by_name",
                  "created_at", "items")
        read_only_fields = fields


class ShipmentLineInputSerializer(serializers.Serializer):
    variant_id = serializers.UUIDField()
    quantity_dozens = serializers.IntegerField(min_value=1)


class ShipmentCreateSerializer(serializers.Serializer):
    items = ShipmentLineInputSerializer(many=True, allow_empty=False)
    shipment_cost_per_dozen_sar = serializers.DecimalField(max_digits=8, decimal_places=2, min_value=0,
                                                           required=False, allow_null=True)
    departure_date = serializers.DateField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True, max_length=2000, default="")


class ShipmentArriveSerializer(serializers.Serializer):
    arrival_date = serializers.DateField(required=False, allow_null=True)
