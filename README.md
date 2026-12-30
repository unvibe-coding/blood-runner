# Blood Runner

<p align="center">
  <img src="docs/play.gif" width="270" alt="A round red character in a Santa hat jumps from pillar to pillar in front of a huge moon">
</p>

A small one-button jumping game, built in [Blood](https://github.com/anomalyco/blood), a new programming language. There are two versions:

| | Web (`game/`) | Mac (`mac/`) |
|---|---|---|
| Written in Blood | the rules, 408 lines, compiled to 18 KB of WebAssembly | everything, about 5,700 lines |
| Other code | JavaScript and HTML for drawing, sound and buttons | none: Blood calls macOS directly |
| Size | 71 KB to download | 1.4 MB app |

AI agents wrote the code. This is a fan game; Blood's makers have nothing to do with it.

## Play

**[play.brixus365.com/blood-runner](https://play.brixus365.com/blood-runner)**, on a phone or a computer.

Jump with space, arrow up, a click or a tap. Hold for a higher jump. M mutes the Mac version.

**Web version on your own computer**, nothing to build (needs Python 3):

```
git clone https://github.com/unvibe-coding/blood-runner.git
cd blood-runner
python3 -m http.server -d game 8080
```

Then open http://localhost:8080. On a Mac, `./play.sh` also prints an address for phones in the same Wi-Fi.

**Mac** (Apple silicon, macOS 15 or later), built from the code. Install Blood 0.0.26, the version used here, from [its releases](https://github.com/anomalyco/blood/releases) so that `~/.blood/bin/blood` exists, then:

```
brew install llvm lld
mac/build.sh
open "mac/build/Blood Runner.app"
```

It has only been tried on one Mac so far.

## What is where

- `rules/`: the rules of the game in Blood, their description (`SPEC.md`) and 64 checks. `rules/build.sh` compiles and checks them (needs Node). Both versions use the same rules file.
- `game/`: the web page. `mac/`: the Mac app.
- `experiment/`: can AI agents write a language they have never seen? Six tried, three of them without instructions. The same rules are there in C, Rust and Python too.
- [`RESULTS.md`](RESULTS.md): what came out, with all numbers.

"Drip" in the code is the game's first name.

## Licence

The code is under the [MIT licence](LICENSE). Not covered by it:

- The character is a redrawing of the mascot of [Blood](https://blood-lang.org). It belongs to Blood's makers.
- The font is [Geist](https://github.com/vercel/geist-font), under the [SIL Open Font License](game/Geist-LICENSE.txt).
- `experiment/runs/` contains parts of Blood's own guide, under [Blood's MIT licence](experiment/BLOOD-LICENSE.txt).
