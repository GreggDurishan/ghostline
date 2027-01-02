# Sound — GHOSTLINE (`js/audio.js`)

- One shared `AudioContext`, created and resumed on first trigger;
  music start/resume primes it synchronously via `audioEnsureCtx()`
  (Start, restart, music unmute, resume/respawn), before any async fetch.
  Two buses: `musicBus` through a dynamics compressor, `sfxBus`
  direct. Gain = `muted ? 0 : pct/100 * busScale` (music scale 0.8, SFX
  scale 0.9). Every trigger is guarded — audio can never break the
  simulation; a muted bus makes triggers no-ops, except `audioStartSiren`,
  which increments `sirenRefcount` before the muted check.
- **Persisted settings** (`ghostline-audio-settings`, JSON, type-checked restore, save on every slider/mute change): defaults music 20% / SFX 100%, both unmuted. Settings are not reset by `resetGame`/`restartGame`. `window.__audio` exposes playing/paused, volumes, muted flags, `frightenedLoops`/`sirenLoops` (0/1 booleans) plus `sirenRefcount`, and music prepared/BPM for verification.
- **Music:** single ABC file `music/Gasper Nali - Abale Ndikuwuzeni.abc`, fetched lazily on first Start and parsed once (`parseMidi` → `prepare` → `scheduleAll`). Notes are sorted by start time; scheduling is chunked lookahead (0.5 s window, immediate first tick, then 25 ms tick, each note scheduled once, full gate/tail preserved) instead of scheduling the whole song at once. Drum: sine 170→32 Hz in 0.1 s through soft-clip drive, peak `vel * 0.85`, decay clamped 0.5–1.0 s, plus lowpass-1800 Hz noise click 0.04 s, peak `vel * 0.45`, decay 0.02 s. Ins voice: custom `PeriodicWave` (harmonics `i^-0.5`) at pitch/8 — 3 octaves down — with soft-clip drive, peak `vel * 0.32`, gate `dur * scale`, tail +0.8 s. Square lead: peak `vel * 0.26`, gate `dur * scale * 0.85`, through a 3500 Hz lowpass (Q 0.7). Playing-only, looping at 95% tempo; loop length snapped to the nearest whole beat (beat derived from the exact conductor tempo), restart on the beat grid with lead-time scheduling, so the repeat starts at the nearest beat to the song end. Starts on Start and on `restartGame` (new game after game over / end bug), loops while playing, pauses (position preserved) on pause, at death contact, and at level clear, resumes on resume/respawn and when the next level starts, stops on game over, end bug, and reset.
- **Trigger table:**

| Event | Sound |
|---|---|
| Start (`startGame`) / new game after loss (`restartGame`) | music start |
| Regular pellet (`checkPellets`) | Sub-pop: sine 150→60 Hz, 0.11 s, peak 0.30 |
| Power pellet (`activateFrightened`, dur > 0) | Frightened loop: saw 330 Hz, LFO sine 8 Hz, depth 20, gate 0.05 |
| Frightened expiry (`updateFrightened`) | frightened loop stop |
| Death contact (`killPlayer`) | frightened + siren loop stop + music pause |
| Death animation (`audioDeath` in `update`, immediately before `startDeathAnim`) | Wobble fall: saw 600→60 Hz, 1.6 s, peak 0.16, vibrato 9 Hz / depth 45 |
| Ghost eaten (`checkCollisions`, frightened branch) | Gulp-pop: sine 700→120 (0.12 s) →1000 (0.32 s), 0.45 s envelope, peak 0.3; ghost-return siren start: sawtooth 400 Hz, LFO sine 1.8 Hz, depth 240, gate 0.07 |
| Eyes arrive (`ghostEyesArrived`) | siren stop when no eyes remain (refcount) |
| Fruit (`checkFruit`) | Square arpeggio: [523, 659, 784, 1047], 0.06 s steps, peak 0.18 |
| Level clear (`checkLevelClear`, non-kill branch) | music pause + chord fanfare: I-IV-V-I block chords, 0.28 s apart, square, peak 0.1; 0.24 s non-final chords, 0.6 s final (4 notes) |
| Next level (`updateLevelCleared`) | music resume |
| Pause/resume (`pauseGame`/`resumeGame`) | music pause/resume (resume starts fresh if music never started, e.g. muted at start); loops stopped/restarted from state (`frightenedTimer > 0`, any eyes) |
| Music unmute (`wireAudioRow`) while playing | music resume if paused, else start if not playing |
| Game over / end bug / reset (`triggerGameOver`, `startEndBug`, `resetGameState`) | music and all loops stop |

- **Loop rules:** frightened loop is one shared loop while frightened; ghost-return siren is one shared refcounted loop while any ghost is in eyes state. Only pause/resume and SFX-unmute re-derive loops from state (`audioSyncLoopsFromState`); frightened and siren starts are triggered directly in `activateFrightened` / `checkCollisions`.
