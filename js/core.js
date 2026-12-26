// Shared by every room: the market list, motion, canvases, words and numbers.
export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const DAY = 864e5, HOUR = 36e5;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, p) => a + (b - a) * p;
export const ease = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
export const easeOut = (u) => 1 - (1 - clamp(u, 0, 1)) ** 3;
export const isN = (x) => x !== null && x !== undefined && Number.isFinite(x);
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// colours, in one place for the drawing code (the same values are in css/app.css)
export const K = { bg: '#070914', bg1: '#0b0e1c', panel: '#11152a', ink: '#e9edff', soft: '#a3acd0', dim: '#7f88b0', up: '#3ae3d2', dn: '#ff4f8b', gold: '#ffd257', vio: '#c792ff', blue: '#4b8dff', line: 'rgba(160,170,255,.14)' };
export const rgb = { up: '58,227,210', dn: '255,79,139', ink: '233,237,255', vio: '199,146,255', gold: '255,210,87', blue: '75,141,255', soft: '163,172,208' };
export const FACE = '"Instrument Sans",system-ui,sans-serif', HEAD = '"Chakra Petch","Instrument Sans",sans-serif';
export const font = (px, w = 500, f = FACE) => `${w} ${px}px ${f}`;

// what this browser remembers for this viewer only
export const mem = {
  get(k, d = null) { try { const v = localStorage.getItem('ta3:' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('ta3:' + k, JSON.stringify(v)); } catch { /* a private window: nothing is kept */ } },
};

// what the first version of the preview kept, so that nothing starred, drawn or typed there is lost
export const before = (k) => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v : null; } catch { return null; } };

// ---- motion: one loop for the whole page. A painter returns false when it has nothing left to move.
const quiet = matchMedia('(prefers-reduced-motion: reduce)');
export const motion = { still: mem.get('still', false), t: 0, get calm() { return this.still || quiet.matches; } };
const running = new Set(); let raf = 0, last = 0;
export function wake(f) { running.add(f); if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
export function sleep(f) { running.delete(f); }
function tick(now) {
  raf = 0; const dt = clamp((now - last) / 1000, 0.001, 0.05); last = now; if (!motion.calm) motion.t += dt;
  for (const f of [...running]) { let go; try { go = f(dt, now); } catch (e) { running.delete(f); console.error(e); continue; } if (go === false) running.delete(f); }
  if (running.size && !raf) raf = requestAnimationFrame(tick);
}
quiet.addEventListener?.('change', () => dispatchEvent(new Event('motion')));
// moves a towards b by a share that does not depend on the frame rate; at once when motion is off
export const near = (a, b, speed, dt) => { if (motion.calm) return b; const v = a + (b - a) * (1 - Math.exp(-speed * dt)); return Math.abs(v - b) < Math.abs(b) * 1e-6 + 1e-9 ? b : v; };
// a timed change: run(0..1), then done
export function tween(ms, run, done, e = ease) {
  if (motion.calm || ms <= 0) { run(1); done?.(); return () => {}; }
  let u = 0; const f = (dt) => { u = Math.min(1, u + dt * 1000 / ms); run(e(u)); if (u >= 1) { done?.(); return false; } }; wake(f); return () => sleep(f);
}
// a number in the page that rolls to its new value
const rolls = new WeakMap();
export function roll(el, v, fmt, ms = 450) {
  const o = rolls.get(el) || { v: v }; o.stop?.(); const a = isN(o.v) ? o.v : v; o.v = v; rolls.set(el, o);
  if (motion.calm || a === v) { el.textContent = fmt(v); return; }
  o.stop = tween(ms, (p) => { o.v = lerp(a, v, p); el.textContent = fmt(o.v); }, () => { o.v = v; el.textContent = fmt(v); }, easeOut);
}

// ---- canvases: sharp on every screen, redrawn when their box changes
export function fit(c, max = 2, d = Math.min(max, devicePixelRatio || 1)) {
  const w = c.clientWidth, h = c.clientHeight, W = Math.round(w * d), H = Math.round(h * d);
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h, d];
}
const seen = new Map(), ro = new ResizeObserver((es) => { for (const e of es) seen.get(e.target)?.(); });
export const onSize = (el, f) => { seen.set(el, f); ro.observe(el); };
export function pill(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
// a glowing dot, drawn once and stamped
const dots = new Map();
export function glow(g, x, y, r, col, a = 1) {
  const k = col + '|' + Math.min(64, Math.ceil(r)); let s = dots.get(k);
  if (!s) { const R = Math.min(64, Math.ceil(r)); s = document.createElement('canvas'); s.width = s.height = R * 4; const q = s.getContext('2d'), z = q.createRadialGradient(R * 2, R * 2, 0, R * 2, R * 2, R * 2); z.addColorStop(0, `rgba(${col},.9)`); z.addColorStop(.18, `rgba(${col},.42)`); z.addColorStop(.5, `rgba(${col},.1)`); z.addColorStop(1, `rgba(${col},0)`); q.fillStyle = z; q.fillRect(0, 0, R * 4, R * 4); dots.set(k, s); }
  g.globalAlpha = a; g.drawImage(s, x - r, y - r, r * 2, r * 2); g.globalAlpha = 1;
}

// a small box with a bold first line, kept inside the picture
export function tip(g, x, y, lines, w, h = 1e9, gap = 14) {
  g.font = font(14, 600); let tw = g.measureText(lines[0]).width; g.font = font(13, 500); for (const l of lines.slice(1)) tw = Math.max(tw, g.measureText(l).width); tw = Math.min(w - 8, tw + 24); const th = 14 + 19 * lines.length, X = clamp(x - tw / 2, 4, w - tw - 4), Y = y - gap - th > 2 ? y - gap - th : Math.min(y + gap, h - th - 2);
  g.fillStyle = 'rgba(20,24,48,.97)'; g.strokeStyle = `rgba(${rgb.soft},.4)`; g.lineWidth = 1; pill(g, X, Y, tw, th, 4); g.fill(); g.stroke(); g.textAlign = 'left'; g.textBaseline = 'middle'; lines.forEach((l, i) => { g.font = i ? font(13, 500) : font(14, 600); g.fillStyle = i ? K.soft : K.ink; g.fillText(l, X + 12, Y + 17 + 19 * i, tw - 20); });
}
// the first of several names that fits a width at 13 px or more, with its size; null if none does
export function fitText(g, names, w, px, weight = 700) { for (const s of names) for (let f = Math.max(13, px); f >= 13; f--) { g.font = font(f, weight); if (g.measureText(s).width <= w) return [s, f]; } return null; }
// runs f once, the first time the element is on screen
export function onSeen(el, f) { const o = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { o.disconnect(); f(); } }, { threshold: .25 }); o.observe(el); }

// ---- numbers and dates in words
export const num = (v, d = 0) => { const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); return v < 0 && /[1-9]/.test(s) ? '−' + s : s; };
export const pct = (v, d = 2) => (Math.abs(v) < .5 * 10 ** -d ? '' : v < 0 ? '−' : '+') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%';
export const plain = (v, d) => { const a = Math.abs(v); d ??= a >= 1000 ? 0 : a >= 100 ? 1 : a >= 1 ? 2 : a >= .1 ? 4 : a > 0 ? Math.min(9, 3 - Math.floor(Math.log10(a))) : 0; const s = num(v, d); return d > 2 ? s.replace(/(\.\d\d\d*?)0+$/, '$1') : s; };
export const big = (v) => { const a = Math.abs(v), f = (x, w) => (v < 0 ? '−' : '') + (x >= 100 ? Math.round(x) : +x.toPrecision(3)).toLocaleString('en-US') + w; return a >= 1e12 ? f(a / 1e12, ' trillion') : a >= 1e9 ? f(a / 1e9, ' billion') : a >= 1e6 ? f(a / 1e6, ' million') : a >= 1e3 ? f(a / 1e3, ' thousand') : f(a, ''); };
export const short = (v) => { const a = Math.abs(v); return a >= 1e12 ? num(v / 1e12, 1) + 'T' : a >= 1e9 ? num(v / 1e9, 1) + 'B' : a >= 1e6 ? num(v / 1e6, a >= 1e8 ? 0 : 1) + 'M' : a >= 1e3 ? num(v / 1e3, a >= 1e5 ? 0 : 1) + 'K' : num(v, 0); };
export const day = (t, o) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC', ...o });
export const hhmm = (t, z) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', ...(z ? { timeZone: z } : {}) });
// a moment in the visitor's own time: the clock today, with the day before it on other days
export const moment = (t) => (new Date(t).toDateString() === new Date().toDateString() ? '' : day(t, { year: undefined, timeZone: undefined }) + ', ') + hhmm(t);
// headlines of the last day: since yesterday, unless nobody has looked for new ones since
export const lastDay = (now, then) => (Date.now() - mk.told < 6 * HOUR ? now : then + moment(mk.told));
export const plural = (n, a, b = a + 's') => `${num(n)} ${n === 1 ? a : b}`;

// ---- the markets
export const BY = {}, SLUG = {}, mk = { list: [], at: 0, live: false, alone: false, told: 0 };          // at: when the prices are from; told: the headlines
export const GROUPS = [['coins', 'Coins'], ['shares', 'Shares'], ['funds', 'Funds and indices'], ['commodities', 'Commodities'], ['money', 'Currencies and rates']];
export const SRC = { ecb: 'European Central Bank', ust: 'US Treasury', wb: 'World Bank' };
// young contracts and the older record of the same thing
export const LONGER = { 'xyz:GOLD': 'wb:Gold', 'xyz:SILVER': 'wb:Silver', 'xyz:PLATINUM': 'wb:Platinum', 'xyz:COPPER': 'wb:Copper', 'xyz:CL': 'wb:Crude-average', 'xyz:BRENTOIL': 'wb:Crude-average', 'xyz:NATGAS': 'wb:Natural-US', 'xyz:EUR': 'ecb:USD', 'para:10Y': 'ust:10Yr', 'para:2Y': 'ust:2Yr', 'para:30Y': 'ust:30Yr' };
const jobs = new Map();
export const getJSON = (p) => { let j = jobs.get(p); if (!j) { j = fetch(p).then((r) => { if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); }); j.catch(() => jobs.delete(p)); jobs.set(p, j); } return j; };
export const forget = (p) => jobs.delete(p);
// Asked for again, it changes the markets where they are, so that whoever holds one sees its new price. True if there was something new
export async function loadMarkets(again) {
  if (again) forget('data/markets.json'); const j = await getJSON('data/markets.json'); if (j.at * 1000 <= (mk.at || 0)) return false; mk.at = j.at * 1000; mk.live = !!j.live; mk.alone = j.live === 2; mk.told = (j.told || j.at) * 1000;
  mk.list = j.m.map((m) => { const o = BY[m.i]; if (!o) BY[m.i] = m; else { for (const k in o) if (!(k in m)) delete o[k]; Object.assign(o, m); } SLUG[m.u_] = m.i; return BY[m.i]; }); return true;
}
// what came after a headline: the hour that followed, or, if it is not over yet, the minutes so far
export const since = (x) => (x.o ? `${plural(x.o, 'minute')} later, still counting` : 'in the hour after');
// how a price of this market is written
export const unit = (m) => (m.u === '%' ? '%' : m.g === 'money' || m.u === '' ? '' : '$');
export const money = (v, m, d) => { const u = unit(m); return u === '%' ? num(v, d ?? 2) + '%' : u === '$' ? (v < 0 ? '−$' : '$') + plain(Math.abs(v), d) : plain(v, d ?? (m.g === 'money' && Math.abs(v) < 100 ? 4 : undefined)); };
export const change = (m) => (isN(m.d) ? pct(m.d) + (m.e ? ' in a day' : ' in 24 hours') : isN(m.dp) ? (m.dp < 0 ? '−' : '+') + Math.abs(m.dp).toFixed(2) + ' points in a day' : isN(m.mo) ? pct(m.mo, 1) + ' in a month' : '');
export const moved = (m) => (isN(m.d) ? m.d : isN(m.dp) ? m.dp : m.mo ?? 0);
export const tone = (v) => (v > 0 ? 'up' : v < 0 ? 'dn' : '');

export const mine = new Set(mem.get('mine') || before('mine') || []);
export function star(id, on = !mine.has(id)) { on ? mine.add(id) : mine.delete(id); mem.set('mine', [...mine]); dispatchEvent(new CustomEvent('mine', { detail: id })); }

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export const sparkOf = (m) => [...(m.s || '')].map((c) => B64.indexOf(c) / 63);
export const sparkSVG = (m, w = 72, h = 24) => { const a = sparkOf(m); if (a.length < 2) return `<svg width="${w}" height="${h}" aria-hidden="true"></svg>`; const p = a.map((v, i) => `${(i * (w - 2) / (a.length - 1) + 1).toFixed(1)} ${(h - 2 - v * (h - 4)).toFixed(1)}`).join('L'); return `<svg class="spark ${a[a.length - 1] >= a[0] ? 'up' : 'dn'}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="M${p}"/></svg>`; };

// ---- small pieces of page
export const icon = (d, s = 20) => `<svg class="i" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
export const ICON = { star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9 6.8 19.7l1-5.9L3.500 9.700l5.900-.8z', down: 'M6 9l6 6 6-6', x: 'M6 6l12 12M18 6L6 18', play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14', next: 'M7 5l8 7-8 7M18 5v14', find: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM20 20l-4.700-4.700', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', back: 'M9 7L4 12l5 5M4 12h11a5 5 0 0 1 0 10h-2', fwd: 'M15 7l5 5-5 5M20 12H9a5 5 0 0 0 0 10h2', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', sound: 'M4 10v4h4l5 4V6l-5 4zM17 9a4 4 0 0 1 0 6M19.500 6.500a8 8 0 0 1 0 11', dice: 'M5 5h14v14H5zM9 9h.01M15 15h.01M12 12h.01', link: 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1-1' };
// words that settle into place, once
const GL = 'ABCDEFGHKLMNPRSTUVXYZ0123456789';
export function decode(el, text = el.dataset.t || el.textContent) {
  el.dataset.t = text; el.setAttribute('aria-label', text); if (motion.calm) { el.textContent = text; return; }
  tween(520, (p) => { const n = Math.floor(p * text.length); el.textContent = text.slice(0, n) + [...text.slice(n, n + 5)].map((c) => (/\S/.test(c) ? GL[Math.floor(Math.random() * GL.length)] : c)).join('') ; }, () => { el.textContent = text; }, (u) => u);
}
export const say = (t) => { const e = $('#live'); if (e) { e.textContent = ''; setTimeout(() => { e.textContent = t; }, 40); } };
let toastT; export function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2600); }
export async function copy(t, ok = 'Copied') { try { await navigator.clipboard.writeText(t); toast(ok); } catch { toast('Copying is blocked here. The link: ' + t); } }
// group of buttons where one is on
export function choice(box, items, on, pick) {
  box.innerHTML = items.map(([k, n, extra]) => `<button type="button" data-k="${esc(k)}" aria-pressed="${k === on}"${extra ? ' ' + extra : ''}>${n}</button>`).join('');
  box.onclick = (e) => { const b = e.target.closest('button[data-k]'); if (!b || b.disabled) return; set(b.dataset.k); pick(b.dataset.k); };
  const set = (k) => $$('button[data-k]', box).forEach((b) => b.setAttribute('aria-pressed', b.dataset.k === k)); return set;
}
// the address follows what is on screen, without a new step in the history
export const address = (h) => { try { history.replaceState(null, '', '#' + h); } catch { /* some frames do not allow it */ } };
export const go = (h) => { if (location.hash === '#' + h) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = h; };
export const openChart = (id) => go('charts-' + BY[id].u_);
// into a chart through the thing that was touched: a circle opens at x, y of the canvas
export function dive(cv, x, y, r, id) {
  if (motion.calm) { openChart(id); return; } const o = document.createElement('div'), b = cv.getBoundingClientRect(); o.className = 'iris'; o.style.setProperty('--x', b.left + x + 'px'); o.style.setProperty('--y', b.top + y + 'px'); o.style.setProperty('--r', r + 'px'); document.body.append(o);
  setTimeout(() => openChart(id), 330); setTimeout(() => o.classList.add('out'), 420); setTimeout(() => o.remove(), 900);
}
