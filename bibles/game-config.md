# Config — every tuning constant

All constants live in `test5/js/config.js` (`CONFIG` + `PLAYER_SPEEDS`).
Speeds are in **tiles/second**, indexed by level band
`[L1, L2–4, L5–20, L21+]` (`speedBand`, `player.js`). `MAP_MODE_FACTOR`
(`maps.js`): `80s 1.0, easy 0.85, medium 1.0, hard 1.10`, applied at
speed lookup unless the gamespeed slider override (`gameSpeedScale`,
`state.js`) is set; the gamespeed slider range is 0–300.

## Grid / canvas

| Constant | Value | Ref | Notes |
|----------|-------|-----|-------|
| `view.GRID_COLS` / `view.GRID_ROWS` | 21 / 23 (defaults) | `config.js` | Mutable `view` object; overwritten per mode by `applyMapData` (`maps.js`) |
| `view.TILE_SIZE` | 32 (default) | `config.js` | Mutable `view` object; overwritten per mode (`maps.js`) |
| `WALL_LINE_WIDTH` | 3 px | `config.js` | Wall outline stroke |
| `WALL_CORNER_RADIUS` | 0.5 (fraction of a tile) | `config.js` | Rounded wall corners |
| `CHAR_SIZE` | 1.625 (× `NATIVE_TILE`) | `config.js` | Character diameter = 13 native px — the visible character inside the original's 16×16 sprite (buffer around the edges) |
| `WALL_LINE_INSET` | 0.5 tile (4 native px) | `config.js` | Light-blue line center inset into the wall tile |
| `WALL_LINE_INSET_CONCAVE` | 0.6875 tile (5.5 px) | `config.js` | Deeper inset at concave (reflex) corners |
| `NATIVE_TILE` | 8 px | `config.js` | One tile = 8 native px (original arcade pixel model) |
| `CROP` | 4 native px | `config.js` | View crop per edge (outer wall's 4 px solid body fits) |
| `TILE_SIZES` | easy 44, medium 32, hard 32, 80s 24 | `config.js` | Per-mode canvas tile size (px) |

## Speeds (tiles/s)

| Constant | L1 | L2–4 | L5–20 | L21+ | Ref |
|----------|-----|------|-------|------|-----|
| `player` (= `PLAYER_SPEEDS`) | 7.5 | 8.4375 | 9.375 | 8.4375 | `config.js` |
| `playerFrightened` (= `PLAYER_FRIGHTENED_SPEEDS`) | 8.4375 | 8.90625 | 9.375 | 8.4375 | `config.js` |
| `ghostNormal` | 7.03125 | 7.96875 | 8.90625 | 8.90625 | `config.js` |
| `ghostFrightened` | 4.6875 | 5.15625 | 5.625 | 5.625 | `config.js` |
| `ghostTunnel` | 3.75 | 4.21875 | 4.6875 | 4.6875 | `config.js` |
| `chaserSU1` (= `PLAYER_SPEEDS`) | 7.5 | 8.4375 | 9.375 | 8.4375 | `config.js` |
| `chaserSU2` | 7.96875 | 8.8125 | 9.84375 | 9.84375 | `config.js` |
| `eyes` | 15 | 15 | 15 | 15 | `config.js` |

## Frightened

| Constant | Value | Ref | Notes |
|----------|-------|-----|-------|
| `FRIGHTENED_DURATIONS` | `[6,5,4,3,2,5,2,2,1,5,2,1,1,3,1,1,0,1,0]` | `config.js` | Seconds per level, L1–L19; **0 for L17 and L19+** (`frightenedDuration`, `ghosts.js`). Non-monotonic on purpose — do NOT smooth. |
| `FRIGHTENED_FLASHES` | `[5,5,5,5,5,5,5,5,3,5,5,3,3,5,3,3,0,3,0]` | `config.js` | White flashes per level (L17/L19+ = 0) |
| `FRIGHTENED_FLASH_HALF_FRAMES` | 14 | `config.js` | Frames per dimmed/white half-cycle; flashing starts flashes × 28 frames before expiry |

## Chaser ("Elroy") speed-up

`CHASER_ELROY` (`config.js`): per-level dots-remaining thresholds. The
speed-up triggers when regular dots left on the board fall to (or below) the
threshold. `su1` → `speedUp = 1` (player speed), `su2` → `speedUp = 2`
(`+5` points on the 9.375 max-base scale: 85% / 95% / 105% of 9.375,
not of player speed).

| Level | su1 (dots left) | su2 (dots left) |
|-------|-----------------|-----------------|
| 1 | 20 | 10 |
| 2 | 30 | 15 |
| 3–5 | 40 | 20 |
| 6–8 | 50 | 25 |
| 9–11 | 60 | 30 |
| 12–14 | 80 | 40 |
| 15–18 | 100 | 50 |
| 19+ | 120 | 60 |

## Ghost-house release

| Constant | Value | Ref | Notes |
|----------|-------|-----|-------|
| `HOUSE_DOT_LIMITS` | L1 id 3 0 / id 2 30 / id 4 60; L2 id 3 0 / id 2 0 / id 4 50; L3+ all 0 | `config.js` | Personal dot limits by id (preference id 3 > id 2 > id 4); band values keyed coral / lumen / clove, so id 3 uses the coral-band value and id 2 the lumen-band value |
| `HOUSE_GLOBAL_DOT_LIMITS` | id 3 7, id 2 17, id 4 32 | `config.js` | Single global dot counter after a death, same id keying |
| `HOUSE_NO_DOT_TIME` | 4 s | `config.js` | No-dot safety timer (levels 1–4) |
| `HOUSE_NO_DOT_TIME_L5` | 3 s | `config.js` | No-dot safety timer (level 5+) |

## Lives & readiness

| Constant | Value | Ref | Notes |
|----------|-------|-----|-------|
| `LIVES` | easy 10, medium 5, hard 3, 80s 3 | `config.js` | Starting lives per map mode |
| `READY_TIME` | 2 s | `config.js` | READY! text at level start / after death |
| `EXTRA_LIFE_STEP` | 10,000 | `config.js` | **One-shot per game** — a single extra life on the FIRST crossing of 10,000; `resetGameState` re-arms it |

## Pauses

| Constant | Value | Ref | Notes |
|----------|-------|-----|-------|
| `EAT_PAUSE` | 1/60 s (1 frame) | `config.js` | Player pause per regular dot crossed |
| `POWER_PELLET_PAUSE` | 3/60 s (3 frames) | `config.js` | Player pause on a power pellet |
| `GHOST_EATEN_PAUSE` | 1 s | `config.js` | Whole-simulation pause when a ghost is eaten |

## Scoring

| Constant | Value | Ref |
|----------|-------|-----|
| `SCORE_PELLET` | 10 | `config.js` |
| `SCORE_POWER_PELLET` | 50 | `config.js` |
| `SCORE_GHOST_CHAIN` | [200, 400, 800, 1600] | `config.js` |
| `SCORE_LEVEL_CLEAR` | 500 | `config.js` |

## Fruit

`FRUIT_TABLE` (`config.js`): per-level fruit type and points.

| Fruit | Points | Level |
|-------|--------|-------|
| jellyfish | 100 | 1 |
| seashell | 300 | 2 |
| starfish | 500 | 3–4 |
| urchin | 700 | 5–6 |
| conch | 1000 | 7–8 |
| pearl | 2000 | 9–10 |
| trident | 3000 | 11–12 |
| crown | 5000 | 13+ |

| Constant | Value | Ref | Notes |
|----------|-------|-----|-------|
| `FRUIT_SPAWN_DOTS` | [70, 170] | `config.js` | Dots eaten when fruit spawns (power pellets don't count) |
| `FRUIT_VISIBLE` | 9 s (+ random 0..1) | `config.js` | Fruit display time = 9–10 s |
| `FRUIT_SCORE_TIME` | 1 s | `config.js` | Fruit points popup (no simulation pause) |

## End bug

| Constant | Value | Ref | Notes |
|----------|-------|-----|-------|
| `KILL_SCREEN_LEVEL` | 256 | `config.js` | Triggered by clearing level 255 (`game.level + 1 >= 256`); level 256 is never played |
| `KILL_SCREEN_SEED` | 1337 | `config.js` | Deterministic seed for the garble field |

## Loop

| Constant | Value | Ref | Notes |
|----------|-------|-----|-------|
| `STEP` | 1/60 s | `config.js` | Fixed simulation timestep |

## Known divergences from the original

The `80s` mode (factor 1.0) **faithfully reproduces the original's tuning** —
it is not a divergence: every base speed (player, `ghostNormal`,
`ghostFrightened`, `ghostTunnel` — exact Table A.1 percentages), the Elroy
thresholds, `FRIGHTENED_DURATIONS` / `FRIGHTENED_FLASHES`, the no-dot
timers, the eating pauses, the pellet and ghost-eat
scores, and the fruit spawn dots and visibility all match the original (see
`pacbible.md`), including the house-release dot-limit values and id keying.

GHOSTLINE's own in this file:

- `MAP_MODE_FACTOR` (per-mode speed factors) and the per-mode starting lives.
- `FRIGHTENED_FLASH_HALF_FRAMES` = 14 (flash model).
- `GHOST_EATEN_PAUSE` = 1 s (whole-simulation pause).
- `SCORE_LEVEL_CLEAR` = 500.
- The one-shot extra life at 10,000.
- The marine-themed fruit types (the point values, spawn dots, and visibility
  match the original).
- The end-bug constants (`KILL_SCREEN_LEVEL`, `KILL_SCREEN_SEED`).
