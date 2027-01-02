// GHOSTLINE sound: one shared AudioContext, two buses (music through a
// compressor, SFX direct), state-driven loops, and a single looping ABC
// music bed fetched lazily on first Start. Audio never breaks the sim:
// every trigger is guarded and muted triggers are no-ops.
var audioCtx = null;
var musicBus = null;
var sfxBus = null;
var AUDIO_SETTINGS_KEY = "ghostline-audio-settings";
var audioSettings = { musicPct: 20, sfxPct: 100, musicMuted: false, sfxMuted: false };

function audioBusGain(pct, muted, scale) {
  // Clamp pct defensively (callers already clamp, but gain must stay 0..scale).
  return muted ? 0 : (Math.max(0, Math.min(100, pct)) / 100) * scale;
}
function audioApplyGains() {
  if (musicBus) musicBus.gain.value = audioBusGain(audioSettings.musicPct, audioSettings.musicMuted, 0.8);
  if (sfxBus) sfxBus.gain.value = audioBusGain(audioSettings.sfxPct, audioSettings.sfxMuted, 0.9);
}
var lastSavedAudioSettings = null; // last serialized value actually written
function saveAudioSettings() {
  // Skip the localStorage write when nothing changed (slider drags fire
  // many input events with the same value).
  var serialized = JSON.stringify(audioSettings);
  if (serialized === lastSavedAudioSettings) return;
  try {
    localStorage.setItem(AUDIO_SETTINGS_KEY, serialized);
    lastSavedAudioSettings = serialized;
  } catch (e) { /* storage unavailable: settings stay session-only */ }
}
function restoreAudioSettings() {
  var saved = null;
  try { saved = JSON.parse(localStorage.getItem(AUDIO_SETTINGS_KEY)); }
  catch (e) { return; }
  if (!saved || typeof saved !== "object") return;
  if (typeof saved.musicPct === "number" && isFinite(saved.musicPct)) {
    audioSettings.musicPct = Math.max(0, Math.min(100, Math.round(saved.musicPct)));
  }
  if (typeof saved.sfxPct === "number" && isFinite(saved.sfxPct)) {
    audioSettings.sfxPct = Math.max(0, Math.min(100, Math.round(saved.sfxPct)));
  }
  if (typeof saved.musicMuted === "boolean") audioSettings.musicMuted = saved.musicMuted;
  if (typeof saved.sfxMuted === "boolean") audioSettings.sfxMuted = saved.sfxMuted;
  audioApplyGains();
}
restoreAudioSettings();

function audioEnsureCtx() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    var comp = audioCtx.createDynamicsCompressor();
    musicBus = audioCtx.createGain();
    musicBus.connect(comp);
    comp.connect(audioCtx.destination);
    sfxBus = audioCtx.createGain();
    sfxBus.connect(audioCtx.destination);
    audioApplyGains();
    // shared noise buffer for drum ticks
    musicNoiseBuf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * 0.2), audioCtx.sampleRate);
    var d = musicNoiseBuf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    musicDrumCurve = new Float32Array(257);
    for (var ci = 0; ci < 257; ci++) musicDrumCurve[ci] = Math.tanh(2.2 * (ci / 128 - 1));
  }
  if (audioCtx.state === "suspended") {
    var resumeP = audioCtx.resume();
    if (resumeP && resumeP.catch) resumeP.catch(function () { /* resume denied: triggers retry on next trigger */ });
  }
}
var musicNoiseBuf = null;
var musicDrumCurve = null;
var musicVrc6WaveObj = null;
var musicVrc6DriveObj = null;

// ---------- SFX builders (adapted from sfx-demo, locked variants only) ----------
function audioT(t, type, freq, dur, peak, glideTo, vibRate, vibDepth) {
  var o = audioCtx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  // 0 Hz is not a valid exponential ramp target, so glideTo <= 0 means no glide.
  if (glideTo > 0) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
  var g = audioCtx.createGain();
  var attEnd = t + 0.008;
  var holdEnd = t + Math.max(0.008, dur - 0.03);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, attEnd);
  if (holdEnd > attEnd) g.gain.setValueAtTime(peak, holdEnd);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(sfxBus);
  o.start(t); o.stop(t + dur + 0.05);
  if (vibDepth) {
    var l = audioCtx.createOscillator(); l.type = 'sine'; l.frequency.value = vibRate || 6;
    var d = audioCtx.createGain(); d.gain.value = vibDepth;
    l.connect(d); d.connect(o.frequency);
    l.start(t); l.stop(t + dur + 0.05);
  }
  return o;
}
function audioARP(t, freqs, step, type, peak, noteDur) {
  var nd = noteDur || step * 0.9;
  for (var i = 0; i < freqs.length; i++) audioT(t + i * step, type, freqs[i], nd, peak);
}
function audioLfoTo(param, type, freq, depth, t) {
  var l = audioCtx.createOscillator(); l.type = type; l.frequency.value = freq;
  var d = audioCtx.createGain(); d.gain.value = depth;
  l.connect(d); d.connect(param); l.start(t);
  return l;
}
function audioMakeStopper(nodes, lg) {
  return function () {
    var e = audioCtx.currentTime;
    try { lg.gain.cancelScheduledValues(e); lg.gain.setTargetAtTime(0, e, 0.03); } catch (err) {}
    setTimeout(function () {
      for (var i = 0; i < nodes.length; i++) { try { nodes[i].stop(); } catch (err) {} }
    }, 250);
  };
}
function audioLoopSustain(build) {
  var t = audioCtx.currentTime;
  var lg = audioCtx.createGain(); lg.gain.value = 1; lg.connect(sfxBus);
  var nodes = build(t, lg);
  return audioMakeStopper(nodes, lg);
}

// Loops: frightened (one) and ghost-return siren (shared, refcounted).
var frightenedStopper = null;
var sirenStopper = null;
var sirenRefcount = 0;

function audioStartFrightenedLoop() {
  try {
    if (audioSettings.sfxMuted || frightenedStopper) return;
    audioEnsureCtx();
    frightenedStopper = audioLoopSustain(function (t, lg) {
      var nodes = [];
      var o = audioCtx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 330; nodes.push(o);
      nodes.push(audioLfoTo(o.frequency, 'sine', 8, 20, t));
      var gate = audioCtx.createGain(); gate.gain.value = 0.05;
      o.connect(gate); gate.connect(lg); o.start(t);
      return nodes;
    });
    audioSyncDebug();
  } catch (e) { /* audio must never break the sim */ }
}
function audioStopFrightenedLoop() {
  try {
    if (frightenedStopper) { frightenedStopper(); frightenedStopper = null; }
    audioSyncDebug();
  } catch (e) {}
}
function audioStartSiren() {
  try {
    sirenRefcount++;
    if (audioSettings.sfxMuted || sirenStopper) return;
    audioEnsureCtx();
    sirenStopper = audioLoopSustain(function (t, lg) {
      var nodes = [];
      var o = audioCtx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 400; nodes.push(o);
      nodes.push(audioLfoTo(o.frequency, 'sine', 1.8, 240, t));
      var gate = audioCtx.createGain(); gate.gain.value = 0.07;
      o.connect(gate); gate.connect(lg); o.start(t);
      return nodes;
    });
    audioSyncDebug();
  } catch (e) { /* audio must never break the sim */ }
}
function audioStopSiren() {
  try {
    if (sirenRefcount > 0) sirenRefcount--;
    if (sirenRefcount <= 0 && sirenStopper) { sirenStopper(); sirenStopper = null; }
    audioSyncDebug();
  } catch (e) {}
}
function audioStopAllLoops() {
  // Invalidate any pending async music start (pause / death / reset paths).
  musicStartGeneration++;
  audioStopFrightenedLoop();
  // Force siren off regardless of refcount (terminal/reset).
  sirenRefcount = 0;
  if (sirenStopper) { try { sirenStopper(); } catch (e) {} sirenStopper = null; }
  audioSyncDebug();
}
function audioSyncLoopsFromState() {
  // State-driven restart after pause/resume or SFX unmute.
  try {
    if (typeof game !== 'undefined' && game && game.state === 'playing') {
      if (typeof frightenedTimer !== 'undefined' && frightenedTimer > 0) audioStartFrightenedLoop();
      var eyeCount = 0;
      if (game.entities) {
        for (var i = 0; i < game.entities.length; i++) {
          if (game.entities[i].type === 'ghost' && game.entities[i].state === 'eyes') eyeCount++;
        }
      }
      if (eyeCount > 0) {
        // Restore siren if it was stopped by pause; set refcount to
        // count - 1 so audioStartSiren() brings it to the eye count.
        sirenRefcount = eyeCount - 1;
        audioStartSiren();
      }
    }
  } catch (e) {}
}

// One-shots.
function audioPellet() {
  try {
    if (audioSettings.sfxMuted) return;
    audioEnsureCtx();
    audioT(audioCtx.currentTime + 0.02, 'sine', 150, 0.11, 0.30, 60);
  } catch (e) {}
}
function audioGulp() {
  try {
    if (audioSettings.sfxMuted) return;
    audioEnsureCtx();
    var t = audioCtx.currentTime + 0.02;
    var o = audioCtx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(700, t);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.12);
    o.frequency.exponentialRampToValueAtTime(1000, t + 0.32);
    var g = audioCtx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.015);
    g.gain.setValueAtTime(0.3, t + 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 0.5);
  } catch (e) {}
}
function audioFruit() {
  try {
    if (audioSettings.sfxMuted) return;
    audioEnsureCtx();
    audioARP(audioCtx.currentTime + 0.02, [523, 659, 784, 1047], 0.06, 'square', 0.18, 0.055);
  } catch (e) {}
}
function audioDeath() {
  try {
    if (audioSettings.sfxMuted) return;
    audioEnsureCtx();
    audioT(audioCtx.currentTime + 0.02, 'sawtooth', 600, 1.6, 0.16, 60, 9, 45);
  } catch (e) {}
}
function audioFanfare() {
  try {
    if (audioSettings.sfxMuted) return;
    audioEnsureCtx();
    var t = audioCtx.currentTime + 0.02;
    var chords = [[523, 659, 784], [698, 880, 1047], [784, 988, 1175], [523, 659, 784, 1047]];
    for (var i = 0; i < chords.length; i++) {
      var s = t + i * 0.28, last = (i === chords.length - 1);
      var dur = last ? 0.6 : 0.24;
      for (var j = 0; j < chords[i].length; j++) audioT(s, 'square', chords[i][j], dur, 0.1);
    }
  } catch (e) {}
}

// ---------- Music (adapted from music-demo: parseMidi / prepare / scheduleNote / scheduleAll) ----------
var musicNotes = [];
var musicBaseBpm = null;
var musicTotalSec = 0;
var musicSongEnd = 0;
var musicLoopLenSec = 0;
var musicLoopAnchor = 0;
var musicPrepared = false;
var musicPreparePromise = null;
var musicLiveNodes = [];
var musicPlaying = false;
var musicPaused = false;
var musicPausePos = 0;
var musicEndTimer = null;
var musicSchedTimer = null;
var musicPlayStartCtx = 0;
var musicPlayScale = 1;
var musicPlayFrom = 0;
var musicStartGeneration = 0;

function parseMidi(u8) {
  if (!u8 || u8.length < 14 || u8[0] !== 0x4d || u8[1] !== 0x54 || u8[2] !== 0x68 || u8[3] !== 0x64) {
    throw new Error('Invalid MIDI header');
  }
  var hlen = (u8[4] << 24) | (u8[5] << 16) | (u8[6] << 8) | u8[7];
  if (hlen < 6 || 8 + hlen > u8.length) throw new Error('Invalid MIDI header length');
  var ntrks = (u8[10] << 8) | u8[11];
  var division = (u8[12] << 8) | u8[13];
  if (division === 0) throw new Error('Invalid MIDI division');
  var pos = 8 + hlen;
  var tracks = [];
  for (var t = 0; t < ntrks; t++) {
    if (pos + 8 > u8.length) break;
    var tlen = (u8[pos + 4] << 24) | (u8[pos + 5] << 16) | (u8[pos + 6] << 8) | u8[pos + 7];
    var end = Math.min(pos + 8 + tlen, u8.length);
    var p = pos + 8, tick = 0, mpqn = 500000, runningStatus = 0;
    var notesT = [], open = {};
    while (p < end && p < u8.length) {
      var delta = 0, b;
      do {
        if (p >= u8.length) break;
        b = u8[p++]; delta = (delta << 7) | (b & 0x7f);
      } while (b & 0x80);
      if (p >= u8.length) break;
      tick += delta;
      if (p >= end) break;
      var status = u8[p];
      if (status < 0x80) {
        if (!runningStatus) { p++; continue; }
        status = runningStatus;
      } else { p++; runningStatus = status; }
      var type = status & 0xf0;
      if (status === 0xff) {
        if (p >= u8.length) break;
        var mtype = u8[p++];
        var len = 0;
        do {
          if (p >= u8.length) break;
          b = u8[p++]; len = (len << 7) | (b & 0x7f);
        } while (b & 0x80);
        if (mtype === 0x51 && len === 3 && p + 2 < u8.length) mpqn = (u8[p] << 16) | (u8[p + 1] << 8) | u8[p + 2];
        p += len;
      } else if (type === 0x90) {
        if (p + 1 >= u8.length) break;
        var pitch = u8[p++], vel = u8[p++];
        var key = (status & 0x0f) * 128 + pitch;
        if (vel > 0) {
          open[key] = { pitch: pitch, startTick: tick, vel: vel };
        } else if (open[key]) {
          notesT.push({ pitch: open[key].pitch, startTick: open[key].startTick, vel: open[key].vel, endTick: tick });
          delete open[key];
        }
      } else if (type === 0x80) {
        if (p + 1 >= u8.length) break;
        var p2 = u8[p++]; p++;
        var key2 = (status & 0x0f) * 128 + p2;
        if (open[key2]) {
          notesT.push({ pitch: open[key2].pitch, startTick: open[key2].startTick, vel: open[key2].vel, endTick: tick });
          delete open[key2];
        }
      } else if (type === 0xf0) {
        // Sysex: variable-length payload; skip it instead of misparsing it.
        var slen = 0;
        do {
          if (p >= u8.length) break;
          b = u8[p++]; slen = (slen << 7) | (b & 0x7f);
        } while (b & 0x80);
        p += slen;
      } else {
        p += { 0xa0: 2, 0xb0: 2, 0xc0: 1, 0xd0: 1, 0xe0: 2, 0xf1: 1, 0xf2: 2, 0xf3: 1 }[type] || 0;
      }
    }
    for (var k in open) {
      notesT.push({ pitch: open[k].pitch, startTick: open[k].startTick, vel: open[k].vel, endTick: tick });
    }
    tracks.push({ notes: notesT, mpqn: mpqn, division: division });
    pos = end;
  }
  return { division: division, tracks: tracks };
}

function musicPrepare(abcText) {
  var midiOut = ABCJS.synth.getMidiFile(abcText, { midiOutputType: 'binary' });
  if (!midiOut || !midiOut.length) throw new Error('No tune found in the ABC source.');
  var midi = parseMidi(midiOut[0]);
  var globalMpqn = 500000;
  for (var i = 0; i < midi.tracks.length; i++) {
    if (midi.tracks[i].mpqn !== 500000) { globalMpqn = midi.tracks[i].mpqn; break; }
  }
  musicBaseBpm = Math.round(6e7 / globalMpqn);
  var voiceNames = [], seenV = {}, vm;
  var vRe = /^V:\s*(\S+)/gm;
  while ((vm = vRe.exec(abcText))) {
    if (!seenV[vm[1]]) { seenV[vm[1]] = 1; voiceNames.push(vm[1]); }
  }
  musicNotes = [];
  var noteTrackIdx = 0;
  var maxEnd = 0;
  for (var ti = 0; ti < midi.tracks.length; ti++) {
    var tr = midi.tracks[ti];
    if (tr.notes.length === 0) continue;
    var secPerTick = globalMpqn / 1e6 / tr.division;
    var distinct = {};
    for (var ni = 0; ni < tr.notes.length; ni++) distinct[tr.notes[ni].pitch] = 1;
    var nDistinct = Object.keys(distinct).length;
    var vname = (voiceNames[noteTrackIdx] || '').toLowerCase();
    noteTrackIdx++;
    var isDrum = nDistinct <= 1 || vname.indexOf('drum') !== -1;
    var isInst = !isDrum && vname.indexOf('ins') !== -1;
    for (var nj = 0; nj < tr.notes.length; nj++) {
      var n = tr.notes[nj];
      var startSec = n.startTick * secPerTick;
      var durSec = Math.max(0.05, (n.endTick - n.startTick) * secPerTick);
      if (startSec + durSec > maxEnd) maxEnd = startSec + durSec;
      musicNotes.push({ pitch: n.pitch, startSec: startSec, durSec: durSec, vel: n.vel / 127, drum: isDrum, inst: isInst });
    }
  }
  musicNotes.sort(function (a, b) { return a.startSec - b.startSec; });
  musicSongEnd = maxEnd;
  musicTotalSec = maxEnd + 0.5;
  // Beat from the exact conductor tempo (globalMpqn), not the rounded BPM:
  // 60/round(6e7/mpqn) drifts from secPerTick*division, so ceil() could
  // round an on-beat songEnd up a whole beat of silence. Snap to the
  // nearest beat instead — the repeat starts at the song's actual end
  // while staying on the beat grid (tails ring into the new downbeat).
  var beatSong = globalMpqn / 1e6;
  musicLoopLenSec = Math.max(beatSong, Math.round(musicSongEnd / beatSong) * beatSong);
  musicPrepared = true;
}

function musicEnsurePrepared() {
  if (musicPrepared) return Promise.resolve();
  if (musicPreparePromise) return musicPreparePromise;
  musicPreparePromise = fetch(encodeURI('music/Gasper Nali - Abale Ndikuwuzeni.abc'), { cache: 'reload' })
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    })
    .then(function (text) { musicPrepare(text); })
    .catch(function (e) { musicPrepared = false; musicPreparePromise = null; throw e; });
  return musicPreparePromise;
}

function musicMidiToFreq(p) { return 440 * Math.pow(2, (p - 69) / 12); }
function musicVrc6Wave() {
  if (!musicVrc6WaveObj) {
    var N = 64, real = new Float32Array(N), imag = new Float32Array(N);
    for (var i = 1; i < N; i++) imag[i] = Math.pow(i, -0.5);
    musicVrc6WaveObj = audioCtx.createPeriodicWave(real, imag);
  }
  return musicVrc6WaveObj;
}
function musicVrc6Drive() {
  if (!musicVrc6DriveObj) {
    var n = 1024, c = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var x = (i / (n - 1)) * 2 - 1;
      c[i] = Math.tanh(x * 2.2);
    }
    musicVrc6DriveObj = c;
  }
  return musicVrc6DriveObj;
}

function musicScheduleNote(n, start, scale) {
  if (n.drum) {
    var osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(170, start);
    osc.frequency.exponentialRampToValueAtTime(32, start + 0.1);
    var shaper = audioCtx.createWaveShaper();
    shaper.curve = musicDrumCurve;
    shaper.oversample = '2x';
    var g = audioCtx.createGain();
    var peak = n.vel * 0.85;
    var decay = Math.min(1.0, Math.max(0.5, n.durSec * scale));
    g.gain.setValueAtTime(peak, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + decay);
    osc.connect(shaper); shaper.connect(g); g.connect(musicBus);
    osc.start(start);
    osc.stop(start + decay + 0.05);
    musicLiveNodes.push({ node: osc, end: start + decay + 0.05 });
    var click = audioCtx.createBufferSource();
    click.buffer = musicNoiseBuf;
    var lp = audioCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    var gc = audioCtx.createGain();
    gc.gain.setValueAtTime(n.vel * 0.45, start);
    gc.gain.exponentialRampToValueAtTime(0.0001, start + 0.02);
    click.connect(lp); lp.connect(gc); gc.connect(musicBus);
    click.start(start);
    click.stop(start + 0.04);
    musicLiveNodes.push({ node: click, end: start + 0.04 });
  } else if (n.inst) {
    var osc2 = audioCtx.createOscillator();
    osc2.setPeriodicWave(musicVrc6Wave());
    osc2.frequency.value = musicMidiToFreq(n.pitch) / 8;
    var sh = audioCtx.createWaveShaper();
    sh.curve = musicVrc6Drive();
    sh.oversample = '2x';
    var g3 = audioCtx.createGain();
    var peak3 = n.vel * 0.32;
    var gate3 = Math.max(0.06, n.durSec * scale);
    g3.gain.setValueAtTime(0, start);
    g3.gain.linearRampToValueAtTime(peak3, start + 0.012);
    g3.gain.setValueAtTime(peak3, start + gate3 * 0.95);
    g3.gain.exponentialRampToValueAtTime(0.0001, start + gate3 + 0.8);
    osc2.connect(sh); sh.connect(g3); g3.connect(musicBus);
    osc2.start(start);
    osc2.stop(start + gate3 + 0.9);
    musicLiveNodes.push({ node: osc2, end: start + gate3 + 0.9 });
  } else {
    var gate2 = Math.max(0.035, n.durSec * scale * 0.85);
    var osc3 = audioCtx.createOscillator();
    osc3.type = 'square';
    osc3.frequency.value = musicMidiToFreq(n.pitch);
    var lp2 = audioCtx.createBiquadFilter();
    lp2.type = 'lowpass';
    lp2.frequency.value = 3500;
    lp2.Q.value = 0.7;
    var g2 = audioCtx.createGain();
    var peak2 = n.vel * 0.26;
    g2.gain.setValueAtTime(0, start);
    g2.gain.linearRampToValueAtTime(peak2, start + 0.006);
    g2.gain.linearRampToValueAtTime(peak2 * 0.75, start + 0.05);
    g2.gain.setValueAtTime(peak2 * 0.75, start + gate2);
    g2.gain.linearRampToValueAtTime(0.0001, start + gate2 + 0.025);
    osc3.connect(lp2);
    lp2.connect(g2);
    g2.connect(musicBus);
    osc3.start(start);
    osc3.stop(start + gate2 + 0.05);
    musicLiveNodes.push({ node: osc3, end: start + gate2 + 0.05 });
  }
}

function musicScheduleAll(loopRestart, fromSec) {
  clearTimeout(musicEndTimer);
  clearInterval(musicSchedTimer);
  musicSchedTimer = null;
  if (!loopRestart) {
    for (var i = 0; i < musicLiveNodes.length; i++) {
      try { musicLiveNodes[i].node.stop(); } catch (e) {}
    }
    musicLiveNodes = [];
  } else if (audioCtx) {
    // Keep ringing tails (they ring into the new downbeat); drop finished
    // nodes. Entries are {node, end} so pause/stop can stop live tails.
    musicLiveNodes = musicLiveNodes.filter(function (e) { return e.end > audioCtx.currentTime; });
  }
  musicPlaying = false;
  musicPaused = false;
  audioEnsureCtx();
  if (audioSettings.musicMuted) { audioSyncDebug(); return; }
  var scale = 100 / 95; // 95% tempo
  var from = Math.min(fromSec || 0, Math.max(0, musicTotalSec - 0.05));
  var t0;
  if (loopRestart) {
    musicLoopAnchor += musicLoopLenSec * scale;
    t0 = musicLoopAnchor + from * scale;
  } else {
    t0 = audioCtx.currentTime + 0.12;
    musicLoopAnchor = t0 - from * scale;
  }
  musicPlayStartCtx = t0;
  musicPlayScale = scale;
  musicPlayFrom = from;
  musicPlaying = true;
  // Chunked lookahead scheduling: schedule only notes within 0.5 s ahead,
  // each exactly once, on a 25 ms tick. (Upfront scheduling of the whole
  // song starved later tracks on phones.)
  var schedIdx = 0;
  while (schedIdx < musicNotes.length && musicNotes[schedIdx].startSec < from - 0.005) schedIdx++;
  function schedTick() {
    if (!musicPlaying) { clearInterval(musicSchedTimer); musicSchedTimer = null; return; }
    var horizon = audioCtx.currentTime + 0.5;
    while (schedIdx < musicNotes.length) {
      var n = musicNotes[schedIdx];
      var start = t0 + (n.startSec - from) * scale;
      if (start > horizon) break;
      musicScheduleNote(n, start, scale);
      schedIdx++;
    }
    if (schedIdx >= musicNotes.length) { clearInterval(musicSchedTimer); musicSchedTimer = null; }
  }
  schedTick();
  if (schedIdx < musicNotes.length) musicSchedTimer = setInterval(schedTick, 25);
  // Beat-grid loop restart (lead time so scheduling finishes before grid point).
  var restartAt = musicLoopAnchor + musicLoopLenSec * scale;
  var lead = Math.max(0, (restartAt - audioCtx.currentTime - 0.2) * 1000);
  musicEndTimer = setTimeout(function () {
    if (musicPlaying) musicScheduleAll(true, 0);
  }, lead);
  audioSyncDebug();
}

function audioStartMusic() {
  try {
    audioEnsureCtx(); // prime/resume synchronously in the gesture handler, before the async fetch
    if (musicPlaying) return;
    musicStartGeneration++;
    var generation = musicStartGeneration;
    musicEnsurePrepared().then(function () {
      // Drop stale starts: pause / death / reset / game over bumped the
      // generation or left the playing state during the fetch.
      if (generation !== musicStartGeneration || typeof game === 'undefined' || !game || game.state !== 'playing' || musicPlaying) { audioSyncDebug(); return; }
      if (audioSettings.musicMuted) { audioSyncDebug(); return; }
      musicScheduleAll(false, 0);
    }).catch(function () { /* music unavailable: game unaffected */ });
  } catch (e) {}
}
function audioPauseMusic() {
  // Invalidate any pending async music start even when nothing is playing yet.
  musicStartGeneration++;
  try {
    if (!musicPlaying) return;
    var elapsed = (audioCtx.currentTime - musicPlayStartCtx) / musicPlayScale;
    musicPausePos = Math.max(0, Math.min(musicTotalSec - 0.05, musicPlayFrom + Math.max(0, elapsed)));
    clearTimeout(musicEndTimer);
    clearInterval(musicSchedTimer);
    musicSchedTimer = null;
    for (var i = 0; i < musicLiveNodes.length; i++) {
      try { musicLiveNodes[i].node.stop(); } catch (e) {}
    }
    musicLiveNodes = [];
    musicPlaying = false;
    musicPaused = true;
    audioSyncDebug();
  } catch (e) {}
}
function audioResumeMusic() {
  try {
    if (musicPlaying) return;
    if (!musicPrepared) { audioStartMusic(); return; } // fetch still pending: issue a fresh generation-checked start
    if (audioSettings.musicMuted) { audioSyncDebug(); return; }
    // musicPaused false means music never started (e.g. muted at start):
    // start fresh instead of dropping the resume.
    musicScheduleAll(false, musicPaused ? musicPausePos : 0);
  } catch (e) {}
}
function audioStopMusic() {
  musicStartGeneration++;
  try {
    clearTimeout(musicEndTimer);
    clearInterval(musicSchedTimer);
    musicSchedTimer = null;
    for (var i = 0; i < musicLiveNodes.length; i++) {
      try { musicLiveNodes[i].node.stop(); } catch (e) {}
    }
    musicLiveNodes = [];
    musicPlaying = false;
    musicPaused = false;
    musicPausePos = 0;
    audioSyncDebug();
  } catch (e) {}
}
function audioStopAll() {
  audioStopMusic();
  audioStopAllLoops();
}

function audioSyncDebug() {
  window.__audio = {
    playing: musicPlaying,
    paused: musicPaused,
    musicPct: audioSettings.musicPct,
    sfxPct: audioSettings.sfxPct,
    musicMuted: audioSettings.musicMuted,
    sfxMuted: audioSettings.sfxMuted,
    frightenedLoops: frightenedStopper ? 1 : 0,
    sirenLoops: sirenStopper ? 1 : 0,
    sirenRefcount: sirenRefcount,
    prepared: musicPrepared,
    bpm: musicBaseBpm
  };
}
audioSyncDebug();
