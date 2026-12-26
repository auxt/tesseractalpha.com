// The prices: files, days, and every coarser or finer step laid on one ruler.
// The ruler counts the market's own days (or months): day i covers i to i + 1. Hours, weeks and months sit on the same ruler,
// so the chart can swap one step for another while you zoom.
import { BY, DAY, HOUR, getJSON, forget, mk } from './core.js?v=21f1d2c1';

const blank = () => ({ t: [], o: [], h: [], l: [], c: [], v: [] });
function unpack(z, step) {
  const q = 10 ** z.k, G = new Map(z.G), B = blank(); let p = 0, t = z.t;
  for (let i = 0; i < z.c.length; i++) {
    if (i) t += G.get(i) || 1; const c = p + z.c[i], o = p + z.o[i];
    B.t.push(t * step); B.o.push(o / q); B.h.push((Math.max(o, c) + z.h[i]) / q); B.l.push((Math.min(o, c) - z.l[i]) / q); B.c.push(c / q); B.v.push(z.v[i] * z.V); p = c;
  }
  return B;
}
function unline(z) {
  const G = new Map(z.G || []), B = blank(); let p = 0, t = z.t;
  for (let i = 0; i < z.c.length; i++) {
    p += z.c[i];
    if (i) { if (z.m) { const d = new Date(t * DAY); t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + (G.get(i) || 1), 1) / DAY; } else t += G.get(i) || parseInt(z.x[i - 1], 36); }
    const c = p / z.q; B.t.push(t * DAY); for (const k of 'ohlc') B[k].push(c); B.v.push(0);
  }
  return B;
}
export const weekOf = (t) => Math.floor((Math.floor(t / DAY) + 3) / 7), monthOf = (t) => { const d = new Date(t); return d.getUTCFullYear() * 12 + d.getUTCMonth(); }, yearOf = (t) => new Date(t).getUTCFullYear();

export const STEP = { h: ['Hour', 'an hour', '1h'], h4: ['4 hours', 'four hours', '4h'], d: ['Day', 'a day', '1D'], w: ['Week', 'a week', '1W'], mo: ['Month', 'a month', '1M'], y: ['Year', 'a year', '1Y'] };
export const ORDER = ['h', 'h4', 'd', 'w', 'mo', 'y'];

export class Series {
  constructor(m, B) {
    this.m = m; this.monthly = m.e === 'wb'; this.flat = !!m.e; this.n = B.t.length; this.base = this.monthly ? 'mo' : 'd'; this.lv = {}; this.memo = new Map();
    const u0 = B.t.map((_, i) => i), u1 = u0.map((i) => i + 1); this.lv[this.base] = { ...B, u0, u1, span: 1, k: this.base }; this.coarse();
  }
  coarse() {
    if (!this.monthly) { this.lv.w = this.group(this.lv.d, 'w', weekOf); this.lv.mo = this.group(this.lv.d, 'mo', monthOf); }
    this.lv.y = this.group(this.lv[this.base], 'y', yearOf); if (this.lv.y.t.length < 4) delete this.lv.y; if (this.lv.mo && this.lv.mo.t.length < 3) delete this.lv.mo;
  }
  // The bar that is being made just now: b is { t, o, h, l, c, v }, k 'd' or 'h'. It takes the place of the last one, or stands after it
  add(k, b) {
    const L = this.lv[k]; if (!L || this.flat) return; const n = L.t.length, e = L.t[n - 1]; if (b.t < e) return; const i = b.t === e ? n - 1 : n; if (k === 'h') { const D = this.lv.d, d = Math.floor(b.t / DAY) * DAY; if (D.t[D.t.length - 1] < d) this.add('d', { ...b, t: d }); }
    for (const q of 'tohlcv') L[q][i] = b[q]; if (i === n) { if (k === 'd') { L.u0[i] = i; L.u1[i] = i + 1; this.n = i + 1; } else { const D = this.lv.d; let j = D.t.length - 1; while (j > 0 && D.t[j] > b.t) j--; const u = j + (b.t - D.t[j]) / DAY; L.u0[i] = u; L.u1[i] = u + 1 / 24; } }
    if (k === 'd') this.coarse(); else this.lv.h4 = this.group(L, 'h4', (t) => Math.floor(t / (4 * HOUR))); this.stir();
  }
  // whole bars from the exchange, oldest first: they take the place of everything from the first one's moment on
  mend(k, rows) { const L = this.lv[k]; if (!L || this.flat || !rows.length) return; let i = L.t.length; while (i > 1 && L.t[i - 1] >= rows[0].t) i--; for (const q of [...'tohlcv', 'u0', 'u1']) L[q].length = i; if (k === 'd') this.n = i; for (const b of rows) this.add(k, b); }
  // a price and its moment, without a bar: it belongs to the hour and the day that are running
  touch(p, t) { for (const [k, s] of [['d', DAY], ['h', HOUR]]) { const L = this.lv[k]; if (!L || this.flat) continue; const q = Math.floor(t / s) * s, i = L.t.length - 1; if (q === L.t[i]) this.add(k, { t: q, o: L.o[i], h: Math.max(L.h[i], p), l: Math.min(L.l[i], p), c: p, v: L.v[i] }); else if (q > L.t[i]) this.add(k, { t: q, o: p, h: p, l: p, c: p, v: 0 }); } }
  // what was worked out from the bars is worked out again
  stir() { this.memo.clear(); this.votes = null; this._g = null; }
  group(B, k, key) {
    const R = { ...blank(), u0: [], u1: [], k }; let q = null, n = -1;
    for (let i = 0; i < B.t.length; i++) {
      const z = key(B.t[i]);
      if (z !== q) { q = z; n++; R.t.push(B.t[i]); R.o.push(B.o[i]); R.h.push(B.h[i]); R.l.push(B.l[i]); R.c.push(B.c[i]); R.v.push(B.v[i]); R.u0.push(B.u0[i]); R.u1.push(B.u1[i]); }
      else { R.h[n] = Math.max(R.h[n], B.h[i]); R.l[n] = Math.min(R.l[n], B.l[i]); R.c[n] = B.c[i]; R.v[n] += B.v[i]; R.u1[n] = B.u1[i]; }
    }
    R.span = (R.u1[n] - R.u0[0]) / (n + 1); return R;
  }
  addHours(H) {
    const at = new Map(this.lv.d.t.map((t, i) => [t / DAY, i])), R = { ...blank(), u0: [], u1: [], k: 'h', span: 1 / 24 };
    for (let i = 0; i < H.t.length; i++) { const d = Math.floor(H.t[i] / DAY), j = at.get(d); if (j === undefined) continue; const u = j + (H.t[i] - d * DAY) / DAY; for (const k of 'tohlcv') R[k].push(H[k][i]); R.u0.push(u); R.u1.push(u + 1 / 24); }
    if (R.t.length > 30) { this.lv.h = R; this.lv.h4 = this.group(R, 'h4', (t) => Math.floor(t / (4 * HOUR))); }
  }
  // the ruler's place of a moment, and the moment at a place; both carry on past the last bar
  u(t) {
    const T = this.lv[this.base].t, n = T.length, step = this.monthly ? 30.44 * DAY : this.gap();
    if (t >= T[n - 1]) return n - 1 + (t - T[n - 1]) / step; if (t <= T[0]) return (t - T[0]) / step;
    let a = 0, b = n - 1; while (b - a > 1) { const q = (a + b) >> 1; if (T[q] <= t) a = q; else b = q; } return a + (t - T[a]) / (T[a + 1] - T[a]);
  }
  t(u) { const T = this.lv[this.base].t, n = T.length, step = this.monthly ? 30.44 * DAY : this.gap(); if (u >= n - 1) return T[n - 1] + (u - n + 1) * step; if (u <= 0) return T[0] + u * step; const i = Math.floor(u); return T[i] + (u - i) * (T[i + 1] - T[i]); }
  gap() { if (this._g) return this._g; const T = this.lv[this.base].t, n = T.length, k = Math.min(260, n - 1); return (this._g = k > 0 ? (T[n - 1] - T[n - 1 - k]) / k : DAY); }
  get end() { return this.lv.h ? this.lv.h.u1[this.lv.h.u1.length - 1] : this.n; }
  // where bar number i would be if it began at or before place u
  at(k, u) { const L = this.lv[k], A = L.u0; let a = 0, b = A.length - 1; if (u < A[0]) return -1; while (a < b) { const q = (a + b + 1) >> 1; if (A[q] <= u) a = q; else b = q - 1; } return a; }
}

// who wants to hear that the bars of a series have come from the files (live.js, to close the gap up to now)
export const loaded = { tell: null };
const came = (S, k) => { const L = S.lv[k]; (S.file ??= {})[k] = L.t[L.t.length - 1]; if (mk.live && !S.flat) { S.touch(S.m.p, mk.at); loaded.tell?.(S, k); } };
const cache = new Map();
export async function series(id) { if (cache.has(id)) return cache.get(id); const m = BY[id], f = await getJSON('d/' + m.f + '.json'); if (cache.has(id)) return cache.get(id); const S = new Series(m, m.e ? unline(f[id]) : unpack(f[id], DAY)); cache.set(id, S); if (!S.flat) came(S, 'd'); return S; }
const busy = new Map();
export function hours(S) { if (S.lv.h || !S.m.h) return Promise.resolve(S); if (!busy.has(S)) busy.set(S, getJSON('h/' + S.m.f + '.json').then((f) => { if (f[S.m.i]) { S.addHours(unpack(f[S.m.i], HOUR)); if (S.lv.h) came(S, 'h'); } return S; }).catch(() => S)); return busy.get(S); }
// the files again, once the updater has renewed them: the same series with whole bars where there were gaps
export async function renew(S) {
  const m = S.m, d = 'd/' + m.f + '.json', h = 'h/' + m.f + '.json'; if (S.flat) return; forget(d); forget(h); const f = await getJSON(d); if (!f[m.i]) return; const N = new Series(m, unpack(f[m.i], DAY));
  if (S.lv.h) { const g = await getJSON(h); if (g[m.i]) N.addHours(unpack(g[m.i], HOUR)); } if (N.lv.d.t.length < S.lv.d.t.length - 1) return; S.lv = N.lv; S.n = N.n; S.stir(); came(S, 'd'); if (S.lv.h) came(S, 'h');
}
