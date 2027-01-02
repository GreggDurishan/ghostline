// pellets + chaser speed-up

// One entry per PELLET tile (not one per grid cell), keyed by its tile
// coordinates ("row,col") in a Map, so removal is O(1) (RL4).
function removeRenderPellet(arr, row, col) {
  arr.delete(row + "," + col);
}

// Eat a pellet/power-pellet when the player's center enters its tile.
function checkPellets() {
  const t = playerCenterTile();
  const key = t.row + "," + t.col;
  if (pellets.has(key)) {
    pellets.delete(key);
    removeRenderPellet(pelletRender, t.row, t.col);
    addScore(CONFIG.SCORE_PELLET);
    audioPellet();
    dotsEaten++;
    houseDotCounter++; // advance the ghost-house release counter
    noDotTimer = 0;     // reset the no-dot safety timer
    updateChaserSpeedUp();
    // Fruit spawns twice per level: when 70 and 170 dots have been eaten
    // (power pellets do not count toward the dot count).
    if (CONFIG.FRUIT_SPAWN_DOTS.includes(dotsEaten)) spawnFruit();
  } else if (powerPellets.has(key)) {
    powerPellets.delete(key);
    removeRenderPellet(powerPelletRender, t.row, t.col);
    addScore(CONFIG.SCORE_POWER_PELLET);
    activateFrightened();
  }
  checkLevelClear();
}

// Update the chaser's (ghost id "1") "Elroy" speed-up state from the
// per-level dots-REMAINING thresholds (CONFIG.CHASER_ELROY): the speed-up
// triggers when the regular dots left on the board (pellets.size) fall to
// (or below) the level's threshold. While elroySuspended (after a death,
// until Clove leaves the house), no speed-up applies.
function updateChaserSpeedUp() {
  const g = game.entities.find((e) => e.type === "ghost" && e.id === "1");
  if (!g) return;
  if (elroySuspended) { g.speedUp = 0; return; }
  const remaining = pellets.size; // dots left on the board
  const band = CONFIG.CHASER_ELROY.find(
    (b) => game.level >= b.min && game.level <= b.max);
  if (!band) return; // level outside every band (unreachable for level >= 1)
  g.speedUp =
    remaining <= band.su2 ? 2 :
    remaining <= band.su1 ? 1 : 0;
}

// fruit + extra life

// The fruit entry for a level from CONFIG.FRUIT_TABLE (L13+ -> crown).
function fruitForLevel(level) {
  const t = CONFIG.FRUIT_TABLE;
  if (level < 1) return t[0]; // clamp below the first band
  for (const f of t) {
    if (level >= f.min && level <= f.max) return f;
  }
  return t[t.length - 1];
}

// Spawn the level's next fruit on the next fruit-spawn tile. fruitSpawns
// always includes defaultFruitSpawn first (prepended in applyMapData),
// followed by any notes.fruit_spawns tiles, cycled per spawn: first
// spawn -> the default tile, second -> the next tile, and so on. The
// length-0 guard below is therefore defensive only.
function spawnFruit() {
  if (fruit) return; // a fruit is still visible: keep it and the spawn cycle
  if (!fruitSpawns || fruitSpawns.length === 0) return;
  const tile = fruitSpawns[fruitSpawnIndex % fruitSpawns.length];
  fruitSpawnIndex++;
  const f = fruitForLevel(game.level);
  // The default spawn (the tile below the ghost house) is drawn centered on
  // the ghost-house door line (colCenter * NATIVE_TILE) — the same vertical
  // line as the Angler/Coral spawn points and the READY! text. Other
  // map-specified spawns are drawn at their tile center (col + 0.5).
  const isDefault =
    tile.row === defaultFruitSpawn.row && tile.col === defaultFruitSpawn.col;
  const cxNative = isDefault
    ? defaultFruitSpawn.col * CONFIG.NATIVE_TILE
    : (tile.col + 0.5) * CONFIG.NATIVE_TILE;
  fruit = {
    type: f.type,
    points: f.points,
    row: tile.row,
    col: tile.col,
    cxNative, // render-only: native-px x center (see above)
    timer: CONFIG.FRUIT_VISIBLE + Math.random(), // variable 9-10 s
    spawnT: performance.now() / 1000, // render-only: spawn-pop start time
    color: FRUIT_COLORS[f.type] || "#ffd9e0", // render-only: burst color
  };
}

// Tick the fruit's visibility window down; it disappears after 9-10 s.
function updateFruit(step) {
  if (!fruit) return;
  fruit.timer -= step;
  if (fruit.timer <= 0) {
    fruit = null;
  }
}

// Collect the fruit when the player's center is in either of the two tiles
// the fruit occupies. The fruit straddles two tiles horizontally (like the
// player start): its spawn tile (col) and the tile to its left (col - 1).
// Tile derived from the player's native-px center.
function checkFruit() {
  if (!fruit) return;
  const fx = fruit.cxNative; // render-only: native-px x center
  const fy = (fruit.row + 0.5) * CONFIG.NATIVE_TILE; // render-only
  const t = playerCenterTile();
  if (t.row === fruit.row && (t.col === fruit.col || (fruit.col > 0 && t.col === fruit.col - 1))) {
    addScore(fruit.points);
    audioFruit();
    startFruitBurst(fx, fy, fruit.color); // render-only: pickup burst
    fruitScore = { x: fx, y: fy, age: 0, value: fruit.points }; // sim-time age, advanced in update()
    fruit = null;
  }
}

// Clear the fruit state (null only) — called on level start, death,
// restart, and reset. The spawn-index reset is separate: it happens only
// on level/restart paths (updateLevelCleared / resetGameState), so a
// death does not restart the fruit spawn cycle.
function clearFruit() {
  fruit = null;
}

// Add to the score and award one extra life on the FIRST crossing of the
// 10,000-point boundary only. After that first award, nextLifeAt is set to
// Infinity so it is never re-armed and no further lives are granted.
function addScore(n) {
  game.score += n;
  if (game.score >= nextLifeAt) {
    game.lives++;
    nextLifeAt = Infinity; // one-shot: never re-armed after the first award
  }
}


// level clear

// Enter the level-256 end bug from a level clear (no flash, no pause).
function enterEndBug() {
  levelClearFlash = null;
  levelClearTimer = 0;
  loadLevel(CONFIG.KILL_SCREEN_LEVEL); // sets game.level = 256 and re-parses the map
  syncLevelControls(); // level dropdown + querystring reflect level 256
  startEndBug();
}

function checkLevelClear() {
  if (game.state !== "playing") return;
  if (pellets.size === 0 && powerPellets.size === 0) {
    addScore(CONFIG.SCORE_LEVEL_CLEAR);
    if (game.level + 1 >= CONFIG.KILL_SCREEN_LEVEL) {
      enterEndBug();
      return;
    }
    audioPauseMusic();
    audioStopAllLoops();
    audioFanfare();
    game.state = "levelCleared";
    levelClearTimer = 2; // seconds of pause before the next level starts
    levelClearFlash = { age: 0 }; // render-only: full-canvas flash (sim-time age, advanced in update())
  }
}

// Tick down the level-clear pause; when it ends, load the next level,
// respawn everything, and return to "playing". When the next level is the
// level-256 end bug, load it and enter the terminal end-bug state instead
// (no level 257).
function updateLevelCleared(step) {
  levelClearTimer -= step;
  if (levelClearTimer > 0) return;
  levelClearTimer = 0;
  const nextLevel = game.level + 1;
  if (nextLevel >= CONFIG.KILL_SCREEN_LEVEL) {
    enterEndBug();
    return;
  }
  audioStopAllLoops(); // no loop carries into the next level (state-driven restart only)
  loadLevel(nextLevel); // sets game.level and re-parses the map (pellets re-placed)
  syncLevelControls(); // level dropdown + querystring reflect the new level
  frightenedTimer = 0;
  ghostChain = 0;
  dotsEaten = 0;
  elroySuspended = false; // new level: no pending Elroy suspension
  resetHouseRelease("personal"); // new level: personal dot counters
  clearFruit(); // no fruit carries over into the next level
  fruitSpawnIndex = 0; // new level: restart the fruit spawn cycle
  startModeCycle(); // a level starts in scatter
  spawnPlayer();
  spawnGhosts();
  readyTimer = CONFIG.READY_TIME; // show READY! at the start of the new level
  game.state = "playing";
  audioResumeMusic();
}


// level-256 end bug

// Fixed glyph set and palette for the garbled right half of the maze.
const KILL_GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%&*?/<>+=-";
const KILL_GLYPH_COLORS = ["#7fe8ff", "#5ff0c0", "#ffb8ff", "#ff2d78", "#ffd75e", "#00e5ff"];

// Build the garble field: a deterministic field of random glyphs for the
// right half of the maze (cols >= floor(C/2)). The same seed is used on every
// load, so the garble is identical each time the kill screen loads.
function seedGarbleField() {
  const R = view.GRID_ROWS;
  const C = view.GRID_COLS;
  const split = Math.floor(C / 2);
  const rand = mulberry32(CONFIG.KILL_SCREEN_SEED);
  garbleField = [];
  for (let r = 0; r < R; r++) {
    const row = [];
    for (let c = 0; c < C; c++) {
      if (c >= split) {
        const ci = Math.floor(rand() * KILL_GLYPHS.length);
        const pi = Math.floor(rand() * KILL_GLYPH_COLORS.length);
        row.push({
          char: KILL_GLYPHS[ci],
          color: KILL_GLYPH_COLORS[pi],
          // Deterministic per-glyph flicker phase (derived from the seeded
          // indices — no extra rand calls, so glyph/color assignments are
          // unchanged).
          phase: (ci + pi * 7) * 0.9,
        });
      } else {
        row.push(null);
      }
    }
    garbleField.push(row);
  }
}

// Enter the terminal end-bug state: level 256 is loaded, the garble field is
// seeded (the garbled right half appears immediately), and the
// "End Bug — Game Over" overlay is shown with the final score. The
// simulation is frozen (no player/ghost/fruit updates run in the "endBug"
// state) and the state stays until Start Over is clicked.
function startEndBug() {
  audioStopAll();
  game.state = "endBug";
  clearFruit(); // no fruit carries over into the end bug
  seedGarbleField();
  const overlay = document.getElementById("win-overlay");
  if (overlay) overlay.classList.remove("hidden");
  const finalScore = document.getElementById("win-score");
  if (finalScore) finalScore.textContent = game.score;
  updateHUD();
}
// collisions / death / game over / restart

// Same-tile collision: two entities collide when their center points land in
// the same tile. Checked per frame after movement. Two entities that swap
// tiles in one frame (pass-through) are NOT in the same tile, so no
// collision — that emerges naturally from this test.
function entitiesCollide(a, b) {
  return tileOfX(truePosX(a)) === tileOfX(truePosX(b)) &&
         tileOfY(truePosY(a)) === tileOfY(truePosY(b));
}

function checkCollisions() {
  // First pass: eat a frightened ghost (one per frame) before any
  // lethal collision is judged, so an eatable ghost on the player's
  // tile scores even when a normal ghost shares the same tile.
  for (const g of game.entities) {
    if (g.type !== "ghost") continue;
    if (g.state === "eyes") continue; // eyes are harmless
    if (g.state !== "frightened") continue;
    if (!entitiesCollide(player, g)) continue;
    // Eat the ghost: chain score (200/400/800/1600, capped at the last),
    // then the ghost becomes eyes that path back to the house at 2x
    // normal speed (updateEyes(); the house-side hook is
    // ghostEyesArrived()).
    const value = CONFIG.SCORE_GHOST_CHAIN[
      Math.min(ghostChain, CONFIG.SCORE_GHOST_CHAIN.length - 1)
    ];
    addScore(value);
    ghostChain++;
    g.state = "eyes";
    g.frightened = false;
    g.dir = { dr: 0, dc: 0 };
    g.progress = 0;
    g.trail = []; // render-only: start a fresh eyes-trail
    // Pause the whole simulation for 1 s while the score popup plays at
    // the eat spot; the player and the eaten ghost are hidden during it.
    ghostEatAnim = {
      x: player.x, y: player.y,
      age: 0, // sim-time age, advanced in update() (advanceRenderAnims)
      value, ghost: g,
    };
    audioGulp();
    audioStartSiren();
    ghostEatPause = CONFIG.GHOST_EATEN_PAUSE;
    // One eat per frame: a second frightened ghost colliding in the same
    // frame is left for the next frame's checkCollisions().
    break;
  }
  // Second pass: lethal check. Only non-frightened, non-eyes ghosts
  // can kill; under godMode lethal hits are skipped.
  if (godMode) return;
  for (const g of game.entities) {
    if (g.type !== "ghost") continue;
    if (g.state === "eyes" || g.state === "frightened") continue;
    if (!entitiesCollide(player, g)) continue;
    killPlayer();
    return;
  }
}

// Player hit by a normal ghost: lose a life, reset all positions, and
// clear frightened state. When the last life is gone, the game ends.
function killPlayer() {
  // Stop all loops (frightened + siren): spawnGhosts() resets eyes, so a
  // leaked siren would never be stopped by ghostEyesArrived().
  audioStopAllLoops();
  audioPauseMusic();
  game.lives--;
  frightenedTimer = 0;
  ghostChain = 0;
  clearFruit(); // the fruit does not survive the death
  if (game.lives <= 0) {
    finalDeath = true; // last life: play the full death anim through the poof,
                       // then triggerGameOver() (see update())
  }
  // Contact freeze: the player + ghosts stay visible (frozen at the contact
  // point) for ~1 s before the death animation begins. The anim is started in
  // update() when deathContact expires. Capture the player's mouth (the
  // oscillation value at contact = "exactly as he was") and facing direction
  // so the death animation opens from exactly where the player was.
  deathContact = 1.0;
  deathMouth = playerMouth;
  deathFacing = { dr: playerFacing.dr, dc: playerFacing.dc };
}

// The death animation has finished: place the respawning player (vulnerable
// immediately) and reset the ghosts and mode cycle.
function afterDeathPause() {
  audioResumeMusic();
  startModeCycle(); // the cycle resets on death
  spawnPlayer();
  spawnGhosts(); // resets every ghost's speedUp to 0
  elroySuspended = true; // Elroy suspended until Clove leaves the house
  resetHouseRelease("global"); // post-death: global dot counter (7/17/32)
  readyTimer = CONFIG.READY_TIME; // show READY! after the death
}


function triggerGameOver() {
  audioStopAll();
  game.state = "gameOver"; // simulation stops (update() only runs in playing/levelCleared)
  const overlay = document.getElementById("gameover-overlay");
  if (overlay) overlay.classList.remove("hidden");
  const finalScore = document.getElementById("final-score");
  if (finalScore) finalScore.textContent = game.score;
  updateHUD();
}

// Shared reset core for restartGame() and resetGame(): score/lives, timers,
// house release, fruit, render-only animation state, mode cycle, player and
// ghost spawns, HUD. The caller handles loadLevel()/overlays and sets
// readyTimer and game.state, which differ between the two.
function resetGameState() {
  audioStopAll();
  game.score = 0;
  game.lives = livesForMapMode(game.mapMode);
  frightenedTimer = 0;
  ghostChain = 0;
  levelClearTimer = 0;
  dotsEaten = 0;
  elroySuspended = false; // fresh game: no pending Elroy suspension
  resetHouseRelease("personal"); // fresh game: personal dot counters
  clearFruit();
  fruitSpawnIndex = 0; // fresh game: restart the fruit spawn cycle
  // Clear render-only animation state so nothing carries across a reset.
  playerMouth = 0;
  playerFacing = { dr: 0, dc: 1 };
  deathAnim = null;
  deathAnimT = 0;
  garbleField = null;
  deathContact = 0;
  deathPause = 0;
  deathHideGap = 0;
  deathMouth = 0;
  deathFacing = { dr: 0, dc: 1 };
  finalDeath = false;
  ghostEatAnim = null;
  ghostEatPause = 0;
  fruitScore = null;
  fruitBurst = null;
  levelClearFlash = null;
  nextLifeAt = CONFIG.EXTRA_LIFE_STEP; // score is 0 again: first boundary at 10,000
  startModeCycle(); // a fresh game starts in scatter
  spawnPlayer();
  spawnGhosts();
  updateHUD();
}

// Full reset and a fresh game, called from the Start Over button (game over
// and end bug). Hides both terminal overlays, resets to level 1 of the
// current map mode's pool, score 0, and the map mode's starting lives,
// with the level dropdown
// and querystring re-synced.
function restartGame() {
  const gameoverOverlay = document.getElementById("gameover-overlay");
  if (gameoverOverlay) gameoverOverlay.classList.add("hidden");
  const winOverlay = document.getElementById("win-overlay");
  if (winOverlay) winOverlay.classList.add("hidden");
  loadLevel(1); // resets game.level and re-parses the map (pellets re-placed)
  syncLevelControls(); // map dropdown + querystring reflect level 1 again
  resetGameState();
  readyTimer = CONFIG.READY_TIME; // show READY! at the start of the fresh game
  game.state = "playing";
  audioStartMusic(); // restartGame bypasses startGame, so start music here too
}

// Reset to a fresh "start" state for the currently loaded map. Used on init
// and when the user changes map mode or level: the caller has already
// called loadLevel() for the starting level, so this clears game state,
// places the player and ghosts at their map start positions (visible behind
// the start overlay), and shows the start overlay. The game is ready to
// begin from this state.
function resetGame() {
  resetGameState();
  readyTimer = 0;
  game.state = "start";
  const startOverlay = document.getElementById("start-overlay");
  if (startOverlay) startOverlay.classList.remove("hidden");
  const gameoverOverlay = document.getElementById("gameover-overlay");
  if (gameoverOverlay) gameoverOverlay.classList.add("hidden");
  const winOverlay = document.getElementById("win-overlay");
  if (winOverlay) winOverlay.classList.add("hidden");
  // A fresh game at "start" has no paused game — hide the pause overlay too,
  // or it stays visible alongside the start overlay after a level change.
  const pauseOverlay = document.getElementById("pause-overlay");
  if (pauseOverlay) pauseOverlay.classList.add("hidden");
}
