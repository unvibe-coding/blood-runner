# Drip: brief for the page (drawing, sound, input)

The spec calls the player "the drop". On screen it is Blood's mascot, see below.

The rules are finished and live in `game/drip.wasm` (written in Blood). Read `rules/SPEC.md` for the state layout.
You write the page that draws the state and passes the button in. **No rule, no physics, no score, no level logic in JavaScript.**

Files, nothing else: `game/index.html`, `game/drip.js` (plain ES module, no build step, no library), `game/drip.wasm`, `game/Geist.woff2`.
No request to any other host, no tracking, no cookies. Only `localStorage` for best score and mute, always in try/catch (some in-app browsers block it).

## The look
`look.png` and `look.html` in the folder of the job description are the decided look (1080x1920 = a phone at 390 wide). Read-only folder. Match its colours, gradients, shapes and proportions; take the numbers from `look.html`.
Black pillars with wet red tops that drip, huge pale moon, deep red sky, black bugs. Playful, never horror.
The game must look at least as good as the picture, because it moves.

- **No canvas filters and no `shadowBlur`** (slow or broken in Safari). Glow = radial gradients. Goo = shapes: draw each wet cap as ONE path whose underside runs from drip to drip with smooth concave curves (fillets) at the roots and round bulbs at the ends, so it looks like the filtered goo in the picture. Pre-draw each cap once to an offscreen canvas when its pillar appears; key it by record index and rounded width (while waiting, every pillar but the start pillar slides along each step, so `x0` is no key). The start pillar grows while waiting: draw it from a repeating piece fixed to the world plus an end piece.
- Highlight line on the cap, gradient `#ff3b46` to `#b00424`, pillar body gradient `#3a0716` to `#0c0206`, rounded shoulders.
- Layers with their own speed: sky (still), moon with halo (almost still), far pillars, hills, near pillars, near hills, floating motes, then the level. Pre-draw what can be pre-drawn. Layers repeat without a visible seam.
- **The player is Blood's own mascot**, not the teardrop of the picture (a decision by the owner; everything else in the picture stays). Reference frames: three frames of the launch video: `f10.png` (best), `f8.png`, `f9.png`. Draw it yourself with canvas paths; use no pixels from those frames.
  - One round, slightly pear-shaped glossy body (a little wider below the middle), two short stubby legs, two short arms that hang from the sides, no neck. Two very small, shiny black eyes set wide apart in the upper half, each with a tiny white glint, and a small, short, flat mouth between and just below them. Its charm is the deadpan face: keep the eyes small.
  - Colour: the reds of the drop in `look.html` (`#ff5a58`, `#ee1235`, `#8f0420`), soft light from the upper left, a pale rim light on the moon side, the highlight arcs of the picture's drop. It must read clearly in front of the moon and in front of the dark hills.
  - The red Santa hat with white band and white pom-pom, tilted, on top. The hat's tip swings behind the movement on a small spring (flies up while falling, trails while running). One constant `HAT` at the top of `drip.js` switches it off.
  - Size: body with legs about 50 units high and 46 wide, hat on top of that. Feet at the state's `y`.
  - Seen three quarters from the front and turned toward the running direction: face shifted to the right.
  - Runs with quick little steps, arms swinging. Jumping: stretches, arms up. Falling: arms flutter up, mouth opens to a small "o". Landing: squashes (quick spring, volume kept). Popping a bug: a short happy open mouth. Eyes look where it is going: ahead, up when rising, down when falling. Blinks now and then.
- **Trail**: a thick wet ribbon behind the drop that gets thinner and breaks into round drops that fall and fade. While running on the ground: small splashes and dots left on the cap.
- **Splashes** on landing (size by falling speed), bug pop (black bits and red drops, a ring), collecting (a small ring and sparkle toward the drop), the end (the mascot bursts into 30 or so round glossy drops that fall and bounce once on the pillars, and the hat sails down alone). Never gore: round, glossy, cartoon.
- **Items**: the token from `look.html`, floating up and down a little.
- **Bugs**: as in the picture, legs walk, feelers sway, they look in their walking direction. A popped bug squashes flat and falls off.
- A tiny screen shake on landing hard and at the end; none with reduced motion.
- Score at the top in Geist 800 exactly like the picture (thousands with a comma), "best 2,010" under it in 500. The score gives a small bump when an item is collected.

## View
World units to CSS pixels: `scale = min(width / V, height / 400)` where V goes slowly from 360 to 420 as speed goes from 180 to 340. The player stands 27% from the left in portrait, 22% in landscape. `y = 0` sits at 68% of the height in portrait, 78% in landscape. Camera follows height gently. Canvas pixel ratio: at most 2.
Must be right at 390x844, 360x640, 844x390, 1440x900, and after turning the phone in the middle of a run (the run continues).

## Loop
Fixed steps of 1/120 s from an accumulator; at most 0.1 s is caught up. Draw between the last two states (keep the previous x, y and bug positions, blend by what is left in the accumulator), so 60 Hz and 120 Hz both look smooth. Read `events` after every single step, not once per frame.
Steady 60 frames a second on a normal phone: no allocation per frame worth mentioning, no gradients created per frame where a cached one works.

## Input
One button: touch, mouse, space, arrow up (ignore key repeat). Press and release anywhere count, except on the mute and share buttons. `held` stays 1 as long as at least one pointer or key is down. A tap shorter than one frame must still reach the game as a press (at least 1 step with held = 1).
A tap must never zoom, scroll, select, open a menu or show a grey flash: `touch-action: none`, `user-select: none`, `-webkit-touch-callout: none`, `-webkit-tap-highlight-color: transparent`, non-passive `touchstart` with `preventDefault` on the game (not on the buttons), no context menu, `overscroll-behavior: none`, `position: fixed` body. pointercancel, blur and leaving the page release the button.

## Course of a game
1. Opens straight into the game: `drip_init(seed, wait = 1)`, the mascot already runs, "tap to jump" on screen in Geist 500 (gentle pulse) until the first press. No menu, no splash screen.
2. The end: the mascot bursts, about 0.35 s later the end screen slides in over the still scene: the score very big, "new best" or "best N", "tap to run again", one small share button, and the footer in small type on two lines: "Game rules written in Blood by AI agents" and "@unvibe_coding". The footer appears nowhere else.
3. A press from 0.35 s after the end starts a new run at once with `wait = 0` and a new random seed. It must be possible to be back in play within half a second of the end. That press must not also jump (send held = 0 until it is released). Presses in the first 0.35 s are ignored, so nobody restarts by accident.
4. Leaving the tab or app during a run: the game stops. Coming back: still stopped, "tap to go on"; the press continues the run without jumping.

Share: `navigator.share({ text, url })` when it exists, else copy the text, with a fallback for pages without the clipboard API (http in the home network): hidden textarea and `execCommand('copy')`; then the button says "copied" for a moment. Text: `I ran 1,284 in Drip. Can you beat it?` plus the address of the page without query. Pressing share must never start a new run. If the player closes the share sheet, nothing happens.
Mute button: small, top right inside the safe area, at least 44x44 to touch, own drawn icon, remembered.

## Sound
Web Audio, made in code, soft: jump (round "bloop", rising), collect (a water-drop "plip", a little higher with each item in a row; must NOT sound like the Mario coin: no two-note square wave), pop (short soft thump with a click), burst (wet splash: filtered noise and a falling tone). A master gain near 0.3. Start or resume the audio in the first press (iOS needs a real touch: also try on touchend/pointerup). The game must work when audio is not available.

## Also
- `<html lang="en">`, title "Drip", `viewport-fit=cover`, safe areas, theme colour `#1b0410`, an inline SVG drop as favicon (data URI, so no request fails).
- Mute and share are real `<button>`s with labels and visible focus. Enter/space on a focused button presses that button and not the game.
- `prefers-reduced-motion`: no shake, no pulse, no parallax drift of motes, few particles; the game itself stays the same.
- If WebAssembly does not load: one plain line "Could not load the game. Reload the page."
- For tests: `window.drip = { S: () => the state array, seed, restart(seed, wait) }` and `?seed=123` in the address for the first run. Nothing else in the global scope.
- Nothing that looks like Nintendo: no pipes, question blocks, bricks, coins, clouds with eyes, caps. No names of people or companies other than "@unvibe_coding" on the end screen.
