"""Invoices, Smart Skip, payments, cancellation and returns (FR-06, FR-07, FR-08)."""
from datetime import date, timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.inventory.models import ShipmentItem
from apps.inventory.services import dispatch_shipment, receive_shipment
from apps.orders.models import Order, OrderItemAllocation

from .conftest import set_stock

pytestmark = pytest.mark.django_db


def invoice(api, buyer, lines, **extra):
    return api.post("/api/v1/orders/create/", {"buyer_id": str(buyer.pk), "items": lines, **extra}, format="json")


def test_invoice_from_ksa_stock_with_upfront_payment(owner_api, buyer, variant, company):
    set_stock(variant, ksa=10)
    r = invoice(owner_api, buyer, [{"variant_id": str(variant.pk), "quantity": 4, "unit_price": "110.50"}],
                upfront_payment="200", discount_amount="12")
    assert r.status_code == 201, r.data
    assert r.data["order_number"].startswith(f"INV-{timezone.localdate().year}-")
    assert r.data["subtotal"] == 442.0 and r.data["total_amount"] == 430.0
    assert r.data["amount_paid"] == 200.0 and r.data["balance_due"] == 230.0
    assert r.data["payment_status"] == "PARTIAL" and r.data["smart_skip_applied"] is False
    assert r.data["due_date"] == str(timezone.localdate() + timedelta(days=30))
    variant.refresh_from_db()
    assert variant.stock_ksa == 6


def test_default_price_is_variant_list_price(owner_api, buyer, variant):
    set_stock(variant, ksa=2)
    r = invoice(owner_api, buyer, [{"variant_id": str(variant.pk), "quantity": 2}])
    assert r.data["total_amount"] == 240.0  # product wholesale price 120 SAR/dz


def test_smart_skip_uses_ksa_then_transit_then_pakistan(owner_api, owner, buyer, variant):
    set_stock(variant, pk=30, ksa=5)
    batch = dispatch_shipment(items=[{"variant_id": variant.pk, "quantity_dozens": 10}], user=owner,
                              cost_per_dozen_sar=Decimal("4"))
    variant.refresh_from_db()
    assert (variant.stock_pk, variant.stock_transit, variant.stock_ksa) == (20, 10, 5)

    preview = owner_api.post("/api/v1/orders/preview-allocation/",
                             {"items": [{"variant_id": str(variant.pk), "quantity": 18}]}, format="json").data
    assert preview[0] == {**preview[0], "from_ksa": 5, "from_transit": 10, "from_pk": 3, "shortfall": 0,
                          "smart_skip": True}

    r = invoice(owner_api, buyer, [{"variant_id": str(variant.pk), "quantity": 18}])
    assert r.status_code == 201, r.data
    assert r.data["smart_skip_applied"] is True
    allocations = [(a["location"], a["quantity"]) for a in r.data["items"][0]["allocations"]]
    assert allocations == [("KSA", 5), ("TRANSIT", 10), ("PK", 3)]
    variant.refresh_from_db()
    assert (variant.stock_pk, variant.stock_transit, variant.stock_ksa) == (17, 0, 0)

    # When the shipment lands, the dozens already sold in transit are not added to KSA again.
    item = ShipmentItem.objects.get(batch=batch)
    assert item.quantity_sold_in_transit == 10
    receive_shipment(batch.pk, user=owner)
    variant.refresh_from_db()
    assert (variant.stock_transit, variant.stock_ksa) == (0, 0)


def test_smart_skip_disabled_requires_ksa_stock(owner_api, buyer, variant):
    set_stock(variant, pk=50, ksa=2)
    r = invoice(owner_api, buyer, [{"variant_id": str(variant.pk), "quantity": 5}], allow_smart_skip=False)
    assert r.status_code == 400
    assert Order.objects.count() == 0
    variant.refresh_from_db()
    assert (variant.stock_pk, variant.stock_ksa) == (50, 2)


def test_insufficient_total_stock_rolls_back_everything(owner_api, buyer, variant, variant2):
    set_stock(variant, ksa=10)
    set_stock(variant2, ksa=1)
    r = invoice(owner_api, buyer, [{"variant_id": str(variant.pk), "quantity": 5},
                                   {"variant_id": str(variant2.pk), "quantity": 3}])
    assert r.status_code == 400
    variant.refresh_from_db()
    assert variant.stock_ksa == 10
    assert Order.objects.count() == 0


def test_idempotency_key_prevents_duplicates(owner_api, buyer, variant):
    set_stock(variant, ksa=10)
    payload = [{"variant_id": str(variant.pk), "quantity": 2}]
    r1 = invoice(owner_api, buyer, payload, idempotency_key="abc-123")
    r2 = invoice(owner_api, buyer, payload, idempotency_key="abc-123")
    assert r1.status_code == 201 and r2.status_code == 200
    assert r1.data["id"] == r2.data["id"]
    variant.refresh_from_db()
    assert variant.stock_ksa == 8


def test_credit_limit_enforced_unless_overridden(owner_api, buyer, variant):
    buyer.buyer_credit_limit = Decimal("200")
    buyer.save()
    set_stock(variant, ksa=10)
    lines = [{"variant_id": str(variant.pk), "quantity": 2, "unit_price": "150"}]
    assert invoice(owner_api, buyer, lines).status_code == 400
    assert invoice(owner_api, buyer, lines, upfront_payment="150").status_code == 201
    assert invoice(owner_api, buyer, lines, override_credit_limit=True).status_code == 201


def test_upfront_cannot_exceed_total_and_discount_cannot_exceed_subtotal(owner_api, buyer, variant):
    set_stock(variant, ksa=10)
    lines = [{"variant_id": str(variant.pk), "quantity": 1, "unit_price": "100"}]
    assert invoice(owner_api, buyer, lines, upfront_payment="101").status_code == 400
    assert invoice(owner_api, buyer, lines, discount_amount="101").status_code == 400
    variant.refresh_from_db()
    assert variant.stock_ksa == 10


def test_record_payment_and_overpayment_guard(owner_api, buyer, variant):
    set_stock(variant, ksa=5)
    order = invoice(owner_api, buyer, [{"variant_id": str(variant.pk), "quantity": 1, "unit_price": "100"}]).data
    url = f"/api/v1/orders/{order['id']}/payments/"
    assert owner_api.post(url, {"amount": "100.01"}, format="json").status_code == 400
    assert owner_api.post(url, {"amount": "60"}, format="json").status_code == 201
    assert owner_api.post(url, {"amount": "40", "payment_method": "BANK"}, format="json").status_code == 201
    detail = owner_api.get(f"/api/v1/orders/{order['id']}/").data
    assert detail["payment_status"] == "PAID" and detail["balance_due"] == 0.0


def test_invoice_totals_cannot_be_patched(owner_api, buyer, variant):
    set_stock(variant, ksa=5)
    order = invoice(owner_api, buyer, [{"variant_id": str(variant.pk), "quantity": 1, "unit_price": "100"}]).data
    r = owner_api.patch(f"/api/v1/orders/{order['id']}/", {"amount_paid": "100", "total_amount": "1",
                                                           "notes": "Deliver Friday"}, format="json")
    assert r.status_code == 200
    assert r.data["amount_paid"] == 0.0 and r.data["total_amount"] == 100.0 and r.data["notes"] == "Deliver Friday"


def test_buyer_lump_sum_payment_is_applied_fifo(owner_api, buyer, variant):
    set_stock(variant, ksa=10)
    a = invoice(owner_api, buyer, [{"variant_id": str(variant.pk), "quantity": 1, "unit_price": "100"}],
                order_date=str(date.today() - timedelta(days=10))).data
    b = invoice(owner_api, buyer, [{"variant_id": str(variant.pk), "quantity": 1, "unit_price": "80"}]).data
    url = f"/api/v1/records/contacts/{buyer.pk}/receive-payment/"
    assert owner_api.post(url, {"amount": "181"}, format="json").status_code == 400
    r = owner_api.post(url, {"amount": "130"}, format="json")
    assert r.status_code == 201
    assert [(p["order_number"], p["amount"]) for p in r.data] == [(a["order_number"], 100.0), (b["order_number"], 30.0)]
    contact = owner_api.get(f"/api/v1/records/contacts/{buyer.pk}/").data
    assert contact["ledger"] == {"currency": "SAR", "charged": 180.0, "paid": 130.0, "balance": 50.0}


def test_cancel_restores_stock_to_original_locations(owner_api, owner, buyer, variant):
    set_stock(variant, pk=10, ksa=2)
    dispatch_shipment(items=[{"variant_id": variant.pk, "quantity_dozens": 4}], user=owner)
    order = invoice(owner_api, buyer, [{"variant_id": str(variant.pk), "quantity": 9}]).data
    variant.refresh_from_db()
    assert (variant.stock_pk, variant.stock_transit, variant.stock_ksa) == (3, 0, 0)
    r = owner_api.post(f"/api/v1/orders/{order['id']}/status/", {"status": "CANCELLED"}, format="json")
    assert r.status_code == 200
    variant.refresh_from_db()
    assert (variant.stock_pk, variant.stock_transit, variant.stock_ksa) == (6, 4, 2)
    assert ShipmentItem.objects.get().quantity_sold_in_transit == 0
    # cancelled invoices are excluded from the buyer ledger
    assert owner_api.get(f"/api/v1/records/contacts/{buyer.pk}/").data["ledger"]["charged"] == 0.0


def test_cancel_after_shipment_arrived_restores_to_ksa(owner_api, owner, buyer, variant):
    set_stock(variant, pk=4)
    batch = dispatch_shipment(items=[{"variant_id": variant.pk, "quantity_dozens": 4}], user=owner)
    order = invoice(owner_api, buyer, [{"variant_id": str(variant.pk), "quantity": 4}]).data
    receive_shipment(batch.pk, user=owner)
    owner_api.post(f"/api/v1/orders/{order['id']}/status/", {"status": "CANCELLED"}, format="json")
    variant.refresh_from_db()
    assert (variant.stock_pk, variant.stock_transit, variant.stock_ksa) == (0, 0, 4)


def test_cannot_cancel_with_payments_until_voided(owner_api, buyer, variant):
    set_stock(variant, ksa=3)
    order = invoice(owner_api, buyer, [{"variant_id": str(variant.pk), "quantity": 1, "unit_price": "50"}],
                    upfront_payment="50").data
    url = f"/api/v1/orders/{order['id']}/status/"
    assert owner_api.post(url, {"status": "CANCELLED"}, format="json").status_code == 400
    payment_id = order["payments"][0]["id"]
    assert owner_api.post(f"/api/v1/orders/payments/{payment_id}/void/", {"reason": "Cheque bounced"},
                          format="json").status_code == 200
    assert owner_api.post(url, {"status": "CANCELLED"}, format="json").status_code == 200


def test_status_machine_and_return(owner_api, buyer, variant):
    set_stock(variant, ksa=3)
    order = invoice(owner_api, buyer, [{"variant_id": str(variant.pk), "quantity": 2}]).data
    url = f"/api/v1/orders/{order['id']}/status/"
    assert owner_api.post(url, {"status": "RETURNED"}, format="json").status_code == 400
    assert owner_api.post(url, {"status": "SHIPPED"}, format="json").status_code == 200
    assert owner_api.post(url, {"status": "DELIVERED"}, format="json").status_code == 200
    assert owner_api.post(url, {"status": "CANCELLED"}, format="json").status_code == 400
    assert owner_api.post(url, {"status": "RETURNED"}, format="json").status_code == 200
    variant.refresh_from_db()
    assert variant.stock_ksa == 3
    history = owner_api.get(f"/api/v1/orders/{order['id']}/").data["status_history"]
    assert {h["to_status"] for h in history} == {"CONFIRMED", "SHIPPED", "DELIVERED", "RETURNED"}


def test_invoice_numbers_are_sequential(owner_api, buyer, variant):
    set_stock(variant, ksa=10)
    numbers = [invoice(owner_api, buyer, [{"variant_id": str(variant.pk), "quantity": 1}]).data["order_number"]
               for _ in range(3)]
    seqs = [int(n.rsplit("-", 1)[1]) for n in numbers]
    assert seqs == [1, 2, 3]


def test_archived_buyer_or_variant_rejected(owner_api, buyer, variant):
    set_stock(variant, ksa=5)
    variant.is_active = False
    variant.save()
    assert invoice(owner_api, buyer, [{"variant_id": str(variant.pk), "quantity": 1}]).status_code == 400
    assert OrderItemAllocation.objects.count() == 0
