# Pac-Man — Collision & Eating

## Collision model: same tile (center point)

- Pac-Man does **NOT** use bounding-box overlap between the 16x16 sprites
  (the visible character is only about 13 px across, with buffer around the
  edges).
  Instead it uses **tile-occupancy comparison**.
- **Every frame**, the game compares Pac-Man's current `(TileX, TileY)` against
  each ghost's current `(TileX, TileY)`.
- **If Pac-Man's center pixel and a ghost's center pixel occupy the exact same
  8x8 tile on the same frame, a collision registers.**
  - If the ghost is **frightened (blue)**, the ghost is **eaten**.
  - Otherwise, **Pac-Man loses a life** (see `pac-death.md`).
- The occupied tile is derived from each actor's **center point**:
  `TileX = X >> 3`, `TileY = Y >> 3` (integer divide the center pixel by 8).
- This is a **discrete per-frame** test on tile occupancy — **not** a
  continuous path-intersection test. That is the source of the pass-through
  bug below.

## The pass-through bug

- **Collision = Pac-Man and a ghost occupying the SAME TILE.** If Pac-Man and
  a ghost are positioned/speeded so their **center points SWAP TILES
  SIMULTANEOUSLY** (each enters the other's tile in the same 1/60 s frame),
  they **never share a tile** and **pass through each other unharmed**.
- **Why it happens:** the collision check is discrete per-frame on tile
  occupancy, not a continuous path-intersection test. Two actors moving toward
  each other at enough speed that their centers cross the shared boundary in
  the same frame will swap tiles and never register a collision.
- **Concrete example:** Pac-Man at the right edge of Tile A
  (pixel_x = 15) moving right; Blinky at the left edge of Tile B (pixel_x = 16)
  moving left. Their 16x16 sprites are already visually overlapping on screen,
  yet their center pixels are in adjacent tiles (A and B), so no hit registers.
  On the next frame, if both step 1 pixel forward at the same time, Pac-Man's
  center enters Tile B (pixel_x = 16) on the exact same tick that Blinky's
  center enters Tile A (pixel_x = 15). They swap tiles simultaneously without
  ever sharing the same tile on the same frame — Pac-Man phases right through
  Blinky.
- **Rare but real; some patterns exploit it.** (Ch. 3 Just Passing Through
  image: **five consecutive frames** of Pac-Man moving **up** and Blinky
  moving **down** — their tile occupancy swaps, never co-occupying a tile.)

## Eating pellets & energizers

- **Dot spacing:** in a standard corridor there is **one dot per 8x8 tile**,
  placed at the **exact center** of that tile. Consecutive dots are spaced
  **8 pixels apart center-to-center** (with 6 blank pixels between the 2x2
  pixel dot sprites).
- **How Pac-Man eats a dot (frame by frame):**
  1. Each frame, Pac-Man's sub-pixel counter updates his (X, Y) center pixel.
  2. The game converts (X, Y) into a tile index (TileX, TileY) by dividing by 8
     (`X >> 3`, `Y >> 3`).
  3. It checks the maze tile map at (TileX, TileY).
  4. The **exact frame Pac-Man's center pixel crosses into a tile containing a
     dot, the dot is eaten.**
- **Eating pause:** eating a regular dot causes Pac-Man to **skip movement
  updates for 1 frame** (and **3 frames for an energizer/power pellet**) — a
  freeze, not a reduced speed. While moving across a standard 8-px dot string
  at ~80% speed (~1 px/frame), Pac-Man moves ~7 frames, hits the new tile on
  frame 8, freezes for 1 frame, and resumes — roughly **8 to 9 frames per dot**.
- **Energizers** are large **FLASHING** dots (pulse animation) in the four
  corners.
- **Bonus fruit:** the fruit sits **straddling two tiles horizontally** (just
  like Pac-Man's starting position), so touching **either** of its two
  occupied tiles triggers the pickup.

## Ghost-eating & scoring chain

- Eating a frightened ghost scores a **chain per energizer: 200, 400, 800,
  1600** (see `pac-scoring.md`).
- The eaten ghost becomes **eyes** and travels back to the pen (see
  `pac-ghosts.md`).
