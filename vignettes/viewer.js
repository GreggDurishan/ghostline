// Viewer wiring: canvas, controls, 100-animation selector, progress, keys.
"use strict";
(function () {
  const VB = window.VB;
  const LIST = window.VB_LIST || [];
  const canvas = document.getElementById("cv");
  const player = new VB.Player(canvas);
  const sel = document.getElementById("sel");
  const playBtn = document.getElementById("playBtn");
  const resetBtn = document.getElementById("resetBtn");
  const frameNow = document.getElementById("frameNow");
  const frameMax = document.getElementById("frameMax");
  const bar = document.getElementById("bar");
  const count = document.getElementById("count");

  // populate selector: 10 storyboards x 10 variations, grouped
  const VBw = VB.VB_W;
  canvas.width = VBw;
  canvas.height = VB.VB_H;

  let current = 0;
  LIST.forEach((entry, i) => {
    const opt = document.createElement("option");
    opt.value = String(i);
    opt.textContent = entry.label;
    sel.appendChild(opt);
  });
  count.textContent = LIST.length + " animations";

  function load(i) {
    current = i;
    const entry = LIST[i];
    player.load(entry.def, entry.V);
    frameMax.textContent = String(player.anim.duration);
    syncUI();
  }

  function syncUI() {
    const f = player.frame, d = player.anim ? player.anim.duration : 0;
    frameNow.textContent = String(f);
    bar.style.width = (d ? (f / (d - 1)) * 100 : 0) + "%";
    playBtn.innerHTML = player.playing ? "&#10073;&#10073; Pause" : "&#9654; Play";
  }

  player.onFrame = () => syncUI();

  sel.addEventListener("change", () => load(parseInt(sel.value, 10)));
  playBtn.addEventListener("click", () => { player.toggle(); syncUI(); });
  resetBtn.addEventListener("click", () => { player.reset(); syncUI(); });

  document.addEventListener("keydown", (e) => {
    if (e.target === sel) return;
    if (e.code === "Space") { e.preventDefault(); player.toggle(); syncUI(); }
    else if (e.key === "r" || e.key === "R") { player.reset(); syncUI(); }
    else if (e.key === "ArrowRight") { player.seek(player.frame + 1); syncUI(); }
    else if (e.key === "ArrowLeft") { player.seek(player.frame - 1); syncUI(); }
  });

  load(0);
  // expose for browser testing
  window.__vignettes = { player, LIST, load };
})();