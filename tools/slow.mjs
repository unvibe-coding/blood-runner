// Lets someone play move by move: the game's clock only runs while a command runs.
// node tools/slow.mjs GAME_FOLDER PORT SHOT_FOLDER [WIDTHxHEIGHT]      then for example:
//   curl 'localhost:PORT/do?wait=300'            let 300 ms pass
//   curl 'localhost:PORT/do?press=200&wait=400'  press for 200 ms, then let 400 ms pass
// Every answer names a new screenshot. /do?film=5&wait=500 also takes 5 pictures spread over the time.
import http from 'node:http'; import { serve } from './browser.mjs'; import pw from '/path/to/node_modules/playwright-core/index.js';
const [dir, port, shots, size = '390x844'] = process.argv.slice(2), [width, height] = size.split('x').map(Number), srv = await serve(dir);
const b = await pw.webkit.launch(), p = await (await b.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true })).newPage(); let n = 0, clock = 0;
await p.clock.install(); await p.goto(srv.url); await p.waitForFunction(() => window.drip?.S?.()); await p.clock.pauseAt(Date.now() + 1000);
const fire = t => p.evaluate(([t, x, y]) => document.elementFromPoint(x, y).dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 5, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y })), [t, width / 2, height / 2]);
const shot = async () => { const f = `${shots}/play-${String(++n).padStart(3, '0')}.png`; await p.screenshot({ path: f, animations: 'allow' }); return f; };
const pass = async (ms, film) => { const k = Math.max(1, film), files = []; for (let i = 0; i < k; i++) { for (let left = ms / k; left > 0; left -= 16) await p.clock.runFor(Math.min(16, left)); if (film && i < k - 1) files.push(await shot()); } clock += ms; return files; };
http.createServer(async (q, r) => { try { const u = new URL(q.url, 'http://x').searchParams, press = Math.min(3000, +u.get('press') || 0), wait = Math.min(5000, +u.get('wait') || 0), film = Math.min(12, +u.get('film') || 0), files = [];
  if (u.get('tap')) { await p.touchscreen.tap(...u.get('tap').split(',').map(Number)); }
  if (press) { await fire('pointerdown'); files.push(...await pass(press, film && !wait ? film : 0)); await fire('pointerup'); }
  if (wait) files.push(...await pass(wait, film)); files.push(await shot()); r.end(JSON.stringify({ clock_ms: clock, pictures: files }) + '\n'); } catch (e) { r.end('error ' + e + '\n'); } }).listen(+port, '127.0.0.1', () => console.log('ready', process.pid));
