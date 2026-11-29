// ============================================================================
// Play the story: the interactive dive with tasks, characters and sound
// ============================================================================
// A seven-act adventure told with the garden's own meshes. You swim as the
// young ray, meet Chuchudu, follow him into the hammerhead nest, wake in the
// abyss, guide the orcas back, and finally roam the open sea together.
// The world is the same WebGPU scene; this module only drives the camera, the
// cast, the quest state, the HUD and the Web Audio mood.

ADV = (() => {
  const el = (id) => document.getElementById(id);
  const qAct = el('qAct'), qObj = el('qObj'), qCount = el('qCount'), qBar = el('qBar');
  const qSub = el('qSub'), qPrompt = el('qPrompt'), qPromptText = el('qPromptText');
  const qArrow = el('qArrow'), qFade = el('qFade'), qStats = el('qStats'), qEnd = el('qEnd');
  const qView = el('qView'), qMute = el('qMute'), qVr = el('qVrButton'), qSwitch = el('qSwitch');
  const qTouch = el('qTouch'), qStick = el('qStick'), qNub = el('qNub'), qAct2 = el('qAct2');
  const qUp = el('qUp'), qDown = el('qDown'), qPausePanel = el('qPausePanel');

  // ------------------------------------------------------------------ data
  // The playable paths follow the film's camera corridors: the water there is
  // kept clear of rock and kelp, so the quest line is safe to swim.
  const ACTS = [
    { name: 'I · The Sheltered Lagoon', title: 'The lagoon', sc: 0, mood: 'calm', a: 0, b: 1 },
    { name: 'II · The Empty Abyss', title: 'The abyss', sc: 4, mood: 'grief', a: 0, b: 1 },
    { name: 'III · The Orca Reckoning', title: 'The reckoning', sc: 8, mood: 'grim', a: 0, b: 1 },
    { name: 'IV · The Open Sea', title: 'The open sea', sc: 8, mood: 'hope', a: 0, b: 1 },
  ];
  const UPV = [0, 1, 0];
  const path = []; // per act: { a:[x,y,z], b:[x,y,z], len, fwd, right, up }
  for (let i = 0; i < 4; i++) {
    const A = ACTS[i], s0 = FILM_SCENES[A.sc].shots[A.a], s1 = FILM_SCENES[A.sc].shots[A.b];
    // the lagoon runs along the film's open fly-through (nodes 2 to 5): the
    // bright, clear water, not the canyon mouth the first shot starts in
    // the lagoon is a hovering swim over the sheltered floor, looking the way
    // the garden's first viewpoint looks: open water, kelp and light below
    const a = i === 0 ? [10, -27, 7] : [s0.a[0], s0.a[1], s0.a[2]];
    const b = i === 0 ? [-12.5, -31.5, -13.5] : [s1.b[0], s1.b[1], s1.b[2]];
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = hypot(dx, dy, dz) || 1;
    const f = [dx / len, dy / len, dz / len];
    let rx = f[2], rz = -f[0]; const rl = hypot(rx, rz) || 1; rx /= rl; rz /= rl;
    path.push({ a, b, len, fwd: f, right: [rx, 0, rz], up: [0, 1, 0] });
  }
  const pointAt = (act, t, out) => {
    const P = path[act];
    out[0] = P.a[0] + (P.b[0] - P.a[0]) * t;
    out[1] = P.a[1] + (P.b[1] - P.a[1]) * t;
    out[2] = P.a[2] + (P.b[2] - P.a[2]) * t;
    return out;
  };
  const pointAtR = (act, t, side, up, out) => {
    const P = path[act]; pointAt(act, t, out);
    out[0] += P.right[0] * side;
    out[1] += up;
    out[2] += P.right[2] * side;
    return out;
  };

  // ------------------------------------------------------------------ state
  // Isolated sheltered southern alcove inside CLEARS[0] before swimming into lagoon
  const COVE = [-6, -34, 24];
  const REGION_GRADES = {
    lagoon: [0.25, 0.72, 0.92, 0.14, 1.00, 1.00, 0.90, 0.08, 1.00, 0.00, 1.12, 1.00],
    reef:   [0.48, 0.44, 0.88, 0.22, 1.00, 0.88, 0.96, 0.16, 0.95, 0.06, 1.14, 0.95],
    kelp:   [0.16, 0.68, 0.42, 0.38, 1.00, 0.94, 0.66, 0.24, 0.95, 0.00, 1.12, 0.95],
    trench: [0.02, 0.06, 0.18, 0.68, 0.42, 0.66, 1.00, 0.28, 1.42, 0.18, 0.56, 1.25],
    openAbyss: [0.05, 0.22, 0.54, 0.44, 0.64, 0.92, 1.00, 0.20, 0.88, 0.00, 1.04, 0.90],
    grotto: [0.46, 0.34, 0.92, 0.30, 1.00, 0.86, 1.00, 0.18, 1.00, 0.05, 1.08, 1.00],
    openSea: [0.32, 0.84, 0.82, 0.20, 1.00, 0.94, 0.76, 0.18, 0.85, 0.00, 1.24, 0.90],
  };
  const targetGrade = new Float32Array(12);
  let regionName = 'lagoon';
  function setRegion(name, snap = false) {
    regionName = name;
    const g = REGION_GRADES[name] || REGION_GRADES.lagoon;
    for (let i = 0; i < 12; i++) { targetGrade[i] = g[i]; if (snap) GRADE[i] = g[i]; }
  }
  const player = { x: 0, y: -30, z: 0, yaw: 0, pitch: 0, bank: 0, vx: 0, vy: 0, vz: 0, face: 0, kind: 0, sc: 1.05, phase: 0, move: 0, tint: [1, 1, 1], glow: 0, talkYaw: 0, talkUntil: 0 };
  const cam = { x: 0, y: 0, z: 0, ready: false };
  const IN = { f: 0, b: 0, l: 0, r: 0, u: 0, d: 0, boost: 0, jx: 0, jy: 0 };
  let on = false, paused = false, state = 'play', act = 0, view = 0, step = '';
  let camDist = 8.8, camTargetDist = 8.8, sndCd = { fish: 0, chu: 0, shark: 0, axo: 0, orca: 0, wing: 0 };
  let count = 0, need = 0, hold = 0, stepTime = 0, gameTime = 0, actTime = 0, hudTime = 0;
  let subUntil = 0, subText = '', subSpeaker = '', subThought = false, subTag = '', subGold = false, promptText = '';
  let fadeA = 0, eyeOpen = 1, fadeRed = 0, blinkT = -1;
  let navPts = [], navIdx = 0;
  let coveBeat = 0, wakeBeat = 0, shake = 0, gen = 0, ended = false, switched = false;
  let cine = null, cineCam = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0 };
  const target = { on: false, x: 0, y: 0, z: 0, r: 1, g: .3, b: .2, kind: 0 };
  const tmp = [0, 0, 0], tmp2 = [0, 0, 0];

  // actor pool: 0 static, 1 orbit anchor, 2 follow player, 4 orbit player,
  // 6 walk a path, 7 orbit another actor, 8 Chuchudu romp, 9 attack lunge, 10 tremble,
  // 11 sleeping rest, 12 affectionate cove play around player
  const NPCS = [];
  for (let i = 0; i < 16; i++) NPCS.push({ on: false, k: 0, name: '', x: 0, y: 0, z: 0, yaw: 0, pitch: 0, bank: 0, sc: 1, ph: 0, animSpd: 1, r: 1, g: 1, b: 1, glow: 0, mode: 0, ax: 0, ay: 0, az: 0, rad: 0, spd: 0, side: 0, dist: 0, height: 0, tx: 0, ty: 0, tz: 0, parent: -1, wait: 0, born: 0, hidden: false, spin: 0, lunge: 0, targetPlayer: false, skimSide: 1, lookUntil: 0 });
  const RINGS = [];
  for (let i = 0; i < 12; i++) RINGS.push({ on: false, x: 0, y: 0, z: 0, yaw: 0, sc: 2.4, r: .3, g: .9, b: 1, glow: .6, got: false, collect: true, ph: 0, expand: 0 });
  const ORBS = [];
  for (let i = 0; i < 18; i++) ORBS.push({ on: false, x: 0, y: 0, z: 0, sc: .5, r: 1, g: .9, b: .5, glow: .9, got: false, collect: false, ph: 0, bob: 0 });

  // ------------------------------------------------------------------ safe geometry & water ceiling
  function rockDist(x, y, z) {
    const gx = (x - OX) / VS - CO, gy = (y - OY) / VS, gz = (z - OZ) / VS - CO;
    if (gx < 1 || gz < 1 || gy < 1 || gx >= CN * 4 - 1 || gz >= CN * 4 - 1 || gy >= NY - 1) return -1;
    const ix = floor(gx), iy = floor(gy), iz = floor(gz), u = gx - ix, v = gy - iy, w = gz - iz;
    const a = cv(ix, iy, iz), b = cv(ix + 1, iy, iz), c2 = cv(ix, iy + 1, iz), d = cv(ix + 1, iy + 1, iz);
    const e = cv(ix, iy, iz + 1), f = cv(ix + 1, iy, iz + 1), g = cv(ix, iy + 1, iz + 1), h = cv(ix + 1, iy + 1, iz + 1);
    const p = a + (b - a) * u, q = c2 + (d - c2) * u, r = e + (f - e) * u, s = g + (h - g) * u;
    const m = p + (q - p) * v, n = r + (s - r) * v;
    return (m + (n - m) * w) / 127;
  }
  const maxYFor = (k, sc) => -(k === 2 ? sc * 1.18 : (k === 4 || k === 5 ? 1.0 : sc * .85)) - 2.0;
  function clearWater(x, y, z, margin = 1.6, topLim = -3.2) {
    // rockDist() is normalized to [-1, +1] (127 / 127), so map meter margin into (-0.90, -0.62]
    const safeD = -min(0.88, 0.62 + max(0, margin - 1.0) * 0.18);
    y = clamp(y, -48, topLim);
    for (let it = 0; it < 10; it++) {
      const d = rockDist(x, y, z);
      if (d <= safeD) break;
      const e = 1.2;
      const gx = rockDist(x + e, y, z) - rockDist(x - e, y, z);
      const gy = rockDist(x, y + e, z) - rockDist(x, y - e, z);
      const gz = rockDist(x, y, z + e) - rockDist(x, y, z - e);
      const gl = hypot(gx, gy, gz);
      if (gl > 0.05) {
        const push = max(0.5, (d - safeD) * 3.5) + 0.35;
        x -= gx / gl * push; y -= gy / gl * push * .6; y += .35; z -= gz / gl * push;
      } else {
        y += 1.5;
      }
      y = clamp(y, -48, topLim);
    }
    return [x, y, z];
  }
  function safeY(x, y, z, topLim = -3.2) {
    for (let i = 0; i < 14 && rockDist(x, y, z) > -.65; i++) y += 1.2;
    return clamp(y, -48, topLim);
  }
  const dist3 = (x, y, z, a, b, c) => hypot(x - a, y - b, z - c);

  // ------------------------------------------------------------------ audio
  // Delegates scene chord & ambience morphing to audio.js (`setAudioMood`) so there
  // is no clashing background pad, and synthesizes rich per-species cues & impacts.
  function mood(name) {
    setAudioMood(name);
  }
  function tone(f0, f1, dur, vol, type, delay) {
    if (!AC || !OUT) return;
    const t = AC.currentTime + .02 + (delay || 0), o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(max(f1, 1), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .02); g.gain.exponentialRampToValueAtTime(.0005, t + dur);
    o.connect(g); g.connect(OUT); o.start(t); o.stop(t + dur + .05);
  }
  function noiseHit(vol, dur, freq, filterType) {
    if (!AC || !OUT) return;
    const sr = AC.sampleRate, n = floor(sr * dur), b = AC.createBuffer(1, n, sr), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) * (1 - i / n);
    const s = AC.createBufferSource(); s.buffer = b;
    const f = AC.createBiquadFilter(); f.type = filterType || 'lowpass'; f.frequency.value = freq || 400;
    const g = AC.createGain(); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(OUT); s.start();
  }
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
  function sfx(name) {
    if (!AC || !OUT || muted) return;
    switch (name) {
      case 'pickup': tone(880, 1320, .35, .045); tone(1320, 1760, .4, .025, 'sine', .07); break;
      case 'happy': for (let i = 0; i < 4; i++) tone(440 * pow(2, SCALE[i + 1] / 12), 440 * pow(2, SCALE[i + 1] / 12) * 1.03, .45, .035, 'triangle', i * .08); break;
      case 'chuchudu': tone(540, 820, .14, .036, 'triangle'); tone(680, 960, .16, .028, 'sine', .11); break;
      case 'shark': noiseHit(.06, .35, 170); tone(78, 46, .45, .04, 'sawtooth'); break;
      case 'sharkAttack': noiseHit(.22, .55, 620); tone(130, 44, .75, .085, 'sawtooth'); tone(210, 80, .35, .04, 'triangle', .08); break;
      case 'fish': noiseHit(.032, .22, 1700, 'bandpass'); tone(980, 1420, .09, .016); break;
      case 'feed': noiseHit(.06, .32, 950, 'bandpass'); tone(420, 860, .14, .03, 'sine'); tone(660, 1180, .12, .024, 'triangle', .07); break;
      case 'wing': noiseHit(.04, .45, 220); tone(105, 62, .5, .025, 'sine'); break;
      case 'axo': tone(1046, 1568, .65, .024, 'sine'); tone(1568, 2093, .8, .018, 'sine', .12); break;
      case 'task': for (let i = 0; i < 3; i++) tone(392 * pow(2, SCALE[i + 2] / 12), 392 * pow(2, SCALE[i + 2] / 12), .9, .035, 'sine', i * .12); break;
      case 'call': tone(240, 150, 1.5, .05, 'sine'); tone(360, 220, 1.4, .03, 'triangle', .28); break;
      case 'hit': noiseHit(.19, .75, 290); tone(115, 50, .9, .08, 'sawtooth'); break;
      case 'shiver': tone(68, 52, .7, .03, 'triangle'); break;
      case 'wake': tone(220, 330, 2.6, .03, 'sine'); tone(330, 220, 3.4, .022, 'sine', .4); break;
      case 'warm': [0, 4, 7, 11, 14].forEach((n, i) => tone(392 * pow(2, n / 12), 392 * pow(2, n / 12), 1.9, .028, 'sine', i * .16)); break;
      case 'orca': tone(180, 90, 2.4, .06, 'sine'); tone(90, 60, 2.8, .05, 'triangle', .5); tone(300, 120, 1.8, .03, 'sine', .2); break;
      case 'orcaClick': for (let i = 0; i < 4; i++) tone(1850, 950, .035, .02, 'triangle', i * .055); break;
      case 'orcaAttack': noiseHit(.25, .9, 340); tone(165, 52, 1.4, .095, 'sawtooth'); tone(290, 110, 1.1, .05, 'triangle', .1); break;
      case 'victory': for (let i = 0; i < 6; i++) tone(392 * pow(2, SCALE[i] / 12), 392 * pow(2, SCALE[i] / 12), 1.2, .03, 'triangle', i * .11); break;
      case 'switch': tone(523, 784, .3, .03); break;
    }
  }

  // ------------------------------------------------------------------ world setup
    const actorRad = (n) => ([1.15, 1.05, 1.25, 0.90][n.k] || 1.0) * n.sc;
    const pushUI = () => {
      window.GAME_UI?.set({
        act: ACTS[act].name, obj: qObj.dataset.text || '', count: qCount.dataset.text || '',
        frac: need > 0 ? min(1, count / need) : 0, prompt: promptText,
        speaker: subSpeaker, text: subUntil > 0 ? subText : '',
        thought: subThought, tag: subTag, gold: subGold,
      });
    };
    const speak = (speaker, text, o = {}) => {
      subSpeaker = speaker || '';
      subText = text || '';
      subThought = !!o.thought;
      subTag = o.tag || (o.thought ? 'IMAGINARY THOUGHT' : '');
      subGold = !!o.gold;
      subUntil = gameTime + (o.sec || 6);
      qSub.textContent = (speaker ? speaker + ': ' : '') + subText;
      qSub.classList.add('on');
      if (o.snd) sfx(o.snd);
      if (o.npc) { o.npc.lookUntil = gameTime + (o.sec || 5); }
      if (o.replyFrom) {
        player.talkYaw = atan2(o.replyFrom.x - player.x, o.replyFrom.z - player.z);
        player.talkUntil = gameTime + 2.6;
      }
      pushUI();
    };
    const sub = (text, sec, o) => speak('', text, { ...o, sec });
    const setHud = () => {
      qAct.textContent = ACTS[act].name;
      qObj.textContent = qObj.dataset.text || '';
      qCount.textContent = qCount.dataset.text || '';
      qBar.style.width = (need > 0 ? min(1, count / need) : 0) * 100 + '%';
      pushUI();
    };
    function task(text, cnt) {
      qObj.dataset.text = text; qObj.textContent = text;
      qCount.dataset.text = cnt || ''; qCount.textContent = cnt || '';
      need = 0; qBar.style.width = '0%';
      pushUI();
    }
    function progress(n, total) { count = n; need = total; qCount.dataset.text = n + ' / ' + total; qCount.textContent = qCount.dataset.text; qBar.style.width = min(1, n / total) * 100 + '%'; pushUI(); }
    function noCount() { count = 0; need = 0; qCount.dataset.text = ''; qCount.textContent = ''; qBar.style.width = '0%'; pushUI(); }
    function clearWorld() {
      for (const n of NPCS) n.on = false;
      for (const r of RINGS) r.on = false;
      for (const o of ORBS) o.on = false;
      target.on = false; hold = 0; count = 0; need = 0; stepTime = 0;
      navPts = []; navIdx = 0;
      subUntil = 0; subText = ''; subSpeaker = ''; subThought = false; subTag = ''; subGold = false;
      promptOff(); qSwitch.style.display = 'none';
      pushUI();
    }
    function promptOn(text) { promptText = (mob || xrSession) ? text : 'F · ' + text; qPromptText.textContent = text; qPrompt.classList.add('on'); pushUI(); }
    function promptOff() { if (!promptText && !qPrompt.classList.contains('on')) return; promptText = ''; qPrompt.classList.remove('on'); pushUI(); }
    function ringAt(x, y, z, sc, r, g, b, glow, collect, expand = 0) {
      [x, y, z] = clearWater(x, y, z, 2.0, -3.5);
      for (const q of RINGS) if (!q.on) {
        q.on = true; q.x = x; q.y = y; q.z = z; q.sc = sc; q.r = r; q.g = g; q.b = b; q.glow = glow; q.collect = collect !== false; q.got = false;
        q.expand = expand; q.ph = (x * .13 + z * .07) % 1; q.yaw = atan2(x - player.x, z - player.z); return q;
      }
      return null;
    }
    function orbAt(x, y, z, sc, r, g, b, glow, collect, bob) {
      [x, y, z] = clearWater(x, y, z, 1.8, -4.5);
      for (const o of ORBS) if (!o.on) {
        o.on = true; o.x = x; o.y = y; o.z = z; o.sc = sc; o.r = r; o.g = g; o.b = b; o.glow = glow; o.collect = !!collect; o.got = false; o.ph = (x * .11) % 1; o.bob = bob || .4; return o;
      }
      return null;
    }
    function spawnNpc(k, x, y, z, sc) {
      [x, y, z] = clearWater(x, y, z, 1.6, maxYFor(k, sc));
      for (const n of NPCS) if (!n.on) {
        n.on = true; n.k = k; n.name = ''; n.x = x; n.y = y; n.z = z; n.sc = sc; n.ph = Math.random();
        n.yaw = 0; n.pitch = 0; n.bank = 0; n.animSpd = 1; n.spin = 0; n.lunge = 0; n.targetPlayer = false;
        n.r = n.g = n.b = 1; n.glow = 0; n.mode = 0; n.ax = x; n.ay = y; n.az = z; n.rad = 0; n.spd = 0;
        n.side = 0; n.dist = 0; n.height = 0; n.parent = -1; n.tx = x; n.ty = y; n.tz = z; n.wait = 0; n.hidden = false;
        n.skimSide = 1; n.lookUntil = 0; n.wps = null; n.wpIdx = 0;
        return n;
      }
      return null;
    }
    const npcIndex = (n) => NPCS.indexOf(n);

    // ------------------------------------------------------------------ act loading
    function spawnPlayer() {
      let sx = COVE[0], sy = COVE[1], sz = COVE[2], lx = 8, ly = 1.2, lz = -14;
      if (act === 1) {
        // Very open pelagic deep expanse: wide visibility in every direction
        sx = 74; sy = -22; sz = -26; lx = -4; ly = .2; lz = 18;
      } else if (act === 2) {
        sx = -32; sy = -29; sz = -84; lx = 24; ly = 2; lz = 18;
      } else if (act === 3) {
        sx = 74; sy = -18; sz = -26; lx = -14; ly = 0; lz = 18;
      }
      [player.x, player.y, player.z] = clearWater(sx, sy, sz, 2.2, maxYFor(player.kind, player.sc));
      player.vx = player.vy = player.vz = 0;
      player.yaw = atan2(lx, -lz);
      player.pitch = atan2(ly, hypot(lx, lz));
      player.face = atan2(lx, lz);
      cam.ready = false;
      lookAt(player.x, player.y, player.z, player.x + lx, player.y + ly, player.z + lz);
    }
    function enterAct(n) {
      act = n; ended = false; state = 'play'; view = view ? 1 : 0; shuffled = false;
      clearWorld(); spawnPlayer(); gameTime = 0; actTime = 0; stepTime = 0;
      qSwitch.style.display = 'none';
      qPausePanel.classList.remove('on');
      if (n === 0) setupLagoon();
      else if (n === 1) setupAbyss();
      else if (n === 2) setupReckoning();
      else setupFree();
      setHud();
      body.classList.remove('qe', 'qp');
    }
    let shuffled = false;

    function setupLagoon() {
      step = 'nestPlay'; coveBeat = 0; stepTime = 0; target.on = false;
      setRegion('lagoon', true); mood('lagoon');
      task('Play with Mother & Father in the sheltered cove', ''); progress(0, 2);
      player.kind = 0; player.sc = 1.05; player.tint = [1, 1, 1]; player.glow = 0;
      for (const [nm, dx, dz, sc, ph] of [['Mother', -3.6, -4.5, 1.88, 0], ['Father', 3.8, -4.8, 1.95, 1.8]]) {
        const mx = COVE[0] + dx, mz = COVE[2] + dz, my = player.y + .7;
        const p = spawnNpc(0, mx, my, mz, sc);
        if (p) {
          p.name = nm; p.mode = 12; p.rad = 4.2; p.spd = .36; p.ax = COVE[0]; p.ay = player.y + .6; p.az = COVE[2] - 2;
          p.tx = p.x; p.ty = player.y - 1.3; p.tz = p.z - 1.5;
          p.ph = ph; p.lookUntil = 8; p.yaw = atan2(player.x - p.x, player.z - p.z);
        }
      }
      for (const [rx2, rz2] of [[COVE[0] - 2.2, COVE[2] - 5.2], [COVE[0] + 2.6, COVE[2] - 4.2]]) {
        ringAt(rx2, player.y + .3, rz2, 2.1, .35, .95, .92, .65, true);
      }
      speak('Mother', 'Good morning, little wing! Swim and play inside our sheltered cove.', { sec: 5, snd: 'warm' });
    }
    function startParentsSleep() {
      step = 'nestSleep'; stepTime = 0; target.on = false;
      for (const r of RINGS) if (r.on) { r.got = true; r.on = false; }
      noCount(); task('Let Mother & Father fall asleep in the cove', '');
      let idx = 0;
      for (const n of NPCS) if (n.on && n.k === 0) {
        n.mode = 11;
        const sx = COVE[0] + (idx === 0 ? -3.4 : 3.4), sz = COVE[2] - 2.2;
        [n.tx, n.ty, n.tz] = clearWater(sx, player.y - 1.5, sz, 1.8, maxYFor(0, n.sc));
        n.lookUntil = gameTime + 2.2;
        idx++;
      }
      speak('Father', 'We are going to rest by the warm sand now. Never swim past the ridge…', { sec: 4.2, snd: 'wake' });
    }
    function startExplore() {
      step = 'explore'; stepTime = 0; task('Swim across the reef clearing to explore', ''); progress(0, 4);
      setRegion('reef'); mood('reef');
      for (const r of RINGS) r.on = false;
      // Long 4-tide trail sweeping out of the lagoon cove across the sunlit reef clearing (~72m)
      const tidePts = [
        [9, -35, 18],
        [22, -31, 40],
        [48, -31, 34],
        [55, -29, 14],
      ];
      for (const p of tidePts) ringAt(p[0], p[1], p[2], 2.5, .15, .82, .95, .65, true);
      // Chuchudu waits in the distinct emerald kelp forest basin across the garden (~80m north)
      const chuPos = clearWater(12, -30, -62, 2.0, -5);
      const c = spawnNpc(1, chuPos[0], chuPos[1], chuPos[2], .58);
      if (c) { c.name = 'Chuchudu'; c.mode = 1; c.rad = 3.2; c.spd = .18; c.ax = c.x; c.ay = c.y; c.az = c.z; c.beacon = 1; }
      syncNavTarget();
      speak('', 'Her parents always warned of monsters past the reef… yet she imagines dazzling reefs and endless blue waiting beyond the ridge.', { thought: true, tag: 'IMAGINATION · PARENTS’ STORIES', sec: 7.5, snd: 'chuchudu' });
    }

    function startSharkTask() {
      step = 'toShark'; stepTime = 0; target.on = true;
      // Long navigation waypoints carrying her out of the reef into the emerald kelp clearing
      navPts = [[58, -28, -12], [50, -26, -44], [30, -24, -66]]; navIdx = 0;
      syncNavTarget();
      task('Navigate north toward the emerald kelp forest', ''); noCount();
      sfx('task'); mood('wonder');
      speak('', 'Beyond the bright coral shelf, the water turns a rich emerald green—someone small waits in the kelp.', { sec: 7 });
    }
    function startPlay() {
      step = 'play'; stepTime = 0; navPts = []; promptOff(); progress(0, 3); task('Play with Chuchudu — catch the three kelp rings', '');
      setRegion('kelp'); mood('playful');
      const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
      if (!c) return;
      c.mode = 8; c.rad = 4.2; c.spd = .82; c.ax = c.x; c.ay = c.y; c.az = c.z; c.spin = 1.0; c.lookUntil = gameTime + 6;
      for (let i = 0; i < 3; i++) {
        const a = i / 3 * TAU + .5;
        ringAt(c.x + cos(a) * 5.6, c.y + sin(i * 2.1) * .9 + .5, c.z + sin(a) * 5.6, 2.4, 1.1, .72, .22, .9, true);
      }
      syncNavTarget();
      sfx('happy');
      speak('Chuchudu', 'Welcome to my kelp forest! You’re not afraid of me?! Let’s race through these rings!', { sec: 6.5, snd: 'chuchudu', npc: c, replyFrom: c });
    }
    function startFollow() {
      step = 'follow'; stepTime = 0; target.on = true; navPts = [];
      const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
      if (!c) return;
      // Multi-waypoint rock-free canyon route leading from bright emerald kelp into the dark trench (~90m)
      c.wps = [[-4, -31, -70], [-16, -32, -84], [-41, -32, -70], [-58, -32, -28]].map((p) => clearWater(p[0], p[1], p[2], 2.2, -5));
      c.wpIdx = 0; c.mode = 6; c.tx = c.wps[0][0]; c.ty = c.wps[0][1]; c.tz = c.wps[0][2]; c.spd = 6.2; c.wait = 0; c.bank = 0; c.pitch = 0;
      syncNavTarget();
      task('Follow Chuchudu into the dark trench', '');
      mood('tense');
      speak('Chuchudu', 'Come see where they hid me… follow closely as the water turns dark.', { sec: 6.5, snd: 'call', npc: c });
    }

    function setupAbyss() {
      step = 'wake'; stepTime = 0; wakeBeat = 0; navPts = [];
      setRegion('openAbyss', true); mood('abyss');
      // Start blurred-shut eyelid blinking animation (works on PC, Mobile, & VR!)
      blinkT = 0; eyeOpen = 0; fadeA = 0.25; fadeRed = 0; window.GAME_UI?.fade(fadeA, eyeOpen, 0);
      task('Follow the Axolotl Spirit across the open abyss', ''); progress(0, 5); target.on = false;
      player.kind = 0; player.sc = 1.05; player.tint = [1, 1, 1]; player.glow = .08;
      // Long 5-gate open-water journey (~110m) from open sea back across kelp valley to Chuchudu
      const gatePts = [
        [70, -22, -4],
        [50, -26, -44],
        [12, -30, -62],
        [-16, -31, -84],
        [-41, -32, -70],
      ];
      for (let i = 0; i < gatePts.length; i++) {
        const p = gatePts[i], col = i < 2 ? [.12, .95, 1.15] : i < 4 ? [.55, .45, 1.25] : [1.3, .82, .25];
        ringAt(p[0], p[1], p[2], 2.7, col[0], col[1], col[2], 1.2, true);
      }
      // Spawn Axolotl right in front of the waking ray's gaze so she greets her face-to-face
      const fx = sin(player.yaw), fz = -cos(player.yaw);
      const axo = spawnNpc(3, player.x + fx * 5.2, player.y + .4, player.z + fz * 5.2, 1.35);
      if (axo) {
        axo.name = 'Axolotl Spirit'; axo.mode = 13; axo.tint = null; axo.glow = .85; axo.r = .62; axo.g = 1; axo.b = 1;
        axo.yaw = atan2(player.x - axo.x, player.z - axo.z);
        axo.lookUntil = 8;
        const first = RINGS.find((r) => r.on);
        if (first) { axo.tx = first.x; axo.ty = first.y; axo.tz = first.z; }
        axo.spd = 5.4;
      }
      syncNavTarget();
      speak('Axolotl Spirit', 'Slowly now… open your eyes. The open deep is quiet—you are safe with me.', { sec: 5.5, snd: 'axo', npc: axo });
    }
    function startFlashback() {
      step = 'flashback'; stepTime = 0; promptOff(); target.on = true;
      setRegion('grotto'); mood('grief');
      const bp = clearWater(-41, -32, -70, 2.2, -5);
      const c = spawnNpc(1, bp[0], bp[1], bp[2], .58);
      if (c) { c.name = 'Chuchudu'; c.mode = 10; c.ax = c.x; c.ay = c.y; c.az = c.z; }
      for (const [side, ph] of [[-1, 0], [1, 2.2]]) {
        const b = spawnNpc(1, bp[0] + side * 6.5, bp[1] + .6, bp[2] - 2.5, 1.65);
        if (b) { b.mode = c ? 7 : 1; b.parent = c ? npcIndex(c) : -1; b.rad = 6.2; b.spd = side * .52; b.ph = ph; b.r = .6; b.g = .66; b.b = .74; }
      }
      for (const n of NPCS) if (n.on && n.k === 3) { n.tx = bp[0] + 5; n.ty = bp[1] + 2; n.tz = bp[2] + 5; }
      syncNavTarget();
      task('Watch the memory of Chuchudu in the gloom', ''); noCount();
      speak('', 'FLASHBACK: Earlier, those older hammerheads battered little Chuchudu until he promised to lure strangers into their nest.', { thought: true, tag: 'FLASHBACK · CHUCHUDU’S TRUTH', sec: 6.5, snd: 'shiver' });
    }
    function startBully() {
      step = 'bully'; stepTime = 0; hold = 0;
      const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
      if (c) { c.mode = 1; c.rad = 2.0; c.spd = .2; c.ax = c.x; c.ay = c.y; c.az = c.z; }
      syncNavTarget();
      task('Swim to Chuchudu and stay beside him', '0 / 3');
      need = 3; count = 0; qBar.style.width = '0%';
      speak('Axolotl Spirit', 'He wasn’t a monster—he was trapped and terrified. Go comfort him.', { sec: 6.5, snd: 'axo' });
    }
    function daijoubu() {
      state = 'cine'; cine = { t: 0, dur: 7, step: 0, steps: [], end: () => { fadeTo(1, .6, true); later(700, () => { enterAct(2); fadeTo(0, 1.4); }); } };
      const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
      cineCam.x = player.x; cineCam.y = player.y + .6; cineCam.z = player.z;
      if (c) {
        c.lookUntil = gameTime + 7;
        cineCam.tx = c.x; cineCam.ty = c.y + .3; cineCam.tz = c.z;
      } else { cineCam.tx = player.x; cineCam.ty = player.y; cineCam.tz = player.z; }
      cine.steps = [
        { t: 0, fn: () => { mood('dream'); speak('You', '“Daijoubu yo… it’s okay. I had a good life. I hope you find one too.”', { thought: true, tag: 'GOLDEN DREAM · FAREWELL', gold: true, sec: 6, snd: 'warm', npc: c }); } },
        { t: 2.4, fn: () => { for (const n of NPCS) if (n.on && n.k === 1 && n.sc > 1) n.on = false; sfx('shiver'); } },
        { t: 4.8, fn: () => { speak('Chuchudu', 'Wait… don’t go! I promise I’ll live for both of us.', { sec: 4.5, snd: 'chuchudu', npc: c }); } },
      ];
    }

    function setupReckoning() {
      step = 'orcas'; stepTime = 0; target.on = true; task('Navigate to the open sea to find the orca pod', ''); noCount();
      setRegion('openAbyss', true); mood('grim');
      player.kind = 1; player.sc = .6; player.tint = [1.55, 1.6, 1.8]; player.glow = 1.2;
      // Orca pod waits ~80m away across the wide-open kelp valley / pelagic channel, well submerged!
      navPts = [[-16, -28, -82], [12, -27, -62], [36, -24, -52]]; navIdx = 0;
      const podCenter = [52, -24, -42];
      for (const [idx, dx, dz, sc, ph] of [[0, 0, 0, 2.8, 0], [1, -13, 7, 2.7, 2], [2, 12, -8, 1.22, 4]]) {
        const o = spawnNpc(2, podCenter[0] + dx, podCenter[1], podCenter[2] + dz, sc);
        if (o) { o.name = idx === 0 ? 'Orca Matriarch' : 'Orca'; o.mode = 1; o.rad = 3.5; o.spd = .16; o.ax = o.x; o.ay = o.y; o.az = o.z; o.ph = ph; }
      }
      syncNavTarget();
      speak('', 'Carrying only the ray’s memory in his heart, Chuchudu swims alone across the deep to find the grieving orcas.', { thought: true, tag: 'MEMORY', sec: 7.5 });
    }
    function orcasFollow() {
      step = 'lead'; stepTime = 0; target.on = true; promptOff();
      setRegion('trench');
      // Long 3-waypoint lead back to the bullies' nest at [-54, -30, -40] (~88m)
      navPts = [[12, -27, -62], [-22, -29, -86], [-54, -30, -40]]; navIdx = 0;
      let idx = 0;
      for (const n of NPCS) if (n.on && n.k === 2) {
        n.mode = 2; n.dist = n.sc > 2 ? 7.5 : 4.5; n.side = idx === 0 ? -9.5 : idx === 1 ? 9.5 : 0;
        n.height = idx === 2 ? -1.4 : -0.4; n.lookUntil = gameTime + 4;
        idx++;
      }
      syncNavTarget();
      task('Lead the orca pod back to the hammerhead nest', '');
      mood('tense');
      speak('Chuchudu', 'Follow me across the canyon—I know where the bullies nest.', { sec: 6.5, snd: 'orca', replyFrom: NPCS.find((n) => n.on && n.k === 2) });
    }
    function setupFree() {
      step = 'free'; stepTime = 0; target.on = true; navPts = []; task('Roam the open sea — gather the nine quiet tides', ''); progress(0, 9);
      setRegion('openSea', true); mood('open');
      player.kind = 1; player.sc = .6; player.tint = [1.55, 1.6, 1.8]; player.glow = 1.2;
      // Wide sunlit ~130m open-sea journey (strictly underwater <= -6m, zero tagging ray companion)
      const seaPts = [
        [66, -18, -8], [58, -19, 6], [50, -21, -24], [44, -22, -48],
        [18, -24, -62], [-6, -26, -72], [-24, -27, -86], [-41, -27, -72], [-56, -27, -42],
      ];
      for (const p of seaPts) orbAt(p[0], p[1], p[2], .55, 1, .84, .46, 1.15, true, .5);
      syncNavTarget();
      speak('', 'Daijoubu yo… The sea is open. Chuchudu swims free—carrying her memory alone into the sunlit blue.', { thought: true, tag: 'NINE QUIET TIDES', sec: 8.5, snd: 'chuchudu' });
      qSwitch.style.display = 'none';
    }
    function switchChar() {
      if (act !== 3 || state !== 'play') return;
    }

    // ------------------------------------------------------------------ cutscenes
    function later(ms, fn) {
      const g = gen;
      setTimeout(() => { if (g === gen && on) fn(); }, ms);
      return g;
    }
    function setFade(v, sec, warm) {
      fadeA = v; fadeRed = warm ? 1 : 0;
      qFade.style.transitionDuration = sec + 's';
      qFade.classList.toggle('warm', !!warm);
      qFade.style.opacity = v;
      window.GAME_UI?.fade(fadeA, eyeOpen, fadeRed);
    }
    function fadeTo(v, sec, warm) { setFade(v, sec, warm); }

    function ambush() {
      state = 'cine'; promptOff(); target.on = false; shake = 0; navPts = [];
      const fx = sin(player.yaw), fz = -cos(player.yaw), rx = cos(player.yaw), rz = sin(player.yaw);
      const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
      if (c) {
        c.mode = 10; [c.ax, c.ay, c.az] = clearWater(player.x + fx * 6.5 - rx * 3.0, player.y + .3, player.z + fz * 6.5 - rz * 3.0, 1.4, -4);
        c.x = c.ax; c.y = c.ay; c.z = c.az; c.tx = player.x + fx * 15; c.ty = player.y; c.tz = player.z + fz * 15;
      }
      const bullies = [];
      for (let i = 0; i < 3; i++) {
        const lat = (i - 1) * 7.2, distF = 17 + abs(i - 1) * 4;
        const [sx, sy, sz] = clearWater(player.x + fx * distF + rx * lat, player.y + (i === 0 ? 1.8 : .6), player.z + fz * distF + rz * lat, 1.8, -5);
        const b = spawnNpc(1, sx, sy, sz, i === 1 ? 2.0 : 1.75);
        if (b) {
          b.mode = 9; b.ax = sx; b.ay = sy; b.az = sz; b.tx = player.x + fx * 6 + rx * (i - 1) * 4.5; b.ty = player.y + .2; b.tz = player.z + fz * 6 + rz * (i - 1) * 4.5;
          b.spd = 6.5; b.animSpd = 1.0; b.skimSide = i === 0 ? -1 : 1; b.r = .78; b.g = .72; b.b = .76; b.glow = .15;
          b.yaw = atan2(player.x - sx, player.z - sz);
          bullies.push(b);
        }
      }
      cineCam.x = player.x - fx * 3.8 + rx * 1.5; cineCam.y = min(-3.5, player.y + 1.3); cineCam.z = player.z - fz * 3.8 + rz * 1.5;
      cineCam.tx = player.x + fx * 12; cineCam.ty = min(-3.5, player.y + .2); cineCam.tz = player.z + fz * 12;
      cine = {
        t: 0, dur: 7.5, step: 0, steps: [
          { t: 0, fn: () => { speak('', 'Chuchudu freezes. Huge hammerheads burst out of the dark trench!', { sec: 4, snd: 'shark' }); mood('fear'); sfx('shiver'); } },
          {
            t: 1.35, fn: () => {
              speak('', 'The alpha shark banks around your wingtip!', { sec: 3, snd: 'sharkAttack' });
              for (let i = 0; i < bullies.length; i++) {
                bullies[i].targetPlayer = (i === 1);
                bullies[i].spd = i === 1 ? 15 : 12;
                bullies[i].tx = player.x + rx * (i === 1 ? 3.8 : (i - 1) * 5.2);
                bullies[i].ty = player.y + (i === 1 ? .2 : .6);
                bullies[i].tz = player.z + rz * (i === 1 ? 3.8 : (i - 1) * 5.2);
              }
            }
          },
          {
            t: 2.35, fn: () => {
              speak('', 'One sharp slash across the water…', { sec: 3, snd: 'hit' }); shake = 1;
              if (typeof pulseXR === 'function') pulseXR(.95, 320);
              fadeTo(.55, .18, true);
              ringAt(player.x + fx * 1.5, player.y, player.z + fz * 1.5, .8, 1.3, .12, .12, 1.2, false, 10);
              for (let i = 0; i < bullies.length; i++) {
                const b = bullies[i]; b.targetPlayer = false;
                b.tx = player.x - fx * 10 + rx * (i - 1) * 6; b.tz = player.z - fz * 10 + rz * (i - 1) * 6; b.spd = 14;
              }
            }
          },
          {
            t: 3.15, fn: () => {
              fadeTo(.15, .4, true); sfx('sharkAttack');
              if (bullies[0]) {
                bullies[0].targetPlayer = true; bullies[0].skimSide = -1;
                bullies[0].tx = player.x - rx * 3.8; bullies[0].ty = player.y + .2; bullies[0].tz = player.z - rz * 3.8; bullies[0].spd = 16;
              }
            }
          },
          {
            t: 4.05, fn: () => {
              sfx('hit'); shake = 1; if (typeof pulseXR === 'function') pulseXR(1, 420);
              fadeTo(1, 1.3, true);
            }
          },
        ],
        end: () => { fadeTo(1, .3); later(450, () => { enterAct(1); setFade(0, 1.0); }); },
      };
    }
    function massacre() {
      state = 'cine'; promptOff(); target.on = false; cueMass = true; navPts = [];
      const fx = sin(player.yaw), fz = -cos(player.yaw), rx = cos(player.yaw), rz = sin(player.yaw);
      const rawArena = clearWater(player.x + fx * 18, min(-12, player.y), player.z + fz * 18, 2.5, -10);
      const arena = [rawArena[0], min(-12, rawArena[1]), rawArena[2]];
      cineCam.x = player.x - fx * 4.0 + rx * 2.4; cineCam.y = min(-5, player.y + 1.4); cineCam.z = player.z - fz * 4.0 + rz * 2.4;
      cineCam.tx = arena[0]; cineCam.ty = arena[1] + .5; cineCam.tz = arena[2];
      const sharks = [];
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * TAU;
        const b = spawnNpc(1, arena[0] + cos(a) * 8.5, arena[1] + (i % 2 ? .9 : -.6), arena[2] + sin(a) * 8.5, 1.85);
        if (b) { b.mode = 1; b.rad = 4.2; b.spd = .42; b.ax = arena[0]; b.ay = b.y; b.az = arena[2]; b.ph = i * .25; b.r = .74; b.g = .78; b.b = .84; sharks.push(b); }
      }
      const pod = [];
      for (const n of NPCS) if (n.on && n.k === 2) {
        n.mode = 9; const idx = pod.length; n.animSpd = 1.0; n.targetPlayer = false;
        [n.x, n.y, n.z] = clearWater(arena[0] + fx * 14 + rx * (idx - 1) * 10, arena[1] + 2.5, arena[2] + fz * 14 + rz * (idx - 1) * 10, 2.0, maxYFor(2, n.sc));
        [n.tx, n.ty, n.tz] = clearWater(arena[0] + rx * (idx - 1) * 8, arena[1] + 1.2, arena[2] + rz * (idx - 1) * 8, 2.0, maxYFor(2, n.sc));
        n.spd = 7;
        pod.push(n);
      }
      const smashShark = (oi, si, flash) => {
        const s = sharks[si], o = pod[oi % pod.length];
        if (s && o) {
          const dx = s.x - o.x, dz = s.z - o.z, l = hypot(dx, dz) || 1;
          const sideOff = (oi % 2 ? 1 : -1) * 4.4;
          o.mode = 9; o.targetPlayer = false; o.skimSide = oi % 2 ? 1 : -1;
          [o.tx, o.ty, o.tz] = clearWater(s.x + (-dz / l) * sideOff, s.y + .4, s.z + (dx / l) * sideOff, 1.8, maxYFor(2, o.sc));
          o.spd = 20; o.spin = .7;
          later(320, () => {
            ringAt(s.x, s.y, s.z, .9, 1.35, .22, .18, 1.3, false, 14);
            s.hidden = true; s.on = false; sfx('hit'); shake = .9;
            if (typeof pulseXR === 'function') pulseXR(.95, 250);
            if (flash) fadeTo(.42, .14, true);
          });
        }
      };
      cine = {
        t: 0, dur: 8.8, step: 0, steps: [
          { t: 0, fn: () => { speak('', 'The orca pod surges over the hammerhead nest like thunder!', { sec: 4, snd: 'orcaAttack' }); mood('grim'); } },
          { t: 1.0, fn: () => { smashShark(0, 0, true); sfx('orca'); } },
          { t: 2.0, fn: () => { fadeTo(0, .35); smashShark(1, 1, false); smashShark(2, 2, true); sfx('orcaAttack'); } },
          { t: 3.1, fn: () => { fadeTo(0, .5); smashShark(0, 3, false); } },
          {
            t: 4.3, fn: () => {
              fadeTo(0, .7);
              const depart = [[-13, 3.2, -10], [0, 4.4, -18], [13, 3.5, -11]];
              for (let i = 0; i < pod.length; i++) {
                const o = pod[i], d = depart[i % depart.length];
                o.mode = 6; o.targetPlayer = false;
                [o.tx, o.ty, o.tz] = clearWater(arena[0] + rx * d[0] + fx * d[2], min(-6.5, arena[1] + d[1]), arena[2] + rz * d[0] + fz * d[2], 2.0, maxYFor(2, o.sc));
                o.spd = 9.5;
              }
              speak('', 'Chuchudu watched every strike. He did not look away.', { sec: 4, snd: 'orca' }); mood('grief');
            }
          },
          { t: 6.5, fn: () => { speak('', 'Nine quiet tides…', { thought: true, tag: 'QUIET TIDES', sec: 4 }); fadeTo(1, 1.6); } },
        ],
        end: () => { fadeTo(1, .3); later(450, () => { enterAct(3); setFade(0, 1.8); }); },
      };
    }
    let cueMass = false;

          // ------------------------------------------------------------------ input
          function keyDown(e) {
            if (!on) return;
            const c = e.code;
            if (c === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); paused ? resume() : pause(); return; }
            if (c === 'KeyV') { e.preventDefault(); e.stopImmediatePropagation(); toggleView(); return; }
            if (c === 'KeyC') { e.preventDefault(); e.stopImmediatePropagation(); switchChar(); return; }
            if (c === 'KeyF' || c === 'Space') { e.preventDefault(); e.stopImmediatePropagation(); interact(); return; }
            if (c === 'KeyM') { e.preventDefault(); e.stopImmediatePropagation(); if (!AC) sound(); mute(); qMute.textContent = muted ? 'Muted' : 'Sound'; return; }
            if (c === 'KeyH') { e.preventDefault(); e.stopImmediatePropagation(); return; }
            if (state !== 'play' || paused) return;
            let hit = true;
            switch (c) {
              case 'KeyW': case 'ArrowUp': IN.f = 1; break;
              case 'KeyS': case 'ArrowDown': IN.b = 1; break;
              case 'KeyA': case 'ArrowLeft': IN.l = 1; break;
              case 'KeyD': case 'ArrowRight': IN.r = 1; break;
              case 'KeyE': IN.u = 1; break;
              case 'KeyQ': IN.d = 1; break;
              case 'ShiftLeft': case 'ShiftRight': IN.boost = 1; break;
              default: hit = false;
            }
            if (hit) { e.preventDefault(); e.stopImmediatePropagation(); }
          }
          function keyUp(e) {
            if (!on) return;
            const c = e.code;
            switch (c) {
              case 'KeyW': case 'ArrowUp': IN.f = 0; break;
              case 'KeyS': case 'ArrowDown': IN.b = 0; break;
              case 'KeyA': case 'ArrowLeft': IN.l = 0; break;
              case 'KeyD': case 'ArrowRight': IN.r = 0; break;
              case 'KeyE': IN.u = 0; break;
              case 'KeyQ': IN.d = 0; break;
              case 'ShiftLeft': case 'ShiftRight': IN.boost = 0; break;
              default: return;
            }
            e.preventDefault(); e.stopImmediatePropagation();
          }
          addEventListener('keydown', keyDown, true);
          addEventListener('keyup', keyUp, true);
          // Esc leaves pointer lock before the key event on some browsers: treat losing
          // the mouse as a pause while the story is running
          document.addEventListener('pointerlockchange', () => {
            if (!on || paused || mob) return;
            if (!document.pointerLockElement) pause();
          });

          // mobile stick
          let stickId = -1, s0x = 0, s0y = 0;
          qStick.addEventListener('pointerdown', (e) => {
            stickId = e.pointerId; s0x = e.clientX; s0y = e.clientY; qStick.setPointerCapture(e.pointerId); e.preventDefault();
          });
          qStick.addEventListener('pointermove', (e) => {
            if (e.pointerId !== stickId) return;
            const r = qStick.clientWidth * .38;
            let dx = (e.clientX - s0x) / r, dy = (e.clientY - s0y) / r;
            const l = hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
            IN.jx = dx; IN.jy = dy;
            qNub.style.transform = `translate(${dx * 38}%, ${dy * 38}%)`;
            e.preventDefault();
          });
          const unstick = (e) => {
            if (e.pointerId !== stickId) return;
            stickId = -1; IN.jx = IN.jy = 0; qNub.style.transform = '';
          };
          qStick.addEventListener('pointerup', unstick);
          qStick.addEventListener('pointercancel', unstick);
          for (const [b, k] of [[qUp, 'u'], [qDown, 'd']]) {
            b.addEventListener('pointerdown', (e) => { IN[k] = 1; b.setPointerCapture(e.pointerId); e.preventDefault(); });
            const off = () => { IN[k] = 0; };
            b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
          }
          qAct2.addEventListener('pointerdown', (e) => { e.preventDefault(); interact(); });
          canvas.addEventListener('mousedown', (e) => { if (on && !paused && document.pointerLockElement === canvas && e.button === 0) interact(); });
          el('playStory').onclick = () => { if (STORY && STORY.on) STORY.stop(true); start(0); };
          qView.addEventListener('click', () => toggleView());
          qMute.addEventListener('click', () => { if (!AC) sound(); mute(); qMute.textContent = muted ? 'Muted' : 'Sound'; });
          qSwitch.addEventListener('click', () => switchChar());
          qVr.addEventListener('click', () => { if (typeof startXR === 'function') startXR(); });
          el('qPause').addEventListener('click', () => pause());
          el('qResume').addEventListener('click', () => resume());
          el('qRestart').addEventListener('click', () => restart());
          el('qQuit').addEventListener('click', () => stop(true));
          el('qAgain').addEventListener('click', () => restart());
          el('qFree').addEventListener('click', () => stop(false));
          el('qEndMenu').addEventListener('click', () => stop(true));

          // Scroll wheel zoom on PC (scroll all the way in -> 1st person)
          function setZoom(z) {
            camTargetDist = clamp(z, 0, 14);
            if (camTargetDist < 1.25 && view === 0) {
              view = 1; qView.textContent = '1st person'; cam.ready = false;
            } else if (camTargetDist >= 1.25 && view === 1) {
              view = 0; qView.textContent = '3rd person'; camDist = 1.4; cam.ready = true;
              cam.x = F[CX]; cam.y = F[CY]; cam.z = F[CZ];
            }
          }
          addEventListener('wheel', (e) => {
            if (!on || paused || state !== 'play') return;
            e.preventDefault();
            const stepD = Math.sign(e.deltaY) * 1.1;
            if (view === 1 && stepD > 0) setZoom(2.6);
            else setZoom(camTargetDist + stepD);
          }, { passive: false });

          // Two-finger pinch zoom on mobile
          let pinchDist = 0;
          canvas.addEventListener('touchstart', (e) => {
            if (!on || e.touches.length !== 2) { pinchDist = 0; return; }
            pinchDist = hypot(e.touches[1].clientX - e.touches[0].clientX, e.touches[1].clientY - e.touches[0].clientY);
          }, { passive: true });
          canvas.addEventListener('touchmove', (e) => {
            if (!on || paused || state !== 'play' || e.touches.length !== 2) return;
            const d = hypot(e.touches[1].clientX - e.touches[0].clientX, e.touches[1].clientY - e.touches[0].clientY);
            if (pinchDist > 0) {
              const dd = (d - pinchDist) * .035;
              if (view === 1 && dd < -0.15) setZoom(2.6);
              else setZoom((view === 1 ? 0 : camTargetDist) - dd);
            }
            pinchDist = d;
          }, { passive: true });

          // ------------------------------------------------------------------ input actions
          function toggleView() {
            view = view ? 0 : 1;
            qView.textContent = view ? '1st person' : '3rd person';
            if (view === 0) { camTargetDist = max(camTargetDist, 6.5); camDist = 1.5; cam.ready = false; }
            else { camTargetDist = 0; cam.ready = false; }
          }
          function interact() {
            if (!on || paused || state !== 'play') return;
            if (step === 'nestPlay') {
              const p = NPCS.find((n) => n.on && n.k === 0 && dist3(player.x, player.y, player.z, n.x, n.y, n.z) < 14);
              if (p) {
                p.lookUntil = gameTime + 5;
                speak('You', 'Can we swim past the coral ridge today?', { sec: 3.2, snd: 'chuchudu', replyFrom: p });
                later(1400, () => { if (step === 'nestPlay') speak(p.name || 'Mother', 'Stay inside our sheltered water, little wing—we’ll play first!', { sec: 4, snd: 'warm', npc: p }); });
              }
              return;
            }
            if (step === 'toShark') {
              const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
              if (c && dist3(player.x, player.y, player.z, c.x, c.y, c.z) < 11) {
                speak('You', 'Hi little shark! Why are you hiding in the kelp?', { sec: 2.5, snd: 'chuchudu', replyFrom: c, npc: c });
                startPlay();
              }
              return;
            }
            if (step === 'play' || step === 'follow' || step === 'bully') {
              const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
              if (c && dist3(player.x, player.y, player.z, c.x, c.y, c.z) < 14) {
                c.lookUntil = gameTime + 4;
                speak('Chuchudu', step === 'bully' ? 'Don’t get too close to the big ones—they’re circling!' : 'Stay with me, friend!', { sec: 3.5, snd: 'chuchudu', npc: c, replyFrom: c });
              }
              return;
            }
            if (step === 'wake') {
              const axo = NPCS.find((n) => n.on && n.k === 3);
              if (axo && dist3(player.x, player.y, player.z, axo.x, axo.y, axo.z) < 22) {
                axo.lookUntil = gameTime + 4.5;
                speak('Axolotl Spirit', 'Stay close to me—follow each glowing ring across the deep.', { sec: 4.5, snd: 'axo', npc: axo, replyFrom: axo });
              }
              return;
            }
            if (step === 'flashback') {
              if (stepTime > 1.2) startBully();
              return;
            }
            if (step === 'orcas') {
              const o = NPCS.find((n) => n.on && n.k === 2 && dist3(player.x, player.y, player.z, n.x, n.y, n.z) < 20);
              if (o) {
                speak('Orca Matriarch', 'Why do you carry the little ray’s scent, small shark?', { sec: 3.0, snd: 'orcaClick', npc: o, replyFrom: o });
                orcasFollow();
              }
            }
          }
          function pause() {
            if (!on || ended) return;
            paused = true; release();
            IN.f = IN.b = IN.l = IN.r = IN.u = IN.d = IN.boost = 0;
            if (document.pointerLockElement) document.exitPointerLock();
            body.classList.add('qp');
          }
          function resume() {
            if (!on) return;
            paused = false; body.classList.remove('qp');
            if (!mob && on) capture();
          }
          function restart() {
            if (!on) return;
            gen++; paused = false; ended = false;
            blinkT = -1; eyeOpen = 1;
            body.classList.remove('qp', 'qe'); qEnd.classList.remove('on'); qEnd.setAttribute('aria-hidden', 'true');
            enterAct(0); cam.ready = false; setFade(0, .1);
            if (!mob && on) capture();
          }

          // ------------------------------------------------------------------ movement + camera
          function tryAxis(axis, val) {
            if (axis === 0) { if (rockDist(val, player.y, player.z) < -.62) { player.x = val; return true; } }
            else if (axis === 1) { if (rockDist(player.x, val, player.z) < -.62) { player.y = val; return true; } }
            else if (rockDist(player.x, player.y, val) < -.62) { player.z = val; return true; }
            return false;
          }
          function updatePlayer(dt) {
            const mf = IN.f - IN.b - IN.jy, ms = IN.r - IN.l + IN.jx, mu = IN.u - IN.d;
            const cp = cos(player.pitch), yaw = player.yaw;
            const fx = cp * sin(yaw), fy = sin(player.pitch), fz = -cp * cos(yaw), rx = cos(yaw), rz = sin(yaw);
            let dx = fx * mf + rx * ms, dy = fy * mf + mu, dz = fz * mf + rz * ms;
            const l = hypot(dx, dy, dz); if (l > 1) { dx /= l; dy /= l; dz /= l; }
            const speed = IN.boost ? 17 : 8.2, k = 1 - exp(-dt * 4.6);
            player.vx += (dx * speed - player.vx) * k;
            player.vy += (dy * speed - player.vy) * k;
            player.vz += (dz * speed - player.vz) * k;
            const v = hypot(player.vx, player.vy, player.vz);
            if (v > .04) {
              const steps = max(1, floor(v * dt / .55) + 1);
              for (let i = 0; i < steps; i++) {
                const sx = player.vx * dt / steps, sy = player.vy * dt / steps, sz = player.vz * dt / steps;
                tryAxis(0, player.x + sx); tryAxis(1, player.y + sy); tryAxis(2, player.z + sz);
              }
            }
            const rad = hypot(player.x, player.z);
            if (rad > 145) { player.x *= 145 / rad; player.z *= 145 / rad; }
            [player.x, player.y, player.z] = clearWater(player.x, player.y, player.z, 1.15, -3.5);
            player.move = v;
            player.face = v > 1.0 ? atan2(player.vx, player.vz) : atan2(sin(yaw), -cos(yaw));
            if (gameTime < player.talkUntil && v < 1.2) {
              let da = player.talkYaw - player.face; while (da > PI) da -= TAU; while (da < -PI) da += TAU;
              player.face += da * min(1, dt * 6);
            }
            const vxTurn = (player.vx * cos(yaw) + player.vz * sin(yaw)) / 10;
            player.bank += (clamp(-vxTurn * .35, -.4, .4) - player.bank) * min(1, dt * 5);
            player.phase += dt * (v * .06 + .24);
          }
          function updateCamera(dt) {
            let cx, cy, cz, tx, ty, tz;
            if (state === 'cine') {
              cx = cineCam.x; cy = cineCam.y; cz = cineCam.z; tx = cineCam.tx; ty = cineCam.ty; tz = cineCam.tz;
              const s = shake * .42;
              if (s > .01) { cx += sin(gameTime * 43) * s; cy += cos(gameTime * 37) * s; cz += sin(gameTime * 29) * s; }
            } else {
              const cp = cos(player.pitch), fx = cp * sin(player.yaw), fy = sin(player.pitch), fz = -cp * cos(player.yaw);
              if (view === 1) {
                cx = player.x + fx * .35; cy = player.y + .55; cz = player.z + fz * .35;
                tx = cx + fx * 12; ty = cy + fy * 12; tz = cz + fz * 12;
                cam.x = cx; cam.y = cy; cam.z = cz;
              } else {
                camDist += (camTargetDist - camDist) * min(1, dt * 10);
                const d = max(1.4, camDist), h = 2.6 * clamp(d / 8.8, .25, 1.35);
                const wx = player.x - fx * d, wy = player.y + h - fy * d * .35, wz = player.z - fz * d;
                // march from just above the player out to the ideal camera point and stop
                // before rock; if the gap is tiny, rise into a high overhead shot instead
                const px = player.x, py = player.y + 1.2, pz = player.z;
                let tBest = 0;
                for (let i = 1; i <= 12; i++) {
                  const t = i / 12;
                  const x = px + (wx - px) * t, y = py + (wy - py) * t, z = pz + (wz - pz) * t;
                  if (rockDist(x, y, z) > -.85) break;
                  tBest = t;
                }
                let bx, by, bz;
                if (tBest < .3) {
                  bx = player.x - fx * 2.2; by = player.y + 6.0; bz = player.z - fz * 2.2;
                  for (let i = 0; i < 6 && rockDist(bx, by, bz) > -.6; i++) by += 1.4;
                } else {
                  bx = px + (wx - px) * tBest; by = py + (wy - py) * tBest; bz = pz + (wz - pz) * tBest;
                  for (let i = 0; i < 4 && rockDist(bx, by, bz) > -.7; i++) by += .9;
                }
                if (!cam.ready) { cam.x = bx; cam.y = by; cam.z = bz; cam.ready = true; }
                const k = 1 - exp(-dt * 8);
                cam.x += (bx - cam.x) * k; cam.y += (by - cam.y) * k; cam.z += (bz - cam.z) * k;
                cx = cam.x; cy = min(cam.y, -2.5); cz = cam.z;
                tx = player.x + fx * 5; ty = player.y + 1.1 + fy * 2; tz = player.z + fz * 5;
              }
            }
            lookAt(cx, min(cy, -2.5), cz, tx, ty, tz);
          }

          // ------------------------------------------------------------------ actors and quests
          // ------------------------------------------------------------------ actors, navigation & overlap prevention
          function syncNavTarget() {
            if (state !== 'play' || step === 'nestPlay' || step === 'nestSleep') { target.on = false; return; }
            while (navPts.length && navIdx < navPts.length) {
              const wp = navPts[navIdx];
              if (dist3(player.x, player.y, player.z, wp[0], wp[1], wp[2]) < 16) {
                navIdx++;
                if (step === 'toShark' && navIdx >= 1 && regionName !== 'kelp') { setRegion('kelp'); mood('kelp'); }
                if (step === 'lead' && navIdx >= 1 && regionName !== 'trench') { setRegion('trench'); mood('trench'); }
              } else break;
            }
            if (step === 'explore' || step === 'play' || step === 'wake') {
              const r = RINGS.find((q) => q.on && !q.got);
              if (r) {
                target.on = true; target.x = r.x; target.y = r.y; target.z = r.z;
                target.r = step === 'play' ? 1 : .25; target.g = step === 'play' ? .72 : .95; target.b = step === 'play' ? .24 : 1;
              } else target.on = false;
            } else if ((step === 'toShark' || step === 'orcas' || step === 'lead') && navPts.length && navIdx < navPts.length) {
              const wp = navPts[navIdx];
              const p = clearWater(wp[0], wp[1], wp[2], 1.8, -4.0);
              target.on = true; target.x = p[0]; target.y = p[1]; target.z = p[2];
              if (step === 'toShark') { target.r = 1; target.g = .32; target.b = .24; }
              else if (step === 'orcas') { target.r = .45; target.g = .95; target.b = 1; }
              else { target.r = 1; target.g = .82; target.b = .42; }
            } else if (step === 'toShark' || step === 'follow' || step === 'flashback' || step === 'bully') {
              const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
              if (c) {
                target.on = true; target.x = c.x; target.y = c.y; target.z = c.z;
                if (step === 'toShark') { target.r = 1; target.g = .25; target.b = .2; }
                else { target.r = .35; target.g = 1; target.b = .92; }
              } else target.on = false;
            } else if (step === 'orcas') {
              let best = null, bd = 1e9;
              for (const n of NPCS) if (n.on && n.k === 2) { const d = dist3(player.x, player.y, player.z, n.x, n.y, n.z); if (d < bd) { bd = d; best = n; } }
              if (best) { target.on = true; target.x = best.x; target.y = best.y; target.z = best.z; target.r = .45; target.g = .95; target.b = 1; }
            } else if (step === 'lead') {
              const np = clearWater(-54, -30, -40, 2.0, -5);
              target.on = true; target.x = np[0]; target.y = np[1]; target.z = np[2];
              target.r = 1; target.g = .82; target.b = .42;
            } else if (step === 'free') {
              const o = ORBS.find((q) => q.on && !q.got);
              if (o) { target.on = true; target.x = o.x; target.y = o.y; target.z = o.z; target.r = 1; target.g = .84; target.b = .46; }
              else target.on = false;
            } else {
              target.on = false;
            }
          }
          function resolveOverlaps() {
            // Keep all active creatures physically separated and rock-/surface-safe so meshes never clip
            for (let i = 0; i < NPCS.length; i++) {
              const a = NPCS[i]; if (!a.on || a.hidden) continue;
              const ra = actorRad(a);
              for (let j = i + 1; j < NPCS.length; j++) {
                const b = NPCS[j]; if (!b.on || b.hidden) continue;
                const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
                const d = hypot(dx, dy, dz) || .01;
                const minD = ra + actorRad(b) + 1.1;
                if (d < minD) {
                  const push = (minD - d) * .5;
                  a.x -= dx / d * push; a.y -= dy / d * push * .5; a.z -= dz / d * push;
                  b.x += dx / d * push; b.y += dy / d * push * .5; b.z += dz / d * push;
                }
              }
              const rp = player.sc * 1.15;
              const dx = a.x - player.x, dy = a.y - player.y, dz = a.z - player.z;
              const d = hypot(dx, dy, dz) || .01;
              const minP = ra + rp + .75;
              if (d < minP) {
                const push = minP - d;
                a.x += dx / d * push; a.y += dy / d * push * .4; a.z += dz / d * push;
              }
              [a.x, a.y, a.z] = clearWater(a.x, a.y, a.z, a.k === 2 ? 2.0 : 1.45, maxYFor(a.k, a.sc));
            }
          }
          function turnToward(n, tx, ty, tz, rate, dt) {
            const dx = tx - n.x, dy = ty - n.y, dz = tz - n.z;
            const tYaw = atan2(dx, dz), tPitch = atan2(dy, max(.5, hypot(dx, dz)));
            let da = tYaw - n.yaw; while (da > PI) da -= TAU; while (da < -PI) da += TAU;
            n.yaw += da * min(1, dt * rate);
            n.pitch += (clamp(tPitch, -.7, .7) - n.pitch) * min(1, dt * rate);
          }
          function updateNpcs(dt) {
            const yaw = player.yaw, fx = sin(yaw), fz = -cos(yaw), rx = cos(yaw), rz = sin(yaw);
            for (let i = 0; i < NPCS.length; i++) {
              const n = NPCS[i]; if (!n.on) continue;
              if (n.spin > 0) n.spin = max(0, n.spin - dt);
              n.animSpd = .85;
              if (n.mode === 0) {
                n.y = min(maxYFor(n.k, n.sc), n.ay + sin(gameTime * 1.2 + n.ph * 6) * .3);
              } else if (n.mode === 1) {
                const dP = dist3(player.x, player.y, player.z, n.x, n.y, n.z);
                if ((step === 'toShark' && n.k === 1 && n.sc < 1 && dP < 20) || (n.lookUntil > gameTime && dP < 22)) {
                  turnToward(n, player.x, player.y, player.z, 5, dt);
                  n.bank = sin(gameTime * 2.4) * .16;
                  n.y = min(maxYFor(n.k, n.sc), n.ay + sin(gameTime * 2.1 + n.ph * 4) * .3);
                } else {
                  const a = gameTime * n.spd + n.ph * 6.28;
                  const oy = min(maxYFor(n.k, n.sc), n.ay + sin(gameTime * 1.3 + n.ph * 5) * .45);
                  [n.x, n.y, n.z] = clearWater(n.ax + cos(a) * n.rad, oy, n.az + sin(a) * n.rad, n.k === 2 ? 2.0 : 1.45, maxYFor(n.k, n.sc));
                  n.yaw = atan2(-sin(a), -cos(a)); n.pitch = cos(gameTime * 1.3 + n.ph * 5) * .08; n.bank = -.12 * Math.sign(n.spd || 1);
                }
              } else if (n.mode === 2) {
                const tx = player.x - fx * n.dist + rx * n.side, tz = player.z - fz * n.dist + rz * n.side;
                const ty = min(maxYFor(n.k, n.sc), player.y + n.height);
                const dx = tx - n.x, dy = ty - n.y, dz = tz - n.z, l = hypot(dx, dy, dz);
                if (l > .5) { const sp = min(7, l * 2.2) * dt; n.x += dx / l * sp; n.y += dy / l * sp; n.z += dz / l * sp; n.yaw = atan2(dx, dz); n.pitch = atan2(dy, max(.5, hypot(dx, dz))) * .55; }
                else if (n.lookUntil > gameTime) turnToward(n, player.x, player.y, player.z, 4, dt);
              } else if (n.mode === 4) {
                const a = gameTime * n.spd + n.ph * 6.28;
                n.x = player.x + cos(a) * n.rad; n.z = player.z + sin(a) * n.rad; n.y = min(maxYFor(n.k, n.sc), player.y + n.height + sin(gameTime * 1.1 + n.ph * 4) * .5);
                n.yaw = atan2(player.x - n.x, player.z - n.z); n.pitch = 0; n.bank = 0;
              } else if (n.mode === 6) {
                if (n.wps && n.wps.length && n.wpIdx < n.wps.length) {
                  if (dist3(n.x, n.y, n.z, n.tx, n.ty, n.tz) < 4.5 && n.wpIdx < n.wps.length - 1) {
                    n.wpIdx++;
                    const w = n.wps[n.wpIdx]; n.tx = w[0]; n.ty = w[1]; n.tz = w[2];
                    if (step === 'follow' && n.wpIdx >= 2 && regionName !== 'trench') { setRegion('trench'); mood('trench'); }
                  }
                }
                const dx = n.tx - n.x, dy = n.ty - n.y, dz = n.tz - n.z, l = hypot(dx, dy, dz);
                const far = dist3(player.x, player.y, player.z, n.x, n.y, n.z) < (n.k === 1 ? 26 : 60);
                if (l > 2.0 && (state === 'cine' || far)) { const sp = min(l, n.spd * dt); n.x += dx / l * sp; n.y += dy / l * sp; n.z += dz / l * sp; n.yaw = atan2(dx, dz); n.pitch = atan2(dy, max(.5, hypot(dx, dz))) * .5; }
                else { turnToward(n, player.x, player.y, player.z, 4, dt); n.bank *= .9; }
              } else if (n.mode === 7 && n.parent >= 0) {
                const p = NPCS[n.parent]; const a = gameTime * n.spd + n.ph * 6.28;
                n.x = p.x + cos(a) * n.rad; n.z = p.z + sin(a) * n.rad; n.y = min(maxYFor(n.k, n.sc), p.y + sin(gameTime * 1.4 + n.ph * 4) * .8);
                n.yaw = atan2(-sin(a) * Math.sign(n.spd || 1), -cos(a) * Math.sign(n.spd || 1)); n.bank = -.22 * Math.sign(n.spd || 1);
              } else if (n.mode === 8) {
                const cx = (n.ax + player.x) * .5, cz = (n.az + player.z) * .5, cy = (n.ay + player.y) * .5;
                const a = gameTime * 1.15 + n.ph * 6.28, r = 3.8 + sin(gameTime * 1.7) * 1.0;
                const nx2 = cx + cos(a) * r, nz2 = cz + sin(a) * r, ny2 = safeY(nx2, cy + sin(gameTime * 2.2) * 1.0 + .5, nz2, maxYFor(n.k, n.sc));
                const dx = nx2 - n.x, dy = ny2 - n.y, dz = nz2 - n.z, l = hypot(dx, dy, dz) || 1;
                const sp = min(6.5, l * 3.0) * dt;
                n.x += dx / l * sp; n.y += dy / l * sp; n.z += dz / l * sp;
                if (n.lookUntil > gameTime && l < 2.2) turnToward(n, player.x, player.y, player.z, 5, dt);
                else { n.yaw = atan2(dx, dz); n.pitch = atan2(dy, max(.5, hypot(dx, dz))) * .75; }
                n.bank = sin(gameTime * 2.4) * .45 + (n.spin > 0 ? (1.5 - n.spin) * TAU * 1.0 : 0);
              } else if (n.mode === 9) {
                let tx = n.tx, ty = n.ty, tz = n.tz;
                if (n.targetPlayer) {
                  const pdx = n.x - player.x, pdz = n.z - player.z, pl = hypot(pdx, pdz) || 1;
                  const minR = actorRad(n) + player.sc * 1.15 + .95;
                  tx = player.x + (pdx / pl) * minR + (-pdz / pl) * n.skimSide * 1.8;
                  ty = min(maxYFor(n.k, n.sc), player.y + .2);
                  tz = player.z + (pdz / pl) * minR + (pdx / pl) * n.skimSide * 1.8;
                }
                const dx = tx - n.x, dy = ty - n.y, dz = tz - n.z, l = hypot(dx, dy, dz);
                if (l > .5) {
                  const sp = min(l, n.spd * dt);
                  n.x += dx / l * sp; n.y += dy / l * sp; n.z += dz / l * sp;
                  n.yaw = atan2(dx, dz);
                  n.pitch = clamp(atan2(dy, max(.4, hypot(dx, dz))), -.75, .75);
                  n.bank = sin(gameTime * 5 + n.ph * 6) * .35 + (n.spin > 0 ? .5 : 0);
                }
              } else if (n.mode === 10) {
                n.x = n.ax + sin(gameTime * 24) * .04; n.z = n.az + cos(gameTime * 20) * .04; n.y = n.ay + sin(gameTime * 17) * .03;
                n.yaw = atan2(n.tx - n.x, n.tz - n.z); n.pitch = 0; n.bank = sin(gameTime * 18) * .16; n.animSpd = .45;
              } else if (n.mode === 11) {
                const dx = n.tx - n.x, dy = n.ty - n.y, dz = n.tz - n.z, l = hypot(dx, dy, dz);
                if (l > .35) {
                  const sp = min(l, 2.2 * dt);
                  n.x += dx / l * sp; n.y += dy / l * sp; n.z += dz / l * sp;
                  n.yaw = atan2(dx, dz); n.pitch = clamp(atan2(dy, max(.5, hypot(dx, dz))) * .5, -.3, .3);
                } else {
                  n.y = n.ty + sin(gameTime * .7 + n.ph * 3) * .08;
                  n.pitch *= .9; n.bank *= .9;
                }
                n.animSpd = .25;
              } else if (n.mode === 12) {
                const a = gameTime * n.spd + n.ph * TAU;
                const gx = COVE[0] + cos(a) * n.rad, gz = COVE[2] + sin(a) * n.rad, gy = safeY(gx, player.y + .7 + sin(gameTime * 1.4 + n.ph * 4) * .55, gz, maxYFor(n.k, n.sc));
                const dx = gx - n.x, dy = gy - n.y, dz = gz - n.z, l = hypot(dx, dy, dz) || 1;
                const sp = min(4.2, l * 2.2) * dt;
                n.x += dx / l * sp; n.y += dy / l * sp; n.z += dz / l * sp;
                if (sin(gameTime * 1.1 + n.ph * 2) > -.15 || n.lookUntil > gameTime) turnToward(n, player.x, player.y, player.z, 4.5, dt);
                else { n.yaw = atan2(dx, dz); n.pitch = atan2(dy, max(.5, hypot(dx, dz))) * .5; }
                n.bank = sin(gameTime * 1.8 + n.ph * 3) * .22;
              } else if (n.mode === 13) {
                // Axolotl Spirit: greets face-to-face as eyes open, then guides along waypoints & turns to check on player
                n.animSpd = .75;
                if (actTime < 4.5) {
                  const gx = player.x + fx * 4.8, gz = player.z + fz * 4.8;
                  const gy = safeY(gx, player.y + .35 + sin(gameTime * 2) * .25, gz, maxYFor(3, n.sc));
                  const dx = gx - n.x, dy = gy - n.y, dz = gz - n.z, l = hypot(dx, dy, dz) || 1;
                  const sp = min(4.5, l * 2.6) * dt;
                  n.x += dx / l * sp; n.y += dy / l * sp; n.z += dz / l * sp;
                  turnToward(n, player.x, player.y, player.z, 5, dt);
                } else {
                  const dp = dist3(player.x, player.y, player.z, n.x, n.y, n.z);
                  const dx = n.tx - n.x, dy = n.ty - n.y, dz = n.tz - n.z, l = hypot(dx, dy, dz);
                  if (l > 2.5 && dp < 18) {
                    const sp = min(l, (n.spd || 5.2) * dt);
                    n.x += dx / l * sp; n.y += dy / l * sp; n.z += dz / l * sp;
                    n.yaw = atan2(dx, dz); n.pitch = clamp(atan2(dy, max(.5, hypot(dx, dz))) * .6, -.5, .5);
                  } else {
                    turnToward(n, player.x, player.y, player.z, 4.5, dt);
                    n.y += sin(gameTime * 2.2) * .25 * dt;
                  }
                }
                n.bank = sin(gameTime * 2.1) * .18;
              }
            }
            resolveOverlaps();
            for (const r of RINGS) if (r.on && r.expand > 0) { r.sc += r.expand * dt; r.glow = max(0, r.glow - dt * 1.6); if (r.glow <= .02) r.on = false; }
            for (const k in sndCd) if (sndCd[k] > 0) sndCd[k] = max(0, sndCd[k] - dt);
            if (player.kind === 0 && player.move > 4.5 && sndCd.wing <= 0) { sndCd.wing = 2.6; sfx('wing'); }
            if (Wd && Wd.schools && sndCd.fish <= 0) {
              for (const s of Wd.schools) if (dist3(player.x, player.y, player.z, s[0], s[1], s[2]) < s[3] + 5) { sndCd.fish = 3.2; sfx('fish'); break; }
            }
            for (const n of NPCS) {
              if (!n.on || n.hidden) continue;
              const d = dist3(player.x, player.y, player.z, n.x, n.y, n.z);
              if (n.k === 1 && n.sc < 1 && d < 16 && sndCd.chu <= 0 && (step === 'toShark' || step === 'play')) { sndCd.chu = step === 'play' ? 2.4 : 3.2; sfx('chuchudu'); }
              else if (n.k === 1 && n.sc > 1 && d < 22 && sndCd.shark <= 0 && state === 'play') { sndCd.shark = 2.8; sfx('shark'); }
              else if (n.k === 3 && d < 20 && sndCd.axo <= 0) { sndCd.axo = 3.6; sfx('axo'); }
              else if (n.k === 2 && d < 26 && sndCd.orca <= 0 && state === 'play') { sndCd.orca = 4.5; sfx(Math.random() < .5 ? 'orcaClick' : 'orca'); }
            }
            syncNavTarget();
          }

          function renderCast() {
            CAST.begin();
            if (view === 0 && !xrSession && (state !== 'cine' || act === 0 || act === 2)) {
              CAST.add(player.kind, player.x, player.y, player.z, player.face, player.sc, player.phase % 1, 1, player.tint[0], player.tint[1], player.tint[2], player.glow, player.pitch * .65, player.bank);
            }
            if (xrSession && player.kind === 0 && window.__xrHands) {
              const fg = window.__xrFunnel ? window.__xrFunnel[3] * .6 : 0;
              const H = window.__xrHands;
              if (H.left) { const h = H.left; CAST.add(6, h.x, h.y, h.z, h.yaw, 1, 0, 1, 1, 1, 1, fg, h.pitch, h.bank); }
              if (H.right) { const h = H.right; CAST.add(7, h.x, h.y, h.z, h.yaw, 1, .3, 1, 1, 1, 1, fg, h.pitch, h.bank); }
            }
            for (const n of NPCS) if (n.on && !n.hidden) CAST.add(n.k, n.x, n.y, n.z, n.yaw, n.sc, n.ph, n.mode === 11 ? .25 : (n.animSpd || 1), n.r, n.g, n.b, n.glow, n.pitch || 0, n.bank || 0);
            for (const r of RINGS) if (r.on && !r.got) CAST.add(4, r.x, r.y, r.z, r.yaw, r.sc, r.ph, 1, r.r, r.g, r.b, r.glow);
            for (const o of ORBS) if (o.on && !o.got) CAST.add(5, o.x, o.y + Math.sin(gameTime * 2 + o.ph * 6) * o.bob, o.z, 0, o.sc, o.ph, 1, o.r, o.g, o.b, o.glow);
            if (target.on && state === 'play') {
              const dx = target.x - player.x, dy = target.y - player.y, dz = target.z - player.z, d = hypot(dx, dy, dz);
              if (d > 2.2) {
                const vx = dx / d, vy = dy / d, vz = dz / d;
                const sl = hypot(vx, vz) || 1, sx = -vz / sl, sz = vx / sl;
                const reach = min(d - .8, 22.0);
                for (let k = 0; k < 10; k++) {
                  const u = (gameTime * .46 + k / 10) % 1;
                  const along = 2.0 + u * reach;
                  const sway = sin(u * PI * 2 + k * 1.3 + gameTime * 2) * .35 * sin(u * PI);
                  const scM = (.08 + .09 * sin(u * PI)) * (1 + .15 * sin(gameTime * 4 + k));
                  CAST.add(5, player.x + vx * along + sx * sway, player.y + .35 + vy * along + cos(u * PI * 2 + k) * .16, player.z + vz * along + sz * sway, 0, scM, k / 10, 1, target.r, target.g, target.b, 1.35);
                }
                CAST.add(5, target.x, target.y + .85 + Math.sin(gameTime * 3) * .2, target.z, 0, .28, 0, 1, target.r, target.g, target.b, 1.25);
              }
            }
            CAST.flush();
          }

          function checkQuest(dt) {
            if (state !== 'play') return;
            stepTime += dt;
            if (step === 'nestPlay') {
              let nearParent = null;
              for (const n of NPCS) if (n.on && n.k === 0 && dist3(player.x, player.y, player.z, n.x, n.y, n.z) < 12) { nearParent = n; break; }
              if (nearParent) promptOn('Speak to ' + (nearParent.name || 'Parents')); else promptOff();
              if (coveBeat === 0 && stepTime > 3.6) {
                coveBeat = 1;
                speak('Father', 'Come swirl with us! Swim through our bright cove rings.', { sec: 4.5, snd: 'warm', npc: NPCS.find((n) => n.on && n.name === 'Father') });
              }
              for (const r of RINGS) {
                if (!r.on || r.got || !r.collect) continue;
                if (dist3(player.x, player.y, player.z, r.x, r.y, r.z) < r.sc * .98 + .8) {
                  r.got = true; r.on = false; count++; sfx('pickup'); sfx('happy');
                  progress(count, 2);
                }
              }
              if (count >= 2 || stepTime > 9.5) startParentsSleep();
              return;
            }
            if (step === 'nestSleep') {
              promptOff();
              if (stepTime > 4.2) startExplore();
              return;
            }
            if (step === 'flashback') {
              if (stepTime > 1.2) promptOn('Continue');
              const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
              if (stepTime > 6.2 || (stepTime > 3.2 && c && dist3(player.x, player.y, player.z, c.x, c.y, c.z) < 9.5)) startBully();
              return;
            }
            if (step === 'explore' || step === 'play' || step === 'wake' || step === 'free') {
              for (const r of RINGS) {
                if (!r.on || r.got || !r.collect) continue;
                if (dist3(player.x, player.y, player.z, r.x, r.y, r.z) < r.sc * .98 + .85) {
                  r.got = true; r.on = false; count++;
                  sfx('pickup');
                  if (step === 'play') {
                    const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
                    if (c) { c.spin = 1.5; c.lookUntil = gameTime + 2; }
                    speak('Chuchudu', ['Caught one! Watch me spin!', 'Faster, faster! Catch the next one!', 'You’re an amazing swimmer!'][min(count - 1, 2)], { sec: 3.5, snd: 'chuchudu', npc: c });
                  }
                  if (step === 'wake') {
                    const axo = NPCS.find((n) => n.on && n.k === 3);
                    if (count >= 2 && regionName === 'openAbyss') { setRegion('kelp'); mood('kelp'); }
                    if (count >= 4 && regionName !== 'trench') { setRegion('trench'); mood('trench'); }
                    const lines = [
                      ['Axolotl Spirit', 'The current remembers every gentle soul—keep swimming beside me.', { sec: 4.5, snd: 'axo', npc: axo }],
                      ['', 'A quiet thought drifts: her parents are swimming round the empty cove searching for her.', { thought: true, tag: 'IMAGINARY MEMORY', sec: 5.5, snd: 'axo' }],
                      ['Axolotl Spirit', 'Notice how the water turns emerald green again? We are nearing the kelp ridge.', { sec: 4.8, snd: 'axo', npc: axo }],
                      ['Axolotl Spirit', 'Just ahead in the dark trench… someone small is trembling alone.', { sec: 4.5, snd: 'axo', npc: axo }],
                      ['', 'Out of the gloom appears a familiar crest—Chuchudu!', { sec: 3.5, snd: 'axo' }],
                    ];
                    const [sp, tx, op] = lines[min(count - 1, 4)];
                    speak(sp, tx, op);
                    const next = RINGS.find((q) => q.on && !q.got);
                    if (next && axo) { axo.tx = next.x; axo.ty = next.y; axo.tz = next.z; axo.spd = 6.6; }
                  }
                  if (step === 'explore' && count >= 4) { startSharkTask(); }
                  else if (step === 'play' && count >= 3) { startFollow(); }
                  else if (step === 'wake' && count >= 5) { startFlashback(); }
                  else if (step !== 'free') { progress(count, need); }
                  syncNavTarget();
                  break;
                }
              }
              for (const o of ORBS) {
                if (!o.on || o.got || !o.collect) continue;
                if (dist3(player.x, player.y, player.z, o.x, o.y, o.z) < 2.2) {
                  o.got = true; o.on = false; count++; sfx('pickup'); if (count % 3 === 0) sfx('task');
                  if (step === 'free' && count >= 9) { finish(); break; }
                  else {
                    progress(count, 9);
                    syncNavTarget();
                  }
                }
              }
            }
            if (step === 'toShark') {
              const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
              if (c && dist3(player.x, player.y, player.z, c.x, c.y, c.z) < 10) promptOn('Speak to Chuchudu'); else promptOff();
              if (c && dist3(player.x, player.y, player.z, c.x, c.y, c.z) < 6.0 && (xrSession || mob)) startPlay();
            } else if (step === 'follow') {
              const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
              if (!c) return;
              c.spd = dist3(player.x, player.y, player.z, c.x, c.y, c.z) < 22 ? 6.2 : 0;
              const atEnd = !c.wps || c.wpIdx >= c.wps.length - 1;
              if (atEnd && dist3(c.x, c.y, c.z, c.tx, c.ty, c.tz) < 5 && dist3(player.x, player.y, player.z, c.x, c.y, c.z) < 16) ambush();
            } else if (step === 'bully') {
              const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
              if (!c) return;
              const d = dist3(player.x, player.y, player.z, c.x, c.y, c.z);
              if (d < 6.5) { hold += dt; progress(min(3, floor(hold)), 3); if (hold > .15) promptOff(); }
              else { hold = 0; progress(0, 3); }
              if (hold >= 3) daijoubu();
              for (const n of NPCS) if (n.on && n.k === 1 && n.sc > 1) { n.rad = max(3.8, 6.2 - hold); n.spd = .55 + hold * .15; }
            } else if (step === 'orcas') {
              let near = false;
              for (const n of NPCS) if (n.on && n.k === 2 && dist3(player.x, player.y, player.z, n.x, n.y, n.z) < 18) near = true;
              if (near) promptOn('Speak to Orca Matriarch'); else promptOff();
              if (near && xrSession) orcasFollow();
            } else if (step === 'lead') {
              const np = clearWater(-54, -30, -40, 2.0, -5);
              const d = dist3(player.x, player.y, player.z, np[0], np[1], np[2]);
              if (d < 11) massacre();
            }
          }
              function finish() {
                ended = true; state = 'end';
                qStats.textContent = `Tasks complete · ${(gameTime / 60 | 0)}:${String((gameTime % 60) | 0).padStart(2, '0')} · 9 quiet tides`;
                body.classList.add('qe'); qEnd.classList.add('on'); qEnd.setAttribute('aria-hidden', 'false');
                window.GAME_UI?.clear();
                sfx('victory'); mood('victory');
                if (document.pointerLockElement) document.exitPointerLock();
              }
              function updateGrade(dt) {
                const gk = min(1, dt * 1.35);
                for (let i = 0; i < 12; i++) GRADE[i] += (targetGrade[i] - GRADE[i]) * gk;
              }
              function blinkStep(dt) {
                if (blinkT < 0) return;
                blinkT += dt;
                if (blinkT < .65) { eyeOpen = 0; fadeA = .36; }
                else if (blinkT < 1.35) { const u = (blinkT - .65) / .7; eyeOpen = u * u * .38; fadeA = .36 * (1 - u * .4); }
                else if (blinkT < 1.8) { const u = (blinkT - 1.35) / .45; eyeOpen = .38 - sin(u * PI) * .26; fadeA = .22; }
                else if (blinkT < 2.65) { const u = (blinkT - 1.8) / .85; eyeOpen = .38 + u * .42; fadeA = .22 * (1 - u * .7); }
                else if (blinkT < 3.5) { const u = (blinkT - 2.65) / .85; eyeOpen = .80 + u * .20; fadeA = .066 * (1 - u); }
                else { blinkT = -1; eyeOpen = 1; fadeA = 0; }
                window.GAME_UI?.fade(fadeA, eyeOpen, fadeRed);
              }

              // ------------------------------------------------------------------ HUD helpers
              function updateArrow() {
                if (!target.on || state !== 'play') { qArrow.classList.remove('on'); return; }
                const dx = target.x - F[CX], dy = target.y - F[CY], dz = target.z - F[CZ];
                const zc = dx * F[FX] + dy * F[FY] + dz * F[FZ];
                const xc = dx * F[RX] + dz * F[RZ], yc = dx * F[UX] + dy * F[UY] + dz * F[UZ];
                const d = hypot(dx, dy, dz);
                const asp = innerWidth / innerHeight, t = .6;
                let sx = 0, sy = 0, onScreen = false;
                if (zc > .5) {
                  sx = xc / (zc * t * asp); sy = yc / (zc * t);
                  onScreen = abs(sx) < 1.1 && abs(sy) < 1.1;
                }
                if (onScreen && d < 26) { qArrow.classList.remove('on'); return; }
                let ax = xc, ay = yc;
                if (zc < .5) { ax = -ax; ay = -ay; }
                const l = hypot(ax, ay) || 1;
                const px = innerWidth * .5 + ax / l * min(innerWidth, innerHeight) * .36;
                const py = innerHeight * .5 - ay / l * min(innerWidth, innerHeight) * .36;
                const ang = atan2(ax, ay);
                qArrow.style.left = px + 'px'; qArrow.style.top = py + 'px';
                qArrow.style.transform = `rotate(${ang}rad)`;
                qArrow.classList.add('on');
                qArrow.classList.toggle('gold', target.g > .7 && target.b < .7);
              }

              function updateHudState() {
                if (subUntil && gameTime > subUntil) { subUntil = 0; qSub.classList.remove('on'); pushUI(); }
                if (state !== 'play') { promptOff(); return; }
                qAct.textContent = ACTS[act].name;
              }

              // ------------------------------------------------------------------ main tick
              let last = 0;
              function tick(dt) {
                if (!on || paused) return;
                gameTime += dt; actTime += dt; shake = max(0, shake - dt * 2.2);
                updateGrade(dt);
                blinkStep(dt);
                if (state === 'cine') {
                  cine.t += dt;
                  while (cine.step < cine.steps.length && cine.t >= cine.steps[cine.step].t) { const s = cine.steps[cine.step++]; s.fn(); }
                  updateNpcs(dt);
                  renderCast();
                  updateCamera(dt);
                  updateHudState();
                  if (cine.t >= cine.dur) { const e = cine.end; cine = null; state = 'play'; if (e) e(); }
                  return;
                }
                if (state !== 'play') return;
                if (state === 'play' && !paused) {
                  player.yaw += mdx * .0022;
                  player.pitch = clamp(player.pitch - mdy * .0022, -1.45, 1.45);
                  mdx = 0; mdy = 0;
                }
                updatePlayer(dt);
                updateCamera(dt);
                updateNpcs(dt);
                if (act === 1) {
                  const a = NPCS.find((n) => n.on && n.k === 3);
                  if (a) { GRADE[12] = a.x; GRADE[13] = a.y; GRADE[14] = a.z; GRADE[15] = 1.35; }
                } else {
                  GRADE[12] = player.x; GRADE[13] = player.y + 3; GRADE[14] = player.z; GRADE[15] = 1.0;
                }
                checkQuest(dt);
                renderCast();
                updateArrow();
                updateHudState();
                if (step === 'toShark' && !promptOnFlag()) {
                  const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
                  if (!c || dist3(player.x, player.y, player.z, c.x, c.y, c.z) >= 10) promptOff();
                }
                hudTime += dt;
                if (hudTime > .25) { hudTime = 0; qArrow.style.opacity = ''; }
              }
              const promptOnFlag = () => qPrompt.classList.contains('on');

              // VR: the headset pose owns the view; this only advances the quest and cast.
              function tickXR(dt, pose) {
                if (!on || paused) return;
                gameTime += dt; actTime += dt; shake = max(0, shake - dt * 2.2);
                updateGrade(dt);
                blinkStep(dt);
                player.x = F[CX]; player.y = F[CY]; player.z = F[CZ];
                if (pose && pose.transform) {
                  const m = pose.transform.matrix;
                  const fx = -m[8], fz = -m[10];
                  player.face = atan2(fx, fz);
                  player.yaw = atan2(fx, -fz);
                }
                if (state === 'cine') {
                  cine.t += dt;
                  while (cine.step < cine.steps.length && cine.t >= cine.steps[cine.step].t) { const s = cine.steps[cine.step++]; s.fn(); }
                  updateNpcs(dt); renderCast(); updateHudState();
                  if (cine.t >= cine.dur) { const e = cine.end; cine = null; state = 'play'; if (e) e(); }
                  return;
                }
                if (state === 'end') { renderCast(); return; }
                updateNpcs(dt);
                if (act === 1) {
                  const a = NPCS.find((n) => n.on && n.k === 3);
                  if (a) { GRADE[12] = a.x; GRADE[13] = a.y; GRADE[14] = a.z; GRADE[15] = 1.35; }
                } else { GRADE[12] = player.x; GRADE[13] = player.y + 3; GRADE[14] = player.z; GRADE[15] = .95; }
                checkQuest(dt); renderCast(); updateHudState();
              }

              let feedTip = false;
              function onFeed() {
                sfx('feed');
                if (!feedTip && on && act === 0 && step === 'explore') {
                  feedTip = true;
                  sub('Cup your manta hands near small fish to funnel and feed!', 5);
                }
              }

              // ------------------------------------------------------------------ public
              function start(n) {
                if (on) return;
                sound();
                if (STORY && STORY.on) STORY.stop(false);
                if (document.body.classList.contains('game')) { /* Tide Run is elsewhere */ }
                on = true; paused = false; ended = false; state = 'play'; gameTime = 0; actTime = 0; camDist = camTargetDist = 8.8;
                EXPO = 0.7;
                ui(false);
                body.classList.add('q'); if (mob) body.classList.add('touch');
                if (mob) document.documentElement.requestFullscreen?.()?.then(() => screen.orientation?.lock?.('landscape')).catch(() => 0);
                qView.textContent = view ? '1st person' : '3rd person';
                qMute.textContent = muted ? 'Muted' : 'Sound';
                body.classList.remove('qe', 'qp');
                blinkT = -1; eyeOpen = 1; setFade(0, .1);
                enterAct(n || 0);
                gen++;
                if (!mob) capture();
                if (navigator.xr && typeof XRGPUBinding !== 'undefined') navigator.xr.isSessionSupported('immersive-vr').then((ok) => { if (ok) qVr.hidden = false; }).catch(() => { });
              }
              function stop(toMenu) {
                if (!on) return;
                on = false; paused = false; state = 'play'; ended = false; cine = null;
                blinkT = -1; eyeOpen = 1; fadeA = 0; fadeRed = 0;
                EXPO = 0.62;
                body.classList.remove('q', 'touch', 'qp', 'qe');
                qEnd.classList.remove('on'); qEnd.setAttribute('aria-hidden', 'true');
                CAST.begin();
                GRADE.fill(0); GRADE[8] = 1; GRADE[10] = 1; GRADE[11] = 1;
                setAudioMood('calm');
                window.GAME_UI?.fade(0, 1, 0);
                window.GAME_UI?.clear();
                release();
                if (document.pointerLockElement) document.exitPointerLock();
                if (toMenu) ui(true); else { ui(false); if (mob) { } else capture(); }
                qSub.classList.remove('on'); qPrompt.classList.remove('on'); qArrow.classList.remove('on');
              }

              return { get on() { return on; }, get paused() { return paused; }, get act() { return act; }, get step() { return step; }, get view() { return view; }, get camDist() { return camDist; }, get player() { return player; }, get cam() { return cam; }, get path() { return path; }, get npcs() { return NPCS; }, get rings() { return RINGS; }, get orbs() { return ORBS; }, get target() { return target; }, rockDist, grid: () => ({ OX, OY, OZ, VS, CO, CN, NY }), start, stop, tick, tickXR, onFeed, interact, pause, resume, toggleView, switchChar, restart };
            })();
            window.__adv = ADV;
