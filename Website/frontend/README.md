# Footwear ERP — Web app (Next.js)

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · SWR · Zustand · Recharts · Framer Motion

## Run locally

```bash
cd Website/frontend
npm install
cp .env.example .env.local      # NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
npm run dev                     # http://localhost:3000
```

The backend must be running (see `../backend/README.md`). Only OWNER and ADMIN accounts can open the dashboard.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run lint` | ESLint (Next.js + React Compiler rules) |
| `npm run typecheck` | TypeScript, strict mode |
| `npm run build` | Production build (standalone output used by Docker) |
| `npm start` | Run the standalone production build |
| `npm test` | Vitest unit tests (`tests/unit/`) |
| `npm run test:e2e` | Playwright end-to-end tests (`e2e/`); needs the API with demo data and `E2E_EMAIL` / `E2E_PASSWORD` — see `docs/TESTING.md` |

## Structure

```
src/
  app/                    routes (login page, dashboard and its modules)
    dashboard/inventory/product/[id]   product detail
    dashboard/sales/invoice/[id]       invoice detail
    dashboard/sales/buyer/[id]         buyer account
    dashboard/production/worker/[id]   worker account
    dashboard/records/[id]             any contact's account
  components/             UI kit (ui.tsx), shared forms, contact detail, pickers
  lib/                    API client, typed endpoints, SWR hooks, formatting, downloads
```

No business data is kept in the browser: invoices, stock, rates and balances always come from the API.
