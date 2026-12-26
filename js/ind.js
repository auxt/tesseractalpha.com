// The indicators' arithmetic: our own library, checked bar by bar against Python in the last round.
// ---- indicators: our own library, plus nine more. A value is null until there are enough bars.
const isN = (x) => x !== null && x !== undefined && Number.isFinite(x);

function sma(src, n) {
  const out = new Array(src.length).fill(null);
  let sum = 0, cnt = 0;
  for (let i = 0; i < src.length; i++) {
    const x = src[i];
    if (isN(x)) { sum += x; cnt++; } else { sum = 0; cnt = 0; continue; }
    if (cnt > n) { sum -= src[i - n]; cnt = n; }
    if (cnt === n) out[i] = sum / n;
  }
  return out;
}

// exponential family: alpha = 2/(n+1) (EMA) or 1/n (Wilder's RMA), seeded with the SMA of the first n values
function smooth(src, n, alpha) {
  const out = new Array(src.length).fill(null);
  let acc = null, run = 0, sum = 0;
  for (let i = 0; i < src.length; i++) {
    const x = src[i];
    if (acc === null) {
      if (!isN(x)) { run = 0; sum = 0; continue; }
      run++; sum += x;
      if (run > n) sum -= src[i - n];
      if (run >= n) { acc = sum / n; out[i] = acc; }
      continue;
    }
    if (isN(x)) acc = alpha * x + (1 - alpha) * acc;
    out[i] = acc;
  }
  return out;
}
const ema = (src, n) => smooth(src, n, 2 / (n + 1));
const rma = (src, n) => smooth(src, n, 1 / n);

function stdev(src, n) {
  const out = new Array(src.length).fill(null);
  let s = 0, s2 = 0, cnt = 0;
  for (let i = 0; i < src.length; i++) {
    const x = src[i];
    if (!isN(x)) { s = 0; s2 = 0; cnt = 0; continue; }
    s += x; s2 += x * x; cnt++;
    if (cnt > n) { const y = src[i - n]; s -= y; s2 -= y * y; cnt = n; }
    if (cnt === n) {
      const m = s / n;
      out[i] = Math.sqrt(Math.max(0, s2 / n - m * m));
    }
  }
  return out;
}

const binop = (a, b, f) => a.map((x, i) => (isN(x) && isN(b[i]) ? f(x, b[i]) : null));

function bollinger(src, n = 20, k = 2) {
  const mid = sma(src, n), sd = stdev(src, n);
  return { mid, upper: binop(mid, sd, (m, s) => m + k * s), lower: binop(mid, sd, (m, s) => m - k * s),
    width: mid.map((m, i) => (isN(m) && isN(sd[i]) && m ? (2 * k * sd[i]) / m : null)) };
}

function rsi(c, n = 14) {
  const up = new Array(c.length).fill(null), dn = new Array(c.length).fill(null);
  for (let i = 1; i < c.length; i++) {
    if (!isN(c[i]) || !isN(c[i - 1])) continue;
    const d = c[i] - c[i - 1];
    up[i] = Math.max(d, 0); dn[i] = Math.max(-d, 0);
  }
  const au = rma(up, n), ad = rma(dn, n);
  return au.map((u, i) => {
    const d = ad[i];
    if (!isN(u) || !isN(d)) return null;
    if (d === 0) return u === 0 ? 50 : 100;
    return 100 - 100 / (1 + u / d);
  });
}

function macd(c, fast = 12, slow = 26, sig = 9) {
  const line = binop(ema(c, fast), ema(c, slow), (a, b) => a - b);
  const signal = ema(line, sig);
  return { macd: line, signal, hist: binop(line, signal, (a, b) => a - b) };
}

function trueRange(h, l, c) {
  return h.map((x, i) => (i === 0 || !isN(c[i - 1]) ? x - l[i] : Math.max(x - l[i], Math.abs(x - c[i - 1]), Math.abs(l[i] - c[i - 1]))));
}
const atr = (h, l, c, n = 14) => rma(trueRange(h, l, c), n);

function dmi(h, l, c, n = 14, smoothing = 14) {
  const len = h.length;
  const pdm = new Array(len).fill(null), ndm = new Array(len).fill(null);
  for (let i = 1; i < len; i++) {
    const up = h[i] - h[i - 1], down = l[i - 1] - l[i];
    pdm[i] = up > down && up > 0 ? up : 0;
    ndm[i] = down > up && down > 0 ? down : 0;
  }
  const tr = trueRange(h, l, c).map((x, i) => (i === 0 ? null : x));
  const trur = rma(tr, n), p = rma(pdm, n), m = rma(ndm, n);
  const plus = binop(p, trur, (a, b) => (b ? (100 * a) / b : 0));
  const minus = binop(m, trur, (a, b) => (b ? (100 * a) / b : 0));
  const dx = binop(plus, minus, (a, b) => (a + b ? (100 * Math.abs(a - b)) / (a + b) : 0));
  return { plus, minus, adx: rma(dx, smoothing) };
}

// highest / lowest over the last n values, O(length) with monotonic queues
function extreme(src, n, better) {
  const out = new Array(src.length).fill(null);
  const q = [];
  let head = 0;
  for (let i = 0; i < src.length; i++) {
    const x = src[i];
    while (q.length > head && !better(src[q[q.length - 1]], x)) q.pop();
    q.push(i);
    while (q[head] <= i - n) head++;
    if (i >= n - 1) out[i] = src[q[head]];
  }
  return out;
}
const highest = (src, n) => extreme(src, n, (a, b) => a > b);
const lowest = (src, n) => extreme(src, n, (a, b) => a < b);

function stoch(h, l, c, kLen = 14, kSmooth = 3, dSmooth = 3) {
  const hh = highest(h, kLen), ll = lowest(l, kLen);
  const raw = c.map((x, i) => (isN(hh[i]) && isN(ll[i]) ? (hh[i] - ll[i] ? (100 * (x - ll[i])) / (hh[i] - ll[i]) : 50) : null));
  const k = sma(raw, kSmooth);
  return { k, d: sma(k, dSmooth) };
}

function donchian(h, l, n = 20) {
  const upper = highest(h, n), lower = lowest(l, n);
  return { upper, lower, mid: binop(upper, lower, (a, b) => (a + b) / 2) };
}

// Supertrend (ATR bands that only tighten in the trend's direction). dir: 1 up, -1 down.
function supertrend(h, l, c, n = 10, mult = 3) {
  const a = atr(h, l, c, n);
  const len = c.length;
  const line = new Array(len).fill(null), dir = new Array(len).fill(null);
  let upPrev = null, dnPrev = null, d = -1;               // starts on the upper band, as TradingView's does
  for (let i = 0; i < len; i++) {
    if (!isN(a[i])) continue;
    const mid = (h[i] + l[i]) / 2;
    let up = mid - mult * a[i], dn = mid + mult * a[i];
    if (upPrev !== null && !(c[i - 1] < upPrev)) up = Math.max(up, upPrev);
    if (dnPrev !== null && !(c[i - 1] > dnPrev)) dn = Math.min(dn, dnPrev);
    if (upPrev !== null) {
      if (d === -1 && c[i] > dn) d = 1;
      else if (d === 1 && c[i] < up) d = -1;
    }
    line[i] = d === 1 ? up : dn;
    dir[i] = d;
    upPrev = up; dnPrev = dn;
  }
  return { line, dir };
}

function obv(c, v) {
  const out = new Array(c.length).fill(null);
  let acc = 0;
  for (let i = 0; i < c.length; i++) {
    if (i > 0) acc += c[i] > c[i - 1] ? v[i] : c[i] < c[i - 1] ? -v[i] : 0;
    out[i] = acc;
  }
  return out;
}

// period keys in UTC: D day, W week (from Monday), M month
function periodKey(t, anchor) {
  const day = Math.floor(t / 86400000);
  if (anchor === "W") return Math.floor((day + 3) / 7);
  if (anchor === "M") { const d = new Date(t); return d.getUTCFullYear() * 12 + d.getUTCMonth(); }
  return day;
}

// VWAP re-anchored each period, with volume-weighted standard-deviation bands
function vwap(t, h, l, c, v, anchor = "D", mults = [1, 2]) {
  const len = c.length;
  const mid = new Array(len).fill(null);
  const bands = mults.map(() => ({ upper: new Array(len).fill(null), lower: new Array(len).fill(null) }));
  let key = null, sv = 0, spv = 0, spv2 = 0;
  for (let i = 0; i < len; i++) {
    const k = periodKey(t[i], anchor);
    if (k !== key) { key = k; sv = 0; spv = 0; spv2 = 0; }
    const tp = (h[i] + l[i] + c[i]) / 3, vol = Math.max(0, v[i] || 0);
    sv += vol; spv += tp * vol; spv2 += tp * tp * vol;
    if (sv <= 0) continue;
    const m = spv / sv, sd = Math.sqrt(Math.max(0, spv2 / sv - m * m));
    mid[i] = m;
    mults.forEach((x, j) => { bands[j].upper[i] = m + x * sd; bands[j].lower[i] = m - x * sd; });
  }
  return { mid, bands };
}

// the previous period's high, low and close at every bar (key levels)
function prevLevels(t, h, l, c, anchor = "D") {
  const len = c.length;
  const ph = new Array(len).fill(null), pl = new Array(len).fill(null), pc = new Array(len).fill(null);
  let key = null, curH = -Infinity, curL = Infinity, curC = null, lastH = null, lastL = null, lastC = null;
  for (let i = 0; i < len; i++) {
    const k = periodKey(t[i], anchor);
    if (k !== key) {
      if (key !== null) { lastH = curH; lastL = curL; lastC = curC; }
      key = k; curH = -Infinity; curL = Infinity;
    }
    curH = Math.max(curH, h[i]); curL = Math.min(curL, l[i]); curC = c[i];
    ph[i] = lastH; pl[i] = lastL; pc[i] = lastC;
  }
  return { high: ph, low: pl, close: pc };
}

function heikinAshi(o, h, l, c) {
  const len = c.length;
  const ho = new Array(len), hh = new Array(len), hl = new Array(len), hc = new Array(len);
  for (let i = 0; i < len; i++) {
    hc[i] = (o[i] + h[i] + l[i] + c[i]) / 4;
    ho[i] = i === 0 ? (o[i] + c[i]) / 2 : (ho[i - 1] + hc[i - 1]) / 2;
    hh[i] = Math.max(h[i], ho[i], hc[i]);
    hl[i] = Math.min(l[i], ho[i], hc[i]);
  }
  return { o: ho, h: hh, l: hl, c: hc };
}


// ---- nine more
function ichimoku(h, l, a = 9, b = 26, n = 52) {       // the cloud at bar i is what was worked out b-1 bars before
  const mid = (k) => { const H = highest(h, k), L = lowest(l, k); return H.map((x, i) => (isN(x) ? (x + L[i]) / 2 : null)); };
  const conv = mid(a), base = mid(b), A = binop(conv, base, (x, y) => (x + y) / 2), B = mid(n), s = b - 1;
  const sh = (z) => z.map((_, i) => (i >= s ? z[i - s] : null));
  return { conv, base, a: sh(A), b: sh(B), nextA: A.slice(-s), nextB: B.slice(-s) };
}
function psar(h, l, step = 0.02, max = 0.2) {          // Wilder's stop and reverse, as TA-Lib computes it
  const n = h.length, line = new Array(n).fill(null), dir = new Array(n).fill(null);
  if (n < 2) return { line, dir };
  const up = h[1] - h[0], dn = l[0] - l[1];
  let long = !(dn > up && dn > 0), ep = long ? h[1] : l[1], sar = long ? l[0] : h[0], af = step, nl = l[1], nh = h[1];
  for (let i = 1; i < n; i++) {
    const pl = nl, ph = nh; nl = l[i]; nh = h[i];
    if (long) {
      if (nl <= sar) { long = false; sar = Math.max(ep, ph, nh); line[i] = sar; af = step; ep = nl; sar = Math.max(sar + af * (ep - sar), ph, nh); }
      else { line[i] = sar; if (nh > ep) { ep = nh; af = Math.min(max, af + step); } sar = Math.min(sar + af * (ep - sar), pl, nl); }
    } else if (nh >= sar) { long = true; sar = Math.min(ep, pl, nl); line[i] = sar; af = step; ep = nh; sar = Math.min(sar + af * (ep - sar), pl, nl); }
    else { line[i] = sar; if (nl < ep) { ep = nl; af = Math.min(max, af + step); } sar = Math.max(sar + af * (ep - sar), ph, nh); }
    dir[i] = long ? 1 : -1;
  }
  return { line, dir };
}
function cci(h, l, c, n = 20) {
  const tp = c.map((x, i) => (h[i] + l[i] + x) / 3), m = sma(tp, n);
  return tp.map((x, i) => { if (!isN(m[i])) return null; let d = 0; for (let k = 0; k < n; k++) d += Math.abs(tp[i - k] - m[i]); return d ? (x - m[i]) / (0.015 * d / n) : 0; });
}
function willr(h, l, c, n = 14) {
  const H = highest(h, n), L = lowest(l, n);
  return c.map((x, i) => (isN(H[i]) ? (H[i] - L[i] ? (-100 * (H[i] - x)) / (H[i] - L[i]) : -50) : null));
}
function mfi(h, l, c, v, n = 14) {
  const tp = c.map((x, i) => (h[i] + l[i] + x) / 3), out = new Array(c.length).fill(null); let p = 0, m = 0; const q = [];
  for (let i = 1; i < c.length; i++) {
    const f = tp[i] * v[i], u = tp[i] > tp[i - 1] ? f : 0, d = tp[i] < tp[i - 1] ? f : 0; q.push([u, d]); p += u; m += d;
    if (q.length > n) { const z = q.shift(); p -= z[0]; m -= z[1]; }
    if (q.length === n) out[i] = p + m > 1e-12 ? (100 * p) / (p + m) : 50;
  }
  return out;
}
function keltner(h, l, c, n = 20, k = 2, a = 10) {
  const mid = ema(c, n), r = atr(h, l, c, a);
  return { mid, upper: binop(mid, r, (x, y) => x + k * y), lower: binop(mid, r, (x, y) => x - k * y) };
}
const roc = (c, n = 10) => c.map((x, i) => (i >= n && c[i - n] ? 100 * (x / c[i - n] - 1) : null));
function profile(h, l, c, v, i0, i1, bins = 48) {      // how much traded at each price between two bars; the busiest price and the middle 70%
  let lo = Infinity, hi = -Infinity; for (let i = i0; i <= i1; i++) { lo = Math.min(lo, l[i]); hi = Math.max(hi, h[i]); }
  const w = (hi - lo) / bins || 1, b = new Array(bins).fill(0);
  for (let i = i0; i <= i1; i++) {
    const a = Math.min(bins - 1, Math.floor((l[i] - lo) / w)), z = Math.min(bins - 1, Math.floor((h[i] - lo) / w)), x = v[i] / (z - a + 1);
    for (let k = a; k <= z; k++) b[k] += x;
  }
  const sum = b.reduce((x, y) => x + y, 0); let p = b.indexOf(Math.max(...b)), u = p, d = p, got = b[p];
  while (got < 0.7 * sum && (u < bins - 1 || d > 0)) { const x = u < bins - 1 ? b[u + 1] : -1, y = d > 0 ? b[d - 1] : -1; if (x >= y) got += b[++u]; else got += b[--d]; }
  return { lo, w, bins: b, poc: lo + (p + 0.5) * w, vah: lo + (u + 1) * w, val: lo + d * w };
}
function floorPivots(ph, pl, pc) { const p = (ph + pl + pc) / 3; return { P: p, R1: 2 * p - pl, S1: 2 * p - ph, R2: p + ph - pl, S2: p - ph + pl }; }

// ---- the textbook signals: the first bar on which each is true. side 1 says up, -1 says down
const first = (n, f, side) => { const o = []; let was = false; for (let i = 0; i < n; i++) { const x = f(i); if (x === null) { was = false; continue; } if (x && !was && i > 0 && f(i - 1) !== null) o.push([i, side]); was = x; } return o; };
const cross = (a, b, side) => first(a.length, (i) => (isN(a[i]) && isN(b[i]) ? (side > 0 ? a[i] > b[i] : a[i] < b[i]) : null), side);
const past = (a, lev, side, above) => first(a.length, (i) => (isN(a[i]) ? (above ? a[i] > lev : a[i] < lev) : null), side);
const SIG = {
  rsi_lo: (B) => past(rsi(B.c), 30, 1, false), rsi_hi: (B) => past(rsi(B.c), 70, -1, true),
  macd_up: (B) => { const m = macd(B.c); return cross(m.macd, m.signal, 1); }, macd_dn: (B) => { const m = macd(B.c); return cross(m.macd, m.signal, -1); },
  gold: (B) => cross(sma(B.c, 50), sma(B.c, 200), 1), death: (B) => cross(sma(B.c, 50), sma(B.c, 200), -1),
  ma_up: (B) => cross(B.c, sma(B.c, 50), 1), ma_dn: (B) => cross(B.c, sma(B.c, 50), -1),
  ema_up: (B) => cross(ema(B.c, 9), ema(B.c, 21), 1), ema_dn: (B) => cross(ema(B.c, 9), ema(B.c, 21), -1),
  bb_lo: (B) => cross(B.c, bollinger(B.c).lower, -1).map((x) => [x[0], 1]), bb_hi: (B) => cross(B.c, bollinger(B.c).upper, 1).map((x) => [x[0], -1]),
  st_up: (B) => { const s = stoch(B.h, B.l, B.c); return cross(s.k, s.d, 1).filter((x) => s.k[x[0] - 1] < 20); },
  st_dn: (B) => { const s = stoch(B.h, B.l, B.c); return cross(s.k, s.d, -1).filter((x) => s.k[x[0] - 1] > 80); },
  sup_up: (B) => past(supertrend(B.h, B.l, B.c).dir, 0, 1, true), sup_dn: (B) => past(supertrend(B.h, B.l, B.c).dir, 0, -1, false),
  ich_up: (B) => { const k = ichimoku(B.h, B.l); return cross(B.c, binop(k.a, k.b, Math.max), 1); }, ich_dn: (B) => { const k = ichimoku(B.h, B.l); return cross(B.c, binop(k.a, k.b, Math.min), -1); },
  sar_up: (B) => past(psar(B.h, B.l).dir, 0, 1, true), sar_dn: (B) => past(psar(B.h, B.l).dir, 0, -1, false),
  dmi_up: (B) => { const d = dmi(B.h, B.l, B.c); return cross(d.plus, d.minus, 1).filter((x) => d.adx[x[0]] > 25); }, dmi_dn: (B) => { const d = dmi(B.h, B.l, B.c); return cross(d.minus, d.plus, 1).filter((x) => d.adx[x[0]] > 25).map((x) => [x[0], -1]); },
  don_up: (B) => { const H = [null, ...highest(B.h, 20).slice(0, -1)]; return cross(B.c, H, 1); }, don_dn: (B) => { const L = [null, ...lowest(B.l, 20).slice(0, -1)]; return cross(B.c, L, -1); },
  cci_up: (B) => past(cci(B.h, B.l, B.c), 100, 1, true), cci_dn: (B) => past(cci(B.h, B.l, B.c), -100, -1, false),
  wr_lo: (B) => past(willr(B.h, B.l, B.c), -80, 1, false), wr_hi: (B) => past(willr(B.h, B.l, B.c), -20, -1, true),
  mfi_lo: (B) => past(mfi(B.h, B.l, B.c, B.v), 20, 1, false), mfi_hi: (B) => past(mfi(B.h, B.l, B.c, B.v), 80, -1, true),
  ha_up: (B) => { const k = heikinAshi(B.o, B.h, B.l, B.c); return cross(k.c, k.o, 1); }, ha_dn: (B) => { const k = heikinAshi(B.o, B.h, B.l, B.c); return cross(k.c, k.o, -1); },
  vol_up: (B) => { const m = sma(B.v, 20); return first(B.c.length, (i) => (i && isN(m[i - 1]) ? B.v[i] > 2 * m[i - 1] && B.c[i] > B.o[i] : null), 1); },
  vol_dn: (B) => { const m = sma(B.v, 20); return first(B.c.length, (i) => (i && isN(m[i - 1]) ? B.v[i] > 2 * m[i - 1] && B.c[i] < B.o[i] : null), -1); },
};
// ---- end of the indicators
// how many of twelve readings point up (+) or down (-) at each bar
function votes(B) {
  const m50 = sma(B.c, 50), m200 = sma(B.c, 200), e9 = ema(B.c, 9), e21 = ema(B.c, 21), M = macd(B.c), r = rsi(B.c), s = stoch(B.h, B.l, B.c), st = supertrend(B.h, B.l, B.c).dir, k = ichimoku(B.h, B.l), p = psar(B.h, B.l).dir, d = dmi(B.h, B.l, B.c), q = cci(B.h, B.l, B.c), z = roc(B.c);
  const S = (a, b) => (isN(a) && isN(b) ? Math.sign(a - b) : null);
  return B.c.map((c, i) => {
    const v = [S(c, m50[i]), S(c, m200[i]), S(e9[i], e21[i]), S(M.macd[i], M.signal[i]), S(r[i], 50), S(s.k[i], s.d[i]), st[i], isN(k.a[i]) && isN(k.b[i]) ? (c > Math.max(k.a[i], k.b[i]) ? 1 : c < Math.min(k.a[i], k.b[i]) ? -1 : 0) : null, p[i], S(d.plus[i], d.minus[i]), S(q[i], 0), S(z[i], 0)];
    return v.some((x) => x === null) ? null : { v, up: v.filter((x) => x > 0).length, dn: v.filter((x) => x < 0).length };
  });
}
SIG.all_up = (B) => { const v = votes(B); return first(B.c.length, (i) => (v[i] ? v[i].up >= 10 : null), 1); };
SIG.all_dn = (B) => { const v = votes(B); return first(B.c.length, (i) => (v[i] ? v[i].dn >= 10 : null), -1); };

// $1 all in the day after an up signal and all out the day after a down signal, against holding, and against the same days in the market moved round the calendar
function follow(B, up, dn, start, tries = 200, fee = 0.001) {
  const n = B.c.length, U = new Set(up.map((x) => x[0])), D = new Set(dn.map((x) => x[0])), pos = new Uint8Array(n), step = new Float64Array(n);
  if (n - start < 30) return null;
  let on = 0, moves = 0;
  for (let i = start; i < n; i++) {                       // pos[i]: in the market from the open of day i to the open of the next
    if (i > start) { const w = on; if (!on && U.has(i - 1)) on = 1; else if (on && D.has(i - 1)) on = 0; if (w !== on) moves++; }
    pos[i] = on; step[i] = Math.log((i + 1 < n ? B.o[i + 1] : B.c[n - 1]) / B.o[i]);
  }
  const L = n - start, cost = Math.log(1 - fee), run = (k) => { let v = 0, was = 0; for (let j = 0; j < L; j++) { const q = pos[start + ((j + k) % L)]; if (q !== was) { v += cost; was = q; } if (q) v += step[start + j]; } return v + (was ? cost : 0); };
  let seed = 7, as = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, mine = run(0);
  for (let t = 0; t < tries; t++) if (run(1 + Math.floor(rnd() * (L - 1))) >= mine) as++;
  let hold = 2 * cost, inn = 0; for (let j = 0; j < L; j++) { hold += step[start + j]; inn += pos[start + j]; }
  return { made: Math.exp(mine), hold: Math.exp(hold), luck: as / tries, moves, in: inn / L, days: L };
}

export { isN, sma, smooth, ema, rma, stdev, binop, bollinger, rsi, macd, trueRange, atr, dmi, highest, lowest, stoch, donchian, supertrend, obv, heikinAshi, ichimoku, psar, cci, willr, mfi, keltner, roc, profile, floorPivots, SIG, votes, follow, cross, past, first };
