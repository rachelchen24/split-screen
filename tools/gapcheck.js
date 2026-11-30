// Grade-adjusted pace check: ours vs Strava's own, and actual moving pace, per run.
// Usage: node tools/gapcheck.js ["name substring" ...]
import { loadStrava } from "./load.js";
import { median } from "../src/score.js";

const { acts } = loadStrava();
const runs = acts.filter(a => a.type === "run" && a.chunks?.length >= 2);
const pace = mps => { const s = 1609.344 / mps; return `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`; };
const row = r => {
  const ch = r.chunks, raw = median(ch.map(c => c.speed)), gap = median(ch.map(c => c.gap));
  return { date: new Date(r.ts).toISOString().slice(0, 10), name: r.name.slice(0, 28), actual: pace(r.distance_m / r.moving_s),
    chunkRaw: pace(raw), oursGAP: pace(gap), stravaGAP: r.gap_mps ? pace(r.gap_mps) : "-", gainFt: Math.round((r.gain_m || 0) * 3.281) };
};
const names = process.argv.slice(2);
if (names.length) console.table(runs.filter(r => names.some(n => r.name.includes(n))).map(row));
const both = runs.filter(r => r.gap_mps);
const ratio = both.map(r => median(r.chunks.map(c => c.gap)) / r.gap_mps), rawRatio = both.map(r => median(r.chunks.map(c => c.speed)) / (r.distance_m / r.moving_s));
console.log(`runs with Strava GAP: ${both.length} | our GAP / Strava GAP: median ${median(ratio).toFixed(3)}, ` +
  `median abs error ${(median(ratio.map(x => Math.abs(x - 1))) * 100).toFixed(1)}% | our raw chunk speed / actual moving speed: median ${median(rawRatio).toFixed(3)}`);
