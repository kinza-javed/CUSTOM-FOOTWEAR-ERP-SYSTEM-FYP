"""
Contact ledgers, always computed from source transactions.

Sign convention for ``balance``:
* BUYER:                     balance = billed − paid  (> 0 means the buyer owes us)
* WORKER, SUPPLIER,
  EXT_SELLER, SALESMAN:      balance = charged − paid (> 0 means we owe them)

Currencies: buyers and salesmen are tracked in SAR; workers and suppliers in PKR.
"""
from decimal import Decimal

from django.db.models import DecimalField, OuterRef, Subquery, Sum, Value
from django.db.models.functions import Coalesce

from apps.orders.models import Order, OrderStatus
from apps.production.models import ProductionLog, WorkerPayment
from apps.records.models import ContactType

from .models import Payment, SalesmanLedgerEntry, SupplierPayment, SupplierPurchase

ZERO = Decimal("0.00")
_DEC = DecimalField(max_digits=16, decimal_places=2)
REVENUE_STATUSES = (OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.SHIPPED, OrderStatus.DELIVERED)

LEDGER_CURRENCY = {
    ContactType.BUYER: "SAR",
    ContactType.SALESMAN: "SAR",
    ContactType.WORKER: "PKR",
    ContactType.SUPPLIER: "PKR",
    ContactType.EXT_SELLER: "PKR",
}


def _sum_subquery(model, fk, amount_field, **filters):
    qs = (model.objects.filter(**{fk: OuterRef("pk")}, **filters)
          .order_by().values(fk).annotate(t=Sum(amount_field)).values("t"))
    return Coalesce(Subquery(qs, output_field=_DEC), Value(ZERO), output_field=_DEC)


def annotate_balances(queryset):
    """Annotate contacts with ``ledger_charged`` and ``ledger_paid`` for every contact type."""
    return queryset.annotate(
        _worker_earned=_sum_subquery(ProductionLog, "worker", "total_earned", is_active=True),
        _worker_paid=_sum_subquery(WorkerPayment, "worker", "amount", is_active=True),
        _supplier_bought=_sum_subquery(SupplierPurchase, "supplier", "amount", is_active=True),
        _supplier_paid=_sum_subquery(SupplierPayment, "supplier", "amount", is_active=True),
        _salesman_cost=_sum_subquery(SalesmanLedgerEntry, "salesman", "amount", is_active=True,
                                     entry_type__in=["SALARY", "EXPENSE"]),
        _salesman_paid=_sum_subquery(SalesmanLedgerEntry, "salesman", "amount", is_active=True,
                                     entry_type="PAYMENT"),
        _buyer_billed=_sum_subquery(Order, "buyer", "total_amount", is_active=True, status__in=REVENUE_STATUSES),
        _buyer_paid=_sum_subquery(Order, "buyer", "amount_paid", is_active=True, status__in=REVENUE_STATUSES),
    )


def summary_from_annotations(contact):
    t = contact.contact_type
    if t == ContactType.WORKER:
        charged, paid = contact._worker_earned, contact._worker_paid
    elif t in (ContactType.SUPPLIER, ContactType.EXT_SELLER):
        charged, paid = contact._supplier_bought, contact._supplier_paid
    elif t == ContactType.SALESMAN:
        charged, paid = contact._salesman_cost, contact._salesman_paid
    else:
        charged, paid = contact._buyer_billed, contact._buyer_paid
    return {"currency": LEDGER_CURRENCY[t], "charged": charged, "paid": paid, "balance": charged - paid}


def contact_summary(contact):
    from apps.records.models import BusinessContact
    annotated = annotate_balances(BusinessContact.objects.filter(pk=contact.pk)).get()
    return summary_from_annotations(annotated)


def _entry(date, created, kind, description, reference, charge=ZERO, payment=ZERO, link=None):
    return {"date": date, "created_at": created, "type": kind, "description": description,
            "reference": reference, "charge": charge, "payment": payment, "link": link}


def statement(contact, date_from=None, date_to=None):
    """
    Chronological statement with a running balance. ``opening_balance`` covers
    every transaction before ``date_from`` so the closing figure is exact.
    """
    t = contact.contact_type
    rows = []
    if t == ContactType.WORKER:
        for log in ProductionLog.objects.filter(worker=contact, is_active=True).select_related(
                "operation", "product_variant__product"):
            rows.append(_entry(log.date, log.created_at, "WORK",
                               f"{log.operation.name} — {log.product_variant.product.name} "
                               f"({log.product_variant.color}, {log.product_variant.size}) "
                               f"{log.quantity_dozens} dz × {log.rate_per_dozen}",
                               f"LOG-{log.pk}", charge=log.total_earned))
        for p in WorkerPayment.objects.filter(worker=contact, is_active=True):
            rows.append(_entry(p.date, p.created_at, "ADVANCE" if p.is_advance else "PAYMENT",
                               p.notes or ("Advance" if p.is_advance else "Payment"), f"PAY-{p.pk}", payment=p.amount))
    elif t in (ContactType.SUPPLIER, ContactType.EXT_SELLER):
        for pu in SupplierPurchase.objects.filter(supplier=contact, is_active=True):
            rows.append(_entry(pu.purchase_date, pu.created_at, "PURCHASE", pu.description,
                               pu.invoice_reference or str(pu.pk)[:8], charge=pu.amount))
        for p in SupplierPayment.objects.filter(supplier=contact, is_active=True):
            rows.append(_entry(p.payment_date, p.created_at, "PAYMENT", p.notes or p.get_payment_method_display(),
                               p.reference_number or str(p.pk)[:8], payment=p.amount))
    elif t == ContactType.SALESMAN:
        for e in SalesmanLedgerEntry.objects.filter(salesman=contact, is_active=True):
            if e.entry_type == "PAYMENT":
                rows.append(_entry(e.entry_date, e.created_at, "PAYMENT", e.description or "Payment",
                                   str(e.pk)[:8], payment=e.amount))
            else:
                label = (f"Salary {e.salary_month}" if e.entry_type == "SALARY"
                         else f"{e.get_expense_category_display() or 'Expense'}: {e.description}")
                rows.append(_entry(e.entry_date, e.created_at, e.entry_type, label, str(e.pk)[:8], charge=e.amount))
    else:
        for o in Order.objects.filter(buyer=contact, is_active=True, status__in=REVENUE_STATUSES):
            rows.append(_entry(o.order_date, o.created_at, "INVOICE", f"Invoice {o.order_number}",
                               o.order_number, charge=o.total_amount, link=str(o.pk)))
        for p in Payment.objects.filter(order__buyer=contact, is_active=True,
                                        order__status__in=REVENUE_STATUSES).select_related("order"):
            rows.append(_entry(p.payment_date, p.created_at, "PAYMENT",
                               f"Payment for {p.order.order_number} ({p.get_payment_method_display()})",
                               p.reference_number or p.order.order_number, payment=p.amount, link=str(p.order_id)))

    rows.sort(key=lambda r: (r["date"], r["created_at"]))
    opening, balance, out = ZERO, ZERO, []
    for r in rows:
        balance += r["charge"] - r["payment"]
        if date_from and r["date"] < date_from:
            opening = balance
            continue
        if date_to and r["date"] > date_to:
            continue
        out.append({**r, "balance": balance})
    period = out
    return {
        "currency": LEDGER_CURRENCY[t],
        "opening_balance": opening,
        "total_charges": sum((r["charge"] for r in period), ZERO),
        "total_payments": sum((r["payment"] for r in period), ZERO),
        "closing_balance": period[-1]["balance"] if period else opening,
        "entries": period,
    }

