# Prototype: All-time unwrapped (from garmin-commemoration)

This is the data-heavy page that used to live in `garmin-commemoration/site` and `tools`, moved here on 2026-11-29 as the starting point for Split Screen.

- `site/`: static page. Open `site/index.html`. Everything is computed in the browser from `window.WRAPPED_DATA`.
- `tools/build_data.py <garmin-export-folder> [out]`: rebuilds `site/data.js` from a Garmin Connect export.

`site/data.js` is Rachel's real activity history: dates, distances, heart rate, and start points rounded to about 11 km. Keep it out of any public repo or deploy. Split Screen will build the same records from an uploaded Strava export instead.

Sections already built here that the spec reuses: distance map, biggest mileage/time weeks with runners-up, activity mix (time vs count), treadmill vs outdoor, longest breaks, fastest runs, lowest heart rate, regular routes over time.
