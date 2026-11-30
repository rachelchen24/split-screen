// Run Score + Fitness Score (SPEC §10). Pure functions over normalized records; no DOM, no I/O.
//
// Per-run fitness estimate (ml/kg/min, VO2max-like):
//   oxygen cost of the grade-adjusted pace (ACSM: 3.5 + 0.2 * speed[m/min])
//   divided by the fraction of max it took, from heart rate (Swain 1994: %HRmax = 0.64 * %VO2max + 37).
// Same pace at a lower heart rate -> higher estimate. A bad day (HR high for the pace) -> lower.

const DAY = 864e5;

// ---------- small stats helpers ----------
export const median = xs => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : NaN; };
const quantile = (xs, q) => { const s = [...xs].sort((a, b) => a - b); if (!s.length) return NaN; const i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); };
const mad = xs => { const m = median(xs); return 1.4826 * median(xs.map(x => Math.abs(x - m))); };
const robustZ = xs => { const m = median(xs), s = mad(xs) || 1; return x => (x - m) / s; };
export function normCdf(z) {            // Abramowitz-Stegun 7.1.26
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}
const normInv = p => { let lo = -8, hi = 8; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (normCdf(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; };
function linfit(xs, ys) {
  const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
  const m = sxx ? sxy / sxx : 0; return { m, c: my - m * mx };
}

// ---------- physiology ----------
// Minetti et al. 2002: energy cost of running on slope i (J/kg/m); 3.6 on the flat
const minetti = i => 155.4 * i ** 5 - 30.4 * i ** 4 - 43.3 * i ** 3 + 46.3 * i ** 2 + 19.5 * i + 3.6;
const vo2Cost = mps => 3.5 + 0.2 * mps * 60;
// Heart model "h": a number (max HR only) or { max, rest }.
//  - max only: Swain et al. 1994, %HRmax = 0.64 * %VO2max + 37
//  - with rest: heart-rate reserve, %HRR ~= %VO2R (Swain & Leutholtz 1997; the form ACSM recommends),
//    so VO2max = 3.5 + (cost - 3.5) / %HRR. Strava exports no resting HR, so it is fit from the runs.
export const heart = h => (typeof h === "number" ? { max: h, rest: null } : h);
export function estimateFromHr(mps, hr, h) {
  const { max, rest } = heart(h), cost = vo2Cost(mps);
  if (rest === null) return cost / (((hr / max) * 100 - 37) / 64);
  return 3.5 + (cost - 3.5) / ((hr - rest) / (max - rest));
}
const clampZ = z => Math.max(-3.5, Math.min(3.5, z));     // one GPS glitch can't max out a score

// Max HR: a high percentile of per-run max HR, ignoring spikes and implausible values
export function estimateHrMax(acts) {
  const xs = acts.filter(a => a.type === "run" && a.max_hr >= 120 && a.max_hr <= 225).map(a => a.max_hr);
  return xs.length >= 10 ? Math.round(quantile(xs, 0.98)) : 190;
}

// ---------- 1 km chunks from an activity file's records ----------
const SKIP_START_S = 300, CHUNK_M = 1000, GAP_S = 60, STOP_MPS = 0.5;
const WALK_MPS = 1609.344 / 900;     // 15:00 per mile: slower than this counts as walking
const BURST_X = 1.3;                 // a burst: >= 1.3x the run's median moving speed, held 8 s or more
// Grade-adjusted pace settings. GPS/barometer altitude jitters; because climbing costs more than descending
// gives back, unsmoothed noise makes every run look hillier and the adjusted pace too fast. smoothM and
// gradeM are tuned against Strava's own grade-adjusted pace (tools/gaptune.js). downFloor: below this grade
// there's no extra downhill bonus (people brake on steep descents instead of running them freely).
// tuned 2026-11-30: 15/50 -> 50/200 cut held-out error vs Strava GAP from 2.9% to 1.5% (hilly runs stay ~6-9%)
// up / down: per-athlete multipliers on how far the Minetti curve moves from flat (efficiency profile:
// some people pay more for climbs, some brake on descents). 1 = the published curve.
// Hills (2026-11-30, tools/hilltune.js + tools/hilleffect.js): matching Strava's adjusted pace on the first
// athlete's 492 runs needed far less downhill credit than the published curve (20% of it, past -2% grade);
// more uphill cost made the match worse. Real runners brake on descents. Result: within a few s/mi of Strava
// from flat to 150 ft/mi of climbing; the steepest runs (>150 ft/mi) still get less credit (65 vs 105 s/mi).
// These are the prior; per-athlete values come from the efficiency profile.
export const GAP_OPTS = { smoothM: 50, gradeM: 200, downFloor: null, up: 1, down: 0.2, downFrom: -0.02, downModel: null };  // downModel "strava2017": published landmark shape (option; over-credits flat runs with watch altitude)
// Reduced downhill credit applies only past a gentle grade (downFrom, e.g. -2%): braking happens on real
// descents, and GPS jitter on flat ground (symmetric fake ups and downs) must not net out as climbing.
const slopeCost = (g, o) => {
  const x = o.downFloor !== null && g < o.downFloor ? o.downFloor : g, m = minetti(x);
  if (x >= 0) return 3.6 + (o.up ?? 1) * (m - 3.6);
  if (o.downModel === "strava2017") {
    // Strava's published 2017 heart-rate model (Robb 2017): factor 1.0 on the flat, lowest ~0.88 near -9%, back to
    // 1.0 by -18%. Piecewise-linear through those landmarks; steeper than -18% costs more than flat.
    const f = x >= -0.09 ? 1 - 0.12 * (x / -0.09) : 0.88 + 0.12 * ((x + 0.09) / -0.09);
    return 3.6 * f;
  }
  const from = o.downFrom ?? 0;
  if (x >= from) return m;
  const m0 = minetti(from); return m0 + (o.down ?? 1) * (m - m0);
};
export function chunksFromRecords(records, o = GAP_OPTS) {
  const pts = records.filter(r => r.dist !== null && r.t).sort((a, b) => a.t - b.t);
  if (pts.length < 60) return [];
  // smoothed altitude: median within +-smoothM of distance
  const alt = pts.map(p => p.alt);
  const hasAlt = alt.filter(x => x !== null).length > pts.length * 0.8;
  const salt = hasAlt ? pts.map((p, i) => {
    const w = []; for (let j = i; j >= 0 && p.dist - pts[j].dist <= o.smoothM; j--) if (pts[j].alt !== null) w.push(pts[j].alt);
    for (let j = i + 1; j < pts.length && pts[j].dist - p.dist <= o.smoothM; j++) if (pts[j].alt !== null) w.push(pts[j].alt);
    return w.length ? median(w) : null;
  }) : null;
  const chunks = [], segs = []; let moving = 0, resumedAt = 0, pausedS = 0, pauses = 0, stopRun = 0, segD = 0, segT = 0, stopAt = 0;
  const stops = [];                                     // { at: meters into the run, s: seconds stopped, ... }
  let stopI = 0;
  let c = null, sub = null;
  // warm: began within 2 minutes of restarting after a real rest, when heart rate still lags behind pace
  const newChunk = () => ({ d: 0, t: 0, gd: 0, hrT: 0, hrS: 0, cadS: 0, cadT: 0, start: moving, warm: resumedAt > 0 && moving - resumedAt < 120 });
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dt = b.t - a.t, dd = b.dist - a.dist;
    if (dt <= 0 || dd < 0) continue;
    // paused, stopped, or a long dropout. Watches with smart recording log a point every few seconds, so a
    // gap alone is not a pause unless it is long or nothing moved. Stopped time never counts toward a chunk.
    if (dt > GAP_S || (dt > 5 && dd / dt < STOP_MPS)) {
      if (stopRun === 0) { stopAt = a.dist - pts[0].dist; stopI = i - 1; }
      pausedS += dt; stopRun += dt; continue;
    }
    // A short stop (a light) only pauses the current chunk. A stop of a minute or more is a real rest (heart
    // rate drops, then lags on restart), so the chunk restarts. Restarting on every light used to leave
    // city runs with a few chunks that happened to be downhill, which skewed the hill adjustment.
    if (stopRun >= 60) { c = null; sub = null; }
    if (stopRun >= 30) { pauses++; if (segD > 0) segs.push({ d: segD, t: segT }); segD = 0; segT = 0; }
    if (stopRun >= 60) resumedAt = moving;
    if (stopRun >= 10) stops.push({ at: stopAt, s: stopRun, i0: stopI, i1: i - 1 });
    stopRun = 0;
    moving += dt; segD += dd; segT += dt;
    if (moving < SKIP_START_S) continue;
    c ||= newChunk(); sub ||= { d: 0, i0: i - 1 };
    c.d += dd; c.t += dt; sub.d += dd;
    if (b.hr) { c.hrS += b.hr * dt; c.hrT += dt; }
    if (b.cad) { c.cadS += b.cad * dt; c.cadT += dt; }
    if (sub.d >= o.gradeM) {
      const g = salt && salt[i] !== null && salt[sub.i0] !== null ? Math.max(-0.3, Math.min(0.3, (salt[i] - salt[sub.i0]) / sub.d)) : 0;
      c.gd += sub.d * slopeCost(g, o) / 3.6; sub = null;
    }
    if (c.d >= CHUNK_M) {
      if (sub) { c.gd += sub.d; sub = null; }
      chunks.push({ d: c.d, t: c.t, gd: c.gd, speed: c.d / c.t, gap: c.gd / c.t, hr: c.hrT > c.t * 0.8 ? c.hrS / c.hrT : null,
        cad: c.cadT ? c.cadS / c.cadT : null, mid: (c.start + moving) / 2 / 60, warm: c.warm });
      c = null;
    }
  }
  if (segD > 0) segs.push({ d: segD, t: segT });
  // what happened around each stop: effort and pace before it, heart rate during it, pace after it
  const win = (t0, t1) => {                                // mean HR and MOVING speed over [t0, t1] (stops excluded)
    let hS = 0, hN = 0, d = 0, t = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i]; if (b.t < t0) continue; if (a.t > t1) break;
      const dt = b.t - a.t, dd = b.dist - a.dist;
      if (dt > 0 && dd >= 0 && !(dt > GAP_S || (dt > 5 && dd / dt < STOP_MPS))) { d += dd; t += dt; }
      if (b.hr) { hS += b.hr; hN++; }
    }
    return { hr: hN ? hS / hN : null, speed: t >= 30 ? d / t : null };
  };
  const runSpeed0 = moving ? (pts[pts.length - 1].dist - pts[0].dist) / moving : null;
  for (const x of stops) {
    const ts = pts[x.i0].t, te = pts[x.i1].t, pre = win(ts - 120, ts), base = win(ts - 720, ts - 150), post = win(te + 60, te + 300);
    const during = pts.slice(x.i0, x.i1 + 1).map(p => p.hr).filter(Boolean);
    Object.assign(x, { frac: pts.length ? x.at / Math.max(1, pts[pts.length - 1].dist - pts[0].dist) : null,
      hrPre: pre.hr, spPre: pre.speed, spBase: base.speed, spPost: post.speed, hrPost: post.hr,
      hrLow: during.length ? Math.min(...during) : null, spRun: runSpeed0 });
    delete x.i0; delete x.i1;
  }
  // speed profile over moving time: how much was at walking pace, and short fast bursts (continuous speed work)
  const sp = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dt = b.t - a.t, dd = b.dist - a.dist;
    if (dt > 0 && dd >= 0 && !(dt > GAP_S || (dt > 5 && dd / dt < STOP_MPS))) sp.push([b.t, dd / dt, dt]);
  }
  let slowS = 0; for (const [, v, dt] of sp) if (v < WALK_MPS) slowS += dt;
  const bursts = [];
  if (sp.length > 20) {
    const med = median(sp.map(x => x[1]));
    const sm = sp.map((x, i) => { let t = 0, n = 0; for (let j = i; j >= 0 && x[0] - sp[j][0] <= 6; j--) { t += sp[j][1]; n++; } return [x[0], t / n]; });
    let b0 = null;
    for (let i = 0; i <= sm.length; i++) {
      const fast = i < sm.length && sm[i][1] >= BURST_X * med;
      if (fast && b0 === null) b0 = i;
      else if (!fast && b0 !== null) {
        const dur = sm[i - 1][0] - sm[b0][0];
        if (dur >= 8) bursts.push({ t: sm[b0][0], s: dur, v: sm.slice(b0, i).reduce((t, x) => t + x[1], 0) / (i - b0) });
        b0 = null;
      }
    }
  }
  chunks.slowS = slowS; chunks.bursts = bursts;
  // total climbing after smoothing, and from the raw altitude, to check smoothing isn't flattening real hills
  if (salt) { let up = 0, upRaw = 0; for (let i = 1; i < pts.length; i++) { if (salt[i] !== null && salt[i - 1] !== null && salt[i] > salt[i - 1]) up += salt[i] - salt[i - 1];
    if (pts[i].alt !== null && pts[i - 1].alt !== null && pts[i].alt > pts[i - 1].alt) upRaw += pts[i].alt - pts[i - 1].alt; } chunks.climbM = up; chunks.climbRawM = upRaw; }
  chunks.pausedS = pausedS; chunks.pauses = pauses; chunks.movingS = moving; chunks.segs = segs; chunks.stops = stops;
  return chunks;
}

// Interval sessions (rests between fast reps) aren't comparable to continuous runs: average moving pace
// only counts the reps, and heart rate lags on short reps. They're scored on whole-session pace and get
// no heart factor. A session counts as intervals when it has 3+ real rests (30 s or more) AND the running
// between rests is clearly faster than the athlete's normal pace. Stoplights on an easy city run fail the
// second test; a title like "6x800" or "intervals" with 3+ rests also counts.
const INTERVAL_NAME = /\b(\d+ ?x ?(\d+|mile|min|k)|intervals?|repeats|reps|fartlek|ladder|igloi\w*)\b/i;
// Continuous speed work (sprint, shuffle, sprint: Igloi, fartlek) has no stops, so it's found from the speed
// profile instead: 6+ bursts held 8 s or more, together 8%+ of moving time. Requiring several sustained
// bursts keeps a one-off GPS spike from counting.
// Walk-runs: 25%+ of moving time slower than 15:00/mi (on hilly or trail runs: hill-adjusted pace slower than
// 15:00/mi, so hiking steep climbs doesn't count). They're not scored as runs and don't count toward fitness.
export function markIntervals(runs) {
  const typical = median(runs.filter(r => r.moving_s >= 600 && r.distance_m >= 1609).map(r => r.distance_m / r.moving_s));
  for (const r of runs) {
    const c = r.chunks;
    const slowShare = c?.movingS ? c.slowS / c.movingS : (r.moving_s > 0 && r.distance_m / r.moving_s < WALK_MPS ? 1 : 0);
    const hillyOrTrail = (r.gain_m || 0) / Math.max(r.distance_m / 1609.344, 0.1) >= 45 || (r.dirt_m || 0) >= 0.5 * r.distance_m;
    const adjusted = r.gap_mps || (c && c.length ? median(c.map(x => x.gap)) : null);
    r.walkRun = hillyOrTrail && adjusted ? adjusted < WALK_MPS : slowShare >= 0.25;
    r.interval = false; r.surge = false;
    if (!c) continue;
    const segs = (c.segs || []).filter(x => x.d >= 150);
    if (c.pauses >= 3 && segs.length >= 3) {
      const segSpeed = segs.reduce((t, x) => t + x.d, 0) / segs.reduce((t, x) => t + x.t, 0);
      r.interval = segSpeed >= 1.15 * typical || INTERVAL_NAME.test(r.name);
    }
    const b = c.bursts || [], bt = b.reduce((t, x) => t + x.s, 0);
    const fastBursts = b.length ? median(b.map(x => x.v)) >= 1.2 * typical : false;     // hike/jog alternation on a steep trail isn't speed work
    // structured speed work repeats on a rhythm (Igloi: a burst about every 60 s); sprints thrown into a run
    // now and then don't. Rhythm: 70%+ of the gaps between burst starts are within 25% of the typical gap,
    // which allows for longer breaks between sets (Igloi: 27 of 29; a trail run with random sprints: 3 of 12).
    const gaps = b.slice(1).map((x, i) => x.t - b[i].t), gmed = gaps.length ? median(gaps) : 0;
    const rhythmic = gaps.length >= 5 && gaps.filter(g => Math.abs(g - gmed) <= 0.25 * gmed).length >= 0.7 * gaps.length;
    if (!r.interval && fastBursts && rhythmic && b.length >= 6 && bt >= 0.08 * c.movingS) {
      r.interval = true; r.surge = true; r.burstSpeed = median(b.map(x => x.v)); r.bursts = b.length;
      r.burstM = Math.max(100, r.burstSpeed * median(b.map(x => x.s)));      // typical burst length in meters (100 m floor: the curve isn't trusted shorter)
    }
  }
  return typical;
}
export const isIntervalSession = r => !!r.interval;

// ---------- per-run estimate ----------
const usableChunk = (ch, h) => !ch.warm && ch.hr && ch.hr / heart(h).max >= 0.65 && ch.hr / heart(h).max <= 1.0 && ch.gap >= 1.6 && ch.gap <= 7.5
  && !(ch.cad && Math.abs(ch.hr - 2 * ch.cad) <= 2);       // wrist HR locked onto cadence

// Two biases, both learned from the athlete's own runs and removed (within-run regression, so
// fitness itself cancels out):
//  - drift: heart rate creeps up through a run at steady effort, so later chunks look "less fit"
//  - intensity: the HR formula overrates easy efforts and underrates hard ones, so races looked bad
// Every chunk is corrected to a reference of 15 minutes in, at 80% of max HR.
export const REF = { mid: 15, frac: 0.8 };
// opts.mode: "none" | "drift" | "full" (drift + intensity). opts.steadyOnly fits only on runs whose
// chunk paces vary < 6%, so heart-rate lag in interval sessions can't masquerade as an intensity effect.
export function fitCorrection(runs, hrMax, opts = { mode: "full", steadyOnly: true }) {
  if (opts.mode === "none") return { drift: 0, intensity: 0, n: 0 };
  if (opts.mode === "fixed") return opts.k;
  const X = [], Y = [];
  for (const r of runs) {
    const ch = (r.chunks || []).filter(c => usableChunk(c, hrMax));
    if (ch.length < 4) continue;
    if (opts.steadyOnly) { const sp = ch.map(c => c.gap), m = sp.reduce((x, y) => x + y, 0) / sp.length; if (Math.sqrt(sp.reduce((t, x) => t + (x - m) ** 2, 0) / sp.length) / m > 0.06) continue; }
    const l = ch.map(c => Math.log(estimateFromHr(c.gap, c.hr, hrMax))), f = ch.map(c => c.hr / heart(hrMax).max);
    const mm = ch.reduce((t, c) => t + c.mid, 0) / ch.length, mf = f.reduce((x, y) => x + y, 0) / f.length, ml = l.reduce((x, y) => x + y, 0) / l.length;
    ch.forEach((c, i) => { X.push([c.mid - mm, f[i] - mf]); Y.push(l[i] - ml); });
  }
  if (X.length < 50) return { drift: 0, intensity: 0, n: X.length };
  let a = 0, b = 0, d = 0, e = 0, g = 0;           // normal equations, two predictors, demeaned
  for (let i = 0; i < X.length; i++) { a += X[i][0] ** 2; b += X[i][0] * X[i][1]; d += X[i][1] ** 2; e += X[i][0] * Y[i]; g += X[i][1] * Y[i]; }
  if (opts.mode === "drift") return { drift: e / a, intensity: 0, n: X.length };
  const det = a * d - b * b;
  return { drift: (d * e - b * g) / det, intensity: (a * g - b * e) / det, n: X.length };
}
const corrected = (c, hrMax, k) => Math.log(estimateFromHr(c.gap, c.hr, hrMax)) - k.drift * (c.mid - REF.mid) - k.intensity * (c.hr / heart(hrMax).max - REF.frac);

// Inverse of the corrected model: the heart rate a given fitness predicts for a pace at a point in a run.
// Used for the held-out test and for "X bpm lower than usual" explanations.
export function predictHr(mps, mid, fitness, hrMax, k) {
  let lo = 0.4, hi = 1.1;
  for (let i = 0; i < 50; i++) {
    const f = (lo + hi) / 2, v = corrected({ gap: mps, hr: f * heart(hrMax).max, mid }, hrMax, k);
    if (v > Math.log(fitness)) lo = f; else hi = f;      // estimate falls as HR rises
  }
  return (lo + hi) / 2 * heart(hrMax).max;
}
export const usableChunks = (r, hrMax) => (r.chunks || []).filter(c => usableChunk(c, hrMax));

// Trail terrain: running on uneven ground costs about 5% more energy than smooth ground at the same speed
// (Voloshina & Ferris 2015, J Exp Biol; verify before the methods page). Strava exports "Dirt Distance",
// so the oxygen cost is scaled by the share of the run on dirt. In the first athlete's data, trail runs
// looked ~6% "less fit" before this, matching the lab number.
export const TERRAIN_COST = 0.05;
export const terrainFactor = r => 1 + TERRAIN_COST * Math.min(1, (r.dirt_m || 0) / Math.max(r.distance_m, 1));

export function runEstimate(r, hrMax, k) {
  const e = runEstimateRaw(r, hrMax, k);
  if (e) { e.fitness *= terrainFactor(r); e.terrain = terrainFactor(r) - 1; }
  return e;
}
function runEstimateRaw(r, hrMax, k) {
  if (isIntervalSession(r) || r.walkRun) return null;
  const ch = (r.chunks || []).filter(c => usableChunk(c, hrMax));
  if (ch.length >= 2) {                                  // one 1 km chunk is too little to trust
    const est = median(ch.map(c => corrected(c, hrMax, k)));
    return { fitness: Math.exp(est), weight: Math.min(1, ch.length / 5) * (r.indoor ? 0.2 : 1), from: "stream",   // watch pace indoors is unreliable
      // run-level adjusted pace: total over every chunk (uphills and downhills together), not the middle chunk
      speed: r.chunks.reduce((t, c) => t + c.gd, 0) / r.chunks.reduce((t, c) => t + c.t, 0), hr: median(ch.map(c => c.hr)), n: ch.length };
  }
  // no usable stream: fall back to whole-run averages from the CSV (less trustworthy)
  const mps = r.gap_mps || (r.moving_s ? r.distance_m / r.moving_s : 0);
  if (r.avg_hr && r.moving_s >= 600 && mps >= 1.6 && r.avg_hr / heart(hrMax).max >= 0.65 && r.avg_hr / heart(hrMax).max <= 1)
    return { fitness: Math.exp(corrected({ gap: mps, hr: r.avg_hr, mid: r.moving_s / 120 }, hrMax, k)), weight: 0.3, from: "summary", speed: mps, hr: r.avg_hr, n: 0 };
  return null;
}

// ---------- Fitness Score: weighted average of recent estimates, decaying with age ----------
export function fitnessSeries(runs, halfLifeDays = 28) {
  const pts = runs.filter(r => r.est).map(r => ({ t: r.ts, f: r.est.fitness, w: r.est.weight * (isHot(r) ? 0.5 : 1) })).sort((a, b) => a.t - b.t);
  if (!pts.length) return [];
  const lam = Math.LN2 / halfLifeDays, out = [];
  let num = 0, den = 0, last = Math.floor(pts[0].t / DAY), j = 0;
  for (let d = last; d <= Math.floor(pts[pts.length - 1].t / DAY); d++) {
    const k = Math.exp(-lam * (d - last)); num *= k; den *= k; last = d;
    while (j < pts.length && Math.floor(pts[j].t / DAY) <= d) { num += pts[j].w * pts[j].f; den += pts[j].w; j++; }
    if (den > 0.5) out.push({ day: d * DAY, fitness: num / den, confidence: Math.min(1, den / 4) });
  }
  return out;
}
export function fitnessOn(series, ts) {          // value at the end of the previous day (so a run never scores itself)
  let lo = 0, hi = series.length - 1, best = null; const d = Math.floor(ts / DAY) * DAY - DAY;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (series[m].day <= d) { best = series[m]; lo = m + 1; } else hi = m - 1; }
  return best;
}

// ---------- personal speed-for-distance curve: upper envelope in log-log ----------
export function distanceCurve(runs) {
  const pts = runs.filter(r => scorable(r) && !r.interval).map(r => ({ x: Math.log(r.distance_m), y: Math.log(runSpeed(r)) }));
  pts.sort((a, b) => a.x - b.x);
  const bins = 12, xs = [], ys = [];
  for (let b = 0; b < bins; b++) {
    const s = pts.slice(Math.floor(b * pts.length / bins), Math.floor((b + 1) * pts.length / bins));
    if (s.length >= 5) { xs.push(median(s.map(p => p.x))); ys.push(quantile(s.map(p => p.y), 0.9)); }
  }
  const { m, c } = linfit(xs, ys);
  return { m, c, expected: d => Math.exp(c + m * Math.log(d)) };
}
// Speed for the distance is compared as road-equivalent: grade-adjusted pace, times the trail terrain cost.
export const runSpeed = r => isIntervalSession(r) ? r.distance_m / Math.max(r.elapsed_s, r.moving_s, 1)
  : (r.est?.from === "stream" ? r.est.speed : (r.gap_mps || r.distance_m / Math.max(r.moving_s, 1))) * terrainFactor(r);
// Heat: the first athlete's data has too few hot runs to measure its effect (5 above 25 C), so heat is
// not modeled. Hot runs are flagged on the card and count half in the Fitness Score. Pool across athletes later.
export const HOT_FEELS_C = 25;
export const isHot = r => (r.weather?.feels_c ?? r.weather_c ?? -99) >= HOT_FEELS_C;
// too short to judge: under a mile or under 10 minutes
export const scorable = r => r.distance_m >= 1609 && r.moving_s >= 600 && !r.walkRun;

// ---------- why did you stop? ----------
// No published method found for this (moving-time algorithms only decide moving vs not moving).
// Rules, from the signals in the activity file, checked in order:
//  - rest between reps: the run is an interval session
//  - fatigue: right before stopping you were near your max heart rate (>= 88%) AND either slowing (last 2
//    minutes >= 5% slower than the 10 before) or, after a stop of 30 s+, came back >= 8% slower (moving pace)
//  - break (bathroom, water, chatting): 2 minutes or longer, without the fatigue signs
//  - short stop (lights, crossings, navigation): everything else. Navigation can't yet be told apart from
//    lights by heart rate; the athlete says it is common. Idea: a turn-around or route change after the stop.
// Hand-checked against the athlete's memory of specific runs before trusting it (see SPEC §10).
export function classifyStops(r, h) {
  const stops = r.chunks?.stops || [], max = heart(h).max;
  return stops.map(x => {
    let kind = "short";
    // fatigue needs a hard heart first (>= 88% of max), then a sign you were fading or came back slower
    const nearMax = x.hrPre && x.hrPre / max >= 0.88, fading = x.spPre && x.spBase && x.spPre <= 0.95 * x.spBase;
    const slowerAfter = x.s >= 30 && x.spPost && (x.spBase || x.spPre) && x.spPost <= 0.92 * (x.spBase || x.spPre);
    if (r.interval) kind = "rep rest";
    else if (nearMax && (fading || slowerAfter)) kind = "fatigue";
    else if (x.s >= 120) kind = "break";
    return { ...x, kind };
  });
}
export function stopSummary(r, h, unit = 1609.344, units = "mi") {
  const st = classifyStops(r, h);
  if (!st.length) return null;
  const by = k => st.filter(x => x.kind === k), min = xs => Math.round(xs.reduce((t, x) => t + x.s, 0) / 60);
  const where = x => `${(x.at / unit).toFixed(1)} ${units}`;
  const parts = [];
  if (by("rep rest").length) parts.push(`${by("rep rest").length} rest${by("rep rest").length > 1 ? "s" : ""} between reps`);
  if (by("short").length) parts.push(`${by("short").length} short stop${by("short").length > 1 ? "s" : ""} (lights, crossings, checking the way)`);
  for (const x of by("break")) parts.push(`a ${Math.round(x.s / 60)}-minute break at ${where(x)}${x.hrLow && x.hrPre ? ` (heart rate fell from ${Math.round(x.hrPre)} to ${Math.round(x.hrLow)})` : ""}`);
  for (const x of by("fatigue")) parts.push(`a fatigue stop at ${where(x)}${x.hrPre ? ` (${Math.round(x.hrPre)} bpm and slowing)` : ""}${x.spPost && (x.spBase || x.spPre) && x.spPost < (x.spBase || x.spPre) ? `, ${Math.round((1 - x.spPost / (x.spBase || x.spPre)) * 100)}% slower after` : ""}`);
  return { total: st.length, minutes: min(st), fatigue: by("fatigue").length, text: `${st.length} stop${st.length > 1 ? "s" : ""}, ${min(st)} min total: ${parts.join("; ")}.`, stops: st };
}

// ---------- stops: where and how long (elapsed vs moving time) ----------
// A stop is a partial rest. Fully rested, a run split at distance a is two shorter efforts, and the
// athlete's own distance curve says how much faster shorter efforts can go:
//   gain = T(D) - [T(a) + T(D - a)],  with T(d) = d / expectedSpeed(d)
// So where the stop happens matters: a split at halfway gains the most, one near the end almost nothing.
// How rested: heart rate recovers roughly exponentially after stopping (time constant ~1 minute), so
// a stop of s seconds earns r(s) = 1 - exp(-s / 60) of the full gain. A 15 s light earns ~22%, a 3 min
// water stop ~95%. Gains from several stops are added, capped at 15% of T(D).
// The run's expected (best-effort) time becomes T(D) - credit, so the same moving pace counts for a bit
// less when it came with long, well-placed rests. Moving pace is still what's compared.
const RECOVERY_TAU_S = 60;
export function stopCredit(curve, r) {
  const D = Math.max(r.distance_m, 1000), stops = r.chunks?.stops || [];
  if (!stops.length || r.interval) return { seconds: 0, fraction: 0, stops: stops.length, stoppedS: stops.reduce((t, x) => t + x.s, 0) };
  const T = d => (d <= 0 ? 0 : d / curve.expected(Math.max(d, 200)));
  let credit = 0;
  for (const x of stops) {
    const a = Math.min(Math.max(x.at, 0), D);
    credit += (1 - Math.exp(-x.s / RECOVERY_TAU_S)) * Math.max(0, T(D) - T(a) - T(D - a));
  }
  credit = Math.min(credit, 0.15 * T(D));
  return { seconds: credit, fraction: credit / T(D), stops: stops.length, stoppedS: stops.reduce((t, x) => t + x.s, 0) };
}
export function expectedSpeed(curve, r) {
  const D = Math.max(r.distance_m, 1000), T = D / curve.expected(D);
  return D / (T - stopCredit(curve, r).seconds);
}

// ---------- Run Score, 1-100 against every run in the upload ----------
// Shares of the score (they sum to 1, so the breakdown can show them as percentages).
// Not tuned on races: with only ~20 labeled races, tuning would overfit. Revisit with more athletes.
export const WEIGHTS = { fitness: 0.5, speed: 0.25, size: 0.25 };
export function scoreRuns(runs, curve, w = WEIGHTS) {
  const withEst = runs.filter(r => r.est);
  const zf = robustZ(withEst.map(r => Math.log(r.est.fitness)));
  const resid = r => r.surge ? Math.log(r.burstSpeed) - Math.log(curve.expected(r.burstM)) : Math.log(runSpeed(r)) - Math.log(expectedSpeed(curve, r));
  const eligible = runs.filter(scorable);
  const zs = robustZ(eligible.filter(r => !r.surge).map(resid));
  const surges = eligible.filter(r => r.surge), zsB = surges.length >= 5 ? robustZ(surges.map(r => Math.log(r.burstSpeed))) : null;
  const medBurst = surges.length ? Math.exp(median(surges.map(r => Math.log(r.burstSpeed)))) : null;
  const pct = (xs, x) => { let k = 0; for (const v of xs) if (v <= x) k++; return Math.min(0.995, Math.max(0.005, k / (xs.length + 1))); };
  const dists = eligible.map(r => r.distance_m), times = eligible.map(r => r.moving_s);
  const raw = [];
  for (const r of eligible) {
    const z = { speed: r.surge ? (zsB ? clampZ(zsB(Math.log(r.burstSpeed))) : 0) : clampZ(zs(resid(r))), size: (normInv(pct(dists, r.distance_m)) + normInv(pct(times, r.moving_s))) / 2,
      fitness: r.est ? clampZ(zf(Math.log(r.est.fitness))) : null };
    const parts = z.fitness === null ? [[w.speed + w.fitness, z.speed], [w.size, z.size]] : [[w.fitness, z.fitness], [w.speed, z.speed], [w.size, z.size]];
    r.z = z; r.vsBest = r.surge ? r.burstSpeed / medBurst : Math.exp(Math.log(runSpeed(r)) - Math.log(curve.expected(Math.max(r.distance_m, 1000)))); r.stopCredit = stopCredit(curve, r); r.sizePct = pct(dists, r.distance_m);
    raw.push([r, parts.reduce((s, [k, v]) => s + k * v, 0)]);
  }
  const zc = robustZ(raw.map(x => x[1]));
  for (const [r, v] of raw) {
    let sc = 100 * normCdf(zc(v));
    // Less certain runs are pulled toward the middle: treadmill (watch pace indoors is unreliable) by half,
    // and runs without heart rate by 20%, unless the pace matches your best for the distance (a PR keeps it).
    if (r.indoor) { sc = 50 + 0.5 * (sc - 50); r.certainty = "treadmill"; }
    else if (!r.file && !r.chunks && !r.is_race) { sc = 50 + 0.5 * (sc - 50); r.certainty = "manual"; }
    else if (r.z.fitness === null && r.vsBest < 0.99) { sc = 50 + 0.8 * (sc - 50); r.certainty = "no heart rate"; }
    r.score = Math.max(1, Math.min(100, Math.round(sc)));
  }
  return runs;
}

// AUC: probability a random race outscores a random non-race
export function auc(pos, neg) {
  let s = 0; for (const p of pos) for (const n of neg) s += p > n ? 1 : p === n ? 0.5 : 0;
  return pos.length && neg.length ? s / (pos.length * neg.length) : NaN;
}

// ---------- intensity calibration (decided after tools/ablate*.js) ----------
// The Swain line undervalues hard efforts: at race heart rates a run's estimate comes out low.
// Measure that with fitness held fixed: regress each run's log(estimate / fitness the day before) on its
// %HRmax, across runs. Validated on held-out data against Garmin VO2max and race predictors (see methods).
// Applied to the Fitness Score and Run Score only; HR explanations use the uncorrected model.
export const DEFAULT_INTENSITY = -1.08;            // from the first validated athlete; used when history is short
export function fitIntensity(runs, h, halfLife = 28) {
  const k0 = { drift: 0, intensity: 0 };
  for (const r of runs) r.est = runEstimate(r, h, k0);
  const series = fitnessSeries(runs, halfLife), xs = [], ys = [];
  for (const r of runs) {
    const f = fitnessOn(series, r.ts), ch = usableChunks(r, h);
    if (r.est?.from !== "stream" || !f || f.confidence < 0.5) continue;
    xs.push(median(ch.map(c => c.hr / heart(h).max)) - REF.frac); ys.push(Math.log(r.est.fitness / f.fitness));
  }
  if (xs.length < 60) return DEFAULT_INTENSITY;
  return linfit(xs, ys).m;
}

// ---------- Daniels-Gilbert (1979): fitness -> predicted race time ----------
const vo2AtV = v => -4.6 + 0.182258 * v + 0.000104 * v * v;                         // v in m/min
const pctAtT = t => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
export function predictRaceSeconds(fitness, meters) {
  let lo = 5, hi = 900;
  for (let i = 0; i < 60; i++) { const t = (lo + hi) / 2; if (vo2AtV(meters / t) / pctAtT(t) > fitness) lo = t; else hi = t; }
  return (lo + hi) / 2 * 60;
}

// ---------- the breakdown shown under every score (like a sleep score's factors) ----------
const fmtPace = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const ordinalPct = p => `${Math.round(p * 100)}%`;
// raw: { series, k } for the uncorrected model (heart-rate predictions); h: heart model; w: weights
export function explainRun(r, raw, h, w = WEIGHTS, units = "mi") {
  const unit = units === "mi" ? 1609.344 : 1000, sub = z => Math.round(100 * normCdf(z));
  const factors = [];
  if (r.z.fitness !== null && r.est) {
    const f = fitnessOn(raw.series, r.ts), ch = usableChunks(r, h);
    const actual = r.moving_s ? r.distance_m / r.moving_s : r.est.speed;
    // show the average heart rate the athlete sees in Strava/Garmin; the model itself uses steady stretches
    const shownHr = r.avg_hr || r.est.hr;
    let detail = `${Math.round(shownHr)} bpm average at ${fmtPace(unit / actual)}/${units} (${fmtPace(unit / r.est.speed)}/${units} adjusted for hills) points to a fitness of ${r.fitShown.toFixed(1)}, higher than ${sub(r.z.fitness)}% of your runs ever.`, delta = null;
    if (f && ch.length) {
      const expected = median(ch.map(c => predictHr(c.gap, c.mid, f.fitness, h, raw.k)));
      delta = Math.round(r.est.hr - expected);
      detail += delta <= -2 ? ` Compared with your recent runs, a good day: ${-delta} bpm lower than they predict for this pace.`
        : delta >= 2 ? ` Compared with your recent runs, an off day: ${delta} bpm higher than they predict for this pace. Heat, short sleep, under-fueling or getting sick can do that.`
        : " About what your recent runs predict for this pace.";
    }
    factors.push({ key: "fitness", label: "Heart vs pace", share: w.fitness, rating: sub(r.z.fitness), detail, delta,
      note: r.est.from === "summary" ? "From the run's averages (no usable heart rate stream)." : null });
  } else {
    factors.push({ key: "fitness", label: "Heart vs pace", share: 0, rating: null, delta: null, detail: isIntervalSession(r)
      ? "Interval session: heart rate lags behind pace on short reps, so this factor is left out. Speed uses the whole session time, rests included."
      : "No usable heart rate, so this run is scored on speed and size only." });
  }
  const vs = r.vsBest;
  factors.push({ key: "speed", label: "Speed for the distance", share: r.z.fitness === null ? w.speed + w.fitness : w.speed, rating: sub(r.z.speed),
    detail: r.surge ? `Bursts averaged ${fmtPace(unit / r.burstSpeed)}/${units}, ${Math.abs(vs - 1) < 0.02 ? "about the same as" : `${Math.round(Math.abs(vs - 1) * 100)}% ${vs > 1 ? "faster" : "slower"} than`} your typical bursts in speed workouts.`
      : vs >= 0.99 ? `As fast as your strongest runs at ${(r.distance_m / unit).toFixed(1)} ${units} (your top 10%, hill-adjusted).`
      : `${Math.round((1 - vs) * 100)}% slower than your strongest runs at this distance (your top 10%, hill-adjusted).` +
      (r.stopCredit?.fraction >= 0.005 ? ` Your stops gave you some rest, so the pace counts ${(r.stopCredit.fraction * 100).toFixed(1)}% less.` : "") });
  factors.push({ key: "size", label: "Size", share: w.size, rating: sub(r.z.size),
    detail: `${(r.distance_m / unit).toFixed(1)} ${units} in ${Math.round(r.moving_s / 60)} min. Longer than ${ordinalPct(r.sizePct)} of your runs.` });
  // conditions the score can't fully account for, said plainly on the card
  const notes = [];
  const feels = r.weather?.feels_c ?? r.weather_c;
  if (isHot(r)) notes.push(`It was hot (feels like ${Math.round(feels * 9 / 5 + 32)}°F). Heat raises heart rate at any pace, so the heart factor likely understates this run.`);
  const dirt = Math.min(1, (r.dirt_m || 0) / Math.max(r.distance_m, 1));
  if (dirt >= 0.2) notes.push(`${Math.round(dirt * 100)}% on trails: credited about ${Math.round(TERRAIN_COST * dirt * 100)}% for uneven ground, on top of the hill adjustment. Very technical trails may deserve more.`);
  if (r.gain_m && r.distance_m && r.gain_m / (r.distance_m / 1609.344) >= 100 * 0.3048 * 1)
    notes.push(`${Math.round(r.gain_m * 3.281)} ft of climbing, already adjusted for in pace (grade-adjusted).`);
  if (r.certainty === "treadmill") notes.push("Treadmill: watch pace and distance indoors are often off, so this score is less certain and pulled toward the middle.");
  if (r.certainty === "manual") notes.push("Entered by hand (no activity file), so this score is less certain and pulled toward the middle.");
  if (r.certainty === "no heart rate") notes.push("No heart rate, so this score is less certain and pulled a little toward the middle.");
  if (r.surge) notes.push(`Speed work: ${r.bursts} fast bursts at ${fmtPace(unit / r.burstSpeed)}/${units}, scored on the bursts.`);
  if (r.prevGapDays >= 10) notes.push(`First run in ${Math.round(r.prevGapDays)} days. Heart rate and pace usually take a few runs to come back, so a lower score is expected.`);
  if (r.longestSoFar) notes.push("Your longest run so far.");
  const stops = stopSummary(r, h, unit, units);
  if (stops) notes.push(stops.text[0].toUpperCase() + stops.text.slice(1));
  const ranked = factors.filter(f => f.rating !== null).sort((a, b) => (b.rating - 50) * b.share - (a.rating - 50) * a.share);
  const top = ranked[0], low = ranked[ranked.length - 1];
  const headline = r.score >= 80 ? `Carried by ${top.label.toLowerCase()}.` : r.score <= 30 ? `Held back by ${low.label.toLowerCase()}.`
    : top.rating >= 65 ? `Solid run. ${top.label} stood out.` : "A typical run for you.";
  return { score: r.score, headline, factors, notes, stops: stops ? stops.stops.map(x => ({ at: Math.round(x.at), s: Math.round(x.s), kind: x.kind })) : [] };
}

// ---------- anchor to the athlete's own app's adjusted pace ----------
// When the export already has an adjusted pace for this run (Strava's GAP, learned from millions of runs'
// heart rates), scale our per-chunk adjusted paces so the run's hill effect matches it. Compared as a hill
// effect (adjusted / actual) so moving-time differences cancel. Clamped to +-25% so a bad value can't run wild.
// Garmin-only users (no reference) keep the learned curve.
export function anchorToReferenceGap(r) {
  const c = r.chunks;
  if (!r.gap_mps || !c?.length || !r.moving_s) return false;
  const oursEffect = c.reduce((t, x) => t + x.gd, 0) / c.reduce((t, x) => t + x.d, 0);   // adjusted / actual, ours
  const refEffect = r.gap_mps / (r.distance_m / r.moving_s);                             // adjusted / actual, Strava
  const k = Math.max(0.8, Math.min(1.25, refEffect / oursEffect));
  for (const x of c) { x.gd *= k; x.gap *= k; }
  r.gapAnchored = k;
  return true;
}
