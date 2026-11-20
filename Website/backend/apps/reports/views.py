from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.finance import ledgers
from apps.finance.models import Expense
from apps.finance.profit_loss import profit_and_loss, resolve_period
from apps.finance.views import parse_date_param
from apps.inventory.models import Product
from apps.orders.models import Order
from apps.production.models import ProductionLog
from apps.records.models import BusinessContact

from . import analytics, pdf
from .exports import tabular_response


def _fmt(request):
    fmt = request.query_params.get("format", "csv")
    if fmt not in ("csv", "xlsx"):
        raise ValidationError({"format": "Use csv or xlsx."})
    return fmt


def _range(request):
    start = parse_date_param(request.query_params, "date_from")
    end = parse_date_param(request.query_params, "date_to")
    if start and end and start > end:
        raise ValidationError({"date_from": "Start date must be before the end date."})
    return start, end


def _pdf(content, filename):
    response = HttpResponse(content, content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    return response


# ── Analytics (JSON) ───────────────────────────────────────
class MasterReportView(APIView):
    def get(self, request):
        return Response(analytics.master_report())


class SalesAnalyticsView(APIView):
    def get(self, request):
        start, end = _range(request)
        return Response(analytics.sales_analytics(start, end))


class ProductProfitabilityView(APIView):
    def get(self, request):
        start, end = _range(request)
        return Response(analytics.product_profitability(start, end))


# ── CSV / Excel exports ────────────────────────────────────
class ExportProductsView(APIView):
    def get(self, request):
        rows = []
        for p in Product.objects.filter(is_active=True).select_related("category").prefetch_related("variants"):
            for v in p.variants.all():
                if v.is_active:
                    rows.append([p.name, p.category.name, v.sku, v.size, v.color, v.shoe_model, v.stock_pk,
                                 v.stock_transit, v.stock_ksa, v.stock_quantity, v.effective_price, p.total_cost])
        headers = ["Product", "Category", "SKU", "Size", "Colour", "Model", "PK (dz)", "Transit (dz)", "KSA (dz)",
                   "Total (dz)", "Price (SAR/dz)", "Std cost (PKR/dz)"]
        return tabular_response(_fmt(request), "inventory", headers, rows, "Inventory")


class ExportOrdersView(APIView):
    def get(self, request):
        start, end = _range(request)
        qs = Order.objects.filter(is_active=True).order_by("-order_date", "-created_at")
        if start:
            qs = qs.filter(order_date__gte=start)
        if end:
            qs = qs.filter(order_date__lte=end)
        rows = [[o.order_number, o.order_date, o.due_date, o.buyer_name, o.get_status_display(),
                 o.get_payment_status_display(), o.total_amount, o.amount_paid, o.balance_due,
                 "Yes" if o.smart_skip_applied else "No"] for o in qs]
        headers = ["Invoice", "Date", "Due", "Buyer", "Status", "Payment", "Total (SAR)", "Paid (SAR)",
                   "Balance (SAR)", "Smart Skip"]
        return tabular_response(_fmt(request), "invoices", headers, rows, "Invoices")


class ExportContactsView(APIView):
    def get(self, request):
        contacts = ledgers.annotate_balances(BusinessContact.objects.filter(is_active=True)).order_by(
            "contact_type", "full_name")
        rows = []
        for c in contacts:
            s = ledgers.summary_from_annotations(c)
            rows.append([c.full_name, c.get_contact_type_display(), c.phone_primary, c.email, c.company_name, c.city,
                         c.country, s["currency"], s["charged"], s["paid"], s["balance"]])
        headers = ["Name", "Type", "Phone", "Email", "Company", "City", "Country", "Currency", "Charged/Billed",
                   "Paid", "Balance"]
        return tabular_response(_fmt(request), "contacts", headers, rows, "Contacts")


class ExportExpensesView(APIView):
    def get(self, request):
        start, end = _range(request)
        qs = Expense.objects.filter(is_active=True)
        if start:
            qs = qs.filter(expense_date__gte=start)
        if end:
            qs = qs.filter(expense_date__lte=end)
        rows = [[e.expense_date, e.get_category_display(), e.title, e.vendor_name, e.currency, e.amount, e.notes]
                for e in qs.order_by("-expense_date")]
        return tabular_response(_fmt(request), "expenses",
                                ["Date", "Category", "Title", "Vendor", "Currency", "Amount", "Notes"], rows, "Expenses")


class ExportProductionView(APIView):
    def get(self, request):
        start, end = _range(request)
        qs = ProductionLog.objects.filter(is_active=True).select_related("worker", "operation",
                                                                         "product_variant__product")
        if start:
            qs = qs.filter(date__gte=start)
        if end:
            qs = qs.filter(date__lte=end)
        rows = [[e.date, e.worker.full_name, e.operation.name, e.product_variant.product.name, e.product_variant.sku,
                 e.quantity_dozens, e.rate_per_dozen, e.total_earned] for e in qs.order_by("-date")]
        return tabular_response(_fmt(request), "production",
                                ["Date", "Worker", "Operation", "Product", "SKU", "Dozens", "Rate (PKR)",
                                 "Earned (PKR)"], rows, "Production")


class ExportStatementView(APIView):
    def get(self, request, pk):
        contact = get_object_or_404(BusinessContact, pk=pk)
        start, end = _range(request)
        data = ledgers.statement(contact, start, end)
        rows = [["", "Opening balance", "", "", "", data["opening_balance"]]]
        rows += [[e["date"], e["description"], e["reference"], e["charge"] or "", e["payment"] or "", e["balance"]]
                 for e in data["entries"]]
        cur = data["currency"]
        return tabular_response(_fmt(request), f"statement_{contact.full_name.replace(' ', '_')[:30]}",
                                ["Date", "Description", "Reference", f"Charge ({cur})", f"Payment ({cur})",
                                 f"Balance ({cur})"], rows, "Statement")


# ── PDF documents ──────────────────────────────────────────
class InvoicePDFView(APIView):
    def get(self, request, pk):
        order = get_object_or_404(Order.objects.prefetch_related("items", "payments"), pk=pk, is_active=True)
        return _pdf(pdf.invoice_pdf(order), f"invoice_{order.order_number}.pdf")


class InventoryPDFView(APIView):
    def get(self, request):
        products = []
        for p in Product.objects.filter(is_active=True).select_related("category").prefetch_related("variants"):
            active = [v for v in p.variants.all() if v.is_active]
            pk = sum(v.stock_pk for v in active)
            tr = sum(v.stock_transit for v in active)
            ksa = sum(v.stock_ksa for v in active)
            total = pk + tr + ksa
            products.append({"name": p.name, "category": p.category.name, "stock_pk": pk, "stock_transit": tr,
                             "stock_ksa": ksa, "total": total, "min": p.min_stock_threshold,
                             "low": total <= p.min_stock_threshold})
        return _pdf(pdf.inventory_pdf(products), "inventory_summary.pdf")


class ProfitLossPDFView(APIView):
    def get(self, request):
        period = request.query_params.get("period", "month")
        if period not in ("month", "quarter", "year", "all"):
            raise ValidationError({"period": "Use month, quarter, year or all."})
        start, end = _range(request)
        start, end = resolve_period(period, start, end)
        return _pdf(pdf.profit_loss_pdf(profit_and_loss(start, end)), "profit_and_loss.pdf")


class StatementPDFView(APIView):
    def get(self, request, pk):
        contact = get_object_or_404(BusinessContact, pk=pk)
        start, end = _range(request)
        return _pdf(pdf.statement_pdf(contact, ledgers.statement(contact, start, end)),
                    f"statement_{str(contact.pk)[:8]}.pdf")
