// The picture for link previews (game/preview.jpg, 1200x630): a real moment of the running page, with the name on it.
//   node tools/preview.mjs [SEED] [OUT] [engine]
// The bot plays until the drop jumps over a bug, the page is paused there and photographed at twice the size, then made small again.
import fs from 'node:fs'; import { open, serve, player, root } from './browser.mjs';
const [seed = 11, out = root + '/game/preview.jpg', engine = 'webkit'] = process.argv.slice(2);
const srv = await serve(), { b, ctx, page, errors } = await open(engine, `${srv.url}?seed=${seed}`, { context: { viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 } });
await page.evaluate(() => window.drip.restart(+new URLSearchParams(location.search).get('seed'), 0)); await page.evaluate(player, { miss: 0 });
await page.waitForFunction(() => { // a beetle or a tick, and he is just over it
  const S = window.drip.S(); if (S[1] === 2) window.drip.restart(window.drip.seed + 1, 0); // (the bot is not perfect: then another level)
  if (S[1] !== 1 || S[7] < 400 || S[5] === 1 || S[4] > -50) return false;
  for (let i = 0; i < 12; i++) { const p = 32 + 8 * i, k = S[272 + i], dx = S[p + 4] - S[2], h = S[3] - S[p + 2]; if (S[p + 3] === 1 && (k === 0 || k === 3) && dx > 0 && dx < 30 && h > 50) { window.__stop = true; window.dispatchEvent(new Event('pagehide')); return true; } }
  return false;
}, null, { polling: 'raf', timeout: 60000 });
await page.waitForTimeout(300); // one more picture is drawn while it is paused
await page.addStyleTag({ content: '#hud,#hint,#mute{display:none}#ov{position:absolute;left:64px;bottom:44px;pointer-events:none;text-shadow:0 2px 26px rgba(27,4,16,.55)}#ov b{display:block;font-weight:800;font-size:96px;line-height:1;letter-spacing:-.033em;color:#fff3ea}#ov span{display:block;margin-top:14px;font-weight:500;font-size:30px;color:#ffd9c9}' });
await page.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<div id="ov"><b>Blood Runner</b><span>One button. How far can you run?</span></div>'); return document.fonts.ready; }); await page.waitForTimeout(200);
const shot = (await page.screenshot()).toString('base64'), small = await ctx.newPage(); // 2400x1260, made small with the browser's own scaler
let q = 0.92, jpg;
do { jpg = Buffer.from(await small.evaluate(async ([s, q]) => { const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = document.createElement('canvas'); c.width = 1200; c.height = 630; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, 1200, 630); return c.toDataURL('image/jpeg', q).split(',')[1]; }, [shot, q]), 'base64'); q -= 0.03; } while (jpg.length > 140e3);
fs.writeFileSync(out, jpg); console.log(`${out}: 1200x630, ${jpg.length} bytes, seed ${seed}, ${engine}`);
if (errors.length) console.log(errors); await b.close(); srv.close();
