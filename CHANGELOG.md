# Changelog

All notable changes to GHOSTLINE are documented here. Versions are
annotated SemVer git tags (`vMAJOR.MINOR.PATCH`); pre-1.0, breaking
changes are still cheap. This history starts from the current release;
the changelog is updated only as part of performing a release.

## [0.2.0] - 2027-01-01

### Added

- Installable as an app (PWA manifest and icons).
- Mobile layout that fills the screen, locks zoom, lets the browser address bar hide, and handles touch reliably.
- Header sits above the canvas on narrow screens and beside it on tall screens, with the game canvas centered.
- Touch joystick shows the direction you're aiming while dragging; releasing holds that direction for up to five tiles.
- Music demo: sheet music that scales to the screen, playback that follows the sound clock, and seeking by beat.
- Stricter map-generator checks before a new map is accepted.

### Changed

- Keyboard: holding a turn direction outranks going straight, and the latest held reversal wins.
- Touch joystick: reversal takes priority; a turn only counts when dragged firmly enough, otherwise it keeps going straight.
- Ghosts decide their next turn a tile ahead and keep chasing after the final scatter.
- Panel shortcuts now include Esc, ?, M, N, Y and T, and panels scroll when focused.
- Music restarts properly when resuming or unmuting after a muted start.
- Map generator now uses left/right tunnels only, with fixed generator choices, edge wall joins handled symmetrically, and power pellets preserved.
- Music demo lead sound is smoother and timing is more stable.

### Fixed

- Bugs found in code review.
- Music demo stops the old song when loading a new file.
- Map generator small bugs and leftover unused code removed.
- Game documentation and info panels corrected to match how the game actually behaves.

## [0.1.0] - 2027-01-01

First versioned release.

### Added

- Initial GHOSTLINE release: game code, maps (80s, easy, medium, hard,
  ghosthouse), `bibles/` (gamebible and pacbible), map generator
  (`mapgen/`), and the music demo (`music/`).

### Changed

- README update: screenshots, repository layout, and credits.
- Vignettes removed.
- Info-panel accuracy sync from the main project.

### Fixed

- Music demo loads the song list from a `songs.json` manifest instead of
  fetching a directory listing (static hosts do not serve listings).
