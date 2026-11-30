// Garmin VO2max with decimals: writes data-private/vo2.html (personal data, gitignored).
// Garmin shows whole numbers; its export keeps maxMet, and maxMet * 3.5 is the unrounded VO2max.
// Usage: node tools/vo2page.js   then open http://127.0.0.1:5178/data-private/vo2.html (node tools/serve.js)
import fs from "fs";
import path from "path";
import { loadGarminVo2, root } from "./load.js";

const pts = loadGarminVo2().map(g => ({ d: new Date(g.day).toISOString().slice(0, 10), v: +g.vo2.toFixed(2), shown: g.shown }));
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>VO₂max, unrounded</title>
<style>
:root{color-scheme:light}body{margin:0;background:#FAF7F0;color:#1C221E;font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:960px;margin:0 auto;padding:28px 16px 40px}h1{margin:0 0 4px;font-size:26px}p{margin:0 0 16px;color:#5D655F}
.card{background:#fff;border:1px solid #E4E0D6;border-radius:12px;padding:16px}svg{width:100%;height:auto;display:block;touch-action:none}
#tip{position:fixed;pointer-events:none;background:#1C221E;color:#fff;font-size:13px;padding:6px 9px;border-radius:6px;display:none;white-space:nowrap}
.stats{display:flex;flex-wrap:wrap;gap:10px 28px;margin:0 0 14px}.stats b{display:block;font-size:22px}.stats span{color:#5D655F;font-size:13px}
</style></head><body><main>
<h1>VO₂max, unrounded</h1>
<p>Garmin's app shows whole numbers. Its export keeps the decimals (maxMet × 3.5). Hover or drag across the chart to see each reading.</p>
<div class="stats" id="stats"></div>
<div class="card"><svg id="c" viewBox="0 0 900 380" role="img" aria-label="VO2max over time"></svg></div>
</main><div id="tip"></div>
<script>
const P = ${JSON.stringify(pts)};
const W = 900, H = 380, L = 46, R = 14, T = 16, B = 34;
const t = P.map(p => Date.parse(p.d)), t0 = t[0], t1 = t[t.length - 1];
const vmin = Math.floor(Math.min(...P.map(p => p.v)) - 1), vmax = Math.ceil(Math.max(...P.map(p => p.v)) + 1);
const xs = d => L + (d - t0) / (t1 - t0) * (W - L - R), ys = v => H - B - (v - vmin) / (vmax - vmin) * (H - T - B);
const fmt = d => new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
let g = "";
for (let v = vmin; v <= vmax; v++) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + ys(v) + '" y2="' + ys(v) + '" stroke="#E4E0D6"/><text x="' + (L - 8) + '" y="' + (ys(v) + 4) + '" font-size="11" fill="#5D655F" text-anchor="end">' + v + '</text>';
for (let y = new Date(t0).getUTCFullYear() + 1; y <= new Date(t1).getUTCFullYear(); y++) { const x = xs(Date.UTC(y, 0, 1)); g += '<line x1="' + x + '" x2="' + x + '" y1="' + T + '" y2="' + (H - B) + '" stroke="#E4E0D6"/><text x="' + (x + 4) + '" y="' + (H - 12) + '" font-size="11" fill="#5D655F">' + y + '</text>'; }
g += '<path d="' + P.map((p, i) => (i ? "L" : "M") + xs(t[i]).toFixed(1) + "," + ys(p.v).toFixed(1)).join("") + '" fill="none" stroke="#C8372D" stroke-width="2"/>';
g += P.map((p, i) => '<circle cx="' + xs(t[i]).toFixed(1) + '" cy="' + ys(p.v).toFixed(1) + '" r="2.2" fill="#C8372D"/>').join("");
g += '<line id="cross" y1="' + T + '" y2="' + (H - B) + '" stroke="#1C221E" stroke-opacity=".35" visibility="hidden"/><circle id="hl" r="6" fill="#fff" stroke="#C8372D" stroke-width="3" visibility="hidden"/>';
const svg = document.getElementById("c"); svg.innerHTML = g;
const first = P[0], last = P[P.length - 1], peak = P.reduce((a, b) => (b.v > a.v ? b : a));
document.getElementById("stats").innerHTML = [[first.v.toFixed(2), "first reading, " + fmt(first.d)], [peak.v.toFixed(2), "peak, " + fmt(peak.d)], [last.v.toFixed(2), "latest, " + fmt(last.d)], [P.length, "readings"]]
  .map(([b, s]) => "<div><b>" + b + "</b><span>" + s + "</span></div>").join("");
const tip = document.getElementById("tip"), cross = document.getElementById("cross"), hl = document.getElementById("hl");
function show(e) {
  const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W;
  let best = 0; for (let i = 1; i < P.length; i++) if (Math.abs(xs(t[i]) - x) < Math.abs(xs(t[best]) - x)) best = i;
  const p = P[best], cx = xs(t[best]), cy = ys(p.v);
  cross.setAttribute("x1", cx); cross.setAttribute("x2", cx); cross.setAttribute("visibility", "visible");
  hl.setAttribute("cx", cx); hl.setAttribute("cy", cy); hl.setAttribute("visibility", "visible");
  tip.innerHTML = "<b>" + p.v.toFixed(2) + "</b> &nbsp;" + fmt(p.d) + "<br>Garmin showed: " + p.shown;
  tip.style.display = "block";
  const tw = tip.offsetWidth; tip.style.left = Math.min(e.clientX + 14, innerWidth - tw - 8) + "px"; tip.style.top = (e.clientY - 46) + "px";
}
svg.addEventListener("pointermove", show); svg.addEventListener("pointerdown", show);
svg.addEventListener("pointerleave", () => { tip.style.display = "none"; cross.setAttribute("visibility", "hidden"); hl.setAttribute("visibility", "hidden"); });
</script></body></html>`;
fs.writeFileSync(path.join(root, "data-private", "vo2.html"), html);
console.log(`wrote data-private/vo2.html (${pts.length} readings, ${pts[0].d} to ${pts[pts.length - 1].d})`);
