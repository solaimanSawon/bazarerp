# BazarERP — SME Trading & Distribution ERP

A complete, multi-branch ERP demo for Bangladeshi trading businesses: inventory, purchase, sales, accounts, HR and approval workflows in one calm, professional workspace.

> **Live Demo:** <!-- LIVE-URL: fill after Vercel deploy --> _coming soon (Vercel)_
>
> All data is fictional. The demo dataset resets on server restart, and there is a **Reset demo data** button in the sidebar.

## Demo logins

| Role | Email | Password | Can do |
| --- | --- | --- | --- |
| Admin | `admin@bazarerp.app` | `Admin@123` | Everything, including audit log and deletes |
| Manager | `manager@bazarerp.app` | `Manager@123` | Approves discounts / transfers / large POs, stock adjustment, deletes |
| Staff | `staff@bazarerp.app` | `Staff@123` | Creates entries (invoice, PO, transfer request); cannot approve or delete |

The login page has one-click buttons to fill each demo account.

## Modules

- **Dashboard** — today's/month sales, customer & supplier due, low-stock alerts, stock value, pending approvals, 7/30-day sales chart, branch comparison, top products, recent invoices
- **Products** — CRUD with category, brand, unit, SKU, barcode, cost/sale price, low-stock threshold; search & pagination
- **Inventory** — stock by branch (Dhaka / Chattogram / Khulna), low-stock filter, stock adjustment (Manager+), inter-branch transfer with approval, stock valuation
- **Purchase** — suppliers, purchase orders, goods receiving (GRN) that updates stock, supplier ledger & due, payments; POs above ৳3,00,000 need approval
- **Sales** — customers, multi-item invoices with discount & VAT, printable invoice, customer ledger & due, receive payment, sales return with restock; discount above 10% needs approval
- **Accounts** — cash/bank/bKash balances, income/expense vouchers, daily cash summary, profit & loss (sales − returns − COGS − expenses), customer due aging
- **HR-lite** — employees, daily attendance marking, monthly salary sheet with absence deduction
- **Approvals** — inbox for discount, stock-transfer and large-PO requests; approve/reject with note
- **Audit Log** — every create/update/approve/payment recorded with user and time (Admin only)
- **Reports** — daily sales, stock valuation, customer due, supplier due, profit & loss; print and CSV export
- **Settings / Setup** — branches, categories, accounts, users & roles, demo reset

## Tech & architecture

- **Backend:** Node.js + Express REST API (`server.js`), role-based permission middleware, scrypt-hashed passwords, HMAC-signed session tokens
- **Frontend:** vanilla JS single-page app (`public/`), Chart.js dashboard charts, dark/light theme, print stylesheet for invoices and reports — no build step
- **Data:** rich in-memory seed dataset (24 products, 3 branches, 45 days of sales history, suppliers, customers, employees) that resets on restart/cold start — ideal for a public demo
- **Deployment:** Vercel-ready — `api/index.js` exports the Express app and `vercel.json` routes all traffic to it; `server.js` only listens when run directly

```
bazarerp/
├── server.js        # Express API, seed data, auth, business logic
├── api/index.js     # Vercel serverless entry (exports the app)
├── vercel.json      # routes everything to the API function
├── public/          # SPA: index.html, app.js, style.css
├── test.js          # 40 API tests (roles, invoice math, approvals, P&L…)
└── package.json
```

## Run locally

```bash
npm install
npm start        # http://localhost:3000
npm test         # run the API test suite
```

## Notes

Built as a portfolio project by [Solaiman Sawon](https://github.com/solaimanSawon), drawing on real ERP domain experience (approval workflows, master/setup data, entry + list screens, role permissions, audit) — original code with fictional data.
