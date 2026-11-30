// Loads a local export, Strava or Garmin, into normalized records with activity-file detail. Node only.
// Either source is a full input to the model. Garmin's VO2max readings are used only to check results.
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { importActivitiesCsv } from "../src/strava.js";
import { importGarminSummaries, fitMatcher } from "../src/garmin.js";
import { decodeFit } from "../src/fit.js";
import { readZip } from "../src/zip.js";
import { chunksFromRecords, anchorToReferenceGap } from "../src/score.js";

export const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "..");
const latest = pre => fs.readdirSync(root).filter(d => d.startsWith(pre)).sort().pop();

// what every importer adds from an activity's FIT file
function attachFit(r, fit) {
  r.tz_offset_s = fit.tzOffset ?? r.tz_offset_s;
  r.indoor = fit.session?.subSport === 1 || !fit.records.some(p => p.lat !== null);
  r.chunks = chunksFromRecords(fit.records);
  if (!process.env.NO_ANCHOR) anchorToReferenceGap(r);                                                        // Strava runs with an adjusted pace
  const temps = fit.records.map(p => p.temp).filter(t => t !== null).sort((a, b) => a - b);
  r.watch_temp_c = temps.length > 30 ? temps[temps.length >> 1] : null;     // wrist sensor: reads warm
  const p0 = fit.records.find(p => p.lat !== null);
  r.start_ll = p0 ? [p0.lat, p0.lon] : null;                                    // used only to look up weather, rounded first
  r.end_ts = fit.records.length ? fit.records[fit.records.length - 1].t * 1000 : r.ts + r.elapsed_s * 1000;
}

export function loadStrava(dir = path.join(root, latest("strava-export") || "")) {
  const acts = importActivitiesCsv(fs.readFileSync(path.join(dir, "activities.csv"), "utf8"));
  let decoded = 0;
  for (const r of acts.filter(a => a.type === "run")) {
    if (!r.file || !/\.fit(\.gz)?$/.test(r.file)) continue;
    let buf = fs.readFileSync(path.join(dir, r.file));
    if (r.file.endsWith(".gz")) buf = zlib.gunzipSync(buf);
    const fit = decodeFit(new Uint8Array(buf));
    if (!fit) continue;
    decoded++; attachFit(r, fit);
  }
  return { acts, decoded, source: "strava" };
}

export function loadGarmin(dir = path.join(root, latest("garmin-export") || "")) {
  const di = path.join(dir, "DI_CONNECT");
  const fitDir = path.join(di, "DI-Connect-Fitness"), upDir = path.join(di, "DI-Connect-Uploaded-Files");
  const acts = importGarminSummaries(fs.readdirSync(fitDir).filter(f => f.endsWith("summarizedActivities.json")).map(f => fs.readFileSync(path.join(fitDir, f), "utf8")));
  const match = fitMatcher(acts.filter(a => a.type === "run"));
  let decoded = 0;
  for (const z of fs.existsSync(upDir) ? fs.readdirSync(upDir).filter(f => f.endsWith(".zip")) : []) {
    for (const e of readZip(new Uint8Array(fs.readFileSync(path.join(upDir, z))), zlib.inflateRawSync)) {
      if (!/\.fit$/i.test(e.name)) continue;
      const bytes = e.read(); if (!bytes) continue;
      const fit = decodeFit(bytes);
      if (!fit?.session) continue;
      const r = match(fit.session.start);
      if (!r || r.chunks) continue;
      decoded++; attachFit(r, fit);
    }
  }
  return { acts, decoded, source: "garmin" };
}

// Pick a source: SOURCE=garmin node tools/analyze.js, otherwise Strava if an export is present.
export function loadExport(source = process.env.SOURCE) {
  if (source === "garmin" || (!source && !latest("strava-export"))) return loadGarmin();
  return loadStrava();
}

// Garmin VO2max: maxMet * 3.5 is the unrounded value behind the whole number Garmin shows
export function loadGarminVo2(dir = latest("garmin-export") ? path.join(root, latest("garmin-export")) : null) {
  const out = [];
  const m = dir && path.join(dir, "DI_CONNECT", "DI-Connect-Metrics");
  if (!m || !fs.existsSync(m)) return out;
  for (const f of fs.readdirSync(m).filter(f => f.startsWith("MetricsMaxMet")))
    for (const x of JSON.parse(fs.readFileSync(path.join(m, f), "utf8")))
      if (x.sport === "RUNNING" && x.maxMet) out.push({ day: Date.parse(x.calendarDate + "T00:00:00Z"), vo2: x.maxMet * 3.5, shown: x.vo2MaxValue });
  return out.sort((a, b) => a.day - b.day);
}
