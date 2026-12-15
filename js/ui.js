/* ============================================================
   LAST PIXEL — interface, input and screen flow
   ============================================================ */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  var store = LPStore.load();
  LPStore.refreshUnlocks(store);
  LPStore.save(store);

  var audio = new LPAudio();
  audio.setMuted(store.muted);

  var stage = $('stage');
  var hud = $('hud');
  var touch = $('touch');
  var banner = $('banner');
  var story = $('storyOverlay');
  var toastWrap = $('toastWrap');
  var abilityBar = $('abilityBar');

  var currentScreen = 'title';
  var pendingMode = 'survival';
  var lastRun = null;
  var bannerTimer = 0;
  var storyTimer = 0;

  var THEME_VARS = {
    void: ['#6ff2ff', '#ff6aa8'], grid: ['#ff5fb0', '#7188ff'],
    circuit: ['#ffcc66', '#69ff9e'], storm: ['#9db4ff', '#c46bff'],
    corrupted: ['#ff4d5e', '#ff9d4d'], echo: ['#b8ffef', '#ff5fb0']
  };

  var game = new LPGame({
    canvas: $('game'),
    store: store,
    audio: audio,
    hooks: {
      onState: handleState,
      onEvent: handleEvent,
      onHud: updateHud
    }
  });

  // -------------------------------------------------- screens
  var SCREENS = ['title', 'modes', 'arenas', 'how', 'stats', 'achievements', 'cosmetics', 'pause', 'gameover', 'victory'];

  function showScreen(name) {
    SCREENS.forEach(function (id) {
      var node = $('screen-' + id);
      if (node) node.classList.toggle('active', id === name);
    });
    currentScreen = name || null;
    var playing = !name;
    hud.classList.toggle('hidden', !playing);
    touch.classList.toggle('hidden', !(playing && isTouch));
    if (!playing) hideBanner();
    if (name === 'stats') renderStats();
    if (name === 'achievements') renderAchievements();
    if (name === 'cosmetics') renderCosmetics();
    if (name === 'arenas') renderArenas();
    if (name === 'modes') renderModes();
    if (name === 'title') renderTitle();
  }

  function applyTheme(arena) {
    var vars = THEME_VARS[arena] || THEME_VARS.void;
    stage.style.setProperty('--accent', vars[0]);
    stage.style.setProperty('--accent2', vars[1]);
  }

  function handleState(state, data) {
    if (state === 'playing') {
      showScreen(null);
      applyTheme(data.arena || game.arena);
    } else if (state === 'paused') {
      $('pauseInfo').innerHTML =
        'TIME <b>' + data.elapsed.toFixed(1) + 's</b> &nbsp;//&nbsp; SCORE <b>' + data.score + '</b><br>' +
        'MODE <b>' + modeName(game.mode) + '</b> &nbsp;//&nbsp; SEED <b>' + esc(game.seedText || '-') + '</b>';
      showScreen('pause');
    } else if (state === 'gameover') {
      renderResult('gameover', data);
      showScreen('gameover');
    } else if (state === 'victory') {
      renderResult('victory', data);
      showScreen('victory');
    } else if (state === 'idle') {
      applyTheme('void');
      showScreen('title');
    }
  }

  function modeName(m) {
    return m === 'challenge' ? 'HIDDEN CHALLENGE' : (m === 'timeattack' ? 'TIME ATTACK' : 'SURVIVAL');
  }

  function handleEvent(e) {
    switch (e.type) {
      case 'stage':
        showBanner(e.name, e.text);
        break;
      case 'abilityUnlock':
        toast('ABILITY ONLINE // ' + e.label + ' [' + e.key + ']', 'gold');
        audio.sfx('achievement');
        break;
      case 'achievement':
        toast('ACHIEVEMENT // ' + e.name, 'gold');
        audio.sfx('achievement');
        break;
      case 'arenaUnlock':
        var ar = LPStore.find(LPStore.ARENAS, e.id);
        toast('ARENA UNLOCKED // ' + (ar ? ar.name : e.id), 'gold');
        break;
      case 'record':
        toast('NEW RECORD // ' + e.score, 'gold');
        break;
      case 'twist':
        showStory('SIGNAL DETECTED', 'YOU ARE NOT THE LAST PIXEL.', 'A second light flickers at the edge of the void.');
        break;
      case 'twistEnd':
        hideStory();
        toast('HIDDEN CHALLENGE UNLOCKED', 'gold');
        break;
      case 'nearMiss':
        if (e.total === 10 || e.total === 25 || e.total === 50) toast('NEAR MISSES // ' + e.total);
        break;
      case 'shieldBreak':
        toast('SHIELD ABSORBED THE HIT', '');
        break;
      case 'corner':
        if (e.count < 4) toast('CORNER ' + e.count + ' / 4');
        break;
      case 'fragmentAppear':
        toast('A FRAGMENT APPEARS', 'gold');
        break;
      case 'collectible':
        toast('FRAGMENT COLLECTED // +300', 'gold');
        break;
      case 'rare':
        toast('A HARMLESS PIXEL // +150', 'gold');
        break;
      case 'secret':
        toast('SECRET // ' + e.name, 'gold');
        break;
    }
  }

  // -------------------------------------------------- overlays
  function showBanner(title, text) {
    $('bannerTitle').textContent = title || '';
    $('bannerText').textContent = text || '';
    banner.classList.remove('hidden');
    banner.style.animation = 'none';
    void banner.offsetWidth;
    banner.style.animation = '';
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(hideBanner, 2700);
  }
  function hideBanner() { banner.classList.add('hidden'); }

  function toast(text, kind) {
    var n = el('div', 'toast' + (kind ? ' ' + kind : ''), esc(text));
    toastWrap.appendChild(n);
    while (toastWrap.children.length > 4) toastWrap.removeChild(toastWrap.firstChild);
    setTimeout(function () { n.classList.add('out'); }, 2600);
    setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 3100);
  }

  function showStory(kicker, text, sub) {
    $('storyKicker').textContent = kicker;
    $('storyText').textContent = text;
    $('storySub').textContent = sub;
    story.classList.remove('hidden');
    clearTimeout(storyTimer);
    storyTimer = setTimeout(hideStory, 5500);
  }
  function hideStory() { story.classList.add('hidden'); }

  // -------------------------------------------------- HUD
  var abilityEls = {};

  function buildAbilityBar() {
    abilityBar.innerHTML = '';
    LPGame.ABILITY_DEFS.forEach(function (d) {
      var btn = el('button', 'ability locked');
      btn.type = 'button';
      btn.setAttribute('data-ability', d.id);
      btn.setAttribute('aria-label', d.label);
      var pips = '';
      for (var i = 0; i < d.max; i++) pips += '<span class="pip"></span>';
      btn.innerHTML =
        '<div class="cool"></div>' +
        '<div class="ability-inner">' +
          '<div class="ability-key">' + d.key + '</div>' +
          '<div class="ability-glyph">' + d.glyph + '</div>' +
          '<div class="ability-pips">' + pips + '</div>' +
          '<div class="ability-name">' + d.label + '</div>' +
        '</div>';
      btn.addEventListener('pointerdown', function (ev) {
        ev.preventDefault();
        btn._lastPd = Date.now();
        audio.ensure();
        game.triggerAbility(d.id);
      });
      btn.addEventListener('click', function (ev) {
        if (btn._lastPd && Date.now() - btn._lastPd < 450) return;
        ev.preventDefault();
        audio.ensure();
        game.triggerAbility(d.id);
      });
      abilityBar.appendChild(btn);
      abilityEls[d.id] = btn;
    });
  }

  var hudCache = {};
  function setText(id, value) {
    if (hudCache[id] !== value) { hudCache[id] = value; $(id).textContent = value; }
  }

  function updateHud(o) {
    setText('hudScore', String(o.score));
    setText('hudTime', o.time.toFixed(1) + 's');
    setText('hudBest', String(o.best));
    setText('hudStage', o.stage);
    setText('hudMode', modeName(o.mode));

    LPGame.ABILITY_DEFS.forEach(function (d) {
      var btn = abilityEls[d.id];
      if (!btn) return;
      var a = o.abilities[d.id];
      btn.classList.toggle('locked', !a.unlocked);
      btn.classList.toggle('ready', a.unlocked && a.charges > 0);
      btn.classList.toggle('active',
        (d.id === 'shield' && o.shield) || (d.id === 'slow' && o.slow) ||
        (d.id === 'dash' && game.player && game.player.dashTimer > 0));
      var cool = btn.querySelector('.cool');
      cool.style.height = a.unlocked && a.charges < a.max ? ((1 - a.progress) * 100).toFixed(1) + '%' : '0%';
      var pips = btn.querySelectorAll('.pip');
      for (var i = 0; i < pips.length; i++) pips[i].classList.toggle('on', i < a.charges);
    });
  }

  // -------------------------------------------------- dynamic screens
  function statCard(label, value) {
    return '<div class="stat-card"><div class="stat-label">' + label + '</div><div class="stat-value">' + value + '</div></div>';
  }
  function fmtTime(sec) {
    sec = Math.floor(sec || 0);
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  var SVG_FS_ENTER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true"><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/></svg>';
  var SVG_FS_EXIT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true"><path d="M3 8h5V3M21 8h-5V3M3 16h5v5M21 16h-5v5"/></svg>';

  function getFullscreenElement() {
    return document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement ||
      null;
  }

  function updateFullscreenUI() {
    var active = !!getFullscreenElement();
    var icon = active ? SVG_FS_EXIT : SVG_FS_ENTER;
    var hudBtn = $('hudFullscreen');
    if (hudBtn) {
      hudBtn.innerHTML = icon;
      hudBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
      hudBtn.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen');
      hudBtn.setAttribute('title', active ? 'Exit Fullscreen' : 'Enter Fullscreen');
      hudBtn.classList.toggle('is-fs', active);
    }
    var titleBtn = $('titleFullscreen');
    if (titleBtn) {
      var glyph = titleBtn.querySelector('.fs-glyph');
      if (glyph) glyph.innerHTML = icon;
      titleBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
      titleBtn.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen');
      titleBtn.classList.toggle('is-fs', active);
    }
    var fsLabel = $('fullscreenLabel');
    if (fsLabel) fsLabel.textContent = active ? 'EXIT FULLSCREEN' : 'FULLSCREEN';
    var pauseFsLabel = $('pauseFullscreenLabel');
    if (pauseFsLabel) {
      pauseFsLabel.textContent = 'FULLSCREEN: ' + (active ? 'ON' : 'OFF');
      var pauseBtn = pauseFsLabel.closest('button');
      if (pauseBtn) pauseBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    document.body.classList.toggle('is-fullscreen', active);
  }

  function toggleFullscreen() {
    var active = !!getFullscreenElement();
    try {
      if (active) {
        var exitFn = document.exitFullscreen ||
          document.webkitExitFullscreen ||
          document.mozCancelFullScreen ||
          document.msExitFullscreen;
        if (exitFn) {
          var exitRes = exitFn.call(document);
          if (exitRes && typeof exitRes.catch === 'function') {
            exitRes.catch(function () { toast('UNABLE TO EXIT FULLSCREEN', 'bad'); });
          }
        }
        return;
      }

      var target = document.documentElement;
      var reqFn = target.requestFullscreen ||
        target.webkitRequestFullscreen ||
        target.mozRequestFullScreen ||
        target.msRequestFullscreen;
      if (!reqFn) {
        target = stage;
        reqFn = target.requestFullscreen ||
          target.webkitRequestFullscreen ||
          target.mozRequestFullScreen ||
          target.msRequestFullscreen;
      }
      if (!reqFn) {
        toast('FULLSCREEN NOT SUPPORTED', 'bad');
        return;
      }
      var reqRes = reqFn.call(target);
      if (reqRes && typeof reqRes.catch === 'function') {
        reqRes.catch(function () {
          toast('FULLSCREEN BLOCKED BY BROWSER', 'bad');
        });
      }
    } catch (err) {
      toast('FULLSCREEN UNAVAILABLE', 'bad');
    }
  }

  ['fullscreenchange', 'webkitfullscreenchange', 'mozfullscreenchange', 'MSFullscreenChange'].forEach(function (evt) {
    document.addEventListener(evt, function () {
      updateFullscreenUI();
      if (game && typeof game.resizeCanvas === 'function') game.resizeCanvas();
    });
  });

  function renderTitle() {
    $('titleBest').textContent = String(store.bestScore);
    $('soundLabel').textContent = 'SOUND: ' + (store.muted ? 'OFF' : 'ON');
    $('pauseSoundLabel').textContent = 'SOUND: ' + (store.muted ? 'OFF' : 'ON');
    var hudMute = $('hudMute');
    if (hudMute) {
      hudMute.classList.toggle('muted', !!store.muted);
      hudMute.setAttribute('aria-pressed', store.muted ? 'true' : 'false');
    }
    updateFullscreenUI();
  }

  function renderModes() {
    var card = $('challengeCard');
    var unlocked = !!store.challengeUnlocked;
    card.classList.toggle('locked', !unlocked);
    card.setAttribute('aria-disabled', unlocked ? 'false' : 'true');
    if (unlocked) {
      $('challengeMeta').textContent = 'UNLOCKED // DESIGNED ARENA';
    } else {
      $('challengeMeta').textContent = 'LOCKED — SURVIVE 90s';
    }
    var seedRow = $('seedRow');
    if (seedRow) seedRow.classList.toggle('hidden', !unlocked);
    if (!$('seedInput').value && store.lastSeed) $('seedInput').value = store.lastSeed;
  }

  function renderArenas() {
    var grid = $('arenaGrid');
    grid.innerHTML = '';
    LPStore.ARENAS.forEach(function (a) {
      var unlocked = store.arenas.indexOf(a.id) >= 0;
      var hiddenName = (a.hidden && !unlocked) ? '???' : a.name;
      var hiddenDesc = (a.hidden && !unlocked) ? 'Something is hidden behind the signal.' : a.desc;
      var btn = el('button', 'arena-card' + (unlocked ? '' : ' locked'));
      btn.type = 'button';
      btn.setAttribute('aria-disabled', unlocked ? 'false' : 'true');
      btn.innerHTML =
        '<div class="arena-swatch" style="--sw1:' + a.sw1 + ';--sw2:' + a.sw2 + '"></div>' +
        '<div class="card-title">' + esc(hiddenName) + '</div>' +
        '<div class="card-desc">' + esc(hiddenDesc) + '</div>' +
        '<div class="card-meta">' + esc(unlocked ? 'UNLOCKED' : a.unlock) + '</div>';
      btn.addEventListener('click', function () {
        audio.ensure();
        if (unlocked) {
          startRun(pendingMode, a.id);
        } else {
          audio.sfx('click');
          toast('LOCKED // ' + a.unlock, 'bad');
        }
      });
      grid.appendChild(btn);
    });
  }

  function renderStats() {
    var deathEntries = Object.keys(store.deaths || {}).map(function (k) {
      return { k: k, n: store.deaths[k] };
    }).sort(function (a, b) { return b.n - a.n; }).slice(0, 3);
    var deaths = deathEntries.length
      ? deathEntries.map(function (d) { return d.k.toUpperCase() + ' ' + d.n; }).join(' · ')
      : 'NONE YET';
    var html = '';
    html += statCard('BEST SCORE', store.bestScore);
    html += statCard('BEST SURVIVAL', fmtTime(store.bestTime));
    html += statCard('TOTAL RUNS', store.totalRuns);
    html += statCard('TOTAL TIME', fmtTime(store.totalTime));
    html += statCard('NEAR MISSES', store.nearMisses);
    html += statCard('DASHES', store.dashes);
    html += statCard('FRAGMENTS', store.collected);
    html += statCard('RARE SIGHTINGS', store.rareSeen);
    html += statCard('ACHIEVEMENTS', store.achievements.length + ' / ' + LPStore.ACHIEVEMENTS.length);
    html += '<div class="stat-card" style="grid-column:1/-1"><div class="stat-label">MOST COMMON ENDINGS</div><div class="stat-value" style="font-size:1.7cqw">' + esc(deaths) + '</div></div>';
    $('statsGrid').innerHTML = html;
  }

  function renderAchievements() {
    $('achCount').textContent = store.achievements.length + ' / ' + LPStore.ACHIEVEMENTS.length;
    var list = $('achievementList');
    list.innerHTML = '';
    LPStore.ACHIEVEMENTS.forEach(function (a) {
      var got = store.achievements.indexOf(a.id) >= 0;
      list.appendChild(el('div', 'ach-card' + (got ? '' : ' locked'),
        '<div class="ach-icon">' + (got ? a.icon : '·') + '</div>' +
        '<div><div class="ach-name">' + esc(got ? a.name : 'LOCKED') + '</div>' +
        '<div class="ach-desc">' + esc(a.desc) + '</div></div>'));
    });
  }

  function renderCosmetics() {
    function fill(id, items, selected, type) {
      var list = $(id);
      list.innerHTML = '';
      items.forEach(function (item) {
        var unlocked = (type === 'skin' ? store.skins : store.trails).indexOf(item.id) >= 0;
        var btn = el('button', 'pick-card' + (unlocked ? '' : ' locked') + (selected === item.id ? ' selected' : ''));
        btn.type = 'button';
        btn.setAttribute('aria-disabled', unlocked ? 'false' : 'true');
        var icon = type === 'skin' ? '■' : '≈';
        var swatch = type === 'skin' && item.color
          ? '<span style="color:' + item.color + ';text-shadow:0 0 1cqw ' + item.glow + '">■</span>'
          : icon;
        btn.innerHTML = '<div class="ach-icon">' + swatch + '</div>' +
          '<div><div class="ach-name">' + esc(item.name) + '</div>' +
          '<div class="ach-desc">' + esc(unlocked ? (selected === item.id ? 'EQUIPPED' : 'AVAILABLE') : item.unlock) + '</div></div>';
        btn.addEventListener('click', function () {
          audio.ensure();
          audio.sfx('click');
          if (!unlocked) {
            toast('LOCKED // ' + item.unlock, 'bad');
            return;
          }
          if (type === 'skin') store.skin = item.id; else store.trail = item.id;
          LPStore.save(store);
          renderCosmetics();
        });
        list.appendChild(btn);
      });
    }
    fill('skinList', LPStore.SKINS, store.skin, 'skin');
    fill('trailList', LPStore.TRAILS, store.trail, 'trail');
  }

  function renderResult(prefix, data) {
    var victory = !!data.victory;
    var p = prefix === 'gameover' ? 'over' : 'victory';
    $(p + 'Kicker').textContent = victory ? 'SURVIVED' : 'SIGNAL LOST';
    $(p + 'Kicker').className = 'eyebrow ' + (victory ? 'ok' : 'danger');
    $(p + 'Title').textContent = victory ? (data.title || 'YOU LASTED') : 'GAME OVER';
    var causeNames = {
      block: 'a block that forgot to stop.', chaser: 'something that followed you.',
      laser: 'a laser you saw coming.', wall: 'a wall closing the distance.',
      bar: 'a rotating bar.', split: 'a fragment of something bigger.',
      fragment: 'a fragment of something bigger.', void: 'a hole in the arena.',
      unknown: 'the void.'
    };
    var causeEl = $(prefix === 'gameover' ? 'overCause' : 'victoryText');
    if (causeEl) causeEl.textContent = victory
      ? (game.mode === 'challenge'
          ? 'The other pixels were never deleted. They were hidden in the signal.'
          : 'The arena could not erase you.')
      : 'Consumed by ' + (causeNames[data.cause] || 'a hazard.');
    $(p + 'Score').textContent = String(data.score);
    var stats = data.stats || game.runStats();
    $(p + 'Stats').innerHTML = stats.map(function (s) {
      return statCard(s.label, s.value);
    }).join('');
    var rec = $(p + 'Record');
    if (rec) rec.classList.toggle('hidden', !data.record);
  }

  // -------------------------------------------------- game flow
  function startRun(mode, arena, seed) {
    audio.ensure();
    audio.sfx('click');
    var run = { mode: mode, arena: mode === 'challenge' ? 'echo' : arena, seed: seed };
    game.start(run.mode, run.arena, run.seed);
    run.seed = game.seedText;
    lastRun = run;
    hideStory();
  }

  function restart() {
    if (lastRun) startRun(lastRun.mode, lastRun.arena, lastRun.seed);
    else showScreen('modes');
  }

  function togglePause() {
    if (game.state === 'playing') game.pause();
    else if (game.state === 'paused') game.resume();
  }

  function toggleMute() {
    store.muted = !store.muted;
    audio.setMuted(store.muted);
    LPStore.save(store);
    renderTitle();
    toast('SOUND ' + (store.muted ? 'OFF' : 'ON'));
  }

  // -------------------------------------------------- actions
  function closestAttr(target, selector) {
    var elNode = target && target.nodeType !== 1 ? target.parentElement : target;
    if (!elNode) return null;
    if (elNode.closest) return elNode.closest(selector);
    var attr = selector.replace(/^\[|\]$/g, '');
    while (elNode && elNode.nodeType === 1) {
      if (elNode.hasAttribute && elNode.hasAttribute(attr)) return elNode;
      elNode = elNode.parentElement || elNode.parentNode;
    }
    return null;
  }

  function handleActionBtn(btn) {
    if (!btn || btn.disabled) return;
    var action = btn.getAttribute('data-action');
    audio.ensure();
    if (action !== 'mute') audio.sfx('click');
    switch (action) {
      case 'goto-modes': showScreen('modes'); break;
      case 'goto-arenas': pendingMode = pendingMode === 'challenge' ? 'survival' : pendingMode; showScreen('arenas'); break;
      case 'goto-how': showScreen('how'); break;
      case 'goto-stats': showScreen('stats'); break;
      case 'goto-achievements': showScreen('achievements'); break;
      case 'goto-cosmetics': showScreen('cosmetics'); break;
      case 'goto-title': showScreen('title'); break;
      case 'pause': game.pause(); break;
      case 'resume': game.resume(); break;
      case 'restart': restart(); break;
      case 'quit': game.quit(); break;
      case 'mute': toggleMute(); break;
      case 'fullscreen': toggleFullscreen(); break;
      case 'random-seed':
        $('seedInput').value = 'PX-' + Math.random().toString(36).slice(2, 10).toUpperCase();
        break;
      case 'last-seed':
        $('seedInput').value = store.lastSeed || 'LAST-PIXEL';
        break;
    }
  }

  function handleModeCard(card) {
    if (!card || card.disabled) return;
    var mode = card.getAttribute('data-mode');
    audio.ensure();
    audio.sfx('click');
    if (mode === 'challenge') {
      if (!store.challengeUnlocked) {
        toast('LOCKED // SURVIVE 90 SECONDS TO UNLOCK', 'bad');
        return;
      }
      var seed = ($('seedInput').value || 'LAST-PIXEL').trim().toUpperCase();
      startRun('challenge', 'echo', seed);
    } else {
      pendingMode = mode;
      showScreen('arenas');
    }
  }

  if (document.querySelectorAll) {
    var actionBtns = document.querySelectorAll('[data-action]');
    for (var ai = 0; ai < actionBtns.length; ai++) {
      (function (b) {
        b.addEventListener('click', function (ev) {
          ev._lpActionHandled = true;
          handleActionBtn(b);
        });
      })(actionBtns[ai]);
    }
    var modeBtns = document.querySelectorAll('[data-mode]');
    for (var mi = 0; mi < modeBtns.length; mi++) {
      (function (c) {
        c.addEventListener('click', function (ev) {
          ev._lpModeHandled = true;
          handleModeCard(c);
        });
      })(modeBtns[mi]);
    }
  }

  document.addEventListener('click', function (ev) {
    if (!ev._lpActionHandled) {
      var btn = closestAttr(ev.target, '[data-action]');
      if (btn) {
        ev._lpActionHandled = true;
        handleActionBtn(btn);
        return;
      }
    }
    if (!ev._lpModeHandled) {
      var card = closestAttr(ev.target, '[data-mode]');
      if (card) {
        ev._lpModeHandled = true;
        handleModeCard(card);
      }
    }
  });

  // -------------------------------------------------- keyboard
  var keys = { left: false, right: false, up: false, down: false };
  var joy = { x: 0, y: 0 };

  function recomputeInput() {
    var ix = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    var iy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    if (Math.abs(joy.x) > 0.02 || Math.abs(joy.y) > 0.02) {
      game.setInput(joy.x, joy.y);
    } else {
      game.setInput(ix, iy);
    }
  }

  var KEY_DIR = {
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
    KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down'
  };

  document.addEventListener('keydown', function (e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
      if (e.code === 'Escape') e.target.blur();
      return;
    }
    if (KEY_DIR[e.code] || e.code === 'Space') e.preventDefault();
    if (KEY_DIR[e.code]) { keys[KEY_DIR[e.code]] = true; recomputeInput(); return; }
    switch (e.code) {
      case 'Space': case 'ShiftLeft': case 'ShiftRight':
        audio.ensure(); game.triggerAbility('dash'); break;
      case 'KeyQ': audio.ensure(); game.triggerAbility('shield'); break;
      case 'KeyE': audio.ensure(); game.triggerAbility('slow'); break;
      case 'KeyF': audio.ensure(); game.triggerAbility('teleport'); break;
      case 'Escape': case 'KeyP': togglePause(); break;
      case 'KeyM': toggleMute(); break;
      case 'Enter':
        if (currentScreen === 'title') showScreen('modes');
        else if (currentScreen === 'gameover' || currentScreen === 'victory') restart();
        break;
    }
  });
  document.addEventListener('keyup', function (e) {
    if (KEY_DIR[e.code]) { keys[KEY_DIR[e.code]] = false; recomputeInput(); }
  });
  globalBlurReset();

  function globalBlurReset() {
    window.addEventListener('blur', function () {
      Object.keys(keys).forEach(function (k) { keys[k] = false; });
      joy.x = joy.y = 0;
      recomputeInput();
      if (game.state === 'playing') game.pause();
    });
  }

  // -------------------------------------------------- touch joystick
  var isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  var base = $('stickBase'), knob = $('stickKnob');
  var stickPointer = null;

  function moveStick(e) {
    var r = base.getBoundingClientRect();
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    var max = r.width * 0.34;
    var dx = e.clientX - cx, dy = e.clientY - cy;
    var m = Math.hypot(dx, dy);
    if (m > max) { dx = dx / m * max; dy = dy / m * max; }
    knob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
    joy.x = dx / max;
    joy.y = dy / max;
    recomputeInput();
  }
  function resetStick() {
    stickPointer = null;
    joy.x = joy.y = 0;
    knob.style.transform = 'translate(0,0)';
    recomputeInput();
  }
  base.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    audio.ensure();
    stickPointer = e.pointerId;
    base.setPointerCapture(e.pointerId);
    moveStick(e);
  });
  base.addEventListener('pointermove', function (e) {
    if (e.pointerId === stickPointer) { e.preventDefault(); moveStick(e); }
  });
  base.addEventListener('pointerup', function (e) { if (e.pointerId === stickPointer) resetStick(); });
  base.addEventListener('pointercancel', function (e) { if (e.pointerId === stickPointer) resetStick(); });

  // -------------------------------------------------- boot
  buildAbilityBar();
  applyTheme('void');
  showScreen('title');
  renderTitle();
  updateFullscreenUI();

  // Handy for debugging / automated smoke tests; harmless in normal play.
  window.LP = { game: game, store: store, audio: audio, ui: { showScreen: showScreen, toast: toast, toggleFullscreen: toggleFullscreen } };
})();
