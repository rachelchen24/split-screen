# Split Screen — spec

A free year-in-review for athletes, built from the data export Strava already lets you download. Upload your archive, and everything is computed in your browser. Unlike a fixed calendar-year recap, you can drag a timeline to look at any stretch of time, like one marathon build.

Made by Rachel Chen. Not affiliated with Strava.

> Status: draft, 2026-11-29. Lives in `Projects/split-screen/`. `prototype/` holds the old Garmin "All-time unwrapped" page this builds on.

---

## 1. Why

- Strava put its year in review behind the paywall. People still want it.
- Strava lets anyone download their whole account as a zip. That means no Strava API, no OAuth, and no server ever touching anyone's activities.
- A recap you can scope to any date range doubles as a training-analysis tool: "show me June–November 2025, my marathon block."
- **The stats you always wanted but never knew you needed (guiding principle, 2026-12-01).** COROS, Garmin Connect and Amazfit dashboards already show what people know to ask for, and they do it well. Split Screen shouldn't compete with them on those. Every card should pass one test: *would the watch app ever show you this?* If yes, it's a supporting stat at most. The Garmin commemoration page is the model: it showed things that were never missed until they appeared.

## 2. Who it's for

Two audiences, two layers (decided 2026-11-29):
- **Victory Lap is for everyone:** hobby joggers and multisport people on Strava who want their year in review back without paying. Fun, simple, shareable.
- **Split Screen as a whole is for performance:** coaches and athletes training for a race, who want to analyze a block, see their threshold and training paces, and track fitness run by run. Deep Dive and the Performance Lab (§6.10) are built for them, and the Run Score (§10) is the headline feature.
- Later: Garmin exports too. The current Garmin site already works on normalized activity records, so a Garmin importer is close to free.

## 2b. Pricing (decided 2026-12-01)
- **Free:** Victory Lap (the calendar-year recap and share cards) **and the Run Score** for every run, with its breakdown and the Fitness Score trend. The Run Score is what gets people to try Split Screen and come back, so it stays free.
- **Paid (Split Screen):** the drag-anywhere timeline and block comparisons, Deep Dive, the Performance Lab (threshold, training paces, training load), the efficiency profile, and longer-term trend analysis. Paid tiers sell depth of analysis; nothing basic is held back.
- Price and payment provider are still to decide. Everything still runs in the browser; paying shouldn't mean uploading data.

## 3. User flow

1. **Landing.** One line on what it is, a sample recap they can scroll through, the privacy promise (§9), and "Made by Rachel Chen".
2. **Enter your name.** First and last name (required). This is the only thing that goes to the server (§8).
3. **Get your data.** Step-by-step instructions with screenshots (§4). Set expectations up front: Strava emails the archive, and it can take a while to arrive. Offer "I already have my zip" to skip ahead.
4. **Upload.** Drag in the `.zip`, or the unzipped folder. Nothing gets uploaded anywhere: the copy reads "stays on your computer".
5. **Processing + reveal.** Animated loading screen. Results unlock card by card as each stage finishes (§7).
6. **Recap.** **Victory Lap** story cards first, for the most recent calendar year in the data. A "Deep Dive" button opens the dashboard, which has the timeline scrubber.
7. **Share.** Export any card as an image, sized for Instagram stories, with "made with Split Screen" on it. Share images contain stats and charts only, never maps or route drawings.

## 4. Upload instructions (copy draft, check against the live Strava site before launch)

1. On a computer, go to strava.com and log in.
2. Click your profile picture (top right) → **Settings**.
3. Open **My Account** in the left menu.
4. Under **Download or Delete Your Account**, click **Get Started**.
5. Under **Download Request**, click **Request Your Archive**.
6. Strava emails you a download link. This can take a few hours.
7. Download the zip from the email. No need to unzip it: drop the whole `.zip` here.

Each step needs a screenshot. Strava changes its menus, so put a "last checked" date on the page.

**What's in the archive:** `activities.csv` (one row per activity: type, date, distance, moving/elapsed time, elevation, average HR, and so on), plus an `activities/` folder of per-activity files (`.fit.gz`, `.gpx`, `.tcx`, some gzipped). The CSV is enough for most of the stats. The files add GPS tracks, HR and elevation streams, and splits. Before building the parser, check the column names and units against a real export (yours).

## 5. The timeline (the main feature)

- **Where it lives (decided 2026-11-29):** the scrubber is in **Deep Dive** only. **Victory Lap** (the year in review) is always one **calendar year**: the latest year by default, with a year picker for earlier ones. No custom ranges in Victory Lap.
- A **dual-handle scrubber** over a weekly-volume sparkline, sticky at the top of Deep Dive. Drag either handle, or drag the selected window to slide it.
- **Presets:** Last 365 days (default) · each calendar year in the data · All time · Last 90 days · Custom (date pickers).
- Every card recomputes for the selected range. All of it is in-memory math over normalized records, so it should feel instant.
- **Compare to previous period:** each headline number shows a delta against the same-length window just before it. For a calendar year that's year over year; for a 16-week block it's the 16 weeks before. This replaces a hard-coded YoY.
- **Deep Dive's "Last 365 days" preset counts back from the latest activity in the upload, not from today.** Otherwise someone who stopped running months ago sees a mostly empty year. The prototype already works this way.
- If there's no earlier data for the previous period (for example "All time", or a range that starts at the first activity), hide the deltas instead of comparing against zeros.
- **Time zones (decided):** day, week and time-of-day stats use the activity's local time. If Strava's `activities.csv` dates turn out to be UTC, convert using the start GPS point's time zone, and use the browser's zone for activities without GPS.
- The range is kept in the URL hash (`#from=2025-06-01&to=2025-11-30`) so a refresh keeps it. It holds dates only, never data.

## 6. Recap cards

The recap has two modes:
- **Victory Lap:** the calendar-year story cards below, the fun shareable version, about 10–15 cards.
- **Deep Dive:** a dashboard of every metric for coaches, serious athletes and data nerds (§6.9), with the timeline scrubber (§5).

**Top-3 rule:** every "most / biggest / fastest / longest" card shows the winner large, with the 2nd and 3rd smaller underneath ("runner-up", "third"). Tap any of the three to see that activity. If there's a tie, both get the same rank.

**Victory Lap additions (requested 2026-12-01):**
- **Streaks card:** the longest run streak (days in a row with a run) and the longest exercise streak (days in a row with any activity), plus the current streak of each, with the dates. Top-3 rule applies. "Your longest run streak: 23 days (Mar 4 – Mar 26)."
- **Animations in a running and moving aesthetic** on every card: numbers that count up like a race clock, lines that draw themselves like a GPS track, cards that slide in like runners down a lane, a finish-line wipe between cards, and lap-counter progress.
- **Save to share in one tap:** every card can be saved as an **image** (PNG) or as the **animation itself** (a short video, recorded in the browser with no upload), sized for stories, with "made with Split Screen" on it.
- **Percentiles against other runners** ("you ran more days than __% of runners; more miles, more time, more treadmill, more repeats of the same route"). See "Comparing with other runners" below for what's possible.

Keep from the current Garmin page, scoped to the selected range:

### 6.1 Total time, made fun
- Big number: **918 hours**.
- Per-day and per-week averages: "That's **1 h 15 min a day**, or **8 h 47 min a week**." Compute these over the days in the range, not just the days you trained.
- **Equivalents** that rotate (tap for another), chosen so the number is between 2 and 999:
  - "You could have watched *Pitch Perfect* **492 times**" (112 min).
  - Every episode of a long sitcom, the extended Lord of the Rings trilogy, a NYC→Tokyo flight, a well-known concert film, and so on.
  - Keep a curated list with runtimes in a JSON file, and check each runtime before shipping.
- Same idea for distance (marathons, the length of a country, laps of a track) and climbing (Everest, Eiffel Towers, Empire State Buildings).

### 6.2 Where the time went (pie chart, now two ways)
- Toggle, or two donuts side by side: **% of time** vs **% of activities**.
- Center label: "918 hours · 1,204 activities".
- The interesting part is the gap: "Running was 61% of your time but only 45% of your activities, so your runs were your long sessions." Generate one line like that from the biggest difference.

### 6.3 Biggest weeks
- Highest-mileage week and highest-hours week in the range, each with its Mon–Sun stacked bar by activity type (already built).

### 6.4 Fastest runs
- Quickest average pace, continuous efforts only (the existing interval-session filter stays).

### 6.5 Easiest heart rate
- Lowest-HR runs / easy-run HR card (already built).

### 6.6 Distance on a map, drawn as a line
- An animated line that draws your total distance across the map, starting from your home city. Home is inferred from where most activities start, snapped to city level. "Your 2,140 miles would take you from Seattle to Chicago."
- The line traces a real path between cities: a great-circle arc (already built), or a road route between cities as a stretch goal. It animates with `stroke-dashoffset`.
- If there's no GPS (all treadmill), fall back to a default city the user can change.

### 6.7 Your regular routes (changed)
- Route matching from GPS tracks stays.
- **New Victory Lap card: "Your most-run route."** The route you ran most in the range: its shape drawn on a mini map, run count, total miles on it, and when you first and last ran it. The 2nd and 3rd most-run routes go underneath (top-3 rule). The route picker is sorted by run count too.
- **Replace the half-vs-half median comparison.** Halves blur together: with 32 runs, runs 16 and 17 can be days apart and land in opposite groups.
- New comparison: **first N vs last N**, with N = 3 if the route has 6–9 runs and N = 5 if it has 10 or more. Fewer than 6 runs: no comparison, just the list.
- **Require a gap:** the last run of the "first" group and the first run of the "last" group must be at least 4 weeks apart. If they aren't, shrink N, or skip the comparison.
- Show each group's date span ("Mar–Apr 2025 vs Sep–Oct 2026") so it's clear what's being compared.
- Under the tiles, a **fitness trend**: pace and HR for every run on the route over time, with a robust trend line (Theil–Sen, so one bad day doesn't swing it). For HR, also show pace per heartbeat (speed ÷ HR), which captures "same pace, lower HR" in one number.

### 6.7b New: Personal route heatmap (added 2026-12-02)
- Every GPS track you've ever run drawn together on one map. Streets you run often glow brighter, and one-off routes stay faint. It only uses your own runs, never anyone else's.
- Pan and zoom, and filter by the selected date range and activity type.
- Draw the tracks on a canvas layer over the map tiles, because thousands of SVG lines would be too slow.
- **Privacy:** in-app only. It shows exactly where you start and finish, so it follows the §3 rule: share images never include it.

### 6.8 New: Run Score (§10)
- "Your most impressive run of this period" with its score and what drove it.
- Score distribution over the range, plus your top 5.
- **Score over time:** every run's score as a dot, with a robust trend line. Scores compare each run against your *whole* history (§10), so this chart is the progress story: the trend rises as you get fitter.
- **Fitness Score card:** the continuous fitness line (§10, step 3), with this period's change ("+2.4 since January").

### 6.9 Deep Dive: everything you've ever wanted to know about your running
Strava stops at weekly mileage and a 4-week average. Deep Dive goes further.

**Easy-run check (new):**
- Estimate each athlete's easy range from their own runs: the pace and heart rate band their typical easy runs fall in, using Strava's own HR zones when the export has them (§6.9 zones).
- Report how many easy runs landed in that range, and how many were **too fast** (HR or pace above the band) or **too slow** (well under it). For example: "71% of your easy runs were actually easy. 22% were too fast."
- Show a dot plot of easy runs (pace on one axis, HR on the other) with the easy band shaded, plus the trend in that percentage over time.

**How every metric is shown:**
- The value for the selected range.
- **vs the previous period:** the same-length window right before it, so a 3-month selection compares the last 3 months with the 3 months before that. It's shown as a delta with an up or down arrow, colored by whether that direction is good. Longer long runs are good; a bigger gap between runs is neutral.
- A small line of the metric over time (rolling 4-week value), so you can see the trend and not just the two numbers.
- Tap a metric for a full-size chart. Wherever the metric points to specific activities, it lists the top 3.
- **Split the range:** an option to cut the selected range into two halves, or into calendar months, to watch a build progress inside one block.

**Frequency and rhythm**
- Runs per week (mean and median), active days per week, rest days per week
- Average and longest time between runs; distribution of gaps (same day / 1 day / 2 days / 3+)
- Double days (2+ runs in a day): count, and % of weeks that have one
- % of weeks with ≥ 3, ≥ 5, ≥ 7 runs
- Day-of-week heatmap (which days you run, and how far) and time-of-day profile

**Run length**
- Average and median run distance and duration, over time
- Distribution of run lengths (histogram of short / medium / long), and how it shifted vs the previous period
- **Long run:** the longest run of each week, its average, its trend, and its share of weekly volume (a long run that's over ~30–35% of the week is worth flagging)
- Longest run of the range (top 3)

**Volume and load**
- Weekly distance and time: mean, peak (top 3 weeks), trend
- Week-over-week ramp %, with weeks that jump more than ~10–15% highlighted
- Acute:chronic load (7-day vs 28-day volume). Present it as context, not an injury predictor; the research on it is mixed.
- Total climbing, and climbing per mile

**Intensity**
- Hard efforts per week, and **time between hard efforts** (mean, shortest, and trend)
- Easy / moderate / hard split by time ("are you actually doing 80/20?")
- Time in HR zones, using **Strava's zones**. If the export includes the athlete's zone settings, use those. If not, use Strava's default max-HR-based zones, with max HR taken from the athlete's own runs. Users can edit them.
- Easy-run pace and easy-run HR over time
- **Aerobic efficiency:** speed per heartbeat on easy runs. If it's going up, the same effort is getting faster.
- Cardiac drift on long runs (HR in the second half vs the first, at similar pace), from the activity files

**Speed**
- **Best efforts inside any run:** fastest 400 m, 1 mi, 5K, 10K, half and full, found from GPS/time streams (top 3 for each)
- Predicted race times from the personal distance curve (§10), and how they changed vs the previous period
- Fastest runs by average pace (already built)

**Consistency**
- Longest streak of active days and of active weeks (top 3)
- Consistency score: % of weeks within ±25% of your median week
- Longest break (already built), and how long it took to get back to your previous volume afterward

**Terrain and conditions**
- Treadmill vs outdoor (already built), road vs trail when the activity type says
- Hilliest runs (climbing per mile, top 3)

#### What counts as a hard effort
This needs one documented definition that's used everywhere: hard-effort counts, time between hard efforts, and the intensity split. A run is **hard** if any of these is true, checked in this order:
1. Marked as a race or workout in Strava (workout type in the export).
2. **Interval structure** detected in the activity file: repeated fast/slow segments (the existing interval filter already spots paused-timer reps).
3. **Heart rate:** ≥ 15 min in zone 4+, or average HR ≥ ~85% of max HR for the whole run. The Strava export has no resting HR, so zones are % of max HR, with max HR estimated as a high percentile (about the 99th) of per-run max HR, ignoring spikes. Heart-rate-reserve zones are offered only if the user types in a resting HR.
4. **Pace:** grade-adjusted pace at or faster than the athlete's *current* threshold pace (about 1-hour race pace) for ≥ 15 min. Unlike the Run Score, this threshold comes from a rolling estimate over the previous 12 weeks, so a tempo still counts as hard after time off or an injury, when you're slower than your all-time best.

- The settings show the thresholds and let people change them ("I count tempos as hard").
- Each hard run shows *why* it counted ("hard: 22 min in zone 4+").
- Runs with no HR and no GPS (treadmill without a strap) can only be classified by rule 1, so say so instead of guessing.
- Validate the rules on your own data: hand-label ~50 of your runs as easy/hard and check how well the rules agree with you.

### 6.10 Performance Lab (the nerdiest layer)
For coaches and athletes training for performance. Every number shows how it was estimated and how confident it is. Anything that's a rough estimate says so on the card.

**Lactate threshold (estimated)**
- No watch can measure blood lactate, so Split Screen shows no lactate *values* (mmol/L). It estimates the **threshold**: the pace and heart rate you could hold for about an hour.
- **Threshold pace** from the personal distance curve (§10): the predicted pace for a ~60-minute effort, cross-checked against recent races.
- **Threshold heart rate (LTHR)** from your own hard efforts: average HR over the last 20 minutes of steady, near-maximal efforts of 30–60 minutes (races and tempos found automatically). If there are none in the range, fall back to a % of max HR and label it "rough estimate".
- Show how threshold pace and LTHR changed over the selected range.
- Experimental, v2: find the point where HR stops rising in step with pace across your runs (an HR–pace breakpoint). Label it experimental and validate it against the race-based estimate before showing it to anyone.

**Training paces (Daniels-style)**
- Compute a fitness level from a recent race or best effort using the published Daniels–Gilbert (1979) oxygen-cost and time-to-exhaustion equations. Derive **Easy, Marathon, Threshold, Interval and Repetition** paces from it.
- Also compute the same paces from the Fitness Score (§10) and show both, so athletes can see whether their races and their everyday runs agree.
- Compute the paces with the formulas; don't copy Daniels' published tables. "VDOT" may be a trademark, so call it something like "Daniels-style training paces", and check the name before launch.
- Tie-ins: the easy-run check (§6.9) uses this Easy pace band, and the hard-effort rules use the Threshold pace.

**Training load: fitness, fatigue, form**
- A load number per run from heart rate and duration (Banister TRIMP), or from pace relative to threshold when there's no HR.
- Long-term load (about a 42-day average), short-term load (about 7 days), and their difference ("form") over time. This is the chart coaches use to plan tapers.
- Mark races on it so athletes can see what their form was going into each race.

**Aerobic decoupling (Pa:HR)**
- On steady runs over ~60 minutes: how much the pace-to-HR ratio drifts from the first half to the second. Under about 5% is the usual sign of a solid aerobic base.
- Trend over time on long runs.

**Race predictor**
- Predicted 5K, 10K, half and marathon from the Fitness Score and from the distance curve, with a range, plus how each prediction changed over the block.

### Other new card ideas (backlog, pick later)
- Streaks (longest run of consecutive active days or weeks).
- Time-of-day personality: early bird / lunch runner / night owl.
- Most-used gear, if the export includes it.
- Longest single activity, biggest climb.

## 7. Processing and reveal

The slow part is decompressing and parsing hundreds or thousands of activity files, not the math. Split it into stages that unlock cards as they finish:

| Stage | Input | Unlocks | Expected time |
|---|---|---|---|
| 1. Read zip index + `activities.csv` | CSV | Totals, averages, equivalents, pie charts, biggest weeks, fastest runs, timeline | < 2 s |
| 2. Parse activity files (in a Web Worker) | `.fit.gz` / `.gpx` / `.tcx` | Map line, home city, routes, route heatmap, HR/elevation details | seconds to ~1 min |
| 3. Route matching | GPS tracks | Regular routes + trends | a few s |
| 4. Run Score model fit | per-run features | Run Score cards | < 2 s |

- Loading animation: a runner icon going around a track, where each lap is one finished stage, with live counts ("Reading 1,204 activities… 640 / 1,204").
- Cards reveal one at a time with a "Next" tap, like Wrapped stories. If the user gets ahead of the parser, the card says "still warming up…" and fills in when it's ready.
- Everything runs in a Web Worker so the page never freezes. Archives can be several GB, so stream the zip entries (`fflate`) instead of loading the whole thing into memory.
- Cache the parsed records in IndexedDB, in the user's own browser, so a refresh doesn't re-parse. A "Forget my data" button clears it.

## 8. Names + admin dashboard

- **What's collected:** first name, last name, a timestamp, and (optionally) which presets they used. No activity data, no email, no location.
- **Backend:** one small endpoint and one table. Suggested: Cloudflare Pages (static site) + a Worker (`POST /api/visit`) + D1 (SQLite). Free tier, no servers to run.
- **Admin dashboard** (`/admin`, behind Cloudflare Access so only Rachel can log in): total users, new users per day/week, a searchable name list, and repeat visits.
- Rate-limit the endpoint and cap name length so nobody can spam the table.

## 9. Privacy and credit

Disclaimer copy. It has to be accurate, so it says the name is saved:

> **Your activity data never leaves your device.** Your runs, routes and heart rate are read and processed entirely in your browser, and none of it is sent to Rachel or anyone else. The only thing saved is the name you type in, so Rachel can see how many people use Split Screen. Close the tab and your data is gone (or click "Forget my data").

Also:
- **Share images must not give away where someone lives.** Route shapes and map cards are drawn with the first and last 300 m cut off (as the prototype already does), and a share image of a map never shows street-level zoom.
- Self-host the fonts (Anton, Silkscreen, body font) instead of loading them from Google Fonts, so the only outside requests are map tiles.
- Map tiles come from a tile provider, which sees which map area is being viewed (like any map on the web). Say so in the privacy page.
- "Not affiliated with, endorsed by, or connected to Strava." Use the name Strava only to describe the import ("works with your Strava export"). No Strava orange, logos or fonts.
- **Credit:** "Made by Rachel Chen" in the header and footer, on every shared image, and on an About page linking to Rachel's site/LinkedIn/GitHub.

## 10. Run Score and Fitness Score (the rigorous part)

**What the Run Score is (definition, decided 2026-11-30).** *How much running your body delivered on a given day, measured against every run you've ever done.* Perceived effort is the input: how hard it felt. The Run Score is the output: what that effort produced (pace for the conditions, how your heart handled it, how big the run was) on your all-time scale.
- **Why it's new:** runners already track perceived effort (RPE) for how a run felt; that needs no calculation. Nothing measured what the effort *delivered* relative to your own history, and that's the gap the Run Score fills. The page has to make this very clear, because people will look at an old run they felt great on, see a low score, and be confused. The answer, on the card itself: "You've gotten fitter since. The same effort now gets you more."
- Because the scale is your whole history, **earlier runs naturally score lower than recent ones at the same perceived effort.** Rising scores mean you're getting more out of the same effort, which is the point.
- So the score is **not** perceived effort and doesn't replace it. Read the two together: a hard-feeling run with a high score is a breakthrough, and a hard-feeling run with a low score is a day to rest or look into.
- On the page (short version): "Your Run Score compares this run with every run you've done. Early runs score lower even when they felt just as hard. That's your fitness growing, not a bad run. It's a trend line, not a verdict; trust how it felt."
- Every athlete is calibrated on their own runs (efficiency profile below), so scores aren't comparable between people. A 90 for one runner isn't a 90 for another.

**Name (decided 2026-12-01): it stays "Run Score".** Other names considered and rejected: Split Score, CPE ("computer perceived effort"), Legs, Engine, Gas Tank, Pulse, Readout, Body Check, Form Check, RBP.

**Comparison window: the previous 12 weeks (decided 2026-12-01; replaces the 2026-11-30 "whole history" decision).**
- The whole-history scale was chosen with a year-in-review in mind. As a live app, a run is more useful judged against **your recent self** (the last N weeks): "how did my body perform today, compared with how I've been lately?" That's also what the good-day / off-day line on each card already does.
- **One score, one line, not two scores:**
  - **The Run Score** compares a run with your runs from the previous 12 weeks (about one training block). Each run uses only runs before it. A great day scores high whether you're in peak shape or coming back.
  - **The Fitness Score line** shows long-term progress over all time (already built: the continuous VO₂max-like line). Progress lives here, not in the score.
  - So there's no second "run score" to confuse people. The score answers "was today good for me right now?" and the line answers "am I getting fitter?"
- **For data nerds (paid tier):** a "compare against" switch for the window (6 weeks / 12 weeks / 1 year / all time), with all-time being today's behavior.
- **To do (next build):** implement the 12-week window, then re-validate before it ships: races vs training runs, the athlete's labels and held-out checks, all under the recent-window score. The labels' expectations may shift (e.g. "early runs score lower" stops being true).

**Live data (if Split Screen connects to Garmin, COROS or Strava later).**
- **Each run is scored when it arrives, using only data from before it, and the score is frozen.** It never changes later, the way a sleep score doesn't change. With a recent-window score this is natural: a new run is compared with the previous N weeks.
- **The same rule applies to uploads:** process the history in order and score each run as if it had just arrived, so uploaded and live scores mean the same thing.
- The Fitness Score line simply extends with each new run.
- What can be recomputed: the efficiency profile (heat, hills, terrain) updates as data arrives. Already-shown scores stay frozen, with a note if the model version changed.

**The score measures; the athlete interprets (product philosophy, decided 2026-12-01).**
- **The Run Score is a performance index derived from activity data:** how well your *body* performed on this run compared with your other runs. It does not measure, grade or replace perceived effort (RPE). Runners track RPE themselves, and should.
- **It deliberately knows nothing about sleep, food, stress or illness.** That's the point. A low score on a day you slept 5 hours and lived on apple juice is the score working: you supply the context. The model never pretends to be a coach that knows why.
- **Say "performance index", not "a measurement of physiological efficiency"**, on the page and in the methods.
- **Reading the score next to your own RPE** (shown as prompts to interpret, never as diagnoses or training advice):

| | Low RPE (felt easy) | High RPE (felt hard) |
|---|---|---|
| **High score** | Great day: efficient and felt easy | Strong output that took a lot |
| **Low score** | A mismatch worth a look (heat, terrain, a watch glitch?) | Rough day; maybe a recovery signal |

- Strava's export has a "Perceived Exertion" column. When a user has logged RPE, the app can show this pairing automatically. Otherwise the runner keeps it in their own head or log.
- The central question isn't "how good are you?" It's "how are you doing compared with yourself?"

One model, two numbers:

- **Run Score, 1–100:** every run you've ever done on one scale. Early runs land low (around 20). As you get fitter, typical runs climb to 50–70, and PRs, great long runs and days where your heart rate was much lower than usual reach 90+. Two runs on the same route score differently if their pace and heart rate differ.
- **Fitness Score:** a continuous fitness trend that measures roughly what VO₂max measures, updated after every run and shown to one decimal (52.3, 52.4…). Garmin's VO₂max moves in whole-number steps and Strava doesn't show one, so this is the zoomed-in version. Call it a "fitness estimate", never "VO₂max", because it isn't a lab test.

**What "good" and "bad" mean (decided 2026-11-29):**
- A **good run** is fast for its distance, big (long, or lots of climbing), or one where your heart rate was much lower than usual for the pace.
- A **bad run** is one where something was off: heart rate much higher than usual at your normal pace, or pace much slower than usual at your normal heart rate. Poor sleep, under-fueling, heat or getting sick all show up this way.

### Step 1: clean each run
- **Grade-adjusted pace (GAP)** from the elevation stream, using the Minetti et al. (2002) cost-of-running-on-slopes curve.
- **Smooth elevation first.** GPS and barometer elevation jitters, so use a rolling median over about 30 m of distance, and cap grades at about ±30%.
- Split the run into ~1 km chunks. Drop the first ~5 minutes (heart rate lags behind pace at the start) and any paused time.
- Treadmill runs have no GAP, and watch pace indoors is unreliable without a foot pod, so they count with less weight.

### Step 2: a fitness estimate for each run
For each steady chunk:
1. **Oxygen cost of the pace:** the ACSM running equation, VO₂ ≈ 3.5 + 0.2 × speed (ml/kg/min, speed in m/min, using GAP so hills are already flattened).
2. **How hard your body was working:** convert heart rate to a fraction of max using Swain et al. (1994): %HRmax ≈ 0.64 × %VO₂max + 37. Max HR comes from your own runs (a high percentile of per-run max HR, ignoring spikes), or from what the user enters.
3. **Chunk estimate** = oxygen cost ÷ fraction of max.

The run's estimate is the median over its steady chunks. Chunks below about 65% of max HR are skipped, because the heart-rate relation is weak at very easy effort. This captures exactly the good/bad-day idea: the same pace at a lower heart rate gives a higher estimate.

**Long-run correction:** heart rate drifts up during long runs even at steady effort, which would make every long run look like a bad day. Fit how the estimate changes with run duration across your own runs and remove that slope.

### Step 3: Fitness Score over time
Single-run estimates are noisy (heat, fatigue, a hilly day), so smooth them over time:
- **v1:** an exponentially weighted average (about a 6-week half-life).
- **v1.1:** a Kalman filter. Fitness is treated as a slowly moving hidden value, and each run is a noisy measurement of it. Short runs, treadmill runs and runs without GPS count as noisier. Uncertainty grows during breaks, so the score can fall when you detrain.
- Show the line with a shaded confidence band, and mark races and long breaks on it.

### Step 4: Run Score
Each part is a z-score against **every run in your upload** (whole history, decided 2026-11-29):
- **z_fitness:** this run's estimate from step 2. This is the main driver.
- **z_speed:** grade-adjusted pace vs your personal distance curve (`T = a·D^b`, Riegel-style), fit on the *upper envelope* of your runs (quantile regression on log-time vs log-distance, or the fastest few runs per distance bin), not the average. This is what lifts races and PR runs, and it stands in for z_fitness when a run has no heart rate.
- **z_size:** distance, duration and climbing as percentiles of your runs.

`score = clamp(round(100 · Φ(w₁·z_fitness + w₂·z_speed + w₃·z_size)), 1, 100)`, where Φ is the normal CDF.

- Runs without heart rate use z_speed and z_size only, and their card says "scored without heart rate".
- Scores don't change when you move the timeline. They're always computed against the full upload. A later re-upload with more runs can shift them slightly, so the methods page says so.

### Validation (the resume part)
- **Against Garmin VO₂max:** Rachel has both a Garmin export (with VO₂max readings) and a Strava export of the same runs. Report how closely the Fitness Score tracks Garmin's VO₂max (correlation, typical offset, lag).
- **Predict tomorrow's heart rate:** using fitness as of the day before, predict each run's average HR at its actual pace. Report the error in bpm on held-out runs. That makes "fitness" a testable claim.
- **Race check:** races should score high (AUC of races vs other runs), and race times predicted from the Fitness Score should land close to actual results (MAE).
- **Bad-day check:** hand-label a handful of known bad days (sick, no sleep) and great days, and check they land at the bottom and top.
- **Ablations:** with and without GAP, the long-run correction, and Kalman vs the weighted average. Report what each one adds.
- Tune the weights w₁–w₃ on these checks, not by eye.

**Explanations on the card:**
- "Score 88. You averaged 151 bpm at 8:05/mi, about 9 bpm lower than usual at that pace. One of your 20 best runs ever."
- "Score 23. Your heart rate was 14 bpm higher than usual for this pace. Heat, short sleep or getting sick can do that."

**Scope:** runs only. Rides, swims and the rest get no score; cycling speed depends on drafting, wind and the bike. v1 ships steps 1–4 with the weighted average. v1.1 adds the Kalman filter, the long-run correction and the validation write-up. All of it runs in the browser in milliseconds.

### Prototype results (2026-11-30, first athlete: Rachel)
Code: `src/fit.js`, `src/strava.js`, `src/score.js`, with `tools/analyze.js` (pipeline), `tools/ablate.js` + `tools/ablate2.js` (checks), and `tools/report.js` (report page). Inputs are the Strava export only: 1,229 runs and 1,176 activity files. The Garmin export is used only to check the results.

**What the Strava export actually contains:** dates are UTC (each FIT file has the local offset); Strava's own grade-adjusted pace; weather (temperature, humidity) for a few activities. Race tags are almost never set (3 of 1,229 runs), and "Competition" and "Long Run" are empty, so races are found from titles ("Seattle Marathon: chip time 3:56:19"). There are no resting HR and no HR zone settings. Garmin's export stores VO₂max unrounded as `maxMet` (× 3.5), which is what made a fine-grained check possible.

**What was tried and kept or dropped, judged on checks the model never trains on:**

| Variant | Garmin VO₂max r | Held-out HR error | Race AUC | Kept? |
|---|---|---|---|---|
| Published equations only (ACSM + Swain %HRmax) | 0.89 | 6.3 bpm (beats a pace-only baseline at 6.9) | 0.68 | Yes, for heart-rate explanations |
| + within-run drift and intensity correction | 0.92 | 10.6 bpm | 0.86 | No: tuned toward races, hurt held-out HR |
| Heart-rate reserve, resting HR fit from runs | 0.90 | 6.2 bpm | 0.67 | No: resting HR ran to an unrealistic 80 bpm |
| **+ cross-run intensity calibration** (fitness held fixed, fit on earlier runs only) | **0.92** | 7.8 bpm | **0.79** | **Yes, for Fitness Score and Run Score** |

- Fitness Score vs Garmin VO₂max: r = 0.92 over 675 days, typically within ~0.8 points after a fixed offset (it reads about 5 points higher).
- Fitness Score vs Garmin's race predictors (converted with Daniels–Gilbert): r = 0.87 (5K), 0.86 (half), 0.83 (marathon).
- Median Run Score by year: 25 → 39 → 62 → 70 (2023–2026), the progress curve the score was meant to show.
- **Interval sessions** (3+ rests of 30 s or more, with the running between rests ≥15% faster than normal pace, or a title like "6x800") get no heart factor, because heart rate lags on short reps. Their speed uses whole-session time. Stoplights on an easy city run don't trigger this.
- Runs under 1 mile or 10 minutes aren't scored.
- One 1 km chunk isn't enough for a heart estimate. A run needs 2+ steady chunks, otherwise it falls back to the run's averages.

**Terrain (built).** Hills: every 50 m gets the Minetti grade cost (elevation smoothed, grades capped at ±30%, so 18% climbs count). Our grade-adjusted pace matched Strava's own on a 1,125 ft trail run. Rough ground: oxygen cost × (1 + 5% × share on dirt), from lab work on uneven terrain (Voloshina & Ferris 2015; verify). Strava's "Dirt Distance" gives the share. For Garmin, trail_running counts as all dirt. The same factor applies to the speed factor. In this athlete's data, trail runs looked ~6% "less fit" before the correction. Grass and cross-country count only when Strava marks them as dirt; very technical trails may deserve more. Open question: whether to let athletes tag a run as technical.

**Stops and elapsed time (built; no published method found).** Moving-time algorithms (Strava, Garmin) only decide moving vs not moving. Split Screen also asks *why* you stopped and *where*:
- **Stop credit (speed factor):** a stop is a partial rest. Fully rested, a run split at distance a is two shorter efforts, and the athlete's own distance curve says how much faster those can go. Credit = Σ (1 − e^(−s/60 s)) × [T(D) − T(a) − T(D − a)], capped at 15% of T(D). So a long stop at halfway counts most, and a 15 s light near the end barely counts. (60 s is a heart-rate recovery time constant; to validate.)
- **Why you stopped**, from heart rate and pace around each stop: *short stop* (lights, crossings), *break* (≥2 min without fatigue signs: bathroom, water, chatting; the card shows heart rate falling, e.g. 158 → 116), *fatigue* (≥88% of max HR right before, AND fading ≥5% over the last 2 minutes or coming back ≥8% slower on moving pace), and *rest between reps* in interval sessions.
- First athlete: 6,953 short stops, 429 breaks, 102 fatigue stops (64 runs), 173 rep rests. **Needs checking against the athlete's memory before trusting the fatigue label.**
- Next: weight stop credit by kind (a fatigue stop arguably earns less credit), and use stop clusters (many stops in one 500 m stretch = one event).

**Weather (built, for analysis).** Open-Meteo historical archive (ERA5): hourly temperature, humidity, dew point, feels-like and wind for each run's middle hour. Start points are snapped to a 0.25° grid (~25 km) before any request, with one request per grid cell. First athlete: 1,131 runs in 29 cells, saved to `data-private/weather/`.
- Heat isn't modeled yet: only 5 usable runs were above 25°C, and adding heat didn't improve held-out runs. Hot runs (feels-like ≥ 25°C) are flagged on the card and count half in the Fitness Score. Learn the heat effect once many athletes' runs are pooled.
- **In the product:** weather lookup is optional and disclosed ("sends rough areas and dates to Open-Meteo"), runs in the browser, and is cached by grid cell and day (e.g. a Cloudflare KV cache) so repeat areas are instant. Downloading the world's weather in advance isn't feasible (terabytes) and isn't needed.
- **Licensing to check before launch:** Open-Meteo's free API is for non-commercial use; a commercial product needs their paid plan.

**Garmin input (built).** `src/garmin.js` reads `summarizedActivities.json` (cm and ms units) and matches the FIT files inside `DI-Connect-Uploaded-Files/*.zip` by start time (`src/zip.js`, no dependencies). Run with `SOURCE=garmin node tools/analyze.js`. First athlete, Garmin only: 1,011 FIT files matched; Fitness Score vs Garmin VO₂max r = 0.91. Garmin titles are automatic, so races can't be found by name (only matters for validation). Upload instructions for Garmin users: Garmin account → Data Management → Export Your Data. Garmin emails a zip, which can take a few days; check the current wording before launch.

### Efficiency profile: every athlete is calibrated on their own runs (decided 2026-11-30)
People respond differently to heat, hills, rough ground, stops and intensity. So none of these effects is one global number. Each athlete gets an **efficiency profile** learned automatically from their own upload, with no manual feedback needed.

**What's in the profile** (each is a per-athlete number with an uncertainty):
- max HR; the intensity calibration (how their heart rate scales from easy to hard)
- **heat:** extra effort per °C above their usual temperature (weather lookup)
- **hills:** uphill and downhill cost multipliers on the grade curve. Some people brake on descents and some fly down them
- **terrain:** extra cost of running on dirt, trails or grass
- **stops:** how fast their heart rate recovers during a stop (the 60 s recovery constant), and whether they come back slower
- the personal distance curve (already per athlete)

**How it's learned without labels.** The signal is self-supervised. For every run, compare the run's fitness estimate with the athlete's fitness the day before (so fitness cancels out). Then ask how much of what's left heat, hills, terrain and stops explain, *for this person*. That's a regression on their own runs, the same way the intensity calibration is fit now.

**How it stays honest with little data: start from a prior, then adjust.** Each effect starts at a population value (published physiology at first; later the average across Split Screen users) and moves toward the athlete's own estimate only as far as their data supports. Formally it's a hierarchical (partial-pooling) model: the per-athlete value is a precision-weighted average of the population value and the athlete's own fit. Someone with 5 hot runs stays near the population heat effect; someone with 200 gets their own. This is also what fixes the problem the first athlete's data showed: too few hot runs to learn heat alone.

**How each profile is checked automatically:** per athlete, fit on their earlier runs and predict heart rate on their later runs. An effect only moves away from the population value if it improves that athlete's own held-out predictions. Rachel's hand labels are used to test the *method*. They never train other people's profiles.

**Shown to the athlete** as a card: "Your efficiency profile: you handle hills better than most runners (uphill cost 8% below typical); heat hits you harder than average; your heart rate recovers fast at stops." Each line shows how confident it is ("based on 31 hot runs" or "not enough hot runs yet").

**Builds on what exists:** `fitIntensity` (per athlete, with a default when history is short), `estimateHrMax`, `distanceCurve`. To move into the profile: `TERRAIN_COST` (now a global 5%), the downhill rule, `RECOVERY_TAU_S` (now a global 60 s), and heat (not modeled yet).

**Athlete feedback loop (2026-11-30).** The first athlete remembers individual runs, so her answers are saved as labels (`data-private/feedback.json`) and every model change gets checked against them. `tools/feedback.js` picks varied runs to ask about (top and bottom scores, good and off days, stop types, intervals, races). What the first round caught:
- **Bug, fixed:** cards showed grade-adjusted pace without saying so, and elevation noise inflated it (6:58 shown vs a real 7:56). Smoothing is now tuned against Strava's own adjusted pace: held-out error went from 2.9% to 1.5%. Cards now show actual pace and adjusted pace side by side.
- **Steep descents run carefully** (braking, jogging down) get too little credit from the Minetti curve. Strava's data-trained adjusted pace gives more. Next: a downhill model fit to real running, checked against Strava's adjusted pace on hilly runs (currently ~6–9% off).
- **Navigation** is a common stop reason that heart rate can't separate from lights. Idea: a turn-around or route change right after the stop.
- **Run-club regroup stops** are "breaks", but the athlete can be gassed at the same time. A stop can have more than one reason.
- **Races without race words in the title** (a cross-country race named after the park) aren't found. In-app: a "Mark as race" button, which also gives labels across users.
- **Product idea:** let every user give this feedback in the app ("Was this right?" on a score card). With consent, the answers (not the runs) become training labels across users.

**Second feedback round (21 labeled runs; `node tools/labelcheck.js` checks them all).** Changes it led to:
- **Walk-runs:** 25%+ of moving time slower than 15:00/mi. On hilly or trail runs, hill-adjusted pace is used instead, so hiking steep climbs doesn't count. Walk-runs get no Run Score and don't count toward fitness.
- **Less certain runs are pulled toward the middle and say so on the card:** treadmill (watch pace indoors is unreliable) by half, and they also count 1/5 as much toward fitness; hand-entered runs by half, except races (an official result is the most accurate data there is); runs without heart rate by 20%, unless the pace matches their strongest runs (so a PR keeps its 100).
- **Continuous speed work** (Igloi, fartlek: sprint, shuffle, sprint, with no stops) is found from 6+ bursts held 8 s or more, ≥20% faster than the athlete's normal pace, together 8%+ of moving time. A one-off GPS spike can't qualify, and neither can hike/jog alternation on a steep trail. The heart factor is left out (heart rate lags on short sprints), and the bursts are compared with the athlete's own bursts in other speed sessions.
- **Card notes without score changes:** "First run in N days" (a lower score after a break or injury is fair, just acknowledged) and "Your longest run so far."
- **Athlete corrections** (race / not a race, treadmill, this was a walk) override detection, like in-app buttons.
- Speed wording fixed: the comparison is the athlete's strongest runs at that distance (top 10%), not one best-ever run.
- Results: every label with an expectation now matches (PR track race 100; treadmill repeats 75; Igloi 51; walk-run not scored; sand run 84; comeback run 4). Race AUC 0.88; Garmin VO₂max r = 0.93.

**Product principles from the athlete (2026-11-30):**
- The score is a trend line, not a verdict. Say so on the page, like sleep scores do: "One number can't capture a run. Trust how it felt; use this to see trends."
- It's fine to score a run low when the athlete was out of shape, coming back, or having a rough day, even a race or workout. Explain why instead of inflating it.
- Perceived effort is what dedicated runners trust most. Strava's export has a "Perceived Exertion" column. For users who log it, it's the best check on the score (and a possible input).

**Third feedback round (31 labels).**
- **Bug, fixed: city runs got the hill adjustment backwards.** Every stoplight restarted the 1 km stretch, so a stop-heavy run kept only a few stretches, sometimes all downhill. The card used the middle stretch, so an 8.2 mi run with 788 ft of climbing read as downhill (10:05 adjusted vs 9:29 actual; Strava's adjusted pace was 9:05). Now short stops (under 1 minute) only pause a stretch, and the run's adjusted pace is the total over every stretch. Results: 492 runs comparable to Strava's adjusted pace (was 329), 2.0% typical error; 506 runs with full activity-file estimates (was 364); Garmin VO₂max r = 0.93; race AUC 0.89. That run's score went from 50 to 69 ("should be decently high").
- Cards now show the average heart rate the athlete sees in Strava/Garmin (166). It used to show the steady-stretch median (180). The model still uses the steady stretches.
- Matches now include: 5K time trial 87 ("83 is perfect"), 1200 repeats 77 ("75"), the sand run 94, and the long hilly run 69.
- Still off: one run the athlete says she was "dying" on scores 54. A hilly run that felt good scores 45: its card says "a good day" against recent runs, but early 2024 sits low on the all-time scale, which is consistent with the definition.

**Hills, round two (2026-11-30): the published curve over-credits descents.**
- **Athlete's observation:** Strava's adjusted pace moves a lot on hilly runs (her rule of thumb: ~1 min/mi per 100 ft/mi). On her runs Strava's effect is ~32 s/mi at 100–150 ft/mi and ~105 s/mi above 150. Ours gave about 40% of that. `tools/hilleffect.js` prints the table.
- **Not a smoothing problem:** our smoothed elevation shows slightly *more* climbing than Strava's.
- **Cause: descents.** The Minetti curve says running downhill is very cheap, so descents made our adjusted pace look slow and cancelled the climbing credit. Matching Strava's adjusted pace needed 20% of the published downhill credit, applied only past −2% grade (braking happens on real descents; GPS jitter on flat ground must not count as climbing). More uphill cost made the match worse. Result: within a few s/mi of Strava from flat to 150 ft/mi; the 11 steepest runs still get less (65 vs 105 s/mi).
- **COROS Effort Pace** (formula not public) also adjusts for grade only and *learns each runner's response to hills from their own history*, the same idea as our efficiency profile ([COROS](https://coros.com/stories/coros-metrics/effort-pace)).
- **Two ways to learn an athlete's hill multipliers, and they disagreed:** (A) matching Strava's adjusted pace, and (B) heart rate only (hilly runs shouldn't look "less fit"). B is confounded by heart-rate lag on short climbs (hilly runs look fitter), so it can't stand alone yet. Decision: Strava users are anchored to Strava's adjusted pace per run, scaling our per-km values so the run's total hill effect matches Strava's (clamped ±25%), and that's the best measurement for that run. Garmin-only users use the learned curve (up 1.0, down 0.2 past −2%) as the population prior until a heart-rate-based method passes validation.
- **Results:** Fitness Score vs Garmin VO₂max r = 0.94 (best so far); race AUC 0.88. A steep, braking-descent trail run went from 9 to 34. The hot-day and steep trail runs that are still low are low because of heart rate (hard, hot, "gassed"), which matches the definition.

**Survey of grade-adjustment methods (2026-11-30). Full list with credibility levels in `SOURCES.md`.**
- **Strava's 2017 model** (heart-rate based, about 6 million runs) gives much less downhill benefit than Minetti: lowest factor ~0.88 near −9%, back to 1.0 by −18% (Minetti: 0.5). This independently supports our finding that descents need far less credit.
- **Reverse-engineering Strava's curve from the export's "Grade Adjusted Distance"** (Schroeder 2023's method) was tried on 891 runs. With watch altitude, which is noisier than Strava's elevation source, the recovered curve wasn't credible (no downhill benefit at all, and worse than no adjustment on held-out flat runs), so it isn't used. `tools/fitgapcurve.js`.
- **Strava's published descent shape plugged in directly** fits the steepest runs better (90 vs 105 s/mi) but adds fake hill credit on flat and rolling runs (13 vs 1 s/mi), again because of watch altitude noise. Kept as an option (`downModel: "strava2017"`). The default stays the tuned curve, which matches Strava within a few s/mi from flat to 150 ft/mi.
- Other references: Kay 2012 (race-record pace vs grade), COROS Effort Pace (per-runner learning, formula not public), TrainingPeaks NGP (not public), GoldenCheetah (open source, to compare later).

**Sources page (decided 2026-11-30):** the site shows `SOURCES.md` as a "Sources and methods" page, linked from every score card's "How is this calculated?" and from the footer. Every source is labeled by credibility (peer-reviewed, standard reference, documented by the company, independent analysis, closed). Items marked *(verify)* get checked against the full text before launch.

**Still wrong on the first athlete (next):**
- **Steep trail runs score at the very bottom** (1–11), even though the athlete was working hard on brutal climbs and careful descents. The fix is the per-athlete hill profile (downhill braking, steep-climb cost), validated against Strava's adjusted pace on hilly runs (currently ~6–9% off).
- A cross-country race where the athlete gave up still scores 98. The score reads it as an efficient run (moderate heart rate at a decent pace on XC terrain). Effort intent can't be seen in the data; perceived exertion would catch it.

**Known issues / next:**
- **GPS glitches can inflate pace** (one 3 mi park run reads 6:58/mi at 168 bpm, faster than the race PR from the same month). Add a stride-length check: speed ÷ cadence above the athlete's 99th percentile means suspect distance, so drop the heart factor.
- Weights (50/25/25) are not tuned; there are only ~20 labeled races. Revisit with more athletes.
- Everything so far is one athlete. The intensity calibration default (−1.08) needs checking on other people's exports before launch.
- Port the pipeline into a Web Worker for the browser (all of `src/` is already browser-safe: it uses Uint8Array and no Node APIs).

**Explainability (built).** Every score shows its three factors like a sleep score: a rating out of 100, its share of the score, and one plain sentence each. "Heart vs pace" says where this run sits in your whole history *and* whether it was a good or off day against your recent runs ("172 bpm at 10:49/mi… an off day: 28 bpm higher than your recent runs predict for this pace. Heat, short sleep, under-fueling or getting sick can do that."). The worst-scoring run in the test set was titled "Hot day -> retreat to the trails".

**Less circular validation to add (from outside review, 2026-12-01).** The 0.94 correlation with Garmin VO₂max shows the Fitness Score tracks what Garmin's estimate tracks, but Garmin's estimate also comes from heart rate and pace, so it isn't fully independent evidence of performance quality. Garmin's race predictors are derived from its VO₂max, so they share the same weakness. Stronger checks to add:
1. **Predict real races:** use only fitness as of the day before each race to predict the actual finish time (chip times are in the titles for ~18 races), and report the error against a baseline (e.g. the previous race's time scaled by distance).
2. **Repeated standardized efforts:** the same route at similar effort over time (route matching exists in `prototype/`): does the score's trend match the pace and heart-rate trend on that route?
3. **Future performance:** does today's Fitness Score predict pace at a given heart rate 2–6 weeks later better than the current pace-only baseline?
4. **Other runners:** the generalization milestone. Different fitness levels, training histories and watches (wrist vs strap heart rate, GPS quality).
5. **Large browser exports:** test memory and speed on multi-GB archives.

**Open design question (weights):** with size at 25%, a long, middling run can outscore a short, very efficient one. Is that the intended meaning of "how well your body performed"? Decide before tuning the weights.

**Prior art, and what's new here.** Per-run "heart rate vs pace" scores already exist on watches: [Polar Running Index](https://support.polar.com/en/running-index) (a VO₂max-like number per run), [COROS Efficiency Score](https://coros.com/stories/coros-coaches/c/how-to-use-efficiency-score) (HR vs what's expected at that pace, based on the last 42 days), and Garmin's Performance Condition (during a run). The methods page should cite them. What Split Screen adds:
- **One 1–100 score per run** that combines condition (HR vs pace), speed for the distance and size, on one scale across your whole history, like a sleep score but for runs.
- **It works from any watch's data** via the Strava export, with no device lock-in.
- **It's open and explainable**: every score says why, and the methods page shows the math.
- **It's validated in public**: against Garmin VO₂max, races and held-out heart rate.

**Getting it accurate (extra checks):**
- **Repeatability:** runs on the same route at similar pace, a few days apart, should get similar fitness estimates. Report the spread. A big spread means the model is mostly measuring noise.
- **Heat:** hot days raise heart rate and will look like bad days. FIT files sometimes include temperature, but wrist temperature is unreliable. v1 says "heat can lower this score" on the card. v2 could add weather by date and rough location, run in the browser.
- **Max HR sensitivity:** check how much scores move if max HR is off by ±5 bpm, and show a "set your max HR" prompt when the estimate is shaky.
- **Optical HR glitches:** wrist HR sometimes locks onto cadence, giving a sudden 170+ at easy pace. Detect HR that tracks cadence or jumps implausibly, and drop those chunks.

**References to verify before the methods page:** Minetti et al. 2002 (slope cost), ACSM metabolic equations, Swain et al. 1994 (%HRmax vs %VO₂max), Riegel 1981 (distance–time power law), Daniels & Gilbert 1979 (oxygen cost and time to exhaustion), Banister TRIMP (training load), Friel (LTHR from a 30-minute effort).

## 10b. Comparing with other runners, and live connections (researched 2026-12-01)

**Decisions (2026-12-01): Split Screen uses uploaded exports only; live connections are tabled. Percentiles against other runners need another source; research continues** (options below: opt-in Split Screen summaries, published population figures).

**Percentiles ("more miles than X% of runners"):**
- **Not possible through Strava's API.** Since November 2024, apps using the API may only show a user their own data, never other users' data, even public data, and may not use API data in AI models. A June 2026 report says the terms were tightened again (analytics dashboards, leaderboards). Check the current Strava API Agreement before any API use. Sources: [DC Rainmaker](https://dcrainmaker.com/2024/11/stravas-changes-to-kill-off-apps.html), [TechRepublic, June 2026](https://www.techrepublic.com/article/news-strava-api-scraping-crackdown/).
- **Possible as "compared with other Split Screen runners":** with opt-in consent, the browser sends only anonymous yearly summary numbers (total miles, days run, hours, treadmill share, longest streak; no routes, no locations, no names attached). Percentiles come from that pool.
  - Cold start: until there are enough runners (a few hundred), show the comparison as "coming soon" or use published population figures with a clear label.
  - This changes the privacy copy: "Your runs stay on your device. If you opt in, only these yearly totals are shared, anonymously."
- **Possible:** published population numbers (e.g. Strava's own annual Year in Sport report) as rough reference points, clearly labeled.

**The upload design avoids the API restrictions.** People download their own data and analyze it themselves, so no API terms apply. That's a strength worth keeping even if live connections are added.

**Live connections, if wanted later:**
- **Garmin:** the Connect Developer Program is for businesses; new applications are reported paused ([Terra](https://tryterra.co/blog/garmin-connect-developer-program-pause)). Garmin's newer Personal API gives athletes their own data ([the5krunner, Oct 2026](https://the5krunner.com/2026/10/22/garmin-personal-api/)), possibly a route to live sync without a business agreement. Check the terms.
- **COROS:** no public developer program found; would need partner contact.
- **Strava API:** live sync is possible for a user's own data, but the AI-model restriction may affect the Run Score. Get written approval first.
- **Live sync needs either a server or browser-held access tokens.** Either way, the privacy promise has to be rewritten for it.

## 10c. Training plans and coaching (idea, 2026-12-01; not decided or built)

Other apps let you load a training plan. Split Screen should let you **draft your own**, the way Rachel built her Seattle and Super Hayek marathon blocks by hand: a color-coded 8- or 12-week calendar with each workout written in.

**Plan builder:**
- A block calendar: one row per week, one cell per day. You type the workout into each cell (for example "6 mi E + 4 strides" or "2 × 3 mi T").
- Color by workout type. The default key follows Daniels' paces: Easy, Marathon, Threshold, Interval, Repetition, plus Long, Rest, Race and Cross-train. Colors come from the locked chart palette.
- Templates to start from (blank, 8-week, 12-week, 16-week), with weeks counted back from race day.
- **Planned vs. done (the part no other app shows well):** after a new export is uploaded, each day shows what was actually run next to what was planned. Then it shows how closely the block was followed, which workouts got skipped or moved, and how the Fitness Score and Run Scores moved through the block. This fits the guiding principle in §1.
- Training paces can come from the Performance Lab (§6.10), so the plan says "T = 7:05/mi" from the athlete's own fitness.
- Export or print the plan (PDF, image, calendar file).

**Coaching, three ways to use the plan:**
1. **Self-coached:** you write the plan yourself (above).
2. **Find a coach:** a directory of real, credentialed coaches you can hire and pay. Each profile shows certifications (for example USATF, RRCA or UESCA), specialty, price and availability. The coach sees the athlete's plan and results and edits the plan.
3. **AI coach** following the Jack Daniels method (working name "Jack Daniels"; see the naming caution below). It writes and adjusts a plan from the athlete's Fitness Score, recent volume, race date and goal, using Daniels' training paces and phase structure. No charge for the coach itself (app pricing TBD).

**Things to settle before building:**
- **Naming the AI coach "Jack Daniels."** He's a real coach, and his name and VDOT are tied to his own company's app (VDOT O2), which already sells Daniels-based plans and certifies coaches. An AI using his name could look like he endorses it. "Jack Daniel's" is also a heavily defended whiskey trademark. Safer: give the AI coach its own name and say it follows "the Daniels method, from *Daniels' Running Formula*." Paces are computed from the published equations; the book's tables and text aren't reproduced. Possibly reach out to VDOT O2 about a partnership instead.
- **Privacy:** a human coach seeing your runs means data leaves the browser. That needs accounts, a server, and consent. The privacy promise (§9) would become "your runs stay on your device unless you share them with a coach."
- **Coach marketplace:** checking credentials, payments to coaches (for example Stripe Connect), a platform fee or not, disputes, and liability for injury advice.
- **AI coach:** language-model costs per athlete, guardrails (injury, illness, pregnancy, eating-disorder signs → see a professional), and being clear that it isn't a human coach.

## 11. Look and feel

**Palette (light mode only):**

| Role | Color | Hex (starting point) |
|---|---|---|
| Track red (accent, CTAs) | rubber-track red, deeper and redder than Strava orange | `#C8372D` |
| Dark green (headings, primary data) | infield green | `#1F5B3A` |
| Light green (fills, highlights, text on dark green) | | `#CFE8C4` |
| Background | warm off-white | `#FAF7F0` |
| Ink (text) | | `#1C221E` |
| Lane-line white (dividers on color) | | `#FFFFFF` |

Check contrast for small text (red on off-white, light green on dark green) before shipping.

**Chart colors (locked 2026-11-29).** Use them in this fixed order and never cycle them. A filter must not repaint a series.

| Slot | Hex | Note |
|---|---|---|
| 1 | `#C8372D` | track red (usually Run) |
| 2 | `#E0A100` | gold |
| 3 | `#2E7D4F` | forest, a brighter version of the brand dark green so it reads as a bar |
| 4 | `#94C456` | fresh green, a stronger version of the brand light green so it shows on off-white |
| 5 | `#D9772B` | soft orange |
| Other | `#BCC5B8` | fog green, the neutral for "Other" |

- Slots 1–5 pass the colorblind checks for neighboring colors (dataviz `validate_palette.js`, light mode, surface `#FAF7F0`). Gold always sits between red and the greens, so they never touch.
- Gold, both greens and fog are low-contrast on off-white, so charts always carry a legend and labels or a table view.
- No blues, purples or cold grays in charts.

**Logo.** Layout "corner": slanted, condensed red **SPLIT** in Anton with speed lines sits on the top-left corner of a wide dark green box (`#1F5B3A`). The box holds upright **SCREEN** in light green (`#CFE8C4`), all caps, in **Silkscreen** (pixel font). Set it larger than the first mock so SCREEN fills most of the box, with roughly even padding on all sides and the right side kept clear of SPLIT. Where SPLIT overlaps the box, it gets a thin off-white outline.

**Logo opening animation** (about 1.5 s, shown on the landing page and when results load):
1. The speed lines streak in and SPLIT slides in from the left.
2. The box starts compressed, hidden under SPLIT, then springs open to the right with a slight overshoot.
3. SCREEN types in one letter at a time, then a block cursor blinks a few times and disappears.
With `prefers-reduced-motion`, show the finished logo with no motion.

**Motif:** running-track lanes. Lane lines as section dividers, cards that slide in like runners down a lane, lap counters, a finish line on the last card.

**Animations (Spotify Wrapped is the bar):**
- Numbers count up when a card enters.
- Donuts sweep in. Bars grow from the baseline.
- The map line draws itself.
- Tap or swipe between story cards. Keyboard arrows on desktop.
- Respect `prefers-reduced-motion`: show the final state with no motion.

**Mobile first.** Most people will share from their phone, but they'll upload from a laptop because the Strava export is a desktop flow. Both need to work well.

## 12. Tech

- **Frontend:** start from the current `site/` (vanilla JS, SVG charts, Leaflet). It already computes everything in the browser from normalized activity records. Add a build step (Vite) once it has a worker and modules.
- **Parsing:** `fflate` (streaming unzip + gunzip), a FIT parser (e.g. `fit-file-parser`), `DOMParser` for GPX/TCX, `papaparse` for the CSV.
- **One normalized record format** shared by the Strava and Garmin importers: `{ id, ts, type, distance_m, moving_s, elapsed_s, gain_m, avg_hr, max_hr, is_race, track? }`.
- **Hosting:** Cloudflare Pages + Worker + D1 (§8).
- **Testing:** use a real export (yours) plus a synthetic one with edge cases: no GPS, no HR, a single activity, 10 years of data, non-running sports only.

## 13. Milestones

0. **M0 — Now:** request your own Strava archive (it takes hours), then check the real `activities.csv` columns, units, date zone and whether workout type (race / workout) is in it. Until it arrives, build on the Garmin data already in `prototype/site/data.js`.
1. **M1 — Importer:** zip → normalized records from `activities.csv`. Port the existing cards, add the timeline scrubber. Local only.
2. **M2 — Files + map:** parse per-activity files in a worker, add the map line, routes with the new first-N/last-N comparison and the most-run route card.
2½. **M2.5 — Deep Dive:** the metrics in §6.9 that only need `activities.csv` first (frequency, run length, volume), then the stream-based ones (best efforts, HR zones, drift, hard-effort detection).
3. **M3 — Product shell:** landing, instructions with screenshots, name capture + admin dashboard, privacy copy, staged reveal + animations, share images. **Launch.**
4. **M4 — Run Score v1**, then v1.1 with validation and a methods page.
4½. **M4.5 — Performance Lab** (§6.10): threshold, training paces, training load, decoupling, race predictor. It depends on the Fitness Score and the distance curve from M4.
5. **M5 — Garmin importer**, friend comparisons (for example, compare two people's shared cards).

**Next session (planned 2026-12-01):** (1) a Run Score model prototype, (2) one prototype site with every visual in this spec, built from the first athlete's data in the locked palette and fonts, (3) her review: which charts work, new chart ideas, and grouping charts into sections so the page isn't chart after chart. The Python port decision is still open (recommended: Python for the model, research and tests, plus a small JavaScript version for the browser, kept in sync by a parity test). The full build history is in `process.md`.

**Extras built along the way:** `tools/vo2page.js` draws Garmin's unrounded VO₂max (maxMet × 3.5) as an interactive chart that shows each reading on hover, next to the whole number Garmin displayed. That could become a Split Screen card for Garmin users: "Your VO₂max, with the decimals Garmin hides."

## 14. Open questions

- Name: **Split Screen** (picked 2026-11-29). The year-end recap is **Victory Lap** (decided). Training analysis is "Deep Dive" for now (Film Room?). Still need a domain (e.g. splitscreen.run) and a trademark check.
- ~~Name required?~~ **Required (decided 2026-11-29).** First and last name, trimmed, 1–50 characters each. Don't block obviously fake names; just count them.
- Units: miles/km toggle, defaulting from the browser locale?
- Price for the paid tier, and how to take payment while keeping all data in the browser.
- Where percentile comparisons come from (Strava's API is ruled out; see §10b).
- Opt-in anonymous summary sharing for percentiles: yes or no?
- Friend comparison without storing data: compare two exported share images, or a small opt-in summary someone pastes in?
- Training plans and coaching (§10c): free or paid? The AI coach's name. Build the coach directory, or partner with an existing one?
