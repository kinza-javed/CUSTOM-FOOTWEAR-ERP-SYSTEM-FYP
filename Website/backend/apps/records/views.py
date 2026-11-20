from django.db.models import Count, F
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core import audit
from apps.core.audit import AuditedViewMixin
from apps.finance import ledgers
from apps.finance.views import parse_date_param
from apps.orders import services as order_services
from apps.orders.serializers import PaymentSerializer

from .models import BusinessContact, ContactActivity, ContactType
from .serializers import BusinessContactSerializer, ContactActivitySerializer, ReceivePaymentSerializer


def _contacts():
    return ledgers.annotate_balances(BusinessContact.objects.filter(is_active=True))


class ContactListCreateView(AuditedViewMixin, generics.ListCreateAPIView):
    """
    GET  ?type=BUYER|WORKER|SALESMAN|SUPPLIER|EXT_SELLER  &balance=dues|clear  &search=...
    POST create a contact.
    """

    serializer_class = BusinessContactSerializer
    filterset_fields = ["contact_type", "city", "country", "worker_is_active"]
    search_fields = ["full_name", "phone_primary", "email", "company_name", "city"]
    ordering_fields = ["full_name", "created_at"]

    def get_queryset(self):
        qs = _contacts()
        params = self.request.query_params
        ctype = (params.get("type") or "").upper()
        if ctype:
            if ctype not in ContactType.values:
                raise ValidationError({"type": "Unknown contact type."})
            qs = qs.filter(contact_type=ctype)
        balance = params.get("balance")
        if balance in ("dues", "clear"):
            qs = qs.annotate(_charged=F("_worker_earned") + F("_supplier_bought") + F("_salesman_cost")
                             + F("_buyer_billed"),
                             _paid=F("_worker_paid") + F("_supplier_paid") + F("_salesman_paid") + F("_buyer_paid"))
            qs = qs.exclude(_charged=F("_paid")) if balance == "dues" else qs.filter(_charged=F("_paid"))
        return qs


class ContactDetailView(AuditedViewMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = BusinessContactSerializer
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_queryset(self):
        return _contacts()

    def perform_destroy(self, instance):
        summary = ledgers.contact_summary(instance)
        if summary["balance"] != 0:
            raise ValidationError(f"{instance.full_name} still has an open balance of {summary['currency']} "
                                  f"{summary['balance']:,.2f}. Settle it before archiving the contact.")
        super().perform_destroy(instance)


class ContactStatementView(APIView):
    """GET a contact's ledger statement with running balance (?date_from=&date_to=)."""

    def get(self, request, pk):
        try:
            contact = BusinessContact.objects.get(pk=pk)
        except BusinessContact.DoesNotExist:
            return Response({"detail": "Contact not found."}, status=status.HTTP_404_NOT_FOUND)
        start = parse_date_param(request.query_params, "date_from")
        end = parse_date_param(request.query_params, "date_to")
        data = ledgers.statement(contact, start, end)
        data["contact"] = {"id": str(contact.pk), "full_name": contact.full_name, "contact_type": contact.contact_type}
        return Response(data)


class BuyerReceivePaymentView(APIView):
    """POST a lump-sum buyer payment; it is applied to the oldest unpaid invoices first."""

    def post(self, request, pk):
        serializer = ReceivePaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        payments = order_services.receive_buyer_payment(
            pk, amount=d["amount"], user=request.user, payment_date=d.get("payment_date"),
            method=d["payment_method"], reference=d["reference_number"], notes=d["notes"])
        for p in payments:
            audit.record(request, "CREATE", p, new=audit.snapshot(p))
        return Response(PaymentSerializer(payments, many=True).data, status=status.HTTP_201_CREATED)


class ContactActivityListCreateView(generics.ListCreateAPIView):
    serializer_class = ContactActivitySerializer

    def _contact(self):
        try:
            return BusinessContact.objects.get(pk=self.kwargs["pk"], is_active=True)
        except BusinessContact.DoesNotExist:
            raise ValidationError("Contact not found.")

    def get_queryset(self):
        return ContactActivity.objects.filter(contact_id=self.kwargs["pk"]).select_related("created_by")

    def perform_create(self, serializer):
        serializer.save(contact=self._contact(), created_by=self.request.user)


class ContactStatsView(APIView):
    def get(self, request):
        qs = _contacts()
        counts = dict(BusinessContact.objects.filter(is_active=True).values("contact_type")
                      .annotate(n=Count("id")).values_list("contact_type", "n"))
        receivable = sum((c._buyer_billed - c._buyer_paid for c in qs.filter(contact_type=ContactType.BUYER)), 0)
        worker_payable = sum((c._worker_earned - c._worker_paid for c in qs.filter(contact_type=ContactType.WORKER)), 0)
        supplier_payable = sum((c._supplier_bought - c._supplier_paid for c in qs.filter(
            contact_type__in=[ContactType.SUPPLIER, ContactType.EXT_SELLER])), 0)
        salesman_payable = sum((c._salesman_cost - c._salesman_paid
                                for c in qs.filter(contact_type=ContactType.SALESMAN)), 0)
        top_buyers = sorted(qs.filter(contact_type=ContactType.BUYER), key=lambda c: c._buyer_billed, reverse=True)[:5]
        return Response({
            "total_contacts": sum(counts.values()),
            "counts": {t: counts.get(t, 0) for t in ContactType.values},
            "active_workers": qs.filter(contact_type=ContactType.WORKER, worker_is_active=True).count(),
            "receivable_sar": float(receivable),
            "payable_workers_pkr": float(worker_payable),
            "payable_suppliers_pkr": float(supplier_payable),
            "payable_salesmen_sar": float(salesman_payable),
            "top_buyers": [{"id": str(c.pk), "full_name": c.full_name, "city": c.city,
                            "billed_sar": float(c._buyer_billed), "balance_sar": float(c._buyer_billed - c._buyer_paid)}
                           for c in top_buyers],
        })
