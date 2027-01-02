# Maps — modes, format, parsing, derived sets, level progression

> **Map pool status:** `easy`, `medium`, and `hard` each ship **256 generated
> maps** (`mapgen/mapgen.js`), verified
> against `mapgen/rules-check.js` with no violations under the active gates.
> The **`80s`** mode is the faithful one — its single map is the canonical
> GHOSTLINE maze. See `pacbible.md` for the original's maze.

## Map modes

- `MAP_MODES` (`maps.js`) maps each mode to its JSON pool file:
  `easy → maps/easy.json`, `medium → maps/medium.json`, `hard → maps/hard.json`,
  `80s → maps/80s.json`.
- `DEFAULT_MAP_MODE = "80s"` (`maps.js`).
- `MAP_MODE_FACTOR` (`maps.js`): `easy 0.85, medium 1.0, hard 1.10, 80s 1.0` —
  applied at speed lookup (`scaledSpeed`, `player.js`), unless the
  `gameSpeedScale` override is set (see `game-config.md`).
- `livesForMapMode(diff)` (`maps.js`) → `CONFIG.LIVES[diff]`:
  `80s 3, easy 10, medium 5, hard 3` (`config.js`), falling back to
  `CONFIG.LIVES.medium` for an unknown mode.

## Generated pools (`mapgen/`)

- `mapgen.js` (`generateMap`) builds each map on the left half; mirroring
  is `setTile` in `getTiles` only (writes both halves). Later `out`-grid
  passes (dead-end/pillar repair, R10 enforcement, house-ring erase,
  pillar revert) write the full grid.
  `gen-batch.js` drives generation in batches (the shipped pools hold 256
  maps per tier), validating rows/cols/count (integer, cols even, minima)
  before generating and logging the final grid dims; each map has
  `notes: { fruit_spawns: [] }`.
- Ghost house: the verbatim 10 × 7 fragment (10 wide, `###DD###` door row)
  embedded exactly once, not on edge tiles (`houseXOf` / `houseYOf`).
  Player start: the `PP` pair at row `subrows - 8`, columns
  `houseXOf() + 4` / `+ 5` (the door centerline).
- `generateMap` retries (up to 2000 attempts) until the largest interior
  wallgroup is ≤ **32** (`WALLGROUP_BUDGET`), zero internal dead-end / 2×2
  defects, and `gatePass` accepts the grid: full end checks **R1–R6,
  R8–R12** on the output grid (house verbatim once, full connectivity from
  the `PP` pair and house interior from `DD`, turnless-run cap
  `ceil(min(grid rows, grid cols) / 3)`). Suspended R7/R13/R14 stay
  stats-only. R5 is vacuous in `gatePass`: the gate takes only the grid,
  with no `fruit_spawns` data.
- House clearing: the anchor write (`setTile(i, y, ' ')`) is unconditional
  before the walk; the walk itself erases `.` only (never `o`) outward
  from the house's top, bottom, and sides along columns/rows until the
  first non-`.` tile, plus a post-repair 1-tile ring erase around the
  house bounding box (`.` → `' '` only, interior excluded).
- Checker (`rules-check.js`): active gates **R1–R6, R8–R12** (rectangular
  dims — an empty `maps` array or a short/malformed grid fails R1 rather
  than passing or throwing; corner walls, 2×2 wall groups, house verbatim
  once, fruit-spawn centerline, no diagonal wall touches, no dead-end
  pockets, connectivity — exactly two `P` tiles forming the `PP` pair,
  border ring, turnless-run cap, 1-wide paths). **R7** (tunnel
  pairing/cap/flank) and **R13** (degree shares) are suspended — reported
  as stats only; **R14** (bar-length budgets) is stats only. Wallgroup ≤ 32
  is reported, not a checker gate; `generateMap` enforces it and the same
  R1–R6, R8–R12 checks via `gatePass` (including house R4, exactly two
  `P` tiles, and full connectivity), so the gate and checker agree on
  the active rules except R5, which is vacuous in `gatePass`.

## Grid sizes & tile sizes

Per-mode grid dimensions (rows × cols) and render tile sizes
(`CONFIG.TILE_SIZES`, `config.js`):

| Mode | Grid (rows × cols) | Tile size (canvas px) | Regular dots (`.`) per map |
|------|--------------------|-----------------------|---------------------------|
| `80s` | 31 × 28 | 24 | 240 |
| `easy` | 31 × 28 | 44 | 194–264 |
| `medium` | 43 × 40 | 32 | 512–602 |
| `hard` | 58 × 52 | 32 | 972–1116 |

Generated pools: `subrowsOf` = `rows * 3 + 4`, `fullcolsOf` = `cols * 3 - 2`
(`mapgen.js`) — `easy` (9, 10), `medium` (13, 14), `hard` (18, 18).
Shipped pools all have **4 `o` power pellets** (a top and a bottom
energizer, each mirrored) — the generator's energizer placement can return a
null range, so 4 is shipped-verified, not generator-guaranteed — a
single-`#` border ring (ring 1, wall except at tunnel gaps), and
**0 U/D pairs** (768 generated + 1 `80s` = 769 maps; shipped pools
have L/R pairs 0–2 per map). The generator is L/R-only: a single L/R
draw (0–2), redrawn when the draw is 0, so current generation emits
1–2 L/R pairs; no top/bottom tunnels are generated.

`view.GRID_ROWS` / `view.GRID_COLS` / `view.TILE_SIZE` are set per load
(`applyMapData`, `maps.js`). The canvas is first sized
`(cols−2) × TILE_SIZE` × `(rows−2) × TILE_SIZE` (`maps.js`) — one
border tile cropped off each side so the outer wall sits on the canvas edge —
then `fitCanvas()` resizes it to the viewport at the same aspect.

## Map file format

Each pool map is a JSON object: `id` (plain integer `1`–`256`; `1` for
`80s`), `grid` (array of row strings, each exactly `cols` characters), and
`notes`. The grid is the source of truth except for `fruit_spawns`, which
live in `notes`. `notes` has exactly one field, `fruit_spawns`: shipped pools all have it
empty, so the element form is unobserved; `resolveFruitSpawns` assumes
`[row, col]` arrays.
`maps/ghosthouse.json` is a grid-only fragment (10 cols × 7 rows) — no
`id`, no `notes`. Tile characters (`parseMap`, `maps.js`):

- `#` — wall
- `H` — ghost house interior (ghost-only floor)
- `D` — ghost house door: a pair of `D` tiles; the border between them is
  `colCenter` (the exit line). Distinct `door` tiles, no pellets;
  `isGhostFloor` includes `door`; the player cannot enter.
- `.` — floor + regular pellet
- `o` — floor + power pellet
- `P` — player start: two `P` tiles; the start is the midpoint between
  them, parsed as floor with no pellet.
- space — empty floor (no pellet)

## Parsing

`parseMap(map.grid)` (`maps.js`) builds:

- `grid` — `grid[r][c]` ∈ `{wall, floor, house, door}` (`house` = `H`
  interior only; `door` = `D` tiles; both passable to ghosts,
  **impassable to the player**).
- `pellets` / `powerPellets` — `Set`s of `"r,c"` keys (regular / power).
- `pelletRender` / `powerPelletRender` — render-only `Map`s of pellet centers in
  parse order.
- `floorTiles` — render-only list of every non-wall tile (floor/house/door),
  parse order — the `drawMaze` floor pass.
- `playerStart` — `{x, y}` from the first two `P` tiles only (every map
  has exactly two `P` tiles), with a single-`P` fallback (`(col + 0.5) * 8`).
- `ghostStarts`, `ghostHouse` — derived from the grid (see below).

## Passability

Four tile predicates — all return false out-of-range (`maps.js`):

- `isFloor(r, c)` (`maps.js`) — normal floor; the player's only passable tile.
- `isGhostFloor(r, c)` (`maps.js`) — floor + `house` + `door`; ghost steering.
- `isHouseTile(r, c)` (`maps.js`) — house interior only.
- `isDoorTile(r, c)` (`maps.js`) — the ghost-house door tile.

## Derived sets (computed at load)

All derived from the grid at `loadLevel` time; none are stored in the map files.

- **Ghost house** (`deriveGhostHouse`, `maps.js`): the `H` tiles form the
  interior, the `D` pair is the door (exactly two `D` tiles and a
  non-empty `H` interior required — `deriveGhostHouse` returns `null`
  otherwise, and `applyMapData` throws on a null house); the
  door pair's `colCenter` (border between the two `D` tiles) is the exit
  line. Each ghost gets a fractional start (also the eyes-return point)
  derived from `colCenter` and the house walls' outer edges — no slots
  concept. Also derives `readyCenter` (`x` = door `colCenter`, `y` =
  `setBottom` = house-set bottom row, `maxRow + 2`) and the standardized
  house set (interior bbox expanded by 2 per side).
- **Scatter corners** (`deriveScatterCorners`, `maps.js`): ids 1–4 →
  top-right / bottom-right / top-left / bottom-left — dead-space tile
  one step outside each corner, 4 tiles toward the centre along the
  edge (unreachable).
- **Wall outlines** (`deriveWallOutlines`, `maps.js`): polylines tracing
  the **interior** wall edges (tile-unit lattice points) for the outline
  rendering — floor-facing edges only, off-grid neighbours suppressed,
  diagonal-pinch pairs handled. The border wallgroups and the house set are
  flood-fill excluded — the border ring is drawn by the border derivations
  below, never by `deriveWallOutlines`.
- **Tunnels** (`deriveTunnels`, `maps.js`): a row is a tunnel row when
  its leftmost or rightmost tile is not a wall; a column is a tunnel column
  when its topmost or bottommost tile is not a wall. Generated maps have
  only tunnel rows (L/R); no U/D tunnel columns are generated.
- **Border runs** (`deriveBorderRuns`, `maps.js`): classifies every
  canvas-bordering wall tile per side into a drawing category:
  - **C** — a corner tile.
  - **B1** — no wall inboard (depth 0) → straight border spine.
  - **B2 / B3** — wall inboard, classified **per wallgroup** by 4-connectivity:
    edge-contiguous inboard stretches sharing an inboard wall component
    (wall tiles not on any edge) merge into one wallgroup, even across a
    tunnel-row gap. The whole group is B3 if **any** of its border tiles
    borders a warp tunnel (its row/col is one step from a tunnel line),
    else B2.

  C and B1 are emitted as separate records per raw run; only contiguous
  same-kind runs merge. Each wallgroup records `side`, `from`/`to`
  as its extent (border tiles plus inboard component), `kind`, `depth`
  (max inboardCount across its border tiles), `loops`: the exposed-edge
  outline(s) of the whole tile set (`exposedLoops`) — every edge to a
  non-set tile, including the canvas edge and neighbouring wallgroups,
  as maximal straight runs walked into closed loops. `faces` (extreme
  group tile per side-coordinate, in lattice coordinates) is a fallback
  when `loopBayOutline` returns null — no loops, or `bayFromLoop` finds
  no canvas-edge segment. Also records the four corner tile positions
  (`corners`).
- **Border draw pipeline** — `applyMapData` (`maps.js`) assembles
  `borderOutlines` in paint order: B2 fills, B3 fills, spine, B2 lines,
  B3 lines.
  1. **Bay fills** (`deriveB2BayFills` / `deriveB3BayFills`, `maps.js`):
     per wallgroup, the exposed-edge loop at lattice points — the
     wallgroup's own tiles only, following every step and indentation.
     Canvas-edge vertices stay sharp; other 90° turns round with
     per-vertex radii capped at half the shorter adjacent segment and
     capped by `CONFIG.WALL_CORNER_RADIUS`.
  2. **Border spine** (`deriveBorderOutlines`, `maps.js`): open subpaths
     per side — straight spine at native px 5.5 inboard of the canvas
     edge, over maximal runs of wall edge tiles only, with fixed corner
     constants. A tunnel entrance (non-wall edge tile) breaks it.
     `deriveBorderOutlines` only marks corner flags; the
     `WALL_CORNER_RADIUS` arcs are applied in `render.js`.
  3. **Bay lines** (`deriveB2BayLines` / `deriveB3BayLines`, `maps.js`):
     per wallgroup, the exposed-edge loop inset by `WALL_LINE_INSET`
     (0.5), opened at the canvas-edge segment, tracing every step
     including indentations. Each 90° turn rounds with a per-vertex
     radius capped at half the shorter adjacent segment. B2 and B3 use
     separate functions so the two can be adjusted independently.

  The B1/C shading strips are drawn separately by `drawBorderLine`
  (`render.js`).
- **Fruit spawns** (`fruitSpawns`): `[defaultFruitSpawn, ...notes.fruit_spawns]`;
  `defaultFruitSpawn` is the `readyCenter` tile (below the ghost house). Zero
  explicit tiles means only the default.

## Screen wrap

- `isTunnelExit(r, c)` (`maps.js`): true when the tile is exactly one step
  off-grid on a tunnel line.
- `isInTunnelZone(r, c)` (`maps.js`): true when the tile is in a tunnel
  pink zone — an intersection-less (no-branch) chain extending from a warp
  tunnel (`deriveTunnelZone`, `maps.js`), stopping before the first
  branching tile; ghost tunnel slowdown applies only there, not on the
  whole tunnel line.
- `isInRedZone(r, c)` (`maps.js`): true when the tile is in a red zone —
  a horizontal floor run in the ghost-house slice with an upward branch
  inside the slice (`deriveRedZones`, `maps.js`), excluding the first
  horizontal, lowest floor, and first downward-path crossing rows in the
  slice. A row is disqualified only when a qualifying run (length ≥ 2,
  upward branch) contains a trap tile whose only non-reverse exit would
  be UP (exactly two floor neighbours, one above), so ghosts are never
  trapped.
- `applyWrap(r, c, entity)` (`maps.js`): an off-grid step on a tunnel
  line wraps to the opposite side (left↔right on a tunnel row, top↔bottom on a
  tunnel column); fractional in-range coordinates pass through un-floored; if
  the landing tile is a wall the entity **slides** (`entity.sliding = true`).
  Returns `null` for an off-grid step on a non-tunnel line or a step more
  than one tile off-grid. Generated maps have no tunnel columns, so
  top↔bottom wrap does not occur in generated pools. See `game-movement.md`
  for the player's wrap/sliding handling.

## Level → map progression

`loadLevel(level)` (`maps.js`):

- **`80s`**: the single map is **reused for every level** — `currentMaps[0]`.
- **`easy` / `medium` / `hard`**: level N uses the **Nth map** in the pool —
  `currentMaps[level − 1]` (256 maps per pool; levels 1–256).

`loadLevel` sets `game.level` and `game.mapId`, re-parses the map
(pellets re-placed), and calls `applyMapData` (`maps.js`) which sets
the grid dimensions, tile size, canvas size, and all derived sets.
A level past the pool length indexes `currentMaps[level − 1]` as
`undefined` and `loadLevel` returns without applying a map.

## Known divergences from the original

- **Four map modes** (`80s`, `easy`, `medium`, `hard`) with per-mode speed
  factors and starting lives are GHOSTLINE's own difficulty system. See
  `pacbible.md` for the original's single-maze, level-only progression.
- **Map-derived ghost house** (vs. hard-coded in the original). See
  `pacbible.md`.
- **Generated `easy`/`medium`/`hard` pools** (256 maps each, mirrored
  construction, L/R-only tunnels, wallgroup ≤ 32) are GHOSTLINE's own; the
  `80s` map is the faithful canonical maze.
