# How a game is put together (games 05 to 10)

One folder per game, `games/<key>/`, all classic scripts, no build step, no dependencies, relative paths only.

| File | What it holds | Global |
|---|---|---|
| `index.html` | the page (copy the structure of `games/descent/index.html`) | |
| `engine.js` | the maths. Pure functions, no DOM, no `Math.random` (pass a seeded `rng`) | `window.<XX>` |
| `levels.js` | `LEVELS`, the data and the end-of-game card `PAI.cases.<key>` | `window.<XX>_LEVELS` |
| `briefing.js` | the paged briefing | `window.<XX>_BRIEF` |
| `game.js` | the interface | `window.PAI_GAME` |
| `game.css` | only what is special about this game; the rest is in `assets/css/game.css` | |
| `scene.js` | the small looping picture on the home page, self-contained | `window.PAI_SCENES.<key>` |

Script order: icons, katex, core, cases, shell, engine, levels, briefing, game. Styles: tokens, base, katex, `assets/css/game.css`, own `game.css`.

## A level

```js
{ id, name, concept, lesson: [html, html, html], goalHtml,
  case: { title, story, real, simulated: true, note } }   // plus whatever the game needs
```

`story` says who and why, `real` says where this exact trap turns up in the world, `note` is the honest line about the data
("simulated" or its real source). Seven levels: the first teaches the mechanic, each later one adds a single idea or trap, the last
uses real data wherever a real, openly licensed set exists.

**Calibrated, and tested.** For every level the starting state must fail the goal, a known solution must pass it, and a lazy or random
strategy should not. `tests/unit/<key>.test.js` proves all three.

## `window.PAI_GAME`

`{ shell, S, solve() }`. `solve()` plays the current level to a win through the same functions the buttons call, for the browser tests.

## The home-page scene

```js
(window.PAI_SCENES = window.PAI_SCENES || {}).descent = { title, concept, draw(c, t, w, h, K) };
```

`t` is seconds and loops for ever; `K` has `COL`, `rgba`, `glow`, `rr`, `mono`, `ui`, `gridBg`, `ease`, `easeIO`, `clamp`. It must read
well at 540 x 360 and at 340 x 226, cost under 2 ms a frame, and look finished at `t = 5.6` (the still shown with reduced motion).

## Rules every game keeps

- Colours come from `tokens.css`. Cyan is class A, forward, focus; orange is class B, backward; green is correct; yellow is a hint; pink is wrong. Never colour alone: a shape, label or sign says it too.
- Everything works from the keyboard, and shortcuts go through the shell so they never steal a key from a focused control.
- The page never scrolls: the side panel scrolls above a pinned toolbar, down to 375 x 812 and 812 x 375.
- `PAI.reduced` turns off movement, never information.
- Every claim about the world must be one you would defend to a reviewer. No invented numbers.
- British spelling, plain words, short sentences.
