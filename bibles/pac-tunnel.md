# Pac-Man — Tunneling & Wrap

## The two side tunnels

- **Two side tunnels** (left/right edges) with **wrap-around**, on the **middle
  rows.**
- The **tunnel halves are "pink zones"** where **ghosts take a speed
  penalty** (Pac-Man **immune**).
- **Tunnel ghost speed** (Table A.1): L1 40%, L2-4 45%, L5+ 50% — nearly half
  the normal ghost speed (see `pac-scale.md`).

## The "red zones"

- **Two "red zones"**: **horizontal bars immediately above and below the
  ghost house** (Ch. 2 Areas To Exploit image): **ghosts are FORBIDDEN to
  turn upward inside them** — they may only travel **left/right** until they
  exit.
- **Only Pac-Man can use the four upward-facing tunnel entrances.** Ghosts
  can still access these tunnels **from the other end**.
- **Enforced in scatter and chase; IGNORED in frightened mode.**

## Wrap-around

- An actor that exits one edge re-enters the opposite edge on the same row
  (the classic horizontal wrap). This is what makes the side tunnels usable
  by both Pac-Man and ghosts.

## Map context

- The maze occupies **28 x 31 tiles** of the 28 x 36 visible screen (the rest
  is score readout on top and fruit/level counter on the bottom). See
  `pac-scale.md` for the full screen/maze layout.
- The maze is **symmetric**; the 4 energizers sit in the **four corners**; the
  ghost house is dead center with a pink door on top.
