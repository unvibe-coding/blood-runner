// Films a planned run on the real page: node tools/record.mjs OUT.mp4 [seed]        1080x1920, 60 frames a second, with the game's own sound
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync, spawn } from 'node:child_process';
import { serve, pw } from './browser.mjs'; import { best } from './plan.mjs';
const PARTS = Math.max(4, os.availableParallelism() - 3), FRAME = 16, AFTER = 2.2; // the page's clock moves 16 ms per picture
async function part(k, dir, job) {
  const srv = await serve(), b = await pw.webkit.launch(), p = await (await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true })).newPage();
  await p.clock.install({ time: 1e12 });
  await p.addInitScript(({ presses, seconds, best }) => {
    let r = 12345; Math.random = () => (r = (r * 48271) % 2147483647) / 2147483647; // the same splashes in every part
    const t0 = performance.now(); window.AudioContext = window.webkitAudioContext = function () { const c = new OfflineAudioContext(2, Math.ceil(48000 * (seconds + 2)), 48000); Object.defineProperty(c, 'currentTime', { get: () => (performance.now() - t0) / 1000 }); Object.defineProperty(c, 'state', { get: () => 'running' }); c.resume = c.suspend = c.close = async () => {}; window.__audio = c; return c; };
    let down = false; const fire = t => document.elementFromPoint(180, 320).dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 5, pointerType: 'touch', isPrimary: true, clientX: 180, clientY: 320 }));
    const tick = () => { requestAnimationFrame(tick); const S = window.drip?.S?.(); if (!S) return; const want = S[1] !== 2 && presses.some(([a, b]) => S[0] >= a - 0.004 && S[0] < b - 0.004); if (want !== down) { down = want; fire(want ? 'pointerdown' : 'pointerup'); } }; requestAnimationFrame(tick);
  }, job);
  await p.goto(srv.url + '?seed=' + job.seed); for (let i = 0; i < 100 && !(await p.evaluate(() => !!window.drip?.S?.())); i++) await new Promise(r => setTimeout(r, 50));
  await p.evaluate(() => document.fonts.ready); await p.clock.pauseAt(1e12 + 5000); const n = Math.ceil(job.seconds * 1000 / FRAME), s0 = await p.evaluate(() => window.drip.S()[0]);
  await p.evaluate(s => { window.drip.restart(s, 1); }, job.seed);
  const a = Math.floor(n * k / PARTS), z = Math.floor(n * (k + 1) / PARTS); let deadAt = null;
  for (let i = 0; i < z; i++) { await p.clock.runFor(FRAME); if (i >= a) await p.screenshot({ path: `${dir}/f${String(i).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 95, animations: 'allow' }); }
  const S = await p.evaluate(() => Array.from(window.drip.S().slice(0, 12))); console.log(`part ${k + 1}: time ${S[0].toFixed(2)}, status ${S[1]}, score ${S[9]}`);
  if (k === PARTS - 1) {
    const wav = await p.evaluate(async () => { const c = window.__audio; if (!c) return null; const u = await c.startRendering(), n = u.length, o = new Int16Array(n * 2); let peak = 0; for (let ch = 0; ch < 2; ch++) { const d = u.getChannelData(ch); for (let i = 0; i < n; i++) { peak = Math.max(peak, Math.abs(d[i])); o[2 * i + ch] = Math.max(-1, Math.min(1, d[i])) * 32767; } } let s = ''; const by = new Uint8Array(o.buffer); for (let i = 0; i < by.length; i += 32768) s += String.fromCharCode(...by.subarray(i, i + 32768)); return { pcm: btoa(s), peak }; });
    if (wav) { fs.writeFileSync(dir + '/sound.pcm', Buffer.from(wav.pcm, 'base64')); console.log('sound peak', wav.peak.toFixed(2)); }
  }
  await b.close(); srv.close();
}
if (process.argv[2] === 'part') await part(+process.argv[3], process.argv[4], JSON.parse(fs.readFileSync(process.argv[4] + '/job.json')));
else {
  const out = path.resolve(process.argv[2]), want = +process.argv[3] || 0, r = want ? best(want, want + 1)[0] : best()[0]; if (!r) throw new Error('no such run');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drip-film-')); fs.writeFileSync(dir + '/job.json', JSON.stringify({ seed: r.seed, presses: r.presses, seconds: r.dead + AFTER }));
  console.log(`seed ${r.seed}: ${r.pops} bugs popped (first at ${r.popAt.toFixed(1)} s), near miss at ${r.near.toFixed(1)} s, end at ${r.dead.toFixed(1)} s, score ${r.score}`);
  await Promise.all([...Array(PARTS).keys()].map(k => new Promise((ok, no) => spawn(process.execPath, [import.meta.filename, 'part', k, dir], { stdio: 'inherit' }).on('exit', c => c ? no(new Error('part ' + k)) : ok()))));
  const sound = fs.existsSync(dir + '/sound.pcm') ? ['-f', 's16le', '-ar', '48000', '-ac', '2', '-i', dir + '/sound.pcm', '-af', 'atempo=0.96'] : [];
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '60', '-i', dir + '/f%05d.jpg', ...sound, '-c:v', 'libx264', '-crf', '16', '-preset', 'fast', '-pix_fmt', 'yuv420p', ...(sound.length ? ['-c:a', 'aac', '-b:a', '192k', '-shortest'] : []), '-movflags', '+faststart', out]);
  fs.rmSync(dir, { recursive: true }); console.log('wrote', out);
}
