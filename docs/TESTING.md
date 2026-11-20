# Testing

Every suite below runs automatically on each push (`.github/workflows/ci.yml`). The latest results, with every
test case listed, are in [TEST_REPORT.md](TEST_REPORT.md) and [Test_Report.docx](Test_Report.docx).

## 1. Suites

| Suite | Location | Tool | Command |
|---|---|---|---|
| API unit & integration | `Website/backend/tests/` | pytest + pytest-django | `pytest --cov=apps` |
| API contract | `Website/backend/tests/test_api_contract.py` | pytest | included in `pytest` |
| Web unit | `Website/frontend/tests/unit/` | Vitest + jsdom | `npm test` |
| Web end-to-end | `Website/frontend/e2e/` | Playwright (Chromium) | `npm run test:e2e` |
| Mobile unit | `Mobile/__tests__/` | Jest (jest-expo) + React Native Testing Library | `npm test` |
| Mobile end-to-end | `Mobile/e2e/` | Playwright, Pixel 7 viewport, web export | `npm run test:e2e` |

The API suite runs on in-memory SQLite by default and on PostgreSQL with
`TEST_DATABASE_URL=postgres://user:pass@localhost:5432/erp_test pytest` (CI runs both).

Static checks: `ruff check .`, `python manage.py check`, `python manage.py makemigrations --check --dry-run`,
`python manage.py check --deploy` (with production variables), `npm run lint`, `npm run typecheck`.
Dependency audits: `pip-audit -r requirements.txt`, `npm audit`.

## 2. Running the end-to-end suites

The end-to-end tests use a separate, disposable database with demo data. Never point them at real data.

```bash
# Terminal 1 — API
cd Website/backend
export DATABASE_URL=sqlite:///e2e.sqlite3
export THROTTLE_LOGIN=120/minute     # the suites sign in often; production keeps 10/minute
python manage.py migrate
DJANGO_SUPERUSER_EMAIL=e2e@example.com DJANGO_SUPERUSER_PASSWORD='<choose a password>' \
  DJANGO_SUPERUSER_FIRST_NAME=E2E python manage.py createsuperuser --noinput
python manage.py seed_demo
python manage.py runserver

# Terminal 2 — web app
cd Website/frontend
npm ci && npm run build && npm start

# Terminal 3 — tests
export E2E_EMAIL=e2e@example.com E2E_PASSWORD='<same password>'
cd Website/frontend && npx playwright install chromium && npm run test:e2e
cd ../../Mobile && EXPO_PUBLIC_API_URL=http://localhost:8000/api/v1 npm run build:web && npm run test:e2e
```

Optional variables: `E2E_BASE_URL` (web app or mobile web export address) and `E2E_API_URL`
(default `http://localhost:8000/api/v1`). HTML reports are written to `playwright-report/`.

### Against the Docker stack (gunicorn + nginx + PostgreSQL)

```bash
cd Website
cp .env.example .env            # fill in a random secret key and database password
docker compose -f docker-compose.yml -f docker-compose.e2e.yml up -d --build --wait
docker compose exec -e DJANGO_SUPERUSER_EMAIL=e2e@example.com -e DJANGO_SUPERUSER_PASSWORD='<password>' \
  -e DJANGO_SUPERUSER_FIRST_NAME=E2E backend python manage.py createsuperuser --noinput
docker compose exec backend python manage.py seed_demo --allow-production
cd frontend && E2E_BASE_URL=http://localhost E2E_API_URL=http://localhost/api/v1 \
  E2E_EMAIL=e2e@example.com E2E_PASSWORD='<password>' npm run test:e2e
```

Use a throw-away stack only (`docker compose down -v` removes it with its data).

### Android app on an emulator

CI job `android` builds the release APK, installs it on an Android 14 emulator and runs
`Mobile/.maestro/sign-in-and-browse.yaml` with Maestro. The APK is uploaded as a build artifact.

## 3. What each suite proves

- **API tests** — business rules (Smart Skip, upper pool, ledgers, profit & loss, voids, cancellations), integrity
  (atomic rollback, idempotency, no negative stock, no overpayment) and security (roles, escalation, token
  revocation, rate limit, password policy, CSV injection, upload validation, error format).
- **Contract test** — every API path written in the web and mobile code exists on the server.
- **Unit tests** — client logic: formatting, token handling and refresh, error messages, sign-in rules,
  server-address validation, secure storage options, status transitions mirrored from the API.
- **End-to-end tests** — real users' flows in a browser and at phone size: sign-in/out, every page and tab,
  buyer → Smart Skip invoice → payment → settled ledger, production and worker payment, stock adjustment,
  expenses, settings, exports, a non-management account being refused, security headers.

## 4. Not covered automatically

- A physical Android phone: install the APK from the CI artifact (or a `preview` EAS build) and repeat the mobile flows.
- HTTPS end to end with a real certificate (the deployment check with `DJANGO_HTTPS=True` passes).
- Load testing (the expected workload is one business).

## 5. Acceptance checklist with the partner business

- [ ] Enter one real week of production and compare worker balances with the paper register
- [ ] Dispatch a real shipment and mark it received; compare KSA stock with a physical count
- [ ] Create real invoices, including one that needs Smart Skip; compare with the buyer's copy
- [ ] Compare the month's profit & loss with the owner's own calculation
