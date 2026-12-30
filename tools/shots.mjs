// Pictures from real play.   node tools/shots.mjs OUT_FOLDER WIDTHxHEIGHT SEED [count] [every ms] [engine]
import { open, serve, player } from './browser.mjs';
const [out, size, seed, count = 8, every = 700, engine = 'webkit'] = process.argv.slice(2), [width, height] = size.split('x').map(Number);
const srv = await serve(), { b, page, errors } = await open(engine, `${srv.url}?seed=${seed}`, { context: { viewport: { width, height } } });
await page.screenshot({ path: `${out}/${size}-${seed}-00.png` }); await page.evaluate(player, { miss: 0 });
await page.waitForFunction(() => window.drip.S()[7] > 500);
for (let i = 1; i <= count; i++) { await page.waitForTimeout(+every); await page.screenshot({ path: `${out}/${size}-${seed}-${String(i).padStart(2, '0')}.png` }); }
if (errors.length) console.log(errors); await b.close(); srv.close();
