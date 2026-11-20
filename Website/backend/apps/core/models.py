"""
CORE MODELS — Base classes and system-wide tables
===================================================
Every model in the ERP inherits from TimeStampedModel for
automatic audit timestamps and version tracking.
"""
import uuid
from decimal import Decimal

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models

from .validators import IMAGE_VALIDATORS


class TimeStampedModel(models.Model):
    """
    Abstract base model providing:
    - UUID primary key (prevents ID enumeration attacks)
    - Automatic created_at / updated_at timestamps
    - version field for optimistic concurrency control
    - is_active soft delete flag
    """
    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
        help_text="Unique identifier (UUID v4)"
    )
    created_at = models.DateTimeField(
        auto_now_add=True,
        db_index=True,
        help_text="Record creation timestamp"
    )
    updated_at = models.DateTimeField(
        auto_now=True,
        help_text="Last modification timestamp"
    )
    version = models.PositiveIntegerField(
        default=1,
        help_text="Optimistic concurrency control version"
    )
    is_active = models.BooleanField(
        default=True,
        db_index=True,
        help_text="Soft delete flag — False means logically deleted"
    )

    class Meta:
        abstract = True
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        """Auto-increment version on every save for optimistic locking."""
        if self.pk and not self._state.adding:
            self.version += 1
        super().save(*args, **kwargs)


class CompanyManager(models.Manager):
    def get_solo(self):
        """The ERP is single-company: always return the one profile row."""
        company = self.order_by("created_at").first()
        if company is None:
            company = self.create(name="My Company", owner_name="Owner")
        return company


class Company(TimeStampedModel):
    """
    Single company profile for the ERP system.
    Stores branding info used in reports and PDFs.
    """
    name = models.CharField(
        max_length=255,
        help_text="Company name displayed on reports"
    )
    tagline = models.CharField(
        max_length=500,
        blank=True,
        help_text="Company tagline or subtitle"
    )
    logo = models.ImageField(
        upload_to='company/logos/',
        validators=IMAGE_VALIDATORS,
        blank=True,
        null=True,
        help_text="Company logo for reports and branding"
    )
    owner_name = models.CharField(
        max_length=255,
        help_text="Business owner full name"
    )
    email = models.EmailField(
        blank=True,
        help_text="Company email address"
    )
    phone = models.CharField(
        max_length=20,
        blank=True,
        help_text="Primary contact number"
    )
    address_pakistan = models.TextField(
        blank=True,
        help_text="Manufacturing/office address in Pakistan"
    )
    address_saudi = models.TextField(
        blank=True,
        help_text="Sales/warehouse address in Saudi Arabia"
    )
    currency_primary = models.CharField(
        max_length=3,
        default='PKR',
        help_text="Primary currency (Pakistani Rupee)"
    )
    currency_secondary = models.CharField(
        max_length=3,
        default='SAR',
        help_text="Secondary currency (Saudi Riyal)"
    )
    tax_id = models.CharField(
        max_length=50,
        blank=True,
        help_text="Tax identification number"
    )

    # ── Business settings (entered manually by the owner; no live rates) ──
    sar_to_pkr_rate = models.DecimalField(
        max_digits=10,
        decimal_places=4,
        null=True,
        blank=True,
        validators=[MinValueValidator(Decimal("0.0001"))],
        help_text="How many PKR equal 1 SAR. Used to convert SAR figures in combined reports."
    )
    default_shipment_cost_per_dozen_sar = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
        help_text="Default transport cost per dozen (SAR) suggested for new shipments"
    )
    default_credit_days = models.PositiveSmallIntegerField(
        default=30,
        help_text="Days a buyer has to pay an invoice before it is overdue"
    )

    objects = CompanyManager()

    class Meta:
        verbose_name = 'Company'
        verbose_name_plural = 'Company'

    def __str__(self):
        return self.name


class AuditLog(models.Model):
    """
    Immutable audit trail for every data mutation.
    Append-only — no updates or deletes allowed.

    This is critical for:
    - Financial compliance
    - Dispute resolution
    - Data integrity verification
    """
    id = models.BigAutoField(primary_key=True)
    timestamp = models.DateTimeField(
        auto_now_add=True,
        db_index=True,
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='audit_logs',
    )
    action = models.CharField(
        max_length=10,
        choices=[
            ('CREATE', 'Create'),
            ('UPDATE', 'Update'),
            ('DELETE', 'Delete'),
            ('LOGIN', 'Login'),
            ('LOGOUT', 'Logout'),
        ],
        db_index=True,
    )
    model_name = models.CharField(
        max_length=100,
        db_index=True,
        help_text="Name of the model that was modified"
    )
    object_id = models.CharField(
        max_length=255,
        blank=True,
        help_text="Primary key of the modified record"
    )
    old_values = models.JSONField(
        null=True,
        blank=True,
        help_text="Previous field values (JSON)"
    )
    new_values = models.JSONField(
        null=True,
        blank=True,
        help_text="New field values (JSON)"
    )
    ip_address = models.GenericIPAddressField(
        null=True,
        blank=True,
    )
    user_agent = models.TextField(
        blank=True,
        help_text="Browser/client user agent string"
    )

    class Meta:
        ordering = ['-timestamp']
        indexes = [
            models.Index(fields=['model_name', 'object_id']),
            models.Index(fields=['user', 'timestamp']),
        ]

    def __str__(self):
        return f"[{self.timestamp}] {self.action} {self.model_name} by {self.user}"
