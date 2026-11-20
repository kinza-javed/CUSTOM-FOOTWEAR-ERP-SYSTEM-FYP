"""
Inventory domain services.

Every stock change in the system goes through ``change_stock`` so that:
* the variant row is locked (``SELECT ... FOR UPDATE``) for the duration of
  the surrounding transaction,
* stock can never become negative, and
* an immutable ``InventoryMovement`` row records the change.

Callers must run inside ``transaction.atomic()``.
"""
from datetime import date

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.core.models import Company

from .models import (
    STOCK_FIELD,
    InventoryMovement,
    ProductVariant,
    ShipmentBatch,
    ShipmentItem,
    ShipmentStatus,
    StockLocation,
)


def lock_variant(variant_id) -> ProductVariant:
    try:
        return ProductVariant.objects.select_for_update().select_related("product").get(pk=variant_id)
    except ProductVariant.DoesNotExist:
        raise ValidationError({"variant": f"Product variant {variant_id} does not exist."})


def change_stock(variant, location, delta, movement_type, *, user=None,
                 reference_type="", reference_id="", notes="") -> InventoryMovement:
    """Apply ``delta`` dozens at ``location`` on an already-locked variant."""
    if delta == 0:
        raise ValidationError("Quantity must not be zero.")
    field = STOCK_FIELD[location]
    before = getattr(variant, field)
    after = before + delta
    if after < 0:
        raise ValidationError(
            f"Insufficient {StockLocation(location).label} stock for {variant.sku}: "
            f"available {before} dz, requested {-delta} dz."
        )
    setattr(variant, field, after)
    variant.save(update_fields=[field, "updated_at", "version"])
    return InventoryMovement.objects.create(
        variant=variant,
        movement_type=movement_type,
        location=location,
        quantity=delta,
        stock_before=before,
        stock_after=after,
        reference_type=reference_type,
        reference_id=str(reference_id) if reference_id else "",
        notes=notes,
        created_by=user,
    )


def _next_batch_number(on_date: date) -> str:
    prefix = f"SHP-{on_date:%Y%m%d}-"
    last = (ShipmentBatch.objects.filter(batch_number__startswith=prefix)
            .order_by("-batch_number").values_list("batch_number", flat=True).first())
    seq = int(last.rsplit("-", 1)[1]) + 1 if last else 1
    return f"{prefix}{seq:03d}"


@transaction.atomic
def dispatch_shipment(*, items, user, cost_per_dozen_sar=None, departure_date=None, notes=""):
    """
    Move stock from Pakistan Ready to In Transit as one shipment batch.

    ``items`` is a list of ``{"variant_id": uuid, "quantity_dozens": int}``.
    The transport cost per dozen is locked onto the batch; when it is not
    supplied the company default is used.
    """
    if not items:
        raise ValidationError({"items": "Add at least one product to the shipment."})

    merged = {}
    for item in items:
        qty = int(item["quantity_dozens"])
        if qty <= 0:
            raise ValidationError({"items": "Each quantity must be at least 1 dozen."})
        merged[item["variant_id"]] = merged.get(item["variant_id"], 0) + qty

    if cost_per_dozen_sar is None:
        cost_per_dozen_sar = Company.objects.get_solo().default_shipment_cost_per_dozen_sar
    departure_date = departure_date or timezone.localdate()

    batch = ShipmentBatch.objects.create(
        batch_number=_next_batch_number(departure_date),
        shipment_cost_per_dozen_sar=cost_per_dozen_sar,
        departure_date=departure_date,
        notes=notes,
        created_by=user,
    )
    # Lock variants in a stable order to avoid deadlocks between concurrent requests.
    for variant_id in sorted(merged, key=str):
        qty = merged[variant_id]
        variant = lock_variant(variant_id)
        if not variant.is_active:
            raise ValidationError({"items": f"{variant.sku} is archived and cannot be shipped."})
        change_stock(variant, StockLocation.PK, -qty, InventoryMovement.MovementType.SHIPMENT_OUT,
                     user=user, reference_type="ShipmentBatch", reference_id=batch.pk,
                     notes=f"Dispatched in {batch.batch_number}")
        change_stock(variant, StockLocation.TRANSIT, qty, InventoryMovement.MovementType.SHIPMENT_OUT,
                     user=user, reference_type="ShipmentBatch", reference_id=batch.pk,
                     notes=f"Dispatched in {batch.batch_number}")
        ShipmentItem.objects.create(batch=batch, variant=variant, quantity_dozens=qty)
    return batch


@transaction.atomic
def receive_shipment(batch_id, *, user, arrival_date=None):
    """Move the unsold remainder of a batch from In Transit to KSA Ready."""
    try:
        batch = ShipmentBatch.objects.select_for_update().get(pk=batch_id)
    except ShipmentBatch.DoesNotExist:
        raise ValidationError("Shipment not found.")
    if batch.status == ShipmentStatus.ARRIVED:
        raise ValidationError("This shipment has already been received.")

    arrival_date = arrival_date or timezone.localdate()
    if arrival_date < batch.departure_date:
        raise ValidationError({"arrival_date": "Arrival date cannot be before the departure date."})

    for item in batch.items.select_for_update().order_by("variant_id"):
        remaining = item.quantity_remaining
        if remaining <= 0:
            continue
        variant = lock_variant(item.variant_id)
        change_stock(variant, StockLocation.TRANSIT, -remaining, InventoryMovement.MovementType.SHIPMENT_IN,
                     user=user, reference_type="ShipmentBatch", reference_id=batch.pk,
                     notes=f"Received {batch.batch_number}")
        change_stock(variant, StockLocation.KSA, remaining, InventoryMovement.MovementType.SHIPMENT_IN,
                     user=user, reference_type="ShipmentBatch", reference_id=batch.pk,
                     notes=f"Received {batch.batch_number}")

    batch.status = ShipmentStatus.ARRIVED
    batch.arrival_date = arrival_date
    batch.save(update_fields=["status", "arrival_date", "updated_at", "version"])
    return batch
