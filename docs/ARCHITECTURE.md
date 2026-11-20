# Architecture

## 1. Overview

```
 ┌──────────────┐     ┌───────────────┐
 │  Web browser │     │ Android / iOS │
 │  (Next.js)   │     │  (Expo app)   │
 └──────┬───────┘     └──────┬────────┘
        │ HTTPS + JWT        │ HTTPS + JWT
        ▼                    ▼
 ┌─────────────────────────────────────┐
 │ nginx  (TLS, static, /api → Django) │
 └──────┬──────────────────────┬───────┘
        ▼                      ▼
 ┌──────────────┐     ┌──────────────────────────┐
 │ Next.js      │     │ Django REST API          │
 │ standalone   │     │ (Gunicorn)               │
 └──────────────┘     │  views → services → ORM  │
                      └────────────┬─────────────┘
                                   ▼
                          ┌─────────────────┐
                          │  PostgreSQL 16  │
                          └─────────────────┘
```

Three tiers, as described in the SRS: presentation (web + mobile), business logic (Django services), data (PostgreSQL).
Both clients use the same versioned REST API (`/api/v1/`), so the numbers shown are always identical.

## 2. Backend layering

| Layer | Location | Responsibility |
|---|---|---|
| URL routing | `apps/*/urls.py` | Versioned endpoints |
| Views | `apps/*/views.py` | HTTP, permissions, validation via serializers, audit logging |
| Serializers | `apps/*/serializers.py` | Input validation and output shape |
| Services | `apps/*/services.py`, `finance/ledgers.py`, `finance/profit_loss.py`, `predictions/analytics.py`, `reports/analytics.py` | Business rules, always inside `transaction.atomic()` |
| Models | `apps/*/models.py` | Schema; every main table inherits `TimeStampedModel` (UUID key, timestamps, `version`, soft delete) |

Default permission: `IsManagement` (role OWNER or ADMIN). Default pagination: 25, client may ask up to 500.
All errors return `{"detail": "...", "errors": {...}}`.

## 3. Data model (main entities)

```
User ─┬─< AuditLog
      └─ (recorded_by on every transaction)

ProductCategory ─< Product ─< ProductVariant ─< InventoryMovement
                      │             │
                      │             ├─< ShipmentItem >─ ShipmentBatch
                      │             ├─< OrderItem ─< OrderItemAllocation (location, optional ShipmentItem)
                      │             └─< ProductionLog >─ ProductionOperation
                      └─ UpperTrackingPool (1:1)

BusinessContact (BUYER | WORKER | SALESMAN | SUPPLIER | EXT_SELLER)
   ├─< Order (buyer) ─< Payment
   ├─< ProductionLog, WorkerPayment          (worker)
   ├─< SupplierPurchase, SupplierPayment     (supplier / external seller)
   └─< SalesmanLedgerEntry                   (salesman: SALARY | EXPENSE | PAYMENT)

Company (single row): exchange rate, default transport cost, credit days
Expense, LendingRecord, MarketInsight
```

Units: quantities are in **dozens**; factory costs in **PKR**; sales, salesman costs and transport in **SAR**.

## 4. Business rules (where they are enforced)

| Rule | Code |
|---|---|
| Every stock change locks the variant row, can never go negative, and writes an `InventoryMovement` | `inventory/services.change_stock` |
| Shipment dispatch: PK → Transit; transport rate locked on the batch | `inventory/services.dispatch_shipment` |
| Shipment arrival: only the **unsold** remainder moves Transit → KSA | `inventory/services.receive_shipment` |
| Invoice fulfilment order: KSA → In Transit (oldest batch first) → Pakistan (Smart Skip); exact allocation recorded | `orders/services._plan_allocation` |
| Credit limit check (buyer outstanding + new balance) unless explicitly overridden | `orders/services.create_invoice` |
| Cancel restores stock to the original locations (or KSA if the batch has since arrived); return puts goods in KSA; both blocked while payments exist | `orders/services.change_status` |
| Overpayment impossible; lump-sum buyer payments applied oldest invoice first | `orders/services.record_payment`, `receive_buyer_payment` |
| Upper Making adds to the pool; Sole Fixing cannot exceed the pool; Finishing adds whole dozens to PK stock | `production/services.create_log` |
| Voiding a production entry reverses earnings, pool and stock (refused if already used) | `production/services.void_log` |
| Balances are computed from transactions, never stored | `finance/ledgers.py` |
| Profit & loss: revenue vs wages + purchases + salesman costs + transport + other expenses; SAR converted at the owner's rate, never guessed | `finance/profit_loss.py` |

## 5. Concurrency and integrity

- Row locks (`SELECT … FOR UPDATE`) on variants, shipment items, orders, contacts and the upper pool, taken in a stable
  order to avoid deadlocks.
- Idempotency key on invoice creation prevents duplicates from double taps or retries.
- Invoice numbers `INV-YYYY-NNNN` are retried on a unique-constraint clash.
- Business records are soft-deleted (`is_active = False`) or voided with a reason; history is never lost.
- Append-only `AuditLog` (create/update/delete/login/logout, with before/after values and IP).

## 6. Clients

**Web** (`Website/frontend`): Next.js App Router, client components, SWR caching keyed by API path, a small UI kit
on the SLATE design tokens, JWT kept in `localStorage` with automatic refresh.

**Mobile** (`Mobile`): Expo Router with a protected stack and five tabs, tokens in the device keychain/keystore,
the same API and rules. The server address can be changed at sign-in.

## 7. Deployment

`Website/docker-compose.yml` runs PostgreSQL, the API (Gunicorn, migrations on start), the Next.js standalone server
and nginx. See [DEPLOYMENT.md](DEPLOYMENT.md).
