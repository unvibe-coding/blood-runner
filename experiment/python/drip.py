# `state` is a list of 320 floats that belongs to the caller. Change it in place.
# This stub only shows the two functions. Replace the bodies.

def drip_init(state, seed, wait):
    state[1] = 1.0


def drip_step(state, held):
    state[0] = state[0] + 1.0 / 120.0
