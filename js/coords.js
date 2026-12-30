/* GHOSTLINE — coords: native 8px tile / canvas scale helpers (unit-13 stage 0). */

// Native 8px tile: convert a native-pixel coordinate to a tile index.
function tileOfX(x) {
  return Math.floor(x / CONFIG.NATIVE_TILE);
}

function tileOfY(y) {
  return Math.floor(y / CONFIG.NATIVE_TILE);
}

// Canvas scale factors: the native grid (GRID_COLS x GRID_ROWS tiles of
// NATIVE_TILE px) mapped onto the actual canvas element size.
// The view crops CROP native px off each side and maps the remaining field
// onto the canvas. The canvas is sized to (GRID-2) tiles per side (see
// applyMapData), so the scale is canvas.width / (GRID_COLS*NATIVE_TILE -
// 2*CROP) on X and canvas.height / (GRID_ROWS*NATIVE_TILE - 2*CROP) on Y:
// anisotropic — scaleX() != scaleY() for non-square grids, and all 4 maps
// are non-square. Render-only: game logic runs in native coords. CROP = 4px (was 8px): the ~3.7% zoom-out lets the outer
// wall's 4px solid body fit without clipping (see unit-C report).
function scaleX() {
  return canvas.width / (CONFIG.GRID_COLS * CONFIG.NATIVE_TILE - 2 * CONFIG.CROP);
}

function scaleY() {
  return canvas.height / (CONFIG.GRID_ROWS * CONFIG.NATIVE_TILE - 2 * CONFIG.CROP);
}

// Native-pixel -> canvas-pixel conversion (applies the CROP-px crop).
function nativeToCanvasX(x) {
  return (x - CONFIG.CROP) * scaleX();
}

function nativeToCanvasY(y) {
  return (y - CONFIG.CROP) * scaleY();
}
