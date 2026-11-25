# Test Report — Custom Footwear ERP System

Run date: 25 November 2026. Generated from the JUnit results of the final run.

## 1. Summary

**312 distinct test cases — 312 passed, 0 failed, 0 skipped.** Repeated on PostgreSQL 16 and through the Docker stack: **593 executions, all passing.** All static checks, security audits and builds passed.

| Suite | Tool | Test cases | Result |
|---|---|---|---|
| Backend API unit & integration | pytest | 112 | All pass |
| API contract (web & mobile endpoints) | pytest | 97 | All pass |
| Web unit | Vitest | 28 | All pass |
| Web end-to-end | Playwright (Chromium) | 29 | All pass |
| Mobile unit | Jest (jest-expo) | 39 | All pass |
| Mobile end-to-end | Playwright (Pixel 7) | 7 | All pass |
| **Total** |  | **312** | **All pass** |

### Runs per environment

| Suite | SQLite / local servers | PostgreSQL 16 / local servers | Docker stack (nginx + gunicorn + PostgreSQL) |
|---|---|---|---|
| API (pytest) | 209/209 pass | 209/209 pass | — (API served by the same code) |
| Web unit (Vitest) | 28/28 pass | — (no database) | — |
| Mobile unit (Jest) | 39/39 pass | — (no database) | — |
| Web end-to-end | 29/29 pass | 29/29 pass | 29/29 pass |
| Mobile end-to-end | 7/7 pass | 7/7 pass | 7/7 pass |
| **Executions** | 312 | 245 | 36 |

## 2. Test environment

| Item | Version / setting |
|---|---|
| Operating system | Linux 6.18 (x86-64) |
| Python / Django / DRF | Python 3.13, Django 5.2.19 LTS, DRF 3.18.3 |
| Node.js | 22.23 |
| Web | Next.js 16.4.6, React 19.2.4 |
| Mobile | Expo SDK 58, React Native 0.88.1 |
| Browser | Chromium (Chrome for Testing 153) via Playwright 1.63 |
| Databases | SQLite in-memory and PostgreSQL 16.15 (API tests); PostgreSQL 16 with demo data (end-to-end) |
| Containers | Docker Engine 29.10, Compose 5.7.1; project Dockerfiles and docker-compose.yml unchanged |
| Test data | `manage.py seed_demo` on an empty database plus a fresh ADMIN account (createsuperuser) |

## 3. Static analysis, security audits and builds

| Check | Tool / command | Result |
|---|---|---|
| Backend lint | Ruff (`ruff check .`) | No issues |
| Django system check | `manage.py check` | No issues |
| Migrations in sync | `makemigrations --check --dry-run` | No changes |
| Production settings | `manage.py check --deploy` with production environment | No issues |
| Python dependency audit | pip-audit on requirements.txt | No known vulnerabilities |
| Web lint / types | ESLint (Next.js + React Compiler rules), `tsc --noEmit` | No issues |
| Web dependency audit | `npm audit` | 0 vulnerabilities |
| Web production build | `next build` | Success, 17 routes |
| Mobile lint / types | ESLint (expo), `tsc --noEmit` | No issues |
| Mobile dependency audit | `npm audit --audit-level=high` | 0 high/critical; 2 moderate advisories in test/build tooling only (see SECURITY.md) |
| Android bundle | `expo export --platform android` | Success (Hermes bytecode bundle) |
| Mobile web export | `expo export --platform web` | Success |
| API tests on PostgreSQL | `TEST_DATABASE_URL=postgres://… pytest` | 209 passed |
| Docker images | `docker compose build` (backend, frontend) | Built |
| Docker stack | `docker compose up --wait` (db, backend, frontend, nginx) | All services healthy |
| Production deployment check | `check --deploy --fail-level WARNING` inside the container with `DJANGO_HTTPS=True` | No issues |
| Android manifest | `expo prebuild` for production and preview profiles | Only INTERNET permission; backup off; cleartext blocked in production |
| Secret scan | Search for passwords, keys, tokens and private keys in the repository | None found (test fixtures only) |

## 4. Backend API tests

### Authentication, authorisation & security — `tests/test_auth_security.py` (37)

| ID | Test case | Result |
|---|---|---|
| TC-SEC-01 | Login returns tokens and profile | Pass |
| TC-SEC-02 | Login wrong password is generic | Pass |
| TC-SEC-03 | Inactive user cannot login | Pass |
| TC-SEC-04 | Anonymous is rejected [/api/v1/core/dashboard/stats/] | Pass |
| TC-SEC-05 | Anonymous is rejected [/api/v1/core/company/] | Pass |
| TC-SEC-06 | Anonymous is rejected [/api/v1/inventory/products/] | Pass |
| TC-SEC-07 | Anonymous is rejected [/api/v1/orders/] | Pass |
| TC-SEC-08 | Anonymous is rejected [/api/v1/finance/profit-loss/] | Pass |
| TC-SEC-09 | Anonymous is rejected [/api/v1/records/contacts/] | Pass |
| TC-SEC-10 | Anonymous is rejected [/api/v1/production/logs/] | Pass |
| TC-SEC-11 | Anonymous is rejected [/api/v1/reports/master/] | Pass |
| TC-SEC-12 | Anonymous is rejected [/api/v1/predictions/forecast/] | Pass |
| TC-SEC-13 | Anonymous is rejected [/api/v1/auth/users/] | Pass |
| TC-SEC-14 | Non management roles cannot read business data [/api/v1/core/dashboard/stats/] | Pass |
| TC-SEC-15 | Non management roles cannot read business data [/api/v1/core/company/] | Pass |
| TC-SEC-16 | Non management roles cannot read business data [/api/v1/inventory/products/] | Pass |
| TC-SEC-17 | Non management roles cannot read business data [/api/v1/orders/] | Pass |
| TC-SEC-18 | Non management roles cannot read business data [/api/v1/finance/profit-loss/] | Pass |
| TC-SEC-19 | Non management roles cannot read business data [/api/v1/records/contacts/] | Pass |
| TC-SEC-20 | Non management roles cannot read business data [/api/v1/production/logs/] | Pass |
| TC-SEC-21 | Non management roles cannot read business data [/api/v1/reports/master/] | Pass |
| TC-SEC-22 | Non management roles cannot read business data [/api/v1/predictions/forecast/] | Pass |
| TC-SEC-23 | Non management roles cannot read business data [/api/v1/auth/users/] | Pass |
| TC-SEC-24 | Worker can read own profile | Pass |
| TC-SEC-25 | Profile cannot escalate role | Pass |
| TC-SEC-26 | Owner cannot grant admin role | Pass |
| TC-SEC-27 | Owner cannot modify admin account | Pass |
| TC-SEC-28 | User cannot deactivate self | Pass |
| TC-SEC-29 | Delete user deactivates instead | Pass |
| TC-SEC-30 | Create user enforces password policy | Pass |
| TC-SEC-31 | Create user rejects duplicate email case insensitive | Pass |
| TC-SEC-32 | Change password revokes refresh tokens | Pass |
| TC-SEC-33 | Logout blacklists refresh token | Pass |
| TC-SEC-34 | Login is rate limited | Pass |
| TC-SEC-35 | Error format has detail | Pass |
| TC-SEC-36 | Health endpoint is public | Pass |
| TC-SEC-37 | Missing record message does not leak model names | Pass |

### Inventory, products & shipments — `tests/test_inventory.py` (18)

| ID | Test case | Result |
|---|---|---|
| TC-INV-01 | Create product with variants and generated prefix | Pass |
| TC-INV-02 | Profit is null without exchange rate | Pass |
| TC-INV-03 | Variant stock cannot be set directly | Pass |
| TC-INV-04 | Duplicate variant rejected | Pass |
| TC-INV-05 | Stock adjustment logs movement and blocks negative | Pass |
| TC-INV-06 | Stock adjustment validation [payload0] | Pass |
| TC-INV-07 | Stock adjustment validation [payload1] | Pass |
| TC-INV-08 | Stock adjustment validation [payload2] | Pass |
| TC-INV-09 | Stock adjustment validation [payload3] | Pass |
| TC-INV-10 | Stock adjustment validation [payload4] | Pass |
| TC-INV-11 | Shipment dispatch and arrival | Pass |
| TC-INV-12 | Shipment with insufficient stock is atomic | Pass |
| TC-INV-13 | Arrival date cannot precede departure | Pass |
| TC-INV-14 | Archive product is soft | Pass |
| TC-INV-15 | Variant with stock cannot be archived | Pass |
| TC-INV-16 | Inventory stats and low stock | Pass |
| TC-INV-17 | Upload rejects non image extension | Pass |
| TC-INV-18 | Material cost validation | Pass |

### Sales, invoicing & Smart Skip — `tests/test_sales.py` (17)

| ID | Test case | Result |
|---|---|---|
| TC-SAL-01 | Invoice from ksa stock with upfront payment | Pass |
| TC-SAL-02 | Default price is variant list price | Pass |
| TC-SAL-03 | Smart skip uses ksa then transit then pakistan | Pass |
| TC-SAL-04 | Smart skip disabled requires ksa stock | Pass |
| TC-SAL-05 | Insufficient total stock rolls back everything | Pass |
| TC-SAL-06 | Idempotency key prevents duplicates | Pass |
| TC-SAL-07 | Credit limit enforced unless overridden | Pass |
| TC-SAL-08 | Upfront cannot exceed total and discount cannot exceed subtotal | Pass |
| TC-SAL-09 | Record payment and overpayment guard | Pass |
| TC-SAL-10 | Invoice totals cannot be patched | Pass |
| TC-SAL-11 | Buyer lump sum payment is applied fifo | Pass |
| TC-SAL-12 | Cancel restores stock to original locations | Pass |
| TC-SAL-13 | Cancel after shipment arrived restores to ksa | Pass |
| TC-SAL-14 | Cannot cancel with payments until voided | Pass |
| TC-SAL-15 | Status machine and return | Pass |
| TC-SAL-16 | Invoice numbers are sequential | Pass |
| TC-SAL-17 | Archived buyer or variant rejected | Pass |

### Production, ledgers & finance — `tests/test_production_finance.py` (15)

| ID | Test case | Result |
|---|---|---|
| TC-PRF-01 | Upper pool and finished goods automation | Pass |
| TC-PRF-02 | Default rate and date | Pass |
| TC-PRF-03 | Only active workers can be logged | Pass |
| TC-PRF-04 | Void production reverses effects | Pass |
| TC-PRF-05 | Void blocked when uppers already used | Pass |
| TC-PRF-06 | Worker ledger statement running balance | Pass |
| TC-PRF-07 | Supplier purchases payments and material stock | Pass |
| TC-PRF-08 | Purchase from buyer contact is rejected | Pass |
| TC-PRF-09 | Salesman salary is unique per month | Pass |
| TC-PRF-10 | Contact with balance cannot be archived | Pass |
| TC-PRF-11 | Contact type specific fields and immutable type | Pass |
| TC-PRF-12 | Profit and loss combines all cost sources | Pass |
| TC-PRF-13 | Profit and loss without rate does not guess | Pass |
| TC-PRF-14 | Profit loss rejects bad params | Pass |
| TC-PRF-15 | Lending repayment flow | Pass |

### Reports, analytics & predictions — `tests/test_reports_predictions.py` (19)

| ID | Test case | Result |
|---|---|---|
| TC-REP-01 | Linear fit exact line | Pass |
| TC-REP-02 | Last complete months | Pass |
| TC-REP-03 | Demand forecast uses trend | Pass |
| TC-REP-04 | Demand forecast without sales | Pass |
| TC-REP-05 | Trust scores reflect payment behaviour | Pass |
| TC-REP-06 | Sales analytics and slow movers | Pass |
| TC-REP-07 | Master report and product profitability | Pass |
| TC-REP-08 | Export cells are injection safe [=HYPERLINK("http://x")-'=HYPERLINK("http://x")] | Pass |
| TC-REP-09 | Export cells are injection safe [+1+2-'+1+2] | Pass |
| TC-REP-10 | Export cells are injection safe [-cmd-'-cmd] | Pass |
| TC-REP-11 | Export cells are injection safe [@SUM(A1)-'@SUM(A1)] | Pass |
| TC-REP-12 | Export cells are injection safe [Normal-Normal] | Pass |
| TC-REP-13 | Export cells are injection safe [value5-1.5] | Pass |
| TC-REP-14 | Export cells are injection safe [None-] | Pass |
| TC-REP-15 | Csv and xlsx exports | Pass |
| TC-REP-16 | Pdf documents | Pass |
| TC-REP-17 | Market insights are owner entered | Pass |
| TC-REP-18 | Dashboard stats | Pass |
| TC-REP-19 | Company settings update is audited | Pass |

### Demo data loader — `tests/test_seed_demo.py` (6)

| ID | Test case | Result |
|---|---|---|
| TC-SEED-01 | Seed demo runs on any date [today0] | Pass |
| TC-SEED-02 | Seed demo runs on any date [today1] | Pass |
| TC-SEED-03 | Seed demo runs on any date [today2] | Pass |
| TC-SEED-04 | Seed demo runs on any date [today3] | Pass |
| TC-SEED-05 | Seed demo runs on any date [today4] | Pass |
| TC-SEED-06 | Seed demo runs on any date [today5] | Pass |

### Coverage

Total line coverage **87%**.

| App | Statements | Missed | Coverage |
|---|---|---|---|
| accounts | 273 | 19 | 93% |
| core | 398 | 133 | 67% |
| finance | 611 | 62 | 90% |
| inventory | 722 | 77 | 89% |
| orders | 583 | 62 | 89% |
| predictions | 209 | 10 | 95% |
| production | 339 | 42 | 88% |
| records | 247 | 35 | 86% |
| reports | 422 | 51 | 88% |

## 5. API contract tests

| Check | Cases | Result |
|---|---|---|
| Source folders present | 2 | Pass |
| Web endpoints resolve to API routes | 72 | Pass |
| Mobile endpoints resolve to API routes | 23 | Pass |

Web endpoints: /auth/change-password/, /auth/login/, /auth/logout/, /auth/profile/, /auth/refresh/, /auth/users/, /auth/users/{id}/, /core/audit-logs/, /core/company/, /core/dashboard/stats/, /finance/expenses/, /finance/expenses/{id}/, /finance/lending/, /finance/lending/{id}/repay/, /finance/lending/{id}/write-off/, /finance/payments/, /finance/profit-loss/, /finance/salesman-entries/, /finance/salesman-entries/{id}/void/, /finance/supplier-payments/, /finance/supplier-payments/{id}/void/, /finance/supplier-purchases/, /finance/supplier-purchases/{id}/void/, /inventory/categories/, /inventory/materials/, /inventory/materials/{id}/, /inventory/movements/, /inventory/products/, /inventory/products/{id}/, /inventory/shipments/, /inventory/shipments/{id}/arrive/, /inventory/stats/, /inventory/variants/, /inventory/variants/{id}/, /inventory/variants/{id}/adjust-stock/, /orders/, /orders/create/, /orders/payments/{id}/void/, /orders/preview-allocation/, /orders/stats/, /orders/{id}/, /orders/{id}/payments/, /orders/{id}/status/, /predictions/forecast/, /predictions/market/, /predictions/market/{id}/, /predictions/trust/, /production/logs/, /production/logs/{id}/void/, /production/operations/, /production/operations/{id}/, /production/payments/, /production/payments/{id}/void/, /production/upper-pools/, /records/contacts/, /records/contacts/{id}/, /records/contacts/{id}/receive-payment/, /records/contacts/{id}/statement/, /records/stats/, /reports/export/contacts/, /reports/export/expenses/, /reports/export/orders/, /reports/export/production/, /reports/export/products/, /reports/export/statement/{id}/, /reports/master/, /reports/pdf/inventory/, /reports/pdf/invoice/{id}/, /reports/pdf/profit-loss/, /reports/pdf/statement/{id}/, /reports/product-profitability/, /reports/sales/

Mobile endpoints: /auth/login/, /auth/logout/, /auth/profile/, /auth/refresh/, /core/dashboard/stats/, /finance/profit-loss/, /finance/salesman-entries/, /finance/supplier-payments/, /inventory/products/, /inventory/products/{id}/, /inventory/variants/, /orders/, /orders/create/, /orders/preview-allocation/, /orders/{id}/, /orders/{id}/payments/, /production/logs/, /production/operations/, /production/payments/, /records/contacts/, /records/contacts/{id}/, /records/contacts/{id}/receive-payment/, /records/contacts/{id}/statement/

## 6. Web unit tests (Vitest)

| ID | File | Test case | Result |
|---|---|---|---|
| TC-WU-01 | api.test.ts | errorMessage > prefers the API detail message | Pass |
| TC-WU-02 | api.test.ts | errorMessage > explains network failures | Pass |
| TC-WU-03 | api.test.ts | errorMessage > maps 403 and 404 without a detail | Pass |
| TC-WU-04 | api.test.ts | errorMessage > falls back for unknown values | Pass |
| TC-WU-05 | api.test.ts | token storage > stores and clears both tokens under namespaced keys | Pass |
| TC-WU-06 | api.test.ts | request interceptors > sends the access token as a Bearer header | Pass |
| TC-WU-07 | api.test.ts | request interceptors > refreshes once for concurrent 401s and retries with the new token | Pass |
| TC-WU-08 | api.test.ts | request interceptors > does not try to refresh when the login call itself fails | Pass |
| TC-WU-09 | auth-and-export.test.ts | isManagement > allows only owners and admins | Pass |
| TC-WU-10 | auth-and-export.test.ts | auth store > stores tokens and the user after a successful login | Pass |
| TC-WU-11 | auth-and-export.test.ts | auth store > reports the server message on a failed login | Pass |
| TC-WU-12 | auth-and-export.test.ts | auth store > revokes the refresh token and clears the session on logout | Pass |
| TC-WU-13 | auth-and-export.test.ts | auth store > is anonymous without tokens and does not call the API | Pass |
| TC-WU-14 | auth-and-export.test.ts | exportTable > downloads through the authenticated client using the server file name | Pass |
| TC-WU-15 | currency.test.ts | formatMoney > prefixes PKR amounts with Rs and always shows two decimals | Pass |
| TC-WU-16 | currency.test.ts | formatMoney > uses the currency code for SAR | Pass |
| TC-WU-17 | currency.test.ts | formatMoney > puts the minus sign before the currency for negatives | Pass |
| TC-WU-18 | currency.test.ts | formatMoney > renders a dash for missing values instead of 0 | Pass |
| TC-WU-19 | currency.test.ts | formatMoney > rounds to two decimals | Pass |
| TC-WU-20 | currency.test.ts | number helpers > formats plain numbers with grouping and up to two decimals | Pass |
| TC-WU-21 | currency.test.ts | number helpers > formats dozens with the dz unit | Pass |
| TC-WU-22 | currency.test.ts | number helpers > compacts thousands and millions | Pass |
| TC-WU-23 | currency.test.ts | dates > formats ISO dates as day month year and keeps unparseable input | Pass |
| TC-WU-24 | currency.test.ts | dates > returns today and the current month in local time | Pass |
| TC-WU-25 | currency.test.ts | dates > describes elapsed time | Pass |
| TC-WU-26 | status.test.ts | invoice status transitions > mirror the backend VALID_TRANSITIONS exactly | Pass |
| TC-WU-27 | status.test.ts | invoice status transitions > never allow leaving a terminal state | Pass |
| TC-WU-28 | status.test.ts | invoice status transitions > define a badge tone for every order and payment status | Pass |

## 7. Web end-to-end tests (Playwright)

| ID | Spec | Scenario | Result |
|---|---|---|---|
| TC-WE-01 | auth.setup.ts | sign in as the owner and save the session | Pass |
| TC-WE-02 | auth.spec.ts | authentication — sign-in page shows no default or demo credentials | Pass |
| TC-WE-03 | auth.spec.ts | authentication — wrong password is rejected with a message and no session | Pass |
| TC-WE-04 | auth.spec.ts | authentication — protected pages send anonymous visitors to sign-in | Pass |
| TC-WE-05 | auth.spec.ts | authentication — owner signs in, sees the dashboard and signs out | Pass |
| TC-WE-06 | auth.spec.ts | security headers are sent on every page | Pass |
| TC-WE-07 | auth.spec.ts | the API refuses requests without a token | Pass |
| TC-WE-08 | inventory.spec.ts | stock adjustment on a product page updates Pakistan stock and the movement log | Pass |
| TC-WE-09 | inventory.spec.ts | a correction without a written reason cannot be saved | Pass |
| TC-WE-10 | navigation.spec.ts | every page loads without errors — /dashboard and all of its tabs | Pass |
| TC-WE-11 | navigation.spec.ts | every page loads without errors — /dashboard/production and all of its tabs | Pass |
| TC-WE-12 | navigation.spec.ts | every page loads without errors — /dashboard/inventory and all of its tabs | Pass |
| TC-WE-13 | navigation.spec.ts | every page loads without errors — /dashboard/sales and all of its tabs | Pass |
| TC-WE-14 | navigation.spec.ts | every page loads without errors — /dashboard/finance and all of its tabs | Pass |
| TC-WE-15 | navigation.spec.ts | every page loads without errors — /dashboard/records and all of its tabs | Pass |
| TC-WE-16 | navigation.spec.ts | every page loads without errors — /dashboard/reports and all of its tabs | Pass |
| TC-WE-17 | navigation.spec.ts | every page loads without errors — /dashboard/predictions and all of its tabs | Pass |
| TC-WE-18 | navigation.spec.ts | every page loads without errors — /dashboard/settings and all of its tabs | Pass |
| TC-WE-19 | navigation.spec.ts | the old /orders address redirects to Sales | Pass |
| TC-WE-20 | navigation.spec.ts | detail pages — product, worker, buyer, invoice, supplier and salesman pages open | Pass |
| TC-WE-21 | navigation.spec.ts | detail pages — an unknown record shows a not-found state, not a crash | Pass |
| TC-WE-22 | production.spec.ts | log production for a worker and pay them | Pass |
| TC-WE-23 | reports.spec.ts | CSV export downloads a file through the authenticated client | Pass |
| TC-WE-24 | reports.spec.ts | PDF report downloads | Pass |
| TC-WE-25 | sales.spec.ts | buyer → Smart Skip invoice → full payment → settled ledger | Pass |
| TC-WE-26 | sales.spec.ts | an invoice larger than all stock is refused | Pass |
| TC-WE-27 | settings.spec.ts | company exchange rate is saved and read back from the API | Pass |
| TC-WE-28 | settings.spec.ts | an expense can be added and appears in Finance | Pass |
| TC-WE-29 | users.spec.ts | a non-management account is shown a no-access screen and cannot read business data | Pass |

## 8. Mobile unit tests (Jest)

Line coverage of src/lib: **95.96%**.

| ID | Suite | Test case | Result |
|---|---|---|---|
| TC-MU-01 | sign-in provider | starts anonymous without stored tokens and makes no request | Pass |
| TC-MU-02 | sign-in provider | signs in an owner and keeps the tokens in secure storage | Pass |
| TC-MU-03 | sign-in provider | refuses accounts that are not owner or admin and stores nothing | Pass |
| TC-MU-04 | sign-in provider | restores a saved session on start-up | Pass |
| TC-MU-05 | sign-in provider | discards a saved session that belongs to a non-management role | Pass |
| TC-MU-06 | sign-in provider | revokes the refresh token on sign-out | Pass |
| TC-MU-07 | sign-in provider | money formats PKR with Rs and SAR with its code | Pass |
| TC-MU-08 | sign-in provider | money shows negatives with a leading minus and missing values as a dash | Pass |
| TC-MU-09 | sign-in provider | num and date formats numbers and dates | Pass |
| TC-MU-10 | sign-in provider | num and date returns today as YYYY-MM-DD | Pass |
| TC-MU-11 | sign-in provider | parseAmount accepts "10" | Pass |
| TC-MU-12 | sign-in provider | parseAmount accepts "10.5" | Pass |
| TC-MU-13 | sign-in provider | parseAmount accepts " 1,250.75 " | Pass |
| TC-MU-14 | sign-in provider | parseAmount accepts "0.01" | Pass |
| TC-MU-15 | sign-in provider | parseAmount rejects "" | Pass |
| TC-MU-16 | sign-in provider | parseAmount rejects "-5" | Pass |
| TC-MU-17 | sign-in provider | parseAmount rejects "1.234" | Pass |
| TC-MU-18 | sign-in provider | parseAmount rejects "abc" | Pass |
| TC-MU-19 | sign-in provider | parseAmount rejects "1e3" | Pass |
| TC-MU-20 | sign-in provider | parseAmount rejects "12..5" | Pass |
| TC-MU-21 | sign-in provider | parseAmount rejects "Infinity" | Pass |
| TC-MU-22 | sign-in provider | secure storage writes to the keychain with device-only, unlocked-only access | Pass |
| TC-MU-23 | sign-in provider | server address has a default that ends with /api/v1 and no trailing slash | Pass |
| TC-MU-24 | sign-in provider | server address accepts "https://erp.example.com/api/v1" | Pass |
| TC-MU-25 | sign-in provider | server address accepts "http://192.168.1.20:8000/api/v1/" | Pass |
| TC-MU-26 | sign-in provider | server address rejects "ftp://erp.example.com/api/v1" | Pass |
| TC-MU-27 | sign-in provider | server address rejects "javascript:alert(1)" | Pass |
| TC-MU-28 | sign-in provider | server address rejects "https://erp.example.com/" | Pass |
| TC-MU-29 | sign-in provider | server address rejects "erp.example.com/api/v1" | Pass |
| TC-MU-30 | sign-in provider | server address saves a custom address, and forgets it when reset to the default | Pass |
| TC-MU-31 | sign-in provider | query encodes parameters and drops empty values | Pass |
| TC-MU-32 | sign-in provider | request calls the configured server with the Bearer token | Pass |
| TC-MU-33 | sign-in provider | request sends JSON bodies with the right content type | Pass |
| TC-MU-34 | sign-in provider | request refreshes an expired token once for parallel calls and retries | Pass |
| TC-MU-35 | sign-in provider | request clears the session and notifies the app when refresh fails | Pass |
| TC-MU-36 | sign-in provider | request does not try to refresh after a failed login | Pass |
| TC-MU-37 | sign-in provider | request turns API errors into readable messages | Pass |
| TC-MU-38 | sign-in provider | request reports network failures and time-outs clearly | Pass |
| TC-MU-39 | sign-in provider | request returns nothing for 204/205 responses | Pass |

## 9. Mobile end-to-end tests (Playwright, Pixel 7)

| ID | Spec | Scenario | Result |
|---|---|---|---|
| TC-ME-01 | auth.spec.ts | sign-in screen has empty fields and no demo credentials | Pass |
| TC-ME-02 | auth.spec.ts | a wrong password shows the server message and stays on sign-in | Pass |
| TC-ME-03 | auth.spec.ts | an invalid server address is rejected before any request | Pass |
| TC-ME-04 | auth.spec.ts | the owner signs in and signs out; tokens are not kept in localStorage | Pass |
| TC-ME-05 | flows.spec.ts | log production for a worker from the phone | Pass |
| TC-ME-06 | flows.spec.ts | create a Smart Skip invoice and record a payment from the phone | Pass |
| TC-ME-07 | screens.spec.ts | every tab and the directory, contact, product and finance screens load | Pass |

## 10. Deployment verification (Docker)

| Check | Result |
|---|---|
| Images built from project Dockerfiles | backend 382 MB, frontend 437 MB |
| `docker compose up --wait` | db, backend, frontend healthy; nginx running on port 80 |
| Containers run as non-root | backend uid 1001 (django), frontend uid 1001 (nextjs) |
| Migrations and static files on start | Applied automatically by the entrypoint |
| `check --deploy` (DJANGO_HTTPS=True) inside the container | No issues |
| Routing through nginx | / → web app, /api/ → API, /admin/ → admin, /static/ served by nginx |
| Media hardening | /media/x.php → 403 (only images served) |
| Security headers | Sent once each (X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy) |
| Unauthenticated API call | 401 |
| Data persists across `down` / `up` | 21 invoices before and after restart |
| Web end-to-end through nginx | 29/29 pass |
| Mobile end-to-end against the containerised API | 7/7 pass |

Base images were local stand-ins with the official names (Docker Hub is not reachable from the test environment); the project Dockerfiles and compose file were used unchanged. CI job `docker` repeats this with the official images.

## 11. Android build verification

| Check | Result |
|---|---|
| Unit tests (Jest) | 39/39 pass |
| Android JavaScript bundle (`expo export --platform android`) | Built |
| Production manifest (`expo prebuild`) | Only INTERNET permission; storage/overlay permissions removed; allowBackup=false; usesCleartextTraffic=false |
| Preview (test) manifest | usesCleartextTraffic=true so a phone can reach http://<laptop-IP>:8000 |
| Native build + emulator | CI job `android`: Gradle release APK, Android 14 emulator, Maestro smoke test |

## 12. Requirement coverage

| Requirement | Verified by | Status |
|---|---|---|
| FR-01–FR-03 Production & worker ledger | TC-PRF, TC-WE production, TC-ME production | Pass |
| FR-04, FR-05, FR-11 Inventory & shipments | TC-INV, TC-WE inventory | Pass |
| FR-06–FR-08, FR-17 Sales & Smart Skip | TC-SAL, TC-WE sales, TC-ME invoice | Pass |
| FR-09, FR-12, FR-18 Supplier, salesman, expenses | TC-PRF, TC-WE expenses | Pass |
| FR-10, FR-21 Profit & loss, settings | TC-PRF, TC-REP, TC-WE settings | Pass |
| FR-13, FR-19, FR-20 Reports & predictions | TC-REP, TC-WE reports | Pass |
| FR-14, FR-15, FR-22 Security, roles, audit | TC-SEC, TC-WU, TC-MU, TC-WE auth & users, TC-ME auth | Pass |
| FR-16 Voids | TC-SAL, TC-PRF | Pass |
| FR-23 Android app | TC-MU, TC-ME, API contract | Pass |
| NFR-03 Integrity | Atomic rollback, locking, idempotency tests in TC-INV / TC-SAL | Pass |
| NFR-05 Security | TC-SEC, security-header and no-token E2E tests, audits | Pass |

## 13. Defects found and fixed

| ID | Defect | Severity | Resolution / verification |
|---|---|---|---|
| D-01 | Stock and balance totals summed over Python properties (runtime error) | High | Computed with database aggregation; covered by TC-INV, TC-PRF |
| D-02 | Any signed-in user could change their own role through the profile | Critical | Role read-only; escalation rules; TC-SEC |
| D-03 | Original P&L PDF used a placeholder cost of goods (60% of revenue) | High | Real cost sources; TC-PRF, TC-REP |
| D-04 | Shipments and export views referenced fields that did not exist | High | Rewritten; TC-INV, TC-REP |
| D-05 | Credit-limit check counted the invoice being created twice | Medium | Excluded current order; TC-SAL |
| D-06 | Missing record returned Django's text naming the internal model | Low | Neutral message; TC-SEC, TC-WE not-found |
| D-07 | Web status list lacked Draft/Pending transitions defined in the API | Low | Aligned; TC-WU status mirror |
| D-08 | Error box showed raw "status code 404" instead of a readable message | Low | Uses API message; TC-WE not-found |
| D-09 | Outdated Next.js, axios and test tooling with published advisories | High | Upgraded; npm audit 0 |
| D-10 | Django 5.1 (end of support), DRF and Pillow with published CVEs | High | Django 5.2 LTS, DRF 3.18.3, Pillow 13; pip-audit clean |
| D-11 | `npm start` served pages without CSS/JS (standalone assets not copied) | Medium | Post-build copy script; E2E runs against the production build |
| D-12 | Mobile inputs and pickers had no accessibility labels | Medium | Labels added; used by TC-ME |
| D-13 | Expo web preview origin not allowed by development CORS defaults | Low | Development defaults extended; production unchanged |
| D-14 | Security headers sent twice behind nginx (nginx and Django/Next.js) | Low | nginx is the single source; verified on the Docker stack |
| D-15 | Release APK would block http:// so the test app could not reach a local server | High | Build profiles: preview allows http, production blocks it; verified in the generated manifest |
| D-16 | Android build requested storage and overlay permissions and allowed backups | Medium | Permissions removed, backup disabled; verified in the generated manifest |
| D-17 | No container health checks; nginx could start before the API was ready | Medium | Health checks and ordered start-up; `up --wait` reports all healthy |

## 14. Not covered automatically

- The native Android build and emulator test run in CI (job `android`), not in this environment. Before release, install the APK artifact on a physical phone and repeat the mobile scenarios.
- HTTPS with a real certificate was not tested end to end; the deployment check passes with `DJANGO_HTTPS=True`.
- No load testing; the expected workload is one business.

## 15. How to reproduce

```bash
# API
cd Website/backend && pip install -r requirements-dev.txt
ruff check . && pip-audit -r requirements.txt && pytest --cov=apps

# Demo database and API for end-to-end tests
export DATABASE_URL=sqlite:///e2e.sqlite3 THROTTLE_LOGIN=120/minute
python manage.py migrate
DJANGO_SUPERUSER_EMAIL=e2e@example.com DJANGO_SUPERUSER_PASSWORD='<choose one>' \
  DJANGO_SUPERUSER_FIRST_NAME=E2E python manage.py createsuperuser --noinput
python manage.py seed_demo && python manage.py runserver

# Web
cd Website/frontend && npm ci && npm run lint && npm run typecheck && npm test
npm run build && npm start            # in a second terminal
npx playwright install chromium
E2E_EMAIL=e2e@example.com E2E_PASSWORD='<same>' npm run test:e2e

# Mobile
cd Mobile && npm ci && npm run lint && npm run typecheck && npm test
EXPO_PUBLIC_API_URL=http://localhost:8000/api/v1 npm run build:web
E2E_EMAIL=e2e@example.com E2E_PASSWORD='<same>' npm run test:e2e
```
