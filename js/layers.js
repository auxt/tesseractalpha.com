// Things that can lie on a chart: the week ahead, price levels, moments that looked alike, a flag for "what if", headlines, story pins.
import { K, rgb, DAY, clamp, lerp, ease, easeOut, isN, near, motion, font, pill, glow, money, pct, num, day, plural, since } from './core.js?v=34e10657';
import { atr } from './ind.js?v=34e10657';
import { days, sigma, K50, K90 } from './risk.js?v=34e10657';

// ---- how far it may go in seven days
export class Ahead {
  constructor(c, D) { this.c = c; this.D = D; this.v = 0; this.under = true; }
  at(q, d) { return this.p * Math.exp(q * this.s * Math.sqrt(d)); }
  fit(c) { if (c.cut !== null) return null; this.s = sigma(this.D, c.m.i); this.p = c.now(); if (!this.s) return null; return [this.at(-K90, 7 * ease(this.v)), this.at(K90, 7 * ease(this.v))]; }
  draw(c, g, dt) {
    if (!this.s || c.cut !== null) return false; this.v = near(this.v, 1, 3.2, dt); const S = c.S, u0 = Math.min(S.end, S.n), e = 7 * easeOut(this.v), X = (d) => c.x(u0 + d * DAY / S.gap()), N = 28, band = (q, a) => { g.fillStyle = `rgba(${rgb.vio},${a})`; g.beginPath(); for (let i = 0; i <= N; i++) g.lineTo(X(e * i / N), c.y(this.at(q, e * i / N))); for (let i = N; i >= 0; i--) g.lineTo(X(e * i / N), c.y(this.at(-q, e * i / N))); g.fill(); };
    band(K90, .16); band(K50, .28); g.font = font(13, 600); g.textAlign = 'right'; g.textBaseline = 'middle'; if (this.v > .8 && !c.small) for (const q of [K90, K50, -K50, -K90]) { const x = Math.min(X(7) - 5, c.right - 5), y = c.y(this.at(q, 7)); g.fillStyle = `rgba(${rgb.ink},${(this.v - .8) * 5 * (Math.abs(q) > 1 ? .7 : 1)})`; if (X(7) > X(0) + 60) g.fillText(money(this.at(q, 7), c.m), x, y + (q > 0 ? (q > 1 ? 9 : 8) : (q < -1 ? -9 : -8))); }
    return this.v < .999;
  }
}

// ---- levels the price turned at, found by the rule we tested
export function findLevels(B, t = B.c.length - 1, look = 250, k = 5) {
  const A = atr(B.h, B.l, B.c, 14)[t], s = Math.max(0, t - look + 1), P = []; if (!isN(A)) return [];
  for (let i = s + k; i <= t - k; i++) { let hi = true, lo = true; for (let j = i - k; j <= i + k; j++) { if (B.h[j] > B.h[i]) hi = false; if (B.l[j] < B.l[i]) lo = false; } if (hi) P.push([B.h[i], i]); if (lo) P.push([B.l[i], i]); }
  P.sort((a, b) => a[0] - b[0]); const G = []; for (const p of P) { const g = G[G.length - 1]; if (g && p[0] - g.reduce((a, x) => a + x[0], 0) / g.length <= .5 * A) g.push(p); else G.push([p]); }
  return G.filter((g) => g.length >= 3).sort((a, b) => b.length - a.length).slice(0, 5).map((g) => ({ p: g.reduce((a, x) => a + x[0], 0) / g.length, n: g.length, at: g.map((x) => x[1]), w: A * .25 }));
}
export class Levels {
  constructor(c) { this.c = c; this.v = 0; this.under = true; }
  data() { const S = this.c.S; if (this.for !== S) { this.for = S; this.v = 0; this.L = S.monthly ? findLevels(S.lv.mo) : findLevels(S.lv.d); } return this.L; }
  draw(c, g, dt) {
    const L = this.data(); this.v = near(this.v, 1, 3, dt); L.forEach((l, i) => { const v = easeOut(clamp(this.v * 1.7 - i * .14, 0, 1)), y = c.y(l.p), h = Math.max(2, Math.abs(c.y(l.p - l.w) - c.y(l.p + l.w))); g.fillStyle = `rgba(${rgb.gold},${.1 * v})`; g.fillRect(0, y - h / 2, c.right * v, h); g.strokeStyle = `rgba(${rgb.gold},${.55 * v})`; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, y); g.lineTo(c.right * v, y); g.stroke(); for (const j of l.at) { const x = c.x(j + .5); if (x < 0 || x > c.right) continue; g.strokeStyle = `rgba(${rgb.gold},${v})`; g.beginPath(); g.arc(x, y, 6.5 * v, 0, 7); g.stroke(); } if (!c.small && v > .9) { g.font = font(13, 600); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = K.gold; g.fillText(`${money(l.p, c.m)}, turned ${l.n} times`, 12, y - 10); } }); return this.v < .999;
  }
}

// ---- the twenty moments that looked most like now, and what came next
export function findAlike(c, n = 30, ahead = 10, k = 20) {
  const S = c.S, B = S.lv[S.base], x = B.c.map((v) => (v > 0 ? Math.log(v) : NaN)), t = x.length - 1, w0 = t - n + 1; if (t < 200 || x.some((v) => !isN(v))) return null;
  const shape = (a) => { let m = 0; for (let i = 0; i < n; i++) m += x[a + i]; m /= n; let s = 0; for (let i = 0; i < n; i++) s += (x[a + i] - m) ** 2; s = Math.sqrt(s / n) || 1; const o = new Float64Array(n); for (let i = 0; i < n; i++) o[i] = (x[a + i] - m) / s; return o; }, me = shape(w0), R = [];
  for (let a = 0; a + n - 1 + ahead < w0; a++) { const z = shape(a); let d = 0; for (let i = 0; i < n; i++) d += (z[i] - me[i]) ** 2; R.push([d, a]); } R.sort((a, b) => a[0] - b[0]); const P = []; for (const r of R) { if (P.every((p) => Math.abs(p[1] - r[1]) >= 5)) P.push(r); if (P.length === k) break; }
  if (P.length < k) return null; const all = []; for (let i = n - 1; i + ahead < w0; i++) all.push(x[i + ahead] - x[i]);
  return { n, ahead, list: P.map(([, a]) => { const e = a + n - 1, p = []; for (let i = 0; i <= ahead; i++) p.push(x[e + i] - x[e]); return { a, e, t: B.t[e], path: p, back: Array.from({ length: n }, (_, i) => x[a + i] - x[e]) }; }), up: P.filter(([, a]) => x[a + n - 1 + ahead] > x[a + n - 1]).length, base: all.filter((v) => v > 0).length / all.length };
}
export class Alike {
  constructor(c) { this.c = c; this.v = 0; this.hot = -1; }
  data() { const S = this.c.S; if (this.for !== S) { this.for = S; this.v = 0; this.r = findAlike(this.c); } return this.r; }
  fit(c) { const r = this.data(); if (!r || c.cut !== null) return null; const p = c.now(); let lo = 1e9, hi = -1e9; for (const z of r.list) for (const v of z.path) { lo = Math.min(lo, v); hi = Math.max(hi, v); } return [p * Math.exp(lo * ease(this.v)), p * Math.exp(hi * ease(this.v))]; }
  draw(c, g, dt) {
    const r = this.data(); if (!r || c.cut !== null) return false; this.v = near(this.v, 1, 1.5, dt); const p = c.now(), u0 = Math.min(c.S.end, c.S.n), i0 = c.S.n - .5; r.list.forEach((z, i) => { const v = clamp(this.v * 1.6 - i * .03, 0, 1), on = i === this.hot, up = z.path[r.ahead] > 0, col = up ? rgb.up : rgb.dn, n = r.ahead * easeOut(v); g.strokeStyle = `rgba(${col},${on ? 1 : this.hot >= 0 ? .18 : .5})`; g.lineWidth = on ? 2.6 : 1.3; g.beginPath(); g.moveTo(c.x(u0), c.y(p)); for (let k = 1; k <= Math.ceil(n); k++) { const q = Math.min(k, n), a = Math.floor(q), f = q - a, y = lerp(z.path[a], z.path[Math.min(a + 1, r.ahead)], f); g.lineTo(c.x(u0 + q), c.y(p * Math.exp(y))); } g.stroke(); if (v > .98) { g.fillStyle = `rgba(${col},${on ? 1 : .7})`; g.beginPath(); g.arc(c.x(u0 + r.ahead), c.y(p * Math.exp(z.path[r.ahead])), on ? 4 : 2.2, 0, 7); g.fill(); } if (on) { g.strokeStyle = `rgba(${rgb.gold},.9)`; g.lineWidth = 2; g.beginPath(); z.back.forEach((b, k) => { const x = c.x(i0 - (r.n - 1 - k)), y = c.y(p * Math.exp(b)); k ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); } }); return this.v < .999;
  }
}

// ---- what if: a flag in the past, all at once or a bit every month
export function whatIf(S, from, sum, monthly, cut = null) {
  const B = S.lv[S.base], n = cut === null ? B.t.length : Math.ceil(cut), i0 = clamp(Math.round(from), 0, n - 2); let units = 0, paid = 0, peak = -1, worst = 0, under = 0, mo = null; const val = [];
  for (let i = i0; i < n; i++) { const p = B.c[i]; if (monthly) { const d = new Date(B.t[i]), m = d.getUTCFullYear() * 12 + d.getUTCMonth(); if (m !== mo) { mo = m; units += sum / p; paid += sum; } } else if (i === i0) { units = sum / p; paid = sum; } const v = units * p; val.push([i, v, paid]); const r = v / paid; if (r > peak) peak = r; if (r / peak - 1 < worst) worst = r / peak - 1; if (v < paid) under++; }
  const e = val[val.length - 1], yrs = (B.t[n - 1] - B.t[i0]) / DAY / 365.25; return { i0, t: B.t[i0], p0: B.c[i0], paid: e[2], now: e[1], gain: e[1] / e[2] - 1, worst, under: under / val.length, val, yrs, yearly: !monthly && yrs > 1 ? (e[1] / e[2]) ** (1 / yrs) - 1 : null };
}
export class Flag {
  constructor(c, o = {}) { this.c = c; this.sum = o.sum || 1000; this.monthly = !!o.monthly; this.v = 0; this.u = null; this.tell = o.tell || (() => {}); c.listen('market', () => { this.u = null; }); }
  place(u) { const S = this.c.S; this.u = clamp(Math.floor(u) + .5, .5, S.n - 1.5); this.r = whatIf(S, this.u - .5, this.sum, this.monthly); this.v = 0; this.tell(this.r); this.c.poke(); }
  redo() { if (this.u !== null) { this.r = whatIf(this.c.S, this.u - .5, this.sum, this.monthly); this.tell(this.r); this.c.poke(); } }
  draw(c, g, dt) {
    if (this.u === null) { const S = c.S; this.place(Math.max(1, (S.monthly ? c.b : c.b) - (c.b - c.a) * .72)); } const r = this.r; this.v = near(this.v, 1, 5, dt); const x = c.x(this.u), y = c.y(r.p0), up = r.gain >= 0, col = up ? rgb.up : rgb.dn, e = easeOut(this.v);
    const n = r.val.length, f = c.right / Math.max(1, n); void f; g.fillStyle = `rgba(${col},.07)`; const xe = Math.min(c.right, c.x(c.S.n)); g.fillRect(x, c.top - 12, Math.max(0, xe - x) * e, c.bot - c.top + 20); g.strokeStyle = `rgba(${col},.75)`; g.setLineDash([4, 4]); g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(lerp(x, xe, e), y); g.stroke(); g.setLineDash([]);
    if (this.monthly) { let m = null; const B = c.S.lv[c.S.base]; g.fillStyle = K.gold; for (const [i] of r.val) { const d = new Date(B.t[i]).getUTCMonth(); if (d !== m) { m = d; const X = c.x(i + .5); if (X > 0 && X < c.right && X < lerp(x, xe, e)) { g.beginPath(); g.arc(X, c.y(B.c[i]), 2.6, 0, 7); g.fill(); } } } }
    const pole = Math.min(58, Math.max(8, y - c.top + 8)) * e;          // a flag near the top hangs from a shorter pole
    g.strokeStyle = K.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - pole); g.stroke(); const w = Math.sin(motion.t * 2.4) * 2.5, s = this.monthly ? `$${num(this.sum)} a month from here` : `$${num(this.sum)} in here`; g.font = font(13, 600); const tw = g.measureText(s).width + 18; const left = x + tw > c.right - 4; g.fillStyle = K.ink; g.beginPath(); const D = left ? -1 : 1, yy = y - pole; g.moveTo(x, yy); g.lineTo(x + D * tw, yy + w); g.lineTo(x + D * (tw - 8), yy + 12 + w / 2); g.lineTo(x + D * tw, yy + 24 + w); g.lineTo(x, yy + 24); g.fill(); g.fillStyle = '#070914'; g.textAlign = left ? 'right' : 'left'; g.textBaseline = 'middle'; g.fillText(s, x + D * 7, yy + 12.5 + w * .4); g.fillStyle = K.gold; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); return this.v < .999;
  }
  // the flag can be dragged along the price
  near(x, y) { if (this.u === null) return false; const X = this.c.x(this.u), Y = this.c.y(this.r.p0); return Math.abs(x - X) < 16 && y < Y + 16 && y > Y - 74 || (x > X && x < X + 150 && y < Y - 30 && y > Y - 66); }
}

// ---- headlines on the chart: a drop at the top for each one, gold if the hour after it was unusual
export class Drops {
  constructor(c, list) { this.c = c; this.list = list; this.v = 0; this.hot = null; }
  draw(c, g, dt) {
    this.v = near(this.v, 1, 3, dt); const S = c.S; let hot = null; const P = []; for (const n of this.list) { if (n.m !== S.m.i) continue; const u = S.u(n.t * 1000), x = c.x(u); if (x < 4 || x > c.right - 4) continue; P.push([x, n]); } let lx = -99, row = 0; for (const [x, n] of P.reverse()) { row = x - lx < 15 ? (row + 1) % 3 : 0; lx = x; const y = c.top + 2 + row * 15 + (1 - easeOut(this.v)) * -40, col = n.b ? rgb.gold : rgb.soft; if (c.cx !== null && Math.abs(c.cx - x) < 9 && Math.abs(c.cy - y) < 12) hot = [x, y, n]; g.fillStyle = `rgba(${col},${n.b ? 1 : .75})`; g.beginPath(); g.moveTo(x, y - 6); g.bezierCurveTo(x + 5, y, x + 4.5, y + 5, x, y + 5); g.bezierCurveTo(x - 4.5, y + 5, x - 5, y, x, y - 6); g.fill(); if (n.b) glow(g, x, y, 13, rgb.gold, .7); }
    if (hot) { const [x, y, n] = hot; g.strokeStyle = `rgba(${rgb.gold},.5)`; g.beginPath(); g.moveTo(x, y + 6); g.lineTo(x, c.bot); g.stroke(); const L = wrap(g, n.h, 262), w = 296, h = 44 + L.length * 17, X = clamp(x + 10, 6, c.right - w - 6), Y = y + 14; g.fillStyle = 'rgba(20,24,48,.97)'; g.strokeStyle = `rgba(${rgb.soft},.35)`; pill(g, X, Y, w, h, 5); g.fill(); g.stroke(); g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = font(13, 600); g.fillStyle = K.ink; L.forEach((s, i) => g.fillText(s, X + 12, Y + 17 + i * 17)); g.font = font(13, 500); g.fillStyle = K.soft; g.fillText(`${n.s}. ${pct(n.mv / 100)} ${since(n)}${n.o ? '' : n.b ? ', unusual' : ', nothing unusual'}`, X + 12, Y + h - 15); }
    this.hot = hot?.[2] || null; return this.v < .999;
  }
}
export function wrap(g, s, w) { g.font = font(13, 600); const o = []; let l = ''; for (const q of s.split(' ')) { if (l && g.measureText(l + ' ' + q).width > w) { o.push(l); l = q; } else l = l ? l + ' ' + q : q; } if (l) o.push(l); return o; }

// ---- pins and shading for the story of a chart
export class Pins {
  constructor(c) { this.c = c; this.now = null; this.v = 0; }
  show(s) { this.now = s; this.v = 0; this.c.poke(); }
  draw(c, g, dt) {
    const s = this.now; if (!s) return false; this.v = near(this.v, 1, 2.6, dt); const e = easeOut(this.v);
    if (s.from !== undefined) { const x0 = c.x(s.from), x1 = lerp(x0, c.x(s.to), e), col = s.good ? rgb.up : rgb.dn; const z = g.createLinearGradient(0, c.top, 0, c.bot); z.addColorStop(0, `rgba(${col},.02)`); z.addColorStop(1, `rgba(${col},.2)`); g.fillStyle = z; g.fillRect(x0, c.top - 12, x1 - x0, c.bot - c.top + 20); g.strokeStyle = `rgba(${col},.8)`; g.setLineDash([3, 4]); g.beginPath(); for (const x of [x0, x1]) { g.moveTo(x, c.top - 10); g.lineTo(x, c.bot + 6); } g.stroke(); g.setLineDash([]); }
    for (const p of s.pins || []) { const x = c.x(p.u), y = c.y(p.p), r = 9 + (1 - e) * 60; g.strokeStyle = `rgba(${rgb.gold},${e})`; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); glow(g, x, y, 30, rgb.gold, .5 * e); if (p.s && e > .5) { g.font = font(13, 600); const w = g.measureText(p.s).width + 18, X = clamp(x - w / 2, 6, c.right - w - 6), Y = p.up ? y - 42 : y + 18; g.globalAlpha = (e - .5) * 2; g.fillStyle = 'rgba(20,24,48,.96)'; pill(g, X, Y, w, 24, 4); g.fill(); g.strokeStyle = `rgba(${rgb.gold},.7)`; g.lineWidth = 1; g.stroke(); g.fillStyle = K.ink; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(p.s, X + 9, Y + 12.5); g.globalAlpha = 1; } }
    return this.v < .999;
  }
}
void days; void day; void plural;
