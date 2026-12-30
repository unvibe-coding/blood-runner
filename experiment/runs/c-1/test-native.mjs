// Runs the same test.mjs against a native program.   node test-native.mjs [only checks whose name contains this]
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
process.argv.splice(2, 0, 'native');
const { runAll } = await import('./test.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drip-')), a = dir + '/a', b = dir + '/b';
execFileSync('mkfifo', [a, b]);
const kid = spawn(new URL('./drip-native', import.meta.url).pathname, [a, b], { stdio: ['ignore', 'inherit', 'inherit'] });
const w = fs.openSync(a, 'w'), r = fs.openSync(b, 'r');
const buf = Buffer.alloc(12 + 2560), back = Buffer.alloc(2560);
function call(S, cmd, x, y) {
  buf.writeUInt32LE(cmd, 0); buf.writeUInt32LE(x >>> 0, 4); buf.writeUInt32LE(y >>> 0, 8);
  buf.set(new Uint8Array(S.buffer), 12); for (let n = 0; n < buf.length;) n += fs.writeSync(w, buf, n);
  for (let n = 0; n < 2560;) { const k = fs.readSync(r, back, n, 2560 - n); if (!k) { console.error('the program stopped with an error, see above'); process.exit(1); } n += k; }
  new Uint8Array(S.buffer).set(back);
}
const make = () => { const S = new Float64Array(320).fill(12345.678); return { S, init: (seed, wait) => call(S, 0, seed, wait), step: held => call(S, 1, held, 0) }; };
const good = runAll(make); kid.kill(); fs.rmSync(dir, { recursive: true }); process.exit(good ? 0 : 1);
