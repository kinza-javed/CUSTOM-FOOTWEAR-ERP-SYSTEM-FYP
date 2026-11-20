from django.db import transaction
from django.db.models import F, Prefetch, Sum
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core import audit
from apps.core.audit import AuditedViewMixin
from apps.core.models import Company

from . import services
from .models import (
    InventoryMovement,
    Product,
    ProductCategory,
    ProductVariant,
    RawMaterial,
    ShipmentBatch,
)
from .serializers import (
    InventoryMovementSerializer,
    ProductCategorySerializer,
    ProductSerializer,
    ProductVariantSerializer,
    RawMaterialSerializer,
    ShipmentArriveSerializer,
    ShipmentBatchSerializer,
    ShipmentCreateSerializer,
    StockAdjustmentSerializer,
)


class CompanyContextMixin:
    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["company"] = Company.objects.get_solo()
        return context


# ── Categories ──────────────────────────────────────────────
class CategoryListCreateView(AuditedViewMixin, generics.ListCreateAPIView):
    queryset = ProductCategory.objects.filter(is_active=True)
    serializer_class = ProductCategorySerializer
    search_fields = ["name"]
    pagination_class = None


class CategoryDetailView(AuditedViewMixin, generics.RetrieveUpdateDestroyAPIView):
    queryset = ProductCategory.objects.filter(is_active=True)
    serializer_class = ProductCategorySerializer
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def perform_destroy(self, instance):
        if instance.products.filter(is_active=True).exists():
            from rest_framework.exceptions import ValidationError
            raise ValidationError("Move or archive the products in this category first.")
        super().perform_destroy(instance)


# ── Products ────────────────────────────────────────────────
def _product_queryset():
    return (Product.objects.select_related("category", "upper_pool")
            .prefetch_related(Prefetch("variants", queryset=ProductVariant.objects.order_by("size", "color")))
            .filter(is_active=True))


class ProductListCreateView(CompanyContextMixin, AuditedViewMixin, generics.ListCreateAPIView):
    serializer_class = ProductSerializer
    filterset_fields = ["category"]
    search_fields = ["name", "sku_prefix", "variants__sku"]
    ordering_fields = ["name", "wholesale_price", "created_at"]

    def get_queryset(self):
        return _product_queryset().distinct()


class ProductDetailView(CompanyContextMixin, AuditedViewMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ProductSerializer
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_queryset(self):
        return _product_queryset()

    @transaction.atomic
    def perform_destroy(self, instance):
        # Archiving a product archives its variants; history stays intact.
        instance.variants.update(is_active=False)
        super().perform_destroy(instance)


# ── Variants ────────────────────────────────────────────────
class VariantListCreateView(AuditedViewMixin, generics.ListCreateAPIView):
    serializer_class = ProductVariantSerializer
    filterset_fields = ["product"]
    search_fields = ["sku", "color", "size", "product__name"]

    def get_queryset(self):
        return ProductVariant.objects.select_related("product").filter(is_active=True, product__is_active=True)


class VariantDetailView(AuditedViewMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ProductVariantSerializer
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_queryset(self):
        return ProductVariant.objects.select_related("product").filter(is_active=True)

    def perform_destroy(self, instance):
        if instance.stock_quantity > 0:
            from rest_framework.exceptions import ValidationError
            raise ValidationError("This variant still has stock. Adjust it to zero before archiving.")
        super().perform_destroy(instance)


class StockAdjustmentView(APIView):
    """POST a manual stock correction for one variant at PK or KSA."""

    def post(self, request, pk):
        serializer = StockAdjustmentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        with transaction.atomic():
            variant = services.lock_variant(pk)
            if not variant.is_active:
                return Response({"detail": "This variant is archived."}, status=status.HTTP_400_BAD_REQUEST)
            movement = services.change_stock(
                variant, data["location"], data["quantity"], data["reason"],
                user=request.user, reference_type="StockAdjustment", notes=data.get("notes", ""),
            )
            audit.record(request, "UPDATE", variant, new={
                "location": data["location"], "quantity": data["quantity"], "reason": data["reason"],
            })
        return Response(InventoryMovementSerializer(movement).data, status=status.HTTP_201_CREATED)


class MovementListView(generics.ListAPIView):
    serializer_class = InventoryMovementSerializer
    filterset_fields = ["variant", "movement_type", "location", "variant__product"]
    ordering_fields = ["created_at"]

    def get_queryset(self):
        return InventoryMovement.objects.select_related("variant__product", "created_by").all()


# ── Raw materials ───────────────────────────────────────────
class RawMaterialListCreateView(AuditedViewMixin, generics.ListCreateAPIView):
    queryset = RawMaterial.objects.filter(is_active=True)
    serializer_class = RawMaterialSerializer
    search_fields = ["name", "supplier_name"]


class RawMaterialDetailView(AuditedViewMixin, generics.RetrieveUpdateDestroyAPIView):
    queryset = RawMaterial.objects.filter(is_active=True)
    serializer_class = RawMaterialSerializer
    http_method_names = ["get", "patch", "delete", "head", "options"]


# ── Stats ───────────────────────────────────────────────────
class InventoryStatsView(APIView):
    def get(self, request):
        variants = ProductVariant.objects.filter(is_active=True, product__is_active=True)
        totals = variants.aggregate(pk=Sum("stock_pk"), transit=Sum("stock_transit"), ksa=Sum("stock_ksa"))
        pk, transit, ksa = (totals["pk"] or 0), (totals["transit"] or 0), (totals["ksa"] or 0)
        low_stock = (Product.objects.filter(is_active=True)
                     .annotate(stock=Sum("variants__stock_pk", default=0) + Sum("variants__stock_transit", default=0)
                               + Sum("variants__stock_ksa", default=0))
                     .filter(stock__lte=F("min_stock_threshold")).count())
        return Response({
            "total_products": Product.objects.filter(is_active=True).count(),
            "total_variants": variants.count(),
            "categories": ProductCategory.objects.filter(is_active=True).count(),
            "stock_pk": pk,
            "stock_transit": transit,
            "stock_ksa": ksa,
            "total_stock": pk + transit + ksa,
            "low_stock_count": low_stock,
            "shipments_in_transit": ShipmentBatch.objects.filter(status="IN_TRANSIT").count(),
        })


class LowStockAlertView(generics.ListAPIView):
    """Variants whose own total stock is at or below the product threshold."""

    serializer_class = ProductVariantSerializer

    def get_queryset(self):
        return (ProductVariant.objects.select_related("product")
                .annotate(total=F("stock_pk") + F("stock_transit") + F("stock_ksa"))
                .filter(is_active=True, product__is_active=True, total__lte=F("product__min_stock_threshold"))
                .order_by("total"))


# ── Shipments ───────────────────────────────────────────────
class ShipmentBatchListCreateView(generics.ListCreateAPIView):
    filterset_fields = ["status"]
    search_fields = ["batch_number", "items__variant__sku"]
    ordering_fields = ["departure_date", "created_at"]

    def get_queryset(self):
        return (ShipmentBatch.objects.select_related("created_by")
                .prefetch_related("items__variant__product").distinct())

    def get_serializer_class(self):
        return ShipmentCreateSerializer if self.request.method == "POST" else ShipmentBatchSerializer

    def create(self, request, *args, **kwargs):
        serializer = ShipmentCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        batch = services.dispatch_shipment(
            items=data["items"], user=request.user,
            cost_per_dozen_sar=data.get("shipment_cost_per_dozen_sar"),
            departure_date=data.get("departure_date"), notes=data.get("notes", ""),
        )
        audit.record(request, "CREATE", batch, new=audit.snapshot(batch))
        batch = self.get_queryset().get(pk=batch.pk)
        return Response(ShipmentBatchSerializer(batch).data, status=status.HTTP_201_CREATED)


class ShipmentDetailView(generics.RetrieveAPIView):
    serializer_class = ShipmentBatchSerializer

    def get_queryset(self):
        return ShipmentBatch.objects.prefetch_related("items__variant__product")


class ShipmentArriveView(APIView):
    """POST: mark a shipment as arrived (moves stock In Transit → KSA Ready)."""

    def post(self, request, pk):
        serializer = ShipmentArriveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        batch = services.receive_shipment(pk, user=request.user,
                                          arrival_date=serializer.validated_data.get("arrival_date"))
        audit.record(request, "UPDATE", batch, new={"status": batch.status})
        batch = ShipmentBatch.objects.prefetch_related("items__variant__product").get(pk=batch.pk)
        return Response(ShipmentBatchSerializer(batch).data)
