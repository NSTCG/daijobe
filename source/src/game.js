// ============================================================================
// Tide Run: a small, repeatable rhythm game inside each cutscene
// ============================================================================
// One rule: tap / Space / gaze when the closing ring meets the light. Perfect
// timing and a growing combo multiply the score; three misses end the tide.
// It plays over the live WebGPU scene of the selected chapter, and adds
// camera-passthrough MR and gyro VR-look modes around the same field.
const GAME_TIDES = [
  { name: 'The Sheltered Lagoon', sub: 'Tide I', a: '#8ffff4', b: '#19c3d6', g: '#ffe39a' },
  { name: 'The Coral Reef & Friends', sub: 'Tide II', a: '#ffb7f0', b: '#b06bff', g: '#ffe39a' },
  { name: 'Kelp Forest & Meeting Chuchudu', sub: 'Tide III', a: '#d6ff9a', b: '#54d98c', g: '#ffe39a' },
  { name: 'The Dark Trench Ambush', sub: 'Tide IV', a: '#9fd8ff', b: '#2a6db0', g: '#ffcf7a' },
  { name: 'Empty Abyss & Bioluminescent Axolotl', sub: 'Tide V', a: '#8dfff2', b: '#0f8fa8', g: '#ff9fd8' },
  { name: 'The Water-Mirror of Truth', sub: 'Tide VI', a: '#d8fbff', b: '#4cc9e8', g: '#ffe39a' },
  { name: 'Nine Quiet Tides (Acceptance)', sub: 'Tide VII', a: '#d8b7ff', b: '#8d5ce8', g: '#ffe39a' },
  { name: 'The Golden Dream (Daijoubu yo)', sub: 'Tide VIII', a: '#ffe3a8', b: '#e8a33c', g: '#ffe39a' },
  { name: 'The Orca Reckoning & Open Sea', sub: 'Tide IX', a: '#b7fff0', b: '#2fb8c8', g: '#ffe39a' },
];

const GAME = (() => {
  const elGame = $('game'), elRing = $('gRing'), elCore = $('gCore'), elAura = $('gameAura'), elField = $('gameField');
  const elScore = $('gScore'), elCombo = $('gCombo'), elLives = $('gLives'), elMotes = $('gameMotes');
  const elName = $('gName'), elScene = $('gScene'), elTitle = $('gameTitle'), elHint = $('gHint');
  const elEnd = $('gameEndPanel'), elEndTitle = $('gEndTitle'), elStats = $('gStats');
  const elVR = $('gVR'), elAR = $('gAR'), elXR = $('gXRInfo'), elCam = $('gameCam');
  let on = false, running = false, score = 0, combo = 0, lives = 3, hits = 0, level = 1, period = 1700;
  let t0 = 0, cur = 2.55, scene = 0, raf = 0, camStream = null, vr = false, mr = false;
  let best = +localStorage.getItem('abyssal-tide-best') || 0;

  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  function theme(sc) {
    const t = GAME_TIDES[sc] || GAME_TIDES[0];
    scene = sc;
    elName.textContent = t.name;
    elScene.textContent = t.sub;
    elRing.style.borderColor = t.a;
    elRing.style.boxShadow = `0 0 2.2em ${t.a}99, inset 0 0 2em ${t.b}44`;
    elCore.style.background = `radial-gradient(circle, #fff 0 18%, ${t.a} 36%, ${t.b} 62%, #0a4d6600 74%)`;
    elAura.style.borderColor = `${t.a}33`;
    elAura.style.boxShadow = `0 0 5em ${t.b}22`;
    elGame.style.setProperty('--acc', t.a);
    elGame.style.setProperty('--gold', t.g);
  }
  function hud() {
    elScore.textContent = score;
    elCombo.textContent = '×' + Math.max(1, Math.min(combo, 99));
    elLives.textContent = '● '.repeat(Math.max(0, lives)) + '○ '.repeat(Math.max(0, 3 - lives));
  }
  function newTarget(fast = 1) {
    period = Math.max(430, (1650 - hits * 26) * fast);
    t0 = performance.now();
    cur = 2.55;
    elRing.style.transform = 'translate(-50%, -50%) scale(2.55)';
    elTitle.classList.add('off');
  }
  function burst(perfect) {
    const n = perfect ? 14 : 9;
    for (let i = 0; i < n; i++) {
      const m = document.createElement('i'); m.className = 'mote';
      const a = Math.random() * TAU, d = (perfect ? 80 : 55) + Math.random() * 90;
      m.style.left = '50%'; m.style.top = '50%';
      m.style.setProperty('--mx', Math.cos(a) * d + 'px');
      m.style.setProperty('--my', Math.sin(a) * d + 'px');
      m.style.animationDelay = (Math.random() * 0.12) + 's';
      if (perfect) m.style.background = '#ffe39a';
      elMotes.appendChild(m);
      setTimeout(() => m.remove(), 1300);
    }
  }
  function end(msg) {
    running = false;
    if (score > best) { best = score; localStorage.setItem('abyssal-tide-best', best); }
    elEndTitle.textContent = msg || 'Tide complete';
    elStats.innerHTML = `${score} points · ${hits} tides caught · best <b>${best}</b>`;
    document.body.classList.add('gameover');
    cancelAnimationFrame(raf);
  }
  function miss() {
    if (!running) return;
    lives--; combo = 0; hud();
    elField.classList.remove('miss'); void elField.offsetWidth; elField.classList.add('miss');
    if (navigator.vibrate) navigator.vibrate(30);
    if (lives <= 0) end('The tide went quiet'); else newTarget(1.04);
  }
  function hit() {
    const perfect = cur >= 0.86 && cur <= 1.12;
    combo++; hits++;
    score += Math.round((perfect ? 25 : 12) * Math.min(combo, 8));
    hud(); burst(perfect);
    elRing.classList.remove('hit'); void elRing.offsetWidth; elRing.classList.add('hit');
    if (navigator.vibrate) navigator.vibrate(perfect ? 12 : 8);
    if (hits % 10 === 0) { level++; elField.style.filter = `hue-rotate(${(level - 1) * 22}deg)`; }
    newTarget();
  }
  function tap() {
    if (!on) return;
    if (!running) return;
    if (cur >= 0.78 && cur <= 1.38) hit(); else miss();
  }
  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const e = (now - t0) / period;
    cur = clamp(2.55 - (2.55 - 0.4) * e, 0.4, 2.55);
    elRing.style.transform = `translate(-50%, -50%) scale(${cur})`;
    if (e > 1.18) miss();
  }
  function reset() {
    score = 0; combo = 0; lives = 3; hits = 0; level = 1;
    document.body.classList.remove('gameover');
    elField.style.filter = '';
    hud(); newTarget(1);
  }
  function run() {
    if (running) return;
    running = true; reset();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  }
  function start(sc = 0, keepFilm = false) {
    theme(clamp(sc | 0, 0, 8));
    if (!STORY.on) STORY.start();
    STORY.seek((FILM_SCENES[scene] ? FILM_SCENES[scene].start : 0) + 1.5);
    STORY.pause();
    on = true;
    document.body.classList.add('game');
    elGame.setAttribute('aria-hidden', 'false');
    if (mob) document.documentElement.requestFullscreen?.()?.then(() => screen.orientation?.lock?.('landscape')).catch(() => 0);
    if (keepFilm) document.body.classList.add('game-from-film');
    run();
  }
  function leaveFilm() {
    on = false;
    document.body.classList.remove('game', 'gameover', 'game-from-film', 'mr', 'vr');
    elGame.setAttribute('aria-hidden', 'true');
    stopCam();
    if (STORY.on) {
      STORY.seek((FILM_SCENES[scene] ? FILM_SCENES[scene].start : 0) + 0.2);
      STORY.pause();
    } else STORY.start();
  }
  function menu() {
    on = false;
    document.body.classList.remove('game', 'gameover', 'game-from-film', 'mr', 'vr');
    elGame.setAttribute('aria-hidden', 'true');
    stopCam();
    STORY.stop(true);
  }
  function stopCam() {
    if (camStream) { for (const tr of camStream.getTracks()) tr.stop(); camStream = null; }
    elCam.srcObject = null; mr = false;
    document.body.classList.remove('mr');
    elAR.classList.remove('on');
    elCam.style.display = 'none';
  }
  async function toggleMR() {
    if (mr) { stopCam(); return; }
    if (!navigator.mediaDevices?.getUserMedia) { elXR.textContent = 'MR camera not available here'; return; }
    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      elCam.srcObject = camStream; await elCam.play().catch(() => 0);
      document.body.classList.add('mr'); mr = true; elAR.classList.add('on');
      elXR.textContent = 'MR camera on · tap the tide';
    } catch (e) { elXR.textContent = 'MR camera blocked · using VR look'; }
  }
  async function toggleVR() {
    if (vr) {
      vr = false; document.body.classList.remove('vr'); elVR.classList.remove('on');
      if (document.fullscreenElement) document.exitFullscreen().catch(() => 0);
      window.removeEventListener('deviceorientation', orient);
      return;
    }
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.();
      if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
        const p = await DeviceOrientationEvent.requestPermission(); if (p !== 'granted') throw 0;
      }
      window.addEventListener('deviceorientation', orient);
      vr = true; document.body.classList.add('vr'); elVR.classList.add('on');
      elXR.textContent = 'VR look on · tilt to aim, tap to catch';
    } catch (e) { elXR.textContent = 'VR look needs motion permission on this device'; }
  }
  function orient(e) {
    const gx = clamp((e.gamma || 0) / 40, -1, 1), gy = clamp(((e.beta || 0) - 45) / 45, -1, 1);
    elField.style.translate = (gx * 3) + 'vmin ' + (gy * 2) + 'vmin';
  }
  // XR capability: report honestly; the game itself runs in VR-look / MR camera on any browser
  if (navigator.xr) {
    navigator.xr.isSessionSupported('immersive-vr').then((ok) => {
      elXR.textContent = ok ? 'WebXR headset ready · use VR look here' : 'No headset session · VR look + MR camera';
    }).catch(() => { elXR.textContent = 'VR look + MR camera'; });
  } else elXR.textContent = 'VR look + MR camera · no WebXR';

  $('playGame').onclick = () => start(0);
  $('filmGame').onclick = () => start(STORY.sceneIndex | 0, true);
  $('gStart').onclick = () => run();
  $('gAgain').onclick = () => run();
  $('gFilm').onclick = leaveFilm;
  $('gMenu').onclick = menu;
  $('gExit').onclick = menu;
  elVR.onclick = toggleVR;
  elAR.onclick = toggleMR;
  elGame.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; e.preventDefault(); tap(); }, { passive: false });
  addEventListener('keydown', (e) => {
    if (!document.body.classList.contains('game')) return;
    if (e.code === 'Space') { e.preventDefault(); e.stopImmediatePropagation(); if (running) tap(); else run(); }
    else if (e.code === 'Escape' && document.body.classList.contains('game')) { e.preventDefault(); e.stopImmediatePropagation(); leaveFilm(); }
  }, true);
  addEventListener('mousemove', (e) => {
    if (!document.body.classList.contains('game')) return;
    const nx = (e.clientX / innerWidth - .5), ny = (e.clientY / innerHeight - .5);
    if (!vr) elField.style.translate = (nx * 1.4) + 'vmin ' + (ny * 1.0) + 'vmin';
  }, { passive: true });

  return { start, tap, get score() { return score; }, get best() { return best; } };
})();
window.__game = GAME;
