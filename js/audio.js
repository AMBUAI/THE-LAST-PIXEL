/* ============================================================
   LAST PIXEL — procedural chiptune audio (Web Audio API)
   No external audio files: music + SFX are synthesized live.
   ============================================================ */
(function (global) {
  'use strict';

  var SCALE = [220.00, 261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33];
  var ARP = [0, 2, 4, 2, 5, 4, 2, 1, 0, 3, 5, 3, 6, 5, 3, 2];

  function LPAudio() {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.nextNote = 0;
    this.step = 0;
    this.intensity = 0;
    this.targetIntensity = 0;
    this.lastMove = 0;
  }

  LPAudio.prototype.ensure = function () {
    if (this.ctx) {
      try {
        if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
          var p = this.ctx.resume();
          if (p && typeof p.catch === 'function') p.catch(function () {});
        }
      } catch (e) {}
      return;
    }
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return;
    try {
      var ctx = new AC();
      this.ctx = ctx;
      var master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.32;
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 8;
      comp.attack.value = 0.003;
      comp.release.value = 0.18;
      master.connect(comp);
      comp.connect(ctx.destination);
      this.master = master;

      var music = ctx.createGain();
      music.gain.value = 0.52;
      music.connect(master);
      this.musicBus = music;

      var sfx = ctx.createGain();
      sfx.gain.value = 0.9;
      sfx.connect(master);
      this.sfxBus = sfx;

      var len = Math.floor(ctx.sampleRate * 0.6);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buf;

      this.nextNote = ctx.currentTime + 0.08;
    } catch (e) { this.ctx = null; }
  };

  LPAudio.prototype.setMuted = function (muted) {
    this.muted = !!muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.32, this.ctx.currentTime, 0.02);
    }
  };

  LPAudio.prototype.tone = function (opts) {
    if (!this.ctx || this.muted) return;
    var ctx = this.ctx;
    var t = opts.when || ctx.currentTime;
    var dur = opts.dur || 0.12;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = opts.type || 'square';
    osc.frequency.setValueAtTime(Math.max(20, opts.freq || 440), t);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.to), t + dur);
    var vol = (opts.vol == null ? 0.12 : opts.vol);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(opts.bus || this.sfxBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  };

  LPAudio.prototype.noise = function (opts) {
    if (!this.ctx || this.muted || !this.noiseBuffer) return;
    var ctx = this.ctx;
    var t = opts.when || ctx.currentTime;
    var dur = opts.dur || 0.1;
    var src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    var filter = ctx.createBiquadFilter();
    filter.type = opts.filter || 'bandpass';
    filter.frequency.value = opts.freq || 1800;
    filter.Q.value = opts.q || 0.8;
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(opts.vol || 0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(opts.bus || this.sfxBus);
    src.start(t);
    src.stop(t + dur + 0.02);
  };

  LPAudio.prototype.sfx = function (name) {
    if (!this.ctx || this.muted) return;
    try {
    var t = this.ctx.currentTime;
    switch (name) {
      case 'move':
        if (t - this.lastMove < 0.07) return;
        this.lastMove = t;
        this.tone({ freq: 660, to: 720, dur: 0.035, type: 'square', vol: 0.022 });
        break;
      case 'spawn':
        this.tone({ freq: 180, to: 320, dur: 0.14, type: 'triangle', vol: 0.07 });
        break;
      case 'warn':
        this.tone({ freq: 880, to: 620, dur: 0.11, type: 'square', vol: 0.06 });
        this.tone({ freq: 1320, to: 900, dur: 0.09, type: 'square', vol: 0.025, when: t + 0.05 });
        break;
      case 'shield':
        this.tone({ freq: 330, to: 990, dur: 0.3, type: 'sine', vol: 0.16 });
        this.tone({ freq: 660, to: 1320, dur: 0.24, type: 'triangle', vol: 0.06, when: t + 0.03 });
        break;
      case 'dash':
        this.noise({ freq: 2600, dur: 0.16, vol: 0.1, q: 0.6 });
        this.tone({ freq: 520, to: 120, dur: 0.17, type: 'sawtooth', vol: 0.1 });
        break;
      case 'near':
        this.tone({ freq: 1500, to: 2100, dur: 0.06, type: 'square', vol: 0.05 });
        break;
      case 'death':
        this.noise({ freq: 900, to: 200, dur: 0.5, vol: 0.18, filter: 'lowpass' });
        this.tone({ freq: 440, to: 55, dur: 0.6, type: 'sawtooth', vol: 0.18 });
        break;
      case 'record':
        [523, 659, 784, 1047].forEach(function (f, i) {
          this.tone({ freq: f, dur: 0.18, type: 'square', vol: 0.1, when: t + i * 0.09 });
        }, this);
        break;
      case 'collect':
        [784, 988, 1319].forEach(function (f, i) {
          this.tone({ freq: f, dur: 0.14, type: 'triangle', vol: 0.12, when: t + i * 0.06 });
        }, this);
        break;
      case 'teleport':
        this.tone({ freq: 120, to: 1800, dur: 0.14, type: 'sine', vol: 0.12 });
        this.tone({ freq: 1800, to: 200, dur: 0.12, type: 'sine', vol: 0.08, when: t + 0.1 });
        break;
      case 'slow':
        this.tone({ freq: 700, to: 180, dur: 0.5, type: 'triangle', vol: 0.12 });
        break;
      case 'achievement':
        [659, 784, 988, 1319, 1568].forEach(function (f, i) {
          this.tone({ freq: f, dur: 0.2, type: 'square', vol: 0.08, when: t + i * 0.07 });
        }, this);
        break;
      case 'corner':
        this.tone({ freq: 990, to: 1320, dur: 0.12, type: 'triangle', vol: 0.08 });
        break;
      case 'rare':
        this.tone({ freq: 1760, to: 2200, dur: 0.1, type: 'sine', vol: 0.08 });
        break;
      case 'victory':
        [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) {
          this.tone({ freq: f, dur: 0.3, type: 'square', vol: 0.1, when: t + i * 0.13 });
        }, this);
        break;
      case 'click':
        this.tone({ freq: 420, to: 620, dur: 0.05, type: 'square', vol: 0.05 });
        break;
    }
    } catch (e) {}
  };

  LPAudio.prototype.setIntensity = function (value) {
    this.targetIntensity = Math.max(0, Math.min(1, value));
  };

  LPAudio.prototype.update = function (dt) {
    this.intensity += (this.targetIntensity - this.intensity) * Math.min(1, dt * 1.2);
    if (!this.ctx || this.muted) return;
    try {
      var ctx = this.ctx;
      if (this.nextNote < ctx.currentTime - 0.4) this.nextNote = ctx.currentTime + 0.05;
      var stepDur = 60 / (104 + this.intensity * 46) / 4; // sixteenth notes
      var guard = 0;
      while (this.nextNote < ctx.currentTime + 0.14 && guard++ < 16) {
        this.playStep(this.nextNote);
        this.nextNote += stepDur;
        this.step = (this.step + 1) % 16;
      }
    } catch (e) {}
  };

  LPAudio.prototype.playStep = function (t) {
    var s = this.step;
    var inten = this.intensity;
    var bus = this.musicBus;
    var rootShift = inten > 0.66 ? 1 : 0;

    // Kick on the downbeats.
    if (s % 4 === 0) {
      this.tone({ freq: 110, to: 42, dur: 0.16, type: 'sine', vol: 0.24, when: t, bus: bus });
      this.noise({ freq: 140, dur: 0.06, vol: 0.1, filter: 'lowpass', when: t, bus: bus });
    }
    // Hats get denser as the arena fills.
    if (s % 2 === 0 || (inten > 0.45 && s % 2 === 1)) {
      this.noise({ freq: 7000, dur: inten > 0.5 ? 0.035 : 0.025, vol: 0.025 + inten * 0.02, when: t, bus: bus });
    }
    // Bass line.
    if (s % 4 === 0 || (inten > 0.35 && s % 8 === 6)) {
      var bassIdx = [0, 0, 3, 2][Math.floor(s / 4) % 4];
      this.tone({ freq: SCALE[bassIdx] / 2, dur: 0.2, type: 'triangle', vol: 0.14, when: t, bus: bus });
    }
    // Arpeggio layer is always present but quiet early on.
    var note = SCALE[(ARP[s] + rootShift) % SCALE.length];
    var arpVol = 0.035 + inten * 0.055;
    if (s % 2 === 0 || inten > 0.25) {
      this.tone({ freq: note, dur: 0.09 + inten * 0.04, type: 'square', vol: arpVol, when: t, bus: bus });
    }
    // High lead only in intense sections.
    if (inten > 0.6 && (s === 3 || s === 7 || s === 11 || s === 15)) {
      this.tone({ freq: SCALE[(ARP[s] + 4) % SCALE.length] * 2, dur: 0.12, type: 'sawtooth', vol: 0.035, when: t, bus: bus });
    }
  };

  global.LPAudio = LPAudio;
})(window);
