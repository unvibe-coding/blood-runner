// How long do simulated people last?  node tools/difficulty.mjs game/drip.wasm
// A player aims for the right moment but misses it by a random amount (ms), and sometimes notices a danger too late.
import { makeWasm, pillars } from '../experiment/starter/test.mjs';
const g = makeWasm(process.argv[2])(), H = 560 * 560 / 2400; let seed = 1; const R = () => ((seed = (seed * 48271) % 2147483647) / 2147483647), N = () => Math.sqrt(-2 * Math.log(R())) * Math.cos(6.2832 * R());
function play(s, sd, lapse) {
  g.init(s, 0); let hold = 0, aim = null, key = null;
  while (g.S[1] === 1 && g.S[0] < 400) {
    const S = g.S; let h = 0;
    if (hold > 0) { hold--; h = 1; } else if (S[5]) {
      const P = pillars(S), i = P.findIndex(p => S[2] + 14 > p.x0 && S[2] - 14 < p.x1 && p.top === S[3]);
      if (i >= 0 && P[i + 1]) {
        const A = P[i], B = P[i + 1], v = S[6], gap = B.x0 - A.x1, reach = v * (560 / 1200 + Math.sqrt(2 * (H - (B.top - A.top)) / 2200)), bug = A.bug === 1 && A.bugX > S[2] - 5;
        const k = bug ? 'b' + A.x0 : 'e' + A.x1; if (k !== key) { key = k; aim = N() * sd / 1000 * v + (R() < lapse ? 0.35 * v : 0); }
        const at = bug ? A.bugX - 0.3 * v : A.x1 - (reach - gap) / 2;
        if (S[2] >= at + aim) { hold = Math.max(4, Math.round((bug ? 12 : 50) + N() * 8)); h = 1; key = null; }
      }
    }
    g.step(h);
  }
  return [g.S[0], g.S[9], g.S[11]];
}
const q = (a, f) => a[Math.floor(a.length * f)];
for (const [who, sd, lapse] of [['first try', 130, 0.06], ['getting it', 85, 0.03], ['good', 55, 0.01], ['very good', 35, 0.003]]) {
  const r = Array.from({ length: 400 }, (_, s) => play(s + 1, sd, lapse)), t = r.map(x => x[0]).sort((a, b) => a - b), p = r.map(x => x[1]).sort((a, b) => a - b);
  console.log(who.padEnd(11), `seconds: quarter ${q(t, .25).toFixed(0)}, middle ${q(t, .5).toFixed(0)}, best tenth ${q(t, .9).toFixed(0)}`, ` score middle ${q(p, .5)}`, ` ended by bug ${(100 * r.filter(x => x[2] === 2).length / 400).toFixed(0)}%`);
}
