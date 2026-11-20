"""
Statistical sales analytics (FR-13). No machine learning and no random
numbers: every figure is derived from recorded invoices and payments.

* Demand forecast — ordinary least-squares trend over the last N complete
  calendar months of dozens sold per product. With fewer than three months of
  sales the forecast falls back to the simple monthly average.
* Buyer trust score — weighted from on-time payment rate, average days to pay
  and the share of invoices currently overdue.
"""
from collections import defaultdict
from datetime import date
from decimal import Decimal

from django.db.models import Sum
from django.db.models.functions import TruncMonth
from django.utils import timezone

from apps.core.models import Company
from apps.inventory.models import Product
from apps.orders.models import Order, OrderItem, OrderStatus
from apps.records.models import BusinessContact, ContactType

REVENUE_STATUSES = (OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.SHIPPED, OrderStatus.DELIVERED)


def _month_start(d: date) -> date:
    return d.replace(day=1)


def _add_months(d: date, months: int) -> date:
    y, m = divmod(d.month - 1 + months, 12)
    return date(d.year + y, m + 1, 1)


def last_complete_months(n: int, today=None):
    """The first day of each of the last ``n`` complete calendar months, oldest first."""
    today = today or timezone.localdate()
    current = _month_start(today)
    return [_add_months(current, -i) for i in range(n, 0, -1)]


def linear_fit(values):
    """Least-squares y = a + b·x for x = 0..n-1. Returns (a, b, r²)."""
    n = len(values)
    xs = range(n)
    mean_x = (n - 1) / 2
    mean_y = sum(values) / n
    sxx = sum((x - mean_x) ** 2 for x in xs)
    sxy = sum((x - mean_x) * (y - mean_y) for x, y in zip(xs, values, strict=True))
    b = sxy / sxx if sxx else 0.0
    a = mean_y - b * mean_x
    ss_tot = sum((y - mean_y) ** 2 for y in values)
    ss_res = sum((y - (a + b * x)) ** 2 for x, y in zip(xs, values, strict=True))
    r2 = 1 - ss_res / ss_tot if ss_tot else (1.0 if ss_res == 0 else 0.0)
    return a, b, max(0.0, min(1.0, r2))


def demand_forecast(months: int = 6, today=None):
    months = max(3, min(int(months), 24))
    window = last_complete_months(months, today)
    start, end = window[0], _add_months(window[-1], 1)

    items = (OrderItem.objects
             .filter(order__is_active=True, order__status__in=REVENUE_STATUSES,
                     order__order_date__gte=start, order__order_date__lt=end))
    monthly = defaultdict(lambda: defaultdict(int))
    for row in (items.annotate(month=TruncMonth("order__order_date"))
                .values("variant__product_id", "month").annotate(qty=Sum("quantity"))):
        month = row["month"].date() if hasattr(row["month"], "date") else row["month"]
        monthly[row["variant__product_id"]][month] = row["qty"]

    colors = defaultdict(lambda: defaultdict(int))
    models_ = defaultdict(lambda: defaultdict(int))
    for row in items.values("variant__product_id", "variant__color", "variant__shoe_model").annotate(
            qty=Sum("quantity")):
        colors[row["variant__product_id"]][row["variant__color"] or "—"] += row["qty"]
        models_[row["variant__product_id"]][row["variant__shoe_model"] or "Standard"] += row["qty"]

    def shares(counter):
        total = sum(counter.values())
        if not total:
            return {}
        return {k: round(v * 100 / total, 1) for k, v in sorted(counter.items(), key=lambda kv: -kv[1])}

    results = []
    for product in Product.objects.filter(is_active=True).select_related("category"):
        series = [monthly[product.pk].get(m, 0) for m in window]
        months_with_sales = sum(1 for v in series if v > 0)
        total = sum(series)
        mean = total / len(series)
        if months_with_sales >= 3:
            a, b, r2 = linear_fit(series)
            forecast = max(0.0, a + b * len(series))
            method = "linear_trend"
            confidence = round(100 * r2 * months_with_sales / len(series))
            slope_pct = (b / mean * 100) if mean else 0.0
        else:
            forecast = mean
            method = "monthly_average" if total else "no_sales"
            confidence = round(20 * months_with_sales / 3) if total else 0
            slope_pct = 0.0
        trend = "UP" if slope_pct > 5 else "DOWN" if slope_pct < -5 else "STABLE"
        stock = product.total_stock
        forecast_dz = int(round(forecast))
        results.append({
            "product_id": str(product.pk),
            "product_name": product.name,
            "category": product.category.name,
            "history": [{"month": m.strftime("%Y-%m"), "dozens": v} for m, v in zip(window, series, strict=True)],
            "total_sold_dz": total,
            "forecast_30_days_dz": forecast_dz,
            "trend": trend,
            "trend_percent_per_month": round(slope_pct, 1),
            "method": method,
            "confidence_score": confidence,
            "current_stock_dz": stock,
            "recommended_restock_dz": max(0, forecast_dz - stock),
            "color_breakdown": shares(colors[product.pk]),
            "model_breakdown": shares(models_[product.pk]),
        })
    results.sort(key=lambda r: (-r["forecast_30_days_dz"], r["product_name"]))
    return {"window_months": months, "window_start": start, "window_end": _add_months(window[-1], 1),
            "products": results}


def _settlement_dates(order):
    """Date on which the cumulative active payments first covered the invoice total, or None."""
    running = Decimal("0")
    for p in sorted(order.payments.all(), key=lambda p: (p.payment_date, p.created_at)):
        if not p.is_active:
            continue
        running += p.amount
        if running >= order.total_amount:
            return p.payment_date
    return None


def trust_scores(today=None):
    today = today or timezone.localdate()
    credit_days = Company.objects.get_solo().default_credit_days or 30
    out = []
    buyers = BusinessContact.objects.filter(contact_type=ContactType.BUYER, is_active=True)
    orders_by_buyer = defaultdict(list)
    for o in (Order.objects.filter(buyer__in=buyers, is_active=True, status__in=REVENUE_STATUSES)
              .prefetch_related("payments")):
        orders_by_buyer[o.buyer_id].append(o)

    for buyer in buyers:
        orders = orders_by_buyer.get(buyer.pk, [])
        on_time = late = overdue_open = 0
        days_to_pay = []
        for o in orders:
            due = o.due_date or o.order_date
            settled = _settlement_dates(o) if o.total_amount > 0 else o.order_date
            if settled is not None:
                days_to_pay.append((settled - o.order_date).days)
                if settled <= due:
                    on_time += 1
                else:
                    late += 1
            elif due < today:
                overdue_open += 1
                late += 1
        decided = on_time + late
        outstanding = sum((o.balance_due for o in orders), Decimal("0"))
        if decided == 0:
            out.append({"buyer_id": str(buyer.pk), "buyer_name": buyer.full_name, "score": None,
                        "risk_level": "NEW", "total_transactions": len(orders), "on_time_payment_rate": None,
                        "avg_days_to_pay": None, "overdue_invoices": 0, "outstanding_sar": float(outstanding),
                        "credit_limit_sar": float(buyer.buyer_credit_limit)})
            continue
        on_time_rate = on_time / decided
        avg_days = sum(days_to_pay) / len(days_to_pay) if days_to_pay else None
        speed = max(0.0, 1 - avg_days / (2 * credit_days)) if avg_days is not None else 0.0
        overdue_ratio = overdue_open / len(orders) if orders else 0.0
        score = round(100 * (0.6 * on_time_rate + 0.25 * speed + 0.15 * (1 - overdue_ratio)))
        risk = "LOW" if score >= 75 else "MEDIUM" if score >= 50 else "HIGH"
        out.append({
            "buyer_id": str(buyer.pk), "buyer_name": buyer.full_name, "score": score, "risk_level": risk,
            "total_transactions": len(orders), "on_time_payment_rate": round(on_time_rate * 100, 1),
            "avg_days_to_pay": round(avg_days, 1) if avg_days is not None else None,
            "overdue_invoices": overdue_open, "outstanding_sar": float(outstanding),
            "credit_limit_sar": float(buyer.buyer_credit_limit),
        })
    out.sort(key=lambda r: (r["score"] is None, -(r["score"] or 0), r["buyer_name"]))
    return out
