// Tests for SPEC.md.   node test.mjs drip.wasm
// Every check runs in a fresh copy of the module, so one crash does not spoil the others.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const DT = 1 / 120, FOOT = 14, BODY_H = 44, H = 560 * 560 / 2400;
const EV = { jump: 1, land: 2, collect: 4, pop: 8, die: 16 };
// the four kinds of bug: beetle, mosquito, flea, tick
const HEIGHT = [26, 20, 22, 38], HALF = [26, 26, 22, 34], WALK = [30, 45, 60, 12], JOIN = [0, 1500, 3500, 6000];
const bugY = (kind, c) => { if (kind === 1) return 56 + 7 * Math.sin(5 * c); if (kind !== 2) return 0; const w = (c % 1.2 - 0.4) / 0.8; return w < 0 ? 0 : 280 * w * (1 - w); };
const speedAt = d => Math.min(420, 180 + d / 90);
const airOf = rise => 560 / 1200 + Math.sqrt(2 * (H - rise) / 2200);

export function makeWasm(file) {
  const mod = new WebAssembly.Module(fs.readFileSync(file));
  return () => {
    const e = new WebAssembly.Instance(mod, {}).exports;
    e.__wasm_call_ctors?.();
    const ptr = e.blood_alloc(320 * 8, 16) >>> 0;
    if (!ptr) throw new Error('blood_alloc failed');
    let v = new Float64Array(e.memory.buffer, ptr, 320);
    const S = () => (v.buffer === e.memory.buffer ? v : (v = new Float64Array(e.memory.buffer, ptr, 320)));
    S().fill(12345.678); // init must not rely on a clean block
    return {
      init: (seed, wait) => e.drip_init(ptr, 320, seed, wait),
      step: held => e.drip_step(ptr, 320, held),
      get S() { return S(); },
    };
  };
}

const ok = (c, m) => { if (!c) throw new Error(m); };
const near = (a, b, tol, m) => ok(Math.abs(a - b) <= tol, `${m}: expected ${b} (+-${tol}), got ${a}`);
const pillars = S => Array.from({ length: 12 }, (_, i) => {
  const p = 32 + 8 * i;
  return { i, x0: S[p], x1: S[p + 1], top: S[p + 2], bug: S[p + 3], bugX: S[p + 4], dir: S[p + 5], min: S[p + 6], max: S[p + 7], kind: S[272 + i], bugY: S[284 + i], clock: S[296 + i] };
}).sort((a, b) => a.x0 - b.x0);
const run = (g, n, held = 0) => { let ev = 0; for (let i = 0; i < n; i++) { g.step(held); ev |= g.S[10]; } return ev; };

// Steps without pressing while the condition holds, but never endlessly.
const until = (g, more) => { for (let n = 0; n < 3000 && more(); n++) g.step(0); };

// A hand-made situation: list the pillars you want, the rest is parked far to the right. A bug: `bug` is its x, `kind` and `clock` are optional.
function scene(g, list, drop = {}) {
  g.init(1, 0); g.step(0);
  const S = g.S;
  S.fill(0, 272, 308);
  for (let i = 0; i < 12; i++) {
    const q = list[i], far = 1e6 + i * 1000;
    S.set(q ? [q.x0, q.x1, q.top ?? 0, q.bug ? 1 : 0, q.bug ?? 0, q.dir ?? 1, q.min ?? 0, q.max ?? 0] : [far, far + 500, 0, 0, 0, 1, 0, 0], 32 + 8 * i);
    if (q?.bug) { S[272 + i] = q.kind ?? 0; S[296 + i] = q.clock ?? 0; }
  }
  for (let j = 0; j < 48; j++) S.set([0, 0, 0], 128 + 3 * j);
  S[2] = drop.x ?? 0; S[3] = drop.y ?? 0; S[4] = 0; S[5] = drop.air ? 0 : 1;
}
const FLAT = [{ x0: -300, x1: 5000 }];
// Press for `hold` steps, follow until landing. Returns the highest point and the number of steps in the air.
function jump(g, hold) {
  const y0 = g.S[3]; let top = y0, n = 0;
  do { g.step(n < hold ? 1 : 0); n++; top = Math.max(top, g.S[3]); } while (!g.S[5] && n < 400);
  return { height: top - y0, steps: n };
}

// ---- the bot: plays with the button only, and may think ahead by copying the state ----
function bot(g, target, onStep) {
  const stack = []; let work = 0, plan = [];
  const threat = S => {
    const P = pillars(S), cur = P.find(p => S[2] + FOOT > p.x0 && S[2] - FOOT < p.x1 && p.top === S[3]);
    if (!cur) return 1e9;
    let d = cur.x1 - S[2];
    if (cur.bug === 1 && cur.kind !== 1 && cur.bugX > S[2] - 10) d = Math.min(d, cur.bugX - S[2] - HALF[cur.kind]);
    return d / S[6];
  };
  while (g.S[7] < target) {
    if (++work > 60000) return `gave up at distance ${g.S[7].toFixed(0)}`;
    if (g.S[1] === 2) {
      const back = stack.pop();
      if (!back) return `no way past distance ${g.S[7].toFixed(0)}`;
      g.S.set(back.S); plan = back.plans.shift();
      if (back.plans.length) stack.push(back);
    } else if (g.S[5] && !plan.length) {
      const t = threat(g.S), full = Array(58).fill(1).concat(0), low = [1, 1, 1, 1, 1, 0], mid = Array(20).fill(1).concat(0), wait = [0, 0, 0, 0, 0];
      if (t > 0.45) plan = wait.slice();
      else {
        const plans = t < 0.18 ? [full, wait, mid, low] : [wait, full, mid, low];
        stack.push({ S: g.S.slice(), plans: plans.slice(1).map(p => p.slice()) });
        if (stack.length > 60) stack.shift();
        plan = plans[0].slice();
      }
    }
    g.step(plan.length ? plan.shift() : 0);
    onStep?.(g.S);
  }
  return null;
}

const T = [];
const test = (name, fn) => T.push({ name, fn });

test('waiting: starts still, on flat ground, with zero score', g => {
  g.init(7, 1); const S = g.S;
  ok(S[1] === 0, `status ${S[1]}`); ok(S[5] === 1, 'not grounded'); near(S[6], 180, 1e-9, 'speed');
  ok(S[2] === 0 && S[3] === 0 && S[4] === 0, 'drop is not at 0,0'); ok(S[0] === 0 && S[7] === 0 && S[8] === 0 && S[9] === 0 && S[10] === 0 && S[11] === 0, 'time, distance, drops, score, events, cause must be 0');
  const P = pillars(S); near(P[0].x1, 700, 1e-6, 'end of first pillar'); ok(P[0].x0 <= -600 && P[0].top === 0, 'first pillar');
});
test('waiting: the ground is endless until the first press', g => {
  g.init(7, 1); const a = pillars(g.S)[1].x0; run(g, 1200); const S = g.S;
  ok(S[1] === 0 && S[5] === 1, `status ${S[1]}, grounded ${S[5]}`); near(S[2], 1800, 1, 'x after 10 s'); ok(S[7] === 0 && S[9] === 0, 'distance and score must stay 0');
  const P = pillars(S); near(P[0].x1 - S[2], 700, 1, 'ground left'); near(P[1].x0 - S[2], a, 1, 'next pillar keeps its distance'); near(S[0], 10, 1e-6, 'time');
});
test('waiting: items and bugs move along with the ground', g => {
  let seed = 0; do g.init(seed++, 1); while (seed < 50 && !(pillars(g.S).some(p => p.bug === 1) && [...Array(48).keys()].some(j => g.S[130 + 3 * j] === 1)));
  const A = g.S.slice(); run(g, 600); const S = g.S, dx = S[2];
  for (let j = 0; j < 48; j++) if (A[130 + 3 * j] === 1) near(S[128 + 3 * j] - dx, A[128 + 3 * j], 0.01, `item ${j}`);
  for (let i = 0; i < 12; i++) if (A[35 + 8 * i] === 1) { near(S[38 + 8 * i] - dx, A[38 + 8 * i], 0.01, 'bugMin'); near(S[39 + 8 * i] - dx, A[39 + 8 * i], 0.01, 'bugMax'); ok(S[36 + 8 * i] >= S[38 + 8 * i] - 0.01 && S[36 + 8 * i] <= S[39 + 8 * i] + 0.01, 'bug left its walk'); }
});
test('the first press starts the run and jumps', g => {
  g.init(7, 1); run(g, 50); g.step(1); ok(g.S[1] === 1, `status ${g.S[1]}`); ok(g.S[10] === EV.jump, `events ${g.S[10]}`); ok(g.S[4] > 500 && g.S[5] === 0, 'is not rising');
  run(g, 119, 0); near(g.S[7], 180, 2, 'distance one second later');
});
test('wait = 0 starts running at once', g => {
  g.init(7, 0); ok(g.S[1] === 1, `status ${g.S[1]}`); near(pillars(g.S)[0].x1, 420, 1e-6, 'end of first pillar'); run(g, 120); near(g.S[7], 180, 2, 'distance after 1 s'); near(g.S[2], g.S[7], 1e-6, 'x');
});
test('long press jumps about 130 high', g => { scene(g, FLAT); near(jump(g, 200).height, 130.7, 3.5, 'height'); });
test('short press jumps about 72 high', g => { scene(g, FLAT); near(jump(g, 6).height, 72, 4, 'height'); });
test('press length in between gives a height in between', g => {
  const hs = [2, 6, 12, 20, 30].map(n => { scene(g, FLAT); return jump(g, n).height; });
  for (let i = 1; i < hs.length; i++) ok(hs[i] > hs[i - 1] + 3, `heights ${hs.map(h => h.toFixed(1))}`);
});
test('a full jump lasts 0.81 s and lands exactly on the ground', g => {
  scene(g, FLAT); const j = jump(g, 200); near(j.steps * DT, 0.811, 0.02, 'air time'); ok(g.S[3] === 0 && g.S[4] === 0, `y ${g.S[3]} vy ${g.S[4]}`); ok(g.S[10] === EV.land, `events ${g.S[10]}`);
  g.step(0); ok(g.S[10] === 0, 'the land event must last one step');
});
test('no second jump in the air', g => {
  scene(g, FLAT); run(g, 10, 1); run(g, 10, 0); const vy = g.S[4]; g.step(1); ok(!(g.S[10] & EV.jump) && g.S[4] < vy, 'jumped in the air');
  scene(g, FLAT); run(g, 2, 1); run(g, 1, 0); ok(!(run(g, 3, 1) & EV.jump), 'a quick second press jumped again right after the first');
});
test('holding the button jumps only once', g => { scene(g, FLAT); let n = 0; for (let i = 0; i < 600; i++) { g.step(1); if (g.S[10] & EV.jump) n++; } ok(n === 1, `${n} jumps`); });
test('a press just before landing still counts', g => {
  scene(g, FLAT); const n = jump(g, 200).steps;
  scene(g, FLAT); for (let i = 0; i < n - 9; i++) g.step(i < 60 ? 1 : 0); const ev = run(g, 2, 1) | run(g, 12, 0); ok(ev & EV.jump, 'did not jump after landing'); ok(ev & EV.land, 'never landed');
});
test('a press long before landing does not count', g => {
  scene(g, FLAT); const n = jump(g, 200).steps;
  scene(g, FLAT); for (let i = 0; i < n - 24; i++) g.step(i < 50 ? 1 : 0); const ev = run(g, 2, 1) | run(g, 40, 0); ok(!(ev & EV.jump), 'jumped although the press was 0.2 s too early');
});
test('a press just after leaving an edge still counts, a late one does not', g => {
  for (const [wait, want] of [[6, true], [20, false]]) {
    scene(g, [{ x0: -300, x1: 100 }]); let n = 0; while (g.S[5] && n++ < 400) g.step(0); ok(n < 400, 'never left the edge'); ok(g.S[2] - FOOT >= 100 - 0.01, `left the edge too early, x ${g.S[2]}`);
    run(g, wait, 0); const ev = run(g, 1, 1); ok(!!(ev & EV.jump) === want, `${wait} steps after the edge: jumped ${!!(ev & EV.jump)}`);
  }
});
test('falling into a gap ends the run', g => {
  scene(g, [{ x0: -300, x1: 100 }]); let dies = 0; for (let i = 0; i < 400; i++) { g.step(0); if (g.S[10] & EV.die) dies++; }
  ok(g.S[1] === 2 && g.S[11] === 1, `status ${g.S[1]}, cause ${g.S[11]}`); ok(dies === 1, `${dies} death events`); near(g.S[3], -124, 5, 'y at the end');
});
test('after the end nothing moves', g => {
  scene(g, [{ x0: -300, x1: 100 }]); run(g, 400); const A = g.S.slice(); run(g, 50, 1); run(g, 50, 0); for (let i = 0; i < 320; i++) if (i !== 10) ok(Object.is(A[i], g.S[i]), `slot ${i} changed`); ok(g.S[10] === 0, 'events must be 0');
});
test('hitting the side of a higher pillar: stops, slides down, ends', g => {
  scene(g, [{ x0: -300, x1: 100 }, { x0: 130, x1: 900, top: 100 }]); run(g, 80); near(g.S[2], 116, 0.01, 'x at the wall'); const d = g.S[7]; run(g, 5); near(g.S[7], d, 1e-6, 'distance must stop at the wall'); run(g, 300); ok(g.S[11] === 1, `cause ${g.S[11]}`);
});
test('a pillar only a little too high is forgiven', g => { // feet 22 below the edge while falling, then 26 (one step falls 0.2 more)
  scene(g, [{ x0: 10, x1: 900, top: 50 }], { x: -5, y: 28, air: true }); ok(run(g, 3) & EV.land, 'did not land'); ok(g.S[3] === 50, `y ${g.S[3]}`);
  scene(g, [{ x0: 10, x1: 900, top: 50 }], { x: -5, y: 24, air: true }); ok(!(run(g, 5) & EV.land), 'landed from 26 below the edge'); near(g.S[2], -4, 0.01, 'x at the wall');
});
test('jumping up to a higher and down to a lower pillar', g => {
  scene(g, [{ x0: -300, x1: 100 }, { x0: 160, x1: 460, top: 50 }, { x0: 540, x1: 1500, top: 5 }]);
  until(g, () => g.S[2] < 85); let y = []; run(g, 60, 1); until(g, () => !g.S[5] && g.S[1] === 1); y.push(g.S[3]); until(g, () => g.S[2] < 445); run(g, 60, 1); until(g, () => !g.S[5] && g.S[1] === 1); y.push(g.S[3]); ok(y[0] === 50 && y[1] === 5, `landed at ${y}`);
});
test('touching a bug from the side ends the run', g => {
  scene(g, [{ x0: -300, x1: 5000, bug: 150, min: 100, max: 200 }]); run(g, 200); ok(g.S[1] === 2 && g.S[11] === 2, `status ${g.S[1]}, cause ${g.S[11]}`); ok(g.S[10] === 0, 'events'); 
});
test('how close a bug can be from the side', g => { scene(g, [{ x0: -300, x1: 5000, bug: 100, min: 99.9, max: 100.1 }]); run(g, 200); near(g.S[2], 75, 1.5, 'x where the run ended'); });
test('what counts as landing on a bug', g => { // [dx, y, wanted]: one step of falling at 400
  for (const [dx, y, want] of [[31, 28, EV.pop], [-28, 28, EV.pop], [38, 28, 0], [10, 17, EV.pop], [10, 11, EV.die], [31, 11, 0]]) {
    scene(g, [{ x0: -300, x1: 5000, bug: 100, min: 99.9, max: 100.1 }], { x: 100 - dx, y, air: true }); g.S[4] = -400; g.step(0); ok((g.S[10] & (EV.pop | EV.die)) === want, `drop ${dx} beside the bug, feet at ${y}: events ${g.S[10]}, expected ${want}`);
  }
});
test('falling speed has a limit', g => { scene(g, [{ x0: -300, x1: 5000, top: -119 }], { y: 1500, air: true }); let lo = 0, n = 0; while (!g.S[5] && n++ < 600) { g.step(0); lo = Math.min(lo, g.S[4]); } near(lo, -900, 0.01, 'fastest fall'); ok(g.S[5] === 1 && g.S[3] === -119, `should have landed at full speed, y ${g.S[3]}`); });
const onBug = g => { scene(g, [{ x0: -300, x1: 5000, bug: 40, min: 39, max: 41 }], { x: 10, y: 60, air: true }); let ev = 0; for (let i = 0; i < 60 && !(ev & EV.pop); i++) { g.step(0); ev |= g.S[10]; } return ev; };
test('landing on a bug pops it and bounces up', g => {
  const ev = onBug(g); ok(ev & EV.pop, 'no pop'); ok(!(ev & EV.die), 'died'); ok(g.S[35] === 2, `bug is ${g.S[35]}`); near(g.S[4], 460, 1, 'vy'); const y0 = g.S[3]; let top = y0; for (let i = 0; i < 90; i++) { g.step(0); top = Math.max(top, g.S[3]); } near(top - y0, 88, 4, 'bounce height without holding');
});
test('a popped bug is harmless and stays still', g => { onBug(g); const x = g.S[36]; g.S[2] = 0; g.S[3] = 0; g.S[4] = 0; g.S[5] = 1; const ev = run(g, 100); ok(g.S[1] === 1 && !(ev & (EV.die | EV.pop)), 'the popped bug still did something'); ok(g.S[36] === x, 'it moved'); });
test('jumping over a bug is safe', g => { scene(g, [{ x0: -300, x1: 5000, bug: 150, min: 149, max: 151 }]); until(g, () => g.S[2] < 75); const ev = run(g, 60, 1) | run(g, 100, 0); ok(g.S[1] === 1 && !(ev & EV.pop), `status ${g.S[1]}, events ${ev}`); });
test('bugs walk 30 units a second and turn round', g => {
  scene(g, [{ x0: -300, x1: 5000 }, { x0: 6000, x1: 7000, bug: 6100, min: 6090, max: 6115 }]); run(g, 30); near(g.S[44], 6107.5, 0.3, 'after 0.25 s'); let lo = 1e9, hi = 0; for (let i = 0; i < 600; i++) { g.step(0); lo = Math.min(lo, g.S[44]); hi = Math.max(hi, g.S[44]); } near(lo, 6090, 0.3, 'left end'); near(hi, 6115, 0.3, 'right end');
});
test('collecting an item: once, +5 score', g => {
  scene(g, FLAT); g.S.set([60, 22, 1], 128 + 3 * 7); g.S.set([60, 130, 1], 128 + 3 * 9); let n = 0; for (let i = 0; i < 100; i++) { g.step(0); if (g.S[10] & EV.collect) n++; }
  ok(n === 1 && g.S[8] === 1, `${n} events, ${g.S[8]} drops`); ok(g.S[130 + 21] === 2, 'item must become 2'); ok(g.S[130 + 27] === 1, 'an item far above was collected'); ok(g.S[9] === Math.floor(g.S[7] / 10) + 5, `score ${g.S[9]}`);
});
test('two items in one step', g => { scene(g, FLAT); g.S.set([60, 22, 1, 60, 30, 1], 128); let evs = []; for (let i = 0; i < 60; i++) { g.step(0); if (g.S[10]) evs.push(g.S[10]); } ok(g.S[8] === 2, `${g.S[8]} drops`); ok(evs.join() === '4', `events ${evs}`); });
test('a press in the very first step counts', g => {
  g.init(3, 1); g.step(1); ok(g.S[1] === 1 && g.S[10] === EV.jump, `waiting: status ${g.S[1]}, events ${g.S[10]}`);
  g.init(3, 0); g.step(1); ok(g.S[10] === EV.jump, `running: events ${g.S[10]}`);
});
test('after a bounce the next short press is a short jump', g => {
  onBug(g); let n = 0; while (!g.S[5] && n++ < 400) g.step(0); ok(g.S[5] === 1, 'never landed'); near(jump(g, 6).height, 72, 4, 'short press after a bounce');
});
test('the coyote time gives one jump, not two', g => {
  scene(g, [{ x0: -300, x1: 100 }]); let n = 0; while (g.S[5] && n++ < 400) g.step(0); run(g, 2, 0); let jumps = 0; for (const h of [1, 0, 0, 1, 1, 0, 0, 0]) { g.step(h); if (g.S[10] & EV.jump) jumps++; } ok(jumps === 1, `${jumps} jumps`);
});
test('coyote time: 8 steps after the edge yes, 14 no', g => {
  for (const [wait, want] of [[8, true], [14, false]]) { scene(g, [{ x0: -300, x1: 100 }]); let n = 0; while (g.S[5] && n++ < 400) g.step(0); run(g, wait, 0); const ev = run(g, 1, 1); ok(!!(ev & EV.jump) === want, `${wait} steps after the edge: jumped ${!!(ev & EV.jump)}`); }
});
test('item reach: 28 sideways, 14 below the feet, 14 above the head', g => {
  scene(g, FLAT); g.S.set([60, 22, 1], 128); let x = null; for (let i = 0; i < 60 && x === null; i++) { g.step(0); if (g.S[10] & EV.collect) x = g.S[2]; } ok(x !== null && Math.abs(x - 32.8) < 1.7, `collected at x ${x}`);
  scene(g, FLAT); g.S.set([60, -12, 1, 60, -16, 1, 60, 57, 1, 60, 59, 1], 128); run(g, 60); const k = [0, 1, 2, 3].map(j => g.S[130 + 3 * j]); ok(k.join() === '2,1,2,1', `item kinds ${k}`);
});
test('old pillars stay until 400 behind', g => {
  scene(g, [{ x0: -300, x1: 100 }, { x0: 2000, x1: 3000 }], { x: 480, y: 0, air: true }); g.step(0); ok(pillars(g.S)[0].x1 === 100, 'replaced too early');
  scene(g, [{ x0: -300, x1: 100 }, { x0: 2000, x1: 3000 }], { x: 505, y: 0, air: true }); g.step(0); ok(pillars(g.S).every(p => p.x1 !== 100), 'not replaced');
});
test('a bug is 26 high for a rising drop', g => {
  for (const [y, dies] of [[24, true], [27.5, false]]) { scene(g, [{ x0: -300, x1: 5000, bug: 100, min: 99.5, max: 100.5 }], { x: 100, y, air: true }); g.S[4] = 60; g.step(0); ok((g.S[1] === 2) === dies, `rising at ${y}: status ${g.S[1]}`); }
});
test('it speeds up steadily, up to a limit', g => {
  for (const [d, v] of [[0, 180], [4500, 230], [21600, 420], [40000, 420]]) { scene(g, FLAT); g.S[7] = d; const x = g.S[2]; g.step(0); near(g.S[6], v, 0.02, `speed at ${d}`); near(g.S[2] - x, v * DT, 0.01, 'movement'); }
});
// ---- the four kinds of bugs ----
// A bug that stands still at x = 100 (min = max), in pillar record 0 of a long flat pillar.
const still = (kind, clock) => [{ x0: -300, x1: 5000, bug: 100, min: 100, max: 100, kind, clock }];
// [kind, bugClock before the next step, bugY after it]: the flea once sitting, once at the top of its hop
const POSES = [[0, 0, 0], [1, Math.PI / 5 - DT, 56], [2, 0.1 - DT, 0], [2, 0.8 - DT, 70], [3, 0, 0]];
const FALL = (400 + 2200 / 120) / 120; // one step of falling at 400 lowers the feet by this
test('every kind: touch box and pop box, just inside and just outside', g => {
  for (const [kind, clock, by] of POSES) {
    const H = HEIGHT[kind], half = HALF[kind], low = by - BODY_H;
    const cases = [ // [x of the drop minus x of the bug, feet after the step, wanted event]
      [half + 7, by + H - 1, EV.pop], [half + 9, by + H - 1, 0], [-(half + 7), by + H - 1, EV.pop], [-(half + 9), by + H - 1, 0], // pop box, sideways
      [0, by + H - 13, EV.pop], [0, by + H - 15, EV.die], // pop box, feet low enough to pop / too low
      [half - 1, by + H - 15, EV.die], [half + 1, by + H - 15, 0], [-(half - 1), by + H - 15, EV.die], [-(half + 1), by + H - 15, 0], // touch box, sideways
      [0, by + H + 1, 0], // above it
      ...(low > 0 ? [[0, low + 1, EV.die], [0, low - 1, 0]] : []), // below it: the head just in / just out (only where the drop can be there)
    ];
    for (const [dx, y, want] of cases) {
      scene(g, still(kind, clock), { x: 100 + dx - 1.5, y: y + FALL, air: true }); g.S[4] = -400; g.step(0);
      ok((g.S[10] & (EV.pop | EV.die)) === want, `kind ${kind} at ${by}: drop ${dx} beside, feet at ${y.toFixed(1)}: events ${g.S[10]}, expected ${want}`);
      ok(g.S[1] === (want === EV.die ? 2 : 1), `kind ${kind}: status ${g.S[1]}`); if (want === EV.die) ok(g.S[11] === 2, `cause ${g.S[11]}`);
    }
  }
});
test('a rising drop is hit by every kind, below the top of the bug', g => {
  for (const [kind, clock, by] of POSES) for (const [dy, dies] of [[-2, true], [2, false]]) {
    scene(g, still(kind, clock), { x: 100 - 1.5, y: by + HEIGHT[kind] + dy - 0.5, air: true }); g.S[4] = 60; g.step(0); ok((g.S[1] === 2) === dies, `kind ${kind}, rising, feet ${dy} from the top: status ${g.S[1]}`);
  }
});
test('popping gives 1, 2, 3, 4 drops (kind + 1), a bounce, and leaves kind, bugY and clock alone', g => {
  for (const [kind, clock, by] of POSES) {
    scene(g, still(kind, clock), { x: 100 - 1.5, y: by + HEIGHT[kind] - 5 + FALL, air: true }); g.S[4] = -400; g.step(0);
    ok(g.S[10] === EV.pop, `kind ${kind}: events ${g.S[10]}`); ok(g.S[8] === kind + 1, `kind ${kind}: ${g.S[8]} drops`); ok(g.S[35] === 2, `bug is ${g.S[35]}`); near(g.S[4], 460, 1e-9, 'bounce speed'); ok(g.S[9] === Math.floor(g.S[7] / 10) + 5 * (kind + 1), `score ${g.S[9]}`);
    const A = [g.S[272], g.S[284], g.S[296], g.S[36]]; ok(A[0] === kind && Math.abs(A[1] - by) < 1e-6, `kind ${A[0]}, bugY ${A[1]}`);
    for (let i = 0; i < 30; i++) { g.step(0); ok(!(g.S[10] & EV.pop), 'popped again'); }
    ok([g.S[272], g.S[284], g.S[296], g.S[36]].join() === A.join(), `a popped bug changed: ${A} to ${[g.S[272], g.S[284], g.S[296], g.S[36]]}`);
  }
});
test('the drops of popped bugs and of items add up in the score', g => {
  scene(g, still(3, 0), { x: 100 - 1.5, y: 38 - 5 + FALL, air: true }); g.S[4] = -400; g.S.set([105, 80, 1], 128); run(g, 20); ok(g.S[8] === 5, `${g.S[8]} drops`); ok(g.S[9] === Math.floor(g.S[7] / 10) + 25, `score ${g.S[9]}`);
});
// Runs the drop along the flat pillar, takes off when it is `before` units from the bug at x = 300 (clock set to `c0` at that moment), jumps `hold` steps. Returns [status, events, drops].
function pass(g, kind, c0, before, hold, dir = 1) {
  scene(g, [{ x0: -300, x1: 5000, bug: 300, min: 299.9, max: 300.1, kind, clock: 0, dir }]);
  until(g, () => g.S[2] < 300 - before); g.S[296] = c0; let ev = 0;
  for (let n = 0; n < 200 && g.S[1] === 1; n++) { g.step(n < hold ? 1 : 0); ev |= g.S[10]; if (n > hold && g.S[5] && g.S[2] > 340) break; }
  return [g.S[1], ev, g.S[8]];
}
test('running under a mosquito is safe at every height of its hover', g => {
  for (let c = 0; c < 1.26; c += 0.1) for (const dir of [-1, 1]) {
    scene(g, [{ x0: -300, x1: 5000, bug: 300, min: 250, max: 350, kind: 1, clock: c, dir }]); let lo = 99, hi = 0;
    for (let i = 0; i < 400; i++) { g.step(0); if (g.S[35] === 1) { lo = Math.min(lo, g.S[284]); hi = Math.max(hi, g.S[284]); } }
    ok(g.S[1] === 1 && g.S[10] === 0 && g.S[35] === 1, `clock ${c.toFixed(1)}: status ${g.S[1]}, events ${g.S[10]}`); ok(lo >= 49 - 1e-6 && hi <= 63 + 1e-6 && hi - lo > 10, `hover ${lo.toFixed(1)} to ${hi.toFixed(1)}`);
  }
});
test('a small jump into a mosquito ends the run, a full jump clears it', g => {
  for (const c0 of [0, 0.3, 0.63, 0.94]) {
    let r = pass(g, 1, c0, 40, 6); ok(r[0] === 2 && g.S[11] === 2, `small jump, clock ${c0}: status ${r[0]}, cause ${g.S[11]}`);
    r = pass(g, 1, c0, 80, 58); ok(r[0] === 1 && !(r[1] & (EV.pop | EV.die)) && r[2] === 0, `full jump, clock ${c0}: status ${r[0]}, events ${r[1]}`);
  }
});
test('a full jump clears a beetle, a tick, a sitting flea and a hopping flea (both ways of walking)', g => {
  for (const [kind, c0, before] of [[0, 0, 60], [3, 0, 80], [2, 0, 40], [2, 0.35, 84]]) for (const dir of [-1, 1]) {
    const r = pass(g, kind, c0, before, 58, dir); ok(r[0] === 1 && !(r[1] & (EV.pop | EV.die)), `kind ${kind}, clock ${c0}, walking ${dir}: status ${r[0]}, cause ${g.S[11]}, events ${r[1]}`); ok(g.S[1] === 1 && g.S[35] === 1, 'the bug must still be alive');
  }
});
test('a short jump into a hopping flea ends the run', g => {
  const r = pass(g, 2, 0.35, 84, 1); ok(r[0] === 2 && g.S[11] === 2, `status ${r[0]}, cause ${g.S[11]}`);
});
test('a mosquito hovers at 56 + 7 sin(5 clock), its clock counts seconds', g => {
  scene(g, [{ x0: -300, x1: 5000, bug: 2000, min: 1000, max: 3000, kind: 1, clock: 0.25 }]);
  for (let n = 1; n <= 300; n++) { g.step(0); near(g.S[296], 0.25 + n * DT, 1e-9, 'clock'); near(g.S[284], 56 + 7 * Math.sin(5 * (0.25 + n * DT)), 1e-9, `bugY at step ${n}`); }
});
test('the flea sits 0.4 s, then hops 0.8 s (70 high), and walks only in the air', g => {
  scene(g, [{ x0: -300, x1: 100000, bug: 5000, min: 4000, max: 90000, kind: 2, clock: 0.05, dir: 1 }]); let x = g.S[36], air = 0, hopped = 0;
  for (let n = 1; n <= 600; n++) {
    g.step(0); const c = (0.05 + n * DT) % 1.2, y = g.S[284], x1 = g.S[36];
    if (Math.abs(c - 0.4) < 1.5 * DT || Math.abs(c - 1.2) < 1.5 * DT || c < 1.5 * DT) { x = x1; continue; } // one step either side of the edges
    if (c < 0.4) { ok(y === 0, `sitting at c=${c.toFixed(3)}: bugY ${y}`); ok(x1 === x, `a sitting flea walked at c=${c.toFixed(3)}`); } else { const w = (c - 0.4) / 0.8; near(y, 280 * w * (1 - w), 1e-6, `bugY at c=${c.toFixed(3)}`); near(x1 - x, 60 * DT, 1e-9, `walk in the air at c=${c.toFixed(3)}`); air++; if (y > 69.9) hopped = 1; }
    x = x1;
  }
  ok(hopped === 1 && air > 150, `hopped ${hopped}, steps in the air ${air}`);
  scene(g, [{ x0: -300, x1: 100000, bug: 5000, min: 4000, max: 90000, kind: 2, clock: 0, dir: -1 }]); const x0 = g.S[36]; run(g, 144); near(x0 - g.S[36], 48, 0.6, 'one hop walks 0.8 s * 60');
});
test('walking speeds: beetle 30, mosquito 45, tick 12, and each turns round', g => {
  for (const [kind, sp] of [[0, 30], [1, 45], [3, 12]]) {
    scene(g, [{ x0: -300, x1: 5000 }, { x0: 6000, x1: 7000, bug: 6100, min: 6090, max: 6115, kind }]); run(g, 30); near(g.S[44], 6100 + sp / 4 > 6115 ? 6115 - (sp / 4 - 15) : 6100 + sp / 4, 0.3, `kind ${kind} after 0.25 s`);
    let lo = 1e9, hi = 0; for (let i = 0; i < 1500; i++) { g.step(0); lo = Math.min(lo, g.S[44]); hi = Math.max(hi, g.S[44]); } near(lo, 6090, 0.5, `kind ${kind} left end`); near(hi, 6115, 0.5, `kind ${kind} right end`);
  }
  scene(g, [{ x0: -300, x1: 5000 }, { x0: 6000, x1: 7000, bug: 6100, min: 6000, max: 6900, kind: 3 }]); run(g, 120); near(g.S[44], 6112, 0.1, 'a tick walks 12 in a second');
  scene(g, [{ x0: -300, x1: 5000 }, { x0: 6000, x1: 7000, bug: 6100, min: 6000, max: 6900, kind: 1 }]); run(g, 120); near(g.S[44], 6145, 0.1, 'a mosquito walks 45 in a second');
});
test('beetle and tick keep bugY 0, a mosquito stays between 49 and 63, a flea between 0 and 70', g => {
  for (const [kind, lo, hi] of [[0, 0, 0], [3, 0, 0], [1, 49, 63], [2, 0, 70]]) {
    scene(g, [{ x0: -300, x1: 100000, bug: 5000, min: 4000, max: 90000, kind, clock: 0.3 }]); let a = 1e9, b = -1e9; for (let i = 0; i < 700; i++) { g.step(0); a = Math.min(a, g.S[284]); b = Math.max(b, g.S[284]); }
    ok(a >= lo - 1e-6 && b <= hi + 1e-6, `kind ${kind}: bugY from ${a} to ${b}`); if (hi > lo) ok(b - a > (hi - lo) * 0.6, `kind ${kind} hardly moves: ${a} to ${b}`);
  }
});
test('kinds join at 1500, 3500 and 6000: the first pillar past each has the new kind, none comes earlier, one new kind per pillar', g => {
  for (let s = 0; s < 300; s++) { // from the start, pillar by pillar
    g.init(s, s % 2); const P = pillars(g.S); let joined = 1;
    for (let i = 1; i < 12; i++) {
      const d = P[i - 1].x1;
      if (joined < 4 && d >= JOIN[joined]) { ok(P[i].bug === 1 && P[i].kind === joined, `seed ${s}: the first pillar past ${JOIN[joined]} (at ${d.toFixed(0)}) has kind ${P[i].bug ? P[i].kind : 'none'}`); joined++; }
      else if (P[i].bug) ok(P[i].kind < joined, `seed ${s}: kind ${P[i].kind} at ${d.toFixed(0)}`);
    }
  }
  for (let s = 0; s < 40; s++) { // far past every distance: the kinds that are missing come one per pillar, in order
    g.init(s, 0); const joined = 1 + JOIN.filter((D, n) => n && D <= pillars(g.S)[10].x1).length; g.S[7] = 45000;
    const kinds = []; for (let n = 0; n < 5; n++) for (const p of hop(g)) kinds.push(p.bug ? p.kind : -1);
    for (let n = 0; n < 4 - joined; n++) ok(kinds[n] === joined + n, `seed ${s}: ${joined} kinds at the start, new pillars ${kinds.slice(0, 6)}`);
  }
});
const wild = i => (Math.imul(i >> 4, 2654435761) >>> 28) > 9 ? 1 : 0;
test('same seed, same presses: exactly the same game', (g, make) => {
  const h = make(); let steps = 0;
  for (const seed of [0, 1, 42, 4294967295]) { g.init(seed, 0); h.S.fill(-1); h.init(seed, 0); for (let i = 0; i < 1500; i++) { g.step(wild(i)); h.step(wild(i)); steps++; } for (let i = 0; i < 320; i++) ok(Object.is(g.S[i], h.S[i]), `seed ${seed} slot ${i}: ${g.S[i]} and ${h.S[i]}`); }
});
test('everything lives in the state: a copied state continues the same', (g, make) => {
  g.init(5, 0); run(g, 100); const A = g.S.slice(); for (let i = 0; i < 300; i++) g.step(wild(i)); const B = g.S.slice(); const h = make(); h.init(99, 1); run(h, 77, 1); h.S.set(A); for (let i = 0; i < 300; i++) h.step(wild(i)); for (let i = 0; i < 320; i++) ok(Object.is(B[i], h.S[i]), `slot ${i} differs`);
});
// moves the drop to the end of the pillar it needs next and kills every bug; returns the pillars that were new after the step, in order
const hop = x => { const S = x.S, B = pillars(S), t = B.find(p => p.x1 > S[2] + 1), old = new Set(B.map(p => p.x0)); S[7] += t.x1 - S[2]; S[2] = t.x1; S[3] = t.top; S[4] = 0; S[5] = 1; S[1] = 1; for (const p of B) if (p.bug === 1) S[35 + 8 * p.i] = 0; x.step(0); return pillars(S).filter(p => !old.has(p.x0)); };
test('a copied state continues the same, also when pillars are replaced and on the first press', (g, make) => {
  g.init(5, 0); run(g, 100); const A = g.S.slice(); const h = make(); h.init(99, 1); run(h, 77, 1); h.S.set(A);
  const same = m => { for (let i = 0; i < 320; i++) ok(Object.is(g.S[i], h.S[i]), `${m}: slot ${i} differs`); };
  g.step(1); h.step(1); same('first step'); for (let n = 0; n < 40; n++) { hop(g); hop(h); } same('after 40 new pillars');
});
test('different seeds give different levels', g => { const seen = new Set(); for (let s = 0; s < 300; s++) { g.init(s, 0); seen.add(pillars(g.S).slice(1, 5).map(p => p.x0.toFixed(3) + p.top.toFixed(3)).join()); } ok(seen.size === 300, `${seen.size} different levels in 300 seeds`); });

// Checks one new pillar b that follows a, both at the moment b was made.
function checkPillar(a, b, d, items, stat) {
  const v = speedAt(d), k = Math.min(1, d / 20000), rise = b.top - a.top, air = airOf(rise), reach = v * air, gap = b.x0 - a.x1, f = gap / reach, w = (b.x1 - b.x0) / v, e = 0.004;
  ok(b.top >= 0 && b.top <= 140 && rise >= -(40 + 50 * k) - e && rise <= 30 + 30 * k + e, `height step ${rise.toFixed(1)} to ${b.top.toFixed(1)}`);
  ok(f >= 0.25 + 0.25 * k - e && f <= 0.38 + 0.37 * k + e, `gap is ${f.toFixed(3)} of the reach at difficulty ${k.toFixed(2)}`);
  ok(w >= 1.3 - 0.4 * k - e && (w <= 2 - 0.6 * k + e || (b.bug && Math.abs(b.x1 - b.x0 - 1.5 * v - 60) < 1)), `width is ${w.toFixed(2)} seconds`);
  if (b.bug) { ok(b.x1 - b.x0 >= 1.5 * v + 59.5, 'pillar too short for a bug'); near(b.min, b.x0 + 0.6 * v, 0.5, 'bugMin'); near(b.max, b.x1 - 0.9 * v, 0.5, 'bugMax'); ok(b.bugX >= b.min - 0.01 && b.bugX <= b.max + 0.01, 'bug outside its walk'); ok(Math.abs(b.dir) === 1, 'bugDir'); }
  // kinds: the first pillar past a kind's distance has it for certain (one new kind per pillar), no kind comes before its distance
  const forced = stat.joined < 4 && d >= JOIN[stat.joined];
  if (forced) { ok(b.bug === 1 && b.kind === stat.joined, `the first pillar past ${JOIN[stat.joined]} (${d.toFixed(0)}) has kind ${b.bug ? b.kind : 'none'}, wanted ${stat.joined}`); stat.joined++; }
  else if (b.bug) ok(b.kind >= 0 && b.kind < stat.joined && Number.isInteger(b.kind), `kind ${b.kind} at distance ${d.toFixed(0)}, only ${stat.joined} joined`);
  if (b.bug) { ok(b.clock >= 0 && b.clock < 1.2, `bugClock ${b.clock}`); stat.cs += b.clock; stat.cn++; near(b.bugY, bugY(b.kind, b.clock), 1e-6, 'bugY at the start'); if (!forced) { (stat.tally[stat.joined] ??= [0, 0, 0, 0])[b.kind]++; } }
  else ok(b.kind === 0 && b.bugY === 0 && b.clock === 0, 'a pillar without a bug has kind, bugY and clock 0');
  stat.n++; stat.f += (f - 0.25 - 0.25 * k) / (0.13 + 0.12 * k); stat.up += rise > 0 ? 1 : 0; stat.bug += b.bug ? 1 : 0; stat.want += forced ? 1 : 0.25 + 0.65 * k;
  const live = items.filter(q => q[2] === 1).length; ok(live === 0 || live === 4, `${live} items over one gap`);
  if (live) { stat.arc++; const sx = a.x1 - (reach - gap) / 2; [0.3, 0.45, 0.6, 0.75].forEach((m, i) => { const t = m * air, up = 560 / 1200, h = t < up ? 560 * t - 600 * t * t : H - 1100 * (t - up) ** 2; near(items[i][0], sx + v * t, 1, `item ${i} x`); near(items[i][1], a.top + h + 22, 1, `item ${i} y`); }); }
}
const newStat = () => ({ n: 0, f: 0, up: 0, bug: 0, want: 0, arc: 0, joined: 1, tally: [], cs: 0, cn: 0 });
// kinds that have joined are equally likely (on the pillars where no kind joined)
const checkShares = (st, need) => { let big = 0; st.tally.forEach((t, j) => { const n = t.reduce((a, b) => a + b, 0); if (n >= 150) { big++; t.forEach((c, kd) => ok(kd < j ? Math.abs(c / n - 1 / j) < 0.1 : c === 0, `with ${j} kinds joined, kind ${kd} is ${(100 * c / n).toFixed(0)}% of ${n} bugs`)); } }); ok(big >= need, `only ${big} stages with enough bugs to count`); };
const itemsOf = (S, i) => [0, 1, 2, 3].map(j => S.slice(128 + 3 * (4 * i + j), 131 + 3 * (4 * i + j)));
test('the first 12 pillars follow the level rules (400 seeds)', g => {
  const st = newStat();
  for (let s = 0; s < 400; s++) { g.init(s, 0); const P = pillars(g.S); ok(!P[1].bug && !P[2].bug, 'bug on one of the first two pillars'); st.joined = 1; for (let i = 1; i < 12; i++) checkPillar(P[i - 1], P[i], P[i - 1].x1, itemsOf(g.S, P[i].i), st); }
  near(st.f / st.n, 0.5, 0.05, 'gaps should be spread evenly, average position'); near(st.arc / st.n, 0.7, 0.05, 'share of gaps with items'); near(st.bug / st.want, 9 / 11, 0.2, 'bugs against expected'); checkShares(st, 2); near(st.cs / st.cn, 0.6, 0.06, 'bugClock should start anywhere in 0..1.2, average');
});
test('new pillars follow the level rules at every difficulty, and there are always 12', g => {
  const st = newStat();
  for (const d0 of [0, 8000, 16000, 24000, 45000]) for (let s = 0; s < 12; s++) {
    g.init(s, 0); g.S[7] = d0; st.joined = 1 + JOIN.filter((D, n) => n && D <= pillars(g.S)[10].x1).length;
    for (let n = 0; n < 60; n++) { // jump the drop from pillar to pillar, no playing
      const S = g.S, B = pillars(S), t = B.find(p => p.x1 > S[2] + 1), before = new Set(B.map(p => p.x0)); const mv = t.x1 - S[2]; S[2] = t.x1; S[7] += mv; S[3] = t.top; S[4] = 0; S[5] = 1; S[1] = 1; for (const p of B) if (p.bug === 1) S[35 + 8 * p.i] = 0;
      g.step(0); const d = g.S[7] - g.S[2], A = pillars(g.S); ok(g.S[1] === 1, 'died while moving along'); ok(A.length === 12 && A.every(p => p.x1 >= g.S[2] - 400 - 3), 'an old pillar was not replaced'); ok(A[11].x1 > g.S[2] + 1500, 'the level runs out'); for (const p of B) if (p.x1 > g.S[2] - 398) ok(A.some(q => q.x0 === p.x0 && q.x1 === p.x1), 'a pillar was replaced too early');
      for (let i = 1; i < 12; i++) if (!before.has(A[i].x0)) checkPillar(A[i - 1], A[i], d + A[i - 1].x1, itemsOf(g.S, A[i].i), st);
    }
  }
  ok(st.n > 2500, `only ${st.n} new pillars`); near(st.f / st.n, 0.5, 0.05, 'gap spread'); near(st.arc / st.n, 0.7, 0.06, 'share of gaps with items'); near(st.bug / st.want, 1, 0.12, 'bugs against expected'); checkShares(st, 1);
});
test('heights vary: up, down, and away from the floor', g => {
  let n = 0, up = 0, down = 0; for (let s = 0; s < 400; s++) { g.init(s, 0); const P = pillars(g.S); for (let i = 1; i < 12; i++) { n++; if (P[i].top > P[i - 1].top + 0.5) up++; if (P[i].top < P[i - 1].top - 0.5) down++; } }
  ok(up / n > 0.25 && up / n < 0.7 && down / n > 0.15 && down / n < 0.45, `up ${(up / n).toFixed(2)}, down ${(down / n).toFixed(2)}`);
});
test('the level made for wait = 1 follows the same rules (and the first pillar ends at 700)', g => {
  const st = newStat();
  for (let s = 0; s < 100; s++) { g.init(s, 1); const P = pillars(g.S); ok(P[1].x0 > P[0].x1 && !P[1].bug && !P[2].bug, 'bad start'); st.joined = 1; for (let i = 1; i < 12; i++) checkPillar(P[i - 1], P[i], P[i - 1].x1, itemsOf(g.S, P[i].i), st); }
});
test('the good jump collects all 4 items', g => {
  let tried = 0; for (let s = 0; s < 200 && tried < 40; s++) { g.init(s, 0); const [A, B] = pillars(g.S); if (itemsOf(g.S, B.i)[0][2] !== 1) continue; tried++;
    const v = speedAt(A.x1), reach = v * airOf(B.top - A.top), sx = A.x1 - (reach - (B.x0 - A.x1)) / 2; until(g, () => g.S[2] < sx - 1); run(g, 70, 1); until(g, () => !g.S[5] && g.S[1] === 1); ok(g.S[8] === 4 && g.S[3] === B.top, `seed ${s}: ${g.S[8]} items, y ${g.S[3]}`); }
  ok(tried >= 20, `only ${tried} levels had items over the first gap`);
});
test('1,000 seeds: a bot that may take moves back always finds a way, up to full speed', g => { for (let s = 0; s < 1000; s++) { g.init(s, 0); const why = bot(g, 40000); ok(!why, `seed ${s}: ${why}`); } });
test('running on without a jump never crosses a gap to a pillar of the same height or higher', g => {
  for (const top of [0, 10, 20]) for (let gap = 30; gap <= 140; gap += 10) { scene(g, [{ x0: -300, x1: 100 }, { x0: 100 + gap, x1: 900, top }]); run(g, 400); ok(g.S[1] === 2 && g.S[11] === 1, `crossed ${gap} wide, ${top} up`); }
});
test('running off an edge onto a lower pillar lands on it', g => {
  for (const drop of [30, 60, 90]) for (let s = 0; s < 8; s++) { scene(g, [{ x0: -300, x1: 100 + s / 3 }, { x0: 131 + s / 3, x1: 900, top: -drop }]); let n = 0; do g.step(0); while (g.S[1] === 1 && !(g.S[10] & EV.land) && n++ < 300); ok(g.S[5] === 1 && g.S[3] === -drop, `${drop} lower: y ${g.S[3]}`); }
});
test('distance and score never go down (300 seeds, random presses)', g => {
  let r = 9; for (let s = 0; s < 300; s++) { g.init(s, 0); let d = 0, sc = 0, h = 0; for (let i = 0; i < 4000 && g.S[1] === 1; i++) { if (i % 9 === 0) { r = (r * 48271) % 2147483647; h = r % 3 ? 0 : 1; } g.step(h); ok(g.S[7] >= d && g.S[9] >= sc, `seed ${s}, step ${i}`); d = g.S[7]; sc = g.S[9]; } }
});
test('a bot survives 2 minutes at rising speed (12 seeds)', g => { for (let s = 0; s < 12; s++) { g.init(s * 77 + 5, 0); const why = bot(g, 40000); ok(!why, `seed ${s * 77 + 5}: ${why}`); } });

export { bot, pillars, T };
export function runAll(make, log = console.log) {
  let pass = 0, ran = 0; const only = process.argv.slice(3).join(' ');
  for (const { name, fn } of T) {
    if (only && !name.includes(only)) continue; ran++;
    try { fn(make(), make); pass++; log(`ok    ${name}`); } catch (e) { log(`FAIL  ${name}\n        ${String(e.message).slice(0, 300)}`); }
  }
  log(`\n${pass} of ${ran} checks passed${only ? ` (chosen from ${T.length})` : ''}`); return pass === ran;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(runAll(makeWasm(process.argv[2] ?? 'drip.wasm')) ? 0 : 1);
