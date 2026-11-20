"""Sales and stakeholder reports built from recorded transactions only."""
from datetime import timedelta
from decimal import Decimal

from django.db.models import Count, Max, Sum
from django.db.models.functions import ExtractMonth, TruncMonth
from django.utils import timezone

from apps.core.models import Company
from apps.finance import ledgers
from apps.inventory.models import Product
from apps.orders.models import Order, OrderItem, OrderStatus
from apps.records.models import BusinessContact, ContactType

REVENUE_STATUSES = (OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.SHIPPED, OrderStatus.DELIVERED)
ZERO = Decimal("0")


def _items(date_from=None, date_to=None):
    qs = OrderItem.objects.filter(order__is_active=True, order__status__in=REVENUE_STATUSES)
    if date_from:
        qs = qs.filter(order__order_date__gte=date_from)
    if date_to:
        qs = qs.filter(order__order_date__lte=date_to)
    return qs


def master_report():
    """Who owes whom right now (FR-08, FR-09, FR-03, FR-12)."""
    rate = Company.objects.get_solo().sar_to_pkr_rate
    contacts = ledgers.annotate_balances(BusinessContact.objects.filter(is_active=True)).order_by("full_name")
    groups = {"workers": [], "suppliers": [], "salesmen": [], "buyers": []}
    totals = {"receivable_sar": ZERO, "payable_pkr": ZERO, "payable_sar": ZERO}
    for c in contacts:
        s = ledgers.summary_from_annotations(c)
        row = {"id": str(c.pk), "name": c.full_name, "company": c.company_name, "currency": s["currency"],
               "charged": float(s["charged"]), "paid": float(s["paid"]), "balance": float(s["balance"])}
        if c.contact_type == ContactType.WORKER:
            row["role"] = c.worker_role
            groups["workers"].append(row)
            totals["payable_pkr"] += s["balance"]
        elif c.contact_type in (ContactType.SUPPLIER, ContactType.EXT_SELLER):
            groups["suppliers"].append(row)
            totals["payable_pkr"] += s["balance"]
        elif c.contact_type == ContactType.SALESMAN:
            groups["salesmen"].append(row)
            totals["payable_sar"] += s["balance"]
        else:
            groups["buyers"].append(row)
            totals["receivable_sar"] += s["balance"]

    net_pkr = None
    if rate:
        net_pkr = totals["receivable_sar"] * rate - totals["payable_pkr"] - totals["payable_sar"] * rate
    return {
        "exchange_rate_sar_to_pkr": rate,
        "overview": {
            "accounts_receivable_sar": float(totals["receivable_sar"]),
            "accounts_payable_pkr": float(totals["payable_pkr"]),
            "accounts_payable_sar": float(totals["payable_sar"]),
            "net_position_pkr": float(net_pkr) if net_pkr is not None else None,
        },
        **groups,
    }


def sales_analytics(date_from=None, date_to=None, slow_mover_days=60):
    today = timezone.localdate()
    items = _items(date_from, date_to)

    best = list(items.values("variant__product_id", "variant__product__name", "variant__product__category__name")
                .annotate(dozens=Sum("quantity"), revenue=Sum("line_total"), invoices=Count("order", distinct=True))
                .order_by("-dozens")[:10])
    best_sellers = [{"product_id": str(r["variant__product_id"]), "product_name": r["variant__product__name"],
                     "category": r["variant__product__category__name"], "dozens": r["dozens"],
                     "revenue_sar": float(r["revenue"]), "invoices": r["invoices"]} for r in best]

    by_category = [{"category": r["variant__product__category__name"], "dozens": r["dozens"],
                    "revenue_sar": float(r["revenue"])}
                   for r in items.values("variant__product__category__name")
                   .annotate(dozens=Sum("quantity"), revenue=Sum("line_total")).order_by("-revenue")]

    twelve_months_ago = (today.replace(day=1) - timedelta(days=335)).replace(day=1)
    monthly = [{"month": r["month"].strftime("%Y-%m"), "dozens": r["dozens"], "revenue_sar": float(r["revenue"])}
               for r in _items(twelve_months_ago, today).annotate(month=TruncMonth("order__order_date"))
               .values("month").annotate(dozens=Sum("quantity"), revenue=Sum("line_total")).order_by("month")]

    seasonal_rows = {r["m"]: r for r in _items().annotate(m=ExtractMonth("order__order_date")).values("m")
                     .annotate(dozens=Sum("quantity"), revenue=Sum("line_total"))}
    month_names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    seasonality = [{"month": month_names[m - 1], "dozens": seasonal_rows.get(m, {}).get("dozens") or 0,
                    "revenue_sar": float(seasonal_rows.get(m, {}).get("revenue") or 0)} for m in range(1, 13)]

    last_sale = dict(_items().values("variant__product_id").annotate(last=Max("order__order_date"))
                     .values_list("variant__product_id", "last"))
    cutoff = today - timedelta(days=slow_mover_days)
    slow_movers = []
    for p in Product.objects.filter(is_active=True):
        stock = p.total_stock
        last = last_sale.get(p.pk)
        if stock > 0 and (last is None or last < cutoff):
            slow_movers.append({"product_id": str(p.pk), "product_name": p.name, "stock_dz": stock,
                                "last_sale_date": last, "days_since_sale": (today - last).days if last else None})
    slow_movers.sort(key=lambda r: (r["last_sale_date"] is not None, r["last_sale_date"] or today))

    buyers = [{"buyer_id": str(r["order__buyer_id"]) if r["order__buyer_id"] else None,
               "buyer_name": r["order__buyer_name"], "dozens": r["dozens"], "revenue_sar": float(r["revenue"]),
               "invoices": r["invoices"], "last_purchase": r["last"]}
              for r in items.values("order__buyer_id", "order__buyer_name")
              .annotate(dozens=Sum("quantity"), revenue=Sum("line_total"), invoices=Count("order", distinct=True),
                        last=Max("order__order_date")).order_by("-revenue")[:10]]

    totals = items.aggregate(dozens=Sum("quantity"), revenue=Sum("line_total"))
    return {
        "date_from": date_from, "date_to": date_to,
        "totals": {"dozens": totals["dozens"] or 0, "revenue_sar": float(totals["revenue"] or 0),
                   "invoices": Order.objects.filter(pk__in=items.values("order")).count()},
        "best_sellers": best_sellers,
        "by_category": by_category,
        "monthly_trend": monthly,
        "seasonality": seasonality,
        "slow_movers": slow_movers,
        "top_buyers": buyers,
    }


def product_profitability(date_from=None, date_to=None):
    """
    Product-level profit using the standard cost per dozen recorded on each
    product (material + labour + shipping + overhead, PKR) against actual
    invoice revenue (SAR converted at the configured rate).
    """
    rate = Company.objects.get_solo().sar_to_pkr_rate
    rows = []
    sold = {r["variant__product_id"]: r for r in _items(date_from, date_to).values("variant__product_id")
            .annotate(dozens=Sum("quantity"), revenue=Sum("line_total"))}
    for p in Product.objects.filter(is_active=True).select_related("category"):
        r = sold.get(p.pk)
        dozens = r["dozens"] if r else 0
        revenue_sar = r["revenue"] if r else ZERO
        cost_pkr = p.total_cost * dozens
        revenue_pkr = revenue_sar * rate if rate else None
        profit = revenue_pkr - cost_pkr if revenue_pkr is not None else None
        rows.append({
            "product_id": str(p.pk), "product_name": p.name, "category": p.category.name,
            "dozens_sold": dozens, "revenue_sar": float(revenue_sar),
            "revenue_pkr": float(revenue_pkr) if revenue_pkr is not None else None,
            "standard_cost_per_dozen_pkr": float(p.total_cost), "standard_cost_pkr": float(cost_pkr),
            "profit_pkr": float(profit) if profit is not None else None,
            "margin_percent": float(round(profit / revenue_pkr * 100, 1)) if profit is not None and revenue_pkr else None,
        })
    rows.sort(key=lambda r: -(r["profit_pkr"] or 0))
    return {"exchange_rate_sar_to_pkr": rate, "rate_configured": rate is not None, "products": rows}
