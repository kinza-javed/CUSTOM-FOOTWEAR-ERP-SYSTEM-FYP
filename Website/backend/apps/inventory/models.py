"""
INVENTORY MODELS — Products, Variants & Stock Tracking
========================================================
Design principles:
1. Products are the base (e.g. "Arabic Sandal Model A")
2. ProductVariants hold size+color combos with actual stock
3. InventoryMovement logs every stock change (append-only audit)
4. RawMaterial tracks input materials and their costs

Concurrency strategy:
- ProductVariant.stock_quantity uses SELECT FOR UPDATE on orders
- InventoryMovement is append-only (no concurrency issues)
- Atomic F() expressions for stock updates
"""
from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models

from apps.core.models import TimeStampedModel
from apps.core.validators import IMAGE_VALIDATORS


class StockLocation(models.TextChoices):
    PK = 'PK', 'Pakistan Ready'
    TRANSIT = 'TRANSIT', 'In Transit'
    KSA = 'KSA', 'KSA Ready'


STOCK_FIELD = {
    StockLocation.PK: 'stock_pk',
    StockLocation.TRANSIT: 'stock_transit',
    StockLocation.KSA: 'stock_ksa',
}


class ProductCategory(TimeStampedModel):
    """
    Footwear categories from the business:
    Sliders, Sandals, Slippers, Arabic Shoes
    """
    name = models.CharField(
        max_length=100,
        unique=True,
        help_text="Category name (e.g., Sandals, Slippers)"
    )
    description = models.TextField(
        blank=True,
        help_text="Category description"
    )
    icon = models.CharField(
        max_length=50,
        blank=True,
        help_text="Icon identifier for UI display"
    )
    display_order = models.PositiveIntegerField(
        default=0,
        help_text="Sort order in UI"
    )

    class Meta:
        ordering = ['display_order', 'name']
        verbose_name_plural = 'Product Categories'

    def __str__(self):
        return self.name


class Product(TimeStampedModel):
    """
    Base product definition.
    A product can have multiple variants (size + color combinations).
    """
    name = models.CharField(
        max_length=255,
        help_text="Product name (e.g., Arabic Sandal Model A)"
    )
    sku_prefix = models.CharField(
        max_length=20,
        unique=True,
        help_text="SKU prefix — variants append size/color codes"
    )
    category = models.ForeignKey(
        ProductCategory,
        on_delete=models.PROTECT,
        related_name='products',
        help_text="Product category"
    )
    description = models.TextField(
        blank=True,
        help_text="Product description and notes"
    )
    image = models.ImageField(
        upload_to='products/',
        validators=IMAGE_VALIDATORS,
        blank=True,
        null=True,
        help_text="Product photo"
    )
    # Cost components (used by Profit/Loss engine)
    base_material_cost = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
        help_text="Raw material cost per dozen (PKR)"
    )
    labor_cost = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
        help_text="Standard labour cost per dozen (PKR)"
    )
    shipping_cost = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
        help_text="Standard shipping cost per dozen to Saudi Arabia (PKR)"
    )
    overhead_cost = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
        help_text="Other overhead cost per dozen (PKR)"
    )
    # Pricing
    wholesale_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
        help_text="Default wholesale selling price per dozen (SAR)"
    )
    min_stock_threshold = models.PositiveIntegerField(
        default=10,
        help_text="Low stock alert threshold (dozens, all locations)"
    )

    class Meta:
        ordering = ['category', 'name']

    def __str__(self):
        return f"{self.name} ({self.category.name})"

    @property
    def total_cost(self):
        """Standard production cost per dozen in PKR."""
        return (self.base_material_cost + self.labor_cost +
                self.shipping_cost + self.overhead_cost)

    def profit_per_dozen_pkr(self, sar_to_pkr_rate):
        """
        Standard profit per dozen in PKR. The selling price is in SAR and the
        costs are in PKR, so the owner's configured exchange rate is required.
        Returns None when no rate is configured.
        """
        if not sar_to_pkr_rate:
            return None
        return (self.wholesale_price * sar_to_pkr_rate - self.total_cost).quantize(Decimal("0.01"))

    def profit_margin_percent(self, sar_to_pkr_rate):
        profit = self.profit_per_dozen_pkr(sar_to_pkr_rate)
        if profit is None or self.wholesale_price <= 0:
            return None
        revenue_pkr = self.wholesale_price * sar_to_pkr_rate
        return (profit / revenue_pkr * 100).quantize(Decimal("0.01"))

    @property
    def total_stock(self):
        """Dozens across all active variants and locations."""
        agg = self.variants.filter(is_active=True).aggregate(
            pk=models.Sum('stock_pk'),
            transit=models.Sum('stock_transit'),
            ksa=models.Sum('stock_ksa')
        )
        return (agg['pk'] or 0) + (agg['transit'] or 0) + (agg['ksa'] or 0)

    @property
    def is_low_stock(self):
        return self.total_stock <= self.min_stock_threshold


class ProductVariant(TimeStampedModel):
    """
    Specific size + color combination of a product.
    This is the actual sellable/stockable unit.

    CRITICAL: stock_quantity is the hot field.
    All order processing MUST use select_for_update() or F() expressions.
    """
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name='variants',
    )
    size = models.CharField(
        max_length=20,
        help_text="Size (e.g., 38, 39, 40, 41, 42, 43)"
    )
    color = models.CharField(
        max_length=50,
        help_text="Color name (e.g., Black, Brown, Tan)"
    )
    color_hex = models.CharField(
        max_length=7,
        blank=True,
        help_text="Color hex code for UI display (e.g., #000000)"
    )
    shoe_model = models.CharField(
        max_length=50,
        blank=True,
        help_text="Model identifier (e.g., M-100, M-200)"
    )
    sku = models.CharField(
        max_length=50,
        unique=True,
        db_index=True,
        help_text="Full SKU (auto-generated from product prefix + size + color + model)"
    )
    barcode = models.CharField(
        max_length=100,
        blank=True,
        db_index=True,
        help_text="Barcode/QR code value (optional enhancement)"
    )
    stock_pk = models.PositiveIntegerField(
        default=0,
        db_index=True,
        help_text="Dozens ready in Pakistan"
    )
    stock_transit = models.PositiveIntegerField(
        default=0,
        db_index=True,
        help_text="Dozens in transit to KSA"
    )
    stock_ksa = models.PositiveIntegerField(
        default=0,
        db_index=True,
        help_text="Dozens ready in KSA"
    )
    # Variant-specific price override (optional)
    price_override = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="Override the product wholesale price (SAR per dozen) for this variant"
    )

    class Meta:
        ordering = ['product', 'size', 'color', 'shoe_model']
        unique_together = [('product', 'size', 'color', 'shoe_model')]
        indexes = [
            models.Index(fields=['product', 'stock_pk']),
        ]

    def __str__(self):
        return f"{self.product.name} — Size {self.size} / {self.color} / {self.shoe_model}"

    @property
    def stock_quantity(self):
        return self.stock_pk + self.stock_transit + self.stock_ksa

    @property
    def effective_price(self):
        """Use variant price if set, otherwise product wholesale price."""
        return self.price_override or self.product.wholesale_price

    def stock_at(self, location):
        return getattr(self, STOCK_FIELD[location])

    def save(self, *args, **kwargs):
        # Auto-generate a readable, unique SKU if one was not supplied.
        if not self.sku:
            color_code = "".join(ch for ch in self.color.upper() if ch.isalnum())[:3] or "CLR"
            model_code = "".join(ch for ch in (self.shoe_model or "").upper() if ch.isalnum()) or "STD"
            size_code = "".join(ch for ch in self.size.upper() if ch.isalnum() or ch == "-")
            base = f"{self.product.sku_prefix}-{size_code}-{color_code}-{model_code}"[:46]
            candidate, n = base, 1
            while ProductVariant.objects.filter(sku=candidate).exclude(pk=self.pk).exists():
                n += 1
                candidate = f"{base}-{n}"
            self.sku = candidate
        super().save(*args, **kwargs)


class InventoryMovement(models.Model):
    """
    Immutable log of every stock change.
    Append-only — never update or delete.

    This provides a complete audit trail for inventory:
    - Stock additions (production, purchases, returns)
    - Stock reductions (sales, damages, adjustments)
    """
    class MovementType(models.TextChoices):
        PRODUCTION = 'PRODUCTION', 'Production (from worker)'
        PURCHASE = 'PURCHASE', 'Purchase (external buy)'
        SALE = 'SALE', 'Sale (invoice)'
        RETURN = 'RETURN', 'Return (from buyer)'
        DAMAGE = 'DAMAGE', 'Damaged/Lost'
        ADJUSTMENT = 'ADJUSTMENT', 'Manual Adjustment'
        SHIPMENT_OUT = 'SHIPMENT_OUT', 'Shipment dispatched'
        SHIPMENT_IN = 'SHIPMENT_IN', 'Shipment received'
        CANCELLATION = 'CANCELLATION', 'Sale cancelled (stock restored)'
        PRODUCTION_VOID = 'PRODUCTION_VOID', 'Production entry voided'

    id = models.BigAutoField(primary_key=True)
    variant = models.ForeignKey(
        ProductVariant,
        on_delete=models.PROTECT,
        related_name='movements',
    )
    movement_type = models.CharField(
        max_length=20,
        choices=MovementType.choices,
        db_index=True,
    )
    location = models.CharField(
        max_length=20,
        choices=StockLocation.choices,
        default=StockLocation.PK
    )
    quantity = models.IntegerField(
        help_text="Positive = stock in, Negative = stock out"
    )
    stock_before = models.PositiveIntegerField(
        help_text="Stock at this location before the movement"
    )
    stock_after = models.PositiveIntegerField(
        help_text="Stock at this location after the movement"
    )
    reference_type = models.CharField(
        max_length=50,
        blank=True,
        help_text="Related entity type (e.g., 'Order', 'ProductionLog')"
    )
    reference_id = models.CharField(
        max_length=255,
        blank=True,
        help_text="Related entity ID"
    )
    notes = models.TextField(
        blank=True,
        help_text="Optional notes about this movement"
    )
    created_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(
        auto_now_add=True,
        db_index=True,
    )

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['variant', 'created_at']),
            models.Index(fields=['movement_type', 'created_at']),
        ]

    def __str__(self):
        direction = "IN" if self.quantity > 0 else "OUT"
        return f"{direction} {abs(self.quantity)} × {self.variant} @ {self.created_at}"


class RawMaterial(TimeStampedModel):
    """
    Raw materials used in production.
    Tracks material types and their current costs.
    """
    name = models.CharField(
        max_length=255,
        unique=True,
        help_text="Material name (e.g., Leather, Rubber, Thread)"
    )
    unit = models.CharField(
        max_length=20,
        default='piece',
        help_text="Unit of measurement (piece, meter, kg, etc.)"
    )
    unit_cost = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
        help_text="Current cost per unit (PKR)"
    )
    current_stock = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        help_text="Current stock quantity"
    )
    min_stock_threshold = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=10,
        help_text="Low stock alert threshold"
    )
    supplier_name = models.CharField(
        max_length=255,
        blank=True,
        help_text="Primary supplier name"
    )
    supplier_contact = models.CharField(
        max_length=100,
        blank=True,
        help_text="Supplier contact info"
    )

    class Meta:
        ordering = ['name']

    def __str__(self):
        return f"{self.name} ({self.unit})"

    @property
    def is_low_stock(self):
        return self.current_stock <= self.min_stock_threshold


class ProductImage(TimeStampedModel):
    """
    Multi-image gallery for products.
    Every uploaded image is tagged with ML metadata for future
    custom shoe design model training.

    DATASET PURPOSE:
    - All images uploaded by factory owners serve as training data
    - ml_label and ml_category enable supervised learning
    - angle field helps with 3D reconstruction datasets
    """
    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name='images',
    )
    image = models.ImageField(
        upload_to='products/gallery/%Y/%m/',
        validators=IMAGE_VALIDATORS,
        help_text="Product photo for gallery and ML training"
    )
    is_primary = models.BooleanField(
        default=False,
        help_text="Primary display image for this product"
    )
    alt_text = models.CharField(
        max_length=255,
        blank=True,
        help_text="Accessibility alt text"
    )
    display_order = models.PositiveIntegerField(
        default=0,
        help_text="Sort order in gallery"
    )
    # ML Dataset Fields
    ml_label = models.CharField(
        max_length=100,
        blank=True,
        help_text="ML training label (e.g., 'arabic_sandal', 'leather_slider')"
    )
    ml_category = models.CharField(
        max_length=100,
        blank=True,
        help_text="ML category for classification (auto-derived from product category)"
    )
    angle = models.CharField(
        max_length=50,
        blank=True,
        help_text="Photo angle: front, side, top, bottom, detail"
    )

    class Meta:
        ordering = ['display_order', 'created_at']
        verbose_name_plural = 'Product Images'

    def __str__(self):
        return f"{self.product.name} — Image {self.display_order}"

    def save(self, *args, **kwargs):
        # Auto-fill ML fields from product if not provided
        if not self.ml_label and self.product:
            self.ml_label = self.product.name.lower().replace(' ', '_')
        if not self.ml_category and self.product:
            self.ml_category = self.product.category.name.lower().replace(' ', '_')
        super().save(*args, **kwargs)

class ShipmentStatus(models.TextChoices):
    IN_TRANSIT = 'IN_TRANSIT', 'In Transit'
    ARRIVED = 'ARRIVED', 'Arrived'


class ShipmentBatch(TimeStampedModel):
    """A consignment sent from Pakistan to KSA."""
    batch_number = models.CharField(max_length=50, unique=True)
    status = models.CharField(
        max_length=20,
        choices=ShipmentStatus.choices,
        default=ShipmentStatus.IN_TRANSIT,
        db_index=True,
    )
    shipment_cost_per_dozen_sar = models.DecimalField(
        max_digits=8, decimal_places=2, default=0,
        validators=[MinValueValidator(0)],
        help_text="Transport cost per dozen (SAR), locked when the batch is dispatched"
    )
    departure_date = models.DateField()
    arrival_date = models.DateField(null=True, blank=True)
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name='shipments_created',
    )

    class Meta:
        ordering = ['-departure_date', '-created_at']

    def __str__(self):
        return f"{self.batch_number} ({self.status})"

    @property
    def total_dozens(self):
        return self.items.aggregate(t=models.Sum('quantity_dozens'))['t'] or 0

    @property
    def total_cost_sar(self):
        return (self.shipment_cost_per_dozen_sar * self.total_dozens).quantize(Decimal("0.01"))


class ShipmentItem(models.Model):
    batch = models.ForeignKey(ShipmentBatch, on_delete=models.CASCADE, related_name='items')
    variant = models.ForeignKey(ProductVariant, on_delete=models.PROTECT, related_name='shipment_items')
    quantity_dozens = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    quantity_sold_in_transit = models.PositiveIntegerField(
        default=0,
        help_text="Dozens of this item sold by Smart Skip while still in transit"
    )

    class Meta:
        ordering = ['id']

    def __str__(self):
        return f"{self.quantity_dozens}dz of {self.variant} in {self.batch.batch_number}"

    @property
    def quantity_remaining(self):
        return self.quantity_dozens - self.quantity_sold_in_transit
