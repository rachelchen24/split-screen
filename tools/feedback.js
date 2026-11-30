// Picks a varied batch of runs for the athlete to check from memory, skipping ones already labeled.
// Usage: node tools/feedback.js [count per category]
import fs from "fs";
import path from "path";
import { root } from "./load.js";

const J = JSON.parse(fs.readFileSync(path.join(root, "data-private", "analysis.json"), "utf8"));
const FB = JSON.parse(fs.readFileSync(path.join(root, "data-private", "feedback.json"), "utf8"));
const n = +process.argv[2] || 2;
const localDay = r => new Date(r.ts + (r.tz ?? -5 * 3600) * 1000).toISOString().slice(0, 10);
const done = new Set(FB.labels.map(l => l.date + "|" + l.name));
const pool = J.runs.filter(r => !done.has(localDay(r) + "|" + r.name) && r.mi >= 2);
const used = new Set();
const take = (label, xs) => xs.filter(r => !used.has(r.id)).slice(0, n).map(r => (used.add(r.id), [label, r]));
const heart = r => r.explain.factors[0];
const stopsOf = (r, k) => (r.explain.stops || []).filter(x => x.kind === k);
const picks = [
  ...take("Top score (not a race)", [...pool].filter(r => !r.race).sort((a, b) => b.score - a.score)),
  ...take("Bottom score", [...pool].sort((a, b) => a.score - b.score)),
  ...take("Called a good day (HR well below expected)", [...pool].filter(r => heart(r).delta !== null).sort((a, b) => a.explain.factors[0].delta - b.explain.factors[0].delta)),
  ...take("Called an off day (HR well above expected)", [...pool].filter(r => heart(r).delta !== null).sort((a, b) => b.explain.factors[0].delta - a.explain.factors[0].delta)),
  ...take("Has a fatigue stop", [...pool].filter(r => stopsOf(r, "fatigue").length).sort(() => 0.5 - Math.random())),
  ...take("Has a long break", [...pool].filter(r => stopsOf(r, "break").length && !stopsOf(r, "fatigue").length).sort(() => 0.5 - Math.random())),
  ...take("Treated as an interval session", [...pool].filter(r => /Interval session/.test(heart(r).detail)).sort(() => 0.5 - Math.random())),
  ...take("Detected as a race", [...pool].filter(r => r.race)),
  ...take("Middle of the pack (score 45-55)", [...pool].filter(r => r.score >= 45 && r.score <= 55).sort(() => 0.5 - Math.random())),
];
for (const [label, r] of picks) {
  const h = heart(r), stops = r.explain.notes.find(x => /stop/.test(x));
  console.log(`\n[${label}] ${localDay(r)} · "${r.name}" · ${r.mi} mi · score ${r.score}`);
  console.log("  " + h.detail.replace(/ Heat, short sleep.*$/, ""));
  if (stops) console.log("  " + stops);
}
