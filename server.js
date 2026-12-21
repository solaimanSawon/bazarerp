"use strict";
/* BazarERP - SME trading & distribution ERP (portfolio demo, fictional data).
   Express API + vanilla SPA. In-memory seed data; resets on restart. */
const express = require("express");
const path = require("path");
const crypto = require("crypto");

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

/* ---------------- helpers ---------------- */
const SECRET = process.env.SESSION_SECRET || "bazarerp-demo-secret-change-in-production";
const now = () => new Date();
const iso = (d) => new Date(d).toISOString();
const dayStr = (d) => new Date(d).toISOString().slice(0, 10);
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
let seedRnd = 42;
const rnd = () => { seedRnd = (seedRnd * 1103515245 + 12345) % 2147483648; return seedRnd / 2147483648; };
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));

function hashPw(pw) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(pw, salt, 64).toString("hex");
  return salt + ":" + hash;
}
function verifyPw(pw, stored) {
  const [salt, hash] = String(stored).split(":");
  const calc = crypto.scryptSync(pw, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(calc, "hex"));
}
function signToken(user) {
  const payload = Buffer.from(JSON.stringify({ id: user.id, email: user.email, role: user.role, name: user.name, exp: Date.now() + 12 * 3600 * 1000 })).toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");
  return payload + "." + sig;
}
function verifyToken(token) {
  try {
    const [payload, sig] = String(token).split(".");
    const exp = crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(exp))) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (data.exp < Date.now()) return null;
    return data;
  } catch { return null; }
}

/* ---------------- seed data ---------------- */
let S; // state
function buildSeed() {
  seedRnd = 42;
  const branches = [
    { id: 1, name: "Dhaka Head Office", code: "DHK", city: "Dhaka", address: "Motijheel, Dhaka", phone: "02-9512345" },
    { id: 2, name: "Chattogram Branch", code: "CTG", city: "Chattogram", address: "Agrabad, Chattogram", phone: "031-612345" },
    { id: 3, name: "Khulna Branch", code: "KHL", city: "Khulna", address: "Sonadanga, Khulna", phone: "041-712345" },
  ];
  const categories = ["Electronics", "Home Appliance", "Mobile Accessories", "Computer", "General Trading"].map((name, i) => ({ id: i + 1, name }));
  const users = [
    { id: 1, name: "Arif Chowdhury", email: "admin@bazarerp.app", role: "Admin", branchId: 1, password: hashPw("Admin@123") },
    { id: 2, name: "Nasrin Sultana", email: "manager@bazarerp.app", role: "Manager", branchId: 1, password: hashPw("Manager@123") },
    { id: 3, name: "Rahim Uddin", email: "staff@bazarerp.app", role: "Staff", branchId: 2, password: hashPw("Staff@123") },
  ];
  const productDefs = [
    ["Samsung 43\" Crystal UHD TV", "Electronics", "Samsung", "pcs", 38500, 44900],
    ["Walton 1.5 Ton Inverter AC", "Home Appliance", "Walton", "pcs", 51200, 58990],
    ["Vision 250L Refrigerator", "Home Appliance", "Vision", "pcs", 34800, 39990],
    ["Xiaomi Redmi Note 13", "Electronics", "Xiaomi", "pcs", 19800, 22999],
    ["Realme C67 Smartphone", "Electronics", "Realme", "pcs", 15400, 17999],
    ["HP Pavilion 15 Laptop", "Computer", "HP", "pcs", 68500, 76900],
    ["Lenovo IdeaPad Slim 3", "Computer", "Lenovo", "pcs", 45200, 51900],
    ["Logitech M331 Wireless Mouse", "Computer", "Logitech", "pcs", 1150, 1590],
    ["A4Tech Keyboard KRS-85", "Computer", "A4Tech", "pcs", 720, 1050],
    ["Oraimo FreePods 4 Earbuds", "Mobile Accessories", "Oraimo", "pcs", 1420, 1990],
    ["Anker 20000mAh Power Bank", "Mobile Accessories", "Anker", "pcs", 1680, 2350],
    ["Baseus 65W Fast Charger", "Mobile Accessories", "Baseus", "pcs", 980, 1450],
    ["JBL Flip 6 Speaker", "Electronics", "JBL", "pcs", 9250, 11990],
    ["Sony WH-CH520 Headphone", "Electronics", "Sony", "pcs", 4350, 5990],
    ["Singer 8kg Washing Machine", "Home Appliance", "Singer", "pcs", 27600, 31990],
    ["Miyako Rice Cooker 2.8L", "Home Appliance", "Miyako", "pcs", 2450, 3350],
    ["Walton Ceiling Fan 56\"", "Home Appliance", "Walton", "pcs", 3150, 4150],
    ["TP-Link Archer C6 Router", "Computer", "TP-Link", "pcs", 2380, 3250],
    ["SanDisk 128GB Pendrive", "Computer", "SanDisk", "pcs", 760, 1150],
    ["HP LaserJet Pro M404 Printer", "Computer", "HP", "pcs", 26400, 30900],
    ["RFL Plastic Chair (Set of 4)", "General Trading", "RFL", "set", 1980, 2750],
    ["Bashundhara A4 Paper (Ream)", "General Trading", "Bashundhara", "ream", 385, 520],
    ["Energypac LED Bulb 12W", "General Trading", "Energypac", "pcs", 145, 230],
    ["Super Star Extension Socket", "General Trading", "Super Star", "pcs", 320, 480],
  ];
  const products = productDefs.map((d, i) => ({
    id: i + 1, name: d[0], category: d[1], brand: d[2], unit: d[3],
    sku: "SKU-" + String(1001 + i), barcode: "880" + String(100000000 + i * 137913),
    costPrice: d[4], salePrice: d[5], lowStockAt: ri(3, 10),
    stock: { 1: ri(4, 60), 2: ri(0, 40), 3: ri(0, 30) },
  }));
  // a few deliberately low-stock items for alerts
  products[7].stock = { 1: 2, 2: 1, 3: 0 };
  products[17].stock = { 1: 3, 2: 2, 3: 1 };
  products[22].stock = { 1: 5, 2: 0, 3: 2 };

  const suppliers = [
    ["Dhaka Electronics Wholesale", "Karim Traders", "01711-223344", "Nawabpur, Dhaka"],
    ["Walton Plaza Distribution", "S. Rahman", "01819-556677", "Gulshan, Dhaka"],
    ["Tech Valley BD", "Imran Hossain", "01612-889900", "IDB Bhaban, Dhaka"],
    ["Chattogram General Trading", "Abdul Malek", "01914-334455", "Khatunganj, Chattogram"],
    ["RFL Distribution Khulna", "Mizanur Rahman", "01552-667788", "Khulna Sadar"],
    ["Mobile World Imports", "Tanvir Ahmed", "01303-112233", "Motijheel, Dhaka"],
  ].map((d, i) => ({ id: i + 1, name: d[0], contact: d[1], phone: d[2], address: d[3], email: "supplier" + (i + 1) + "@example.com", due: 0 }));

  const customers = [
    ["Rahman Enterprise", "Md. Rahman", "01712-445566", "Mirpur, Dhaka", 500000],
    ["City Mart Super Shop", "Farhana Islam", "01817-778899", "Uttara, Dhaka", 800000],
    ["Hotel Sea Crown", "Guest Manager", "01919-001122", "Cox's Bazar", 1000000],
    ["Green University BD", "Procurement Dept", "01616-334455", "Purbachal, Dhaka", 1500000],
    ["N Islam Traders", "Nazrul Islam", "01515-667788", "Agrabad, Chattogram", 400000],
    ["Khulna Medical College", "Store Officer", "01313-990011", "Khulna", 1200000],
    ["Shopno Retail Chain", "Supply Chain", "01414-223344", "Tejgaon, Dhaka", 2000000],
    ["Walk-in Customer", "-", "-", "-", 0],
  ].map((d, i) => ({ id: i + 1, name: d[0], contact: d[1], phone: d[2], address: d[3], creditLimit: d[4], due: 0 }));

  const employees = [
    ["Arif Chowdhury", "Managing Director", 1, 120000], ["Nasrin Sultana", "Operations Manager", 1, 75000],
    ["Rahim Uddin", "Sales Executive", 2, 38000], ["Sumaiya Akter", "Accountant", 1, 45000],
    ["Hasan Mahmud", "Store Keeper", 1, 32000], ["Priya Das", "Sales Executive", 3, 36000],
    ["Kamal Hossain", "Delivery Supervisor", 2, 30000], ["Faridul Islam", "Sales Executive", 1, 39000],
    ["Shirin Akter", "HR Officer", 1, 48000], ["Biplob Kumar", "Technician", 3, 34000],
  ].map((d, i) => ({ id: i + 1, name: d[0], designation: d[1], branchId: d[2], salary: d[3], phone: "017" + ri(10000000, 99999999), joined: dayStr(addDays(now(), -ri(200, 1400))), status: "Active" }));

  const accounts = [
    { id: 1, name: "Cash in Hand", type: "Cash", bank: "-", opening: 250000 },
    { id: 2, name: "Dutch-Bangla Bank Current A/C", type: "Bank", bank: "Dutch-Bangla Bank", opening: 1850000 },
    { id: 3, name: "bKash Merchant", type: "Mobile Banking", bank: "bKash", opening: 320000 },
  ];

  const state = {
    branches, categories, users, products, suppliers, customers, employees, accounts,
    invoices: [], purchases: [], payments: [], vouchers: [], transfers: [], adjustments: [],
    returns: [], attendance: [], approvals: [], audit: [], ledger: [],
    counters: { invoice: 1000, purchase: 500, voucher: 100, transfer: 10, approval: 1, payment: 1 },
  };

  /* historical invoices (last 45 days) for charts / dues / P&L */
  for (let day = 44; day >= 0; day--) {
    const count = ri(1, 4);
    for (let k = 0; k < count; k++) {
      const items = [];
      const nItems = ri(1, 4);
      for (let j = 0; j < nItems; j++) {
        const p = pick(products);
        const qty = ri(1, p.salePrice > 20000 ? 3 : 15);
        items.push({ productId: p.id, name: p.name, qty, price: p.salePrice, cost: p.costPrice, amount: qty * p.salePrice });
      }
      const subtotal = items.reduce((a, i) => a + i.amount, 0);
      const discountPct = pick([0, 0, 0, 2, 3, 5]);
      const discount = r2(subtotal * discountPct / 100);
      const vat = r2((subtotal - discount) * 0.05);
      const total = r2(subtotal - discount + vat);
      const paidRatio = pick([1, 1, 1, 0.5, 0.7, 0]);
      const paid = r2(total * paidRatio);
      const cust = pick(customers.slice(0, 7));
      const date = addDays(now(), -day);
      const inv = {
        id: ++state.counters.invoice, no: "INV-" + state.counters.invoice, date: iso(date),
        customerId: cust.id, customerName: cust.name, branchId: pick([1, 1, 1, 2, 3]),
        items, subtotal, discountPct, discount, vatRate: 5, vat, total, paid, due: r2(total - paid),
        cogs: items.reduce((a, i) => a + i.qty * i.cost, 0), status: "Approved", returned: 0,
        createdBy: pick(["Arif Chowdhury", "Nasrin Sultana", "Rahim Uddin"]),
      };
      state.invoices.push(inv);
      cust.due = r2(cust.due + inv.due);
    }
  }
  /* historical purchases */
  for (let i = 0; i < 14; i++) {
    const sup = pick(suppliers);
    const items = [];
    for (let j = 0; j < ri(1, 3); j++) {
      const p = pick(products);
      const qty = ri(5, 40);
      items.push({ productId: p.id, name: p.name, qty, price: p.costPrice, amount: qty * p.costPrice });
    }
    const total = items.reduce((a, x) => a + x.amount, 0);
    const paid = r2(total * pick([1, 1, 0.6, 0.4]));
    const po = {
      id: ++state.counters.purchase, no: "PO-" + state.counters.purchase,
      date: iso(addDays(now(), -ri(2, 40))), supplierId: sup.id, supplierName: sup.name,
      branchId: pick([1, 2, 3]), items, total, paid, due: r2(total - paid),
      status: "Received", createdBy: "Nasrin Sultana",
    };
    state.purchases.push(po);
    sup.due = r2(sup.due + po.due);
  }
  /* vouchers / expenses */
  const expHeads = ["Office Rent", "Electricity Bill", "Transport & Delivery", "Staff Salary Advance", "Internet & Phone", "Marketing", "Office Supplies", "Fuel"];
  for (let i = 0; i < 22; i++) {
    state.vouchers.push({
      id: ++state.counters.voucher, no: "VCH-" + state.counters.voucher,
      date: iso(addDays(now(), -ri(0, 40))), type: "Expense", head: pick(expHeads),
      accountId: pick([1, 2]), amount: ri(3, 90) * 1000, note: "Monthly operational expense", createdBy: "Sumaiya Akter",
    });
  }
  state.vouchers.push({ id: ++state.counters.voucher, no: "VCH-" + state.counters.voucher, date: iso(addDays(now(), -6)), type: "Income", head: "Service Charge", accountId: 2, amount: 45000, note: "Installation service income", createdBy: "Sumaiya Akter" });
  /* attendance today + recent */
  for (let day = 6; day >= 0; day--) {
    employees.forEach((e) => {
      state.attendance.push({ id: state.attendance.length + 1, employeeId: e.id, employeeName: e.name, date: dayStr(addDays(now(), -day)), status: pick(["Present", "Present", "Present", "Present", "Late", "Absent", "Leave"]), inTime: "09:0" + ri(0, 9), outTime: "18:0" + ri(0, 9) });
    });
  }
  state.audit.push({ id: 1, time: iso(now()), user: "System", role: "System", action: "Seed", detail: "Demo dataset loaded (fictional data)" });
  return state;
}
S = buildSeed();

/* ---------------- auth & permissions ---------------- */
function auth(req, res, next) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const user = verifyToken(token);
  if (!user) return res.status(401).json({ error: "Please log in first" });
  req.user = user;
  next();
}
const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: "Your role (" + req.user.role + ") does not have permission for this action" });

function audit(req, action, detail) {
  S.audit.unshift({ id: S.audit.length + 1, time: iso(now()), user: req.user ? req.user.name : "System", role: req.user ? req.user.role : "System", action, detail });
  if (S.audit.length > 500) S.audit.length = 500;
}
function addLedger(type, partyId, partyName, ref, debit, credit, note) {
  S.ledger.unshift({ id: S.ledger.length + 1, date: iso(now()), type, partyId, partyName, ref, debit: r2(debit), credit: r2(credit), note: note || "" });
}
const byId = (arr, id) => arr.find((x) => x.id === Number(id));
const totalStock = (p) => Object.values(p.stock).reduce((a, b) => a + b, 0);
function paginate(req, list) {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(200, parseInt(req.query.limit) || 50);
  return { data: list.slice((page - 1) * limit, page * limit), total: list.length, page, limit };
}
function searchFilter(list, q, fields) {
  if (!q) return list;
  const s = String(q).toLowerCase();
  return list.filter((x) => fields.some((f) => String(x[f] ?? "").toLowerCase().includes(s)));
}

/* ---------------- public / auth routes ---------------- */
app.get("/health", (req, res) => res.json({ ok: true, app: "BazarERP" }));
app.post("/api/login", (req, res) => {
  const { email, password } = req.body || {};
  const user = S.users.find((u) => u.email === String(email || "").toLowerCase().trim());
  if (!user || !verifyPw(String(password || ""), user.password))
    return res.status(401).json({ error: "Invalid email or password" });
  audit({ user }, "Login", user.email + " logged in");
  res.json({ token: signToken(user), user: { id: user.id, name: user.name, email: user.email, role: user.role, branchId: user.branchId } });
});
app.use("/api", auth);
app.get("/api/me", (req, res) => res.json({ user: req.user }));
app.post("/api/reset", requireRole("Admin", "Manager"), (req, res) => {
  S = buildSeed();
  audit(req, "Reset", "Demo data reset by " + req.user.name);
  res.json({ ok: true, message: "Demo data has been reset" });
});
app.get("/api/meta", (req, res) => res.json({
  branches: S.branches, categories: S.categories, accounts: S.accounts,
  users: S.users.map(({ password, ...u }) => u),
  customers: S.customers, suppliers: S.suppliers,
  products: S.products.map((p) => ({ id: p.id, name: p.name, sku: p.sku, salePrice: p.salePrice, costPrice: p.costPrice, stock: p.stock, unit: p.unit })),
}));

/* ---------------- dashboard ---------------- */
app.get("/api/dashboard", (req, res) => {
  const today = dayStr(now());
  const month = today.slice(0, 7);
  const approved = S.invoices.filter((i) => i.status === "Approved");
  const todaySales = approved.filter((i) => dayStr(i.date) === today).reduce((a, i) => a + i.total, 0);
  const monthSales = approved.filter((i) => dayStr(i.date).startsWith(month)).reduce((a, i) => a + i.total, 0);
  const totalDue = S.customers.reduce((a, c) => a + c.due, 0);
  const supplierDue = S.suppliers.reduce((a, s) => a + s.due, 0);
  const lowStock = S.products.filter((p) => totalStock(p) <= p.lowStockAt)
    .map((p) => ({ id: p.id, name: p.name, sku: p.sku, stock: totalStock(p), lowStockAt: p.lowStockAt, branchStock: p.stock }));
  const days = parseInt(req.query.days) === 7 ? 7 : 30;
  const series = [];
  for (let d = days - 1; d >= 0; d--) {
    const ds = dayStr(addDays(now(), -d));
    series.push({ date: ds, sales: r2(approved.filter((i) => dayStr(i.date) === ds).reduce((a, i) => a + i.total, 0)) });
  }
  const prodAgg = {};
  approved.forEach((inv) => inv.items.forEach((it) => {
    prodAgg[it.productId] = prodAgg[it.productId] || { name: it.name, qty: 0, amount: 0 };
    prodAgg[it.productId].qty += it.qty; prodAgg[it.productId].amount += it.amount;
  }));
  const topProducts = Object.values(prodAgg).sort((a, b) => b.amount - a.amount).slice(0, 5);
  const branchSales = S.branches.map((b) => ({
    branch: b.name, code: b.code,
    sales: r2(approved.filter((i) => i.branchId === b.id).reduce((a, i) => a + i.total, 0)),
  }));
  const stockValue = S.products.reduce((a, p) => a + totalStock(p) * p.costPrice, 0);
  res.json({
    kpi: { todaySales: r2(todaySales), monthSales: r2(monthSales), totalDue: r2(totalDue), supplierDue: r2(supplierDue), lowStockCount: lowStock.length, stockValue: r2(stockValue), pendingApprovals: S.approvals.filter((a) => a.status === "Pending").length, totalInvoices: approved.length },
    series, topProducts, branchSales, lowStock,
    recentInvoices: [...approved].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 6),
    pendingApprovals: S.approvals.filter((a) => a.status === "Pending").slice(0, 5),
  });
});

/* ---------------- generic CRUD ---------------- */
function crud(pathName, key, fields, opts = {}) {
  app.get("/api/" + pathName, (req, res) => {
    let list = searchFilter([...S[key]], req.query.q, fields);
    if (req.query.sort) {
      const f = req.query.sort, dir = req.query.dir === "desc" ? -1 : 1;
      list.sort((a, b) => (a[f] > b[f] ? 1 : a[f] < b[f] ? -1 : 0) * dir);
    }
    if (opts.enrich) list = list.map(opts.enrich);
    res.json(paginate(req, list));
  });
  app.post("/api/" + pathName, (req, res) => {
    const item = { id: Math.max(0, ...S[key].map((x) => x.id)) + 1, ...opts.defaults?.(), ...pickFields(req.body, fields.concat(opts.extra || [])) };
    if (opts.validate) { const e = opts.validate(item, req); if (e) return res.status(400).json({ error: e }); }
    S[key].unshift(item);
    audit(req, "Create", pathName + ": " + (item.name || item.id));
    res.status(201).json(opts.enrich ? opts.enrich(item) : item);
  });
  app.put("/api/" + pathName + "/:id", (req, res) => {
    const item = byId(S[key], req.params.id);
    if (!item) return res.status(404).json({ error: "Not found" });
    Object.assign(item, pickFields(req.body, fields.concat(opts.extra || [])));
    audit(req, "Update", pathName + ": " + (item.name || item.id));
    res.json(opts.enrich ? opts.enrich(item) : item);
  });
  app.delete("/api/" + pathName + "/:id", requireRole("Admin", "Manager"), (req, res) => {
    const idx = S[key].findIndex((x) => x.id === Number(req.params.id));
    if (idx < 0) return res.status(404).json({ error: "Not found" });
    const [removed] = S[key].splice(idx, 1);
    audit(req, "Delete", pathName + ": " + (removed.name || removed.id));
    res.json({ ok: true });
  });
}
function pickFields(body, fields) {
  const out = {};
  fields.forEach((f) => { if (body && body[f] !== undefined) out[f] = body[f]; });
  return out;
}
crud("products", "products", ["name", "category", "brand", "unit", "sku", "barcode", "costPrice", "salePrice", "lowStockAt"], {
  defaults: () => ({ stock: { 1: 0, 2: 0, 3: 0 }, lowStockAt: 5 }),
  enrich: (p) => ({ ...p, totalStock: totalStock(p), stockValue: r2(totalStock(p) * p.costPrice) }),
  validate: (p) => (!p.name ? "Product name is required" : null),
});
crud("customers", "customers", ["name", "contact", "phone", "address", "creditLimit"], { defaults: () => ({ due: 0 }) });
crud("suppliers", "suppliers", ["name", "contact", "phone", "address", "email"], { defaults: () => ({ due: 0 }) });
crud("employees", "employees", ["name", "designation", "branchId", "salary", "phone", "joined", "status"], { defaults: () => ({ status: "Active", joined: dayStr(now()) }) });
crud("categories", "categories", ["name"]);
crud("branches", "branches", ["name", "code", "city", "address", "phone"]);
crud("accounts", "accounts", ["name", "type", "bank", "opening"]);

/* ---------------- inventory ---------------- */
app.get("/api/stock", (req, res) => {
  let list = S.products.map((p) => ({
    id: p.id, name: p.name, sku: p.sku, barcode: p.barcode, category: p.category,
    costPrice: p.costPrice, salePrice: p.salePrice, lowStockAt: p.lowStockAt,
    branchStock: p.stock, totalStock: totalStock(p), value: r2(totalStock(p) * p.costPrice),
    status: totalStock(p) <= p.lowStockAt ? "Low" : "OK",
  }));
  list = searchFilter(list, req.query.q, ["name", "sku", "barcode", "category"]);
  if (req.query.low === "1") list = list.filter((x) => x.status === "Low");
  res.json(paginate(req, list));
});
app.post("/api/stock/adjust", requireRole("Admin", "Manager"), (req, res) => {
  const { productId, branchId, qty, reason } = req.body || {};
  const p = byId(S.products, productId);
  if (!p || !S.branches.some((b) => b.id === Number(branchId))) return res.status(400).json({ error: "Invalid product or branch" });
  const delta = Number(qty) || 0;
  if ((p.stock[branchId] || 0) + delta < 0) return res.status(400).json({ error: "Stock cannot go below zero" });
  p.stock[branchId] = (p.stock[branchId] || 0) + delta;
  const adj = { id: S.adjustments.length + 1, date: iso(now()), productId: p.id, productName: p.name, branchId: Number(branchId), qty: delta, reason: reason || "Manual adjustment", by: req.user.name };
  S.adjustments.unshift(adj);
  audit(req, "Stock Adjust", p.name + " " + (delta > 0 ? "+" : "") + delta + " at branch " + branchId + " (" + adj.reason + ")");
  res.status(201).json(adj);
});
app.get("/api/transfers", (req, res) => res.json(paginate(req, S.transfers)));
app.post("/api/transfers", (req, res) => {
  const { productId, fromBranchId, toBranchId, qty } = req.body || {};
  const p = byId(S.products, productId);
  const q = Number(qty) || 0;
  if (!p || q <= 0) return res.status(400).json({ error: "Invalid product or quantity" });
  if (Number(fromBranchId) === Number(toBranchId)) return res.status(400).json({ error: "Source and destination branch must differ" });
  if ((p.stock[fromBranchId] || 0) < q) return res.status(400).json({ error: "Insufficient stock at source branch" });
  const tr = {
    id: ++S.counters.transfer, no: "TRF-" + S.counters.transfer, date: iso(now()),
    productId: p.id, productName: p.name, fromBranchId: Number(fromBranchId), toBranchId: Number(toBranchId),
    qty: q, status: "Pending", createdBy: req.user.name,
  };
  S.transfers.unshift(tr);
  S.approvals.unshift({ id: S.counters.approval++, type: "Stock Transfer", refId: tr.id, title: "Transfer " + q + " x " + p.name + " (branch " + fromBranchId + " → " + toBranchId + ")", amount: r2(q * p.costPrice), requestedBy: req.user.name, date: iso(now()), status: "Pending", note: "" });
  audit(req, "Transfer Request", tr.no + " " + p.name + " x" + q);
  res.status(201).json(tr);
});
function applyTransfer(tr) {
  const p = byId(S.products, tr.productId);
  if (!p || (p.stock[tr.fromBranchId] || 0) < tr.qty) return false;
  p.stock[tr.fromBranchId] -= tr.qty;
  p.stock[tr.toBranchId] = (p.stock[tr.toBranchId] || 0) + tr.qty;
  tr.status = "Completed";
  return true;
}

/* ---------------- purchase ---------------- */
app.get("/api/purchases", (req, res) => res.json(paginate(req, searchFilter(S.purchases, req.query.q, ["no", "supplierName", "status"]))));
app.post("/api/purchases", (req, res) => {
  const { supplierId, branchId, items } = req.body || {};
  const sup = byId(S.suppliers, supplierId);
  if (!sup || !Array.isArray(items) || !items.length) return res.status(400).json({ error: "Supplier and at least one item are required" });
  const lines = [];
  for (const it of items) {
    const p = byId(S.products, it.productId);
    if (!p || !(Number(it.qty) > 0)) return res.status(400).json({ error: "Invalid purchase item" });
    const price = Number(it.price) || p.costPrice;
    lines.push({ productId: p.id, name: p.name, qty: Number(it.qty), price, amount: r2(Number(it.qty) * price) });
  }
  const total = r2(lines.reduce((a, l) => a + l.amount, 0));
  const needsApproval = total > 300000;
  const po = {
    id: ++S.counters.purchase, no: "PO-" + S.counters.purchase, date: iso(now()),
    supplierId: sup.id, supplierName: sup.name, branchId: Number(branchId) || 1,
    items: lines, total, paid: 0, due: 0, status: needsApproval ? "Pending Approval" : "Approved",
    createdBy: req.user.name,
  };
  S.purchases.unshift(po);
  if (needsApproval) S.approvals.unshift({ id: S.counters.approval++, type: "Purchase Order", refId: po.id, title: po.no + " from " + sup.name + " (above ৳3,00,000 limit)", amount: total, requestedBy: req.user.name, date: iso(now()), status: "Pending", note: "" });
  audit(req, "Purchase Order", po.no + " ৳" + total + " from " + sup.name + (needsApproval ? " (pending approval)" : ""));
  res.status(201).json(po);
});
app.post("/api/purchases/:id/receive", (req, res) => {
  const po = byId(S.purchases, req.params.id);
  if (!po) return res.status(404).json({ error: "Purchase order not found" });
  if (po.status === "Received") return res.status(400).json({ error: "Already received" });
  if (po.status !== "Approved") return res.status(400).json({ error: "Only approved purchase orders can be received" });
  po.items.forEach((it) => { const p = byId(S.products, it.productId); if (p) p.stock[po.branchId] = (p.stock[po.branchId] || 0) + it.qty; });
  po.status = "Received"; po.due = r2(po.total - po.paid); po.receivedAt = iso(now());
  const sup = byId(S.suppliers, po.supplierId);
  if (sup) sup.due = r2(sup.due + po.due);
  addLedger("Supplier", po.supplierId, po.supplierName, po.no, 0, po.total, "Goods received (GRN)");
  audit(req, "GRN", po.no + " received, stock updated, supplier due ৳" + po.due);
  res.json(po);
});
app.post("/api/purchases/:id/pay", (req, res) => {
  const po = byId(S.purchases, req.params.id);
  const amount = r2(req.body && req.body.amount);
  if (!po) return res.status(404).json({ error: "Purchase order not found" });
  if (!(amount > 0) || amount > po.due) return res.status(400).json({ error: "Amount must be between 1 and due ৳" + po.due });
  po.paid = r2(po.paid + amount); po.due = r2(po.due - amount);
  const sup = byId(S.suppliers, po.supplierId);
  if (sup) sup.due = r2(sup.due - amount);
  S.payments.unshift({ id: S.counters.payment++, date: iso(now()), type: "Supplier Payment", ref: po.no, partyName: po.supplierName, amount, accountId: Number(req.body.accountId) || 2, by: req.user.name });
  addLedger("Supplier", po.supplierId, po.supplierName, po.no, amount, 0, "Payment made");
  audit(req, "Supplier Payment", "৳" + amount + " to " + po.supplierName + " for " + po.no);
  res.json(po);
});

/* ---------------- sales ---------------- */
app.get("/api/invoices", (req, res) => res.json(paginate(req, searchFilter(S.invoices, req.query.q, ["no", "customerName", "status"]))));
app.get("/api/invoices/:id", (req, res) => {
  const inv = byId(S.invoices, req.params.id);
  if (!inv) return res.status(404).json({ error: "Invoice not found" });
  res.json({ ...inv, customer: byId(S.customers, inv.customerId), branch: byId(S.branches, inv.branchId) });
});
function finalizeInvoice(inv) {
  inv.items.forEach((it) => { const p = byId(S.products, it.productId); if (p) p.stock[inv.branchId] -= it.qty; });
  const cust = byId(S.customers, inv.customerId);
  if (cust) cust.due = r2(cust.due + inv.due);
  inv.status = "Approved";
  addLedger("Customer", inv.customerId, inv.customerName, inv.no, inv.total, inv.paid, "Sales invoice");
}
app.post("/api/invoices", (req, res) => {
  const { customerId, branchId, items, discountPct = 0, vatRate = 5, paid = 0 } = req.body || {};
  const cust = byId(S.customers, customerId);
  const branch = Number(branchId) || 1;
  if (!cust || !Array.isArray(items) || !items.length) return res.status(400).json({ error: "Customer and at least one item are required" });
  const lines = [];
  for (const it of items) {
    const p = byId(S.products, it.productId);
    const qty = Number(it.qty) || 0;
    if (!p || qty <= 0) return res.status(400).json({ error: "Invalid invoice item" });
    if ((p.stock[branch] || 0) < qty) return res.status(400).json({ error: "Insufficient stock for " + p.name + " at this branch (available " + (p.stock[branch] || 0) + ")" });
    const price = Number(it.price) || p.salePrice;
    lines.push({ productId: p.id, name: p.name, qty, price, cost: p.costPrice, amount: r2(qty * price) });
  }
  const subtotal = r2(lines.reduce((a, l) => a + l.amount, 0));
  const dPct = Math.min(100, Math.max(0, Number(discountPct) || 0));
  const discount = r2(subtotal * dPct / 100);
  const vat = r2((subtotal - discount) * (Number(vatRate) || 0) / 100);
  const total = r2(subtotal - discount + vat);
  const paidAmt = Math.min(total, Math.max(0, r2(paid)));
  const needsApproval = dPct > 10;
  const inv = {
    id: ++S.counters.invoice, no: "INV-" + S.counters.invoice, date: iso(now()),
    customerId: cust.id, customerName: cust.name, branchId: branch, items: lines,
    subtotal, discountPct: dPct, discount, vatRate: Number(vatRate) || 0, vat, total,
    paid: paidAmt, due: r2(total - paidAmt), cogs: lines.reduce((a, l) => a + l.qty * l.cost, 0),
    status: needsApproval ? "Pending Approval" : "Approved", returned: 0, createdBy: req.user.name,
  };
  S.invoices.unshift(inv);
  if (needsApproval) {
    S.approvals.unshift({ id: S.counters.approval++, type: "Discount", refId: inv.id, title: inv.no + " discount " + dPct + "% for " + cust.name + " (above 10% limit)", amount: discount, requestedBy: req.user.name, date: iso(now()), status: "Pending", note: "" });
    audit(req, "Invoice Pending", inv.no + " ৳" + total + " awaiting discount approval");
  } else {
    finalizeInvoice(inv);
    audit(req, "Invoice", inv.no + " ৳" + total + " to " + cust.name + ", due ৳" + inv.due);
  }
  res.status(201).json(inv);
});
app.post("/api/invoices/:id/pay", (req, res) => {
  const inv = byId(S.invoices, req.params.id);
  const amount = r2(req.body && req.body.amount);
  if (!inv) return res.status(404).json({ error: "Invoice not found" });
  if (inv.status !== "Approved") return res.status(400).json({ error: "Invoice is not approved yet" });
  if (!(amount > 0) || amount > inv.due) return res.status(400).json({ error: "Amount must be between 1 and due ৳" + inv.due });
  inv.paid = r2(inv.paid + amount); inv.due = r2(inv.due - amount);
  const cust = byId(S.customers, inv.customerId);
  if (cust) cust.due = r2(cust.due - amount);
  S.payments.unshift({ id: S.counters.payment++, date: iso(now()), type: "Customer Payment", ref: inv.no, partyName: inv.customerName, amount, accountId: Number(req.body.accountId) || 1, by: req.user.name });
  addLedger("Customer", inv.customerId, inv.customerName, inv.no, 0, amount, "Payment received");
  audit(req, "Customer Payment", "৳" + amount + " from " + inv.customerName + " for " + inv.no);
  res.json(inv);
});
app.post("/api/invoices/:id/return", (req, res) => {
  const inv = byId(S.invoices, req.params.id);
  if (!inv) return res.status(404).json({ error: "Invoice not found" });
  if (inv.status !== "Approved") return res.status(400).json({ error: "Only approved invoices can have returns" });
  const items = (req.body && req.body.items) || [];
  if (!items.length) return res.status(400).json({ error: "Select at least one item to return" });
  let credit = 0;
  for (const it of items) {
    const line = inv.items.find((l) => l.productId === Number(it.productId));
    const qty = Number(it.qty) || 0;
    if (!line || qty <= 0 || qty > line.qty) return res.status(400).json({ error: "Invalid return quantity" });
    const p = byId(S.products, line.productId);
    if (p) p.stock[inv.branchId] = (p.stock[inv.branchId] || 0) + qty;
    credit += qty * line.price;
  }
  credit = r2(credit);
  inv.returned = r2((inv.returned || 0) + credit);
  const dueCut = Math.min(inv.due, credit);
  inv.due = r2(inv.due - dueCut);
  const cust = byId(S.customers, inv.customerId);
  if (cust) cust.due = r2(cust.due - dueCut);
  const ret = { id: S.returns.length + 1, no: "RET-" + (S.returns.length + 1), date: iso(now()), invoiceNo: inv.no, customerName: inv.customerName, credit, items, by: req.user.name };
  S.returns.unshift(ret);
  addLedger("Customer", inv.customerId, inv.customerName, ret.no, 0, credit, "Sales return against " + inv.no);
  audit(req, "Sales Return", ret.no + " credit ৳" + credit + " against " + inv.no);
  res.status(201).json({ return: ret, invoice: inv });
});
app.get("/api/ledger/:type/:id", (req, res) => {
  const type = req.params.type === "supplier" ? "Supplier" : "Customer";
  const party = type === "Supplier" ? byId(S.suppliers, req.params.id) : byId(S.customers, req.params.id);
  if (!party) return res.status(404).json({ error: "Party not found" });
  res.json({ party, entries: S.ledger.filter((l) => l.type === type && l.partyId === party.id).slice(0, 100) });
});

/* ---------------- accounts ---------------- */
function accountBalance(acc) {
  let bal = acc.opening;
  S.vouchers.filter((v) => v.accountId === acc.id).forEach((v) => { bal += v.type === "Income" ? v.amount : -v.amount; });
  S.payments.filter((p) => p.accountId === acc.id).forEach((p) => { bal += p.type === "Customer Payment" ? p.amount : -p.amount; });
  return r2(bal);
}
app.get("/api/accounts/summary", (req, res) => {
  const today = dayStr(now());
  const todays = S.vouchers.filter((v) => dayStr(v.date) === today);
  const todayPayments = S.payments.filter((p) => dayStr(p.date) === today);
  res.json({
    accounts: S.accounts.map((a) => ({ ...a, balance: accountBalance(a) })),
    todayIncome: r2(todays.filter((v) => v.type === "Income").reduce((a, v) => a + v.amount, 0) + todayPayments.filter((p) => p.type === "Customer Payment").reduce((a, p) => a + p.amount, 0)),
    todayExpense: r2(todays.filter((v) => v.type === "Expense").reduce((a, v) => a + v.amount, 0) + todayPayments.filter((p) => p.type === "Supplier Payment").reduce((a, p) => a + p.amount, 0)),
    vouchers: S.vouchers.slice(0, 50), payments: S.payments.slice(0, 50),
  });
});
app.post("/api/vouchers", (req, res) => {
  const { type, head, accountId, amount, note } = req.body || {};
  if (!["Income", "Expense"].includes(type) || !head || !(Number(amount) > 0))
    return res.status(400).json({ error: "Type, head and a positive amount are required" });
  const v = { id: ++S.counters.voucher, no: "VCH-" + S.counters.voucher, date: iso(now()), type, head, accountId: Number(accountId) || 1, amount: r2(amount), note: note || "", createdBy: req.user.name };
  S.vouchers.unshift(v);
  audit(req, "Voucher", v.no + " " + type + " ৳" + v.amount + " (" + head + ")");
  res.status(201).json(v);
});
function profitLoss(from, to) {
  const inRange = (d) => (!from || dayStr(d) >= from) && (!to || dayStr(d) <= to);
  const invs = S.invoices.filter((i) => i.status === "Approved" && inRange(i.date));
  const sales = r2(invs.reduce((a, i) => a + i.total - i.vat, 0));
  const returns = r2(S.returns.filter((r) => inRange(r.date)).reduce((a, r) => a + r.credit, 0));
  const cogs = r2(invs.reduce((a, i) => a + i.cogs, 0));
  const expenses = r2(S.vouchers.filter((v) => v.type === "Expense" && inRange(v.date)).reduce((a, v) => a + v.amount, 0));
  const otherIncome = r2(S.vouchers.filter((v) => v.type === "Income" && inRange(v.date)).reduce((a, v) => a + v.amount, 0));
  const gross = r2(sales - returns - cogs);
  return { sales, returns, cogs, grossProfit: gross, expenses, otherIncome, netProfit: r2(gross - expenses + otherIncome), invoiceCount: invs.length };
}
app.get("/api/pl", (req, res) => res.json(profitLoss(req.query.from, req.query.to)));
app.get("/api/due-aging", (req, res) => {
  const buckets = { "0-30 days": 0, "31-60 days": 0, "61-90 days": 0, "90+ days": 0 };
  S.invoices.filter((i) => i.status === "Approved" && i.due > 0).forEach((i) => {
    const age = Math.floor((now() - new Date(i.date)) / 86400000);
    if (age <= 30) buckets["0-30 days"] += i.due;
    else if (age <= 60) buckets["31-60 days"] += i.due;
    else if (age <= 90) buckets["61-90 days"] += i.due;
    else buckets["90+ days"] += i.due;
  });
  Object.keys(buckets).forEach((k) => (buckets[k] = r2(buckets[k])));
  res.json(buckets);
});

/* ---------------- HR-lite ---------------- */
app.get("/api/attendance", (req, res) => {
  let list = S.attendance;
  if (req.query.date) list = list.filter((a) => a.date === req.query.date);
  res.json(paginate(req, list));
});
app.post("/api/attendance", (req, res) => {
  const { employeeId, date, status } = req.body || {};
  const emp = byId(S.employees, employeeId);
  if (!emp || !["Present", "Absent", "Late", "Leave"].includes(status))
    return res.status(400).json({ error: "Employee and a valid status are required" });
  const d = date || dayStr(now());
  let rec = S.attendance.find((a) => a.employeeId === emp.id && a.date === d);
  if (rec) { rec.status = status; }
  else { rec = { id: S.attendance.length + 1, employeeId: emp.id, employeeName: emp.name, date: d, status, inTime: "09:00", outTime: "18:00" }; S.attendance.unshift(rec); }
  audit(req, "Attendance", emp.name + " marked " + status + " on " + d);
  res.status(201).json(rec);
});
app.get("/api/salary", (req, res) => {
  const month = req.query.month || dayStr(now()).slice(0, 7);
  const rows = S.employees.map((e) => {
    const att = S.attendance.filter((a) => a.employeeId === e.id && a.date.startsWith(month));
    const absent = att.filter((a) => a.status === "Absent").length;
    const deduction = r2(e.salary / 30 * absent);
    return { employeeId: e.id, name: e.name, designation: e.designation, branchId: e.branchId, basic: e.salary, absentDays: absent, deduction, netPay: r2(e.salary - deduction) };
  });
  res.json({ month, rows, totalNet: r2(rows.reduce((a, r) => a + r.netPay, 0)) });
});

/* ---------------- approvals & audit ---------------- */
app.get("/api/approvals", (req, res) => {
  let list = S.approvals;
  if (req.query.status) list = list.filter((a) => a.status === req.query.status);
  res.json(paginate(req, list));
});
app.post("/api/approvals/:id/:action", requireRole("Admin", "Manager"), (req, res) => {
  const ap = byId(S.approvals, req.params.id);
  if (!ap) return res.status(404).json({ error: "Approval not found" });
  if (ap.status !== "Pending") return res.status(400).json({ error: "Already " + ap.status.toLowerCase() });
  const approve = req.params.action === "approve";
  if (!approve && req.params.action !== "reject") return res.status(400).json({ error: "Invalid action" });
  ap.note = (req.body && req.body.note) || "";
  ap.decidedBy = req.user.name; ap.decidedAt = iso(now());
  if (ap.type === "Discount") {
    const inv = byId(S.invoices, ap.refId);
    if (approve && inv) finalizeInvoice(inv);
    else if (inv) inv.status = "Rejected";
  } else if (ap.type === "Stock Transfer") {
    const tr = byId(S.transfers, ap.refId);
    if (approve && tr && !applyTransfer(tr)) return res.status(400).json({ error: "Insufficient stock at source branch now" });
    else if (!approve && tr) tr.status = "Rejected";
  } else if (ap.type === "Purchase Order") {
    const po = byId(S.purchases, ap.refId);
    if (po) po.status = approve ? "Approved" : "Rejected";
  }
  ap.status = approve ? "Approved" : "Rejected";
  audit(req, approve ? "Approve" : "Reject", ap.type + ": " + ap.title + (ap.note ? " — " + ap.note : ""));
  res.json(ap);
});
app.get("/api/audit", requireRole("Admin"), (req, res) => res.json(paginate(req, searchFilter(S.audit, req.query.q, ["user", "action", "detail"]))));

/* ---------------- reports ---------------- */
function reportRows(type, req) {
  if (type === "daily-sales") {
    const rows = [];
    for (let d = 29; d >= 0; d--) {
      const ds = dayStr(addDays(now(), -d));
      const invs = S.invoices.filter((i) => i.status === "Approved" && dayStr(i.date) === ds);
      rows.push({ date: ds, invoices: invs.length, sales: r2(invs.reduce((a, i) => a + i.total, 0)), collected: r2(invs.reduce((a, i) => a + i.paid, 0)), due: r2(invs.reduce((a, i) => a + i.due, 0)) });
    }
    return { title: "Daily Sales (last 30 days)", columns: ["date", "invoices", "sales", "collected", "due"], rows };
  }
  if (type === "stock-valuation") {
    const rows = S.products.map((p) => ({ product: p.name, sku: p.sku, category: p.category, dhaka: p.stock[1] || 0, chattogram: p.stock[2] || 0, khulna: p.stock[3] || 0, total: totalStock(p), costPrice: p.costPrice, value: r2(totalStock(p) * p.costPrice) }));
    return { title: "Stock Valuation", columns: ["product", "sku", "category", "dhaka", "chattogram", "khulna", "total", "costPrice", "value"], rows, total: r2(rows.reduce((a, r) => a + r.value, 0)) };
  }
  if (type === "customer-due") {
    const rows = S.customers.filter((c) => c.due > 0).map((c) => ({ customer: c.name, phone: c.phone, creditLimit: c.creditLimit, due: c.due })).sort((a, b) => b.due - a.due);
    return { title: "Customer Due", columns: ["customer", "phone", "creditLimit", "due"], rows, total: r2(rows.reduce((a, r) => a + r.due, 0)) };
  }
  if (type === "supplier-due") {
    const rows = S.suppliers.filter((s) => s.due > 0).map((s) => ({ supplier: s.name, phone: s.phone, due: s.due })).sort((a, b) => b.due - a.due);
    return { title: "Supplier Due", columns: ["supplier", "phone", "due"], rows, total: r2(rows.reduce((a, r) => a + r.due, 0)) };
  }
  if (type === "pl") {
    const pl = profitLoss(req.query.from, req.query.to);
    const rows = [
      { item: "Sales (excl. VAT)", amount: pl.sales }, { item: "Less: Sales Returns", amount: -pl.returns },
      { item: "Less: Cost of Goods Sold", amount: -pl.cogs }, { item: "Gross Profit", amount: pl.grossProfit },
      { item: "Less: Operating Expenses", amount: -pl.expenses }, { item: "Add: Other Income", amount: pl.otherIncome },
      { item: "Net Profit", amount: pl.netProfit },
    ];
    return { title: "Profit & Loss", columns: ["item", "amount"], rows, total: pl.netProfit };
  }
  return null;
}
app.get("/api/reports/:type", (req, res) => {
  const rep = reportRows(req.params.type, req);
  if (!rep) return res.status(404).json({ error: "Unknown report" });
  if (req.query.format === "csv") {
    const esc = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
    const csv = [rep.columns.join(","), ...rep.rows.map((r) => rep.columns.map((c) => esc(r[c])).join(","))].join("\n");
    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", 'attachment; filename="bazarerp-' + req.params.type + '.csv"');
    return res.send(csv);
  }
  res.json(rep);
});

app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(path.join(__dirname, "public", "index.html"));
});
app.use((req, res) => res.status(404).json({ error: "Not found" }));

if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log("BazarERP running at http://localhost:" + port));
}
module.exports = app;
