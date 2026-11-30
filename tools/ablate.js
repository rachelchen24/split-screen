// Is the model actually founded? Compare variants on checks the model never trains on.
// Usage: node tools/ablate.js
//
// Checks:
//  1. Garmin VO2max (unrounded maxMet * 3.5): correlation and typical error after a fixed offset.
//  2. Held-out heart rate: the correction is fit on the earliest 60% of runs only. For each later run,
//     predict every 1 km chunk's HR from fitness as of the day before, its pace and minutes elapsed.
//     Compared against a plain baseline that knows nothing about physiology: a straight-line fit of HR
//     against pace over the previous 42 days of chunks.
//  3. Races: AUC of race scores vs all other runs (races found from titles, never used in fitting).
import { loadStrava, loadGarminVo2 } from "./load.js";
import { estimateHrMax, fitCorrection, runEstimate, fitnessSeries, fitnessOn, distanceCurve, scoreRuns, auc, median,
  predictHr, usableChunks } from "../src/score.js";

const { acts } = loadStrava();
const garmin = loadGarminVo2();
const runs = acts.filter(a => a.type === "run");
const hrMax = estimateHrMax(acts);
const cut = runs[Math.floor(runs.length * 0.6)].ts;
const train = runs.filter(r => r.ts < cut), test = runs.filter(r => r.ts >= cut);

const pearson = (a, b) => { const n = a.length, ma = a.reduce((s, x) => s + x, 0) / n, mb = b.reduce((s, x) => s + x, 0) / n;
  let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; } return sab / Math.sqrt(saa * sbb); };

function baselineHrError() {
  const errs = [];
  for (const r of test) {
    const ch = usableChunks(r, hrMax); if (!ch.length) continue;
    const prior = runs.filter(p => p.ts < r.ts && p.ts >= r.ts - 42 * 864e5).flatMap(p => usableChunks(p, hrMax));
    if (prior.length < 20) continue;
    const mx = prior.reduce((s, c) => s + c.gap, 0) / prior.length, my = prior.reduce((s, c) => s + c.hr, 0) / prior.length;
    let sxy = 0, sxx = 0; for (const c of prior) { sxy += (c.gap - mx) * (c.hr - my); sxx += (c.gap - mx) ** 2; }
    const m = sxy / sxx;
    errs.push(median(ch.map(c => Math.abs(my + m * (c.gap - mx) - c.hr))));
  }
  return { n: errs.length, bpm: median(errs) };
}

function evaluate(name, opts, hl = 28, h = hrMax) {
  const k = fitCorrection(train, h, opts);           // fit on the early runs only
  for (const r of runs) r.est = runEstimate(r, h, k);
  const series = fitnessSeries(runs, hl);
  const pairs = garmin.map(g => [g.vo2, series.find(s => s.day === g.day)?.fitness]).filter(p => p[1] !== undefined);
  const a = pairs.map(p => p[1]), b = pairs.map(p => p[0]), off = median(a.map((x, i) => x - b[i]));
  const errs = [];
  for (const r of test) {
    const ch = usableChunks(r, h), f = fitnessOn(series, r.ts);
    if (!ch.length || !f || f.confidence < 0.5) continue;
    errs.push(median(ch.map(c => Math.abs(predictHr(c.gap, c.mid, f.fitness, h, k) - c.hr))));
  }
  scoreRuns(runs, distanceCurve(runs));
  const sc = runs.filter(r => r.score);
  return { name, drift: +k.drift.toFixed(4), intensity: +k.intensity.toFixed(3),
    garmin_r: +pearson(a, b).toFixed(3), garmin_err: +median(a.map((x, i) => Math.abs(x - off - b[i]))).toFixed(2), offset: +off.toFixed(2),
    heldout_hr_bpm: +median(errs).toFixed(2), hr_runs: errs.length,
    race_auc: +auc(sc.filter(r => r.is_race).map(r => r.score), sc.filter(r => !r.is_race).map(r => r.score)).toFixed(3) };
}

const rows = [
  evaluate("no correction", { mode: "none" }),
  evaluate("drift only", { mode: "drift", steadyOnly: true }),
  evaluate("drift + intensity, all runs", { mode: "full", steadyOnly: false }),
  evaluate("drift + intensity, steady runs", { mode: "full", steadyOnly: true }),
];
console.table(rows);
console.log("baseline (HR vs pace line over prior 42 days):", baselineHrError());
console.log(`train runs before ${new Date(cut).toISOString().slice(0, 10)} (${train.length}), test after (${test.length}); max HR ${hrMax}`);
for (const hl of [14, 21, 28, 42, 60]) { const r = evaluate(`steady, half-life ${hl}d`, { mode: "full", steadyOnly: true }, hl); console.log(hl, "garmin r", r.garmin_r, "err", r.garmin_err, "heldout HR", r.heldout_hr_bpm); }

// ---------- heart-rate reserve: fit resting HR on the TRAIN runs only (by how well it predicts train HR) ----------
function trainHrError(h) {
  for (const r of train) r.est = runEstimate(r, h, { drift: 0, intensity: 0 });
  const series = fitnessSeries(train, 28), errs = [];
  for (const r of train) { const ch = usableChunks(r, h), f = fitnessOn(series, r.ts); if (!ch.length || !f || f.confidence < 0.5) continue;
    errs.push(median(ch.map(c => Math.abs(predictHr(c.gap, c.mid, f.fitness, h, { drift: 0, intensity: 0 }) - c.hr)))); }
  return median(errs);
}
const grid = []; for (let rest = 30; rest <= 90; rest += 5) grid.push({ rest, trainErr: +trainHrError({ max: hrMax, rest }).toFixed(3) });
console.table(grid);
const best = grid.reduce((a, b) => (b.trainErr < a.trainErr ? b : a));
console.table([evaluate("Swain %HRmax (no rest HR)", { mode: "none" }), evaluate("HRR, rest " + best.rest + " fit on train", { mode: "none" }, 28, { max: hrMax, rest: best.rest }),
  ...[42, 60].map(hl => evaluate("HRR, half-life " + hl, { mode: "none" }, hl, { max: hrMax, rest: best.rest }))]);
