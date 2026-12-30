// Blood Runner: the page. It draws the state of drip.wasm, makes the sound and passes the one button in.
// No rule, physics, score or level logic lives here: only looking, hearing and pressing.
const HAT = true; // false switches the Santa hat off

const STEP = 1 / 120, PI = Math.PI, TAU = PI * 2;
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const fmt = n => String(Math.max(0, Math.floor(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const li = (a, b, t) => (Math.abs(b - a) > 100 ? b : a + (b - a) * t); // blend two states; a jump of more than 100 units is a new record, not movement
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const mq = matchMedia('(prefers-reduced-motion: reduce)');
let RM = mq.matches;
mq.addEventListener?.('change', () => (RM = mq.matches));
const rng = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); }; // iOS before 16
const free = c => { if (c) c.width = c.height = 0; }; // a replaced canvas must give its memory back at once (iOS counts it until the garbage collector runs)
const NOCTX = new Proxy(function () {}, { get: (t, k) => (typeof k === 'symbol' ? undefined : NOCTX), apply: () => NOCTX }); // a context that does nothing: for a canvas the browser gives none (out of canvas memory)
const ctx2 = c => c.getContext('2d') || NOCTX;
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };

// ---------------------------------------------------------------- sound
const AC = window.AudioContext || window.webkitAudioContext;
let actx = null, master = null, noiseBuf = null, muted = store.get('drip.mute') === '1', streak = 0, lastCollect = -9;
function ensureAudio() {
  if (!AC) return;
  try {
    if (!actx) {
      actx = new AC();
      master = actx.createGain(); master.gain.value = muted ? 0 : 0.3;
      const comp = actx.createDynamicsCompressor(); // only a limiter: overlapping sounds cannot clip, single sounds keep their own loudness
      comp.threshold.value = -9; comp.knee.value = 6; comp.ratio.value = 10; comp.attack.value = 0.002; comp.release.value = 0.12;
      master.connect(comp); comp.connect(actx.destination);
      noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = actx.createBufferSource(); s.buffer = actx.createBuffer(1, 1, 22050); s.connect(actx.destination); s.start(0); // iOS unlock
    }
    if (actx.state !== 'running') actx.resume().catch(() => {});
  } catch { actx = null; }
}
const live = () => actx && !muted && actx.state === 'running';
function tone(type, f0, f1, dur, vol, delay = 0, attack = 0.006) {
  const t = actx.currentTime + delay, o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(vol * 0.45, t + dur * 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); // round: it holds a moment, then dies away
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.03);
}
function noise(dur, type, f0, f1, q, vol, delay = 0) {
  const t = actx.currentTime + delay, s = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
  s.buffer = noiseBuf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(vol * 0.4, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.03);
}
const PENT = [0, 2, 4, 7, 9, 12, 14, 16];
const sfx = {
  jump() { if (!live()) return; tone('sine', 240, 560, 0.15, 0.2); tone('sine', 480, 1100, 0.08, 0.04); }, // the quietest: it plays most often
  collect(n) { if (!live()) return; const f = 620 * 2 ** (PENT[Math.min(n, 7)] / 12); tone('sine', f * 0.78, f * 1.32, 0.12, 0.5); tone('sine', f * 2.6, f * 3.3, 0.05, 0.05, 0.012); },
  pop(k) { if (!live()) return; if (k === 3) { tone('sine', 150, 34, 0.3, 1); tone('triangle', 330, 80, 0.09, 0.25); noise(0.2, 'lowpass', 1500, 180, 0.9, 0.55); for (let i = 0; i < 3; i++) tone('sine', 300 + Math.random() * 300, 640 + Math.random() * 400, 0.05, 0.09, 0.1 + i * 0.07); return; } tone('sine', 210, 50, 0.17, 0.95); tone('triangle', 540, 170, 0.05, 0.2); noise(0.035, 'highpass', 2600, 2600, 0.7, 0.22); }, // tick: deeper, wetter
  whine() { if (!live()) return; const r = 0.94 + Math.random() * 0.12; tone('triangle', 540 * r, 610 * r, 0.32, 0.06, 0, 0.06); tone('sine', 1080 * r, 1250 * r, 0.32, 0.02, 0, 0.06); }, // a mosquito comes into view
  hop() { if (!live()) return; const r = 0.94 + Math.random() * 0.12; tone('sine', 360 * r, 1250 * r, 0.07, 0.11); tone('sine', 1250 * r, 640 * r, 0.09, 0.045, 0.05); }, // a tiny spring
  fast() { if (!live()) return; noise(0.4, 'bandpass', 300, 2600, 1.1, 0.22); tone('sine', 220, 520, 0.3, 0.06); }, // the pace goes up
  burst() { if (!live()) return; noise(0.5, 'bandpass', 2600, 380, 1.3, 0.6); tone('sine', 580, 100, 0.4, 0.4); for (let i = 0; i < 4; i++) tone('sine', 420 + Math.random() * 500, 900 + Math.random() * 700, 0.06, 0.14, 0.08 + i * 0.07 + Math.random() * 0.04); },
  land(s) { if (!live()) return; tone('sine', 150, 60, 0.1, 0.1 + 0.22 * s); },
};

// ---------------------------------------------------------------- the module
async function loadWasm() {
  const bytes = await (((await window.dripWasm) || (await fetch(new URL('drip.wasm', import.meta.url)))).arrayBuffer());
  const e = (await WebAssembly.instantiate(bytes, {})).instance.exports;
  e.__wasm_call_ctors?.();
  const ptr = e.blood_alloc(320 * 8, 16) >>> 0;
  if (!ptr) throw new Error('blood_alloc');
  let v = new Float64Array(e.memory.buffer, ptr, 320);
  return {
    S: () => (v.buffer === e.memory.buffer ? v : (v = new Float64Array(e.memory.buffer, ptr, 320))),
    init: (seed, wait) => e.drip_init(ptr, 320, seed >>> 0, wait),
    step: held => e.drip_step(ptr, 320, held),
  };
}

// ---------------------------------------------------------------- page
const cv = $('c'), g = cv.getContext('2d', { alpha: false });
const el = { fast: $('fast'), score: $('score'), best: $('best'), hint: $('hint'), hintText: $('hintText'), mute: $('mute'), end: $('end'), endScore: $('endScore'), endBest: $('endBest'), share: $('share'), shareText: $('shareText') };
const V = { W: 390, H: 844, dpr: 1, scale0: 1, scale: 1, px: 105, baseY: 574, ps0: 1 / 3, vw: 360, camY: 0 };
const COL = ['#ea1233', '#ffd9b8', '#0b0206', '#ff8f80', '#fff3ea'];
let gapG = null, edgeLG = null, sideG = null, spr = null, layers = null, moon = null, skyG = null, bodyG = null, bleedG = null, gen = 0, mg = null, rimG = null, lightG = null;

// ---- sprites (drawn once per size change, in world units)
function sprite(w, h, ox, oy, d, draw) {
  const c = mk(w * d, h * d), x = ctx2(c); x.scale(d, d); x.translate(ox, oy); draw(x);
  return { c, ox, oy, w: c.width / d, h: c.height / d };
}
const put = (x, s, px, py, a = 1) => { if (a !== 1) x.globalAlpha = a; x.drawImage(s.c, px - s.ox, py - s.oy, s.w, s.h); if (a !== 1) x.globalAlpha = 1; };
const radial = (x, cx, cy, r, stops, cx0 = cx, cy0 = cy, r0 = 0) => { const q = x.createRadialGradient(cx0, cy0, r0, cx, cy, r); for (const [o, c] of stops) q.addColorStop(o, c); return q; };

function dropSprite(d) { // a round glossy drop for splashes and the burst
  return sprite(22, 22, 11, 11, d, x => {
    x.fillStyle = radial(x, 0, 0, 10, [[0, '#ff6f6c'], [0.45, '#ee1235'], [1, '#8f0420']], -3.6, -4, 1); x.beginPath(); x.arc(0, 0, 10, 0, TAU); x.fill();
    x.fillStyle = 'rgba(255,236,230,.92)'; x.beginPath(); x.ellipse(-3.9, -4.4, 2.8, 1.7, -0.7, 0, TAU); x.fill();
    x.strokeStyle = 'rgba(255,143,128,.55)'; x.lineWidth = 1.3; x.beginPath(); x.arc(0, 0, 7.6, 0.5, 1.9); x.stroke();
  });
}
function tokenSprite(d) { // the item from the picture: cream disc, red ring, red drop
  const r = 10.5, S = 30;
  return sprite(S * 2, S * 2, S, S, d, x => {
    x.fillStyle = radial(x, 0, 0, r * 2.5, [[0, 'rgba(255,217,184,.7)'], [1, 'rgba(255,217,184,0)']]); x.beginPath(); x.arc(0, 0, r * 2.5, 0, TAU); x.fill();
    x.strokeStyle = 'rgba(52,2,18,.6)'; x.lineWidth = r * 0.26 + 2.6; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke(); // a dark edge, so it stays readable in front of the pale moon
    x.fillStyle = '#fff6ea'; x.strokeStyle = '#c4122f'; x.lineWidth = r * 0.34; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill(); x.stroke();
    x.fillStyle = '#b80f2c'; x.beginPath(); x.moveTo(0, -r * 0.5); x.bezierCurveTo(r * 0.1, -r * 0.2, r * 0.42, 0, r * 0.42, r * 0.2); x.arc(0, r * 0.2, r * 0.42, 0, PI); x.bezierCurveTo(-r * 0.42, 0, -r * 0.1, -r * 0.2, 0, -r * 0.5); x.fill();
  });
}
function plusSprite(d, n) { // the "+5" that rises from a collected item, "+10".."+20" from a popped bug
  return sprite(36, 22, 18, 11, d, x => {
    x.font = '800 13px Geist, ui-sans-serif, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; n = '+' + n;
    x.lineWidth = 3.6; x.strokeStyle = 'rgba(70,2,22,.55)'; x.strokeText(n, 0, 0.5); x.fillStyle = '#fff3ea'; x.fillText(n, 0, 0.5);
  });
}
function softSprite(d, w, h, stops) { return sprite(w, h, w / 2, h / 2, d, x => { x.scale(1, h / w); x.fillStyle = radial(x, 0, 0, w / 2, stops); x.beginPath(); x.arc(0, 0, w / 2, 0, TAU); x.fill(); }); }

// ---- wet caps, built the way the picture builds them: plain shapes (a rounded band, and every so often a stem with a circle at its end), melted by its
// "goo" filter (blur, then alpha = 22 a - 9). No canvas filter: the shapes are drawn in white, the alpha is blurred with three box passes, thresholded and
// tinted with the picture's wet gradient. Units are the picture's pixels / 3. A cap is built before it comes on screen, one per frame at most.
const CT = 18, CR = CT / 2, CM = 4, ST = CT - 10, SIG = 3; // band thickness, its end radius, margin, where stems start, the blur's sigma
const WET0 = '#ff3b46', WET1 = '#b00424';
let sA = new Float32Array(1), sB = new Float32Array(1), sC = new Float64Array(1), sI = new Uint8ClampedArray(4); // the blur's scratch arrays, reused
function box(src, dst, W, H, r) { // one box blur, horizontal and vertical, zero outside
  const inv = 1 / (2 * r + 1);
  for (let y = 0; y < H; y++) {
    const o = y * W; let t = 0; for (let i = 0; i <= r && i < W; i++) t += src[o + i];
    for (let x = 0; x < W; x++) { dst[o + x] = t; t += (x + r + 1 < W ? src[o + x + r + 1] : 0) - (x - r >= 0 ? src[o + x - r] : 0); }
  }
  for (let x = 0; x < W; x++) { let t = 0; for (let i = 0; i <= r && i < H; i++) t += dst[i * W + x]; sC[x] = t; }
  for (let y = 0; y < H; y++) {
    const o = y * W, a = y + r + 1 < H ? (y + r + 1) * W : -1, b = y - r >= 0 ? (y - r) * W : -1;
    for (let x = 0; x < W; x++) { src[o + x] = sC[x] * inv * inv; sC[x] += (a >= 0 ? dst[a + x] : 0) - (b >= 0 ? dst[b + x] : 0); }
  }
}
function paint(W, H, d, w, st, rl, rr, ext) { // the plain shapes as 0/1 coverage, written straight into the array (the blur takes care of the edges)
  const o = CM * d, row = (y, xa, xb) => { xa = Math.max(0, Math.round(xa)); xb = Math.min(W, Math.round(xb)); if (y >= 0 && y < H && xb > xa) sA.fill(1, y * W + xa, y * W + xb); };
  const rect = (x0, y0, x1, y1) => { for (let y = Math.round(y0 * d + o), e = Math.round(y1 * d + o); y < e; y++) row(y, x0 * d + o, x1 * d + o); };
  const disc = (cx, cy, r) => { cx = cx * d + o; cy = cy * d + o; r *= d; for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) { const h = Math.sqrt(Math.max(0, r * r - (y + 0.5 - cy) * (y + 0.5 - cy))); row(y, cx - h, cx + h); } };
  rect(rl ? CR : -ext, 0, rr ? w - CR : w + ext, CT);
  if (rl) disc(CR, CR, CR); if (rr) disc(w - CR, CR, CR);
  for (const m of st) { rect(m.x - m.r * 0.62, ST, m.x + m.r * 0.62, ST + m.l); disc(m.x, ST + m.l + 1.33, m.r); }
}
function need(n, W) { if (sA.length < n) { sA = new Float32Array(n); sB = new Float32Array(n); sI = new Uint8ClampedArray(4 * n); } if (sC.length < W) sC = new Float64Array(W); }
function goo(W, H, d, w, st, rl, rr, ext) { // the melted, tinted cap as a canvas
  const n = W * H, r = Math.max(1, Math.round(SIG * d - 0.5));
  need(n, W);
  sA.fill(0, 0, n); paint(W, H, d, w, st, rl, rr, ext);
  for (let k = 0; k < 3; k++) box(sA, sB, W, H, r);
  const px = new Uint8ClampedArray(sI.buffer, 0, 4 * n), im = new ImageData(px, W, H); // alpha = 22 a - 9 (the colour is replaced below)
  for (let i = 0; i < n; i++) { const v = 22 * sA[i] - 9; px[4 * i + 3] = v <= 0 ? 0 : v >= 1 ? 255 : (v * 255) | 0; }
  const c = mk(W, H), x = ctx2(c); if (x === NOCTX) { free(c); return null; } // no context (the browser is out of canvas memory): no cap
  x.putImageData(im, 0, 0);
  const q = 8, tint = mk(W / q, H / q), t = ctx2(tint); // the picture's per-shape gradient, softened by drawing it small
  x.globalCompositeOperation = 'source-in';
  if (t !== NOCTX) {
    t.fillStyle = '#d0142f'; t.fillRect(0, 0, tint.width, tint.height); t.setTransform(d / q, 0, 0, d / q, CM * d / q, CM * d / q);
    shapes(t, (y0, y1) => { const gr = t.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, WET0); gr.addColorStop(1, WET1); return gr; }, w, st, rl, rr, ext);
    x.drawImage(tint, 0, 0, W, H);
  } else { x.fillStyle = '#e8263c'; x.fillRect(0, 0, W, H); }
  x.globalCompositeOperation = 'source-over'; free(tint);
  return c;
}
function stems(rnd, from, to) { const o = []; for (let x = from; x < to; x += 11.3 + rnd() * 15.3) o.push({ x, l: 6.7 + rnd() * 40, r: 3.7 + rnd() * 4.3, g: rnd() < 0.17 }); return o; } // 34..80 px apart, 20..140 long, r 11..24 (picture px / 3)
const stemBottom = m => ST + m.l + 1.33 + m.r;
function shapes(x, fill, w, st, rl, rr, ext) { // the band (a stretch of it may run past both ends), the stems, the circles
  x.fillStyle = fill(0, CT); x.beginPath(); x.roundRect(rl ? 0 : -ext, 0, w + (rl ? 0 : ext) + (rr ? 0 : ext), CT, [rl ? CR : 0, rr ? CR : 0, rr ? CR : 0, rl ? CR : 0]); x.fill();
  for (const m of st) {
    const cy = ST + m.l + 1.33;
    x.fillStyle = fill(ST, ST + m.l); x.beginPath(); x.roundRect(m.x - m.r * 0.62, ST, m.r * 1.24, m.l, m.r * 0.6); x.fill();
    x.fillStyle = fill(cy - m.r, cy + m.r); x.beginPath(); x.arc(m.x, cy, m.r, 0, TAU); x.fill();
  }
}
function highlight(c, d, x0, x1) { const x = c && ctx2(c); if (!x) return; x.setTransform(d, 0, 0, d, CM * d, CM * d); x.strokeStyle = 'rgba(255,157,138,.85)'; x.lineWidth = 2.2; x.lineCap = 'round'; x.beginPath(); x.moveTo(x0, 5); x.lineTo(x1, 5); x.stroke(); }
const caps = Array.from({ length: 12 }, () => ({ c: null, drips: [], w: 0, gen: -1, d: 1 }));
const capD2 = d => Math.min(d, 2.6), capD = () => capD2(spr.capD); // the melting runs at most at 2.6 pixels per unit: it is the costly part
function buildCap(i, rw) {
  const rnd = rng((i * 7919 + rw * 104729) | 0), d = capD(), st = stems(rnd, 13.3, rw - 10), bot = Math.max(CT, ...st.map(stemBottom));
  const c = goo(Math.ceil((rw + 2 * CM) * d), Math.ceil((bot + 2 * CM) * d), d, rw, st, true, true, 0);
  highlight(c, d, CR + 1, rw - CR - 1);
  const k = caps[i]; free(k.c); k.c = c; k.w = rw; k.gen = gen; k.d = d; k.drips = c ? st.map(m => ({ cx: m.x, tip: stemBottom(m), rb: m.r, g: m.g })) : []; // c is null if the browser gave no canvas: the plain band is drawn
}
const capReady = (i, rw) => caps[i].gen === gen && caps[i].w === rw;
// the start pillar grows while waiting: pieces fixed to the world (stems stay clear of their edges, so any two fit), plus an end piece
const PW = 80, PAD = 4, EW = 72, NV = 12, SH = 76, GUARD = 12, SM = 13; // piece width, margin, end piece width, variants, strip height, guard for the blur, stems' distance to a piece edge
function buildPieces(spd) {
  const d = capD2(spd), rnd = rng(4242), cell = PW + 2 * PAD, strip = mk(cell * NV * d, (SH + 2 * CM) * d), sx = ctx2(strip), wk = PW + 2 * GUARD;
  if (sx === NOCTX) { free(strip); return null; }
  for (let i = 0; i < NV; i++) { // variant 0 stays flat: it fills the last stretch before the end piece
    const st = i ? stems(rnd, GUARD + SM, GUARD + PW - SM) : [], c = goo(Math.ceil((wk + 2 * CM) * d), Math.ceil((SH + 2 * CM) * d), d, wk, st, false, false, 60);
    if (!c) continue; highlight(c, d, -60, wk + 60);
    sx.drawImage(c, (GUARD - PAD + CM) * d, 0, cell * d, c.height, i * cell * d, 0, cell * d, c.height); free(c);
  }
  const st = stems(rnd, GUARD + SM, GUARD + EW - CR - 6), w = GUARD + EW, c = goo(Math.ceil((w + 2 * CM) * d), Math.ceil((SH + 2 * CM) * d), d, w, st, false, true, 60);
  if (!c) { free(strip); return null; } highlight(c, d, -60, w - CR - 1);
  const end = mk((EW + 2 * CM) * d, c.height); ctx2(end).drawImage(c, (GUARD - CM + CM) * d, 0, end.width, c.height, 0, 0, end.width, c.height); free(c);
  return { strip, end, cell, d };
}

// ---- the picture's far world: layers with their own speed, each a seamless tile
const PG = 1300, WP = 2100; // the picture's ground line, and the tile width, in picture units
function buildLayers() {
  const { W, H, dpr, ps0, baseY } = V, d = dpr * ps0 * 0.7, bottom = PG + (H - baseY) / (ps0 * 0.8) + 60, ext = 6 / d;
  const mkL = (top, f, draw, h = bottom - top) => {
    const c = mk((WP + ext) * d, h * d), x = ctx2(c); x.setTransform(d, 0, 0, d, 0, -top * d); draw(x, 0); draw(x, WP);
    return { c, d, top, f };
  };
  const arches = (seed, y, w, col, alpha) => {
    const r = rng(seed), list = []; let px = 10;
    while (px < WP - 200) { const ww = w * (0.6 + r() * 0.9), h = y + r() * 260; if (px + ww > WP) break; list.push([px, ww, h]); px += ww + 40 + r() * 150; }
    return (x, sh) => { x.fillStyle = col; x.globalAlpha = alpha; for (const [px, ww, h] of list) { x.beginPath(); x.moveTo(px + sh, bottom + 40); x.lineTo(px + sh, h + ww / 2); x.arc(px + sh + ww / 2, h + ww / 2, ww / 2, PI, 0); x.lineTo(px + sh + ww, bottom + 40); x.fill(); } x.globalAlpha = 1; };
  };
  const hill = (y, a, n1, n2, p, col) => x => { x.fillStyle = col; x.beginPath(); x.moveTo(-4, bottom + 40); for (let px = -4; px <= WP + ext + 4; px += 10) x.lineTo(px, y + Math.sin(TAU * n1 * px / WP + p) * a + Math.sin(TAU * n2 * px / WP + p * 2) * a * 0.35); x.lineTo(WP + ext + 4, bottom + 40); x.fill(); };
  const motes = (seed, n, rs, ra) => { const r = rng(seed), list = []; for (let i = 0; i < n; i++) list.push([r() * WP, 300 + r() * 1000, (1.5 + r() * 4) * rs, (0.12 + r() * 0.4) * ra]); return (x, sh) => { x.fillStyle = '#ffb59c'; for (const [px, py, pr, pa] of list) { x.globalAlpha = pa; x.beginPath(); x.arc(px + sh, py, pr, 0, TAU); x.fill(); } x.globalAlpha = 1; }; };
  layers = [
    mkL(880, 0.05, arches(1, 900, 120, '#a8182f', 0.55)),
    mkL(1100, 0.09, hill(1180, 46, 2, 5, 1, '#8d1029')),
    mkL(1110, 0.17, arches(2, 1130, 86, '#a41a33', 0.92)), // lighter and redder than the pillars, so nobody takes them for ground
    mkL(1270, 0.3, hill(1350, 40, 3, 6, 3, '#460716')),
  ];
  const mt = (top, f, draw, drift) => { const L = mkL(top, f, draw, 1040); L.drift = drift; return L; }; // the motes only live between y 300 and 1300: no need for a tile down to the bottom
  layers.motes = [mt(290, 0.42, motes(3, 64, 0.75, 0.8), 0), mt(290, 0.7, motes(5, 34, 1.5, 0.75), 1)];
  // moon: halo and disc as sprites
  const md = dpr * ps0;
  moon = {
    halo: sprite(1240, 1240, 620, 620, md * 0.5, x => { x.fillStyle = radial(x, 0, 0, 620, [[0, 'rgba(255,176,143,.55)'], [1, 'rgba(255,106,77,0)']]); x.beginPath(); x.arc(0, 0, 620, 0, TAU); x.fill(); }),
    disc: sprite(640, 640, 320, 320, md, x => { x.fillStyle = radial(x, 0, 0, 477, [[0, '#fff1e2'], [0.6, '#ffc3a4'], [1, '#ff8a6c']], -50.9, -89, 0); x.beginPath(); x.arc(0, 0, 318, 0, TAU); x.fill(); }),
  };
}

function freeGfx() { // everything layout() is about to build again
  if (phase !== 'dead') free(snap); free(skyG); if (spr) { for (const k of ['drop', 'token', 'glow', 'shadow', 'flash']) free(spr[k]?.c); spr.plus.forEach(q => free(q.c)); free(spr.pieces?.strip); free(spr.pieces?.end); }
  if (layers) for (const L of [...layers, ...layers.motes]) free(L.c);
  if (moon) { free(moon.halo.c); free(moon.disc.c); }
  for (const k of caps) { free(k.c); k.c = null; k.gen = -1; }
}
function layout() {
  freeGfx();
  const st = document.documentElement.style, rect = cv.parentNode.getBoundingClientRect();
  V.W = Math.max(1, rect.width); V.H = Math.max(1, rect.height); V.dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(V.W * V.dpr); cv.height = Math.round(V.H * V.dpr);
  const land = V.W > V.H;
  V.px = V.W * (land ? 0.22 : 0.27); V.baseY = V.H * (land ? 0.66 : 0.68); // landscape: the ground higher up, so there is black below the drips for the hint and the home indicator
  V.scale0 = Math.min(V.W / 360, V.H / 400); V.ps0 = V.scale0 / 3;
  const fs = clamp(Math.min(V.W * 0.139, V.H * 0.095), 28, 84);
  st.setProperty('--fs', fs + 'px'); st.setProperty('--gy', V.baseY + 'px'); st.setProperty('--hy', (land ? V.H * 0.165 : 62 * V.scale0 + 16) + 'px');
  skyG = mk((V.W + 24) * V.dpr, (V.H + 24) * V.dpr); { const x = ctx2(skyG); skyG.ok = x !== NOCTX; const q = x.createLinearGradient(0, 12 * V.dpr, 0, (V.H + 12) * V.dpr); // the sky is painted once, then blitted
    for (const [o, c] of [[0, '#1b0410'], [0.34, '#5a0a22'], [0.56, '#c4213a'], [0.72, '#ff6a4d'], [1, '#ff6a4d']]) q.addColorStop(o, c); x.fillStyle = q; x.fillRect(0, 0, skyG.width, skyG.height); }
  bodyG = g.createLinearGradient(0, 0, 0, 640 / 3 * 1.0); bodyG.addColorStop(0, '#3a0716'); bodyG.addColorStop(0.5, '#170309'); bodyG.addColorStop(1, '#0c0206'); // the picture's slab: nearly black
  bleedG = g.createLinearGradient(0, 0, 0, 34); bleedG.addColorStop(0, 'rgba(196,16,44,.2)'); bleedG.addColorStop(1, 'rgba(196,16,44,0)');
  const d = Math.min(V.dpr * V.scale0, 4);
  mg = radial(g, -3, -30, 58, [[0, '#ff6e68'], [0.34, '#f3193b'], [1, '#bd0b28']], -10, -42, 2); // one gradient for body and limbs: they are one silhouette
  rimG = radial(g, 18, -48, 38, [[0, 'rgba(255,228,208,.85)'], [0.45, 'rgba(255,190,170,.3)'], [1, 'rgba(255,170,150,0)']]); // warm rim, strongest on the moon side
  lightG = radial(g, 8, -4, 38, [[0, 'rgba(255,70,80,.5)'], [1, 'rgba(255,70,80,0)']]);
  sideG = g.createLinearGradient(4, 0, 34, 0); sideG.addColorStop(0, 'rgba(255,200,176,0)'); sideG.addColorStop(0.55, 'rgba(255,200,176,.26)'); sideG.addColorStop(1, 'rgba(255,200,176,0)');
  gapG = g.createLinearGradient(0, 0, 0, 300); for (const [o, c] of [[0, 'rgba(120,10,34,0)'], [0.12, 'rgba(150,12,38,.22)'], [0.45, 'rgba(214,22,52,.62)'], [1, 'rgba(255,46,64,.96)']]) gapG.addColorStop(o, c); // a deep pool glowing up
  edgeLG = g.createLinearGradient(0, 11, 0, 300); for (const [o, c] of [[0, 'rgba(255,90,96,.14)'], [0.5, 'rgba(255,70,84,.26)'], [1, 'rgba(255,70,84,.5)']]) edgeLG.addColorStop(o, c); // the glow touches the pillars' edges
  bellyG = radial(g, 30, -37, 22, [[0, '#ff8a78'], [0.4, '#f3193b'], [1, '#8f0420']], 20, -45, 2); tickG = radial(g, 8, -54, 86, [[0, '#d11a36'], [0.5, '#8a0c24'], [1, '#2e0510']], -30, -76, 6);
  const pd = d * 1.15;
  spr = {
    capD: d, drop: dropSprite(pd), token: tokenSprite(pd), plus: [], // plus: "+5".."+20", made when first needed (the font must be there)
    glow: softSprite(d * 0.6, 150, 150, [[0, 'rgba(255,104,96,.62)'], [0.45, 'rgba(255,64,76,.27)'], [1, 'rgba(255,64,76,0)']]),
    shadow: softSprite(d, 60, 16, [[0, 'rgba(48,0,12,.62)'], [0.6, 'rgba(48,0,12,.3)'], [1, 'rgba(48,0,12,0)']]),
    flash: softSprite(d * 0.6, 80, 80, [[0, 'rgba(255,236,214,.9)'], [0.4, 'rgba(255,200,170,.35)'], [1, 'rgba(255,200,170,0)']]),
    pieces: (need(Math.ceil(530 * capD2(d)) * Math.ceil(80 * capD2(d)), Math.ceil(530 * capD2(d))), buildPieces(d)), // the blur's arrays are sized once for a wide cap
  };
  gen++; buildLayers(); needRender = true;
}

// ---------------------------------------------------------------- effects
const NP = 400, FX = { x: new Float32Array(NP), y: new Float32Array(NP), vx: new Float32Array(NP), vy: new Float32Array(NP), life: new Float32Array(NP), max: new Float32Array(NP), size: new Float32Array(NP), rot: new Float32Array(NP), vr: new Float32Array(NP), grav: new Float32Array(NP), kind: new Uint8Array(NP), col: new Uint8Array(NP), cl: new Uint8Array(NP) };
let np = 0;
const D_DROP = 0, D_DOT = 1, D_BIT = 2, D_RING = 3, D_SPARK = 4, D_STAIN = 5, D_FLASH = 6, D_TEXT = 7;
function spawn(kind, x, y, vx, vy, life, size, col = 0, grav = 900, cl = 0, vr = 0) {
  if (np >= NP) return;
  const i = np++; FX.kind[i] = kind; FX.x[i] = x; FX.y[i] = y; FX.vx[i] = vx; FX.vy[i] = vy; FX.life[i] = FX.max[i] = life; FX.size[i] = size; FX.col[i] = col; FX.grav[i] = grav; FX.cl[i] = cl; FX.rot[i] = Math.random() * TAU; FX.vr[i] = vr;
}
const STEP_UP = 24, ARM_L = 12.6; // the rules' step height; the arms' length
let kind = false, yo = 0, yoP = 0, MLIM = 99; // kind: he jumped or bounced since his last landing, so a ledge up to STEP_UP higher still helps him (after running off an edge it does not); drawn height offset while he scrambles up a ledge (this step, the step before); distance to a wall on the right
const few = n => (RM ? Math.max(1, Math.round(n * 0.3)) : n);
const rnd = (a, b) => a + Math.random() * (b - a);
let S = null, prev = new Float64Array(320), shake = 0, anim = 0;
function groundAt(x, y0, y1) {
  for (let i = 0; i < 12; i++) { const p = 32 + 8 * i, t = S[p + 2]; if (x > S[p] && x < S[p + 1] && y0 >= t - 0.01 && y1 < t) return t; }
  return NaN;
}
function updateFx(dt, ix, iy) {
  for (let i = np - 1; i >= 0; i--) {
    const k = FX.kind[i];
    if ((FX.life[i] -= dt) <= 0) { np--; for (const a of FX_ARR) a[i] = a[np]; continue; }
    if (k === D_STAIN || k === D_RING || k === D_FLASH) continue;
    if (k === D_TEXT) { FX.y[i] += FX.vy[i] * dt; continue; }
    if (k === D_SPARK) {
      const tx = ix, ty = iy + 22, f = Math.min(1, dt * 6);
      FX.vx[i] *= 1 - f; FX.vy[i] *= 1 - f; FX.x[i] += (FX.vx[i] + (tx - FX.x[i]) * 9) * dt; FX.y[i] += (FX.vy[i] + (ty - FX.y[i]) * 9) * dt; continue;
    }
    const y0 = FX.y[i]; FX.vy[i] -= FX.grav[i] * dt; FX.x[i] += FX.vx[i] * dt; FX.y[i] += FX.vy[i] * dt; FX.rot[i] += FX.vr[i] * dt;
    if (FX.cl[i] && FX.vy[i] < 0) {
      const t = groundAt(FX.x[i], y0, FX.y[i]);
      if (t === t) {
        if (FX.cl[i] === 2) { FX.cl[i] = 1; FX.y[i] = t; FX.vy[i] *= -0.42; FX.vx[i] *= 0.65; }
        else { FX.kind[i] = D_STAIN; FX.y[i] = t; FX.life[i] = FX.max[i] = 0.9; FX.size[i] *= 1.3; }
      }
    }
  }
}
const FX_ARR = [FX.x, FX.y, FX.vx, FX.vy, FX.life, FX.max, FX.size, FX.rot, FX.vr, FX.grav, FX.kind, FX.col, FX.cl];
function drawFx(x, front) {
  for (let i = 0; i < np; i++) {
    const k = FX.kind[i]; if ((k === D_TEXT || (k === D_DROP && FX.cl[i] === 2)) !== front) continue;
    const px = FX.x[i], py = -FX.y[i], f = FX.life[i] / FX.max[i], s = FX.size[i];
    if (k === D_DROP) { const a = f < 0.3 ? f / 0.3 : 1, r = s * (f < 0.3 ? 0.5 + 0.5 * a : 1); x.globalAlpha = a; x.drawImage(spr.drop.c, px - r, py - r, r * 2, r * 2); x.globalAlpha = 1; }
    else if (k === D_DOT) { x.globalAlpha = Math.min(1, f * 3); x.fillStyle = COL[FX.col[i]]; x.beginPath(); x.arc(px, py, s * (0.4 + 0.6 * f), 0, TAU); x.fill(); x.globalAlpha = 1; }
    else if (k === D_BIT) { x.save(); x.translate(px, py); x.rotate(FX.rot[i]); x.globalAlpha = Math.min(1, f * 3); x.fillStyle = COL[FX.col[i]]; x.beginPath(); x.roundRect(-s, -s * 0.7, s * 2, s * 1.4, s * 0.5); x.fill(); x.restore(); x.globalAlpha = 1; }
    else if (k === D_RING) { const u = 1 - f; x.globalAlpha = f * 0.85; x.strokeStyle = COL[FX.col[i]]; x.lineWidth = 0.5 + 1.8 * f; x.beginPath(); x.arc(px, py, s * (0.25 + 0.75 * (1 - f * f)), 0, TAU); x.stroke(); x.globalAlpha = 1; void u; }
    else if (k === D_SPARK) { const a = Math.min(1, f * 4), r = s * (0.5 + f * 0.5); x.globalAlpha = a; x.fillStyle = COL[FX.col[i]]; x.beginPath(); x.moveTo(px, py - r); x.quadraticCurveTo(px, py, px + r * 0.6, py); x.quadraticCurveTo(px, py, px, py + r); x.quadraticCurveTo(px, py, px - r * 0.6, py); x.quadraticCurveTo(px, py, px, py - r); x.fill(); x.globalAlpha = 1; }
    else if (k === D_STAIN) { x.globalAlpha = Math.min(1, f * 2.5); x.fillStyle = COL[FX.col[i]]; x.beginPath(); x.ellipse(px, py + 4.2, s * 1.6, s * 0.55 * (0.4 + 0.6 * f), 0, 0, TAU); x.fill(); x.globalAlpha = 1; }
    else if (k === D_TEXT) { const q = spr.plus[FX.col[i]]; if (q) put(x, q, px, py, Math.min(1, (1 - f) * 12) * (f < 0.5 ? f / 0.5 : 1)); }
    else if (k === D_FLASH) { const r = s * (1.3 - f * 0.5); x.globalAlpha = f; x.drawImage(spr.flash.c, px - r, py - r, r * 2, r * 2); x.globalAlpha = 1; }
  }
}

// the wall: the drop flattens against the pillar's side, slides down and leaves a wet streak
const WALL = { on: false, has: false, x: 0, y0: 0, y1: 0 };
function wallCheck(dt) {
  let hit = -1;
  if (phase !== 'dead' && S[1] === 1) for (let i = 0; i < 12; i++) { const p = 32 + 8 * i; if (S[5] === 0 && Math.abs(S[2] - (S[p] - 14)) < 0.01 && S[2] - prev[2] < S[6] * STEP - 1e-6 && S[3] < S[p + 2]) { hit = p; break; } } // in the air, pinned at x0 - 14, x did not advance, below the top
  if (hit >= 0) {
    const low = S[3] + 24;
    if (!WALL.on) {
      tc = 0; tLen = Math.min(tLen, 24); WALL.on = WALL.has = true; WALL.x = S[hit]; WALL.y0 = WALL.y1 = Math.min(low, S[hit + 2] - 4);
      for (let i = 0, n = few(8); i < n; i++) spawn(D_DROP, S[2] + 12, low + rnd(-12, 12), rnd(-220, -50), rnd(-40, 150), rnd(0.4, 0.7), rnd(1.4, 3.2), 0, 1000, 1);
      spawn(D_RING, S[2] + 14, low, 0, 0, 0.3, 16, 3); shake = Math.max(shake, RM ? 0 : 2.6); sfx.land(0.8);
    }
    WALL.y1 = Math.min(WALL.y1, low);
  } else WALL.on = false;
  mas.wl += ((hit >= 0 ? 1 : 0) - mas.wl) * Math.min(1, dt * 16);
}
// bugs that were popped: squash flat, then fall off
const BF = Array.from({ length: 8 }, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, t: 0, dir: 1, k: 0, c: 0 }));
function updateBugFall(dt) { for (const b of BF) if (b.on) { b.t += dt; if (b.t > 0.14) { b.vy -= 1500 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt; if (b.y < -400) b.on = false; } } }

// the trail: a ribbon that thins out and breaks into drops
const TN = 192, TX = new Float32Array(TN), TY = new Float32Array(TN); let th = 0, tc = 0, tLen = 20, tEmit = 0, lastStain = 0;
const trailPush = (x, y) => { TX[th] = x; TY[th] = y; th = (th + 1) % TN; if (tc < TN) tc++; };
const trailAt = k => { const j = (th - 1 - Math.min(k, tc - 1) + TN * 2) % TN; return j; };
const TM = 9, TB = 12, RP = new Float32Array(2 * (TB + 1)), TL = new Float32Array(2 * (TM + 1)), TR = new Float32Array(2 * (TM + 1)); // ribbon points, its two edges
function drawTrail(x, ix, iy, grounded, dt) {
  tLen += ((grounded ? 22 : S[4] < 0 ? 54 : 72) - tLen) * (1 - Math.exp(-dt * (grounded ? 20 : 11))); // ribbon length in world units
  if (tc < 3 || mas.wl > 0.3) return; // none while he is pressed against a wall
  const air = clamp((tLen - 24) / 30, 0, 1), w0 = 10.5 + 14.5 * air, step = tLen / TM, o = RP, wob = RM ? 0 : air * 3.4;
  let ax = (o[0] = ix - 13), ay = (o[1] = iy + 4 + 16.5 * air), acc = 0, k = 1; // fat smear at the feet on the ground, a ribbon from the back in the air
  for (let i = 0; i < tc && k <= TB; i++) { // points spaced evenly along the path the drop has taken
    const j = (th - 1 - i + TN) % TN, qx = TX[j] - 13, qy = TY[j] + 4 + 16.5 * air, d = Math.hypot(qx - ax, qy - ay);
    if (d > 1e-6) while (k <= TB && acc + d >= k * step) { const t = (k * step - acc) / d; o[2 * k] = ax + (qx - ax) * t; o[2 * k + 1] = ay + (qy - ay) * t; k++; }
    acc += d; ax = qx; ay = qy;
  }
  for (; k <= TB; k++) { o[2 * k] = ax; o[2 * k + 1] = ay; }
  for (let pass = 0; pass < 3; pass++) { // round every corner off, bounces included
    let px = o[0], py = o[1];
    for (let q = 1; q < TB; q++) { const cx = o[2 * q], cy = o[2 * q + 1]; o[2 * q] = 0.25 * px + 0.5 * cx + 0.25 * o[2 * q + 2]; o[2 * q + 1] = 0.25 * py + 0.5 * cy + 0.25 * o[2 * q + 3]; px = cx; py = cy; }
  }
  if (wob) for (let q = TB; q >= 2; q--) { const dx = o[2 * q] - o[2 * q - 2], dy = o[2 * q + 1] - o[2 * q - 1], l = Math.hypot(dx, dy) || 1, f = Math.sin(anim * 10 - q * 1.1) * wob * Math.min(1, q / 5); o[2 * q] -= dy / l * f; o[2 * q + 1] += dx / l * f; }
  const hw = q => { const u = q / (TM + 0.4), e = 0.3 + 0.7 * Math.sin(Math.min(1, u / 0.34) * PI / 2); return w0 * 0.5 * e * (air * Math.pow(1 - Math.pow(u, 2.4), 0.7) + (1 - air) * (0.62 + 0.38 * Math.pow(1 - Math.pow(u, 2.4), 0.7))) * (1 + 0.26 * air * Math.sin(q * 1.9 - anim * 7)); }; // narrow where it leaves the body, then thick and wavy, then it thins out into blobs
  for (let q = 0; q <= TM; q++) {
    const a = Math.max(0, q - 1), b = Math.min(TM, q + 1); let dx = o[2 * b] - o[2 * a], dy = o[2 * b + 1] - o[2 * a + 1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const w = hw(q); TL[2 * q] = o[2 * q] - dy * w; TL[2 * q + 1] = o[2 * q + 1] + dx * w; TR[2 * q] = o[2 * q] + dy * w; TR[2 * q + 1] = o[2 * q + 1] - dx * w;
  }
  x.fillStyle = COL[0]; x.beginPath(); x.moveTo(TL[0], -TL[1]);
  for (let q = 1; q <= TM; q++) x.quadraticCurveTo(TL[2 * q - 2], -TL[2 * q - 1], (TL[2 * q - 2] + TL[2 * q]) / 2, -(TL[2 * q - 1] + TL[2 * q + 1]) / 2);
  { const dx = o[2 * TM] - o[2 * TM - 2], dy = o[2 * TM + 1] - o[2 * TM - 1], l = Math.hypot(dx, dy) || 1, r = Math.max(2.2, hw(TM) * 2.2);
    x.lineTo(TL[2 * TM], -TL[2 * TM + 1]); x.quadraticCurveTo(o[2 * TM] + dx / l * r, -(o[2 * TM + 1] + dy / l * r), TR[2 * TM], -TR[2 * TM + 1]); } // round end
  for (let q = TM - 1; q >= 0; q--) x.quadraticCurveTo(TR[2 * q + 2], -TR[2 * q + 3], (TR[2 * q + 2] + TR[2 * q]) / 2, -(TR[2 * q + 3] + TR[2 * q + 1]) / 2);
  x.closePath(); x.fill();
  for (let n = 0; n < 2; n++) { // the ribbon breaks up into round blobs
    const q = TM + 1 + n * 2, r = w0 * (0.2 - n * 0.07) * (grounded ? 0.7 : 1) * (1 + 0.15 * Math.sin(anim * 9 + n * 2));
    x.beginPath(); x.arc(o[2 * q], -o[2 * q + 1], r, 0, TAU); x.fill();
  }
  if (air > 0.2) { // a wet glint along the ribbon
    x.strokeStyle = 'rgba(255,170,150,.28)'; x.lineWidth = 1.4; x.lineCap = 'round'; x.beginPath();
    for (let q = 1; q < TM - 2; q++) { const a = q > 1 ? 'lineTo' : 'moveTo'; x[a]((o[2 * q] + TL[2 * q]) / 2 - 0.6, -(o[2 * q + 1] + TL[2 * q + 1]) / 2); }
    x.stroke();
  } else { x.fillStyle = 'rgba(255,170,150,.4)'; x.beginPath(); x.ellipse(o[0] - 7, -(o[1] + 1.6), 5.5, 0.9, 0, 0, TAU); x.fill(); }
  if ((tEmit += dt) > (RM ? 0.12 : 0.06) && air > 0.4) { // beads break off the tail
    tEmit = 0; spawn(D_DROP, o[2 * TB] + rnd(-2, 2), o[2 * TB + 1] + rnd(-2, 2), rnd(-30, 5), rnd(-8, 30), rnd(0.45, 0.75), rnd(1.6, 3.4), 0, 700);
  }
}

// ---------------------------------------------------------------- the mascot
const mas = { phase: 0, sq: 0, sqv: 0, blinkAt: 2, blinkT: -1, happy: 0, hx: 0, hy: 0, hvx: 0, hvy: 0, aN: 0.3, aF: -0.3, gx: 1, gy: 0, lean: 0, fl: 0, wl: 0, lf: 0 };
const HAT_TIP = [9, -17]; // where the tip of the hat rests; the spring moves it
let hatObj = { on: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, t: 0, rest: false };
const BUG_BODY = new Path2D('M-62-10a62 66 0 0 1 124 0q-62 16-124 0z'), BUG_WING = new Path2D('M4-75Q14-40 6-6'), BUG_GLOSS = new Path2D('M22-66a52 52 0 0 1 32 40');
let hatG = null, HXV = 0, HYV = 0, bellyG = null, tickG = null;
const BODYP = new Path2D('M0 -55C14.6 -55 25 -44.4 25 -31C25 -17.6 14.6 -7 0 -7C-14.6 -7 -25 -17.6 -25 -31C-25 -44.4 -14.6 -55 0 -55Z'); // a ball, widest in the middle, broad round top
const OUTSIDE = new Path2D(); OUTSIDE.rect(-300, -300, 600, 600); OUTSIDE.addPath(BODYP); // with 'evenodd': everything but the body
function limb(x, x0, y0, r0, x1, y1, r1) { // a tapered capsule (x is a context or a Path2D): the plump arms and legs
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, a = Math.atan2(dy, dx), b = Math.acos(clamp((r0 - r1) / l, -1, 1));
  x.moveTo(x1 + r1 * Math.cos(a - b), y1 + r1 * Math.sin(a - b)); x.arc(x1, y1, r1, a - b, a + b, false);
  x.lineTo(x0 + r0 * Math.cos(a + b), y0 + r0 * Math.sin(a + b)); x.arc(x0, y0, r0, a + b, a - b + TAU, false); x.closePath();
}
function updateMascot(dt, S) {
  const m = mas, vy = S[4], gr = S[5] === 1, sp = S[6];
  m.phase += dt * (5.5 + clamp((sp - 180) / 160, 0, 1) * 1.6) * TAU * (gr ? 1 : 0.15);
  const t = anim, s = Math.sin(m.phase), tx = -sp * 0.034 + (gr ? s * 2.4 : 0), ty = vy * 0.021 + (gr ? -Math.abs(s) * 6 : 0); // the hat tip trails the run and lags the jump
  for (let n = Math.ceil(dt * 240), h = dt / n; n > 0; n--) { // springs, in small steps so a slow frame cannot blow them up
    m.sqv += (-520 * m.sq - 20 * m.sqv) * h; m.sq += m.sqv * h;
    m.hvx += ((tx - m.hx) * 260 - m.hvx * 9) * h; m.hvy += ((ty - m.hy) * 260 - m.hvy * 9) * h; m.hx += m.hvx * h; m.hy += m.hvy * h;
  }
  let tn, tf;
  if (m.wl > 0.5) { tn = PI - 1.5 + Math.sin(t * 26) * 0.3; tf = -(PI - 0.4) + Math.sin(t * 26 + 1) * 0.12; }
  else if (m.lf > 0.35) { tn = PI - 0.85 + Math.sin(t * 30) * 0.1; tf = -(PI - 0.85) + Math.sin(t * 30 + 1) * 0.1; } // up over the edge: arms up
  else if (gr) { tn = 0.46 + 0.5 * s; tf = -0.46 - 0.5 * s; }
  else if (vy > 0) { tn = PI - 0.72 + Math.sin(t * 20) * 0.08; tf = -(PI - 0.72) + Math.sin(t * 20 + 1) * 0.08; }
  else { const w = Math.sin(t * 34) * 0.36; tn = PI - 1.05 + w; tf = -(PI - 1.05) - w; }
  const f = Math.min(1, dt * (m.lf > 0.35 ? 40 : 22)); m.aN += (tn - m.aN) * f; m.aF += (tf - m.aF) * f;
  m.gx += (1.1 - m.gx) * Math.min(1, dt * 10); m.gy += ((gr ? 0 : vy > 0 ? -1.5 : 1.5) - m.gy) * Math.min(1, dt * 14);
  m.lean += ((gr ? 0.06 : clamp(-vy * 0.00019, -0.11, 0.16)) - m.lean) * Math.min(1, dt * 12);
  if (m.happy > 0) m.happy -= dt;
  if (t >= m.blinkAt && m.blinkT < 0) m.blinkT = 0;
  if (m.blinkT >= 0) { m.blinkT += dt; if (m.blinkT > 0.13) { m.blinkT = -1; m.blinkAt = t + 2.2 + Math.random() * 3.2; } }
  m.hx = clamp(m.hx, -17, 8); m.hy = clamp(m.hy, -12, 13);
}
function drawHat(x, tx, ty) { // origin = middle of the band; a real horn that bends over and ends in the pom-pom
  x.fillStyle = 'rgba(70,0,18,.32)'; x.beginPath(); x.ellipse(0, 3.6, 13, 2.8, 0, 0, TAU); x.fill();
  const bx = 0, by = -2, cx = -2.5 + tx * 0.16, cy = ty * 0.78 - 1; // base, bend, tip
  const pt = (t, side) => { const u = 1 - t, px = u * u * bx + 2 * u * t * cx + t * t * tx, py = u * u * by + 2 * u * t * cy + t * t * ty, dx = 2 * u * (cx - bx) + 2 * t * (tx - cx), dy = 2 * u * (cy - by) + 2 * t * (ty - cy), l = Math.hypot(dx, dy) || 1, h = 11.6 * Math.pow(u, 0.8) * side; HXV = px + dy / l * h; HYV = py - dx / l * h; };
  x.fillStyle = hatG; x.beginPath(); pt(0, 1); x.moveTo(HXV, HYV);
  for (let n = 1; n <= 12; n++) { pt(n / 12, 1); x.lineTo(HXV, HYV); }
  for (let n = 11; n >= 0; n--) { pt(n / 12, -1); x.lineTo(HXV, HYV); }
  x.closePath(); x.fill();
  x.strokeStyle = 'rgba(255,128,128,.6)'; x.lineWidth = 1.7; x.lineCap = 'round'; x.beginPath(); // the hat's own highlight, along the bend
  for (let n = 1; n <= 7; n++) { pt(n / 10, 0.52); x[n > 1 ? 'lineTo' : 'moveTo'](HXV, HYV); } x.stroke();
  x.fillStyle = '#fff7ef'; x.beginPath(); x.roundRect(-13.4, -3.7, 26.8, 7.4, 3.7); x.fill(); // the thick, fluffy band
  for (let n = 0; n < 7; n++) { x.beginPath(); x.arc(-11.4 + n * 3.8, -3.2 + (n & 1) * 0.5, 2.5, 0, TAU); x.arc(-11.4 + n * 3.8, 3.2 - (n & 1) * 0.5, 2.5, 0, TAU); x.fill(); }
  x.fillStyle = 'rgba(205,140,140,.3)'; x.beginPath(); x.roundRect(-12, 0.8, 24, 2.4, 1.2); x.fill();
  x.fillStyle = '#ecd0ca'; x.beginPath(); x.arc(tx + 0.5, ty + 0.9, 5.7, 0, TAU); x.fill(); // pom-pom
  x.fillStyle = '#fffaf6'; x.beginPath(); for (let n = 0; n < 6; n++) { const a = n * 1.047 + 0.4; x.moveTo(tx + Math.cos(a) * 3.3 + 2.5, ty + Math.sin(a) * 3.3); x.arc(tx + Math.cos(a) * 3.3, ty + Math.sin(a) * 3.3, 2.5, 0, TAU); } x.moveTo(tx + 4.4, ty); x.arc(tx, ty, 4.4, 0, TAU); x.fill();
}
function drawMascot(x, ix, iy, S) {
  const m = mas, vy = S[4], gr = S[5] === 1, s = Math.sin(m.phase), c = Math.cos(m.phase), wl = m.wl;
  const stretch = vy > 0 ? 0.1 * clamp(vy / 560, 0, 1) : 0.06 * clamp(-vy / 900, 0, 1);
  const lf = m.lf, sy = (1 + stretch) * (1 - clamp(m.sq, -0.3, 0.4)) * (1 + 0.08 * wl) * (1 - 0.1 * lf), sx0 = clamp(1 / sy, 0.8, 1.32);
  // a wall on the right: he is squeezed flat so that his right side ends exactly at the wall, never inside it
  const R = Math.max(27.7, 22.6 - Math.sin(m.aF) * ARM_L + 4.1), sx = Math.max(Math.min(sx0, MLIM / R), sx0 * 0.6), shift = Math.max(0, R * sx - MLIM); // R: how far he reaches to the right
  x.save(); x.translate(ix - shift, -iy); x.rotate(m.lean * (1 - wl)); x.scale(sx, sy);
  const bob = gr ? -Math.abs(s) * 1.5 : 0; x.translate(0, bob);
  const sil = new Path2D(BODYP); // body, legs and arms are ONE silhouette: one fill, one gradient, no outline between the parts
  for (let i = 0; i < 2; i++) { // legs: short and plump
    const ph = i ? -1 : 1, lx = i ? 11.2 : -9.2; let ox, oy;
    if (wl > 0.5 || lf > 0.35) { ox = Math.sin(anim * 30 + i * 2) * 2.4; oy = 2 + (1 + Math.sin(anim * 30 + i * 2)) * 1.5; } else if (gr) { ox = c * ph * 3.6; oy = Math.max(0, s * ph) * 4.2; } else if (vy > 0) { ox = ph * 1.2; oy = 2.4 + i * 1.2; } else { ox = ph * 3.4; oy = 1.6; }
    const fy = -oy - bob;
    limb(sil, lx, -13, 6, lx + ox, fy - 5.2, 5.2); sil.moveTo(lx + ox + 8.8, fy - 4.4); sil.ellipse(lx + ox + 1.6, fy - 4.4, 7.2, 4.4, 0, 0, TAU); sil.closePath();
  }
  const arm = [0, 0, 0, 0];
  for (let i = 0; i < 2; i++) { // arms grow out of the sides and hang like sausages, no joint
    const px = i ? 22.6 : -22.6, ang = i ? m.aF : m.aN, L = ARM_L, ex = px - Math.sin(ang) * L, ey = -31 + Math.cos(ang) * L;
    limb(sil, px, -31, 5.1, ex, ey, 4.1); arm[2 * i] = (px * 2 + ex) / 3; arm[2 * i + 1] = (-31 * 2 + ey) / 3;
  }
  x.lineJoin = 'round'; x.strokeStyle = rimG; x.lineWidth = 1.8; x.stroke(sil); // thin warm rim light, outside the silhouette: strongest on the moon side
  x.fillStyle = mg; x.fill(sil);
  x.save(); x.clip(sil);
  x.fillStyle = lightG; x.fillRect(-45, -60, 90, 62); x.fillStyle = sideG; x.fillRect(0, -60, 45, 62); // light bounced up from the ground, and light from the moon
  x.restore();
  x.lineCap = 'round'; x.strokeStyle = 'rgba(255,218,208,.92)'; x.lineWidth = 3.8; x.beginPath(); x.moveTo(-20.6, -28.5); x.quadraticCurveTo(-19.6, -43, -10.5, -49.6); x.stroke(); // the picture's highlight arc
  x.fillStyle = 'rgba(255,218,208,.9)'; x.beginPath(); x.arc(-21.2, -21, 2, 0, TAU); x.fill();
  x.strokeStyle = 'rgba(255,150,134,.17)'; x.lineWidth = 2.8; x.beginPath(); x.moveTo(-13, -10.4); x.quadraticCurveTo(0, -7.2, 14, -11.2); x.stroke(); // soft light along the bottom
  x.fillStyle = 'rgba(255,214,204,.5)'; x.beginPath(); for (let i = 0; i < 2; i++) { x.moveTo(arm[2 * i] - 1 + 0.9, arm[2 * i + 1]); x.ellipse(arm[2 * i] - 1.2, arm[2 * i + 1], 0.9, 2.4, 0, 0, TAU); } x.fill();
  // face: three quarters, turned to the right
  const fx = 4.4 + 3.4 * wl, bl = m.blinkT >= 0 ? Math.sin(m.blinkT / 0.13 * PI) : 0, ey = -37.4 + m.gy * 0.7, ex = m.gx * 0.8 + 2.4 * wl, er = 1 + 0.5 * wl;
  x.fillStyle = '#12030a';
  for (let i = 0; i < 2; i++) {
    const cx = fx + (i ? 9.4 : -9) + ex, ry = 2.8 * er * (1 - 0.9 * bl);
    x.beginPath(); x.ellipse(cx, ey, 2.4 * er - (i ? 0 : 0.15), ry, 0, 0, TAU); x.fill();
    if (bl < 0.5) { x.fillStyle = '#fff'; x.beginPath(); x.arc(cx - 0.8, ey - 1.05 * er, 0.95 * er, 0, TAU); x.fill(); x.globalAlpha = 0.6; x.beginPath(); x.arc(cx + 0.85, ey + 0.9 * er, 0.45, 0, TAU); x.fill(); x.globalAlpha = 1; x.fillStyle = '#12030a'; }
  }
  const mx = fx + 0.5 + ex * 0.6, my = -31.2 + m.gy * 0.4;
  if (m.happy > 0) {
    x.fillStyle = '#2a010b'; x.beginPath(); x.moveTo(mx - 4, my - 1); x.quadraticCurveTo(mx, my + 0.3, mx + 4, my - 1); x.quadraticCurveTo(mx + 3.1, my + 4.6, mx, my + 4.6); x.quadraticCurveTo(mx - 3.1, my + 4.6, mx - 4, my - 1); x.fill();
    x.fillStyle = '#ff6f78'; x.beginPath(); x.ellipse(mx, my + 3.5, 1.9, 1, 0, 0, TAU); x.fill();
  } else if (wl > 0.3) { x.fillStyle = '#2a010b'; x.beginPath(); x.ellipse(mx, my + 1.2, 2.3, 3, 0, 0, TAU); x.fill(); }
  else if (!gr && vy < -80) { x.fillStyle = '#2a010b'; x.beginPath(); x.ellipse(mx, my + 0.8, 2.1, 2.8, 0, 0, TAU); x.fill(); }
  else { x.strokeStyle = '#3a0211'; x.lineWidth = 1.5; x.lineCap = 'round'; x.beginPath(); x.moveTo(mx - 3.3, my); x.lineTo(mx + 3.3, my); x.stroke(); }
  if (HAT) { x.save(); x.translate(3.2, -53.4); x.rotate(0.3); drawHat(x, HAT_TIP[0] + m.hx, HAT_TIP[1] + m.hy); x.restore(); }
  x.restore();
}
const ell = (p, l) => { for (const [a, b, c, d] of l) { p.moveTo(a + c, b); p.ellipse(a, b, c, d, 0, 0, TAU); } return p; };
const BH = [26, 20, 22, 38], K = '#0b0206'; // BH: the touch boxes' heights (rules)
const MOS = ell(new Path2D(), [[-40, -42, 11, 10], [-16, -46, 19, 14], [6, -42, 16, 11], [30, -38, 25, 21]]), MOS_BELLY = ell(new Path2D(), [[30, -37, 19.5, 16.5]]);
const FLEA = ell(new Path2D('M-24-50L-46-45L-26-41zM15-56L26-60L19-48zM20-42L31-43L22-31zM19-28L30-24L18-17z'), [[0, -34, 19, 30], [-13, -58, 12, 11]]), TICK = ell(new Path2D(), [[8, -54, 80, 46]]), TICK_HEAD = ell(new Path2D(), [[-70, -22, 13, 11]]);
const eye = (x, cx, cy, r) => { x.fillStyle = '#ffe9d6'; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); x.fillStyle = K; x.beginPath(); x.arc(cx - r * 0.27, cy + r * 0.1, r * 0.46, 0, TAU); x.fill(); };
const BUGS = [ // design units (0.38 world), feet at 0, facing left
  (x, t, ph) => { // beetle: a dome with a wing line and a gloss, legs that walk
    const w = t * 9 + ph, bob = Math.abs(Math.sin(w)) * 2.4; x.translate(0, -bob);
    x.strokeStyle = K; x.lineWidth = 9; x.lineCap = 'round'; x.beginPath();
    const legs = [[-44, -14, -66, 0], [-20, -8, -28, 6], [20, -8, 28, 6], [44, -14, 66, 0]];
    for (let i = 0; i < 4; i++) { const [a, b, c, d] = legs[i], p = w + (i === 0 || i === 3 ? 0 : PI); x.moveTo(a, b); x.lineTo(c + Math.sin(p) * 7, d - Math.max(0, Math.cos(p)) * 8 + bob); }
    const sw = Math.sin(t * 3.4 + ph) * 7, sw2 = Math.sin(t * 3.4 + ph + 1.7) * 7;
    x.moveTo(-26, -74); x.quadraticCurveTo(-36 + sw * 0.5, -100, -58 + sw, -104 + Math.abs(sw) * 0.4); x.moveTo(-6, -80); x.quadraticCurveTo(-4 + sw2 * 0.4, -108, 18 + sw2, -116 + Math.abs(sw2) * 0.3);
    x.stroke();
    x.fillStyle = K; x.fill(BUG_BODY);
    x.lineWidth = 5; x.strokeStyle = '#5a1226'; x.stroke(BUG_WING);
    x.strokeStyle = 'rgba(255,106,85,.75)'; x.stroke(BUG_GLOSS);
    eye(x, -34, -34, 11);
  },
  (x, t, ph) => { // mosquito: long legs hanging, pale wings, thin snout, a belly full of blood
    const w = t * 3 + ph, s = Math.sin(w);
    x.lineCap = x.lineJoin = 'round'; x.strokeStyle = K; x.lineWidth = 3.4; x.beginPath();
    for (let i = 0; i < 3; i++) { const a = -26 + i * 14, q = Math.sin(w + i * 1.7) * 4, o = (i - 1) * 7; x.moveTo(a, -42); x.lineTo(a - 12 + o + q * 0.5, -24); x.lineTo(a - 4 + o + q, -4); }
    x.stroke(); x.translate(0, -6); x.beginPath(); x.moveTo(-50, -40); x.quadraticCurveTo(-72, -42, -92, -26 + s * 1.5); x.stroke();
    for (let i = 0; i < 2; i++) { x.save(); x.translate(-14 + i * 6, -56); x.rotate(-1.05 - i * 0.55 + Math.sin(t * 60 + i * 2) * 0.4); x.beginPath(); x.ellipse(30, 0, 32, 8.5, 0, 0, TAU); x.fillStyle = 'rgba(255,226,214,.42)'; x.fill(); x.strokeStyle = 'rgba(255,210,196,.65)'; x.lineWidth = 1.6; x.stroke(); x.restore(); }
    x.fillStyle = K; x.fill(MOS); x.globalAlpha = 0.5 + 0.15 * s; x.drawImage(spr.glow.c, -25, -86, 100, 100); x.globalAlpha = 1;
    x.fillStyle = bellyG; x.fill(MOS_BELLY); x.strokeStyle = 'rgba(255,226,208,.85)'; x.lineWidth = 3.4; x.beginPath(); x.arc(30, -37, 13.5, 3.6, 4.6); x.stroke();
    eye(x, -43, -44, 7.5);
  },
  (x, t, ph, c) => { // flea: tall, narrow, big folded hind legs; squashes before the hop, stretches in the air
    const w = (c - 0.4) / 0.8, q = c < 0.4 ? clamp((c - 0.27) / 0.13, 0, 1) : 0, a = c < 0.4 ? 0 : Math.abs(1 - 2 * w);
    x.scale(1 + 0.3 * q - 0.16 * a, 1 - 0.3 * q + 0.2 * a);
    const kx = 46 + 4 * a - 8 * q, ky = -42 + 26 * a + 6 * q, fx = 52 + 8 * a - 10 * q, fy = -5 - 12 * a; // the hind leg: thigh, shin, foot
    x.fillStyle = K; x.beginPath(); limb(x, 9, -20, 13, kx, ky, 6.5); limb(x, kx, ky, 5.5, fx, fy, 4.2); limb(x, fx, fy, 4.2, fx - 17, fy + 1.5, 3.4); x.fill();
    x.strokeStyle = K; x.lineCap = x.lineJoin = 'round'; x.lineWidth = 4; x.beginPath(); x.moveTo(-12, -14); x.lineTo(-24, -6 - 10 * a); x.lineTo(-32, -2 - 12 * a); x.moveTo(-2, -10); x.lineTo(-8, -3 - 8 * a);
    x.moveTo(-18, -64); x.quadraticCurveTo(-26, -76, -38, -74); x.moveTo(-10, -66); x.quadraticCurveTo(-12, -80, -24, -84); x.stroke();
    x.fillStyle = K; x.fill(FLEA); x.lineWidth = 4; x.strokeStyle = '#5a1226'; x.beginPath(); x.moveTo(15, -48); x.quadraticCurveTo(22, -30, 8, -8); x.stroke();
    x.strokeStyle = 'rgba(255,106,85,.75)'; x.beginPath(); x.moveTo(4, -62); x.quadraticCurveTo(14, -58, 16, -50); x.stroke();
    eye(x, -15, -59, 8.5);
  },
  (x, t, ph) => { // tick: a big shiny dark red sac, a tiny head, short legs; the belly wobbles
    const w = Math.sin(t * 5 + ph) * 0.045;
    x.strokeStyle = K; x.lineWidth = 11; x.lineCap = 'round'; x.beginPath();
    for (let i = 0; i < 4; i++) { const a = -46 + i * 30, q = Math.sin(t * 7 + i * 1.9 + ph) * 3, o = i < 2 ? -10 : 10; x.moveTo(a, -16); x.lineTo(a + o * 0.6, -9); x.lineTo(a + o + q, -2); }
    x.stroke(); x.lineWidth = 4; x.beginPath(); x.moveTo(-78, -18); x.lineTo(-90, -11); x.stroke(); x.fillStyle = K; x.fill(TICK_HEAD);
    x.translate(8, -8); x.scale(1 + w, 1 - w); x.translate(-8, 8);
    x.fillStyle = tickG; x.fill(TICK); x.lineWidth = 4; x.strokeStyle = '#12030a'; x.stroke(TICK);
    x.strokeStyle = 'rgba(255,170,150,.8)'; x.lineWidth = 6; x.beginPath(); x.ellipse(8, -54, 66, 37, 0, 3.7, 4.55); x.stroke();
    x.fillStyle = 'rgba(255,226,214,.9)'; x.beginPath(); x.ellipse(-40, -80, 7, 4, -0.6, 0, TAU); x.fill();
    eye(x, -73, -24, 6);
  },
];
function drawBug(x, k, bx, y, dir, t, sx, sy, rot, ph, c) { // y: feet; c: flea clock
  x.save(); x.translate(bx, -y + 1.4); if (rot) x.rotate(rot); x.scale(0.38 * (dir > 0 ? -1 : 1) * sx, 0.38 * sy);
  BUGS[k](x, t, ph, c); x.restore();
}

// ---------------------------------------------------------------- drawing
let W = 390, needRender = true;
const LN = (r => Array.from({ length: 14 }, () => [r(), 0.8 + r() * 0.9, r()]))(rng(7)); // the speed lines: height, speed, place
const PX0 = new Float32Array(12), PX1 = new Float32Array(12), PT = new Float32Array(12);
function render(alpha, dt) {
  const { dpr, H } = V; W = V.W;
  const ix = li(prev[2], S[2], alpha), iy = li(prev[3], S[3], alpha), status = S[1], dY = iy + li(yoP, yo, alpha); // dY: where he is drawn (a low ledge is climbed, not jumped)
  V.vw += (clamp(360 + (S[6] - 180) * 135 / 240, 360, 495) - V.vw) * (1 - Math.exp(-dt * 0.6));
  const sc = V.scale = Math.min(W / V.vw, H / 400), ps = sc / 3;
  V.camY += (clamp(dY * 0.5, 0, 90) - V.camY) * (1 - Math.exp(-dt * 3));
  const camY = V.camY, px = V.px, baseY = V.baseY;
  const shx = shake > 0.05 ? (Math.random() - 0.5) * 2 * shake : 0, shy = shake > 0.05 ? (Math.random() - 0.5) * 2 * shake : 0;
  g.setTransform(dpr, 0, 0, dpr, shx * dpr, shy * dpr);
  if (skyG.ok) g.drawImage(skyG, -12, -12, W + 24, H + 24); else { g.fillStyle = '#5a0a22'; g.fillRect(0, 0, W, H); } // (no sky canvas: a flat colour, so the frame is still cleared)
  // moon with halo: almost still
  const mxp = W * (W > V.H ? 0.73 : 0.648) - ix * 0.0006 * sc, myp = baseY - (W > V.H ? 460 : 500) * ps + camY * sc * 0.01;
  g.drawImage(moon.halo.c, mxp - 620 * ps, myp - 620 * ps, 1240 * ps, 1240 * ps);
  g.drawImage(moon.disc.c, mxp - 320 * ps, myp - 320 * ps, 640 * ps, 640 * ps);
  const tileAt = (L, drift) => {
    const sw = L.c.width / L.d * ps, stride = WP * ps, y = baseY + (L.top - PG) * ps + camY * sc * L.f + (drift ? Math.sin(anim * 0.45 + drift * 2) * 6 : 0);
    let x0 = -((ix * L.f * sc) % stride); if (x0 > 0) x0 -= stride;
    for (let x = x0; x < W + 1; x += stride) g.drawImage(L.c, x, y, sw, L.c.height / L.d * ps);
  };
  tileAt(layers[0]); tileAt(layers[1]); tileAt(layers[2]); tileAt(layers[3]);
  const dr = RM ? 0 : 1;
  tileAt(layers.motes[0], dr * 1); tileAt(layers.motes[1], dr * 2.6);
  if (!RM && S[6] > 250) { // thin faint speed lines, more with speed
    const a = clamp((S[6] - 250) / 150, 0, 1), len = 40 + 70 * a, span = W + 2 * len; g.strokeStyle = '#ffd9c9'; g.lineWidth = 1.2; g.lineCap = 'round';
    for (let j = 0; j < LN.length; j++) {
      const n = clamp(a * LN.length - j, 0, 1); if (!n) break; const q = LN[j], x0 = W + len - ((ix * q[1] * sc + q[2] * span) % span), y = baseY * (0.3 + 0.62 * q[0]);
      g.globalAlpha = 0.17 * n; g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + len, y); g.stroke();
    }
    g.globalAlpha = 1;
  }
  // the level, in world units (x right, y drawn as -y)
  g.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * (px - ix * sc + shx), dpr * (baseY + camY * sc + shy));
  const vl = ix - (px + 60) / sc, vr = ix + (W - px + 60) / sc, vb = (H - baseY) / sc - camY + 10;
  let under = NaN, n = 0; MLIM = 99;
  for (let i = 0; i < 12; i++) { // the visible pillars, left to right (the order of the records means nothing)
    const p = 32 + 8 * i, x0 = li(prev[p], S[p], alpha), x1 = li(prev[p + 1], S[p + 1], alpha);
    if (x1 - x0 < 1) continue;
    const lim = S[p + 2] - (kind ? STEP_UP - 2 : 0); // below this he would hit the side (after running off an edge: below the top itself)
    if (x0 > ix - 20 && iy < lim) { const w = clamp((lim - iy) / (kind ? 8 : 2), 0, 1); MLIM = Math.min(MLIM, x0 - ix + (1 - w) * 80); }
    if (x1 < vl || x0 > vr) continue;
    let k = n++; while (k > 0 && PX0[k - 1] > x0) { PX0[k] = PX0[k - 1]; PX1[k] = PX1[k - 1]; PT[k] = PT[k - 1]; k--; } PX0[k] = x0; PX1[k] = x1; PT[k] = S[p + 2];
  }
  for (let k = 0; k + 1 < n; k++) { // the gap between two pillars is a drop: dark at once, darker further down
    const a = PX1[k] - 1.5, b = PX0[k + 1] + 1.5; if (b - a < 4) continue;
    const t = Math.min(PT[k], PT[k + 1]); g.translate(0, -t); g.fillStyle = gapG; g.fillRect(a, 0, b - a, vb + t); g.translate(0, t);
  }
  for (let i = 0; i < 12; i++) {
    const p = 32 + 8 * i, x0 = li(prev[p], S[p], alpha), x1 = li(prev[p + 1], S[p + 1], alpha), top = S[p + 2];
    if (x1 < vl || x0 > vr) continue;
    if (ix + 14 > x0 && ix - 14 < x1 && top <= iy + 1 && !(top < under)) under = top;
    const a = Math.max(x0, vl - 20);
    g.translate(0, -top); g.fillStyle = bodyG; g.beginPath(); g.moveTo(a, vb + top); g.lineTo(a, 3 + 11 * (x0 > vl - 20)); // body, rounded shoulders
    if (x0 > vl - 20) g.arcTo(a, 3, a + 11, 3, 11);
    g.arcTo(x1, 3, x1, 14, 11); g.lineTo(x1, vb + top); g.fill();
    g.fillStyle = bleedG; g.fillRect(a, 12, x1 - a, 34);
    g.fillStyle = edgeLG; g.fillRect(x1 - 2.2, 11, 2.2, vb + top); if (x0 > vl - 20) g.fillRect(x0, 11, 2.2, vb + top); // a faint light on the inner edges
    g.translate(0, top);
    if (x1 - x0 > 900) drawStartCap(x0, x1, top, vl, vr);
    else {
      const k = caps[i], rw = Math.round(x1 - x0);
      if (capReady(i, rw) && k.c) { g.drawImage(k.c, x0 - CM, -top - CM, k.c.width / k.d, k.c.height / k.d); for (const q of GR) if (q.i === i && Math.abs(q.w - (x1 - x0)) < 1.5) drawGrow(q, x0, top); }
      else { g.fillStyle = '#e8263c'; g.beginPath(); g.roundRect(x0, -top, x1 - x0, CT, CR); g.fill(); } // not built yet (a frame or two after a restart)
    }
  }
  if (WALL.has) for (let i = 0; i < 12; i++) { // the wet streak the wall hit left on the pillar's side
    const p = 32 + 8 * i; if (Math.abs(S[p] - WALL.x) > 0.5) continue;
    const xw = WALL.x + 2.6, a = -Math.min(WALL.y0, S[p + 2] - 4), b = -WALL.y1;
    g.fillStyle = '#e0102f'; g.beginPath(); limb(g, xw, a, 3.9, xw, Math.max(b, a + 0.1), 2.5); g.fill();
    g.fillStyle = 'rgba(255,150,140,.5)'; g.fillRect(xw - 2, a + 1, 1.1, Math.max(0, b - a - 4));
  }
  if (hintOn) { // the hint sits on the black below the drips of the ground he stands on, wherever the camera has put that
    if (under === under) lastUnder = under;
    const ty = baseY + (camY - lastUnder + 70) * sc; hintY = hintY ? hintY + (ty - hintY) * (1 - Math.exp(-dt * 8)) : ty;
    if (Math.abs(hintY - hintSet) > 0.4) { hintSet = hintY; el.hint.style.setProperty('--hty', hintY.toFixed(1) + 'px'); }
  }
  // items, bugs
  const ia = phase === 'dead' ? clamp(1 - (performance.now() - deadAt) / 280, 0, 1) : 1; // behind the end screen there are no items to shine through
  if (ia > 0) for (let j = 0; j < 48; j++) {
    const q = 128 + 3 * j;
    if (S[q + 2] !== 1) continue;
    const x = li(prev[q], S[q], alpha), y = li(prev[q + 1], S[q + 1], alpha);
    if (x < vl || x > vr) continue;
    put(g, spr.token, x, -(y + Math.sin(anim * 3.2 + j * 1.7) * 2.4), ia);
  }
  for (let i = 0; i < 12; i++) {
    const p = 32 + 8 * i; if (S[p + 3] !== 1) continue;
    const bx = li(prev[p + 4], S[p + 4], alpha); if (bx < vl - 30 || bx > vr + 30) continue;
    const k = S[272 + i], by = li(prev[284 + i], S[284 + i], alpha), c = (S[296 + i] + alpha * STEP) % 1.2;
    if (k === 1 || (k === 2 && by > 1)) { const f = 1 - by / 140; g.globalAlpha = 0.8 * f; g.drawImage(spr.shadow.c, bx - 24 * f, -S[p + 2] - 0.5 - 6.4 * f, 48 * f, 12.8 * f); g.globalAlpha = 1; } // the shadow tells the height
    drawBug(g, k, bx, S[p + 2] + by, S[p + 5], anim, 1, 1, 0, i * 1.3, c);
  }
  for (const b of BF) if (b.on) { const q = b.t < 0.14 ? b.t / 0.14 : 1; drawBug(g, b.k, b.x, b.y, b.dir, anim, 1 + 0.3 * q, 1 - 0.76 * q, b.rot, 0, b.c); }
  drawFx(g, false);
  // the mascot
  if (status !== 2) {
    if (under === under) put(g, spr.shadow, ix + 2, -under - 0.5, (1 - clamp((iy - under) / 60, 0, 1)) * 0.9);
    put(g, spr.glow, ix, -(dY + 26), 1);
    drawTrail(g, ix, dY, S[5] === 1, dt);
    drawMascot(g, ix, dY, S);
  }
  if (hatObj.on) { g.save(); g.translate(hatObj.x, -hatObj.y); g.rotate(hatObj.rot); drawHat(g, HAT_TIP[0], HAT_TIP[1] + (hatObj.rest ? 0 : -4 + Math.sin(hatObj.t * 9) * 3)); g.restore(); }
  drawFx(g, true);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function drawStartCap(x0, x1, top, vl, vr) { // pieces fixed to the world, then an end piece
  const P = spr.pieces; if (!P) { g.fillStyle = '#e8263c'; g.beginPath(); g.roundRect(Math.max(x0, vl - 20), -top, Math.min(x1, vr + 20) - Math.max(x0, vl - 20), CT, CR); g.fill(); return; }
  const d = P.d, y = -top - CM, hh = P.strip.height / d, e = x1 - EW;
  const from = Math.max(x0, vl - PW), k0 = Math.floor(from / PW), k1 = Math.floor(e / PW);
  for (let k = k0; k < k1; k++) {
    const id = (((k * 2654435761) >>> 0) >>> 13) % NV, sx = (id * P.cell + PAD - 0.3) * d;
    g.drawImage(P.strip, sx, 0, (PW + 0.6) * d, P.strip.height, k * PW - 0.3, y, PW + 0.6, hh);
  }
  const fx = k1 * PW; // flat filler up to the end piece
  if (e > fx) g.drawImage(P.strip, PAD * d, 0, (e - fx + 0.6) * d, P.strip.height, fx - 0.3, y, e - fx + 0.6, hh);
  g.drawImage(P.end, e - CM, y, P.end.width / d, P.end.height / d);
}

// ---------------------------------------------------------------- the game loop
let lastRunX = 0, wasm = null, phase = 'wait', curSeed = 1, best = +store.get('drip.best') || 0, deadAt = 0, endTimer = 0, lastScore = -1, acc = 0, last = 0, held = 0, pend = 0, suppress = false, streakAt = 0;
const ptrs = new Set(), keys = new Set();
const isHeld = () => ptrs.size + keys.size > 0;

function resetFx() {
  np = 0; tc = 0; th = 0; GR.length = 0; WALL.on = WALL.has = false; hatObj.on = false; for (const b of BF) b.on = false; tLen = 20; yo = yoP = 0; MLIM = 99; kind = false;
  Object.assign(mas, { sq: 0, sqv: 0, hx: 0, hy: 0, hvx: 0, hvy: 0, happy: 0, aN: 0.3, aF: -0.3, lean: 0.06, wl: 0, lf: 0 }); shake = 0; V.camY = 0; V.vw = 360; streak = 0; khAt = lvl = 0; seen.fill(1e9); el.fast.getAnimations?.().forEach(a => a.cancel());
}
let h2on = false, hintOn = true, hintY = 0, hintSet = -9, lastUnder = 0;
function setHint(t) { h2on = t === HOLD; hintOn = !!t; if (t) hintY = 0; if (t) el.hintText.textContent = t; el.hint.classList.toggle('off', !t); }
function setScore(n) { if (n !== lastScore) { lastScore = n; el.score.textContent = fmt(n); } }
function showBest() { el.best.textContent = best > 0 ? 'best ' + fmt(best) : ''; }
function start(seed, wait) {
  clearTimeout(endTimer); clearTimeout(cardT); card = null; cardN++; curSeed = seed >>> 0; wasm.init(curSeed, wait); S = wasm.S(); prev.set(S); resetFx();
  phase = wait ? 'wait' : 'run'; acc = 0; pend = 0; lastRunX = S[2]; lastScore = -1; setScore(0); showBest();
  document.body.classList.remove('dead'); document.body.classList.toggle('wait', !!wait); el.end.classList.remove('on'); el.end.setAttribute('aria-hidden', 'true');
  h2.shown = false; setHint(wait ? 'tap to jump' : ''); needRender = true;
}
const newSeed = () => { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch { return (Math.random() * 4294967296) >>> 0; } };
function die() {
  try { keepMoment(); } catch { moment = null; } el.fast.getAnimations?.().forEach(a => a.cancel()); phase = 'dead'; deadAt = performance.now(); document.body.classList.add('dead'); setHint('');
  const sc = Math.floor(S[9]), isNew = sc > best && sc > 0;
  const prevBest = best; if (sc > best) { best = sc; store.set('drip.best', String(best)); } if (moment) Object.assign(moment, { sc, isNew });
  endTimer = setTimeout(() => {
    el.endScore.textContent = fmt(sc);
    const n = fmt(sc).length - (fmt(sc).match(/,/g) || []).length * 0.55;
    el.endScore.style.setProperty('--n', Math.max(n, 3)); el.endScore.style.fontSize = Math.min(260, V.H * 0.2, V.W * 0.88 / (0.62 * Math.max(n, 3.6))) + 'px';
    el.endBest.textContent = isNew ? 'new best' : 'best ' + fmt(prevBest); el.endBest.classList.toggle('new', isNew);
    el.shareText.textContent = 'share'; el.end.classList.add('on'); el.end.setAttribute('aria-hidden', 'false'); clearTimeout(copiedT); cardT = setTimeout(() => makeCard().catch(() => {}), 1000);
  }, 350);
  const x = S[2], y = S[3] + 22;
  for (let i = 0, n = few(32); i < n; i++) { const a = Math.random() * TAU, sp = rnd(110, 520) * (i < 8 ? 0.55 : 1); spawn(D_DROP, x + rnd(-7, 7), y + rnd(-9, 9), Math.cos(a) * sp, Math.abs(Math.sin(a)) * sp * 0.8 + 110, rnd(1.7, 2.6), i < 8 ? rnd(5.5, 8.5) : rnd(2.6, 6.2), 0, 1500, 2); }
  for (let i = 0, n = few(10); i < n; i++) { const a = Math.random() * TAU, sp = rnd(60, 220); spawn(D_DOT, x, y, Math.cos(a) * sp, Math.sin(a) * sp + 60, rnd(0.4, 0.8), rnd(1.2, 2.6), 0, 900); }
  spawn(D_RING, x, y, 0, 0, 0.5, 52, 3); spawn(D_RING, x, y, 0, 0, 0.34, 30, 4); spawn(D_FLASH, x, y, 0, 0, 0.32, 48);
  if (HAT) Object.assign(hatObj, { on: true, x: x + 2, y: S[3] + 56, vx: rnd(10, 40), vy: 150, rot: 0.3, vr: 0, t: 0, rest: false });
  shake = RM ? 0 : 6; sfx.burst();
}
const pulse = () => el.score.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 240, easing: 'ease-out' });
function plusText(x, y, k) { // k 0..3: "+5" .. "+20"
  if (!spr.plus[k] && document.fonts?.check?.('800 16px Geist')) spr.plus[k] = plusSprite(spr.capD * 1.15, 5 * (k + 1));
  spawn(D_TEXT, x, y, 0, RM ? 0 : 42, 0.55, 1, k, 0);
}
function onEvents(ev) {
  const x = S[2], y = S[3];
  if (S[5] === 1) kind = false; if (ev & 9) kind = true;
  if (ev & 1) { sfx.jump(); if (!RM || Math.random() < 0.5) for (let i = 0; i < few(4); i++) spawn(D_DROP, x + rnd(-8, 8), y + 2, rnd(-60, 60), rnd(40, 110), rnd(0.35, 0.55), rnd(1.1, 2.1), 0, 800, 1); mas.sq = -0.1; mas.sqv = 0; }
  if (ev & 2) {
    const fs = -prev[4], st = clamp((fs - 150) / 600, 0, 1);
    mas.sq = 0.05 + 0.16 * st; mas.sqv = 0; mas.hvy += 35 + 130 * st; tLen = Math.min(tLen, 26);
    if (st > 0.05) {
      for (let i = 0, n = few(5 + Math.round(11 * st)); i < n; i++) { const a = (i & 1 ? 1 : -1) * rnd(0.12, 0.95), sp = rnd(90, 150 + 250 * st); spawn(D_DROP, x + (a > 0 ? 8 : -8) + rnd(-5, 5), y + 1, Math.cos(a) * sp * 1.15, Math.abs(Math.sin(a)) * sp * 0.9 + 30, rnd(0.5, 0.8), rnd(1.4, 2.4 + 2.4 * st), 0, 1100, 1); }
      for (let i = 0; i < few(3); i++) spawn(D_STAIN, x + rnd(-14, 14), y, 0, 0, rnd(0.6, 1), rnd(1.2, 2.4), 0);
    }
    if (st > 0.55) shake = Math.max(shake, RM ? 0 : 1.2 + 2.2 * st);
    sfx.land(st);
  }
  if (ev & 4) for (let j = 0; j < 48; j++) {
    const q = 128 + 3 * j; if (prev[q + 2] !== 1 || S[q + 2] !== 2) continue;
    const ix = S[q], iy = S[q + 1], now = performance.now();
    streak = now - streakAt < 1500 ? streak + 1 : 0; streakAt = now; sfx.collect(streak);
    spawn(D_RING, ix, iy, 0, 0, 0.42, 26, 4); spawn(D_FLASH, ix, iy, 0, 0, 0.26, 22);
    plusText(ix, Math.max(iy + 14, S[3] + 66), 0); // rises from the item, clear of his face
    for (let i = 0, n = few(4); i < n; i++) { const a = Math.random() * TAU; spawn(D_SPARK, ix + Math.cos(a) * 12, iy + Math.sin(a) * 12, Math.cos(a) * 110, Math.sin(a) * 110, rnd(0.3, 0.44), rnd(3, 4.6), 4); }
    pulse();
  }
  if (ev & 8) for (let i = 0; i < 12; i++) {
    const p = 32 + 8 * i; if (prev[p + 3] !== 1 || S[p + 3] !== 2) continue;
    const bx = S[p + 4], top = S[p + 2], k = S[272 + i], by = top + S[284 + i], cy = by + BH[k] * 0.35, big = k === 3 ? 3 : 1; tc = 0; tLen = Math.min(tLen, 24); mas.happy = 0.45; // the bounce cuts the ribbon, so it cannot fold into a V
    sfx.pop(k); shake = Math.max(shake, RM ? 0 : big > 1 ? 3 : 1.2);
    const b = BF.find(q => !q.on) || BF[0]; Object.assign(b, { on: true, x: bx, y: by, vx: S[p + 5] * 40 + rnd(-30, 30), vy: 140, rot: 0, vr: S[p + 5] * rnd(2, 5), t: 0, dir: S[p + 5], k, c: S[296 + i] % 1.2 });
    spawn(D_RING, bx, cy + 2, 0, 0, 0.35, 30 * big ** 0.5, 3); if (big > 1) spawn(D_RING, bx, cy + 2, 0, 0, 0.25, 22, 4);
    for (let n = few(8 * big), j = 0; j < n; j++) { const a = rnd(0.2, PI - 0.2), sp = rnd(90, 300); spawn(D_BIT, bx, cy, Math.cos(a) * sp, Math.sin(a) * sp, rnd(0.55, 0.9), rnd(1.4, 2.8), 2, 1100, 1, rnd(-12, 12)); }
    for (let n = few(7 * big), j = 0; j < n; j++) { const a = rnd(0.2, PI - 0.2), sp = rnd(90, 280 + 60 * big); spawn(D_DROP, bx, cy, Math.cos(a) * sp, Math.sin(a) * sp, rnd(0.5, 0.8 + 0.1 * big), rnd(1.8, 3.6 + big * 0.3), 0, 1100, 1); }
    if (big > 1) for (let j = 0; j < few(4); j++) spawn(D_STAIN, bx + rnd(-30, 30), top, 0, 0, rnd(0.7, 1.1), rnd(2, 3.4), 0);
    plusText(bx, Math.max(by + BH[k] + 14, S[3] + 66), k); pulse();
  }
  if (ev & 16) die();
}
const LIFT_KEEP = Math.exp(-STEP / 0.03); // the lift is gone after about 90 ms
const KH = ['', 'mosquito: stay low', 'flea: jump high', 'tick: land on it'], told = [1, 0, 0, 0], seen = new Float64Array(12), fc = new Float32Array(12); let khAt = 0, lvl = 0, wAt = 0, hAt = 0; // wAt, hAt: the whine and the hop wait before they play again; told: kinds announced in this visit; seen: pillar (x0) of the bug last in view; fc: flea clocks; khAt: when the kind hint went up; lvl: "faster!" shown this run
function watch(ix) { // bugs coming into view: kind hint (once per kind), mosquito whine, flea hop
  const vl = ix - V.px / V.scale - 30, vr = ix + (W - V.px) / V.scale + 20, now = performance.now();
  for (let i = 0; i < 12; i++) {
    const p = 32 + 8 * i, k = S[272 + i], c = S[296 + i] % 1.2; if (S[p + 3] !== 1 || S[p + 4] > vr || S[p + 4] < vl) continue;
    if (seen[i] !== S[p]) { seen[i] = S[p]; fc[i] = c; if (k === 1 && now > wAt) { wAt = now + 1200; sfx.whine(); } }
    if (k === 2 && fc[i] < 0.4 && c >= 0.4 && now > hAt) { hAt = now + 250; sfx.hop(); } fc[i] = c;
    if (told[k] === 0 && !h2on && !khAt) { told[k] = 1; khAt = now; setHint(KH[k]); }
  }
  if (khAt && now > khAt + 2500) { khAt = 0; setHint(''); }
}
function pace() { // every 40 above the start speed: "faster!"
  const L = Math.floor((S[6] - 180) / 40); if (L <= lvl || S[1] !== 1) return; lvl = L; sfx.fast();
  el.fast.animate?.(RM ? [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 0 }] : [{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'scale(1)', offset: 0.18 }, { opacity: 0, transform: 'scale(1.2)' }], { duration: 1000, easing: 'ease-out' });
}
const HOLD = 'hold to jump higher', h2 = { shown: false, at: 0, held: 0, learned: false }; // learned: he has held a jump (kept in memory only)
function runSteps(dt) {
  acc += Math.min(dt, 0.1);
  while (acc >= STEP && phase !== 'dead') {
    prev.set(S); yoP = yo;
    const h = suppress ? 0 : isHeld() || pend ? 1 : 0; pend = 0;
    wasm.step(h);
    yo *= LIFT_KEEP; const dy = S[3] - prev[3]; if (S[5] === 1 && S[1] === 1 && dy > 1) yo = Math.max(-STEP_UP - 8, yo - dy); // the rules lift him onto a low ledge in one step: draw him climbing it
    if (S[1] === 1 && phase === 'wait') { phase = 'run'; document.body.classList.remove('wait'); setHint(''); }
    if (phase === 'run' && (S[10] & 1) && !h2.shown && !h2.learned && best < 150 && !khAt) { h2.shown = true; h2.at = performance.now(); setHint(HOLD); } // after the first jump: the second hint
    trailPush(S[2], S[3] + yo);
    onEvents(S[10]);
    acc -= STEP;
  }
  if (phase === 'dead') acc = 0;
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = last ? clamp((now - last) / 1000, 0, 0.1) : 0; last = now;
  if (phase === 'pause') { if (prebuild(S[2])) needRender = true; if (needRender) { render(1, 0); needRender = false; } return; }
  anim += dt; S = wasm.S();
  if (phase !== 'dead') runSteps(dt);
  const alpha = phase === 'dead' ? 1 : clamp(acc / STEP, 0, 1);
  // run effects that need frame time
  const ix = li(prev[2], S[2], alpha), iy = li(prev[3], S[3], alpha);
  mas.lf = clamp(-li(yoP, yo, alpha) / 9, 0, 1);
  if (h2on) { const n = performance.now(); if (isHeld() && n - h2.held >= 200) { h2.learned = true; setHint(''); } else if (n - h2.at > 6000) setHint(''); } // he has held a jump: he knows now
  if (phase === 'run') { watch(ix); pace(); } else if (khAt) khAt = 0;
  updateMascot(dt, S); updateFx(dt, ix, iy); updateBugFall(dt);
  if (shake > 0) shake *= Math.exp(-dt * 11);
  if (phase !== 'dead' && S[5] === 1 && S[1] !== 2 && Math.abs(S[2] - lastRunX) > (RM ? 40 : 13)) { // splashes and dots left on the cap
    lastRunX = S[2]; const top = S[3];
    spawn(D_STAIN, S[2] - 12 - Math.random() * 8, top, 0, 0, rnd(0.5, 0.9), rnd(1.1, 2.6), 0);
    if (!RM && Math.random() < 0.7) spawn(D_DROP, S[2] - 10, top + 1, rnd(-70, -10), rnd(60, 140), rnd(0.3, 0.55), rnd(1.1, 2.3), 0, 900, 1);
  }
  if (hatObj.on && !hatObj.rest) { const h = hatObj; h.t += dt; h.vy = Math.max(h.vy - 900 * dt, -95); h.vx *= 1 - dt * 0.8; h.x += (h.vx + Math.sin(h.t * 5) * 42) * dt; const y0 = h.y; h.y += h.vy * dt; h.rot = 0.3 + Math.sin(h.t * 5 + 1) * 0.55; const t = groundAt(h.x, y0 - 3, h.y - 3); if (t === t) { h.y = t + 3; h.rest = true; h.rot = 0.22; } if (h.y < -500) h.on = false; }
  growDrips(dt, ix); wallCheck(dt); prebuild(ix);
  setScore(Math.floor(S[9]));
  render(alpha, dt);
}
function prebuild(ix) { // the next cap that is missing, the nearest first: at most one per frame, long before it is on screen
  let b = -1, bx = 1e9;
  for (let i = 0; i < 12; i++) { const p = 32 + 8 * i, w = Math.round(S[p + 1] - S[p]); if (w < 1 || w > 900 || capReady(i, w) || S[p + 1] < ix - 300) continue; if (S[p] < bx) { bx = S[p]; b = i; } }
  if (b >= 0) { const p = 32 + 8 * b; buildCap(b, Math.round(S[p + 1] - S[p])); }
  return b >= 0;
}
let dripT = 0;
const GR = []; // drips that are letting go of a drop: { i: pillar, w: its width, cx, tip, rb, t, T, r: time since the drop left }
function growDrips(dt, ix) {
  if (RM) return;
  if ((dripT -= dt) <= 0 && phase !== 'dead' && GR.length < 4) {
    dripT = rnd(0.5, 1.3);
    const i = (Math.random() * 12) | 0, p = 32 + 8 * i, k = caps[i], w = S[p + 1] - S[p];
    if (capReady(i, Math.round(w)) && k.drips.length && S[p + 1] > ix - 200 && S[p] < ix + 600 && w <= 900 && !GR.some(q => q.i === i)) {
      const c = k.drips.filter(d => d.g && d.tip > CT + 12);
      if (c.length) { const d = c[(Math.random() * c.length) | 0]; GR.push({ i, w, cx: d.cx, tip: d.tip, rb: d.rb, t: 0, T: rnd(1.5, 2.6), r: -1 }); }
    }
  }
  for (let n = GR.length - 1; n >= 0; n--) {
    const q = GR[n], p = 32 + 8 * q.i; q.t += dt;
    if (Math.abs(S[p + 1] - S[p] - q.w) > 1.5 || S[p + 1] < ix - 300) { GR.splice(n, 1); continue; }
    if (q.r < 0 && q.t >= q.T) { q.r = 0; const e = growE(q); spawn(D_DROP, S[p] + q.cx, S[p + 2] - (q.tip + e), 0, -12, rnd(1, 1.4), growR(q), 0, 700); }
    if (q.r >= 0 && (q.r += dt) > 0.32) GR.splice(n, 1);
  }
}
const growU = q => clamp(q.t / q.T, 0, 1), growE = q => 1 + 11 * growU(q) ** 2.2, growR = q => Math.min(q.rb * 0.85, 2.2 + 3.4 * growU(q));
function drawGrow(q, x0, top) { // the bulb sinks, a neck forms and a round drop hangs from it
  const u = growU(q), k = q.r >= 0 ? Math.max(0, 1 - q.r / 0.3) : 1, e = q.r >= 0 ? 7 * k : growE(q), r = (q.r >= 0 ? 2.4 : growR(q)) * (q.r >= 0 ? k : 1);
  g.save(); g.translate(x0 + q.cx, -top); g.fillStyle = '#c8112f';
  g.beginPath(); limb(g, 0, q.tip - 3, 2 + 0.6 * (1 - u), 0, q.tip + e, Math.max(0.6, r)); g.fill();
  if (r > 2) { g.fillStyle = 'rgba(255,196,192,.62)'; g.beginPath(); g.ellipse(-r * 0.35, q.tip + e - r * 0.25, 0.9, 1.6, 0.3, 0, TAU); g.fill(); }
  g.restore();
}

// ---------------------------------------------------------------- input
function onPress() {
  ensureAudio();
  if (phase === 'dead') { if (performance.now() - deadAt >= 350) { start(newSeed(), 0); suppress = true; } return; }
  if (phase === 'pause') { phase = S[1] === 0 ? 'wait' : 'run'; last = 0; acc = 0; setHint(S[1] === 0 ? 'tap to jump' : ''); suppress = true; return; }
  if (!suppress) pend = 1;
  if (ptrs.size + keys.size === 1) h2.held = performance.now();
}
const onRelease = () => { if (!isHeld()) suppress = false; };
const releaseAll = () => { ptrs.clear(); keys.clear(); onRelease(); };
function pause() {
  releaseAll();
  if (phase === 'run') { phase = 'pause'; setHint('tap to go on'); needRender = true; }
}
function bindInput() {
  const stage = document.body, inBtn = e => e.target.closest?.('button,a');
  window.addEventListener('pointerdown', e => { if (inBtn(e) || (e.pointerType === 'mouse' && e.button !== 0)) return; ptrs.add(e.pointerId); onPress(); });
  const up = e => { if (ptrs.delete(e.pointerId)) onRelease(); if (!inBtn(e)) ensureAudio(); };
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  stage.addEventListener('touchstart', e => { if (!inBtn(e)) e.preventDefault(); }, { passive: false });
  stage.addEventListener('touchend', e => { if (!inBtn(e)) ensureAudio(); }, { passive: true });
  stage.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('selectstart', e => e.preventDefault());
  document.addEventListener('gesturestart', e => e.preventDefault());
  window.addEventListener('keydown', e => {
    if ((e.code !== 'Space' && e.code !== 'ArrowUp') || (inBtn(e) && e.code === 'Space')) return;
    e.preventDefault(); if (e.repeat) return; keys.add(e.code); onPress();
  });
  window.addEventListener('keyup', e => { if (keys.delete(e.code)) onRelease(); });
  window.addEventListener('blur', releaseAll); document.addEventListener('mouseleave', releaseAll);
  window.addEventListener('pagehide', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); actx?.suspend?.().catch(() => {}); } else if (actx && actx.state === 'suspended') actx.resume().catch(() => {}); });
  // buttons: a mouse click must not leave the button holding the space bar
  for (const b of [el.mute, el.share, ...el.end.querySelectorAll('a')]) b.addEventListener('click', e => { if (e.detail > 0) b.blur(); });
  el.mute.addEventListener('click', () => { muted = !muted; store.set('drip.mute', muted ? '1' : '0'); if (master) master.gain.value = muted ? 0 : 0.3; showMute(); ensureAudio(); });
  el.share.addEventListener('click', share);
}
function showMute() { el.mute.setAttribute('aria-pressed', muted); el.mute.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound'); }
// ---------------------------------------------------------------- the picture to share
const CW = 1080, CH = 1350, DROP = new Path2D('M12 1C15 10 23 15 23 21a11 11 0 0 1-22 0C1 15 9 10 12 1Z');
let snap = null, moment = null, card = null, cardT = 0, cardN = 0, copiedT = 0; // snap: the last frame of the run; moment: where the drop and what ended the run are on it; card: the JPEG; cardN counts the runs, so that a picture that comes late is dropped
const addr = () => (/^(localhost|[\d.]+|\[.*\]|.*\.local)$/.test(location.hostname) ? 'play.brixus365.com/blood-runner' : (location.host + location.pathname).replace(/^www\./, '').replace(/(\/index\.html)?\/*$/, ''));
function keepMoment() { // called while the canvas still shows the last frame: one drawImage, into a canvas that stays
  const d = V.dpr, k = V.scale * d, X = x => (V.px + (x - S[2]) * V.scale) * d, Y = y => (V.baseY + (V.camY - y) * V.scale) * d, r = [X(S[2]) - 28 * k, Y(S[3] + 78), X(S[2]) + 30 * k, Y(S[3])]; // r: the drop with its hat, then what ended the run
  const add = (x0, y0, x1, y1) => { r[0] = Math.min(r[0], x0); r[1] = Math.min(r[1], y0); r[2] = Math.max(r[2], x1); r[3] = Math.max(r[3], y1); };
  if (S[11] === 2) { let near = 1e9, q = -1; for (let i = 0; i < 12; i++) { const p = 32 + 8 * i, e = S[p + 3] === 1 ? Math.abs(S[p + 4] - S[2]) : 1e9; if (e < near) { near = e; q = p; } } // the bug he ran into
    if (q >= 0) { const i = (q - 32) / 8, h = BH[S[272 + i]], w = [26, 26, 22, 34][S[272 + i]], y = S[q + 2] + S[284 + i]; add(X(S[q + 4] - w), Y(y + h), X(S[q + 4] + w), Y(y)); } }
  if (!snap) snap = document.createElement('canvas'); if (snap.width !== cv.width || snap.height !== cv.height) { snap.width = cv.width; snap.height = cv.height; }
  const x = ctx2(snap); x.drawImage(cv, 0, 0); moment = x === NOCTX ? null : { r, w: snap.width, h: snap.height, k: k * 78 }; // k: the drop's height in pixels
}
const breathe = () => new Promise(r => setTimeout(r, 40)); // between two parts of the work, so that a frame fits in
async function encode(bmp, type, q) { // bmp: an ImageBitmap. The picture is made in a worker, so that no frame waits for it (Safari's toBlob holds the page for 15 to 40 ms); where that is not possible, toBlob
  let w, u;
  try {
    w = new Worker(u = URL.createObjectURL(new Blob(['onmessage=async e=>{try{const[b,t,q]=e.data,c=new OffscreenCanvas(b.width,b.height);c.getContext("2d").drawImage(b,0,0);postMessage(await c.convertToBlob({type:t,quality:q}))}catch{postMessage(null)}}'])));
    const b = await new Promise((ok, no) => { w.onmessage = e => ok(e.data); w.onerror = no; w.postMessage([bmp, type, q]); }); if (b) return b;
  } catch {} finally { w?.terminate(); if (u) URL.revokeObjectURL(u); }
  const c = mk(bmp.width, bmp.height); ctx2(c).drawImage(bmp, 0, 0); return new Promise(r => c.toBlob(r, type, q)).finally(() => free(c));
}
async function makeCard() { // the JPEG, ready before the tap: iPhones only share inside the tap
  const n = cardN, m = moment; if (!m || !snap?.width || snap.width !== m.w || snap.height !== m.h) return;
  try { await document.fonts.load('800 100px Geist'); } catch {} const c = mk(CW, CH), x = ctx2(c); if (x === NOCTX || n !== cardN) return free(c);
  paintScene(x, m); await breathe(); if (n !== cardN) return free(c);
  paintText(x, m); await breathe(); if (n !== cardN) return free(c);
  const bmp = await createImageBitmap(c); free(c); const b = await encode(bmp, 'image/jpeg', 0.88); bmp.close();
  if (b && n === cardN) card = { file: new File([b], `blood-runner-${m.sc}.jpg`, { type: 'image/jpeg' }) };
}
function paintScene(x, m) { // the last frame fills the card, the drop and what ended the run between the two texts
  const s = Math.max(CW / m.w, CH / m.h, Math.min(1.8, 250 / m.k)), [x0, y0, x1, y1] = m.r.map(v => v * s), top = m.isNew ? 680 : 620, bot = 1160, ih = m.h * s;
  const ox = clamp((CW - x0 - x1) / 2, CW - m.w * s, 0), oy = clamp((top + bot - y0 - y1) / 2, CH - ih - 300, 300); // a wide screen has no room above or below the drop: the card then shows a little more dark sky or ground
  x.fillStyle = '#1b0410'; x.fillRect(0, 0, CW, CH / 2); x.fillStyle = '#0c0206'; x.fillRect(0, CH / 2, CW, CH / 2); x.imageSmoothingQuality = 'medium'; x.drawImage(snap, ox, oy, m.w * s, ih);
  for (const [e, c, d] of [[oy, '27,4,16', 1], [oy + ih, '12,2,6', -1]]) if (d > 0 ? e > 0 : e < CH) { const g = x.createLinearGradient(0, e, 0, e + d * 220); g.addColorStop(0, `rgba(${c},1)`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(0, d > 0 ? e : e - 220, CW, 220); } // hides the edge of the picture
  for (const [y, d, n, stops] of [[0, 1, 720, [[0, 0.95], [0.5, 0.86], [0.84, 0.62], [1, 0]]], [CH, -1, 520, [[0, 0.95], [0.35, 0.8], [1, 0]]]]) { const g = x.createLinearGradient(0, y, 0, y + d * n); for (const [o, a] of stops) g.addColorStop(o, `rgba(30,3,14,${a})`); x.fillStyle = g; x.fillRect(0, d > 0 ? 0 : CH - n, CW, n); } // the dark red shade, for the texts
}
function paintText(x, m) {
  const f = (w, s) => { x.font = `${w} ${s}px Geist, ui-sans-serif, system-ui, sans-serif`; }, fit = (t, w) => Math.min(1, w / x.measureText(t).width), shade = (c, b) => { x.shadowColor = c; x.shadowBlur = b; };
  x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#ffd9c9'; f(600, 40); shade('rgba(20,2,9,.5)', 16);
  const nw = x.measureText('Blood Runner').width; x.fillText('Blood Runner', CW / 2 + 20, 100); x.save(); x.translate(CW / 2 + 20 - nw / 2 - 40, 66); x.scale(1.2, 1.2); x.fillStyle = '#ee1235'; x.fill(DROP); x.restore();
  let fs = 380; f(800, fs); const t = fmt(m.sc), ls = v => { if ('letterSpacing' in x) x.letterSpacing = v + 'px'; }; ls(-0.04 * fs); fs *= fit(t, 900); f(800, fs); ls(-0.04 * fs); shade('rgba(255,90,88,.35)', 40); x.shadowOffsetY = 4; x.fillStyle = '#fff3ea';
  const by = 330 + fs * 0.35; x.fillText(t, CW / 2, by); x.shadowOffsetY = 0; ls(0); shade('rgba(20,2,9,.9)', 20);
  f(600, 56); x.fillStyle = '#ffe6da'; for (let i = 0; i < 2; i++) x.fillText('can you beat it?', CW / 2, by + 124); // twice: the shadow gets darker, for a pale moon or a token behind it
  if (m.isNew) { f(700, 46); x.fillStyle = '#ffd9b8'; const w = x.measureText('new best').width; x.fillText('new best', CW / 2, by + 196); for (const q of [-1, 1]) { x.save(); x.translate(CW / 2 + q * (w / 2 + 40) - 17, by + 196 - 38); x.scale(1.2, 1.2); x.fillStyle = '#ff8f80'; x.fill(DROP); x.restore(); } }
  f(700, 56); x.fillStyle = '#fff3ea'; shade('rgba(20,2,9,.6)', 24); const a = addr(); f(700, 56 * fit(a, 900)); x.fillText(a, CW / 2, 1262); shade('transparent', 0);
  f(500, 32); x.fillStyle = '#ffb9a6'; x.fillText('Made by Brixus365', CW / 2, 1316);
}
const png = f => createImageBitmap(f).then(b => encode(b, 'image/png').finally(() => b.close())); // the clipboard takes png
const say = (t, ms) => { el.shareText.textContent = t; clearTimeout(copiedT); copiedT = setTimeout(() => (el.shareText.textContent = 'share'), ms); };
async function share() {
  const url = 'https://' + addr(), text = `I ran ${fmt(S[9])} in Blood Runner. Can you beat it?`, all = text + ' ' + url, file = card?.file;
  if (navigator.share) try { navigator.clipboard.writeText(url).then(() => say('link copied: add it as a sticker', 10000), () => {}); } catch {} // Instagram takes no link with a story: he adds it there by hand. Not awaited: iPhones only share inside the tap
  if (file && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text: all }); return; } catch (e) { if (e?.name === 'AbortError') return; } } // the link in the text: an app that keeps the caption of a picture keeps the link
  if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  let ok = 0;
  if (file && window.ClipboardItem) { try { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([all], { type: 'text/plain' }), 'image/png': png(file) })]); ok = 2; } catch {} }
  if (!ok) { try { await navigator.clipboard.writeText(all); ok = 1; } catch {} }
  if (!ok) { const t = document.createElement('textarea'); t.value = all; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; document.body.appendChild(t); t.select(); t.setSelectionRange(0, 9999); try { ok = +document.execCommand('copy'); } catch {} t.remove(); }
  say(ok > 1 ? 'copied with picture' : ok ? 'copied' : 'could not copy', 1500);
}

// ---------------------------------------------------------------- boot
async function boot() {
  try {
    wasm = await loadWasm();
    layout();
    const q = new URLSearchParams(location.search).get('seed'); curSeed = q !== null && q !== '' && !isNaN(+q) ? +q >>> 0 : newSeed();
    start(curSeed, 1);
  } catch (e) { $('fail').style.display = 'flex'; document.querySelectorAll('#hud,#hint,#mute,#end,canvas').forEach(n => (n.style.display = 'none')); return; }
  window.drip = { S: () => wasm.S(), view: () => V, get seed() { return curSeed; }, restart: (seed, wait) => { start(seed, wait ? 1 : 0); } };
  bindInput(); showMute();
  let rz = 0; const resize = () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { const r = cv.parentNode.getBoundingClientRect(); if (r.width !== V.W || r.height !== V.H || Math.min(devicePixelRatio || 1, 2) !== V.dpr) layout(); }); };
  cv.addEventListener('contextrestored', layout); // the browser lost its graphics memory (a phone short of memory): paint sky, hills and sprites again
  new ResizeObserver(resize).observe(cv.parentNode); window.addEventListener('resize', resize); window.addEventListener('orientationchange', resize);
  document.fonts?.load?.('800 40px Geist'); document.fonts?.load?.('500 16px Geist');
  hatG = g.createLinearGradient(-12, 0, 12, -14); hatG.addColorStop(0, '#d8162f'); hatG.addColorStop(1, '#8a0420');
  document.body.classList.remove('booting'); requestAnimationFrame(frame);
}
boot();
