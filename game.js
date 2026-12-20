(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const canvas = $('gameCanvas');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  if (!ctx) {
    $('menuSubtitle').textContent = 'Не удалось создать графический контекст. Открой игру в Safari или современном браузере.';
    return;
  }

  const H = 720;
  const FLOOR = 584;
  const CEILING = 112;
  const PLAYER_SIZE = 39;
  const STEP = 1 / 120;
  const MAX_FRAME = 1 / 15;
  const PARTICLE_COUNT = 180;
  const STORAGE_KEY = 'neon-overdrive-iphone-v2';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const LEVELS = [
    {
      name: 'NEON DRIVE', bpm: 128, beatOffset: 0.557, speed: 420, length: 30000,
      hue: 0.52, theme: 'city', gravity: 2180, jump: 820,
      palette: { bg1: '#07142d', bg2: '#17245a', grid: 'rgba(77,202,255,.13)', accent: '#55efff', secondary: '#9a76ff', hazard: '#ff59c9', block: '#5156d8', player: '#39e8ff' },
      speedZones: [{ x: 0, mult: 1.00 }, { x: 8200, mult: 1.07 }, { x: 16900, mult: 1.14 }, { x: 23900, mult: 1.21 }]
    },
    {
      name: 'VOLTAGE', bpm: 142, beatOffset: 0.511, speed: 450, length: 31200,
      hue: 0.76, theme: 'reactor', gravity: 2250, jump: 835,
      palette: { bg1: '#160c2a', bg2: '#321846', grid: 'rgba(255,157,91,.13)', accent: '#ffbd61', secondary: '#bd65ff', hazard: '#ff637f', block: '#8749c9', player: '#ffd06a' },
      speedZones: [{ x: 0, mult: 1.00 }, { x: 8500, mult: 1.08 }, { x: 17000, mult: 1.17 }, { x: 24700, mult: 1.25 }]
    },
    {
      name: 'OVERDRIVE', bpm: 154, beatOffset: 1.207, speed: 480, length: 32600,
      hue: 0.91, theme: 'void', gravity: 2320, jump: 850,
      palette: { bg1: '#110a2b', bg2: '#30113b', grid: 'rgba(255,87,195,.14)', accent: '#ff62d0', secondary: '#54c8ff', hazard: '#ff527f', block: '#663fbe', player: '#ff8ce2' },
      speedZones: [{ x: 0, mult: 1.04 }, { x: 8150, mult: 1.13 }, { x: 16850, mult: 1.23 }, { x: 24200, mult: 1.32 }]
    }
  ];

  let viewW = 1280;
  let cssW = 0;
  let cssH = 0;
  let playerX = 350;
  let dpr = 1.5;
  let quality = 'auto';
  let selectedLevel = 0;
  let practice = false;
  let musicOn = true;
  let sfxOn = true;
  let gameState = 'menu'; // menu, run, pause, dead, won
  let mode = 'cube';
  let world = 0;
  let playerY = FLOOR - PLAYER_SIZE;
  let velocityY = 0;
  let grounded = true;
  let actionHeld = false;
  let elapsed = 0;
  let accumulator = 0;
  let lastFrame = 0;
  let rafId = 0;
  let levelTime = 0;
  let shake = 0;
  let beatPulse = 0;
  let currentProgress = 0;
  let lastHudProgress = -1;
  let attempt = 1;
  let checkpointWorld = 0;
  let deathTimer = 0;
  let portalsPassed = 0;
  let activeAudio = null;
  let audioContext = null;
  let toastTimer = 0;
  let fpsFrames = 0;
  let fpsElapsed = 0;
  let fpsValue = 0;
  let beatPhase = 0;
  let beatCombo = 0;
  let beatJudgement = '';
  let beatJudgementTime = 0;
  let lastBeatIndex = -1;
  let lastAudioTime = 0;
  let speedZoneIndex = 1;
  let currentSpeedMult = 1;
  let bgCache = null;
  let bgCacheLevel = -1;
  let bgCacheWidth = 0;
  let renderScale = 1;
  let lowFpsTime = 0;
  let recoveryTime = 0;
  let lastScaleChange = 0;
  let refreshProbeTime = 0;
  let minFrameDelta = 1;
  let targetHz = 60;
  let settings = { best: [0, 0, 0], completed: [false, false, false] };

  const hazards = [];
  const orbs = [];
  const pads = [];
  const portals = [];
  const stars = [];
  const particles = new Array(PARTICLE_COUNT);
  const trail = new Array(10);
  let trailCount = 0;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    particles[i] = { x: 0, y: 0, vx: 0, vy: 0, life: 0, age: 0, size: 2, color: 0 };
  }
  for (let i = 0; i < trail.length; i++) trail[i] = { x: 0, y: 0 };
  for (let i = 0; i < 96; i++) {
    const seed = i + 1;
    stars.push({ x: (seed * 173.17) % 1700, y: 34 + ((seed * 97.31) % 430), r: 0.7 + (seed % 4) * 0.35, phase: seed * 0.73 });
  }

  const particleColors = ['#5ef6ff', '#a97aff', '#ff64d4', '#d6fdff', '#ffe56b'];
  let particleCursor = 0;
  let musicElements = [$('music0'), $('music1'), $('music2')];

  function loadSettings() {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (stored && Array.isArray(stored.best)) {
        for (let i = 0; i < 3; i++) {
          settings.best[i] = Number.isFinite(stored.best[i]) ? clamp(stored.best[i], 0, 100) : 0;
          settings.completed[i] = !!(stored.completed && stored.completed[i]);
        }
      }
      if (stored) {
        musicOn = stored.music !== false;
        sfxOn = stored.sfx !== false;
        quality = stored.quality === 'boost' ? 'boost' : 'auto';
      }
    } catch (_) { /* Storage can be disabled in private browsing. */ }
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        best: settings.best, completed: settings.completed,
        music: musicOn, sfx: sfxOn, quality
      }));
    } catch (_) { /* Game remains playable without persistent storage. */ }
    updateLevelCards();
  }

  function updateLevelCards() {
    const cards = document.querySelectorAll('.level-card');
    for (let i = 0; i < cards.length; i++) {
      const span = cards[i].querySelector('.level-best span');
      if (span) span.textContent = settings.best[i] + '%';
      cards[i].classList.toggle('selected', i === selectedLevel);
    }
  }

  function toast(message) {
    const el = $('toast');
    el.textContent = message;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 1650);
  }

  function setCanvasSize() {
    const rect = canvas.getBoundingClientRect();
    const nextCssW = Math.max(1, rect.width);
    const nextCssH = Math.max(1, rect.height);
    const nextViewW = Math.max(1120, (nextCssW / nextCssH) * H);
    const logicalSizeChanged = Math.abs(nextViewW - viewW) > 1 || bgCacheLevel !== selectedLevel;
    cssW = nextCssW;
    cssH = nextCssH;
    viewW = nextViewW;
    playerX = clamp(viewW * 0.265, 300, 440);
    const maxDpr = quality === 'boost' ? 1.08 : 1.48;
    dpr = Math.min(window.devicePixelRatio || 1, maxDpr * renderScale);
    const width = Math.max(1, Math.round(cssW * dpr));
    const height = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(width / viewW, 0, 0, height / H, 0, 0);
    ctx.imageSmoothingEnabled = true;
    if (logicalSizeChanged || !bgCache) buildBackgroundCache();
  }

  function addSpike(x, count = 1, gap = 2, side = 'floor', scale = 1) {
    for (let i = 0; i < count; i++) {
      hazards.push({ type: 'spike', x: x + i * (39 + gap), w: 39, h: 43 * scale, side });
    }
  }
  function addBlock(x, h = 62, w = 48) { hazards.push({ type: 'block', x, w, h, y: null }); }
  function addWall(x, gapY, gapH = 178, w = 53) {
    const topH = Math.max(0, gapY - CEILING);
    const bottomY = gapY + gapH;
    const bottomH = Math.max(0, FLOOR - bottomY);
    if (topH > 0) hazards.push({ type: 'block', x, w, h: topH, y: CEILING });
    if (bottomH > 0) hazards.push({ type: 'block', x, w, h: bottomH, y: bottomY });
  }
  function addSaw(x, y, r = 28) { hazards.push({ type: 'saw', x, y, r, w: r * 2, h: r * 2 }); }
  function addOrb(x, y = FLOOR - 155) { orbs.push({ x, y, r: 18, used: false, pulse: Math.random() * 6 }); }
  function addPad(x) { pads.push({ x, w: 42, used: false }); }

  function buildLevel(index) {
    hazards.length = 0; orbs.length = 0; pads.length = 0; portals.length = 0;
    let shipStart = 7700;
    let endStart = 16300;

    if (index === 0) {
      // NEON DRIVE: readable opening, balanced flight section, demanding finale.
      addSpike(890);
      addSpike(1570, 2);
      addBlock(2380, 60);
      addSpike(2910, 2);
      addSpike(3590, 3);
      addSaw(4210, 528, 27);
      addOrb(4740, 432);
      addSpike(5000, 3);
      addPad(5750);
      addSpike(6050, 3);
      addBlock(6750, 73);
      addSpike(7130, 2);
      portals.push({ x: shipStart, mode: 'ship', label: 'SHIP' });

      addWall(shipStart + 650, 246, 180, 54);
      addSpike(shipStart + 1170, 1, 2, 'ceiling', 1.3);
      addWall(shipStart + 1660, 305, 174, 54);
      addSpike(shipStart + 2220, 1, 2, 'floor', 1.35);
      addWall(shipStart + 2720, 225, 185, 56);
      addSaw(shipStart + 3310, 348, 28);
      addWall(shipStart + 3830, 300, 176, 54);
      addSpike(shipStart + 4350, 1, 2, 'ceiling', 1.45);
      addWall(shipStart + 4880, 235, 175, 54);
      addSpike(shipStart + 5480, 1, 2, 'floor', 1.3);
      addWall(shipStart + 5940, 295, 180, 54);
      addSaw(shipStart + 6570, 300, 25);
      addWall(shipStart + 7050, 245, 178, 54);
      addSpike(shipStart + 7570, 1, 2, 'ceiling', 1.3);
      addWall(shipStart + 8030, 305, 173, 54);
      portals.push({ x: endStart, mode: 'cube', label: 'CUBE' });

      addSpike(endStart + 560, 2);
      addBlock(endStart + 1220, 68);
      addSpike(endStart + 1750, 3);
      addSaw(endStart + 2470, 530, 29);
      addSpike(endStart + 2990, 2);
      addPad(endStart + 3570);
      addSpike(endStart + 3850, 3);
      addBlock(endStart + 4500, 80);
      addSpike(endStart + 5050, 3);
      addOrb(endStart + 5680, 420);
      addSpike(endStart + 5940, 3);
      addSpike(endStart + 6630, 2);
      addBlock(endStart + 7200, 85);
      addSpike(endStart + 7750, 3);
      addSaw(endStart + 8410, 530, 30);
      addSpike(endStart + 8990, 2);
      addBlock(endStart + 9600, 80);
      addSpike(endStart + 10150, 3);
      addSpike(endStart + 10820, 2);
      addPad(endStart + 11360);
      addSpike(endStart + 11630, 3);
      addBlock(endStart + 12250, 90);
      addSpike(endStart + 12800, 3);
    } else if (index === 1) {
      // VOLTAGE: industrial reactor theme, denser cube rhythm and narrow ship corridors.
      shipStart = 7900; endStart = 16400;
      addSpike(820, 2);
      addBlock(1510, 58);
      addSpike(2070, 3);
      addSaw(2810, 526, 25);
      addSpike(3370, 2);
      addOrb(3920, 438);
      addSpike(4180, 3);
      addPad(4980);
      addSpike(5260, 3);
      addBlock(6060, 76);
      addSpike(6490, 2);
      addSaw(7110, 529, 27);
      addSpike(7460, 2);
      portals.push({ x: shipStart, mode: 'ship', label: 'FLIGHT' });

      addWall(shipStart + 520, 285, 176, 55);
      addWall(shipStart + 1110, 228, 182, 55);
      addSpike(shipStart + 1630, 1, 2, 'floor', 1.4);
      addSaw(shipStart + 2160, 345, 27);
      addWall(shipStart + 2670, 312, 170, 55);
      addSpike(shipStart + 3260, 1, 2, 'ceiling', 1.35);
      addWall(shipStart + 3750, 245, 180, 55);
      addWall(shipStart + 4410, 300, 174, 55);
      addSaw(shipStart + 4980, 350, 29);
      addSpike(shipStart + 5510, 1, 2, 'floor', 1.4);
      addWall(shipStart + 6020, 236, 182, 55);
      addWall(shipStart + 6680, 307, 174, 55);
      addSpike(shipStart + 7270, 1, 2, 'ceiling', 1.4);
      addWall(shipStart + 7790, 265, 178, 55);
      addWall(shipStart + 8120, 320, 168, 55);
      portals.push({ x: endStart, mode: 'cube', label: 'CORE' });

      addSpike(endStart + 480, 3);
      addBlock(endStart + 1110, 72);
      addSpike(endStart + 1610, 2);
      addSaw(endStart + 2200, 530, 29);
      addSpike(endStart + 2700, 3);
      addOrb(endStart + 3260, 426);
      addSpike(endStart + 3500, 3);
      addPad(endStart + 4160);
      addSpike(endStart + 4450, 3);
      addBlock(endStart + 5100, 84);
      addSpike(endStart + 5630, 2);
      addSaw(endStart + 6220, 530, 30);
      addSpike(endStart + 6740, 3);
      addBlock(endStart + 7380, 88);
      addSpike(endStart + 7910, 3);
      addOrb(endStart + 8520, 424);
      addSpike(endStart + 8760, 3);
      addSpike(endStart + 9450, 2);
      addBlock(endStart + 10020, 88);
      addSpike(endStart + 10560, 3);
      addPad(endStart + 11120);
      addSpike(endStart + 11410, 3);
      addBlock(endStart + 12030, 92);
      addSpike(endStart + 12550, 3);
      addSaw(endStart + 13330, 530, 30);
    } else {
      // OVERDRIVE: high-intensity pattern with alternating clusters and a long finale.
      shipStart = 7500; endStart = 16100;
      addSpike(760, 2);
      addSpike(1350, 3);
      addBlock(2050, 70);
      addSaw(2680, 530, 27);
      addSpike(3210, 3);
      addOrb(3810, 430);
      addSpike(4050, 3);
      addBlock(4740, 76);
      addSpike(5260, 3);
      addPad(5930);
      addSpike(6200, 3);
      addSaw(6860, 530, 29);
      addSpike(7130, 2);
      portals.push({ x: shipStart, mode: 'ship', label: 'HYPER' });

      addWall(shipStart + 480, 250, 178, 55);
      addSpike(shipStart + 1030, 1, 2, 'ceiling', 1.45);
      addWall(shipStart + 1530, 315, 166, 56);
      addSaw(shipStart + 2100, 335, 30);
      addWall(shipStart + 2610, 230, 178, 56);
      addSpike(shipStart + 3180, 1, 2, 'floor', 1.45);
      addWall(shipStart + 3680, 300, 170, 56);
      addWall(shipStart + 4290, 238, 178, 56);
      addSaw(shipStart + 4870, 344, 29);
      addWall(shipStart + 5400, 306, 166, 56);
      addSpike(shipStart + 5950, 1, 2, 'ceiling', 1.5);
      addWall(shipStart + 6450, 246, 174, 56);
      addWall(shipStart + 7060, 310, 168, 56);
      addSpike(shipStart + 7640, 1, 2, 'floor', 1.45);
      addWall(shipStart + 8060, 275, 172, 56);
      portals.push({ x: endStart, mode: 'cube', label: 'RUSH' });

      addSpike(endStart + 430, 3);
      addSaw(endStart + 1030, 530, 30);
      addBlock(endStart + 1540, 78);
      addSpike(endStart + 2070, 3);
      addOrb(endStart + 2660, 420);
      addSpike(endStart + 2890, 3);
      addPad(endStart + 3490);
      addSpike(endStart + 3770, 3);
      addBlock(endStart + 4380, 88);
      addSpike(endStart + 4900, 3);
      addSaw(endStart + 5520, 530, 31);
      addSpike(endStart + 6040, 3);
      addBlock(endStart + 6690, 90);
      addSpike(endStart + 7230, 3);
      addOrb(endStart + 7800, 425);
      addSpike(endStart + 8030, 3);
      addSpike(endStart + 8680, 2);
      addBlock(endStart + 9250, 90);
      addSpike(endStart + 9780, 3);
      addPad(endStart + 10380);
      addSpike(endStart + 10660, 3);
      addBlock(endStart + 11290, 94);
      addSpike(endStart + 11820, 3);
      addSaw(endStart + 12450, 530, 31);
      addSpike(endStart + 13000, 3);
      addBlock(endStart + 13600, 96);
    }

    hazards.sort((a, b) => a.x - b.x);
    orbs.sort((a, b) => a.x - b.x);
    pads.sort((a, b) => a.x - b.x);
    portals.sort((a, b) => a.x - b.x);
  }

  function startAudio() {
    stopAudio();
    if (!musicOn) return;
    const audio = musicElements[selectedLevel];
    if (!audio) return;
    activeAudio = audio;
    lastBeatIndex = -1; lastAudioTime = 0;
    audio.volume = 0.56;
    try { audio.currentTime = 0; } catch (_) { /* Ignore seek before metadata. */ }
    const result = audio.play();
    if (result && typeof result.catch === 'function') {
      result.catch(() => toast('Нажми ещё раз, чтобы включить музыку'));
    }
  }
  function stopAudio() {
    for (let i = 0; i < musicElements.length; i++) {
      const a = musicElements[i];
      if (!a.paused) a.pause();
      try { a.currentTime = 0; } catch (_) { /* Ignore. */ }
    }
    activeAudio = null;
  }
  function playSfx(kind) {
    if (!sfxOn) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioContext) audioContext = new AudioCtx();
      if (audioContext.state === 'suspended') audioContext.resume();
      const now = audioContext.currentTime;
      const osc = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const isImpact = kind === 'death';
      const isPerfect = kind === 'perfect';
      osc.type = isImpact ? 'sawtooth' : isPerfect ? 'sine' : 'triangle';
      const f1 = isImpact ? 180 : kind === 'jump' ? 540 : kind === 'orb' ? 820 : kind === 'pad' ? 660 : kind === 'win' ? 980 : kind === 'perfect' ? 880 : kind === 'speed' ? 420 : 180;
      const f2 = isImpact ? 65 : isPerfect ? 1320 : kind === 'speed' ? 840 : f1 * 1.55;
      const duration = isImpact ? .3 : isPerfect ? .19 : .14;
      osc.frequency.setValueAtTime(f1, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(35, f2), now + (isImpact ? .28 : .09));
      gain.gain.setValueAtTime(isImpact ? .075 : isPerfect ? .055 : .045, now);
      gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
      osc.connect(gain); gain.connect(audioContext.destination);
      osc.start(now); osc.stop(now + duration + .01);
      if (isPerfect) {
        const overtone = audioContext.createOscillator();
        const overtoneGain = audioContext.createGain();
        overtone.type = 'sine';
        overtone.frequency.setValueAtTime(1320, now);
        overtoneGain.gain.setValueAtTime(.018, now);
        overtoneGain.gain.exponentialRampToValueAtTime(.0001, now + .13);
        overtone.connect(overtoneGain); overtoneGain.connect(audioContext.destination);
        overtone.start(now); overtone.stop(now + .14);
      }
    } catch (_) { /* Audio is optional; never interrupt gameplay. */ }
  }

  function setState(next) {
    gameState = next;
    const running = next === 'run';
    $('screen').classList.toggle('hidden', running);
    $('hud').classList.toggle('show', running || next === 'pause' || next === 'dead');
    $('pauseBtn').style.display = running || next === 'pause' ? 'grid' : 'none';
  }

  function updateMenu() {
    $('menuEyebrow').textContent = gameState === 'won' ? 'LEVEL COMPLETED · 100%' : gameState === 'dead' ? 'ATTEMPT FAILED · ' + currentProgress + '%' : gameState === 'pause' ? 'GAME PAUSED' : 'ORIGINAL RHYTHM PLATFORMER';
    if (gameState === 'dead') {
      $('menuTitle').innerHTML = 'TRY <span>AGAIN</span>';
      $('menuSubtitle').textContent = practice && checkpointWorld > 0 ? 'Попытка завершена. Продолжи с последней контрольной точки или начни уровень заново.' : 'Столкновение! Изучи ритм препятствий и попробуй ещё раз.';
      $('playBtn').textContent = practice && checkpointWorld > 0 ? 'С ЧЕКПОИНТА ↻' : 'ПОВТОРИТЬ ↻';
    } else if (gameState === 'won') {
      $('menuTitle').innerHTML = 'LEVEL <span>COMPLETE!</span>';
      $('menuSubtitle').textContent = '100% — уровень пройден. Выбирай следующий вызов или улучши результат.';
      $('playBtn').textContent = 'ИГРАТЬ ЕЩЁ ▶';
    } else if (gameState === 'pause') {
      $('menuTitle').innerHTML = 'GAME <span>PAUSED</span>';
      $('menuSubtitle').textContent = 'Игра остановлена. Продолжай с того же места.';
      $('playBtn').textContent = 'ПРОДОЛЖИТЬ ▶';
    } else {
      $('menuTitle').innerHTML = 'NEON <span>OVERDRIVE</span>';
      $('menuSubtitle').textContent = 'Три разных мира, музыка под ритм, ускоряющиеся секции и режим куба с кораблём. Лови идеальный бит и собирай комбо.';
      $('playBtn').textContent = 'ИГРАТЬ ▶';
    }
    $('levelGrid').style.display = (gameState === 'menu' || gameState === 'won') ? 'grid' : 'none';
    $('practiceBtn').style.display = gameState === 'menu' ? 'inline-block' : 'none';
    $('menuBtn').style.display = gameState === 'menu' ? 'none' : 'inline-block';
    $('practiceBtn').textContent = practice ? 'ПРАКТИКА: ВКЛ.' : 'ПРАКТИКА: ВЫКЛ.';
    $('practiceBtn').setAttribute('aria-pressed', String(practice));
    $('musicBtn').textContent = musicOn ? '♫ МУЗЫКА: ВКЛ.' : '♫ МУЗЫКА: ВЫКЛ.';
    $('musicBtn').setAttribute('aria-pressed', String(musicOn));
    $('sfxBtn').textContent = sfxOn ? '◈ ЭФФЕКТЫ: ВКЛ.' : '◈ ЭФФЕКТЫ: ВЫКЛ.';
    $('sfxBtn').setAttribute('aria-pressed', String(sfxOn));
    $('qualityBtn').textContent = quality === 'auto' ? '✦ ГРАФИКА: AUTO' : '✧ ГРАФИКА: BOOST';
    $('qualityBtn').setAttribute('aria-pressed', String(quality === 'auto'));
    updateLevelCards();
  }

  function resetRun(fromCheckpoint = false) {
    const level = LEVELS[selectedLevel];
    buildLevel(selectedLevel);
    world = fromCheckpoint ? checkpointWorld : 0;
    if (!fromCheckpoint) checkpointWorld = 0;
    mode = 'cube';
    portalsPassed = 0;
    playerY = FLOOR - PLAYER_SIZE;
    velocityY = 0;
    grounded = true;
    actionHeld = false;
    elapsed = 0;
    accumulator = 0;
    levelTime = 0;
    shake = 0;
    beatPulse = 0;
    beatPhase = 0;
    beatCombo = 0;
    beatJudgement = '';
    beatJudgementTime = 0;
    $('hudBeat').textContent = 'HIT THE BEAT';
    lastBeatIndex = -1;
    lastAudioTime = 0;
    speedZoneIndex = 1;
    currentSpeedMult = level.speedZones[0].mult;
    while (speedZoneIndex < level.speedZones.length && level.speedZones[speedZoneIndex].x <= world + playerX) {
      currentSpeedMult = level.speedZones[speedZoneIndex].mult;
      speedZoneIndex++;
    }
    deathTimer = 0;
    trailCount = 0;
    for (let i = 0; i < particles.length; i++) particles[i].life = 0;
    currentProgress = Math.floor((world / level.length) * 100);
    lastHudProgress = -1;
    updateHud(true);
    setState('run');
    startAudio();
    if (fromCheckpoint) toast('Контрольная точка ' + currentProgress + '%');
  }

  function updateHud(force = false) {
    const level = LEVELS[selectedLevel];
    currentProgress = clamp(Math.floor(((world + playerX) / level.length) * 100), 0, 100);
    $('hudSpeed').textContent = '×' + currentSpeedMult.toFixed(2);
    $('hudBeat').textContent = beatCombo > 0 ? 'COMBO ×' + beatCombo : 'HIT THE BEAT';
    if (force || currentProgress !== lastHudProgress) {
      $('hudPercent').textContent = currentProgress + '%';
      $('progressFill').style.width = currentProgress + '%';
      $('hudLevel').textContent = level.name;
      lastHudProgress = currentProgress;
    }
  }

  function emit(x, y, color, count, power = 1) {
    for (let i = 0; i < count; i++) {
      const p = particles[particleCursor];
      particleCursor = (particleCursor + 1) % PARTICLE_COUNT;
      const angle = Math.random() * Math.PI * 2;
      const speed = (75 + Math.random() * 240) * power;
      p.x = x; p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.life = .38 + Math.random() * .52;
      p.age = 0;
      p.size = 2 + Math.random() * 4;
      p.color = color;
    }
  }

  function beatTiming() {
    const level = LEVELS[selectedLevel];
    const track = activeAudio;
    if (!track || track.paused || !Number.isFinite(track.currentTime)) return 'OFF';
    const beatPosition = (track.currentTime - level.beatOffset) * level.bpm / 60;
    if (beatPosition < 0) return 'OFF';
    const distanceBeats = Math.abs(beatPosition - Math.round(beatPosition));
    const errorSeconds = distanceBeats * 60 / level.bpm;
    if (errorSeconds <= 0.105) return 'PERFECT';
    if (errorSeconds <= 0.19) return 'GOOD';
    return 'OFF';
  }

  function registerBeatHit() {
    const timing = beatTiming();
    if (timing === 'OFF') {
      beatCombo = 0;
      $('hudBeat').textContent = 'HIT THE BEAT';
      beatJudgement = '';
      return false;
    }
    beatCombo++;
    $('hudBeat').textContent = 'COMBO ×' + beatCombo;
    beatJudgement = timing === 'PERFECT' ? 'PERFECT  +' + beatCombo : 'GOOD  +' + beatCombo;
    beatJudgementTime = 0.72;
    if (timing === 'PERFECT') {
      beatPulse = 1.35;
      emit(playerX + PLAYER_SIZE / 2, playerY + PLAYER_SIZE / 2, 4, 17, 1.05);
      playSfx('perfect');
    } else {
      beatPulse = Math.max(beatPulse, .8);
      playSfx('jump');
    }
    return true;
  }

  function tryOrb() {
    const playerWorld = world + playerX + PLAYER_SIZE * .5;
    const centerY = playerY + PLAYER_SIZE * .5;
    const palette = LEVELS[selectedLevel].palette;
    for (let i = 0; i < orbs.length; i++) {
      const o = orbs[i];
      if (o.used) continue;
      const dx = o.x - playerWorld;
      const dy = o.y - centerY;
      if (Math.abs(dx) < 112 && Math.abs(dy) < 174) {
        o.used = true;
        velocityY = -990;
        grounded = false;
        emit(playerX + PLAYER_SIZE / 2, centerY, 4, 18, 1.1);
        registerBeatHit();
        playSfx('orb');
        return true;
      }
    }
    return false;
  }

  function actionDown() {
    if (gameState !== 'run') return;
    actionHeld = true;
    if (mode === 'cube') {
      if (!tryOrb() && grounded) {
        velocityY = -LEVELS[selectedLevel].jump;
        grounded = false;
        if (!registerBeatHit()) playSfx('jump');
        emit(playerX + PLAYER_SIZE / 2, playerY + PLAYER_SIZE, 0, 5, .52);
      }
    }
  }

  function actionUp() { actionHeld = false; }

  function triangleSurface(h, xWorld) {
    const mid = h.x + h.w * .5;
    const half = h.w * .5;
    const distance = Math.abs(xWorld - mid) / half;
    const rise = h.h * (1 - clamp(distance, 0, 1));
    return h.side === 'ceiling' ? CEILING + rise : FLOOR - rise;
  }

  function circleRectHit(cx, cy, radius, rx, ry, rw, rh) {
    const nx = clamp(cx, rx, rx + rw);
    const ny = clamp(cy, ry, ry + rh);
    const dx = cx - nx;
    const dy = cy - ny;
    return dx * dx + dy * dy < radius * radius;
  }

  function checkCollision() {
    const px = world + playerX + 5;
    const py = playerY + 5;
    const pw = PLAYER_SIZE - 10;
    const ph = PLAYER_SIZE - 10;
    const right = px + pw;
    for (let i = 0; i < hazards.length; i++) {
      const h = hazards[i];
      if (h.x > right + 60) break;
      if (h.x + h.w < px - 60) continue;
      if (h.type === 'block') {
        const hy = h.y === null ? FLOOR - h.h : h.y;
        if (right > h.x + 3 && px < h.x + h.w - 3 && py + ph > hy + 3 && py < hy + h.h - 3) return true;
      } else if (h.type === 'spike') {
        const overlapLeft = Math.max(px + 2, h.x + 2);
        const overlapRight = Math.min(right - 2, h.x + h.w - 2);
        if (overlapRight <= overlapLeft) continue;
        const x1 = overlapLeft;
        const x2 = (overlapLeft + overlapRight) * .5;
        const x3 = overlapRight;
        if (h.side === 'ceiling') {
          if (py < triangleSurface(h, x1) || py < triangleSurface(h, x2) || py < triangleSurface(h, x3)) return true;
        } else {
          if (py + ph > triangleSurface(h, x1) || py + ph > triangleSurface(h, x2) || py + ph > triangleSurface(h, x3)) return true;
        }
      } else if (h.type === 'saw') {
        if (circleRectHit(h.x, h.y, h.r * .79, px, py, pw, ph)) return true;
      }
    }
    return false;
  }

  function die() {
    if (gameState !== 'run') return;
    actionHeld = false;
    shake = 13;
    deathTimer = 0;
    emit(playerX + PLAYER_SIZE / 2, playerY + PLAYER_SIZE / 2, 2, 42, 1.35);
    playSfx('death');
    stopAudio();
    settings.best[selectedLevel] = Math.max(settings.best[selectedLevel], currentProgress);
    saveSettings();
    setState('dead');
    updateMenu();
  }

  function win() {
    if (gameState !== 'run') return;
    currentProgress = 100;
    settings.best[selectedLevel] = 100;
    settings.completed[selectedLevel] = true;
    saveSettings();
    playSfx('win');
    stopAudio();
    setState('won');
    updateMenu();
  }

  function updatePortals() {
    const playerWorld = world + playerX + PLAYER_SIZE / 2;
    while (portalsPassed < portals.length && playerWorld >= portals[portalsPassed].x) {
      const p = portals[portalsPassed];
      portalsPassed++;
      if (p.mode === mode) continue;
      mode = p.mode;
      if (mode === 'ship') {
        playerY = 335;
        velocityY = 0;
        grounded = false;
      } else {
        playerY = 500;
        velocityY = 0;
        grounded = false;
      }
      emit(playerX + PLAYER_SIZE / 2, playerY + PLAYER_SIZE / 2, 1, 32, 1.1);
      beatPulse = 1;
      playSfx('orb');
    }
  }

  function updateCheckpoints() {
    if (!practice) return;
    const p = clamp((world + playerX) / LEVELS[selectedLevel].length, 0, 1);
    const cp = Math.floor(p * 5) / 5;
    const candidate = Math.floor(cp * LEVELS[selectedLevel].length);
    if (candidate > checkpointWorld && cp >= .2 && cp < 1) {
      checkpointWorld = candidate;
      emit(playerX + PLAYER_SIZE / 2, FLOOR - 90, 0, 14, .8);
      toast('CHECKPOINT · ' + Math.floor(cp * 100) + '%');
    }
  }

  function updateMusicBeat(dt) {
    const level = LEVELS[selectedLevel];
    const track = activeAudio;
    const audioTime = track && !track.paused && Number.isFinite(track.currentTime) ? track.currentTime : levelTime;
    if (track && audioTime < lastAudioTime - 0.5) lastBeatIndex = -1; // MP3 loop wrapped.
    lastAudioTime = audioTime;
    const beatPosition = (audioTime - (track ? level.beatOffset : 0)) * level.bpm / 60;
    if (beatPosition >= 0) {
      const beatIndex = Math.floor(beatPosition);
      beatPhase = beatPosition - beatIndex;
      if (beatIndex !== lastBeatIndex) {
        lastBeatIndex = beatIndex;
        beatPulse = 1;
      }
      const edge = Math.min(beatPhase, 1 - beatPhase);
      beatPulse = Math.max(beatPulse, Math.max(0, 1 - edge * 10) * 0.22);
    } else {
      beatPhase = 0;
    }
    if (beatJudgementTime > 0) beatJudgementTime = Math.max(0, beatJudgementTime - dt);
  }

  function updateSpeedZones() {
    const zones = LEVELS[selectedLevel].speedZones;
    const playerWorld = world + playerX;
    while (speedZoneIndex < zones.length && playerWorld >= zones[speedZoneIndex].x) {
      currentSpeedMult = zones[speedZoneIndex].mult;
      beatPulse = 1.25;
      emit(playerX + PLAYER_SIZE / 2, playerY + PLAYER_SIZE / 2, 1, 22, 1.2);
      playSfx('speed');
      toast('SPEED UP  ×' + currentSpeedMult.toFixed(2));
      speedZoneIndex++;
    }
  }

  function update(dt) {
    elapsed += dt;
    if (gameState !== 'run') {
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (p.age < p.life && p.life > 0) {
          p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt;
        }
      }
      if (shake > 0) shake = Math.max(0, shake - dt * 30);
      if (beatJudgementTime > 0) beatJudgementTime = Math.max(0, beatJudgementTime - dt);
      return;
    }

    const level = LEVELS[selectedLevel];
    levelTime += dt;
    world += level.speed * currentSpeedMult * dt;
    beatPulse = Math.max(0, beatPulse - dt * 3.2);
    updateMusicBeat(dt);
    updateSpeedZones();

    if (mode === 'cube') {
      velocityY += level.gravity * dt;
      playerY += velocityY * dt;
      if (playerY >= FLOOR - PLAYER_SIZE) {
        playerY = FLOOR - PLAYER_SIZE;
        velocityY = 0;
        grounded = true;
      } else grounded = false;
      // Jump pads trigger once when the grounded player reaches them.
      const pxWorld = world + playerX + PLAYER_SIZE / 2;
      for (let i = 0; i < pads.length; i++) {
        const p = pads[i];
        if (!p.used && pxWorld >= p.x && pxWorld <= p.x + p.w + 18 && grounded) {
          p.used = true;
          velocityY = -1030;
          grounded = false;
          playSfx('pad');
          emit(playerX + PLAYER_SIZE / 2, FLOOR - 6, 0, 16, 1);
        }
      }
    } else {
      // Ship: a small constant lift while held and gravity while released.
      const thrust = actionHeld ? -2550 : 1250;
      velocityY += thrust * dt;
      velocityY = clamp(velocityY, -500, 500);
      playerY += velocityY * dt;
      if (playerY < CEILING + 8 || playerY > FLOOR - PLAYER_SIZE - 2) {
        die();
        return;
      }
    }

    updatePortals();
    if (checkCollision()) { die(); return; }
    updateCheckpoints();
    updateHud();
    if (world + playerX >= level.length) { win(); return; }

    // Reuse a fixed trail buffer rather than allocating objects in the render loop.
    for (let i = trail.length - 1; i > 0; i--) {
      trail[i].x = trail[i - 1].x;
      trail[i].y = trail[i - 1].y;
    }
    trail[0].x = playerX + PLAYER_SIZE / 2;
    trail[0].y = playerY + PLAYER_SIZE / 2;
    trailCount = Math.min(trail.length, trailCount + 1);

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.age < p.life && p.life > 0) {
        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 500 * dt;
      }
    }
    if (shake > 0) shake = Math.max(0, shake - dt * 30);
  }

  function buildBackgroundCache() {
    const level = LEVELS[selectedLevel];
    const cache = document.createElement('canvas');
    cache.width = Math.max(1, Math.ceil(viewW));
    cache.height = H;
    const b = cache.getContext('2d', { alpha: false });
    if (!b) return;
    const grad = b.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, level.palette.bg1);
    grad.addColorStop(.66, level.palette.bg2);
    grad.addColorStop(1, '#070916');
    b.fillStyle = grad;
    b.fillRect(0, 0, cache.width, H);

    const horizon = b.createLinearGradient(0, 300, 0, FLOOR);
    horizon.addColorStop(0, 'rgba(255,255,255,0)');
    horizon.addColorStop(1, level.palette.accent + '19');
    b.fillStyle = horizon;
    b.fillRect(0, 260, cache.width, FLOOR - 260);

    b.strokeStyle = level.palette.grid;
    b.lineWidth = 1;
    for (let x = 0; x < cache.width; x += 72) {
      b.beginPath(); b.moveTo(x, 0); b.lineTo(x, FLOOR); b.stroke();
    }
    for (let y = 55; y < FLOOR; y += 65) {
      b.beginPath(); b.moveTo(0, y); b.lineTo(cache.width, y); b.stroke();
    }

    if (level.theme === 'city') {
      for (let i = 0; i < 24; i++) {
        const x = i * 92 - 18;
        const h = 42 + ((i * 47) % 133);
        b.fillStyle = 'rgba(24,49,105,.72)';
        b.fillRect(x, FLOOR - h, 65, h);
        b.strokeStyle = 'rgba(79,170,255,.22)';
        b.strokeRect(x, FLOOR - h, 65, h);
        b.fillStyle = 'rgba(92,232,255,.25)';
        for (let wy = FLOOR - h + 13; wy < FLOOR - 9; wy += 19) {
          b.fillRect(x + 10, wy, 4, 6); b.fillRect(x + 27, wy, 4, 6); b.fillRect(x + 45, wy, 4, 6);
        }
      }
    } else if (level.theme === 'reactor') {
      for (let i = 0; i < 13; i++) {
        const x = i * 132 + 14;
        const h = 120 + ((i * 59) % 170);
        b.fillStyle = 'rgba(72,38,103,.54)';
        b.fillRect(x, FLOOR - h, 74, h);
        b.strokeStyle = 'rgba(255,178,92,.35)'; b.lineWidth = 2;
        b.strokeRect(x, FLOOR - h, 74, h);
        b.fillStyle = 'rgba(255,191,91,.27)';
        b.fillRect(x + 9, FLOOR - h + 14, 56, 4);
        b.fillRect(x + 9, FLOOR - h + 28, 56, 3);
        b.beginPath(); b.arc(x + 37, FLOOR - h + 61, 17, 0, Math.PI * 2); b.stroke();
      }
    } else {
      for (let i = 0; i < 18; i++) {
        const x = i * 104 - 30;
        const peak = 260 + ((i * 37) % 130);
        b.fillStyle = 'rgba(60,25,99,.5)';
        b.beginPath(); b.moveTo(x, FLOOR); b.lineTo(x + 54, peak); b.lineTo(x + 126, FLOOR); b.closePath(); b.fill();
        b.strokeStyle = 'rgba(255,93,207,.24)'; b.lineWidth = 2;
        b.beginPath(); b.moveTo(x, FLOOR); b.lineTo(x + 54, peak); b.lineTo(x + 126, FLOOR); b.stroke();
      }
      b.strokeStyle = 'rgba(84,193,255,.19)';
      for (let i = 0; i < 9; i++) {
        const x = i * 153;
        b.beginPath(); b.moveTo(x, 80); b.lineTo(x + 190, FLOOR); b.stroke();
      }
    }

    for (let i = 0; i < stars.length; i++) {
      const star = stars[i];
      const x = star.x % cache.width;
      b.globalAlpha = .25 + (i % 5) * .1;
      b.fillStyle = i % 4 === 0 ? level.palette.accent : '#d6edff';
      b.fillRect(x, star.y, star.r + .4, star.r + .4);
    }
    b.globalAlpha = 1;
    bgCache = cache;
    bgCacheLevel = selectedLevel;
    bgCacheWidth = cache.width;
  }

  function drawBackground() {
    if (!bgCache || bgCacheLevel !== selectedLevel || bgCacheWidth !== Math.ceil(viewW)) buildBackgroundCache();
    if (bgCache) ctx.drawImage(bgCache, 0, 0, viewW, H);
    else { ctx.fillStyle = '#080d25'; ctx.fillRect(0, 0, viewW, H); }
    const palette = LEVELS[selectedLevel].palette;
    const pulse = .025 + beatPulse * .095;
    if (pulse > .025) {
      const glow = ctx.createRadialGradient(viewW * .52, 330, 10, viewW * .52, 330, viewW * .68);
      glow.addColorStop(0, palette.accent + '24');
      glow.addColorStop(1, palette.accent + '00');
      ctx.globalAlpha = Math.min(.95, pulse * 2.2);
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, viewW, FLOOR);
      ctx.globalAlpha = 1;
    }
    // Slow parallax energy ribbons: four simple strokes, not per-frame allocations.
    const drift = (world * .035) % (viewW + 240);
    ctx.strokeStyle = palette.secondary + '36';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const x = ((i * 310 - drift) % (viewW + 240) + viewW + 240) % (viewW + 240) - 100;
      ctx.beginPath(); ctx.moveTo(x, 90 + i * 62); ctx.lineTo(x + 180, 35 + i * 62); ctx.stroke();
    }
  }

  function drawFloor() {
    const palette = LEVELS[selectedLevel].palette;
    ctx.fillStyle = LEVELS[selectedLevel].theme === 'reactor' ? '#211639' : LEVELS[selectedLevel].theme === 'void' ? '#1c1236' : '#101b3b';
    ctx.fillRect(0, FLOOR, viewW, H - FLOOR);
    ctx.fillStyle = palette.accent + '25';
    ctx.fillRect(0, FLOOR, viewW, 3);
    ctx.strokeStyle = palette.accent + '38';
    ctx.lineWidth = 1;
    const off = (world * .72) % 48;
    for (let x = -off; x < viewW; x += 48) {
      ctx.beginPath(); ctx.moveTo(x, FLOOR + 3); ctx.lineTo(x - 24, H); ctx.stroke();
    }
    if (mode === 'ship') {
      ctx.fillStyle = 'rgba(62,202,255,.10)';
      ctx.fillRect(0, CEILING - 3, viewW, 3);
      ctx.fillStyle = 'rgba(22,31,68,.65)';
      ctx.fillRect(0, 0, viewW, CEILING - 4);
      ctx.strokeStyle = 'rgba(70,219,255,.22)';
      ctx.beginPath(); ctx.moveTo(0, CEILING); ctx.lineTo(viewW, CEILING); ctx.stroke();
    }
    ctx.save();
    ctx.shadowColor = palette.accent;
    ctx.shadowBlur = quality === 'boost' ? 8 : 19;
    ctx.fillStyle = palette.accent;
    ctx.fillRect(0, FLOOR - 2, viewW, 3);
    ctx.restore();
  }

  function drawBlock(h, x) {
    const palette = LEVELS[selectedLevel].palette;
    const y = h.y === null ? FLOOR - h.h : h.y;
    ctx.fillStyle = palette.block;
    ctx.fillRect(x, y, h.w, h.h);
    ctx.fillStyle = palette.secondary;
    ctx.fillRect(x + 2, y + 2, h.w - 4, 5);
    ctx.fillStyle = 'rgba(12,21,57,.7)';
    ctx.fillRect(x + 7, y + 13, Math.max(8, h.w - 14), Math.max(8, h.h - 20));
    ctx.strokeStyle = '#f0eaff';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + .75, y + .75, h.w - 1.5, h.h - 1.5);
    ctx.strokeStyle = 'rgba(255,255,255,.25)';
    ctx.beginPath(); ctx.moveTo(x + 8, y + 10); ctx.lineTo(x + h.w - 8, y + 10); ctx.stroke();
  }

  function drawHazards() {
    const cam = world;
    const palette = LEVELS[selectedLevel].palette;
    for (let i = 0; i < hazards.length; i++) {
      const h = hazards[i];
      const x = h.x - cam;
      if (x < -100 || x > viewW + 100) continue;
      if (h.type === 'block') {
        drawBlock(h, x);
      } else if (h.type === 'spike') {
        const top = h.side === 'ceiling' ? CEILING : FLOOR - h.h;
        const base = h.side === 'ceiling' ? CEILING + h.h : FLOOR;
        ctx.fillStyle = palette.hazard;
        ctx.beginPath();
        if (h.side === 'ceiling') {
          ctx.moveTo(x, base); ctx.lineTo(x + h.w * .5, top); ctx.lineTo(x + h.w, base);
        } else {
          ctx.moveTo(x, base); ctx.lineTo(x + h.w * .5, top); ctx.lineTo(x + h.w, base);
        }
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#fff0fa'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.45)';
        ctx.fillRect(x + h.w * .48, top + (h.side === 'ceiling' ? 8 : 7), 2, 10);
      } else if (h.type === 'saw') {
        ctx.save();
        ctx.translate(x + h.r, h.y);
        ctx.rotate(elapsed * 2.8);
        ctx.fillStyle = palette.hazard;
        ctx.strokeStyle = '#fff0fb';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          const r = k % 2 === 0 ? h.r * 1.12 : h.r * .76;
          const xx = Math.cos(a) * r, yy = Math.sin(a) * r;
          if (k === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#171d49'; ctx.beginPath(); ctx.arc(0, 0, h.r * .38, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
  }

  function drawOrbsPadsPortals() {    const palette = LEVELS[selectedLevel].palette;

    for (let i = 0; i < orbs.length; i++) {
      const o = orbs[i];
      if (o.used) continue;
      const x = o.x - world;
      if (x < -50 || x > viewW + 50) continue;
      const pulse = 1 + .09 * Math.sin(elapsed * 6 + o.pulse);
      ctx.save(); ctx.translate(x, o.y); ctx.scale(pulse, pulse);
      ctx.strokeStyle = '#fff2a1'; ctx.lineWidth = 3;
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath(); ctx.arc(0, 0, o.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff8d5'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (p.used) continue;
      const x = p.x - world;
      if (x < -50 || x > viewW + 50) continue;
      ctx.fillStyle = '#40eeff';
      ctx.fillRect(x, FLOOR - 8, p.w, 8);
      ctx.strokeStyle = '#d6ffff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + 5, FLOOR - 11); ctx.lineTo(x + p.w / 2, FLOOR - 23); ctx.lineTo(x + p.w - 5, FLOOR - 11); ctx.stroke();
    }
    for (let i = 0; i < portals.length; i++) {
      const p = portals[i];
      const x = p.x - world;
      if (x < -60 || x > viewW + 60) continue;
      const pulse = 1 + .055 * Math.sin(elapsed * 7);
      ctx.save(); ctx.translate(x, 350); ctx.scale(pulse, 1);
      ctx.strokeStyle = p.mode === 'ship' ? palette.accent : palette.secondary;
      ctx.lineWidth = 7; ctx.beginPath(); ctx.ellipse(0, 0, 27, 68, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#f2fbff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(0, 0, 15, 54, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }

  function drawPlayer() {
    for (let i = trailCount - 1; i >= 0; i--) {
      const t = trail[i];
      ctx.globalAlpha = (1 - i / trail.length) * .12;
      ctx.fillStyle = LEVELS[selectedLevel].palette.player;
      ctx.fillRect(t.x - 12, t.y - 12, 24, 24);
    }
    ctx.globalAlpha = 1;
    const cx = playerX + PLAYER_SIZE / 2;
    const cy = playerY + PLAYER_SIZE / 2;
    ctx.save(); ctx.translate(cx, cy);
    const palette = LEVELS[selectedLevel].palette;
    if (mode === 'cube') {
      const rotation = grounded ? Math.floor(elapsed * (8.5 + currentSpeedMult * 1.8)) * Math.PI / 2 : clamp(velocityY * .0007, -.75, .75);
      ctx.rotate(rotation);
      ctx.shadowColor = palette.player; ctx.shadowBlur = quality === 'boost' ? 7 : 15;
      ctx.fillStyle = palette.player;
      ctx.fillRect(-PLAYER_SIZE / 2, -PLAYER_SIZE / 2, PLAYER_SIZE, PLAYER_SIZE);
      ctx.fillStyle = '#d9ffff'; ctx.fillRect(-PLAYER_SIZE / 2 + 3, -PLAYER_SIZE / 2 + 3, PLAYER_SIZE - 6, 5);
      ctx.strokeStyle = '#f0ffff'; ctx.lineWidth = 2; ctx.strokeRect(-PLAYER_SIZE / 2 + 1, -PLAYER_SIZE / 2 + 1, PLAYER_SIZE - 2, PLAYER_SIZE - 2);
      ctx.fillStyle = '#11234e'; ctx.fillRect(-9, -5, 6, 8); ctx.fillRect(4, -5, 6, 8);
      ctx.fillStyle = '#fff'; ctx.fillRect(-8, -4, 2, 3); ctx.fillRect(5, -4, 2, 3);
    } else {
      ctx.rotate(clamp(velocityY / 1150, -.5, .5));
      ctx.shadowColor = palette.player; ctx.shadowBlur = quality === 'boost' ? 7 : 15;
      ctx.fillStyle = palette.player; ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(13, -15); ctx.lineTo(20, 0); ctx.lineTo(13, 15); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#eaffff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#f4ffff'; ctx.beginPath(); ctx.arc(3, 0, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff9ae5'; ctx.beginPath(); ctx.moveTo(-19, -6); ctx.lineTo(-31 - 2 * Math.sin(elapsed * 24), 0); ctx.lineTo(-19, 6); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawParticles() {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.age >= p.life || p.life <= 0) continue;
      ctx.globalAlpha = 1 - p.age / p.life;
      ctx.fillStyle = particleColors[p.color];
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawFinish() {
    const x = LEVELS[selectedLevel].length - world;
    if (x < -70 || x > viewW + 80) return;
    ctx.save(); ctx.translate(x, FLOOR - 74);
    const pulse = 1 + .06 * Math.sin(elapsed * 7);
    ctx.scale(pulse, 1);
    const palette = LEVELS[selectedLevel].palette;
    ctx.strokeStyle = palette.accent; ctx.lineWidth = 8; ctx.beginPath(); ctx.ellipse(0, 0, 29, 75, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = palette.secondary; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, 0, 15, 57, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  function drawSpeedGates() {
    const zones = LEVELS[selectedLevel].speedZones;
    const palette = LEVELS[selectedLevel].palette;
    for (let i = 1; i < zones.length; i++) {
      const x = zones[i].x - world;
      if (x < playerX - 100 || x > viewW + 90) continue;
      const passed = x < playerX;
      ctx.save();
      ctx.globalAlpha = passed ? .14 : .68;
      ctx.strokeStyle = palette.accent;
      ctx.shadowColor = palette.accent;
      ctx.shadowBlur = quality === 'boost' ? 5 : 14;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x, CEILING + 10); ctx.lineTo(x, FLOOR - 10); ctx.stroke();
      ctx.lineWidth = 2;
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath(); ctx.moveTo(x - 9, 260 + k * 28); ctx.lineTo(x + 9, 260 + k * 28); ctx.stroke();
      }
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#f5ffff';
      ctx.font = '900 15px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('×' + zones[i].mult.toFixed(2), x, 94);
      ctx.restore();
    }
  }

  function drawBeatJudgement() {
    if (beatJudgementTime <= 0 || !beatJudgement) return;
    const alpha = Math.min(1, beatJudgementTime / .18);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.font = '1000 21px system-ui';
    ctx.shadowColor = beatJudgement.startsWith('PERFECT') ? '#ffe46b' : '#67edff';
    ctx.shadowBlur = 17;
    ctx.fillStyle = beatJudgement.startsWith('PERFECT') ? '#fff0a0' : '#a9f8ff';
    ctx.fillText(beatJudgement, playerX + PLAYER_SIZE / 2, Math.max(90, playerY - 24));
    ctx.restore();
  }

  function drawFps() {
    ctx.save();
    ctx.fillStyle = fpsValue >= targetHz * .9 ? 'rgba(146,255,225,.78)' : 'rgba(255,211,137,.88)';
    ctx.font = '900 12px system-ui';
    ctx.textAlign = 'right';
    ctx.fillText(Math.round(fpsValue) + ' FPS', viewW - 22, H - 18);
    ctx.restore();
  }

  function render() {
    ctx.save();
    if (shake > 0 && gameState === 'run') {
      ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
    }
    drawBackground();
    drawFloor();
    drawSpeedGates();
    drawHazards();
    drawOrbsPadsPortals();
    drawFinish();
    if (gameState !== 'dead') drawPlayer();
    drawBeatJudgement();
    drawParticles();
    drawFps();
    ctx.restore();
  }

  function frame(now) {
    if (!lastFrame) lastFrame = now;
    const rawDelta = (now - lastFrame) / 1000;
    lastFrame = now;
    const safeDelta = Number.isFinite(rawDelta) && rawDelta > 0 ? rawDelta : 0;
    const delta = Math.min(safeDelta, MAX_FRAME);

    // Estimate the actual display cadence during the first second (60 or 120 Hz).
    refreshProbeTime += safeDelta;
    if (safeDelta > 0 && safeDelta < minFrameDelta) minFrameDelta = safeDelta;
    if (refreshProbeTime >= 1.1) {
      targetHz = minFrameDelta < .0115 ? 120 : 60;
      refreshProbeTime = -1e9; // Probe only once; do not keep changing target on frame drops.
    }

    if (gameState === 'run') {
      accumulator = Math.min(accumulator + delta, STEP * 8);
      let steps = 0;
      while (accumulator >= STEP && steps < 8) {
        update(STEP);
        accumulator -= STEP;
        steps++;
        if (gameState !== 'run') break;
      }
    } else {
      update(Math.min(delta, .033));
      accumulator = 0;
    }

    // Measure real callback cadence; do not clamp this value to the physics delta.
    if (safeDelta > 0) {
      fpsFrames++;
      fpsElapsed += safeDelta;
    }
    if (fpsElapsed >= .55) {
      fpsValue = fpsFrames / fpsElapsed;
      fpsFrames = 0;
      fpsElapsed = 0;
      if (quality === 'auto') {
        if (fpsValue < targetHz * .88) {
          lowFpsTime += .55;
          recoveryTime = 0;
        } else if (fpsValue > targetHz * .97) {
          recoveryTime += .55;
          lowFpsTime = Math.max(0, lowFpsTime - .55);
        } else {
          lowFpsTime = Math.max(0, lowFpsTime - .25);
          recoveryTime = 0;
        }
        if (now - lastScaleChange > 2600 && lowFpsTime >= 1.1 && renderScale > .80) {
          renderScale = Math.max(.80, renderScale - .08);
          lowFpsTime = 0; lastScaleChange = now; setCanvasSize();
        } else if (now - lastScaleChange > 5500 && recoveryTime >= 4.4 && renderScale < 1) {
          renderScale = Math.min(1, renderScale + .04);
          recoveryTime = 0; lastScaleChange = now; setCanvasSize();
        }
      }
    }
    render();
    rafId = requestAnimationFrame(frame);
  }

  function pauseGame() {
    if (gameState === 'run') {
      actionHeld = false;
      if (activeAudio) activeAudio.pause();
      setState('pause');
      updateMenu();
    } else if (gameState === 'pause') {
      setState('run');
      if (musicOn && activeAudio) activeAudio.play().catch(() => toast('Нажми «Музыка», чтобы продолжить трек')); 
      $('screen').classList.add('hidden');
    }
  }

  function beginSelected() {
    if (gameState === 'pause') { pauseGame(); return; }
    if (gameState === 'dead' && practice && checkpointWorld > 0) {
      attempt++;
      resetRun(true);
      return;
    }
    if (gameState === 'dead' || gameState === 'won') attempt++;
    resetRun(false);
  }

  $('playBtn').addEventListener('click', beginSelected);
  $('menuBtn').addEventListener('click', () => {
    settings.best[selectedLevel] = Math.max(settings.best[selectedLevel], currentProgress);
    saveSettings(); stopAudio(); actionHeld = false; setState('menu'); updateMenu();
  });
  $('practiceBtn').addEventListener('click', () => {
    practice = !practice;
    updateMenu();
  });
  $('musicBtn').addEventListener('click', () => {
    musicOn = !musicOn;
    if (!musicOn) stopAudio();
    else if (gameState === 'run') startAudio();
    saveSettings(); updateMenu();
  });
  $('sfxBtn').addEventListener('click', () => { sfxOn = !sfxOn; saveSettings(); updateMenu(); });
  $('qualityBtn').addEventListener('click', () => {
    quality = quality === 'auto' ? 'boost' : 'auto';
    renderScale = 1; lowFpsTime = 0; recoveryTime = 0;
    setCanvasSize(); saveSettings(); updateMenu();
    toast(quality === 'auto' ? 'AUTO: адаптивное разрешение' : 'BOOST: минимальная нагрузка');
  });
  $('pauseBtn').addEventListener('click', pauseGame);
  $('fullBtn').addEventListener('click', async () => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      else toast('Добавь игру на экран «Домой» для режима без Safari');
    } catch (_) {
      toast('На iPhone полноэкранный режим включается через «На экран Домой»');
    }
  });
  document.querySelectorAll('.level-card').forEach((card) => {
    card.addEventListener('click', () => {
      selectedLevel = Number(card.dataset.level);
      buildBackgroundCache();
      updateMenu();
    });
  });

  canvas.addEventListener('pointerdown', (event) => {
    if (gameState !== 'run') return;
    event.preventDefault();
    try { canvas.setPointerCapture(event.pointerId); } catch (_) { /* Optional on older Safari. */ }
    actionDown();
  }, { passive: false });
  canvas.addEventListener('pointerup', actionUp, { passive: true });
  canvas.addEventListener('pointercancel', actionUp, { passive: true });
  canvas.addEventListener('lostpointercapture', actionUp, { passive: true });
  window.addEventListener('keydown', (event) => {
    if (['Space', 'ArrowUp', 'KeyW'].includes(event.code)) {
      event.preventDefault();
      if (!event.repeat) actionDown();
    } else if (event.code === 'Escape' || event.code === 'KeyP') {
      pauseGame();
    } else if (event.code === 'KeyR') {
      attempt++;
      resetRun(false);
    }
  });
  window.addEventListener('keyup', (event) => {
    if (['Space', 'ArrowUp', 'KeyW'].includes(event.code)) actionUp();
  });
  window.addEventListener('blur', actionUp);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && gameState === 'run') {
      pauseGame();
    } else if (!document.hidden) {
      // Do not count the time spent in the background as a frame-time spike.
      lastFrame = 0;
      fpsFrames = 0;
      fpsElapsed = 0;
      lowFpsTime = 0;
      recoveryTime = 0;
    }
  });
  window.addEventListener('resize', () => { lastFrame = 0; setCanvasSize(); }, { passive: true });
  window.addEventListener('orientationchange', () => { lastFrame = 0; setTimeout(setCanvasSize, 120); }, { passive: true });
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(setCanvasSize);
    observer.observe($('app'));
  }

  loadSettings();
  setCanvasSize();
  updateMenu();
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}), { once: true });
  }
  if (!rafId) rafId = requestAnimationFrame(frame);
})();
