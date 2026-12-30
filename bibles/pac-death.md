# Pac-Man — Death & Respawn

## What happens on capture

- **A life is lost**, **ghosts are returned to the pen**, a **new Pac-Man is
  placed at the starting position**, and **play continues.**
- **No lives left → game over** (see `pac-levels.md`).
- The death animation frames are not specified.

## READY! text

- **"READY!" text is shown below the ghost house** at **level start / after a
  death**.
- **Duration is not specified** (a short freeze before play resumes).
- **When the READY! text disappears and no input is given, Pac-Man starts
  moving to the left** — the round begins and the ghosts start moving.

## Ghost reset on death

- All ghosts are **returned to the pen** (see the house release system in
  `pac-ghosts.md`):
  - Blinky starts **OUTSIDE** (above the door), free immediately.
  - **Inky left, Pinky middle, Clyde right** inside.
  - After a life is lost, the **personal dot counters are disabled** and a
    **GLOBAL dot counter** is enabled (Pinky 7, Inky 17, Clyde 32; see
    `pac-ghosts.md`).
- The **scatter/chase timer RESETS** on life lost; the level **restarts in the
  FIRST scatter mode.**
- **Blinky's Elroy is SUSPENDED** after a death until Clyde exits the house
  (see `pac-ghosts.md`).
- The **frightened PRNG is re-seeded (same seed)** on each death, so frightened
  paths repeat (see `pac-ghosts.md`).

## The ghost bug (eaten at the pen door)

- **Eating a ghost at the exact moment it is leaving the pen** (easiest with
  **Clyde**, as its lower edge passes through the door) makes the **eyes
  return to the pen** and the **regenerated ghost immediately move straight
  UP through the maze walls**; it **wraps top-to-bottom** and keeps going up,
  **ignoring walls**, until it **re-enters the pen** and resumes normal
  behavior.
- **If that ghost is eaten again**, its **eyes move out-of-sync with the maze**
  and **may stay lost until the level completes.**

## Pac-Man respawn position

- Pac-Man is replaced at the **starting position** (bottom of the maze; see
  `pac-player.md` for the exact half-tile spawn offset).
