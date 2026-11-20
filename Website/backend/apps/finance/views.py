from django.db import transaction
from django.db.models import F
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core import audit
from apps.core.audit import AuditedViewMixin
from apps.inventory.models import RawMaterial

from .models import Expense, LendingRecord, SalesmanLedgerEntry, SupplierPayment, SupplierPurchase
from .profit_loss import profit_and_loss, resolve_period
from .serializers import (
    AmountSerializer,
    ExpenseSerializer,
    LendingRecordSerializer,
    SalesmanLedgerEntrySerializer,
    SupplierPaymentSerializer,
    SupplierPurchaseSerializer,
    VoidSerializer,
)


def parse_date_param(params, name):
    raw = params.get(name)
    if not raw:
        return None
    try:
        value = parse_date(raw)
    except ValueError:
        value = None
    if value is None:
        raise ValidationError({name: "Use the date format YYYY-MM-DD."})
    return value


class DateRangeMixin:
    date_field = "date"

    def filter_dates(self, qs):
        params = self.request.query_params
        start, end = parse_date_param(params, "date_from"), parse_date_param(params, "date_to")
        if start:
            qs = qs.filter(**{f"{self.date_field}__gte": start})
        if end:
            qs = qs.filter(**{f"{self.date_field}__lte": end})
        return qs


class RecordedByMixin:
    def perform_create(self, serializer):
        instance = serializer.save(recorded_by=self.request.user)
        audit.record(self.request, "CREATE", instance, new=audit.snapshot(instance))
        return instance


# ── General expenses ───────────────────────────────────────
class ExpenseListCreateView(DateRangeMixin, RecordedByMixin, generics.ListCreateAPIView):
    serializer_class = ExpenseSerializer
    filterset_fields = ["category", "currency", "related_contact"]
    search_fields = ["title", "vendor_name", "notes"]
    ordering_fields = ["expense_date", "amount"]
    date_field = "expense_date"

    def get_queryset(self):
        return self.filter_dates(Expense.objects.select_related("recorded_by", "related_contact").filter(is_active=True))


class ExpenseDetailView(AuditedViewMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ExpenseSerializer
    queryset = Expense.objects.filter(is_active=True)
    http_method_names = ["get", "patch", "delete", "head", "options"]


# ── Voidable ledger lists ──────────────────────────────────
class VoidView(APIView):
    model = None

    def on_void(self, instance):
        """Hook for side effects of voiding."""

    def post(self, request, pk):
        serializer = VoidSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            try:
                instance = self.model.objects.select_for_update().get(pk=pk, is_active=True)
            except self.model.DoesNotExist:
                return Response({"detail": "Record not found or already voided."}, status=status.HTTP_404_NOT_FOUND)
            self.on_void(instance)
            instance.is_active = False
            reason = serializer.validated_data["reason"]
            if hasattr(instance, "notes"):
                instance.notes = (instance.notes + f"\nVoided: {reason}").strip()
            else:  # SalesmanLedgerEntry keeps a short description only
                instance.description = f"{instance.description} [voided: {reason}]".strip()[:255]
            instance.save()
            audit.record(request, "DELETE", instance, new={"reason": serializer.validated_data["reason"]})
        return Response({"detail": "Voided."})


class SupplierPurchaseListCreateView(DateRangeMixin, generics.ListCreateAPIView):
    serializer_class = SupplierPurchaseSerializer
    filterset_fields = ["supplier", "raw_material"]
    search_fields = ["description", "invoice_reference", "supplier__full_name"]
    ordering_fields = ["purchase_date", "amount"]
    date_field = "purchase_date"

    def get_queryset(self):
        return self.filter_dates(SupplierPurchase.objects.select_related("supplier", "raw_material")
                                 .filter(is_active=True))

    @transaction.atomic
    def perform_create(self, serializer):
        purchase = serializer.save(recorded_by=self.request.user)
        if purchase.raw_material_id and purchase.quantity:
            RawMaterial.objects.filter(pk=purchase.raw_material_id).update(
                current_stock=F("current_stock") + purchase.quantity)
        audit.record(self.request, "CREATE", purchase, new=audit.snapshot(purchase))


class SupplierPurchaseVoidView(VoidView):
    model = SupplierPurchase

    def on_void(self, instance):
        if instance.raw_material_id and instance.quantity:
            material = RawMaterial.objects.select_for_update().get(pk=instance.raw_material_id)
            if material.current_stock < instance.quantity:
                raise ValidationError("This material has already been used; adjust the material stock first.")
            material.current_stock -= instance.quantity
            material.save(update_fields=["current_stock", "updated_at", "version"])


class SupplierPaymentListCreateView(DateRangeMixin, RecordedByMixin, generics.ListCreateAPIView):
    serializer_class = SupplierPaymentSerializer
    filterset_fields = ["supplier", "payment_method"]
    ordering_fields = ["payment_date", "amount"]
    date_field = "payment_date"

    def get_queryset(self):
        return self.filter_dates(SupplierPayment.objects.select_related("supplier").filter(is_active=True))


class SupplierPaymentVoidView(VoidView):
    model = SupplierPayment


class SalesmanEntryListCreateView(DateRangeMixin, RecordedByMixin, generics.ListCreateAPIView):
    serializer_class = SalesmanLedgerEntrySerializer
    filterset_fields = ["salesman", "entry_type", "expense_category"]
    ordering_fields = ["entry_date", "amount"]
    date_field = "entry_date"

    def get_queryset(self):
        return self.filter_dates(SalesmanLedgerEntry.objects.select_related("salesman").filter(is_active=True))


class SalesmanEntryVoidView(VoidView):
    model = SalesmanLedgerEntry


# ── Lending ────────────────────────────────────────────────
class LendingListCreateView(DateRangeMixin, RecordedByMixin, generics.ListCreateAPIView):
    serializer_class = LendingRecordSerializer
    filterset_fields = ["status", "currency", "contact"]
    search_fields = ["buyer_name", "buyer_phone"]
    date_field = "lending_date"

    def get_queryset(self):
        return self.filter_dates(LendingRecord.objects.select_related("recorded_by").filter(is_active=True))


class LendingDetailView(AuditedViewMixin, generics.RetrieveUpdateAPIView):
    serializer_class = LendingRecordSerializer
    queryset = LendingRecord.objects.filter(is_active=True)
    http_method_names = ["get", "patch", "head", "options"]


class LendingRepayView(APIView):
    def post(self, request, pk):
        serializer = AmountSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        amount = serializer.validated_data["amount"]
        with transaction.atomic():
            try:
                loan = LendingRecord.objects.select_for_update().get(pk=pk, is_active=True)
            except LendingRecord.DoesNotExist:
                return Response({"detail": "Loan not found."}, status=status.HTTP_404_NOT_FOUND)
            if loan.status == LendingRecord.LendingStatus.WRITTEN_OFF:
                raise ValidationError("This loan was written off.")
            if amount > loan.balance_remaining:
                raise ValidationError({"amount": f"Amount exceeds the remaining balance of {loan.balance_remaining}."})
            loan.amount_repaid += amount
            loan.refresh_status()
            note = serializer.validated_data.get("notes") or ""
            loan.notes = (loan.notes + f"\n{timezone.localdate()}: repaid {amount} {loan.currency}. {note}").strip()
            loan.save()
            audit.record(request, "UPDATE", loan, new={"repaid": str(amount)})
        return Response(LendingRecordSerializer(loan).data)


class LendingWriteOffView(APIView):
    def post(self, request, pk):
        serializer = VoidSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            try:
                loan = LendingRecord.objects.select_for_update().get(pk=pk, is_active=True)
            except LendingRecord.DoesNotExist:
                return Response({"detail": "Loan not found."}, status=status.HTTP_404_NOT_FOUND)
            if loan.status == LendingRecord.LendingStatus.SETTLED:
                raise ValidationError("A settled loan cannot be written off.")
            loan.status = LendingRecord.LendingStatus.WRITTEN_OFF
            loan.notes = (loan.notes + f"\nWritten off: {serializer.validated_data['reason']}").strip()
            loan.save()
            audit.record(request, "UPDATE", loan, new={"status": loan.status})
        return Response(LendingRecordSerializer(loan).data)


# ── Profit & loss ──────────────────────────────────────────
class ProfitLossView(APIView):
    """GET ?period=month|quarter|year|all  or  ?date_from=YYYY-MM-DD&date_to=YYYY-MM-DD"""

    def get(self, request):
        params = request.query_params
        period = params.get("period", "month")
        if period not in ("month", "quarter", "year", "all"):
            raise ValidationError({"period": "Use month, quarter, year or all."})
        start, end = resolve_period(period, parse_date_param(params, "date_from"), parse_date_param(params, "date_to"))
        if start and end and start > end:
            raise ValidationError({"date_from": "Start date must be before the end date."})
        data = profit_and_loss(start, end)
        data["period"] = period
        return Response(data)
