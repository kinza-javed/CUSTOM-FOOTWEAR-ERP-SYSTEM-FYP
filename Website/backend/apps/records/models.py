"""
RECORDS MODELS — Buyer, Worker, Salesman & Contact Management
==============================================================
Central relationship hub for all business contacts.
Each record type has domain-specific fields + a unified
activity timeline for full CRM-like visibility.
"""
from django.core.validators import MaxValueValidator, MinValueValidator, RegexValidator
from django.db import models

from apps.core.models import TimeStampedModel


class ContactType(models.TextChoices):
    BUYER = 'BUYER', 'Buyer'
    WORKER = 'WORKER', 'Worker'
    SALESMAN = 'SALESMAN', 'Salesman'
    SUPPLIER = 'SUPPLIER', 'Supplier'
    EXT_SELLER = 'EXT_SELLER', 'External Seller'


class BusinessContact(TimeStampedModel):
    """
    Unified contact record for all business relationships.
    Polymorphic-style model — type field determines which extra fields apply.
    """
    contact_type = models.CharField(
        max_length=15,
        choices=ContactType.choices,
        db_index=True,
    )
    full_name = models.CharField(max_length=255)
    phone_primary = models.CharField(max_length=30, blank=True)
    phone_secondary = models.CharField(max_length=30, blank=True)
    email = models.EmailField(blank=True)
    company_name = models.CharField(max_length=255, blank=True)
    address = models.TextField(blank=True)
    city = models.CharField(max_length=100, blank=True)
    country = models.CharField(max_length=100, blank=True)
    avatar_color = models.CharField(
        max_length=7,
        default='#3B82F6',
        validators=[RegexValidator(r'^#[0-9A-Fa-f]{6}$', 'Use a hex colour such as #3B82F6.')],
        help_text="Hex color for avatar background"
    )
    notes = models.TextField(blank=True)

    # ── Buyer-specific fields ──
    buyer_credit_limit = models.DecimalField(
        max_digits=14, decimal_places=2, default=0,
        validators=[MinValueValidator(0)],
        help_text="Maximum unpaid balance allowed for this buyer in SAR (0 = no limit)"
    )

    # ── Worker-specific fields ──
    worker_role = models.CharField(
        max_length=100, blank=True,
        help_text="Main production operation, e.g. Upper Making, Sole Fixing"
    )
    worker_join_date = models.DateField(null=True, blank=True)
    worker_leave_date = models.DateField(null=True, blank=True)
    worker_is_active = models.BooleanField(default=True, help_text="Currently working in the factory")
    worker_specialty = models.CharField(max_length=200, blank=True)

    # ── Salesman-specific fields ──
    salesman_territory = models.CharField(
        max_length=200, blank=True,
        help_text="e.g., Riyadh, Jeddah, Eastern Province"
    )
    salary_sar = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True,
        validators=[MinValueValidator(0)],
        help_text="Fixed monthly salary in SAR"
    )
    salary_day = models.PositiveSmallIntegerField(
        null=True, blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(28)],
        help_text="Day of the month the salary is due (1-28)"
    )

    # ── Supplier-specific fields ──
    supplier_material_type = models.CharField(max_length=200, blank=True)
    supplier_payment_terms = models.CharField(max_length=100, blank=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['contact_type', 'full_name']),
            models.Index(fields=['contact_type', 'city']),
        ]

    def __str__(self):
        return f"{self.full_name} ({self.get_contact_type_display()})"

    @property
    def initials(self):
        parts = self.full_name.split()
        return ''.join(p[0].upper() for p in parts[:2]) if parts else '?'


class ContactActivity(models.Model):
    """
    Timeline entries for a contact — orders, payments, calls, notes.
    Append-only for complete relationship history.
    """
    class ActivityType(models.TextChoices):
        ORDER = 'ORDER', 'Order Placed'
        PAYMENT = 'PAYMENT', 'Payment Received'
        CALL = 'CALL', 'Phone Call'
        VISIT = 'VISIT', 'Visit'
        NOTE = 'NOTE', 'Note Added'
        CREDIT = 'CREDIT', 'Credit Extended'
        COMPLAINT = 'COMPLAINT', 'Complaint'

    id = models.BigAutoField(primary_key=True)
    contact = models.ForeignKey(
        BusinessContact,
        on_delete=models.CASCADE,
        related_name='activities',
    )
    activity_type = models.CharField(max_length=15, choices=ActivityType.choices)
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    amount = models.DecimalField(
        max_digits=14, decimal_places=2, null=True, blank=True,
    )
    created_by = models.ForeignKey(
        'accounts.User', on_delete=models.SET_NULL, null=True,
    )
    timestamp = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-timestamp']

    def __str__(self):
        return f"{self.contact.full_name}: {self.title}"
