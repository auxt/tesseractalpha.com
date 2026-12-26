// Playing with a chart: replay, the guessing game, the story, and listening to it.
import { K, rgb, DAY, BY, mk, clamp, lerp, easeOut, isN, mem, motion, money, pct, num, day, plural, glow } from './core.js?v=c75cd6a7';
import { series } from './bars.js?v=c75cd6a7';

export class Replay {
  constructor(c, tell) { this.c = c; this.tell = tell || (() => {}); this.on = false; this.speed = 6; c.listen('frame', (dt) => this.tick(dt)); c.listen('market', () => { if (this.on && !this.keep) this.stop(); }); }
  start(u) { const c = this.c, S = c.S; this.on = true; c.vel = 0; c.cut = clamp(Math.floor(u ?? (c.ta + (c.tb - c.ta) * .45)), Math.min(12, S.n - 2), S.n - 1); this.pos = null; this.deals = []; this.val = 1; this.hold0 = c.now(); this.last = this.hold0; this.follow(1); this.tell(); c.poke(); }
  stop() { const c = this.c; this.on = false; c.playing = false; if (c.cut !== null) { c.cut = null; c.last(Math.min(c.S.n, (c.tb - c.ta) / 1.07)); } this.tell(); c.poke(); }
  toggle(v = !this.c.playing) { this.c.playing = v; if (v && this.c.cut >= this.c.S.end) this.start(); this.c.playing = v; this.tell(); this.c.poke(); }
  step(n) { const c = this.c, L = c.S.lv[c.lv]; c.playing = false; const i = c.S.at(c.lv, c.cut - 1e-9); const j = clamp(i + (n > 0 ? (L.u1[i] <= c.cut + 1e-9 ? 1 : 0) : (L.u1[i] <= c.cut + 1e-9 ? -1 : 0)) + (Math.abs(n) - 1) * Math.sign(n), 0, L.t.length - 1); this.set(n > 0 ? L.u1[j] : L.u1[Math.max(0, i - (L.u1[i] <= c.cut + 1e-9 ? 1 : 0))]); this.follow(); this.tell(); c.poke(); }
  set(u) { const c = this.c; c.cut = clamp(u, 2, c.S.end); const p = c.now(); if (this.pos) this.val *= p / this.last; this.last = p; }
  follow(now) { const c = this.c, w = c.tb - c.ta, b = c.cut + w * .2; if (now || b > c.tb || b < c.tb - w * .5) c.fly(b - w, b, now ? 1 : 1); }
  tick(dt) { const c = this.c; if (!this.on || !c.playing || c.drag) return; const L = c.S.lv[c.lv], e = c.S.end; this.set(c.cut + dt * this.speed * L.span); const w = c.tb - c.ta, b = c.cut + w * .2; if (b > c.tb) { c.ta += b - c.tb; c.tb = b; c.speed = 14; } if (c.cut >= e) { c.playing = false; this.tell(); } this.tell('tick'); }
  // pretend money: all in or all out, a tenth of a per cent each time
  deal() { const p = this.c.now(); this.last = p; this.val *= .999; this.pos = !this.pos; this.deals.push({ u: this.c.cut, p, buy: this.pos }); this.tell(); this.c.poke(); }
  get score() { const p = this.c.now(); return { me: this.val, hold: p / this.hold0 }; }
  draw(c, g) {
    if (!this.on) return false; const x = c.x(c.cut); if (x < c.right + 2) { const z = g.createLinearGradient(x, 0, x + 60, 0); z.addColorStop(0, `rgba(${rgb.vio},.16)`); z.addColorStop(1, `rgba(${rgb.vio},0)`); g.fillStyle = z; g.fillRect(x, c.top - 12, 60, c.foot - c.top + 12); g.fillStyle = `rgba(${rgb.vio},.9)`; g.fillRect(x - .5, c.top - 12, 1.5, c.foot - c.top + 12); }
    for (const d of this.deals) { const X = c.x(d.u - .5), Y = c.y(d.p), s = d.buy ? 1 : -1; if (X < -10 || X > c.right) continue; g.fillStyle = d.buy ? K.up : K.dn; g.beginPath(); g.moveTo(X, Y + s * 6); g.lineTo(X - 7, Y + s * 20); g.lineTo(X + 7, Y + s * 20); g.fill(); } return false;
  }
}

// how often flipping a coin gets at least this many right
export const luck = (n, k) => { if (!n) return 1; let p = 0, c = 1; for (let i = 0; i <= n; i++) { if (i > 0) c = c * (n - i + 1) / i; if (i >= k) p += c; } return p / 2 ** n; };
export class Guess {
  constructor(c, replay, tell) { this.c = c; this.rp = replay; this.tell = tell; this.s = mem.get('guess', { n: 0, k: 0, row: 0, best: 0 }); this.on = false; this.state = 'ask'; }
  async next() {
    const pool = mk.list.filter((m) => !m.e && m.m && m.v > 2e6), my = (this.asked = {}); let S, i0, m; for (let t = 0; t < 12; t++) { m = pool[Math.floor(Math.random() * pool.length)]; S = await series(m.i); if (this.asked !== my) return; if (S.n > 260) { i0 = 130 + Math.floor(Math.random() * (S.n - 145)); break; } } if (!i0) return;
    const c = this.c; this.on = true; this.rp.keep = true; c.mask = i0 - 89; c.maskBase = S.lv.d.c[i0 - 89]; await c.set(m.i, {}); this.rp.keep = false; c.step = 'd'; c.cut = i0 + 1; c.playing = false; this.i0 = i0; c.hk = null; c.fly(i0 - 89, i0 + 16, 0); c.lo = null; this.state = 'ask'; this.m = m; c.label(); this.tell(); c.poke();
  }
  answer(up) {
    if (this.state !== 'ask') return; const c = this.c, B = c.S.lv.d, a = B.c[this.i0], b = B.c[this.i0 + 10]; this.said = up; this.right = up === (b > a); this.move = 100 * (b / a - 1); this.state = 'play'; this.tell(); const t0 = c.cut; let u = 0; const f = (dt) => { if (this.state !== 'play') return; u = Math.min(1, u + (motion.calm ? 1 : dt / 1.7)); c.cut = lerp(t0, t0 + 10, u); if (u >= 1) { this.state = 'done'; c.off?.(f); const s = this.s; s.n++; if (this.right) { s.k++; s.row++; s.best = Math.max(s.best, s.row); } else s.row = 0; mem.set('guess', s); c.playing = false; this.tell(); } }; c.playing = true; this.run = f; c.poke();
  }
  frame(dt) { if (this.state === 'play') this.run?.(dt); }
  quit() { const c = this.c, m = this.m; this.on = false; this.state = 'ask'; c.mask = false; c.cut = null; c.step = 'auto'; c.playing = false; c.hk = null; c.label(); if (m) c.span(170); this.tell(); }
  draw(c, g) { if (!this.on || this.state === 'ask') return false; const x0 = c.x(this.i0 + 1), x1 = c.x(this.i0 + 11), y = c.y(c.S.lv.d.c[this.i0]); g.strokeStyle = `rgba(${rgb.ink},.6)`; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.setLineDash([]); return false; }
}

// ---- the story of a chart, told from its own numbers
export function story(S, m) {
  const B = S.lv[S.base], c = B.c, n = c.length, T = B.t, rate = m.u === '%', $ = (v) => money(v, m), unit = S.monthly ? 'month' : 'day', out = [], D = (i) => day(T[i], S.monthly ? { day: undefined, month: 'long' } : {}), yrs = (a, b) => { const d = (T[b] - T[a]) / DAY; return d < 60 ? plural(Math.round(d), 'day') : d < 700 ? plural(Math.round(d / 30.44), 'month') : num(d / 365.25, 1) + ' years'; }, x = c[n - 1] / c[0];
  out.push({ v: [-n * .03, n * 1.06], h: 'From the beginning', s: rate ? `This chart begins on ${D(0)} at ${$(c[0])}. Now it stands at ${$(c[n - 1])}.` : `This chart begins on ${D(0)} at ${$(c[0])}. Now it stands at ${$(c[n - 1])}${x >= 2 ? `, ${x >= 1000 ? num(x) : num(x, 1)} times as much` : `, ${pct(100 * (x - 1), 0)}`}.`, pins: [{ u: .5, p: c[0], s: $(c[0]), up: 1 }] });
  if (!rate) { let hi = c[0], hi_i = 0, best = [0, 0, 0]; for (let i = 1; i < n; i++) { if (c[i] > hi) { hi = c[i]; hi_i = i; } const d = c[i] / hi - 1; if (d < best[0]) best = [d, hi_i, i]; } const [d, a, b] = best; if (d < -.05) { let r = b; while (r < n && c[r] < c[a]) r++; const w = Math.max(20, b - a); out.push({ v: [a - w * .35, Math.min(n * 1.05, b + w * .6)], h: 'The deepest fall', s: `From ${D(a)} it lost ${num(-100 * d)}% in ${yrs(a, b)}. ${r < n ? `It took ${yrs(b, r)} more to climb back to where it was.` : 'It has not been back there since.'}`, from: a + .5, to: b + .5, pins: [{ u: a + .5, p: c[a], s: $(c[a]), up: 1 }, { u: b + .5, p: c[b], s: $(c[b]) }] }); } }
  { let u = 1, w = 1; const r = (i) => (rate ? c[i] - c[i - 1] : c[i] / c[i - 1] - 1), from = Math.max(1, n - (S.monthly ? 240 : 1100)); u = w = from; for (let i = from; i < n; i++) { if (r(i) > r(u)) u = i; if (r(i) < r(w)) w = i; } const k = Math.abs(r(w)) > r(u) ? w : u, v = rate ? (r(k) >= 0 ? '+' : '−') + Math.abs(r(k)).toFixed(2) + ' points' : pct(100 * r(k), 1), z = S.monthly ? 14 : 34; out.push({ v: [k - z, Math.min(n + z * .3, k + z)], h: `The wildest ${unit}`, s: `${S.monthly ? '' : 'On '}${D(k)}: ${v} in one ${unit}. No other ${unit} of the last ${S.monthly ? 'twenty' : 'three'} years was wilder${n < (S.monthly ? 240 : 1100) ? ', as far as this chart reaches' : ''}.`, pins: [{ u: k + .5, p: c[k], s: v, up: r(k) > 0 ? 1 : 0 }] }); }
  { let t = 0; for (let i = 0; i < n; i++) if (c[i] >= c[t]) t = i; const back = n - 1 - t, w = Math.max(S.monthly ? 24 : 60, back); out.push({ v: [t - w * .25, n + w * .08], h: 'The highest point', s: back < 2 ? `It is at its highest right now: ${$(c[t])}.` : `${$(c[t])} on ${D(t)}. ${rate ? `Since then ${(c[n - 1] - c[t]).toFixed(2).replace('-', '−')} points.` : `Since then it is down ${num(100 * (1 - c[n - 1] / c[t]))}%, and would have to rise ${num(100 * (c[t] / c[n - 1] - 1))}% to get back.`}`, from: back < 2 ? undefined : t + .5, to: back < 2 ? undefined : n - .5, pins: [{ u: t + .5, p: c[t], s: $(c[t]), up: 1 }] }); }
  { const k = S.monthly ? 12 : 30, L = S.monthly ? 120 : 365, r = c.map((v, i) => (i ? Math.abs(rate ? v - c[i - 1] : v / c[i - 1] - 1) : 0)), med = (a) => { const q = a.slice().sort((x2, y2) => x2 - y2); return q[Math.floor(q.length / 2)]; }, now = med(r.slice(-k)), ref = med(r.slice(-L)), a200 = c.slice(-Math.min(200, n)).reduce((a, b) => a + b, 0) / Math.min(200, n), q = now / (ref || 1), f = (v) => (rate ? v.toFixed(2) + ' points' : num(100 * v, v < .01 ? 2 : 1) + '%'); if (n > 60) out.push({ v: [n - (S.monthly ? 60 : 110), n + (S.monthly ? 4 : 9)], h: 'And now', s: `A usual ${unit} lately moves it ${f(now)}, ${q > 1.2 ? 'more than' : q < .83 ? 'less than' : 'about the same as'} over the last ${S.monthly ? 'ten years' : 'year'}. ${S.monthly || n < 200 ? '' : `It stands ${c[n - 1] >= a200 ? 'above' : 'below'} its 200-day average of ${$(a200)}.`} Where it goes next, the chart does not say.`, pins: [{ u: n - .5, p: c[n - 1], s: $(c[n - 1]), up: 1 }] }); }
  return out;
}

// ---- listening: a higher price is a higher note, from left to right
export class Listen {
  constructor(c, tell) { this.c = c; this.tell = tell; this.on = false; }
  toggle() { this.on ? this.stop() : this.start(); }
  start() {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.c, L = c.S.lv[c.lv], [i0, i1] = c.seen(L), n = Math.min(110, i1 - i0 + 1); if (n < 4) return; let ac; try { ac = this.ac ??= new A(); ac.resume?.(); } catch { return; }
    const v = Array.from({ length: n }, (_, i) => { const k = Math.round(i0 + (i1 - i0) * i / (n - 1)); return [c.bar(L, k)[3], (L.u0[k] + L.u1[k]) / 2]; }), lg = Math.min(...v.map((q) => q[0])) > 0, y = v.map((q) => (lg ? Math.log(q[0]) : q[0])), lo = Math.min(...y), hi = Math.max(...y), dur = clamp(n * .06, 2.4, 6), t0 = ac.currentTime + .06, f = (q) => 170 * 2 ** (2.6 * (hi > lo ? (q - lo) / (hi - lo) : .5)), o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(), lp = ac.createBiquadFilter(); o.type = 'triangle'; o2.type = 'sine'; lp.type = 'lowpass'; lp.frequency.value = 1900; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(.16, t0 + .05); g.gain.setValueAtTime(.16, t0 + dur - .12); g.gain.linearRampToValueAtTime(0, t0 + dur); if (p.pan) { p.pan.setValueAtTime(-.7, t0); p.pan.linearRampToValueAtTime(.7, t0 + dur); } y.forEach((q, i) => { const t = t0 + dur * i / (n - 1); if (i) { o.frequency.linearRampToValueAtTime(f(q), t); o2.frequency.linearRampToValueAtTime(f(q) * 2, t); } else { o.frequency.setValueAtTime(f(q), t0); o2.frequency.setValueAtTime(f(q) * 2, t0); } });
    const m = ac.createGain(); m.gain.value = .22; o.connect(g); o2.connect(m); m.connect(g); g.connect(lp); lp.connect(p); p.connect(ac.destination); o.start(t0); o2.start(t0); o.stop(t0 + dur + .02); o2.stop(t0 + dur + .02); this.o = [o, o2]; this.on = true; this.t0 = performance.now() + 60; this.dur = dur * 1000; this.v = v; o.onended = () => { if (this.on) this.stop(true); }; this.tell(); c.poke();
  }
  stop() { this.on = false; try { this.o?.forEach((o) => o.stop()); } catch { /* it had stopped */ } this.o = null; this.tell(); this.c.poke(); }
  draw(c, g) { if (!this.on) return false; const p = clamp((performance.now() - this.t0) / this.dur, 0, 1), k = p * (this.v.length - 1), i = Math.floor(k), a = this.v[i], b = this.v[Math.min(i + 1, this.v.length - 1)], x = c.x(lerp(a[1], b[1], k - i)), y = c.y(lerp(a[0], b[0], k - i)); g.strokeStyle = `rgba(${rgb.gold},.5)`; g.beginPath(); g.moveTo(x, c.top - 10); g.lineTo(x, c.foot); g.stroke(); glow(g, x, y, 34, rgb.gold, .9); g.fillStyle = K.gold; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); return true; }
}
void BY; void easeOut; void isN;
