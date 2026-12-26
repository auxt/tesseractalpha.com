// How far prices may travel, worked out here from a year of daily moves. The same steps as in our tests:
// volatility that forgets 6% a day, correlations of 120 days pulled a fifth of the way to their average.
import { getJSON, forget, isN, DAY } from './core.js?v=c75cd6a7';
export const K50 = .6863, K90 = 2.0982;
let job = null;
export const days = (again) => (again && (forget('data/days.json'), (job = null)), (job ??= getJSON('data/days.json').then((d) => {
  for (const k in d.r) { const a = d.r[k]; let v = 0, n = 0; const S = []; for (let j = 0; j < a.length; j++) { if (a[j] !== null) { const x = a[j] / 1e4; v = n ? .94 * v + .06 * x * x : x * x; n++; } S.push(n >= 30 ? v : null); } d.r[k] = { x: a.map((q) => (q === null ? null : q / 1e4)), S }; }
  return d;
}).catch((e) => { job = null; throw e; })));
export const sigma = (D, id) => { const r = D.r[id]; return r ? Math.sqrt(r.S[r.S.length - 1]) : null; };
// how rough this market is now, against its own last year: 0 to 1
export const rough = (D, id) => { const r = D.r[id]; if (!r) return null; const a = r.S.filter(isN), s = a[a.length - 1]; return a.filter((x) => x < s).length / a.length; };
export function mix(H, D) {
  const n = H.length, T = H.reduce((a, h) => a + h[1], 0), w = H.map((h) => h[1] / T), R = H.map((h) => D.r[h[0]]), N = R[0].x.length, s = R.map((r) => Math.sqrt(r.S[N - 1])), U = R.map(() => []);
  for (let j = N - 120; j < N; j++) { const u = R.map((r) => (r.x[j] === null || !r.S[j - 1] ? null : r.x[j] / Math.sqrt(r.S[j - 1]))); if (u.every((v) => v !== null)) u.forEach((v, i) => U[i].push(v)); }
  const corr = (a, b) => { const q = a.length, ma = a.reduce((x, y) => x + y, 0) / q, mb = b.reduce((x, y) => x + y, 0) / q; let c = 0, p = 0, r = 0; for (let i = 0; i < q; i++) { c += (a[i] - ma) * (b[i] - mb); p += (a[i] - ma) ** 2; r += (b[i] - mb) ** 2; } return c / Math.sqrt(p * r); };
  const C = R.map((_, i) => R.map((_, j) => (i === j ? 1 : corr(U[i], U[j])))); if (n > 1) { let m = 0; C.forEach((r, i) => r.forEach((v, j) => { if (i !== j) m += v; })); m /= n * (n - 1); C.forEach((r, i) => r.forEach((v, j) => { if (i !== j) r[j] = .8 * v + .2 * m; })); }
  const ws = w.map((x, i) => x * s[i]), Cw = C.map((r) => r.reduce((a, v, j) => a + v * ws[j], 0)), va = ws.reduce((a, x, i) => a + x * Cw[i], 0), risk = ws.map((x, i) => x * Cw[i] / va);
  let worst = [0, 0]; for (let j = 7; j <= N; j++) { let ok = true, v = 0; for (let i = 0; i < n; i++) { let g = 0; for (let q = j - 7; q < j; q++) { const x = R[i].x[q]; if (x === null) { ok = false; break; } g += x; } if (!ok) break; v += w[i] * Math.exp(g); } if (ok && v - 1 < worst[0]) worst = [v - 1, j - 1]; }
  const b = D.r.BTC.x, M = [], Q = []; for (let j = N - 120; j < N; j++) if (b[j] !== null && R.every((r) => r.x[j] !== null)) { M.push(R.reduce((a, r, i) => a + w[i] * (Math.exp(r.x[j]) - 1), 0)); Q.push(Math.exp(b[j]) - 1); } const mq = Q.reduce((a, x) => a + x, 0) / Q.length, mm = M.reduce((a, x) => a + x, 0) / M.length, beta = Q.reduce((a, x, i) => a + (x - mq) * (M[i] - mm), 0) / Q.reduce((a, x) => a + (x - mq) ** 2, 0);
  const path = [1]; { const p = [], v = w.map(() => 0); for (let j = N - 1; j >= N - 30; j--) { if (R.some((r) => r.x[j] === null)) break; R.forEach((r, i) => (v[i] -= r.x[j])); p.push(w.reduce((a, x, i) => a + x * Math.exp(v[i]), 0)); } path.unshift(...p.reverse()); }
  return { T, w, s, C, risk, sp: Math.sqrt(7 * va), worst, worstDay: (D.end - (N - 1) + worst[1]) * DAY, beta, path };
}
