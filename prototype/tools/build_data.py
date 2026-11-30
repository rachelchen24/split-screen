"""Garmin Connect export -> site/data.js

usage: py tools/build_data.py <export root containing DI_CONNECT> [site/data.js]

Writes one normalized record per activity, plus repeated routes found from the GPS tracks.
The site does every other calculation in the browser, so a future Strava importer only has
to produce these same records.

Privacy: no exact coordinates are written. Each activity keeps a start point rounded to
0.1 degrees (about 11 km, city level). Route shapes are written in meters relative to their
own center, with the first and last 300 m cut off, so they can be drawn but not placed on a map.
"""
import json, glob, sys, os, math, zipfile, datetime as dt, collections

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fit

ROOT = sys.argv[1]
OUT = os.path.abspath(sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "..", "site", "data.js"))
DI = os.path.join(ROOT, "DI_CONNECT")
MI = 1609.344

# ---------- activity summaries ----------
acts = []
for f in glob.glob(os.path.join(DI, "DI-Connect-Fitness", "*summarizedActivities.json")):
    with open(f, encoding="utf-8") as fh:
        acts += json.load(fh)[0]["summarizedActivitiesExport"]
acts.sort(key=lambda a: a["startTimeGmt"])

def place(a):
    n = (a.get("name") or "").strip()
    for suf in (" Running", " Walking", " Hiking", " Cycling", " Trail Running", " Treadmill Running"):
        if n.endswith(suf): return n[: -len(suf)]
    return ""

records = []
for a in acts:
    local = dt.datetime.fromtimestamp(a["startTimeLocal"] / 1000, dt.timezone.utc).replace(tzinfo=None)
    lat, lon = a.get("startLatitude"), a.get("startLongitude")
    records.append({
        "id": a["activityId"],
        "t": local.strftime("%Y-%m-%dT%H:%M:%S"),               # local wall-clock time
        "type": a["activityType"],
        "mi": round((a.get("distance") or 0) / 100 / MI, 3),      # distance is stored in cm
        "s": round((a.get("duration") or 0) / 1000),              # timer time
        "el": round((a.get("elapsedDuration") or 0) / 1000),      # wall-clock time, pauses included
        "hr": a.get("avgHr"),
        "gain": round(a["elevationGain"] / 30.48) if a.get("elevationGain") else None,   # cm -> ft
        "place": place(a),
        "ll": [round(lat, 1), round(lon, 1)] if lat is not None and lon is not None else None,
    })

# ---------- GPS tracks from the FIT files ----------
by_start = {round(a["startTimeGmt"] / 1000): a["activityId"] for a in acts}
def match(start):
    for d in range(0, 61):
        for s in (start - d, start + d):
            if s in by_start: return by_start[s]
    return None

OUTDOOR = {"running", "track_running", "trail_running"}
want = {a["activityId"] for a in acts if a["activityType"] in OUTDOOR and (a.get("distance") or 0) / 100 / MI >= 1.5}
tracks = {}
for z in sorted(glob.glob(os.path.join(DI, "DI-Connect-Uploaded-Files", "*.zip"))):
    with zipfile.ZipFile(z) as zf:
        for n in zf.namelist():
            data = zf.read(n)
            head = fit.read(data, header_only=True)
            if not head or head["type"] != 4: continue
            r = fit.read(data)
            if not r or not r["points"]: continue
            aid = match(r["start"] or r["points"][0][0])
            if aid in want: tracks[aid] = [(la, lo) for _, la, lo, _ in r["points"] if abs(la) > .001]
print(f"tracks matched: {len(tracks)} of {len(want)} outdoor runs >= 1.5 mi", file=sys.stderr)

# ---------- route grouping ----------
STEP, NEAR = 40.0, 50.0            # resample every 40 m; a point is "on" a route within 50 m

def to_m(pts, lat0, lon0):
    k = math.cos(math.radians(lat0))
    return [((lo - lon0) * 111320 * k, (la - lat0) * 110540) for la, lo in pts]

def resample(xy):
    out, carry = [xy[0]], 0.0
    for (x0, y0), (x1, y1) in zip(xy, xy[1:]):
        d = math.hypot(x1 - x0, y1 - y0)
        if d > 400: continue                       # GPS jump; skip the segment
        carry += d
        if carry >= STEP:
            out.append((x1, y1)); carry = 0.0
    return out

lat0 = sum(p[0] for t in tracks.values() for p in t[:1]) / max(len(tracks), 1)
lon0 = sum(p[1] for t in tracks.values() for p in t[:1]) / max(len(tracks), 1)
R = {}
for aid, pts in tracks.items():
    if len(pts) < 30: continue
    xy = resample(to_m(pts, lat0, lon0))
    if len(xy) < 20: continue
    xs, ys = [p[0] for p in xy], [p[1] for p in xy]
    grid = collections.defaultdict(list)
    for x, y in xy: grid[(int(x // NEAR), int(y // NEAR))].append((x, y))
    R[aid] = dict(xy=xy, grid=grid, box=(min(xs), min(ys), max(xs), max(ys)), start=xy[0], n=len(xy))

def coverage(a, b):
    """share of a's points lying within NEAR meters of b's track"""
    g, hit = b["grid"], 0
    for x, y in a["xy"]:
        cx, cy = int(x // NEAR), int(y // NEAR)
        if any(math.hypot(x - u, y - v) <= NEAR
               for i in (-1, 0, 1) for j in (-1, 0, 1) for u, v in g.get((cx + i, cy + j), ())):
            hit += 1
    return hit / a["n"]

ids = list(R)
nbr = collections.defaultdict(set)
for i, p in enumerate(ids):
    A = R[p]
    for q in ids[i + 1:]:
        B = R[q]
        S, L = (A, B) if A["n"] <= B["n"] else (B, A)
        if S["n"] / L["n"] < 0.6: continue                              # too different in length
        if math.hypot(A["start"][0] - B["start"][0], A["start"][1] - B["start"][1]) > 400: continue
        if A["box"][2] < B["box"][0] or B["box"][2] < A["box"][0] or A["box"][3] < B["box"][1] or B["box"][3] < A["box"][1]: continue
        # the shorter run stays on the longer one's route (cut-short runs still count),
        # and covers at least 60% of it
        if coverage(S, L) >= 0.85 and coverage(L, S) >= 0.6:
            nbr[p].add(q); nbr[q].add(p)

routes, used = [], set()
while True:
    free = [p for p in ids if p not in used]
    if not free: break
    ref = max(free, key=lambda p: len(nbr[p] - used))
    members = {ref} | (nbr[ref] - used)
    if len(members) < 5: break
    used |= members
    routes.append((ref, sorted(members, key=lambda p: next(r["t"] for r in records if r["id"] == p))))

rec = {r["id"]: r for r in records}
def shape(aid):
    xy = R[aid]["xy"]
    # cut 300 m off each end so the drawing doesn't point at a front door
    cut = int(300 / STEP)
    xy = xy[cut:-cut] if len(xy) > 3 * cut else xy
    cx = (min(p[0] for p in xy) + max(p[0] for p in xy)) / 2
    cy = (min(p[1] for p in xy) + max(p[1] for p in xy)) / 2
    k = max(1, len(xy) // 160)
    return [[round(x - cx), round(y - cy)] for x, y in xy[::k]]

out_routes = []
for ref, members in routes:
    r0 = R[ref]
    loop = math.hypot(r0["xy"][0][0] - r0["xy"][-1][0], r0["xy"][0][1] - r0["xy"][-1][1]) < 300
    places = collections.Counter(rec[m]["place"] for m in members if rec[m]["place"])
    out_routes.append({
        "name": places.most_common(1)[0][0] if places else "Route",
        "kind": "loop" if loop else "one-way",
        "mi": round(rec[ref]["mi"], 2),
        "shape": shape(ref),
        "runs": members,
    })
print(f"routes: {[(r['name'], r['mi'], len(r['runs'])) for r in out_routes]}", file=sys.stderr)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
payload = {"source": "Garmin Connect export", "built": dt.date.today().isoformat(), "activities": records, "routes": out_routes}
with open(OUT, "w", encoding="utf-8") as fh:
    fh.write("// Generated by tools/build_data.py. Do not edit by hand.\nwindow.WRAPPED_DATA = ")
    json.dump(payload, fh, separators=(",", ":"))
    fh.write(";\n")
print(f"wrote {OUT} ({os.path.getsize(OUT)/1024:.0f} KB, {len(records)} activities, {len(out_routes)} routes)", file=sys.stderr)
