const C = require("./_lib/claudia");
const P = require("./_lib/prompt");
const B = require("./_lib/boost");
const Agents = require("./_lib/agents");
const V = require("./_lib/verify");
const W = globalThis.ClaudiaWorkspace;

function callAgent(agent, messages, maxTokens, signal, temperature) {
  const body = { model: Agents.modelName(agent), messages, stream: true };
  if (temperature === undefined) temperature = agent.temperature;
  if (maxTokens && agent.maxTokens) maxTokens = Math.min(maxTokens, agent.maxTokens);
  // lower temperature keeps small models from breaking code
  if (temperature !== undefined) body.temperature = temperature;
  if (maxTokens) body.max_tokens = maxTokens;
  return fetch(agent.url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + (process.env[agent.keyEnv] || ""),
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
  if (!out.text) emit({ type: "error", message: "The model returned an empty reply. Please try again." });
  return { text: out.text, finish };
}

/* The agent loop after a build: check the files, repair what fails, check again. */
async function checkAndRepair(reply, workspace, askFix, emit, step, started) {
  let changed = V.filesIn(reply.text);
  if (!changed.length) {
    step("check", "done", "Reviewed the answer", "No files changed");
    return reply.finish;
  }
  let finish = reply.finish, said = reply.text;
  for (let round = 1; ; round++) {
    const id = "check" + round;
    step(id, "active", round === 1 ? "Checking the files" : "Checking again", changed.length + (changed.length === 1 ? " file" : " files"));
    const issues = V.verify(changed, workspace);
    if (!issues.length) {
      step(id, "done", round === 1 ? "Checked the files" : "Checked again", "No problems found by static checks");
      return finish;
    }
    const summary = issues.length + (issues.length === 1 ? " problem" : " problems");
    const notes = issues.map((i) => i.path + ": " + i.message);
    step(id, "warn", "Found " + summary, "", notes);
    // two repair rounds at most, and never start one close to the function time limit
    if (round > 2 || Date.now() - started > 170000) return finish;
    step("fix" + round, "active", "Fixing " + summary, "");
    const r = await askFix(said, V.fixPrompt(issues));
    if (!r.ok) {
      step("fix" + round, "warn", "Could not run the repair", "Model API error " + r.status);
      return finish;
    }
    emit({ type: "text_start" });
    const out = { text: "" };
    finish = await pipeReply(r, emit, started, out);
    const fixed = V.filesIn(out.text);
    if (!fixed.length) {
      step("fix" + round, "warn", "No corrected files came back", "");
      return finish;
    }
    step("fix" + round, "done", "Repaired", fixed.map((f) => f.path).join(", "));
    said = out.text;
    workspace = W.merge(workspace, changed);
    changed = fixed;
  }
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
  const agent = Agents.find(modelId);
  if (!agent) return C.json(res, 400, { error: "Unknown model. Pick one from the model menu." });

  const plan = C.planOf(user);
  if (!C.PLANS[plan].models.includes(modelId)) {
    let need = "pro";
    for (const pid of C.PLAN_ORDER) {
      if (C.PLANS[pid].models.includes(modelId)) { need = pid; break; }
    }
    const label = agent.label;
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
  if (!Agents.ready(agent)) {
    emit({ type: "error", message: agent.keyEnv + " is not set on the server." });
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
  // the timeline the chat shows: only real stages of this request are reported
  const step = (id, state, label, detail, notes) => {
    if (built.building) emit({ type: "agent", id, state, label, detail: detail || "", notes });
  };
  const workspace = Array.isArray(body.workspace) ? body.workspace.filter((f) => f && f.path && typeof f.code === "string") : [];
  step("read", "done", "Read your request", workspace.length ? workspace.length + " workspace " + (workspace.length === 1 ? "file" : "files") + " loaded" : images.length ? images.length + " image(s) attached" : "New project");
  if (built.skill) step("skill", "done", "Loaded skill", built.skill);
  step("work", "active", "Planning and building", agent.label);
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
    let r = await callAgent(agent, msgs, built.maxTokens, ctl.signal, temp);
    if (!r.ok && images.length && (r.status === 400 || r.status === 422)) {
      emit({ type: "status", text: "This model cannot read images. Sending text only." });
      msgs.splice(0, msgs.length, ...msgsTextOnly);
      r = await callAgent(agent, msgs, built.maxTokens, ctl.signal, temp);
    }
    // some models reject a large output budget: retry with their default
    if (!r.ok && (r.status === 400 || r.status === 422)) r = await callAgent(agent, msgs, 0, ctl.signal);
    if (!r.ok) {
      let txt = "";
      try { txt = (await r.text()).slice(0, 300); } catch (e) {}
      emit({ type: "error", message: "Model API error " + r.status + ": " + txt });
    } else {
      const again = (soFar) => callAgent(agent,
        msgs.concat({ role: "assistant", content: soFar }, { role: "user", content: B.CONTINUE_PROMPT }),
        built.maxTokens, ctl.signal, temp);
      const reply = await fullReply(r, again, emit, started);
      let finish = reply.finish;
      if (reply.text) {
        step("work", "done", "Planned and built", agent.label);
        if (built.building) {
          const askFix = (said, ask) => callAgent(agent,
            msgs.concat({ role: "assistant", content: said }, { role: "user", content: ask }),
            built.maxTokens, ctl.signal, 0.2);
          finish = await checkAndRepair(reply, workspace, askFix, emit, step, started);
        }
      }
      if (reply.text && finish === "length") emit({ type: "error", message: "The reply hit the length limit. Send \"continue\" to finish." });
      emit({ type: "done", model: modelId, seconds: Number(((Date.now() - started) / 1000).toFixed(1)) });
    }
  } catch (e) {
    emit({ type: "error", message: "Model request failed: " + (e && e.message ? e.message : String(e)) });
  }
  try { res.end(); } catch (e) {}
};
