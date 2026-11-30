// Do heat and trail terrain explain "off days"? Fit on the earliest 60% of runs, test on the rest.
// Target: each run's log(estimate / fitness the day before), so fitness itself cancels out.
// A condition earns a place in the model only if it explains held-out runs better than without it.
// Needs data-private/weather/runs.json (node tools/weather.js).
import fs from "fs";
import path from "path";
import { loadStrava, root } from "./load.js";
import { markIntervals, estimateHrMax, runEstimate, fitnessSeries, fitnessOn, median, usableChunks, heart } from "../src/score.js";

const wx = JSON.parse(fs.readFileSync(path.join(root, "data-private", "weather", "runs.json"), "utf8"));
const { acts } = loadStrava();
const runs = acts.filter(a => a.type === "run"); markIntervals(runs);
const h = estimateHrMax(acts), k0 = { drift: 0, intensity: 0 };
for (const r of runs) r.est = runEstimate(r, h, k0);
const series = fitnessSeries(runs, 28);
const rows = [];
for (const r of runs) {
  const f = fitnessOn(series, r.ts), ch = usableChunks(r, h), w = wx[r.id];
  if (r.est?.from !== "stream" || !f || f.confidence < 0.5 || !w) continue;
  rows.push({ ts: r.ts, name: r.name, y: Math.log(r.est.fitness / f.fitness), frac: median(ch.map(c => c.hr / heart(h).max)) - 0.8,
    temp: w.temp_c, dew: w.dew_c, feels: w.feels_c, wind: w.wind_kmh, dirt: Math.min(1, r.dirt_m / Math.max(r.distance_m, 1)) });
}
for (const r of rows) for (const t0 of [10, 15, 20]) { r["heat" + t0] = Math.max(0, r.temp - t0); r["feels" + t0] = Math.max(0, r.feels - t0); }
for (const r of rows) { r.muggy = Math.max(0, r.dew - 15); r.cold = Math.max(0, 5 - r.temp); }
const cut = rows[Math.floor(rows.length * 0.6)].ts, train = rows.filter(r => r.ts < cut), test = rows.filter(r => r.ts >= cut);

function ols(data, keys) {          // least squares with intercept (Gauss-Jordan)
  const n = keys.length + 1, A = Array.from({ length: n }, () => Array(n + 1).fill(0));
  for (const r of data) { const x = [1, ...keys.map(k => r[k])]; for (let a = 0; a < n; a++) { for (let b = 0; b < n; b++) A[a][b] += x[a] * x[b]; A[a][n] += x[a] * r.y; } }
  for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k]; } }
  return A.map((row, i) => row[n] / row[i]);
}
const evalModel = keys => {
  const b = ols(train, keys), pred = r => b[0] + keys.reduce((s, k, i) => s + b[i + 1] * r[k], 0);
  return { model: keys.join(" + ") || "(nothing)", coef: b.slice(1).map(x => +x.toFixed(4)).join(", "),
    heldout_err: +median(test.map(r => Math.abs(r.y - pred(r)))).toFixed(4),
    hot_test_err: +median(test.filter(r => r.temp > 24).map(r => Math.abs(r.y - pred(r)))).toFixed(4) };
};
console.log(`runs: ${rows.length} (train ${train.length}, test ${test.length}); hot runs (>24 C) in test: ${test.filter(r => r.temp > 24).length}`);
console.table([[], ["frac"], ["frac", "heat10"], ["frac", "heat15"], ["frac", "heat20"], ["frac", "feels15"], ["frac", "heat15", "muggy"],
  ["frac", "heat15", "cold"], ["frac", "heat15", "wind"], ["frac", "heat15", "dirt"]].map(evalModel));
const bins = [[-20, 5], [5, 10], [10, 15], [15, 20], [20, 25], [25, 45]];
console.log("median residual by air temperature (all runs):",
  bins.map(([a, b]) => { const xs = rows.filter(r => r.temp >= a && r.temp < b); return `${a}..${b}C: ${xs.length ? median(xs.map(r => r.y - (-0.97 * r.frac))).toFixed(3) : "-"} (n=${xs.length})`; }).join(" | "));
const hot = rows.find(r => r.name.startsWith("Hot day"));
if (hot) console.log("Hot day run:", hot.temp, "C air,", hot.feels, "C feels-like, dew", hot.dew, "C, residual", hot.y.toFixed(3));
