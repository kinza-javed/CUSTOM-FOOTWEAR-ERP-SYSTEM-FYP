from decimal import Decimal

from rest_framework import serializers

from apps.finance.models import Payment, PaymentMethod

from .models import Order, OrderItem, OrderItemAllocation, OrderStatus, OrderStatusHistory


class AllocationSerializer(serializers.ModelSerializer):
    batch_number = serializers.CharField(source="shipment_item.batch.batch_number", read_only=True, default=None)

    class Meta:
        model = OrderItemAllocation
        fields = ("location", "quantity", "batch_number")


class OrderItemSerializer(serializers.ModelSerializer):
    allocations = AllocationSerializer(many=True, read_only=True)
    product_id = serializers.UUIDField(source="variant.product_id", read_only=True)

    class Meta:
        model = OrderItem
        fields = ("id", "variant", "product_id", "product_name", "variant_sku", "size", "color",
                  "quantity", "unit_price", "line_total", "allocations")
        read_only_fields = fields


class OrderStatusHistorySerializer(serializers.ModelSerializer):
    changed_by_name = serializers.CharField(source="changed_by.full_name", read_only=True, default="System")

    class Meta:
        model = OrderStatusHistory
        fields = ("id", "from_status", "to_status", "changed_by_name", "notes", "timestamp")
        read_only_fields = fields


class PaymentSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source="order.order_number", read_only=True)
    buyer_name = serializers.CharField(source="order.buyer_name", read_only=True)
    buyer_id = serializers.UUIDField(source="order.buyer_id", read_only=True)
    currency = serializers.CharField(source="order.currency", read_only=True)
    received_by_name = serializers.CharField(source="received_by.full_name", read_only=True)

    class Meta:
        model = Payment
        fields = ("id", "order", "order_number", "buyer_id", "buyer_name", "amount", "currency", "payment_method",
                  "payment_date", "reference_number", "received_by_name", "notes", "is_active", "created_at")
        read_only_fields = fields


class OrderListSerializer(serializers.ModelSerializer):
    balance_due = serializers.DecimalField(max_digits=14, decimal_places=2, read_only=True)
    is_overdue = serializers.BooleanField(read_only=True)
    total_quantity = serializers.IntegerField(read_only=True)
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True)

    class Meta:
        model = Order
        fields = ("id", "order_number", "buyer", "buyer_name", "buyer_phone", "status", "payment_status",
                  "subtotal", "discount_amount", "shipping_charge", "total_amount", "amount_paid", "balance_due",
                  "currency", "total_quantity", "smart_skip_applied", "order_date", "due_date", "is_overdue",
                  "created_by_name", "created_at")
        read_only_fields = fields


class OrderDetailSerializer(OrderListSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    status_history = OrderStatusHistorySerializer(many=True, read_only=True)
    payments = serializers.SerializerMethodField()

    class Meta(OrderListSerializer.Meta):
        fields = OrderListSerializer.Meta.fields + (
            "buyer_address", "expected_delivery", "delivered_date", "notes", "items", "status_history", "payments")
        read_only_fields = fields

    def get_payments(self, obj):
        return PaymentSerializer(obj.payments.filter(is_active=True).order_by("payment_date", "created_at"),
                                 many=True).data


class OrderNotesSerializer(serializers.ModelSerializer):
    """The only invoice fields that may be edited after creation."""

    class Meta:
        model = Order
        fields = ("notes", "expected_delivery", "due_date")

    def validate_due_date(self, value):
        if value and value < self.instance.order_date:
            raise serializers.ValidationError("Due date cannot be before the invoice date.")
        return value


class InvoiceLineSerializer(serializers.Serializer):
    variant_id = serializers.UUIDField()
    quantity = serializers.IntegerField(min_value=1, max_value=100000, help_text="Dozens")
    unit_price = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0, required=False,
                                          allow_null=True, help_text="SAR per dozen; defaults to list price")


class InvoiceCreateSerializer(serializers.Serializer):
    buyer_id = serializers.UUIDField()
    items = InvoiceLineSerializer(many=True, allow_empty=False)
    order_date = serializers.DateField(required=False, allow_null=True)
    due_date = serializers.DateField(required=False, allow_null=True)
    expected_delivery = serializers.DateField(required=False, allow_null=True)
    discount_amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0, required=False, default=0)
    shipping_charge = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0, required=False, default=0)
    upfront_payment = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=0, required=False, default=0)
    payment_method = serializers.ChoiceField(choices=PaymentMethod.choices, required=False, default="CASH")
    allow_smart_skip = serializers.BooleanField(required=False, default=True)
    override_credit_limit = serializers.BooleanField(required=False, default=False)
    notes = serializers.CharField(required=False, allow_blank=True, max_length=2000, default="")
    idempotency_key = serializers.CharField(required=False, allow_null=True, allow_blank=True, max_length=255)


class AllocationPreviewSerializer(serializers.Serializer):
    items = InvoiceLineSerializer(many=True, allow_empty=False)
    allow_smart_skip = serializers.BooleanField(required=False, default=True)


class OrderStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=OrderStatus.choices)
    notes = serializers.CharField(required=False, allow_blank=True, max_length=1000, default="")


class PaymentCreateSerializer(serializers.Serializer):
    amount = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=Decimal("0.01"))
    payment_date = serializers.DateField(required=False, allow_null=True)
    payment_method = serializers.ChoiceField(choices=PaymentMethod.choices, default="CASH")
    reference_number = serializers.CharField(required=False, allow_blank=True, max_length=100, default="")
    notes = serializers.CharField(required=False, allow_blank=True, max_length=1000, default="")


class VoidSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=500)
