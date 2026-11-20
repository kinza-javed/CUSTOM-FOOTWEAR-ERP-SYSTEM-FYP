from django.utils import timezone
from rest_framework import serializers

from .models import ProductionLog, ProductionOperation, UpperTrackingPool, WorkerPayment


class ProductionOperationSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductionOperation
        fields = ("id", "name", "description", "sequence", "default_rate_per_dozen",
                  "is_upper_creator", "is_upper_consumer", "is_final_step", "is_active")
        read_only_fields = ("id", "is_active")

    def validate(self, attrs):
        creator = attrs.get("is_upper_creator", getattr(self.instance, "is_upper_creator", False))
        consumer = attrs.get("is_upper_consumer", getattr(self.instance, "is_upper_consumer", False))
        if creator and consumer:
            raise serializers.ValidationError("An operation cannot both create and consume uppers.")
        return attrs


class ProductionLogSerializer(serializers.ModelSerializer):
    worker_name = serializers.CharField(source="worker.full_name", read_only=True)
    product_id = serializers.UUIDField(source="product_variant.product_id", read_only=True)
    product_name = serializers.CharField(source="product_variant.product.name", read_only=True)
    sku = serializers.CharField(source="product_variant.sku", read_only=True)
    size = serializers.CharField(source="product_variant.size", read_only=True)
    color = serializers.CharField(source="product_variant.color", read_only=True)
    shoe_model = serializers.CharField(source="product_variant.shoe_model", read_only=True)
    operation_name = serializers.CharField(source="operation.name", read_only=True)
    recorded_by_name = serializers.CharField(source="recorded_by.full_name", read_only=True, default=None)

    class Meta:
        model = ProductionLog
        fields = ("id", "worker", "worker_name", "product_variant", "product_id", "product_name", "sku", "size",
                  "color", "shoe_model", "operation", "operation_name", "quantity_dozens", "rate_per_dozen",
                  "total_earned", "date", "notes", "is_active", "void_reason", "recorded_by_name", "created_at")
        read_only_fields = ("id", "total_earned", "is_active", "void_reason", "created_at")
        extra_kwargs = {"rate_per_dozen": {"required": False}, "date": {"required": False}}

    def validate_date(self, value):
        if value > timezone.localdate():
            raise serializers.ValidationError("Date cannot be in the future.")
        return value

    def validate(self, attrs):
        if attrs.get("rate_per_dozen") is None:
            attrs["rate_per_dozen"] = attrs["operation"].default_rate_per_dozen
        attrs.setdefault("date", timezone.localdate())
        if not attrs["operation"].is_active:
            raise serializers.ValidationError({"operation": "This operation is archived."})
        return attrs


class WorkerPaymentSerializer(serializers.ModelSerializer):
    worker_name = serializers.CharField(source="worker.full_name", read_only=True)
    recorded_by_name = serializers.CharField(source="recorded_by.full_name", read_only=True, default=None)

    class Meta:
        model = WorkerPayment
        fields = ("id", "worker", "worker_name", "amount", "date", "is_advance", "notes", "is_active",
                  "void_reason", "recorded_by_name", "created_at")
        read_only_fields = ("id", "is_active", "void_reason", "created_at")
        extra_kwargs = {"date": {"required": False}}

    def validate_date(self, value):
        if value > timezone.localdate():
            raise serializers.ValidationError("Date cannot be in the future.")
        return value


class UpperTrackingPoolSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)

    class Meta:
        model = UpperTrackingPool
        fields = ("id", "product", "product_name", "available_dozens", "updated_at")
        read_only_fields = fields


class VoidSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=500)
