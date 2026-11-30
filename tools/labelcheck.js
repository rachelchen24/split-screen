// Checks the athlete's hand labels (data-private/feedback.json) against the latest analysis.json.
// Usage: node tools/labelcheck.js   (run tools/analyze.js first)
import fs from "fs";
import path from "path";
import { root } from "./load.js";

const J = JSON.parse(fs.readFileSync(path.join(root, "data-private", "analysis.json"), "utf8"));
const FB = JSON.parse(fs.readFileSync(path.join(root, "data-private", "feedback.json"), "utf8"));
const day = r => new Date(r.ts + (r.tz ?? -5 * 3600) * 1000).toISOString().slice(0, 10);
const near = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) <= 864e5;          // labels are remembered local dates
for (const l of FB.labels) {
  const r = J.runs.find(x => x.name === l.name && near(day(x), l.date));
  const got = r ? `score ${r.score}` : "not scored";
  const notes = r ? r.explain.notes.filter(n => /Treadmill|heart rate, so|Speed work|First run in|longest|trails|stops?,/.test(n)).map(n => n.split(".")[0]) : [];
  console.log(`${l.date} ${l.name.padEnd(40).slice(0, 40)} ${got.padEnd(11)} expect: ${(l.expect || "-").padEnd(22)} ${notes.join(" | ")}`);
}
