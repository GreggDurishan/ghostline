// Classic Pac-Man palette: one color per ghost id (index 0 = id "1").
const GHOST_COLORS = ["#ff0000", "#00ffff", "#ffb8ff", "#ffb852"];
// GHOSTLINE ghost names, keyed by ghost id.
const GHOST_NAMES = { "1": "Angler", "2": "Lumen", "3": "Coral", "4": "Clove" };
// Frightened ghosts: dimmed, desaturated variants of each ghost's own color
// (normal / blink while the frightened timer is blinking). The glow keeps the
// ghost's own color.
const FRIGHTENED_COLORS = {
  "1": { normal: "#814646", blink: "#ffffff" },
  "2": { normal: "#814681", blink: "#ffffff" },
  "3": { normal: "#468181", blink: "#ffffff" },
  "4": { normal: "#816946", blink: "#ffffff" },
};

const DIRS = [
  { dr: -1, dc: 0 },
  { dr: 1, dc: 0 },
  { dr: 0, dc: -1 },
  { dr: 0, dc: 1 },
];

// Fixed fallback order for frightened direction choice: UP, LEFT, DOWN,
// RIGHT (tried after the PRNG pick fails, in pickGhostDir()). Derived from
// DIRS (up, down, left, right) to avoid a second literal direction set.
const FRIGHTENED_FALLBACK = [DIRS[0], DIRS[2], DIRS[1], DIRS[3]];

// Speed for a ghost, resolving state precedence:
//   eyes (constant 15 tiles/s) > sliding (normal) > tunnel > frightened >
//   chaser speed-up > normal.
function getGhostSpeed(g) {
  if (g.state === "eyes") return scaledSpeed("eyes");
  if (g.sliding) return scaledSpeed("ghostNormal"); // slide at normal speed
  if (isInTunnelZone(tileOfY(g.y), tileOfX(g.x))) return scaledSpeed("ghostTunnel");
  if (g.frightened) return scaledSpeed("ghostFrightened");
  if (g.id === "1") {
    if (g.speedUp >= 2) return scaledSpeed("chaserSU2");
    if (g.speedUp === 1) return scaledSpeed("chaserSU1");
  }
  return scaledSpeed("ghostNormal");
}

// House release: id 1 (Angler) starts outside above the door and is free
// immediately; ids 2-4 (Lumen, Coral, Clove) start inside and are released
// by the dot-counter system (updateHouseRelease) — personal per-ghost dot
// limits at level start, a single global counter after a death, plus a
// no-dot safety timer. See CONFIG.HOUSE_DOT_LIMITS / HOUSE_GLOBAL_DOT_LIMITS.
// Preference order for house release: Coral (3) > Lumen (2) > Clove (4).
const HOUSE_RELEASE_ORDER = ["3", "2", "4"];

// Keep a ghost's `state` ('normal' | 'frightened' | 'eyes') in sync with
// its `frightened` flag.
function setGhostState(g, state) {
  g.state = state;
  g.frightened = state === "frightened";
}

// Spawn all four ghosts at their house slots (ghostHouse.starts): id 1 outside above the door
// (free immediately), ids 2-4 inside the house waiting on the dot-counter
// release system.
// Called at level start and after player death — the exit schedule
// restarts each time.
function spawnGhosts() {
  seedFrightenedPrng(); // re-seed the frightened PRNG (level start / death)
  const ghosts = ghostStarts.map((id) => {
    const start = ghostHouse.starts[id]; // fractional { x, y } tile position
    const inHouse = id !== "1";
    return {
      type: "ghost",
      id,
      name: GHOST_NAMES[id], // 'Angler' | 'Coral' | 'Lumen' | 'Clove'
      dir: { dr: 0, dc: -1 }, // committed movement direction (all spawn facing left)
      x: start.x,             // native px (integer)
      y: start.y,             // native px (integer)
      accX: 0,                // fractional sub-pixel accumulator
      accY: 0,                // fractional sub-pixel accumulator
      color: GHOST_COLORS[+id - 1],
      state: "normal",       // 'normal' | 'frightened' | 'eyes'
      frightened: false,     // set by power-pellet logic
      inHouse,               // true while in the house (waiting or exiting)
      awaitingRelease: inHouse, // ids 2-4 wait for the dot-counter / no-dot release
      pendingReverse: false,     // B6 (G20): staggered mode-change reversal (obeyed on next tile)
      pendingDir: null,          // look-ahead decision for the next tile (decided on tile entry, applied on arrival)
      speedUp: 0,            // chaser (id "1") speed-up state: 0 / 1 / 2
      sliding: false,        // true while sliding away from a wrap edge (no steering)
      scatterCorner: scatterCorners[id], // { row, col } scatter-mode target
    };
  });
  game.entities = [player, ...ghosts];
  return ghosts;
}

// The tile containing a ghost's current center (mirrors playerCenterTile).
function ghostCenterTile(g) {
  return {
    row: tileOfY(truePosY(g)),
    col: tileOfX(truePosX(g)),
  };
}

// Place a ghost at the center of its scatter corner tile — the fallback
// for an unexpected screen-wrap state (applyWrap() returning null). Scatter
// corners sit one diagonal step outside the map, so clamp to the nearest
// in-grid tile before computing x/y.
function teleportGhostToCorner(g) {
  const t = scatterCorners[g.id] || { row: 0, col: 0 };
  const row = Math.min(Math.max(t.row, 0), view.GRID_ROWS - 1);
  const col = Math.min(Math.max(t.col, 0), view.GRID_COLS - 1);
  g.dir = { dr: 0, dc: 0 };
  g.sliding = false;
  g.pendingDir = null;
  g.x = col * CONFIG.NATIVE_TILE + CONFIG.NATIVE_TILE / 2;
  g.y = row * CONFIG.NATIVE_TILE + CONFIG.NATIVE_TILE / 2;
  g.accX = 0;
  g.accY = 0;
}

// Target tile for a ghost. In scatter mode every ghost targets its assigned
// scatter corner (and circles it once reached). In chase mode the four
// original personalities apply, keyed by ghost id:
//   id 1 Angler (Blinky): the player's exact tile — pure pursuit.
//   id 2 Lumen  (Inky):   take the tile 2 ahead of the player, form the
//                         vector from Angler's tile through it, and double
//                         it — the landing spot is the target. Falls back to
//                         the player's exact tile when Angler is in the
//                         house or absent.
//   id 3 Coral  (Pinky):  4 tiles ahead of the player's facing. Reproduces
//                         the original's up-facing bug: when the player
//                         faces up, the target is 4 tiles up AND 4 tiles
//                         left of the player.
//   id 4 Clove  (Clyde):  chase like Angler (player's exact tile) when 8
//                         tiles or more from the player (Euclidean); less
//                         than 8, flee to its scatter corner.
// Target tiles may be walls — steering picks the open direction that
// minimizes distance to the target.
function ghostTargetTile(g) {
  if (game.mode === "scatter") {
    // Elroy: while its speed-up is active, Angler keeps targeting the
    // player even during scatter (it still reverses on scatter
    // enter/exit like every other ghost).
    if (g.id === "1" && g.speedUp > 0) return playerCenterTile();
    return g.scatterCorner;
  }
  const t = playerCenterTile();
  const d = playerFacingDir();
  if (g.id === "1") return { row: t.row, col: t.col };
  if (g.id === "2") {
    const a = game.entities.find((e) => e.type === "ghost" && e.id === "1");
    if (!a || a.inHouse) return { row: t.row, col: t.col };
    const at = ghostCenterTile(a);
    // The tile 2 ahead of the player. Up-facing bug (shared with Coral):
    // 2 up AND 2 left.
    const p2 = d.dr === -1
      ? { row: t.row - 2, col: t.col - 2 }
      : { row: t.row + d.dr * 2, col: t.col + d.dc * 2 };
    // Vector from Angler through p2, doubled: target = 2 * p2 - angler.
    return { row: 2 * p2.row - at.row, col: 2 * p2.col - at.col };
  }
  if (g.id === "3") {
    if (d.dr === -1) {
      // Up-facing bug: 4 tiles up AND 4 tiles left.
      return { row: t.row - 4, col: t.col - 4 };
    }
    return { row: t.row + d.dr * 4, col: t.col + d.dc * 4 };
  }
  // id 4 Clove: far (>= 8 tiles, Euclidean) -> chase the player; close
  // (< 8) -> flee to the corner.
  if (euclideanTileDistance(t, { row: tileOfY(g.y), col: tileOfX(g.x) }) >= 8) {
    return { row: t.row, col: t.col };
  }
  return g.scatterCorner;
}

function tileDistance(a, b) {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
}

// Euclidean tile distance (used by Clove's proximity check and normal
// steering, pickGhostDir).
function euclideanTileDistance(a, b) {
  const dr = a.row - b.row;
  const dc = a.col - b.col;
  return Math.sqrt(dr * dr + dc * dc);
}

// Preference rank for equal-distance direction ties: up > left > down >
// right (dossier pathing rule 5). Lower rank wins.
function dirTieRank(d) {
  if (d.dr === -1 && d.dc === 0) return 0; // up
  if (d.dr === 0 && d.dc === -1) return 1; // left
  if (d.dr === 1 && d.dc === 0) return 2;  // down
  if (d.dr === 0 && d.dc === 1) return 3;  // right
  return 4;
}

// Deterministic PRNG for frightened wandering (dossier: a PRNG re-seeded
// with the same seed at each level start and each death, so frightened
// paths are reproducible). Reuses the mulberry32 generator defined below.
const FRIGHTENED_PRNG_SEED = 0x9e3779b9;
let frightenedRand = mulberry32(FRIGHTENED_PRNG_SEED);
function seedFrightenedPrng() {
  frightenedRand = mulberry32(FRIGHTENED_PRNG_SEED);
}

// Pick an open direction from a given tile, excluding the 180-degree
// reversal of the ghost's current direction. "Open" means `isFloor` or a
// tunnel exit only — house interior/door tiles are not options, so a free
// ghost never re-enters the house here (eyes use the BFS path instead).
// While frightened,
// the ghost picks a random open direction (random turns at every
// intersection). Otherwise it picks the direction that minimizes distance
// to its target tile (scatter corner or chase target). `testOffset` is the
// distance from the examined tile to the test tile in each exit direction:
// 2 for the at-tile pick (pickGhostDir), 1 for the look-ahead decision
// (decideGhostDirAhead, test tile one beyond the next tile).
// The red-zone UP ban is evaluated at the examined tile.
function pickGhostDirAtTile(g, row, col, testOffset) {
  const reverse = { dr: -g.dir.dr, dc: -g.dir.dc };
  const options = DIRS.filter(
    (d) =>
      (isFloor(row + d.dr, col + d.dc) ||
       isTunnelExit(row + d.dr, col + d.dc)) &&
      !(d.dr === reverse.dr && d.dc === reverse.dc) &&
      // Red zone: UP is banned in scatter/chase (non-frightened only).
      !( !g.frightened && isInRedZone(row, col) && d.dr === -1 && d.dc === 0 )
  );
  if (options.length === 0) return { dr: 0, dc: 0 };

  // Frightened: deterministic PRNG picks a starting direction; if it is
  // wall-blocked or the reverse, try the remaining directions in the fixed
  // order UP, LEFT, DOWN, RIGHT (dossier: PRNG re-seeded per level/death).
  if (g.frightened) {
    const start = Math.floor(frightenedRand() * FRIGHTENED_FALLBACK.length);
    const order = [
      FRIGHTENED_FALLBACK[start],
      ...FRIGHTENED_FALLBACK.filter((_, i) => i !== start),
    ];
    for (const d of order) {
      if (options.some((o) => o.dr === d.dr && o.dc === d.dc)) {
        return { dr: d.dr, dc: d.dc };
      }
    }
    // options is non-empty here, so the loop above always returns; this is
    // a defensive fallback.
    const d = options[0];
    return { dr: d.dr, dc: d.dc };
  }

  const target = ghostTargetTile(g);
  // Score each exit by the test tile `testOffset` tiles beyond the
  // examined tile (row + testOffset*dr, col + testOffset*dc).
  let best = options[0];
  let bestDist = euclideanTileDistance(
    { row: row + testOffset * best.dr, col: col + testOffset * best.dc },
    target
  );
  for (let i = 1; i < options.length; i++) {
    const dist = euclideanTileDistance(
      { row: row + testOffset * options[i].dr, col: col + testOffset * options[i].dc },
      target
    );
    // Pick the strictly closer option; on an equal distance, break the
    // tie by fixed preference up > left > down > right.
    if (
      dist < bestDist ||
      (dist === bestDist && dirTieRank(options[i]) < dirTieRank(best))
    ) {
      best = options[i];
      bestDist = dist;
    }
  }
  return { dr: best.dr, dc: best.dc };
}

// At-tile pick: exits from the tile the ghost is currently on, test tile
// two tiles beyond it. Used only for stopped ghosts and the house-exit
// fallback (updateGhost); normal free-ghost steering uses the look-ahead
// decision below.
function pickGhostDir(g) {
  return pickGhostDirAtTile(g, tileOfY(g.y), tileOfX(g.x), 2);
}

// Look-ahead decision (dossier): on entering a tile, look ahead to the
// next tile along the current direction and decide which way to go when
// the ghost arrives there. Examines the next tile's exits (walls and the
// reverse discarded, red-zone UP ban at the next tile), scores the test
// tile ONE TILE BEYOND the next tile in each exit direction, and returns
// the chosen direction — or null when the next tile is off-grid (wrap)
// or a wall (sliding), in which case the decision is deferred to the
// wrapped / floor tile. Target and frightened state are sampled now, at
// decision time. The caller stores the result in g.pendingDir and applies
// it on arrival at the next tile.
function decideGhostDirAhead(g) {
  const row = tileOfY(g.y);
  const col = tileOfX(g.x);
  const nextRow = row + g.dir.dr;
  const nextCol = col + g.dir.dc;
  if (
    nextRow < 0 || nextRow >= view.GRID_ROWS ||
    nextCol < 0 || nextCol >= view.GRID_COLS
  ) {
    return null;
  }
  if (!isGhostFloor(nextRow, nextCol) && !isTunnelExit(nextRow, nextCol)) {
    return null;
  }
  return pickGhostDirAtTile(g, nextRow, nextCol, 1);
}

// The most-preferred ghost still waiting in the house for a dot-counter /
// no-dot release (null if none). Preference: Coral > Lumen > Clove.
function houseGhostToRelease() {
  for (const id of HOUSE_RELEASE_ORDER) {
    const g = game.entities.find((e) => e.type === "ghost" && e.id === id);
    if (g && g.inHouse && g.awaitingRelease) return g;
  }
  return null;
}

// Release a house ghost: it stops waiting and begins moving toward the door
// on the next step.
function releaseHouseGhost(g) {
  g.awaitingRelease = false;
}

// The per-level personal dot limit for a house ghost (dossier §5).
function personalDotLimit(id) {
  const band = CONFIG.HOUSE_DOT_LIMITS.find(
    (b) => game.level >= b.min && game.level <= b.max);
  return id === "3" ? band.coral : id === "2" ? band.lumen : band.clove;
}

// Advance the dot counters: the most-preferred ghost in the house exits when
// the active counter reaches its limit. Personal mode resets the counter per
// ghost; global mode (post-death) uses one cumulative counter (Coral 7 /
// Lumen 17 / Clove 32) that deactivates — resuming personal limits — when
// Clove is released at 32. If Clove already left, the counter keeps counting
// (it only ever checks 7 / 17 / 32).
function updateHouseDotCounter() {
  const g = houseGhostToRelease();
  if (!g) return;
  if (houseReleaseMode === "personal") {
    if (houseDotCounter >= personalDotLimit(g.id)) {
      releaseHouseGhost(g);
      houseDotCounter = 0;
    }
  } else { // global (post-death)
    const limit = CONFIG.HOUSE_GLOBAL_DOT_LIMITS[
      g.id === "3" ? "coral" : g.id === "2" ? "lumen" : "clove"];
    if (houseDotCounter >= limit) {
      releaseHouseGhost(g);
      if (g.id === "4") {
        // Clove out at 32: the global counter deactivates and personal dot
        // limits resume (dossier §5).
        houseReleaseMode = "personal";
        houseDotCounter = 0;
      }
      // Coral / Lumen: the global counter keeps counting toward the next
      // threshold (17 / 32) — no reset.
    }
  }
}

// Advance the whole ghost-house release system each step: the dot counters,
// then the no-dot safety timer (force-egresses the most-preferred house ghost
// when no dots have been eaten for its limit, then resets to 0).
function updateHouseRelease(step) {
  updateHouseDotCounter();
  noDotTimer += step;
  const noDotLimit =
    game.level >= 5 ? CONFIG.HOUSE_NO_DOT_TIME_L5 : CONFIG.HOUSE_NO_DOT_TIME;
  if (noDotTimer >= noDotLimit) {
    const g = houseGhostToRelease();
    if (g) {
      releaseHouseGhost(g);
      // Personal mode only: the next ghost's dot count starts from 0,
      // as on a dot-counter release. Global mode keeps counting
      // toward the next threshold (17 / 32).
      if (houseReleaseMode === "personal") houseDotCounter = 0;
    }
    noDotTimer = 0;
  }
}

// Reset the house release system at a level start ("personal") or after a
// death ("global").
function resetHouseRelease(mode) {
  houseReleaseMode = mode;
  houseDotCounter = 0;
  noDotTimer = 0;
}

// Same tile-to-tile movement as the player: advance along dir, wrap through
// border gaps, and on arriving at a tile center commit to a new direction.
// Ghosts in the house wait at their slot until released (dot-counter / no-dot
// timer / eyes return), then move up through the door; once clear of the
// house tiles they become normal free ghosts (mode targeting applies from
// that point on).
// Direction for a house ghost that has been released: horizontal toward the
// door column while off it, then straight up through the door.
function houseExitDir(g) {
  const colCenter = ghostHouse.door.colCenter;
  const col = tileOfX(g.x);
  if (col !== colCenter) {
    return { dr: 0, dc: colCenter > col ? 1 : -1 };
  }
  return { dr: -1, dc: 0 };
}

function updateGhost(g, step) {
  // Eyes: the eaten ghost's eyes path back to the house at constant 15 tiles/s
  // (the house-side hook is ghostEyesArrived()).
  if (g.state === "eyes") {
    updateEyes(g, step);
    return;
  }

  // Waiting in the house: hold at the slot center until released.
  // (The bobbing render offset is the visual pass's job — the state is
  // exposed via g.inHouse.)
  if (g.inHouse) {
    if (g.awaitingRelease) {
      // Held by the dot-counter / no-dot-timer release system
      // (updateHouseRelease clears awaitingRelease to let the exit start).
      return;
    }
    g.dir = houseExitDir(g); // released: head to the door column, then up through the door
  }

  const speed = getGhostSpeed(g);
  const pxPerFrame = speed * 8 / 60;

  // If stopped, start moving in a behavior-chosen open direction.
  if (g.dir.dr === 0 && g.dir.dc === 0) {
    g.dir = g.inHouse ? houseExitDir(g) : pickGhostDir(g);
    if (g.dir.dr === 0 && g.dir.dc === 0) {
      return;
    }
  }

  // Advance along the current direction. The accumulator is a positive
  // distance in the direction of motion; the direction is applied only
  // when stepping x/y in the tile-arrival loop below.
  if (g.dir.dc !== 0) g.accX += pxPerFrame;
  if (g.dir.dr !== 0) g.accY += pxPerFrame;
  // Tile arrival: the entity has reached (or passed) the next tile center.
  // The accumulator is in native pixels; one tile = NATIVE_TILE (8) px.
  while (g.accX >= CONFIG.NATIVE_TILE || g.accY >= CONFIG.NATIVE_TILE) {
    const stepX = Math.floor(g.accX / CONFIG.NATIVE_TILE) * CONFIG.NATIVE_TILE;
    const stepY = Math.floor(g.accY / CONFIG.NATIVE_TILE) * CONFIG.NATIVE_TILE;
    g.x += stepX * g.dir.dc;
    g.y += stepY * g.dir.dr;
    g.accX -= stepX;
    g.accY -= stepY;

    // Stepped off the grid on a tunnel line: wrap to the opposite side.
    const [wr, wc] = applyWrap(tileOfY(g.y), tileOfX(g.x), g);
    if (wr === null) {
      // Unexpected wrap state: place the ghost at its scatter corner.
      teleportGhostToCorner(g);
      return;
    }
    g.y = wr * CONFIG.NATIVE_TILE + CONFIG.NATIVE_TILE / 2;
    g.x = wc * CONFIG.NATIVE_TILE + CONFIG.NATIVE_TILE / 2;

    // Arrived at a new tile.
    if (g.sliding) {
      // Slide: keep the current direction, no re-pick — until a
      // non-wall tile is reached.
      g.pendingDir = null; // discard any stale look-ahead decision
      if (isGhostFloor(tileOfY(g.y), tileOfX(g.x))) g.sliding = false;
    } else if (g.inHouse) {
      g.pendingDir = null; // house exit path decides at-tile, not look-ahead
      if (isHouseTile(tileOfY(g.y), tileOfX(g.x)) ||
          grid[tileOfY(g.y)][tileOfX(g.x)] === "door") {
        // Still on a house or door tile: route to the door column, then
        // up through the door. The forced left turn happens only once
        // the ghost reaches the row above the door — the door tile's
        // side neighbours are door tiles, so a left turn there would be
        // immediately overridden by pickGhostDir.
        g.dir = houseExitDir(g);
      } else {
        // Clear of the house: a normal free ghost from here on.
        g.inHouse = false;
        if (g.id === "4" && elroySuspended) {
          // Elroy resumes once Clove has left the house (dossier G5).
          elroySuspended = false;
          updateChaserSpeedUp();
        }
        // Exit side: always left after clearing the house.
        const side = { dr: 0, dc: -1 }; // left
        if (isGhostFloor(tileOfY(g.y) + side.dr, tileOfX(g.x) + side.dc)) {
          g.dir = side;
        } else {
          g.dir = pickGhostDir(g); // the side is walled off — fall back
        }
      }
    } else {
      // Look-ahead steering: the decision for this tile was made when the
      // ghost entered the previous tile (decideGhostDirAhead), sampled
      // then; apply it now, then decide ahead for the next tile along the
      // (possibly new) direction.
      if (g.pendingReverse) {
        // B6 (G20): staggered mode-change reversal — the ghost obeys the
        // 180-degree reversal now that it has entered this tile, heading
        // straight back the way it came (the tile behind is always open,
        // since the ghost just came from it). Any pending look-ahead
        // decision is discarded.
        g.dir = { dr: -g.dir.dr, dc: -g.dir.dc };
        g.pendingReverse = false;
        g.pendingDir = decideGhostDirAhead(g);
      } else if (g.pendingDir !== null) {
        const decided = g.pendingDir;
        g.pendingDir = null;
        g.dir = decided;
        if (g.dir.dr !== 0 || g.dir.dc !== 0) {
          g.pendingDir = decideGhostDirAhead(g);
        }
      } else {
        // No pending decision (start, house exit, or sliding): decide
        // ahead for the next tile along the current direction.
        g.pendingDir = decideGhostDirAhead(g);
      }
    }
    if (g.dir.dr === 0 && g.dir.dc === 0) {
      g.accX = 0;
      g.accY = 0;
      break;
    }
  }
}

// Eyes movement: the eyes walk the FULL path back to the house at constant
// 15 tiles/s (the speed hook in getGhostSpeed() resolves it) — no teleport.
// Outside, they BFS toward the house door tile (pickEyesDir); on the door
// tile they go straight down into the interior; inside, straight down to
// the spawn row, then left/right to the spawn column, then the final
// fractional step to the exact spawn (Coral/Lumen/Clove spawn 4 native px
// left of their tile center; a spawn that IS a tile center needs no final
// step). Everything is derived from ghostHouse (door, interior, starts) —
// no hardcoded rows. At the exact spawn, ghostEyesArrived() flips the eyes
// back to a normal ghost already in place.
function updateEyes(g, step) {
  const speed = getGhostSpeed(g);
  const pxPerFrame = speed * 8 / 60;

  // The eyes' destination: the ghost's own house start; Angler (id 1)
  // respawns at Coral's spot (exits immediately, not via the dot counter).
  const start = ghostHouse.starts[g.id === "1" ? "3" : g.id];
  const spawnRow = Math.floor(start.y / CONFIG.NATIVE_TILE);
  const spawnCol = Math.floor(start.x / CONFIG.NATIVE_TILE);

  // Reached the exact spawn: the eyes walked here — no teleport needed.
  if (g.x === start.x && g.y === start.y) {
    ghostEyesArrived(g);
    return;
  }

  // Final fractional step: the eyes are on the spawn tile (full tile steps
  // land on tile centers, so they are at the spawn tile's center) but the
  // spawn is off-center. Move exactly the remaining distance; at low speeds
  // this may take more than one frame.
  const r = tileOfY(g.y);
  const c = tileOfX(g.x);
  if (r === spawnRow && c === spawnCol) {
    const dx = start.x - g.x;
    const dy = start.y - g.y;
    const dist = Math.abs(dx) + Math.abs(dy); // the spawn is axis-aligned
    if (dist === 0) {
      ghostEyesArrived(g);
      return;
    }
    g.dir = {
      dr: dy === 0 ? 0 : dy > 0 ? 1 : -1,
      dc: dx === 0 ? 0 : dx > 0 ? 1 : -1,
    };
    const move = Math.min(pxPerFrame, dist);
    g.x += move * g.dir.dc;
    g.y += move * g.dir.dr;
    if (g.x === start.x && g.y === start.y) ghostEyesArrived(g);
    return;
  }

  if (g.dir.dr === 0 && g.dir.dc === 0) g.dir = pickEyesDir(g);

  // Advance along the current direction. The accumulator is a positive
  // distance in the direction of motion; the direction is applied only
  // when stepping x/y in the tile-arrival loop below.
  if (g.dir.dc !== 0) g.accX += pxPerFrame;
  if (g.dir.dr !== 0) g.accY += pxPerFrame;
  // Tile arrival: the entity has reached (or passed) the next tile center.
  // The accumulator is in native pixels; one tile = NATIVE_TILE (8) px.
  while (g.accX >= CONFIG.NATIVE_TILE || g.accY >= CONFIG.NATIVE_TILE) {
    const stepX = Math.floor(g.accX / CONFIG.NATIVE_TILE) * CONFIG.NATIVE_TILE;
    const stepY = Math.floor(g.accY / CONFIG.NATIVE_TILE) * CONFIG.NATIVE_TILE;
    g.x += stepX * g.dir.dc;
    g.y += stepY * g.dir.dr;
    g.accX -= stepX;
    g.accY -= stepY;

    // The eyes use no screen-wrap logic: they path straight home, and
    // isGhostFloor() is false off the grid, so they can never wrap.

    g.dir = pickEyesDir(g);
    if (g.dir.dr === 0 && g.dir.dc === 0) {
      g.accX = 0;
      g.accY = 0;
      break;
    }
  }

  // RD5/RD6: record this frame's position in the fading trail, in NATIVE
  // coords (not canvas px). Pushed here on the sim side (end of update,
  // after movement) so render no longer mutates sim state; storing native
  // means drawGhostEyes converts each point via nativeToCanvasX/Y at draw
  // time, so the trail stays correct after a canvas resize. Runs only on
  // moving frames — every "arrived" path above returns early, so no point
  // is recorded on the arrival frame (matching the old render-time push,
  // which stopped being called once the ghost left the eyes state).
  if (!g.trail) g.trail = [];
  g.trail.push({ x: g.x, y: truePosY(g) });
  if (g.trail.length > 26) g.trail.shift();
}

// BFS over ghost-passable tiles (floor + house; walls impassable) from
// (sr,sc) to (tr,tc). Returns the first step's direction {dr,dc}, or null
// when the target is unreachable. The grid is small (<=27x29), so running
// this at every tile center is trivially cheap.
function bfsFirstStep(sr, sc, tr, tc) {
  if (sr === tr && sc === tc) return null;
  const R = view.GRID_ROWS;
  const C = view.GRID_COLS;
  const start = sr * C + sc;
  const target = tr * C + tc;
  const prev = new Map([[start, -1]]);
  const queue = [start];
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    const cr = Math.floor(cur / C);
    const cc = cur % C;
    for (const d of DIRS) {
      const nr = cr + d.dr;
      const nc = cc + d.dc;
      if (nr < 0 || nr >= R || nc < 0 || nc >= C) continue;
      if (grid[nr][nc] === "wall") continue;
      const ni = nr * C + nc;
      if (prev.has(ni)) continue;
      prev.set(ni, cur);
      if (ni === target) {
        // Walk the parent chain back to the first step from the start.
        let node = ni;
        while (prev.get(node) !== start) node = prev.get(node);
        return { dr: Math.floor(node / C) - sr, dc: (node % C) - sc };
      }
      queue.push(ni);
    }
  }
  return null;
}

// Direction for the eyes, derived entirely from ghostHouse (no hardcoded
// rows/cols):
//   interior tile: straight down to the spawn row, then left/right to the
//     spawn column (the final fractional step to the exact spawn px is
//     handled in updateEyes);
//   door tile: straight down into the interior;
//   outside: the first step of a BFS path over ghost-passable tiles to the
//     door tile nearest the eyes' column. Falls back to the old greedy
//     (minimum-distance open direction) choice if BFS finds no path, so
//     the eyes never get stuck without a direction.
function pickEyesDir(g) {
  const r = tileOfY(g.y);
  const c = tileOfX(g.x);

  // The eyes' destination: the ghost's own house start; Angler (id 1)
  // respawns at Coral's spot.
  const start = ghostHouse.starts[g.id === "1" ? "3" : g.id];
  const spawnRow = Math.floor(start.y / CONFIG.NATIVE_TILE);
  const spawnCol = Math.floor(start.x / CONFIG.NATIVE_TILE);

  // Interior: down to the spawn row, then across to the spawn column.
  if (isHouseTile(r, c)) {
    if (r < spawnRow) return { dr: 1, dc: 0 };
    if (r === spawnRow) {
      if (c < spawnCol) return { dr: 0, dc: 1 };
      if (c > spawnCol) return { dr: 0, dc: -1 };
      return { dr: 0, dc: 0 }; // on the spawn tile; the fractional step
    }
    return { dr: -1, dc: 0 }; // defensive: below the spawn row
  }
  // Door tile: straight down into the interior.
  if (isDoorTile(r, c)) return { dr: 1, dc: 0 };

  // Outside: BFS to the door tile nearest the eyes' column.
  const colCenter = ghostHouse.door.colCenter;
  const doorCol = c < colCenter ? ghostHouse.door.minCol : ghostHouse.door.maxCol;
  const target = { row: ghostHouse.door.row, col: doorCol };
  const step = bfsFirstStep(r, c, target.row, target.col);
  if (step) return step;
  const options = DIRS.filter((d) => isGhostFloor(r + d.dr, c + d.dc));
  if (options.length === 0) return { dr: 0, dc: 0 };
  let best = options[0];
  let bestDist = tileDistance({ row: r + best.dr, col: c + best.dc }, target);
  for (let i = 1; i < options.length; i++) {
    const dist = tileDistance(
      { row: r + options[i].dr, col: c + options[i].dc },
      target
    );
    // Pick the strictly closer option; on an equal distance, break the
    // tie by the same preference as pickGhostDir (up > left > down >
    // right) instead of raw DIRS order.
    if (
      dist < bestDist ||
      (dist === bestDist && dirTieRank(options[i]) < dirTieRank(best))
    ) {
      best = options[i];
      bestDist = dist;
    }
  }
  return { dr: best.dr, dc: best.dc };
}

// House-side hook for the eyes flow: the eyes have walked to the exact
// spawn — no teleport. The ghost becomes normal (un-frightened) and is in
// the house, and exits at once on the next step (walks out through the
// door) — NOT re-queued for the dot counter / no-dot timer, which apply
// only at level start and after a death, like the original. Angler (id 1)
// respawns at Coral's slot; ids 2-4 at their own slots.
function ghostEyesArrived(g) {
  audioStopSiren();
  // The eyes already walked here: the position is correct, no reassignment.
  g.dir = { dr: 0, dc: 0 };
  g.trail = []; // render-only: the trail does not survive the return
  g.accX = 0;
  g.accY = 0;
  setGhostState(g, "normal");
  g.inHouse = true;
  // Exits at once (not via the dot counter / no-dot timer) — every id,
  // like the original's eaten ghosts.
  g.awaitingRelease = false;
  g.pendingReverse = false;     // B6 (G20): no stale reversal into the new life
  g.pendingDir = null;         // no stale look-ahead decision into the new life
}


// frightened

// Frightened duration (seconds) for a level; 0 for L19+.
function frightenedDuration(level) {
  const t = CONFIG.FRIGHTENED_DURATIONS;
  return level <= t.length ? t[level - 1] : 0;
}

// Power pellet: frighten every ghost (except eyes) and start the frightened
// timer. When the level's duration is 0, there is no frightened state, but
// the reversal is still staggered via pendingReverse (obeyed on next tile
// entry, like the dur > 0 path), not an immediate flip.
function activateFrightened() {
  ghostChain = 0;
  const dur = frightenedDuration(game.level);
  const ghosts = game.entities.filter(
    (e) => e.type === "ghost" && e.state !== "eyes"
  );
  if (dur <= 0) {
    frightenedTimer = 0;
    for (const g of ghosts) {
      setGhostState(g, "normal");
      if (!g.inHouse && (g.dir.dr !== 0 || g.dir.dc !== 0)) {
        g.pendingReverse = true;
        g.pendingDir = null; // forced reversal discards the pending decision
      }
    }
    return;
  }
  frightenedTimer = dur;
  audioStartFrightenedLoop();
  for (const g of ghosts) {
    setGhostState(g, "frightened");
    // B5 (G8) + B6 (G20): force a 180-degree reversal on every energizer,
    // including a second one while already frightened. The reversal is
    // STAGGERED: the ghost obeys it only when it enters its next tile
    // (consumed in updateGhost). No reversal on frightened->normal
    // (handled in updateFrightened). In-house ghosts are excluded (the
    // reversal applies to maze ghosts, not the pen).
    if (
      !g.inHouse &&
      (g.dir.dr !== 0 || g.dir.dc !== 0)
    ) {
      g.pendingReverse = true;
      g.pendingDir = null; // forced reversal discards the pending decision
    }
  }
}

// Tick down the frightened timer; when it expires, clear frightened on
// all ghosts and reset the eating chain.
function updateFrightened(step) {
  if (frightenedTimer > 0) {
    frightenedTimer -= step;
    if (frightenedTimer <= 0) {
      frightenedTimer = 0;
      audioStopFrightenedLoop();
      ghostChain = 0;
      for (const g of game.entities) {
        if (g.type === "ghost" && g.state === "frightened") {
          setGhostState(g, "normal");
        }
      }
    }
  }
}
// Blinking helpers (toggle every 14 frames).
function frightenedBlinking() {
  if (frightenedTimer <= 0) return false;
  const n = flashesForLevel(game.level);
  if (n <= 0) return false;
  const half = CONFIG.FRIGHTENED_FLASH_HALF_FRAMES / 60;
  const window = half * 2 * n;
  if (frightenedTimer > window) return false;
  const phase = Math.floor((window - frightenedTimer) / half);
  return phase % 2 === 0; // white on even phases
}
