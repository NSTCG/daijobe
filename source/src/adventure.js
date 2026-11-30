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
    lagoon:     [0.22, 0.72, 0.90, 0.85, 1.00, 0.98, 0.88, 0.72, 1.00, 0.00, 1.12, 0.95],
    pinkReef:   [0.96, 0.26, 0.62, 0.96, 1.24, 0.68, 0.92, 0.88, 1.02, 0.24, 1.18, 0.84],
    reef:       [0.16, 0.80, 0.82, 0.90, 1.08, 0.98, 0.76, 0.78, 0.96, 0.00, 1.18, 0.88],
    kelp:       [0.06, 0.58, 0.38, 0.94, 0.66, 1.06, 0.74, 0.80, 0.96, 0.00, 1.14, 0.92],
    violetDusk: [0.38, 0.16, 0.56, 0.92, 0.86, 0.64, 1.02, 0.76, 1.18, 0.12, 0.86, 1.06],
    trench:     [0.02, 0.05, 0.18, 0.95, 0.38, 0.56, 0.86, 0.82, 1.44, 0.16, 0.56, 1.30],
    openAbyss:  [0.06, 0.28, 0.66, 0.92, 0.74, 0.95, 1.08, 0.76, 0.88, 0.00, 1.06, 0.88],
    blossom:    [0.90, 0.30, 0.72, 0.94, 1.18, 0.76, 1.00, 0.84, 0.98, 0.20, 1.14, 0.86],
    grotto:     [0.46, 0.28, 0.90, 0.92, 0.94, 0.78, 1.10, 0.80, 1.04, 0.06, 1.08, 0.96],
    twilight:   [0.12, 0.30, 0.56, 0.92, 0.80, 0.94, 1.08, 0.74, 0.95, 0.00, 1.02, 0.92],
    openSea:    [0.28, 0.86, 0.84, 0.88, 1.08, 0.96, 0.72, 0.76, 0.86, 0.00, 1.24, 0.88],
  };
  const targetGrade = new Float32Array(12);
  let regionName = 'lagoon';
  function setRegion(name, snap = false) {
    regionName = name;
    const g = REGION_GRADES[name] || REGION_GRADES.lagoon;
    for (let i = 0; i < 12; i++) { targetGrade[i] = g[i]; if (snap) GRADE[i] = g[i]; }
  }
  const player = { x: 0, y: -30, z: 0, yaw: 0, pitch: 0, bank: 0, vx: 0, vy: 0, vz: 0, face: 0, kind: 0, sc: 1.05, phase: 0, effort: 0, move: 0, tint: [1, 1, 1], glow: 0, ghost: 0, talkYaw: 0, talkTarget: null, talkUntil: 0, talkAnim: 0, talkBlend: 0 };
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
  // 6 walk a path, 7 orbit another actor, 8 Chuchudu romp, 9 attack lunge, 10 cower,
  // 11 sleeping rest, 12 affectionate cove play around player, 13 reef-aware Axolotl guide,
  // 14 struck shark knockback tumble
  const NPCS = [];
  for (let i = 0; i < 16; i++) NPCS.push({ on: false, k: 0, name: '', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, bank: 0, sc: 1, ph: 0, swimPh: 0, seed: 1, animSpd: 1, effort: 0, r: 1, g: 1, b: 1, glow: 0, mode: 0, ax: 0, ay: 0, az: 0, rad: 0, spd: 0, side: 0, dist: 0, height: 0, tx: 0, ty: 0, tz: 0, parent: -1, wait: 0, born: 0, hidden: false, spin: 0, spinDur: 1.1, lunge: 0, targetPlayer: false, skimSide: 1, lookUntil: 0, talkAnim: 0, talkBlend: 0, lastX: 0, lastY: 0, lastZ: 0, stuckT: 0, waiting: false, atkPhase: '', atkTarget: null, atkHit: false, atkT: 0, atkCb: null, knockT: 0 });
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

  // ------------------------------------------------------------------ audio (3D spatialized)
  // Delegates scene chord & ambience morphing to audio.js (`setAudioMood`) so there
  // is no clashing background pad, and synthesizes directional per-species cues & impacts.
  function mood(name) {
    setAudioMood(name);
  }
  function tone(f0, f1, dur, vol, type, delay, dst) {
    if (!AC || !OUT) return;
    const t = AC.currentTime + .02 + (delay || 0), o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(max(f1, 1), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .02); g.gain.exponentialRampToValueAtTime(.0005, t + dur);
    o.connect(g); g.connect(dst || OUT); o.start(t); o.stop(t + dur + .05);
  }
  function noiseHit(vol, dur, freq, filterType, dst) {
    if (!AC || !OUT) return;
    const sr = AC.sampleRate, n = floor(sr * dur), b = AC.createBuffer(1, n, sr), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) * (1 - i / n);
    const s = AC.createBufferSource(); s.buffer = b;
    const f = AC.createBiquadFilter(); f.type = filterType || 'lowpass'; f.frequency.value = freq || 400;
    const g = AC.createGain(); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(dst || OUT); s.start();
  }
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
  function sfx(name, pos) {
    if (!AC || !OUT || muted) return;
    const dst = pos && typeof spatialOut === 'function' ? spatialOut(Array.isArray(pos) ? pos : [pos.x, pos.y, pos.z]) : OUT;
    switch (name) {
      case 'pickup': tone(880, 1320, .35, .045, 'sine', 0, dst); tone(1320, 1760, .4, .025, 'sine', .07, dst); break;
      case 'happy': for (let i = 0; i < 4; i++) tone(440 * pow(2, SCALE[i + 1] / 12), 440 * pow(2, SCALE[i + 1] / 12) * 1.03, .45, .035, 'triangle', i * .08, dst); break;
      case 'ray': tone(587, 740, .28, .03, 'sine', 0, dst); tone(740, 880, .32, .02, 'triangle', .1, dst); break;
      case 'chuchudu': tone(540, 820, .14, .04, 'triangle', 0, dst); tone(680, 960, .16, .03, 'sine', .11, dst); break;
      case 'shark': noiseHit(.065, .35, 170, 'lowpass', dst); tone(78, 46, .45, .045, 'sawtooth', 0, dst); break;
      case 'sharkAttack': noiseHit(.24, .55, 620, 'lowpass', dst); tone(130, 44, .75, .09, 'sawtooth', 0, dst); tone(210, 80, .35, .045, 'triangle', .08, dst); break;
      case 'fish': noiseHit(.032, .22, 1700, 'bandpass', dst); tone(980, 1420, .09, .016, 'sine', 0, dst); break;
      case 'feed': noiseHit(.06, .32, 950, 'bandpass', dst); tone(420, 860, .14, .03, 'sine', 0, dst); tone(660, 1180, .12, .024, 'triangle', .07, dst); break;
      case 'wing': noiseHit(.04, .45, 220, 'lowpass', dst); tone(105, 62, .5, .025, 'sine', 0, dst); break;
      case 'axo': tone(1046, 1568, .65, .028, 'sine', 0, dst); tone(1568, 2093, .8, .020, 'sine', .12, dst); break;
      case 'ghost': [0, 7, 11, 14].forEach((n, i) => tone(523.25 * pow(2, n / 12), 523.25 * pow(2, n / 12) * .99, 2.4, .032, 'sine', i * .14, dst)); break;
      case 'task': for (let i = 0; i < 3; i++) tone(392 * pow(2, SCALE[i + 2] / 12), 392 * pow(2, SCALE[i + 2] / 12), .9, .035, 'sine', i * .12, dst); break;
      case 'call': tone(240, 150, 1.5, .05, 'sine', 0, dst); tone(360, 220, 1.4, .03, 'triangle', .28, dst); break;
      case 'hit': noiseHit(.19, .75, 290, 'lowpass', dst); tone(115, 50, .9, .08, 'sawtooth', 0, dst); break;
      case 'shiver': tone(68, 52, .7, .035, 'triangle', 0, dst); break;
      case 'wake': tone(220, 330, 2.6, .03, 'sine', 0, dst); tone(330, 220, 3.4, .022, 'sine', .4, dst); break;
      case 'warm': [0, 4, 7, 11, 14].forEach((n, i) => tone(392 * pow(2, n / 12), 392 * pow(2, n / 12), 1.9, .032, 'sine', i * .16, dst)); break;
      case 'orca': tone(180, 90, 2.4, .065, 'sine', 0, dst); tone(90, 60, 2.8, .055, 'triangle', .5, dst); tone(300, 120, 1.8, .035, 'sine', .2, dst); break;
      case 'orcaClick': for (let i = 0; i < 4; i++) tone(1850, 950, .035, .024, 'triangle', i * .055, dst); break;
      case 'orcaAttack': noiseHit(.25, .9, 340, 'lowpass', dst); tone(165, 52, 1.4, .095, 'sawtooth', 0, dst); tone(290, 110, 1.1, .05, 'triangle', .1, dst); break;
      case 'victory': for (let i = 0; i < 6; i++) tone(392 * pow(2, SCALE[i] / 12), 392 * pow(2, SCALE[i] / 12), 1.2, .03, 'triangle', i * .11, dst); break;
      case 'switch': tone(523, 784, .3, .03, 'sine', 0, dst); break;
    }
  }

  // ------------------------------------------------------------------ world setup
    const qSubSpk = el('qSubSpk'), qSubTxt = el('qSubTxt');
    const actorRad = (n) => ([1.15, 1.05, 1.25, 0.90][n.k] || 1.0) * n.sc;
    const SPK_COLORS = { Mother: '#ffd9b3', Father: '#b7f5e8', You: '#8ceeff', Chuchudu: '#ffc285', 'Axolotl Spirit': '#8ef7ff', 'Orca Matriarch': '#dceeff', 'Alpha Hammerhead': '#ff9d94', 'Bully Shark': '#ff9d94', 'Golden Spirit': '#ffe29a' };
    const pushUI = () => {
      window.GAME_UI?.set({
        act: ACTS[act].name, obj: qObj.dataset.text || '', count: qCount.dataset.text || '',
        frac: need > 0 ? min(1, count / need) : 0, prompt: promptText,
        speaker: subSpeaker, text: subUntil > 0 ? subText : '',
        thought: subThought, tag: subTag, gold: subGold,
      });
    };
    const readTime = (text, minSec) => max(minSec || 5.2, 3.4 + String(text || '').length * 0.055);
    const speak = (speaker, text, o = {}) => {
      subSpeaker = speaker || '';
      subText = text || '';
      subThought = !!o.thought;
      subTag = o.tag || (o.thought ? 'MEMORY' : '');
      subGold = !!o.gold;
      const dur = readTime(subText, o.sec);
      subUntil = gameTime + dur;
      if (qSubSpk && qSubTxt) {
        const hdr = subThought ? (subTag || subSpeaker || 'MEMORY') : subSpeaker;
        qSubSpk.textContent = hdr;
        qSubSpk.style.display = hdr ? '' : 'none';
        qSubSpk.style.color = subGold ? '#ffe39a' : (SPK_COLORS[subSpeaker] || '#9de8f7');
        qSubTxt.textContent = subText;
      } else {
        qSub.textContent = (speaker ? speaker + ': ' : '') + subText;
      }
      qSub.classList.toggle('thought', subThought);
      qSub.classList.toggle('gold', subGold);
      qSub.classList.add('on');
      const srcNpc = o.npc || (!speaker || speaker === 'You' ? null : NPCS.find((n) => n.on && n.name === speaker));
      const srcPos = o.pos || srcNpc || (speaker === 'You' ? player : null);
      if (o.snd) sfx(o.snd, srcPos);
      if (srcNpc) {
        srcNpc.lookUntil = gameTime + max(dur, 5);
        srcNpc.talkAnim = gameTime + min(4.2, dur * .8);
      }
      if (speaker === 'You' || o.replyFrom) {
        const tgt = o.replyFrom || srcNpc;
        if (tgt) { player.talkTarget = tgt; player.talkYaw = atan2(tgt.x - player.x, tgt.z - player.z); player.talkUntil = gameTime + 3.6; }
        if (speaker === 'You') player.talkAnim = gameTime + min(3.8, dur * .75);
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
    for (const n of NPCS) { n.on = false; n.ghost = 0; }
    for (const r of RINGS) r.on = false;
    for (const o of ORBS) o.on = false;
    target.on = false; hold = 0; count = 0; need = 0; stepTime = 0;
    player.talkTarget = null; player.talkUntil = 0; player.talkAnim = 0; player.talkBlend = 0;
    navPts = []; navIdx = 0;
    subUntil = 0; subText = ''; subSpeaker = ''; subThought = false; subTag = ''; subGold = false;
    qSub.classList.remove('on', 'thought', 'gold');
    promptOff(); qSwitch.style.display = 'none';
    pushUI();
  }
  function promptOn(text) { promptText = (mob || xrSession) ? text : 'F · ' + text; qPromptText.textContent = text; qPrompt.classList.add('on'); if (qAct2) { qAct2.textContent = text; qAct2.classList.add('on'); } pushUI(); }
  function promptOff() { if (!promptText && !qPrompt.classList.contains('on')) return; promptText = ''; qPrompt.classList.remove('on'); if (qAct2) qAct2.classList.remove('on'); pushUI(); }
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
        n.on = true; n.k = k; n.name = ''; n.x = x; n.y = y; n.z = z; n.vx = 0; n.vy = 0; n.vz = 0; n.sc = sc;
        n.ph = Math.random(); n.swimPh = Math.random(); n.seed = 0.5 + Math.random() * 5.0;
        n.yaw = 0; n.pitch = 0; n.bank = 0; n.animSpd = 1; n.effort = 0; n.spin = 0; n.spinDur = 1.1; n.lunge = 0; n.targetPlayer = false;
        n.r = n.g = n.b = 1; n.glow = 0; n.mode = 0; n.ax = x; n.ay = y; n.az = z; n.rad = 0; n.spd = 0;
        n.side = 0; n.dist = 0; n.height = 0; n.parent = -1; n.tx = x; n.ty = y; n.tz = z; n.wait = 0; n.hidden = false;
        n.skimSide = 1; n.lookUntil = 0; n.talkAnim = 0; n.talkBlend = 0; n.lastX = x; n.lastY = y; n.lastZ = z; n.stuckT = 0;
        n.waiting = false; n.atkPhase = ''; n.atkTarget = null; n.atkHit = false; n.atkT = 0; n.atkCb = null; n.knockT = 0; n.wps = null; n.wpIdx = 0;
        return n;
      }
      return null;
    }
    const npcIndex = (n) => NPCS.indexOf(n);

    // ------------------------------------------------------------------ act loading
    function spawnPlayer() {
      let sx = COVE[0], sy = COVE[1], sz = COVE[2], lx = 8, ly = 1.2, lz = -14;
      if (act === 1) {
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
      task('Swim & converse with Mother & Father in the cove', ''); progress(0, 2);
      player.kind = 0; player.sc = 1.05; player.tint = [1, 1, 1]; player.glow = 0; player.ghost = 0;
      for (const [nm, dx, dz, sc, ph] of [['Mother', -3.6, -4.5, 1.88, 0], ['Father', 3.8, -4.8, 1.95, 1.8]]) {
        const mx = COVE[0] + dx, mz = COVE[2] + dz, my = player.y + .7;
        const p = spawnNpc(0, mx, my, mz, sc);
        if (p) {
          p.name = nm; p.mode = 12; p.rad = 4.2; p.spd = .36; p.ax = COVE[0]; p.ay = player.y + .6; p.az = COVE[2] - 2;
          p.tx = p.x; p.ty = player.y - 1.3; p.tz = p.z - 1.5;
          p.ph = ph; p.lookUntil = 9; p.yaw = atan2(player.x - p.x, player.z - p.z);
        }
      }
      for (const [rx2, rz2] of [[COVE[0] - 2.2, COVE[2] - 5.2], [COVE[0] + 2.6, COVE[2] - 4.2]]) {
        ringAt(rx2, player.y + .3, rz2, 2.1, .35, .95, .92, .65, true);
      }
      const mom = NPCS.find((n) => n.on && n.name === 'Mother');
      const dad = NPCS.find((n) => n.on && n.name === 'Father');
      speak('Mother', 'Good morning, little wing. Swim through our bright cove rings with us.', { sec: 5.8, snd: 'warm', npc: mom });
      later(6200, () => { if (step === 'nestPlay') speak('You', 'I’m fast enough to see the pink reef beyond the ridge today, Papa!', { sec: 5.6, snd: 'ray', replyFrom: dad }); });
      later(12400, () => { if (step === 'nestPlay') speak('Father', 'Show us inside the sheltered cove first, brave fins—older sharks prowl past the ridge.', { sec: 6.4, snd: 'warm', npc: dad }); });
    }
    function startParentsSleep() {
      step = 'nestSleep'; stepTime = 0; target.on = false;
      for (const r of RINGS) if (r.on) { r.got = true; r.on = false; }
      noCount(); task('Wait while Mother & Father drift to sleep', '');
      let idx = 0;
      for (const n of NPCS) if (n.on && n.k === 0) {
        n.mode = 11;
        const sx = COVE[0] + (idx === 0 ? -3.4 : 3.4), sz = COVE[2] - 2.2;
        [n.tx, n.ty, n.tz] = clearWater(sx, player.y - 1.5, sz, 1.8, maxYFor(0, n.sc));
        n.lookUntil = gameTime + 3.0;
        idx++;
      }
      const dad = NPCS.find((n) => n.on && n.name === 'Father');
      speak('Father', 'Two quiet winks on the warm sand… promise you’ll stay inside our cove.', { sec: 5.2, snd: 'wake', npc: dad });
      later(5500, () => { if (step === 'nestSleep') speak('You', 'I’ll only peek at the blossom pink reef… and swim right back before they wake.', { sec: 5.2, snd: 'ray' }); });
    }
    function startExplore() {
      step = 'explore'; stepTime = 0; task('Swim past the cove ridge to explore the coral reefs', ''); progress(0, 4);
      setRegion('pinkReef'); mood('reef');
      for (const r of RINGS) r.on = false;
      // Verified reef-clear open-water route over the pink coral crest & golden shelf
      const tidePts = [
        [9, -35, 18],
        [22, -31, 40],
        [36, -22, 38],
        [55, -29, 14],
      ];
      for (let i = 0; i < tidePts.length; i++) {
        const p = tidePts[i];
        ringAt(p[0], p[1], p[2], 2.5, i < 2 ? 1.15 : .25, i < 2 ? .42 : .88, i < 2 ? .82 : 1.0, .85, true);
      }
      const chuPos = clearWater(12, -30, -62, 2.0, -5);
      const c = spawnNpc(1, chuPos[0], chuPos[1], chuPos[2], .58);
      if (c) { c.name = 'Chuchudu'; c.mode = 1; c.rad = 3.2; c.spd = .18; c.ax = c.x; c.ay = c.y; c.az = c.z; c.beacon = 1; }
      syncNavTarget();
      speak('', 'Wait—the reef outside glows bright pink and gold! Where are any monsters Mother warned about?', { thought: true, tag: 'IMAGINATION · BEYOND THE RIDGE', sec: 6.8, snd: 'ray' });
    }

    function startSharkTask() {
      step = 'toShark'; stepTime = 0; target.on = true;
      navPts = [[58, -28, -12], [50, -26, -44], [30, -24, -66]]; navIdx = 0;
      syncNavTarget();
      task('Follow the cries toward the emerald kelp forest', ''); noCount();
      setRegion('kelp'); mood('kelp');
      const chu = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
      sfx('task');
      speak('You', 'Who’s calling from those tall green kelp blades? They sound so small…', { sec: 5.5, snd: 'chuchudu', pos: chu });
    }
    function startPlay() {
      step = 'play'; stepTime = 0; navPts = []; promptOff(); progress(0, 3); task('Play with Chuchudu — race through three kelp rings', '');
      setRegion('kelp'); mood('playful');
      const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
      if (!c) return;
      c.mode = 8; c.rad = 4.2; c.spd = .82; c.ax = c.x; c.ay = c.y; c.az = c.z; c.spin = 1.1; c.spinDur = 1.1; c.lookUntil = gameTime + 6;
      for (let i = 0; i < 3; i++) {
        const a = i / 3 * TAU + .5;
        ringAt(c.x + cos(a) * 5.6, c.y + sin(i * 2.1) * .9 + .5, c.z + sin(a) * 5.6, 2.4, 1.1, .72, .22, .9, true);
      }
      syncNavTarget();
      speak('Chuchudu', 'Wait—a manta ray who isn’t scared of my hammerhead crest?! Race me through these rings!', { sec: 6.2, snd: 'chuchudu', npc: c, replyFrom: c });
      later(6600, () => { if (step === 'play') speak('You', 'Why would I be scared of someone so small? Come on, let’s race!', { sec: 5.4, snd: 'ray', replyFrom: c }); });
    }
    function startFollow() {
      step = 'follow'; stepTime = 0; target.on = true; navPts = [];
      const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
      if (!c) return;
      setRegion('violetDusk'); mood('tense');
      c.wps = [[-4, -31, -70], [-16, -32, -84], [-41, -32, -70], [-58, -32, -28]].map((p) => clearWater(p[0], p[1], p[2], 2.2, -5));
      c.wpIdx = 0; c.mode = 6; c.tx = c.wps[0][0]; c.ty = c.wps[0][1]; c.tz = c.wps[0][2]; c.spd = 6.2; c.wait = 0; c.bank = 0; c.pitch = 0;
      syncNavTarget();
      task('Follow Chuchudu deeper toward the dark canyon', '');
      speak('Chuchudu', 'Wait… before you go home, I have to show you something near the dark drop. Please follow me.', { sec: 6.4, snd: 'call', npc: c, replyFrom: c });
      later(7000, () => { if (step === 'follow') speak('You', 'The water is turning cold and violet-dark, Chuchudu… why are your fins trembling?', { sec: 6.2, snd: 'ray', replyFrom: c }); });
      later(13800, () => { if (step === 'follow') speak('Chuchudu', 'I’m sorry… I didn’t want to bring you here. Keep close to me—almost there.', { sec: 6.0, snd: 'chuchudu', npc: c }); });
    }

    function setupAbyss() {
      step = 'wake'; stepTime = 0; wakeBeat = 0; navPts = [];
      setRegion('openAbyss', true); mood('abyss');
      qFade.style.transitionDuration = '0.35s'; qFade.classList.remove('warm'); qFade.style.opacity = 0;
      blinkT = -1; eyeOpen = 1; fadeA = 0; fadeRed = 0; window.GAME_UI?.fade(0, 1, 0);
      task('Follow the Axolotl Spirit back toward your cove', ''); progress(0, 4); target.on = false;
      player.kind = 0; player.sc = 1.05; player.tint = [1, 1, 1]; player.glow = .06; player.ghost = 0;
      const homeGates = [
        [68, -23, -8],
        [55, -29, 14],
        [36, -22, 38],
        [9, -35, 18],
      ];
      for (let i = 0; i < homeGates.length; i++) {
        const p = homeGates[i], col = i === 0 ? [.15, .96, 1.15] : i < 3 ? [1.18, .48, .86] : [.35, 1.05, .92];
        ringAt(p[0], p[1], p[2], 2.7, col[0], col[1], col[2], 1.2, true);
      }
      const fx = sin(player.yaw), fz = -cos(player.yaw);
      const axo = spawnNpc(3, player.x + fx * 5.2, player.y + .4, player.z + fz * 5.2, 1.35);
      if (axo) {
        axo.name = 'Axolotl Spirit'; axo.mode = 13; axo.glow = .42; axo.r = .78; axo.g = .96; axo.b = 1.0;
        axo.yaw = atan2(player.x - axo.x, player.z - axo.z);
        axo.lookUntil = 14;
        const first = RINGS.find((r) => r.on);
        if (first) { axo.tx = first.x; axo.ty = first.y; axo.tz = first.z; }
        axo.spd = 6.2;
      }
      syncNavTarget();
      speak('Axolotl Spirit', 'Easy now… breathe slowly, little wing. The pain from the canyon is gone.', { sec: 6.2, snd: 'axo', npc: axo });
      later(6800, () => { if (step === 'wake') speak('You', 'Everything feels so light and quiet… who are you? Where did Chuchudu go?', { sec: 6.2, snd: 'ray', replyFrom: axo }); });
      later(13600, () => { if (step === 'wake') speak('Axolotl Spirit', 'I guide wandering souls through the deep currents. I can take you back to Mother and Father first.', { sec: 6.8, snd: 'axo', npc: axo }); });
      later(21000, () => { if (step === 'wake') speak('You', 'Mama and Papa?! Please—lead the way! They must be so worried about me!', { sec: 5.8, snd: 'ray', replyFrom: axo }); });
    }
    function startParentsCove() {
      step = 'parents'; stepTime = 0; promptOn('Call out to Mother & Father');
      blinkT = -1; eyeOpen = 1; fadeA = 0; qFade.style.opacity = 0; window.GAME_UI?.fade(0, 1, 0);
      setRegion('lagoon'); mood('grief');
      for (const r of RINGS) r.on = false;
      const mom = spawnNpc(0, COVE[0] - 4.2, COVE[1] + 1.0, COVE[2] - 2.0, 1.88);
      if (mom) { mom.name = 'Mother'; mom.mode = 12; mom.rad = 4.6; mom.spd = .24; mom.ax = COVE[0]; mom.ay = COVE[1] + 1; mom.az = COVE[2]; mom.ph = 0; }
      const dad = spawnNpc(0, COVE[0] + 4.4, COVE[1] + 0.8, COVE[2] - 1.5, 1.95);
      if (dad) { dad.name = 'Father'; dad.mode = 12; dad.rad = 4.6; dad.spd = .24; dad.ax = COVE[0]; dad.ay = COVE[1] + .8; dad.az = COVE[2]; dad.ph = 2.6; }
      const axo = NPCS.find((n) => n.on && n.k === 3);
      if (axo) { const ap = clearWater(COVE[0] + 6, COVE[1] + 1.5, COVE[2] + 4, 1.8, -5); axo.tx = ap[0]; axo.ty = ap[1]; axo.tz = ap[2]; axo.lookUntil = 16; }
      target.on = true; target.x = COVE[0]; target.y = COVE[1]; target.z = COVE[2]; target.r = .4; target.g = .95; target.b = 1;
      task('Swim to Mother & Father in the sheltered cove', ''); noCount();
      speak('Mother', 'We searched past every pink coral ridge… our little wing should have come home by now.', { sec: 6.6, snd: 'wake', npc: mom });
      later(7200, () => { if (step === 'parents') speak('Father', 'Stay strong wherever the tide carried you, little wing… please find your way back to us.', { sec: 6.4, snd: 'warm', npc: dad }); });
    }
    function realizeDeath() {
      if (step === 'realize') return;
      step = 'realize'; stepTime = 0; promptOff(); target.on = false;
      blinkT = -1; eyeOpen = 1; fadeA = 0; qFade.style.opacity = 0; window.GAME_UI?.fade(0, 1, 0);
      const mom = NPCS.find((n) => n.on && n.name === 'Mother');
      const dad = NPCS.find((n) => n.on && n.name === 'Father');
      const axo = NPCS.find((n) => n.on && n.k === 3);
      // ensure 3rd-person visibility of the spirit transformation on flat screens when appropriate
      if (!xrSession && view === 1) { view = 0; qView.textContent = '3rd Person'; camTargetDist = 6.8; camDist = 4.2; cam.ready = false; }
      task('Listen to Mother, Father & the Axolotl Spirit', '');
      speak('You', 'Mama! Papa! I’m right in front of your noses—why aren’t you looking at me?!', { sec: 5.4, snd: 'ray', replyFrom: mom });
      later(5800, () => {
        if (step !== 'realize') return;
        speak('Mother', 'Did a cold ripple just brush past my wing? No… the cove is completely empty.', { sec: 5.8, snd: 'shiver', npc: mom });
      });
      later(12200, () => {
        if (step !== 'realize') return;
        if (dad) speak('Father', 'Come, my love… the tide is fading. All we can do is wait for morning.', { sec: 5.4, snd: 'wake', npc: dad });
      });
      later(18000, () => {
        if (step !== 'realize') return;
        // Visible ghost manta transformation with expanding spirit ring
        player.ghost = 1; player.glow = .95;
        ringAt(player.x, player.y, player.z, 1.4, .55, .98, 1.25, 1.4, false, 8);
        ringAt(player.x, player.y, player.z, 0.9, .85, .96, 1.2, 1.2, false, 12);
        mood('mirror');
        speak('You', 'Wait… MY WINGS! They’re glowing—I can see right through my own body!', { sec: 6.0, snd: 'ghost' });
      });
      later(24600, () => {
        if (step !== 'realize') return;
        if (axo) { const fx = sin(player.yaw), fz = -cos(player.yaw); axo.tx = player.x + fx * 4.5; axo.ty = player.y + .4; axo.tz = player.z + fz * 4.5; }
        speak('Axolotl Spirit', 'Forgive me for letting you discover this gently. You didn’t survive the hammerheads in that dark trench.', { sec: 7.2, snd: 'axo', npc: axo, replyFrom: axo });
      });
      later(32400, () => {
        if (step !== 'realize') return;
        speak('You', 'I’m… gone? Then why did Chuchudu lead me there? Was he trying to hurt me—or was he trapped too?', { sec: 6.6, snd: 'ray', replyFrom: axo });
      });
      later(39600, () => { if (step === 'realize') startGrottoPath(); });
    }
    function startGrottoPath() {
      step = 'toGrotto'; stepTime = 0; player.ghost = 1; player.glow = .95;
      for (const n of NPCS) if (n.on && n.k === 0) n.on = false;
      setRegion('pinkReef'); mood('wonder');
      task('Follow the Axolotl Spirit to the Violet Memory Grotto', ''); progress(0, 5);
      const gPts = [
        [22, -31, 40],
        [48, -31, 34],
        [58, -28, -12],
        [19, -16, -77],
        [-16, -31, -84],
      ];
      for (let i = 0; i < gPts.length; i++) {
        const p = gPts[i], col = i < 2 ? [1.2, .45, .95] : [.65, .42, 1.35];
        ringAt(p[0], p[1], p[2], 2.7, col[0], col[1], col[2], 1.25, true);
      }
      const axo = NPCS.find((n) => n.on && n.k === 3);
      if (axo) { const f = RINGS.find((r) => r.on); if (f) { axo.tx = f.x; axo.ty = f.y; axo.tz = f.z; axo.spd = 6.8; } }
      syncNavTarget();
      speak('Axolotl Spirit', 'No heart in the deep is ever simple. Swim beside me into the violet grotto—let us see Chuchudu’s truth.', { sec: 7.2, snd: 'axo', npc: axo });
    }
    function startFlashback() {
      step = 'flashback'; stepTime = 0; promptOff(); target.on = true;
      for (const r of RINGS) r.on = false;
      setRegion('grotto'); mood('grief');
      const bp = clearWater(-41, -32, -70, 2.2, -5);
      const c = spawnNpc(1, bp[0], bp[1], bp[2], .58);
      if (c) { c.name = 'Chuchudu'; c.mode = 10; c.ax = c.x; c.ay = c.y; c.az = c.z; }
      const bullies = [];
      for (const [side, ph] of [[-1, 0], [1, 2.2]]) {
        const b = spawnNpc(1, bp[0] + side * 6.5, bp[1] + .6, bp[2] - 2.5, 1.65);
        if (b) { b.name = 'Bully Shark'; b.mode = c ? 7 : 1; b.parent = c ? npcIndex(c) : -1; b.rad = 6.2; b.spd = side * .52; b.ph = ph; b.r = .78; b.g = .80; b.b = .86; bullies.push(b); }
      }
      for (const n of NPCS) if (n.on && n.k === 3) { n.tx = bp[0] + 5; n.ty = bp[1] + 2; n.tz = bp[2] + 5; }
      syncNavTarget();
      task('Witness Chuchudu’s memory in the violet grotto', ''); noCount();
      speak('', 'Before you ever met, the canyon alphas battered tiny Chuchudu—forcing him to lure strangers into their trench.', { thought: true, tag: 'MEMORY · CHUCHUDU’S TRUTH', sec: 6.8, snd: 'shiver', pos: c });
      later(7400, () => { if (step === 'flashback') speak('Bully Shark', 'Bring us easy prey by high tide, runt—or you never swim out of this canyon alive!', { sec: 5.8, snd: 'shark', npc: bullies[0] }); });
      later(13800, () => { if (step === 'flashback') speak('Chuchudu', 'Please… she was the only one who wasn’t afraid of me. I never meant for her to die…', { sec: 6.4, snd: 'chuchudu', npc: c }); });
    }
    function startBully() {
      step = 'bully'; stepTime = 0; hold = 0;
      const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
      if (c) { c.mode = 1; c.rad = 2.0; c.spd = .2; c.ax = c.x; c.ay = c.y; c.az = c.z; }
      const axo = NPCS.find((n) => n.on && n.k === 3);
      syncNavTarget();
      task('Swim beside Chuchudu to comfort him before you fade', '0 / 3');
      need = 3; count = 0; qBar.style.width = '0%';
      speak('Axolotl Spirit', 'Look how heavily the guilt crushes him. You have one breath of warmth left—stay beside him before you fade.', { sec: 7.2, snd: 'axo', npc: axo });
    }
    function daijoubu() {
      state = 'cine'; promptOff(); target.on = false;
      const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
      const cx0 = c ? c.x : player.x, cy0 = c ? c.y : player.y, cz0 = c ? c.z : player.z;
      // Place player ghost manta gracefully beside Chuchudu so both are clearly framed in golden light
      if (c) {
        c.mode = 0; c.vx = c.vy = c.vz = 0; c.lookUntil = gameTime + 14;
        [player.x, player.y, player.z] = clearWater(c.x - 2.6, c.y + 0.55, c.z + 1.4, 1.4, -4);
        player.face = atan2(c.x - player.x, c.z - player.z);
        c.yaw = atan2(player.x - c.x, player.z - c.z);
      }
      cine = {
        t: 0, dur: 13.8, step: 0,
        camFn: (t) => {
          const ang = -0.35 + t * 0.14;
          const r = 7.4 - t * 0.08;
          const mx = c ? (c.x + player.x) * .5 : cx0, my = c ? (c.y + player.y) * .5 + .25 : cy0, mz = c ? (c.z + player.z) * .5 : cz0;
          cineCam.x = mx + sin(ang) * r; cineCam.y = min(-3.5, my + 1.35 + sin(t * .4) * .35); cineCam.z = mz + cos(ang) * r;
          cineCam.tx = mx; cineCam.ty = my; cineCam.tz = mz;
        },
        steps: [
          {
            t: 0, fn: () => {
              mood('dream');
              ringAt(player.x, player.y, player.z, 1.5, 1.0, .86, .42, 1.35, false, 6);
              speak('You', '“Daijoubu yo… it’s okay, Chuchudu. I forgive you. Go live freely for both of us.”', { thought: true, tag: 'GOLDEN FAREWELL', gold: true, sec: 6.4, snd: 'warm', npc: c });
            }
          },
          {
            t: 5.8, fn: () => {
              for (const n of NPCS) if (n.on && n.k === 1 && n.sc > 1) n.on = false;
              ringAt(player.x, player.y, player.z, 1.2, 1.0, .90, .55, 1.5, false, 10);
              sfx('ghost', player);
              speak('Chuchudu', 'Wait—your glowing wing just brushed mine… DON’T GO! I swear I’ll make this right and live for both of us!', { sec: 6.4, snd: 'chuchudu', npc: c });
            }
          },
          { t: 11.6, fn: () => { fadeTo(1, 1.8, true); } },
        ],
        end: () => { fadeTo(1, .3, true); later(550, () => { enterAct(2); fadeTo(0, 1.6); }); },
      };
    }

    function setupReckoning() {
      step = 'orcas'; stepTime = 0; target.on = true; task('Swim into Twilight Open Water to find the Orca pod', ''); noCount();
      setRegion('twilight', true); mood('grim');
      // Calibrated natural tint/glow so Chuchudu is crisp & detailed, never whitewashed
      player.kind = 1; player.sc = .62; player.tint = [1.06, 1.10, 1.16]; player.glow = 0.16; player.ghost = 0;
      navPts = [[-16, -28, -82], [12, -27, -62], [36, -24, -52]]; navIdx = 0;
      const podCenter = [52, -24, -42];
      for (const [idx, dx, dz, sc, ph] of [[0, 0, 0, 2.8, 0], [1, -13, 7, 2.7, 2], [2, 12, -8, 1.22, 4]]) {
        const o = spawnNpc(2, podCenter[0] + dx, podCenter[1], podCenter[2] + dz, sc);
        if (o) { o.name = idx === 0 ? 'Orca Matriarch' : 'Orca'; o.mode = 1; o.rad = 3.5; o.spd = .16; o.ax = o.x; o.ay = o.y; o.az = o.z; o.ph = ph; }
      }
      syncNavTarget();
      speak('Chuchudu', 'She forgave me even as she faded into golden light… I can still feel the weight of what I did.', { thought: true, tag: 'CHUCHUDU’S VOW', sec: 6.8, snd: 'chuchudu' });
      later(7400, () => { if (step === 'orcas') speak('Chuchudu', 'No more hiding. Only the great orca pod is strong enough to end those canyon hammerheads for good.', { sec: 6.6, snd: 'call' }); });
    }
    function orcasFollow() {
      step = 'lead'; stepTime = 0; target.on = true; promptOff();
      setRegion('trench');
      navPts = [[12, -27, -62], [-22, -29, -86], [-54, -30, -40]]; navIdx = 0;
      let idx = 0;
      let mat = null;
      for (const n of NPCS) if (n.on && n.k === 2) {
        if (!mat) mat = n;
        n.mode = 2; n.dist = n.sc > 2 ? 7.5 : 4.5; n.side = idx === 0 ? -9.5 : idx === 1 ? 9.5 : 0;
        n.height = idx === 2 ? -1.4 : -0.4; n.lookUntil = gameTime + 6;
        idx++;
      }
      syncNavTarget();
      task('Lead the orca pod back to the hammerhead canyon', '');
      mood('tense');
      speak('Orca Matriarch', 'So small, yet you stand for a lost manta’s honor. Lead us into that dark canyon, little shark.', { sec: 6.6, snd: 'orca', npc: mat, replyFrom: mat });
      later(7200, () => { if (step === 'lead') speak('Chuchudu', 'Right past the drop-off—their reign ends tonight! Nobody else will ever lose a friend down there!', { sec: 6.4, snd: 'orcaClick', pos: mat }); });
    }
    function setupFree() {
      step = 'free'; stepTime = 0; target.on = true; navPts = []; task('Swim free through the Nine Quiet Tides', ''); progress(0, 9);
      setRegion('openSea', true); mood('open');
      player.kind = 1; player.sc = .62; player.tint = [1.06, 1.10, 1.16]; player.glow = 0.16; player.ghost = 0;
      const seaPts = [
        [66, -18, -8], [58, -19, 6], [50, -21, -24], [44, -22, -48],
        [18, -24, -62], [-6, -26, -72], [-24, -27, -86], [-41, -27, -72], [-56, -27, -42],
      ];
      for (const p of seaPts) orbAt(p[0], p[1], p[2], .55, 1, .84, .46, 1.15, true, .5);
      syncNavTarget();
      speak('Chuchudu', 'The canyon is silent… and the open sea finally feels warm again. Let’s gather the nine quiet tides for her.', { sec: 7.0, snd: 'chuchudu' });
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
        c.mode = 10; [c.ax, c.ay, c.az] = clearWater(player.x + fx * 5.8 - rx * 2.8, player.y + .3, player.z + fz * 5.8 - rz * 2.8, 1.4, -4);
        c.x = c.ax; c.y = c.ay; c.z = c.az; c.tx = player.x + fx * 14; c.ty = player.y; c.tz = player.z + fz * 14;
        c.yaw = atan2(c.tx - c.x, c.tz - c.z);
      }
      const bullies = [];
      for (let i = 0; i < 3; i++) {
        const lat = (i - 1) * 7.8, distF = 20 + abs(i - 1) * 4.5;
        const [sx, sy, sz] = clearWater(player.x + fx * distF + rx * lat, player.y + (i === 1 ? 1.4 : .6), player.z + fz * distF + rz * lat, 1.8, -5);
        const b = spawnNpc(1, sx, sy, sz, i === 1 ? 2.05 : 1.78);
        if (b) {
          b.name = 'Alpha Hammerhead'; b.mode = 9; b.atkPhase = 'approach'; b.atkTarget = null; b.atkHit = false; b.atkCb = null;
          b.ax = sx; b.ay = sy; b.az = sz;
          b.tx = player.x + fx * 8.2 + rx * (i - 1) * 5.4; b.ty = player.y + .35; b.tz = player.z + fz * 8.2 + rz * (i - 1) * 5.4;
          b.spd = 5.4; b.animSpd = 1.1; b.effort = 0.45; b.skimSide = i === 0 ? -1 : 1;
          b.r = .84; b.g = .84; b.b = .88; b.glow = .08;
          const dx0 = b.tx - sx, dz0 = b.tz - sz, dl0 = hypot(dx0, dz0) || 1;
          b.vx = dx0 / dl0 * 4.8; b.vy = 0; b.vz = dz0 / dl0 * 4.8;
          b.yaw = atan2(dx0, dz0);
          bullies.push(b);
        }
      }
      const px0 = player.x, py0 = player.y, pz0 = player.z;
      cine = {
        t: 0, dur: 14.2, step: 0,
        camFn: (t) => {
          // Wide dramatic framing keeping the player manta, cowering Chuchudu, and charging hammerheads clearly visible
          const drift = sin(t * 0.35) * 1.4;
          cineCam.x = px0 - fx * 6.4 + rx * (2.6 + drift);
          cineCam.y = min(-3.5, py0 + 2.1);
          cineCam.z = pz0 - fz * 6.4 + rz * (2.6 + drift);
          const lead = t < 5.5 ? 9.5 : 4.0;
          cineCam.tx = px0 + fx * lead;
          cineCam.ty = min(-3.5, py0 + .2);
          cineCam.tz = pz0 + fz * lead;
        },
        steps: [
          {
            t: 0, fn: () => {
              mood('fear'); sfx('shiver', c);
              speak('Alpha Hammerhead', 'Well done, little runt… you led a fresh young manta straight into our canyon nest!', { sec: 5.4, snd: 'shark', npc: bullies[1] });
            }
          },
          {
            t: 4.8, fn: () => {
              speak('Chuchudu', 'NO—STOP!! I lied—please don’t touch her! SWIM AWAY!!', { sec: 4.4, snd: 'chuchudu', npc: c });
              // Sharks accelerate into visible flanking strike formation
              for (let i = 0; i < bullies.length; i++) {
                const b = bullies[i];
                b.atkPhase = i === 1 ? 'strike' : 'approach';
                b.targetPlayer = (i === 1);
                b.spd = i === 1 ? 15.5 : 10.5;
                b.tx = player.x + rx * (i === 1 ? 1.8 : (i - 1) * 5.8) - fx * (i === 1 ? 5.5 : -2);
                b.ty = player.y + (i === 1 ? .15 : .6);
                b.tz = player.z + rz * (i === 1 ? 1.8 : (i - 1) * 5.8) - fz * (i === 1 ? 5.5 : -2);
              }
              sfx('sharkAttack', bullies[1]);
            }
          },
          {
            t: 6.3, fn: () => {
              speak('You', 'CHUCHUDU?! WATCH OUT—!!', { sec: 3.6, snd: 'hit', pos: bullies[1] });
              shake = 1.0;
              if (typeof pulseXR === 'function') pulseXR(.95, 320);
              fadeTo(.48, .18, true);
              ringAt(player.x + fx * 1.2, player.y, player.z + fz * 1.2, .9, 1.3, .14, .14, 1.25, false, 11);
              for (let i = 0; i < bullies.length; i++) {
                const b = bullies[i]; b.targetPlayer = false; b.atkPhase = 'followthrough';
                const sideDir = i === 0 ? -1 : 1;
                b.tx = player.x - fx * 11 + rx * sideDir * (i === 1 ? 9.0 : 11.0);
                b.ty = min(-4.5, player.y + 1.4);
                b.tz = player.z - fz * 11 + rz * sideDir * (i === 1 ? 9.0 : 11.0);
                b.spd = 13.0;
              }
            }
          },
          {
            t: 7.8, fn: () => {
              fadeTo(.12, .55, true); sfx('sharkAttack', bullies[0]);
              if (bullies[0]) {
                const b = bullies[0];
                b.atkPhase = 'strike'; b.targetPlayer = true; b.skimSide = -1;
                b.tx = player.x - rx * 1.8 + fx * 6; b.ty = player.y + .1; b.tz = player.z - rz * 1.8 + fz * 6;
                b.spd = 16.5;
              }
            }
          },
          {
            t: 9.1, fn: () => {
              sfx('hit', bullies[0]); shake = 1.0;
              if (typeof pulseXR === 'function') pulseXR(1, 420);
              ringAt(player.x, player.y, player.z, 1.0, 1.35, .12, .12, 1.35, false, 13);
              if (bullies[0]) {
                bullies[0].targetPlayer = false; bullies[0].atkPhase = 'followthrough';
                bullies[0].tx = player.x + fx * 14 - rx * 8; bullies[0].tz = player.z + fz * 14 - rz * 8; bullies[0].spd = 14;
              }
              speak('', 'Cold darkness closes over your wings as the canyon falls silent…', { thought: true, tag: 'THE TRENCH', sec: 4.5, snd: 'shiver' });
              fadeTo(.65, .8, true);
            }
          },
          { t: 11.4, fn: () => { fadeTo(1, 2.2, true); } },
        ],
        end: () => { fadeTo(1, .3); later(550, () => { enterAct(1); }); },
      };
    }
    function massacre() {
      state = 'cine'; promptOff(); target.on = false; cueMass = true; navPts = [];
      const fx = sin(player.yaw), fz = -cos(player.yaw), rx = cos(player.yaw), rz = sin(player.yaw);
      const rawArena = clearWater(player.x + fx * 18, min(-12, player.y), player.z + fz * 18, 2.5, -10);
      const arena = [rawArena[0], min(-12, rawArena[1]), rawArena[2]];
      const sharks = [];
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * TAU;
        const b = spawnNpc(1, arena[0] + cos(a) * 8.2, arena[1] + (i % 2 ? .9 : -.6), arena[2] + sin(a) * 8.2, 1.85);
        if (b) {
          b.name = 'Alpha Hammerhead'; b.mode = 1; b.rad = 5.4; b.spd = .42; b.ax = arena[0]; b.ay = b.y; b.az = arena[2]; b.ph = i * .25;
          b.yaw = atan2(-sin(a), cos(a)); b.r = .84; b.g = .86; b.b = .90; sharks.push(b);
        }
      }
      const pod = [];
      for (const n of NPCS) if (n.on && n.k === 2) {
        n.mode = 9; const idx = pod.length; n.animSpd = 1.15; n.effort = 0.55; n.targetPlayer = false;
        n.atkPhase = 'approach'; n.atkTarget = null; n.atkHit = false; n.atkCb = null;
        [n.x, n.y, n.z] = clearWater(arena[0] + fx * 20 + rx * (idx - 1) * 11, arena[1] + 2.4, arena[2] + fz * 20 + rz * (idx - 1) * 11, 2.0, maxYFor(2, n.sc));
        [n.tx, n.ty, n.tz] = clearWater(arena[0] + fx * 6 + rx * (idx - 1) * 7.8, arena[1] + 1.2, arena[2] + fz * 6 + rz * (idx - 1) * 7.8, 2.0, maxYFor(2, n.sc));
        const dx0 = n.tx - n.x, dz0 = n.tz - n.z, dl0 = hypot(dx0, dz0) || 1;
        n.vx = dx0 / dl0 * 6.5; n.vy = 0; n.vz = dz0 / dl0 * 6.5; n.yaw = atan2(dx0, dz0);
        n.spd = 8.0;
        pod.push(n);
      }
      const smashShark = (oi, si, flash) => {
        const s = sharks[si], o = pod[oi % pod.length];
        if (s && s.on && o) {
          o.mode = 9; o.atkPhase = 'strike'; o.atkTarget = s; o.atkHit = false; o.atkT = 0;
          o.targetPlayer = false; o.skimSide = oi % 2 ? 1 : -1;
          o.spd = 22;
          o.atkCb = (orca, shark) => {
            const impactX = shark.x, impactY = shark.y, impactZ = shark.z;
            ringAt(impactX, impactY, impactZ, 1.0, 1.35, .28, .20, 1.35, false, 14);
            const vl = hypot(orca.vx, orca.vy, orca.vz) || 1;
            shark.mode = 14; shark.knockT = 0.65;
            shark.vx = (orca.vx / vl) * 15 + (oi % 2 ? 1 : -1) * 4.5;
            shark.vy = (orca.vy / vl) * 6 + 3.5;
            shark.vz = (orca.vz / vl) * 15;
            sfx('hit', shark); shake = .85;
            if (typeof pulseXR === 'function') pulseXR(.95, 250);
            if (flash) fadeTo(.36, .16, true);
            const hx = orca.vx / vl, hz = orca.vz / vl;
            const px = -hz * orca.skimSide, pz = hx * orca.skimSide;
            orca.atkPhase = 'followthrough'; orca.atkTarget = null; orca.spd = 12.5;
            [orca.tx, orca.ty, orca.tz] = clearWater(impactX + hx * 13 + px * 6.5, min(maxYFor(2, orca.sc), impactY + 2.2), impactZ + hz * 13 + pz * 6.5, 2.0, maxYFor(2, orca.sc));
          };
        }
      };
      const px0 = player.x, py0 = player.y, pz0 = player.z;
      cine = {
        t: 0, dur: 18.2, step: 0,
        camFn: (t) => {
          // Sweeping panoramic arena shot so player sees Chuchudu, the canyon sharks, and every Orca charge
          const sweep = sin(t * 0.24) * 4.5;
          cineCam.x = px0 - fx * 4.2 + rx * (3.2 + sweep);
          cineCam.y = min(-4.5, py0 + 2.4 + cos(t * 0.2) * .6);
          cineCam.z = pz0 - fz * 4.2 + rz * (3.2 + sweep);
          cineCam.tx = arena[0]; cineCam.ty = arena[1] + .5; cineCam.tz = arena[2];
        },
        steps: [
          { t: 0, fn: () => { mood('grim'); speak('Alpha Hammerhead', 'Look who swam back to the canyon—wait… what are those shadows behind you?!', { sec: 4.5, snd: 'shark', npc: sharks[0] }); } },
          { t: 3.6, fn: () => { speak('Orca Matriarch', 'For the gentle manta you hunted—this reef reclaims its peace!', { sec: 4.8, snd: 'orcaAttack', npc: pod[0] }); } },
          { t: 4.8, fn: () => { smashShark(0, 0, true); sfx('orca', pod[0]); } },
          { t: 6.4, fn: () => { fadeTo(0, .4); smashShark(1, 1, false); sfx('orcaAttack', pod[1]); } },
          { t: 8.1, fn: () => { smashShark(2, 2, true); sfx('orca', pod[2] || pod[0]); } },
          { t: 9.7, fn: () => { fadeTo(0, .45); smashShark(0, 3, false); } },
          {
            t: 11.4, fn: () => {
              fadeTo(0, .7);
              for (const s of sharks) if (s && s.on && s.mode !== 14) { s.mode = 14; s.knockT = 0.5; s.vx = fx * 12; s.vy = 2.8; s.vz = fz * 12; }
              const depart = [[-13, 3.2, -10], [0, 4.4, -18], [13, 3.5, -11]];
              for (let i = 0; i < pod.length; i++) {
                const o = pod[i], d = depart[i % depart.length];
                o.mode = 6; o.targetPlayer = false; o.atkTarget = null; o.atkPhase = '';
                [o.tx, o.ty, o.tz] = clearWater(arena[0] + rx * d[0] + fx * d[2], min(-6.5, arena[1] + d[1]), arena[2] + rz * d[0] + fz * d[2], 2.0, maxYFor(2, o.sc));
                o.spd = 8.5;
              }
              speak('Orca Matriarch', 'The canyon is quiet again. Swim onward with a light heart, little shark—we will guard the deeps.', { sec: 6.2, snd: 'orca', npc: pod[0] });
              mood('grief');
            }
          },
          { t: 15.6, fn: () => { speak('Chuchudu', 'Thank you… I kept half my promise. Now I’ll swim free into the sunlit sea for you.', { thought: true, tag: 'REDEMPTION · QUIET TIDES', sec: 5.5, snd: 'chuchudu' }); fadeTo(1, 2.2); } },
        ],
        end: () => { fadeTo(1, .3); later(550, () => { enterAct(3); setFade(0, 1.8); }); },
      };
    }
    function dreamVisit() {
      state = 'cine'; promptOff(); target.on = false; navPts = [];
      setRegion('openSea'); mood('dream');
      const [mx, my, mz] = clearWater(player.x, min(-8, player.y + 1.2), player.z, 2.2, -6);
      player.x = mx; player.y = my; player.z = mz;
      player.vx = player.vy = player.vz = 0;
      const fx = sin(player.yaw), fz = -cos(player.yaw), rx = cos(player.yaw), rz = sin(player.yaw);
      // Summon the little manta's glowing golden spirit gliding down beside Chuchudu
      const spPos = clearWater(mx + fx * 4.5 + rx * 2.2, my + 2.6, mz + fz * 4.5 + rz * 2.2, 1.6, -4.5);
      const spirit = spawnNpc(0, spPos[0], spPos[1], spPos[2], 1.12);
      if (spirit) {
        spirit.name = 'Golden Spirit'; spirit.ghost = 1;
        spirit.r = 1.0; spirit.g = .84; spirit.b = .44; spirit.glow = 1.25;
        spirit.mode = 1; spirit.ax = mx; spirit.ay = my + 1.0; spirit.az = mz;
        spirit.rad = 3.8; spirit.spd = .34; spirit.ph = 0;
        spirit.lookUntil = gameTime + 20;
      }
      player.face = atan2(spPos[0] - mx, spPos[2] - mz);
      ringAt(mx, my + .4, mz, 1.8, 1.0, .86, .42, 1.35, false, 7);
      cine = {
        t: 0, dur: 19.0, step: 0,
        camFn: (t) => {
          const ang = player.yaw + 0.55 + t * 0.12;
          const r = 8.4;
          const tx = spirit ? (mx + spirit.x) * .5 : mx;
          const ty = spirit ? (my + spirit.y) * .5 + .2 : my + .4;
          const tz = spirit ? (mz + spirit.z) * .5 : mz;
          cineCam.x = tx + sin(ang) * r;
          cineCam.y = min(-3.5, ty + 1.45 + sin(t * 0.35) * .45);
          cineCam.z = tz + cos(ang) * r;
          cineCam.tx = tx; cineCam.ty = ty; cineCam.tz = tz;
        },
        steps: [
          {
            t: 0, fn: () => {
              sfx('warm', spirit);
              speak('', 'As the ninth quiet tide dissolves into gold, a familiar silhouette glides down through the sunbeams…', { thought: true, tag: 'THE FINAL TIDE · DREAM VISIT', gold: true, sec: 6.2, snd: 'ghost', npc: spirit });
            }
          },
          {
            t: 6.4, fn: () => {
              ringAt(mx, my + .6, mz, 1.4, 1.0, .88, .48, 1.4, false, 8);
              speak('Chuchudu', 'Is it really you?! I kept my promise—the canyon is safe, and the ocean is bright again.', { sec: 6.2, snd: 'chuchudu', npc: spirit });
            }
          },
          {
            t: 12.6, fn: () => {
              speak('Golden Spirit', '“Daijoubu yo, Chuchudu. You carried no fault—swim free in the light for both of us.”', { thought: true, tag: 'GOLDEN DREAM · PEACE', gold: true, sec: 6.4, snd: 'victory', npc: spirit });
            }
          },
        ],
        end: () => { finish(); },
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
            if (!on || paused || mob || window.__xrActive) return;
            if (!document.pointerLockElement) pause();
          });

          // mobile vertical swim & contextual interact buttons (main movement uses shared vanishing right-side joystick in main.js)
          for (const [b, k] of [[qUp, 'u'], [qDown, 'd']]) {
            if (!b) continue;
            b.addEventListener('pointerdown', (e) => { IN[k] = 1; b.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation(); });
            const off = () => { IN[k] = 0; };
            b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
          }
          if (qAct2) qAct2.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); interact(); });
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

          // Scroll wheel camera distance on desktop only (mobile zoom intentionally disabled)
          function setZoom(z) {
            camTargetDist = clamp(z, 0, 14);
            if (camTargetDist < 1.25 && view === 0) {
              view = 1; qView.textContent = '1st Person'; cam.ready = false;
            } else if (camTargetDist >= 1.25 && view === 1) {
              view = 0; qView.textContent = '3rd Person'; camDist = 1.4; cam.ready = true;
              cam.x = F[CX]; cam.y = F[CY]; cam.z = F[CZ];
            }
          }
          addEventListener('wheel', (e) => {
            if (mob || !on || paused || state !== 'play') return;
            e.preventDefault();
            const stepD = Math.sign(e.deltaY) * 1.1;
            if (view === 1 && stepD > 0) setZoom(2.6);
            else setZoom(camTargetDist + stepD);
          }, { passive: false });

          // ------------------------------------------------------------------ input actions
          function toggleView() {
            view = view ? 0 : 1;
            qView.textContent = view ? '1st Person' : '3rd Person';
            if (view === 0) { camTargetDist = max(camTargetDist, 6.8); camDist = 1.6; cam.ready = false; }
            else { camTargetDist = 0; cam.ready = false; }
          }
          function interact() {
            if (!on || paused || state !== 'play') return;
            if (step === 'nestPlay') {
              const p = NPCS.find((n) => n.on && n.k === 0 && dist3(player.x, player.y, player.z, n.x, n.y, n.z) < 14);
              if (p) {
                speak('You', 'Can we swim past the pink coral ridge today, Mama?', { sec: 3.2, snd: 'ray', replyFrom: p });
                later(1500, () => { if (step === 'nestPlay') speak(p.name || 'Mother', 'Stay inside our sheltered water, little wing—show us those rings first!', { sec: 4, snd: 'warm', npc: p }); });
              }
              return;
            }
            if (step === 'toShark') {
              const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
              if (c && dist3(player.x, player.y, player.z, c.x, c.y, c.z) < 12) {
                speak('You', 'Hi little shark! Why are you hiding behind the emerald kelp?', { sec: 2.8, snd: 'ray', replyFrom: c, npc: c });
                startPlay();
              }
              return;
            }
            if (step === 'play' || step === 'follow' || step === 'bully') {
              const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
              if (c && dist3(player.x, player.y, player.z, c.x, c.y, c.z) < 14) {
                speak('Chuchudu', step === 'bully' ? 'Don’t get too close to the big sharks—they’re circling!' : 'Stay with me, friend!', { sec: 3.5, snd: 'chuchudu', npc: c, replyFrom: c });
              }
              return;
            }
            if (step === 'wake' || step === 'toGrotto') {
              const axo = NPCS.find((n) => n.on && n.k === 3);
              if (axo && dist3(player.x, player.y, player.z, axo.x, axo.y, axo.z) < 24) {
                speak('Axolotl Spirit', step === 'wake' ? 'Follow my cyan lantern through the rosy current—I’ll guide you home to them.' : 'Stay beside me into the violet grotto—his memory waits just ahead.', { sec: 4.5, snd: 'axo', npc: axo, replyFrom: axo });
              }
              return;
            }
            if (step === 'parents') {
              realizeDeath();
              return;
            }
            if (step === 'realize') {
              if (stepTime > 4.0) startGrottoPath();
              return;
            }
            if (step === 'flashback') {
              if (stepTime > 1.2) startBully();
              return;
            }
            if (step === 'orcas') {
              const o = NPCS.find((n) => n.on && n.k === 2 && dist3(player.x, player.y, player.z, n.x, n.y, n.z) < 22);
              if (o) {
                speak('Chuchudu', 'Great Orcas! The canyon hammerheads took a gentle ray—please stop them with me!', { sec: 3.2, snd: 'orcaClick', npc: o, replyFrom: o });
                later(1200, () => { if (step === 'orcas') orcasFollow(); });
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
          function resumeXR() {
            if (!on) return;
            paused = false; body.classList.remove('qp');
            if (document.pointerLockElement) document.exitPointerLock?.();
          }
          function resumeXR() {
            if (!on) return;
            paused = false; body.classList.remove('qp');
            if (document.pointerLockElement) document.exitPointerLock?.();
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
            const tj = window.TOUCH_IN || { jx: 0, jy: 0, boost: 0 };
            const mf = IN.f - IN.b - IN.jy - tj.jy, ms = IN.r - IN.l + IN.jx + tj.jx, mu = IN.u - IN.d;
            const cp = cos(player.pitch), yaw = player.yaw;
            const fx = cp * sin(yaw), fy = sin(player.pitch), fz = -cp * cos(yaw), rx = cos(yaw), rz = sin(yaw);
            let dx = fx * mf + rx * ms, dy = fy * mf + mu, dz = fz * mf + rz * ms;
            const l = hypot(dx, dy, dz); if (l > 1) { dx /= l; dy /= l; dz /= l; }
            const speed = (IN.boost || tj.boost) ? 17 : 8.2, k = 1 - exp(-dt * 4.6);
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
            let targetFace = v > 0.8 ? atan2(player.vx, player.vz) : atan2(sin(yaw), -cos(yaw));
            if (gameTime < player.talkUntil && v < 1.2) {
              if (player.talkTarget && player.talkTarget.on) {
                player.talkYaw = atan2(player.talkTarget.x - player.x, player.talkTarget.z - player.z);
              }
              targetFace = player.talkYaw;
            }
            let da = targetFace - player.face; while (da > PI) da -= TAU; while (da < -PI) da += TAU;
            player.face += da * min(1, dt * 5.5);
            const talkOn = player.talkAnim > gameTime && v < 2.0 ? 1 : 0;
            player.talkBlend += (talkOn - player.talkBlend) * min(1, dt * 4.5);
            const vxTurn = (player.vx * cos(yaw) + player.vz * sin(yaw)) / 10;
            player.bank += (clamp(-vxTurn * .35, -.4, .4) - player.bank) * min(1, dt * 5);
            const pFreq = player.kind === 0 ? 1.25 : 3.6;
            const pRate = .72 + clamp(v / 10, 0, 1.35) + player.talkBlend * .14;
            player.phase = (player.phase + dt * pFreq * pRate / TAU) % 1000;
            player.effort += (clamp(v / 13, 0, 1.0) - player.effort) * min(1, dt * 5);
          }
          function updateCamera(dt) {
            let cx, cy, cz, tx, ty, tz;
            if (state === 'cine') {
              if (cine && cine.camFn) cine.camFn(cine.t, dt);
              cx = cineCam.x; cy = cineCam.y; cz = cineCam.z; tx = cineCam.tx; ty = cineCam.ty; tz = cineCam.tz;
              const s = shake * .36;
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
            if (state !== 'play' || step === 'nestPlay' || step === 'nestSleep' || step === 'realize') { target.on = false; return; }
            while (navPts.length && navIdx < navPts.length) {
              const wp = navPts[navIdx];
              if (dist3(player.x, player.y, player.z, wp[0], wp[1], wp[2]) < 16) {
                navIdx++;
                if (step === 'toShark' && navIdx >= 1 && regionName !== 'kelp') { setRegion('kelp'); mood('kelp'); }
                if (step === 'lead' && navIdx >= 1 && regionName !== 'trench') { setRegion('trench'); mood('trench'); }
              } else break;
            }
            if (step === 'explore' || step === 'play' || step === 'wake' || step === 'toGrotto') {
              const r = RINGS.find((q) => q.on && !q.got);
              if (r) {
                target.on = true; target.x = r.x; target.y = r.y; target.z = r.z;
                target.r = step === 'play' ? 1 : (step === 'toGrotto' ? .95 : .25);
                target.g = step === 'play' ? .72 : (step === 'toGrotto' ? .48 : .95);
                target.b = step === 'play' ? .24 : 1;
              } else target.on = false;
            } else if (step === 'parents') {
              target.on = true; target.x = COVE[0]; target.y = COVE[1]; target.z = COVE[2];
              target.r = .45; target.g = .95; target.b = 1;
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
            // Keep active creatures separated and rock-/surface-safe, without repelling active cinematic strikes
            for (let i = 0; i < NPCS.length; i++) {
              const a = NPCS[i]; if (!a.on || a.hidden || a.mode === 14) continue;
              const ra = actorRad(a);
              for (let j = i + 1; j < NPCS.length; j++) {
                const b = NPCS[j]; if (!b.on || b.hidden || b.mode === 14) continue;
                if ((a.mode === 9 && a.atkTarget === b) || (b.mode === 9 && b.atkTarget === a)) continue;
                const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
                const d = hypot(dx, dy, dz) || .01;
                const minD = ra + actorRad(b) + 1.1;
                if (d < minD) {
                  const push = (minD - d) * .5;
                  a.x -= dx / d * push; a.y -= dy / d * push * .5; a.z -= dz / d * push;
                  b.x += dx / d * push; b.y += dy / d * push * .5; b.z += dz / d * push;
                }
              }
              if (!(a.mode === 9 && state === 'cine')) {
                const rp = player.sc * 1.15;
                const dx = a.x - player.x, dy = a.y - player.y, dz = a.z - player.z;
                const d = hypot(dx, dy, dz) || .01;
                const minP = ra + rp + .75;
                if (d < minP) {
                  const push = minP - d;
                  a.x += dx / d * push; a.y += dy / d * push * .4; a.z += dz / d * push;
                }
              }
              [a.x, a.y, a.z] = clearWater(a.x, a.y, a.z, a.k === 2 ? 2.0 : 1.45, maxYFor(a.k, a.sc));
            }
          }
          const BASE_FREQ = [1.25, 3.6, 2.2, 3.0];
          function smoothOrient(n, dx, dy, dz, yawRate, pitchRate, bankScale, dt) {
            const hl = hypot(dx, dz);
            if (hl < .04 && abs(dy) < .04) return;
            const tYaw = atan2(dx, dz);
            let da = tYaw - n.yaw; while (da > PI) da -= TAU; while (da < -PI) da += TAU;
            n.yaw += da * min(1, dt * yawRate);
            const tPitch = clamp(atan2(dy, max(.7, hl)) * .8, -.55, .55);
            n.pitch += (tPitch - n.pitch) * min(1, dt * pitchRate);
            const tBank = clamp(-da * bankScale, -.42, .42);
            n.bank += (tBank - n.bank) * min(1, dt * 4.5);
          }
          function turnToward(n, tx, ty, tz, rate, dt) {
            const dx = tx - n.x, dy = ty - n.y, dz = tz - n.z;
            const tYaw = atan2(dx, dz), tPitch = atan2(dy, max(1.2, hypot(dx, dz)));
            let da = tYaw - n.yaw; while (da > PI) da -= TAU; while (da < -PI) da += TAU;
            n.yaw += da * min(1, dt * rate);
            n.pitch += (clamp(tPitch, -.42, .42) - n.pitch) * min(1, dt * rate);
          }
          function steerMove(n, tx, ty, tz, spd, dt) {
            const dx = tx - n.x, dy = ty - n.y, dz = tz - n.z, l = hypot(dx, dy, dz);
            if (l < .05) return false;
            let ux = dx / l, uy = dy / l, uz = dz / l;
            // Proactive reef obstacle avoidance so guiding characters smoothly curve around/over rocky ridges
            const ahead4 = rockDist(n.x + ux * 4.6, n.y + uy * 4.6, n.z + uz * 4.6);
            const ahead2 = rockDist(n.x + ux * 2.1, n.y + uy * 2.1, n.z + uz * 2.1);
            if (ahead4 > -.74 || ahead2 > -.68) {
              const hl = hypot(ux, uz) || 1, lx = -uz / hl, lz = ux / hl;
              const topLim = maxYFor(n.k, n.sc);
              const cands = [
                [ux * .45, .88, uz * .45],
                [ux * .55 + lx * .8, .25, uz * .55 + lz * .8],
                [ux * .55 - lx * .8, .25, uz * .55 - lz * .8],
                [ux * .55 + lx * .7, .65, uz * .55 + lz * .7],
                [ux * .55 - lx * .7, .65, uz * .55 - lz * .7],
                [lx, .25, lz],
                [-lx, .25, -lz],
              ];
              let bestScore = 9, bx = ux, by = uy, bz = uz;
              for (const [cx, cy, cz] of cands) {
                const cl = hypot(cx, cy, cz) || 1, nx = cx / cl, ny = cy / cl, nz = cz / cl;
                if (n.y + ny * 3 > topLim) continue;
                const dA = rockDist(n.x + nx * 3.5, n.y + ny * 3.5, n.z + nz * 3.5);
                const dB = rockDist(n.x + nx * 6.0, n.y + ny * 6.0, n.z + nz * 6.0);
                const align = nx * ux + ny * uy + nz * uz;
                const score = max(dA, dB) - align * .14;
                if (score < bestScore) { bestScore = score; bx = nx; by = ny; bz = nz; }
              }
              ux = bx; uy = by; uz = bz;
            }
            // Smooth steering velocity so obstacle avoidance never snaps heading frame-to-frame
            const curSpd = min(l * 2.5, spd);
            const blend = 1 - exp(-dt * (n.k === 2 ? 3.2 : 4.8));
            if (hypot(n.vx, n.vy, n.vz) < .05) { n.vx = ux * curSpd; n.vy = uy * curSpd; n.vz = uz * curSpd; }
            else {
              n.vx += (ux * curSpd - n.vx) * blend;
              n.vy += (uy * curSpd - n.vy) * blend;
              n.vz += (uz * curSpd - n.vz) * blend;
            }
            const px = n.x, py = n.y, pz = n.z;
            n.x += n.vx * dt; n.y = min(maxYFor(n.k, n.sc), n.y + n.vy * dt); n.z += n.vz * dt;
            const moved = dist3(n.x, n.y, n.z, n.lastX, n.lastY, n.lastZ);
            if (moved < curSpd * dt * .25 && spd > 1) {
              n.stuckT += dt;
              if (n.stuckT > .35) {
                [n.x, n.y, n.z] = clearWater(n.x, min(maxYFor(n.k, n.sc), n.y + 2.4), n.z, 2.4, maxYFor(n.k, n.sc));
                n.stuckT = 0;
              }
            } else {
              n.stuckT = max(0, n.stuckT - dt * 2);
            }
            n.lastX = px; n.lastY = py; n.lastZ = pz;
            smoothOrient(n, n.vx, n.vy, n.vz, n.k === 2 ? 3.6 : 5.2, 4.2, n.k === 2 ? .32 : .45, dt);
            return true;
          }
          function updateNpcs(dt) {
            const pfX = sin(player.face), pfZ = cos(player.face);
            const prX = pfZ, prZ = -pfX;
            const yaw = player.yaw, fx = sin(yaw), fz = -cos(yaw);
            for (let i = 0; i < NPCS.length; i++) {
              const n = NPCS[i]; if (!n.on) continue;
              if (n.spin > 0) n.spin = max(0, n.spin - dt);
              let targetRate = .88, targetEffort = .18;
              if (n.mode === 0) {
                n.y = min(maxYFor(n.k, n.sc), n.ay + sin(gameTime * 1.2 + n.seed * 2) * .28);
                n.bank += (0 - n.bank) * min(1, dt * 4);
                targetRate = .72; targetEffort = .1;
              } else if (n.mode === 1) {
                const dP = dist3(player.x, player.y, player.z, n.x, n.y, n.z);
                if ((step === 'toShark' && n.k === 1 && n.sc < 1 && dP < 20) || (n.lookUntil > gameTime && dP < 24)) {
                  turnToward(n, player.x, player.y, player.z, 4.0, dt);
                  const hoverY = min(maxYFor(n.k, n.sc), n.ay + sin(gameTime * 1.6 + n.seed * 3) * .24);
                  n.y += (hoverY - n.y) * min(1, dt * 3);
                  n.bank += (sin(gameTime * 1.3 + n.seed * 2) * .05 - n.bank) * min(1, dt * 4);
                  targetRate = .76; targetEffort = .12;
                } else {
                  const a = gameTime * n.spd + n.ph * TAU;
                  const gx = n.ax + cos(a) * n.rad, gz = n.az + sin(a) * n.rad;
                  const gy = min(maxYFor(n.k, n.sc), n.ay + sin(gameTime * 1.2 + n.seed * 3) * .42);
                  const sgn = Math.sign(n.spd || 1);
                  const tvx = -sin(a) * abs(n.spd) * n.rad * sgn;
                  const tvz = cos(a) * abs(n.spd) * n.rad * sgn;
                  const tvy = cos(gameTime * 1.2 + n.seed * 3) * .42 * 1.2;
                  const dx = gx - n.x, dy = gy - n.y, dz = gz - n.z, dl = hypot(dx, dy, dz);
                  if (dl > 1.2) {
                    const sp = min(max(3.5, abs(n.spd) * n.rad * 1.4), dl * 2.2) * dt;
                    n.x += dx / dl * sp; n.y += dy / dl * sp; n.z += dz / dl * sp;
                    smoothOrient(n, dx, dy, dz, n.k === 2 ? 3.2 : 4.6, 3.6, .36, dt);
                  } else {
                    const p = clearWater(gx, gy, gz, n.k === 2 ? 2.0 : 1.45, maxYFor(n.k, n.sc));
                    n.x += (p[0] - n.x) * min(1, dt * 6); n.y += (p[1] - n.y) * min(1, dt * 6); n.z += (p[2] - n.z) * min(1, dt * 6);
                    smoothOrient(n, tvx, tvy, tvz, n.k === 2 ? 3.4 : 4.8, 3.6, .28, dt);
                    const orbitBank = -.15 * sgn;
                    n.bank += (orbitBank - n.bank) * min(1, dt * 3.5);
                  }
                  const oSpd = abs(n.spd) * n.rad;
                  targetRate = .78 + clamp(oSpd / 6, 0, .55);
                  targetEffort = clamp(oSpd / 8, .12, .55);
                }
              } else if (n.mode === 2) {
                // Formation follow (Orcas following Chuchudu): anchored to player swim heading, weighty smooth turning
                const tx = player.x - pfX * n.dist + prX * n.side;
                const tz = player.z - pfZ * n.dist + prZ * n.side;
                const ty = min(maxYFor(n.k, n.sc), player.y + n.height);
                const dx = tx - n.x, dy = ty - n.y, dz = tz - n.z, l = hypot(dx, dy, dz);
                const maxSpd = max(9.5, player.move * 1.12);
                const desiredSpd = l > .8 ? min(maxSpd, l * 1.65) : 0;
                const blend = 1 - exp(-dt * 3.0);
                const dvx = l > .2 ? dx / l * desiredSpd : 0;
                const dvy = l > .2 ? dy / l * desiredSpd : 0;
                const dvz = l > .2 ? dz / l * desiredSpd : 0;
                n.vx += (dvx - n.vx) * blend; n.vy += (dvy - n.vy) * blend; n.vz += (dvz - n.vz) * blend;
                n.x += n.vx * dt; n.y = min(maxYFor(n.k, n.sc), n.y + n.vy * dt); n.z += n.vz * dt;
                const curV = hypot(n.vx, n.vy, n.vz);
                if (n.lookUntil > gameTime && curV < 1.8) {
                  turnToward(n, player.x, player.y, player.z, 3.0, dt);
                  n.bank += (0 - n.bank) * min(1, dt * 3.5);
                } else if (curV > .45) {
                  smoothOrient(n, n.vx, n.vy, n.vz, 3.2, 3.0, .30, dt);
                } else {
                  smoothOrient(n, pfX, 0, pfZ, 2.4, 2.8, .18, dt);
                  n.bank += (0 - n.bank) * min(1, dt * 3.5);
                }
                targetRate = .68 + clamp(curV / 8.5, 0, 1.05);
                targetEffort = clamp(curV / 11, .1, .85);
              } else if (n.mode === 4) {
                const a = gameTime * n.spd + n.ph * TAU;
                const gx = player.x + cos(a) * n.rad, gz = player.z + sin(a) * n.rad;
                const gy = min(maxYFor(n.k, n.sc), player.y + n.height + sin(gameTime * 1.1 + n.seed * 3) * .45);
                n.x += (gx - n.x) * min(1, dt * 5); n.y += (gy - n.y) * min(1, dt * 5); n.z += (gz - n.z) * min(1, dt * 5);
                turnToward(n, player.x, player.y, player.z, 4.0, dt);
                n.bank += (0 - n.bank) * min(1, dt * 4);
              } else if (n.mode === 6) {
                if (n.wps && n.wps.length && n.wpIdx < n.wps.length) {
                  if (dist3(n.x, n.y, n.z, n.tx, n.ty, n.tz) < 4.5 && n.wpIdx < n.wps.length - 1) {
                    n.wpIdx++;
                    const w = n.wps[n.wpIdx]; n.tx = w[0]; n.ty = w[1]; n.tz = w[2];
                    if (step === 'follow' && n.wpIdx >= 2 && regionName !== 'trench') { setRegion('trench'); mood('trench'); }
                  }
                }
                const l = dist3(n.x, n.y, n.z, n.tx, n.ty, n.tz);
                const far = dist3(player.x, player.y, player.z, n.x, n.y, n.z) < (n.k === 1 ? 26 : 60);
                if (l > 2.0 && (state === 'cine' || far) && n.spd > 0.1) {
                  steerMove(n, n.tx, n.ty, n.tz, n.spd, dt);
                  const curV = hypot(n.vx, n.vy, n.vz);
                  targetRate = .82 + clamp(curV / 7, 0, .85);
                  targetEffort = clamp(curV / 9, .18, .72);
                } else {
                  n.vx *= max(0, 1 - dt * 4); n.vy *= max(0, 1 - dt * 4); n.vz *= max(0, 1 - dt * 4);
                  turnToward(n, player.x, player.y, player.z, 3.8, dt);
                  n.bank += (0 - n.bank) * min(1, dt * 4);
                  targetRate = .74; targetEffort = .12;
                }
              } else if (n.mode === 7 && n.parent >= 0) {
                // Bully sharks circling Chuchudu: corrected forward tangent + natural inward bank
                const p = NPCS[n.parent]; const a = gameTime * n.spd + n.ph * TAU;
                const sgn = Math.sign(n.spd || 1);
                const gx = p.x + cos(a) * n.rad, gz = p.z + sin(a) * n.rad;
                const gy = min(maxYFor(n.k, n.sc), p.y + sin(gameTime * 1.4 + n.seed * 3) * .7);
                n.x += (gx - n.x) * min(1, dt * 5); n.y += (gy - n.y) * min(1, dt * 5); n.z += (gz - n.z) * min(1, dt * 5);
                const tvx = -sin(a) * sgn, tvz = cos(a) * sgn, tvy = cos(gameTime * 1.4 + n.seed * 3) * .3;
                smoothOrient(n, tvx, tvy, tvz, 5.0, 3.5, .25, dt);
                n.bank += (-.20 * sgn - n.bank) * min(1, dt * 4);
                targetRate = 1.08 + abs(n.spd) * .3; targetEffort = .42;
              } else if (n.mode === 8) {
                // Chuchudu playful romp: smooth velocity curves + zero-snap celebratory 360° barrel roll
                const cx = (n.ax + player.x) * .5, cz = (n.az + player.z) * .5, cy = (n.ay + player.y) * .5;
                const a = gameTime * 1.1 + n.ph * TAU, r = 4.0 + sin(gameTime * 1.5) * .9;
                const nx2 = cx + cos(a) * r, nz2 = cz + sin(a) * r;
                const ny2 = safeY(nx2, cy + sin(gameTime * 1.9) * .85 + .45, nz2, maxYFor(n.k, n.sc));
                const dx = nx2 - n.x, dy = ny2 - n.y, dz = nz2 - n.z, l = hypot(dx, dy, dz) || 1;
                const desSpd = min(6.8, l * 2.6);
                const blend = 1 - exp(-dt * 4.5);
                n.vx += (dx / l * desSpd - n.vx) * blend;
                n.vy += (dy / l * desSpd - n.vy) * blend;
                n.vz += (dz / l * desSpd - n.vz) * blend;
                n.x += n.vx * dt; n.y = min(maxYFor(n.k, n.sc), n.y + n.vy * dt); n.z += n.vz * dt;
                if (n.lookUntil > gameTime && l < 2.0 && n.spin <= 0) {
                  turnToward(n, player.x, player.y, player.z, 4.2, dt);
                  n.bank += (0 - n.bank) * min(1, dt * 4);
                } else {
                  smoothOrient(n, n.vx, n.vy, n.vz, 5.8, 4.2, .52, dt);
                }
                targetRate = 1.25 + (n.spin > 0 ? .55 : 0);
                targetEffort = .48 + (n.spin > 0 ? .52 : 0);
              } else if (n.mode === 9) {
                // Predatory attack lunge (Hammerhead ambush & Orca reckoning): smooth velocity, real impact, natural follow-through
                n.atkT += dt;
                let tx = n.tx, ty = n.ty, tz = n.tz;
                if (n.atkPhase === 'strike' && n.atkTarget && n.atkTarget.on && !n.atkHit) {
                  const s = n.atkTarget;
                  // Aim slightly ahead of moving prey
                  tx = s.x + (s.vx || 0) * .12; ty = s.y; tz = s.z + (s.vz || 0) * .12;
                  const distS = dist3(n.x, n.y, n.z, s.x, s.y, s.z);
                  const hitR = actorRad(n) + actorRad(s) + .85;
                  if (distS < hitR || n.atkT > 1.25) {
                    n.atkHit = true;
                    if (n.atkCb) { const cb = n.atkCb; n.atkCb = null; cb(n, s); }
                    tx = n.tx; ty = n.ty; tz = n.tz;
                  }
                } else if (n.targetPlayer && n.atkPhase === 'strike') {
                  // Smooth grazing slash past the player's side (aim past player so shark never orbits/jitters at minR)
                  const pdx = player.x - n.x, pdz = player.z - n.z, pl = hypot(pdx, pdz) || 1;
                  const hx = pdx / pl, hz = pdz / pl;
                  const sx = -hz * n.skimSide, sz = hx * n.skimSide;
                  const passOff = actorRad(n) + player.sc * 1.05 + 1.3;
                  tx = player.x + hx * 5.0 + sx * passOff;
                  ty = min(maxYFor(n.k, n.sc), player.y + .15);
                  tz = player.z + hz * 5.0 + sz * passOff;
                }
                const dx = tx - n.x, dy = ty - n.y, dz = tz - n.z, l = hypot(dx, dy, dz) || .01;
                const isStrike = n.atkPhase === 'strike';
                const desiredSpd = l > .8 ? min(n.spd, isStrike ? n.spd : max(4.5, l * 2.2)) : (n.k === 2 ? 4.5 : 5.0);
                const turnResp = isStrike ? (n.k === 2 ? 5.5 : 7.5) : (n.k === 2 ? 2.8 : 4.0);
                const blend = 1 - exp(-dt * turnResp);
                const dirX = l > .8 ? dx / l : sin(n.yaw);
                const dirY = l > .8 ? dy / l : 0;
                const dirZ = l > .8 ? dz / l : cos(n.yaw);
                if (hypot(n.vx, n.vy, n.vz) < .2) { n.vx = dirX * desiredSpd; n.vy = dirY * desiredSpd; n.vz = dirZ * desiredSpd; }
                else {
                  n.vx += (dirX * desiredSpd - n.vx) * blend;
                  n.vy += (dirY * desiredSpd - n.vy) * blend;
                  n.vz += (dirZ * desiredSpd - n.vz) * blend;
                }
                n.x += n.vx * dt; n.y = min(maxYFor(n.k, n.sc), n.y + n.vy * dt); n.z += n.vz * dt;
                const curV = hypot(n.vx, n.vy, n.vz);
                smoothOrient(n, n.vx, n.vy, n.vz, isStrike ? 7.5 : 4.2, isStrike ? 6.0 : 3.8, isStrike ? .58 : .42, dt);
                targetRate = isStrike ? 1.95 : (.95 + clamp(curV / 14, 0, .7));
                targetEffort = isStrike ? 1.15 : clamp(curV / 14, .25, .75);
              } else if (n.mode === 10) {
                // Frightened cower (Chuchudu): gentle anxious drift + subtle nervous shudder, never 24 Hz glitch jitter
                const gx = n.ax + sin(gameTime * 1.9 + n.seed) * .16 + sin(gameTime * 11) * .012;
                const gy = n.ay + sin(gameTime * 2.3 + n.seed) * .12;
                const gz = n.az + cos(gameTime * 1.7 + n.seed) * .16 + cos(gameTime * 10) * .012;
                n.x += (gx - n.x) * min(1, dt * 6); n.y += (gy - n.y) * min(1, dt * 6); n.z += (gz - n.z) * min(1, dt * 6);
                const lookYaw = atan2(n.tx - n.x, n.tz - n.z) + sin(gameTime * 1.7) * .24;
                let da = lookYaw - n.yaw; while (da > PI) da -= TAU; while (da < -PI) da += TAU;
                n.yaw += da * min(1, dt * 4.5);
                n.pitch += (-.14 - n.pitch) * min(1, dt * 4);
                n.bank += (sin(gameTime * 4.8) * .06 - n.bank) * min(1, dt * 5);
                targetRate = .85; targetEffort = .25;
              } else if (n.mode === 11) {
                const dx = n.tx - n.x, dy = n.ty - n.y, dz = n.tz - n.z, l = hypot(dx, dy, dz);
                if (l > .35) {
                  const sp = min(l, 2.2 * dt);
                  n.x += dx / l * sp; n.y += dy / l * sp; n.z += dz / l * sp;
                  turnToward(n, n.tx, n.ty, n.tz, 3.0, dt);
                } else {
                  n.y = n.ty + sin(gameTime * .7 + n.seed * 3) * .08;
                  n.pitch += (0 - n.pitch) * min(1, dt * 3);
                }
                n.bank += (0 - n.bank) * min(1, dt * 3);
                targetRate = .28; targetEffort = 0;
              } else if (n.mode === 12) {
                const talkingToPlayer = step !== 'parents' && step !== 'realize' && (n.lookUntil > gameTime || n.talkAnim > gameTime);
                if (talkingToPlayer) {
                  const hoverY = safeY(n.x, player.y + .7 + sin(gameTime * 1.1 + n.seed * 4) * .28, n.z, maxYFor(n.k, n.sc));
                  n.y += (hoverY - n.y) * min(1, dt * 2.5);
                  turnToward(n, player.x, player.y, player.z, 3.2, dt);
                  n.bank += (sin(gameTime * 1.1 + n.seed * 3) * .05 - n.bank) * min(1, dt * 4);
                  targetRate = .82; targetEffort = .12;
                } else {
                  const a = gameTime * n.spd + n.ph * TAU;
                  const gx = COVE[0] + cos(a) * n.rad, gz = COVE[2] + sin(a) * n.rad, gy = safeY(gx, player.y + .7 + sin(gameTime * 1.2 + n.seed * 4) * .45, gz, maxYFor(n.k, n.sc));
                  const dx = gx - n.x, dy = gy - n.y, dz = gz - n.z, l = hypot(dx, dy, dz) || 1;
                  const sp = min(3.6, l * 1.8) * dt;
                  n.x += dx / l * sp; n.y += dy / l * sp; n.z += dz / l * sp;
                  if (step === 'realize' && n.name === 'Mother') turnToward(n, COVE[0], COVE[1], COVE[2] - 4, 2.8, dt);
                  else turnToward(n, gx, gy, gz, 3.2, dt);
                  n.bank += (sin(gameTime * 1.3 + n.seed * 3) * .12 - n.bank) * min(1, dt * 4);
                  targetRate = .95; targetEffort = .28;
                }
              } else if (n.mode === 13) {
                // Reef-aware Axolotl Spirit guide: hysteresis wait/lead, smooth reef curves, serene hover
                if (actTime < 5.0 && step === 'wake') {
                  const gx = player.x + fx * 4.8, gz = player.z + fz * 4.8;
                  const gy = safeY(gx, player.y + .35 + sin(gameTime * 1.6) * .22, gz, maxYFor(3, n.sc));
                  const dx = gx - n.x, dy = gy - n.y, dz = gz - n.z, l = hypot(dx, dy, dz) || 1;
                  const sp = min(4.2, l * 2.2) * dt;
                  n.x += dx / l * sp; n.y += dy / l * sp; n.z += dz / l * sp;
                  turnToward(n, player.x, player.y, player.z, 3.8, dt);
                  n.bank += (sin(gameTime * 1.4 + n.seed) * .05 - n.bank) * min(1, dt * 4);
                  targetRate = .74; targetEffort = .10;
                } else {
                  const dp = dist3(player.x, player.y, player.z, n.x, n.y, n.z);
                  const l = dist3(n.x, n.y, n.z, n.tx, n.ty, n.tz);
                  if (dp > 22) n.waiting = true;
                  else if (dp < 16) n.waiting = false;
                  if (l > 2.6 && !n.waiting) {
                    steerMove(n, n.tx, n.ty, n.tz, n.spd || 6.0, dt);
                    const curV = hypot(n.vx, n.vy, n.vz);
                    targetRate = .86 + clamp(curV / 8, 0, .55);
                    targetEffort = clamp(curV / 10, .18, .55);
                  } else {
                    n.vx *= max(0, 1 - dt * 4); n.vy *= max(0, 1 - dt * 4); n.vz *= max(0, 1 - dt * 4);
                    const baseY = safeY(n.x, (l <= 2.6 ? n.ty : player.y + .4) + sin(gameTime * 1.6 + n.seed) * .22, n.z, maxYFor(3, n.sc));
                    n.y += (baseY - n.y) * min(1, dt * 2.5);
                    turnToward(n, player.x, player.y, player.z, 3.8, dt);
                    n.bank += (sin(gameTime * 1.4 + n.seed) * .05 - n.bank) * min(1, dt * 4);
                    targetRate = .72; targetEffort = .08;
                  }
                }
              } else if (n.mode === 14) {
                // Knockback tumble after an Orca strike, fading smoothly out
                n.knockT -= dt;
                n.x += n.vx * dt; n.y += n.vy * dt; n.z += n.vz * dt;
                n.vx *= max(0, 1 - dt * 2.5); n.vy *= max(0, 1 - dt * 2.5); n.vz *= max(0, 1 - dt * 2.5);
                n.bank += dt * 7.5; n.pitch += dt * 2.8;
                n.sc = max(.02, n.sc * max(0, 1 - dt * 2.4));
                targetRate = 2.0; targetEffort = 1.2;
                if (n.knockT <= 0) { n.hidden = true; n.on = false; continue; }
              }
              const npcTalk = n.talkAnim > gameTime ? 1 : 0;
              n.talkBlend += (npcTalk - n.talkBlend) * min(1, dt * 4.5);
              if (n.talkBlend > .01) targetRate += .14 * n.talkBlend;
              n.animSpd += (targetRate - n.animSpd) * min(1, dt * 5.0);
              n.effort += (targetEffort - n.effort) * min(1, dt * 5.0);
              const freq = BASE_FREQ[n.k] || 2.0;
              n.swimPh = (n.swimPh + dt * freq * n.animSpd / TAU) % 1000;
            }
            resolveOverlaps();
            for (const r of RINGS) if (r.on && r.expand > 0) { r.sc += r.expand * dt; r.glow = max(0, r.glow - dt * 1.6); if (r.glow <= .02) r.on = false; }
            for (const k in sndCd) if (sndCd[k] > 0) sndCd[k] = max(0, sndCd[k] - dt);
            if (player.kind === 0 && player.move > 4.5 && sndCd.wing <= 0) { sndCd.wing = 2.6; sfx('wing', player); }
            if (Wd && Wd.schools && sndCd.fish <= 0) {
              for (const s of Wd.schools) if (dist3(player.x, player.y, player.z, s[0], s[1], s[2]) < s[3] + 5) { sndCd.fish = 3.2; sfx('fish', s); break; }
            }
            for (const n of NPCS) {
              if (!n.on || n.hidden) continue;
              const d = dist3(player.x, player.y, player.z, n.x, n.y, n.z);
              if (n.k === 1 && n.sc < 1 && d < 28 && sndCd.chu <= 0 && (step === 'toShark' || step === 'play')) { sndCd.chu = step === 'play' ? 2.4 : 3.2; sfx('chuchudu', n); }
              else if (n.k === 1 && n.sc > 1 && d < 22 && sndCd.shark <= 0 && state === 'play') { sndCd.shark = 2.8; sfx('shark', n); }
              else if (n.k === 3 && d < 22 && sndCd.axo <= 0) { sndCd.axo = 3.6; sfx('axo', n); }
              else if (n.k === 2 && d < 30 && sndCd.orca <= 0 && state === 'play') { sndCd.orca = 4.5; sfx(Math.random() < .5 ? 'orcaClick' : 'orca', n); }
            }
            syncNavTarget();
          }

          function renderCast() {
            CAST.begin();
            if (!xrSession && (view === 0 || state === 'cine')) {
              const pKind = player.kind === 0 && player.ghost ? 8 : player.kind;
              const tb = player.talkBlend || 0;
              const talkB = tb > .001 ? sin(gameTime * 2.1) * .055 * tb : 0;
              const talkP = tb > .001 ? sin(gameTime * 2.8) * .06 * tb : 0;
              const talkY = tb > .001 ? sin(gameTime * 2.8) * .06 * tb : 0;
              const basePitch = player.pitch * .65 * (player.move < .8 ? 1 - tb * .65 : 1);
              CAST.add(pKind, player.x, player.y + talkY, player.z, player.face, player.sc, player.phase, 0, player.tint[0], player.tint[1], player.tint[2], player.glow, clamp(basePitch + talkP, -.55, .55), clamp(player.bank + talkB, -.45, .45), player.effort || 0, 0.37);
            }
            if (xrSession && player.kind === 0 && window.__xrHands) {
              const fg = window.__xrFunnel ? window.__xrFunnel[3] * .6 : 0;
              const hBase = player.ghost ? 9 : 6, hGlow = player.ghost ? max(fg, .85) : fg;
              const H = window.__xrHands;
              if (H.left) { const h = H.left; CAST.add(hBase, h.x, h.y, h.z, h.yaw, 1, 0, 1, 1, 1, 1, hGlow, h.pitch, h.bank); }
              if (H.right) { const h = H.right; CAST.add(hBase + 1, h.x, h.y, h.z, h.yaw, 1, .3, 1, 1, 1, 1, hGlow, h.pitch, h.bank); }
            }
            for (const n of NPCS) if (n.on && !n.hidden) {
              const tb = n.talkBlend || 0;
              const talkP = tb > .001 ? sin(gameTime * 2.6 + n.seed * 4) * .065 * tb : 0;
              const talkB = tb > .001 ? sin(gameTime * 1.9 + n.seed * 3) * .05 * tb : 0;
              const talkY = tb > .001 ? sin(gameTime * 2.6 + n.seed * 4) * .08 * tb : 0;
              const gl = n.glow + (tb > .001 ? .16 * (.5 + .5 * sin(gameTime * 4.5)) * tb : 0);
              const outPitch = n.mode === 14 ? (n.pitch || 0) : clamp((n.pitch || 0) + talkP, -.58, .58);
              let rollOff = 0;
              if (n.mode === 8 && n.spin > 0) {
                const u = clamp(1 - n.spin / (n.spinDur || 1.1), 0, 1);
                rollOff = u * u * (3 - 2 * u) * TAU;
              }
              const outBank = n.mode === 14 ? (n.bank || 0) : clamp((n.bank || 0) + talkB, -.48, .48) + rollOff;
              const outKind = (n.k === 0 && n.ghost) ? 8 : n.k;
              CAST.add(outKind, n.x, n.y + talkY, n.z, n.yaw, n.sc, n.swimPh, 0, n.r, n.g, n.b, gl, outPitch, outBank, n.effort || 0, n.seed || 1);
            }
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
              for (const r of RINGS) {
                if (!r.on || r.got || !r.collect) continue;
                if (dist3(player.x, player.y, player.z, r.x, r.y, r.z) < r.sc * .98 + .85) {
                  r.got = true; r.on = false; count++; sfx('pickup', r); sfx('happy', r);
                  progress(count, 2);
                }
              }
              if (count >= 2 || stepTime > 22.0) startParentsSleep();
              return;
            }
            if (step === 'nestSleep') {
              promptOff();
              if (stepTime > 10.8) startExplore();
              return;
            }
            if (step === 'parents') {
              if (dist3(player.x, player.y, player.z, COVE[0], COVE[1], COVE[2]) < 14) promptOn('Call out to Mother & Father');
              if (dist3(player.x, player.y, player.z, COVE[0], COVE[1], COVE[2]) < 8.5) realizeDeath();
              return;
            }
            if (step === 'realize') {
              if (stepTime > 32.0) promptOn('Swim toward the Violet Grotto');
              return;
            }
            if (step === 'flashback') {
              if (stepTime > 12.0) promptOn('Comfort Chuchudu');
              const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
              if (stepTime > 20.5 || (stepTime > 14.5 && c && dist3(player.x, player.y, player.z, c.x, c.y, c.z) < 8.5)) startBully();
              return;
            }
            if (step === 'explore' || step === 'play' || step === 'wake' || step === 'toGrotto' || step === 'free') {
              for (const r of RINGS) {
                if (!r.on || r.got || !r.collect) continue;
                if (dist3(player.x, player.y, player.z, r.x, r.y, r.z) < r.sc * .98 + .9) {
                  r.got = true; r.on = false; count++;
                  sfx('pickup', r);
                  if (step === 'explore') {
                    if (count === 1) speak('You', 'Look! Over the ridge the water glows bright blossom pink!', { sec: 4.5, snd: 'ray' });
                    else if (count === 3) { setRegion('reef'); mood('reef'); speak('You', 'Sunny turquoise water ahead—not a single monster in sight!', { sec: 4.5, snd: 'happy' }); }
                  }
                  if (step === 'play') {
                    const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
                    if (c) { c.spin = 1.1; c.spinDur = 1.1; }
                    const msgs = [
                      ['Chuchudu', 'Caught one! Watch my spin—haha!', { sec: 3.5, snd: 'chuchudu', npc: c }],
                      ['You', 'Faster, faster! Let’s grab the next ring!', { sec: 3.5, snd: 'ray', replyFrom: c }],
                      ['Chuchudu', 'You’re amazing!! Best swimmer in the ocean!', { sec: 3.5, snd: 'chuchudu', npc: c }],
                    ];
                    const [sp, tx, op] = msgs[min(count - 1, 2)];
                    speak(sp, tx, op);
                  }
                  if (step === 'wake') {
                    const axo = NPCS.find((n) => n.on && n.k === 3);
                    if (count === 1) { setRegion('blossom'); mood('mirror'); }
                    if (count === 3) { setRegion('lagoon'); mood('lagoon'); }
                    const lines = [
                      ['You', 'Everything turns dreamy pink through this current… did you really speak with Mama & Papa?', { sec: 4.6, snd: 'ray', replyFrom: axo }],
                      ['Axolotl Spirit', 'Every tide carries a parent’s longing, little wing. Keep beside my lantern.', { sec: 4.8, snd: 'axo', npc: axo }],
                      ['Axolotl Spirit', 'See that familiar arch ahead? Listen closely—that’s your sheltered lagoon.', { sec: 4.8, snd: 'axo', npc: axo }],
                      ['You', 'That’s home! Wait for me—I can hear Mama’s song!!', { sec: 4.0, snd: 'ray', replyFrom: axo }],
                    ];
                    const [sp, tx, op] = lines[min(count - 1, 3)];
                    speak(sp, tx, op);
                    const next = RINGS.find((q) => q.on && !q.got);
                    if (next && axo) { axo.tx = next.x; axo.ty = next.y; axo.tz = next.z; axo.spd = 6.8; }
                  }
                  if (step === 'toGrotto') {
                    const axo = NPCS.find((n) => n.on && n.k === 3);
                    if (count === 2) { setRegion('violetDusk'); mood('tides'); }
                    if (count === 4) { setRegion('grotto'); mood('grief'); }
                    const lines = [
                      ['You', 'Swimming as a translucent spirit feels weightless… why couldn’t Mama see me?', { sec: 4.6, snd: 'ghost', replyFrom: axo }],
                      ['Axolotl Spirit', 'The living only feel us as a passing chill. Look—we are crossing back past the pink coral reef.', { sec: 4.8, snd: 'axo', npc: axo }],
                      ['You', 'Wait… Chuchudu led me down that canyon. Was all our playing a lie?', { sec: 4.6, snd: 'ray', replyFrom: axo }],
                      ['Axolotl Spirit', 'Judge after you see the memory waiting inside the violet grotto ahead.', { sec: 4.6, snd: 'axo', npc: axo }],
                      ['', 'Violet light pools inside the grotto around two towering silhouettes…', { sec: 3.5, snd: 'shiver' }],
                    ];
                    const [sp, tx, op] = lines[min(count - 1, 4)];
                    speak(sp, tx, op);
                    const next = RINGS.find((q) => q.on && !q.got);
                    if (next && axo) { axo.tx = next.x; axo.ty = next.y; axo.tz = next.z; axo.spd = 7.0; }
                  }
                  if (step === 'explore' && count >= 4) { startSharkTask(); }
                  else if (step === 'play' && count >= 3) { startFollow(); }
                  else if (step === 'wake' && count >= 4) { startParentsCove(); }
                  else if (step === 'toGrotto' && count >= 5) { startFlashback(); }
                  else if (step !== 'free') { progress(count, need); }
                  syncNavTarget();
                  break;
                }
              }
              for (const o of ORBS) {
                if (!o.on || o.got || !o.collect) continue;
                if (dist3(player.x, player.y, player.z, o.x, o.y, o.z) < 2.4) {
                  o.got = true; o.on = false; count++; sfx('pickup', o); if (count % 3 === 0) sfx('task', o);
                  if (step === 'free') {
                    if (count === 1) speak('Chuchudu', 'Every golden spark feels like her laugh echoing through the reef…', { sec: 5.8, snd: 'chuchudu' });
                    else if (count === 3) { setRegion('pinkReef'); mood('dream'); speak('Chuchudu', 'The water turns rosy pink out here—just like the blossom reef she wanted to see.', { sec: 6.2, snd: 'chuchudu' }); }
                    else if (count === 6) { setRegion('openSea'); mood('open'); speak('Chuchudu', 'The guilt doesn’t hurt the way it did. Thank you for forgiving me, little wing.', { sec: 6.4, snd: 'chuchudu' }); }
                    else if (count === 8) speak('Chuchudu', 'One last tide ahead… I can almost feel golden light waiting beyond it.', { sec: 5.8, snd: 'warm' });
                  }
                  if (step === 'free' && count >= 9) { progress(9, 9); dreamVisit(); break; }
                  else {
                    progress(count, 9);
                    syncNavTarget();
                  }
                }
              }
            }
            if (step === 'toShark') {
              const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
              if (c && dist3(player.x, player.y, player.z, c.x, c.y, c.z) < 11) promptOn('Speak to Chuchudu'); else promptOff();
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
                const gk = min(1, dt * 2.2);
                for (let i = 0; i < 12; i++) GRADE[i] += (targetGrade[i] - GRADE[i]) * gk;
              }
              function blinkStep(dt) {
                blinkT = -1; eyeOpen = 1;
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
                  if (a) { GRADE[12] = a.x; GRADE[13] = a.y; GRADE[14] = a.z; GRADE[15] = 0.85; }
                } else {
                  GRADE[12] = player.x; GRADE[13] = player.y + 3; GRADE[14] = player.z; GRADE[15] = 0.72;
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
                  if (a) { GRADE[12] = a.x; GRADE[13] = a.y; GRADE[14] = a.z; GRADE[15] = 0.85; }
                } else { GRADE[12] = player.x; GRADE[13] = player.y + 3; GRADE[14] = player.z; GRADE[15] = 0.72; }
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
                EXPO = 0.65;
                ui(false);
                body.classList.add('q'); if (mob) body.classList.add('touch');
                if (mob) document.documentElement.requestFullscreen?.()?.then(() => screen.orientation?.lock?.('landscape')).catch(() => 0);
                qView.textContent = view ? '1st Person' : '3rd Person';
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

              return { get on() { return on; }, get paused() { return paused; }, get act() { return act; }, get step() { return step; }, get region() { return regionName; }, get ghost() { return player.ghost; }, get view() { return view; }, get camDist() { return camDist; }, get player() { return player; }, get cam() { return cam; }, get path() { return path; }, get npcs() { return NPCS; }, get rings() { return RINGS; }, get orbs() { return ORBS; }, get target() { return target; }, rockDist, grid: () => ({ OX, OY, OZ, VS, CO, CN, NY }), start, stop, tick, tickXR, onFeed, interact, pause, resume, resumeXR, toggleView, switchChar, restart };
            })();
            window.__adv = ADV;
