// Shared helpers for playing the real page in a real browser engine. Uses the Playwright copy already on this Mac.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
// Path of an installed playwright-core: from the environment, or from the one-line file .playwright-path (not in git)
export const pw = (await import(process.env.PLAYWRIGHT_CORE || (await import('node:fs')).readFileSync(new URL('../.playwright-path', import.meta.url), 'utf8').trim())).default;
export const root = path.resolve(import.meta.dirname, '..');
const types = { html: 'text/html', js: 'text/javascript', wasm: 'application/wasm', woff2: 'font/woff2' };
export function serve(dir = process.env.GAME || root + '/game') { // GAME=folder: try another copy of the page (say with a wasm that is not final yet)
  return new Promise(res => { const s = http.createServer((q, r) => {
    const f = path.join(dir, path.normalize(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
    if (!f.startsWith(dir) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': types[f.split('.').pop()] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  }).listen(0, '127.0.0.1', () => res({ url: `http://127.0.0.1:${s.address().port}/`, close: () => s.close() })); });
}
// The page's sound goes to an offline audio context that nobody listens to, so no test can ever be heard (it only counts the sounds in window.__sounds)
const quiet = () => {
  const t0 = performance.now(), n = window.__sounds = { tones: 0, noises: 0 };
  window.AudioContext = window.webkitAudioContext = function () {
    const c = new OfflineAudioContext(1, 22050 * 90, 22050); Object.defineProperty(c, 'currentTime', { get: () => (performance.now() - t0) / 1000 }); Object.defineProperty(c, 'state', { get: () => 'running' }); c.resume = c.suspend = c.close = async () => {};
    for (const [f, k] of [['createOscillator', 'tones'], ['createBufferSource', 'noises']]) { const o = c[f].bind(c); c[f] = () => (n[k]++, o()); } // (one noise source is the iOS unlock)
    return (window.__ac = c);
  };
};
export async function open(engine, url, opt = {}) {
  const b = await pw[engine].launch(opt.launch); const errors = [], requests = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, ...opt.context });
  const page = await ctx.newPage();
  await page.addInitScript(quiet); page.on('pageerror', e => errors.push(String(e))); page.on('console', m => m.type() === 'error' && errors.push(m.text())); page.on('request', q => requests.push(q.url()));
  await page.goto(url); await page.waitForFunction(() => window.drip?.S?.());
  return { b, ctx, page, errors, requests };
}
// A player inside the page: looks at the state once per frame and presses the screen. miss = chance to be late (0..1).
export const player = ({ miss = 0, start = true } = {}) => {
  const S = () => window.drip.S(), H = 560 * 560 / 2400; let down = false, until = 0, late = 0, lastEdge = null; const log = window.__log = { jumps: 0, pops: 0, deaths: [] };
  const fire = t => document.elementFromPoint(innerWidth / 2, innerHeight / 2).dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: innerWidth / 2, clientY: innerHeight / 2 }));
  const press = ms => { if (down) return; down = true; until = performance.now() + ms; log.jumps++; fire('pointerdown'); };
  const tick = () => {
    if (window.__stop) return; requestAnimationFrame(tick); const s = S(), now = performance.now();
    if (down) { if (now >= until) { down = false; fire('pointerup'); } return; }
    if (s[1] === 0) { if (start && s[0] > 1) press(60); return; }
    if (s[1] !== 1 || !s[5]) return;
    const P = Array.from({ length: 12 }, (_, i) => [...s.slice(32 + 8 * i, 40 + 8 * i), s[272 + i]]).sort((a, b) => a[0] - b[0]); // + the bug's kind
    const i = P.findIndex(p => s[2] + 14 > p[0] && s[2] - 14 < p[1] && p[2] === s[3]); if (i < 0) return;
    const A = P[i], B = P[i + 1], v = s[6];
    if (A[3] === 1 && A[8] !== 1) { // a mosquito flies above his head: no jump. A flea needs a full jump, a tick a hop that comes down on it, a beetle a quick hop
      const d = A[4] - s[2], k = A[8]; if (d > 0 && d < [0.33, 0, 0.35, 0.36][k] * v + 18) return k === 2 ? press(500) : k === 3 ? press(250) : press(d > 0.2 * v ? 90 : 160);
    }
    if (!B) return; const gap = B[0] - A[1], reach = v * (560 / 1200 + Math.sqrt(2 * (H - (B[2] - A[2])) / 2200));
    if (lastEdge !== A[1]) { lastEdge = A[1]; late = Math.random() < miss ? (reach - gap) * 0.9 : 0; }
    if (s[2] >= A[1] - (reach - gap) / 2 + late) press(500);
  };
  requestAnimationFrame(tick);
};
