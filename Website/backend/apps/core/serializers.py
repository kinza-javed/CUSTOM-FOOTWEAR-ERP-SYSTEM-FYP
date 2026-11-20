from rest_framework import serializers

from .models import AuditLog, Company


class CompanySerializer(serializers.ModelSerializer):
    class Meta:
        model = Company
        fields = ("id", "name", "tagline", "logo", "owner_name", "email", "phone", "address_pakistan",
                  "address_saudi", "currency_primary", "currency_secondary", "tax_id", "sar_to_pkr_rate",
                  "default_shipment_cost_per_dozen_sar", "default_credit_days", "updated_at")
        read_only_fields = ("id", "currency_primary", "currency_secondary", "updated_at")


class AuditLogSerializer(serializers.ModelSerializer):
    user_email = serializers.CharField(source="user.email", read_only=True, default="System")

    class Meta:
        model = AuditLog
        fields = ("id", "timestamp", "user", "user_email", "action", "model_name", "object_id",
                  "old_values", "new_values", "ip_address")
        read_only_fields = fields
