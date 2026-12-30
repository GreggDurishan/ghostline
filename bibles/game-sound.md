# Sound — GHOSTLINE (`js/audio.js`)

- One shared `AudioContext`, created on first trigger (no gesture check
  enforced). Two buses: `musicBus` through a dynamics compressor, `sfxBus`
  direct. Gain = `muted ? 0 : pct/100 * busScale` (music scale 0.8, SFX
  scale 0.9). Every trigger is guarded — audio can never break the
  simulation; a muted bus makes triggers no-ops, except `audioStartSiren`,
  which increments `sirenRefcount` before the muted check.
- **Persisted settings** (`ghostline-audio-settings`, JSON, type-checked restore, save on every slider/mute change): defaults music 20% / SFX 100%, both unmuted. Settings are not reset by `resetGame`/`restartGame`. `window.__audio` exposes playing/paused, volumes, muted flags, `frightenedLoops`/`sirenLoops` (0/1 booleans) plus `sirenRefcount`, and music prepared/BPM for verification.
- **Music:** single ABC file `music/Gasper Nali - Abale Ndikuwuzeni.abc`, fetched lazily on first Start and parsed once (`parseMidi` → `prepare` → `scheduleAll`). Drum (pitch-dropping sine, soft-clip drive, plus lowpass-1800 Hz noise click 0.04 s, peak `vel * 0.45`, sine 170→32 Hz in 0.1 s), Ins voice (custom `PeriodicWave` at pitch/8 — 3 octaves down — with soft-clip drive), square lead. Playing-only, looping at 95% tempo; loop length snapped to the nearest whole beat (beat derived from the exact conductor tempo), restart on the beat grid with lead-time scheduling, so the repeat starts at the nearest beat to the song end. Starts on Start and on `restartGame` (new game after game over / end bug), loops while playing, pauses (position preserved) on pause, at death contact, and at level clear, resumes on resume/respawn and when the next level starts, stops on game over, end bug, and reset.
- **Trigger table:**

| Event | Sound |
|---|---|
| Start (`startGame`) / new game after loss (`restartGame`) | music start |
| Regular pellet (`checkPellets`) | Sub-pop: sine 150→60 Hz, 0.11 s, peak 0.30 |
| Power pellet (`activateFrightened`, dur > 0) | Frightened loop: saw 330 Hz, LFO sine 8 Hz, depth 20, gate 0.05 |
| Frightened expiry (`updateFrightened`) | frightened loop stop |
| Death contact (`killPlayer`) | frightened loop stop + music pause |
| Death animation (`audioDeath` in `update`, immediately before `startDeathAnim`) | Wobble fall: saw 600→60 Hz, 1.6 s, peak 0.16, vibrato 9 Hz / depth 45 |
| Ghost eaten (`checkCollisions`, frightened branch) | Gulp-pop: sine 700→120 (0.12 s) →1000 (0.32 s), 0.45 s envelope, peak 0.3; ghost-return siren start: sawtooth 400 Hz, LFO sine 1.8 Hz, depth 240, gate 0.07 |
| Eyes arrive (`ghostEyesArrived`) | siren stop when no eyes remain (refcount) |
| Fruit (`checkFruit`) | Square arpeggio: [523, 659, 784, 1047], 0.06 s steps, peak 0.18 |
| Level clear (`checkLevelClear`, non-kill branch) | music pause + chord fanfare: I-IV-V-I block chords, 0.28 s apart, square, peak 0.1; 0.24 s non-final chords, 0.6 s final (4 notes) |
| Next level (`updateLevelCleared`) | music resume |
| Pause/resume (`pauseGame`/`resumeGame`) | music pause/resume; loops stopped/restarted from state (`frightenedTimer > 0`, any eyes) |
| Game over / end bug / reset (`triggerGameOver`, `startEndBug`, `resetGameState`) | music and all loops stop |

- **Loop rules:** frightened loop is one shared loop while frightened; ghost-return siren is one shared refcounted loop while any ghost is in eyes state. Only pause/resume and SFX-unmute re-derive loops from state (`audioSyncLoopsFromState`); frightened and siren starts are triggered directly in `activateFrightened` / `checkCollisions`.
