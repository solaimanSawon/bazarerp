"use strict";
/* BazarERP API tests - boots the app on a test port and exercises core flows. */
const app = require("./server");
let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log("  PASS " + name); }
  else { failed++; console.log("  FAIL " + name + " " + extra); }
}
async function main() {
  const server = app.listen(0);
  const base = "http://127.0.0.1:" + server.address().port;
  const call = async (path, { method = "GET", token, body } = {}) => {
    const res = await fetch(base + path, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
  try {
    console.log("BazarERP tests");
    let r = await call("/health"); check("health ok", r.status === 200 && r.data.ok);
    r = await call("/api/login", { method: "POST", body: { email: "admin@bazarerp.app", password: "wrong" } });
    check("wrong password rejected", r.status === 401);
    const login = async (email, password) => (await call("/api/login", { method: "POST", body: { email, password } })).data.token;
    const admin = await login("admin@bazarerp.app", "Admin@123");
    const manager = await login("manager@bazarerp.app", "Manager@123");
    const staff = await login("staff@bazarerp.app", "Staff@123");
    check("all three demo logins work", !!(admin && manager && staff));
    r = await call("/api/dashboard"); check("unauthenticated blocked", r.status === 401);
    r = await call("/api/dashboard", { token: staff });
    check("dashboard KPI present", r.status === 200 && r.data.kpi.monthSales > 0 && r.data.series.length === 30);

    /* permissions */
    r = await call("/api/products/1", { method: "DELETE", token: staff });
    check("staff cannot delete product", r.status === 403);
    r = await call("/api/audit", { token: staff });
    check("staff cannot view audit log", r.status === 403);
    r = await call("/api/audit", { token: admin });
    check("admin can view audit log", r.status === 200 && r.data.total > 0);
    r = await call("/api/stock/adjust", { method: "POST", token: staff, body: { productId: 1, branchId: 1, qty: 1 } });
    check("staff cannot adjust stock", r.status === 403);

    /* product + stock + invoice math */
    r = await call("/api/products", { method: "POST", token: admin, body: { name: "Test Widget", category: "General Trading", brand: "Test", unit: "pcs", sku: "SKU-TEST", barcode: "880999999999", costPrice: 600, salePrice: 1000, lowStockAt: 2 } });
    const pid = r.data.id; check("product created", r.status === 201 && pid > 0);
    await call("/api/stock/adjust", { method: "POST", token: manager, body: { productId: pid, branchId: 1, qty: 20, reason: "test seed" } });
    const plBefore = (await call("/api/pl", { token: admin })).data;
    const custBefore = (await call("/api/customers?limit=50", { token: admin })).data.data.find(c => c.id === 1);
    r = await call("/api/invoices", { method: "POST", token: staff, body: { customerId: 1, branchId: 1, discountPct: 0, vatRate: 5, paid: 500, items: [{ productId: pid, qty: 2, price: 1000 }] } });
    const inv = r.data;
    check("invoice total = 2000 + 5% VAT = 2100", inv.total === 2100, JSON.stringify(inv));
    check("invoice due = 1600 after 500 paid", inv.due === 1600);
    let stock = (await call("/api/stock?q=SKU-TEST", { token: admin })).data.data[0];
    check("stock deducted 20 -> 18", stock.branchStock[1] === 18, JSON.stringify(stock.branchStock));
    let cust = (await call("/api/customers?limit=50", { token: admin })).data.data.find(c => c.id === 1);
    check("customer due increased by 1600", Math.round(cust.due - custBefore.due) === 1600);
    r = await call("/api/invoices/" + inv.id + "/pay", { method: "POST", token: staff, body: { amount: 1600, accountId: 1 } });
    check("payment clears invoice due", r.data.due === 0);
    cust = (await call("/api/customers?limit=50", { token: admin })).data.data.find(c => c.id === 1);
    check("customer due back to original", Math.round(cust.due - custBefore.due) === 0);
    r = await call("/api/invoices/" + inv.id + "/pay", { method: "POST", token: staff, body: { amount: 10 } });
    check("overpayment rejected", r.status === 400);

    /* P&L math: sales +2000 (excl VAT), COGS +1200, gross +800 */
    await call("/api/vouchers", { method: "POST", token: admin, body: { type: "Expense", head: "Test Expense", accountId: 1, amount: 300 } });
    const plAfter = (await call("/api/pl", { token: admin })).data;
    check("P&L sales delta = 2000", Math.round(plAfter.sales - plBefore.sales) === 2000);
    check("P&L COGS delta = 1200", Math.round(plAfter.cogs - plBefore.cogs) === 1200);
    check("P&L net delta = 800 - 300 = 500", Math.round(plAfter.netProfit - plBefore.netProfit) === 500);

    /* discount approval flow */
    r = await call("/api/invoices", { method: "POST", token: staff, body: { customerId: 2, branchId: 1, discountPct: 20, vatRate: 5, paid: 0, items: [{ productId: pid, qty: 1, price: 1000 }] } });
    const pendInv = r.data;
    check("20% discount invoice pending approval", pendInv.status === "Pending Approval");
    stock = (await call("/api/stock?q=SKU-TEST", { token: admin })).data.data[0];
    check("stock not deducted while pending", stock.branchStock[1] === 18);
    let approvals = (await call("/api/approvals?status=Pending", { token: manager })).data.data;
    const discAppr = approvals.find(a => a.type === "Discount" && a.refId === pendInv.id);
    check("discount approval in inbox", !!discAppr);
    r = await call("/api/approvals/" + discAppr.id + "/approve", { method: "POST", token: staff, body: {} });
    check("staff cannot approve", r.status === 403);
    r = await call("/api/approvals/" + discAppr.id + "/approve", { method: "POST", token: manager, body: { note: "ok" } });
    check("manager approves discount", r.data.status === "Approved");
    stock = (await call("/api/stock?q=SKU-TEST", { token: admin })).data.data[0];
    check("stock deducted after approval 18 -> 17", stock.branchStock[1] === 17);

    /* transfer approval flow */
    r = await call("/api/transfers", { method: "POST", token: staff, body: { productId: pid, fromBranchId: 1, toBranchId: 2, qty: 5 } });
    check("transfer requested pending", r.data.status === "Pending");
    approvals = (await call("/api/approvals?status=Pending", { token: manager })).data.data;
    const trAppr = approvals.find(a => a.type === "Stock Transfer");
    await call("/api/approvals/" + trAppr.id + "/approve", { method: "POST", token: manager, body: {} });
    stock = (await call("/api/stock?q=SKU-TEST", { token: admin })).data.data[0];
    check("transfer moved stock 17->12 / 0->5", stock.branchStock[1] === 12 && stock.branchStock[2] === 5, JSON.stringify(stock.branchStock));

    /* purchase: large PO approval -> GRN -> pay */
    r = await call("/api/purchases", { method: "POST", token: staff, body: { supplierId: 1, branchId: 1, items: [{ productId: pid, qty: 1000, price: 600 }] } });
    const po = r.data;
    check("PO above 3 lakh pending approval", po.status === "Pending Approval" && po.total === 600000);
    r = await call("/api/purchases/" + po.id + "/receive", { method: "POST", token: manager, body: {} });
    check("unapproved PO cannot be received", r.status === 400);
    approvals = (await call("/api/approvals?status=Pending", { token: manager })).data.data;
    const poAppr = approvals.find(a => a.type === "Purchase Order" && a.refId === po.id);
    await call("/api/approvals/" + poAppr.id + "/approve", { method: "POST", token: manager, body: {} });
    r = await call("/api/purchases/" + po.id + "/receive", { method: "POST", token: manager, body: {} });
    check("GRN received, due = total", r.data.status === "Received" && r.data.due === 600000);
    stock = (await call("/api/stock?q=SKU-TEST", { token: admin })).data.data[0];
    check("GRN added stock 12 -> 1012", stock.branchStock[1] === 1012);
    r = await call("/api/purchases/" + po.id + "/pay", { method: "POST", token: admin, body: { amount: 200000, accountId: 2 } });
    check("supplier payment reduces due", r.data.due === 400000);

    /* sales return restocks */
    r = await call("/api/invoices/" + inv.id + "/return", { method: "POST", token: staff, body: { items: [{ productId: pid, qty: 1 }] } });
    check("sales return credit = 1000", r.status === 201 && r.data.return.credit === 1000);
    stock = (await call("/api/stock?q=SKU-TEST", { token: admin })).data.data[0];
    check("return restocked +1", stock.branchStock[1] === 1013);

    /* reports + csv */
    r = await call("/api/reports/stock-valuation", { token: admin });
    check("stock valuation report", r.status === 200 && r.data.total > 0);
    const csvRes = await fetch(base + "/api/reports/customer-due?format=csv", { headers: { Authorization: "Bearer " + admin } });
    check("CSV export works", csvRes.status === 200 && (await csvRes.text()).includes("customer"));
    r = await call("/api/salary", { token: admin });
    check("salary sheet computed", r.status === 200 && r.data.totalNet > 0);
    r = await call("/api/reset", { method: "POST", token: admin, body: {} });
    check("demo reset works", r.status === 200);
    r = await call("/api/stock?q=SKU-TEST", { token: admin });
    check("reset removed test product", r.data.total === 0);
  } finally { server.close(); }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
