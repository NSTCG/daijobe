// ============================================================================
// audio: procedural underwater ambience (no sample files)
// ============================================================================
// A fixed Web Audio graph, built on the first click / key / touch and driven by a 10 Hz timer, not the frame loop.
// Layers: rumble, surface wash, water rush (follows camera speed), drone, bubbles, chimes and distant whale calls.
var AC, OUT, muted = false, applyAudioMood = null, curMood = 'calm';
const VOL = 0.78; // master level: about -18.5 LUFS, peaks near -5.5 dBFS
const AUDIO_MOODS = {
  calm:    { ch: [73.42, 110.00, 164.81, 246.94, 369.99], sc: [0, 2, 5, 7, 9, 12, 14, 17, 19], rum: 0.30, rumF: 145, wash: 0.25, pad: 1.0, rate: 5 },
  lagoon:  { ch: [73.42, 110.00, 164.81, 246.94, 369.99], sc: [0, 2, 4, 7, 9, 12, 14, 16, 19], rum: 0.26, rumF: 140, wash: 0.30, pad: 1.0, rate: 4.5 },
  wonder:  { ch: [87.31, 130.81, 174.61, 261.63, 392.00], sc: [0, 2, 4, 7, 9, 11, 14, 16, 19], rum: 0.28, rumF: 155, wash: 0.26, pad: 1.08, rate: 4 },
  reef:    { ch: [82.41, 123.47, 185.00, 277.18, 415.30], sc: [0, 2, 4, 6, 7, 9, 11, 14, 16], rum: 0.28, rumF: 165, wash: 0.26, pad: 1.1, rate: 3.5 },
  playful: { ch: [98.00, 146.83, 196.00, 293.66, 440.00], sc: [0, 2, 4, 7, 9, 12, 14, 16, 19], rum: 0.24, rumF: 170, wash: 0.28, pad: 1.05, rate: 3 },
  kelp:    { ch: [73.42, 110.00, 146.83, 220.00, 329.63], sc: [0, 2, 3, 7, 9, 10, 14, 15, 19], rum: 0.36, rumF: 135, wash: 0.20, pad: 1.05, rate: 5.5 },
  tense:   { ch: [58.27, 87.31, 123.47, 174.61, 233.08], sc: [0, 1, 5, 7, 8, 12, 13, 17, 19], rum: 0.48, rumF: 120, wash: 0.14, pad: 1.18, rate: 6 },
  trench:  { ch: [55.00, 82.41, 116.54, 155.56, 207.65], sc: [0, 1, 3, 6, 7, 10, 12, 13, 18], rum: 0.58, rumF: 105, wash: 0.10, pad: 1.25, rate: 7 },
  fear:    { ch: [46.25, 69.30, 98.00, 138.59, 196.00], sc: [0, 1, 4, 6, 7, 11, 12, 13, 18], rum: 0.62, rumF: 100, wash: 0.08, pad: 1.30, rate: 7.5 },
  grief:   { ch: [55.00, 82.41, 110.00, 164.81, 246.94], sc: [0, 2, 3, 7, 8, 12, 14, 15, 19], rum: 0.42, rumF: 112, wash: 0.10, pad: 1.15, rate: 8 },
  abyss:   { ch: [55.00, 82.41, 110.00, 164.81, 261.63], sc: [0, 2, 3, 7, 8, 12, 14, 15, 19], rum: 0.40, rumF: 110, wash: 0.08, pad: 1.12, rate: 8 },
  mirror:  { ch: [65.41, 98.00, 146.83, 220.00, 329.63], sc: [0, 2, 4, 7, 11, 12, 14, 16, 19], rum: 0.25, rumF: 150, wash: 0.18, pad: 1.15, rate: 5 },
  tides:   { ch: [65.41, 98.00, 130.81, 196.00, 293.66], sc: [0, 2, 5, 7, 9, 12, 14, 17, 19], rum: 0.34, rumF: 145, wash: 0.22, pad: 1.22, rate: 4.5 },
  grim:    { ch: [49.00, 73.42, 110.00, 146.83, 196.00], sc: [0, 1, 3, 7, 8, 12, 13, 15, 19], rum: 0.56, rumF: 115, wash: 0.14, pad: 1.26, rate: 6.5 },
  dream:   { ch: [73.42, 110.00, 185.00, 277.18, 415.30], sc: [0, 2, 4, 7, 9, 11, 14, 16, 21], rum: 0.20, rumF: 160, wash: 0.22, pad: 1.24, rate: 4 },
  hope:    { ch: [65.41, 98.00, 164.81, 246.94, 369.99], sc: [0, 2, 4, 7, 9, 12, 14, 16, 19], rum: 0.26, rumF: 155, wash: 0.24, pad: 1.15, rate: 4.5 },
  open:    { ch: [73.42, 110.00, 164.81, 293.66, 440.00], sc: [0, 2, 4, 7, 9, 12, 14, 16, 19], rum: 0.26, rumF: 165, wash: 0.28, pad: 1.20, rate: 4 },
  victory: { ch: [73.42, 110.00, 185.00, 293.66, 440.00], sc: [0, 2, 4, 7, 9, 12, 14, 16, 19], rum: 0.22, rumF: 170, wash: 0.28, pad: 1.25, rate: 3.5 },
};
function setAudioMood(m) {
  curMood = m && AUDIO_MOODS[m] ? m : 'calm';
  if (applyAudioMood) applyAudioMood(curMood);
}
function mkSound(ac) {
  const sr = ac.sampleRate;
  // node of class C with options o, connected to every node / param in `to`; sources start at once
  const N = (C, o, ...to) => { const n = new C(ac, o); for (const d of to) n.connect(d); if (n.start) n.start(); return n; };
  const G = (gain, ...to) => N(GainNode, { gain }, ...to);
  const BQ = (type, frequency, Q, ...to) => N(BiquadFilterNode, { type, frequency, Q }, ...to);
  const lfo = (frequency, depth, to) => N(OscillatorNode, { frequency }, G(depth, to));
  const noise = (secs, f) => { const n = sr * secs | 0, b = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: sr }); f(b.getChannelData(0), n); f(b.getChannelData(1), n); return b; };
  // seamless brown noise loop (the end cross-fades into the start)
  const nb = noise(11, (d, n) => { for (let i = 0, b = 0; i < n + 4096; i++) { b = (b + 0.02 * (rnd() * 2 - 1)) / 1.02; if (i < n) d[i] = b * 3.5; else { const k = (i - n) / 4096; d[i - n] = d[i - n] * k + b * 3.5 * (1 - k); } } });
  // reverb impulse: 5 s of noise that fades out and gets darker
  const ir = noise(5, (d, n) => { for (let i = 0, b = 0; i < n; i++) { const t = i / sr; b += (rnd() * 2 - 1 - b) * (0.04 + 0.5 * exp(-t * 2)); d[i] = b * (1 - exp(-t * 30)) * exp(-t * 1.5) * (1 - i / n); } });

  const lim = N(DynamicsCompressorNode, { threshold: -6, knee: 6, ratio: 20, attack: 0.003, release: 0.3 }, ac.destination);
  const out = OUT = G(0, lim), wet = N(ConvolverNode, { buffer: ir }, out);
  const src = (playbackRate, ...to) => N(AudioBufferSourceNode, { buffer: nb, loop: true, playbackRate }, ...to);
  // rumble
  const rum = G(0.30, out), rumFilt = BQ('lowpass', 145, 0.7, rum); src(1, rumFilt); lfo(0.07, 0.11, rum.gain); lfo(0.113, 0.08, rum.gain);
  // surface wash + water rush: the same noise played at another speed, so the loops never line up
  const wash = G(0.25, out), wave = G(1, wash), rush = G(0, out), rushF = BQ('bandpass', 300, 0.9, rush);
  src(0.63, BQ('bandpass', 420, 0.5, wave), rushF); lfo(0.09, 0.3, wave.gain); lfo(0.151, 0.25, wave.gain);
  // morphing scene/mood drone: 5 voice pairs + filter sweep
  const pad = G(1, out, G(1.6, wet));
  const padFilt = BQ('lowpass', 750, 0.6, pad);
  const padPairs = AUDIO_MOODS.calm.ch.map((f, i) => {
    const g = G(0.024 - i * 0.003, padFilt);
    const o1 = N(OscillatorNode, { frequency: f, type: i & 1 ? 'triangle' : 'sine' }, g);
    const o2 = N(OscillatorNode, { frequency: f + rr(0.03, 0.11), type: 'sine' }, g);
    return [o1, o2, rr(0.03, 0.11)];
  });
  let notes = AUDIO_MOODS.calm.sc, chimeStep = 5, washBase = 0.25;
  applyAudioMood = (name) => {
    const M = AUDIO_MOODS[name] || AUDIO_MOODS.calm, t = ac.currentTime + 0.05;
    notes = M.sc; chimeStep = M.rate; washBase = M.wash;
    rum.gain.setTargetAtTime(M.rum, t, 1.1);
    rumFilt.frequency.setTargetAtTime(M.rumF, t, 1.1);
    pad.gain.setTargetAtTime(M.pad, t, 1.2);
    padFilt.frequency.setTargetAtTime(name === 'fear' || name === 'trench' || name === 'grim' ? 320 : name === 'abyss' || name === 'grief' ? 520 : 920, t, 1.2);
    M.ch.forEach((f, i) => {
      const p = padPairs[i];
      p[0].frequency.setTargetAtTime(f, t, 1.3);
      p[1].frequency.setTargetAtTime(f + p[2], t, 1.3);
    });
  };
  applyAudioMood(curMood);
  // pooled voices: oscillator -> envelope -> pan -> dry + reverb
  const pool = (n, send, type) => Array.from({ length: n }, () => { const p = N(StereoPannerNode, {}, out, G(send, wet)), g = G(0, p); return { p, g, o: N(OscillatorNode, { type }, g) }; });
  const bub = pool(4, 0.12), chime = pool(3, 1.2), whale = pool(2, 2, 'triangle');
  // one note: pitch glides f0 -> f1 over dur, level rises to vol in att then dies away
  const play = (vs, t, f0, f1, dur, vol, att) => {
    const v = vs.shift(), f = v.o.frequency, g = v.g.gain; vs.push(v);
    v.p.pan.setValueAtTime(rr(-0.7, 0.7), t);
    f.setValueAtTime(f0, t); f.exponentialRampToValueAtTime(f1, t + dur);
    g.setValueAtTime(0, t); g.linearRampToValueAtTime(vol, t + att); g.setTargetAtTime(0, t + att, (dur - att) / 5);
  };
  let lt = ac.currentTime, tB = lt + 1.5, tC = lt + 5, tW = lt + 12, lx = F[CX], ly = F[CY], lz = F[CZ];
  out.gain.setTargetAtTime(VOL, lt, 1);
  return () => {
    const now = ac.currentTime, t = now + 0.05, dt = now - lt;
    if (dt <= 0) return;
    let v = hypot(F[CX] - lx, F[CY] - ly, F[CZ] - lz) / dt; if (v > 60) v = 0; // ignore jumps to a viewpoint
    lt = now; lx = F[CX]; ly = F[CY]; lz = F[CZ];
    rush.gain.setTargetAtTime(0.5 * pow(min(v / 26, 1), 1.2), t, 0.3); rushF.frequency.setTargetAtTime(220 + v * 14, t, 0.3);
    const s = clamp(1 + ly / 30, 0, 1); wash.gain.setTargetAtTime(washBase + 0.55 * s * s, t, 0.5);
    if (t > tB) { // a burst of 1-6 bubbles: short rising blips, smaller bubbles higher and shorter
      let tt = t;
      for (let n = 1 + rnd() * rnd() * 6 | 0; n--;) { const f = rr(380, 1300); play(bub, tt, f, f * rr(1.4, 2.2), 0.05 + 40 / f, rr(0.03, 0.08), 0.006); tt += rr(0.07, 0.2); }
      tB = tt + rr(0.5, 5);
    }
    if (t > tC) { const f = 330 * pow(2, notes[rnd() * notes.length | 0] / 12); play(chime, t, f, f, 4.5, rr(0.02, 0.042), 0.03); tC = t + rr(chimeStep * 0.6, chimeStep * 1.6); }
    if (t > tW) { // a phrase of 2-3 slow glides
      let tt = t;
      for (let n = 2 + rnd() * 2 | 0; n--;) { const f = rr(150, 360), d = rr(1.6, 3.2); play(whale, tt, f, f * rr(0.6, 1.7), d, 0.075, d * 0.4); tt += d * 0.8; }
      tW = tt + rr(18, 45);
    }
  };
}
// called on every click / key / touch: builds the graph once and resumes it when the browser allows
function sound() {
  if (!AC) { AC = new AudioContext({ latencyHint: 'playback' }); setInterval(mkSound(AC), 100); }
  if (AC.state === 'suspended' && !document.hidden) AC.resume();
}
function setAudioListener(x, y, z, fx, fy, fz, ux, uy, uz) {
  if (!AC) return;
  const L = AC.listener;
  try {
    if (L.positionX) {
      L.positionX.value = x; L.positionY.value = y; L.positionZ.value = z;
      L.forwardX.value = fx; L.forwardY.value = fy; L.forwardZ.value = fz;
      L.upX.value = ux; L.upY.value = uy; L.upZ.value = uz;
    } else if (L.setPosition) {
      L.setPosition(x, y, z);
      L.setOrientation(fx, fy, fz, ux, uy, uz);
    }
  } catch { }
}
function spatialOut(pos) {
  if (!AC || !OUT || !pos || !Number.isFinite(pos[0])) return OUT;
  const p = new PannerNode(AC, {
    panningModel: 'HRTF',
    distanceModel: 'inverse',
    refDistance: 6,
    maxDistance: 90,
    rolloffFactor: 0.9,
    positionX: pos[0],
    positionY: pos[1],
    positionZ: pos[2],
  });
  p.connect(OUT);
  return p;
}
const mute = () => { muted = !muted; OUT.gain.setTargetAtTime(muted ? 0 : VOL, AC.currentTime, 0.08); };
document.addEventListener('visibilitychange', () => { if (AC) document.hidden ? AC.suspend() : AC.resume(); });
