// Learn an athlete's hill multipliers (uphill cost, downhill credit) two independent ways, and check they agree.
//  A. Teacher: Strava's own grade-adjusted pace (only for Strava users, only some runs).
//  B. Self-supervised, heart rate only (works for anyone): the right multipliers are the ones where hilly runs
//     stop looking "less fit" than flat runs, i.e. the fitness residual has no trend with climbing per mile.
// Fit on the earliest 60% of runs; report held-out numbers on the rest.
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { importActivitiesCsv } from "../src/strava.js";
import { decodeFit } from "../src/fit.js";
import { chunksFromRecords, markIntervals, estimateHrMax, runEstimate, fitnessSeries, fitnessOn, median, GAP_OPTS } from "../src/score.js";
import { root } from "./load.js";

const dir = path.join(root, fs.readdirSync(root).filter(d => d.startsWith("strava-export")).sort().pop());
const acts = importActivitiesCsv(fs.readFileSync(path.join(dir, "activities.csv"), "utf8"));
const runs = acts.filter(a => a.type === "run" && a.file && /\.fit/.test(a.file));
for (const r of runs) { let b = fs.readFileSync(path.join(dir, r.file)); if (r.file.endsWith(".gz")) b = zlib.gunzipSync(b);
  const f = decodeFit(new Uint8Array(b)); r.records = f?.records || []; r.indoor = f?.session?.subSport === 1 || !r.records.some(p => p.lat !== null); }
const h = estimateHrMax(acts), k0 = { drift: 0, intensity: 0 };
const cut = runs[Math.floor(runs.length * 0.6)].ts;
const ftPerMi = r => (r.gain_m || 0) * 3.281 / Math.max(r.distance_m / 1609.344, 0.1);
const linSlope = (xs, ys) => { const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let sxy = 0, sxx = 0; xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; }); return sxy / sxx; };

function evaluate(o, set) {
  for (const r of runs) r.chunks = chunksFromRecords(r.records, o);
  markIntervals(runs);
  // A: ours vs Strava's adjusted pace, as seconds per mile, on hilly runs (>= 50 ft/mi)
  const a = [];
  for (const r of set) { if (!r.gap_mps || ftPerMi(r) < 50 || !r.chunks.length) continue;
    const ours = r.chunks.reduce((t, c) => t + c.gd, 0) / r.chunks.reduce((t, c) => t + c.t, 0);
    a.push(1609.344 / ours - 1609.344 / r.gap_mps); }
  // B: fitness residual vs climbing per mile (should be flat if hills are credited right)
  for (const r of runs) r.est = runEstimate(r, h, k0);
  const series = fitnessSeries(runs, 28), xs = [], ys = [];
  for (const r of set) { const f = fitnessOn(series, r.ts); if (r.est?.from !== "stream" || !f || f.confidence < 0.5 || r.indoor) continue;
    xs.push(ftPerMi(r)); ys.push(Math.log(r.est.fitness / f.fitness)); }
  return { up: o.up, down: o.down, vsStravaSecPerMi: +median(a).toFixed(1), absVsStrava: +median(a.map(Math.abs)).toFixed(1), hillyRuns: a.length,
    residPer100ft: +(linSlope(xs, ys) * 100 * 100).toFixed(2) };   // % change in fitness estimate per 100 ft/mi
}
const train = runs.filter(r => r.ts < cut), test = runs.filter(r => r.ts >= cut), grid = [];
for (const up of [1, 1.5, 2, 2.5, 3]) for (const down of [0, 0.5, 1]) grid.push(evaluate({ ...GAP_OPTS, up, down }, train));
console.table(grid);
const byA = grid.reduce((b, x) => (x.absVsStrava < b.absVsStrava ? x : b));
const byB = grid.reduce((b, x) => (Math.abs(x.residPer100ft) < Math.abs(b.residPer100ft) ? x : b));
console.log("best by Strava's adjusted pace (A):", byA.up, byA.down, "| best by heart rate only (B):", byB.up, byB.down);
for (const [name, p] of [["published curve", { up: 1, down: 1 }], ["A", byA], ["B", byB]])
  console.log("held-out,", name, JSON.stringify(evaluate({ ...GAP_OPTS, up: p.up, down: p.down }, test)));
