# Blood: three tries without its instructions, three with

Night of 29 to 30 December 2026, Blood 0.0.26. Six fresh Claude Code sub-agents (Sonnet 5.5) got the same spec, the same stub, the same 48 checks (which they could read) and a limit of 40 builds or 45 minutes. The task: all rules of a small jumping game, compiled to WebAssembly. The "with" agents also had the main file of Blood's own agent skill and all of `blood guide`, but not the skill's extra reference files and lookup commands. The "without" agents had only the stub and the compiler's messages.

| Run | Checks passed | Builds (failed) | Minutes | Tokens written | Tokens in context at the end | Lines | `.wasm` bytes |
|---|---|---|---|---|---|---|---|
| without 1 | 48 of 48 | 5 (4) | 3.7 | 33,464 | 109,439 | 414 | 12,593 |
| without 2 | 48 of 48 | 6 (5) | 4.2 | 37,101 | 113,448 | 342 | 13,178 |
| without 3 | 48 of 48 | 4 (3) | 3.5 | 30,354 | 106,065 | 414 | 16,359 |
| with 1 | 48 of 48 | 1 (0) | 4.6 | 38,022 | 139,838 | 306 | 12,096 |
| with 2 | 48 of 48 | 1 (0) | 4.2 | 36,507 | 134,102 | 316 | 12,953 |
| with 3 | 48 of 48 | 2 (1) | 4.6 | 37,553 | 138,173 | 335 | 17,002 |

Tokens written include the agent's thinking. About 45,000 of every context is Claude Code's own fixed text.

**What it shows.** Every run passed all 48 checks the first time its program compiled. The instructions cut failed builds from 3 to 5 down to 0 or 1. They did not make these agents faster (4.5 against 3.8 minutes on average) and added about 28,000 tokens of reading. **Three runs each is a small test**: it shows what can happen, not how often. The task was also friendly: numbers in one flat array, no text, no libraries, very exact rules.

I ran the frozen checks again on every result and went through every command (`experiment/runs/*/commands.txt`). No "without" agent opened Blood's documents and nobody changed the checks. One "with" agent saved the guide pages to `/tmp` to search them, outside its folder but harmless. One extra agent was started by mistake with a wrong folder name and stopped after seconds, before it wrote anything; it is not counted.

## Surprises

1. **The error messages taught the language, in seconds.** Without documents the agents wrote Rust-like code for about 3.5 minutes. From the first failed build to the first good one then took 13, 18 and 11 seconds, because the message says what Blood wants instead: `` Blood has no `as` cast operator; use `.to_i64()` instead `` (for `let i = x as i64`) and `` `let mut` was removed; write `let` instead (locals are mutable until borrowed) `` (for `let mut r: f64 = 1.0`). Both came up in all three runs.
2. **The instructions leave out `sqrt`.** Neither the skill's main file nor any guide page mentions it. Two "with" agents searched, found nothing and wrote their own square root, like all three "without" agents. The third guessed `.sqrt()`, and it works.
3. **One stumble even with the instructions:** `let cause = 0.0`, later set to `2.0`, failed with `` type_mismatch: found `?4`; this expression's type is still open ``. Blood wants `let cause: f64 = 0.0`.

## The same rules in other languages

SIDE-TABLE

## The game

Drip is in `game/`. `./play.sh` prints the address to open on a phone in the same Wi-Fi. The rules are the file of run "with 2" plus changes made for playing: a gentler start, a kinder ledge, higher short jumps, no gap that can be crossed without jumping. 51 checks pass on the very `.wasm` file the page loads; one of them lets a bot play 1,000 levels up to full speed, and it always finds a way through (it may take back a move, so this shows that no gap is impossible, not that the game is easy). The drawing, the sound and the buttons are JavaScript; every rule is Blood. Sizes are in `sizes.txt`.

A separate agent played it cold and found the first deaths unfair, so ledges, short jumps, hints, gaps and the end screen were changed. Two independent reviews then found, among other things, that my kinder ledge let you cross half of the first gaps without jumping, and that my first repair made stepping down deadly. Both are fixed and have a check now.

`gameplay.mp4` is a planned run on the real page, filmed picture by picture (4% slower than real time), with the game's own sounds.

## Not finished, or not known

- **Not tried on a real phone.** Everything ran in the engines of Safari (WebKit) and Chrome on this Mac, at phone sizes with touch. Sound after the first tap, the notch and Instagram's built-in browser need one real look. The sounds were measured, not heard.
- **The mascot is not ours.** The player is Blood's mascot, redrawn. Blood's code is under the MIT licence, but I found the mascot only in the launch video and no terms for it. Ask its makers, or credit them, before posting.
- **The Santa hat will look old in January.** `HAT = false` at the top of `game/drip.js` takes it off.
- Difficulty was set with simulated players (a first try lasts about 20 seconds), not with people.

## Where to put it

**Cloudflare Pages**: drag the `game/` folder into a new project. [Plain files are free without a limit](https://developers.cloudflare.com/pages/functions/pricing/), so a reel that takes off costs nothing, and the link opens straight into the game. The price is an account and a `….pages.dev` address unless you connect your own. GitHub Pages is as simple, but on the free plan [the repository must be public and 100 GB a month is a soft limit](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) (about 1.6 million visits at 60 KB). itch.io puts its own page and one more tap before the game. Nothing is hosted or published now.
