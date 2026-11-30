// Minimal FIT decoder: reads just what Split Screen needs from a .fit activity file.
// Works in the browser and in Node (input is a Uint8Array). Spec: https://developer.garmin.com/fit/protocols/
// Returns { session, records, tzOffset, timerEvents } or null if the file isn't readable FIT.

const FIT_EPOCH = 631065600;        // 1989-12-31T00:00:00Z in unix seconds
const SEMI = 180 / 2 ** 31;         // semicircles -> degrees

// base type -> [byte size, reader, invalid value]
const BASE = {
  0x00: [1, (v, o) => v.getUint8(o), 0xff], 0x01: [1, (v, o) => v.getInt8(o), 0x7f], 0x02: [1, (v, o) => v.getUint8(o), 0xff],
  0x0a: [1, (v, o) => v.getUint8(o), 0x00], 0x0d: [1, (v, o) => v.getUint8(o), 0xff],
  0x83: [2, (v, o, le) => v.getInt16(o, le), 0x7fff], 0x84: [2, (v, o, le) => v.getUint16(o, le), 0xffff],
  0x8b: [2, (v, o, le) => v.getUint16(o, le), 0x0000],
  0x85: [4, (v, o, le) => v.getInt32(o, le), 0x7fffffff], 0x86: [4, (v, o, le) => v.getUint32(o, le), 0xffffffff],
  0x8c: [4, (v, o, le) => v.getUint32(o, le), 0x00000000],
  0x88: [4, (v, o, le) => v.getFloat32(o, le), null],
};

// global message -> field numbers we keep
const WANT = {
  18: new Set([2, 5, 6, 7, 8, 9]),                       // session: start, sport, sub_sport, elapsed, timer, distance
  20: new Set([253, 0, 1, 2, 3, 4, 5, 6, 13, 73, 78]),   // record
  21: new Set([253, 0, 1]),                              // event: timestamp, event, event_type
  34: new Set([253, 5]),                                 // activity: timestamp, local_timestamp
};

export function decodeFit(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = { session: null, records: [], tzOffset: null, timerEvents: [] };
  let pos = 0, ok = false;
  try {
    while (pos + 12 <= bytes.length) {
      const hsize = bytes[pos];
      if (String.fromCharCode(bytes[pos + 8], bytes[pos + 9], bytes[pos + 10], bytes[pos + 11]) !== ".FIT") break;
      ok = true;
      const end = pos + hsize + view.getUint32(pos + 4, true);
      let p = pos + hsize, lastTs = 0;
      const defs = {};
      while (p < end) {
        const h = bytes[p++];
        let local, isDef = false, dev = false, ts = null;
        if (h & 0x80) {                                   // compressed timestamp header
          local = (h >> 5) & 3; const off = h & 0x1f;
          ts = (lastTs & ~0x1f) + off; if (off < (lastTs & 0x1f)) ts += 0x20; lastTs = ts;
        } else { local = h & 0x0f; isDef = !!(h & 0x40); dev = !!(h & 0x20); }
        if (isDef) {
          const le = bytes[p + 1] === 0, gmsg = view.getUint16(p + 2, le), n = bytes[p + 4]; p += 5;
          const fields = [];
          for (let i = 0; i < n; i++, p += 3) fields.push([bytes[p], bytes[p + 1], bytes[p + 2]]);
          let devSize = 0;
          if (dev) { const nd = bytes[p++]; for (let i = 0; i < nd; i++, p += 3) devSize += bytes[p + 1]; }
          defs[local] = { gmsg, le, fields, devSize };
          continue;
        }
        const d = defs[local];
        if (!d) break;                                    // corrupt: data before its definition
        const want = WANT[d.gmsg], vals = {};
        for (const [num, size, bt] of d.fields) {
          if (want && want.has(num)) {
            const b = BASE[bt];
            if (b && b[0] === size) { const v = b[1](view, p, d.le); if (v !== b[2] && !Number.isNaN(v)) vals[num] = v; }
          }
          p += size;
        }
        p += d.devSize;
        if (vals[253] !== undefined) lastTs = vals[253]; else if (ts !== null) vals[253] = ts;
        handle(d.gmsg, vals, out);
      }
      pos = end + 2;                                      // skip CRC; chained FIT files may follow
    }
  } catch (e) { if (!out.records.length && !out.session) return null; }
  return ok ? out : null;
}

function handle(g, v, out) {
  if (g === 20 && v[253] !== undefined) {
    const alt = v[78] ?? v[2];
    out.records.push({
      t: v[253] + FIT_EPOCH,
      lat: v[0] !== undefined && v[1] !== undefined ? v[0] * SEMI : null,
      lon: v[0] !== undefined && v[1] !== undefined ? v[1] * SEMI : null,
      alt: alt !== undefined ? alt / 5 - 500 : null,
      hr: v[3] ?? null, cad: v[4] ?? null,
      dist: v[5] !== undefined ? v[5] / 100 : null,
      spd: (v[73] ?? v[6]) !== undefined ? (v[73] ?? v[6]) / 1000 : null,
      temp: v[13] ?? null,
    });
  } else if (g === 18 && !out.session && v[2] !== undefined) {
    out.session = { start: v[2] + FIT_EPOCH, sport: v[5] ?? null, subSport: v[6] ?? null,
      elapsed: v[7] !== undefined ? v[7] / 1000 : null, timer: v[8] !== undefined ? v[8] / 1000 : null,
      distance: v[9] !== undefined ? v[9] / 100 : null };
  } else if (g === 34 && v[253] !== undefined && v[5] !== undefined) {
    out.tzOffset = v[5] - v[253];                         // seconds; local wall clock minus UTC
  } else if (g === 21 && v[0] === 0 && v[253] !== undefined) {
    out.timerEvents.push({ t: v[253] + FIT_EPOCH, type: v[1] });   // 0 start, 1 stop, 4 stop_all
  }
}
