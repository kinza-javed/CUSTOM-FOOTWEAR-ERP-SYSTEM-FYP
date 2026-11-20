from decimal import Decimal

from rest_framework import serializers

from apps.finance import ledgers

from .models import BusinessContact, ContactActivity, ContactType

TYPE_FIELDS = {
    ContactType.BUYER: {"buyer_credit_limit"},
    ContactType.WORKER: {"worker_role", "worker_join_date", "worker_leave_date", "worker_is_active",
                         "worker_specialty"},
    ContactType.SALESMAN: {"salesman_territory", "salary_sar", "salary_day"},
    ContactType.SUPPLIER: {"supplier_material_type", "supplier_payment_terms"},
    ContactType.EXT_SELLER: {"supplier_material_type", "supplier_payment_terms"},
}
ALL_TYPE_FIELDS = set().union(*TYPE_FIELDS.values())


class ContactActivitySerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default="System")

    class Meta:
        model = ContactActivity
        fields = ("id", "activity_type", "title", "description", "amount", "created_by_name", "timestamp")
        read_only_fields = ("id", "created_by_name", "timestamp")


class BusinessContactSerializer(serializers.ModelSerializer):
    initials = serializers.CharField(read_only=True)
    contact_type_display = serializers.CharField(source="get_contact_type_display", read_only=True)
    ledger = serializers.SerializerMethodField()

    class Meta:
        model = BusinessContact
        fields = (
            "id", "contact_type", "contact_type_display", "full_name", "initials", "phone_primary",
            "phone_secondary", "email", "company_name", "address", "city", "country", "avatar_color", "notes",
            "buyer_credit_limit", "worker_role", "worker_join_date", "worker_leave_date", "worker_is_active",
            "worker_specialty", "salesman_territory", "salary_sar", "salary_day", "supplier_material_type",
            "supplier_payment_terms", "is_active", "created_at", "ledger",
        )
        read_only_fields = ("id", "is_active", "created_at")

    def get_ledger(self, obj):
        if hasattr(obj, "_worker_earned"):
            summary = ledgers.summary_from_annotations(obj)
        else:
            summary = ledgers.contact_summary(obj)
        return {k: (float(v) if not isinstance(v, str) else v) for k, v in summary.items()}

    def validate_full_name(self, value):
        value = " ".join(value.split())
        if not value:
            raise serializers.ValidationError("Name is required.")
        return value

    def validate(self, attrs):
        contact_type = attrs.get("contact_type", getattr(self.instance, "contact_type", None))
        if self.instance is not None and "contact_type" in attrs and attrs["contact_type"] != self.instance.contact_type:
            raise serializers.ValidationError({"contact_type": "The contact type cannot be changed after creation."})
        allowed = TYPE_FIELDS.get(contact_type, set())
        for field in ALL_TYPE_FIELDS - allowed:
            attrs.pop(field, None)  # ignore fields that do not apply to this contact type
        join = attrs.get("worker_join_date", getattr(self.instance, "worker_join_date", None))
        leave = attrs.get("worker_leave_date", getattr(self.instance, "worker_leave_date", None))
        if join and leave and leave < join:
            raise serializers.ValidationError({"worker_leave_date": "Leave date cannot be before the join date."})
        if contact_type == ContactType.SALESMAN and attrs.get("salary_sar") is not None and not attrs.get(
                "salary_day", getattr(self.instance, "salary_day", None)):
            attrs["salary_day"] = 1
        return attrs


class ReceivePaymentSerializer(serializers.Serializer):
    amount = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=Decimal("0.01"))
    payment_date = serializers.DateField(required=False, allow_null=True)
    payment_method = serializers.ChoiceField(
        choices=[("CASH", "Cash"), ("BANK", "Bank"), ("JAZZCASH", "JazzCash"), ("EASYPAISA", "Easypaisa"),
                 ("CHEQUE", "Cheque"), ("OTHER", "Other")], default="CASH")
    reference_number = serializers.CharField(required=False, allow_blank=True, default="", max_length=100)
    notes = serializers.CharField(required=False, allow_blank=True, default="", max_length=1000)
