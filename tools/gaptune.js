// Tune elevation smoothing for grade-adjusted pace against Strava's own GAP (an HR-calibrated reference).
// Compares the hill factor (adjusted / actual pace) per run, so moving-time differences cancel out.
// Fit on the earliest 60% of runs that have Strava GAP; report the rest as held-out.
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { importActivitiesCsv } from "../src/strava.js";
import { decodeFit } from "../src/fit.js";
import { chunksFromRecords, median } from "../src/score.js";
import { root } from "./load.js";

const dir = path.join(root, fs.readdirSync(root).filter(d => d.startsWith("strava-export")).sort().pop());
const runs = importActivitiesCsv(fs.readFileSync(path.join(dir, "activities.csv"), "utf8"))
  .filter(a => a.type === "run" && a.gap_mps && a.file && /\.fit/.test(a.file));
for (const r of runs) { let b = fs.readFileSync(path.join(dir, r.file)); if (r.file.endsWith(".gz")) b = zlib.gunzipSync(b); r.records = decodeFit(new Uint8Array(b))?.records || []; }
const cut = runs[Math.floor(runs.length * 0.6)].ts;

function score(o, set) {
  const err = [], hilly = [];
  for (const r of set) {
    const ch = chunksFromRecords(r.records, o); if (ch.length < 2) continue;
    const ours = median(ch.map(c => c.gap / c.speed)), theirs = r.gap_mps / (r.distance_m / r.moving_s);
    const e = Math.abs(ours / theirs - 1); err.push(e);
    if ((r.gain_m || 0) / (r.distance_m / 1609.344) > 30) hilly.push(e);       // > ~100 ft per mile
  }
  return { n: err.length, medianErrPct: +(median(err) * 100).toFixed(2), hillyErrPct: +(median(hilly) * 100).toFixed(2), hillyN: hilly.length };
}
const grid = [];
for (const smoothM of [15, 50, 100, 200]) for (const gradeM of [50, 100, 200]) for (const downFloor of [null, -0.1])
  grid.push({ smoothM, gradeM, downFloor, ...score({ smoothM, gradeM, downFloor }, runs.filter(r => r.ts < cut)) });
grid.sort((a, b) => a.medianErrPct - b.medianErrPct);
console.table(grid.slice(0, 8));
const best = grid[0];
console.log("current (15/50/none) held-out:", score({ smoothM: 15, gradeM: 50, downFloor: null }, runs.filter(r => r.ts >= cut)));
console.log(`best on train (${best.smoothM}/${best.gradeM}/${best.downFloor}) held-out:`, score(best, runs.filter(r => r.ts >= cut)));
