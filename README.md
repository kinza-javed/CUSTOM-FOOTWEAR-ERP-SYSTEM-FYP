# Custom Footwear ERP System

**Digitizing wholesale footwear management — from the factory floor in Pakistan to wholesale buyers in Saudi Arabia.**

Final Year Project · BS Computer Science · Air University, Islamabad
Team: Muhammad Zain, Kinza Javaid · Supervisor: Ms. Fatima Yousaf · Co-supervisor: Dr. Muhammad Mateen

[![CI](../../actions/workflows/ci.yml/badge.svg)](../../actions/workflows/ci.yml)

---

## What it does

A partner footwear business makes shoes in Pakistan, ships them to Saudi Arabia and sells them wholesale. Records used to
live in notebooks and WhatsApp messages. This ERP replaces them with one system:

| Module | Highlights |
|---|---|
| **Production & payroll** | Piece-rate entries in dozens; worker earnings, advances and payments; running ledger per worker |
| **Upper pool** | Upper Making adds uppers, Sole Fixing uses them (cannot go negative); Finishing adds finished stock |
| **Inventory & logistics** | Stock per variant at **Pakistan Ready → In Transit → KSA Ready**; shipments lock a transport rate per dozen |
| **Sales & invoicing** | SAR invoices, upfront payment, credit limits, due dates; **Smart Skip** fulfils from transit/Pakistan when KSA is short |
| **Ledgers** | Buyers, workers, suppliers and salesmen — balances are always calculated from transactions |
| **Finance** | Profit & loss combining wages, material purchases, salesman costs, shipment transport and other expenses |
| **Reports** | Best sellers, seasonality, slow movers, receivables/payables, product profitability; CSV, Excel and PDF |
| **Predictions** | Least-squares demand forecast with confidence, restock suggestions, buyer trust scores |
| **Mobile app** | Android/iOS app for the owner: dashboard, log production, invoices with Smart Skip, payments, ledgers |

## Repository layout

```
├── Website/
│   ├── backend/            Django REST API (Python)            → Website/backend/README.md
│   ├── frontend/           Next.js web app (TypeScript)        → Website/frontend/README.md
│   ├── nginx/              Reverse-proxy configuration
│   ├── docker-compose.yml  PostgreSQL + API + web + nginx
│   └── .env.example        Production environment template
├── Mobile/                 Expo / React Native app             → Mobile/README.md
├── docs/                   SRS, scope, final report, architecture, API, deployment, testing, user guide
├── windows-setup/          Double-click setup and start scripts for Windows
└── .github/workflows/      Continuous integration (tests on SQLite + PostgreSQL, Docker stack, Android APK + emulator)
```

## Technology

| Layer | Technology |
|---|---|
| Web | Next.js 16, React 19, TypeScript, Tailwind CSS 4, SWR, Zustand, Recharts, Framer Motion |
| Mobile | Expo SDK 58, React Native 0.88, Expo Router, expo-secure-store |
| API | Python 3.12, Django 5.2 LTS, Django REST Framework, SimpleJWT, django-filter |
| Data | PostgreSQL 16 (production), SQLite (development) |
| Documents | ReportLab (PDF), openpyxl (Excel) |
| Delivery | Docker, docker compose, nginx, Gunicorn, GitHub Actions |
| Quality | pytest, Vitest, Jest, Playwright, Ruff, ESLint, TypeScript strict, pip-audit / npm audit |

## Quick start on Windows (double-click)

Install Python 3.12, Node.js 22+ and Git, clone the repository, then double-click
`windows-setup\setup.cmd` once and `windows-setup\start-erp.cmd` to run. Details: [windows-setup/README.md](windows-setup/README.md).

## Quick start (development)

```bash
# 1. API
cd Website/backend
python -m venv .venv && .venv\Scripts\activate        # macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
python manage.py migrate
python manage.py createsuperuser
python manage.py seed_demo          # optional demo data
python manage.py runserver

# 2. Web app (new terminal)
cd Website/frontend
npm install
cp .env.example .env.local
npm run dev                         # http://localhost:3000

# 3. Mobile app (optional, new terminal)
cd Mobile
npm install
cp .env.example .env
npx expo start
```

Sign in with the account you created with `createsuperuser`. There are **no built-in passwords**.
Then open **Settings** and enter the SAR → PKR exchange rate so profit figures can be calculated.

## Production

```bash
cd Website
cp .env.example .env              # fill in every value
docker compose up -d --build
docker compose exec backend python manage.py createsuperuser
```

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for HTTPS, backups and updates.

## Security summary

- Only OWNER/ADMIN accounts can read or change business data; other roles are rejected server-side.
- JWT with short-lived access tokens, rotating refresh tokens, blacklisting on logout and password change.
- Login rate-limited; strong password policy; users cannot change their own role; no hard deletes of business records.
- Every create/update/delete is written to an append-only audit log.
- Secrets only from environment variables; production refuses to start without them.
- CSV/Excel exports are protected against formula injection; uploads limited to JPG/PNG/WebP up to 5 MB.

Details: [docs/SECURITY.md](docs/SECURITY.md).

## Testing

312 automated test cases, all passing (final run 25 Nov 2026). The API and end-to-end suites were repeated on
PostgreSQL 16 and through the production Docker stack (nginx + gunicorn + PostgreSQL): 593 executions, 0 failures.

| Suite | Tool | Tests |
|---|---|---|
| API unit & integration | pytest | 112 |
| API contract (every web/mobile endpoint exists) | pytest | 97 |
| Web unit | Vitest | 28 |
| Web end-to-end | Playwright | 29 |
| Mobile unit | Jest (jest-expo) | 39 |
| Mobile end-to-end | Playwright (Pixel 7) | 7 |

```bash
cd Website/backend  && pytest --cov=apps && pip-audit -r requirements.txt
cd Website/frontend && npm run lint && npm run typecheck && npm test && npm run build
cd Mobile           && npm run lint && npm run typecheck && npm test
```

End-to-end suites need the API running with demo data — see [docs/TESTING.md](docs/TESTING.md).
Results: [docs/TEST_REPORT.md](docs/TEST_REPORT.md) and [docs/Test_Report.docx](docs/Test_Report.docx).

## Documentation

| Document | Contents |
|---|---|
| [docs/Final_Report.docx](docs/Final_Report.docx) | Complete project report |
| [docs/Custom_Footwear_ERP_SRS.docx](docs/Custom_Footwear_ERP_SRS.docx) | Software Requirements Specification |
| [docs/Custom_Footwear_ERP_Scope_Document.docx](docs/Custom_Footwear_ERP_Scope_Document.docx) | Project scope |
| [docs/Test_Report.docx](docs/Test_Report.docx) | Every test case and its result ([Markdown version](docs/TEST_REPORT.md)) |
| [docs/TESTING.md](docs/TESTING.md) | How to run each test suite |
| [docs/SECURITY.md](docs/SECURITY.md) | Security controls |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Server installation, HTTPS, backups |
| [docs/Title_Defense_Proposal.docx](docs/Title_Defense_Proposal.docx) | Original FYP-I proposal |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Architecture, data model and business rules |
| [docs/API_REFERENCE.md](docs/API_REFERENCE.md) | REST endpoints |
| [docs/USER_GUIDE.md](docs/USER_GUIDE.md) | How to use each module |

## License

All rights reserved by the project authors. Contact the team before reusing this code.
