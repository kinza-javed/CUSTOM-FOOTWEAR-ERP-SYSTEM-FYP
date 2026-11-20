"""Products, stock adjustments and shipments (FR-04, FR-05, FR-11)."""
from decimal import Decimal

import pytest

from apps.inventory.models import InventoryMovement, Product, ProductVariant, ShipmentBatch

from .conftest import set_stock

pytestmark = pytest.mark.django_db


def test_create_product_with_variants_and_generated_prefix(owner_api, category, company):
    r = owner_api.post("/api/v1/inventory/products/", {
        "name": "Desert Walker", "category": str(category.pk), "wholesale_price": "150.00",
        "base_material_cost": "5000", "labor_cost": "2000", "shipping_cost": "1000", "overhead_cost": "250",
        "new_variants": [{"size": "41", "color": "Black"}, {"size": "42", "color": "Black"},
                         {"size": "41", "color": "Black"}],
    }, format="json")
    assert r.status_code == 201, r.data
    assert r.data["sku_prefix"] == "DW01"
    assert len(r.data["variants"]) == 2  # duplicate line ignored
    # 150 SAR × 75 − 8250 PKR standard cost
    assert r.data["profit_per_dozen_pkr"] == 3000.0
    assert r.data["profit_margin_percent"] == round(3000 / 11250 * 100, 2)


def test_profit_is_null_without_exchange_rate(owner_api, product):
    r = owner_api.get(f"/api/v1/inventory/products/{product.pk}/")
    assert r.status_code == 200
    assert r.data["profit_per_dozen_pkr"] is None


def test_variant_stock_cannot_be_set_directly(owner_api, variant):
    r = owner_api.patch(f"/api/v1/inventory/variants/{variant.pk}/", {"stock_ksa": 999, "color_hex": "#000000"},
                        format="json")
    assert r.status_code == 200
    variant.refresh_from_db()
    assert variant.stock_ksa == 0


def test_duplicate_variant_rejected(owner_api, variant):
    r = owner_api.post("/api/v1/inventory/variants/", {"product": str(variant.product_id), "size": "41",
                                                        "color": "Black"}, format="json")
    assert r.status_code == 400


def test_stock_adjustment_logs_movement_and_blocks_negative(owner_api, variant):
    url = f"/api/v1/inventory/variants/{variant.pk}/adjust-stock/"
    r = owner_api.post(url, {"quantity": 20, "reason": "PURCHASE", "location": "PK"}, format="json")
    assert r.status_code == 201
    variant.refresh_from_db()
    assert variant.stock_pk == 20
    mv = InventoryMovement.objects.get()
    assert (mv.stock_before, mv.stock_after, mv.location) == (0, 20, "PK")

    r = owner_api.post(url, {"quantity": -25, "reason": "DAMAGE", "location": "PK"}, format="json")
    assert r.status_code == 400
    variant.refresh_from_db()
    assert variant.stock_pk == 20


@pytest.mark.parametrize("payload", [
    {"quantity": 5, "reason": "DAMAGE", "location": "PK"},
    {"quantity": -5, "reason": "PURCHASE", "location": "PK"},
    {"quantity": 5, "reason": "ADJUSTMENT", "location": "PK"},
    {"quantity": 5, "reason": "PURCHASE", "location": "TRANSIT"},
    {"quantity": 0, "reason": "PURCHASE", "location": "PK"},
])
def test_stock_adjustment_validation(owner_api, variant, payload):
    r = owner_api.post(f"/api/v1/inventory/variants/{variant.pk}/adjust-stock/", payload, format="json")
    assert r.status_code == 400


def test_shipment_dispatch_and_arrival(owner_api, variant, variant2, company):
    set_stock(variant, pk=30)
    set_stock(variant2, pk=10)
    r = owner_api.post("/api/v1/inventory/shipments/", {"items": [
        {"variant_id": str(variant.pk), "quantity_dozens": 12},
        {"variant_id": str(variant2.pk), "quantity_dozens": 10},
    ]}, format="json")
    assert r.status_code == 201, r.data
    assert r.data["shipment_cost_per_dozen_sar"] == 5.0  # company default locked onto the batch
    assert r.data["total_dozens"] == 22
    assert r.data["total_cost_sar"] == 110.0
    variant.refresh_from_db()
    assert (variant.stock_pk, variant.stock_transit, variant.stock_ksa) == (18, 12, 0)

    batch_id = r.data["id"]
    r = owner_api.post(f"/api/v1/inventory/shipments/{batch_id}/arrive/", {}, format="json")
    assert r.status_code == 200
    variant.refresh_from_db()
    variant2.refresh_from_db()
    assert (variant.stock_pk, variant.stock_transit, variant.stock_ksa) == (18, 0, 12)
    assert (variant2.stock_transit, variant2.stock_ksa) == (0, 10)
    assert owner_api.post(f"/api/v1/inventory/shipments/{batch_id}/arrive/", {}, format="json").status_code == 400


def test_shipment_with_insufficient_stock_is_atomic(owner_api, variant, variant2):
    set_stock(variant, pk=30)
    set_stock(variant2, pk=1)
    r = owner_api.post("/api/v1/inventory/shipments/", {"shipment_cost_per_dozen_sar": "4", "items": [
        {"variant_id": str(variant.pk), "quantity_dozens": 10},
        {"variant_id": str(variant2.pk), "quantity_dozens": 5},
    ]}, format="json")
    assert r.status_code == 400
    variant.refresh_from_db()
    assert (variant.stock_pk, variant.stock_transit) == (30, 0)
    assert ShipmentBatch.objects.count() == 0


def test_arrival_date_cannot_precede_departure(owner_api, variant):
    set_stock(variant, pk=5)
    r = owner_api.post("/api/v1/inventory/shipments/", {"departure_date": "2026-05-10", "items": [
        {"variant_id": str(variant.pk), "quantity_dozens": 5}]}, format="json")
    r = owner_api.post(f"/api/v1/inventory/shipments/{r.data['id']}/arrive/", {"arrival_date": "2026-05-01"},
                       format="json")
    assert r.status_code == 400


def test_archive_product_is_soft(owner_api, product, variant):
    assert owner_api.delete(f"/api/v1/inventory/products/{product.pk}/").status_code == 204
    product.refresh_from_db()
    variant.refresh_from_db()
    assert product.is_active is False and variant.is_active is False
    assert Product.objects.count() == 1
    assert owner_api.get("/api/v1/inventory/products/").data["count"] == 0


def test_variant_with_stock_cannot_be_archived(owner_api, variant):
    set_stock(variant, ksa=3)
    assert owner_api.delete(f"/api/v1/inventory/variants/{variant.pk}/").status_code == 400
    assert ProductVariant.objects.get(pk=variant.pk).is_active


def test_inventory_stats_and_low_stock(owner_api, variant, variant2):
    set_stock(variant, pk=3, ksa=1)
    set_stock(variant2, ksa=20)
    stats = owner_api.get("/api/v1/inventory/stats/").data
    assert stats["stock_pk"] == 3 and stats["stock_ksa"] == 21 and stats["total_stock"] == 24
    low = owner_api.get("/api/v1/inventory/low-stock/").data["results"]
    assert [v["id"] for v in low] == [str(variant.pk)]


def test_upload_rejects_non_image_extension(owner_api, product):
    from django.core.files.uploadedfile import SimpleUploadedFile
    bad = SimpleUploadedFile("evil.svg", b"<svg onload='alert(1)'/>", content_type="image/svg+xml")
    r = owner_api.patch(f"/api/v1/inventory/products/{product.pk}/", {"image": bad}, format="multipart")
    assert r.status_code == 400


def test_material_cost_validation(owner_api, category):
    r = owner_api.post("/api/v1/inventory/products/", {"name": "X", "category": str(category.pk),
                                                        "labor_cost": "-1"}, format="json")
    assert r.status_code == 400
    assert Decimal("0") == sum((p.labor_cost for p in Product.objects.all()), Decimal("0"))
