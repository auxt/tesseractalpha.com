// Drawing on the chart. Points are kept as a moment and a price, so a drawing stays put at every zoom and step.
import { K, rgb, clamp, lerp, easeOut, near, isN, mem, num, pct, money, day, font, pill, motion, DAY, before } from './core.js?v=c75cd6a7';

export const TOOLS = [
  ['line', 'Line', 'M5 19L19 5M4 20h.01M20 4h.01'], ['ray', 'Ray, a line that goes on', 'M4 18L20 6M4 18h.01M12 12h.01'], ['level', 'Price level', 'M3 12h18M7 9v6'], ['channel', 'Channel', 'M4 15L18 5M6 20L20 10'], ['box', 'Box', 'M5 7h14v10H5z'],
  ['fib', 'Fibonacci levels', 'M4 5h16M4 10h16M4 14h16M4 19h16'], ['arrow', 'Arrow', 'M5 19L18 6M10 6h8v8'], ['brush', 'Free hand', 'M4 17c3-8 5 4 8-4s4-6 8-7'], ['note', 'Note', 'M5 5h14v10H11l-4 4v-4H5z'], ['ruler', 'Measure', 'M4 20L20 4M7 14l3 3M11 10l3 3M15 6l3 3'],
];
const FIB = [0, .236, .382, .5, .618, .786, 1], COL = [K.gold, K.vio, K.blue, K.up, K.dn, K.ink];
export { COL };

export class Pens {
  constructor(chart, tell) { this.c = chart; this.tell = tell || (() => {}); this.tool = null; this.items = []; this.sel = -1; this.hot = -1; this.new = null; this.undoS = []; this.redoS = []; this.magnet = mem.get('magnet', true); this.col = 0; this.rule = null; chart.pens = this; chart.listen('market', () => this.load()); }
  load() { this.items = (mem.get('pens:' + this.c.m.i) || (before('m:' + this.c.m.i) || []).map((z) => ({ k: z?.k, p: z?.b ? [z.a, z.b] : [z?.a], c: COL[0] })).filter((z) => TOOLS.some((t) => t[0] === z.k) && z.p.every((q) => Array.isArray(q)))).filter((z) => z && Array.isArray(z.p)).map((z) => ({ ...z, v: 1 })); this.sel = -1; this.new = null; this.rule = null; this.undoS = []; this.redoS = []; this.tell(); }
  save() { mem.set('pens:' + this.c.m.i, this.items.map(({ v, ...z }) => z)); this.tell(); this.c.poke(); }
  snap() { this.undoS.push(JSON.stringify(this.items)); if (this.undoS.length > 60) this.undoS.shift(); this.redoS = []; }
  undo() { if (!this.undoS.length) return; this.redoS.push(JSON.stringify(this.items)); this.items = JSON.parse(this.undoS.pop()); this.sel = -1; this.save(); }
  redo() { if (!this.redoS.length) return; this.undoS.push(JSON.stringify(this.items)); this.items = JSON.parse(this.redoS.pop()); this.sel = -1; this.save(); }
  pick(t) { this.tool = this.tool === t ? null : t; this.new = null; this.rule = null; this.sel = -1; this.tell(); this.c.poke(); }
  drop() { if (this.new) { this.new = null; } else if (this.tool) this.tool = null; else if (this.sel >= 0) this.sel = -1; else if (this.rule) this.rule = null; else return false; this.tell(); this.c.poke(); return true; }
  del(i = this.sel) { if (i < 0 || !this.items[i]) return false; this.snap(); this.items.splice(i, 1); this.sel = this.hot = -1; this.save(); return true; }
  clear() { if (!this.items.length) return; this.snap(); this.items = []; this.sel = -1; this.save(); }
  color(i) { this.col = i; if (this.items[this.sel]) { this.snap(); this.items[this.sel].c = i; this.save(); } else this.tell(); }

  // screen to chart, with a pull towards the bar's own prices
  at(x, y) {
    const c = this.c, S = c.S; let u = c.u(x), p = c.p(clamp(y, c.top - 12, c.bot + 8)); if (this.magnet && u <= S.n) { const L = S.lv[c.lv], i = clamp(S.at(c.lv, u), 0, L.t.length - 1), b = c.bar(L, i), q = b.slice(0, 4).map((v) => [Math.abs(c.y(v) - y), v]).sort((a, z) => a[0] - z[0])[0]; u = (L.u0[i] + L.u1[i]) / 2; if (q[0] < 14) p = q[1]; } return [Math.round(S.t(u)), +p.toPrecision(9)];
  }
  xy(z) { return [this.c.x(this.c.S.u(z[0])), this.c.y(z[1])]; }
  down(c, x, y, e) {
    if (x > c.W || y > c.foot) return false; const touch = e.pointerType === 'touch';
    if (this.tool) {
      const q = this.at(x, y), one = { level: 1, note: 1 }[this.tool];
      if (this.new) { const n = this.new; if (n.k === 'channel' && n.p.length === 3) { this.done(); return true; } n.p[1] = q; if (n.k === 'channel') { n.p.push(q); this.hold = false; return true; } this.done(); return true; }
      if (one) { if (this.tool === 'note') { this.ask(x, y, q); return true; } this.snap(); this.items.push({ k: 'level', p: [q], c: this.col, v: 0 }); this.sel = this.items.length - 1; this.tool = null; this.move_ = { i: this.sel, h: 0, from: [x, y] }; this.save(); return true; }
      this.new = { k: this.tool, p: this.tool === 'brush' ? [q] : [q, q], c: this.col, v: 0 }; this.hold = true; this.from = [x, y]; this.tell(); return true;
    }
    if (this.rule) { this.rule = null; this.tell(); }
    if (e.shiftKey) { const q = this.at(x, y); this.rule = { k: 'ruler', p: [q, q], c: 0, v: 1 }; this.ruling = true; return true; }
    const h = this.hit(x, y, touch ? 18 : 9); if (h) { this.sel = h.i; this.snap(); this.move_ = { ...h, from: [x, y], was: JSON.stringify(this.items[h.i].p), moved: false }; this.tell(); return true; }
    if (this.sel >= 0) { this.sel = -1; this.tell(); } return false;
  }
  move(c, x, y) {
    const q = this.at(x, y); if (this.ruling) { this.rule.p[1] = q; return; }
    if (this.new) { const n = this.new; if (n.k === 'brush') { const l = this.xy(n.p[n.p.length - 1]); if (Math.hypot(l[0] - x, l[1] - y) > 3) n.p.push([Math.round(c.S.t(c.u(x))), +c.p(y).toPrecision(8)]); } else n.p[n.p.length - 1] = q; return; }
    const m = this.move_; if (!m) return; const z = this.items[m.i]; m.moved ||= Math.hypot(x - m.from[0], y - m.from[1]) > 3; if (!m.moved) return; if (m.h !== null && z.p[m.h]) z.p[m.h] = z.k === 'level' ? [q[0], q[1]] : q; else { const S = c.S; z.p = JSON.parse(m.was).map((a) => [Math.round(S.t(S.u(a[0]) + c.u(x) - c.u(m.from[0]))), +c.p(c.y(a[1]) + y - m.from[1]).toPrecision(9)]); }
  }
  up(c, x, y) {
    if (this.ruling) { this.ruling = false; if (Math.hypot(...this.xy(this.rule.p[0]).map((v, i) => v - [x, y][i])) < 6) this.rule = null; this.tell(); return; }
    if (this.new) { const n = this.new, far = Math.hypot(x - this.from[0], y - this.from[1]) > 8; if (n.k === 'brush') { if (n.p.length > 2) this.done(); else this.new = null; } else if (this.hold && far) { if (n.k === 'channel') { n.p.push(n.p[1]); this.hold = false; } else this.done(); } else this.hold = false; this.tell(); return; }
    if (this.move_) { if (this.move_.moved || this.move_.was === undefined) this.save(); else this.undoS.pop(); this.move_ = null; }
  }
  over(c, x, y) {
    if (this.new && !this.hold && this.new.k !== 'brush') { this.new.p[this.new.p.length - 1] = this.at(x, y); c.poke(); return 'crosshair'; } if (this.tool) return 'crosshair'; if (x > c.W || y > c.foot) return null; const h = this.hit(x, y, 8), i = h ? h.i : -1; if (i !== this.hot) { this.hot = i; c.poke(); } return h ? (h.h !== null ? 'grab' : 'move') : null;
  }
  done() { const n = this.new; this.new = null; if (n.k === 'ruler') { this.rule = n; n.v = 1; } else { this.snap(); this.items.push(n); this.sel = this.items.length - 1; } this.tool = null; n.k === 'ruler' ? (this.tell(), this.c.poke()) : this.save(); }
  ask(x, y, q) {
    const f = document.createElement('form'); f.className = 'note-ask'; f.style.left = clamp(x, 8, this.c.cv.clientWidth - 250) + 'px'; f.style.top = clamp(y - 24, 8, this.c.H0 - 60) + 'px'; f.innerHTML = '<input id="note-text" maxlength="60" aria-label="Your note" placeholder="Your note"><button>Pin</button>'; this.c.box.append(f); const i = f.firstChild; this.tool = null; this.tell(); setTimeout(() => i.focus(), 30);
    const end = (ok) => { if (!f.isConnected) return; const s = i.value.trim(); f.remove(); if (ok && s) { this.snap(); this.items.push({ k: 'note', p: [q], c: this.col, s, v: 0 }); this.sel = this.items.length - 1; this.save(); } this.c.cv.focus({ preventScroll: true }); }; f.onsubmit = (e) => { e.preventDefault(); end(true); }; i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') end(false); }; i.onblur = () => setTimeout(() => end(true), 120);
  }
  // what lies under the pointer: a handle first, then the drawing itself
  hit(x, y, r) {
    const seg = (a, b, inf) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1; let t = ((x - a[0]) * dx + (y - a[1]) * dy) / l; t = inf ? Math.max(0, t) : clamp(t, 0, 1); return Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y); };
    if (this.sel >= 0 && this.items[this.sel] && this.items[this.sel].k !== 'brush') { const P = this.handles(this.items[this.sel]); for (let h = 0; h < P.length; h++) if (Math.hypot(P[h][0] - x, P[h][1] - y) < r + 3) return { i: this.sel, h }; }
    for (let i = this.items.length - 1; i >= 0; i--) {
      const z = this.items[i], P = z.p.map((q) => this.xy(q)); let d = 1e9;
      if (z.k === 'level') d = Math.abs(P[0][1] - y); else if (z.k === 'line' || z.k === 'arrow') d = seg(P[0], P[1]); else if (z.k === 'ray') d = seg(P[0], P[1], true);
      else if (z.k === 'channel') { const o = P[2][1] - lineY(P[0], P[1], P[2][0]); d = Math.min(seg(P[0], P[1]), seg([P[0][0], P[0][1] + o], [P[1][0], P[1][1] + o])); } else if (z.k === 'box') { const [a, b] = P, x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]); d = Math.min(seg([x0, y0], [x1, y0]), seg([x0, y1], [x1, y1]), seg([x0, y0], [x0, y1]), seg([x1, y0], [x1, y1])); }
      else if (z.k === 'fib') { const x0 = Math.min(P[0][0], P[1][0]); d = x < x0 - 6 ? 1e9 : Math.min(...FIB.map((f) => Math.abs(lerp(P[1][1], P[0][1], f) - y)), seg(P[0], P[1])); } else if (z.k === 'brush') for (let j = 1; j < P.length; j++) d = Math.min(d, seg(P[j - 1], P[j])); else if (z.k === 'note') d = x > P[0][0] - 8 && x < P[0][0] + (z.w || 60) && y > P[0][1] - 34 && y < P[0][1] + 8 ? 0 : 1e9;
      if (d < r) return { i, h: null };
    } return null;
  }
  handles(z) { return z.k === 'level' ? [[this.c.right - 40, this.c.y(z.p[0][1])]] : z.p.map((q) => this.xy(q)); }

  draw(c, g, dt) {
    let live = false; const all = [...this.items, ...(this.new ? [this.new] : []), ...(this.rule ? [this.rule] : [])]; g.lineCap = 'round'; g.lineJoin = 'round';
    all.forEach((z, i) => {
      const goal = 1; if ((z.v ?? 1) < goal) { z.v = near(z.v ?? 0, goal, 7, dt); if (z.v > .995) z.v = 1; else live = true; } const v = z === this.new ? 1 : z.v, col = COL[z.c] || K.gold, on = i === this.sel || i === this.hot || z === this.new, P = z.p.map((q) => this.xy(q)), W = c.right; g.strokeStyle = col; g.lineWidth = on ? 2.4 : 1.8; if (on && z.k !== 'note') { g.shadowColor = col; g.shadowBlur = 8; }
      const L = (a, b, t = v) => { g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(lerp(a[0], b[0], t), lerp(a[1], b[1], t)); g.stroke(); };
      if (z.k === 'line') L(P[0], P[1]); else if (z.k === 'ray') { const dx = P[1][0] - P[0][0], dy = P[1][1] - P[0][1], s = 6000 / (Math.hypot(dx, dy) || 1); L(P[0], [P[0][0] + dx * s, P[0][1] + dy * s]); }
      else if (z.k === 'arrow') { const [a, b] = P, e = [lerp(a[0], b[0], v), lerp(a[1], b[1], v)], an = Math.atan2(b[1] - a[1], b[0] - a[0]); L(a, b); g.beginPath(); for (const s of [-1, 1]) { g.moveTo(e[0], e[1]); g.lineTo(e[0] - 13 * Math.cos(an + s * .45), e[1] - 13 * Math.sin(an + s * .45)); } g.stroke(); }
      else if (z.k === 'level') { const y = P[0][1]; L([0, y], [W, y]); g.shadowBlur = 0; const s = money(z.p[0][1], c.m); g.font = font(13, 600); const w = g.measureText(s).width + 14; g.fillStyle = col; pill(g, 10, y - 20, w, 17, 3); g.globalAlpha = v; g.fill(); g.fillStyle = K.bg; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(s, 17, y - 11); g.globalAlpha = 1; }
      else if (z.k === 'channel') { L(P[0], P[1]); if (P[2]) { const o = P[2][1] - lineY(P[0], P[1], P[2][0]), a = [P[0][0], P[0][1] + o], b = [P[1][0], P[1][1] + o]; L(a, b); g.shadowBlur = 0; g.globalAlpha = .1 * v; g.fillStyle = col; g.beginPath(); g.moveTo(...P[0]); g.lineTo(...P[1]); g.lineTo(...b); g.lineTo(...a); g.fill(); g.globalAlpha = .6; g.setLineDash([4, 5]); g.lineWidth = 1; L([a[0], (P[0][1] + a[1]) / 2], [b[0], (P[1][1] + b[1]) / 2]); g.setLineDash([]); g.globalAlpha = 1; } }
      else if (z.k === 'box') { const [a, b] = P, x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w = Math.abs(a[0] - b[0]), h = Math.abs(a[1] - b[1]); g.globalAlpha = .1 * v; g.fillStyle = col; g.fillRect(x, y, w, h); g.globalAlpha = v; g.strokeRect(x, y, w, h); g.globalAlpha = 1; }
      else if (z.k === 'fib') { const [a, b] = P, x0 = Math.min(a[0], b[0]), e = Math.max(a[0], b[0], x0 + 40), mid = b[1]; g.setLineDash([3, 4]); g.lineWidth = 1; L(a, b, 1); g.setLineDash([]); g.shadowBlur = 0; g.font = font(13, 600); g.textBaseline = 'bottom'; g.textAlign = 'left'; FIB.forEach((f, j) => { const y = lerp(mid, lerp(b[1], a[1], f), easeOut(v)); if (j) { g.globalAlpha = .06 + .02 * j; g.fillStyle = col; const yp = lerp(mid, lerp(b[1], a[1], FIB[j - 1]), easeOut(v)); g.fillRect(x0, Math.min(y, yp), W - x0, Math.abs(y - yp)); } g.globalAlpha = f === .618 || f === .5 || f === .382 ? 1 : .6; g.lineWidth = 1.2; L([x0, y], [W, y], 1); g.fillStyle = K.ink; g.fillText(`${num(f * 100, 1)}%  ${money(lerp(z.p[1][1], z.p[0][1], f), c.m)}`, x0 + 6, y - 3); g.globalAlpha = 1; }); void e; }
      else if (z.k === 'brush') { g.lineWidth += .6; const n = Math.max(2, Math.ceil(P.length * v)); g.beginPath(); P.slice(0, n).forEach((q, j) => (j ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.stroke(); }
      else if (z.k === 'note') { g.font = font(13, 600); const w = g.measureText(z.s).width + 20, x = P[0][0], y = P[0][1] - 32 + (1 - v) * 10; z.w = w; g.globalAlpha = v; g.fillStyle = on ? '#1b2040' : '#141830'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, P[0][1]); g.lineTo(x, y); g.lineTo(x + w - 7, y); g.lineTo(x + w, y + 7); g.lineTo(x + w, y + 24); g.lineTo(x + 9, y + 24); g.closePath(); g.fill(); g.stroke(); g.fillStyle = K.ink; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(z.s, x + 10, y + 12.5); g.globalAlpha = 1; }
      else if (z.k === 'ruler') this.ruler(c, g, z, P);
      g.shadowBlur = 0; if (i === this.sel && z.k !== 'brush') for (const h of this.handles(z)) { g.fillStyle = K.bg; g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(h[0], h[1], 5.5, 0, 7); g.fill(); g.stroke(); }
    }); return live;
  }
  ruler(c, g, z, P) {
    const [a, b] = P, up = z.p[1][1] >= z.p[0][1], col = up ? rgb.up : rgb.dn, x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w = Math.abs(a[0] - b[0]), h = Math.abs(a[1] - b[1]); g.shadowBlur = 0; g.fillStyle = `rgba(${col},.13)`; g.fillRect(x, y, w, h); g.strokeStyle = `rgba(${col},.9)`; g.lineWidth = 1.2; g.beginPath(); g.moveTo(a[0], b[1]); g.lineTo(b[0], b[1]); g.moveTo(b[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.setLineDash([3, 4]); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.setLineDash([]);
    const S = c.S, d = Math.abs(z.p[1][0] - z.p[0][0]) / DAY, L = S.lv[c.lv], bars = Math.abs(S.at(c.lv, S.u(z.p[1][0])) - S.at(c.lv, S.u(z.p[0][0]))), t = [`${pct(100 * (z.p[1][1] / z.p[0][1] - 1))}`, `${money(z.p[1][1] - z.p[0][1], c.m)} in ${d < 2 ? num(d * 24, 0) + ' hours' : d < 60 ? num(d, 0) + ' days' : d < 730 ? num(d / 30.44, 1) + ' months' : num(d / 365.25, 1) + ' years'}, ${bars} bars`]; void L; g.font = font(17, 700); const w1 = g.measureText(t[0]).width; g.font = font(13, 500); const w2 = g.measureText(t[1]).width, tw = Math.max(w1, w2) + 22, tx = clamp((a[0] + b[0]) / 2 - tw / 2, 6, c.right - tw - 6), ty = up ? Math.max(c.top - 6, y - 56) : Math.min(c.bot - 48, y + h + 8); g.fillStyle = '#141830'; g.strokeStyle = `rgba(${col},.8)`; pill(g, tx, ty, tw, 48, 4); g.fill(); g.stroke(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = `rgb(${col})`; g.font = font(17, 700); g.fillText(t[0], tx + tw / 2, ty + 16); g.fillStyle = K.ink; g.font = font(13, 500); g.fillText(t[1], tx + tw / 2, ty + 35);
  }
}
const lineY = (a, b, x) => (b[0] === a[0] ? a[1] : a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]));
void isN; void day; void motion;
