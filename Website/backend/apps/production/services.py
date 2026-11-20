"""
Production services — piece-rate logging with automatic upper-pool and
inventory updates (FR-01, FR-02), plus worker payments (FR-03).
"""
from decimal import Decimal

from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.inventory.models import InventoryMovement, StockLocation
from apps.inventory.services import change_stock, lock_variant
from apps.records.models import BusinessContact, ContactType

from .models import ProductionLog, UpperTrackingPool, WorkerPayment


def _lock_worker(worker_id):
    try:
        return BusinessContact.objects.select_for_update().get(
            pk=worker_id, contact_type=ContactType.WORKER, is_active=True)
    except BusinessContact.DoesNotExist:
        raise ValidationError({"worker": "Select an active worker."})


def _lock_pool(product_id):
    pool, _ = UpperTrackingPool.objects.select_for_update().get_or_create(product_id=product_id)
    return pool


@transaction.atomic
def create_log(*, worker, product_variant, operation, quantity_dozens, rate_per_dozen, date, notes, user):
    worker = _lock_worker(worker.pk)
    if not worker.worker_is_active:
        raise ValidationError({"worker": f"{worker.full_name} is marked as no longer working."})
    variant = lock_variant(product_variant.pk)
    if not variant.is_active or not variant.product.is_active:
        raise ValidationError({"product_variant": "This product variant is archived."})
    if operation.is_final_step and quantity_dozens != quantity_dozens.to_integral_value():
        raise ValidationError({"quantity_dozens": "Finished goods enter stock in whole dozens. "
                                                  "Enter a whole number for the finishing step."})

    if operation.is_upper_creator or operation.is_upper_consumer:
        pool = _lock_pool(variant.product_id)
        if operation.is_upper_consumer and pool.available_dozens < quantity_dozens:
            raise ValidationError({"quantity_dozens": (
                f"Only {pool.available_dozens} dz of uppers are available for {variant.product.name}. "
                "Log the upper-making work first.")})
        pool.available_dozens += quantity_dozens if operation.is_upper_creator else -quantity_dozens
        pool.save(update_fields=["available_dozens", "updated_at", "version"])

    log = ProductionLog.objects.create(
        worker=worker, product_variant=variant, operation=operation, quantity_dozens=quantity_dozens,
        rate_per_dozen=rate_per_dozen, date=date, notes=notes, recorded_by=user,
    )

    if operation.is_final_step:
        change_stock(variant, StockLocation.PK, int(quantity_dozens), InventoryMovement.MovementType.PRODUCTION,
                     user=user, reference_type="ProductionLog", reference_id=log.pk,
                     notes=f"Finished by {worker.full_name}")
    return log


@transaction.atomic
def void_log(log_id, *, user, reason):
    """Reverse a mistaken entry: earnings, upper pool and (if still in stock) finished goods."""
    try:
        log = ProductionLog.objects.select_for_update().select_related(
            "operation", "product_variant").get(pk=log_id, is_active=True)
    except ProductionLog.DoesNotExist:
        raise ValidationError("Production entry not found or already voided.")
    op, qty = log.operation, log.quantity_dozens

    if op.is_upper_creator or op.is_upper_consumer:
        pool = _lock_pool(log.product_variant.product_id)
        if op.is_upper_creator:
            if pool.available_dozens < qty:
                raise ValidationError("These uppers have already been used by sole fixing. "
                                      "Void the sole-fixing entry first.")
            pool.available_dozens -= qty
        else:
            pool.available_dozens += qty
        pool.save(update_fields=["available_dozens", "updated_at", "version"])

    if op.is_final_step:
        variant = lock_variant(log.product_variant_id)
        if variant.stock_pk < int(qty):
            raise ValidationError("These finished dozens have already been shipped or sold, so the entry "
                                  "cannot be voided automatically.")
        change_stock(variant, StockLocation.PK, -int(qty), InventoryMovement.MovementType.PRODUCTION_VOID,
                     user=user, reference_type="ProductionLog", reference_id=log.pk, notes=f"Voided: {reason}")

    log.is_active = False
    log.void_reason = reason
    log.save(update_fields=["is_active", "void_reason", "updated_at", "version"])
    return log


@transaction.atomic
def create_payment(*, worker, amount, date, is_advance, notes, user):
    worker = _lock_worker(worker.pk)
    if amount <= Decimal("0"):
        raise ValidationError({"amount": "Amount must be greater than zero."})
    return WorkerPayment.objects.create(worker=worker, amount=amount, date=date, is_advance=is_advance,
                                        notes=notes, recorded_by=user)


@transaction.atomic
def void_payment(payment_id, *, reason):
    try:
        payment = WorkerPayment.objects.select_for_update().get(pk=payment_id, is_active=True)
    except WorkerPayment.DoesNotExist:
        raise ValidationError("Payment not found or already voided.")
    payment.is_active = False
    payment.void_reason = reason
    payment.save(update_fields=["is_active", "void_reason", "updated_at", "version"])
    return payment
