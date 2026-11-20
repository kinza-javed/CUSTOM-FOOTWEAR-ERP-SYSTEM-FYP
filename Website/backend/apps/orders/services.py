"""
Sales invoice services: creation with Smart Skip fulfilment, payments,
cancellation/return with exact stock restoration.
"""
from datetime import timedelta
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.core.models import Company
from apps.finance.models import Payment
from apps.inventory.models import InventoryMovement, ShipmentItem, ShipmentStatus, StockLocation
from apps.inventory.services import change_stock, lock_variant
from apps.records.models import BusinessContact, ContactType

from .models import (
    Order,
    OrderItem,
    OrderItemAllocation,
    OrderStatus,
    OrderStatusHistory,
)

REVENUE_STATUSES = (OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.SHIPPED, OrderStatus.DELIVERED)

VALID_TRANSITIONS = {
    OrderStatus.DRAFT: (OrderStatus.CONFIRMED, OrderStatus.CANCELLED),
    OrderStatus.PENDING: (OrderStatus.CONFIRMED, OrderStatus.CANCELLED),
    OrderStatus.CONFIRMED: (OrderStatus.PROCESSING, OrderStatus.SHIPPED, OrderStatus.DELIVERED, OrderStatus.CANCELLED),
    OrderStatus.PROCESSING: (OrderStatus.SHIPPED, OrderStatus.DELIVERED, OrderStatus.CANCELLED),
    OrderStatus.SHIPPED: (OrderStatus.DELIVERED, OrderStatus.RETURNED),
    OrderStatus.DELIVERED: (OrderStatus.RETURNED,),
}

SALE = InventoryMovement.MovementType.SALE


def buyer_outstanding(buyer, exclude_order=None) -> Decimal:
    qs = Order.objects.filter(buyer=buyer, is_active=True, status__in=REVENUE_STATUSES)
    if exclude_order is not None:
        qs = qs.exclude(pk=exclude_order.pk)
    totals = qs.aggregate(
        billed=Sum("total_amount"), paid=Sum("amount_paid"))
    return (totals["billed"] or Decimal("0")) - (totals["paid"] or Decimal("0"))


def _plan_allocation(variant, qty, allow_smart_skip):
    """
    Decide where ``qty`` dozens come from: KSA Ready first, then In Transit
    (oldest shipment first), then Pakistan Ready. Returns a list of
    (location, quantity, shipment_item_or_None).
    """
    plan, remaining = [], qty
    take = min(variant.stock_ksa, remaining)
    if take:
        plan.append((StockLocation.KSA, take, None))
        remaining -= take
    if remaining and allow_smart_skip:
        items = (ShipmentItem.objects.select_for_update()
                 .filter(variant=variant, batch__status=ShipmentStatus.IN_TRANSIT)
                 .select_related("batch").order_by("batch__departure_date", "batch__created_at", "id"))
        for item in items:
            take = min(item.quantity_remaining, remaining)
            if take:
                plan.append((StockLocation.TRANSIT, take, item))
                remaining -= take
            if not remaining:
                break
        if remaining:
            take = min(variant.stock_pk, remaining)
            if take:
                plan.append((StockLocation.PK, take, None))
                remaining -= take
    if remaining:
        available = variant.stock_ksa + (variant.stock_transit + variant.stock_pk if allow_smart_skip else 0)
        where = "across KSA, In Transit and Pakistan" if allow_smart_skip else "in KSA Ready"
        raise ValidationError(
            f"Not enough stock for {variant.sku}: {available} dz available {where}, {qty} dz requested."
        )
    return plan


def preview_allocation(lines, allow_smart_skip=True):
    """Read-only Smart Skip preview used by the invoice form."""
    from apps.inventory.models import ProductVariant

    result = []
    for line in lines:
        try:
            variant = ProductVariant.objects.select_related("product").get(pk=line["variant_id"], is_active=True)
        except ProductVariant.DoesNotExist:
            raise ValidationError({"items": f"Product variant {line['variant_id']} does not exist."})
        qty = line["quantity"]
        transit_available = sum(
            i.quantity_remaining for i in ShipmentItem.objects.filter(
                variant=variant, batch__status=ShipmentStatus.IN_TRANSIT))
        from_ksa = min(variant.stock_ksa, qty)
        rest = qty - from_ksa
        from_transit = min(transit_available, rest) if allow_smart_skip else 0
        rest -= from_transit
        from_pk = min(variant.stock_pk, rest) if allow_smart_skip else 0
        rest -= from_pk
        result.append({
            "variant_id": str(variant.pk), "sku": variant.sku, "requested": qty,
            "from_ksa": from_ksa, "from_transit": from_transit, "from_pk": from_pk,
            "shortfall": rest, "smart_skip": bool(from_transit or from_pk),
        })
    return result


@transaction.atomic
def create_invoice(*, data, user):
    buyer = None
    if data.get("buyer_id"):
        try:
            buyer = BusinessContact.objects.select_for_update().get(
                pk=data["buyer_id"], contact_type=ContactType.BUYER, is_active=True)
        except BusinessContact.DoesNotExist:
            raise ValidationError({"buyer_id": "Select an active buyer."})
    buyer_name = (buyer.full_name if buyer else data.get("buyer_name", "")).strip()
    if not buyer_name:
        raise ValidationError({"buyer_id": "A buyer is required."})

    idem = data.get("idempotency_key") or None
    if idem:
        existing = Order.objects.filter(idempotency_key=idem).first()
        if existing:
            return existing, False

    company = Company.objects.get_solo()
    order_date = data.get("order_date") or timezone.localdate()
    due_date = data.get("due_date") or (order_date + timedelta(days=company.default_credit_days))
    if due_date < order_date:
        raise ValidationError({"due_date": "Due date cannot be before the invoice date."})

    allow_smart_skip = data.get("allow_smart_skip", True)

    # Merge duplicate lines of the same variant, then lock variants in a stable order.
    lines = {}
    for line in data["items"]:
        key = str(line["variant_id"])
        if key in lines:
            if line.get("unit_price") is not None and lines[key]["unit_price"] not in (None, line["unit_price"]):
                raise ValidationError({"items": "The same product variant appears twice with different prices."})
            lines[key]["quantity"] += line["quantity"]
        else:
            lines[key] = {"variant_id": line["variant_id"], "quantity": line["quantity"],
                          "unit_price": line.get("unit_price")}

    order = None
    for _attempt in range(5):
        try:
            with transaction.atomic():
                order = Order.objects.create(
                    order_number=Order.next_order_number(order_date),
                    idempotency_key=idem,
                    buyer=buyer,
                    buyer_name=buyer_name,
                    buyer_phone=(buyer.phone_primary if buyer else data.get("buyer_phone", "")),
                    buyer_address=(buyer.address if buyer else data.get("buyer_address", "")),
                    discount_amount=data.get("discount_amount") or Decimal("0"),
                    shipping_charge=data.get("shipping_charge") or Decimal("0"),
                    currency="SAR",
                    order_date=order_date,
                    due_date=due_date,
                    expected_delivery=data.get("expected_delivery"),
                    notes=data.get("notes", ""),
                    created_by=user,
                    status=OrderStatus.CONFIRMED,
                )
            break
        except IntegrityError:
            if idem and Order.objects.filter(idempotency_key=idem).exists():
                return Order.objects.get(idempotency_key=idem), False
            continue  # invoice number taken by a concurrent request: retry
    if order is None:
        raise ValidationError("Could not allocate an invoice number. Please try again.")

    smart_skip = False
    for key in sorted(lines):
        line = lines[key]
        variant = lock_variant(line["variant_id"])
        if not variant.is_active or not variant.product.is_active:
            raise ValidationError({"items": f"{variant.sku} is archived and cannot be sold."})
        unit_price = line["unit_price"] if line["unit_price"] is not None else variant.effective_price
        if unit_price is None or unit_price < 0:
            raise ValidationError({"items": f"Set a price for {variant.sku}."})

        item = OrderItem.objects.create(
            order=order, variant=variant, product_name=variant.product.name, variant_sku=variant.sku,
            size=variant.size, color=variant.color, quantity=line["quantity"], unit_price=unit_price,
        )
        for location, qty, shipment_item in _plan_allocation(variant, line["quantity"], allow_smart_skip):
            change_stock(variant, location, -qty, SALE, user=user, reference_type="Order",
                         reference_id=order.pk, notes=f"Sold on {order.order_number}")
            if shipment_item is not None:
                shipment_item.quantity_sold_in_transit += qty
                shipment_item.save(update_fields=["quantity_sold_in_transit"])
            if location != StockLocation.KSA:
                smart_skip = True
            OrderItemAllocation.objects.create(order_item=item, location=location, quantity=qty,
                                               shipment_item=shipment_item)

    order.recalculate_totals()
    if order.total_amount < 0:
        raise ValidationError({"discount_amount": "The discount cannot exceed the invoice subtotal."})
    if smart_skip:
        order.smart_skip_applied = True
        order.save(update_fields=["smart_skip_applied"])

    upfront = data.get("upfront_payment") or Decimal("0")
    if upfront > order.total_amount:
        raise ValidationError({"upfront_payment": "The upfront payment cannot exceed the invoice total."})

    if buyer is not None and buyer.buyer_credit_limit > 0 and not data.get("override_credit_limit"):
        projected = buyer_outstanding(buyer, exclude_order=order) + (order.total_amount - upfront)
        if projected > buyer.buyer_credit_limit:
            raise ValidationError(
                f"This invoice would take {buyer.full_name}'s unpaid balance to SAR {projected:,.2f}, "
                f"above the credit limit of SAR {buyer.buyer_credit_limit:,.2f}."
            )

    if upfront > 0:
        Payment.objects.create(order=order, amount=upfront, payment_method=data.get("payment_method") or "CASH",
                               payment_date=order_date, received_by=user, notes="Upfront payment at invoice")
    order.refresh_payment_status()

    OrderStatusHistory.objects.create(order=order, from_status="", to_status=order.status, changed_by=user,
                                      notes="Invoice created" + (" (Smart Skip applied)" if smart_skip else ""))
    return order, True


def _restore_stock(order, user, *, to_ksa, movement_type, note):
    """Put the sold dozens back. Cancellation restores to the original location; returns go to KSA."""
    for item in order.items.select_related("variant").order_by("variant_id"):
        variant = lock_variant(item.variant_id)
        for alloc in item.allocations.select_related("shipment_item__batch").order_by("id"):
            location = StockLocation.KSA if to_ksa else alloc.location
            if location == StockLocation.TRANSIT:
                shipment_item = ShipmentItem.objects.select_for_update().select_related("batch").get(
                    pk=alloc.shipment_item_id)
                if shipment_item.batch.status == ShipmentStatus.ARRIVED:
                    location = StockLocation.KSA  # the shipment has since landed
                else:
                    shipment_item.quantity_sold_in_transit -= alloc.quantity
                    shipment_item.save(update_fields=["quantity_sold_in_transit"])
            change_stock(variant, location, alloc.quantity, movement_type, user=user,
                         reference_type="Order", reference_id=order.pk, notes=note)


@transaction.atomic
def change_status(order_id, new_status, *, user, notes=""):
    try:
        order = Order.objects.select_for_update().get(pk=order_id, is_active=True)
    except Order.DoesNotExist:
        raise ValidationError("Invoice not found.")
    old_status = order.status
    if new_status not in VALID_TRANSITIONS.get(old_status, ()):
        raise ValidationError(f"An invoice cannot move from {order.get_status_display()} to "
                              f"{OrderStatus(new_status).label}.")

    if new_status in (OrderStatus.CANCELLED, OrderStatus.RETURNED):
        if order.payments.filter(is_active=True).exists():
            raise ValidationError("Void the payments recorded on this invoice before cancelling or returning it.")
        if new_status == OrderStatus.CANCELLED:
            _restore_stock(order, user, to_ksa=False, movement_type=InventoryMovement.MovementType.CANCELLATION,
                           note=f"{order.order_number} cancelled")
        else:
            _restore_stock(order, user, to_ksa=True, movement_type=InventoryMovement.MovementType.RETURN,
                           note=f"{order.order_number} returned by buyer")

    order.status = new_status
    if new_status == OrderStatus.DELIVERED:
        order.delivered_date = timezone.localdate()
    order.save(update_fields=["status", "delivered_date", "updated_at", "version"])
    OrderStatusHistory.objects.create(order=order, from_status=old_status, to_status=new_status,
                                      changed_by=user, notes=notes)
    return order


@transaction.atomic
def record_payment(order_id, *, amount, user, payment_date=None, method="CASH", reference="", notes=""):
    try:
        order = Order.objects.select_for_update().get(pk=order_id, is_active=True)
    except Order.DoesNotExist:
        raise ValidationError("Invoice not found.")
    if order.status not in REVENUE_STATUSES:
        raise ValidationError("Payments can only be recorded on active invoices.")
    if amount <= 0:
        raise ValidationError({"amount": "Amount must be greater than zero."})
    if amount > order.balance_due:
        raise ValidationError({"amount": f"Amount exceeds the balance due of {order.currency} {order.balance_due:,.2f}."})
    payment = Payment.objects.create(order=order, amount=amount, payment_method=method,
                                     payment_date=payment_date or timezone.localdate(),
                                     reference_number=reference, notes=notes, received_by=user)
    order.refresh_payment_status()
    return payment


@transaction.atomic
def void_payment(payment_id, *, user, reason):
    try:
        payment = Payment.objects.select_for_update().select_related("order").get(pk=payment_id, is_active=True)
    except Payment.DoesNotExist:
        raise ValidationError("Payment not found.")
    payment.is_active = False
    payment.notes = (payment.notes + f"\nVoided: {reason}").strip()
    payment.save(update_fields=["is_active", "notes", "updated_at", "version"])
    order = Order.objects.select_for_update().get(pk=payment.order_id)
    order.refresh_payment_status()
    return payment


@transaction.atomic
def receive_buyer_payment(buyer_id, *, amount, user, payment_date=None, method="CASH", reference="", notes=""):
    """Apply a lump-sum buyer payment to their oldest unpaid invoices first (FIFO)."""
    try:
        buyer = BusinessContact.objects.select_for_update().get(pk=buyer_id, contact_type=ContactType.BUYER)
    except BusinessContact.DoesNotExist:
        raise ValidationError("Buyer not found.")
    if amount <= 0:
        raise ValidationError({"amount": "Amount must be greater than zero."})
    open_orders = list(Order.objects.select_for_update()
                       .filter(buyer=buyer, is_active=True, status__in=REVENUE_STATUSES)
                       .order_by("order_date", "created_at"))
    outstanding = sum((o.balance_due for o in open_orders if o.balance_due > 0), Decimal("0"))
    if amount > outstanding:
        raise ValidationError({"amount": f"Amount exceeds {buyer.full_name}'s outstanding balance of "
                                         f"SAR {outstanding:,.2f}."})
    remaining, payments = amount, []
    for order in open_orders:
        if remaining <= 0:
            break
        due = order.balance_due
        if due <= 0:
            continue
        portion = min(due, remaining)
        payments.append(Payment.objects.create(
            order=order, amount=portion, payment_method=method, payment_date=payment_date or timezone.localdate(),
            reference_number=reference, notes=notes or "Buyer account payment", received_by=user))
        order.refresh_payment_status()
        remaining -= portion
    return payments
