/* ============================================================
   LAST PIXEL — game engine
   - Fixed 60Hz simulation, deterministic seeded RNG
   - Logical arena: 960 x 600 (all gameplay uses these coordinates)
   - Sub-stepped player movement + shape-aware collision for no tunnelling
   ============================================================ */
(function (global) {
  'use strict';

  var W = 960, H = 600;
  var B = { left: 26, right: 934, top: 26, bottom: 574 };
  var STEP = 1 / 60;
  var PLAYER_R = 8;
  var PLAYER_SPEED = 212;
  var DASH_SPEED = 700;
  var TAU = Math.PI * 2;

  var THEMES = {
    void:      { bg: '#05070d', edge: '#6ff2ff', accent: '#6ff2ff', second: '#ff6aa8', dust: '#6ff2ff' },
    grid:      { bg: '#070513', edge: '#ff5fb0', accent: '#ff5fb0', second: '#7188ff', dust: '#b28bff' },
    circuit:   { bg: '#080b08', edge: '#ffcc66', accent: '#ffcc66', second: '#69ff9e', dust: '#ffd98a' },
    storm:     { bg: '#050714', edge: '#9db4ff', accent: '#9db4ff', second: '#c46bff', dust: '#a9c4ff' },
    corrupted: { bg: '#120306', edge: '#ff4d5e', accent: '#ff4d5e', second: '#ff9d4d', dust: '#ff7a6a' },
    echo:      { bg: '#040c10', edge: '#b8ffef', accent: '#b8ffef', second: '#ff5fb0', dust: '#b8ffef' }
  };

  var STAGES = [
    { t: 0,   name: 'EMPTY VOID',   text: 'ONE PIXEL REMAINS.' },
    { t: 15,  name: 'THE FADE',     text: 'THE EDGES ARE DISAPPEARING.' },
    { t: 35,  name: 'THE CHASE',    text: 'SOMETHING LEARNED TO FOLLOW.' },
    { t: 60,  name: 'THE BREAK',    text: 'NOTHING STAYS WHOLE.' },
    { t: 90,  name: 'THE SIGNAL',   text: 'THERE IS ANOTHER LIGHT.' },
    { t: 120, name: 'CASCADE',      text: 'THE ARENA IS FORGETTING ITS SHAPE.' },
    { t: 160, name: 'COLLAPSE',     text: 'EVERY PIXEL HAS A PRICE.' },
    { t: 210, name: 'AFTERIMAGE',   text: 'KEEP GOING. SOMETHING IS WATCHING.' }
  ];

  var ABILITY_DEFS = [
    { id: 'dash',     key: 'SPACE', glyph: '»', label: 'DASH',  max: 3, recharge: 3.2, unlockAt: 0 },
    { id: 'shield',   key: 'Q',     glyph: '◈', label: 'SHIELD',max: 1, recharge: 16,   unlockAt: 15 },
    { id: 'slow',     key: 'E',     glyph: '◷', label: 'SLOW',  max: 1, recharge: 20,   unlockAt: 35 },
    { id: 'teleport', key: 'F',     glyph: '✧', label: 'BLINK', max: 2, recharge: 11,   unlockAt: 60 }
  ];

  var TYPE_COLORS = {
    block: '#7fe9ff', chaser: '#ff5fb0', laser: '#ff5a5a', wall: '#a58bff',
    bar: '#ffc861', split: '#78ffae', fragment: '#78ffae', void: '#b06bff', harmless: '#ffe9a8'
  };

  var ECHO_SCHEDULE = [
    { t: 1.2,  type: 'bar',    x: 480, y: 300, len: 220, spin: 1.0 },
    { t: 4.0,  type: 'laser',  axis: 'h', pos: 0.26 },
    { t: 6.5,  type: 'wall',   axis: 'v', gap: 0.36 },
    { t: 9.0,  type: 'chaser', x: 880, y: 80 },
    { t: 11.5, type: 'laser',  axis: 'v', pos: 0.70 },
    { t: 14.0, type: 'split',  edge: 'left', pos: 0.52 },
    { t: 17.0, type: 'bar',    x: 620, y: 240, len: 200, spin: -1.2 },
    { t: 19.5, type: 'wall',   axis: 'h', gap: 0.62 },
    { t: 22.0, type: 'laser',  axis: 'h', pos: 0.74 },
    { t: 25.0, type: 'void',   x: 300, y: 420 },
    { t: 28.0, type: 'chaser', x: 80, y: 530 },
    { t: 31.0, type: 'bar',    x: 400, y: 380, len: 210, spin: 1.35 },
    { t: 34.0, type: 'wall',   axis: 'v', gap: 0.66 },
    { t: 37.0, type: 'laser',  axis: 'v', pos: 0.32 },
    { t: 40.0, type: 'split',  edge: 'right', pos: 0.30 }
  ];

  // ----------------------------- helpers -----------------------------
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hypot(x, y) { return Math.sqrt(x * x + y * y); }
  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashSeed(str) {
    str = String(str || 'LAST-PIXEL');
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function rr(rng, a, b) { return a + rng() * (b - a); }
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length) % arr.length]; }

  function circleRect(cx, cy, r, x, y, w, h) {
    var nx = clamp(cx, x, x + w), ny = clamp(cy, y, y + h);
    var dx = cx - nx, dy = cy - ny;
    return dx * dx + dy * dy <= r * r;
  }
  function distRect(cx, cy, x, y, w, h) {
    return hypot(cx - clamp(cx, x, x + w), cy - clamp(cy, y, y + h));
  }
  function localOBB(cx, cy, ox, oy, hw, hh, ang) {
    var c = Math.cos(-ang), s = Math.sin(-ang);
    var dx = cx - ox, dy = cy - oy;
    return { x: dx * c - dy * s, y: dx * s + dy * c };
  }
  function distOBB(cx, cy, ox, oy, hw, hh, ang) {
    var p = localOBB(cx, cy, ox, oy, hw, hh, ang);
    return hypot(p.x - clamp(p.x, -hw, hw), p.y - clamp(p.y, -hh, hh));
  }
  function distSeg(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1;
    var l2 = dx * dx + dy * dy;
    var t = l2 ? clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1) : 0;
    return hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  // ----------------------------- engine -----------------------------
  function LPGame(opts) {
    this.canvas = opts.canvas;
    this.ctx = this.canvas.getContext('2d');
    this.store = opts.store;
    this.audio = opts.audio;
    this.hooks = opts.hooks || {};
    this.dpr = 1;
    this.resizeCanvas();
    this._resizeCanvas = this.resizeCanvas.bind(this);
    global.addEventListener('resize', this._resizeCanvas);

    this.state = 'idle';
    this.input = { x: 0, y: 0 };
    this.rng = mulberry32(12345);
    this.fxRng = mulberry32(67890);
    this.hazards = [];
    this.particles = [];
    this.afterimages = [];
    this.collectible = null;
    this.harmless = null;
    this.echoPixel = null;
    this.hazardId = 0;
    this.time = 0;
    this.shake = 0;
    this.flash = 0;
    this.flashColor = '255,255,255';
    this.warnSfxCd = 0;
    this.ambientTime = 0;

    // Decorative background data (visual only, never affects gameplay).
    this.stars = [];
    for (var i = 0; i < 90; i++) {
      this.stars.push({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.6 + 0.4, p: Math.random() * TAU });
    }
    this.rain = [];
    for (var j = 0; j < 70; j++) {
      this.rain.push({ x: Math.random() * (W + 200) - 100, y: Math.random() * H, len: 12 + Math.random() * 40, s: 0.6 + Math.random() });
    }
    this.traces = [];
    for (var k = 0; k < 18; k++) {
      var tx = Math.random() * W, ty = Math.random() * H;
      this.traces.push({ x: tx, y: ty, w: 40 + Math.random() * 180, h: 20 + Math.random() * 90, p: Math.random() * TAU });
    }

    this._loop = this._loop.bind(this);
    this.lastTs = 0;
    this.acc = 0;
    global.requestAnimationFrame(this._loop);
  }

  /* Keep the backing store sharp on resize / device-pixel-ratio changes.
     Gameplay coordinates always remain 960 x 600; CSS handles visual scaling. */
  LPGame.prototype.resizeCanvas = function () {
    var dpr = Math.min(2, global.devicePixelRatio || 1);
    this.dpr = dpr;
    var pw = Math.round(W * dpr);
    var ph = Math.round(H * dpr);
    if (this.canvas.width === pw && this.canvas.height === ph) return;
    this.canvas.width = pw;
    this.canvas.height = ph;
  };

  LPGame.prototype.emit = function (type, data) {
    if (this.hooks.onEvent) this.hooks.onEvent(Object.assign({ type: type }, data || {}));
  };
  LPGame.prototype.stateChange = function (state, data) {
    if (this.hooks.onState) this.hooks.onState(state, data || {});
  };

  LPGame.prototype.setInput = function (x, y) {
    var m = hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    this.input.x = x;
    this.input.y = y;
  };

  LPGame.prototype.start = function (mode, arenaId, seedText) {
    this.audio.ensure();
    this.mode = mode || 'survival';
    this.arena = this.mode === 'challenge' ? 'echo' : (arenaId || 'void');
    if (this.store.arenas.indexOf(this.arena) < 0) this.arena = 'void';
    this.seedText = String(seedText || ('RUN-' + Date.now().toString(36).toUpperCase()));
    this.seed = hashSeed(this.seedText);
    this.store.lastSeed = this.seedText;
    this.rng = mulberry32(this.seed);
    this.fxRng = mulberry32((this.seed ^ 0x9E3779B9) >>> 0);

    this.hazards = [];
    this.particles = [];
    this.afterimages = [];
    this.collectible = null;
    this.harmless = null;
    this.echoPixel = null;
    this.hazardId = 0;
    this.elapsed = 0;
    this.bonusScore = 0;
    this.score = 0;
    this.level = 0;
    this.stageIndex = -1;
    this.nearMissesRun = 0;
    this.dashesRun = 0;
    this.abilitiesUsedRun = 0;
    this.idleTime = 0;
    this.cornerFlags = [false, false, false, false];
    this.collectedThisRun = false;
    this.cornersTriggered = false;
    this.twistTriggered = false;
    this.twistTimer = 0;
    this.spawnTimer = 1.6;
    this.rareTimer = 9;
    this.scheduleIndex = 0;
    this.shake = 0;
    this.flash = 0;
    this.warnSfxCd = 0;
    this.slowFlash = 0;

    this.abilities = {};
    for (var i = 0; i < ABILITY_DEFS.length; i++) {
      var d = ABILITY_DEFS[i];
      this.abilities[d.id] = { charges: d.max, timer: 0, unlocked: d.unlockAt === 0 };
    }

    this.player = {
      x: W / 2, y: H / 2, vx: 0, vy: 0,
      dirX: 0, dirY: -1,
      r: PLAYER_R, size: 16,
      state: 'respawn', anim: 0, flash: 0,
      invuln: 0.6, dashTimer: 0, dashDirX: 0, dashDirY: -1,
      shieldTimer: 0, slowTimer: 0,
      knockX: 0, knockY: 0,
      blink: 2 + this.fxRng() * 3, blinkTimer: 0
    };

    this.state = 'playing';
    this.pendingGameOver = null;
    this.deathTimer = 0;
    this.acc = 0;
    this.audio.setIntensity(0.08);
    this.stateChange('playing', { mode: this.mode, arena: this.arena, seed: this.seedText });
    this.emit('stage', { name: STAGES[0].name, text: STAGES[0].text });
    this.emit('hud', this.hudData());
  };

  LPGame.prototype.pause = function () {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.stateChange('paused', { elapsed: this.elapsed, score: this.score });
  };
  LPGame.prototype.resume = function () {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.acc = 0;
    this.audio.ensure();
    this.stateChange('playing', { mode: this.mode, arena: this.arena, seed: this.seedText });
  };
  LPGame.prototype.quit = function () {
    this.state = 'idle';
    this.pendingGameOver = null;
    this.deathTimer = 0;
    this.hazards = [];
    this.particles = [];
    this.afterimages = [];
    this.setInput(0, 0);
    this.audio.setIntensity(0);
    this.stateChange('idle');
  };

  // --------------------------- main loop ---------------------------
  LPGame.prototype._loop = function (ts) {
    global.requestAnimationFrame(this._loop);
    if (!this.lastTs) this.lastTs = ts;
    var dt = Math.min(0.1, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.time += dt;
    this.ambientTime += dt;

    if (this.state === 'playing') {
      this.acc += dt;
      var iter = 0;
      while (this.acc >= STEP && iter++ < 8 && this.state === 'playing') {
        this.update(STEP);
        this.acc -= STEP;
      }
      if (this.state !== 'playing') this.acc = 0;
      if (this.hooks.onHud) this.hooks.onHud(this.hudData());
    } else if (this.state === 'twist') {
      this.updateTwist(dt);
    } else if (this.state === 'dying') {
      this.updateDying(dt);
    } else {
      this.updateParticles(dt);
      this.audio.setIntensity(this.state === 'idle' ? 0 : 0.04);
    }

    this.render(dt);
    this.audio.update(dt);
  };

  LPGame.prototype.update = function (dt) {
    this.elapsed += dt;
    this.score = Math.floor(this.elapsed * 100) + this.bonusScore;
    if (this.mode === 'timeattack' && this.elapsed >= 120) { this.win('TIME ATTACK CLEARED'); return; }
    if (this.mode === 'challenge' && this.elapsed >= 45) { this.win('ECHO SILENCED'); return; }

    this.checkStage();
    if (this.state !== 'playing') return;

    if (this.warnSfxCd > 0) this.warnSfxCd -= dt;
    if (this.flash > 0) this.flash -= dt * 2.6;
    if (this.slowFlash > 0) this.slowFlash -= dt;
    this.shake = Math.max(0, this.shake - dt * 42);

    this.updateAbilities(dt);
    this.updateHazards(dt);
    this.updatePlayer(dt);
    if (this.state !== 'playing') return;
    this.updateDirector(dt);
    this.updateCollectible(dt);
    this.updateHarmless(dt);
    this.updateParticles(dt);
    this.checkSecrets(dt);

    var pressure = 0.08 + this.level * 0.085 + this.hazards.length * 0.016;
    this.audio.setIntensity(clamp(pressure, 0, 1));
  };

  LPGame.prototype.updateTwist = function (dt) {
    this.twistTimer -= dt;
    if (this.echoPixel) {
      this.echoPixel.phase += dt;
      var t = this.echoPixel.phase;
      this.echoPixel.alpha = t < 1.1 ? clamp(t / 1.1, 0, 1) : clamp((4.6 - t) / 1.4, 0, 1);
      this.echoPixel.x -= dt * 3;
    }
    this.updateParticles(dt);
    this.shake = Math.max(0, this.shake - dt * 20);
    if (this.twistTimer <= 0) {
      this.state = 'playing';
      this.acc = 0;
      this.player.invuln = 1.4;
      this.echoPixel = null;
      this.emit('twistEnd');
    }
  };

  LPGame.prototype.updateDying = function (dt) {
    this.deathTimer -= dt;
    if (this.player) this.player.anim += dt;
    if (this.flash > 0) this.flash -= dt * 2.4;
    this.shake = Math.max(0, this.shake - dt * 32);
    this.updateParticles(dt);
    this.audio.setIntensity(0);
    if (this.deathTimer <= 0) {
      this.state = 'gameover';
      var data = this.pendingGameOver;
      this.pendingGameOver = null;
      if (data) {
        if (data.record) {
          this.audio.sfx('record');
          this.emit('record', { score: data.score });
        }
        this.stateChange('gameover', data);
      }
    }
  };

  LPGame.prototype.checkStage = function () {
    while (this.stageIndex + 1 < STAGES.length && this.elapsed >= STAGES[this.stageIndex + 1].t) {
      this.stageIndex++;
      var st = STAGES[this.stageIndex];
      this.level = this.stageIndex;
      this.emit('stage', { name: st.name, text: st.text });
      this.unlockAbilities();
      if (st.t === 90 && !this.store.seenTwist && !this.twistTriggered) {
        this.triggerTwist();
        return;
      }
    }
  };

  LPGame.prototype.unlockAbilities = function () {
    for (var i = 0; i < ABILITY_DEFS.length; i++) {
      var d = ABILITY_DEFS[i];
      var a = this.abilities[d.id];
      if (!a.unlocked && this.elapsed >= d.unlockAt) {
        a.unlocked = true;
        a.charges = d.max;
        a.timer = 0;
        this.emit('abilityUnlock', { id: d.id, label: d.label, key: d.key });
      }
    }
  };

  LPGame.prototype.updateAbilities = function (dt) {
    for (var i = 0; i < ABILITY_DEFS.length; i++) {
      var d = ABILITY_DEFS[i], a = this.abilities[d.id];
      if (!a.unlocked || a.charges >= d.max) { if (a.charges >= d.max) a.timer = 0; continue; }
      a.timer += dt;
      if (a.timer >= d.recharge) { a.timer = 0; a.charges++; }
    }
  };

  LPGame.prototype.triggerAbility = function (id) {
    if (this.state !== 'playing' || !this.player || !this.abilities || !this.abilities[id]) return false;
    var def = null, i;
    for (i = 0; i < ABILITY_DEFS.length; i++) if (ABILITY_DEFS[i].id === id) def = ABILITY_DEFS[i];
    var a = this.abilities[id];
    if (!def || !a.unlocked || a.charges <= 0) return false;
    var p = this.player;

    if (id === 'dash') {
      var dx = this.input.x, dy = this.input.y;
      var m = hypot(dx, dy);
      if (m < 0.1) { dx = p.dirX; dy = p.dirY; m = hypot(dx, dy) || 1; }
      p.dashDirX = dx / m; p.dashDirY = dy / m;
      p.dirX = p.dashDirX; p.dirY = p.dashDirY;
      p.dashTimer = 0.17;
      p.invuln = Math.max(p.invuln, 0.24);
      this.burst(p.x, p.y, 8, '#6ff2ff', 90);
      this.audio.sfx('dash');
      this.dashesRun++;
    } else if (id === 'shield') {
      p.shieldTimer = 5;
      this.burst(p.x, p.y, 14, '#b8ffef', 130);
      this.audio.sfx('shield');
    } else if (id === 'slow') {
      p.slowTimer = 3.2;
      this.slowFlash = 0.5;
      this.audio.sfx('slow');
    } else if (id === 'teleport') {
      var tx = this.input.x, ty = this.input.y;
      var tm = hypot(tx, ty);
      if (tm < 0.1) {
        var near = this.nearestHazardDirection(p.x, p.y);
        tx = near.x; ty = near.y;
      } else { tx /= tm; ty /= tm; }
      var dest = this.findTeleportSpot(p.x + tx * 132, p.y + ty * 132, tx, ty);
      this.burst(p.x, p.y, 16, '#c8b4ff', 150);
      p.x = dest.x; p.y = dest.y;
      p.vx = 0; p.vy = 0;
      p.invuln = Math.max(p.invuln, 0.2);
      this.idleTime = 0;
      this.burst(p.x, p.y, 16, '#b8ffef', 160);
      this.audio.sfx('teleport');
    }

    a.charges--;
    if (a.charges === a.max - 1) a.timer = 0;
    this.abilitiesUsedRun++;
    this.emit('ability', { id: id });
    return true;
  };

  LPGame.prototype.findTeleportSpot = function (x, y, dx, dy) {
    x = clamp(x, B.left + 14, B.right - 14);
    y = clamp(y, B.top + 14, B.bottom - 14);
    for (var attempt = 0; attempt < 8; attempt++) {
      if (!this.collisionAt(x, y)) return { x: x, y: y };
      x = clamp(x - dx * 22, B.left + 14, B.right - 14);
      y = clamp(y - dy * 22, B.top + 14, B.bottom - 14);
    }
    return { x: W / 2, y: H / 2 };
  };

  LPGame.prototype.nearestHazardDirection = function (x, y) {
    var best = null, bd = Infinity;
    for (var i = 0; i < this.hazards.length; i++) {
      var h = this.hazards[i];
      if (h.state !== 'active') continue;
      var d = this.hazardDistance(h, x, y);
      if (d < bd) { bd = d; best = h; }
    }
    if (!best) return { x: 0, y: -1 };
    var hx = best.type === 'bar' ? best.x : (best.x + (best.w || 0) / 2);
    var hy = best.type === 'bar' ? best.y : (best.y + (best.h || 0) / 2);
    var vx = x - hx, vy = y - hy, m = hypot(vx, vy) || 1;
    return { x: vx / m, y: vy / m };
  };

  // --------------------------- player ---------------------------
  LPGame.prototype.updatePlayer = function (dt) {
    var p = this.player;
    p.anim += dt;
    p.blink -= dt;
    if (p.blink < -0.12) p.blink = 2 + this.fxRng() * 4;
    if (p.invuln > 0) p.invuln -= dt;
    if (p.flash > 0) p.flash -= dt;
    if (p.shieldTimer > 0) p.shieldTimer -= dt;
    if (p.slowTimer > 0) p.slowTimer -= dt;
    p.knockX *= Math.exp(-dt * 9);
    p.knockY *= Math.exp(-dt * 9);

    if (p.state === 'respawn' && p.anim > 0.8) p.state = 'idle';

    var ix = this.input.x, iy = this.input.y;
    var im = hypot(ix, iy);
    if (im > 0.02) {
      p.dirX = ix / im; p.dirY = iy / im;
      if (p.state === 'idle') this.audio.sfx('move');
    }

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vx = p.dashDirX * DASH_SPEED;
      p.vy = p.dashDirY * DASH_SPEED;
      if (this.fxRng() < 0.7) {
        this.afterimages.push({ x: p.x, y: p.y, a: 0.5, sx: 1.35, sy: 0.72, rot: Math.atan2(p.dashDirY, p.dashDirX) });
      }
    } else {
      var tx = im > 0.02 ? p.dirX * PLAYER_SPEED : 0;
      var ty = im > 0.02 ? p.dirY * PLAYER_SPEED : 0;
      var k = Math.min(1, dt * (im > 0.02 ? 19 : 24));
      p.vx = lerp(p.vx, tx, k);
      p.vy = lerp(p.vy, ty, k);
    }
    var mvx = p.vx + p.knockX, mvy = p.vy + p.knockY;

    // Sub-step movement: never advance more than ~3.5 logical px per check.
    var speed = hypot(mvx, mvy);
    var steps = clamp(Math.ceil(speed * dt / 3.5), 1, 10);
    var sdt = dt / steps;
    for (var s = 0; s < steps; s++) {
      p.x += mvx * sdt;
      p.y += mvy * sdt;
      if (p.x < B.left + p.r) { p.x = B.left + p.r; if (mvx < 0) p.vx = 0; }
      if (p.x > B.right - p.r) { p.x = B.right - p.r; if (mvx > 0) p.vx = 0; }
      if (p.y < B.top + p.r) { p.y = B.top + p.r; if (mvy < 0) p.vy = 0; }
      if (p.y > B.bottom - p.r) { p.y = B.bottom - p.r; if (mvy > 0) p.vy = 0; }

      var hit = this.collisionAt(p.x, p.y);
      if (hit) {
        this.onHit(hit);
        if (this.state !== 'playing') return;
      } else {
        this.checkNearMiss(p.x, p.y);
      }
    }

    if (p.state === 'idle' && speed > 40 && this.fxRng() < dt * 9) {
      this.particles.push({
        x: p.x - p.dirX * 6, y: p.y - p.dirY * 6,
        vx: -p.dirX * 25 + (this.fxRng() - 0.5) * 20,
        vy: -p.dirY * 25 + (this.fxRng() - 0.5) * 20,
        life: 0.35, max: 0.35, size: 2.5, color: this.trailColor()
      });
    }
    if (this.afterimages.length > 26) this.afterimages.splice(0, this.afterimages.length - 26);
  };

  LPGame.prototype.trailColor = function () {
    var t = this.store.trail || 'none';
    if (t === 'spark') return '#6ff2ff';
    if (t === 'ember') return '#ff9d4d';
    if (t === 'static') return '#d6b4ff';
    return '#ffffff';
  };

  LPGame.prototype.onHit = function (h) {
    var p = this.player;
    if (p.invuln > 0 || p.state === 'dead') return;
    if (p.shieldTimer > 0) {
      p.shieldTimer = 0;
      p.invuln = 1.0;
      p.flash = 0.32;
      this.flash = 0.35;
      this.flashColor = '150,255,235';
      this.shake = 9;
      var dx = p.x - (h.x + (h.w || 0) / 2), dy = p.y - (h.y + (h.h || 0) / 2);
      var m = hypot(dx, dy) || 1;
      p.knockX = dx / m * 300; p.knockY = dy / m * 300;
      this.burst(p.x, p.y, 18, '#b8ffef', 180);
      this.audio.sfx('shield');
      this.emit('shieldBreak');
      return;
    }
    this.die(h);
  };

  LPGame.prototype.die = function (h) {
    if (this.state !== 'playing') return;
    this.state = 'dying';
    this.deathTimer = 0.65;
    this.player.state = 'dead';
    this.player.anim = 0;
    this.player.vx = 0; this.player.vy = 0;
    this.shake = 20;
    this.flash = 0.8;
    this.flashColor = '255,80,90';
    this.burst(this.player.x, this.player.y, 46, this.skin().glow, 280);
    this.audio.sfx('death');
    this.audio.setIntensity(0);

    var s = this.store;
    var wasBest = this.score > s.bestScore;
    s.totalRuns++;
    s.totalTime += this.elapsed;
    s.totalDeaths++;
    s.deaths[h ? h.type : 'unknown'] = (s.deaths[h ? h.type : 'unknown'] || 0) + 1;
    s.nearMisses += this.nearMissesRun;
    if (this.nearMissesRun > (s.bestNearMisses || 0)) s.bestNearMisses = this.nearMissesRun;
    s.dashes += this.dashesRun;
    if (this.score > s.bestScore) s.bestScore = this.score;
    if (this.elapsed > s.bestTime) s.bestTime = this.elapsed;

    var gained = LPStore.refreshUnlocks(s);
    LPStore.save(s);
    this.reportUnlocks(gained);

    this.pendingGameOver = {
      score: this.score, time: this.elapsed, cause: h ? h.type : 'the void',
      nearMisses: this.nearMissesRun, record: wasBest, victory: false,
      mode: this.mode, seed: this.seedText,
      stats: this.runStats()
    };
  };

  LPGame.prototype.win = function (title) {
    if (this.state !== 'playing') return;
    this.state = 'victory';
    this.audio.sfx('victory');
    this.audio.setIntensity(0);
    var s = this.store;
    var wasBest = this.score > s.bestScore;
    s.totalRuns++;
    s.totalTime += this.elapsed;
    s.nearMisses += this.nearMissesRun;
    s.dashes += this.dashesRun;
    if (this.nearMissesRun > (s.bestNearMisses || 0)) s.bestNearMisses = this.nearMissesRun;
    if (this.score > s.bestScore) s.bestScore = this.score;
    if (this.elapsed > s.bestTime) s.bestTime = this.elapsed;
    if (this.mode === 'challenge') s.echoCleared = true;
    var gained = LPStore.refreshUnlocks(s);
    LPStore.save(s);
    this.reportUnlocks(gained);
    if (wasBest) {
      this.audio.sfx('record');
      this.emit('record', { score: this.score });
    }
    this.stateChange('victory', {
      title: title, score: this.score, time: this.elapsed,
      victory: true, record: wasBest, mode: this.mode, seed: this.seedText,
      stats: this.runStats()
    });
  };

  LPGame.prototype.runStats = function () {
    return [
      { label: 'TIME', value: this.elapsed.toFixed(1) + 's' },
      { label: 'NEAR MISSES', value: String(this.nearMissesRun) },
      { label: 'HAZARDS LEFT', value: String(this.hazards.length) },
      { label: 'ABILITY USES', value: String(this.abilitiesUsedRun) }
    ];
  };

  LPGame.prototype.reportUnlocks = function (gained) {
    for (var i = 0; i < gained.length; i++) {
      var g = gained[i];
      if (g.type === 'achievement') {
        var ach = LPStore.find(LPStore.ACHIEVEMENTS, g.id);
        this.emit('achievement', { id: g.id, name: ach ? ach.name : g.id });
      } else if (g.type === 'arena') {
        this.emit('arenaUnlock', { id: g.id });
      }
    }
  };

  // --------------------------- director ---------------------------
  LPGame.prototype.maxHazards = function () {
    return Math.min(24, 12 + this.level * 2);
  };

  LPGame.prototype.countType = function (type) {
    var n = 0;
    for (var i = 0; i < this.hazards.length; i++) if (this.hazards[i].type === type) n++;
    return n;
  };

  LPGame.prototype.pickType = function () {
    var pool = ['block', 'block', 'block'];
    if (this.level >= 1) pool.push('chaser', 'laser');
    if (this.level >= 2) pool.push('wall', 'bar');
    if (this.level >= 3) pool.push('split', 'void');
    return pick(this.rng, pool);
  };

  LPGame.prototype.canSpawn = function (type) {
    var caps = { block: 7, chaser: 4, laser: 2, wall: 1, bar: 2, split: 2, void: 2 };
    if (this.countType(type) >= (caps[type] || 4)) return false;
    if (this.hazards.length >= this.maxHazards()) return false;
    return true;
  };

  LPGame.prototype.updateDirector = function (dt) {
    if (this.mode === 'challenge') {
      while (this.scheduleIndex < ECHO_SCHEDULE.length && this.elapsed >= ECHO_SCHEDULE[this.scheduleIndex].t) {
        this.spawnScripted(ECHO_SCHEDULE[this.scheduleIndex]);
        this.scheduleIndex++;
      }
      return;
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      var type = this.pickType();
      if (this.canSpawn(type)) this.spawn(type);
      var base = Math.max(0.55, 2.15 - this.level * 0.17);
      this.spawnTimer = base * rr(this.rng, 0.78, 1.3);
    }

    this.rareTimer -= dt;
    if (this.rareTimer <= 0) {
      if (this.level >= 1 && !this.harmless && this.rng() < 0.4) this.spawnHarmless();
      this.rareTimer = rr(this.rng, 9, 19);
    }
  };

  LPGame.prototype.spawn = function (type, opts) {
    if (this.hazards.length >= this.maxHazards() + 3) return;
    switch (type) {
      case 'block': this.spawnBlock(opts); break;
      case 'chaser': this.spawnChaser(opts); break;
      case 'laser': this.spawnLaser(opts); break;
      case 'wall': this.spawnWall(opts); break;
      case 'bar': this.spawnBar(opts); break;
      case 'split': this.spawnSplit(opts); break;
      case 'void': this.spawnVoid(opts); break;
    }
  };

  LPGame.prototype.spawnScripted = function (e) {
    var opts = { x: e.x, y: e.y, len: e.len, spin: e.spin, axis: e.axis, pos: e.pos, gap: e.gap, edge: e.edge };
    if (e.type === 'laser') opts = { axis: e.axis, pos: e.pos };
    this.spawn(e.type, opts);
  };

  LPGame.prototype.newHazard = function (data) {
    var h = Object.assign({
      id: ++this.hazardId, state: 'warning', warn: 0.8, warnTotal: 0.8,
      age: 0, activeTime: 0, life: 20, activeDur: Infinity, fade: 0, fadeDur: 0.3,
      nearMissed: false, generation: 0
    }, data);
    h.warnTotal = h.warn;
    this.hazards.push(h);
    this.audio.sfx('spawn');
    return h;
  };

  LPGame.prototype.spawnBlock = function (o) {
    o = o || {};
    var rng = this.rng;
    var vertical = o.vertical == null ? rng() < 0.5 : o.vertical;
    var size = o.size || rr(rng, 34, 66);
    var thick = o.thick || rr(rng, 15, 21);
    var speed = (o.speed || (120 + this.level * 13)) * (rng() < 0.2 ? 1.25 : 1);
    var along = o.pos != null ? (o.pos * (vertical ? H : W)) : rr(rng, 90, (vertical ? H : W) - 90);
    var h;
    if (vertical) {
      var fromLeft = o.edge ? o.edge === 'left' : rng() < 0.5;
      h = { type: 'block', x: fromLeft ? -thick - 4 : W + 4, y: clamp(along - size / 2, B.top, B.bottom - size),
            w: thick, h: size, vx: fromLeft ? speed : -speed, vy: 0, warn: 0.85 };
    } else {
      var fromTop = o.edge ? o.edge === 'top' : rng() < 0.5;
      h = { type: 'block', x: clamp(along - size / 2, B.left, B.right - size), y: fromTop ? -thick - 4 : H + 4,
            w: size, h: thick, vx: 0, vy: fromTop ? speed : -speed, warn: 0.85 };
    }
    this.newHazard(h);
  };

  LPGame.prototype.spawnChaser = function (o) {
    o = o || {};
    var rng = this.rng;
    var x = o.x, y = o.y;
    if (x == null || y == null) {
      var edge = Math.floor(rng() * 4);
      x = edge === 0 ? B.left + 30 : (edge === 1 ? B.right - 30 : rr(rng, B.left + 40, B.right - 40));
      y = edge === 2 ? B.top + 30 : (edge === 3 ? B.bottom - 30 : rr(rng, B.top + 40, B.bottom - 40));
    }
    this.newHazard({
      type: 'chaser', x: x, y: y, r: 13, life: 15,
      speed: o.speed || (62 + this.level * 5), warn: 0.9, phase: rng() * TAU
    });
  };

  LPGame.prototype.spawnLaser = function (o) {
    o = o || {};
    var rng = this.rng;
    var axis = o.axis || (rng() < 0.5 ? 'h' : 'v');
    var pos = o.pos != null
      ? (axis === 'h' ? B.top + (B.bottom - B.top) * o.pos : B.left + (B.right - B.left) * o.pos)
      : (axis === 'h' ? rr(rng, B.top + 40, B.bottom - 40) : rr(rng, B.left + 40, B.right - 40));
    this.newHazard({
      type: 'laser', axis: axis, pos: pos, x1: axis === 'h' ? B.left : pos, y1: axis === 'h' ? pos : B.top,
      x2: axis === 'h' ? B.right : pos, y2: axis === 'h' ? pos : B.bottom,
      thick: 7, warn: 1.2, activeDur: 0.55, life: 3.2, phase: rng() * TAU
    });
  };

  LPGame.prototype.spawnWall = function (o) {
    o = o || {};
    var rng = this.rng;
    var axis = o.axis || (rng() < 0.5 ? 'v' : 'h');
    var gapFrac = o.gap != null ? o.gap : rr(rng, 0.24, 0.76);
    var gap = Math.max(112, 190 - this.level * 8);
    var thick = 30;
    var speed = o.speed || (76 + this.level * 7);
    var h;
    if (axis === 'v') {
      var left = rng() < 0.5;
      h = { type: 'wall', axis: 'v', x: left ? B.left - thick - 4 : B.right + 4,
            gapCenter: B.top + (B.bottom - B.top) * gapFrac, gapSize: gap, thick: thick,
            vx: left ? speed : -speed, vy: 0, warn: 1.3, life: 20 };
    } else {
      var top = rng() < 0.5;
      h = { type: 'wall', axis: 'h', y: top ? B.top - thick - 4 : B.bottom + 4,
            gapCenter: B.left + (B.right - B.left) * gapFrac, gapSize: gap, thick: thick,
            vx: 0, vy: top ? speed : -speed, warn: 1.3, life: 20 };
    }
    this.newHazard(h);
  };

  LPGame.prototype.spawnBar = function (o) {
    o = o || {};
    var rng = this.rng;
    var margin = 160;
    this.newHazard({
      type: 'bar',
      x: o.x != null ? o.x : rr(rng, B.left + margin, B.right - margin),
      y: o.y != null ? o.y : rr(rng, B.top + 110, B.bottom - 110),
      len: o.len || Math.min(280, 160 + this.level * 12),
      thick: 14, angle: o.angle != null ? o.angle : rng() * TAU,
      spin: o.spin != null ? o.spin : (rng() < 0.5 ? -1 : 1) * (0.85 + this.level * 0.08),
      life: 18, warn: 1.05
    });
  };

  LPGame.prototype.spawnSplit = function (o) {
    o = o || {};
    var rng = this.rng;
    var size = o.size || 36;
    var speed = o.speed || (125 + this.level * 11);
    var h;
    if (o.edge === 'left' || o.edge === 'right') {
      var fromLeft = o.edge === 'left';
      h = { type: 'split', x: fromLeft ? -size - 4 : W + 4,
            y: o.pos != null ? o.pos * H - size / 2 : rr(rng, B.top + 30, B.bottom - 70),
            w: size, h: size, vx: fromLeft ? speed : -speed, vy: rr(rng, -25, 25), warn: 0.95 };
    } else {
      var fromTop = o.edge === 'top' || rng() < 0.5;
      h = { type: 'split', x: o.pos != null ? o.pos * W - size / 2 : rr(rng, B.left + 40, B.right - 80),
            y: fromTop ? -size - 4 : H + 4, w: size, h: size,
            vx: rr(rng, -25, 25), vy: fromTop ? speed : -speed, warn: 0.95 };
    }
    h.splitTimer = 2.8;
    this.newHazard(h);
  };

  LPGame.prototype.spawnVoid = function (o) {
    o = o || {};
    var rng = this.rng;
    var r = o.r || rr(rng, 40, 72);
    var x = o.x, y = o.y;
    if (x == null || y == null) {
      x = rr(rng, B.left + r + 20, B.right - r - 20);
      y = rr(rng, B.top + r + 20, B.bottom - r - 20);
      // Fairness: never materialize on top of the player.
      for (var tries = 0; tries < 8 && hypot(x - this.player.x, y - this.player.y) < r + 120; tries++) {
        x = rr(rng, B.left + r + 20, B.right - r - 20);
        y = rr(rng, B.top + r + 20, B.bottom - r - 20);
      }
    }
    this.newHazard({
      type: 'void', x: x, y: y, r: r, warn: 1.35, activeDur: 2.7,
      life: 5.2, phase: rng() * TAU
    });
  };

  LPGame.prototype.spawnFragments = function (parent) {
    var baseAngle = Math.atan2(parent.vy, parent.vx);
    var speed = hypot(parent.vx, parent.vy) || 160;
    for (var i = -1; i <= 1; i++) {
      if (this.hazards.length >= this.maxHazards() + 4) break;
      var a = baseAngle + i * 0.5;
      this.newHazard({
        type: 'fragment', x: parent.x + parent.w / 2, y: parent.y + parent.h / 2,
        w: 17, h: 17, vx: Math.cos(a) * speed * 1.25, vy: Math.sin(a) * speed * 1.25,
        life: 7, warn: 0.4, generation: 1
      });
    }
  };

  LPGame.prototype.spawnHarmless = function () {
    var rng = this.rng;
    var fromLeft = rng() < 0.5;
    this.harmless = {
      x: fromLeft ? B.left - 12 : B.right + 12,
      y: rr(rng, B.top + 60, B.bottom - 60),
      vx: (fromLeft ? 1 : -1) * rr(rng, 65, 105),
      vy: rr(rng, -8, 8), r: 6, life: 16, phase: 0
    };
  };

  LPGame.prototype.triggerTwist = function () {
    this.state = 'twist';
    this.twistTriggered = true;
    this.twistTimer = 5.4;
    this.player.invuln = 999;
    this.echoPixel = { x: W * 0.82, y: H * 0.28, alpha: 0, phase: 0 };
    this.store.seenTwist = true;
    this.store.challengeUnlocked = true;
    LPStore.save(this.store);
    var gained = LPStore.refreshUnlocks(this.store);
    this.reportUnlocks(gained);
    this.audio.sfx('achievement');
    this.emit('twist');
  };

  // --------------------------- hazards ---------------------------
  LPGame.prototype.wallRects = function (h) {
    var out = [];
    var gs = h.gapSize, gc = h.gapCenter, t = h.thick;
    if (h.axis === 'v') {
      out.push({ x: h.x, y: B.top, w: t, h: Math.max(0, gc - gs / 2 - B.top) });
      out.push({ x: h.x, y: gc + gs / 2, w: t, h: Math.max(0, B.bottom - (gc + gs / 2)) });
    } else {
      out.push({ x: B.left, y: h.y, w: Math.max(0, gc - gs / 2 - B.left), h: t });
      out.push({ x: gc + gs / 2, y: h.y, w: Math.max(0, B.right - (gc + gs / 2)), h: t });
    }
    return out;
  };

  LPGame.prototype.hazardDistance = function (h, x, y) {
    if (h.state !== 'active') return Infinity;
    switch (h.type) {
      case 'block': case 'split': case 'fragment':
        return distRect(x, y, h.x, h.y, h.w, h.h);
      case 'wall': {
        var rects = this.wallRects(h), best = Infinity;
        for (var i = 0; i < rects.length; i++) best = Math.min(best, distRect(x, y, rects[i].x, rects[i].y, rects[i].w, rects[i].h));
        return best;
      }
      case 'chaser': case 'void':
        return hypot(x - h.x, y - h.y) - h.r;
      case 'laser':
        return distSeg(x, y, h.x1, h.y1, h.x2, h.y2) - h.thick / 2;
      case 'bar':
        return distOBB(x, y, h.x, h.y, h.len / 2, h.thick / 2, h.angle);
    }
    return Infinity;
  };

  LPGame.prototype.collisionAt = function (x, y) {
    for (var i = 0; i < this.hazards.length; i++) {
      var h = this.hazards[i];
      if (this.hazardDistance(h, x, y) <= PLAYER_R) return h;
    }
    return null;
  };

  LPGame.prototype.checkNearMiss = function (x, y) {
    for (var i = 0; i < this.hazards.length; i++) {
      var h = this.hazards[i];
      if (h.state !== 'active') continue;
      var d = this.hazardDistance(h, x, y);
      if (d < PLAYER_R + 34) {
        if (!h.nearMissed && d > PLAYER_R && d < PLAYER_R + 17) {
          h.nearMissed = true;
          this.nearMissesRun++;
          this.bonusScore += 15;
          this.audio.sfx('near');
          this.burst(x, y, 4, '#ffffff', 60);
          this.emit('nearMiss', { total: this.nearMissesRun });
        } else if (d >= PLAYER_R + 30) {
          h.nearMissed = false;
        }
      }
    }
  };

  LPGame.prototype.updateHazards = function (dt) {
    var slow = this.player.slowTimer > 0 ? 0.35 : 1;
    var sdt = dt * slow;
    for (var i = this.hazards.length - 1; i >= 0; i--) {
      var h = this.hazards[i];
      h.age += sdt;

      if (h.state === 'warning') {
        h.warn -= sdt;
        if (h.warn <= 0) {
          h.state = 'active';
          h.activeTime = 0;
          if (this.warnSfxCd <= 0) { this.audio.sfx('warn'); this.warnSfxCd = 0.28; }
        }
        continue;
      }

      if (h.state === 'fade') {
        h.fade -= sdt;
        if (h.fade <= 0) this.hazards.splice(i, 1);
        continue;
      }

      h.activeTime += sdt;
      switch (h.type) {
        case 'block': case 'split': case 'fragment':
          h.x += h.vx * sdt; h.y += h.vy * sdt;
          if (h.x < -140 || h.x > W + 140 || h.y < -140 || h.y > H + 140) this.hazards.splice(i, 1);
          if (h.type === 'split') {
            h.splitTimer -= sdt;
            if (h.splitTimer <= 0) {
              this.spawnFragments(h);
              this.hazards.splice(i, 1);
            }
          }
          break;
        case 'chaser': {
          var dx = this.player.x - h.x, dy = this.player.y - h.y;
          var m = hypot(dx, dy) || 1;
          h.phase += sdt * 2;
          h.x += (dx / m * h.speed + Math.cos(h.phase) * 8) * sdt;
          h.y += (dy / m * h.speed + Math.sin(h.phase) * 8) * sdt;
          if (h.age > h.life) this.hazards.splice(i, 1);
          break;
        }
        case 'bar':
          h.angle += h.spin * sdt;
          if (h.age > h.life) this.hazards.splice(i, 1);
          break;
        case 'wall':
          h.x += h.vx * sdt; h.y += h.vy * sdt;
          if (h.x < -120 || h.x > W + 120 || h.y < -120 || h.y > H + 120) this.hazards.splice(i, 1);
          break;
        case 'laser':
          if (h.activeTime >= h.activeDur) { h.state = 'fade'; h.fade = h.fadeDur; }
          break;
        case 'void':
          if (h.activeTime >= h.activeDur) { h.state = 'fade'; h.fade = h.fadeDur; }
          break;
      }
      if (h.age > h.life + 4 && h.type !== 'laser' && h.type !== 'void') this.hazards.splice(i, 1);
    }
  };

  LPGame.prototype.updateHarmless = function (dt) {
    var p = this.harmless;
    if (!p) return;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.phase += dt * 4;
    p.life -= dt;
    if (hypot(p.x - this.player.x, p.y - this.player.y) < p.r + PLAYER_R + 3) {
      this.bonusScore += 150;
      this.store.rareSeen++;
      LPStore.save(this.store);
      var gained = LPStore.refreshUnlocks(this.store);
      this.reportUnlocks(gained);
      this.audio.sfx('rare');
      this.burst(p.x, p.y, 18, '#ffe9a8', 130);
      this.emit('rare');
      this.harmless = null;
      return;
    }
    if (p.life <= 0 || p.x < -40 || p.x > W + 40 || p.y < -40 || p.y > H + 40) this.harmless = null;
  };

  LPGame.prototype.updateCollectible = function (dt) {
    var c = this.collectible;
    if (!c) return;
    c.phase += dt * 3;
    c.life -= dt;
    if (hypot(c.x - this.player.x, c.y - this.player.y) < c.r + PLAYER_R + 4) {
      this.bonusScore += 300;
      this.store.collected++;
      LPStore.save(this.store);
      var gained = LPStore.refreshUnlocks(this.store);
      this.reportUnlocks(gained);
      this.audio.sfx('collect');
      this.burst(c.x, c.y, 26, '#ffe9a8', 170);
      this.emit('collectible');
      this.collectible = null;
      this.collectedThisRun = true;
      return;
    }
    if (c.life <= 0) this.collectible = null;
  };

  LPGame.prototype.checkSecrets = function (dt) {
    var p = this.player;
    var moving = hypot(this.input.x, this.input.y) > 0.02 || p.dashTimer > 0;
    if (!moving && !this.store.idleUnlocked) {
      this.idleTime += dt;
      if (this.idleTime >= 60) {
        this.store.idleUnlocked = true;
        LPStore.save(this.store);
        var gained = LPStore.refreshUnlocks(this.store);
        this.reportUnlocks(gained);
        this.emit('secret', { name: 'PERFECT STILLNESS' });
      }
    } else if (moving) {
      this.idleTime = 0;
    }

    var pad = 72;
    var zones = [
      p.x < B.left + pad && p.y < B.top + pad,
      p.x > B.right - pad && p.y < B.top + pad,
      p.x > B.right - pad && p.y > B.bottom - pad,
      p.x < B.left + pad && p.y > B.bottom - pad
    ];
    for (var i = 0; i < 4; i++) {
      if (zones[i] && !this.cornerFlags[i]) {
        this.cornerFlags[i] = true;
        this.audio.sfx('corner');
        this.emit('corner', { count: this.cornerFlags.filter(Boolean).length });
      }
    }
    if (this.cornerFlags.every(Boolean) && !this.collectible && !this.collectedThisRun && !this.cornersTriggered) {
      this.cornersTriggered = true;
      this.store.cornerRuns++;
      LPStore.save(this.store);
      var gain2 = LPStore.refreshUnlocks(this.store);
      this.reportUnlocks(gain2);
      this.collectible = { x: W / 2, y: H / 2 - 40, r: 11, life: 16, phase: 0 };
      this.emit('fragmentAppear');
    }

    if (this.elapsed >= 45 && this.abilitiesUsedRun === 0 && !this.store.noAbilityRun) {
      this.store.noAbilityRun = true;
      LPStore.save(this.store);
      var gain3 = LPStore.refreshUnlocks(this.store);
      this.reportUnlocks(gain3);
    }
  };

  LPGame.prototype.updateParticles = function (dt) {
    for (var i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= Math.exp(-dt * 2.5); p.vy *= Math.exp(-dt * 2.5);
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (var j = this.afterimages.length - 1; j >= 0; j--) {
      this.afterimages[j].a -= dt * 2.2;
      if (this.afterimages[j].a <= 0) this.afterimages.splice(j, 1);
    }
  };

  LPGame.prototype.burst = function (x, y, n, color, speed) {
    for (var i = 0; i < n; i++) {
      var a = this.fxRng() * TAU;
      var v = speed * (0.25 + this.fxRng() * 0.75);
      var life = 0.3 + this.fxRng() * 0.45;
      this.particles.push({
        x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: life, max: life, size: 1.5 + this.fxRng() * 3, color: color
      });
    }
    if (this.particles.length > 320) this.particles.splice(0, this.particles.length - 320);
  };

  LPGame.prototype.skin = function () {
    return LPStore.find(LPStore.SKINS, this.store.skin) || LPStore.SKINS[0];
  };

  // --------------------------- rendering ---------------------------
  LPGame.prototype.render = function (dt) {
    var ctx = this.ctx;
    var dpr = this.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var theme = THEMES[this.arena || 'void'];
    ctx.save();
    if (this.shake > 0) ctx.translate((this.fxRng() - 0.5) * this.shake, (this.fxRng() - 0.5) * this.shake);
    this.drawBackground(theme);
    this.drawArena(theme);
    if (this.state !== 'idle') {
      this.drawHarmless();
      this.drawCollectible();
      this.drawHazards(theme);
      this.drawAfterimages();
      this.drawPlayer(theme);
      this.drawEchoPixel();
      this.drawParticles();
    }
    ctx.restore();
    this.drawOverlays();
  };

  LPGame.prototype.drawBackground = function (theme) {
    var ctx = this.ctx, t = this.time;
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, H);

    var glow = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, 560);
    glow.addColorStop(0, this.hexA(theme.accent, 0.055));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    if (this.arena === 'void' || this.arena === 'echo') {
      for (var i = 0; i < this.stars.length; i++) {
        var s = this.stars[i];
        ctx.globalAlpha = 0.18 + 0.34 * (0.5 + 0.5 * Math.sin(t * 1.4 + s.p));
        ctx.fillStyle = theme.dust;
        ctx.fillRect(s.x, s.y, s.r, s.r);
      }
      ctx.globalAlpha = 1;
    }
    if (this.arena === 'grid') {
      ctx.strokeStyle = this.hexA(theme.accent, 0.13);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var x = 0; x <= W; x += 40) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
      for (var y = 0; y <= H; y += 40) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
      ctx.stroke();
      for (var gx = 0; gx < W; gx += 160) {
        for (var gy = 0; gy < H; gy += 160) {
          ctx.globalAlpha = 0.25 + 0.3 * Math.sin(t * 2 + gx * 0.01 + gy * 0.01);
          ctx.fillStyle = theme.second;
          ctx.fillRect(gx - 2, gy - 2, 4, 4);
        }
      }
      ctx.globalAlpha = 1;
    }
    if (this.arena === 'circuit') {
      ctx.lineWidth = 1;
      for (var c = 0; c < this.traces.length; c++) {
        var tr = this.traces[c];
        ctx.strokeStyle = this.hexA(c % 2 ? theme.second : theme.accent, 0.14 + 0.08 * Math.sin(t + tr.p));
        ctx.strokeRect(tr.x, tr.y, tr.w, tr.h * 0.28);
        ctx.beginPath();
        ctx.moveTo(tr.x + tr.w, tr.y + tr.h * 0.14);
        ctx.lineTo(tr.x + tr.w + 26, tr.y + tr.h * 0.14);
        ctx.stroke();
        ctx.fillStyle = theme.accent;
        ctx.globalAlpha = 0.3 + 0.4 * Math.sin(t * 3 + tr.p);
        ctx.fillRect(tr.x + tr.w + 24, tr.y + tr.h * 0.14 - 2, 5, 5);
        ctx.globalAlpha = 1;
      }
    }
    if (this.arena === 'storm') {
      ctx.strokeStyle = this.hexA(theme.dust, 0.22);
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var r = 0; r < this.rain.length; r++) {
        var dr = this.rain[r];
        var ry = (dr.y + t * 190 * dr.s) % (H + 80) - 40;
        var rx = (dr.x - t * 34 * dr.s + W + 200) % (W + 200) - 100;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - dr.len * 0.2, ry + dr.len);
      }
      ctx.stroke();
    }
    if (this.arena === 'corrupted') {
      ctx.fillStyle = 'rgba(255,40,70,0.05)';
      for (var sy = 0; sy < H; sy += 4) ctx.fillRect(0, sy, W, 1);
      for (var b = 0; b < 6; b++) {
        var seed = Math.sin(Math.floor(t * 9) * 12.9898 + b * 78.233) * 43758.5453;
        var frac = seed - Math.floor(seed);
        if (frac > 0.72) {
          ctx.fillStyle = this.hexA(b % 2 ? theme.second : theme.accent, 0.1);
          ctx.fillRect((frac * 1000) % W, (b * 113) % H, 40 + frac * 160, 3 + b);
        }
      }
    }
    if (this.arena === 'echo') {
      ctx.strokeStyle = this.hexA(theme.accent, 0.1);
      ctx.lineWidth = 1;
      for (var ring = 1; ring <= 5; ring++) {
        var rad = (ring * 90 + t * 14) % 520;
        ctx.globalAlpha = 0.12 * (1 - rad / 520);
        ctx.beginPath();
        ctx.arc(W / 2, H / 2, rad, 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  };

  LPGame.prototype.drawArena = function (theme) {
    var ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = this.hexA(theme.edge, 0.55);
    ctx.lineWidth = 2;
    ctx.shadowColor = theme.edge;
    ctx.shadowBlur = 12;
    ctx.strokeRect(B.left, B.top, B.right - B.left, B.bottom - B.top);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = this.hexA(theme.edge, 0.18);
    ctx.lineWidth = 1;
    ctx.strokeRect(B.left + 7, B.top + 7, B.right - B.left - 14, B.bottom - B.top - 14);
    var L = 20;
    ctx.strokeStyle = this.hexA(theme.edge, 0.9);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(B.left, B.top + L); ctx.lineTo(B.left, B.top); ctx.lineTo(B.left + L, B.top);
    ctx.moveTo(B.right - L, B.top); ctx.lineTo(B.right, B.top); ctx.lineTo(B.right, B.top + L);
    ctx.moveTo(B.right, B.bottom - L); ctx.lineTo(B.right, B.bottom); ctx.lineTo(B.right - L, B.bottom);
    ctx.moveTo(B.left + L, B.bottom); ctx.lineTo(B.left, B.bottom); ctx.lineTo(B.left, B.bottom - L);
    ctx.stroke();
    ctx.restore();
  };

  LPGame.prototype.hexA = function (hex, a) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  };

  LPGame.prototype.drawWarnBox = function (x, y, w, h, color, warn) {
    var ctx = this.ctx;
    var pulse = 0.32 + 0.5 * Math.pow(Math.sin(this.time * 13 + x * 0.02), 2);
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = -this.time * 34;
    ctx.strokeRect(x, y, w, h);
    ctx.setLineDash([]);
    ctx.globalAlpha = pulse * 0.24;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  };

  LPGame.prototype.drawSolidBox = function (x, y, w, h, color) {
    var ctx = this.ctx;
    var arena = this.arena || 'void';
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = arena === 'grid' ? 18 : 14;
    if (arena === 'corrupted') {
      ctx.fillStyle = 'rgba(255,40,80,0.45)';
      ctx.fillRect(x - 2, y + 1, w, h);
    }
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(x + 2, y + 2, Math.max(0, w - 4), Math.min(3, h / 3));
    if (arena === 'grid' && w > 10 && h > 10) {
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 2.5, y + 2.5, w - 5, h - 5);
    } else if (arena === 'circuit' && w > 12 && h > 12) {
      ctx.fillStyle = 'rgba(10,14,10,0.65)';
      ctx.fillRect(x + 3, y + h - 5, 3, 3);
      ctx.fillRect(x + w - 6, y + 3, 3, 3);
    } else if (arena === 'storm' && h > 8) {
      ctx.fillStyle = 'rgba(8,14,32,0.35)';
      for (var sy = y + 4; sy < y + h - 2; sy += 6) ctx.fillRect(x, sy, w, 1);
    } else if (arena === 'echo' && w > 10 && h > 10) {
      ctx.strokeStyle = 'rgba(255,95,176,0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 1.5, y - 1.5, w + 3, h + 3);
    }
    ctx.restore();
  };

  LPGame.prototype.drawHazards = function (theme) {
    var ctx = this.ctx;
    for (var i = 0; i < this.hazards.length; i++) {
      var h = this.hazards[i];
      var color = TYPE_COLORS[h.type] || theme.accent;
      var warning = h.state === 'warning';
      var alpha = h.state === 'fade' ? clamp(h.fade / h.fadeDur, 0, 1) : 1;
      ctx.save();
      ctx.globalAlpha = alpha;

      switch (h.type) {
        case 'block': case 'split': case 'fragment':
          if (warning) this.drawWarnBox(h.x, h.y, h.w, h.h, color);
          else {
            this.drawSolidBox(h.x, h.y, h.w, h.h, color);
            if (h.type === 'split') {
              ctx.strokeStyle = 'rgba(4,12,10,0.75)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(h.x + h.w * 0.25, h.y + 3);
              ctx.lineTo(h.x + h.w * 0.5, h.y + h.h * 0.5);
              ctx.lineTo(h.x + h.w * 0.32, h.y + h.h - 3);
              ctx.stroke();
            }
          }
          break;
        case 'wall': {
          var rects = this.wallRects(h);
          for (var r = 0; r < rects.length; r++) {
            if (warning) this.drawWarnBox(rects[r].x, rects[r].y, rects[r].w, rects[r].h, color);
            else this.drawSolidBox(rects[r].x, rects[r].y, rects[r].w, rects[r].h, color);
          }
          if (!warning) {
            ctx.strokeStyle = 'rgba(255,255,255,0.4)';
            ctx.lineWidth = 2;
            ctx.setLineDash([10, 12]);
            ctx.lineDashOffset = -this.time * 40;
            if (h.axis === 'v') {
              ctx.beginPath(); ctx.moveTo(h.x + 8, h.gapCenter - h.gapSize / 2); ctx.lineTo(h.x + 8, h.gapCenter + h.gapSize / 2); ctx.stroke();
            } else {
              ctx.beginPath(); ctx.moveTo(h.gapCenter - h.gapSize / 2, h.y + 8); ctx.lineTo(h.gapCenter + h.gapSize / 2, h.y + 8); ctx.stroke();
            }
            ctx.setLineDash([]);
          }
          break;
        }
        case 'bar':
          ctx.translate(h.x, h.y);
          ctx.rotate(h.angle);
          if (warning) this.drawWarnBox(-h.len / 2, -h.thick / 2, h.len, h.thick, color);
          else this.drawSolidBox(-h.len / 2, -h.thick / 2, h.len, h.thick, color);
          break;
        case 'chaser': {
          var pulse = warning ? 0.4 + 0.5 * Math.sin(this.time * 15) : 1;
          ctx.translate(h.x, h.y);
          ctx.rotate(this.time * (warning ? 1 : 2.4));
          ctx.globalAlpha = alpha * Math.max(0.25, pulse);
          ctx.strokeStyle = color;
          ctx.fillStyle = warning ? 'rgba(255,95,176,0.12)' : color;
          ctx.lineWidth = 2;
          ctx.shadowColor = color;
          ctx.shadowBlur = warning ? 6 : 16;
          ctx.beginPath();
          ctx.moveTo(0, -h.r); ctx.lineTo(h.r, 0); ctx.lineTo(0, h.r); ctx.lineTo(-h.r, 0); ctx.closePath();
          ctx.fill(); ctx.stroke();
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#100612';
          ctx.fillRect(-3, -3, 6, 6);
          break;
        }
        case 'laser': {
          var lp = warning ? 0.3 + 0.6 * Math.pow(Math.sin(this.time * 16), 2) : 1;
          ctx.globalAlpha = alpha * lp;
          ctx.strokeStyle = color;
          ctx.lineWidth = warning ? 2 : h.thick;
          ctx.shadowColor = color;
          ctx.shadowBlur = warning ? 4 : 22;
          if (warning) ctx.setLineDash([6, 8]);
          ctx.beginPath(); ctx.moveTo(h.x1, h.y1); ctx.lineTo(h.x2, h.y2); ctx.stroke();
          ctx.setLineDash([]);
          if (!warning) {
            ctx.strokeStyle = 'rgba(255,255,255,0.95)';
            ctx.lineWidth = 2;
            ctx.shadowBlur = 0;
            ctx.beginPath(); ctx.moveTo(h.x1, h.y1); ctx.lineTo(h.x2, h.y2); ctx.stroke();
          }
          break;
        }
        case 'void': {
          ctx.translate(h.x, h.y);
          ctx.rotate(this.time * 0.4 + h.phase);
          if (warning) {
            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.globalAlpha = alpha * (0.3 + 0.5 * Math.sin(this.time * 12));
            ctx.setLineDash([8, 7]);
            ctx.beginPath(); ctx.arc(0, 0, h.r * (0.85 + 0.12 * Math.sin(this.time * 8)), 0, TAU); ctx.stroke();
            ctx.setLineDash([]);
          } else {
            ctx.fillStyle = 'rgba(30,6,50,0.85)';
            ctx.shadowColor = color;
            ctx.shadowBlur = 18;
            ctx.beginPath(); ctx.arc(0, 0, h.r, 0, TAU); ctx.fill();
            ctx.shadowBlur = 0;
            ctx.strokeStyle = color;
            ctx.lineWidth = 3;
            for (var a = 0; a < 3; a++) {
              ctx.beginPath();
              ctx.arc(0, 0, h.r * (0.4 + a * 0.25), a * 1.7, a * 1.7 + 2.1);
              ctx.stroke();
            }
          }
          break;
        }
      }
      ctx.restore();
    }
  };

  LPGame.prototype.drawHarmless = function () {
    var p = this.harmless;
    if (!p) return;
    var ctx = this.ctx;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#ffe9a8';
    ctx.shadowColor = '#ffe9a8';
    ctx.shadowBlur = 14 + Math.sin(p.phase) * 5;
    var s = 5 + Math.sin(p.phase * 1.3) * 1.2;
    ctx.fillRect(-s, -s, s * 2, s * 2);
    ctx.restore();
  };

  LPGame.prototype.drawCollectible = function () {
    var c = this.collectible;
    if (!c) return;
    var ctx = this.ctx;
    ctx.save();
    ctx.translate(c.x, c.y + Math.sin(c.phase) * 5);
    ctx.rotate(c.phase * 0.6);
    ctx.shadowColor = '#ffe9a8';
    ctx.shadowBlur = 22;
    ctx.strokeStyle = '#fff2c4';
    ctx.fillStyle = 'rgba(255,225,150,0.55)';
    ctx.lineWidth = 2;
    var s = 10 + Math.sin(c.phase * 2) * 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -s); ctx.lineTo(s, 0); ctx.lineTo(0, s); ctx.lineTo(-s, 0); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  };

  LPGame.prototype.drawAfterimages = function () {
    var ctx = this.ctx;
    for (var i = 0; i < this.afterimages.length; i++) {
      var a = this.afterimages[i];
      ctx.save();
      ctx.globalAlpha = a.a * 0.6;
      ctx.translate(a.x, a.y);
      ctx.rotate(a.rot);
      ctx.fillStyle = this.skin().color;
      ctx.fillRect(-8 * a.sx, -8 * a.sy, 16 * a.sx, 16 * a.sy);
      ctx.restore();
    }
  };

  LPGame.prototype.drawPlayer = function (theme) {
    var p = this.player;
    if (!p) return;
    var ctx = this.ctx;
    var skin = this.skin();
    var respawnScale = p.state === 'respawn' ? clamp(p.anim / 0.8, 0, 1) : 1;
    respawnScale = 1 - Math.pow(1 - respawnScale, 3);
    if (p.state === 'dead') {
      var k = clamp(1 - p.anim / 0.5, 0, 1);
      ctx.save();
      ctx.globalAlpha = k;
      ctx.translate(p.x, p.y);
      ctx.scale(k, k);
      ctx.fillStyle = skin.glow;
      ctx.shadowColor = skin.glow;
      ctx.shadowBlur = 20;
      ctx.fillRect(-8, -8, 16, 16);
      ctx.restore();
      return;
    }
    var speed = hypot(p.vx, p.vy);
    var stretch = p.dashTimer > 0 ? 1.5 : 1 + Math.min(0.22, speed / 1400);
    var squash = 1 / stretch;
    var bob = speed < 12 ? Math.sin(this.time * 3.2) * 1.4 : 0;
    var blink = p.blink < 0 ? 0.18 : 1;

    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.rotate(p.dashTimer > 0 ? Math.atan2(p.dashDirY, p.dashDirX) : 0);
    ctx.scale(stretch * respawnScale, squash * respawnScale);

    // Invulnerability flicker (but keep the shield state clearly visible).
    if (p.invuln > 0 && p.shieldTimer <= 0) ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(this.time * 22));

    ctx.fillStyle = p.flash > 0 ? '#ffffff' : skin.color;
    ctx.shadowColor = p.flash > 0 ? '#ffffff' : skin.glow;
    ctx.shadowBlur = 16 + (p.dashTimer > 0 ? 14 : 0);
    ctx.fillRect(-8, -8, 16, 16 * blink);
    ctx.shadowBlur = 0;

    // Tiny personality: eyes that look where you are going.
    if (blink > 0.5) {
      var ex = clamp(p.dirX, -1, 1) * 1.6;
      var ey = clamp(p.dirY, -1, 1) * 1.4;
      ctx.fillStyle = 'rgba(4,8,16,0.82)';
      ctx.fillRect(-4 + ex, -3 + ey, 2.4, 2.8);
      ctx.fillRect(1.6 + ex, -3 + ey, 2.4, 2.8);
    }
    ctx.restore();

    if (p.shieldTimer > 0) {
      ctx.save();
      ctx.translate(p.x, p.y);
      var sa = 0.55 + 0.3 * Math.sin(this.time * 6);
      ctx.globalAlpha = sa;
      ctx.strokeStyle = '#b8ffef';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#b8ffef';
      ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.arc(0, 0, 17 + Math.sin(this.time * 5) * 1.5, 0, TAU); ctx.stroke();
      ctx.rotate(this.time * 2.2);
      ctx.setLineDash([8, 14]);
      ctx.beginPath(); ctx.arc(0, 0, 22, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  };

  LPGame.prototype.drawEchoPixel = function () {
    var e = this.echoPixel;
    if (!e || e.alpha <= 0) return;
    var ctx = this.ctx;
    ctx.save();
    ctx.translate(e.x, e.y + Math.sin(e.phase * 2) * 4);
    ctx.globalAlpha = e.alpha;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#ff5fb0';
    ctx.shadowBlur = 28;
    ctx.fillRect(-7, -7, 14, 14);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,95,176,0.8)';
    ctx.lineWidth = 1;
    ctx.strokeRect(-13, -13, 26, 26);
    ctx.restore();
  };

  LPGame.prototype.drawParticles = function () {
    var ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.restore();
  };

  LPGame.prototype.drawOverlays = function () {
    var ctx = this.ctx;
    if (this.player && this.player.slowTimer > 0) {
      ctx.fillStyle = 'rgba(90,150,255,0.07)';
      ctx.fillRect(0, 0, W, H);
    }
    if (this.flash > 0) {
      ctx.fillStyle = 'rgba(' + this.flashColor + ',' + clamp(this.flash, 0, 0.55) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    var vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, H * 0.82);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  };

  LPGame.prototype.hudData = function () {
    var o = {
      score: this.score || 0,
      time: this.elapsed || 0,
      best: this.store.bestScore || 0,
      stage: STAGES[Math.max(0, this.stageIndex)].name,
      mode: this.mode || 'survival',
      seed: this.seedText || '',
      shield: this.player ? this.player.shieldTimer > 0 : false,
      slow: this.player ? this.player.slowTimer > 0 : false,
      hazards: this.hazards.length,
      abilities: {}
    };
    for (var i = 0; i < ABILITY_DEFS.length; i++) {
      var d = ABILITY_DEFS[i], a = this.abilities[d.id];
      o.abilities[d.id] = {
        unlocked: a.unlocked, charges: a.charges, max: d.max,
        progress: a.charges >= d.max ? 1 : clamp(a.timer / d.recharge, 0, 1),
        cooldown: d.recharge
      };
    }
    return o;
  };

  LPGame.ABILITY_DEFS = ABILITY_DEFS;
  LPGame.STAGES = STAGES;
  LPGame.W = W;
  LPGame.H = H;
  global.LPGame = LPGame;
})(window);
