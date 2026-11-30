# Sources

Everything Split Screen's scores are built on, with how credible each source is and what we use it for. This page is meant to be shown on the site as-is (a "Sources and methods" page).

**Credibility levels**
- **Peer-reviewed:** published in a scientific journal after review.
- **Standard reference:** a widely used textbook or professional guideline.
- **Documented by the company:** the maker explains its method publicly, but it isn't independently reviewed.
- **Independent analysis:** a careful public analysis by someone outside the company, not peer-reviewed.
- **Closed:** a commercial product whose formula isn't public. We cite it as prior art, not as a basis for our math.

Items marked *(verify)* are cited from abstracts or secondary sources. Check them against the full text before the methods page goes live.

---

## The physiology behind the scores

| Source | Credibility | What we use it for |
|---|---|---|
| Minetti, Moia, Roi, Susta & Ferretti (2002). *Energy cost of walking and running at extreme uphill and downhill slopes.* Journal of Applied Physiology 93: 1039–1046. [PubMed](https://pubmed.ncbi.nlm.nih.gov/12183501/) | Peer-reviewed. 10 runners on a treadmill from −45% to +45% grade. | The uphill cost curve for grade-adjusted pace. Our own tests found its downhill credit is too generous for real-world running (see below). |
| American College of Sports Medicine metabolic equations (*ACSM's Guidelines for Exercise Testing and Prescription*) | Standard reference | Oxygen cost of running at a given pace (VO₂ ≈ 3.5 + 0.2 × speed in m/min). |
| Swain, Abernathy, Smith, Lee & Bunn (1994). *Target heart rates for the development of cardiorespiratory fitness.* Medicine & Science in Sports & Exercise 26(1): 112–116. *(verify)* | Peer-reviewed | How heart rate (as a % of max) maps to % of VO₂max: %HRmax ≈ 0.64 × %VO₂max + 37. |
| Swain & Leutholtz (1997). *Heart rate reserve is equivalent to %VO₂ reserve, not to %VO₂max.* Medicine & Science in Sports & Exercise 29(3): 410–414. *(verify)* | Peer-reviewed | Tested as an alternative (needs resting heart rate, which exports don't include). Not used: it didn't improve predictions. |
| Riegel (1981). *Athletic records and human endurance.* American Scientist 69: 285–290. *(verify)* | Peer-reviewed (magazine of Sigma Xi) | Shape of each athlete's personal pace-vs-distance curve. |
| Daniels & Gilbert (1979). *Oxygen Power: Performance Tables for Distance Runners.* *(verify)* | Standard reference in coaching | Converting a fitness level to predicted race times (to compare with Garmin's race predictor) and, later, training paces. We compute from the equations; we don't reproduce the tables. |
| Voloshina & Ferris (2015). *Biomechanics and energetics of running on uneven terrain.* Journal of Experimental Biology 218: 711–719. *(verify)* | Peer-reviewed | About 5% extra energy cost on uneven ground: the trail-terrain credit. |
| Kay (2012). *Pace and critical gradient for hill runners: an analysis of race records.* Journal of Quantitative Analysis in Sports 8(4). [DOI](https://doi.org/10.1515/1559-0410.1456) | Peer-reviewed. Race records (91 uphill and 15 downhill races). | A cross-check for how real race pace changes with grade. Note: it's based on elite record times. |
| Banister's TRIMP (training impulse) and Friel's threshold-heart-rate test | Standard references in coaching *(verify exact citations)* | Planned: training load and threshold estimates (Performance Lab). |

## How other apps adjust for hills (grade-adjusted pace)

| Source | Credibility | What it tells us |
|---|---|---|
| Robb (2017). *An Improved GAP Model.* Strava Engineering. [Medium](https://medium.com/strava-engineering/an-improved-gap-model-8b07ae8886c3) | Documented by the company | Strava rebuilt grade-adjusted pace around heart rate, using about 6 million runs with heart rate and elevation change. Its downhill benefit is much smaller than Minetti's: lowest factor about 0.88 near −9%, back to 1.0 by −18% (Minetti's goes down to 0.5). This independently supports what our data showed. |
| Strava patent US11623121B1, *Using aggregate activity data to generate a grade adjusted pace model.* [Google Patents](https://patents.google.com/patent/US11623121) | Documented by the company (patent) | The method: select stretches of activity by heart-rate percentile, then fit pace against grade. |
| Strava Engineering (2013). *Improving Grade Adjusted Pace.* [Medium](https://medium.com/strava-engineering/improving-grade-adjusted-pace-b9a2a332a5dc) | Documented by the company | Earlier version. Notes that elevation noise strongly affects grade calculations, which we also found. |
| Schroeder (2023). *Reverse-engineering Strava's Grade Adjusted Pace.* [Blog](https://aaron-schroeder.github.io/reverse-engineering/grade-adjusted-pace.html) | Independent analysis | Found that Strava applies the adjustment to distance (adjusted distance = sum of factor(grade) × distance) and fit it from a Strava export. We tried the same on our data: with watch altitude (noisier than Strava's elevation source) the recovered curve wasn't credible, so we didn't use it. |
| COROS, *Effort Pace.* [COROS](https://coros.com/stories/coros-metrics/effort-pace); the5krunner, *COROS Effort Pace Gen 2.* [Review](https://the5krunner.com/2022/12/15/coros-effort-pace-changes/) | Closed (COROS); review blog | Adjusts for grade only and learns each runner's own response to hills over time, the same idea as our per-athlete efficiency profile. |
| TrainingPeaks, *What is Normalized Graded Pace?* (McGregor). [TrainingPeaks](https://www.trainingpeaks.com/learn/articles/what-is-normalized-graded-pace/) | Closed (formula not public) | Prior art: grade plus intensity normalization for training load. |
| GoldenCheetah (open-source training software): xPace and GOVSS | Open source *(verify which slope model it uses)* | A public implementation to compare against later. |

## Prior art for scoring runs by heart rate vs pace

| Source | Credibility | What it does |
|---|---|---|
| Polar, *Running Index.* [Polar](https://support.polar.com/en/running-index) | Closed (method described) | A VO₂max-like number for each run, from heart rate and speed. |
| COROS, *Efficiency Score.* [COROS](https://coros.com/stories/coros-coaches/c/how-to-use-efficiency-score) | Closed (method described) | Heart rate vs what's expected at that pace, from the last 42 days. |
| Garmin, *Performance Condition* | Closed *(verify source)* | A live comparison of current effort with VO₂max during a run. |
| Strava, *Moving time* help article and *Improving Auto-Pause for Everyone.* [Help](https://support.strava.com/hc/en-us/articles/115001188684-Moving-Time-Calculations), [Engineering](https://medium.com/strava-engineering/improving-auto-pause-for-everyone-13f253c66f9e) | Documented by the company | How moving vs stopped time is decided. No published method we could find classifies *why* someone stopped, which Split Screen does. |

**What's new in Split Screen:** one 1–100 score per run that combines heart rate vs pace, speed for the distance and size on the athlete's whole-history scale; stops classified by cause and position; and every factor explained on the card. It works from any watch via the Strava or Garmin export. The methods and validation are public (see the methods page).

## Data

| Source | Credibility | What we use it for |
|---|---|---|
| Open-Meteo Historical Weather API (ERA5 reanalysis; Hersbach et al. 2020, *The ERA5 global reanalysis*, Quarterly Journal of the Royal Meteorological Society). [Open-Meteo](https://open-meteo.com/en/docs/historical-weather-api) *(verify citation)* | Peer-reviewed dataset, free API | Hourly temperature, humidity, dew point, feels-like and wind for each run. Rough location only (~25 km). Free for non-commercial use; a commercial product needs their paid plan. |
| Your Strava or Garmin export | Your data | The only input to your scores. It stays in your browser. |
| Esri World Light Gray Canvas map tiles | Map provider | Map backgrounds. The tile service sees which map area is shown. |

## How we checked our own model

Every method change was tested on runs the model didn't see when it was tuned: earlier runs to fit, later runs to test. The checks are agreement with Garmin's unrounded VO₂max readings, agreement with Strava's own grade-adjusted pace, races scoring above training runs, predicting heart rate on unseen runs, and the first athlete's memory of 31 specific runs. Changes that only made the numbers look better without passing these checks were dropped. The full record is in the spec's methods section.

---
Split Screen is made by Rachel Chen. Not affiliated with Strava, Garmin, COROS, Polar or TrainingPeaks.
