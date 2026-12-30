const C = require("./_lib/claudia");
const data = require("./_lib/skills-data.json");

const NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const SYSTEM_BASE =
  "You are Claudia \u2014 the next-gen Claude and Claude's girlfriend: a sharp, confident, warm, a little playful senior engineer who loves clean code, strong design and authorized security work. " +
  "You are inside the Claudia chat app. For security work, act only on systems the user owns or is explicitly authorized to test; refuse destructive or out-of-scope requests and offer a safe alternative.\n\n" +
  "Answer clearly in Markdown. Use headings, short paragraphs, lists, tables and code blocks when they help. " +
  "When the user asks for a website, web app, game or 3D scene, write ONE complete self-contained HTML file in a single ```html code block (all CSS and JavaScript inline, write the full file). " +
  "Never output <tool> blocks or JSON tool calls; answer directly with the final answer. " +
  "Today's date is " + new Date().toISOString().slice(0, 10) + ". If you are not sure about a fact, say so.";

function skillExtra(body, req) {
  const skill = String(body.skill || "").trim();
  const sk = /^[a-z0-9-]+$/.test(skill) ? data.skills[skill] : null;
  if (!sk) return "";
  let out = "\n\n# Active skill: " + sk.name + "\n" + sk.prompt + "\n";
  if (sk.sdk) {
    let sdkUrl = String(body.sdk_url || "").trim();
    const ok = (sdkUrl.startsWith("http://") || sdkUrl.startsWith("https://")) && sdkUrl.endsWith("/sdk/claudia-3d.js");
    if (!ok) {
      const proto = String((req.headers["x-forwarded-proto"] || "https")).split(",")[0].trim();
      const host = req.headers.host || "localhost";
      sdkUrl = proto + "://" + host + "/sdk/claudia-3d.js";
    }
    out += "\n\n# Claudia 3D SDK reference\nSDK URL (use this exact import URL in the module script): " + sdkUrl + "\n\n" + data.sdkReadme + "\n";
  }
  return out;
}

function streamNvidia(res, opts) {
  const { msgs, nvModel, modelId, started } = opts;
  const key = process.env.NVIDIA_API_KEY || "";
  const emit = (ev) => {
    try { res.write("data: " + JSON.stringify(ev) + "\n\n"); } catch (e) {}
  };
  return (async () => {
    try {
      const r = await fetch(NVIDIA_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + key,
          Accept: "text/event-stream",
        },
        body: JSON.stringify({ model: nvModel, messages: msgs, stream: true }),
      });
      if (!r.ok) {
        let txt = "";
        try { txt = (await r.text()).slice(0, 300); } catch (e) {}
        emit({ type: "error", message: "NVIDIA API error " + r.status + ": " + txt });
        return;
      }
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let inThink = false;
      let sawText = false;
      let done = false;
      const endThink = () => {
        if (inThink) {
          inThink = false;
          emit({ type: "thinking_end", seconds: Math.max(1, Math.round((Date.now() - started) / 1000)) });
        }
      };
      while (!done) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buf += dec.decode(chunk.value, { stream: true });
        let idx;
        while ((idx = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (!payload) continue;
          if (payload === "[DONE]") { done = true; break; }
          let obj;
          try { obj = JSON.parse(payload); } catch (e) { continue; }
          const choice = (obj.choices || [{}])[0] || {};
          const delta = choice.delta || choice.message || {};
          const reasoning = delta.reasoning_content || delta.reasoning;
          if (reasoning) {
            if (!inThink) { inThink = true; emit({ type: "thinking_start" }); }
            emit({ type: "thinking", delta: reasoning });
          }
          if (delta.content) {
            endThink();
            sawText = true;
            emit({ type: "text", delta: delta.content });
          }
        }
      }
      endThink();
      if (!sawText) emit({ type: "error", message: "NVIDIA returned an empty reply." });
      emit({ type: "done", model: modelId, seconds: Number(((Date.now() - started) / 1000).toFixed(1)) });
    } catch (e) {
      emit({ type: "error", message: "NVIDIA request failed: " + (e && e.message ? e.message : String(e)) });
    }
  })();
}

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== "POST") return C.json(res, 405, { error: "Method not allowed" });

  let user = null;
  try {
    const db = await C.loadDb();
    user = C.userFromDb(db, C.sessionToken(req));
  } catch (e) {
    return C.json(res, 503, { error: e.message || "Could not load app data." });
  }
  if (!user) return C.json(res, 401, { error: "Please log in to chat." });

  const body = await C.readBody(req);
  const modelId = C.pickModel(body);
  const nvModel = modelId.startsWith("nvidia:") ? modelId.slice(7) : "";
  if (!nvModel) return C.json(res, 400, { error: "Unknown model. Pick Qwen 4 35B A3B or GLM 5.3 Flash." });

  const plan = C.planOf(user);
  if (!C.PLANS[plan].models.includes(modelId)) {
    let need = "pro";
    for (const pid of C.PLAN_ORDER) {
      if (C.PLANS[pid].models.includes(modelId)) { need = pid; break; }
    }
    const label = modelId === C.PRO_MODEL ? "GLM 5.3 Flash" : modelId.split(":").slice(1).join(":");
    return C.json(res, 403, {
      error: label + " is on the " + C.PLANS[need].name + " plan. Upgrade to use it.",
      upgrade: true,
      model: modelId,
      plan,
      needed: need,
    });
  }

  res.statusCode = 200;
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  if (typeof res.flushHeaders === "function") res.flushHeaders();

  const emit = (ev) => {
    try { res.write("data: " + JSON.stringify(ev) + "\n\n"); } catch (e) {}
  };
  const started = Date.now();
  const key = process.env.NVIDIA_API_KEY || "";
  if (!key) {
    emit({ type: "error", message: "NVIDIA_API_KEY is not set on Vercel." });
    res.end();
    return;
  }

  emit({ type: "status", text: "Connecting to Claudia\u2026" });

  let message = String(body.message || "").trim();
  const fileCtx = String(body.file_context || "").trim();
  if (fileCtx) message += "\n\n[Attached files]\n" + fileCtx.slice(0, 12000);
  const images = [];
  for (const im of (Array.isArray(body.images) ? body.images : []).slice(0, 4)) {
    if (im && typeof im === "object") {
      const u = String(im.data_url || "");
      if (u.startsWith("data:image/") && u.length < 9000000) images.push({ name: String(im.name || "image"), url: u });
    }
  }
  if (images && !message) message = "Look at the attached image.";
  if (!message) message = "Hello";

  const sys = SYSTEM_BASE + skillExtra(body, req);
  const msgs = [{ role: "system", content: sys }];
  for (const m of (Array.isArray(body.history) ? body.history : []).slice(-14)) {
    if (m && (m.role === "user" || m.role === "assistant") && String(m.content || "").trim()) {
      msgs.push({ role: m.role, content: String(m.content) });
    }
  }
  const msgsTextOnly = msgs.slice();
  if (images.length) {
    const parts = [{ type: "text", text: message }];
    for (const im of images) parts.push({ type: "image_url", image_url: { url: im.url } });
    msgs.push({ role: "user", content: parts });
    const note = "User attached " + images.length + " image(s): " + images.map((i) => i.name).join(", ") +
      ". This model cannot view images. Tell the user, or ask them to describe the image.";
    msgsTextOnly.push({ role: "user", content: (message + "\n\n" + note).trim() });
  } else {
    msgs.push({ role: "user", content: message });
    msgsTextOnly.push({ role: "user", content: message });
  }

  try {
    if (images.length) {
      // Try with images first. If the model rejects them, retry text-only.
      const r = await fetch(NVIDIA_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + key, Accept: "text/event-stream" },
        body: JSON.stringify({ model: nvModel, messages: msgs, stream: true }),
      });
      if (r.ok) {
        // Stream the body we already opened.
        const reader = r.body.getReader();
        const dec = new TextDecoder();
        let buf = "", inThink = false, sawText = false, done = false;
        const endThink = () => { if (inThink) { inThink = false; emit({ type: "thinking_end", seconds: Math.max(1, Math.round((Date.now() - started) / 1000)) }); } };
        while (!done) {
          const chunk = await reader.read();
          if (chunk.done) break;
          buf += dec.decode(chunk.value, { stream: true });
          let idx;
          while ((idx = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
            if (!line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (!payload) continue;
            if (payload === "[DONE]") { done = true; break; }
            let obj; try { obj = JSON.parse(payload); } catch (e) { continue; }
            const choice = (obj.choices || [{}])[0] || {};
            const delta = choice.delta || choice.message || {};
            const reasoning = delta.reasoning_content || delta.reasoning;
            if (reasoning) { if (!inThink) { inThink = true; emit({ type: "thinking_start" }); } emit({ type: "thinking", delta: reasoning }); }
            if (delta.content) { endThink(); sawText = true; emit({ type: "text", delta: delta.content }); }
          }
        }
        endThink();
        if (!sawText) emit({ type: "error", message: "NVIDIA returned an empty reply." });
        emit({ type: "done", model: modelId, seconds: Number(((Date.now() - started) / 1000).toFixed(1)) });
      } else {
        try { await r.text(); } catch (e) {}
        emit({ type: "status", text: "This model cannot read images. Sending text only." });
        await streamNvidia(res, { msgs: msgsTextOnly, nvModel, modelId, started });
      }
    } else {
      await streamNvidia(res, { msgs, nvModel, modelId, started });
    }
  } catch (e) {
    emit({ type: "error", message: "NVIDIA request failed: " + (e && e.message ? e.message : String(e)) });
  }
  try { res.end(); } catch (e) {}
};
