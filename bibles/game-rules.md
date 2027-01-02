# Rules — state machine, scoring, pellets, fruit, life, level clear, death, end bug

## State machine

`game.state` (`state.js`) takes six values: `start`, `playing`, `paused`,
`levelCleared`, `gameOver`, `endBug`.

- `start` — start overlay shown; entities placed and visible behind it;
  simulation stopped. A direction-key press (arrows + WASD) or Space
  starts the game (`startGame`, `input-ui.js`), which sets
  `readyTimer = CONFIG.READY_TIME` and starts the music.
- `playing` — simulation runs: sub-freezes first (`deathContact` 1.0 s,
  `deathPause`, `ghostEatPause`, `readyTimer`), then `updateModeTimer`
  (paused while `frightenedTimer > 0`), `updateHouseRelease`,
  `updatePlayer`, mouth/facing, ghost updates, `checkPellets`,
  `updateFruit`, `checkFruit`, `updateFrightened`, `checkCollisions`
  (`main.js:update`; see `game-movement.md`).
- `paused` — `pauseGame()` (`main.js`) halts all simulation, only from
  `playing`; `resumeGame()` only from `paused` (Space toggles).
- `levelCleared` — the 2 s level-clear pause; `updateLevelCleared(step)`
  (`rules.js`) counts it down, then loads the next level and returns
  to `playing`.
- `gameOver` — terminal lose-state; "Game Over" overlay with final score;
  simulation stopped.
- `endBug` — terminal **win-state** at level 256 (see below); simulation
  stopped; "End Bug — Game Over" overlay with final score.

## Scoring

`addScore(n)` (`rules.js`) adds to `game.score` and handles the
one-shot extra life.

| Event | Points | Ref |
|-------|--------|-----|
| Regular pellet | 10 | `SCORE_PELLET`, `config.js` |
| Power pellet | 50 | `SCORE_POWER_PELLET`, `config.js` |
| Ghost eaten (chain) | 200 / 400 / 800 / 1600, doubling per ghost in the same frightened round, capped at 1600 | `SCORE_GHOST_CHAIN`, `config.js`; `checkCollisions`, `rules.js` |
| Level clear | 500 | `SCORE_LEVEL_CLEAR`, `config.js`; `checkLevelClear`, `rules.js` |
| Fruit | per `FRUIT_TABLE` | `config.js` |

- **Extra life — one-shot per game**: the first crossing of 10,000 points
  awards one life, then `nextLifeAt = Infinity` (`rules.js`; `config.js`).
  `resetGameState` re-arms it to 10,000 on a fresh game (`rules.js`).

## Pellet eating

`checkPellets()` (`rules.js`) runs **after** `updatePlayer` each step:

- The player's center tile (`playerCenterTile()`) is checked against the
  `pellets` set (keyed `"row,col"`). A regular dot: removed, +10, `dotsEaten++`,
  `houseDotCounter++`, `noDotTimer = 0`, `updateChaserSpeedUp()`, and fruit
  spawn check.
- A **power pellet** (`powerPellets` set): removed, +50, `activateFrightened()`
  (all non-eyes ghosts, including in-house, enter frightened for the
  level-dependent duration and `ghostChain` resets — see `game-ghosts.md`).
- Power pellets do **not** count toward `dotsEaten` (the fruit-spawn and house
  release dot counts).
- `checkLevelClear()` runs on every `checkPellets()` invocation (not only
  after eating) and tests whether all pellets are gone. It returns
  immediately unless `game.state === "playing"`.
- The eating **pauses** (1 frame dot / 3 frames power) are movement pauses on
  the player, set in `updatePlayer` — see `game-movement.md`.

## Fruit

- **Spawn**: twice per level, when exactly **70** and **170** dots have been
  eaten (`CONFIG.FRUIT_SPAWN_DOTS`, `config.js`; `checkPellets`,
  `rules.js`). `spawnFruit()` (`rules.js`) places the level's fruit
  on the next tile of the `fruitSpawns` list, cycled (spawn 1 → tile 0,
  spawn 2 → tile 1, …). `fruitSpawns` always includes
  `defaultFruitSpawn` first (prepended in `applyMapData`, `maps.js`),
  followed by any map `notes.fruit_spawns` tiles — so fruit always
  spawns, even when the map lists no extra tiles; the length-0 guard
  in `spawnFruit` is defensive only. If a fruit is still visible when
  the second spawn fires, `spawnFruit` returns without replacing it or
  advancing the spawn cycle. The default spawn is centered at
`defaultFruitSpawn.col * NATIVE_TILE` (not the tile center).
- **Fruit by level** (`CONFIG.FRUIT_TABLE`, `config.js`):
  jellyfish 100 (L1), seashell 300 (L2), starfish 500 (L3–4), urchin 700
  (L5–6), conch 1000 (L7–8), pearl 2000 (L9–10), trident 3000 (L11–12),
  crown 5000 (L13+).
- **Visibility**: the fruit is visible for `FRUIT_VISIBLE` + random(0..1) =
  **9–10 s** (`config.js`; `spawnFruit`, `rules.js`). `updateFruit(step)`
  ticks the timer down (`rules.js`).
- **Collection**: `checkFruit()` (`rules.js`) — the fruit straddles two
  tiles horizontally (its spawn tile and the tile to its left); the player
  collects it when its center is in either, gains `fruit.points`, and a
  render-only pickup burst + points popup play (`FRUIT_SCORE_TIME` = 1 s,
  `config.js`; no simulation pause).
- **Cleared** on level start, death, restart, reset, and end bug
  (`clearFruit`, `rules.js`) — fruit never carries across a level or death.
  `clearFruit` nulls only the fruit; the spawn index (`fruitSpawnIndex`)
  resets only on level/restart (`updateLevelCleared`, `resetGameState`,
  `rules.js`), so a death preserves the spawn cycle.

## Level clear & progression

- `checkLevelClear()` (`rules.js`): when `pellets.size === 0 &&
  powerPellets.size === 0`, +500 — including clearing level 255.
  If `game.level + 1 >= CONFIG.KILL_SCREEN_LEVEL`
  (clearing level 255 only; level 256 is never played), no flash, no
  `levelCleared` pause, and **no fanfare**: `enterEndBug()` clears
  `levelClearFlash`/`levelClearTimer`, `loadLevel(256)`, syncs level
  controls, then `startEndBug()` (audio stopped there, not by this branch).
  Otherwise state → `levelCleared`,
  `levelClearTimer = 2 s`, a render-only full-canvas flash is stamped,
  and music pauses with a chord fanfare.
- `updateLevelCleared(step)` (`rules.js`): counts down the 2 s, stops all
  loops, then `loadLevel(nextLevel)`, then resumes music (the 256 branch
  calls `enterEndBug()` instead — no loop stop or music resume; retained
  only as a guard if `levelCleared` is somehow entered on the last level).
  - otherwise → `loadLevel(nextLevel)`, reset `frightenedTimer`, `ghostChain`,
    `dotsEaten`, `elroySuspended`, house release to "personal", clear fruit,
    `startModeCycle()` (every level starts in scatter), `spawnPlayer()`,
    `spawnGhosts()`, `readyTimer = CONFIG.READY_TIME` (2 s, `config.js`),
    state → `playing`.

## Death sequence

- `killPlayer()` (`rules.js`): `game.lives--`, `frightenedTimer = 0`,
  `ghostChain = 0`, `clearFruit()`, frightened-loop stop and music pause.
  If `game.lives <= 0`, `finalDeath = true` (the death animation plays
  fully through the poof, then `triggerGameOver`). A **contact freeze**
  of 1.0 s (`deathContact`) holds the player + ghosts visible at the
  contact point; the player's mouth and facing at contact are captured
  so the death animation opens from exactly where the player was.
- After the contact freeze, the death animation runs (`deathPause` =
  `deathOpenDuration() + DEATH_HIDE_GAP + DEATH_POOF`; the `deathHideGap`
  = 0.2 s hides the **ghosts**, the player stays visible frozen at the
  captured mouth/facing, `state.js`). When it finishes, a final death
  calls `triggerGameOver()`; otherwise `afterDeathPause()` (`rules.js`):
  `startModeCycle()`, `spawnPlayer()`, `spawnGhosts()` (resets every
  ghost's `speedUp` to 0), `elroySuspended = true` (Elroy stays
  suspended until Clove leaves the house), `resetHouseRelease("global")`,
  `readyTimer = 2 s`, music resume.
- **Collisions** (`checkCollisions`, `rules.js`): same-tile center test
  (`entitiesCollide`), eyes harmless, one eat per frame, `ghostEatPause =
  CONFIG.GHOST_EATEN_PAUSE` (1 s); two passes — first eat a frightened
  ghost, then judge lethal hits, so an eatable ghost is eaten before a
  lethal collision on the same tile. Under god mode the lethal pass is
  skipped.
- **No post-death invulnerability** — the respawning player is vulnerable
  immediately.
- **God mode** (`godMode`, `state.js`): lethal non-frightened ghost hits are
  skipped in `checkCollisions` (`rules.js`); frightened-ghost eating and
  chain scoring are unaffected. It persists across level clears and
  across page refreshes (restored from localStorage on init) and
  across restart or map-mode/level change; it changes only when
  toggled.

## Game over

`triggerGameOver()` (`rules.js`): state → `gameOver`, show the
"Game Over" overlay with `game.score`, update the HUD. Simulation stops.
Reached only from the last-life death (after the full death animation).

## End bug (level 256)

- **Terminal win-state.** Clearing level 255 goes directly to level 256
  (level 256 is never played), which is not a playable level:
  `startEndBug()` (`rules.js`) sets state → `endBug`, clears fruit,
  stops all audio, seeds the garble field, and shows the "End Bug —
  Game Over" overlay with the final score. No entities move; the
  simulation is frozen.
- **Garble field** (`seedGarbleField`, `rules.js`): a deterministic
  field of random glyphs (from `KILL_GLYPHS`) and colors (from
  `KILL_GLYPH_COLORS`) covering the **right half** of the maze
  (cols ≥ `floor(C/2)`), seeded with `CONFIG.KILL_SCREEN_SEED` = 1337
  (`config.js`) so the garble is identical on every load. Each glyph has
  a deterministic flicker phase.
- `CONFIG.KILL_SCREEN_LEVEL` = 256 (`config.js`) is the level that
  triggers the end bug.

## Reset / restart

- `resetGameState()` (`rules.js`): the shared reset core — score 0,
  lives = `livesForMapMode(mapMode)`, clear all timers/counters,
  `elroySuspended = false`,
  `resetHouseRelease("personal")`, `clearFruit()`, `deathMouth`/
  `deathFacing` reset, re-arm `nextLifeAt` to 10,000, clear render-only
  anim state, `startModeCycle()`, `spawnPlayer()`, `spawnGhosts()`,
  `updateHUD()`.
- `restartGame()` (`rules.js`): the **Start Over** button (game over
  and end bug). Hides both terminal overlays, `loadLevel(1)`, syncs level
  controls, `resetGameState()`, `readyTimer = 2 s`, state → `playing`,
  music start.
- `resetGame()` (`rules.js`): reset to a fresh `start` state for the
  currently loaded map — used on init and when the user changes map mode or
  level. The caller has already called `loadLevel()`; this clears state,
  places player + ghosts (visible behind the start overlay), shows the start
  overlay, hides the terminal overlays and the pause overlay, state →
  `start`.

## Known divergences from the original

- **Fruit types** are GHOSTLINE's own (marine-themed, jellyfish → crown);
  the point values (100–5000), spawn dots (70/170), and visibility (9–10 s)
  match the original. See `pacbible.md`.
- **End bug as a terminal win-state** at level 256 (garbled right half,
  frozen simulation) is GHOSTLINE's own ending. See `pacbible.md` for the
  original's level structure.
- **Level-clear bonus** of 500 and the 2 s level-clear pause are GHOSTLINE's
  own. See `pacbible.md`.
- **Collision precedence**: a frightened-ghost eat is judged before a
  lethal hit on the same tile (two passes in `checkCollisions`,
  `rules.js`). Flagged as a divergence only for want of information:
  the original precedence is unknown (the pacbible does not record it),
  not proven different.
- **Multiple fruit-spawn tiles**: fruit cycles through the default spawn
  plus any map `notes.fruit_spawns` tiles (`applyMapData`, `maps.js`);
  the original has a single below-pen spawn location.
- **Extra life is one-shot**: only the first 10,000-point crossing grants
  a life (`addScore`, `rules.js`); the original offers configurable
  thresholds (10,000 / 15,000 / 20,000 / none).
