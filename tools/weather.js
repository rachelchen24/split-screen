// Historical weather for every run, from the Open-Meteo archive (ERA5 reanalysis; free, no key).
// Usage: node tools/weather.js
// Privacy: start points are snapped to a 0.25-degree grid (~25 km) before any request, and one request
// covers a whole grid cell's date range, so the service sees a few rough areas and dates, never routes.
// Saves raw responses to data-private/weather/cells/ and per-run conditions to data-private/weather/runs.json.
import fs from "fs";
import path from "path";
import { loadStrava, root } from "./load.js";

const OUT = path.join(root, "data-private", "weather");
fs.mkdirSync(path.join(OUT, "cells"), { recursive: true });
const snap = x => Math.round(x * 4) / 4;
const day = ts => new Date(ts).toISOString().slice(0, 10);

const { acts } = loadStrava();
const runs = acts.filter(a => a.type === "run" && a.start_ll);
const cells = new Map();
for (const r of runs) {
  const key = `${snap(r.start_ll[0]).toFixed(2)},${snap(r.start_ll[1]).toFixed(2)}`;
  if (!cells.has(key)) cells.set(key, []);
  cells.get(key).push(r);
}
console.log(`${runs.length} outdoor runs with GPS in ${cells.size} grid cells`);

const HOURLY = "temperature_2m,relative_humidity_2m,dew_point_2m,apparent_temperature,wind_speed_10m";
const results = {};
for (const [key, rs] of cells) {
  const file = path.join(OUT, "cells", key.replace(",", "_") + ".json");
  let data;
  if (fs.existsSync(file)) data = JSON.parse(fs.readFileSync(file, "utf8"));
  else {
    const [lat, lon] = key.split(",");
    const start = day(Math.min(...rs.map(r => r.ts))), end = day(Math.max(...rs.map(r => r.ts)));
    const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=${start}&end_date=${end}&hourly=${HOURLY}&timezone=GMT`;
    const res = await fetch(url);
    if (!res.ok) { console.error(key, res.status, await res.text()); continue; }
    data = await res.json();
    fs.writeFileSync(file, JSON.stringify(data));
    console.log(`fetched ${key}: ${start} to ${end}, ${rs.length} runs`);
    await new Promise(ok => setTimeout(ok, 400));      // be polite to a free service
  }
  const idx = new Map(data.hourly.time.map((t, i) => [t, i]));
  for (const r of rs) {
    const mid = new Date((r.ts + (r.end_ts || r.ts)) / 2), hour = mid.toISOString().slice(0, 13) + ":00";
    const i = idx.get(hour);
    if (i === undefined) continue;
    const H = data.hourly;
    results[r.id] = { cell: key, temp_c: H.temperature_2m[i], rh: H.relative_humidity_2m[i], dew_c: H.dew_point_2m[i],
      feels_c: H.apparent_temperature[i], wind_kmh: H.wind_speed_10m[i] };
  }
}
fs.writeFileSync(path.join(OUT, "runs.json"), JSON.stringify(results));
console.log(`weather for ${Object.keys(results).length} runs -> data-private/weather/runs.json`);
