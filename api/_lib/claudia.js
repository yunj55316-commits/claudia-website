/* Shared backend helpers for Claudia on Vercel. */
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");

const Agents = require("./agents");

const FREE_MODEL = Agents.AGENTS[0].id;
const MODELS = Agents.AGENTS.map((a) => ({ id: a.id, label: a.label }));
const RANK = { free: 0, pro: 1, max: 2 };
const modelsFor = (plan) => Agents.AGENTS.filter((a) => RANK[a.plan] <= RANK[plan]).map((a) => a.id);
const PLANS = {
  free: { id: "free", name: "Free", price: 0, tag: "For new accounts", desc: "Start with Claudia for free.", models: modelsFor("free") },
  pro: { id: "pro", name: "Pro", price: 20, tag: "For daily building", desc: "More models for daily work.", models: modelsFor("pro") },
  max: { id: "max", name: "Max", price: 100, tag: "For heavy work", desc: "The highest limits for big projects.", models: modelsFor("max") },
};
const PLAN_ORDER = ["free", "pro", "max"];
const SESSION_DAYS = 30;
const ORDER_TTL = parseInt(process.env.ORDER_TTL || "1200", 10);
const MEMO_PROGRAM = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";
const B58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const SOLANA_RPC = (process.env.SOLANA_RPC || "https://api.mainnet-beta.solana.com").trim();
const SOLANA_CLUSTER = (process.env.SOLANA_CLUSTER || "mainnet-beta").trim();
const SOL_USD_OVERRIDE = (process.env.SOL_USD || "").trim();
const SOLANA_WALLET_ENV = (process.env.SOLANA_WALLET || "").trim();
const GIST_ID = (process.env.DATA_GIST_ID || "").trim();
const GH_TOKEN = (process.env.GITHUB_TOKEN || "").trim();
// On Vercel only /tmp is writable; locally use the OS temp folder so it works on Windows too.
const FALLBACK_FILE = process.env.VERCEL ? "/tmp/claudia-data.json" : path.join(os.tmpdir(), "claudia-data.json");
const GIST_FILE = "claudia-data.json";

let solPrice = { usd: 0, ts: 0 };

function emptyDb() {
  return { accounts: {}, sessions: {}, orders: {} };
}

function normalizeDb(raw) {
  const db = raw && typeof raw === "object" ? raw : {};
  if (!db.accounts || typeof db.accounts !== "object") db.accounts = {};
  if (!db.sessions || typeof db.sessions !== "object") db.sessions = {};
  if (!db.orders || typeof db.orders !== "object") db.orders = {};
  return db;
}

async function loadDb() {
  if (GIST_ID && GH_TOKEN) {
    const r = await fetch("https://api.github.com/gists/" + encodeURIComponent(GIST_ID), {
      headers: {
        Authorization: "Bearer " + GH_TOKEN,
        Accept: "application/vnd.github+json",
        "User-Agent": "Claudia-App",
      },
      cache: "no-store",
    });
    if (!r.ok) throw new Error("Could not load app data (" + r.status + ").");
    const g = await r.json();
    const f = (g.files || {})[GIST_FILE];
    const txt = f && typeof f.content === "string" ? f.content : "";
    if (f && f.truncated && g.html_url) {
      const rawUrl = g.html_url.replace("gist.github.com", "gist.githubusercontent.com") + "/raw/" + GIST_FILE;
      const rr = await fetch(rawUrl, { cache: "no-store" });
      if (rr.ok) return normalizeDb(JSON.parse(await rr.text()));
    }
    try {
      return normalizeDb(txt ? JSON.parse(txt) : {});
    } catch (e) {
      return emptyDb();
    }
  }
  try {
    return normalizeDb(JSON.parse(fs.readFileSync(FALLBACK_FILE, "utf8")));
  } catch (e) {
    return emptyDb();
  }
}

async function saveDb(db) {
  const clean = normalizeDb(db);
  const content = JSON.stringify(clean);
  if (GIST_ID && GH_TOKEN) {
    const r = await fetch("https://api.github.com/gists/" + encodeURIComponent(GIST_ID), {
      method: "PATCH",
      headers: {
        Authorization: "Bearer " + GH_TOKEN,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
        "User-Agent": "Claudia-App",
      },
      body: JSON.stringify({ files: { [GIST_FILE]: { content } } }),
    });
    if (!r.ok) throw new Error("Could not save app data (" + r.status + ").");
    return;
  }
  fs.mkdirSync(path.dirname(FALLBACK_FILE), { recursive: true });
  fs.writeFileSync(FALLBACK_FILE, content, "utf8");
}

function json(res, code, obj, extraHeaders) {
  res.statusCode = code;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  for (const [k, v] of Object.entries(extraHeaders || {})) res.setHeader(k, v);
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve) => {
    if (req.body !== undefined) {
      try {
        if (typeof req.body === "string") return resolve(req.body ? JSON.parse(req.body) : {});
        if (Buffer.isBuffer(req.body)) return resolve(req.body.length ? JSON.parse(req.body.toString("utf8")) : {});
        return resolve(req.body || {});
      } catch (e) {
        return resolve({});
      }
    }
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        resolve({});
      }
    });
    req.on("error", () => resolve({}));
  });
}

function parseCookies(req) {
  const out = {};
  const raw = (req.headers && req.headers.cookie) || "";
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

function sessionToken(req) {
  return parseCookies(req).claudia_session || "";
}

function sha256hex(s) {
  return crypto.createHash("sha256").update(String(s)).digest("hex");
}

function sessionCookie(token, clear) {
  if (clear) return "claudia_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0";
  const secure = process.env.VERCEL ? "; Secure" : "";
  return "claudia_session=" + token + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" + (SESSION_DAYS * 86400) + secure;
}

function hashPassword(password, salt) {
  const s = salt || crypto.randomBytes(16).toString("hex");
  const dk = crypto.pbkdf2Sync(String(password), Buffer.from(s, "hex"), 150000, 32, "sha256");
  return { salt: s, hash: dk.toString("hex") };
}

function checkPassword(user, password) {
  const salt = String((user && user.salt) || "");
  if (!salt) return false;
  const got = hashPassword(password, salt).hash;
  const want = String(user.hash || "");
  if (got.length !== want.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

function planOf(user) {
  const p = user && user.plan;
  return p && PLANS[p] ? p : "free";
}

function publicUser(u) {
  if (!u) return null;
  const plan = planOf(u);
  return {
    id: u.id,
    email: u.email,
    name: u.name || "Friend",
    plan,
    planName: PLANS[plan].name,
    models: PLANS[plan].models,
    createdAt: u.createdAt,
  };
}

function addSession(db, email) {
  const token = crypto.randomBytes(32).toString("base64url");
  const th = sha256hex(token);
  const now = Math.floor(Date.now() / 1000);
  for (const k of Object.keys(db.sessions)) {
    const v = db.sessions[k];
    if (!v || typeof v !== "object" || (v.exp || 0) <= now) delete db.sessions[k];
  }
  db.sessions[th] = { email, exp: now + SESSION_DAYS * 86400 };
  return token;
}

function userFromDb(db, token) {
  if (!token) return null;
  const sess = db.sessions[sha256hex(token)];
  if (!sess || typeof sess !== "object" || (sess.exp || 0) <= Math.floor(Date.now() / 1000)) return null;
  return db.accounts[sess.email] || null;
}

async function currentUser(req) {
  const token = sessionToken(req);
  if (!token) return null;
  try {
    const db = await loadDb();
    return userFromDb(db, token);
  } catch (e) {
    return null;
  }
}

async function currentUserOrError(req, res) {
  const token = sessionToken(req);
  if (!token) {
    json(res, 401, { error: "Please log in first." });
    return null;
  }
  let db;
  try {
    db = await loadDb();
  } catch (e) {
    json(res, 503, { error: e.message || "Could not load app data." });
    return null;
  }
  const user = userFromDb(db, token);
  if (!user) {
    json(res, 401, { error: "Please log in first." });
    return null;
  }
  return { user, db, token };
}

/* ---------- plans & models ---------- */
function plansList() {
  return PLAN_ORDER.map((pid) => {
    const p = PLANS[pid];
    return {
      id: p.id,
      name: p.name,
      price: p.price,
      tag: p.tag,
      desc: p.desc,
      models: p.models.slice(),
      modelLabels: MODELS.filter((m) => p.models.includes(m.id)).map((m) => m.label),
    };
  });
}

function chatModels(plan) {
  const allowed = PLANS[planOf({ plan })].models;
  return Agents.AGENTS.map((m) => {
    const keySet = Agents.ready(m);
    let need = "free";
    for (const pid of PLAN_ORDER) {
      if (PLANS[pid].models.includes(m.id)) { need = pid; break; }
    }
    const ok = allowed.includes(m.id);
    return {
      id: m.id,
      name: "Claudia \u00b7 " + m.label,
      desc: m.blurb + (keySet ? "" : " \u00b7 API key needed") + (ok ? "" : " \u00b7 " + PLANS[need].name + " plan"),
      configured: keySet,
      available: ok,
      planRequired: need,
    };
  });
}

function pickModel(req) {
  const aliases = { qwen: "qwen4", glm: "glm" };
  const asked = String((req && req.model) || "").trim();
  if (!asked) return FREE_MODEL;
  if (Agents.find(asked)) return asked;
  const low = asked.toLowerCase();
  const key = aliases[low] || low;
  const hit = Agents.AGENTS.find((a) => Agents.modelName(a).toLowerCase() === key || a.id.toLowerCase().includes("/" + key));
  return hit ? hit.id : FREE_MODEL;
}

/* ---------- Solana ---------- */
function b58encode(raw) {
  let n = 0n;
  for (const b of raw) n = (n << 8n) + BigInt(b);
  let out = "";
  while (n > 0n) { out = B58_ALPHABET[Number(n % 58n)] + out; n /= 58n; }
  for (const b of raw) { if (b === 0) out = "1" + out; else break; }
  return out || "1";
}

function b58decode(text) {
  let n = 0n;
  for (const ch of String(text || "")) {
    const idx = B58_ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error("bad base58");
    n = n * 58n + BigInt(idx);
  }
  let pad = 0;
  for (const ch of String(text || "")) { if (ch === "1") pad++; else break; }
  const bytes = [];
  while (n > 0n) { bytes.unshift(Number(n & 255n)); n >>= 8n; }
  while (pad-- > 0) bytes.unshift(0);
  return Buffer.from(bytes);
}

function validPubkey(text) {
  try {
    return b58decode(text).length === 32 && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(String(text || ""));
  } catch (e) {
    return false;
  }
}

function solanaWallet() {
  return validPubkey(SOLANA_WALLET_ENV) ? SOLANA_WALLET_ENV : "";
}

function solanaReady() {
  return validPubkey(solanaWallet());
}

async function solUsdPrice() {
  if (SOL_USD_OVERRIDE) {
    const v = parseFloat(SOL_USD_OVERRIDE);
    if (v > 0) return { usd: v, source: "fixed" };
  }
  const now = Date.now() / 1000;
  if (solPrice.usd > 0 && now - solPrice.ts < 60) return { usd: solPrice.usd, source: "market" };
  let usd = 0;
  try {
    const r = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd", {
      headers: { "User-Agent": "Claudia/1.0", Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });
    if (r.ok) {
      const d = await r.json();
      const v = Number(d && d.solana && d.solana.usd);
      if (v > 0) usd = v;
    }
  } catch (e) {}
  if (!usd) {
    try {
      const r = await fetch("https://api.binance.com/api/v3/ticker/price?symbol=SOLUSDT", {
        headers: { "User-Agent": "Claudia/1.0", Accept: "application/json" },
        signal: AbortSignal.timeout(10000),
      });
      if (r.ok) {
        const d = await r.json();
        const v = Number(d && d.price);
        if (v > 0) usd = v;
      }
    } catch (e) {}
  }
  if (usd > 0) {
    solPrice = { usd, ts: now };
    return { usd, source: "market" };
  }
  if (solPrice.usd > 0 && now - solPrice.ts < 1800) return { usd: solPrice.usd, source: "cached" };
  return { usd: 0, source: "none" };
}

async function solanaRpc(method, params) {
  let r;
  try {
    r = await fetch(SOLANA_RPC, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "User-Agent": "Claudia/1.0" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (e) {
    throw new Error("Could not reach Solana RPC: " + (e && e.message ? e.message : String(e)));
  }
  if (!r.ok) {
    const raw = (await r.text().catch(() => "")).slice(0, 200);
    throw new Error("Solana RPC error " + r.status + ": " + raw);
  }
  const data = await r.json();
  if (data && data.error) {
    const err = data.error;
    throw new Error("Solana RPC: " + (typeof err === "object" ? err.message : String(err)));
  }
  return data ? data.result : null;
}

function solanaPayUrl(order) {
  const params = new URLSearchParams();
  params.set("amount", order.amountSol);
  params.set("reference", order.reference);
  params.set("label", "Claudia");
  params.set("message", "Claudia " + String(order.planName || order.plan || ""));
  params.set("memo", order.code);
  return "solana:" + order.wallet + "?" + params.toString();
}

function solanaExplorer(sig) {
  let url = "https://solscan.io/tx/" + String(sig || "");
  if (SOLANA_CLUSTER && SOLANA_CLUSTER !== "mainnet-beta") url += "?cluster=" + encodeURIComponent(SOLANA_CLUSTER);
  return url;
}

function orderView(o) {
  const now = Math.floor(Date.now() / 1000);
  let st = o.status || "pending";
  if (st === "pending" && now > Number(o.expiresAt || 0)) st = "expired";
  const txid = o.txid || "";
  return {
    id: o.id, code: o.code, plan: o.plan, planName: o.planName, amountUsd: o.amountUsd,
    amountSol: o.amountSol, solUsd: o.solUsd, lamports: o.lamports, wallet: o.wallet,
    reference: o.reference, cluster: SOLANA_CLUSTER, status: st, txid,
    payUrl: solanaPayUrl(o), explorer: txid ? solanaExplorer(txid) : "",
    createdAt: o.createdAt, expiresAt: o.expiresAt, paidAt: o.paidAt || 0,
  };
}

function verifySolanaTx(tx, order, opts) {
  const exact = !!(opts && opts.exact);
  const otherRefs = (opts && opts.otherRefs) || [];
  if (!tx || typeof tx !== "object" || !tx.meta || !tx.transaction) {
    return { ok: false, error: "Transaction not found yet. Wait a few seconds and check again." };
  }
  const meta = tx.meta;
  if (meta.err) return { ok: false, error: "This transaction failed on Solana. No money moved." };
  const msg = tx.transaction.message || {};
  const keys = [];
  for (const k of msg.accountKeys || []) keys.push(typeof k === "object" && k ? k.pubkey : k);
  const loaded = meta.loadedAddresses || {};
  for (const k of loaded.writable || []) keys.push(k);
  for (const k of loaded.readonly || []) keys.push(k);
  const keySet = new Set(keys.filter(Boolean));

  let matched = keySet.has(order.reference);
  let memoText = "";
  let total = 0;
  const scan = (ixs) => {
    for (const ix of ixs || []) {
      if (!ix || typeof ix !== "object") continue;
      const prog = ix.program || "";
      const progId = ix.programId || "";
      const parsed = ix.parsed;
      if (prog === "spl-memo" || progId === MEMO_PROGRAM) {
        if (typeof parsed === "string") memoText += " " + parsed;
        else if (parsed && typeof parsed === "object") memoText += " " + String(parsed.text || "");
      }
      if (prog === "system" && parsed && typeof parsed === "object" && parsed.type === "transfer") {
        const info = parsed.info || {};
        if (info.destination === order.wallet) {
          const n = parseInt(info.lamports || 0, 10);
          if (Number.isFinite(n)) total += n;
        }
      }
    }
  };
  scan(msg.instructions);
  for (const inner of meta.innerInstructions || []) scan((inner || {}).instructions);

  if (!matched && order.code && memoText.includes(order.code)) matched = true;
  if (!matched && order.id && memoText.includes(order.id)) matched = true;
  if (!matched) {
    for (const r of otherRefs) {
      if (r && keySet.has(r)) return { ok: false, error: "This transaction belongs to a different order." };
    }
  }
  if (!matched) {
    const bt = tx.blockTime;
    if (bt !== null && bt !== undefined && parseInt(bt, 10) < Number(order.createdAt || 0) - 300) {
      return { ok: false, error: "This transaction is older than the order. It is not a payment for this order." };
    }
  }
  const need = Number(order.lamports || 0);
  if (total <= 0) return { ok: false, error: "No SOL transfer to the Claudia wallet was found in this transaction." };
  if (exact && !matched && total !== need) {
    return { ok: false, error: "The amount is different from this order (need exactly " + order.amountSol + " SOL)." };
  }
  if (total < need) {
    return { ok: false, error: "This transfer is too small for the order (need " + order.amountSol + " SOL)." };
  }
  return { ok: true, error: "" };
}

function otherOrderRefs(orders, order) {
  const out = [];
  for (const [oid, o] of Object.entries(orders || {})) {
    if (oid !== (order || {}).id && o && typeof o === "object" && o.reference) out.push(o.reference);
  }
  return out;
}

async function createSolanaOrder(user, plan) {
  if (!PLANS[plan] || (plan !== "pro" && plan !== "max")) throw new Error("Pick the Pro or Max plan.");
  const wallet = solanaWallet();
  if (!validPubkey(wallet)) throw new Error("Solana wallet is not ready. Add SOLANA_WALLET in Vercel settings.");
  const db = await loadDb();
  const now = Math.floor(Date.now() / 1000);
  for (const o of Object.values(db.orders)) {
    if (o && typeof o === "object" && o.email === user.email && o.plan === plan && o.status === "pending" &&
        Number(o.expiresAt || 0) > now && o.wallet === wallet) {
      return { order: o, isNew: false };
    }
  }
  const price = await solUsdPrice();
  if (!(price.usd > 0)) throw new Error("Could not get the SOL price now. Add SOL_USD=150 in Vercel settings or try again.");
  const usd = PLANS[plan].price;
  const raw = Math.ceil((usd / price.usd) * 1e9);
  const lamports = Math.ceil(raw / 10000) * 10000;
  const amountSol = (lamports / 1e9).toFixed(5).replace(/0+$/, "").replace(/\.$/, "") || "0";
  const oid = "ord_" + crypto.randomBytes(8).toString("hex");
  const ref = b58encode(crypto.createHash("sha256").update(oid).digest());
  for (const o of Object.values(db.orders)) {
    if (o && typeof o === "object" && o.email === user.email && o.status === "pending" && o.id !== oid) {
      o.status = "expired";
    }
  }
  const order = {
    id: oid, code: "CLD-" + crypto.randomBytes(3).toString("hex").toUpperCase(),
    email: user.email, plan, planName: PLANS[plan].name, amountUsd: usd,
    solUsd: Math.round(price.usd * 100) / 100, lamports, amountSol, wallet,
    reference: ref, status: "pending", txid: "", createdAt: now,
    expiresAt: now + ORDER_TTL, paidAt: 0,
  };
  db.orders[oid] = order;
  await saveDb(db);
  return { order, isNew: true };
}

function applyPlan(db, email, plan, extra) {
  const u = db.accounts[email];
  if (!u) return null;
  u.plan = plan;
  u.planUpdatedAt = Math.floor(Date.now() / 1000);
  for (const [k, v] of Object.entries(extra || {})) if (v) u[k] = v;
  db.accounts[email] = u;
  return u;
}

function markOrderPaid(db, order, sig) {
  const now = Math.floor(Date.now() / 1000);
  order.status = "paid";
  order.txid = sig;
  order.paidAt = now;
  db.orders[order.id] = order;
  applyPlan(db, order.email, order.plan, {
    lastPayment: { plan: order.plan, txid: sig, amountSol: order.amountSol, at: now },
  });
}

async function trySignatures(sigs, order, exact) {
  if (!Array.isArray(sigs) || !sigs.length) return null;
  for (const item of sigs) {
    if (!item || typeof item !== "object" || item.err) continue;
    const sig = item.signature;
    if (!sig) continue;
    let preDb;
    try { preDb = await loadDb(); } catch (e) { return null; }
    const used = Object.values(preDb.orders).some((o) => o && o.txid === sig && o.id !== order.id);
    if (used) continue;
    const refs = otherOrderRefs(preDb.orders, order);
    let tx;
    try {
      tx = await solanaRpc("getTransaction", [sig, { encoding: "jsonParsed", commitment: "confirmed", maxSupportedTransactionVersion: 0 }]);
    } catch (e) {
      continue;
    }
    const check = verifySolanaTx(tx, order, { exact, otherRefs: refs });
    if (!check.ok) continue;
    const db = await loadDb();
    const cur = db.orders[order.id];
    if (!cur) return null;
    if (cur.status !== "paid") markOrderPaid(db, cur, sig);
    await saveDb(db);
    return cur;
  }
  return null;
}

async function autoCheckOrder(order) {
  const sigs = await solanaRpc("getSignaturesForAddress", [order.reference, { limit: 5, commitment: "confirmed" }]);
  let hit = await trySignatures(sigs, order, false);
  if (hit) return hit;
  if (!validPubkey(order.wallet)) return null;
  const wsigs = await solanaRpc("getSignaturesForAddress", [order.wallet, { limit: 25, commitment: "confirmed" }]);
  hit = await trySignatures(wsigs, order, true);
  return hit;
}

module.exports = {
  FREE_MODEL, MODELS, PLANS, PLAN_ORDER, SESSION_DAYS, ORDER_TTL, EMAIL_RE,
  SOLANA_CLUSTER,
  loadDb, saveDb, json, readBody, parseCookies, sessionToken, sessionCookie,
  hashPassword, checkPassword, planOf, publicUser, addSession, userFromDb, currentUser, currentUserOrError,
  plansList, chatModels, pickModel,
  b58encode, b58decode, validPubkey, solanaWallet, solanaReady, solUsdPrice, solanaRpc,
  solanaPayUrl, solanaExplorer, orderView, verifySolanaTx, otherOrderRefs,
  createSolanaOrder, applyPlan, markOrderPaid, trySignatures, autoCheckOrder,
};
