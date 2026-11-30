// Debug helper: elevation and grade detail for one run. node tools/inspect-hills.js "<name substring>"
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { importActivitiesCsv } from "../src/strava.js";
import { decodeFit } from "../src/fit.js";
import { root } from "./load.js";
const dir = path.join(root, fs.readdirSync(root).filter(d => d.startsWith("strava-export")).sort().pop());
const acts = importActivitiesCsv(fs.readFileSync(path.join(dir, "activities.csv"), "utf8"));
for (const r of acts.filter(a => a.name.includes(process.argv[2]))) {
  let b = fs.readFileSync(path.join(dir, r.file)); if (r.file.endsWith(".gz")) b = zlib.gunzipSync(b);
  const f = decodeFit(new Uint8Array(b)), p = f.records.filter(x => x.dist !== null);
  const alts = p.filter(x => x.alt !== null);
  let up = 0, steep = 0;
  for (let i = 10; i < p.length; i += 10) { const a = p[i - 10], c = p[i]; if (a.alt === null || c.alt === null || c.dist - a.dist < 5) continue;
    const g = (c.alt - a.alt) / (c.dist - a.dist); if (g > 0) up += c.alt - a.alt; if (Math.abs(g) > 0.12) steep += c.dist - a.dist; }
  console.log(r.name, new Date(r.ts).toISOString().slice(0, 10), "| CSV gain", r.gain_m, "m (", Math.round(r.gain_m * 3.281), "ft ) | Strava GAP", r.gap_mps,
    "avg", (r.distance_m / r.moving_s).toFixed(2), "m/s | weather", r.weather_c, "C humidity", r.humidity,
    "| records", p.length, "with altitude", alts.length, `(${Math.round(100 * alts.length / p.length)}%)`, "| climb from stream", Math.round(up), "m | distance on >12% grade", Math.round(steep), "m");
}
