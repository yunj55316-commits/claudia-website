const crypto = require("crypto");
const C = require("./_lib/claudia");

async function register(req, res) {
  const body = await C.readBody(req);
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!C.EMAIL_RE.test(email) || email.length > 200) return C.json(res, 400, { error: "Enter a valid email address." });
  if (password.length < 8) return C.json(res, 400, { error: "Password must be at least 8 characters." });
  try {
    const db = await C.loadDb();
    if (db.accounts[email]) return C.json(res, 409, { error: "An account with this email already exists." });
    const { salt, hash } = C.hashPassword(password);
    const name = String(body.name || "").replace(/\s+/g, " ").trim().slice(0, 60) || email.split("@")[0];
    const user = {
      id: "u_" + crypto.randomBytes(8).toString("hex"),
      email, name, salt, hash, plan: "free", createdAt: Math.floor(Date.now() / 1000),
    };
    db.accounts[email] = user;
    const token = C.addSession(db, email);
    await C.saveDb(db);
    return C.json(res, 200, { ok: true, user: C.publicUser(user) }, { "Set-Cookie": C.sessionCookie(token) });
  } catch (e) {
    return C.json(res, 503, { error: e.message || "Could not create the account." });
  }
}

async function login(req, res) {
  const body = await C.readBody(req);
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  try {
    const db = await C.loadDb();
    const user = db.accounts[email];
    if (!user || !C.checkPassword(user, password)) {
      return C.json(res, 401, { error: "Email or password is not correct." });
    }
    const token = C.addSession(db, email);
    await C.saveDb(db);
    return C.json(res, 200, { ok: true, user: C.publicUser(user) }, { "Set-Cookie": C.sessionCookie(token) });
  } catch (e) {
    return C.json(res, 503, { error: e.message || "Could not log in." });
  }
}

async function logout(req, res) {
  const token = C.sessionToken(req);
  try {
    if (token) {
      const db = await C.loadDb();
      const th = crypto.createHash("sha256").update(token).digest("hex");
      if (db.sessions[th]) {
        delete db.sessions[th];
        await C.saveDb(db);
      }
    }
  } catch (e) {}
  return C.json(res, 200, { ok: true }, { "Set-Cookie": C.sessionCookie("", true) });
}

async function me(req, res) {
  const base = {
    stripeReady: false,
    solanaReady: C.solanaReady(),
    solanaWallet: C.solanaWallet(),
    cluster: C.SOLANA_CLUSTER,
  };
  try {
    const db = await C.loadDb();
    const user = C.userFromDb(db, C.sessionToken(req));
    return C.json(res, 200, Object.assign({ user: C.publicUser(user) }, base));
  } catch (e) {
    return C.json(res, 200, Object.assign({ user: null, error: e.message || "Could not load app data." }, base));
  }
}

module.exports = async function handler(req, res) {
  const url = new URL(req.url || "/", "https://local");
  const action = String((req.query && req.query.action) || url.searchParams.get("action") || "").toLowerCase();
  if (action === "me") {
    if (req.method !== "GET") return C.json(res, 405, { error: "Method not allowed" });
    return me(req, res);
  }
  if (action === "register") {
    if (req.method !== "POST") return C.json(res, 405, { error: "Method not allowed" });
    return register(req, res);
  }
  if (action === "login") {
    if (req.method !== "POST") return C.json(res, 405, { error: "Method not allowed" });
    return login(req, res);
  }
  if (action === "logout") {
    if (req.method !== "POST") return C.json(res, 405, { error: "Method not allowed" });
    return logout(req, res);
  }
  return C.json(res, 404, { error: "Unknown auth action." });
};
