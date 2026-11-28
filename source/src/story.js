// ============================================================================
// Nine Quiet Tides - the film from story/story.html, staged in the garden
// ============================================================================
// A 2:18, nine-scene cinematic told with this scene's own camera and cast: the
// manta rays are the rays, the reef fish are the reef, the dark trench and the
// purple grotto are the nine tides. The narration is the film's subtitle track.
// (The old Three.js cutscene built its own reef, shark and characters; this
// rebuild keeps its writing and shot list but plays them inside the WebGPU world.)

const FILM_DUR = 138.0;

// shorthand: POSE(i) is a preset viewpoint (position + look-at, already dropped to the local seabed),
// FLYP(i) is a node of the 60 s fly-through path the world generator keeps clear of rock.
const POSE = (i) => [POSES[i][0], POSES[i][1], POSES[i][2], POSES[i][3], POSES[i][4], POSES[i][5]];
const FLYP = (i) => [FLY[i * 6], FLY[i * 6 + 1], FLY[i * 6 + 2], FLY[i * 6 + 3], FLY[i * 6 + 4], FLY[i * 6 + 5]];
const SH = (a, b, w = 1) => ({ a, b, w, w0: 0, w1: 0 });
// per-scene grade: wcol rgba, scol rgba, atmo x/y/z/w, then two point lights (xyz, intensity)
const GR = (w, s, a, l0, l1) => { const g = new Float32Array(20); g.set(w, 0); g.set(s, 4); g.set(a, 8); if (l0) g.set(l0, 12); if (l1) g.set(l1, 16); return g; };

const FILM_SCENES = (() => {
  const P0 = POSE(0), P1 = POSE(1), P3 = POSE(3), P5 = POSE(5);
  const F0 = FLYP(0), F4 = FLYP(4), F5 = FLYP(5), F6 = FLYP(6), F8 = FLYP(8), F9 = FLYP(9), F10 = FLYP(10), F11 = FLYP(11), F12 = FLYP(12);
  // a shot endpoint relative to a preset viewpoint: d = camera offset, t = look-at offset
  const at = (p, dx, dy, dz, tx = 0, ty = 0, tz = 0) => [p[0] + dx, p[1] + dy, p[2] + dz, p[3] + tx, p[4] + ty, p[5] + tz];
  return [
    {
      n: 'I', name: 'The Sheltered Lagoon', dur: 16, g: 'lagoon', notes: [293.66, 369.99, 440],
      gr: GR([0.30, 0.72, 0.95, 0.12], [1, 1, 0.90, 0.08], [1, 0, 1, 1]),
      shots: [
        SH(F0, FLYP(2), 1.15),
        SH(at(P0, 4, -0.6, 11, 18, 16, 52), at(P0, 6, 3.1, 23, 20, 28, 62), 0.85),
      ],
    },
    {
      n: 'II', name: 'The Coral Reef & Friends', dur: 16, g: 'reef', notes: [329.63, 415.30, 493.88],
      gr: GR([0.52, 0.42, 0.90, 0.20], [1, 0.85, 1, 0.15], [1, 0.05, 1, 1]),
      shots: [
        SH(P3, at(P3, 5, 0.7, 11, 0, 2, 7)),
        SH(at(P3, 5, 1.3, 18, 2, 4, 4), at(P3, 8, 2.0, 24, 4, 10, 12)),
      ],
    },
    {
      n: 'III', name: 'Kelp Forest & Meeting Chuchudu', dur: 15, g: 'kelp', notes: [369.99, 440, 554.37],
      gr: GR([0.30, 0.70, 0.45, 0.15], [1, 0.95, 0.75, 0.12], [1, 0, 1, 1]),
      shots: [
        SH(F11, F12),
        SH(F12, [-20, -35, -99, 0, -12, -116]),
      ],
    },
    {
      n: 'IV', name: 'The Dark Trench Ambush', dur: 15, g: 'trench', notes: [146.83, 174.61, 138.59],
      gr: GR([0.04, 0.10, 0.26, 0.40], [0.55, 0.80, 1, 0.20], [1.2, 0, 0.8, 1.15]),
      shots: [
        SH([20, -38, -34, 0, -40, -34], [12, -38.5, -34, 0, -42, -34]),
        SH([12, -39, -34, -4, -44, -34], [-6, -40, -34, -20, -46, -34]),
      ],
    },
    {
      n: 'V', name: 'Empty Abyss & Bioluminescent Axolotl', dur: 15, g: 'abyss', notes: [220.0, 293.66, 440.0],
      gr: GR([0.02, 0.08, 0.25, 0.50], [0.4, 0.90, 1, 0.20], [1.25, 0, 0.6, 1.3]),
      shots: [
        SH([10, -32, -58, 0, -36, -82], [4, -30, -74, 0, -22, -96]),
        SH([0, -29, -82, 2, -20, -102], [-4, -24, -92, 4, -12, -112]),
      ],
    },
    {
      n: 'VI', name: 'The Water-Mirror of Truth', dur: 17, g: 'mirror', notes: [392.0, 523.25, 659.25],
      gr: GR([0.25, 0.75, 1, 0.25], [1, 1, 1, 0.10], [0.9, 0, 1.15, 0.95]),
      shots: [
        SH([-14, -38, -96, 0, -20, -108], [-8, -36, -100, 0, -6, -110]),
        SH([-4, -33, -102, 2, -2, -106], [4, -28, -102, 8, -2, -100]),
      ],
    },
    {
      n: 'VII', name: 'Nine Quiet Tides (Acceptance)', dur: 13, g: 'tides', notes: [261.63, 392.0, 523.25, 659.25],
      gr: GR([0.48, 0.38, 0.95, 0.25], [1, 0.90, 1, 0.15], [1, 0.04, 1, 1]),
      shots: [
        SH(P5, at(P5, 1, 1.2, 10, 0, 5, 4)),
        SH([6, P5[1] + 2.2, 82, 4, -18, 110], [7, P5[1] + 3.2, 94, 5, -12, 116]),
      ],
    },
    {
      n: 'VIII', name: 'The Golden Dream (Daijoubu yo)', dur: 16, g: 'dream', notes: [293.66, 369.99, 440.0, 587.33],
      gr: GR([0.72, 0.55, 0.32, 0.25], [1, 0.82, 0.5, 0.30], [0.9, 0.02, 1.1, 0.9], null, [60, -26, 6, 1.3]),
      shots: [
        SH([44, -29, 32, 60, -23, 8], [50, -26, 24, 60, -22, 4]),
        SH([54, -27, 26, 60, -22, 6], [58, -26, 20, 62, -20, -2]),
      ],
    },
    {
      n: 'IX', name: 'The Orca Reckoning & Open Sea', dur: 15, g: 'open', notes: [196.0, 293.66, 392.0, 587.33],
      gr: GR([0.38, 0.82, 0.80, 0.18], [1, 0.92, 0.75, 0.15], [0.9, 0, 1.15, 0.95]),
      shots: [
        SH([60, -18, 18, 90, -12, 34], [66, -12, 2, 96, -6, 20]),
        SH([68, -8, -8, 96, -2, 6], [72, -4, -18, 104, 0, -6]),
      ],
    },
  ];
})();

// narration, verbatim from story/story.html
const FILM_SUBS = [
  { s: 0.8, e: 5.8, t: 'Her parents never let her leave the shallow lagoon. “The open sea is too dangerous.”' },
  { s: 6.4, e: 11.2, t: 'Determined to prove she could survive on her own, she waited for a quiet moment...' },
  { s: 11.7, e: 15.5, t: '...and defiantly slipped past the coral ridge into the open blue.' },
  { s: 16.8, e: 21.8, t: 'Beyond the shallows, the reef was alive with color and new friends—' },
  { s: 22.3, e: 27.0, t: 'A waving starfish, schooling Bar Jacks, Pilot Fish, darting Cleaner Wrasses, and a goofy shrimp.' },
  { s: 27.5, e: 31.6, t: 'They welcomed her warmly—but warned her: “Never go near the dark trench… or the sharks.”' },
  { s: 32.8, e: 39.0, t: 'Yet in a sunlit kelp clearing, she met a tiny, shy baby hammerhead everyone told her to fear.' },
  { s: 39.6, e: 46.2, t: 'He was gentle and lonely. Ignoring every warning, they played together and became best friends.' },
  { s: 48.0, e: 54.4, t: 'She didn’t know the older hammerheads bullied him into luring prey to their nest...' },
  { s: 55.0, e: 59.8, t: 'One sharp pain on her neck… and everything went quiet.' },
  { s: 63.0, e: 68.8, t: 'When she woke up, the ocean was dark and empty. Her neck ached, and all she wanted was home.' },
  { s: 69.5, e: 76.2, t: 'A glowing cyan spirit descended from the abyss, gently guiding her through the silent deep.' },
  { s: 78.0, e: 84.0, t: 'Through a shimmering water-mirror, she saw her parents weeping—and realized she was never going home.' },
  { s: 84.7, e: 88.8, t: 'At first, betrayal burned. Then the ripples cleared...' },
  { s: 89.3, e: 93.5, t: 'Her friend wasn’t a monster. He was a prisoner, bruised and drowning in guilt.' },
  { s: 95.0, e: 100.6, t: 'The stormy waters softened into nine quiet tides of glowing light.' },
  { s: 101.2, e: 106.4, t: 'Letting go of her anger, she found quiet peace—and asked for one last farewell.' },
  { s: 108.0, e: 112.6, t: 'At the final tide, she visited his dream, glowing in serene golden light.' },
  { s: 113.1, e: 122.4, t: '“Daijoubu yo… It’s okay. I had a good life. I hope you find one too.”', gold: true },
  { s: 123.8, e: 130.0, t: 'Freed from his guilt, he led the grieving Orcas straight into the dark hammerhead nest.' },
  { s: 130.6, e: 136.8, t: 'Carrying her memory, he swam into the sunlit open sea—to explore the world for both of them.' },
];

// cumulative shot weights and scene clock, so a scene's shots share its duration in proportion to `w`
let filmClock = 0;
for (const sc of FILM_SCENES) {
  sc.start = filmClock; filmClock += sc.dur; sc.end = filmClock;
  let w = 0;
  for (const sh of sc.shots) { sh.w0 = w; w += sh.w; sh.w1 = w; }
  sc.wsum = w;
}

// The cast, per scene, placed in camera space: forward / right / up metres at the
// start of the scene, then optional drift (df, ds, du), bob (w) and spin (turns).
// k: 0 ray, 1 hammerhead, 2 orca, 3 axolotl spirit. hd is heading relative to the
// camera (180 faces the lens); tint multiplies the material colour.
// The animated vector cast, per scene, in screen space: [kind, x%, y%, scale, flip, class].
// The 3D cast experiment is off (CAST is null); these sprites carry the story.
const C2 = (k, x, y, s, f = 0, c = '') => ({ k, x, y, s, f, c });
const FILM_CAST2 = [
  [C2('ray', 28, 42, 1.0, 1, 'ghost'), C2('ray', 72, 38, 1.05, 0, 'ghost'), C2('ray', 50, 56, 0.82)],
  [C2('ray', 46, 57, 0.8, 1), C2('ray', 23, 46, 0.62, 0, 'ghost'), C2('ray', 75, 49, 0.66, 1, 'ghost')],
  [C2('ray', 36, 53, 0.88, 0), C2('hammer', 64, 49, 1.0, 1)],
  [C2('hammer', 18, 31, 1.05, 0, 'dark'), C2('hammer', 80, 28, 1.12, 1, 'dark'), C2('ray', 44, 60, 0.72, 1, 'dark'), C2('hammer', 59, 54, 0.9, 1)],
  [C2('ray', 35, 60, 0.78, 1, 'ghost'), C2('axolotl', 60, 44, 1.0, 0)],
  [C2('ray', 34, 25, 0.95, 0, 'ghost'), C2('ray', 66, 23, 0.95, 1, 'ghost'), C2('ray', 48, 58, 0.82, 1)],
  [C2('ray', 50, 50, 0.94, 0, 'gold')],
  [C2('ray', 41, 55, 0.86, 0, 'gold'), C2('hammer', 61, 53, 0.98, 1, 'gold')],
  [C2('orca', 20, 30, 1.25, 0, 'dark'), C2('orca', 80, 26, 1.35, 1, 'dark'), C2('ray', 45, 59, 0.78, 0), C2('hammer', 57, 55, 0.9, 1)],
];
const CAST_SVG = {
  ray: { sym: 'c-ray', vb: '0 0 460 280' }, hammer: { sym: 'c-hammer', vb: '0 0 500 260' },
  orca: { sym: 'c-orca', vb: '0 0 560 280' }, axolotl: { sym: 'c-axolotl', vb: '0 0 320 280' },
};
const A = (k, f, s, u, sc, hd, tint = [1, 1, 1], o = {}) => ({ k, f, s, u, sc, hd: hd * PI / 180, tint, ...o });
const FILM_CAST = [
  // I - the lagoon: two parents and the small ray who slips away
  [A(0, 14, -4.2, 1.6, 1.0, 62, [1, 1, 1], { df: 1.2, w: 0.5, sf: 0.4, ph: 0.1 }),
   A(0, 15.5, 3.8, 2.0, 1.05, 118, [1, 1, 1], { df: 0.8, w: 0.4, sf: 0.3, ph: 0.4 }),
   A(0, 7.5, -1.0, 0.3, 0.38, 196, [1, 1, 1], { df: 3.2, ds: 3.0, w: 0.4, sf: 0.5, ph: 0.2, spin: 0.12 })],
  // II - the reef: the young ray among three new friends
  [A(0, 8.5, 0.4, 0.2, 0.38, 160, [1, 1, 1], { df: 1.4, w: 0.35, sf: 0.5, ph: 0.15 }),
   A(0, 11, -4.6, 0.8, 0.32, 60, [0.9, 1, 1], { df: 1.0, w: 0.5, sf: 0.35, ph: 0.3 }),
   A(0, 13, 4.4, 1.2, 0.34, 120, [1, 0.95, 1], { df: 0.6, w: 0.4, sf: 0.3, ph: 0.6 })],
  // III - the kelp clearing: meeting Chuchudu, the shy baby hammerhead
  [A(0, 5.5, -1.0, -2.5, 1.2, 200, [1, 1, 1], {}),
   A(1, 8.0, 2.0, -2.2, 1.6, 250, [1, 1, 1], {})],
  // IV - the trench: the bullies circle while one lunges
  [A(0, 6.5, -0.8, -1.6, 0.38, 25, [0.7, 0.8, 0.95], { df: 0.6, w: 0.2, ph: 0.2 }),
   A(1, 9.5, 1.4, 0.8, 0.62, 205, [1, 1, 1], { df: 1.0, w: 0.25 }),
   A(1, 17, -5.2, 2.5, 1.55, 70, [0.8, 0.85, 0.9], { spin: 0.20, w: 0.5, sf: 0.25 }),
   A(1, 19, 5.4, 3.2, 1.65, 120, [0.8, 0.85, 0.9], { spin: -0.18, w: 0.4, sf: 0.3 }),
   A(1, 14, 0.2, 5.0, 1.55, 90, [0.75, 0.8, 0.9], { df: -7.0, du: -3.0, spin: 0.08 })],
  // V - the abyss: the exhausted ray and the glowing axolotl spirit
  [A(0, 6.5, -1.4, -2.4, 0.38, 35, [0.8, 0.9, 1], { w: 0.3, sf: 0.3, ph: 0.2 }),
   A(3, 8.5, 0.4, 0.1, 0.55, 200, [0.7, 1, 1], { df: 1.2, w: 0.35, sf: 0.3, ph: 0.5 })],
  // VI - the water-mirror: the parents far above, the ray below
  [A(0, 8, -0.5, -0.7, 0.38, 200, [1, 1, 1], { w: 0.2 }),
   A(0, 19, -4.0, 4.0, 1.05, 200, [0.85, 0.95, 1], { w: 0.25 }),
   A(0, 22, 4.0, 5.0, 1.05, 200, [0.85, 0.95, 1], { w: 0.2 })],
  // VII - nine quiet tides: the ray rising through the light
  [A(0, 6.5, 0, -1.6, 0.4, 195, [1, 1, 1], { du: 6.5, w: 0.3, sf: 0.25, spin: 0.12 })],
  // VIII - the golden dream: the two friends together
  [A(0, 8, -1.5, 0, 0.4, 15, [1, 0.9, 0.65], { w: 0.25, sf: 0.25 }),
   A(1, 8, 1.5, 0.35, 0.62, 338, [1, 0.92, 0.7], { w: 0.25, sf: 0.25 })],
  // IX - the reckoning: orcas cross behind, the two rise into the light
  [A(2, 21, -9.5, 2.0, 2.0, 72, [1, 1, 1], { ds: 15, w: 0.15 }),
   A(2, 26, 8.5, 4.0, 2.2, 108, [1, 1, 1], { ds: -13, w: 0.15 }),
   A(1, 8.5, 1.4, -1.0, 0.6, 20, [1, 0.95, 0.85], { du: 5, w: 0.25 }),
   A(0, 8.5, -1.4, -1.0, 0.4, 20, [0.8, 0.95, 1], { du: 5, w: 0.25 })],
];

STORY = (() => {
  const elFilm = $('film'), elSub = $('filmSub'), elScene = $('filmScene'), elTime = $('filmTime'), elPos = $('filmPos');
  const elChapNo = $('filmChapNo'), elChap = $('filmChapter'), elChapNum = $('filmChapNum'), elChapName = $('filmChapName');
  const elProg = $('filmProg'), elPlay = $('filmPlay'), elTrack = $('filmTrack'), elMute = $('filmMute');
  const elFlash = $('filmFlash'), elCast = $('castLayer');
  const castPool = [];
  let on = false, playing = false, t = 0, sceneIdx = -1, subIdx = -2, uiTimer = 0, lastUI = -9, introOn = false, scrub = false;
  // a short dip to black on every cut, so the film edits feel deliberate
  const flash = (v = 0.7, ms = 620) => elFlash?.animate([{ opacity: v }, { opacity: 0 }], { duration: ms, easing: 'ease-out' });

  const sceneAt = (x) => {
    for (let i = FILM_SCENES.length - 1; i >= 0; i--) if (x >= FILM_SCENES[i].start) return i;
    return 0;
  };
  const clock = (x) => `${(x / 60) | 0}:${String((x % 60) | 0).padStart(2, '0')}`;
  // a six-note cue on each cut, in the same D-major world as the ambience
  function cue(notes) {
    if (!AC || !OUT || muted) return;
    const t0 = AC.currentTime + 0.06;
    for (let i = 0; i < notes.length; i++) {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = i & 1 ? 'sine' : 'triangle';
      o.frequency.value = notes[i];
      const s = t0 + i * 0.34, e = s + 3.6;
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(0.05, s + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0006, e);
      o.connect(g); g.connect(OUT);
      o.start(s); o.stop(e + 0.05);
    }
  }
  function castSlot(j, spec) {
    let el = castPool[j];
    if (!el) { el = document.createElement('div'); el.className = 'cast'; elCast.appendChild(el); castPool[j] = el; }
    const svg = CAST_SVG[spec.k];
    if (el.dataset.k !== spec.k) {
      el.dataset.k = spec.k;
      el.innerHTML = '<div class="cast-in"><svg viewBox="' + svg.vb + '" aria-hidden="true"><use href="#' + svg.sym + '"/></svg></div>';
    }
    el.className = 'cast on' + (spec.c ? ' ' + spec.c : '');
    el.style.left = spec.x + '%'; el.style.top = spec.y + '%';
    el.style.transform = 'translate(-50%, -50%) scale(' + spec.s + ')';
    el.style.setProperty('--bob', (5.4 + (j % 4) * 0.9) + 's');
    el.style.setProperty('--delay', (-j * 0.7) + 's');
    const inn = el.firstElementChild;
    if (inn) inn.style.scale = spec.f ? '-1 1' : '1 1';
  }
  function placeCast(i) {
    const list = FILM_CAST2[i] || [];
    for (let j = 0; j < castPool.length; j++) castPool[j].classList.remove('on');
    for (let j = 0; j < list.length; j++) castSlot(j, list[j]);
  }
  function chapter(sc, initial) {
    elChapNum.textContent = sc.n;
    elChapName.textContent = sc.name;
    if (initial) { elChap.classList.remove('on'); return; }
    elChap.classList.remove('on'); void elChap.offsetWidth; elChap.classList.add('on');
  }
  function enter(i, initial) {
    sceneIdx = i;
    const sc = FILM_SCENES[i];
    elFilm.dataset.g = sc.g;
    elScene.textContent = sc.name;
    elChapNo.textContent = sc.n;
    chapter(sc, initial || (i === 0 && t < 7.2));
    GRADE.set(sc.gr);
    placeCast(i);
    if (!initial) { cue(sc.notes); flash(); }
  }
  // the shot under local scene time; writes six numbers into CP (no allocation per frame)
  const CP = new Float64Array(6);
  function camAt(sc, lt) {
    const x = Math.min(Math.max(lt / sc.dur, 0), 1) * sc.wsum;
    let sh = sc.shots[sc.shots.length - 1], w0 = sh.w0;
    for (let i = 0; i < sc.shots.length; i++) if (x <= sc.shots[i].w1) { sh = sc.shots[i]; w0 = sh.w0; break; }
    const u = sh.w > 0 ? Math.min(Math.max((x - w0) / sh.w, 0), 1) : 0, e = u * u * (3 - 2 * u);
    for (let k = 0; k < 6; k++) CP[k] = sh.a[k] + (sh.b[k] - sh.a[k]) * e;
  }
  function updateSub() {
    let k = -1;
    for (let i = 0; i < FILM_SUBS.length; i++) if (t >= FILM_SUBS[i].s && t < FILM_SUBS[i].e) { k = i; break; }
    if (k === subIdx) return;
    subIdx = k;
    if (k < 0) elSub.classList.remove('on');
    else {
      elSub.textContent = FILM_SUBS[k].t;
      elSub.classList.toggle('gold', !!FILM_SUBS[k].gold);
      elSub.classList.add('on');
    }
  }
  function updateHud() {
    elTime.textContent = `${clock(t)} / 2:18`;
    elPos.textContent = clock(t);
    elProg.style.transform = `scaleX(${(t / FILM_DUR).toFixed(4)})`;
  }
  function wake() {
    if (!on) return;
    elFilm.classList.add('ui');
    clearTimeout(uiTimer);
    uiTimer = setTimeout(() => { if (on && !scrub) elFilm.classList.remove('ui'); }, 2800);
  }
  function end() {
    playing = false; t = FILM_DUR;
    elFilm.classList.add('end');
    elPlay.textContent = 'Replay';
    cue([293.66, 369.99, 440.0, 587.33, 739.99]);
    updateHud();
  }
  function start() {
    sound();
    if (menu) ui(false);
    release();
    F[VX] = F[VY] = F[VZ] = 0;
    on = true; playing = true; t = 0; sceneIdx = -1; subIdx = -2; introOn = false; lastUI = -9;
    body.classList.add('f');
    elFilm.classList.remove('end', 'intro');
    elFilm.setAttribute('aria-hidden', 'false');
    elSub.textContent = ''; elSub.classList.remove('on', 'gold');
    elScene.textContent = FILM_SCENES[0].name;
    elChapNo.textContent = FILM_SCENES[0].n;
    elPlay.textContent = 'Pause';
    elMute.textContent = muted ? 'Muted' : 'Sound';
    GRADE.set(FILM_SCENES[0].gr);
    flash(1, 1100);
    enter(0, true);
    updateSub(); updateHud();
    wake();
  }
  function stop(toMenu = true) {
    if (!on) return;
    on = false; playing = false;
    elFilm.classList.remove('ui', 'intro', 'end');
    elFilm.setAttribute('aria-hidden', 'true');
    body.classList.remove('f');
    if (CAST) CAST.begin();
    for (const el of castPool) el.classList.remove('on');
    // back to the free-swim look: no tint, no story lights
    GRADE.fill(0); GRADE[8] = 1; GRADE[10] = 1; GRADE[11] = 1;
    F[VX] = F[VY] = F[VZ] = 0;
    release();
    if (toMenu) ui(true);
    else { ui(false); if (!mob) capture(); }
  }
  function toggle() {
    if (!on) return;
    if (t >= FILM_DUR) { seek(0); playing = true; elFilm.classList.remove('end'); elPlay.textContent = 'Pause'; wake(); return; }
    playing = !playing;
    elPlay.textContent = playing ? 'Pause' : 'Play';
    wake();
  }
  function pause() { if (playing) { playing = false; elPlay.textContent = 'Play'; } }
  function seek(x) {
    t = Math.min(Math.max(x, 0), FILM_DUR);
    if (t >= 7.2) { introOn = false; elFilm.classList.remove('intro'); }
    if (t < FILM_DUR) elFilm.classList.remove('end');
    const i = sceneAt(t);
    if (i !== sceneIdx) enter(i, false);
    subIdx = -2; updateSub(); updateHud();
    if (t >= FILM_DUR) end();
  }
  function jump(dir) {
    if (!on) return;
    const i = Math.min(Math.max(sceneAt(t) + dir, 0), FILM_SCENES.length - 1);
    seek(FILM_SCENES[i].start + 0.01);
    wake();
  }
  function frac(e) {
    const r = elTrack.getBoundingClientRect();
    return Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1) * FILM_DUR;
  }

  // transport
  $('playFilm').onclick = start;
  $('filmExit').onclick = () => stop(true);
  elPlay.onclick = toggle;
  $('filmPrev').onclick = () => jump(-1);
  $('filmNext').onclick = () => jump(1);
  elMute.onclick = () => { if (!AC) sound(); mute(); elMute.textContent = muted ? 'Muted' : 'Sound'; wake(); };
  $('filmAgain').onclick = () => { elFilm.classList.remove('end'); seek(0); playing = true; elPlay.textContent = 'Pause'; wake(); };
  $('filmSwim').onclick = () => stop(false);
  elTrack.addEventListener('pointerdown', (e) => {
    if (!on || !e.isPrimary) return;
    scrub = true; elTrack.setPointerCapture(e.pointerId); seek(frac(e)); e.preventDefault();
  });
  elTrack.addEventListener('pointermove', (e) => { if (scrub) seek(frac(e)); });
  const unscrub = () => { scrub = false; wake(); };
  elTrack.addEventListener('pointerup', unscrub);
  elTrack.addEventListener('pointercancel', unscrub);
  addEventListener('mousemove', wake, { passive: true });
  // touch: tapping the bars or the lower third shows the controls again
  addEventListener('pointerdown', wake, { passive: true });
  addEventListener('keydown', (e) => {
    if (!on) return;
    if (e.code === 'Space') { e.preventDefault(); toggle(); }
    else if (e.code === 'ArrowRight') { e.preventDefault(); jump(1); }
    else if (e.code === 'ArrowLeft') { e.preventDefault(); jump(-1); }
    else if (e.code === 'Escape') { e.preventDefault(); stop(true); }
    else if (e.code === 'KeyM') { elMute.onclick(); }
    else if (e.code === 'KeyH') { /* let the stats overlay through */ }
    wake();
  });

  return {
    get on() { return on; },
    get time() { return t; },
    get sceneIndex() { return sceneIdx; },
    get cam() { return [F[CX], F[CY], F[CZ], F[YAW], F[PIT]]; },
    get audioState() { return AC ? AC.state : null; },
    get muted() { return muted; },
    seek,
    pause,
    jump,
    tick(dt) {
      if (!on) return;
      if (playing) { t += dt; if (t >= FILM_DUR) end(); }
      const i = sceneAt(t);
      if (i !== sceneIdx) enter(i, false);
      const sc = FILM_SCENES[i];
      camAt(sc, t - sc.start);
      // a little hand-held buoyancy, so the camera feels alive rather than on rails
      lookAt(CP[0] + Math.sin(t * 0.37 + i) * 0.07, CP[1] + Math.sin(t * 0.55 + i * 1.7) * 0.09 + Math.sin(t * 0.23 + i) * 0.05, CP[2] + Math.cos(t * 0.31 + i * 0.7) * 0.07, CP[3], CP[4], CP[5]);
      // place the cast in camera space, so every scene is framed around its characters
      if (CAST) {
        CAST.begin();
        const list = FILM_CAST[i], p = (t - sc.start) / sc.dur;
        const cp2 = cos(F[PIT]), syw = sin(F[YAW]), cyw = cos(F[YAW]), fyp = sin(F[PIT]);
        const fx = cp2 * syw, fy = fyp, fz = -cp2 * cyw, rx = cyw, rz = syw;
        const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
        for (let j = 0; j < list.length; j++) {
          const a = list[j], wob = a.w || 0, ph = (a.ph || 0) * TAU;
          const f = a.f + (a.df || 0) * p + wob * sin(TAU * p * (a.sf || 1) + ph);
          const s = a.s + (a.ds || 0) * p + wob * sin(TAU * p * (a.sf || 1) + ph + 1.7);
          const u = a.u + (a.du || 0) * p;
          const yaw = F[YAW] + a.hd + (a.spin || 0) * p * TAU;
          CAST.add(a.k, F[CX] + fx * f + rx * s + ux * u, F[CY] + fy * f + uy * u, F[CZ] + fz * f + rz * s + uz * u,
            yaw, a.sc, a.sc, a.sc, ph + i * 1.7, a.tint[0], a.tint[1], a.tint[2]);
        }
        CAST.flush();
      }
      // the axolotl spirit: a cyan point light gliding just ahead of the camera in the abyss
      if (i === 4) {
        GRADE[12] = CP[0] + (CP[3] - CP[0]) * 0.26;
        GRADE[13] = CP[1] + (CP[4] - CP[1]) * 0.26 - 1.4;
        GRADE[14] = CP[2] + (CP[5] - CP[2]) * 0.26;
        GRADE[15] = 1.7;
      }
      updateSub();
      if (t - lastUI > 0.12) { updateHud(); lastUI = t; }
      if (!introOn && t < 7.2) { introOn = true; elFilm.classList.add('intro'); }
      else if (introOn && t >= 7.2) { introOn = false; elFilm.classList.remove('intro'); }
    },
    start,
    stop,
  };
})();

// a small handle for debugging and for the screenshot checks in tools/filmcheck.mjs
window.__film = STORY;
