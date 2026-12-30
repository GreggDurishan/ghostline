# GHOSTLINE — Pac-Man Bible (the ORIGINAL 1980 arcade game)

This is the canonical reference for **the ORIGINAL Pac-Man (1980 arcade)**,
drawn from **"The Pac-Man Dossier"**
(https://www.gamedeveloper.com/design/the-pac-man-dossier,
February 22, 2009), the primary source.

Also cited: Chris Lomont, **"Pac-Man Emulation Guide"** v0.1, October 2008
(https://www.lomont.org/software/games/pacman/PacmanEmulation.pdf).

> **How the CURRENT GHOSTLINE game operates: see `test5/bibles/gamebible.md`.**
> This bible describes the ORIGINAL game only. It is a *reference for the
> original*, not a spec for GHOSTLINE — GHOSTLINE diverges from the original
> in many places, and none of the original's mechanics are restated in
> `gamebible.md`. **Do not edit this bible unless specifically asked.**

## Subjects

| File | Covers |
|------|--------|
| [`pac-scale.md`](pac-scale.md) | Frame/scale basis (60.61 Hz, 100% = 1.25 px/frame), the speed-percentage map, and the full Table A.1 level-specification table (per-level speeds, Elroy thresholds, frightened time, flash count, fruit) |
| [`pac-player.md`](pac-player.md) | Player movement: 4-way grid motion, continuous pixel position, per-level speed, the 1-frame dot / 3-frame energizer eating pause, cornering (pre/post-turn, 45-degree double speed), spawn position |
| [`pac-ghosts.md`](pac-ghosts.md) | Ghost AI: the four personalities (Blinky/Pinky/Inky/Clyde) and their chase targets, no-reversal + system-forced reversal rule, scatter corners, frightened wandering (PRNG), eyes/return, house release (dot counters, no-dot timer), scatter/chase cycle |
| [`pac-collision.md`](pac-collision.md) | Collision & eating: same-tile (center-point) collision test, the pass-through bug, pellet/energizer eating, ghost-eat scoring chain |
| [`pac-scoring.md`](pac-scoring.md) | Scoring & fruit: dot/energizer/ghost point values, fruit by level (symbol + points), fruit spawn timing, fruit/level counter, extra life, perfect score |
| [`pac-levels.md`](pac-levels.md) | Levels & lives: level progression, the "same maze after 21" rule, per-level speed/timer changes, starting lives, extra life, the level-256 "split-screen" kill screen |
| [`pac-death.md`](pac-death.md) | Death & respawn: what happens on capture, ghost return to pen, Pac-Man reset, READY! text, the ghost bug (eaten at the pen door) |
| [`pac-tunnel.md`](pac-tunnel.md) | Tunneling & wrap: the two side tunnels, wrap-around, the tunnel "pink zones" (ghost speed penalty), the "red zones" (no upward turn) |

## Overview

The original Pac-Man is a tile-based maze-chase arcade game. The player
(Pac-Man) eats pellets and power pellets across a 28 x 31 tile maze
(224 x 248 px native, 8 px tiles; native screen 224 x 288 px, a 28 x 36
tile grid) while four ghosts — **Blinky** (red), **Pinky**
(pink), **Inky** (cyan), **Clyde** (orange) — chase it. Eating a power pellet
frightens the ghosts (dark blue, slowed), letting the player eat them for a
chained score (200/400/800/1600). Clearing all 244 dots advances the level.

Key structural facts (the model everything else hangs on):

- **Continuous pixel positions, not tile+fraction.** Every actor has a single
  (x, y) pixel center; the occupied tile is `floor(center / 8)`. Sub-pixel
  accumulators step the center by whole pixels each frame. This is what makes
  cornering and the pass-through bug work.
- **Same-tile collision.** Pac-Man and a ghost collide iff their center points
  occupy the same 8x8 tile on the same frame. No bounding-box overlap.
- **Speeds as percentages of a 100% base** (75.75757625 px/s = 1.25 px/frame
  at native 60.606061 Hz). Every level has a fixed speed band.
- **Deterministic frightened wandering.** The PRNG is re-seeded (same seed) at
  each level start and each death, so frightened paths repeat.
- **The level counter starts at ZERO**, which is the root of the level-256
  kill screen.
