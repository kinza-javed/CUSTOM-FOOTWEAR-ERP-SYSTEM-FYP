from django.utils import timezone
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core import audit
from apps.core.audit import AuditedViewMixin

from . import services
from .models import ProductionLog, ProductionOperation, UpperTrackingPool, WorkerPayment
from .serializers import (
    ProductionLogSerializer,
    ProductionOperationSerializer,
    UpperTrackingPoolSerializer,
    VoidSerializer,
    WorkerPaymentSerializer,
)


class ProductionOperationListCreate(AuditedViewMixin, generics.ListCreateAPIView):
    serializer_class = ProductionOperationSerializer
    queryset = ProductionOperation.objects.filter(is_active=True)
    pagination_class = None


class ProductionOperationDetail(AuditedViewMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ProductionOperationSerializer
    queryset = ProductionOperation.objects.filter(is_active=True)
    http_method_names = ["get", "patch", "delete", "head", "options"]


def _date_filters(qs, params, field="date"):
    if params.get("date_from"):
        qs = qs.filter(**{f"{field}__gte": params["date_from"]})
    if params.get("date_to"):
        qs = qs.filter(**{f"{field}__lte": params["date_to"]})
    return qs


class ProductionLogListCreate(generics.ListCreateAPIView):
    serializer_class = ProductionLogSerializer
    filterset_fields = ["worker", "operation", "product_variant", "product_variant__product", "is_active"]
    search_fields = ["worker__full_name", "product_variant__product__name", "product_variant__sku", "operation__name"]
    ordering_fields = ["date", "created_at", "total_earned", "quantity_dozens"]

    def get_queryset(self):
        qs = ProductionLog.objects.select_related(
            "worker", "product_variant__product", "operation", "recorded_by")
        if "is_active" not in self.request.query_params:
            qs = qs.filter(is_active=True)
        return _date_filters(qs, self.request.query_params)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        log = services.create_log(user=request.user, worker=d["worker"], product_variant=d["product_variant"],
                                  operation=d["operation"], quantity_dozens=d["quantity_dozens"],
                                  rate_per_dozen=d["rate_per_dozen"], date=d["date"], notes=d.get("notes", ""))
        audit.record(request, "CREATE", log, new=audit.snapshot(log))
        return Response(self.get_serializer(log).data, status=status.HTTP_201_CREATED)


class ProductionLogDetail(generics.RetrieveAPIView):
    serializer_class = ProductionLogSerializer
    queryset = ProductionLog.objects.select_related("worker", "product_variant__product", "operation")


class ProductionLogVoid(APIView):
    def post(self, request, pk):
        serializer = VoidSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        log = services.void_log(pk, user=request.user, reason=serializer.validated_data["reason"])
        audit.record(request, "DELETE", log, new={"void_reason": log.void_reason})
        return Response(ProductionLogSerializer(log).data)


class WorkerPaymentListCreate(generics.ListCreateAPIView):
    serializer_class = WorkerPaymentSerializer
    filterset_fields = ["worker", "is_advance", "is_active"]
    ordering_fields = ["date", "amount", "created_at"]

    def get_queryset(self):
        qs = WorkerPayment.objects.select_related("worker", "recorded_by")
        if "is_active" not in self.request.query_params:
            qs = qs.filter(is_active=True)
        return _date_filters(qs, self.request.query_params)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        payment = services.create_payment(worker=d["worker"], amount=d["amount"],
                                          date=d.get("date") or timezone.localdate(),
                                          is_advance=d.get("is_advance", False), notes=d.get("notes", ""),
                                          user=request.user)
        audit.record(request, "CREATE", payment, new=audit.snapshot(payment))
        return Response(self.get_serializer(payment).data, status=status.HTTP_201_CREATED)


class WorkerPaymentVoid(APIView):
    def post(self, request, pk):
        serializer = VoidSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        payment = services.void_payment(pk, reason=serializer.validated_data["reason"])
        audit.record(request, "DELETE", payment, new={"void_reason": payment.void_reason})
        return Response(WorkerPaymentSerializer(payment).data)


class UpperPoolList(generics.ListAPIView):
    serializer_class = UpperTrackingPoolSerializer
    pagination_class = None

    def get_queryset(self):
        return UpperTrackingPool.objects.select_related("product").filter(product__is_active=True)
