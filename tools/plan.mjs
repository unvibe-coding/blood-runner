// Plans a run worth filming with the real rules: items collected, bugs of all kinds popped, a jump at the very last moment, then the end.
// Returns press times in game seconds that still work when every press is one step early or late.
import { makeWasm, pillars } from '../rules/test.mjs'; import { root } from './browser.mjs';
const g = makeWasm(root + '/game/drip.wasm')();
export function replay(seed, presses, end, shift = 0) {
  g.init(seed, 1); const r = { pops: 0, near: 0, drops: 0, dead: 0, popAt: 0, kinds: '' }; let was = [];
  while (g.S[0] < end) {
    const t = g.S[0] + shift / 120; was = Array.from({ length: 12 }, (_, i) => g.S[35 + 8 * i]); g.step(presses.some(([a, b]) => t >= a - 1e-6 && t < b - 1e-6) ? 1 : 0); const S = g.S;
    if (S[10] & 8) { r.pops++; r.popAt ||= S[0]; was.forEach((b, i) => { if (b === 1 && S[35 + 8 * i] === 2) r.kinds += S[272 + i]; }); } if (S[10] & 16) { r.dead = S[0]; break; }
    if (S[10] & 1) { const p = pillars(S).find(p => Math.abs(p.x1 - S[2]) < 30); if (p && S[2] > p.x1 - 2) r.near = S[0]; }
  }
  r.drops = g.S[8]; r.score = g.S[9]; return r;
}
export function plan(seed, { length = 31, nearAt = 15 } = {}) {
  g.init(seed, 1); const presses = [], H = 560 * 560 / 2400; let near = false;
  const tryJump = hold => { const A = g.S.slice(), r = { pop: false, ok: false, drops: g.S[8] }; let n = 0; do { g.step(n < hold ? 1 : 0); if (g.S[10] & 8) r.pop = true; n++; } while (g.S[1] === 1 && (!g.S[5] || n < 3) && n < 400); for (let i = 0; i < 20 && g.S[1] === 1; i++) g.step(0); r.ok = g.S[1] === 1; r.drops = g.S[8] - r.drops; g.S.set(A); return r; };
  const doJump = hold => { presses.push([g.S[0], g.S[0] + hold / 120]); let n = 0; do { g.step(n < hold ? 1 : 0); n++; } while (g.S[1] === 1 && (!g.S[5] || n < 3) && n < 400); };
  while (g.S[0] < 1.2) g.step(0); doJump(24);
  while (g.S[1] === 1 && g.S[0] < length + 6) {
    const S = g.S; if (!S[5]) { g.step(0); continue; }
    const P = pillars(S), i = P.findIndex(p => S[2] + 14 > p.x0 && S[2] - 14 < p.x1 && p.top === S[3]), A = P[i], B = P[i + 1]; if (!A || !B) { g.step(0); g.step(0); continue; }
    if (S[0] > length) { g.step(0); g.step(0); continue; } // let it end: no more presses
    const v = S[6], gap = B.x0 - A.x1, reach = v * (560 / 1200 + Math.sqrt(2 * (H - (B.top - A.top)) / 2200));
    if (A.bug === 1 && A.bugX > S[2]) { const d = (A.bugX - S[2]) / v; if (d < 0.8) { const h = [56, 44, 34, 26].find(h => { const r = tryJump(h); return r.pop && r.ok; }); if (h) { doJump(h); continue; } if (d < 0.3) { const h = [30, 14].find(h => tryJump(h).ok); if (h) { doJump(h); continue; } } } }
    else if (!near && S[0] > nearAt && gap / reach < 0.62) { if (S[2] >= A.x1 + 2) { if (tryJump(56).ok) { doJump(56); near = true; continue; } return null; } }
    else if (S[2] >= A.x1 - (reach - gap) / 2 - 2) { const h = [56, 40, 24].find(h => tryJump(h).ok); if (h) { doJump(h); continue; } }
    g.step(0); g.step(0);
  }
  return presses;
}
export function best(from = 1, to = 1500, opt) {
  const good = []; for (let s = from; s < to; s++) { const p = plan(s, opt); if (!p) continue; const rs = [0, -2, -1, 1, 2].map(k => replay(s, p, 60, k)), a = rs[0]; if (rs.every(r => r.kinds === a.kinds && r.dead > 28 && r.dead < 36 && r.near && Math.abs(r.dead - a.dead) < 0.2) && a.pops >= 2) good.push({ seed: s, ...a, presses: p }); }
  const v = r => r.drops + 40 * new Set(r.kinds).size + 4 * Math.min(r.pops, 8); return good.sort((a, b) => v(b) - v(a));
}
if (process.argv[1] === import.meta.filename) { const b = best(); console.log(b.length, 'good runs'); for (const r of b.slice(0, 5)) console.log(JSON.stringify({ ...r, presses: r.presses.length })); }
