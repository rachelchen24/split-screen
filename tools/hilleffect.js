// How much do hills move adjusted pace? Strava's GAP vs ours, against climbing per mile.
// Usage: node tools/hilleffect.js
import { loadStrava } from "./load.js";
import { median } from "../src/score.js";
const { acts } = loadStrava();
const runs = acts.filter(a => a.type === "run" && a.gap_mps && a.chunks?.length && a.moving_s > 600);
const bins = [[0, 25], [25, 50], [50, 75], [75, 100], [100, 150], [150, 1000]];
const secs = mps => 1609.344 / mps;
console.log("ft/mi    n   actual→Strava GAP (s/mi faster)   actual→ours (s/mi faster)   our climb / Strava climb (raw altitude / Strava)");
for (const [lo, hi] of bins) {
  const xs = runs.filter(r => { const f = (r.gain_m || 0) * 3.281 / (r.distance_m / 1609.344); return f >= lo && f < hi; });
  if (!xs.length) continue;
  const act = r => r.distance_m / r.moving_s;
  const ours = r => r.chunks.reduce((t, c) => t + c.gd, 0) / r.chunks.reduce((t, c) => t + c.t, 0);
  const raw = r => r.chunks.reduce((t, c) => t + c.d, 0) / r.chunks.reduce((t, c) => t + c.t, 0);
  const s1 = median(xs.map(r => secs(act(r)) - secs(r.gap_mps))), s2 = median(xs.map(r => secs(raw(r)) - secs(ours(r))));
  const climb = median(xs.filter(r => r.chunks.climbM != null && r.gain_m).map(r => r.chunks.climbM / r.gain_m)), climbRaw = median(xs.filter(r => r.chunks.climbRawM != null && r.gain_m).map(r => r.chunks.climbRawM / r.gain_m));
  console.log(`${String(lo).padStart(3)}-${String(hi).padEnd(4)} ${String(xs.length).padStart(4)}   ${s1.toFixed(0).padStart(6)}                          ${s2.toFixed(0).padStart(6)}                     ${isNaN(climb) ? "-" : climb.toFixed(2)} (${isNaN(climbRaw) ? "-" : climbRaw.toFixed(2)})`);
}
