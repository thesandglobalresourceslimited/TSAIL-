import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
import { CONFIG } from "./config.js";
if (!/^https:\/\//.test(CONFIG.supabaseUrl) || !CONFIG.supabaseKey) {
  document.body.innerHTML = '<div style="padding:24px;font:16px system-ui"><h2>Setup not finished</h2><p>Open the file <b>config.js</b>, paste your Supabase Project URL and publishable key between the quotes, then upload the folder again.</p></div>';
  throw new Error("config.js not filled in");
}
const sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey);
const S = { me: null, tab: "designs", q: "", designs: [], costs: {}, stock: {}, showrooms: [], staff: [], transfers: [], sales: [], returns: [], sel: null, receipt: null, closings: [], mv: { rows: null, loc: "", code: "", busy: false }, adjusts: [], settings: { closing_time: "18:00" }, rep: { period: "week", from: "", to: "", showroom: "all", data: null, costs: {}, busy: false } };
const $ = s => document.querySelector(s), esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const naira = n => "₦" + Number(n || 0).toLocaleString();
const ok = r => { if (r.error) throw new Error(r.error.message); return r.data; };
const edge = async body => { const r = await sb.functions.invoke("admin-users", { body }); if (r.error) throw new Error("Server error, try again"); if (r.data?.error) throw new Error(r.data.error); };
function toast(m, bad) { const t = $("#toast"); t.textContent = m; t.style.background = bad ? "var(--bad)" : "var(--ok)"; t.style.display = "block"; setTimeout(() => t.style.display = "none", 3500); }
async function run(btn, f) { btn.disabled = true; const o = btn.textContent; btn.textContent = "Please wait…"; try { await f(); } catch (e) { toast(e.message || "Failed", true); } btn.disabled = false; btn.textContent = o; }
const wh = c => S.stock["warehouse_" + c]?.qty || 0, isAdmin = () => S.me?.role === "admin";

let channel;
sb.auth.onAuthStateChange(async (_e, session) => {
  if (channel) { sb.removeChannel(channel); channel = null; }
  if (!session) { S.me = null; S.seen = null; return login(); }
  setTimeout(async () => {
    let { data, error: pe } = await sb.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
    if (pe) data = JSON.parse(localStorage.getItem("prof_" + session.user.id) || "null"); else if (data) localStorage.setItem("prof_" + session.user.id, JSON.stringify(data));
    if (!data || data.status !== "active") { toast("Account not active. Contact the administrator.", true); return sb.auth.signOut(); }
    S.me = data; S.tab = isAdmin() ? "home" : "sell"; await load(); flush();
    channel = sb.channel("live").on("postgres_changes", { event: "*", schema: "public" }, load).subscribe();
  });
});
async function load() {
  try {
    const q = t => sb.from(t).select("*"), none = { data: [] }, a = isAdmin();
    const [d, s, sh, p, c, tr, sa, rt, wc, ca, st] = await Promise.all([q("designs"), q("stock"), q("showrooms"), a ? q("profiles") : none, a ? q("design_costs") : none, q("transfers"), sb.from("sales").select("*").order("created_at", { ascending: false }).limit(500), q("sale_returns"), q("weekly_closings"), q("closing_adjustments"), q("app_settings")]);
    S.designs = (ok(d) || []).sort((x, y) => x.code.localeCompare(y.code));
    S.stock = {}; ok(s).forEach(x => S.stock[x.location + "_" + x.code] = x);
    S.showrooms = sh.data || []; S.staff = (p.data || []).filter(u => u.role === "staff");
    S.costs = {}; (c.data || []).forEach(x => S.costs[x.code] = x.cost); S.transfers = (tr.data || []).sort((x, y) => y.created_at.localeCompare(x.created_at)); S.sales = sa.data || []; S.returns = rt.data || []; S.closings = wc.data || []; S.adjusts = ca.data || []; (st.data || []).forEach(x => S.settings[x.key] = x.value);
    if (!isAdmin()) localStorage.setItem("snap_" + S.me.id, JSON.stringify({ designs: S.designs, stock: S.stock, showrooms: S.showrooms, transfers: S.transfers, sales: S.sales, returns: S.returns, closings: S.closings, adjusts: S.adjusts, settings: S.settings }));
    alerts(); draw();
  } catch (e) {
    const snap = !isAdmin() && isNet(e) && localStorage.getItem("snap_" + S.me.id);
    if (snap) { Object.assign(S, JSON.parse(snap)); draw(); toast("Offline: showing the last saved data", true); } else toast(e.message, true);
  }
}
function login() {
  $("#app").innerHTML = `<main><div class="card"><h1>${esc(CONFIG.businessName)}</h1><p class="mut">Sign in</p>
  <input id="u" placeholder="Username or admin email" autocapitalize="none"><input id="p" type="password" placeholder="Password"><button id="go">Sign in</button></div></main>`;
  $("#go").onclick = e => run(e.target, async () => {
    let u = $("#u").value.trim().toLowerCase(); if (!u.includes("@")) u += "@" + CONFIG.staffDomain;
    const { error } = await sb.auth.signInWithPassword({ email: u, password: $("#p").value });
    if (error) throw new Error("Wrong username or password, or account suspended");
  });
}
function draw() {
  if (!S.me) return;
  const ae = document.activeElement, typing = ae && ["INPUT", "TEXTAREA", "SELECT"].includes(ae.tagName) && ae.id !== "q";
  if (typing) return;   // never wipe a form while someone is filling it in
  const tabs = isAdmin() ? [["home", "Home"], ["designs", "Designs"], ["warehouse", "Warehouse"], ["transfers", "Transfers"], ["returns", "Returns"], ["history", "History"], ["activity", "Activity"], ["reports", "Reports"], ["closing", "Closing"], ["showrooms", "Showrooms"], ["staff", "Staff"]] : [["sell", "Sell"], ["stock", "My Stock"], ["sales", "My Sales"], ["returns", "Returns"], ["transfers", "Transfers"], ["reports", "Reports"], ["closing", "Closing"]];
  const focus = ae?.id;
  $("#app").innerHTML = `<header><h1>${esc(CONFIG.businessName)}${qlen() ? ` <small>(⟳ ${qlen()} waiting to sync)</small>` : ""}</h1><div class="row" style="gap:6px"><button id="bell" class="sec" style="width:auto;color:#fff;border-color:#fff;min-height:36px;display:${typeof Notification !== "undefined" && Notification.permission === "default" ? "block" : "none"}">🔔</button><button id="out" class="sec" style="width:auto;color:#fff;border-color:#fff;min-height:36px">Sign out</button></div></header>
  <main>${view()}</main><nav>${tabs.map(([k, l]) => `<button data-t="${k}" class="${S.tab === k ? "on" : ""}">${l}</button>`).join("")}</nav>`;
  $("#out").onclick = () => sb.auth.signOut();
  document.querySelectorAll("nav button").forEach(b => b.onclick = () => { S.tab = b.dataset.t; S.q = ""; draw(); });
  const q = $("#q"); if (q) { q.oninput = () => { S.q = q.value; draw(); }; if (focus === "q") { q.focus(); q.setSelectionRange(S.q.length, S.q.length); } }
  bind(); bind2(); bind3(); bind4(); bind5(); bind6();
}
const match = d => !S.q || (d.code + d.name).toLowerCase().includes(S.q.toLowerCase());
const search = () => `<input id="q" placeholder="Search by code or name" value="${esc(S.q)}">`;
const card = (d, qty, extra = "") => `<div class="card row sp"><div class="row"><img class="pic" src="${esc(d.photo_url)}" alt=""><div><b>${esc(d.code)}</b>${d.is_demo ? " <b class='low'>DEMO</b>" : ""}${d.status !== "active" ? " <b class='low'>DISCONTINUED</b>" : ""} ${esc(d.name)}<div class="mut">${naira(d.price)}</div></div></div><div style="text-align:right"><div class="${qty <= 0 ? "low" : ""}"><b>${qty}</b> pcs</div>${extra}</div></div>`;
function view() {
  if (S.tab === "transfers") return transfersView();
  if (S.tab === "home") return homeView();
  if (S.tab === "sell") return sellView();
  if (S.tab === "sales") return salesView();
  if (S.tab === "returns") return returnsView();
  if (S.tab === "receipt") return receiptView();
  if (S.tab === "reports") return reportsView();
  if (S.tab === "closing") return closingView();
  if (S.tab === "history") return historyView();
  if (S.tab === "activity") return activityView();
  if (!isAdmin()) return search() + (S.designs.filter(match).map(d => card(d, S.stock[S.me.showroom_id + "_" + d.code]?.qty || 0)).join("") || `<p class="mut">No designs found.</p>`) + accountCard();
  if (S.tab === "designs") return search() + `<div class="card"><b>Register design</b>
    <input id="dc" placeholder="Design code e.g. SG001"><input id="dn" placeholder="Design name"><textarea id="dd" placeholder="Description (optional)"></textarea>
    <input id="dco" type="number" inputmode="decimal" placeholder="Cost price (₦)"><input id="dp" type="number" inputmode="decimal" placeholder="Selling price (₦)">
    <input id="df" type="file" accept="image/*"><button id="reg">Register design</button></div>` +
    (S.designs.filter(match).map(d => card(d, wh(d.code), `<div class="mut">cost ${naira(S.costs[d.code])}</div>`) + dact(d)).join("") || `<p class="mut">No designs yet.</p>`);
  if (S.tab === "warehouse") {
    const val = S.designs.reduce((a, d) => a + wh(d.code) * (S.costs[d.code] || 0), 0), tot = S.designs.reduce((a, d) => a + wh(d.code), 0);
    return `<div class="card"><b>Warehouse</b><div class="mut">${tot} pieces · valued at cost ${naira(val)}</div></div>
    <div class="card"><b>Add stock</b><select id="sd">${S.designs.map(d => `<option value="${esc(d.code)}">${esc(d.code)} – ${esc(d.name)}</option>`).join("")}</select>
    <input id="sq" type="number" inputmode="numeric" placeholder="Quantity"><input id="sr" placeholder="Reason (e.g. New production)"><button id="add">Add to warehouse</button></div>${adjCard()}` + S.designs.map(d => card(d, wh(d.code))).join("");
  }
  if (S.tab === "showrooms") return `<div class="card"><b>New showroom</b><input id="sn" placeholder="Showroom name"><input id="sc" placeholder="Contact info"><button id="nsr">Create showroom</button></div>` +
    (S.showrooms.map(s => `<div class="card"><b>${esc(s.id)} · ${esc(s.name)}</b><div class="mut">${esc(s.contact)}</div><div class="mut">Staff: ${esc(S.staff.filter(u => u.showroom_id === s.id).map(u => u.name).join(", ") || "none")}</div><div class="mut">Status: ${esc(s.status)}</div><button class="sec" data-shs="${esc(s.id)}" data-a="${s.status === "active" ? 0 : 1}">${s.status === "active" ? "Suspend showroom" : "Reactivate showroom"}</button></div>`).join("") || `<p class="mut">No showrooms yet.</p>`);
  if (S.tab === "staff") return `<div class="card"><b>New sales staff</b><input id="tn" placeholder="Full name"><input id="tu" placeholder="Username" autocapitalize="none"><input id="tp" type="password" placeholder="Password (8+ chars)">
    <select id="ts">${S.showrooms.map(s => `<option value="${esc(s.id)}">${esc(s.id)} – ${esc(s.name)}</option>`).join("")}</select><button id="nst">Create account</button></div>` +
    S.staff.map(u => `<div class="card"><b>${esc(u.name)}</b> <span class="mut">@${esc(u.username)} · ${esc(u.showroom_id)} · ${esc(u.status)}</span>
    <div class="row"><button data-sus="${esc(u.id)}" data-a="${u.status === "active" ? 0 : 1}" class="sec">${u.status === "active" ? "Suspend" : "Reactivate"}</button><button data-rp="${esc(u.id)}" class="sec">Reset password</button></div></div>`).join("");
  return "";
}
function bind() {
  const b = (id, f) => { const e = $("#" + id); if (e) e.onclick = ev => run(ev.target, f); };
  b("reg", async () => {
    const code = $("#dc").value.trim().toUpperCase(), f = $("#df").files[0]; let photo = "";
    if (!code) throw new Error("Enter a design code");
    if (S.designs.some(d => d.code === code)) throw new Error("Design code already exists");
    if (f) { const path = code + "-" + Date.now(); ok(await sb.storage.from("designs").upload(path, f)); photo = sb.storage.from("designs").getPublicUrl(path).data.publicUrl; }
    ok(await sb.rpc("register_design", { p_code: code, p_name: $("#dn").value, p_desc: $("#dd").value, p_photo: photo, p_cost: Number($("#dco").value), p_price: Number($("#dp").value) }));
    toast("Design registered"); load();
  });
  b("add", async () => {
    if (!confirm("Add this stock to the warehouse?")) return;
    ok(await sb.rpc("add_warehouse_stock", { p_request: crypto.randomUUID(), p_code: $("#sd").value, p_qty: parseInt($("#sq").value), p_reason: $("#sr").value }));
    toast("Stock added"); load();
  });
  b("nsr", async () => { ok(await sb.rpc("create_showroom", { p_name: $("#sn").value, p_contact: $("#sc").value })); toast("Showroom created"); load(); });
  b("nst", async () => { await edge({ action: "create_staff", name: $("#tn").value, username: $("#tu").value, password: $("#tp").value, showroomId: $("#ts").value }); toast("Staff account created"); load(); });
  document.querySelectorAll("[data-sus]").forEach(x => x.onclick = e => run(e.target, async () => { await edge({ action: "set_status", uid: x.dataset.sus, active: x.dataset.a === "1" }); toast("Updated"); load(); }));
  document.querySelectorAll("[data-rp]").forEach(x => x.onclick = e => run(e.target, async () => { const p = prompt("New password (8+ chars)"); if (!p) return; await edge({ action: "reset_password", uid: x.dataset.rp, password: p }); toast("Password reset"); }));
}

const shn = id => id === "warehouse" ? "Warehouse" : (S.showrooms.find(s => s.id === id)?.name || id);
const STAT = { dispatched: "Awaiting confirmation", fully_received: "Fully received", discrepancy: "Discrepancy – admin attention", resolved: "Discrepancy resolved", cancelled: "Cancelled" };
function transfersView() {
  const a = isAdmin(), me = S.me.showroom_id;
  const ds = a ? S.designs : S.designs.filter(d => (S.stock[me + "_" + d.code]?.qty || 0) > 0);
  const dest = S.showrooms.filter(s => s.status === "active" && s.id !== me);
  const form = `<div class="card"><b>${a ? "Dispatch from warehouse" : "Send to another showroom"}</b>
    <select id="td">${ds.map(d => `<option value="${esc(d.code)}">${esc(d.code)} – ${esc(d.name)} (${a ? wh(d.code) : S.stock[me + "_" + d.code].qty} available)</option>`).join("")}</select>
    <select id="tt">${dest.map(s => `<option value="${esc(s.id)}">${esc(s.id)} – ${esc(s.name)}</option>`).join("")}</select>
    <input id="tq" type="number" inputmode="numeric" placeholder="Quantity"><button id="tsend">${a ? "Dispatch" : "Send"}</button></div>`;
  const list = S.transfers.map(t => {
    const miss = t.qty_received == null ? 0 : t.qty_sent - t.qty_received;
    return `<div class="card"><b>${esc(t.ref)}</b> <span class="mut">${esc(STAT[t.status])}</span>
      <div>${esc(t.code)} · ${esc(shn(t.from_loc))} → ${esc(shn(t.to_loc))}</div>
      <div class="mut">Sent ${t.qty_sent}${t.qty_received != null ? ` · received ${t.qty_received}` : ""}${miss > 0 ? ` · <span class="low">${miss} missing</span>` : ""}</div>
      ${t.resolution ? `<div class="mut">${esc(t.resolution)}</div>` : ""}
      ${!a && t.to_loc === me && t.status === "dispatched" ? `<input id="rc-${t.id}" type="number" inputmode="numeric" placeholder="Quantity you actually counted"><button data-rcv="${t.id}" data-sent="${t.qty_sent}">Confirm receipt</button>` : ""}
      ${a && t.status === "discrepancy" ? `<div class="row"><button class="sec" data-res="${t.id}" data-act="return_to_sender">Return to sender</button><button class="sec" data-res="${t.id}" data-act="write_off">Write off</button></div>` : ""}
      ${a && t.status === "dispatched" ? `<button class="sec" data-cx="${t.id}">Cancel</button>` : ""}</div>`;
  }).join("") || `<p class="mut">No transfers yet.</p>`;
  return form + list;
}
function bind2() {
  const b = (id, f) => { const e = $("#" + id); if (e) e.onclick = ev => run(ev.target, f); };
  b("tsend", async () => {
    const n = parseInt($("#tq").value), c = $("#td").value, to = $("#tt").value;
    if (!c || !to || !(n > 0)) throw new Error("Choose a design, a showroom and a quantity");
    if (!confirm(`Send ${n} pcs of ${c} to ${shn(to)}?`)) return;
    const q = await rq(isAdmin() ? "dispatch_to_showroom" : "initiate_showroom_transfer", { p_request: crypto.randomUUID(), p_code: c, p_to: to, p_qty: n });
    if (!q.queued) toast("Sent. Reference " + q.data); load();
  });
  document.querySelectorAll("[data-rcv]").forEach(x => x.onclick = e => run(e.target, async () => {
    const n = parseInt($("#rc-" + x.dataset.rcv).value);
    if (!(n >= 0)) throw new Error("Enter the quantity you counted");
    if (!confirm(`Confirm you received ${n} of ${x.dataset.sent} pieces?`)) return;
    const q = await rq("confirm_receipt", { p_transfer: x.dataset.rcv, p_received: n }); if (!q.queued) toast("Receipt confirmed"); load();
  }));
  document.querySelectorAll("[data-res]").forEach(x => x.onclick = e => run(e.target, async () => {
    const note = prompt("Note for the record (e.g. what you found)"); if (note === null) return;
    ok(await sb.rpc("resolve_discrepancy", { p_transfer: x.dataset.res, p_action: x.dataset.act, p_note: note })); toast("Resolved"); load();
  }));
  document.querySelectorAll("[data-cx]").forEach(x => x.onclick = e => run(e.target, async () => {
    if (!confirm("Cancel this transfer and return the stock to the sender?")) return;
    ok(await sb.rpc("cancel_transfer", { p_transfer: x.dataset.cx })); toast("Cancelled"); load();
  }));
}

const METH = { cash: "Cash", bank_transfer: "Bank transfer", pos: "POS" };
const when = t => new Date(t).toLocaleString();
const rtext = x => [CONFIG.businessName, "Receipt: " + x.receipt_no, "Showroom: " + shn(x.showroom_id), "Served by: " + x.staff_name, "", x.code + " – " + x.design_name,
  x.qty + " x " + naira(x.unit_price) + " = " + naira(x.total), "Payment: " + METH[x.payment_method] + " (paid in full)", "Date: " + when(x.created_at), "", "Thank you!"].join("\n");
const returnable = x => x.qty - S.returns.filter(r => r.sale_id === x.id && r.status !== "rejected").reduce((a, r) => a + r.qty, 0);

function sellView() {
  const me = S.me.showroom_id, sel = S.designs.find(d => d.code === S.sel), avail = c => S.stock[me + "_" + c]?.qty || 0;
  const form = sel ? `<div class="card"><div class="row"><img class="pic" src="${esc(sel.photo_url)}" alt=""><div><b>${esc(sel.code)}</b> ${esc(sel.name)}<div>${naira(sel.price)} each</div><div class="mut">${avail(sel.code)} in stock</div></div></div>
    <input id="sqty" type="number" inputmode="numeric" placeholder="Quantity sold"><select id="spay"><option value="cash">Cash</option><option value="bank_transfer">Bank transfer</option><option value="pos">POS</option></select>
    <p>Total: <b id="stot">${naira(0)}</b></p><button id="sell">Confirm sale (full payment received)</button><button class="sec" id="scancel">Cancel</button></div>` : "";
  const list = S.designs.filter(d => match(d) && avail(d.code) > 0 && d.status === "active").map(d => `<div data-pick="${esc(d.code)}">${card(d, avail(d.code))}</div>`).join("") || `<p class="mut">No designs in stock.</p>`;
  return search() + form + list;
}
function receiptView() {
  const x = S.receipt; if (!x) return "";
  return `<div class="card" style="text-align:center">${CONFIG.logoUrl ? `<img src="${esc(CONFIG.logoUrl)}" alt="" style="height:56px">` : ""}<h2>${esc(CONFIG.businessName)}</h2>
  <p class="mut">Receipt ${esc(x.receipt_no)}<br>${esc(shn(x.showroom_id))} · ${esc(x.staff_name)}<br>${esc(when(x.created_at))}</p><hr>
  <p><b>${esc(x.code)}</b> – ${esc(x.design_name)}<br>${x.qty} × ${naira(x.unit_price)}</p><h2>${naira(x.total)}</h2><p class="mut">${esc(METH[x.payment_method])} · paid in full</p></div>
  <button id="shi">Share receipt (image)</button><button class="sec" id="shr">Share as text</button><button class="sec" id="rback">Back</button>`;
}
function salesView() {
  const mine = S.sales.filter(x => x.staff_id === S.me.id);
  return mine.map(x => `<div class="card"><b>${esc(x.receipt_no)}</b> <span class="mut">${esc(when(x.created_at))}</span><div>${esc(x.code)} · ${x.qty} pcs · ${naira(x.total)} · ${esc(METH[x.payment_method])}</div>
    <div class="row"><button class="sec" data-rcp="${x.id}">Receipt</button>${returnable(x) > 0 ? `<button class="sec" data-ret="${x.id}" data-max="${returnable(x)}">Return</button>` : ""}</div></div>`).join("") || `<p class="mut">No sales yet.</p>`;
}
const RST = { pending: "Pending administrator approval", approved: "Approved – stock restored", rejected: "Rejected" };
function returnsView() {
  const a = isAdmin();
  return S.returns.map(r => { const sl = S.sales.find(x => x.id === r.sale_id);
    return `<div class="card"><b>${esc(r.code)} × ${r.qty}</b> <span class="mut">${esc(RST[r.status])}</span><div class="mut">${esc(shn(r.showroom_id))} · sale ${esc(sl?.receipt_no || "")} · ${esc(when(r.created_at))}</div>
    <div>Reason: ${esc(r.reason)}</div>${r.decision_note ? `<div class="mut">Admin note: ${esc(r.decision_note)}</div>` : ""}
    ${a && r.status === "pending" ? `<div class="row"><button data-dec="${r.id}" data-ap="1">Approve</button><button class="sec" data-dec="${r.id}" data-ap="0">Reject</button></div>` : ""}</div>`; }).join("") || `<p class="mut">No returns.</p>`;
}
function homeView() {
  const t0 = new Date(); t0.setHours(0, 0, 0, 0); const rows = Object.values(S.stock);
  const today = S.sales.filter(x => new Date(x.created_at) >= t0), sum = a => a.reduce((n, x) => n + Number(x.total), 0);
  const pcs = f => rows.filter(f).reduce((n, r) => n + r.qty, 0), low = rows.filter(r => r.min_qty > 0 && r.qty <= r.min_qty);
  const pt = S.transfers.filter(t => t.status === "dispatched" || t.status === "discrepancy").length, pr = S.returns.filter(r => r.status === "pending").length;
  const stat = (l, v, go) => `<div class="card" ${go ? `data-go="${go}"` : ""} style="margin:0"><div class="mut">${l}</div><b style="font-size:20px">${v}</b></div>`;
  const locs = [["warehouse", "Warehouse"], ...S.showrooms.map(s => [s.id, s.id + " – " + s.name])];
  return `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px">${stat("Today's sales", naira(sum(today)))}${stat("Sales today (count)", today.length)}
  ${stat("Warehouse stock", pcs(r => r.location === "warehouse") + " pcs", "warehouse")}${stat("Showroom stock", pcs(r => r.location !== "warehouse") + " pcs")}
  ${stat("Open transfers", pt, "transfers")}${stat("Pending returns", pr, "returns")}${stat("Weekly closings awaiting", S.showrooms.filter(x => x.status === "active" && !S.closings.some(c => c.showroom_id === x.id && c.week_start === weekStart())).length, "closing")}</div>
  <div class="card"><b>Low-stock alerts</b>${low.map(r => `<div class="low">${esc(shn(r.location))} · ${esc(r.code)}: ${r.qty} left (minimum ${r.min_qty})</div>`).join("") || `<div class="mut">None.</div>`}</div>
  <div class="card"><b>Set minimum stock</b><select id="ml">${locs.map(l => `<option value="${esc(l[0])}">${esc(l[1])}</option>`).join("")}</select>
  <select id="mc">${S.designs.map(d => `<option value="${esc(d.code)}">${esc(d.code)} – ${esc(d.name)}</option>`).join("")}</select>
  <input id="mm" type="number" inputmode="numeric" placeholder="Minimum pieces"><button id="setmin">Save minimum</button></div>${demoCard()}${accountCard()}`;
}
function bind3() {
  const b = (id, f) => { const e = $("#" + id); if (e) e.onclick = ev => run(ev.target, f); };
  document.querySelectorAll("[data-pick]").forEach(x => x.onclick = () => { S.sel = x.dataset.pick; draw(); });
  document.querySelectorAll("[data-go]").forEach(x => x.onclick = () => { S.tab = x.dataset.go; draw(); });
  const qty = $("#sqty"), d = S.designs.find(d => d.code === S.sel);
  if (qty && d) qty.oninput = () => $("#stot").textContent = naira((parseInt(qty.value) || 0) * d.price);
  b("scancel", async () => { S.sel = null; draw(); });
  b("sell", async () => {
    const n = parseInt($("#sqty").value), m = $("#spay").value, id = crypto.randomUUID();
    if (!(n > 0)) throw new Error("Enter the quantity sold");
    if (!confirm(`Confirm: ${n} × ${d.code} = ${naira(n * d.price)}, paid in full by ${METH[m]}?`)) return;
    const qd = await rq("record_sale", { p_request: id, p_code: d.code, p_qty: n, p_method: m });
    if (qd.queued) { const k = S.me.showroom_id + "_" + d.code; if (S.stock[k]) S.stock[k].qty -= n; S.sel = null; draw(); return; }
    await load(); S.receipt = S.sales.find(x => x.id === id); S.sel = null; S.tab = "receipt"; draw(); toast("Sale recorded");
  });
  b("shr", async () => {
    const t = rtext(S.receipt);
    try { if (window.Capacitor?.Plugins?.Share) await window.Capacitor.Plugins.Share.share({ title: "Receipt " + S.receipt.receipt_no, text: t }); else if (navigator.share) await navigator.share({ title: "Receipt " + S.receipt.receipt_no, text: t }); else window.open("https://wa.me/?text=" + encodeURIComponent(t), "_blank"); }
    catch (e) { if (e.name !== "AbortError") throw e; }
  });
  b("rback", async () => { S.tab = isAdmin() ? "home" : "sales"; draw(); });
  document.querySelectorAll("[data-rcp]").forEach(x => x.onclick = () => { S.receipt = S.sales.find(s => s.id === x.dataset.rcp); S.tab = "receipt"; draw(); });
  document.querySelectorAll("[data-ret]").forEach(x => x.onclick = e => run(e.target, async () => {
    const n = parseInt(prompt(`How many pieces are being returned? (max ${x.dataset.max})`)); if (!(n > 0)) return;
    const why = prompt("Reason for the return"); if (!why) return;
    const q = await rq("submit_return", { p_request: crypto.randomUUID(), p_sale: x.dataset.ret, p_qty: n, p_reason: why }); if (!q.queued) toast("Return sent for administrator approval"); load();
  }));
  document.querySelectorAll("[data-dec]").forEach(x => x.onclick = e => run(e.target, async () => {
    const ap = x.dataset.ap === "1", note = prompt(ap ? "Note (optional)" : "Reason for rejecting"); if (note === null) return;
    ok(await sb.rpc("decide_return", { p_return: x.dataset.dec, p_approve: ap, p_note: note })); toast(ap ? "Approved, stock restored" : "Rejected"); load();
  }));
  b("setmin", async () => { ok(await sb.rpc("set_min_stock", { p_location: $("#ml").value, p_code: $("#mc").value, p_min: parseInt($("#mm").value) })); toast("Minimum saved"); load(); });
}

// ---------- Phase 4a: reports and weekly closing (business week = Monday to Saturday, Lagos time) ----------
const lagosDay = ms => new Date(ms + 3600000).toISOString().slice(0, 10), lagosToday = () => lagosDay(Date.now());
const addDays = (d, n) => { const t = new Date(d + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
function weekStart() { const t = lagosToday(); return addDays(t, -((new Date(t + "T00:00:00Z").getUTCDay() + 6) % 7)); }
const deadline = ws => new Date(addDays(ws, 5) + "T" + (S.settings.closing_time || "18:00") + ":00+01:00");
const tbl = (head, rows) => `<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:14px"><tr>${head.map(h => `<th style="text-align:left;padding:4px">${esc(h)}</th>`).join("")}</tr>${rows.map(r => `<tr>${r.map(c => `<td style="padding:4px;border-top:1px solid var(--line)">${esc(c)}</td>`).join("")}</tr>`).join("") || ""}</table></div>`;
function periodRange(p) { const t = lagosToday(), w = weekStart(); return p === "today" ? [t, t] : p === "week" ? [w, addDays(w, 5)] : p === "month" ? [t.slice(0, 8) + "01", t] : [S.rep.from || t, S.rep.to || t]; }
async function paged(table, from, to) {
  const out = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await sb.from(table).select("*").gte("created_at", from + "T00:00:00+01:00").lt("created_at", addDays(to, 1) + "T00:00:00+01:00").order("created_at", { ascending: false }).range(i, i + 999);
    if (error) throw new Error(error.message); out.push(...data); if (data.length < 1000) break;
  }
  return out;
}
async function loadReport() {
  const R = S.rep; R.busy = true;
  try { const [f, t] = periodRange(R.period); const rows = await paged("sales", f, t); R.costs = {};
    if (isAdmin()) (await paged("sale_costs", f, t)).forEach(x => R.costs[x.sale_id] = Number(x.unit_cost));
    R.data = { rows, from: f, to: t }; } catch (e) { toast(e.message, true); R.data = { rows: [], from: "", to: "" }; }
  R.busy = false; draw();
}
function model() {
  const R = S.rep, a = isAdmin();
  const rows = R.data.rows.filter(r => R.showroom === "all" || r.showroom_id === R.showroom).map(r => ({ ...r, cost: a ? (R.costs[r.id] ?? S.costs[r.code] ?? 0) : 0 }));
  const agg = f => { const m = {}; rows.forEach(r => { const k = f(r), o = m[k] ??= { k, qty: 0, rev: 0, cost: 0, n: 0 }; o.qty += r.qty; o.rev += +r.total; o.cost += r.qty * r.cost; o.n++; }); return Object.values(m).sort((x, y) => y.rev - x.rev); };
  const sm = p => rows.filter(r => r.payment_method === p).reduce((n, r) => n + +r.total, 0);
  const T = { qty: rows.reduce((n, r) => n + r.qty, 0), rev: rows.reduce((n, r) => n + +r.total, 0), n: rows.length, cash: sm("cash"), bank: sm("bank_transfer"), pos: sm("pos"), cogs: rows.reduce((n, r) => n + r.qty * r.cost, 0) };
  T.profit = T.rev - T.cogs;
  const byD = agg(r => r.code + " – " + r.design_name), sold = {}; rows.forEach(r => sold[r.code] = (sold[r.code] || 0) + r.qty);
  const have = {}; Object.values(S.stock).forEach(x => have[x.code] = (have[x.code] || 0) + x.qty);
  const slow = S.designs.filter(d => have[d.code] > 0).map(d => ({ k: d.code + " – " + d.name, qty: sold[d.code] || 0, stock: have[d.code] })).sort((x, y) => x.qty - y.qty).slice(0, 5);
  return { rows, T, byD, byS: agg(r => shn(r.showroom_id)), byP: agg(r => r.staff_name), best: [...byD].sort((x, y) => y.qty - x.qty).slice(0, 5), slow };
}
function reportsView() {
  const R = S.rep, a = isAdmin();
  if (!R.data && !R.busy) loadReport();
  const ctl = `<div class="card"><select id="rp">${[["today", "Today"], ["week", "This week (Mon–Sat)"], ["month", "This month"], ["custom", "Custom dates"]].map(([v, l]) => `<option value="${v}" ${R.period === v ? "selected" : ""}>${l}</option>`).join("")}</select>
    ${R.period === "custom" ? `<div class="row"><input id="rf" type="date" value="${R.from}"><input id="rt" type="date" value="${R.to}"></div>` : ""}
    ${a ? `<select id="rs"><option value="all">All showrooms</option>${S.showrooms.map(x => `<option value="${esc(x.id)}" ${R.showroom === x.id ? "selected" : ""}>${esc(x.id)} – ${esc(x.name)}</option>`).join("")}</select>` : ""}
    <div class="row"><button class="sec" id="xls">Excel</button><button class="sec" id="pdf">PDF</button></div></div>`;
  if (!R.data) return ctl + `<p class="mut">Loading…</p>`;
  const m = model(), T = m.T, f = n => naira(n), rowD = m.byD.map(x => [x.k, x.qty, f(x.rev)]);
  let h = ctl + `<div class="card"><b>${R.data.from} to ${R.data.to}</b>${tbl(["", ""], [["Pieces sold", T.qty], ["Transactions", T.n], ["Revenue", f(T.rev)], ["Cash", f(T.cash)], ["Bank transfer", f(T.bank)], ["POS", f(T.pos)], ...(a ? [["Cost of goods sold", f(T.cogs)], ["Gross profit", f(T.profit)]] : [])])}</div>
    <div class="card"><b>Sales by design</b>${tbl(["Design", "Qty", "Revenue"], rowD)}</div>`;
  if (a) {
    const val = loc => Object.values(S.stock).filter(x => loc(x.location)).reduce((n, x) => n + x.qty * (S.costs[x.code] || 0), 0);
    const inP = d => d >= R.data.from && d <= R.data.to, tr = S.transfers.filter(t => inP(lagosDay(Date.parse(t.created_at)))), rt = S.returns.filter(r => inP(lagosDay(Date.parse(r.created_at))));
    h += `<div class="card"><b>Sales by showroom</b>${tbl(["Showroom", "Qty", "Revenue"], m.byS.map(x => [x.k, x.qty, f(x.rev)]))}</div>
    <div class="card"><b>Sales by staff</b>${tbl(["Staff", "Qty", "Revenue"], m.byP.map(x => [x.k, x.qty, f(x.rev)]))}</div>
    <div class="card"><b>Best sellers</b>${tbl(["Design", "Qty"], m.best.map(x => [x.k, x.qty]))}<b>Slow-moving (in stock, few sales)</b>${tbl(["Design", "Sold", "In stock"], m.slow.map(x => [x.k, x.qty, x.stock]))}</div>
    <div class="card"><b>Stock and valuation (at cost)</b>${tbl(["Location", "Pieces", "Value"], [["Warehouse", Object.values(S.stock).filter(x => x.location === "warehouse").reduce((n, x) => n + x.qty, 0), f(val(l => l === "warehouse"))],
      ...S.showrooms.map(x => [x.id + " – " + x.name, Object.values(S.stock).filter(r => r.location === x.id).reduce((n, r) => n + r.qty, 0), f(val(l => l === x.id))]), ["Total inventory", Object.values(S.stock).reduce((n, x) => n + x.qty, 0), f(val(() => true))]])}</div>
    <div class="card"><b>Transfers and returns in period</b>${tbl(["", ""], [["Transfers", tr.length], ["Transfers with discrepancy", tr.filter(t => t.status === "discrepancy" || t.status === "resolved").length], ["Returns submitted", rt.length], ["Returns approved", rt.filter(r => r.status === "approved").length]])}</div>`;
  }
  return h;
}
async function exportReport(kind) {
  const m = model(), R = S.rep, a = isAdmin(), name = `sand-report-${R.data.from}_${R.data.to}`;
  const sum = [["Period", R.data.from + " to " + R.data.to], ["Pieces sold", m.T.qty], ["Transactions", m.T.n], ["Revenue", m.T.rev], ["Cash", m.T.cash], ["Bank transfer", m.T.bank], ["POS", m.T.pos], ...(a ? [["Cost of goods sold", m.T.cogs], ["Gross profit", m.T.profit]] : [])];
  const dsg = [["Design", "Qty", "Revenue"], ...m.byD.map(x => [x.k, x.qty, x.rev])], shw = [["Showroom", "Qty", "Revenue"], ...m.byS.map(x => [x.k, x.qty, x.rev])], stf = [["Staff", "Qty", "Revenue"], ...m.byP.map(x => [x.k, x.qty, x.rev])];
  const tx = [["Receipt", "Date", "Showroom", "Staff", "Code", "Design", "Qty", "Unit price", "Total", "Payment"], ...m.rows.map(r => [r.receipt_no, when(r.created_at), shn(r.showroom_id), r.staff_name, r.code, r.design_name, r.qty, r.unit_price, r.total, METH[r.payment_method]])];
  if (kind === "xls") {
    const X = await import("https://esm.sh/xlsx@0.18.5"), XL = X.default || X, wb = XL.utils.book_new(), add = (n, d) => XL.utils.book_append_sheet(wb, XL.utils.aoa_to_sheet(d), n);
    add("Summary", sum); add("By design", dsg); if (a) { add("By showroom", shw); add("By staff", stf); } add("Transactions", tx); await deliver(name + ".xlsx", XL.write(wb, { type: "base64", bookType: "xlsx" }));
  } else {
    const { jsPDF } = await import("https://esm.sh/jspdf@2.5.1"), at = (await import("https://esm.sh/jspdf-autotable@3.8.2")).default, doc = new jsPDF(), money = v => typeof v === "number" ? "NGN " + v.toLocaleString() : v;
    doc.setFontSize(14); doc.text(CONFIG.businessName, 14, 15); doc.setFontSize(10); doc.text("Sales report " + R.data.from + " to " + R.data.to, 14, 22);
    const tb = (d, head, y) => { at(doc, { startY: y, head: [head], body: d.map(r => r.map(money)), styles: { fontSize: 9 } }); return doc.lastAutoTable.finalY + 8; };
    let y = tb(sum.slice(1), ["", ""], 28); y = tb(dsg.slice(1), dsg[0], y); if (a) { y = tb(shw.slice(1), shw[0], y); tb(stf.slice(1), stf[0], y); } await deliver(name + ".pdf", doc.output("datauristring").split(",")[1]);
  }
}
const closingCard = (c, a) => { const adj = S.adjusts.filter(x => x.closing_id === c.id), late = new Date(c.submitted_at) > deadline(c.week_start);
  return `<div class="card"><b>${esc(shn(c.showroom_id))}</b> <span class="mut">week of ${esc(c.week_start)} · ${esc(c.staff_name)} · ${esc(when(c.submitted_at))}${late ? " · <b class='low'>LATE</b>" : ""}</span>
  ${tbl(["", ""], [["Pieces sold", c.total_qty], ["Transactions", c.txn_count], ["Revenue", naira(c.total_revenue)], ["Cash", naira(c.cash)], ["Bank transfer", naira(c.bank_transfer)], ["POS", naira(c.pos)], ["Returns submitted", c.returns_submitted], ["Open discrepancies", c.open_discrepancies]])}
  ${c.note ? `<div>Note: ${esc(c.note)}</div>` : ""}${adj.map(x => `<div class="mut">Adjustment ${naira(x.amount)}: ${esc(x.reason)}</div>`).join("")}
  ${c.reviewed_at ? `<div class="mut">Reviewed ${esc(when(c.reviewed_at))} ${esc(c.review_note || "")}</div>` : a ? `<div class="low">Needs review</div>` : `<div class="mut">Awaiting admin review</div>`}
  ${a ? `<div class="row">${c.reviewed_at ? "" : `<button data-crev="${c.id}">Mark reviewed</button>`}<button class="sec" data-cadj="${c.id}">Add adjustment</button></div>` : ""}</div>`; };
function closingView() {
  const a = isAdmin(), ws = weekStart(), dl = deadline(ws), head = `<div class="card"><b>Week ${ws} to ${addDays(ws, 5)}</b><div class="mut">Deadline: Saturday ${esc(S.settings.closing_time)}</div></div>`;
  if (a) {
    const cur = S.showrooms.filter(x => x.status === "active").map(x => { const c = S.closings.find(k => k.showroom_id === x.id && k.week_start === ws); return c ? closingCard(c, true) : `<div class="card"><b>${esc(x.id)} · ${esc(x.name)}</b> <span class="low">Awaiting submission</span></div>`; }).join("");
    return head + `<div class="card"><b>Saturday deadline time</b><input id="ct" type="time" value="${esc(S.settings.closing_time)}"><button id="setct">Save deadline</button></div>` + cur +
      `<h3>Earlier weeks</h3>` + (S.closings.filter(c => c.week_start !== ws).sort((x, y) => y.week_start.localeCompare(x.week_start)).map(c => closingCard(c, true)).join("") || `<p class="mut">None yet.</p>`);
  }
  const me = S.me.showroom_id, c = S.closings.find(k => k.showroom_id === me && k.week_start === ws), from = ws, to = addDays(ws, 5);
  const wk = S.sales.filter(x => x.showroom_id === me && lagosDay(Date.parse(x.created_at)) >= from && lagosDay(Date.parse(x.created_at)) <= to), tot = p => wk.filter(x => !p || x.payment_method === p).reduce((n, x) => n + +x.total, 0);
  const form = c ? "" : `<div class="card"><b>Weekly closing (preview)</b>${tbl(["", ""], [["Pieces sold", wk.reduce((n, x) => n + x.qty, 0)], ["Transactions", wk.length], ["Revenue", naira(tot())], ["Cash", naira(tot("cash"))], ["Bank transfer", naira(tot("bank_transfer"))], ["POS", naira(tot("pos"))]])}
    <p class="mut">Final figures are calculated by the server when you submit. Once submitted this report cannot be changed.</p><textarea id="cnote" placeholder="Note about any discrepancy (optional)"></textarea><button id="csub">Submit weekly closing</button></div>`;
  return head + (c ? `<p class="mut">Submitted for this week.</p>` + closingCard(c, false) : form) + `<h3>Earlier weeks</h3>` + (S.closings.filter(k => k.week_start !== ws).sort((x, y) => y.week_start.localeCompare(x.week_start)).map(k => closingCard(k, false)).join("") || `<p class="mut">None yet.</p>`);
}
function bind4() {
  const b = (id, f) => { const e = $("#" + id); if (e) e.onclick = ev => run(ev.target, f); }, R = S.rep, redo = () => { document.activeElement?.blur(); R.data = null; draw(); };
  const on = (id, f) => { const e = $("#" + id); if (e) e.onchange = f; };
  on("rp", e => { R.period = e.target.value; redo(); }); on("rs", e => { R.showroom = e.target.value; document.activeElement?.blur(); draw(); });
  on("rf", e => { R.from = e.target.value; redo(); }); on("rt", e => { R.to = e.target.value; redo(); });
  b("xls", () => exportReport("xls")); b("pdf", () => exportReport("pdf"));
  b("setct", async () => { ok(await sb.rpc("set_setting", { p_key: "closing_time", p_value: $("#ct").value })); toast("Deadline saved"); load(); });
  b("csub", async () => { if (!confirm("Submit this week's closing? It cannot be changed afterwards.")) return;
    ok(await sb.rpc("submit_weekly_closing", { p_request: crypto.randomUUID(), p_week: weekStart(), p_note: $("#cnote").value })); toast("Weekly closing submitted"); load(); });
  document.querySelectorAll("[data-crev]").forEach(x => x.onclick = e => run(e.target, async () => { const n = prompt("Review note (optional)"); if (n === null) return; ok(await sb.rpc("review_closing", { p_id: x.dataset.crev, p_note: n })); toast("Marked reviewed"); load(); }));
  document.querySelectorAll("[data-cadj]").forEach(x => x.onclick = e => run(e.target, async () => { const v = parseFloat(prompt("Adjustment amount in ₦ (negative to reduce)")); if (!v) return; const why = prompt("Reason"); if (!why) return;
    ok(await sb.rpc("add_closing_adjustment", { p_closing: x.dataset.cadj, p_amount: v, p_reason: why })); toast("Adjustment recorded"); load(); }));
}

// ---------- Phase 4b: offline queue, adjustments, history, price edits, demo data, native helpers ----------
const isNet = e => /fetch|network|offline|load failed/i.test(e?.message || "");
const qkey = () => "q_" + S.me.id, qget = () => { try { return JSON.parse(localStorage.getItem(qkey()) || "[]"); } catch { return []; } }, qset = a => localStorage.setItem(qkey(), JSON.stringify(a));
const qlen = () => S.me ? qget().length : 0;
function enqueue(name, args) { const a = qget(); a.push({ name, args, t: Date.now() }); qset(a); toast("No connection: saved on this phone. It will send automatically when you are online."); return { queued: true }; }
async function rq(name, args) {   // each action carries a unique request id, so a retry can never be applied twice
  if (!navigator.onLine) return enqueue(name, args);
  const r = await sb.rpc(name, args);
  if (r.error) { if (isNet(r.error)) return enqueue(name, args); throw new Error(r.error.message); }
  return { data: r.data };
}
let flushing = false;
async function flush() {
  if (flushing || !S.me || !navigator.onLine) return; flushing = true; let did = false;
  try { const a = qget();
    while (a.length) { const it = a[0], r = await sb.rpc(it.name, it.args);
      if (r.error) { if (isNet(r.error)) break; alert("A saved offline action was REJECTED by the server and not applied:\n" + it.name.replace(/_/g, " ") + "\n" + r.error.message); }
      a.shift(); qset(a); did = true; } }
  finally { flushing = false; }
  if (did) { toast("Offline actions synced"); load(); }
}
addEventListener("online", flush); setInterval(flush, 30000);
async function deliver(name, b64) {
  const C = window.Capacitor?.Plugins;
  if (C?.Filesystem && C?.Share) { const w = await C.Filesystem.writeFile({ path: name, data: b64, directory: "CACHE" }); await C.Share.share({ title: name, url: w.uri }); return; }
  const a = document.createElement("a"); a.href = "data:application/octet-stream;base64," + b64; a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
const CapApp = window.Capacitor?.Plugins?.App;
if (CapApp) CapApp.addListener("backButton", () => { const home = isAdmin() ? "home" : "sell"; if (S.me && S.tab !== home) { S.tab = home; draw(); } else CapApp.exitApp(); });

const adjCard = () => `<div class="card"><b>Adjust stock (damaged / missing / found)</b>
  <select id="ajl"><option value="warehouse">Warehouse</option>${S.showrooms.map(x => `<option value="${esc(x.id)}">${esc(x.id)} – ${esc(x.name)}</option>`).join("")}</select>
  <select id="ajc">${S.designs.map(d => `<option value="${esc(d.code)}">${esc(d.code)} – ${esc(d.name)}</option>`).join("")}</select>
  <select id="ajt"><option value="damaged">Damaged (remove)</option><option value="missing">Missing (remove)</option><option value="found">Found / correction (add)</option></select>
  <input id="ajq" type="number" inputmode="numeric" placeholder="Quantity"><input id="ajn" placeholder="Note (what happened)"><button id="adj">Record adjustment</button></div>`;
const dact = d => `<div class="row" style="margin:-6px 0 12px"><button class="sec" data-ed="${esc(d.code)}">Edit</button><button class="sec" data-ph="${esc(d.code)}">Price history</button><button class="sec" data-ds="${esc(d.code)}">${d.status === "active" ? "Discontinue" : "Reactivate"}</button></div>`;
const demoCard = () => { const n = S.designs.filter(d => d.is_demo).length; return `<div class="card"><b>Demo data</b><div class="mut">${n ? n + " demo designs present. Remove them before real use." : "Optional practice designs, clearly marked DEMO."}</div>${n ? `<button class="sec" id="demorm">Remove all demo data</button>` : `<button class="sec" id="demoload">Load demo data</button>`}</div>`; };
const MVT = { warehouse_in: "Stock added", transfer_out: "Transfer out", transfer_in: "Transfer in", transfer_return: "Returned to sender", write_off: "Write-off", sale: "Sale", return_in: "Return restored", adjustment: "Adjustment" };
async function loadHist() {
  const H = S.mv; H.busy = true;
  try { let q = sb.from("movements").select("*").order("created_at", { ascending: false }).limit(200); if (H.loc) q = q.eq("location", H.loc); if (H.code) q = q.eq("code", H.code); H.rows = ok(await q); } catch (e) { toast(e.message, true); H.rows = []; }
  H.busy = false; draw();
}
function historyView() {
  const H = S.mv; if (!H.rows && !H.busy) loadHist();
  const locs = [["", "All locations"], ["warehouse", "Warehouse"], ...S.showrooms.map(x => [x.id, x.id + " – " + x.name])];
  const f = `<div class="card"><select id="hl">${locs.map(([v, l]) => `<option value="${esc(v)}" ${H.loc === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>
    <select id="hc"><option value="">All designs</option>${S.designs.map(d => `<option value="${esc(d.code)}" ${H.code === d.code ? "selected" : ""}>${esc(d.code)} – ${esc(d.name)}</option>`).join("")}</select></div>`;
  if (!H.rows) return f + `<p class="mut">Loading…</p>`;
  return f + (H.rows.map(m => `<div class="card"><b>${esc(MVT[m.type] || m.type)}</b> <span class="mut">${esc(when(m.created_at))}</span><div>${esc(shn(m.location))} · ${esc(m.code)}: ${m.prev_qty} → <b>${m.new_qty}</b> (${m.qty_change > 0 ? "+" : ""}${m.qty_change})</div>
    <div class="mut">${esc(m.reason || "")} ${esc(m.ref || "")} · ${esc(S.staff.find(u => u.id === m.user_id)?.name || "Administrator")}</div></div>`).join("") || `<p class="mut">No movements.</p>`);
}
function bind5() {
  const b = (id, f) => { const e = $("#" + id); if (e) e.onclick = ev => run(ev.target, f); }, H = S.mv, on = (id, f) => { const e = $("#" + id); if (e) e.onchange = f; };
  on("hl", e => { H.loc = e.target.value; H.rows = null; document.activeElement?.blur(); draw(); }); on("hc", e => { H.code = e.target.value; H.rows = null; document.activeElement?.blur(); draw(); });
  b("adj", async () => {
    const t = $("#ajt").value, n = parseInt($("#ajq").value), lab = { damaged: "Damaged", missing: "Missing", found: "Found / correction" }[t], delta = t === "found" ? n : -n;
    if (!(n > 0)) throw new Error("Enter a quantity");
    if (!confirm(`${lab}: ${delta > 0 ? "+" : ""}${delta} pcs of ${$("#ajc").value} at ${shn($("#ajl").value)}?`)) return;
    ok(await sb.rpc("adjust_stock", { p_request: crypto.randomUUID(), p_location: $("#ajl").value, p_code: $("#ajc").value, p_delta: delta, p_reason: lab + ": " + ($("#ajn").value || "no note") })); toast("Adjustment recorded"); load();
  });
  b("demoload", async () => { ok(await sb.rpc("demo_load")); toast("Demo data loaded"); load(); });
  b("demorm", async () => { if (!confirm("Delete the demo designs and every stock, sale, transfer and return record involving them?")) return; ok(await sb.rpc("demo_remove")); toast("Demo data removed"); load(); });
  document.querySelectorAll("[data-ed]").forEach(x => x.onclick = e => run(e.target, async () => {
    const d = S.designs.find(z => z.code === x.dataset.ed), nm = prompt("Design name", d.name); if (nm === null) return;
    const c = prompt("Cost price (₦)", S.costs[d.code]); if (c === null) return; const p = prompt("Selling price (₦)", d.price); if (p === null) return;
    if (!confirm(`Save changes to ${d.code}? Price changes are recorded in the history.`)) return;
    ok(await sb.rpc("update_design", { p_code: d.code, p_name: nm, p_desc: d.description || "", p_cost: Number(c), p_price: Number(p), p_status: d.status })); toast("Design updated"); load();
  }));
  document.querySelectorAll("[data-ds]").forEach(x => x.onclick = e => run(e.target, async () => {
    const d = S.designs.find(z => z.code === x.dataset.ds), st = d.status === "active" ? "discontinued" : "active";
    if (!confirm(`${st === "active" ? "Reactivate" : "Discontinue"} ${d.code}?`)) return;
    ok(await sb.rpc("update_design", { p_code: d.code, p_name: d.name, p_desc: d.description || "", p_cost: Number(S.costs[d.code]), p_price: Number(d.price), p_status: st })); toast("Updated"); load();
  }));
  document.querySelectorAll("[data-ph]").forEach(x => x.onclick = e => run(e.target, async () => {
    const r = ok(await sb.from("price_history").select("*").eq("code", x.dataset.ph).order("created_at", { ascending: false }));
    alert(r.map(h => `${when(h.created_at)}\nPrice: ${h.prev_price ?? "–"} → ${h.new_price}   Cost: ${h.prev_cost ?? "–"} → ${h.new_cost}`).join("\n\n") || "No history");
  }));
}

// ---------- Phase 5: small gaps ----------
const accountCard = () => `<div class="card"><b>My account</b><button class="sec" id="chpw">Change my password</button></div>`;
function activityView() {
  const nm = id => S.staff.find(u => u.id === id)?.name || "Administrator", ev = [], U = S.actUser || "";
  S.sales.forEach(x => ev.push({ t: x.created_at, u: x.staff_id, s: x.showroom_id, m: `Sale ${x.receipt_no}: ${x.qty} × ${x.code} = ${naira(x.total)} (${METH[x.payment_method]})` }));
  S.returns.forEach(r => { ev.push({ t: r.created_at, u: r.submitted_by, s: r.showroom_id, m: `Return submitted: ${r.qty} × ${r.code} – ${r.reason}` }); if (r.decided_at) ev.push({ t: r.decided_at, u: r.decided_by, s: r.showroom_id, m: `Return ${r.status}: ${r.qty} × ${r.code}` }); });
  S.transfers.forEach(t => { ev.push({ t: t.created_at, u: t.created_by, s: t.from_loc, m: `Transfer ${t.ref} sent: ${t.qty_sent} × ${t.code} to ${shn(t.to_loc)}` }); if (t.received_at) ev.push({ t: t.received_at, u: t.received_by, s: t.to_loc, m: `Transfer ${t.ref} received: ${t.qty_received} of ${t.qty_sent}` }); });
  S.closings.forEach(c => ev.push({ t: c.submitted_at, u: c.submitted_by, s: c.showroom_id, m: `Weekly closing submitted (week of ${c.week_start})` }));
  const rows = ev.filter(e => !U || e.u === U).sort((a, b) => b.t.localeCompare(a.t)).slice(0, 150);
  return `<div class="card"><b>Staff activity</b><select id="actu"><option value="">All staff</option>${S.staff.map(u => `<option value="${esc(u.id)}" ${U === u.id ? "selected" : ""}>${esc(u.name)} (${esc(u.showroom_id)})</option>`).join("")}</select></div>` +
    (rows.map(e => `<div class="card"><b>${esc(nm(e.u))}</b> <span class="mut">${esc(shn(e.s))} · ${esc(when(e.t))}</span><div>${esc(e.m)}</div></div>`).join("") || `<p class="mut">No activity yet.</p>`);
}
function alerts() {
  const k = new Set(), msg = {}, add = (key, m) => { k.add(key); msg[key] = m; };
  if (isAdmin()) {
    S.returns.filter(r => r.status === "pending").forEach(r => add("r" + r.id, "New return awaiting your approval"));
    S.transfers.filter(t => t.status === "discrepancy").forEach(t => add("d" + t.id, "Transfer discrepancy: " + t.ref));
    Object.values(S.stock).filter(r => r.min_qty > 0 && r.qty <= r.min_qty).forEach(r => add("l" + r.location + r.code, "Low stock: " + r.code + " at " + shn(r.location)));
  } else {
    S.transfers.filter(t => t.to_loc === S.me.showroom_id && t.status === "dispatched").forEach(t => add("t" + t.id, "Incoming delivery " + t.ref + ". Please confirm receipt."));
    S.returns.filter(r => r.status !== "pending").forEach(r => add("a" + r.id, "Return " + r.status + ": " + r.code));
  }
  if (S.seen) { const fresh = [...k].filter(x => !S.seen.has(x));
    if (fresh.length) { const t = msg[fresh[0]] + (fresh.length > 1 ? ` (+${fresh.length - 1} more)` : ""); toast(t); try { navigator.vibrate?.(200); } catch {}
      try { if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) new Notification(CONFIG.businessName, { body: t }); } catch {} } }
  S.seen = k;
}
async function drawReceipt(x) {
  const c = document.createElement("canvas"); c.width = 600; c.height = 720; const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, 600, 720); g.fillStyle = "#1f3a5f"; g.fillRect(0, 0, 600, 110);
  let lx = 24;
  if (CONFIG.logoUrl) { const im = await new Promise(r => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => r(i); i.onerror = () => r(null); i.src = CONFIG.logoUrl; }); if (im) { g.drawImage(im, 24, 15, 80, 80); lx = 120; } }
  g.fillStyle = "#fff"; g.font = "bold 26px sans-serif"; g.fillText(CONFIG.businessName, lx, 62, 580 - lx);
  let y = 165;
  const line = (l, v) => { g.font = "22px sans-serif"; g.fillStyle = "#6b7380"; g.fillText(l, 30, y); g.fillStyle = "#1b1f24"; g.textAlign = "right"; g.fillText(String(v), 570, y, 380); g.textAlign = "left"; y += 48; };
  line("Receipt", x.receipt_no); line("Date", when(x.created_at)); line("Showroom", shn(x.showroom_id)); line("Served by", x.staff_name);
  g.fillStyle = "#e3e6ea"; g.fillRect(30, y - 24, 540, 2); y += 20;
  line("Design", x.code + " – " + x.design_name); line("Quantity", x.qty); line("Unit price", naira(x.unit_price)); line("Payment", METH[x.payment_method] + " (paid in full)");
  g.font = "bold 34px sans-serif"; g.fillStyle = "#1f3a5f"; g.fillText("TOTAL", 30, y + 20); g.textAlign = "right"; g.fillText(naira(x.total), 570, y + 20);
  g.font = "20px sans-serif"; g.fillStyle = "#6b7380"; g.textAlign = "center"; g.fillText("Thank you for shopping with us!", 300, 690); g.textAlign = "left";
  return c;
}
async function shareReceiptImage() {
  const x = S.receipt, c = await drawReceipt(x), name = x.receipt_no + ".png", b64 = c.toDataURL("image/png").split(",")[1];
  if (window.Capacitor?.Plugins?.Filesystem) return deliver(name, b64);
  const blob = await new Promise(r => c.toBlob(r, "image/png")), f = new File([blob], name, { type: "image/png" });
  if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title: "Receipt " + x.receipt_no }); } catch (e) { if (e.name !== "AbortError") throw e; } }
  else await deliver(name, b64);
}
function bind6() {
  const b = (id, f) => { const e = $("#" + id); if (e) e.onclick = ev => run(ev.target, f); };
  b("shi", shareReceiptImage);
  const bell = $("#bell"); if (bell) bell.onclick = async () => { await Notification.requestPermission(); draw(); };
  const au = $("#actu"); if (au) au.onchange = e => { S.actUser = e.target.value; document.activeElement?.blur(); draw(); };
  b("chpw", async () => {
    const p = prompt("New password (8+ characters)"); if (!p) return; if (p.length < 8) throw new Error("Password must be 8+ characters");
    if (prompt("Type the new password again") !== p) throw new Error("Passwords did not match");
    const { error } = await sb.auth.updateUser({ password: p }); if (error) throw new Error(error.message); toast("Password changed");
  });
  document.querySelectorAll("[data-shs]").forEach(x => x.onclick = e => run(e.target, async () => {
    const act = x.dataset.a === "1"; if (!confirm(act ? "Reactivate this showroom?" : "Suspend this showroom? Its staff will lose access until it is reactivated.")) return;
    ok(await sb.rpc("set_showroom_status", { p_id: x.dataset.shs, p_active: act })); toast("Updated"); load();
  }));
}
