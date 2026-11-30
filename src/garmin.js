// Garmin Connect export -> the same normalized activity records as src/strava.js, so everything
// downstream (cards, Run Score, Fitness Score) works the same for Garmin-only users.
// Inputs, from the export's DI_CONNECT folder:
//   DI-Connect-Fitness/*_summarizedActivities.json   one summary per activity (units: cm, ms)
//   DI-Connect-Uploaded-Files/*.zip                   the original FIT files (matched to summaries by start time)
// Differences from Strava, handled here:
//   - titles are automatic ("Marysville Running"), so races can't be read from names
//   - no "Dirt Distance": trail_running activities count as fully on trails
//   - no weather; heat notes need the weather lookup

const TYPE = {
  running: "run", treadmill_running: "run", track_running: "run", trail_running: "run", indoor_running: "run",
  virtual_run: "run", street_running: "run", ultra_run: "run", walking: "walk", hiking: "hike", cycling: "ride",
  road_biking: "ride", indoor_cycling: "ride", mountain_biking: "ride", lap_swimming: "swim", open_water_swimming: "swim",
  strength_training: "strength", elliptical: "elliptical", stair_climbing: "stairs", yoga: "yoga",
};

export function importGarminSummaries(jsonTexts) {
  const out = [];
  for (const text of jsonTexts) {
    const data = JSON.parse(text);
    for (const a of data[0]?.summarizedActivitiesExport || []) {
      const type = TYPE[a.activityType] || "other";
      const dist = (a.distance || 0) / 100;
      out.push({
        id: String(a.activityId), ts: a.startTimeGmt, name: a.name || "", type, rawType: a.activityType,
        distance_m: dist, moving_s: (a.movingDuration ?? a.duration ?? 0) / 1000, elapsed_s: (a.elapsedDuration ?? a.duration ?? 0) / 1000,
        gain_m: a.elevationGain != null ? a.elevationGain / 100 : null, avg_hr: a.avgHr ?? null, max_hr: a.maxHr ?? null,
        cadence: a.avgRunCadence ?? null, gap_mps: null, weather_c: null, humidity: null,
        dirt_m: a.activityType === "trail_running" ? dist : 0,
        gear: null, file: null, tags: [], is_race: false,
        tz_offset_s: a.startTimeLocal != null ? Math.round((a.startTimeLocal - a.startTimeGmt) / 1000) : null,
        source: "garmin",
      });
    }
  }
  return out.sort((a, b) => a.ts - b.ts);
}

// Match a decoded FIT file to its summary: same start time within a minute
export function fitMatcher(acts) {
  const byStart = new Map(acts.map(a => [Math.round(a.ts / 1000), a]));
  return startUnix => { for (let d = 0; d <= 60; d++) { const a = byStart.get(startUnix - d) || byStart.get(startUnix + d); if (a) return a; } return null; };
}
