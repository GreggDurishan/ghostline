const game = {
  state: "start",
  score: 0,
  lives: livesForMapMode(DEFAULT_MAP_MODE),
  level: 1,
  entities: [],
  mapMode: DEFAULT_MAP_MODE,
  mapId: null,
  mode: "scatter", // current ghost mode: 'scatter' | 'chase'
};
window.game = game;

// Gamespeed slider override (input-ui.js): null = use MAP_MODE_FACTOR[game.mapMode]
// in scaledSpeed(); a number = the slider's multiplier (pct / 100).
let gameSpeedScale = null;

let canvas = null;
let ctx = null;
let player = null;          // the live player entity
let lastTime = 0;
let accumulator = 0;
let frightenedTimer = 0;    // seconds left on the power-pellet effect
let ghostChain = 0;         // ghosts eaten during the current frightened period
let levelClearTimer = 0;    // seconds left on the level-clear pause
let modeIndex = 0;          // index into modeCycle; === length -> chase forever
let modeTimer = 0;          // seconds left in the current mode phase
let modeCycle = [];         // the current level's scatter/chase cycle (see cycleForLevel)
let fruit = null;           // active fruit { type, points, row, col, timer } (null when none)
let fruitSpawnIndex = 0;    // next spawn tile index into fruitSpawns (cycled per spawn)
let nextLifeAt = CONFIG.EXTRA_LIFE_STEP; // next 10,000-point boundary that awards an extra life
let garbleField = null;     // 2D array of { char, color } for the right half (null when inactive)

// Render-only animation state (no simulation effect):
let playerMouth = 0;        // current wedge half-angle driver 0..1 (frozen when not moving)
let playerFacing = { dr: 0, dc: 1 }; // facing direction; last non-zero movement dir (default right)
let deathAnim = null;       // player-death sequence { x, y, poofed, poofT0, ps, dir, mouth, capturedHalf, duration }
let deathAnimT = 0;         // RD8: accumulated sim time of the death anim (advanced in update())
let deathContact = 0;       // contact freeze: player+ghosts visible & frozen before the death anim
let deathPause = 0;         // seconds of simulation pause during the death animation
let deathHideGap = 0;       // seconds the ghosts stay hidden before the death anim starts
const DEATH_HIDE_GAP = 0.2;  // seconds: ghosts hidden (mouth not yet open) before the death anim begins
// Captured at contact (killPlayer): the player's mouth + facing at the instant of
// death, so the death anim opens the mouth from exactly where it was.
let deathMouth = 0;         // playerMouth value captured at contact (0..1)
let deathFacing = { dr: 0, dc: 1 }; // playerFacing captured at contact
let finalDeath = false;     // last life lost: play the full death anim through
                            // the poof, then triggerGameOver() (see update())
let godMode = false;        // secret iddqd toggle: lethal ghost hits disabled (persisted in localStorage across refreshes)
let targetDisplayAll = false;    // render-only: bulk-set switch for all per-ghost target displays (persisted in localStorage)
let targetDisplayPerGhost = { "1": false, "2": false, "3": false, "4": false }; // render-only per-ghost target-display toggles (persisted in localStorage)
let displayRedPinkZones = false; // render-only: red/pink zone tints (persisted in localStorage)
let ghostEatPause = 0;      // seconds of simulation pause while a ghost is eaten
let ghostEatAnim = null;    // render-only: { x, y, age, value, ghost } score popup at the eat spot
let fruitScore = null;      // render-only: { x, y, age, value } fruit points popup (no pause)
let readyTimer = 0;         // seconds left showing the READY! text (level start / after death)
let fruitBurst = null;      // fruit-pickup particle burst { age, ps }
let levelClearFlash = null; // level-clear full-canvas flash { age }

const canvasEl = document.getElementById("game");
canvas = canvasEl;
ctx = canvasEl.getContext("2d");
const modeEl = document.getElementById("mapmode");
const scoreEl = document.getElementById("score");
const livesEl = document.getElementById("lives");
const levelEl = document.getElementById("level");

// Deterministic PRNG (mulberry32); shared by the frightened-wander PRNG
// (ghosts.js) and the kill-screen garble field (rules.js).
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
