"""
PRODUCTION MODELS — Manufacturing & Worker Tracking
===================================================
Handles the factory floor operations:
1. Operations (e.g. Upperman, Battam man)
2. Production Logs (logging dozens made by workers)
3. Worker Payments
4. Upper Tracking Pool (tracking produced uppers vs consumed uppers)
"""
from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from apps.core.models import TimeStampedModel


class ProductionOperation(TimeStampedModel):
    """
    Defines the manufacturing steps (Upperman, Upper Stitcher, Battam Man, Finish Man).
    """
    name = models.CharField(
        max_length=100,
        unique=True,
        help_text="Name of the operation (e.g., Upperman)"
    )
    description = models.TextField(blank=True)
    is_upper_creator = models.BooleanField(
        default=False,
        help_text="Does this operation create upper inventory?"
    )
    is_upper_consumer = models.BooleanField(
        default=False,
        help_text="Does this operation consume upper inventory (e.g. Battam Man)?"
    )
    is_final_step = models.BooleanField(
        default=False,
        help_text="Does this operation produce finished goods for main inventory (e.g. Finish Man)?"
    )
    sequence = models.PositiveSmallIntegerField(default=0, help_text="Order of the step on the factory floor")
    default_rate_per_dozen = models.DecimalField(
        max_digits=10, decimal_places=2, default=0, validators=[MinValueValidator(0)],
        help_text="Suggested piece rate (PKR per dozen); can be changed per entry"
    )

    class Meta:
        ordering = ['sequence', 'name']

    def __str__(self):
        return self.name


class ProductionLog(TimeStampedModel):
    """
    Records a batch of work completed by a worker.
    The primary unit of measurement is Dozens.
    """
    id = models.BigAutoField(primary_key=True)
    worker = models.ForeignKey(
        'records.BusinessContact',
        on_delete=models.PROTECT,
        limit_choices_to={'contact_type': 'WORKER'},
        related_name='production_logs'
    )
    product_variant = models.ForeignKey(
        'inventory.ProductVariant',
        on_delete=models.PROTECT,
        related_name='production_logs'
    )
    operation = models.ForeignKey(
        ProductionOperation,
        on_delete=models.PROTECT,
        related_name='production_logs'
    )
    quantity_dozens = models.DecimalField(
        max_digits=8,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
        help_text="Quantity produced in Dozens"
    )
    rate_per_dozen = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(0)],
        help_text="Piece rate agreed per dozen for this batch (PKR)"
    )
    total_earned = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        help_text="quantity_dozens * rate_per_dozen"
    )
    date = models.DateField()
    recorded_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True
    )
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ['-date', '-created_at']
        indexes = [
            models.Index(fields=['worker', 'date']),
            models.Index(fields=['product_variant', 'date']),
        ]

    def __str__(self):
        return f"{self.worker.full_name} - {self.product_variant} ({self.quantity_dozens}dz)"

    void_reason = models.CharField(max_length=500, blank=True)

    def save(self, *args, **kwargs):
        self.total_earned = (self.quantity_dozens * self.rate_per_dozen).quantize(Decimal("0.01"))
        super().save(*args, **kwargs)


class WorkerPayment(TimeStampedModel):
    """
    Logs payments or advances given to a worker.
    """
    id = models.BigAutoField(primary_key=True)
    worker = models.ForeignKey(
        'records.BusinessContact',
        on_delete=models.PROTECT,
        limit_choices_to={'contact_type': 'WORKER'},
        related_name='payments'
    )
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
        help_text="Amount paid in PKR"
    )
    date = models.DateField()
    void_reason = models.CharField(max_length=500, blank=True)
    is_advance = models.BooleanField(
        default=False,
        help_text="Is this an advance payment?"
    )
    recorded_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        null=True
    )
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ['-date', '-created_at']

    def __str__(self):
        return f"Payment of {self.amount} to {self.worker.full_name}"


class UpperTrackingPool(TimeStampedModel):
    """
    Tracks the available pool of 'Uppers' for each product.
    Uppers are created by Upperman and consumed by Battam Man.
    """
    product = models.OneToOneField(
        'inventory.Product',
        on_delete=models.CASCADE,
        related_name='upper_pool'
    )
    available_dozens = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
        help_text="Current available uppers in dozens"
    )

    def __str__(self):
        return f"Uppers for {self.product.name}: {self.available_dozens}dz"
