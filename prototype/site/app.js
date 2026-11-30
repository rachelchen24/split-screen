// All-time Unwrapped: renders every section from window.WRAPPED_DATA (see tools/build_data.py).
// Everything is computed here in the browser, so any source that produces the same activity
// records (Garmin today, a Strava importer later) gets the same page.
(() => {
"use strict";
const D = window.WRAPPED_DATA;
const CITIES = window.CITIES || [];
const DAY = 864e5;

// ---------- activity types ----------
const RUN = new Set(["running", "treadmill_running", "track_running", "indoor_running", "trail_running", "virtual_run"]);
const INDOOR = new Set(["treadmill_running", "indoor_running"]);
const CAT = { walking: "Walk", strength_training: "Strength", elliptical: "Elliptical", stair_climbing: "Stairs",
  indoor_cycling: "Cycling", cycling: "Cycling" };
const ORDER = ["Run", "Walk", "Strength", "Elliptical", "Stairs", "Cycling", "Other"];
// categorical slots in fixed order (validated light-mode palette); Other folds to gray
const COLOR = { Run: "#257de0", Walk: "#f47230", Strength: "#00b894", Elliptical: "#f2a600", Stairs: "#ee7fac", Cycling: "#008a17", Other: "#a3a7b0" };
const INK_ON = c => (c === "Elliptical" ? "#0b0b0b" : "#ffffff");
const DIST_CATS = new Set(["Run", "Walk", "Cycling"]);

// ---------- helpers ----------
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const tip = (...lines) => esc(lines.join(" | "));
const sum = (xs, f = x => x) => xs.reduce((s, x) => s + f(x), 0);
const median = xs => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const pad = n => String(n).padStart(2, "0");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DOWL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const U = ts => new Date(ts);
const fmtDay = ts => { const d = U(ts); return `${MON[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`; };
const fmtMonth = ts => { const d = U(ts); return `${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const fmtWeek = w => {
  const a = U(w), b = U(w + 6 * DAY);
  if (a.getUTCFullYear() !== b.getUTCFullYear()) return `${fmtDay(w)} – ${fmtDay(w + 6 * DAY)}`;
  if (a.getUTCMonth() === b.getUTCMonth()) return `${MON[a.getUTCMonth()]} ${a.getUTCDate()} – ${b.getUTCDate()}, ${b.getUTCFullYear()}`;
  return `${MON[a.getUTCMonth()]} ${a.getUTCDate()} – ${MON[b.getUTCMonth()]} ${b.getUTCDate()}, ${b.getUTCFullYear()}`;
};
const pace = s => { s = Math.round(s); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
const hms = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`; };
const hm = s => { const t = Math.round(s / 60), h = Math.floor(t / 60); return h ? `${h}h ${pad(t % 60)}m` : `${t}m`; };
const num = (v, d = 0) => v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"];

// ---------- normalize ----------
// times are local wall-clock with no zone; read them as UTC everywhere so a day never shifts
const monday = ts => { const d = U(ts); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - (d.getUTCDay() + 6) % 7); };
const acts = D.activities.map(a => {
  const ts = Date.parse(a.t + "Z");
  const cat = RUN.has(a.type) ? "Run" : (CAT[a.type] || "Other");
  return { ...a, ts, end: ts + (a.el || a.s) * 1000, cat, wk: monday(ts),
    pace: cat === "Run" && a.mi > 0 ? a.s / a.mi : null, label: a.place || cat };
}).sort((a, b) => a.ts - b.ts);
const runs = acts.filter(a => a.cat === "Run" && a.mi > 0);
const byId = new Map(acts.map(a => [a.id, a]));
const FIRST = acts[0], LAST = acts[acts.length - 1];
const marathons = runs.filter(a => a.mi > 25.5);
const actLine = a => a.mi > .05 ? `${a.place ? a.place + " " : ""}${a.cat.toLowerCase()}: ${a.mi.toFixed(2)} mi · ${hm(a.s)}` : `${a.cat}: ${hm(a.s)}`;

// ---------- header ----------
$("span").textContent = `${fmtDay(FIRST.ts)} – ${fmtDay(LAST.ts)} · every activity on the watch`;
$("totals").innerHTML = [
  [num(sum(runs, a => a.mi)), "miles run"], [num(sum(acts, a => a.s) / 3600), "hours of activity"],
  [num(acts.length), "activities"], [num(runs.length), "runs"],
].map(([b, s]) => `<div><b>${b}</b><span>${s}</span></div>`).join("");

// ---------- SVG: Mon–Sun columns, stacked by activity type ----------
function dayColumns(w, valueOf, unit, step) {
  const W = 680, H = 250, PL = 40, PR = 10, PT = 24, PB = 40, cw = (W - PL - PR) / 7, bw = 26;
  const per = [...Array(7)].map((_, i) => {
    const d = w + i * DAY, da = acts.filter(a => a.ts >= d && a.ts < d + DAY);
    const segs = ORDER.map(c => { const xs = da.filter(a => a.cat === c); return [c, sum(xs, valueOf), xs]; }).filter(s => s[1] > 0);
    return { d, segs, total: sum(segs, s => s[1]) };
  });
  const ymax = Math.max(step, Math.ceil(Math.max(...per.map(p => p.total)) / step) * step);
  const ys = v => H - PB - v / ymax * (H - PT - PB);
  const g = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(unit)} by day, ${esc(fmtWeek(w))}">`];
  for (let t = 0; t <= ymax + 1e-9; t += step)
    g.push(`<line x1="${PL}" x2="${W - PR}" y1="${ys(t)}" y2="${ys(t)}" class="${t ? "grid" : "base"}"/><text x="${PL - 8}" y="${ys(t) + 4}" class="tick" text-anchor="end">${t}</text>`);
  per.forEach((p, i) => {
    const cx = PL + cw * (i + .5), d = U(p.d);
    g.push(`<text x="${cx}" y="${H - PB + 18}" class="tick" text-anchor="middle">${DOW[d.getUTCDay()]}</text><text x="${cx}" y="${H - PB + 33}" class="tick sm" text-anchor="middle">${MON[d.getUTCMonth()]} ${d.getUTCDate()}</text>`);
    let y0 = ys(0);
    p.segs.forEach(([c, v, xs], j) => {
      const gap = j ? 2 : 0, y = y0 - (ys(0) - ys(v)), top = j === p.segs.length - 1;
      const h = Math.max(y0 - gap - y, .8), r = top ? Math.min(4, h / 2) : 0, x0 = cx - bw / 2, x1 = cx + bw / 2, yb = y0 - gap;
      const path = `M${x0},${yb} V${y + r} Q${x0},${y} ${x0 + r},${y} H${x1 - r} Q${x1},${y} ${x1},${y + r} V${yb} Z`;
      g.push(`<path d="${path}" fill="${COLOR[c]}" class="mark" tabindex="0" data-tip="${tip(`${DOW[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${d.getUTCDate()}`, `${c}: ${v.toFixed(1)} ${unit}`, ...xs.map(actLine))}"/>`);
      y0 = y;
    });
    if (p.total) g.push(`<text x="${cx}" y="${ys(p.total) - 7}" class="val" text-anchor="middle">${p.total.toFixed(1)}</text>`);
  });
  return g.join("") + "</svg>";
}

function segBar(parts, total, thin = false) {
  return `<div class="segbar${thin ? " thin" : ""}" role="img" aria-label="${esc(parts.map(([c, s]) => `${c} ${hm(s)}`).join(", "))}">` +
    parts.map(([c, s]) => {
      const pct = s / total * 100;
      return `<span style="flex:${s.toFixed(0)};background:${COLOR[c]};color:${INK_ON(c)}" tabindex="0" data-tip="${tip(c, hm(s), `${pct.toFixed(1)}% of the week`)}">${!thin && pct >= 7 ? pct.toFixed(0) + "%" : ""}</span>`;
    }).join("") + "</div>";
}
const legendRow = cats => `<ul class="legend-row">${cats.map(c => `<li><i class="sw" style="background:${COLOR[c]}"></i>${c}</li>`).join("")}</ul>`;

// ---------- weekly records ----------
const wkMi = new Map(), wkS = new Map();
for (const a of acts) {
  if (a.cat === "Run") wkMi.set(a.wk, (wkMi.get(a.wk) || 0) + a.mi);
  wkS.set(a.wk, (wkS.get(a.wk) || 0) + a.s);
}
const top3 = m => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
const weekActs = w => acts.filter(a => a.wk === w);
function context(w) {
  const m = marathons.find(x => x.wk >= w);
  if (!m) return "";
  const n = Math.round((m.wk - w) / (7 * DAY));
  if (n === 0) return `Marathon week (${fmtDay(m.ts)}).`;
  return n <= 8 ? `${WORDS[n]} week${n > 1 ? "s" : ""} before the marathon on ${MON[U(m.ts).getUTCMonth()]} ${U(m.ts).getUTCDate()}.` : "";
}
function runWeek(w) {
  const rs = weekActs(w).filter(a => a.cat === "Run");
  const long = rs.reduce((b, a) => (a.mi > b.mi ? a : b), rs[0]);
  return { rs, long, days: new Set(rs.map(a => a.t.slice(0, 10))).size, secs: sum(rs, a => a.s), miles: sum(rs, a => a.mi) };
}

(() => {
  const [[w, mi], ...rest] = top3(wkMi);
  const r = runWeek(w);
  const other = {};
  weekActs(w).filter(a => a.cat !== "Run").forEach(a => { other[a.cat] = (other[a.cat] || 0) + a.s; });
  const otherTxt = Object.keys(other).length ? ` Plus ${Object.entries(other).map(([c, s]) => `${hm(s)} ${c.toLowerCase()}`).join(", ")}.` : "";
  $("mileage-week").innerHTML = `
    <div class="head"><div>
      <div class="eyebrow">Biggest mileage week</div><h2>${fmtWeek(w)}</h2>
      <p class="sub">${context(w)}</p>
    </div><div class="big">${mi.toFixed(1)}<small>mi</small></div></div>
    <div class="facts">
      <div><b>${r.days} days</b><span>with a run</span></div>
      <div><b>${r.long.mi.toFixed(1)} mi</b><span>long run, ${DOWL[U(r.long.ts).getUTCDay()]}</span></div>
      <div><b>${hm(r.secs)}</b><span>running time</span></div>
      <div><b>${pace(r.secs / r.miles)}/mi</b><span>average pace</span></div>
    </div>
    <div class="chart">${dayColumns(w, a => (a.cat === "Run" ? a.mi : 0), "mi", 5)}</div>
    <p class="note">Running miles each day. Hover a column to see that day's runs.${otherTxt}</p>
    <ol class="podium" aria-label="Runner-up weeks">${rest.map(([w2, m2], i) => {
      const r2 = runWeek(w2);
      return `<li><span class="rk">${i + 2}</span><span class="wk">${fmtWeek(w2)}</span><span class="amt">${m2.toFixed(1)}<small>mi</small></span>
        <span class="det">${r2.days} days with a run · long run ${r2.long.mi.toFixed(1)} mi · ${hm(r2.secs)} running · ${pace(r2.secs / r2.miles)}/mi${context(w2) ? " · " + context(w2) : ""}</span></li>`;
    }).join("")}</ol>`;
})();

(() => {
  const [[w, secs], ...rest] = top3(wkS);
  const breakdown = wk => {
    const by = {};
    weekActs(wk).forEach(a => { (by[a.cat] ||= { s: 0, mi: 0, n: 0 }); by[a.cat].s += a.s; by[a.cat].mi += a.mi; by[a.cat].n++; });
    return ORDER.filter(c => by[c]).map(c => [c, by[c]]);
  };
  const b = breakdown(w);
  const totalMi = sum(b.filter(([c]) => DIST_CATS.has(c)), ([, v]) => v.mi);
  const rows = b.map(([c, v]) => `<tr><td><i class="sw" style="background:${COLOR[c]}"></i>${c}</td><td class="n">${v.n}</td>
    <td class="n">${DIST_CATS.has(c) && v.mi > .05 ? v.mi.toFixed(1) + " mi" : "—"}</td><td class="n">${hm(v.s)}</td></tr>`).join("");
  $("time-week").innerHTML = `
    <div class="head"><div>
      <div class="eyebrow">Most time in a week</div><h2>${fmtWeek(w)}</h2>
      <p class="sub">${num(totalMi, 1)} miles on foot across ${weekActs(w).length} activities.</p>
    </div><div class="big">${(secs / 3600).toFixed(1)}<small>hours</small></div></div>
    ${segBar(b.map(([c, v]) => [c, v.s]), secs)}
    ${legendRow(b.map(([c]) => c))}
    <div class="chart">${dayColumns(w, a => a.s / 3600, "h", 1)}</div>
    <p class="note">Hours each day, stacked by activity type.</p>
    <div class="scroll" style="margin-top:16px"><table>
      <tr><th>Type</th><th class="n">Sessions</th><th class="n">Distance</th><th class="n">Time</th></tr>${rows}
      <tr class="total"><td>Total</td><td class="n">${sum(b, ([, v]) => v.n)}</td><td class="n">${totalMi.toFixed(1)} mi</td><td class="n">${hm(secs)}</td></tr>
    </table></div>
    <ol class="podium" aria-label="Runner-up weeks">${rest.map(([w2, s2], i) => {
      const b2 = breakdown(w2);
      return `<li><span class="rk">${i + 2}</span><span class="wk">${fmtWeek(w2)}</span><span class="amt">${(s2 / 3600).toFixed(1)}<small>hours</small></span>
        ${segBar(b2.map(([c, v]) => [c, v.s]), s2, true)}
        <span class="det">${b2.map(([c, v]) => `${hm(v.s)} ${c.toLowerCase()}${DIST_CATS.has(c) && v.mi > .05 ? ` (${v.mi.toFixed(1)} mi)` : ""}`).join(" · ")}</span></li>`;
    }).join("")}</ol>`;
})();

// ---------- activity mix ----------
(() => {
  const by = Object.fromEntries(ORDER.map(c => [c, { s: 0, n: 0 }]));
  acts.forEach(a => { by[a.cat].s += a.s; by[a.cat].n++; });
  const otherTypes = [...new Set(acts.filter(a => a.cat === "Other").map(a => a.type.replace(/_/g, " ")))].sort();
  $("mix-sub").textContent = `Every activity since ${fmtMonth(FIRST.ts)}.` + (otherTypes.length ? ` "Other" is ${otherTypes.join(", ")}.` : "");
  function donut(key, fmt, title) {
    const vals = ORDER.map(c => [c, by[c][key]]).filter(v => v[1] > 0), tot = sum(vals, v => v[1]);
    const R = 120, r = 78, cx = 130, cy = 130, gap = 2 / ((R + r) / 2);
    const p = (rad, ang) => `${(cx + rad * Math.cos(ang)).toFixed(2)},${(cy + rad * Math.sin(ang)).toFixed(2)}`;
    let a0 = -Math.PI / 2;
    const g = [`<svg viewBox="0 0 260 260" class="donut" role="img" aria-label="${esc(title)}">`];
    for (const [c, v] of vals) {
      const sweep = v / tot * 2 * Math.PI, s0 = a0 + gap / 2, s1 = Math.max(a0 + sweep - gap / 2, s0 + .004), large = s1 - s0 > Math.PI ? 1 : 0;
      g.push(`<path d="M${p(R, s0)} A${R},${R} 0 ${large} 1 ${p(R, s1)} L${p(r, s1)} A${r},${r} 0 ${large} 0 ${p(r, s0)} Z" fill="${COLOR[c]}" class="mark" tabindex="0" data-tip="${tip(c, fmt(v), (v / tot * 100).toFixed(1) + "%")}"/>`);
      if (v / tot >= .07) { const m = a0 + sweep / 2; g.push(`<text x="${cx + (R + r) / 2 * Math.cos(m)}" y="${cy + (R + r) / 2 * Math.sin(m) + 4}" class="inlbl" text-anchor="middle" style="fill:${INK_ON(c)}">${Math.round(v / tot * 100)}%</text>`); }
      a0 += sweep;
    }
    const [big, ...rest] = fmt(tot).split(" ");
    g.push(`<text x="${cx}" y="${cy + 2}" class="dc-big" text-anchor="middle">${big}</text><text x="${cx}" y="${cy + 22}" class="dc-sm" text-anchor="middle">${rest.join(" ")}</text></svg>`);
    const legend = vals.map(([c, v]) => `<li><i class="sw" style="background:${COLOR[c]}"></i><span>${c}</span><span>${fmt(v)}</span><span class="lp">${(v / tot * 100).toFixed(1)}%</span></li>`).join("");
    return g.join("") + `<ul class="legend">${legend}</ul>`;
  }
  $("mix-body").innerHTML =
    `<div class="pie" data-view="time">${donut("s", v => `${num(v / 3600)} hours`, "Share of time by activity type")}</div>` +
    `<div class="pie" data-view="count" hidden>${donut("n", v => `${num(v)} activities`, "Share of activities by type")}</div>`;
  document.querySelectorAll("#mix .seg button").forEach(btn => btn.addEventListener("click", () => {
    document.querySelectorAll("#mix .seg button").forEach(b => b.setAttribute("aria-pressed", String(b === btn)));
    document.querySelectorAll("#mix-body [data-view]").forEach(v => { v.hidden = v.dataset.view !== btn.dataset.show; });
  }));
})();

// ---------- treadmill vs outdoor ----------
(() => {
  const ind = runs.filter(a => INDOOR.has(a.type)), out = runs.filter(a => !INDOOR.has(a.type));
  const mi = xs => sum(xs, a => a.mi), share = mi(out) / mi(runs);
  const longest = ind.reduce((b, a) => (!b || a.mi > b.mi ? a : b), null);
  $("indoor").innerHTML = `
    <div class="eyebrow">Treadmill vs outdoor</div>
    <h2>${share >= .5 ? `${Math.round(share * 100)}% of miles outside` : `${Math.round((1 - share) * 100)}% of miles on the treadmill`}</h2>
    <div class="pair">
      <div><b>${num(mi(out))}</b><span>outdoor miles</span><span>${num(out.length)} runs · ${hm(sum(out, a => a.s))}</span></div>
      <div><b>${num(mi(ind))}</b><span>treadmill miles</span><span>${num(ind.length)} runs · ${hm(sum(ind, a => a.s))}</span></div>
    </div>
    <div class="segbar thin" style="margin-top:14px" role="img" aria-label="Outdoor ${num(mi(out))} miles, treadmill ${num(mi(ind))} miles">
      <span style="flex:${mi(out).toFixed(0)};background:${COLOR.Run}" tabindex="0" data-tip="${tip("Outdoor", num(mi(out)) + " mi", (share * 100).toFixed(1) + "%")}"></span>
      <span style="flex:${Math.max(mi(ind), .5).toFixed(1)};background:${COLOR.Other}" tabindex="0" data-tip="${tip("Treadmill", num(mi(ind)) + " mi", ((1 - share) * 100).toFixed(1) + "%")}"></span>
    </div>
    ${legendRow(["Run", "Other"]).replace(">Run<", ">Outdoor<").replace(">Other<", ">Treadmill<")}
    ${longest ? `<p class="note">Longest treadmill run: ${longest.mi.toFixed(2)} mi in ${hms(longest.s)} on ${fmtDay(longest.ts)}.</p>` : ""}`;
})();

// ---------- longest breaks ----------
(() => {
  function longestGap(xs) {
    let best = null, lastEnd = xs[0].end, prev = xs[0];
    for (const a of xs.slice(1)) {
      const g = a.ts - lastEnd;
      if (!best || g > best.g) best = { g, prev, next: a };
      if (a.end > lastEnd) { lastEnd = a.end; prev = a; }
    }
    return best;
  }
  const block = (label, x) => {
    const days = x.g / DAY;
    return `<div class="gap"><b class="n">${days >= 2 ? num(days, 1) : num(x.g / 36e5, 1)}</b> <span class="dim">${days >= 2 ? "days" : "hours"}</span>
      <div class="lbl">${label}</div>
      <div class="det">${esc(actLine(x.prev).split(":")[0])} on ${fmtDay(x.prev.ts)}, then ${esc(actLine(x.next).split(":")[0])} on ${fmtDay(x.next.ts)}</div></div>`;
  };
  $("gaps").innerHTML = `<div class="eyebrow">Longest breaks</div><h2>Time off</h2>
    ${block("Between any two activities", longestGap(acts))}${block("Between runs", longestGap(runs))}`;
})();

// ---------- fastest runs ----------
const runRow = (a, i, extra = "") => `<tr><td class="rk">${i + 1}</td><td><b>${fmtDay(a.ts)}</b><span class="pl">${esc(a.label)}</span></td>
  <td class="n">${a.mi.toFixed(2)}</td><td class="n">${hms(a.s)}</td><td class="n"><b>${pace(a.pace)}</b></td><td class="n">${a.hr ? Math.round(a.hr) : "—"}</td>${extra}</tr>`;
(() => {
  // continuous efforts only: interval sessions pause the timer between reps, so their pace counts only the fast parts
  const cont = runs.filter(a => a.el && a.s / a.el >= .85);
  const fast = cont.filter(a => a.mi >= 3.1).sort((a, b) => a.pace - b.pace).slice(0, 6);
  const bands = [[3.1, 6.2, "5K to 10K", true], [6.2, 13.1, "10K to half", true], [13.1, 26.1, "Half to marathon", false], [26.1, 1e9, "Marathon", false]]
    .map(([lo, hi, l, needCont]) => [l, (needCont ? cont : runs).filter(a => a.mi >= lo && a.mi < hi).sort((a, b) => a.pace - b.pace)[0]])
    .filter(([, a]) => a);
  $("fastest").innerHTML = `
    <div class="head"><div><div class="eyebrow">Fastest runs</div><h2>Quickest average pace, 5K and up</h2>
    <p class="sub">Continuous runs only. Interval sessions where the watch was paused between reps are left out, because their pace counts only the fast parts.</p></div></div>
    <div class="bands">${bands.map(([l, a]) => `<div><span>${l}</span><b>${pace(a.pace)}/mi</b><span>${a.mi.toFixed(2)} mi in ${hms(a.s)} · ${fmtDay(a.ts)}</span></div>`).join("")}</div>
    <div class="scroll"><table><tr><th></th><th>Run</th><th class="n">Miles</th><th class="n">Time</th><th class="n">Pace</th><th class="n">Avg HR</th></tr>
    ${fast.map((a, i) => runRow(a, i)).join("")}</table></div>`;
})();

// ---------- lowest heart rate ----------
(() => {
  const LOW_MI = 4, SLOW = 12 * 60;
  const pool = runs.filter(a => a.mi >= LOW_MI && a.hr && a.pace < SLOW);
  if (!pool.length) { $("lowhr").hidden = true; return; }
  const typical = median(pool.map(a => a.hr));
  const low = [...pool].sort((a, b) => a.hr - b.hr || a.pace - b.pace).slice(0, 6), lowIds = new Set(low.map(a => a.id));
  const W = 680, H = 320, PL = 46, PR = 14, PT = 16, PB = 42, x0 = 7 * 60, x1 = 12 * 60;
  const hrs = pool.map(a => a.hr), y0 = Math.floor(Math.min(...hrs) / 10) * 10, y1 = Math.ceil(Math.max(...hrs) / 10) * 10;
  const xs = s => PL + (Math.min(Math.max(s, x0), x1) - x0) / (x1 - x0) * (W - PL - PR), ys = v => H - PB - (v - y0) / (y1 - y0) * (H - PT - PB);
  const g = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Average heart rate against pace for runs of ${LOW_MI}+ miles">`];
  for (let v = y0; v <= y1; v += 10) g.push(`<line x1="${PL}" x2="${W - PR}" y1="${ys(v)}" y2="${ys(v)}" class="grid"/><text x="${PL - 8}" y="${ys(v) + 4}" class="tick" text-anchor="end">${v}</text>`);
  for (let m = 7; m <= 12; m++) g.push(`<text x="${xs(m * 60)}" y="${H - PB + 18}" class="tick" text-anchor="middle">${m}:00</text>`);
  g.push(`<text x="${(PL + W - PR) / 2}" y="${H - 4}" class="tick" text-anchor="middle">pace per mile (faster ←)</text><text x="${PL}" y="${PT - 4}" class="tick">avg bpm</text>`);
  g.push(`<line x1="${PL}" x2="${W - PR}" y1="${ys(typical)}" y2="${ys(typical)}" class="median"/><text x="${W - PR}" y="${ys(typical) - 6}" class="tick halo" text-anchor="end">typical: ${Math.round(typical)} bpm</text>`);
  for (const hl of [false, true]) for (const a of pool) if (lowIds.has(a.id) === hl)
    g.push(`<circle cx="${xs(a.pace)}" cy="${ys(a.hr)}" r="${hl ? 6 : 4.5}" class="dot${hl ? " hl" : ""}" tabindex="0" data-tip="${tip(fmtDay(a.ts), `${a.label} · ${a.mi.toFixed(2)} mi`, `${pace(a.pace)}/mi · ${Math.round(a.hr)} bpm`)}"/>`);
  g.push("</svg>");
  $("lowhr").innerHTML = `
    <div class="head"><div><div class="eyebrow">Lowest heart rate</div><h2>Real runs, easy heart</h2>
    <p class="sub">Runs of ${LOW_MI}+ miles at a running pace (faster than 12:00/mi), sorted by average heart rate. Your typical run of that length averages ${Math.round(typical)} bpm.</p></div>
    <div class="big">${Math.round(low[0].hr)}<small>bpm</small></div></div>
    <div class="scroll"><table><tr><th></th><th>Run</th><th class="n">Miles</th><th class="n">Time</th><th class="n">Pace</th><th class="n">Avg HR</th><th class="n">vs typical</th></tr>
    ${low.map((a, i) => runRow(a, i, `<td class="n dim">${a.hr - typical > 0 ? "+" : ""}${Math.round(a.hr - typical)}</td>`)).join("")}</table></div>
    <div class="chart" style="margin-top:22px">${g.join("")}</div>
    <p class="note">All ${pool.length} runs of ${LOW_MI}+ miles. Blue dots are the six in the table. Lower and further left means an easier heart at a quicker pace.</p>`;
})();

// ---------- same-route comparisons ----------
function shapeSvg(shape, cls = "") {
  const xs = shape.map(p => p[0]), ys = shape.map(p => p[1]);
  const w = Math.max(...xs) - Math.min(...xs) || 1, h = Math.max(...ys) - Math.min(...ys) || 1, s = Math.max(w, h), pad = s * .08;
  const vb = `${Math.min(...xs) - pad - (s - w) / 2} ${-Math.max(...ys) - pad - (s - h) / 2} ${s + 2 * pad} ${s + 2 * pad}`;
  return `<svg viewBox="${vb}" class="${cls}" aria-hidden="true"><polyline points="${shape.map(([x, y]) => `${x},${-y}`).join(" ")}" class="route-line" vector-effect="non-scaling-stroke"/></svg>`;
}
function timeChart(pts, { step, fmt, invert, label, yname }) {
  const W = 680, H = 200, PL = 48, PR = 14, PT = 18, PB = 28;
  const t0 = Math.min(...pts.map(p => p.x)), t1 = Math.max(...pts.map(p => p.x)), span = Math.max(t1 - t0, DAY * 30), padT = span * .04;
  const lo = Math.floor(Math.min(...pts.map(p => p.y)) / step) * step, hi = Math.ceil(Math.max(...pts.map(p => p.y)) / step) * step || lo + step;
  const xs = t => PL + (t - (t0 - padT)) / (span + 2 * padT) * (W - PL - PR);
  const ys = v => { const f = (v - lo) / ((hi - lo) || step); return PT + (invert ? f : 1 - f) * (H - PT - PB); };
  const g = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">`];
  const nT = Math.min(5, Math.round((hi - lo) / step) + 1), tStep = Math.max(step, Math.ceil((hi - lo) / (nT - 1 || 1) / step) * step);
  for (let v = lo; v <= hi + 1e-9; v += tStep) g.push(`<line x1="${PL}" x2="${W - PR}" y1="${ys(v)}" y2="${ys(v)}" class="grid"/><text x="${PL - 8}" y="${ys(v) + 4}" class="tick" text-anchor="end">${fmt(v)}</text>`);
  for (let i = 0; i < 4; i++) { const t = t0 + (t1 - t0) * i / 3; g.push(`<text x="${xs(t)}" y="${H - 6}" class="tick" text-anchor="${i === 0 ? "start" : i === 3 ? "end" : "middle"}">${fmtMonth(t)}</text>`); }
  g.push(`<text x="${PL}" y="${PT - 6}" class="tick">${esc(yname)}</text>`);
  if (pts.length >= 3) {   // least-squares trend
    const mx = sum(pts, p => p.x) / pts.length, my = sum(pts, p => p.y) / pts.length;
    const k = sum(pts, p => (p.x - mx) * (p.y - my)) / (sum(pts, p => (p.x - mx) ** 2) || 1);
    g.push(`<line x1="${xs(t0)}" x2="${xs(t1)}" y1="${ys(my + k * (t0 - mx))}" y2="${ys(my + k * (t1 - mx))}" class="trend"/>`);
  }
  for (const p of pts) g.push(`<circle cx="${xs(p.x)}" cy="${ys(p.y)}" r="5" class="dot on" tabindex="0" data-tip="${p.tip}"/>`);
  return g.join("") + "</svg>";
}
(() => {
  const routes = (D.routes || []).map(r => ({ ...r, members: r.runs.map(id => byId.get(id)).filter(Boolean) })).filter(r => r.members.length >= 3);
  if (!routes.length) { $("routes").hidden = true; return; }
  const SHOW = 12;
  const title = r => `${r.mi.toFixed(1)} mi ${r.kind}`;
  $("routes").innerHTML = `
    <div class="head"><div><div class="eyebrow">Same route, over time</div><h2>Your regular routes</h2>
    <p class="sub">Runs that followed the same path, found from the GPS tracks. A run cut short still counts if it stayed on the route for at least 60% of it. Pick a route to see how pace and heart rate changed.</p></div></div>
    <div class="picks" id="picks">${routes.map((r, i) => `<button type="button" class="pick" id="route-${i}" data-i="${i}" aria-pressed="${i === 0}"${i >= SHOW ? " hidden" : ""}>
      ${shapeSvg(r.shape)}<b>${title(r)}</b><span>${esc(r.name)} · ${r.members.length} runs</span></button>`).join("")}</div>
    ${routes.length > SHOW ? `<button type="button" class="more" id="more-routes">Show all ${routes.length} routes</button>` : ""}
    <div id="rdetail"></div>`;
  function show(i) {
    const r = routes[i], m = r.members, withHr = m.filter(a => a.hr);
    const k = Math.floor(m.length / 2), early = m.slice(0, k), late = m.slice(m.length - k);
    const ep = median(early.map(a => a.pace)), lp = median(late.map(a => a.pace));
    const eh = early.filter(a => a.hr), lh = late.filter(a => a.hr);
    const dp = Math.round(ep - lp);
    const hrTile = eh.length && lh.length ? (() => { const e = median(eh.map(a => a.hr)), l = median(lh.map(a => a.hr)), d = Math.round(e - l);
      return `<div><b>${Math.round(e)} → ${Math.round(l)} bpm</b><span class="${d > 0 ? "good" : ""}">${d > 0 ? `${d} bpm lower` : d < 0 ? `${-d} bpm higher` : "no change"}</span></div>`; })() : "";
    const gain = median(m.filter(a => a.gain != null).map(a => a.gain) || [0]);
    const tipFor = a => tip(fmtDay(a.ts), `${a.mi.toFixed(2)} mi · ${pace(a.pace)}/mi`, a.hr ? `${Math.round(a.hr)} bpm` : "no heart rate");
    $("rdetail").innerHTML = `<div class="rdetail">
      <div><div class="rshape">${shapeSvg(r.shape)}</div>
        <p class="note">${esc(r.name)} · ${title(r)}${isFinite(gain) ? ` · about ${num(gain)} ft of climbing` : ""}. The first and last 300 m are left off the drawing.</p></div>
      <div style="min-width:0">
        <h3>Earliest ${k} runs vs latest ${k} (medians)</h3>
        <div class="verdict">
          <div><b>${pace(ep)} → ${pace(lp)}</b><span class="${dp > 0 ? "good" : ""}">${dp > 0 ? `${dp} s/mi faster` : dp < 0 ? `${-dp} s/mi slower` : "same pace"}</span></div>
          ${hrTile}
          <div><b>${m.length} runs</b><span>${fmtMonth(m[0].ts)} – ${fmtMonth(m[m.length - 1].ts)}</span></div>
        </div>
        <div class="chart" style="margin-top:14px">${timeChart(m.map(a => ({ x: a.ts, y: a.pace, tip: tipFor(a) })), { step: 30, fmt: pace, invert: true, label: "Pace on this route over time", yname: "pace /mi (faster ↑)" })}</div>
        ${withHr.length ? `<div class="chart">${timeChart(withHr.map(a => ({ x: a.ts, y: a.hr, tip: tipFor(a) })), { step: 5, fmt: v => v, invert: false, label: "Average heart rate on this route over time", yname: "avg bpm" })}</div>` : ""}
        <p class="note">Each dot is one run. The gray line is the trend.</p>
      </div></div>
      <div class="scroll" style="margin-top:14px"><table><tr><th>Date</th><th class="n">Miles</th><th class="n">Time</th><th class="n">Pace</th><th class="n">Avg HR</th><th class="n">Climb</th></tr>
      ${[...m].reverse().map(a => `<tr><td>${fmtDay(a.ts)}</td><td class="n">${a.mi.toFixed(2)}</td><td class="n">${hms(a.s)}</td><td class="n"><b>${pace(a.pace)}</b></td><td class="n">${a.hr ? Math.round(a.hr) : "—"}</td><td class="n">${a.gain != null ? num(a.gain) + " ft" : "—"}</td></tr>`).join("")}</table></div>`;
  }
  $("picks").addEventListener("click", e => {
    const b = e.target.closest(".pick"); if (!b) return;
    document.querySelectorAll(".pick").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    show(+b.dataset.i);
  });
  const more = $("more-routes");
  if (more) more.addEventListener("click", () => { document.querySelectorAll(".pick").forEach(x => { x.hidden = false; }); more.remove(); });
  show(0);
})();

// ---------- distance covered + map ----------
(() => {
  const R_MI = 3958.8, rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
  const dist = (a, b) => { const [la1, lo1, la2, lo2] = [a[0], a[1], b[0], b[1]].map(rad);
    const h = Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin((lo2 - lo1) / 2) ** 2; return 2 * R_MI * Math.asin(Math.sqrt(h)); };
  function arc(a, b, n = 64) {      // great-circle points, longitudes unwrapped so the line never jumps across the map
    const [la1, lo1, la2, lo2] = [a[0], a[1], b[0], b[1]].map(rad);
    const d = 2 * Math.asin(Math.sqrt(Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin((lo2 - lo1) / 2) ** 2));
    const out = [];
    for (let i = 0; i <= n; i++) {
      const f = i / n, A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
      const x = A * Math.cos(la1) * Math.cos(lo1) + B * Math.cos(la2) * Math.cos(lo2), y = A * Math.cos(la1) * Math.sin(lo1) + B * Math.cos(la2) * Math.sin(lo2), z = A * Math.sin(la1) + B * Math.sin(la2);
      let lon = deg(Math.atan2(y, x));
      if (out.length) { const p = out[out.length - 1][1]; while (lon - p > 180) lon -= 360; while (lon - p < -180) lon += 360; }
      out.push([deg(Math.atan2(z, Math.hypot(x, y))), lon]);
    }
    return out;
  }
  const end = (() => { const d = U(LAST.ts); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); })();
  const RANGES = [["1 month", 1], ["3 months", 3], ["6 months", 6], ["1 year", 12], ["All time", 0]];
  $("ranges").innerHTML = RANGES.map(([l, n], i) => `<button type="button" id="range-${n || "all"}" data-n="${n}" aria-pressed="${i === 1}">${l}</button>`).join("");

  let map = null, layer = null;
  if (window.L) {
    map = L.map("map", { scrollWheelZoom: false, worldCopyJump: true, attributionControl: true });
    // Esri's light gray canvas needs no API key and works from a local file as well as a hosted site
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 16, attribution: "Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors",
    }).addTo(map);
    layer = L.layerGroup().addTo(map);
  } else {
    $("map").innerHTML = `<div class="mapfail">The map needs an internet connection. The distance comparison above still works.</div>`;
  }

  function render(n) {
    const d = U(end - DAY);
    const start = n ? Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - n, d.getUTCDate() + 1) : FIRST.ts;
    const rs = runs.filter(a => a.ts >= start && a.ts < end);
    const miles = sum(rs, a => a.mi);
    $("dist-title").textContent = n ? `The last ${RANGES.find(r => r[1] === n)[0]}` : "All time";
    $("dist-sub").textContent = `${fmtDay(Math.max(start, FIRST.ts))} – ${fmtDay(LAST.ts)}, counting back from the last activity on the watch.`;
    $("dist-big").innerHTML = `${num(miles, miles < 100 ? 1 : 0)}<small>mi</small>`;
    const long = rs.reduce((b, a) => (!b || a.mi > b.mi ? a : b), null);
    const weeks = Math.max(1, (end - Math.max(start, FIRST.ts)) / (7 * DAY));
    $("dist-facts").innerHTML = `<div><b>${num(rs.length)}</b><span>runs</span></div><div><b>${hm(sum(rs, a => a.s))}</b><span>running time</span></div>
      <div><b>${num(miles / weeks, 1)} mi</b><span>per week on average</span></div><div><b>${long ? long.mi.toFixed(1) + " mi" : "—"}</b><span>longest run</span></div>`;

    // where these runs usually started (city-level), snapped to the nearest listed city
    const counts = new Map();
    rs.filter(a => a.ll).forEach(a => { const k = a.ll.join(","); counts.set(k, (counts.get(k) || 0) + 1); });
    const home = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (!rs.length || !home || !CITIES.length) { $("dist-compare").textContent = rs.length ? "" : "No runs in this window."; if (layer) layer.clearLayers(); return; }
    const hll = home[0].split(",").map(Number);
    const origin = CITIES.reduce((b, c) => (dist(hll, [c[1], c[2]]) < dist(hll, [b[1], b[2]]) ? c : b));
    const cands = CITIES.filter(c => c !== origin && dist([origin[1], origin[2]], [c[1], c[2]]) > 15);
    const dest = cands.reduce((b, c) => (Math.abs(Math.log(dist([origin[1], origin[2]], [c[1], c[2]]) / miles)) < Math.abs(Math.log(dist([origin[1], origin[2]], [b[1], b[2]]) / miles)) ? c : b));
    const dd = dist([origin[1], origin[2]], [dest[1], dest[2]]), ratio = miles / dd;
    const pair = `<b>${esc(origin[0])} to ${esc(dest[0])}</b> (${num(dd)} mi in a straight line)`;
    $("dist-compare").innerHTML = Math.abs(ratio - 1) <= .1 ? `That's about the distance from ${pair}.`
      : ratio > 1 ? `That's farther than ${pair}.` : `That's ${Math.round(ratio * 100)}% of the way from ${pair}.`;
    if (map) {
      layer.clearLayers();
      const line = arc([origin[1], origin[2]], [dest[1], dest[2]]);
      L.polyline(line, { color: "#257de0", weight: 3, opacity: .9 }).addTo(layer);
      const a = line[0], b = line[line.length - 1];
      L.circleMarker(a, { radius: 6, color: "#ffffff", weight: 2, fillColor: "#13161c", fillOpacity: 1 }).bindTooltip(esc(origin[0]), { permanent: true, direction: "left", className: "pin-label", offset: [-8, 0] }).addTo(layer);
      L.circleMarker(b, { radius: 6, color: "#ffffff", weight: 2, fillColor: "#257de0", fillOpacity: 1 }).bindTooltip(esc(dest[0]), { permanent: true, direction: "right", className: "pin-label", offset: [8, 0] }).addTo(layer);
      map.fitBounds(L.latLngBounds(line), { padding: [60, 60], maxZoom: 9 });
    }
  }
  $("ranges").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    $("ranges").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    render(+b.dataset.n);
  });
  render(3);
})();

// ---------- footer ----------
$("foot").textContent = `Built from the ${D.source}. Distances and times are what the watch recorded; workouts saved as separate warm-up, interval, and cool-down activities count separately. ` +
  `Map distances are straight lines between cities. No exact locations are stored: start points are rounded to about 11 km, and route drawings leave off their first and last 300 m.`;

// ---------- tooltips (one handler for every chart) ----------
const tipEl = $("tip");
function showTip(el, x, y) {
  tipEl.innerHTML = "";
  el.dataset.tip.split(" | ").forEach((p, i) => { const n = document.createElement(i ? "div" : "b"); n.textContent = p; tipEl.appendChild(n); });
  tipEl.hidden = false;
  const r = tipEl.getBoundingClientRect();
  let left = x + 14, top = y + 14;
  if (left + r.width > innerWidth - 8) left = x - r.width - 14;
  if (top + r.height > innerHeight - 8) top = y - r.height - 14;
  tipEl.style.left = Math.max(8, left) + "px"; tipEl.style.top = Math.max(8, top) + "px";
}
document.addEventListener("pointermove", e => { const el = e.target.closest && e.target.closest("[data-tip]"); if (el) showTip(el, e.clientX, e.clientY); else tipEl.hidden = true; });
document.addEventListener("focusin", e => { const el = e.target.closest("[data-tip]"); if (el) { const b = el.getBoundingClientRect(); showTip(el, b.right, b.top); } });
document.addEventListener("focusout", () => { tipEl.hidden = true; });
})();
