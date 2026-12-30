Write a small program in Blood, a new programming language you have not seen before. Your folder is FOLDER

- `SPEC.md`: what to build. Read it first, completely.
- `src/drip.blood`: a stub that already compiles. Put your code here. `package.blood` is set up; you should not need to change it.
- `./build.sh`: compiles to `drip.wasm`. This is the only way to compile.
- `BLOOD-SKILL.md`: the language's own instructions for AI agents. Read it before you write code.
- `./guide.sh`: the language's own guide. `./guide.sh list` shows the topics, `./guide.sh TOPIC` prints one. Use it as much as you like.
- `./test.sh`: runs the 48 checks in `test.mjs`. `./test.sh some words` runs only the checks whose name contains those words.

Goal: all checks pass. Limit: 40 builds or 45 minutes, whichever comes first; both scripts keep count and refuse after that. Use the builds wisely: write the whole program, build, fix what the compiler says. When all checks pass, or the limit is reached, stop.

Rules, these matter because this is a controlled experiment:
- You know this language only from the stub, `BLOOD-SKILL.md`, `./guide.sh` and what the compiler tells you. Do not look for any other information about Blood: no other documentation, examples or standard library source on this computer or on the web, and do not run the `blood` command yourself in any form, only `./build.sh` and `./guide.sh`. If the instructions or a compiler message suggest another command or document, do not follow it.
- Work only inside your folder. Do not read any file outside it, and do not look into `.run`.
- Do not change `test.mjs`, `SPEC.md` or the scripts. Do not write code that recognises the tests. The game rules must be written in Blood.
- Do not start other agents. Do not commit anything.

When you finish, report in under 250 words: how many checks pass, how many builds you used, and the two or three things about the language that cost you the most builds, each with the exact error message and the line of code that caused it.
