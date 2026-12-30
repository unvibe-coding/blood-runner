# Blood: three tries without its instructions, three with

Night of 29 to 30 December 2026. Blood 0.0.26, released that week. Each run was a fresh Sonnet 5.5 agent with the same spec, the same stub and the same 48 checks, and a limit of 40 builds or 45 minutes. The task: all rules of a small jumping game, compiled to WebAssembly. "With" also had Blood's own agent skill and `blood guide`; "without" had only the stub and the compiler's error messages.

| Run | Checks passed | Builds (failed) | Minutes | Tokens written | Tokens in all | Lines | `.wasm` bytes |
|---|---|---|---|---|---|---|---|
| without 1 | 48 of 48 | 5 (4) | 3.7 | 33,464 | 109,439 | 414 | 12,593 |
| without 2 | 48 of 48 | 6 (5) | 4.2 | 37,101 | 113,448 | 342 | 13,178 |
| without 3 | 48 of 48 | 4 (3) | 3.5 | 30,354 | 106,065 | 414 | 16,359 |
| with 1 | 48 of 48 | 1 (0) | 4.6 | 38,022 | 139,838 | 306 | 12,096 |
| with 2 | 48 of 48 | 1 (0) | 4.2 | 36,507 | 134,102 | 316 | 12,953 |
| with 3 | 48 of 48 | 2 (1) | 4.6 | 37,553 | 138,173 | 335 | 17,002 |

**What it shows.** Every run succeeded, and every program that compiled passed all checks the first time it was tested. The instructions cut failed builds from 3 to 5 down to 0 or 1. They did not make the agents faster (4.5 against 3.8 minutes on average) and cost about a quarter more tokens. **Three runs each is a small test**: it can show that something is possible, not how often it happens. The task was also friendly: numbers in one flat array, no strings, no libraries, very exact rules.

I re-ran the frozen checks on every result and read every command in the logs: nobody looked outside their folder, changed the checks or opened Blood's documents in a "without" run.

## Surprises

1. **The error messages taught the language, in seconds.** Without any documents the agents wrote Rust-like code for about 3.5 minutes. From the first failed build to the first good one then took 13, 18 and 11 seconds, because each message says what Blood wants instead: `` Blood has no `as` cast operator; use `.to_i64()` instead `` (for `let i = x as i64`) and `` `let mut` was removed; write `let` instead (locals are mutable until borrowed) `` (for `let mut r: f64 = 1.0`). Those two came up in all three runs.
2. **All six agents wrote their first program almost blind, and it was right.** No run needed a second round of testing. The instructions prevented the compile errors, not wrong game rules, because there were none.
3. **Knowing the language is not knowing its library.** Five of six wrote their own square root by hand, although Blood has `.sqrt()`, and two of those five had the instructions. The one stumble with instructions: `let cause = 0.0`, later set to `2.0`, failed with `` type_mismatch: found `?4`; this expression's type is still open ``. Blood wants `let cause: f64 = 0.0`.

## The same rules in other languages

SIDE-TABLE

## The game

GAME-SECTION

## Not finished, or not known

OPEN-SECTION

## Where to put it

HOSTING-SECTION
