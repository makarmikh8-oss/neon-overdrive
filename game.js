(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const canvas = $('gameCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  if (!ctx) {
    $('menuSubtitle').textContent = 'Не удалось создать графический контекст. Открой игру в Safari или обнови страницу.';
    return;
  }

  // Logical world: fixed physics step + render on the display refresh callback.
  const H = 720;
  const FLOOR = 584;
  const CEILING = 116;
  const PLAYER = 38;
  const STEP = 1 / 120;
  const MAX_STEPS_PER_FRAME = 8;
  const MAX_FRAME_DELTA = 0.075;
  const PARTICLE_MAX = 72;
  const STORAGE_KEY = 'neon-overdrive-v5-save';
  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const LEVELS = [
    {
      name: 'NEON DRIVE', bpm: 128, offset: 0.557, baseSpeed: 395, length: 28400,
      gravity: 2180, jump: 820, theme: 'city',
      colors: { bg1:'#07142d',bg2:'#17245a',grid:'#2e6590',accent:'#55efff',secondary:'#9a76ff',hazard:'#ff59c9',block:'#5156d8',player:'#39e8ff' },
      zones:[{x:0,m:1},{x:7200,m:1.07},{x:15100,m:1.14},{x:22200,m:1.22}],
      shipIn:6100, shipOut:12100
    },
    {
      name: 'VOLTAGE', bpm: 142, offset: 0.511, baseSpeed: 415, length: 29600,
      gravity: 2250, jump: 835, theme: 'reactor',
      colors: { bg1:'#160c2a',bg2:'#321846',grid:'#80523d',accent:'#ffbd61',secondary:'#bd65ff',hazard:'#ff637f',block:'#8749c9',player:'#ffd06a' },
      zones:[{x:0,m:1.02},{x:7300,m:1.10},{x:15800,m:1.19},{x:23000,m:1.27}],
      shipIn:6400, shipOut:12400
    },
    {
      name: 'OVERDRIVE', bpm: 154, offset: 1.207, baseSpeed: 440, length: 30800,
      gravity: 2320, jump: 850, theme: 'void',
      colors: { bg1:'#110a2b',bg2:'#30113b',grid:'#70416f',accent:'#ff62d0',secondary:'#54c8ff',hazard:'#ff527f',block:'#663fbe',player:'#ff8ce2' },
      zones:[{x:0,m:1.04},{x:7100,m:1.13},{x:16000,m:1.23},{x:23400,m:1.32}],
      shipIn:5900, shipOut:11900
    }
  ];

  let selectedLevel = 0;
  let selectedMode = 'classic'; // classic | practice | endless
  let quality = 'auto';
  let musicOn = true;
  let sfxOn = true;
  let gameState = 'menu'; // menu | run | pause | dead | won
  let playerMode = 'cube'; // cube | ship
  let world = 0;
  let playerX = 0;
  let playerY = FLOOR - PLAYER;
  let velocityY = 0;
  let grounded = true;
  let actionHeld = false;
  let jumpLock = 0;
  let levelTime = 0;
  let accumulator = 0;
  let lastFrame = 0;
  let rafId = 0;
  let gameSpeed = 1;
  let speedZoneIndex = 1;
  let portalPhase = 0;
  let shipGraceUntil = 0;
  let endlessSeed = 0x51f15e;
  let nextEndlessX = 0;
  let checkpointWorld = 0;
  let distanceBest = 0;
  let best = [0,0,0];
  let completed = [false,false,false];
  let progress = 0;
  let hudTimer = 0;
  let toastTimer = 0;
  let shake = 0;
  let beatPulse = 0;
  let beatPhase = 0;
  let beatCombo = 0;
  let beatText = '';
  let beatTextTimer = 0;
  let lastBeatIndex = -1;
  let activeAudio = null;
  let audioContext = null;
  let sfxOsc = null;
  let sfxGain = null;
  let lastSfxTime = 0;
  let fps = 0;
  let fpsAccum = 0;
  let fpsFrames = 0;
  let displayRate = 60;
  let refreshSamples = 0;
  let renderScale = 1;
  let lowFpsSeconds = 0;
  let scaleCooldown = 0;
  let logicalW = 1280;
  let cssW = 1;
  let cssH = 1;
  let dpr = 1;
  let bgCanvas = null;
  let bgW = 0;
  let bgLevel = -1;
  let jumpCount = 0;
  // Moving-window cursors keep endless mode bounded and collision/render loops short.
  let hazardStart = 0, orbStart = 0, padStart = 0;
  let shipAssistUntil = 0;

  const hazards = [];
  const orbs = [];
  const pads = [];
  const particles = Array.from({length:PARTICLE_MAX}, () => ({x:0,y:0,vx:0,vy:0,age:99,life:0,size:2,color:0}));
  let particleCursor = 0;
  const trail = Array.from({length:7}, () => ({x:0,y:0}));
  let trailCount = 0;
  const stars = Array.from({length:74}, (_,i) => ({x:((i*173.17+37)%1900),y:45+((i*97.31)%430),r:.7+(i%4)*.35,p:i*.73}));
  const music = [$('music0'),$('music1'),$('music2')];
  const paletteParticle = ['#5ef6ff','#a97aff','#ff64d4','#d6fdff','#ffe56b'];

  function loadSave() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!data) return;
      if (Array.isArray(data.best)) best = data.best.slice(0,3).map(v => clamp(Number(v)||0,0,100));
      if (Array.isArray(data.completed)) completed = data.completed.slice(0,3).map(Boolean);
      distanceBest = Math.max(0,Number(data.distanceBest)||0);
      musicOn = data.music !== false;
      sfxOn = data.sfx !== false;
      quality = data.quality === 'low' ? 'low' : data.quality === 'high' ? 'high' : 'auto';
    } catch (_) { /* storage may be unavailable */ }
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({best,completed,distanceBest,music:musicOn,sfx:sfxOn,quality})); }
    catch (_) { /* gameplay remains available without storage */ }
    updateLevelCards();
  }
  function updateLevelCards() {
    document.querySelectorAll('.level-card').forEach((el,i) => {
      const span = el.querySelector('.level-best span');
      if (span) span.textContent = best[i] + '%';
      el.classList.toggle('selected',i===selectedLevel);
    });
  }
  function toast(message) {
    const el = $('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'),1350);
  }
  function updateModeCards() {
    document.querySelectorAll('.mode-card').forEach(el => el.classList.toggle('selected',el.dataset.mode===selectedMode));
    const record=$('endlessRecord');
    if(record){record.style.display=selectedMode==='endless'?'block':'none';record.textContent='BEST DISTANCE · '+distanceBest.toLocaleString('ru-RU')+' m';}
  }
  function setState(next) {
    gameState = next;
    const running = next === 'run';
    $('screen').classList.toggle('hidden',running);
    $('hud').classList.toggle('show',running || next==='pause');
    $('pauseBtn').style.display = running || next==='pause' ? 'grid' : 'none';
    $('menuBtn').style.display = next==='menu' ? 'none' : 'inline-block';
  }

  function updateMenu() {
    const title = $('menuTitle');
    const subtitle = $('menuSubtitle');
    if (gameState==='dead') {
      $('menuEyebrow').textContent = 'ATTEMPT FAILED · ' + progress + '%';
      title.innerHTML = 'TRY <span>AGAIN</span>';
      subtitle.textContent = selectedMode==='practice' && checkpointWorld>0 ? 'Падение! Можно продолжить с последней контрольной точки или начать заново.' : 'Столкновение. Удерживай касание для серии прыжков и попробуй снова.';
      $('playBtn').textContent = selectedMode==='practice' && checkpointWorld>0 ? 'С ЧЕКПОИНТА ↻' : 'ПОВТОРИТЬ ↻';
    } else if (gameState==='won') {
      $('menuEyebrow').textContent = 'LEVEL COMPLETED · 100%';
      title.innerHTML = 'LEVEL <span>COMPLETE!</span>';
      subtitle.textContent = 'Уровень пройден. Выбирай следующий или попробуй пройти без ошибок.';
      $('playBtn').textContent = 'ИГРАТЬ ЕЩЁ ▶';
    } else if (gameState==='pause') {
      $('menuEyebrow').textContent = 'GAME PAUSED';
      title.innerHTML = 'GAME <span>PAUSED</span>';
      subtitle.textContent = 'Игра на паузе. Продолжай с того же места.';
      $('playBtn').textContent = 'ПРОДОЛЖИТЬ ▶';
    } else {
      $('menuEyebrow').textContent = 'ORIGINAL RHYTHM PLATFORMER';
      title.innerHTML = 'NEON <span>OVERDRIVE</span>';
      subtitle.textContent = 'Три неоновых мира, музыка под ритм, куб, корабль и динамические скоростные секции.';
      $('playBtn').textContent = 'ИГРАТЬ ▶';
    }
    const menuChoice = gameState==='menu' || gameState==='won';
    $('levelGrid').style.display = menuChoice ? 'grid' : 'none';
    $('modeGrid').style.display = menuChoice ? 'grid' : 'none';
    $('musicBtn').textContent = musicOn ? '♫ МУЗЫКА: ВКЛ.' : '♫ МУЗЫКА: ВЫКЛ.';
    $('sfxBtn').textContent = sfxOn ? '◈ ЭФФЕКТЫ: ВКЛ.' : '◈ ЭФФЕКТЫ: ВЫКЛ.';
    $('qualityBtn').textContent = quality==='auto' ? '✦ ГРАФИКА: AUTO' : quality==='low' ? '✧ ГРАФИКА: LOW' : '✦ ГРАФИКА: HIGH';
    $('musicBtn').setAttribute('aria-pressed',String(musicOn));
    $('sfxBtn').setAttribute('aria-pressed',String(sfxOn));
    $('qualityBtn').setAttribute('aria-pressed',String(quality!=='low'));
    updateLevelCards(); updateModeCards();
  }

  function setCanvasSize() {
    const r = canvas.getBoundingClientRect();
    const nw = Math.max(1,r.width), nh = Math.max(1,r.height);
    cssW = nw; cssH = nh;
    logicalW = Math.max(1120,nh>0 ? nw/nh*H : 1280);
    let cap = quality==='low' ? 1 : quality==='high' ? 1.4 : 1.22;
    if (quality==='auto') cap *= renderScale;
    const ndpr = Math.min(window.devicePixelRatio || 1,cap);
    const cw = Math.max(1,Math.round(nw*ndpr));
    const ch = Math.max(1,Math.round(nh*ndpr));
    const changed = canvas.width!==cw || canvas.height!==ch || bgW!==Math.ceil(logicalW) || bgLevel!==selectedLevel;
    dpr = ndpr;
    if (canvas.width!==cw || canvas.height!==ch) { canvas.width=cw; canvas.height=ch; }
    ctx.setTransform(cw/logicalW,0,0,ch/H,0,0);
    ctx.imageSmoothingEnabled = quality!=='low';
    playerX = clamp(logicalW*.265,300,450);
    if (changed) buildBackground();
  }

  function addSpike(x,n=1,gap=5,side='floor',scale=1) {
    for (let i=0;i<n;i++) hazards.push({type:'spike',x:x+i*(38+gap),w:38,h:43*scale,side});
  }
  function addBlock(x,h=62,w=48,y=null) { hazards.push({type:'block',x,w,h,y}); }
  function addSaw(x,y,r=26,amp=0) { hazards.push({type:'saw',x,y,baseY:y,amp,phase:(x%997)*.012,r,w:r*2,h:r*2}); }
  function addOrb(x,y=FLOOR-150) { orbs.push({x,y,r:18,used:false,phase:(x%131)*.04}); }
  function addPad(x) { pads.push({x,w:42,used:false}); }
  function addWall(x,gapY,gapH=220,w=52) {
    const topH = Math.max(0,gapY-CEILING);
    const lowerY = gapY+gapH;
    const lowerH = Math.max(0,FLOOR-lowerY);
    if (topH>0) addBlock(x,topH,w,CEILING);
    if (lowerH>0) addBlock(x,lowerH,w,lowerY);
  }

  function buildLevel(index) {
    hazards.length=0; orbs.length=0; pads.length=0;
    hazardStart=0; orbStart=0; padStart=0;
    const L=LEVELS[index], si=L.shipIn, so=L.shipOut;
    if (index===0) {
      addSpike(850); addSpike(1430,2); addBlock(2220,58); addSpike(2730,2); addSpike(3360,3);
      addSaw(3990,532,25); addOrb(4550,435); addSpike(4820,3); addPad(5520); addSpike(5810,3);
      addBlock(6430,70); addSpike(6900,2);
      portalsIn(si);
      // A wide, obstacle-free flight tutorial gives the player time to learn hold/release.
      addWall(si+1960,255,235); addSaw(si+2630,350,24,24);
      addWall(si+3290,300,225); addSpike(si+3970,1,3,'ceiling',1.2);
      addWall(si+4630,250,230); addSaw(si+5300,355,24,30); addWall(si+5740,300,225);
      portalsOut(so);
      addSpike(so+530,2); addBlock(so+1110,65); addSpike(so+1650,3); addSaw(so+2250,531,27);
      addSpike(so+2780,2); addPad(so+3370); addSpike(so+3660,3); addBlock(so+4300,78);
      addSpike(so+4840,3); addOrb(so+5480,426); addSpike(so+5760,3); addSpike(so+6460,2);
      addBlock(so+7040,82); addSpike(so+7590,3); addSaw(so+8240,531,28); addSpike(so+8800,2);
      addBlock(so+9380,84); addSpike(so+9930,3); addPad(so+10500); addSpike(so+10780,3);
      addBlock(so+11400,90); addSpike(so+11940,3); addSpike(so+12550,2); addSaw(so+13150,530,28);
      addSpike(so+13700,3);
    } else if (index===1) {
      addSpike(780,2); addBlock(1480,58); addSpike(2030,3); addSaw(2750,530,25);
      addSpike(3250,2); addOrb(3800,438); addSpike(4070,3); addPad(4820); addSpike(5100,3);
      addBlock(5890,75); addSpike(6310,2); addSaw(6930,530,26); addSpike(7250,2);
      portalsIn(si);
      addWall(si+1900,280,230); addWall(si+2550,225,230); addSpike(si+3200,1,2,'floor',1.2);
      addSaw(si+3650,350,25,26); addWall(si+4200,305,225); addSpike(si+4800,1,2,'ceiling',1.2);
      addWall(si+5350,240,230); addSaw(si+5880,345,25,28);
      portalsOut(so);
      addSpike(so+470,3); addBlock(so+1060,72); addSpike(so+1560,2); addSaw(so+2160,530,28);
      addSpike(so+2680,3); addOrb(so+3250,426); addSpike(so+3510,3); addPad(so+4110);
      addSpike(so+4400,3); addBlock(so+5010,84); addSpike(so+5540,2); addSaw(so+6140,530,28);
      addSpike(so+6660,3); addBlock(so+7310,88); addSpike(so+7840,3); addOrb(so+8450,428);
      addSpike(so+8720,3); addSpike(so+9380,2); addBlock(so+9970,90); addSpike(so+10500,3);
      addPad(so+11080); addSpike(so+11370,3); addBlock(so+12010,92); addSpike(so+12520,3);
      addSaw(so+13150,530,29); addSpike(so+13660,3);
    } else {
      addSpike(730,2); addSpike(1390,3); addBlock(2070,64); addSaw(2700,530,26);
      addSpike(3220,3); addOrb(3790,424); addSpike(4050,3); addPad(4740); addSpike(5030,3);
      addBlock(5800,80); addSpike(6220,2); addSaw(6780,530,28); addSpike(7110,3);
      portalsIn(si);
      addWall(si+1850,265,215); addSaw(si+2470,345,25,30); addWall(si+3000,315,205);
      addSpike(si+3580,1,2,'ceiling',1.3); addWall(si+4110,230,220); addWall(si+4680,305,215);
      addSaw(si+5280,350,27,34); addWall(si+5810,260,220);
      portalsOut(so);
      addSpike(so+420,3); addBlock(so+1000,76); addSpike(so+1510,3); addSaw(so+2100,531,29);
      addSpike(so+2620,3); addOrb(so+3200,423); addSpike(so+3470,3); addPad(so+4080);
      addSpike(so+4370,3); addBlock(so+4990,88); addSpike(so+5510,3); addSaw(so+6120,530,30);
      addSpike(so+6650,3); addBlock(so+7310,92); addSpike(so+7830,3); addOrb(so+8430,425);
      addSpike(so+8710,3); addSpike(so+9360,3); addBlock(so+9970,95); addSpike(so+10500,3);
      addPad(so+11090); addSpike(so+11380,3); addBlock(so+12020,96); addSpike(so+12550,3);
      addSaw(so+13170,530,31); addSpike(so+13700,3);
    }
    hazards.sort((a,b)=>a.x-b.x);
    orbs.sort((a,b)=>a.x-b.x);
    pads.sort((a,b)=>a.x-b.x);
    function portalsIn(x){ L.shipIn=x; }
    function portalsOut(x){ L.shipOut=x; }
    portalPhase=0;
    nextEndlessX = L.length + 350;
  }

  function resetDynamicObjects() {
    for (let i=0;i<orbs.length;i++) orbs[i].used=false;
    for (let i=0;i<pads.length;i++) pads[i].used=false;
    for (let i=0;i<particles.length;i++) particles[i].life=0;
    trailCount=0; particleCursor=0;
  }

  function initSfx() {
    if (audioContext || !sfxOn) return;
    try {
      const AC=window.AudioContext||window.webkitAudioContext;
      if (!AC) return;
      audioContext=new AC();
      sfxOsc=audioContext.createOscillator();
      sfxGain=audioContext.createGain();
      sfxOsc.type='triangle';
      sfxOsc.frequency.value=440;
      sfxGain.gain.value=0;
      sfxOsc.connect(sfxGain);sfxGain.connect(audioContext.destination);sfxOsc.start();
    } catch (_) { audioContext=null;sfxOsc=null;sfxGain=null; }
  }
  function sfx(kind) {
    if (!sfxOn) return;
    const now=performance.now();
    if (now-lastSfxTime<42 && kind!=='death') return;
    lastSfxTime=now;
    initSfx();
    if (!audioContext || !sfxOsc || !sfxGain) return;
    if (audioContext.state==='suspended') audioContext.resume().catch(()=>{});
    const t=audioContext.currentTime;
    const freqs={jump:510,orb:880,pad:680,portal:740,perfect:1040,speed:620,death:115,win:990};
    const f=freqs[kind]||440;
    try {
      sfxGain.gain.cancelScheduledValues(t);
      sfxOsc.frequency.cancelScheduledValues(t);
      sfxOsc.frequency.setValueAtTime(f,t);
      sfxGain.gain.setValueAtTime(.0001,t);
      sfxGain.gain.linearRampToValueAtTime(kind==='death'?.055:.025,t+.008);
      sfxOsc.frequency.exponentialRampToValueAtTime(Math.max(50,f*(kind==='death'?.42:1.35)),t+.075);
      sfxGain.gain.exponentialRampToValueAtTime(.0001,t+(kind==='death'?.2:.12));
    } catch (_) { /* Audio effects must never interrupt the simulation. */ }
  }
  function stopMusic(reset=false) {
    for (const a of music) {
      if (!a) continue;
      try { a.pause(); if (reset) a.currentTime=0; } catch (_) {}
    }
    activeAudio=null;
  }
  function startMusic() {
    stopMusic(true);
    if (!musicOn) return;
    const a=music[selectedLevel];
    if (!a) return;
    activeAudio=a;
    a.volume=.63;
    const p=a.play();
    if (p && p.catch) p.catch(()=>toast('Нажми «ИГРАТЬ» ещё раз для запуска музыки'));
  }
  function resumeMusic() {
    if (!musicOn || !activeAudio) return;
    const p=activeAudio.play();
    if (p && p.catch) p.catch(()=>toast('Музыка заблокирована iOS. Нажми кнопку музыки в меню.'));
  }

  function emit(x,y,color,count,power=1) {
    const n=Math.min(count,PARTICLE_MAX);
    for(let i=0;i<n;i++){
      const p=particles[particleCursor];particleCursor=(particleCursor+1)%PARTICLE_MAX;
      const a=((particleCursor*2.399963)+levelTime*1.7)%TAU;
      const speed=(65+((particleCursor*37)%175))*power;
      p.x=x;p.y=y;p.vx=Math.cos(a)*speed;p.vy=Math.sin(a)*speed;
      p.life=.28+((particleCursor*13)%43)/100;p.age=0;p.size=1.5+((particleCursor*7)%28)/10;p.color=color;
    }
  }
  function beatInfo() {
    const L=LEVELS[selectedLevel];
    const t=activeAudio && !activeAudio.paused && Number.isFinite(activeAudio.currentTime) ? activeAudio.currentTime : levelTime;
    const b=(t-(activeAudio?L.offset:0))*L.bpm/60;
    if(b<0)return {phase:0,index:-1,grade:'OFF'};
    const phase=b-Math.floor(b);
    const dist=Math.min(phase,1-phase)*60/L.bpm;
    return {phase,index:Math.floor(b),grade:dist<.095?'PERFECT':dist<.17?'GOOD':'OFF'};
  }
  function registerBeat() {
    const info=beatInfo();
    if(info.grade==='OFF'){beatCombo=0;beatText='';return;}
    beatCombo++;beatText=info.grade+'  ×'+beatCombo;beatTextTimer=.48;
    beatPulse=info.grade==='PERFECT'?1:.72;
    if(info.grade==='PERFECT'){emit(playerX+PLAYER/2,playerY+PLAYER/2,4,8,.7);sfx('perfect');}
  }

  function tryOrb() {
    const px=world+playerX+PLAYER/2,py=playerY+PLAYER/2;
    for(let i=orbStart;i<orbs.length;i++){
      const o=orbs[i];
      if(o.used || o.x<px-90 || o.x>px+105)continue;
      if(Math.abs(o.y-py)<145){
        o.used=true;velocityY=-980;grounded=false;jumpLock=.10;
        emit(playerX+PLAYER/2,playerY+PLAYER/2,4,12,1);
        registerBeat();sfx('orb');return true;
      }
    }
    return false;
  }
  function jump(force=false) {
    if(gameState!=='run' || playerMode!=='cube' || !grounded || jumpLock>0)return false;
    velocityY=-LEVELS[selectedLevel].jump;grounded=false;jumpLock=.105;jumpCount++;
    registerBeat();sfx('jump');
    emit(playerX+PLAYER/2,playerY+PLAYER-2,0,5,.45);
    return true;
  }
  function inputDown() {
    if(gameState!=='run')return;
    if(actionHeld)return;
    actionHeld=true;
    if(playerMode==='cube'){
      if(!tryOrb()) jump();
    }
  }
  function inputUp() { actionHeld=false; }

  function spikeSurface(h,x) {
    const ratio=clamp(Math.abs(x-(h.x+h.w*.5))/(h.w*.5),0,1);
    const rise=h.h*(1-ratio);
    return h.side==='ceiling'?CEILING+rise:FLOOR-rise;
  }
  function circleRect(cx,cy,r,rx,ry,rw,rh) {
    const nx=clamp(cx,rx,rx+rw),ny=clamp(cy,ry,ry+rh);
    const dx=cx-nx,dy=cy-ny;return dx*dx+dy*dy<r*r;
  }
  function checkCollision() {
    // Slightly inset hitbox avoids unfair edge hits on triangular spikes.
    const px=world+playerX+6,py=playerY+6,pw=PLAYER-12,ph=PLAYER-12,right=px+pw;
    for(let i=hazardStart;i<hazards.length;i++){
      const h=hazards[i];
      if(h.x>right+5)break;
      if(h.x+h.w<px-5)continue;
      if(h.type==='block'){
        const hy=h.y===null?FLOOR-h.h:h.y;
        if(right>h.x+4 && px<h.x+h.w-4 && py+ph>hy+4 && py<hy+h.h-4)return true;
      }else if(h.type==='spike'){
        const left=Math.max(px+3,h.x+3),rgt=Math.min(right-3,h.x+h.w-3);
        if(rgt<=left)continue;
        const mid=(left+rgt)*.5;
        const y1=spikeSurface(h,left),y2=spikeSurface(h,mid),y3=spikeSurface(h,rgt);
        if(h.side==='ceiling'){
          if(py<y1-2 || py<y2-2 || py<y3-2)return true;
        }else if(py+ph>y1+2 || py+ph>y2+2 || py+ph>y3+2)return true;
      }else if(h.type==='saw'){
        if(circleRect(h.x+h.r,h.y,h.r*.72,px,py,pw,ph))return true;
      }
    }
    return false;
  }

  function updatePortals() {
    const L=LEVELS[selectedLevel],px=world+playerX+PLAYER/2;
    if(portalPhase===0 && px>=L.shipIn){
      portalPhase=1;playerMode='ship';playerY=335;velocityY=0;grounded=false;shipGraceUntil=L.shipIn+2250;shipAssistUntil=L.shipIn+2050;
      beatPulse=1;sfx('portal');emit(playerX+PLAYER/2,playerY+PLAYER/2,1,14,1);toast('SHIP · УДЕРЖИВАЙ ДЛЯ ПОДЪЁМА');
    }else if(portalPhase===1 && px>=L.shipOut){
      portalPhase=2;playerMode='cube';playerY=FLOOR-PLAYER;velocityY=0;grounded=true;jumpLock=0;
      beatPulse=1;sfx('portal');emit(playerX+PLAYER/2,playerY+PLAYER/2,1,14,1);toast('CUBE MODE · УДЕРЖИВАЙ ДЛЯ АВТОПРЫЖКОВ');
    }
  }
  function updateSpeed() {
    const zones=LEVELS[selectedLevel].zones;
    const px=world+playerX;
    while(speedZoneIndex<zones.length && px>=zones[speedZoneIndex].x){
      gameSpeed=zones[speedZoneIndex].m;speedZoneIndex++;
      beatPulse=1;emit(playerX+PLAYER/2,playerY+PLAYER/2,1,12,.8);sfx('speed');
      toast('SPEED UP  ×'+gameSpeed.toFixed(2));
    }
  }
  function updateCheckpoint() {
    if(selectedMode!=='practice')return;
    const L=LEVELS[selectedLevel];
    const progressWorld=Math.floor(((world+playerX)/L.length)*5)*L.length/5;
    const cameraCheckpoint=Math.max(0,progressWorld-playerX);
    if(progressWorld>=L.length*.2 && cameraCheckpoint>checkpointWorld+1 && progressWorld<L.length){
      checkpointWorld=cameraCheckpoint;
      toast('CHECKPOINT · '+Math.floor(progressWorld/L.length*100)+'%');
      emit(playerX+PLAYER/2,FLOOR-80,1,8,.65);
    }
  }
  function addEndlessBatch() {
    const x=nextEndlessX;
    endlessSeed=(endlessSeed*1664525+1013904223)>>>0;
    const type=(endlessSeed>>>16)%5;
    const gap=470+((endlessSeed>>>8)%170);
    if(type===0)addSpike(x,1+((endlessSeed>>>4)%2));
    else if(type===1){addSpike(x,2);addOrb(x+190,FLOOR-((endlessSeed%2)?145:175));}
    else if(type===2){addBlock(x,54+((endlessSeed>>>9)%30));addSpike(x+gap,1);}
    else if(type===3){addSaw(x+30,520,24);addSpike(x+gap,2);}
    else {addPad(x);addSpike(x+260,2);}
    nextEndlessX=x+gap+390;
  }

  function killPlayer() {
    if(gameState!=='run')return;
    inputUp();shake=7;sfx('death');stopMusic(false);
    progress=Math.floor(clamp((world+playerX)/LEVELS[selectedLevel].length*100,0,100));
    if(selectedMode==='endless')distanceBest=Math.max(distanceBest,Math.floor(world/100));
    else best[selectedLevel]=Math.max(best[selectedLevel],progress);
    save();setState('dead');updateMenu();
  }
  function winLevel() {
    if(gameState!=='run')return;
    progress=100;best[selectedLevel]=100;completed[selectedLevel]=true;
    save();sfx('win');stopMusic(false);setState('won');updateMenu();
  }

  function prunePastObjects() {
    const cutoff=world+playerX-260;
    while(hazardStart<hazards.length && hazards[hazardStart].x+hazards[hazardStart].w<cutoff)hazardStart++;
    while(orbStart<orbs.length && orbs[orbStart].x+orbs[orbStart].r<cutoff)orbStart++;
    while(padStart<pads.length && pads[padStart].x+pads[padStart].w<cutoff)padStart++;
    // Compact occasionally, not every frame. This prevents Endless mode from growing without bound.
    if(hazardStart>=24){hazards.splice(0,hazardStart);hazardStart=0;}
    if(orbStart>=16){orbs.splice(0,orbStart);orbStart=0;}
    if(padStart>=16){pads.splice(0,padStart);padStart=0;}
  }
  function updateMovingHazards() {
    const end=world+logicalW+120;
    for(let i=hazardStart;i<hazards.length;i++){
      const h=hazards[i];
      if(h.x>end)break;
      if(h.type==='saw' && h.amp)h.y=h.baseY+Math.sin(levelTime*2.15+h.phase)*h.amp;
    }
  }

  function update(dt) {
    levelTime+=dt;
    if(gameState!=='run'){
      beatPulse=Math.max(0,beatPulse-dt*2.5);
      return;
    }
    const L=LEVELS[selectedLevel];
    if(jumpLock>0)jumpLock=Math.max(0,jumpLock-dt);
    if(beatTextTimer>0)beatTextTimer-=dt;
    beatPulse=Math.max(0,beatPulse-dt*2.8);
    const info=beatInfo();beatPhase=info.phase;
    if(info.index!==-1 && info.index!==lastBeatIndex){lastBeatIndex=info.index;beatPulse=1;}
    world += L.baseSpeed*gameSpeed*1.03*dt;
    updateMovingHazards();
    updateSpeed();
    updatePortals();

    if(playerMode==='cube'){
      velocityY += L.gravity*dt;
      playerY += velocityY*dt;
      if(playerY>=FLOOR-PLAYER){
        playerY=FLOOR-PLAYER;velocityY=0;
        const landed=!grounded;grounded=true;
        // Geometry Dash-style hold: one fresh jump after each landing, with a cooldown.
        if(actionHeld && landed && jumpLock<=0)jump(true);
      }else grounded=false;
      const px=world+playerX+PLAYER/2;
      for(let i=padStart;i<pads.length;i++){
        const p=pads[i];
        if(!p.used && px>=p.x && px<=p.x+p.w+PLAYER*.45 && grounded){
          p.used=true;velocityY=-1050;grounded=false;jumpLock=.12;sfx('pad');emit(playerX+PLAYER/2,FLOOR-8,0,10,.8);
        }
      }
    }else{
      // A forgiving ship flight curve: holding rises; releasing falls. Clamp away from instant boundary deaths.
      const shipX=world+playerX+PLAYER/2;
      if(!actionHeld && shipX<shipAssistUntil){
        const center=360, error=center-(playerY+PLAYER/2);
        velocityY=clamp(velocityY+error*5.2*dt,-210,210);
      }else{
        const accel=actionHeld?-1550:900;
        velocityY=clamp(velocityY+accel*dt,-330,330);
      }
      playerY += velocityY*dt;
      if(shipX<shipGraceUntil){
        // Intro flight corridor: soft limits prevent an immediate death while learning the ship.
        if(playerY<300){playerY=300;velocityY=Math.max(0,velocityY);}
        if(playerY>420){playerY=420;velocityY=Math.min(0,velocityY);}
      }else if(playerY<CEILING+13 || playerY>FLOOR-PLAYER-2){killPlayer();return;}
    }

    if(checkCollision()){killPlayer();return;}
    prunePastObjects();
    updateCheckpoint();
    progress=Math.floor(clamp((world+playerX)/L.length*100,0,100));
    if(selectedMode==='endless'){
      while(world+logicalW+1100>nextEndlessX)addEndlessBatch();
      distanceBest=Math.max(distanceBest,Math.floor(world/100));
    }else if(world+playerX>=L.length){winLevel();return;}

    // Fixed-size trail and particle pools: no array/object allocation in the frame loop.
    for(let i=trail.length-1;i>0;i--){trail[i].x=trail[i-1].x;trail[i].y=trail[i-1].y;}
    trail[0].x=playerX+PLAYER/2;trail[0].y=playerY+PLAYER/2;trailCount=Math.min(trail.length,trailCount+1);
    for(let i=0;i<particles.length;i++){
      const p=particles[i];if(p.age<p.life){p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=380*dt;}
    }
    shake=Math.max(0,shake-dt*22);
    hudTimer+=dt;
    if(hudTimer>.1){updateHud();hudTimer=0;}
  }

  function updateHud() {
    const L=LEVELS[selectedLevel];
    $('hudLevel').textContent=selectedMode==='endless'?L.name+' · ENDLESS':L.name;
    $('hudBeat').textContent=playerMode==='ship'?'SHIP · HOLD ↑ / RELEASE ↓':beatTextTimer>0?beatText:(beatCombo>1?'COMBO ×'+beatCombo:'HIT THE BEAT');
    $('hudSpeed').textContent='×'+gameSpeed.toFixed(2);
    $('hudPercent').textContent=selectedMode==='endless'?Math.floor(world/100)+' m':progress+'%';
    $('progressFill').style.width=(selectedMode==='endless'?(world/140)%100:progress)+'%';
    $('hudFps').textContent=Math.round(fps)+' FPS';
  }

  function buildBackground() {
    const L=LEVELS[selectedLevel];
    const c=document.createElement('canvas');c.width=Math.max(1,Math.ceil(logicalW));c.height=H;
    const b=c.getContext('2d',{alpha:false});
    if(!b)return;
    const g=b.createLinearGradient(0,0,0,H);g.addColorStop(0,L.colors.bg1);g.addColorStop(.68,L.colors.bg2);g.addColorStop(1,'#070916');
    b.fillStyle=g;b.fillRect(0,0,c.width,H);
    b.strokeStyle=L.colors.grid;b.lineWidth=1;
    for(let x=0;x<c.width;x+=76){b.beginPath();b.moveTo(x,0);b.lineTo(x,FLOOR);b.stroke();}
    for(let y=55;y<FLOOR;y+=66){b.beginPath();b.moveTo(0,y);b.lineTo(c.width,y);b.stroke();}
    if(L.theme==='city'){
      for(let i=0;i<22;i++){
        const x=i*102-18,h=48+(i*47)%140;b.fillStyle='rgba(25,49,105,.8)';b.fillRect(x,FLOOR-h,70,h);
        b.strokeStyle='rgba(79,170,255,.25)';b.strokeRect(x,FLOOR-h,70,h);
        b.fillStyle='rgba(92,232,255,.28)';for(let yy=FLOOR-h+13;yy<FLOOR-9;yy+=20){b.fillRect(x+12,yy,5,7);b.fillRect(x+32,yy,5,7);b.fillRect(x+52,yy,5,7);}
      }
    }else if(L.theme==='reactor'){
      for(let i=0;i<13;i++){
        const x=i*145+10,h=125+(i*59)%170;b.fillStyle='rgba(72,38,103,.62)';b.fillRect(x,FLOOR-h,78,h);
        b.strokeStyle='rgba(255,178,92,.42)';b.lineWidth=2;b.strokeRect(x,FLOOR-h,78,h);
        b.fillStyle='rgba(255,191,91,.3)';b.fillRect(x+10,FLOOR-h+17,58,4);b.fillRect(x+10,FLOOR-h+32,58,3);
        b.beginPath();b.arc(x+39,FLOOR-h+65,17,0,TAU);b.stroke();
      }
    }else{
      for(let i=0;i<18;i++){
        const x=i*112-30,p=250+(i*37)%140;b.fillStyle='rgba(60,25,99,.58)';b.beginPath();b.moveTo(x,FLOOR);b.lineTo(x+58,p);b.lineTo(x+132,FLOOR);b.fill();
        b.strokeStyle='rgba(255,93,207,.25)';b.lineWidth=2;b.stroke();
      }
    }
    for(let i=0;i<stars.length;i++){const s=stars[i],x=s.x%c.width;b.globalAlpha=.22+(i%5)*.11;b.fillStyle=i%4===0?L.colors.accent:'#d6edff';b.fillRect(x,s.y,s.r+.4,s.r+.4);}
    b.globalAlpha=1;bgCanvas=c;bgW=c.width;bgLevel=selectedLevel;
  }
  function drawBackground() {
    if(!bgCanvas||bgW!==Math.ceil(logicalW)||bgLevel!==selectedLevel)buildBackground();
    if(bgCanvas)ctx.drawImage(bgCanvas,0,0,logicalW,H);else{ctx.fillStyle='#080d25';ctx.fillRect(0,0,logicalW,H);}
    const col=LEVELS[selectedLevel].colors;
    const pulse=.025+beatPulse*.09;
    if(pulse>.035){ctx.globalAlpha=Math.min(.38,pulse);ctx.fillStyle=col.accent;ctx.fillRect(0,0,logicalW,FLOOR);ctx.globalAlpha=1;}
    const drift=(world*.035)%(logicalW+230);ctx.strokeStyle=col.secondary+'42';ctx.lineWidth=2;
    for(let i=0;i<3;i++){const x=((i*330-drift)%(logicalW+230)+logicalW+230)%(logicalW+230)-100;ctx.beginPath();ctx.moveTo(x,125+i*70);ctx.lineTo(x+180,55+i*70);ctx.stroke();}
    // Beat bars are deterministic and cheap; the music clock drives their pulse.
    const barW=logicalW/28,base=FLOOR-12;
    for(let i=0;i<28;i++){
      const v=.12+.34*(.5+.5*Math.sin(i*1.71+beatPhase*TAU));
      const bh=5+v*(9+beatPulse*15);ctx.fillStyle=i%4===0?col.accent:col.secondary;ctx.globalAlpha=.2+v*.45;
      ctx.fillRect(i*barW+2,base-bh,Math.max(1,barW-4),bh);
    }
    ctx.globalAlpha=1;
  }
  function drawFloor() {
    const C=LEVELS[selectedLevel].colors;
    ctx.fillStyle=LEVELS[selectedLevel].theme==='reactor'?'#211639':LEVELS[selectedLevel].theme==='void'?'#1c1236':'#101b3b';
    ctx.fillRect(0,FLOOR,logicalW,H-FLOOR);
    ctx.fillStyle=C.accent+'29';ctx.fillRect(0,FLOOR,logicalW,3);
    ctx.strokeStyle=C.accent+'35';ctx.lineWidth=1;
    const off=(world*.72)%52;for(let x=-off;x<logicalW;x+=52){ctx.beginPath();ctx.moveTo(x,FLOOR+4);ctx.lineTo(x-25,H);ctx.stroke();}
    if(playerMode==='ship'){
      ctx.fillStyle='rgba(62,202,255,.08)';ctx.fillRect(0,CEILING-3,logicalW,3);
      ctx.fillStyle='rgba(22,31,68,.65)';ctx.fillRect(0,0,logicalW,CEILING-4);
      ctx.strokeStyle='rgba(70,219,255,.25)';ctx.beginPath();ctx.moveTo(0,CEILING);ctx.lineTo(logicalW,CEILING);ctx.stroke();
    }
    ctx.fillStyle=C.accent;ctx.fillRect(0,FLOOR-2,logicalW,3);
  }
  function drawHazards() {
    const C=LEVELS[selectedLevel].colors;
    for(let i=hazardStart;i<hazards.length;i++){
      const h=hazards[i],x=h.x-world;if(x<-90)continue;if(x>logicalW+90)break;
      if(h.type==='block'){
        const y=h.y===null?FLOOR-h.h:h.y;
        ctx.fillStyle=C.block;ctx.fillRect(x,y,h.w,h.h);
        ctx.fillStyle=C.secondary;ctx.fillRect(x+2,y+2,h.w-4,4);
        ctx.fillStyle='rgba(10,18,53,.72)';ctx.fillRect(x+7,y+12,Math.max(6,h.w-14),Math.max(6,h.h-19));
        ctx.strokeStyle='#e9eaff';ctx.lineWidth=1.5;ctx.strokeRect(x+.75,y+.75,h.w-1.5,h.h-1.5);
      }else if(h.type==='spike'){
        const top=h.side==='ceiling'?CEILING: FLOOR-h.h,base=h.side==='ceiling'?CEILING+h.h:FLOOR;
        ctx.fillStyle=C.hazard;ctx.beginPath();ctx.moveTo(x,base);ctx.lineTo(x+h.w*.5,top);ctx.lineTo(x+h.w,base);ctx.closePath();ctx.fill();
        ctx.strokeStyle='#fff0fa';ctx.lineWidth=1.25;ctx.stroke();
      }else if(h.type==='saw'){
        ctx.save();ctx.translate(x+h.r,h.y);ctx.rotate(levelTime*2.4);ctx.fillStyle=C.hazard;ctx.strokeStyle='#fff0fb';ctx.lineWidth=2;
        ctx.beginPath();for(let k=0;k<12;k++){const a=k/12*TAU,r=k%2===0?h.r*1.12:h.r*.73,xx=Math.cos(a)*r,yy=Math.sin(a)*r;if(k===0)ctx.moveTo(xx,yy);else ctx.lineTo(xx,yy);}ctx.closePath();ctx.fill();ctx.stroke();
        ctx.fillStyle='#171d49';ctx.beginPath();ctx.arc(0,0,h.r*.32,0,TAU);ctx.fill();ctx.restore();
      }
    }
  }
  function drawObjects() {
    const C=LEVELS[selectedLevel].colors;
    for(let i=orbStart;i<orbs.length;i++){
      const o=orbs[i];if(o.used)continue;const x=o.x-world;if(x<-45)continue;if(x>logicalW+45)break;
      const pulse=1+.07*Math.sin(levelTime*6+o.phase);ctx.save();ctx.translate(x,o.y);ctx.scale(pulse,pulse);
      ctx.fillStyle='#ffd94d';ctx.strokeStyle='#fff4a8';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,o.r,0,TAU);ctx.fill();ctx.stroke();
      ctx.fillStyle='#fff8d5';ctx.beginPath();ctx.arc(0,0,5,0,TAU);ctx.fill();ctx.restore();
    }
    for(let i=padStart;i<pads.length;i++){
      const p=pads[i];if(p.used)continue;const x=p.x-world;if(x<-50)continue;if(x>logicalW+50)break;
      ctx.fillStyle=C.accent;ctx.fillRect(x,FLOOR-8,p.w,8);ctx.strokeStyle='#eaffff';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(x+5,FLOOR-11);ctx.lineTo(x+p.w/2,FLOOR-23);ctx.lineTo(x+p.w-5,FLOOR-11);ctx.stroke();
    }
    const L=LEVELS[selectedLevel];
    for(const xw of [L.shipIn,L.shipOut]){
      const x=xw-world;if(x<-55||x>logicalW+55)continue;ctx.strokeStyle=xw===L.shipIn?C.accent:C.secondary;ctx.lineWidth=6;
      ctx.beginPath();ctx.ellipse(x,350,24,66,0,0,TAU);ctx.stroke();ctx.strokeStyle='#efffff';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,350,13,51,0,0,TAU);ctx.stroke();
    }
  }
  function drawPlayer() {
    const C=LEVELS[selectedLevel].colors;
    for(let i=trailCount-1;i>=0;i--){const t=trail[i];ctx.globalAlpha=(1-i/trail.length)*.13;ctx.fillStyle=C.player;ctx.fillRect(t.x-10,t.y-10,20,20);}
    ctx.globalAlpha=1;
    const cx=playerX+PLAYER/2,cy=playerY+PLAYER/2;ctx.save();ctx.translate(cx,cy);
    if(playerMode==='cube'){
      const rotation=grounded?Math.floor(levelTime*9*gameSpeed)*Math.PI/2:clamp(velocityY*.00065,-.8,.8);
      ctx.rotate(rotation);ctx.fillStyle=C.player;ctx.fillRect(-PLAYER/2,-PLAYER/2,PLAYER,PLAYER);
      ctx.fillStyle='#d9ffff';ctx.fillRect(-PLAYER/2+3,-PLAYER/2+3,PLAYER-6,5);
      ctx.strokeStyle='#f0ffff';ctx.lineWidth=2;ctx.strokeRect(-PLAYER/2+1,-PLAYER/2+1,PLAYER-2,PLAYER-2);
      ctx.fillStyle='#11234e';ctx.fillRect(-9,-5,6,8);ctx.fillRect(4,-5,6,8);ctx.fillStyle='#fff';ctx.fillRect(-8,-4,2,3);ctx.fillRect(5,-4,2,3);
    }else{
      ctx.rotate(clamp(velocityY/900,-.55,.55));ctx.fillStyle=C.player;ctx.beginPath();ctx.moveTo(-22,0);ctx.lineTo(13,-15);ctx.lineTo(21,0);ctx.lineTo(13,15);ctx.closePath();ctx.fill();
      ctx.strokeStyle='#eaffff';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(3,0,5,0,TAU);ctx.fill();
      if(actionHeld){ctx.fillStyle='#ffae55';ctx.beginPath();ctx.moveTo(-20,-6);ctx.lineTo(-34-Math.sin(levelTime*30)*4,0);ctx.lineTo(-20,6);ctx.fill();}
    }
    ctx.restore();
  }
  function drawParticles() {
    for(let i=0;i<particles.length;i++){
      const p=particles[i];if(p.age>=p.life)continue;ctx.globalAlpha=1-p.age/p.life;ctx.fillStyle=paletteParticle[p.color];ctx.fillRect(p.x,p.y,p.size,p.size);
    }
    ctx.globalAlpha=1;
  }
  function drawFps() {
    ctx.fillStyle=fps>=100?'#8fffd9':fps>=55?'#ffe89a':'#ff9b9b';ctx.font='900 12px system-ui';ctx.textAlign='right';ctx.fillText(Math.round(fps)+' FPS',logicalW-20,H-16);
  }
  function render() {
    ctx.save();
    if(shake>0&&quality!=='low')ctx.translate(Math.sin(levelTime*71)*shake,Math.cos(levelTime*67)*shake);
    drawBackground();drawFloor();drawHazards();drawObjects();drawPlayer();drawParticles();drawFps();ctx.restore();
  }

  function pauseGame() {
    if(gameState==='run'){
      inputUp();if(activeAudio)activeAudio.pause();setState('pause');updateMenu();lastFrame=0;accumulator=0;
    }else if(gameState==='pause'){
      setState('run');resumeMusic();lastFrame=0;accumulator=0;$('screen').classList.add('hidden');
    }
  }
  function resetRun(fromCheckpoint=false) {
    const L=LEVELS[selectedLevel];
    world=fromCheckpoint?checkpointWorld:0;
    levelTime=0;
    if(!fromCheckpoint)checkpointWorld=0;
    buildLevel(selectedLevel);resetDynamicObjects();
    if(fromCheckpoint){
      portalPhase=world+playerX+PLAYER/2>=L.shipOut?2:world+playerX+PLAYER/2>=L.shipIn?1:0;
      playerMode=portalPhase===1?'ship':'cube';
    }else{portalPhase=0;playerMode='cube';}
    playerY=playerMode==='ship'?335:FLOOR-PLAYER;velocityY=0;grounded=playerMode==='cube';shipGraceUntil=playerMode==='ship'?LEVELS[selectedLevel].shipIn+2250:0;shipAssistUntil=playerMode==='ship'?LEVELS[selectedLevel].shipIn+2050:0;jumpCount=0;
    speedZoneIndex=0;gameSpeed=1;while(speedZoneIndex<L.zones.length&&L.zones[speedZoneIndex].x<=world+playerX){gameSpeed=L.zones[speedZoneIndex].m;speedZoneIndex++;}
    if(speedZoneIndex===0)speedZoneIndex=1;
    for(let i=0;i<particles.length;i++)particles[i].life=0;
    for(let i=0;i<trail.length;i++){trail[i].x=playerX+PLAYER/2;trail[i].y=playerY+PLAYER/2;}
    trailCount=1;nextEndlessX=L.length+350;endlessSeed=0x51f15e;
    setState('run');startMusic();updateHud();
    if(fromCheckpoint)toast('CHECKPOINT · '+progress+'%');
  }
  function beginGame() {
    if(gameState==='pause'){pauseGame();return;}
    if(gameState==='dead'&&selectedMode==='practice'&&checkpointWorld>0){resetRun(true);return;}
    resetRun(false);
  }

  // One RAF loop. It is paused cleanly when the app is backgrounded.
  function frame(now) {
    if(!lastFrame)lastFrame=now;
    const raw=(now-lastFrame)/1000;lastFrame=now;
    const dt=Number.isFinite(raw)&&raw>0?raw:0;
    const safe=Math.min(dt,MAX_FRAME_DELTA);
    if(gameState==='run'){
      accumulator=Math.min(accumulator+safe,STEP*MAX_STEPS_PER_FRAME);
      let steps=0;
      while(accumulator+1e-8>=STEP&&steps<MAX_STEPS_PER_FRAME){update(STEP);accumulator-=STEP;steps++;if(gameState!=='run')break;}
    }else{accumulator=0;beatPulse=Math.max(0,beatPulse-safe*2.3);}
    if(dt>0){fpsAccum+=dt;fpsFrames++;}
    if(fpsAccum>=.5){
      fps=fpsFrames/fpsAccum;fpsAccum=0;fpsFrames=0;
      if(refreshSamples<3){
        if(fps>=80)displayRate=120;
        else if(fps>=48)displayRate=60;
        refreshSamples++;
      }
      if(quality==='auto'){
        scaleCooldown=Math.max(0,scaleCooldown-.5);
        const targetFloor=displayRate*.90;
        if(fps<targetFloor)lowFpsSeconds+=.5;else lowFpsSeconds=Math.max(0,lowFpsSeconds-.35);
        if(lowFpsSeconds>=1.5&&scaleCooldown<=0&&renderScale>.78){renderScale=Math.max(.78,renderScale-.08);lowFpsSeconds=0;scaleCooldown=3;setCanvasSize();}
      }
    }
    render();
    rafId=requestAnimationFrame(frame);
  }

  $('playBtn').addEventListener('click',()=>{initSfx();if(audioContext&&audioContext.state==='suspended')audioContext.resume().catch(()=>{});beginGame();});
  $('menuBtn').addEventListener('click',()=>{inputUp();stopMusic(true);setState('menu');updateMenu();});
  $('pauseBtn').addEventListener('click',pauseGame);
  $('musicBtn').addEventListener('click',()=>{
    musicOn=!musicOn;if(!musicOn)stopMusic(false);else if(gameState==='run')startMusic();save();updateMenu();
  });
  $('sfxBtn').addEventListener('click',()=>{sfxOn=!sfxOn;if(sfxOn)initSfx();save();updateMenu();});
  $('qualityBtn').addEventListener('click',()=>{
    quality=quality==='auto'?'low':quality==='low'?'high':'auto';renderScale=1;lowFpsSeconds=0;scaleCooldown=0;setCanvasSize();save();updateMenu();toast('ГРАФИКА · '+quality.toUpperCase());
  });
  $('fullBtn').addEventListener('click',async()=>{
    try{if(document.fullscreenElement&&document.exitFullscreen)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else toast('Добавь игру на экран «Домой» для автономного режима');}
    catch(_){toast('iPhone: полноэкранный запуск доступен через «На экран Домой»');}
  });
  document.querySelectorAll('.level-card').forEach(card=>card.addEventListener('click',()=>{
    if(gameState!=='menu'&&gameState!=='won')return;selectedLevel=Number(card.dataset.level);buildBackground();updateMenu();
  }));
  document.querySelectorAll('.mode-card').forEach(card=>card.addEventListener('click',()=>{
    if(gameState!=='menu'&&gameState!=='won')return;selectedMode=card.dataset.mode;updateModeCards();
    toast(selectedMode==='classic'?'CLASSIC MODE':selectedMode==='practice'?'PRACTICE MODE':'ENDLESS MODE');
  }));

  canvas.addEventListener('pointerdown',e=>{
    if(gameState!=='run')return;e.preventDefault();
    try{canvas.setPointerCapture(e.pointerId);}catch(_){}
    inputDown();
  },{passive:false});
  canvas.addEventListener('pointerup',inputUp,{passive:true});
  canvas.addEventListener('pointercancel',inputUp,{passive:true});
  canvas.addEventListener('lostpointercapture',inputUp,{passive:true});
  window.addEventListener('pointerup',inputUp,{passive:true});
  window.addEventListener('pointercancel',inputUp,{passive:true});
  window.addEventListener('keydown',e=>{
    if(['Space','ArrowUp','KeyW'].includes(e.code)){e.preventDefault();if(!e.repeat)inputDown();}
    else if(e.code==='Escape'||e.code==='KeyP')pauseGame();
  });
  window.addEventListener('keyup',e=>{if(['Space','ArrowUp','KeyW'].includes(e.code))inputUp();});
  window.addEventListener('blur',()=>{inputUp();if(gameState==='run')pauseGame();},{passive:true});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){inputUp();if(gameState==='run')pauseGame();lastFrame=0;}
    else{lastFrame=0;accumulator=0;fpsAccum=0;fpsFrames=0;}
  });
  window.addEventListener('resize',()=>{lastFrame=0;setCanvasSize();},{passive:true});
  window.addEventListener('orientationchange',()=>{lastFrame=0;setTimeout(setCanvasSize,150);},{passive:true});
  if('ResizeObserver'in window){const ro=new ResizeObserver(()=>setCanvasSize());ro.observe($('app'));}
  window.addEventListener('pagehide',()=>{inputUp();if(activeAudio)activeAudio.pause();},{passive:true});

  loadSave();setCanvasSize();updateMenu();
  if('serviceWorker'in navigator&&/^https?:$/.test(location.protocol)){
    window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js?v=6').catch(()=>{}),{once:true});
  }

  // Test hook is present only when explicitly requested with ?test=1.
  if(new URLSearchParams(location.search).has('test')){
    window.__NEON_TEST__={
      get:()=>({state:gameState,mode:playerMode,world,y:playerY,progress,level:selectedLevel,jumps:jumpCount,checkpoint:checkpointWorld,hazards:hazards.length,orbs:orbs.length,pads:pads.length,hazardStart,shipGraceUntil,shipAssistUntil,playerX,shipIn:LEVELS[selectedLevel].shipIn,shipOut:LEVELS[selectedLevel].shipOut}),
      start:()=>{resetRun(false);},
      advance:(n)=>{for(let i=0;i<n;i++)update(STEP);},
      hold:(v)=>{actionHeld=!!v;},
      press:()=>inputDown(),
      release:()=>inputUp(),
      setWorld:(v)=>{world=v;},
      levels:()=>LEVELS.map(x=>({name:x.name,length:x.length,shipIn:x.shipIn,shipOut:x.shipOut})),
      stressEndless:(n=10000)=>{
        selectedMode='endless';gameState='run';world=0;buildLevel(selectedLevel);resetDynamicObjects();
        nextEndlessX=LEVELS[selectedLevel].length+350;portalPhase=0;playerMode='cube';playerY=FLOOR-PLAYER;velocityY=0;grounded=true;
        for(let i=0;i<n;i++){
          world+=LEVELS[selectedLevel].baseSpeed*gameSpeed*1.03*STEP;
          updateMovingHazards();prunePastObjects();
          while(world+logicalW+1100>nextEndlessX)addEndlessBatch();
        }
        return {world,hazards:hazards.length,hazardStart,orbs:orbs.length,pads:pads.length};
      }
    };
  }
  if(!rafId)rafId=requestAnimationFrame(frame);
})();
