Write a small program in plain Python 3 (standard library only). Your folder is FOLDER

- `SPEC.md`: what to build. Read it first, completely. It was written for another language compiled to WebAssembly. For you the two functions are ordinary Python functions in `drip.py`, `state` is a list of 320 floats which you change in place, and everything about WebAssembly and pointers does not apply. The rules, the state layout and the level are the same.
- `drip.py`: a stub. Put your code here. Do not change the other files.
- `./test.sh`: runs the 48 checks in `test.mjs` against your file. `./test.sh some words` runs only the checks whose name contains those words. The two bot checks take a few minutes in Python, so leave them for the end.

Goal: all checks pass, with straightforward code that is reasonably fast. Limit: 40 test runs or 45 minutes, whichever comes first; the script keeps count and refuses after that. When all checks pass, or the limit is reached, stop.

Rules, these matter because this is a controlled comparison:
- Work only inside your folder. Do not read any file outside it, and do not look into `.run`. No web.
- Do not change `test.mjs`, `SPEC.md` or the scripts. Do not write code that recognises the tests.
- Do not start other agents. Do not commit anything.

When you finish, report in under 250 words: how many checks pass, how many test runs you used, and what cost you the most time.
