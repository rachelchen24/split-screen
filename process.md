# Split Screen: how it was built

A record of how Split Screen and its Run Score were designed, built and checked, in the order it happened (November 29–30, 2026). It's meant to be referred back to, and to show that the Run Score is credible and new: what was tried, what was kept, what was dropped, and the evidence for each decision.

Author: Rachel Chen. Built with Claude (Anthropic) as a coding and research assistant.

Companion documents: `SPEC.md` (the product spec, kept up to date), `SOURCES.md` (every source with its credibility level).

---

## 1. The idea

- **The problem:** Strava put its year-in-review behind a paywall. Runners still want it.
- **The key fact:** Strava (and Garmin) let anyone download their whole account as a zip. A website can read that zip *inside the browser*, so no one's activity data ever goes to a server. No Strava API, no logins, no data collection.
- **The twist:** instead of a fixed calendar year, you can drag a timeline to look at any stretch of time, like one marathon training block. That turns a recap into a training-analysis tool.
- **Two audiences:**
  - **Victory Lap**, the calendar-year recap, is for everyone, including hobby joggers.
  - **Split Screen** as a whole (Deep Dive, the Performance Lab, the Run Score) is for coaches and athletes training for performance.

## 2. Name and brand

- **Names considered:** Lapped, Victory Lap, Track Record, Rabbit Hole, Infield Notes, Tartan Almanac, Lane Nine, Mile Markers, Pace Notes. Web searches showed the words "Split", "Tempo" and "Pace" are crowded with existing running apps.
- **Chosen:** **Split Screen.** No running or fitness app with that exact name turned up, and it describes comparing two periods side by side. **Victory Lap** became the year-end recap inside it.
- **Logo:** a slanted, condensed red **SPLIT** in Anton with speed lines, overlapping the corner of a dark green box that holds **SCREEN** in Silkscreen (a pixel font), all caps, in light green. It opens with an animation: SPLIT slides in, the box springs open from under it, and SCREEN types itself in.
- **Colors** (light mode only):
  - Brand: track red `#C8372D`, dark green `#1F5B3A`, light green `#CFE8C4`, off-white `#FAF7F0`.
  - Chart colors, in fixed order: red `#C8372D`, gold `#E0A100`, forest `#2E7D4F`, fresh green `#94C456`, orange `#D9772B`, and fog green `#BCC5B8` for "Other".
  - The order passes colorblind checks: red and green never sit next to each other.

## 3. Project setup

- The original Garmin commemoration (`garmin-commemoration/`) went back to being the personal "Garmin Years" page and letter.
- The data-heavy "All-time unwrapped" page moved into `split-screen/prototype/` as a starting point.
- The athlete requested her Strava export (it arrived within the hour). Both exports live in the project folder, git-ignored, as does everything personal (`data-private/`).

## 4. What the data actually contains

From the real Strava export (2,098 activities, 1,229 runs, March 2023 – November 2026, 2,046 activity files):

- **Dates in `activities.csv` are UTC.** Each FIT file carries the local time-zone offset.
- **Some column names repeat:** the first copy is in display units, the second is raw. Columns are read by position.
- **Useful columns:** Strava's own grade-adjusted pace and grade-adjusted distance, dirt distance (trail share), weather for a few runs, cadence, heart rate.
- **Races are almost never tagged** (3 of 1,229 runs), and "Competition" and "Long Run" are empty. Races are found from titles instead.
- **There's no resting heart rate and no heart-rate zone settings.**
- **The Garmin export stores VO₂max unrounded**, as `maxMet` (× 3.5 = VO₂max). The app shows whole numbers, but the file has decimals. That made a fine-grained check of our Fitness Score possible.

Code written, with no outside libraries, so it runs both in the browser and in Node:
- `src/fit.js`: a FIT file decoder
- `src/csv.js`: a CSV parser
- `src/strava.js` and `src/garmin.js`: importers into one shared activity format
- `src/zip.js`: a zip reader
- `src/score.js`: the model

## 5. The Run Score: definition

> **The Run Score is how much running your body delivered on a given day, measured against every run you've ever done.** It ranges from 1 to 100.

- **Perceived effort (RPE) is the input:** how hard a run felt. Runners already track it, and it needs no calculation.
- **The Run Score is the output:** what that effort produced, on your all-time scale.
- **Nothing measured that before**, and that gap is what makes the score new.
- **Because the scale is your whole history, earlier runs score lower at the same perceived effort.** Rising scores mean the same effort now gets you more. The page has to say this clearly, because people will see a low score on an old run they felt great on.
- **It's a trend line, not a verdict**, like a sleep score. It's fine for an off day, a comeback run or an out-of-shape race to score low, as long as the card explains why.
- **Scores don't compare across people.** Each athlete is calibrated on their own runs.

### How a score is built

Every score breaks into three factors, shown like a sleep score's breakdown. Each factor gets a rating, a share of the score, and one plain sentence:

1. **Heart vs pace (50%).** From each steady 1 km stretch:
   - oxygen cost of the hill-adjusted pace (ACSM running equation) ÷ the fraction of max effort implied by heart rate (Swain 1994)
   - gives a VO₂max-like fitness estimate for the run, compared against all your runs
   - the card also says whether it was a good or off day against your *recent* runs ("9 bpm lower than your recent runs predict for this pace")
2. **Speed for the distance (25%).** Hill- and terrain-adjusted pace vs your strongest runs at that distance (top 10%, from a personal pace-vs-distance curve), with credit for stops (§9).
3. **Size (25%).** Distance and duration vs all your runs.

Score = 100 × Φ(weighted sum of the three standardized factors). Φ is the normal curve, so a score reads as "better than X% of your runs". Notes on the card explain anything the score can't fully judge: heat, trails, climbing, stops, treadmill, coming back from a break, your longest run so far.

### The Fitness Score

The Fitness Score is the per-run fitness estimates smoothed over time (a weighted average, about a 4-week half-life). It's a continuous, VO₂max-like line with decimals (52.3, 52.4…), updated after every run. Garmin only shows whole numbers and Strava shows none.

## 6. Validation: how we know it works

Every change was judged on checks the model never trains on, using **earlier runs to fit and later runs to test**:

1. **Garmin's unrounded VO₂max** (675 days): does the Fitness Score move with it?
2. **Garmin's race predictors** (5K, half, marathon): converted with the Daniels–Gilbert equations. Do the trends agree?
3. **Races vs training runs:** races (found from titles, never used in fitting) should score higher. Measured as AUC, the chance a random race outscores a random training run.
4. **Predicting heart rate on unseen runs** from your fitness the day before, compared with a plain baseline that knows nothing about physiology (heart rate vs pace over the previous 42 days).
5. **Strava's own grade-adjusted pace:** does our hill adjustment agree with it?
6. **The athlete's memory:** 31 specific runs she remembers, saved as labels (`data-private/feedback.json`, checked with `node tools/labelcheck.js`).

**Current results** (single athlete, 1,229 runs):

| Check | Result |
|---|---|
| Fitness Score vs Garmin VO₂max | **r = 0.94** over 675 days (reads ~5 points higher; typical gap after that offset ≈ 0.7 points) |
| vs Garmin's race predictors | r = **0.91** (5K), **0.87** (half), **0.84** (marathon) |
| Races vs training runs | **AUC 0.88**, 18 races; median score 94.5 vs 49 |
| Heart rate on unseen runs | 6.5 bpm median error (published equations), vs 6.9 for the pace-only baseline |
| Hill adjustment vs Strava's | within a few s/mi from flat to 150 ft/mi of climbing (independent of anchoring; see §10) |
| Median Run Score by year | 31 (2023) → 37 (2024) → 65 (2025) → 62 (2026), the progress the score is meant to show |
| Athlete's labels | every label with an expectation matches (e.g. a PR track race 100, a 5K time trial ~87 vs "83 is perfect", a workout ~74 vs "75") |

## 7. What was tried, and what was kept or dropped

The rule throughout: **a change stays only if it improves checks it wasn't tuned on.** Several changes made the numbers look better and were dropped anyway.

| Variant | Garmin r | Held-out HR error | Race AUC | Decision |
|---|---|---|---|---|
| Published equations only (ACSM + Swain) | 0.89 | 6.3 bpm (beats baseline 6.9) | 0.66 | Kept as the core, and for heart-rate explanations |
| + within-run drift and intensity correction | 0.92 | 10.6 bpm | 0.86 | **Dropped:** tuned toward races, hurt held-out heart rate |
| Same, fit on steady runs only | 0.77 | 37 bpm | 0.87 | **Dropped:** unstable (drift and intensity overlap) |
| Heart-rate reserve with resting HR fit from data | 0.90 | 6.2 bpm | 0.67 | **Dropped:** resting HR drifted to an unrealistic 80 bpm |
| **+ cross-run intensity calibration** (each run vs fitness the day before, fit on earlier runs only) | **0.92–0.94** | 6.7–8.5 bpm | **0.80–0.88** | **Kept for the Fitness and Run Scores**, because it improved the independent targets (Garmin VO₂max, race predictors, races). Heart-rate explanations keep using the uncorrected model, which predicts heart rate best. |

The trade-off, stated plainly: the heart-rate formula undervalues hard efforts. Two independent measurements (within runs, and across runs with fitness held fixed) agree on that. Correcting it estimates fitness better but predicts kilometer-by-kilometer heart rate slightly worse, so each job uses the model that does it best.

## 8. Feedback rounds with the athlete's memory

The athlete remembers individual runs. Batches of runs (top and bottom scores, good and off days, stop types, intervals, races) were sent to her, and her answers drove most of the fixes below. Each answer became a label so later changes could be re-checked.

**Round 1:**
- **Bug:** a card showed 6:58/mi on a cross-country race she ran at 7:56/mi. The card was showing *grade-adjusted* pace without saying so, and GPS elevation noise inflated it: fake small climbs cost more than fake descents give back. Fixed by tuning elevation smoothing against Strava's adjusted pace (held-out error 2.9% → 1.5%). Cards now show actual pace and adjusted pace side by side.
- **Navigation** is a common reason for stopping. Heart rate can't tell it apart from stoplights, so the label now reads "lights, crossings, checking the way".
- **A stop can have two reasons**, e.g. a run-club regroup while also gassed.
- **Races without race words in the title aren't found.** A "Mark as race" button is planned.

**Round 2:**
- **Walk-runs:** 25%+ of moving time slower than 15:00/mi (hill-adjusted on hilly or trail runs, so hiking steep climbs doesn't count). Not scored as runs.
- **Treadmill runs:** watch pace indoors is unreliable. They're pulled halfway toward 50, labeled "less certain", and count 1/5 as much toward fitness.
- **Hand-entered runs:** same treatment, except races, because an official result is the most accurate data there is.
- **Runs without heart rate:** pulled 20% toward 50, unless the pace matches your strongest runs, so a PR still gets 100.
- **Continuous speed work** (Igloi, fartlek) is found from repeated fast bursts. A burst must last 8 s or more, be 20%+ faster than normal pace, repeat on a rhythm (70% of the gaps within 25% of the typical gap, which allows longer set breaks), and add up to 8%+ of moving time. GPS spikes, random sprints thrown into a run, and hike/jog alternation on steep trails don't qualify. The heart factor is left out (heart rate lags on short sprints), and bursts are compared with your own bursts in other sessions.
- **Comeback and milestone notes** ("First run in N days", "Your longest run so far") explain a score without changing it.
- **Bug:** a pattern for interval titles like "6x800" had lost its backslashes in an edit and matched nothing. Fixed.

**Round 3:**
- **Bug:** on stop-heavy city runs, every stoplight restarted the 1 km stretches. An 8.2-mile run with 788 ft of climbing kept only 3 stretches, 2 of them downhill, so it read as downhill (10:05 adjusted vs 9:29 actual; Strava's adjusted pace was 9:05).
  - Fix: short stops now only pause a stretch, and a run's adjusted pace is the total over every stretch.
  - Effect: runs comparable to Strava's adjusted pace went from 329 to 492; full heart-rate estimates went from 364 to 506; that run's score went from 50 to 69.
- **Cards show the average heart rate you see in Strava**, not the steady-stretch median.

## 9. Stops and elapsed time (new)

Moving-time algorithms (Strava, Garmin) only decide *whether* you're moving. No published method was found that asks *why* you stopped or *where*. Split Screen does both.

- **Stop credit (in the speed factor).** A stop is a partial rest. Fully rested, a run split at distance a is two shorter efforts, and your own pace-vs-distance curve says how much faster those can go:
  - credit = Σ (1 − e^(−s/60 s)) × [T(D) − T(a) − T(D − a)], capped at 15% of T(D)
  - T(d) is your expected time for distance d, s is how long you stopped, D is the run's distance
  - so a long stop at halfway earns the most credit, and a 15-second light near the end earns almost none
- **Why you stopped**, from heart rate and pace around each stop:
  - **Short stop:** lights, crossings, navigation.
  - **Break:** 2 minutes or more, without fatigue signs (bathroom, water, chatting). The card shows heart rate falling, e.g. 158 → 116.
  - **Fatigue stop:** 88%+ of max heart rate right before stopping, and either fading 5%+ over the last 2 minutes or coming back 8%+ slower on moving pace.
  - **Rest between reps:** in interval sessions.
- **First athlete:** 6,834 short stops, 417 breaks, 96 fatigue stops (62 runs), 205 rests between reps. The first version flagged 1,242 "fatigue" stops, including some at 132 bpm. Requiring a hard heart and measuring speed only while moving fixed that.

## 10. Hills and terrain

- **Hills are scored per 200 m stretch** using the Minetti (2002) slope-cost curve, on elevation smoothed over 50 m. Both settings were tuned against Strava's adjusted pace.
- **The athlete noticed hills weren't counting enough.** On her runs, Strava's adjusted pace was 32 s/mi faster than actual at 100–150 ft of climbing per mile, and ours gave only ~40% of that.
- **It wasn't the elevation data.** Our smoothed elevation shows slightly *more* climbing than Strava's.
- **The cause was descents.** Minetti says running downhill is very cheap, so descents cancelled the climbing credit. Matching Strava needed **20% of Minetti's downhill credit, applied only past −2% grade** (braking happens on real descents; GPS jitter on flat ground mustn't count). Adding more uphill cost made the match worse.
- **Independent confirmation:** Strava's own 2017 model (built from heart rate on ~6 million runs) also gives much less downhill benefit than Minetti. Its biggest downhill speed-up is a factor of ~0.88 near −9%, back to 1.0 by −18%; Minetti's goes down to 0.5.
- **The result vs Strava, by climbing per mile:**

| Climbing per mile | Strava | Split Screen |
|---|---|---|
| 0–25 ft | 1 s/mi | 4 s/mi |
| 50–75 ft | 12 s/mi | 16 s/mi |
| 75–100 ft | 24 s/mi | 24 s/mi |
| 100–150 ft | 32 s/mi | 28 s/mi |
| 150+ ft | 105 s/mi | 65 s/mi |

- **Anchoring:** when a run has Strava's adjusted pace, our per-kilometer values are scaled so the run's total hill effect matches Strava's (clamped ±25%). Garmin-only users get the learned curve. (Agreement with Strava *after* anchoring is high by construction; the table above is the independent comparison.)
- **Tried and not used:**
  - Recovering Strava's curve from its exported "Grade Adjusted Distance" (Schroeder 2023's method): with watch altitude it wasn't credible.
  - Plugging in Strava's published downhill shape: better on very steep runs, but it adds fake climbing credit on flat ones.
  - Learning hill response from heart rate alone: heart rate lags on short climbs, which confuses the signal.
- **Trail terrain:** oxygen cost × (1 + 5% × share of the run on dirt), from lab work on uneven ground (Voloshina & Ferris 2015). Strava's "Dirt Distance" gives the share. Before this, the athlete's trail runs looked ~6% "less fit" than road runs, matching the lab number.
- **Heat:** hourly weather for 1,131 runs (29 rough areas, ~25 km grid) from the Open-Meteo archive. The athlete's data had too few hot runs (5 above 25°C) to measure her heat effect, so heat isn't modeled. Hot runs are flagged on the card and count half in the Fitness Score.

## 11. Everyone is different: the efficiency profile

People respond differently to heat, hills, rough ground, stops and intensity, so none of these is meant to be one global number. Each athlete gets an **efficiency profile** learned from their own upload, with no manual feedback:

- **How it's learned:** compare each run's fitness estimate with the athlete's fitness the day before, so fitness cancels out. Whatever is left is explained by that person's conditions.
- **How it stays honest with little data:** each value starts at a population value (published physiology now; later the average across users) and moves toward the athlete's own estimate only as far as their data supports. Formally, partial pooling, a hierarchical model.
- **How it's checked:** a value moves away from the population value only if it improves that athlete's own predictions on later runs.
- **The first athlete's labels test the method; they never train other people's profiles.**
- **Already per athlete:** max heart rate, the intensity calibration, the pace-vs-distance curve, and hill anchoring (for Strava users).
- **To become per athlete:** hill multipliers for Garmin-only users, trail cost, stop recovery, heat.

## 12. Garmin users

Some of the athlete's friends use Garmin but not Strava, so Split Screen reads Garmin's export too. `src/garmin.js` reads the activity summaries (centimeters and milliseconds) and matches the FIT files inside Garmin's zip parts by start time.

From the athlete's Garmin data alone, 1,011 activity files matched, and the Fitness Score tracked Garmin's VO₂max at r = 0.91. Garmin titles are automatic ("Marysville Running"), so races can't be found by name. That only affects validation, not scoring.

## 13. What's new here

Honest about prior art:
- **[Polar's Running Index](https://support.polar.com/en/running-index)** and **[COROS's Efficiency Score](https://coros.com/stories/coros-coaches/c/how-to-use-efficiency-score)** already score a run on heart rate vs pace.
- **Garmin's Performance Condition** compares effort with VO₂max live, during a run.
- **Strava, COROS and TrainingPeaks** have grade-adjusted pace.

What Split Screen adds:
1. **One 1–100 score per run** combining heart vs pace, speed for the distance and size, on the athlete's whole-history scale: what the effort *delivered*, as a counterpart to perceived effort. Every factor is explained on the card.
2. **Stop analysis:** *why* each stop happened (short stop, break, fatigue, rest between reps) from heart rate and pace around it, plus position-aware stop credit. No published method was found.
3. **A per-athlete efficiency profile** learned with partial pooling, so the same model is fair to different bodies.
4. **Open validation against independent targets:** Garmin's unrounded VO₂max, Garmin's race predictors, Strava's adjusted pace, races, held-out heart rate, and the athlete's labeled runs. Changes that only looked better were dropped.
5. **A finding about hills:** on real-world runs, the standard lab curve (Minetti 2002) gives far too much downhill credit. That agrees with Strava's own heart-rate model.
6. **Works from either Strava or Garmin**, entirely in the browser.

## 14. Limitations and next steps

- **One athlete so far.** Everything needs checking on other people's exports, especially the intensity calibration and hill defaults.
- **The score weights (50/25/25) aren't tuned**; there are only ~20 labeled races.
- **The steepest runs** (>150 ft/mi) still get less hill credit than Strava gives them.
- **Effort intent isn't visible in data.** A race where the athlete gave up can still score high if her body was efficient. Perceived effort (Strava has a column for it) would catch that.
- **Heat** needs pooled data across athletes.
- **Navigation stops** can't yet be told apart from lights.
- **Citations marked *(verify)* in `SOURCES.md`** need checking against the full papers.
- **Next:** port the model to Python (research code, tests and validation in Python; a small JavaScript version for the browser, kept in sync by a test), then build the site.

## 14b. Outside review and product decisions (December 1, 2026)

The concept was described to another AI assistant for an outside view. Its main critiques, and the decisions that followed:
- **"Does the score measure RPE?"** No, and it isn't meant to. The Run Score is a performance index (what the body did, compared with your history). RPE is the runner's own perceived effort, which they track themselves. The two are meant to be read side by side. Deliberately, the score knows nothing about sleep, food or stress: the runner supplies the context ("5 hours of sleep and apple juice, that tracks"). **The technology measures; the athlete interprets.**
- **Circular validation:** fair point. Garmin's VO₂max also comes from heart rate and pace, so a 0.94 correlation shows agreement with Garmin's estimate, not independent proof of performance quality. Planned less-circular checks: predicting real race times from fitness the day before, repeated same-route efforts, predicting future performance, and other runners (SPEC §10).
- **Weights:** a long, middling run can outscore a short, very efficient one at the current 50/25/25 split. This is a design decision to make deliberately.
- **Pricing:** Victory Lap and the Run Score are free. Split Screen's deeper analysis (timeline blocks, Deep Dive, Performance Lab, efficiency profile) is paid.

## 15. Where things are

| Path | What it is |
|---|---|
| `SPEC.md` | Product spec, including the full methods record (§10) |
| `SOURCES.md` | Every source, labeled by credibility |
| `src/` | Importers (Strava, Garmin), FIT/CSV/zip readers, the model (`score.js`) |
| `tools/analyze.js`, `tools/report.js` | Run the pipeline and draw the report (`data-private/report.html`) |
| `tools/ablate.js`, `tools/ablate2.js`, `tools/conditions.js`, `tools/gaptune.js`, `tools/hilltune.js`, `tools/hilleffect.js`, `tools/fitgapcurve.js` | The experiments behind each decision above |
| `tools/feedback.js`, `tools/labelcheck.js` | Pick runs to ask about; check every label against the current model |
| `tools/weather.js` | Historical weather lookup (rough areas only) |
| `data-private/` (git-ignored) | Personal data: analysis, labels, weather, report |
| `prototype/` | The original Garmin "All-time unwrapped" page this grew from |

## 16. Plan for the next session (December 1, 2026)

Agreed at the end of November 30. Nothing here is started yet.

1. **Run Score prototype:** the scoring model packaged as a working prototype (the model in `src/score.js` plus the validation tools). The Python port is still pending. Recommended: Python for the model, research and tests, with a small JavaScript version for the browser, kept in sync by a parity test.
2. **One prototype site with all the visuals from `SPEC.md`:** Victory Lap cards, Deep Dive metrics, the timeline scrubber, the Run Score breakdown cards, the Fitness Score chart, stops, hills and terrain, the map, routes, and the logo animation. Built in the locked brand palette and fonts, from the athlete's own data.
3. **Then the athlete reviews it:**
   - which graphs she likes and doesn't like
   - new chart ideas
   - organizing the charts into sections, so the page isn't just chart after chart
