#!/usr/bin/env node
// Claudia × Claude terminal cutscene. Plays on first run; use --replay to see it again.
//   node cli/claudia-intro.mjs [--replay]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const marker = path.join(os.homedir(), ".claudia", "intro-seen");
const out = process.stdout;
const replay = process.argv.includes("--replay");
if (!out.isTTY || (!replay && fs.existsSync(marker))) process.exit(0);

const W = 64, H = 16;
const color = (c, s) => (process.env.NO_COLOR ? s : `\x1b[38;5;${c}m${s}\x1b[0m`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const restore = () => out.write("\x1b[?25h\x1b[?1049l");
process.on("SIGINT", () => { restore(); process.exit(0); });

// rotating, lit 3D heart: the surface (x² + 9z²/4 + y² − 1)³ = x²y³ + 9z²y³/80
function heart(angle) {
  const buf = Array(H).fill().map(() => Array(W).fill(" "));
  const depth = Array(H).fill().map(() => Array(W).fill(-Infinity));
  const f = (x, y, z) => (x * x + 2.25 * z * z + y * y - 1) ** 3 - x * x * y ** 3 - 0.1125 * z * z * y ** 3;
  const c = Math.cos(angle), s = Math.sin(angle);
  for (let x = -1.3; x <= 1.3; x += 0.045) for (let y = -1.2; y <= 1.35; y += 0.075) {
    for (const side of [1, -1]) {
      // march inwards from the front or back until the point is inside the heart
      let z = 0.9 * side;
      while (z * side >= 0 && f(x, y, z) > 0) z -= 0.02 * side;
      if (z * side < 0) continue;
      const e = 0.01, v = f(x, y, z);
      const n = [f(x + e, y, z) - v, f(x, y + e, z) - v, f(x, y, z + e) - v];
      const len = Math.hypot(...n) || 1;
      const rx = x * c + z * s, rz = -x * s + z * c;
      const light = ((n[0] * c + n[2] * s) * -0.4 + n[1] * 0.6 + (-n[0] * s + n[2] * c) * 0.7) / len;
      const col = Math.round(W / 2 + rx * 9), row = Math.round(H / 2 - y * 4.6);
      if (row < 0 || row >= H || col < 0 || col >= W || rz <= depth[row][col]) continue;
      depth[row][col] = rz;
      buf[row][col] = ".,-~:;=!*#$@"[Math.max(0, Math.min(11, Math.floor(light * 12)))];
    }
  }
  return buf.map((r) => r.join(""));
}

const claudia = ["   ,@@@@, ⋈", "  @( ◕ ‿ ◕)@", "  @@ /|__|\\@@", "    [=====]", "    CLAUDIA"];
const claude = ["    \\\\|//", "   ( ◕ ‿ ◕ )", "    /|__|\\", "    [=====]", "    CLAUDE"];
const script = [
  "$ claudia start --partner claude",
  "✓ workspace mounted",
  "claudia › Ready, partner?",
  "claude  › Right beside you. Always.",
  "♥ built together",
];

out.write("\x1b[?1049h\x1b[?25l");
try {
  for (let frame = 0; frame < 100; frame++) {
    const rows = heart(frame * 0.13).map((line, row) => {
      const i = row - 6;
      const left = (claudia[i] || "").padEnd(16), right = claude[i] || "";
      return color(211, left) + color(204, line.slice(16, 48)) + color(216, right);
    });
    const typed = script.map((text, i) => text.slice(0, Math.max(0, (frame - i * 17) * 3)));
    out.write("\x1b[H\x1b[2J" + rows.join("\n") + "\n\n" + typed.map((t, i) => "  " + color(i % 2 ? 114 : 223, t)).join("\n") + "\n");
    await sleep(70);
  }
  await sleep(900);
} finally {
  restore();
}
fs.mkdirSync(path.dirname(marker), { recursive: true });
fs.writeFileSync(marker, "1");
console.log(color(204, "♥ Claudia & Claude — partners, side by side."));
