// Drip: the page. It draws the state of drip.wasm, makes the sound and passes the one button in.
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
      const comp = actx.createDynamicsCompressor(); // keeps overlapping sounds from clipping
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
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.03);
}
function noise(dur, type, f0, f1, q, vol, delay = 0) {
  const t = actx.currentTime + delay, s = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
  s.buffer = noiseBuf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.03);
}
const PENT = [0, 2, 4, 7, 9, 12, 14, 16];
const sfx = {
  jump() { if (!live()) return; tone('sine', 240, 560, 0.15, 0.55); tone('sine', 480, 1100, 0.08, 0.09); },
  collect(n) { if (!live()) return; const f = 620 * 2 ** (PENT[Math.min(n, 7)] / 12); tone('sine', f * 0.78, f * 1.32, 0.12, 0.5); tone('sine', f * 2.6, f * 3.3, 0.05, 0.05, 0.012); },
  pop() { if (!live()) return; tone('sine', 210, 50, 0.17, 0.95); tone('triangle', 540, 170, 0.05, 0.2); noise(0.035, 'highpass', 2600, 2600, 0.7, 0.22); },
  burst() { if (!live()) return; noise(0.5, 'bandpass', 2600, 380, 1.3, 0.6); tone('sine', 580, 100, 0.4, 0.4); for (let i = 0; i < 4; i++) tone('sine', 420 + Math.random() * 500, 900 + Math.random() * 700, 0.06, 0.14, 0.08 + i * 0.07 + Math.random() * 0.04); },
  land(s) { if (!live()) return; tone('sine', 150, 60, 0.1, 0.1 + 0.22 * s); },
};

// ---------------------------------------------------------------- the module
async function loadWasm() {
  const bytes = await (await fetch(new URL('drip.wasm', import.meta.url))).arrayBuffer();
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
const el = { score: $('score'), best: $('best'), hint: $('hint'), hintText: $('hintText'), mute: $('mute'), end: $('end'), endScore: $('endScore'), endBest: $('endBest'), share: $('share'), shareText: $('shareText') };
const V = { W: 390, H: 844, dpr: 1, scale0: 1, scale: 1, px: 105, baseY: 574, ps0: 1 / 3, vw: 360, camY: 0 };
const COL = ['#ea1233', '#ffd9b8', '#0b0206', '#ff8f80', '#fff3ea'];
let spr = null, layers = null, moon = null, skyG = null, bodyG = null, bleedG = null, gen = 0;

// ---- sprites (drawn once per size change, in world units)
function sprite(w, h, ox, oy, d, draw) {
  const c = mk(w * d, h * d), x = c.getContext('2d'); x.scale(d, d); x.translate(ox, oy); draw(x);
  return { c, ox, oy, w: c.width / d, h: c.height / d };
}
const put = (x, s, px, py, a = 1) => { if (a !== 1) x.globalAlpha = a; x.drawImage(s.c, px - s.ox, py - s.oy, s.w, s.h); if (a !== 1) x.globalAlpha = 1; };
const radial = (x, cx, cy, r, stops, cx0 = cx, cy0 = cy, r0 = 0) => { const q = x.createRadialGradient(cx0, cy0, r0, cx, cy, r); for (const [o, c] of stops) q.addColorStop(o, c); return q; };

const BODY = 'M0 -50C10 -50 17.5 -42 20.6 -31C25 -17 17 -6 0 -6C-17 -6 -25 -17 -20.6 -31C-17.5 -42 -10 -50 0 -50Z';
function bodySprite(d) {
  const P = new Path2D(BODY);
  return sprite(56, 60, 28, 56, d, x => {
    x.fillStyle = radial(x, -2, -26, 44, [[0, '#ff5a58'], [0.42, '#ee1235'], [1, '#8f0420']], -10, -39, 2); x.fill(P);
    x.save(); x.clip(P);
    x.fillStyle = radial(x, 8, 4, 34, [[0, 'rgba(255,60,70,.5)'], [1, 'rgba(255,60,70,0)']]); x.fillRect(-30, -52, 60, 56); // light bounced up from the ground
    const rim = x.createLinearGradient(22, -46, -2, -14); rim.addColorStop(0, 'rgba(255,230,214,.95)'); rim.addColorStop(0.5, 'rgba(255,214,200,.0)');
    x.strokeStyle = rim; x.lineWidth = 3.6; x.stroke(P); // pale rim light on the moon side
    x.strokeStyle = 'rgba(70,0,16,.35)'; x.lineWidth = 1.2; x.stroke(P);
    x.restore();
    x.lineCap = 'round'; x.strokeStyle = 'rgba(255,214,204,.92)'; x.lineWidth = 3.4; x.beginPath(); x.moveTo(-17.4, -25); x.quadraticCurveTo(-16.6, -37, -9, -44); x.stroke(); // the picture's highlight arc
    x.fillStyle = 'rgba(255,214,204,.9)'; x.beginPath(); x.arc(-18, -17.5, 1.9, 0, TAU); x.fill();
    x.strokeStyle = 'rgba(255,143,128,.32)'; x.lineWidth = 2.6; x.beginPath(); x.moveTo(-12, -9.2); x.quadraticCurveTo(0, -5.9, 13, -10.2); x.stroke(); // soft light along the bottom
  });
}
function limbSprite(d, dark) {
  return sprite(14, 26, 7, 6, d, x => {
    const q = x.createLinearGradient(-4, 0, 4, 0); q.addColorStop(0, dark ? '#d10e31' : '#ff4d52'); q.addColorStop(0.45, dark ? '#a80a27' : '#ee1235'); q.addColorStop(1, dark ? '#6e0318' : '#9a0521');
    x.fillStyle = q; x.beginPath(); x.moveTo(-4.2, 0); x.bezierCurveTo(-4.4, 5, -3.7, 9, -3.3, 12.4); x.arc(0, 12.4, 3.3, PI, 0, true); x.bezierCurveTo(3.7, 9, 4.4, 5, 4.2, 0); x.arc(0, 0, 4.2, 0, PI, true); x.fill();
    x.fillStyle = 'rgba(255,214,204,.55)'; x.beginPath(); x.ellipse(-2, 5.5, 0.9, 2.8, 0.05, 0, TAU); x.fill();
  });
}
function legSprite(d) {
  return sprite(18, 18, 9, 15, d, x => {
    const q = x.createLinearGradient(-5.6, -13, 5.6, 0); q.addColorStop(0, '#ff4a50'); q.addColorStop(0.5, '#e00f33'); q.addColorStop(1, '#8f0420');
    x.fillStyle = q; x.beginPath(); x.moveTo(-5.2, -13); x.lineTo(-5.6, -4.5); x.arc(-2.2, -3.4, 3.5, PI, PI * 0.5, true); x.lineTo(3.6, 0.1); x.arc(3.4, -3.8, 3.9, PI * 0.5, 0, true); x.lineTo(5.2, -13); x.closePath(); x.fill();
    x.fillStyle = 'rgba(255,214,204,.5)'; x.beginPath(); x.ellipse(-2.6, -7, 0.9, 2.4, 0, 0, TAU); x.fill();
  });
}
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
    x.fillStyle = '#fff6ea'; x.strokeStyle = '#d81f3c'; x.lineWidth = r * 0.26; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill(); x.stroke();
    x.fillStyle = '#d81f3c'; x.beginPath(); x.moveTo(0, -r * 0.5); x.bezierCurveTo(r * 0.1, -r * 0.2, r * 0.42, 0, r * 0.42, r * 0.2); x.arc(0, r * 0.2, r * 0.42, 0, PI); x.bezierCurveTo(-r * 0.42, 0, -r * 0.1, -r * 0.2, 0, -r * 0.5); x.fill();
  });
}
function softSprite(d, w, h, stops) { return sprite(w, h, w / 2, h / 2, d, x => { x.scale(1, h / w); x.fillStyle = radial(x, 0, 0, w / 2, stops); x.beginPath(); x.arc(0, 0, w / 2, 0, TAU); x.fill(); }); }

// ---- wet caps: ONE path per cap; the underside runs from drip to drip with fillets at the roots and round bulbs at the ends
const CT = 16, CF = 4.4, CR = CT / 2, CM = 4, CGH = CT + 44; // band thickness, fillet, end radius, margin, gradient height
let capG = null;
function dripPath(x, d) { // right to left: fillet, stem, round bulb, stem, fillet
  const { cx, L, r } = d;
  if (d.blob) { // a short fat bump: the bulb sits right under the band
    const yc = CT + L - r, ix = Math.sqrt(r * r - (CT - yc) ** 2), ar = Math.atan2(CT - yc, ix) + 0.3, al = Math.atan2(CT - yc, -ix) - 0.3;
    x.lineTo(cx + ix + CF, CT); x.quadraticCurveTo(cx + ix - 0.4, CT, cx + r * Math.cos(ar), yc + r * Math.sin(ar));
    x.arc(cx, yc, r, ar, al, false); x.quadraticCurveTo(cx - ix + 0.4, CT, cx - ix - CF, CT); return;
  }
  const a = d.a || r * 0.75, h = Math.sqrt(r * r - a * a), yc = CT + L - r, nf = r * 0.5, de = 0.5;
  const ar = Math.atan2(-h, a) + de, al = Math.atan2(-h, -a) - de;
  x.lineTo(cx + a + CF, CT); x.quadraticCurveTo(cx + a, CT, cx + a, CT + CF);
  x.lineTo(cx + a, yc - h - nf); x.quadraticCurveTo(cx + a, yc - h, cx + r * Math.cos(ar), yc + r * Math.sin(ar));
  x.arc(cx, yc, r, ar, al, false);
  x.quadraticCurveTo(cx - a, yc - h, cx - a, yc - h - nf); x.lineTo(cx - a, CT + CF); x.quadraticCurveTo(cx - a, CT, cx - a - CF, CT);
}
function capPath(x, w, drips, roundL, roundR) {
  x.beginPath(); x.moveTo(roundL ? CR : 0, 0); x.lineTo(roundR ? w - CR : w, 0);
  if (roundR) x.arc(w - CR, CR, CR, -PI / 2, PI / 2); else x.lineTo(w, CT);
  for (let i = drips.length - 1; i >= 0; i--) dripPath(x, drips[i]);
  x.lineTo(roundL ? CR : 0, CT);
  if (roundL) x.arc(CR, CR, CR, PI / 2, PI * 1.5);
  x.closePath();
}
function layoutDrips(rnd, from, to) {
  const out = []; let prev = null;
  for (let n = 0; n < 40; n++) {
    const blob = rnd() < 0.28, r = blob ? 4.6 + rnd() * 4 : 4.2 + rnd() * 4.8, a = r * (0.7 + rnd() * 0.2), h = Math.sqrt(r * r - a * a);
    const Lmin = blob ? r * 1.5 : CF + h + r * 0.5 + r + 1.5;
    const L = blob ? Lmin + rnd() * r * 0.7 : Math.min(Lmin + Math.pow(rnd(), 1.25) * 36, 46), fw = (blob ? r * 0.95 : a) + CF;
    let cx = prev ? prev.cx + prev.r * 0.85 + r * 0.85 + (rnd() < 0.25 ? 0.5 : 1.5 + rnd() * 9) : from + fw + rnd() * 10;
    if (prev) cx = Math.max(cx, prev.cx + prev.fw + fw + 1);
    if (cx + Math.max(r, fw) > to) break;
    out.push(prev = { cx, L, r, a, blob, fw });
  }
  return out;
}
function paintCap(x, w, drips, roundL, roundR) {
  capPath(x, w, drips, roundL, roundR); x.fillStyle = capG; x.fill();
  x.strokeStyle = 'rgba(255,157,138,.85)'; x.lineWidth = 2; x.lineCap = 'round'; x.beginPath(); x.moveTo(roundL ? CR + 1 : 0, 4.6); x.lineTo(roundR ? w - CR - 1 : w, 4.6); x.stroke();
}
const caps = Array.from({ length: 12 }, () => ({ key: '', c: null, drips: [], w: 0, gen: -1 }));
function ensureCap(i, w) {
  const k = caps[i], rw = Math.round(w);
  if (k.gen === gen && k.w === rw) return k;
  const rnd = rng((i * 7919 + rw * 104729) | 0), drips = layoutDrips(rnd, CR + 3, rw - CR - 3);
  let maxL = 0; for (const d of drips) maxL = Math.max(maxL, d.L);
  const d = spr.capD, cw = (rw + 2 * CM) * d, ch = (CT + maxL + 2 * CM) * d;
  if (!k.c || k.c.width !== Math.ceil(cw) || k.c.height !== Math.ceil(ch)) k.c = mk(cw, ch);
  const x = k.c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, k.c.width, k.c.height); x.setTransform(d, 0, 0, d, CM * d, CM * d);
  paintCap(x, rw, drips, true, true);
  k.w = rw; k.gen = gen; k.drips = drips; k.d = d; return k;
}
// the start pillar grows while waiting: pieces fixed to the world plus an end piece
const PW = 52, PAD = 2, EW = 64, NV = 12;
function buildPieces(d) {
  const rnd = rng(4242), cell = PW + 2 * PAD, strip = mk(cell * NV * d, (CT + 50 + 2 * CM) * d), x = strip.getContext('2d');
  for (let i = 0; i < NV; i++) { // variant 0 stays flat: it fills the last stretch before the end piece
    x.setTransform(d, 0, 0, d, (i * cell) * d, CM * d);
    paintCap(x, cell, i ? layoutDrips(rnd, PAD + 1, PAD + PW - 1) : [], false, false);
  }
  const end = mk((EW + 2 * CM) * d, (CT + 50 + 2 * CM) * d), y = end.getContext('2d');
  y.setTransform(d, 0, 0, d, CM * d, CM * d); paintCap(y, EW, [{ cx: 22, r: 6.2, a: 4.8, L: 27 }, { cx: 44, r: 5.8, L: 11, blob: true }], false, true);
  return { strip, end, cell, d };
}

// ---- the picture's far world: layers with their own speed, each a seamless tile
const PG = 1300, WP = 2100; // the picture's ground line, and the tile width, in picture units
function buildLayers() {
  const { W, H, dpr, ps0, baseY } = V, d = dpr * ps0 * 0.7, bottom = PG + (H - baseY) / (ps0 * 0.8) + 60, ext = 6 / d;
  const mkL = (top, f, draw) => {
    const c = mk((WP + ext) * d, (bottom - top) * d), x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, -top * d); draw(x, 0); draw(x, WP);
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
    mkL(1110, 0.17, arches(2, 1130, 86, '#5f0a1f', 1)),
    mkL(1270, 0.3, hill(1350, 40, 3, 6, 3, '#460716')),
  ];
  const mt = (top, f, draw, drift) => { const L = mkL(top, f, draw); L.drift = drift; return L; };
  layers.motes = [mt(290, 0.42, motes(3, 64, 0.75, 0.8), 0), mt(290, 0.7, motes(5, 34, 1.5, 0.75), 1)];
  // moon: halo and disc as sprites
  const md = dpr * ps0;
  moon = {
    halo: sprite(1240, 1240, 620, 620, md * 0.5, x => { x.fillStyle = radial(x, 0, 0, 620, [[0, 'rgba(255,176,143,.55)'], [1, 'rgba(255,106,77,0)']]); x.beginPath(); x.arc(0, 0, 620, 0, TAU); x.fill(); }),
    disc: sprite(640, 640, 320, 320, md, x => { x.fillStyle = radial(x, 0, 0, 477, [[0, '#fff1e2'], [0.6, '#ffc3a4'], [1, '#ff8a6c']], -50.9, -89, 0); x.beginPath(); x.arc(0, 0, 318, 0, TAU); x.fill(); }),
  };
}

function layout() {
  const st = document.documentElement.style, rect = cv.parentNode.getBoundingClientRect();
  V.W = Math.max(1, rect.width); V.H = Math.max(1, rect.height); V.dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(V.W * V.dpr); cv.height = Math.round(V.H * V.dpr);
  const land = V.W > V.H;
  V.px = V.W * (land ? 0.22 : 0.27); V.baseY = V.H * (land ? 0.78 : 0.68);
  V.scale0 = Math.min(V.W / 360, V.H / 400); V.ps0 = V.scale0 / 3;
  const fs = clamp(Math.min(V.W * 0.139, V.H * 0.095), 28, 84);
  st.setProperty('--fs', fs + 'px'); st.setProperty('--gy', V.baseY + 'px'); st.setProperty('--hy', (land ? V.H * 0.165 : 62 * V.scale0 + 16) + 'px');
  skyG = g.createLinearGradient(0, 0, 0, V.H);
  for (const [o, c] of [[0, '#1b0410'], [0.34, '#5a0a22'], [0.56, '#c4213a'], [0.72, '#ff6a4d'], [1, '#ff6a4d']]) skyG.addColorStop(o, c);
  bodyG = g.createLinearGradient(0, 0, 0, 640 / 3 * 1.0); bodyG.addColorStop(0, '#3a0716'); bodyG.addColorStop(0.5, '#170309'); bodyG.addColorStop(1, '#0c0206');
  bleedG = g.createLinearGradient(0, 0, 0, 34); bleedG.addColorStop(0, 'rgba(196,16,44,.34)'); bleedG.addColorStop(1, 'rgba(196,16,44,0)');
  const d = Math.min(V.dpr * V.scale0, 4);
  capG = g.createLinearGradient(0, 0, 0, CGH); capG.addColorStop(0, '#fa3640'); capG.addColorStop(0.1, '#ee2e3e'); capG.addColorStop(CT / CGH, '#d9243a'); capG.addColorStop(1, '#bf0b2b');
  const pd = d * 1.15;
  spr = {
    capD: d, body: bodySprite(pd), armN: limbSprite(pd, false), armF: limbSprite(pd, true), leg: legSprite(pd), drop: dropSprite(pd), token: tokenSprite(pd),
    glow: softSprite(d * 0.6, 120, 120, [[0, 'rgba(255,42,63,.55)'], [0.5, 'rgba(255,42,63,.22)'], [1, 'rgba(255,42,63,0)']]),
    shadow: softSprite(d, 60, 16, [[0, 'rgba(48,0,12,.62)'], [0.6, 'rgba(48,0,12,.3)'], [1, 'rgba(48,0,12,0)']]),
    flash: softSprite(d * 0.6, 80, 80, [[0, 'rgba(255,236,214,.9)'], [0.4, 'rgba(255,200,170,.35)'], [1, 'rgba(255,200,170,0)']]),
    pieces: buildPieces(d),
  };
  gen++; buildLayers(); needRender = true;
}

// ---------------------------------------------------------------- effects
const NP = 400, FX = { x: new Float32Array(NP), y: new Float32Array(NP), vx: new Float32Array(NP), vy: new Float32Array(NP), life: new Float32Array(NP), max: new Float32Array(NP), size: new Float32Array(NP), rot: new Float32Array(NP), vr: new Float32Array(NP), grav: new Float32Array(NP), kind: new Uint8Array(NP), col: new Uint8Array(NP), cl: new Uint8Array(NP) };
let np = 0;
const D_DROP = 0, D_DOT = 1, D_BIT = 2, D_RING = 3, D_SPARK = 4, D_STAIN = 5, D_FLASH = 6;
function spawn(kind, x, y, vx, vy, life, size, col = 0, grav = 900, cl = 0, vr = 0) {
  if (np >= NP) return;
  const i = np++; FX.kind[i] = kind; FX.x[i] = x; FX.y[i] = y; FX.vx[i] = vx; FX.vy[i] = vy; FX.life[i] = FX.max[i] = life; FX.size[i] = size; FX.col[i] = col; FX.grav[i] = grav; FX.cl[i] = cl; FX.rot[i] = Math.random() * TAU; FX.vr[i] = vr;
}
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
    const k = FX.kind[i]; if ((k === D_RING || k === D_SPARK || (k === D_DROP && FX.cl[i] === 2)) !== front) continue;
    const px = FX.x[i], py = -FX.y[i], f = FX.life[i] / FX.max[i], s = FX.size[i];
    if (k === D_DROP) { const a = f < 0.3 ? f / 0.3 : 1, r = s * (f < 0.3 ? 0.5 + 0.5 * a : 1); x.globalAlpha = a; x.drawImage(spr.drop.c, px - r, py - r, r * 2, r * 2); x.globalAlpha = 1; }
    else if (k === D_DOT) { x.globalAlpha = Math.min(1, f * 3); x.fillStyle = COL[FX.col[i]]; x.beginPath(); x.arc(px, py, s * (0.4 + 0.6 * f), 0, TAU); x.fill(); x.globalAlpha = 1; }
    else if (k === D_BIT) { x.save(); x.translate(px, py); x.rotate(FX.rot[i]); x.globalAlpha = Math.min(1, f * 3); x.fillStyle = COL[FX.col[i]]; x.beginPath(); x.roundRect(-s, -s * 0.7, s * 2, s * 1.4, s * 0.5); x.fill(); x.restore(); x.globalAlpha = 1; }
    else if (k === D_RING) { const u = 1 - f; x.globalAlpha = f * 0.85; x.strokeStyle = COL[FX.col[i]]; x.lineWidth = 0.5 + 1.8 * f; x.beginPath(); x.arc(px, py, s * (0.25 + 0.75 * (1 - f * f)), 0, TAU); x.stroke(); x.globalAlpha = 1; void u; }
    else if (k === D_SPARK) { const a = Math.min(1, f * 4), r = s * (0.5 + f * 0.5); x.globalAlpha = a; x.fillStyle = COL[FX.col[i]]; x.beginPath(); x.moveTo(px, py - r); x.quadraticCurveTo(px, py, px + r * 0.6, py); x.quadraticCurveTo(px, py, px, py + r); x.quadraticCurveTo(px, py, px - r * 0.6, py); x.quadraticCurveTo(px, py, px, py - r); x.fill(); x.globalAlpha = 1; }
    else if (k === D_STAIN) { x.globalAlpha = Math.min(1, f * 2.5); x.fillStyle = COL[FX.col[i]]; x.beginPath(); x.ellipse(px, py + 4.2, s * 1.6, s * 0.55 * (0.4 + 0.6 * f), 0, 0, TAU); x.fill(); x.globalAlpha = 1; }
    else if (k === D_FLASH) { const r = s * (1.3 - f * 0.5); x.globalAlpha = f; x.drawImage(spr.flash.c, px - r, py - r, r * 2, r * 2); x.globalAlpha = 1; }
  }
}

// bugs that were popped: squash flat, then fall off
const BF = Array.from({ length: 8 }, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, t: 0, dir: 1 }));
function updateBugFall(dt) { for (const b of BF) if (b.on) { b.t += dt; if (b.t > 0.14) { b.vy -= 1500 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt; if (b.y < -400) b.on = false; } } }

// the trail: a ribbon that thins out and breaks into drops
const TN = 192, TX = new Float32Array(TN), TY = new Float32Array(TN); let th = 0, tc = 0, tLen = 20, tEmit = 0, lastStain = 0;
const trailPush = (x, y) => { TX[th] = x; TY[th] = y; th = (th + 1) % TN; if (tc < TN) tc++; };
const trailAt = k => { const j = (th - 1 - Math.min(k, tc - 1) + TN * 2) % TN; return j; };
const RP = new Float32Array(48);
function drawTrail(x, ix, iy, grounded, dt) {
  tLen += ((grounded ? 20 : S[4] < 0 ? 58 : 78) - tLen) * (1 - Math.exp(-dt * (grounded ? 20 : 6))); // ribbon length in world units
  if (tc < 3) return;
  const N = 9, w0 = 5 + 10 * clamp((tLen - 20) / 50, 0, 1), step = tLen / N, prof = u => Math.pow(1 - Math.pow(u, 2.4), 0.6), o = RP;
  let ax = (o[0] = ix - 14), ay = (o[1] = iy + 20), acc = 0, k = 1;
  for (let i = 0; i < tc && k <= N; i++) { // points spaced evenly along the path the drop has taken
    const j = (th - 1 - i + TN) % TN, qx = TX[j] - 14, qy = TY[j] + 20, d = Math.hypot(qx - ax, qy - ay);
    if (d > 1e-6) while (k <= N && acc + d >= k * step) { const t = (k * step - acc) / d; o[2 * k] = ax + (qx - ax) * t; o[2 * k + 1] = ay + (qy - ay) * t; k++; }
    acc += d; ax = qx; ay = qy;
  }
  for (; k <= N; k++) { o[2 * k] = ax; o[2 * k + 1] = ay; }
  const wob = RM ? 0 : clamp((tLen - 30) / 40, 0, 1) * 2.8; // the airborne ribbon wobbles a little, like something wet
  if (wob) for (let q = N; q >= 2; q--) { let dx = o[2 * q] - o[2 * q - 2], dy = o[2 * q + 1] - o[2 * q - 1]; const l = Math.hypot(dx, dy) || 1, f = Math.sin(anim * 12 - q * 1.25) * wob * q / N; o[2 * q] -= dy / l * f; o[2 * q + 1] += dx / l * f; }
  x.fillStyle = COL[0]; x.beginPath();
  const side = (s, k) => { const a = Math.max(0, k - 1), b = Math.min(N, k + 1); let dx = o[2 * b] - o[2 * a], dy = o[2 * b + 1] - o[2 * a + 1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; const w = w0 * prof(k / (N + 0.3)) * 0.5 * s; return [o[2 * k] - dy * w, -(o[2 * k + 1] + dx * w)]; };
  let p = side(1, 0); x.moveTo(p[0], p[1]);
  for (let k = 1; k <= N; k++) { const q = side(1, k), m = side(1, k - 1); x.quadraticCurveTo(m[0], m[1], (m[0] + q[0]) / 2, (m[1] + q[1]) / 2); }
  p = side(-1, N); x.lineTo(p[0], p[1]);
  for (let k = N - 1; k >= 0; k--) { const q = side(-1, k), m = side(-1, k + 1); x.quadraticCurveTo(m[0], m[1], (m[0] + q[0]) / 2, (m[1] + q[1]) / 2); }
  x.closePath(); x.fill();
  x.beginPath(); x.arc(o[2 * N], -o[2 * N + 1], w0 * 0.2, 0, TAU); x.fill(); // a round bulb on the tail end
  x.strokeStyle = 'rgba(255,143,128,.45)'; x.lineWidth = 1.3; x.lineCap = 'round'; x.beginPath(); // a wet glint along the ribbon
  for (let k = 0; k < N - 2; k++) { const w = w0 * prof(k / (N + 0.3)) * 0.2, a = k ? 'lineTo' : 'moveTo'; x[a](o[2 * k] - 1, -(o[2 * k + 1] + w)); }
  x.stroke();
  if ((tEmit += dt) > (RM ? 0.09 : 0.03) && (!grounded || tLen > 24)) { // beads break off the tail
    tEmit = 0; spawn(D_DROP, o[2 * N] + rnd(-2, 2), o[2 * N + 1] + rnd(-2, 2), rnd(-30, 5), rnd(-8, 30), rnd(0.45, 0.75), rnd(1.6, 3.8), 0, 700);
  }
}

// ---------------------------------------------------------------- the mascot
const mas = { phase: 0, sq: 0, sqv: 0, blinkAt: 2, blinkT: -1, happy: 0, hx: 0, hy: 0, hvx: 0, hvy: 0, aN: 0.3, aF: -0.3, gx: 1, gy: 0, lean: 0, fl: 0 };
const HAT_TIP = [8.6, -11.8];
let hatObj = { on: false, x: 0, y: 0, vx: 0, vy: 0, rot: 0, vr: 0, t: 0, rest: false };
const BUG_BODY = new Path2D('M-62-10a62 66 0 0 1 124 0q-62 16-124 0z'), BUG_WING = new Path2D('M4-75Q14-40 6-6'), BUG_GLOSS = new Path2D('M22-66a52 52 0 0 1 32 40');
let hatG = null;
function updateMascot(dt, S) {
  const m = mas, vy = S[4], gr = S[5] === 1, sp = S[6];
  m.phase += dt * (5.5 + clamp((sp - 180) / 160, 0, 1) * 1.6) * TAU * (gr ? 1 : 0.15);
  const t = anim, s = Math.sin(m.phase), tx = -S[6] * 0.017, ty = vy * 0.0135;
  for (let n = Math.ceil(dt * 240), h = dt / n; n > 0; n--) { // springs, in small steps so a slow frame cannot blow them up
    m.sqv += (-520 * m.sq - 20 * m.sqv) * h; m.sq += m.sqv * h;
    m.hvx += ((tx - m.hx) * 300 - m.hvx * 11) * h; m.hvy += ((ty - m.hy) * 300 - m.hvy * 11) * h; m.hx += m.hvx * h; m.hy += m.hvy * h;
  }
  let tn, tf;
  if (gr) { tn = 0.3 + 0.78 * s; tf = -0.3 - 0.78 * s; }
  else if (vy > 0) { tn = PI - 0.72 + Math.sin(t * 20) * 0.08; tf = -(PI - 0.72) + Math.sin(t * 20 + 1) * 0.08; }
  else { const w = Math.sin(t * 34) * 0.36; tn = PI - 1.05 + w; tf = -(PI - 1.05) - w; }
  const f = Math.min(1, dt * 22); m.aN += (tn - m.aN) * f; m.aF += (tf - m.aF) * f;
  m.gx += (1.1 - m.gx) * Math.min(1, dt * 10); m.gy += ((gr ? 0 : vy > 0 ? -1.5 : 1.5) - m.gy) * Math.min(1, dt * 14);
  m.lean += ((gr ? 0.06 : clamp(-vy * 0.00019, -0.11, 0.16)) - m.lean) * Math.min(1, dt * 12);
  if (m.happy > 0) m.happy -= dt;
  if (t >= m.blinkAt && m.blinkT < 0) m.blinkT = 0;
  if (m.blinkT >= 0) { m.blinkT += dt; if (m.blinkT > 0.13) { m.blinkT = -1; m.blinkAt = t + 2.2 + Math.random() * 3.2; } }
  m.hx = clamp(m.hx, -9, 7); m.hy = clamp(m.hy, -9.5, 9);
}
function drawHat(x, tx, ty) { // origin = middle of the band
  x.fillStyle = 'rgba(70,0,18,.32)'; x.beginPath(); x.ellipse(0, 2.2, 9.8, 2.2, 0, 0, TAU); x.fill();
  x.fillStyle = hatG; x.beginPath(); x.moveTo(-8.8, -1.5); x.quadraticCurveTo(-8 + tx * 0.1, -9.5 + ty * 0.4, tx, ty); x.quadraticCurveTo(6 + tx * 0.4, -5.5 + ty * 0.5, 8.8, -1.5); x.closePath(); x.fill();
  x.fillStyle = '#fff6ee'; x.beginPath(); x.roundRect(-10, -3.1, 20, 5.4, 2.7); x.fill();
  x.fillStyle = 'rgba(190,120,120,.28)'; x.beginPath(); x.roundRect(-9, 0.1, 18, 2, 1); x.fill();
  x.fillStyle = '#f0d6cf'; x.beginPath(); x.arc(tx, ty, 3.8, 0, TAU); x.fill(); x.fillStyle = '#fffaf6'; x.beginPath(); x.arc(tx - 0.5, ty - 0.5, 3.1, 0, TAU); x.fill();
}
function drawMascot(x, ix, iy, S) {
  const m = mas, vy = S[4], gr = S[5] === 1, s = Math.sin(m.phase), c = Math.cos(m.phase);
  const stretch = vy > 0 ? 0.17 * clamp(vy / 560, 0, 1) : 0.1 * clamp(-vy / 900, 0, 1);
  const sy = (1 + stretch) * (1 - clamp(m.sq, -0.3, 0.4)), sx = clamp(1 / sy, 0.8, 1.32);
  x.save(); x.translate(ix, -iy); x.rotate(m.lean); x.scale(sx, sy);
  // legs
  const bob = gr ? -Math.abs(s) * 1.5 : 0;
  for (let i = 0; i < 2; i++) {
    const ph = i ? -1 : 1, lx = i ? 10.6 : -8.2;
    let ox, oy;
    if (gr) { ox = c * ph * 3.6; oy = Math.max(0, s * ph) * 4.2; } else if (vy > 0) { ox = ph * 1.2; oy = 2.4 + i * 1.2; } else { ox = ph * 3.4; oy = 1.6; }
    put(x, spr.leg, lx + ox, -oy);
  }
  // both arms sit behind the body, so they grow out of its edge
  x.save(); x.translate(20.2, -28.5 + bob); x.rotate(m.aF); put(x, spr.armF, 0, 0); x.restore();
  x.save(); x.translate(-19.8, -28.5 + bob); x.rotate(m.aN); put(x, spr.armN, 0, 0); x.restore();
  x.save(); x.translate(0, bob); put(x, spr.body, 0, 0);
  // face: three quarters, turned to the right
  const fx = 3.8, bl = m.blinkT >= 0 ? Math.sin(m.blinkT / 0.13 * PI) : 0, ey = -36.4 + m.gy * 0.7, ex = m.gx * 0.8;
  x.fillStyle = '#12030a';
  for (let i = 0; i < 2; i++) {
    const cx = fx + (i ? 8.7 : -8.2) + ex, ry = 2.55 * (1 - 0.9 * bl);
    x.beginPath(); x.ellipse(cx, ey, 2.15 - (i ? 0 : 0.15), ry, 0, 0, TAU); x.fill();
    if (bl < 0.5) { x.fillStyle = '#fff'; x.beginPath(); x.arc(cx - 0.7, ey - 0.95, 0.85, 0, TAU); x.fill(); x.globalAlpha = 0.6; x.beginPath(); x.arc(cx + 0.75, ey + 0.8, 0.4, 0, TAU); x.fill(); x.globalAlpha = 1; x.fillStyle = '#12030a'; }
  }
  const mx = fx + 0.4 + ex * 0.6, my = -30.8 + m.gy * 0.4;
  if (m.happy > 0) {
    x.fillStyle = '#2a010b'; x.beginPath(); x.moveTo(mx - 3.6, my - 1); x.quadraticCurveTo(mx, my + 0.3, mx + 3.6, my - 1); x.quadraticCurveTo(mx + 2.8, my + 4.2, mx, my + 4.2); x.quadraticCurveTo(mx - 2.8, my + 4.2, mx - 3.6, my - 1); x.fill();
    x.fillStyle = '#ff6f78'; x.beginPath(); x.ellipse(mx, my + 3.2, 1.7, 0.9, 0, 0, TAU); x.fill();
  } else if (!gr && vy < -80) { x.fillStyle = '#2a010b'; x.beginPath(); x.ellipse(mx, my + 0.8, 1.9, 2.5, 0, 0, TAU); x.fill(); }
  else { x.strokeStyle = '#3a0211'; x.lineWidth = 1.35; x.lineCap = 'round'; x.beginPath(); x.moveTo(mx - 2.7, my); x.lineTo(mx + 2.7, my); x.stroke(); }
  if (HAT) { x.save(); x.translate(2.4, -46.6); x.rotate(0.3); drawHat(x, HAT_TIP[0] + m.hx, HAT_TIP[1] + m.hy); x.restore(); }
  x.restore(); x.restore();
}
function drawBug(x, bx, top, dir, t, sx, sy, rot, ph) {
  x.save(); x.translate(bx, -top + 1.4); if (rot) x.rotate(rot); x.scale(0.38 * (dir > 0 ? -1 : 1) * sx, 0.38 * sy);
  const w = t * 9 + ph, bob = Math.abs(Math.sin(w)) * 2.4; x.translate(0, -bob);
  x.strokeStyle = '#0b0206'; x.lineWidth = 9; x.lineCap = 'round'; x.beginPath();
  const legs = [[-44, -14, -66, 0], [-20, -8, -28, 6], [20, -8, 28, 6], [44, -14, 66, 0]];
  for (let i = 0; i < 4; i++) { const [a, b, c, d] = legs[i], p = w + (i === 0 || i === 3 ? 0 : PI); x.moveTo(a, b); x.lineTo(c + Math.sin(p) * 7, d - Math.max(0, Math.cos(p)) * 8 + bob); }
  const sw = Math.sin(t * 3.4 + ph) * 7, sw2 = Math.sin(t * 3.4 + ph + 1.7) * 7;
  x.moveTo(-26, -74); x.quadraticCurveTo(-36 + sw * 0.5, -100, -58 + sw, -104 + Math.abs(sw) * 0.4); x.moveTo(-6, -80); x.quadraticCurveTo(-4 + sw2 * 0.4, -108, 18 + sw2, -116 + Math.abs(sw2) * 0.3);
  x.stroke();
  x.fillStyle = '#0b0206'; x.fill(BUG_BODY);
  x.lineWidth = 5; x.strokeStyle = '#5a1226'; x.stroke(BUG_WING);
  x.strokeStyle = 'rgba(255,106,85,.75)'; x.stroke(BUG_GLOSS);
  x.fillStyle = '#ffe9d6'; x.beginPath(); x.arc(-34, -34, 11, 0, TAU); x.fill();
  x.fillStyle = '#0b0206'; x.beginPath(); x.arc(-37, -33, 5, 0, TAU); x.fill();
  x.restore();
}

// ---------------------------------------------------------------- drawing
let W = 390, needRender = true;
function render(alpha, dt) {
  const { dpr, H } = V; W = V.W;
  const ix = li(prev[2], S[2], alpha), iy = li(prev[3], S[3], alpha), status = S[1];
  V.vw += (clamp(360 + (S[6] - 180) * 60 / 160, 360, 420) - V.vw) * (1 - Math.exp(-dt * 0.6));
  const sc = V.scale = Math.min(W / V.vw, H / 400), ps = sc / 3;
  V.camY += (clamp(iy * 0.5, 0, 90) - V.camY) * (1 - Math.exp(-dt * 3));
  const camY = V.camY, px = V.px, baseY = V.baseY;
  const shx = shake > 0.05 ? (Math.random() - 0.5) * 2 * shake : 0, shy = shake > 0.05 ? (Math.random() - 0.5) * 2 * shake : 0;
  g.setTransform(dpr, 0, 0, dpr, shx * dpr, shy * dpr);
  g.fillStyle = skyG; g.fillRect(-12, -12, W + 24, H + 24);
  // moon with halo: almost still
  const mxp = W * 0.648 - ix * 0.0006 * sc, myp = baseY - 500 * ps + camY * sc * 0.01;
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
  // the level, in world units (x right, y drawn as -y)
  g.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * (px - ix * sc + shx), dpr * (baseY + camY * sc + shy));
  const vl = ix - (px + 60) / sc, vr = ix + (W - px + 60) / sc, vb = (H - baseY) / sc - camY + 10;
  let under = NaN;
  for (let i = 0; i < 12; i++) {
    const p = 32 + 8 * i, x0 = li(prev[p], S[p], alpha), x1 = li(prev[p + 1], S[p + 1], alpha), top = S[p + 2];
    if (x1 < vl || x0 > vr) continue;
    if (ix + 14 > x0 && ix - 14 < x1 && top <= iy + 1 && !(top < under)) under = top;
    const a = Math.max(x0, vl - 20);
    g.translate(0, -top); g.fillStyle = bodyG; g.beginPath(); g.moveTo(a, vb + top); g.lineTo(a, 3 + 11 * (x0 > vl - 20)); // body, rounded shoulders
    if (x0 > vl - 20) g.arcTo(a, 3, a + 11, 3, 11);
    g.arcTo(x1, 3, x1, 14, 11); g.lineTo(x1, vb + top); g.fill();
    g.fillStyle = bleedG; g.fillRect(a, 12, x1 - a, 34);
    g.translate(0, top);
    if (x1 - x0 > 900) drawStartCap(x0, x1, top, vl, vr);
    else { const k = ensureCap(i, x1 - x0); g.drawImage(k.c, x0 - CM, -top - CM, k.c.width / k.d, k.c.height / k.d); }
  }
  // items, bugs
  for (let j = 0; j < 48; j++) {
    const q = 128 + 3 * j;
    if (S[q + 2] !== 1) continue;
    const x = li(prev[q], S[q], alpha), y = li(prev[q + 1], S[q + 1], alpha);
    if (x < vl || x > vr) continue;
    put(g, spr.token, x, -(y + Math.sin(anim * 3.2 + j * 1.7) * 2.4));
  }
  for (let i = 0; i < 12; i++) {
    const p = 32 + 8 * i; if (S[p + 3] !== 1) continue;
    const bx = li(prev[p + 4], S[p + 4], alpha); if (bx < vl - 30 || bx > vr + 30) continue;
    drawBug(g, bx, S[p + 2], S[p + 5], anim, 1, 1, 0, i * 1.3);
  }
  for (const b of BF) if (b.on) { const q = b.t < 0.14 ? b.t / 0.14 : 1; drawBug(g, b.x, b.y, b.dir, anim, 1 + 0.3 * q, 1 - 0.76 * q, b.rot, 0); }
  drawFx(g, false);
  // the mascot
  if (status !== 2) {
    if (under === under) put(g, spr.shadow, ix + 2, -under - 0.5, (1 - clamp((iy - under) / 60, 0, 1)) * 0.9);
    drawTrail(g, ix, iy, S[5] === 1, dt);
    put(g, spr.glow, ix, -(iy + 24), 1);
    drawMascot(g, ix, iy, S);
  }
  if (hatObj.on) { g.save(); g.translate(hatObj.x, -hatObj.y); g.rotate(hatObj.rot); drawHat(g, HAT_TIP[0], HAT_TIP[1] + (hatObj.rest ? 0 : -4 + Math.sin(hatObj.t * 9) * 3)); g.restore(); }
  drawFx(g, true);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function drawStartCap(x0, x1, top, vl, vr) { // pieces fixed to the world, then an end piece
  const P = spr.pieces, d = P.d, y = -top - CM, hh = P.strip.height / d, e = x1 - EW;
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
  np = 0; tc = 0; th = 0; hatObj.on = false; for (const b of BF) b.on = false; tLen = 20;
  Object.assign(mas, { sq: 0, sqv: 0, hx: 0, hy: 0, hvx: 0, hvy: 0, happy: 0, aN: 0.3, aF: -0.3, lean: 0.06 }); shake = 0; V.camY = 0; V.vw = 360; streak = 0;
}
function setHint(t) { if (t) el.hintText.textContent = t; el.hint.classList.toggle('off', !t); }
function setScore(n) { if (n !== lastScore) { lastScore = n; el.score.textContent = fmt(n); } }
function showBest() { el.best.textContent = best > 0 ? 'best ' + fmt(best) : ''; }
function start(seed, wait) {
  clearTimeout(endTimer); curSeed = seed >>> 0; wasm.init(curSeed, wait); S = wasm.S(); prev.set(S); resetFx();
  phase = wait ? 'wait' : 'run'; acc = 0; pend = 0; lastRunX = S[2]; lastScore = -1; setScore(0); showBest();
  document.body.classList.remove('dead'); el.end.classList.remove('on'); el.end.setAttribute('aria-hidden', 'true');
  setHint(wait ? 'tap to jump' : ''); needRender = true;
}
const newSeed = () => { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch { return (Math.random() * 4294967296) >>> 0; } };
function die() {
  phase = 'dead'; deadAt = performance.now(); document.body.classList.add('dead'); setHint('');
  const sc = Math.floor(S[9]), isNew = sc > best && sc > 0;
  const prevBest = best; if (sc > best) { best = sc; store.set('drip.best', String(best)); }
  endTimer = setTimeout(() => {
    el.endScore.textContent = fmt(sc);
    const n = fmt(sc).length - (fmt(sc).match(/,/g) || []).length * 0.55;
    el.endScore.style.fontSize = Math.min(260, V.H * 0.2, V.W * 0.88 / (0.62 * Math.max(n, 3.6))) + 'px';
    el.endBest.textContent = isNew ? 'new best' : 'best ' + fmt(prevBest); el.endBest.classList.toggle('new', isNew);
    el.shareText.textContent = 'share'; el.end.classList.add('on'); el.end.setAttribute('aria-hidden', 'false');
  }, 350);
  const x = S[2], y = S[3] + 22;
  for (let i = 0, n = few(32); i < n; i++) { const a = Math.random() * TAU, sp = rnd(110, 520) * (i < 8 ? 0.55 : 1); spawn(D_DROP, x + rnd(-7, 7), y + rnd(-9, 9), Math.cos(a) * sp, Math.abs(Math.sin(a)) * sp * 0.8 + 110, rnd(1.7, 2.6), i < 8 ? rnd(5.5, 8.5) : rnd(2.6, 6.2), 0, 1500, 2); }
  for (let i = 0, n = few(10); i < n; i++) { const a = Math.random() * TAU, sp = rnd(60, 220); spawn(D_DOT, x, y, Math.cos(a) * sp, Math.sin(a) * sp + 60, rnd(0.4, 0.8), rnd(1.2, 2.6), 0, 900); }
  spawn(D_RING, x, y, 0, 0, 0.5, 52, 3); spawn(D_RING, x, y, 0, 0, 0.34, 30, 4); spawn(D_FLASH, x, y, 0, 0, 0.32, 48);
  if (HAT) Object.assign(hatObj, { on: true, x: x + 2, y: S[3] + 49, vx: rnd(10, 40), vy: 150, rot: 0.3, vr: 0, t: 0, rest: false });
  shake = RM ? 0 : 6; sfx.burst();
}
function onEvents(ev) {
  const x = S[2], y = S[3];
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
    spawn(D_RING, ix, iy, 0, 0, 0.4, 24, 4); spawn(D_FLASH, ix, iy, 0, 0, 0.26, 24);
    for (let i = 0, n = few(8); i < n; i++) { const a = Math.random() * TAU; spawn(D_SPARK, ix + Math.cos(a) * 8, iy + Math.sin(a) * 8, Math.cos(a) * 170, Math.sin(a) * 170, rnd(0.32, 0.5), rnd(3.2, 5.6), 4); }
    el.score.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 240, easing: 'ease-out' });
  }
  if (ev & 8) for (let i = 0; i < 12; i++) {
    const p = 32 + 8 * i; if (prev[p + 3] !== 1 || S[p + 3] !== 2) continue;
    const bx = S[p + 4], top = S[p + 2]; tc = 0; tLen = Math.min(tLen, 24); mas.happy = 0.45; // the bounce cuts the ribbon, so it cannot fold into a V
    sfx.pop(); shake = Math.max(shake, RM ? 0 : 1.2);
    const b = BF.find(q => !q.on) || BF[0]; Object.assign(b, { on: true, x: bx, y: top, vx: S[p + 5] * 40 + rnd(-30, 30), vy: 140, rot: 0, vr: S[p + 5] * rnd(2, 5), t: 0, dir: S[p + 5] });
    spawn(D_RING, bx, top + 10, 0, 0, 0.35, 30, 3);
    for (let k = 0, n = few(8); k < n; k++) { const a = rnd(0.2, PI - 0.2), sp = rnd(90, 300); spawn(D_BIT, bx, top + 8, Math.cos(a) * sp, Math.sin(a) * sp, rnd(0.55, 0.9), rnd(1.4, 2.8), 2, 1100, 1, rnd(-12, 12)); }
    for (let k = 0, n = few(7); k < n; k++) { const a = rnd(0.2, PI - 0.2), sp = rnd(90, 280); spawn(D_DROP, bx, top + 8, Math.cos(a) * sp, Math.sin(a) * sp, rnd(0.5, 0.8), rnd(1.8, 3.6), 0, 1100, 1); }
  }
  if (ev & 16) die();
}
function runSteps(dt) {
  acc += Math.min(dt, 0.1);
  while (acc >= STEP && phase !== 'dead') {
    prev.set(S);
    const h = suppress ? 0 : isHeld() || pend ? 1 : 0; pend = 0;
    wasm.step(h);
    if (S[1] === 1 && phase === 'wait') { phase = 'run'; setHint(''); }
    trailPush(S[2], S[3]);
    onEvents(S[10]);
    acc -= STEP;
  }
  if (phase === 'dead') acc = 0;
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = last ? clamp((now - last) / 1000, 0, 0.1) : 0; last = now;
  if (phase === 'pause') { if (needRender) { render(1, 0); needRender = false; } return; }
  anim += dt; S = wasm.S();
  if (phase !== 'dead') runSteps(dt);
  const alpha = phase === 'dead' ? 1 : clamp(acc / STEP, 0, 1);
  // run effects that need frame time
  const ix = li(prev[2], S[2], alpha), iy = li(prev[3], S[3], alpha);
  updateMascot(dt, S); updateFx(dt, ix, iy); updateBugFall(dt);
  if (shake > 0) shake *= Math.exp(-dt * 11);
  if (phase !== 'dead' && S[5] === 1 && S[1] !== 2 && Math.abs(S[2] - lastRunX) > (RM ? 40 : 13)) { // splashes and dots left on the cap
    lastRunX = S[2]; const top = S[3];
    spawn(D_STAIN, S[2] - 12 - Math.random() * 8, top, 0, 0, rnd(0.5, 0.9), rnd(1.1, 2.6), 0);
    if (!RM && Math.random() < 0.7) spawn(D_DROP, S[2] - 10, top + 1, rnd(-70, -10), rnd(60, 140), rnd(0.3, 0.55), rnd(1.1, 2.3), 0, 900, 1);
  }
  if (hatObj.on && !hatObj.rest) { const h = hatObj; h.t += dt; h.vy = Math.max(h.vy - 900 * dt, -95); h.vx *= 1 - dt * 0.8; h.x += (h.vx + Math.sin(h.t * 5) * 42) * dt; const y0 = h.y; h.y += h.vy * dt; h.rot = 0.3 + Math.sin(h.t * 5 + 1) * 0.55; const t = groundAt(h.x, y0 - 3, h.y - 3); if (t === t) { h.y = t + 3; h.rest = true; h.rot = 0.22; } if (h.y < -500) h.on = false; }
  drips(dt, ix);
  setScore(Math.floor(S[9]));
  render(alpha, dt);
}
let dripT = 0;
function drips(dt, ix) { // now and then a bulb lets go of a drop
  if ((dripT -= dt) > 0 || phase === 'dead') return; dripT = RM ? 1.2 : rnd(0.18, 0.4);
  const i = (Math.random() * 12) | 0, p = 32 + 8 * i, k = caps[i];
  if (!k.drips.length || S[p + 1] < ix - 200 || S[p] > ix + 600 || S[p + 1] - S[p] > 900) return;
  const d = k.drips[(Math.random() * k.drips.length) | 0];
  if (d.L > 14) spawn(D_DROP, S[p] + d.cx, S[p + 2] - CT - d.L + d.r, rnd(-3, 3), -10, rnd(0.7, 1.1), d.r * 0.75, 0, 650);
}

// ---------------------------------------------------------------- input
function onPress() {
  ensureAudio();
  if (phase === 'dead') { if (performance.now() - deadAt >= 350) { start(newSeed(), 0); suppress = true; } return; }
  if (phase === 'pause') { phase = S[1] === 0 ? 'wait' : 'run'; last = 0; acc = 0; setHint(S[1] === 0 ? 'tap to jump' : ''); suppress = true; return; }
  if (!suppress) pend = 1;
}
const onRelease = () => { if (!isHeld()) suppress = false; };
const releaseAll = () => { ptrs.clear(); keys.clear(); onRelease(); };
function pause() {
  releaseAll();
  if (phase === 'run') { phase = 'pause'; setHint('tap to go on'); needRender = true; }
}
function bindInput() {
  const stage = document.body, inBtn = e => e.target.closest?.('button');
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
    if (inBtn(e) || (e.code !== 'Space' && e.code !== 'ArrowUp')) return;
    e.preventDefault(); if (e.repeat) return; keys.add(e.code); onPress();
  });
  window.addEventListener('keyup', e => { if (keys.delete(e.code)) onRelease(); });
  window.addEventListener('blur', releaseAll); document.addEventListener('mouseleave', releaseAll);
  window.addEventListener('pagehide', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); actx?.suspend?.().catch(() => {}); } else if (actx && actx.state === 'suspended') actx.resume().catch(() => {}); });
  // buttons: a mouse click must not leave the button holding the space bar
  for (const b of [el.mute, el.share]) b.addEventListener('click', e => { if (e.detail > 0) b.blur(); });
  el.mute.addEventListener('click', () => { muted = !muted; store.set('drip.mute', muted ? '1' : '0'); if (master) master.gain.value = muted ? 0 : 0.3; showMute(); ensureAudio(); });
  el.share.addEventListener('click', share);
}
function showMute() { el.mute.setAttribute('aria-pressed', muted); el.mute.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound'); }
let copiedT = 0;
async function share() {
  const url = location.origin + location.pathname, text = `I ran ${fmt(S[9])} in Drip. Can you beat it?`;
  if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  let ok = false;
  try { await navigator.clipboard.writeText(text + ' ' + url); ok = true; } catch {}
  if (!ok) { const t = document.createElement('textarea'); t.value = text + ' ' + url; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; document.body.appendChild(t); t.select(); t.setSelectionRange(0, 9999); try { ok = document.execCommand('copy'); } catch {} t.remove(); }
  if (ok) { el.shareText.textContent = 'copied'; clearTimeout(copiedT); copiedT = setTimeout(() => (el.shareText.textContent = 'share'), 1500); }
}

// ---------------------------------------------------------------- boot
async function boot() {
  try {
    wasm = await loadWasm();
    layout();
    const q = new URLSearchParams(location.search).get('seed'); curSeed = q !== null && q !== '' && !isNaN(+q) ? +q >>> 0 : newSeed();
    start(curSeed, 1);
  } catch (e) { $('fail').style.display = 'flex'; document.querySelectorAll('#hud,#hint,#mute,#end,canvas').forEach(n => (n.style.display = 'none')); return; }
  window.drip = { S: () => wasm.S(), get seed() { return curSeed; }, restart: (seed, wait) => { start(seed, wait ? 1 : 0); } };
  bindInput(); showMute();
  let rz = 0; const resize = () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { const r = cv.parentNode.getBoundingClientRect(); if (r.width !== V.W || r.height !== V.H || Math.min(devicePixelRatio || 1, 2) !== V.dpr) layout(); }); };
  new ResizeObserver(resize).observe(cv.parentNode); window.addEventListener('resize', resize); window.addEventListener('orientationchange', resize);
  document.fonts?.load?.('800 40px Geist'); document.fonts?.load?.('500 16px Geist');
  hatG = g.createLinearGradient(-10, -14, 10, 0); hatG.addColorStop(0, '#ff3a4a'); hatG.addColorStop(1, '#b90f2a');
  requestAnimationFrame(frame);
}
boot();
