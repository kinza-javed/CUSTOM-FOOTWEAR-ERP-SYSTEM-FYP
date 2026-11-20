# Footwear ERP — Backend API (Django REST Framework)

Python 3.12+ · Django 5.2 LTS · Django REST Framework · SimpleJWT · PostgreSQL (SQLite for development) · ReportLab · openpyxl

## Quick start (development)

```bash
cd Website/backend
python -m venv .venv
# Windows: .venv\Scripts\activate     macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
python manage.py migrate
python manage.py createsuperuser          # your first ADMIN account (choose a strong password)
python manage.py seed_demo                # optional: realistic demo data (development only)
python manage.py runserver                # http://127.0.0.1:8000
```

* A random development secret key is created in `.dev_secret_key` on first run (git-ignored).
* Copy `.env.example` to `.env` to use PostgreSQL or to allow your phone's LAN IP.
* Health check: `GET /api/health/`. Admin site: `/admin/` (read-only for financial data).

## Apps

| App | Responsibility |
|---|---|
| `accounts` | E-mail login, JWT (rotation + blacklist on logout/password change), users and roles |
| `core` | Base model (UUID, timestamps, version, soft delete), company settings, audit log, dashboard, permissions |
| `inventory` | Products, variants, three-location stock, movements, shipments, raw materials |
| `orders` | Sales invoices with Smart Skip fulfilment, payments, cancellation/return |
| `production` | Operations, piece-rate logs, worker payments, upper pool |
| `records` | Business directory with balances computed from the ledgers |
| `finance` | Expenses, supplier purchases/payments, salesman ledger, loans, profit & loss |
| `reports` | Sales analytics, receivables/payables, product profitability, CSV/Excel/PDF |
| `predictions` | Least-squares demand forecast, buyer trust scores, owner-entered market notes |

Business rules live in `services.py` modules and always run inside database transactions with row locks
(`select_for_update`). Balances are never stored; they are calculated from the transaction tables.

## Quality checks

```bash
ruff check .
python manage.py check
python manage.py makemigrations --check --dry-run
pytest --cov=apps
```

## Production

Use `config.settings.production` (the default for `wsgi.py`). Required environment variables:
`DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, `DATABASE_URL`, `CORS_ALLOWED_ORIGINS`. See `docs/DEPLOYMENT.md`.
