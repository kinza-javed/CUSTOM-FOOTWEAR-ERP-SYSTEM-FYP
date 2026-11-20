from decimal import Decimal

from django.utils import timezone
from rest_framework import serializers

from apps.records.models import BusinessContact, ContactType

from .models import Expense, LendingRecord, SalesmanLedgerEntry, SupplierPayment, SupplierPurchase


def _not_future(value):
    if value and value > timezone.localdate():
        raise serializers.ValidationError("Date cannot be in the future.")
    return value


class ContactOfTypeField(serializers.PrimaryKeyRelatedField):
    def __init__(self, *types, **kwargs):
        self.types = types
        super().__init__(**kwargs)

    def get_queryset(self):
        return BusinessContact.objects.filter(contact_type__in=self.types, is_active=True)


class ExpenseSerializer(serializers.ModelSerializer):
    recorded_by_name = serializers.CharField(source="recorded_by.full_name", read_only=True)
    category_display = serializers.CharField(source="get_category_display", read_only=True)
    related_contact_name = serializers.CharField(source="related_contact.full_name", read_only=True, default=None)

    class Meta:
        model = Expense
        fields = ("id", "title", "category", "category_display", "amount", "currency", "expense_date",
                  "vendor_name", "related_contact", "related_contact_name", "receipt_reference", "notes",
                  "recorded_by_name", "created_at")
        read_only_fields = ("id", "created_at")

    def validate_expense_date(self, value):
        return _not_future(value)


class SupplierPurchaseSerializer(serializers.ModelSerializer):
    supplier = ContactOfTypeField(ContactType.SUPPLIER, ContactType.EXT_SELLER)
    supplier_name = serializers.CharField(source="supplier.full_name", read_only=True)
    raw_material_name = serializers.CharField(source="raw_material.name", read_only=True, default=None)

    class Meta:
        model = SupplierPurchase
        fields = ("id", "supplier", "supplier_name", "purchase_date", "description", "raw_material",
                  "raw_material_name", "quantity", "amount", "invoice_reference", "notes", "is_active", "created_at")
        read_only_fields = ("id", "is_active", "created_at")

    def validate_purchase_date(self, value):
        return _not_future(value)

    def validate(self, attrs):
        if attrs.get("raw_material") and not attrs.get("quantity"):
            raise serializers.ValidationError({"quantity": "Enter the quantity bought for the selected material."})
        return attrs


class SupplierPaymentSerializer(serializers.ModelSerializer):
    supplier = ContactOfTypeField(ContactType.SUPPLIER, ContactType.EXT_SELLER)
    supplier_name = serializers.CharField(source="supplier.full_name", read_only=True)

    class Meta:
        model = SupplierPayment
        fields = ("id", "supplier", "supplier_name", "payment_date", "amount", "payment_method",
                  "reference_number", "notes", "is_active", "created_at")
        read_only_fields = ("id", "is_active", "created_at")

    def validate_payment_date(self, value):
        return _not_future(value)


class SalesmanLedgerEntrySerializer(serializers.ModelSerializer):
    salesman = ContactOfTypeField(ContactType.SALESMAN)
    salesman_name = serializers.CharField(source="salesman.full_name", read_only=True)
    entry_type_display = serializers.CharField(source="get_entry_type_display", read_only=True)

    class Meta:
        model = SalesmanLedgerEntry
        fields = ("id", "salesman", "salesman_name", "entry_type", "entry_type_display", "entry_date", "amount",
                  "expense_category", "salary_month", "description", "is_active", "created_at")
        read_only_fields = ("id", "is_active", "created_at")
        validators = []  # month uniqueness is checked in validate() with a clear message

    def validate_entry_date(self, value):
        return _not_future(value)

    def validate(self, attrs):
        kind = attrs["entry_type"]
        if kind == "SALARY":
            month = attrs.get("salary_month") or ""
            if not (len(month) == 7 and month[4] == "-" and month[:4].isdigit() and month[5:].isdigit()
                    and 1 <= int(month[5:]) <= 12):
                raise serializers.ValidationError({"salary_month": "Use the format YYYY-MM."})
            if SalesmanLedgerEntry.objects.filter(salesman=attrs["salesman"], entry_type="SALARY",
                                                  salary_month=month, is_active=True).exists():
                raise serializers.ValidationError({"salary_month": f"Salary for {month} is already posted."})
            attrs["expense_category"] = ""
        elif kind == "EXPENSE":
            if not attrs.get("expense_category"):
                raise serializers.ValidationError({"expense_category": "Choose an expense category."})
            attrs["salary_month"] = ""
        else:
            attrs["expense_category"] = ""
            attrs["salary_month"] = ""
        return attrs


class LendingRecordSerializer(serializers.ModelSerializer):
    contact = serializers.PrimaryKeyRelatedField(queryset=BusinessContact.objects.filter(is_active=True),
                                                 required=False, allow_null=True)
    balance_remaining = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    recorded_by_name = serializers.CharField(source="recorded_by.full_name", read_only=True)

    class Meta:
        model = LendingRecord
        fields = ("id", "contact", "buyer_name", "buyer_phone", "total_amount", "currency", "amount_repaid",
                  "balance_remaining", "status", "lending_date", "due_date", "notes", "recorded_by_name", "created_at")
        read_only_fields = ("id", "amount_repaid", "status", "created_at")
        extra_kwargs = {"buyer_name": {"required": False}}

    def validate(self, attrs):
        contact = attrs.get("contact")
        if contact is not None and not attrs.get("buyer_name"):
            attrs["buyer_name"] = contact.full_name
            attrs.setdefault("buyer_phone", contact.phone_primary)
        if not attrs.get("buyer_name", getattr(self.instance, "buyer_name", "")):
            raise serializers.ValidationError({"buyer_name": "Enter the borrower's name or select a contact."})
        lending_date = attrs.get("lending_date", getattr(self.instance, "lending_date", None))
        due_date = attrs.get("due_date", getattr(self.instance, "due_date", None))
        if lending_date and due_date and due_date < lending_date:
            raise serializers.ValidationError({"due_date": "Due date cannot be before the lending date."})
        if self.instance is not None and "total_amount" in attrs and attrs["total_amount"] < self.instance.amount_repaid:
            raise serializers.ValidationError({"total_amount": "Cannot be less than the amount already repaid."})
        return attrs


class AmountSerializer(serializers.Serializer):
    amount = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=Decimal("0.01"))
    date = serializers.DateField(required=False, allow_null=True)
    payment_method = serializers.CharField(required=False, allow_blank=True, default="CASH", max_length=15)
    reference_number = serializers.CharField(required=False, allow_blank=True, default="", max_length=100)
    notes = serializers.CharField(required=False, allow_blank=True, default="", max_length=1000)


class VoidSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=500)
