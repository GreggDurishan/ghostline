function startGame() {
  if (game.state !== "start") return;
  closeInfoPanel(); // auto-collapse the info panel on start
  closeControlsPanel(); // auto-collapse the controls panel on start
  const overlay = document.getElementById("start-overlay");
  if (overlay) overlay.classList.add("hidden");
  // Player and ghosts were already placed at their map start positions by
  // resetGame(); just begin the simulation.
  game.state = "playing";
  readyTimer = CONFIG.READY_TIME; // show READY! at the start of the round
  audioStartMusic();
}

const KEY_DIRS = {
  ArrowUp: { dr: -1, dc: 0 },
  ArrowDown: { dr: 1, dc: 0 },
  ArrowLeft: { dr: 0, dc: -1 },
  ArrowRight: { dr: 0, dc: 1 },
  w: { dr: -1, dc: 0 },
  s: { dr: 1, dc: 0 },
  a: { dr: 0, dc: -1 },
  d: { dr: 0, dc: 1 },
  W: { dr: -1, dc: 0 },
  S: { dr: 1, dc: 0 },
  A: { dr: 0, dc: -1 },
  D: { dr: 0, dc: 1 },
};

// Held direction keys, in press order. The most recently pressed direction
// that is still held is the desired direction (null when none is held).
let heldDirs = [];
let cheatBuf = ""; // secret "iddqd" toggle buffer (last 5 single-char keys)

// 1-step input buffer (player only): a pressed direction that is not
// immediately applicable is remembered here and applied at the next tile
// center if the tile in that direction is open. Latest press wins (a new
// buffer overwrites an older one). Cleared on successful application, by a
// new press, and on every player (re)spawn (death, level start, restart,
// reset — see spawnPlayer). Ghosts never buffer.
let inputBuffer = null;

function desiredDir() {
  if (joystick && (joystick.h || joystick.v)) {
    // Joystick active: the dominant axis (larger displacement) wins.
    if (joystick.h && joystick.v) return joystick.hMag >= joystick.vMag ? joystick.h : joystick.v;
    return joystick.h || joystick.v;
  }
  return heldDirs.length ? heldDirs[heldDirs.length - 1] : null;
}

// Joystick intent as an ordered candidate list for the player's current
// direction (re-evaluated per frame; never buffered). Moving: reversal
// (parallel axis opposite current dir) first, then the perpendicular axis,
// then the parallel axis (continuation). Stopped: the larger-magnitude
// axis first, then the other. Single-axis is trivial.
function joystickCandidates(curDir) {
  if (!joystick || (!joystick.h && !joystick.v)) return [];
  const axes = [];
  if (joystick.h) axes.push({ dir: joystick.h, mag: joystick.hMag, axis: "h" });
  if (joystick.v) axes.push({ dir: joystick.v, mag: joystick.vMag, axis: "v" });
  if (!curDir || (curDir.dr === 0 && curDir.dc === 0)) {
    axes.sort((a, b) => (b.mag - a.mag) || (a.axis === "h" ? -1 : 1));
    return axes.map((a) => a.dir);
  }
  const parallelAxis = curDir.dc !== 0 ? "h" : "v";
  const perpAxis = curDir.dc !== 0 ? "v" : "h";
  const find = (axis) => axes.find((a) => a.axis === axis);
  const parallel = find(parallelAxis);
  const perp = find(perpAxis);
  const out = [];
  if (parallel && parallel.dir.dr === -curDir.dr && parallel.dir.dc === -curDir.dc) out.push(parallel.dir);
  if (perp) out.push(perp.dir);
  if (parallel && !out.includes(parallel.dir)) out.push(parallel.dir);
  return out;
}

// True when a pressed direction can be committed right now, without the
// 1-step buffer: starting to move from a stop (the tile in that direction
// is open), continuing the current direction, or a 180-degree reversal
// (which the existing steering commits immediately from the current
// position). A perpendicular turn while moving is NOT immediately
// applicable — it can only commit at a tile center — so it is buffered.
function isDirImmediatelyApplicable(dir) {
  if (!player) return false;
  if (player.dir.dr === 0 && player.dir.dc === 0) {
    // Stopped: applicable when the tile in that direction is open.
    // Derive the current tile from the native-pixel position.
    return isFloor(tileOfY(player.y) + dir.dr, tileOfX(player.x) + dir.dc);
  }
  // Moving: same direction (a no-op) or a reversal (commits immediately).
  if (dir.dr === player.dir.dr && dir.dc === player.dir.dc) return true;
  if (dir.dr === -player.dir.dr && dir.dc === -player.dir.dc) return true;
  return false;
}

function onKey(e) {
  // Space: close an open overlay panel first (info or controls — closing
  // resumes a panel-paused game), then start from the start screen,
  // pause/resume during play, and "play again" from a terminal state
  // (gameOver / endBug) — the same action as the Start Over button.
  if (e.key === " " || e.code === "Space") {
    const infoOpen = document.getElementById("info-panel").classList.contains("open");
    const controlsOpen = document.getElementById("controls-panel").classList.contains("open");
    if (infoOpen || controlsOpen) {
      e.preventDefault();
      if (!e.repeat) {
        if (infoOpen) closeInfoPanel();
        else closeControlsPanel();
      }
      return;
    }
    if (game.state === "gameOver" || game.state === "endBug") {
      e.preventDefault();
      if (!e.repeat) restartGame();
    } else if (game.state === "start") {
      e.preventDefault();
      if (!e.repeat) startGame();
    } else if (game.state === "playing") {
      e.preventDefault();
      if (!e.repeat) pauseGame();
    } else if (game.state === "paused") {
      e.preventDefault();
      if (!e.repeat) resumeGame();
    }
    return;
  }
  // M toggles the settings (controls) menu, ? toggles the info menu.
  if (e.key.toLowerCase() === "m" || e.key === "?") {
    if (!e.repeat) {
      const infoOpen = document.getElementById("info-panel").classList.contains("open");
      const controlsOpen = document.getElementById("controls-panel").classList.contains("open");
      if (e.key === "?") {
        if (infoOpen) closeInfoPanel();
        else openInfoPanel();
      } else {
        if (controlsOpen) closeControlsPanel();
        else openControlsPanel();
      }
    }
    return;
  }
  // Secret "iddqd" toggle: last 5 single-char keys (case-insensitive,
  // auto-repeat ignored). Toggle only while playing/paused with no panel
  // open; otherwise a completed "iddqd" is ignored (buffer still accumulates).
  if (!e.repeat && e.key.length === 1) {
    cheatBuf = (cheatBuf + e.key.toLowerCase()).slice(-5);
    if (cheatBuf === "iddqd") {
      cheatBuf = "";
      const infoOpen = document.getElementById("info-panel").classList.contains("open");
      const controlsOpen = document.getElementById("controls-panel").classList.contains("open");
      if ((game.state === "playing" || game.state === "paused") && !infoOpen && !controlsOpen) {
        godMode = !godMode;
        saveGodMode();
      }
    }
  }
  const dir = KEY_DIRS[e.key];
  if (!dir) return;
  e.preventDefault();
  // Contract: any direction key starts the game from the start state.
  if (game.state === "start") startGame();
  if (e.repeat) return; // ignore auto-repeat
  heldDirs.push(dir);
  // 1-step input buffer (player only): a press that is not immediately
  // applicable is buffered (latest press wins) and applied at the next tile
  // center if open there. A press that IS immediately applicable commits
  // through the existing steering and clears any stale buffer.
  if (isDirImmediatelyApplicable(dir)) {
    inputBuffer = null;
  } else {
    inputBuffer = dir;
  }
}

function onKeyUp(e) {
  const dir = KEY_DIRS[e.key];
  if (!dir) return;
  // Remove the most recent matching held direction.
  for (let i = heldDirs.length - 1; i >= 0; i--) {
    if (heldDirs[i].dr === dir.dr && heldDirs[i].dc === dir.dc) {
      heldDirs.splice(i, 1);
      break;
    }
  }
}

// Floating virtual joystick (touch/pointer): touching down on the canvas
// while playing sets a temporary anchor; dragging past the deadzone
// registers each axis independently (an axis is active at JOYSTICK_AXIS_PX
// displacement, total displacement at JOYSTICK_DEADZONE_PX), so a diagonal
// drag holds both axes. Intent is re-evaluated per frame from the held
// h/v (joystickCandidates), not fed into inputBuffer. Rolling the thumb
// around the anchor changes axes without re-touching. Single active
// pointer only; a second finger is ignored. The DOM indicator (base
// plate + stick + knob) shows the anchor and clamped displacement.
const JOYSTICK_DEADZONE_PX = 24;
const JOYSTICK_AXIS_PX = 12;
const JOYSTICK_TRAVEL_PX = 48;
let joystick = null; // { pointerId, anchorX, anchorY, h, v, hMag, vMag } or null

const joystickBaseEl = document.getElementById("joystick-base");
const joystickStickEl = document.getElementById("joystick-stick");
const joystickKnobEl = document.getElementById("joystick-knob");
const gameAreaEl = document.getElementById("game-area");

function positionJoystick(relX, relY, dx, dy) {
  if (!joystickBaseEl || !joystickKnobEl || !gameAreaEl) return;
  // Base ring: 96 px diameter (2x travel) centred on the anchor.
  joystickBaseEl.style.display = "block";
  joystickBaseEl.style.left = (relX - JOYSTICK_TRAVEL_PX) + "px";
  joystickBaseEl.style.top = (relY - JOYSTICK_TRAVEL_PX) + "px";
  // Knob: 40 px circle, displacement clamped to the travel radius.
  const dist = Math.hypot(dx, dy);
  let kx = dx, ky = dy;
  if (dist > JOYSTICK_TRAVEL_PX) {
    const scale = JOYSTICK_TRAVEL_PX / dist;
    kx = dx * scale;
    ky = dy * scale;
  }
  // Stick: lever from the anchor to the knob, anchored at its left end.
  if (joystickStickEl) {
    const clampedDist = Math.hypot(kx, ky);
    joystickStickEl.style.display = "block";
    joystickStickEl.style.left = relX + "px";
    joystickStickEl.style.top = (relY - 3) + "px";
    joystickStickEl.style.width = clampedDist + "px";
    joystickStickEl.style.transform = "rotate(" + (Math.atan2(ky, kx) * 180 / Math.PI) + "deg)";
  }
  joystickKnobEl.style.display = "block";
  joystickKnobEl.style.left = (relX + kx - 20) + "px";
  joystickKnobEl.style.top = (relY + ky - 20) + "px";
  joystickKnobEl.classList.toggle("dim", !joystick.h && !joystick.v);
}

function endJoystick() {
  joystick = null;
  if (joystickBaseEl) joystickBaseEl.style.display = "none";
  if (joystickStickEl) joystickStickEl.style.display = "none";
  if (joystickKnobEl) {
    joystickKnobEl.style.display = "none";
    joystickKnobEl.classList.remove("dim");
  }
}

function onJoystickDown(e) {
  if (game.state !== "playing" || joystick) return;
  joystick = { pointerId: e.pointerId, anchorX: e.clientX, anchorY: e.clientY, h: null, v: null, hMag: 0, vMag: 0 };
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* synthetic/non-active pointer */ }
  if (gameAreaEl) {
    const rect = gameAreaEl.getBoundingClientRect();
    positionJoystick(e.clientX - rect.left, e.clientY - rect.top, 0, 0);
  }
}

function onJoystickMove(e) {
  if (!joystick || e.pointerId !== joystick.pointerId) return;
  if (game.state !== "playing") { endJoystick(); return; }
  const dx = e.clientX - joystick.anchorX;
  const dy = e.clientY - joystick.anchorY;
  if (Math.hypot(dx, dy) >= JOYSTICK_DEADZONE_PX) {
    // Each axis independently: active at JOYSTICK_AXIS_PX displacement.
    joystick.h = Math.abs(dx) >= JOYSTICK_AXIS_PX
      ? (dx < 0 ? { dr: 0, dc: -1 } : { dr: 0, dc: 1 }) : null;
    joystick.hMag = Math.abs(dx);
    joystick.v = Math.abs(dy) >= JOYSTICK_AXIS_PX
      ? (dy < 0 ? { dr: -1, dc: 0 } : { dr: 1, dc: 0 }) : null;
    joystick.vMag = Math.abs(dy);
  }
  // Inside the deadzone keep previous h/v (no change); knob still tracks thumb.
  if (gameAreaEl) {
    const rect = gameAreaEl.getBoundingClientRect();
    positionJoystick(joystick.anchorX - rect.left, joystick.anchorY - rect.top, dx, dy);
  }
}

function onJoystickUp(e) {
  if (!joystick || e.pointerId !== joystick.pointerId) return;
  endJoystick();
}

if (canvas) {
  canvas.addEventListener("pointerdown", onJoystickDown);
  canvas.addEventListener("pointermove", onJoystickMove);
  canvas.addEventListener("pointerup", onJoystickUp);
  canvas.addEventListener("pointercancel", onJoystickUp);
}

// Populate the Level dropdown: options 1..256, value = the level number.
// The options are identical for every map mode, so this runs once on init.
function populateLevelSelect(selectedLevel) {
  const sel = document.getElementById("map-select");
  sel.innerHTML = "";
  for (let n = 1; n <= 256; n++) {
    const opt = document.createElement("option");
    opt.value = n;
    opt.textContent = n;
    sel.appendChild(opt);
  }
  if (selectedLevel) sel.value = selectedLevel;
}

// Reflect the current map mode and level in the address bar without adding
// a history entry (replaceState, so advancing levels does not spam history).
// The `map` param is gone: the level number is the only key.
function updateQueryString() {
  const params = new URLSearchParams();
  params.set("mode", game.mapMode);
  params.set("level", game.level);
  const url = window.location.pathname + "?" + params.toString();
  history.replaceState(null, "", url);
}

// Keep the Level dropdown and the URL querystring in sync with the current
// level (level N is the Nth map of the active map mode's pool — 80s reuses
// its single map — see loadLevel). Called on level advance
// (updateLevelCleared), on restart, on map mode/level change, and on init.
function syncLevelControls() {
  const levelSel = document.getElementById("map-select");
  if (levelSel) levelSel.value = game.level;
  updateQueryString();
}

// Gamespeed slider: absolute % of base speed (0-300; hard's default is
// 110%). Updates the % label and gameSpeedScale, which scaledSpeed()
// uses instead of MAP_MODE_FACTOR[game.mapMode] — the same scaling path
// as the map-mode factors.
const seenMapModes = new Set();
function setGameSpeedSlider(pct) {
  const slider = document.getElementById("gamespeed");
  const pctEl = document.getElementById("gamespeed-pct");
  if (slider) slider.value = pct;
  if (pctEl) pctEl.textContent = pct + "%";
  gameSpeedScale = pct / 100;
}
function applyGameSpeedDefault(diff) {
  // First choice of a mapmode only: set the slider to that mode's
  // MAP_MODE_FACTOR default. Later choices preserve a user-adjusted
  // slider (no reset).
  if (seenMapModes.has(diff)) return;
  seenMapModes.add(diff);
  setGameSpeedSlider(Math.round((MAP_MODE_FACTOR[diff] || 1) * 100));
}
(function () {
  const slider = document.getElementById("gamespeed");
  if (slider) {
    slider.addEventListener("input", () => {
      const v = Math.max(0, Math.min(300, parseInt(slider.value, 10) || 0));
      setGameSpeedSlider(v);
    });
  }
  applyGameSpeedDefault(DEFAULT_MAP_MODE);
})();

// Map mode changed in the UI: load that map mode's maps and start a fresh
// game at level 1 of the new pool (score 0, the map mode's starting
// lives), with the level dropdown
// and querystring re-synced.
async function onMapModeChange() {
  const sel = document.getElementById("mapmode-select");
  const diff = sel.value;
  if (!MAP_MODES[diff]) return;
  applyGameSpeedDefault(diff);
  // Guard against a second overlapping call (e.g. double-click) while the
  // async map load is in flight; re-enabled in the finally below.
  sel.disabled = true;
  try {
    game.mapMode = diff;
    currentMaps = await loadMaps(diff);
    loadLevel(1); // level 1 of the new map mode's pool
    resetGame();
    syncLevelControls();
  } finally {
    sel.disabled = false;
  }
}

// A level was chosen in the UI: start a fresh game at that level (score 0,
// the map mode's starting lives) and update the querystring.
function onLevelChange() {
  const levelSel = document.getElementById("map-select");
  const level = parseInt(levelSel.value, 10);
  // 80s reuses its single map for all 256 levels, so its max level is the
  // kill-screen level (256), not the pool size (1). Other modes: pool size.
  const maxLevel = (game.mapMode === "80s") ? CONFIG.KILL_SCREEN_LEVEL : currentMaps.length;
  if (!Number.isInteger(level) || level < 1 || level > maxLevel) return;
  loadLevel(level); // re-parses the map for that level
  resetGame();
  syncLevelControls();
}

// Overlay panels (info + controls): opening pauses a running game
// (pauseGame); closing leaves the game paused — resume only via Space
// or the pause button. The two panels are mutually exclusive: opening
// one closes the other.
function openOverlayPanel(panelId, btnId) {
  const panel = document.getElementById(panelId);
  const btn = document.getElementById(btnId);
  if (!panel || !btn || panel.classList.contains("open")) return;
  // Close the other panel first so only one overlay is open at a time.
  if (panelId === "info-panel") closeControlsPanel();
  else closeInfoPanel();
  panel.classList.add("open");
  panel.setAttribute("aria-hidden", "false");
  btn.setAttribute("aria-expanded", "true");
  if (game.state === "playing") pauseGame();
}
function closeOverlayPanel(panelId, btnId) {
  const panel = document.getElementById(panelId);
  const btn = document.getElementById(btnId);
  if (!panel || !btn || !panel.classList.contains("open")) return;
  panel.classList.remove("open");
  panel.setAttribute("aria-hidden", "true");
  btn.setAttribute("aria-expanded", "false");
}
function openInfoPanel() { openOverlayPanel("info-panel", "info-btn"); }
function closeInfoPanel() { closeOverlayPanel("info-panel", "info-btn"); }
function openControlsPanel() { openOverlayPanel("controls-panel", "controls-btn"); }
function closeControlsPanel() { closeOverlayPanel("controls-panel", "controls-btn"); }
(function () {
  const infoBtn = document.getElementById("info-btn");
  const infoClose = document.getElementById("panel-close");
  const controlsBtn = document.getElementById("controls-btn");
  const controlsClose = document.getElementById("controls-close");
  if (infoBtn) infoBtn.addEventListener("click", () => {
    document.getElementById("info-panel").classList.contains("open") ? closeInfoPanel() : openInfoPanel();
    infoBtn.blur(); // keep Space from re-activating the button on keyup
  });
  if (infoClose) infoClose.addEventListener("click", closeInfoPanel);
  const infoCloseBottom = document.getElementById("panel-close-bottom");
  if (infoCloseBottom) infoCloseBottom.addEventListener("click", closeInfoPanel);
  if (controlsBtn) controlsBtn.addEventListener("click", () => {
    document.getElementById("controls-panel").classList.contains("open") ? closeControlsPanel() : openControlsPanel();
    controlsBtn.blur(); // keep Space from re-activating the button on keyup
  });
  if (controlsClose) controlsClose.addEventListener("click", closeControlsPanel);
  const controlsCloseBottom = document.getElementById("controls-close-bottom");
  if (controlsCloseBottom) controlsCloseBottom.addEventListener("click", closeControlsPanel);
  // Click outside an open panel closes it. Capture phase, so this runs
  // before the opener buttons' toggle handlers: clicks on an opener are
  // exempt, so one click toggles once instead of open-then-close. Clicks
  // inside a panel (including its buttons) never close it. Any other
  // click — canvas, page background, or other UI — closes the open
  // panel(s) without opening anything.
  document.addEventListener("click", (e) => {
    if (!e.target || !e.target.closest) return;
    if (e.target.closest("#info-btn, #controls-btn")) return;
    const infoPanel = document.getElementById("info-panel");
    if (infoPanel && infoPanel.classList.contains("open") && !e.target.closest("#info-panel")) closeInfoPanel();
    const controlsPanel = document.getElementById("controls-panel");
    if (controlsPanel && controlsPanel.classList.contains("open") && !e.target.closest("#controls-panel")) closeControlsPanel();
  }, true);
})();

// Music / SFX volume rows: slider updates % label + bus gain + persisted
// settings; mute buttons toggle the muted flag + persisted settings.
function syncAudioRow(kind) {
  const slider = document.getElementById(kind + "-volume");
  const pct = document.getElementById(kind + "-volume-pct");
  const btn = document.getElementById(kind + "-toggle");
  if (kind === "music") {
    if (slider) slider.value = audioSettings.musicPct;
    if (pct) pct.textContent = audioSettings.musicPct + "%";
    if (btn) {
      btn.classList.toggle("muted", audioSettings.musicMuted);
      btn.setAttribute("aria-pressed", String(!audioSettings.musicMuted));
      btn.title = audioSettings.musicMuted ? "Muted — click to unmute" : "Unmuted — click to mute";
    }
  } else {
    if (slider) slider.value = audioSettings.sfxPct;
    if (pct) pct.textContent = audioSettings.sfxPct + "%";
    if (btn) {
      btn.classList.toggle("muted", audioSettings.sfxMuted);
      btn.setAttribute("aria-pressed", String(!audioSettings.sfxMuted));
      btn.title = audioSettings.sfxMuted ? "Muted — click to unmute" : "Unmuted — click to mute";
    }
  }
}
function wireAudioRow(kind) {
  const slider = document.getElementById(kind + "-volume");
  const pct = document.getElementById(kind + "-volume-pct");
  const btn = document.getElementById(kind + "-toggle");
  if (slider) {
    slider.addEventListener("input", () => {
      const v = Math.max(0, Math.min(100, parseInt(slider.value, 10) || 0));
      if (kind === "music") audioSettings.musicPct = v; else audioSettings.sfxPct = v;
      if (pct) pct.textContent = v + "%";
      audioApplyGains();
      saveAudioSettings();
      audioSyncDebug();
    });
  }
  if (btn) {
    btn.addEventListener("click", () => {
      if (kind === "music") audioSettings.musicMuted = !audioSettings.musicMuted;
      else audioSettings.sfxMuted = !audioSettings.sfxMuted;
      syncAudioRow(kind);
      audioApplyGains();
      saveAudioSettings();
      audioSyncDebug();
      if (kind === "sfx" && !audioSettings.sfxMuted) audioSyncLoopsFromState();
    });
  }
}
wireAudioRow("music");
wireAudioRow("sfx");
syncAudioRow("music");
syncAudioRow("sfx");

// Target-display info toggles (render-only): per-ghost switches set
// targetDisplayPerGhost[id]; the All switch bulk-sets every ghost and
// syncs the per-ghost checkboxes. Persisted in localStorage (see below)
// so the flags and checkboxes agree after a refresh.
const targetDisplayAllToggle = document.getElementById("target-display-all");
for (const id of ["1", "2", "3", "4"]) {
  const toggle = document.getElementById(`target-display-${id}`);
  if (toggle) {
    toggle.addEventListener("change", () => {
      targetDisplayPerGhost[id] = toggle.checked;
      if (targetDisplayAllToggle) {
        targetDisplayAll = ["1", "2", "3", "4"].every((ghostId) => targetDisplayPerGhost[ghostId]);
        targetDisplayAllToggle.checked = targetDisplayAll;
      }
      saveDisplaySettings();
    });
  }
}
if (targetDisplayAllToggle) {
  targetDisplayAllToggle.addEventListener("change", () => {
    targetDisplayAll = targetDisplayAllToggle.checked;
    for (const id of ["1", "2", "3", "4"]) {
      targetDisplayPerGhost[id] = targetDisplayAll;
      const toggle = document.getElementById(`target-display-${id}`);
      if (toggle) toggle.checked = targetDisplayAll;
    }
    saveDisplaySettings();
  });
}

// Red/pink zone display toggle (render-only).
const displayZonesToggle = document.getElementById("display-zones");
if (displayZonesToggle) {
  displayZonesToggle.addEventListener("change", () => {
    displayRedPinkZones = displayZonesToggle.checked;
    saveDisplaySettings();
  });
}

// Persist the display settings (target-display All/per-ghost + red/pink
// zones) in localStorage, and restore them on load — otherwise a refresh
// restores the checkbox positions but resets the flags to false.
const DISPLAY_SETTINGS_KEY = "ghostline-display-settings";
function saveDisplaySettings() {
  try {
    localStorage.setItem(DISPLAY_SETTINGS_KEY, JSON.stringify({
      targetDisplayAll,
      targetDisplayPerGhost,
      displayRedPinkZones,
    }));
  } catch (e) { /* storage unavailable: settings stay session-only */ }
}
function restoreDisplaySettings() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(DISPLAY_SETTINGS_KEY)); }
  catch (e) { return; }
  if (!saved || typeof saved !== "object") return;
  if (typeof saved.displayRedPinkZones === "boolean") {
    displayRedPinkZones = saved.displayRedPinkZones;
    if (displayZonesToggle) displayZonesToggle.checked = displayRedPinkZones;
  }
  if (saved.targetDisplayPerGhost && typeof saved.targetDisplayPerGhost === "object") {
    for (const id of ["1", "2", "3", "4"]) {
      if (typeof saved.targetDisplayPerGhost[id] === "boolean") {
        targetDisplayPerGhost[id] = saved.targetDisplayPerGhost[id];
        const toggle = document.getElementById(`target-display-${id}`);
        if (toggle) toggle.checked = targetDisplayPerGhost[id];
      }
    }
    targetDisplayAll = ["1", "2", "3", "4"].every((ghostId) => targetDisplayPerGhost[ghostId]);
    if (targetDisplayAllToggle) targetDisplayAllToggle.checked = targetDisplayAll;
  }
}
restoreDisplaySettings();

// God mode persistence: the iddqd toggle saves to localStorage, and
// main.js calls restoreGodMode() after init's resetGame() (which resets
// godMode to off), so a refresh restores the toggle instead of losing it.
const GODMODE_KEY = "ghostline-godmode";
function saveGodMode() {
  try { localStorage.setItem(GODMODE_KEY, JSON.stringify({ godMode })); }
  catch (e) { /* storage unavailable: godMode stays session-only */ }
}
function restoreGodMode() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(GODMODE_KEY)); }
  catch (e) { return; }
  if (saved && typeof saved.godMode === "boolean") godMode = saved.godMode;
}

