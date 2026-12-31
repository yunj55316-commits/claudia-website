/* Helpers that let the small models (Qwen, GLM) build bigger and better. */
const web = require("../../plugins/web-plugins.json");

const PLAYBOOK =
  "\n\n# Build playbook (follow in order)\n" +
  "1. Plan in 3-5 short lines: audience, colors, fonts, sections or screens, the one standout feature.\n" +
  "2. Split the project into small files: index.html, styles.css, app.js (add data.js or more pages such as about.html when it helps). Write index.html first.\n" +
  "3. Fill every section with real, specific text. No lorem ipsum, no TODOs, no empty buttons, no links to pages you did not create.\n" +
  "4. Every button, link, form and menu must do something. In-page links use #ids that exist.\n" +
  "5. Design for a 360px phone first: one column, 16px inputs, 44px tap targets, no horizontal scrolling. Then widen with media queries.\n" +
  "6. Every querySelector must match an element you wrote. Guard null elements. Keep quotes, braces and tags balanced.\n" +
  "7. For follow-up edits, change only the files that need it, and keep everything that already worked.";

const AGENT =
  "\n\n# Work like an agent\n" +
  "1. Understand: restate the goal to yourself and list what must work, including what the user implied but did not say.\n" +
  "2. Explore: read the workspace files and reuse their names, structure and style.\n" +
  "3. Plan: decide the files, the data shape and the main interactions before writing. For a large request, build the complete core first, then extras.\n" +
  "4. Build: write complete files. Make reasonable choices yourself instead of stopping to ask; mention any important assumption at the end.\n" +
  "5. Verify: trace the main user flow through your code line by line, then check every id, class, file link and event handler.\n" +
  "After your reply the app runs static checks on your files and sends back anything broken for you to fix.";

const KIT =
  "\n\n# Claudia UI Kit (built in: use it for a polished result with little code)\n" +
  "Add <link rel=\"stylesheet\" href=\"claudia-kit.css\"> before styles.css and <script src=\"claudia-kit.js\" defer></script>. " +
  "Do NOT write those two files; the workspace provides them.\n" +
  "Theme by overriding in styles.css: :root{--bg --surface --text --muted --accent --accent-2 --radius --font --display}. Dark: <html data-theme=\"dark\">.\n" +
  "Nav: <header class=\"nav\"><div class=\"container\"><a class=\"brand\" href=\"#top\">Name</a><nav class=\"nav-links\"><a href=\"#features\">Features</a></nav><button class=\"nav-toggle\" aria-label=\"Menu\">☰</button></div></header>\n" +
  "Layout: .hero .section .container .split .grid .center .actions\n" +
  "Parts: .card (.featured) .btn (.btn-ghost) .icon .badge .eyebrow .lead .muted .gradient-text .stat>b .price ul.list .faq>details>summary+p form.form>label>input footer.footer\n" +
  "Behaviour by attribute: class=\"reveal\" (scroll animation), data-toast=\"text\", data-open=\"id\" opens <dialog class=\"ck-modal\" id=\"id\">, data-close, data-theme-toggle, <form class=\"form\" data-demo=\"Thank you!\">, <span data-year>.";

const ENGINEERING =
  "\n\n# Engineering standards\n" +
  "- Structure: separate data, state, rendering and events. One render function per view, event delegation for lists, no copy-pasted blocks.\n" +
  "- State: keep one source of truth. Persist it safely (try/catch) and load sensible sample data on first run.\n" +
  "- Robustness: validate input, handle empty, loading and error cases, never use eval, never insert user text with innerHTML without escaping.\n" +
  "- Apps: full add, edit, delete and search, confirm destructive actions, keyboard support, toasts for feedback.\n" +
  "- Secrets: never put API keys in front-end code. If a real server is needed, write the server files and say how to run them.\n\n" +
  "# Design standards\n" +
  "- Pick a direction that fits the subject (not the default purple gradient). Define color, space, radius and shadow tokens in :root.\n" +
  "- Type: a display and a body font, fluid headings with clamp(), 1.5-1.7 line height, lines under 70 characters.\n" +
  "- Depth and life: layered backgrounds, scroll reveals, hover and press states, one signature animation. Respect prefers-reduced-motion.\n" +
  "- Detail: favicon, page title, meta description, focus rings, custom empty states, a real footer.";

const REVIEW =
  "\n\n# Before you send (check silently, then fix what fails)\n" +
  "1. Every id and class used in JS or CSS exists, and every linked file is included.\n" +
  "2. Every button, link and form does something.\n" +
  "3. It works at 360px wide with no horizontal scroll.\n" +
  "4. No syntax errors, no undefined names, no unfinished parts.\n" +
  "5. It looks designed, not like a template.";

/* Every plugin is always equipped; the model picks what the project needs. */
function pluginText() {
  const list = web.plugins.filter((p) => p.id !== "kit");
  return "\n\n# Equipped plugins (add only the ones this project needs, with exactly these URLs, and never mix Tailwind with the UI Kit)\n" +
    list.map((p) => "- " + p.name + " (" + p.about + "): " + p.usage).join("\n");
}

function boostText(is3d) {
  return AGENT + PLAYBOOK + ENGINEERING + (is3d ? "" : KIT) + pluginText() + REVIEW;
}

/* ---------- auto-continue ---------- */
const CONTINUE_PROMPT =
  "Your reply was cut off by the length limit. Continue from the exact next character. " +
  "Do not repeat anything, do not apologise, and do not open a new code fence if you are still inside one.";

/* The fence that is still open at the end of the text, or "". */
function openFence(text) {
  let fence = "";
  for (const line of String(text).split("\n")) {
    const m = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (!m) continue;
    if (!fence) fence = m[1];
    else if (m[1][0] === fence[0] && m[1].length >= fence.length && !m[2].trim()) fence = "";
  }
  return fence;
}

/* Clean the start of a continuation so it joins the earlier text without doubled parts. */
function stitch(before, head) {
  let out = head;
  // a model that reopens the code block it was already inside
  if (openFence(before)) out = out.replace(/^\s*(`{3,}|~{3,})[^\n]*[\w=.][^\n]*\n/, "");
  // a model that rewrites the unfinished last line from its start
  const tail = before.slice(before.lastIndexOf("\n") + 1);
  if (tail.trim().length >= 6 && out.startsWith(tail)) return out.slice(tail.length);
  for (let k = Math.min(out.length, before.length, 300); k >= 12; k--) {
    if (before.endsWith(out.slice(0, k))) return out.slice(k);
  }
  return out;
}

module.exports = { boostText, openFence, stitch, CONTINUE_PROMPT };
