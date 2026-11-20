# API reference (v1)

Base URL: `/api/v1`. All endpoints except login, refresh and `/api/health/` need `Authorization: Bearer <access token>`
and an OWNER or ADMIN account. Lists are paginated: `?page=2&page_size=100` (max 500) and return
`{count, next, previous, results}`. Errors return `{"detail": "...", "errors": {...}}`.

Quantities are in dozens. Money: PKR for factory costs, SAR for sales, salesman and transport.

## Authentication — `/auth/`

| Method | Path | Notes |
|---|---|---|
| POST | `/auth/login/` | `{email, password}` → `{access, refresh, user}`. Rate-limited (10/min). |
| POST | `/auth/refresh/` | `{refresh}` → new `{access, refresh}` (rotation; old refresh is blacklisted) |
| POST | `/auth/logout/` | `{refresh}` → 205; revokes the refresh token |
| GET / PATCH | `/auth/profile/` | Own profile; role and email cannot be changed here |
| POST | `/auth/change-password/` | `{old_password, new_password}`; signs out other sessions |
| GET / POST | `/auth/users/` | List / create users (password policy enforced) |
| GET / PATCH / DELETE | `/auth/users/{id}/` | DELETE deactivates. Only ADMIN can grant or modify ADMIN. |

## Core — `/core/`

| Method | Path | Notes |
|---|---|---|
| GET / PATCH | `/core/company/` | Company profile, `sar_to_pkr_rate`, `default_shipment_cost_per_dozen_sar`, `default_credit_days` |
| GET | `/core/audit-logs/` | Filter `action`, `model_name`, `user` |
| GET | `/core/dashboard/stats/` | KPIs, stock by location, 30-day profit, recent activity |

## Inventory — `/inventory/`

| Method | Path | Notes |
|---|---|---|
| GET / POST | `/inventory/categories/` | |
| GET / PATCH / DELETE | `/inventory/categories/{id}/` | DELETE archives; refused while active products exist |
| GET / POST | `/inventory/products/` | POST accepts `new_variants: [{size, color, shoe_model?, color_hex?}]`; SKU prefix generated if empty |
| GET / PATCH / DELETE | `/inventory/products/{id}/` | DELETE archives the product and its variants |
| GET / POST | `/inventory/variants/` | Stock fields are read-only |
| GET / PATCH / DELETE | `/inventory/variants/{id}/` | DELETE refused while stock > 0 |
| POST | `/inventory/variants/{id}/adjust-stock/` | `{quantity, reason: PURCHASE|RETURN|DAMAGE|ADJUSTMENT, location: PK|KSA, notes}` |
| GET | `/inventory/movements/` | Filter `variant`, `variant__product`, `movement_type`, `location` |
| GET / POST | `/inventory/materials/`, GET / PATCH / DELETE `/inventory/materials/{id}/` | Raw materials |
| GET | `/inventory/stats/`, `/inventory/low-stock/` | |
| GET / POST | `/inventory/shipments/` | POST `{items: [{variant_id, quantity_dozens}], shipment_cost_per_dozen_sar?, departure_date?, notes?}` |
| GET | `/inventory/shipments/{id}/` | |
| POST | `/inventory/shipments/{id}/arrive/` | `{arrival_date?}` — moves the unsold remainder to KSA |

## Sales — `/orders/`

| Method | Path | Notes |
|---|---|---|
| GET | `/orders/` | Filter `status`, `payment_status`, `buyer`, `smart_skip_applied`, `date_from`, `date_to`, `overdue=true`; `search` |
| POST | `/orders/create/` | `{buyer_id, items: [{variant_id, quantity, unit_price?}], order_date?, due_date?, discount_amount?, shipping_charge?, upfront_payment?, payment_method?, allow_smart_skip?, override_credit_limit?, notes?, idempotency_key?}` |
| POST | `/orders/preview-allocation/` | Same `items` → where each line would be fulfilled from (no changes) |
| GET / PATCH | `/orders/{id}/` | PATCH only `notes`, `due_date`, `expected_delivery` |
| POST | `/orders/{id}/status/` | `{status, notes}` — CONFIRMED → PROCESSING → SHIPPED → DELIVERED; CANCELLED; RETURNED |
| POST | `/orders/{id}/payments/` | `{amount, payment_date?, payment_method?, reference_number?, notes?}`; cannot exceed balance |
| GET | `/orders/payments/` (alias `/finance/payments/`) | |
| POST | `/orders/payments/{id}/void/` | `{reason}` |
| GET | `/orders/stats/` | |

## Directory — `/records/`

| Method | Path | Notes |
|---|---|---|
| GET / POST | `/records/contacts/` | `?type=BUYER|WORKER|SALESMAN|SUPPLIER|EXT_SELLER`, `balance=dues|clear`, `search`; each contact has a computed `ledger` |
| GET / PATCH / DELETE | `/records/contacts/{id}/` | Type cannot change; DELETE refused while a balance is open |
| GET | `/records/contacts/{id}/statement/` | `?date_from&date_to` — opening balance, entries with running balance, closing balance |
| POST | `/records/contacts/{id}/receive-payment/` | Buyer lump sum, applied oldest invoice first |
| GET / POST | `/records/contacts/{id}/activity/` | Notes and calls timeline |
| GET | `/records/stats/` | Counts, receivables and payables |

## Production — `/production/`

| Method | Path | Notes |
|---|---|---|
| GET / POST | `/production/operations/`, GET / PATCH / DELETE `/production/operations/{id}/` | Flags: `is_upper_creator`, `is_upper_consumer`, `is_final_step`; `default_rate_per_dozen` |
| GET / POST | `/production/logs/` | `{worker, product_variant, operation, quantity_dozens, rate_per_dozen?, date?, notes?}` |
| GET | `/production/logs/{id}/` | |
| POST | `/production/logs/{id}/void/` | `{reason}` — reverses earnings, pool, stock |
| GET / POST | `/production/payments/` | `{worker, amount, date?, is_advance?, notes?}` |
| POST | `/production/payments/{id}/void/` | `{reason}` |
| GET | `/production/upper-pools/` | |

## Finance — `/finance/`

| Method | Path | Notes |
|---|---|---|
| GET / POST | `/finance/expenses/`, GET / PATCH / DELETE `/finance/expenses/{id}/` | `currency: PKR|SAR` |
| GET / POST | `/finance/supplier-purchases/` | Optional `raw_material` + `quantity` adds to material stock |
| POST | `/finance/supplier-purchases/{id}/void/` | |
| GET / POST | `/finance/supplier-payments/`, POST `.../{id}/void/` | |
| GET / POST | `/finance/salesman-entries/`, POST `.../{id}/void/` | `entry_type: SALARY (salary_month YYYY-MM, once per month) | EXPENSE (expense_category) | PAYMENT` |
| GET / POST | `/finance/lending/`, GET / PATCH `/finance/lending/{id}/` | |
| POST | `/finance/lending/{id}/repay/`, `/finance/lending/{id}/write-off/` | |
| GET | `/finance/profit-loss/` | `?period=month|quarter|year|all` or `date_from`/`date_to` |

## Reports — `/reports/`

| Method | Path | Notes |
|---|---|---|
| GET | `/reports/master/` | Receivables and payables per contact |
| GET | `/reports/sales/` | Best sellers, categories, monthly trend, seasonality, slow movers, top buyers |
| GET | `/reports/product-profitability/` | Revenue vs standard cost per product |
| GET | `/reports/export/{products|orders|contacts|expenses|production}/?format=csv|xlsx` | Downloads |
| GET | `/reports/export/statement/{contact_id}/?format=csv|xlsx` | |
| GET | `/reports/pdf/invoice/{order_id}/`, `/reports/pdf/inventory/`, `/reports/pdf/profit-loss/`, `/reports/pdf/statement/{contact_id}/` | PDF documents |

## Predictions — `/predictions/`

| Method | Path | Notes |
|---|---|---|
| GET | `/predictions/forecast/?months=6` | Per product: history, 30-day forecast, trend, method, confidence, restock |
| GET | `/predictions/trust/` | Buyer trust score and risk level |
| GET / POST | `/predictions/market/`, GET / PATCH / DELETE `/predictions/market/{id}/` | Owner-entered market notes |
