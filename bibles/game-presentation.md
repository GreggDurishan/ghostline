# Presentation — canvas, render draw order, characters, overlays, HUD, input

## Canvas setup

- `applyMapData` (`maps.js`) sets the map's backing dims
  (`(cols−2) × TILE_SIZE` × `(rows−2) × TILE_SIZE`) and records `mapAspect`.
- `fitCanvas()` (`render.js`) auto-fits the backing store to the visible
  viewport (largest size fitting the viewport minus the header row and
  page padding, preserving `mapAspect`; DPR capped at 2), via
  `setCanvasSize(w, h)`, which also rebuilds the render caches. Height
  is `window.visualViewport.height` when available, else
  `documentElement.clientHeight` / `window.innerHeight`; width stays
  `documentElement.clientWidth` / `window.innerWidth`. Two passes: the
  header row and title heights are measured at a preliminary `--fit-w`,
  the fit is computed, then both are re-measured at that width and the
  fit is recomputed (heights depend on `--fit-w`); in side mode the
  header and title widths are measured the same way and subtracted from
  `availW`, and after the passes a final measurement at the final
  `--fit-w` recomputes the fit, repeating until the fit is stable.
  `--fit-w` / `--panel-offset` (padding + title + header + gap in top
  mode; padding plus the canvas vertical-centering offset
  `(availHFree - fitH) / 2` when `fitH` is below the vertical budget
  in side mode) are published on `<html>`. Runs at load, on every map
  load, and immediately on window resize, orientationchange, and
  `visualViewport` resize (URL-bar show/hide). An active joystick drag
  is dropped first (`endJoystick`). The page is 1px taller than
  the visible viewport (`body` is `height: calc(100dvh + 1px)`,
  no `overflow` clipping, `overscroll-behavior: none`), so the
  document can scroll 1px and a natural swipe on the
  header/title/padding (`touch-action: pan-y` on `html`/`body`)
  hides the mobile address bar; a 1px scroll trigger
  (`nudgeAddressBarHide` in `render.js`, on load, on
  `pointerdown`, on game start / unpause, and on
  `orientationchange` / window / `visualViewport` resize,
  scrolling to 1px when `scrollY` is 0 — a tilt can reset
  `scrollY` to 0, so the resize nudge immediately re-hides
  and re-locks; already at 1 it no-ops) is a bonus. While `scrollY > 0` (bar
  hidden), `syncBarHiddenLock` (`render.js`, on every `scroll`
  and after every nudge) adds `.bar-hidden` to `<html>`,
  switching `html`/`body` to `touch-action: none` so a touch
  swipe cannot scroll back up and reshow the bar; at
  `scrollY` 0 the class is removed, restoring `pan-y`.
  `history.scrollRestoration` is set to `manual` (guarded).
  The collapse refits via `visualViewport` resize. Header + canvas still fit the
  visible viewport, the extra pixel being a bare bottom spacer; panel
  `max-height` stays
  `calc(100dvh - var(--panel-offset))`. No manual canvas-size control.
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
  (all **ghosts** hidden during the death pause, the 0.2 s
  `deathHideGap` included — the player stays visible frozen at the
  captured mouth/facing), and — on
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
- **Boot failure** (`showBootError`, `main.js`): if `init()` fails
  (e.g. the map fetch fails), the start overlay shows "Failed to load"
  with a Retry button that reloads the page, instead of failing
  silently.

## Layout & HUD

Title first, then the header, then the canvas. Top mode (width-limited
viewports): `GHOSTLINE` as a horizontal `<h1 class="game-title">` above the
header row, font size proportional to `--fit-w` (clamped 16px–28px) and
letter-spacing proportional to `--fit-w` (uncapped, accent colour with glow), width set to the canvas width by
`fitCanvas()`; header row (square controls button left, HUD
mode/Score/Lives/Level, square info button right, width matched to the
canvas by `fitCanvas()`), then the canvas. Side mode (height-limited
viewports): `.game-shell.header-side` is a flex row — the title (upright
letters stacked one per line, sized to match the header stack height
(font-size = header natural height / 9, stacked height = header
natural height, natural single-letter width at that font-size,
top-aligned with the header stack), then the header stack
(controls button top, the four stats stacked, info button below them,
natural height top-aligned with no stretch, natural width, buttons
centered against the stats, 2% top margin), then the canvas; in side
mode the canvas is vertically centered when surplus vertical room exists
(width-limited fit, `fitH` below the full vertical budget), and
horizontally centered in the window when the left leftover can hold
the title/header stack (`(availW - fitW) / 2` at least the stack
width) — the stack then sits immediately left of the centered
canvas, with the leftover before the title; otherwise the
title/header/canvas block is centered as one.
The title/header stack stays top-aligned. The mode
decision uses the full vertical budget against `availW` with a ±4%
hysteresis band; `fitCanvas()` subtracts title and header heights from
the height budget in two passes in top mode, and title and header
widths (plus the two 2% shell gaps) from `availW` in two passes in side
mode, setting the natural title/header inline width and height in side
mode only after a final re-measurement at the final `--fit-w` that
recomputes the fit until it is stable. Header
sizing is proportional to `--fit-w`: buttons are
44 px touch targets with the SVG at 60%, HUD values/labels and stat
padding clamp around `--fit-w` fractions, each HUD stat stacks its label
above its value, and the row stays exactly the canvas width in top mode.
Body padding is only the safe-area insets (0 on non-notch phones), so the title/header sit at the top edge — offset by `safe-area-inset-top` on notch phones — the canvas can span the full viewport width, and when height-limited it reaches the bottom edge; there is no gap between the header row and the canvas in top mode (side mode uses a 2% of `--fit-w` shell gap).
The viewport locks zoom (`maximum-scale=1, user-scalable=no,
viewport-fit=cover`); `touch-action: pan-y` on `html`/`body`
(so header/title/padding swipes scroll the page), becoming
`none` on `html`/`body` while `.bar-hidden` is set (`scrollY >
0`); `touch-action: none` on `#game-area` / `#game` (so
joystick drags do not scroll the page), and `pan-y` inside
overlay panel bodies (panels scroll their own content, not
the page). Open overlay panels are
`min(calc(100vw - env(safe-area-inset-left) - env(safe-area-inset-right)), 560px)`
wide (viewport minus the left and right safe-area insets, capped at 560px). Under `prefers-reduced-motion`,
panel transitions and overlay-button hover scale are disabled.
`updateHUD()` (`render.js`): updates the DOM map-mode/score/lives/level
readouts (`modeEl`/`scoreEl`/`livesEl`/`levelEl`, `state.js`) only when their values
change (cached to avoid redundant DOM writes). The mode readout is always
visible and shows the current `game.mapMode` via `MAP_MODE_LABELS`
(`maps.js`), matching the map-mode dropdown labels.
The start overlay carries the enlarged title and subtitle; the page title
is the `GHOSTLINE` `<h1 class="game-title">` above the header (no
separate subtitle element). DOM overlays (`.overlay`) sit over `#game-area`
only, and their title, subtitle, hint/final text, button, and button hint
scale purely with `--fit-w` (ratios of desktop px / 672, no floors), so
they shrink proportionally on small canvases. The browser tab icon
(`favicon.svg`, with PNG fallbacks and an apple-touch-icon) is a version
of Lumen's info-panel depiction. A PWA manifest (`manifest.json`, theme
`#0a0a12`) lists 192/512 px PNG icons generated from `favicon.svg`; no
service worker.

## Input & UI controls

- **Keyboard** (`input-ui.js`):
  - **Direction keys** (`KEY_DIRS`, `input-ui.js`): arrow keys + WASD
    (upper and lower case). Any direction key starts the game from the
    `start` state (`input-ui.js`).
  - **Space** (`input-ui.js`): closes an open overlay panel first, then
    start from `start`, pause/resume during `playing`/`paused`, and
    "play again" from `gameOver`/`endBug` (same as the Start Over button).
    Auto-repeat ignored. A focused button is blurred on Space (and Space
    keyup is `preventDefault`ed) so keyup does not re-activate it.
  - **Esc / ?** (`input-ui.js`): toggles the controls / info menu
    respectively (opening one closes the other).
  - **`iddqd`** (`input-ui.js`): secret toggle for god mode — only while
    `playing`/`paused` with no info or controls panel open. The player
    renders as a god face (`drawPlayer`, `render.js`) as the sole indicator.
    A tap-rhythm also toggles it: 7 taps in the beat's durations —
    quarter, two eighths, quarter, quarter, 2-beat rest, quarter,
    quarter ("hair" and "cut" are separate notes) — with gaps
    measured from the previous tap's pointerup. The first gap
    sets the tempo (quarter beat, 80–1200 ms); the remaining
    gaps must match within 0.6x–1.45x the expected ratios of
    it: eighth, eighth, quarter, 3 quarters, quarter. A gap
    outside tolerance resets with the latest tap restarting as
    tap 1. Tap-only (≤ 12 px displacement, ≤ 350 ms; any drag
    cancels), anywhere in `.game-shell` (pause-overlay taps
    outside the pause button count, buttons and open panels
    excluded), any pointer type, with the same gating and
    persistence (`saveGodMode`).
  - **Held keys + 1-step buffer** (`input-ui.js`): see `game-movement.md`.
  - **Floating joystick** (`input-ui.js`): GHOSTLINE addition — pointer
    input anywhere in `.game-shell`, `playing` only. Touchdown sets a
    temporary anchor, on- or off-canvas; each axis registers
    independently past the axis threshold when displacement reaches
    the deadzone (inside the deadzone the previous axis state is
    kept; magnitudes always track displacement), and intent is
    live only — re-evaluated per frame from the held axes, never
    buffered during the touch. On pointerup the last selected
    direction buffers for 5 tile centers (then expires; consumed
    when used), and the live intent is discarded. Moving: reversal
    first, then the
    perpendicular axis when its displacement reaches 60% of the
    parallel axis, then the parallel axis; stopped: larger-magnitude
    axis first, then the other. Down on a
    button or inside an open panel is excluded. Single active pointer;
    a second finger is ignored. `desiredDir()` returns the joystick
    dominant axis while active, else the held-key direction.
    Thresholds scale with the canvas CSS width (`joystickScale`):
    deadzone 0.035×, axis 0.018×, travel 0.072× (24/12/48 px at
    672 px). A DOM indicator (translucent neutral base plate + lever
    stick + translucent red ball knob, `index.html`/`style.css`)
    has its base centered on the ghost-house pen (fixed anchor:
    the center of the house-set walls),
    and its knob shows the selected cardinal direction (the
    first `joystickCandidates` entry), eased per frame toward
    that direction's travel offset, only while a touch is active;
    the ball is grey when dim (no direction selected). Touch
    displacement still drives axis registration. `touch-action: none`
    on `#game`/`#game-area`, and `contextmenu` is suppressed on the
    canvas area only.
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
  wrapper, mutually exclusive. The **info panel** is collapsed at the
  wrapper's top-right corner; the **controls panel** (map-mode, level,
  and volume controls) is collapsed at the wrapper's top-left corner.
  Each grows to the centered position (`min(calc(100vw -
  env(safe-area-inset-left) - env(safe-area-inset-right)), 560px)`
  wide — viewport minus the left and right safe-area insets, capped
  at 560px — `height: auto`,
  `max-height: calc(100dvh - var(--panel-offset))` — hugs content,
  capped at the viewport below #game-area's top). The header
  and bottom Close footer are fixed flex rows; only the body scrolls, so
  the Close button stays visible without covering text.
  Their buttons toggle them and their close buttons (`panel-close`,
  `controls-close`, plus bottom-right `panel-close-bottom` /
  `controls-close-bottom`) close them. A click outside the open panel
  (canvas, page background, or other UI) also closes it; clicks inside
  the panel do not, and a click on either opener button toggles once. Opening either while `playing`
  pauses via `pauseGame()`; closing leaves the game paused — resume
  only via Space or the pause button. Headers note the key
  (`(Press Esc)` / `(Press ?)`), hidden under `pointer: coarse`. Opening focuses the scrollable body
  (deferred 300 ms for the visibility transition) so PageUp/PageDown and
  arrow keys scroll it; scroll keys pass through while a panel is open.
  Closing returns focus to the game canvas. Starting the game
  auto-collapses both. Key toggles: Esc / `?` toggle the panels, M / N
  mute music / SFX, Y toggles the red/pink zone display, T toggles
  target-display-all (all on unless every ghost is already on).
- **Pause/resume**: `pauseGame()` / `resumeGame()` (`main.js`) —
  Space during play. A hidden tab (`visibilitychange`) or window blur
  also pauses a playing game (`pauseGame()`); resume only via Space or
  the pause button.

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
