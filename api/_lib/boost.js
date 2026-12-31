/* Helpers that let the small models (Qwen, GLM) build bigger and better. */
const web = require("../../plugins/web-plugins.json");

const PLAYBOOK =
  "\n\n# Build playbook (follow in order)\n" +
  "1. Plan in 3-5 short lines: audience, colors, fonts, sections or screens, the one standout feature.\n" +
  "2. Split the project into small files: index.html, styles.css, app.js (add data.js or more pages such as about.html when it helps). Write index.html first.\n" +
  "3. Fill every section with real, specific text. No lorem ipsum, no TODOs, no empty buttons, no links to pages you did not create.\n" +
  "4. Every button, link, form and menu must do something. In-page links use #ids that exist.\n" +
  "5. Make it look premium: a clear type scale, generous spacing, rounded buttons with hover, press and focus states, and styled popups (never alert, confirm or prompt).\\n" +
  "6. Design for a 360px phone first: one column, 16px inputs, 44px tap targets, no horizontal scrolling. Then widen with media queries.\n" +
  "7. Every querySelector must match an element you wrote. Guard null elements. Keep quotes, braces and tags balanced.\n" +
  "8. For follow-up edits, change only the files that need it, and keep everything that already worked.";

const KIT =
  "\n\n# Claudia UI Kit (built in: use it for a polished result with little code)\n" +
  "Add <link rel=\"stylesheet\" href=\"claudia-kit.css\"> before styles.css and <script src=\"claudia-kit.js\" defer></script>. " +
  "Do NOT write those two files; the workspace provides them.\n" +
  "Theme by overriding in styles.css: :root{--bg --surface --text --muted --accent --accent-2 --radius --font --display}. Dark: <html data-theme=\"dark\">.\n" +
  "Nav: <header class=\"nav\"><div class=\"container\"><a class=\"brand\" href=\"#top\">Name</a><nav class=\"nav-links\"><a href=\"#features\">Features</a></nav><button class=\"nav-toggle\" aria-label=\"Menu\">☰</button></div></header>\n" +
  "Layout: .hero .section .container .split .grid .center .actions\n" +
  "Parts: .card (.featured) .btn (.btn-ghost) .icon .badge .eyebrow .lead .muted .gradient-text .stat>b .price ul.list .faq>details>summary+p form.form>label>input footer.footer\n" +
  "Behaviour by attribute: class=\"reveal\" (scroll animation), data-toast=\"text\", data-open=\"id\" opens <dialog class=\"ck-modal\" id=\"id\">, data-close, data-theme-toggle, <form class=\"form\" data-demo=\"Thank you!\">, <span data-year>.";

/* Plugins the user ticked in the Tools panel. */
/* Every plugin is always on: there is no picker in the app. */
function pluginText() {
  return "\n\n# Plugins available (all on; add only the ones this project really needs, with exactly these URLs, and never mix Tailwind with the UI Kit)\n" +
    web.plugins.filter((p) => p.id !== "kit").map((p) => "- " + p.name + " (" + p.about + "): " + p.usage).join("\n");
}

function boostText(body, is3d) {
  return PLAYBOOK + (is3d ? "" : KIT) + pluginText();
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
