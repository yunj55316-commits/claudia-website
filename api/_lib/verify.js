/* The agent's "check" tool: static checks on the files a reply wrote.
   Nothing is executed. Rules stay conservative, because a false alarm costs a repair pass. */
const vm = require("vm");
require("../../js/workspace.js"); // the same parser the browser uses, so both see the same files
const W = globalThis.ClaudiaWorkspace;

const PROVIDED = ["claudia-kit.css", "claudia-kit.js", "claudia-3d.js"];
const base = (p) => String(p || "").split(/[?#]/)[0].split("/").pop().toLowerCase();

function filesIn(text) {
  return W.parse(text).parts.filter((p) => p.type === "file").map((p) => p.file);
}

function syntaxError(code) {
  // modules need a different parser, so they are not judged here
  if (/^\s*(import\s*[\w{*"']|export\s)|\bimport\.meta\b|^await\s/m.test(code)) return "";
  try { new vm.Script(code); return ""; } catch (e) { return e.name === "SyntaxError" ? e.message : ""; }
}

function braces(css) {
  const bare = css.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, "");
  return (bare.match(/{/g) || []).length - (bare.match(/}/g) || []).length;
}

/* changed: files from this reply. workspace: files that already existed. */
function verify(changed, workspace) {
  const all = W.merge((workspace || []).filter((f) => f && f.path && typeof f.code === "string"), changed);
  const names = new Set(all.map((f) => base(f.path)).concat(PROVIDED));
  const everything = all.map((f) => f.code).join("\n");
  const dynamicIds = /\bid\s*=\s*["'`][^"'`>]*\$\{|\.id\s*=\s*[^"'`\s]|\bid\s*=\s*["']["']?\s*\+|setAttribute\(\s*["']id["']/.test(everything);
  const issues = [];
  const add = (path, message) => { if (issues.length < 12) issues.push({ path, message }); };

  for (const f of changed) {
    const code = f.code, path = f.path, ext = path.split(".").pop().toLowerCase();
    if (f.open) { add(path, "The file is cut off (its code block never closes)."); continue; }
    if (/(\/\/|\/\*|<!--)\s*(\.\.\.|…)?\s*(the )?(rest|remainder) of (the |your )?(code|file|styles|content)|(\/\/|\/\*|<!--)[^\n]*(remains? unchanged|same as before)/i.test(code)) {
      add(path, "Contains a placeholder instead of the complete code.");
    }
    if (ext === "js" || ext === "mjs") {
      const e = syntaxError(code);
      if (e) add(path, "JavaScript syntax error: " + e);
      if (!dynamicIds) {
        for (const m of code.matchAll(/getElementById\(\s*["']([\w-]+)["']\s*\)/g)) {
          const id = m[1].replace(/-/g, "\\-");
          if (!new RegExp("\\bid\\s*=\\s*[\"']?" + id + "(?![\\w-])").test(everything)) add(path, "Looks up #" + m[1] + " but no element has that id.");
        }
      }
    } else if (ext === "json") {
      try { JSON.parse(code); } catch (e) { add(path, "Invalid JSON: " + e.message); }
    } else if (ext === "css") {
      const n = braces(code);
      if (n) add(path, "Unbalanced braces (" + (n > 0 ? n + " never closed" : -n + " extra closing") + ").");
    } else if (ext === "html" || ext === "htm") {
      for (const m of code.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
        const type = (/\btype\s*=\s*["']?([^"'\s>]+)/i.exec(m[1]) || [])[1];
        if (type && !/javascript/i.test(type)) continue;
        const e = syntaxError(m[2]);
        if (e) add(path, "Inline script syntax error: " + e);
      }
      const markup = code.replace(/<!--[\s\S]*?-->|(<script\b[^>]*>)[\s\S]*?<\/script>/gi, "$1");
      for (const m of markup.matchAll(/<(?:script\b[^>]*?\ssrc|link\b[^>]*?\shref|a\b[^>]*?\shref)\s*=\s*["']([^"']+)["']/gi)) {
        const url = m[1];
        if (/^([a-z]+:|\/\/|#)|\$\{|\{\{/i.test(url) || !/\.(js|mjs|css|html?)([?#]|$)/i.test(url)) continue;
        if (!names.has(base(url))) add(path, "Links to \"" + url + "\", which does not exist.");
      }
    }
  }
  return issues;
}

const fixPrompt = (issues) =>
  "Automated checks on the files you just wrote found these problems:\n" +
  issues.map((i) => "- " + i.path + ": " + i.message).join("\n") +
  "\n\nFix them. Send the complete corrected content of only the files that need changes (or the missing files), " +
  "each in its own fenced block with path=... on the opening line. Keep everything else that already works. Add one short sentence about the fix.";

module.exports = { verify, filesIn, fixPrompt };
