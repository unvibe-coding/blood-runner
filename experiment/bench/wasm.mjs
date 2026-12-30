// The same measurement through WebAssembly, called from Node (V8, the engine in Chrome).   node wasm.mjs FILE.wasm [c]
import fs from 'node:fs';
const e = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(process.argv[2])), {}).exports; e.__wasm_call_ctors?.(); e._initialize?.();
const slice = process.argv[3] !== 'c', p = slice ? e.blood_alloc(2560, 16) >>> 0 : e.state_ptr() >>> 0, s = new Float64Array(e.memory.buffer, p, 320);
const init = slice ? x => e.drip_init(p, 320, x, 0) : x => e.drip_init(p, x, 0), step = slice ? h => e.drip_step(p, 320, h) : h => e.drip_step(p, h);
let hold = 0;
function player() {
  if (hold > 0) { hold--; return 1; } if (s[5] !== 1) return 0; let A = -1, B = -1;
  for (let p = 32; p < 128; p += 8) if (s[2] + 14 > s[p] && s[2] - 14 < s[p + 1] && s[p + 2] === s[3]) A = p; if (A < 0) return 0;
  for (let p = 32; p < 128; p += 8) if (s[p] >= s[A + 1] && (B < 0 || s[p] < s[B])) B = p; if (B < 0) return 0;
  if (s[A + 3] === 1 && s[A + 4] > s[2] && s[A + 4] - s[2] < 0.3 * s[6]) { hold = 20; return 1; }
  const reach = s[6] * (560 / 1200 + Math.sqrt(2 * (560 * 560 / 2400 - (s[B + 2] - s[A + 2])) / 2200)); if (s[2] >= s[A + 1] - (reach - (s[B] - s[A + 1])) / 2) { hold = 50; return 1; } return 0;
}
const N = 2000000, held = new Uint8Array(N), r = []; let want = 0, games = 0, seed = 1; init(seed);
for (let i = 0; i < N; i++) { held[i] = player(); step(held[i]); if (s[1] === 2 || s[0] > 200) { want += s[9]; games++; hold = 0; init(++seed); } }
for (let k = 0; k < 15; k++) { let sum = 0; seed = 1; init(seed); const t = performance.now(); for (let i = 0; i < N; i++) { step(held[i]); if (s[1] === 2 || s[0] > 200) { sum += s[9]; init(++seed); } } r.push((performance.now() - t) * 1e6 / N); if (sum !== want) throw new Error('replay differs'); }
r.sort((a, b) => a - b); console.log(`${r[0].toFixed(1)} ${r[7].toFixed(1)} ns per step  (${games} games, ${N / games | 0} steps each, mean score ${(want / games).toFixed(0)})`);
