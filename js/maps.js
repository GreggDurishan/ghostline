
const MAP_MODES = {
  easy: "maps/easy.json",
  medium: "maps/medium.json",
  hard: "maps/hard.json",
  "80s": "maps/80s.json",
};
const DEFAULT_MAP_MODE = "80s";

// Display labels for map modes, matching the map-mode dropdown options.
const MAP_MODE_LABELS = { easy: "Easy", medium: "Medium", hard: "Hard", "80s": "80s" };

// Multiplier applied to every speed in CONFIG.SPEEDS.
const MAP_MODE_FACTOR = { easy: 0.85, medium: 1.0, hard: 1.10, "80s": 1.0 };

// Starting lives for a map mode (CONFIG.LIVES); falls back to medium.
function livesForMapMode(diff) {
  return CONFIG.LIVES[diff] !== undefined ? CONFIG.LIVES[diff] : CONFIG.LIVES.medium;
}

let currentMaps = [];   // array of map objects for the current map mode
let mapsCache = {};      // map mode -> fetched maps (cached after first load)
let mapAspect = 672 / 736; // aspect of the loaded map's backing dims (fitCanvas)

async function loadMaps(diff) {
  if (mapsCache[diff]) return mapsCache[diff];
  const res = await fetch(MAP_MODES[diff]);
  const maps = await res.json();
  mapsCache[diff] = maps;
  return maps;
}

let grid = [];          // grid[r][c] === 'wall' | 'floor' | 'house' (house = ghost-only floor:
                        // the house interior 'H' and the door 'D'; passable to ghosts,
                        // impassable to the player)
let pellets = new Set();      // "r,c" keys of regular pellets
let powerPellets = new Set(); // "r,c" keys of power pellets
let pelletRender = new Map();   // render-only: Map "r,c" -> {x, y, c} regular pellet centers, parse order
let powerPelletRender = new Map(); // render-only: Map "r,c" -> {x, y, c} power pellet centers, parse order
let floorTiles = [];          // render-only: [{r, c}] every non-wall tile (floor/house/door), parse order — the drawMaze floor pass (RD4)
let playerStart = null;       // { x, y } fractional center between the two P tiles
let ghostStarts = [];         // [{ x, y, id }] fractional ghost starts (derived from the grid)
let ghostHouse = null;        // { door: {colCenter,row,minCol,maxCol}, interior: [...], starts: {"1":{x,y},...}, readyCenter: {x,y} } (derived from the grid)
let wallOutlines = null;      // [{ pts: [{x,y}], closed, corners: [...] }, ...] wall outline polylines (tile-unit lattice points)
let borderRuns = null;        // { top, bottom, left, right: [{ side, from, to, kind, depth }, ...], corners: {tl,tr,bl,br} } border wallgroup classification: C (corner), B1 (floor inboard), B2 (wall inboard, not tunnel-bordering), B3 (wall inboard, tunnel-bordering)
let borderOutlines = null;    // [{ pts, closed, corners, border: true, kind: "main", side, ... }] the border ring: the main line per side (spine, parallel to the canvas edge)
let readyCenter = null;       // { x, y } the ready! position (house horizontal center, bottom row)
let tunnels = null;           // { rows: [...], cols: [...] } tunnel lines derived from the grid edges
let tunnelZone = null;       // Set of "r,c" pink-zone tiles: intersection-less chains traced from tunnel-line edge seeds
let redZones = null;         // Set of "r,c" red-zone tiles: horizontal runs in the ghost-house slice with an upward branch inside the slice
let scatterCorners = null;    // { "1": {row,col}, ... } derived from the four map corners
let defaultFruitSpawn = null; // { row, col } the default fruit-spawn tile (the ready! center)
let fruitSpawns = null;       // [{row,col}, ...] fruit-spawn tiles: [defaultFruitSpawn, ...notes.fruit_spawns]
let dotsEaten = 0;            // regular dots eaten this level (resets each level)
let elroySuspended = false;   // chaser speed-up suspended after a death until Clove (id "4") leaves the house
// Ghost-house release state (dossier §5): houseReleaseMode is "personal" at
// level start (per-ghost dot limits) and "global" after a death (one shared
// dot counter). houseDotCounter counts dots for the active release counter;
// noDotTimer is the no-dot safety timer (seconds since the last dot eaten).
let houseReleaseMode = "personal";
let houseDotCounter = 0;
let noDotTimer = 0;

function parseMap(map) {
  grid = [];
  pellets = new Set();
  powerPellets = new Set();
  pelletRender = new Map();
  powerPelletRender = new Map();
  floorTiles = [];
  playerStart = null;
  ghostStarts = [];
  ghostHouse = null;

  const rows = map.length;
  const cols = map[0].length;
  const playerTiles = [];
  for (let r = 0; r < rows; r++) {
    const rowArr = [];
    for (let c = 0; c < cols; c++) {
      const ch = map[r][c];
      if (ch === "#") {
        rowArr.push("wall");
      } else if (ch === "H") {
        floorTiles.push({ r, c }); // RD4: non-wall tile (house)
        // Ghost-house interior: floor for ghosts only, no pellets, the
        // player can never enter.
        rowArr.push("house");
      } else if (ch === "D") {
        floorTiles.push({ r, c }); // RD4: non-wall tile (door)
        // Ghost-house door: a distinct tile (not floor for the player or
        // normal ghosts), no pellets. Both D tiles (the door pair) are
        // collected by deriveGhostHouse from the raw grid.
        rowArr.push("door");
      } else {
        floorTiles.push({ r, c }); // RD4: non-wall tile (floor)
        rowArr.push("floor");
        if (ch === ".") {
          pellets.add(r + "," + c);
          pelletRender.set(r + "," + c, { x: (c + 0.5) * CONFIG.NATIVE_TILE, y: (r + 0.5) * CONFIG.NATIVE_TILE, c: c });
        } else if (ch === "o") {
          powerPellets.add(r + "," + c);
          powerPelletRender.set(r + "," + c, { x: (c + 0.5) * CONFIG.NATIVE_TILE, y: (r + 0.5) * CONFIG.NATIVE_TILE, c: c });
        } else if (ch === "P") {
          // Player start: collect both P tiles (the start pair).
          playerTiles.push({ row: r, col: c });
        }
        // space = empty floor (no entity, no pellet)
      }
    }
    grid.push(rowArr);
  }
  // Player start = the per-axis midpoint of the two P tiles' centers
  // (the start pair). For adjacent tiles this is the tile-edge between
  // them; for the 80s map it happens to fall on the map centerline,
  // but that is coincidental to this map's layout and not a general
  // invariant.
  if (playerTiles.length >= 2) {
    const [a, b] = playerTiles;
    playerStart = { x: ((a.col + b.col + 1) / 2) * CONFIG.NATIVE_TILE, y: ((a.row + b.row + 1) / 2) * CONFIG.NATIVE_TILE };
  } else if (playerTiles.length === 1) {
    const [a] = playerTiles;
    playerStart = { x: (a.col + 0.5) * CONFIG.NATIVE_TILE, y: (a.row + 0.5) * CONFIG.NATIVE_TILE };
  }
}

// Player passability: normal floor only. House tiles ('H'/'D') and walls
// are impassable to the player.
function isFloor(r, c) {
  if (r < 0 || r >= CONFIG.GRID_ROWS || c < 0 || c >= CONFIG.GRID_COLS) return false;
  return grid[r][c] === "floor";
}

// Ghost passability: normal floor plus house tiles (interior + door).
function isGhostFloor(r, c) {
  if (r < 0 || r >= CONFIG.GRID_ROWS || c < 0 || c >= CONFIG.GRID_COLS) return false;
  const t = grid[r][c];
  return t === "floor" || t === "house" || t === "door";
}

// True when the tile is inside the ghost house (interior only; the door is
// a distinct "door" tile).
function isHouseTile(r, c) {
  if (r < 0 || r >= CONFIG.GRID_ROWS || c < 0 || c >= CONFIG.GRID_COLS) return false;
  return grid[r][c] === "house";
}

// True when the tile is the ghost-house door (the "door" tile).
function isDoorTile(r, c) {
  if (r < 0 || r >= CONFIG.GRID_ROWS || c < 0 || c >= CONFIG.GRID_COLS) return false;
  return grid[r][c] === "door";
}

// Derive the ghost-house structure from the raw grid: the door pair (both
// D tiles) with its colCenter, the fractional ghost starts, the ready!
// center, and the house set (the H interior's bbox expanded by 2 in each
// direction — the contiguous 7x10 block: cols 9-18, rows 11-17). The starts
// are also the eyes-return points. Returns null when no D tile is present.
// The house set is the pen-ring region: wall tiles inside it are the ghost
// house's own walls, excluded from the thin maze outline and the wall
// components (drawn by drawHouseWalls instead).
function deriveGhostHouse(mapGrid) {
  const doorTiles = [];
  const interior = [];
  for (let r = 0; r < mapGrid.length; r++) {
    for (let c = 0; c < mapGrid[r].length; c++) {
      const ch = mapGrid[r][c];
      if (ch === "D") doorTiles.push({ row: r, col: c });
      else if (ch === "H") interior.push({ row: r, col: c });
    }
  }
  if (doorTiles.length === 0) return null;
  // Door colCenter = the border between the two D tiles of the door pair.
  const doorCols = doorTiles.map((t) => t.col).sort((a, b) => a - b);
  const colCenter = (doorCols[0] + doorCols[1]) / 2 + 0.5;
  // House set = the H interior expanded by 2 in each direction.
  const minCol = Math.min(...interior.map((t) => t.col));
  const maxCol = Math.max(...interior.map((t) => t.col));
  const minRow = Math.min(...interior.map((t) => t.row));
  const maxRow = Math.max(...interior.map((t) => t.row));
  const setTop = minRow - 2;    // 1st row of the house set
  const setBottom = maxRow + 2; // last row of the house set
  // Ghost starts (also the eyes-return points), all relative to the door
  // center (colCenter = the border between the two D tiles of the door pair)
  // and the house walls' outer edges (minCol-1 left, maxCol+2 right):
  //   1 Angler  = (colCenter,  setTop)         — door center, top of set
  //   2 Lumen   = midpoint of left wall outer edge and door center
  //   3 Coral   = (colCenter,  setTop+3)       — door center
  //   4 Clove   = midpoint of door center and right wall outer edge
  const lumenCol = ((minCol - 1) + colCenter) / 2;
  const cloveCol = (colCenter + (maxCol + 2)) / 2;
  const starts = {
    "1": { x: colCenter * CONFIG.NATIVE_TILE, y: setTop * CONFIG.NATIVE_TILE + 4 },
    "2": { x: lumenCol * CONFIG.NATIVE_TILE, y: (setTop + 3) * CONFIG.NATIVE_TILE + 4 },
    "3": { x: colCenter * CONFIG.NATIVE_TILE, y: (setTop + 3) * CONFIG.NATIVE_TILE + 4 },
    "4": { x: cloveCol * CONFIG.NATIVE_TILE, y: (setTop + 3) * CONFIG.NATIVE_TILE + 4 },
  };
  // ready! center = (tile center of col colCenter, center of the last set row).
  const readyCenter = { x: colCenter, y: setBottom };
  // House set = the interior bbox expanded by 2 in each direction (the
  // standardized house set). Derived here once; consumers (deriveWallOutlines)
  // take it from ghostHouse instead of re-scanning the grid.
  const houseSet = {
    minR: minRow - 2, maxR: maxRow + 2,
    minC: minCol - 2, maxC: maxCol + 2,
  };
  return {
    door: { colCenter, row: doorTiles[0].row, minCol: doorCols[0], maxCol: doorCols[1] },
    interior, starts, readyCenter, houseSet,
    // Interior bbox min/max, precomputed once per map load and consumed by
    // drawHouseWalls (render.js) instead of a per-frame map() over the
    // interior tiles.
    minRow, maxRow, minCol, maxCol,
  };
}

// Red zones: horizontal floor runs inside the ghost-house slice (cols
// minCol-1 to maxCol+1 of the H interior, inclusive) that have an upward
// branch inside the slice — a floor tile directly above a run tile whose
// onward neighbours include at least one non-wall tile other than the run
// tile (dead-end upward tiles do not count). The whole run (clipped to the
// slice, floor tiles only) is marked; upward tiles themselves are not.
// The first horizontal row in the slice, the lowest floor row in the
// slice, and the first row below the first horizontal where a downward
// path (a vertical floor chain descending from the first horizontal)
// crosses a horizontal run are excluded. Exception: if any tile of a qualifying run has
// exactly two floor neighbours, one directly above, the entire row is
// disqualified — for a ghost arriving from the other neighbour, UP
// would be the only non-reverse exit, so banning it would trap the
// ghost. Returns a Set of "r,c" like deriveTunnelZone.
function deriveRedZones(grid, ghostHouse) {
  const zone = new Set();
  if (!ghostHouse) return zone;
  const R = grid.length;
  const C = grid[0].length;
  const c0 = ghostHouse.minCol - 1;
  const c1 = ghostHouse.maxCol + 1;
  const isFloorTile = (r, c) =>
    r >= 0 && r < R && c >= 0 && c < C && grid[r][c] === "floor";
  const hasFloorInSlice = (r) => {
    for (let c = c0; c <= c1; c++) if (isFloorTile(r, c)) return true;
    return false;
  };
  let firstRow = -1;
  for (let r = 0; r < R && firstRow < 0; r++) {
    for (let c = c0; c <= c1; c++) {
      if (isFloorTile(r, c) && (isFloorTile(r, c - 1) || isFloorTile(r, c + 1))) {
        firstRow = r;
        break;
      }
    }
  }
  let bottomRow = -1;
  for (let r = R - 1; r >= 0 && bottomRow < 0; r--) {
    if (hasFloorInSlice(r)) bottomRow = r;
  }
  if (firstRow < 0 || bottomRow <= firstRow) return zone;
  // First crossing: a vertical floor chain descending from the first
  // horizontal row that first meets a horizontal run (length >= 2 within
  // the slice) below it. That row is excluded.
  let firstCrossRow = -1;
  let active = new Set();
  for (let r = firstRow + 1; r < bottomRow && firstCrossRow < 0; r++) {
    const next = new Set();
    for (let c = c0; c <= c1; c++) {
      if (!isFloorTile(r, c) || !isFloorTile(r - 1, c)) continue;
      if (r > firstRow + 1 && !active.has(c)) continue;
      next.add(c);
    }
    active = next;
    for (const c of active) {
      const inRun = (c > c0 && isFloorTile(r, c - 1)) || (c < c1 && isFloorTile(r, c + 1));
      if (inRun) { firstCrossRow = r; break; }
    }
  }
  const isTrapTile = (r, cc) => {
    // Exactly two floor neighbours, one directly above: UP is the only
    // non-reverse exit for a ghost arriving from the other neighbour.
    const nbrs = [[-1, 0], [1, 0], [0, -1], [0, 1]]
      .filter(([dr, dc]) => isFloorTile(r + dr, cc + dc));
    return nbrs.length === 2 && nbrs.some(([dr, dc]) => dr === -1 && dc === 0);
  };
  for (let r = firstRow + 1; r < bottomRow; r++) {
    if (r === firstCrossRow) continue;
    const qualifyingRuns = [];
    let c = c0;
    while (c <= c1) {
      if (!isFloorTile(r, c)) { c++; continue; }
      const runStart = c;
      while (c <= c1 && isFloorTile(r, c)) c++;
      const run = [];
      for (let cc = runStart; cc < c; cc++) run.push(cc);
      if (run.length < 2) continue;
      const qualifies = run.some((cc) => {
        if (!isFloorTile(r - 1, cc)) return false;
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nr = r - 1 + dr, nc = cc + dc;
          if (nr === r && nc === cc) continue; // the run tile itself
          if (nr >= 0 && nr < R && nc >= 0 && nc < C && grid[nr][nc] !== "wall") return true;
        }
        return false;
      });
      if (qualifies) qualifyingRuns.push(run);
    }
    // Trap tile anywhere in a qualifying run disqualifies the whole row.
    if (qualifyingRuns.some((run) => run.some((cc) => isTrapTile(r, cc)))) continue;
    for (const run of qualifyingRuns) for (const cc of run) zone.add(r + "," + cc);
  }
  return zone;
}

// Apply a map object: set grid/canvas dimensions from the grid, parse the
// grid (pellets, player start, ghost starts), and derive the tunnel lines
// and scatter corners from the grid. Called on map mode/map change and on
// level progression.
function applyMapData(map) {
  const rows = map.grid.length;
  const cols = map.grid[0].length;
  CONFIG.GRID_ROWS = rows;
  CONFIG.GRID_COLS = cols;
  // Per-mode tile size so every mode renders at roughly the same pixel size.
  CONFIG.TILE_SIZE = (CONFIG.TILE_SIZES && CONFIG.TILE_SIZES[game.mapMode]) || 32;
  // The view crops one border tile off each side so the outer wall lines sit
  // on the canvas edge (a render-only "zoom in"); game logic stays in native
  // coords. See scaleX()/scaleY() and nativeToCanvasX/Y in coords.js.
  canvas.width = (cols - 2) * CONFIG.TILE_SIZE;
  canvas.height = (rows - 2) * CONFIG.TILE_SIZE;
  mapAspect = canvas.width / canvas.height;
  parseMap(map.grid);
  ghostHouse = deriveGhostHouse(map.grid);
  // Ghost starts are the fractional house starts (id 1 Angler, ids 2-4
  // Lumen/Coral/Clove) — derived from the grid, not read from it.
  ghostStarts = Object.keys(ghostHouse.starts).map((id) => ({
    x: ghostHouse.starts[id].x,
    y: ghostHouse.starts[id].y,
    id,
  }));
  // Tunnels first: the border-run classification needs the tunnel lines.
  tunnels = deriveTunnels(grid);
  tunnelZone = deriveTunnelZone(grid, tunnels);
  redZones = deriveRedZones(grid, ghostHouse);
  borderRuns = deriveBorderRuns(grid, tunnels);
  wallOutlines = deriveWallOutlines(grid, ghostHouse.houseSet);
  borderOutlines = deriveB2BayFills(grid, borderRuns).concat(
    deriveB3BayFills(grid, borderRuns),
    deriveBorderOutlines(grid, borderRuns),
    deriveB2BayLines(grid, borderRuns),
    deriveB3BayLines(grid, borderRuns),
  );
  readyCenter = ghostHouse.readyCenter;
  // The default fruit spawn is the ready! center tile; map-specified spawns
  // are additions.
  defaultFruitSpawn = { row: Math.floor(readyCenter.y), col: Math.floor(readyCenter.x) };
  fruitSpawns = [defaultFruitSpawn, ...resolveFruitSpawns(map.notes)];
  scatterCorners = deriveScatterCorners(grid);
  // Rebuild the map/size-dependent render caches (RD2/RD3/RD4) now that the
  // map (wallOutlines, floorTiles) and the canvas size are both set.
  rebuildRenderCaches();
  // Auto-fit the backing store to the viewport at the new map's aspect.
  if (typeof fitCanvas === "function") fitCanvas();
}

// Scatter corners are fixed dead-space tiles one step outside each map
// corner, then 4 tiles toward the map centre along the edge — unreachable
// by construction (matches the original's dead-space scatter targets).
// The inset matters: a tile one diagonal step outside the corner sends
// Angler into a house loop (his (14,9) west exit scores worse than
// south), while infinity/projection scoring sends him north at (5,6)
// instead of east; the 4-tile inset keeps both decisions correct under
// Euclidean test-tile scoring. Mapping order: id 1 top-right,
// 2 bottom-right, 3 top-left, 4 bottom-left.
// Returns an object keyed by ghost id: { "1": {row, col}, ... }.
function deriveScatterCorners(grid) {
  const R = grid.length;
  const C = grid[0].length;
  const corners = {
    "1": [0, C - 1],
    "2": [R - 1, C - 1],
    "3": [0, 0],
    "4": [R - 1, 0],
  };
  const out = {};
  for (const id of ["1", "2", "3", "4"]) {
    const [cr, cc] = corners[id];
    out[id] = {
      row: cr + (cr < R / 2 ? -1 : 1),
      col: cc + (cc < C / 2 ? 4 : -4),
    };
  }
  return out;
}

// Derive the wall outlines: the classic Pac-Man maze outline model. The
// ghost-house region (the H interior's bounding box expanded by 2 — the
// standardized house set) is excluded outright: its wall tiles are the pen
// ring, drawn only by drawHouseWalls (thick ring + thin door), never as thin
// outlines. Canvas-edge wall tiles (the B1/B2/B3/C border categories) are
// carved out outright: the border ring is a separate outline set
// (deriveBorderOutlines), so A interior wallgroups never touch it. For
// each remaining wall tile,
// emit the edges facing floor as unit segments on the lattice of tile
// corners (off-grid neighbors are NOT emitted, so outer border edges are
// suppressed and walls meet the canvas edge with a straight dropoff). Merge
// collinear adjacent segments into
// maximal straight runs. Walk each path in BOTH directions from the seed
// run (backward from the near end, forward from the far end) into a
// polyline: a closed loop when the two walks meet, an open path otherwise.
// Extending backward turns a near-end corner vertex (where a run connects)
// into a mid-path corner (rounded arc) instead of an endpoint cap. At a
// lattice vertex with 4 incident edges (the diagonal-pinch case: two
// diagonal wall tiles each surrounded by floor), pair the adjacent edges so
// each sub-outline closes. Output: a list of polylines, each
// { pts: [{x, y}] in tile units (lattice points), closed: bool, corners:
// [bool per vertex, true at 90-degree turns] }; closed loops are rotated to
// start at a corner.
function deriveWallOutlines(grid, houseSet) {
  const R = grid.length;
  const C = grid[0].length;
  // Exposed edges face floor only.
  const exposed = (v) => v === "floor";
  // House set (ghostHouse.houseSet): wall tiles inside are the pen ring —
  // excluded from the thin outline (drawn by drawHouseWalls). No house ->
  // no exclusion.
  // A unit segment's two lattice endpoints.
  const segEnds = (s) =>
    s.dir === "h" ? [[s.x, s.y], [s.x + 1, s.y]] : [[s.x, s.y], [s.x, s.y + 1]];

  // Step 1: unit segments (exposed edges). Key "h,x,y" = (x,y)->(x+1,y);
  // "v,x,y" = (x,y)->(x,y+1). Each remembers its owner wall tile [r, c].
  // A only: the whole border wallgroup is carved out — every wall tile
  // 4-reachable from a canvas-edge wall tile (the B1/B2/B3/C border ring,
  // including the B2/B3 inboard jut tiles, which touch the border and so are
  // not interior). The border ring is drawn by deriveBorderOutlines, never
  // by the interior lattice, so the A lattice is byte-for-byte unchanged.
  const borderWall = {};
  const bq = [];
  for (let r = 0; r < R; r++)
    for (let c = 0; c < C; c++)
      if (grid[r][c] === "wall" && (r === 0 || r === R - 1 || c === 0 || c === C - 1)) {
        borderWall[r + "," + c] = true;
        bq.push([r, c]);
      }
  while (bq.length) {
    const [r, c] = bq.shift();
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < R && nc >= 0 && nc < C && grid[nr][nc] === "wall"
          && !borderWall[nr + "," + nc]) {
        borderWall[nr + "," + nc] = true;
        bq.push([nr, nc]);
      }
    }
  }
  const segs = {};
  for (let r = 0; r < R; r++) {
    for (let c = 0; c < C; c++) {
      if (grid[r][c] !== "wall") continue;
      if (borderWall[r + "," + c]) continue;
      if (houseSet && r >= houseSet.minR && r <= houseSet.maxR
          && c >= houseSet.minC && c <= houseSet.maxC) continue;
      if (r > 0 && exposed(grid[r - 1][c]))
        segs["h," + c + "," + r] = { dir: "h", x: c, y: r, owner: [r, c] };
      if (r < R - 1 && exposed(grid[r + 1][c]))
        segs["h," + c + "," + (r + 1)] = { dir: "h", x: c, y: r + 1, owner: [r, c] };
      if (c > 0 && exposed(grid[r][c - 1]))
        segs["v," + c + "," + r] = { dir: "v", x: c, y: r, owner: [r, c] };
      if (c < C - 1 && exposed(grid[r][c + 1]))
        segs["v," + (c + 1) + "," + r] = { dir: "v", x: c + 1, y: r, owner: [r, c] };
    }
  }

  // Step 2: merge collinear adjacent unit segments into maximal straight
  // runs. Two segments merge only when their owner tiles are 4-adjacent
  // (this excludes the diagonal-pinch case, where diagonal wall tiles share
  // a lattice vertex but must not be joined).
  const segByEnd = {};
  for (const key in segs) {
    const [a, b] = segEnds(segs[key]);
    (segByEnd[a[0] + "," + a[1]] = segByEnd[a[0] + "," + a[1]] || []).push(key);
    (segByEnd[b[0] + "," + b[1]] = segByEnd[b[0] + "," + b[1]] || []).push(key);
  }
  const fourAdj = (a, b) =>
    Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;
  const runs = [];
  const segUsed = {};
  for (const key in segs) {
    if (segUsed[key]) continue;
    const seed = segs[key];
    segUsed[key] = true;
    // Extend from the seed's far end in the + direction.
    const right = [seed];
    let last = seed;
    for (;;) {
      const lb = segEnds(last)[1];
      let next = null;
      for (const k of segByEnd[lb[0] + "," + lb[1]] || []) {
        if (segUsed[k]) continue;
        const s = segs[k];
        if (s.dir !== last.dir) continue;
        if (segEnds(s)[0][0] !== lb[0] || segEnds(s)[0][1] !== lb[1]) continue;
        if (!fourAdj(s.owner, last.owner)) continue;
        next = k;
        break;
      }
      if (!next) break;
      right.push(segs[next]);
      segUsed[next] = true;
      last = segs[next];
    }
    // Extend from the seed's near end in the - direction.
    const left = [];
    last = seed;
    for (;;) {
      const la = segEnds(last)[0];
      let next = null;
      for (const k of segByEnd[la[0] + "," + la[1]] || []) {
        if (segUsed[k]) continue;
        const s = segs[k];
        if (s.dir !== last.dir) continue;
        if (segEnds(s)[1][0] !== la[0] || segEnds(s)[1][1] !== la[1]) continue;
        if (!fourAdj(s.owner, last.owner)) continue;
        next = k;
        break;
      }
      if (!next) break;
      left.push(segs[next]);
      segUsed[next] = true;
      last = segs[next];
    }
    runs.push(left.reverse().concat(right));
  }

  // Step 3: walk the runs to build polylines.
  const runEnds = runs.map((run) => {
    const a = segEnds(run[0])[0];
    const b = segEnds(run[run.length - 1])[1];
    return [a, b];
  });
  const pointRuns = {};
  runs.forEach((run, i) => {
    const [a, b] = runEnds[i];
    (pointRuns[a[0] + "," + a[1]] = pointRuns[a[0] + "," + a[1]] || []).push(i);
    (pointRuns[b[0] + "," + b[1]] = pointRuns[b[0] + "," + b[1]] || []).push(i);
  });
  // The owner wall tile at a run's endpoint (for the diagonal-pinch pairing).
  const runOwnerAt = (i, p) => {
    const [a] = runEnds[i];
    const run = runs[i];
    return a[0] === p[0] && a[1] === p[1] ? run[0].owner : run[run.length - 1].owner;
  };
  const runUsed = {};
  const outlines = [];
  for (let i = 0; i < runs.length; i++) {
    if (runUsed[i]) continue;
    runUsed[i] = true;
    const start = runEnds[i][0]; // seed near end
    const far = runEnds[i][1]; // seed far end

    // Backward walk from `start` (near end), moving away from `far`.
    // Extends the path before the seed so a near-end corner vertex becomes a
    // mid-path corner (rounded arc) instead of an endpoint cap.
    const backPts = [start];
    let bCur = start;
    let bPrev = far;
    let bInRun = i;
    for (;;) {
      const cands = (pointRuns[bCur[0] + "," + bCur[1]] || []).filter(
        (j) => !runUsed[j]
      );
      if (cands.length === 0) break;
      let chosen;
      if (cands.length === 4) {
        // Diagonal pinch: turn to the same-wall edge (never straight).
        const inOwner = runOwnerAt(bInRun, bCur);
        chosen = cands.find((j) => {
          const o = runOwnerAt(j, bCur);
          return o[0] === inOwner[0] && o[1] === inOwner[1];
        });
      } else {
        // Prefer straight continuation over a turn.
        const inDx = bCur[0] > bPrev[0] ? 1 : bCur[0] < bPrev[0] ? -1 : 0;
        const inDy = bCur[1] > bPrev[1] ? 1 : bCur[1] < bPrev[1] ? -1 : 0;
        chosen = cands.find((j) => {
          const [ca, cb] = runEnds[j];
          const np = ca[0] === bCur[0] && ca[1] === bCur[1] ? cb : ca;
          const outDx = np[0] > bCur[0] ? 1 : np[0] < bCur[0] ? -1 : 0;
          const outDy = np[1] > bCur[1] ? 1 : np[1] < bCur[1] ? -1 : 0;
          return outDx === inDx && outDy === inDy;
        });
        if (chosen === undefined) chosen = cands[0];
      }
      runUsed[chosen] = true;
      const [ca, cb] = runEnds[chosen];
      const nextPt = ca[0] === bCur[0] && ca[1] === bCur[1] ? cb : ca;
      backPts.push(nextPt);
      bInRun = chosen;
      bPrev = bCur;
      bCur = nextPt;
    }

    // Forward walk from `far`, moving away from `start`. Runs to completion
    // (no closure detection here); the loop closes when the two walks meet.
    const fwdPts = [far];
    let fCur = far;
    let fPrev = start;
    let fInRun = i;
    for (;;) {
      const cands = (pointRuns[fCur[0] + "," + fCur[1]] || []).filter(
        (j) => !runUsed[j]
      );
      if (cands.length === 0) break;
      let chosen;
      if (cands.length === 4) {
        // Diagonal pinch: turn to the same-wall edge (never straight).
        const inOwner = runOwnerAt(fInRun, fCur);
        chosen = cands.find((j) => {
          const o = runOwnerAt(j, fCur);
          return o[0] === inOwner[0] && o[1] === inOwner[1];
        });
      } else {
        // Prefer straight continuation over a turn.
        const inDx = fCur[0] > fPrev[0] ? 1 : fCur[0] < fPrev[0] ? -1 : 0;
        const inDy = fCur[1] > fPrev[1] ? 1 : fCur[1] < fPrev[1] ? -1 : 0;
        chosen = cands.find((j) => {
          const [ca, cb] = runEnds[j];
          const np = ca[0] === fCur[0] && ca[1] === fCur[1] ? cb : ca;
          const outDx = np[0] > fCur[0] ? 1 : np[0] < fCur[0] ? -1 : 0;
          const outDy = np[1] > fCur[1] ? 1 : np[1] < fCur[1] ? -1 : 0;
          return outDx === inDx && outDy === inDy;
        });
        if (chosen === undefined) chosen = cands[0];
      }
      runUsed[chosen] = true;
      const [ca, cb] = runEnds[chosen];
      const nextPt = ca[0] === fCur[0] && ca[1] === fCur[1] ? cb : ca;
      fwdPts.push(nextPt);
      fInRun = chosen;
      fPrev = fCur;
      fCur = nextPt;
    }

    // Meeting: the two walks close the loop when their endpoints coincide
    // (same point) or are joined by a run (the seed run is the bridge
    // between the walks, not the meeting, so it is excluded).
    const bEnd = backPts[backPts.length - 1];
    const fEnd = fwdPts[fwdPts.length - 1];
    const samePt = (a, b) => a[0] === b[0] && a[1] === b[1];
    const connectedByRun = (p, q) => {
      for (const j of (pointRuns[p[0] + "," + p[1]] || [])) {
        if (j === i) continue;
        const [ca, cb] = runEnds[j];
        const other = ca[0] === p[0] && ca[1] === p[1] ? cb : ca;
        if (other[0] === q[0] && other[1] === q[1]) return true;
      }
      return false;
    };
    const closed = samePt(bEnd, fEnd) || connectedByRun(bEnd, fEnd);

    // Build the point sequence: reverse(backPts) + fwdPts. When the endpoints
    // coincide, fwdPts' last point duplicates backPts' first (after reverse),
    // so drop it.
    const pts = backPts
      .slice()
      .reverse()
      .concat(fwdPts.slice(0, samePt(bEnd, fEnd) ? -1 : undefined));

    // Corner flags: true at 90-degree turns (perpendicular in/out).
    const n = pts.length;
    const corners = new Array(n).fill(false);
    if (closed) {
      for (let i2 = 0; i2 < n; i2++) {
        const prev = pts[(i2 - 1 + n) % n];
        const next = pts[(i2 + 1) % n];
        const inDx = pts[i2][0] - prev[0], inDy = pts[i2][1] - prev[1];
        const outDx = next[0] - pts[i2][0], outDy = next[1] - pts[i2][1];
        if (inDx * outDy - inDy * outDx !== 0) corners[i2] = true;
      }
    } else {
      for (let i2 = 1; i2 < n - 1; i2++) {
        const prev = pts[i2 - 1], next = pts[i2 + 1];
        const inDx = pts[i2][0] - prev[0], inDy = pts[i2][1] - prev[1];
        const outDx = next[0] - pts[i2][0], outDy = next[1] - pts[i2][1];
        if (inDx * outDy - inDy * outDx !== 0) corners[i2] = true;
      }
    }
    // Closed loops: rotate to start at a corner.
    if (closed) {
      const ci = corners.indexOf(true);
      if (ci > 0) {
        pts = pts.slice(ci).concat(pts.slice(0, ci));
        corners = corners.slice(ci).concat(corners.slice(0, ci));
      }
    }
    outlines.push({ pts, closed, corners });
  }
  return outlines;
}

// Derive the tunnel lines from the grid edges: a row is a tunnel row when
// its leftmost or rightmost tile is not a wall; a column is a tunnel column
// when its topmost or bottommost tile is not a wall.
function deriveTunnels(grid) {
  const R = grid.length;
  const C = grid[0].length;
  const rows = [];
  const cols = [];
  for (let r = 0; r < R; r++) {
    if (grid[r][0] !== "wall" || grid[r][C - 1] !== "wall") rows.push(r);
  }
  for (let c = 0; c < C; c++) {
    if (grid[0][c] !== "wall" || grid[R - 1][c] !== "wall") cols.push(c);
  }
  return { rows, cols };
}

// Derive the tunnel pink zone by tracing intersection-less chains from
// tunnel-line edge seeds: boundary non-wall tiles whose outward neighbour
// is off-grid on a tunnel line (r == 0 / R-1 on a tunnel column,
// c == 0 / C-1 on a tunnel row). Trace through in-grid non-wall
// neighbours, including only tiles whose non-wall neighbour count
// (degree) is <= 2 (straight or bend; dead ends included). Stop before
// any tile with degree >= 3 (a branch/intersection): neither include it
// nor traverse through it. Expansion proceeds only through included tiles.
function deriveTunnelZone(grid, tunnels) {
  const R = grid.length;
  const C = grid[0].length;
  const zone = new Set();
  const visited = new Set();
  const seeds = [];
  for (let c = 0; c < C; c++) {
    if (grid[0][c] !== "wall" && tunnels.cols.includes(c)) seeds.push([0, c]);
    if (grid[R - 1][c] !== "wall" && tunnels.cols.includes(c)) seeds.push([R - 1, c]);
  }
  for (let r = 0; r < R; r++) {
    if (grid[r][0] !== "wall" && tunnels.rows.includes(r)) seeds.push([r, 0]);
    if (grid[r][C - 1] !== "wall" && tunnels.rows.includes(r)) seeds.push([r, C - 1]);
  }
  const queue = seeds;
  while (queue.length) {
    const [r, c] = queue.shift();
    const key = r + "," + c;
    if (visited.has(key)) continue;
    visited.add(key);
    if (grid[r][c] === "wall") continue;
    const neighbours = [];
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < R && nc >= 0 && nc < C && grid[nr][nc] !== "wall") {
        neighbours.push([nr, nc]);
      }
    }
    if (neighbours.length > 2) continue; // branch/intersection: stop before it
    zone.add(key);
    for (const n of neighbours) queue.push(n);
  }
  return zone;
}

// Exposed-edge outline of a wall tile set: unit segments on the lattice
// for every edge facing a non-wall in-grid neighbour (off-grid neighbours
// are suppressed), merged into maximal straight runs, then walked into
// polylines (both directions from a seed run, preferring straight, pairing
// diagonal pinches by owner). Same machinery as deriveWallOutlines, but
// restricted to the given tile set. Returns closed loops (perimeter(s)
// of the union; holes produce additional loops).
function exposedLoops(grid, tiles) {
  const R = grid.length, C = grid[0].length;
  const inSet = new Set(tiles.map(([r, c]) => r + "," + c));
  const segEnds = (s) =>
    s.dir === "h" ? [[s.x, s.y], [s.x + 1, s.y]] : [[s.x, s.y], [s.x, s.y + 1]];
  // Boundary of the tile set itself: any neighbour not in the set, including
  // off-grid (canvas edge) and wall tiles of neighbouring groups. A group
  // sharing an edge with another wallgroup still gets that edge in its
  // outline, so its perimeter closes along the canvas edge.
  const exposed = (r, c) => !inSet.has(r + "," + c);
  const segs = {};
  for (const [r, c] of tiles) {
    if (exposed(r - 1, c)) segs["h," + c + "," + r] = { dir: "h", x: c, y: r, owner: [r, c] };
    if (exposed(r + 1, c)) segs["h," + c + "," + (r + 1)] = { dir: "h", x: c, y: r + 1, owner: [r, c] };
    if (exposed(r, c - 1)) segs["v," + c + "," + r] = { dir: "v", x: c, y: r, owner: [r, c] };
    if (exposed(r, c + 1)) segs["v," + (c + 1) + "," + r] = { dir: "v", x: c + 1, y: r, owner: [r, c] };
  }
  const segByEnd = {};
  for (const key in segs) {
    const [a, b] = segEnds(segs[key]);
    (segByEnd[a[0] + "," + a[1]] = segByEnd[a[0] + "," + a[1]] || []).push(key);
    (segByEnd[b[0] + "," + b[1]] = segByEnd[b[0] + "," + b[1]] || []).push(key);
  }
  const fourAdj = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1;
  const runs = [], segUsed = {};
  for (const key in segs) {
    if (segUsed[key]) continue;
    const seed = segs[key];
    segUsed[key] = true;
    const right = [seed];
    let last = seed;
    for (;;) {
      const lb = segEnds(last)[1];
      let next = null;
      for (const k of segByEnd[lb[0] + "," + lb[1]] || []) {
        if (segUsed[k]) continue;
        const s = segs[k];
        if (s.dir !== last.dir || segEnds(s)[0][0] !== lb[0] || segEnds(s)[0][1] !== lb[1]
            || !fourAdj(s.owner, last.owner)) continue;
        next = k; break;
      }
      if (!next) break;
      right.push(segs[next]); segUsed[next] = true; last = segs[next];
    }
    const left = [];
    last = seed;
    for (;;) {
      const la = segEnds(last)[0];
      let next = null;
      for (const k of segByEnd[la[0] + "," + la[1]] || []) {
        if (segUsed[k]) continue;
        const s = segs[k];
        if (s.dir !== last.dir || segEnds(s)[1][0] !== la[0] || segEnds(s)[1][1] !== la[1]
            || !fourAdj(s.owner, last.owner)) continue;
        next = k; break;
      }
      if (!next) break;
      left.push(segs[next]); segUsed[next] = true; last = segs[next];
    }
    runs.push(left.reverse().concat(right));
  }
  const runEnds = runs.map((run) => [segEnds(run[0])[0], segEnds(run[run.length - 1])[1]]);
  const pointRuns = {};
  runs.forEach((run, i) => {
    const [a, b] = runEnds[i];
    (pointRuns[a[0] + "," + a[1]] = pointRuns[a[0] + "," + a[1]] || []).push(i);
    (pointRuns[b[0] + "," + b[1]] = pointRuns[b[0] + "," + b[1]] || []).push(i);
  });
  const runOwnerAt = (i, p) => {
    const run = runs[i];
    return runEnds[i][0][0] === p[0] && runEnds[i][0][1] === p[1] ? run[0].owner
      : run[run.length - 1].owner;
  };
  const walk = (start, far, seedIdx, runUsed) => {
    const pts = [start];
    let cur = start, prev = far, inRun = seedIdx;
    for (;;) {
      const cands = (pointRuns[cur[0] + "," + cur[1]] || []).filter((j) => !runUsed[j]);
      if (!cands.length) break;
      let chosen;
      if (cands.length === 4) {
        const inOwner = runOwnerAt(inRun, cur);
        chosen = cands.find((j) => {
          const o = runOwnerAt(j, cur);
          return o[0] === inOwner[0] && o[1] === inOwner[1];
        });
      } else {
        const inDx = cur[0] > prev[0] ? 1 : cur[0] < prev[0] ? -1 : 0;
        const inDy = cur[1] > prev[1] ? 1 : cur[1] < prev[1] ? -1 : 0;
        chosen = cands.find((j) => {
          const [ca, cb] = runEnds[j];
          const np = ca[0] === cur[0] && ca[1] === cur[1] ? cb : ca;
          return (np[0] > cur[0] ? 1 : np[0] < cur[0] ? -1 : 0) === inDx
            && (np[1] > cur[1] ? 1 : np[1] < cur[1] ? -1 : 0) === inDy;
        });
        if (chosen === undefined) chosen = cands[0];
      }
      if (chosen === undefined) break;
      runUsed[chosen] = true;
      const [ca, cb] = runEnds[chosen];
      const nextPt = ca[0] === cur[0] && ca[1] === cur[1] ? cb : ca;
      pts.push(nextPt);
      inRun = chosen; prev = cur; cur = nextPt;
    }
    return pts;
  };
  const runUsed = {};
  const loops = [];
  for (let i = 0; i < runs.length; i++) {
    if (runUsed[i]) continue;
    runUsed[i] = true;
    const [start, far] = runEnds[i];
    const backPts = walk(start, far, i, runUsed);
    const fwdPts = walk(far, start, i, runUsed);
    const bEnd = backPts[backPts.length - 1], fEnd = fwdPts[fwdPts.length - 1];
    const samePt = (a, b) => a[0] === b[0] && a[1] === b[1];
    const connectedByRun = (p, q) => {
      for (const j of pointRuns[p[0] + "," + p[1]] || []) {
        if (j === i) continue;
        const [ca, cb] = runEnds[j];
        const other = ca[0] === p[0] && ca[1] === p[1] ? cb : ca;
        if (other[0] === q[0] && other[1] === q[1]) return true;
      }
      return false;
    };
    // Canvas-edge segments are suppressed (off-grid neighbours), so a
    // border perimeter's two walks end at the two ends of one canvas-edge
    // segment: that segment closes the loop.
    const edgeClosed = (bEnd[0] === 0 && fEnd[0] === 0) || (bEnd[0] === C && fEnd[0] === C)
      || (bEnd[1] === 0 && fEnd[1] === 0) || (bEnd[1] === R && fEnd[1] === R);
    const closed = samePt(bEnd, fEnd) || connectedByRun(bEnd, fEnd) || edgeClosed;
    if (!closed) continue;
    let pts = backPts.slice().reverse().concat(fwdPts.slice(0, samePt(bEnd, fEnd) ? -1 : undefined));
    // Drop duplicate consecutive points (runs meeting at a point).
    pts = pts.filter((p, idx) => idx === 0 || p[0] !== pts[idx - 1][0] || p[1] !== pts[idx - 1][1]);
    if (pts.length < 3) continue;
    const corners = new Array(pts.length).fill(false);
    for (let k = 0; k < pts.length; k++) {
      const prev = pts[(k - 1 + pts.length) % pts.length], next = pts[(k + 1) % pts.length];
      if ((pts[k][0] - prev[0]) * (next[1] - pts[k][1]) - (pts[k][1] - prev[1]) * (next[0] - pts[k][0]) !== 0) corners[k] = true;
    }
    loops.push({ pts, closed: true, corners });
  }
  return loops;
}

// Derive the border runs: the classification of every canvas-bordering wall
// tile into drawing categories. Per side (top, bottom, left, right),
// contiguous runs of wall tiles on that canvas edge, each tagged with a kind:
//   C  — the four corner tiles (one per map corner).
//   B1 — border wall tile with FLOOR inboard (straight spine of the
//         border ring; drawBorderLine shades under it).
//   B2 — border wall tile with WALL inboard, NOT warp-tunnel-bordering
//         (straight spine + an open bay line hugging the inboard face; no
//         fork, no bay shading).
//   B3 — border wall tile with WALL inboard, warp-tunnel-bordering
//         (no border line, no shading).
// C and B1 are per-tile. B2/B3 wallgroups are grouped by 4-connectivity:
// edge-contiguous inboard stretches sharing an inboard wall component (tiles
// not on any edge) merge into one wallgroup, even across a tunnel-row gap.
// A wallgroup is B3 if any of its border tiles borders a warp tunnel, else
// B2. A wallgroup records from/to as its extent (border tiles plus inboard
// component), depth = max inboardCount across its border tiles, and faces:
// the extreme group tile per side-coordinate (max col left / min col right /
// max row top / min row bottom), so the bay line can step between depths.
// corners: the four corner tile positions (tl, tr, bl, br).
function deriveBorderRuns(grid, tunnels) {
  const R = grid.length;
  const C = grid[0].length;
  const tunnelRows = new Set(tunnels.rows);
  const tunnelCols = new Set(tunnels.cols);
  const inboardCount = (r, c, dr, dc) => {
    let n = 0, rr = r + dr, cc = c + dc;
    while (rr >= 0 && rr < R && cc >= 0 && cc < C && grid[rr][cc] === "wall") { n++; rr += dr; cc += dc; }
    return n;
  };
  const result = { top: [], bottom: [], left: [], right: [] };
  const corners = {};
  const sides = [
    { side: "top", vertical: false, edge: 0, inboardDir: [1, 0] },
    { side: "bottom", vertical: false, edge: R - 1, inboardDir: [-1, 0] },
    { side: "left", vertical: true, edge: 0, inboardDir: [0, 1] },
    { side: "right", vertical: true, edge: C - 1, inboardDir: [0, -1] },
  ];
  for (const s of sides) {
    const range = s.vertical ? R : C;
    const tileOf = (i) => s.vertical ? [i, s.edge] : [s.edge, i];
    const isWall = (i) => grid[tileOf(i)[0]][tileOf(i)[1]] === "wall";
    const inboard = (i) => {
      const [r, c] = tileOf(i);
      return inboardCount(r, c, s.inboardDir[0], s.inboardDir[1]);
    };
    // Warp-tunnel-bordering: a border tile borders a tunnel when its row/col
    // is one step from a tunnel line (the tunnel gap itself is not a wall).
    const tunnelBordering = (i) => {
      const [r, c] = tileOf(i);
      return s.vertical
        ? tunnelRows.has(r - 1) || tunnelRows.has(r + 1)
        : tunnelCols.has(c - 1) || tunnelCols.has(c + 1);
    };
    // Inboard wall components: flood-fill among wall tiles not on any
    // canvas edge. Two edge-contiguous inboard stretches sharing a component
    // are one wallgroup (joined inboard, e.g. across a tunnel row), even
    // when the edge itself is broken. Grouping is by 4-connectivity, not
    // edge-contiguity.
    const isInteriorTile = (r, c) => r >= 1 && r < R - 1 && c >= 1 && c < C - 1;
    const compId = {};
    let compCount = 0;
    for (let r = 1; r < R - 1; r++) {
      for (let c = 1; c < C - 1; c++) {
        if (grid[r][c] !== "wall" || compId[r + "," + c] !== undefined) continue;
        const id = compCount++;
        const stack = [[r, c]];
        compId[r + "," + c] = id;
        while (stack.length) {
          const [rr, cc] = stack.pop();
          for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nr = rr + dr, nc = cc + dc;
            if (isInteriorTile(nr, nc) && grid[nr][nc] === "wall"
                && compId[nr + "," + nc] === undefined) {
              compId[nr + "," + nc] = id;
              stack.push([nr, nc]);
            }
          }
        }
      }
    }
    const inboardNeighbor = (i) => {
      const [r, c] = tileOf(i);
      return [r + s.inboardDir[0], c + s.inboardDir[1]];
    };
    // Preliminary runs: C (corner), B1 (floor inboard), IN (wall inboard).
    const prelim = (i) => {
      if (i === 0 || i === range - 1) return "C";
      return inboard(i) > 0 ? "IN" : "B1";
    };
    const rawRuns = [];
    let start = -1, curKind = null;
    for (let i = 0; i < range; i++) {
      if (!isWall(i)) {
        if (start >= 0) { rawRuns.push([start, i - 1, curKind]); start = -1; curKind = null; }
        continue;
      }
      const k = prelim(i);
      if (start < 0) { start = i; curKind = k; }
      else if (k !== curKind) { rawRuns.push([start, i - 1, curKind]); start = i; curKind = k; }
    }
    if (start >= 0) rawRuns.push([start, range - 1, curKind]);
    // Union IN runs sharing an inboard component.
    const parent = rawRuns.map((_, idx) => idx);
    const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
    const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; };
    const runComps = rawRuns.map(([a, b, k]) => {
      const set = new Set();
      if (k !== "IN") return set;
      for (let i = a; i <= b; i++) {
        const [nr, nc] = inboardNeighbor(i);
        if (isInteriorTile(nr, nc) && grid[nr][nc] === "wall") set.add(compId[nr + "," + nc]);
      }
      return set;
    });
    for (let x = 0; x < rawRuns.length; x++) {
      if (rawRuns[x][2] !== "IN") continue;
      for (let y = x + 1; y < rawRuns.length; y++) {
        if (rawRuns[y][2] !== "IN") continue;
        for (const cid of runComps[x]) if (runComps[y].has(cid)) union(x, y);
      }
    }
    const groups = new Map();
    rawRuns.forEach((run, idx) => {
      if (run[2] !== "IN") return;
      const root = find(idx);
      if (!groups.has(root)) groups.set(root, []);
      groups.get(root).push(idx);
    });
    for (const [a, b, kind] of rawRuns) {
      if (kind !== "IN") {
        let depth = 0;
        for (let j = a; j <= b; j++) depth = Math.max(depth, inboard(j));
        result[s.side].push({ side: s.side, from: a, to: b, kind, depth });
      }
    }
    for (const idxs of groups.values()) {
      const borderTiles = [];
      const compIds = new Set();
      for (const idx of idxs) {
        for (let i = rawRuns[idx][0]; i <= rawRuns[idx][1]; i++) borderTiles.push(i);
        for (const cid of runComps[idx]) compIds.add(cid);
      }
      // Group tiles: border tiles plus every tile of the shared components.
      const groupTiles = [];
      for (const i of borderTiles) groupTiles.push(tileOf(i));
      for (const key in compId) {
        if (compIds.has(compId[key])) {
          const [r, c] = key.split(",").map(Number);
          groupTiles.push([r, c]);
        }
      }
      const coordOf = (t) => s.vertical ? t[0] : t[1];
      const extentMin = Math.min(...groupTiles.map(coordOf));
      const extentMax = Math.max(...groupTiles.map(coordOf));
      // Face per side-coordinate: the extreme group tile (max col for left,
      // min col for right, max row for top, min row for bottom).
      const faces = [];
      for (let k = extentMin; k <= extentMax; k++) {
        const inRow = groupTiles.filter((t) => coordOf(t) === k);
        if (!inRow.length) continue;
        const face = s.side === "left" ? Math.max(...inRow.map((t) => t[1])) + 1
          : s.side === "right" ? Math.min(...inRow.map((t) => t[1]))
          : s.side === "top" ? Math.max(...inRow.map((t) => t[0])) + 1
          : Math.min(...inRow.map((t) => t[0]));
        faces.push([k, face]);
      }
      let depth = 0;
      for (const i of borderTiles) depth = Math.max(depth, inboard(i));
      const kind = borderTiles.some((i) => tunnelBordering(i)) ? "B3" : "B2";
      // Exposed-edge outline(s) of the whole component (not just the
      // outermost face): every floor-facing exposed unit edge, maximal
      // runs, polyline walk. Arms are the first/last canvas-edge segment
      // endpoints (tile centers), for the spine breaks.
      const loops = exposedLoops(grid, groupTiles);
      const onEdge = (p) => s.side === "left" ? p[0] === 0 : s.side === "right" ? p[0] === C
        : s.side === "top" ? p[1] === 0 : p[1] === R;
      const coord = (p) => s.vertical ? p[1] : p[0];
      let arms = null;
      for (const loop of loops) {
        let loMin = Infinity, hiMax = -Infinity;
        for (let i = 0; i < loop.pts.length; i++) {
          const a = loop.pts[i], b = loop.pts[(i + 1) % loop.pts.length];
          if (onEdge(a) && onEdge(b)) {
            loMin = Math.min(loMin, Math.min(coord(a), coord(b)));
            hiMax = Math.max(hiMax, Math.max(coord(a), coord(b)));
          }
        }
        if (loMin !== Infinity) { arms = [loMin + 0.5, hiMax - 0.5]; break; }
      }
      result[s.side].push({
        side: s.side, from: extentMin, to: extentMax, kind, depth, faces, loops, arms,
      });
    }
    result[s.side].sort((a, b) => a.from - b.from);
    // Record the 4 corner tile positions.
    for (const ci of [0, range - 1]) {
      if (isWall(ci)) {
        const [r, c] = tileOf(ci);
        if (r === 0 && c === 0) corners.tl = [r, c];
        else if (r === 0 && c === C - 1) corners.tr = [r, c];
        else if (r === R - 1 && c === 0) corners.bl = [r, c];
        else if (r === R - 1 && c === C - 1) corners.br = [r, c];
      }
    }
  }
  return { top: result.top, bottom: result.bottom, left: result.left, right: result.right, corners };
}

// Shared stepped-face helpers for the bay derivations. A wallgroup's faces
// (run.faces: [[side-coordinate, face-lattice], ...] sorted) collapse into
// maximal segments of equal face. Bay lines sit WALL_LINE_INSET (0.5 tile)
// inboard of the face lattice; fills sit at the lattice itself.
function faceSegments(faces) {
  const segs = [];
  for (const [k, face] of faces) {
    if (segs.length && segs[segs.length - 1].face === face && segs[segs.length - 1].end === k - 1) {
      segs[segs.length - 1].end = k;
    } else {
      segs.push({ face, start: k, end: k });
    }
  }
  return segs;
}

// Per-vertex corner radii (tile units): each corner capped at half the
// shorter adjacent segment, and at WALL_CORNER_RADIUS. Non-corners get 0.
// Used by stepped bays/fills whose corners have different segment lengths.
function cornerRadiiFor(pts, corners, closed) {
  const n = pts.length;
  const radii = new Array(n).fill(0);
  const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
  for (let i = 0; i < n; i++) {
    if (!corners[i]) continue;
    const prev = closed ? pts[(i - 1 + n) % n] : pts[i - 1];
    const next = closed ? pts[(i + 1) % n] : pts[i + 1];
    if (!prev || !next) continue;
    radii[i] = Math.min(CONFIG.WALL_CORNER_RADIUS, Math.min(dist(prev, pts[i]), dist(pts[i], next)) / 2);
  }
  return radii;
}

// Axis-aligned inset of a closed loop by d (WALL_LINE_INSET): each
// vertex moves d along both axes toward the interior, using the winding
// to pick the interior normal (same norm convention as render.js
// insetClosed). Resulting segments sit exactly d from the lattice.
function insetAxisLoop(pts, d) {
  const n = pts.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    area += p[0] * q[1] - q[0] * p[1];
  }
  const interior = area > 0;
  const norm = (e) => interior ? [-e[1], e[0]] : [e[1], -e[0]];
  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n], cur = pts[i], next = pts[(i + 1) % n];
    const nn1 = norm([cur[0] - prev[0], cur[1] - prev[1]]);
    const nn2 = norm([next[0] - cur[0], next[1] - cur[1]]);
    const bx = nn1[0] + nn2[0], by = nn1[1] + nn2[1];
    out.push([cur[0] + (bx ? Math.sign(bx) * d : 0), cur[1] + (by ? Math.sign(by) * d : 0)]);
  }
  return out.filter((p, idx) => idx === 0 || p[0] !== out[idx - 1][0] || p[1] !== out[idx - 1][1]);
}

// Bay line from an exposed-edge loop: inset the loop by WALL_LINE_INSET,
// then open it at the canvas-edge segment (the segment at inset
// coordinate 0.5 from the edge) and replace both ends with spine points
// at the same side coordinate. The polyline follows every exposed edge,
// including indentations, with a 90° turn at every direction change.
function bayFromLoop(side, loop, spine, vert, R, C) {
  const inset = insetAxisLoop(loop.pts, CONFIG.WALL_LINE_INSET);
  if (inset.length < 2) return null;
  const edgeCoord = (p) =>
    side === "left" ? p[0] === 0.5 : side === "right" ? p[0] === C - 0.5
      : side === "top" ? p[1] === 0.5 : p[1] === R - 0.5;
  let segIdx = -1;
  for (let i = 0; i < inset.length; i++) {
    if (edgeCoord(inset[i]) && edgeCoord(inset[(i + 1) % inset.length])) { segIdx = i; break; }
  }
  if (segIdx < 0) return null;
  // Long way around, excluding the edge segment: start at the segment's
  // far endpoint, end at its near endpoint.
  const n = inset.length;
  const pts = [];
  for (let k = 1; k <= n; k++) pts.push(inset[(segIdx + k) % n]);
  const spinePt = (p) => vert ? [spine, p[1]] : [p[0], spine];
  pts[0] = spinePt(pts[0]);
  pts[pts.length - 1] = spinePt(pts[pts.length - 1]);
  const corners = pts.map((_, i) => i > 0 && i < pts.length - 1);
  return { pts, corners, cornerRadii: cornerRadiiFor(pts, corners, false) };
}

// Bay line (open polyline) for one wallgroup: arms at the extent ends
// (tile centers), one face segment per distinct depth, steps at segment
// boundaries. faceBay is the bay-line position for a face lattice value.
function steppedBayPts(side, run, spine, vert) {
  const segs = faceSegments(run.faces);
  const faceBay = (face) =>
    side === "left" ? face - 0.5 : side === "right" ? face + 0.5
      : side === "top" ? face - 0.5 : face + 0.5;
  const first = segs[0], last = segs[segs.length - 1];
  const pt = (face, k) => vert ? [face, k] : [k, face];
  const pts = [vert ? [spine, first.start + 0.5] : [first.start + 0.5, spine],
               pt(faceBay(first.face), first.start + 0.5)];
  for (let i = 1; i < segs.length; i++) {
    pts.push(pt(faceBay(segs[i - 1].face), segs[i].start));
    pts.push(pt(faceBay(segs[i].face), segs[i].start));
  }
  pts.push(pt(faceBay(last.face), last.end + 0.5));
  pts.push(vert ? [spine, last.end + 0.5] : [last.end + 0.5, spine]);
  const corners = pts.map((_, i) => i > 0 && i < pts.length - 1);
  return { pts, corners, cornerRadii: cornerRadiiFor(pts, corners, false) };
}

// Stepped face-lattice trace (closed-fill boundary): from the first
// segment's top to the last segment's bottom, verticals at face lattices
// with horizontal steps at segment boundaries.
function steppedFaceLatticePts(segs, vert) {
  const pts = [vert ? [segs[0].face, segs[0].start] : [segs[0].start, segs[0].face]];
  for (let i = 1; i < segs.length; i++) {
    pts.push(vert ? [segs[i - 1].face, segs[i].start] : [segs[i].start, segs[i - 1].face]);
    pts.push(vert ? [segs[i].face, segs[i].start] : [segs[i].start, segs[i].face]);
  }
  pts.push(vert ? [segs[segs.length - 1].face, segs[segs.length - 1].end + 1]
                : [segs[segs.length - 1].end + 1, segs[segs.length - 1].face]);
  return pts;
}

// Derive the border outlines (border-unify): the light-blue border line as
// one continuous smooth curve per side, built from the deriveBorderRuns
// classification (C/B1/B2/B3).
//   main  — open path(s) per side: the spine at native px 5.5 inboard
//            of the canvas edge, over maximal runs of wall edge tiles
//            only (a tunnel entrance breaks it; a jut-out wallgroup's
//            edge tiles carry the spine between its wrap arms). C:
//            rounded quarter arcs at the map corners (radius
//            WALL_CORNER_RADIUS, same tangents as the old drawBorderLine
//            corners).
// Output: a flat list of outline objects (tile-unit lattice points), each
// tagged border: true, in the same shape deriveWallOutlines returns
// ({ pts, closed, corners }) plus kind/side.
function deriveBorderOutlines(grid, borderRuns) {
  const R = grid.length;
  const C = grid[0].length;
  const T = CONFIG.NATIVE_TILE;
  const S = 5.5 / T; // spine: native px 5.5 inboard of the canvas edge, in tiles
  const isVert = (side) => side === "left" || side === "right";
  // Corner arcs: center + the two tangents (0.5 from the center, along each
  // adjacent spine).
  const corner = {
    "top-left": { c: [S, S], top: [S + 0.5, S], left: [S, S + 0.5] },
    "top-right": { c: [C - S, S], top: [C - S - 0.5, S], right: [C - S, S + 0.5] },
    "bottom-left": { c: [S, R - S], bottom: [S + 0.5, R - S], left: [S, R - S - 0.5] },
    "bottom-right": { c: [C - S, R - S], bottom: [C - S - 0.5, R - S], right: [C - S, R - S - 0.5] },
  };
  // The main line spans from one corner to the adjacent corner on the side.
  const sideCorners = {
    top: ["top-left", "top-right"],
    bottom: ["bottom-left", "bottom-right"],
    left: ["top-left", "bottom-left"],
    right: ["top-right", "bottom-right"],
  };
  // The side's spine coordinate (x for vert, y for horizontal).
  const spineOf = (side) =>
    side === "left" ? S : side === "right" ? C - S : side === "top" ? S : R - S;
  const outlines = [];
  for (const side of ["top", "bottom", "left", "right"]) {
    const runs = borderRuns[side];
    const vert = isVert(side);
    // The spine runs only over wall edge tiles: maximal runs of wall
    // tiles along the canvas edge. A tunnel entrance (non-wall edge
    // tile) breaks the spine, so no line crosses a warp-tunnel row.
    // A jut-out wallgroup's edge tiles are wall, so the spine runs
    // behind it between its wrap arms (first/last edge tile centers),
    // enclosing the group with its bay line, and stops at those arms.
    // Corner runs anchor at the corner arc tangents; interior runs
    // anchor at the first/last tile centers.
    const [scName, ecName] = sideCorners[side];
    const sc = corner[scName], ec = corner[ecName];
    const pStart = isVert(side) ? "top" : "left";
    const pEnd = isVert(side) ? "bottom" : "right";
    const spine = spineOf(side);
    const spinePt = (pos) => vert ? [spine, pos] : [pos, spine];
    const range = vert ? R : C;
    const edgeWall = (k) =>
      vert ? grid[k][side === "left" ? 0 : C - 1] === "wall"
            : grid[side === "top" ? 0 : R - 1][k] === "wall";
    let k = 0;
    while (k < range) {
      if (!edgeWall(k)) { k++; continue; }
      let k2 = k;
      while (k2 + 1 < range && edgeWall(k2 + 1)) k2++;
      const start = k === 0 ? 1.1875 : k + 0.5;
      const end = k2 === range - 1 ? range - 1.1875 : k2 + 0.5;
      if (end > start) {
        const pts = [];
        if (k === 0) pts.push(sc[pStart], sc.c, sc[side]);
        // Corner tangents coincide with sc[side] / ec[side]; only push
        // the spine endpoints that are not already arc tangents.
        if (k !== 0) pts.push(spinePt(start));
        if (k2 !== range - 1) pts.push(spinePt(end));
        if (k2 === range - 1) pts.push(ec[side], ec.c, ec[pEnd]);
        const corners = new Array(pts.length).fill(false);
        if (k === 0) corners[1] = true;
        if (k2 === range - 1) corners[pts.length - 2] = true;
        outlines.push({ pts, closed: false, corners, border: true, kind: "main", side });
      }
      k = k2 + 1;
    }
  }
  return outlines;
}

// Bay lines and fills from exposed-edge loops: the bay is the loop
// inset by WALL_LINE_INSET and opened at the canvas edge; the fill is
// the loop at the lattice itself (union outline — covers only wall
// tiles of this component, never floor or neighbours).
function loopBayOutline(side, run, spine, vert, R, C, kind) {
  if (!run.loops) return null;
  for (const loop of run.loops) {
    const bay = bayFromLoop(side, loop, spine, vert, R, C);
    if (bay) return { ...bay, border: true, kind, side };
  }
  return null;
}
function loopFillOutlines(side, run, R, C, kind) {
  if (!run.loops) return [];
  return run.loops.map((loop) => {
    const corners = loop.pts.map((p) =>
      !(p[0] === 0 || p[0] === C || p[1] === 0 || p[1] === R));
    return {
      pts: loop.pts, closed: true, corners,
      cornerRadii: cornerRadiiFor(loop.pts, corners, true),
      border: false, fillOnly: true, kind, side,
    };
  });
}
function bayFallback(side, run, spine, vert, kind) {
  if (!run.faces) return null;
  return { ...steppedBayPts(side, run, spine, vert), border: true, kind, side };
}
// Derive the B2 bay lines: for each B2 wallgroup, the exposed-edge
// polyline inset by WALL_LINE_INSET, opened at the canvas edge with
// arms at the first/last edge tiles. Falls back to the face-step
// construction when no loop was derived.
function deriveB2BayLines(grid, borderRuns) {
  const R = grid.length;
  const C = grid[0].length;
  const T = CONFIG.NATIVE_TILE;
  const S = 5.5 / T;
  const isVert = (side) => side === "left" || side === "right";
  const outlines = [];
  for (const side of ["top", "bottom", "left", "right"]) {
    const vert = isVert(side);
    const spine = vert
      ? (side === "left" ? S : C - S)
      : (side === "top" ? S : R - S);
    for (const run of borderRuns[side]) {
      if (run.kind !== "B2") continue;
      const o = loopBayOutline(side, run, spine, vert, R, C, "b2bay")
        || bayFallback(side, run, spine, vert, "b2bay");
      if (o) outlines.push(o);
    }
  }
  return outlines;
}

// Derive the B2 bay background shading: for each B2 wallgroup, the
// exposed-edge loop at lattice points (WALL_LINE_INSET past the bay
// line). Covers only the wallgroup's own tiles, following every step.
function deriveB2BayFills(grid, borderRuns) {
  const R = grid.length;
  const C = grid[0].length;
  const outlines = [];
  for (const side of ["top", "bottom", "left", "right"]) {
    for (const run of borderRuns[side]) {
      if (run.kind !== "B2") continue;
      outlines.push(...loopFillOutlines(side, run, R, C, "b2bay"));
    }
  }
  return outlines;
}

// Derive the B3 bay background shading: for each B3 wallgroup, the
// exposed-edge loop at lattice points — only this wallgroup's wall
// tiles, following every step (no canvas-facing interior, no floor).
function deriveB3BayFills(grid, borderRuns) {
  const R = grid.length;
  const C = grid[0].length;
  const outlines = [];
  for (const side of ["top", "bottom", "left", "right"]) {
    for (const run of borderRuns[side]) {
      if (run.kind !== "B3") continue;
      outlines.push(...loopFillOutlines(side, run, R, C, "b3bay"));
    }
  }
  return outlines;
}

// Derive the B3 bay lines: the exposed-edge polyline for B3
// wallgroups (same loop-based construction as B2, kept separate so
// the two can be adjusted independently).
function deriveB3BayLines(grid, borderRuns) {
  const R = grid.length;
  const C = grid[0].length;
  const T = CONFIG.NATIVE_TILE;
  const S = 5.5 / T;
  const isVert = (side) => side === "left" || side === "right";
  const outlines = [];
  for (const side of ["top", "bottom", "left", "right"]) {
    const vert = isVert(side);
    const spine = vert
      ? (side === "left" ? S : C - S)
      : (side === "top" ? S : R - S);
    for (const run of borderRuns[side]) {
      if (run.kind !== "B3") continue;
      const o = loopBayOutline(side, run, spine, vert, R, C, "b3bay")
        || bayFallback(side, run, spine, vert, "b3bay");
      if (o) outlines.push(o);
    }
  }
  return outlines;
}

// True for the tile just off the grid on a tunnel line — the step that
// carries an entity from one side of the map to the other.
function isTunnelExit(r, c) {
  const R = CONFIG.GRID_ROWS;
  const C = CONFIG.GRID_COLS;
  if (c === -1 || c === C) return tunnels.rows.includes(r);
  if (r === -1 || r === R) return tunnels.cols.includes(c);
  return false;
}

// Read the fruit-spawn tiles from a map's notes (`notes.fruit_spawns`, an
// array of 0 to n [row, col] floor tiles). Zero entries means no fruit
// spawns; multiple entries are cycled per spawn (rules.js).
function resolveFruitSpawns(notes) {
  const fs = notes && notes.fruit_spawns;
  if (!Array.isArray(fs)) return [];
  return fs.map((p) => ({ row: p[0], col: p[1] }));
}

// True when the tile is in a tunnel pink zone: an intersection-less
// (no-branch) chain traced from a tunnel-line edge seed (see
// deriveTunnelZone), stopping before the first branching tile.
function isInTunnelZone(r, c) {
  if (!tunnelZone) return false;
  return tunnelZone.has(r + "," + c);
}

// True when the tile is in a red zone (see deriveRedZones).
function isInRedZone(r, c) {
  if (!redZones) return false;
  return redZones.has(r + "," + c);
}

// Wrap an entity that has stepped off the grid on a tunnel line to the
// opposite side at the same collinear coordinate (left<->right on a tunnel
// row, top<->bottom on a tunnel column). If the landing tile is a wall,
// the entity slides away from that edge at its normal speed with no
// steering (entity.sliding) until it reaches a non-wall tile. Returns
// [row, col], or null on an unexpected state (the caller resets the
// entity to a safe position).
function applyWrap(r, c, entity) {
  const R = CONFIG.GRID_ROWS;
  const C = CONFIG.GRID_COLS;
  // In-range: pass the (possibly fractional) fields through un-floored, so a
  // fractional start (e.g. the centerline 13.5) does not snap to an integer
  // tile on the first move.
  if (r >= 0 && r < R && c >= 0 && c < C) return [r, c];
  // Off-grid: floor to the integer tunnel tile, then wrap to the opposite side.
  r = Math.floor(r);
  c = Math.floor(c);
  let nr = r;
  let nc = c;
  if (c === -1 || c === C) {
    if (!tunnels.rows.includes(r)) return null;
    nc = (c === -1) ? C - 1 : 0;
  } else if (r === -1 || r === R) {
    if (!tunnels.cols.includes(c)) return null;
    nr = (r === -1) ? R - 1 : 0;
  } else {
    return null; // more than one tile off the grid: unexpected
  }
  if (grid[nr][nc] !== "wall") return [nr, nc];
  entity.sliding = true; // slide away from the edge at normal speed
  return [nr, nc];
}

// Load the map for a given level. For easy/medium/hard, level N (1–256) IS
// the Nth map in the pool: level 1 = first map, level 256 = last map. 80s
// has a single map, reused for every level.
function loadLevel(level) {
  game.level = level;
  // 80s has a single map, reused for every level (including the kill screen).
  const map = (game.mapMode === "80s") ? currentMaps[0] : currentMaps[level - 1];
  game.mapId = map.id;
  applyMapData(map);
}
