/* ============================================================
   LAST PIXEL — persistent data + content definitions
   ============================================================ */
(function (global) {
  'use strict';

  var KEY = 'lastPixel.save.v1';

  var ACHIEVEMENTS = [
    { id: 'first_light',  icon: '■', name: 'FIRST LIGHT',     desc: 'Survive 10 seconds in any run.' },
    { id: 'stillness',    icon: '◇', name: 'PERFECT STILLNESS',desc: 'Survive 60 seconds without moving a single pixel.' },
    { id: 'corners',      icon: '⌜', name: 'ALL FOUR CORNERS',desc: 'Touch every corner of the arena in one run.' },
    { id: 'collector',    icon: '✦', name: 'FRAGMENT FOUND',  desc: 'Collect the hidden fragment that appears after visiting all corners.' },
    { id: 'close_call',   icon: '≈', name: 'TOO CLOSE',       desc: 'Score 10 near misses in a single run.' },
    { id: 'signal',       icon: '⌁', name: 'THE SIGNAL',      desc: 'Witness the twist at 90 seconds.' },
    { id: 'echo',         icon: '◎', name: 'ECHO SILENCED',   desc: 'Survive the hidden Echo Chamber challenge.' },
    { id: 'no_abilities', icon: '○', name: 'PURE INSTINCT',   desc: 'Reach 45 seconds without using an ability.' },
    { id: 'speedster',    icon: '»', name: 'BLINK',           desc: 'Dash 20 times across all runs.' },
    { id: 'rare',         icon: '☼', name: 'NOT ALONE',       desc: 'Touch the rare harmless pixel that crosses the arena.' },
    { id: 'high_score',   icon: '★', name: 'ABOVE THE NOISE', desc: 'Reach a score of 12,000.' },
    { id: 'corrupted',    icon: '▓', name: 'CORRUPTED',       desc: 'Unlock and enter the Corrupted World arena.' }
  ];

  var ARENAS = [
    {
      id: 'void', name: 'EMPTY VOID', desc: 'Just you, the dark, and the first falling blocks.',
      unlock: 'AVAILABLE FROM THE START', sw1: '#6ff2ff', sw2: '#1d5f7a'
    },
    {
      id: 'grid', name: 'NEON GRID', desc: 'A luminous lattice. The hazards learned to glow.',
      unlock: 'SURVIVE 30 SECONDS', sw1: '#ff5fb0', sw2: '#5f6bff', reqTime: 30
    },
    {
      id: 'circuit', name: 'BROKEN CIRCUIT', desc: 'Dead traces flicker under amber static.',
      unlock: 'SURVIVE 60 SECONDS', sw1: '#ffcc66', sw2: '#69ff9e', reqTime: 60
    },
    {
      id: 'storm', name: 'DIGITAL STORM', desc: 'Rain of data. The arena is losing its grip.',
      unlock: 'WITNESS THE SIGNAL', sw1: '#8aa8ff', sw2: '#c46bff', reqSignal: true
    },
    {
      id: 'corrupted', name: 'CORRUPTED WORLD', desc: 'Something is wrong with the rendering.',
      unlock: 'REACH A SCORE OF 10,000', sw1: '#ff4d5e', sw2: '#ff9d4d', reqScore: 10000
    },
    {
      id: 'echo', name: 'ECHO CHAMBER', desc: 'The hidden arena. Same seed. Same design. No excuses.',
      unlock: 'WITNESS THE SIGNAL', sw1: '#b8ffef', sw2: '#ff5fb0', reqSignal: true, hidden: true
    }
  ];

  var SKINS = [
    { id: 'classic',  name: 'CLASSIC',    color: '#6ff2ff', glow: '#6ff2ff', unlock: 'DEFAULT' },
    { id: 'ember',    name: 'EMBER',      color: '#ffb35c', glow: '#ff6a3d', unlock: 'FIRST LIGHT', reqAch: 'first_light' },
    { id: 'inverted', name: 'INVERTED',   color: '#ffffff', glow: '#ff5fb0', unlock: 'SURVIVE 60 SECONDS', reqTime: 60 },
    { id: 'prism',    name: 'PRISM',      color: '#ffffff', glow: '#9d7bff', unlock: 'ALL FOUR CORNERS', reqAch: 'corners' },
    { id: 'ghost',    name: 'GHOST',      color: '#d8fff4', glow: '#7dffb0', unlock: 'WITNESS THE SIGNAL', reqSignal: true },
    { id: 'corrupt',  name: 'CORRUPT',    color: '#ff4d5e', glow: '#ff2b6b', unlock: 'REACH A SCORE OF 12,000', reqScore: 12000 }
  ];

  var TRAILS = [
    { id: 'none',   name: 'NONE',   unlock: 'DEFAULT' },
    { id: 'spark',  name: 'SPARK',  unlock: 'SCORE 10 NEAR MISSES', reqAch: 'close_call' },
    { id: 'ember',  name: 'EMBER',  unlock: 'FIRST LIGHT', reqAch: 'first_light' },
    { id: 'static', name: 'STATIC', unlock: 'WITNESS THE SIGNAL', reqSignal: true }
  ];

  function defaults() {
    return {
      bestScore: 0,
      bestTime: 0,
      totalRuns: 0,
      totalTime: 0,
      totalDeaths: 0,
      nearMisses: 0,
      bestNearMisses: 0,
      dashes: 0,
      collected: 0,
      rareSeen: 0,
      idleUnlocked: false,
      cornerRuns: 0,
      noAbilityRun: false,
      deaths: {},
      arenas: ['void'],
      achievements: [],
      skins: ['classic'],
      trails: ['none'],
      skin: 'classic',
      trail: 'none',
      muted: false,
      seenTwist: false,
      challengeUnlocked: false,
      echoCleared: false,
      lastSeed: null
    };
  }

  function load() {
    var base = defaults();
    var raw = null;
    try { raw = global.localStorage.getItem(KEY); } catch (e) { raw = null; }
    if (!raw) return base;
    try {
      var saved = JSON.parse(raw);
      Object.keys(base).forEach(function (k) {
        if (saved[k] !== undefined && saved[k] !== null) base[k] = saved[k];
      });
      if (!Array.isArray(base.arenas) || base.arenas.indexOf('void') < 0) base.arenas = ['void'];
      if (!Array.isArray(base.achievements)) base.achievements = [];
      if (!Array.isArray(base.skins) || base.skins.indexOf('classic') < 0) base.skins = ['classic'];
      if (!Array.isArray(base.trails) || base.trails.indexOf('none') < 0) base.trails = ['none'];
      if (!base.deaths || typeof base.deaths !== 'object') base.deaths = {};
    } catch (e) { /* corrupt save: start fresh */ }
    return base;
  }

  function save(store) {
    try { global.localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* storage unavailable */ }
  }

  function has(store, list) { return store && list && list.indexOf(store) >= 0; }

  function refreshUnlocks(store) {
    var gained = [];
    function arena(id) {
      if (store.arenas.indexOf(id) < 0) { store.arenas.push(id); gained.push({ type: 'arena', id: id }); }
    }
    function ach(id) {
      if (store.achievements.indexOf(id) < 0) { store.achievements.push(id); gained.push({ type: 'achievement', id: id }); }
    }
    function skin(id) {
      if (store.skins.indexOf(id) < 0) { store.skins.push(id); gained.push({ type: 'skin', id: id }); }
    }
    function trail(id) {
      if (store.trails.indexOf(id) < 0) { store.trails.push(id); gained.push({ type: 'trail', id: id }); }
    }

    ACHIEVEMENTS.forEach(function (a) { if (store.achievements.indexOf(a.id) >= 0) ach(a.id); });

    if (store.bestTime >= 10) ach('first_light');
    if (store.idleUnlocked) ach('stillness');
    if (store.cornerRuns > 0) ach('corners');
    if (store.collected > 0) ach('collector');
    if (store.bestNearMisses >= 10) ach('close_call');
    if (store.seenTwist) ach('signal');
    if (store.echoCleared) ach('echo');
    if (store.noAbilityRun) ach('no_abilities');
    if (store.dashes >= 20) ach('speedster');
    if (store.rareSeen > 0) ach('rare');
    if (store.bestScore >= 12000) ach('high_score');

    if (store.bestTime >= 30) arena('grid');
    if (store.bestTime >= 60) arena('circuit');
    if (store.seenTwist) { arena('storm'); arena('echo'); store.challengeUnlocked = true; }
    if (store.bestScore >= 10000) arena('corrupted');

    SKINS.forEach(function (s) {
      if (s.id === 'classic') return;
      if (s.reqAch && store.achievements.indexOf(s.reqAch) >= 0) skin(s.id);
      if (s.reqTime && store.bestTime >= s.reqTime) skin(s.id);
      if (s.reqSignal && store.seenTwist) skin(s.id);
      if (s.reqScore && store.bestScore >= s.reqScore) skin(s.id);
    });
    TRAILS.forEach(function (t) {
      if (t.id === 'none') return;
      if (t.reqAch && store.achievements.indexOf(t.reqAch) >= 0) trail(t.id);
      if (t.reqSignal && store.seenTwist) trail(t.id);
    });
    if (store.achievements.indexOf('corrupted') < 0 && store.arenas.indexOf('corrupted') >= 0) ach('corrupted');

    // Keep selections valid.
    if (store.skins.indexOf(store.skin) < 0) store.skin = 'classic';
    if (store.trails.indexOf(store.trail) < 0) store.trail = 'none';

    var newAch = gained.filter(function (g) { return g.type === 'achievement'; });
    if (newAch.length) save(store);
    return gained;
  }

  global.LPStore = {
    KEY: KEY,
    ACHIEVEMENTS: ACHIEVEMENTS,
    ARENAS: ARENAS,
    SKINS: SKINS,
    TRAILS: TRAILS,
    load: load,
    save: save,
    refreshUnlocks: refreshUnlocks,
    has: has,
    find: function (list, id) {
      for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
      return null;
    }
  };
})(window);
