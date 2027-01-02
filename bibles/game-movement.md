# Movement — coordinate model, loop, player

## Coordinate model

- Simulation runs in **native pixels**: one tile is `CONFIG.NATIVE_TILE` = 8 px
  (`config.js`). All speeds are in **tiles/second**; one simulation step
  advances an entity by `speed × (1/60)` tiles = `speed × 8 / 60` native px
  (`updatePlayer`, `player.js`).
- Rendering is a scaled **view** of the native grid. `scaleX()` =
  `canvas.width / (GRID_COLS*8 − 2*CROP)`, `scaleY()` analogous
  (`coords.js`); `nativeToCanvasX/Y` offset by `CROP` = 4 native px per edge
  (`config.js`, `coords.js`) so the outer wall's 4 px solid body fits
  without clipping. The scale is anisotropic (all four map grids are non-square).
- `applyMapData` (`maps.js`) first assigns the canvas `(cols−2) × TILE_SIZE`
  wide by `(rows−2) × TILE_SIZE` tall — the view crops one border tile off
  each side so outer wall lines sit on the canvas edge (render-only "zoom
  in"; game logic stays in native coords) — then `fitCanvas()` (`render.js`)
  resizes the backing store to the viewport at the same aspect. Grid
  dimensions and tile size are the mutable `view` object (`config.js`).

## Simulation loop

- `loop(time)` (`main.js`): `dt = (time − lastTime)/1000`, clamped to 0.25 s
  (spiral-of-death guard); `accumulator += dt`; while `accumulator >= CONFIG.STEP`
  → `update(CONFIG.STEP)`; then `render()` once per rAF;
  `requestAnimationFrame(loop)`.
- `CONFIG.STEP` = `1/60` s (`config.js`).
- Per-step ordering inside `update(step)` (`main.js`):
  1. `paused` → return (all simulation frozen).
  2. **Contact freeze** `deathContact > 0` (~1 s; player + ghosts frozen).
  3. **Death pause** `deathPause > 0` (death animation; ghosts hidden
     only during the initial 0.2 s `deathHideGap`).
  4. **Ghost-eaten pause** `ghostEatPause > 0` (1 s; player + eaten ghost hidden).
  5. **READY! freeze** `readyTimer > 0` (countdown only).
  6. `playing`: mode timer (only when `frightenedTimer <= 0`), house release,
     `updatePlayer`, player mouth/facing (sim-side, wall-clock; frozen while
     `deathContact > 0` or `player.pause > 0`), each `updateGhost`,
     `checkPellets`, `updateFruit`, `checkFruit`, `updateFrightened`,
     `checkCollisions`. `checkPellets` runs `checkLevelClear`, which
     returns immediately unless `game.state === "playing"`.
  7. `levelCleared` → `updateLevelCleared(step)`.
  8. `start` / `gameOver` / `endBug` → simulation stopped.

## Player entity

- Created by `spawnPlayer()` (`player.js`) at `playerStart` (first two `P`
  tiles, single-`P` fallback, `maps.js`); resets `inputBuffer` and
  `swipeBuffer`, `playerMouth = 0.5`, `playerFacing` = right.
- Stored fields: `x`/`y` (native px position — exact pixel position during
  a cornering turn, tile center on tile arrival, otherwise the last committed
  position, off-center by the half-tile spawn offset or a corner turn's
  `post` offset), `dir` (`{dr, dc}`, `{0,0}` when stopped), `accX`/`accY`
  (native-px distance along the direction of motion), `pause`, `turning` +
  turn sub-fields, `sliding`. There are **no** `row`/`col`/`progress` fields
  — the current tile is always derived from the pixel position
  (`truePosX`/`truePosY`, `player.js`; `playerCenterTile()`, `player.js`).
- Tile arrival triggers when `truePos` crosses the next tile center ahead of
  `x`/`y` — 4 px from a half-tile spawn, `NATIVE_TILE − post` px after a
  corner turn — committing to that center with the overshoot as accumulator,
  so the offset is preserved with no snap-back (`updatePlayer`, `player.js`).

## Speed

- `getPlayerSpeed()` (`player.js`) = `scaledSpeed("player")` normally, or
  `scaledSpeed("playerFrightened")` while `frightenedTimer > 0` (ghosts
  frightened) — base per-level speed × `MAP_MODE_FACTOR[game.mapMode]`, or
  × `gameSpeedScale` when the gamespeed slider has set an override.
  The switch to the frightened band is via `frightenedTimer` (set by a power
  pellet); there is no separate power-pellet-specific speed.
- Base speeds (`CONFIG.SPEEDS.player` = `PLAYER_SPEEDS`, `config.js`),
  tiles/s, by level band (`speedBand`, `player.js`: L1, L2–4, L5–20, L21+):
  **7.5 / 8.4375 / 9.375 / 8.4375**.
- Frightened speeds (`CONFIG.SPEEDS.playerFrightened` =
  `PLAYER_FRIGHTENED_SPEEDS`, `config.js`), tiles/s, by level band:
  **8.4375 / 8.90625 / 9.375 / 8.4375** — 112.5% / 105.6% / 100% / 100%
  of the normal band speeds.
- Map-mode factors (`MAP_MODE_FACTOR`, `maps.js`): `80s 1.0, easy 0.85,
  medium 1.0, hard 1.10`.

## Steering — held keys + 1-step input buffer

- **Held direction** (`heldDirs`, `input-ui.js`): a stack of direction keys
  currently held, in press order; `desiredDir()` = the joystick's dominant
  axis while a joystick is active, else the most recently pressed
  still-held direction, `null` when none. Entries are `{key, dir, at}`:
  added on `keydown` (auto-repeat ignored), removed on `keyup` by exact
  `key`, so WASD and arrow aliases sharing a direction are distinct entries.
- **Immediate applicability** (`isDirImmediatelyApplicable`, `input-ui.js`):
  a press commits immediately only when (a) the player is **stopped** and the tile
  in that direction is `isFloor` (a tunnel exit does not qualify here), (b) it
  continues the current direction, or (c) it is a **180° reversal**. A
  **perpendicular turn while moving is NOT immediately applicable — it is
  buffered**.
- **1-step input buffer** (`inputBuffer`, `input-ui.js`): a non-applicable
  keyboard press is stored (latest press wins, timestamped on write). At
  the **next tile center**, steering tries candidates in order —
  the newer of `inputBuffer`/`swipeBuffer` (by timestamp) first, then
  the other, then joystick candidates, then all held keyboard
  directions (`candidateDirs`, `player.js`) — taking the first
  open from the relevant tile. While moving, held directions are ranked
  reversal, then turns (perpendicular to the current direction), then
  straight continuation, most recently pressed first within each class
  — so a held turn beats a held straight at an intersection offering
  both, and opposite held directions resolve to the latest press.
  `inputBuffer` is cleared on non-sliding tile-center arrivals, on
  corner-turn start, on every player (re)spawn, when a start-from-stop
  or a reversal uses its direction, and on an immediately-applicable
  press (a new press overwrites it). **Ghosts never buffer.**
- **Held-axis joystick** (`joystick`, `input-ui.js`): while a touch is
  held, each axis (`h`/`v`) registers independently past the axis
  threshold when displacement reaches the deadzone; inside the deadzone
  the previous `h`/`v` are kept, while magnitudes always track
  displacement. Intent is live only — re-evaluated per frame from
  `h`/`v` (`joystickCandidates`), never buffered during the touch.
  On pointerup the last selected direction (`joystickCandidates[0]`)
  is captured into `swipeBuffer` (`{dr, dc, at, tilesLeft: 5}`), then
  the live intent is discarded. The captured direction survives
  exactly 5 tile centers, then expires (one tile decremented per
  non-sliding tile-center arrival, including corner-turn centers);
  it is consumed when a turn, start, or reversal uses its direction. Moving: reversal first, then the perpendicular
  axis when its displacement reaches 60% of the parallel axis (a small
  drift cannot steal a turn), then the parallel axis. Stopped:
  larger-magnitude axis first, then the other. `desiredDir()`
  returns the joystick dominant axis while active, else the most
  recent held key.
- **Reversal** (`player.js`): if a steering candidate is exactly opposite
  the current one, the player reverses **immediately from its current
  position** — `x/y` re-based to the next center and the accumulator
  inverted (`8 − acc`); not allowed during a cornering turn or while
  sliding. A held reversal only qualifies when it is the most recently
  pressed held direction, so holding opposite directions settles on the
  latest press instead of flipping back and forth. A reversal from a
  buffer is suppressed by a newer held press, and a held reversal is
  suppressed by a newer buffer intent; a live joystick reversal always
  qualifies. A reversal consumes any buffer holding its direction. The
  reversal is applied without checking the tile behind;
  a wall stop is not applied inside the arrival loop, so a stop at the
  nearer center happens on a later `updatePlayer` frame (`player.js`).
- **Start from a stop** (`player.js`): the first steering candidate open
  from the current tile begins movement; otherwise the player stays
  pinned at the tile center.
- **Auto-start** (`main.js`): when `readyTimer` expires and `desiredDir()`
  is null (no held direction or joystick axis) and there is no
  `inputBuffer` or `swipeBuffer`, the player starts moving left if that
  tile is open.
- While `sliding` (tunnel wrap), `inputBuffer` and `swipeBuffer` are
  still candidates, but joystick and held intent are suppressed
  (`player.js`).

## Wall stop

If the tile the player is heading toward is a wall (and not a tunnel exit), the
player stops dead at the current tile center (`dir = {0,0}`, accumulators 0)
(`player.js`). The check happens **before** the accumulator grows, so the
player never over-travels into the wall tile, and is skipped when a
perpendicular cornering turn would start (`player.js`). Movement `dir` is
zeroed, but facing (`playerFacing`) is retained; ahead-offset targeting uses
`playerFacingDir()` (`player.js`), not movement `dir`.

## Pixel-level cornering (turns)

When the player commits a **perpendicular** turn, it does **not** snap at the tile
center. It performs a cornering maneuver (`startCornerTurn` / `advanceCornerTurn`,
`player.js`):

- The turn **begins `pre` px before** the tile center, moves 1 px in the old
  direction + 1 px in the new direction per frame for the first
  `min(turnDist, post)` frames (double speed in that diagonal phase), then
  moves only in the direction still outstanding for the remaining
  `|turnDist − post|` frames, and **settles `post` px after** the center on
  the new direction's centerline.
- Offsets are mirrored per entry side (`cornerPre`/`cornerPost`, `player.js`):
  entering from the **left/top** → `pre = 3`, `post = 4`; from the **right/bottom**
  → `pre = 4`, `post = 3`.
- The turn starts only when the player is within the pre-turn window
  (`acc >= 8 − pre` and `acc < 8`), the next tile itself is floor or a tunnel
  exit, and the new direction is open from the next tile center
  (`player.js`); otherwise the turn falls back to the center-commit.
- Duration: `max(turnDist, post)` frames, where `turnDist` is the actual starting
  distance to the turn center, rounded up to a whole pixel at turn start
  (`startCornerTurn`, `player.js`) so the turn runs on integer px steps — a
  late entry shortens the turn by one frame per pixel of lateness
  (`advanceCornerTurn`, `player.js`). On-time entry: 4 frames.
- A **reversal is not applied mid-turn**; during a turn the tile is derived from
  the pixel position (`playerCenterTile()`, `player.js`) so pellet
  detection and ghost targeting stay correct.
- Tile-arrival eating pauses are skipped while turning and while sliding
  (the pellet is still consumed by `checkPellets`); the power-pellet pause
  is likewise skipped during a turn.
- **Ghosts are unaffected** — they keep center-only turns.

## Tunnel wrap & sliding

- Tunnel lines are derived from the grid at load (`deriveTunnels`, `maps.js`):
  a row is a tunnel row when its leftmost or rightmost tile is not a wall; a column
  is a tunnel column when its topmost or bottommost tile is not a wall.
- `applyWrap(r, c, entity)` (`maps.js`): an off-grid step on a tunnel line
  wraps to the opposite side (left↔right on a tunnel row, top↔bottom on a tunnel
  column); fractional in-range coordinates pass through un-floored (so a 13.5
  centerline start doesn't snap); if the landing tile is a wall the entity
  **slides** away with `entity.sliding = true`.
- Player (`player.js`): on wrap, reposition to the wrapped tile center
  (`y = wr*8 + 4`, `x = wc*8 + 4`); while `sliding`, keep moving in the same
  direction at normal speed, no steering, no stopping, until a floor tile is
  reached. `applyWrap` returns null for an off-grid step on a non-tunnel line
  or a step more than one tile off-grid; that state calls
  `resetPlayerToStart(p)` (`player.js`) — the player is restored to its
  start position.

## Eating pauses

- Crossing a **regular dot's center**: `p.pause = CONFIG.EAT_PAUSE` = `1/60` s
  (1 frame) (`config.js`, `player.js`).
- Crossing a **power pellet's center**: `p.pause = CONFIG.POWER_PELLET_PAUSE` =
  `3/60` s (3 frames) (`config.js`).
- Implemented as a **movement pause** (`p.pause` decremented by `step`, position
  preserved), not a reduced speed (`player.js`). The pellets themselves are
  consumed by `checkPellets()` **after** `updatePlayer` (`rules.js`). The
  mouth animation freezes during the pause (render-only).

## Collision test

- The player and a ghost collide when their center points land in the
  **same tile** (`entitiesCollide`, `rules.js`). Eyes ghosts are skipped
  and lethal hits are skipped under god mode (`checkCollisions`, `rules.js`).
  Two entities that swap tiles in one frame (pass-through) are not in the same tile,
  so no collision — this emerges naturally from the test.

## Known divergences from the original

- **Held-direction steering + 1-step input buffer** is GHOSTLINE's steering model
  (`input-ui.js`). See `pacbible.md` for the original's input model.
- **Map-mode speed factors and per-mode starting lives** (`MAP_MODE_FACTOR`,
  `livesForMapMode`, `maps.js`) are GHOSTLINE difficulty knobs with no
  original counterpart.
