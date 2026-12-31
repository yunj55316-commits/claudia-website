/* Turns code in a reply into workspace files, so the chat stays readable. */
(function (root) {
  "use strict";
  var EXT = { html: "html", htm: "html", css: "css", js: "js", javascript: "js", jsx: "jsx", ts: "ts", typescript: "ts",
    tsx: "tsx", py: "py", python: "py", json: "json", svg: "svg", md: "md", markdown: "md", sh: "sh", bash: "sh", sql: "sql" };
  var DEFAULT_NAME = { html: "index.html", css: "styles.css", js: "app.js", svg: "image.svg", py: "main.py" };

  function cleanPath(p) {
    return String(p || "").replace(/\\/g, "/").replace(/["'`]/g, "").split("/")
      .filter(function (s) { return s && s !== "." && s !== ".."; }).join("/").slice(0, 160);
  }

  // info string: "html path=index.html", "js:app.js" or "css styles.css"
  function parseInfo(info) {
    var m = /^([\w+#-]*)(?:\s*:\s*|\s+)?(?:(?:path|file|filename)\s*=\s*)?(.*)$/.exec(info.trim()) || [];
    var lang = (m[1] || "").toLowerCase();
    var path = cleanPath(m[2]);
    if (!/\.[A-Za-z0-9]{1,8}$/.test(path) || /\s/.test(path)) path = "";
    return { lang: lang, path: path };
  }

  function toFile(info, lines, open) {
    var code = lines.join("\n");
    var path = info.path;
    var ext = EXT[info.lang];
    var wholeDoc = /^\s*<(!doctype html|html|svg)[\s>]/i.test(code);
    // short unnamed snippets stay in the chat as examples
    if (!path && !(wholeDoc && ext !== "md") && !(ext && ext !== "sh" && ext !== "md" && lines.length >= 40)) return null;
    if (!path) path = wholeDoc && /^\s*<svg/i.test(code) ? "image.svg" : DEFAULT_NAME[wholeDoc ? "html" : ext] || "file." + (ext || "txt");
    var lang = EXT[info.lang] || path.split(".").pop().toLowerCase();
    return { path: path, lang: lang, code: code, open: open };
  }

  /* -> { parts: [{type:"text",text} | {type:"file",file}] } ; handles half-streamed fences */
  function parse(text) {
    var lines = String(text || "").split("\n");
    var parts = [], prose = [], block = null, used = {};
    function flush() {
      var t = prose.join("\n").trim();
      if (t) parts.push({ type: "text", text: t });
      prose = [];
    }
    function close(open) {
      var file = toFile(block.info, block.lines, open);
      if (file) {
        // two unnamed blocks of the same kind must not overwrite each other
        if (!block.info.path && used[file.path]) file.path = file.path.replace(/(\.\w+)$/, "-" + (used[file.path] + 1) + "$1");
        used[file.path] = (used[file.path] || 0) + 1;
        flush();
        parts.push({ type: "file", file: file });
      } else {
        prose.push(block.fence + block.rawInfo);
        prose = prose.concat(block.lines);
        if (!open) prose.push(block.fence);
      }
      block = null;
    }
    lines.forEach(function (line) {
      var m = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
      if (block) {
        if (m && m[1][0] === block.fence[0] && m[1].length >= block.fence.length && !m[2].trim()) close(false);
        else block.lines.push(line);
      } else if (m) {
        block = { fence: m[1], rawInfo: m[2], info: parseInfo(m[2]), lines: [] };
      } else prose.push(line);
    });
    if (block) close(true);
    flush();
    return { parts: parts };
  }

  function merge(current, updates) {
    var map = new Map((current || []).map(function (f) { return [f.path.toLowerCase(), f]; }));
    updates.forEach(function (f) { map.set(f.path.toLowerCase(), f); });
    return Array.from(map.values());
  }

  /* minimal uncompressed .zip so the whole project can be downloaded */
  var table = null;
  function crc32(bytes) {
    if (!table) table = Array.from({ length: 256 }, function (_, n) {
      for (var k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
      return n >>> 0;
    });
    var c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) c = table[(c ^ bytes[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function zip(files) {
    var enc = new TextEncoder(), chunks = [], central = [], offset = 0;
    function head(sig, fields) {
      var size = 4 + fields.reduce(function (s, f) { return s + f[1]; }, 0);
      var v = new DataView(new ArrayBuffer(size)), at = 4;
      v.setUint32(0, sig, true);
      fields.forEach(function (f) { f[1] === 2 ? v.setUint16(at, f[0], true) : v.setUint32(at, f[0], true); at += f[1]; });
      return new Uint8Array(v.buffer);
    }
    files.forEach(function (f) {
      var name = enc.encode(cleanPath(f.path)), data = enc.encode(f.code || ""), crc = crc32(data);
      var common = [[20, 2], [0x800, 2], [0, 2], [0, 2], [33, 2], [crc, 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]];
      chunks.push(head(0x04034b50, common), name, data);
      central.push(head(0x02014b50, [[20, 2]].concat(common, [[0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]])), name);
      offset += 30 + name.length + data.length;
    });
    var cdSize = central.reduce(function (s, c) { return s + c.length; }, 0);
    var end = head(0x06054b50, [[0, 2], [0, 2], [files.length, 2], [files.length, 2], [cdSize, 4], [offset, 4], [0, 2]]);
    return new Blob(chunks.concat(central, [end]), { type: "application/zip" });
  }

  root.ClaudiaWorkspace = { parse: parse, merge: merge, zip: zip };
})(typeof window !== "undefined" ? window : globalThis);
