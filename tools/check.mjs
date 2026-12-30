// Plays the real page and checks how it behaves.   node tools/check.mjs ENGINE [scenario]     (ENGINE: webkit or chromium)
// Without a scenario all of them run, four at a time (JOBS=2 for fewer), each in its own process.
import { execFile } from 'node:child_process'; import { open, serve, player, root } from './browser.mjs';
const [engine = 'webkit', only] = process.argv.slice(2); const out = process.env.SHOTS; const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (c, m) => { if (!c) throw new Error(m); };
const st = p => p.evaluate(() => { const s = window.drip.S(); return { time: s[0], status: s[1], x: s[2], y: s[3], dist: s[7], drops: s[8], score: s[9], cause: s[11] }; });
const fire = (p, t, x = 195, y = 400) => p.evaluate(([t, x, y]) => document.elementFromPoint(x, y).dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 5, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y })), [t, x, y]);
const tap = async (p, ms = 40) => { await fire(p, 'pointerdown'); await sleep(ms); await fire(p, 'pointerup'); };
const until = async (p, f, ms, what) => { const t = Date.now(); while (Date.now() - t < ms) { const s = await st(p); if (f(s)) return s; await sleep(15); } throw new Error(`waited ${ms} ms for: ${what}`); };
const dead = (p, ms = 30000) => until(p, s => s.status === 2, ms, 'the end of the run');
// bugs by hand: put a bug of kind k (with clock c) dx ahead of him on the pillar he runs on; remove it; look for it on the screen; drop him on its head
const bug = (p, k, dx, c = 0.1) => p.evaluate(async ([k, dx, c]) => {
  const S = window.drip.S(); for (let n = 0; n < 150; n++, await new Promise(r => setTimeout(r, 30))) { // (waits until the pillar has room: a bug must not appear on top of him)
    let i = 0; while (i < 11 && !(S[2] > S[32 + 8 * i] && S[2] < S[33 + 8 * i])) i++; const q = 32 + 8 * i; if (S[q + 1] - 60 - S[2] < dx) continue;
    const bx = S[2] + dx, w = (c - 0.4) / 0.8, y = k === 1 ? 56 : k === 2 && w > 0 ? 280 * w * (1 - w) : 0;
    S[q + 3] = 1; S[q + 4] = bx; S[q + 5] = -1; S[q + 6] = bx - 30; S[q + 7] = bx + 30; S[272 + i] = k; S[284 + i] = y; S[296 + i] = c; return i;
  }
  throw new Error('no room for a bug');
}, [k, dx, c]);
const unbug = (p, i) => p.evaluate(i => { window.drip.S()[35 + 8 * i] = 0; }, i);
const dark = (p, i) => p.evaluate(async i => { // dark pixels (the bug's body) inside its touch box, as drawn on the canvas
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const S = window.drip.S(), V = window.drip.view(), k = S[272 + i], h = [26, 20, 22, 38][k], hw = [26, 26, 22, 34][k], d = V.scale * V.dpr, q = 32 + 8 * i;
  const x = (V.px + (S[q + 4] - S[2]) * V.scale) * V.dpr, y = (V.baseY + V.camY * V.scale - (S[q + 2] + S[284 + i] + h / 2) * V.scale) * V.dpr;
  const a = document.getElementById('c').getContext('2d').getImageData(Math.max(0, x - hw * d), Math.max(0, y - h / 2 * d), 2 * hw * d, h * d).data; let n = 0;
  for (let j = 0; j < a.length; j += 4) if (a[j] < 40 && a[j + 1] < 14 && a[j + 2] < 26) n++; return n;
}, i);
const noHold = async p => { await p.evaluate(() => localStorage.setItem('drip.best', '999')); await p.reload(); await p.waitForFunction(() => window.drip?.S?.()); await p.evaluate(() => window.drip.restart(11, 0)); }; // a best score of 999: no "hold to jump higher" in the way
const hint = p => p.evaluate(() => (document.getElementById('hint').classList.contains('off') ? '' : document.getElementById('hintText').textContent));
const gone = async (p, ms, what) => { const t = Date.now(); while (await hint(p)) { ok(Date.now() - t < ms, what); await sleep(30); } return Date.now() - t; };
const sounds = p => p.evaluate(() => [window.__sounds.tones, window.__sounds.noises]);
// what the page hands to the share sheet: a file is described (type, name, size, pixels), not kept. mode: files (a picture can be shared), text (it cannot), none (no canShare at all), abort (the player closes the sheet), fail (a picture cannot be shared after all)
const shareStub = (p, mode) => p.evaluate(mode => {
  const got = window.__shared = [], rec = async d => { const f = d.files?.[0], i = f && await createImageBitmap(f); got.push({ text: d.text, url: d.url, files: d.files?.length ?? 0, type: f?.type, name: f?.name, bytes: f?.size, w: i?.width, h: i?.height, magic: f ? new Uint8Array(await f.slice(0, 3).arrayBuffer()).join() : '' }); if (mode === 'abort') throw new DOMException('closed', 'AbortError'); if (mode === 'fail' && f) throw new Error('no pictures here'); };
  Object.defineProperty(navigator, 'share', { value: rec, configurable: true }); Object.defineProperty(navigator, 'canShare', { value: mode === 'none' ? undefined : mode === 'text' ? () => false : d => !!d?.files?.length, configurable: true });
}, mode);
const shared = p => p.evaluate(() => window.__shared), ADDR = 'https://play.brixus365.com/blood-runner', says = n => `I ran ${n.toLocaleString('en-US')} in Blood Runner. Can you beat it?`;
const tapShare = async (p, mode) => { const t = Date.now(); for (;;) { await p.locator('#share').tap(); await sleep(300); const g = await shared(p); if (g.some(e => e.files)) return g; ok(Date.now() - t < 9000, `no picture to share after 9 s (${mode})`); await sleep(500); } }; // the picture is made about a second after the end screen: tap until it is there
const dieWith = async (p, dist) => { await p.evaluate(d => { const S = window.drip.S(); S[7] = d; S[3] = -300; }, dist); return Math.floor((await dead(p, 3000)).score); }; // a run that ends now with about this score
const SC = {
  async 'doing nothing'(p) { await sleep(12000); const s = await st(p); ok(s.status === 0 && s.score === 0, `status ${s.status}`); ok(s.x > 1800 && s.time > 10, `only reached x ${s.x.toFixed(0)} in ${s.time.toFixed(1)} s`); },
  async 'first tap starts and jumps'(p) { await sleep(800); await fire(p, 'pointerdown'); await until(p, s => s.status === 1 && s.y > 20, 400, 'a jump'); await fire(p, 'pointerup'); },
  async 'a very quick tap still jumps'(p) { await sleep(500); await p.evaluate(() => { const e = document.elementFromPoint(195, 400), o = { bubbles: true, cancelable: true, pointerId: 5, pointerType: 'touch', isPrimary: true, clientX: 195, clientY: 400 }; e.dispatchEvent(new PointerEvent('pointerdown', o)); e.dispatchEvent(new PointerEvent('pointerup', o)); }); await until(p, s => s.status === 1 && s.y > 10, 400, 'a jump from a tap inside one frame'); },
  async 'tapping wildly'(p) { for (let i = 0; i < 160; i++) { await tap(p, 15 + (i * 37) % 60); await sleep(10 + (i * 53) % 70); } const s = await st(p); ok(Number.isFinite(s.x), 'broken state'); },
  async 'holding all the time'(p) { await sleep(300); await fire(p, 'pointerdown'); const s = await dead(p); ok(s.cause === 1 || s.cause === 2, 'no cause'); await sleep(1500); ok((await st(p)).status === 2, 'restarted by itself while holding'); await fire(p, 'pointerup'); },
  async 'the end, and back in play within half a second'(p) { await tap(p); await dead(p); const t = Date.now(); let tries = 0; while ((await st(p)).status === 2 && Date.now() - t < 3000) { await tap(p, 20); tries++; await sleep(20); } const ms = Date.now() - t, s = await st(p); ok(s.status === 1, 'did not restart'); ok(ms < 620, `took ${ms} ms`); ok(ms > 250, `restarted after only ${ms} ms, too easy by accident`); await sleep(120); ok((await st(p)).y === 0, 'the restart tap also jumped'); },
  async 'five times in a row'(p) { await tap(p); for (let i = 0; i < 5; i++) { await dead(p); await sleep(450); await tap(p, 30); await until(p, s => s.status === 1, 500, `restart ${i + 1}`); } },
  async 'leaving the tab and coming back'(p) { await tap(p); await sleep(500); const hide = v => p.evaluate(v => { Object.defineProperty(document, 'hidden', { value: v, configurable: true }); Object.defineProperty(document, 'visibilityState', { value: v ? 'hidden' : 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, v);
    await hide(true); await sleep(100); const a = await st(p); await sleep(3000); await hide(false); await sleep(600); const b = await st(p); ok(b.time - a.time < 0.05, `the game ran on for ${(b.time - a.time).toFixed(2)} s`); ok(b.status === 1, 'run ended while away'); await tap(p, 30); await sleep(250); const c = await st(p); ok(c.time > b.time + 0.1, 'did not go on after a tap'); },
  async 'turning the phone in the middle of a run'(p) { await p.evaluate(player, { miss: 0 }); await sleep(2500); const a = await st(p); await p.setViewportSize({ width: 844, height: 390 }); await sleep(1200); const b = await st(p); ok(b.status === 1 && b.dist > a.dist, 'the run did not continue'); const c = await p.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return [r.width, r.height, innerWidth, innerHeight, document.documentElement.scrollWidth, document.documentElement.scrollHeight]; }); ok(Math.abs(c[0] - c[2]) < 2 && Math.abs(c[1] - c[3]) < 2, `canvas ${c}`); ok(c[4] <= c[2] && c[5] <= c[3], `page can scroll ${c}`); await p.setViewportSize({ width: 390, height: 844 }); await sleep(600); ok((await st(p)).dist > b.dist, 'stopped after turning back'); },
  async 'keyboard: space and arrow up'(p) { await sleep(300); await p.keyboard.down('Space'); await until(p, s => s.status === 1 && s.y > 60, 700, 'a high jump with space'); await p.keyboard.up('Space'); await until(p, s => s.y === 0 || s.status === 2, 1500, 'landing'); await p.keyboard.down('ArrowUp'); await until(p, s => s.y > 20, 500, 'a jump with arrow up'); await p.keyboard.up('ArrowUp'); },
  async 'mute and share do not touch the game'(p, x) { await tap(p); await dead(p); await sleep(700); const bs = p.locator('button:visible'); ok(await bs.count() >= 2, `${await bs.count()} buttons on the end screen`); for (let i = 0; i < await bs.count(); i++) { const b = bs.nth(i), r = await b.boundingBox(); ok(r.width >= 43.5 && r.height >= 43.5, `button ${i} is only ${r.width}x${r.height}`); ok(await b.evaluate(e => !!(e.getAttribute('aria-label') || e.textContent.trim())), `button ${i} has no label`); await b.tap(); await sleep(400); ok((await st(p)).status === 2, `button ${i} started a new run`); } },
  async 'the links on the end screen'(p) { const hosts = ['brixus365.com', 'www.instagram.com', 'github.com'], want = ['https://brixus365.com/?utm_source=blood-runner', 'https://www.instagram.com/unvibe_coding/', 'https://github.com/unvibe-coding/blood-runner']; for (const h of hosts) await p.context().route(`https://${h}/**`, r => r.fulfill({ body: 'ok' }));
    await tap(p); await dead(p); const as = p.locator('#end footer a'); await sleep(500); ok(await as.count() === 3, 'not three links'); for (const a of await as.all()) ok(!(await a.isVisible()), 'already there while a player may still be tapping'); await sleep(1000);
    for (let i = 0; i < 3; i++) { const a = as.nth(i); ok(await a.isVisible(), `link ${i} not visible`); const r = await a.boundingBox(); ok(r.height >= 43.5 && r.width >= 43.5, `link ${i} is only ${r.width}x${r.height}`); const [n] = await Promise.all([p.context().waitForEvent('page', { timeout: 5000 }), a.tap()]); await n.waitForURL(u => u.href !== 'about:blank'); ok(n.url().startsWith(want[i]), n.url()); await n.close(); ok((await st(p)).status === 2, `link ${i} started a new run`); }
    await fire(p, 'pointerdown'); await fire(p, 'pointerup'); await until(p, s => s.status === 1, 700, 'a new run after a tap elsewhere'); ok(!(await as.first().isVisible()), 'still there during the run'); },
  async 'best score is remembered'(p, x) { await p.evaluate(player, { miss: 0 }); await sleep(6000); await p.evaluate(() => { window.__stop = true; }); await fire(p, 'pointerup'); const s = await dead(p); await sleep(900); ok(s.score > 0, 'no score'); await p.reload(); await p.waitForFunction(() => window.drip?.S?.()); const saved = await p.evaluate(() => JSON.stringify(localStorage)); ok(saved.includes(String(s.score)), `score ${s.score}, saved ${saved}`); },
  async 'nothing scrolls, zooms or selects'(p) { await p.mouse.dblclick(195, 400); await sleep(100); const r = await p.evaluate(() => ({ sel: String(getSelection()), scale: visualViewport.scale, y: scrollY, ta: getComputedStyle(document.elementFromPoint(195, 400)).touchAction, us: getComputedStyle(document.body).webkitUserSelect })); ok(r.sel === '' && r.scale === 1 && r.y === 0, JSON.stringify(r)); ok(r.ta === 'none', `touch-action ${r.ta}`); const blocked = await p.evaluate(() => { const e = new Event('touchstart', { bubbles: true, cancelable: true }); document.elementFromPoint(195, 400).dispatchEvent(e); const c = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.elementFromPoint(195, 400).dispatchEvent(c); return [e.defaultPrevented, c.defaultPrevented]; }); ok(blocked[0] && blocked[1], `touchstart/contextmenu blocked: ${blocked}`); },
  async 'a good player gets far'(p) { await p.evaluate(player, { miss: 0 }); let best = 0; for (let i = 0; i < 40; i++) { await sleep(1000); const s = await st(p); best = Math.max(best, s.dist); if (s.status === 2) break; } ok(best > 3000, `only ${best.toFixed(0)} units`); },
  async 'all four kinds of bugs are drawn and popped'(p) {
    for (let k = 0; k < 4; k++) {
      await p.evaluate(k => window.drip.restart(11 + k, 0), k); await sleep(150); const i = await bug(p, k, 200, k === 2 ? 0.8 : 0.1); await sleep(60); // the flea high in its hop
      const n = await dark(p, i); ok(n > 15, `kind ${k}: only ${n} dark pixels where the bug should be`);
      const a = await st(p), score = a.score - Math.floor(a.dist / 10);
      await p.evaluate(([i, k]) => { const S = window.drip.S(), q = 32 + 8 * i, h = [26, 20, 22, 38][k]; S[2] = S[q + 4]; S[3] = S[q + 2] + S[284 + i] + h - 7; S[4] = -100; S[5] = 0; }, [i, k]); await sleep(350); // on its head
      const b = await st(p); ok(b.status === 1, `kind ${k}: the run ended (cause ${b.cause})`); ok(b.score - Math.floor(b.dist / 10) - score === 5 * (k + 1), `kind ${k}: score rose by ${b.score - Math.floor(b.dist / 10) - score}, not ${5 * (k + 1)}`);
    }
  },
  async 'a new kind gets a hint, once'(p) {
    await noHold(p); await p.evaluate(player, { miss: 0 }); await sleep(300);
    for (const [k, text] of [[1, 'mosquito: stay low'], [2, 'flea: jump high']]) {
      const i = await bug(p, k, 200), t = Date.now(); let h = ''; while (!(h = await hint(p)) && Date.now() - t < 1000) await sleep(20);
      ok(h === text, `kind ${k}: hint "${h}"`); await unbug(p, i); const ms = await gone(p, 4000, `kind ${k}: the hint stayed`); ok(ms > 1900 && ms < 3000, `kind ${k}: the hint stayed ${ms} ms`);
    }
    const i = await bug(p, 1, 200); await sleep(700); ok(!(await hint(p)), 'the same kind got a hint a second time'); await unbug(p, i); ok((await st(p)).status === 1, 'the bot died');
  },
  async 'a kind hint does not stay on the pause or the end screen'(p) {
    await noHold(p); await p.evaluate(player, { miss: 0 }); await sleep(300); await bug(p, 3, 200); await sleep(300); ok(await hint(p) === 'tick: land on it', `hint "${await hint(p)}"`);
    await p.evaluate(() => { window.__stop = true; window.dispatchEvent(new Event('pagehide')); }); await sleep(100); ok(await hint(p) === 'tap to go on', `the pause shows "${await hint(p)}"`); await tap(p); await p.evaluate(() => { window.__stop = false; }); await p.evaluate(player, { miss: 0 }); await sleep(100); ok(!(await hint(p)), 'the hint came back after the pause');
    await sleep(2500); ok(!(await hint(p)), `"${await hint(p)}" after the pause`);
    await bug(p, 2, 200); await sleep(300); ok(await hint(p) === 'flea: jump high', `hint "${await hint(p)}"`);
    await p.evaluate(() => { window.drip.S()[3] = -300; }); await dead(p, 2000); await sleep(100); ok(!(await hint(p)), `"${await hint(p)}" on the end screen`); await sleep(800); ok(!(await hint(p)), 'on the end screen later');
  },
  async 'faster! shows, and is gone on the end screen'(p) {
    const f = () => p.evaluate(() => { const e = document.getElementById('fast'); return [+getComputedStyle(e).opacity, e.getAnimations().length]; });
    await tap(p); await sleep(300); ok((await f())[1] === 0, 'faster! before it was time'); await p.evaluate(() => { window.drip.S()[7] = 30000; }); let m = 0, n = 0;
    for (let i = 0; i < 25; i++) { const [o, c] = await f(); m = Math.max(m, o); n = Math.max(n, c); await sleep(25); } ok(m > 0.5 && n === 1, `faster!: opacity ${m}, ${n} animations`);
    await sleep(900); ok((await f())[1] === 0, 'faster! did not go away by itself'); await p.evaluate(() => { window.drip.S()[7] += 30000; window.drip.S()[3] = -300; }); await dead(p, 2000); await sleep(100); ok((await f()).join() === '0,0', `faster! on the end screen: ${await f()}`);
  },
  async 'faster! only fades with reduced motion'(p) {
    await tap(p); await sleep(200); await p.evaluate(() => { window.drip.S()[7] = 30000; }); await sleep(120);
    const k = await p.evaluate(() => document.getElementById('fast').getAnimations().flatMap(a => a.effect.getKeyframes().flatMap(k => Object.keys(k)))); ok(k.includes('opacity'), `no fade: ${k}`); ok(!k.includes('transform'), 'it moves');
  },
  async 'the view widens, and the way ahead stays long enough'(p) {
    await tap(p); await sleep(200); await p.evaluate(() => { window.drip.S()[7] = 60000; }); await sleep(9000); // the camera takes its time
    const ahead = async () => p.evaluate(() => { const V = window.drip.view(), v = window.drip.S()[6]; return [v, V.vw, (V.W - V.px) / V.scale / v]; });
    for (const [w, h] of [[390, 844], [320, 568], [844, 390]]) { await p.setViewportSize({ width: w, height: h }); await sleep(400); const [v, vw, s] = await ahead(); ok(s >= 0.85, `${w}x${h}: ${s.toFixed(2)} s ahead at speed ${v.toFixed(0)} (view ${vw.toFixed(0)})`); if (v > 410) ok(vw > 485, `view only ${vw.toFixed(0)} at speed ${v.toFixed(0)}`); }
  },
  async 'sounds: none before the first tap, then the new ones'(p) {
    await sleep(500); ok(await p.evaluate(() => !window.__ac), 'an audio context before the first tap'); await tap(p); await sleep(1000); ok(await p.evaluate(() => !!window.__ac), 'no audio context after the first tap');
    await until(p, s => s.y === 0, 1500, 'landing'); await sleep(150); let a = await sounds(p), i = await bug(p, 1, 220); await sleep(200); let b = await sounds(p); ok(b[0] - a[0] === 2 && b[1] === a[1], `the mosquito's whine: ${b[0] - a[0]} tones, ${b[1] - a[1]} noises`);
    await unbug(p, i); await sleep(100); a = await sounds(p); i = await bug(p, 2, 220, 0.3); await sleep(400); b = await sounds(p); ok(b[0] - a[0] === 2 && b[1] === a[1], `the flea's hop: ${b[0] - a[0]} tones, ${b[1] - a[1]} noises`);
    await unbug(p, i); await sleep(100); a = await sounds(p); await p.evaluate(() => { window.drip.S()[7] = 30000; }); await sleep(300); b = await sounds(p); ok(b[0] - a[0] === 1 && b[1] - a[1] === 1, `the whoosh: ${b[0] - a[0]} tones, ${b[1] - a[1]} noises`);
  },
  async 'the picture comes back after the browser lost its graphics memory'(p) { if (engine !== 'chromium') return console.log('        only chromium can be made to lose it: not tested here'); await tap(p); await dead(p); await sleep(900); const lost = p.evaluate(() => new Promise(r => document.getElementById('c').addEventListener('contextrestored', () => r(1)))); await (await p.context().browser().newBrowserCDPSession()).send('Browser.crashGpuProcess').catch(() => {}); await lost; await sleep(700);
    const c = await p.evaluate(() => { const c = document.getElementById('c'), x = c.getContext('2d'); return [.05, .3, .55].map(y => [...x.getImageData(4, Math.round(c.height * y), 1, 1).data].slice(0, 3)); }); ok(c.every(q => q[0] > 20), `sky after the loss: ${c.join(' | ')}`); },
  async 'share: a picture of the run, with the score and the link'(p, rq) {
    await shareStub(p, 'files'); await tap(p); const score = await dieWith(p, 6970); await sleep(700);
    const e = (await tapShare(p, 'files')).at(-1); ok(e.files === 1 && e.type === 'image/jpeg' && e.magic === '255,216,255', `file: ${e.files} of ${e.type}, starts ${e.magic}`); ok(e.w === 1080 && e.h === 1350, `${e.w}x${e.h} pixels`); ok(e.bytes < 400e3, `${e.bytes} bytes`);
    ok(e.text === `${says(score)} ${ADDR}` && e.url === undefined, `text "${e.text}", url ${e.url}`); ok(e.name === `blood-runner-${score}.jpg`, e.name);
    ok((await st(p)).status === 2, 'the tap started a new run'); ok(!rq.some(u => u.includes('preview')), 'the page loaded the preview picture');
  },
  async 'share without picture support: text and link, as before'(p) {
    await tap(p); const score = await dieWith(p, 400), same = (g, what) => ok(g.length === 1 && g[0].files === 0 && g[0].text === says(score) && g[0].url === ADDR, `${what}: ${JSON.stringify(g)}`);
    await shareStub(p, 'files'); await p.locator('#share').tap(); await sleep(200); same(await shared(p), 'the picture is not made yet'); await tapShare(p, 'files'); // (now it is)
    for (const mode of ['text', 'none']) { await shareStub(p, mode); await p.locator('#share').tap(); await sleep(200); same(await shared(p), `this browser cannot share files (${mode})`); }
    ok((await st(p)).status === 2, 'a tap started a new run');
  },
  async 'share: the link is copied in the same tap, for a Link sticker'(p) {
    await shareStub(p, 'files'); await p.evaluate(() => { const o = window.__order = [], sh = navigator.share; Object.defineProperty(navigator, 'share', { value: d => { o.push('share'); return sh(d); }, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { o.push(t); if (window.__deny) throw new Error('no'); } }, configurable: true }); });
    const label = () => p.evaluate(() => document.getElementById('shareText').textContent), order = () => p.evaluate(() => window.__order.splice(0).join(' ')); await tap(p); await dieWith(p, 300); await sleep(700); await tapShare(p, 'files'); await order();
    await p.locator('#share').tap(); await sleep(200); ok(await order() === ADDR + ' share', 'not the link first, then the sheet'); ok((await label()).startsWith('link copied'), await label()); for (const width of [320, 390]) { await p.setViewportSize({ width, height: 640 }); await sleep(200); const b = await p.locator('#share').boundingBox(); ok(b.x >= 7 && b.x + b.width <= width - 7 && b.height < 46, `the note does not fit ${width}: ${JSON.stringify(b)}`); }
    await p.evaluate(() => { window.__deny = true; }); await sleep(10200); ok(await label() === 'share', 'the note stays'); await p.locator('#share').tap(); await sleep(200); ok(await order() === ADDR + ' share' && await label() === 'share', 'a refused copy must not stop sharing, nor claim a copy'); ok((await st(p)).status === 2, 'the tap started a new run'); },
  async 'nothing covers the share button, also with a long score on a small phone held sideways'(p) {
    await shareStub(p, 'files'); await tap(p); await dieWith(p, 123450); await sleep(1900); const free = async w => { for (const [width, height] of [[568, 320], [667, 375], [844, 390], [320, 568], [390, 844]]) { await p.setViewportSize({ width, height }); await sleep(250); const bad = await p.evaluate(() => { const b = document.getElementById('share'), r = b.getBoundingClientRect(); return [[.1, .5], [.5, .1], [.5, .9], [.9, .5]].map(([x, y]) => document.elementFromPoint(r.left + r.width * x, r.top + r.height * y)).filter(e => !b.contains(e)).map(e => e?.id || e?.tagName || 'nothing'); }); ok(!bad.length, `${width}x${height} ${w}: covered by ${bad}`); } };
    await free('before'); await p.evaluate(() => { document.getElementById('shareText').textContent = 'link copied: add it as a sticker'; }); await free('with the note'); },
  async 'share: closing the sheet is silent, a failed picture falls back to text and link'(p) {
    await shareStub(p, 'abort'); await tap(p); const score = await dieWith(p, 400); await sleep(700); let g = await tapShare(p, 'abort'); await sleep(300); g = await shared(p); ok(g.at(-1).files === 1, 'it shared again after the sheet was closed'); ok(await p.evaluate(() => document.getElementById('shareText').textContent) !== 'copied', 'it copied text and link after the sheet was closed');
    await shareStub(p, 'fail'); await p.locator('#share').tap(); await sleep(300); g = await shared(p); ok(g.length === 2 && g[0].files === 1 && g[1].files === 0 && g[1].text === says(score) && g[1].url === ADDR, JSON.stringify(g)); ok((await st(p)).status === 2, 'the tap started a new run');
  },
  async 'a quick restart before the picture is ready: no error, and the next picture has the next score'(p) {
    await shareStub(p, 'files'); await tap(p); await dieWith(p, 300); let score;
    for (const [wait, dist] of [[700, 3000], [1700, 9000]]) { await sleep(wait); await tap(p, 30); await until(p, s => s.status === 1, 700, 'a new run'); await sleep(100); score = await dieWith(p, dist); } // restarts before the picture is made, and while it is made
    await sleep(700); const g = await tapShare(p, 'files'), e = g.at(-1);
    ok(g.every(q => !q.name || q.name === `blood-runner-${score}.jpg`), `a picture of an earlier run: ${g.map(q => q.name)}`); ok(e.name === `blood-runner-${score}.jpg` && e.text === `${says(score)} ${ADDR}`, `${e.name}, "${e.text}", not score ${score}`);
  },
  async 'without a share sheet: text and picture go to the clipboard'(p) {
    await p.evaluate(() => Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })); await tap(p); const score = await dieWith(p, 6970), label = () => p.evaluate(() => document.getElementById('shareText').textContent), t = Date.now(); await sleep(700);
    for (;;) { await p.locator('#share').tap(); await sleep(400); const l = await label(); if (l === 'copied with picture') break; ok(l === 'copied' && Date.now() - t < 9000, `the button says "${l}"`); await sleep(1500); } // (before the picture is made it is the text alone)
    if (engine !== 'chromium') return console.log('        only chromium lets a test read the clipboard: not read back here');
    const got = await p.evaluate(async () => { const [it] = await navigator.clipboard.read(), png = await it.getType('image/png'), m = await createImageBitmap(png); return [await (await it.getType('text/plain')).text(), m.width, m.height]; });
    ok(got[0] === `${says(score)} ${ADDR}` && got[1] === 1080 && got[2] === 1350, JSON.stringify(got)); ok((await st(p)).status === 2, 'the tap started a new run');
  },
  async 'steady frames'(p) { await p.evaluate(player, { miss: 0 }); const r = await p.evaluate(() => new Promise(res => { const d = []; let l = performance.now(), t0 = l; const f = n => { d.push(n - l); l = n; n - t0 < 20000 ? requestAnimationFrame(f) : res(d.slice(5)); }; requestAnimationFrame(f); })); r.sort((a, b) => a - b); const late = r.filter(x => x > 25).length; console.log(`        middle ${r[r.length >> 1].toFixed(1)} ms, slowest 1% ${r[Math.floor(r.length * .99)].toFixed(1)} ms, ${late} of ${r.length} frames late`); ok(late / r.length < 0.02, `${late} of ${r.length} frames were late`); },
};
const ctxOf = n => (n.includes('only fades') ? { reducedMotion: 'reduce' } : n.includes('clipboard') && engine === 'chromium' ? { permissions: ['clipboard-read', 'clipboard-write'] } : {});
async function one(name) {
  const srv = await serve(), { b, page, errors, requests } = await open(engine, srv.url + '?seed=11', { context: ctxOf(name) });
  try { await SC[name](page, requests); ok(!errors.length, 'console: ' + errors.join(' | ')); ok(requests.every(u => u.startsWith(srv.url) || u.startsWith('data:') || u.startsWith('blob:')), 'outside request: ' + requests); console.log(`ok    ${name}`); }
  catch (e) { console.log(`FAIL  ${name}\n        ${String(e.message).slice(0, 400)}`); process.exitCode = 1; if (out) await page.screenshot({ path: `${out}/${engine}-${name.replace(/\W+/g, '-')}.png` }).catch(() => {}); }
  finally { await b.close(); srv.close(); }
}
if (only) await one(Object.keys(SC).find(k => k.includes(only)) ?? (console.log('no such scenario'), process.exit(1)));
else {
  const q = Object.keys(SC).filter(k => k !== 'steady frames'); let bad = 0, n = 0;
  const go = k => new Promise(r => execFile(process.execPath, [import.meta.filename, engine, k], { timeout: 90000 }, (e, o) => { process.stdout.write(o || `FAIL  ${k}: no answer\n`); n++; if (e) bad++; r(); }));
  await Promise.all(Array.from({ length: +process.env.JOBS || 4 }, async () => { while (q.length) await go(q.shift()); })); await go('steady frames'); // alone, so the others do not disturb it
  console.log(`\n${engine}: ${n - bad} of ${n} scenarios fine`); process.exitCode = bad ? 1 : 0;
}
