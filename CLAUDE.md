# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Vanilla JS Tetris on HTML5 Canvas. No dependencies, `package.json`, build step, linter or tests. Keep it that way unless asked.

README and user-facing strings are in Spanish (HUD labels `SCORE`/`LINES`/`LEVEL`/`NEXT` are English).

## Commands

```bash
python3 -m http.server 8000   # then http://localhost:8000
xdg-open index.html           # or open the file directly
node --check game.js          # syntax check only
```

Verify behaviour changes by playing in the browser.

## Architecture

All logic lives in `game.js`: a classic script (not a module) with global mutable state, which shows the start screen on load (`init()` runs from its button) and grabs DOM elements by ID from `index.html`.

- `board` is a `ROWS × COLS` matrix; `0` is empty, `1–9` is the piece type. That number is also the value inside the `PIECES` shape matrices and the index into `COLORS`, so the three must stay aligned.
- Type 9 is the bomb power-up (`BOMB`): `spawn()` queues it as `next` every `BOMB_EVERY` lines (`bombsGiven` counter, reset in `init()`), `randomPiece()` never picks it randomly, and `lockPiece()` calls `explode()` instead of `merge()`, so it is never stored in `board`.
- `collide(shape, x, y)` is the single legality check, used by movement, rotation (with wall kicks), gravity, ghost piece and game-over detection.
- Every landing goes through `lockPiece()` → `merge()` → `clearLines()` → `spawn()`. `spawn()` calls `endGame()` if the new piece already collides.
- `loop()` (`requestAnimationFrame`) handles gravity and rendering. Pause and game over stop it with `cancelAnimationFrame`; `init()` is also the restart path, so any new state must be reset there.
- Skins: `SKINS` maps name → `{ colors, draw }` (`colors` uses the same indices as `COLORS`); page styling per skin lives in `style.css` under `[data-skin]`, and the name must also be an `<option>` in `#skin-select`.
- HUD updates are explicit: call `updateHUD()` after changing `score`, `lines` or `level`.

## Gotchas

- Changing `COLS`, `ROWS` or `BLOCK` requires updating the `#board` `width`/`height` in `index.html`.
- `drawNext()` hardcodes a 30px block and 4×4 area, matching the 120×120 `#next-canvas`.
- The README documents controls, scoring, speed formula and tunable constants; update it when changing any of them.
