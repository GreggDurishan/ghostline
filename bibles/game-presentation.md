# Presentation — canvas, render draw order, characters, overlays, HUD, input

## Canvas setup

- `applyMapData` (`maps.js`) sets the map's backing dims
  (`(cols−2) × TILE_SIZE` × `(rows−2) × TILE_SIZE`) and records `mapAspect`.
- `fitCanvas()` (`render.js`) auto-fits the backing store to the viewport
  (largest size fitting the viewport minus the header row and page padding,
  preserving `mapAspect`; DPR capped at 2), via `setCanvasSize(w, h)`,
  which also rebuilds the render caches. Runs at load, on every map load,
  and on window resize (debounced 100 ms). No manual canvas-size control.
- Rendering scales native 8 px tiles to canvas px via `coords.js`
  (`scaleX`/`scaleY`, `nativeToCanvasX/Y`, `CROP = 4`) — see `game-movement.md`.
- `rebuildRenderCaches()` (`render.js`) rebuilds the render caches
  (`RD2`/`RD3`/`RD4`) after a map load and on every `setCanvasSize`
  — precomputed draw data for the maze passes (floor, walls, pellets).

## Render draw order

`render()` (`render.js`) draws, in order:

1. `drawMaze()` — floor + wall outlines + house walls + edge bays
   (`render.js`)
2. `drawGarbleField()` — **only** in `endBug` state (garbled right half over
   the normal maze, `render.js`)
3. `drawPellets(kill)` — regular + power pellets (`render.js`)
4. `drawFruit()` — the fruit entity (`render.js`)
5. `drawFruitBurst()` — render-only pickup particles (`render.js`)
6. `drawFruitScore()` — render-only points popup at the pickup spot
   (`render.js`)
7. `drawTargetDisplay()` — render-only per-ghost simulated corridor-following
   polyline (greedy steering from the live target), under the sprites
   (`render.js`). Coloured paths are solid translucent (50%) with a solid
   circle at the target (grey chase anchors stay dashed); Lumen's line is
   green (display-only, sprite stays cyan); frightened ghosts
   show only a heading segment in the dimmed frightened colour; drawn in
   `start` state as well as `playing`/`paused`
8. `drawPlayer()` — the player wedge (`render.js`)
9. `drawGhosts()` — all four ghosts (`render.js`)
10. `drawGhostEatScore()` — render-only chain-value popup during the
    ghost-eaten pause (`render.js`)
11. `drawDeathAnim()` — render-only wedge-open + poof, drawn over the ghosts
    (`render.js`)
12. `drawLevelClearFlash()` — render-only full-canvas flash
    (`render.js`)
13. `drawReady()` — render-only READY! text at level start / after death
    (`render.js`)
14. `updateHUD()` — DOM map-mode/score/lives/level readouts (`render.js`)

## Maze rendering

- `drawMaze()` (`render.js`): the floor pass (every non-wall tile from
  `floorTiles`) + the wall passes.
- **Wall outlines** (`drawWallOutline`, `render.js`; `insetClosed`,
  `render.js`): polylines tracing the wall edges (from
  `deriveWallOutlines`, `maps.js`), inset by a small margin so the 4 px
  solid wall body fits. Corner rounding uses a per-vertex `cornerRadii`
  array when present (stepped bay/fill outlines), else the single
  `cornerRadius`.
- **Border line** (`drawBorderLine`, `render.js`): only the dark shading
  for the B1/C border runs (from `deriveBorderRuns`, `maps.js`). The
  3px border line itself is drawn by the `borderOutlines` loop
  (`drawMaze`, `render.js`) via `drawWallOutline` with line width
  `CONFIG.WALL_LINE_WIDTH`.
- **House walls** (`drawHouseWalls`, `render.js`): the ghost house
  interior + door (from `deriveGhostHouse`, `maps.js`).
- **Edge bays** (`render.js`): the B2/B3 bay strokes are open paths in
  `borderOutlines`, painted by the `borderOutlines` draw loops (after the bay
  fills, with the spine), via `drawWallOutline` over the derived bay lines
  (`deriveB2BayLines` / `deriveB3BayLines`, `maps.js`).
- **Star field** (`drawStarField`, `render.js`): 300 seeded background
  stars (render-only, behind the maze).

## Pellets

`drawPellets(kill)` (`render.js`): regular pellets from `pelletRender`,
power pellets from `powerPelletRender` (both render-only `Map`s of centers in
parse order, `maps.js`). In `endBug` state `drawPellets` skips pellets
with `c >= floor(C/2)` (right half omitted, left half undimmed);
`drawGarbleField` runs before `drawPellets`, so pellets are not under
the field.

## Character rendering

- **Player** (`drawPlayer`, `render.js`): a Pac-like wedge with an
  animated mouth (`playerMouth` oscillation) and facing direction
  (`playerFacing`). The mouth freezes during eating pauses and death.
  In godMode (`iddqd`) the wedge is replaced by an embedded god face
  (`GOD_FACES`, `god-faces.js`): the frightened face while
  `frightenedTimer > 0`, a directional face while actually moving
  (`player.dir`, `player.pause`, `deathContact`), else the idle face.
  The face's visible height equals the sprite diameter.
- **Ghosts** (`drawGhosts`, `render.js`; `drawGhost`, `render.js`):
  each ghost's body in its identity color (`#ff0000`/`#00ffff`/`#ffb8ff`/
  `#ffb852`), with a face (`drawGhostFace`, `render.js`) that looks in
  the direction of travel. Frightened ghosts use their dimmed frightened
  color with a white blink in the last `flashes × 28` frames
  (`frightenedBlinking`, `ghosts.js`; 5 flashes = 2.33 s, 3 flashes =
  1.4 s; see `game-ghosts.md`).
- **Eyes** (`drawGhostEyes`, `render.js`): an eaten ghost's eyes with a
  26-point fading trail behind it (render-only; see `game-ghosts.md`).
- **Fruit** (`drawFruit`, `render.js`): the level's fruit type
  (jellyfish → crown) with a spawn-pop animation and a pickup burst
  (`drawFruitBurst`, `render.js`).

## Overlays & score popups

- **Ready** (`drawReady`, `render.js`): "READY!" text centered at
  `readyCenter.y * NATIVE_TILE + 4` — the corridor row immediately
  below the house bottom row — for the 2 s `readyTimer` freeze at
  level start / after death.
- **Death anim** (`drawDeathAnim`, `render.js`): the player's wedge
  opens and poofs; plays through the contact freeze, the death pause
  (with a 0.2 s `deathHideGap` where the **ghosts** are hidden, the
  player stays visible frozen at the captured mouth/facing), and — on
  the last life — fully through the poof before `gameOver`.
- **Ghost-eat score** (`drawGhostEatScore`, `render.js`): the chain-value
  popup (200/400/800/1600) at the eat spot during the 1 s `ghostEatPause`.
- **Fruit score** (`drawFruitScore`, `render.js`): the points popup at
  the pickup spot for 1 s (`FRUIT_SCORE_TIME`, `config.js`; no
  simulation pause).
- **Level-clear flash** (`drawLevelClearFlash`, `render.js`): a
  full-canvas flash stamped at level clear, except on the level-256
  end-bug transition, where no flash is stamped (`checkLevelClear`,
  `rules.js`).
- **Garble field** (`drawGarbleField`, `render.js`): the deterministic
  garbled glyph field over the right half of the maze in `endBug` state
  (see `game-rules.md`).
- **DOM overlays**: `start-overlay`, `gameover-overlay`, `win-overlay`
  (the end-bug overlay) are shown/hidden by the state transitions
  (see `game-rules.md`).

## Layout & HUD

Single column: header row (square controls button left, HUD mode/Score/Lives/Level,
square info button right, width matched to the canvas by `fitCanvas()`), then
the canvas.
`updateHUD()` (`render.js`): updates the DOM map-mode/score/lives/level
readouts (`modeEl`/`scoreEl`/`livesEl`/`levelEl`, `state.js`) only when their values
change (cached to avoid redundant DOM writes). The mode readout is always
visible and shows the current `game.mapMode` via `MAP_MODE_LABELS`
(`maps.js`), matching the map-mode dropdown labels.
The start overlay carries the enlarged title and subtitle; the page has no
separate title element. The browser tab icon (`favicon.svg`, with PNG fallbacks and an
apple-touch-icon) is a version of Lumen's info-panel depiction.

## Input & UI controls

- **Keyboard** (`input-ui.js`):
  - **Direction keys** (`KEY_DIRS`, `input-ui.js`): arrow keys + WASD
    (upper and lower case). Any direction key starts the game from the
    `start` state (`input-ui.js`).
  - **Space** (`input-ui.js`): closes an open overlay panel first, then
    start from `start`, pause/resume during `playing`/`paused`, and
    "play again" from `gameOver`/`endBug` (same as the Start Over button).
    Auto-repeat ignored.
  - **M / ?** (`input-ui.js`): toggles the controls / info menu
    respectively (opening one closes the other).
  - **`iddqd`** (`input-ui.js`): secret toggle for god mode — only while
    `playing`/`paused` with no info or controls panel open. The player
    renders as a god face (`drawPlayer`, `render.js`) as the sole indicator.
  - **Held keys + 1-step buffer** (`input-ui.js`): see `game-movement.md`.
  - **Floating joystick** (`input-ui.js`): GHOSTLINE addition — canvas-only
    pointer input, `playing` only. Touchdown sets a temporary anchor;
    dragging past the 24 px deadzone registers each axis independently
    (axis active at 12 px displacement, `JOYSTICK_AXIS_PX`), so a
    diagonal drag holds both axes; inside the deadzone the previous
    axes are kept. Intent is re-evaluated per frame from the held
    axes (`joystickCandidates`, `player.js`), not buffered. Single
    active pointer; a second finger is ignored. `desiredDir()` returns
    the joystick's dominant axis (larger displacement) while active
    and registered, else the held-key fallback.
    A DOM indicator (translucent neutral base plate + lever stick +
    translucent red ball knob, `index.html`/`style.css`) shows the
    anchor and displacement clamped to 48 px, only while a touch
    is active; the ball is grey when dim (both axes inactive);
    `touch-action: none` on `#game`/`#game-area`.
- **UI controls** (`input-ui.js`):
  - **Map mode dropdown** (`onMapModeChange`, `input-ui.js`): loads
    the selected mode's pool and starts a fresh game at level 1 (score 0,
    the mode's starting lives).
  - **Gamespeed slider** (`input-ui.js`): 0–300 range (`gamespeed`) below
    the level selector, live % label (`gamespeed-pct`); input sets
    `gameSpeedScale` (`pct / 100`), used by `scaledSpeed()` instead of
    `MAP_MODE_FACTOR[game.mapMode]`. First choice of a mapmode sets it to
    that mode's factor × 100 (80s/medium 100, easy 85, hard 110); later
    mapmode changes preserve a user-adjusted value.
  - **Level dropdown** (`onLevelChange`, `input-ui.js`): starts a
    fresh game at the chosen level (score 0, the mode's starting lives).
    Max level is 256 for all modes (pool size; kill-screen level for `80s`).
  - **Level/URL sync** (`syncLevelControls`, `input-ui.js`;
    `updateQueryString`, `input-ui.js`): the level dropdown and the
    `?mode=&level=` querystring are kept in sync with the current level
    (`history.replaceState`, no history spam).
  - **Volume rows** (`input-ui.js`, `audio.js`): Music and SFX rows, each
    a 0–100 slider (`music-volume` / `sfx-volume`), live % indicator
    (`music-volume-pct` / `sfx-volume-pct`), and a mute button
    (`music-toggle` / `sfx-toggle`, `.volume-btn`). Persisted defaults
    20% / 100%, both unmuted; see `game-sound.md`.
- **Overlay panels** (`input-ui.js`): two overlays inside the canvas
  wrapper, mutually exclusive. The **info panel** is collapsed at the info
  button's top-right corner; the **controls panel** (map-mode, level, and
  volume controls) is collapsed at the controls button's top-left corner.
  Each grows to the centered position (`min(92vw, 560px)` wide,
  `height: auto`, `max-height: 100%` — hugs content, capped at
  canvas-wrapper height). The header and bottom Close footer are fixed flex rows; only the
  body scrolls, so the Close button stays visible without covering text.
  Their buttons toggle them and their close buttons (`panel-close`,
  `controls-close`, plus bottom-right `panel-close-bottom` /
  `controls-close-bottom`) close them. A click outside the open panel
  (canvas, page background, or other UI) also closes it; clicks inside
  the panel do not, and a click on either opener button toggles once. Opening either while `playing`
  pauses via `pauseGame()`; closing leaves the game paused — resume
  only via Space or the pause button. Headers note the key
  (`(Press M)` / `(Press ?)`). Starting the game auto-collapses both.
- **Pause/resume**: `pauseGame()` / `resumeGame()` (`main.js`) —
  Space during play.

## Known divergences from the original

- **Canvas rendering with a scaled native-pixel view** (vs. the original's
  tile-grid rendering). See `pacbible.md`.
- **Star field background** (300 seeded stars) is GHOSTLINE's own. See
  `pacbible.md`.
- **Fruit rendering** (marine-themed types, spawn-pop, pickup burst) is
  GHOSTLINE's own. See `pacbible.md`.
- **End-bug garble field**: the garbled **right half** is a nod to the
  original's kill screen (`pacbible.md`); the deterministic seed, the
  terminal win-state framing, and the frozen simulation are GHOSTLINE's own
  ending. See `game-rules.md`.
- **UI controls** (map mode + level dropdowns, volume rows, target-display
  info switches: All + per-ghost, default off) are GHOSTLINE's own.
  Settings rows are inline: label beside each dropdown/switches. A
  "Display Red/Pink Zones" switch tints red-zone tiles (non-frightened
  only) and tunnel pink-zone tiles (always), render-only, default off.
  The target-display and zone switches **persist in localStorage** and
  restore on refresh, so the checkboxes and the render flags agree.
  See `pacbible.md`.
