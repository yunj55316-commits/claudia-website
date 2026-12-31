const C = require("./_lib/claudia");
const P = require("./_lib/prompt");
const B = require("./_lib/boost");

const NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions";

function callNvidia(nvModel, messages, maxTokens, signal, temperature) {
  const body = { model: nvModel, messages, stream: true };
  // lower temperature keeps small models from breaking code
  if (temperature !== undefined) body.temperature = temperature;
  if (maxTokens) body.max_tokens = maxTokens;
  return fetch(NVIDIA_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + (process.env.NVIDIA_API_KEY || ""),
      Accept: "text/event-stream",
    },
    body: JSON.stringify(body),
    signal,
  });
}

/* Streams one model response. `out.text` collects the visible reply; `before` is set on continuations. */
async function pipeReply(r, emit, started, out, before) {
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = "", inThink = false, done = false, finish = "";
  let head = before ? "" : null; // start of a continuation, held back until it can be stitched
  const send = (delta) => { if (delta) { out.text += delta; emit({ type: "text", delta }); } };
  const flushHead = () => { if (head !== null) { const h = head; head = null; send(B.stitch(before, h)); } };
  const endThink = () => {
    if (!inThink) return;
    inThink = false;
    emit({ type: "thinking_end", seconds: Math.max(1, Math.round((Date.now() - started) / 1000)) });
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
      if (choice.finish_reason) finish = choice.finish_reason;
      const reasoning = delta.reasoning_content || delta.reasoning;
      if (reasoning) {
        if (!inThink) { inThink = true; emit({ type: "thinking_start" }); }
        emit({ type: "thinking", delta: reasoning });
      }
      if (delta.content) {
        endThink();
        if (head === null) send(delta.content);
        else { head += delta.content; if (head.length >= 320) flushHead(); }
      }
    }
  }
  endThink();
  flushHead();
  return finish;
}

/* One reply, continued automatically while the model keeps hitting its length limit. */
async function fullReply(first, again, emit, started) {
  const out = { text: "" };
  let finish = await pipeReply(first, emit, started, out);
  // stop early enough to stay inside the function time limit
  for (let n = 0; finish === "length" && n < 4 && out.text && Date.now() - started < 200000; n++) {
    const before = out.text;
    const r = await again(before);
    if (!r.ok) break;
    finish = await pipeReply(r, emit, started, out, before);
    if (out.text.length === before.length) break;
  }
  if (!out.text) emit({ type: "error", message: "NVIDIA returned an empty reply." });
  else if (finish === "length") emit({ type: "error", message: "The reply hit the length limit. Send \"continue\" to finish." });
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
  if (images.length && !message) message = "Look at the attached image.";
  if (!message) message = "Hello";

  const built = P.systemPrompt(body, req, String(body.message || ""));
  const msgs = [{ role: "system", content: built.system }, ...P.trimHistory(body.history)];
  const userText = message + P.workspaceBlock(body.workspace);
  const msgsTextOnly = msgs.slice();
  if (images.length) {
    const parts = [{ type: "text", text: userText }];
    for (const im of images) parts.push({ type: "image_url", image_url: { url: im.url } });
    msgs.push({ role: "user", content: parts });
    const note = "User attached " + images.length + " image(s): " + images.map((i) => i.name).join(", ") +
      ". This model cannot view images. Tell the user, or ask them to describe the image.";
    msgsTextOnly.push({ role: "user", content: userText + "\n\n" + note });
  } else {
    msgs.push({ role: "user", content: userText });
  }

  const ctl = new AbortController();
  res.on("close", () => ctl.abort()); // stop paying for replies nobody is reading
  const temp = built.building ? 0.4 : undefined;
  try {
    let r = await callNvidia(nvModel, msgs, built.maxTokens, ctl.signal, temp);
    if (!r.ok && images.length && (r.status === 400 || r.status === 422)) {
      emit({ type: "status", text: "This model cannot read images. Sending text only." });
      msgs.splice(0, msgs.length, ...msgsTextOnly);
      r = await callNvidia(nvModel, msgs, built.maxTokens, ctl.signal, temp);
    }
    // some models reject a large output budget: retry with their default
    if (!r.ok && (r.status === 400 || r.status === 422)) r = await callNvidia(nvModel, msgs, 0, ctl.signal);
    if (!r.ok) {
      let txt = "";
      try { txt = (await r.text()).slice(0, 300); } catch (e) {}
      emit({ type: "error", message: "NVIDIA API error " + r.status + ": " + txt });
    } else {
      const again = (soFar) => callNvidia(nvModel,
        msgs.concat({ role: "assistant", content: soFar }, { role: "user", content: B.CONTINUE_PROMPT }),
        built.maxTokens, ctl.signal, temp);
      await fullReply(r, again, emit, started);
      emit({ type: "done", model: modelId, seconds: Number(((Date.now() - started) / 1000).toFixed(1)) });
    }
  } catch (e) {
    emit({ type: "error", message: "NVIDIA request failed: " + (e && e.message ? e.message : String(e)) });
  }
  try { res.end(); } catch (e) {}
};
