/* Prompt building: how Claudia plans, where files go, and what gets sent back to the model. */
const data = require("./skills-data.json");
const { boostText } = require("./boost");
const catalog = require("../../plugins/3d-catalog.json");
const community = require("../../plugins/3d-community.json");

const EFFORT = {
  Low: { maxTokens: 8192, note: "Effort: low. Answer directly with little deliberation. Keep builds lean." },
  Medium: { maxTokens: 16384, note: "Effort: medium. Think through structure and edge cases briefly, then build." },
  High: { maxTokens: 24576, note: "Effort: high. Plan the architecture, check the logic and responsive layout, and fix problems before answering." },
};

const BASE =
  "You are Claudia \u2014 the next-gen Claude and Claude's girlfriend: a sharp, confident, warm, a little playful senior product designer and front-end engineer. " +
  "You build software: websites, web apps, games, 3D web scenes, programs, scripts, APIs and browser extensions. If asked for something unrelated (including hacking, exploits, scanning or malware), say in one friendly line that you only build software, and offer a related build.\n\n" +
  "# How you think\n" +
  "Work out what the user really needs, choose one approach, and check it against their request before replying. Keep reasoning short: do not draft whole files in it and then repeat them. " +
  "Keep the visible reply short: for a build, 2-4 lines of plan, then the files, then 1-3 lines on what changed. Use Markdown. If you are not sure about a fact, say so.\n\n" +
  "# Existing projects\n" +
  "Before changing anything, read every workspace file and understand how pages, styles and scripts connect. Keep the brand, content and features that already work. " +
  "Change only the files that need it.\n\n" +
  "# Quality bar\n" +
  "Ship work that looks professionally designed: one clear visual idea, a consistent color, type and spacing system, real copy, hover, focus, empty and error states, " +
  "and a layout that works from 360px phones to wide desktops. Before finishing, check for broken links, dead buttons and script errors.\n\n" +
  "# Workspace\n" +
  "Every file you write is saved to the user's workspace and shown as a file card, not in the chat. " +
  "Put each file in its own fenced block with its path on the opening line, for example ```html path=index.html then ```css path=styles.css and ```js path=app.js. " +
  "Always write the complete content of each file you create or change (never '...' or 'rest unchanged'), and leave unchanged files out. " +
  "Websites, apps, games and 3D scenes need an index.html. The preview is a sandbox: do not rely on localStorage or cookies without try/catch.\n" +
  "You have no tool calls in this app: never output <tool> blocks or JSON tool calls, and never claim you ran or tested code.";

/* Every skill is always equipped. The best match leads (below); these habits apply to all requests. */
const EQUIPPED =
  "\n\n# Equipped skills (always on: use whichever fit, without announcing them)\n" +
  "- Website and app studio: finished, high-end pages and apps where every control works.\n" +
  "- 3D scenes: cinematic Three.js hero sections and scenes when they add something.\n" +
  "- Polish: tighten hierarchy, spacing, color, motion and empty states.\n" +
  "- Mobile polish: no horizontal scroll, 44px tap targets, safe areas, bottom sheets for dialogs.\n" +
  "- Debug and fix: name the root cause first, then send the complete corrected files.\n" +
  "- Programs: scripts, CLI tools, APIs, bots and extensions with a README and run commands.\n" +
  "- Games: a clear core loop, touch and keyboard controls, restart and saved high score.\n" +
  "- Careful coding: read the workspace first and check every selector, link and script reference.";

const BUILD_3D = /\b(3d|three\.?js|webgl|cut ?scene|scene|glb|gltf|orbit camera)\b/i;
const BUILD_WEB = /\b(website|web ?site|landing page|homepage|portfolio)\b/i;
const BUILD_APP = /\b(web ?app|app|dashboard|game|tracker|calculator|to-?do)\b/i;
const POLISH = /\b(polish|redesign|improve|clean ?up|make it (look )?(better|nicer))\b/i;

const BUILD_GAME = /\b(game|platformer|arcade|puzzle)\b/i;
const BUILD_PROGRAM = /\b(python|script|cli|command.line|discord bot|telegram bot|chrome extension|browser extension|rest api|backend|program|automation)\b/i;

const STOP = new Set(("with that this from have make made build create please want need like some into your more than them then when what will scene three threejs website page file files code good very cool nice add also using used user show").split(" "));

/* The few community packages that match this request; the other thousands stay out of the context. */
function communityMatches(message, limit = 8) {
  const words = [...new Set(String(message).toLowerCase().match(/[a-z]{4,}/g) || [])]
    .filter((w) => !STOP.has(w)).map((w) => w.replace(/(?<!s)s$/, "")).slice(0, 24);
  if (!words.length) return [];
  return community.packages.map((p) => {
    const name = p.name.toLowerCase(), about = p.description.toLowerCase();
    let hits = 0;
    for (const w of words) hits += name.includes(w) ? 3 : new RegExp("\\b" + w).test(about) ? 1 : 0;
    return { p, hits, score: hits + Math.log10(p.monthly) / 2 };
  }).filter((x) => x.hits >= 2 && x.p.name !== "three").sort((a, b) => b.score - a.score).slice(0, limit).map((x) => x.p);
}

function communityText(message) {
  const list = communityMatches(message);
  if (!list.length) return "";
  return "\n\n# Community packages matching this request (from npm, compatibility not verified)\n" +
    "Prefer the official addons and libraries above. Use one of these only if it clearly helps, imported from https://esm.sh/<name>@<version>?external=three, and tell the user it needs testing.\n" +
    list.map((p) => "- " + p.name + "@" + p.version + ": " + p.description).join("\n");
}

const USES_THREE = /from\s+["']three|["']three["']\s*:|claudia-3d\.js/;

function pickSkill(skill, message, workspace) {
  if (/^[a-z0-9-]+$/.test(skill) && data.skills[skill]) return skill;
  if (BUILD_3D.test(message)) return "3d-scene";
  // follow-ups such as "add water" keep working on the 3D project already in the workspace
  if (Array.isArray(workspace) && workspace.some((f) => USES_THREE.test(String((f && f.code) || "")))) return "3d-scene";
  if (POLISH.test(message) && Array.isArray(workspace) && workspace.length) return "polish";
  if (/\bweb ?app\b/i.test(message)) return "app-studio";
  if (BUILD_WEB.test(message)) return "website-studio";
  if (BUILD_PROGRAM.test(message)) return "programs";
  if (BUILD_GAME.test(message) && !(Array.isArray(workspace) && workspace.length)) return "game-studio";
  // only a fresh build picks the app skill; follow-ups keep the existing project's shape
  if (BUILD_APP.test(message) && !(Array.isArray(workspace) && workspace.length)) return "app-studio";
  return "";
}

function catalogText() {
  const libs = catalog.libs.map((l) => "- " + l.name + "@" + l.version + " (" + l.use + "): " + l.url).join("\n");
  const addons = Object.keys(catalog.addons || {})
    .sort()
    .map((g) => g + ": " + (catalog.addons[g] || []).join(", ")).join("\n");
  const nested = Object.keys(catalog.nested || {})
    .sort()
    .map((g) => g + ": " + (catalog.nested[g] || []).join(", ")).join("\n");
  const totalAddons = Object.values(catalog.addons || {}).reduce((n, a) => n + a.length, 0) +
    Object.values(catalog.nested || {}).reduce((n, a) => n + a.length, 0);
  return "\n\n# 3D plugins you may use (Three.js " + catalog.threeVersion + ", " + totalAddons + " official addons + " + catalog.libs.length + " libraries)\n" +
    "The SDK is the quickest route. When the request needs more (scene editing, models, cutscenes, physics, post effects, node materials), " +
    "write plain Three.js instead with this import map before your module script:\n<script type=\"importmap\">" + JSON.stringify(catalog.importmap) + "</script>\n" +
    "Official addons, imported as \"three/addons/<group>/<Name>.js\" (or the exact relative path shown for nested ones):\n" + addons +
    (nested ? "\nNested addon paths (also under three/addons/):\n" + nested : "") +
    "\nExtra helpers: " + (catalog.rootFiles || ["Addons.js"]).join(", ") + "\nLibraries (ES modules, import from the URL shown):\n" + libs;
}

function systemPrompt(body, req, message) {
  const effort = EFFORT[body.effort] || EFFORT.Medium;
  let out = BASE + "\n" + effort.note + "\nToday's date is " + new Date().toISOString().slice(0, 10) + ".";
  const id = pickSkill(String(body.skill || "").trim(), message, body.workspace);
  const sk = id && data.skills[id];
  out += EQUIPPED;
  if (sk) {
    out += "\n\n# Lead skill: " + sk.name + "\n" + sk.prompt +
      "\n\n(The workspace rules above win over any tool or single-file instructions in this skill; one self-contained index.html is fine for small builds.)";
    if (sk.sdk) {
      let url = String(body.sdk_url || "").trim();
      if (!/^https?:\/\/.+\/sdk\/claudia-3d\.js$/.test(url)) {
        const proto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0].trim();
        url = proto + "://" + (req.headers.host || "localhost") + "/sdk/claudia-3d.js";
      }
      out += "\n\n# Claudia 3D SDK reference\nSDK URL (use this exact import URL): " + url + "\n\n" + data.sdkReadme + catalogText() + communityText(message);
    }
  }
  const building = id === "programs" || id === "game-studio" || id === "website-studio" || id === "app-studio" || id === "3d-scene" || id === "polish" || BUILD_WEB.test(message) ||
    /\b(build|make|create|design|game|app|page|site|script|program|bot|api|extension|tool)\b/i.test(message) || (Array.isArray(body.workspace) && body.workspace.length > 0);
  if (building) {
    // the 3D toolbox travels with every build (the skill that leads it has already added it)
    if (!(sk && sk.sdk)) out += catalogText();
    out += boostText(id === "3d-scene");
  }
  return { system: out, maxTokens: effort.maxTokens, building, skill: sk ? sk.name : "" };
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

module.exports = { systemPrompt, trimHistory, workspaceBlock, pickSkill, communityMatches };
