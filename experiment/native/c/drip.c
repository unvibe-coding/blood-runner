/* `state` points to 320 doubles that belong to the caller. This stub only shows the two functions. Replace the bodies. */
#include <stdint.h>

void drip_init(double *state, uint32_t seed, uint32_t wait) {
    state[1] = 1.0;
}

void drip_step(double *state, uint32_t held) {
    state[0] = state[0] + 1.0 / 120.0;
}
