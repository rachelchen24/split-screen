"""Minimal FIT reader (standard library only).

Reads just what the site needs: file type, session start time, and GPS/HR track points.
Spec: https://developer.garmin.com/fit/protocols/
"""
import struct

FIT_EPOCH = 631065600          # 1989-12-31T00:00:00Z in unix seconds
SEMI = 180 / 2**31             # semicircles -> degrees

# base type -> (struct code, invalid value)
BASE = {0x00: ("B", 0xFF), 0x01: ("b", 0x7F), 0x02: ("B", 0xFF), 0x83: ("h", 0x7FFF), 0x84: ("H", 0xFFFF),
        0x85: ("i", 0x7FFFFFFF), 0x86: ("I", 0xFFFFFFFF), 0x8B: ("H", 0xFFFF), 0x8C: ("I", 0xFFFFFFFF),
        0x0A: ("B", 0x00), 0x0D: ("B", 0xFF), 0x8E: ("q", None), 0x8F: ("Q", None), 0x90: ("Q", None),
        0x88: ("f", None), 0x89: ("d", None)}

WANT = {0: {0, 4},                                # file_id: type, time_created
        18: {2, 5, 7, 9},                         # session: start_time, sport, elapsed, distance
        20: {253, 0, 1, 2, 3, 5}}                 # record: timestamp, lat, long, altitude, hr, distance


def read(data, header_only=False):
    """Return dict(type, start, points[(unix_ts, lat, lon, hr)]) or None if unreadable."""
    out = {"type": None, "start": None, "points": []}
    pos = 0
    try:
        while pos + 12 <= len(data):
            hsize = data[pos]
            if data[pos + 8:pos + 12] != b".FIT":
                break
            dsize = struct.unpack_from("<I", data, pos + 4)[0]
            end = pos + hsize + dsize
            p = pos + hsize
            defs, last_ts = {}, 0
            while p < end:
                h = data[p]; p += 1
                if h & 0x80:                                   # compressed timestamp header
                    local, off = (h >> 5) & 3, h & 0x1F
                    ts = (last_ts & ~0x1F) + off
                    if off < (last_ts & 0x1F): ts += 0x20
                    last_ts = ts
                    is_def, dev = False, False
                else:
                    local, is_def, dev, ts = h & 0x0F, bool(h & 0x40), bool(h & 0x20), None
                if is_def:
                    arch = data[p + 1]
                    end_c = ">" if arch else "<"
                    gmsg = struct.unpack_from(end_c + "H", data, p + 2)[0]
                    n = data[p + 4]; p += 5
                    fields = []
                    for _ in range(n):
                        fields.append((data[p], data[p + 1], data[p + 2])); p += 3
                    devsize = 0
                    if dev:
                        nd = data[p]; p += 1
                        for _ in range(nd):
                            devsize += data[p + 1]; p += 3
                    defs[local] = (gmsg, end_c, fields, devsize)
                    continue
                gmsg, end_c, fields, devsize = defs[local]
                want = WANT.get(gmsg)
                vals = {}
                for num, size, bt in fields:
                    if want and num in want:
                        code, inv = BASE.get(bt, (None, None))
                        if code and struct.calcsize(code) == size:
                            v = struct.unpack_from(end_c + code, data, p)[0]
                            if v != inv: vals[num] = v
                    p += size
                p += devsize
                if 253 in vals: last_ts = vals[253]
                elif ts is not None and gmsg == 20: vals[253] = ts
                if gmsg == 0 and out["type"] is None:
                    out["type"] = vals.get(0)
                    if header_only: return out
                elif gmsg == 18 and out["start"] is None and 2 in vals:
                    out["start"] = vals[2] + FIT_EPOCH
                elif gmsg == 20 and 0 in vals and 1 in vals and 253 in vals:
                    out["points"].append((vals[253] + FIT_EPOCH, vals[0] * SEMI, vals[1] * SEMI, vals.get(3)))
            pos = end + 2                                     # skip file CRC; chained files follow
    except (KeyError, IndexError, struct.error):
        if not out["points"] and out["type"] is None:
            return None
    return out
