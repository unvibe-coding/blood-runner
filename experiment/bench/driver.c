/* Same work for every compiled language: N steps of the game, pressing in a fixed pattern, new seed after every death.
   Prints nanoseconds per step (best and middle of 15 rounds) and a checksum so nothing is optimised away. */
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#ifdef SLICE /* Blood and the Rust wrapper take pointer and length */
void drip_init(double *s, size_t n, uint32_t seed, uint32_t wait); void drip_step(double *s, size_t n, uint32_t held);
#define INIT(seed) drip_init(s, 320, seed, 0)
#define STEP(h) drip_step(s, 320, h)
#else
void drip_init(double *s, uint32_t seed, uint32_t wait); void drip_step(double *s, uint32_t held);
#define INIT(seed) drip_init(s, seed, 0)
#define STEP(h) drip_step(s, h)
#endif
static double now(void) { struct timespec t; clock_gettime(CLOCK_MONOTONIC, &t); return t.tv_sec * 1e9 + t.tv_nsec; }
static int cmp(const void *a, const void *b) { double d = *(double *)a - *(double *)b; return d < 0 ? -1 : d > 0; }
int main(void) {
    static double s[320]; const uint32_t N = 2000000; double r[15], sum = 0; uint32_t deaths = 0;
    for (int k = 0; k < 15; k++) {
        uint32_t seed = 1; INIT(seed); double t = now();
        for (uint32_t i = 0; i < N; i++) { STEP((i % 97) < 45); if (s[1] == 2.0) { sum += s[9]; deaths++; INIT(++seed); } }
        r[k] = (now() - t) / N;
    }
    qsort(r, 15, 8, cmp); printf("%.1f %.1f  (checksum %.0f, %u games)\n", r[0], r[7], sum, deaths / 15); return 0;
}
