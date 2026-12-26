// Fresh numbers while the page is open. data/markets.json says how: nothing (a snapshot, as in the preview), "live": 1 (an updater renews the
// files, and every minute the small ones are asked for again) or "live": 2 (plain files on a plain host: this browser asks the exchange itself).
// Either way the markets on the charts come straight from Hyperliquid's public feed, so that their last bar moves as people trade.
// Nothing the visitor types, stars or draws is sent.
import { mk, BY, DAY, HOUR, isN, loadMarkets, forget, getJSON } from './core.js?v=34e10657';
import { loaded } from './bars.js?v=34e10657';
import { days } from './risk.js?v=34e10657';

const FEED = 'wss://api.hyperliquid.xyz/ws', ASK = 'https://api.hyperliquid.xyz/info', S = { on: false, was: null, want: new Set(), have: new Set(), got: new Map(), ws: null, tries: 0, last: 0, raw: new Map(), first: new Map(), size: new Map(), turn: 0, heard: new Map(), D: null };
const tell = (k) => dispatchEvent(new CustomEvent('fresh', { detail: k }));
export const live = () => S.on && S.ws?.readyState === 1 && Date.now() - S.last < 9e4;

export function start() {
  if (!mk.live || S.on) return; S.on = true; loaded.tell = mend; const next = mk.alone ? pull : look;
  if (mk.alone) { S.filed = mk.at; pull(); setTimeout(() => days().then((d) => { S.D = d; for (const [i, a] of S.raw) renew(BY[i], ...a); if (S.raw.size) tell('prices'); }).catch(() => {}), 2500); } else getJSON('data/status.json').then((s) => { S.was = s; }).catch(() => {});
  setInterval(next, 6e4); setInterval(flush, 1000); document.addEventListener('visibilitychange', () => { if (document.hidden) { clearTimeout(S.nap); S.nap = setTimeout(shut, 6e4); } else { clearTimeout(S.nap); next(true); open(); } });
}
// what the updater did since the last look, and which files that makes old
async function look(back) {
  if (document.hidden) return; try {
    if (await loadMarkets(true)) tell('prices'); forget('data/status.json'); const s = await getJSON('data/status.json'), w = S.was || {}, newer = (k) => (s[k]?.ok || 0) > (w[k]?.ok || 0); S.was = s;
    if (newer('news') || newer('checks')) { forget('data/news.json'); tell('news'); } if (newer('days')) { forget('data/days.json'); forget('data/home.json'); tell('day'); } if (newer('hours') || newer('days') || back === true && Date.now() - S.last > 36e5) tell('bars');
    if (newer('dates')) forget('data/cal.json'); if (newer('holders')) { forget('data/water.json'); tell('holders'); } if (newer('bis') || newer('countries')) forget('data/world.json');
  } catch { /* the next minute tries again */ }
}
export const status = () => S.was;
const post = async (b) => { const r = await fetch(ASK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); if (!r.ok) throw new Error('exchange ' + r.status); return r.json(); };

// ---- no updater: every price once a minute from the exchange (the three small places every ten), and how unusual each move is, worked out here
const PLACES = ['', 'xyz', 'para', 'io', 'mkts'];
function pull(back) {
  const now = Date.now(); if (document.hidden && S.turn || back === true && now - mk.at < 2e4) return; if (back === true && now - S.last > 36e5) tell('bars'); return read(S.turn++ % 10 ? PLACES.slice(0, 2) : PLACES);
}
// "as of" is the time of the older of the two big places. One that does not answer (too many questions from the same connection, say) is asked once more soon, then with the next minute
async function read(places, again) {
  const now = Date.now(), left = []; let n = 0;
  await Promise.all(places.map(async (dex) => { try { const [u, c] = await post(dex ? { type: 'metaAndAssetCtxs', dex } : { type: 'metaAndAssetCtxs' }); S.heard.set(dex, now); u.universe.forEach((x, j) => { const m = BY[x.name], k = c[j]; if (!m || m.e || x.isDelisted || !(+k?.markPx > 0)) return; const a = [+k.markPx, +k.prevDayPx, +k.dayNtlVlm || 0, now]; S.raw.set(m.i, a); renew(m, ...a); n++; }); } catch { left.push(dex); } }));
  if (n) { mk.at = Math.max(mk.at, Math.min(...PLACES.slice(0, 2).map((d) => S.heard.get(d) || 0))); tell('prices'); } if (left.length && !again) setTimeout(read, 1e4 + 1e4 * Math.random(), left, true);
}
export function renew(m, p, was, v, now) {
  const today = Math.floor(now / DAY); if (!S.first.has(m.i)) S.first.set(m.i, [m.p, m.w]); m.p = p; m.v = Math.round(v); for (const k of 'drwx') delete m[k];
  if (was > 0) { m.d = 100 * (p / was - 1); if (m.q) m.r = rank(m, 'd', Math.log(p / was), today); } const c = weekAgo(m, today); if (c) { m.w = 100 * (p / c - 1); if (m.y) m.x = rank(m, 'w', Math.log(p / c), today); }
}
// the close of seven days ago: the file knows it for its own day, and the year of moves carries it on
function weekAgo(m, today) {
  const [p, w] = S.first.get(m.i), then = Math.floor(S.filed / DAY), D = S.D, r = D?.r[m.i]; if (!isN(w)) return null; let c = p / (1 + w / 100); if (today === then) return c; if (!r) return null;
  for (let t = then - 6; t <= today - 7; t++) { const x = r.x[r.x.length - 1 - (D.end - t)]; if (!isN(x)) return null; c *= Math.exp(x); } return c;
}
// bigger than how many of 100 of its own days or weeks. Until the year of moves is here, or for a market younger than that, from the one mark in the file: nine in ten are smaller than it
function rank(m, k, v, today) {
  const a = sizes(m, k, today), x = Math.abs(v); if (!a) return Math.round(100 * (1 - 10 ** (-100 * x / (k === 'd' ? m.q : m.y)))); let lo = 0, hi = a.length; while (lo < hi) { const c = (lo + hi) >> 1; if (a[c] < x) lo = c + 1; else hi = c; } return Math.round(100 * lo / a.length);
}
function sizes(m, k, today) {
  const D = S.D, r = D?.r[m.i]; if (!r) return null; const key = `${m.i}|${k}|${today}`; if (S.size.has(key)) return S.size.get(key); const n = r.x.length, we = (t) => (t + 4) % 7 === 0 || (t + 4) % 7 === 6, coin = m.g === 'coins'; let a = [];
  for (let j = 0; j < n; j++) { const t = D.end - (n - 1) + j; if (t >= today) break; if (k === 'd') { if (t >= today - 180 && r.x[j] !== null && (coin || we(t) === we(today))) a.push(Math.abs(r.x[j])); } else if (j >= 6 && t >= today - 365) { let s = 0; for (let i = j - 6; i <= j && s !== null; i++) s = r.x[i] === null ? null : s + r.x[i]; if (s !== null) a.push(Math.abs(s)); } }
  a = a.length < 40 ? null : a.sort((x, y) => x - y); S.size.set(key, a); return a;
}
export const study = (D, filed) => { S.D = D; S.filed = filed; S.size.clear(); S.first.clear(); };          // for the checks

// The files are up to an hour old, more if the updater was asleep. The bars between their last one and now come from the exchange itself
async function mend(Q, k) {
  const step = k === 'd' ? DAY : HOUR, from = Q.file[k]; if (Math.floor(Date.now() / step) * step === from) return; try {
    const r = await post({ type: 'candleSnapshot', req: { coin: Q.m.i, interval: k === 'd' ? '1d' : '1h', startTime: from, endTime: Date.now() } }); if (Q.file[k] !== from) return;
    const L = r.map((x) => ({ t: x.t, o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v })).filter((x) => x.c > 0); if (!L.length) return; const e = Q.end; Q.mend(k, L); S.mended?.(Q, e);
  } catch { /* the next round of the updater closes the gap */ }
}
export const onMended = (f) => { S.mended = f; };

// ---- the markets on the charts: `ids` are followed, f(id, step, bar) hears of each at most once a second
export function follow(ids, f) { S.f = f; S.want = new Set(ids.flatMap((i) => [i + '|1d', i + '|1h'])); if (!S.on) return; if (!S.want.size) { clearTimeout(S.nap); S.nap = setTimeout(shut, 6e4); return; } clearTimeout(S.nap); open(); }
const ask = (method, k) => { const [coin, interval] = k.split('|'); S.ws.send(JSON.stringify({ method, subscription: { type: 'candle', coin, interval } })); };
function agree() { if (S.ws?.readyState !== 1) return; for (const k of S.have) if (!S.want.has(k)) { ask('unsubscribe', k); S.have.delete(k); } for (const k of S.want) if (!S.have.has(k)) { ask('subscribe', k); S.have.add(k); } }
function open() {
  if (!S.on || !S.want.size || document.hidden) return; if (S.ws && S.ws.readyState < 2) { agree(); return; } let w; try { w = new WebSocket(FEED); } catch { return; } S.ws = w; S.have.clear();
  w.onopen = () => { S.tries = 0; agree(); clearInterval(S.beat); S.beat = setInterval(() => { if (w.readyState === 1) w.send('{"method":"ping"}'); }, 45e3); };
  w.onmessage = (e) => { if (S.ws !== w) return; let j; try { j = JSON.parse(e.data); } catch { return; } if (j.channel !== 'candle' || !j.data) return; const d = j.data, k = d.s + '|' + d.i; S.last = Date.now(); if (S.want.has(k)) S.got.set(k, { t: d.t, o: +d.o, h: +d.h, l: +d.l, c: +d.c, v: +d.v }); };
  w.onclose = () => { if (S.ws !== w) return; S.ws = null; clearInterval(S.beat); clearTimeout(S.again); S.again = setTimeout(open, Math.min(6e4, 2000 * 2 ** S.tries++)); };
}
function shut() { const w = S.ws; S.ws = null; clearInterval(S.beat); clearTimeout(S.again); if (w) w.close(); }
function flush() { if (!S.got.size) return; const g = [...S.got]; S.got.clear(); for (const [k, b] of g) { const [i, s] = k.split('|'); if (b.c > 0) S.f?.(i, s === '1d' ? 'd' : 'h', b); } }
