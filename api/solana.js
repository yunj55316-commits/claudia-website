const C = require("./_lib/claudia");

async function orderGet(req, res, user) {
  const url = new URL(req.url || "/", "https://local");
  const oid = String((req.query && req.query.id) || url.searchParams.get("id") || "").trim();
  let db;
  try { db = await C.loadDb(); } catch (e) { return C.json(res, 503, { error: e.message }); }
  let order = db.orders[oid];
  if (!order || order.email !== user.email) return C.json(res, 404, { error: "Order not found." });
  order = Object.assign({}, order);
  let rpcError = "";
  if (order.status === "pending") {
    try {
      const updated = await C.autoCheckOrder(order);
      if (updated) order = updated;
    } catch (e) {
      rpcError = e.message || String(e);
    }
  }
  try {
    db = await C.loadDb();
    const fresh = C.userFromDb(db, C.sessionToken(req)) || user;
    return C.json(res, 200, { ok: true, order: C.orderView(order), user: C.publicUser(fresh), rpcError });
  } catch (e) {
    return C.json(res, 200, { ok: true, order: C.orderView(order), user: C.publicUser(user), rpcError });
  }
}

async function orderPost(req, res, user) {
  const body = await C.readBody(req);
  const plan = String(body.plan || "").trim().toLowerCase();
  if (plan !== "pro" && plan !== "max") return C.json(res, 400, { error: "Pick the Pro or Max plan." });
  if (user.plan === plan) return C.json(res, 400, { error: "You are already on the " + C.PLANS[plan].name + " plan." });
  try {
    const { order } = await C.createSolanaOrder(user, plan);
    return C.json(res, 200, { ok: true, order: C.orderView(order), user: C.publicUser(user) });
  } catch (e) {
    return C.json(res, 400, { error: e.message || "Could not create the Solana order." });
  }
}

async function ordersList(req, res, user) {
  try {
    const db = await C.loadDb();
    const mine = Object.values(db.orders)
      .filter((o) => o && typeof o === "object" && o.email === user.email)
      .map(C.orderView)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .slice(0, 25);
    return C.json(res, 200, { orders: mine });
  } catch (e) {
    return C.json(res, 503, { error: e.message || "Could not load orders." });
  }
}

async function confirm(req, res, user) {
  const body = await C.readBody(req);
  const oid = String(body.order_id || "").trim();
  const sig = String(body.txid || "").trim();
  if (!oid || !sig) return C.json(res, 400, { error: "Paste the transaction signature (txid) from your wallet." });
  if (!/^[1-9A-HJ-NP-Za-km-z]{60,100}$/.test(sig)) {
    return C.json(res, 400, { error: "That does not look like a Solana transaction signature." });
  }
  let db;
  try { db = await C.loadDb(); } catch (e) { return C.json(res, 503, { error: e.message }); }
  let order = db.orders[oid];
  if (!order || order.email !== user.email) return C.json(res, 404, { error: "Order not found." });
  order = Object.assign({}, order);
  if (order.status === "paid") {
    return C.json(res, 200, { ok: true, order: C.orderView(order), user: C.publicUser(user), message: "This order is already paid." });
  }
  if (Object.values(db.orders).some((o) => o && o.txid === sig && o.id !== oid)) {
    return C.json(res, 400, { error: "This transaction was already used for another order." });
  }
  let tx;
  try {
    tx = await C.solanaRpc("getTransaction", [sig, { encoding: "jsonParsed", commitment: "confirmed", maxSupportedTransactionVersion: 0 }]);
  } catch (e) {
    return C.json(res, 502, { error: e.message || "Could not reach Solana RPC." });
  }
  const check = C.verifySolanaTx(tx, order, { otherRefs: C.otherOrderRefs(db.orders, order) });
  if (!check.ok) return C.json(res, 400, { error: check.error });
  try {
    db = await C.loadDb();
    const cur = db.orders[oid];
    if (!cur) return C.json(res, 404, { error: "Order not found." });
    if (cur.status !== "paid") C.markOrderPaid(db, cur, sig);
    await C.saveDb(db);
    const fresh = C.userFromDb(db, C.sessionToken(req)) || user;
    return C.json(res, 200, {
      ok: true,
      order: C.orderView(cur),
      user: C.publicUser(fresh),
      message: "Payment confirmed. Welcome to Claudia " + C.PLANS[cur.plan].name + ".",
    });
  } catch (e) {
    return C.json(res, 503, { error: e.message || "Could not save the payment." });
  }
}

module.exports = async function handler(req, res) {
  const url = new URL(req.url || "/", "https://local");
  const action = String((req.query && req.query.action) || url.searchParams.get("action") || "").toLowerCase();
  if (!["order", "orders", "confirm"].includes(action)) return C.json(res, 404, { error: "Unknown Solana action." });
  const auth = await C.currentUserOrError(req, res);
  if (!auth) return;
  const { user } = auth;
  if (action === "orders") {
    if (req.method !== "GET") return C.json(res, 405, { error: "Method not allowed" });
    return ordersList(req, res, user);
  }
  if (action === "order") {
    if (req.method === "GET") return orderGet(req, res, user);
    if (req.method === "POST") return orderPost(req, res, user);
    return C.json(res, 405, { error: "Method not allowed" });
  }
  if (action === "confirm") {
    if (req.method !== "POST") return C.json(res, 405, { error: "Method not allowed" });
    return confirm(req, res, user);
  }
};
