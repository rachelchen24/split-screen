// Debug helper: node tools/inspect.js "<run name substring>" [date YYYY-MM-DD]
import { loadStrava } from "./load.js";
import { markIntervals, estimateHrMax, isIntervalSession, usableChunks } from "../src/score.js";
const { acts } = loadStrava(); const h = estimateHrMax(acts); markIntervals(acts.filter(a => a.type === "run"));
const [q, day] = process.argv.slice(2);
for (const r of acts.filter(a => a.type === "run" && a.name.includes(q) && (!day || new Date(a.ts).toISOString().startsWith(day)))) {
  const c = r.chunks || [];
  console.log(new Date(r.ts).toISOString().slice(0, 16), r.name, (r.distance_m / 1609.344).toFixed(2), "mi", "moving", r.moving_s, "elapsed", r.elapsed_s,
    "| pauses", c.pauses, "pausedS", c.pausedS, "movingS", c.movingS, "interval?", isIntervalSession(r));
  console.log("  chunks", c.map(x => `${(1609.344 / x.gap / 60).toFixed(2)}@${Math.round(x.hr || 0)}${x.warm ? "w" : ""}`).join(" "), "| usable", usableChunks(r, h).length);
}
