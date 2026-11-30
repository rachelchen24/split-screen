// Strava archive -> normalized activity records (the one format every card and the scores read).
// Columns checked against a real export (2026-11-29). activities.csv repeats some headers
// ("Elapsed Time", "Distance", "Max Heart Rate", ...): the first copy is in display units
// (km, rounded), the second is raw SI, so columns are looked up by position where it matters.
import { parseCsv } from "./csv.js";

const MON = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };

// "Nov 29, 2026, 8:03:49 PM" is UTC in the export
export function parseStravaDate(s) {
  const m = /^(\w{3}) (\d{1,2}), (\d{4}),? (\d{1,2}):(\d{2}):(\d{2}) (AM|PM)$/.exec(s.trim());
  if (!m) return null;
  let h = +m[4] % 12; if (m[7] === "PM") h += 12;
  return Date.UTC(+m[3], MON[m[1]], +m[2], h, +m[5], +m[6]);
}

const TYPE = {
  "Run": "run", "Virtual Run": "run", "Trail Run": "run", "Walk": "walk", "Hike": "hike", "Ride": "ride",
  "Virtual Ride": "ride", "E-Bike Ride": "ride", "Swim": "swim", "Weight Training": "strength",
  "Elliptical": "elliptical", "Stair-Stepper": "stairs", "Workout": "workout", "Yoga": "yoga",
};

// races: Strava's own tag is rarely set (3 of 1,229 runs in the test export), so also read the title
const RACE_RE = /\b(race|5k|10k|half[- ]?marathon|marathon|xc|invitational|meet|chip time|bib)\b/i;
const NOT_RACE_RE = /\b(pace|shakeout|training|workout|tomorrow|pre[- ]?race|pre meet|tempo|strides|warm ?up|wu|cool ?down|attempted)\b|\d+ ?x ?\d/i;

export function importActivitiesCsv(text) {
  const rows = parseCsv(text);
  const head = rows[0];
  const first = name => head.indexOf(name);
  const last = name => head.lastIndexOf(name);
  const col = {
    id: first("Activity ID"), date: first("Activity Date"), name: first("Activity Name"), type: first("Activity Type"),
    elapsed: last("Elapsed Time"), moving: first("Moving Time"), dist: last("Distance"),
    gain: first("Elevation Gain"), avgHr: first("Average Heart Rate"), maxHr: first("Max Heart Rate"),
    cad: first("Average Cadence"), gap: first("Average Grade Adjusted Pace"), gad: first("Grade Adjusted Distance"),
    file: first("Filename"), tag: first("Tag"), gear: first("Activity Gear"), temp: first("Weather Temperature"),
    humidity: first("Humidity"), dirt: first("Dirt Distance"),
  };
  const num = (r, i) => { const v = i >= 0 ? r[i] : ""; return v === "" || v === undefined ? null : Number(v); };
  const out = [];
  for (const r of rows.slice(1)) {
    const ts = parseStravaDate(r[col.date] || "");
    if (ts === null) continue;
    const name = r[col.name] || "", tags = (r[col.tag] || "").split("|").filter(Boolean);
    const type = TYPE[r[col.type]] || "other";
    out.push({
      id: r[col.id], ts, name, type, rawType: r[col.type],
      distance_m: num(r, col.dist) ?? 0, moving_s: num(r, col.moving) ?? 0, elapsed_s: num(r, col.elapsed) ?? 0,
      gain_m: num(r, col.gain), avg_hr: num(r, col.avgHr), max_hr: num(r, col.maxHr), cadence: num(r, col.cad),
      gap_mps: num(r, col.gap), gad_m: num(r, col.gad),   // Strava's grade-adjusted pace and grade-adjusted distance                          // Strava's grade-adjusted speed, m/s (when it computed one)
      weather_c: num(r, col.temp), humidity: num(r, col.humidity), dirt_m: num(r, col.dirt) ?? 0,
      gear: r[col.gear] || null, file: r[col.file] || null, tags,
      is_race: type === "run" && (tags.includes("race") || (RACE_RE.test(name) && !NOT_RACE_RE.test(name))),
      tz_offset_s: null,                                 // filled from the activity file when there is one
    });
  }
  return out.sort((a, b) => a.ts - b.ts);
}
