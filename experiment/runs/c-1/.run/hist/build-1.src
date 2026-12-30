/* Drip rules. All state lives in the 320 doubles of `state`. */
#include <stdint.h>
#include <math.h>

#define DT (1.0 / 120.0)
#define FOOT 14.0
#define BODY_H 44.0
#define STEP_UP 12.0
#define BUG_H 26.0
#define BUG_SPEED 30.0
#define BOUNCE_V 460.0
#define ITEM_R 14.0
#define DEATH_Y (-120.0)
#define JUMP_V 560.0
#define G_HOLD 1200.0
#define G_CUT 3600.0
#define G_FALL 2200.0
#define MAX_FALL 900.0
#define COYOTE 0.09
#define BUFFER 0.12

/* my own slots */
#define PREV 12   /* held in the previous step */
#define BUF 13    /* jump buffer timer */
#define COY 14    /* coyote timer */
#define BOUNCE 15 /* 1 during a bounce */
#define RNG 16    /* random generator state (uint32) */

static double speed_at(double d) {
    double v = 190.0 + d / 200.0;
    return v < 340.0 ? v : 340.0;
}

static uint32_t mix(uint32_t h) {
    h ^= h >> 16; h *= 0x85ebca6bu; h ^= h >> 13; h *= 0xc2b2ae35u; h ^= h >> 16;
    return h;
}

/* mulberry32, state kept in the block */
static double rnd(double *S) {
    uint32_t a = (uint32_t)S[RNG] + 0x6D2B79F5u;
    S[RNG] = (double)a;
    uint32_t t = (a ^ (a >> 15)) * (a | 1u);
    t ^= t + (t ^ (t >> 7)) * (t | 61u);
    t ^= t >> 14;
    return (double)t / 4294967296.0;
}

static double between(double *S, double lo, double hi) { return lo + (hi - lo) * rnd(S); }

/* Make record r as the pillar after record a. */
static void make_pillar(double *S, int r, int a, int bug_ok) {
    double *A = S + 32 + 8 * a, *B = S + 32 + 8 * r, *it = S + 128 + 12 * r;
    double ax1 = A[1], atop = A[2];
    double dA = S[7] + (ax1 - S[2]);
    double v = speed_at(dA), k = dA / 30000.0;
    if (k > 1.0) k = 1.0;
    if (k < 0.0) k = 0.0;
    const double H = JUMP_V * JUMP_V / (2.0 * G_HOLD), up = JUMP_V / G_HOLD;

    double top = atop + between(S, -(40.0 + 50.0 * k), 30.0 + 30.0 * k);
    if (top < 0.0) top = 0.0;
    if (top > 140.0) top = 140.0;
    double rise = top - atop;
    double air = up + sqrt(2.0 * (H - rise) / G_FALL);
    double reach = v * air;
    double gap = reach * between(S, 0.35 + 0.15 * k, 0.55 + 0.20 * k);
    double x0 = ax1 + gap;
    int bug = rnd(S) < 0.25 + 0.35 * k && bug_ok;
    double w = v * between(S, 1.3 - 0.4 * k, 2.0 - 0.6 * k);
    if (bug && w < 1.5 * v + 60.0) w = 1.5 * v + 60.0;
    double x1 = x0 + w;
    double bmin = 0, bmax = 0, bx = 0, dir = 0;
    double r1 = rnd(S), r2 = rnd(S);
    if (bug) {
        bmin = x0 + 0.6 * v;
        bmax = x1 - 0.9 * v;
        bx = bmin + (bmax - bmin) * r1;
        dir = r2 < 0.5 ? -1.0 : 1.0;
    }
    B[0] = x0; B[1] = x1; B[2] = top; B[3] = bug ? 1.0 : 0.0;
    B[4] = bx; B[5] = dir; B[6] = bmin; B[7] = bmax;

    int has = rnd(S) < 0.7;
    double sx = ax1 - (reach - gap) / 2.0;
    static const double M[4] = {0.30, 0.45, 0.60, 0.75};
    for (int j = 0; j < 4; j++) {
        if (!has) { it[3 * j] = 0; it[3 * j + 1] = 0; it[3 * j + 2] = 0; continue; }
        double t = M[j] * air;
        double h = t < up ? JUMP_V * t - 0.5 * G_HOLD * t * t : H - 0.5 * G_FALL * (t - up) * (t - up);
        it[3 * j] = sx + v * t;
        it[3 * j + 1] = atop + h + BODY_H / 2.0;
        it[3 * j + 2] = 1.0;
    }
}

void drip_init(double *S, uint32_t seed, uint32_t wait) {
    for (int i = 0; i < 320; i++) S[i] = 0.0;
    S[RNG] = (double)mix(seed + 0x9E3779B9u);
    S[1] = wait ? 0.0 : 1.0;
    S[5] = 1.0;
    S[6] = 190.0;
    S[32] = -1000.0;
    S[33] = wait ? 700.0 : 420.0;
    for (int r = 1; r < 12; r++) make_pillar(S, r, r - 1, r >= 3);
}

void drip_step(double *S, uint32_t held_in) {
    S[10] = 0.0;
    if (S[1] == 2.0) return;
    int held = held_in != 0, ev = 0, ended = 0, cause = 0;

    /* 2-3 time, press, start */
    S[0] += DT;
    int press = held && S[PREV] == 0.0;
    S[PREV] = held ? 1.0 : 0.0;
    if (press) S[BUF] = BUFFER;
    if (S[1] == 0.0 && press) S[1] = 1.0;

    /* 4 jump */
    if (S[BUF] > 0.0 && (S[5] != 0.0 || S[COY] > 0.0)) {
        S[4] = JUMP_V; S[5] = 0.0; ev |= 1; S[BUF] = 0.0; S[COY] = 0.0; S[BOUNCE] = 0.0;
    }

    /* 5 run */
    double speed = speed_at(S[7]), dx = speed * DT, x_old = S[2];
    S[6] = speed;
    int waiting = S[1] == 0.0, stand = -1;
    if (waiting) {
        for (int i = 0; i < 12; i++) {
            double *p = S + 32 + 8 * i;
            if (x_old + FOOT > p[0] && x_old - FOOT < p[1] && fabs(p[2] - S[3]) < 1e-9) { stand = i; break; }
        }
    }
    S[2] += dx;
    if (waiting) {
        for (int i = 0; i < 12; i++) {
            double *p = S + 32 + 8 * i;
            if (i != stand) {
                p[0] += dx;
                if (p[3] != 0.0) { p[4] += dx; p[6] += dx; p[7] += dx; }
            }
            p[1] += dx;
        }
        for (int j = 0; j < 48; j++) if (S[128 + 3 * j + 2] != 0.0) S[128 + 3 * j] += dx;
    }

    /* 6 wall */
    for (int i = 0; i < 12; i++) {
        double *p = S + 32 + 8 * i;
        if (S[2] + FOOT > p[0] && S[2] - FOOT < p[1] && S[3] < p[2] - STEP_UP) S[2] = p[0] - FOOT;
    }
    if (S[1] == 1.0) S[7] += S[2] - x_old;

    /* 7 up and down */
    if (S[5] != 0.0) {
        int under = 0;
        for (int i = 0; i < 12; i++) {
            double *p = S + 32 + 8 * i;
            if (fabs(p[2] - S[3]) < 1e-9 && S[2] + FOOT > p[0] && S[2] - FOOT < p[1]) { under = 1; break; }
        }
        if (!under) { S[5] = 0.0; S[COY] = COYOTE; }
    }
    if (S[5] == 0.0) {
        double vy = S[4], g;
        if (vy > 0.0) g = (held || S[BOUNCE] != 0.0) ? G_HOLD : G_CUT;
        else g = G_FALL;
        vy -= g * DT;
        if (vy < -MAX_FALL) vy = -MAX_FALL;
        S[3] += vy * DT;
        S[4] = vy;
        if (vy <= 0.0) {
            int found = 0; double best = 0;
            for (int i = 0; i < 12; i++) {
                double *p = S + 32 + 8 * i;
                if (S[2] + FOOT > p[0] && S[2] - FOOT < p[1] && p[2] - STEP_UP <= S[3] && S[3] <= p[2]) {
                    if (!found || p[2] > best) { best = p[2]; found = 1; }
                }
            }
            if (found) { S[3] = best; S[4] = 0.0; S[5] = 1.0; ev |= 2; S[BOUNCE] = 0.0; }
        }
    }

    /* 8 timers */
    S[BUF] = S[BUF] > DT ? S[BUF] - DT : 0.0;
    S[COY] = S[COY] > DT ? S[COY] - DT : 0.0;

    /* 9 bugs walk */
    for (int i = 0; i < 12; i++) {
        double *p = S + 32 + 8 * i;
        if (p[3] != 1.0) continue;
        double bx = p[4] + p[5] * BUG_SPEED * DT;
        if (bx >= p[7]) { bx = p[7]; p[5] = -1.0; }
        else if (bx <= p[6]) { bx = p[6]; p[5] = 1.0; }
        p[4] = bx;
    }

    /* 10 touching a bug */
    for (int i = 0; i < 12; i++) {
        double *p = S + 32 + 8 * i;
        if (p[3] != 1.0) continue;
        double top = p[2], d = fabs(S[2] - p[4]), y = S[3];
        if (y < top + BUG_H && y + BODY_H > top) {
            if (S[5] == 0.0 && S[4] < 0.0 && y >= top + BUG_H - 14.0 && d < 34.0) {
                p[3] = 2.0; S[4] = BOUNCE_V; ev |= 8; S[BOUNCE] = 1.0;
            } else if (d < 26.0) {
                if (!ended) cause = 2;
                ended = 1;
            }
        }
    }

    /* 11 items */
    for (int j = 0; j < 48; j++) {
        double *q = S + 128 + 3 * j;
        if (q[2] == 1.0 && fabs(S[2] - q[0]) < FOOT + ITEM_R && q[1] > S[3] - ITEM_R && q[1] < S[3] + BODY_H + ITEM_R) {
            q[2] = 2.0; S[8] += 1.0; ev |= 4;
        }
    }

    /* 12 falling */
    if (S[3] < DEATH_Y) { if (!ended) cause = 1; ended = 1; }

    /* 13 end */
    if (ended) { S[1] = 2.0; S[11] = (double)cause; ev |= 16; }

    /* 14 score */
    S[9] = floor(S[7] / 10.0) + 5.0 * S[8];
    S[10] = (double)ev;

    /* 15 level */
    if (!ended) {
        for (int r = 0; r < 12; r++) {
            if (S[33 + 8 * r] < S[2] - 400.0) {
                int a = 0;
                for (int i = 1; i < 12; i++) if (S[33 + 8 * i] > S[33 + 8 * a]) a = i;
                make_pillar(S, r, a, 1);
            }
        }
    }
}
