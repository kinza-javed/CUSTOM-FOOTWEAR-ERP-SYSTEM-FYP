"""
FINANCE MODELS — money moving in and out of the business.

* Payment              buyer payments received against sales invoices (SAR)
* Expense              general business expenses (PKR or SAR)
* SupplierPurchase     raw-material purchases on supplier credit (PKR)
* SupplierPayment      payments made to suppliers (PKR)
* SalesmanLedgerEntry  salesman salary, expenses and payouts (SAR)
* LendingRecord        cash loans given to contacts, with repayments

Balances are never stored as running totals; they are always computed from
these transaction tables, so they cannot drift out of sync.
"""
from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models

from apps.core.models import TimeStampedModel

POSITIVE = [MinValueValidator(Decimal("0.01"))]


class Currency(models.TextChoices):
    PKR = "PKR", "Pakistani Rupee"
    SAR = "SAR", "Saudi Riyal"


class PaymentMethod(models.TextChoices):
    CASH = "CASH", "Cash"
    BANK_TRANSFER = "BANK", "Bank Transfer"
    JAZZCASH = "JAZZCASH", "JazzCash"
    EASYPAISA = "EASYPAISA", "Easypaisa"
    CHEQUE = "CHEQUE", "Cheque"
    OTHER = "OTHER", "Other"


class Payment(TimeStampedModel):
    """A buyer payment applied to one sales invoice. Amount is in the invoice currency."""

    order = models.ForeignKey("orders.Order", on_delete=models.PROTECT, related_name="payments")
    amount = models.DecimalField(max_digits=14, decimal_places=2, validators=POSITIVE)
    payment_method = models.CharField(max_length=15, choices=PaymentMethod.choices, default=PaymentMethod.CASH)
    payment_date = models.DateField()
    reference_number = models.CharField(max_length=100, blank=True,
                                        help_text="Bank reference, cheque number, or transaction ID")
    received_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="payments_received")
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-payment_date", "-created_at"]
        indexes = [models.Index(fields=["order", "payment_date"])]

    def __str__(self):
        return f"Payment of {self.amount} for {self.order.order_number}"


class ExpenseCategory(models.TextChoices):
    RAW_MATERIAL = "RAW_MATERIAL", "Raw Material"
    LABOR = "LABOR", "Labour (non piece-rate)"
    SHIPPING = "SHIPPING", "Shipping / Customs"
    RENT = "RENT", "Rent"
    UTILITIES = "UTILITIES", "Utilities"
    MARKETING = "MARKETING", "Marketing"
    MAINTENANCE = "MAINTENANCE", "Maintenance"
    OTHER = "OTHER", "Other"


class Expense(TimeStampedModel):
    """
    A general business expense. Piece-rate wages, supplier purchases, salesman
    costs and shipment transport costs are recorded in their own modules and
    must not be entered here again.
    """

    title = models.CharField(max_length=255)
    category = models.CharField(max_length=20, choices=ExpenseCategory.choices)
    amount = models.DecimalField(max_digits=14, decimal_places=2, validators=POSITIVE)
    currency = models.CharField(max_length=3, choices=Currency.choices, default=Currency.PKR)
    expense_date = models.DateField()
    vendor_name = models.CharField(max_length=255, blank=True)
    related_contact = models.ForeignKey("records.BusinessContact", on_delete=models.SET_NULL, null=True, blank=True)
    receipt_reference = models.CharField(max_length=100, blank=True)
    recorded_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="expenses_recorded")
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-expense_date", "-created_at"]
        indexes = [models.Index(fields=["category", "expense_date"])]

    def __str__(self):
        return f"{self.title} - {self.amount} {self.currency}"


class SupplierPurchase(TimeStampedModel):
    """Goods bought from a supplier or external seller (increases what we owe them)."""

    supplier = models.ForeignKey("records.BusinessContact", on_delete=models.PROTECT, related_name="purchases")
    purchase_date = models.DateField()
    description = models.CharField(max_length=255)
    raw_material = models.ForeignKey("inventory.RawMaterial", on_delete=models.SET_NULL, null=True, blank=True,
                                     related_name="purchases")
    quantity = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True,
                                   validators=POSITIVE, help_text="Quantity in the material's unit")
    amount = models.DecimalField(max_digits=14, decimal_places=2, validators=POSITIVE, help_text="Total cost in PKR")
    invoice_reference = models.CharField(max_length=100, blank=True)
    recorded_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-purchase_date", "-created_at"]

    def __str__(self):
        return f"{self.description} from {self.supplier.full_name}"


class SupplierPayment(TimeStampedModel):
    supplier = models.ForeignKey("records.BusinessContact", on_delete=models.PROTECT, related_name="supplier_payments")
    payment_date = models.DateField()
    amount = models.DecimalField(max_digits=14, decimal_places=2, validators=POSITIVE, help_text="Amount in PKR")
    payment_method = models.CharField(max_length=15, choices=PaymentMethod.choices, default=PaymentMethod.CASH)
    reference_number = models.CharField(max_length=100, blank=True)
    recorded_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-payment_date", "-created_at"]

    def __str__(self):
        return f"Paid {self.amount} PKR to {self.supplier.full_name}"


class SalesmanEntryType(models.TextChoices):
    SALARY = "SALARY", "Monthly salary"
    EXPENSE = "EXPENSE", "Expense"
    PAYMENT = "PAYMENT", "Payment to salesman"


class SalesmanExpenseCategory(models.TextChoices):
    RENT = "RENT", "Rent"
    FOOD = "FOOD", "Food"
    FUEL = "FUEL", "Fuel / Transport"
    PHONE = "PHONE", "Phone"
    OTHER = "OTHER", "Other"


class SalesmanLedgerEntry(TimeStampedModel):
    """
    Salesman cost ledger in SAR.
    SALARY and EXPENSE entries add to what the business owes the salesman;
    PAYMENT entries reduce it.
    """

    salesman = models.ForeignKey("records.BusinessContact", on_delete=models.PROTECT, related_name="salesman_entries")
    entry_type = models.CharField(max_length=10, choices=SalesmanEntryType.choices)
    entry_date = models.DateField()
    amount = models.DecimalField(max_digits=12, decimal_places=2, validators=POSITIVE, help_text="Amount in SAR")
    expense_category = models.CharField(max_length=10, choices=SalesmanExpenseCategory.choices, blank=True)
    salary_month = models.CharField(max_length=7, blank=True, help_text="YYYY-MM for SALARY entries")
    description = models.CharField(max_length=255, blank=True)
    recorded_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="+")

    class Meta:
        ordering = ["-entry_date", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["salesman", "salary_month"],
                condition=models.Q(entry_type="SALARY", is_active=True),
                name="unique_active_salary_per_month",
            ),
        ]

    def __str__(self):
        return f"{self.get_entry_type_display()} {self.amount} SAR — {self.salesman.full_name}"


class LendingRecord(TimeStampedModel):
    """A cash loan given to a contact, repaid over time."""

    class LendingStatus(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        PARTIAL = "PARTIAL", "Partially Repaid"
        SETTLED = "SETTLED", "Fully Settled"
        WRITTEN_OFF = "WRITTEN_OFF", "Written Off"

    contact = models.ForeignKey("records.BusinessContact", on_delete=models.PROTECT, null=True, blank=True,
                                related_name="loans")
    buyer_name = models.CharField(max_length=255, help_text="Borrower name")
    buyer_phone = models.CharField(max_length=30, blank=True)
    total_amount = models.DecimalField(max_digits=14, decimal_places=2, validators=POSITIVE)
    currency = models.CharField(max_length=3, choices=Currency.choices, default=Currency.PKR)
    amount_repaid = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    status = models.CharField(max_length=15, choices=LendingStatus.choices, default=LendingStatus.ACTIVE)
    related_order = models.ForeignKey("orders.Order", on_delete=models.SET_NULL, null=True, blank=True,
                                      related_name="lending_records")
    lending_date = models.DateField()
    due_date = models.DateField(null=True, blank=True)
    notes = models.TextField(blank=True)
    recorded_by = models.ForeignKey("accounts.User", on_delete=models.PROTECT, related_name="lending_recorded")

    class Meta:
        ordering = ["-lending_date"]
        indexes = [
            models.Index(fields=["status", "buyer_name"]),
            models.Index(fields=["due_date"]),
        ]

    def __str__(self):
        return f"Loan to {self.buyer_name}: {self.total_amount} {self.currency}"

    @property
    def balance_remaining(self):
        return self.total_amount - self.amount_repaid

    def refresh_status(self):
        if self.status == self.LendingStatus.WRITTEN_OFF:
            return
        if self.amount_repaid >= self.total_amount:
            self.status = self.LendingStatus.SETTLED
        elif self.amount_repaid > 0:
            self.status = self.LendingStatus.PARTIAL
        else:
            self.status = self.LendingStatus.ACTIVE
