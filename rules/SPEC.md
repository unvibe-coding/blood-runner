# Drip: the rules of the game

Write the rules of a small jump-and-run game in the Blood programming language, compiled to WebAssembly.
No drawing, no sound, no input handling: only the rules. A web page (not your job) draws what is in the state.

A red drop runs to the right by itself. The only control is one button: press to jump, hold to jump higher.
It runs along the tops of pillars. Between pillars are gaps. Blood-sucking bugs of four kinds wait on some pillars. Small items float along the arc of a good jump.

## 1. Exported functions

The module exports two functions of yours. `state` is a block of 320 `f64` numbers that belongs to the caller.
It crosses the WebAssembly boundary as a pointer and a length (320), as in the starter file.

| Export | WebAssembly parameters | Does |
|---|---|---|
| `drip_init` | `(ptr, len, seed: u32, wait: u32)` | Fills the whole state for a new run. |
| `drip_step` | `(ptr, len, held: u32)` | Advances the game by exactly one step of `DT = 1/120` second. `held` is 1 while the button is down, else 0. |

- **All state lives in those 320 numbers.** Nothing may be kept anywhere else. Copying the 320 numbers away and back later must continue the run exactly.
- The caller may change any public slot between two steps (the tests do this to set up situations). The next step must use the changed values. So: keep no hidden copies of public values, and do not assume the pillars are still the ones you generated.
- The block may contain garbage before `drip_init`. After it, every one of the 320 slots is set (unused ones to 0), and the same `seed` and `wait` always give the same 320 numbers.
- The module must not need any imports, and must never trap.

## 2. State layout (all `f64`)

x grows to the right, y grows upwards. Units are roughly pixels on a phone.

| Slot | Name | Meaning |
|---|---|---|
| 0 | time | seconds since init (every step that is not dead adds DT) |
| 1 | status | 0 waiting, 1 running, 2 dead |
| 2 | x | the drop's centre |
| 3 | y | the drop's feet |
| 4 | vy | vertical speed, up is positive, 0 while grounded |
| 5 | grounded | 1 or 0 |
| 6 | speed | horizontal speed used in the last step |
| 7 | distance | units run while status was 1 |
| 8 | drops | items collected, plus the blood of popped bugs (kind + 1 each) |
| 9 | score | `floor(distance / 10) + 5 * drops` |
| 10 | events | what happened in the last step, added together: 1 jumped, 2 landed, 4 collected, 8 popped a bug, 16 died. Each at most once per step, also with two items |
| 11 | cause | 0 none, 1 fell, 2 bug |
| 12..31 | | yours (timers, random state, ...) |
| 32..127 | pillars | 12 records of 8: `x0, x1, top, bug, bugX, bugDir, bugMin, bugMax` |
| 128..271 | items | 48 records of 3: `x, y, kind` |
| 272..283 | bugKind | the kind of the bug on pillar record `i` (slot `272 + i`): 0 beetle, 1 mosquito, 2 flea, 3 tick. 0 without a bug |
| 284..295 | bugY | how high the bug's feet are above `top` (slot `284 + i`): always 0 for beetle and tick |
| 296..307 | bugClock | seconds, moves mosquito and flea (slot `296 + i`) |
| 308..319 | | yours |

Pillar record `i` starts at `32 + 8*i`. The order of the records means nothing; at any time they do not overlap.
`bug`: 0 no bug, 1 alive, 2 popped. `bugDir`: -1 or 1. An alive bug is at `bugX`, its feet `bugY` above `top`.
Item record `j` starts at `128 + 3*j`. `kind`: 0 empty, 1 can be collected, 2 collected. `x, y` is the item's centre.
Items `4*i .. 4*i+3` belong to pillar `i`: they float over the gap that leads to it.

## 3. Constants

| Name | Value | | Name | Value |
|---|---|---|---|---|
| DT | 1/120 | | FOOT (half width of the feet) | 14 |
| JUMP_V | 560 | | BODY_H (height of the drop) | 44 |
| G_HOLD | 1200 | | STEP_UP | 24 |
| G_CUT | 2600 | | | |
| G_FALL | 2200 | | | |
| MAX_FALL | 900 | | BOUNCE_V | 460 |
| COYOTE | 0.09 s | | ITEM_R | 14 |
| BUFFER | 0.12 s | | DEATH_Y | -120 |

`speedAt(d) = min(420, 180 + d / 90)` where `d` is a distance.
A run that does not end is at about 200 after 10 s, 225 after 20 s, 250 after 30 s, and at 420 after 76 s. The mosquito, flea and tick join after about 8, 18 and 28 s.

The four kinds of bugs:

| bugKind | Name | HEIGHT | HALF (half width) | walks (units/s) | bugY | first at distance |
|---|---|---|---|---|---|---|
| 0 | beetle | 26 | 26 | 30 | 0 | 0 |
| 1 | mosquito | 20 | 26 | 45 | `56 + 7 * sin(5 * bugClock)` | 1500 |
| 2 | flea | 22 | 22 | 60, only in the air | see below | 3500 |
| 3 | tick | 38 | 34 | 12 | 0 | 6000 |

The flea repeats every 1.2 s, with `c = bugClock mod 1.2`: it sits (`bugY = 0`) while `c < 0.4`, then hops for 0.8 s: `w = (c - 0.4) / 0.8`, `bugY = 280 * w * (1 - w)` (70 high).
So: a drop on the ground (44 high) runs under a mosquito, but a small jump ends in it; a full jump (130 high) clears everything.

## 4. One step, in this order

1. Set `events` to 0. If status is 2 (dead), change nothing else and return.
2. `time += DT`. A **press** is `held = 1` now when it was 0 in the previous step (or at init). A press starts the jump buffer at BUFFER seconds.
3. If status is 0 (waiting) and there was a press, status becomes 1.
4. **Jump:** if the buffer is running and the drop is grounded or its coyote time is running: `vy = JUMP_V`, grounded = 0, event 1, clear buffer and coyote. So one press gives at most one jump, and holding the button never jumps again by itself. A jump and a buffered jump behave the same.
5. **Run:** `speed = speedAt(distance)`, `x += speed * DT`. If status is 1, `distance` grows by how far x really moved after step 6, and never shrinks.
   If status is 0, the ground is endless instead: move every pillar other than the one the drop stands on (`x0, x1, bugX, bugMin, bugMax`) and every item by the same `speed * DT`, and move only `x1` of the pillar the drop stands on. Distance stays 0.
6. **Wall:** if the drop overlaps a pillar sideways (`x + FOOT > x0` and `x - FOOT < x1`) while `y < top - STEP_UP`, it hit the pillar's side: put it at `x = x0 - FOOT`. It then slides down and falls. After walking off an edge without a jump or a bounce there is no such kindness: STEP_UP counts as 0 here, and in step 7 it lands only on a pillar whose top its feet pass in this step (y before >= top >= y after). So no gap to a pillar of the same height or higher can be crossed by just running on, and stepping down onto a lower one works.
7. **Up and down:**
   - Grounded: if no pillar with this `top` is under the feet any more (`x + FOOT > x0` and `x - FOOT < x1`), it leaves the ground: grounded = 0, and its coyote time starts at COYOTE seconds. It begins to fall in this step.
   - Not grounded: gravity is G_HOLD while rising (`vy > 0`) with the button held in this step or during a bounce, G_CUT while rising otherwise, G_FALL while not rising. `vy -= gravity * DT`, not below `-MAX_FALL`, then `y += vy * DT`. Then, if `vy <= 0` and a pillar is under the feet with `top - STEP_UP <= y <= top`: land. `y = top`, `vy = 0`, grounded = 1, event 2, the bounce is over.
8. Timers (buffer, coyote) run down by DT per step, so that a press up to BUFFER seconds before landing still jumps on landing, and a press up to COYOTE seconds after leaving an edge still jumps. Being off by one step is fine.
9. **Bugs:** for every alive bug `bugClock += DT`, `bugY` follows from its kind and clock, and it walks `bugDir * (its speed) * DT` and turns round at `bugMin` and `bugMax` (never outside them). A sitting flea does not walk.
10. **Touching a bug:** for an alive bug, with `dx = |x - bugX|`, `b = top + bugY` and the HEIGHT and HALF of its kind, when `y < b + HEIGHT` and `y + BODY_H > b`:
    - if the drop is in the air with `vy < 0`, `y >= b + HEIGHT - 14` and `dx < HALF + 8`: the bug pops. `bug = 2` (kind and bugY stay as they are), `drops += bugKind + 1`, `vy = BOUNCE_V`, event 8, and a bounce begins (it rises with G_HOLD whether or not the button is held).
    - otherwise, if `dx < HALF`: the run ends with cause 2.
11. **Items:** an item of kind 1 with `|x - item.x| < FOOT + ITEM_R` and `y - ITEM_R < item.y < y + BODY_H + ITEM_R` is collected: kind 2, `drops += 1`, event 4.
12. **Falling:** if `y < DEATH_Y` the run ends with cause 1.
13. When a run ends: status 2, event 16, everything stays where it is.
14. Update `score`.
15. If the run did not end in this step, keep the level going (section 5).

## 5. The level

`drip_init` puts the drop at `x = 0, y = 0`, grounded, speed 180, on a first pillar with `top = 0`, `x0 <= -600`, no bug and 4 empty items.
With `wait = 1` the status is 0 and the first pillar ends at `x1 = 700`. With `wait = 0` the status is 1 and it ends at `x1 = 420`.
The other 11 pillars follow to the right, made by the rules below.

After each step, every pillar with `x1 < x - 400` is replaced by a new one after the rightmost pillar (its 4 items are replaced too). So there are always 12 pillars and the level never ends.

Use any random number generator you like, started from `seed`. The same seed must always give exactly the same level, and different seeds different levels. Seeds 0, 1, 2, ... must give levels that are not alike, so stir the seed well.

A new pillar B after the rightmost pillar A:

- `dA = distance + (A.x1 - x)`: the distance the drop will have at A's edge. While waiting, and in `drip_init`, distance is 0.
- `v = speedAt(dA)`, and difficulty `k = min(1, dA / 20000)`.
- **Height:** `B.top` is random in `A.top - (40 + 50k) .. A.top + (30 + 30k)`, and a value outside `0 .. 140` becomes 0 or 140.
- **Reach** of a full jump from A to B: `rise = B.top - A.top`, `air = JUMP_V / G_HOLD + sqrt(2 * (H - rise) / G_FALL)`, `reach = v * air`, where `H = JUMP_V² / (2 * G_HOLD)`.
- **Gap:** `reach *` a random number in `(0.25 + 0.25k) .. (0.38 + 0.37k)`. `B.x0 = A.x1 + gap`. This is why every gap can be jumped.
- **Bug:** with chance `0.25 + 0.65k` B has an alive bug, but never on the first two pillars after the start pillar.
- **Kind:** a kind joins the game at the first pillar whose `dA` has reached its distance in the table: that pillar has this bug for certain (at most one new kind per pillar, in the order of the table). On every other pillar with a bug, all kinds that have joined are equally likely. `bugClock` starts anywhere in 0..1.2.
- **Width:** `v *` a random number in `(1.3 - 0.4k) .. (2.0 - 0.6k)`. With a bug, at least `1.5 * v + 60`.
- **Bug's walk:** `bugMin = B.x0 + 0.6 * v`, `bugMax = B.x1 - 0.9 * v`, start anywhere between them in a random direction.
- **Items:** with chance 0.7 the 4 items are placed along the arc of a good jump, else all 4 are empty (kind 0). The good jump holds the button all the way up and starts at `sx = A.x1 - (reach - gap) / 2`. The items sit at the times `0.30, 0.45, 0.60, 0.75` of `air`: `x = sx + v * t`, `y = A.top + (height of the full jump after t seconds) + BODY_H / 2`.
