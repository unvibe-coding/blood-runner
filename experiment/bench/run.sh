#!/bin/bash
# Builds and measures every implementation of the frozen spec, one after the other.   run.sh [PYODIDE_FOLDER]
# Overflow checks: Blood keeps them in release builds; C and Rust are built the usual way, without.
cd "$(dirname "$0")" || exit 1; R=../runs; T=$(mktemp -d)
export PATH="$HOME/.blood/bin:$HOME/.cargo/bin:/opt/homebrew/opt/lld/bin:$PATH" BLOOD_CC=/opt/homebrew/opt/llvm/bin/clang; CC="$BLOOD_CC -O3"
size() { wc -c < "$1" | tr -d ' '; }
(cd $R/with-2 && blood build drip --release --emit staticlib -o "$T/libblood.a" --db "$T/store" > /dev/null) && $CC -DSLICE driver.c "$T/libblood.a" -o "$T/blood" && echo "blood native:   $("$T/blood")"
if [ -f $R/c-1/drip.c ]; then
  $CC -std=c17 -c $R/c-1/drip.c -o "$T/c.o" && $CC driver.c "$T/c.o" -o "$T/c" && echo "c native:       $("$T/c")"
fi
if [ -f $R/rust-1/drip.rs ]; then
  cp $R/rust-1/drip.rs "$T/" && printf 'mod drip;\n#[unsafe(no_mangle)] pub unsafe extern "C" fn drip_init(p: *mut f64, n: usize, seed: u32, wait: u32) { drip::drip_init(unsafe { std::slice::from_raw_parts_mut(p, n) }, seed, wait) }\n#[unsafe(no_mangle)] pub unsafe extern "C" fn drip_step(p: *mut f64, n: usize, held: u32) { drip::drip_step(unsafe { std::slice::from_raw_parts_mut(p, n) }, held) }\n' > "$T/lib.rs" \
  && rustc --edition 2024 -C opt-level=3 ${RUSTX:-} -C panic=abort --crate-type staticlib "$T/lib.rs" -o "$T/librust.a" 2> /dev/null && $CC -DSLICE driver.c "$T/librust.a" -o "$T/rust" && echo "rust native:    $("$T/rust")"
fi
echo "blood wasm:     $(node wasm.mjs $R/with-2/drip.wasm)  $(size $R/with-2/drip.wasm) bytes"
if [ -f $R/c-1/drip.c ]; then
  # no C library for wasm on this Mac: declare the few functions that the compiler turns into single instructions
  mkdir "$T/inc"; echo 'double floor(double); double ceil(double); double sqrt(double); double fabs(double); double fmin(double, double); double fmax(double, double);' > "$T/inc/math.h"; echo '#include <stddef.h>
void *memset(void *, int, size_t); void *memcpy(void *, const void *, size_t);' > "$T/inc/string.h"
  echo '#include <stddef.h>
static double state[320]; double *state_ptr(void) { return state; }
void *memset(void *d, int c, size_t n) { __builtin_memset_inline(d, 0, 0); for (volatile char *p = d; n--;) *p++ = (char)c; return d; }
double fmin(double a, double b) { return a < b ? a : b; } double fmax(double a, double b) { return a > b ? a : b; }' > "$T/extra.c"
  $CC -std=c17 --target=wasm32 -mbulk-memory -isystem "$T/inc" -nostdlib -Wl,--no-entry -Wl,--export=state_ptr -Wl,--export=drip_init -Wl,--export=drip_step -Wl,-s "$T/extra.c" $R/c-1/drip.c -o "$T/c.wasm" && echo "c wasm:         $(node wasm.mjs "$T/c.wasm" c)  $(size "$T/c.wasm") bytes"
fi
echo "python:         $(python3 bench.py $R/python-1)   $(python3 --version)"
[ -n "$1" ] && echo "python in wasm: $(node pyodide.mjs "$1" $R/python-1/drip.py | tail -1)"
rm -r "$T"
