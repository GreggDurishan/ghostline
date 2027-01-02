# Pac-Man — Scale, Frame & Speed Basis

The original game is defined in **fractions of an 8-px tile**, so its behavior
is scale-independent: any canvas tile size `T` reproduces the game by scaling
every native value by `T/8`.

## Frame basis

- **Native refresh rate:** 60.606061 Hz. One "frame" = 1/60.606061 s ≈ 16.33
  ms.
- **100% speed** = **75.75757625 pixels/sec** = **1.25 px/frame** at the
  native 60.606061 Hz rate.
- The arcade game is effectively ~60 fps; all "frame" values here are per
  native frame.
- **Native board:** 28 x 31 tiles of 8 px = **224 x 248 px**.
- **Native screen:** **224 x 288 px** = **28 x 36 tiles** of 8 px (the
  board plus the score readout on top and the fruit/level counter on the
  bottom).
- **Scale formula:** `canvas_speed = native_speed * (tile_size / 8)`. At 4x
  (32-px tiles), multiply native px/frame by 4.
- Use **floats** for positions/speeds; delta-time movement (`px/sec * dt`) for
  display-rate independence.

## Speed-percentage map

Speeds are expressed as **percentages of the 100% maximum**, mapping exactly
onto native px/frame values with Pac-Man max = 1.25 px/frame (100%):

| % | native px/frame |
|----|-----------------|
| 40% | 0.5 |
| 45% | 0.5625 |
| 50% | 0.625 |
| 55% | 0.6875 |
| 60% | 0.75 |
| 75% | 0.9375 |
| 80% | 1.0 |
| 85% | 1.0625 |
| 90% | 1.125 |
| 95% | 1.1875 |
| 100% | 1.25 |

So "100% speed" = 1.25 px/frame native = 5.0 px/frame at a 4x canvas.

## Hardware (Appendix C)

- **CPU:** Z80A at **3.072 MHz**; **ROM:** 16K (four 4K chips); **RAM:**
  almost 2K; **display:** 224 x 288, **16 colours**, 60.61 Hz, **eight
  16 x 16 hardware sprites**; **controls:** one 4-way joystick.

## Sub-pixel movement

The Z-80 CPU cannot move a sprite by a fixed integer each frame because speeds
vary by level/state. Each character therefore has a **sub-pixel position
accumulator** (fractional pixel counter):

- Base 100% speed ≈ **1.26 px/frame** (75.75 px/s at 60.61 Hz).
- Each frame, the character's speed value is **added** to the fractional
  accumulator. Whenever the accumulator overflows a whole-pixel threshold, the
  integer X or Y coordinate advances by 1 pixel (or 2 pixels on very fast
  frames).
- This is why an entity can sit at **any pixel**, not just tile centers.

## Table A.1 — Level specifications

Header note: **"100% speed = 75.75757625 pixels/sec."** (That is ~1.2626
px/frame at 60 fps; the percentages below are the authoritative values.)

Columns:
`Lvl | Bonus Symbol | Bonus Pts | PM Speed | PM Dots Speed | Ghost Speed |
Ghost Tunnel Speed | Elroy1 Dots Left | Elroy1 Speed | Elroy2 Dots Left |
Elroy2 Speed | Fright PM Speed | Fright PM Dots Speed | Fright Ghost Speed |
Fright Time (sec) | # of Flashes`

| Lvl | Symbol | Pts | PM | PM Dots | Gh | Gh Tunn | E1 Lft | E1 Spd | E2 Lft | E2 Spd | F PM | F PM Dots | F Gh | F Time | Flashes |
|----|---------|-----|-----|---------|-----|---------|--------|--------|--------|--------|------|-----------|------|--------|---------|
| 1 | Cherries | 100 | 80% | ~71% | 75% | 40% | 20 | 80% | 10 | 85% | 90% | ~79% | 50% | 6 | 5 |
| 2 | Strawberry | 300 | 90% | ~79% | 85% | 45% | 30 | 90% | 15 | 95% | 95% | ~83% | 55% | 5 | 5 |
| 3 | Peach | 500 | 90% | ~79% | 85% | 45% | 40 | 90% | 20 | 95% | 95% | ~83% | 55% | 4 | 5 |
| 4 | Peach | 500 | 90% | ~79% | 85% | 45% | 40 | 90% | 20 | 95% | 95% | ~83% | 55% | 3 | 5 |
| 5 | Apple | 700 | 100% | ~87% | 95% | 50% | 40 | 100% | 20 | 105% | 100% | ~87% | 60% | 2 | 5 |
| 6 | Apple | 700 | 100% | ~87% | 95% | 50% | 50 | 100% | 25 | 105% | 100% | ~87% | 60% | 5 | 5 |
| 7 | Grapes | 1000 | 100% | ~87% | 95% | 50% | 50 | 100% | 25 | 105% | 100% | ~87% | 60% | 2 | 5 |
| 8 | Grapes | 1000 | 100% | ~87% | 95% | 50% | 50 | 100% | 25 | 105% | 100% | ~87% | 60% | 2 | 5 |
| 9 | Galaxian | 2000 | 100% | ~87% | 95% | 50% | 60 | 100% | 30 | 105% | 100% | ~87% | 60% | 1 | 3 |
| 10 | Galaxian | 2000 | 100% | ~87% | 95% | 50% | 60 | 100% | 30 | 105% | 100% | ~87% | 60% | 5 | 5 |
| 11 | Bell | 3000 | 100% | ~87% | 95% | 50% | 60 | 100% | 30 | 105% | 100% | ~87% | 60% | 2 | 5 |
| 12 | Bell | 3000 | 100% | ~87% | 95% | 50% | 80 | 100% | 40 | 105% | 100% | ~87% | 60% | 1 | 3 |
| 13 | Key | 5000 | 100% | ~87% | 95% | 50% | 80 | 100% | 40 | 105% | 100% | ~87% | 60% | 1 | 3 |
| 14 | Key | 5000 | 100% | ~87% | 95% | 50% | 80 | 100% | 40 | 105% | 100% | ~87% | 60% | 3 | 5 |
| 15 | Key | 5000 | 100% | ~87% | 95% | 50% | 100 | 100% | 50 | 105% | 100% | ~87% | 60% | 1 | 3 |
| 16 | Key | 5000 | 100% | ~87% | 95% | 50% | 100 | 100% | 50 | 105% | 100% | ~87% | 60% | 1 | 3 |
| 17 | Key | 5000 | 100% | ~87% | 95% | 50% | 100 | 100% | 50 | 105% | – | – | – | – | – |
| 18 | Key | 5000 | 100% | ~87% | 95% | 50% | 100 | 100% | 50 | 105% | 100% | ~87% | 60% | 1 | 3 |
| 19 | Key | 5000 | 100% | ~87% | 95% | 50% | 120 | 100% | 60 | 105% | – | – | – | – | – |
| 20 | Key | 5000 | 100% | ~87% | 95% | 50% | 120 | 100% | 60 | 105% | – | – | – | – | – |
| 21+ | Key | 5000 | 90% | ~79% | 95% | 50% | 120 | 100% | 60 | 105% | – | – | – | – | – |

### Notes on the table

- **Frightened time is NON-MONOTONIC:** 6, 5, 4, 3, 2, 5, 2, 2, 1, 5, 2, 1, 1,
  3, 1, 1, –, 1, – (L17 and L19+ have **no** frightened state; L18 has 1 s).
  Do not smooth it.
- **"# of Flashes"** (white warning flashes before returning to normal): 5, 5,
  5, 5, 5, 5, 5, 5, 3, 5, 5, 3, 3, 5, 3, 3, –, 3, – (L17/L19+ none).
- **Elroy 1 speed** always equals Pac-Man's normal speed for that level;
  **Elroy 2 speed** is 105% (L5+) / 85% (L1) / 95% (L2-4) — i.e. 5% above
  Pac-Man.
- **Elroy dot-left thresholds per level:**
  - Elroy 1: L1 20, L2 30, L3-5 40, L6-8 50, L9-11 60, L12-14 80, L15-18 100,
    L19+ 120.
  - Elroy 2: L1 10, L2 15, L3-5 20, L6-8 25, L9-11 30, L12-14 40, L15-18 50,
    L19+ 60.
- **Fruit names:** Cherries, Strawberry, Peach, Apple, Grapes, Galaxian, Bell,
  Key.

### Native px/frame equivalents

- Pac-Man: L1 1.0 | L2-4 1.125 | L5-20 1.25 | L21+ 1.125
- Ghost normal: L1 0.9375 | L2-4 1.0625 | L5+ 1.1875
- Ghost fright: L1 0.625 | L2-4 0.6875 | L5+ 0.75
- Ghost tunnel: L1 0.5 | L2-4 0.5625 | L5+ 0.625
- Pac-Man while ghosts frightened: L1 1.125 | L2-4 1.1875 | L5-20 1.25 | L21+
  unchanged

### Speed relationships

- Ghost normal speed is **slightly slower than Pac-Man's until level 21**,
  after which ghosts are **faster** than Pac-Man.
- **Tunnel:** ghost speed cut nearly in half.
- **Frightened:** much slower; on L1-4 Pac-Man also speeds up (see
  `pac-player.md`).
- **Blinky speed-up states ("Cruise Elroy"):** Triggers on dots **remaining**:
  L1 at 20 remaining (speed-up 1 = Pac-Man's speed) and 10 remaining
  (speed-up 2 > Pac-Man); later levels trigger earlier (more dots remaining).
  While Elroy, Blinky also chases during scatter periods. After a death, Elroy
  is suspended until Clyde exits the house.
- **Eyes speed:** flat **15 tiles/s** (constant, level-independent).
