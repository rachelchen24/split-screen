// Runs the Split Screen scoring pipeline on a local Strava export.
// Usage: node tools/analyze.js   (then node tools/report.js to draw it)
// Strava is the only input. Garmin, if present, is loaded only to check the results.
// Writes data-private/analysis.json (gitignored: personal data).
import fs from "fs";
import path from "path";
import { loadExport, loadGarminVo2, root } from "./load.js";
import { markIntervals, estimateHrMax, runEstimate, fitnessSeries, distanceCurve, scoreRuns, auc, median, fitIntensity,
  explainRun, predictRaceSeconds } from "../src/score.js";

const HALF_LIFE = 28;
const t0 = Date.now();
const { acts, decoded, source } = loadExport();
const garmin = loadGarminVo2();
const runs = acts.filter(a => a.type === "run");
const wxFile = path.join(root, "data-private", "weather", "runs.json");
const wx = fs.existsSync(wxFile) ? JSON.parse(fs.readFileSync(wxFile, "utf8")) : {};
for (const r of runs) r.weather = wx[r.id] || null;
// the athlete's own corrections, like in-app "Mark as race" / "treadmill" / "this was a walk" buttons
const fbFile = path.join(root, "data-private", "feedback.json");
if (fs.existsSync(fbFile)) {
  const localDay = r => new Date(r.ts + (r.tz_offset_s ?? -5 * 3600) * 1000).toISOString().slice(0, 10);
  for (const l of JSON.parse(fs.readFileSync(fbFile, "utf8")).labels) {
    const r = runs.find(x => x.name === l.name && Math.abs(Date.parse(localDay(x)) - Date.parse(l.date)) <= 864e5);
    if (!r) continue;
    if (typeof l.race === "boolean") r.is_race = l.race;
    if (l.treadmill) r.indoor = true;
    if (l.walkRun) r.forceWalk = true;
  }
}
// context for the card: days since the previous run, and distance milestones
{ let prev = null, longest = 0, n = 0;
  for (const r of runs) { r.prevGapDays = prev ? (r.ts - prev) / 864e5 : null; r.longestSoFar = n >= 20 && r.distance_m > longest * 1.02;
    longest = Math.max(longest, r.distance_m); prev = r.ts; n++; } }
markIntervals(runs);
for (const r of runs) if (r.forceWalk) r.walkRun = true;
const h = estimateHrMax(acts);

// 1. uncorrected model: used for heart-rate explanations ("X bpm lower than your recent runs predict")
const k0 = { drift: 0, intensity: 0 };
for (const r of runs) r.est = runEstimate(r, h, k0);
const raw = { series: fitnessSeries(runs, HALF_LIFE), k: k0 };
const rawEst = new Map(runs.map(r => [r, r.est]));

// 2. calibrated model: Fitness Score and Run Score
const kc = { drift: 0, intensity: fitIntensity(runs, h, HALF_LIFE) };
for (const r of runs) r.est = runEstimate(r, h, kc);
const series = fitnessSeries(runs, HALF_LIFE);
scoreRuns(runs, distanceCurve(runs));
const scored = runs.filter(r => r.score);

// explanations read the uncorrected estimate's HR and pace (same numbers either way) and raw series
const explained = scored.map(r => {
  const calibrated = r.est, uncorrected = rawEst.get(r) || null;
  const e = explainRun({ ...r, est: uncorrected || calibrated, fitShown: calibrated ? calibrated.fitness : null, chunks: r.chunks, stopCredit: r.stopCredit }, raw, h);
  return [r, e];
});

const pearson = (a, b) => { const n = a.length, ma = a.reduce((s, x) => s + x, 0) / n, mb = b.reduce((s, x) => s + x, 0) / n;
  let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; } return sab / Math.sqrt(saa * sbb); };
const byDay = new Map(series.map(s => [s.day, s.fitness]));
const gp = garmin.filter(g => byDay.has(g.day));
const races = scored.filter(r => r.is_race), others = scored.filter(r => !r.is_race);

const report = {
  built: new Date().toISOString(), source, hrMax: h, intensity: kc.intensity, halfLifeDays: HALF_LIFE,
  counts: { activities: acts.length, runs: runs.length, filesDecoded: decoded, scored: scored.length,
    fromStream: runs.filter(r => r.est?.from === "stream").length, fromSummary: runs.filter(r => r.est?.from === "summary").length },
  checks: {
    garminVo2: gp.length ? { days: gp.length, r: pearson(gp.map(g => byDay.get(g.day)), gp.map(g => g.vo2)), offset: median(gp.map(g => byDay.get(g.day) - g.vo2)) } : null,
    races: { n: races.length, auc: auc(races.map(r => r.score), others.map(r => r.score)), medianRace: median(races.map(r => r.score)), medianOther: median(others.map(r => r.score)) },
  },
  series: series.map(s => ({ day: s.day, f: +s.fitness.toFixed(2), c: +s.confidence.toFixed(2), t5k: Math.round(predictRaceSeconds(s.fitness, 5000)) })),
  garmin,
  runs: explained.map(([r, e]) => ({ id: r.id, ts: r.ts, tz: r.tz_offset_s, name: r.name, mi: +(r.distance_m / 1609.344).toFixed(2), s: r.moving_s,
    race: r.is_race, indoor: !!r.indoor, score: r.score, fit: r.est ? +r.est.fitness.toFixed(2) : null, from: r.est?.from || null, explain: e })),
};
fs.mkdirSync(path.join(root, "data-private"), { recursive: true });
fs.writeFileSync(path.join(root, "data-private", "analysis.json"), JSON.stringify(report));
const { series: _s, garmin: _g, runs: _r, ...summary } = report;
console.log(JSON.stringify(summary, null, 2));
console.log(`done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
