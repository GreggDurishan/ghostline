// Speed band index for a level: 0 = L1, 1 = L2–4, 2 = L5–20, 3 = L21+.
function speedBand(level) {
  if (level <= 1) return 0;
  if (level <= 4) return 1;
  if (level <= 20) return 2;
  return 3;
}

// Look up a base speed from CONFIG.SPEEDS by name for the current level.
function baseSpeed(name) {
  return CONFIG.SPEEDS[name][speedBand(game.level)];
}

// A base speed scaled by the current map mode factor, or by the gamespeed
// slider override (gameSpeedScale) when the user has set one.
function scaledSpeed(name) {
  return baseSpeed(name) * (gameSpeedScale !== null ? gameSpeedScale : (MAP_MODE_FACTOR[game.mapMode] || 1));
}

function getPlayerSpeed() {
  // While ghosts are frightened (frightenedTimer > 0), use the frightened
  // player-speed band (L1-4 speed-up; L5+ unchanged).
  return scaledSpeed(frightenedTimer > 0 ? "playerFrightened" : "player");
}

/* Pixel-level cornering (player only; ghosts stay center-only).
 *
 * The original Pac-Man does not snap to the tile center when turning.
 * Instead the player begins curving a few pixels BEFORE the center,
 * travels a short 45° diagonal at double speed, and settles into the
 * new direction a few pixels AFTER the center. The exact offsets are
 * mirrored per entry side (dossier §9):
 *   - entering from the LEFT or TOP:  3 px pre-turn, 4 px post-turn
 *   - entering from the RIGHT or BOTTOM: 4 px pre-turn, 3 px post-turn
 * During the first min(turnDist, post) frames the player moves 1 px in
 * the old direction for every 1 px in the new direction (45°, double
 * speed), then 1 px only in whichever direction still has distance to
 * cover; the whole maneuver takes max(turnDist, post) frames, where
 * turnDist is the actual starting distance to the turn center.
 */

// Pre-turn pixel offset for a given old (entry) direction: 3 when entering
// from the left (moving right) or top (moving down), 4 when entering from
// the right (moving left) or bottom (moving up).
function cornerPre(oldDir) {
  return (oldDir.dr + oldDir.dc > 0) ? 3 : 4;
}

// Post-turn pixel offset: 4 when entering from the left/top, 3 from the
// right/bottom.
function cornerPost(oldDir) {
  return (oldDir.dr + oldDir.dc > 0) ? 4 : 3;
}

// Begin a cornering turn. `steer` is the new direction, `nextRow`/`nextCol`
// is the tile whose center is the turn point. The turn starts immediately
// (the caller has already verified the player is within the pre-turn window
// and that `steer` is open from the next tile).
function startCornerTurn(p, steer, nextRow, nextCol) {
  p.turning = true;
  p.turnOldDir = { dr: p.dir.dr, dc: p.dir.dc };
  p.turnNewDir = { dr: steer.dr, dc: steer.dc };
  p.turnFrame = 0;
  p.turnPost = cornerPost(p.dir);
  p.turnCenterRow = nextRow;
  p.turnCenterCol = nextCol;
  // The actual starting distance from the player to the turn center (native
  // px). The player's true position is p.x + p.accX * p.dir.dc (horizontal)
  // and p.y + p.accY * p.dir.dr (vertical); the turn center is at
  // (nextCol + 0.5) * 8 / (nextRow + 0.5) * 8. The player is always behind
  // the turn center in the direction of motion, so multiplying by the
  // direction component gives the positive distance. This distance is
  // <= turnPre (the player is within the pre-turn window); the turn lasts
  // max(turnDist, turnPost) frames, so a late entry (smaller turnDist)
  // shortens the turn by one frame per pixel of lateness.
  const Cx = (nextCol + 0.5) * 8;
  const Cy = (nextRow + 0.5) * 8;
  const X = truePosX(p);
  const Y = truePosY(p);
  // Rounded up to a whole pixel so the turn runs on integer px steps
  // (duration = max(turnDist, post) frames); ceil(d) <= turnPre, since
  // d <= turnPre and turnPre is an integer.
  p.turnDist = Math.ceil((p.dir.dc !== 0)
    ? (Cx - X) * p.dir.dc
    : (Cy - Y) * p.dir.dr);
  // inputBuffer is consumed by this turn. swipeBuffer is consumed
  // when this turn uses its direction; otherwise this center still
  // counts against its 5-center span, so decrement it (the tile-
  // arrival decrement is skipped while turning).
  inputBuffer = null;
  if (swipeBuffer && swipeBuffer.dr === steer.dr && swipeBuffer.dc === steer.dc) {
    swipeBuffer = null;
  } else if (swipeBuffer) {
    swipeBuffer.tilesLeft -= 1;
    if (swipeBuffer.tilesLeft <= 0) swipeBuffer = null;
  }
}

// Advance the cornering turn by one simulation frame and update the player's
// pixel position. The turn lasts max(turnDist, post) frames, where turnDist
// is the actual starting distance from the player to the turn center (a late
// entry makes it smaller). During the first min(turnDist, post) frames the
// player moves 1 px in BOTH the old and new directions (45° diagonal), and
// during the remaining |turnDist − post| frames it moves 1 px only in
// whichever direction still has distance to cover. When the turn completes,
// the player is settled `post` px past the center on the new direction's
// centerline, and `p.dir`/`p.x`/`p.y`/`p.accX`/`p.accY` are committed to the
// new direction.
function advanceCornerTurn(p) {
  p.turnFrame += 1;
  const d = p.turnDist;
  const post = p.turnPost;
  const total = Math.max(d, post);

  // Turn center in native px (tile center).
  const Cx = (p.turnCenterCol + 0.5) * 8;
  const Cy = (p.turnCenterRow + 0.5) * 8;
  // Unit step vectors in native px (1 native px per unit).
  const Ox = p.turnOldDir.dc, Oy = p.turnOldDir.dr;
  const Nx = p.turnNewDir.dc, Ny = p.turnNewDir.dr;

  // Distance covered in each direction after `turnFrame` frames.
  const oldDist = Math.min(p.turnFrame, d);
  const newDist = Math.min(p.turnFrame, post);
  const px = Cx - (d - oldDist) * Ox + newDist * Nx;
  const py = Cy - (d - oldDist) * Oy + newDist * Ny;
  // Store the EXACT position (acc = 0) so the uniform convention
  // trueX = x + accX * dir holds during the turn as well (the old
  // floor/fraction split made x + accX*dir wrong on left/up motion).
  p.x = px;
  p.y = py;
  p.accX = 0;
  p.accY = 0;

  if (p.turnFrame >= total) {
    // Turn complete: settle onto the new direction's centerline, `post` px
    // past the turn center.
    p.turning = false;
    p.dir = { dr: p.turnNewDir.dr, dc: p.turnNewDir.dc };
    // Cx/Cy are integer native px and post is an integer, so px2/py2 are
    // always whole pixels: assign directly, accumulator stays 0.
    p.x = Cx + post * Nx;
    p.y = Cy + post * Ny;
    p.accX = 0;
    p.accY = 0;
    p.turnOldDir = null;
    p.turnNewDir = null;
  }
}

// Ordered steering candidates for a frame: the newer of keyboard
// inputBuffer and swipeBuffer first (by `at`), then the other, then
// joystick candidates, then every held keyboard direction (most
// recently pressed first). Deduped. Sliding suppresses joystick/held
// intent (both buffers remain candidates).
//
// While moving, a held perpendicular direction (a turn off the current
// direction) outranks the straight continuation, whatever the press
// order — at an intersection offering both, the turn wins. Within each
// class (turn, straight) the most recently pressed direction wins, so
// opposite held turns resolve to the latest press. A reversal is only
// a candidate when it is the most recently pressed held direction:
// otherwise holding opposite directions would flip the player back and
// forth every frame, since each direction is the other's reversal.
// When stopped there is no current direction, so the order stays
// most-recent-first (buffer first).
function candidateDirs(p) {
  const list = [];
  const push = (d) => { if (d && !list.some((x) => x.dr === d.dr && x.dc === d.dc)) list.push(d); };
  // Most recent input wins between the two buffers (swipeBuffer.at
  // vs inputBuffer.at); then the other buffer.
  if (inputBuffer && swipeBuffer) {
    if (swipeBuffer.at > inputBuffer.at) {
      push(swipeBuffer); push(inputBuffer);
    } else {
      push(inputBuffer); push(swipeBuffer);
    }
  } else {
    push(inputBuffer); push(swipeBuffer);
  }
  if (!p.sliding) {
    for (const c of joystickCandidates(p.dir)) push(c);
    // Held keyboard directions, most recently pressed first.
    const held = heldDirs.slice().reverse().map((h) => h.dir);
    if (p.dir.dr === 0 && p.dir.dc === 0) {
      for (const d of held) push(d);
    } else {
      const isReversal = (d) => d.dr === -p.dir.dr && d.dc === -p.dir.dc;
      const isTurn = (d) => d.dr * p.dir.dr + d.dc * p.dir.dc === 0;
      const mostRecent = heldDirs.length ? heldDirs[heldDirs.length - 1].dir : null;
      if (mostRecent && isReversal(mostRecent)) push(mostRecent);
      for (const d of held) if (isTurn(d)) push(d);
      for (const d of held) if (!isReversal(d) && !isTurn(d)) push(d);
    }
  }
  return list;
}

function spawnPlayer() {
  // The 1-step input buffer does not survive a (re)spawn — this covers
  // death, level start, restart, and reset (all of which call spawnPlayer).
  inputBuffer = null;
  swipeBuffer = null;
  if (typeof endJoystick === "function") endJoystick(); // drop active joystick intent
  if (!playerStart) return; // no P tile: nothing to place (defensive; all shipped maps have one)
  playerMouth = 0.5; // a freshly-placed player starts half-open
  playerFacing = { dr: 0, dc: 1 }; // face right on (re)spawn
  const p = {
    type: "player",
    dir: { dr: 0, dc: 0 }, // committed movement direction
    pause: 0,              // seconds of eating-pause remaining
    x: playerStart.x,      // native px (integer)
    y: playerStart.y,      // native px (integer)
    accX: 0,               // fractional sub-pixel accumulator
    accY: 0,               // fractional sub-pixel accumulator
    sliding: false,        // true while sliding away from a wrap edge (no steering)
    // Pixel-level cornering state (player only; ghosts stay center-only).
    turning: false,        // true while the player is in a turn maneuver
    turnOldDir: null,      // direction before the turn
    turnNewDir: null,      // direction after the turn
    turnFrame: 0,          // current frame of the turn (0-indexed)
    turnPost: 0,           // post-turn pixels (4 or 3, based on entry side)
    turnCenterRow: 0,      // row of the turn center tile
    turnCenterCol: 0,      // col of the turn center tile
    turnDist: 0,           // actual starting distance to the turn center (px)
  };
  player = p;
  // PL5: only the `player` global is set here; spawnGhosts (always called
  // immediately after in startLevel / afterDeathPause / full reset) composes
  // game.entities = [player, ...ghosts].
}

// Reset the player to its start position — the fallback for an unexpected
// screen-wrap state (applyWrap() returning null).
function resetPlayerToStart(p) {
  if (!playerStart) return; // no P tile: keep current position (defensive)
  playerMouth = 0.5; // match spawnPlayer: half-open, facing right
  playerFacing = { dr: 0, dc: 1 };
  p.dir = { dr: 0, dc: 0 };
  p.sliding = false;
  p.turning = false;
  // PL4: clear the stale corner-turn sub-fields so a fresh start has no
  // leftover turn state (they are only read while p.turning is true).
  p.turnOldDir = null;
  p.turnNewDir = null;
  p.turnFrame = 0;
  p.turnPost = 0;
  p.turnCenterRow = 0;
  p.turnCenterCol = 0;
  p.turnDist = 0;
  p.pause = 0;
  p.x = playerStart.x;
  p.y = playerStart.y;
  p.accX = 0;
  p.accY = 0;
  inputBuffer = null;
  swipeBuffer = null;
}

// True position (native px): the committed tile center plus the sub-tile
// accumulator, SIGNED by the direction of motion. The accumulator is a
// non-negative distance in the direction of motion, so the true position
// is p.x + p.accX * p.dir.dc (horizontal) and p.y + p.accY * p.dir.dr
// (vertical); this only equals the unsigned p.x + p.accX when moving
// right/down. Shared by logic and render (global scope).
function truePosX(p) { return p.x + p.accX * (p.dir.dc || 0); }
function truePosY(p) { return p.y + p.accY * (p.dir.dr || 0); }

// The tile containing the player's current center. During a cornering turn
// the row/col/progress fields are stale (pre-turn values), so the tile is
// computed from the player's pixel position instead.
function playerCenterTile() {
  return {
    row: tileOfY(truePosY(player)),
    col: tileOfX(truePosX(player)),
  };
}

// Persisted facing for ahead-offset targeting: the live movement dir while
// moving, else the last non-zero direction (playerFacing), which survives a
// wall stop that zeroes player.dir.
function playerFacingDir() {
  if (player.dir.dr !== 0 || player.dir.dc !== 0) return player.dir;
  return playerFacing;
}

function updatePlayer(p, step) {
  // Eating pause: the player stops for 1 frame each time it crosses a dot's
  // center. Implemented as a movement pause, not a reduced speed.
  if (p.pause > 0) {
    p.pause -= step;
    if (p.pause < 0) p.pause = 0;
    return; // no movement this step; position is preserved
  }

  const speed = getPlayerSpeed();
  const pxPerFrame = speed * 8 / 60;
  // No steering of any kind while sliding away from a wrap edge
  // (candidateDirs suppresses held and joystick intent while sliding).

  // Standing still: try steering candidates in order (newer of
  // inputBuffer/swipeBuffer first, then the other, then joystick
  // candidates, then held direction); start in the first that is open
  // from the current tile (a tunnel exit counts as open); otherwise
  // stay at the tile center.
  let started = false; // just started moving from a stop this frame
  if (p.dir.dr === 0 && p.dir.dc === 0) {
    const tr = tileOfY(p.y);
    const tc = tileOfX(p.x);
    for (const cand of candidateDirs(p)) {
      if (isFloor(tr + cand.dr, tc + cand.dc) ||
          isTunnelExit(tr + cand.dr, tc + cand.dc)) {
        p.dir = { dr: cand.dr, dc: cand.dc };
        if (inputBuffer && inputBuffer.dr === cand.dr && inputBuffer.dc === cand.dc) inputBuffer = null;
        if (swipeBuffer && swipeBuffer.dr === cand.dr && swipeBuffer.dc === cand.dc) swipeBuffer = null;
        started = true;
        break;
      }
    }
    if (!started) return;
  }

  // Reversal: if any steering candidate is exactly opposite the current
  // one, reverse immediately from the current position (position is
  // preserved). Not allowed while in a cornering turn (the turn is a
  // fixed maneuver), while sliding away from a wrap edge, or in the
  // same frame the player just started from a stop.
  let reversal = (!started && !p.turning && !p.sliding)
    ? candidateDirs(p).find((cand) => cand.dr === -p.dir.dr && cand.dc === -p.dir.dc)
    : null;
  if (reversal) {
    // Recency gate: a reversal from a stale buffer must not outrank a
    // newer held press, and a held reversal must not outrank a newer
    // buffer intent. A live joystick reversal is always current, so
    // it always qualifies. (Held reversals are already gated in
    // candidateDirs to the most recent held direction.)
    const isLiveJoystick = joystick && joystickCandidates(p.dir).some(
      (cand) => cand.dr === reversal.dr && cand.dc === reversal.dc);
    if (!isLiveJoystick) {
      const bufferMatch = (inputBuffer && inputBuffer.dr === reversal.dr && inputBuffer.dc === reversal.dc)
        ? inputBuffer
        : (swipeBuffer && swipeBuffer.dr === reversal.dr && swipeBuffer.dc === reversal.dc ? swipeBuffer : null);
      const mostRecentHeld = heldDirs.length ? heldDirs[heldDirs.length - 1] : null;
      const newestBufferAt = Math.max(
        inputBuffer ? inputBuffer.at : -Infinity,
        swipeBuffer ? swipeBuffer.at : -Infinity);
      if (bufferMatch && mostRecentHeld && mostRecentHeld.at > bufferMatch.at) reversal = null;
      else if (!bufferMatch && mostRecentHeld && newestBufferAt > mostRecentHeld.at) reversal = null;
    }
  }
  if (reversal) {
    // The reversal consumes any buffer holding its direction, so a
    // consumed swipe cannot later become a perpendicular candidate
    // within its remaining span.
    if (inputBuffer && inputBuffer.dr === reversal.dr && inputBuffer.dc === reversal.dc) inputBuffer = null;
    if (swipeBuffer && swipeBuffer.dr === reversal.dr && swipeBuffer.dc === reversal.dc) swipeBuffer = null;
    // Reverse: re-base to the next center so the true position is
    // preserved (no snap), then flip the direction. The accumulator is a
    // positive distance in the direction of motion, so moving the center
    // one tile ahead and inverting the accumulator keeps
    // trueX = x + accX * dir at the same pixel.
    if (p.dir.dc !== 0) { p.x += 8 * p.dir.dc; p.accX = 8 - p.accX; }
    else if (p.dir.dr !== 0) { p.y += 8 * p.dir.dr; p.accY = 8 - p.accY; }
    p.dir = { dr: -p.dir.dr, dc: -p.dir.dc };
  }

  // If in a cornering turn, advance the turn by one frame and return. The
  // turn handles its own pixel position; the tile-arrival loop below is
  // skipped for this frame.
  if (p.turning) {
    advanceCornerTurn(p);
    return;
  }

  // Wall stop: if the tile the player is heading toward is a wall (and not
  // a tunnel exit), stop dead at the current tile center (p.x/p.y) — the
  // last valid place a ghost can catch the player. Checked BEFORE the
  // accumulator grows so the player never over-travels into the wall tile
  // (which would cause a visible snap-back when the accumulator is zeroed)
  // and x/y is never advanced (which would put the player inside the wall
  // tile). Not applied while sliding away from a wrap edge (the slide keeps
  // going until a non-wall tile is reached). Skipped when a perpendicular
  // cornering turn would start (the turn curves the player away from the
  // wall; the turn-start block below handles it).
  if (!p.sliding && (p.dir.dr !== 0 || p.dir.dc !== 0)) {
    const nextRow = tileOfY(p.y) + p.dir.dr;
    const nextCol = tileOfX(p.x) + p.dir.dc;
    // First perpendicular candidate open from the next tile centre. The
    // next tile itself must be floor or a tunnel exit — a corner turn
    // cannot start toward a wall tile.
    const steer = candidateDirs(p).find((cand) =>
      cand.dr !== p.dir.dr && cand.dc !== p.dir.dc &&
      (isFloor(nextRow, nextCol) || isTunnelExit(nextRow, nextCol)) &&
      (isFloor(nextRow + cand.dr, nextCol + cand.dc) ||
       isTunnelExit(nextRow + cand.dr, nextCol + cand.dc)));
    const acc = p.dir.dc !== 0 ? p.accX : p.accY;
    const pre = cornerPre(p.dir);
    const turnStart = CONFIG.NATIVE_TILE - pre;
    const turnWouldStart = steer && acc >= turnStart && acc < CONFIG.NATIVE_TILE;
    if (!turnWouldStart) {
      const nr = tileOfY(p.y) + p.dir.dr;
      const nc = tileOfX(p.x) + p.dir.dc;
      if (!isFloor(nr, nc) && !isTunnelExit(nr, nc)) {
        p.dir = { dr: 0, dc: 0 };
        p.accX = 0;
        p.accY = 0;
        p.turning = false;
        return;
      }
    }
  }

  // Advance along the current direction. The accumulator is a positive
  // distance in the direction of motion; the direction is applied only
  // when stepping x/y in the tile-arrival loop below.
  if (p.dir.dc !== 0) p.accX += pxPerFrame;
  if (p.dir.dr !== 0) p.accY += pxPerFrame;

  // Pixel-level cornering (player only): if a perpendicular candidate is
  // pending (newer of inputBuffer/swipeBuffer first, then joystick, then held) and
  // the player is within the pre-turn window — a few pixels before the
  // next tile center — and the new direction is open from that center,
  // begin the cornering turn.
  const acc = p.dir.dc !== 0 ? p.accX : p.accY;
  if (!p.sliding && acc < CONFIG.NATIVE_TILE) {
    const pre = cornerPre(p.dir);
    const turnStart = CONFIG.NATIVE_TILE - pre;
    if (acc >= turnStart) {
      const nextRow = tileOfY(p.y) + p.dir.dr;
      const nextCol = tileOfX(p.x) + p.dir.dc;
      const steer = candidateDirs(p).find((cand) =>
        cand.dr !== p.dir.dr && cand.dc !== p.dir.dc &&
        (isFloor(nextRow, nextCol) || isTunnelExit(nextRow, nextCol)) &&
        (isFloor(nextRow + cand.dr, nextCol + cand.dc) ||
         isTunnelExit(nextRow + cand.dr, nextCol + cand.dc)));
      if (steer) {
        startCornerTurn(p, steer, nextRow, nextCol);
        return;
      }
    }
  }

  // Tile arrival: truePos has reached (or passed) the next tile center
  // ahead of the committed position p.x/p.y — not a fixed NATIVE_TILE
  // from it. At the half-tile spawn p.x is a tile boundary, so the
  // adjacent center is 4 px ahead, not 8; after a corner turn the
  // settled position is `post` px past a center, so the next center
  // is NATIVE_TILE - post px ahead. Committing only to that center
  // preserves the offset (no snap-back). The accumulator becomes the
  // overshoot past the new center.
  // (The wall stop is handled by the early check above — the player stops
  // dead at the current tile center, the last valid place a ghost can catch
  // it, without advancing into the wall tile.)
  while (p.dir.dc !== 0 || p.dir.dr !== 0) {
    if (p.dir.dc !== 0) {
      const center = tileOfX(p.x) * CONFIG.NATIVE_TILE + 4;
      const nextCenter = p.dir.dc > 0
        ? (center > p.x ? center : center + CONFIG.NATIVE_TILE)
        : (center < p.x ? center : center - CONFIG.NATIVE_TILE);
      const stepDist = Math.abs(nextCenter - p.x);
      if (p.accX < stepDist) break;
      p.x = nextCenter;
      p.accX -= stepDist;
    } else {
      const center = tileOfY(p.y) * CONFIG.NATIVE_TILE + 4;
      const nextCenter = p.dir.dr > 0
        ? (center > p.y ? center : center + CONFIG.NATIVE_TILE)
        : (center < p.y ? center : center - CONFIG.NATIVE_TILE);
      const stepDist = Math.abs(nextCenter - p.y);
      if (p.accY < stepDist) break;
      p.y = nextCenter;
      p.accY -= stepDist;
    }

    // Stepped off the grid on a tunnel line: wrap to the opposite side.
    const [wr, wc] = applyWrap(tileOfY(p.y), tileOfX(p.x), p);
    if (wr === null) {
      // Unexpected wrap state: reset to the player start position.
      resetPlayerToStart(p);
      return;
    }
    p.y = wr * 8 + 4;
    p.x = wc * 8 + 4;

    if (p.sliding) {
      // Slide: keep moving in the same direction at normal speed, no
      // steering, no stopping — until a non-wall tile is reached.
      if (isFloor(tileOfY(p.y), tileOfX(p.x))) p.sliding = false;
      continue;
    }

    // Crossed a dot's center: pause for 1 frame on a regular dot, 3 frames
    // on a power pellet (the pellets are still in their sets here — they
    // are consumed by checkPellets() after this update).
    const pkey = tileOfY(p.y) + "," + tileOfX(p.x);
    if (pellets.has(pkey)) {
      p.pause = CONFIG.EAT_PAUSE;
    } else if (powerPellets.has(pkey)) {
      p.pause = CONFIG.POWER_PELLET_PAUSE;
    }

    // Steering: try candidates in order — newer of inputBuffer/
    // swipeBuffer first, then the other, then joystick candidates,
    // then held direction. The first candidate open from here (and
    // not the direction already being moved) commits. inputBuffer
    // lives until this tile center: cleared whether or not the turn
    // was taken. swipeBuffer is consumed only if this turn uses its
    // direction; otherwise it loses one tile of its 5-tile span.
    const steer2 = candidateDirs(p).find((cand) =>
      cand.dr !== p.dir.dr && cand.dc !== p.dir.dc &&
      (isFloor(tileOfY(p.y) + cand.dr, tileOfX(p.x) + cand.dc) ||
       isTunnelExit(tileOfY(p.y) + cand.dr, tileOfX(p.x) + cand.dc)));
    if (steer2) {
      p.dir = { dr: steer2.dr, dc: steer2.dc };
      if (swipeBuffer && swipeBuffer.dr === steer2.dr && swipeBuffer.dc === steer2.dc) swipeBuffer = null;
    }
    inputBuffer = null;
    if (swipeBuffer) {
      swipeBuffer.tilesLeft -= 1;
      if (swipeBuffer.tilesLeft <= 0) swipeBuffer = null;
    }
  }
}
