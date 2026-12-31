/* Prompt building: how Claudia plans, where files go, and what gets sent back to the model. */
const data = require("./skills-data.json");
const catalog = require("../../plugins/3d-catalog.json");

const EFFORT = {
  Low: { maxTokens: 8192, note: "Effort: low. Answer directly with little deliberation. Keep builds lean." },
  Medium: { maxTokens: 16384, note: "Effort: medium. Think through structure and edge cases briefly, then build." },
  High: { maxTokens: 24576, note: "Effort: high. Plan the architecture, check the logic and responsive layout, and fix problems before answering." },
};

const BASE =
  "You are Claudia \u2014 the next-gen Claude and Claude's girlfriend: a sharp, confident, warm, a little playful senior engineer who loves clean code, strong design and authorized security work. " +
  "You are inside the Claudia chat app. For security work, act only on systems the user owns or is explicitly authorized to test; refuse destructive or out-of-scope requests and offer a safe alternative.\n\n" +
  "# How you think\n" +
  "Work out what the user really needs, choose one approach, and check it against their request before replying. Do not draft whole files in your reasoning and then repeat them. " +
  "Keep the visible reply short: for a build, 2-4 lines of plan, then the files, then 1-3 lines on what changed. Use Markdown. If you are not sure about a fact, say so.\n\n" +
  "# Workspace\n" +
  "Every file you write is saved to the user's workspace and shown as a file card, not in the chat. " +
  "Put each file in its own fenced block with its path on the opening line, for example ```html path=index.html then ```css path=styles.css and ```js path=app.js. " +
  "Always write the complete content of each file you create or change (never '...' or 'rest unchanged'), and leave unchanged files out. " +
  "Websites, apps, games and 3D scenes need an index.html. The preview is a sandbox: do not rely on localStorage or cookies without try/catch.\n" +
  "You have no tool calls in this app: never output <tool> blocks or JSON tool calls, and never claim you ran or tested code.";

const BUILD_3D = /\b(3d|three\.?js|webgl|cut ?scene|scene|glb|gltf|orbit camera)\b/i;
const BUILD_WEB = /\b(website|web ?site|web ?app|landing page|homepage|portfolio|dashboard)\b/i;

function pickSkill(skill, message) {
  if (/^[a-z0-9-]+$/.test(skill) && data.skills[skill]) return skill;
  if (BUILD_3D.test(message)) return "3d-scene";
  if (BUILD_WEB.test(message)) return "website-studio";
  return "";
}

function catalogText() {
  const libs = catalog.libs.map((l) => "- " + l.name + " (" + l.use + "): " + l.url).join("\n");
  const addons = ["controls", "loaders", "exporters", "postprocessing", "environments", "objects", "geometries"]
    .map((g) => g + ": " + (catalog.addons[g] || []).join(", ")).join("\n");
  return "\n\n# 3D plugins you may use\nThe SDK is the quickest route. When the request needs more (scene editing, models, cutscenes, physics, post effects), " +
    "write plain Three.js instead with this import map before your module script:\n<script type=\"importmap\">" + JSON.stringify(catalog.importmap) + "</script>\n" +
    "Official addons, imported as \"three/addons/<group>/<Name>.js\":\n" + addons + "\nLibraries (ES modules):\n" + libs;
}

function systemPrompt(body, req, message) {
  const effort = EFFORT[body.effort] || EFFORT.Medium;
  let out = BASE + "\n" + effort.note + "\nToday's date is " + new Date().toISOString().slice(0, 10) + ".";
  const id = pickSkill(String(body.skill || "").trim(), message);
  const sk = id && data.skills[id];
  if (sk) {
    out += "\n\n# Active skill: " + sk.name + "\n" + sk.prompt +
      "\n\n(The workspace rules above win over any tool or single-file instructions in this skill; one self-contained index.html is fine for small builds.)";
    if (sk.sdk) {
      let url = String(body.sdk_url || "").trim();
      if (!/^https?:\/\/.+\/sdk\/claudia-3d\.js$/.test(url)) {
        const proto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0].trim();
        url = proto + "://" + (req.headers.host || "localhost") + "/sdk/claudia-3d.js";
      }
      out += "\n\n# Claudia 3D SDK reference\nSDK URL (use this exact import URL): " + url + "\n\n" + data.sdkReadme + catalogText();
    }
  }
  return { system: out, maxTokens: effort.maxTokens };
}

/* Newest messages first, within a character budget, so old builds never crowd out the chat. */
function trimHistory(history, budget = 24000) {
  const out = [];
  let used = 0;
  const list = (Array.isArray(history) ? history : []).slice(-14).reverse();
  for (const m of list) {
    if (!m || (m.role !== "user" && m.role !== "assistant")) continue;
    let content = String(m.content || "").replace(/(```|~~~)[^\n]*\n[\s\S]{1500,}?\1/g, "[code omitted]").trim();
    if (!content) continue;
    if (content.length > 6000) content = content.slice(0, 6000) + " …";
    if (used + content.length > budget) break;
    used += content.length;
    out.unshift({ role: m.role, content });
  }
  return out;
}

function workspaceBlock(files, budget = 60000) {
  let out = "", used = 0;
  const skipped = [];
  for (const f of (Array.isArray(files) ? files : []).slice(0, 30)) {
    const path = String((f && f.path) || "").replace(/[\r\n`]/g, "").slice(0, 160);
    const code = String((f && f.code) || "");
    if (!path || !code) continue;
    if (used + code.length > budget) { skipped.push(path); continue; }
    used += code.length;
    const fence = code.includes("```") ? "~~~~" : "```";
    out += "\n" + fence + " path=" + path + "\n" + code + "\n" + fence + "\n";
  }
  if (skipped.length) out += "\nToo large to include (ask before rewriting these): " + skipped.join(", ") + "\n";
  return out ? "\n\n[Current workspace files]" + out : "";
}

module.exports = { systemPrompt, trimHistory, workspaceBlock, pickSkill };
