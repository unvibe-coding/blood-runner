// The same work through WebAssembly, called from Node (V8, the engine in Chrome).   node wasm.mjs FILE.wasm
import fs from 'node:fs';
const e = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(process.argv[2])), {}).exports; e.__wasm_call_ctors?.();
const slice = process.argv[3] !== 'c', p = slice ? e.blood_alloc(2560, 16) >>> 0 : e.state_ptr() >>> 0, s = new Float64Array(e.memory.buffer, p, 320);
const init = slice ? x => e.drip_init(p, 320, x, 0) : x => e.drip_init(p, x, 0), step = slice ? h => e.drip_step(p, 320, h) : h => e.drip_step(p, h);
const N = 2000000, r = []; let sum = 0, games = 0;
for (let k = 0; k < 15; k++) { let seed = 1; init(seed); const t = performance.now(); for (let i = 0; i < N; i++) { step(i % 97 < 45 ? 1 : 0); if (s[1] === 2) { sum += s[9]; games++; init(++seed); } } r.push((performance.now() - t) * 1e6 / N); }
r.sort((a, b) => a - b); console.log(`${r[0].toFixed(1)} ${r[7].toFixed(1)}  (checksum ${sum}, ${games / 15 | 0} games)`);
