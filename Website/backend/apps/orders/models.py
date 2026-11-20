"""
ORDERS MODELS — Order & Sales Management
==========================================
Handles the full order lifecycle:
1. Salesman in Saudi Arabia creates order for a buyer
2. Order items reference ProductVariants with quantities
3. Stock is atomically deducted on confirmation
4. Status tracking with full history

Concurrency strategy:
- Order creation uses @transaction.atomic with select_for_update on variants
- Status transitions are append-only (OrderStatusHistory)
- Idempotency key prevents duplicate order creation
"""
from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from apps.core.models import TimeStampedModel


class OrderStatus(models.TextChoices):
    DRAFT = 'DRAFT', 'Draft'
    PENDING = 'PENDING', 'Pending Approval'
    CONFIRMED = 'CONFIRMED', 'Confirmed'
    PROCESSING = 'PROCESSING', 'Processing'
    SHIPPED = 'SHIPPED', 'Shipped'
    DELIVERED = 'DELIVERED', 'Delivered'
    CANCELLED = 'CANCELLED', 'Cancelled'
    RETURNED = 'RETURNED', 'Returned'


class PaymentStatus(models.TextChoices):
    UNPAID = 'UNPAID', 'Unpaid'
    PARTIAL = 'PARTIAL', 'Partially Paid'
    PAID = 'PAID', 'Fully Paid'
    OVERDUE = 'OVERDUE', 'Overdue'


class Order(TimeStampedModel):
    """
    Order header — represents a wholesale order from a buyer.
    Created by salesman, approved by owner.
    """
    order_number = models.CharField(
        max_length=20,
        unique=True,
        db_index=True,
        help_text="Auto-generated order number (e.g., ORD-2026-0001)"
    )
    idempotency_key = models.CharField(
        max_length=255,
        unique=True,
        null=True,
        blank=True,
        help_text="Prevents duplicate order creation"
    )

    # Parties
    buyer = models.ForeignKey(
        'records.BusinessContact',
        on_delete=models.PROTECT,
        related_name='orders',
        null=True,
        blank=True,
        help_text="Buyer contact (ledger owner)"
    )
    buyer_name = models.CharField(
        max_length=255,
        help_text="Snapshot of the buyer's name at invoice time"
    )
    buyer_phone = models.CharField(
        max_length=30,
        blank=True,
    )
    buyer_address = models.TextField(
        blank=True,
        help_text="Delivery address in Saudi Arabia"
    )
    salesman = models.ForeignKey(
        'accounts.User',
        on_delete=models.PROTECT,
        related_name='orders_as_salesman',
        null=True,
        blank=True,
        help_text="Salesman who collected this order"
    )
    created_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.PROTECT,
        related_name='orders_created',
        help_text="User who entered this order"
    )

    # Status
    status = models.CharField(
        max_length=15,
        choices=OrderStatus.choices,
        default=OrderStatus.CONFIRMED,
        db_index=True,
    )
    payment_status = models.CharField(
        max_length=10,
        choices=PaymentStatus.choices,
        default=PaymentStatus.UNPAID,
        db_index=True,
    )

    # Financial
    subtotal = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=0,
        help_text="Sum of all item totals"
    )
    discount_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
    )
    shipping_charge = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
    )
    total_amount = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=0,
        help_text="Final amount = subtotal - discount + shipping"
    )
    amount_paid = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=0,
    )
    currency = models.CharField(
        max_length=3,
        default='SAR',
        help_text="Invoice currency (sales are invoiced in SAR)"
    )
    smart_skip_applied = models.BooleanField(
        default=False,
        help_text="True when part of the invoice was fulfilled from In-Transit or Pakistan stock"
    )

    # Dates
    order_date = models.DateField(
        help_text="Invoice date"
    )
    due_date = models.DateField(
        null=True,
        blank=True,
        help_text="Date by which the buyer should pay in full"
    )
    expected_delivery = models.DateField(
        null=True,
        blank=True,
    )
    delivered_date = models.DateField(
        null=True,
        blank=True,
    )

    # Notes
    notes = models.TextField(
        blank=True,
        help_text="Internal notes about this order"
    )

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['status', 'created_at']),
            models.Index(fields=['buyer_name', 'created_at']),
        ]

    def __str__(self):
        return f"{self.order_number} - {self.buyer_name}"

    @property
    def balance_due(self):
        return self.total_amount - self.amount_paid

    @property
    def item_count(self):
        return self.items.count()

    @property
    def total_quantity(self):
        return self.items.aggregate(total=models.Sum('quantity'))['total'] or 0

    @property
    def is_overdue(self):
        from django.utils import timezone
        return (
            self.due_date is not None
            and self.status not in (OrderStatus.CANCELLED, OrderStatus.RETURNED, OrderStatus.DRAFT)
            and self.balance_due > 0
            and self.due_date < timezone.localdate()
        )

    def recalculate_totals(self):
        """Recalculate subtotal and total from line items."""
        self.subtotal = sum((item.line_total for item in self.items.all()), Decimal("0"))
        self.total_amount = self.subtotal - self.discount_amount + self.shipping_charge
        self.save(update_fields=['subtotal', 'total_amount', 'updated_at', 'version'])

    def refresh_payment_status(self):
        """Recompute amount_paid and payment_status from active payments."""
        total_paid = self.payments.filter(is_active=True).aggregate(
            total=models.Sum('amount'))['total'] or Decimal("0")
        self.amount_paid = total_paid
        if total_paid <= 0:
            self.payment_status = PaymentStatus.UNPAID
        elif total_paid >= self.total_amount:
            self.payment_status = PaymentStatus.PAID
        else:
            self.payment_status = PaymentStatus.PARTIAL
        self.save(update_fields=['amount_paid', 'payment_status', 'updated_at', 'version'])

    @staticmethod
    def next_order_number(on_date):
        """Sequential invoice number per year: INV-2026-0001."""
        prefix = f"INV-{on_date.year}-"
        last = (Order.objects.filter(order_number__startswith=prefix)
                .order_by('-order_number').values_list('order_number', flat=True).first())
        seq = int(last.rsplit('-', 1)[1]) + 1 if last else 1
        return f"{prefix}{seq:04d}"


class OrderItem(models.Model):
    """
    Line item in an order.
    References a specific ProductVariant (size + color).
    """
    id = models.BigAutoField(primary_key=True)
    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name='items',
    )
    variant = models.ForeignKey(
        'inventory.ProductVariant',
        on_delete=models.PROTECT,
        related_name='order_items',
    )
    product_name = models.CharField(
        max_length=255,
        help_text="Snapshot of product name at time of order"
    )
    variant_sku = models.CharField(
        max_length=50,
        help_text="Snapshot of SKU at time of order"
    )
    size = models.CharField(max_length=20)
    color = models.CharField(max_length=50)

    quantity = models.PositiveIntegerField(
        validators=[MinValueValidator(1)],
        help_text="Quantity in dozens"
    )
    unit_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(0)],
        help_text="Agreed price per dozen at time of sale"
    )
    line_total = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        help_text="quantity x unit_price"
    )

    class Meta:
        ordering = ['id']

    def __str__(self):
        return f"{self.product_name} ({self.size}/{self.color}) x{self.quantity}"

    def save(self, *args, **kwargs):
        self.line_total = (Decimal(self.quantity) * self.unit_price).quantize(Decimal("0.01"))
        if not self.product_name and self.variant:
            self.product_name = self.variant.product.name
        if not self.variant_sku and self.variant:
            self.variant_sku = self.variant.sku
        if not self.size and self.variant:
            self.size = self.variant.size
        if not self.color and self.variant:
            self.color = self.variant.color
        super().save(*args, **kwargs)


class OrderStatusHistory(models.Model):
    """
    Append-only status transition log.
    Every status change is recorded for audit compliance.
    """
    id = models.BigAutoField(primary_key=True)
    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name='status_history',
    )
    from_status = models.CharField(
        max_length=15,
        choices=OrderStatus.choices,
        blank=True,
    )
    to_status = models.CharField(
        max_length=15,
        choices=OrderStatus.choices,
    )
    changed_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True,
    )
    notes = models.TextField(blank=True)
    timestamp = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-timestamp']

    def __str__(self):
        return f"{self.order.order_number}: {self.from_status} -> {self.to_status}"


class OrderItemAllocation(models.Model):
    """
    Where the dozens of an invoice line were taken from. Smart Skip may split a
    line across KSA Ready, In Transit (a specific shipment item) and Pakistan.
    Used to restore stock exactly when an invoice is cancelled.
    """
    id = models.BigAutoField(primary_key=True)
    order_item = models.ForeignKey(OrderItem, on_delete=models.CASCADE, related_name='allocations')
    location = models.CharField(max_length=10, choices=[('KSA', 'KSA Ready'), ('TRANSIT', 'In Transit'),
                                                        ('PK', 'Pakistan Ready')])
    quantity = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    shipment_item = models.ForeignKey('inventory.ShipmentItem', on_delete=models.PROTECT, null=True, blank=True,
                                      related_name='sale_allocations')

    class Meta:
        ordering = ['id']

    def __str__(self):
        return f"{self.quantity}dz from {self.location} for {self.order_item}"
