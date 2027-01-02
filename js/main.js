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

// The 80s scatter/chase cycle (dossier, seconds). The first two scatters
// are 7 s on L1-4 and 5 s on L5+; the 3rd chase is 20 s on L1, balloons
// to 1033 s (L2-4) / 1037 s (L5+); the 4th scatter is 1/60 s on all
// levels (a plain reversal). After the last phase, chase forever.
function cycleForLevel(level) {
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

// Number of white warning flashes for a level (0 = none: L17 and L19+;
// L18 still flashes 3 times).
function flashesForLevel(level) {
  const f = CONFIG.FRIGHTENED_FLASHES;
  return level <= f.length ? f[level - 1] : 0;
}

// Restart the scatter/chase cycle from the beginning — a level (and a
// post-death round) starts in scatter.
function startModeCycle() {
  modeIndex = 0;
  modeCycle = cycleForLevel(game.level);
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
  // The phase after the last one is chase forever (no duration): the
  // terminal 1/60 s scatter still flips the mode and issues the same
  // reversal as any other scatter<->chase change.
  const newMode = modeIndex < modeCycle.length ? modeCycle[modeIndex].mode : "chase";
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
        g.pendingDir = null; // forced reversal discards the pending decision
      }
    }
  }
  game.mode = newMode;
  if (modeIndex < modeCycle.length) modeTimer = modeCycle[modeIndex].dur;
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
  game.state = "playing"; // before audioSyncLoopsFromState: it gates on state === 'playing'
  audioResumeMusic();
  audioSyncLoopsFromState();
  const overlay = document.getElementById("pause-overlay");
  if (overlay) overlay.classList.add("hidden");
  nudgeAddressBarHide(); // JS-only scroll: re-hide the mobile address bar on resume
}

// Advance render-only popup/burst/flash ages by one sim step. Called in
// update() after the paused check, so popups freeze on pause like
// ghostEatPause/deathPause/readyTimer, and keep running during the
// death/ready/level-clear freezes (sim steps still tick). Expiry
// (nulling) lives here, not in render draw functions.
function advanceRenderAnims(step) {
  if (ghostEatAnim) {
    ghostEatAnim.age += step;
    if (ghostEatAnim.age > CONFIG.GHOST_EATEN_PAUSE) ghostEatAnim = null;
  }
  if (fruitScore) {
    fruitScore.age += step;
    if (fruitScore.age > CONFIG.FRUIT_SCORE_TIME) fruitScore = null;
  }
  if (fruitBurst) {
    fruitBurst.age += step;
    if (fruitBurst.age > 0.7) fruitBurst = null;
  }
  if (levelClearFlash) {
    levelClearFlash.age += step;
    if (levelClearFlash.age >= 1.3) levelClearFlash = null;
  }
}

function update(step) {
  // Paused: no simulation — timer countdowns (ready/death/ghost-eat) and
  // ghost/player updates are all frozen, and render-only popup ages
  // (advanceRenderAnims) are frozen too. Resume continues from where it
  // left off. Wall-clock ambient anims (fruit bob, in-house bob, garble
  // flicker) still run while paused — visual-only, documented v1.
  if (game.state === "paused") return;
  advanceRenderAnims(step);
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
          !desiredDir() && !inputBuffer && !swipeBuffer &&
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
  const mapModeSel = document.getElementById("mapmode-select");
  if (mapModeSel) mapModeSel.value = diff;
  applyGameSpeedDefault(diff);
  populateLevelSelect(level);

  loadLevel(level); // applies the map for the starting level
  resetGame();
  restoreGodMode(); // restore the persisted godMode toggle (resets do not clear it)

  // Reflect the loaded map mode + level in the address bar (also
  // normalizes a missing/invalid querystring to the actual defaults).
  syncLevelControls();

  // Wire up events.
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKeyUp);
  // Hidden tab / window blur: pause a playing game (audio pauses via
  // pauseGame()); resume only via the usual pause button / Space.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && game.state === "playing") pauseGame();
  });
  window.addEventListener("blur", () => {
    if (game.state === "playing") pauseGame();
  });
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

// Boot failure (e.g. map fetch failed): show a visible error in the start
// overlay with a Retry button instead of failing silently.
function showBootError(err) {
  console.error("GHOSTLINE failed to boot:", err);
  const overlay = document.getElementById("start-overlay");
  if (!overlay) return;
  const title = overlay.querySelector(".overlay-title");
  const subtitle = overlay.querySelector(".overlay-subtitle");
  const startBtn = document.getElementById("start-btn");
  if (title) title.textContent = "Failed to load";
  if (subtitle) {
    subtitle.textContent = "The map data could not be loaded. Please retry.";
  }
  if (startBtn) {
    startBtn.textContent = "Retry";
    startBtn.addEventListener("click", () => location.reload());
  }
}

init().catch(showBootError);
