"""
Profit & Loss (FR-10).

Revenue is the total of active sales invoices (SAR). Costs are taken from the
modules where they are actually recorded, so nothing is counted twice:

    piece-rate wages      production.ProductionLog        PKR
    material purchases    finance.SupplierPurchase         PKR
    salesman costs        finance.SalesmanLedgerEntry      SAR (salary + expenses)
    shipment transport    inventory.ShipmentBatch          SAR (dozens × locked rate)
    other expenses        finance.Expense                  PKR or SAR

SAR amounts are converted to PKR with the exchange rate the owner configured
in Settings. If no rate is configured the PKR totals are reported as ``None``
instead of being guessed.
"""
from datetime import timedelta
from decimal import Decimal

from django.db.models import F, Sum
from django.utils import timezone

from apps.core.models import Company
from apps.inventory.models import ShipmentItem
from apps.orders.models import Order, OrderStatus
from apps.production.models import ProductionLog, WorkerPayment

from .models import Expense, Payment, SalesmanLedgerEntry, SupplierPayment, SupplierPurchase

ZERO = Decimal("0.00")
REVENUE_STATUSES = (OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.SHIPPED, OrderStatus.DELIVERED)


def resolve_period(period=None, date_from=None, date_to=None):
    today = timezone.localdate()
    if date_from or date_to:
        return date_from, date_to or today
    if period == "month":
        return today - timedelta(days=29), today
    if period == "quarter":
        return today - timedelta(days=89), today
    if period == "year":
        return today - timedelta(days=364), today
    return None, today  # "all"


def _in_range(qs, field, date_from, date_to):
    if date_from:
        qs = qs.filter(**{f"{field}__gte": date_from})
    if date_to:
        qs = qs.filter(**{f"{field}__lte": date_to})
    return qs


def _sum(qs, field):
    return qs.aggregate(t=Sum(field))["t"] or ZERO


def _q(value):
    return value.quantize(Decimal("0.01")) if value is not None else None


def profit_and_loss(date_from=None, date_to=None):
    rate = Company.objects.get_solo().sar_to_pkr_rate

    def to_pkr(amount, currency):
        if currency == "PKR":
            return amount
        return amount * rate if rate else None

    orders = _in_range(Order.objects.filter(is_active=True, status__in=REVENUE_STATUSES), "order_date",
                       date_from, date_to)
    revenue_sar = _sum(orders, "total_amount")

    wages = _sum(_in_range(ProductionLog.objects.filter(is_active=True), "date", date_from, date_to), "total_earned")
    purchases = _sum(_in_range(SupplierPurchase.objects.filter(is_active=True), "purchase_date", date_from, date_to),
                     "amount")
    salesman = _sum(_in_range(SalesmanLedgerEntry.objects.filter(is_active=True, entry_type__in=["SALARY", "EXPENSE"]),
                              "entry_date", date_from, date_to), "amount")
    shipment_items = _in_range(ShipmentItem.objects.all(), "batch__departure_date", date_from, date_to)
    shipping = shipment_items.aggregate(
        t=Sum(F("quantity_dozens") * F("batch__shipment_cost_per_dozen_sar")))["t"] or ZERO
    expenses = _in_range(Expense.objects.filter(is_active=True), "expense_date", date_from, date_to)
    other_pkr = _sum(expenses.filter(currency="PKR"), "amount")
    other_sar = _sum(expenses.filter(currency="SAR"), "amount")

    lines = [
        ("worker_wages", "Piece-rate worker wages", wages, "PKR"),
        ("material_purchases", "Raw-material purchases", purchases, "PKR"),
        ("salesman_costs", "Salesman salary & expenses", salesman, "SAR"),
        ("shipment_costs", "Shipment transport", shipping, "SAR"),
        ("other_expenses_pkr", "Other expenses (PKR)", other_pkr, "PKR"),
        ("other_expenses_sar", "Other expenses (SAR)", other_sar, "SAR"),
    ]
    costs = []
    total_costs_pkr = ZERO
    for key, label, amount, currency in lines:
        converted = to_pkr(amount, currency)
        if converted is None:
            total_costs_pkr = None
        elif total_costs_pkr is not None:
            total_costs_pkr += converted
        costs.append({"key": key, "label": label, "amount": _q(amount), "currency": currency,
                      "amount_pkr": _q(converted)})

    expense_categories = list(
        expenses.values("category", "currency").annotate(total=Sum("amount")).order_by("-total"))

    revenue_pkr = to_pkr(revenue_sar, "SAR")
    net_profit_pkr = (revenue_pkr - total_costs_pkr) if (revenue_pkr is not None and total_costs_pkr is not None) else None
    margin = (net_profit_pkr / revenue_pkr * 100) if (net_profit_pkr is not None and revenue_pkr) else None

    # Cash actually moved in the period (useful next to the accrual figures above).
    cash = {
        "received_from_buyers_sar": _q(_sum(_in_range(Payment.objects.filter(is_active=True), "payment_date",
                                                      date_from, date_to), "amount")),
        "paid_to_workers_pkr": _q(_sum(_in_range(WorkerPayment.objects.filter(is_active=True), "date",
                                                 date_from, date_to), "amount")),
        "paid_to_suppliers_pkr": _q(_sum(_in_range(SupplierPayment.objects.filter(is_active=True), "payment_date",
                                                   date_from, date_to), "amount")),
        "paid_to_salesmen_sar": _q(_sum(_in_range(SalesmanLedgerEntry.objects.filter(is_active=True,
                                                                                    entry_type="PAYMENT"),
                                                  "entry_date", date_from, date_to), "amount")),
    }

    return {
        "date_from": date_from,
        "date_to": date_to,
        "exchange_rate_sar_to_pkr": rate,
        "rate_configured": rate is not None,
        "orders_count": orders.count(),
        "dozens_sold": orders.aggregate(t=Sum("items__quantity"))["t"] or 0,
        "revenue_sar": _q(revenue_sar),
        "revenue_pkr": _q(revenue_pkr),
        "costs": costs,
        "total_costs_pkr": _q(total_costs_pkr),
        "net_profit_pkr": _q(net_profit_pkr),
        "net_margin_percent": _q(margin),
        "expenses_by_category": expense_categories,
        "cash": cash,
    }
