// Canvas resize mechanism (unit-13 stage 7). The canvas can be resized to
// any size/aspect ratio. scaleX()/scaleY() (coords.js) read canvas.width /
// canvas.height at call time, so they automatically reflect the new size —
// gameplay (native 8px) is unchanged.
function setCanvasSize(w, h) {
  canvas.width = w;
  canvas.height = h;
  // Canvas size changed: rebuild the size-dependent render caches (RD2/RD3/
  // RD4) so wall-outline px points, star fillStyles, and the background
  // gradient all reflect the new size.
  rebuildRenderCaches();
}

// Auto-fit: resize the canvas backing store (not CSS upscale) to the largest
// size that fits the viewport, preserving the map's aspect (mapAspect, set by
// applyMapData; initial backing dims 672x736 before any map loads). Routes
// through setCanvasSize() so the render caches are rebuilt. Runs at load and
// on every map load, and immediately on every size change (resize,
// orientationchange, visualViewport resize).
//
// Header placement: width-limited viewports keep the header row above the
// canvas (top mode, unchanged). Height-limited viewports flip it to a
// vertical stack left of the canvas (side mode: controls button top, the
// four stats stacked, info button directly below them; header height =
// natural content height, top-aligned with the canvas, width = natural
// content width, buttons centered against the stats). The decision uses the full vertical
// budget (vh minus safe-area padding, no header height in side mode)
// against availW, with a +/-4% hysteresis band around the aspect
// threshold so mobile URL-bar show/hide does not flicker the mode while
// tilt/orientation still flips it decisively. The mode class is set on
// .game-shell BEFORE measuring, so the measurement passes measure the
// flipped layout.
//   Top mode: two passes measuring header height and title height at a
//     preliminary --fit-w, then recomputing the fit at that width
//     (header/title heights depend on --fit-w). Title width is set
//     inline to fitW, height left natural.
//   Side mode: two passes mirroring that, measuring header natural
//     HEIGHT first, then sizing the title from it (font-size =
//     headerHeight / 9, inline height = headerHeight, each letter
//     flex:1 1 0 in a line-height 1 flex column) and measuring
//     the title WIDTH at that font-size (font-size affects width),
//     subtracting header + title widths (plus the two horizontal
//     gaps, 2% of --fit-w each) from availW before fitting. Inline
//     title and header width/height are cleared before measuring so
//     each pass measures natural content (a stale inline width from
//     top mode would otherwise be returned instead of the natural
//     width, and the loop would never converge on return flips).
//     After the passes, --fit-w is set to the final fitW, the
//     header height is re-measured, the title font-size/height are
//     recomputed from it, and both are set inline only then
//     (header: no stretch to fitH). If the height-matched font-size
//     would make the title too wide for availW, it is scaled down
//     proportionally to fit (height-matching first). The final
//     measurement can grow header/title widths (header height
//     depends on --fit-w), so fitW is recomputed from the final
//     measurement and the measurement repeated until fitW is
//     stable — the published fit and inline sizes must match the
//     measured widths, or the block-centered row overflows availW.
// Publishes --fit-w and --panel-offset (padding + title + header +
// gap in top mode; padding + the canvas vertical-centering offset
// in side mode, where #game-area is vertically centered when
// fitH < availHFree) for the open panels' max-height.
let headerSide = false;
function fitCanvas() {
  const headerRow = document.getElementById("header-row");
  const titleEl = document.getElementById("game-title");
  const gameArea = document.getElementById("game-area");
  if (!headerRow || !gameArea) return;
  // A refit invalidates any active joystick drag (stale anchor rect):
  // drop it before resizing. Guarded like player.js's use — render.js
  // loads before input-ui.js, so endJoystick is undefined on the first fit.
  if (typeof endJoystick === "function") endJoystick();
  const aspect = (typeof mapAspect === "number" && mapAspect > 0) ? mapAspect : 672 / 736;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const gap = 0; // .game-shell gap between header row and canvas wrapper (top mode: none).
  const pad = getComputedStyle(document.body);
  // clientWidth excludes the scrollbar — innerWidth includes it, which
  // oversized the canvas in Firefox Responsive Design Mode. Height uses the
  // visible viewport (visualViewport.height, when available) so a hidden
  // mobile URL bar enlarges the fit on the immediate visualViewport resize;
  // falls back to clientHeight / innerHeight when visualViewport is absent.
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const vh = (window.visualViewport && window.visualViewport.height)
    ? window.visualViewport.height
    : (document.documentElement.clientHeight || window.innerHeight);
  const padTop = parseFloat(pad.paddingTop);
  const padBottom = parseFloat(pad.paddingBottom);
  const availW = vw - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
  // Mode decision with +/-4% hysteresis around the aspect threshold.
  const availHFree = vh - padTop - padBottom;
  const threshold = availHFree * aspect;
  if (!headerSide) {
    if (availW > threshold * 1.04) headerSide = true;
  } else if (availW <= threshold * 0.96) {
    headerSide = false;
  }
  // Set the mode before measuring so the passes measure the flipped layout.
  const shell = headerRow.parentElement;
  if (shell) shell.classList.toggle("header-side", headerSide);
  let fitW = Math.max(1, availW);
  let headerH = 0;
  let headerW = 0;
  let titleH = 0;
  let titleW = 0;
  // Clear stale inline sizing from the previous mode/fit before
  // measuring, so passes measure natural content, not a forced width.
  headerRow.style.width = "";
  headerRow.style.height = "";
  gameArea.style.marginLeft = "";
  if (shell) shell.classList.remove("canvas-centered");
  if (titleEl) { titleEl.style.width = ""; titleEl.style.height = ""; titleEl.style.fontSize = ""; titleEl.style.marginLeft = ""; }
  // Side mode: size the title to the header's natural height.
  // font-size = headerHeight / 9, inline height = headerHeight (nine
  // flex:1 1 0 letters, line-height 1); width is then measured at
  // that font-size. Caps font-size proportionally only if the
  // resulting title width would leave no room in availW.
  function sizeSideTitle(headerHeight, headerWidth, gapPx) {
    if (!titleEl) return 0;
    let fontSize = Math.max(1, headerHeight / 9);
    titleEl.style.width = "";
    titleEl.style.height = headerHeight + "px";
    titleEl.style.fontSize = fontSize + "px";
    let w = titleEl.getBoundingClientRect().width;
    const maxTitleW = Math.max(1, availW - headerWidth - 2 * gapPx - 1);
    if (w > maxTitleW) {
      fontSize = Math.max(1, fontSize * (maxTitleW / w));
      titleEl.style.fontSize = fontSize + "px";
      w = titleEl.getBoundingClientRect().width;
    }
    return w;
  }
  if (headerSide) {
    for (let pass = 0; pass < 2; pass++) {
      document.documentElement.style.setProperty("--fit-w", fitW + "px");
      headerW = headerRow.getBoundingClientRect().width;
      headerH = headerRow.getBoundingClientRect().height;
      const gapPx = fitW * 0.02; // .game-shell.header-side gap (2% of --fit-w).
      titleW = sizeSideTitle(headerH, headerW, gapPx);
      // Two gaps: title|header and header|canvas.
      const availWCanvas = Math.max(1, availW - titleW - headerW - 2 * gapPx);
      fitW = Math.max(1, Math.min(availWCanvas, availHFree * aspect));
    }
  } else {
    for (let pass = 0; pass < 2; pass++) {
      document.documentElement.style.setProperty("--fit-w", fitW + "px");
      headerH = headerRow.getBoundingClientRect().height;
      if (titleEl) titleH = titleEl.getBoundingClientRect().height;
      const availH = vh - titleH - headerH - padTop - padBottom - gap;
      fitW = Math.max(1, Math.min(availW, availH * aspect));
    }
  }
  let fitH = fitW / aspect;
  document.documentElement.style.setProperty("--fit-w", fitW + "px");
  setCanvasSize(Math.round(fitW * dpr), Math.round(fitH * dpr));
  canvas.style.width = fitW + "px";
  canvas.style.height = fitH + "px";
  gameArea.style.width = fitW + "px";
  gameArea.style.height = fitH + "px";
  if (headerSide) {
    // Final inline sizing only after a natural measurement at the
    // final --fit-w: clear inline sizing, re-measure the header's
    // natural width/height, recompute the title font-size/height
    // from that height, then recompute fitW from those measured
    // widths. If fitW changes, the measurement was taken at a
    // stale --fit-w, so re-publish, resize, and re-measure until
    // fitW is stable (within 0.5px); only then set both inline.
    let headerNaturalH = 0;
    let measuredAtFitW = false;
    for (let iter = 0; iter < 5; iter++) {
      headerRow.style.width = "";
      headerRow.style.height = "";
      if (titleEl) { titleEl.style.width = ""; titleEl.style.height = ""; titleEl.style.fontSize = ""; }
      headerW = headerRow.getBoundingClientRect().width;
      headerNaturalH = headerRow.getBoundingClientRect().height;
      titleW = sizeSideTitle(headerNaturalH, headerW, fitW * 0.02);
      const newFitW = Math.max(
        1,
        Math.min(availW - titleW - headerW - 2 * (fitW * 0.02), availHFree * aspect)
      );
      if (Math.abs(newFitW - fitW) < 0.5) { measuredAtFitW = true; break; }
      fitW = newFitW;
      fitH = fitW / aspect;
      document.documentElement.style.setProperty("--fit-w", fitW + "px");
      setCanvasSize(Math.round(fitW * dpr), Math.round(fitH * dpr));
      canvas.style.width = fitW + "px";
      canvas.style.height = fitH + "px";
      gameArea.style.width = fitW + "px";
      gameArea.style.height = fitH + "px";
    }
    if (!measuredAtFitW) {
      // Iteration cap reached without convergence: one last
      // measurement at the final --fit-w so inline sizes match it.
      headerRow.style.width = "";
      headerRow.style.height = "";
      if (titleEl) { titleEl.style.width = ""; titleEl.style.height = ""; titleEl.style.fontSize = ""; }
      headerW = headerRow.getBoundingClientRect().width;
      headerNaturalH = headerRow.getBoundingClientRect().height;
      titleW = sizeSideTitle(headerNaturalH, headerW, fitW * 0.02);
    }
    headerRow.style.width = headerW + "px";
    headerRow.style.height = headerNaturalH + "px";
    if (titleEl) {
      titleEl.style.width = titleW + "px";
      // Inline height and font-size already set by sizeSideTitle.
    }
    // Center the canvas itself (not the block) when the left
    // leftover can hold the title/header stack: canvasCenteredLeft
    // = (availW - fitW) / 2 must be >= titleW + headerW + 2 gaps.
    // Then margin-left on the title (first child) =
    // canvasCenteredLeft - stack width, so the leftover sits
    // BEFORE the stack and the stack sits immediately left of the
    // canvas (shell gap handles header|canvas spacing); the
    // canvas keeps no margin. .canvas-centered switches the row
    // to flex-start; otherwise keep the block-centered layout
    // (no overlap).
    const stackW = titleW + headerW + 2 * (fitW * 0.02);
    const canvasCenteredLeft = (availW - fitW) / 2;
    gameArea.style.marginLeft = "";
    if (canvasCenteredLeft >= stackW) {
      if (titleEl) titleEl.style.marginLeft = (canvasCenteredLeft - stackW) + "px";
      if (shell) shell.classList.add("canvas-centered");
    } else {
      if (titleEl) titleEl.style.marginLeft = "";
      if (shell) shell.classList.remove("canvas-centered");
    }
  } else {
    gameArea.style.marginLeft = "";
    if (titleEl) titleEl.style.marginLeft = "";
    if (shell) shell.classList.remove("canvas-centered");
    headerRow.style.width = fitW + "px";
    headerRow.style.height = "";
    if (titleEl) {
      titleEl.style.width = fitW + "px";
      titleEl.style.height = "";
      titleEl.style.fontSize = "";
    }
  }
  // Panels are absolute inside #game-area (top: 0), so the offset
  // is #game-area's top in viewport terms: padTop + title + header
  // + gap in top mode; in side mode padTop + the vertical
  // centering offset (availHFree - fitH) / 2 when fitH is below
  // the vertical budget (#game-area align-self: center), else 0.
  document.documentElement.style.setProperty(
    "--panel-offset",
    headerSide
      ? (padTop + Math.max(0, (availHFree - fitH) / 2)) + "px"
      : (padTop + titleH + headerH + gap) + "px"
  );
}

window.addEventListener("resize", fitCanvas);
window.addEventListener("orientationchange", fitCanvas);
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", fitCanvas);
}

// Mobile address-bar hiding: the page is 1px taller than the
// viewport (body height: calc(100dvh + 1px) in style.css), so a
// natural swipe scrolls it and mobile browsers collapse their
// address bar (touch-action: pan-y on html/body, none on the
// game area). This nudge is a bonus: scroll 1px only while
// scrollY is 0, so it fires once on load / first touch and
// re-fires only if the page scrolls back to the top. The
// collapse fires a visualViewport resize, which refits the
// canvas via fitCanvas() above.
// Lock: while scrollY > 0 (bar hidden), .bar-hidden on <html>
// switches html/body to touch-action: none, so a touch swipe
// cannot scroll back up and reshow the bar. A scroll back to 0
// (keyboard/wheel) removes the class, restoring pan-y. The
// lock is re-checked after every nudge and on every scroll.
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
function syncBarHiddenLock() {
  document.documentElement.classList.toggle("bar-hidden", window.scrollY > 0);
}
window.addEventListener("scroll", syncBarHiddenLock);
function nudgeAddressBarHide() {
  if (window.scrollY === 0) window.scrollTo(0, 1);
  syncBarHiddenLock();
}
nudgeAddressBarHide();
window.addEventListener("load", nudgeAddressBarHide);
window.addEventListener("pointerdown", nudgeAddressBarHide);
// Tilt: an orientation change can reset scrollY to 0 (dvh /
// scrollable overflow change) and drop the lock, so re-nudge on
// orientationchange and on window / visualViewport resize. The
// guard (scrollY === 0) makes this a no-op when already at 1,
// so a visualViewport resize caused by the nudge does not loop.
window.addEventListener("resize", nudgeAddressBarHide);
window.addEventListener("orientationchange", nudgeAddressBarHide);
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", nudgeAddressBarHide);
}

// Star-field speckle: a deterministic field of tiny cyan-blue dots used as the
// dark background texture. Drawn once over the whole canvas in drawMaze; the
// ghost-house interior has no fill of its own, so it shows this same field.
//
// Determinism: every dot is derived from (seed, i, salt) via a hash, NOT
// Math.random(), so the field is stable frame-to-frame (the maze is redrawn
// every frame; a random source would flicker).
//
// Dots stay TINY (radius T*0.03..T*0.05, well under the path-pellet radius
// T*0.11) and DIM (alpha 0.12..0.40) so they read as a subtle star-field,
// never as path-pellets.
function drawStarField(x, y, w, h, seed, count) {
  const T = CONFIG.NATIVE_TILE * scaleX();
  for (let i = 0; i < count; i++) {
    const px = x + starRand(seed, i, 0) * w;
    const py = y + starRand(seed, i, 1) * h;
    const rad = T * (0.03 + starRand(seed, i, 3) * (0.05 - 0.03));
    ctx.fillStyle = starStyles[i]; // RD3: precomputed per-star fillStyle
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Deterministic hash of (seed, i, salt) -> [0,1). A 32-bit finalizer-style mix
// (splitmix/xxHash finalizer): consecutive i values scatter well. Pure integer
// ops, no Math.random, so the field never flickers.
function starRand(seed, i, salt) {
  let h = (seed ^ (i + 1) * 0x9E3779B9 ^ (salt + 1) * 0x85EBCA6B) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x21F0AAAD) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x735A2D97) >>> 0;
  h = (h ^ (h >>> 15)) >>> 0;
  return h / 4294967296;
}

// Tile size in canvas px (RD7): one native tile (NATIVE_TILE px) mapped onto
// the canvas via scaleX()/scaleY(). Every per-element size (pellet/fruit/
// score/poof/floor-rect/garble) uses this so it tracks the canvas instead of
// the fixed view.TILE_SIZE.
function tilePx() { return CONFIG.NATIVE_TILE * scaleX(); }
function tilePy() { return CONFIG.NATIVE_TILE * scaleY(); }

// Precomputed render caches (perf/hygiene cleanup; values identical to the
// per-frame computation they replace). Rebuilt on every map load AND every
// canvas resize, because the cached values depend on the map (wall outlines,
// floor tiles) and on the canvas size (nativeToCanvasX/Y, canvas.height).
// Called from applyMapData (maps.js) and setCanvasSize (this file).
let starStyles = [];      // RD3: per-star fillStyle strings (seed-deterministic)
let floorGradient = null; // RD4: the background linear gradient (per canvas height)
let borderB1C = null;    // B1/C interval lists per side for drawBorderLine (map-load only; [from,to] values are canvas-independent)
function rebuildRenderCaches() {
  // RD3: star-field fillStyle strings. Each depends only on (seed, i), so the
  // field is identical for every map and every canvas size — rebuilt here
  // (cheap) so the per-frame drawStarField does no string allocation.
  starStyles = [];
  for (let i = 0; i < STAR_FIELD_COUNT; i++) {
    const alpha = 0.12 + starRand(STAR_FIELD_SEED, i, 2) * (0.40 - 0.12);
    starStyles[i] = "rgba(120,220,255," + alpha.toFixed(3) + ")";
  }
  // RD2: per-outline canvas-px points. fillPts = the outline lattice points;
  // strokePts = the WALL_LINE_INSET-inset points for closed loops (or the
  // lattice points for open paths). Both are canvas-px (nativeToCanvasX/Y),
  // so they depend on the canvas size.
  const toPx = (arr) =>
    arr.map((p) => ({
      x: nativeToCanvasX(p[0] * CONFIG.NATIVE_TILE),
      y: nativeToCanvasY(p[1] * CONFIG.NATIVE_TILE),
    }));
  if (wallOutlines) {
    for (const outline of wallOutlines) {
      const pts = outline.pts;
      outline._fillPx = toPx(pts);
      const strokePts = outline.closed ? insetClosed(pts, CONFIG.WALL_LINE_INSET) : pts;
      outline._strokePx = toPx(strokePts);
    }
  }
  // Border outlines (border ring: main line per side, border: true): no
  // inset (the line is already at the border position) and stroke-only —
  // the dark shading stays in drawBorderLine (B1/C strip), so _fillPx ===
  // _strokePx and drawWallOutline skips the fill pass for them.
  if (borderOutlines) {
    for (const outline of borderOutlines) {
      const px = toPx(outline.pts);
      outline._fillPx = px;
      outline._strokePx = px;
    }
  }
  // B1/C interval lists for drawBorderLine: filter+map once per map load /
  // resize instead of 8x per frame in drawBorderLine. Values are [from,to]
  // tile indices only, so they do not depend on canvas size.
  borderB1C = borderRuns ? {
    top: borderRuns.top.filter((run) => run.kind === "B1" || run.kind === "C").map((run) => [run.from, run.to]),
    bottom: borderRuns.bottom.filter((run) => run.kind === "B1" || run.kind === "C").map((run) => [run.from, run.to]),
    left: borderRuns.left.filter((run) => run.kind === "B1" || run.kind === "C").map((run) => [run.from, run.to]),
    right: borderRuns.right.filter((run) => run.kind === "B1" || run.kind === "C").map((run) => [run.from, run.to]),
  } : null;
  // RD4: the background gradient depends only on canvas.height (the floor
  // tile list itself is built in maps.js as `floorTiles`).
  floorGradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  floorGradient.addColorStop(0, "#062033");
  floorGradient.addColorStop(1, "#020a12");
}

// 80s maze wall: stroke a wall outline (the classic Pac-Man maze outline).
// The outline is a polyline of lattice points (tile units). Straight runs
// have no interior lattice points (merged in deriveWallOutlines), so lineTo
// gives clean straight lines; 90-degree corners are rounded with arcTo; free
// ends get semicircular round caps; closed loops are closed with closePath
// (starting at a corner). Outlines end exactly at the canvas edge (border
// edges are suppressed), so the round cap is clipped there, giving the
// straight dropoff the old borderExtend faked.
// Offsets a closed loop's points inward (toward the interior) by `d`
// tile-units, along each vertex's interior bisector. Used to pull the
// light-blue line back into the wall. The interior normal is picked from
// the loop's winding (not the centroid), so concave (reflex) corners are
// shifted into the wall, not out into the lane. Concave corners get the
// deeper WALL_LINE_INSET_CONCAVE so the line clears the 16px lane there.
function insetClosed(pts, d) {
  const n = pts.length;
  // Signed area (shoelace) to determine winding. In this grid (y down),
  // positive area = clockwise on screen; the interior sits on the left of
  // each directed edge for that winding.
  let area = 0;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    area += p[0] * q[1] - q[0] * p[1];
  }
  const interior = area > 0;
  const norm = (e) => interior ? [-e[1], e[0]] : [e[1], -e[0]];
  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n], cur = pts[i], next = pts[(i + 1) % n];
    const e1 = [cur[0] - prev[0], cur[1] - prev[1]];
    const e2 = [next[0] - cur[0], next[1] - cur[1]];
    const nn1 = norm(e1), nn2 = norm(e2);
    let bx = nn1[0] + nn2[0], by = nn1[1] + nn2[1];
    const bl = Math.hypot(bx, by) || 1;
    // Concave (reflex) corner: the turn is opposite the winding. These are
    // the T-junction bleed spots; use the deeper inset to clear the lane.
    const inDx = cur[0] - prev[0], inDy = cur[1] - prev[1];
    const outDx = next[0] - cur[0], outDy = next[1] - cur[1];
    const cross = inDx * outDy - inDy * outDx;
    const concave = (area > 0 && cross < 0) || (area < 0 && cross > 0);
    const dd = concave ? CONFIG.WALL_LINE_INSET_CONCAVE : d;
    out.push([cur[0] + (bx / bl) * dd, cur[1] + (by / bl) * dd]);
  }
  return out;
}

function drawWallOutline(outline) {
  // Corner radius and glow scale with the canvas (NATIVE_TILE * f * scaleX),
  // not a fixed TILE_SIZE, so the wall draw follows canvas resizes. Bay
  // outlines (kind: "b2bay") carry their own cornerRadius (capped at half
  // the bay height) so the arcs fit; all other outlines use the global
  // WALL_CORNER_RADIUS.
  const rFactor = outline.cornerRadius ?? CONFIG.WALL_CORNER_RADIUS;
  const r = CONFIG.NATIVE_TILE * rFactor * scaleX();
  // Per-vertex radii (stepped bay/fill outlines): cornerRadii[i] in tile
  // units, capped at half the shorter adjacent segment. Fallback: the
  // single cornerRadius above for all corners.
  const radiusAt = (i) =>
    outline.cornerRadii ? CONFIG.NATIVE_TILE * outline.cornerRadii[i] * scaleX() : r;
  const pts = outline.pts;
  if (pts.length < 2) return;
  // RD2: canvas-px point arrays are precomputed per map load / canvas resize
  // (rebuildRenderCaches). fillPts = the outline lattice points; strokePts =
  // the WALL_LINE_INSET-inset points for closed loops (or the lattice points
  // for open paths). No per-frame allocation here.
  const fillPts = outline._fillPx;
  const strokePts = outline._strokePx;
  // Invariant: rebuildRenderCaches() sets _fillPx/_strokePx for every
  // outline at map load / resize; a missing cache means the outline was
  // mutated without a rebuild — skip rather than crash.
  if (!fillPts || !strokePts) return;
  const trace = (px, closed) => {
    const n = px.length;
    ctx.beginPath();
    if (closed) {
      const dx = px[1].x - px[0].x, dy = px[1].y - px[0].y;
      const len = Math.hypot(dx, dy);
      ctx.moveTo(px[0].x + radiusAt(0) * dx / len, px[0].y + radiusAt(0) * dy / len);
    } else {
      ctx.moveTo(px[0].x, px[0].y);
    }
    for (let i = 1; i < n; i++) {
      if (outline.corners[i]) {
        const ni = (i + 1) % n;
        ctx.arcTo(px[i].x, px[i].y, px[ni].x, px[ni].y, radiusAt(i));
      } else ctx.lineTo(px[i].x, px[i].y);
    }
    if (closed) {
      ctx.arcTo(px[0].x, px[0].y, px[1].x, px[1].y, radiusAt(0));
      ctx.closePath();
    }
  };
  ctx.save();
  // Fill: shading on the outline (no inset). A outlines only — border
  // outlines (border: true) are stroke-only; their dark shading is a
  // separate pass (drawBorderLine B1/C strip).
  if (!outline.border) {
    trace(fillPts, outline.closed);
    if (outline.closed) {
      // fillOnly outlines (B2 bay background shading) are drawn before the
      // B1/C strip, so the strip covers the glow in the overlap region; the
      // glow is only visible where the B2 shading extends past the strip.
      ctx.shadowColor = "#1f8fa8";
      ctx.shadowBlur = CONFIG.NATIVE_TILE * 0.3 * scaleX();
      ctx.fillStyle = "#0a2a3a";
      ctx.fill();
    }
  }
  // Stroke: light-blue line inset by WALL_LINE_INSET for closed A loops.
  // Border outlines (border: true) are not inset — the line is already at
  // the border position (deriveBorderOutlines spine/fork geometry).
  // fillOnly outlines (the B2 bay background shading) are fill-only — no
  // stroke; the bay line is a separate border outline drawn on top.
  if (!outline.fillOnly) {
    trace(strokePts, outline.closed);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#2fd0e8";
    ctx.lineWidth = CONFIG.WALL_LINE_WIDTH;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
  }
  ctx.restore();
}

// B1/C border shading: the dark interior fill under the border line
// (canvas edge to native px 9.5, a bit beyond the 5.5 line) drawn per B1/C
// border run (borderRuns), with rounded quarter-arc shading corners where
// two B1/C runs meet at a map corner (radius WALL_CORNER_RADIUS, scaled by
// scaleX). The light-blue border line itself is now the border ring
// (drawWallOutline over borderOutlines: the spine per side, parallel to the
// canvas edge).
function drawBorderLine() {
  if (!borderRuns || !borderB1C) return;
  const R = grid.length, C = grid[0].length;
  const T = CONFIG.NATIVE_TILE;
  // B1+C runs per side (the shading strips): the runs that drawBorderLine
  // covers. C runs are single corner tiles; B1 runs are the floor-inboard
  // stretches between them. Cached in rebuildRenderCaches (borderB1C).
  const r = T * CONFIG.WALL_CORNER_RADIUS * scaleX();
  // Corner tiles (the map's four corners) shared by two B1/C runs get a
  // rounded arc; the straight runs trim back to the arc's tangent points.
  const first = (iv) => iv.length > 0 && iv[0][0] === 0;
  const last = (iv, n) => iv.length > 0 && iv[iv.length - 1][1] === n;
  const tl = first(borderB1C.top) && first(borderB1C.left);
  const tr = last(borderB1C.top, C - 1) && first(borderB1C.right);
  const bl = first(borderB1C.bottom) && last(borderB1C.left, R - 1);
  const br = last(borderB1C.bottom, C - 1) && last(borderB1C.right, R - 1);
  ctx.save();
  // Interior shading: fill from the canvas edge to native px 9.5 (a bit
  // beyond the 5.5 border line, the same WALL_LINE_INSET distance the
  // interior wallgroup fills run past their line), in the interior wall
  // fill color. At a shared
  // corner (two B1/C runs meeting at a map corner — always wall in a valid
  // map) the strips extend to the canvas edge and a rounded corner fill
  // (quarter arc, same radius as the line) covers the sharp inner corner,
  // so the shading curves like the border line.
  ctx.fillStyle = "#0a2a3a";
  // Shading inner boundary: native px 9.5 from each canvas edge (x and y
  // extents kept separate so free-resize ratios stay correct).
  const shX = nativeToCanvasX(9.5), shY = nativeToCanvasY(9.5);
  // Shading corner radius: same as the line's corner radius (r), positioned
  // 4px (WALL_LINE_INSET) toward the canvas edge. Must be < shX/shY so the
  // arc stays inside the canvas.
  const rsh = r;
  // The strips extend to the canvas edge at a shared corner (no trimming);
  // the rounded corner fill (drawn on top) covers the strip's sharp inner
  // corner with the arc, so the shading curves like the border line.
  for (const [a, b] of borderB1C.top) {
    const x0 = nativeToCanvasX(a * T);
    const x1 = (b === C - 1 && tr) ? canvas.width - shX
             : (a === 0 && tl) ? Math.max(nativeToCanvasX((b + 1) * T), shX)
             : nativeToCanvasX((b + 1) * T);
    ctx.fillRect(x0, 0, x1 - x0, shY);
  }
  // Bottom strip.
  for (const [a, b] of borderB1C.bottom) {
    const x0 = (a === 0 && bl) ? shX : nativeToCanvasX(a * T);
    const x1 = (b === C - 1 && br) ? canvas.width - shX : nativeToCanvasX((b + 1) * T);
    const y0 = nativeToCanvasY(R * T - 9.5);
    ctx.fillRect(x0, y0, x1 - x0, canvas.height - y0);
  }
  // Left strip.
  for (const [a, b] of borderB1C.left) {
    const y0 = nativeToCanvasY(a * T);
    const y1 = (b === R - 1 && bl) ? canvas.height - shY
             : (a === 0 && tl) ? Math.max(nativeToCanvasY((b + 1) * T), shY)
             : nativeToCanvasY((b + 1) * T);
    ctx.fillRect(0, y0, shX, y1 - y0);
  }
  // Right strip.
  for (const [a, b] of borderB1C.right) {
    const y0 = (a === 0 && tr) ? shY : nativeToCanvasY(a * T);
    const y1 = (b === R - 1 && br) ? canvas.height - shY : nativeToCanvasY((b + 1) * T);
    ctx.fillRect(canvas.width - shX, y0, shX, y1 - y0);
  }
  // Rounded shading corners at shared map corners: a quarter arc bulging
  // into the region the strips do NOT cover (past the strips' inner corner),
  // so it is visible against the same-color strips and matches the rounded
  // border line. Each corner fills from the canvas corner to just past the
  // strips' inner corner (shX/shY + rsh), with the inner corner rounded.
  if (tl) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(shX + rsh, 0);
    ctx.lineTo(shX + rsh, shY);
    ctx.arcTo(shX, shY, shX, shY + rsh, rsh);
    ctx.lineTo(0, shY + rsh);
    ctx.closePath();
    ctx.fill();
  }
  if (tr) {
    ctx.beginPath();
    ctx.moveTo(canvas.width, 0);
    ctx.lineTo(canvas.width - shX - rsh, 0);
    ctx.lineTo(canvas.width - shX - rsh, shY);
    ctx.arcTo(canvas.width - shX, shY, canvas.width - shX, shY + rsh, rsh);
    ctx.lineTo(canvas.width, shY + rsh);
    ctx.closePath();
    ctx.fill();
  }
  if (bl) {
    ctx.beginPath();
    ctx.moveTo(0, canvas.height);
    ctx.lineTo(shX + rsh, canvas.height);
    ctx.lineTo(shX + rsh, canvas.height - shY);
    ctx.arcTo(shX, canvas.height - shY, shX, canvas.height - shY - rsh, rsh);
    ctx.lineTo(0, canvas.height - shY - rsh);
    ctx.closePath();
    ctx.fill();
  }
  if (br) {
    ctx.beginPath();
    ctx.moveTo(canvas.width, canvas.height);
    ctx.lineTo(canvas.width - shX - rsh, canvas.height);
    ctx.lineTo(canvas.width - shX - rsh, canvas.height - shY);
    ctx.arcTo(canvas.width - shX, canvas.height - shY, canvas.width - shX, canvas.height - shY - rsh, rsh);
    ctx.lineTo(canvas.width, canvas.height - shY - rsh);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}


// Small easing helpers for the approved animation set (ported from
// design/parts/animations.js).
function lerp(a, b, t) { return a + (b - a) * t; }
function easeOutCubic(t) { t = Math.min(1, Math.max(0, t)); return 1 - Math.pow(1 - t, 3); }
function easeInOutCubic(t) { t = Math.min(1, Math.max(0, t)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
function easeOutBack(t) {
  t = Math.min(1, Math.max(0, t));
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

// Main body color per fruit type (used for the pickup burst).
const FRUIT_COLORS = {
  jellyfish: "#ff9ae0",
  seashell: "#ffb98a",
  starfish: "#ffc857",
  urchin: "#b06bff",
  conch: "#5fe8d8",
  pearl: "#e8f6ff",
  trident: "#9fd8ff",
  crown: "#ffd75e",
};

// Named magic constants (perf/hygiene cleanup; values unchanged).
const STAR_FIELD_SEED = 0x1234;   // deterministic star-field hash seed
const STAR_FIELD_COUNT = 300;     // star-field dot count
const FRUIT_SIZE_FRACTION = 0.78; // fruit overall size as a fraction of TILE_SIZE
const FRUIT_GLOW_FRACTION = 0.55; // fruit glow as a fraction of its size

// Total wedge-open time for the death animation: 1.0 + (PI - capturedHalf) /
// (PI - 0.02), where capturedHalf = lerp(0.02, 1.25, deathMouth). Yields
// 1.3 s (mouth fully open at death) to 2.0 s (mouth closed at death).
// Shared by startDeathAnim() and update() so the sim pause matches the anim.
function deathOpenDuration() {
  const capturedHalf = lerp(0.02, 1.25, deathMouth);
  return 1.0 + (Math.PI - capturedHalf) / (Math.PI - 0.02);
}

// Poof phase length (seconds) — shared so the sim pause covers the whole
// anim (wedge-open + poof) and the respawn lands exactly at the anim's end.
const DEATH_POOF = 1.0;

// Render-only player-death sequence: the REAL player sprite (captured mouth +
// facing at death) opens its mouth from the captured value to PI over
// deathOpenDuration() seconds (easeInOutCubic), the eye fades out over the
// same span, then a small particle poof. Triggered from update() once the
// hide-gap elapses. No size change (same sprite size as drawPlayer).
function startDeathAnim(x, y) {
  deathAnim = {
    x: x, y: y,
    poofed: false, poofT0: 0, ps: null,
    dir: deathFacing, mouth: deathMouth,
    capturedHalf: lerp(0.02, 1.25, deathMouth),
    duration: deathOpenDuration(),
  };
  deathAnimT = 0; // RD8: the anim is driven by accumulated sim time
}

function drawDeathAnim() {
  if (!deathAnim) return;
  // RD8: driven by deathAnimT (accumulated sim time in update(), main.js)
  // instead of the wall clock, so the anim stays in sync with the sim-time
  // deathPause even in a throttled tab.
  const age = deathAnimT;
  // Expiry is owned by update() (deathPause block clears deathAnim); this
  // guard is a pure read, no self-clear.
  if (age > deathAnim.duration + DEATH_POOF) return;
  // Same sprite size as drawPlayer (no size change / jump at death).
  const s = CONFIG.CHAR_SIZE * CONFIG.NATIVE_TILE * scaleX();
  const cx = nativeToCanvasX(deathAnim.x), cy = nativeToCanvasY(deathAnim.y);
  const k = Math.min(age / deathAnim.duration, 1);
  if (age < deathAnim.duration) {
    // Mouth opens from the captured half-angle to PI (fully open) over
    // duration seconds (easeInOutCubic); the eye fades out over the same
    // span. Same sprite + orientation transform as drawPlayer: left =
    // horizontal mirror, up/down = 90-degree rotations, right = untransformed.
    const half = lerp(deathAnim.capturedHalf, Math.PI, easeInOutCubic(k));
    ctx.save();
    ctx.translate(cx, cy);
    if (deathAnim.dir.dc < 0) {
      ctx.scale(-1, 1);
    } else if (deathAnim.dir.dr < 0) {
      ctx.rotate(-Math.PI / 2);
    } else if (deathAnim.dir.dr > 0) {
      ctx.rotate(Math.PI / 2);
    }
    ctx.shadowColor = "#3dff6a";
    ctx.shadowBlur = s * 0.5;
    ctx.fillStyle = "#3ce865";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, s / 2, half, Math.PI * 2 - half);
    ctx.closePath();
    ctx.fill();
    // Eye (white) + iris (black) — same as drawPlayer, wiped by the sweeping
    // mouth edge (clipped to the body wedge) rather than alpha-faded.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, s / 2, half, Math.PI * 2 - half);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(s * 0.02, -s * 0.16, s * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.arc(s * 0.02, -s * 0.16, s * 0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }
  if (age >= deathAnim.duration) {
    if (!deathAnim.poofed) {
      deathAnim.poofed = true;
      deathAnim.poofT0 = deathAnimT; // RD8
      const ps = [];
      const n = 10;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + 0.3;
        const sp = 40 + (i % 3) * 10; // native px/s, scaled to canvas px/s per axis
        ps.push({
          x: cx, y: cy,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          c: i % 2 === 0 ? "#3ce865" : "#d6ffe8",
        });
      }
      deathAnim.ps = ps;
    }
    const age2 = deathAnimT - deathAnim.poofT0; // RD8
    if (age2 < DEATH_POOF) {
      const k2 = age2 / DEATH_POOF;
      for (const p of deathAnim.ps) {
        ctx.globalAlpha = 1 - k2;
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.arc(p.x + p.vx * age2, p.y + p.vy * age2, 2.5 * (1 - 0.5 * k2), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }
}

// Shared render-only score popup: rises half a tile and fades out over
// `duration` seconds (sim-time age, advanced in update(); expiry owned by
// update()). Neon style, matching the board's glow.
function drawScorePopup(popup, duration, color) {
  if (!popup) return;
  const age = popup.age; // sim-time age, advanced in update()
  if (age > duration) return; // expiry owned by update()
  const p = age / duration; // 0..1
  const x = nativeToCanvasX(popup.x);
  const y = nativeToCanvasY(popup.y) - p * tilePx() * 0.5; // rise half a tile (RD7)
  ctx.save();
  ctx.globalAlpha = 1 - p;
  ctx.shadowColor = color;
  ctx.shadowBlur = tilePx() * 0.4; // RD7
  ctx.fillStyle = color;
  ctx.font = `bold ${Math.round(tilePx() * 0.55)}px monospace`; // RD7
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(popup.value), x, y);
  ctx.restore();
}

// Render-only: the score value earned by eating a ghost, shown at the eat
// spot during the ghost-eaten pause.
function drawGhostEatScore() {
  drawScorePopup(ghostEatAnim, CONFIG.GHOST_EATEN_PAUSE, "#7df9ff");
}

// Render-only: the points earned by eating a fruit, shown at the pickup spot
// for ~1 s. No simulation pause.
function drawFruitScore() {
  drawScorePopup(fruitScore, CONFIG.FRUIT_SCORE_TIME, "#ffd9a0");
}

// Render-only target-display info: per-ghost corridor-following simulated
// paths from each free, non-eyes ghost toward its live ghostTargetTile(g),
// steering greedily like pickGhostDir. Frightened ghosts show only their
// current heading (one segment, dimmed colour). Grey construction anchors
// are chase-only. Drawn over the maze/pellets, under the sprites.
function drawTargetDisplay() {
  if (game.state !== "playing" && game.state !== "paused" && game.state !== "start") return;
  if (!player) return;
  const chase = game.mode === "chase";
  const GREY = "#8a8aa8";
  const tileCentre = (t) => ({
    x: nativeToCanvasX((t.col + 0.5) * CONFIG.NATIVE_TILE),
    y: nativeToCanvasY((t.row + 0.5) * CONFIG.NATIVE_TILE),
  });
  const dashedLine = (x1, y1, x2, y2, color) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, tilePx() * 0.12);
    ctx.setLineDash([tilePx() * 0.35, tilePx() * 0.25]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  };
  // Solid translucent (50%) line, same width as dashedLine but no dash —
  // for coloured path / frightened-heading segments only (grey stays dashed).
  // offsetPx: perpendicular shift off the tile-centre line, by ghost
  // identity only (stable across frames). Adjacent ghosts are one line
  // width apart, so their lines just touch instead of overlapping.
  const solidLine = (x1, y1, x2, y2, color, offsetPx = 0) => {
    if (offsetPx !== 0) {
      // Shift along the minor axis (vertical for horizontal segments,
      // horizontal for vertical ones) — direction-independent, so a
      // ghost keeps the same side frame to frame.
      if (Math.abs(x2 - x1) >= Math.abs(y2 - y1)) {
        y1 += offsetPx; y2 += offsetPx;
      } else {
        x1 += offsetPx; x2 += offsetPx;
      }
    }
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, tilePx() * 0.12);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  };
  // Ghosts 1..4: -0.6, -0.2, +0.2, +0.6 line widths (lineWidth =
  // max(1, tilePx() * 0.12)); adjacent centre separation = 0.4 width, so
  // lines overlap slightly on straights. At a 90-degree corner the two
  // segments shift along different axes, so their shared corner moves by
  // sqrt(2) * offset; keeping max offset at 0.6 width keeps that step
  // under one width, so corners stay connected.
  const ghostLineOffset = (g) => (+g.id - 1 - 1.5) * 0.4 * Math.max(1, tilePx() * 0.12);
  const square = (x, y, color) => {
    const half = tilePx() * 0.25;
    ctx.save();
    ctx.fillStyle = color;
    ctx.fillRect(x - half, y - half, half * 2, half * 2);
    ctx.restore();
  };
  // Solid filled circle, diameter = the old square's width (radius tilePx()*0.25)
  // — coloured target marker only (grey markers still use square()).
  const targetCircle = (x, y, color) => {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, tilePx() * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  // Pure steering mirroring pickGhostDir's non-frightened branch exactly
  // (frozen target, tile + incoming direction): open neighbours only
  // (isFloor || isTunnelExit), no 180-degree reversal of incomingDir,
  // greedy Euclidean minimum, ties by dirTieRank (up > left > down > right).
  const steerGhostDir = (row, col, incoming, target) => {
    const reverse = { dr: -incoming.dr, dc: -incoming.dc };
    const options = DIRS.filter(
      (d) =>
        (isFloor(row + d.dr, col + d.dc) ||
         isTunnelExit(row + d.dr, col + d.dc)) &&
        ((incoming.dr === 0 && incoming.dc === 0) ||
         !(d.dr === reverse.dr && d.dc === reverse.dc)) &&
        // Red zone: UP banned (non-frightened simulation only).
        !(isInRedZone(row, col) && d.dr === -1 && d.dc === 0)
    );
    if (options.length === 0) return { dr: 0, dc: 0 };
    let best = options[0];
    let bestDist = euclideanTileDistance({ row: row + best.dr, col: col + best.dc }, target);
    for (let i = 1; i < options.length; i++) {
      const dist = euclideanTileDistance(
        { row: row + options[i].dr, col: col + options[i].dc }, target);
      if (dist < bestDist ||
          (dist === bestDist && dirTieRank(options[i]) < dirTieRank(best))) {
        best = options[i];
        bestDist = dist;
      }
    }
    return { dr: best.dr, dc: best.dc };
  };
  // Walk the ghost's simulated path from its actual position, one tile
  // centre at a time. Returns {points, breaks, loop, reached}: points[0]
  // is the ghost's actual position, then each arrival tile centre; breaks
  // marks segments split by a tunnel wrap (no connecting segment).
  const simulatePath = (g, startX, startY, target) => {
    const R = view.GRID_ROWS;
    const C = view.GRID_COLS;
    const maxSteps = R * C * 4;
    let steps = 0;
    let loop = false;
    let reached = false;
    const points = [{ x: startX, y: startY }];
    const breaks = [];
    let cur = { row: tileOfY(truePosY(g)), col: tileOfX(truePosX(g)) };
    const visited = new Set();
    // Advance one step in direction d, mirroring applyWrap (tunnel wrap
    // only, break flag). Sliding through wall tiles only after a wrap:
    // a non-floor tile before any wrap stops the walk (null) instead of
    // sliding through walls; after a wrap, keep d through wall tiles
    // until an isGhostFloor tile. Returns the landing tile, or null.
    const advance = (d) => {
      let r = cur.row + d.dr;
      let c = cur.col + d.dc;
      let brk = false;
      while (true) {
        if (++steps > maxSteps) return null;
        if (r < 0 || r >= R || c < 0 || c >= C) {
          if (!tunnels) return null;
          if (c === -1 || c === C) {
            if (!tunnels.rows.includes(r)) return null;
            c = (c === -1) ? C - 1 : 0;
          } else if (r === -1 || r === R) {
            if (!tunnels.cols.includes(c)) return null;
            r = (r === -1) ? R - 1 : 0;
          } else {
            return null;
          }
          brk = true;
        }
        if (isGhostFloor(r, c)) return { row: r, col: c, brk };
        if (!brk) return null;
        r += d.dr;
        c += d.dc;
      }
    };
    const pushArrival = (res) => {
      points.push(tileCentre(res));
      breaks.push(res.brk);
      cur = { row: res.row, col: res.col };
    };
    const walkFromArrival = (incoming) => {
      while (true) {
        if (cur.row === target.row && cur.col === target.col) {
          reached = true;
          return;
        }
        const out = steerGhostDir(cur.row, cur.col, incoming, target);
        if (out.dr === 0 && out.dc === 0) return; // dead end
        const key = `${cur.row},${cur.col},${out.dr},${out.dc}`;
        if (visited.has(key)) {
          loop = true;
          return;
        }
        visited.add(key);
        const res = advance(out);
        if (!res) return;
        pushArrival(res);
        incoming = out;
      }
    };
    if (g.dir.dr === 0 && g.dir.dc === 0) {
      walkFromArrival({ dr: 0, dc: 0 });
    } else {
      // First-arrival: if the ghost has not yet passed the centre of its
      // current tile along g.dir, its first arrival is that centre itself
      // (steer there, then walk) — do not advance past it yet.
      const cx = cur.col * CONFIG.NATIVE_TILE + CONFIG.NATIVE_TILE / 2;
      const cy = cur.row * CONFIG.NATIVE_TILE + CONFIG.NATIVE_TILE / 2;
      const x = truePosX(g), y = truePosY(g);
      const passed =
        (g.dir.dc > 0 && x > cx) || (g.dir.dc < 0 && x < cx) ||
        (g.dir.dr > 0 && y > cy) || (g.dir.dr < 0 && y < cy);
      if (!passed) {
        points.push(tileCentre(cur));
        breaks.push(false);
        walkFromArrival(g.dir);
      } else {
        const res = advance(g.dir);
        if (res) {
          pushArrival(res);
          walkFromArrival(g.dir);
        }
      }
    }
    return { points, breaks, loop, reached };
  };
  const pt = playerCenterTile();
  const playerCentre = tileCentre(pt);
  for (const g of game.entities) {
    if (g.type !== "ghost") continue;
    if (!targetDisplayPerGhost[g.id]) continue;
    if (g.inHouse || g.state === "eyes") continue;
    const gx = nativeToCanvasX(truePosX(g));
    const gy = nativeToCanvasY(truePosY(g));
    // Frightened: heading only — one solid translucent segment from the
    // actual position to the next tile centre in g.dir, in the dimmed
    // frightened colour. No target, arrowhead, loop ring, grey lines, or
    // simulation (frightened turns are PRNG-random, hence unpredictable).
    if (g.frightened) {
      if (g.dir.dr === 0 && g.dir.dc === 0) continue;
      const next = {
        row: tileOfY(truePosY(g)) + g.dir.dr,
        col: tileOfX(truePosX(g)) + g.dir.dc,
      };
      const nextCentre = tileCentre(next);
      solidLine(gx, gy, nextCentre.x, nextCentre.y,
                FRIGHTENED_COLORS[g.id].normal, ghostLineOffset(g));
      continue;
    }
    const target = ghostTargetTile(g);
    const targetCentre = tileCentre(target);
    // Display-only: Lumen's line is green — its cyan blends into the dark
    // background. The ghost sprite itself stays cyan.
    const color = g.id === "2" ? "#00ff66" : GHOST_COLORS[+g.id - 1];
    if (chase) {
      if (g.id === "2") {
        const a = game.entities.find((e) => e.type === "ghost" && e.id === "1");
        if (a && !a.inHouse) {
          // Up-facing bug (shared with Coral): 2 up AND 2 left.
          const p2 = playerFacingDir().dr === -1
            ? { row: pt.row - 2, col: pt.col - 2 }
            : { row: pt.row + playerFacingDir().dr * 2, col: pt.col + playerFacingDir().dc * 2 };
          const anglerCentre = tileCentre(ghostCenterTile(a));
          const p2Centre = tileCentre(p2);
          dashedLine(anglerCentre.x, anglerCentre.y, p2Centre.x, p2Centre.y, GREY);
          dashedLine(p2Centre.x, p2Centre.y, targetCentre.x, targetCentre.y, GREY);
          dashedLine(playerCentre.x, playerCentre.y, p2Centre.x, p2Centre.y, GREY);
          ctx.save();
          ctx.fillStyle = GREY;
          ctx.beginPath();
          ctx.arc(playerCentre.x, playerCentre.y, tilePx() * 0.18, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          square(p2Centre.x, p2Centre.y, GREY);
        }
      } else if (g.id === "3") {
        dashedLine(playerCentre.x, playerCentre.y, targetCentre.x, targetCentre.y, GREY);
      } else if (g.id === "4") {
        ctx.save();
        ctx.strokeStyle = GREY;
        ctx.lineWidth = Math.max(1, tilePx() * 0.12);
        ctx.setLineDash([tilePx() * 0.35, tilePx() * 0.25]);
        ctx.beginPath();
        ctx.ellipse(playerCentre.x, playerCentre.y, 8 * CONFIG.NATIVE_TILE * scaleX(), 8 * CONFIG.NATIVE_TILE * scaleY(), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    const path = simulatePath(g, gx, gy, target);
    for (let i = 1; i < path.points.length; i++) {
      if (!path.breaks[i - 1]) {
        solidLine(path.points[i - 1].x, path.points[i - 1].y,
                  path.points[i].x, path.points[i].y, color, ghostLineOffset(g));
      }
    }
    const last = path.points[path.points.length - 1];
    targetCircle(targetCentre.x, targetCentre.y, color);
    if (path.loop) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, tilePx() * 0.12);
      ctx.beginPath();
      ctx.arc(last.x, last.y, tilePx() * 0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}

// Render-only fruit-pickup particle burst (plain fills — no shadowBlur),
// ported from the demo's makeBurst/drawBurst.
function startFruitBurst(x, y, color) {
  const ps = [];
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3;
    const sp = 55 + (i % 3) * 12;
    ps.push({
      x: x, y: y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      c: i % 2 === 0 ? color : "#ffffff",
    });
  }
  fruitBurst = { age: 0, ps: ps }; // sim-time age, advanced in update()
}

function drawFruitBurst() {
  if (!fruitBurst) return;
  const age = fruitBurst.age; // sim-time age, advanced in update()
  if (age > 0.7) return; // expiry owned by update()
  const k = age / 0.7;
  for (const p of fruitBurst.ps) {
    ctx.globalAlpha = 1 - k;
    ctx.fillStyle = p.c;
    const sx = nativeToCanvasX(p.x);
    const sy = nativeToCanvasY(p.y);
    ctx.beginPath();
    ctx.arc(sx + p.vx * age, sy + p.vy * age, 3 * (1 - 0.5 * k), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Render-only level-clear full-canvas flash: fast attack, soft decay
// (alpha = 0.85 * (1-k)^2 over 1.3 s), ported from the demo.
function drawLevelClearFlash() {
  if (!levelClearFlash) return;
  const age = levelClearFlash.age; // sim-time age, advanced in update()
  const DUR = 1.3;
  if (age >= DUR) return; // expiry owned by update()
  const k = age / DUR;
  ctx.globalAlpha = 0.85 * (1 - k) * (1 - k);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalAlpha = 1;
}

// Render-only READY! text, shown below the ghost house (the corridor row
// immediately below the house, not inside it) for the first
// CONFIG.READY_TIME seconds of each level start and after each death.
function drawReady() {
  if (readyTimer <= 0) return;
  // Centered on the ghost-house door line (readyCenter.x * NATIVE_TILE) —
  // the same vertical line as the ghost spawn points (Angler/Coral).
  const cx = nativeToCanvasX(readyCenter.x * CONFIG.NATIVE_TILE);
  // Center on the corridor row immediately below the house: readyCenter.y is
  // the house's bottom row, so readyCenter.y * NATIVE_TILE + 4 lands in the
  // corridor row directly below the house (row 17 on the 80s map), clearly
  // below the house.
  const cy = nativeToCanvasY(readyCenter.y * CONFIG.NATIVE_TILE + 4);
  const text = "READY!";
  // Font ≈ the player/ghost sprite height (CHAR_SIZE * NATIVE_TILE native
  // px, scaled to canvas px), so the text reads about one sprite tall.
  const fs = Math.round(CONFIG.CHAR_SIZE * CONFIG.NATIVE_TILE * scaleX());
  ctx.save();
  ctx.fillStyle = "#ffff00";
  ctx.font = `bold ${fs}px monospace`;
  // Center the glyph bounding box on (cx, cy) — not just the baseline — so
  // the text sits visually centered in the tile.
  const m = ctx.measureText(text);
  const w = m.width;
  const h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  // Bubbly/inflated look: draw the glyphs with BOTH a #ffff00 fill and a
  // thick #ffff00 stroke (rounded joins/caps), which puffs the letters out
  // into a balloon/bubble style. All yellow — no dark outline.
  ctx.strokeStyle = "#ffff00";
  ctx.lineWidth = 3.5;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.fillText(text, cx - w / 2, cy - h / 2);
  ctx.strokeText(text, cx - w / 2, cy - h / 2);
  ctx.restore();
}

// board

// Ghost-house wall: the old-style sharp (miter-join) rectangle stroked at
// T * 0.5 thickness, centered 0.5 tile outside the house boundary (the
// pen-ring centerline). Drawn as ONE continuous OPEN subpath (NOT closed) —
// the top edge from doorLeft to doorRight is left undrawn (the door gap).
// The door is a thinner white span drawn separately on top of that gap, so
// no blue line runs behind it. Derived from the grid (house bbox + door
// tiles) so it works for any map with a house.
function drawHouseWalls() {
  if (!ghostHouse || !ghostHouse.interior.length) return; // no house present
  // RD9: interior bbox min/max are precomputed per map load (maps.js
  // deriveGhostHouse) — no per-frame map() over the interior tiles.
  const minRow = ghostHouse.minRow;
  const maxRow = ghostHouse.maxRow;
  const minCol = ghostHouse.minCol;
  const maxCol = ghostHouse.maxCol;
  // Door column center: the border between the two door tiles of the pair
  // (same derivation as maps.js deriveGhostHouse: (min+max)/2 + 0.5).
  const colCenter = ghostHouse.door.colCenter;
  // Pen-ring centerline rectangle (tile units): 0.5 tile outside the house
  // boundary on each side (house boundary edges are minCol / maxCol+1 and
  // minRow / maxRow+1).
  const left = minCol - 0.5;
  const right = maxCol + 1.5;
  const top = minRow - 0.5;
  const bottom = maxRow + 1.5;
  // Door gap on the top edge: the two door tiles, centered on the door column
  // (colCenter). The ring is drawn as ONE continuous open subpath that skips
  // this gap; a thin white span (0.3 tile) is drawn separately over it.
  const doorLeft = colCenter - 1;
  const doorRight = colCenter + 1;
  ctx.save();
  ctx.strokeStyle = "#2fd0e8";
  ctx.lineWidth = CONFIG.NATIVE_TILE * 0.5 * scaleX();
  ctx.lineCap = "butt";
  ctx.lineJoin = "miter";
  ctx.shadowColor = "#1f8fa8";
  ctx.shadowBlur = CONFIG.NATIVE_TILE * 0.3 * scaleX();
  // Ring: ONE continuous open subpath (moveTo doorLeft on the top edge, then
  // LEFT to the top-left corner, DOWN the left edge, ACROSS the bottom, UP
  // the right edge to doorRight on the top edge). NOT closed — the top edge
  // from doorLeft to doorRight is the door gap (no blue there). One moveTo +
  // five lineTo, no closePath: miter joins at all four corners give clean
  // corners, with no gap and no double-drawing. Position-independent:
  // derived from the ring bbox.
  ctx.beginPath();
  ctx.moveTo(nativeToCanvasX(doorLeft * CONFIG.NATIVE_TILE), nativeToCanvasY(top * CONFIG.NATIVE_TILE));
  ctx.lineTo(nativeToCanvasX(left * CONFIG.NATIVE_TILE), nativeToCanvasY(top * CONFIG.NATIVE_TILE));
  ctx.lineTo(nativeToCanvasX(left * CONFIG.NATIVE_TILE), nativeToCanvasY(bottom * CONFIG.NATIVE_TILE));
  ctx.lineTo(nativeToCanvasX(right * CONFIG.NATIVE_TILE), nativeToCanvasY(bottom * CONFIG.NATIVE_TILE));
  ctx.lineTo(nativeToCanvasX(right * CONFIG.NATIVE_TILE), nativeToCanvasY(top * CONFIG.NATIVE_TILE));
  ctx.lineTo(nativeToCanvasX(doorRight * CONFIG.NATIVE_TILE), nativeToCanvasY(top * CONFIG.NATIVE_TILE));
  ctx.stroke();
  // Door: a thin white span over the top edge's center, spanning the two door
  // tiles (doorLeft -> doorRight) and centered on the top centerline. Drawn
  // as a separate stroke on top of the ring. Width = 0.3 tile (2.4px),
  // thinner than the ring's 0.5-tile light-blue line. No shadow.
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = CONFIG.NATIVE_TILE * 0.3 * scaleY();
  ctx.lineCap = "butt";
  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
  ctx.beginPath();
  ctx.moveTo(nativeToCanvasX(doorLeft * CONFIG.NATIVE_TILE), nativeToCanvasY(top * CONFIG.NATIVE_TILE));
  ctx.lineTo(nativeToCanvasX(doorRight * CONFIG.NATIVE_TILE), nativeToCanvasY(top * CONFIG.NATIVE_TILE));
  ctx.stroke();
  ctx.restore();
}

function drawMaze() {
  const W = canvas.width;
  const H = canvas.height;

  // Background: vertical gradient from deep blue to near-black. RD4: the
  // gradient is cached per canvas height (rebuildRenderCaches) instead of
  // being recreated every frame.
  ctx.fillStyle = floorGradient;
  ctx.fillRect(0, 0, W, H);

  // Faint plankton star-field drifting in the dark: a deterministic field of
  // tiny cyan-blue dots (see drawStarField). 300 dots (2x the previous 150),
  // varied brightness (alpha 0.12..0.40), tiny radius (T*0.03..T*0.05) —
  // subtle, and never read as path-pellets (radius T*0.11).
  drawStarField(0, 0, W, H, STAR_FIELD_SEED, STAR_FIELD_COUNT);

  // Floor + house pass (walls are drawn as outlines below). House tiles get
  // the same subtle fill as the floor: the house interior has no background
  // of its own (the #08081a rim and #12122e face are gone), so it shows the
  // exact same star-field look as the rest of the board. RD4: iterate the
  // precomputed floor-tile list (maps.js `floorTiles` — every non-wall tile)
  // instead of scanning every grid cell and testing for walls.
  ctx.fillStyle = "rgba(10,40,60,0.3)";
  for (const t of floorTiles) {
    const x = nativeToCanvasX(t.c * CONFIG.NATIVE_TILE);
    const y = nativeToCanvasY(t.r * CONFIG.NATIVE_TILE);
    ctx.fillRect(x, y, CONFIG.NATIVE_TILE * scaleX(), CONFIG.NATIVE_TILE * scaleY());
  }

  // Red/pink zone display (render-only toggle): red tint on red-zone tiles
  // only while the rule applies (non-frightened); pink tint on tunnel-zone
  // tiles always (tunnel slowdown applies in every mode).
  if (displayRedPinkZones) {
    for (const t of floorTiles) {
      const inRed = frightenedTimer <= 0 && isInRedZone(t.r, t.c);
      const inPink = !inRed && isInTunnelZone(t.r, t.c);
      if (!inRed && !inPink) continue;
      const x = nativeToCanvasX(t.c * CONFIG.NATIVE_TILE);
      const y = nativeToCanvasY(t.r * CONFIG.NATIVE_TILE);
      ctx.fillStyle = inRed ? "rgba(255, 40, 40, 0.30)" : "rgba(255, 45, 210, 0.35)";
      ctx.fillRect(x, y, CONFIG.NATIVE_TILE * scaleX(), CONFIG.NATIVE_TILE * scaleY());
    }
  }

  // Wall-outline pass: stroke the A interior wallgroup outlines.
  for (const outline of wallOutlines) drawWallOutline(outline);

  // B2 bay background shading (fillOnly outlines): drawn before the B1/C
  // strip so the strip covers the glow in the overlap region; the glow is
  // only visible where the B2 shading extends past the strip.
  for (const outline of borderOutlines) {
    if (outline.fillOnly) drawWallOutline(outline);
  }

  // B1/C border shading: the dark interior fill under the border line
  // (canvas edge to native px 9.5) with rounded corner shading.
  drawBorderLine();

  // House-wall pen ring: the thicker square light-blue line around the
  // ghost house (kept per user request). The house interior has no fill of
  // its own (drawHouseTile was removed); it shows the shared star-field.
  drawHouseWalls();

  // Border-ring pass: the light-blue border line (the spine per side,
  // parallel to the canvas edge, from borderOutlines) drawn after the dark
  // shading so the line sits on top. Stroke-only, no inset (drawWallOutline's
  // border case).
  for (const outline of borderOutlines) {
    if (!outline.fillOnly) drawWallOutline(outline);
  }

}

function drawPellets(killScreen) {
  const T = tilePx(); // RD7: pellet sizes track the canvas scale
  const C = view.GRID_COLS;
  const split = Math.floor(C / 2);
  ctx.save();
  ctx.shadowColor = "#3fd8ff";
  ctx.shadowBlur = T * 0.3;
  ctx.fillStyle = "#7fe8ff";
  pelletRender.forEach((p) => {
    if (killScreen && p.c >= split) return; // dots only on the left half
    ctx.beginPath();
    ctx.arc(nativeToCanvasX(p.x), nativeToCanvasY(p.y), T * 0.11, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
  // Power pellets: radius + alpha sine pulse (approved animation), with a
  // soft plain-fill halo tracking the pulse (no shadowBlur on the halo).
  // Regular pellets above stay static.
  const t = performance.now() / 1000;
  const pulse = Math.sin(t * 4);
  ctx.save();
  ctx.globalAlpha = 0.16 + 0.1 * pulse;
  ctx.fillStyle = "#a0ffe0";
  powerPelletRender.forEach((p) => {
    if (killScreen && p.c >= split) return; // dots only on the left half
    ctx.beginPath();
    ctx.arc(nativeToCanvasX(p.x), nativeToCanvasY(p.y), T * 0.46 + T * 0.13 * pulse, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 0.75 + 0.25 * pulse;
  ctx.shadowColor = "#5ff0c0";
  ctx.shadowBlur = T * 0.6;
  ctx.fillStyle = "#a0ffe0";
  powerPelletRender.forEach((p) => {
    if (killScreen && p.c >= split) return; // dots only on the left half
    ctx.beginPath();
    ctx.arc(nativeToCanvasX(p.x), nativeToCanvasY(p.y), T * 0.26 * (1 + 0.28 * pulse), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

// Draw the kill-screen garble field over the right half of the maze
// (cols >= floor(C/2)). Each tile gets an opaque dark background (covering
// any wall/floor underneath) plus a glyph from the seeded field.
function drawGarbleField() {
  if (!garbleField) return;
  // RD1: each garble square is placed by the native->canvas mapping
  // (nativeToCanvasX/Y) at the maze tile it covers, sized to exactly one
  // native tile (NATIVE_TILE*scaleX/Y). This fixes the legacy canvas-px
  // math ((c-1)*TILE_SIZE) that left the rightmost maze column un-garbled
  // and pushed the rightmost square off-canvas.
  const w = tilePx();
  const h = tilePy();
  const R = view.GRID_ROWS;
  const C = view.GRID_COLS;
  const split = Math.floor(C / 2);
  const t = performance.now() / 1000;
  ctx.save();
  ctx.font = "bold " + Math.floor(w * 0.58) + "px 'Courier New', Courier, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let r = 0; r < R; r++) {
    for (let c = split; c < C; c++) {
      const x = nativeToCanvasX(c * CONFIG.NATIVE_TILE);
      const y = nativeToCanvasY(r * CONFIG.NATIVE_TILE);
      ctx.fillStyle = "#05050c";
      ctx.fillRect(x, y, w, h);
      const g = garbleField[r][c];
      if (g) {
        // Subtle deterministic flicker (per-glyph phase from the seed):
        // alpha oscillates between 0.55 and 1.0 at ~0.5 Hz.
        ctx.globalAlpha = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * 3 + g.phase));
        ctx.fillStyle = g.color;
        ctx.fillText(g.char, x + w / 2, y + h / 2);
      }
    }
  }
  ctx.restore();
}

// fruit

// Trace a star polygon (points spikes, alternating outer/inner radii).
function starPath(cx, cy, outer, inner, points) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const x = cx + r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

// Draw the active fruit on its tile: a simple, distinct shape per fruit
// type, deep-sea themed to match the glow aesthetic (the visual polish
// pass is a later phase — keep it clean but basic).
function drawFruit() {
  if (!fruit) return;
  const T = tilePx(); // RD7: fruit sizes track the canvas scale
  const cx = nativeToCanvasX(fruit.cxNative);
  // Approved spawn pop: scale in over 0.6 s with a back-ease overshoot,
  // then bob gently (sin at 3 rad/s, ±2 px) for the rest of the window.
  const t = performance.now() / 1000;
  const age = t - (fruit.spawnT || t);
  const pop = age < 0.6 ? easeOutBack(age / 0.6) : 1;
  const bob = age >= 0.6 ? Math.sin(t * 3) * 2 : 0;
  const cy = nativeToCanvasY((fruit.row + 0.5) * CONFIG.NATIVE_TILE) + bob;
  const s = T * FRUIT_SIZE_FRACTION * pop; // overall size (was T * 0.7 — slightly larger presence)
  const glow = s * FRUIT_GLOW_FRACTION; // consistent glow across all fruit
  ctx.save();
  ctx.lineCap = "round";
  switch (fruit.type) {
    case "jellyfish": {
      // Pink dome with four trailing tentacles.
      ctx.shadowColor = "#ff7ad9";
      ctx.shadowBlur = glow;
      ctx.fillStyle = "#ff9ae0";
      ctx.beginPath();
      ctx.arc(cx, cy - s * 0.08, s * 0.32, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#ff7ad9";
      ctx.lineWidth = T * 0.05;
      for (let i = -1.5; i <= 1.5; i += 1) {
        ctx.beginPath();
        ctx.moveTo(cx + i * s * 0.16, cy);
        ctx.quadraticCurveTo(cx + i * s * 0.26, cy + s * 0.18, cx + i * s * 0.16, cy + s * 0.4);
        ctx.stroke();
      }
      break;
    }
    case "seashell": {
      // Coral scallop: a fan opening upward with ribs.
      ctx.shadowColor = "#ff9e6b";
      ctx.shadowBlur = glow;
      ctx.fillStyle = "#ffb98a";
      ctx.beginPath();
      ctx.moveTo(cx, cy + s * 0.32);
      ctx.arc(cx, cy + s * 0.32, s * 0.42, Math.PI * 1.15, Math.PI * 1.85);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#d97a3c";
      ctx.lineWidth = T * 0.05;
      for (let i = -2; i <= 2; i++) {
        const a = Math.PI * 1.5 + i * 0.28;
        ctx.beginPath();
        ctx.moveTo(cx, cy + s * 0.32);
        ctx.lineTo(cx + Math.cos(a) * s * 0.42, cy + s * 0.32 + Math.sin(a) * s * 0.42);
        ctx.stroke();
      }
      break;
    }
    case "starfish": {
      // Five-pointed star, warm yellow-orange, with a center dot.
      ctx.shadowColor = "#ffc857";
      ctx.shadowBlur = glow;
      ctx.fillStyle = "#ffc857";
      starPath(cx, cy, s * 0.42, s * 0.18, 5);
      ctx.fill();
      ctx.fillStyle = "#e0a030";
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.08, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "urchin": {
      // Purple ball with sixteen alternating-length radial spikes.
      ctx.shadowColor = "#b06bff";
      ctx.shadowBlur = glow;
      ctx.strokeStyle = "#b06bff";
      ctx.lineWidth = T * 0.05;
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        const len = i % 2 === 0 ? s * 0.46 : s * 0.34;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * s * 0.24, cy + Math.sin(a) * s * 0.24);
        ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
        ctx.stroke();
      }
      ctx.fillStyle = "#b06bff";
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.24, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "conch": {
      // Teal shell: an outer rim with an inner swirl.
      ctx.shadowColor = "#5fe8d8";
      ctx.shadowBlur = glow;
      ctx.strokeStyle = "#5fe8d8";
      ctx.lineWidth = T * 0.07;
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.36, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.22, 0.5, Math.PI * 1.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + s * 0.06, cy + s * 0.05, s * 0.08, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case "pearl": {
      // Pale glowing pearl with a highlight.
      ctx.shadowColor = "#aee4ff";
      ctx.shadowBlur = glow;
      ctx.fillStyle = "#e8f6ff";
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx - s * 0.08, cy - s * 0.09, s * 0.08, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "trident": {
      // Steel-blue trident: shaft, crossbar, three prongs.
      ctx.shadowColor = "#9fd8ff";
      ctx.shadowBlur = glow;
      ctx.strokeStyle = "#9fd8ff";
      ctx.lineWidth = T * 0.09;
      ctx.beginPath();
      ctx.moveTo(cx, cy + s * 0.44);
      ctx.lineTo(cx, cy - s * 0.05); // shaft
      ctx.moveTo(cx - s * 0.26, cy - s * 0.36);
      ctx.lineTo(cx - s * 0.26, cy - s * 0.05); // left prong
      ctx.moveTo(cx, cy - s * 0.42);
      ctx.lineTo(cx, cy - s * 0.05); // middle prong
      ctx.moveTo(cx + s * 0.26, cy - s * 0.36);
      ctx.lineTo(cx + s * 0.26, cy - s * 0.05); // right prong
      ctx.moveTo(cx - s * 0.26, cy - s * 0.05);
      ctx.lineTo(cx + s * 0.26, cy - s * 0.05); // crossbar
      ctx.stroke();
      break;
    }
    case "crown": {
      // Gold crown: base band with three spikes and gems.
      ctx.shadowColor = "#ffd75e";
      ctx.shadowBlur = glow;
      ctx.fillStyle = "#ffd75e";
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.35, cy + s * 0.22);
      ctx.lineTo(cx - s * 0.35, cy - s * 0.12);
      ctx.lineTo(cx - s * 0.175, cy + s * 0.03);
      ctx.lineTo(cx, cy - s * 0.34);
      ctx.lineTo(cx + s * 0.175, cy + s * 0.03);
      ctx.lineTo(cx + s * 0.35, cy - s * 0.12);
      ctx.lineTo(cx + s * 0.35, cy + s * 0.22);
      ctx.closePath();
      ctx.fill();
      // Base band.
      ctx.fillStyle = "#c8963a";
      ctx.fillRect(cx - s * 0.35, cy + s * 0.12, s * 0.7, s * 0.16);
      // Gems.
      ctx.fillStyle = "#fff";
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.arc(cx + i * s * 0.2, cy + s * 0.2, s * 0.045, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
  }
  ctx.restore();
}

// player

function drawPlayer() {
  if (!player) return;
  // Hidden only while the death animation is drawing (wedge-open + poof).
  // VISIBLE during the contact freeze and the hide-gap, showing the frozen
  // captured mouth/facing (playerMouth/playerFacing are held, not reset).
  if (deathAnim) return;
  if (ghostEatPause > 0) return; // hidden during the ghost-eaten pause
  const s = CONFIG.CHAR_SIZE * CONFIG.NATIVE_TILE * scaleX();
  const cx = nativeToCanvasX(truePosX(player));
  const cy = nativeToCanvasY(truePosY(player));

  // godMode: draw an embedded god face (god-faces.js) instead of the
  // wedge. Frightened overrides direction; otherwise the face follows
  // actual movement (same test as main.js), else idle. Visible height
  // equals the sprite diameter s; the bbox center lands on (cx, cy).
  // No glow, rotation, or mirroring — each face is drawn as-is.
  if (godMode) {
    let key = "idle";
    if (frightenedTimer > 0) {
      key = "frightened";
    } else if ((player.dir.dr !== 0 || player.dir.dc !== 0)
               && player.pause <= 0 && deathContact <= 0) {
      if (player.dir.dc < 0) key = "left";
      else if (player.dir.dc > 0) key = "right";
      else if (player.dir.dr < 0) key = "up";
      else key = "down";
    }
    const face = GOD_FACES[key] || GOD_FACES.idle;
    const k = s / (face.bbox[3] - face.bbox[1]);
    ctx.save();
    ctx.translate(cx - ((face.bbox[0] + face.bbox[2]) / 2) * k,
                  cy - ((face.bbox[1] + face.bbox[3]) / 2) * k);
    ctx.scale(k, k);
    for (const p of face.paths) {
      ctx.fillStyle = p.fill;
      ctx.fill(facePath(p.d));
    }
    ctx.restore();
    return;
  }

  // RD5: the mouth oscillation + facing are computed once per frame in
  // update() (main.js) before render() — render no longer mutates sim
  // state. drawPlayer only reads playerMouth/playerFacing here. The mouth
  // opens/closes at 12 rad/s while moving and FREEZES (holds its current
  // angle) whenever the player is not moving — including the 1-frame eating
  // pause and the contact freeze (deathContact > 0), where the mouth holds
  // its captured value ("exactly as he was").
  const half = lerp(0.02, 1.25, playerMouth);

  // Body: a pac shape (wedge with an open mouth), with a warm glow,
  // oriented to the facing direction. Left is a horizontal mirror (NOT a
  // 180-degree rotation, which would flip the character upside-down);
  // up/down are 90-degree rotations; right is untransformed.
  ctx.save();
  ctx.translate(cx, cy);
  if (playerFacing.dc < 0) {
    ctx.scale(-1, 1);
  } else if (playerFacing.dr < 0) {
    ctx.rotate(-Math.PI / 2);
  } else if (playerFacing.dr > 0) {
    ctx.rotate(Math.PI / 2);
  }
  ctx.shadowColor = "#3dff6a";
  ctx.shadowBlur = s * 0.5;
  ctx.fillStyle = "#3ce865";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, s / 2, half, Math.PI * 2 - half);
  ctx.closePath();
  ctx.fill();

  // Eye (white) — forward-up in the facing frame.
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(s * 0.02, -s * 0.16, s * 0.11, 0, Math.PI * 2);
  ctx.fill();
  // Iris (black) — a small circle inside the white eye (like Angler/Coral).
  ctx.fillStyle = "#000";
  ctx.beginPath();
  ctx.arc(s * 0.02, -s * 0.16, s * 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ghosts

// Eyes-only render for the 'eyes' state: two white ellipses with dark
// pupils (offset toward the direction of travel), no body.
function drawGhostEyes(g, cy) {
  const s = CONFIG.CHAR_SIZE * CONFIG.NATIVE_TILE * scaleX();
  const w = s;
  const cx = nativeToCanvasX(g.x);
  const ey = cy - s * 0.055;
  // Fading afterimage trail (approved animation): the trail points are
  // stored in native coords (pushed in updateEyes, ghosts.js — RD5, so
  // render no longer mutates sim state) and converted to canvas px here at
  // draw time (RD6), so the trail stays correct after a canvas resize.
  // No shadowBlur on the trail.
  ctx.save();
  for (let i = 0; i < g.trail.length - 1; i++) {
    const k = (i + 1) / g.trail.length;
    ctx.globalAlpha = k * 0.45;
    ctx.fillStyle = "#fff";
    const tx = nativeToCanvasX(g.trail[i].x);
    const ty = nativeToCanvasY(g.trail[i].y) - s * 0.055;
    ctx.beginPath();
    ctx.arc(tx, ty, lerp(2, 6, k), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.shadowColor = "#7fe8ff";
  ctx.shadowBlur = s * 0.35;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.ellipse(cx - w * 0.18, ey, w * 0.13, w * 0.16, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + w * 0.18, ey, w * 0.13, w * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  // Pupils look toward the direction of travel.
  const px = g.dir.dc * w * 0.03;
  const py = g.dir.dr * w * 0.03;
  ctx.fillStyle = "#123";
  ctx.beginPath();
  ctx.ellipse(cx - w * 0.18 + px, ey + py, w * 0.06, w * 0.07, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + w * 0.18 + px, ey + py, w * 0.06, w * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Mockup design #22 face data, in viewBox units (100 wide x 110 tall —
// the same ratio as the game's ghost body box). Per look: eye centers,
// pupil centers, and eyebrows (line segments [x1,y1,x2,y2] or path
// strings). Extras: per-ghost mouth / teeth / tongue / cheeks / hair / lips.
const GHOST_FACES = [
  { // 0: Angler — spiky crown, zigzag teeth
    eyeRx: 11, eyeRy: 13, pupilR: 4.5, browW: 4,
    eyes: { up: [[32, 50], [68, 50]], down: [[32, 50], [68, 50]], left: [[32, 50], [68, 50]], right: [[32, 50], [68, 50]] },
    pupils: { up: [[32, 45], [68, 45]], down: [[32, 55], [68, 55]], left: [[28, 50], [64, 50]], right: [[36, 50], [72, 50]] },
    brows: { up: [[20, 37, 44, 43], [80, 37, 56, 43]], down: [[20, 42, 44, 48], [80, 42, 56, 48]], left: [[20, 40, 44, 46], [80, 40, 56, 46]], right: [[20, 40, 44, 46], [80, 40, 56, 46]] },
    mouth: "M30 75 Q50 80 70 75",
    mouthW: 3,
    teeth: "M30 75.5 L36 76 L33 84 Z M40 76.5 L46 77.5 L43 85 Z M50 77.5 L56 76.5 L53 85 Z M60 76 L66 75.5 L63 84 Z",
  },
  { // 1: Lumen — twin-arc crown, lidded eyes, stroked mouth, pink lips
    eyeRx: 10, eyeRy: 10, pupilR: 2.5, browW: 3,
    eyes: { up: [[32, 52], [68, 52]], down: [[32, 52], [68, 52]], left: [[32, 52], [68, 52]], right: [[32, 52], [68, 52]] },
    eyelids: { up: 45, down: 53, left: 49, right: 49 },
    pupils: { up: [[32, 48], [68, 48]], down: [[32, 57], [68, 57]], left: [[30, 52], [66, 52]], right: [[34, 52], [70, 52]] },
    brows: { up: [[24, 41, 40, 41], [60, 41, 76, 41]], down: [[24, 41, 40, 41], [60, 41, 76, 41]], left: [[24, 38, 40, 40], [60, 40, 76, 42]], right: [[24, 42, 40, 40], [60, 38, 76, 40]] },
    mouth: "M41 72 Q50 75 59 72",
    mouthW: 3,
    lips: [50, 80, 5, 7],
  },
  { // 2: Coral — arched dome, arched brows + hair wisps, cheeks, open mouth
    eyeRx: 11, eyeRy: 13, pupilR: 5, browW: 3, hairW: 2.5,
    eyes: { up: [[32, 50], [68, 50]], down: [[32, 50], [68, 50]], left: [[28, 50], [64, 50]], right: [[36, 50], [72, 50]] },
    pupils: { up: [[32, 46], [68, 46]], down: [[32, 54], [68, 54]], left: [[24, 50], [60, 50]], right: [[40, 50], [76, 50]] },
    brows: { up: ["M22 33 Q32 28 42 33", "M58 33 Q68 28 78 33"], down: ["M22 37 Q32 34 42 37", "M58 37 Q68 34 78 37"], left: ["M18 34 Q28 29 38 34", "M54 34 Q64 29 74 34"], right: ["M26 34 Q36 29 46 34", "M62 34 Q72 29 82 34"] },
    hair: { up: ["M24 32.1 L20 25", "M29 30.7 L26 23", "M76 32.1 L80 25", "M71 30.7 L74 23"], down: ["M24 36.1 L20 29", "M29 34.7 L26 27", "M76 36.1 L80 29", "M71 34.7 L74 27"], left: ["M20 33.1 L16 26", "M25 31.7 L22 24", "M56 33.1 L60 26", "M54 34 L54 24"], right: ["M44 33.1 L40 26", "M46 34 L46 24", "M80 33.1 L84 26", "M75 31.7 L78 24"] },
    cheeks: { rx: 7, ry: 4, up: [[20, 62], [80, 62]], down: [[20, 62], [80, 62]], left: [[16, 62], [76, 62]], right: [[24, 62], [84, 62]] },
    mouth: { up: "M34 70 Q50 87 66 70 Z", down: "M38 72 Q50 83 62 72 Z", left: "M30 71 Q45 86 60 71 Z", right: "M40 71 Q55 86 70 71 Z" },
  },
  { // 3: Clove — smooth dome, straight brows, open mouth with tongue
    eyeRx: 12, eyeRy: 13, pupilR: 5, browW: 2.5,
    eyes: { up: [[32, 50], [68, 50]], down: [[32, 50], [68, 50]], left: [[32, 50], [68, 50]], right: [[32, 50], [68, 50]] },
    pupils: { up: [[32, 47], [68, 47]], down: [[32, 53], [68, 53]], left: [[29, 50], [65, 50]], right: [[35, 50], [71, 50]] },
    brows: { up: [[25, 33, 39, 33], [61, 33, 75, 33]], down: [[25, 35, 39, 39], [61, 39, 75, 35]], left: [[25, 33, 39, 33], [61, 36, 75, 36]], right: [[25, 36, 39, 36], [61, 33, 75, 33]] },
    mouth: { up: [50, 78, 6, 7], down: [50, 78, 6, 7], left: [48.5, 78, 6, 7], right: [51.5, 78, 6, 7] },
    tongue: { up: "M53 84 q4 7 0 11 q-4 -5 0 -11", down: "M53 84 q4 7 0 11 q-4 -5 0 -11", left: "M51.5 84 q4 7 0 11 q-4 -5 0 -11", right: "M54.5 84 q4 7 0 11 q-4 -5 0 -11" },
  },
];

// Cached Path2D objects for the face path strings (built once).
const _facePathCache = new Map();
function facePath(d) {
  let p = _facePathCache.get(d);
  if (!p) { p = new Path2D(d); _facePathCache.set(d, p); }
  return p;
}

// Look direction from the ghost's travel direction; straight ahead
// (down look) when not moving. In-house ghosts always look down.
function ghostLook(g) {
  if (g.inHouse) return "down";
  if (g.dir.dc === -1) return "left";
  if (g.dir.dc === 1) return "right";
  if (g.dir.dr === -1) return "up";
  return "down";
}

// Draw a ghost's face (mockup design #22) inside the transformed viewBox
// frame set up by drawGhost (origin at the body's top-left, uniform scale).
function drawGhostFace(v, look) {
  const f = GHOST_FACES[v];
  const eyes = f.eyes[look];
  const pupils = f.pupils[look];
  const brows = f.brows[look];

  const strokePaths = (paths, width) => {
    ctx.lineWidth = width;
    ctx.strokeStyle = "#123";
    ctx.lineCap = "round";
    for (const d of paths) ctx.stroke(facePath(d));
  };
  const strokeSegs = (segs, width) => {
    ctx.lineWidth = width;
    ctx.strokeStyle = "#123";
    ctx.lineCap = "round";
    ctx.beginPath();
    for (const s of segs) { ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); }
    ctx.stroke();
  };
  const fillEyes = () => {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.ellipse(eyes[0][0], eyes[0][1], f.eyeRx, f.eyeRy, 0, 0, Math.PI * 2);
    ctx.ellipse(eyes[1][0], eyes[1][1], f.eyeRx, f.eyeRy, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const fillPupils = () => {
    ctx.fillStyle = "#123";
    ctx.beginPath();
    ctx.arc(pupils[0][0], pupils[0][1], f.pupilR, 0, Math.PI * 2);
    ctx.arc(pupils[1][0], pupils[1][1], f.pupilR, 0, Math.PI * 2);
    ctx.fill();
  };

  if (v === 1) {
    // Lumen: eyelid lines over the whites, stroked mouth + pink lips.
    fillEyes();
    const ly = f.eyelids[look];
    ctx.lineWidth = f.browW;
    ctx.strokeStyle = "#123";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(22, ly); ctx.lineTo(42, ly);
    ctx.moveTo(58, ly); ctx.lineTo(78, ly);
    ctx.stroke();
    fillPupils();
    if (typeof brows[0] === "string") strokePaths(brows, f.browW);
    else strokeSegs(brows, f.browW);
    ctx.lineWidth = f.mouthW;
    ctx.strokeStyle = "#123";
    ctx.lineCap = "round";
    ctx.stroke(facePath(f.mouth));
    ctx.fillStyle = "#ff66b2";
    ctx.beginPath();
    ctx.ellipse(f.lips[0], f.lips[1], f.lips[2], f.lips[3], 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (v === 2) {
    // Coral: brows + hair wisps first, then eyes, cheeks, filled mouth.
    strokePaths(brows, f.browW);
    strokePaths(f.hair[look], f.hairW);
    fillEyes();
    fillPupils();
    const ch = f.cheeks[look];
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = "#ff7ec8";
    ctx.beginPath();
    ctx.ellipse(ch[0][0], ch[0][1], f.cheeks.rx, f.cheeks.ry, 0, 0, Math.PI * 2);
    ctx.ellipse(ch[1][0], ch[1][1], f.cheeks.rx, f.cheeks.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#123";
    ctx.fill(facePath(f.mouth[look]));
    return;
  }

  // Angler (v=0) and Clove (v=3) share eyes, pupils, brows, then per-ghost mouth.
  fillEyes();
  fillPupils();
  if (typeof brows[0] === "string") strokePaths(brows, f.browW);
  else strokeSegs(brows, f.browW);

  if (v === 0) {
    // Angler: stroked mouth + white zigzag teeth.
    ctx.lineWidth = f.mouthW;
    ctx.strokeStyle = "#123";
    ctx.lineCap = "round";
    ctx.stroke(facePath(f.mouth));
    ctx.fillStyle = "#fff";
    ctx.fill(facePath(f.teeth));
  } else {
    // Clove: dark open-mouth ellipse + tongue.
    const m = f.mouth[look];
    ctx.fillStyle = "#123";
    ctx.beginPath();
    ctx.ellipse(m[0], m[1], m[2], m[3], 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#8fd3ff";
    ctx.fill(facePath(f.tongue[look]));
  }
}

function drawGhost(g) {
  const s = CONFIG.CHAR_SIZE * CONFIG.NATIVE_TILE * scaleX();
  const w = s;
  const h = s * 1.1;
  const cx = nativeToCanvasX(truePosX(g));
  let cy = nativeToCanvasY(truePosY(g));
  // In-house bob: a render-only vertical offset (±2.5 px, ~1 s sine) while
  // the ghost waits in the house. No logic change.
  if (g.inHouse) {
    cy += Math.sin((performance.now() / 1000) * Math.PI * 2) * 2.5;
  }
  // Eyes state: render just the eyes (no body).
  if (g.state === "eyes") {
    drawGhostEyes(g, cy);
    return;
  }
  const v = +g.id - 1; // head variant per ghost id
  const col = g.frightened
    ? (frightenedBlinking() ? FRIGHTENED_COLORS[g.id].blink : FRIGHTENED_COLORS[g.id].normal)
    : GHOST_COLORS[v];

  const L = cx - w / 2;
  const ty = cy - h / 2;
  const k = s / 100; // uniform scale: viewBox 100x110 -> w x h box

  // Body (mockup design #22): per-ghost head + wavy bottom (4 scallops).
  // Drawn in a transformed viewBox frame (100 x 110 units) — the body's
  // box is the same ratio, so the scale is uniform. The glow keeps the
  // ghost's own color even while frightened.
  ctx.save();
  ctx.shadowColor = GHOST_COLORS[v];
  ctx.shadowBlur = s * 0.5;
  ctx.fillStyle = col;
  ctx.translate(L, ty);
  ctx.scale(k, k);
  ctx.beginPath();
  ctx.moveTo(0, 110);
  if (v === 0) {
    // Angler: spiky crown
    ctx.lineTo(0, 30);
    ctx.lineTo(12, 22); ctx.lineTo(10, 10); ctx.lineTo(24, 18); ctx.lineTo(38, 10);
    ctx.quadraticCurveTo(50, 0, 62, 10);
    ctx.lineTo(76, 18); ctx.lineTo(90, 10); ctx.lineTo(88, 22);
    ctx.lineTo(100, 30);
  } else if (v === 1) {
    // Lumen: twin-arc crown (two r=36 arcs meeting at the top center)
    ctx.lineTo(0, 33);
    ctx.arc(33.875, 45.181, 36, -2.7964, -1.1070);
    ctx.arc(66.125, 45.181, 36, -2.0344, -0.3452);
  } else if (v === 2) {
    // Coral: single arched dome
    ctx.lineTo(0, 38.5);
    ctx.ellipse(50, 38.5, 50, 35, 0, Math.PI, 0);
  } else {
    // Clove: smooth dome
    ctx.lineTo(0, 29.5);
    ctx.quadraticCurveTo(0, 27.5, 1.2, 25.9);
    ctx.lineTo(18, 2.75);
    ctx.quadraticCurveTo(20, 0, 22, 0);
    ctx.lineTo(78, 0);
    ctx.quadraticCurveTo(80, 0, 82, 2.75);
    ctx.lineTo(98.8, 25.9);
    ctx.quadraticCurveTo(100, 27.5, 100, 29.5);
  }
  ctx.lineTo(100, 110);
  // Skirt wave (approved animation): the 4 bottom scallops are quadratic
  // curves whose dips phase-shift over time (quarter-wave per scallop),
  // giving the skirt a liquid ripple.
  const t = performance.now() / 1000;
  for (let i = 0; i < 4; i++) {
    const x1 = 100 - i * 25;
    const x0 = 100 - (i + 1) * 25;
    const mid = (x1 + x0) / 2;
    const dip = 110 + Math.sin(t * 6 + i * (Math.PI / 2)) * 13.2;
    ctx.quadraticCurveTo(mid, dip, x0, 110);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  if (g.frightened) {
    // Frightened face (approved animation): X eyes + wavy mouth over the
    // per-ghost frightened body color (see FRIGHTENED_COLORS).
    ctx.save();
    ctx.shadowColor = GHOST_COLORS[v];
    ctx.shadowBlur = s * 0.5;
    drawFrightFace(cx, cy, w, h);
    ctx.restore();
  } else {
    // Normal face: eyes/eyebrows point along the travel direction
    // (straight ahead when not moving).
    ctx.save();
    ctx.shadowColor = GHOST_COLORS[v];
    ctx.shadowBlur = s * 0.5;
    ctx.translate(L, ty);
    ctx.scale(k, k);
    drawGhostFace(v, ghostLook(g));
    ctx.restore();
  }
}

// Frightened face (approved animation, ported from the demo): white X eyes
// at the normal eye positions plus a wavy mouth. The body keeps its
// per-ghost frightened color (FRIGHTENED_COLORS), so each ghost stays
// recognizable while frightened.
function drawFrightFace(cx, cy, w, h) {
  const t = performance.now() / 1000;
  const ex = w * 0.18, ey = cy - h * 0.05, d = w * 0.1;
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = Math.max(2, w * 0.12);
  ctx.beginPath();
  for (const sgn of [-1, 1]) {
    const exx = cx + sgn * ex;
    ctx.moveTo(exx - d, ey - d);
    ctx.lineTo(exx + d, ey + d);
    ctx.moveTo(exx + d, ey - d);
    ctx.lineTo(exx - d, ey + d);
  }
  ctx.stroke();
  // Wavy mouth (8 segments, animated phase).
  ctx.strokeStyle = "#ffd9e0";
  ctx.lineWidth = Math.max(2, w * 0.1);
  ctx.beginPath();
  const mw = w * 0.9;
  for (let i = 0; i <= 8; i++) {
    const px = cx - mw / 2 + (mw / 8) * i;
    const py = cy + h * 0.35 + Math.sin(i * 1.6 + t * 8) * h * 0.08;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
}

function drawGhosts() {
  if (deathPause > 0) return; // all ghosts hidden during the death animation
  for (const g of game.entities) {
    if (g.type !== "ghost") continue;
    // The ghost just eaten is hidden (becoming eyes) during its pause.
    if (ghostEatAnim && ghostEatAnim.ghost === g) continue;
    drawGhost(g);
  }
}

// frame + HUD

function render() {
  const kill = game.state === "endBug";
  drawMaze();
  if (kill) drawGarbleField(); // garbled right half over the normal maze
  drawPellets(kill);
  drawFruit();
  drawFruitBurst(); // render-only: pickup particles over the board
  drawFruitScore(); // render-only: points popup at the pickup spot (no pause)
  drawTargetDisplay(); // render-only: per-ghost target lines, under sprites
  drawPlayer();
  drawGhosts();
  drawGhostEatScore(); // render-only: chain-value popup during the ghost-eaten pause
  drawDeathAnim(); // render-only: wedge-open + poof, drawn over the ghosts
  drawLevelClearFlash(); // render-only: full-canvas flash over the board (before READY!)
  drawReady(); // render-only: READY! text at level start / after death
  updateHUD();
}

let hudMapMode = null, hudScore = null, hudLives = null, hudLevel = null;

function updateHUD() {
  const mapModeLabel = MAP_MODE_LABELS[game.mapMode] || game.mapMode;
  if (modeEl && hudMapMode !== mapModeLabel) { modeEl.textContent = mapModeLabel; hudMapMode = mapModeLabel; }
  if (scoreEl && hudScore !== game.score) { scoreEl.textContent = game.score; hudScore = game.score; }
  if (livesEl && hudLives !== game.lives) { livesEl.textContent = game.lives; hudLives = game.lives; }
  if (levelEl && hudLevel !== game.level) { levelEl.textContent = game.level; hudLevel = game.level; }
}

// Initial fit — after all declarations (starStyles etc.) are initialized;
// applyMapData re-fits at the loaded map's aspect once init() runs.
fitCanvas();
