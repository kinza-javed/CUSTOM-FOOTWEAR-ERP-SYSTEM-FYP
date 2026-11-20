"""Production, ledgers and profit & loss (FR-01, FR-02, FR-03, FR-09, FR-10, FR-12)."""
from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.finance.models import SalesmanLedgerEntry
from apps.inventory.services import dispatch_shipment
from apps.production.models import UpperTrackingPool

from .conftest import set_stock

pytestmark = pytest.mark.django_db


def log(api, worker, variant, op, qty, rate=None, **extra):
    data = {"worker": str(worker.pk), "product_variant": str(variant.pk), "operation": str(op.pk),
            "quantity_dozens": str(qty), **extra}
    if rate is not None:
        data["rate_per_dozen"] = str(rate)
    return api.post("/api/v1/production/logs/", data, format="json")


def test_upper_pool_and_finished_goods_automation(owner_api, worker, variant, ops):
    r = log(owner_api, worker, variant, ops["Upper Making"], "10", 400)
    assert r.status_code == 201, r.data
    assert r.data["total_earned"] == 4000.0
    assert UpperTrackingPool.objects.get(product=variant.product).available_dozens == Decimal("10")

    r = log(owner_api, worker, variant, ops["Sole Fixing"], "12", 300)
    assert r.status_code == 400  # cannot consume more uppers than exist
    assert log(owner_api, worker, variant, ops["Sole Fixing"], "8", 300).status_code == 201
    assert UpperTrackingPool.objects.get(product=variant.product).available_dozens == Decimal("2")

    assert log(owner_api, worker, variant, ops["Finishing & Packing"], "7.5", 200).status_code == 400
    assert log(owner_api, worker, variant, ops["Finishing & Packing"], "8", 200).status_code == 201
    variant.refresh_from_db()
    assert variant.stock_pk == 8


def test_default_rate_and_date(owner_api, worker, variant, ops):
    op = ops["Upper Stitching"]
    op.default_rate_per_dozen = Decimal("275")
    op.save()
    r = log(owner_api, worker, variant, op, "2")
    assert r.data["rate_per_dozen"] == 275.0 and r.data["total_earned"] == 550.0
    assert r.data["date"] == str(timezone.localdate())
    future = str(timezone.localdate() + timedelta(days=1))
    assert log(owner_api, worker, variant, op, "1", date=future).status_code == 400


def test_only_active_workers_can_be_logged(owner_api, worker, buyer, variant, ops):
    assert log(owner_api, buyer, variant, ops["Upper Stitching"], "1", 10).status_code == 400
    worker.worker_is_active = False
    worker.save()
    assert log(owner_api, worker, variant, ops["Upper Stitching"], "1", 10).status_code == 400


def test_void_production_reverses_effects(owner_api, worker, variant, ops):
    up = log(owner_api, worker, variant, ops["Upper Making"], "5", 100).data
    fin = log(owner_api, worker, variant, ops["Finishing & Packing"], "3", 100).data
    assert owner_api.post(f"/api/v1/production/logs/{fin['id']}/void/", {"reason": "Typo"},
                          format="json").status_code == 200
    variant.refresh_from_db()
    assert variant.stock_pk == 0
    assert owner_api.post(f"/api/v1/production/logs/{up['id']}/void/", {"reason": "Typo"},
                          format="json").status_code == 200
    assert UpperTrackingPool.objects.get(product=variant.product).available_dozens == 0
    assert owner_api.get(f"/api/v1/records/contacts/{worker.pk}/").data["ledger"]["charged"] == 0.0
    assert owner_api.get("/api/v1/production/logs/").data["count"] == 0


def test_void_blocked_when_uppers_already_used(owner_api, worker, variant, ops):
    up = log(owner_api, worker, variant, ops["Upper Making"], "5", 100).data
    log(owner_api, worker, variant, ops["Sole Fixing"], "4", 100)
    r = owner_api.post(f"/api/v1/production/logs/{up['id']}/void/", {"reason": "x"}, format="json")
    assert r.status_code == 400


def test_worker_ledger_statement_running_balance(owner_api, worker, variant, ops):
    today = timezone.localdate()
    log(owner_api, worker, variant, ops["Upper Stitching"], "10", 300, date=str(today - timedelta(days=5)))
    owner_api.post("/api/v1/production/payments/", {"worker": str(worker.pk), "amount": "2000",
                                                    "date": str(today - timedelta(days=3))}, format="json")
    log(owner_api, worker, variant, ops["Upper Stitching"], "2", 300, date=str(today))
    owner_api.post("/api/v1/production/payments/", {"worker": str(worker.pk), "amount": "500",
                                                    "is_advance": True}, format="json")
    st = owner_api.get(f"/api/v1/records/contacts/{worker.pk}/statement/").data
    assert st["currency"] == "PKR"
    assert [e["balance"] for e in st["entries"]] == [3000.0, 1000.0, 1600.0, 1100.0]
    assert st["closing_balance"] == 1100.0

    st = owner_api.get(f"/api/v1/records/contacts/{worker.pk}/statement/?date_from={today}").data
    assert st["opening_balance"] == 1000.0
    assert st["closing_balance"] == 1100.0


def test_supplier_purchases_payments_and_material_stock(owner_api, supplier):
    material = owner_api.post("/api/v1/inventory/materials/", {"name": "PU Leather", "unit": "sq.ft",
                                                               "unit_cost": "140"}, format="json").data
    r = owner_api.post("/api/v1/finance/supplier-purchases/", {
        "supplier": str(supplier.pk), "purchase_date": str(timezone.localdate()), "description": "Leather",
        "raw_material": material["id"], "quantity": "100", "amount": "14000"}, format="json")
    assert r.status_code == 201, r.data
    owner_api.post("/api/v1/finance/supplier-payments/", {"supplier": str(supplier.pk), "amount": "9000",
                                                          "payment_date": str(timezone.localdate())}, format="json")
    ledger = owner_api.get(f"/api/v1/records/contacts/{supplier.pk}/").data["ledger"]
    assert ledger == {"currency": "PKR", "charged": 14000.0, "paid": 9000.0, "balance": 5000.0}
    assert owner_api.get(f"/api/v1/inventory/materials/{material['id']}/").data["current_stock"] == 100.0
    assert owner_api.post(f"/api/v1/finance/supplier-purchases/{r.data['id']}/void/", {"reason": "dup"},
                          format="json").status_code == 200
    assert owner_api.get(f"/api/v1/inventory/materials/{material['id']}/").data["current_stock"] == 0.0


def test_purchase_from_buyer_contact_is_rejected(owner_api, buyer):
    r = owner_api.post("/api/v1/finance/supplier-purchases/", {
        "supplier": str(buyer.pk), "purchase_date": str(timezone.localdate()), "description": "x",
        "amount": "1"}, format="json")
    assert r.status_code == 400


def test_salesman_salary_is_unique_per_month(owner_api, salesman):
    base = {"salesman": str(salesman.pk), "entry_type": "SALARY", "entry_date": str(timezone.localdate()),
            "amount": "1800"}
    assert owner_api.post("/api/v1/finance/salesman-entries/", {**base, "salary_month": "2026-1"},
                          format="json").status_code == 400
    assert owner_api.post("/api/v1/finance/salesman-entries/", {**base, "salary_month": "2026-10"},
                          format="json").status_code == 201
    assert owner_api.post("/api/v1/finance/salesman-entries/", {**base, "salary_month": "2026-10"},
                          format="json").status_code == 400
    owner_api.post("/api/v1/finance/salesman-entries/", {**base, "entry_type": "EXPENSE", "amount": "300",
                                                          "expense_category": "FOOD"}, format="json")
    owner_api.post("/api/v1/finance/salesman-entries/", {**base, "entry_type": "PAYMENT", "amount": "1500"},
                   format="json")
    ledger = owner_api.get(f"/api/v1/records/contacts/{salesman.pk}/").data["ledger"]
    assert ledger == {"currency": "SAR", "charged": 2100.0, "paid": 1500.0, "balance": 600.0}


def test_contact_with_balance_cannot_be_archived(owner_api, salesman, owner):
    SalesmanLedgerEntry.objects.create(salesman=salesman, entry_type="EXPENSE", expense_category="FOOD",
                                       entry_date=timezone.localdate(), amount=Decimal("10"), recorded_by=owner)
    assert owner_api.delete(f"/api/v1/records/contacts/{salesman.pk}/").status_code == 400


def test_contact_type_specific_fields_and_immutable_type(owner_api):
    r = owner_api.post("/api/v1/records/contacts/", {"contact_type": "BUYER", "full_name": "  Ali   Raza ",
                                                     "worker_role": "ignored", "buyer_credit_limit": "500"},
                       format="json")
    assert r.status_code == 201
    assert r.data["full_name"] == "Ali Raza" and r.data["worker_role"] == "" and r.data["buyer_credit_limit"] == 500
    assert owner_api.patch(f"/api/v1/records/contacts/{r.data['id']}/", {"contact_type": "WORKER"},
                           format="json").status_code == 400


def test_profit_and_loss_combines_all_cost_sources(owner_api, owner, company, worker, buyer, supplier, salesman,
                                                   variant, ops):
    today = str(timezone.localdate())
    set_stock(variant, pk=10, ksa=10)
    log(owner_api, worker, variant, ops["Upper Stitching"], "10", 100)                          # 1,000 PKR
    owner_api.post("/api/v1/finance/supplier-purchases/", {"supplier": str(supplier.pk), "purchase_date": today,
                                                           "description": "Glue", "amount": "2000"}, format="json")
    owner_api.post("/api/v1/finance/salesman-entries/", {"salesman": str(salesman.pk), "entry_type": "EXPENSE",
                                                         "expense_category": "FUEL", "entry_date": today,
                                                         "amount": "20"}, format="json")       # 20 SAR
    dispatch_shipment(items=[{"variant_id": variant.pk, "quantity_dozens": 4}], user=owner,
                      cost_per_dozen_sar=Decimal("5"))                                         # 20 SAR
    owner_api.post("/api/v1/finance/expenses/", {"title": "Power", "category": "UTILITIES", "amount": "500",
                                                 "currency": "PKR", "expense_date": today}, format="json")
    owner_api.post("/api/v1/orders/create/", {"buyer_id": str(buyer.pk), "items": [
        {"variant_id": str(variant.pk), "quantity": 2, "unit_price": "100"}]}, format="json")  # 200 SAR

    pl = owner_api.get("/api/v1/finance/profit-loss/?period=month").data
    assert pl["revenue_sar"] == 200.0 and pl["revenue_pkr"] == 15000.0
    costs = {c["key"]: c["amount_pkr"] for c in pl["costs"]}
    assert costs == {"worker_wages": 1000.0, "material_purchases": 2000.0, "salesman_costs": 1500.0,
                     "shipment_costs": 1500.0, "other_expenses_pkr": 500.0, "other_expenses_sar": 0.0}
    assert pl["total_costs_pkr"] == 6500.0
    assert pl["net_profit_pkr"] == 8500.0
    assert float(pl["net_margin_percent"]) == round(8500 / 15000 * 100, 2)


def test_profit_and_loss_without_rate_does_not_guess(owner_api, buyer, variant):
    set_stock(variant, ksa=1)
    owner_api.post("/api/v1/orders/create/", {"buyer_id": str(buyer.pk), "items": [
        {"variant_id": str(variant.pk), "quantity": 1, "unit_price": "100"}]}, format="json")
    pl = owner_api.get("/api/v1/finance/profit-loss/?period=all").data
    assert pl["rate_configured"] is False
    assert pl["revenue_sar"] == 100.0 and pl["revenue_pkr"] is None and pl["net_profit_pkr"] is None


def test_profit_loss_rejects_bad_params(owner_api):
    assert owner_api.get("/api/v1/finance/profit-loss/?period=decade").status_code == 400
    assert owner_api.get("/api/v1/finance/profit-loss/?date_from=2026-13-01").status_code == 400
    assert owner_api.get("/api/v1/finance/profit-loss/?date_from=2026-05-02&date_to=2026-05-01").status_code == 400


def test_lending_repayment_flow(owner_api, buyer):
    r = owner_api.post("/api/v1/finance/lending/", {"contact": str(buyer.pk), "total_amount": "1000",
                                                    "lending_date": str(timezone.localdate())}, format="json")
    assert r.status_code == 201 and r.data["buyer_name"] == buyer.full_name
    url = f"/api/v1/finance/lending/{r.data['id']}/repay/"
    assert owner_api.post(url, {"amount": "1200"}, format="json").status_code == 400
    assert owner_api.post(url, {"amount": "400"}, format="json").data["status"] == "PARTIAL"
    assert owner_api.post(url, {"amount": "600"}, format="json").data["status"] == "SETTLED"
