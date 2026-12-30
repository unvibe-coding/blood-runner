// `state` is a slice of 320 f64 that belongs to the caller. This stub only shows the two functions. Replace the bodies.

pub fn drip_init(state: &mut [f64], seed: u32, wait: u32) {
    state[1] = 1.0;
}

pub fn drip_step(state: &mut [f64], held: u32) {
    state[0] = state[0] + 1.0 / 120.0;
}
