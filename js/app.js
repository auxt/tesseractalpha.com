// The door to every room.
import { $, $$, loadMarkets, mk, SLUG, motion, mem, icon, wake, go, decode, BY, moment } from './core.js?v=9a548b5b';
import { initFind, openFind } from './find.js?v=9a548b5b';
import * as charts from './chartroom.js?v=9a548b5b';
import * as live from './live.js?v=9a548b5b';

const ROOMS = [
  ['charts', 'Charts', 'M3 17l5-6 4 3 8-9M15 5h5v5'], ['movers', 'Movers', 'M10.500 16.500a3.500 3.500 0 1 1-7 0 3.500 3.500 0 0 1 7 0zM21 11.500a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM10.500 5.500a2 2 0 1 1-4 0 2 2 0 0 1 4 0z'],
  ['world', 'World', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18'], ['news', 'News', 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z'],
  ['weather', 'Weather', 'M2 9c3-4 5-4 7 0s4 4 7 0 4-4 6-1M2 16c3-4 5-4 7 0s4 4 7 0 4-4 6-1'], ['underwater', 'Underwater', 'M2 9h20M12 9v11M8 16l4 4 4-4'],
];
const LATE = { home: () => import('./home.js?v=9a548b5b'), movers: () => import('./movers.js?v=9a548b5b'), world: () => import('./world.js?v=9a548b5b'), news: () => import('./news.js?v=9a548b5b'), weather: () => import('./weather.js?v=9a548b5b'), underwater: () => import('./under.js?v=9a548b5b') };
const open = {}, old = {}; let at = null;

$('#rooms').innerHTML = ROOMS.map(([k, n, d]) => `<a href="#${k}" data-k="${k}">${icon(d, 20)}${n}</a>`).join('') + '<i id="glide" aria-hidden="true"></i>';
function glide() { const a = $('#rooms a[aria-current]'), g = $('#glide'); if (!a) { g.style.width = '0'; return; } g.style.width = a.offsetWidth - 24 + 'px'; g.style.transform = `translateX(${a.offsetLeft + 12}px)`; }
addEventListener('resize', glide); document.fonts?.ready.then(glide);

async function show() {
  const h = decodeURIComponent(location.hash.slice(1)), i = h.indexOf('-'), k0 = i < 0 ? h : h.slice(0, i), arg = i < 0 ? '' : h.slice(i + 1), k = document.getElementById('r-' + k0) ? k0 : 'home', was = at; at = k;
  $$('.room').forEach((r) => { r.hidden = r.id !== 'r-' + k; }); $$('#rooms a').forEach((a) => (a.dataset.k === k ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'))); glide(); document.body.dataset.room = k; $('footer').hidden = k === 'charts' && innerWidth > 900;
  if (was && was !== k) { open[was]?.exit?.(); scrollTo(0, 0); const r = $('#r-' + k); r.classList.remove('enter'); void r.offsetWidth; r.classList.add('enter'); }
  if (k !== 'charts') document.title = k === 'home' ? 'TesseractAlphaLite' : k[0].toUpperCase() + k.slice(1) + ', TesseractAlphaLite';
  if (k === 'charts') { const id = SLUG[arg]; if (!open.charts) { charts.room.want = id; open.charts = charts; charts.initCharts(); } else { if (id) charts.showMarket(id); charts.enter(); renewed('charts'); } }
  else { if (!open[k]) { try { const m = await LATE[k](); if (!open[k]) { open[k] = m; await m.init(arg); } } catch (e) { console.error(e); const r = $('#r-' + k); if (!r.innerHTML) r.innerHTML = '<div class="wrap"><h1>This room did not open</h1><p class="lead">Something it needs did not arrive. Please try again in a moment.</p></div>'; return; } } if (at === k) { renewed(k); open[k].enter?.(arg); } }
  if (was && was !== k) $('#r-' + k + ' h1')?.focus({ preventScroll: true });
}
// numbers that came while a room was closed
function renewed(k) { if (!old[k]) return; const q = old[k]; delete old[k]; for (const x of q) open[k].fresh?.(x); }
addEventListener('fresh', (e) => { for (const k in open) if (k === at) { try { open[k].fresh?.(e.detail); } catch (x) { console.error(x); } } else (old[k] ??= new Set()).add(e.detail); foot(); });
function foot() { if (!mk.live) return; if (mk.alone) { $('#foot').textContent = `TesseractAlphaLite, a test. Prices come straight from Hyperliquid, as of ${moment(mk.at)}. Headlines are as of ${moment(mk.told)}, in our own words. Facts for everyone, not advice for you.`; return; } const s = live.status() || {}, t = (k) => (s[k]?.ok ? moment(s[k].ok * 1000) : 'not yet'); $('#foot').textContent = `TesseractAlphaLite, in test on this computer and not public. Prices as of ${moment(mk.at)}, headlines looked for at ${t('news')}. Facts for everyone, not advice for you.`; }
function still(v = !motion.still) { motion.still = v; mem.set('still', v); document.body.classList.toggle('still', v); const b = $('#still'); b.setAttribute('aria-pressed', v); b.setAttribute('aria-label', v ? 'Let everything move again' : 'Pause all motion'); b.title = b.getAttribute('aria-label'); b.innerHTML = icon(v ? 'M8 5l11 7-11 7z' : 'M8 5v14M16 5v14', 18); dispatchEvent(new Event('motion')); }
$('#still').onclick = () => still(); if (motion.still) still(true); $('#seek').onclick = () => openFind(); $('#cshut').onclick = () => $('#card').close(); $('#card').addEventListener('click', (e) => { if (e.target === $('#card')) $('#card').close(); });
addEventListener('keydown', (e) => { if (e.target.closest?.('input,select,textarea,dialog')) return; if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); openFind(); return; } if (at === 'charts') charts.keys(e); else open[at]?.keys?.(e); });
addEventListener('hashchange', show); addEventListener('motion', () => open[at]?.enter?.());
loadMarkets().then(() => { initFind(); show(); live.start(); foot(); }).catch((e) => { console.error(e); $('#r-home').innerHTML = '<div class="wrap"><h1>The prices did not arrive</h1><p class="lead">Please reload the page in a moment.</p></div>'; });
void wake; void go; void decode; void mk; void BY;
