// One chart. Everything on it moves on one clock: the window, the price scale, the step of the candles and their shape.
import { $, K, rgb, DAY, HOUR, clamp, lerp, ease, easeOut, isN, near, wake, sleep, tween, motion, fit, onSize, font, HEAD, pill, glow, day, money, pct, num, plain, big, say, roll, tone } from './core.js?v=34e10657';
import { series, hours, STEP, ORDER } from './bars.js?v=34e10657';
import { heikinAshi } from './ind.js?v=34e10657';
import { STUDY } from './studies.js?v=34e10657';

const KIND = { candles: { c: 1 }, hollow: { c: 1, o: 1 }, bars: { c: 1, r: 1 }, ha: { c: 1, ha: 1 }, line: { l: 1 }, area: { l: 1, a: 1 }, base: { l: 1, b: 1 } };
const mixCol = (p) => { const a = rgb.dn.split(','), b = rgb.up.split(','); return a.map((v, i) => Math.round(lerp(+v, +b[i], p))).join(','); };
const NICE = [1, 2, 2.5, 5, 10];
const nice = (x) => { const e = 10 ** Math.floor(Math.log10(x)); return NICE.find((q) => q * e >= x * .999) * e; };

export class Chart {
  constructor(box, o = {}) {
    this.box = box; box.classList.add('chart'); box.innerHTML = '<canvas tabindex="0" role="img"></canvas><div class="hud" aria-hidden="true"></div><i class="pulse" aria-hidden="true"></i>';
    this.cv = $('canvas', box); this.hud = $('.hud', box); this.dot = $('.pulse', box);
    this.kind = o.kind || 'candles'; this.step = o.step || 'auto'; this.log = !!o.log; this.small = !!o.small; this.named = !!o.named;
    this.w = { c: 0, l: 0, a: 0, b: 0, r: 0, o: 0, ha: 0, ...KIND[this.kind] }; this.logMix = this.log ? 1 : 0; this.hue = 1;
    this.a = 0; this.b = 1; this.ta = 0; this.tb = 1; this.vel = 0; this.lo = 0; this.hi = 1; this.yman = null; this.lv = null; this.tr = null;
    this.on = {}; this.st = new Map(); this.cmp = []; this.cx = null; this.cy = null; this.ticks = { x: new Map(), y: new Map() }; this.cut = null; this.mask = false; this.pens = null; this.layers = []; this.extra = 0; this.ready = false;
    this.paint = (dt) => this.frame(dt); onSize(this.cv, () => this.poke()); this.hands();
  }
  listen(e, f) { (this.on[e] ??= []).push(f); return this; }
  tell(e, x) { for (const f of this.on[e] || []) f(x, this); }
  poke() { wake(this.paint); }

  // ---- what is shown
  async set(id, o = {}) {
    const my = (this.asked = {}); const S = await series(id); if (this.asked !== my) return false;
    const old = this.S, days = o.span ?? (old ? this.tb - this.ta : null); if (old && this.geo?.length && !motion.calm) this.ghost = this.geo.slice(); else this.ghost = null;
    this.S = S; this.m = S.m; this.yman = null; this.lv = null; this.tr = null; this.cut = null; this.ticks.x.clear(); this.ticks.y.clear();
    if (S.flat && !KIND[this.kind].l) { this.was = this.kind; this.kind = 'area'; } else if (!S.flat && this.was) { this.kind = this.was; this.was = null; }
    const view = o.view ? [S.u(o.view[0]), S.u(o.view[1])] : null;
    if (view) { this.ta = view[0]; this.tb = view[1]; } else if (old && old.monthly === S.monthly && days && !o.span) this.last(days, true); else if (o.span) this.span(o.span, true); else this.span(this.start(), true);
    this.a = this.ta; this.b = this.tb; this.vel = 0; this.lo = null; this.born = 0; this.ready = true; this.near(); this.label(); this.tell('market', S.m); this.poke(); return true;
  }
  start() { return this.S.monthly ? 240 : Math.min(this.S.n, this.small ? 90 : this.cv.clientWidth < 560 ? 75 : 170); }
  get W() { return Math.max(40, this.cv.clientWidth - this.axis()); }
  axis() { return this._ax || 62; }
  room() { return this.small ? .05 : .07; }          // empty space right of the last bar
  last(n, now) { const e = this.cut ?? this.S.end, w = n * (1 + this.room()); this.fly(e - n, e - n + w, now ? 0 : 1); }
  span(k, now) {
    const S = this.S, e = this.cut ?? S.end; let n;
    if (k === 'all') n = e; else if (k === 'ytd') { const y = new Date(S.t(e - 1)).getUTCFullYear(); n = e - S.u(Date.UTC(y, 0, 1)); } else if (typeof k === 'string') { const days = { '1d': 1, '1w': 7, '1m': 30.5, '3m': 91.5, '6m': 183, '1y': 365.25, '5y': 1826, '10y': 3652 }[k]; n = e - S.u(S.t(e) - days * DAY); } else n = k;
    n = clamp(n, S.monthly ? 6 : .25, Math.max(e, 2)); if (n < 12) hours(S).then(() => { if (this.S === S) { const q = this.cut ?? S.end; if (k !== 'all') this.fly(q - n, q + n * this.room(), 1); this.poke(); } });
    this.fly(e - n, e + n * this.room(), now ? 0 : 1); this.spanKey = k;
  }
  // the same chart once more, settled, at any size and sharpness: for the picture to keep
  portrait(w, h, sharp) {
    const c = this.cv, css = c.style.cssText, was = { ...this }; c.style.cssText = `position:absolute;inset:auto;left:0;top:0;width:${w}px;height:${h}px;max-width:none`;
    Object.assign(this, { tell() {}, sharp, head: 0, ticks: { x: new Map(), y: new Map() }, ghost: null, cx: null, cy: null, vel: 0, lo: null }); for (let i = 0; i < 4; i++) this.frame(9);
    const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; o.getContext('2d').drawImage(c, 0, 0);
    c.style.cssText = css; delete this.tell; delete this.sharp; Object.assign(this, was); this.frame(0); this.poke(); return o;
  }
  // new prices came: if the end was in the window, the window goes along with it
  grown(end) { const d = this.S.end - end; if (d > 0 && this.cut === null && end >= this.ta && end <= this.tb && !this.drag) { this.ta += d; this.tb += d; } this.label(); this.poke(); }
  // a camera move to a window of the ruler
  fly(a, b, how = 1) { this.ta = a; this.tb = b; this.vel = 0; this.yman = null; if (!how) { this.a = a; this.b = b; } this.speed = how === 2 ? 2.6 : 9; this.spanKey = null; this.poke(); }
  setKind(k) { this.kind = this.S?.flat && !KIND[k].l ? 'area' : k; this.was = null; this.poke(); }
  setStep(k) { this.step = k; if (k === 'h' || k === 'h4') hours(this.S).then(() => { const S = this.S; if (S.lv.h && this.tb - this.ta > 24) this.last(k === 'h' ? 5 : 20); this.poke(); }); else if (k !== 'auto') { const L = this.S.lv[k]; if (L) { const n = clamp((this.tb - this.ta) / L.span, 40, 160) * L.span; if (n > this.tb - this.ta) this.last(Math.min(n, this.S.n)); } } this.poke(); }
  setLog(v) { this.log = v; this.yman = null; this.poke(); }
  study(k, on, p) { if (on === false) { const s = this.st.get(k); if (s) s.off = 1; } else { const d = STUDY[k], s = this.st.get(k); if (s) { s.off = 0; if (p) Object.assign(s.p, p); } else this.st.set(k, { d, k, p: { ...Object.fromEntries((d.p || []).map((q) => [q[0], q[1]])), ...p }, v: 0, off: 0, lo: null, hi: null }); } this.poke(); }
  has(k) { const s = this.st.get(k); return !!s && !s.off; }
  async compare(ids) {
    const all = await Promise.all(ids.map(series)); const C = [K.gold, K.vio, K.blue, '#ffa06b'];
    const used = new Set(this.cmp.filter((c) => ids.includes(c.id)).map((c) => c.col)); this.cmp = all.map((S) => this.cmp.find((c) => c.id === S.m.i) || { id: S.m.i, S, v: 0, col: C.find((c) => !used.has(c) && used.add(c)) || C[3], memo: {} }); this.poke();
  }

  // ---- places
  x(u) { return (u - this.a) * this.px; }
  u(x) { return this.a + x / this.px; }
  yf(p) { const A = (p - this.lo) / (this.hi - this.lo); if (!this.logMix || this.lo <= 0) return A; const B = p > 0 ? (Math.log(p) - this.ll) / (this.lh - this.ll) : -9; return this.logMix >= 1 ? B : lerp(A, B, this.logMix); }
  y(p) { return this.top + (this.bot - this.top) * (1 - this.yf(p)); }
  p(y) { const f = 1 - (y - this.top) / (this.bot - this.top); return this.log && this.lo > 0 ? Math.exp(this.ll + f * (this.lh - this.ll)) : this.lo + f * (this.hi - this.lo); }
  has_(k) { return !!this.S.lv[k]; }
  steps() { return ORDER.filter((k) => (k === 'h' || k === 'h4' ? this.S.m.h && !this.S.flat : this.S.lv[k])); }
  near() { if (this.S.m.h && !this.S.lv.h && this.tb - this.ta < 26) { const S = this.S; hours(S).then(() => { if (this.S === S) this.poke(); }); } }
  pick() {
    const S = this.S; if (this.step !== 'auto' && S.lv[this.step]) return this.step;
    const line = this.kind === 'line' || this.kind === 'area' || this.kind === 'base', min = line ? 1.7 : this.small ? 3.4 : this.W < 900 ? 3 : 4.2; let r = null;
    for (const k of ORDER) { const L = S.lv[k]; if (!L) continue; r = k; if ((k === 'h' || k === 'h4') && this.ta < L.u0[0] - .5 && this.tb > L.u0[0]) { if (this.ta < L.u0[0] - (this.tb - this.ta) * .04) continue; } if (k.startsWith('h') && this.tb < L.u0[0]) continue; const w = L.span * this.W / (this.tb - this.ta); if (w >= (k === this.lv ? min * .82 : min)) return k; }
    return r;
  }
  // the bars of a step as they stand now: with the replay's cut and half-made last bar
  bar(L, i) {
    const o = L.o[i], h = L.h[i], l = L.l[i], c = L.c[i]; if (this.cut === null || L.u1[i] <= this.cut) return [o, h, l, c, L.v[i]];
    const q = clamp((this.cut - L.u0[i]) / (L.u1[i] - L.u0[i]), 0, 1), A = c >= o ? [o, l, h, c] : [o, h, l, c], d = [Math.abs(A[1] - A[0]), Math.abs(A[2] - A[1]), Math.abs(A[3] - A[2])], D = d[0] + d[1] + d[2] || 1; let r = q * D, k = 0; while (k < 2 && r > d[k]) r -= d[k++];
    const p = lerp(A[k], A[k + 1], d[k] ? clamp(r / d[k], 0, 1) : 1), past = [A[0], ...A.slice(1, k + 1), p]; return [o, Math.max(...past), Math.min(...past), p, L.v[i] * q];
  }
  now() { const L = this.S.lv[this.lv || this.S.base], e = this.cut ?? this.S.end, i = this.S.at(L.k, Math.min(e, this.S.n) - 1e-9); return this.bar(L, i)[3]; }
  seen(L) { const e = this.cut ?? 1e9, r = this.a + this.W / this.px, i0 = Math.max(0, this.S.at(L.k, this.a - L.span)), i1 = this.S.at(L.k, Math.min(r, e - 1e-9)); return [i0, i1]; }

  frame(dt) {
    if (!this.ready || !this.cv.clientWidth) return false;
    const S = this.S, [g, W0, H0] = fit(this.cv, 2, this.sharp); this.g = g; this.H0 = H0; let live = false; const W = this.W; this.born += dt;
    // the window
    if (this.vel && !this.drag) { const d = this.vel * dt; this.ta += d; this.tb += d; this.a += d; this.b += d; this.vel *= Math.exp(-3.6 * dt); if (Math.abs(this.vel) < (this.tb - this.ta) * .01 || motion.calm) this.vel = 0; live = true; }
    if (!this.drag && !this.vel) this.bounds();
    const sp = this.speed || 9; this.a = near(this.a, this.ta, sp, dt); this.b = near(this.b, this.tb, sp, dt); const wide = this.b - this.a; if (Math.abs(this.a - this.ta) + Math.abs(this.b - this.tb) > wide * 4e-4) live = true; else { this.a = this.ta; this.b = this.tb; }
    this.px = W / (this.b - this.a);
    // the kind of picture, and the scale
    const want = KIND[this.kind]; for (const k in this.w) { const v = near(this.w[k], want[k] || 0, 9, dt); if (Math.abs(v - (want[k] || 0)) > .004) live = true; this.w[k] = Math.abs(v - (want[k] || 0)) < .004 ? want[k] || 0 : v; }
    const lg = this.log ? 1 : 0; this.logMix = near(this.logMix, lg, 8, dt); if (Math.abs(this.logMix - lg) > .003) live = true; else this.logMix = lg;
    // the step of the candles: when it changes, small ones run together into big ones, or big ones break up
    const k = this.pick(); if (this.lv === null) { this.lv = k; this.tell('step', k); } if (k !== this.lv) { const f = ORDER.indexOf(k) > ORDER.indexOf(this.lv); this.tr = { fine: f ? this.lv : k, coarse: f ? k : this.lv, p: f ? 0 : 1, to: f ? 1 : 0 }; this.lv = k; this.tell('step', k); }
    if (this.tr) { const t = this.tr; t.p = near(t.p, t.to, 8.5, dt); if (Math.abs(t.p - t.to) < .012 || motion.calm) this.tr = null; else live = true; }
    // panes under the chart
    const foot = this.small ? 20 : 26, lows = [...this.st.values()].filter((s) => s.d.low && !(s.d.vol && S.flat)); for (const s of this.st.values()) { s.v = near(s.v, s.off ? 0 : 1, 8, dt); if (Math.abs(s.v - (s.off ? 0 : 1)) > .004) live = true; else { s.v = s.off ? 0 : 1; if (s.off) this.st.delete(s.k); } }
    const ph = clamp((H0 - 180) / Math.max(3.2, lows.length + 1.6), 46, 104); let y = H0 - foot; for (let i = lows.length - 1; i >= 0; i--) { const s = lows[i], h = ph * ease(s.v); y -= h; s.y0 = y; s.y1 = y + h; }
    this.top = this.small ? 30 : Math.max(58, this.head || 0); this.bot = y - 8; this.foot = H0 - foot; this.right = W;
    // the price range
    const L = S.lv[this.lv], [i0, i1] = this.seen(L); this.range(L, i0, i1, dt) && (live = true);
    if (i1 < i0) { this.dot.hidden = true; return live; }
    g.save(); g.beginPath(); g.rect(0, this.top - 12, W, H0); g.clip();
    live = this.gridX(dt) || live; live = this.gridY(dt) || live;
    for (const f of this.layers) if (f.under && f.draw(this, g, dt)) live = true;
    for (const s of this.st.values()) if (!s.d.low && s.d.back) { if (s.d.back(this, g, s)) live = true; }
    this.cloud(g);
    live = this.prices(g, dt) || live;
    for (const s of this.st.values()) if (!s.d.low) this.lines(g, s);
    live = this.others(g, dt) || live;
    for (const f of this.layers) if (!f.under && f.draw(this, g, dt)) live = true;
    if (this.pens?.draw(this, g, dt)) live = true;
    for (const s of lows) live = this.pane(g, s, dt) || live;
    this.cross(g); g.restore();
    live = this.labels(g, dt) || live; this.mark(); this.tell('frame', dt);
    return live || !!this.drag || this.cut !== null && this.playing;
  }
  bounds() {
    const w = this.tb - this.ta, S = this.S, e = this.cut ?? S.end, max = Math.max(e * 1.12, 8), min = S.m.h ? .2 : S.monthly ? 5 : 5; let a = this.ta, b = this.tb;
    if (w > max) { const c = (a + b) / 2; a = c - max / 2; b = c + max / 2; } if (w < min) { const c = (a + b) / 2; a = c - min / 2; b = c + min / 2; }
    const q = b - a, r = e + q * Math.max(.45, this.extra), l = -q * .25; if (b > r) { a -= b - r; b = r; } if (a < l && b - a < max * .99) { b += l - a; a = l; } this.ta = a; this.tb = b;
  }
  range(L, i0, i1, dt) {
    let lo = 1e300, hi = -1e300; const f = this.w.c < .5 || this.S.flat;
    const step = Math.max(1, Math.floor((i1 - i0) / 4000));
    for (let i = i0; i <= i1; i += step) { const q = this.bar(L, i); if (f) { if (q[3] < lo) lo = q[3]; if (q[3] > hi) hi = q[3]; } else { if (q[2] < lo) lo = q[2]; if (q[1] > hi) hi = q[1]; } }
    for (const s of this.st.values()) if (!s.d.low && s.d.fit && !s.off) { const z = s.d.fit(this, s); if (z) { lo = Math.min(lo, z[0]); hi = Math.max(hi, z[1]); } }
    for (const l of this.layers) if (l.fit) { const z = l.fit(this); if (z) { lo = Math.min(lo, z[0]); hi = Math.max(hi, z[1]); } }
    if (this.cmp.length && this.pbase) for (const c of this.cmp) { const z = this.cmpRange(c); if (z) { lo = Math.min(lo, z[0]); hi = Math.max(hi, z[1]); } }
    if (!(hi > lo)) { const m = Math.abs(hi) || 1; lo -= m * .01; hi += m * .01; }
    const pad = .07; if (this.log && lo > 0) { const a = Math.log(lo), b = Math.log(hi), d = (b - a) * pad; lo = Math.exp(a - d); hi = Math.exp(b + d); } else { const d = (hi - lo) * pad; const pos = lo > 0; lo -= d; hi += d; if (pos && lo <= 0) lo = (lo + d) * .5; }
    if (this.yman) { lo = this.yman[0]; hi = this.yman[1]; }
    let live = false; if (this.lo === null || !isN(this.lo)) { this.lo = lo; this.hi = hi; } else { const s = hi - lo; const q = this.yman ? 60 : 10; this.lo = near(this.lo, lo, lo < this.lo ? q * 1.9 : q, dt); this.hi = near(this.hi, hi, hi > this.hi ? q * 1.9 : q, dt); if (Math.abs(this.lo - lo) + Math.abs(this.hi - hi) > s * .002) live = true; else { this.lo = lo; this.hi = hi; } }
    if (this.lo > 0) { this.ll = Math.log(this.lo); this.lh = Math.log(this.hi); } else if (this.logMix) this.logMix = 0; return live;
  }

  // ---- the candles, the line, and everything between the two
  prices(g, dt) {
    const S = this.S, t = this.tr, L = S.lv[t ? t.fine : this.lv], P = t ? S.lv[t.coarse] : null, m = t ? ease(t.p) : 0, [i0, i1] = this.seen(L), w = this.w, geo = [], y = (v) => this.y(v);
    const HA = w.ha > .003 ? this.ha(L) : null; const old = this.ghost, mz = old ? easeOut(this.born / .55) : 1, grow = !old && this.born < .9 && !motion.calm; let live = false; if (old) { if (mz >= 1) this.ghost = null; else live = true; } if (grow) live = true;
    let j = P ? S.at(P.k, L.u0[i0]) : 0; if (j < 0) j = 0; const q = 1 - w.c, cut = this.cut ?? 1e18, edge = this.W, mid = (this.top + this.bot) / 2; let bp = null, bpP = null;
    const every = Math.max(1, Math.floor((i1 - i0) / (this.W * 2)));
    for (let i = i0; i <= i1; i += every) {
      let [o, h, l, c] = this.bar(L, i), a = L.u0[i], b = L.u1[i];
      if (HA) { o = lerp(o, HA.o[i], w.ha); h = lerp(h, HA.h[i], w.ha); l = lerp(l, HA.l[i], w.ha); c = lerp(c, HA.c[i], w.ha); }
      let up = c >= o;
      if (P) { while (j < P.u0.length - 1 && P.u0[j + 1] <= a + 1e-9) j++; if (bp !== j) { bp = j; bpP = this.bar(P, j); } const z = bpP; o = lerp(o, z[0], m); h = lerp(h, z[1], m); l = lerp(l, z[2], m); c = lerp(c, z[3], m); a = lerp(a, P.u0[j], m); b = lerp(b, Math.min(P.u1[j], Math.max(cut, P.u0[j] + .01)), m); if (m > .5) up = z[3] >= z[0]; }
      let x0 = this.x(a), x1 = this.x(b), xc = (x0 + x1) / 2, yo = y(lerp(o, c, q)), yh = y(lerp(h, c, q)), yl = y(lerp(l, c, q)), yc = y(c);
      if (grow) { const z = easeOut(this.born / .5 - (xc / edge) * .7); yo = lerp(mid, yo, z); yh = lerp(mid, yh, z); yl = lerp(mid, yl, z); yc = lerp(mid, yc, z); }
      geo.push([xc, yo, yh, yl, yc, up, x1 - x0]);
    }
    if (old && mz < 1) { const n = geo.length, k = old.length; for (let i = 0; i < n; i++) { const z = old[k - n + i], G = geo[i]; if (z) for (const s of [1, 2, 3, 4]) G[s] = lerp(z[s], G[s], mz); else { const v = lerp(mid, G[4], mz); for (const s of [1, 2, 3]) G[s] = lerp(v, G[s], mz); } } }
    this.geo = geo; const n = geo.length; if (!n) return live;
    // colour of the line: by where the window began
    const up = geo[n - 1][4] <= geo[0][4] ? 1 : 0; this.hue = near(this.hue, up, 6, dt); if (Math.abs(this.hue - up) > .01) live = true; else this.hue = up;
    if (w.c > .004) this.candles(g, geo, w, P ? m : 0);
    if (w.l > .004) this.line(g, geo, w);
    // the numbers of each candle, once they are wide enough to carry them
    const cw = geo[Math.floor(n / 2)][6]; if (w.c > .9 && cw > 70 && !this.small && !this.mask) this.figures(g, geo, L, i0, clamp((cw - 70) / 30, 0, 1));
    return live;
  }
  candles(g, geo, w, m) {
    const al = w.c, W = this.right, hov = this.hovX; for (const side of [1, 0]) {
      const col = side ? rgb.up : rgb.dn; g.fillStyle = `rgba(${col},${al * .95})`; g.beginPath(); let hollow = [];
      for (let i = 0; i < geo.length; i++) {
        const G = geo[i]; if (G[5] !== !!side && G[5] !== side) continue; const cw = G[6]; if (G[0] < -cw || G[0] > W + cw) continue;
        const bw = Math.max(1, cw > 3 ? Math.floor(cw * (cw > 12 ? .74 : .7)) : cw * .8), x = G[0], ww = bw >= 9 ? 1.6 : 1; let y0 = Math.min(G[1], G[4]), y1 = Math.max(G[1], G[4]); if (y1 - y0 < 1) { const c = (y0 + y1) / 2; y0 = c - .5; y1 = c + .5; }
        g.rect(x - ww / 2, G[2], ww, Math.max(.5, y0 - G[2])); g.rect(x - ww / 2, y1, ww, Math.max(.5, G[3] - y1));
        const r = w.r; if (r > .5 && bw > 2) { g.rect(x - bw / 2, G[1] - .8, bw / 2, 1.6); g.rect(x, G[4] - .8, bw / 2, 1.6); g.rect(x - ww / 2, y0, ww, y1 - y0); }
        else { const b2 = lerp(bw, ww, r); if (side && w.o > .5 && bw > 3) hollow.push([x - b2 / 2 + .6, y0 + .6, b2 - 1.2, Math.max(.6, y1 - y0 - 1.2)]); else g.rect(x - b2 / 2, y0, b2, y1 - y0); }
      }
      g.fill(); if (hollow.length) { g.strokeStyle = `rgba(${col},${al})`; g.lineWidth = 1.2; g.beginPath(); for (const h of hollow) g.rect(...h); g.stroke(); }
    }
    const G = geo[geo.length - 1]; if (G && !this.small && al > .5) glow(g, G[0], G[4], 26, G[5] ? rgb.up : rgb.dn, .5 * al);
  }
  line(g, geo, w) {
    const col = this.cmp.length ? rgb.ink : mixCol(this.hue), al = w.l, path = () => { g.beginPath(); for (let i = 0; i < geo.length; i++) i ? g.lineTo(geo[i][0], geo[i][4]) : g.moveTo(geo[i][0], geo[i][4]); }, bot = this.bot + 8, last = geo[geo.length - 1];
    g.lineJoin = 'round'; g.lineCap = 'round';
    if (w.a > .004) { const z = g.createLinearGradient(0, this.top, 0, bot); z.addColorStop(0, `rgba(${col},${.34 * w.a * al})`); z.addColorStop(1, `rgba(${col},0)`); path(); g.lineTo(last[0], bot); g.lineTo(geo[0][0], bot); g.closePath(); g.fillStyle = z; g.fill(); }
    const draw = (c, a) => { g.strokeStyle = `rgba(${c},${.13 * a})`; g.lineWidth = 7; path(); g.stroke(); g.strokeStyle = `rgba(${c},${a})`; g.lineWidth = this.small ? 1.6 : 2; g.stroke(); };
    if (w.b > .004) {
      const y0 = this.y(this.S.lv[this.lv].c[Math.max(0, this.S.at(this.lv, this.a))]) , yb = clamp(isN(y0) ? y0 : (this.top + this.bot) / 2, this.top - 20, bot); this.baseY = yb;
      for (const s of [1, 0]) { const c = s ? rgb.up : rgb.dn; g.save(); g.beginPath(); s ? g.rect(0, 0, this.right, yb) : g.rect(0, yb, this.right, bot - yb + 40); g.clip(); const z = g.createLinearGradient(0, s ? this.top : bot, 0, yb); z.addColorStop(0, `rgba(${c},${.32 * w.b * al})`); z.addColorStop(1, `rgba(${c},.02)`); path(); g.lineTo(last[0], yb); g.lineTo(geo[0][0], yb); g.closePath(); g.fillStyle = z; g.fill(); draw(c, al * w.b); g.restore(); }
      g.strokeStyle = `rgba(${rgb.soft},${.5 * w.b})`; g.setLineDash([2, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(0, yb); g.lineTo(this.right, yb); g.stroke(); g.setLineDash([]);
    }
    if (w.b < .996) draw(col, al * (1 - w.b));
    if (!this.small) glow(g, last[0], last[4], 30, col, .6 * al);
  }
  figures(g, geo, L, i0, a) {
    g.font = font(13, 600); g.textBaseline = 'middle'; for (let i = 0; i < geo.length; i++) {
      const G = geo[i], [o, h, l, c] = this.bar(L, i0 + i); if (G[0] < -60 || G[0] > this.right + 60) continue; const T = (v, y, al, ink) => { g.textAlign = al; g.fillStyle = `rgba(${ink},${a})`; g.fillText(money(v, this.m), G[0] + (al === 'center' ? 0 : al === 'left' ? 6 : -6), y); };
      T(h, G[2] - 9, 'center', rgb.ink); T(l, G[3] + 10, 'center', rgb.ink); if (Math.abs(G[1] - G[4]) > 30) { const s = G[5] ? 1 : -1; T(c, G[4] + s * 10, 'center', '7,9,20'); T(o, G[1] - s * 10, 'center', '7,9,20'); }
    }
  }
  mp(v) { return num(100 * v / (this.maskBase || 1), 1); }      // a hidden market is shown with its first price as 100
  ha(L) { return (L.ha ??= heikinAshi(L.o, L.h, L.l, L.c)); }

  // ---- indicators on their own step: days, unless a step is locked
  studyStep() { return this.step !== 'auto' && this.S.lv[this.step] ? this.step : this.S.base; }
  calc(s) { const k = this.studyStep(), id = s.k + k + JSON.stringify(s.p); let r = this.S.memo.get(id); if (!r) { if (this.S.memo.size > 160) this.S.memo.clear(); r = s.d.calc(this.S.lv[k], s.p, k, this.m); this.S.memo.set(id, r); } return r; }
  walk(L, f) { const [i0, i1] = this.seen(L); for (let i = Math.max(0, i0 - 1); i <= Math.min(L.t.length - 1, i1 + 1); i++) { if (this.cut !== null && L.u1[i] > this.cut + 1e-9) break; f(i, this.x((L.u0[i] + L.u1[i]) / 2)); } }
  trace(g, L, v, y, step) { g.beginPath(); let on = false, py = 0; this.walk(L, (i, x) => { const q = v[i]; if (!isN(q) || y === this.yy && this.logMix && q <= 0) { on = false; return; } const Y = y(q); if (on && step) g.lineTo(x, py); on ? g.lineTo(x, Y) : g.moveTo(x, Y); on = true; py = Y; }); g.stroke(); }
  lines(g, s) {
    const L = this.S.lv[this.studyStep()], r = this.calc(s), d = s.d, y = (this.yy = (v) => this.y(v)); g.lineJoin = 'round'; g.globalAlpha = s.v;
    if (d.fill) { const [A, B, col] = d.fill; g.beginPath(); let P = []; this.walk(L, (i, x) => { if (isN(r[A][i]) && isN(r[B][i])) P.push([x, y(r[A][i]), y(r[B][i])]); }); P.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); for (let i = P.length - 1; i >= 0; i--) g.lineTo(P[i][0], P[i][2]); g.fillStyle = `rgba(${col},.08)`; g.fill(); }
    for (const [k, , col, thin] of d.L || []) { g.strokeStyle = col; g.lineWidth = thin ? 1 : 1.8; if (thin) g.setLineDash([3, 4]); this.trace(g, L, r[k], y, d.step); g.setLineDash([]); }
    if (d.side) { for (const w of [1, -1]) { g.strokeStyle = w > 0 ? K.up : K.dn; g.lineWidth = 2; this.trace(g, L, r.line.map((v, i) => (r.dir[i] === w ? v : null)), y); } }
    if (d.dots) { this.walk(L, (i, x) => { if (!isN(r.line[i])) return; g.fillStyle = r.dir[i] > 0 ? K.up : K.dn; g.beginPath(); g.arc(x, y(r.line[i]), 1.8, 0, 7); g.fill(); }); }
    d.over?.(this, g, s, r, L); g.globalAlpha = 1;
  }
  cloud(g) { const s = this.st.get('ichi'); if (!s) return; const L = this.S.lv[this.studyStep()], r = this.calc(s), n = L.t.length; let P = []; this.walk(L, (i, x) => { if (isN(r.a[i]) && isN(r.b[i])) P.push([x, r.a[i], r.b[i]]); }); if (this.cut === null) { const sp = L.span, e = L.u1[n - 1]; for (let j = 0; j < (r.nextA || []).length; j++) if (isN(r.nextA[j]) && isN(r.nextB[j])) P.push([this.x(e + (j + .5) * sp), r.nextA[j], r.nextB[j]]); } for (const w of [1, 0]) { g.fillStyle = `rgba(${w ? rgb.up : rgb.dn},${.13 * s.v})`; g.beginPath(); for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; if ((b[1] >= b[2]) !== !!w) continue; g.moveTo(a[0], this.y(a[1])); g.lineTo(b[0] + .6, this.y(b[1])); g.lineTo(b[0] + .6, this.y(b[2])); g.lineTo(a[0], this.y(a[2])); } g.fill(); } }
  pane(g, s, dt) {
    const d = s.d, vol = d.k === 'vol', L = this.S.lv[vol ? this.lv : this.studyStep()], r = vol ? null : this.calc(s), [i0, i1] = this.seen(L); let lo = d.min ?? 1e300, hi = d.max ?? -1e300, live = false; const h = s.y1 - s.y0; if (h < 6) return false;
    const val = vol ? (i) => { const q = this.bar(L, i); return q[4] * q[3]; } : null;
    if (d.min === undefined || d.max === undefined) for (let i = i0; i <= i1; i++) { if (vol) { const v = val(i); if (v > hi) hi = v; } else for (const [k] of [...d.L, ...(d.hist ? [[d.hist]] : [])]) { const v = r[k][i]; if (!isN(v)) continue; if (d.min === undefined && v < lo) lo = v; if (d.max === undefined && v > hi) hi = v; } }
    const none = lo > 1e299 || hi < -1e299; if (none) { lo = d.min ?? 0; hi = Math.max(lo + 1, d.max ?? 1); } if (d.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); } if (!(hi > lo)) { hi = lo + (Math.abs(lo) * .01 || 1); } if (d.min === undefined) lo -= (hi - lo) * .08; if (d.max === undefined) hi += (hi - lo) * .08;
    if (s.lo === null || none || s.none) { s.lo = lo; s.hi = hi; s.none = none; } else { s.lo = near(s.lo, lo, 11, dt); s.hi = near(s.hi, hi, 11, dt); if (Math.abs(s.lo - lo) + Math.abs(s.hi - hi) > (hi - lo) * .003) live = true; }
    const top = s.y0 + (this.small ? 4 : 17), y = (v) => s.y1 - 4 - (s.y1 - 4 - top) * (v - s.lo) / (s.hi - s.lo); s.yf = y;
    g.save(); g.beginPath(); g.rect(0, s.y0, this.right, h); g.clip(); g.globalAlpha = s.v; g.fillStyle = K.line; g.fillRect(0, s.y0, this.right, 1);
    for (const v of d.G || []) { const Y = y(v); g.strokeStyle = `rgba(${rgb.soft},.3)`; g.lineWidth = 1; g.setLineDash([2, 5]); g.beginPath(); g.moveTo(0, Y); g.lineTo(this.right, Y); g.stroke(); g.setLineDash([]); }
    if (d.G?.length === 2) { g.fillStyle = `rgba(${rgb.soft},.05)`; g.fillRect(0, y(d.G[1]), this.right, y(d.G[0]) - y(d.G[1])); }
    if (vol) { const bw = Math.max(1, Math.floor(L.span * this.px * .7)); for (const side of [1, 0]) { g.fillStyle = `rgba(${side ? rgb.up : rgb.dn},.5)`; g.beginPath(); for (let i = i0; i <= i1; i++) { const q = this.bar(L, i); if ((q[3] >= q[0]) !== !!side || !q[4]) continue; const x = this.x((L.u0[i] + L.u1[i]) / 2), Y = y(q[4] * q[3]); g.rect(x - bw / 2, Y, bw, s.y1 - Y); } g.fill(); } }
    if (d.hist) { const bw = Math.max(1, Math.floor(L.span * this.px * .6)), z = y(0); this.walk(L, (i, x) => { const v = r[d.hist][i]; if (!isN(v)) return; g.fillStyle = `rgba(${v >= 0 ? rgb.up : rgb.dn},.5)`; const Y = y(v); g.fillRect(x - bw / 2, Math.min(Y, z), bw, Math.max(1, Math.abs(Y - z))); }); }
    if (r) for (const [k, , col, thin] of d.L) { g.strokeStyle = col; g.lineWidth = thin ? 1.1 : 1.7; g.lineJoin = 'round'; this.trace(g, L, r[k], y); }
    g.restore(); return live;
  }

  // ---- other markets, all starting from the same place
  align(c, k) {
    if (c.memo[k]) return c.memo[k]; const L = this.S.lv[k], O = c.S.lv[k] && k[0] !== 'h' ? c.S.lv[c.S.base] : c.S.lv.h && k[0] === 'h' ? c.S.lv.h : c.S.lv[c.S.base], out = new Array(L.t.length).fill(null); let j = -1; const T = O.t, step = k === 'h' ? HOUR : k === 'h4' ? 4 * HOUR : 0;
    for (let i = 0; i < L.t.length; i++) { const e = step ? L.t[i] + step - 1 : this.S.t(L.u1[i] - 1e-6) + 12 * HOUR; while (j < T.length - 1 && T[j + 1] <= e) j++; if (j >= 0) out[i] = O.c[j]; } return (c.memo[k] = out);
  }
  others(g, dt) {
    if (!this.cmp.length) { this.pbase = null; return false; } const k = this.lv, L = this.S.lv[k], [i0, i1] = this.seen(L); let live = false; const b = clamp(this.S.at(k, this.from !== undefined && this.from !== null ? this.from : Math.max(0, this.a)), 0, L.t.length - 1); this.pbase = L.c[Math.max(i0, b)] ?? L.c[0]; this.bi = Math.max(i0, b);
    for (const c of this.cmp) {
      c.v = near(c.v, 1, 5, dt); if (c.v < .995) live = true; else c.v = 1; const v = this.align(c, k); let z = this.bi; while (z <= i1 && !isN(v[z])) z++; if (z > i1) { c.r = null; continue; } c.r = this.pbase * (isN(L.c[z]) ? L.c[z] / this.pbase : 1) / v[z]; if (z === this.bi) c.r = this.pbase / v[z];
      const seen = lerp(0, this.right, easeOut(c.v)); g.save(); g.beginPath(); g.rect(0, 0, seen, this.H0); g.clip(); g.lineJoin = 'round'; g.beginPath(); let on = false, ly = 0, lx = 0; for (let i = Math.max(0, i0 - 1); i <= i1; i++) { if (!isN(v[i])) continue; const x = this.x((L.u0[i] + L.u1[i]) / 2), Y = this.y(v[i] * c.r); on ? g.lineTo(x, Y) : g.moveTo(x, Y); on = true; ly = Y; lx = x; } g.strokeStyle = c.col + '30'; g.lineWidth = 6; g.stroke(); g.strokeStyle = c.col; g.lineWidth = 2; g.stroke(); g.restore(); c.y = ly; c.x = lx; c.now = v[i1]; c.d = isN(v[i1]) ? 100 * (v[i1] * c.r / this.pbase - 1) : null;
    }
    return live;
  }
  cmpRange(c) { const k = this.lv, v = this.align(c, k); if (!c.r) return null; const [i0, i1] = this.seen(this.S.lv[k]); let lo = 1e300, hi = -1e300; for (let i = i0; i <= i1; i++) if (isN(v[i])) { lo = Math.min(lo, v[i] * c.r); hi = Math.max(hi, v[i] * c.r); } return hi > 0 ? [lo, hi] : null; }

  // ---- grid and axes: marks fade in and out instead of jumping
  fade(map, want, dt) { let live = false; for (const [k, z] of map) { const w = want.has(k); z.a = near(z.a, w ? 1 : 0, 10, dt); if (w) Object.assign(z, want.get(k)); if (Math.abs(z.a - (w ? 1 : 0)) > .02) live = true; else z.a = w ? 1 : 0; if (!w && z.a <= .02) map.delete(k); } for (const [k, z] of want) if (!map.has(k)) { map.set(k, { ...z, a: this.born < .1 ? 1 : 0 }); live = true; } return live; }
  gridY(dt) {
    const want = new Map(), h = this.bot - this.top, n = Math.max(2, Math.floor(h / (this.small ? 44 : 62))), P = this.cmp.length ? this.pbase : null, f = (v) => (P ? 100 * (v / P - 1) : v), inv = (v) => (P ? P * (1 + v / 100) : v); let lo = f(this.lo), hi = f(this.hi);
    if (this.log && this.lo > 0 && this.hi / this.lo > 3 && !P) { const L = [1, 2, 5]; let q = []; for (let e = Math.floor(Math.log10(this.lo)); e <= Math.ceil(Math.log10(this.hi)); e++) for (const z of L) { const v = z * 10 ** e; if (v > this.lo && v < this.hi) q.push(v); } if (q.length > n + 2) q = q.filter((v) => /^1/.test(v.toExponential())); if (q.length > n + 2) q = q.filter((_, i) => i % 2 === 0); for (const v of q) want.set(v, { v, g: 1 }); if (q.length < 3) { const s = nice((hi - lo) / n); for (let v = Math.ceil(lo / s) * s; v < hi; v += s) want.set(+v.toPrecision(10), { v }); } }
    else { const s = nice((hi - lo) / n); for (let v = Math.ceil(lo / s) * s; v <= hi; v += s) { const k = +v.toPrecision(10); want.set(P ? k + '%' : k, { v: inv(k), q: P ? k : null, g: 0 }); } this.ystep = s; }
    const live = this.fade(this.ticks.y, want, dt), g = this.g; g.lineWidth = 1; for (const z of this.ticks.y.values()) { const y = Math.round(this.y(z.v)) + .5; if (y < this.top - 14 || y > this.bot + 6) continue; g.strokeStyle = `rgba(160,170,255,${(z.q === 0 ? .3 : .085) * z.a})`; g.beginPath(); g.moveTo(0, y); g.lineTo(this.right, y); g.stroke(); } return live;
  }
  gridX(dt) {
    const S = this.S, B = S.lv[S.base], T = B.t, want = new Map(), t0 = S.t(Math.max(0, this.a)), t1 = S.t(Math.min(this.b, S.n + (this.b - this.a) * .5)), px = this.px, gap = this.small ? 58 : 76, d = DAY / S.gap() * px; // pixels in a calendar day
    const put = (u, s, w) => { if (u < this.a - 2 / px || u > this.b) return; want.set(s + '|' + Math.round(u * 100), { u, s, w }); }, M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], mpx = S.monthly ? px : d * 30.44;
    const back = this.mask;
    if (S.monthly || mpx * .5 < gap) {
      const y0 = new Date(t0).getUTCFullYear(), y1 = new Date(t1).getUTCFullYear() + 1, every = [1, 2, 3, 6, 12, 24, 60, 120, 240].find((q) => q * mpx >= gap) || 240;
      for (let y = y0; y <= y1; y++) for (let m = 0; m < 12; m++) { if ((y * 12 + m) % every) continue; const t = Date.UTC(y, m, 1); if (t < T[0] - 40 * DAY || t > t1) continue; const u = S.monthly ? S.u(t) : Math.ceil(S.u(t) - 1e-6); if (u < 0) continue; put(u, m ? M[m] : String(y), m ? 0 : 1); }
    } else {
      const day0 = Math.max(0, Math.floor(this.a)), day1 = Math.ceil(this.b), hr = [1, 2, 3, 6, 12, 24].find((q) => q * px / 24 >= gap), every = hr ? 0 : [1, 2, 3, 7, 14].find((q) => q * d >= gap) || 14;
      // the first mark in a month carries the month's name, and in January the year
      let lm = null; const from = Math.max(0, day0 - 16); for (let i = from; i <= day1; i++) { const t = S.t(i), D = new Date(t), dn = Math.round(t / DAY), mo = D.getUTCFullYear() * 12 + D.getUTCMonth(), nw = mo !== lm, txt = nw ? `${D.getUTCDate()} ${M[D.getUTCMonth()]}${D.getUTCMonth() === 0 ? ' ' + D.getUTCFullYear() : ''}` : String(D.getUTCDate()); if (hr) { put(i, D.getUTCDate() + ' ' + M[D.getUTCMonth()], 1); if (hr < 24 && i < S.n) for (let h = hr; h < 24; h += hr) put(i + h / 24, String(h).padStart(2, '0') + ':00', 0); } else if (every < 7 ? dn % every === 0 : D.getUTCDay() === 1 && (every === 7 || Math.round((dn - 4) / 7) % 2 === 0)) { put(i, txt, nw ? 1 : 0); lm = mo; } }
    }
    if (back) want.clear();
    const live = this.fade(this.ticks.x, want, dt), g = this.g; g.lineWidth = 1; for (const z of this.ticks.x.values()) { const x = Math.round(this.x(z.u)) + .5; g.strokeStyle = `rgba(160,170,255,${(z.w ? .13 : .06) * z.a})`; g.beginPath(); g.moveTo(x, this.top - 10); g.lineTo(x, this.foot); g.stroke(); } return live;
  }
  labels(g, dt) {
    const W = this.right, f = this.small ? 12 : 13; let live = false; g.font = font(f, 500); g.textBaseline = 'middle'; g.textAlign = 'left'; let w = 40;
    const T = (z) => (z.q !== null && z.q !== undefined ? (z.q > 0 ? '+' : z.q < 0 ? '−' : '') + num(Math.abs(z.q), this.ystep < 1 ? 1 : 0) + '%' : this.mask ? this.mp(z.v) : z.g ? money(z.v, this.m, z.v >= 1 ? 0 : -Math.floor(Math.log10(z.v) + 1e-9)) : money(z.v, this.m, this.dec()));
    const now = this.now(), y = clamp(this.y(now), this.top - 14, this.bot + 4), busy = [y, ...this.cmp.map((c) => (isN(c.y) ? c.y : -99)), this.cy !== null && this.cx !== null ? this.cy : -99];
    for (const z of this.ticks.y.values()) { const y = this.y(z.v); if (y < this.top - 12 || y > this.bot + 4 || busy.some((b) => Math.abs(b - y) < 15)) continue; const s = T(z); w = Math.max(w, g.measureText(s).width); g.fillStyle = `rgba(${rgb.soft},${z.a})`; g.fillText(s, W + 9, y); }
    // the axis grows and shrinks with its longest number
    const need = Math.ceil(Math.max(w, this.tagW || 0)) + 18; if (!this._ax || this.born < .05) this._ax = need; else { const n = near(this._ax, need, 9, dt); if (Math.abs(n - need) > .5) live = true; this._ax = Math.abs(n - need) < .5 ? need : n; }
    g.textAlign = 'center'; const kept = []; for (const z of [...this.ticks.x.values()].sort((a, b) => b.w - a.w)) { const x = this.x(z.u), tw = g.measureText(z.s).width / 2 + 7; if (x < tw - 6 || x > W - 6 || kept.some((k) => Math.abs(k[0] - x) < k[1] + tw)) continue; kept.push([x, tw]); g.fillStyle = z.w ? `rgba(${rgb.ink},${z.a})` : `rgba(${rgb.soft},${z.a})`; g.font = font(f, z.w ? 600 : 500); g.fillText(z.s, x, this.foot + (this.H0 - this.foot) / 2 + 1); }
    // now, and the other markets
    const L = this.S.lv[this.lv], col = this.cmp.length ? K.ink : this.dayUp() ? K.up : K.dn, tags = [[y, this.cmp.length && this.pbase ? pct(100 * (now / this.pbase - 1), 1) : this.mask ? this.mp(now) : money(now, this.m), col, '#070914']];
    for (const c of this.cmp) if (isN(c.y) && c.r) tags.push([clamp(c.y, this.top - 14, this.bot + 4), pct(c.d ?? 0, 1), c.col, '#070914']); tags.sort((a, b) => a[0] - b[0]); for (let i = 1; i < tags.length; i++) if (tags[i][0] - tags[i - 1][0] < 21) tags[i][0] = tags[i - 1][0] + 21;
    g.strokeStyle = col; g.globalAlpha = .55; g.setLineDash([2, 4]); g.beginPath(); g.moveTo(Math.min(this.x(Math.min(this.cut ?? this.S.end, this.S.n)), W), Math.round(y) + .5); g.lineTo(W, Math.round(y) + .5); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    g.font = font(f, 600); g.textAlign = 'left'; this.tagW = 0; for (const [ty, s, c, ink] of tags) { const tw = g.measureText(s).width; this.tagW = Math.max(this.tagW, tw); this.tag(g, W + 1, ty, tw + 15, 20, c); g.fillStyle = ink; g.fillText(s, W + 9, ty + .5); }
    for (const s of this.st.values()) if (s.d.low && s.v > .5 && s.y1 > s.y0) this.paneText(g, s);
    if (this.cx !== null && this.cy !== null && !this.small) { if (this.cy > this.top - 12 && this.cy < this.bot + 6) { const v = this.p(this.cy), s = this.cmp.length && this.pbase ? pct(100 * (v / this.pbase - 1), 1) : this.mask ? this.mp(v) : money(v, this.m, this.dec(1)); g.font = font(f, 600); const tw = g.measureText(s).width; g.textAlign = 'left'; this.tag(g, W + 1, this.cy, tw + 15, 20, K.ink); g.fillStyle = '#070914'; g.fillText(s, W + 9, this.cy + .5); } const s = this.when(this.hovU); if (s) { g.textAlign = 'center'; const tw = g.measureText(s).width + 18, x = clamp(this.hovX, tw / 2, W - tw / 2); g.fillStyle = K.ink; pill(g, x - tw / 2, this.foot + 2, tw, 21, 3); g.fill(); g.fillStyle = '#070914'; g.fillText(s, x, this.foot + 13); } }
    return live;
  }
  tag(g, x, y, w, h, c) { g.fillStyle = c; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 6, y - h / 2); g.lineTo(x + w - 4, y - h / 2); g.lineTo(x + w, y - h / 2 + 4); g.lineTo(x + w, y + h / 2); g.lineTo(x + 6, y + h / 2); g.closePath(); g.fill(); }
  dec(more = 0) { if (this.m.u === '%') return 2; const s = (this.ystep || 1), a = Math.max(0, Math.min(9, -Math.floor(Math.log10(s) + 1e-9) + (/^2\.5/.test((s / 10 ** Math.floor(Math.log10(s) + 1e-9)).toFixed(1)) ? 1 : 0))); return Math.min(9, a + (more && a < 2 && this.hi < 1000 ? 1 : 0)); }
  dayUp() { const L = this.S.lv[this.lv], i = this.S.at(this.lv, Math.min(this.cut ?? this.S.end, this.S.n) - 1e-9), q = this.bar(L, i); return this.S.flat ? (i ? q[3] >= L.c[i - 1] : true) : q[3] >= q[0]; }
  when(u) { if (!isN(u)) return ''; const S = this.S, k = this.lv; if (this.mask) return 'Day ' + Math.max(1, Math.round(u - this.mask) + 1); const L = S.lv[k], i = clamp(S.at(k, u), 0, L.t.length - 1); if (u > S.n) return day(S.t(u)); const t = L.t[i]; return k === 'h' || k === 'h4' ? day(t, { weekday: 'short', year: undefined }) + ' ' + new Date(t).getUTCHours().toString().padStart(2, '0') + ':00 UTC' : k === 'y' ? String(new Date(t).getUTCFullYear()) : k === 'mo' ? new Date(t).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : k === 'w' ? 'Week of ' + day(t) : day(t, { weekday: 'short' }); }
  paneText(g, s) {
    const d = s.d; if (this.small && s.y1 - s.y0 < 40) return; const vol = d.k === 'vol', L = this.S.lv[vol ? this.lv : this.studyStep()], i = clamp(isN(this.hovU) ? this.S.at(L.k, this.hovU) : this.S.at(L.k, Math.min(this.cut ?? 1e9, this.S.n) - 1e-9), 0, L.t.length - 1); g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = font(13, 600); let x = 10; const y = s.y0 + 11, w = (t, c) => { g.fillStyle = c; g.fillText(t, x, y); x += g.measureText(t).width + 9; };
    w(d.n, K.soft); if (vol) { const q = this.bar(L, i); w(q[4] ? '$' + short(q[4] * q[3]) : 'not known this far back', K.ink); } else { const r = this.calc(s); for (const [k, , c] of d.L) if (isN(r[k][i]) && d.f) w(d.f(r[k][i]), c); }
    if (d.G && s.yf) { g.font = font(13, 500); g.fillStyle = K.soft; for (const v of d.G) { const Y = s.yf(v); if (Y > s.y0 + 8 && Y < s.y1 - 5) g.fillText(num(v), this.right + 9, Y); } }
  }
  // ---- the cross under the pointer
  cross(g) {
    if (this.cx === null) { this.hovU = null; this.hovX = null; this.read(null); return; } const S = this.S, L = S.lv[this.lv], u = this.u(this.cx), e = this.cut ?? S.end; let i = clamp(S.at(this.lv, u), 0, S.at(this.lv, Math.min(e, S.n) - 1e-9)); const past = u > Math.min(e, S.n) + .0; const x = past ? this.cx : this.x((L.u0[i] + L.u1[i]) / 2); this.hovX = x; this.hovU = past ? u : (L.u0[i] + L.u1[i]) / 2;
    const bw = L.span * this.px; if (!past && bw > 5) { const z = g.createLinearGradient(0, this.top - 10, 0, this.foot); z.addColorStop(0, 'rgba(233,237,255,0)'); z.addColorStop(.5, 'rgba(233,237,255,.06)'); z.addColorStop(1, 'rgba(233,237,255,0)'); g.fillStyle = z; g.fillRect(x - bw / 2, this.top - 10, bw, this.foot - this.top + 10); }
    g.strokeStyle = `rgba(${rgb.ink},.42)`; g.lineWidth = 1; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(Math.round(x) + .5, this.top - 10); g.lineTo(Math.round(x) + .5, this.foot); if (this.cy !== null && this.cy < this.bot + 6 && this.cy > this.top - 12) { g.moveTo(0, Math.round(this.cy) + .5); g.lineTo(this.right, Math.round(this.cy) + .5); } g.stroke(); g.setLineDash([]);
    if (!past) { const c = this.bar(L, i)[3], y = this.y(c); g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = K.ink; g.fillRect(-3, -3, 6, 6); g.restore(); } this.read(past ? null : i);
  }
  read(i) {
    const L = this.S.lv[this.lv], S = this.S, e = S.at(this.lv, Math.min(this.cut ?? S.end, S.n) - 1e-9), k = i ?? e, q = this.bar(L, k), key = [S.m.i, this.lv, k, q[3], this.cmp.length, this.mask, [...this.st.keys()].join()].join('|') + (i === null ? 'n' : ''); if (key === this.hk) return; this.hk = key;
    const p = k ? L.c[k - 1] : q[0], ch = 100 * (q[3] / p - 1), c = tone(ch), M = (v) => (this.mask ? this.mp(v) : money(v, this.m)); let h = '';
    if (this.named) h += `<b class="nm">${this.mask ? 'Mystery market' : S.m.n}</b>`;
    if (this.small) h += `<span>${M(q[3])}</span> <span class="${c}">${this.m.u === '%' ? '' : pct(ch, 1)}</span>`;
    else { h += `<span class="d">${this.when((L.u0[k] + L.u1[k]) / 2)}</span>`; h += S.flat ? `<span><i>${this.m.u === '%' ? 'Rate' : 'Price'}</i>${M(q[3])}</span>` : `<span><i>O</i>${M(q[0])}</span><span><i>H</i>${M(q[1])}</span><span><i>L</i>${M(q[2])}</span><span><i>C</i>${M(q[3])}</span>`; if (k) h += `<span class="${c}">${this.m.u === '%' ? (q[3] - p >= 0 ? '+' : '−') + Math.abs(q[3] - p).toFixed(2) + ' points' : pct(ch)}</span>`; }
    const lg = []; if (!this.small) for (const s of this.st.values()) if (!s.d.low && !s.off) for (const [, n, c2, thin] of s.d.L || []) { const t = typeof n === 'function' ? n(s.p, this.studyStep()) : n; if (t && !thin) lg.push(`<span class="k"><u style="background:${c2}"></u>${t}</span>`); }
    if (this.cmp.length) { lg.unshift(`<span class="k"><u style="background:${K.ink}"></u>${S.m.n}</span>`); for (const c3 of this.cmp) lg.push(`<span class="k"><u style="background:${c3.col}"></u>${c3.S.m.n}</span>`); }
    this.hud.innerHTML = `<div>${h}</div>` + (lg.length ? `<div class="lg">${lg.join('')}</div>` : ''); this.tell('read', { i: k, bar: q, prev: p, L });
    if (i === null && !this.small) { const t = this.hud.offsetHeight + 20; if (Math.abs(t - (this.head || 58)) > 2 && Math.max(t, this.head || 0) > 58) { this.head = t; this.poke(); } }          // more lines of text: the prices start lower
  }
  mark() { const S = this.S, e = Math.min(this.cut ?? S.end, S.n), G = this.geo?.[this.geo.length - 1]; if (!G) return; const x = G[0], y = G[4], ok = x > -4 && x < this.right && !this.small && !this.hush; this.dot.hidden = !ok; if (ok) { this.dot.style.transform = `translate(${x}px,${y}px)`; this.dot.className = 'pulse ' + (this.cmp.length ? 'ink' : this.w.l > .5 ? (this.hue > .5 ? 'up' : 'dn') : G[5] ? 'up' : 'dn'); } }
  label() { const m = this.m; this.cv.setAttribute('aria-label', this.mask ? 'Chart of a hidden market' : `Price chart of ${m.n}. Now ${money(this.now(), m)}. Arrow keys read it bar by bar, plus and minus zoom.`); }

  // ---- hands on the chart: drag, throw, pinch, wheel, keys
  hands() {
    const c = this.cv, P = new Map(); let mode = null, sx = 0, sy = 0, a0 = 0, b0 = 0, lx = 0, lt = 0, v = 0, pinch = null, hold = 0, y0 = null, lastTap = 0; const pos = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const place = (x, y) => { const inn = x < this.W; if (this.cx === null !== !inn || this.cx !== x || this.cy !== y) { this.cx = inn ? x : null; this.cy = inn ? y : null; this.poke(); this.tell('hover', inn ? this.S.t(this.u(x)) : null); } };
    c.addEventListener('pointerdown', (e) => {
      if (!this.ready || e.button) return; const [x, y] = pos(e); if (this.pens?.down(this, x, y, e)) { P.set(e.pointerId, [x, y]); mode = 'pen'; try { c.setPointerCapture(e.pointerId); } catch {} this.poke(); return; }
      P.set(e.pointerId, [x, y]); try { c.setPointerCapture(e.pointerId); } catch {} this.vel = 0; if (P.size === 2) { const [p, q] = [...P.values()]; pinch = { d: Math.abs(p[0] - q[0]) || 1, m: (p[0] + q[0]) / 2, a: this.a, b: this.b }; mode = 'pinch'; clearTimeout(hold); return; }
      sx = lx = x; sy = y; lt = e.timeStamp; v = 0; a0 = this.a; b0 = this.b; this.ta = this.a; this.tb = this.b;
      if (x > this.W && y < this.foot) { mode = 'y'; y0 = [this.lo, this.hi]; } else if (y > this.foot) mode = 'x'; else mode = 'pan'; this.drag = mode; this.speed = 14; c.style.cursor = mode === 'pan' ? 'grabbing' : c.style.cursor;
      if (e.pointerType === 'touch' && mode === 'pan') { this.cx = this.cy = null; hold = setTimeout(() => { mode = 'scrub'; this.drag = null; place(x, y); navigator.vibrate?.(8); }, 260); } this.poke(); this.tell('grab');
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.ready) return; const [x, y] = pos(e); if (!P.has(e.pointerId)) { if (e.pointerType !== 'touch') { place(x, y); c.style.cursor = this.pens?.over(this, x, y) || (x > this.W ? 'ns-resize' : y > this.foot ? 'ew-resize' : 'crosshair'); } return; }
      P.set(e.pointerId, [x, y]); if (mode === 'pen') { this.pens.move(this, x, y, e); if (e.pointerType !== 'touch') place(x, y); this.poke(); return; }
      if (mode === 'pinch' && P.size === 2) { const [p, q] = [...P.values()], d = Math.max(12, Math.abs(p[0] - q[0])), m = (p[0] + q[0]) / 2, w = (pinch.b - pinch.a) * pinch.d / d, u = pinch.a + pinch.m / this.W * (pinch.b - pinch.a); this.a = this.ta = u - m / this.W * w; this.b = this.tb = this.a + w; this.near(); this.moved(); return; }
      if (mode === 'pan') { if (Math.abs(x - sx) > 5) clearTimeout(hold); const w = b0 - a0, du = (sx - x) / this.W * w, e2 = this.S.end + w * .45, l = -w * .25; let a = a0 + du; const over = a + w > e2 ? a + w - e2 : a < l ? a - l : 0; a -= over * .7; this.a = this.ta = a; this.b = this.tb = a + w; const dt = Math.max(1, e.timeStamp - lt); v = lerp(v, (lx - x) / this.W * w / dt * 1000, .35); lx = x; lt = e.timeStamp; if (e.pointerType !== 'touch') place(x, y); this.moved(); }
      else if (mode === 'scrub') { place(x, y); } else if (mode === 'x') { const f = Math.exp((x - sx) / 180), w = (b0 - a0) / f; this.a = this.ta = b0 - w; this.b = this.tb = b0; this.near(); this.moved(); }
      else if (mode === 'y') { const f = Math.exp((y - sy) / 160), [l, h] = y0; if (this.log && l > 0) { const m = (Math.log(l) + Math.log(h)) / 2, d = (Math.log(h) - Math.log(l)) / 2 * f; this.yman = [Math.exp(m - d), Math.exp(m + d)]; } else { const m = (l + h) / 2, d = (h - l) / 2 * f; this.yman = [m - d, m + d]; } this.poke(); }
    });
    const up = (e) => {
      if (!P.has(e.pointerId)) return; P.delete(e.pointerId); clearTimeout(hold); if (mode === 'pen') { this.pens.up(this, ...pos(e), e); mode = null; this.poke(); return; } if (mode === 'pinch') { if (P.size === 1) { const [q] = P.values(); sx = lx = q[0]; a0 = this.a; b0 = this.b; mode = 'pan'; } else { mode = null; this.drag = null; } this.poke(); return; }
      if (mode === 'pan') { const [x, y] = pos(e); if (Math.abs(x - sx) < 5 && Math.abs(y - sy) < 5 && e.type === 'pointerup') { if (e.pointerType === 'touch') { this.cx === null ? place(x, y) : place(-1, -1); if (this.cx !== null && this.cx < 0) this.cx = this.cy = null; } this.tell('tap', { x, y, u: this.u(x), p: this.p(y) }); } else if (e.timeStamp - lt < 60 && !motion.calm) this.vel = clamp(v, -8 * (b0 - a0), 8 * (b0 - a0)); }
      if (mode === 'scrub') { this.cx = this.cy = null; this.tell('hover', null); } mode = null; this.drag = null; c.style.cursor = 'crosshair'; this.poke(); this.moved(1);
    };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('pointerleave', (e) => { if (!P.size && e.pointerType !== 'touch') { this.cx = this.cy = null; this.poke(); this.tell('hover', null); } });
    c.addEventListener('dblclick', (e) => { const [x, y] = pos(e); if (this.pens?.dbl?.(this, x, y)) return; if (x > this.W) { this.yman = null; this.poke(); } else this.reset(); });
    c.addEventListener('wheel', (e) => { if (!this.ready) return; e.preventDefault(); const [x] = pos(e), k = e.deltaMode ? 18 : 1; if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { const d = e.deltaX * k / this.W * (this.b - this.a); this.ta += d; this.tb += d; this.speed = 30; } else this.zoom(Math.exp(clamp(e.deltaY * k, -240, 240) * (e.ctrlKey ? .01 : .0022)), Math.min(x, this.W)); this.moved(); }, { passive: false });
    c.addEventListener('keydown', (e) => this.key(e)); c.addEventListener('blur', () => { if (this.keyed) { this.keyed = false; this.cx = this.cy = null; this.poke(); } });
  }
  moved(end) { this.spanKey = null; this.poke(); this.tell('view', end); }
  zoom(f, x = this.W * .5) { const w = this.tb - this.ta, S = this.S, n = clamp(w * f, S.m.h ? .2 : 5, Math.max((this.cut ?? S.end) * 1.12, 8)), u = this.ta + x / this.W * w; this.ta = u - x / this.W * n; this.tb = this.ta + n; this.speed = 13; this.vel = 0; this.near(); this.moved(1); }
  reset() { this.yman = null; this.span(this.start()); this.tell('view', 1); }
  key(e) {
    const L = this.S?.lv[this.lv]; if (!L || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key, w = this.tb - this.ta;
    if ((k === 'ArrowLeft' || k === 'ArrowRight') && !e.shiftKey) { const s = k === 'ArrowLeft' ? -1 : 1, e1 = this.S.at(this.lv, Math.min(this.cut ?? this.S.end, this.S.n) - 1e-9), c = this.cx === null ? e1 + (s < 0 ? 1 : 0) : this.S.at(this.lv, this.u(this.cx)), i = clamp(c + s, 0, e1), u = (L.u0[i] + L.u1[i]) / 2; if (u < this.ta || u > this.tb) { const d = (s > 0 ? u - this.tb : u - this.ta) + s * w * .2; this.ta += d; this.tb += d; this.a = this.ta; this.b = this.tb; this.px = this.W / (this.b - this.a); } this.cx = this.x(u); const q = this.bar(L, i); this.cy = this.y(q[3]); this.keyed = true; this.poke(); say(`${this.when(u)}: ${this.mask ? this.mp(q[3]) : money(q[3], this.m)}${i ? ', ' + pct(100 * (q[3] / L.c[i - 1] - 1)) : ''}`); this.tell('hover', this.S.t(u)); }
    else if (k === 'ArrowLeft' || k === 'ArrowRight') { const d = (k === 'ArrowLeft' ? -1 : 1) * w * .25; this.ta += d; this.tb += d; this.speed = 9; this.moved(1); }
    else if (k === '+' || k === '=') this.zoom(.75, this.W); else if (k === '-' || k === '_') this.zoom(1.33, this.W); else if (k === 'Home') this.fly(0, w); else if (k === 'End') this.last(w / (1 + this.room())); else if (k === 'Escape' && this.cx !== null) { this.cx = this.cy = null; this.poke(); this.tell('hover', null); } else return; e.preventDefault(); e.stopPropagation();
  }
}
const short = (v) => { const a = Math.abs(v); return a >= 1e12 ? num(v / 1e12, 1) + ' tn' : a >= 1e9 ? num(v / 1e9, 1) + ' bn' : a >= 1e6 ? num(v / 1e6, a >= 1e8 ? 0 : 1) + ' m' : a >= 1e3 ? num(v / 1e3, 0) + ' k' : num(v, 0); };
