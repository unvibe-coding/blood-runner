// How long do simulated people last?  node tools/difficulty.mjs game/drip.wasm [number of people, default 400]
// A player aims for the right moment but misses it by a random amount (ms), and sometimes notices a danger too late (a lapse).
// Mosquito: run under it, unless a lapse makes the player jump at it. Beetle: small jump. Flea: high jump (hold 50), a bit early. Tick: medium jump (hold 30), earlier.
// The middle of 400 very good players moves by about 25 seconds from run to run of the rules, so use 1600 people to compare two settings.
import { makeWasm, pillars } from '../rules/test.mjs';
const PEOPLE = +process.argv[3] || 400, g = makeWasm(process.argv[2])(), H = 560 * 560 / 2400; let seed = 1; const R = () => ((seed = (seed * 48271) % 2147483647) / 2147483647), N = () => Math.sqrt(-2 * Math.log(R())) * Math.cos(6.2832 * R());
function play(s, sd, lapse) {
  g.init(s, 0); let hold = 0, aim = null, key = null, jumpsAtMosquito = false;
  while (g.S[1] === 1 && g.S[0] < 400) {
    const S = g.S; let h = 0;
    if (hold > 0) { hold--; h = 1; } else if (S[5]) {
      const P = pillars(S), i = P.findIndex(p => S[2] + 14 > p.x0 && S[2] - 14 < p.x1 && p.top === S[3]);
      if (i >= 0 && P[i + 1]) {
        const A = P[i], B = P[i + 1], v = S[6], gap = B.x0 - A.x1, reach = v * (560 / 1200 + Math.sqrt(2 * (H - (B.top - A.top)) / 2200)), ahead = A.bug === 1 && A.bugX > S[2] - 5;
        const k = ahead ? 'b' + A.x0 : 'e' + A.x1;
        // a mosquito is run under; only a lapse makes the player jump at it
        if (k !== key) { key = k; aim = N() * sd / 1000 * v + (R() < lapse ? 0.35 * v : 0); jumpsAtMosquito = R() < lapse; }
        const bug = ahead && (A.kind !== 1 || jumpsAtMosquito);
        // beetle (and a mistaken mosquito): small jump; flea: high jump; tick: a bit earlier, medium jump
        const at = bug ? A.bugX - (A.kind === 3 ? 0.4 : A.kind === 2 ? 0.45 : 0.3) * v : A.x1 - (reach - gap) / 2;
        if (S[2] >= at + aim) { hold = Math.max(4, Math.round((bug ? [12, 12, 50, 30][A.kind] : 50) + N() * 8)); h = 1; key = null; }
      }
    }
    g.step(h);
  }
  return [g.S[0], g.S[9], g.S[11]];
}
const q = (a, f) => a[Math.floor(a.length * f)];
for (const [who, sd, lapse] of [['first try', 130, 0.06], ['getting it', 85, 0.03], ['good', 55, 0.01], ['very good', 35, 0.003]]) {
  const r = Array.from({ length: PEOPLE }, (_, s) => play(s + 1, sd, lapse)), t = r.map(x => x[0]).sort((a, b) => a - b), p = r.map(x => x[1]).sort((a, b) => a - b);
  console.log(who.padEnd(11), `seconds: quarter ${q(t, .25).toFixed(0)}, middle ${q(t, .5).toFixed(0)}, best tenth ${q(t, .9).toFixed(0)}`, ` score middle ${q(p, .5)}`, ` ended by bug ${(100 * r.filter(x => x[2] === 2).length / PEOPLE).toFixed(0)}%`);
}
