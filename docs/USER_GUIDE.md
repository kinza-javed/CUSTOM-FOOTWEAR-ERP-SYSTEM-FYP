# User guide

This guide is for the business owner (or an administrator) who operates the ERP.

## First-time setup

1. Sign in with the account created for you.
2. **Settings → Company & business rules**: enter the company name and addresses (used on PDFs), the
   **exchange rate (PKR for 1 SAR)**, the default transport cost per dozen and the buyer credit period.
3. **Production → Operations & rates**: set the piece rate per dozen for each operation.
4. **Inventory → New product**: create products with their sizes and colours (variants are generated).
5. **Directory → New contact**: add workers, buyers, salesmen and suppliers.

## Daily work

| Task | Where |
|---|---|
| Record work done | Production → **Log production** (worker, operation, variant, dozens). Upper Making fills the upper pool, Sole Fixing uses it, Finishing & Packing adds finished dozens to Pakistan stock. |
| Pay a worker or give an advance | Production → **Pay worker**, or open the worker and use **Pay** / **Advance** |
| Send goods to KSA | Inventory → Shipments → **Dispatch shipment** |
| Goods arrived in KSA | Inventory → Shipments → **Received** |
| Sell | Sales → **New invoice**. The form shows where each line will come from. Leave **Smart Skip** on to use transit or Pakistan stock when KSA is short. |
| Buyer pays | Open the invoice → **Record payment**, or Sales → **Receive payment** to pay off the oldest invoices first |
| Supplier purchase / payment | Finance → Supplier purchases / payments, or from the supplier's account |
| Salesman salary, expenses, payments | Finance → Salesman ledger, or from the salesman's account |
| Other costs (electricity, rent…) | Finance → Other expenses |

## Mistakes

Nothing is silently deleted. Use **Void** (with a reason) on production entries and payments, or **Cancel** an
invoice. The system reverses stock and balances automatically and keeps the record in the audit log.
A cancelled invoice returns every dozen to the place it was taken from.

## Reading the numbers

- **Balance** on a buyer = what the buyer owes us. On a worker, supplier or salesman = what we owe them.
  A negative worker balance means an advance.
- **Profit & loss** (Finance) = invoice revenue − wages − purchases − salesman costs − transport − other expenses,
  converted to PKR at your exchange rate.
- **Product profitability** (Reports) uses the standard cost per dozen saved on each product.
- **Forecast** (Predictions) fits a trend line to the last months of sales. Confidence shows how reliable it is.

## Reports and downloads

Reports → Downloads: P&L and inventory PDFs; invoices, contacts, production and expenses as Excel/CSV.
Each invoice and each contact statement can also be downloaded as a PDF from its own page.

## Mobile app

Install the Android app built from the `Mobile` folder and sign in with the same account. The mobile app covers the
dashboard, production entries, inventory, invoices with Smart Skip, payments and ledgers. Use the web app for
shipments, settings, users and reports.
