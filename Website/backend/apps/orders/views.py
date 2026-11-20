from django.db.models import Sum
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core import audit
from apps.finance.models import Payment

from . import services
from .models import Order, OrderStatus
from .serializers import (
    AllocationPreviewSerializer,
    InvoiceCreateSerializer,
    OrderDetailSerializer,
    OrderListSerializer,
    OrderNotesSerializer,
    OrderStatusUpdateSerializer,
    PaymentCreateSerializer,
    PaymentSerializer,
    VoidSerializer,
)


def _detail_queryset():
    return Order.objects.select_related("created_by").prefetch_related(
        "items__allocations__shipment_item__batch", "items__variant", "status_history__changed_by",
        "payments__received_by")


class OrderListView(generics.ListAPIView):
    serializer_class = OrderListSerializer
    filterset_fields = ["status", "payment_status", "buyer", "smart_skip_applied"]
    search_fields = ["order_number", "buyer_name", "buyer_phone", "items__variant_sku", "items__product_name"]
    ordering_fields = ["created_at", "total_amount", "order_date", "due_date"]

    def get_queryset(self):
        qs = Order.objects.select_related("created_by").filter(is_active=True).distinct()
        params = self.request.query_params
        if params.get("date_from"):
            qs = qs.filter(order_date__gte=params["date_from"])
        if params.get("date_to"):
            qs = qs.filter(order_date__lte=params["date_to"])
        if params.get("overdue") == "true":
            qs = qs.filter(due_date__lt=timezone.localdate(), status__in=services.REVENUE_STATUSES,
                           payment_status__in=["UNPAID", "PARTIAL"])
        return qs


class OrderDetailView(generics.RetrieveUpdateAPIView):
    http_method_names = ["get", "patch", "head", "options"]

    def get_queryset(self):
        return _detail_queryset().filter(is_active=True)

    def get_serializer_class(self):
        return OrderNotesSerializer if self.request.method == "PATCH" else OrderDetailSerializer

    def update(self, request, *args, **kwargs):
        order = self.get_object()
        old = audit.snapshot(order)
        serializer = OrderNotesSerializer(order, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        audit.record(request, "UPDATE", order, old=old, new=audit.snapshot(order))
        return Response(OrderDetailSerializer(self.get_queryset().get(pk=order.pk)).data)


class OrderCreateView(APIView):
    """POST: create a sales invoice. Stock is deducted with Smart Skip fulfilment."""

    def post(self, request):
        serializer = InvoiceCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order, created = services.create_invoice(data=serializer.validated_data, user=request.user)
        if created:
            audit.record(request, "CREATE", order, new=audit.snapshot(order))
        data = OrderDetailSerializer(_detail_queryset().get(pk=order.pk)).data
        return Response(data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class AllocationPreviewView(APIView):
    """POST: show where each line would be fulfilled from, without changing anything."""

    def post(self, request):
        serializer = AllocationPreviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(services.preview_allocation(serializer.validated_data["items"],
                                                    serializer.validated_data["allow_smart_skip"]))


class OrderStatusUpdateView(APIView):
    def post(self, request, pk):
        serializer = OrderStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order = services.change_status(pk, serializer.validated_data["status"], user=request.user,
                                       notes=serializer.validated_data["notes"])
        audit.record(request, "UPDATE", order, new={"status": order.status})
        return Response(OrderDetailSerializer(_detail_queryset().get(pk=order.pk)).data)


class OrderPaymentCreateView(APIView):
    def post(self, request, pk):
        serializer = PaymentCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        payment = services.record_payment(pk, amount=d["amount"], user=request.user,
                                          payment_date=d.get("payment_date"), method=d["payment_method"],
                                          reference=d["reference_number"], notes=d["notes"])
        audit.record(request, "CREATE", payment, new=audit.snapshot(payment))
        return Response(PaymentSerializer(payment).data, status=status.HTTP_201_CREATED)


class PaymentListView(generics.ListAPIView):
    serializer_class = PaymentSerializer
    filterset_fields = ["payment_method", "order", "order__buyer"]
    ordering_fields = ["payment_date", "amount"]

    def get_queryset(self):
        return Payment.objects.select_related("order", "received_by").filter(is_active=True)


class PaymentVoidView(APIView):
    def post(self, request, pk):
        serializer = VoidSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payment = services.void_payment(pk, user=request.user, reason=serializer.validated_data["reason"])
        audit.record(request, "DELETE", payment, new={"reason": serializer.validated_data["reason"]})
        return Response(PaymentSerializer(payment).data)


class OrderStatsView(APIView):
    def get(self, request):
        qs = Order.objects.filter(is_active=True)
        revenue_qs = qs.filter(status__in=services.REVENUE_STATUSES)
        totals = revenue_qs.aggregate(billed=Sum("total_amount"), paid=Sum("amount_paid"))
        billed = totals["billed"] or 0
        paid = totals["paid"] or 0
        today = timezone.localdate()
        return Response({
            "total_orders": qs.count(),
            "active": qs.filter(status__in=[OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.SHIPPED]).count(),
            "confirmed": qs.filter(status=OrderStatus.CONFIRMED).count(),
            "processing": qs.filter(status=OrderStatus.PROCESSING).count(),
            "shipped": qs.filter(status=OrderStatus.SHIPPED).count(),
            "delivered": qs.filter(status=OrderStatus.DELIVERED).count(),
            "cancelled": qs.filter(status=OrderStatus.CANCELLED).count(),
            "returned": qs.filter(status=OrderStatus.RETURNED).count(),
            "currency": "SAR",
            "total_billed": float(billed),
            "total_paid": float(paid),
            "outstanding": float(billed - paid),
            "overdue_count": revenue_qs.filter(due_date__lt=today, payment_status__in=["UNPAID", "PARTIAL"]).count(),
            "smart_skip_count": revenue_qs.filter(smart_skip_applied=True).count(),
        })
