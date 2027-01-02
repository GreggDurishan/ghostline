# Pac-Man — Ghost AI

Four ghosts, three mutually-exclusive modes: **CHASE**, **SCATTER**,
**FRIGHTENED**.

## Movement rules (all ghosts)

- **No voluntary reversal.** A ghost is NEVER allowed to reverse on its own;
  at each intersection it may only continue or turn left/right.
- **System-forced 180-degree reversal** on these mode changes:
  - chase → scatter
  - chase → frightened
  - scatter → chase
  - scatter → frightened
  - **NO forced reversal** on frightened → chase or frightened → scatter.
- **The forced reversal is staggered, not simultaneous.** A ghost obeys the
  reversal signal only when it **ENTERS THE NEXT TILE** along its current
  course. Ghosts may therefore continue forward a fraction of a second,
  staggered, before turning around. This is the visible "tell" of a mode
  change.
- **Ghosts must reach the middle of a turn** to change direction (no
  cornering, unlike Pac-Man).

## Look-ahead pathing (all ghosts)

Whenever a ghost **ENTERS A NEW TILE**, it looks ahead to the next tile along
its current direction and decides which way to go when it arrives there. From
that upcoming tile it examines the four exits:

1. Discard wall-blocked exits.
2. Discard the reverse exit (no voluntary reversal).
3. For each remaining exit, look **ONE TILE BEYOND** the intersection in that
   direction — the "test tile".
4. Measure the **EUCLIDEAN** (straight-line) distance from each test tile
   to the ghost's target tile; take the direction whose test tile is
   **CLOSEST**.
5. **TIES** are broken by fixed preference order: **UP, LEFT, DOWN, RIGHT**
   (up most preferred, right least).

The original exclusively used Euclidean distance calculations — for this
steering decision and for Clyde's 8-tile check.

The chosen direction is committed for when the ghost reaches the
intersection tile.

## The four personalities (CHASE targeting)

### BLINKY (red, "shadow" / oikabe "to pursue")

- Targets Pac-Man's **CURRENT TILE** — pure pursuit. Most aggressive; hard to
  shake once behind you.
- **CRUISE ELROY:** Blinky speeds up **TWICE each round** based on dots
  **REMAINING** in the maze. Level 1: at **20 dots remaining** he accelerates
  to at least Pac-Man's speed (Elroy 1); at **10 dots remaining** he becomes
  **FASTER** than Pac-Man (Elroy 2). Later levels trigger Elroy with **MORE
  dots remaining** (Table A.1 gives exact counts/speeds per level).
- While Elroy, his **SCATTER behavior is also modified**: he keeps targeting
  Pac-Man's tile during scatter periods (still reversing on scatter
  enter/exit) while the other three head to corners.
- **After a death, Elroy is SUSPENDED** until Clyde stops bobbing in the house
  and moves toward the door to exit; then dot-count-based behavior resumes.

### PINKY (pink, "speedy" / machibuse "to ambush")

- Targets a tile **4 TILES AHEAD** of Pac-Man in the direction Pac-Man is
  **FACING**.
- **Overflow bug:** when Pac-Man faces **UP**, the target is **4 tiles up AND
  4 tiles LEFT** of Pac-Man (the code's left offset equals the up offset's
  distance).
- **Playable quirk:** when Pac-Man gets close, Pinky's target can fall
  **BEHIND** him, making Pinky turn away; a quick reversal toward Pinky just
  before his next intersection decision ("head faking") drops him.

### INKY (cyan, "bashful" / kimagure "fickle")

Most complex scheme.

- **Intermediate tile** = **2 tiles in front** of Pac-Man in his facing
  direction.
- **Vector from BLINKY's tile center to that intermediate tile, DOUBLED in
  length** — the tile the extended vector points to is Inky's target.
- **Same overflow bug:** when Pac-Man faces **UP**, the intermediate tile is
  **2 up AND 2 LEFT**.
- Behavior varies with Blinky's distance from Pac-Man (flanks from Blinky's
  opposite side).

### CLYDE (orange, "pokey" / otoboke, JP name Guzuta "one who lags behind")

- If his distance to Pac-Man is **8 TILES OR MORE**, targets Pac-Man directly
  (like Blinky); if **LESS THAN 8**, targets his **SCATTER corner tile** until
  far enough away again.
  - The distance is the **EUCLIDEAN** distance.
- Can get stuck in an **endless circle** around the 8-tile perimeter if
  Pac-Man stands still.

> All four ghosts move at the **same speed at level start** (Blinky excepted
> once Elroy triggers).

## SCATTER mode

- Each ghost heads to its **assigned home corner** and circles it.
- **Corners** (matched to color scheme): **Blinky top-right, Pinky top-left,
  Inky bottom-right, Clyde bottom-left.**
- **IMPORTANT:** each scatter target is a **FIXED TILE IN DEAD SPACE** on a
  screen edge — **unreachable**. The ghost heads to the nearest corner and
  circles it. The "favorite corner" exists only because of this unreachable
  fixed target. (Ch. 3 Scatter Targets image: **Pinky NW** and **Blinky NE**
  on the top edge, **Clyde SW** and **Inky SE** on the bottom edge.)
- **Eyes target (scatter):** a fixed tile **directly ABOVE THE LEFT SIDE OF
  THE DOOR** to the ghost house.

## FRIGHTENED mode

- All ghosts turn the **same shade of dark blue**, **slow down**, and **wander
  aimlessly**.
- **Direction choice at each intersection:** a **PRNG** generates a
  pseudo-random memory address; the **last few bits** of it select the
  direction to try first. If that direction is not wall-blocked and is not the
  opposite of the current direction, it is accepted; **otherwise the code
  tries the remaining directions in the fixed order UP, LEFT, DOWN, RIGHT**,
  repeating until acceptable.
- **The PRNG is re-seeded (same initial seed)** at the start of each level and
  whenever a life is lost — so **frightened paths are deterministic** per
  level/death (they repeat for patterns).
- Ghosts **flash white briefly** before returning to their previous mode; the
  number of flashes is fixed per level (Table A.1: 5, 5, 5, 5, 5, 5, 5, 5, 3,
  5, 5, 3, 3, 5, 3, 3, –, 3, –).
- Ghosts toggle **white/blue every 14 frames** (28-frame cycle), starting
  **flashes × 28 frames** before the timer expires — so on 1- and 2-second
  levels flashing starts immediately upon eating the energizer.
- Frightened duration per level: see `pac-scale.md` (Table A.1) — non-monotonic
  (6, 5, 4, 3, 2, 5, 2, 2, 1, 5, 2, 1, 1, 3, 1, 1, –, 1, –; L17 and L19+ have no
  frightened state). **From level 19 the ghosts stop turning blue altogether**
  — they still reverse on energizer, but there is no frightened state.

## Eyes / return state

- An eaten ghost's **eyes travel back to the pen**, where the ghost is
  **resurrected** and exits to chase again.
- **Blinky**, when revived, "immediately turns around to leave" (he starts
  outside, so his eyes return to the door and he exits at once).
- **Eyes speed:** flat **15 tiles/s** (constant, level-independent).

## House re-entry rule

- Once a ghost leaves the house it **CANNOT re-enter** unless it is first
  captured (**only disembodied eyes may go home**).

## Ghost house release system

**Initial placement:** Blinky starts **OUTSIDE** (above the door), free
immediately. **Inky left, Pinky middle, Clyde right** inside.

### Per-ghost dot counters (level start)

- Reset at level start; **only one active at a time**; preference order
  **Pinky > Inky > Clyde**.
- The preferred ghost in the house **counts dots**; when its counter
  reaches/exceeds its per-level **DOT LIMIT** it exits immediately and the
  next preferred ghost's counter activates.
- **Dot limits:**
  - **L1:** Pinky 0, Inky 30, Clyde 60
  - **L2:** Pinky 0, Inky 0, Clyde 50
  - **L3+:** all 0 (all three exit immediately at level start)

### After a life is lost

- **Personal counters are disabled** (not reset); a **GLOBAL dot counter** is
  enabled and reset to 0.
- **Pinky released at 7, Inky at 17, Clyde at 32** — but the counter only
  deactivates if **Clyde is IN the house** when it reaches 32. If so, it
  resets to 0, deactivates, and **personal dot limits resume** (Clyde included).
  If Clyde already exited, the counter **keeps counting forever** (it only
  checks 7/17/32).

### No-dot timer

- **Always running**, reset to 0 **whenever Pac-Man eats a dot**.
- **Limit:** 4 s initially, **3 s from level 5**.
- When it reaches the limit, the **most-preferred ghost still in the house is
  FORCED out** and the timer resets to 0.

### Exit direction

- A ghost normally moves **LEFT** after exiting; if the system **changed modes
  one or more times while the ghost was inside**, it moves **RIGHT** on exit.

### Ghost-house exploit

Sacrificing a life, forcing Clyde out via the no-dot timer **before 32 dots**,
then eating energizers keeps the three ghosts **stuck in the house**
indefinitely (the global counter can't deactivate without Clyde present at
32).

## Scatter / chase cycle (timers)

In seconds:

| Mode | Level 1 | Levels 2-4 | Levels 5+ |
|------|---------|------------|-----------|
| Scatter | 7 | 7 | 5 |
| Chase | 20 | 20 | 20 |
| Scatter | 7 | 7 | 5 |
| Chase | 20 | 20 | 20 |
| Scatter | 5 | 5 | 5 |
| Chase | 20 | 1033 | 1037 |
| Scatter | 1/60 | 1/60 | 1/60 |
| Chase | indefinite (all levels) | | |

- **Four scatter periods per level, then chase indefinitely.**
- The **4th scatter at L2+ lasts 1/60 s** — it appears as a simple reversal.
- The **3rd chase** is 20 s on L1, then **"balloons" to 1033 s** (L2-4) /
  **1037 s** (L5+), >17 minutes.
- The scatter/chase timer **RESETS on life lost or level completed.**
- A level **starts (and restarts after death) in the FIRST scatter mode.**
- If ghosts enter **frightened mode, the scatter/chase timer is PAUSED**; on
  expiry they return to the mode they were in before, and the timer resumes.

## Speeds

See `pac-scale.md` (Table A.1): ghost normal, tunnel, and frightened speeds by
level band, plus Blinky Elroy speeds.
