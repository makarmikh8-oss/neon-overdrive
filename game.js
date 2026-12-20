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
  const MAX_FRAME = 1 / 30;
  const PARTICLE_COUNT = 180;
  const STORAGE_KEY = 'neon-overdrive-iphone-v2';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const LEVELS = [
    { name: 'NEON DRIVE', bpm: 128, speed: 410, length: 30000, hue: 0.52, gravity: 2180, jump: 820 },
    { name: 'VOLTAGE', bpm: 142, speed: 445, length: 31200, hue: 0.76, gravity: 2250, jump: 835 },
    { name: 'OVERDRIVE', bpm: 154, speed: 475, length: 32600, hue: 0.91, gravity: 2320, jump: 850 }
  ];

  let viewW = 1280;
  let cssW = 0;
  let cssH = 0;
  let playerX = 350;
  let dpr = 1.5;
  let quality = 'high';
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
        quality = stored.quality === 'boost' ? 'boost' : 'high';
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
    cssW = Math.max(1, rect.width);
    cssH = Math.max(1, rect.height);
    viewW = Math.max(1120, (cssW / cssH) * H);
    playerX = clamp(viewW * 0.265, 300, 440);
    dpr = Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.7 : 1.18);
    const width = Math.max(1, Math.round(cssW * dpr));
    const height = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(width / viewW, 0, 0, height / H, 0, 0);
    ctx.imageSmoothingEnabled = true;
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
    const shift = index * 75;
    // Opening cube section: clear rhythm, then tighter triple-spike patterns.
    addSpike(890 + shift);
    addSpike(1570 + shift, 2);
    addBlock(2380 + shift, 60);
    addSpike(2910 + shift, 2);
    addSpike(3590 + shift, 3);
    addSaw(4210 + shift, 528, 27);
    addOrb(4740 + shift, 432);
    addSpike(5000 + shift, 3);
    addPad(5750 + shift);
    addSpike(6050 + shift, 3);
    addBlock(6750 + shift, 73);
    addSpike(7130 + shift, 2);
    portals.push({ x: 7700 + shift, mode: 'ship', label: 'SHIP' });

    // Ship section: gaps alternate high and low; collisions use rectangular hitboxes.
    const shipStart = 7700 + shift;
    const intensity = index * 9;
    addWall(shipStart + 650, 246 + intensity, 180, 54);
    addSpike(shipStart + 1170, 1, 2, 'ceiling', 1.3);
    addWall(shipStart + 1660, 305 - intensity, 174, 54);
    addSpike(shipStart + 2220, 1, 2, 'floor', 1.35);
    addWall(shipStart + 2720, 225 + intensity, 185, 56);
    addSaw(shipStart + 3310, 348, 28);
    addWall(shipStart + 3830, 300 - intensity, 176, 54);
    addSpike(shipStart + 4350, 1, 2, 'ceiling', 1.45);
    addWall(shipStart + 4880, 235 + intensity, 175, 54);
    addSpike(shipStart + 5480, 1, 2, 'floor', 1.3);
    addWall(shipStart + 5940, 295 - intensity, 180, 54);
    addSaw(shipStart + 6570, 300, 25);
    addWall(shipStart + 7050, 245 + intensity, 178, 54);
    addSpike(shipStart + 7570, 1, 2, 'ceiling', 1.3);
    addWall(shipStart + 8030, 305 - intensity, 173, 54);
    portals.push({ x: shipStart + 8600, mode: 'cube', label: 'CUBE' });

    // Finale cube section. The final quarter is the hardest section.
    const endStart = shipStart + 8600;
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

    if (index >= 1) {
      addSpike(3350 + shift, 1);
      addSpike(shipStart + 3650, 1, 2, 'floor', 1.25);
      addSpike(endStart + 6870, 1);
      addBlock(endStart + 9300, 65);
    }
    if (index >= 2) {
      addSpike(3240 + shift, 2);
      addSpike(5450 + shift, 2);
      addWall(shipStart + 9100, 268, 170, 53);
      addSpike(endStart + 3300, 1);
      addSpike(endStart + 10880, 2);
      addSaw(endStart + 12400, 530, 31);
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
    audio.volume = 0.53;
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
      osc.type = kind === 'death' ? 'sawtooth' : 'triangle';
      const f1 = kind === 'jump' ? 540 : kind === 'orb' ? 820 : kind === 'pad' ? 660 : kind === 'win' ? 980 : 180;
      const f2 = kind === 'death' ? 65 : f1 * 1.55;
      osc.frequency.setValueAtTime(f1, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(35, f2), now + (kind === 'death' ? .28 : .09));
      gain.gain.setValueAtTime(kind === 'death' ? .075 : .045, now);
      gain.gain.exponentialRampToValueAtTime(.0001, now + (kind === 'death' ? .3 : .14));
      osc.connect(gain); gain.connect(audioContext.destination);
      osc.start(now); osc.stop(now + (kind === 'death' ? .31 : .15));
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
      $('menuSubtitle').textContent = 'Проверь реакцию. Лови ритм. Пройди три авторских уровня с кубом, кораблём и неоновыми ловушками.';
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
    $('qualityBtn').textContent = quality === 'high' ? '✦ ГРАФИКА: HIGH' : '✧ ГРАФИКА: BOOST';
    $('qualityBtn').setAttribute('aria-pressed', String(quality === 'high'));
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

  function tryOrb() {
    const playerWorld = world + playerX + PLAYER_SIZE * .5;
    const centerY = playerY + PLAYER_SIZE * .5;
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
        playSfx('jump');
        emit(playerX + PLAYER_SIZE / 2, playerY + PLAYER_SIZE, 0, 4, .45);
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
      return;
    }

    const level = LEVELS[selectedLevel];
    levelTime += dt;
    world += level.speed * dt;
    beatPulse = Math.max(0, beatPulse - dt * 2.8);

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

  function drawBackground() {
    ctx.fillStyle = '#080d25';
    ctx.fillRect(0, 0, viewW, H);
    const hue = LEVELS[selectedLevel].hue;
    ctx.fillStyle = `hsla(${Math.round(hue * 360)},68%,25%,.12)`;
    ctx.fillRect(0, 0, viewW, H * .72);
    const pulse = .04 + beatPulse * .055 + .025 * (0.5 + 0.5 * Math.sin(elapsed * LEVELS[selectedLevel].bpm * Math.PI / 30));
    ctx.fillStyle = `rgba(51,205,255,${pulse})`;
    ctx.fillRect(0, 0, viewW, H);

    ctx.strokeStyle = quality === 'high' ? 'rgba(95,150,255,.105)' : 'rgba(95,150,255,.065)';
    ctx.lineWidth = 1;
    const gridShift = (world * .16) % 72;
    for (let x = -gridShift; x < viewW; x += 72) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, FLOOR); ctx.stroke();
    }
    for (let y = 55; y < FLOOR; y += 65) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(viewW, y); ctx.stroke();
    }
    const maxStars = quality === 'high' ? stars.length : 44;
    for (let i = 0; i < maxStars; i++) {
      const s = stars[i];
      let x = (s.x - world * .11) % (viewW + 90);
      if (x < -5) x += viewW + 90;
      const alpha = .23 + .5 * (.5 + .5 * Math.sin(elapsed * 1.8 + s.phase));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = i % 5 === 0 ? '#ffc9f1' : '#b7eaff';
      ctx.fillRect(x, s.y, s.r, s.r);
    }
    ctx.globalAlpha = 1;

    // Distant city blocks move slower than the gameplay camera.
    for (let i = 0; i < 19; i++) {
      const wx = i * 155 - world * .24;
      const screenX = ((wx % (viewW + 220)) + viewW + 220) % (viewW + 220) - 100;
      const height = 38 + ((i * 43) % 125);
      ctx.fillStyle = 'rgba(30,53,112,.36)';
      ctx.fillRect(screenX, FLOOR - height, 64, height);
      ctx.fillStyle = 'rgba(82,157,255,.20)';
      ctx.fillRect(screenX + 9, FLOOR - height + 12, 4, 5);
      ctx.fillRect(screenX + 24, FLOOR - height + 12, 4, 5);
      ctx.strokeStyle = 'rgba(82,140,225,.16)';
      ctx.strokeRect(screenX, FLOOR - height, 64, height);
    }
  }

  function drawFloor() {
    ctx.fillStyle = '#101b3b';
    ctx.fillRect(0, FLOOR, viewW, H - FLOOR);
    ctx.fillStyle = 'rgba(47,190,255,.12)';
    ctx.fillRect(0, FLOOR, viewW, 3);
    ctx.strokeStyle = 'rgba(65,180,255,.21)';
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
    ctx.shadowColor = '#35eaff';
    ctx.shadowBlur = quality === 'high' ? 19 : 8;
    ctx.fillStyle = '#4beeff';
    ctx.fillRect(0, FLOOR - 2, viewW, 3);
    ctx.restore();
  }

  function drawBlock(h, x) {
    const y = h.y === null ? FLOOR - h.h : h.y;
    ctx.fillStyle = '#4a4bca';
    ctx.fillRect(x, y, h.w, h.h);
    ctx.fillStyle = '#9876ff';
    ctx.fillRect(x + 2, y + 2, h.w - 4, 5);
    ctx.fillStyle = 'rgba(12,21,57,.7)';
    ctx.fillRect(x + 7, y + 13, Math.max(8, h.w - 14), Math.max(8, h.h - 20));
    ctx.strokeStyle = '#d1c1ff';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + .75, y + .75, h.w - 1.5, h.h - 1.5);
    ctx.strokeStyle = 'rgba(255,255,255,.25)';
    ctx.beginPath(); ctx.moveTo(x + 8, y + 10); ctx.lineTo(x + h.w - 8, y + 10); ctx.stroke();
  }

  function drawHazards() {
    const cam = world;
    for (let i = 0; i < hazards.length; i++) {
      const h = hazards[i];
      const x = h.x - cam;
      if (x < -100 || x > viewW + 100) continue;
      if (h.type === 'block') {
        drawBlock(h, x);
      } else if (h.type === 'spike') {
        const top = h.side === 'ceiling' ? CEILING : FLOOR - h.h;
        const base = h.side === 'ceiling' ? CEILING + h.h : FLOOR;
        ctx.fillStyle = '#ec4bc9';
        ctx.beginPath();
        if (h.side === 'ceiling') {
          ctx.moveTo(x, base); ctx.lineTo(x + h.w * .5, top); ctx.lineTo(x + h.w, base);
        } else {
          ctx.moveTo(x, base); ctx.lineTo(x + h.w * .5, top); ctx.lineTo(x + h.w, base);
        }
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#ffd2f7'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.45)';
        ctx.fillRect(x + h.w * .48, top + (h.side === 'ceiling' ? 8 : 7), 2, 10);
      } else if (h.type === 'saw') {
        ctx.save();
        ctx.translate(x + h.r, h.y);
        ctx.rotate(elapsed * 2.8);
        ctx.fillStyle = '#ff5fcb';
        ctx.strokeStyle = '#ffe0fa';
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

  function drawOrbsPadsPortals() {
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
      ctx.strokeStyle = p.mode === 'ship' ? '#60f5ff' : '#d27aff';
      ctx.lineWidth = 7; ctx.beginPath(); ctx.ellipse(0, 0, 27, 68, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#f2fbff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(0, 0, 15, 54, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }

  function drawPlayer() {
    for (let i = trailCount - 1; i >= 0; i--) {
      const t = trail[i];
      ctx.globalAlpha = (1 - i / trail.length) * .12;
      ctx.fillStyle = '#55efff';
      ctx.fillRect(t.x - 12, t.y - 12, 24, 24);
    }
    ctx.globalAlpha = 1;
    const cx = playerX + PLAYER_SIZE / 2;
    const cy = playerY + PLAYER_SIZE / 2;
    ctx.save(); ctx.translate(cx, cy);
    if (mode === 'cube') {
      const rotation = grounded ? Math.floor(elapsed * 7.5) * Math.PI / 2 : clamp(velocityY * .0007, -.75, .75);
      ctx.rotate(rotation);
      ctx.fillStyle = '#35ddff';
      ctx.fillRect(-PLAYER_SIZE / 2, -PLAYER_SIZE / 2, PLAYER_SIZE, PLAYER_SIZE);
      ctx.fillStyle = '#d9ffff'; ctx.fillRect(-PLAYER_SIZE / 2 + 3, -PLAYER_SIZE / 2 + 3, PLAYER_SIZE - 6, 5);
      ctx.strokeStyle = '#f0ffff'; ctx.lineWidth = 2; ctx.strokeRect(-PLAYER_SIZE / 2 + 1, -PLAYER_SIZE / 2 + 1, PLAYER_SIZE - 2, PLAYER_SIZE - 2);
      ctx.fillStyle = '#11234e'; ctx.fillRect(-9, -5, 6, 8); ctx.fillRect(4, -5, 6, 8);
      ctx.fillStyle = '#fff'; ctx.fillRect(-8, -4, 2, 3); ctx.fillRect(5, -4, 2, 3);
    } else {
      ctx.rotate(clamp(velocityY / 1150, -.5, .5));
      ctx.fillStyle = '#4ceaff'; ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(13, -15); ctx.lineTo(20, 0); ctx.lineTo(13, 15); ctx.closePath(); ctx.fill();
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
    ctx.strokeStyle = '#69fff0'; ctx.lineWidth = 8; ctx.beginPath(); ctx.ellipse(0, 0, 29, 75, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#d6a5ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, 0, 15, 57, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  function drawFps() {
    if (quality !== 'boost') return;
    ctx.fillStyle = 'rgba(180,220,255,.55)';
    ctx.font = '12px system-ui';
    ctx.fillText(Math.round(fpsValue) + ' FPS', viewW - 84, H - 19);
  }

  function render() {
    ctx.save();
    if (shake > 0 && gameState === 'run') {
      ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
    }
    drawBackground();
    drawFloor();
    drawHazards();
    drawOrbsPadsPortals();
    drawFinish();
    if (gameState !== 'dead') drawPlayer();
    drawParticles();
    drawFps();
    ctx.restore();
  }

  function frame(now) {
    if (!lastFrame) lastFrame = now;
    let delta = (now - lastFrame) / 1000;
    lastFrame = now;
    if (!Number.isFinite(delta) || delta < 0) delta = 0;
    delta = Math.min(delta, MAX_FRAME);
    if (gameState === 'run') {
      accumulator = Math.min(accumulator + delta, STEP * 5);
      let steps = 0;
      while (accumulator >= STEP && steps < 5) {
        update(STEP);
        accumulator -= STEP;
        steps++;
        if (gameState !== 'run') break;
      }
    } else {
      update(Math.min(delta, .033));
      accumulator = 0;
    }
    fpsFrames++;
    fpsElapsed += delta;
    if (fpsElapsed >= .6) {
      fpsValue = fpsFrames / fpsElapsed;
      fpsFrames = 0;
      fpsElapsed = 0;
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
      if (musicOn && activeAudio) activeAudio.play().catch(() => {});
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
    quality = quality === 'high' ? 'boost' : 'high';
    setCanvasSize(); saveSettings(); updateMenu();
    toast(quality === 'high' ? 'Графика HIGH' : 'Режим BOOST: меньше нагрузки');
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
    if (document.hidden && gameState === 'run') pauseGame();
  });
  window.addEventListener('resize', setCanvasSize, { passive: true });
  window.addEventListener('orientationchange', () => setTimeout(setCanvasSize, 120), { passive: true });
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
