# Pac-Man — Player Movement

## Motion model

- **4-way** movement (up/down/left/right).
- **Continuous pixel position, not tile+fraction.** Pac-Man has a single (x, y)
  pixel center. The occupied tile is `floor(center / 8)` (i.e. `TileX = X >> 3`,
  `TileY = Y >> 3`). The pathing logic only ever sees (tile, direction), never
  the per-pixel position. Distances are measured in tiles.
- **Sub-pixel accumulation.** Because speeds vary by level/state, the Z-80
  cannot move the sprite by a fixed integer each frame. Each frame Pac-Man's
  current speed is added to a fractional accumulator; whenever the accumulator
  overflows a whole pixel, the integer X or Y advances by 1 px (or 2 px on very
  fast frames). Pac-Man can therefore be at **any pixel**, not just tile
  centers.
- **Speed is constant per state** (level band + normal/eating/frightened). No
  acceleration model is stated.

## Speeds

Pac-Man speeds, by level band (percentage of 100% = 1.25 px/frame native;
native px/frame in brackets):

- **L1:** 80% [1.0]
- **L2-4:** 90% [1.125]
- **L5-20:** 100% [1.25]
- **L21+:** 90% [1.125] (slows back down, holds for the rest of the game)

**While ghosts are frightened** (Pac-Man speeds up, L1-4 only):

- **L1:** 90% [1.125]
- **L2-4:** 95% [1.1875]
- **L5-20:** 100% [1.25]
- **L21+:** no change (the table shows "–")

The "DOTS" column of Table A.1 (effective speed while eating, i.e. with the
1-frame pause per dot) is approximate in the source: ~71% (L1), ~79% (L2-4,
L21+), ~87% (L5-20).

## Eating pauses

- **Every regular dot:** Pac-Man **STOPS for exactly 1 frame** (1/60 s) — a
  movement pause, not a reduced speed. Effective slowdown ≈ 10%.
- **Every energizer (power pellet):** Pac-Man **STOPS for 3 frames**.
- Frame-by-frame eating: each frame the sub-pixel counter updates (X, Y); the
  game converts (X, Y) to (TileX, TileY) by dividing by 8; it checks the maze
  tile map at (TileX, TileY); the exact frame Pac-Man's center crosses into a
  tile containing a dot, the dot is eaten. Across a standard 8-px dot string
  at ~80% speed (~1 px/frame), Pac-Man moves ~7 frames, hits the new tile on
  frame 8, freezes 1 frame, and resumes — roughly **8 to 9 frames per dot**.

## Cornering (Pac-Man only)

The core of high-level play. Ghosts get none of this — they must reach the
middle of a turn.

- **Pre-turn / post-turn:** Pac-Man can start a perpendicular turn **up to 3
  pixels BEFORE** the tile center (pre-turn) and settle **up to 4 pixels
  AFTER** it (post-turn).
- **Per entry side** (entering a 4-way intersection):
  - From the **LEFT:** 3 pre-turn px, 4 post-turn px.
  - From the **RIGHT:** 4 pre-turn px, 3 post-turn px.
  - Top/bottom mirror this property.
- **During the turn** Pac-Man moves **1 px in the new direction for every 1 px
  in the old direction** — a 45-degree diagonal at double speed — for up to
  3-4 frames, until he reaches the centerline of the new path; then speed
  returns to normal.
- **Every pixel of "lateness"** (turning later than the earliest pre-turn)
  **costs one frame.** This is how Pac-Man gains distance on following ghosts.

Equivalent formulation: a tile-local offset
`offset = (pixel % 8) - 4` (0 = dead center). If the player holds a valid
perpendicular direction while Pac-Man is within ±3 to 4 px of the
intersection's center, he moves 1 px in the new direction **and** 1 px in the
old direction on the same step until the old-axis offset reaches 0.

## Wall stops

- Pac-Man does not bump his "nose" against a wall sprite. His center pixel is
  allowed to move all the way to the **center of his current tile** (offset = 0).
- If the adjacent tile in his direction of travel is a wall, his movement along
  that axis simply **stops dead** once his center reaches offset 0 in the
  current tile.
- When stopped against a wall, his **facing persists**: movement stops, but
  his last non-zero facing direction is retained, so ahead-offset targeting
  (Pinky/Inky) still projects from that facing.

## Spawn

- **Starting position: bottom of the maze, row 30, center.**
- **Half-tile starting offset:** Pac-Man (and Blinky) start on a
  **horizontal boundary between two tiles** — the starting X sits at pixel
  offset 0 of one tile / 7 of the adjacent tile, i.e. **4 px off** a tile's
  horizontal center. Because movement tracks continuous pixel coordinates
  rather than snapping to tile centers, starting at a half-tile boundary simply
  means Pac-Man enters the adjacent tile after moving **4 pixels instead of 8**.
- Concrete spawn pixel: Pac-Man spawns at **(112, 212)** — straddling tiles
  (13, 26) and (14, 26) (or row 23 if the top 3 HUD rows are excluded).
  Columns 13 and 14 split the screen's horizontal midpoint (112 px).

## Up-animation bug

- The up-direction animation circle is **1 pixel too low** (a presentation
  bug, not a movement value).

## Death & respawn

See `pac-death.md`.
