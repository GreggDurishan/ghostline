function loop(time) {
  if (!lastTime) lastTime = time;
  let dt = (time - lastTime) / 1000;
  lastTime = time;
  if (dt > 0.25) dt = 0.25; // clamp to avoid a spiral of death
  accumulator += dt;
  while (accumulator >= CONFIG.STEP) {
    update(CONFIG.STEP);
    accumulator -= CONFIG.STEP;
  }
  render();
  requestAnimationFrame(loop);
}

// Per-level scatter/chase cycle (dossier, seconds). The first two scatters
// are 7 s on L1-4 and 5 s on L5+; the 3rd chase is 20 s on L1, balloons
// to 1033 s (L2-4) / 1037 s (L5+); the 4th scatter is 1/60 s on all
// levels (a plain reversal). After the last phase, chase forever.
function modeCycleForLevel(level) {
  const scatter12 = level <= 4 ? 7 : 5;
  const chase3 = level === 1 ? 20 : level <= 4 ? 1033 : 1037;
  const scatter4 = 1 / 60;
  return [
    { mode: "scatter", dur: scatter12 },
    { mode: "chase",   dur: 20 },
    { mode: "scatter", dur: scatter12 },
    { mode: "chase",   dur: 20 },
    { mode: "scatter", dur: 5 },
    { mode: "chase",   dur: chase3 },
    { mode: "scatter", dur: scatter4 },
  ];
}

// Number of white warning flashes for a level (0 = none, L17/L19+).
function flashesForLevel(level) {
  const f = CONFIG.FRIGHTENED_FLASHES;
  return level <= f.length ? f[level - 1] : 0;
}

// Restart the scatter/chase cycle from the beginning — a level (and a
// post-death round) starts in scatter.
function startModeCycle() {
  modeIndex = 0;
  modeCycle = modeCycleForLevel(game.level);
  game.mode = modeCycle[0].mode;
  modeTimer = modeCycle[0].dur;
}

// Tick the scatter/chase cycle down by one fixed simulation step. When the
// current phase expires, move to the next one; after the last phase the mode
// is chase forever (the timer is left at 0 and no longer ticks).
function updateModeTimer(step) {
  if (modeIndex >= modeCycle.length) return; // chase forever
  modeTimer -= step;
  if (modeTimer > 0) return;
  modeTimer = 0;
  modeIndex++;
  if (modeIndex < modeCycle.length) {
    const newMode = modeCycle[modeIndex].mode;
    if (newMode !== game.mode) {
      // B6 (G20): staggered scatter<->chase reversal — each free (non-house,
      // non-eyes) ghost that is moving obeys a 180-degree reversal only when
      // it enters its next tile (consumed in updateGhost). In-house ghosts
      // are unaffected (they always exit left).
      for (const g of game.entities) {
        if (
          g.type === "ghost" && !g.inHouse && g.state !== "eyes" &&
          (g.dir.dr !== 0 || g.dir.dc !== 0)
        ) {
          g.pendingReverse = true;
        }
      }
    }
    game.mode = newMode;
    modeTimer = modeCycle[modeIndex].dur;
  }
}

function pauseGame() {
  if (game.state !== "playing") return;
  audioPauseMusic();
  audioStopAllLoops();
  const overlay = document.getElementById("pause-overlay");
  if (overlay) overlay.classList.remove("hidden");
  game.state = "paused";
}

function resumeGame() {
  if (game.state !== "paused") return;
  audioResumeMusic();
  audioSyncLoopsFromState();
  const overlay = document.getElementById("pause-overlay");
  if (overlay) overlay.classList.add("hidden");
  game.state = "playing";
}

function update(step) {
  // Paused: no simulation — timer countdowns (ready/death/ghost-eat) and
  // ghost/player updates are all frozen. Resume continues from where it
  // left off (sub-animations freeze while paused — acceptable v1).
  if (game.state === "paused") return;
  // Contact freeze: the player + ghosts are frozen (but still visible) at the
  // moment of contact for ~1 s before the death animation begins.
  if (deathContact > 0) {
    deathContact -= step;
    if (deathContact <= 0) {
      deathContact = 0;
      // Hide the ghosts and begin the hide-gap: the mouth does NOT start
      // opening until the gap elapses, so the death animation plays clearly
      // AFTER the ghosts are hidden (no overlap). The anim is started in the
      // deathPause block below once the hide-gap reaches 0.
      deathPause = deathOpenDuration() + DEATH_HIDE_GAP + DEATH_POOF;
      deathHideGap = DEATH_HIDE_GAP;
    }
    return;
  }
  // Death pause: no simulation (no ghost/player updates) while the death
  // animation plays. The respawn happens in afterDeathPause() when it ends.
  if (deathPause > 0) {
    // RD8: advance the death animation's accumulated sim time (sim-side,
    // not wall-clock) so the anim and deathPause expire together. Runs
    // before startDeathAnim() so the start frame reads age = 0.
    if (deathAnim) deathAnimT += step;
    // Hide-gap: the ghosts are hidden; the player is still visible (frozen
    // captured mouth/facing). Begin the death animation once the gap elapses.
    if (deathHideGap > 0) {
      deathHideGap -= step;
      if (deathHideGap <= 0) {
        deathHideGap = 0;
        audioDeath();
        startDeathAnim(truePosX(player), truePosY(player)); // render-only: wedge-open + poof
      }
    }
    deathPause -= step;
    if (deathPause <= 0) {
      deathPause = 0;
      // RD8: the sim-time anim has run its full duration; clear the render
      // state here. (drawDeathAnim's own age check can no longer fire, since
      // deathAnimT stops advancing along with deathPause.)
      deathAnim = null;
      deathAnimT = 0;
      if (finalDeath) {
        finalDeath = false;
        triggerGameOver();
      } else {
        afterDeathPause();
      }
    }
    return;
  }
  // Ghost-eaten pause: no simulation while the score popup plays. The
  // player and the eaten ghost (becoming eyes) are hidden during it
  // (draw-side, see drawPlayer/drawGhosts).
  if (ghostEatPause > 0) {
    ghostEatPause -= step;
    if (ghostEatPause <= 0) {
      ghostEatPause = 0;
      ghostEatAnim = null;
    }
    return;
  }
  // READY! freeze: no simulation while the READY! text is shown.
  if (readyTimer > 0) {
    readyTimer -= step;
    if (readyTimer <= 0) {
      readyTimer = 0;
      // No player input during READY!: auto-start to the left so the round
      // begins moving as soon as the ghosts start. Input during READY!
      // (held direction or buffer) takes precedence instead.
      if (player && player.dir.dr === 0 && player.dir.dc === 0 &&
          !desiredDir() && !inputBuffer &&
          (isFloor(tileOfY(player.y), tileOfX(player.x) - 1) ||
           isTunnelExit(tileOfY(player.y), tileOfX(player.x) - 1))) {
        player.dir = { dr: 0, dc: -1 };
      }
    }
    return;
  }
  if (game.state === "playing") {
    if (frightenedTimer <= 0) updateModeTimer(step); // paused while frightened
    updateHouseRelease(step); // ghost-house dot counters + no-dot timer
    updatePlayer(player, step);
    // RD5: the player's mouth oscillation + facing are computed once per
    // frame here (sim side) before render(), so render no longer mutates
    // sim state. Wall-clock driven (performance.now()), and frozen (held)
    // whenever the player is not moving — including the 1-frame eating pause
    // and the contact freeze (deathContact > 0). When stopped,
    // playerFacing keeps the last non-zero direction.
    {
      const moving =
        (player.dir.dr !== 0 || player.dir.dc !== 0) && player.pause <= 0
        && deathContact <= 0;
      if (moving) {
        playerMouth = Math.abs(Math.sin((performance.now() / 1000) * 12));
        playerFacing = { dr: player.dir.dr, dc: player.dir.dc };
      }
    }
    for (const g of game.entities) {
      if (g.type === "ghost") updateGhost(g, step);
    }
    checkPellets();
    if (game.state !== "playing") return; // level may have just cleared
    updateFruit(step);
    checkFruit();
    updateFrightened(step);
    checkCollisions();
  } else if (game.state === "levelCleared") {
    updateLevelCleared(step);
  }
  // "start", "gameOver", and "endBug": simulation is stopped.
}
async function init() {
  // Read map mode + level from the querystring (defaults: 80s, level 1).
  const params = new URLSearchParams(window.location.search);
  let diff = params.get("mode");
  if (!MAP_MODES[diff]) diff = DEFAULT_MAP_MODE;
  game.mapMode = diff;

  currentMaps = await loadMaps(diff);

  // 80s reuses its single map for every level 1-256; other map modes
  // have one map per level.
  const maxLevel = (diff === "80s") ? CONFIG.KILL_SCREEN_LEVEL : currentMaps.length;
  let level = parseInt(params.get("level"), 10);
  if (!Number.isInteger(level) || level < 1 || level > maxLevel) {
    level = 1;
  }

  // Populate the UI controls.
  document.getElementById("mapmode-select").value = diff;
  applyGameSpeedDefault(diff);
  populateLevelSelect(level);

  loadLevel(level); // applies the map for the starting level
  resetGame();
  restoreGodMode(); // resetGame cleared godMode; restore the persisted toggle

  // Reflect the loaded map mode + level in the address bar (also
  // normalizes a missing/invalid querystring to the actual defaults).
  syncLevelControls();

  // Wire up events.
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKeyUp);
  const startBtn = document.getElementById("start-btn");
  if (startBtn) startBtn.addEventListener("click", startGame);
  const restartBtn = document.getElementById("restart-btn");
  if (restartBtn) restartBtn.addEventListener("click", restartGame);
  const winBtn = document.getElementById("win-btn");
  if (winBtn) winBtn.addEventListener("click", restartGame);
  const pauseBtn = document.getElementById("pause-btn");
  if (pauseBtn) pauseBtn.addEventListener("click", resumeGame);
  const diffSel = document.getElementById("mapmode-select");
  if (diffSel) diffSel.addEventListener("change", onMapModeChange);
  const levelSel = document.getElementById("map-select");
  if (levelSel) levelSel.addEventListener("change", onLevelChange);

  updateHUD();
  lastTime = 0;
  requestAnimationFrame(loop);
}

init().catch((err) => {
  console.error("GHOSTLINE failed to boot:", err);
});
