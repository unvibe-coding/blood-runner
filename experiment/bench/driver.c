/* Speed of one implementation, native. First a simple player plays N steps (a game ends after 200 s at the latest) and its button is recorded (not timed);
   then exactly those games are replayed 15 times against the clock. Prints nanoseconds per step, best and middle round.
   Blood and the Rust wrapper take pointer and length: compile with -DSLICE. */
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#ifdef SLICE
void drip_init(double *s, size_t n, uint32_t seed, uint32_t wait); void drip_step(double *s, size_t n, uint32_t held);
#define INIT(seed) drip_init(s, 320, seed, 0)
#define STEP(h) drip_step(s, 320, h)
#else
void drip_init(double *s, uint32_t seed, uint32_t wait); void drip_step(double *s, uint32_t held);
#define INIT(seed) drip_init(s, seed, 0)
#define STEP(h) drip_step(s, h)
#endif
#define N 2000000
static double s[320]; static uint8_t held[N]; static int hold;
static int player(void) {
    if (hold > 0) { hold--; return 1; }
    if (s[5] != 1.0) return 0;
    double *A = 0, *B = 0;
    for (int i = 0; i < 12; i++) { double *p = s + 32 + 8 * i; if (s[2] + 14 > p[0] && s[2] - 14 < p[1] && p[2] == s[3]) A = p; }
    if (!A) return 0;
    for (int i = 0; i < 12; i++) { double *p = s + 32 + 8 * i; if (p[0] >= A[1] && (!B || p[0] < B[0])) B = p; }
    if (!B) return 0;
    if (A[3] == 1.0 && A[4] > s[2] && A[4] - s[2] < 0.3 * s[6]) { hold = 20; return 1; }
    double reach = s[6] * (560.0 / 1200 + sqrt(2 * (560.0 * 560 / 2400 - (B[2] - A[2])) / 2200));
    if (s[2] >= A[1] - (reach - (B[0] - A[1])) / 2) { hold = 50; return 1; }
    return 0;
}
static double now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e9 + t.tv_nsec; }
static int cmp(const void *a, const void *b) { double d = *(double *)a - *(double *)b; return d < 0 ? -1 : d > 0; }
int main(void) {
    double r[15], want = 0; uint32_t games = 0, seed = 1; INIT(seed);
    for (uint32_t i = 0; i < N; i++) { held[i] = player(); STEP(held[i]); if (s[1] == 2.0 || s[0] > 200) { want += s[9]; games++; hold = 0; INIT(++seed); } }
    for (int k = 0; k < 15; k++) {
        double sum = 0; seed = 1; INIT(seed); double t = now();
        for (uint32_t i = 0; i < N; i++) { STEP(held[i]); if (s[1] == 2.0 || s[0] > 200) { sum += s[9]; INIT(++seed); } }
        r[k] = (now() - t) / N; if (sum != want) { printf("replay differs\n"); return 1; }
    }
    qsort(r, 15, 8, cmp); printf("%.1f %.1f ns per step  (%u games, %u steps each, mean score %.0f)\n", r[0], r[7], games, N / games, want / games); return 0;
}
