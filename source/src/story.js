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

// The cast, per scene, in the stage frame of that scene: f is metres in front of
// the camera at the middle of the scene, s metres to its right, u metres up. The
// offsets are baked into world space when the scene starts, so the actors stay put
// while the camera flies past them: that parallax is what makes them read as 3D.
// k: 0 ray, 1 hammerhead, 2 orca, 3 axolotl. hd is heading relative to the camera
// (180 faces the lens); sc is the mesh scale, so a child is the same adult mesh at
// a smaller scale. df/ds/du drift over the scene; w is the idle sway; spin turns;
// tint multiplies the material; glow adds self-light. No sprites are used.
const A = (k, f, s, u, sc, hd, tint = [1, 1, 1], o = {}) => ({ k, f, s, u, sc, hd: hd * PI / 180, tint, ...o });
const SC_RAY = 1.9, SC_RAY_KID = 0.72, SC_HAM = 1.7, SC_HAM_KID = 0.55, SC_ORCA = 2.9, SC_ORCA_CALF = 1.25, SC_AXO = 1.15;
// q picks the shot group: 0 = first shot of the scene, 1 = second shot. hd is the
// heading within the shot frame (0 faces the lens, 180 swims away, 90 crosses).
const FILM_CAST = [
  // I - the lagoon: two parents and the small ray who slips away
  [A(0, -1, -3.2, 1.0, SC_RAY, 148, [1, 1, 1], { df: 1.0, w: .45, sf: .35, ph: .1 }),
   A(0, -2, 3.2, 1.8, SC_RAY * 1.02, 212, [1, 1, 1], { df: .7, w: .35, sf: .28, ph: .4 }),
   A(0, .5, -.3, -.5, SC_RAY_KID, 24, [1, 1, 1], { df: 2.4, ds: 1.6, w: .3, sf: .45, ph: .2, spin: .05 }),
   A(0, 0, 0, 0, SC_RAY_KID, 8, [1, 1, 1], { df: 1.2, w: .2, sf: .3, ph: .3, q: 1 }),
   A(0, -1.5, -3.5, 1.5, SC_RAY, 200, [1, 1, 1], { w: .2, sf: .25, ph: .6, q: 1 })],
  // II - the reef: the young ray among new friends
  [A(0, 0, 0, 0, SC_RAY_KID, 12, [1, 1, 1], { df: 1.2, w: .25, sf: .4, ph: .15 }),
   A(0, -1, -3.8, .8, SC_RAY * .68, 158, [.9, 1, 1], { df: .7, w: .4, sf: .3, ph: .3 }),
   A(0, -2, 3.6, 1.2, SC_RAY * .7, 202, [1, .95, 1], { df: .5, w: .3, sf: .26, ph: .6 }),
   A(0, 0, 0, 0, SC_RAY_KID, 8, [1, 1, 1], { w: .2, sf: .35, ph: .4, q: 1 }),
   A(0, -2, 4, .6, SC_RAY * .7, 190, [1, .95, 1], { w: .25, sf: .3, ph: .7, q: 1 })],
  // III - the kelp clearing: meeting Chuchudu, the shy baby hammerhead
  [A(0, 0, -1, 0, SC_RAY_KID, 10, [1, 1, 1], { w: .22, sf: .3, ph: .2 }),
   A(1, -1.2, 1.8, -.5, SC_HAM_KID, 26, [1, 1, 1], { w: .18, sf: .2, ph: .5 }),
   A(0, 0, -1, 0, SC_RAY_KID, 16, [1, 1, 1], { w: .18, sf: .3, ph: .4, q: 1 }),
   A(1, -1, 1.6, -.4, SC_HAM_KID, 20, [1, 1, 1], { w: .18, sf: .2, ph: .7, q: 1 })],
  // IV - the trench: the bullies circle while one lunges
  [A(0, 0, -.5, 0, SC_RAY_KID, 42, [.72, .82, .94], { df: 1.0, w: .22, sf: .3, ph: .2 }),
   A(1, -2, -5, 1.5, SC_HAM, 88, [.78, .84, .9], { ds: 12, w: .4, sf: .2, ph: .1 }),
   A(1, -3, 5, 2.2, SC_HAM * 1.05, 272, [.78, .84, .9], { ds: -11, w: .35, sf: .25, ph: .4 }),
   A(1, -4, 0, 3.5, SC_HAM, 186, [.74, .8, .88], { df: -5, du: -2.2, w: .3, sf: .3, ph: .7 }),
   A(1, 1, 1, -.5, SC_HAM_KID, 20, [.9, .94, .96], { w: .18, sf: .25, ph: .3 }),
   A(0, 0, 0, 0, SC_RAY_KID, 36, [.72, .82, .94], { w: .2, sf: .3, ph: .5, q: 1 }),
   A(1, -1.5, -4.5, 1.8, SC_HAM, 96, [.78, .84, .9], { ds: 10, w: .35, sf: .2, ph: .2, q: 1 }),
   A(1, -2, 4.5, 2.4, SC_HAM * 1.05, 264, [.78, .84, .9], { ds: -9, w: .3, sf: .25, ph: .6, q: 1 }),
   A(1, .8, 1, -.5, SC_HAM_KID, 16, [.9, .94, .96], { w: .18, sf: .25, ph: .5, q: 1 })],
  // V - the abyss: the exhausted ray and the glowing axolotl spirit
  [A(0, 1, -1.6, -.3, SC_RAY_KID, 128, [.8, .9, 1], { w: .25, sf: .25, ph: .2 }),
   A(3, -1, 1.5, 0, SC_AXO, 2, [.7, 1, 1], { df: 1.0, w: .3, sf: .3, ph: .5, glow: .7, spd: 1.15 }),
   A(0, 1, -1.2, 0, SC_RAY_KID, 118, [.8, .9, 1], { w: .2, sf: .25, ph: .4, q: 1 }),
   A(3, -1, 1.2, .2, SC_AXO, 2, [.7, 1, 1], { df: .8, w: .25, sf: .3, ph: .8, glow: .7, spd: 1.15, q: 1 })],
  // VI - the water-mirror: the parents far above, the ray below
  [A(0, 0, 0, 0, SC_RAY_KID, 4, [1, 1, 1], { w: .18, ph: .2 }),
   A(0, -1, -3.2, 2.2, SC_RAY, 172, [.85, .95, 1], { w: .2, ph: .5, glow: .35 }),
   A(0, -2, 3.2, 2.8, SC_RAY, 188, [.85, .95, 1], { w: .2, ph: .8, glow: .35 }),
   A(0, 0, 0, 0, SC_RAY_KID, 2, [1, 1, 1], { w: .15, ph: .4, q: 1 }),
   A(0, -1, -3.4, 2.4, SC_RAY, 174, [.85, .95, 1], { w: .2, ph: .6, glow: .35, q: 1 }),
   A(0, -2, 3.4, 3.0, SC_RAY, 186, [.85, .95, 1], { w: .2, ph: .9, glow: .35, q: 1 })],
  // VII - nine quiet tides: the ray rising through the light
  [A(0, 0, 0, 0, SC_RAY_KID, 176, [1, 1, 1], { du: 5, w: .25, sf: .25, spin: .04 }),
   A(0, 0, 0, 0, SC_RAY_KID, 168, [1, 1, 1], { du: 2.5, w: .25, sf: .25, spin: .04, q: 1 })],
  // VIII - the golden dream: the two friends together
  [A(0, 0, -1.5, 0, SC_RAY_KID, 36, [1, .8, .45], { w: .2, sf: .22, glow: 1.15 }),
   A(1, 0, 1.5, .3, SC_HAM_KID, 322, [1, .82, .48], { w: .2, sf: .22, glow: 1.15 }),
   A(0, -1, -2.2, 2.6, SC_RAY_KID, 32, [1, .8, .45], { w: .18, sf: .22, glow: 1.15, q: 1 }),
   A(1, -1, 2.2, 2.4, SC_HAM_KID, 328, [1, .82, .48], { w: .18, sf: .22, glow: 1.15, q: 1 })],
  // IX - the reckoning: the pod crosses behind, the two rise into the light
  [A(2, -2, -5, 1.5, SC_ORCA, 86, [1, 1, 1], { ds: 13, spd: .55, w: .18, sf: .2 }),
   A(2, -3, 5, 3.0, SC_ORCA * 1.02, 274, [1, 1, 1], { ds: -12, spd: .5, w: .18, sf: .2 }),
   A(2, -1, 1, .5, SC_ORCA_CALF, 68, [1, 1, 1], { ds: 9, spd: .95, w: .14, sf: .2 }),
   A(1, 3, 2.0, 1.0, SC_HAM_KID, 24, [1, .95, .85], { du: 4, w: .2, sf: .25, ph: .3 }),
   A(0, 3, -2.0, 1.0, SC_RAY_KID, 24, [.8, .95, 1], { du: 4, w: .2, sf: .25, ph: .6 }),
   A(2, -1.5, -5, 1.5, SC_ORCA, 90, [1, 1, 1], { ds: 10, spd: .55, w: .18, sf: .2, q: 1 }),
   A(2, -2, 5, 2.8, SC_ORCA * 1.02, 270, [1, 1, 1], { ds: -10, spd: .5, w: .18, sf: .2, q: 1 }),
   A(2, -1, 1.2, .4, SC_ORCA_CALF, 72, [1, 1, 1], { ds: 7, spd: .95, w: .14, sf: .2, q: 1 }),
   A(1, 3, 2.0, 1.0, SC_HAM_KID, 22, [1, .95, .85], { du: 4, w: .2, sf: .25, ph: .4, q: 1 }),
   A(0, 3, -2.0, 1.0, SC_RAY_KID, 22, [.8, .95, 1], { du: 4, w: .2, sf: .25, ph: .7, q: 1 })],
];

STORY = (() => {
  const elFilm = $('film'), elSub = $('filmSub'), elScene = $('filmScene'), elTime = $('filmTime'), elPos = $('filmPos');
  const elChapNo = $('filmChapNo'), elChap = $('filmChapter'), elChapNum = $('filmChapNum'), elChapName = $('filmChapName');
  const elProg = $('filmProg'), elPlay = $('filmPlay'), elTrack = $('filmTrack'), elMute = $('filmMute');
  const elFlash = $('filmFlash');
  // per-shot stage frames: a scene's actors are anchored around the camera at the
  // middle of their own shot, so both halves of the edit are framed on their cast
  const STAGE = new Float64Array(12), STAGE1 = new Float64Array(12), CAST_BASE = new Float64Array(12 * 3), CAST_YAW = new Float64Array(12);
  let stageYaw = 0;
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
  // Anchor a cast group in world space on the camera's view axis at a given local
  // time: 9 m straight ahead of where the camera is, and looking where it looks.
  function basisAt(sc, lt, out, D) {
    camAt(sc, lt);
    let dx = CP[3] - CP[0], dy = CP[4] - CP[1], dz = CP[5] - CP[2];
    const l = hypot(dx, dy, dz) || 1e-4; dx /= l; dy /= l; dz /= l;
    stageYaw = atan2(dx, -dz);
    const cp2 = sqrt(max(0, 1 - dy * dy)), rx = cos(stageYaw), rz = sin(stageYaw);
    const ux = -rz * dy, uy = rz * dx - rx * dz, uz = rx * dy;
    out[0] = CP[0] + dx * D; out[1] = CP[1] + dy * D; out[2] = CP[2] + dz * D;
    out[3] = rx; out[4] = 0; out[5] = rz;
    out[6] = ux; out[7] = uy; out[8] = uz;
    out[9] = cp2 * sin(stageYaw); out[10] = dy; out[11] = -cp2 * cos(stageYaw);
  }
  // Bake the scene's cast into world space once. Shot A's actors are framed around
  // its middle, shot B's around its own: the camera then flies past them inside the
  // shot, so their depth and occlusion change instead of staying screen-pinned.
  function stageScene(sc, idx) {
    const s0 = sc.shots[0], s1 = sc.shots[1];
    const m0 = sc.dur * (s0.w0 + s0.w * 0.5) / sc.wsum;
    const m1 = sc.dur * (s1.w0 + s1.w * 0.5) / sc.wsum;
    // close in the kelp and on the wreck, where a farther stage would sit inside
    // the leaves or the hull; a little closer for the abyss spirit and the mirror;
    // roomy in the open scenes so the pod can cross behind
    let D0 = 9, D1 = 9;
    if (idx === 2) D0 = D1 = 5;
    else if (idx === 7) { D0 = 6; D1 = 4.2; }
    else if (idx === 4) D0 = D1 = 7;
    else if (idx === 5) D0 = D1 = 5;
    else if (idx === 6) { D0 = 9; D1 = 5.5; }
    basisAt(sc, m0, STAGE, D0); const yaw0 = stageYaw;
    if (s1) basisAt(sc, m1, STAGE1, D1); const yaw1 = stageYaw;
    const list = FILM_CAST[idx] || [];
    for (let j = 0; j < list.length; j++) {
      const a = list[j], S = a.q ? STAGE1 : STAGE;
      CAST_BASE[j * 3] = S[0] + S[3] * a.s + S[6] * a.u + S[9] * a.f;
      CAST_BASE[j * 3 + 1] = S[1] + S[4] * a.s + S[7] * a.u + S[10] * a.f;
      CAST_BASE[j * 3 + 2] = S[2] + S[5] * a.s + S[8] * a.u + S[11] * a.f;
      CAST_YAW[j] = a.q ? yaw1 : yaw0;
    }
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
    setAudioMood(sc.g);
    stageScene(sc, i);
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
    if (mob) document.documentElement.requestFullscreen?.()?.then(() => screen.orientation?.lock?.('landscape')).catch(() => 0);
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
    setAudioMood('calm');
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
    get stage() { return STAGE; },
    get base() { return CAST_BASE; },
    get stageYaw() { return stageYaw; },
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
      // the cast swims in the water around the camera, not on a layer over it
      let axo = false, axoD = 1e9, axoX = 0, axoY = 0, axoZ = 0;
      let gold = false, goldD = 1e9, goldX = 0, goldY = 0, goldZ = 0;
      if (CAST) {
        CAST.begin();
        const list = FILM_CAST[i] || [], p = (t - sc.start) / sc.dur;
        for (let j = 0; j < list.length; j++) {
          const a = list[j], ph = (a.ph || 0) * TAU;
          const wob = (a.w || 0) * sin(TAU * p * (a.sf || 1) + ph);
          const S = a.q ? STAGE1 : STAGE;
          const bx = CAST_BASE[j * 3], by = CAST_BASE[j * 3 + 1], bz = CAST_BASE[j * 3 + 2];
          const of = (a.df || 0) * p, os = (a.ds || 0) * p + wob * 0.5, ou = (a.du || 0) * p + wob;
          const x = bx + S[9] * of + S[3] * os + S[6] * ou;
          const y = by + S[10] * of + S[4] * os + S[7] * ou;
          const z = bz + S[11] * of + S[5] * os + S[8] * ou;
          const yaw = -CAST_YAW[j] + a.hd + (a.spin || 0) * p * TAU + sin(t * 0.27 + ph) * 0.05;
          const spd = a.spd || (a.k === 2 ? 0.55 : a.k === 3 ? 1.15 : 1);
          CAST.add(a.k, x, y, z, yaw, a.sc, a.ph || 0, spd, a.tint[0], a.tint[1], a.tint[2], a.glow || 0);
          if (a.k === 3) {
            const dd = (x - F[CX]) * (x - F[CX]) + (y - F[CY]) * (y - F[CY]) + (z - F[CZ]) * (z - F[CZ]);
            if (dd < axoD) { axo = true; axoD = dd; axoX = x; axoY = y; axoZ = z; }
          }
          if ((a.glow || 0) > 1) {
            const dd = (x - F[CX]) * (x - F[CX]) + (y - F[CY]) * (y - F[CY]) + (z - F[CZ]) * (z - F[CZ]);
            if (dd < goldD) { gold = true; goldD = dd; goldX = x; goldY = y; goldZ = z; }
          }
        }
        CAST.flush();
      }
      // the axolotl spirit is a real cyan light in the abyss, following its actor
      if (axo) { GRADE[12] = axoX; GRADE[13] = axoY; GRADE[14] = axoZ; GRADE[15] = 1.25; }
      // and the golden dream is lit from between the two friends, not by the camera
      if (gold) { GRADE[16] = goldX; GRADE[17] = goldY; GRADE[18] = goldZ; GRADE[19] = 2.8; }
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
