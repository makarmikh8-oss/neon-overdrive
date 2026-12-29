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
  const PARTICLE_MAX = 56;
  const STORAGE_KEY = 'neon-overdrive-x-save';
  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const LEVELS = [
    {
      name:'STEREO MADNESS', label:'STEREO MADNESS', difficulty:'NORMAL → HARD', genre:'UPLIFTING ELECTRO',
      bpm:128, offset:0, baseSpeed:385, length:27800, gravity:2180, jump:835, theme:'city',
      waveSpeed:560, portals:[], music:'stereo_madness_x.mp3',
      colors:{bg1:'#07152f',bg2:'#17295d',grid:'#2e6590',accent:'#55efff',secondary:'#9a76ff',hazard:'#ff59c9',block:'#5156d8',player:'#39e8ff'},
      zones:[{x:0,m:1},{x:7100,m:1.06},{x:14800,m:1.12},{x:21800,m:1.19}], lyrics:[]
    },
    {
      name:'DRY OUT', label:'DRY OUT', difficulty:'HARD', genre:'DEEP WATER BREAKS',
      bpm:132, offset:0, baseSpeed:405, length:30200, gravity:2250, jump:830, theme:'underwater',
      waveSpeed:550, portals:[{x:7600,mode:'ship',grace:900},{x:18600,mode:'cube'}], music:'dry_out_x.mp3',
      colors:{bg1:'#041c32',bg2:'#07516a',grid:'#287d91',accent:'#69f5e5',secondary:'#62aaff',hazard:'#ff8a87',block:'#236f91',player:'#67fff0'},
      zones:[{x:0,m:1},{x:6900,m:1.06},{x:19400,m:1.12},{x:24400,m:1.19}], lyrics:[]
    },
    {
      name:"CAN'T LET GO", label:"CAN'T LET GO", difficulty:'HARD+', genre:'SYNCOPATED BREAKBEAT',
      bpm:142, offset:0, baseSpeed:417, length:31400, gravity:2310, jump:850, theme:'crystal',
      waveSpeed:560, portals:[], music:'cant_let_go_x.mp3',
      colors:{bg1:'#17102b',bg2:'#33204f',grid:'#76599d',accent:'#c9a0ff',secondary:'#63e8ff',hazard:'#ff648e',block:'#7556b5',player:'#c6a5ff'},
      zones:[{x:0,m:1},{x:7200,m:1.07},{x:15300,m:1.14},{x:23500,m:1.23}], lyrics:[]
    },
    {
      name:'JUMPER', label:'JUMPER', difficulty:'HARD → INSANE', genre:'EUPHORIC DRUM & BASS',
      bpm:155, offset:0, baseSpeed:432, length:32300, gravity:2290, jump:860, theme:'sunset',
      waveSpeed:565, portals:[], music:'jumper_x.mp3',
      colors:{bg1:'#28113d',bg2:'#702b54',grid:'#b55d71',accent:'#ffd166',secondary:'#ff77ae',hazard:'#ff496b',block:'#a34383',player:'#ffe18d'},
      zones:[{x:0,m:1},{x:6500,m:1.08},{x:14200,m:1.17},{x:22200,m:1.27}], lyrics:[]
    },
    {
      name:'FINGERDASH', label:'FINGERDASH', difficulty:'INSANE', genre:'VOCAL HYPER ELECTRO',
      bpm:172, offset:0, baseSpeed:448, length:34100, gravity:2350, jump:875, theme:'glitch',
      waveSpeed:525, portals:[{x:6000,mode:'wave'},{x:27900,mode:'cube'}], music:'fingerdash_x.mp3',
      colors:{bg1:'#080b26',bg2:'#25104b',grid:'#5c48a8',accent:'#67f7ff',secondary:'#ff55db',hazard:'#ff4f91',block:'#5740a7',player:'#75faff'},
      zones:[{x:0,m:1},{x:5600,m:1.08},{x:11900,m:1.16},{x:20500,m:1.27},{x:28500,m:1.34}],
      lyrics:[
        {t:0.42,text:'NEON HEARTS ARE BURNING BRIGHT!'},
        {t:3.20,text:'ONE MORE JUMP INTO THE LIGHT!' },
        {t:5.99,text:'FEEL THE RHYTHM — DO NOT LET GO!'},
        {t:8.78,text:'FINGERS FLYING, STEAL THE SHOW!'},
        {t:11.57,text:'KEEP IT MOVING, TAKE THE HEIGHT!'},
        {t:14.36,text:'BREAK THE SILENCE, OWN THE NIGHT!'},
        {t:17.15,text:'HIT THE PULSE AND RIDE THE FLOW!'},
        {t:19.94,text:'NEON RISING — LET IT GLOW!'}
      ]
    },
    {
      name:'PLATFORM ZERO', label:'PLATFORM ZERO', difficulty:'HARD → INSANE', genre:'NEON PLATFORM DNB',
      bpm:160, offset:0, baseSpeed:420, length:34000, gravity:2180, jump:835, theme:'platform',
      waveSpeed:560, portals:[], music:'platform_zero_x.mp3',
      colors:{bg1:'#071326',bg2:'#183b61',grid:'#377b9f',accent:'#67f5ff',secondary:'#b18aff',hazard:'#ff5d9e',block:'#28658a',player:'#7affdf'},
      zones:[{x:0,m:1},{x:7800,m:1.05},{x:15500,m:1.10},{x:24400,m:1.17},{x:30000,m:1.23}], lyrics:[]
    },
    {
      name:'PULSE TOWER', label:'PULSE TOWER', difficulty:'HARD → INSANE', genre:'MELODIC ARCADE DNB',
      bpm:158, offset:0, baseSpeed:400, length:39400, gravity:2160, jump:825, theme:'columns',
      waveSpeed:535, portals:[
        {x:15000,mode:'ship',grace:760},
        {x:20500,mode:'cube'},
        {x:26600,mode:'wave'},
        {x:33100,mode:'cube'}
      ], music:'pulse_tower_x.mp3',
      colors:{bg1:'#10051f',bg2:'#3b0d5c',grid:'#713b9b',accent:'#e879ff',secondary:'#63e8ff',hazard:'#fff08a',block:'#762c96',player:'#a8ff35'},
      zones:[{x:0,m:1},{x:8500,m:1.04},{x:17400,m:1.08},{x:26300,m:1.12},{x:33100,m:1.08}], lyrics:[]
    }
  ];
  const CUSTOM_LEVEL_INDEX = 7;
  LEVELS.push({
    name:'MY LEVEL', label:'MY LEVEL', difficulty:'CUSTOM', genre:'PLAYER BUILT',
    bpm:150, offset:0, baseSpeed:420, length:16000, gravity:2180, jump:835, theme:'columns',
    waveSpeed:535, portals:[], music:'pulse_tower_x.mp3',
    colors:{bg1:'#071326',bg2:'#17264c',grid:'#3f648e',accent:'#72f5ff',secondary:'#a77bff',hazard:'#ff648e',block:'#3555a0',player:'#a8ff35'},
    zones:[{x:0,m:1}], lyrics:[]
  });

  let customLevelData = {version:1,name:'MY LEVEL',length:16000,baseSpeed:420,bpm:150,objects:[]};
  let practiceCheckpoints = Array.from({length:LEVELS.length},()=>[]);
  let creatorTool = 'block';
  let creatorCameraX = 0;
  let creatorPreviousLevel = 0;
  let creatorCursor = {x:480,y:420,active:false};
  let creatorUndoStack = [];
  let creatorSpeedValue = 1.2;
  let creatorSizeScale = 1;

  let selectedLevel = 0;
  let selectedMode = 'classic'; // classic | practice | endless
  let quality = 'auto';
  let musicOn = true;
  let sfxOn = true;
  let gameState = 'menu'; // menu | run | pause | dead | won
  let playerMode = 'cube'; // cube | ship | wave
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
  let portalIndex = 0;
  let modeSpeedFactor = 1;
  let shipGraceUntil = 0;
  let endlessSeed = 0x51f15e;
  let nextEndlessX = 0;
  let checkpointWorld = 0;
  let distanceBest = 0;
  let best = [0,0,0,0,0,0,0,0];
  let completed = [false,false,false,false,false,false,false,false];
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
  // Web Audio only: no HTMLAudioElement, no Media Session / lock-screen player.
  let audioContext = null;
  let musicFilter = null;
  let musicCompressor = null;
  let musicAnalyser = null;
  let musicFrequencyData = null;
  let musicBus = null;
  let musicAccentBus = null;
  let musicNoiseBuffer = null;
  let musicBuffer = null;              // Keep only the currently selected decoded track in memory.
  let musicBufferIndex = -1;
  let musicLoopStart = 0;
  let musicLoopEnd = 0;
  let musicLoadPromise = null;
  let musicLoadingIndex = -1;
  let musicGeneration = 0;
  let musicMixTimer = 0;
  const musicPlayback = { source:null, offset:0, startedAt:0, playing:false, index:-1 };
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
  let waveSpeed = 560;
  let lastPointerTime = 0;
  let practiceRespawnTimer = null;

  const hazards = [];
  const orbs = [];
  const pads = [];
  const platforms = []; // Solid, landable surfaces for PLATFORM ZERO and PULSE TOWER.
  const floorGaps = []; // Sections without ground; player must jump across them.
  let platformStart = 0, floorGapStart = 0;
  const particles = Array.from({length:PARTICLE_MAX}, () => ({x:0,y:0,vx:0,vy:0,age:99,life:0,size:2,color:0}));
  let particleCursor = 0;
  // Fixed-size world-space history follows the player's true route behind the camera-locked character.
  // 96 physics samples at 120 Hz provide about 0.8 s of smooth trail without per-frame allocations.
  const TRAIL_LENGTH = 96;
  const trail = Array.from({length:TRAIL_LENGTH}, () => ({x:0,y:0}));
  let trailCount = 0;
  const stars = Array.from({length:74}, (_,i) => ({x:((i*173.17+37)%1900),y:45+((i*97.31)%430),r:.7+(i%4)*.35,p:i*.73}));

  // Playback is exclusively AudioBufferSourceNode-based; the HTML contains no media elements.
  // This guard also cleans up any stale audio nodes left by an older cached page.
  const paletteParticle = ['#5ef6ff','#a97aff','#ff64d4','#d6fdff','#ffe56b'];

  function sanitizeCustomLevel(raw) {
    const source=raw&&typeof raw==='object'?raw:{};
    const allowed=new Set(['block','column','platform','spike','saw','orb','pad','portal','speed','pit']);
    const num=(v,d,min,max)=>clamp(Number.isFinite(Number(v))?Number(v):d,min,max);
    const objects=[];
    for(const item of Array.isArray(source.objects)?source.objects.slice(0,600):[]){
      if(!item||!allowed.has(item.type))continue;
      const o={type:item.type,x:num(item.x,0,0,60000)};
      if(item.type==='block'||item.type==='column'||item.type==='platform'){
        o.y=num(item.y,FLOOR-100,CEILING,FLOOR-30);o.w=num(item.w,80,28,420);o.h=num(item.h,80,18,520);
      }else if(item.type==='spike'){
        o.w=num(item.w,38,22,100);o.h=num(item.h,43,18,110);o.side=['floor','ceiling','platform'].includes(item.side)?item.side:'floor';
        if(o.side==='platform')o.baseY=num(item.baseY,FLOOR,CEILING+20,FLOOR);
      }else if(item.type==='saw'){o.y=num(item.y,420,CEILING+25,FLOOR-25);o.r=num(item.r,26,12,48);}
      else if(item.type==='orb'){o.y=num(item.y,390,CEILING+25,FLOOR-30);}
      else if(item.type==='portal'){o.mode=['cube','ship','wave'].includes(item.mode)?item.mode:'cube';}
      else if(item.type==='speed'){o.m=num(item.m,1.2,.65,1.8);}
      else if(item.type==='pit'){o.w=num(item.w,260,100,1800);}
      else if(item.type==='pad'){/* launch pad uses its x coordinate only */}
      objects.push(o);
    }
    return {version:1,name:String(source.name||'MY LEVEL').slice(0,26),length:num(source.length,16000,6000,60000),baseSpeed:num(source.baseSpeed,420,250,650),bpm:num(source.bpm,150,80,220),objects};
  }
  function applyCustomLevelMetadata() {
    customLevelData=sanitizeCustomLevel(customLevelData);
    const L=LEVELS[CUSTOM_LEVEL_INDEX];
    L.name=customLevelData.name.toUpperCase();L.label=L.name;L.length=customLevelData.length;
    L.baseSpeed=customLevelData.baseSpeed;L.bpm=customLevelData.bpm;
    L.portals=customLevelData.objects.filter(o=>o.type==='portal').map(o=>({x:o.x,mode:o.mode,grace:o.mode==='ship'?600:0})).sort((a,b)=>a.x-b.x);
    L.zones=[{x:0,m:1},...customLevelData.objects.filter(o=>o.type==='speed').map(o=>({x:o.x,m:o.m}))].sort((a,b)=>a.x-b.x);
  }
  function loadSave() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('neon-overdrive-v5-save');
      const data = JSON.parse(saved || 'null');
      if (!data) return;
      if (Array.isArray(data.best)) { best = Array.from({length:LEVELS.length},(_,i)=>clamp(Number(data.best[i])||0,0,100)); }
      if (Array.isArray(data.completed)) { completed = Array.from({length:LEVELS.length},(_,i)=>!!data.completed[i]); }
      if (data.customLevel && typeof data.customLevel==='object') customLevelData=sanitizeCustomLevel(data.customLevel);
      if (Array.isArray(data.practiceCheckpoints)) {
        practiceCheckpoints=Array.from({length:LEVELS.length},(_,i)=>Array.isArray(data.practiceCheckpoints[i])?data.practiceCheckpoints[i].slice(-100).map(cp=>({world:Math.max(0,Number(cp.world)||0),y:clamp(Number(cp.y)||FLOOR-PLAYER,CEILING,FLOOR-PLAYER),progress:clamp(Number(cp.progress)||0,0,100),mode:'cube',time:Math.max(0,Number(cp.time)||0)})):[]);
      }
      applyCustomLevelMetadata();
      distanceBest = Math.max(0,Number(data.distanceBest)||0);
      musicOn = data.music !== false;
      sfxOn = data.sfx !== false;
      quality = data.quality === 'low' ? 'low' : data.quality === 'high' ? 'high' : 'auto';
    } catch (_) { /* storage may be unavailable */ }
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({best,completed,distanceBest,music:musicOn,sfx:sfxOn,quality,customLevel:customLevelData,practiceCheckpoints})); }
    catch (_) { /* gameplay remains available without storage */ }
    updateLevelCards();
  }
  function updateLevelCards() {
    document.querySelectorAll('.level-card').forEach((el,i) => {
      const span = el.querySelector('.level-best span');
      if (span) span.textContent = best[i] + '%';
      el.classList.toggle('selected',i===selectedLevel);
    });
    const customName=$('customLevelCardName');if(customName)customName.textContent=customLevelData.name.toUpperCase();
    const customDetail=$('customLevelCardDetail');if(customDetail)customDetail.textContent=customLevelData.objects.length+' OBJECTS · '+Math.round(customLevelData.length/1000)+'K';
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
    const hint=$('modeHint');if(hint)hint.textContent=selectedMode==='rush'?'RUSH · СКОРОСТЬ +18%':selectedMode==='practice'?'PRACTICE · CHECKPOINT ПОСЛЕ КАЖДОГО ПРИЗЕМЛЕНИЯ':selectedMode==='endless'?'ENDLESS · БЕСКОНЕЧНАЯ ТРАССА':'CLASSIC · ПОЛНОЕ ПРОХОЖДЕНИЕ';
    updateCheckpointPanel();
  }
  function setState(next) {
    gameState = next;
    const running = next === 'run';
    const editing = next === 'editor';
    $('screen').classList.toggle('hidden',running||editing);
    $('hud').classList.toggle('show',running || next==='pause');
    $('pauseBtn').style.display = running || next==='pause' ? 'grid' : 'none';
    $('menuBtn').style.display = next==='menu' || editing ? 'none' : 'inline-block';
    $('topbar').style.display = editing ? 'none' : 'flex';
    $('creatorUI').classList.toggle('show',editing);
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
      $('menuEyebrow').textContent = 'EIGHT PLAYABLE LEVELS · BUILD YOUR OWN';
      title.innerHTML = 'NEON <span>OVERDRIVE X</span>';
      subtitle.textContent = 'Восемь уровней, практика с чекпоинтами и редактор собственных трасс. Собирай препятствия и делись картами с друзьями.';
      $('playBtn').textContent = selectedMode==='practice'&&checkpointList().length ? 'ПРОДОЛЖИТЬ С ЧЕКПОИНТА ↻' : 'ИГРАТЬ ▶';
      if(selectedMode==='practice'&&checkpointList().length)subtitle.textContent='Практика: после каждого приземления создаётся чекпоинт. При смерти автоматическое возрождение с последней точки.';
    }
    const menuChoice = gameState==='menu' || gameState==='won';
    $('levelGrid').style.display = menuChoice ? 'grid' : 'none';
    $('modeGrid').style.display = menuChoice ? 'grid' : 'none';
    $('levelSectionLabel').style.display = menuChoice ? 'block' : 'none';
    $('modeSectionLabel').style.display = menuChoice ? 'block' : 'none';
    $('creatorLaunchBtn').style.display = menuChoice ? 'inline-flex' : 'none';
    updateCheckpointPanel();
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
    let cap = quality==='low' ? .68 : quality==='high' ? 1.15 : .88;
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
  function addColumn(x,y,h,w=66) { hazards.push({type:'column',x,y,h,w}); }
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
  function addPlatform(x,topY,w=238,thickness=28) {
    platforms.push({x,y:topY,w,h:thickness});
  }
  function addFloorGap(x,w) {
    if(w>0)floorGaps.push({x,w});
  }
  function addPlatformSpike(x,n,topY,gap=5,scale=1) {
    for(let i=0;i<n;i++)hazards.push({type:'spike',x:x+i*(38+gap),w:38,h:43*scale,side:'platform',baseY:topY});
  }
  function floorSolidAt(worldX) {
    for(let i=floorGapStart;i<floorGaps.length;i++){
      const gap=floorGaps[i];
      if(worldX<gap.x)break;
      if(worldX<gap.x+gap.w)return false;
    }
    return true;
  }
  function platformFlightSteps(fromTop,toTop,L,launchSpeed=L.jump) {
    // Match the live semi-implicit Euler integrator exactly at 120 Hz.
    let vy=-launchSpeed,bottom=fromTop;
    for(let steps=1;steps<=360;steps++){
      vy+=L.gravity*STEP;
      bottom+=vy*STEP;
      if(vy>=0&&bottom>=toTop-1)return steps;
    }
    return 360;
  }
  function platformTravelDistance(startAnchor,steps,L) {
    // The Rush modifier and speed gates are included so the level remains landable in both modes.
    const modeFactor=selectedMode==='rush'?1.18:1;
    const zones=L.zones;let zoneIndex=0,zoneFactor=zones.length?zones[0].m:1;
    while(zoneIndex+1<zones.length&&zones[zoneIndex+1].x<=startAnchor){zoneIndex++;zoneFactor=zones[zoneIndex].m;}
    let pos=startAnchor;
    for(let i=0;i<steps;i++){
      pos+=L.baseSpeed*modeFactor*zoneFactor*STEP;
      while(zoneIndex+1<zones.length&&pos>=zones[zoneIndex+1].x){zoneIndex++;zoneFactor=zones[zoneIndex].m;}
    }
    return pos-startAnchor;
  }
  function addPlatformRun(start,tops,widths=null,levelIndex=5) {
    // Each landing is planned from the same 120 Hz integrator and actual speed-zone profile.
    // The avatar's inset hitbox lands 18 world units before a platform's leading edge.
    const L=LEVELS[levelIndex];let x=start,lastX=start,lastTop=FLOOR;
    for(let i=0;i<tops.length;i++){
      const top=tops[i],w=widths?widths[i%widths.length]:238;
      addPlatform(Math.round(x),top,w,26+(i%3)*6);lastX=x;lastTop=top;
      if(i<tops.length-1){
        const steps=platformFlightSteps(top,tops[i+1],L);
        x+=platformTravelDistance(x-18,steps,L);
      }
    }
    const finalSteps=platformFlightSteps(lastTop,FLOOR,L);
    const finalDistance=platformTravelDistance(lastX-18,finalSteps,L);
    const gapStart=start-135;
    // At landing the player's center is 19 px ahead of its anchor; keep a 14 px safety margin.
    const gapEnd=lastX-18+finalDistance+5;
    addFloorGap(gapStart,Math.max(0,gapEnd-gapStart));
  }
  function addPillarCourse(start,specs,levelIndex=6) {
    // Purpose-built block-jump route: each spec is [topY, width, bodyDepth].
    // A block with a deep body reaches the floor; a shallow one is a floating, landable ledge.
    const L=LEVELS[levelIndex];let x=start,lastX=start,lastTop=FLOOR;const placed=[];
    for(let i=0;i<specs.length;i++){
      const [top,w,depth]=specs[i];
      const item={x:Math.round(x),y:top,w,h:depth};
      platforms.push(item);placed.push(item);lastX=x;lastTop=top;
      if(i<specs.length-1){
        const steps=platformFlightSteps(top,specs[i+1][0],L);
        x+=platformTravelDistance(x-18,steps,L);
      }
    }
    // The opening pad launches the cube onto the first raised block. Solve its position
    // against the same fixed-step physics and speed zones used by the live simulation.
    const firstSteps=platformFlightSteps(FLOOR,specs[0][0],L,1120);
    let padX=start-370;
    for(let k=0;k<5;k++){
      const distance=platformTravelDistance(padX-19,firstSteps,L);
      padX=start-1-distance;
    }
    addPad(Math.round(padX));
    const finalSteps=platformFlightSteps(lastTop,FLOOR,L);
    const finalDistance=platformTravelDistance(lastX-18,finalSteps,L);
    const gapStart=start-135;
    const gapEnd=lastX-18+finalDistance+8;
    addFloorGap(gapStart,Math.max(0,gapEnd-gapStart));
    return placed;
  }

  function buildLevel(index) {
    hazards.length=0; orbs.length=0; pads.length=0; platforms.length=0; floorGaps.length=0;
    hazardStart=0; orbStart=0; padStart=0; platformStart=0; floorGapStart=0;
    const L=LEVELS[index];
    // LEVEL 01 — classic readable cube patterns, stair-step sequences and a clean finish.
    if(index===0){
      addSpike(920); addSpike(1510,2); addBlock(2320,60); addSpike(2850,3);
      addPad(3670); addSpike(4010,3); addBlock(4720,70); addSpike(5260,2);
      addSpike(6120); addSpike(6690,2); addBlock(7350,78); addSpike(7920,3);
      addOrb(8740,430); addSpike(8990,3); addPad(9860); addSpike(10180,3);
      addBlock(11000,82); addSpike(11580,2); addSaw(12300,530,25);
      addSpike(12900,3); addSpike(13720,2); addPad(14500); addSpike(14850,3);
      addBlock(15700,86); addSpike(16280,3); addOrb(17150,430); addSpike(17420,3);
      addSpike(18350,2); addBlock(19000,92); addSpike(19600,3); addPad(20500);
      addSpike(20860,3); addSaw(21700,530,28); addSpike(22400,2); addBlock(23100,90);
      addSpike(23750,3); addOrb(24600,430); addSpike(24900,3); addSpike(25800,2);
      addBlock(26500,94); addSpike(27050,3);
    }
    // LEVEL 02 — submerged intro, long gliding ship tunnels, then a cube escape sequence.
    else if(index===1){
      addSpike(850,2); addBlock(1570,62); addSpike(2180,3); addSaw(3040,530,25);
      addOrb(3770,430); addSpike(4020,3); addPad(4920); addSpike(5250,3);
      addBlock(6000,76); addSpike(6550,2); addSaw(7000,530,27);
      addBlock(20700,75); addSpike(21250,3); addOrb(22100,430); addSpike(22400,3);
      addPad(23300); addSpike(23650,3); addBlock(24500,86); addSpike(25080,2);
      addSaw(25800,530,29); addSpike(26400,3); addBlock(27250,90); addSpike(27900,3);
      addOrb(28700,430); addSpike(29000,3);
      // Water tunnel: ceiling/floor walls alternate the channel height; moving saws mark the beat.
      const gates=[
        [8350,245,238],[9280,285,230],[10210,320,220],[11140,265,238],
        [12070,225,235],[13000,275,228],[13930,315,220],[14860,255,238],
        [15790,230,232],[16720,285,225]
      ];
      for(let i=0;i<gates.length;i++){const [x,y,h]=gates[i];addWall(x,y,h,58);}
    }
    // LEVEL 03 — syncopated breakbeat: hovering blocks, ceiling spikes and chained orbs.
    else if(index===2){
      addSpike(850); addBlock(1420,55,50,450); addSpike(2040,2); addSpike(2660,1,4,'ceiling',1.05);
      addOrb(3320,420); addOrb(3550,350); addSpike(3890,3); addSaw(4700,430,26,34);
      addBlock(5270,75,52,440); addSpike(5900,2); addSpike(6520,2,4,'ceiling',1.15);
      addPad(7240); addSpike(7600,3); addBlock(8380,85,54,430); addOrb(9100,420);
      addSpike(9360,3); addSaw(10100,390,28,40); addSpike(10750,2); addBlock(11400,90,54,420);
      addSpike(12050,3); addOrb(12800,430); addOrb(13020,350); addSpike(13350,3);
      addSpike(14150,2,5,'ceiling',1.1); addPad(14900); addSpike(15250,3); addSaw(16000,440,29,30);
      addBlock(16700,100,55,410); addSpike(17360,3); addOrb(18150,425); addSpike(18450,3);
      addSpike(19250,2); addBlock(19900,92,55,418); addSpike(20580,3); addSaw(21300,410,28,35);
      addPad(22000); addSpike(22350,3); addOrb(23150,430); addOrb(23370,350); addSpike(23700,3);
      addSpike(24500,2,4,'ceiling',1.15); addBlock(25200,95,54,415); addSpike(25850,3);
      addSaw(26600,425,30,36); addSpike(27300,3); addBlock(28050,100,55,410); addSpike(28700,3);
      addPad(29500); addSpike(29850,3); addSpike(30600,2);
    }
    // LEVEL 04 — Jumper: spring-pad and orb chains built around long airborne arcs.
    else if(index===3){
      addSpike(950); addPad(1630); addSpike(1980,3); addOrb(2810,425); addSpike(3100,3);
      addPad(3910); addSpike(4260,3); addBlock(5100,70); addOrb(5920,420); addOrb(6140,340); addSpike(6470,3);
      addPad(7300); addSpike(7650,3); addPad(8480); addSpike(8830,3); addBlock(9700,82);
      addOrb(10550,420); addSpike(10850,3); addPad(11700); addSpike(12050,3);
      addPad(12900); addSpike(13250,3); addOrb(14050,420); addOrb(14280,335); addSpike(14620,3);
      addBlock(15450,88); addPad(16300); addSpike(16650,3); addPad(17500); addSpike(17850,3);
      addOrb(18700,420); addSpike(19000,3); addPad(19850); addSpike(20200,3);
      addPad(21050); addSpike(21400,3); addBlock(22250,92); addOrb(23100,420); addSpike(23400,3);
      addPad(24250); addSpike(24600,3); addOrb(25450,420); addOrb(25680,340); addSpike(26020,3);
      addPad(26850); addSpike(27200,3); addBlock(28050,96); addPad(28900); addSpike(29250,3);
      addOrb(30100,420); addSpike(30400,3); addPad(31250); addSpike(31600,3);
    }
    // LEVEL 05 — FingerDash: cube warm-up, long wave corridor, then a high-pressure cube finale.
    else if(index===4) {
      addSpike(900); addSpike(1530,2); addBlock(2290,68); addSpike(2840,3); addOrb(3800,425);
      addSpike(4080,3); addPad(4930); addSpike(5270,3);
      const gaps=[
        [6750,230],[7410,265],[8070,305],[8730,275],[9390,225],[10050,255],
        [10710,300],[11370,270],[12030,225],[12690,255],[13350,310],[14010,275],
        [14670,230],[15330,260],[15990,305],[16650,270],[17310,225],[17970,255],
        [18630,305],[19290,270],[19950,225],[20610,255],[21270,310],[21930,275],
        [22590,230],[23250,265],[23910,305],[24570,270],[25230,225],[25890,255],
        [26550,300],[27210,265]
      ];
      for(let i=0;i<gaps.length;i++){const [x,y]=gaps[i];addWall(x,y,250,48);}
      addSpike(28600,3); addBlock(29350,82); addSpike(29950,3); addOrb(30750,425);
      addSpike(31050,3); addSaw(31800,530,29); addSpike(32400,3); addBlock(33100,96); addSpike(33650,3);
    }
    // LEVEL 06 — PLATFORM ZERO: preserved from V8.
    else if(index===5) {
      addSpike(850); addSpike(1490,2); addBlock(2180,58); addSpike(2550,2);
      addPlatformRun(3070,[500,470,445,465,490,455,480,500],[242,236,230,246]);
      addPlatformRun(8550,[490,460,438,458,482,452,478,498],[238,230,226,242]);
      addPlatformRun(14750,[500,468,442,462,486,454,480],[244,232,226,240]);
      addPlatformRun(20750,[492,460,438,462,486,452,478,500],[240,232,225,242]);
      addPlatformRun(27300,[498,465,440,460,485,455,482],[244,232,226,242]);

      // Hazards are anchored to platform indices, not absolute X positions. This keeps
      // their placement correct in CLASSIC and RUSH even when speed gates alter jump range.
      const p=platforms;
      addPlatformSpike(p[1].x+151,1,p[1].y); addPlatformSpike(p[3].x+122,2,p[3].y);
      addSaw(p[2].x+191,380,25,18); addSaw(p[6].x+316,405,26,22);
      addPlatformSpike(p[10].x+137,2,p[10].y); addSaw(p[12].x+192,365,25,23);
      addPlatformSpike(p[15].x+148,1,p[15].y); addSaw(p[19].x-31,375,27,19);
      addPlatformSpike(p[20].x+123,1,p[20].y); addPlatformSpike(p[27].x+129,1,p[27].y);
      addSaw(p[29].x+132,370,26,24); addPlatformSpike(p[36].x+131,1,p[36].y);

      // Grounded sections between platform runs contain their own stepped jumps and ceiling hazards.
      addSpike(6420,2); addBlock(6920,72); addSpike(7510,3);
      addSpike(12010,2); addBlock(12480,82); addSpike(13120,3);
      addSpike(17950,3); addSpike(17600,2,5,'ceiling',.9); addBlock(18400,76);
      addSpike(24380,3); addSpike(24900,2); addBlock(25600,88); addSpike(26230,3);
      addOrb(19600,425); addOrb(19820,350); addPad(20130);
      addOrb(29280,420); addOrb(29500,345); addPad(30600);
      addSpike(30900,3); addSaw(31550,530,29,25); addSpike(32200,3); addBlock(33000,94); addSpike(33600,3);
    }
    // LEVEL 07 — PULSE TOWER REBUILD: a block-first route inspired by the supplied Jumper footage.
    else if(index===6) {
      // OPENING: floor pillars, overhead teeth, suspended blocks and a clear first jump cue.
      addSpike(650,2); addColumn(1260,FLOOR-100,100,58); addOrb(1395,405);
      addSpike(1770,2); addColumn(2240,CEILING,98,66);

      // BLOCK COURSE A — narrow, tall columns alternate with floating ledges.
      // The first tower is the landing target of the opening auto-pad.
      const A=addPillarCourse(3000,[
        [478,90,106],[488,120,96],[438,102,146],[388,96,196],[430,92,36],
        [478,112,106],[405,94,179],[360,98,36],[418,94,166],
        [474,110,110],[415,90,170],[374,98,36],[435,110,149],[488,122,96]
      ],6);
      addPlatformSpike(A[5].x+66,1,A[5].y,4,.78);
      addPlatformSpike(A[9].x+62,1,A[9].y,4,.82);
      addPlatformSpike(A[12].x+66,1,A[12].y,4,.76);
      addOrb(A[3].x+58,A[3].y-104); addOrb(A[7].x+48,A[7].y-102);
      addSpike(5450,2,5,'ceiling',.88);

      // INTERLUDE 1 — no endless spike carpet: low blocks, hanging teeth and a saw timing cue.
      addSpike(7900,2); addBlock(8350,82,70,FLOOR-82); addSpike(8640,1);
      addColumn(8790,CEILING,72,64);

      // BLOCK COURSE B — a second, more irregular climb with two floating transfer ledges.
      const B=addPillarCourse(9250,[
        [490,120,94],[440,100,144],[390,95,194],[430,90,36],
        [480,112,104],[410,92,174],[365,98,36],[420,94,164],
        [475,110,109],[415,92,169],[380,98,36]
      ],6);
      addPlatformSpike(B[2].x+49,1,B[2].y,4,.82);
      addPlatformSpike(B[7].x+52,1,B[7].y,4,.78);
      addOrb(B[4].x+53,B[4].y-108); addOrb(B[8].x+55,B[8].y-100);
      addColumn(13180,CEILING,78,58); addSpike(13880,2,5,'ceiling',.9);

      // APPROACH TO FLIGHT: vertical columns alternate with short ground gaps and suspended blocks.
      addSpike(13070,2); addColumn(13510,FLOOR-100,100,60);
      addSpike(13930,2,5,'ceiling',.9); addPlatform(14320,385,74,58); addOrb(14440,335);

      // SHIP RUN — narrower gates and changing lane height; the silhouette and trail are visible here.
      const shipGates=[
        [15320,224,190],[15850,276,184],[16380,232,188],[16910,286,180],
        [17440,218,190],[17970,274,184],[18500,236,184],[19030,290,178],
        [19560,226,190],[20090,278,182]
      ];
      for(let i=0;i<shipGates.length;i++){
        const [x,y,h]=shipGates[i];addWall(x,y,h,54);
        if(i===2||i===6)addSaw(x+154,y+h*.5,20,12);
      }

      // CUBE RETURN — a quiet reset beat, then the third climb with tighter block spacing.
      addSpike(21140,2); addColumn(21380,CEILING,68,60);
      const C=addPillarCourse(22000,[
        [488,122,96],[438,102,146],[385,96,199],[425,92,36],
        [478,112,106],[405,94,179],[360,98,36],[418,94,166],
        [474,110,110],[412,92,172],[372,98,36]
      ],6);
      // Keep the first landing on the third course readable; its challenge comes from the jump itself.
      addOrb(C[8].x+48,C[8].y-96);
      addOrb(C[2].x+55,C[2].y-105); addOrb(C[6].x+52,C[6].y-100);
      addSpike(25780,2); addColumn(26110,CEILING,66,58); addPlatform(26380,460,76,62);

      // WAVE / ARROW RUN — tight alternating channels, not widely spaced open gates.
      // The lane moves up/down in short steps so the arrow must trace a deliberate zig-zag.
      const waveGates=[
        [26920,188,144],[27240,270,138],[27560,202,142],[27880,288,136],
        [28200,215,140],[28520,300,136],[28840,195,142],[29160,278,136],
        [29480,208,142],[29800,294,136],[30120,185,142],[30440,274,136],
        [30760,212,142],[31080,296,136],[31400,196,142],[31720,282,136],
        [32040,205,142],[32360,292,136]
      ];
      for(let i=0;i<waveGates.length;i++){
        const [x,y,h]=waveGates[i];addWall(x,y,h,48);
        if(i===4||i===9||i===14)addSaw(x+122,y+h*.5+(i%2?50:-50),16,7);
      }

      // FINAL CUBE — a last elevated block route followed by a short, readable finish sprint.
      const D=addPillarCourse(34800,[
        [490,122,94],[440,102,144],[390,96,194],[430,90,36],
        [480,112,104],[408,94,176],[365,98,36],[425,100,159],[480,122,104]
      ],6);
      addPlatformSpike(D[4].x+62,1,D[4].y,4,.78);
      addOrb(D[2].x+55,D[2].y-105); addOrb(D[6].x+52,D[6].y-100);
      addSpike(38120,2); addColumn(38520,CEILING,86,62); addSaw(38900,510,25,18); addSpike(39250,3);
    }
    // LEVEL 08 — MY LEVEL: player-authored objects are compiled into the same collision arrays.
    else if(index===CUSTOM_LEVEL_INDEX) {
      const portals=[],zones=[{x:0,m:1}];
      for(const o of customLevelData.objects){
        if(o.type==='block')addBlock(o.x,o.h,o.w,o.y);
        else if(o.type==='column')addColumn(o.x,o.y,o.h,o.w);
        else if(o.type==='platform')addPlatform(o.x,o.y,o.w,o.h);
        else if(o.type==='spike')hazards.push({type:'spike',x:o.x,w:o.w||38,h:o.h||43,side:o.side||'floor',baseY:o.baseY});
        else if(o.type==='saw')addSaw(o.x,o.y,o.r||26,0);
        else if(o.type==='orb')addOrb(o.x,o.y);
        else if(o.type==='pad')addPad(o.x);
        else if(o.type==='pit')addFloorGap(o.x,o.w);
        else if(o.type==='portal')portals.push({x:o.x,mode:o.mode,grace:o.mode==='ship'?600:0});
        else if(o.type==='speed')zones.push({x:o.x,m:o.m});
      }
      L.portals=portals.sort((a,b)=>a.x-b.x);
      L.zones=zones.sort((a,b)=>a.x-b.x);
      L.length=customLevelData.length;
      L.baseSpeed=customLevelData.baseSpeed;
      L.bpm=customLevelData.bpm;
    }
    hazards.sort((a,b)=>a.x-b.x); orbs.sort((a,b)=>a.x-b.x); pads.sort((a,b)=>a.x-b.x);
    platforms.sort((a,b)=>a.x-b.x); floorGaps.sort((a,b)=>a.x-b.x);
    L.portals.sort((a,b)=>a.x-b.x);
    nextEndlessX=L.length+420;
  }

  function resetDynamicObjects() {
    for (let i=0;i<orbs.length;i++) orbs[i].used=false;
    for (let i=0;i<pads.length;i++) pads[i].used=false;
    for (let i=0;i<particles.length;i++) particles[i].life=0;
    trailCount=0; particleCursor=0;
  }

  function ensureAudioContext() {
    try {
      if (!audioContext) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { audioContext = new AC({latencyHint:'interactive'}); }
        catch (_) { audioContext = new AC(); }

        musicFilter = audioContext.createBiquadFilter();
        musicFilter.type = 'lowpass';
        musicFilter.frequency.value = 18000;
        musicFilter.Q.value = .25;

        musicCompressor = audioContext.createDynamicsCompressor();
        musicCompressor.threshold.value = -15;
        musicCompressor.knee.value = 18;
        musicCompressor.ratio.value = 3;
        musicCompressor.attack.value = .004;
        musicCompressor.release.value = .20;

        musicBus = audioContext.createGain();
        musicBus.gain.value = .62;
        musicAccentBus = audioContext.createGain();
        musicAccentBus.gain.value = .35;
        musicAnalyser = audioContext.createAnalyser();
        musicAnalyser.fftSize = 256;
        musicAnalyser.smoothingTimeConstant = .82;
        musicAnalyser.minDecibels = -88;
        musicAnalyser.maxDecibels = -20;
        musicFrequencyData = new Uint8Array(musicAnalyser.frequencyBinCount);
        musicFilter.connect(musicAnalyser);
        musicAnalyser.connect(musicCompressor);
        musicAccentBus.connect(musicCompressor);
        musicCompressor.connect(musicBus);
        musicBus.connect(audioContext.destination);

        const noiseLength = Math.max(256, Math.floor(audioContext.sampleRate * .075));
        musicNoiseBuffer = audioContext.createBuffer(1, noiseLength, audioContext.sampleRate);
        const noise = musicNoiseBuffer.getChannelData(0);
        let seed = 0x4e454f;
        for (let i=0;i<noise.length;i++) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          noise[i] = ((seed / 4294967296) * 2 - 1) * (1 - i / noise.length);
        }
      }
      // Must be called directly from a real pointer/click gesture on iOS Safari.
      if (audioContext.state === 'suspended') {
        const resumePromise = audioContext.resume();
        if (resumePromise && typeof resumePromise.catch === 'function') resumePromise.catch(() => {});
      }
      return audioContext;
    } catch (_) {
      return null;
    }
  }

  function unlockAudioContext() {
    ensureAudioContext();
  }

  function initSfx() {
    if (!sfxOn || sfxOsc) return;
    const ac = ensureAudioContext();
    if (!ac) return;
    try {
      sfxOsc = ac.createOscillator();
      sfxGain = ac.createGain();
      sfxOsc.type = 'triangle';
      sfxOsc.frequency.value = 440;
      sfxGain.gain.value = 0;
      sfxOsc.connect(sfxGain);
      sfxGain.connect(ac.destination);
      sfxOsc.start();
    } catch (_) { sfxOsc = null; sfxGain = null; }
  }

  function sfx(kind) {
    if (!sfxOn) return;
    const now = performance.now();
    if (now-lastSfxTime<42 && kind!=='death') return;
    lastSfxTime = now;
    initSfx();
    if (!audioContext || !sfxOsc || !sfxGain) return;
    const t = audioContext.currentTime;
    const freqs = {jump:510,orb:880,pad:680,portal:740,perfect:1040,speed:620,death:115,win:990};
    const f = freqs[kind] || 440;
    try {
      sfxGain.gain.cancelScheduledValues(t);
      sfxOsc.frequency.cancelScheduledValues(t);
      sfxOsc.frequency.setValueAtTime(f,t);
      sfxGain.gain.setValueAtTime(.0001,t);
      sfxGain.gain.linearRampToValueAtTime(kind==='death'?.055:.025,t+.008);
      sfxOsc.frequency.exponentialRampToValueAtTime(Math.max(50,f*(kind==='death'?.42:1.35)),t+.075);
      sfxGain.gain.exponentialRampToValueAtTime(.0001,t+(kind==='death'?.2:.12));
    } catch (_) { /* SFX must never interrupt the simulation. */ }
  }

  function musicPosition() {
    if (musicPlayback.playing && audioContext) {
      return musicPlayback.offset + Math.max(0,audioContext.currentTime-musicPlayback.startedAt);
    }
    return musicPlayback.offset;
  }

  function prepareSeamlessTrack(buffer, levelIndex) {
    // Modify the decoded buffer in place: one decoded track stays in RAM, with no long-buffer copy.
    const sampleRate = buffer.sampleRate;
    const frames = buffer.length;
    const L = LEVELS[levelIndex];
    const beatFrames = Math.max(1,Math.round(sampleRate*60/L.bpm));
    const barFrames = beatFrames*4;
    let loopStartFrame = barFrames*2;
    let loopEndFrame = Math.floor((frames-beatFrames*2)/barFrames)*barFrames;
    if (loopEndFrame-loopStartFrame < sampleRate*5) {
      loopStartFrame = Math.floor(frames*.15);
      loopEndFrame = Math.floor(frames*.94);
    }
    if (loopEndFrame-loopStartFrame < sampleRate*3) {
      loopStartFrame = Math.floor(frames*.1);
      loopEndFrame = Math.floor(frames*.9);
    }
    const fadeFrames = Math.max(1,Math.min(Math.floor(beatFrames*.48),Math.floor((loopEndFrame-loopStartFrame)*.10)));
    const tailStartFrame = loopEndFrame-fadeFrames;
    const headStartFrame = loopStartFrame-fadeFrames;

    // Equal-power crossfade at a beat-aligned bar boundary, so looping never jumps to the intro.
    for (let channel=0;channel<buffer.numberOfChannels;channel++) {
      const samples = buffer.getChannelData(channel);
      for (let i=0;i<fadeFrames;i++) {
        const t=(i+1)/fadeFrames;
        const out=Math.cos(t*Math.PI*.5);
        const incoming=Math.sin(t*Math.PI*.5);
        samples[tailStartFrame+i] = samples[tailStartFrame+i]*out + samples[headStartFrame+i]*incoming;
      }
    }
    musicLoopStart = loopStartFrame/sampleRate;
    musicLoopEnd = loopEndFrame/sampleRate;
    return buffer;
  }

  async function loadMusicBuffer(index) {
    if (musicBuffer && musicBufferIndex===index) return musicBuffer;
    if (musicLoadPromise) {
      if (musicLoadingIndex===index) return musicLoadPromise;
      try { await musicLoadPromise; } catch (_) {}
      if (musicBuffer && musicBufferIndex===index) return musicBuffer;
    }
    const ac = ensureAudioContext();
    if (!ac) throw new Error('Web Audio API недоступен');
    const filename = LEVELS[index].music;
    musicLoadingIndex = index;
    const task = (async()=>{
      const url = new URL(filename,document.baseURI).href;
      const response = await fetch(url,{cache:'force-cache'});
      if (!response.ok) throw new Error('Не удалось загрузить '+filename+' ('+response.status+')');
      const bytes = await response.arrayBuffer();
      const decoded = await ac.decodeAudioData(bytes.slice(0));
      const prepared = prepareSeamlessTrack(decoded,index);
      musicBuffer = prepared;
      musicBufferIndex = index;
      return prepared;
    })();
    musicLoadPromise = task;
    try { return await task; }
    finally {
      if (musicLoadPromise===task) { musicLoadPromise=null; musicLoadingIndex=-1; }
    }
  }

  function startMusicSource(offset) {
    if (!musicOn || gameState!=='run' || !audioContext || !musicBuffer || musicBufferIndex!==selectedLevel) return;
    const ac = ensureAudioContext();
    if (!ac) return;
    const logicalOffset = Math.max(0,Number(offset)||0);
    const loopLength = Math.max(.1,musicLoopEnd-musicLoopStart);
    const sourceOffset = logicalOffset < musicLoopEnd
      ? clamp(logicalOffset,0,Math.max(0,musicBuffer.duration-.04))
      : musicLoopStart+((logicalOffset-musicLoopEnd)%loopLength);
    try {
      const source = ac.createBufferSource();
      source.buffer = musicBuffer;
      source.loop = true;
      source.loopStart = musicLoopStart;
      source.loopEnd = musicLoopEnd;
      source.connect(musicFilter);
      const startAt = ac.currentTime+.025;
      musicPlayback.source = source;
      musicPlayback.offset = logicalOffset;
      musicPlayback.startedAt = startAt;
      musicPlayback.playing = true;
      musicPlayback.index = selectedLevel;
      source.onended = () => {
        if (musicPlayback.source===source) {
          musicPlayback.offset = musicPosition();
          musicPlayback.source = null;
          musicPlayback.playing = false;
          try { source.disconnect(); } catch (_) {}
        }
      };
      source.start(startAt,sourceOffset);
    } catch (_) {
      musicPlayback.source = null;
      musicPlayback.playing = false;
      toast('Не удалось запустить музыку. Нажми кнопку музыки ещё раз.');
    }
  }

  function stopMusic(reset=false) {
    musicGeneration++;
    const position = reset ? 0 : (gameState==='run' ? levelTime : musicPosition());
    const source = musicPlayback.source;
    musicPlayback.source = null;
    musicPlayback.playing = false;
    musicPlayback.offset = position;
    if (reset) musicPlayback.index = selectedLevel;
    if (source) {
      source.onended = null;
      try { source.stop(); } catch (_) {}
      try { source.disconnect(); } catch (_) {}
    }
  }

  function startMusic() {
    stopMusic(true);
    if (!musicOn) return;
    const ac = ensureAudioContext();
    if (!ac) { toast('Web Audio API недоступен в этом браузере'); return; }
    const generation = ++musicGeneration;
    const index = selectedLevel;
    musicPlayback.index = index;
    const startOffset = Math.max(0,levelTime);
    loadMusicBuffer(index).then(() => {
      if (generation!==musicGeneration || !musicOn || gameState!=='run' || selectedLevel!==index) return;
      startMusicSource(Math.max(startOffset,levelTime));
    }).catch(() => {
      if (generation===musicGeneration) toast('Не удалось загрузить трек. Проверь интернет и нажми «МУЗЫКА» ещё раз.');
    });
  }

  function resumeMusic() {
    if (!musicOn || gameState!=='run') return;
    const ac = ensureAudioContext();
    if (!ac) return;
    const index = selectedLevel;
    const offset = Math.max(0,levelTime); // Simulation time is the master clock after pause/toggle.
    if (musicBuffer && musicBufferIndex===index) {
      startMusicSource(offset);
      return;
    }
    const generation = ++musicGeneration;
    loadMusicBuffer(index).then(() => {
      if (generation===musicGeneration && musicOn && gameState==='run' && selectedLevel===index) startMusicSource(levelTime);
    }).catch(() => toast('Не удалось восстановить музыку.'));
  }

  function musicClockTime() {
    if (!musicOn) return levelTime;
    if (musicPlayback.playing && audioContext) return musicPosition();
    return gameState==='run' ? levelTime : musicPlayback.offset;
  }

  function musicIntensity() {
    const L = LEVELS[selectedLevel];
    const amount = selectedMode==='endless' ? clamp(world/30000,0,1) : clamp((world+playerX)/L.length,0,1);
    const progressEnergy = clamp((amount-.30)/.55,0,1);
    const speedEnergy = clamp((gameSpeed-1)/.38,0,1);
    return clamp(progressEnergy*.68+speedEnergy*.24+(playerMode==='wave'?.16:0)+(selectedMode==='rush'?.12:0),0,1);
  }

  function playAccentTone(frequency,endFrequency,volume,duration,when) {
    if (!audioContext || !musicAccentBus) return;
    let oscillator=null,gain=null;
    try {
      oscillator=audioContext.createOscillator();
      gain=audioContext.createGain();
      oscillator.type='sine';
      oscillator.frequency.setValueAtTime(frequency,when);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(20,endFrequency),when+duration*.72);
      gain.gain.setValueAtTime(.0001,when);
      gain.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),when+.006);
      gain.gain.exponentialRampToValueAtTime(.0001,when+duration);
      oscillator.connect(gain);gain.connect(musicAccentBus);
      oscillator.onended=()=>{try{oscillator.disconnect();gain.disconnect();}catch(_) {}};
      oscillator.start(when);oscillator.stop(when+duration+.015);
    } catch (_) {
      if(oscillator)try{oscillator.disconnect();}catch(_){}
      if(gain)try{gain.disconnect();}catch(_){}
    }
  }

  function playAccentNoise(volume,duration,when) {
    if (!audioContext || !musicNoiseBuffer || !musicAccentBus) return;
    let source=null,filter=null,gain=null;
    try {
      source=audioContext.createBufferSource();source.buffer=musicNoiseBuffer;
      filter=audioContext.createBiquadFilter();filter.type='highpass';filter.frequency.value=5200;
      gain=audioContext.createGain();gain.gain.setValueAtTime(.0001,when);
      gain.gain.linearRampToValueAtTime(volume,when+.003);
      gain.gain.exponentialRampToValueAtTime(.0001,when+duration);
      source.connect(filter);filter.connect(gain);gain.connect(musicAccentBus);
      source.onended=()=>{try{source.disconnect();filter.disconnect();gain.disconnect();}catch(_) {}};
      source.start(when);source.stop(when+duration+.01);
    } catch (_) {
      if(source)try{source.disconnect();}catch(_){}
      if(filter)try{filter.disconnect();}catch(_){}
      if(gain)try{gain.disconnect();}catch(_){}
    }
  }

  function scheduleMusicAccent(beatIndex,intensity) {
    if (!musicOn || !musicPlayback.playing || !audioContext || intensity<.28) return;
    const when=audioContext.currentTime+.012;
    const strength=.30+intensity*.70;
    const beat=beatIndex%4;
    if (beat===0) playAccentTone(105,43,.035*strength,.145,when);
    else if (beat===2) {
      playAccentTone(185,92,.020*strength,.105,when);
      playAccentNoise(.022*strength,.055,when);
    } else if (intensity>.55) {
      playAccentNoise(.009*strength,.035,when);
    }
  }

  function updateMusicMix(dt) {
    if (!musicOn || !musicPlayback.playing || !audioContext || !musicFilter || !musicBus) return;
    musicMixTimer-=dt;
    if (musicMixTimer>0) return;
    musicMixTimer=.16;
    const intensity=musicIntensity();
    const now=audioContext.currentTime;
    try {
      musicFilter.frequency.setTargetAtTime(14500+intensity*4500,now,.22);
      musicBus.gain.setTargetAtTime(.59+intensity*.105,now,.28);
      musicAccentBus.gain.setTargetAtTime(.28+intensity*.52,now,.18);
    } catch (_) {}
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
    const t=musicClockTime();
    const b=(t-L.offset)*L.bpm/60;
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
    if(h.side==='ceiling')return CEILING+h.h*ratio;
    const surface=h.side==='platform'?(h.baseY??FLOOR):FLOOR;
    return surface-rise;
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
      if(h.type==='block'||h.type==='column'){
        const hy=h.y===null?FLOOR-h.h:h.y;
        const overlapX=right>h.x+4 && px<h.x+h.w-4;
        const overlapY=py+ph>hy+5 && py<hy+h.h-4;
        if(overlapX&&overlapY)return true;
      }else if(h.type==='spike'){
        const left=Math.max(px+3,h.x+3),rgt=Math.min(right-3,h.x+h.w-3);
        if(rgt<=left)continue;
        const mid=(left+rgt)*.5;
        const y1=spikeSurface(h,left),y2=spikeSurface(h,mid),y3=spikeSurface(h,rgt);
        if(h.side==='ceiling'){
          if(py<y1+2 || py<y2+2 || py<y3+2)return true;
        }else if(py+ph>y1+2 || py+ph>y2+2 || py+ph>y3+2)return true;
      }else if(h.type==='saw'){
        if(circleRect(h.x+h.r,h.y,h.r*.72,px,py,pw,ph))return true;
      }
    }
    // Platform sides and undersides are solid; the top is handled by the landing resolver.
    for(let i=platformStart;i<platforms.length;i++){
      const p=platforms[i];if(p.x>right+5)break;if(p.x+p.w<px-5)continue;
      if(right>p.x+3&&px<p.x+p.w-3&&py+ph>p.y+4&&py<p.y+p.h-3)return true;
    }
    return false;
  }

  function resolveCubeSurfaces(previousBottom) {
    const left=world+playerX+6,right=world+playerX+PLAYER-6;
    const bottom=playerY+PLAYER;
    const center=world+playerX+PLAYER*.5;
    let landingY=Infinity;
    // The main floor remains the normal surface on all five original levels.
    if(floorSolidAt(center)&&bottom>=FLOOR&&bottom<=FLOOR+76&&previousBottom<=FLOOR+76)landingY=FLOOR;
    // Landable tops include both dedicated platforms and solid block/column hazards.
    // Their sides and undersides remain lethal; only a descending top contact is a landing.
    for(let i=platformStart;i<platforms.length;i++){
      const p=platforms[i];if(p.x>right+4)break;if(p.x+p.w<left-4)continue;
      const overlaps=right>p.x+2&&left<p.x+p.w-2;
      if(overlaps&&velocityY>=0&&previousBottom<=p.y+6&&bottom>=p.y-2&&p.y<landingY)landingY=p.y;
    }
    for(let i=hazardStart;i<hazards.length;i++){
      const h=hazards[i];if(h.x>right+4)break;if(h.x+h.w<left-4)continue;
      if(h.type!=='block'&&h.type!=='column')continue;
      const top=h.type==='block'?(h.y===null?FLOOR-h.h:h.y):h.y;
      const overlaps=right>h.x+2&&left<h.x+h.w-2;
      if(overlaps&&velocityY>=0&&previousBottom<=top+6&&bottom>=top-2&&top<landingY)landingY=top;
    }
    if(landingY!==Infinity){
      playerY=landingY-PLAYER;velocityY=0;grounded=true;return true;
    }
    grounded=false;
    return false;
  }

  function updatePortals() {
    const L=LEVELS[selectedLevel],px=world+playerX+PLAYER/2;
    while(portalIndex<L.portals.length && px>=L.portals[portalIndex].x){
      const p=L.portals[portalIndex++];
      playerMode=p.mode;
      if(p.mode==='ship'){
        playerY=340;velocityY=0;grounded=false;
        shipGraceUntil=px+(p.grace||600);shipAssistUntil=px+Math.min(420,p.grace||600);
        toast('SHIP · HOLD TO RISE · RELEASE TO FALL');
      }else if(p.mode==='wave'){
        playerY=FLOOR*.5-PLAYER*.5;velocityY=actionHeld?-L.waveSpeed:L.waveSpeed;grounded=false;
        waveSpeed=L.waveSpeed;toast('WAVE · HOLD ↗ · RELEASE ↘');
      }else{
        playerY=FLOOR-PLAYER;velocityY=0;grounded=true;shipGraceUntil=0;shipAssistUntil=0;
        toast('CUBE MODE · HOLD TO AUTO-JUMP');
      }
      beatPulse=1;sfx('portal');emit(playerX+PLAYER/2,playerY+PLAYER/2,1,16,1);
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
  function checkpointList(level=selectedLevel) {
    return practiceCheckpoints[level] || (practiceCheckpoints[level]=[]);
  }
  function syncCheckpointState() {
    const list=checkpointList();
    const latest=list.length?list[list.length-1]:null;
    checkpointWorld=latest?latest.world:0;
    return latest;
  }
  function saveLandingCheckpoint() {
    if(selectedMode!=='practice'||playerMode!=='cube'||!grounded)return;
    const list=checkpointList();
    const cp={world:Math.round(world),y:Math.round(playerY),progress:Math.floor(clamp((world+playerX)/LEVELS[selectedLevel].length*100,0,100)),mode:'cube',time:levelTime};
    const last=list[list.length-1];
    if(last && Math.abs(last.world-cp.world)<24 && Math.abs(last.y-cp.y)<4)return;
    list.push(cp);
    if(list.length>100)list.shift();
    checkpointWorld=cp.world;
    save();
    toast('AUTO CHECKPOINT · '+cp.progress+'%');
    emit(playerX+PLAYER/2,playerY+PLAYER+5,1,7,.55);
  }
  function updateCheckpointPanel() {
    const panel=$('checkpointPanel'),listEl=$('checkpointList');
    if(!panel||!listEl)return;
    const list=checkpointList();
    const visible=selectedMode==='practice' && list.length>0 && gameState!=='run' && gameState!=='editor';
    panel.style.display=visible?'block':'none';
    if(!visible)return;
    $('checkpointCount').textContent=list.length+' CHECKPOINT'+(list.length===1?'':'S');
    listEl.innerHTML='';
    for(let i=list.length-1;i>=0;i--){
      const cp=list[i],row=document.createElement('div');row.className='checkpoint-row';
      const label=document.createElement('span');label.textContent=(i===list.length-1?'ПОСЛЕДНИЙ · ':'')+cp.progress+'%';
      const del=document.createElement('button');del.type='button';del.className='checkpoint-delete';del.dataset.deleteCheckpoint=String(i);del.textContent='УДАЛИТЬ';
      row.append(label,del);listEl.append(row);
    }
  }
  function deleteCheckpoint(index) {
    const list=checkpointList();
    if(index<0||index>=list.length)return;
    list.splice(index,1);syncCheckpointState();save();updateCheckpointPanel();
    toast('CHECKPOINT УДАЛЁН');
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
    if(practiceRespawnTimer){clearTimeout(practiceRespawnTimer);practiceRespawnTimer=null;}
    progress=Math.floor(clamp((world+playerX)/LEVELS[selectedLevel].length*100,0,100));
    if(selectedMode==='endless')distanceBest=Math.max(distanceBest,Math.floor(world/100));
    else best[selectedLevel]=Math.max(best[selectedLevel],progress);
    save();setState('dead');updateMenu();
    if(selectedMode==='practice'&&checkpointList().length){
      practiceRespawnTimer=setTimeout(()=>{
        practiceRespawnTimer=null;
        if(gameState==='dead'&&selectedMode==='practice'&&checkpointList().length)resetRun(true);
      },420);
    }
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
    while(platformStart<platforms.length&&platforms[platformStart].x+platforms[platformStart].w<cutoff)platformStart++;
    while(floorGapStart<floorGaps.length&&floorGaps[floorGapStart].x+floorGaps[floorGapStart].w<cutoff)floorGapStart++;
    // Compact occasionally, not every frame. This prevents Endless mode from growing without bound.
    if(hazardStart>=24){hazards.splice(0,hazardStart);hazardStart=0;}
    if(orbStart>=16){orbs.splice(0,orbStart);orbStart=0;}
    if(padStart>=16){pads.splice(0,padStart);padStart=0;}
    if(platformStart>=12){platforms.splice(0,platformStart);platformStart=0;}
    if(floorGapStart>=8){floorGaps.splice(0,floorGapStart);floorGapStart=0;}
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
    if(info.index!==-1 && info.index!==lastBeatIndex){
      lastBeatIndex=info.index;beatPulse=1;
      if(musicPlayback.playing)scheduleMusicAccent(info.index,musicIntensity());
    }
    updateMusicMix(dt);
    world += L.baseSpeed*gameSpeed*modeSpeedFactor*dt;
    updateMovingHazards();
    updateSpeed();
    updatePortals();

    if(playerMode==='cube'){
      const previousBottom=playerY+PLAYER;
      const wasGrounded=grounded;
      velocityY += L.gravity*dt;
      playerY += velocityY*dt;
      const landed=resolveCubeSurfaces(previousBottom)&&!wasGrounded;
      if(landed)saveLandingCheckpoint();
      if(actionHeld&&landed&&jumpLock<=0)jump(true);
      if(playerY>H+55){killPlayer();return;}
      const px=world+playerX+PLAYER/2;
      for(let i=padStart;i<pads.length;i++){
        const p=pads[i];
        if(!p.used && px>=p.x && px<=p.x+p.w+PLAYER*.45 && grounded){
          p.used=true;velocityY=-1120;grounded=false;jumpLock=.095;sfx('pad');emit(playerX+PLAYER/2,FLOOR-8,0,9,.8);
        }
      }
    }else if(playerMode==='ship'){
      const shipX=world+playerX+PLAYER/2;
      if(!actionHeld && shipX<shipAssistUntil){
        const center=360,error=center-(playerY+PLAYER/2);
        velocityY=clamp(velocityY+error*5.2*dt,-220,220);
      }else{
        const accel=actionHeld?-1650:980;
        velocityY=clamp(velocityY+accel*dt,-355,355);
      }
      playerY+=velocityY*dt;
      if(shipX<shipGraceUntil){
        if(playerY<292){playerY=292;velocityY=Math.max(0,velocityY);}
        if(playerY>430){playerY=430;velocityY=Math.min(0,velocityY);}
      }else if(playerY<CEILING+10 || playerY>FLOOR-PLAYER-2){killPlayer();return;}
    }else if(playerMode==='wave'){
      // Low-cost 45-degree wave movement: input direction changes immediately on pointer events.
      velocityY=actionHeld?-L.waveSpeed:L.waveSpeed;
      playerY+=velocityY*dt;
      if(playerY<CEILING+7 || playerY>FLOOR-PLAYER-7){killPlayer();return;}
    }

    if(checkCollision()){killPlayer();return;}
    prunePastObjects();
    progress=Math.floor(clamp((world+playerX)/L.length*100,0,100));
    if(selectedMode==='endless'){
      while(world+logicalW+1100>nextEndlessX)addEndlessBatch();
      distanceBest=Math.max(distanceBest,Math.floor(world/100));
    }else if(world+playerX>=L.length){winLevel();return;}

    // Fixed-size world-space trail and particle pools: no allocations in the physics loop.
    for(let i=trail.length-1;i>0;i--){trail[i].x=trail[i-1].x;trail[i].y=trail[i-1].y;}
    trail[0].x=world+playerX+PLAYER/2;trail[0].y=playerY+PLAYER/2;trailCount=Math.min(trail.length,trailCount+1);
    for(let i=0;i<particles.length;i++){
      const p=particles[i];if(p.age<p.life){p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=380*dt;}
    }
    shake=Math.max(0,shake-dt*22);
    hudTimer+=dt;
    if(hudTimer>.1){updateHud();hudTimer=0;}
  }

  function updateHud() {
    const L=LEVELS[selectedLevel];
    $('hudLevel').textContent=selectedMode==='endless'?L.name+' · ENDLESS':selectedMode==='rush'?L.name+' · RUSH':L.name;
    const trackTime=musicClockTime();
    const lyric=LEVELS[selectedLevel].lyrics.find(v=>musicOn&&trackTime>=v.t&&trackTime<v.t+2.35);
    $('hudBeat').textContent=playerMode==='ship'?'SHIP · HOLD ↑ / RELEASE ↓':playerMode==='wave'?'WAVE · HOLD ↗ / RELEASE ↘':lyric?lyric.text:beatTextTimer>0?beatText:(beatCombo>1?'COMBO ×'+beatCombo:'HIT THE BEAT');
    $('hudSpeed').textContent='×'+(gameSpeed*modeSpeedFactor).toFixed(2);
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
    }else if(L.theme==='underwater'){
      for(let i=0;i<27;i++){
        const x=(i*83+17)%Math.ceil(logicalW), y=165+(i*61)%330, r=7+(i*13)%20;
        b.strokeStyle='rgba(105,245,229,.30)';b.lineWidth=2;b.beginPath();b.arc(x,y,r,0,TAU);b.stroke();
        b.fillStyle='rgba(75,200,230,.12)';b.fillRect(x-r*.35,y+r+8,r*.7,15+(i%4)*7);
      }
      b.fillStyle='rgba(44,190,202,.13)';for(let i=0;i<13;i++){const x=i*125-30;b.beginPath();b.moveTo(x,FLOOR);b.lineTo(x+25,FLOOR-75-(i%3)*35);b.lineTo(x+62,FLOOR);b.fill();}
    }else if(L.theme==='crystal'){
      for(let i=0;i<23;i++){
        const x=i*90-25,h=95+(i*43)%190;b.fillStyle='rgba(147,98,220,.25)';b.beginPath();b.moveTo(x,FLOOR);b.lineTo(x+26,FLOOR-h);b.lineTo(x+63,FLOOR-22);b.lineTo(x+83,FLOOR);b.closePath();b.fill();
        b.strokeStyle='rgba(205,170,255,.35)';b.lineWidth=2;b.stroke();
      }
    }else if(L.theme==='sunset'){
      for(let i=0;i<8;i++){const y=165+i*37;b.fillStyle=`rgba(255,${110+i*10},150,${.035+i*.008})`;b.fillRect(0,y,Math.ceil(logicalW),15);}
      for(let i=0;i<14;i++){const x=i*108-25,h=45+(i*31)%120;b.fillStyle='rgba(62,23,75,.48)';b.fillRect(x,FLOOR-h,76,h);b.strokeStyle='rgba(255,190,105,.24)';b.strokeRect(x,FLOOR-h,76,h);}
    }else if(L.theme==='glitch'){
      for(let i=0;i<36;i++){const x=(i*71)%Math.ceil(logicalW),y=125+(i*47)%420,w=18+(i*17)%90;b.fillStyle=i%2?'rgba(75,240,255,.10)':'rgba(255,65,215,.12)';b.fillRect(x,y,w,3+(i%4)*2);}
      for(let i=0;i<15;i++){const x=i*105-15;b.strokeStyle='rgba(127,96,255,.27)';b.beginPath();b.moveTo(x,CEILING);b.lineTo(x+55,FLOOR);b.stroke();}
    }else if(L.theme==='columns'){
      for(let i=0;i<20;i++){
        const x=i*112-22,w=40+(i%3)*16,h=95+(i*47)%210;
        b.fillStyle='rgba(72,20,105,.56)';b.fillRect(x,FLOOR-h,w,h);
        b.fillStyle='rgba(8,9,34,.52)';b.fillRect(x+7,FLOOR-h+10,w-14,h-20);
        b.fillStyle='rgba(232,121,255,.28)';b.fillRect(x-2,FLOOR-h+3,w+4,4);
        b.strokeStyle='rgba(99,232,255,.24)';b.lineWidth=2;b.strokeRect(x,FLOOR-h,w,h);
      }
      for(let i=0;i<9;i++){
        const x=i*218+35,y=130+(i%3)*47,w=108+(i%2)*30;
        b.fillStyle='rgba(85,31,128,.34)';b.fillRect(x,y,w,12);
        b.fillStyle='rgba(232,121,255,.38)';b.fillRect(x,y+9,w,3);
      }
    }else if(L.theme==='platform'){
      for(let i=0;i<22;i++){
        const x=i*94-18,h=70+(i*53)%185,w=56+(i*17)%34;
        b.fillStyle='rgba(18,55,91,.82)';b.fillRect(x,FLOOR-h,w,h);
        b.strokeStyle='rgba(103,245,255,.28)';b.lineWidth=2;b.strokeRect(x,FLOOR-h,w,h);
        b.fillStyle='rgba(177,138,255,.22)';for(let yy=FLOOR-h+17;yy<FLOOR-12;yy+=27)b.fillRect(x+12,yy,5,10);
      }
      for(let i=0;i<8;i++){const x=i*186+38,y=235+(i%3)*55;b.fillStyle='rgba(60,125,170,.28)';b.fillRect(x,y,112,12);b.fillStyle='rgba(103,245,255,.44)';b.fillRect(x,y,112,3);}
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
    // Live spectrum analyser makes the currently playing soundtrack visible in the game background.
    // Its typed array is allocated once with AudioContext; no frame-loop heap allocation is needed.
    const analyserActive=!!(musicOn&&musicPlayback.playing&&audioContext&&audioContext.state==='running'&&musicAnalyser&&musicFrequencyData);
    if(analyserActive)musicAnalyser.getByteFrequencyData(musicFrequencyData);
    const barCount=32,barW=logicalW/barCount,base=FLOOR-12;
    for(let i=0;i<barCount;i++){
      let v;
      if(analyserActive){
        const t=i/(barCount-1);
        const bin=clamp(2+Math.floor(t*t*48),0,musicFrequencyData.length-1);
        v=Math.pow(musicFrequencyData[bin]/255,1.18);
      }else{
        v=.08+.22*(.5+.5*Math.sin(i*1.71+beatPhase*TAU));
      }
      const beatBoost=beatPulse*(analyserActive ? .30 : .12);
      const bh=4+v*(analyserActive ? 36 : 14)+beatBoost*13;
      ctx.fillStyle=i%4===0?col.accent:col.secondary;
      ctx.globalAlpha=analyserActive ? .24+v*.58 : .16+v*.34;
      ctx.fillRect(i*barW+2,base-bh,Math.max(1,barW-4),bh);
      if(analyserActive&&v>.48){
        ctx.globalAlpha=.22+v*.28;
        ctx.fillRect(i*barW+2,base-bh-3,Math.max(1,barW-4),2);
      }
    }
    ctx.globalAlpha=1;
  }
  function drawFloor() {
    const C=LEVELS[selectedLevel].colors;
    const theme=LEVELS[selectedLevel].theme;
    const floorColor=theme==='underwater'?'#07354a':theme==='crystal'?'#24153f':theme==='sunset'?'#3b1b42':theme==='glitch'?'#12102f':theme==='platform'?'#102b47':theme==='columns'?'#251039':'#101b3b';
    ctx.fillStyle=floorColor;ctx.fillRect(0,FLOOR,logicalW,H-FLOOR);
    // Cut clean, dark pits from the floor on levels with real platform gaps.
    for(let i=floorGapStart;i<floorGaps.length;i++){
      const gap=floorGaps[i],x=gap.x-world;if(x>logicalW+4)break;
      const gx=Math.max(0,x),gw=Math.min(logicalW,x+gap.w)-gx;if(gw<=0)continue;
      ctx.fillStyle='#030713';ctx.fillRect(gx,FLOOR,gw,H-FLOOR);
      ctx.fillStyle=C.hazard+'30';ctx.fillRect(gx,FLOOR,gw,5);
      ctx.fillStyle=C.accent;ctx.fillRect(gx,FLOOR-2,3,8);ctx.fillRect(gx+gw-3,FLOOR-2,3,8);
      ctx.strokeStyle=C.secondary+'66';ctx.lineWidth=1;
      for(let xx=gx+18;xx<gx+gw;xx+=34){ctx.beginPath();ctx.moveTo(xx,FLOOR+7);ctx.lineTo(xx-13,H);ctx.stroke();}
    }
    ctx.strokeStyle=C.accent+'35';ctx.lineWidth=1;
    const off=(world*.72)%52;for(let x=-off;x<logicalW;x+=52){if(floorSolidAt(world+x)){ctx.beginPath();ctx.moveTo(x,FLOOR+4);ctx.lineTo(x-25,H);ctx.stroke();}}
    if(playerMode==='ship'){
      ctx.fillStyle='rgba(62,202,255,.08)';ctx.fillRect(0,CEILING-3,logicalW,3);
      ctx.fillStyle='rgba(22,31,68,.65)';ctx.fillRect(0,0,logicalW,CEILING-4);
      ctx.strokeStyle='rgba(70,219,255,.25)';ctx.beginPath();ctx.moveTo(0,CEILING);ctx.lineTo(logicalW,CEILING);ctx.stroke();
    }
    // Draw the top edge only where ground exists.
    let cursor=0;
    for(let i=floorGapStart;i<floorGaps.length;i++){
      const gap=floorGaps[i],x=gap.x-world;if(x>logicalW)break;
      const gx=clamp(x,0,logicalW);
      if(gx>cursor){ctx.fillStyle=C.accent;ctx.fillRect(cursor,FLOOR-2,gx-cursor,3);}
      cursor=Math.max(cursor,clamp(x+gap.w,0,logicalW));
    }
    if(cursor<logicalW){ctx.fillStyle=C.accent;ctx.fillRect(cursor,FLOOR-2,logicalW-cursor,3);}
  }
  function drawPlatforms() {
    const C=LEVELS[selectedLevel].colors;
    for(let i=platformStart;i<platforms.length;i++){
      const p=platforms[i],x=p.x-world;if(x>logicalW+20)break;if(x+p.w<-20)continue;
      // Solid, landable block. Deep bodies read as columns; shallow bodies stay floating ledges.
      const tower=p.h>58;
      ctx.fillStyle=C.block;ctx.fillRect(x,p.y,p.w,p.h);
      ctx.fillStyle=C.secondary+'55';ctx.fillRect(x+4,p.y+7,p.w-8,Math.max(4,p.h-11));
      ctx.fillStyle=C.accent;ctx.fillRect(x-1,p.y,p.w+2,4);
      ctx.fillStyle='#efffff';ctx.fillRect(x+8,p.y+1,Math.min(28,p.w-16),2);
      ctx.fillStyle='rgba(4,12,34,.76)';
      for(let xx=x+12;xx<x+p.w-9;xx+=tower?30:42){
        ctx.fillRect(xx,p.y+12,Math.min(tower?13:21,p.w-18),Math.max(5,Math.min(10,p.h-16)));
      }
      if(tower){
        ctx.strokeStyle=C.secondary+'88';ctx.lineWidth=1;
        for(let yy=p.y+31;yy<p.y+p.h-8;yy+=27){ctx.beginPath();ctx.moveTo(x+5,yy);ctx.lineTo(x+p.w-5,yy);ctx.stroke();}
        ctx.fillStyle=C.accent+'55';ctx.fillRect(x+5,p.y+p.h-7,p.w-10,3);
        ctx.fillStyle='rgba(235,249,255,.52)';ctx.fillRect(x+7,p.y+8,3,Math.max(8,p.h-16));
      }else{
        ctx.fillStyle='rgba(4,12,34,.72)';ctx.fillRect(x+7,p.y+12,Math.max(6,p.w-14),Math.max(6,p.h-19));
      }
      ctx.strokeStyle=C.accent+'aa';ctx.lineWidth=1.15;ctx.strokeRect(x+.5,p.y+.5,p.w-1,p.h-1);
      ctx.fillStyle=C.hazard+'55';ctx.fillRect(x+5,p.y+p.h-3,p.w-10,2);
    }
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
      }else if(h.type==='column'){
        const y=h.y;
        if(y===CEILING){
          ctx.strokeStyle=C.secondary+'88';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+h.w*.5,CEILING-32);ctx.lineTo(x+h.w*.5,y);ctx.stroke();
          ctx.fillStyle=C.accent+'88';ctx.fillRect(x+h.w*.5-3,CEILING-35,6,3);
        }
        ctx.fillStyle=C.block;ctx.fillRect(x,y,h.w,h.h);
        ctx.fillStyle='rgba(8,7,31,.62)';ctx.fillRect(x+7,y+8,h.w-14,h.h-16);
        ctx.fillStyle=C.secondary+'66';ctx.fillRect(x+4,y+8,4,h.h-16);ctx.fillRect(x+h.w-8,y+8,4,h.h-16);
        ctx.fillStyle=C.accent;ctx.fillRect(x-3,y+3,h.w+6,5);ctx.fillRect(x-3,y+h.h-8,h.w+6,5);
        ctx.fillStyle='rgba(245,238,255,.62)';
        for(let yy=y+18;yy<y+h.h-12;yy+=27)ctx.fillRect(x+13,yy,h.w-26,3);
        ctx.strokeStyle='#fff0ff';ctx.lineWidth=1.35;ctx.strokeRect(x+.7,y+.7,h.w-1.4,h.h-1.4);
      }else if(h.type==='spike'){
        const base=h.side==='ceiling'?CEILING+h.h:h.side==='platform'?(h.baseY??FLOOR):FLOOR;
        const top=h.side==='ceiling'?CEILING:base-h.h;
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
    for(let i=0;i<L.portals.length;i++){
      const p=L.portals[i],x=p.x-world;if(x<-55||x>logicalW+55)continue;
      const hue=p.mode==='wave'?'#ff61df':p.mode==='ship'?'#62f2ff':'#b99aff';
      ctx.save();ctx.translate(x,350);ctx.shadowColor=hue;ctx.shadowBlur=18;ctx.strokeStyle=hue;ctx.lineWidth=6;
      ctx.beginPath();ctx.ellipse(0,0,24,66,0,0,TAU);ctx.stroke();ctx.shadowBlur=0;ctx.strokeStyle='#efffff';ctx.lineWidth=2;
      ctx.beginPath();ctx.ellipse(0,0,13,51,0,0,TAU);ctx.stroke();ctx.restore();
    }
    if(selectedLevel===CUSTOM_LEVEL_INDEX){
      for(let i=1;i<L.zones.length;i++){
        const z=L.zones[i],x=z.x-world;if(x<-65||x>logicalW+65)continue;
        ctx.save();ctx.translate(x,350);ctx.strokeStyle='#ffe27a';ctx.shadowColor='#ffd45c';ctx.shadowBlur=14;ctx.lineWidth=4;
        ctx.beginPath();ctx.ellipse(0,0,19,58,0,0,TAU);ctx.stroke();ctx.shadowBlur=0;
        ctx.fillStyle='#fff0ad';ctx.font='900 11px system-ui';ctx.textAlign='center';ctx.fillText('×'+z.m.toFixed(2),0,-72);ctx.restore();
      }
    }
  }
  function drawPlayer() {
    const C=LEVELS[selectedLevel].colors;
    if(trailCount>1){
      // History is stored in world coordinates; subtracting camera world position makes it extend behind the player.
      const oldest=trail[trailCount-1],newest=trail[0];
      const oldX=oldest.x-world,newX=newest.x-world;
      const wave=playerMode==='wave';
      const wakeColor=wave?(selectedLevel===6?'#ffe13a':'#ff4cdd'):playerMode==='ship'?C.accent:C.secondary;
      const outerWidth=wave?(selectedLevel===6?32:27):playerMode==='ship'?21:17;
      const innerWidth=wave?(selectedLevel===6?15:12):playerMode==='ship'?9:7;
      const gradient=ctx.createLinearGradient(oldX,oldest.y,newX,newest.y);
      gradient.addColorStop(0,'rgba(255,255,255,0)');
      gradient.addColorStop(.24,wakeColor+'35');
      gradient.addColorStop(.72,wakeColor+'c9');
      gradient.addColorStop(1,C.player);

      ctx.save();
      ctx.lineCap='round';
      ctx.lineJoin='round';
      ctx.beginPath();
      for(let i=trailCount-1;i>=0;i--){
        const point=trail[i],sx=point.x-world;
        if(i===trailCount-1)ctx.moveTo(sx,point.y);else ctx.lineTo(sx,point.y);
      }
      // Broad soft glow, but a restrained blur keeps the mobile GPU workload low.
      ctx.globalAlpha=wave ? .34 : .24;
      ctx.strokeStyle=wakeColor;
      ctx.lineWidth=outerWidth;
      ctx.shadowColor=wakeColor;
      ctx.shadowBlur=quality==='low' ? 0 : 10;
      ctx.stroke();
      // Saturated ribbon and narrow white-hot core, similar to the reference wave trail.
      ctx.shadowBlur=0;
      ctx.globalAlpha=.96;
      ctx.strokeStyle=gradient;
      ctx.lineWidth=innerWidth;
      ctx.stroke();
      ctx.globalAlpha=wave ? .90 : .66;
      ctx.strokeStyle='rgba(245,253,255,.94)';
      ctx.lineWidth=wave ? 3.2 : 2.1;
      ctx.stroke();
      ctx.restore();
    }
    const cx=playerX+PLAYER/2,cy=playerY+PLAYER/2;ctx.save();ctx.translate(cx,cy);
    if(playerMode==='cube'){
      const rotation=grounded?Math.floor(levelTime*9*gameSpeed)*Math.PI/2:clamp(velocityY*.00065,-.8,.8);
      ctx.rotate(rotation);ctx.fillStyle=C.player;ctx.fillRect(-PLAYER/2,-PLAYER/2,PLAYER,PLAYER);
      ctx.fillStyle='#d9ffff';ctx.fillRect(-PLAYER/2+3,-PLAYER/2+3,PLAYER-6,5);
      ctx.strokeStyle='#f0ffff';ctx.lineWidth=2;ctx.strokeRect(-PLAYER/2+1,-PLAYER/2+1,PLAYER-2,PLAYER-2);
      ctx.fillStyle='#11234e';ctx.fillRect(-9,-5,6,8);ctx.fillRect(4,-5,6,8);ctx.fillStyle='#fff';ctx.fillRect(-8,-4,2,3);ctx.fillRect(5,-4,2,3);
    }else if(playerMode==='ship'){
      // Sleek jet silhouette: pointed nose, swept wings, twin stabilizers and a visible engine flame.
      ctx.rotate(clamp(velocityY/900,-.55,.55));
      if(actionHeld){ctx.fillStyle='#ffb34f';ctx.beginPath();ctx.moveTo(-20,-5);ctx.lineTo(-39-Math.sin(levelTime*32)*5,0);ctx.lineTo(-20,5);ctx.closePath();ctx.fill();}
      ctx.fillStyle=C.secondary;ctx.beginPath();ctx.moveTo(-17,-2);ctx.lineTo(-8,-15);ctx.lineTo(5,-9);ctx.lineTo(13,-6);ctx.lineTo(24,0);ctx.lineTo(13,6);ctx.lineTo(5,9);ctx.lineTo(-8,15);ctx.closePath();ctx.fill();
      ctx.fillStyle=C.player;ctx.beginPath();ctx.moveTo(25,0);ctx.lineTo(-14,-5);ctx.lineTo(-7,0);ctx.lineTo(-14,5);ctx.closePath();ctx.fill();
      ctx.strokeStyle='#f2ffff';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(25,0);ctx.lineTo(-14,-5);ctx.lineTo(-7,0);ctx.lineTo(-14,5);ctx.closePath();ctx.stroke();
      ctx.fillStyle='#d9fbff';ctx.beginPath();ctx.moveTo(5,-5);ctx.lineTo(13,0);ctx.lineTo(5,5);ctx.closePath();ctx.fill();
      ctx.fillStyle='#17254b';ctx.fillRect(-12,-2,7,4);
    }else{
      // Wave mode is drawn as a sharp arrowhead, not a diamond; its 45-degree vector remains unchanged.
      ctx.rotate(velocityY<0?-Math.PI/4:Math.PI/4);ctx.fillStyle=selectedLevel===6?'#352052':C.player;ctx.beginPath();ctx.moveTo(20,0);ctx.lineTo(-14,-12);ctx.lineTo(-7,0);ctx.lineTo(-14,12);ctx.closePath();ctx.fill();
      ctx.strokeStyle=selectedLevel===6?'#fff0a0':'#f4ffff';ctx.lineWidth=2.2;ctx.stroke();ctx.fillStyle='#fff';ctx.fillRect(-5,-2,7,4);
      ctx.shadowColor=selectedLevel===6?'#ffe13a':C.accent;ctx.shadowBlur=quality==='low'?0:12;ctx.strokeStyle=selectedLevel===6?'#ffe13a':C.accent;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-9,0);ctx.lineTo(-21,0);ctx.stroke();ctx.shadowBlur=0;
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
    if(shake>0&&quality!=='low'&&gameState!=='editor')ctx.translate(Math.sin(levelTime*71)*shake,Math.cos(levelTime*67)*shake);
    drawBackground();drawFloor();drawPlatforms();drawHazards();drawObjects();
    if(gameState==='editor')drawEditorOverlay();else drawPlayer();
    drawParticles();drawFps();ctx.restore();
  }

  function pushCreatorUndo() {
    creatorUndoStack.push(JSON.stringify(customLevelData));
    if(creatorUndoStack.length>60)creatorUndoStack.shift();
  }
  function rebuildCustomEditorScene() {
    applyCustomLevelMetadata();buildLevel(CUSTOM_LEVEL_INDEX);world=creatorCameraX;levelTime=0;
  }
  function saveCustomLevel(invalidateCheckpoints=true) {
    customLevelData=sanitizeCustomLevel(customLevelData);applyCustomLevelMetadata();
    // Geometry edits invalidate saved landing positions. Metadata-only edits do not.
    if(invalidateCheckpoints){practiceCheckpoints[CUSTOM_LEVEL_INDEX]=[];syncCheckpointState();}
    save();rebuildCustomEditorScene();toast('УРОВЕНЬ СОХРАНЁН · '+customLevelData.objects.length+' ОБЪЕКТОВ');
  }
  function openCreator() {
    creatorPreviousLevel=selectedLevel;selectedLevel=CUSTOM_LEVEL_INDEX;creatorCameraX=0;world=0;
    creatorCursor.active=false;creatorUndoStack.length=0;applyCustomLevelMetadata();buildLevel(CUSTOM_LEVEL_INDEX);
    setState('editor');updateCreatorTools();
  }
  function closeCreator() {
    selectedLevel=creatorPreviousLevel;world=0;buildBackground();setState('menu');updateMenu();
  }
  function updateCreatorTools() {
    document.querySelectorAll('.creator-tool').forEach(btn=>btn.classList.toggle('selected',btn.dataset.tool===creatorTool));
    const label=$('creatorToolLabel');if(label)label.textContent='ИНСТРУМЕНТ: '+creatorTool.toUpperCase();
    const count=$('creatorObjectCount');if(count)count.textContent=customLevelData.objects.length+' ОБЪЕКТОВ';
    const length=$('creatorLengthLabel');if(length)length.textContent=Math.round(customLevelData.length/1000)+'K';
    const syncSelect=(el,value,label)=>{if(!el)return;const v=String(value);if(!Array.from(el.options).some(o=>o.value===v)){const opt=document.createElement('option');opt.value=v;opt.textContent=label+' '+v;el.append(opt);}el.value=v;};
    syncSelect($('creatorBaseSpeed'),customLevelData.baseSpeed,'БАЗА');
    syncSelect($('creatorBpm'),customLevelData.bpm,'BPM');
    const name=$('creatorName');if(name&&document.activeElement!==name)name.value=customLevelData.name;
  }
  function snapGrid(v){return Math.round(v/40)*40;}
  function nearestEditorSurface(x,y) {
    let bestSurface=null,bestDist=58;
    for(const o of customLevelData.objects){
      if(!['block','column','platform'].includes(o.type)||x<o.x-4||x>o.x+o.w+4)continue;
      const d=Math.abs(y-o.y);if(d<bestDist){bestDist=d;bestSurface=o.y;}
    }
    return bestSurface;
  }
  function pushCreatorObject(obj) {
    pushCreatorUndo();customLevelData.objects.push(obj);
    const objectReach=obj.x+Math.max(Number(obj.w)||0,(Number(obj.r)||0)*2,240)+700;
    if(objectReach>customLevelData.length)customLevelData.length=Math.min(60000,snapGrid(objectReach+900));
    saveCustomLevel();updateCreatorTools();
  }
  function editorPlaceAt(e) {
    const rect=canvas.getBoundingClientRect();
    const sx=clamp((e.clientX-rect.left)/rect.width*logicalW,0,logicalW);
    const sy=clamp((e.clientY-rect.top)/rect.height*H,CEILING,FLOOR);
    creatorCursor={x:sx,y:sy,active:true};
    const x=Math.max(0,snapGrid(world+sx)),y=snapGrid(sy);
    if(creatorTool==='erase'){
      let hit=-1,dist=Infinity;
      for(let i=0;i<customLevelData.objects.length;i++){
        const o=customLevelData.objects[i];
        const cx=o.x+(o.w||o.r*2||40)*.5;
        const cy=o.type==='spike'?(o.side==='platform'?(o.baseY||FLOOR)-20:o.side==='ceiling'?CEILING+22:FLOOR-20):o.type==='portal'||o.type==='speed'?360:o.type==='pad'||o.type==='pit'?FLOOR-10:(o.y??FLOOR-PLAYER/2)+(o.h||0)*.5;
        const d=Math.hypot(cx-x,cy-y);
        if(d<dist&&d<105){dist=d;hit=i;}
      }
      if(hit>=0){pushCreatorUndo();customLevelData.objects.splice(hit,1);saveCustomLevel();updateCreatorTools();}
      else toast('РЯДОМ НЕТ ОБЪЕКТА ДЛЯ УДАЛЕНИЯ');
      return;
    }
    let o=null;
    const size=creatorSizeScale;
    if(creatorTool==='block'){
      const dim=80*size;o={type:'block',x:Math.max(0,x-dim/2),y:clamp(y,CEILING+20,FLOOR-dim),w:dim,h:dim};
    }else if(creatorTool==='column'){
      const width=64*size,top=clamp(y,CEILING+10,FLOOR-90);o={type:'column',x:Math.max(0,x-width/2),y:top,w:width,h:FLOOR-top};
    }else if(creatorTool==='platform'){
      const width=200*size;o={type:'platform',x:Math.max(0,x-width/2),y:clamp(y,CEILING+30,FLOOR-35),w:width,h:26};
    }else if(creatorTool==='spike'){
      const width=38*size,height=43*size,surface=nearestEditorSurface(x,y);
      if(surface!==null)o={type:'spike',x:Math.max(0,x-width/2),w:width,h:height,side:'platform',baseY:surface};
      else if(y<230)o={type:'spike',x:Math.max(0,x-width/2),w:width,h:height,side:'ceiling'};
      else o={type:'spike',x:Math.max(0,x-width/2),w:width,h:height,side:'floor'};
    }else if(creatorTool==='saw')o={type:'saw',x:Math.max(0,x-26*size),y:clamp(y,CEILING+28,FLOOR-28),r:26*size};
    else if(creatorTool==='orb')o={type:'orb',x,y:clamp(y,CEILING+28,FLOOR-28)};
    else if(creatorTool==='pad')o={type:'pad',x:Math.max(0,x-21)};
    else if(creatorTool==='ship'||creatorTool==='wave'||creatorTool==='cube')o={type:'portal',x,mode:creatorTool};
    else if(creatorTool==='speed')o={type:'speed',x,m:creatorSpeedValue};
    else if(creatorTool==='pit')o={type:'pit',x:Math.max(0,x),w:260*size};
    if(o)pushCreatorObject(o);
  }
  function drawEditorOverlay() {
    ctx.save();ctx.lineWidth=1;ctx.strokeStyle='rgba(134,210,255,.13)';
    const grid=80,first=Math.floor(world/grid)*grid;
    for(let gx=first;gx<world+logicalW+grid;gx+=grid){const sx=gx-world;ctx.beginPath();ctx.moveTo(sx,CEILING);ctx.lineTo(sx,FLOOR);ctx.stroke();}
    for(let gy=CEILING;gy<=FLOOR;gy+=40){ctx.beginPath();ctx.moveTo(0,gy);ctx.lineTo(logicalW,gy);ctx.stroke();}
    ctx.setLineDash([9,7]);ctx.strokeStyle='#8effbb';ctx.lineWidth=2;const endX=LEVELS[CUSTOM_LEVEL_INDEX].length-world;
    if(endX>=0&&endX<=logicalW){ctx.beginPath();ctx.moveTo(endX,CEILING);ctx.lineTo(endX,FLOOR);ctx.stroke();}
    ctx.setLineDash([]);
    if(creatorCursor.active){ctx.strokeStyle='#fff';ctx.fillStyle='rgba(255,255,255,.08)';ctx.lineWidth=2;
      const gx=snapGrid(world+creatorCursor.x)-world,gy=snapGrid(creatorCursor.y);
      ctx.beginPath();ctx.arc(gx,gy,13,0,TAU);ctx.fill();ctx.stroke();
      ctx.fillStyle='#eafaff';ctx.font='800 12px system-ui';ctx.textAlign='left';ctx.fillText(creatorTool.toUpperCase(),gx+18,gy-12);
    }
    ctx.fillStyle='#8effbb';ctx.font='900 12px system-ui';ctx.textAlign='left';ctx.fillText('START',18,CEILING+24);
    ctx.restore();
  }
  function makeCreatorCode() {
    const bytes=new TextEncoder().encode(JSON.stringify(sanitizeCustomLevel(customLevelData)));
    let binary='';for(let i=0;i<bytes.length;i++)binary+=String.fromCharCode(bytes[i]);
    return 'NOX1.'+btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  function importCreatorCode() {
    try{
      const raw=$('creatorCode').value.trim().replace(/^NOX1\./,'').replace(/-/g,'+').replace(/_/g,'/');
      if(!raw)throw new Error('empty');
      const binary=atob(raw.padEnd(Math.ceil(raw.length/4)*4,'='));
      const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
      const imported=sanitizeCustomLevel(JSON.parse(new TextDecoder().decode(bytes)));
      if(!imported.objects.length)throw new Error('empty map');
      pushCreatorUndo();customLevelData=imported;saveCustomLevel();updateCreatorTools();toast('КАРТА ИМПОРТИРОВАНА');
    }catch(_){toast('НЕ УДАЛОСЬ ПРОЧИТАТЬ КОД УРОВНЯ');}
  }
  function pauseGame() {
    if(gameState==='run'){
      inputUp();stopMusic(false);setState('pause');updateMenu();lastFrame=0;accumulator=0;
    }else if(gameState==='pause'){
      setState('run');resumeMusic();lastFrame=0;accumulator=0;$('screen').classList.add('hidden');
    }
  }
  function resetRun(fromCheckpoint=false) {
    if(practiceRespawnTimer){clearTimeout(practiceRespawnTimer);practiceRespawnTimer=null;}
    const L=LEVELS[selectedLevel];
    const checkpoint=fromCheckpoint?syncCheckpointState():null;
    world=checkpoint?checkpoint.world:0;levelTime=0;
    checkpointWorld=checkpoint?checkpoint.world:0;
    if(selectedLevel===CUSTOM_LEVEL_INDEX)applyCustomLevelMetadata();
    buildLevel(selectedLevel);resetDynamicObjects();
    portalIndex=0;playerMode='cube';
    const px=world+playerX+PLAYER/2;
    while(portalIndex<L.portals.length && px>=L.portals[portalIndex].x){playerMode=L.portals[portalIndex].mode;portalIndex++;}
    playerY=checkpoint?checkpoint.y:(playerMode==='ship'?340:playerMode==='wave'?FLOOR*.5-PLAYER*.5:FLOOR-PLAYER);
    velocityY=0;grounded=playerMode==='cube';
    shipGraceUntil=0;shipAssistUntil=0;
    if(playerMode==='ship'){
      const prior=L.portals[Math.max(0,portalIndex-1)];
      if(prior){shipGraceUntil=prior.x+(prior.grace||600);shipAssistUntil=prior.x+Math.min(420,prior.grace||600);}
    }
    waveSpeed=L.waveSpeed;jumpCount=0;
    modeSpeedFactor=selectedMode==='rush'?1.18:1;
    if(fromCheckpoint){
      let cursor=0,multiplier=L.zones.length?L.zones[0].m:1;
      const target=world+playerX;
      for(let i=1;i<L.zones.length;i++){
        const zone=L.zones[i];if(zone.x>=target)break;
        const next=Math.max(cursor,zone.x);
        levelTime+=(next-cursor)/(L.baseSpeed*multiplier*modeSpeedFactor);
        cursor=next;multiplier=zone.m;
      }
      if(cursor<target)levelTime+=(target-cursor)/(L.baseSpeed*multiplier*modeSpeedFactor);
    }
    speedZoneIndex=0;gameSpeed=1;
    while(speedZoneIndex<L.zones.length&&L.zones[speedZoneIndex].x<=world+playerX){gameSpeed=L.zones[speedZoneIndex].m;speedZoneIndex++;}
    for(let i=0;i<particles.length;i++)particles[i].life=0;
    for(let i=0;i<trail.length;i++){trail[i].x=world+playerX+PLAYER/2;trail[i].y=playerY+PLAYER/2;}
    trailCount=1;nextEndlessX=L.length+420;endlessSeed=0x51f15e;
    beatCombo=0;beatText='';beatTextTimer=0;lastBeatIndex=-1;accumulator=0;lastFrame=0;
    setState('run');startMusic();updateHud();
    progress=Math.floor(clamp((world+playerX)/L.length*100,0,100));
    if(fromCheckpoint)toast('CHECKPOINT · '+progress+'%');
  }

  function beginGame() {
    if(gameState==='pause'){pauseGame();return;}
    if(gameState==='dead'&&selectedMode==='practice'&&checkpointList().length){resetRun(true);return;}
    if(gameState==='menu'&&selectedMode==='practice'&&checkpointList().length){resetRun(true);return;}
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
      if(refreshSamples<3){displayRate=fps;refreshSamples++;}
      if(quality==='auto'){
        scaleCooldown=Math.max(0,scaleCooldown-.5);
        const targetFloor=displayRate*.90;
        if(fps<targetFloor)lowFpsSeconds+=.5;else lowFpsSeconds=Math.max(0,lowFpsSeconds-.35);
        if(lowFpsSeconds>=1.5&&scaleCooldown<=0&&renderScale>.70){renderScale=Math.max(.70,renderScale-.08);lowFpsSeconds=0;scaleCooldown=3;setCanvasSize();}
      }
    }
    render();
    rafId=requestAnimationFrame(frame);
  }

  $('playBtn').addEventListener('click',()=>{unlockAudioContext();initSfx();beginGame();});
  $('menuBtn').addEventListener('click',()=>{inputUp();stopMusic(true);setState('menu');updateMenu();});
  $('pauseBtn').addEventListener('click',pauseGame);
  $('musicBtn').addEventListener('click',()=>{
    musicOn=!musicOn;
    if(!musicOn)stopMusic(false);
    else {unlockAudioContext();if(gameState==='run')resumeMusic();}
    save();updateMenu();
  });
  $('sfxBtn').addEventListener('click',()=>{sfxOn=!sfxOn;if(sfxOn)initSfx();save();updateMenu();});
  $('qualityBtn').addEventListener('click',()=>{
    quality=quality==='auto'?'low':quality==='low'?'high':'auto';renderScale=1;lowFpsSeconds=0;scaleCooldown=0;setCanvasSize();save();updateMenu();toast('ГРАФИКА · '+quality.toUpperCase());
  });
  $('fullBtn').addEventListener('click',async()=>{
    try{if(document.fullscreenElement&&document.exitFullscreen)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else toast('Добавь игру на экран «Домой» для автономного режима');}
    catch(_){toast('iPhone: полноэкранный запуск доступен через «На экран Домой»');}
  });
  $('creatorLaunchBtn').addEventListener('click',openCreator);
  $('creatorExit').addEventListener('click',closeCreator);
  $('creatorUndo').addEventListener('click',()=>{
    if(!creatorUndoStack.length){toast('НЕТ ДЕЙСТВИЙ ДЛЯ ОТМЕНЫ');return;}
    customLevelData=sanitizeCustomLevel(JSON.parse(creatorUndoStack.pop()));saveCustomLevel();updateCreatorTools();toast('ДЕЙСТВИЕ ОТМЕНЕНО');
  });
  $('creatorClear').addEventListener('click',()=>{
    if(!customLevelData.objects.length){toast('КАРТА УЖЕ ПУСТАЯ');return;}
    pushCreatorUndo();customLevelData.objects=[];saveCustomLevel();updateCreatorTools();
  });
  $('creatorSave').addEventListener('click',()=>saveCustomLevel(false));
  $('creatorTest').addEventListener('click',()=>{
    saveCustomLevel(false);selectedLevel=CUSTOM_LEVEL_INDEX;selectedMode='classic';resetRun(false);
  });
  $('creatorPanLeft').addEventListener('click',()=>{creatorCameraX=Math.max(0,creatorCameraX-640);world=creatorCameraX;});
  $('creatorPanRight').addEventListener('click',()=>{creatorCameraX=Math.min(60000,creatorCameraX+640);world=creatorCameraX;});
  $('creatorLengthMinus').addEventListener('click',()=>{customLevelData.length=Math.max(6000,customLevelData.length-2000);saveCustomLevel();updateCreatorTools();});
  $('creatorLengthPlus').addEventListener('click',()=>{customLevelData.length=Math.min(60000,customLevelData.length+2000);saveCustomLevel();updateCreatorTools();});
  $('creatorSpeed').addEventListener('change',e=>{creatorSpeedValue=clamp(Number(e.target.value)||1.2,.65,1.8);});
  $('creatorBaseSpeed').addEventListener('change',e=>{customLevelData.baseSpeed=clamp(Number(e.target.value)||420,250,650);saveCustomLevel(false);updateCreatorTools();toast('БАЗОВАЯ СКОРОСТЬ · '+customLevelData.baseSpeed);});
  $('creatorBpm').addEventListener('change',e=>{customLevelData.bpm=clamp(Number(e.target.value)||150,80,220);saveCustomLevel(false);updateCreatorTools();toast('ТЕМП · '+customLevelData.bpm+' BPM');});
  $('creatorName').addEventListener('change',e=>{customLevelData.name=(e.target.value||'MY LEVEL').trim().slice(0,26)||'MY LEVEL';saveCustomLevel(false);updateCreatorTools();toast('НАЗВАНИЕ УРОВНЯ СОХРАНЕНО');});
  $('creatorSize').addEventListener('change',e=>{creatorSizeScale=clamp(Number(e.target.value)||1,.65,1.5);});
  document.querySelectorAll('.creator-tool').forEach(btn=>btn.addEventListener('click',()=>{creatorTool=btn.dataset.tool;updateCreatorTools();}));
  $('creatorCopyCode').addEventListener('click',async()=>{
    const code=makeCreatorCode();$('creatorCode').value=code;
    try{await navigator.clipboard.writeText(code);toast('КОД СКОПИРОВАН · ОТПРАВЬ ДРУЗЬЯМ');}
    catch(_){$('creatorCode').focus();$('creatorCode').select();toast('КОД ВЫДЕЛЕН · СКОПИРУЙ ВРУЧНУЮ');}
  });
  $('creatorImport').addEventListener('click',importCreatorCode);
  $('checkpointList').addEventListener('click',e=>{
    const btn=e.target.closest('[data-delete-checkpoint]');if(btn)deleteCheckpoint(Number(btn.dataset.deleteCheckpoint));
  });
  $('checkpointClearAll').addEventListener('click',()=>{
    checkpointList().length=0;syncCheckpointState();save();updateCheckpointPanel();toast('ВСЕ ЧЕКПОИНТЫ УДАЛЕНЫ');
  });
  document.querySelectorAll('.level-card').forEach(card=>card.addEventListener('click',()=>{
    if(gameState!=='menu'&&gameState!=='won')return;selectedLevel=Number(card.dataset.level);syncCheckpointState();buildBackground();updateMenu();
  }));
  document.querySelectorAll('.mode-card').forEach(card=>card.addEventListener('click',()=>{
    if(gameState!=='menu'&&gameState!=='won')return;selectedMode=card.dataset.mode;updateModeCards();
    toast(selectedMode==='classic'?'CLASSIC MODE':selectedMode==='practice'?'PRACTICE MODE':selectedMode==='endless'?'ENDLESS MODE':'RUSH MODE');
  }));

  canvas.addEventListener('pointerdown',e=>{
    if(gameState==='editor'){e.preventDefault();editorPlaceAt(e);return;}
    if(gameState!=='run')return;e.preventDefault();
    try{canvas.setPointerCapture(e.pointerId);}catch(_){}
    inputDown();
  },{passive:false});
  canvas.addEventListener('pointermove',e=>{
    if(gameState!=='editor')return;
    const rect=canvas.getBoundingClientRect();creatorCursor={x:clamp((e.clientX-rect.left)/rect.width*logicalW,0,logicalW),y:clamp((e.clientY-rect.top)/rect.height*H,CEILING,FLOOR),active:true};
  },{passive:true});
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
  window.addEventListener('pagehide',()=>{inputUp();stopMusic(false);if(audioContext&&audioContext.state==='running')audioContext.suspend().catch(()=>{});},{passive:true});

  // iOS requires AudioContext.resume() to be invoked within the first real user gesture.
  document.addEventListener('pointerdown',unlockAudioContext,{capture:true,passive:true});
  document.addEventListener('touchstart',unlockAudioContext,{capture:true,passive:true});

  loadSave();syncCheckpointState();setCanvasSize();updateMenu();
  if('serviceWorker'in navigator&&/^https?:$/.test(location.protocol)){
    window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js?v=1.0-r2').catch(()=>{}),{once:true});
  }

  // Test hook is present only when explicitly requested with ?test=1.
  if(new URLSearchParams(location.search).has('test')){
    window.__NEON_TEST__={
      get:()=>({state:gameState,mode:playerMode,world,y:playerY,vy:velocityY,grounded,progress,level:selectedLevel,jumps:jumpCount,checkpoint:checkpointWorld,checkpointCount:checkpointList().length,hazards:hazards.length,orbs:orbs.length,pads:pads.length,platforms:platforms.length,floorGaps:floorGaps.length,hazardStart,platformStart,floorGapStart,shipGraceUntil,shipAssistUntil,playerX,portalIndex,portals:LEVELS[selectedLevel].portals.map(p=>({...p})),speed:gameSpeed*modeSpeedFactor,trailSamples:trailCount,trailWorldSpan:trailCount>1?trail[0].x-trail[trailCount-1].x:0}),
      start:()=>{resetRun(false);},
      advance:(n)=>{for(let i=0;i<n;i++)update(STEP);},
      hold:(v)=>{actionHeld=!!v;},
      press:()=>inputDown(),
      release:()=>inputUp(),
      setWorld:(v)=>{world=v;},
      setPlayer:(y,vy=0,isGrounded=false)=>{playerY=clamp(Number(y)||0,CEILING-200,H+200);velocityY=Number(vy)||0;grounded=!!isGrounded;},
      setLevel:(i)=>{selectedLevel=clamp(i,0,CUSTOM_LEVEL_INDEX);if(selectedLevel===CUSTOM_LEVEL_INDEX)applyCustomLevelMetadata();buildLevel(selectedLevel);},
      setMode:(m)=>{selectedMode=m;},
      checkpoints:()=>checkpointList().map(cp=>({...cp})),
      reloadSave:()=>{loadSave();syncCheckpointState();updateMenu();},
      deleteCheckpoint:(i)=>deleteCheckpoint(i),
      clearCheckpoints:()=>{checkpointList().length=0;syncCheckpointState();save();},
      kill:()=>killPlayer(),
      continuePractice:()=>resetRun(true),
      customLevel:()=>JSON.parse(JSON.stringify(customLevelData)),
      addCustomObject:(o)=>{const clean=sanitizeCustomLevel({...customLevelData,objects:[...customLevelData.objects,o]});const item=clean.objects[clean.objects.length-1];if(item)pushCreatorObject(item);},
      openCreator:()=>openCreator(),
      creatorCode:()=>makeCreatorCode(),
      exportCustom:()=>JSON.parse(JSON.stringify(customLevelData)),
      waveAuto:(n)=>{for(let i=0;i<n&&gameState==='run'&&playerMode==='wave';i++){if(playerY>390)actionHeld=true;else if(playerY<350)actionHeld=false;update(STEP);}return {state:gameState,mode:playerMode,world,y:playerY};},
      shipAuto:(n)=>{for(let i=0;i<n&&gameState==='run'&&playerMode==='ship';i++){const predicted=playerY+velocityY*.16;if(predicted>365)actionHeld=true;else actionHeld=false;update(STEP);}return {state:gameState,mode:playerMode,world,y:playerY,vy:velocityY};},
      levels:()=>LEVELS.map(x=>({name:x.name,length:x.length,portals:x.portals.map(p=>({...p})),bpm:x.bpm,theme:x.theme,music:x.music})),
      surfaces:()=>({platforms:platforms.map(p=>({...p})),floorGaps:floorGaps.map(g=>({...g})),hazards:hazards.map(h=>({...h}))}),
      audio:()=>({context:!!audioContext,state:audioContext?audioContext.state:'uninitialized',analyser:!!musicAnalyser,bufferIndex:musicBufferIndex,duration:musicBuffer?musicBuffer.duration:0,loopStart:musicLoopStart,loopEnd:musicLoopEnd,playing:musicPlayback.playing,logicalPosition:musicPosition(),sourceLoop:musicPlayback.source?musicPlayback.source.loop:false,legacyAudioElements:document.querySelectorAll('audio').length}),
      stressEndless:(n=10000)=>{
        selectedMode='endless';gameState='run';world=0;buildLevel(selectedLevel);resetDynamicObjects();
        nextEndlessX=LEVELS[selectedLevel].length+420;portalIndex=0;playerMode='cube';playerY=FLOOR-PLAYER;velocityY=0;grounded=true;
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
