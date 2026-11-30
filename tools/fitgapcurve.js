// Recover Strava's grade-adjustment curve from the athlete's own export.
// Strava exports "Grade Adjusted Distance" per run. If Strava computes it as sum over the run of f(grade) * distance
// (as Schroeder 2023 found by reverse engineering), then with f a degree-5 polynomial in grade,
//   GAD = sum_i c_i * F_i,   F_i = sum over the run of distance * grade^i
// which is plain least squares. Fit on the earliest 60% of runs, test on the rest.
// Checks: held-out error on GAD; the curve's shape against Strava's published landmarks
// (2017 model: lowest factor ~0.88 near -9%, back to ~1.0 by -18%).
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { importActivitiesCsv } from "../src/strava.js";
import { decodeFit } from "../src/fit.js";
import { median } from "../src/score.js";
import { root } from "./load.js";

const SEG_M = 50, SMOOTH_M = 50, DEG = 5;
const dir = path.join(root, fs.readdirSync(root).filter(d => d.startsWith("strava-export")).sort().pop());
const runs = importActivitiesCsv(fs.readFileSync(path.join(dir, "activities.csv"), "utf8"))
  .filter(a => a.type === "run" && a.gad_m && a.file && /\.fit/.test(a.file) && a.distance_m > 1000);

function segments(records) {       // [distance, grade] over ~50 m stretches of smoothed altitude
  const p = records.filter(r => r.dist !== null && r.alt !== null).sort((a, b) => a.t - b.t);
  if (p.length < 30) return null;
  const s = p.map((x, i) => { const w = []; for (let j = i; j >= 0 && x.dist - p[j].dist <= SMOOTH_M; j--) w.push(p[j].alt);
    for (let j = i + 1; j < p.length && p[j].dist - x.dist <= SMOOTH_M; j++) w.push(p[j].alt); return median(w); });
  const out = []; let i0 = 0;
  for (let i = 1; i < p.length; i++) { const d = p[i].dist - p[i0].dist; if (d >= SEG_M) { out.push([d, Math.max(-0.45, Math.min(0.45, (s[i] - s[i0]) / d))]); i0 = i; } }
  return out;
}
const rows = [];
for (const r of runs) {
  let b = fs.readFileSync(path.join(dir, r.file)); if (r.file.endsWith(".gz")) b = zlib.gunzipSync(b);
  const f = decodeFit(new Uint8Array(b)); if (!f) continue;
  const seg = segments(f.records); if (!seg) continue;
  const segD = seg.reduce((t, x) => t + x[0], 0);
  if (Math.abs(segD / r.distance_m - 1) > 0.05) continue;              // altitude must cover the run
  const scale = r.distance_m / segD;                                    // match Strava's distance
  const F = Array.from({ length: DEG + 1 }, (_, i) => seg.reduce((t, [d, g]) => t + d * scale * g ** i, 0));
  rows.push({ ts: r.ts, name: r.name, F, y: r.gad_m, dist: r.distance_m, gain: r.gain_m });
}
rows.sort((a, b) => a.ts - b.ts);
const cut = Math.floor(rows.length * 0.6), train = rows.slice(0, cut), test = rows.slice(cut);

function lstsq(data) {             // normal equations + Gauss-Jordan; features scaled for conditioning
  const n = DEG + 1, sc = data[0].F.map((_, i) => Math.max(...data.map(r => Math.abs(r.F[i]))) || 1);
  const A = Array.from({ length: n }, () => Array(n + 1).fill(0));
  for (const r of data) { const x = r.F.map((v, i) => v / sc[i]); for (let a = 0; a < n; a++) { for (let b = 0; b < n; b++) A[a][b] += x[a] * x[b]; A[a][n] += x[a] * r.y; } }
  for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k]; } }
  return A.map((row, i) => row[n] / row[i] / sc[i]);
}
const c = lstsq(train);
const f = g => c.reduce((t, ci, i) => t + ci * g ** i, 0);
const minetti = g => (155.4 * g ** 5 - 30.4 * g ** 4 - 43.3 * g ** 3 + 46.3 * g ** 2 + 19.5 * g + 3.6) / 3.6;
const ours = g => { if (g >= 0) return minetti(g); if (g >= -0.02) return minetti(g); const m0 = minetti(-0.02); return m0 + 0.2 * (minetti(g) - m0); };
const err = (fn, set) => median(set.map(r => {
  // re-evaluate GAD with a given factor function, from the stored moments isn't possible for non-polynomials, so
  // approximate with the fitted moments only for the polynomial; others use a per-run re-integration below
  return null; }));
console.log(`runs: ${rows.length} (train ${train.length}, test ${test.length})`);
console.log("coefficients (grade as a fraction, e.g. 0.05 = 5%):", c.map(x => +x.toPrecision(6)));
const pctErr = set => median(set.map(r => Math.abs(r.F.reduce((t, Fi, i) => t + c[i] * Fi, 0) / r.y - 1) * 100));
const flatErr = set => median(set.map(r => Math.abs(r.dist / r.y - 1) * 100));
console.log(`held-out GAD error: fitted curve ${pctErr(test).toFixed(2)}% | no adjustment ${flatErr(test).toFixed(2)}% (train fitted ${pctErr(train).toFixed(2)}%)`);
const hilly = test.filter(r => (r.gain || 0) * 3.281 / (r.dist / 1609.344) >= 75);
console.log(`held-out hilly runs (>= 75 ft/mi, n=${hilly.length}): fitted ${pctErr(hilly).toFixed(2)}% | no adjustment ${flatErr(hilly).toFixed(2)}%`);
console.log("\ngrade   fitted   Minetti   ours-now");
for (const g of [-0.3, -0.2, -0.18, -0.15, -0.12, -0.09, -0.06, -0.03, 0, 0.03, 0.06, 0.09, 0.12, 0.15, 0.2, 0.3])
  console.log(`${(g * 100).toFixed(0).padStart(4)}%   ${f(g).toFixed(3)}    ${minetti(g).toFixed(3)}     ${ours(g).toFixed(3)}`);
let gmin = 0; for (let g = -0.3; g <= 0; g += 0.005) if (f(g) < f(gmin)) gmin = g;
console.log(`\nfitted curve lowest factor ${f(gmin).toFixed(3)} at ${(gmin * 100).toFixed(1)}% (Strava 2017 published: ~0.88 near -9%)`);
fs.writeFileSync(path.join(root, "data-private", "gap-curve-fit.json"), JSON.stringify({ coefficients: c, runs: rows.length, built: new Date().toISOString() }, null, 1));
