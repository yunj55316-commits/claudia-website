const data = require("./_lib/skills-data.json");
let catalog = null, community = null;
try { catalog = require("../plugins/3d-catalog.json"); } catch (e) {}
try { community = require("../plugins/3d-community.json"); } catch (e) {}

module.exports = function handler(req, res) {
  if (req.method !== "GET") {
    res.statusCode = 405;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ error: "Method not allowed" }));
    return;
  }
  const url = new URL(req.url || "/", "https://local");
  const q = (k) => String((req.query && req.query[k]) || url.searchParams.get(k) || "");
  const type = q("type").toLowerCase();
  if (type === "skills") {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify({ skills: data.list, nvidiaReady: !!process.env.NVIDIA_API_KEY }));
    return;
  }
  if (type === "plugins") {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify({ plugins: data.plugins, nvidiaReady: !!process.env.NVIDIA_API_KEY }));
    return;
  }
  if (type === "3d") {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify({
      threeVersion: catalog ? catalog.threeVersion : "",
      importmap: catalog ? catalog.importmap : null,
      addons: catalog ? catalog.addons : {},
      nested: catalog ? catalog.nested : {},
      rootFiles: catalog ? catalog.rootFiles || [] : [],
      libs: catalog ? catalog.libs : [],
      community: community ? { generated: community.generated || "", count: community.count || (community.packages || []).length, packages: community.packages || [] } : null,
    }));
    return;
  }
  if (type === "skill") {
    const id = q("id").trim();
    const sk = /^[a-z0-9-]+$/.test(id) ? data.skills[id] : null;
    if (!sk) {
      res.statusCode = 404;
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end("Skill not found");
      return;
    }
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(sk));
    return;
  }
  res.statusCode = 404;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify({ error: "Not found" }));
};
