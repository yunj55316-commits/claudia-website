const C = require("./_lib/claudia");
const Agents = require("./_lib/agents");

async function models(req, res) {
  let user = null;
  try {
    const db = await C.loadDb();
    user = C.userFromDb(db, C.sessionToken(req));
  } catch (e) {}
  const plan = C.planOf(user);
  const keySet = Agents.AGENTS.some(Agents.ready);
  return C.json(res, 200, {
    configured: keySet,
    models: C.chatModels(plan),
    nvidiaReady: keySet,
    plan,
    user: C.publicUser(user),
    stripeReady: false,
    solanaReady: C.solanaReady(),
  });
}

function plans(req, res) {
  return C.json(res, 200, { plans: C.plansList(), stripeReady: false, solanaReady: C.solanaReady() });
}

async function checkout(req, res) {
  const auth = await C.currentUserOrError(req, res);
  if (!auth) return;
  const body = await C.readBody(req);
  const plan = String(body.plan || "").trim().toLowerCase();
  if (plan !== "pro" && plan !== "max") return C.json(res, 400, { error: "Pick the Pro or Max plan." });
  if (auth.user.plan === plan) return C.json(res, 400, { error: "You are already on the " + C.PLANS[plan].name + " plan." });
  return C.json(res, 400, { error: "Crypto only: pay with SOL on Solana." });
}

async function confirm(req, res) {
  const auth = await C.currentUserOrError(req, res);
  if (!auth) return;
  return C.json(res, 400, { error: "Crypto only: pay with SOL on Solana." });
}

async function cancel(req, res) {
  const auth = await C.currentUserOrError(req, res);
  if (!auth) return;
  try {
    C.applyPlan(auth.db, auth.user.email, "free");
    await C.saveDb(auth.db);
    return C.json(res, 200, {
      ok: true,
      user: C.publicUser(auth.db.accounts[auth.user.email]),
      message: "You are back on the Free plan.",
    });
  } catch (e) {
    return C.json(res, 503, { error: e.message || "Could not change the plan." });
  }
}

module.exports = async function handler(req, res) {
  const url = new URL(req.url || "/", "https://local");
  const action = String((req.query && req.query.action) || url.searchParams.get("action") || "").toLowerCase();
  if (action === "plans") {
    if (req.method !== "GET") return C.json(res, 405, { error: "Method not allowed" });
    return plans(req, res);
  }
  if (action === "models") {
    if (req.method !== "GET") return C.json(res, 405, { error: "Method not allowed" });
    return models(req, res);
  }
  if (action === "billing-checkout") {
    if (req.method !== "POST") return C.json(res, 405, { error: "Method not allowed" });
    return checkout(req, res);
  }
  if (action === "billing-confirm") {
    if (req.method !== "POST") return C.json(res, 405, { error: "Method not allowed" });
    return confirm(req, res);
  }
  if (action === "billing-cancel") {
    if (req.method !== "POST") return C.json(res, 405, { error: "Method not allowed" });
    return cancel(req, res);
  }
  return C.json(res, 404, { error: "Unknown account action." });
};
