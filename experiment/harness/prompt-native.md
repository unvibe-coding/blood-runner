Write a small program in LANGUAGE (standard library only). Your folder is FOLDER

- `SPEC.md`: what to build. Read it first, completely. It was written for another language compiled to WebAssembly. For you the two functions are ordinary functions in `FILE`, `state` is the 320 doubles that you change in place, and everything about WebAssembly, pointers and memory limits does not apply. The rules, the state layout and the level are the same.
- `FILE`: a stub. Put your code here. Do not change the other files.
- `./build.sh`: the only way to compile.
- `./test.sh`: runs the 48 checks in `test.mjs` against your build. `./test.sh some words` runs only the checks whose name contains those words.

Goal: all checks pass. Limit: 40 builds or 45 minutes, whichever comes first; both scripts keep count and refuse after that. Use the builds wisely: write the whole program, build, fix what the compiler says. When all checks pass, or the limit is reached, stop.

Rules, these matter because this is a controlled comparison:
- Work only inside your folder. Do not read any file outside it, and do not look into `.run`. No web.
- Do not change `test.mjs`, `SPEC.md` or the scripts. Do not write code that recognises the tests.
- Do not start other agents. Do not commit anything.

When you finish, report in under 250 words: how many checks pass, how many builds you used, how many failed to compile, and what cost you the most time.
