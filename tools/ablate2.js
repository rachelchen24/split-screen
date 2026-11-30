// Follow-up checks (see ablate.js for the first round).
//  A. Cross-run intensity calibration: on TRAIN runs only, regress each run's estimate against fitness
//     as of the day before (so fitness cancels), on the run's %HRmax. Keep it only if held-out HR improves.
//  B. Does the Fitness Score trend with Garmin's race predictors? Convert fitness to a predicted 5K and
//     marathon with the Daniels-Gilbert (1979) equations and correlate with Garmin's predictions by day.
import fs from "fs";
import path from "path";
import { loadStrava, loadGarminVo2, root } from "./load.js";
import { markIntervals, estimateHrMax, fitCorrection, runEstimate, fitnessSeries, fitnessOn, distanceCurve, scoreRuns, auc, median,
  predictHr, usableChunks } from "../src/score.js";

const { acts } = loadStrava();
const garmin = loadGarminVo2();
const runs = acts.filter(a => a.type === "run");
markIntervals(runs);
const h = estimateHrMax(acts);
const cut = runs[Math.floor(runs.length * 0.6)].ts;
const train = runs.filter(r => r.ts < cut), test = runs.filter(r => r.ts >= cut);
const pearson = (a, b) => { const n = a.length, ma = a.reduce((s, x) => s + x, 0) / n, mb = b.reduce((s, x) => s + x, 0) / n;
  let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; } return sab / Math.sqrt(saa * sbb); };

// ---------- A ----------
const k0 = { drift: 0, intensity: 0 };
for (const r of train) r.est = runEstimate(r, h, k0);
const trainSeries = fitnessSeries(train, 28);
const xs = [], ys = [];
for (const r of train) {
  const f = fitnessOn(trainSeries, r.ts), ch = usableChunks(r, h);
  if (r.est?.from !== "stream" || !f || f.confidence < 0.5) continue;
  xs.push(median(ch.map(c => c.hr / h)) - 0.8); ys.push(Math.log(r.est.fitness / f.fitness));
}
const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
let sxy = 0, sxx = 0; for (let i = 0; i < xs.length; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
const slope = sxy / sxx;

function evaluate(name, k, hl = 28) {
  for (const r of runs) r.est = runEstimate(r, h, k);
  const series = fitnessSeries(runs, hl);
  const pairs = garmin.map(g => [g.vo2, series.find(s => s.day === g.day)?.fitness]).filter(p => p[1] !== undefined);
  const a = pairs.map(p => p[1]), b = pairs.map(p => p[0]), off = median(a.map((x, i) => x - b[i]));
  const errs = [];
  for (const r of test) { const ch = usableChunks(r, h), f = fitnessOn(series, r.ts); if (!ch.length || !f || f.confidence < 0.5) continue;
    errs.push(median(ch.map(c => Math.abs(predictHr(c.gap, c.mid, f.fitness, h, k) - c.hr)))); }
  scoreRuns(runs, distanceCurve(runs)); const sc = runs.filter(r => r.score);
  return { name, intensity: +k.intensity.toFixed(3), garmin_r: +pearson(a, b).toFixed(3), garmin_err: +median(a.map((x, i) => Math.abs(x - off - b[i]))).toFixed(2),
    heldout_hr_bpm: +median(errs).toFixed(2), race_auc: +auc(sc.filter(r => r.is_race).map(r => r.score), sc.filter(r => !r.is_race).map(r => r.score)).toFixed(3), series };
}
const base = evaluate("no correction", k0), cal = evaluate("cross-run intensity calibration", { drift: 0, intensity: slope });
console.table([base, cal].map(({ series, ...r }) => r));
console.log("calibration fit on", xs.length, "train runs; slope per unit %HRmax:", slope.toFixed(3));

// ---------- B ----------
const vo2AtV = v => -4.6 + 0.182258 * v + 0.000104 * v * v;                       // v in m/min
const pctAtT = t => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t); // t in min
function predictTime(fitness, meters) {
  let lo = 5, hi = 600;
  for (let i = 0; i < 60; i++) { const t = (lo + hi) / 2; if (vo2AtV(meters / t) / pctAtT(t) > fitness) lo = t; else hi = t; }
  return (lo + hi) / 2 * 60;                                                         // seconds
}
const dir = fs.readdirSync(root).filter(d => d.startsWith("garmin-export")).sort().pop();
const mdir = path.join(root, dir, "DI_CONNECT", "DI-Connect-Metrics");
const preds = fs.readdirSync(mdir).filter(f => f.startsWith("RunRacePredictions")).flatMap(f => JSON.parse(fs.readFileSync(path.join(mdir, f), "utf8")));
for (const [label, s] of [["no correction", base.series], ["calibrated", cal.series]]) {
  const byDay = new Map(s.map(x => [x.day, x.fitness]));
  for (const [key, m] of [["raceTime5K", 5000], ["raceTimeHalf", 21097.5], ["raceTimeMarathon", 42195]]) {
    const pairs = preds.filter(p => p[key]).map(p => [p[key], byDay.get(Date.parse(p.calendarDate.slice(0, 10) + "T00:00:00Z"))]).filter(p => p[1]);
    const ours = pairs.map(p => predictTime(p[1], m)), theirs = pairs.map(p => p[0]);
    console.log(label, key, "days", pairs.length, "r", pearson(ours, theirs).toFixed(3), "median ours/theirs", (median(ours.map((x, i) => x / theirs[i]))).toFixed(3));
  }
}
