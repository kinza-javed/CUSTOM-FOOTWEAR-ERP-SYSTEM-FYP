"""Analytics, exports, PDFs, forecasts and trust scores (FR-13)."""
from datetime import date, timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.orders import services as order_services
from apps.predictions.analytics import _add_months, demand_forecast, last_complete_months, linear_fit, trust_scores
from apps.reports.exports import safe_cell

from .conftest import set_stock

pytestmark = pytest.mark.django_db


def make_invoice(owner, buyer, variant, qty, on, price="100", paid=None, paid_on=None):
    set_stock(variant, ksa=variant.stock_ksa + qty)
    order, _ = order_services.create_invoice(user=owner, data={
        "buyer_id": buyer.pk, "items": [{"variant_id": variant.pk, "quantity": qty, "unit_price": Decimal(price)}],
        "order_date": on})
    if paid:
        order_services.record_payment(order.pk, amount=Decimal(paid), user=owner, payment_date=paid_on or on)
    return order


def test_linear_fit_exact_line():
    a, b, r2 = linear_fit([2, 4, 6, 8])
    assert (round(a, 6), round(b, 6), round(r2, 6)) == (2, 2, 1)


def test_last_complete_months():
    months = last_complete_months(3, today=date(2026, 3, 15))
    assert months == [date(2025, 12, 1), date(2026, 1, 1), date(2026, 2, 1)]
    assert _add_months(date(2026, 11, 1), 2) == date(2027, 1, 1)


def test_demand_forecast_uses_trend(owner, company, buyer, variant):
    today = timezone.localdate()
    window = last_complete_months(6, today)
    for i, month in enumerate(window):
        make_invoice(owner, buyer, variant, 10 + 5 * i, month + timedelta(days=3))
    result = demand_forecast(6, today)
    row = next(p for p in result["products"] if p["product_id"] == str(variant.product_id))
    assert [h["dozens"] for h in row["history"]] == [10, 15, 20, 25, 30, 35]
    assert row["method"] == "linear_trend"
    assert row["forecast_30_days_dz"] == 40
    assert row["trend"] == "UP"
    assert row["confidence_score"] == 100
    assert row["color_breakdown"] == {"Black": 100.0}


def test_demand_forecast_without_sales(product):
    row = demand_forecast(6)["products"][0]
    assert row["method"] == "no_sales" and row["forecast_30_days_dz"] == 0 and row["confidence_score"] == 0


def test_trust_scores_reflect_payment_behaviour(owner, company, buyer, variant):
    from apps.records.models import BusinessContact
    late_buyer = BusinessContact.objects.create(contact_type="BUYER", full_name="Late Payer")
    new_buyer = BusinessContact.objects.create(contact_type="BUYER", full_name="New Buyer")
    today = timezone.localdate()
    start = today - timedelta(days=120)
    make_invoice(owner, buyer, variant, 1, start, paid="100", paid_on=start + timedelta(days=5))
    make_invoice(owner, buyer, variant, 1, start + timedelta(days=10), paid="100",
                 paid_on=start + timedelta(days=12))
    make_invoice(owner, late_buyer, variant, 1, start, paid="100", paid_on=start + timedelta(days=80))
    make_invoice(owner, late_buyer, variant, 1, start + timedelta(days=1))  # unpaid and overdue
    make_invoice(owner, new_buyer, variant, 1, today)  # not yet due
    scores = {s["buyer_name"]: s for s in trust_scores(today)}
    assert scores["Khalid Buyer"]["risk_level"] == "LOW" and scores["Khalid Buyer"]["on_time_payment_rate"] == 100.0
    assert scores["Late Payer"]["risk_level"] == "HIGH" and scores["Late Payer"]["overdue_invoices"] == 1
    assert scores["New Buyer"]["score"] is None and scores["New Buyer"]["risk_level"] == "NEW"


def test_sales_analytics_and_slow_movers(owner_api, owner, company, buyer, variant, variant2):
    make_invoice(owner, buyer, variant, 5, timezone.localdate())
    set_stock(variant2, pk=7)
    data = owner_api.get("/api/v1/reports/sales/").data
    assert data["totals"]["dozens"] == 5 and data["totals"]["revenue_sar"] == 500.0
    assert data["best_sellers"][0]["dozens"] == 5
    assert data["top_buyers"][0]["buyer_name"] == buyer.full_name
    assert len(data["seasonality"]) == 12


def test_master_report_and_product_profitability(owner_api, owner, company, buyer, variant):
    make_invoice(owner, buyer, variant, 2, timezone.localdate(), price="120", paid="40")
    master = owner_api.get("/api/v1/reports/master/").data
    assert master["overview"]["accounts_receivable_sar"] == 200.0
    prof = owner_api.get("/api/v1/reports/product-profitability/").data["products"][0]
    # revenue 240 SAR × 75 = 18,000 PKR; standard cost 7,500 PKR/dz × 2 = 15,000 PKR
    assert prof["revenue_pkr"] == 18000.0 and prof["standard_cost_pkr"] == 15000.0 and prof["profit_pkr"] == 3000.0


@pytest.mark.parametrize("value,expected", [
    ("=HYPERLINK(\"http://x\")", "'=HYPERLINK(\"http://x\")"),
    ("+1+2", "'+1+2"), ("-cmd", "'-cmd"), ("@SUM(A1)", "'@SUM(A1)"),
    ("Normal", "Normal"), (Decimal("1.50"), 1.5), (None, ""),
])
def test_export_cells_are_injection_safe(value, expected):
    assert safe_cell(value) == expected


def test_csv_and_xlsx_exports(owner_api, owner, buyer, variant):
    buyer.full_name = "=cmd|' /C calc'!A0"
    buyer.save()
    make_invoice(owner, buyer, variant, 1, timezone.localdate())
    r = owner_api.get("/api/v1/reports/export/contacts/?format=csv")
    assert r.status_code == 200 and r["Content-Type"].startswith("text/csv")
    body = r.content.decode("utf-8-sig")
    assert "'=cmd" in body
    r = owner_api.get("/api/v1/reports/export/orders/?format=xlsx")
    assert r.status_code == 200 and r.content[:2] == b"PK"
    assert owner_api.get("/api/v1/reports/export/orders/?format=exe").status_code == 400


def test_pdf_documents(owner_api, owner, company, buyer, variant):
    order = make_invoice(owner, buyer, variant, 1, timezone.localdate(), paid="50")
    for url in (f"/api/v1/reports/pdf/invoice/{order.pk}/", "/api/v1/reports/pdf/inventory/",
                "/api/v1/reports/pdf/profit-loss/?period=all", f"/api/v1/reports/pdf/statement/{buyer.pk}/"):
        r = owner_api.get(url)
        assert r.status_code == 200, url
        assert r["Content-Type"] == "application/pdf" and r.content.startswith(b"%PDF")


def test_market_insights_are_owner_entered(owner_api):
    assert owner_api.get("/api/v1/predictions/market/").data["count"] == 0
    r = owner_api.post("/api/v1/predictions/market/", {"insight_type": "EVENT", "title": "Ramadan demand",
                                                       "description": "Sandal demand rises",
                                                       "impact_percentage": 15, "affected_categories": ["Sandals"],
                                                       "date_identified": str(timezone.localdate())}, format="json")
    assert r.status_code == 201
    assert owner_api.delete(f"/api/v1/predictions/market/{r.data['id']}/").status_code == 204
    assert owner_api.get("/api/v1/predictions/market/").data["count"] == 0


def test_dashboard_stats(owner_api, owner, company, buyer, variant):
    make_invoice(owner, buyer, variant, 3, timezone.localdate(), price="100", paid="100")
    data = owner_api.get("/api/v1/core/dashboard/stats/").data
    assert data["sales"]["total_billed"] == 300.0 and data["sales"]["outstanding"] == 200.0
    assert data["profit_last_30_days"]["revenue_pkr"] == 22500.0
    assert data["recent_activity"]


def test_company_settings_update_is_audited(owner_api):
    r = owner_api.patch("/api/v1/core/company/", {"name": "Al-Noor Footwear", "sar_to_pkr_rate": "74.25",
                                                  "default_credit_days": 45}, format="json")
    assert r.status_code == 200 and r.data["sar_to_pkr_rate"] == 74.25
    logs = owner_api.get("/api/v1/core/audit-logs/?model_name=core.Company").data["results"]
    assert logs and logs[0]["action"] == "UPDATE"
    assert owner_api.patch("/api/v1/core/company/", {"sar_to_pkr_rate": "0"}, format="json").status_code == 400
    assert date.today()  # keeps the date import meaningful for readers
