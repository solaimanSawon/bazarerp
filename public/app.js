"use strict";
/* BazarERP SPA */
const $ = (s, el=document) => el.querySelector(s);
const $$ = (s, el=document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt = (n) => "৳" + Number(n||0).toLocaleString("en-IN",{maximumFractionDigits:0});
const fmt2 = (n) => "৳" + Number(n||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
const dstr = (d) => new Date(d).toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"});
let token = localStorage.getItem("bazarerp_token") || "";
let user = JSON.parse(localStorage.getItem("bazarerp_user") || "null");
let meta = null, charts = [], currentView = "dashboard";

async function api(path, opts={}) {
  const res = await fetch(path, { method: opts.method||"GET",
    headers: { "Content-Type":"application/json", ...(token?{Authorization:"Bearer "+token}:{}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await res.json().catch(()=>({}));
  if (!res.ok) throw new Error(data.error || ("Request failed ("+res.status+")"));
  return data;
}
function toast(msg){ const t=$("#toast"); t.textContent=msg; t.classList.remove("hidden"); setTimeout(()=>t.classList.add("hidden"),3400); }
function can(...roles){ return user && roles.includes(user.role); }
function tagFor(status){
  const s=String(status||"");
  const cls = /approved|received|completed|present|active|ok/i.test(s)?"ok":/pending|late|low/i.test(s)?"warn":/rejected|absent/i.test(s)?"bad":"";
  return `<span class="tag ${cls}">${esc(s)}</span>`;
}
function table(headers, rows, empty="No records found"){
  if(!rows.length) return `<p class="muted">${empty}</p>`;
  return `<div class="table-wrap"><table><thead><tr>${headers.map(h=>`<th class="${h.num?"num":""}">${esc(h.label||h)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}
function openModal(html, wide=false){ const m=$("#modal"); m.className="modal"+(wide?" wide":""); m.innerHTML=html; $("#modalWrap").classList.remove("hidden"); }
function closeModal(){ $("#modalWrap").classList.add("hidden"); $("#modal").innerHTML=""; }
$("#modalWrap").addEventListener("click", e=>{ if(e.target.id==="modalWrap") closeModal(); });
function formModal(title, fields, values, onSubmit, wide=false){
  openModal(`<h3>${esc(title)}</h3><form id="modalForm"><div class="form-grid">${fields.map(f=>{
    const v = values[f.name] ?? f.default ?? "";
    if(f.type==="select") return `<label class="${f.full?"full":""}">${esc(f.label)}<select name="${f.name}">${f.options.map(o=>`<option value="${esc(o.value)}" ${String(o.value)===String(v)?"selected":""}>${esc(o.label)}</option>`).join("")}</select></label>`;
    if(f.type==="textarea") return `<label class="full">${esc(f.label)}<textarea name="${f.name}" rows="2">${esc(v)}</textarea></label>`;
    return `<label class="${f.full?"full":""}">${esc(f.label)}<input name="${f.name}" type="${f.type||"text"}" value="${esc(v)}" ${f.required?"required":""} ${f.step?`step="${f.step}"`:""}></label>`;
  }).join("")}</div><p class="error" id="formError"></p>
  <div class="modal-foot"><button type="button" class="btn" onclick="closeModal()">Cancel</button>
  <button class="btn primary" type="submit">Save</button></div></form>`, wide);
  $("#modalForm").addEventListener("submit", async e=>{
    e.preventDefault();
    const fd=new FormData(e.target), out={};
    fields.forEach(f=>{ let v=fd.get(f.name); if(f.type==="number") v=Number(v); out[f.name]=v; });
    try{ await onSubmit(out); closeModal(); }catch(err){ $("#formError").textContent=err.message; }
  });
}
async function confirmAction(msg, fn){ if(!confirm(msg)) return; try{ await fn(); }catch(e){ toast(e.message); } }

/* ---------- auth ---------- */
$$("[data-fill]").forEach(b=>b.addEventListener("click",()=>{ const [e,p]=b.dataset.fill.split("|"); $("#loginEmail").value=e; $("#loginPassword").value=p; }));
$("#loginForm").addEventListener("submit", async e=>{
  e.preventDefault(); $("#loginError").textContent="";
  try{
    const data=await api("/api/login",{method:"POST",body:{email:$("#loginEmail").value,password:$("#loginPassword").value}});
    token=data.token; user=data.user;
    localStorage.setItem("bazarerp_token",token); localStorage.setItem("bazarerp_user",JSON.stringify(user));
    await enterApp();
  }catch(err){ $("#loginError").textContent=err.message; }
});
$("#logoutBtn").addEventListener("click",()=>{ token="";user=null;localStorage.removeItem("bazarerp_token");localStorage.removeItem("bazarerp_user");
  $("#appView").classList.add("hidden"); $("#loginView").classList.remove("hidden"); });
$("#menuBtn").addEventListener("click",()=>$("#sidebar").classList.toggle("open"));
$("#themeBtn").addEventListener("click",()=>{ document.body.classList.toggle("dark"); localStorage.setItem("bazarerp_theme",document.body.classList.contains("dark")?"dark":"light"); });
if(localStorage.getItem("bazarerp_theme")==="dark") document.body.classList.add("dark");
$("#resetBtn").addEventListener("click",()=>confirmAction("Reset all demo data to the original seed?",async()=>{
  await api("/api/reset",{method:"POST",body:{}}); meta=await api("/api/meta"); toast("Demo data reset"); show(currentView);
}));

const NAV=[
 ["dashboard","▦","Dashboard"],["products","▤","Products"],["stock","▥","Inventory"],
 ["purchase","⇥","Purchase"],["sales","⇤","Sales & Invoices"],["parties","☰","Customers & Suppliers"],
 ["accounts","৳","Accounts"],["hr","♟","HR & Attendance"],["approvals","✓","Approvals"],
 ["reports","▧","Reports"],["audit","≣","Audit Log"],["settings","⚙","Settings / Setup"],
];
function renderNav(pending=0){
  $("#nav").innerHTML=NAV.filter(([id])=>id!=="audit"||can("Admin")).map(([id,ic,label])=>
    `<button class="nav-item ${currentView===id?"active":""}" data-view="${id}"><span>${ic}</span>${label}${id==="approvals"&&pending?`<span class="cnt">${pending}</span>`:""}</button>`).join("");
  $$("#nav .nav-item").forEach(b=>b.addEventListener("click",()=>{ $("#sidebar").classList.remove("open"); show(b.dataset.view); }));
  const badge=$("#approvalBadge");
  if(pending&&can("Admin","Manager")){ badge.textContent=pending+" pending approval"+(pending>1?"s":""); badge.classList.remove("hidden"); }
  else badge.classList.add("hidden");
}
async function enterApp(){
  $("#loginView").classList.add("hidden"); $("#appView").classList.remove("hidden");
  $("#userName").textContent=user.name; $("#userRole").textContent=user.role;
  meta=await api("/api/meta");
  await show("dashboard");
}
async function show(view){
  currentView=view;
  charts.forEach(c=>c.destroy()); charts=[];
  const item=NAV.find(n=>n[0]===view); $("#pageTitle").textContent=item?item[2]:view;
  renderNav();
  $("#content").innerHTML=`<p class="muted">Loading…</p>`;
  try{ await VIEWS[view](); }
  catch(e){ $("#content").innerHTML=`<div class="card"><h3>Something went wrong</h3><p class="error">${esc(e.message)}</p></div>`; }
  // refresh approval count quietly
  api("/api/approvals?status=Pending&limit=1").then(d=>renderNav(d.total)).catch(()=>{});
}
const branchName=id=>(meta.branches.find(b=>b.id===Number(id))||{}).name||("-");
const branchOpts=()=>meta.branches.map(b=>({value:b.id,label:b.name}));

/* ---------- dashboard ---------- */
async function viewDashboard(){
  const d=await api("/api/dashboard?days=30");
  const k=d.kpi;
  $("#content").innerHTML=`
  <div class="grid kpis">
    ${[["Today's Sales",fmt(k.todaySales),k.totalInvoices+" invoices total"],["This Month Sales",fmt(k.monthSales),"Approved invoices"],
       ["Customer Due",fmt(k.totalDue),"Receivable"],["Supplier Due",fmt(k.supplierDue),"Payable"],
       ["Low Stock Items",k.lowStockCount,"Need reorder"],["Stock Value",fmt(k.stockValue),"At cost price"],
       ["Pending Approvals",k.pendingApprovals,can("Admin","Manager")?"Waiting for your decision":"Waiting for manager"]]
      .map(x=>`<div class="card kpi"><small>${x[0]}</small><div class="val">${x[1]}</div><div class="sub">${x[2]}</div></div>`).join("")}
  </div>
  <div class="grid cols2" style="margin-top:1rem">
    <div class="card"><div class="toolbar"><h3 style="margin:0">Sales Trend</h3><div class="spacer"></div>
      <select id="daysSel"><option value="7">Last 7 days</option><option value="30" selected>Last 30 days</option></select></div>
      <canvas id="salesChart" class="chart"></canvas></div>
    <div class="card"><h3>Branch Comparison</h3><canvas id="branchChart" class="chart"></canvas></div>
  </div>
  <div class="grid cols3" style="margin-top:1rem">
    <div class="card"><h3>Top Products</h3>${table(["Product",{label:"Qty",num:1},{label:"Amount",num:1}],
      d.topProducts.map(p=>`<tr><td>${esc(p.name)}</td><td class="num">${p.qty}</td><td class="num">${fmt(p.amount)}</td></tr>`))}</div>
    <div class="card"><h3>Low-Stock Alerts</h3>${table(["Product",{label:"Stock",num:1}],
      d.lowStock.map(p=>`<tr><td>${esc(p.name)}<br><small class="muted">${esc(p.sku)}</small></td><td class="num">${tagFor("Low")} ${p.stock}</td></tr>`),"No low-stock items")}</div>
    <div class="card"><h3>Pending Approvals</h3>${d.pendingApprovals.length?d.pendingApprovals.map(a=>
      `<p>${tagFor(a.type)} ${esc(a.title)}<br><small class="muted">by ${esc(a.requestedBy)} · ${fmt(a.amount)}</small></p>`).join(""):`<p class="muted">Nothing waiting.</p>`}
      ${can("Admin","Manager")?`<button class="btn small primary" onclick="show('approvals')">Review approvals</button>`:""}</div>
  </div>
  <div class="card" style="margin-top:1rem"><h3>Recent Invoices</h3>${table(["Invoice","Date","Customer","Branch",{label:"Total",num:1},{label:"Due",num:1},"Status"],
    d.recentInvoices.map(i=>`<tr><td><strong>${i.no}</strong></td><td>${dstr(i.date)}</td><td>${esc(i.customerName)}</td><td>${esc(branchName(i.branchId))}</td><td class="num">${fmt(i.total)}</td><td class="num">${fmt(i.due)}</td><td>${tagFor(i.status)}</td></tr>`))}</div>`;
  const draw=(series)=>{
    charts.push(new Chart($("#salesChart"),{type:"line",data:{labels:series.map(s=>s.date.slice(5)),
      datasets:[{label:"Sales (৳)",data:series.map(s=>s.sales),borderColor:"#3f6b6b",backgroundColor:"rgba(63,107,107,.15)",fill:true,tension:.35,pointRadius:2}]},
      options:{plugins:{legend:{display:false}},scales:{y:{ticks:{callback:v=>"৳"+(v/1000)+"k"}}}}}));
  };
  draw(d.series);
  charts.push(new Chart($("#branchChart"),{type:"bar",data:{labels:d.branchSales.map(b=>b.code),
    datasets:[{label:"Sales (৳)",data:d.branchSales.map(b=>b.sales),backgroundColor:["#3f6b6b","#5b7a94","#8a7a5b"]}]},
    options:{plugins:{legend:{display:false}},scales:{y:{ticks:{callback:v=>"৳"+(v/100000)+"L"}}}}}));
  $("#daysSel").addEventListener("change",async e=>{
    const nd=await api("/api/dashboard?days="+e.target.value);
    charts[0].destroy(); charts.splice(0,1); draw(nd.series);
  });
}

/* ---------- generic list view ---------- */
async function listView(cfg){
  $("#content").innerHTML=`<div class="card">
    <div class="toolbar"><input type="search" id="q" placeholder="Search…"><div class="spacer"></div>
    ${cfg.extraToolbar||""}${cfg.addLabel?`<button class="btn primary" id="addBtn">+ ${cfg.addLabel}</button>`:""}</div>
    <div id="listBody"><p class="muted">Loading…</p></div>
    <div class="toolbar" style="margin-top:1rem"><button class="btn small" id="prevBtn">← Prev</button>
    <span class="muted" id="pageInfo"></span><button class="btn small" id="nextBtn">Next →</button></div></div>`;
  let page=1; const limit=cfg.limit||15;
  async function load(){
    const q=$("#q").value.trim();
    const data=await api(cfg.endpoint+"?page="+page+"&limit="+limit+(q?"&q="+encodeURIComponent(q):"")+(cfg.query?cfg.query():""));
    $("#listBody").innerHTML=table(cfg.headers, data.data.map(r=>cfg.row(r, load)));
    $("#pageInfo").textContent="Page "+data.page+" · "+data.total+" records";
    $("#prevBtn").disabled=page<=1; $("#nextBtn").disabled=page*limit>=data.total;
    if(cfg.afterLoad) cfg.afterLoad(data);
  }
  let t; $("#q").addEventListener("input",()=>{ clearTimeout(t); t=setTimeout(()=>{page=1;load();},300); });
  $("#prevBtn").onclick=()=>{ if(page>1){page--;load();} };
  $("#nextBtn").onclick=()=>{ page++;load(); };
  if(cfg.addLabel) $("#addBtn").onclick=()=>cfg.onAdd(load);
  if(cfg.bindToolbar) cfg.bindToolbar(load);
  await load();
  return load;
}
function crudActions(endpoint, item, fields, reload, label="item"){
  return `<div class="row-actions">
    <button class="btn small" data-edit="${item.id}">Edit</button>
    ${can("Admin","Manager")?`<button class="btn small danger" data-del="${item.id}">Delete</button>`:""}</div>`;
}
function bindCrud(endpoint, getItem, fields, reload, title){
  $$("[data-edit]").forEach(b=>b.onclick=()=>{ const it=getItem(Number(b.dataset.edit));
    formModal("Edit "+title, fields, it, async out=>{ await api(endpoint+"/"+it.id,{method:"PUT",body:out}); toast(title+" updated"); reload(); }); });
  $$("[data-del]").forEach(b=>b.onclick=()=>confirmAction("Delete this "+title.toLowerCase()+"?",async()=>{
    await api(endpoint+"/"+b.dataset.del,{method:"DELETE"}); toast(title+" deleted"); reload(); }));
}

/* ---------- products ---------- */
async function viewProducts(){
  let cache=[];
  const fields=[
    {name:"name",label:"Product name",full:true,required:true},
    {name:"category",label:"Category",type:"select",options:meta.categories.map(c=>({value:c.name,label:c.name}))},
    {name:"brand",label:"Brand"},{name:"unit",label:"Unit",default:"pcs"},
    {name:"sku",label:"SKU"},{name:"barcode",label:"Barcode"},
    {name:"costPrice",label:"Cost price (৳)",type:"number",step:"any"},
    {name:"salePrice",label:"Sale price (৳)",type:"number",step:"any"},
    {name:"lowStockAt",label:"Low-stock alert at",type:"number"}];
  await listView({ endpoint:"/api/products", addLabel:"Add Product",
    headers:["Product","Category / Brand","SKU · Barcode",{label:"Cost",num:1},{label:"Sale",num:1},{label:"Stock",num:1},"Actions"],
    row:p=>`<tr><td><strong>${esc(p.name)}</strong></td><td>${esc(p.category)}<br><small class="muted">${esc(p.brand)}</small></td>
      <td>${esc(p.sku)}<br><small class="muted">${esc(p.barcode)}</small></td><td class="num">${fmt(p.costPrice)}</td>
      <td class="num">${fmt(p.salePrice)}</td><td class="num">${p.totalStock} ${esc(p.unit)} ${p.totalStock<=p.lowStockAt?tagFor("Low"):""}</td>
      <td>${crudActions("/api/products",p,fields)}</td></tr>`,
    onAdd:reload=>formModal("Add Product",fields,{},async out=>{ await api("/api/products",{method:"POST",body:out}); toast("Product added"); meta=await api("/api/meta"); reload(); }),
    afterLoad:data=>{ cache=data.data; bindCrud("/api/products",id=>cache.find(x=>x.id===id),fields,()=>show("products"),"Product"); },
  });
}

/* ---------- inventory / stock ---------- */
async function viewStock(){
  const load=await listView({ endpoint:"/api/stock",
    extraToolbar:`<label style="margin:0"><input type="checkbox" id="lowOnly" style="width:auto"> Low stock only</label>
      ${can("Admin","Manager")?`<button class="btn" id="adjustBtn">Adjust Stock</button>`:""}
      <button class="btn" id="transferBtn">Transfer Stock</button>`,
    query:()=>($("#lowOnly")&&$("#lowOnly").checked?"&low=1":""),
    headers:["Product","Category","Dhaka","Chattogram","Khulna",{label:"Total",num:1},{label:"Value",num:1},"Status"],
    row:p=>`<tr><td><strong>${esc(p.name)}</strong><br><small class="muted">${esc(p.sku)} · ${esc(p.barcode)}</small></td>
      <td>${esc(p.category)}</td><td>${p.branchStock[1]||0}</td><td>${p.branchStock[2]||0}</td><td>${p.branchStock[3]||0}</td>
      <td class="num"><strong>${p.totalStock}</strong></td><td class="num">${fmt(p.value)}</td><td>${tagFor(p.status)}</td></tr>`,
    bindToolbar:reload=>{
      $("#lowOnly").onchange=reload;
      const prodOpts=meta.products.map(p=>({value:p.id,label:p.name+" ("+p.sku+")"}));
      if($("#adjustBtn")) $("#adjustBtn").onclick=()=>formModal("Stock Adjustment",[
        {name:"productId",label:"Product",type:"select",options:prodOpts,full:true},
        {name:"branchId",label:"Branch",type:"select",options:branchOpts()},
        {name:"qty",label:"Quantity (+ add / − remove)",type:"number"},
        {name:"reason",label:"Reason",full:true}],{},async out=>{
          await api("/api/stock/adjust",{method:"POST",body:out}); toast("Stock adjusted"); reload(); });
      $("#transferBtn").onclick=()=>formModal("Stock Transfer (needs manager approval)",[
        {name:"productId",label:"Product",type:"select",options:prodOpts,full:true},
        {name:"fromBranchId",label:"From branch",type:"select",options:branchOpts()},
        {name:"toBranchId",label:"To branch",type:"select",options:branchOpts()},
        {name:"qty",label:"Quantity",type:"number"}],{toBranchId:2},async out=>{
          await api("/api/transfers",{method:"POST",body:out}); toast("Transfer requested — pending approval"); reload(); });
    }});
  const tr=await api("/api/transfers?limit=10");
  $("#content").insertAdjacentHTML("beforeend",`<div class="card" style="margin-top:1rem"><h3>Recent Transfers</h3>
    ${table(["Transfer","Date","Product","Route",{label:"Qty",num:1},"Status","By"],
    tr.data.map(t=>`<tr><td><strong>${t.no}</strong></td><td>${dstr(t.date)}</td><td>${esc(t.productName)}</td>
      <td>${esc(branchName(t.fromBranchId))} → ${esc(branchName(t.toBranchId))}</td><td class="num">${t.qty}</td><td>${tagFor(t.status)}</td><td>${esc(t.createdBy)}</td></tr>`),"No transfers yet")}</div>`);
}

/* ---------- item lines editor (purchase / sales) ---------- */
function itemLinesEditor(priceKey){
  const opts=meta.products.map(p=>`<option value="${p.id}" data-price="${p[priceKey]}">${esc(p.name)} — ${fmt(p[priceKey])}</option>`).join("");
  return { html:`<div id="lines"></div><button type="button" class="btn small" id="addLine">+ Add item</button>
    <p style="text-align:right"><strong>Subtotal: <span id="lineTotal">৳0</span></strong></p>`,
    bind(){
      const add=()=>{
        const row=document.createElement("div"); row.className="item-row";
        row.innerHTML=`<select class="li-prod">${opts}</select><input class="li-qty" type="number" value="1" min="1">
          <input class="li-price" type="number" step="any"><span class="li-amt num">৳0</span>
          <button type="button" class="btn small danger">✕</button>`;
        $("#lines").appendChild(row);
        const sync=()=>{ const sel=row.querySelector(".li-prod");
          if(!row.querySelector(".li-price").value) row.querySelector(".li-price").value=sel.selectedOptions[0].dataset.price;
          const amt=(Number(row.querySelector(".li-qty").value)||0)*(Number(row.querySelector(".li-price").value)||0);
          row.querySelector(".li-amt").textContent=fmt(amt);
          $("#lineTotal").textContent=fmt($$(".li-amt").reduce((a,el)=>a+Number(el.textContent.replace(/[^0-9.]/g,"")),0)); };
        row.querySelector(".li-prod").onchange=()=>{ row.querySelector(".li-price").value=""; sync(); };
        row.querySelector(".li-qty").oninput=sync; row.querySelector(".li-price").oninput=sync;
        row.querySelector("button").onclick=()=>{ row.remove(); sync(); };
        sync();
      };
      $("#addLine").onclick=add; add();
    },
    read(){ return $$("#lines .item-row").map(r=>({ productId:Number(r.querySelector(".li-prod").value),
      qty:Number(r.querySelector(".li-qty").value), price:Number(r.querySelector(".li-price").value) })); }
  };
}

/* ---------- purchase ---------- */
async function viewPurchase(){
  await listView({ endpoint:"/api/purchases", addLabel:"New Purchase Order",
    headers:["PO","Date","Supplier","Branch",{label:"Total",num:1},{label:"Due",num:1},"Status","Actions"],
    row:p=>`<tr><td><strong>${p.no}</strong></td><td>${dstr(p.date)}</td><td>${esc(p.supplierName)}</td><td>${esc(branchName(p.branchId))}</td>
      <td class="num">${fmt(p.total)}</td><td class="num">${fmt(p.due)}</td><td>${tagFor(p.status)}</td>
      <td><div class="row-actions">
        ${p.status==="Approved"?`<button class="btn small primary" data-receive="${p.id}">Receive (GRN)</button>`:""}
        ${p.due>0?`<button class="btn small" data-paypo="${p.id}" data-due="${p.due}">Pay</button>`:""}
      </div></td></tr>`,
    onAdd:reload=>{
      const ed=itemLinesEditor("costPrice");
      openModal(`<h3>New Purchase Order</h3><p class="muted small">Orders above ৳3,00,000 need manager approval before receiving.</p>
        <form id="poForm"><div class="form-grid">
        <label>Supplier<select name="supplierId">${meta.suppliers.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join("")}</select></label>
        <label>Branch<select name="branchId">${branchOpts().map(o=>`<option value="${o.value}">${esc(o.label)}</option>`).join("")}</select></label>
        </div><h4>Items</h4>${ed.html}<p class="error" id="formError"></p>
        <div class="modal-foot"><button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button class="btn primary">Create PO</button></div></form>`,true);
      ed.bind();
      $("#poForm").onsubmit=async e=>{ e.preventDefault(); const fd=new FormData(e.target);
        try{ const po=await api("/api/purchases",{method:"POST",body:{supplierId:Number(fd.get("supplierId")),branchId:Number(fd.get("branchId")),items:ed.read()}});
          closeModal(); toast(po.no+" created ("+po.status+")"); reload();
        }catch(err){ $("#formError").textContent=err.message; } };
    },
    afterLoad:()=>{
      $$("[data-receive]").forEach(b=>b.onclick=()=>confirmAction("Receive goods into stock?",async()=>{
        await api("/api/purchases/"+b.dataset.receive+"/receive",{method:"POST",body:{}}); toast("Goods received, stock updated"); show("purchase"); }));
      $$("[data-paypo]").forEach(b=>b.onclick=()=>payModal("Pay supplier (due "+fmt(b.dataset.due)+")",async(amount,accountId)=>{
        await api("/api/purchases/"+b.dataset.paypo+"/pay",{method:"POST",body:{amount,accountId}}); toast("Payment recorded"); show("purchase"); }));
    }});
}
function payModal(title, onPay){
  formModal(title,[{name:"amount",label:"Amount (৳)",type:"number",step:"any",required:true},
    {name:"accountId",label:"Account",type:"select",options:meta.accounts.map(a=>({value:a.id,label:a.name}))}],{},
    async out=>onPay(out.amount,out.accountId));
}

/* ---------- sales ---------- */
async function viewSales(){
  await listView({ endpoint:"/api/invoices", addLabel:"New Invoice",
    headers:["Invoice","Date","Customer","Branch",{label:"Total",num:1},{label:"Paid",num:1},{label:"Due",num:1},"Status","Actions"],
    row:i=>`<tr><td><strong>${i.no}</strong></td><td>${dstr(i.date)}</td><td>${esc(i.customerName)}</td><td>${esc(branchName(i.branchId))}</td>
      <td class="num">${fmt(i.total)}</td><td class="num">${fmt(i.paid)}</td><td class="num">${fmt(i.due)}</td><td>${tagFor(i.status)}</td>
      <td><div class="row-actions">
        <button class="btn small" data-print="${i.id}">Print</button>
        ${i.status==="Approved"&&i.due>0?`<button class="btn small primary" data-payinv="${i.id}" data-due="${i.due}">Receive Payment</button>`:""}
        ${i.status==="Approved"?`<button class="btn small" data-return="${i.id}">Return</button>`:""}
      </div></td></tr>`,
    onAdd:reload=>{
      const ed=itemLinesEditor("salePrice");
      openModal(`<h3>New Sales Invoice</h3><p class="muted small">Discount above 10% needs manager approval; stock is deducted after approval.</p>
        <form id="invForm"><div class="form-grid">
        <label>Customer<select name="customerId">${meta.customers.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select></label>
        <label>Branch<select name="branchId">${branchOpts().map(o=>`<option value="${o.value}">${esc(o.label)}</option>`).join("")}</select></label>
        <label>Discount %<input name="discountPct" type="number" step="any" value="0"></label>
        <label>VAT %<input name="vatRate" type="number" step="any" value="5"></label>
        <label>Paid now (৳)<input name="paid" type="number" step="any" value="0"></label>
        </div><h4>Items</h4>${ed.html}<p class="error" id="formError"></p>
        <div class="modal-foot"><button type="button" class="btn" onclick="closeModal()">Cancel</button>
        <button class="btn primary">Create Invoice</button></div></form>`,true);
      ed.bind();
      $("#invForm").onsubmit=async e=>{ e.preventDefault(); const fd=new FormData(e.target);
        try{ const inv=await api("/api/invoices",{method:"POST",body:{customerId:Number(fd.get("customerId")),branchId:Number(fd.get("branchId")),
            discountPct:Number(fd.get("discountPct")),vatRate:Number(fd.get("vatRate")),paid:Number(fd.get("paid")),items:ed.read()}});
          closeModal(); toast(inv.no+" created ("+inv.status+"), total "+fmt(inv.total)); reload();
        }catch(err){ $("#formError").textContent=err.message; } };
    },
    afterLoad:()=>{
      $$("[data-print]").forEach(b=>b.onclick=()=>printInvoice(Number(b.dataset.print)));
      $$("[data-payinv]").forEach(b=>b.onclick=()=>payModal("Receive payment (due "+fmt(b.dataset.due)+")",async(amount,accountId)=>{
        await api("/api/invoices/"+b.dataset.payinv+"/pay",{method:"POST",body:{amount,accountId}}); toast("Payment received"); show("sales"); }));
      $$("[data-return]").forEach(b=>b.onclick=async()=>{
        const inv=await api("/api/invoices/"+b.dataset.return);
        openModal(`<h3>Sales Return — ${inv.no}</h3><form id="retForm">
          ${inv.items.map(it=>`<label>${esc(it.name)} (sold ${it.qty})<input type="number" min="0" max="${it.qty}" value="0" data-ret="${it.productId}"></label>`).join("")}
          <p class="error" id="formError"></p><div class="modal-foot"><button type="button" class="btn" onclick="closeModal()">Cancel</button>
          <button class="btn primary">Process Return</button></div></form>`);
        $("#retForm").onsubmit=async e=>{ e.preventDefault();
          const items=$$("[data-ret]").map(el=>({productId:Number(el.dataset.ret),qty:Number(el.value)})).filter(x=>x.qty>0);
          try{ const r=await api("/api/invoices/"+inv.id+"/return",{method:"POST",body:{items}});
            closeModal(); toast("Return processed, credit "+fmt(r.return.credit)); show("sales");
          }catch(err){ $("#formError").textContent=err.message; } };
      });
    }});
}
async function printInvoice(id){
  const inv=await api("/api/invoices/"+id);
  $("#printArea").innerHTML=`
    <div class="inv-head"><div><h1 style="margin:0">BazarERP Trading Ltd.</h1><p>Motijheel, Dhaka · 02-9512345<br>BIN: 001234567-0101</p></div>
    <div style="text-align:right"><h2 style="margin:0">INVOICE</h2><p>${inv.no}<br>${dstr(inv.date)}<br>${esc(branchName(inv.branchId))}</p></div></div>
    <p><strong>Bill to:</strong> ${esc(inv.customerName)}<br>${esc(inv.customer?inv.customer.address:"")} · ${esc(inv.customer?inv.customer.phone:"")}</p>
    <table><thead><tr><th>#</th><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead><tbody>
    ${inv.items.map((it,ix)=>`<tr><td>${ix+1}</td><td>${esc(it.name)}</td><td>${it.qty}</td><td>${fmt2(it.price)}</td><td>${fmt2(it.amount)}</td></tr>`).join("")}
    </tbody></table>
    <table style="width:320px;margin-left:auto;margin-top:12px">
      <tr><td>Subtotal</td><td style="text-align:right">${fmt2(inv.subtotal)}</td></tr>
      <tr><td>Discount (${inv.discountPct}%)</td><td style="text-align:right">− ${fmt2(inv.discount)}</td></tr>
      <tr><td>VAT (${inv.vatRate}%)</td><td style="text-align:right">${fmt2(inv.vat)}</td></tr>
      <tr><td><strong>Total</strong></td><td style="text-align:right"><strong>${fmt2(inv.total)}</strong></td></tr>
      <tr><td>Paid</td><td style="text-align:right">${fmt2(inv.paid)}</td></tr>
      <tr><td><strong>Due</strong></td><td style="text-align:right"><strong>${fmt2(inv.due)}</strong></td></tr>
    </table>
    <p style="margin-top:40px">Prepared by: ${esc(inv.createdBy)} &nbsp;&nbsp;|&nbsp;&nbsp; Authorised signature: ______________</p>
    <p><small>Thank you for your business. Goods once sold can be returned within 7 days with this invoice.</small></p>`;
  window.print();
}

/* ---------- customers & suppliers ---------- */
async function viewParties(){
  $("#content").innerHTML=`<div class="grid cols2">
    <div class="card"><div class="toolbar"><h3 style="margin:0">Customers</h3><div class="spacer"></div>
      <button class="btn primary small" id="addCust">+ Customer</button></div><div id="custBody"></div></div>
    <div class="card"><div class="toolbar"><h3 style="margin:0">Suppliers</h3><div class="spacer"></div>
      <button class="btn primary small" id="addSup">+ Supplier</button></div><div id="supBody"></div></div></div>`;
  const [cust,sup]=await Promise.all([api("/api/customers?limit=50"),api("/api/suppliers?limit=50")]);
  $("#custBody").innerHTML=table(["Customer","Phone",{label:"Due",num:1},""],
    cust.data.map(c=>`<tr><td><strong>${esc(c.name)}</strong><br><small class="muted">${esc(c.address||"")}</small></td><td>${esc(c.phone||"-")}</td>
      <td class="num">${fmt(c.due)}</td><td><button class="btn small" data-ledger="customer:${c.id}">Ledger</button></td></tr>`));
  $("#supBody").innerHTML=table(["Supplier","Phone",{label:"Due",num:1},""],
    sup.data.map(s=>`<tr><td><strong>${esc(s.name)}</strong><br><small class="muted">${esc(s.address||"")}</small></td><td>${esc(s.phone||"-")}</td>
      <td class="num">${fmt(s.due)}</td><td><button class="btn small" data-ledger="supplier:${s.id}">Ledger</button></td></tr>`));
  $$("[data-ledger]").forEach(b=>b.onclick=async()=>{
    const [type,id]=b.dataset.ledger.split(":");
    const d=await api("/api/ledger/"+type+"/"+id);
    openModal(`<h3>${esc(d.party.name)} — Ledger</h3><p class="muted">Current due: <strong>${fmt(d.party.due)}</strong></p>
      ${table(["Date","Ref","Note",{label:"Debit",num:1},{label:"Credit",num:1}],
      d.entries.map(e=>`<tr><td>${dstr(e.date)}</td><td>${esc(e.ref)}</td><td>${esc(e.note)}</td>
        <td class="num">${e.debit?fmt(e.debit):"-"}</td><td class="num">${e.credit?fmt(e.credit):"-"}</td></tr>`),"No ledger entries yet in this session")}
      <div class="modal-foot"><button class="btn" onclick="closeModal()">Close</button></div>`,true);
  });
  $("#addCust").onclick=()=>formModal("Add Customer",[
    {name:"name",label:"Name",full:true,required:true},{name:"contact",label:"Contact person"},{name:"phone",label:"Phone"},
    {name:"address",label:"Address",full:true},{name:"creditLimit",label:"Credit limit (৳)",type:"number"}],{},async out=>{
      await api("/api/customers",{method:"POST",body:out}); toast("Customer added"); meta=await api("/api/meta"); show("parties"); });
  $("#addSup").onclick=()=>formModal("Add Supplier",[
    {name:"name",label:"Name",full:true,required:true},{name:"contact",label:"Contact person"},{name:"phone",label:"Phone"},
    {name:"address",label:"Address",full:true},{name:"email",label:"Email"}],{},async out=>{
      await api("/api/suppliers",{method:"POST",body:out}); toast("Supplier added"); meta=await api("/api/meta"); show("parties"); });
}

/* ---------- accounts ---------- */
async function viewAccounts(){
  const [sum,pl,aging]=await Promise.all([api("/api/accounts/summary"),api("/api/pl"),api("/api/due-aging")]);
  const maxAge=Math.max(1,...Object.values(aging));
  $("#content").innerHTML=`
  <div class="grid kpis">
    ${sum.accounts.map(a=>`<div class="card kpi"><small>${esc(a.type)}</small><div class="val">${fmt(a.balance)}</div><div class="sub">${esc(a.name)}</div></div>`).join("")}
    <div class="card kpi"><small>Today In</small><div class="val">${fmt(sum.todayIncome)}</div><div class="sub">Income + collections</div></div>
    <div class="card kpi"><small>Today Out</small><div class="val">${fmt(sum.todayExpense)}</div><div class="sub">Expenses + supplier payments</div></div>
  </div>
  <div class="grid cols2" style="margin-top:1rem">
    <div class="card"><h3>Profit &amp; Loss (all time)</h3>
      ${table(["Item",{label:"Amount",num:1}],[
        ["Sales (excl. VAT)",pl.sales],["Less: Sales returns",-pl.returns],["Less: Cost of goods sold",-pl.cogs],
        ["<strong>Gross profit</strong>",pl.grossProfit],["Less: Operating expenses",-pl.expenses],
        ["Add: Other income",pl.otherIncome],["<strong>Net profit</strong>",pl.netProfit],
      ].map(r=>`<tr><td>${r[0]}</td><td class="num">${fmt(r[1])}</td></tr>`))}
      <p class="muted small">Based on ${pl.invoiceCount} approved invoices.</p></div>
    <div class="card"><h3>Customer Due Aging</h3>
      ${Object.entries(aging).map(([k,v])=>`<p style="margin:.4rem 0">${k} — <strong>${fmt(v)}</strong></p>
        <div class="progress"><i style="width:${Math.round(v/maxAge*100)}%"></i></div>`).join("")}
    </div>
  </div>
  <div class="card" style="margin-top:1rem"><div class="toolbar"><h3 style="margin:0">Vouchers</h3><div class="spacer"></div>
    <button class="btn primary small" id="addVoucher">+ New Voucher</button></div>
    ${table(["Voucher","Date","Type","Head","Account",{label:"Amount",num:1},"By"],
    sum.vouchers.map(v=>`<tr><td><strong>${v.no}</strong></td><td>${dstr(v.date)}</td><td>${tagFor(v.type)}</td><td>${esc(v.head)}</td>
      <td>${esc((meta.accounts.find(a=>a.id===v.accountId)||{}).name||"-")}</td><td class="num">${fmt(v.amount)}</td><td>${esc(v.createdBy)}</td></tr>`))}</div>
  <div class="card" style="margin-top:1rem"><h3>Recent Payments</h3>
    ${table(["Date","Type","Ref","Party",{label:"Amount",num:1},"By"],
    sum.payments.map(p=>`<tr><td>${dstr(p.date)}</td><td>${esc(p.type)}</td><td>${esc(p.ref)}</td><td>${esc(p.partyName)}</td>
      <td class="num">${fmt(p.amount)}</td><td>${esc(p.by)}</td></tr>`),"No payments yet in this session")}</div>`;
  $("#addVoucher").onclick=()=>formModal("New Voucher",[
    {name:"type",label:"Type",type:"select",options:[{value:"Expense",label:"Expense"},{value:"Income",label:"Income"}]},
    {name:"head",label:"Head / category",required:true},
    {name:"accountId",label:"Account",type:"select",options:meta.accounts.map(a=>({value:a.id,label:a.name}))},
    {name:"amount",label:"Amount (৳)",type:"number",step:"any",required:true},
    {name:"note",label:"Note",type:"textarea"}],{},async out=>{
      await api("/api/vouchers",{method:"POST",body:out}); toast("Voucher saved"); show("accounts"); });
}

/* ---------- HR ---------- */
async function viewHR(){
  const today=new Date().toISOString().slice(0,10);
  const [emps,att,sal]=await Promise.all([api("/api/employees?limit=50"),api("/api/attendance?date="+today+"&limit=50"),api("/api/salary")]);
  const attMap={}; att.data.forEach(a=>attMap[a.employeeId]=a.status);
  $("#content").innerHTML=`
  <div class="card"><div class="toolbar"><h3 style="margin:0">Employees &amp; Today's Attendance</h3><div class="spacer"></div>
    <button class="btn primary small" id="addEmp">+ Employee</button></div>
    ${table(["Employee","Designation","Branch",{label:"Salary",num:1},"Today","Mark"],
    emps.data.map(e=>`<tr><td><strong>${esc(e.name)}</strong><br><small class="muted">${esc(e.phone||"")}</small></td><td>${esc(e.designation)}</td>
      <td>${esc(branchName(e.branchId))}</td><td class="num">${fmt(e.salary)}</td><td>${attMap[e.id]?tagFor(attMap[e.id]):'<span class="muted">—</span>'}</td>
      <td><select data-att="${e.id}" style="width:auto;margin:0">
        ${["Present","Late","Absent","Leave"].map(s=>`<option ${attMap[e.id]===s?"selected":""}>${s}</option>`).join("")}</select></td></tr>`))}</div>
  <div class="card" style="margin-top:1rem"><h3>Salary Sheet — ${esc(sal.month)}</h3>
    ${table(["Employee","Designation",{label:"Basic",num:1},{label:"Absent days",num:1},{label:"Deduction",num:1},{label:"Net pay",num:1}],
    sal.rows.map(r=>`<tr><td><strong>${esc(r.name)}</strong></td><td>${esc(r.designation)}</td><td class="num">${fmt(r.basic)}</td>
      <td class="num">${r.absentDays}</td><td class="num">${fmt(r.deduction)}</td><td class="num"><strong>${fmt(r.netPay)}</strong></td></tr>`))}
    <p style="text-align:right"><strong>Total net payable: ${fmt(sal.totalNet)}</strong></p></div>`;
  $$("[data-att]").forEach(sel=>sel.onchange=async()=>{
    try{ await api("/api/attendance",{method:"POST",body:{employeeId:Number(sel.dataset.att),status:sel.value}});
      toast("Attendance marked "+sel.value); }catch(e){ toast(e.message); } });
  $("#addEmp").onclick=()=>formModal("Add Employee",[
    {name:"name",label:"Name",full:true,required:true},{name:"designation",label:"Designation"},
    {name:"branchId",label:"Branch",type:"select",options:branchOpts()},
    {name:"salary",label:"Monthly salary (৳)",type:"number"},{name:"phone",label:"Phone"}],{},async out=>{
      await api("/api/employees",{method:"POST",body:out}); toast("Employee added"); show("hr"); });
}

/* ---------- approvals ---------- */
async function viewApprovals(){
  const d=await api("/api/approvals?limit=50");
  $("#content").innerHTML=`<div class="card"><h3>Approval Inbox</h3>
    <p class="muted">Discounts above 10%, stock transfers and purchase orders above ৳3,00,000 wait here.
    ${can("Admin","Manager")?"You can approve or reject.":"Only Manager/Admin can decide — you can view the queue."}</p>
    ${table(["Type","Request","Amount","Requested by","Date","Status","Decision"],
    d.data.map(a=>`<tr><td>${tagFor(a.type)}</td><td>${esc(a.title)}${a.note?`<br><small class="muted">Note: ${esc(a.note)}</small>`:""}</td>
      <td class="num">${fmt(a.amount)}</td><td>${esc(a.requestedBy)}</td><td>${dstr(a.date)}</td><td>${tagFor(a.status)}
      ${a.decidedBy?`<br><small class="muted">by ${esc(a.decidedBy)}</small>`:""}</td>
      <td>${a.status==="Pending"&&can("Admin","Manager")?`<div class="row-actions">
        <button class="btn small primary" data-appr="${a.id}">Approve</button>
        <button class="btn small danger" data-rej="${a.id}">Reject</button></div>`:"—"}</td></tr>`),
    "No approval requests yet. Create a big-discount invoice or a stock transfer to see one.")}</div>`;
  const decide=(id,action)=>formModal((action==="approve"?"Approve":"Reject")+" request",
    [{name:"note",label:"Note (optional)",type:"textarea"}],{},async out=>{
      await api("/api/approvals/"+id+"/"+action,{method:"POST",body:out});
      toast("Request "+(action==="approve"?"approved":"rejected")); show("approvals"); });
  $$("[data-appr]").forEach(b=>b.onclick=()=>decide(b.dataset.appr,"approve"));
  $$("[data-rej]").forEach(b=>b.onclick=()=>decide(b.dataset.rej,"reject"));
}

/* ---------- reports ---------- */
const REPORTS=[["daily-sales","Daily Sales"],["stock-valuation","Stock Valuation"],["customer-due","Customer Due"],
  ["supplier-due","Supplier Due"],["pl","Profit & Loss"]];
async function viewReports(){
  $("#content").innerHTML=`<div class="card"><div class="toolbar">
    <select id="repSel">${REPORTS.map(r=>`<option value="${r[0]}">${r[1]}</option>`).join("")}</select>
    <button class="btn primary" id="repBtn">View Report</button>
    <button class="btn" id="csvBtn">Export CSV</button>
    <button class="btn" id="printBtn">Print</button></div>
    <div id="repBody"><p class="muted">Choose a report and press View Report.</p></div></div>`;
  let last=null;
  $("#repBtn").onclick=async()=>{
    last=await api("/api/reports/"+$("#repSel").value);
    $("#repBody").innerHTML=`<h3>${esc(last.title)}</h3>`+table(
      last.columns.map(c=>({label:c.replace(/([A-Z])/g," $1"),num:typeof (last.rows[0]||{})[c]==="number"})),
      last.rows.map(r=>`<tr>${last.columns.map(c=>`<td class="${typeof r[c]==="number"?"num":""}">${typeof r[c]==="number"&&c!=="invoices"&&c!=="total"||["sales","collected","due","value","amount","creditLimit","costPrice"].includes(c)?fmt(r[c]):esc(r[c])}</td>`).join("")}</tr>`))
      +(last.total!==undefined?`<p style="text-align:right"><strong>Total: ${fmt(last.total)}</strong></p>`:"");
  };
  $("#csvBtn").onclick=async()=>{
    const res=await fetch("/api/reports/"+$("#repSel").value+"?format=csv",{headers:{Authorization:"Bearer "+token}});
    const blob=await res.blob(); const a=document.createElement("a");
    a.href=URL.createObjectURL(blob); a.download="bazarerp-"+$("#repSel").value+".csv"; a.click();
    URL.revokeObjectURL(a.href); toast("CSV downloaded");
  };
  $("#printBtn").onclick=()=>{
    if(!last){ toast("View a report first"); return; }
    $("#printArea").innerHTML=`<h1>BazarERP — ${esc(last.title)}</h1><p>Printed ${dstr(new Date())} by ${esc(user.name)}</p>`+$("#repBody").innerHTML;
    window.print();
  };
  $("#repBtn").click();
}

/* ---------- audit ---------- */
async function viewAudit(){
  await listView({ endpoint:"/api/audit", limit:25,
    headers:["Time","User","Role","Action","Detail"],
    row:a=>`<tr><td>${new Date(a.time).toLocaleString("en-GB")}</td><td><strong>${esc(a.user)}</strong></td>
      <td>${tagFor(a.role)}</td><td>${esc(a.action)}</td><td>${esc(a.detail)}</td></tr>` });
}

/* ---------- settings ---------- */
async function viewSettings(){
  $("#content").innerHTML=`<div class="grid cols2">
    <div class="card"><div class="toolbar"><h3 style="margin:0">Branches</h3><div class="spacer"></div>
      <button class="btn primary small" id="addBranch">+ Branch</button></div>
      ${table(["Branch","Code","City","Phone"],meta.branches.map(b=>`<tr><td><strong>${esc(b.name)}</strong><br><small class="muted">${esc(b.address||"")}</small></td>
        <td>${esc(b.code)}</td><td>${esc(b.city)}</td><td>${esc(b.phone||"-")}</td></tr>`))}</div>
    <div class="card"><div class="toolbar"><h3 style="margin:0">Product Categories</h3><div class="spacer"></div>
      <button class="btn primary small" id="addCat">+ Category</button></div>
      <p>${meta.categories.map(c=>`<span class="chip">${esc(c.name)}</span>`).join("")}</p>
      <h3 style="margin-top:1.2rem">Accounts</h3>
      ${table(["Account","Type","Opening"],meta.accounts.map(a=>`<tr><td><strong>${esc(a.name)}</strong></td><td>${esc(a.type)}</td><td class="num">${fmt(a.opening)}</td></tr>`))}</div>
    <div class="card"><h3>Users &amp; Roles</h3>
      ${table(["User","Email","Role","Branch"],meta.users.map(u=>`<tr><td><strong>${esc(u.name)}</strong></td><td>${esc(u.email)}</td>
        <td>${tagFor(u.role)}</td><td>${esc(branchName(u.branchId))}</td></tr>`))}
      <p class="muted small">Staff can create entries but cannot approve or delete. Manager approves discounts, transfers and large POs. Admin has full access including the audit log.</p></div>
    <div class="card"><h3>Demo Controls</h3>
      <p class="muted">All data is fictional and stored in memory. Restarting the server or pressing reset restores the original seed dataset.</p>
      <button class="btn danger" id="resetBtn2">Reset demo data</button></div>
  </div>`;
  $("#addBranch").onclick=()=>formModal("Add Branch",[
    {name:"name",label:"Branch name",full:true,required:true},{name:"code",label:"Code"},{name:"city",label:"City"},
    {name:"address",label:"Address",full:true},{name:"phone",label:"Phone"}],{},async out=>{
      await api("/api/branches",{method:"POST",body:out}); toast("Branch added"); meta=await api("/api/meta"); show("settings"); });
  $("#addCat").onclick=()=>formModal("Add Category",[{name:"name",label:"Category name",full:true,required:true}],{},async out=>{
      await api("/api/categories",{method:"POST",body:out}); toast("Category added"); meta=await api("/api/meta"); show("settings"); });
  $("#resetBtn2").onclick=()=>$("#resetBtn").click();
}

const VIEWS={ dashboard:viewDashboard, products:viewProducts, stock:viewStock, purchase:viewPurchase,
  sales:viewSales, parties:viewParties, accounts:viewAccounts, hr:viewHR, approvals:viewApprovals,
  reports:viewReports, audit:viewAudit, settings:viewSettings };
window.show=show; window.closeModal=closeModal;

/* boot */
if(token&&user){ api("/api/me").then(()=>enterApp()).catch(()=>{ token="";user=null; }); }

/* demo auto-login for portfolio screenshots: /?demo=1 */
if(new URLSearchParams(location.search).get("demo")==="1"){setTimeout(()=>{const b=document.querySelector("[data-demo],[data-fill]");if(b){b.click();const f=document.querySelector("#loginForm");if(f&&b.hasAttribute("data-fill"))f.requestSubmit();}},300);}
