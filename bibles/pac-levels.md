# Pac-Man — Levels & Lives

## Level progression

- **All levels beyond 21 are the SAME maze** (only speeds/timers change).
- The **level counter starts at ZERO** (this is the root of the level-256
  kill screen below).
- Per-level speed, Elroy, frightened-time, flash-count, and fruit changes: see
  `pac-scale.md` (Table A.1).
- The scatter/chase timer **RESETS on life lost or level completed**; a level
  **starts (and restarts after death) in the FIRST scatter mode** (see
  `pac-ghosts.md`).

## Lives

- **Death:** captured by a ghost → **lose a life**, ghosts returned to the pen,
  Pac-Man replaced at the starting position, play continues. **No lives left →
  game over.** (See `pac-death.md`.)
- **Starting lives: 3** — one of several configurable values: **1 / 2 / 3 / 5** (default not stated).
- **Extra life:** first extra life at **10,000 points**. See `pac-scoring.md`.

## Hard difficulty (Appendix A.2)

- A PCB jumper sets **hard difficulty**: **levels 1, 3, 6, 19, and 20 are
  eliminated** from play. The bonus symbols are **not** eliminated, so the
  fruit shown follows the **shifted level numbering** (e.g. level 2 shows
  cherries, not strawberry); point values match the symbol shown.
- **Attract-mode killer differs:** normal difficulty — **Inky** captures
  Pac-Man in the lower-left area; hard difficulty — **Clyde** near the same
  location.

## The level-256 "split-screen" kill screen

- The level counter starts at **ZERO**. **Reaching level 256** increments it to
  **255**; the **fruit-drawing routine loads it and increments by one,
  overflowing the 8-bit Z-80 register to 0.** Believing it's an early level
  (< 7), it **loops 256 times drawing "fruit" symbols from memory OUTSIDE the
  fruit table into video memory.**
- **Result:** the **left half of the maze renders normally**; the **right half
  is a jumble of randomly colored letters/numbers/symbols**; the **bonus
  (fruit) counter in the lower-right also malfunctions.**
- **The right half is navigable:** invisible walls, tunnels, one-way
  intersections, pass-throughs.
- **Dots:** **114 on the left half, 9 on the right, plus 1 bonus key = 6,310
  points.**
- **The game requires 244 dots eaten to advance, so the level can NEVER be
  completed.**
- **Each death RESETS the 9 right-half dots** (+90 pts per extra life).
- **Best case (5 extra men): 6,760 pts max** on the level, only **168 dots
  harvestable.**
- **4 of the 9 right-half dots are INVISIBLE** (audible when eaten); the rest
  are visible but some in **wrong colors.** (Ch. 5 image: right-half dots
  numbered **1–9**; dots **1, 5, 6, and 9** are invisible.)
- **Ghosts that get too close to the RIGHT EDGE get trapped:** they can only
  move up/down thereafter. Players use this to corral ghosts and map the right
  side.
- **Perfect score to the kill screen: 3,333,360.**
- **Some ROMs have a "rack test" switch that skips levels** — the only known
  legitimate way past 256 (game loops to board 1, score intact, ghosts behave
  as level 21+). **Billy Mitchell's $100,000 prize for legitimately passing
  256 went unclaimed.**
