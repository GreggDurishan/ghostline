// =====================================================================
// Vignettes animation engine — 60fps canvas, frame-keyed beats.
// Sprite drawing ported from test5/js/render.js (stage 3). Self-contained:
// no dependency on the game's CONFIG / state. Served from test5/vignettes/.
// =====================================================================
"use strict";

// ---- logical stage ----
const VB_W = 960;
const VB_H = 540;
const FPS = 60;
const GROUND_Y = Math.round(VB_H * 0.80); // sand line
const CHAR = 46; // character sprite diameter (px)

// ---- palette ----
const GHOST_COLORS = ["#ff0000", "#00ffff", "#ffb8ff", "#ffb852"]; // Angler, Lumen, Coral, Clove
const GHOST_NAMES = ["Angler", "Lumen", "Coral", "Clove"];
const PLAYER_COLOR = "#ffe14a";
const PLAYER_GLOW = "#ff8a4a";

// ---- math helpers ----
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function easeOutCubic(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
function easeInOutCubic(t) { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
function easeOutBack(t) {
  t = clamp(t, 0, 1);
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
function easeInCubic(t) { t = clamp(t, 0, 1); return t * t * t; }
// deterministic pseudo-random from an integer seed (for scene dressing)
function srand(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// =====================================================================
// SPRITE PORTS (from render.js)
// =====================================================================

// Star polygon path (used for starfish / crown gems).
function starPath(ctx, cx, cy, outer, inner, points) {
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

// Ghost face data (mockup design #22), viewBox units 100x110.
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

const _facePathCache = new Map();
function facePath(d) {
  let p = _facePathCache.get(d);
  if (!p) { p = new Path2D(d); _facePathCache.set(d, p); }
  return p;
}

// Draw a ghost face inside the transformed viewBox frame (origin top-left,
// uniform scale k). look: up/down/left/right. mood tweaks brows/mouth.
function drawGhostFace(ctx, v, look, mood) {
  const f = GHOST_FACES[v];
  const eyes = f.eyes[look];
  const pupils = f.pupils[look];
  let brows = f.brows[look];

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
  const fillEyes = (rx, ry) => {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.ellipse(eyes[0][0], eyes[0][1], rx || f.eyeRx, ry || f.eyeRy, 0, 0, Math.PI * 2);
    ctx.ellipse(eyes[1][0], eyes[1][1], rx || f.eyeRx, ry || f.eyeRy, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const fillPupils = (r) => {
    ctx.fillStyle = "#123";
    ctx.beginPath();
    ctx.arc(pupils[0][0], pupils[0][1], r || f.pupilR, 0, Math.PI * 2);
    ctx.arc(pupils[1][0], pupils[1][1], r || f.pupilR, 0, Math.PI * 2);
    ctx.fill();
  };

  // mood: 'wide' (surprise — bigger eyes), 'sad', 'happy' (smile), 'angry'
  let eyeScale = 1, pupilScale = 1;
  if (mood === "wide") { eyeScale = 1.25; pupilScale = 0.8; }
  if (mood === "angry") { eyeScale = 0.85; }

  if (v === 1) {
    fillEyes(f.eyeRx * eyeScale, f.eyeRy * eyeScale);
    const ly = f.eyelids[look];
    ctx.lineWidth = f.browW;
    ctx.strokeStyle = "#123";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(22, ly); ctx.lineTo(42, ly);
    ctx.moveTo(58, ly); ctx.lineTo(78, ly);
    ctx.stroke();
    fillPupils(f.pupilR * pupilScale);
    if (typeof brows[0] === "string") strokePaths(brows, f.browW);
    else strokeSegs(brows, f.browW);
    ctx.lineWidth = f.mouthW;
    ctx.strokeStyle = "#123";
    ctx.lineCap = "round";
    ctx.stroke(facePath(mood === "happy" ? "M40 71 Q50 79 60 71" : f.mouth));
    ctx.fillStyle = "#ff66b2";
    ctx.beginPath();
    ctx.ellipse(f.lips[0], f.lips[1], f.lips[2], f.lips[3], 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (v === 2) {
    strokePaths(brows, f.browW);
    strokePaths(f.hair[look], f.hairW);
    fillEyes(f.eyeRx * eyeScale, f.eyeRy * eyeScale);
    fillPupils(f.pupilR * pupilScale);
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

  fillEyes(f.eyeRx * eyeScale, f.eyeRy * eyeScale);
  fillPupils(f.pupilR * pupilScale);
  if (typeof brows[0] === "string") strokePaths(brows, f.browW);
  else strokeSegs(brows, f.browW);

  if (v === 0) {
    ctx.lineWidth = f.mouthW;
    ctx.strokeStyle = "#123";
    ctx.lineCap = "round";
    ctx.stroke(facePath(mood === "happy" ? "M30 74 Q50 84 70 74" : f.mouth));
    ctx.fillStyle = "#fff";
    ctx.fill(facePath(f.teeth));
  } else {
    const m = f.mouth[look];
    ctx.fillStyle = "#123";
    ctx.beginPath();
    ctx.ellipse(m[0], m[1], m[2], m[3], 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#8fd3ff";
    ctx.fill(facePath(f.tongue[look]));
  }
}

// Ghost body path in viewBox units (100 wide x 110 tall), origin top-left.
function ghostBodyPath(ctx, v, t) {
  ctx.beginPath();
  ctx.moveTo(0, 110);
  if (v === 0) {
    ctx.lineTo(0, 30);
    ctx.lineTo(12, 22); ctx.lineTo(10, 10); ctx.lineTo(24, 18); ctx.lineTo(38, 10);
    ctx.quadraticCurveTo(50, 0, 62, 10);
    ctx.lineTo(76, 18); ctx.lineTo(90, 10); ctx.lineTo(88, 22);
    ctx.lineTo(100, 30);
  } else if (v === 1) {
    ctx.lineTo(0, 33);
    ctx.arc(33.875, 45.181, 36, -2.7964, -1.1070);
    ctx.arc(66.125, 45.181, 36, -2.0344, -0.3452);
  } else if (v === 2) {
    ctx.lineTo(0, 38.5);
    ctx.ellipse(50, 38.5, 50, 35, 0, Math.PI, 0);
  } else {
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
  // skirt ripple
  for (let i = 0; i < 4; i++) {
    const x1 = 100 - i * 25;
    const x0 = 100 - (i + 1) * 25;
    const mid = (x1 + x0) / 2;
    const dip = 110 + Math.sin(t * 6 + i * (Math.PI / 2)) * 13.2;
    ctx.quadraticCurveTo(mid, dip, x0, 110);
  }
  ctx.closePath();
}

// Frightened face: white X eyes + wavy mouth (centered at cx,cy; w,h box).
function drawFrightFace(ctx, cx, cy, w, h, t) {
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

// Eyes-only ghost render (no body). cx, cy center; w = sprite diameter.
function drawGhostEyesOnly(ctx, cx, cy, w, dirDc, dirDr, t) {
  const ey = cy - w * 0.055;
  ctx.save();
  ctx.shadowColor = "#7fe8ff";
  ctx.shadowBlur = w * 0.35;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.ellipse(cx - w * 0.18, ey, w * 0.13, w * 0.16, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + w * 0.18, ey, w * 0.13, w * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  const px = (dirDc || 0) * w * 0.03;
  const py = (dirDr || 0) * w * 0.03;
  ctx.fillStyle = "#123";
  ctx.beginPath();
  ctx.ellipse(cx - w * 0.18 + px, ey + py, w * 0.06, w * 0.07, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + w * 0.18 + px, ey + py, w * 0.06, w * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Player wedge. cx,cy center; s diameter; mouth 0..1 (open amount); facing.
function drawPlayerWedge(ctx, cx, cy, s, mouth, facing, t) {
  const half = lerp(0.02, 1.25, mouth);
  ctx.save();
  ctx.translate(cx, cy);
  if (facing === "left") ctx.scale(-1, 1);
  else if (facing === "up") ctx.rotate(-Math.PI / 2);
  else if (facing === "down") ctx.rotate(Math.PI / 2);
  ctx.shadowColor = PLAYER_GLOW;
  ctx.shadowBlur = s * 0.5;
  ctx.fillStyle = PLAYER_COLOR;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, s / 2, half, Math.PI * 2 - half);
  ctx.closePath();
  ctx.fill();
  // eye
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(s * 0.02, -s * 0.16, s * 0.11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#000";
  ctx.beginPath();
  ctx.arc(s * 0.02, -s * 0.16, s * 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Fruit/prop shapes by type at cx,cy with size s (ported from drawFruit).
function drawFruitShape(ctx, type, cx, cy, s, t) {
  ctx.save();
  ctx.lineCap = "round";
  const glow = s * 0.4;
  switch (type) {
    case "pearl": {
      ctx.shadowColor = "#aee4ff"; ctx.shadowBlur = glow;
      ctx.fillStyle = "#e8f6ff";
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(cx - s * 0.08, cy - s * 0.09, s * 0.08, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "starfish": {
      ctx.shadowColor = "#ffc857"; ctx.shadowBlur = glow;
      ctx.fillStyle = "#ffc857";
      starPath(ctx, cx, cy, s * 0.42, s * 0.18, 5);
      ctx.fill();
      ctx.fillStyle = "#e0a030";
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.08, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "crown": {
      ctx.shadowColor = "#ffd75e"; ctx.shadowBlur = glow;
      ctx.fillStyle = "#ffd75e";
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.35, cy + s * 0.22);
      ctx.lineTo(cx - s * 0.35, cy - s * 0.12);
      ctx.lineTo(cx - s * 0.175, cy + s * 0.03);
      ctx.lineTo(cx, cy - s * 0.34);
      ctx.lineTo(cx + s * 0.175, cy + s * 0.03);
      ctx.lineTo(cx + s * 0.35, cy - s * 0.12);
      ctx.lineTo(cx + s * 0.35, cy + s * 0.22);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#c8963a";
      ctx.fillRect(cx - s * 0.35, cy + s * 0.12, s * 0.7, s * 0.16);
      ctx.fillStyle = "#fff";
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath(); ctx.arc(cx + i * s * 0.2, cy + s * 0.2, s * 0.045, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case "trident": {
      ctx.shadowColor = "#9fd8ff"; ctx.shadowBlur = glow;
      ctx.strokeStyle = "#9fd8ff"; ctx.lineWidth = s * 0.09;
      ctx.beginPath();
      ctx.moveTo(cx, cy + s * 0.44); ctx.lineTo(cx, cy - s * 0.05);
      ctx.moveTo(cx - s * 0.26, cy - s * 0.36); ctx.lineTo(cx - s * 0.26, cy - s * 0.05);
      ctx.moveTo(cx, cy - s * 0.42); ctx.lineTo(cx, cy - s * 0.05);
      ctx.moveTo(cx + s * 0.26, cy - s * 0.36); ctx.lineTo(cx + s * 0.26, cy - s * 0.05);
      ctx.moveTo(cx - s * 0.26, cy - s * 0.05); ctx.lineTo(cx + s * 0.26, cy - s * 0.05);
      ctx.stroke();
      break;
    }
    case "seashell": {
      ctx.shadowColor = "#ff9e6b"; ctx.shadowBlur = glow;
      ctx.fillStyle = "#ffb98a";
      ctx.beginPath();
      ctx.moveTo(cx, cy + s * 0.32);
      ctx.arc(cx, cy + s * 0.32, s * 0.42, Math.PI * 1.15, Math.PI * 1.85);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#d97a3c"; ctx.lineWidth = s * 0.05;
      for (let i = -2; i <= 2; i++) {
        const a = Math.PI * 1.5 + i * 0.28;
        ctx.beginPath();
        ctx.moveTo(cx, cy + s * 0.32);
        ctx.lineTo(cx + Math.cos(a) * s * 0.42, cy + s * 0.32 + Math.sin(a) * s * 0.42);
        ctx.stroke();
      }
      break;
    }
    case "conch": {
      ctx.shadowColor = "#5fe8d8"; ctx.shadowBlur = glow;
      ctx.strokeStyle = "#5fe8d8"; ctx.lineWidth = s * 0.07;
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.36, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.22, 0.5, Math.PI * 1.8); ctx.stroke();
      break;
    }
    case "urchin": {
      ctx.shadowColor = "#b06bff"; ctx.shadowBlur = glow;
      ctx.strokeStyle = "#b06bff"; ctx.lineWidth = s * 0.05;
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        const len = i % 2 === 0 ? s * 0.46 : s * 0.34;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * s * 0.24, cy + Math.sin(a) * s * 0.24);
        ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
        ctx.stroke();
      }
      ctx.fillStyle = "#b06bff";
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.24, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case "jellyfish": {
      ctx.shadowColor = "#ff7ad9"; ctx.shadowBlur = glow;
      ctx.fillStyle = "#ff9ae0";
      ctx.beginPath(); ctx.arc(cx, cy - s * 0.08, s * 0.32, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#ff7ad9"; ctx.lineWidth = s * 0.05;
      for (let i = -1.5; i <= 1.5; i += 1) {
        ctx.beginPath();
        ctx.moveTo(cx + i * s * 0.16, cy);
        ctx.quadraticCurveTo(cx + i * s * 0.26, cy + s * 0.18, cx + i * s * 0.16, cy + s * 0.4);
        ctx.stroke();
      }
      break;
    }
    default: {
      ctx.fillStyle = "#e8f6ff";
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.26, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

// =====================================================================
// EXPRESSION TOOLKIT
// =====================================================================

// Sweat beads — small blue droplets flying off (x,y = anchor). n = count.
function drawSweat(ctx, x, y, t, n) {
  n = n || 3;
  ctx.save();
  ctx.fillStyle = "#7fd4ff";
  for (let i = 0; i < n; i++) {
    const ph = (t * 2 + i * 0.7) % 1;
    const dx = (i - (n - 1) / 2) * 8;
    const dy = -18 - ph * 14;
    const a = 1 - ph;
    ctx.globalAlpha = a * 0.9;
    ctx.beginPath();
    ctx.ellipse(x + dx, y + dy, 3, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Exclamation mark "!" above head.
function drawExclaim(ctx, x, y, scale, color) {
  scale = scale || 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = color || "#ffe14a";
  ctx.strokeStyle = "rgba(0,0,0,0.4)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-3, -22, 6, 15, 3);
  ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.restore();
}

// Lightbulb "idea" above head.
function drawLightbulb(ctx, x, y, scale, t) {
  scale = scale || 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const pulse = 0.75 + 0.25 * Math.sin(t * 6);
  ctx.shadowColor = "#fff6a8";
  ctx.shadowBlur = 18 * pulse;
  ctx.fillStyle = "#fff2a8";
  ctx.beginPath();
  ctx.arc(0, -8, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#e8c66a";
  ctx.fillRect(-4, 0, 8, 6);
  // rays
  ctx.strokeStyle = "#fff6a8";
  ctx.lineWidth = 2;
  ctx.globalAlpha = pulse;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 13, -8 + Math.sin(a) * 13);
    ctx.lineTo(Math.cos(a) * 18, -8 + Math.sin(a) * 18);
    ctx.stroke();
  }
  ctx.restore();
}

// Heart above head.
function drawHeart(ctx, x, y, scale, color) {
  scale = scale || 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = color || "#ff66b2";
  ctx.shadowColor = color || "#ff66b2";
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.bezierCurveTo(-10, -6, -6, -14, 0, -8);
  ctx.bezierCurveTo(6, -14, 10, -6, 0, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// Anger puff — red pulsing vein-mark / steam.
function drawAngerPuff(ctx, x, y, scale, t) {
  scale = scale || 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const p = 0.8 + 0.2 * Math.sin(t * 10);
  ctx.strokeStyle = "#ff5a5a";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  // four-arc anger mark
  ctx.beginPath();
  ctx.arc(-4, -4, 5 * p, Math.PI, Math.PI * 1.5);
  ctx.arc(4, -4, 5 * p, Math.PI * 1.5, Math.PI * 2);
  ctx.arc(4, 4, 5 * p, 0, Math.PI * 0.5);
  ctx.arc(-4, 4, 5 * p, Math.PI * 0.5, Math.PI);
  ctx.stroke();
  ctx.restore();
}

// Motion lines — horizontal speed streaks behind an actor.
function drawMotionLines(ctx, x, y, dir, t, len) {
  dir = dir || 1; // 1 = moving right (lines trail left)
  len = len || 3;
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  for (let i = 0; i < len; i++) {
    const off = 10 + i * 9 + (t * 40 % 9);
    const ly = y - 12 + i * 12;
    ctx.beginPath();
    ctx.moveTo(x - dir * off, ly);
    ctx.lineTo(x - dir * (off + 12), ly);
    ctx.stroke();
  }
  ctx.restore();
}

// Dust puff — expanding fading circle(s) at ground contact.
function drawDustPuff(ctx, x, y, progress, color) {
  // progress 0..1
  if (progress <= 0 || progress >= 1) return;
  ctx.save();
  const r = 6 + progress * 22;
  ctx.globalAlpha = (1 - progress) * 0.6;
  ctx.fillStyle = color || "#d9c9a3";
  ctx.beginPath();
  ctx.arc(x - 8, y, r * 0.7, 0, Math.PI * 2);
  ctx.arc(x + 8, y, r * 0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Freeze-frame: white flash border + desaturate hint (call within actor draw).
function drawFreezeFrame(ctx, x, y, w, h, t) {
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(x - w / 2 - 6, y - h / 2 - 6, w + 12, h + 12);
  ctx.setLineDash([]);
  ctx.restore();
}

// =====================================================================
// SCENE RENDERER
// =====================================================================
// sceneDef: { top, bottom, sand, kelp, coral, rocks, bubbles, plankton,
//             darkness, landmark, lantern }
const SCENES = {
  reef:      { top: "#0a3d62", bottom: "#06263f", sand: "#d9c9a3", kelp: 4, coral: "#ff7e67", rocks: 5, bubbles: 8, plankton: 20, darkness: 0, landmark: "coral" },
  arch:      { top: "#0d4a6b", bottom: "#083048", sand: "#e0d2ab", kelp: 3, coral: "#ff9e6b", rocks: 4, bubbles: 6, plankton: 16, darkness: 0, landmark: "arch" },
  kelp:      { top: "#0b3a52", bottom: "#052433", sand: "#cfc09a", kelp: 12, coral: "#7ad4a0", rocks: 3, bubbles: 10, plankton: 14, darkness: 0.1, landmark: "kelp" },
  seabed:    { top: "#123a5e", bottom: "#0a2438", sand: "#d6c69e", kelp: 3, coral: "#c98bff", rocks: 6, bubbles: 7, plankton: 18, darkness: 0, landmark: "chest" },
  bubblekelp:{ top: "#0e4a66", bottom: "#07304a", sand: "#d2c49f", kelp: 8, coral: "#66d9e8", rocks: 3, bubbles: 16, plankton: 12, darkness: 0, landmark: "kelp" },
  fishing:   { top: "#123c5a", bottom: "#0a2a40", sand: "#cbbd97", kelp: 4, coral: "#ff8a5c", rocks: 7, bubbles: 6, plankton: 14, darkness: 0, landmark: "rocks" },
  cave:      { top: "#05121f", bottom: "#020a12", sand: "#3a4252", kelp: 2, coral: "#4a5a7a", rocks: 6, bubbles: 4, plankton: 6, darkness: 0.82, landmark: "cave" },
  house:     { top: "#0c3a58", bottom: "#07283f", sand: "#d0c19c", kelp: 5, coral: "#ff9ec4", rocks: 3, bubbles: 8, plankton: 14, darkness: 0, landmark: "house" },
  beach:     { top: "#0f4d70", bottom: "#0a3350", sand: "#e6d8ae", kelp: 3, coral: "#ffb852", rocks: 3, bubbles: 9, plankton: 18, darkness: 0, landmark: "starfish" },
  finale:    { top: "#0d4468", bottom: "#072a44", sand: "#ddCda6", kelp: 6, coral: "#ff7e67", rocks: 4, bubbles: 12, plankton: 24, darkness: 0, landmark: "panorama" },
};

function renderScene(ctx, sceneId, frame, W, H, over) {
  const sc = Object.assign({}, SCENES[sceneId] || SCENES.reef, over || {});
  const t = frame / FPS;
  // water gradient
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, sc.top);
  g.addColorStop(1, sc.bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // distant coral silhouettes
  const rnd = srand(sceneId.length * 7919 + 13);
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = sc.coral;
  for (let i = 0; i < 7; i++) {
    const cx = (i + 0.5) * (W / 7) + (rnd() - 0.5) * 40;
    const hh = 40 + rnd() * 60;
    ctx.beginPath();
    ctx.moveTo(cx - 18, GROUND_Y);
    ctx.quadraticCurveTo(cx, GROUND_Y - hh, cx + 18, GROUND_Y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // sand floor
  ctx.fillStyle = sc.sand;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  for (let x = 0; x <= W; x += 40) {
    ctx.lineTo(x, GROUND_Y + Math.sin(x * 0.02 + 1) * 4);
  }
  ctx.lineTo(W, H); ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();

  // rocks
  ctx.save();
  ctx.fillStyle = "rgba(60,70,90,0.8)";
  for (let i = 0; i < sc.rocks; i++) {
    const rx = rnd() * W;
    const rw = 20 + rnd() * 40;
    ctx.beginPath();
    ctx.ellipse(rx, GROUND_Y + 6, rw, rw * 0.5, 0, Math.PI, 0);
    ctx.fill();
  }
  ctx.restore();

  // kelp (swaying)
  ctx.save();
  ctx.strokeStyle = sc.kelp > 0 ? "#2e8b57" : "transparent";
  ctx.lineCap = "round";
  for (let i = 0; i < sc.kelp; i++) {
    const kx = rnd() * W;
    const kh = 80 + rnd() * 120;
    ctx.lineWidth = 5 + rnd() * 4;
    ctx.strokeStyle = "rgba(46,139,87," + (0.5 + rnd() * 0.4) + ")";
    ctx.beginPath();
    ctx.moveTo(kx, GROUND_Y);
    const sway = Math.sin(t * 1.5 + i) * 12;
    ctx.quadraticCurveTo(kx + sway * 0.5, GROUND_Y - kh * 0.5, kx + sway, GROUND_Y - kh);
    ctx.stroke();
  }
  ctx.restore();

  // ambient plankton (drifting dots)
  ctx.save();
  ctx.fillStyle = "rgba(180,230,255,0.5)";
  const prnd = srand(sceneId.length * 104729 + 7);
  for (let i = 0; i < sc.plankton; i++) {
    const bx = prnd() * W;
    const by = prnd() * GROUND_Y;
    const dx = Math.sin(t * 0.6 + i) * 10;
    const dy = Math.cos(t * 0.5 + i * 1.3) * 6;
    ctx.globalAlpha = 0.25 + 0.25 * Math.sin(t + i);
    ctx.beginPath();
    ctx.arc(bx + dx, by + dy, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // rising bubbles
  ctx.save();
  ctx.strokeStyle = "rgba(200,240,255,0.6)";
  ctx.lineWidth = 1.5;
  const brnd = srand(sceneId.length * 31 + 3);
  for (let i = 0; i < sc.bubbles; i++) {
    const bx = brnd() * W;
    const speed = 20 + brnd() * 30;
    const by = GROUND_Y - ((t * speed + brnd() * H) % (GROUND_Y + 40));
    const r = 2 + brnd() * 4;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(bx + Math.sin(t + i) * 6, by, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // foreground landmark
  drawLandmark(ctx, sc.landmark, t, W, H, sc);

  // darkness overlay (cave)
  if (sc.darkness > 0) {
    ctx.save();
    ctx.fillStyle = "rgba(2,6,12," + sc.darkness + ")";
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  return sc;
}

function drawLandmark(ctx, kind, t, W, H, sc) {
  ctx.save();
  if (kind === "arch") {
    ctx.strokeStyle = sc.coral;
    ctx.lineWidth = 14;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(W / 2, GROUND_Y, 150, Math.PI, 0);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(W / 2, GROUND_Y, 150, Math.PI, 0);
    ctx.stroke();
  } else if (kind === "chest") {
    ctx.fillStyle = "#8a5a2b";
    ctx.fillRect(W * 0.72, GROUND_Y - 40, 90, 40);
    ctx.fillStyle = "#a06a33";
    ctx.fillRect(W * 0.72, GROUND_Y - 52, 90, 14);
    ctx.fillStyle = "#ffd75e";
    ctx.fillRect(W * 0.72 + 40, GROUND_Y - 40, 10, 40);
  } else if (kind === "house") {
    ctx.fillStyle = "#5a4a7a";
    ctx.fillRect(W * 0.62, GROUND_Y - 120, 160, 120);
    ctx.fillStyle = "#3a2a5a";
    ctx.beginPath();
    ctx.moveTo(W * 0.62 - 12, GROUND_Y - 120);
    ctx.lineTo(W * 0.62 + 80, GROUND_Y - 170);
    ctx.lineTo(W * 0.62 + 172, GROUND_Y - 120);
    ctx.closePath();
    ctx.fill();
    // door
    ctx.fillStyle = "#2a1a3a";
    ctx.beginPath();
    ctx.roundRect(W * 0.62 + 55, GROUND_Y - 70, 50, 70, [24, 24, 0, 0]);
    ctx.fill();
    ctx.fillStyle = "#ffd75e";
    ctx.beginPath();
    ctx.arc(W * 0.62 + 95, GROUND_Y - 35, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "starfish") {
    ctx.globalAlpha = 0.5;
    drawFruitShape(ctx, "starfish", W * 0.5, GROUND_Y + 4, 120, t);
  } else if (kind === "panorama") {
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = sc.coral;
    for (let i = 0; i < 5; i++) {
      const cx = W * (0.1 + i * 0.2);
      ctx.beginPath();
      ctx.moveTo(cx - 30, GROUND_Y);
      ctx.quadraticCurveTo(cx, GROUND_Y - 90, cx + 30, GROUND_Y);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === "cave") {
    ctx.fillStyle = "rgba(20,28,44,0.9)";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill("evenodd");
    // cave opening arch
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.ellipse(W / 2, GROUND_Y - 60, 220, 160, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
  }
  ctx.restore();
}

// =====================================================================
// PROPS
// =====================================================================
function drawProp(ctx, type, x, y, frame, opts) {
  opts = opts || {};
  const t = frame / FPS;
  const s = opts.size || 40;
  ctx.save();
  switch (type) {
    case "pearl": drawFruitShape(ctx, "pearl", x, y, s, t); break;
    case "starfish": drawFruitShape(ctx, "starfish", x, y, s, t); break;
    case "crown": drawFruitShape(ctx, "crown", x, y, s, t); break;
    case "trident": drawFruitShape(ctx, "trident", x, y, s, t); break;
    case "shell": drawFruitShape(ctx, "seashell", x, y, s, t); break;
    case "conch": drawFruitShape(ctx, "conch", x, y, s, t); break;
    case "urchin": drawFruitShape(ctx, "urchin", x, y, s, t); break;
    case "jellyfish": drawFruitShape(ctx, "jellyfish", x, y, s, t); break;
    case "chest": {
      ctx.fillStyle = "#8a5a2b";
      ctx.fillRect(x - s / 2, y - s * 0.4, s, s * 0.4);
      ctx.fillStyle = "#a06a33";
      ctx.fillRect(x - s / 2, y - s * 0.55, s, s * 0.16);
      ctx.fillStyle = "#ffd75e";
      ctx.fillRect(x - s * 0.06, y - s * 0.4, s * 0.12, s * 0.4);
      break;
    }
    case "bubbleCage": {
      const n = opts.count || 5;
      const r = opts.radius || 60;
      ctx.strokeStyle = "rgba(160,220,255,0.8)";
      ctx.lineWidth = 2;
      const popped = opts.popped || 0;
      for (let i = 0; i < n; i++) {
        if (i < popped) continue;
        const a = (i / n) * Math.PI * 2 + t * 0.5;
        const bx = x + Math.cos(a) * r;
        const by = y + Math.sin(a) * r * 0.8;
        ctx.beginPath();
        ctx.arc(bx, by, 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "rgba(160,220,255,0.12)";
        ctx.fill();
      }
      break;
    }
    case "fishingRod": {
      ctx.strokeStyle = "#8a5a2b";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + s * 1.4, y - s);
      ctx.stroke();
      ctx.strokeStyle = "rgba(220,220,220,0.7)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + s * 1.4, y - s);
      ctx.lineTo(x + s * 1.4, y + s * 0.6);
      ctx.stroke();
      break;
    }
    case "rope": {
      const x2 = opts.x2 != null ? opts.x2 : x + 200;
      const sag = opts.sag != null ? opts.sag : 20;
      ctx.strokeStyle = opts.color || "#c9a24a";
      ctx.lineWidth = opts.width || 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x, y);
      const midx = (x + x2) / 2;
      const midy = y + sag + Math.sin(t * 4) * (opts.vibrate || 0);
      ctx.quadraticCurveTo(midx, midy, x2, opts.y2 != null ? opts.y2 : y);
      ctx.stroke();
      break;
    }
    case "net": {
      const w = opts.w || 120, h = opts.h || 80;
      const drop = opts.drop != null ? opts.drop : 0; // 0..1
      const yy = y - h + drop * h;
      ctx.strokeStyle = "rgba(200,220,240,0.8)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x - w / 2, yy, w, h);
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(x - w / 2 + (w / 4) * i, yy);
        ctx.lineTo(x - w / 2 + (w / 4) * i, yy + h);
        ctx.stroke();
      }
      for (let i = 1; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(x - w / 2, yy + (h / 3) * i);
        ctx.lineTo(x + w / 2, yy + (h / 3) * i);
        ctx.stroke();
      }
      break;
    }
    case "hopscotch": {
      const layout = opts.layout || "linear";
      const n = opts.n || 6;
      const cell = opts.cell || 46;
      ctx.strokeStyle = "rgba(255,255,255,0.7)";
      ctx.lineWidth = 2;
      for (let i = 0; i < n; i++) {
        let cx = x + i * cell;
        let cy = y;
        if (layout === "zigzag") { cx = x + i * cell; cy = y + (i % 2 ? -cell * 0.6 : cell * 0.6); }
        if (layout === "spiral") {
          const a = i * 0.9;
          cx = x + Math.cos(a) * (30 + i * 8);
          cy = y + Math.sin(a) * (20 + i * 6);
        }
        ctx.strokeRect(cx - cell / 2, cy - cell / 2, cell, cell);
      }
      break;
    }
    case "coralArch": {
      ctx.strokeStyle = opts.color || "#ff9e6b";
      ctx.lineWidth = 12;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(x, y, opts.radius || 140, Math.PI, 0);
      ctx.stroke();
      break;
    }
    case "lantern": {
      const r = opts.radius || 120;
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, "rgba(255,240,170,0.55)");
      grad.addColorStop(1, "rgba(255,240,170,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      // lantern body
      ctx.fillStyle = "#ffd75e";
      ctx.beginPath();
      ctx.roundRect(x - 8, y - 12, 16, 22, 4);
      ctx.fill();
      break;
    }
    case "glowDot": {
      const r = opts.radius || 10;
      ctx.save();
      ctx.shadowColor = "#aee4ff";
      ctx.shadowBlur = 14;
      ctx.fillStyle = opts.lit ? "#aee4ff" : "rgba(120,160,190,0.5)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }
    case "finishBanner": {
      ctx.strokeStyle = "rgba(255,255,255,0.8)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, y - 120);
      ctx.lineTo(x, y);
      ctx.stroke();
      // checkered flag
      const fw = 60, fh = 40;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 6; c++) {
          ctx.fillStyle = (r + c) % 2 ? "#111" : "#fff";
          ctx.fillRect(x + c * (fw / 6), y - 120 + r * (fh / 4), fw / 6, fh / 4);
        }
      }
      break;
    }
    case "jumpRope": {
      const x2 = opts.x2 != null ? opts.x2 : x + 120;
      const phase = opts.phase != null ? opts.phase : t * 6;
      ctx.strokeStyle = opts.color || "#66d9e8";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      const lift = Math.abs(Math.sin(phase)) * (opts.height || 70);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo((x + x2) / 2, y - lift, x2, y);
      ctx.stroke();
      break;
    }
    case "baton": drawFruitShape(ctx, opts.type || "pearl", x, y, s, t); break;
    case "houseDoor": {
      ctx.fillStyle = "#2a1a3a";
      ctx.beginPath();
      ctx.roundRect(x - 30, y - 80, 60, 80, [28, 28, 0, 0]);
      ctx.fill();
      break;
    }
    case "eyesPortal": {
      ctx.save();
      ctx.strokeStyle = "rgba(160,220,255,0.6)";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.globalAlpha = 0.5 - i * 0.15;
        ctx.beginPath();
        ctx.arc(x, y, 14 + i * 8 + Math.sin(t * 3) * 3, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }
    case "crownPedestal": {
      ctx.fillStyle = "#6a7a9a";
      ctx.beginPath();
      ctx.moveTo(x - 40, y);
      ctx.lineTo(x + 40, y);
      ctx.lineTo(x + 28, y - 50);
      ctx.lineTo(x - 28, y - 50);
      ctx.closePath();
      ctx.fill();
      drawFruitShape(ctx, "crown", x, y - 66, opts.size || 50, t);
      break;
    }
    case "soccerGoal": {
      const w = opts.w || 140, h = opts.h || 90;
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 5;
      ctx.strokeRect(x - w / 2, y - h, w, h);
      // net
      ctx.strokeStyle = "rgba(255,255,255,0.3)";
      ctx.lineWidth = 1;
      for (let i = 1; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(x - w / 2 + (w / 6) * i, y - h);
        ctx.lineTo(x - w / 2 + (w / 6) * i, y);
        ctx.stroke();
      }
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(x - w / 2, y - h + (h / 4) * i);
        ctx.lineTo(x + w / 2, y - h + (h / 4) * i);
        ctx.stroke();
      }
      break;
    }
    default: break;
  }
  ctx.restore();
}

// =====================================================================
// ACTOR RENDERING
// =====================================================================
// actor: { kind:'player'|'ghost', v (ghost variant), x, y, facing, mouth,
//          mood, expr, sx, sy, alpha, showEyesOnly, frozen }
function drawActor(ctx, a, frame) {
  const t = frame / FPS;
  const s = a.size || CHAR;
  const sx = a.sx != null ? a.sx : 1;
  const sy = a.sy != null ? a.sy : 1;
  ctx.save();
  ctx.globalAlpha = a.alpha != null ? a.alpha : 1;
  ctx.translate(a.x, a.y);
  // squash-stretch around the base (feet) so landing looks grounded
  ctx.translate(0, s * 0.55);
  ctx.scale(sx, sy);
  ctx.translate(0, -s * 0.55);

  if (a.kind === "player") {
    const mouth = a.mouth != null ? a.mouth : (0.5 + 0.5 * Math.sin(t * 12));
    drawPlayerWedge(ctx, 0, 0, s, mouth, a.facing || "right", t);
  } else {
    const v = a.v || 0;
    const w = s, h = s * 1.1;
    const L = -w / 2, ty = -h / 2;
    const k = s / 100;
    if (a.showEyesOnly) {
      const dc = a.facing === "left" ? -1 : a.facing === "right" ? 1 : 0;
      const dr = a.facing === "up" ? -1 : a.facing === "down" ? 1 : 0;
      drawGhostEyesOnly(ctx, 0, 0, s, dc, dr, t);
    } else {
      ctx.save();
      ctx.shadowColor = GHOST_COLORS[v];
      ctx.shadowBlur = s * 0.5;
      ctx.fillStyle = a.color || GHOST_COLORS[v];
      ctx.translate(L, ty);
      ctx.scale(k, k);
      ghostBodyPath(ctx, v, t);
      ctx.fill();
      ctx.restore();
      // face
      ctx.save();
      ctx.shadowColor = GHOST_COLORS[v];
      ctx.shadowBlur = s * 0.5;
      ctx.translate(L, ty);
      ctx.scale(k, k);
      if (a.fright) drawFrightFace(ctx, 50, 55, 100, 110, t);
      else drawGhostFace(ctx, v, a.facing || "down", a.mood);
      ctx.restore();
    }
  }
  ctx.restore();

  // expression overlays (above head, unsquashed)
  const ex = a.x, ey = a.y - s * 0.75;
  if (a.expr === "sweat") drawSweat(ctx, ex, ey, t, a.exprN || 3);
  if (a.expr === "exclaim") drawExclaim(ctx, ex, ey - 6, a.exprScale || 1);
  if (a.expr === "lightbulb") drawLightbulb(ctx, ex, ey - 6, a.exprScale || 1, t);
  if (a.expr === "heart") drawHeart(ctx, ex, ey - 6, a.exprScale || 1, a.exprColor);
  if (a.expr === "anger") drawAngerPuff(ctx, ex, ey - 4, a.exprScale || 1, t);
  if (a.frozen) drawFreezeFrame(ctx, a.x, a.y, s, s * 1.1, t);
  if (a.motion) drawMotionLines(ctx, a.x, a.y, a.motionDir || 1, t, a.motionN || 3);
}

// =====================================================================
// ANIMATION REGISTRY + PLAYER
// =====================================================================
const ANIMATIONS = []; // { id, title, scene, duration, build(V) -> anim }

function registerAnimation(def) { ANIMATIONS.push(def); }

// An animation instance (built from a storyboard + variation):
//   { title, scene, duration, actors, update(frame, world), overlay(ctx, frame, world) }
// No caption/explanation text is drawn — the engine renders scene + actors +
// props + expression overlays only. Stories are told visually.
// update() MUST be a pure function of frame: it recomputes every actor's
// position/expression/scale from f each call (resetting volatile fields at the
// top), so seek()/reset() can jump to any frame with a single update call and
// no accumulated state. The engine therefore uses the builder's actor objects
// directly (the builder's update() closure mutates those same objects); it must
// NOT clone them, or the clone would be drawn while the closure mutates the
// originals and nothing would move on screen.
class Player {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.anim = null;
    this.frame = 0;
    this.playing = false;
    this.last = 0;
    this.acc = 0;
    this._raf = null;
    this.onFrame = null; // callback(frame, duration)
  }
  load(animDef, V) {
    const inst = animDef.build(V || {});
    this.anim = inst;
    this.frame = 0;
    this.world = { actors: inst.actors || [], state: {} };
    this.playing = false;
    if (inst.update) inst.update(0, this.world);
    this.renderOnce();
  }
  play() { this.playing = true; this.last = performance.now(); this._loop(); }
  pause() { this.playing = false; }
  toggle() { this.playing ? this.pause() : this.play(); }
  reset() {
    this.frame = 0;
    this.world = { actors: this.anim.actors || [], state: {} };
    if (this.anim.update) this.anim.update(0, this.world);
    this.renderOnce();
  }
  seek(f) {
    this.frame = clamp(Math.round(f), 0, this.anim.duration - 1);
    // update() is a pure function of frame, so one call fully determines state
    this.world = { actors: this.anim.actors || [], state: {} };
    this.anim.update(this.frame, this.world);
    this.renderOnce();
  }
  _loop() {
    if (this._raf) cancelAnimationFrame(this._raf);
    const step = (now) => {
      this._raf = requestAnimationFrame(step);
      if (this.playing) {
        const dt = now - this.last;
        this.last = now;
        this.acc += dt;
        const frameMs = 1000 / FPS;
        while (this.acc >= frameMs) {
          this.acc -= frameMs;
          this.frame++;
          if (this.frame >= this.anim.duration) {
            this.frame = this.anim.duration - 1;
            this.playing = false;
          }
          this.anim.update(this.frame, this.world);
        }
      } else {
        this.last = now;
      }
      this.renderOnce();
      if (this.onFrame) this.onFrame(this.frame, this.anim.duration);
    };
    this._raf = requestAnimationFrame(step);
  }
  renderOnce() {
    if (!this.anim) return;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, VB_W, VB_H);
    const sceneOpts = this.anim.sceneOpts || null;
    renderScene(ctx, this.anim.scene, this.frame, VB_W, VB_H, sceneOpts);
    // draw actors (sorted by y for depth)
    const actors = (this.world.actors || []).slice().sort((p, q) => p.y - q.y);
    for (const a of actors) {
      if (a.hidden) continue;
      drawActor(ctx, a, this.frame);
    }
    if (this.anim.overlay) this.anim.overlay(ctx, this.frame, this.world);
  }
}

// expose to window for index.html
window.VB = {
  VB_W, VB_H, FPS, GROUND_Y, CHAR,
  GHOST_COLORS, GHOST_NAMES, PLAYER_COLOR,
  clamp, lerp, easeOutCubic, easeInOutCubic, easeOutBack, easeInCubic, srand,
  renderScene, SCENES, drawProp, drawActor,
  drawSweat, drawExclaim, drawLightbulb, drawHeart, drawAngerPuff,
  drawMotionLines, drawDustPuff, drawFreezeFrame, drawFruitShape,
  registerAnimation, ANIMATIONS, Player,
};