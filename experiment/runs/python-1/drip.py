"""Drip: the rules of the jump-and-run game (see SPEC.md). All state lives in the 320-slot list."""
import math

DT = 1 / 120
JUMP_V, G_HOLD, G_CUT, G_FALL, MAX_FALL = 560, 1200, 3600, 2200, 900
COYOTE, BUFFER = 0.09, 0.12
FOOT, BODY_H, STEP_UP, BUG_H, BUG_SPEED = 14, 44, 12, 26, 30
BOUNCE_V, ITEM_R, DEATH_Y = 460, 14, -120
H = JUMP_V ** 2 / (2 * G_HOLD)  # height of a full jump
UP = JUMP_V / G_HOLD  # time a full jump rises

TIME, STATUS, X, Y, VY, GROUNDED, SPEED, DIST, DROPS, SCORE, EVENTS, CAUSE = range(12)
RNG, BUF, COY, BOUNCE, PREV_HELD = range(12, 17)  # our own slots
PILLARS, ITEMS = range(32, 128, 8), range(128, 272, 3)
M32 = 0xFFFFFFFF


def speed_at(d):
    return min(340, 190 + d / 200)


def mix(z):  # murmur3 finalizer
    z = ((z ^ (z >> 16)) * 0x85EBCA6B) & M32
    z = ((z ^ (z >> 13)) * 0xC2B2AE35) & M32
    return z ^ (z >> 16)


def rand(s, lo=0.0, hi=1.0):
    z = (int(s[RNG]) + 0x9E3779B9) & M32
    s[RNG] = float(z)
    return lo + (hi - lo) * mix(z) / 4294967296


def under(s, x, y, tol):
    """Record offset of the pillar under the feet with top - tol <= y <= top, or -1."""
    for p in PILLARS:
        top = s[p + 2]
        if top - tol <= y <= top and x + FOOT > s[p] and x - FOOT < s[p + 1]:
            return p
    return -1


def make_pillar(s, slot, allow_bug):
    """Overwrite pillar `slot` (and its 4 items) with a new one after the rightmost pillar."""
    a = max(PILLARS, key=lambda p: s[p + 1])
    ax1, atop = s[a + 1], s[a + 2]
    d = s[DIST] + (ax1 - s[X])
    v, k = speed_at(d), min(1.0, d / 30000)
    top = min(140.0, max(0.0, atop + rand(s, -(40 + 50 * k), 30 + 30 * k)))
    air = UP + math.sqrt(2 * (H - (top - atop)) / G_FALL)
    reach = v * air
    gap = reach * rand(s, 0.35 + 0.15 * k, 0.55 + 0.20 * k)
    bug = rand(s) < 0.25 + 0.35 * k and allow_bug
    width = v * rand(s, 1.3 - 0.4 * k, 2.0 - 0.6 * k)
    x0 = ax1 + gap
    if bug:
        width = max(width, 1.5 * v + 60)
    x1 = x0 + width
    bmin, bmax = x0 + 0.6 * v, x1 - 0.9 * v
    bx, bdir = rand(s, bmin, bmax), 1.0 if rand(s) < 0.5 else -1.0
    p = 32 + 8 * slot
    s[p:p + 8] = [x0, x1, top, 1.0 if bug else 0.0, bx, bdir, bmin, bmax] if bug else [x0, x1, top, 0.0, 0.0, 1.0, 0.0, 0.0]
    j = 128 + 12 * slot
    s[j:j + 12] = [0.0] * 12
    if rand(s) < 0.7:
        sx = ax1 - (reach - gap) / 2
        for n, m in enumerate((0.30, 0.45, 0.60, 0.75)):
            t = m * air
            h = JUMP_V * t - G_HOLD / 2 * t * t if t < UP else H - G_FALL / 2 * (t - UP) ** 2
            s[j + 3 * n:j + 3 * n + 3] = [sx + v * t, atop + h + BODY_H / 2, 1.0]


def drip_init(s, seed, wait):
    s[:] = [0.0] * 320
    s[RNG] = float(mix((seed + 0x7F4A7C15) & M32))
    s[STATUS] = 0.0 if wait else 1.0
    s[GROUNDED], s[SPEED] = 1.0, 190.0
    s[32:40] = [-600.0, 700.0 if wait else 420.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0]
    for i in range(1, 12):
        make_pillar(s, i, i > 2)


def drip_step(s, held):
    s[EVENTS] = 0.0
    if s[STATUS] == 2:
        return
    ev = 0
    s[TIME] += DT
    held = 1.0 if held else 0.0
    if held and not s[PREV_HELD]:
        s[BUF] = BUFFER
        s[STATUS] = max(s[STATUS], 1.0)
    s[PREV_HELD] = held

    # jump
    if s[BUF] > 0 and (s[GROUNDED] or s[COY] > 0):
        s[VY], s[GROUNDED], s[BUF], s[COY] = JUMP_V, 0.0, 0.0, 0.0
        ev |= 1

    # run (while waiting the ground runs along instead)
    x0, y = s[X], s[Y]
    s[SPEED] = speed = speed_at(s[DIST])
    dx = speed * DT
    if s[STATUS] == 0:
        own = under(s, x0, y, 0)
        for p in PILLARS:
            for q in ((1,) if p == own else (0, 1, 4, 6, 7)):
                s[p + q] += dx
        for j in ITEMS:
            s[j] += dx
    x = x0 + dx

    # wall
    for p in PILLARS:
        if y < s[p + 2] - STEP_UP and x + FOOT > s[p] and x - FOOT < s[p + 1]:
            x = s[p] - FOOT
    s[X] = x
    if s[STATUS] == 1:
        s[DIST] += x - x0

    # up and down
    if s[GROUNDED] and under(s, x, y, 0) < 0:
        s[GROUNDED], s[COY] = 0.0, COYOTE
    if not s[GROUNDED]:
        vy = s[VY]
        g = (G_HOLD if held or s[BOUNCE] else G_CUT) if vy > 0 else G_FALL
        s[VY] = vy = max(vy - g * DT, -MAX_FALL)
        y += vy * DT
        p = under(s, x, y, STEP_UP) if vy <= 0 else -1
        if p >= 0:
            y = s[p + 2]
            s[VY], s[GROUNDED], s[BOUNCE] = 0.0, 1.0, 0.0
            ev |= 2
        s[Y] = y

    # timers
    s[BUF] = max(0.0, s[BUF] - DT)
    s[COY] = max(0.0, s[COY] - DT)

    # bugs
    dead = 0
    for p in PILLARS:
        if s[p + 3] != 1:
            continue
        bx = s[p + 4] + s[p + 5] * BUG_SPEED * DT
        if bx >= s[p + 7]:
            bx, s[p + 5] = s[p + 7], -1.0
        elif bx <= s[p + 6]:
            bx, s[p + 5] = s[p + 6], 1.0
        s[p + 4] = bx
        top = s[p + 2]
        if y < top + BUG_H and y + BODY_H > top:
            dist = abs(x - bx)
            if not s[GROUNDED] and s[VY] < 0 and y >= top + BUG_H - 14 and dist < 34:
                s[p + 3], s[VY], s[BOUNCE] = 2.0, BOUNCE_V, 1.0
                ev |= 8
            elif dist < 26:
                dead, s[CAUSE] = 1, 2.0

    # items
    for j in ITEMS:
        if s[j + 2] == 1 and abs(x - s[j]) < FOOT + ITEM_R and y - ITEM_R < s[j + 1] < y + BODY_H + ITEM_R:
            s[j + 2] = 2.0
            s[DROPS] += 1
            ev |= 4

    if y < DEATH_Y and not dead:
        dead, s[CAUSE] = 1, 1.0
    if dead:
        s[STATUS] = 2.0
        ev |= 16
    s[EVENTS] = float(ev)
    s[SCORE] = float(math.floor(s[DIST] / 10) + 5 * s[DROPS])

    # keep the level going
    if not dead:
        stale = sorted((p for p in PILLARS if s[p + 1] < x - 400), key=lambda p: s[p + 1])
        for p in stale:
            make_pillar(s, (p - 32) // 8, True)
