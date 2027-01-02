// Info panel (right column): static SVG art + live CONFIG values.
//
// The art below is static markup that mirrors the in-game canvas drawing:
// the ghost pictures mirror drawGhost (js/render.js) and the fruit
// pictures mirror drawFruit (js/render.js). The fruit rows' points and
// level ranges are copied from CONFIG.FRUIT_TABLE (js/config.js) — a
// tiny accepted duplication, the same as the ghost rows already do.
(function () {
  const $ = (id) => document.getElementById(id);
  const fmt = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(2));

  // Static ghost pictures (mirror drawGhost)
  const ghostList = $("ghost-list");
  if (ghostList) ghostList.innerHTML = `
    <div class="info-row">
      <svg class="ghost-pic" width="48" height="59.52" viewBox="0 0 100 124" role="img" aria-label="Angler" style="flex:none">
        <path fill="#ff0000" d="M0 110 L0 30 L12 22 L10 10 L24 18 L38 10 Q50 0 62 10 L76 18 L90 10 L88 22 L100 30 L100 110 Q87.5 96.8 75 110 Q62.5 123.2 50 110 Q37.5 96.8 25 110 Q12.5 123.2 0 110 Z"/>
        <ellipse cx="32" cy="50" rx="11" ry="13" fill="#fff"/>
        <ellipse cx="68" cy="50" rx="11" ry="13" fill="#fff"/>
        <circle cx="32" cy="55" r="4.5" fill="#123"/>
        <circle cx="68" cy="55" r="4.5" fill="#123"/>
        <path d="M20 42 L44 48" stroke="#123" stroke-width="4" stroke-linecap="round" fill="none"/>
        <path d="M80 42 L56 48" stroke="#123" stroke-width="4" stroke-linecap="round" fill="none"/>
        <path d="M30 75 Q50 80 70 75" stroke="#123" stroke-width="3" stroke-linecap="round" fill="none"/>
        <path d="M30 75.5 L36 76 L33 84 Z M40 76.5 L46 77.5 L43 85 Z M50 77.5 L56 76.5 L53 85 Z M60 76 L66 75.5 L63 84 Z" fill="#fff"/>
      </svg>
      <div>
        <strong class="ghost-name" style="color:#ff0000">Angler</strong>
        <p>Chases the player's exact tile (pure pursuit); the "Elroy" speed-up ghost.</p>
      </div>
    </div>
    <div class="info-row">
      <svg class="ghost-pic" width="48" height="59.52" viewBox="0 0 100 124" role="img" aria-label="Coral" style="flex:none">
        <path fill="#ffb8ff" d="M0 110 L0 38.5 A50 35 0 0 1 100 38.5 L100 110 Q87.5 96.8 75 110 Q62.5 123.2 50 110 Q37.5 96.8 25 110 Q12.5 123.2 0 110 Z"/>
        <path d="M22 37 Q32 34 42 37" fill="none" stroke="#123" stroke-width="3" stroke-linecap="round"/>
        <path d="M58 37 Q68 34 78 37" fill="none" stroke="#123" stroke-width="3" stroke-linecap="round"/>
        <path d="M24 36.1 L20 29 M29 34.7 L26 27" fill="none" stroke="#123" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M76 36.1 L80 29 M71 34.7 L74 27" fill="none" stroke="#123" stroke-width="2.5" stroke-linecap="round"/>
        <ellipse cx="32" cy="50" rx="11" ry="13" fill="#fff"/>
        <ellipse cx="68" cy="50" rx="11" ry="13" fill="#fff"/>
        <circle cx="32" cy="54" r="5" fill="#123"/>
        <circle cx="68" cy="54" r="5" fill="#123"/>
        <ellipse cx="20" cy="62" rx="7" ry="4" fill="#ff7ec8" opacity="0.7"/>
        <ellipse cx="80" cy="62" rx="7" ry="4" fill="#ff7ec8" opacity="0.7"/>
        <path d="M38 72 Q50 83 62 72 Z" fill="#123"/>
      </svg>
      <div>
        <strong class="ghost-name" style="color:#ffb8ff">Coral</strong>
        <p>Targets 4 tiles ahead of the player's facing (up-facing: +4 up AND +4 left — original bug).</p>
      </div>
    </div>
    <div class="info-row">
      <svg class="ghost-pic" width="48" height="59.52" viewBox="0 0 100 124" role="img" aria-label="Lumen" style="flex:none">
        <path fill="#00ffff" d="M0 110 L0 33 A36 36 0 0 1 50 13 A36 36 0 0 1 100 33 L100 110 Q87.5 96.8 75 110 Q62.5 123.2 50 110 Q37.5 96.8 25 110 Q12.5 123.2 0 110 Z"/>
        <ellipse cx="32" cy="52" rx="10" ry="10" fill="#fff"/>
        <line x1="22" y1="53" x2="42" y2="53" stroke="#123" stroke-width="3" stroke-linecap="round"/>
        <circle cx="32" cy="57" r="2.5" fill="#123"/>
        <ellipse cx="68" cy="52" rx="10" ry="10" fill="#fff"/>
        <line x1="58" y1="53" x2="78" y2="53" stroke="#123" stroke-width="3" stroke-linecap="round"/>
        <circle cx="68" cy="57" r="2.5" fill="#123"/>
        <line x1="24" y1="41" x2="40" y2="41" stroke="#123" stroke-width="3" stroke-linecap="round"/>
        <line x1="60" y1="41" x2="76" y2="41" stroke="#123" stroke-width="3" stroke-linecap="round"/>
        <path d="M41 72 Q50 75 59 72" stroke="#123" stroke-width="3" fill="none" stroke-linecap="round"/>
        <ellipse cx="50" cy="80" rx="5" ry="7" fill="#ff66b2"/>
      </svg>
      <div>
        <strong class="ghost-name" style="color:#00ffff">Lumen</strong>
        <p>Flanker: target = 2×(tile 2 ahead of the player) − Angler's tile; falls back to the player's tile if Angler is in the house or absent. Up-facing bug: the tile 2 ahead is 2 up <strong>and</strong> 2 left.</p>
      </div>
    </div>
    <div class="info-row">
      <svg class="ghost-pic" width="48" height="59.52" viewBox="0 0 100 124" role="img" aria-label="Clove" style="flex:none">
        <path fill="#ffb852" d="M0 110 L0 29.5 Q0 27.5 1.2 25.9 L18 2.75 Q20 0 22 0 L78 0 Q80 0 82 2.75 L98.8 25.9 Q100 27.5 100 29.5 L100 110 Q87.5 96.8 75 110 Q62.5 123.2 50 110 Q37.5 96.8 25 110 Q12.5 123.2 0 110 Z"/>
        <ellipse cx="32" cy="50" rx="12" ry="13" fill="#fff"/>
        <circle cx="32" cy="53" r="5" fill="#123"/>
        <ellipse cx="68" cy="50" rx="12" ry="13" fill="#fff"/>
        <circle cx="68" cy="53" r="5" fill="#123"/>
        <line x1="25" y1="35" x2="39" y2="39" stroke="#123" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="61" y1="39" x2="75" y2="35" stroke="#123" stroke-width="2.5" stroke-linecap="round"/>
        <ellipse cx="50" cy="78" rx="6" ry="7" fill="#123"/>
        <path d="M53 84 q4 7 0 11 q-4 -5 0 -11" fill="#8fd3ff"/>
      </svg>
      <div>
        <strong class="ghost-name" style="color:#ffb852">Clove</strong>
        <p>Chases the player's tile if ≥8 tiles (Euclidean) away, flees to a scatter corner if closer.</p>
      </div>
    </div>
  `;

  // Static movement corner diagrams
  const cornerRow = $("corner-row");
  if (cornerRow) cornerRow.innerHTML = `
    <svg class="corner-svg" viewBox="0 0 64 64" role="img" aria-label="Player movement: 3-4-frame turn, double-speed diagonal only during the first min(turnDist, post) frames, then single-direction remainder; reversal is instant from the current position">
      <rect x="4" y="4" width="28" height="28" fill="none" stroke="#2a2a45"/>
      <rect x="32" y="4" width="28" height="28" fill="none" stroke="#2a2a45"/>
      <rect x="32" y="32" width="28" height="28" fill="none" stroke="#2a2a45"/>
      <polyline points="4,18 40,18 46,24 46,60" fill="none" stroke="#00e5ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
    <svg class="corner-svg" viewBox="0 0 64 64" role="img" aria-label="Ghost movement: turns only at tile centers; reverses only at tile centers on frightened activation or scatter/chase change, except duration-0 levels (L17/L19+) where a power pellet flips direction immediately">
      <rect x="4" y="4" width="28" height="28" fill="none" stroke="#2a2a45"/>
      <rect x="32" y="4" width="28" height="28" fill="none" stroke="#2a2a45"/>
      <rect x="32" y="32" width="28" height="28" fill="none" stroke="#2a2a45"/>
      <polyline points="4,18 46,18 46,60" fill="none" stroke="#ff2d78" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="4 3"/>
      <circle cx="46" cy="18" r="2.5" fill="#ff2d78"/>
    </svg>
  `;

  // Static fruit pictures (mirror drawFruit, js/render.js)
  // Each: 32x32, transparent, no border, viewBox 0 0 100 100 with the fruit
  // centered at (50,50) at size s = 78 (the canvas uses s = T * 0.78). The
  // blurred <use> copy approximates the canvas shadowBlur glow.
  const fruitList = $("fruit-list");
  if (fruitList) fruitList.innerHTML = `
    <div class="info-row">
      <svg width="32" height="32" viewBox="0 0 100 100" role="img" aria-label="Jellyfish" style="flex:none">
        <defs>
          <g id="fruit-jellyfish">
            <path d="M25.04 43.76 A24.96 24.96 0 0 1 74.96 43.76 Z" fill="#ff9ae0"/>
            <g fill="none" stroke="#ff7ad9" stroke-width="5" stroke-linecap="round">
              <path d="M31.28 50 Q19.47 64.04 31.28 81.2"/>
              <path d="M43.76 50 Q39.82 64.04 43.76 81.2"/>
              <path d="M56.24 50 Q60.18 64.04 56.24 81.2"/>
              <path d="M68.72 50 Q80.53 64.04 68.72 81.2"/>
            </g>
          </g>
          <filter id="glow-jellyfish" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="10"/>
          </filter>
        </defs>
        <use href="#fruit-jellyfish" filter="url(#glow-jellyfish)"/>
        <use href="#fruit-jellyfish"/>
      </svg>
      <div>
        <strong class="ghost-name">Jellyfish</strong>
        <p>100 pts · L1</p>
      </div>
    </div>
    <div class="info-row">
      <svg width="32" height="32" viewBox="0 0 100 100" role="img" aria-label="Seashell" style="flex:none">
        <defs>
          <g id="fruit-seashell">
            <path d="M20.81 60.09 A32.76 32.76 0 0 1 79.19 60.09 L50 74.96 Z" fill="#ffb98a"/>
            <g fill="none" stroke="#d97a3c" stroke-width="5" stroke-linecap="round">
              <path d="M50 74.96 L32.6 47.18"/>
              <path d="M50 74.96 L40.69 43.5"/>
              <path d="M50 74.96 L50 42.2"/>
              <path d="M50 74.96 L59.31 43.5"/>
              <path d="M50 74.96 L67.4 47.18"/>
            </g>
          </g>
          <filter id="glow-seashell" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="10"/>
          </filter>
        </defs>
        <use href="#fruit-seashell" filter="url(#glow-seashell)"/>
        <use href="#fruit-seashell"/>
      </svg>
      <div>
        <strong class="ghost-name">Seashell</strong>
        <p>300 pts · L2</p>
      </div>
    </div>
    <div class="info-row">
      <svg width="32" height="32" viewBox="0 0 100 100" role="img" aria-label="Starfish" style="flex:none">
        <defs>
          <g id="fruit-starfish">
            <polygon points="50,17.24 58.25,38.64 81.15,39.89 63.36,54.34 69.26,76.5 50,64.04 30.74,76.5 36.64,54.34 18.85,39.89 41.75,38.64" fill="#ffc857"/>
            <circle cx="50" cy="50" r="6.24" fill="#e0a030"/>
          </g>
          <filter id="glow-starfish" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="10"/>
          </filter>
        </defs>
        <use href="#fruit-starfish" filter="url(#glow-starfish)"/>
        <use href="#fruit-starfish"/>
      </svg>
      <div>
        <strong class="ghost-name">Starfish</strong>
        <p>500 pts · L3–4</p>
      </div>
    </div>
    <div class="info-row">
      <svg width="32" height="32" viewBox="0 0 100 100" role="img" aria-label="Urchin" style="flex:none">
        <defs>
          <g id="fruit-urchin">
            <g fill="none" stroke="#b06bff" stroke-width="5" stroke-linecap="round">
              <path d="M68.72 50 L85.88 50"/>
              <path d="M67.3 57.16 L75.6 60.14"/>
              <path d="M63.24 63.24 L75.39 75.39"/>
              <path d="M57.16 67.3 L60.14 75.6"/>
              <path d="M50 68.72 L50 85.88"/>
              <path d="M42.84 67.3 L39.86 75.6"/>
              <path d="M36.76 63.24 L24.61 75.39"/>
              <path d="M32.7 57.16 L24.4 60.14"/>
              <path d="M31.28 50 L14.12 50"/>
              <path d="M32.7 42.84 L24.4 39.86"/>
              <path d="M36.76 36.76 L24.61 24.61"/>
              <path d="M42.84 32.7 L39.86 24.4"/>
              <path d="M50 31.28 L50 14.12"/>
              <path d="M57.16 32.7 L60.14 24.4"/>
              <path d="M63.24 36.76 L75.39 24.61"/>
              <path d="M67.3 42.84 L75.6 39.86"/>
            </g>
            <circle cx="50" cy="50" r="18.72" fill="#b06bff"/>
          </g>
          <filter id="glow-urchin" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="10"/>
          </filter>
        </defs>
        <use href="#fruit-urchin" filter="url(#glow-urchin)"/>
        <use href="#fruit-urchin"/>
      </svg>
      <div>
        <strong class="ghost-name">Urchin</strong>
        <p>700 pts · L5–6</p>
      </div>
    </div>
    <div class="info-row">
      <svg width="32" height="32" viewBox="0 0 100 100" role="img" aria-label="Conch" style="flex:none">
        <defs>
          <g id="fruit-conch" fill="none" stroke="#5fe8d8" stroke-width="7">
            <circle cx="50" cy="50" r="28.08"/>
            <path d="M65.06 58.23 A17.16 17.16 0 1 1 63.88 39.91"/>
            <circle cx="54.68" cy="53.9" r="6.24"/>
          </g>
          <filter id="glow-conch" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="10"/>
          </filter>
        </defs>
        <use href="#fruit-conch" filter="url(#glow-conch)"/>
        <use href="#fruit-conch"/>
      </svg>
      <div>
        <strong class="ghost-name">Conch</strong>
        <p>1000 pts · L7–8</p>
      </div>
    </div>
    <div class="info-row">
      <svg width="32" height="32" viewBox="0 0 100 100" role="img" aria-label="Pearl" style="flex:none">
        <defs>
          <g id="fruit-pearl">
            <circle cx="50" cy="50" r="20.28" fill="#e8f6ff"/>
            <circle cx="43.76" cy="42.98" r="6.24" fill="#ffffff"/>
          </g>
          <filter id="glow-pearl" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="10"/>
          </filter>
        </defs>
        <use href="#fruit-pearl" filter="url(#glow-pearl)"/>
        <use href="#fruit-pearl"/>
      </svg>
      <div>
        <strong class="ghost-name">Pearl</strong>
        <p>2000 pts · L9–10</p>
      </div>
    </div>
    <div class="info-row">
      <svg width="32" height="32" viewBox="0 0 100 100" role="img" aria-label="Trident" style="flex:none">
        <defs>
          <g id="fruit-trident" fill="none" stroke="#9fd8ff" stroke-width="9" stroke-linecap="round">
            <path d="M50 84.32 L50 46.1"/>
            <path d="M29.72 21.92 L29.72 46.1"/>
            <path d="M50 17.24 L50 46.1"/>
            <path d="M70.28 21.92 L70.28 46.1"/>
            <path d="M29.72 46.1 L70.28 46.1"/>
          </g>
          <filter id="glow-trident" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="10"/>
          </filter>
        </defs>
        <use href="#fruit-trident" filter="url(#glow-trident)"/>
        <use href="#fruit-trident"/>
      </svg>
      <div>
        <strong class="ghost-name">Trident</strong>
        <p>3000 pts · L11–12</p>
      </div>
    </div>
    <div class="info-row">
      <svg width="32" height="32" viewBox="0 0 100 100" role="img" aria-label="Crown" style="flex:none">
        <defs>
          <g id="fruit-crown">
            <path d="M22.7 67.16 L22.7 40.64 L36.35 52.34 L50 23.48 L63.65 52.34 L77.3 40.64 L77.3 67.16 Z" fill="#ffd75e"/>
            <rect x="22.7" y="59.36" width="54.6" height="12.48" fill="#c8963a"/>
            <circle cx="34.4" cy="65.6" r="3.51" fill="#fff"/>
            <circle cx="50" cy="65.6" r="3.51" fill="#fff"/>
            <circle cx="65.6" cy="65.6" r="3.51" fill="#fff"/>
          </g>
          <filter id="glow-crown" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="10"/>
          </filter>
        </defs>
        <use href="#fruit-crown" filter="url(#glow-crown)"/>
        <use href="#fruit-crown"/>
      </svg>
      <div>
        <strong class="ghost-name">Crown</strong>
        <p>5000 pts · L13+</p>
      </div>
    </div>
  `;

  // Live values from CONFIG
  const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };

  CONFIG.SPEEDS.player.forEach((v, i) => set("ps-band-" + i, fmt(v)));

  // Frightened player-speed row, alongside the normal bands above.
  const psFirstP = [...document.querySelectorAll(".info-content p")].find(
    (p) => p.textContent.includes("Player base speed"));
  if (psFirstP && CONFIG.SPEEDS.playerFrightened) {
    const frightenedP = document.createElement("p");
    frightenedP.textContent =
      "Player speed while ghosts are frightened (tiles/s, medium & 80s): " +
      "L1 " + fmt(CONFIG.SPEEDS.playerFrightened[0]) +
      " · L2–4 " + fmt(CONFIG.SPEEDS.playerFrightened[1]) +
      " · L5–20 " + fmt(CONFIG.SPEEDS.playerFrightened[2]) +
      " · L21+ " + fmt(CONFIG.SPEEDS.playerFrightened[3]) +
      " (L21+ is the normal speed).";
    psFirstP.insertAdjacentElement("afterend", frightenedP);
  }

  const gsBody = $("ghost-speed-body");
  if (gsBody) [["Normal", CONFIG.SPEEDS.ghostNormal],
   ["Frightened", CONFIG.SPEEDS.ghostFrightened],
   ["Tunnel", CONFIG.SPEEDS.ghostTunnel],
   ["Eyes", CONFIG.SPEEDS.eyes]].forEach(([label, vals]) => {
    const tr = document.createElement("tr");
    const td0 = document.createElement("td");
    td0.textContent = label;
    tr.appendChild(td0);
    vals.forEach((v) => {
      const td = document.createElement("td");
      td.textContent = fmt(v);
      tr.appendChild(td);
    });
    gsBody.appendChild(tr);
  });

  set("sc-pellet", CONFIG.SCORE_PELLET);
  set("sc-power", CONFIG.SCORE_POWER_PELLET);
  set("sc-chain", CONFIG.SCORE_GHOST_CHAIN.join(" / "));
  set("sc-clear", CONFIG.SCORE_LEVEL_CLEAR);
  set("sc-life", CONFIG.EXTRA_LIFE_STEP.toLocaleString());

  const fdBody = $("frightened-body");
  if (fdBody) CONFIG.FRIGHTENED_DURATIONS.forEach((d, i) => {
    const tr = document.createElement("tr");
    const tdL = document.createElement("td");
    tdL.textContent = "L" + (i + 1);
    const tdD = document.createElement("td");
    tdD.textContent = d;
    tr.append(tdL, tdD);
    fdBody.appendChild(tr);
  });

  const elBody = $("elroy-body");
  if (elBody) CONFIG.CHASER_ELROY.forEach((b) => {
    const tr = document.createElement("tr");
    const tdL = document.createElement("td");
    tdL.textContent = b.min === b.max ? "L" + b.min
      : b.max === Infinity ? "L" + b.min + "+" : "L" + b.min + "–" + b.max;
    const td1 = document.createElement("td");
    td1.textContent = b.su1;
    const td2 = document.createElement("td");
    td2.textContent = b.su2;
    tr.append(tdL, td1, td2);
    elBody.appendChild(tr);
  });

  // Ghost house: rows built live from CONFIG.HOUSE_DOT_LIMITS /
  // CONFIG.HOUSE_GLOBAL_DOT_LIMITS (Angler starts outside the house).
  const ghBody = $("ghost-house-body");
  if (ghBody) {
  const houseBand = (lv) => CONFIG.HOUSE_DOT_LIMITS.find(
    (b) => lv >= b.min && lv <= b.max);
  [["Angler", null], ["Coral", "coral"], ["Lumen", "lumen"], ["Clove", "clove"]]
    .forEach(([name, key]) => {
      const tr = document.createElement("tr");
      const tdN = document.createElement("td");
      tdN.textContent = name;
      tr.appendChild(tdN);
      [1, 2, 3].forEach((lv) => {
        const td = document.createElement("td");
        td.textContent = key === null ? "outside" : houseBand(lv)[key];
        tr.appendChild(td);
      });
      const tdD = document.createElement("td");
      tdD.textContent = key === null ? "immediate"
        : CONFIG.HOUSE_GLOBAL_DOT_LIMITS[key] + " dots";
      tr.appendChild(tdD);
      ghBody.appendChild(tr);
    });
  }

  // Scatter/chase schedule, computed live via cycleForLevel (per-level only;
  // all map modes share the same durations). Rebuilt on map-mode change
  // via window.rebuildSchedule (called from onMapModeChange).
  function rebuildSchedule() {
    const scBody = $("schedule-body");
    if (!scBody) return;
    scBody.innerHTML = "";
    [1, 2, 5].forEach((lv) => {
      const tr = document.createElement("tr");
      const tdL = document.createElement("td");
      tdL.textContent = "L" + lv;
      tr.appendChild(tdL);
      cycleForLevel(lv).forEach((ph) => {
        const td = document.createElement("td");
        td.textContent = ph.dur === 1 / 60 ? "1/60" : fmt(ph.dur);
        tr.appendChild(td);
      });
      scBody.appendChild(tr);
    });
  }
  rebuildSchedule();
  window.rebuildSchedule = rebuildSchedule;
})();
