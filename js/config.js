/* GHOSTLINE — config: all tuning constants (see test5/bibles/gamebible.md). */

// Player (Pac-Man) speed table, shared by SPEEDS.player and SPEEDS.chaserSU1
// (Elroy's SU1 speed-up is defined as the level's player speed).
const PLAYER_SPEEDS = [7.5, 8.4375, 9.375, 8.4375];
// Player speed while ghosts are frightened: 8.4375 (L1), 8.90625 (L2-4),
// 9.375 (L5-20), L21+ normal (no change).
const PLAYER_FRIGHTENED_SPEEDS = [8.4375, 8.90625, 9.375, 8.4375];

const CONFIG = {
  // Grid / canvas dimensions live in the mutable `view` object below
  // (applyMapData() overwrites them per mode); CONFIG itself stays constant.
  // Wall outline stroke: thin line (like the house rim), rounded corners.
  WALL_LINE_WIDTH: 3,        // px
  WALL_CORNER_RADIUS: 0.5,   // fraction of a tile (scales with the canvas via scaleX)
  CHAR_SIZE: 1.625,          // character diameter as fraction of NATIVE_TILE (1.625*8 = 13 native px, original art size); drawn as CHAR_SIZE*NATIVE_TILE*scaleX()
  // How far the light-blue line's center sits into the wall tile, in tile
  // units. 0.5 tile = 4 native px: the 16px lane's outer edge (the lane is
  // the 8px corridor + 4px into each wall tile). The 3px line straddles the
  // lane edge (1.5px into the lane, 1.5px into the wall); the wall solid
  // body stays 8 - 4 = 4px (no collapse).
  WALL_LINE_INSET: 0.5,
  // Deeper inset for concave (reflex) corners — the T-junction bleed spots.
  // At a concave corner the line's arc bulges toward the lane, so the 0.5
  // tile inset straddles the lane edge by more than the straight-edge 1.5px.
  // 0.6875 tile = 5.5px puts the line center past the lane edge (4px),
  // clearing the 16px lane at those spots only. Convex corners and straight
  // edges keep WALL_LINE_INSET (the deco look).
  WALL_LINE_INSET_CONCAVE: 0.6875,
  // Native 8px tile = original arcade pixel model; TILE_SIZE stays the
  // canvas/render tile size.
  NATIVE_TILE: 8,
  // View crop (native px) off each side: the canvas maps the field with this
  // much trimmed per edge. 4px so the outer wall's 4px solid body fits
  // (see unit-C report). Was 8 (one full border tile).
  CROP: 4,
  // Per-mode tile size (px) so every mode renders at roughly the same canvas
  // size (full-grid cols x TILE_SIZE by rows x TILE_SIZE, pre-fit):
  // easy 15x17 -> 660x748, medium 21x23 -> 672x736, hard 27x29 -> 864x928,
  // 80s 28x31 -> 672x744. applyMapData() first assigns the cropped
  // (cols-2) x TILE_SIZE by (rows-2) x TILE_SIZE backing size, then
  // fitCanvas() resizes it to the viewport at the same aspect.
  TILE_SIZES: { easy: 44, medium: 32, hard: 32, "80s": 24 },

  // Speeds (tiles per second). Each entry is a per-level table indexed by
  // speed band: [L1, L2–4, L5–20, L21+]. Every value is multiplied by the
  // map mode factor (see MAP_MODE_FACTOR) at lookup time.
  SPEEDS: {
    player:          PLAYER_SPEEDS,
    playerFrightened: PLAYER_FRIGHTENED_SPEEDS,
    ghostNormal:     [7.03125, 7.96875, 8.90625, 8.90625],
    ghostFrightened: [4.6875, 5.15625, 5.625, 5.625],
    ghostTunnel:     [3.75, 4.21875, 4.6875, 4.6875],
    // Eyes: constant 2 px/frame at 60 fps / 8 px per tile = 15 tiles/s,
    // level-independent (all bands).
    eyes:            [15, 15, 15, 15],
    // Elroy speeds: SU1 = the level's player (Pac-Man) speed; SU2 above
    // player speed (7.96875 L1 / 8.90625 L2-4 / 9.84375 L5+).
    chaserSU1:       PLAYER_SPEEDS,
    chaserSU2:       [7.96875, 8.90625, 9.84375, 9.84375],
  },

  // Frightened duration (seconds) per level, L1–L19 (19 entries); 0 at
  // L17 and L19, and 0 for L20+ (frightenedDuration returns 0 past the
  // array). Non-monotonic on purpose — do NOT smooth it.
  FRIGHTENED_DURATIONS: [6, 5, 4, 3, 2, 5, 2, 2, 1, 5, 2, 1, 1, 3, 1, 1, 0, 1, 0],

  // Chaser (ghost id "1") "Elroy" speed-up: per-level dots-REMAINING
  // thresholds (dossier Table A.1). The speed-up triggers when the number
  // of regular dots left on the board falls to (or below) the threshold.
  // Each band: { min, max, su1, su2 } — su1/su2 are dots-remaining counts.
  CHASER_ELROY: [
    { min: 1,  max: 1,          su1: 20,  su2: 10 },
    { min: 2,  max: 2,          su1: 30,  su2: 15 },
    { min: 3,  max: 5,          su1: 40,  su2: 20 },
    { min: 6,  max: 8,          su1: 50,  su2: 25 },
    { min: 9,  max: 11,         su1: 60,  su2: 30 },
    { min: 12, max: 14,         su1: 80,  su2: 40 },
    { min: 15, max: 18,         su1: 100, su2: 50 },
    { min: 19, max: Infinity,   su1: 120, su2: 60 },
  ],

  // Ghost-house release (dossier §5). At level start each house ghost has a
  // PERSONAL dot limit (preference Coral > Lumen > Clove); the preferred
  // ghost in the house counts dots and exits when its limit is reached, then
  // the next ghost's counter starts from 0. After a death the personal
  // counters are disabled and a single GLOBAL dot counter releases Coral at
  // 7, Lumen at 17, Clove at 32 (deactivating — resuming personal limits —
  // only if Clove is in the house at 32). A no-dot safety timer force-egresses
  // the most-preferred house ghost when no dots are eaten for its limit.
  HOUSE_DOT_LIMITS: [
    { min: 1, max: 1,          coral: 0, lumen: 30, clove: 60 },
    { min: 2, max: 2,          coral: 0, lumen: 0,  clove: 50 },
    { min: 3, max: Infinity,   coral: 0, lumen: 0,  clove: 0 },
  ],
  HOUSE_GLOBAL_DOT_LIMITS: { coral: 7, lumen: 17, clove: 32 },
  HOUSE_NO_DOT_TIME: 4,      // seconds with no dots eaten (levels 1-4)
  HOUSE_NO_DOT_TIME_L5: 3,   // seconds with no dots eaten (level 5+)

  // Scatter/chase cycle is per-level — see cycleForLevel() in main.js. After
  // the last phase ghosts chase forever. The timer resets on death and at
  // level start (a level starts in scatter) and is paused while a ghost is
  // frightened, resuming the prior mode on expiry.

  // Rules
  LIVES: { easy: 10, medium: 5, hard: 3, "80s": 3 }, // starting lives per map mode
  FRIGHTENED_FLASHES: [5,5,5,5,5,5,5,5,3,5,5,3,3,5,3,3,0,3,0], // white flashes per level (L17/L19+ = 0)
  FRIGHTENED_FLASH_HALF_FRAMES: 14, // frames per white/blue half-cycle; flashing starts flashes × 28 frames before expiry
  READY_TIME: 2,                // seconds the READY! text is shown at level start / after death
  EAT_PAUSE: 1 / 60,          // seconds the player pauses per regular dot crossed
  POWER_PELLET_PAUSE: 3 / 60, // seconds the player pauses on a power pellet (3 frames)
  GHOST_EATEN_PAUSE: 1,       // seconds the whole simulation pauses when a ghost is eaten

  // Scoring
  SCORE_PELLET: 10,
  SCORE_POWER_PELLET: 50,
  SCORE_GHOST_CHAIN: [200, 400, 800, 1600],
  SCORE_LEVEL_CLEAR: 500,

  // Fruit (GHOSTLINE-themed, original points). Per-level table; the last
  // entry (min: 13, no max) covers L13+.
  FRUIT_TABLE: [
    { type: "jellyfish", points: 100,  min: 1,  max: 1 },
    { type: "seashell",  points: 300,  min: 2,  max: 2 },
    { type: "starfish",  points: 500,  min: 3,  max: 4 },
    { type: "urchin",    points: 700,  min: 5,  max: 6 },
    { type: "conch",     points: 1000, min: 7,  max: 8 },
    { type: "pearl",     points: 2000, min: 9,  max: 10 },
    { type: "trident",   points: 3000, min: 11, max: 12 },
    { type: "crown",     points: 5000, min: 13, max: Infinity },
  ],
  // Fruit spawns twice per level, when this many dots have been eaten
  // (power pellets do not count toward the dot count).
  FRUIT_SPAWN_DOTS: [70, 170],
  FRUIT_VISIBLE: 9, // base seconds; display time is 9 + random(0..1) = 9-10 s
  FRUIT_SCORE_TIME: 1, // seconds the fruit points popup is shown (no simulation pause)

  // Extra life step: the first threshold is 10,000 points. Once per game
  // currently (never re-armed after that); multiples deferred.
  EXTRA_LIFE_STEP: 10000,

  // Level-256 "end bug": defeating level 256 ends the game. The right half
  // of the maze (cols >= floor(C/2)) renders as a field of garbled glyphs
  // (deterministic seed), the left half stays intact, and no entities move.
  // This is a single terminal state ("endBug") shown immediately with the
  // "End Bug — Game Over" overlay; it stays until Start Over is clicked.
  // No level-clear bonus is awarded (there is no level 257).
  KILL_SCREEN_LEVEL: 256,
  KILL_SCREEN_SEED: 1337,  // deterministic seed for the garble field

  // Loop
  STEP: 1 / 60, // fixed simulation timestep (seconds)
};

// Mutable per-map view dimensions (not tuning constants): applyMapData()
// overwrites these from the loaded grid and the per-mode TILE_SIZES table.
// All grid/canvas-size reads use `view`, never CONFIG.
const view = {
  GRID_COLS: 21,
  GRID_ROWS: 23,
  TILE_SIZE: 32,
};
