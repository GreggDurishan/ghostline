// =====================================================================
// Vignettes animations — 10 storyboards x 10 PLOT-DISTINCT variations = 100.
// Each variation is its own micro-story (different outcome/twist), not a
// cosmetic tweak. update() is a pure function of frame. No caption text.
// Requires engine.js loaded first (window.VB).
// =====================================================================
"use strict";
(function () {
  const VB = window.VB;
  const { clamp, lerp, easeOutCubic, easeInOutCubic, easeOutBack, easeInCubic, drawProp, drawDustPuff, registerAnimation } = VB;
  const GY = VB.GROUND_Y, CH = VB.CHAR, W = VB.VB_W, H = VB.VB_H;
  // ghost variant ids: 0 Angler, 1 Lumen, 2 Coral, 3 Clove
  const ANGLER = 0, LUMEN = 1, CORAL = 2, CLOVE = 3;

  function seg(f, a, b) { return clamp((f - a) / ((b - a) || 1), 0, 1); }
  function P(x, y, o) { return Object.assign({ kind: "player", x, y, facing: "right", size: CH }, o || {}); }
  function G(v, x, y, o) { return Object.assign({ kind: "ghost", v, x, y, facing: "left", size: CH }, o || {}); }
  function arcY(base, h, p) { return base - Math.sin(clamp(p, 0, 1) * Math.PI) * h; }
  // reset volatile per-frame fields so update() stays a pure function of frame
  function reset(list) {
    for (const a of list) {
      a.expr = null; a.mood = null; a.sx = 1; a.sy = 1;
      a.motion = false; a.motionDir = 1; a.motionN = 3;
      a.frozen = false; a.alpha = 1; a.hidden = false;
      a.exprScale = 1; a.exprN = 3; a.exprColor = null;
    }
  }
  function inst(title, scene, duration, actors, update, overlay, sceneOpts) {
    return { title, scene, duration, actors, update, overlay, sceneOpts: sceneOpts || {} };
  }
  function VARIANTS() { return Array.from({ length: 10 }, (_, i) => ({ story: i })); }
  // start/finish lines for lane races
  function laneOverlay(ctx, f, finX) {
    ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(120, GY - 130); ctx.lineTo(120, GY); ctx.stroke();
    ctx.setLineDash([]);
    drawProp(ctx, "finishBanner", finX, GY, f, {});
  }

  // ===================================================================
  // SB 1. FOOTRACE (reef) — sprint down the lane; 10 distinct outcomes
  // ===================================================================
  const FIN = 820, SX = 140;
  function footFairWin() { // 1: player wins fair; Angler nods, steps aside; heart
    const pl = P(SX, GY - 20), an = G(ANGLER, SX, GY - 46);
    const actors = [pl, an];
    function update(f) {
      reset(actors);
      pl.facing = "right"; an.facing = "left";
      let px = SX, ax = SX, ay = GY - 46;
      if (f >= 20 && f < 60) an.expr = "exclaim";
      if (f >= 60) {
        px = lerp(SX, FIN + 24, easeInOutCubic(seg(f, 60, 380)));
        ax = lerp(SX, FIN + 6, easeInOutCubic(seg(f, 60, 430)));
        pl.motion = f < 370; an.motion = f < 420;
        if (f < 240) { pl.expr = "sweat"; an.expr = "sweat"; }
      }
      if (f >= 380) {
        px = FIN + 24; an.mood = "happy";
        if (f >= 400 && f < 445) ay += Math.sin((f - 400) * 0.3) * 5; // nod
        if (f >= 445) { an.expr = "heart"; pl.expr = "heart"; pl.mood = "happy"; }
        if (f >= 460) ax += seg(f, 460, 500) * 26; // steps aside
      }
      pl.x = px; an.x = ax; an.y = ay;
    }
    return inst("Footrace", "reef", 540, actors, update, (c, f) => laneOverlay(c, f, FIN), {});
  }
  function footAnglerWins() { // 2: Angler wins; player falls; Angler mercy helps up
    const pl = P(SX, GY - 20), an = G(ANGLER, SX, GY - 46);
    const actors = [pl, an];
    function update(f) {
      reset(actors);
      pl.facing = "right"; an.facing = "left";
      let px = SX, ax = SX, py = GY - 20;
      if (f >= 60) {
        ax = lerp(SX, FIN + 20, easeInOutCubic(seg(f, 60, 400)));
        an.motion = f < 390;
        // player stumbles and falls near the end
        if (f >= 250 && f < 300) { pl.sy = 0.6; pl.sx = 1.25; pl.expr = "sweat"; py = GY - 8; }
        else if (f >= 300) { py = GY - 8; pl.expr = "sweat"; pl.mood = "sad"; }
        if (f < 240) pl.expr = "sweat";
      }
      if (f >= 400) { // Angler finished; comes back, helps player up
        ax = FIN + 20; an.mood = "happy";
        const hp = seg(f, 410, 470);
        if (hp > 0) {
          ax = lerp(FIN + 20, px - 30, easeOutCubic(hp));
          if (f >= 470) { py = GY - 20; pl.mood = null; pl.expr = "heart"; an.expr = "heart"; pl.sy = pl.sx = 1; }
        }
      }
      pl.x = px; pl.y = py; an.x = ax;
    }
    return inst("Footrace", "reef", 540, actors, update, (c, f) => laneOverlay(c, f, FIN), {});
  }
  function footTie() { // 3: dead tie; both celebrate together, no winner
    const pl = P(SX, GY - 20), an = G(ANGLER, SX, GY - 46);
    const actors = [pl, an];
    function update(f) {
      reset(actors);
      pl.facing = "right"; an.facing = "left";
      let px = SX, ax = SX, py = GY - 20, ay = GY - 46;
      if (f >= 60) {
        const e = easeInOutCubic(seg(f, 60, 400));
        px = lerp(SX, FIN + 12, e); ax = lerp(SX, FIN + 12, e); // identical pace
        pl.motion = f < 395; an.motion = f < 395;
        if (f < 240) { pl.expr = "sweat"; an.expr = "sweat"; }
      }
      if (f >= 400) { // cross together, jump + celebrate
        px = ax = FIN + 12;
        const jump = Math.abs(Math.sin((f - 400) * 0.18)) * 16;
        py = GY - 20 - jump; ay = GY - 46 - jump;
        pl.mood = an.mood = "happy";
        if (f >= 420) { pl.expr = "heart"; an.expr = "exclaim"; }
        if (f >= 460) { an.expr = "heart"; }
      }
      pl.x = px; pl.y = py; an.x = ax; an.y = ay;
    }
    return inst("Footrace", "reef", 540, actors, update, (c, f) => laneOverlay(c, f, FIN), {});
  }
  function footTripHelp() { // 4: player trips; Angler helps; player still finishes; respect
    const pl = P(SX, GY - 20), an = G(ANGLER, SX, GY - 46);
    const actors = [pl, an];
    function update(f) {
      reset(actors);
      pl.facing = "right"; an.facing = "left";
      let px = SX, ax = SX, py = GY - 20;
      if (f >= 60) {
        // run, trip at 180 (hold), get helped up at 235, run on
        if (f < 180) px = lerp(SX, 320, easeInOutCubic(seg(f, 60, 180)));
        else if (f < 235) px = 320;
        else px = lerp(320, FIN + 24, easeInOutCubic(seg(f, 235, 470)));
        ax = lerp(SX, FIN + 6, easeInOutCubic(seg(f, 60, 420)));
        pl.motion = (f >= 60 && f < 180) || (f >= 235 && f < 460);
        an.motion = f < 410;
      }
      // player trips at ~180; Angler stops, helps up
      if (f >= 180 && f < 210) { pl.sy = 0.6; pl.sx = 1.25; pl.expr = "sweat"; py = GY - 8; }
      if (f >= 210 && f < 235) { // Angler comes back to help
        py = GY - 8;
        ax = lerp(ax, px - 28, seg(f, 210, 232));
        an.mood = "happy";
      }
      if (f >= 235) { py = GY - 20; pl.sy = pl.sx = 1; if (f >= 240 && f < 300) an.expr = "heart"; }
      if (f >= 470) { pl.mood = "happy"; an.mood = "happy"; if (f >= 490) { pl.expr = "heart"; an.expr = "heart"; } }
      pl.x = px; pl.y = py; an.x = ax;
    }
    return inst("Footrace", "reef", 540, actors, update, (c, f) => laneOverlay(c, f, FIN), {});
  }
  function footCheatRestart() { // 5: Angler shoulder-blocks; player points; restart fair; player wins
    const pl = P(SX, GY - 20), an = G(ANGLER, SX, GY - 46);
    const actors = [pl, an];
    function update(f) {
      reset(actors);
      pl.facing = "right"; an.facing = "left";
      let px = SX, ax = SX;
      if (f >= 60 && f < 200) { // first race
        px = lerp(SX, 560, easeInOutCubic(seg(f, 60, 200)));
        ax = lerp(SX, 540, easeInOutCubic(seg(f, 60, 200)));
        pl.motion = f < 190; an.motion = f < 190;
      }
      if (f >= 180 && f < 220) { // Angler shoulder-blocks: lunges into player
        ax = lerp(540, px - 20, seg(f, 180, 195));
        an.sy = 0.85; an.sx = 1.15; an.expr = "anger"; an.mood = "angry";
        px = 560;
      }
      if (f >= 220 && f < 280) { // player stops, points (exclaim); Angler backs off sheepish
        px = 560; ax = lerp(px - 20, px - 70, seg(f, 220, 250));
        pl.expr = "exclaim"; pl.facing = "left";
        an.mood = "sad"; an.expr = "sweat";
      }
      if (f >= 280) { // restart fair — back to start, player wins
        const rp = seg(f, 300, 500);
        px = lerp(SX, FIN + 24, easeInOutCubic(rp));
        ax = lerp(SX, FIN - 40, easeInOutCubic(rp) * 0.9);
        pl.facing = "right";
        pl.motion = f < 490; an.motion = f < 490;
        if (f >= 500) { pl.mood = an.mood = "happy"; if (f >= 515) { pl.expr = "heart"; an.expr = "heart"; } }
      }
      pl.x = px; an.x = ax;
    }
    return inst("Footrace", "reef", 540, actors, update, (c, f) => laneOverlay(c, f, FIN), {});
  }
  function footCloveTrip() { // 6: Clove accidentally trips player; feels bad; helps; player thanks
    const pl = P(SX, GY - 20), an = G(ANGLER, SX, GY - 46), cl = G(CLOVE, 60, GY - 70);
    const actors = [pl, an, cl];
    function update(f) {
      reset(actors);
      pl.facing = "right"; an.facing = "left"; cl.facing = "right";
      let px = SX, ax = SX, py = GY - 20;
      // Clove wanders into the lane and trips the player (~140)
      cl.x = lerp(60, 320, seg(f, 60, 140)); cl.y = GY - 70 + Math.sin(f * 0.2) * 6;
      if (f >= 60) {
        ax = lerp(SX, FIN + 10, easeInOutCubic(seg(f, 60, 440)));
        an.motion = f < 430;
        px = lerp(SX, 360, easeInOutCubic(seg(f, 60, 150)));
      }
      if (f >= 150 && f < 190) { pl.sy = 0.6; pl.sx = 1.25; pl.expr = "sweat"; py = GY - 8; cl.expr = "exclaim"; }
      if (f >= 190 && f < 250) { // Clove feels bad (sweat), helps up
        cl.x = lerp(cl.x, px + 24, seg(f, 190, 210)); cl.y = GY - 30;
        cl.expr = "sweat"; cl.mood = "sad";
        if (f >= 215) { py = GY - 20; pl.sy = pl.sx = 1; cl.mood = null; }
      }
      if (f >= 250) { px = lerp(360, FIN + 24, easeInOutCubic(seg(f, 250, 470))); pl.motion = f < 460; }
      if (f >= 470) { // player thanks Clove
        px = FIN + 24; ax = FIN + 10;
        pl.mood = an.mood = cl.mood = "happy";
        pl.facing = "left"; pl.expr = "heart"; cl.expr = "heart";
        px = lerp(px, cl.x + 30, seg(f, 470, 500));
      }
      pl.x = px; pl.y = py; an.x = ax;
    }
    return inst("Footrace", "reef", 540, actors, update, (c, f) => laneOverlay(c, f, FIN), {});
  }
  function footLumenBoost() { // 7: Lumen gives tailwind glow; player wins; Lumen smiles
    const pl = P(SX, GY - 20), an = G(ANGLER, SX, GY - 46), lu = G(LUMEN, SX - 60, GY - 30);
    const actors = [pl, an, lu];
    function update(f) {
      reset(actors);
      pl.facing = "right"; an.facing = "left"; lu.facing = "right";
      let px = SX, ax = SX;
      if (f >= 60) {
        // slow start, then Lumen's glow boost propels player ahead
        const base = easeInOutCubic(seg(f, 60, 200)) * 0.5;
        const boost = easeOutCubic(seg(f, 200, 420));
        px = lerp(SX, FIN + 24, clamp(base + boost * 0.7, 0, 1));
        ax = lerp(SX, FIN - 30, easeInOutCubic(seg(f, 60, 440)) * 0.92);
        pl.motion = f < 410; an.motion = f < 430;
        if (f < 200) pl.expr = "sweat";
      }
      // Lumen trails behind, glowing (lightbulb = idea/glow), then smiles
      lu.x = clamp(px - 70, SX - 60, FIN - 40); lu.y = GY - 30 + Math.sin(f * 0.15) * 8;
      lu.expr = "lightbulb";
      if (f >= 420) { lu.expr = null; lu.mood = "happy"; pl.mood = "happy"; an.mood = "happy"; if (f >= 450) { pl.expr = "heart"; lu.expr = "heart"; } }
      pl.x = px; an.x = ax;
    }
    return inst("Footrace", "reef", 540, actors, update, (c, f) => laneOverlay(c, f, FIN), {});
  }
  function footCoralTeaches() { // 8: Coral races instead; player loses; Coral teaches; rematch win
    const pl = P(SX, GY - 20), co = G(CORAL, SX, GY - 46);
    const actors = [pl, co];
    function update(f) {
      reset(actors);
      pl.facing = "right"; co.facing = "left";
      let px = SX, cx = SX;
      if (f >= 60 && f < 300) { // race 1 — Coral faster, player loses
        cx = lerp(SX, FIN + 20, easeInOutCubic(seg(f, 60, 300)));
        px = lerp(SX, FIN - 60, easeInOutCubic(seg(f, 60, 300)) * 0.88);
        pl.motion = f < 290; co.motion = f < 290;
        if (f < 200) pl.expr = "sweat";
      }
      if (f >= 300 && f < 400) { // Coral teaches technique (lightbulb, demonstrates a stride)
        cx = FIN + 20; px = FIN - 60;
        co.mood = "happy"; co.expr = "lightbulb";
        co.x = lerp(cx, px + 40, seg(f, 320, 360));
        pl.mood = "sad"; pl.expr = "sweat";
        if (f >= 360) { co.sy = 0.8; co.sx = 1.15; } // demo hop
      }
      if (f >= 400) { // rematch — player wins
        const rp = seg(f, 410, 510);
        px = lerp(SX, FIN + 24, easeInOutCubic(rp));
        cx = lerp(SX, FIN - 40, easeInOutCubic(rp) * 0.9);
        pl.motion = f < 500; co.motion = f < 500;
        if (f >= 510) { pl.mood = co.mood = "happy"; if (f >= 525) { pl.expr = "heart"; co.expr = "heart"; } }
      }
      pl.x = px; co.x = cx;
    }
    return inst("Footrace", "reef", 540, actors, update, (c, f) => laneOverlay(c, f, FIN), {});
  }
  function footAnglerSlow() { // 9: Angler slow today; player wins; Angler asks lessons; player teaches
    const pl = P(SX, GY - 20), an = G(ANGLER, SX, GY - 46);
    const actors = [pl, an];
    function update(f) {
      reset(actors);
      pl.facing = "right"; an.facing = "left";
      let px = SX, ax = SX;
      if (f >= 60) {
        px = lerp(SX, FIN + 24, easeInOutCubic(seg(f, 60, 340))); // player quick
        ax = lerp(SX, FIN - 120, easeInOutCubic(seg(f, 60, 460)) * 0.7); // angler slow
        pl.motion = f < 330; an.motion = f < 450; an.motionN = 1;
        if (f >= 200 && f < 340) { an.expr = "sweat"; an.mood = "sad"; }
      }
      if (f >= 340) {
        px = FIN + 24; an.mood = "sad";
        if (f >= 380) { an.expr = "lightbulb"; an.mood = null; } // asks for lessons
        if (f >= 420) { // player teaches: demonstrates a fast stride near Angler
          px = lerp(FIN + 24, ax + 40, seg(f, 420, 460));
          pl.sy = 0.8; pl.sx = 1.15; pl.mood = "happy";
          an.mood = "happy";
        }
        if (f >= 480) { pl.expr = "heart"; an.expr = "heart"; pl.sy = pl.sx = 1; }
      }
      pl.x = px; an.x = ax;
    }
    return inst("Footrace", "reef", 540, actors, update, (c, f) => laneOverlay(c, f, FIN), {});
  }
  function footSideBySide() { // 10: side-by-side lanes; finish together; both happy
    const pl = P(SX, GY - 16), an = G(ANGLER, SX, GY - 52);
    const actors = [pl, an];
    function update(f) {
      reset(actors);
      pl.facing = "right"; an.facing = "right"; // both face right, parallel lanes
      let px = SX, ax = SX, py = GY - 16, ay = GY - 52;
      if (f >= 60) {
        const e = easeInOutCubic(seg(f, 60, 420));
        px = lerp(SX, FIN + 16, e); ax = lerp(SX, FIN + 16, e);
        pl.motion = an.motion = f < 410;
        if (f < 240) { pl.expr = "sweat"; an.expr = "sweat"; }
      }
      if (f >= 420) {
        px = ax = FIN + 16;
        pl.mood = an.mood = "happy";
        const hop = Math.abs(Math.sin((f - 420) * 0.16)) * 10;
        py = GY - 16 - hop; ay = GY - 52 - hop;
        if (f >= 450) { pl.expr = "heart"; an.expr = "heart"; }
      }
      pl.x = px; pl.y = py; an.x = ax; an.y = ay;
    }
    return inst("Footrace", "reef", 540, actors, update, (c, f) => laneOverlay(c, f, FIN), {});
  }
  const FOOT_STORIES = [footFairWin, footAnglerWins, footTie, footTripHelp, footCheatRestart, footCloveTrip, footLumenBoost, footCoralTeaches, footAnglerSlow, footSideBySide];
  function buildFoot(V) { return FOOT_STORIES[V.story](); }

  // ===================================================================
  // SB 2. HOP-SCOTCH (arch) — hop the grid; 10 distinct outcomes
  // ===================================================================
  const HN = 6, HCELL = 52, HX0 = 230;
  function gridPos(layout, i) {
    let cx = HX0 + i * HCELL, cy = GY - 22;
    if (layout === "zigzag") cy = GY - 22 + (i % 2 ? -30 : 30);
    if (layout === "spiral") { const a = i * 0.9; cx = HX0 + i * HCELL * 0.82 + Math.cos(a) * 18; cy = GY - 36 + Math.sin(a) * 26; }
    return [cx, cy];
  }
  // hop through cells f0..f1; returns state or null
  function hopState(f, f0, f1, layout, n) {
    n = n || HN;
    if (f < f0) return null;
    const pr = seg(f, f0, f1) * n;
    const idx = Math.min(n - 1, Math.floor(pr));
    const within = pr - idx;
    const [cx, cy] = gridPos(layout, idx);
    const [nx, ny] = gridPos(layout, Math.min(n - 1, idx + 1));
    const land = (within < 0.16 || within > 0.86);
    return { x: lerp(cx, nx, within), y: arcY(lerp(cy, ny, within), 34, within), land, idx };
  }
  function hopGridOverlay(ctx, f, layout, glow) {
    drawProp(ctx, "coralArch", W / 2, GY, f, { color: "#ff9e6b", radius: 175 });
    drawProp(ctx, "hopscotch", HX0, GY - 12, f, { layout: layout, n: HN, cell: HCELL });
    if (glow) { // pulsing glow on each cell (Lumen's glowing grid)
      const pulse = 0.5 + 0.5 * Math.sin(f * 0.15);
      for (let i = 0; i < HN; i++) {
        const [cx, cy] = gridPos(layout, i);
        ctx.save();
        ctx.shadowColor = "#7fe8ff"; ctx.shadowBlur = 16 * pulse;
        ctx.fillStyle = "rgba(127,232,255," + (0.25 + 0.3 * pulse) + ")";
        ctx.beginPath(); ctx.arc(cx, cy, 12, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
  }
  function hopClean() { // 1: clean hops; Coral bows, respects; heart
    const pl = P(HX0 - 70, GY - 22), co = G(CORAL, HX0 + HN * HCELL + 60, GY - 22);
    const actors = [pl, co];
    function update(f) {
      reset(actors);
      co.facing = "left";
      const h = hopState(f, 60, 380, "linear");
      if (h) { pl.x = h.x; pl.y = h.y; pl.facing = "right"; if (h.land) { pl.sy = 0.8; pl.sx = 1.15; } }
      else if (f > 380) { const [cx, cy] = gridPos("linear", HN - 1); pl.x = cx + 34; pl.y = cy; }
      else { pl.x = HX0 - 70; pl.y = GY - 22; }
      if (f >= 380) { co.mood = "wide"; if (f >= 400) { co.sy = 0.78; co.sx = 1.12; } if (f >= 440) { co.expr = "heart"; pl.expr = "heart"; pl.mood = "happy"; } }
    }
    return inst("Hopscotch", "arch", 540, actors, update, (c, f) => hopGridOverlay(c, f, "linear", false), {});
  }
  function hopStepOut() { // 2: player steps out; Coral shows; rematch clean
    const pl = P(HX0 - 70, GY - 22), co = G(CORAL, HX0 + HN * HCELL + 60, GY - 22);
    const actors = [pl, co];
    function update(f) {
      reset(actors);
      // defaults (idle) so every field is assigned each frame
      pl.x = HX0 - 70; pl.y = GY - 22; pl.facing = "right";
      co.x = HX0 + HN * HCELL + 60; co.y = GY - 22; co.facing = "left";
      if (f >= 60 && f < 220) { // first attempt — steps out at cell 3 (~f150)
        const h = hopState(f, 60, 220, "linear", 4);
        if (h) { pl.x = h.x; pl.y = h.y; if (h.land) { pl.sy = 0.8; pl.sx = 1.15; } }
        if (f >= 150) { pl.y = GY + 6; pl.expr = "sweat"; pl.mood = "sad"; } // off the grid
      } else if (f >= 220 && f < 320) { // Coral demonstrates a clean hop in place
        pl.x = HX0 - 70; pl.y = GY - 22; pl.mood = "sad";
        const hopPhase = Math.abs(Math.sin((f - 220) * 0.16));
        co.y = GY - 22 - hopPhase * 44; co.mood = "happy";
        if (hopPhase < 0.16) { co.sy = 0.8; co.sx = 1.15; }
      } else if (f >= 320) { // rematch — player hops clean
        const h = hopState(f, 330, 480, "linear");
        if (h) { pl.x = h.x; pl.y = h.y; pl.facing = "right"; if (h.land) { pl.sy = 0.8; pl.sx = 1.15; } }
        if (f >= 480) { co.mood = "happy"; co.expr = "heart"; pl.expr = "heart"; pl.mood = "happy"; }
      }
    }
    return inst("Hopscotch", "arch", 540, actors, update, (c, f) => hopGridOverlay(c, f, "linear", false), {});
  }
  function hopBlocked() { // 3: ghosts block every square; player waits; darts through all
    const pl = P(HX0 - 70, GY - 22);
    const g1 = G(ANGLER, 0, 0), g2 = G(LUMEN, 0, 0), g3 = G(CORAL, 0, 0);
    const actors = [pl, g1, g2, g3];
    const blockers = [g1, g2, g3];
    function update(f) {
      reset(actors);
      // ghosts hover over cells 1,3,5 blocking
      for (let i = 0; i < 3; i++) {
        const [cx, cy] = gridPos("linear", 1 + i * 2);
        blockers[i].x = cx; blockers[i].y = cy - 30 + Math.sin(f * 0.1 + i) * 6;
        blockers[i].facing = "down";
      }
      if (f < 260) { // player waits at start, patiently
        pl.x = HX0 - 70; pl.y = GY - 22;
        if (f >= 80) pl.expr = "sweat";
      } else { // opening — ghosts scatter, player darts through all
        const sp = seg(f, 260, 300);
        for (let i = 0; i < 3; i++) { blockers[i].y = gridPos("linear", 1 + i * 2)[1] - 30 - sp * 120; blockers[i].alpha = 1 - sp; }
        if (f < 300) { pl.x = HX0 - 70; pl.y = GY - 22; } // still crouched, waiting for the opening
        const h = hopState(f, 300, 460, "linear");
        if (h) { pl.x = h.x; pl.y = h.y; pl.facing = "right"; pl.motion = true; if (h.land) { pl.sy = 0.8; pl.sx = 1.15; } }
        else if (f > 460) { const [cx, cy] = gridPos("linear", HN - 1); pl.x = cx + 34; pl.y = cy; }
        if (f >= 460) { pl.expr = "exclaim"; pl.mood = "happy"; }
        if (f >= 490) pl.expr = "heart";
      }
    }
    return inst("Hopscotch", "arch", 540, actors, update, (c, f) => hopGridOverlay(c, f, "linear", false), {});
  }
  function hopCloveZigzag() { // 4: Clove draws zigzag grid; player adapts, hops clean
    const pl = P(HX0 - 70, GY - 22), cl = G(CLOVE, HX0 - 120, GY - 60);
    const actors = [pl, cl];
    function update(f) {
      reset(actors);
      cl.facing = "right";
      // Clove draws (chalk dust) 0-60, then watches shyly
      if (f < 60) { cl.x = lerp(HX0 - 120, HX0 - 40, seg(f, 0, 60)); cl.y = GY - 60; cl.expr = "sweat"; }
      else { cl.x = HX0 - 40; cl.y = GY - 60 + Math.sin(f * 0.1) * 6; cl.mood = "happy"; }
      const h = hopState(f, 80, 400, "zigzag");
      if (h) { pl.x = h.x; pl.y = h.y; pl.facing = "right"; if (h.land) { pl.sy = 0.8; pl.sx = 1.15; } }
      else if (f > 400) { const [cx, cy] = gridPos("zigzag", HN - 1); pl.x = cx + 34; pl.y = cy; }
      else { pl.x = HX0 - 70; pl.y = GY - 22; }
      if (f >= 400) { cl.expr = "heart"; pl.expr = "heart"; pl.mood = "happy"; }
    }
    return inst("Hopscotch", "arch", 540, actors, update, (c, f) => {
      hopGridOverlay(c, f, "zigzag", false);
      if (f < 60) drawDustPuff(c, lerp(HX0, HX0 + HN * HCELL, seg(f, 0, 60)), GY, (f % 15) / 15, "#ffffff");
    }, {});
  }
  function hopAnglerSpiral() { // 5: Angler draws spiral grid; player struggles then learns
    const pl = P(HX0 - 70, GY - 22), an = G(ANGLER, HX0 - 120, GY - 60);
    const actors = [pl, an];
    function update(f) {
      reset(actors);
      an.facing = "right";
      if (f < 60) { an.x = lerp(HX0 - 120, HX0 - 40, seg(f, 0, 60)); an.expr = "exclaim"; }
      else { an.x = HX0 - 40; an.y = GY - 60; an.mood = "happy"; }
      // struggle 80-260 (slower, repeated squash + sweat), then smooth 260-440
      if (f >= 80 && f < 260) {
        const h = hopState(f, 80, 260, "spiral", 4);
        if (h) { pl.x = h.x; pl.y = h.y; pl.facing = "right"; pl.sy = 0.7; pl.sx = 1.2; pl.expr = "sweat"; }
      } else if (f >= 260) {
        const h = hopState(f, 260, 440, "spiral");
        if (h) { pl.x = h.x; pl.y = h.y; pl.facing = "right"; if (h.land) { pl.sy = 0.8; pl.sx = 1.15; } }
        else if (f > 440) { const [cx, cy] = gridPos("spiral", HN - 1); pl.x = cx + 30; pl.y = cy; }
        if (f >= 300) pl.expr = "lightbulb";
        if (f >= 440) { pl.expr = "heart"; pl.mood = "happy"; an.expr = "heart"; }
      } else { pl.x = HX0 - 70; pl.y = GY - 22; }
    }
    return inst("Hopscotch", "arch", 540, actors, update, (c, f) => {
      hopGridOverlay(c, f, "spiral", false);
      if (f < 60) drawDustPuff(c, HX0 + seg(f, 0, 60) * 120, GY, (f % 15) / 15, "#ffffff");
    }, {});
  }
  function hopLumenGlow() { // 6: Lumen draws glowing grid; player hops in sync with glow
    const pl = P(HX0 - 70, GY - 22), lu = G(LUMEN, HX0 - 120, GY - 60);
    const actors = [pl, lu];
    function update(f) {
      reset(actors);
      lu.facing = "right";
      if (f < 60) { lu.x = lerp(HX0 - 120, HX0 - 40, seg(f, 0, 60)); lu.y = GY - 60; lu.expr = "lightbulb"; }
      else { lu.x = HX0 - 40; lu.y = GY - 60 + Math.sin(f * 0.12) * 8; lu.mood = "happy"; }
      // hops land on the glow pulse (rhythm via sin)
      const h = hopState(f, 80, 420, "linear");
      if (h) {
        pl.x = h.x; pl.y = h.y - Math.abs(Math.sin(f * 0.15)) * 8; pl.facing = "right";
        if (h.land) { pl.sy = 0.8; pl.sx = 1.15; }
      } else if (f > 420) { const [cx, cy] = gridPos("linear", HN - 1); pl.x = cx + 34; pl.y = cy; }
      else { pl.x = HX0 - 70; pl.y = GY - 22; }
      if (f >= 420) { lu.expr = "heart"; pl.expr = "heart"; pl.mood = "happy"; }
    }
    return inst("Hopscotch", "arch", 540, actors, update, (c, f) => hopGridOverlay(c, f, "linear", true), {});
  }
  function hopTrickTrade() { // 7: player teaches Coral a trick-hop; Coral teaches back; mutual
    const pl = P(HX0 - 70, GY - 22), co = G(CORAL, HX0 + HN * HCELL + 60, GY - 22);
    const actors = [pl, co];
    function update(f) {
      reset(actors);
      // defaults so every field is assigned each frame
      pl.x = HX0 - 70; pl.y = GY - 22; pl.facing = "right";
      co.x = HX0 + HN * HCELL + 60; co.y = GY - 22; co.facing = "left";
      // player demonstrates a trick-hop (big backflip-style arc) 60-160
      if (f >= 60 && f < 160) {
        const p = seg(f, 60, 160);
        pl.x = lerp(HX0 - 70, HX0 + 40, p);
        pl.y = arcY(GY - 22, 90, p);
        pl.sy = 1.25; pl.sx = 0.8; // stretched in the air
        if (p > 0.9) { pl.sy = 0.75; pl.sx = 1.2; }
      } else if (f >= 160) { pl.x = HX0 + 40; pl.y = GY - 22; }
      if (f >= 160 && f < 220) { co.mood = "wide"; co.expr = "exclaim"; }
      // Coral teaches back: hops a clean rhythm in place 220-340
      if (f >= 220 && f < 340) {
        const hopPhase = Math.abs(Math.sin((f - 220) * 0.16));
        co.y = GY - 22 - hopPhase * 44; co.mood = "happy";
        if (hopPhase < 0.16) { co.sy = 0.8; co.sx = 1.15; }
      }
      if (f >= 340) { pl.mood = co.mood = "happy"; pl.expr = "heart"; co.expr = "heart"; }
      // both settle onto the final cell together
      if (f >= 460) { const [cx, cy] = gridPos("linear", HN - 1); pl.x = cx + 34; pl.y = cy; co.x = cx + 34; co.y = cy - 30; }
    }
    return inst("Hopscotch", "arch", 540, actors, update, (c, f) => hopGridOverlay(c, f, "linear", false), {});
  }
  function hopBackflip() { // 8: player hops then backflip; ghosts surprised (exclaim)
    const pl = P(HX0 - 70, GY - 22);
    const g1 = G(ANGLER, HX0 - 130, GY - 50), g2 = G(LUMEN, HX0 - 170, GY - 80), g3 = G(CORAL, HX0 - 210, GY - 40);
    const actors = [pl, g1, g2, g3];
    function update(f) {
      reset(actors);
      const h = hopState(f, 60, 340, "linear");
      if (h) { pl.x = h.x; pl.y = h.y; pl.facing = "right"; if (h.land) { pl.sy = 0.8; pl.sx = 1.15; } }
      else if (f > 340) { const [cx, cy] = gridPos("linear", HN - 1); pl.x = cx + 34; pl.y = cy; }
      else { pl.x = HX0 - 70; pl.y = GY - 22; }
      // backflip at the end 360-440
      if (f >= 360 && f < 440) {
        const p = seg(f, 360, 440);
        pl.x = HX0 + HN * HCELL + 34 + p * 30;
        pl.y = arcY(GY - 22, 110, p);
        pl.sy = 1.3; pl.sx = 0.75;
        if (p > 0.85) { pl.sy = 0.7; pl.sx = 1.25; }
      } else if (f >= 440) { pl.x = HX0 + HN * HCELL + 64; pl.y = GY - 22; pl.expr = "exclaim"; pl.mood = "happy"; }
      // ghosts react with surprise
      if (f >= 360) { g1.expr = "exclaim"; g2.expr = "exclaim"; g3.expr = "exclaim"; g1.mood = g2.mood = g3.mood = "wide"; }
      if (f >= 460) { g1.expr = g2.expr = g3.expr = "heart"; }
    }
    return inst("Hopscotch", "arch", 540, actors, update, (c, f) => hopGridOverlay(c, f, "linear", false), {});
  }
  function hopWallJump() { // 9: ghosts form a wall; player jumps over; triumph
    const pl = P(HX0 - 120, GY - 22);
    const wall = [G(ANGLER, 0, 0), G(LUMEN, 0, 0), G(CORAL, 0, 0), G(CLOVE, 0, 0)];
    const actors = [pl].concat(wall);
    const wallX = HX0 + 2 * HCELL;
    function update(f) {
      reset(actors);
      // wall of ghosts side by side
      for (let i = 0; i < 4; i++) { wall[i].x = wallX + i * 34; wall[i].y = GY - 22; wall[i].facing = "left"; }
      if (f < 200) { pl.x = HX0 - 120; pl.y = GY - 22; if (f >= 80) pl.expr = "sweat"; }
      else if (f < 340) { // big squash-stretch jump over the wall
        const p = seg(f, 200, 340);
        pl.x = lerp(HX0 - 120, wallX + 4 * 34 + 40, p);
        pl.y = arcY(GY - 22, 150, p);
        if (p < 0.15) { pl.sy = 0.6; pl.sx = 1.3; }
        else if (p > 0.5 && p < 0.8) { pl.sy = 1.3; pl.sx = 0.75; }
        else if (p > 0.9) { pl.sy = 0.7; pl.sx = 1.25; }
        pl.motion = true;
      } else {
        pl.x = wallX + 4 * 34 + 40; pl.y = GY - 22;
        pl.expr = "exclaim"; pl.mood = "happy";
        for (const g of wall) { g.mood = "wide"; g.expr = "exclaim"; }
        if (f >= 400) { pl.expr = "heart"; for (const g of wall) g.expr = "heart"; }
      }
    }
    return inst("Hopscotch", "arch", 540, actors, update, (c, f) => hopGridOverlay(c, f, "linear", false), {});
  }
  function hopSyncDance() { // 10: player and Coral hop together, synced; joy, no winner
    const pl = P(HX0 - 70, GY - 22), co = G(CORAL, HX0 - 70, GY - 60);
    const actors = [pl, co];
    function update(f) {
      reset(actors);
      co.facing = "right";
      const h = hopState(f, 60, 420, "linear");
      if (h) {
        pl.x = h.x; pl.y = h.y; pl.facing = "right";
        co.x = h.x; co.y = h.y - 30; co.facing = "right";
        if (h.land) { pl.sy = 0.8; pl.sx = 1.15; co.sy = 0.8; co.sx = 1.15; }
      } else if (f > 420) { const [cx, cy] = gridPos("linear", HN - 1); pl.x = cx + 34; pl.y = cy; co.x = cx + 34; co.y = cy - 30; }
      else { pl.x = HX0 - 70; pl.y = GY - 22; co.x = HX0 - 70; co.y = GY - 60; }
      if (f >= 420) { pl.mood = co.mood = "happy"; pl.expr = "heart"; co.expr = "heart"; }
    }
    return inst("Hopscotch", "arch", 540, actors, update, (c, f) => hopGridOverlay(c, f, "linear", false), {});
  }
  const HOP_STORIES = [hopClean, hopStepOut, hopBlocked, hopCloveZigzag, hopAnglerSpiral, hopLumenGlow, hopTrickTrade, hopBackflip, hopWallJump, hopSyncDance];
  function buildHop(V) { return HOP_STORIES[V.story](); }

  registerAnimation({ id: 1, title: "Footrace", scene: "reef", duration: 540, variants: VARIANTS(), build: buildFoot });
  registerAnimation({ id: 2, title: "Hopscotch", scene: "arch", duration: 540, variants: VARIANTS(), build: buildHop });

  // ===================================================================
  // SB 3. RELAY RACE (kelp) — relay through kelp with a net hurdle
  // ===================================================================
  const RNETX = 430;
  function relayLane(ctx, f, dropAt) {
    ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.setLineDash([10, 8]);
    ctx.beginPath(); ctx.moveTo(80, GY - 4); ctx.lineTo(880, GY - 4); ctx.stroke(); ctx.setLineDash([]);
    const drop = seg(f, dropAt - 20, dropAt + 20);
    drawProp(ctx, "net", RNETX, GY - 10, f, { w: 110, h: 90, drop });
  }
  function relaySolo() { // 1: solo relay, pass to markers, team celebrate, heart
    const pl = P(100, GY - 20);
    const marks = [G(CLOVE, 700, GY - 20), G(LUMEN, 760, GY - 44), G(CORAL, 820, GY - 20), G(ANGLER, 640, GY - 44)];
    const actors = [pl].concat(marks);
    let bx = 120, by = GY - 50;
    function update(f) {
      reset(actors);
      for (const m of marks) m.facing = "left";
      if (f < 60) pl.x = 100;
      else if (f < RNETX - 20) { pl.x = lerp(100, RNETX - 30, seg(f, 60, RNETX - 20)); pl.motion = true; }
      else if (f < RNETX + 40) {
        const p = seg(f, RNETX - 20, RNETX + 40);
        pl.x = lerp(RNETX - 30, RNETX + 40, p);
        if (p < 0.35) pl.frozen = true; else { pl.frozen = false; pl.motion = true; }
      } else if (f < 420) { pl.x = lerp(RNETX + 40, 660, seg(f, RNETX + 40, 420)); pl.motion = true; }
      else {
        pl.x = 660;
        for (const m of marks) m.mood = "happy";
        if (f >= 450) { pl.expr = "heart"; for (const m of marks) m.expr = "heart"; }
      }
      bx = f >= 420 ? 680 : pl.x + 20; by = f >= 420 ? GY - 50 : pl.y - 30;
    }
    return inst("Relay", "kelp", 540, actors, update, (c, f) => { relayLane(c, f, RNETX); drawProp(c, "pearl", bx, by, f, { size: 24 }); }, { kelp: 12 });
  }
  function relayCloveAmbush() { // 2: Clove ambushes from kelp; player darts net; Clove impressed
    const pl = P(100, GY - 20), cl = G(CLOVE, 60, GY - 70);
    const actors = [pl, cl];
    let bx = 120, by = GY - 50;
    function update(f) {
      reset(actors);
      cl.facing = "right";
      // Clove lurks in kelp, jumps out ~200
      if (f < 180) { cl.x = 200; cl.y = GY - 70 + Math.sin(f * 0.15) * 8; cl.hidden = f < 120; }
      else { cl.x = lerp(200, 260, seg(f, 180, 220)); cl.y = arcY(GY - 70, 50, seg(f, 180, 230)); cl.expr = "exclaim"; }
      if (f < 60) pl.x = 100;
      else if (f < 200) { pl.x = lerp(100, 300, seg(f, 60, 200)); pl.motion = true; }
      else if (f < RNETX + 40) {
        const p = seg(f, 240, RNETX + 40);
        pl.x = lerp(300, RNETX + 60, p);
        if (pl.x > RNETX - 40 && pl.x < RNETX + 40) { pl.frozen = f < 300; }
        pl.motion = f > 300;
        if (f >= 250 && f < 300) pl.expr = "exclaim";
      } else { pl.x = lerp(RNETX + 60, 700, seg(f, RNETX + 40, 460)); pl.motion = true; }
      if (f >= 460) { pl.x = 700; cl.mood = "happy"; cl.expr = "exclaim"; if (f >= 490) { cl.expr = "heart"; pl.expr = "heart"; } }
      bx = pl.x + 20; by = pl.y - 30;
    }
    return inst("Relay", "kelp", 540, actors, update, (c, f) => { relayLane(c, f, RNETX); drawProp(c, "pearl", bx, by, f, { size: 24 }); }, { kelp: 16 });
  }
  function relayNetEarly() { // 3: net drops early; player waits, times the dart perfectly
    const pl = P(100, GY - 20);
    const actors = [pl];
    const EARLY = 240;
    let bx = 120, by = GY - 50;
    function update(f) {
      reset(actors);
      if (f < 60) pl.x = 100;
      else if (f < EARLY - 20) { pl.x = lerp(100, RNETX - 40, seg(f, 60, EARLY - 20)); pl.motion = true; }
      else if (f < EARLY + 60) { // net already down; player waits at it, then darts on a lumen cue
        pl.x = RNETX - 40;
        if (f >= EARLY + 20 && f < EARLY + 50) { pl.frozen = true; pl.expr = "sweat"; }
        else if (f >= EARLY + 50) { pl.x = lerp(RNETX - 40, RNETX + 60, seg(f, EARLY + 50, EARLY + 90)); pl.motion = true; pl.expr = "lightbulb"; }
      } else { pl.x = lerp(RNETX + 60, 720, seg(f, EARLY + 90, 480)); pl.motion = true; }
      if (f >= 480) { pl.x = 720; pl.expr = "exclaim"; pl.mood = "happy"; if (f >= 505) pl.expr = "heart"; }
      bx = pl.x + 20; by = pl.y - 30;
    }
    return inst("Relay", "kelp", 540, actors, update, (c, f) => { relayLane(c, f, EARLY); drawProp(c, "pearl", bx, by, f, { size: 24 }); }, { kelp: 10 });
  }
  function relayAnglerLast() { // 4: Angler runs last leg; player passes; Angler wins; team joy
    const pl = P(100, GY - 20), an = G(ANGLER, 620, GY - 20);
    const actors = [pl, an];
    let bx = 120, by = GY - 50;
    function update(f) {
      reset(actors);
      an.facing = "left";
      let px = 100, ax = 620, py = GY - 20, ay = GY - 20;
      if (f >= 60 && f < 240) { px = lerp(100, 410, seg(f, 60, 240)); pl.motion = true; }
      else if (f >= 240 && f < 300) { const p = seg(f, 240, 300); px = lerp(410, 480, p); if (p < 0.3) pl.frozen = true; else pl.motion = true; }
      else if (f >= 300 && f < 380) { px = lerp(480, 580, seg(f, 300, 380)); pl.motion = true; }
      else if (f >= 380 && f < 440) { px = 580; ax = lerp(620, 590, seg(f, 380, 440)); an.expr = "lightbulb"; }
      else if (f >= 440) { px = 580; ax = lerp(590, 860, easeOutCubic(seg(f, 440, 500))); an.motion = f < 500; an.motionDir = 1; }
      pl.x = px; pl.y = py; an.x = ax; an.y = ay;
      if (f >= 500) { an.mood = "happy"; pl.mood = "happy"; an.expr = "exclaim"; if (f >= 520) { an.expr = "heart"; pl.expr = "heart"; } }
      if (f < 410) { bx = px + 20; by = py - 30; } else { bx = ax - 20; by = ay - 30; }
    }
    return inst("Relay", "kelp", 540, actors, update, (c, f) => { relayLane(c, f, 260); drawProp(c, "pearl", bx, by, f, { size: 24 }); }, { kelp: 14 });
  }
  function relayDropBaton() { // 5: Clove drops baton; player helps; complete together; heart
    const pl = P(100, GY - 20), cl = G(CLOVE, 560, GY - 20);
    const actors = [pl, cl];
    let bx = 120, by = GY - 50, dropped = false;
    function update(f) {
      reset(actors);
      cl.facing = "left";
      if (f < 60) { pl.x = 100; cl.x = 560; }
      else if (f < RNETX - 20) { pl.x = lerp(100, RNETX - 30, seg(f, 60, RNETX - 20)); pl.motion = true; }
      else if (f < RNETX + 40) { const p = seg(f, RNETX - 20, RNETX + 40); pl.x = lerp(RNETX - 30, RNETX + 40, p); if (p < 0.35) pl.frozen = true; else pl.motion = true; }
      else if (f < 340) { pl.x = lerp(RNETX + 40, 520, seg(f, RNETX + 40, 340)); pl.motion = true; }
      else {
        pl.x = 520; cl.x = 560;
        // baton drop at ~360, lies on sand; player helps pick up ~400
        if (f >= 360 && f < 400) { bx = 540; by = GY - 6; dropped = true; cl.expr = "exclaim"; cl.mood = "sad"; }
        else if (f >= 400) { bx = lerp(540, 545, seg(f, 400, 430)); by = lerp(GY - 6, GY - 50, seg(f, 400, 430)); cl.mood = "happy"; }
        if (f >= 440) { pl.mood = cl.mood = "happy"; pl.expr = "heart"; cl.expr = "heart"; }
      }
      if (f < 360) { bx = pl.x + 20; by = pl.y - 30; }
    }
    return inst("Relay", "kelp", 540, actors, update, (c, f) => { relayLane(c, f, RNETX); drawProp(c, "pearl", bx, by, f, { size: 24 }); }, { kelp: 11 });
  }
  function relayLumenLight() { // 6: Lumen lights the kelp path; player sees route, wins; Lumen smiles
    const pl = P(100, GY - 20), lu = G(LUMEN, 90, GY - 80);
    const actors = [pl, lu];
    let bx = 120, by = GY - 50;
    function update(f) {
      reset(actors);
      lu.facing = "right"; lu.expr = "lightbulb";
      lu.x = lerp(90, 300, seg(f, 60, 300)); lu.y = GY - 80 + Math.sin(f * 0.12) * 8;
      if (f < 60) pl.x = 100;
      else if (f < RNETX - 20) { pl.x = lerp(100, RNETX - 30, seg(f, 60, RNETX - 20)); pl.motion = true; }
      else if (f < RNETX + 40) { const p = seg(f, RNETX - 20, RNETX + 40); pl.x = lerp(RNETX - 30, RNETX + 40, p); if (p < 0.35) pl.frozen = true; else pl.motion = true; }
      else { pl.x = lerp(RNETX + 40, 760, seg(f, RNETX + 40, 470)); pl.motion = true; }
      if (f >= 470) { pl.x = 760; lu.mood = "happy"; lu.expr = null; if (f >= 495) { lu.expr = "heart"; pl.expr = "heart"; } }
      bx = pl.x + 20; by = pl.y - 30;
    }
    function overlay(ctx, f) {
      relayLane(ctx, f, RNETX);
      // glow dots lighting the route ahead of the player
      for (let i = 0; i < 8; i++) {
        const gx = 150 + i * 95;
        if (gx <= pl.x + 40) drawProp(ctx, "glowDot", gx, GY - 30, f, { radius: 8, lit: true });
      }
      drawProp(ctx, "pearl", bx, by, f, { size: 24 });
    }
    return inst("Relay", "kelp", 540, actors, update, overlay, { kelp: 18 });
  }
  function relayCoralOrder() { // 7: Coral teaches relay order; player learns, completes clean
    const pl = P(100, GY - 20), co = G(CORAL, 300, GY - 60);
    const actors = [pl, co];
    let bx = 120, by = GY - 50;
    function update(f) {
      reset(actors);
      co.facing = "left";
      // Coral points out the order (markers) 60-200
      if (f < 200) {
        co.x = lerp(300, 500, seg(f, 60, 200)); co.y = GY - 60;
        co.expr = f > 100 ? "lightbulb" : null; co.mood = "happy";
        pl.x = 100; pl.expr = "sweat";
      } else if (f < RNETX - 20) { pl.x = lerp(100, RNETX - 30, seg(f, 200, RNETX - 20)); pl.motion = true; }
      else if (f < RNETX + 40) { const p = seg(f, RNETX - 20, RNETX + 40); pl.x = lerp(RNETX - 30, RNETX + 40, p); if (p < 0.35) pl.frozen = true; else pl.motion = true; }
      else { pl.x = lerp(RNETX + 40, 720, seg(f, RNETX + 40, 470)); pl.motion = true; }
      if (f >= 470) { pl.x = 720; co.mood = "happy"; if (f >= 495) { pl.expr = "heart"; co.expr = "heart"; } }
      bx = pl.x + 20; by = pl.y - 30;
    }
    return inst("Relay", "kelp", 540, actors, update, (c, f) => { relayLane(c, f, RNETX); drawProp(c, "pearl", bx, by, f, { size: 24 }); }, { kelp: 10 });
  }
  function relayTie() { // 8: player and Angler tie; both celebrate, no winner
    const pl = P(100, GY - 20), an = G(ANGLER, 100, GY - 50);
    const actors = [pl, an];
    let bx = 120, by = GY - 50;
    function update(f) {
      reset(actors);
      an.facing = "right";
      let px = 100, ax = 100, py = GY - 20, ay = GY - 50;
      if (f >= 60) {
        const e = easeInOutCubic(seg(f, 60, 440));
        px = lerp(100, 800, e); ax = lerp(100, 800, e); // identical
        pl.motion = an.motion = f < 430; pl.motionDir = an.motionDir = 1;
        if (f < 240) { pl.expr = "sweat"; an.expr = "sweat"; }
      }
      if (f >= 440) {
        px = ax = 800;
        const jump = Math.abs(Math.sin((f - 440) * 0.18)) * 14;
        py = GY - 20 - jump; ay = GY - 50 - jump;
        pl.mood = an.mood = "happy";
        if (f >= 470) { pl.expr = "heart"; an.expr = "heart"; }
      }
      pl.x = px; pl.y = py; an.x = ax; an.y = ay;
      bx = pl.x + 20; by = pl.y - 30;
    }
    return inst("Relay", "kelp", 540, actors, update, (c, f) => { relayLane(c, f, RNETX); drawProp(c, "pearl", bx, by, f, { size: 24 }); }, { kelp: 12 });
  }
  function relayGhostTeam() { // 9: ghosts run legs 1-3, player is final leg; player wins for team
    const pl = P(100, GY - 20);
    const g1 = G(CLOVE, 100, GY - 20), g2 = G(LUMEN, 100, GY - 50), g3 = G(CORAL, 100, GY - 80);
    const actors = [pl, g1, g2, g3];
    let bx = 120, by = GY - 50, holder = 0;
    function update(f) {
      reset(actors);
      // ghosts run in sequence, passing to player at ~360 who finishes
      const legs = [[g1, 60, 180], [g2, 180, 280], [g3, 280, 360]];
      for (const [g, a, b] of legs) {
        g.facing = "right";
        if (f >= a && f < b) { g.x = lerp(100, 480, seg(f, a, b)); g.motion = true; g.motionDir = 1; }
        else if (f >= b) { g.x = 480; g.y = GY - 20 - (g === g2 ? 30 : g === g3 ? 60 : 0); }
        else { g.x = 100; }
      }
      if (f < 360) { pl.x = 120; pl.y = GY - 20; bx = 480; by = GY - 60; }
      else { pl.x = lerp(120, 840, easeOutCubic(seg(f, 360, 500))); pl.motion = true; pl.motionDir = 1; bx = pl.x + 20; by = pl.y - 30; }
      if (f >= 500) { pl.x = 840; pl.mood = "happy"; for (const g of [g1, g2, g3]) { g.mood = "happy"; g.expr = "heart"; } if (f >= 520) pl.expr = "heart"; }
    }
    return inst("Relay", "kelp", 540, actors, update, (c, f) => { relayLane(c, f, RNETX); drawProp(c, "pearl", bx, by, f, { size: 24 }); }, { kelp: 15 });
  }
  function relayStumble() { // 10: player stumbles, drops baton; ghosts cheer; recovers, wins
    const pl = P(100, GY - 20);
    const cheer = [G(CLOVE, 600, GY - 20), G(LUMEN, 660, GY - 44), G(CORAL, 720, GY - 20), G(ANGLER, 780, GY - 44)];
    const actors = [pl].concat(cheer);
    let bx = 120, by = GY - 50;
    function update(f) {
      reset(actors);
      for (const g of cheer) g.facing = "left";
      if (f < 60) pl.x = 100;
      else if (f < 240) { pl.x = lerp(100, 360, seg(f, 60, 240)); pl.motion = true; }
      else if (f < 320) { // stumble + drop
        pl.x = 360; pl.sy = 0.6; pl.sx = 1.25; pl.expr = "sweat"; pl.mood = "sad";
        bx = 380; by = GY - 6;
      } else if (f < 380) { // ghosts cheer encouragement
        for (const g of cheer) { g.expr = "exclaim"; g.mood = "happy"; }
        pl.sy = 0.6; pl.sx = 1.25; bx = 380; by = GY - 6;
        if (f >= 350) { pl.sy = pl.sx = 1; pl.mood = null; by = lerp(GY - 6, GY - 50, seg(f, 350, 380)); }
      } else { pl.x = lerp(360, 820, easeOutCubic(seg(f, 380, 500))); pl.motion = true; bx = pl.x + 20; by = pl.y - 30; }
      if (f >= 500) { pl.x = 820; pl.mood = "happy"; for (const g of cheer) { g.mood = "happy"; g.expr = "heart"; } if (f >= 520) pl.expr = "heart"; }
    }
    return inst("Relay", "kelp", 540, actors, update, (c, f) => { relayLane(c, f, RNETX); drawProp(c, "pearl", bx, by, f, { size: 24 }); }, { kelp: 13 });
  }
  const RELAY_STORIES = [relaySolo, relayCloveAmbush, relayNetEarly, relayAnglerLast, relayDropBaton, relayLumenLight, relayCoralOrder, relayTie, relayGhostTeam, relayStumble];
  function buildRelay(V) { return RELAY_STORIES[V.story](); }
  registerAnimation({ id: 3, title: "Relay Race", scene: "kelp", duration: 540, variants: VARIANTS(), build: buildRelay });

  // ===================================================================
  // SB 4. HIDE-AND-SEEK (seabed) — find the hidden pearl; 10 outcomes
  // ===================================================================
  const SPOTS = [200, 340, 480, 620, 760];
  // walk the search spots 0..target between f0..f1, pausing to check each
  function searchWalk(f, f0, f1, target) {
    const n = target + 1;
    const p = seg(f, f0, f1) * n;
    const idx = Math.min(target, Math.floor(p));
    const within = p - idx;
    const cx = SPOTS[idx];
    const prevX = idx === 0 ? 120 : SPOTS[idx - 1];
    return lerp(prevX, cx, easeInOutCubic(clamp(within / 0.6, 0, 1)));
  }
  function shellsOverlay(ctx, f, spots) { for (const sx of spots) drawProp(ctx, "shell", sx, GY - 4, f, { size: 34 }); }
  function seekShell() { // 1: pearl in a shell; Clove steps out, hands it over; heart
    const pl = P(120, GY - 20), cl = G(CLOVE, 760, GY - 60);
    const actors = [pl, cl];
    const T = 2;
    function update(f) {
      reset(actors);
      cl.facing = "left";
      pl.x = searchWalk(f, 60, 300, T); pl.y = GY - 20;
      cl.x = 760; cl.y = GY - 60; cl.hidden = f < 300;
      if (f >= 250 && f < 300) pl.expr = "lightbulb";
      if (f >= 300) { pl.x = SPOTS[T]; cl.hidden = false; cl.x = lerp(760, SPOTS[T] + 40, seg(f, 300, 340)); cl.y = GY - 30; }
      if (f >= 340) { pl.mood = cl.mood = "happy"; if (f >= 360) { pl.expr = "heart"; cl.expr = "heart"; } }
    }
    function overlay(ctx, f) {
      shellsOverlay(ctx, f, SPOTS);
      if (f >= 280) { const open = seg(f, 280, 320); drawProp(ctx, "pearl", SPOTS[T], GY - 20 - open * 16, f, { size: 30 }); }
    }
    return inst("Hide-and-Seek", "seabed", 540, actors, update, overlay, {});
  }
  function seekChest() { // 2: player finds a chest; Clove reveals pearl from it; surprise
    const pl = P(120, GY - 20), cl = G(CLOVE, 700, GY - 60);
    const actors = [pl, cl];
    const T = 3;
    function update(f) {
      reset(actors);
      cl.facing = "left";
      pl.x = searchWalk(f, 60, 320, T); pl.y = GY - 20;
      cl.x = 700; cl.y = GY - 60; cl.hidden = f < 320;
      if (f >= 320) { pl.x = SPOTS[T]; cl.hidden = false; cl.x = lerp(700, SPOTS[T] - 50, seg(f, 320, 360)); cl.y = GY - 30; cl.expr = "exclaim"; }
      if (f >= 360) { pl.mood = cl.mood = "happy"; pl.expr = "exclaim"; if (f >= 400) { pl.expr = "heart"; cl.expr = "heart"; } }
    }
    function overlay(ctx, f) {
      shellsOverlay(ctx, f, SPOTS.filter((_, i) => i !== T));
      drawProp(ctx, "chest", SPOTS[T], GY - 4, f, { size: 60 });
      if (f >= 340) { const up = seg(f, 340, 390); drawProp(ctx, "pearl", SPOTS[T], GY - 40 - up * 40, f, { size: 30 }); }
    }
    return inst("Hide-and-Seek", "seabed", 540, actors, update, overlay, {});
  }
  function seekOutsmart() { // 3: Angler guards; player fake-out, finds pearl
    const pl = P(120, GY - 20), an = G(ANGLER, 620, GY - 30);
    const actors = [pl, an];
    const T = 3;
    function update(f) {
      reset(actors);
      an.facing = "left"; an.mood = "angry";
      if (f < 160) { pl.x = lerp(120, SPOTS[1], seg(f, 60, 160)); pl.motion = true; an.x = lerp(620, SPOTS[1] + 60, seg(f, 60, 160)); }
      else if (f < 220) { pl.x = SPOTS[1]; an.x = SPOTS[1] + 60; pl.expr = "sweat"; } // standoff / fake-out
      else if (f < 320) { pl.x = lerp(SPOTS[1], SPOTS[T], seg(f, 220, 320)); pl.motion = true; an.x = lerp(SPOTS[1] + 60, SPOTS[T] - 40, seg(f, 220, 320)); an.expr = "exclaim"; }
      else { pl.x = SPOTS[T]; an.x = SPOTS[T] - 40; an.mood = "wide"; if (f >= 360) { pl.expr = "lightbulb"; } }
      if (f >= 400) { pl.mood = "happy"; an.mood = "happy"; if (f >= 430) { pl.expr = "heart"; an.expr = "heart"; } }
    }
    function overlay(ctx, f) {
      shellsOverlay(ctx, f, SPOTS.filter((_, i) => i !== T));
      if (f >= 340) drawProp(ctx, "pearl", SPOTS[T], GY - 24, f, { size: 30 });
    }
    return inst("Hide-and-Seek", "seabed", 540, actors, update, overlay, {});
  }
  function seekSystematic() { // 4: Clove behind rocks; player searches systematically; Clove impressed
    const pl = P(120, GY - 20), cl = G(CLOVE, SPOTS[4], GY - 40);
    const actors = [pl, cl];
    const T = 4;
    function update(f) {
      reset(actors);
      cl.hidden = f < 380; cl.facing = "left"; cl.y = GY - 40;
      pl.x = searchWalk(f, 60, 380, T); // checks every spot
      if (f >= 60 && f < 380) pl.expr = "sweat";
      if (f >= 380) { pl.x = SPOTS[T]; cl.hidden = false; cl.x = SPOTS[T]; cl.y = GY - 30; cl.mood = "wide"; cl.expr = "exclaim"; }
      if (f >= 420) { pl.mood = cl.mood = "happy"; if (f >= 450) { pl.expr = "heart"; cl.expr = "heart"; } }
    }
    function overlay(ctx, f) {
      shellsOverlay(ctx, f, SPOTS.filter((_, i) => i !== T));
      // rock pile where Clove hides
      ctx.fillStyle = "rgba(60,70,90,0.9)";
      ctx.beginPath(); ctx.ellipse(SPOTS[T], GY, 46, 26, 0, Math.PI, 0); ctx.fill();
      if (f >= 400) drawProp(ctx, "pearl", SPOTS[T], GY - 40, f, { size: 28 });
    }
    return inst("Hide-and-Seek", "seabed", 540, actors, update, overlay, {});
  }
  function seekLumenGlow() { // 5: Lumen glows to guide; player follows glow, finds pearl; Lumen smiles
    const pl = P(120, GY - 20), lu = G(LUMEN, 620, GY - 60);
    const actors = [pl, lu];
    const T = 3;
    function update(f) {
      reset(actors);
      lu.facing = "left"; lu.expr = "lightbulb";
      lu.x = SPOTS[T]; lu.y = GY - 60 + Math.sin(f * 0.12) * 8;
      pl.x = searchWalk(f, 60, 320, T);
      if (f >= 320) { pl.x = SPOTS[T]; }
      if (f >= 360) { lu.mood = "happy"; lu.expr = null; pl.mood = "happy"; if (f >= 390) { lu.expr = "heart"; pl.expr = "heart"; } }
    }
    function overlay(ctx, f) {
      shellsOverlay(ctx, f, SPOTS.filter((_, i) => i !== T));
      // glow trail guiding to the spot
      for (let i = 0; i <= T; i++) drawProp(ctx, "glowDot", SPOTS[i], GY - 70, f, { radius: 7, lit: true });
      if (f >= 340) drawProp(ctx, "pearl", SPOTS[T], GY - 24, f, { size: 30 });
    }
    return inst("Hide-and-Seek", "seabed", 540, actors, update, overlay, {});
  }
  function seekCoralTrail() { // 6: Coral marks a trail; player follows, finds pearl; Coral teaches tracking
    const pl = P(120, GY - 20), co = G(CORAL, 300, GY - 60);
    const actors = [pl, co];
    const T = 4;
    function update(f) {
      reset(actors);
      co.facing = "right";
      if (f < 200) { co.x = lerp(300, SPOTS[T] - 60, seg(f, 60, 200)); co.y = GY - 60; co.expr = "lightbulb"; }
      else { co.x = SPOTS[T] - 60; co.y = GY - 60; co.mood = "happy"; }
      pl.x = searchWalk(f, 200, 420, T);
      if (f >= 420) { pl.x = SPOTS[T]; }
      if (f >= 450) { pl.mood = co.mood = "happy"; if (f >= 480) { pl.expr = "heart"; co.expr = "heart"; } }
    }
    function overlay(ctx, f) {
      shellsOverlay(ctx, f, SPOTS.filter((_, i) => i !== T));
      // marked trail of dots leading to the pearl
      const prog = seg(f, 200, 420);
      for (let i = 0; i <= T; i++) { if (i / T <= prog + 0.15) drawProp(ctx, "glowDot", SPOTS[i], GY - 12, f, { radius: 6, lit: true }); }
      if (f >= 440) drawProp(ctx, "pearl", SPOTS[T], GY - 24, f, { size: 30 });
    }
    return inst("Hide-and-Seek", "seabed", 540, actors, update, overlay, {});
  }
  function seekReturns() { // 7: player finds pearl but Clove is crying (lost it); player returns it
    const pl = P(120, GY - 20), cl = G(CLOVE, 760, GY - 30);
    const actors = [pl, cl];
    const T = 2;
    function update(f) {
      reset(actors);
      cl.facing = "left";
      pl.x = searchWalk(f, 60, 260, T);
      if (f >= 260) pl.x = SPOTS[T];
      // Clove crying nearby (found nothing / lost it)
      cl.x = 760; cl.y = GY - 30; cl.mood = "sad"; cl.expr = "sweat";
      if (f >= 300) { // player carries pearl back to Clove
        pl.x = lerp(SPOTS[T], 720, seg(f, 300, 360));
        if (f >= 360) { cl.mood = "happy"; cl.expr = null; pl.mood = "happy"; }
      }
      if (f >= 400) { pl.expr = "heart"; cl.expr = "heart"; }
    }
    function overlay(ctx, f) {
      shellsOverlay(ctx, f, SPOTS.filter((_, i) => i !== T));
      if (f >= 240) {
        const carry = seg(f, 300, 360);
        const px = f < 300 ? SPOTS[T] : lerp(SPOTS[T], 730, carry);
        drawProp(ctx, "pearl", px, GY - 40, f, { size: 28 });
      }
    }
    return inst("Hide-and-Seek", "seabed", 540, actors, update, overlay, {});
  }
  function seekTaught() { // 8: player doesn't find; Clove reveals + teaches; rematch finds
    const pl = P(120, GY - 20), cl = G(CLOVE, 700, GY - 60);
    const actors = [pl, cl];
    const T = 4;
    function update(f) {
      reset(actors);
      cl.facing = "left";
      pl.x = 120; pl.y = GY - 20;
      cl.x = 700; cl.y = GY - 60; cl.hidden = true;
      if (f < 300) { pl.x = searchWalk(f, 60, 300, 4); pl.expr = "sweat"; } // searches all, finds nothing
      else if (f < 380) { pl.x = SPOTS[4]; pl.expr = "sweat"; pl.mood = "sad"; cl.hidden = false; cl.x = lerp(700, SPOTS[4] - 50, seg(f, 300, 340)); cl.y = GY - 40; cl.expr = "lightbulb"; cl.mood = "happy"; }
      else { // rematch — straight to the spot
        pl.x = SPOTS[4]; cl.x = SPOTS[4] - 50; cl.y = GY - 40;
        if (f >= 420) { pl.mood = cl.mood = "happy"; if (f >= 450) { pl.expr = "heart"; cl.expr = "heart"; } }
      }
    }
    function overlay(ctx, f) {
      shellsOverlay(ctx, f, SPOTS.filter((_, i) => i !== T));
      if (f >= 400) drawProp(ctx, "pearl", SPOTS[T], GY - 24, f, { size: 30 });
    }
    return inst("Hide-and-Seek", "seabed", 540, actors, update, overlay, {});
  }
  function seekKelp() { // 9: pearl is in the kelp; player searches patiently; Clove respects
    const pl = P(120, GY - 20), cl = G(CLOVE, 60, GY - 60);
    const actors = [pl, cl];
    const PX = 620;
    function update(f) {
      reset(actors);
      cl.facing = "right"; cl.x = 80; cl.y = GY - 60 + Math.sin(f * 0.1) * 6;
      // slow patient search through the kelp
      pl.x = lerp(120, PX, easeInOutCubic(seg(f, 60, 420)));
      pl.motion = f < 410; pl.motionN = 1;
      if (f >= 120 && f < 420) pl.expr = "sweat";
      if (f >= 420) { pl.x = PX; pl.expr = "lightbulb"; }
      if (f >= 450) { pl.mood = cl.mood = "happy"; if (f >= 480) { pl.expr = "heart"; cl.expr = "heart"; } }
    }
    function overlay(ctx, f) {
      // kelp strands to search through
      ctx.strokeStyle = "rgba(46,139,87,0.8)"; ctx.lineCap = "round";
      for (let i = 0; i < 7; i++) {
        const kx = 200 + i * 70, sway = Math.sin(f * 0.03 + i) * 10;
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(kx, GY); ctx.quadraticCurveTo(kx + sway * 0.5, GY - 70, kx + sway, GY - 130); ctx.stroke();
      }
      if (f >= 430) drawProp(ctx, "pearl", PX, GY - 60, f, { size: 28 });
    }
    return inst("Hide-and-Seek", "seabed", 540, actors, update, overlay, { kelp: 6 });
  }
  function seekTogether() { // 10: player and Clove search together; team finds; no solo credit
    const pl = P(120, GY - 20), cl = G(CLOVE, 120, GY - 50);
    const actors = [pl, cl];
    const T = 3;
    function update(f) {
      reset(actors);
      cl.facing = "right";
      const x = searchWalk(f, 60, 340, T);
      pl.x = x; cl.x = x - 30; cl.y = GY - 50 + Math.sin(f * 0.15) * 6; // side by side
      if (f >= 340) { pl.x = SPOTS[T]; cl.x = SPOTS[T] - 30; cl.y = GY - 40; }
      if (f >= 380) { pl.mood = cl.mood = "happy"; }
      if (f >= 410) { pl.expr = "heart"; cl.expr = "heart"; } // shared credit
    }
    function overlay(ctx, f) {
      shellsOverlay(ctx, f, SPOTS.filter((_, i) => i !== T));
      if (f >= 360) drawProp(ctx, "pearl", SPOTS[T], GY - 24, f, { size: 30 });
    }
    return inst("Hide-and-Seek", "seabed", 540, actors, update, overlay, {});
  }
  const SEEK_STORIES = [seekShell, seekChest, seekOutsmart, seekSystematic, seekLumenGlow, seekCoralTrail, seekReturns, seekTaught, seekKelp, seekTogether];
  function buildSeek(V) { return SEEK_STORIES[V.story](); }
  registerAnimation({ id: 4, title: "Hide-and-Seek", scene: "seabed", duration: 540, variants: VARIANTS(), build: buildSeek });

  // ===================================================================
  // SB 5. BUBBLE-POP RESCUE (bubblekelp) — free Lumen from a bubble cage
  // ===================================================================
  const POP_N = 6, POP_CX = 560, POP_CY = GY - 130, POP_R = 84;
  function bubbleXY(i) {
    const a = Math.PI / 2 + (i / POP_N) * Math.PI * 2;
    return [POP_CX + Math.cos(a) * POP_R, POP_CY + Math.sin(a) * POP_R * 0.85];
  }
  function popCount(f, f0, f1, n) {
    if (n == null) n = POP_N;
    return Math.min(n, Math.floor(seg(f, f0, f1) * n));
  }
  function popFlashAt(f0, f1, n) {
    if (n == null) n = POP_N;
    return function (i) { return f0 + ((i + 1) / n) * (f1 - f0); };
  }
  function drawBubbleCage(ctx, f, popped, flashFn, alpha) {
    for (let i = 0; i < POP_N; i++) {
      const [bx, by] = bubbleXY(i);
      if (popped <= i) {
        ctx.save();
        ctx.globalAlpha = alpha == null ? 1 : alpha;
        ctx.strokeStyle = "rgba(160,220,255,0.85)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, by, 16, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(160,220,255,0.12)";
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,0.65)";
        ctx.beginPath();
        ctx.arc(bx - 5, by - 6, 5, Math.PI * 0.85, Math.PI * 1.55);
        ctx.stroke();
        ctx.restore();
      }
      if (flashFn) {
        const dt = f - flashFn(i);
        if (dt >= 0 && dt < 18) drawDustPuff(ctx, bx, by, dt / 18, "#bfe6ff");
      }
    }
  }
  function cagedLumen(lu, f, popped, freedAt) {
    if (f < freedAt) {
      lu.x = POP_CX;
      lu.y = POP_CY + Math.sin(f * 0.08) * 6;
      lu.mood = popped < 3 ? "wide" : null;
      lu.expr = popped < POP_N ? "sweat" : null;
      lu.facing = "left";
    } else {
      const d = seg(f, freedAt, freedAt + 70);
      lu.x = lerp(POP_CX, POP_CX + 95, easeOutCubic(d));
      lu.y = lerp(POP_CY, GY - 24, easeOutCubic(d)) + (d >= 1 ? Math.sin(f * 0.1) * 3 : 0);
      lu.mood = "happy";
      lu.expr = f >= freedAt + 80 ? "heart" : null;
      lu.facing = "left";
    }
  }
  function popperPlayer(pl, f, f0, f1, popped) {
    if (f < 60) {
      pl.x = lerp(120, 400, easeOutCubic(seg(f, 8, 60)));
      pl.y = GY - 20;
      pl.motion = f >= 8 && f < 60;
      pl.facing = "right";
      return;
    }
    const idx = Math.min(popped, POP_N - 1);
    const tx = bubbleXY(idx)[0];
    pl.x = popped >= POP_N ? lerp(tx - 44, 320, seg(f, f1, f1 + 60)) : tx - 44;
    pl.y = GY - 20 - Math.abs(Math.sin((f - f0) * 0.16)) * 12;
    pl.motion = popped < POP_N;
    pl.facing = "right";
    if (popped < POP_N) {
      const nextT = popFlashAt(f0, f1, POP_N)(popped);
      if (f >= nextT - 6 && f < nextT) { pl.sy = 0.82; pl.sx = 1.12; }
    }
  }
  function freedGlow(ctx, f, lu, freedAt) {
    if (f >= freedAt) {
      drawProp(ctx, "glowDot", lu.x, lu.y, f, { radius: 20 + seg(f, freedAt, freedAt + 60) * 18, lit: true });
    }
  }

  function bubbleFairWin() { // 1: fair pop-by-pop rescue, thanks, heart
    const pl = P(120, GY - 20), lu = G(LUMEN, POP_CX, POP_CY);
    const actors = [pl, lu];
    function update(f) {
      reset(actors);
      const popped = popCount(f, 90, 300);
      popperPlayer(pl, f, 90, 300, popped);
      cagedLumen(lu, f, popped, 300);
      if (f >= 420) { pl.mood = "happy"; if (f >= 480) pl.expr = "heart"; }
    }
    return inst("Bubble-Pop Rescue", "bubblekelp", 540, actors, update, (c, f) => {
      const popped = popCount(f, 90, 300);
      drawBubbleCage(c, f, popped, popFlashAt(90, 300, POP_N));
      freedGlow(c, f, lu, 300);
    });
  }

  function bubbleBlame() { // 2: Angler set the trap; glare; Angler admits fault
    const pl = P(120, GY - 20), lu = G(LUMEN, POP_CX, POP_CY), an = G(ANGLER, 760, GY - 20);
    an.facing = "left";
    const actors = [pl, lu, an];
    function update(f) {
      reset(actors);
      an.facing = "left";
      an.x = 760; an.y = GY - 20; an.mood = null; an.expr = null;
      const popped = popCount(f, 80, 280);
      if (f < 340) {
        popperPlayer(pl, f, 80, 280, popped);
        cagedLumen(lu, f, popped, 280);
      } else { // freed — Lumen swims over to confront Angler
        const ap = seg(f, 340, 400);
        lu.x = lerp(POP_CX + 95, an.x - 70, easeInOutCubic(ap));
        lu.y = GY - 24 + Math.sin(f * 0.1) * 3;
        lu.mood = "happy"; lu.facing = "right";
        lu.expr = f >= 400 ? "exclaim" : null;
        pl.x = lerp(320, an.x - 150, easeInOutCubic(ap));
        pl.y = GY - 20 + Math.sin(f * 0.1) * 3;
        pl.facing = "right";
        pl.mood = "angry"; pl.expr = f >= 400 ? "anger" : null;
        if (f >= 400 && f < 460) { an.expr = "sweat"; an.mood = "sad"; an.sy = 1 - Math.sin((f - 400) * 0.15) * 0.06; }
        else if (f >= 460 && f < 500) { an.expr = "lightbulb"; an.mood = "sad"; an.sy = 1 + Math.sin((f - 460) * 0.3) * 0.05; } // admits
        else if (f >= 500) { an.mood = "happy"; an.expr = f >= 520 ? "heart" : null; lu.expr = "heart"; pl.expr = "heart"; }
      }
    }
    return inst("Bubble-Pop Rescue", "bubblekelp", 540, actors, update, (c, f) => {
      drawBubbleCage(c, f, popCount(f, 80, 280), popFlashAt(80, 280, POP_N));
      if (f >= 280) freedGlow(c, f, lu, 280);
    });
  }

  function bubbleAccident() { // 3: Clove accidentally trapped Lumen; helps free; forgiven
    const pl = P(120, GY - 20), lu = G(LUMEN, POP_CX, POP_CY), cl = G(CLOVE, 300, GY - 20);
    cl.facing = "right";
    const actors = [pl, lu, cl];
    function update(f) {
      reset(actors);
      const popped = popCount(f, 100, 300);
      popperPlayer(pl, f, 100, 300, popped);
      cagedLumen(lu, f, popped, 300);
      if (f >= 300 && f < 440) lu.expr = null; // Lumen waits quietly while Clove feels bad
      // Clove: shy, bumps the cage early, then helps (odd bubbles)
      cl.facing = "right";
      if (f < 100) {
        cl.x = lerp(240, 430, easeOutCubic(seg(f, 20, 100)));
        cl.y = GY - 20;
        cl.expr = f >= 60 ? "exclaim" : null; // realizes what it did
        cl.mood = f >= 60 ? "wide" : null;
      } else if (f < 300) {
        const tx = bubbleXY(Math.min(popped, POP_N - 1))[0];
        cl.x = tx + 46;
        cl.y = GY - 20 - Math.abs(Math.sin((f - 100) * 0.16 + 1.6)) * 10;
        cl.motion = popped < POP_N;
        cl.expr = null; cl.mood = null;
      } else { // freed — Clove feels bad
        cl.x = lerp(bubbleXY(POP_N - 1)[0] + 46, 640, seg(f, 300, 330));
        cl.y = GY - 20;
        cl.mood = "sad"; cl.expr = f < 440 ? "sweat" : null;
        cl.facing = "left";
        if (f >= 440) { // Lumen forgives
          const ap = seg(f, 440, 490);
          lu.x = lerp(POP_CX + 95, cl.x - 60, easeInOutCubic(ap));
          lu.y = GY - 24 + Math.sin(f * 0.1) * 3;
          lu.mood = "happy"; lu.facing = "right"; lu.expr = "heart";
          if (f >= 490) { cl.mood = "happy"; cl.expr = "heart"; }
        }
      }
      if (f >= 500) { pl.mood = "happy"; pl.expr = "heart"; }
    }
    return inst("Bubble-Pop Rescue", "bubblekelp", 540, actors, update, (c, f) => {
      drawBubbleCage(c, f, popCount(f, 100, 300), popFlashAt(100, 300, POP_N));
      if (f >= 300) freedGlow(c, f, lu, 300);
    });
  }

  function bubbleOrder() { // 4: Coral teaches the pop order; efficient rescue
    const pl = P(120, GY - 20), lu = G(LUMEN, POP_CX, POP_CY), co = G(CORAL, 720, GY - 20);
    co.facing = "left";
    const actors = [pl, lu, co];
    function update(f) {
      reset(actors);
      co.facing = "left";
      co.x = 720; co.y = GY - 20;
      co.expr = f >= 40 && f < 110 ? "lightbulb" : null; // teaching
      co.mood = null;
      if (f >= 320) { co.sy = 1 + Math.sin((f - 320) * 0.2) * 0.05; if (f >= 400) co.expr = "heart"; }
      const popped = popCount(f, 80, 260);
      popperPlayer(pl, f, 80, 260, popped);
      cagedLumen(lu, f, popped, 260);
      if (f >= 380) { pl.mood = "happy"; pl.expr = f >= 440 ? "heart" : "exclaim"; }
    }
    return inst("Bubble-Pop Rescue", "bubblekelp", 540, actors, update, (c, f) => {
      const popped = popCount(f, 80, 260);
      drawBubbleCage(c, f, popped, popFlashAt(80, 260, POP_N));
      // Coral's order hint: glow on the next bubble to pop
      if (f >= 60 && f < 260 && popped < POP_N) {
        const [nx, ny] = bubbleXY(popped);
        if (Math.sin(f * 0.25) > -0.2) drawProp(c, "glowDot", nx, ny - 26, f, { radius: 7, lit: true });
      }
      if (f >= 260) freedGlow(c, f, lu, 260);
    });
  }

  function bubbleGlowGuide() { // 5: Lumen's glow lights the way through the bubbles
    const pl = P(120, GY - 20), lu = G(LUMEN, POP_CX, POP_CY);
    const actors = [pl, lu];
    function update(f) {
      reset(actors);
      const popped = popCount(f, 90, 300);
      popperPlayer(pl, f, 90, 300, popped);
      cagedLumen(lu, f, popped, 300);
      if (f < 300) { lu.expr = null; lu.mood = null; } // calm, guiding instead of scared
      if (f >= 360) { lu.mood = "happy"; lu.expr = "heart"; pl.mood = "happy"; }
      if (f >= 460) pl.expr = "heart";
    }
    return inst("Bubble-Pop Rescue", "bubblekelp", 540, actors, update, (c, f) => {
      const popped = popCount(f, 90, 300);
      drawBubbleCage(c, f, popped, popFlashAt(90, 300, POP_N));
      // Lumen's guiding glow: steady halo + hint on the next bubble
      drawProp(c, "glowDot", lu.x, lu.y, f, { radius: 24 + Math.sin(f * 0.12) * 4, lit: true });
      if (f >= 60 && f < 300 && popped < POP_N) {
        const [nx, ny] = bubbleXY(popped);
        drawProp(c, "glowDot", nx, ny, f, { radius: 8, lit: true });
      }
    });
  }

  function bubbleWrongOrder() { // 6: wrong order -> cage refills -> learns pattern -> frees
    const pl = P(120, GY - 20), lu = G(LUMEN, POP_CX, POP_CY);
    const actors = [pl, lu];
    function poppedAt(f) {
      if (f < 240) return popCount(f, 80, 220, 3); // wrong pops
      if (f < 270) return 3 - Math.floor(seg(f, 240, 270) * 3); // refill
      return popCount(f, 300, 470, POP_N); // learned order
    }
    function update(f) {
      reset(actors);
      const popped = poppedAt(f);
      if (f < 60) {
        pl.x = lerp(120, 420, easeOutCubic(seg(f, 8, 60)));
        pl.y = GY - 20; pl.motion = f >= 8 && f < 60; pl.facing = "right";
      } else {
        const idx = Math.min(popped, POP_N - 1);
        const tx = bubbleXY(idx)[0];
        pl.x = popped >= POP_N ? lerp(tx - 44, 330, seg(f, 470, 520)) : tx - 44;
        pl.y = GY - 20 - Math.abs(Math.sin((f - 80) * 0.16)) * 12;
        pl.motion = popped < POP_N;
        pl.facing = "right";
        if (f >= 220 && f < 290) { pl.expr = "sweat"; pl.mood = "wide"; } // refill shock
        else if (f >= 290 && f < 330) pl.expr = "lightbulb"; // learns the pattern
        else pl.expr = null;
      }
      cagedLumen(lu, f, popped, 470);
      if (f >= 220 && f < 300) lu.mood = "wide";
      if (f >= 500) { pl.mood = "happy"; pl.expr = "heart"; }
    }
    return inst("Bubble-Pop Rescue", "bubblekelp", 540, actors, update, (c, f) => {
      const popped = poppedAt(f);
      const wobble = f >= 200 && f < 270 ? Math.sin(f * 0.6) * 4 : 0;
      let flashFn;
      if (f < 240) flashFn = popFlashAt(80, 220, 3);
      else if (f < 300) flashFn = function (i) { return i < 3 ? 240 + i * 8 : -999; }; // refill pops back in
      else flashFn = popFlashAt(300, 470, POP_N);
      c.save(); c.translate(wobble, 0);
      drawBubbleCage(c, f, popped, flashFn);
      c.restore();
      if (f >= 300 && popped < POP_N) { // learned-order hint glows
        const [nx, ny] = bubbleXY(popped);
        if (Math.sin(f * 0.25) > -0.2) drawProp(c, "glowDot", nx, ny - 26, f, { radius: 7, lit: true });
      }
      if (f >= 470) freedGlow(c, f, lu, 470);
    });
  }

  function bubbleTeam() { // 7: ghosts help — Coral points, Angler rams bubbles
    const pl = P(120, GY - 20), lu = G(LUMEN, POP_CX, POP_CY),
      co = G(CORAL, 680, GY - 20), an = G(ANGLER, 800, GY - 20);
    co.facing = "left"; an.facing = "left";
    const actors = [pl, lu, co, an];
    const anPops = [1, 3, 5]; // Angler rams these bubble indices
    function update(f) {
      reset(actors);
      co.facing = "left"; an.facing = "left";
      co.x = 680; co.y = GY - 20;
      co.expr = f >= 40 && f < 120 ? "lightbulb" : null;
      const popped = popCount(f, 100, 280);
      // Angler: idle right, charges to ram bubbles 1/3/5
      an.x = 800; an.y = GY - 20; an.expr = null; an.mood = null;
      for (let k = 0; k < anPops.length; k++) {
        const t = popFlashAt(100, 280, POP_N)(anPops[k]);
        const bx = bubbleXY(anPops[k])[0] + 70;
        if (f >= t - 40 && f < t) {
          an.x = lerp(800, bx, easeInCubic(seg(f, t - 40, t)));
          an.motion = true; an.expr = "anger"; an.sy = 1 + Math.sin(f * 0.4) * 0.05;
        } else if (f >= t && f < t + 20) {
          an.x = lerp(bx, 800, easeInOutCubic(seg(f, t, t + 20)));
          an.motion = true;
        }
      }
      if (f >= 340) { an.mood = "happy"; an.expr = f >= 420 ? "heart" : null; an.x = lerp(an.x, 640, seg(f, 340, 420)); co.expr = "heart"; }
      popperPlayer(pl, f, 100, 280, popped);
      cagedLumen(lu, f, popped, 280);
      if (f >= 460) { pl.mood = "happy"; pl.expr = "heart"; lu.expr = "heart"; }
    }
    return inst("Bubble-Pop Rescue", "bubblekelp", 540, actors, update, (c, f) => {
      drawBubbleCage(c, f, popCount(f, 100, 280), popFlashAt(100, 280, POP_N));
      if (f >= 280) freedGlow(c, f, lu, 280);
    });
  }

  function bubbleLastOne() { // 8: last bubble won't pop — Lumen pops it from inside
    const pl = P(120, GY - 20), lu = G(LUMEN, POP_CX, POP_CY);
    const actors = [pl, lu];
    const LAST = POP_N - 1;
    function update(f) {
      reset(actors);
      const popped = popCount(f, 90, 280, LAST); // 5 of 6 pop; last stays
      const [lx, ly] = bubbleXY(LAST);
      if (f < 300) {
        popperPlayer(pl, f, 90, 280, popped);
        cagedLumen(lu, f, popped, 99999); // never "freed" by popping
      } else if (f < 420) { // player keeps poking the stubborn bubble
        pl.x = lx - 44;
        pl.y = GY - 20 - Math.abs(Math.sin((f - 300) * 0.25)) * 16;
        pl.motion = true; pl.facing = "right";
        pl.expr = f >= 340 ? "sweat" : null;
        lu.x = POP_CX; lu.y = POP_CY + Math.sin(f * 0.08) * 6;
        lu.mood = "wide"; lu.expr = null; lu.facing = "right"; // watches the player try
      } else { // Lumen pops it from inside
        const dt = f - 420;
        lu.x = POP_CX; lu.y = POP_CY;
        lu.sy = 1 + Math.max(0, 0.25 - dt * 0.01); lu.sx = 1 + Math.max(0, 0.25 - dt * 0.01);
        lu.expr = "exclaim"; lu.mood = "wide"; lu.facing = "left";
        pl.x = lx - 60 - seg(f, 420, 450) * 20; pl.y = GY - 20;
        pl.expr = "exclaim"; pl.mood = "wide"; pl.facing = "right";
        if (f >= 450) { // freed together — surprise turns to joy
          const d = seg(f, 450, 510);
          lu.x = lerp(POP_CX, POP_CX + 95, easeOutCubic(d));
          lu.y = lerp(POP_CY, GY - 24, easeOutCubic(d));
          lu.sy = 1; lu.sx = 1; lu.mood = "happy"; lu.expr = f >= 490 ? "heart" : null;
          pl.x = lerp(lx - 80, 340, easeOutCubic(d)); pl.y = GY - 20;
          pl.mood = "happy"; pl.expr = f >= 490 ? "heart" : null;
        }
      }
    }
    return inst("Bubble-Pop Rescue", "bubblekelp", 540, actors, update, (c, f) => {
      const popped = popCount(f, 90, 280, LAST);
      drawBubbleCage(c, f, popped, popFlashAt(90, 280, LAST));
      if (f >= 420 && f < 440) drawDustPuff(c, bubbleXY(LAST)[0], bubbleXY(LAST)[1], (f - 420) / 20, "#bfe6ff");
      if (f >= 450) freedGlow(c, f, lu, 450);
    });
  }

  function bubbleSlippery() { // 9: slippery bubbles — slides twice, learns grip
    const pl = P(120, GY - 20), lu = G(LUMEN, POP_CX, POP_CY);
    const actors = [pl, lu];
    function update(f) {
      reset(actors);
      if (f < 60) {
        pl.x = lerp(120, 430, easeOutCubic(seg(f, 8, 60)));
        pl.y = GY - 20; pl.motion = f >= 8 && f < 60; pl.facing = "right";
      } else if (f < 100) { // first approach
        pl.x = lerp(430, 500, seg(f, 60, 100)); pl.y = GY - 20; pl.facing = "right"; pl.motion = true;
      } else if (f < 140) { // SLIP 1 — slides past
        const s = seg(f, 100, 140);
        pl.x = lerp(500, 660, easeOutCubic(s));
        pl.y = GY - 16; pl.sy = 0.75; pl.sx = 1.2;
        pl.expr = "sweat"; pl.motion = s < 1;
      } else if (f < 175) { // scramble back
        pl.x = lerp(660, 480, easeInOutCubic(seg(f, 140, 175)));
        pl.y = GY - 20; pl.expr = null;
      } else if (f < 215) { // SLIP 2
        const s = seg(f, 175, 215);
        pl.x = lerp(480, 640, easeOutCubic(s));
        pl.y = GY - 16; pl.sy = 0.75; pl.sx = 1.2;
        pl.expr = "sweat"; pl.motion = s < 1;
      } else if (f < 250) { // learns grip
        pl.x = lerp(640, 500, easeInOutCubic(seg(f, 215, 250)));
        pl.y = GY - 20; pl.expr = "lightbulb"; pl.mood = null;
      } else { // careful pops
        const popped = popCount(f, 250, 400);
        const idx = Math.min(popped, POP_N - 1);
        const tx = bubbleXY(idx)[0];
        pl.x = popped >= POP_N ? lerp(tx - 44, 340, seg(f, 400, 450)) : tx - 44;
        pl.y = GY - 20 - Math.abs(Math.sin((f - 250) * 0.1)) * 8; // slow, deliberate
        pl.motion = popped < POP_N; pl.facing = "right";
        pl.expr = null;
      }
      const popped = f < 250 ? 0 : popCount(f, 250, 400);
      cagedLumen(lu, f, popped, 400);
      if (f >= 440) { pl.mood = "happy"; pl.expr = f >= 480 ? "heart" : "exclaim"; }
    }
    return inst("Bubble-Pop Rescue", "bubblekelp", 540, actors, update, (c, f) => {
      const popped = f < 250 ? 0 : popCount(f, 250, 400);
      drawBubbleCage(c, f, popped, f >= 250 ? popFlashAt(250, 400, POP_N) : null);
      if (f >= 400) freedGlow(c, f, lu, 400);
    });
  }

  function bubbleSync() { // 10: pop in sync with Lumen — cage dissolves, no solo credit
    const pl = P(120, GY - 20), lu = G(LUMEN, POP_CX, POP_CY);
    const actors = [pl, lu];
    const SYNC0 = 100, STEP = 36;
    function syncPopped(f) { return f < SYNC0 ? 0 : Math.min(POP_N, Math.floor((f - SYNC0) / STEP) + 1); }
    function syncFlashAt(i) { return SYNC0 + i * STEP; }
    function update(f) {
      reset(actors);
      const popped = syncPopped(f);
      if (f < 60) {
        pl.x = lerp(120, 420, easeOutCubic(seg(f, 8, 60)));
        pl.y = GY - 20; pl.motion = f >= 8 && f < 60; pl.facing = "right";
      } else {
        const idx = Math.min(popped, POP_N - 1);
        const tx = bubbleXY(idx)[0];
        pl.x = popped >= POP_N ? lerp(tx - 44, 400, seg(f, 316, 370)) : tx - 44;
        pl.y = GY - 20 - Math.abs(Math.cos((f - SYNC0) * (Math.PI / STEP))) * 12; // hop peaks land on pops
        pl.motion = popped < POP_N;
        pl.facing = "right";
      }
      // Lumen pulses on the same rhythm; each pulse pops a bubble from inside
      lu.x = POP_CX;
      lu.y = POP_CY + Math.sin(f * 0.08) * 6;
      const pulse = popped < POP_N ? 1 + Math.abs(Math.cos((f - SYNC0) * (Math.PI / STEP))) * 0.1 : 1;
      lu.sy = pulse; lu.sx = pulse;
      lu.mood = popped < 3 ? "wide" : null;
      lu.expr = f >= SYNC0 && popped < POP_N ? null : (f < SYNC0 ? "sweat" : null);
      lu.facing = "left";
      if (f >= 316) { // freed — cage dissolved, celebrate together
        const d = seg(f, 316, 380);
        lu.x = lerp(POP_CX, 430, easeOutCubic(d));
        lu.y = lerp(POP_CY, GY - 24, easeOutCubic(d));
        lu.sy = 1; lu.sx = 1; lu.mood = "happy";
        lu.expr = f >= 400 ? "heart" : null;
        if (f >= 420 && f < 480) { // bow to each other — no solo credit
          const bow = Math.sin((f - 420) * 0.12);
          pl.sy = 1 - Math.max(0, bow) * 0.15;
          lu.sy = 1 - Math.max(0, -bow) * 0.15;
        } else { pl.sy = 1; lu.sy = 1; }
        if (f >= 480) { pl.mood = "happy"; pl.expr = "heart"; }
      }
    }
    return inst("Bubble-Pop Rescue", "bubblekelp", 540, actors, update, (c, f) => {
      const popped = syncPopped(f);
      drawBubbleCage(c, f, popped, syncFlashAt);
      if (f >= 316) { // dissolving cage ring
        const a = 1 - seg(f, 316, 356);
        if (a > 0) {
          c.save(); c.globalAlpha = a * 0.7;
          c.strokeStyle = "rgba(160,220,255,0.8)"; c.setLineDash([6, 8]);
          c.beginPath(); c.arc(POP_CX, POP_CY, POP_R + 12, 0, Math.PI * 2); c.stroke();
          c.setLineDash([]); c.restore();
        }
        drawProp(c, "glowDot", lu.x, lu.y, f, { radius: 22 + seg(f, 316, 380) * 16, lit: true });
      }
    });
  }

  const BUBBLE_STORIES = [bubbleFairWin, bubbleBlame, bubbleAccident, bubbleOrder, bubbleGlowGuide, bubbleWrongOrder, bubbleTeam, bubbleLastOne, bubbleSlippery, bubbleSync];
  function buildBubble(V) { return BUBBLE_STORIES[V.story](); }
  registerAnimation({ id: 5, title: "Bubble-Pop Rescue", scene: "bubblekelp", duration: 540, variants: VARIANTS(), build: buildBubble });

  // ===================================================================
  // SB 6. TUG-OF-WAR (fishing) — pull fairly vs Angler; 10 outcomes
  // ===================================================================
  const TUG_Y = GY - 20;
  function tugSwing(f, amp) { return Math.sin(f * 0.11) * amp; }
  function tugRopeOverlay(c, f, pl, an, sag, vibrate, gapAt) {
    const y = TUG_Y - 12;
    if (gapAt == null) {
      drawProp(c, "rope", pl.x + 18, y, f, { x2: an.x - 18, y2: y, sag: sag, vibrate: vibrate });
    } else {
      drawProp(c, "rope", pl.x + 18, y, f, { x2: gapAt - 16, y2: y + 8, sag: 30, vibrate: 0 });
      drawProp(c, "rope", gapAt + 16, y + 8, f, { x2: an.x - 18, y2: y, sag: 30, vibrate: 0 });
    }
  }
  function tugRod(c, f) { drawProp(c, "fishingRod", 866, GY - 6, f, { size: 26 }); }

  function tugFairWin() { // 1: player + Clove win; Angler admits defeat
    const pl = P(410, TUG_Y), an = G(ANGLER, 550, TUG_Y), cl = G(CLOVE, 240, TUG_Y);
    an.facing = "left"; cl.facing = "right";
    const actors = [pl, an, cl];
    function update(f) {
      reset(actors);
      an.facing = "left"; cl.facing = "right";
      let kx = 480;
      if (f < 60) kx = 480 + seg(f, 0, 60) * 26;
      else if (f < 240) kx = 480 + tugSwing(f, 16);
      else if (f < 330) kx = 502 + tugSwing(f, 10);
      else if (f < 440) kx = 502 - seg(f, 330, 440) * 90 + tugSwing(f, 8);
      else kx = 412;
      pl.x = kx - 70; an.x = kx + 70;
      pl.y = TUG_Y; an.y = TUG_Y;
      const strain = f < 440 ? 1 : 0;
      pl.sy = 1 - Math.abs(Math.sin(f * 0.2)) * 0.07 * strain;
      pl.sx = 1 + Math.abs(Math.sin(f * 0.2)) * 0.05 * strain;
      an.sy = 1 - Math.abs(Math.sin(f * 0.2 + 1)) * 0.07 * strain;
      an.sx = 1 + Math.abs(Math.sin(f * 0.2 + 1)) * 0.05 * strain;
      pl.expr = f >= 240 && f < 440 ? "sweat" : null;
      an.expr = f >= 60 && f < 420 ? "anger" : (f >= 420 && f < 460 ? "sweat" : (f >= 460 && f < 490 ? "lightbulb" : (f >= 490 ? "heart" : null)));
      // Clove runs in and joins the player's side
      if (f < 330) {
        cl.x = 240; cl.y = TUG_Y; cl.motion = f >= 280; cl.expr = "lightbulb";
      } else {
        cl.x = lerp(240, pl.x - 46, seg(f, 330, 360));
        cl.y = TUG_Y; cl.motion = f < 360;
        cl.sy = 1 - Math.abs(Math.sin(f * 0.2 + 2)) * 0.06 * strain;
        cl.expr = f >= 360 && f < 440 ? "sweat" : null;
      }
      if (f >= 420 && f < 460) { an.sy = 0.72; an.sx = 1.2; an.mood = "sad"; }
      if (f >= 460) { an.sy = 1; an.sx = 1; an.mood = "happy"; }
      if (f >= 490) { pl.mood = "happy"; pl.expr = "heart"; cl.mood = "happy"; cl.expr = "heart"; }
    }
    return inst("Tug-of-War", "fishing", 540, actors, update, (c, f) => {
      tugRopeOverlay(c, f, pl, an, f < 440 ? 8 : 26, f >= 60 && f < 440 ? 3 : 0);
      tugRod(c, f);
    });
  }

  function tugAnglerWins() { // 2: Angler wins; shows mercy, lets go; mutual respect
    const pl = P(410, TUG_Y), an = G(ANGLER, 550, TUG_Y);
    an.facing = "left";
    const actors = [pl, an];
    function update(f) {
      reset(actors);
      an.facing = "left";
      let kx = 480;
      if (f < 60) kx = 480 + seg(f, 0, 60) * 20;
      else if (f < 240) kx = 486 + tugSwing(f, 14);
      else if (f < 380) kx = 500 + seg(f, 240, 360) * 110;
      else kx = 610;
      pl.x = kx - 70; an.x = kx + 70;
      pl.y = TUG_Y; an.y = TUG_Y;
      const strain = f < 380 ? 1 : 0;
      pl.sy = 1 - Math.abs(Math.sin(f * 0.2)) * 0.08 * strain;
      pl.sx = 1 + Math.abs(Math.sin(f * 0.2)) * 0.05 * strain;
      an.sy = 1; an.sx = 1;
      pl.expr = f < 360 ? "sweat" : null;
      an.expr = f < 360 ? "anger" : null;
      if (f >= 360 && f < 380) { pl.sy = 0.7; pl.sx = 1.25; pl.mood = "wide"; } // pulled off balance
      if (f >= 380) { // Angler wins — then lets go (mercy)
        an.x = lerp(680, 720, seg(f, 380, 420));
        an.expr = f >= 420 ? "heart" : null;
        pl.x = lerp(540, 520, seg(f, 380, 420));
        pl.mood = f >= 440 ? "happy" : null;
        pl.expr = f >= 450 && f < 500 ? "lightbulb" : (f >= 500 ? "heart" : null); // respects
        if (f >= 470 && f < 500) pl.sy = 1 - Math.abs(Math.sin((f - 470) * 0.15)) * 0.12; // bow
        if (f >= 500) { pl.expr = "heart"; an.expr = "heart"; pl.mood = "happy"; an.mood = "happy"; }
      }
    }
    return inst("Tug-of-War", "fishing", 540, actors, update, (c, f) => {
      tugRopeOverlay(c, f, pl, an, f < 380 ? 6 : 30, f >= 60 && f < 380 ? 3 : 0);
      tugRod(c, f);
    });
  }

  function tugRopeBreaks() { // 3: rope snaps; both fix it; rematch; player wins fair
    const pl = P(410, TUG_Y), an = G(ANGLER, 550, TUG_Y);
    an.facing = "left";
    const actors = [pl, an];
    const BREAK = 480;
    function update(f) {
      reset(actors);
      an.facing = "left";
      if (f < 240) {
        const kx = f < 60 ? 480 + seg(f, 0, 60) * 20 : 480 + tugSwing(f, 15);
        pl.x = kx - 70; an.x = kx + 70;
        pl.y = TUG_Y; an.y = TUG_Y;
        pl.sy = 1 - Math.abs(Math.sin(f * 0.2)) * 0.07;
        an.sy = 1 - Math.abs(Math.sin(f * 0.2 + 1)) * 0.07;
        pl.expr = f >= 60 ? "sweat" : null;
        an.expr = f >= 60 ? "anger" : null;
      } else if (f < 330) { // SNAP — both fall outward
        const fl = easeOutCubic(seg(f, 240, 280));
        pl.x = lerp(410, 340, fl); an.x = lerp(550, 620, fl);
        pl.y = TUG_Y; an.y = TUG_Y;
        pl.sy = f < 300 ? 0.75 : lerp(0.75, 1, seg(f, 300, 330));
        an.sy = pl.sy;
        pl.sx = 1.2; an.sx = 1.2;
        pl.expr = "exclaim"; an.expr = "exclaim";
        pl.mood = "wide"; an.mood = "wide";
      } else if (f < 440) { // fix the rope together
        pl.x = lerp(340, 420, easeInOutCubic(seg(f, 330, 380)));
        an.x = lerp(620, 540, easeInOutCubic(seg(f, 330, 380)));
        pl.y = TUG_Y; an.y = TUG_Y;
        pl.motion = f < 380; an.motion = f < 380;
        pl.expr = f >= 385 ? "lightbulb" : null; an.expr = pl.expr;
        pl.sy = f >= 390 ? 1 - Math.abs(Math.sin((f - 390) * 0.25)) * 0.08 : 1;
        an.sy = pl.sy;
      } else { // rematch — player wins fair
        const kx2 = f < 500 ? 480 + tugSwing(f, 10) : 480 - seg(f, 500, 520) * 80;
        pl.x = kx2 - 70; an.x = kx2 + 70;
        pl.y = TUG_Y; an.y = TUG_Y;
        pl.sy = 1 - Math.abs(Math.sin(f * 0.2)) * 0.07;
        an.sy = 1 - Math.abs(Math.sin(f * 0.2 + 1)) * 0.07;
        pl.expr = "sweat"; an.expr = "anger";
        if (f >= 520) { an.sy = 0.72; an.sx = 1.2; an.mood = "sad"; an.expr = "sweat"; pl.mood = "happy"; pl.expr = "exclaim"; }
        if (f >= 530) { an.expr = "heart"; pl.expr = "heart"; an.mood = "happy"; }
      }
    }
    return inst("Tug-of-War", "fishing", 540, actors, update, (c, f) => {
      if (f >= 240 && f < 390) { // broken rope: two drooping halves
        drawProp(c, "rope", pl.x + 18, TUG_Y - 6, f, { x2: BREAK - 16, y2: TUG_Y + 2, sag: 30 });
        drawProp(c, "rope", BREAK + 16, TUG_Y + 2, f, { x2: an.x - 18, y2: TUG_Y - 6, sag: 30 });
      } else {
        tugRopeOverlay(c, f, pl, an, f < 240 ? 8 : (f < 440 ? 20 : 8), f >= 60 && f < 240 ? 3 : 0);
      }
      tugRod(c, f);
    });
  }

  function tugCloveEarly() { // 4: Clove joins early; easy win; Angler impressed
    const pl = P(410, TUG_Y), an = G(ANGLER, 550, TUG_Y), cl = G(CLOVE, 250, TUG_Y);
    an.facing = "left"; cl.facing = "right";
    const actors = [pl, an, cl];
    function update(f) {
      reset(actors);
      an.facing = "left"; cl.facing = "right";
      let kx = 480;
      if (f < 60) kx = 480 + seg(f, 0, 60) * 18;
      else if (f < 120) kx = 480 + tugSwing(f, 14);
      else if (f < 300) kx = 480 - seg(f, 120, 300) * 100 + tugSwing(f, 6);
      else kx = 380;
      pl.x = kx - 70; an.x = kx + 70;
      pl.y = TUG_Y; an.y = TUG_Y;
      const strain = f < 300 ? 1 : 0;
      pl.sy = 1 - Math.abs(Math.sin(f * 0.2)) * 0.07 * strain;
      pl.sx = 1 + Math.abs(Math.sin(f * 0.2)) * 0.05 * strain;
      an.sy = 1 - Math.abs(Math.sin(f * 0.2 + 1)) * 0.07 * strain;
      if (f < 90) { cl.x = lerp(250, pl.x - 46, easeOutCubic(seg(f, 40, 90))); cl.motion = f >= 40 && f < 90; cl.expr = "lightbulb"; }
      else { cl.x = pl.x - 46; cl.motion = f < 300; cl.expr = null; }
      cl.y = TUG_Y;
      cl.sy = 1 - Math.abs(Math.sin(f * 0.2 + 2)) * 0.06 * strain;
      pl.expr = f >= 120 && f < 300 ? "sweat" : null;
      if (f >= 280) { an.sy = 0.72; an.sx = 1.2; }
      an.expr = f < 280 ? "anger" : (f < 340 ? "exclaim" : (f < 420 ? "lightbulb" : "heart"));
      an.mood = f >= 420 ? "happy" : null;
      if (f >= 340) { pl.mood = "happy"; pl.expr = "heart"; cl.mood = "happy"; cl.expr = "heart"; }
    }
    return inst("Tug-of-War", "fishing", 540, actors, update, (c, f) => {
      tugRopeOverlay(c, f, pl, an, f < 300 ? 7 : 24, f >= 60 && f < 300 ? 3 : 0);
      tugRod(c, f);
    });
  }

  function tugCloveLate() { // 5: Clove watches shyly, joins late; player struggles then wins
    const pl = P(410, TUG_Y), an = G(ANGLER, 550, TUG_Y), cl = G(CLOVE, 170, TUG_Y);
    an.facing = "left"; cl.facing = "right";
    const actors = [pl, an, cl];
    function update(f) {
      reset(actors);
      an.facing = "left"; cl.facing = "right";
      let kx = 480;
      if (f < 60) kx = 480 + seg(f, 0, 60) * 18;
      else if (f < 240) kx = 488 + tugSwing(f, 15);
      else if (f < 340) kx = 500 + seg(f, 240, 340) * 80; // player struggling, dragged right
      else if (f < 420) kx = 580 - seg(f, 340, 420) * 30; // holds on
      else if (f < 480) kx = 550 - seg(f, 420, 480) * 130; // Clove joins — win
      else kx = 420;
      pl.x = kx - 70; an.x = kx + 70;
      pl.y = TUG_Y; an.y = TUG_Y;
      const strain = f < 480 ? 1 : 0;
      pl.sy = 1 - Math.abs(Math.sin(f * 0.2)) * 0.08 * strain;
      pl.sx = 1 + Math.abs(Math.sin(f * 0.2)) * 0.05 * strain;
      an.sy = 1 - Math.abs(Math.sin(f * 0.2 + 1)) * 0.07 * strain;
      pl.expr = f >= 60 && f < 420 ? "sweat" : null;
      an.expr = f < 480 ? "anger" : (f >= 500 ? "heart" : null);
      if (f >= 320 && f < 350) { pl.sy = 0.7; pl.sx = 1.25; pl.mood = "wide"; } // near-defeat stumble
      // Clove: shy watcher, hesitates, then joins
      if (f < 340) {
        cl.x = 170; cl.y = TUG_Y; cl.expr = f >= 200 && f < 320 ? "sweat" : null; cl.mood = null;
      } else if (f < 400) {
        cl.x = 170 + seg(f, 340, 400) * 60; cl.y = TUG_Y; cl.expr = "sweat"; // hesitates halfway
      } else if (f < 430) {
        cl.x = lerp(230, pl.x - 46, easeOutCubic(seg(f, 400, 430))); cl.y = TUG_Y; cl.motion = true; cl.expr = null;
      } else {
        cl.x = pl.x - 46; cl.y = TUG_Y; cl.motion = f < 480;
        cl.sy = 1 - Math.abs(Math.sin(f * 0.2 + 2)) * 0.06 * strain;
        cl.expr = null;
      }
      if (f >= 480) { an.sy = 0.72; an.sx = 1.2; an.mood = "sad"; }
      if (f >= 500) { pl.mood = "happy"; pl.expr = "heart"; cl.mood = "happy"; cl.expr = "heart"; an.mood = "happy"; an.expr = "heart"; }
    }
    return inst("Tug-of-War", "fishing", 540, actors, update, (c, f) => {
      tugRopeOverlay(c, f, pl, an, f < 480 ? 7 : 24, f >= 60 && f < 480 ? 3 : 0);
      tugRod(c, f);
    });
  }

  function tugTension() { // 6: Lumen glows the rope; player reads tension, times pulls
    const pl = P(410, TUG_Y), an = G(ANGLER, 550, TUG_Y), lu = G(LUMEN, 480, TUG_Y - 70);
    an.facing = "left";
    const actors = [pl, an, lu];
    // tension 0..1 — Lumen's glow shows it
    function tensionAt(f) {
      if (f < 60) return 0.6;
      if (f < 240) return 0.5 + Math.sin(f * 0.13) * 0.15;
      if (f < 300) return 1;      // Angler's big pull
      if (f < 340) return 0.2;    // Angler rests — player pulls
      if (f < 380) return 1;      // Angler pulls again
      if (f < 420) return 0.15;   // rests — player pulls hard
      return 0.1;
    }
    function update(f) {
      reset(actors);
      an.facing = "left";
      const ten = tensionAt(f);
      let kx = 480;
      if (f < 60) kx = 480 + seg(f, 0, 60) * 20;
      else if (f < 240) kx = 480 + tugSwing(f, 12);
      else if (f < 300) kx = 500 + tugSwing(f, 6);
      else if (f < 340) kx = 500 - seg(f, 300, 340) * 35;
      else if (f < 380) kx = 465 + tugSwing(f, 6);
      else if (f < 420) kx = 465 - seg(f, 380, 420) * 70;
      else kx = 395;
      pl.x = kx - 70; an.x = kx + 70;
      pl.y = TUG_Y; an.y = TUG_Y;
      const strain = f < 440 ? 1 : 0;
      pl.sy = 1 - Math.abs(Math.sin(f * 0.2)) * 0.07 * strain;
      an.sy = 1 - Math.abs(Math.sin(f * 0.2 + 1)) * 0.07 * strain;
      pl.expr = f >= 240 && f < 420 ? "sweat" : null;
      an.expr = f < 440 ? "anger" : (f >= 500 ? "heart" : null);
      // Lumen hovers over the rope, glowing with the tension
      lu.x = kx + tugSwing(f, 4);
      lu.y = TUG_Y - 70 + Math.sin(f * 0.09) * 5;
      lu.mood = null; lu.expr = null; lu.facing = "left";
      if (f >= 440) { an.sy = 0.72; an.sx = 1.2; an.mood = "sad"; }
      if (f >= 470) { an.mood = "happy"; an.expr = "heart"; pl.mood = "happy"; pl.expr = "heart"; lu.expr = "heart"; lu.mood = "happy"; }
    }
    return inst("Tug-of-War", "fishing", 540, actors, update, (c, f) => {
      const sag = f < 440 ? 8 : 24;
      tugRopeOverlay(c, f, pl, an, sag, f >= 60 && f < 440 ? 3 : 0);
      // glow dots ride the rope, brighter with tension
      const ten = tensionAt(f);
      const x1 = pl.x + 18, x2 = an.x - 18, y = TUG_Y - 12;
      for (let i = 1; i <= 3; i++) {
        const fr = i / 4;
        const gx = lerp(x1, x2, fr);
        const gy = y + sag * 2 * fr * (1 - fr);
        drawProp(c, "glowDot", gx, gy, f, { radius: 4 + ten * 8 + Math.sin(f * 0.3) * 1.5, lit: true });
      }
      drawProp(c, "glowDot", lu.x, lu.y, f, { radius: 14 + ten * 10, lit: true });
      tugRod(c, f);
    });
  }

  function tugTechnique() { // 7: Coral teaches pull technique; player wins; Coral respects
    const pl = P(410, TUG_Y), an = G(ANGLER, 550, TUG_Y), co = G(CORAL, 300, TUG_Y);
    an.facing = "left"; co.facing = "right";
    const actors = [pl, an, co];
    const surges = [260, 300, 340, 380];
    function update(f) {
      reset(actors);
      an.facing = "left"; co.facing = "right";
      let kx = 480;
      if (f < 60) kx = 480 + seg(f, 0, 60) * 18;
      else if (f < 240) kx = 480 + tugSwing(f, 14);
      else {
        kx = 480;
        for (let i = 0; i < surges.length; i++) kx -= seg(f, surges[i], surges[i] + 20) * 22;
        kx += tugSwing(f, 6);
      }
      if (f >= 420) kx = 392;
      pl.x = kx - 70; an.x = kx + 70;
      pl.y = TUG_Y; an.y = TUG_Y;
      // Coral coaches from the side: demonstrates the rhythm
      co.x = 300; co.y = TUG_Y;
      co.expr = f >= 60 && f < 180 ? "lightbulb" : (f >= 460 ? "heart" : null);
      co.sy = f >= 60 && f < 180 ? 1 - Math.abs(Math.sin(f * 0.25)) * 0.1 : 1;
      // player learns and pulls in rhythm
      pl.expr = f >= 200 && f < 240 ? "lightbulb" : (f >= 240 && f < 440 ? "sweat" : null);
      let surging = false;
      for (let i = 0; i < surges.length; i++) if (f >= surges[i] && f < surges[i] + 20) surging = true;
      pl.motion = surging;
      pl.sy = surging ? 1 - Math.abs(Math.sin((f % 20) * 0.3)) * 0.1 : 1 - Math.abs(Math.sin(f * 0.2)) * 0.05;
      an.sy = 1 - Math.abs(Math.sin(f * 0.2 + 1)) * 0.07;
      an.expr = f < 440 ? "anger" : (f >= 500 ? "heart" : null);
      if (f >= 420 && f < 460) { an.sy = 0.72; an.sx = 1.2; an.mood = "sad"; }
      if (f >= 460) { an.sy = 1; an.sx = 1; an.mood = "happy"; if (f >= 480) co.sy = 1 - Math.abs(Math.sin((f - 480) * 0.15)) * 0.12; } // Coral bows
      if (f >= 500) { pl.mood = "happy"; pl.expr = "heart"; }
    }
    return inst("Tug-of-War", "fishing", 540, actors, update, (c, f) => {
      tugRopeOverlay(c, f, pl, an, f < 440 ? 8 : 24, f >= 60 && f < 440 ? 3 : 0);
      tugRod(c, f);
    });
  }

  function tugTie() { // 8: dead tie; both fall; laugh; help each other up — no winner
    const pl = P(410, TUG_Y), an = G(ANGLER, 550, TUG_Y);
    an.facing = "left";
    const actors = [pl, an];
    function update(f) {
      reset(actors);
      an.facing = "left";
      let kx = 480;
      if (f < 60) kx = 480 + seg(f, 0, 60) * 12;
      else if (f < 300) kx = 480 + tugSwing(f, 8); // dead center, nobody moves
      pl.x = kx - 70; an.x = kx + 70;
      pl.y = TUG_Y; an.y = TUG_Y;
      const strain = f < 300 ? 1 : 0;
      pl.sy = 1 - Math.abs(Math.sin(f * 0.22)) * 0.09 * strain;
      an.sy = 1 - Math.abs(Math.sin(f * 0.22 + 0.5)) * 0.09 * strain;
      pl.expr = f >= 120 && f < 300 ? "sweat" : null;
      an.expr = f >= 120 && f < 300 ? "sweat" : null;
      if (f >= 300 && f < 420) { // both fall backward at once
        const fl = easeOutCubic(seg(f, 300, 340));
        pl.x = lerp(410, 350, fl); an.x = lerp(550, 610, fl);
        pl.sy = f < 360 ? 0.7 : 1 - Math.abs(Math.sin((f - 360) * 0.2)) * 0.06; // laugh jiggle
        an.sy = pl.sy;
        pl.sx = 1.2; an.sx = 1.2;
        pl.expr = "exclaim"; an.expr = "exclaim";
        if (f >= 360) { pl.mood = "happy"; an.mood = "happy"; }
      } else if (f >= 420) { // get up, help each other, bow — no winner
        const up = easeOutCubic(seg(f, 420, 460));
        pl.x = lerp(350, 430, up); an.x = lerp(610, 530, up);
        pl.y = TUG_Y; an.y = TUG_Y;
        pl.sx = 1; an.sx = 1;
        pl.sy = f >= 470 ? 1 - Math.abs(Math.sin((f - 470) * 0.15)) * 0.12 : 1;
        an.sy = pl.sy;
        pl.mood = "happy"; an.mood = "happy";
        pl.expr = f >= 490 ? "heart" : null; an.expr = pl.expr;
      }
    }
    return inst("Tug-of-War", "fishing", 540, actors, update, (c, f) => {
      tugRopeOverlay(c, f, pl, an, f < 300 ? 6 : 28, f >= 120 && f < 300 ? 4 : 0);
      tugRod(c, f);
    });
  }

  function tugTeaches() { // 9: player teaches Angler rhythm; they pull together in joy
    const pl = P(410, TUG_Y), an = G(ANGLER, 550, TUG_Y);
    an.facing = "left";
    const actors = [pl, an];
    function update(f) {
      reset(actors);
      an.facing = "left";
      let kx = 480;
      if (f < 60) kx = 480 + seg(f, 0, 60) * 22;
      else if (f < 180) kx = 502 + tugSwing(f, 12); // Angler winning
      else if (f < 220) kx = 502 + seg(f, 180, 220) * 38; // player stops — shows rhythm instead
      else kx = 540 - seg(f, 280, 400) * 60;         // they converge, pulling together
      if (f >= 400) kx = 480;
      pl.x = kx - 70; an.x = kx + 70;
      pl.y = TUG_Y; an.y = TUG_Y;
      // demo phase: player bobs the rhythm, Angler watches then copies
      const bob = 1 - Math.abs(Math.sin(f * 0.18)) * 0.12;
      if (f < 180) {
        pl.sy = 1 - Math.abs(Math.sin(f * 0.2)) * 0.08;
        pl.expr = "sweat";
        an.sy = 1 - Math.abs(Math.sin(f * 0.2 + 1)) * 0.07;
        an.expr = "anger";
      } else if (f < 280) {
        pl.sy = bob; pl.expr = "lightbulb"; pl.motion = true;
        an.sy = f >= 250 ? bob : 1; an.expr = f >= 250 ? "lightbulb" : null; an.mood = "wide";
      } else { // synced pull-together: same phase, walking forward as one
        pl.sy = bob; an.sy = bob;
        pl.motion = f < 400; an.motion = f < 400;
        pl.expr = null; an.expr = null;
        pl.mood = "happy"; an.mood = "happy";
      }
      if (f >= 440) { pl.expr = "heart"; an.expr = "heart"; }
      if (f >= 480) { pl.sy = 1 - Math.abs(Math.sin((f - 480) * 0.2)) * 0.1; an.sy = pl.sy; } // celebratory bounce together
    }
    return inst("Tug-of-War", "fishing", 540, actors, update, (c, f) => {
      tugRopeOverlay(c, f, pl, an, f < 220 ? 8 : (f < 280 ? 26 : 12), f >= 60 && f < 180 ? 3 : 0);
      tugRod(c, f);
    });
  }

  function tugGhostTeam() { // 10: ghost team vs player; player loses; ghosts cheer anyway
    const pl = P(410, TUG_Y), an = G(ANGLER, 550, TUG_Y), lu = G(LUMEN, 630, TUG_Y - 60), co = G(CORAL, 700, TUG_Y);
    an.facing = "left"; lu.facing = "left"; co.facing = "left";
    const actors = [pl, an, lu, co];
    function update(f) {
      reset(actors);
      an.facing = "left"; lu.facing = "left"; co.facing = "left";
      let kx = 480;
      if (f < 60) kx = 480 + seg(f, 0, 60) * 16;
      else if (f < 240) kx = 480 + tugSwing(f, 12);
      else if (f < 360) kx = 480 + seg(f, 240, 360) * 70; // team drags player right
      else kx = 550;
      pl.x = kx - 70; an.x = kx + 70;
      an.y = TUG_Y; co.y = TUG_Y;
      pl.y = TUG_Y;
      lu.x = kx + 150; lu.y = TUG_Y - 60 + Math.sin(f * 0.1) * 5;
      co.x = kx + 220;
      const strain = f < 380 ? 1 : 0;
      pl.sy = 1 - Math.abs(Math.sin(f * 0.2)) * 0.09 * strain;
      pl.sx = 1 + Math.abs(Math.sin(f * 0.2)) * 0.06 * strain;
      an.sy = 1 - Math.abs(Math.sin(f * 0.2 + 1)) * 0.06 * strain;
      co.sy = 1 - Math.abs(Math.sin(f * 0.2 + 2)) * 0.06 * strain;
      pl.expr = f >= 60 && f < 380 ? "sweat" : null;
      an.expr = f < 380 ? "anger" : null;
      co.expr = f < 380 ? "anger" : null;
      if (f >= 360 && f < 400) { pl.sy = 0.7; pl.sx = 1.25; pl.mood = "wide"; pl.expr = "exclaim"; } // pulled down
      if (f >= 400) { // player down; ghosts cheer anyway
        pl.x = lerp(480, 460, seg(f, 400, 440));
        pl.sy = lerp(0.7, 1, seg(f, 440, 480)); pl.sx = 1;
        an.sy = 1 - Math.abs(Math.sin(f * 0.25)) * 0.1; an.motion = true; // cheer bounce
        co.sy = 1 - Math.abs(Math.sin(f * 0.25 + 1)) * 0.1; co.motion = true;
        lu.y = TUG_Y - 60 + Math.sin(f * 0.25) * 8;
        an.expr = f >= 440 ? "heart" : "exclaim";
        co.expr = an.expr; lu.expr = an.expr;
        if (f >= 480) { pl.mood = "happy"; pl.expr = f >= 500 ? "heart" : "lightbulb"; }
        if (f >= 510) { pl.expr = "heart"; an.expr = "heart"; co.expr = "heart"; lu.expr = "heart"; pl.mood = "happy"; }
      }
    }
    return inst("Tug-of-War", "fishing", 540, actors, update, (c, f) => {
      // one rope from player through the ghost line
      const y = TUG_Y - 12;
      drawProp(c, "rope", pl.x + 18, y, f, { x2: co.x - 18, y2: y, sag: f < 380 ? 7 : 22, vibrate: f >= 60 && f < 380 ? 3 : 0 });
      tugRod(c, f);
    });
  }

  const TUG_STORIES = [tugFairWin, tugAnglerWins, tugRopeBreaks, tugCloveEarly, tugCloveLate, tugTension, tugTechnique, tugTie, tugTeaches, tugGhostTeam];
  function buildTug(V) { return TUG_STORIES[V.story](); }
  registerAnimation({ id: 6, title: "Tug-of-War", scene: "fishing", duration: 540, variants: VARIANTS(), build: buildTug });

  // ===================================================================
  // SB 7. DARK TAG (cave) — tag all ghosts in the light; 10 outcomes.
  // The cave scene renders with darkness:0; ALL darkness is drawn in the
  // overlay (dark rect + "lighter" radial lights) so the lantern glow
  // genuinely toggles visibility. Var 10 skips the dark rect entirely.
  // ===================================================================
  const TAG_DOTS = [[180, GY - 50], [330, GY - 110], [480, GY - 60], [620, GY - 130], [760, GY - 70], [870, GY - 120]];
  const TAG_GHOSTS = [ANGLER, LUMEN, CORAL, CLOVE];
  function tagSneak(v, f) {
    const ph = v * 1.7;
    return [500 + v * 100 + Math.sin(f * 0.05 + ph) * 70, GY - 70 - v * 14 + Math.sin(f * 0.08 + ph * 2) * 24];
  }
  function dotRoute(f, f0, f1, n) {
    const step = (f1 - f0) / n;
    if (f <= f0) return { x: 100, y: GY - 40, eaten: 0, moving: false };
    const k = Math.min(n - 1, Math.floor((f - f0) / step));
    const local = (f - f0 - k * step) / step;
    const prev = k === 0 ? [100, GY - 40] : TAG_DOTS[k - 1];
    const cur = TAG_DOTS[k];
    const mv = easeInOutCubic(clamp(local / 0.7, 0, 1));
    const eaten = Math.min(n, local >= 0.7 ? k + 1 : k);
    return { x: lerp(prev[0], cur[0], mv), y: lerp(prev[1], cur[1], mv), eaten: eaten, moving: local < 0.7 };
  }
  function tagWalk(f, times, start, gpos) {
    let px = start[0], py = start[1], moving = false;
    for (let k = 0; k < times.length; k++) {
      const t = times[k];
      const from = k === 0 ? start : gpos(k - 1);
      const to = gpos(k);
      if (f >= t) { px = to[0]; py = to[1]; }
      else if (f >= t - 30) {
        const m = easeInOutCubic(seg(f, t - 30, t));
        px = lerp(from[0], to[0], m); py = lerp(from[1], to[1], m); moving = true; break;
      } else break;
    }
    return { x: px, y: py, moving: moving };
  }
  function caveDarkOverlay(c, f, lights, alpha) {
    c.save();
    c.fillStyle = "rgba(2,6,12," + (alpha == null ? 0.82 : alpha) + ")";
    c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < lights.length; i++) {
      const L = lights[i];
      if (!L || L.r <= 0) continue;
      const g = c.createRadialGradient(L.x, L.y, 0, L.x, L.y, L.r);
      g.addColorStop(0, "rgba(255,236,170,0.9)");
      g.addColorStop(1, "rgba(255,236,170,0)");
      c.fillStyle = g;
      c.beginPath(); c.arc(L.x, L.y, L.r, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }
  function tagGhostCommon(g, v, f, taggedAt, plX) {
    const tagged = taggedAt != null && f >= taggedAt;
    const p = tagSneak(v, tagged ? taggedAt : f);
    g.x = p[0]; g.y = p[1];
    g.facing = plX != null && plX <= g.x ? "left" : "right";
    g.expr = tagged ? (f >= taggedAt + 25 ? "heart" : "exclaim") : null;
    g.mood = tagged ? "happy" : null;
  }
  function tagDotsOverlay(c, f, eaten, lx, ly, charge) {
    const lights = [{ x: lx, y: ly, r: 50 + charge * 170 }];
    for (let i = eaten; i < TAG_DOTS.length; i++) lights.push({ x: TAG_DOTS[i][0], y: TAG_DOTS[i][1], r: 26 });
    drawProp(c, "lantern", lx + 22, ly - 6, f, { radius: 26 + charge * 30 });
    caveDarkOverlay(c, f, lights);
    for (let i = eaten; i < TAG_DOTS.length; i++) drawProp(c, "glowDot", TAG_DOTS[i][0], TAG_DOTS[i][1], f, { radius: 9, lit: true });
  }

  function tagAll() { // 1: player tags all in the light; ghosts bow; heart
    const pl = P(100, GY - 40);
    const ghosts = TAG_GHOSTS.map((v) => G(v, 500, GY - 70));
    const actors = [pl].concat(ghosts);
    const times = [320, 350, 380, 410];
    const gpos = (k) => tagSneak(TAG_GHOSTS[k], times[k]);
    function update(f) {
      reset(actors);
      const route = dotRoute(f, 120, 300, TAG_DOTS.length);
      let px = route.x, py = route.y, moving = route.moving;
      if (f >= 300) {
        const tw = tagWalk(f, times, TAG_DOTS[TAG_DOTS.length - 1], gpos);
        px = tw.x; py = tw.y; moving = tw.moving;
      }
      pl.x = px; pl.y = py;
      pl.facing = f >= 300 ? "left" : "right";
      pl.motion = f < 120 ? f % 40 < 20 : moving;
      pl.expr = f < 120 ? "sweat" : (f >= 300 ? "exclaim" : null);
      for (let i = 0; i < 4; i++) tagGhostCommon(ghosts[i], TAG_GHOSTS[i], f, times[i], pl.x);
      if (f >= 430 && f < 480) {
        const bow = Math.abs(Math.sin((f - 430) * 0.1)) * 0.12;
        pl.sy = 1 - bow;
        for (const g of ghosts) g.sy = 1 - bow;
      }
      if (f >= 480) { pl.mood = "happy"; pl.expr = "heart"; for (const g of ghosts) g.expr = "heart"; }
    }
    return inst("Dark Tag", "cave", 540, actors, update, (c, f) => {
      const route = dotRoute(f, 120, 300, TAG_DOTS.length);
      tagDotsOverlay(c, f, route.eaten, pl.x, pl.y, route.eaten / TAG_DOTS.length);
    }, { darkness: 0 });
  }

  function tagHelp() { // 2: ghosts help find dots (Lumen leads, others point); team lights cave
    const pl = P(100, GY - 40);
    const ghosts = TAG_GHOSTS.map((v) => G(v, 500, GY - 70));
    const actors = [pl].concat(ghosts);
    const times = [300, 330, 360, 390];
    const gpos = (k) => tagSneak(TAG_GHOSTS[k], times[k]);
    function update(f) {
      reset(actors);
      const route = dotRoute(f, 120, 240, TAG_DOTS.length);
      let px = route.x, py = route.y, moving = route.moving;
      if (f >= 240) {
        const tw = tagWalk(f, times, TAG_DOTS[TAG_DOTS.length - 1], gpos);
        px = tw.x; py = tw.y; moving = tw.moving;
      }
      pl.x = px; pl.y = py;
      pl.facing = f >= 240 ? "left" : "right";
      pl.motion = f < 120 ? f % 40 < 20 : moving;
      pl.expr = f < 120 ? "sweat" : (f >= 240 ? "exclaim" : null);
      // Lumen (idx 1) glows ahead of the player at the next dot; others point at theirs
      const lu = ghosts[1];
      if (f < 240) {
        const nd = TAG_DOTS[Math.min(route.eaten, TAG_DOTS.length - 1)];
        lu.x = nd[0] + 45; lu.y = nd[1] - 35 + Math.sin(f * 0.1) * 4;
        lu.facing = "left"; lu.mood = "happy"; lu.expr = "lightbulb";
        for (let j = 0; j < 3; j++) {
          const g = ghosts[j === 0 ? 0 : j === 1 ? 2 : 3]; // Angler, Coral, Clove point at dots 1..3
          const d = TAG_DOTS[j + 1];
          g.x = d[0] - 40; g.y = d[1] - 45 + Math.sin(f * 0.09 + j) * 4;
          g.facing = "right"; g.expr = "lightbulb"; g.mood = null;
        }
      } else {
        for (let i = 0; i < 4; i++) tagGhostCommon(ghosts[i], TAG_GHOSTS[i], f, times[i], pl.x);
        if (f < 280) { // ghosts glide back from their dot stations to their prowling spots
          const s = easeInOutCubic(seg(f, 240, 280));
          const stations = [TAG_DOTS[1], null, TAG_DOTS[2], TAG_DOTS[3]];
          for (let i = 0; i < 4; i++) {
            const g = ghosts[i];
            const sp = tagSneak(TAG_GHOSTS[i], 280);
            if (stations[i]) {
              g.x = lerp(stations[i][0] - 40, sp[0], s);
              g.y = lerp(stations[i][1] - 45, sp[1], s);
            } else { // Lumen: from the final lead spot
              const last = TAG_DOTS[TAG_DOTS.length - 1];
              g.x = lerp(last[0] + 45, sp[0], s);
              g.y = lerp(last[1] - 35, sp[1], s);
            }
          }
        }
      }
      if (f >= 420 && f < 460) {
        const bow = Math.abs(Math.sin((f - 420) * 0.1)) * 0.12;
        pl.sy = 1 - bow;
        for (const g of ghosts) g.sy = 1 - bow;
      }
      if (f >= 470) { pl.mood = "happy"; pl.expr = "heart"; for (const g of ghosts) { g.mood = "happy"; g.expr = "heart"; } }
    }
    return inst("Dark Tag", "cave", 540, actors, update, (c, f) => {
      const route = dotRoute(f, 120, 240, TAG_DOTS.length);
      tagDotsOverlay(c, f, route.eaten, pl.x, pl.y, route.eaten / TAG_DOTS.length);
      // Lumen's guiding glow + pointing ghosts' glow
      if (f < 240) {
        drawProp(c, "glowDot", ghosts[1].x, ghosts[1].y, f, { radius: 16, lit: true });
        for (let j = 0; j < 3; j++) {
          const g = ghosts[j === 0 ? 0 : j === 1 ? 2 : 3];
          drawProp(c, "glowDot", g.x, g.y, f, { radius: 10, lit: true });
        }
      }
    }, { darkness: 0 });
  }

  function tagCloveHide() { // 3: Clove hides in the dark; player searches; Clove emerges
    const pl = P(100, GY - 40);
    const ghosts = TAG_GHOSTS.map((v) => G(v, 500, GY - 70));
    const actors = [pl].concat(ghosts);
    const times = [320, 350, 380, null]; // Angler, Lumen, Coral tagged; Clove hides
    const gpos = (k) => tagSneak(TAG_GHOSTS[k], times[k] == null ? 380 : times[k]);
    const HIDE = [890, GY - 100];
    function update(f) {
      reset(actors);
      const route = dotRoute(f, 120, 300, TAG_DOTS.length);
      let px = route.x, py = route.y, moving = route.moving;
      if (f >= 300) {
        const tw = tagWalk(f, [320, 350, 380], TAG_DOTS[TAG_DOTS.length - 1], gpos);
        px = tw.x; py = tw.y; moving = tw.moving;
      }
      if (f >= 400) { // search the dark corner
        const s = easeInOutCubic(seg(f, 400, 460));
        px = lerp(gpos(2)[0], 830, s); py = lerp(gpos(2)[1], GY - 70, s);
        moving = f < 460;
      }
      pl.x = px; pl.y = py;
      pl.facing = f >= 300 && f < 400 ? "left" : "right";
      pl.motion = f < 120 ? f % 40 < 20 : moving;
      pl.expr = f < 120 ? "sweat" : (f >= 300 && f < 400 ? "exclaim" : (f >= 400 && f < 470 ? "sweat" : (f >= 470 ? "exclaim" : null)));
      for (let i = 0; i < 3; i++) tagGhostCommon(ghosts[i], TAG_GHOSTS[i], f, times[i], pl.x);
      // Clove: truly hidden in the dark corner, found at 470, emerges shyly
      const cl = ghosts[3];
      cl.hidden = f < 470;
      if (f < 470) { cl.x = HIDE[0]; cl.y = HIDE[1]; cl.facing = "left"; cl.expr = null; cl.mood = null; }
      else {
        cl.expr = f < 500 ? "exclaim" : "heart";
        cl.mood = f >= 500 ? "happy" : null;
        cl.facing = "left";
        const em = easeInOutCubic(seg(f, 490, 525));
        cl.x = lerp(HIDE[0], 760, em); cl.y = lerp(HIDE[1], GY - 60, em);
      }
      if (f >= 525) { pl.mood = "happy"; pl.expr = "heart"; for (let i = 0; i < 3; i++) ghosts[i].expr = "heart"; }
    }
    return inst("Dark Tag", "cave", 540, actors, update, (c, f) => {
      const route = dotRoute(f, 120, 300, TAG_DOTS.length);
      tagDotsOverlay(c, f, route.eaten, pl.x, pl.y, route.eaten / TAG_DOTS.length);
    }, { darkness: 0 });
  }

  function tagAmbush() { // 4: Angler ambushes with a net; player outsmarts and tags Angler
    const pl = P(100, GY - 40);
    const ghosts = TAG_GHOSTS.map((v) => G(v, 500, GY - 70));
    const actors = [pl].concat(ghosts);
    const firstOrder = [1, 2, 3]; // Lumen, Coral, Clove tagged first; Angler last
    const firstTimes = [310, 340, 370];
    const anFrozen = tagSneak(ANGLER, 430);
    const gpos = (k) => tagSneak(TAG_GHOSTS[firstOrder[k]], firstTimes[k]);
    function update(f) {
      reset(actors);
      const route = dotRoute(f, 120, 300, TAG_DOTS.length);
      let px = route.x, py = route.y, moving = route.moving;
      if (f >= 300) {
        const tw = tagWalk(f, [310, 340, 370], TAG_DOTS[TAG_DOTS.length - 1], gpos);
        px = tw.x; py = tw.y; moving = tw.moving;
      }
      if (f >= 390 && f < 430) { // approach Angler's spot
        const s = easeInOutCubic(seg(f, 390, 430));
        px = lerp(gpos(2)[0], anFrozen[0], s); py = lerp(gpos(2)[1], anFrozen[1], s);
        moving = true;
      } else if (f >= 430 && f < 480) { // NET! player caught
        px = anFrozen[0]; py = anFrozen[1]; moving = false;
      } else if (f >= 480) { // outsmarts: slips out, circles, tags Angler from behind
        const s = easeInOutCubic(seg(f, 480, 505));
        px = lerp(anFrozen[0], anFrozen[0] - 90, s); py = lerp(anFrozen[1], GY - 50, s);
        moving = f < 505;
      }
      pl.x = px; pl.y = py;
      pl.facing = f >= 300 && f < 480 ? "left" : "right";
      pl.motion = f < 120 ? f % 40 < 20 : moving;
      pl.expr = f < 120 ? "sweat" : (f >= 300 && f < 430 ? "exclaim" : (f >= 430 && f < 470 ? "sweat" : (f >= 470 && f < 505 ? "lightbulb" : (f >= 510 ? "heart" : "exclaim"))));
      if (f >= 430 && f < 480) { pl.frozen = true; pl.sy = 0.85; }
      tagGhostCommon(ghosts[1], LUMEN, f, 310, pl.x);
      tagGhostCommon(ghosts[2], CORAL, f, 340, pl.x);
      tagGhostCommon(ghosts[3], CLOVE, f, 370, pl.x);
      // Angler: prowls, then waits smugly at the trap spot, tagged at 510
      const an = ghosts[0];
      if (f < 390) { const p = tagSneak(ANGLER, f); an.x = p[0]; an.y = p[1]; }
      else if (f < 430) {
        const s = easeInOutCubic(seg(f, 390, 430));
        const sp = tagSneak(ANGLER, 390);
        an.x = lerp(sp[0], anFrozen[0], s); an.y = lerp(sp[1], anFrozen[1], s);
      } else { an.x = anFrozen[0]; an.y = anFrozen[1]; }
      an.facing = pl.x <= an.x ? "left" : "right";
      an.expr = f < 390 ? null : (f < 430 ? "exclaim" : (f < 510 ? "anger" : (f >= 525 ? "heart" : "exclaim")));
      an.mood = f >= 510 ? "happy" : null;
      if (f >= 515) { pl.mood = "happy"; ghosts[1].expr = "heart"; ghosts[2].expr = "heart"; ghosts[3].expr = "heart"; }
      if (f >= 530) { pl.expr = "heart"; ghosts[0].expr = "heart"; }
    }
    return inst("Dark Tag", "cave", 540, actors, update, (c, f) => {
      const route = dotRoute(f, 120, 300, TAG_DOTS.length);
      tagDotsOverlay(c, f, route.eaten, pl.x, pl.y, route.eaten / TAG_DOTS.length);
      if (f >= 430 && f < 505) { // net drops on player, lifts after escape
        const drop = seg(f, 430, 445) * (f < 485 ? 1 : 1 - seg(f, 485, 505));
        drawProp(c, "net", pl.x, pl.y + 34, f, { drop: drop, w: 110, h: 90 });
      }
    }, { darkness: 0 });
  }

  function tagOrder() { // 5: Coral teaches tag order (easy to hard); player follows
    const pl = P(100, GY - 40);
    const ghosts = TAG_GHOSTS.map((v) => G(v, 500, GY - 70));
    const actors = [pl].concat(ghosts);
    const co = ghosts[2]; // Coral coaches from the side, gets tagged last
    const order = [1, 3, 0, 2]; // Lumen, Clove, Angler, then Coral — easiest to hardest
    const times = [320, 355, 390, 425];
    const COACH = [160, GY - 60];
    const gpos = (k) => (k === 3 ? COACH : tagSneak(TAG_GHOSTS[order[k]], times[k]));
    function update(f) {
      reset(actors);
      const route = dotRoute(f, 120, 300, TAG_DOTS.length);
      let px = route.x, py = route.y, moving = route.moving;
      if (f >= 300) {
        const tw = tagWalk(f, times, TAG_DOTS[TAG_DOTS.length - 1], gpos);
        px = tw.x; py = tw.y; moving = tw.moving;
      }
      pl.x = px; pl.y = py;
      pl.facing = f >= 300 ? "left" : "right";
      pl.motion = f < 120 ? f % 40 < 20 : moving;
      pl.expr = f < 120 ? "sweat" : (f >= 300 ? "exclaim" : null);
      for (let i = 0; i < 4; i++) {
        if (i === 2) continue; // Coral handled below
        const k = order.indexOf(i);
        tagGhostCommon(ghosts[i], TAG_GHOSTS[i], f, times[k], pl.x);
      }
      // Coral: coach spot until her turn (425), then tagged there
      co.x = COACH[0]; co.y = COACH[1] + Math.sin(f * 0.1) * 4;
      co.facing = "right";
      co.expr = f < 425 ? "lightbulb" : (f >= 450 ? "heart" : "exclaim");
      co.mood = f >= 425 ? "happy" : null;
      if (f >= 450 && f < 500) {
        const bow = Math.abs(Math.sin((f - 450) * 0.1)) * 0.12;
        pl.sy = 1 - bow;
        for (const g of ghosts) g.sy = 1 - bow;
      }
      if (f >= 500) { pl.mood = "happy"; pl.expr = "heart"; for (const g of ghosts) { g.mood = "happy"; g.expr = "heart"; } }
    }
    return inst("Dark Tag", "cave", 540, actors, update, (c, f) => {
      const route = dotRoute(f, 120, 300, TAG_DOTS.length);
      tagDotsOverlay(c, f, route.eaten, pl.x, pl.y, route.eaten / TAG_DOTS.length);
      // Coral's hint: glow on the next target
      if (f >= 300) {
        for (let k = 0; k < 4; k++) {
          if (f < times[k]) {
            const p = gpos(k);
            if (Math.sin(f * 0.25) > -0.2) drawProp(c, "glowDot", p[0], p[1] - 40, f, { radius: 8, lit: true });
            break;
          }
        }
      }
    }, { darkness: 0 });
  }

  function tagDotsOut() { // 6: dots run out; ghosts guide to the last two; finish
    const pl = P(100, GY - 40);
    const ghosts = TAG_GHOSTS.map((v) => G(v, 500, GY - 70));
    const actors = [pl].concat(ghosts);
    const times = [400, 420, 440, 460]; // Lumen, Coral (at guide spots), Angler, Clove
    const GUIDE = [[820, GY - 120], [810, GY - 170]]; // Lumen at dot4 side, Coral at dot5 side
    const anF = tagSneak(ANGLER, 440), clF = tagSneak(CLOVE, 460);
    const gpos = (k) => (k === 0 ? GUIDE[0] : k === 1 ? GUIDE[1] : k === 2 ? anF : clF);
    function update(f) {
      reset(actors);
      const route = dotRoute(f, 120, 240, 4); // only the first 4 dots are in range
      let px, py, moving;
      if (f <= 240) { px = route.x; py = route.y; moving = route.moving; }
      else if (f < 310) { px = TAG_DOTS[3][0]; py = TAG_DOTS[3][1]; moving = false; } // stuck — out of dots
      else if (f < 350) { const s = easeInOutCubic(seg(f, 310, 350)); px = lerp(TAG_DOTS[3][0], TAG_DOTS[4][0], s); py = lerp(TAG_DOTS[3][1], TAG_DOTS[4][1], s); moving = true; }
      else if (f < 390) { const s = easeInOutCubic(seg(f, 350, 390)); px = lerp(TAG_DOTS[4][0], TAG_DOTS[5][0], s); py = lerp(TAG_DOTS[4][1], TAG_DOTS[5][1], s); moving = true; }
      else { const tw = tagWalk(f, times, TAG_DOTS[5], gpos); px = tw.x; py = tw.y; moving = tw.moving; }
      pl.x = px; pl.y = py;
      pl.facing = f >= 390 ? "left" : "right";
      pl.motion = f < 120 ? f % 40 < 20 : moving;
      pl.expr = f < 120 ? "sweat" : (f >= 240 && f < 310 ? (f >= 270 ? "exclaim" : "sweat") : (f >= 390 ? "exclaim" : null));
      // Lumen + Coral guide: swim to the far dots and glow there
      const lu = ghosts[1], cor = ghosts[2];
      if (f < 280) { tagGhostCommon(lu, LUMEN, f, null, pl.x); tagGhostCommon(cor, CORAL, f, null, pl.x); }
      else if (f < 320) {
        const s = easeInOutCubic(seg(f, 280, 320));
        const ls = tagSneak(LUMEN, 280), cs = tagSneak(CORAL, 280);
        lu.x = lerp(ls[0], GUIDE[0][0], s); lu.y = lerp(ls[1], GUIDE[0][1], s);
        cor.x = lerp(cs[0], GUIDE[1][0], s); cor.y = lerp(cs[1], GUIDE[1][1], s);
        lu.facing = "left"; cor.facing = "left"; lu.expr = "lightbulb"; cor.expr = "lightbulb";
      } else {
        lu.x = GUIDE[0][0]; lu.y = GUIDE[0][1] + Math.sin(f * 0.1) * 4;
        cor.x = GUIDE[1][0]; cor.y = GUIDE[1][1] + Math.sin(f * 0.1 + 2) * 4;
        lu.facing = "left"; cor.facing = "left";
        lu.expr = f >= 400 ? (f >= 425 ? "heart" : "exclaim") : "lightbulb";
        cor.expr = f >= 420 ? (f >= 445 ? "heart" : "exclaim") : "lightbulb";
        lu.mood = f >= 400 ? "happy" : null; cor.mood = f >= 420 ? "happy" : null;
      }
      tagGhostCommon(ghosts[0], ANGLER, f, 440, pl.x);
      tagGhostCommon(ghosts[3], CLOVE, f, 460, pl.x);
      if (f >= 480 && f < 510) {
        const bow = Math.abs(Math.sin((f - 480) * 0.1)) * 0.12;
        pl.sy = 1 - bow;
        for (const g of ghosts) g.sy = 1 - bow;
      }
      if (f >= 510) { pl.mood = "happy"; pl.expr = "heart"; for (const g of ghosts) { g.mood = "happy"; g.expr = "heart"; } }
    }
    return inst("Dark Tag", "cave", 540, actors, update, (c, f) => {
      const route = dotRoute(f, 120, 240, 4);
      const eaten = f <= 240 ? route.eaten : (f >= 385 ? 6 : (f >= 345 ? 5 : 4));
      const charge = eaten / TAG_DOTS.length;
      // lights: lantern + remaining dots (first 4) + guide glows
      const lights = [{ x: pl.x, y: pl.y, r: 50 + charge * 170 }];
      for (let i = eaten; i < 4; i++) lights.push({ x: TAG_DOTS[i][0], y: TAG_DOTS[i][1], r: 26 });
      if (f >= 320) { lights.push({ x: GUIDE[0][0], y: GUIDE[0][1], r: 46 }); lights.push({ x: GUIDE[1][0], y: GUIDE[1][1], r: 46 }); }
      drawProp(c, "lantern", pl.x + 22, pl.y - 6, f, { radius: 26 + charge * 30 });
      caveDarkOverlay(c, f, lights);
      for (let i = eaten; i < 4; i++) drawProp(c, "glowDot", TAG_DOTS[i][0], TAG_DOTS[i][1], f, { radius: 9, lit: true });
      if (f >= 320) {
        drawProp(c, "glowDot", GUIDE[0][0], GUIDE[0][1], f, { radius: 12, lit: true });
        drawProp(c, "glowDot", GUIDE[1][0], GUIDE[1][1], f, { radius: 12, lit: true });
      }
    }, { darkness: 0 });
  }

  function tagFlicker() { // 7: lantern flickers; player times relights and tags in the flashes
    const pl = P(100, GY - 40);
    const ghosts = TAG_GHOSTS.map((v) => G(v, 500, GY - 70));
    const actors = [pl].concat(ghosts);
    const times = [320, 360, 400, 440];
    const gpos = (k) => tagSneak(TAG_GHOSTS[k], times[k]);
    function flickerR(f) {
      const m = f % 100;
      if (m >= 70 && m < 85) return 34; // dark window
      return 220 * (0.88 + 0.12 * Math.sin(f * 0.5));
    }
    function update(f) {
      reset(actors);
      const route = dotRoute(f, 120, 300, TAG_DOTS.length);
      let px = route.x, py = route.y, moving = route.moving;
      if (f >= 300) {
        const tw = tagWalk(f, times, TAG_DOTS[TAG_DOTS.length - 1], gpos);
        px = tw.x; py = tw.y; moving = tw.moving;
      }
      pl.x = px; pl.y = py;
      pl.facing = f >= 300 ? "left" : "right";
      pl.motion = f < 120 ? f % 40 < 20 : moving;
      pl.expr = f < 120 ? "sweat" : (f >= 300 && f < 330 ? "lightbulb" : (f >= 330 ? "exclaim" : null)); // learns the rhythm
      for (let i = 0; i < 4; i++) tagGhostCommon(ghosts[i], TAG_GHOSTS[i], f, times[i], pl.x);
      if (f >= 470 && f < 510) {
        const bow = Math.abs(Math.sin((f - 470) * 0.1)) * 0.12;
        pl.sy = 1 - bow;
        for (const g of ghosts) g.sy = 1 - bow;
      }
      if (f >= 510) { pl.mood = "happy"; pl.expr = "heart"; for (const g of ghosts) { g.mood = "happy"; g.expr = "heart"; } }
    }
    return inst("Dark Tag", "cave", 540, actors, update, (c, f) => {
      const route = dotRoute(f, 120, 300, TAG_DOTS.length);
      const charge = route.eaten / TAG_DOTS.length;
      const r = f < 300 ? 50 + charge * 170 : flickerR(f);
      const lights = [{ x: pl.x, y: pl.y, r: r }];
      for (let i = route.eaten; i < TAG_DOTS.length; i++) lights.push({ x: TAG_DOTS[i][0], y: TAG_DOTS[i][1], r: 26 });
      drawProp(c, "lantern", pl.x + 22, pl.y - 6, f, { radius: 26 + charge * 30 });
      caveDarkOverlay(c, f, lights);
      for (let i = route.eaten; i < TAG_DOTS.length; i++) drawProp(c, "glowDot", TAG_DOTS[i][0], TAG_DOTS[i][1], f, { radius: 9, lit: true });
    }, { darkness: 0 });
  }

  function tagReversed() { // 8: ghosts tag the player first; player revenge-tags all; mutual fun
    const pl = P(100, GY - 40);
    const ghosts = TAG_GHOSTS.map((v) => G(v, 500, GY - 70));
    const actors = [pl].concat(ghosts);
    const times = [330, 355, 380, 405];
    const gpos = (k) => tagSneak(TAG_GHOSTS[k], times[k]);
    const TAGPT = [115, GY - 45];
    function update(f) {
      reset(actors);
      const route = dotRoute(f, 160, 300, TAG_DOTS.length);
      let px = route.x, py = route.y, moving = route.moving;
      if (f >= 300) {
        const tw = tagWalk(f, times, TAG_DOTS[TAG_DOTS.length - 1], gpos);
        px = tw.x; py = tw.y; moving = tw.moving;
      }
      pl.x = px; pl.y = py;
      pl.facing = f >= 300 ? "left" : "right";
      pl.motion = f < 160 ? f % 40 < 20 : moving;
      pl.expr = f < 120 ? "sweat" : (f >= 150 && f < 190 ? "exclaim" : (f >= 300 ? "exclaim" : null));
      if (f >= 150 && f < 190) { pl.sy = 0.8; pl.sx = 1.15; pl.mood = "wide"; } // tagged in the dark
      for (let i = 0; i < 4; i++) tagGhostCommon(ghosts[i], TAG_GHOSTS[i], f, times[i], pl.x);
      // Clove (idx 3) sneaks up and tags the player at 150, then retreats
      const cl = ghosts[3];
      if (f >= 120 && f < 200) {
        if (f < 150) {
          const s = easeInOutCubic(seg(f, 120, 150));
          const sp = tagSneak(CLOVE, 120);
          cl.x = lerp(sp[0], TAGPT[0], s); cl.y = lerp(sp[1], TAGPT[1], s);
          cl.expr = "exclaim"; cl.motion = true;
        } else if (f < 160) { cl.x = TAGPT[0]; cl.y = TAGPT[1]; cl.expr = "exclaim"; }
        else {
          const s = easeInOutCubic(seg(f, 160, 200));
          cl.x = lerp(TAGPT[0], tagSneak(CLOVE, 200)[0], s); cl.y = lerp(TAGPT[1], tagSneak(CLOVE, 200)[1], s);
          cl.expr = null; cl.motion = true;
        }
        cl.facing = "left";
      }
      if (f >= 430) { // mutual fun: everyone laughs
        for (const g of ghosts) { g.mood = "happy"; g.expr = Math.sin(f * 0.3) > 0 ? "exclaim" : "heart"; }
        pl.mood = "happy"; pl.expr = Math.sin(f * 0.3 + 1) > 0 ? "exclaim" : "heart";
        pl.sy = 1 - Math.abs(Math.sin(f * 0.25)) * 0.08;
        for (const g of ghosts) g.sy = 1 - Math.abs(Math.sin(f * 0.25 + 1)) * 0.08;
      }
      if (f >= 490) { const bow = Math.abs(Math.sin((f - 490) * 0.1)) * 0.12; pl.sy = 1 - bow; for (const g of ghosts) g.sy = 1 - bow; }
      if (f >= 515) { pl.expr = "heart"; for (const g of ghosts) g.expr = "heart"; }
    }
    return inst("Dark Tag", "cave", 540, actors, update, (c, f) => {
      const route = dotRoute(f, 160, 300, TAG_DOTS.length);
      tagDotsOverlay(c, f, route.eaten, pl.x, pl.y, route.eaten / TAG_DOTS.length);
    }, { darkness: 0 });
  }

  function tagRoundRobin() { // 9: player and ghosts tag each other in turn; no winner, just joy
    const pl = P(100, GY - 40);
    const ghosts = TAG_GHOSTS.map((v) => G(v, 500, GY - 70));
    const actors = [pl].concat(ghosts);
    const pTimes = [330, 390, 450]; // player tags Lumen, Coral, Angler
    const pOrder = [1, 2, 0];
    const gpos = (k) => tagSneak(TAG_GHOSTS[pOrder[k]], pTimes[k]);
    const cTimes = [360, 420]; // Clove tags the player twice
    function pp(f) { return tagWalk(f, pTimes, TAG_DOTS[TAG_DOTS.length - 1], gpos); }
    function update(f) {
      reset(actors);
      const route = dotRoute(f, 120, 300, TAG_DOTS.length);
      let px = route.x, py = route.y, moving = route.moving;
      if (f >= 300) { const tw = pp(f); px = tw.x; py = tw.y; moving = tw.moving; }
      pl.x = px; pl.y = py;
      pl.facing = f >= 300 ? "left" : "right";
      pl.motion = f < 120 ? f % 40 < 20 : moving;
      pl.expr = f < 120 ? "sweat" : (f >= 300 ? "exclaim" : null);
      if ((f >= 360 && f < 385) || (f >= 420 && f < 445)) { pl.expr = "exclaim"; pl.sy = 0.85; pl.mood = "wide"; } // tagged by Clove
      for (let i = 0; i < 4; i++) {
        const k = pOrder.indexOf(i);
        tagGhostCommon(ghosts[i], TAG_GHOSTS[i], f, k >= 0 ? pTimes[k] : null, pl.x);
      }
      // Clove: sneaks, dashes to tag the player at 360 and 420, then cheers beside him
      const cl = ghosts[3];
      if (f < 335) { tagGhostCommon(cl, CLOVE, f, null, pl.x); }
      else if (f < 360) {
        const s = easeInOutCubic(seg(f, 335, 360));
        const sp = tagSneak(CLOVE, 335), tp = pp(360);
        cl.x = lerp(sp[0], tp.x + 30, s); cl.y = lerp(sp[1], tp.y - 10, s);
        cl.facing = "left"; cl.expr = "exclaim"; cl.motion = true;
      } else if (f < 395) {
        const tp = pp(360);
        cl.x = tp.x + 30; cl.y = tp.y - 10 + Math.sin(f * 0.15) * 4;
        cl.facing = "left"; cl.expr = f >= 385 ? null : "exclaim"; cl.mood = "happy";
      } else if (f < 420) {
        const a = pp(360), b = pp(420);
        const s = easeInOutCubic(seg(f, 395, 420));
        cl.x = lerp(a.x + 30, b.x + 30, s); cl.y = lerp(a.y - 10, b.y - 10, s);
        cl.facing = "left"; cl.expr = "exclaim"; cl.motion = true;
      } else {
        const tp = pp(420);
        cl.x = tp.x + 30; cl.y = tp.y - 10 + Math.sin(f * 0.15) * 4;
        cl.facing = "left"; cl.expr = "heart"; cl.mood = "happy";
      }
      if (f >= 480 && f < 515) { // everyone bows to everyone — no winner
        const bow = Math.abs(Math.sin((f - 480) * 0.1)) * 0.12;
        pl.sy = 1 - bow;
        for (const g of ghosts) g.sy = 1 - bow;
      }
      if (f >= 515) {
        pl.mood = "happy"; pl.expr = "heart";
        for (const g of ghosts) { g.mood = "happy"; g.expr = "heart"; }
        pl.sy = 1 - Math.abs(Math.sin(f * 0.25)) * 0.08;
      }
    }
    return inst("Dark Tag", "cave", 540, actors, update, (c, f) => {
      const route = dotRoute(f, 120, 300, TAG_DOTS.length);
      tagDotsOverlay(c, f, route.eaten, pl.x, pl.y, route.eaten / TAG_DOTS.length);
    }, { darkness: 0 });
  }

  function tagLitCave() { // 10: cave fully lit from the start; tag is easy; confidence lesson
    const pl = P(100, GY - 40);
    const ghosts = TAG_GHOSTS.map((v) => G(v, 500, GY - 70));
    const actors = [pl].concat(ghosts);
    const times = [200, 240, 280, 320]; // quick, playful tags in the light
    const gpos = (k) => tagSneak(TAG_GHOSTS[k], times[k]);
    function update(f) {
      reset(actors);
      // player was nervous — but the cave is bright; ghosts wave him on
      let px = 100, py = GY - 40, moving = false;
      if (f < 140) { px = 100 + (f % 40 < 20 ? 6 : -6); moving = f % 40 < 20; }
      else if (f < 340) {
        const tw = tagWalk(f, times, [100, GY - 40], gpos);
        px = tw.x; py = tw.y; moving = tw.moving;
      } else { px = gpos(3)[0]; py = gpos(3)[1]; }
      pl.x = px; pl.y = py;
      pl.facing = f >= 140 ? "left" : "right";
      pl.motion = moving;
      pl.expr = f < 140 ? "sweat" : (f < 170 ? "lightbulb" : (f >= 340 ? null : "exclaim")); // fear -> realize -> play
      if (f >= 140) pl.mood = "happy";
      for (let i = 0; i < 4; i++) tagGhostCommon(ghosts[i], TAG_GHOSTS[i], f, times[i], pl.x);
      // ghosts are playful in the light even before being tagged
      if (f < 340) {
        for (const g of ghosts) {
          g.mood = "happy";
          g.expr = Math.sin(f * 0.2 + g.v) > 0.3 ? "exclaim" : null;
          g.sy = 1 - Math.abs(Math.sin(f * 0.2 + g.v)) * 0.06;
        }
      }
      if (f >= 360 && f < 440) { // group laugh
        for (const g of ghosts) { g.mood = "happy"; g.expr = Math.sin(f * 0.3) > 0 ? "exclaim" : "heart"; g.sy = 1 - Math.abs(Math.sin(f * 0.25)) * 0.08; }
        pl.mood = "happy"; pl.expr = Math.sin(f * 0.3 + 1) > 0 ? "exclaim" : "heart";
      }
      if (f >= 460) { const bow = Math.abs(Math.sin((f - 460) * 0.1)) * 0.12; pl.sy = 1 - bow; for (const g of ghosts) g.sy = 1 - bow; }
      if (f >= 500) { pl.expr = "heart"; for (const g of ghosts) g.expr = "heart"; }
    }
    return inst("Dark Tag", "cave", 540, actors, update, (c, f) => {
      // fully lit: no dark rect — just decorative glow dots and a lantern glow
      for (let i = 0; i < TAG_DOTS.length; i++) drawProp(c, "glowDot", TAG_DOTS[i][0], TAG_DOTS[i][1], f, { radius: 9, lit: true });
      drawProp(c, "lantern", pl.x + 22, pl.y - 6, f, { radius: 40 });
    }, { darkness: 0 });
  }

  const TAG_STORIES = [tagAll, tagHelp, tagCloveHide, tagAmbush, tagOrder, tagDotsOut, tagFlicker, tagReversed, tagRoundRobin, tagLitCave];
  function buildTag(V) { return TAG_STORIES[V.story](); }
  registerAnimation({ id: 7, title: "Dark Tag", scene: "cave", duration: 540, variants: VARIANTS(), build: buildTag });

  // ===================================================================
  // SB 8. HIDE-AND-SEEK IN THE HOUSE (house) — find + reform; 10 outcomes
  // ===================================================================
  const HS_DOOR = 675;
  const HS_SPOTS = [615, 660, 705, 745];
  function hsWalk(f, f0, f1, target) {
    if (f <= f0) return { x: lerp(200, HS_DOOR, easeInOutCubic(seg(f, 10, f0))), y: GY - 20, moving: f > 10 && f < f0 };
    const n = target + 1;
    const p = seg(f, f0, f1) * n;
    const idx = Math.min(target, Math.floor(p));
    const within = p - idx;
    const cx = HS_SPOTS[idx];
    const prevX = idx === 0 ? HS_DOOR : HS_SPOTS[idx - 1];
    return { x: lerp(prevX, cx, easeInOutCubic(clamp(within / 0.6, 0, 1))), y: GY - 20, moving: within < 0.6 };
  }
  function hsExit(f, f0, f1, fromX) { return lerp(fromX, 340, easeInOutCubic(seg(f, f0, f1))); }
  function peekEyes(c, f, spots) {
    for (let i = 0; i < spots.length; i++) {
      if (Math.sin(f * 0.07 + i * 2.1) <= -0.6) continue;
      drawProp(c, "glowDot", spots[i][0] - 6, spots[i][1], f, { radius: 4, lit: true });
      drawProp(c, "glowDot", spots[i][0] + 6, spots[i][1], f, { radius: 4, lit: true });
    }
  }
  function penFence(c, x0, x1) {
    c.save();
    c.strokeStyle = "rgba(200,170,120,0.8)";
    c.lineWidth = 4;
    for (let x = x0; x <= x1; x += 14) { c.beginPath(); c.moveTo(x, GY); c.lineTo(x, GY - 46); c.stroke(); }
    c.beginPath(); c.moveTo(x0, GY - 40); c.lineTo(x1, GY - 40); c.stroke();
    c.restore();
  }
  function hsDoorOverlay(c, f) { drawProp(c, "houseDoor", HS_DOOR, GY, f, {}); }

  function hideClovePen() { // 1: Clove behind the pen; shy; reform; thanks; heart
    const pl = P(200, GY - 20), cl = G(CLOVE, 745, GY - 30);
    const actors = [pl, cl];
    function update(f) {
      reset(actors);
      cl.hidden = f < 260;
      cl.facing = "left";
      if (f < 240) {
        const w = hsWalk(f, 60, 240, 2);
        pl.x = w.x; pl.y = w.y; pl.motion = w.moving;
        cl.x = 745; cl.y = GY - 30;
        if (f >= 200) pl.expr = "lightbulb";
      } else if (f < 380) {
        pl.x = lerp(HS_SPOTS[2], 715, easeInOutCubic(seg(f, 240, 270)));
        pl.y = GY - 20; pl.motion = f < 270;
        pl.expr = f >= 260 ? "exclaim" : null;
        cl.x = 745;
        cl.y = GY - 30 - (f >= 300 ? Math.abs(Math.sin((f - 300) * 0.15)) * 8 : 0);
        cl.expr = f >= 260 && f < 300 ? "exclaim" : (f >= 340 ? "heart" : null);
        cl.mood = f >= 300 ? "happy" : null;
      } else {
        const ex = hsExit(f, 380, 440, 715);
        pl.x = ex; pl.y = GY - 20; pl.motion = f < 440;
        cl.x = ex + 40; cl.y = GY - 24 + Math.sin(f * 0.12) * 3; cl.motion = f < 440;
        cl.mood = "happy"; cl.expr = "heart";
        pl.mood = "happy"; pl.expr = f >= 450 ? "heart" : null;
      }
      if (f >= 470 && f < 510) { const bow = Math.abs(Math.sin((f - 470) * 0.12)) * 0.12; pl.sy = 1 - bow; cl.sy = 1 - bow; }
    }
    return inst("House Hide-and-Seek", "house", 540, actors, update, (c, f) => {
      hsDoorOverlay(c, f);
      penFence(c, 700, 770);
      if (f < 260) peekEyes(c, f, [[630, GY - 95], [720, GY - 95]]);
    });
  }

  function hideAnglerProud() { // 2: Angler hiding poorly + proud; respects the search
    const pl = P(200, GY - 20), an = G(ANGLER, 620, GY - 34);
    const actors = [pl, an];
    function update(f) {
      reset(actors);
      an.x = 620; an.y = GY - 34; an.facing = "left";
      an.expr = "exclaim"; an.mood = "happy"; // proud of his "perfect" hideout
      an.sy = 1 + Math.sin(f * 0.1) * 0.04;
      if (f < 240) {
        const w = hsWalk(f, 60, 240, 2);
        pl.x = w.x; pl.y = w.y; pl.motion = w.moving;
      } else {
        pl.x = lerp(HS_SPOTS[2], 585, easeInOutCubic(seg(f, 240, 270)));
        pl.y = GY - 20; pl.motion = f < 270;
        pl.expr = f < 280 ? "exclaim" : (f < 380 ? "lightbulb" : "heart"); // respects the search
        if (f >= 320 && f < 370) an.sy = 1 - Math.abs(Math.sin((f - 320) * 0.12)) * 0.1; // Angler bows back
        if (f >= 380) {
          const ex = hsExit(f, 380, 440, 585);
          pl.x = ex; pl.motion = f < 440;
          an.x = ex + 44; an.y = GY - 34; an.motion = f < 440;
          an.expr = "heart"; an.mood = "happy";
          pl.mood = "happy";
        }
        if (f >= 470 && f < 510) { const bow = Math.abs(Math.sin((f - 470) * 0.12)) * 0.12; pl.sy = 1 - bow; an.sy = 1 - bow; }
      }
    }
    return inst("House Hide-and-Seek", "house", 540, actors, update, (c, f) => {
      hsDoorOverlay(c, f);
      if (f < 240) peekEyes(c, f, [[630, GY - 95], [720, GY - 95]]);
    });
  }

  function hideLumenGuide() { // 3: Lumen glows faintly in the corner; guides the player out
    const pl = P(200, GY - 20), lu = G(LUMEN, 740, GY - 90);
    const actors = [pl, lu];
    function update(f) {
      reset(actors);
      lu.facing = "left";
      lu.alpha = f < 240 ? 0.35 : 1; // faint glow until found
      lu.x = 740;
      lu.y = (f < 300 ? GY - 90 : lerp(GY - 90, GY - 70, seg(f, 300, 330))) + Math.sin(f * 0.09) * 5;
      lu.expr = f >= 240 && f < 280 ? "exclaim" : (f >= 320 ? "heart" : null);
      lu.mood = f >= 280 ? "happy" : null;
      if (f < 240) {
        const w = hsWalk(f, 60, 240, 3);
        pl.x = w.x; pl.y = w.y; pl.motion = w.moving;
        if (f >= 210) pl.expr = "lightbulb";
      } else if (f < 360) {
        pl.x = lerp(HS_SPOTS[3], 700, easeInOutCubic(seg(f, 240, 270)));
        pl.y = GY - 20; pl.motion = f < 270;
        pl.expr = f >= 240 ? "exclaim" : null;
      } else { // Lumen leads the way out, floating ahead
        const ex = hsExit(f, 360, 430, 700);
        pl.x = ex; pl.y = GY - 20; pl.motion = f < 430;
        lu.x = ex - 50; lu.y = GY - 80 + Math.sin(f * 0.12) * 5; lu.motion = f < 430;
        lu.mood = "happy"; lu.expr = "heart";
        pl.mood = "happy"; pl.expr = f >= 450 ? "heart" : null;
      }
      if (f >= 460 && f < 500) { const bow = Math.abs(Math.sin((f - 460) * 0.12)) * 0.12; pl.sy = 1 - bow; lu.sy = 1 - bow; }
    }
    return inst("House Hide-and-Seek", "house", 540, actors, update, (c, f) => {
      hsDoorOverlay(c, f);
      drawProp(c, "glowDot", lu.x, lu.y, f, { radius: 14 + Math.sin(f * 0.15) * 3, lit: true });
      if (f < 240) peekEyes(c, f, [[630, GY - 95], [720, GY - 95]]);
    });
  }

  function hideCoralPlainSight() { // 4: Coral in plain sight, statue-still; teaches the next game
    const pl = P(200, GY - 20), co = G(CORAL, 585, GY - 24);
    const actors = [pl, co];
    function update(f) {
      reset(actors);
      co.x = 585; co.y = GY - 24; co.facing = "right"; // facing away — pretending to be decor
      co.expr = null; co.mood = null;
      if (f < 160) {
        const w = hsWalk(f, 60, 160, 1); // strolls right past her
        pl.x = w.x; pl.y = w.y; pl.motion = w.moving;
      } else if (f < 240) {
        pl.x = lerp(HS_SPOTS[1], 745, easeInOutCubic(seg(f, 160, 240)));
        pl.y = GY - 20; pl.motion = true;
      } else if (f < 300) { // doubles back — notices the "decoration"
        pl.x = lerp(745, 615, easeInOutCubic(seg(f, 240, 280)));
        pl.y = GY - 20; pl.motion = f < 280;
        pl.expr = f >= 270 ? "lightbulb" : null;
        co.expr = f >= 285 ? "exclaim" : null;
        co.mood = f >= 285 ? "happy" : null;
        co.facing = "left";
      } else {
        pl.x = 615; pl.y = GY - 20;
        pl.expr = f < 380 ? "exclaim" : (f < 420 ? "lightbulb" : "heart");
        co.expr = f >= 380 ? "heart" : "exclaim";
        co.mood = "happy";
        co.facing = "left";
        if (f >= 320 && f < 380) { co.sy = 1 - Math.abs(Math.sin((f - 320) * 0.2)) * 0.1; co.motion = true; } // star pose
        if (f >= 420) { // exit together, Coral skipping proudly — she'll teach the next game
          const ex = hsExit(f, 420, 480, 615);
          pl.x = ex; pl.y = GY - 20; pl.motion = f < 480;
          co.x = ex + 42; co.y = GY - 24 - Math.abs(Math.sin(f * 0.2)) * 10; co.motion = f < 480;
          co.expr = "heart";
          pl.expr = "heart"; pl.mood = "happy";
        }
      }
    }
    return inst("House Hide-and-Seek", "house", 540, actors, update, (c, f) => {
      hsDoorOverlay(c, f);
      if (f < 285) peekEyes(c, f, [[630, GY - 95], [720, GY - 95]]);
    });
  }

  function hideGroup() { // 5: all ghosts hide together; player finds them all; team reform
    const pl = P(200, GY - 20);
    const gs = [G(ANGLER, 690, GY - 30), G(LUMEN, 715, GY - 60), G(CORAL, 740, GY - 30), G(CLOVE, 762, GY - 45)];
    const actors = [pl].concat(gs);
    const HOME = [[690, GY - 30], [715, GY - 60], [740, GY - 30], [762, GY - 45]];
    function update(f) {
      reset(actors);
      for (let i = 0; i < 4; i++) {
        const g = gs[i];
        g.hidden = f < 300;
        g.x = HOME[i][0];
        g.y = HOME[i][1] + Math.sin(f * 0.1 + i) * 3;
        g.facing = "left";
        g.expr = f >= 300 ? (f >= 340 ? "heart" : "exclaim") : null;
        g.mood = f >= 300 ? "happy" : null;
        if (f >= 340 && f < 380) g.sy = 1 - Math.abs(Math.sin((f - 340) * 0.12)) * 0.1; // team bow
        if (f >= 380) { // exit in a line
          const ex = hsExit(f, 380, 450, 720);
          g.x = ex + 40 + i * 38; g.y = HOME[i][1] + Math.sin(f * 0.15 + i) * 3;
          g.motion = f < 450; g.expr = "heart";
        }
      }
      if (f < 280) {
        const w = hsWalk(f, 60, 280, 3);
        pl.x = w.x; pl.y = w.y; pl.motion = w.moving;
        pl.expr = f >= 230 ? "sweat" : null; // finding nothing
      } else if (f < 380) {
        pl.x = lerp(HS_SPOTS[3], 700, easeInOutCubic(seg(f, 280, 310)));
        pl.y = GY - 20; pl.motion = f < 310;
        pl.expr = f >= 300 ? "exclaim" : "sweat";
        if (f >= 340 && f < 380) pl.sy = 1 - Math.abs(Math.sin((f - 340) * 0.12)) * 0.1;
      } else {
        const ex = hsExit(f, 380, 450, 700);
        pl.x = ex; pl.y = GY - 20; pl.motion = f < 450;
        pl.mood = "happy"; pl.expr = "heart";
      }
    }
    return inst("House Hide-and-Seek", "house", 540, actors, update, (c, f) => {
      hsDoorOverlay(c, f);
      if (f < 300) peekEyes(c, f, [[630, GY - 95], [720, GY - 95], [700, GY - 130]]);
    });
  }

  function hideNotFound() { // 6: not found; ghosts reveal + teach; rematch — player finds
    const pl = P(200, GY - 20);
    const gs = [G(ANGLER, 690, GY - 30), G(LUMEN, 715, GY - 60), G(CORAL, 740, GY - 30), G(CLOVE, 762, GY - 45)];
    const actors = [pl].concat(gs);
    const HOME = [[690, GY - 30], [715, GY - 60], [740, GY - 30], [762, GY - 45]];
    function update(f) {
      reset(actors);
      for (let i = 0; i < 4; i++) {
        const g = gs[i];
        // hidden until the 300 reveal; Clove hides again for the rematch (380-480)
        g.hidden = f < 300 || (i === 3 && f >= 380 && f < 480);
        g.x = HOME[i][0]; g.y = HOME[i][1] + Math.sin(f * 0.1 + i) * 3;
        g.facing = "left";
        g.expr = f >= 300 ? (f >= 340 ? "heart" : "exclaim") : null;
        g.mood = f >= 300 ? "happy" : null;
      }
      // Coral demonstrates the search method 320-380
      if (f >= 320 && f < 380) {
        const co = gs[2];
        const idx = Math.min(3, Math.floor(seg(f, 320, 380) * 4));
        co.x = HS_SPOTS[idx]; co.y = GY - 24;
        co.expr = "lightbulb"; co.motion = true;
      }
      if (f < 260) {
        const w = hsWalk(f, 60, 260, 3);
        pl.x = w.x; pl.y = w.y; pl.motion = w.moving;
      } else if (f < 300) {
        pl.x = HS_SPOTS[3]; pl.y = GY - 20;
        pl.expr = "sweat"; pl.sy = 0.85; // gives up — found nothing
      } else if (f < 380) {
        pl.x = lerp(HS_SPOTS[3], 660, easeInOutCubic(seg(f, 300, 330)));
        pl.y = GY - 20; pl.sy = 1;
        pl.expr = f >= 330 ? "lightbulb" : "exclaim"; // learns the method
      } else if (f < 480) { // rematch
        const w = hsWalk(f, 380, 480, 3);
        pl.x = w.x; pl.y = w.y; pl.motion = w.moving;
        pl.expr = f >= 450 ? "lightbulb" : null;
      } else { // found Clove
        pl.x = HS_SPOTS[3]; pl.y = GY - 20;
        pl.expr = "heart"; pl.mood = "happy";
        gs[3].expr = "heart";
        for (let i = 0; i < 3; i++) { gs[i].expr = "heart"; gs[i].x = HOME[i][0] - 20 - i * 10; }
      }
    }
    return inst("House Hide-and-Seek", "house", 540, actors, update, (c, f) => {
      hsDoorOverlay(c, f);
      if (f < 300) peekEyes(c, f, [[630, GY - 95], [720, GY - 95], [700, GY - 130]]);
      if (f >= 340 && f < 480) { // teach-hint glow on the hiding spots
        for (let i = 0; i < 4; i++) {
          if (Math.sin(f * 0.2 + i) > 0) drawProp(c, "glowDot", HOME[i][0], HOME[i][1] - 30, f, { radius: 7, lit: true });
        }
      }
    });
  }

  function hideCloveHelps() { // 7: shy but eager Clove helps search; team finds Lumen; respect
    const pl = P(200, GY - 20), cl = G(CLOVE, 240, GY - 20), lu = G(LUMEN, 745, GY - 90);
    cl.facing = "right"; lu.facing = "left";
    const actors = [pl, cl, lu];
    function update(f) {
      reset(actors);
      lu.hidden = f < 260;
      lu.facing = "left";
      lu.x = 745; lu.y = GY - 90 + Math.sin(f * 0.09) * 5;
      lu.expr = f >= 260 && f < 300 ? "exclaim" : (f >= 340 ? "heart" : null);
      lu.mood = f >= 300 ? "happy" : null;
      if (f < 240) { // both search together, Clove a step behind, eager
        const w = hsWalk(f, 60, 240, 2);
        pl.x = w.x; pl.y = w.y; pl.motion = w.moving;
        cl.x = w.x - 36; cl.y = GY - 20; cl.motion = w.moving;
        cl.facing = "right";
        cl.expr = f >= 100 ? "lightbulb" : null;
        cl.mood = f >= 100 ? "happy" : null;
      } else if (f < 380) {
        const ap = easeInOutCubic(seg(f, 240, 280));
        pl.x = lerp(HS_SPOTS[2], 710, ap); pl.y = GY - 20; pl.motion = f < 280;
        cl.x = lerp(HS_SPOTS[1], 675, ap); cl.y = GY - 20; cl.motion = f < 280;
        cl.facing = "right";
        pl.expr = f >= 240 ? "exclaim" : null;
        cl.expr = f >= 240 ? "lightbulb" : null; // they spot the corner together
        if (f >= 320 && f < 360) { const bow = Math.abs(Math.sin((f - 320) * 0.12)) * 0.12; pl.sy = 1 - bow; cl.sy = 1 - bow; }
      } else { // exit together, mutual respect
        const ex = hsExit(f, 380, 440, 700);
        pl.x = ex; pl.y = GY - 20; pl.motion = f < 440;
        cl.x = ex - 40; cl.y = GY - 20; cl.motion = f < 440;
        cl.facing = "right";
        lu.x = ex + 10; lu.y = GY - 80 + Math.sin(f * 0.12) * 5; lu.motion = f < 440;
        pl.mood = "happy"; pl.expr = f >= 460 ? "heart" : null;
        cl.mood = "happy"; cl.expr = "heart";
        lu.expr = "heart";
      }
      if (f >= 470 && f < 510) { const bow = Math.abs(Math.sin((f - 470) * 0.12)) * 0.12; pl.sy = 1 - bow; cl.sy = 1 - bow; lu.sy = 1 - bow; }
    }
    return inst("House Hide-and-Seek", "house", 540, actors, update, (c, f) => {
      hsDoorOverlay(c, f);
      if (f < 260) peekEyes(c, f, [[630, GY - 95], [720, GY - 95]]);
      if (f >= 240 && f < 280) drawProp(c, "glowDot", 745, GY - 120, f, { radius: 8, lit: true });
    });
  }

  function hideScared() { // 8: ghost found but scared (misunderstanding); player calms; reform
    const pl = P(200, GY - 20), cl = G(CLOVE, 660, GY - 30);
    const actors = [pl, cl];
    function update(f) {
      reset(actors);
      cl.facing = "left";
      if (f < 240) {
        const w = hsWalk(f, 60, 240, 2);
        pl.x = w.x; pl.y = w.y; pl.motion = w.moving;
        cl.hidden = true;
        cl.x = 660; cl.y = GY - 30;
      } else if (f < 290) { // found — but Clove is scared, backs into the corner
        const w = hsWalk(f, 60, 240, 2); // player holds at spot 2
        pl.x = HS_SPOTS[2]; pl.y = GY - 20;
        cl.hidden = false;
        cl.x = lerp(660, 745, easeInOutCubic(seg(f, 240, 290)));
        cl.y = GY - 30;
        cl.mood = "wide"; cl.expr = "sweat";
        pl.expr = "exclaim";
      } else {
        cl.hidden = false;
        // player approaches slowly, gentle and calm
        const ap = easeInOutCubic(seg(f, 290, 350));
        pl.x = lerp(HS_SPOTS[2], 720, ap); pl.y = GY - 20;
        pl.motion = f < 350;
        pl.expr = "heart"; pl.mood = "happy";
        pl.sy = 1 - Math.abs(Math.sin(f * 0.08)) * 0.04; // calm bob
        cl.x = 745; cl.y = GY - 30;
        if (f < 350) { cl.mood = "wide"; cl.expr = "sweat"; cl.facing = "left"; }
        else {
          cl.mood = "happy";
          cl.expr = f < 390 ? "exclaim" : "heart";
          cl.y = GY - 30 - (f >= 390 ? Math.abs(Math.sin((f - 390) * 0.15)) * 8 : 0); // relieved hop
          if (f >= 420) { // exit together
            const ex = hsExit(f, 420, 480, 730);
            pl.x = ex; pl.motion = f < 480;
            cl.x = ex + 40; cl.motion = f < 480;
            pl.expr = "heart"; cl.expr = "heart";
          }
        }
      }
      if (f >= 500 && f < 530) { const bow = Math.abs(Math.sin((f - 500) * 0.12)) * 0.12; pl.sy = 1 - bow; cl.sy = 1 - bow; }
    }
    return inst("House Hide-and-Seek", "house", 540, actors, update, (c, f) => {
      hsDoorOverlay(c, f);
      if (f < 240) peekEyes(c, f, [[630, GY - 95], [720, GY - 95]]);
    });
  }

  function hideEyesPortal() { // 9: ghost hides in the eyes-portal; player chases the eyes; technical
    const pl = P(200, GY - 20), gh = G(CLOVE, 700, GY - 120);
    gh.facing = "left";
    const actors = [pl, gh];
    const PORTAL = [700, GY - 120];
    function eyesPos(f) {
      const p = easeInOutCubic(seg(f, 240, 340));
      return [lerp(PORTAL[0], 180, p), GY - 120 + Math.sin(f * 0.12) * 24 + p * 40];
    }
    function update(f) {
      reset(actors);
      gh.hidden = f < 340;
      gh.facing = "left";
      pl.facing = "right";
      const ep = eyesPos(Math.min(f, 340));
      gh.x = ep[0]; gh.y = ep[1] + 20;
      gh.expr = f >= 340 ? (f >= 380 ? "heart" : "exclaim") : null;
      gh.mood = f >= 340 ? "happy" : null;
      if (f < 220) {
        const w = hsWalk(f, 60, 220, 3);
        pl.x = w.x; pl.y = w.y; pl.motion = w.moving;
        if (f >= 190) pl.expr = "lightbulb"; // spots the portal stirring
      } else if (f < 340) { // chases the floating eyes
        const ep2 = eyesPos(f);
        pl.x = ep2[0] - 45; pl.y = GY - 20;
        pl.motion = true;
        pl.expr = "exclaim";
        pl.facing = "left";
      } else { // corners the ghost; reform
        pl.x = 135; pl.y = GY - 20;
        pl.expr = f >= 380 ? "heart" : "exclaim";
        pl.mood = f >= 360 ? "happy" : null;
        if (f >= 400) { // victory hops together
          pl.sy = 1 - Math.abs(Math.sin(f * 0.2)) * 0.1;
          gh.sy = 1 - Math.abs(Math.sin(f * 0.2 + 1)) * 0.1;
        }
        if (f >= 460 && f < 500) { const bow = Math.abs(Math.sin((f - 460) * 0.12)) * 0.12; pl.sy = 1 - bow; gh.sy = 1 - bow; }
        if (f >= 500) { pl.expr = "heart"; gh.expr = "heart"; }
      }
    }
    return inst("House Hide-and-Seek", "house", 540, actors, update, (c, f) => {
      hsDoorOverlay(c, f);
      drawProp(c, "eyesPortal", PORTAL[0], PORTAL[1], f, {});
      if (f >= 240 && f < 340) { // the escaping eyes
        const ep = eyesPos(f);
        drawProp(c, "glowDot", ep[0] - 7, ep[1], f, { radius: 5, lit: true });
        drawProp(c, "glowDot", ep[0] + 7, ep[1], f, { radius: 5, lit: true });
      } else if (f < 240) {
        peekEyes(c, f, [[630, GY - 95], [720, GY - 95]]);
      }
    });
  }

  function hideMutual() { // 10: player finds the ghost, then the ghost finds the player
    const pl = P(200, GY - 20), cl = G(CLOVE, 745, GY - 60);
    cl.facing = "left";
    const actors = [pl, cl];
    function update(f) {
      reset(actors);
      cl.facing = "left";
      // phase 1: player finds Clove (220) — Clove hidden until found
      cl.hidden = f < 220;
      cl.x = 745; cl.y = GY - 60 + Math.sin(f * 0.09) * 4;
      cl.expr = f >= 220 && f < 260 ? "exclaim" : (f >= 460 ? "exclaim" : (f >= 300 ? "heart" : null));
      cl.mood = f >= 260 || f >= 460 ? "happy" : null;
      if (f < 200) {
        const w = hsWalk(f, 60, 200, 2);
        pl.x = w.x; pl.y = w.y; pl.motion = w.moving;
      } else if (f < 320) {
        pl.x = lerp(HS_SPOTS[2], 720, easeInOutCubic(seg(f, 200, 230)));
        pl.y = GY - 20; pl.motion = f < 230;
        pl.expr = f >= 220 ? "exclaim" : null;
        if (f >= 260 && f < 300) pl.expr = "heart";
        if (f >= 240 && f < 280) cl.y = GY - 60 - Math.abs(Math.sin((f - 240) * 0.15)) * 8; // reform hop
      } else if (f < 460) {
        // phase 2: player hides behind the pen; Clove searches
        if (f < 360) {
          pl.x = lerp(720, 750, easeInOutCubic(seg(f, 320, 360)));
          pl.y = GY - 24; pl.motion = true;
          pl.hidden = false;
          cl.x = lerp(745, 700, seg(f, 320, 360)); // Clove plays search leader
          cl.facing = "left";
        } else {
          pl.x = 750; pl.y = GY - 24;
          pl.hidden = f < 460;
          // Clove checks spots, then notices the pen
          if (f < 430) {
            const p = seg(f, 360, 430) * 3;
            const idx = Math.min(2, Math.floor(p));
            const within = p - idx;
            const cx = [705, 660, 615][idx];
            const prevX = idx === 0 ? 700 : [705, 660, 615][idx - 1];
            cl.x = lerp(prevX, cx, easeInOutCubic(clamp(within / 0.6, 0, 1)));
            cl.y = GY - 20; cl.motion = within < 0.6;
            cl.expr = null;
          } else {
            cl.x = lerp(615, 715, easeInOutCubic(seg(f, 430, 455)));
            cl.y = GY - 20; cl.motion = f < 455;
            cl.expr = f >= 445 ? "lightbulb" : null; // spots the pen
          }
        }
      } else { // found! mutual delight
        pl.hidden = false;
        pl.x = 750; pl.y = GY - 24;
        cl.x = 715; cl.y = GY - 30;
        cl.facing = "left";
        pl.expr = "exclaim"; cl.expr = "exclaim";
        pl.mood = "happy"; cl.mood = "happy";
        if (f >= 480) { pl.expr = "heart"; cl.expr = "heart"; }
        if (f >= 500 && f < 530) { const bow = Math.abs(Math.sin((f - 500) * 0.12)) * 0.12; pl.sy = 1 - bow; cl.sy = 1 - bow; }
      }
    }
    return inst("House Hide-and-Seek", "house", 540, actors, update, (c, f) => {
      hsDoorOverlay(c, f);
      penFence(c, 720, 780);
      if (f < 220) peekEyes(c, f, [[630, GY - 95], [720, GY - 95]]);
    });
  }

  const HS_STORIES = [hideClovePen, hideAnglerProud, hideLumenGuide, hideCoralPlainSight, hideGroup, hideNotFound, hideCloveHelps, hideScared, hideEyesPortal, hideMutual];
  function buildHS(V) { return HS_STORIES[V.story](); }
  registerAnimation({ id: 8, title: "House Hide-and-Seek", scene: "house", duration: 540, variants: VARIANTS(), build: buildHS });

  // ===================================================================
  // SB 9. JUMP-ROPE (beach) — rhythm + team play; 10 outcomes
  // Rope geometry: jumpRope lift = |sin(phase)|*height, so a hop of
  // amp*|cos(phase)| peaks exactly when the rope sweeps the ground.
  // ===================================================================
  const JR_ROPE_Y = GY - 10;
  function jrRope(c, f, x1, x2, phase, opts) {
    drawProp(c, "jumpRope", x1, JR_ROPE_Y, f, Object.assign({ x2: x2, phase: phase, height: 70 }, opts || {}));
  }
  function jrHopY(f, phase, amp) { return amp * Math.abs(Math.cos(phase)); }
  function jrSquash(a, phase) { const s = Math.abs(Math.sin(phase)) * 0.06; a.sx = 1 + s; a.sy = 1 - s; }
  function jrWalk(f, f0, f1, fromX, toX) {
    const p = easeInOutCubic(seg(f, f0, f1));
    return { x: lerp(fromX, toX, p), moving: f > f0 && f < f1 };
  }

  function jrLearnLead() { // 1: learn from Coral, lead the line, team jumps, heart
    const pl = P(360, GY - 20), an = G(ANGLER, 400, GY - 20), co = G(CORAL, 480, GY - 20), cl = G(CLOVE, 560, GY - 20), lu = G(LUMEN, 640, GY - 20);
    const actors = [pl, an, co, cl, lu];
    function update(f) {
      reset(actors);
      const ph = f * 0.12;
      // defaults: turners anchor the rope from f=30; Lumen waits off-stage
      an.x = 400; an.y = GY - 20 - Math.abs(Math.sin(f * 0.18)) * 4; an.motion = f >= 30; an.facing = "right";
      an.expr = f >= 480 ? "heart" : null; an.mood = f >= 480 ? "happy" : null;
      cl.x = 560; cl.y = GY - 20 - Math.abs(Math.sin(f * 0.18 + 2)) * 4; cl.motion = f >= 30; cl.facing = "left";
      cl.expr = f >= 480 ? "heart" : null; cl.mood = f >= 480 ? "happy" : null;
      lu.x = 640; lu.y = GY - 20; lu.facing = "left";
      lu.expr = f >= 480 ? "heart" : null; lu.mood = f >= 480 ? "happy" : null;
      // Coral: demo jumper 0-60, coach at the side, rejoins the line at 360
      if (f < 60) {
        co.x = 480; co.y = GY - 20 - jrHopY(f, ph, 40); co.motion = true; jrSquash(co, ph);
        co.facing = "left"; co.mood = "happy"; co.expr = "lightbulb";
      } else if (f < 360) {
        co.x = lerp(480, 340, seg(f, 60, 90));
        co.y = GY - 20 - jrHopY(f, ph, 40 * (1 - seg(f, 60, 80))); // eases down from her demo
        co.facing = "right";
        co.mood = "happy"; co.expr = f >= 120 ? "heart" : "lightbulb";
      } else {
        const reAmp = 38 * seg(f, 360, 385);
        co.x = lerp(340, 530, seg(f, 360, 390)); co.y = GY - 20 - jrHopY(f, ph, reAmp); co.motion = reAmp > 1;
        if (reAmp > 1) jrSquash(co, ph);
        co.facing = "left";
        co.mood = "happy"; co.expr = f >= 480 ? "heart" : null;
      }
      // player: watch, learn, lead the line, team, bow
      if (f < 60) {
        pl.x = 360; pl.y = GY - 20; pl.facing = "right";
        pl.expr = f >= 40 ? "lightbulb" : "sweat";
      } else if (f < 240) {
        pl.x = lerp(360, 480, seg(f, 60, 90)); pl.facing = "right";
        const wobble = f < 90 ? 0 : (f < 120 ? 22 : lerp(22, 42, seg(f, 120, 150)));
        pl.y = GY - 20 - jrHopY(f, ph, wobble); pl.motion = f > 90 && wobble > 1;
        jrSquash(pl, ph);
        if (f >= 100 && f < 120) pl.sy = 0.85; // near-trip wobble
        pl.expr = f < 100 ? null : (f < 120 ? "sweat" : (f < 170 ? "lightbulb" : null));
        pl.mood = f >= 170 ? "happy" : null;
      } else if (f < 360) { // leads the rhythm line — Lumen walks in and syncs
        pl.x = lerp(480, 450, seg(f, 240, 270)); pl.y = GY - 20 - jrHopY(f, ph, 40); pl.motion = true; jrSquash(pl, ph);
        pl.mood = "happy";
        const w = jrWalk(f, 240, 275, 640, 510);
        const luAmp = 38 * seg(f, 275, 295);
        lu.x = w.x; lu.y = GY - 20 - jrHopY(f, ph, luAmp);
        lu.motion = w.moving || luAmp > 1;
        if (luAmp > 1) jrSquash(lu, ph);
        lu.expr = f >= 275 ? "lightbulb" : null; lu.mood = f >= 275 ? "happy" : null;
      } else { // team jumps together, then bow
        pl.x = lerp(450, 440, seg(f, 360, 390)); pl.y = GY - 20 - jrHopY(f, ph, 38); pl.motion = f < 420; jrSquash(pl, ph);
        lu.x = lerp(510, 500, seg(f, 360, 390)); lu.y = GY - 20 - jrHopY(f, ph, 38); lu.motion = f < 420; jrSquash(lu, ph);
        pl.mood = "happy"; lu.mood = "happy";
        pl.expr = f >= 480 ? "heart" : null; lu.expr = f >= 480 ? "heart" : null;
        if (f >= 430 && f < 470) { const bow = Math.abs(Math.sin((f - 430) * 0.12)) * 0.12; pl.sy = 1 - bow; lu.sy = 1 - bow; co.sy = 1 - bow; an.sy = 1 - bow; cl.sy = 1 - bow; }
        if (f >= 470) { an.expr = "heart"; cl.expr = "heart"; co.expr = "heart"; }
      }
    }
    return inst("Jump Rope", "beach", 540, actors, update, (c, f) => {
      if (f >= 30) jrRope(c, f, 400, 560, f * 0.12);
    });
  }

  function jrTripRematch() { // 2: player trips; Coral shows technique; rematch clean
    const pl = P(480, GY - 20), an = G(ANGLER, 400, GY - 20), co = G(CORAL, 340, GY - 20), cl = G(CLOVE, 560, GY - 20);
    const actors = [pl, an, co, cl];
    function update(f) {
      reset(actors);
      const ph = f * 0.12;
      an.x = 400; an.y = GY - 20 - Math.abs(Math.sin(f * 0.18)) * 4; an.motion = true; an.facing = "right";
      cl.x = 560; cl.y = GY - 20 - Math.abs(Math.sin(f * 0.18 + 2)) * 4; cl.motion = true; cl.facing = "left";
      an.expr = f >= 490 ? "heart" : null; cl.expr = f >= 490 ? "heart" : null;
      an.mood = f >= 490 ? "happy" : null; cl.mood = f >= 490 ? "happy" : null;
      // Coral: coach at the side; demos clean technique 180-260
      if (f >= 180 && f < 260) {
        co.x = 490; co.y = GY - 20 - jrHopY(f, ph, 44); co.motion = true; jrSquash(co, ph);
        co.facing = "left"; co.mood = "happy"; co.expr = "lightbulb";
      } else {
        co.x = f >= 260 ? lerp(490, 340, seg(f, 260, 290)) : 340;
        co.y = GY - 20 - (f >= 260 && f < 285 ? jrHopY(f, ph, 44 * (1 - seg(f, 260, 285))) : 0);
        co.facing = "right";
        co.mood = "happy"; co.expr = f >= 260 ? (f >= 490 ? "heart" : "lightbulb") : null;
      }
      // player: jump, trip, get up, rematch
      if (f < 150) {
        pl.x = 480; pl.y = GY - 20 - jrHopY(f, ph, 40); pl.motion = true; jrSquash(pl, ph);
      } else if (f < 180) { // trip!
        pl.x = 480; pl.y = lerp(GY - 20, GY - 6, seg(f, 150, 162));
        pl.sy = 0.55; pl.sx = 1.3;
        pl.expr = "sweat"; pl.mood = "wide";
      } else if (f < 260) { // gets up, watches Coral's demo
        pl.x = lerp(480, 420, seg(f, 180, 205)); pl.y = lerp(GY - 6, GY - 20, seg(f, 180, 205));
        pl.motion = f < 205;
        pl.expr = f >= 210 ? "lightbulb" : "sweat";
        pl.sy = lerp(0.55, 1, seg(f, 180, 205)); pl.sx = lerp(1.3, 1, seg(f, 180, 205));
      } else if (f < 420) { // rematch — clean
        pl.x = lerp(420, 480, seg(f, 260, 290));
        const amp = (30 + seg(f, 290, 400) * 16) * seg(f, 260, 285);
        pl.y = GY - 20 - jrHopY(f, ph, amp); pl.motion = amp > 1; jrSquash(pl, ph);
        pl.expr = f >= 290 ? (Math.abs(Math.cos(ph)) > 0.9 ? "exclaim" : null) : "lightbulb";
        pl.mood = "happy";
      } else { // celebration bow
        pl.x = 480; pl.y = GY - 20 - jrHopY(f, ph, 46 * (1 - seg(f, 420, 445)));
        pl.mood = "happy"; pl.expr = f >= 490 ? "heart" : "exclaim";
        if (f >= 440 && f < 480) { const bow = Math.abs(Math.sin((f - 440) * 0.12)) * 0.12; pl.sy = 1 - bow; an.sy = 1 - bow; cl.sy = 1 - bow; co.sy = 1 - bow; }
      }
    }
    return inst("Jump Rope", "beach", 540, actors, update, (c, f) => {
      if (f >= 150 && f < 180) jrRope(c, f, 400, 560, f * 0.02, { height: 5 }); // tangled
      else jrRope(c, f, 400, 560, f * 0.12);
      if (f >= 152 && f < 178) drawDustPuff(c, 480, GY, seg(f, 152, 178), "#e6d8ae");
    });
  }

  function jrCloveLate() { // 3: shy Clove joins late, syncs perfectly; surprise joy
    const pl = P(480, GY - 20), an = G(ANGLER, 400, GY - 20), co = G(CORAL, 560, GY - 20), cl = G(CLOVE, 640, GY - 20);
    const actors = [pl, an, co, cl];
    function update(f) {
      reset(actors);
      const ph = f * 0.12;
      an.x = 400; an.y = GY - 20 - Math.abs(Math.sin(f * 0.18)) * 4; an.motion = true; an.facing = "right";
      an.expr = f >= 500 ? "heart" : null; an.mood = f >= 500 ? "happy" : null;
      co.x = 560; co.y = GY - 20 - Math.abs(Math.sin(f * 0.18 + 2)) * 4; co.motion = true; co.facing = "left";
      co.expr = f >= 500 ? "heart" : null; co.mood = f >= 500 ? "happy" : null;
      // Clove: shy watcher, approaches, syncs
      if (f < 240) {
        cl.x = 640; cl.y = GY - 20 - Math.abs(Math.sin(f * 0.1)) * 3; cl.facing = "left";
        cl.expr = "sweat"; cl.mood = "wide";
      } else if (f < 330) {
        // two-stage approach with a hesitation at 580
        if (f < 280) { const w = jrWalk(f, 240, 280, 640, 580); cl.x = w.x; cl.y = GY - 20; cl.motion = w.moving; }
        else { cl.x = 580; cl.y = GY - 20; cl.sy = 1 - Math.abs(Math.sin(f * 0.15)) * 0.06; }
        cl.facing = "left";
        if (f >= 285) { const w2 = jrWalk(f, 285, 320, 580, 500); cl.x = w2.x; cl.motion = w2.moving; }
        cl.expr = f >= 300 ? "lightbulb" : "sweat";
        cl.mood = f >= 320 ? null : "wide";
      } else {
        const clAmp = 40 * seg(f, 340, 360);
        cl.x = 500; cl.y = GY - 20 - jrHopY(f, ph, clAmp); cl.motion = clAmp > 1;
        if (clAmp > 1) jrSquash(cl, ph);
        cl.facing = "left";
        cl.expr = f >= 350 && f < 390 ? "exclaim" : (f >= 390 ? "heart" : null);
        cl.mood = f >= 350 ? "happy" : null;
      }
      // player: jumps, makes room for Clove, team + bow
      if (f < 300) {
        pl.x = 480; pl.y = GY - 20 - jrHopY(f, ph, 42); pl.motion = true; jrSquash(pl, ph);
        pl.mood = "happy";
        pl.expr = f >= 240 ? "lightbulb" : null; // notices Clove creeping in
      } else if (f < 420) {
        pl.x = lerp(480, 450, seg(f, 300, 330));
        pl.y = GY - 20 - jrHopY(f, ph, 40); pl.motion = true; jrSquash(pl, ph);
        pl.mood = "happy"; pl.expr = null;
      } else {
        const rest = 40 * (1 - seg(f, 420, 440));
        pl.x = lerp(450, 460, seg(f, 420, 450)); pl.y = GY - 20 - jrHopY(f, ph, rest);
        pl.mood = "happy"; pl.expr = f >= 500 ? "heart" : null;
        cl.x = lerp(500, 520, seg(f, 420, 450)); cl.y = GY - 20 - jrHopY(f, ph, rest);
        cl.mood = "happy"; cl.expr = f >= 500 ? "heart" : null;
        if (f >= 490 && f < 525) { const bow = Math.abs(Math.sin((f - 490) * 0.12)) * 0.12; pl.sy = 1 - bow; cl.sy = 1 - bow; an.sy = 1 - bow; co.sy = 1 - bow; }
      }
    }
    return inst("Jump Rope", "beach", 540, actors, update, (c, f) => {
      jrRope(c, f, 400, 560, f * 0.12);
    });
  }

  function jrAnglerRace() { // 4: Angler races the player; player wins; Angler respects the rhythm
    const pl = P(350, GY - 20), an = G(ANGLER, 400, GY - 20), co = G(CORAL, 250, GY - 20), cl = G(CLOVE, 760, GY - 20);
    const actors = [pl, an, co, cl];
    function update(f) {
      reset(actors);
      const rp = f * 0.18; // fast race-hop phase
      // positions: race right, Angler fades, player sprints past
      const anX = f < 60 ? 400 : 400 + Math.min(f - 60, 200) * 1.0 + (f > 260 ? Math.min(f - 260, 40) * 0.5 : 0);
      const plX = f < 60 ? 350 : 350 + Math.min(f - 60, 240) * 1.0 + (f > 300 ? Math.min(f - 300, 60) * 2.5 : 0);
      an.x = f >= 400 ? lerp(620, 590, seg(f, 400, 460)) : anX;
      pl.x = f >= 400 ? lerp(740, 640, seg(f, 400, 460)) : plX;
      an.y = GY - 20; pl.y = GY - 20;
      an.facing = "right"; pl.facing = "right";
      co.x = f >= 400 ? lerp(250, 500, seg(f, 400, 460)) : 250;
      cl.x = f >= 400 ? lerp(760, 700, seg(f, 400, 460)) : 760;
      co.y = GY - 20; cl.y = GY - 20;
      co.facing = "right"; cl.facing = "left";
      co.expr = f >= 525 ? "heart" : null; cl.expr = f >= 525 ? "heart" : null;
      co.mood = f >= 525 ? "happy" : null; cl.mood = f >= 525 ? "happy" : null;
      if (f >= 60 && f < 300) { // race hops
        an.y = GY - 20 - jrHopY(f, rp, 34); an.motion = true; jrSquash(an, rp);
        pl.y = GY - 20 - jrHopY(f, rp, 34); pl.motion = true; jrSquash(pl, rp);
        an.expr = f >= 260 ? "sweat" : null;
        pl.expr = f >= 280 ? "exclaim" : null;
        pl.mood = f >= 280 ? "happy" : null;
      } else if (f >= 300 && f < 360) { // Angler gassed; player sprints ahead
        an.y = GY - 14; an.sy = 1 - Math.abs(Math.sin(f * 0.25)) * 0.12; an.expr = "sweat"; an.mood = "wide";
        pl.y = GY - 20 - jrHopY(f, rp, 30); pl.motion = true; jrSquash(pl, rp);
        pl.expr = "exclaim"; pl.mood = "happy";
      } else if (f < 400) { // player victory hops; Angler spent
        pl.y = GY - 20 - Math.abs(Math.sin(f * 0.2)) * 20; pl.motion = true;
        pl.expr = "exclaim"; pl.mood = "happy";
        an.y = GY - 14; an.sy = 1 - Math.abs(Math.sin(f * 0.25)) * 0.1; an.expr = "sweat";
      } else { // gather; Coral + Clove rope it; player and recovering Angler jump together
        const ph2 = f * 0.12;
        an.y = GY - 20 - jrHopY(f, ph2, 28 + seg(f, 460, 520) * 8); an.motion = f >= 460; an.facing = "left";
        if (f >= 460) jrSquash(an, ph2);
        pl.x = 640; pl.y = GY - 20 - jrHopY(f, ph2, 36); pl.motion = f >= 460; pl.facing = "left";
        if (f >= 460) jrSquash(pl, ph2);
        an.expr = f >= 440 ? (f >= 525 ? "heart" : "lightbulb") : "sweat"; // learns to love the rhythm
        an.mood = f >= 460 ? "happy" : null;
        pl.expr = f >= 525 ? "heart" : null; pl.mood = "happy";
        co.motion = f >= 460; cl.motion = f >= 460;
        co.facing = "right"; cl.facing = "left";
        co.y = GY - 20 - Math.abs(Math.sin(f * 0.18)) * 4; cl.y = GY - 20 - Math.abs(Math.sin(f * 0.18 + 2)) * 4;
      }
    }
    return inst("Jump Rope", "beach", 540, actors, update, (c, f) => {
      if (f >= 460) jrRope(c, f, 500, 700, f * 0.12);
    });
  }

  function jrGlowRope() { // 5: Lumen's glow rope; player jumps in sync with the light
    const pl = P(480, GY - 20), an = G(ANGLER, 400, GY - 20), lu = G(LUMEN, 640, GY - 20), co = G(CORAL, 340, GY - 20), cl = G(CLOVE, 620, GY - 20);
    const actors = [pl, an, lu, co, cl];
    function update(f) {
      reset(actors);
      const ph = f * 0.12;
      an.x = 400; an.y = GY - 20 - Math.abs(Math.sin(f * 0.18)) * 4; an.motion = f >= 40; an.facing = "right";
      an.expr = f >= 490 ? "heart" : null; an.mood = f >= 490 ? "happy" : null;
      // Lumen floats to the right rope-end and glows
      const lw = jrWalk(f, 20, 60, 640, 560);
      lu.x = lw.x; lu.y = GY - 20 + Math.sin(f * 0.1) * 4; lu.motion = lw.moving; lu.facing = "left";
      lu.expr = f >= 490 ? "heart" : "lightbulb"; lu.mood = "happy";
      // Coral + Clove cheer at the sides, join the line at 300
      if (f >= 300) {
        co.x = f < 330 ? lerp(340, 450, seg(f, 300, 330)) : 450;
        co.y = GY - 20 - (f >= 330 ? jrHopY(f, ph, 38) : 0); co.motion = f >= 330;
        if (f >= 330) jrSquash(co, ph);
        co.facing = "left";
        co.mood = "happy"; co.expr = f >= 490 ? "heart" : "lightbulb";
      } else {
        co.x = 340; co.y = GY - 20 - (f >= 120 ? Math.abs(Math.sin(f * 0.15)) * 6 : 0); co.facing = "right";
        co.mood = "happy"; co.expr = f >= 490 ? "heart" : null;
      }
      cl.x = 620; cl.y = GY - 20 - (f >= 120 ? Math.abs(Math.sin(f * 0.15 + 1)) * 6 : 0); cl.facing = "left";
      cl.mood = "happy"; cl.expr = f >= 490 ? "heart" : null;
      // player syncs with the glow pulse
      if (f < 430) {
        pl.x = lerp(480, 470, seg(f, 300, 330));
        pl.y = GY - 20 - jrHopY(f, ph, 42); pl.motion = f >= 60; jrSquash(pl, ph);
        pl.mood = "happy";
        pl.expr = f >= 60 && f < 100 ? "lightbulb" : (f >= 200 && f < 240 ? "exclaim" : null);
      } else {
        pl.x = 470; pl.y = GY - 20;
        pl.mood = "happy"; pl.expr = f >= 490 ? "heart" : "exclaim";
      }
      if (f >= 440 && f < 480) { const bow = Math.abs(Math.sin((f - 440) * 0.12)) * 0.12; pl.sy = 1 - bow; co.sy = 1 - bow; an.sy = 1 - bow; lu.sy = 1 - bow; cl.sy = 1 - bow; }
    }
    return inst("Jump Rope", "beach", 540, actors, update, (c, f) => {
      if (f >= 40) {
        jrRope(c, f, 400, 560, f * 0.12, { color: "#ffd98a" });
        // light trail along the rope + sync glow under the jumper
        const lift = Math.abs(Math.sin(f * 0.12)) * 70;
        for (let t = 0.25; t <= 0.75; t += 0.25) {
          drawProp(c, "glowDot", lerp(400, 560, t), JR_ROPE_Y - 2 * t * (1 - t) * lift, f, { radius: 5, lit: true });
        }
        const hopNorm = Math.abs(Math.cos(f * 0.12));
        drawProp(c, "glowDot", 480, GY - 26, f, { radius: 6 + hopNorm * 12, lit: true });
        drawProp(c, "glowDot", lu.x, lu.y - 10, f, { radius: 12 + Math.sin(f * 0.15) * 3, lit: true });
      }
    });
  }

  function jrTeaches() { // 6: player teaches shy Clove; ghost learns; mutual respect
    const pl = P(480, GY - 20), cl = G(CLOVE, 640, GY - 20), an = G(ANGLER, 400, GY - 20), co = G(CORAL, 560, GY - 20);
    const actors = [pl, cl, an, co];
    function update(f) {
      reset(actors);
      const ph = f * 0.12;
      an.x = 400; an.y = GY - 20 - Math.abs(Math.sin(f * 0.18)) * 4; an.motion = f >= 30; an.facing = "right";
      an.expr = f >= 500 ? "heart" : null; an.mood = f >= 500 ? "happy" : null;
      co.x = 560; co.y = GY - 20 - Math.abs(Math.sin(f * 0.18 + 2)) * 4; co.motion = f >= 30; co.facing = "left";
      co.expr = f >= 500 ? "heart" : null; co.mood = f >= 500 ? "happy" : null;
      // Clove: shy watcher -> student -> synced partner
      if (f < 200) {
        const w = jrWalk(f, 60, 120, 640, 570);
        cl.x = w.x; cl.y = GY - 20 - (f >= 120 ? Math.abs(Math.sin(f * 0.1)) * 3 : 0); cl.motion = w.moving;
        cl.facing = "left";
        cl.expr = f >= 140 ? "lightbulb" : "sweat"; cl.mood = f >= 140 ? "happy" : "wide";
      } else if (f < 300) {
        // tries: wobbly hops, trips at 260-280, then gets the idea
        cl.x = f < 230 ? lerp(570, 480, seg(f, 200, 230)) : 480;
        if (f >= 230 && f < 260) {
          const amp = 22 * seg(f, 230, 245) * (1 - seg(f, 248, 258));
          cl.y = GY - 20 - jrHopY(f, ph, amp); cl.motion = amp > 1; jrSquash(cl, ph);
        } else if (f >= 260 && f < 280) { cl.y = lerp(GY - 20, GY - 8, seg(f, 260, 270)); cl.sy = 0.6; cl.sx = 1.25; cl.expr = "sweat"; cl.mood = "wide"; }
        else { cl.y = lerp(GY - 8, GY - 20, seg(f, 280, 295)); cl.expr = f >= 280 ? "lightbulb" : "sweat"; cl.mood = f >= 280 ? "happy" : null; }
        cl.facing = "left";
      } else if (f < 340) { // slow demo together
        cl.x = lerp(480, 500, seg(f, 300, 330)); cl.y = GY - 20 - jrHopY(f, ph, 26 * seg(f, 300, 320)); cl.motion = f >= 320;
        if (f >= 320) jrSquash(cl, ph);
        cl.facing = "left"; cl.mood = "happy"; cl.expr = "lightbulb";
      } else {
        const amp = lerp(26, 40, seg(f, 340, 370));
        cl.x = lerp(500, 510, seg(f, 340, 370)); cl.y = GY - 20 - jrHopY(f, ph, amp); cl.motion = f < 440;
        jrSquash(cl, ph);
        cl.facing = "left"; cl.mood = "happy";
        cl.expr = f >= 380 && f < 430 ? "exclaim" : (f >= 430 ? "heart" : null);
      }
      // player: demo, coach, demo-slow, sync, bow
      if (f < 60) {
        pl.x = 480; pl.y = GY - 20 - Math.abs(Math.sin(f * 0.15)) * 6; pl.motion = true;
        pl.expr = f >= 40 ? "lightbulb" : null;
      } else if (f < 240) { // clean demo, then eases to the ground
        pl.x = 480;
        const amp = 44 * (1 - seg(f, 200, 220));
        pl.y = GY - 20 - jrHopY(f, ph, amp); pl.motion = amp > 1; jrSquash(pl, ph);
        pl.mood = "happy"; pl.expr = f >= 60 && f < 120 ? "lightbulb" : null;
      } else if (f < 340) { // coaches from the side, then slow demo
        pl.x = lerp(480, 460, seg(f, 240, 270));
        pl.y = GY - 20 - jrHopY(f, ph, 26 * seg(f, 240, 300)); pl.motion = f >= 300;
        if (f >= 300) jrSquash(pl, ph);
        pl.mood = "happy"; pl.expr = f < 300 ? "lightbulb" : null;
      } else {
        const amp = lerp(26, 40, seg(f, 340, 370));
        pl.x = lerp(460, 450, seg(f, 340, 370)); pl.y = GY - 20 - jrHopY(f, ph, amp); pl.motion = f < 440;
        jrSquash(pl, ph);
        pl.mood = "happy"; pl.expr = f >= 380 && f < 430 ? "exclaim" : (f >= 430 ? "heart" : null);
      }
      if (f >= 440 && f < 490) { const bow = Math.abs(Math.sin((f - 440) * 0.12)) * 0.12; pl.sy = 1 - bow; cl.sy = 1 - bow; an.sy = 1 - bow; co.sy = 1 - bow; }
      if (f >= 490) { an.expr = "heart"; co.expr = "heart"; }
    }
    return inst("Jump Rope", "beach", 540, actors, update, (c, f) => {
      jrRope(c, f, 400, 560, f * 0.12);
    });
  }

  function jrGhostTeam() { // 7: two ghosts turn, one jumps; player joins; team rhythm
    const pl = P(340, GY - 20), an = G(ANGLER, 400, GY - 20), co = G(CORAL, 560, GY - 20), lu = G(LUMEN, 480, GY - 20), cl = G(CLOVE, 640, GY - 20);
    const actors = [pl, an, co, lu, cl];
    function update(f) {
      reset(actors);
      const ph = f * 0.12;
      an.x = 400; an.y = GY - 20 - Math.abs(Math.sin(f * 0.18)) * 4; an.motion = true; an.facing = "right";
      co.x = 560; co.y = GY - 20 - Math.abs(Math.sin(f * 0.18 + 2)) * 4; co.motion = true; co.facing = "left";
      an.expr = f >= 480 ? "heart" : null; an.mood = f >= 480 ? "happy" : null;
      co.expr = f >= 480 ? "heart" : null; co.mood = f >= 480 ? "happy" : null;
      // Lumen: the star jumper 60-260, then doubles with the player
      lu.x = f >= 260 ? lerp(480, 520, seg(f, 260, 290)) : 480;
      const luAmp = 42 * seg(f, 60, 80);
      lu.y = GY - 20 - jrHopY(f, ph, luAmp); lu.motion = luAmp > 1;
      if (luAmp > 1) jrSquash(lu, ph);
      lu.facing = "left";
      lu.expr = f >= 60 ? (Math.abs(Math.cos(ph)) > 0.92 ? "exclaim" : (f >= 480 ? "heart" : null)) : "lightbulb";
      lu.mood = f >= 60 ? "happy" : null;
      // Clove cheers at the side, bounces along
      cl.x = 640; cl.y = GY - 20 - (f >= 120 ? Math.abs(Math.sin(f * 0.15 + 1)) * 7 : 0); cl.facing = "left";
      cl.mood = "happy"; cl.expr = f >= 480 ? "heart" : (f >= 260 ? "exclaim" : null);
      // player: watch, approach, join
      if (f < 120) {
        pl.x = 340; pl.y = GY - 20;
        pl.expr = f >= 40 ? "lightbulb" : "sweat";
      } else if (f < 260) {
        const w = jrWalk(f, 120, 180, 340, 440);
        pl.x = w.x; pl.y = GY - 20; pl.motion = w.moving;
        pl.expr = f >= 180 ? "lightbulb" : null;
      } else {
        const plAmp = 40 * seg(f, 280, 300);
        pl.x = 440; pl.y = GY - 20 - jrHopY(f, ph, plAmp); pl.motion = plAmp > 1;
        if (plAmp > 1) jrSquash(pl, ph);
        pl.mood = "happy";
        pl.expr = f >= 300 ? (Math.abs(Math.cos(ph)) > 0.92 ? "exclaim" : (f >= 480 ? "heart" : null)) : "lightbulb";
      }
      if (f >= 430 && f < 470) { const bow = Math.abs(Math.sin((f - 430) * 0.12)) * 0.12; pl.sy = 1 - bow; lu.sy = 1 - bow; an.sy = 1 - bow; co.sy = 1 - bow; cl.sy = 1 - bow; }
    }
    return inst("Jump Rope", "beach", 540, actors, update, (c, f) => {
      jrRope(c, f, 400, 560, f * 0.12);
    });
  }

  function jrDanceOff() { // 8: player vs Coral rhythm dance-off; tie; both celebrate
    const pl = P(440, GY - 20), co = G(CORAL, 520, GY - 20), an = G(ANGLER, 250, GY - 20), cl = G(CLOVE, 700, GY - 20);
    const actors = [pl, co, an, cl];
    function update(f) {
      reset(actors);
      // defaults
      pl.x = 440; pl.y = GY - 20; pl.facing = "right";
      co.x = 520; co.y = GY - 20; co.facing = "left";
      an.x = f >= 350 ? lerp(250, 400, seg(f, 350, 400)) : 250; an.y = GY - 20; an.facing = "right";
      cl.x = f >= 350 ? lerp(700, 600, seg(f, 350, 400)) : 700; cl.y = GY - 20; cl.facing = "left";
      an.expr = f >= 515 ? "heart" : null; an.mood = f >= 515 ? "happy" : null;
      cl.expr = f >= 515 ? "heart" : null; cl.mood = f >= 515 ? "happy" : null;
      // face-off bounce 0-90, crowd bounces during rounds
      if (f < 90) {
        pl.y = GY - 20 - Math.abs(Math.sin(f * 0.15)) * 6; pl.motion = true;
        co.y = GY - 20 - Math.abs(Math.sin(f * 0.15 + 1.5)) * 6; co.motion = true;
        pl.expr = f >= 40 ? "lightbulb" : "sweat"; co.mood = "happy"; co.expr = "lightbulb";
      } else if (f < 330) {
        const round = Math.floor((f - 90) / 60); // 0,1,2,3 alternating pl/co
        const local = (f - 90) % 60;
        if (round % 2 === 0) { // player rounds
          const amp = round === 0 ? 44 : 36 + Math.abs(Math.sin(local * 0.25)) * 16;
          pl.y = GY - 20 - jrHopY(f, f * 0.12, amp); pl.motion = true; jrSquash(pl, f * 0.12);
          pl.mood = "happy"; pl.expr = local >= 20 && local < 40 ? "exclaim" : null;
          co.y = GY - 20; co.mood = "happy";
        } else { // Coral rounds — fancier sway
          const amp = round === 1 ? 46 : 54;
          co.y = GY - 20 - jrHopY(f, f * 0.12, amp); co.motion = true;
          co.sx = 1 + Math.sin(f * 0.3) * 0.12; jrSquash(co, f * 0.12); co.sx = 1 + Math.sin(f * 0.3) * 0.12;
          co.mood = "happy"; co.expr = local >= 20 && local < 40 ? (round === 3 ? "heart" : "exclaim") : null;
          pl.y = GY - 20;
        }
        an.y = GY - 20 - Math.abs(Math.sin(f * 0.15)) * 7; an.motion = true;
        cl.y = GY - 20 - Math.abs(Math.sin(f * 0.15 + 1)) * 7; cl.motion = true;
      } else if (f < 390) { // tie moment: both stop, then the shared idea
        co.y = GY - 20 - jrHopY(f, f * 0.12, 54 * (1 - seg(f, 330, 355))); // Coral eases down from her last round
        pl.expr = f < 360 ? "exclaim" : "lightbulb";
        co.expr = f < 360 ? "exclaim" : "lightbulb";
        co.mood = "happy"; pl.mood = "happy";
        an.y = GY - 20 - Math.abs(Math.sin(f * 0.15)) * 5; an.motion = true;
        cl.y = GY - 20 - Math.abs(Math.sin(f * 0.15 + 1)) * 5; cl.motion = true;
      } else { // joint dance with the rope; celebration
        const amp = 46 * seg(f, 390, 415);
        pl.x = lerp(440, 460, seg(f, 390, 410));
        pl.y = GY - 20 - jrHopY(f, f * 0.12, amp); pl.motion = amp > 1; jrSquash(pl, f * 0.12);
        co.x = lerp(520, 540, seg(f, 390, 410));
        co.y = GY - 20 - jrHopY(f, f * 0.12, amp); co.motion = amp > 1; jrSquash(co, f * 0.12);
        pl.mood = "happy"; co.mood = "happy";
        pl.expr = f >= 420 && f < 450 ? "exclaim" : (f >= 450 ? "heart" : null);
        co.expr = f >= 420 && f < 450 ? "exclaim" : (f >= 450 ? "heart" : null);
        an.x = 400; cl.x = 600;
        an.y = GY - 20 - Math.abs(Math.sin(f * 0.18)) * 4; an.motion = true;
        cl.y = GY - 20 - Math.abs(Math.sin(f * 0.18 + 2)) * 4; cl.motion = true;
        if (f >= 470 && f < 510) { const bow = Math.abs(Math.sin((f - 470) * 0.12)) * 0.12; pl.sy = 1 - bow; co.sy = 1 - bow; an.sy = 1 - bow; cl.sy = 1 - bow; }
      }
    }
    return inst("Jump Rope", "beach", 540, actors, update, (c, f) => {
      if (f >= 390) jrRope(c, f, 400, 600, f * 0.12);
    });
  }

  function jrKelpRope() { // 9: wobbly kelp rope; player reads it, adapts; clean jumps
    const pl = P(480, GY - 20), an = G(ANGLER, 400, GY - 20), co = G(CORAL, 560, GY - 20), lu = G(LUMEN, 340, GY - 20), cl = G(CLOVE, 620, GY - 20);
    const actors = [pl, an, co, lu, cl];
    const kelpH = (f) => 64 + Math.sin(f * 0.045) * 26;
    const kelpPh = (f) => f * 0.12 + Math.sin(f * 0.03) * 0.9;
    function update(f) {
      reset(actors);
      const ph = kelpPh(f);
      an.x = 400; an.y = GY - 20 - Math.abs(Math.sin(f * 0.18)) * 4; an.motion = true; an.facing = "right";
      co.x = 560; co.y = GY - 20 - Math.abs(Math.sin(f * 0.18 + 2)) * 4; co.motion = true; co.facing = "left";
      an.expr = f >= 510 ? "heart" : null; an.mood = f >= 510 ? "happy" : null;
      co.expr = f >= 510 ? "heart" : null; co.mood = f >= 510 ? "happy" : null;
      // Lumen + Clove join the team at 360
      if (f >= 360) {
        const wu = jrWalk(f, 360, 390, 340, 440), wc = jrWalk(f, 360, 390, 620, 520);
        lu.x = wu.x; lu.motion = wu.moving || f >= 390;
        cl.x = wc.x; cl.motion = wc.moving || f >= 390;
        const amp = 36 * seg(f, 390, 410);
        lu.y = GY - 20 - jrHopY(f, ph, amp); if (amp > 1) jrSquash(lu, ph);
        cl.y = GY - 20 - jrHopY(f, ph, amp); if (amp > 1) jrSquash(cl, ph);
        lu.facing = "left"; cl.facing = "left";
        lu.mood = "happy"; cl.mood = "happy";
        lu.expr = f >= 450 ? "heart" : null; cl.expr = f >= 450 ? "heart" : null;
      } else {
        lu.x = 340; lu.y = GY - 20 - (f >= 120 ? Math.abs(Math.sin(f * 0.15)) * 6 : 0); lu.facing = "right";
        cl.x = 620; cl.y = GY - 20 - (f >= 120 ? Math.abs(Math.sin(f * 0.15 + 1)) * 6 : 0); cl.facing = "left";
        lu.mood = "happy"; cl.mood = "happy";
        lu.expr = f >= 510 ? "heart" : null; cl.expr = f >= 510 ? "heart" : null;
      }
      // player: fumble, trip, read the wobble, adapt
      pl.facing = "left";
      if (f < 60) {
        pl.x = 480; pl.y = GY - 20 - Math.abs(Math.sin(f * 0.15)) * 6; pl.motion = true;
      } else if (f < 200) {
        pl.x = 480;
        if (f < 122) { const amp = 26 * seg(f, 60, 75); pl.y = GY - 20 - jrHopY(f, ph, amp); pl.motion = amp > 1; jrSquash(pl, ph); pl.expr = null; }
        else if (f < 130) { const amp = 26 * (1 - seg(f, 122, 130)); pl.y = GY - 20 - jrHopY(f, ph, amp); pl.motion = amp > 1; }
        else if (f < 150) { pl.y = lerp(GY - 20, GY - 8, seg(f, 130, 140)); pl.sy = 0.6; pl.sx = 1.25; pl.expr = "sweat"; pl.mood = "wide"; }
        else { pl.y = lerp(GY - 8, GY - 20, seg(f, 150, 170)); pl.expr = f >= 170 ? "lightbulb" : "sweat"; pl.mood = f >= 170 ? "happy" : null; }
      } else { // adapts: hop height follows the kelp swell
        pl.x = 480;
        const follow = 26 + (kelpH(f) - 38) * (18 / 26);
        const amp = lerp(26, follow, seg(f, 200, 240));
        pl.y = GY - 20 - jrHopY(f, ph, amp); pl.motion = f >= 210; jrSquash(pl, ph);
        pl.mood = "happy";
        pl.expr = f >= 320 ? (f >= 510 ? "heart" : "exclaim") : "lightbulb";
      }
      if (f >= 450 && f < 500) { const bow = Math.abs(Math.sin((f - 450) * 0.12)) * 0.12; pl.sy = 1 - bow; lu.sy = 1 - bow; cl.sy = 1 - bow; an.sy = 1 - bow; co.sy = 1 - bow; }
    }
    return inst("Jump Rope", "beach", 540, actors, update, (c, f) => {
      jrRope(c, f, 400, 560, kelpPh(f), { color: "#8fbf6f", height: kelpH(f) });
    });
  }

  function jrSoloJoin() { // 10: solo jumps; ghosts join one by one; formation grows; joy
    const pl = P(480, GY - 20), an = G(ANGLER, 180, GY - 20), co = G(CORAL, 780, GY - 20), lu = G(LUMEN, 240, GY - 20), cl = G(CLOVE, 700, GY - 20);
    const actors = [pl, an, co, lu, cl];
    function update(f) {
      reset(actors);
      const ph = f * 0.12;
      // turners arrive with the rope (f>=90)
      const aw = jrWalk(f, 20, 90, 180, 400), cw = jrWalk(f, 20, 90, 780, 580);
      an.x = aw.x; an.y = f >= 90 ? GY - 20 - Math.abs(Math.sin(f * 0.18)) * 4 : GY - 20; an.motion = f >= 20; an.facing = "right";
      co.x = cw.x; co.y = f >= 90 ? GY - 20 - Math.abs(Math.sin(f * 0.18 + 2)) * 4 : GY - 20; co.motion = f >= 20; co.facing = "left";
      an.expr = f >= 495 ? "heart" : null; an.mood = f >= 495 ? "happy" : null;
      co.expr = f >= 495 ? "heart" : null; co.mood = f >= 495 ? "happy" : null;
      // joiners: Clove at 150, Lumen at 210
      const clw = jrWalk(f, 120, 150, 700, 520), luw = jrWalk(f, 180, 210, 240, 480);
      const clAmp = 34 * seg(f, 150, 170), luAmp = 34 * seg(f, 210, 230);
      const teamAmp = lerp(34, 40, seg(f, 300, 330));
      cl.x = clw.x; cl.y = GY - 20 - (f >= 150 ? jrHopY(f, ph, f < 300 ? clAmp : teamAmp) : 0);
      cl.motion = clw.moving || f >= 150; if (f >= 150) jrSquash(cl, ph);
      cl.facing = "left"; cl.mood = "happy"; cl.expr = f >= 495 ? "heart" : null;
      lu.x = luw.x; lu.y = GY - 20 - (f >= 210 ? jrHopY(f, ph, f < 300 ? luAmp : teamAmp) : 0);
      lu.motion = luw.moving || f >= 210; if (f >= 210) jrSquash(lu, ph);
      lu.facing = "left"; lu.mood = "happy"; lu.expr = f >= 495 ? "heart" : null;
      // player: solo first, then joins the rope line
      pl.x = lerp(480, 440, seg(f, 60, 100));
      const soloHop = f < 300 ? 36 : teamAmp;
      pl.y = GY - 20 - jrHopY(f, ph, soloHop); pl.motion = f >= 5;
      jrSquash(pl, ph);
      pl.mood = "happy"; pl.expr = f >= 495 ? "heart" : null;
      if (f >= 450 && f < 490) { const bow = Math.abs(Math.sin((f - 450) * 0.12)) * 0.12; pl.sy = 1 - bow; lu.sy = 1 - bow; cl.sy = 1 - bow; an.sy = 1 - bow; co.sy = 1 - bow; }
    }
    return inst("Jump Rope", "beach", 540, actors, update, (c, f) => {
      if (f >= 90) jrRope(c, f, 400, 580, f * 0.12);
    });
  }

  const JR_STORIES = [jrLearnLead, jrTripRematch, jrCloveLate, jrAnglerRace, jrGlowRope, jrTeaches, jrGhostTeam, jrDanceOff, jrKelpRope, jrSoloJoin];
  function buildJR(V) { return JR_STORIES[V.story](); }
  registerAnimation({ id: 9, title: "Jump Rope", scene: "beach", duration: 540, variants: VARIANTS(), build: buildJR });

  // ===================================================================
  // SB 10. CHAMPIONSHIP SOCCER (finale) — the fair goal; 10 outcomes
  // Player + Clove vs Angler + Coral + Lumen (goalkeeper).
  // ===================================================================
  const SC_BY = GY - 10; // ball rest line (pearl radius ~8 at size 30)
  const SC_BALL = { size: 30 };
  function scField(c, f) {
    drawProp(c, "soccerGoal", 170, GY, f, { w: 140, h: 90 });
    drawProp(c, "soccerGoal", 790, GY, f, { w: 140, h: 90 });
    c.save();
    c.strokeStyle = "rgba(255,255,255,0.25)"; c.lineWidth = 2; c.setLineDash([8, 8]);
    c.beginPath(); c.moveTo(480, GY - 120); c.lineTo(480, GY); c.stroke();
    c.setLineDash([]);
    c.beginPath(); c.arc(480, GY, 60, Math.PI, 2 * Math.PI); c.stroke();
    c.restore();
  }
  function scBall(c, f, x, y) { drawProp(c, "pearl", x, y, f, SC_BALL); }
  // stops: [{f0,f1,x0,y0,x1,y1,arc}] — piecewise eased travel
  function scAt(f, stops) {
    for (let i = 0; i < stops.length; i++) {
      const s = stops[i];
      if (f <= s.f1) {
        if (f <= s.f0) return { x: s.x0, y: s.y0 };
        const p = easeInOutCubic(seg(f, s.f0, s.f1));
        return { x: lerp(s.x0, s.x1, p), y: lerp(s.y0, s.y1, p) - Math.sin(p * Math.PI) * (s.arc || 0) };
      }
    }
    const last = stops[stops.length - 1];
    return { x: last.x1, y: last.y1 };
  }
  function scIdle(f, x) { return { x: x, y: SC_BY - Math.abs(Math.sin(f * 0.12)) * 8 }; }
  function scGoalFlash(c, f, t, gx) { // dust + spark burst when the ball crosses at t
    if (f >= t && f < t + 26) {
      drawDustPuff(c, gx, GY - 20, seg(f, t, t + 26), "#ffe9a8");
      drawProp(c, "glowDot", gx, GY - 50, f, { radius: 10 + seg(f, t, t + 10) * 16, lit: true });
    }
  }
  function scCrown(c, f, actor, t0) { // crown settles over the actor's head
    if (f >= t0) {
      const drop = easeOutBack(seg(f, t0, t0 + 24));
      const cy = actor.y - 56 - (1 - drop) * 30 + Math.sin(f * 0.08) * 3;
      drawProp(c, "crown", actor.x, cy, f, { size: 30 });
      drawProp(c, "glowDot", actor.x, cy - 14, f, { radius: 6 + Math.sin(f * 0.2) * 2, lit: true });
    }
  }
  function scCast() {
    const pl = P(420, GY - 20), cl = G(CLOVE, 350, GY - 20), an = G(ANGLER, 560, GY - 20), co = G(CORAL, 630, GY - 20), lu = G(LUMEN, 745, GY - 20);
    return { pl: pl, cl: cl, an: an, co: co, lu: lu, actors: [pl, cl, an, co, lu] };
  }
  function scCloveAssist() { // 1: Clove assists, player scores, crown, escort, heart
    const cast = scCast();
    const pl = cast.pl, cl = cast.cl, an = cast.an, co = cast.co, lu = cast.lu;
    const actors = cast.actors;
    const clRun = (f) => (f < 320 ? 350 : lerp(350, 640, easeInOutCubic(seg(f, 320, 360))));
    function ballState(f) {
      if (f < 120) return scIdle(f, 480);
      if (f < 170) return scAt(f, [{ f0: 130, f1: 170, x0: 460, y0: SC_BY, x1: 364, y1: SC_BY }]);
      if (f < 190) return scIdle(f, 364);
      if (f < 240) return scAt(f, [{ f0: 195, f1: 240, x0: 364, y0: SC_BY, x1: 470, y1: SC_BY }]);
      if (f < 300) return scAt(f, [{ f0: 245, f1: 300, x0: 470, y0: SC_BY, x1: clRun(f) + 14, y1: SC_BY }]);
      if (f < 370) return { x: clRun(f) + 14, y: SC_BY };
      if (f < 400) return scAt(f, [{ f0: 370, f1: 400, x0: 654, y0: SC_BY, x1: 700, y1: SC_BY }]);
      if (f < 430) return scAt(f, [{ f0: 400, f1: 430, x0: 700, y0: SC_BY, x1: 792, y1: GY - 55, arc: 40 }]);
      if (f < 470) return scAt(f, [{ f0: 430, f1: 470, x0: 792, y0: GY - 55, x1: 768, y1: SC_BY }]);
      return { x: 768, y: SC_BY };
    }
    function update(f) {
      reset(actors);
      // formation defaults
      pl.x = 420; pl.y = GY - 20; pl.facing = "right";
      cl.x = 350; cl.y = GY - 20; cl.facing = "right";
      an.x = 560; an.y = GY - 20; an.facing = "left";
      co.x = 630; co.y = GY - 20; co.facing = "left";
      lu.x = 745; lu.y = GY - 20; lu.facing = "left";
      cl.expr = f < 60 ? "sweat" : (f < 120 ? "lightbulb" : null); // shy but hopeful
      // match phase: players track the ball
      if (f >= 120 && f < 320) {
        pl.x = f < 240 ? lerp(420, 470, seg(f, 170, 240)) : lerp(470, 560, seg(f, 240, 300));
        pl.motion = true;
        an.x = f < 250 ? 560 : (f < 290 ? lerp(560, 530, seg(f, 250, 290)) : lerp(530, 560, seg(f, 290, 320)));
        an.motion = f >= 240 && f < 320;
      } else if (f >= 320 && f < 430) { // Clove's run + assist; player makes the forward run
        cl.x = clRun(f); cl.y = GY - 20 - Math.abs(Math.sin(f * 0.2)) * 6; cl.motion = f < 370;
        pl.x = f < 380 ? lerp(560, 690, seg(f, 330, 380)) : 700;
        pl.motion = f < 430;
        an.x = 560; co.x = 630; lu.x = 745;
        cl.expr = f >= 370 ? "exclaim" : null; // the assist moment
        pl.expr = f >= 400 ? "exclaim" : null;
      } else if (f >= 430) {
        // GOAL — celebrate, gather, crown, ghosts bow, escort out
        pl.x = lerp(700, 460, easeInOutCubic(seg(f, 500, 560)));
        cl.x = lerp(640, 500, easeInOutCubic(seg(f, 500, 560)));
        an.x = lerp(560, 540, easeInOutCubic(seg(f, 440, 560)));
        co.x = lerp(630, 580, easeInOutCubic(seg(f, 440, 560)));
        lu.x = lerp(745, 620, easeInOutCubic(seg(f, 440, 560)));
        pl.y = GY - 20; cl.y = GY - 20; an.y = GY - 20; co.y = GY - 20; lu.y = GY - 20;
        pl.motion = (f >= 440 && f < 560); cl.motion = pl.motion; an.motion = pl.motion; co.motion = pl.motion; lu.motion = pl.motion;
        if (f >= 430 && f < 500) { // victory hops
          const hj = Math.abs(Math.sin((f - 430) * 0.2)) * 16;
          pl.y -= hj; cl.y -= hj * 0.8;
        }
        pl.expr = f >= 430 && f < 480 ? "exclaim" : (f >= 640 ? "heart" : null);
        cl.expr = f >= 430 ? (f >= 500 ? "heart" : "exclaim") : null;
        an.expr = f >= 430 && f < 470 ? "exclaim" : (f >= 560 ? "heart" : null);
        co.expr = an.expr; lu.expr = f >= 430 && f < 470 ? "exclaim" : (f >= 560 ? "heart" : null);
        pl.mood = "happy"; cl.mood = "happy";
        if (f >= 580 && f < 630) { const bow = Math.abs(Math.sin((f - 580) * 0.12)) * 0.12; an.sy = 1 - bow; co.sy = 1 - bow; lu.sy = 1 - bow; }
        if (f >= 640) { // escort: player + Clove lead, ghosts follow in the gather order
          const ex = lerp(460, 280, easeInOutCubic(seg(f, 640, 700)));
          pl.x = ex; cl.x = ex + 40; an.x = ex + 80; co.x = ex + 120; lu.x = ex + 160;
          pl.motion = f < 700; cl.motion = pl.motion; an.motion = pl.motion; co.motion = pl.motion; lu.motion = pl.motion;
          pl.y = GY - 20 - Math.abs(Math.sin(f * 0.2)) * 4; cl.y = pl.y;
          pl.expr = "heart"; cl.expr = "heart"; an.expr = "heart"; co.expr = "heart"; lu.expr = "heart";
        }
      }
    }
    return inst("Championship Soccer", "finale", 720, actors, update, (c, f) => {
      scField(c, f);
      const b = ballState(f);
      scBall(c, f, b.x, b.y);
      scGoalFlash(c, f, 430, 780);
      scCrown(c, f, pl, 580);
    });
  }

  function scAnglerFirst() { // 2: Angler scores first; team ties; overtime winner — drama
    const cast = scCast();
    const pl = cast.pl, cl = cast.cl, an = cast.an, co = cast.co, lu = cast.lu;
    const actors = cast.actors;
    const otX = (f) => 480 + Math.sin(f * 0.06) * 50; // overtime scramble
    function ballState(f) {
      if (f < 120) return scIdle(f, 480);
      if (f < 160) return scAt(f, [{ f0: 125, f1: 160, x0: 480, y0: SC_BY, x1: 400, y1: SC_BY }]); // pl loses it
      if (f < 200) return scAt(f, [{ f0: 162, f1: 200, x0: 400, y0: SC_BY, x1: 250, y1: SC_BY }]); // Angler carries in
      if (f < 225) return scAt(f, [{ f0: 200, f1: 225, x0: 250, y0: SC_BY, x1: 178, y1: GY - 50, arc: 30 }]); // ghost goal!
      if (f < 280) return scAt(f, [{ f0: 240, f1: 280, x0: 178, y0: GY - 50, x1: 160, y1: SC_BY }]);
      if (f < 330) return scAt(f, [{ f0: 290, f1: 330, x0: 160, y0: SC_BY, x1: 480, y1: SC_BY }]); // reset to center
      if (f < 365) return scAt(f, [{ f0: 340, f1: 365, x0: 480, y0: SC_BY, x1: 792, y1: GY - 55, arc: 40 }]); // equalizer
      if (f < 420) return scAt(f, [{ f0: 365, f1: 420, x0: 792, y0: GY - 55, x1: 768, y1: SC_BY }]);
      if (f < 540) return { x: otX(f), y: SC_BY }; // overtime scramble
      if (f < 580) return scAt(f, [{ f0: 540, f1: 575, x0: otX(540), y0: SC_BY, x1: 700, y1: SC_BY }]); // pl breaks away
      if (f < 605) return scAt(f, [{ f0: 578, f1: 605, x0: 700, y0: SC_BY, x1: 792, y1: GY - 55, arc: 40 }]); // overtime winner
      if (f < 650) return scAt(f, [{ f0: 605, f1: 650, x0: 792, y0: GY - 55, x1: 768, y1: SC_BY }]);
      return { x: 768, y: SC_BY };
    }
    function update(f) {
      reset(actors);
      pl.x = 420; pl.y = GY - 20; pl.facing = "right";
      cl.x = 350; cl.y = GY - 20; cl.facing = "right";
      an.x = 560; an.y = GY - 20; an.facing = "left";
      co.x = 630; co.y = GY - 20; co.facing = "left";
      lu.x = 745; lu.y = GY - 20; lu.facing = "left";
      cl.expr = f < 60 ? "sweat" : (f < 120 ? "lightbulb" : null);
      if (f >= 120 && f < 225) { // Angler's breakaway
        const b = ballState(f);
        an.x = f < 160 ? lerp(560, 440, seg(f, 125, 160)) : b.x + 40;
        an.motion = true; an.facing = "left";
        pl.x = lerp(420, 380, seg(f, 125, 160)); pl.motion = f >= 125; pl.facing = "left"; // chased back
        cl.x = 350; an.expr = f >= 190 ? "exclaim" : null;
      } else if (f >= 225 && f < 290) { // ghosts celebrate; team regroups, heads down
        an.x = lerp(218, 560, easeInOutCubic(seg(f, 240, 290))); an.motion = f < 290;
        an.expr = f < 280 ? "exclaim" : null; an.mood = "happy";
        pl.x = 380; pl.expr = "sweat"; pl.sy = 0.9;
        co.x = lerp(630, 300, easeInOutCubic(seg(f, 240, 290))); co.motion = f < 290; co.expr = "exclaim"; co.mood = "happy";
        cl.x = 350; cl.expr = "sweat";
        lu.x = 745; lu.expr = "exclaim"; lu.mood = "happy";
      } else if (f >= 290 && f < 365) { // team responds — equalizer
        const b = ballState(f);
        pl.x = f < 330 ? lerp(380, 470, seg(f, 290, 330)) : lerp(470, 560, seg(f, 335, 360));
        pl.motion = true;
        pl.expr = f >= 340 ? "exclaim" : "lightbulb";
        an.x = lerp(560, 620, seg(f, 290, 330)); an.facing = "left";
        cl.x = lerp(350, 420, seg(f, 290, 340));
        co.x = lerp(300, 630, easeInOutCubic(seg(f, 290, 360))); co.motion = f < 360;
        lu.x = 745; lu.expr = f >= 340 ? "exclaim" : null;
      } else if (f >= 365 && f < 470) { // tie! brief celebration, then overtime tension
        pl.x = lerp(560, 480, easeInOutCubic(seg(f, 400, 470))); pl.motion = f < 470;
        an.x = lerp(620, 480, easeInOutCubic(seg(f, 400, 470))); an.motion = f < 470; an.facing = "right";
        cl.x = 420; co.x = 630; lu.x = 745;
        pl.expr = f < 400 ? "exclaim" : null; pl.mood = "happy";
        an.expr = f < 400 ? "exclaim" : null; an.mood = "happy";
        cl.expr = f < 400 ? "heart" : null; cl.mood = "happy";
      } else if (f >= 470 && f < 540) { // overtime scramble — both chase the loose ball
        const b = ballState(f);
        pl.x = f < 490 ? lerp(480, b.x + 25, seg(f, 470, 490)) : b.x + 25;
        pl.motion = true; pl.facing = pl.x > 480 ? "right" : "left";
        an.x = f < 490 ? lerp(480, b.x - 25, seg(f, 470, 490)) : b.x - 25;
        an.motion = true; an.facing = "left";
        pl.expr = "exclaim"; pl.mood = "happy";
        an.expr = "sweat"; an.mood = "wide";
        cl.x = lerp(420, 520, seg(f, 470, 540));
        co.x = lerp(630, 560, seg(f, 470, 540));
        lu.x = 745;
      } else if (f >= 540 && f < 605) { // player breaks away; Angler gassed
        pl.x = f < 575 ? lerp(otX(540) + 25, 700, easeInOutCubic(seg(f, 540, 575))) : 700;
        pl.y = GY - 20 - Math.abs(Math.sin(f * 0.22)) * 8; pl.motion = true;
        an.x = lerp(otX(540) - 25, 560, easeInOutCubic(seg(f, 540, 590))); an.motion = f < 590;
        an.expr = "sweat"; an.sy = 1 - Math.abs(Math.sin(f * 0.2)) * 0.08;
        pl.expr = "exclaim"; pl.mood = "happy";
        cl.x = lerp(520, 600, seg(f, 540, 600)); cl.motion = f < 600;
        co.x = 560; lu.x = 745;
      } else { // overtime winner — drama pays off
        pl.x = lerp(700, 460, easeInOutCubic(seg(f, 650, 700)));
        pl.y = GY - 20;
        pl.motion = f < 700 && f >= 610;
        if (f >= 605 && f < 650) pl.y -= Math.abs(Math.sin((f - 605) * 0.2)) * 16;
        cl.x = lerp(600, 500, easeInOutCubic(seg(f, 620, 680))); cl.motion = f < 680;
        an.x = lerp(560, 540, easeInOutCubic(seg(f, 620, 680))); an.motion = f < 680;
        co.x = lerp(560, 580, easeInOutCubic(seg(f, 620, 680))); co.motion = f < 680;
        lu.x = lerp(745, 620, easeInOutCubic(seg(f, 620, 680))); lu.motion = f < 680;
        pl.expr = f >= 605 && f < 650 ? "exclaim" : (f >= 690 ? "heart" : null); pl.mood = "happy";
        cl.expr = f >= 605 ? (f >= 690 ? "heart" : "exclaim") : null; cl.mood = "happy";
        an.expr = f >= 605 && f < 650 ? "exclaim" : (f >= 690 ? "heart" : null);
        co.expr = an.expr; lu.expr = an.expr;
        if (f >= 660) { an.sy = 1 - Math.abs(Math.sin((f - 660) * 0.12)) * 0.1; co.sy = an.sy; lu.sy = an.sy; }
      }
    }
    return inst("Championship Soccer", "finale", 720, actors, update, (c, f) => {
      scField(c, f);
      const b = ballState(f);
      scBall(c, f, b.x, b.y);
      scGoalFlash(c, f, 225, 180);
      scGoalFlash(c, f, 365, 780);
      scGoalFlash(c, f, 605, 780);
      scCrown(c, f, pl, 660);
    });
  }

  function scLumenSave() { // 3: Lumen saves; team adapts around the keeper; respect for the goalie
    const cast = scCast();
    const pl = cast.pl, cl = cast.cl, an = cast.an, co = cast.co, lu = cast.lu;
    const actors = cast.actors;
    function ballState(f) {
      if (f < 200) return scIdle(f, 480);
      if (f < 260) return scAt(f, [{ f0: 205, f1: 260, x0: 480, y0: SC_BY, x1: 640, y1: SC_BY }]); // pl drives in
      if (f < 305) return scAt(f, [{ f0: 280, f1: 305, x0: 640, y0: SC_BY, x1: 760, y1: GY - 45, arc: 30 }]); // shot
      if (f < 345) return scAt(f, [{ f0: 305, f1: 345, x0: 760, y0: GY - 45, x1: 600, y1: SC_BY }]); // SAVE rebound
      if (f < 420) return scAt(f, [{ f0: 375, f1: 420, x0: 600, y0: SC_BY, x1: 430, y1: SC_BY }]); // recycle to Clove
      if (f < 470) return scAt(f, [{ f0: 435, f1: 470, x0: 430, y0: SC_BY, x1: 660, y1: SC_BY }]); // through the gap
      if (f < 510) return scAt(f, [{ f0: 480, f1: 510, x0: 660, y0: SC_BY, x1: 792, y1: GY - 60, arc: 55 }]); // chip over!
      if (f < 560) return scAt(f, [{ f0: 510, f1: 560, x0: 792, y0: GY - 60, x1: 768, y1: SC_BY }]);
      return { x: 768, y: SC_BY };
    }
    function update(f) {
      reset(actors);
      pl.x = 420; pl.y = GY - 20; pl.facing = "right";
      cl.x = 350; cl.y = GY - 20; cl.facing = "right";
      an.x = 560; an.y = GY - 20; an.facing = "left";
      co.x = 630; co.y = GY - 20; co.facing = "left";
      lu.x = 745; lu.y = GY - 20; lu.facing = "left";
      cl.expr = f < 60 ? "sweat" : (f < 120 ? "lightbulb" : null);
      if (f >= 200 && f < 345) { // drive, shot, SAVE
        pl.x = f < 260 ? lerp(420, 620, seg(f, 205, 260)) : 620;
        pl.motion = f < 300;
        pl.expr = f >= 280 ? "exclaim" : "lightbulb";
        an.x = lerp(560, 600, seg(f, 205, 260));
        // Lumen comes out and parries
        lu.x = f < 305 ? lerp(745, 715, easeOutCubic(seg(f, 285, 305))) : lerp(715, 745, easeInOutCubic(seg(f, 320, 350)));
        lu.expr = f >= 300 && f < 360 ? "exclaim" : null; lu.mood = f >= 300 ? "happy" : null;
        cl.x = lerp(350, 400, seg(f, 205, 280));
        co.x = 630;
        if (f >= 305 && f < 330) lu.sy = 0.85; // braced against the shot
      } else if (f >= 345 && f < 470) { // adapt: recycle, decoy, then the gap
        pl.x = f < 420 ? lerp(620, 560, seg(f, 345, 400)) : lerp(560, 670, seg(f, 435, 470));
        pl.motion = true;
        pl.expr = f >= 400 ? "lightbulb" : null; // spots the gap
        cl.x = f < 420 ? lerp(400, 430, seg(f, 375, 420)) : lerp(430, 380, seg(f, 425, 460)); // decoy run
        cl.motion = f >= 375 && f < 460;
        cl.expr = f >= 420 ? "exclaim" : null;
        an.x = lerp(600, 540, seg(f, 345, 420));
        lu.x = f < 470 ? lerp(745, 730, seg(f, 430, 470)) : 730; // keeper drifts to the decoy side
        lu.expr = null;
        co.x = lerp(630, 580, seg(f, 345, 420));
      } else if (f >= 470 && f < 560) { // chip over the keeper — GOAL
        pl.x = f < 510 ? lerp(670, 690, seg(f, 470, 500)) : 690;
        pl.motion = f < 510;
        pl.expr = f >= 500 ? "exclaim" : "lightbulb";
        lu.x = 730; lu.y = GY - 20;
        lu.sy = f >= 490 && f < 520 ? 1.06 : 1; // leapt a beat late
        lu.expr = f >= 510 ? "exclaim" : null;
        cl.x = lerp(380, 460, seg(f, 470, 540)); cl.motion = f < 540;
        an.x = 540; co.x = 580;
        cl.expr = f >= 510 ? "exclaim" : null; cl.mood = "happy";
      } else { // respect for the goalie: gather, bow to Lumen, crown
        pl.x = lerp(690, 460, easeInOutCubic(seg(f, 600, 660)));
        cl.x = lerp(460, 500, easeInOutCubic(seg(f, 600, 660)));
        an.x = 540; co.x = 580;
        lu.x = lerp(730, 620, easeInOutCubic(seg(f, 580, 640)));
        pl.motion = f < 660; cl.motion = pl.motion; lu.motion = f < 640;
        pl.y = GY - 20; cl.y = GY - 20; lu.y = GY - 20; an.y = GY - 20; co.y = GY - 20;
        if (f >= 560 && f < 600) { const hj = Math.abs(Math.sin((f - 560) * 0.2)) * 14; pl.y -= hj; cl.y -= hj * 0.7; }
        // everyone bows toward Lumen
        if (f >= 600 && f < 660) {
          const bow = Math.abs(Math.sin((f - 600) * 0.1)) * 0.14;
          pl.sy = 1 - bow; cl.sy = 1 - bow; an.sy = 1 - bow; co.sy = 1 - bow;
          pl.facing = "right"; cl.facing = "right"; an.facing = "right"; co.facing = "right";
        }
        lu.expr = f >= 600 ? "heart" : "exclaim"; lu.mood = "happy";
        pl.expr = f >= 560 && f < 600 ? "exclaim" : (f >= 660 ? "heart" : null); pl.mood = "happy";
        cl.expr = f >= 560 ? (f >= 660 ? "heart" : "exclaim") : null; cl.mood = "happy";
        an.expr = pl.expr; co.expr = pl.expr;
        if (f >= 680) { // exit together behind the player
          const ex = lerp(460, 300, easeInOutCubic(seg(f, 680, 720)));
          pl.x = ex; cl.x = ex + 40; an.x = ex + 80; co.x = ex + 120; lu.x = ex + 160;
          pl.motion = true; cl.motion = true; an.motion = true; co.motion = true; lu.motion = true;
          pl.expr = "heart"; cl.expr = "heart"; an.expr = "heart"; co.expr = "heart"; lu.expr = "heart";
        }
      }
    }
    return inst("Championship Soccer", "finale", 720, actors, update, (c, f) => {
      scField(c, f);
      const b = ballState(f);
      scBall(c, f, b.x, b.y);
      scGoalFlash(c, f, 305, 745); // the save block
      scGoalFlash(c, f, 510, 780);
      scCrown(c, f, pl, 620);
    });
  }

  function scCloveScores() { // 4: player assists; Clove scores — shocked, then joy; credit Clove; crown to Clove
    const cast = scCast();
    const pl = cast.pl, cl = cast.cl, an = cast.an, co = cast.co, lu = cast.lu;
    const actors = cast.actors;
    const clRun = (f) => (f < 320 ? 350 : lerp(350, 700, easeInOutCubic(seg(f, 320, 400))));
    function ballState(f) {
      if (f < 130) return scIdle(f, 480);
      if (f < 170) return scAt(f, [{ f0: 130, f1: 170, x0: 460, y0: SC_BY, x1: 364, y1: SC_BY }]);
      if (f < 195) return scIdle(f, 364);
      if (f < 240) return scAt(f, [{ f0: 195, f1: 240, x0: 364, y0: SC_BY, x1: 470, y1: SC_BY }]);
      if (f < 300) return scAt(f, [{ f0: 245, f1: 300, x0: 470, y0: SC_BY, x1: clRun(f) + 14, y1: SC_BY }]);
      if (f < 370) return { x: clRun(f) + 14, y: SC_BY };
      if (f < 400) return scAt(f, [{ f0: 370, f1: 400, x0: 654, y0: SC_BY, x1: 700, y1: SC_BY }]);
      if (f < 450) return scAt(f, [{ f0: 420, f1: 450, x0: 700, y0: SC_BY, x1: 792, y1: GY - 55, arc: 40 }]);
      if (f < 490) return scAt(f, [{ f0: 450, f1: 490, x0: 792, y0: GY - 55, x1: 768, y1: SC_BY }]);
      return { x: 768, y: SC_BY };
    }
    function update(f) {
      reset(actors);
      pl.x = 420; pl.y = GY - 20; pl.facing = "right";
      cl.x = 350; cl.y = GY - 20; cl.facing = "right";
      an.x = 560; an.y = GY - 20; an.facing = "left";
      co.x = 630; co.y = GY - 20; co.facing = "left";
      lu.x = 745; lu.y = GY - 20; lu.facing = "left";
      cl.expr = f < 60 ? "sweat" : (f < 120 ? "lightbulb" : null);
      if (f >= 120 && f < 320) {
        pl.x = f < 240 ? lerp(420, 470, seg(f, 170, 240)) : lerp(470, 560, seg(f, 240, 300));
        pl.motion = true;
        an.x = f < 250 ? 560 : (f < 290 ? lerp(560, 530, seg(f, 250, 290)) : lerp(530, 560, seg(f, 290, 320)));
        an.motion = f >= 240 && f < 320;
      } else if (f >= 320 && f < 450) { // Clove's surging run; the player lays it onto her foot
        cl.x = clRun(f); cl.y = GY - 20 - Math.abs(Math.sin(f * 0.2)) * 6; cl.motion = f < 400;
        cl.expr = f >= 370 ? "exclaim" : null;
        pl.x = 560; pl.facing = "right";
        pl.expr = f >= 370 && f < 410 ? "lightbulb" : null; // the assist
        an.x = lerp(560, 600, seg(f, 320, 400));
        co.x = 630; lu.x = 745;
      } else if (f >= 450 && f < 560) { // GOAL — Clove frozen in shock, then joy
        cl.x = 700; cl.y = GY - 20;
        cl.mood = f < 500 ? "wide" : "happy";
        cl.expr = f < 470 ? null : (f < 500 ? "sweat" : (f < 520 ? "exclaim" : "heart"));
        pl.x = lerp(560, 660, seg(f, 470, 530)); pl.motion = f < 530;
        pl.expr = f < 500 ? "exclaim" : (f < 540 ? "lightbulb" : "heart"); // credits Clove
        pl.mood = "happy";
        an.x = lerp(600, 640, seg(f, 470, 540)); an.expr = "exclaim"; an.mood = "happy";
        co.x = lerp(630, 660, seg(f, 470, 540)); co.expr = "exclaim"; co.mood = "happy";
        lu.x = lerp(745, 700, seg(f, 470, 540)); lu.expr = "exclaim"; lu.mood = "happy";
        if (f >= 520) { const hj = Math.abs(Math.sin((f - 520) * 0.2)) * 14; cl.y -= hj; pl.y -= hj * 0.7; }
      } else { // gather, mutual bows, crown to Clove
        cl.x = lerp(700, 500, easeInOutCubic(seg(f, 580, 640)));
        pl.x = lerp(660, 460, easeInOutCubic(seg(f, 580, 640)));
        an.x = lerp(640, 540, easeInOutCubic(seg(f, 580, 640)));
        co.x = lerp(660, 580, easeInOutCubic(seg(f, 580, 640)));
        lu.x = lerp(700, 620, easeInOutCubic(seg(f, 580, 640)));
        cl.y = GY - 20; pl.y = GY - 20; an.y = GY - 20; co.y = GY - 20; lu.y = GY - 20;
        cl.motion = f < 640; pl.motion = cl.motion; an.motion = cl.motion; co.motion = cl.motion; lu.motion = cl.motion;
        if (f >= 640) { // Clove and the player bow to each other
          const bow = Math.abs(Math.sin((f - 640) * 0.1)) * 0.14;
          pl.sy = 1 - bow; cl.sy = 1 - bow;
          pl.facing = "right"; cl.facing = "left";
        }
        cl.expr = f >= 560 ? "heart" : "exclaim"; cl.mood = "happy";
        pl.expr = f >= 560 ? "heart" : "lightbulb"; pl.mood = "happy";
        an.expr = "heart"; co.expr = "heart"; lu.expr = "heart";
        if (f >= 660 && f < 700) { an.sy = 1 - Math.abs(Math.sin((f - 660) * 0.12)) * 0.1; co.sy = an.sy; lu.sy = an.sy; }
      }
    }
    return inst("Championship Soccer", "finale", 720, actors, update, (c, f) => {
      scField(c, f);
      const b = ballState(f);
      scBall(c, f, b.x, b.y);
      scGoalFlash(c, f, 450, 780);
      scCrown(c, f, cl, 660);
    });
  }

  function scCoralStrategy() { // 5: Coral teaches strategy from the other team; player learns, scores; Coral impressed — no crown
    const cast = scCast();
    const pl = cast.pl, cl = cast.cl, an = cast.an, co = cast.co, lu = cast.lu;
    const actors = cast.actors;
    function ballState(f) {
      if (f < 130) return scIdle(f, 480);
      if (f < 300) return { x: 480 + Math.sin(f * 0.04) * 60, y: SC_BY }; // midfield stalemate
      if (f < 430) return scAt(f, [{ f0: 300, f1: 430, x0: 480 + Math.sin(300 * 0.04) * 60, y0: SC_BY, x1: 480, y1: SC_BY }]);
      if (f < 470) return scAt(f, [{ f0: 430, f1: 470, x0: 480, y0: SC_BY, x1: 700, y1: SC_BY }]); // through the gap
      if (f < 510) return scAt(f, [{ f0: 480, f1: 510, x0: 700, y0: SC_BY, x1: 792, y1: GY - 55, arc: 40 }]);
      if (f < 560) return scAt(f, [{ f0: 510, f1: 560, x0: 792, y0: GY - 55, x1: 768, y1: SC_BY }]);
      return { x: 768, y: SC_BY };
    }
    function update(f) {
      reset(actors);
      pl.x = 420; pl.y = GY - 20; pl.facing = "right";
      cl.x = 350; cl.y = GY - 20; cl.facing = "right";
      an.x = 560; an.y = GY - 20; an.facing = "left";
      co.x = 630; co.y = GY - 20; co.facing = "left";
      lu.x = 745; lu.y = GY - 20; lu.facing = "left";
      cl.expr = f < 60 ? "sweat" : (f < 120 ? "lightbulb" : null);
      if (f < 300) { // stalemate: everyone shuffles around the ball
        pl.x = lerp(420, 470, seg(f, 130, 280)); pl.motion = f >= 130;
        an.x = lerp(560, 520, seg(f, 150, 290)); an.motion = f >= 150;
        cl.x = lerp(350, 400, seg(f, 160, 290));
      } else if (f < 420) { // Coral steps up and teaches: points at the gap, demonstrates the run
        pl.x = lerp(470, 480, seg(f, 300, 420)); pl.motion = false;
        pl.expr = f >= 340 ? "lightbulb" : null; // the team catches on
        cl.x = lerp(400, 420, seg(f, 300, 420));
        cl.expr = f >= 340 ? "lightbulb" : null;
        co.x = f < 340 ? lerp(630, 520, seg(f, 300, 335)) : (f < 380 ? lerp(520, 660, easeInOutCubic(seg(f, 340, 375))) : lerp(660, 560, seg(f, 380, 415)));
        co.motion = f >= 300;
        co.expr = f >= 320 ? "lightbulb" : null;
        an.x = lerp(520, 540, seg(f, 300, 420));
        lu.x = 745;
      } else if (f < 560) { // execute: through-ball to the gap, finish
        pl.x = f < 470 ? lerp(480, 700, seg(f, 430, 470)) : 700;
        pl.motion = f < 510;
        pl.expr = f >= 480 ? "exclaim" : "lightbulb";
        cl.x = lerp(420, 500, seg(f, 430, 520)); cl.motion = f < 520;
        cl.expr = f >= 510 ? "exclaim" : null;
        an.x = lerp(540, 580, seg(f, 430, 520));
        co.x = lerp(560, 600, seg(f, 430, 520));
        co.expr = f >= 510 ? "exclaim" : null;
        lu.x = 745; lu.expr = f >= 510 ? "exclaim" : null;
        if (f >= 510 && f < 555) pl.y -= Math.abs(Math.sin((f - 510) * 0.2)) * 14;
      } else { // gather; Coral and the player bow to each other — impressed
        pl.x = lerp(700, 460, easeInOutCubic(seg(f, 600, 660)));
        cl.x = 500; an.x = lerp(580, 540, easeInOutCubic(seg(f, 600, 660)));
        co.x = lerp(600, 580, easeInOutCubic(seg(f, 580, 640)));
        lu.x = lerp(745, 620, easeInOutCubic(seg(f, 600, 660)));
        cl.y = GY - 20; pl.y = GY - 20; an.y = GY - 20; co.y = GY - 20; lu.y = GY - 20;
        pl.motion = f < 660; cl.motion = false; an.motion = pl.motion; co.motion = f < 640; lu.motion = pl.motion;
        pl.expr = f >= 560 && f < 620 ? "exclaim" : (f >= 640 ? "heart" : null); pl.mood = "happy";
        cl.expr = f >= 560 ? (f >= 640 ? "heart" : "exclaim") : null; cl.mood = "happy";
        co.expr = f >= 560 ? (f >= 640 ? "heart" : "exclaim") : null; co.mood = "happy"; // Coral impressed
        an.expr = co.expr; lu.expr = co.expr;
        if (f >= 640 && f < 690) {
          const bow = Math.abs(Math.sin((f - 640) * 0.1)) * 0.13;
          pl.sy = 1 - bow; co.sy = 1 - bow;
          pl.facing = "right"; co.facing = "left";
        }
        if (f >= 690) { pl.expr = "heart"; co.expr = "heart"; an.expr = "heart"; lu.expr = "heart"; cl.expr = "heart"; }
      }
    }
    return inst("Championship Soccer", "finale", 720, actors, update, (c, f) => {
      scField(c, f);
      const b = ballState(f);
      scBall(c, f, b.x, b.y);
      if (f >= 330 && f < 420) { // Coral's pointer at the gap
        drawProp(c, "glowDot", 700, GY - 40, f, { radius: 6 + Math.abs(Math.sin(f * 0.15)) * 6, lit: true });
      }
      scGoalFlash(c, f, 510, 780);
    });
  }

  function scTelepathic() { // 6: player + Clove sync perfectly — telepathic passing sequence; goal; joy
    const cast = scCast();
    const pl = cast.pl, cl = cast.cl, an = cast.an, co = cast.co, lu = cast.lu;
    const actors = cast.actors;
    // one-touch triangle: pl(460)->cl(400)->pl(500)->cl(580)->pl(660) while they converge right
    function ballState(f) {
      if (f < 140) return scIdle(f, 460);
      if (f < 180) return scAt(f, [{ f0: 140, f1: 180, x0: 460, y0: SC_BY, x1: 380, y1: SC_BY }]);
      if (f < 200) return scIdle(f, 380);
      if (f < 240) return scAt(f, [{ f0: 200, f1: 240, x0: 380, y0: SC_BY, x1: 460, y1: SC_BY }]);
      if (f < 280) return scIdle(f, 460);
      if (f < 300) return scAt(f, [{ f0: 285, f1: 300, x0: 460, y0: SC_BY, x1: 400, y1: SC_BY, arc: 14 }]);
      if (f < 320) return scAt(f, [{ f0: 305, f1: 320, x0: 400, y0: SC_BY, x1: 500, y1: SC_BY, arc: 14 }]);
      if (f < 340) return scAt(f, [{ f0: 325, f1: 340, x0: 500, y0: SC_BY, x1: 580, y1: SC_BY, arc: 14 }]);
      if (f < 360) return scAt(f, [{ f0: 345, f1: 360, x0: 580, y0: SC_BY, x1: 660, y1: SC_BY, arc: 14 }]);
      if (f < 420) return scAt(f, [{ f0: 365, f1: 420, x0: 660, y0: SC_BY, x1: 680, y1: SC_BY }]);
      if (f < 435) return scAt(f, [{ f0: 420, f1: 435, x0: 680, y0: SC_BY, x1: 700, y1: SC_BY }]); // one-touch settle
      if (f < 460) return scAt(f, [{ f0: 435, f1: 460, x0: 700, y0: SC_BY, x1: 792, y1: GY - 55, arc: 30 }]);
      if (f < 510) return scAt(f, [{ f0: 460, f1: 510, x0: 792, y0: GY - 55, x1: 768, y1: SC_BY }]);
      return { x: 768, y: SC_BY };
    }
    function update(f) {
      reset(actors);
      pl.x = 460; pl.y = GY - 20; pl.facing = "right";
      cl.x = 380; cl.y = GY - 20; cl.facing = "right";
      an.x = 560; an.y = GY - 20; an.facing = "left";
      co.x = 630; co.y = GY - 20; co.facing = "left";
      lu.x = 745; lu.y = GY - 20; lu.facing = "left";
      cl.expr = f < 60 ? "sweat" : (f < 120 ? "lightbulb" : null);
      if (f >= 140 && f < 280) { // normal exchange — they start reading each other
        pl.x = lerp(460, 440, seg(f, 180, 240));
        cl.x = lerp(380, 400, seg(f, 180, 260));
        pl.motion = true; cl.motion = true;
        pl.expr = f >= 240 ? "lightbulb" : null;
        cl.expr = f >= 240 ? "lightbulb" : null;
      } else if (f >= 280 && f < 420) { // the telepathic sequence: converged sprints, one-touch triangle
        const conv = easeInOutCubic(seg(f, 280, 400));
        pl.x = lerp(440, 640, conv);
        cl.x = lerp(400, 560, conv);
        const sync = Math.abs(Math.sin(f * 0.25)) * 8; // matched running bounce
        pl.y = GY - 20 - sync; cl.y = GY - 20 - sync;
        pl.motion = true; cl.motion = true;
        pl.expr = "exclaim"; cl.expr = "exclaim";
        pl.mood = "happy"; cl.mood = "happy";
        // ghosts lose the thread
        an.x = lerp(560, 600, seg(f, 280, 400)); an.expr = f >= 300 ? "exclaim" : null; an.mood = "wide";
        co.x = lerp(630, 660, seg(f, 280, 400)); co.expr = f >= 300 ? "exclaim" : null; co.mood = "wide";
        lu.x = 745; lu.sy = 1 - Math.abs(Math.sin(f * 0.1)) * 0.08; lu.expr = f >= 320 ? "exclaim" : null;
      } else if (f >= 420 && f < 510) { // one-touch finish — GOAL
        pl.x = f < 460 ? lerp(640, 660, seg(f, 420, 445)) : lerp(660, 620, seg(f, 470, 520));
        pl.y = GY - 20;
        pl.expr = f >= 460 ? "exclaim" : "lightbulb"; pl.mood = "happy";
        cl.x = lerp(560, 580, seg(f, 420, 470)); cl.y = GY - 20;
        cl.expr = f >= 460 ? "exclaim" : "lightbulb"; cl.mood = "happy";
        an.x = 600; co.x = 660; lu.x = 745;
        an.expr = f >= 460 ? "exclaim" : null; co.expr = an.expr; lu.expr = an.expr;
        if (f >= 460 && f < 505) { const hj = Math.abs(Math.sin((f - 460) * 0.2)) * 16 * (1 - seg(f, 495, 505)); pl.y -= hj; cl.y -= hj * 0.8; }
      } else { // joy: ghosts join the celebration; huddle; group bow
        pl.x = lerp(620, 480, easeInOutCubic(seg(f, 560, 620)));
        cl.x = lerp(580, 520, easeInOutCubic(seg(f, 560, 620)));
        an.x = lerp(600, 560, easeInOutCubic(seg(f, 540, 600)));
        co.x = lerp(660, 600, easeInOutCubic(seg(f, 540, 600)));
        lu.x = lerp(745, 640, easeInOutCubic(seg(f, 540, 600)));
        pl.y = GY - 20; cl.y = GY - 20; an.y = GY - 20; co.y = GY - 20; lu.y = GY - 20;
        pl.motion = f < 620; cl.motion = pl.motion; an.motion = f < 600; co.motion = an.motion; lu.motion = an.motion;
        if (f >= 510 && f < 560) { // synchronized joy hops — the whole team in rhythm
          const hj = Math.abs(Math.sin(f * 0.2)) * 10;
          pl.y -= hj; cl.y -= hj; an.y -= hj * 0.6; co.y -= hj * 0.6; lu.y -= hj * 0.6;
        }
        pl.expr = "heart"; cl.expr = "heart"; an.expr = "heart"; co.expr = "heart"; lu.expr = "heart";
        pl.mood = "happy"; cl.mood = "happy";
        if (f >= 640 && f < 690) { const bow = Math.abs(Math.sin((f - 640) * 0.1)) * 0.13; pl.sy = 1 - bow; cl.sy = 1 - bow; an.sy = 1 - bow; co.sy = 1 - bow; lu.sy = 1 - bow; }
      }
    }
    return inst("Championship Soccer", "finale", 720, actors, update, (c, f) => {
      scField(c, f);
      const b = ballState(f);
      scBall(c, f, b.x, b.y);
      scGoalFlash(c, f, 460, 780);
      // sync link: a faint shimmer between player and Clove during the sequence
      if (f >= 285 && f < 420) {
        const mx = (pl.x + cl.x) / 2, my = GY - 40;
        drawProp(c, "glowDot", mx, my, f, { radius: 4 + Math.abs(Math.sin(f * 0.2)) * 5, lit: true });
      }
    });
  }

  function scGracefulDefeat() { // 7: ghosts see the player earned it and let them win; graceful defeat; crown
    const cast = scCast();
    const pl = cast.pl, cl = cast.cl, an = cast.an, co = cast.co, lu = cast.lu;
    const actors = cast.actors;
    function ballState(f) {
      if (f < 240) return scIdle(f, 480);
      if (f < 340) return { x: pl.x + 20, y: SC_BY }; // player carries it in
      if (f < 430) return scAt(f, [{ f0: 345, f1: 430, x0: 660, y0: SC_BY, x1: 690, y1: SC_BY }]);
      if (f < 460) return scAt(f, [{ f0: 430, f1: 460, x0: 690, y0: SC_BY, x1: 792, y1: GY - 55, arc: 35 }]);
      if (f < 520) return scAt(f, [{ f0: 460, f1: 520, x0: 792, y0: GY - 55, x1: 768, y1: SC_BY }]);
      return { x: 768, y: SC_BY };
    }
    function update(f) {
      reset(actors);
      pl.x = 420; pl.y = GY - 20; pl.facing = "right";
      cl.x = 350; cl.y = GY - 20; cl.facing = "right";
      an.x = 560; an.y = GY - 20; an.facing = "left";
      co.x = 630; co.y = GY - 20; co.facing = "left";
      lu.x = 745; lu.y = GY - 20; lu.facing = "left";
      cl.expr = f < 60 ? "sweat" : (f < 120 ? "lightbulb" : null);
      if (f >= 200 && f < 240) pl.x = lerp(420, 460, seg(f, 200, 240)); // walk on before the drive
      if (f >= 240 && f < 460) { // the earned drive; ghosts yield without diving in
        pl.x = f < 340 ? lerp(460, 640, easeInOutCubic(seg(f, 245, 340))) : lerp(640, 690, seg(f, 345, 430));
        pl.y = GY - 20 - Math.abs(Math.sin(f * 0.2)) * 6 * seg(f, 240, 252) * (1 - seg(f, 448, 460)); pl.motion = true;
        pl.expr = f >= 400 ? "exclaim" : "lightbulb"; pl.mood = "happy";
        cl.x = lerp(350, 600, easeInOutCubic(seg(f, 260, 420))); cl.motion = f < 420;
        cl.expr = f >= 400 ? "exclaim" : null; cl.mood = "happy";
        an.x = lerp(560, 610, easeInOutCubic(seg(f, 260, 420))); // yields, never commits
        an.expr = f >= 440 ? "exclaim" : null;
        co.x = lerp(630, 660, easeInOutCubic(seg(f, 260, 420)));
        lu.x = f < 400 ? 745 : lerp(745, 700, easeInOutCubic(seg(f, 400, 445))); // drifts off his line — visibly letting it in
        lu.expr = f >= 430 ? "exclaim" : null;
      } else if (f >= 460 && f < 540) { // GOAL — player celebrates; ghosts gather, heads up, then bow
        pl.x = lerp(690, 560, easeInOutCubic(seg(f, 490, 540)));
        cl.x = lerp(600, 500, easeInOutCubic(seg(f, 490, 540)));
        an.x = lerp(610, 600, easeInOutCubic(seg(f, 490, 540)));
        co.x = lerp(660, 640, easeInOutCubic(seg(f, 490, 540)));
        lu.x = lerp(700, 680, easeInOutCubic(seg(f, 490, 540)));
        pl.y = GY - 20; cl.y = GY - 20; an.y = GY - 20; co.y = GY - 20; lu.y = GY - 20;
        pl.motion = f < 540; cl.motion = pl.motion; an.motion = pl.motion; co.motion = pl.motion; lu.motion = pl.motion;
        if (f >= 460 && f < 500) { const hj = Math.abs(Math.sin((f - 460) * 0.2)) * 16 * (1 - seg(f, 490, 500)); pl.y -= hj; cl.y -= hj * 0.8; }
        pl.expr = f >= 460 && f < 500 ? "exclaim" : null; pl.mood = "happy";
        cl.expr = pl.expr; cl.mood = "happy";
        an.expr = f >= 460 ? "exclaim" : null; an.mood = "happy";
        co.expr = an.expr; co.mood = "happy";
        lu.expr = an.expr; lu.mood = "happy";
      } else { // the bows: ghosts honor the winner; the player bows back; crown
        pl.x = 560; cl.x = 500; an.x = 600; co.x = 640; lu.x = 680;
        pl.y = GY - 20; cl.y = GY - 20; an.y = GY - 20; co.y = GY - 20; lu.y = GY - 20;
        pl.motion = false; cl.motion = false; an.motion = false; co.motion = false; lu.motion = false;
        pl.facing = "right"; cl.facing = "right"; an.facing = "left"; co.facing = "left"; lu.facing = "left";
        // staggered bows from the ghosts
        const bAn = f >= 545 && f < 590 ? Math.abs(Math.sin((f - 545) * 0.1)) * 0.14 * (1 - seg(f, 580, 590)) : 0;
        const bCo = f >= 565 && f < 610 ? Math.abs(Math.sin((f - 565) * 0.1)) * 0.14 * (1 - seg(f, 600, 610)) : 0;
        const bLu = f >= 585 && f < 630 ? Math.abs(Math.sin((f - 585) * 0.1)) * 0.14 * (1 - seg(f, 620, 630)) : 0;
        an.sy = 1 - bAn; co.sy = 1 - bCo; lu.sy = 1 - bLu;
        // player bows back humbly
        if (f >= 630 && f < 680) pl.sy = 1 - Math.abs(Math.sin((f - 630) * 0.1)) * 0.13 * (1 - seg(f, 670, 680));
        pl.expr = f >= 545 && f < 630 ? "lightbulb" : (f >= 680 ? "heart" : "exclaim");
        pl.mood = "happy";
        cl.expr = f >= 545 ? "heart" : "exclaim"; cl.mood = "happy";
        an.expr = f >= 630 ? "heart" : "exclaim"; an.mood = "happy";
        co.expr = an.expr; co.mood = "happy";
        lu.expr = f >= 630 ? "heart" : "exclaim"; lu.mood = "happy";
      }
    }
    return inst("Championship Soccer", "finale", 720, actors, update, (c, f) => {
      scField(c, f);
      const b = ballState(f);
      scBall(c, f, b.x, b.y);
      scGoalFlash(c, f, 460, 780);
      scCrown(c, f, pl, 660);
    });
  }

  function scPenaltyShootout() { // 8: match ends level; penalty shootout; Lumen dives and misses; player takes the decider; crown
    const cast = scCast();
    const pl = cast.pl, cl = cast.cl, an = cast.an, co = cast.co, lu = cast.lu;
    const actors = cast.actors;
    const K = 620; // kick spot
    const STRIKES = [[375, 393], [460, 478], [545, 563], [625, 643]];
    function ballState(f) {
      if (f < 110) return scIdle(f, 480);
      if (f < 150) return scAt(f, [{ f0: 110, f1: 150, x0: 480, y0: SC_BY, x1: 300, y1: SC_BY }]); // Angler carries left
      if (f < 175) return scAt(f, [{ f0: 150, f1: 175, x0: 300, y0: SC_BY, x1: 178, y1: GY - 50, arc: 30 }]); // ghost shot
      if (f < 220) return { x: 178, y: GY - 50 }; // in the net
      if (f < 250) return scAt(f, [{ f0: 220, f1: 250, x0: 178, y0: GY - 50, x1: 480, y1: SC_BY }]); // reset to center
      if (f < 275) return scIdle(f, 480);
      if (f < 295) return scAt(f, [{ f0: 275, f1: 295, x0: 480, y0: SC_BY, x1: 792, y1: GY - 55, arc: 35 }]); // equalizer
      if (f < 340) return scAt(f, [{ f0: 295, f1: 340, x0: 792, y0: GY - 55, x1: 768, y1: SC_BY }]); // settle
      if (f < 360) return scAt(f, [{ f0: 340, f1: 360, x0: 768, y0: SC_BY, x1: K, y1: SC_BY }]); // to the kick spot
      // shootout kicks (pl, an, cl, pl) with returns between
      if (f < 375) return { x: K, y: SC_BY };
      if (f < 393) return scAt(f, [{ f0: 375, f1: 393, x0: K, y0: SC_BY, x1: 792, y1: GY - 55, arc: 35 }]);
      if (f < 415) return scAt(f, [{ f0: 393, f1: 415, x0: 792, y0: GY - 55, x1: 768, y1: SC_BY }]);
      if (f < 435) return scAt(f, [{ f0: 415, f1: 435, x0: 768, y0: SC_BY, x1: K, y1: SC_BY }]);
      if (f < 460) return { x: K, y: SC_BY };
      if (f < 478) return scAt(f, [{ f0: 460, f1: 478, x0: K, y0: SC_BY, x1: 792, y1: GY - 55, arc: 35 }]);
      if (f < 495) return scAt(f, [{ f0: 478, f1: 495, x0: 792, y0: GY - 55, x1: 768, y1: SC_BY }]);
      if (f < 520) return scAt(f, [{ f0: 500, f1: 520, x0: 768, y0: SC_BY, x1: K, y1: SC_BY }]);
      if (f < 545) return { x: K, y: SC_BY };
      if (f < 563) return scAt(f, [{ f0: 545, f1: 563, x0: K, y0: SC_BY, x1: 792, y1: GY - 55, arc: 35 }]);
      if (f < 580) return scAt(f, [{ f0: 563, f1: 580, x0: 792, y0: GY - 55, x1: 768, y1: SC_BY }]);
      if (f < 600) return scAt(f, [{ f0: 585, f1: 600, x0: 768, y0: SC_BY, x1: K, y1: SC_BY }]);
      if (f < 625) return { x: K, y: SC_BY };
      if (f < 643) return scAt(f, [{ f0: 625, f1: 643, x0: K, y0: SC_BY, x1: 792, y1: GY - 55, arc: 35 }]);
      if (f < 660) return scAt(f, [{ f0: 643, f1: 660, x0: 792, y0: GY - 55, x1: 768, y1: SC_BY }]);
      return { x: 768, y: SC_BY };
    }
    function update(f) {
      reset(actors);
      pl.x = 420; pl.y = GY - 20; pl.facing = "right";
      cl.x = 350; cl.y = GY - 20; cl.facing = "right";
      an.x = 560; an.y = GY - 20; an.facing = "left";
      co.x = 630; co.y = GY - 20; co.facing = "left";
      lu.x = 745; lu.y = GY - 20; lu.facing = "left";
      cl.expr = f < 60 ? "sweat" : (f < 110 ? "lightbulb" : null);
      if (f < 80) { // formation
        // defaults hold
      } else if (f < 220) { // ghosts strike first: Angler carries left, scores on the left goal
        const run = easeInOutCubic(seg(f, 110, 150));
        an.x = lerp(560, 320, run); an.motion = f >= 110 && f < 160; an.facing = "left";
        an.expr = f >= 150 && f < 185 ? "exclaim" : (f >= 185 ? "heart" : null); an.mood = "happy";
        pl.x = lerp(420, 335, seg(f, 110, 160)); pl.facing = "left"; pl.motion = f >= 110 && f < 160;
        pl.expr = f >= 175 ? "sweat" : null; pl.mood = f >= 175 ? "sad" : null;
        co.x = lerp(630, 555, seg(f, 120, 180)); co.facing = "left"; co.motion = f >= 120 && f < 180;
        lu.x = 745;
        if (f >= 175 && f < 215) { const hj = Math.abs(Math.sin((f - 175) * 0.2)) * 12 * (1 - seg(f, 205, 215)); an.y -= hj; co.y -= hj; }
        cl.x = lerp(350, 400, seg(f, 175, 215)); cl.mood = "wide";
      } else if (f < 295) { // reset + player equalizer
        an.x = lerp(320, 560, easeInOutCubic(seg(f, 220, 280))); an.facing = "left";
        co.x = lerp(555, 630, easeInOutCubic(seg(f, 220, 280)));
        pl.x = f < 270 ? lerp(335, 465, easeInOutCubic(seg(f, 230, 270))) : 465;
        pl.facing = "right";
        if (f >= 275 && f < 295) { pl.sy = 1 - Math.abs(Math.sin((f - 275) * 0.25)) * 0.06; pl.expr = "exclaim"; } // strike lunge
        cl.x = lerp(400, 440, seg(f, 220, 280));
        lu.x = 745;
      } else if (f < 340) { // level — brief celebration
        an.x = 560; co.x = 630; lu.x = 745;
        pl.x = lerp(465, 480, seg(f, 295, 310)); cl.x = lerp(440, 460, seg(f, 295, 340));
        const hj = Math.abs(Math.sin(f * 0.2)) * 12 * (1 - seg(f, 325, 340));
        pl.y -= hj; cl.y -= hj; an.y -= hj; co.y -= hj;
        pl.expr = "exclaim"; cl.expr = "exclaim"; an.expr = "heart"; co.expr = "heart";
        pl.mood = "happy"; cl.mood = "happy"; an.mood = "happy"; co.mood = "happy";
      } else if (f < 650) { // the shootout
        lu.x = lerp(745, 720, seg(f, 340, 360)); lu.y = GY - 20; lu.facing = "left";
        for (const [s0, s1] of STRIKES) {
          if (f >= s0 && f < (s1 < 643 ? s1 + 6 : 650)) { // final dive is held through the celebration start
            lu.x = lerp(720, 700, seg(f, s0, s0 + 8)); lu.sy = 0.82;
            lu.expr = "exclaim"; lu.mood = "wide";
          } else if (f >= s1 + 6 && f < s1 + 22 && s1 < 643) {
            lu.x = lerp(700, 720, seg(f, s1 + 6, s1 + 22)); lu.expr = "sweat";
          }
        }
        // kick 1 — player
        pl.x = f < 375 ? lerp(480, 600, easeInOutCubic(seg(f, 355, 375))) : (f < 415 ? 600 : lerp(600, 500, easeInOutCubic(seg(f, 420, 460))));
        pl.facing = "right";
        if (f >= 375 && f < 393) { pl.sy = 0.94; pl.expr = "exclaim"; }
        // kick 2 — Angler
        an.x = f < 460 ? lerp(560, 600, easeInOutCubic(seg(f, 435, 455))) : (f < 500 ? 600 : lerp(600, 560, easeInOutCubic(seg(f, 505, 540))));
        an.facing = f >= 435 && f < 505 ? "right" : "left";
        if (f >= 460 && f < 478) { an.sy = 0.94; an.expr = "exclaim"; }
        // kick 3 — Clove
        cl.x = f < 545 ? lerp(460, 600, easeInOutCubic(seg(f, 520, 540))) : (f < 585 ? 600 : lerp(600, 520, easeInOutCubic(seg(f, 590, 615))));
        cl.facing = "right";
        if (f >= 545 && f < 563) { cl.sy = 0.94; cl.expr = "exclaim"; }
        // kick 4 — player, the decider
        if (f >= 600) pl.x = lerp(500, 600, easeInOutCubic(seg(f, 600, 620)));
        if (f >= 625 && f < 643) { pl.sy = 0.94; pl.expr = "exclaim"; }
        co.x = lerp(630, 660, seg(f, 340, 365)); co.facing = "right"; co.mood = "wide";
        if (f >= 393 && f < 460) co.expr = "exclaim"; // reacting to goals
        if (f >= 478 && f < 545) co.expr = "exclaim";
        if (f >= 563 && f < 625) co.expr = "exclaim";
      } else { // celebration: gather, crown on the player, hearts
        pl.x = lerp(600, 480, easeInOutCubic(seg(f, 650, 690)));
        cl.x = lerp(520, 500, easeInOutCubic(seg(f, 650, 690)));
        an.x = lerp(560, 540, easeInOutCubic(seg(f, 650, 690)));
        co.x = lerp(660, 580, easeInOutCubic(seg(f, 650, 690)));
        lu.x = lerp(700, 620, easeInOutCubic(seg(f, 650, 690))); // rises from the final dive
        pl.y = GY - 20; cl.y = GY - 20; an.y = GY - 20; co.y = GY - 20; lu.y = GY - 20;
        if (f >= 650 && f < 700) { const hj = Math.abs(Math.sin(f * 0.2)) * 12 * seg(f, 650, 662) * (1 - seg(f, 688, 700)); pl.y -= hj; cl.y -= hj; an.y -= hj; co.y -= hj; lu.y -= hj; }
        pl.facing = "right"; cl.facing = "right"; an.facing = "left"; co.facing = "left"; lu.facing = "left";
        pl.expr = f >= 690 ? "heart" : "exclaim"; pl.mood = "happy";
        cl.expr = "heart"; an.expr = "heart"; co.expr = "heart"; lu.expr = "heart";
        cl.mood = "happy"; an.mood = "happy"; co.mood = "happy"; lu.mood = "happy";
      }
    }
    return inst("Championship Soccer", "finale", 720, actors, update, (c, f) => {
      scField(c, f);
      const b = ballState(f);
      scBall(c, f, b.x, b.y);
      scGoalFlash(c, f, 175, 180); // ghosts strike first
      scGoalFlash(c, f, 295, 780); // equalizer
      for (const [s0, s1] of STRIKES) scGoalFlash(c, f, s1, 780); // shootout goals
      scCrown(c, f, pl, 660);
    });
  }

  function scNoGoalSportsmanship() { // 9: two attacks saved by Lumen; Angler goes down; the player stops the counter and helps him up; crown of respect, no goal
    const cast = scCast();
    const pl = cast.pl, cl = cast.cl, an = cast.an, co = cast.co, lu = cast.lu;
    const actors = cast.actors;
    function ballState(f) {
      if (f < 205) return scIdle(f, 480);
      if (f < 245) return scAt(f, [{ f0: 205, f1: 245, x0: 480, y0: SC_BY, x1: 620, y1: SC_BY }]); // carry right
      if (f < 270) return scAt(f, [{ f0: 245, f1: 270, x0: 620, y0: SC_BY, x1: 760, y1: GY - 45, arc: 30 }]); // shot 1
      if (f < 300) return scAt(f, [{ f0: 270, f1: 300, x0: 760, y0: GY - 45, x1: 640, y1: SC_BY }]); // SAVE + rebound
      if (f < 330) return scAt(f, [{ f0: 300, f1: 330, x0: 640, y0: SC_BY, x1: 500, y1: SC_BY }]); // recycle
      if (f < 370) return scAt(f, [{ f0: 330, f1: 370, x0: 500, y0: SC_BY, x1: 640, y1: SC_BY }]); // re-attack carry
      if (f < 395) return scAt(f, [{ f0: 370, f1: 395, x0: 640, y0: SC_BY, x1: 760, y1: GY - 45, arc: 30 }]); // shot 2
      if (f < 425) return scAt(f, [{ f0: 395, f1: 425, x0: 760, y0: GY - 45, x1: 560, y1: SC_BY }]); // SAVE + rebound into midfield
      if (f < 560) return { x: 560, y: SC_BY }; // loose ball
      if (f < 600) return scAt(f, [{ f0: 560, f1: 600, x0: 560, y0: SC_BY, x1: 480, y1: SC_BY }]); // ghosts kick it back
      return { x: 480, y: SC_BY };
    }
    function downAmt(f) { // 0 standing, 1 flat — trips at 440, helped up 490-515
      if (f < 440) return 0;
      if (f < 490) return seg(f, 440, 452);
      return 1 - easeOutCubic(seg(f, 490, 515));
    }
    function update(f) {
      reset(actors);
      pl.x = 420; pl.y = GY - 20; pl.facing = "right";
      cl.x = 350; cl.y = GY - 20; cl.facing = "right";
      an.x = 560; an.y = GY - 20; an.facing = "left";
      co.x = 630; co.y = GY - 20; co.facing = "left";
      lu.x = 745; lu.y = GY - 20; lu.facing = "left";
      const d = downAmt(f);
      const save1 = f >= 245 && f < 300, save2 = f >= 370 && f < 425;
      // Angler: follows play, chases the loose ball, goes down at 440, is helped up
      an.x = f >= 580 ? lerp(560, 540, easeInOutCubic(seg(f, 580, 640)))
        : (f < 400 ? lerp(560, 620, seg(f, 250, 395)) : lerp(620, 560, easeInOutCubic(seg(f, 400, 435))));
      an.y = GY - 20 + d * 12;
      an.sy = 1 - d * 0.4;
      an.facing = f >= 250 && f < 400 ? "right" : "left";
      an.expr = f >= 440 && f < 500 ? "sweat" : (f >= 500 && f < 540 ? "lightbulb" : (f >= 555 ? "heart" : null));
      an.mood = f >= 440 && f < 515 ? "sad" : (f >= 515 ? "happy" : null);
      // Player: two attacks, then stops the counter and helps Angler up
      if (f < 300) { // attack 1: carry, shot, SAVE
        pl.x = f < 245 ? lerp(420, 600, easeInOutCubic(seg(f, 205, 245))) : 600;
        pl.motion = f >= 205 && f < 245;
        if (f >= 245 && f < 270) pl.sy = 1 - Math.abs(Math.sin((f - 245) * 0.25)) * 0.06;
        pl.expr = f >= 245 ? "exclaim" : "lightbulb";
      } else if (f < 370) { // recycle + re-attack
        pl.x = f < 335 ? lerp(600, 520, seg(f, 300, 335)) : lerp(520, 600, seg(f, 335, 370));
        pl.motion = (f >= 300 && f < 370);
      } else if (f < 450) { // attack 2: carry, shot 2, SAVE
        pl.x = f < 395 ? 600 : lerp(600, 610, seg(f, 395, 425));
        if (f >= 370 && f < 395) pl.sy = 1 - Math.abs(Math.sin((f - 370) * 0.25)) * 0.06;
        pl.expr = f >= 370 ? "exclaim" : "lightbulb";
      } else if (f < 580) { // stops the counter, runs back, helps him up
        pl.x = lerp(610, 545, easeInOutCubic(seg(f, 450, 485)));
        pl.motion = f >= 450 && f < 485;
        pl.expr = f >= 450 && f < 500 ? "exclaim" : (f >= 500 && f < 540 ? "lightbulb" : null);
      } else { // gather, crown of respect, group bow, hearts
        pl.x = lerp(545, 480, easeInOutCubic(seg(f, 580, 640)));
        pl.expr = f >= 640 ? "heart" : null;
        pl.mood = "happy";
      }
      // Clove and Coral follow the play, then gather
      cl.x = f >= 580 ? lerp(460, 500, easeInOutCubic(seg(f, 580, 640))) : lerp(350, 460, seg(f, 245, 395));
      cl.expr = f < 60 ? "sweat" : (f < 120 ? "lightbulb" : (f >= 520 && f < 555 ? "exclaim" : (f >= 555 ? "heart" : null)));
      cl.mood = f >= 520 ? "happy" : null;
      cl.motion = f >= 245 && f < 395;
      co.x = f >= 580 ? lerp(655, 580, easeInOutCubic(seg(f, 580, 640))) : lerp(630, 655, seg(f, 250, 395));
      co.expr = f >= 520 && f < 555 ? "exclaim" : (f >= 555 ? "heart" : null);
      co.mood = f >= 520 ? "happy" : null;
      // Lumen: braces for both saves, then is impressed
      lu.x = f >= 580 ? lerp(745, 620, easeInOutCubic(seg(f, 580, 640))) : 745;
      lu.sy = (save1 || save2) ? 0.85 : 1;
      lu.expr = (save1 || save2) ? "exclaim" : (f >= 555 ? "heart" : null);
      lu.mood = (save1 || save2) ? "wide" : (f >= 555 ? "happy" : null);
      // Group bow 660-700
      if (f >= 660 && f < 700) {
        const bow = Math.abs(Math.sin((f - 660) * 0.1)) * 0.13 * seg(f, 660, 668) * (1 - seg(f, 690, 700));
        pl.sy = 1 - bow; cl.sy = 1 - bow; an.sy = 1 - bow; co.sy = 1 - bow; lu.sy = 1 - bow;
      }
      // Everyone faces the celebration during the gather
      if (f >= 580) { pl.facing = "right"; cl.facing = "right"; an.facing = "left"; co.facing = "left"; lu.facing = "left"; }
    }
    return inst("Championship Soccer", "finale", 720, actors, update, (c, f) => {
      scField(c, f);
      const b = ballState(f);
      scBall(c, f, b.x, b.y);
      scCrown(c, f, pl, 650);
    });
  }

  function scPracticeAll() { // 10: everyone as one team — passing drill, free play, shared joy; NO crown
    const cast = scCast();
    const pl = cast.pl, cl = cast.cl, an = cast.an, co = cast.co, lu = cast.lu;
    const actors = cast.actors;
    function ballState(f) {
      if (f < 80) return scIdle(f, 480);
      if (f < 140) return scAt(f, [{ f0: 80, f1: 110, x0: 480, y0: SC_BY, x1: 340, y1: SC_BY, arc: 20 }]);
      if (f < 200) return scAt(f, [{ f0: 140, f1: 170, x0: 340, y0: SC_BY, x1: 410, y1: SC_BY, arc: 20 }]);
      if (f < 260) return scAt(f, [{ f0: 200, f1: 230, x0: 410, y0: SC_BY, x1: 480, y1: SC_BY, arc: 20 }]);
      if (f < 320) return scAt(f, [{ f0: 260, f1: 290, x0: 480, y0: SC_BY, x1: 550, y1: SC_BY, arc: 20 }]);
      if (f < 380) return scAt(f, [{ f0: 320, f1: 350, x0: 550, y0: SC_BY, x1: 620, y1: SC_BY, arc: 20 }]);
      if (f < 440) return scAt(f, [{ f0: 380, f1: 410, x0: 620, y0: SC_BY, x1: 480, y1: SC_BY, arc: 20 }]);
      if (f < 500) return scAt(f, [{ f0: 440, f1: 470, x0: 480, y0: SC_BY, x1: 340, y1: SC_BY, arc: 20 }]);
      if (f < 545) return scAt(f, [{ f0: 500, f1: 530, x0: 340, y0: SC_BY, x1: 410, y1: SC_BY, arc: 20 }]);
      if (f < 575) return scAt(f, [{ f0: 545, f1: 575, x0: 410, y0: SC_BY, x1: 480, y1: SC_BY, arc: 25 }]);
      return { x: 480, y: SC_BY - Math.abs(Math.sin((f - 575) * 0.15)) * 18 }; // free-play bounce
    }
    function trap(a, f, tArr) { // small squash pulse when a pass arrives
      if (f >= tArr && f < tArr + 22) {
        const p = (f - tArr) / 22;
        a.sy = 1 - Math.sin(p * Math.PI) * 0.12;
        a.expr = "exclaim";
      }
    }
    function update(f) {
      reset(actors);
      pl.x = 480; pl.y = GY - 20;
      cl.x = 340; cl.y = GY - 20;
      an.x = 620; an.y = GY - 20;
      co.x = 410; co.y = GY - 20;
      lu.x = 550; lu.y = GY - 20;
      const b = ballState(f);
      pl.facing = b.x >= pl.x ? "right" : "left";
      cl.facing = b.x >= cl.x ? "right" : "left";
      an.facing = b.x >= an.x ? "right" : "left";
      co.facing = b.x >= co.x ? "right" : "left";
      lu.facing = b.x >= lu.x ? "right" : "left";
      cl.expr = f < 80 ? "lightbulb" : null;
      if (f < 560) { // passing drill: eight touches around the arc
        trap(cl, f, 110); trap(co, f, 170); trap(pl, f, 230); trap(lu, f, 290);
        trap(an, f, 350); trap(pl, f, 410); trap(cl, f, 470); trap(co, f, 530);
        const idle = Math.abs(Math.sin(f * 0.12)) * 4;
        pl.y -= idle; cl.y -= idle; an.y -= idle; co.y -= idle; lu.y -= idle;
      } else if (f < 640) { // free-play joy: everyone bounces with the loose ball
        const hj = Math.abs(Math.sin(f * 0.2)) * 10 * seg(f, 560, 580) * (1 - seg(f, 625, 640));
        pl.y -= hj; cl.y -= hj; an.y -= hj; co.y -= hj; lu.y -= hj;
        pl.expr = "heart"; cl.expr = "heart"; an.expr = "heart"; co.expr = "heart"; lu.expr = "heart";
        pl.mood = "happy"; cl.mood = "happy"; an.mood = "happy"; co.mood = "happy"; lu.mood = "happy";
      } else { // group bow, then joy jumps to the finish — no crown
        pl.y = GY - 20; cl.y = GY - 20; an.y = GY - 20; co.y = GY - 20; lu.y = GY - 20;
        if (f >= 640 && f < 684) {
          const bow = Math.abs(Math.sin((f - 640) * 0.1)) * 0.13 * seg(f, 640, 648) * (1 - seg(f, 672, 684));
          pl.sy = 1 - bow; cl.sy = 1 - bow; an.sy = 1 - bow; co.sy = 1 - bow; lu.sy = 1 - bow;
        }
        if (f >= 690) {
          const hj = Math.abs(Math.sin((f - 690) * 0.25)) * 14 * (1 - seg(f, 705, 720));
          pl.y -= hj; cl.y -= hj; an.y -= hj; co.y -= hj; lu.y -= hj;
        }
        pl.expr = "heart"; cl.expr = "heart"; an.expr = "heart"; co.expr = "heart"; lu.expr = "heart";
        pl.mood = "happy"; cl.mood = "happy"; an.mood = "happy"; co.mood = "happy"; lu.mood = "happy";
      }
    }
    return inst("Championship Soccer", "finale", 720, actors, update, (c, f) => {
      scField(c, f);
      const b = ballState(f);
      scBall(c, f, b.x, b.y);
    });
  }

  const SC_STORIES = [scCloveAssist, scAnglerFirst, scLumenSave, scCloveScores, scCoralStrategy, scTelepathic, scGracefulDefeat, scPenaltyShootout, scNoGoalSportsmanship, scPracticeAll];
  function buildSC(V) { return SC_STORIES[V.story](); }
  registerAnimation({ id: 10, title: "Championship Soccer", scene: "finale", duration: 720, variants: VARIANTS(), build: buildSC });

  // ===== FLAT LIST (viewer) =====
  window.VB_LIST = [];
  window.VB.ANIMATIONS.forEach(function (def) {
    def.variants.forEach(function (V, i) {
      window.VB_LIST.push({ def: def, V: V, label: def.id + ". " + def.title + " — var " + (i + 1) });
    });
  });
})();