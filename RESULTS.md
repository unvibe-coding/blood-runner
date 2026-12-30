# Blood: three tries without its instructions, three with

Night of 29 to 30 December 2026, Blood 0.0.26. Six fresh Claude Code sub-agents (Sonnet 5.5) got the same spec, stub, 48 checks (which they could read) and limit of 40 builds or 45 minutes. The task: all rules of a small jumping game, compiled to WebAssembly. "With" also had the main file of Blood's own agent skill and `blood guide`, but not the skill's reference files and lookup commands. "Without" had only the stub and the compiler's messages.

| Run | Checks passed | Builds (failed) | Minutes | Tokens written | Tokens in context at the end | Lines | `.wasm` bytes |
|---|---|---|---|---|---|---|---|
| without 1 | 48 of 48 | 5 (4) | 3.7 | 33,464 | 109,439 | 414 | 12,593 |
| without 2 | 48 of 48 | 6 (5) | 4.2 | 37,101 | 113,448 | 342 | 13,178 |
| without 3 | 48 of 48 | 4 (3) | 3.5 | 30,354 | 106,065 | 414 | 16,359 |
| with 1 | 48 of 48 | 1 (0) | 4.6 | 38,022 | 139,838 | 306 | 12,096 |
| with 2 | 48 of 48 | 1 (0) | 4.2 | 36,507 | 134,102 | 316 | 12,953 |
| with 3 | 48 of 48 | 2 (1) | 4.6 | 37,553 | 138,173 | 335 | 17,002 |

Tokens written include thinking. About 45,000 of every context is Claude Code's own fixed text.

**What it shows.** Every run passed all 48 checks the first time its program compiled. The instructions cut failed builds from 3 to 5 down to 0 or 1, but did not make these agents faster (4.5 against 3.8 minutes on average) and added about 28,000 tokens of reading. **Three runs each is a small test**: it shows what can happen, not how often. The task was also friendly: numbers in one array, no text, very exact rules.

I ran the frozen checks again on every result and read every command (`experiment/runs/*/commands.txt`). No "without" agent opened Blood's documents; nobody changed the checks. One "with" agent saved guide pages to `/tmp`, outside its folder but harmless. One agent I started with a wrong folder name was stopped before it wrote anything and is not counted.

## Surprises

1. **The error messages taught the language, in seconds.** From the first failed build to the first good one took 13, 18 and 11 seconds, because the message says what Blood wants: `` Blood has no `as` cast operator; use `.to_i64()` instead `` (for `let i = x as i64`) and `` `let mut` was removed; write `let` instead (locals are mutable until borrowed) `` (for `let mut r: f64 = 1.0`). Both came up in all three runs.
2. **The instructions leave out `sqrt`.** Neither the skill's main file nor any guide page mentions it. The "with" agents searched, found nothing, and two wrote their own, like all three "without" agents. The third guessed `.sqrt()`, and it works.
3. **One stumble even with the instructions:** `let cause = 0.0`, later set to `2.0`, failed with `` type_mismatch: found `?4`; this expression's type is still open ``. Blood wants `let cause: f64 = 0.0`.

## The same rules in other languages (one try each)

| Language | Checks | Builds (failed) | Minutes | Lines | One step, native | One step, WebAssembly | Download, compressed |
|---|---|---|---|---|---|---|---|
| Blood ("with 2") | 48 of 48 | 1 (0) | 4.2 | 316 | 95 ns | 113 ns | 4.9 KB |
| C | 48 of 48 | 1 (0) | 3.8 | 200 | 65 ns | 87 ns | 3.3 KB |
| Rust | 48 of 48 | 1 (0) | 4.2 | 177 | 77 ns | not tried | not tried |
| Python | 48 of 48 | 7 test runs | 3.7 | 146 | 7,065 ns | 11,209 ns | 5.9 MB (Pyodide) |

Blood ran about 75 times faster than Python, 1.2 times slower than Rust and 1.5 times slower than C. These are four programs by four agents, not a verdict on four languages. Blood checks for number overflow in release builds, C and Rust do not by default; Rust with those checks on was as fast as without. A player would not feel any of this, since even Python needs about a thousandth of a frame. They would feel the download.

## The game

Blood Runner is in `game/`; `./play.sh` prints the address for a phone in the same Wi-Fi. Every rule is Blood (run "with 2", then tuned for play); drawing, sound and buttons are JavaScript. 51 checks pass on the `.wasm` file the page loads. In one, a bot plays 1,000 levels up to full speed and always finds a way (it may take moves back, so this shows no gap is impossible, not that the game is easy). 15 scenarios pass in the engines of Safari and Chrome. An agent that played it cold found the first deaths unfair; two Fable reviews then found three mistakes in the rules. All are fixed. `gameplay.mp4` is a planned run on the real page, 4% slower than real time.

## The Mac version

`mac/build.sh` makes `mac/build/Blood Runner.app` (1.4 MB; the program itself is 0.5 MB). Here everything is Blood: about 5,200 lines, with the same rules file as the web version. The drawing, sound, window and keys call macOS directly, with no JavaScript, Swift or C of ours. Two Sonnet agents wrote it in about an hour and a half, side by side; the drawing matches the web version picture by picture. It runs at the screen's 120 frames a second with about 2 ms of work per frame, in steady memory. Signed for this Mac only.

## Not finished, or not known

- **Not tried on a real phone** or in Instagram's browser. Sounds were measured, not heard.
- **The mascot is Blood's, redrawn.** The code is MIT, but I found no terms for the mascot. Ask or credit its makers before posting.
- **The Santa hat** dates in January. `HAT = false` in `game/drip.js` takes it off.
- **Mac version:** tried on this Mac only. When many sounds overlap, some start about 10 to 30 ms late.
- Difficulty was set with simulated players (a first try lasts about 20 seconds), not people.

## Where to put it

**Cloudflare Pages**: drag the `game/` folder into a new project. [Plain files are free without a limit](https://developers.cloudflare.com/pages/functions/pricing/), so a reel that takes off costs nothing. The price is an account and a `….pages.dev` address unless you connect your own. GitHub Pages is as simple, but on the free plan [the repository must be public and 100 GB a month is a soft limit](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits). itch.io puts its own page and one more tap before the game. Nothing is hosted now.
