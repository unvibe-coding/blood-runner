// Drip rules. My slots: 12 jump buffer, 13 coyote timer, 14 bounce flag, 15 previous held, 16 random state.
const DT: f64 = 1.0 / 120.0;
const FOOT: f64 = 14.0;
const BODY_H: f64 = 44.0;
const STEP_UP: f64 = 12.0;
const BUG_H: f64 = 26.0;
const BUG_SPEED: f64 = 30.0;
const BOUNCE_V: f64 = 460.0;
const ITEM_R: f64 = 14.0;
const DEATH_Y: f64 = -120.0;
const JUMP_V: f64 = 560.0;
const G_HOLD: f64 = 1200.0;
const G_CUT: f64 = 3600.0;
const G_FALL: f64 = 2200.0;
const MAX_FALL: f64 = 900.0;
const COYOTE: f64 = 0.09;
const BUFFER: f64 = 0.12;
const H: f64 = JUMP_V * JUMP_V / (2.0 * G_HOLD);

fn p(i: usize) -> usize { 32 + 8 * i }

fn speed_at(d: f64) -> f64 { (190.0 + d / 200.0).min(340.0) }

// mulberry32, its 32-bit state lives in slot 16
fn rnd(s: &mut [f64]) -> f64 {
    let mut z = (s[16] as u32).wrapping_add(0x6D2B79F5);
    s[16] = z as f64;
    z = (z ^ (z >> 15)).wrapping_mul(z | 1);
    z ^= z.wrapping_add((z ^ (z >> 7)).wrapping_mul(z | 61));
    (z ^ (z >> 14)) as f64 / 4294967296.0
}

// Writes pillar `i` (and its 4 items) as the one that follows a pillar ending at a_x1 with height a_top.
fn make_pillar(s: &mut [f64], i: usize, a_x1: f64, a_top: f64, d_a: f64, bug_ok: bool) {
    let v = speed_at(d_a);
    let k = (d_a / 30000.0).clamp(0.0, 1.0);
    let top = (a_top - (40.0 + 50.0 * k) + rnd(s) * (70.0 + 80.0 * k)).clamp(0.0, 140.0);
    let up = JUMP_V / G_HOLD;
    let air = up + (2.0 * (H - (top - a_top)) / G_FALL).sqrt();
    let reach = v * air;
    let gap = reach * (0.35 + 0.15 * k + rnd(s) * (0.2 + 0.05 * k));
    let x0 = a_x1 + gap;
    let bug = rnd(s) < 0.25 + 0.35 * k && bug_ok;
    let mut w = v * (1.3 - 0.4 * k + rnd(s) * (0.7 - 0.2 * k));
    if bug { w = w.max(1.5 * v + 60.0); }
    let x1 = x0 + w;
    let (bmin, bmax) = (x0 + 0.6 * v, x1 - 0.9 * v);
    let bx = bmin + rnd(s) * (bmax - bmin);
    let dir = if rnd(s) < 0.5 { -1.0 } else { 1.0 };
    let q = p(i);
    if bug {
        s[q..q + 8].copy_from_slice(&[x0, x1, top, 1.0, bx, dir, bmin, bmax]);
    } else {
        s[q..q + 8].copy_from_slice(&[x0, x1, top, 0.0, 0.0, 0.0, 0.0, 0.0]);
    }
    let with_items = rnd(s) < 0.7;
    let sx = a_x1 - (reach - gap) / 2.0;
    for (m, f) in [0.30, 0.45, 0.60, 0.75].into_iter().enumerate() {
        let t = f * air;
        let h = if t < up { JUMP_V * t - 0.5 * G_HOLD * t * t } else { H - 0.5 * G_FALL * (t - up) * (t - up) };
        let it = 128 + 12 * i + 3 * m;
        let rec = if with_items { [sx + v * t, a_top + h + BODY_H / 2.0, 1.0] } else { [0.0; 3] };
        s[it..it + 3].copy_from_slice(&rec);
    }
}

pub fn drip_init(s: &mut [f64], seed: u32, wait: u32) {
    s.fill(0.0);
    let mut z = seed.wrapping_add(0x9E3779B9);
    z ^= z >> 16;
    z = z.wrapping_mul(0x85EBCA6B);
    z ^= z >> 13;
    z = z.wrapping_mul(0xC2B2AE35);
    z ^= z >> 16;
    s[16] = z as f64;
    s[1] = if wait != 0 { 0.0 } else { 1.0 };
    s[5] = 1.0;
    s[6] = 190.0;
    s[32] = -1000.0;
    s[33] = if wait != 0 { 700.0 } else { 420.0 };
    for i in 1..12 {
        let a = p(i - 1);
        let (x1, top) = (s[a + 1], s[a + 2]);
        make_pillar(s, i, x1, top, x1, i >= 3);
    }
}

pub fn drip_step(s: &mut [f64], held: u32) {
    s[10] = 0.0;
    if s[1] == 2.0 { return; }
    let mut ev = 0u32;
    let mut end = 0.0; // cause of death in this step
    s[0] += DT;
    let h = held != 0;
    if h && s[15] == 0.0 {
        s[12] = BUFFER;
        if s[1] == 0.0 { s[1] = 1.0; }
    }
    s[15] = if h { 1.0 } else { 0.0 };

    // jump
    if s[12] > 0.0 && (s[5] != 0.0 || s[13] > 0.0) {
        s[4] = JUMP_V; s[5] = 0.0; s[12] = 0.0; s[13] = 0.0; s[14] = 0.0;
        ev |= 1;
    }

    // run
    let speed = speed_at(s[7]);
    s[6] = speed;
    let x_old = s[2];
    let dx = speed * DT;
    s[2] += dx;
    if s[1] == 0.0 {
        let stand = (0..12).find(|&i| {
            let q = p(i);
            s[5] != 0.0 && s[q + 2] == s[3] && x_old + FOOT > s[q] && x_old - FOOT < s[q + 1]
        });
        for i in 0..12 {
            let q = p(i);
            if Some(i) == stand { s[q + 1] += dx; } else { for o in [0, 1, 4, 6, 7] { s[q + o] += dx; } }
        }
        for j in 0..48 { s[128 + 3 * j] += dx; }
    }

    // wall
    for i in 0..12 {
        let q = p(i);
        if s[2] + FOOT > s[q] && s[2] - FOOT < s[q + 1] && s[3] < s[q + 2] - STEP_UP { s[2] = s[q] - FOOT; }
    }
    if s[1] == 1.0 { s[7] += s[2] - x_old; }

    // up and down
    if s[5] != 0.0 {
        let under = (0..12).any(|i| { let q = p(i); s[q + 2] == s[3] && s[2] + FOOT > s[q] && s[2] - FOOT < s[q + 1] });
        if !under { s[5] = 0.0; s[13] = COYOTE; }
    }
    if s[5] == 0.0 {
        let g = if s[4] > 0.0 { if h || s[14] != 0.0 { G_HOLD } else { G_CUT } } else { G_FALL };
        s[4] = (s[4] - g * DT).max(-MAX_FALL);
        s[3] += s[4] * DT;
        if s[4] <= 0.0 {
            let mut best: Option<f64> = None;
            for i in 0..12 {
                let q = p(i);
                let top = s[q + 2];
                if s[2] + FOOT > s[q] && s[2] - FOOT < s[q + 1] && top - STEP_UP <= s[3] && s[3] <= top && best.is_none_or(|b| top > b) { best = Some(top); }
            }
            if let Some(top) = best { s[3] = top; s[4] = 0.0; s[5] = 1.0; s[14] = 0.0; ev |= 2; }
        }
    }

    // timers
    s[12] = (s[12] - DT).max(0.0);
    s[13] = (s[13] - DT).max(0.0);

    // bugs walk
    for i in 0..12 {
        let q = p(i);
        if s[q + 3] == 1.0 {
            let bx = s[q + 4] + s[q + 5] * BUG_SPEED * DT;
            if bx > s[q + 7] { s[q + 4] = s[q + 7]; s[q + 5] = -1.0; }
            else if bx < s[q + 6] { s[q + 4] = s[q + 6]; s[q + 5] = 1.0; }
            else { s[q + 4] = bx; }
        }
    }

    // touching a bug
    for i in 0..12 {
        let q = p(i);
        if s[q + 3] != 1.0 { continue; }
        let (top, dx, y) = (s[q + 2], (s[2] - s[q + 4]).abs(), s[3]);
        if y < top + BUG_H && y + BODY_H > top {
            if s[5] == 0.0 && s[4] < 0.0 && y >= top + BUG_H - 14.0 && dx < 34.0 {
                s[q + 3] = 2.0; s[4] = BOUNCE_V; s[14] = 1.0; ev |= 8;
            } else if dx < 26.0 && end == 0.0 {
                end = 2.0;
            }
        }
    }

    // items
    for j in 0..48 {
        let q = 128 + 3 * j;
        if s[q + 2] == 1.0 && (s[2] - s[q]).abs() < FOOT + ITEM_R && s[3] - ITEM_R < s[q + 1] && s[q + 1] < s[3] + BODY_H + ITEM_R {
            s[q + 2] = 2.0; s[8] += 1.0; ev |= 4;
        }
    }

    // falling
    if s[3] < DEATH_Y && end == 0.0 { end = 1.0; }
    if end != 0.0 { s[1] = 2.0; s[11] = end; ev |= 16; }
    s[10] = ev as f64;
    s[9] = (s[7] / 10.0).floor() + 5.0 * s[8];

    // keep the level going
    if end == 0.0 {
        for i in 0..12 {
            if s[p(i) + 1] < s[2] - 400.0 {
                let mut a = if i == 0 { 1 } else { 0 };
                for j in 0..12 { if j != i && s[p(j) + 1] > s[p(a) + 1] { a = j; } }
                let (x1, top) = (s[p(a) + 1], s[p(a) + 2]);
                make_pillar(s, i, x1, top, s[7] + (x1 - s[2]), true);
            }
        }
    }
}
