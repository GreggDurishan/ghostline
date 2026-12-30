# GHOSTLINE — Game Bible (current game)

This is the canonical reference for **GHOSTLINE as it is today**, defined from the
code in `test5/js/` (thirteen modules: `config.js`, `coords.js`, `state.js`, `maps.js`,
`player.js`, `ghosts.js`, `rules.js`, `render.js`, `input-ui.js`, `main.js`,
`info-panel.js`, `god-faces.js`, `audio.js`),
`test5/index.html`, `test5/style.css`, and the map files `test5/maps/*.json`.

> **How the ORIGINAL Pac-Man operated: see `test5/bibles/pacbible.md`.**
> This bible describes GHOSTLINE only. Every "known divergence from the original"
> section below points at `pacbible.md` for the original behavior; none of the
> original's mechanics are restated here. Kept **in sync with the code**; terse,
> current-state only (no history/meta). Matches the original are presumed;
> divergences are called out explicitly.

## Subjects

| File | Covers |
|------|--------|
| [`game-movement.md`](game-movement.md) | Coordinate model, fixed-timestep loop, player movement, steering (held keys + 1-step buffer), pixel-level cornering, reversal, wall stops, tunnel wrap, eating pauses, collision test |
| [`game-ghosts.md`](game-ghosts.md) | The four ghosts: identities, AI targeting, steering, speed precedence, frightened state, eyes / respawn, house release system, scatter/chase mode cycle |
| [`game-rules.md`](game-rules.md) | State machine, per-step update ordering, scoring, pellet eating, fruit, extra life, level clear / progression, end bug (level 256), death sequence, game over, reset / restart |
| [`game-maps.md`](game-maps.md) | Map modes, map file format, grid parsing, passability, ghost-house derivation, scatter corners, wall outlines, tunnels, border-run classification (C/B1/B2/B3), border draw pipeline (spine, bay lines, bay fills), screen wrap, level-to-map progression, generated pools (`mapgen/`) and checker gates |
| [`game-presentation.md`](game-presentation.md) | Canvas setup, render draw order, maze / wall / pellet rendering, character rendering (player, ghosts, eyes, fruit), overlays and score popups, HUD, input and UI controls |
| [`game-config.md`](game-config.md) | Every tuning constant with its exact value and source file — speeds, durations, scores, counts, timings |
| [`game-sound.md`](game-sound.md) | Sound: buses, persisted Music/SFX settings, trigger table, loop rules, music source/tempo/loop |

## Overview

GHOSTLINE is a tile-based maze-chase arcade game. The player (a Pac-like wedge) eats
pellets and power pellets across a grid while four named ghosts — **Angler, Lumen,
Coral, Clove** — chase it. Eating a power pellet frightens the ghosts, letting the
player eat them for a chained score. Clearing every pellet advances the level.

- **Entities:** one `player` plus four ghost entities, all stored in
  `game.entities` (`state.js`, `ghosts.js`). Simulation runs in **native
  pixels** where one tile is 8 px (`CONFIG.NATIVE_TILE`, `config.js`); rendering
  scales to the canvas (`coords.js`).
- **Loop:** `requestAnimationFrame` with a **fixed simulation timestep** of
  `1/60` s (`CONFIG.STEP`, `config.js`); real frame time is accumulated and
  consumed in 1/60 s quanta, clamped to 0.25 s (`loop`, `main.js`). All speeds
  are in tiles/second.
- **States:** `start`, `playing`, `paused`, `levelCleared`, `gameOver`, `endBug`
  (`game.state`, `state.js`). Simulation runs only in `playing` and
  `levelCleared`; a READY! freeze (`readyTimer = 2 s`, `config.js`) halts play at
  level start and after each death.
- **Map modes:** `80s` (default), `easy`, `medium`, `hard` — each with its own map
  pool and speed factor; `80s` reuses its single map for every level
  (`MAP_MODES` / `MAP_MODE_FACTOR`, `maps.js`).
- **A run:** 256 levels. Clearing level 255 loads level 256, which is a terminal
  **win-state** ("end bug") — the right half of the maze renders as a garbled glyph
  field, no entities move, and the "End Bug — Game Over" overlay appears
  (`updateLevelCleared` / `startEndBug`, `rules.js`, `rules.js`).
  Losing the last life plays the full death animation through the poof, then
  `gameOver` (`killPlayer`, `rules.js`; `triggerGameOver`, `rules.js`).
- **Starting lives** per map mode: `80s 3, easy 10, medium 5, hard 3`
  (`CONFIG.LIVES`, `config.js`). One **one-shot-per-game** extra life at
  the first crossing of 10,000 points (`config.js`; `addScore`, `rules.js`).

## File map (quick orientation)

| Module | Owns |
|--------|------|
| `config.js` | Every tuning constant (`CONFIG` + `PLAYER_SPEEDS`) — see `game-config.md` |
| `coords.js` | Pure coordinate math (native 8 px tile ↔ canvas px); no state |
| `state.js` | The `game` object, module-level sim state, render-only anim state, PRNG, DOM refs |
| `maps.js` | Map loading/parsing, derived sets (pellets, house, outlines, tunnels, bays, scatter corners), wrap, level loading |
| `player.js` | Player speed, pixel-level cornering, spawn/reset, `updatePlayer` |
| `ghosts.js` | Ghost entities, AI targeting/steering, frightened, eyes, house release, mode touches |
| `rules.js` | Pellet eating, chaser speed-up, fruit, extra life, level clear, end bug, collisions/death/game over/restart |
| `main.js` | Game loop, scatter/chase mode cycle, pause/resume, `update()` ordering, `init()` |
| `render.js` | All drawing: maze, entities, overlays, popups, HUD |
| `input-ui.js` | Keyboard handling, held keys + input buffer, UI controls, querystring sync |
| `info-panel.js` | Right-column info panel: static SVG ghost/fruit art and movement diagrams; live `CONFIG` tables (speeds, scores, frightened durations, Elroy, house dot limits, scatter/chase schedule via `modeCycleForLevel`) |
| `god-faces.js` | Embedded god face path data (`GOD_FACES`) for the godMode player sprite |
| `audio.js` | Sound: shared `AudioContext`, Music/SFX buses, SFX one-shots/loops, looping ABC music bed, persisted audio settings |
