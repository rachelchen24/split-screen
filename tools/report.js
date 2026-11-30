// Draws data-private/analysis.json as a static page: data-private/report.html (gitignored).
// No scripts or outside requests; the charts are pre-drawn SVG.
import fs from "fs";
import path from "path";
import { root } from "./load.js";

const J = JSON.parse(fs.readFileSync(path.join(root, "data-private", "analysis.json"), "utf8"));
const C = { red: "#C8372D", gold: "#E0A100", forest: "#2E7D4F", fresh: "#94C456", fog: "#BCC5B8", ink: "#1C221E", muted: "#5D655F", line: "#E4E0D6", bg: "#FAF7F0", card: "#FFFFFF", dark: "#1F5B3A", light: "#CFE8C4" };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const local = r => r.ts + (r.tz ?? -5 * 3600) * 1000;
const fmtDay = t => { const d = new Date(t); return `${MON[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`; };

function frame(W, H, x0, x1, y0, y1, P = { l: 44, r: 12, t: 14, b: 26 }) {
  const xs = t => P.l + (t - x0) / (x1 - x0) * (W - P.l - P.r), ys = v => H - P.b - (v - y0) / (y1 - y0) * (H - P.t - P.b);
  const g = [];
  for (let y = new Date(x0).getUTCFullYear() + 1; y <= new Date(x1).getUTCFullYear(); y++) { const t = Date.UTC(y, 0, 1); g.push(`<line x1="${xs(t)}" x2="${xs(t)}" y1="${P.t}" y2="${H - P.b}" stroke="${C.line}"/><text x="${xs(t) + 4}" y="${H - 8}" font-size="11" fill="${C.muted}">${y}</text>`); }
  return { xs, ys, g, P };
}
function fitnessChart() {
  const s = J.series, g0 = J.garmin, W = 720, H = 260;
  const x0 = s[0].day, x1 = s[s.length - 1].day, vals = [...s.map(p => p.f), ...g0.map(p => p.vo2)];
  const y0 = Math.floor(Math.min(...vals) / 5) * 5, y1 = Math.ceil(Math.max(...vals) / 5) * 5;
  const { xs, ys, g, P } = frame(W, H, x0, x1, y0, y1);
  for (let v = y0; v <= y1; v += 5) g.push(`<line x1="${P.l}" x2="${W - P.r}" y1="${ys(v)}" y2="${ys(v)}" stroke="${C.line}"/><text x="${P.l - 8}" y="${ys(v) + 4}" font-size="11" fill="${C.muted}" text-anchor="end">${v}</text>`);
  g.push(`<path d="${g0.filter(p => p.day >= x0).map((p, i) => `${i ? "L" : "M"}${xs(p.day).toFixed(1)},${ys(p.vo2).toFixed(1)}`).join("")}" fill="none" stroke="${C.forest}" stroke-width="2" stroke-dasharray="1 0"/>`);
  g.push(`<path d="${s.map((p, i) => `${i ? "L" : "M"}${xs(p.day).toFixed(1)},${ys(p.f).toFixed(1)}`).join("")}" fill="none" stroke="${C.red}" stroke-width="2"/>`);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Fitness Score and Garmin VO2max over time">${g.join("")}</svg>`;
}
function scoreChart() {
  const rs = J.runs, W = 720, H = 220, x0 = rs[0].ts, x1 = rs[rs.length - 1].ts;
  const { xs, ys, g, P } = frame(W, H, x0, x1, 0, 100);
  for (const v of [0, 50, 100]) g.push(`<line x1="${P.l}" x2="${W - P.r}" y1="${ys(v)}" y2="${ys(v)}" stroke="${C.line}"/><text x="${P.l - 8}" y="${ys(v) + 4}" font-size="11" fill="${C.muted}" text-anchor="end">${v}</text>`);
  for (const r of rs.filter(r => !r.race)) g.push(`<circle cx="${xs(r.ts).toFixed(1)}" cy="${ys(r.score).toFixed(1)}" r="3" fill="${C.forest}" fill-opacity=".45"/>`);
  for (const r of rs.filter(r => r.race)) g.push(`<circle cx="${xs(r.ts).toFixed(1)}" cy="${ys(r.score).toFixed(1)}" r="5.5" fill="${C.gold}" stroke="${C.card}" stroke-width="2"><title>${esc(r.name)}: ${r.score}</title></circle>`);
  // rolling median trend (60 runs)
  const tr = rs.map((r, i) => { const w = rs.slice(Math.max(0, i - 30), i + 30).map(x => x.score).sort((a, b) => a - b); return [r.ts, w[w.length >> 1]]; });
  g.push(`<path d="${tr.map(([t, v], i) => `${i ? "L" : "M"}${xs(t).toFixed(1)},${ys(v).toFixed(1)}`).join("")}" fill="none" stroke="${C.red}" stroke-width="2.5"/>`);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Run Score of every run over time">${g.join("")}</svg>`;
}
const ring = v => { const r = 34, c = 2 * Math.PI * r, col = v >= 80 ? C.forest : v >= 50 ? C.gold : C.red;
  return `<svg viewBox="0 0 84 84" width="84" height="84" aria-hidden="true"><circle cx="42" cy="42" r="${r}" fill="none" stroke="${C.line}" stroke-width="8"/><circle cx="42" cy="42" r="${r}" fill="none" stroke="${col}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(c * v / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 42 42)"/><text x="42" y="50" text-anchor="middle" font-size="24" font-weight="700" fill="${C.ink}">${v}</text></svg>`; };
function card(r, tag) {
  const e = r.explain;
  return `<article class="card"><div class="top">${ring(r.score)}<div><div class="tag">${esc(tag)}</div><h3>${esc(r.name)}</h3><div class="sub">${fmtDay(local(r))} · ${r.mi.toFixed(1)} mi</div><p class="head">${esc(e.headline)}</p></div></div>
  ${e.factors.map(f => `<div class="f"><div class="fl"><b>${esc(f.label)}</b><span>${f.rating === null ? "not scored" : `${f.rating} / 100`} · ${Math.round(f.share * 100)}% of score</span></div>
  <div class="bar"><i style="width:${f.rating ?? 0}%;background:${f.rating === null ? C.fog : f.rating >= 65 ? C.forest : f.rating >= 35 ? C.gold : C.red}"></i></div><p>${esc(f.detail)}</p></div>`).join("")}${(e.notes || []).length ? `<ul class="notes">${e.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}</article>`;
}

const rs = J.runs, by = (f, n = 1) => [...rs].sort(f).slice(0, n);
const offDay = rs.filter(r => r.explain.factors[0].delta >= 8 && r.mi >= 3).sort((a, b) => b.explain.factors[0].delta - a.explain.factors[0].delta)[0];
const goodDay = rs.filter(r => r.explain.factors[0].delta <= -8 && r.mi >= 3).sort((a, b) => a.explain.factors[0].delta - b.explain.factors[0].delta)[0];
const interval = [...rs].reverse().find(r => /interval session/i.test(r.explain.factors[0].detail));
const picks = [
  [rs.filter(r => r.race).sort((a, b) => b.score - a.score)[0], "Top race"],
  [goodDay, "Good day"], [offDay, "Off day"], [interval, "Interval session"],
  ...rs.slice(-2).reverse().map(r => [r, "Recent"]),
].filter(p => p[0]);
const k = J.checks, yr = {}; for (const r of rs) (yr[new Date(r.ts).getUTCFullYear()] ||= []).push(r.score);
const med = xs => { const s = [...xs].sort((a, b) => a - b); return s[s.length >> 1]; };

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Run Score report</title>
<style>
:root{color-scheme:light}body{margin:0;background:${C.bg};color:${C.ink};font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:780px;margin:0 auto;padding:32px 16px 60px}h1{font-size:30px;margin:0 0 4px}h2{font-size:19px;margin:0 0 6px}.lede{color:${C.muted};margin:0 0 20px}
section{background:${C.card};border:1px solid ${C.line};border-radius:12px;padding:18px 18px 14px;margin:16px 0}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:8px 0}.stats div{background:${C.bg};border-radius:8px;padding:10px 12px}.stats b{display:block;font-size:22px}.stats span{color:${C.muted};font-size:13px}
.legend{display:flex;gap:16px;flex-wrap:wrap;font-size:13px;color:${C.muted};margin:6px 0 0}.legend i{display:inline-block;width:12px;height:3px;vertical-align:middle;margin-right:6px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:14px}.card{background:${C.card};border:1px solid ${C.line};border-radius:12px;padding:16px}
.top{display:flex;gap:14px;align-items:center;margin-bottom:8px}.tag{font-size:11px;text-transform:uppercase;letter-spacing:.1em;color:${C.muted}}.card h3{margin:0;font-size:16px}.sub{font-size:13px;color:${C.muted}}.head{margin:4px 0 0;font-weight:600}
.f{border-top:1px solid ${C.line};padding-top:8px;margin-top:8px}.fl{display:flex;justify-content:space-between;gap:8px;font-size:14px}.fl span{color:${C.muted};font-size:12px;white-space:nowrap}
.bar{height:8px;background:${C.line};border-radius:4px;margin:6px 0}.bar i{display:block;height:100%;border-radius:4px}.f p{margin:0;font-size:13px;color:${C.muted}}.notes{margin:10px 0 0;padding:8px 0 0 18px;border-top:1px solid ${C.line};font-size:13px;color:${C.muted}}.notes li{margin:3px 0}
svg{width:100%;height:auto;display:block}.top svg{width:84px;flex:none}.note{font-size:13px;color:${C.muted};margin:8px 0 0}
</style></head><body><main>
<h1>Run Score report</h1><p class="lede">Prototype built from your Strava export only (${J.counts.runs} runs, ${J.counts.filesDecoded} activity files). Garmin data is used only to check it. Generated ${J.built.slice(0, 10)}.</p>
<section><h2>Does it hold up?</h2><div class="stats">
<div><b>${k.garminVo2.r.toFixed(2)}</b><span>correlation with Garmin VO₂max over ${k.garminVo2.days} days</span></div>
<div><b>${k.races.auc.toFixed(2)}</b><span>chance a race outscores a training run (AUC)</span></div>
<div><b>${k.races.medianRace} vs ${k.races.medianOther}</b><span>median score, races vs other runs</span></div>
<div><b>${Object.entries(yr).map(([y, v]) => med(v)).join(" → ")}</b><span>median score by year, ${Object.keys(yr).join("–")}</span></div></div></section>
<section><h2>Fitness Score vs Garmin VO₂max</h2>${fitnessChart()}
<div class="legend"><span><i style="background:${C.red}"></i>Fitness Score (from Strava runs)</span><span><i style="background:${C.forest}"></i>Garmin VO₂max, unrounded</span></div>
<p class="note">The Fitness Score reads about ${k.garminVo2.offset.toFixed(1)} points higher than Garmin on average. What matters is that the two move together. It updates after every run, with decimals.</p></section>
<section><h2>Every run's score</h2>${scoreChart()}
<div class="legend"><span><i style="background:${C.forest}"></i>Run</span><span><i style="background:${C.gold};height:8px;width:8px;border-radius:50%"></i>Race</span><span><i style="background:${C.red}"></i>Trend (median of nearby runs)</span></div></section>
<h2 style="margin-top:24px">Where a score comes from</h2><p class="lede">Each score is three factors, like a sleep score's breakdown. Your Run Score compares a run with every run you've done, so early runs score lower even when they felt just as hard. That's your fitness growing, not a bad run. It's a trend line, not a verdict: trust how it felt.</p>
<div class="cards">${picks.map(([r, t]) => card(r, t)).join("")}</div>
</main></body></html>`;
fs.writeFileSync(path.join(root, "data-private", "report.html"), html);
console.log("wrote data-private/report.html", picks.map(p => p[1] + ": " + p[0].name + " " + p[0].score).join(" | "));
