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
  const player = { x: 0, y: -30, z: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, face: 0, kind: 0, sc: 1.1, phase: 0, move: 0, tint: [1, 1, 1], glow: 0 };
  const cam = { x: 0, y: 0, z: 0, ready: false };
  const IN = { f: 0, b: 0, l: 0, r: 0, u: 0, d: 0, boost: 0, jx: 0, jy: 0 };
  let on = false, paused = false, state = 'play', act = 0, view = 0, step = '';
  let count = 0, need = 0, hold = 0, gameTime = 0, actTime = 0, hudTime = 0;
  let subUntil = 0, subText = '', shake = 0, gen = 0, ended = false, switched = false;
  let cine = null, cineCam = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0 };
  const target = { on: false, x: 0, y: 0, z: 0, r: 1, g: .3, b: .2, kind: 0 };
  const tmp = [0, 0, 0], tmp2 = [0, 0, 0];

  // actor pool: 0 static, 1 orbit anchor, 2 follow player, 4 orbit player,
  // 6 walk a path, 7 orbit another actor
  const NPCS = [];
  for (let i = 0; i < 16; i++) NPCS.push({ on: false, k: 0, x: 0, y: 0, z: 0, yaw: 0, sc: 1, ph: 0, r: 1, g: 1, b: 1, glow: 0, mode: 0, ax: 0, ay: 0, az: 0, rad: 0, spd: 0, side: 0, dist: 0, height: 0, tx: 0, ty: 0, tz: 0, parent: -1, wait: 0, born: 0, hidden: false });
  const RINGS = [];
  for (let i = 0; i < 12; i++) RINGS.push({ on: false, x: 0, y: 0, z: 0, yaw: 0, sc: 2.4, r: .3, g: .9, b: 1, glow: .6, got: false, collect: true, ph: 0 });
  const ORBS = [];
  for (let i = 0; i < 18; i++) ORBS.push({ on: false, x: 0, y: 0, z: 0, sc: .5, r: 1, g: .9, b: .5, glow: .9, got: false, collect: false, ph: 0, bob: 0 });

  // ------------------------------------------------------------------ safe geometry
  // Distance to the rock (metres, > 0 in rock) from the precomputed coarse field.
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
  function safeY(x, y, z) {
    for (let i = 0; i < 12 && rockDist(x, y, z) > .05; i++) y += 1.2;
    return min(y, -2);
  }
  const dist3 = (x, y, z, a, b, c) => hypot(x - a, y - b, z - c);

  // ------------------------------------------------------------------ audio
  // A soft four-voice pad carries the emotion of the act; short procedural
  // motifs mark pickups, calls, danger, grief and the final release.
  let music = null;
  const MOOD = {
    calm: [[146.83, 220, 293.66], 0.030], wonder: [[174.61, 261.63, 349.23], 0.034],
    playful: [[196, 293.66, 392], 0.038], tense: [[116.54, 174.61, 233.08], 0.045],
    fear: [[92.5, 138.59, 185], 0.050], grief: [[110, 164.81, 220], 0.042],
    hope: [[130.81, 196, 261.63, 329.63], 0.038], grim: [[98, 146.83, 196], 0.046],
    victory: [[146.83, 220, 293.66, 369.99], 0.042],
  };
  function ensureMusic() {
    if (music || !AC || !OUT) return;
    const g = AC.createGain(); g.gain.value = 0; g.connect(OUT);
    const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; f.Q.value = .7; f.connect(g);
    const voices = [];
    for (let i = 0; i < 4; i++) {
      const o = AC.createOscillator(); o.type = i & 1 ? 'triangle' : 'sine';
      const og = AC.createGain(); og.gain.value = 0; o.connect(og); og.connect(f); o.start();
      voices.push({ o, og });
    }
    const lfo = AC.createOscillator(); lfo.frequency.value = .07;
    const lg = AC.createGain(); lg.gain.value = 900; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
    music = { g, f, voices, mood: '' };
  }
  function mood(name) {
    if (!AC) return;
    ensureMusic(); if (!music) return;
    const M = MOOD[name] || MOOD.calm; music.mood = name;
    const t = AC.currentTime + .1;
    music.f.frequency.setTargetAtTime(name === 'fear' || name === 'grim' ? 320 : 900, t, 1.2);
    music.g.gain.setTargetAtTime(M[1], t, 1.1);
    for (let i = 0; i < 4; i++) {
      const f = M[0][i % M[0].length] * (i === 3 ? 2 : 1), v = music.voices[i];
      v.o.frequency.setTargetAtTime(f, t, 1.4);
      v.og.gain.setTargetAtTime(M[1] * (i === 3 ? .6 : 1), t, 1.2);
    }
  }
  function tone(f0, f1, dur, vol, type, delay) {
    if (!AC || !OUT) return;
    const t = AC.currentTime + .02 + (delay || 0), o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(max(f1, 1), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .02); g.gain.exponentialRampToValueAtTime(.0005, t + dur);
    o.connect(g); g.connect(OUT); o.start(t); o.stop(t + dur + .05);
  }
  function noiseHit(vol, dur, freq) {
    if (!AC || !OUT) return;
    const sr = AC.sampleRate, n = floor(sr * dur), b = AC.createBuffer(1, n, sr), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) * (1 - i / n);
    const s = AC.createBufferSource(); s.buffer = b;
    const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 400;
    const g = AC.createGain(); g.gain.value = vol; s.connect(f); f.connect(g); g.connect(OUT); s.start();
  }
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
  function sfx(name) {
    if (!AC || !OUT || muted) return;
    switch (name) {
      case 'pickup': tone(880, 1320, .35, .045); tone(1320, 1760, .4, .025, 'sine', .07); break;
      case 'happy': for (let i = 0; i < 4; i++) tone(440 * pow(2, SCALE[i + 1] / 12), 440 * pow(2, SCALE[i + 1] / 12) * 1.02, .5, .03, 'triangle', i * .085); break;
      case 'task': for (let i = 0; i < 3; i++) tone(392 * pow(2, SCALE[i + 2] / 12), 392 * pow(2, SCALE[i + 2] / 12), .9, .035, 'sine', i * .12); break;
      case 'call': tone(240, 150, 1.5, .05, 'sine'); tone(360, 220, 1.4, .03, 'triangle', .28); break;
      case 'hit': noiseHit(.17, .7, 260); tone(110, 55, .9, .07, 'sawtooth'); break;
      case 'shiver': tone(68, 52, .7, .025, 'triangle'); break;
      case 'wake': tone(220, 330, 2.6, .03, 'sine'); tone(330, 220, 3.4, .022, 'sine', .4); break;
      case 'warm': [0, 4, 7, 11, 14].forEach((n, i) => tone(392 * pow(2, n / 12), 392 * pow(2, n / 12), 1.9, .028, 'sine', i * .16)); break;
      case 'orca': tone(180, 90, 2.4, .06, 'sine'); tone(90, 60, 2.8, .05, 'triangle', .5); tone(300, 120, 1.8, .03, 'sine', .2); break;
      case 'victory': for (let i = 0; i < 6; i++) tone(392 * pow(2, SCALE[i] / 12), 392 * pow(2, SCALE[i] / 12), 1.2, .03, 'triangle', i * .11); break;
      case 'switch': tone(523, 784, .3, .03); break;
    }
  }

  // ------------------------------------------------------------------ world setup
  const sub = (text, ms) => {
    subText = text; subUntil = gameTime + (ms || 5) / 1000; qSub.textContent = text; qSub.classList.add('on');
  };
  const setHud = () => {
    qAct.textContent = ACTS[act].name;
    qObj.textContent = qObj.dataset.text || '';
    qCount.textContent = qCount.dataset.text || '';
    qBar.style.width = (need > 0 ? min(1, count / need) : 0) * 100 + '%';
  };
  function task(text, cnt) {
    qObj.dataset.text = text; qObj.textContent = text;
    qCount.dataset.text = cnt || ''; qCount.textContent = cnt || '';
    need = 0; qBar.style.width = '0%';
  }
  function progress(n, total) { count = n; need = total; qCount.dataset.text = n + ' / ' + total; qCount.textContent = qCount.dataset.text; qBar.style.width = min(1, n / total) * 100 + '%'; }
  function noCount() { count = 0; need = 0; qCount.dataset.text = ''; qCount.textContent = ''; qBar.style.width = '0%'; }
  function clearWorld() {
    for (const n of NPCS) n.on = false;
    for (const r of RINGS) r.on = false;
    for (const o of ORBS) o.on = false;
    target.on = false; hold = 0; count = 0; need = 0;
    promptOff(); qSwitch.style.display = 'none';
  }
  function promptOn(text) { qPromptText.textContent = text; qPrompt.classList.add('on'); }
  function promptOff() { qPrompt.classList.remove('on'); }
  function ringAt(x, y, z, sc, r, g, b, glow, collect) {
    for (const q of RINGS) if (!q.on) {
      q.on = true; q.x = x; q.y = y; q.z = z; q.sc = sc; q.r = r; q.g = g; q.b = b; q.glow = glow; q.collect = collect !== false; q.got = false;
      q.ph = (x * .13 + z * .07) % 1; q.yaw = atan2(path[act].fwd[0], path[act].fwd[2]); return q;
    }
    return null;
  }
  function orbAt(x, y, z, sc, r, g, b, glow, collect, bob) {
    for (const o of ORBS) if (!o.on) {
      o.on = true; o.x = x; o.y = y; o.z = z; o.sc = sc; o.r = r; o.g = g; o.b = b; o.glow = glow; o.collect = !!collect; o.got = false; o.ph = (x * .11) % 1; o.bob = bob || .4; return o;
    }
    return null;
  }
  function spawnNpc(k, x, y, z, sc) {
    for (const n of NPCS) if (!n.on) {
      n.on = true; n.k = k; n.x = x; n.y = y; n.z = z; n.sc = sc; n.ph = Math.random();
      n.r = n.g = n.b = 1; n.glow = 0; n.mode = 0; n.ax = x; n.ay = y; n.az = z; n.rad = 0; n.spd = 0;
      n.side = 0; n.dist = 0; n.height = 0; n.parent = -1; n.tx = x; n.ty = y; n.tz = z; n.wait = 0; n.hidden = false;
      return n;
    }
    return null;
  }
  const npcIndex = (n) => NPCS.indexOf(n);

  // ------------------------------------------------------------------ act loading
  function spawnPlayer(A) {
    pointAt(act, 0.015, tmp);
    player.x = tmp[0]; player.z = tmp[2]; player.y = safeY(tmp[0], tmp[1] + 1.4, tmp[2]);
    player.vx = player.vy = player.vz = 0;
    const P = path[act];
    player.yaw = atan2(P.fwd[0], -P.fwd[2]);
    player.pitch = atan2(P.fwd[1], hypot(P.fwd[0], P.fwd[2]));
    player.face = atan2(-P.fwd[0], -P.fwd[2]);
    cam.ready = false;
    lookAt(player.x, player.y, player.z, player.x + P.fwd[0] * 10, player.y + P.fwd[1] * 10, player.z + P.fwd[2] * 10);
  }
  function enterAct(n) {
    act = n; ended = false; state = 'play'; view = view ? 1 : 0; shuffled = false;
    clearWorld(); spawnPlayer(); gameTime = 0; actTime = 0;
    GRADE.set(FILM_SCENES[ACTS[n].sc].gr);
    GRADE[8] = min(GRADE[8], .9);
    GRADE[10] = max(GRADE[10], 1.35);
    GRADE[11] = min(GRADE[11], .95);
    mood(ACTS[n].mood);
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
    step = 'explore'; task('Swim through the three tides', ''); progress(0, 3); target.on = false;
    player.kind = 0; player.sc = 1.05; player.tint = [1.05, 1.15, 1.3]; player.glow = .55;
    // the parents keep station ahead and to the sides, circling their own patch
    for (const [f, side, sc, ph] of [[.34, -10, 1.9, 0], [.52, 11, 1.95, 2.4]]) {
      pointAtR(act, f, side, 2.2, tmp);
      const p = spawnNpc(0, tmp[0], safeY(tmp[0], tmp[1], tmp[2]), tmp[2], sc);
      if (p) { p.mode = 1; p.rad = 3.2; p.spd = .12; p.ax = p.x; p.ay = p.y; p.az = p.z; p.ph = ph; p.r = 1.08; p.g = 1.18; p.b = 1.3; p.glow = .25; }
    }
    // three tides along the clear corridor
    for (let i = 0; i < 3; i++) {
      pointAtR(act, .28 + i * .2, i % 2 ? 1.6 : -1.6, 1.2, tmp);
      ringAt(tmp[0], safeY(tmp[0], tmp[1], tmp[2]), tmp[2], 2.4, .05, .5, .65, .45, true);
    }
    // Chuchudu waits near the kelp edge
    pointAtR(act, .88, 4, 1.2, tmp); tmp[1] = safeY(tmp[0], tmp[1], tmp[2]);
    const c = spawnNpc(1, tmp[0], tmp[1], tmp[2], .58);
    if (c) { c.mode = 1; c.rad = 3.5; c.spd = .18; c.ax = tmp[0]; c.ay = tmp[1]; c.az = tmp[2]; c.beacon = 1; }
    sub('You are the youngest ray of the lagoon. Your parents never let you leave.', 7);
  }

  // The red beacon over Chuchudu, plus the three play rings and the following.
  function startSharkTask() {
    step = 'toShark'; target.on = true;
    const c = NPCS.find((n) => n.on && n.k === 1);
    if (c) { target.x = c.x; target.y = c.y; target.z = c.z; target.r = 1; target.g = .22; target.b = .18; }
    task('Follow the red beacon — someone shy is waiting', ''); noCount();
    sfx('task'); mood('wonder');
    sub('A red light pulses in the kelp. Chuchudu, the little hammerhead, is hiding there.', 7);
  }
  function startPlay() {
    step = 'play'; target.on = false; promptOff(); progress(0, 3); task('Play with Chuchudu — catch the three rings', '');
    const c = NPCS.find((n) => n.on && n.k === 1);
    if (!c) return;
    c.mode = 1; c.rad = 2.8; c.spd = .32; c.ax = c.x; c.ay = c.y; c.az = c.z;
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * TAU + .5;
      ringAt(c.x + cos(a) * 4.6, c.y + sin(i * 2.1) * .7 + 1, c.z + sin(a) * 4.6, 2.3, 1.1, .6, .18, .9, true);
    }
    sfx('happy'); mood('playful');
    sub('Chuchudu peeks out from the kelp. Play with him — swim through the bright rings.', 7);
  }
  function startFollow() {
    step = 'follow'; target.on = true;
    const c = NPCS.find((n) => n.on && n.k === 1);
    if (!c) return;
    pointAtR(act, .985, 2, 1.2, tmp);
    c.mode = 6; c.tx = tmp[0]; c.ty = safeY(tmp[0], tmp[1], tmp[2]); c.tz = tmp[2]; c.spd = 4.2; c.wait = 0;
    target.x = c.x; target.y = c.y; target.z = c.z; target.r = .3; target.g = 1; target.b = .9;
    task('Follow Chuchudu into the dark', '');
    sfx('call'); mood('tense');
    sub('Chuchudu calls to you, then swims toward the dark trench. Follow him.', 7);
  }

  function setupAbyss() {
    step = 'wake'; task('Follow the cyan spirit through the dark', ''); progress(0, 4); target.on = false;
    player.kind = 0; player.sc = 1.05; player.tint = [.8, 1.05, 1.12]; player.glow = .8;
    for (let i = 0; i < 4; i++) {
      pointAtR(act, .18 + i * .19, i % 2 ? 2.4 : -2.4, 1.1, tmp);
      const col = i < 2 ? [.12, .95, 1.15] : i === 2 ? [.6, .3, 1.25] : [1.3, .82, .25];
      ringAt(tmp[0], safeY(tmp[0], tmp[1], tmp[2]), tmp[2], 2.6, col[0], col[1], col[2], 1.2, true);
    }
    const first = RINGS.find((r) => r.on);
    if (first) {
      const axo = spawnNpc(3, first.x + 3, first.y + 1, first.z + 3, 1.35);
      if (axo) { axo.mode = 6; axo.tx = first.x; axo.ty = first.y; axo.tz = first.z; axo.spd = 2.6; axo.tint = null; axo.glow = .8; axo.r = .62; axo.g = 1; axo.b = 1; }
    }
    target.on = true; target.r = .35; target.g = .95; target.b = 1;
    for (const r of RINGS) if (r.on) { target.x = r.x; target.y = r.y; target.z = r.z; break; }
    sub('Everything is quiet. Cold. A cyan light drifts toward you through the dark.', 8);
    sfx('wake');
  }
  function startBully() {
    step = 'bully'; target.on = true; hold = 0;
    pointAtR(act, .93, 3, 1.2, tmp); tmp[1] = safeY(tmp[0], tmp[1], tmp[2]);
    const c = spawnNpc(1, tmp[0], tmp[1], tmp[2], .58);
    if (c) { c.mode = 1; c.rad = 2.2; c.spd = .2; c.ax = tmp[0]; c.ay = tmp[1]; c.az = tmp[2]; }
    for (const [side, ph] of [[-1, 0], [1, 2.2]]) {
      const b = spawnNpc(1, tmp[0] + side * 6, tmp[1] + .6, tmp[2] - 2, 1.65);
      if (b) { b.mode = c ? 7 : 1; b.parent = c ? npcIndex(c) : -1; b.rad = 5.5; b.spd = side * .55; b.ph = ph; b.r = .6; b.g = .66; b.b = .74; }
    }
    target.x = tmp[0]; target.y = tmp[1] + 2.2; target.z = tmp[2]; target.r = .4; target.g = 1; target.b = .9;
    task('Swim to Chuchudu and stay beside him', '0 / 3');
    need = 3; count = 0; qBar.style.width = '0%';
    mood('grief'); sub('A small shape trembles in the gloom. Chuchudu — surrounded by the older hammerheads.', 8);
  }
  function daijoubu() {
    state = 'cine'; cine = { t: 0, dur: 7, step: 0, steps: [], end: () => { fadeTo(1, .6, true); later(700, () => { enterAct(2); fadeTo(0, 1.2); }); } };
    const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
    cineCam.x = player.x; cineCam.y = player.y + .6; cineCam.z = player.z;
    if (c) {
      cineCam.tx = c.x; cineCam.ty = c.y + .3; cineCam.tz = c.z;
    } else { cineCam.tx = player.x; cineCam.ty = player.y; cineCam.tz = player.z; }
    cine.steps = [
      { t: 0, fn: () => { sub('“Daijoubu yo… it’s okay.”', 6); sfx('warm'); mood('hope'); } },
      { t: 2.2, fn: () => { for (const n of NPCS) if (n.on && n.k === 1 && n.sc > 1) n.on = false; sfx('shiver'); } },
      { t: 4.5, fn: () => { sub('The bullies slip away. Only the two of you are left in the dark.', 5); } },
    ];
  }

  function setupReckoning() {
    step = 'orcas'; target.on = true; task('Find the grieving orcas', ''); noCount();
    player.kind = 1; player.sc = .6; player.tint = [1.55, 1.6, 1.8]; player.glow = 1.2;
    // her memory swims with him
    const spirit = spawnNpc(0, player.x + 3, player.y + 1, player.z - 5, .95);
    if (spirit) { spirit.mode = 4; spirit.rad = 5.5; spirit.spd = .3; spirit.ph = .4; spirit.height = 1.1; spirit.r = .68; spirit.g = 1; spirit.b = 1; spirit.glow = .55; spirit.tint = null; }
    // the pod holds station near the open water
    pointAtR(act, .46, -5, 1.5, tmp); tmp[1] = safeY(tmp[0], tmp[1], tmp[2]);
    for (const [k, dx, dz, sc, ph] of [[2, 0, 0, 2.9, 0], [2, -10, 4, 2.8, 2], [2, 1, -5, 1.22, 4]]) {
      const o = spawnNpc(k, tmp[0] + dx, tmp[1] + 1, tmp[2] + dz, sc);
      if (o) { o.mode = 1; o.rad = 4.5; o.spd = .16; o.ax = o.x; o.ay = o.y; o.az = o.z; o.ph = ph; }
    }
    target.x = tmp[0]; target.y = tmp[1] + 2.5; target.z = tmp[2]; target.r = .35; target.g = 1; target.b = .9;
    mood('grim'); sub('Chuchudu carries her memory into the open sea. Find the orcas.', 8);
  }
  function orcasFollow() {
    step = 'lead'; target.on = true; promptOff();
    for (const n of NPCS) if (n.on && n.k === 2) {
      n.mode = 2; n.dist = n.sc > 2 ? -2 : -1; n.side = n.sc > 2 ? (npcIndex(n) % 2 ? 9 : -9) : 0;
      n.height = 1.2;
    }
    pointAt(act, .98, tmp); target.x = tmp[0]; target.y = tmp[1] + 2.5; target.z = tmp[2]; target.r = 1; target.g = .82; target.b = .42;
    task('Lead the pod to the hammerhead nest', '');
    sfx('orca'); mood('tense');
    sub('“Follow me. I know where they nest.” The orcas fall in behind Chuchudu.', 7);
  }
  function setupFree() {
    step = 'free'; target.on = true; task('Roam the open sea — gather the nine quiet tides', ''); progress(0, 9);
    player.kind = 1; player.sc = .6; player.tint = [1.55, 1.6, 1.8]; player.glow = 1.2;
    const spirit = spawnNpc(0, player.x + 3, player.y + 1, player.z - 5, .95);
    if (spirit) { spirit.mode = 4; spirit.rad = 5.5; spirit.spd = .3; spirit.ph = .4; spirit.height = 1.1; spirit.r = .68; spirit.g = 1; spirit.b = 1; spirit.glow = .55; spirit.tint = null; }
    for (let i = 0; i < 9; i++) {
      const t = .12 + i * .095, side = sin(i * 1.7) * 9;
      pointAtR(act, t, side, 1 + (i % 3) * .8, tmp);
      orbAt(tmp[0], safeY(tmp[0], tmp[1], tmp[2]), tmp[2], .52, 1, .84, .46, 1.1, true, .5);
    }
    mood('hope'); sub('Daijoubu yo. The sea is open. Roam it — for both of you.', 9);
    for (const o of ORBS) if (o.on) { target.x = o.x; target.y = o.y; target.z = o.z; break; }
    qSwitch.style.display = '';
  }
  function switchChar() {
    if (act !== 3 || state !== 'play') return;
    sfx('switch');
    if (player.kind === 1) { player.kind = 0; player.sc = 1.05; player.tint = [.8, 1, 1]; player.glow = .5; }
    else { player.kind = 1; player.sc = .6; player.tint = [1, 1, 1]; player.glow = 0; }
    for (const n of NPCS) if (n.on && (n.k === 0 || n.k === 1) && n !== player) { n.on = false; break; }
    const comp = spawnNpc(player.kind === 1 ? 0 : 1, player.x + 3, player.y + .8, player.z - 4, player.kind === 1 ? .95 : .6);
    if (comp) { comp.mode = 4; comp.rad = 5; comp.spd = .3; comp.height = .8; comp.tint = null; comp.r = .8; comp.g = 1; comp.b = 1; comp.glow = .25; }
    sub(player.kind === 0 ? 'You are the ray again. Chuchudu swims beside you.' : 'You are Chuchudu again. Her memory swims beside you.', 4);
  }

  // ------------------------------------------------------------------ cutscenes
  function later(ms, fn) {
    const g = gen;
    setTimeout(() => { if (g === gen && on) fn(); }, ms);
    return g;
  }
  function setFade(v, sec, warm) {
    qFade.style.transitionDuration = sec + 's';
    qFade.classList.toggle('warm', !!warm);
    qFade.style.opacity = v;
  }
  function fadeTo(v, sec, warm) { setFade(v, sec, warm); }

  function ambush() {
    state = 'cine'; promptOff(); target.on = false; shake = 0;
    const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
    pointAtR(act, .94, 0, 1.2, tmp);
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * TAU;
      const b = spawnNpc(1, tmp[0] + cos(a) * 12, tmp[1] + sin(a) * 3, tmp[2] + sin(a) * 8, 1.7);
      if (b) { b.mode = 2; b.dist = 3 + i; b.side = (i - 1) * 3; b.height = (i - 1) * .8; b.r = .7; b.g = .74; b.b = .8; }
    }
    const fx = sin(player.yaw), fz = -cos(player.yaw);
    cineCam.x = player.x; cineCam.y = player.y + .6; cineCam.z = player.z;
    cineCam.tx = player.x + fx * 12; cineCam.ty = player.y; cineCam.tz = player.z + fz * 12;
    cine = {
      t: 0, dur: 8, step: 0, steps: [
        { t: 0, fn: () => { sub('Chuchudu freezes. His fins tremble.', 4); mood('fear'); sfx('shiver'); } },
        { t: 1.6, fn: () => { sub('The older hammerheads slide out of the dark.', 4); sfx('call'); } },
        { t: 3.2, fn: () => { sub('One sharp pain…', 3); sfx('hit'); shake = 1; fadeTo(.55, .25, true); } },
        { t: 4.4, fn: () => { fadeTo(1, 1.4); } },
      ],
      end: () => { fadeTo(1, .3); later(500, () => { enterAct(1); setFade(0, 1.6); }); },
    };
  }
  function massacre() {
    state = 'cine'; promptOff(); target.on = false; cueMass = true;
    const nest = pointAt(act, .98, tmp2);
    cineCam.x = player.x; cineCam.y = player.y + .6; cineCam.z = player.z;
    cineCam.tx = nest[0]; cineCam.ty = nest[1] + 1; cineCam.tz = nest[2];
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * TAU;
      const b = spawnNpc(1, nest[0] + cos(a) * 9, nest[1] + .5, nest[2] + sin(a) * 9, 1.7);
      if (b) { b.mode = 1; b.rad = 5; b.spd = .3; b.ax = b.x; b.ay = b.y; b.az = b.z; b.r = .7; b.g = .74; b.b = .8; }
    }
    cine = {
      t: 0, dur: 9, step: 0, steps: [
        { t: 0, fn: () => { sub('The pod broke the dark like a storm.', 4); sfx('orca'); mood('grim'); } },
        { t: 1.3, fn: () => { for (const n of NPCS) if (n.on && n.k === 2) { n.mode = 6; n.tx = nest[0] + (Math.random() - .5) * 6; n.ty = nest[1] + 1; n.tz = nest[2] + (Math.random() - .5) * 6; n.spd = 18; } sfx('hit'); shake = 1; fadeTo(.4, .2, true); } },
        { t: 2.6, fn: () => { for (const n of NPCS) if (n.on && n.k === 1) n.hidden = true; fadeTo(0, .8); } },
        { t: 4.2, fn: () => { sub('Chuchudu watched. He did not look away.', 4); mood('grief'); } },
        { t: 6.4, fn: () => { sub('Nine quiet tides…', 4); fadeTo(1, 1.6); } },
      ],
      end: () => { fadeTo(1, .3); later(500, () => { enterAct(3); setFade(0, 1.8); }); },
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

  // ------------------------------------------------------------------ input actions
  function toggleView() {
    view = view ? 0 : 1;
    qView.textContent = view ? '1st person' : '3rd person';
    cam.ready = false;
  }
  function interact() {
    if (!on || paused || state !== 'play') return;
    if (step === 'toShark') {
      const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
      if (c && dist3(player.x, player.y, player.z, c.x, c.y, c.z) < 9) startPlay();
    } else if (step === 'orcas') {
      let near = false;
      for (const n of NPCS) if (n.on && n.k === 2 && dist3(player.x, player.y, player.z, n.x, n.y, n.z) < 16) near = true;
      if (near) orcasFollow();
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
    player.y = clamp(player.y, -50, -2.2);
    player.move = v;
    player.face = v > 1.0 ? atan2(player.vx, player.vz) : atan2(sin(yaw), -cos(yaw));
    player.phase += dt * (v * .08 + .25);
  }
  function updateCamera(dt) {
    let cx, cy, cz, tx, ty, tz;
    if (state === 'cine') {
      cx = cineCam.x; cy = cineCam.y; cz = cineCam.z; tx = cineCam.tx; ty = cineCam.ty; tz = cineCam.tz;
      const s = shake * .35;
      if (s > .01) { cx += sin(gameTime * 41) * s; cy += cos(gameTime * 37) * s; cz += sin(gameTime * 29) * s; }
    } else {
      const cp = cos(player.pitch), fx = cp * sin(player.yaw), fy = sin(player.pitch), fz = -cp * cos(player.yaw);
      if (view === 1) {
        cx = player.x + fx * .35; cy = player.y + .55; cz = player.z + fz * .35;
        tx = cx + fx * 12; ty = cy + fy * 12; tz = cz + fz * 12;
        cam.x = cx; cam.y = cy; cam.z = cz;
      } else {
        let d = 8.8, h = 2.6;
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
        cx = cam.x; cy = cam.y; cz = cam.z;
        tx = player.x + fx * 5; ty = player.y + 1.1 + fy * 2; tz = player.z + fz * 5;
      }
    }
    lookAt(cx, cy, cz, tx, ty, tz);
  }

  // ------------------------------------------------------------------ actors and quests
  function updateNpcs(dt) {
    const yaw = player.yaw, fx = sin(yaw), fz = -cos(yaw), rx = cos(yaw), rz = sin(yaw);
    for (let i = 0; i < NPCS.length; i++) {
      const n = NPCS[i]; if (!n.on) continue;
      if (n.mode === 0) {
        n.y = n.ay + sin(gameTime * 1.2 + n.ph * 6) * .3;
      } else if (n.mode === 1) {
        const a = gameTime * n.spd + n.ph * 6.28;
        n.x = n.ax + cos(a) * n.rad; n.z = n.az + sin(a) * n.rad; n.y = n.ay + sin(gameTime * 1.3 + n.ph * 5) * .5;
        n.yaw = atan2(-sin(a), -cos(a));
      } else if (n.mode === 2) {
        const tx = player.x - fx * n.dist + rx * n.side, tz = player.z - fz * n.dist + rz * n.side, ty = player.y + n.height;
        const dx = tx - n.x, dy = ty - n.y, dz = tz - n.z, l = hypot(dx, dy, dz);
        if (l > .4) { const sp = min(7, l * 2.2) * dt; n.x += dx / l * sp; n.y += dy / l * sp; n.z += dz / l * sp; n.yaw = atan2(dx, dz); }
      } else if (n.mode === 4) {
        const a = gameTime * n.spd + n.ph * 6.28;
        n.x = player.x + cos(a) * n.rad; n.z = player.z + sin(a) * n.rad; n.y = player.y + n.height + sin(gameTime * 1.1 + n.ph * 4) * .5;
        n.yaw = atan2(player.x - n.x, player.z - n.z);
      } else if (n.mode === 6) {
        const dx = n.tx - n.x, dy = n.ty - n.y, dz = n.tz - n.z, l = hypot(dx, dy, dz);
        const far = dist3(player.x, player.y, player.z, n.x, n.y, n.z) < (n.k === 1 ? 26 : 40);
        if (l > 2.5 && far) { const sp = n.spd * dt; n.x += dx / l * sp; n.y += dy / l * sp; n.z += dz / l * sp; n.yaw = atan2(dx, dz); }
        else n.yaw = atan2(player.x - n.x, player.z - n.z);
      } else if (n.mode === 7 && n.parent >= 0) {
        const p = NPCS[n.parent]; const a = gameTime * n.spd + n.ph * 6.28;
        n.x = p.x + cos(a) * n.rad; n.z = p.z + sin(a) * n.rad; n.y = p.y + sin(gameTime * 1.4 + n.ph * 4) * .8;
        n.yaw = atan2(p.x - n.x, p.z - n.z);
      }
    }
    // the beacon follows its actor
    if (target.on && step === 'toShark') {
      const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
      if (c) { target.x = c.x; target.y = c.y; target.z = c.z; }
    }
    if (target.on && step === 'follow') {
      const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
      if (c) { target.x = c.x; target.y = c.y; target.z = c.z; }
    }
  }

  function renderCast() {
    CAST.begin();
    if (view === 0 && !xrSession && state !== 'cine') {
      CAST.add(player.kind, player.x, player.y, player.z, player.face, player.sc, player.phase % 1, 1, player.tint[0], player.tint[1], player.tint[2], player.glow);
      CAST.add(5, player.x, player.y + 2.05, player.z, 0, .13, 0, 1, .45, .9, 1.0, .6);
    }
    for (const n of NPCS) if (n.on && !n.hidden) CAST.add(n.k, n.x, n.y, n.z, n.yaw, n.sc, n.ph, 1, n.r, n.g, n.b, n.glow);
    for (const r of RINGS) if (r.on && !r.got) CAST.add(4, r.x, r.y, r.z, r.yaw, r.sc, r.ph, 1, r.r, r.g, r.b, r.glow);
    for (const o of ORBS) if (o.on && !o.got) CAST.add(5, o.x, o.y + Math.sin(gameTime * 2 + o.ph * 6) * o.bob, o.z, 0, o.sc, o.ph, 1, o.r, o.g, o.b, o.glow);
    if (target.on) CAST.add(5, target.x, target.y + 2.6 + Math.sin(gameTime * 3) * .28, target.z, 0, .55, 0, 1, target.r, target.g, target.b, 1.3);
    CAST.flush();
  }

  function checkQuest(dt) {
    if (state !== 'play') return;
    if (step === 'explore' || step === 'play' || step === 'wake' || step === 'free') {
      for (const r of RINGS) {
        if (!r.on || r.got || !r.collect) continue;
        if (dist3(player.x, player.y, player.z, r.x, r.y, r.z) < r.sc * .98 + .7) {
          r.got = true; r.on = false; count++;
          sfx('pickup');
          if (step === 'play') sfx('happy');
          if (step === 'wake') {
            mood(count < 2 ? 'wonder' : count < 4 ? 'hope' : 'hope');
            sub(['The light pulls you deeper.', 'The dark opens into a wider trench.', 'A shimmer of warm light, then another.', 'Something small is trembling ahead.'][min(count - 1, 3)], 4);
            const next = RINGS.find((r) => r.on && !r.got);
            if (next) {
              target.x = next.x; target.y = next.y; target.z = next.z;
              for (const n of NPCS) if (n.on && n.k === 3) { n.tx = next.x; n.ty = next.y; n.tz = next.z; n.mode = 6; n.spd = 2.6; }
            }
          }
          if (step === 'explore' && count >= 3) { startSharkTask(); }
          else if (step === 'play' && count >= 3) { startFollow(); }
          else if (step === 'wake' && count >= 4) { startBully(); }
          else if (step !== 'free') { progress(count, need); }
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
            const nx = ORBS.find((z) => z.on && !z.got);
            if (nx && step === 'free') { target.x = nx.x; target.y = nx.y; target.z = nx.z; }
          }
        }
      }
    }
    if (step === 'toShark') {
      const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
      if (c && dist3(player.x, player.y, player.z, c.x, c.y, c.z) < 9) promptOn('Play with Chuchudu'); else promptOff();
      if (c && dist3(player.x, player.y, player.z, c.x, c.y, c.z) < 5.5 && (xrSession || mob)) startPlay();
    } else if (step === 'follow') {
      const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
      if (!c) return;
      // he waits for his friend if she lags behind
      c.spd = dist3(player.x, player.y, player.z, c.x, c.y, c.z) < 24 ? 4.2 : 0;
      if (dist3(c.x, c.y, c.z, c.tx, c.ty, c.tz) < 5 && dist3(player.x, player.y, player.z, c.x, c.y, c.z) < 15) ambush();
    } else if (step === 'bully') {
      const c = NPCS.find((n) => n.on && n.k === 1 && n.sc < 1);
      if (!c) return;
      const d = dist3(player.x, player.y, player.z, c.x, c.y, c.z);
      if (d < 6.5) { hold += dt; qCount.textContent = Math.min(3, floor(hold)) + ' / 3'; qCount.dataset.text = qCount.textContent; qBar.style.width = min(1, hold / 3) * 100 + '%'; if (hold > .15) promptOff(); }
      else { hold = 0; qCount.textContent = '0 / 3'; }
      if (hold >= 3) daijoubu();
      // the bullies close in as she stays
      for (const n of NPCS) if (n.on && n.k === 1 && n.sc > 1) { n.rad = max(2.8, 5.5 - hold); n.spd = .55 + hold * .15; }
    } else if (step === 'orcas') {
      let near = false;
      for (const n of NPCS) if (n.on && n.k === 2 && dist3(player.x, player.y, player.z, n.x, n.y, n.z) < 16) near = true;
      if (near) promptOn('Speak to the pod'); else promptOff();
      if (near && xrSession) orcasFollow();
    } else if (step === 'lead') {
      pointAt(act, .98, tmp);
      const d = dist3(player.x, player.y, player.z, tmp[0], tmp[1], tmp[2]);
      if (d < 10) massacre();
    }
  }
  const QTEXT = { explore: 'Swim through the three tides', play: 'Play with Chuchudu — catch the three rings', wake: 'Follow the cyan spirit through the dark' };

  function finish() {
    ended = true; state = 'end';
    qStats.textContent = `Tasks complete · ${(gameTime / 60 | 0)}:${String((gameTime % 60) | 0).padStart(2, '0')} · 9 quiet tides`;
    body.classList.add('qe'); qEnd.classList.add('on'); qEnd.setAttribute('aria-hidden', 'false');
    sfx('victory'); mood('victory');
    if (document.pointerLockElement) document.exitPointerLock();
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
    if (subUntil && gameTime > subUntil) { subUntil = 0; qSub.classList.remove('on'); }
    if (state !== 'play') { promptOff(); return; }
    qAct.textContent = ACTS[act].name;
  }

  // ------------------------------------------------------------------ main tick
  let last = 0;
  function tick(dt) {
    if (!on || paused) return;
    gameTime += dt; actTime += dt; shake = max(0, shake - dt * 2.2);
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
    // a soft hero light keeps the cast readable in the deep water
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
      if (!c || dist3(player.x, player.y, player.z, c.x, c.y, c.z) >= 9) promptOff();
    }
    hudTime += dt;
    if (hudTime > .25) { hudTime = 0; qArrow.style.opacity = ''; }
  }
  const promptOnFlag = () => qPrompt.classList.contains('on');

  // VR: the headset pose owns the view; this only advances the quest and cast.
  function tickXR(dt, pose) {
    if (!on || paused) return;
    gameTime += dt; actTime += dt;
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
      updateNpcs(dt); renderCast();
      if (cine.t >= cine.dur) { const e = cine.end; cine = null; state = 'play'; if (e) e(); }
      return;
    }
    if (state === 'end') { renderCast(); return; }
    updateNpcs(dt);
    if (act === 1) {
      const a = NPCS.find((n) => n.on && n.k === 3);
      if (a) { GRADE[12] = a.x; GRADE[13] = a.y; GRADE[14] = a.z; GRADE[15] = 1.35; }
    } else { GRADE[12] = player.x; GRADE[13] = player.y + 3; GRADE[14] = player.z; GRADE[15] = .95; }
    checkQuest(dt); renderCast();
  }

  // ------------------------------------------------------------------ public
  function start(n) {
    if (on) return;
    sound();
    if (STORY && STORY.on) STORY.stop(false);
    if (document.body.classList.contains('game')) { /* Tide Run is elsewhere */ }
    on = true; paused = false; ended = false; state = 'play'; gameTime = 0; actTime = 0;
    EXPO = 0.7;
    ui(false);
    body.classList.add('q'); if (mob) body.classList.add('touch');
    if (mob) document.documentElement.requestFullscreen?.()?.then(() => screen.orientation.lock('landscape')).catch(() => 0);
    qView.textContent = view ? '1st person' : '3rd person';
    qMute.textContent = muted ? 'Muted' : 'Sound';
    body.classList.remove('qe', 'qp');
    enterAct(n || 0);
    setFade(0, .1);
    gen++;
    if (!mob) capture();
    if (navigator.xr && typeof XRGPUBinding !== 'undefined') navigator.xr.isSessionSupported('immersive-vr').then((ok) => { if (ok) qVr.hidden = false; }).catch(() => {});
  }
  function stop(toMenu) {
    if (!on) return;
    on = false; paused = false; state = 'play'; ended = false; cine = null;
    EXPO = 0.62;
    body.classList.remove('q', 'touch', 'qp', 'qe');
    qEnd.classList.remove('on'); qEnd.setAttribute('aria-hidden', 'true');
    CAST.begin();
    GRADE.fill(0); GRADE[8] = 1; GRADE[10] = 1; GRADE[11] = 1;
    release();
    if (music) music.g.gain.setTargetAtTime(0, AC.currentTime, .5);
    if (document.pointerLockElement) document.exitPointerLock();
    if (toMenu) ui(true); else { ui(false); if (mob) { } else capture(); }
    qSub.classList.remove('on'); qPrompt.classList.remove('on'); qArrow.classList.remove('on');
  }

  return { get on() { return on; }, get paused() { return paused; }, get act() { return act; }, get step() { return step; }, get view() { return view; }, get player() { return player; }, get cam() { return cam; }, get path() { return path; }, get npcs() { return NPCS; }, get rings() { return RINGS; }, get orbs() { return ORBS; }, get target() { return target; }, rockDist, grid: () => ({ OX, OY, OZ, VS, CO, CN, NY }), start, stop, tick, tickXR, interact, pause, resume, toggleView, switchChar, restart };
})();
window.__adv = ADV;
