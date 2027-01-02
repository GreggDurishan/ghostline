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
  nudgeAddressBarHide(); // JS-only scroll: re-hide the mobile address bar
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

// Held direction keys, in press order, stored as {key, dir, at} so
// keyup removes the exact key pressed (WASD/arrow aliases share
// directions) and reversal gating can compare press times. The desired
// direction is the joystick's dominant axis while a joystick is
// active, else the most recently pressed still-held direction (null
// when none is held).
let heldDirs = [];
let cheatBuf = ""; // secret "iddqd" toggle buffer (last 5 single-char keys)

// 1-step input buffer (player only): a pressed direction that is not
// immediately applicable is remembered here and applied at the next tile
// center if the tile in that direction is open. Latest press wins (a new
// buffer overwrites an older one). Cleared on successful application, by a
// new press, and on every player (re)spawn (death, level start, restart,
// reset — see spawnPlayer). Ghosts never buffer.
let inputBuffer = null;

// Swipe buffer (touch/pointer): captured only on pointerup, from the
// last selected direction (joystickCandidates[0] at release). While the
// touch is held, intent is live only — never buffered. The captured
// direction survives exactly 5 tile centers after release, then expires;
// consumed when a turn/start uses its direction.
let swipeBuffer = null; // { dr, dc, at, tilesLeft } or null

function desiredDir() {
  if (joystick && (joystick.h || joystick.v)) {
    // Joystick active: the dominant axis (larger displacement) wins.
    if (joystick.h && joystick.v) return joystick.hMag >= joystick.vMag ? joystick.h : joystick.v;
    return joystick.h || joystick.v;
  }
  return heldDirs.length ? heldDirs[heldDirs.length - 1].dir : null;
}

// Joystick intent as an ordered candidate list for the player's current
// direction (re-evaluated per frame; never buffered while held — the
// first entry is captured into swipeBuffer only on pointerup). Moving: reversal
// (parallel axis opposite current dir) first, then the perpendicular
// axis — but only when its displacement reaches 60% of the parallel
// axis, so a small drift off a held swipe cannot steal a turn, while
// a deliberate diagonal still turns — then the parallel axis
// (continuation). Stopped: larger-magnitude axis first, then the other.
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
  if (perp && (!parallel || perp.mag >= parallel.mag * 0.6)) out.push(perp.dir);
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

// True when the named overlay panel exists and is open (null-safe).
function panelIsOpen(id) {
  const el = document.getElementById(id);
  return !!(el && el.classList.contains("open"));
}

function onKey(e) {
  // Space: close an open overlay panel first (info or controls — closing
  // resumes a panel-paused game), then start from the start screen,
  // pause/resume during play, and "play again" from a terminal state
  // (gameOver / endBug) — the same action as the Start Over button.
  if (e.key === " " || e.code === "Space") {
    const infoOpen = panelIsOpen("info-panel");
    const controlsOpen = panelIsOpen("controls-panel");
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
    // Space is handled here, so a focused button must not also activate
    // on keyup. Blur it now (keydown); onKeyUp also preventDefault()s
    // Space so the keyup click cannot fire even if focus returns.
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    return;
  }
  if (typeof e.key !== "string" || !e.key) return; // guard: no key (e.g. synthetic events) — do not dereference below
  // Esc toggles the settings (controls) menu, ? toggles the info menu.
  // M / N mute music / SFX, Y toggles the red/pink zone display, and
  // T toggles target-display-all (all on unless every ghost is already on,
  // in which case all off).
  if (e.key === "Escape" || e.key === "?" ||
      e.key.toLowerCase() === "m" || e.key.toLowerCase() === "n" ||
      e.key.toLowerCase() === "y" || e.key.toLowerCase() === "t") {
    if (!e.repeat) {
      const infoOpen = panelIsOpen("info-panel");
      const controlsOpen = panelIsOpen("controls-panel");
      if (e.key === "?") {
        if (infoOpen) closeInfoPanel();
        else openInfoPanel();
      } else if (e.key === "Escape") {
        if (controlsOpen) closeControlsPanel();
        else openControlsPanel();
      } else if (e.key.toLowerCase() === "m") {
        toggleAudioMute("music");
      } else if (e.key.toLowerCase() === "n") {
        toggleAudioMute("sfx");
      } else if (e.key.toLowerCase() === "y") {
        displayRedPinkZones = !displayRedPinkZones;
        if (displayZonesToggle) displayZonesToggle.checked = displayRedPinkZones;
        saveDisplaySettings();
      } else if (e.key.toLowerCase() === "t") {
        setTargetDisplayAll(["1", "2", "3", "4"].every((ghostId) => targetDisplayPerGhost[ghostId]) ? false : true);
      }
    }
    return;
  }
  // While a panel is open, scroll keys scroll the focused panel body
  // natively instead of steering the (paused) player: do not
  // preventDefault or buffer them. Focus is moved into the panel body
  // on open (see openOverlayPanel), so the browser scrolls that body.
  if ((e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "ArrowRight" ||
       e.key === "PageUp" || e.key === "PageDown" || e.key === "Home" || e.key === "End") &&
      (panelIsOpen("info-panel") || panelIsOpen("controls-panel"))) {
    return;
  }
  // Secret "iddqd" toggle: last 5 single-char keys (case-insensitive,
  // auto-repeat ignored). Toggle only while playing/paused with no panel
  // open; otherwise a completed "iddqd" is ignored (buffer still accumulates).
  if (!e.repeat && e.key.length === 1) {
    cheatBuf = (cheatBuf + e.key.toLowerCase()).slice(-5);
    if (cheatBuf === "iddqd") {
      cheatBuf = "";
      const infoOpen = panelIsOpen("info-panel");
      const controlsOpen = panelIsOpen("controls-panel");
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
  // Copy {dr, dc} so heldDirs/inputBuffer never alias the shared KEY_DIRS
  // entries (callers must not mutate them).
  heldDirs.push({ key: e.key, dir: { dr: dir.dr, dc: dir.dc }, at: performance.now() });
  // 1-step input buffer (player only): a press that is not immediately
  // applicable is buffered (latest press wins) and applied at the next tile
  // center if open there. A press that IS immediately applicable commits
  // through the existing steering and clears any stale buffer.
  if (isDirImmediatelyApplicable(dir)) {
    inputBuffer = null;
  } else {
    inputBuffer = { dr: dir.dr, dc: dir.dc, at: performance.now() };
  }
}

function onKeyUp(e) {
  // Space is handled on keydown (onKey); preventDefault here stops a
  // focused button from activating on keyup (see the blur in onKey).
  if (e.key === " " || e.code === "Space") {
    e.preventDefault();
    return;
  }
  // Remove the entry for this exact key (not by direction: WASD and
  // arrow aliases share directions, so a direction match could remove
  // the wrong alias entry).
  for (let i = heldDirs.length - 1; i >= 0; i--) {
    if (heldDirs[i].key === e.key) {
      heldDirs.splice(i, 1);
      break;
    }
  }
}

// Floating virtual joystick (touch/pointer): touching down anywhere in
// .game-shell while playing sets a temporary anchor (on-canvas or off);
// dragging past the scaled deadzone registers each axis independently
// (an axis is active at the scaled axis threshold, total displacement
// at the scaled deadzone), so a diagonal drag holds both axes. Intent
// is re-evaluated per frame from the held h/v (joystickCandidates),
// never buffered while held; rolling the thumb around the anchor changes
// axes without re-touching. On pointerup the last selected direction
// (joystickCandidates[0]) is captured into swipeBuffer for 5 tile
// centers, then endJoystick discards the live intent. Single active
// pointer only; a second finger is
// ignored. Down on a button or inside an open panel is excluded.
// The DOM indicator (base plate + stick + knob) is centered on the
// ghost-house pen (fixed display anchor, joystickDisplayAnchor) and
// shows the selected direction (first joystickCandidates entry),
// eased per frame toward that direction's travel offset (0,0 / dim
// when none). The touch anchor still drives displacement only.
// Thresholds scale with the canvas CSS width (joystickScale(), fallback
// 672): deadzone 0.035x, axis 0.018x, travel 0.072x — i.e. 24/12/48 px
// at 672 px.
function joystickScale() {
  const fitW = gameAreaEl ? gameAreaEl.clientWidth : 0;
  const w = fitW > 0 ? fitW : 672;
  return { deadzone: w * 0.035, axis: w * 0.018, travel: w * 0.072 };
}
let joystick = null; // { pointerId, anchorX, anchorY, h, v, hMag, vMag } or null
let displayDx = 0, displayDy = 0; // eased indicator offset, lerped per frame
let joystickRafId = null; // requestAnimationFrame id for the display tick, or null

const joystickBaseEl = document.getElementById("joystick-base");
const joystickStickEl = document.getElementById("joystick-stick");
const joystickKnobEl = document.getElementById("joystick-knob");
const gameAreaEl = document.getElementById("game-area");
const shellEl = document.querySelector(".game-shell");
// True when a pointer event lands inside an open info/controls panel.
function inOpenPanel(e) {
  return !!(e.target && e.target.closest &&
    e.target.closest(".info-panel.open, .controls-panel.open"));
}

// Fixed display anchor for the indicator base: the center of the
// walls encircling the ghost-house pen (houseSet bounds), in
// native px converted to #game-area CSS px. Falls back to the
// touch point (fallbackX/fallbackY, relative to #game-area) when
// ghostHouse is null or has no houseSet.
function joystickDisplayAnchor(fallbackX, fallbackY) {
  if (!ghostHouse || !ghostHouse.houseSet || !gameAreaEl || !canvas || !canvas.width || !canvas.height) {
    return { x: fallbackX, y: fallbackY };
  }
  const nativeX = ((ghostHouse.houseSet.minC + ghostHouse.houseSet.maxC) / 2 + 0.5) * CONFIG.NATIVE_TILE;
  const nativeY = ((ghostHouse.houseSet.minR + ghostHouse.houseSet.maxR) / 2 + 0.5) * CONFIG.NATIVE_TILE;
  return {
    x: nativeToCanvasX(nativeX) * (gameAreaEl.clientWidth / canvas.width),
    y: nativeToCanvasY(nativeY) * (gameAreaEl.clientHeight / canvas.height),
  };
}

function positionJoystick(relX, relY, dx, dy) {
  if (!joystickBaseEl || !joystickKnobEl || !gameAreaEl) return;
  const { travel } = joystickScale();
  const knobDiameter = travel * 0.83;
  // Base ring: 2x travel diameter centred on the anchor.
  joystickBaseEl.style.display = "block";
  joystickBaseEl.style.width = (2 * travel) + "px";
  joystickBaseEl.style.height = (2 * travel) + "px";
  joystickBaseEl.style.left = (relX - travel) + "px";
  joystickBaseEl.style.top = (relY - travel) + "px";
  // Knob: 0.83x travel circle, displacement clamped to the travel radius.
  const dist = Math.hypot(dx, dy);
  let kx = dx, ky = dy;
  if (dist > travel) {
    const scale = travel / dist;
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
  joystickKnobEl.style.width = knobDiameter + "px";
  joystickKnobEl.style.height = knobDiameter + "px";
  joystickKnobEl.style.left = (relX + kx - knobDiameter / 2) + "px";
  joystickKnobEl.style.top = (relY + ky - knobDiameter / 2) + "px";
  // Dim when no direction is selected (first joystickCandidates entry).
  joystickKnobEl.classList.toggle("dim", !joystickCandidates(player ? player.dir : null)[0]);
}

// Per-frame display tick: target is the selected direction's travel
// offset (or (0,0) when none), eased by lerping displayDx/displayDy
// toward it; rendering goes through positionJoystick only.
function tickJoystickDisplay() {
  if (!joystick) return;
  const selected = joystickCandidates(player ? player.dir : null)[0];
  const { travel } = joystickScale();
  const targetDx = selected ? travel * selected.dc : 0;
  const targetDy = selected ? travel * selected.dr : 0;
  displayDx += (targetDx - displayDx) * 0.2;
  displayDy += (targetDy - displayDy) * 0.2;
  if (gameAreaEl) {
    const rect = gameAreaEl.getBoundingClientRect();
    const anchor = joystickDisplayAnchor(joystick.anchorX - rect.left, joystick.anchorY - rect.top);
    positionJoystick(anchor.x, anchor.y, displayDx, displayDy);
  }
  joystickRafId = requestAnimationFrame(tickJoystickDisplay);
}

function endJoystick() {
  if (joystickRafId !== null) {
    cancelAnimationFrame(joystickRafId);
    joystickRafId = null;
  }
  displayDx = 0;
  displayDy = 0;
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
  if (e.target && e.target.closest && e.target.closest("button")) return;
  if (inOpenPanel(e)) return;
  joystick = { pointerId: e.pointerId, anchorX: e.clientX, anchorY: e.clientY, h: null, v: null, hMag: 0, vMag: 0 };
  displayDx = 0;
  displayDy = 0;
  joystickRafId = requestAnimationFrame(tickJoystickDisplay);
  try {
    if (shellEl) shellEl.setPointerCapture(e.pointerId);
    else if (canvas) canvas.setPointerCapture(e.pointerId);
  } catch (err) { /* synthetic/non-active pointer */ }
  if (gameAreaEl) {
    const rect = gameAreaEl.getBoundingClientRect();
    const anchor = joystickDisplayAnchor(e.clientX - rect.left, e.clientY - rect.top);
    positionJoystick(anchor.x, anchor.y, 0, 0);
  }
}

function onJoystickMove(e) {
  if (!joystick || e.pointerId !== joystick.pointerId) return;
  if (game.state !== "playing") { endJoystick(); return; }
  const dx = e.clientX - joystick.anchorX;
  const dy = e.clientY - joystick.anchorY;
  // Magnitudes always track displacement. Past the deadzone each axis
  // registers independently at the axis threshold (null when below
  // it); inside the deadzone the previous h/v are kept. Intent is
  // re-evaluated per frame from h/v (joystickCandidates), never
  // buffered.
  joystick.hMag = Math.abs(dx);
  joystick.vMag = Math.abs(dy);
  if (Math.hypot(dx, dy) >= joystickScale().deadzone) {
    const { axis } = joystickScale();
    joystick.h = Math.abs(dx) >= axis
      ? (dx < 0 ? { dr: 0, dc: -1 } : { dr: 0, dc: 1 }) : null;
    joystick.v = Math.abs(dy) >= axis
      ? (dy < 0 ? { dr: -1, dc: 0 } : { dr: 1, dc: 0 }) : null;
  }
  // Rendering is done by the per-frame display tick (eased selected
  // direction), not from the raw displacement.
}

function onJoystickUp(e) {
  if (!joystick || e.pointerId !== joystick.pointerId) return;
  // Capture the last selected direction before clearing the live intent:
  // the buffer then survives exactly 5 tile centers after release.
  const selected = joystickCandidates(player ? player.dir : null)[0];
  if (selected) {
    swipeBuffer = { dr: selected.dr, dc: selected.dc, at: performance.now(), tilesLeft: 5 };
  }
  endJoystick();
}

if (shellEl) {
  shellEl.addEventListener("pointerdown", onJoystickDown);
  shellEl.addEventListener("pointermove", onJoystickMove);
  shellEl.addEventListener("pointerup", onJoystickUp);
  shellEl.addEventListener("pointercancel", onJoystickUp);
}
// Suppress long-press / right-click context menus on the canvas area only,
// so a held touch does not pop a menu; the rest of the page is unaffected.
if (canvas) canvas.addEventListener("contextmenu", (e) => e.preventDefault());
if (gameAreaEl) gameAreaEl.addEventListener("contextmenu", (e) => e.preventDefault());

// Tap-rhythm godmode ("shave and a haircut, two bits"): 7 taps
// in the beat's durations — quarter, two eighths, quarter,
// quarter, 2-beat rest, quarter, quarter ("hair" and "cut"
// are separate notes). Tap-only (no drag), any pointer type,
// anywhere in .game-shell (pause-overlay taps outside the
// pause button count). A tap is a pointerdown/pointerup by
// the same pointer within 350 ms with <= 12 px displacement;
// any pointermove beyond 12 px makes it a drag. Gaps are
// measured from the previous tap's pointerup time. The first
// gap sets the tempo (a quarter beat, 80–1200 ms); the
// remaining gaps must match, within 0.6x–1.45x, the expected
// ratios of that gap: eighth, eighth, quarter, 3 quarters
// (quarter + 2-beat rest), quarter. A gap outside tolerance
// resets, with the latest tap restarting as tap 1. On a
// complete match, the same gating as iddqd applies
// (playing/paused, no panel open); the god face in
// drawPlayer() remains the sole feedback.
const TAP_MAX_DURATION_MS = 350;
const TAP_MAX_DISPLACEMENT_PX = 12;
const TAP_FIRST_GAP_MIN_MS = 80;
const TAP_FIRST_GAP_MAX_MS = 1200;
const TAP_EXPECTED_RATIOS = [0.5, 0.5, 1, 3, 1]; // gaps 2..6, in units of the first gap
const TAP_RATIO_MIN = 0.6;
const TAP_RATIO_MAX = 1.45;
let tapPointerId = null; // pointer currently holding a pending tap, or null
let tapDownX = 0, tapDownY = 0, tapDownTime = 0, tapDragged = false;
let tapCount = 0; // taps recorded in the current sequence (0..6)
let tapLastUpTime = 0; // pointerup time of the previous recorded tap
let tapFirstGap = 0; // first gap (quarter beat) anchoring the tempo, or 0

function recordTap(upTime) {
  if (tapCount === 0) {
    tapCount = 1;
  } else if (tapCount === 1) {
    const gap = upTime - tapLastUpTime;
    if (gap < TAP_FIRST_GAP_MIN_MS || gap > TAP_FIRST_GAP_MAX_MS) {
      tapCount = 1; // implausible tempo: latest tap restarts as tap 1
      tapFirstGap = 0;
    } else {
      tapFirstGap = gap;
      tapCount = 2;
    }
  } else {
    const gap = upTime - tapLastUpTime;
    const expected = TAP_EXPECTED_RATIOS[tapCount - 2] * tapFirstGap;
    if (gap < expected * TAP_RATIO_MIN || gap > expected * TAP_RATIO_MAX) {
      tapCount = 1; // wrong ratio: latest tap restarts as tap 1
      tapFirstGap = 0;
    } else if (tapCount === 6) {
      tapCount = 0;
      tapFirstGap = 0;
      tapLastUpTime = 0;
      toggleGodModeByTap();
      return;
    } else {
      tapCount += 1;
    }
  }
  tapLastUpTime = upTime;
}

function toggleGodModeByTap() {
  const infoOpen = panelIsOpen("info-panel");
  const controlsOpen = panelIsOpen("controls-panel");
  if ((game.state === "playing" || game.state === "paused") && !infoOpen && !controlsOpen) {
    godMode = !godMode;
    saveGodMode();
  }
}

function onTapDown(e) {
  if (tapPointerId !== null) return; // second pointer ignored
  if (e.target && e.target.closest && e.target.closest("button")) return;
  if (inOpenPanel(e)) return;
  tapPointerId = e.pointerId;
  tapDownX = e.clientX;
  tapDownY = e.clientY;
  tapDownTime = e.timeStamp;
  tapDragged = false;
}

function onTapMove(e) {
  if (tapPointerId === null || e.pointerId !== tapPointerId) return;
  if (Math.hypot(e.clientX - tapDownX, e.clientY - tapDownY) > TAP_MAX_DISPLACEMENT_PX) {
    tapDragged = true;
  }
}

function onTapUp(e) {
  if (tapPointerId === null || e.pointerId !== tapPointerId) return;
  tapPointerId = null;
  if (tapDragged ||
      e.timeStamp - tapDownTime > TAP_MAX_DURATION_MS ||
      Math.hypot(e.clientX - tapDownX, e.clientY - tapDownY) > TAP_MAX_DISPLACEMENT_PX) {
    return; // drag or held press, not a tap
  }
  recordTap(e.timeStamp);
}

function onTapCancel(e) {
  if (tapPointerId !== null && e.pointerId === tapPointerId) {
    tapPointerId = null;
    tapDragged = false;
  }
}

if (shellEl) {
  shellEl.addEventListener("pointerdown", onTapDown);
  shellEl.addEventListener("pointermove", onTapMove);
  shellEl.addEventListener("pointerup", onTapUp);
  shellEl.addEventListener("pointercancel", onTapCancel);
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
  // Preserve any other query params and the #fragment: only mode/level
  // are set, on the current URL.
  const url = new URL(window.location.href);
  url.searchParams.set("mode", game.mapMode);
  url.searchParams.set("level", game.level);
  history.replaceState(null, "", url.href);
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
    if (typeof window.rebuildSchedule === "function") window.rebuildSchedule();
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
  // Focus the panel's scrollable body so PageUp/PageDown and arrow keys
  // scroll it natively (onKey lets those keys through while a panel
  // is open). Focus follows purpose: the panel, not the canvas.
  // Deferred 300 ms: the panel transitions visibility over 300 ms
  // (style.css), and focus() on a still-hidden body is rejected.
  // Guarded on the panel still being open, so a quick close does
  // not focus a hidden body.
  const body = document.getElementById(panelId === "info-panel" ? "info-panel-body" : "controls-panel-body");
  setTimeout(() => {
    if (panel.classList.contains("open") && body && body.focus) body.focus();
  }, 300);
}
function closeOverlayPanel(panelId, btnId) {
  const panel = document.getElementById(panelId);
  const btn = document.getElementById(btnId);
  if (!panel || !btn || !panel.classList.contains("open")) return;
  panel.classList.remove("open");
  panel.setAttribute("aria-hidden", "true");
  btn.setAttribute("aria-expanded", "false");
  // Closing leaves the game paused (resume only via Space or the
  // pause button), as before.
  // Return focus to the game canvas if focus was inside the panel,
  // so scrolling/keys go back to the game instead of staying in the
  // (now hidden) panel.
  if (panel.contains(document.activeElement)) {
    const canvasEl = document.getElementById("game");
    if (canvasEl && canvasEl.focus) canvasEl.focus();
  }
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
    panelIsOpen("info-panel") ? closeInfoPanel() : openInfoPanel();
    infoBtn.blur(); // keep Space from re-activating the button on keyup
  });
  if (infoClose) infoClose.addEventListener("click", closeInfoPanel);
  const infoCloseBottom = document.getElementById("panel-close-bottom");
  if (infoCloseBottom) infoCloseBottom.addEventListener("click", closeInfoPanel);
  if (controlsBtn) controlsBtn.addEventListener("click", () => {
    panelIsOpen("controls-panel") ? closeControlsPanel() : openControlsPanel();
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
// Toggle a bus's muted flag (mute button clicks and the M / N keys).
function toggleAudioMute(kind) {
  if (kind === "music") audioSettings.musicMuted = !audioSettings.musicMuted;
  else audioSettings.sfxMuted = !audioSettings.sfxMuted;
  syncAudioRow(kind);
  audioApplyGains();
  saveAudioSettings();
  audioSyncDebug();
  if (kind === "sfx" && !audioSettings.sfxMuted) audioSyncLoopsFromState();
  if (kind === "music" && !audioSettings.musicMuted && game.state === "playing") {
    if (musicPaused) audioResumeMusic();
    else if (!musicPlaying) audioStartMusic();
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
    btn.addEventListener("click", () => toggleAudioMute(kind));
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
// Bulk-set every ghost's target display and sync the checkboxes
// (the All switch and the T key).
function setTargetDisplayAll(value) {
  targetDisplayAll = value;
  for (const id of ["1", "2", "3", "4"]) {
    targetDisplayPerGhost[id] = value;
    const toggle = document.getElementById(`target-display-${id}`);
    if (toggle) toggle.checked = value;
  }
  if (targetDisplayAllToggle) targetDisplayAllToggle.checked = value;
  saveDisplaySettings();
}
if (targetDisplayAllToggle) {
  targetDisplayAllToggle.addEventListener("change", () => {
    setTargetDisplayAll(targetDisplayAllToggle.checked);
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

// God mode persistence: the iddqd toggle saves to localStorage and is
// never reset by resetGameState() (difficulty/level/restart), so it
// persists until toggled; main.js calls restoreGodMode() after init's
// resetGame() to restore the persisted toggle on refresh.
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

