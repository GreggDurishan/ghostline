# Ghosts — identities, AI, speed, frightened, eyes, house, mode cycle

## Identities

Four ghost entities, ids `"1"`–`"4"`, all stored in `game.entities`
(`state.js`, `ghosts.js`).

| id | Name | Color | Original analogue | Role |
|----|------|-------|-------------------|------|
| 1 | Angler | `#ff0000` | Blinky | The chaser ("Elroy") |
| 2 | Lumen | `#00ffff` | Inky | 2-tile-flank lead |
| 3 | Coral | `#ffb8ff` | Pinky | 4-tiles-ahead lead |
| 4 | Clove | `#ffb852` | Clyde | Approach/flee toggle |

The name/color/identity table is GHOSTLINE's own; the column in the middle
documents the original analogue each one models. See `pacbible.md` for the
original's ghosts.

## Speed precedence

`getGhostSpeed(g)` (`ghosts.js`) resolves, first match wins:

1. **Eyes** (`g.state === "eyes"`): `eyes` — constant 15 tiles/s, all bands
2. **Sliding** (tunnel wrap landing on a wall): `ghostNormal`
3. **In a tunnel pink zone** (`isInTunnelZone`): `ghostTunnel`
4. **Frightened**: `ghostFrightened`
5. **Chaser speed-up** (Angler only): `SU1` (player speed) or `SU2` per level
6. Default: `ghostNormal`

All scaled via `scaledSpeed()` (`MAP_MODE_FACTOR`, or the gamespeed
slider override `gameSpeedScale` when set). Base values
(`config.js`), tiles/s, bands L1 / L2–4 / L5–20 / L21+:

- `ghostNormal`: 7.03125 / 7.96875 / 8.90625 / 8.90625
- `ghostFrightened`: 4.6875 / 5.15625 / 5.625 / 5.625
- `ghostTunnel`: 3.75 / 4.21875 / 4.6875 / 4.6875
- chaser `SU1`: player speed (7.5 / 8.4375 / 9.375 / 8.4375)
- chaser `SU2`: 7.96875 / 8.8125 / 9.84375 / 9.84375
- `eyes`: 15 / 15 / 15 / 15 (constant, scaled via `scaledSpeed`)

## Targeting (greedy, no pathfinding)

`ghostTargetTile(g)` (`ghosts.js`) picks a target tile, then
`decideGhostDirAhead(g)` (`ghosts.js`) steps toward it greedily (see
Steering). The target-display
info (`drawTargetDisplay`, `render.js`) reuses `ghostTargetTile` for
render-only lines, free ghosts (per-ghost toggles, default off). The coloured
path scores the adjacent tile (`row + dr`) from the live target, including the
red-zone UP ban, stopping at the target or the first repeated state (loop
ring); frightened ghosts show only a
heading-only segment in the dimmed frightened colour:

- **Scatter mode**: target = the ghost's `scatterCorner` (dead-space tile
  one step outside each corner, 4 tiles toward the centre along the
  edge — top-right / bottom-right / top-left / bottom-left for ids 1–4,
  unreachable, `deriveScatterCorners`, `maps.js`).
  **Exception:** if Angler's chaser
  speed-up is active, Angler targets the **player** even in scatter.
- **Chase mode**:
  - id 1 (Angler): the player's **exact** tile.
  - id 2 (Lumen): the tile **2 past the player, reflected through the Angler
    tile** (`2×p2 − anglerTile`); up-facing bug: `p2` is 2 up **and** 2 left.
    If Angler is in the house or absent, the target is the player's exact tile.
  - id 3 (Coral): **4 tiles ahead** of the player in the player's facing
    direction. Bug preserved faithfully: when the player faces **up**, the lead
    tile is 4 up **and** 4 left.
  - Ahead offsets for Lumen and Coral use `playerFacingDir()` (`player.js`) —
    the persisted facing (`playerFacing`) when the player is stopped against a
    wall, not the zeroed movement `dir`.
  - id 4 (Clove): if the straight-line (Euclidean) distance to the player is
    **≥ 8 tiles** (raw `tileOfY`/`tileOfX` of the ghost vs `playerCenterTile()`),
    chase the player; otherwise **flee** to its scatter corner.
- **Steering** (`decideGhostDirAhead` / `pickGhostDirAtTile`): on **entering**
  a tile, the ghost decides for the **next tile** along its current direction:
  it examines that next tile's exits, discarding wall-blocked exits and the
  180° reverse (always excluded), and scores the test tile **one tile beyond
  the next tile** in each exit direction. The decision is stored as
  `pendingDir` and applied when the ghost arrives at the next tile; the
  target and frightened state are sampled at decision time. Normal ghosts
  take the **greedy Euclidean minimum** over the test tiles; ties break up >
  left > down > right. Frightened ghosts try a **deterministic PRNG** pick
  (re-seeded at level start / death, `seedFrightenedPrng`, `ghosts.js`), then
  the remaining directions in the fixed order UP > LEFT > DOWN > RIGHT.
  Ghosts turn **only at tile centers** (no input buffer, no pixel-level
  cornering — see `game-movement.md`).

## "Elroy" — Angler chaser speed-up

Faithful reproduction of the original's chaser speed-up ("Cruise Elroy"):
Angler (id 1) speeds up as dots dwindle, with the original's thresholds and
the post-death suspension rule (see `pac-ghosts.md`).
(`updateChaserSpeedUp`, `rules.js`). Thresholds by level
(`CONFIG.CHASER_ELROY`, `config.js`):

| Level | Dots left → SU1 (player speed) | Dots left → SU2 |
|-------|--------------------------------|-----------------|
| 1 | 20 | 10 |
| 2 | 30 | 15 |
| 3–5 | 40 | 20 |
| 6–8 | 50 | 25 |
| 9–11 | 60 | 30 |
| 12–14 | 80 | 40 |
| 15–18 | 100 | 50 |
| 19+ | 120 | 60 |

Thresholds count regular dots only (`pellets.size`; power pellets excluded),
and `updateChaserSpeedUp` is invoked only on a regular pellet eat and on
Clove clearing the house. Speed-up is **suspended after any player death**
until Clove (id 4) leaves the house (the house-release flag clears it).
See `game-rules.md` / house section.

## Frightened state

- **Activation**: the player eats a power pellet → `activateFrightened()`
  (`ghosts.js`) sets the frightened state on **all** non-eyes ghosts,
  including in-house ghosts. Duration from `frightenedDuration()`
  (`ghosts.js`) = `CONFIG.FRIGHTENED_DURATIONS` by level (`config.js`):
  **L1 6, L2 5, L3 4, L4 3, L5 2, L6 5, L7 2, L8 2, L9 1, L10 5, L11 2,
  L12 1, L13 1, L14 3, L15 1, L16 1, L17 0, L18 1, L19+ 0** (0 = no frightened
  state). Every energizer sets a staggered `pendingReverse` on each
  non-in-house, non-eyes ghost — including a duration-0 energizer, which
  reverses with no frightened state — obeyed on next tile entry (including a
  second energizer while already frightened); the timer refreshes to the full
  duration and the eating chain resets.
- **Timer** runs down in `updateFrightened()` (`rules.js`); the **scatter/chase
  mode timer is frozen** while `frightenedTimer > 0` (`main.js`).
- **Colors**: each ghost's dimmed frightened color with a **white blink**
  in the last **flashes × 28 frames** (`FRIGHTENED_FLASH_HALF_FRAMES` = 14,
  `config.js`; `frightenedBlinking`, `ghosts.js`), toggling every **14 frames**.
  Flash counts per level (`FRIGHTENED_FLASHES`, `config.js`):
  5,5,5,5,5,5,5,5,3,5,5,3,3,5,3,3,0,3,0.
- **Eating a frightened ghost** (`checkCollisions`, `rules.js`): the player
  gains a **chain score** (`CONFIG.SCORE_GHOST_CHAIN` = 200 / 400 / 800 / 1600,
  `config.js`, doubling per ghost in the same frightened round, capped);
  the single global `frightenedTimer` is not reset. `ghostEatPause =
  CONFIG.GHOST_EATEN_PAUSE` = 1 s (`config.js`) freezes the whole
  simulation for the death animation.
- Frightened ghost movement: normal greedy steering replaced by the
  deterministic-PRNG step; speed = `ghostFrightened`.

## Eyes (eaten-ghost return trip)

`updateEyes(g)` (`ghosts.js`):

- An eaten ghost becomes eyes, walking the **full path back to its spawn
  point** at constant 15 tiles/s, scaled via `scaledSpeed` (no screen wrap;
  BFS first step via `pickEyesDir`).
- The final step moves the remaining axis-aligned distance to the exact
  spawn point (4 px left of the tile center or tile-centered, per
  `deriveGhostHouse`); a **26-point fading trail** is drawn behind it
  (render-only).
- **Angler's eyes** (id 1) arrive at **Coral's (id 3) slot** — Angler is
  re-spawned from that slot, not its own.
- `ghostEyesArrived(g)` (`ghosts.js`): state → normal, `inHouse = true`,
  and every id exits at once (`awaitingRelease = false`, `exitTimer = 0`) —
  none re-queue for the dot counter / no-dot timer, which apply only at
  level start and after a death.

## Ghost house & release

- **Spawn** (`spawnGhosts`, `ghosts.js`): all four ghosts spawn facing
  **left**. Angler (id 1) starts **outside** the house, above the door,
  `inHouse = false` — free immediately; Lumen, Coral, Clove (ids 2–4)
  start **inside** the house with `awaitingRelease = true`.
- **House geometry** is derived from the map at load
  (`deriveGhostHouse`, `maps.js`): the `H` tiles form the house, the
  `D` pair is the door (`colCenter` = border between the two `D` tiles).
  Each ghost gets a slot (also its eyes-return point), positioned
  fractionally, not on a tile: id 1 at `(colCenter, setTop)`, ids 2–4 at row `setTop + 3`
  (offset +4 px) — id 2 at the midpoint of the left wall's outer edge
  and `colCenter`, id 3 at `colCenter`, id 4 at the midpoint of
  `colCenter` and the right wall's outer edge.
- **Release** happens in `updateHouseRelease()` (`ghosts.js`), every step:
  1. **Personal dot limit** (`CONFIG.HOUSE_DOT_LIMITS`, `config.js`):
     preference id 3 (Coral) > id 2 (Lumen) > id 4 (Clove). The band
     values are keyed by id as coral / lumen / clove, so id 3 uses the
     coral-band value, id 2 the lumen-band value, id 4 the clove-band
     value: L1: id 3 0 / id 2 30 / id 4 60; L2: id 3 0 / id 2 0 /
     id 4 50; L3+: all 0.
  2. **Global dot limit** (`CONFIG.HOUSE_GLOBAL_DOT_LIMITS`, `config.js`),
     same id keying: id 3 7 / id 2 17 / id 4 32 — post-death only
     (`resetHouseRelease("global")` after a death). The counter is
     cumulative/sequential: Coral releases at 7, then Lumen at 17, then
     Clove at 32, with no reset on Coral or Lumen release; the mode
     returns to personal only when Clove releases **via the dot counter at
     32** — a no-dot Clove release leaves global mode in effect.
  3. **No-dot safety timer**: if the player eats no dots for
     `CONFIG.HOUSE_NODOT_TIME` (4 s L1–4 / 3 s L5+, `config.js`), the
     single most-preferred awaiting ghost is released and the timer resets.
     Regular pellets reset `noDotTimer` in `checkPellets`; power pellets do not.
     In personal mode a no-dot release also resets `houseDotCounter` to 0
     (next ghost counts from 0); global mode keeps counting.
- On release: the ghost exits through the door, then plays normally.
  It sets direction left only if the left neighbour is `isGhostFloor`,
  else falls back to `pickGhostDir` (divergence: the original moves right
  if a mode change occurred while the ghost was inside).

## Scatter/chase mode cycle

Owned by `main.js` (`cycleForLevel`, `main.js`;
`startModeCycle`, `main.js`; `updateModeTimer`, `main.js`):

- The cycle **resets at every level start and after each death**
  (`startModeCycle`) and is **frozen while `frightenedTimer > 0`**.
- By level:
  - L1: scatter 7 s, chase 20 s, scatter 7 s, chase 20 s, scatter 5 s,
    chase 20 s, scatter 1/60 s, chase forever.
  - L2–4: scatter 7 s, chase 20 s, scatter 7 s, chase 20 s, scatter 5 s,
    chase 1033 s, scatter 1/60 s, chase forever.
  - L5+: scatter 5 s, chase 20 s, scatter 5 s, chase 20 s, scatter 5 s,
    chase 1037 s, scatter 1/60 s, chase forever.
- The `1/60 s` scatter phase and the "chase forever" tail make later levels
  effectively permanent chase mode. Expiry of the final `1/60 s` scatter sets
  `game.mode` to `chase` and issues the reversal below; the timer then stays
  at 0 and no further transitions fire.
- `cycleForLevel` takes only the level; all map modes use the
  durations above.
- Mode switching flips `game.mode` (`scatter` / `chase`); each ghost's target
  and steering respond per the targeting rules above. **Reversal**: on any
  mode change — including the terminal scatter→chase transition —
  `pendingReverse` is set on free (non-house, non-eyes) ghosts that are
  moving; it is consumed at the next tile arrival in `updateGhost`
  (`main.js`, `ghosts.js`).

## Known divergences from the original

- **Ghost names** (Angler/Lumen/Coral/Clove) are GHOSTLINE's own. The
  **colors** are the same four hues as the original (red/cyan/pink/orange).
  See `pacbible.md` for the original identities.
- **Angler's eyes**: the original's red ghost also starts outside, and his
  eyes return to the door so he exits at once; here Angler's eyes respawn at
  **Coral's** house slot (and exit at once, like the original).
- **Frightened colors** are per-ghost dimmed variants with a white blink
  (flashes × 28 frames; original: blue/white blink).
- **Red zones**: in the ghost-house slice (columns from the house wall
  outer edges), horizontal runs with an upward branch inside the slice
  forbid turning **up** (down/left/right allowed) for non-frightened
  ghosts (`pickGhostDirAtTile` checks `!frightened` and `isInRedZone` at
  the examined tile, no mode check). The first horizontal, lowest floor, and first downward-path
  crossing rows are excluded; a row is disqualified when a qualifying run
  (length ≥ 2, upward branch) contains a trap tile. Derivation:
  `deriveRedZones` / `isInRedZone` (`maps.js`).
- **Eyes return**: eyes path to each ghost's house slot (Angler
  to Coral's), not to a fixed tile above the door.
