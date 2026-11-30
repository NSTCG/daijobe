// ============================================================================
// world layout + procedural content generation (load-time only)
// ============================================================================

// designed rock masses: ax, az, bx, bz, radius, top, overhang, waist
const MESAS = [
  [-37, -42, -33, -22, 9, -7, 3.5, 2], [-29, -15, -33, 5, 12, -14, 3, 2], [-36, 11, -30, 27, 9, -5, 4, 2],   // west wall of the main canyon
  [30, -45, 35, -27, 9, -9, 4, 2], [37, -20, 31, -3, 11, -16, 3, 2], [32, 5, 35, 9, 7, -8, 4, 2],          // east wall
  [19, -15, 19, -15, 4.4, -6, 2, 1.5],   // pillar with window
  [6, -88, 6, -88, 10, -34, 0, 0],       // mound in the kelp basin
  [0, -106, 0, -106, 8, 3, 2, 2],        // pillar reaching the surface
  [44, 6, 47, -8, 7, -17, 3, 1],         // ship supports
  [33, 29, 37, 12, 9, -19, -6.5, 0],     // sloped sunlit wall beside the wreck
  [74, 14, 74, 14, 8, -15, 3, 1],
  [-84, -34, -80, -12, 10, -7, 6, 2], [-78, -6, -83, 12, 12, -13, 5, 2], [-82, 18, -79, 32, 9, -8, 6, 2],   // sponge canyon west wall
  [-17, 62, -19, 78, 10, -6, 9, 3], [-21, 84, -18, 100, 11, -9, 8, 3],     // grotto overhang cliff
  [22, 67, 24, 80, 7, -11, 6, 2],        // grotto coral rock
  [-16, 122, 34, 122, 9, -27, 3, 2],     // grotto far wall
];
// vertical ring arches: cx, cy, cz, yaw, major radius, minor radius, y squash
const ARCHES = [
  [-23, -9.5, -16, 0.3, 4.2, 1.4, 1.2],
  [0, -45, -34, 1.57, 14, 2.7, 1.2],
  [-40, -45, 44, 1.57, 10, 2.2, 1.3],
];
// carved tunnels: ax, ay, az, radius, bx, by, bz
const HOLES = [
  [19, -21, -23, 2.5, 19, -21, -7],
  [9, -37, 108, 4.2, 9, -34, 136],
];
// regions kept free of random mesas: ax, az, bx, bz, radius, softness
const CLEARS = [
  [0, -45, 0, 35, 22, 10], [0, -86, 0, -86, 46, 12], [42, 24, 74, 6, 22, 10], [72, -26, 72, -26, 26, 10],
  [-60, -36, -60, 36, 13, 8], [-60, 42, -18, 46, 12, 8], [4, 58, 8, 100, 24, 10], [-34, -74, -56, -46, 11, 8],
];
const PURPLE = [6, 84];
const zoneP = (x, z) => sstep(44, 26, hypot(x - PURPLE[0], z - PURPLE[1]));
const MAGENTA = [[14, 6, 13], [-4, 20, 9], [6, 84, 30], [-58, 8, 10], [50, 30, 12], [8, -70, 10], [-12, -98, 9], [-36, 44, 9], [-46, -60, 9], [24, 42, 8], [-56, 26, 9], [-44, 38, 8], [-10, 44, 8], [12, 24, 8], [-50, -45, 8]];
const magAt = (x, z) => {
  let m = sstep(0.54, 0.66, fbm(x * 0.03, 7, z * 0.03, 3)) * 0.9;
  for (const p of MAGENTA) m = max(m, sstep(p[2], p[2] * 0.45, hypot(x - p[0], z - p[1])));
  return m * sstep(0.3, 0.55, fbm(x * 0.17, 1, z * 0.17, 2) + m * 0.25);
};

function primBuffer() {
  const a = [];
  for (const m of MESAS) a.push(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7]);
  for (const m of ARCHES) a.push(m[0], m[1], m[2], m[3], m[4], m[5], m[6], 0);
  for (const m of HOLES) a.push(m[0], m[1], m[2], m[3], m[4], m[5], m[6], 0);
  for (const m of CLEARS) a.push(m[0], m[1], m[2], m[3], m[4], m[5], 0, 0);
  return new Float32Array(a);
}

// ---------------------------------------------------------------- terrain mesh from the density grid
function buildTerrain(D) {
  const sn = surfaceNets(D, NX, NY, NZ), nv = sn.nv, gp = sn.pos;
  const smp = sampler3(D, NX, NY, NZ);
  const vb = new ArrayBuffer(nv * 16), vf = new Float32Array(vb), v8 = new Int8Array(vb);
  const wp = new Float32Array(nv * 3), wn = new Float32Array(nv * 3);
  for (let k = 0; k < nv; k++) {
    const x = gp[k * 3], y = gp[k * 3 + 1], z = gp[k * 3 + 2], e = 0.8;
    let nx = smp(x - e, y, z) - smp(x + e, y, z), ny = smp(x, y - e, z) - smp(x, y + e, z), nz = smp(x, y, z - e) - smp(x, y, z + e);
    const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const X = OX + x * VS, Y = OY + y * VS, Z = OZ + z * VS;
    wp[k * 3] = vf[k * 4] = X; wp[k * 3 + 1] = vf[k * 4 + 1] = Y; wp[k * 3 + 2] = vf[k * 4 + 2] = Z;
    wn[k * 3] = nx; wn[k * 3 + 1] = ny; wn[k * 3 + 2] = nz;
    v8[k * 16 + 12] = round(nx * 127); v8[k * 16 + 13] = round(ny * 127); v8[k * 16 + 14] = round(nz * 127); v8[k * 16 + 15] = 127;
  }
  // bucket quads into the XZ culling grid
  const nq = sn.ni / 6, key = new Uint8Array(nq), cnt = new Uint32Array(CELLS * CELLS + 1);
  const lo = new Float32Array(CELLS * CELLS).fill(1e9), hi = new Float32Array(CELLS * CELLS).fill(-1e9);
  for (let q = 0; q < nq; q++) {
    const a = sn.idx[q * 6] * 3;
    const c = clamp(floor((wp[a] - OX) / CELLW), 0, CELLS - 1) + CELLS * clamp(floor((wp[a + 2] - OZ) / CELLW), 0, CELLS - 1);
    key[q] = c; cnt[c + 1]++;
    for (let j = 0; j < 6; j++) { const y = wp[sn.idx[q * 6 + j] * 3 + 1]; if (y < lo[c]) lo[c] = y; if (y > hi[c]) hi[c] = y; }
  }
  for (let c = 0; c < CELLS * CELLS; c++) cnt[c + 1] += cnt[c];
  const ib = new Uint32Array(sn.ni), fill = cnt.slice();
  for (let q = 0; q < nq; q++) { const o = fill[key[q]]++ * 6; for (let j = 0; j < 6; j++) ib[o + j] = sn.idx[q * 6 + j]; }
  return { vb, ib, nv, wp, wn, smp, start: cnt, lo, hi };
}

// ---------------------------------------------------------------- instance stores
function makeWorld(D, T, flyPts, POSES) {
  const gi = (x, y, z) => x + NX * (y + NY * z);
  const smp = T.smp;
  const Dw = (x, y, z) => smp((x - OX) / VS, (y - OY) / VS, (z - OZ) / VS);
  const nCells = CELLS * CELLS;
  const cellOf = (x, z) => clamp(floor((x - OX) / CELLW), 0, CELLS - 1) + CELLS * clamp(floor((z - OZ) / CELLW), 0, CELLS - 1);
  const big = Array.from({ length: nCells }, () => []), small = Array.from({ length: nCells }, () => []);
  // Medium and Low keep every 2nd / 4th leaf (but every kelp stem), made wider; the random stream is the same
  let nth = 0;
  const leaf = (L, x, y, z, len, yaw, tilt, wid, hA, type, s1, s2, bend) => { if (type === 1 || !(nth++ % THIN)) L[cellOf(x, z)].push(x, y, z, len, yaw, tilt, type === 1 ? wid : wid * (1 + LV / 2), hA, type, s1, s2, bend); };
  const glint = (...a) => { nth++ % THIN || glints.push(...a); };
  const solids = []; // per mesh id: arrays of 12 floats
  const props = Array.from({ length: 6 }, () => Array.from({ length: nCells }, () => []));
  const solid = (mesh, x, y, z, sc, q, mat, seed, ts = 1, bob = 0) => { (mesh > 3 && mesh < 10 ? props[mesh - 4][cellOf(x, z)] : (solids[mesh] ||= [])).push(x, y, z, sc, q[0], q[1], q[2], q[3], mat, seed, ts, bob); };
  const chunks = Array.from({ length: NCHUNK }, () => Array.from({ length: nCells }, () => []));
  const glints = [];
  const rel = (i, f, r) => { const p = POSES[i]; let fx = p[3] - p[0], fz = p[5] - p[2]; const l = hypot(fx, fz); fx /= l; fz /= l; return [p[0] + fx * f - fz * r, p[2] + fz * f + fx * r]; };
  const bubbles = [], kelpAbs = new Float32Array((NX / 2) * (NY / 2) * (NZ / 2));

  // --- surface queries
  const fl = [];
  const floorsAt = (x, z) => {
    const ix = clamp(round((x - OX) / VS), 1, NX - 2), iz = clamp(round((z - OZ) / VS), 1, NZ - 2);
    fl.length = 0; let ceil = 3;
    for (let gy = NY - 2; gy >= 0; gy--) {
      const d = D[gi(ix, gy, iz)], da = D[gi(ix, gy + 1, iz)];
      if (da <= 0 && d > 0) { const y = OY + (gy + d / (d - da)) * VS; fl.push(y, min(ceil, 0) - y); } else if (da > 0 && d <= 0) ceil = OY + (gy + 0.5) * VS;
    }
    return fl;
  };
  const grad = (x, y, z) => {
    const e = 0.6; let nx = Dw(x - e, y, z) - Dw(x + e, y, z), ny = Dw(x, y - e, z) - Dw(x, y + e, z), nz = Dw(x, y, z - e) - Dw(x, y, z + e);
    const l = hypot(nx, ny, nz) || 1; return [nx / l, ny / l, nz / l];
  };
  // march from outside along -n to the surface
  const snap = (x, y, z, n) => {
    let px = x + n[0] * 2.5, py = y + n[1] * 2.5, pz = z + n[2] * 2.5, prev = Dw(px, py, pz);
    if (prev > 0) return null;
    for (let i = 0; i < 24; i++) {
      const qx = px - n[0] * 0.25, qy = py - n[1] * 0.25, qz = pz - n[2] * 0.25, d = Dw(qx, qy, qz);
      if (d > 0) { const t = prev / (prev - d); const p = [mix(px, qx, t), mix(py, qy, t), mix(pz, qz, t)]; return p.concat(grad(p[0], p[1], p[2])); }
      px = qx; py = qy; pz = qz; prev = d;
    }
    return null;
  };
  const pickV = () => ((rnd() * T.nv) | 0) * 3;
  const tangent = (n) => { let t = abs(n[1]) < 0.9 ? [n[2], 0, -n[0]] : [1, 0, 0]; const l = hypot(...t); t = t.map((v) => v / l); return [t, [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]]]; };
  const nearFly = (x, y, z, r) => { for (const p of flyPts) if (hypot(x - p[0], z - p[2]) < r && y < p[1] + 3 && y > p[1] - 13) return true; return false; };
  const nearPose = (x, z, r = 3) => { for (const p of POSES) if (hypot(x - p[0], z - p[2]) < r) return true; return false; };
  // --- kelp columns
  const column = (x, y, z, H, kind, dens = 1) => {
    const strands = 2 + (rnd() < 0.6) + (rnd() < 0.3), ph = rnd() * TAU, tw = rr(0.1, 0.28), sr = rr(0.2, 0.55), sc = rr(0.75, 1.25);
    const la = rnd() * TAU, lm = rr(0, 0.11), full = rr(0.55, 1.3) * dens;
    const stem = (s, h) => { const a = ph + s * TAU / strands + h * tw, r = sr * (1 - 0.6 * h / H), ln = lm * h * h / H; return [x + cos(a) * r + cos(la) * ln, z + sin(a) * r + sin(la) * ln, a]; };
    for (let s = 0; s < strands; s++) for (let h = 0; h < H - 1; h += 1.7) { const p = stem(s, h); leaf(big, p[0], y + h, p[1], 2.1, p[2] + PI / 2, 0.1, 0.17, h, 1, rnd(), rnd(), 0.3); }
    const n = floor(H * 30 * full);
    for (let i = 0; i < n; i++) {
      const t = pow(rnd(), 0.9), h = t * H, p = stem((rnd() * strands) | 0, h);
      const L = ((0.55 + 0.75 * rnd() * rnd()) * (1 - 0.5 * t * t) * sc + 0.25) * (kind === 1 ? 1.25 : 1.15);
      const tilt = mix(rr(0.4, 1.0), rr(0.15, 0.45), t);
      const type = kind === 1 ? (rnd() < 0.8 ? 3 : 4) : kind === 2 ? (rnd() < 0.5 ? 4 : 0) : 0;
      leaf(big, p[0], y + h, p[1], L, rnd() * TAU, tilt, L * (kind === 1 ? rr(0.09, 0.13) : rr(0.15, 0.21)) + 0.03, h, type, rnd(), rnd(), rr(0.38, 0.95));
    }
    for (let i = floor(H * (kind === 1 ? 16 : 13)); i > 0; i--) { const h = rnd() * H, a = rnd() * TAU, r = rr(0.15, 0.8) * (1 - 0.5 * h / H), ln = lm * h * h / H; glint(x + cos(a) * r + cos(la) * ln, y + h, z + sin(a) * r + sin(la) * ln, h, rnd(), kind === 1 ? rnd() : rnd() * 0.6, rr(0.018, 0.05), 0); }
    // light absorption footprint for the skylight bake
    const hx = round((x - OX) / VS / 2), hz = round((z - OZ) / VS / 2);
    for (let hy = floor((y - OY) / VS / 2); hy <= floor((y + H - OY) / VS / 2); hy++) {
      if (hy >= 0 && hy < NY / 2 && hx > 0 && hx < NX / 2 - 1 && hz > 0 && hz < NZ / 2 - 1) kelpAbs[hx + NX / 2 * (hy + NY / 2 * hz)] += 0.17;
    }
  };
  const KELPZ = [[-32, -5, 13, 0.85], [0, -86, 46, 1], [72, -26, 27, 0.9], [-60, -4, 11, 0.8], [0, -36, 12, 0.55], [-17, -8, 6, 0.8], [15, -8, 6, 0.8], [-4, 120, 20, 0.4], [-45, -63, 15, 0.9], [62, -26, 12, 0.9], [-100, 70, 30, 0.8], [100, 60, 30, 0.8], [-95, -90, 32, 0.8], [105, -85, 30, 0.7]];
  const NOKELP = [[-5, -106.5, 8], [4.6, -109.4, 10], [14.2, -112.3, 12], [-26, -100, 6], [-20.5, -101.7, 4.5], [-14.8, -104.5, 6], [-7.5, -107.8, 7], [4, 112, 11], [2, 4, 15], [42, 22, 12], [6, 78, 19], [-58, -16, 8], [9, -66, 9], [8, -76, 8]];
  const kelpDens = (x, z) => {
    for (const p of NOKELP) if (hypot(x - p[0], z - p[1]) < p[2]) return 0;
    let d = sstep(0.52, 0.64, fbm(x * 0.022, 4, z * 0.022, 3)) * 0.5;
    for (const p of KELPZ) d = max(d, p[3] * sstep(p[2], p[2] * 0.75, hypot(x - p[0], z - p[1])));
    return d;
  };
  const occ = new Set();
  rseed(1);
  const tryColumn = (x, z, kind, force, dens = 1) => {
    const key = floor(x / 2.3) * 4096 + floor(z / 2.3);
    if (occ.has(key)) return;
    const f = floorsAt(x, z); const c = [];
    for (let i = 0; i < f.length; i += 2) if (f[i + 1] > 9) c.push(i);
    if (!c.length) return;
    const i = c[(rnd() * c.length) | 0], y = f[i];
    if (grad(x, y, z)[1] < 0.55) return;
    if (!force && flyPts.some((p) => hypot(x - p[0], z - p[2]) < 5)) return;
    occ.add(key);
    column(x, y - 0.3, z, min(f[i + 1] - rr(0.8, 5), force ? rr(30, 42) : rr(15, 40)), kind, dens);
  };
  // hand-placed columns framing the viewpoints: x, z, kind, density
  for (const p of [[...rel(0, 11, -8.5), 0], [...rel(0, 16, -10.5), 0], [...rel(0, 21, -9), 0], [...rel(0, 9, 7), 0], [...rel(0, 14, 9.5), 0], [...rel(0, 19, 8), 0], [...rel(0, 26, 6), 0],
  [...rel(5, 6.5, 5.2), 1], [...rel(5, 12, 7), 1], [...rel(5, 15, -8), 0], [...rel(5, 22, -5), 1], [...rel(3, 12, -5.5), 0], [...rel(3, 16, 5.5), 0], [...rel(3, 20, -4.5), 0], [...rel(3, 25, 6), 0], [...rel(3, 13, 8), 0], [...rel(3, 30, -7), 0], [24, 62, 1], [-6, 96, 1], [20, 96, 2], [-10, 70, 0], [16, 52, 1],
  [...rel(4, 15, -9), 0, 1.2], [...rel(4, 19, -13), 0, 1.2], [...rel(4, 23, -8.5), 0, 1.2], [...rel(4, 25, -15), 0, 1.2],
  [...rel(4, 25, 0.5), 2, 1.2], [...rel(4, 27, -3), 2, 1.2], [...rel(4, 28, 3.5), 2, 1.2], [...rel(4, 31, 0), 0, 1.3], [...rel(4, 33, -5), 0, 1.3], [...rel(4, 33, 5), 0, 1.3], [...rel(4, 21, 9), 0, 1.2], [...rel(4, 27, 11), 0, 1.2],
  [...rel(2, 6.5, -5.5), 0, 1.5], [...rel(2, 9.5, -8), 0, 1.3], [...rel(2, 8, 6), 0, 1.4], [...rel(2, 12, 3.6), 0, 1.3], [...rel(2, 17, -2.5), 0, 1.2], [...rel(2, 21, 4), 0, 1.2], [...rel(2, 12, -4.5), 2, 1.2], [...rel(2, 27, -9), 0, 1.2], [...rel(2, 30, 8.5), 0, 1.2], [...rel(2, 37, -3), 0, 1.1],
  [...rel(2, 13.5, 6.5), 0, 1.3], [...rel(2, 14.5, -7), 0, 1.3], [...rel(2, 6.5, 6.5), 0, 1.3], [...rel(2, 9, -8), 2, 1.3]]) tryColumn(p[0], p[1], p[2], true, p[3]);
  // random columns across the world
  rseed(2);
  for (let i = 0; i < 15000; i++) {
    const a = rnd() * TAU, r = sqrt(rnd()) * 170, x = cos(a) * r, z = sin(a) * r;
    if (rnd() < kelpDens(x, z)) tryColumn(x, z, zoneP(x, z) > 0.5 && rnd() < 0.5 ? 1 : rnd() < 0.03 ? 2 : 0);
  }

  // --- clusters of ribbon leaves on the ground
  const cluster = (x, y, z, n, type, lmin, lmax, wmin, wmax, tmax, sway) => {
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, r = rnd() * 0.5, L = rr(lmin, lmax);
      leaf(big, x + cos(a) * r, y - 0.15, z + sin(a) * r, L, a, rr(0.05, tmax), rr(wmin, wmax), sway, type, rnd(), rnd(), rr(0.3, 0.8));
    }
  };
  const HOT = [[0, 5, 30], [42, 30, 24], [6, 82, 34], [-58, 10, 24], [4, -88, 30], [-36, 44, 18], [-46, -60, 20]];
  const hot = (x, z) => { let h = 0.4; for (const p of HOT) h = max(h, sstep(p[2], p[2] * 0.4, hypot(x - p[0], z - p[1]))); return h; };
  rseed(3);
  for (let i = 0; i < 40000; i++) {
    const k = pickV(), x = T.wp[k], y = T.wp[k + 1], z = T.wp[k + 2], ny = T.wn[k + 1];
    if (hypot(x, z) > 172 || y > -6) continue;
    const h = hot(x, z), zp = zoneP(x, z), u = rnd();
    if (nearFly(x, y, z, 4) || hypot(x + 1, z - 2) < 9 || nearPose(x, z, 8)) continue;
    if (ny > 0.75 && u < 0.10 * h) cluster(x, y, z, 8 + rnd() * 14 | 0, 2, 1.0, 3.0, 0.13, 0.26, 0.6, 2.5);
    else if (ny > 0.6 && u < 0.10 * h + 0.07 * max(zp, h * 0.4)) cluster(x, y, z, 10 + rnd() * 18 | 0, rnd() < 0.8 ? 3 : 4, 0.9, 2.6, 0.14, 0.28, 0.9, 1.5);
    else if (ny < -0.35 && u < 0.5 * max(zp, 0.2)) { // hanging fronds
      const n = 12 + rnd() * 20 | 0;
      for (let j = 0; j < n; j++) leaf(big, x + rr(-0.6, 0.6), y + 0.2, z + rr(-0.6, 0.6), rr(0.8, 3.2), rnd() * TAU, PI - rr(0, 0.4), rr(0.08, 0.18), 0, zp > 0.3 || rnd() < 0.5 ? 6 : 0, rnd(), rnd(), rr(0.3, 0.6));
    } else if (ny > -0.2 && ny < 0.8 && u < 0.07) { // wall tufts
      const yaw = atan2(T.wn[k + 2], T.wn[k]), n = 5 + rnd() * 7 | 0;
      for (let j = 0; j < n; j++) leaf(big, x, y, z, rr(0.5, 1.4), yaw + rr(-0.9, 0.9), rr(0.3, 1.1), rr(0.06, 0.12), 0.5, zp > 0.4 && rnd() < 0.6 ? 3 : 0, rnd(), rnd(), rr(0.2, 0.6));
    }
  }
  // --- ground cover: dense carpets of small tufts in the magenta patches
  rseed(4);
  for (const p of MAGENTA) for (let i = p[2] * p[2] * PI * 45; i > 0; i--) {
    const a = rnd() * TAU, r = sqrt(rnd()) * p[2], x = p[0] + cos(a) * r, z = p[1] + sin(a) * r;
    if (rnd() > magAt(x, z) + 0.12 || nearPose(x, z)) continue;
    const f = floorsAt(x, z); if (!f.length) continue;
    const y = f[f.length - 2]; if (grad(x, y, z)[1] < 0.7) continue;
    const nl = 2 + (rnd() * 3 | 0), yw = rnd() * TAU;
    for (let j = 0; j < nl; j++) leaf(small, x, y - 0.03, z, rr(0.08, 0.26), yw + j * TAU / nl + rr(-0.4, 0.4), rr(0.15, 0.85), rr(0.035, 0.07), 0, 5, rnd(), rnd(), rr(0.3, 0.7));
    if (rnd() < 0.3) for (let j = 0; j < 2; j++) leaf(small, x + rr(-0.2, 0.2), y - 0.04, z + rr(-0.2, 0.2), rr(0.2, 0.55), rnd() * TAU, rr(0.05, 0.6), rr(0.03, 0.06), 0, 7, rnd(), rnd(), rr(0.3, 0.8));
    if (rnd() < 0.3) glint(x, y + rr(0.08, 0.22), z, 0, rnd(), 0.82 + rnd() * 0.18, rr(0.01, 0.02), 0);
  }
  rseed(5);
  for (let i = 0; i < 620000; i++) {
    const k = pickV(), ny = T.wn[k + 1];
    if (ny < 0.72) continue;
    const x = T.wp[k] + rr(-0.45, 0.45), z = T.wp[k + 2] + rr(-0.45, 0.45), y = T.wp[k + 1];
    if (hypot(x, z) > 170 || nearPose(x, z)) continue;
    const m = magAt(x, z), zp = zoneP(x, z), u = rnd();
    if (m > 0.3 && u < m * 0.9) for (let j = 0; j < 4; j++) leaf(small, x + rr(-0.1, 0.1), y - 0.05, z + rr(-0.1, 0.1), rr(0.12, 0.34), rnd() * TAU, rr(0.05, 0.75), rr(0.04, 0.08), 0, 5, rnd(), rnd(), rr(0.3, 0.7));
    else if (u < m * 0.9 + 0.5 * max(zp, hot(x, z)) * sstep(0.42, 0.6, fbm(x * 0.09, 9, z * 0.09, 2))) for (let j = 0; j < 3; j++) leaf(small, x + rr(-0.1, 0.1), y - 0.05, z + rr(-0.1, 0.1), rr(0.25, 0.7), rnd() * TAU, rr(0.1, 0.8), rr(0.05, 0.1), 0, 7, rnd(), rnd(), rr(0.3, 0.8));
  }

  // --- sponges and coral (clustered on rock)
  const spots = [];
  const ZS = [[-58, 8, 30, 1], [0, 0, 30, 0.7], [6, 84, 36, 0.9], [4, -88, 22, 0.6], [44, 20, 24, 0.5]];
  const zw = (x, z) => { let h = 0.45; for (const p of ZS) h = max(h, p[3] * sstep(p[2], p[2] * 0.4, hypot(x - p[0], z - p[1]))); return h; };
  rseed(6);
  for (let i = 0; i < 13000; i++) {
    const k = pickV(), x = T.wp[k], y = T.wp[k + 1], z = T.wp[k + 2];
    if (hypot(x, z) > 170 || y > -8 || T.wn[k + 1] < -0.15 || rnd() > zw(x, z) || nearFly(x, y, z, 3)) continue;
    const n0 = [T.wn[k], T.wn[k + 1], T.wn[k + 2]], [t1, t2] = tangent(n0), coral = T.wn[k + 1] > 0.85 || rnd() < 0.35, cnt = coral ? 2 + rnd() * 5 | 0 : 3 + rnd() * 9 | 0, sd = rnd();
    for (let j = 0; j < cnt; j++) {
      const a = rr(-1, 1) * (0.5 + cnt * 0.13), b = rr(-1, 1) * (0.5 + cnt * 0.13);
      const s = snap(x + t1[0] * a + t2[0] * b, y + t1[1] * a + t2[1] * b, z + t1[2] * a + t2[2] * b, n0);
      if (!s) continue;
      let ux = s[3], uy = s[4] + (coral ? 0.9 : 1.1), uz = s[5]; const l = hypot(ux, uy, uz); ux /= l; uy /= l; uz /= l;
      const q = qMul(qFromY(ux, uy, uz), qAxis(0, 1, 0, rnd() * TAU)), sc = coral ? rr(0.5, 1.5) : rr(0.35, 0.9) * (rnd() < 0.1 ? 1.6 : 1);
      solid(coral ? 7 + (rnd() * 3 | 0) : 4 + (rnd() * 3 | 0), s[0] - ux * 0.12 * sc, s[1] - uy * 0.12 * sc, s[2] - uz * 0.12 * sc, sc, q, coral ? 5 : 4, fract(sd + rr(-0.03, 0.03)), 1, 0);
    }
    if (!coral && rnd() < 0.3) spots.push([x + n0[0], y + n0[1] + 0.5, z + n0[2]]);
  }

  // dense sponge / coral gardens: x, z, radius, count
  rseed(7);
  for (const g of [[-68, -6, 9, 260], [-66, 6, 7, 160], [16, 72, 7, 200], [-6, 74, 6, 120], [-13, -2, 6, 80], [8, -88, 8, 160], [44, 12, 7, 120], [-62, 22, 6, 140], [-47, 40, 6, 140], [-30, 47, 6, 120], [-12, 48, 5, 100], [14, 28, 6, 140], [28, 45, 6, 120], [-36, -76, 6, 130], [-49, -58, 6, 130], [-58, -38, 6, 120]]) {
    let made = 0;
    for (let i = 0; i < 400000 && made < g[3]; i++) {
      const k = pickV(), x = T.wp[k], y = T.wp[k + 1], z = T.wp[k + 2];
      if (hypot(x - g[0], z - g[1]) > g[2] || y > -14 || T.wn[k + 1] < -0.1 || nearFly(x, y, z, 2.2)) continue;
      made++;
      const coral = T.wn[k + 1] > 0.85 || rnd() < 0.3, nx = T.wn[k], ny = T.wn[k + 1] + (coral ? 0.9 : 1.1), nz = T.wn[k + 2], l = hypot(nx, ny, nz);
      const sc = coral ? rr(0.5, 1.4) : rr(0.35, 0.9) * (rnd() < 0.15 ? 1.7 : 1);
      solid(coral ? 7 + (rnd() * 3 | 0) : 4 + (rnd() * 3 | 0), x - nx / l * 0.1 * sc, y - ny / l * 0.1 * sc, z - nz / l * 0.1 * sc, sc, qMul(qFromY(nx / l, ny / l, nz / l), qAxis(0, 1, 0, rnd() * TAU)), coral ? 5 : 4, rnd(), 1, 0);
    }
  }
  // --- rocks: floating boulder clusters + scattered ground rocks
  const BOULD = [[-11, -11, -105, 14, 5], [-56, -19, -18, 18, 6], [10, -13, -88, 22, 7], [24, -15, -24, 22, 7], [-18, -12, 4, 14, 6], [30, -14, 30, 16, 6], [36, -12, -70, 22, 8], [-30, -13, -84, 16, 7], [-58, -14, 0, 14, 6], [19, -13, 98, 18, 6], [62, -9, 34, 14, 6]];
  rseed(8);
  for (let i = 0; i < 9; i++) { const a = rnd() * TAU, r = rr(60, 150); BOULD.push([cos(a) * r, rr(-20, -9), sin(a) * r, 10 + rnd() * 12 | 0, rr(5, 9)]); }
  for (const b of BOULD) for (let i = 0; i < b[3]; i++) {
    const sc = rnd() < 0.12 ? rr(1.8, 3.2) : rr(0.35, 1.5);
    const x = b[0] + rr(-1, 1) * b[4], y = b[1] + rr(-1, 1) * b[4] * 0.6, z = b[2] + rr(-1, 1) * b[4];
    if (Dw(x, y, z) > -sc) continue;
    const bob = rr(0.12, 0.4), sd = rnd();
    solid(rnd() * 4 | 0, x, min(y, -2 - sc), z, sc, qRand(), 1, sd, 1, bob);
    if (sc > 1.1) for (let j = 0; j < 7; j++) solid(rnd() * 4 | 0, x + rr(-1.6, 1.6) * sc, min(y, -2 - sc) + rr(-1.4, 1) * sc, z + rr(-1.6, 1.6) * sc, rr(0.1, 0.35), qRand(), 1, sd, 1, bob);
  }
  rseed(9);
  for (let i = 0; i < 2600; i++) {
    const k = pickV(); if (T.wn[k + 1] < 0.7 || hypot(T.wp[k], T.wp[k + 2]) > 170 || nearFly(T.wp[k], T.wp[k + 1], T.wp[k + 2], 6)) continue;
    const sc = rr(0.25, 1.3) * (rnd() < 0.1 ? 2 : 1);
    solid(rnd() * 4 | 0, T.wp[k], T.wp[k + 1] + sc * 0.2, T.wp[k + 2], sc, qRand(), 1, rnd(), 1, 0);
  }

  rseed(10);
  for (let i = 0; i < 60000; i++) {
    const k = pickV(), x = T.wp[k], y = T.wp[k + 1], z = T.wp[k + 2], ny = T.wn[k + 1];
    if (hypot(x, z) > 172 || y > -3 || (ny > 0.8 && rnd() < 0.6) || nearFly(x, y, z, 3.5)) continue;
    const sc = (0.35 + 2.1 * pow(rnd(), 2.6)) * (ny > 0.8 ? 0.5 : 1), q = qRand();
    chunks[(sc > 1.15 ? 3 : 0) + (rnd() * 3 | 0)][cellOf(x, z)].push(x - T.wn[k] * sc * 0.3, y - ny * sc * 0.3, z - T.wn[k + 2] * sc * 0.3, sc, q[0], q[1], q[2], q[3], 1, rnd(), sc > 1.15 ? 0 : 96, 0);
  }
  rseed(11);
  for (let i = 0; i < 170000; i++) { // pebbles and rubble on the sea floor
    const k = pickV(), x = T.wp[k] + rr(-0.4, 0.4), z = T.wp[k + 2] + rr(-0.4, 0.4), y = T.wp[k + 1];
    if (T.wn[k + 1] < 0.8 || hypot(x, z) > 170 || nearFly(x, y, z, 1.3)) continue;
    const sc = 0.05 + 0.3 * pow(rnd(), 2), q = qRand();
    nth++ % THIN || chunks[6][cellOf(x, z)].push(x, y - sc * 0.25, z, sc, q[0], q[1], q[2], q[3], 1, rnd(), 44, 0);
  }
  // --- set pieces
  const gy = (x, z) => { const f = floorsAt(x, z); return f.length ? f[f.length - 2] : -45; };
  solid(11, 59.5, -23, 6, 1, qMul(qAxis(0, 1, 0, -PI / 2), qMul(qAxis(0, 0, 1, -0.1), qAxis(1, 0, 0, 0.32))), 3, 0.5, 1, 0); // ship hull
  // barrel sponges in front of viewpoint 4, small sponges near (-5, -4)
  rseed(12);
  for (const b of [[7, 3.2, 1.3, 4], [8.4, 4.6, 1.0, 6], [9.6, 2.6, 1.5, 4], [11, 5, 1.1, 5], [8, -3.6, 1.2, 4], [12.5, 2, 1.2, 6], [9, 3.9, 0.8, 4]]) { const p = rel(3, b[0], b[1]), c = POSES[3]; let ux = (c[0] - p[0]) * 0.07, uz = (c[2] - p[1]) * 0.07; const l = hypot(ux, 1, uz); solid(b[3], p[0], gy(p[0], p[1]) - 0.1, p[1], b[2], qFromY(ux / l, 1 / l, uz / l), 4, rnd(), 1, 0); }
  for (let i = 0; i < 9; i++) { const a = rnd() * TAU; const x = -5 + cos(a) * rr(1.2, 2.6), z = -4 + sin(a) * rr(1.5, 4); solid(6, x, gy(x, z) + 0.05, z, rr(0.4, 0.9), qAxis(0, 1, 0, rnd() * 6), 4, rnd(), 1, 0); }

  // --- bubbles
  const VENTS = [[4, -44, -3], [4.5, -44, -3.5], [-1, -44, 2], [2, -44, -1], [5.5, -44, -7], [3, -44, -9], [6, -44, -90], [8, -44, -84], [4, -44, -93], [-9, -44, 3], [5, -35, -86], [9, -37, -92], [40, -44, 20], [-56, -44, 12], [10, -44, 80], [-2, -44, 30], [0, -44, -30], [12, -44, 2], [6, -44, -2], [46, -44, 30], [-20, -44, -103], [-52, -44, -12], [4, -44, 70], [9, -44, -74], [4, -44, -78], [14, -44, 26], [26, -44, 40], [-45, -44, -64], [-55, -44, -40], [-58, -44, 22], [-40, -44, 40], [-14, -44, 45], [-1, -44, -9], [-7, -44, -6]];
  rseed(13);
  for (const s of spots) if (rnd() < 0.28) VENTS.push(s);
  for (const v of VENTS) {
    const n = 90 + rnd() * 70 | 0, y0 = v[1] === -44 ? gy(v[0], v[2]) : v[1];
    for (let i = 0; i < n; i++) {
      const sz = rnd() < 0.24 ? rr(0.1, 0.3) : rr(0.025, 0.08);
      bubbles.push(v[0] + rr(-0.3, 0.3), y0, v[2] + rr(-0.3, 0.3), sz, rnd(), rr(1.1, 2.4) * (0.6 + sz * 3), -y0 - 0.2, rr(0.05, 0.16));
    }
  }

  // --- pack leaves (36 bytes: 8 floats + 4 unorm8), sorted by culling cell
  const pack = (L, step = 1, wm = 1) => {
    let n = 0; const start = new Uint32Array(nCells + 1);
    for (let c = 0; c < nCells; c++) { start[c] = n; const a = L[c]; for (let i = 0, idx = 0; i < a.length; i += 12, idx++) if (!(idx % step) || a[i + 8] === 1) n++; }
    start[nCells] = n;
    const buf = new ArrayBuffer(n * 36), f = new Float32Array(buf), u8 = new Uint8Array(buf), lo = new Float32Array(nCells).fill(1e9), hi = new Float32Array(nCells).fill(-1e9);
    let k = 0;
    for (let c = 0; c < nCells; c++) {
      const a = L[c]; for (let i = 0, idx = 0; i < a.length; i += 12, idx++) if (!(idx % step) || a[i + 8] === 1) {
        for (let j = 0; j < 8; j++) f[k * 9 + j] = a[i + j];
        f[k * 9 + 6] *= wm;
        u8[k * 36 + 32] = a[i + 8]; u8[k * 36 + 33] = a[i + 9] * 255; u8[k * 36 + 34] = a[i + 10] * 255; u8[k * 36 + 35] = a[i + 11] * 255;
        const y = a[i + 1], l = a[i + 3]; if (y - l < lo[c]) lo[c] = y - l; if (y + l > hi[c]) hi[c] = y + l;
        k++;
      }
    }
    return { buf, n, start, lo, hi };
  };

  // --- half-res volume: r = openness, g = skylight
  const hx = NX / 2, hy = NY / 2, hz = NZ / 2, volD = new Uint8Array(hx * hy * hz * 2);
  let Lp = new Float32Array(hx * hz).fill(1), Ln = new Float32Array(hx * hz), tmp = new Float32Array(hx * hz);
  for (let y = hy - 1; y >= 0; y--) {
    for (let z = 0; z < hz; z++) for (let x = 0; x < hx; x++) { const i = x + hx * z; tmp[i] = (Lp[x > 0 ? i - 1 : i] + 2 * Lp[i] + Lp[x < hx - 1 ? i + 1 : i]) * 0.25; }
    for (let z = 0; z < hz; z++) for (let x = 0; x < hx; x++) {
      const i = x + hx * z, b = (tmp[z > 0 ? i - hx : i] + 2 * tmp[i] + tmp[z < hz - 1 ? i + hx : i]) * 0.25;
      const g0 = gi(x * 2, y * 2, z * 2);
      const d = (D[g0] + D[g0 + 1] + D[g0 + NX] + D[g0 + NX + 1] + D[g0 + NX * NY] + D[g0 + NX * NY + 1] + D[g0 + NX * NY + NX] + D[g0 + NX * NY + NX + 1]) * 0.125;
      const o = x + hx * (y + hy * z);
      const l = b * clamp(0.5 - d / 1.5, 0, 1) * (1 - min(kelpAbs[o], 0.5));
      Ln[i] = l;
      volD[o * 2] = clamp(0.5 - d / 12, 0, 1) * 255; volD[o * 2 + 1] = min(1, b) * 255;
    }
    const t = Lp; Lp = Ln; Ln = t;
  }

  // --- ground map: r magenta cover, b purple zone, a sand
  const gm = new Uint8Array(512 * 512 * 4);
  for (let j = 0; j < 512; j++) for (let i = 0; i < 512; i++) {
    const x = (i + 0.5) / 512 * 384 - 192, z = (j + 0.5) / 512 * 384 - 192, o = (i + 512 * j) * 4;
    gm[o] = magAt(x, z) * 255; gm[o + 2] = zoneP(x, z) * 255; gm[o + 3] = sstep(0.42, 0.6, fbm(x * 0.04, 3, z * 0.04, 3)) * 255;
  }

  // --- fish schools + animated megafauna (cx, cy, cz, orbitR, phase, omega, scale, seed)
  const fish = [];
  rseed(14);
  const SCH = [[-2, -36, -10, 15, 520, 0.3, 1, 0.945], [8, -30, -70, 22, 420, 0.32, -1], [48, -30, 14, 18, 360, 0.3, 1], [-58, -30, -8, 11, 420, 0.28, -1, 0.3], [8, -36, 84, 16, 320, 0.28, 1],
  [-90, -28, -70, 25, 300, 0.3, 1], [95, -30, 70, 25, 300, 0.3, -1], [0, -22, 20, 30, 380, 0.34, -1], [-30, -30, -100, 18, 300, 0.3, 1], [16, -36, 30, 12, 300, 0.3, 1], [-48, -34, -58, 12, 300, 0.3, -1], [-45, -35, 38, 14, 320, 0.3, 1]];
  const fDiv = LV > 1 ? 3 : 1;
  for (const s of SCH) { const ss = s[7] === undefined ? rnd() : s[7], cnt = Math.max(20, Math.round(s[4] / fDiv)); for (let i = 0; i < cnt; i++) fish.push(s[0], s[1], s[2], s[3], rnd(), s[6] * 1.9 / s[3], s[5], ss); }

  const mantas = [];
  for (const m of [[1, -28, 3.5, 14, 3.012, 0.085, 3.6, 0.1], [49, -31, 24.5, 5, 0.029, -0.08, 3.7, 0.4], [0, -14, -80, 34, 0.3, 0.06, 5.2, 0.7], [-50, -18, 20, 26, 5, -0.075, 3.8, 0.55], [10, -16, 86, 26, 2.2, 0.07, 4.4, 0.85], [20, -11, -20, 46, 4.2, -0.045, 5.6, 0.25]]) mantas.push(...m);

  const orcas = [];
  for (const o of [[4, -12, -82, 36, 0.8, 0.042, 6.2, 0.15], [-18, -10, 18, 42, 2.7, -0.038, 6.8, 0.55], [34, -14, -42, 30, 4.9, 0.045, 5.8, 0.82]]) orcas.push(...o);

  const hammerheads = [];
  for (const h of [[52, -24, 18, 22, 1.1, 0.072, 4.2, 0.2], [-58, -22, 6, 18, 3.8, -0.068, 4.5, 0.6], [2, -24, -16, 20, 0.4, 0.075, 4.0, 0.35], [12, -22, 82, 24, 5.1, -0.065, 4.6, 0.9]]) hammerheads.push(...h);

  const axolotls = [];
  for (const a of [[6, -29, 80, 16, 1.4, 0.055, 4.2, 0.25], [-4, -32, 10, 14, 4.2, -0.058, 3.8, 0.65], [8, -28, -76, 20, 2.5, 0.05, 4.5, 0.88]]) axolotls.push(...a);

  // --- drifting particles
  const snow = new Float32Array(9000 * 4);
  for (let i = 0; i < snow.length; i++) snow[i] = rnd();

  const sol = { data: [], ranges: [] }; let si = 0;
  for (let m = 0; m < 12; m++) { const a = solids[m] || []; sol.ranges.push([si, a.length / 12]); si += a.length / 12; for (let i = 0; i < a.length; i++) sol.data.push(a[i]); }
  const packC = (L) => {
    let n = 0; const start = new Uint32Array(nCells + 1);
    for (let c = 0; c < nCells; c++) { start[c] = n; n += L[c].length / 12; }
    start[nCells] = n;
    const data = new Float32Array(n * 12), lo = new Float32Array(nCells).fill(1e9), hi = new Float32Array(nCells).fill(-1e9);
    let k = 0;
    for (let c = 0; c < nCells; c++) { const a = L[c]; for (let i = 0; i < a.length; i += 12) { for (let j = 0; j < 12; j++) data[k++] = a[i + j]; lo[c] = min(lo[c], a[i + 1] - 3); hi[c] = max(hi[c], a[i + 1] + 3); } }
    return { data, n, start, lo, hi };
  };
  return {
    gy, glints: new Float32Array(glints), chunks: chunks.map(packC), props: props.map(packC),
    big: pack(big), bigF: pack(big, LV > 1 ? 1 : 2, LV > 1 ? 1.45 : 1.5), small: pack(small),
    solids: { data: new Float32Array(sol.data), ranges: sol.ranges }, bubbles: new Float32Array(bubbles),
    volD, gm, fish: new Float32Array(fish), mantas: new Float32Array(mantas),
    orcas: new Float32Array(orcas), hammerheads: new Float32Array(hammerheads), axolotls: new Float32Array(axolotls),
    schools: SCH.map((s) => [s[0], s[1], s[2], s[3]]),
    snow,
  };
}
const fract = (x) => x - floor(x);

// ---------------------------------------------------------------- procedural meshes
function meshChunk(sd, sub = 2, det = sub > 2) {
  if (LV > 1 && sub > 1) sub--; // Low: a quarter of the triangles
  rseed(100 + sd);
  const pl = []; for (let i = 0; i < 4; i++) { const q = qRand(); pl.push([q[0], q[1], q[2], rr(0.8, 0.98)]); const l = hypot(q[0], q[1], q[2]) || 1; pl[i][0] /= l; pl[i][1] /= l; pl[i][2] /= l; }
  return icosphere(sub, (x, y, z) => {
    let r = 1 + (fbm(x * 1.6 + sd, y * 1.6, z * 1.6, 2) - 0.5) * 0.9 + (det ? (fbm(x * 4 + sd, y * 4, z * 4, 2) - 0.5) * 0.25 : 0);
    let px = x * r, py = y * r * 0.8, pz = z * r;
    for (const p of pl) { const d = px * p[0] + py * p[1] + pz * p[2] - p[3]; if (d > 0) { px -= p[0] * d; py -= p[1] * d; pz -= p[2] * d; } }
    return [px, py, pz];
  });
}
function meshLathe(prof, seg, lump, ribs = 0) {
  const m = new Mesh(), rings = [];
  for (const [r, h, ao] of prof) { const ring = []; for (let s = 0; s < seg; s++) { const a = s / seg * TAU, rl = r * (1 + lump * (fbm(cos(a) * 1.5 + h * 2, h * 3, sin(a) * 1.5, 2) - 0.5) + 0.07 * cos(ribs * a + h * 1.5)); ring.push(m.v(cos(a) * rl, h, sin(a) * rl, ao)); } rings.push(ring); }
  for (let k = 0; k < rings.length - 1; k++) for (let s = 0; s < seg; s++) { const s2 = (s + 1) % seg; m.quad(rings[k][s], rings[k + 1][s], rings[k + 1][s2], rings[k][s2]); }
  return m;
}
function meshCoral(fan, lo = LV > 1) {
  rseed(200 + fan);
  const m = new Mesh();
  const nrm = (v) => { const l = hypot(...v) || 1; return v.map((c) => c / l); };
  const br = (p, d, r, len, depth) => {
    const pts = [p]; let q = p;
    for (let i = 0; i < 3; i++) { d = nrm([d[0] + rr(-0.3, 0.3), d[1] + rr(-0.1, 0.3), d[2] + (fan ? rr(-0.05, 0.05) : rr(-0.3, 0.3))]); q = [q[0] + d[0] * len / 3, q[1] + d[1] * len / 3, q[2] + d[2] * len / 3]; pts.push(q); }
    if (!depth) pts.push([q[0] + d[0] * r * 1.6, q[1] + d[1] * r * 1.6, q[2] + d[2] * r * 1.6]);
    if (lo) m.tube(depth ? [pts[0], pts[3]] : [pts[0], pts[3], pts[4]], (k) => (k > 1 ? r * 0.36 : r * (1 - 0.22 * k)) * 1.25, 3, true, (k) => clamp(1 - (depth + 1 - k) / 5, 0, 1));
    else m.tube(pts, (k) => k > 3 ? r * 0.36 : r * (1 - 0.22 * k / 3), fan ? 5 : 6, true, (k) => clamp(1 - (depth + 1 - k / 3) / 5, 0, 1));
    if (depth > 0) { const n = 2 + (rnd() < 0.5); for (let i = 0; i < n; i++) br(q, nrm([d[0] + rr(-0.8, 0.8), d[1] + rr(-0.1, 0.5), d[2] + (fan ? rr(-0.08, 0.08) : rr(-0.8, 0.8))]), r * 0.78, len * 0.8, depth - 1); }
  };
  const n0 = fan ? 1 : 2 + (rnd() * 2 | 0);
  for (let i = 0; i < n0; i++) br([rr(-0.08, 0.08), 0, rr(-0.08, 0.08)], nrm([rr(-0.5, 0.5), 1, fan ? 0 : rr(-0.5, 0.5)]), fan ? 0.06 : 0.08, fan ? 0.5 : 0.45, 3);
  return m;
}
function meshTubes() {
  rseed(210);
  const m = new Mesh();
  for (let i = 0; i < 9; i++) {
    const a = rnd() * TAU, r0 = rr(0, 0.28), h = rr(0.45, 1.1), rad = rr(0.07, 0.12), lean = rr(0.05, 0.3), pts = [];
    for (let k = 0; k <= 4; k++) pts.push([cos(a) * (r0 + lean * k / 4 * h), h * k / 4, sin(a) * (r0 + lean * k / 4 * h)]);
    m.tube(pts, (k) => rad * (0.8 + 0.25 * k / 4), 12, false, (k) => 0.35 + 0.65 * k / 4);
    // rim + dark throat
    const e = pts[4], n = m.p.length / 3, c = m.v(e[0], e[1] - rad * 1.2, e[2], 0.05);
    for (let s2 = 0; s2 < 12; s2++) m.tri(n - 12 + s2, n - 12 + (s2 + 1) % 12, c);
  }
  return m;
}
// sunken ship (bow at +x): keel with stem and stern posts, curved ribs, hull planking with a breach,
// raised stern castle with transom, deck remnants, two masts with yards, bowsprit
function meshShip() {
  rseed(220);
  const m = new Mesh(), Lh = 17, B = 5.6, Dp = 7.6;
  const hb = (x) => B * pow(max(1 - pow(abs(x / Lh), x < 0 ? 3.6 : 2.6), 0), 0.5);
  const dp = (x) => Dp * (1 - 0.36 * pow(abs(x / Lh), 2.5));
  const sheer = (x) => 0.5 + (x > 0 ? 3.0 : 3.8) * pow(abs(x / Lh), 2.2);
  const pt = (x, ph, off = 0) => { const b = hb(x) + off, d = dp(x) + off, s = sheer(x); return [x, s - (d + s) * pow(max(cos(ph), 0), 0.66), b * Math.sign(ph) * pow(abs(sin(ph)), 0.8)]; };
  const out = (p) => { const l = hypot(p[1] + 0.5, p[2] * 1.3) || 1; return [0, (p[1] + 0.5) / l, p[2] * 1.3 / l]; };
  const up = () => [0, 1, 0];
  const keel = [];
  for (let i = 0; i <= 44; i++) { const x = mix(-Lh - 1.0, Lh + 2.4, i / 44), e = max(abs(x) / Lh - 0.78, 0) * 4.2; keel.push([x, -dp(clamp(x, -Lh, Lh)) - 0.3 + e * e * e * 4.2, 0]); }
  m.sweep(keel, 0.55, 0.95, up);
  for (let x = -Lh + 0.7; x < Lh - 0.3; x += 0.8) {
    const a0 = rnd() < 0.1 ? rr(-0.9, -0.2) : -PI / 2, a1 = rnd() < 0.1 ? rr(0.2, 0.9) : PI / 2, pts = [];
    for (let i = 0; i <= 16; i++) pts.push(pt(x, mix(a0, a1, i / 16)));
    m.sweep(pts, 0.24, 0.3, out);
  }
  const holeX = rr(-6, 2), holeS = rnd() < 0.5 ? 1 : -1;
  const BR = [[holeX, holeS * 0.8, 3.2, 0.42], [7, -holeS * 0.95, 2.4, 0.34], [12, holeS * 0.5, 1.7, 0.28], [-11, -holeS * 0.55, 2.1, 0.3]];
  const holed = (x, ph) => { for (const h of BR) { const a = (x - h[0]) / h[2], b = (ph - h[1]) / h[3]; if (a * a + b * b < 1 + 0.45 * sin(x * 3.1 + ph * 9)) return true; } return false; };
  const NS = 14, xs = []; for (let x = -Lh + 0.35; x <= Lh - 0.3; x += 0.85) xs.push(x);
  for (let j = 0; j < NS; j++) {
    const p0 = mix(-1.5, 1.5, j / NS), p1 = mix(-1.5, 1.5, (j + 1) / NS), sg = p0 + p1 < 0 ? -1 : 1, lo = sg < 0 ? p1 : p0, hi = sg < 0 ? p0 : p1;
    let pv = null;
    for (const x of xs) {
      const cu = [m.v(...pt(x, lo, 0.27)), m.v(...pt(x, hi, 0.14)), m.v(...pt(x, lo, 0.1)), m.v(...pt(x, hi, 0.1))];
      if (pv && !holed(x - 0.42, (p0 + p1) / 2)) {
        if (sg > 0) { m.quad(pv[0], pv[1], cu[1], cu[0]); m.quad(pv[2], cu[2], cu[3], pv[3]); }
        else { m.quad(pv[0], cu[0], cu[1], pv[1]); m.quad(pv[2], pv[3], cu[3], cu[2]); }
      }
      pv = cu;
    }
  }
  for (const sgn of [-1, 1]) {
    let pts = []; for (let x = -Lh + 0.6; x <= Lh - 0.6; x += 1) pts.push(pt(x, sgn * PI / 2, 0.2)); m.sweep(pts, 0.3, 0.28, up);
    // stern castle bulwarks
    for (let j = 0; j < 3; j++) { pts = []; for (let x = -Lh + 0.4; x <= -Lh + 8.5 - j; x += 0.9) pts.push([x, sheer(x) + 0.55 + j * 0.86, sgn * (max(hb(x), 2.6) + 0.15)]); m.sweep(pts, 0.82, 0.09, () => [0, 0, sgn]); }
  }
  // transom
  for (let y = -3; y < sheer(-Lh) + 3; y += 0.86) { const w = max(1.2, 2.9 * sstep(-4.5, 1.5, y)); if (rnd() < 0.9) m.sweep([[-Lh + 0.35, y, -w], [-Lh + 0.35, y, w]], 0.82, 0.1, () => [1, 0, 0]); }
  for (let x = -Lh + 2; x < Lh - 2; x += rr(1.8, 3.2)) m.sweep([[x, sheer(x) - 0.25, -hb(x)], [x, sheer(x) - 0.2, 0], [x, sheer(x) - 0.25, hb(x)]], 0.26, 0.26, up);
  for (let z = -3.9; z <= 3.9; z += 0.62) { let x = -Lh + rr(1, 5); while (x < Lh - 4) { const x1 = min(x + rr(3, 9), Lh - 3.5); if (rnd() < 0.6) { const pts = []; for (let xx = x; xx <= x1; xx += 1) if (hb(xx) > abs(z) + 0.3) pts.push([xx, sheer(xx) - 0.05, z]); if (pts.length > 1) m.sweep(pts, 0.56, 0.07, up); } x = x1 + rr(0.5, 3); } }
  // foremast with yard, broken main mast, bowsprit
  m.sweep([[7, -Dp + 0.6, 0], [7.1, 1, 0], [7.4, 8, 0.3], [7.8, 15, 0.8]], (k) => 0.62 - k * 0.1, (k) => 0.62 - k * 0.1, () => [1, 0, 0]);
  m.sweep([[7.5, 9.5, -5.2], [7.5, 9.6, 0.3], [7.5, 9.2, 5.6]], 0.26, 0.26, up);
  m.sweep([[7.7, 13.2, -3.2], [7.7, 13.3, 3.6]], 0.2, 0.2, up);
  m.sweep([[-3, -Dp + 0.6, 0], [-3.2, 1, 0.2], [-3.9, 6, 1.0], [-5.2, 9.5, 2.6]], (k) => 0.74 - k * 0.1, (k) => 0.74 - k * 0.1, () => [1, 0, 0]);
  m.sweep([[Lh + 1.4, 2.6, 0], [Lh + 8, 5.2, 0.2]], 0.34, 0.34, up);
  return m;
}
// manta ray: span along x (half span = 1), nose +z; aux = span coordinate for the flap animation
function meshManta() {
  const m = new Mesh(), NU = LV > 1 ? 52 : 104, M = LV > 1 ? 18 : 28, rings = [];
  const wingZ = (au) => {
    const headNotch = -0.052 * exp(-pow(au / 0.095, 2));
    const brow = 0.068 * exp(-pow((au - 0.155) / 0.065, 2));
    let zl = 0.50 - 0.69 * pow(au, 1.32) - 0.07 * pow(au, 4.5) + brow + headNotch;
    const tailBase = -0.14 * exp(-pow(au / 0.16, 2));
    const sickle = 0.11 * exp(-pow((au - 0.52) / 0.24, 2));
    const zt = -0.35 + tailBase + 0.12 * pow(au, 0.9) + sickle - 0.04 * pow(au, 4);
    if (zl < zt + 0.003) zl = zt + 0.003;
    return [zl, zt];
  };
  for (let j = 0; j <= NU; j++) {
    const u = -cos(j / NU * PI), au = abs(u);
    const [zl, zt] = wingZ(au);
    const bodyTh = 0.118 * exp(-pow(au / 0.20, 2)) + 0.016 * exp(-pow((au - 0.22) / 0.10, 2));
    const wingTh = 0.068 * pow(max(1 - au, 0), 1.15) + 0.003;
    const th = bodyTh + wingTh;
    const dihedral = 0.032 * pow(au, 2.4);
    const spineW = exp(-pow(au / 0.048, 2));
    const mouthW = exp(-pow(au / 0.088, 2));
    const ring = [];
    for (let k = 0; k < M; k++) {
      const a = k / M * TAU, ca = cos(a), sa = sin(a);
      const chordT = 0.5 + 0.5 * ca;
      // hydrofoil cross-section: fuller forward, crisp tapered trailing edge
      const foil = sa * (0.48 + 0.52 * pow(chordT, 0.55)) * pow(max(chordT, 0.001), 0.18);
      const yScale = sa > 0 ? 1.08 : 0.84;
      const ridge = sa > 0 ? 0.013 * spineW * pow(sa, 3) * sin(chordT * PI) : 0;
      const camber = 0.016 * sin(chordT * PI) * (1 - 0.45 * au) + dihedral;
      const mouthIndent = -0.030 * mouthW * pow(sstep(0.84, 1.0, chordT), 2) * exp(-pow(sa / 0.36, 2));
      const z = mix(zt, zl, chordT) + mouthIndent;
      const y = camber + th * foil * yScale + ridge;
      ring.push(m.v(u, y, z, u));
    }
    rings.push(ring);
  }
  for (let j = 0; j < NU; j++) for (let k = 0; k < M; k++) { const k2 = (k + 1) % M; m.quad(rings[j][k], rings[j + 1][k], rings[j + 1][k2], rings[j][k2]); }
  // cleanly capped pointed wingtips
  const [zlTip, ztTip] = wingZ(1);
  const zTip = (zlTip + ztTip) * 0.5 - 0.006;
  const tipL = m.v(-1.008, 0.033, zTip, -1), tipR = m.v(1.008, 0.033, zTip, 1);
  for (let k = 0; k < M; k++) {
    const k2 = (k + 1) % M;
    m.tri(rings[0][k], rings[0][k2], tipL);
    m.tri(rings[NU][k], tipR, rings[NU][k2]);
  }
  // small iconic triangular dorsal fin at the tail base
  const dors = [];
  for (let j = 0; j <= 7; j++) {
    const t = j / 7, y = 0.022 + t * 0.088;
    const zl = -0.34 - 0.14 * pow(t, 1.25), zt = -0.50 - 0.03 * pow(t, 1.4);
    dors.push([[0, y, zl], [0, y, zt], 0.013 * pow(1 - t, 0.75) + 0.0015]);
  }
  const nDors = m.p.length / 3;
  addFin(m, dors, LV > 1 ? 8 : 12);
  for (let k = nDors; k < m.aux.length; k++) m.aux[k] = 0;
  // paired flat rounded pelvic fins flanking the tail base
  for (const sx of [-1, 1]) {
    const pelv = [];
    for (let j = 0; j <= 6; j++) {
      const t = j / 6, x = sx * (0.025 + t * 0.115), y = -0.020 - t * 0.012;
      const env = pow(max(sin(t * PI * 0.88 + 0.15), 0), 0.65);
      const zc = -0.48 - t * 0.055, halfC = 0.072 * env;
      pelv.push([[x, y, zc + halfC], [x, y, zc - halfC], 0.009 * pow(1 - t, 0.7) + 0.0015]);
    }
    const nPelv = m.p.length / 3;
    addFin(m, pelv, LV > 1 ? 8 : 10);
    for (let k = nPelv; k < m.aux.length; k++) m.aux[k] = sx * 0.05;
  }
  // long, smooth tapered whip tail
  const tailSegs = LV > 1 ? 12 : 18, tail = [];
  for (let i = 0; i <= tailSegs; i++) {
    const t = i / tailSegs;
    tail.push([0, -0.006 - 0.036 * pow(t, 1.35), -0.38 - t * 1.72]);
  }
  const n0 = m.p.length / 3;
  m.tube(tail, (k) => 0.026 * pow(1 - k / (tailSegs + 0.6), 1.45) + 0.0024, LV > 1 ? 6 : 8, true);
  for (let k = n0; k < m.aux.length; k++) m.aux[k] = 0;
  // sculpted ribbon-like inward-curling cephalic lobes (horns)
  const cSegs = LV > 1 ? 8 : 12, cSides = LV > 1 ? 8 : 12;
  for (const sx of [-1, 1]) {
    const n1 = m.p.length / 3, cPts = [];
    for (let i = 0; i <= cSegs; i++) {
      const t = i / cSegs;
      const cx = sx * (0.132 + 0.022 * sin(t * PI * 0.85) - 0.068 * pow(t, 1.75));
      const cy = -0.012 - 0.078 * pow(t, 1.35);
      const cz = 0.435 + 0.345 * t - 0.025 * t * t;
      cPts.push([cx, cy, cz]);
    }
    const cRings = [];
    for (let i = 0; i <= cSegs; i++) {
      const t = i / cSegs, p = cPts[i], pa = cPts[max(i - 1, 0)], pb = cPts[min(i + 1, cSegs)];
      let tx = pb[0] - pa[0], ty = pb[1] - pa[1], tz = pb[2] - pa[2];
      const tl = hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      // flattened vertical/inward-tilted ribbon basis (ax1 cross ax2 = t)
      let ax1x = -sx * (0.35 + 0.42 * t), ax1y = 0.88 - 0.25 * t, ax1z = 0;
      const d1 = ax1x * tx + ax1y * ty + ax1z * tz;
      ax1x -= tx * d1; ax1y -= ty * d1; ax1z -= tz * d1;
      const l1 = hypot(ax1x, ax1y, ax1z) || 1; ax1x /= l1; ax1y /= l1; ax1z /= l1;
      const ax2x = ty * ax1z - tz * ax1y, ax2y = tz * ax1x - tx * ax1z, ax2z = tx * ax1y - ty * ax1x;
      const env = sin(min(1, t * 0.82 + 0.18) * PI * 0.5) * pow(1 - t * 0.82, 0.72);
      const rw = 0.048 * env + 0.004, rt = 0.015 * env + 0.0025;
      const rRing = [];
      for (let s = 0; s < cSides; s++) {
        const an = s / cSides * TAU, ca = cos(an), sa = sin(an);
        // gentle inward scroll cup along the ribbon width
        const cup = sx * 0.009 * (ca * ca - 0.5) * (0.3 + 0.7 * t);
        rRing.push(m.v(
          p[0] + ax1x * ca * rw + ax2x * (sa * rt + cup),
          p[1] + ax1y * ca * rw + ax2y * (sa * rt + cup),
          p[2] + ax1z * ca * rw + ax2z * (sa * rt + cup),
          sx * 0.08
        ));
      }
      cRings.push(rRing);
    }
    for (let i = 0; i < cSegs; i++) for (let s = 0; s < cSides; s++) {
      const s2 = (s + 1) % cSides;
      m.quad(cRings[i][s], cRings[i][s2], cRings[i + 1][s2], cRings[i + 1][s]);
    }
    const ePt = cPts[cSegs], cTip = m.v(ePt[0], ePt[1], ePt[2] + 0.008, sx * 0.08), lastR = cRings[cSegs];
    for (let s = 0; s < cSides; s++) m.tri(lastR[s], lastR[(s + 1) % cSides], cTip);
    for (let k = n1; k < m.aux.length; k++) m.aux[k] = sx * 0.08;
    // lateral eye dome perched at the outer cephalic brow
    const ex = sx * 0.156, ey = 0.017, ez = 0.456;
    const eLat = 5, eLon = 10, eRings = [];
    for (let i = 0; i <= eLat; i++) {
      const phi = i / eLat * PI, sp = sin(phi), cp = cos(phi), eR = [];
      for (let s = 0; s < eLon; s++) {
        const th = s / eLon * TAU;
        eR.push(m.v(ex + sp * cos(th) * 0.019, ey + cp * 0.014, ez + sp * sin(th) * 0.021, sx * 0.14));
      }
      eRings.push(eR);
    }
    for (let i = 0; i < eLat; i++) for (let s = 0; s < eLon; s++) {
      const s2 = (s + 1) % eLon;
      m.quad(eRings[i][s], eRings[i][s2], eRings[i + 1][s2], eRings[i + 1][s]);
    }
  }
  return m;
}
// helper: loft an airfoil fin from spanwise sections [pLead, pTrail, halfThickness]
function addFin(m, secs, M = LV > 1 ? 8 : 14) {
  const N = secs.length, rings = [];
  for (let j = 0; j < N; j++) {
    const [p0, p1, th] = secs[j];
    const pPrev = secs[max(j - 1, 0)], pNext = secs[min(j + 1, N - 1)];
    const sx = (pNext[0][0] + pNext[1][0] - pPrev[0][0] - pPrev[1][0]) * 0.5;
    const sy = (pNext[0][1] + pNext[1][1] - pPrev[0][1] - pPrev[1][1]) * 0.5;
    const sz = (pNext[0][2] + pNext[1][2] - pPrev[0][2] - pPrev[1][2]) * 0.5;
    const lx = p0[0] - p1[0], ly = p0[1] - p1[1], lz = p0[2] - p1[2];
    let nx = ly * sz - lz * sy, ny = lz * sx - lx * sz, nz = lx * sy - ly * sx;
    const nl = hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    const ring = [];
    for (let k = 0; k < M; k++) {
      const a = k / M * TAU, c = 0.5 + 0.5 * cos(a), s = sin(a) * (0.65 + 0.35 * cos(a));
      ring.push(m.v(mix(p1[0], p0[0], c) + nx * th * s, mix(p1[1], p0[1], c) + ny * th * s, mix(p1[2], p0[2], c) + nz * th * s, 0));
    }
    rings.push(ring);
  }
  for (let j = 0; j < N - 1; j++) for (let k = 0; k < M; k++) { const k2 = (k + 1) % M; m.quad(rings[j][k], rings[j + 1][k], rings[j + 1][k2], rings[j][k2]); }
  // cap fin tip
  const last = rings[N - 1], [t0, t1] = secs[N - 1], tc = m.v((t0[0] + t1[0]) * 0.5, (t0[1] + t1[1]) * 0.5, (t0[2] + t1[2]) * 0.5, 0);
  for (let k = 0; k < M; k++) m.tri(last[k], tc, last[(k + 1) % M]);
}

// helper: watertight ellipsoid with verified outward normals (used for sculpted eyes)
function addEllipsoid(m, cx, cy, cz, rx, ry, rz, nLat = 6, nLon = 10) {
  const south = m.v(cx, cy - ry, cz, 0);
  const north = m.v(cx, cy + ry, cz, 0);
  const rings = [];
  for (let i = 1; i < nLat; i++) {
    const phi = (i / nLat - 0.5) * PI, cp = cos(phi), sp = sin(phi), r = [];
    for (let k = 0; k < nLon; k++) {
      const th = k / nLon * TAU;
      r.push(m.v(cx + rx * cp * cos(th), cy + ry * sp, cz + rz * cp * sin(th), 0));
    }
    rings.push(r);
  }
  for (let k = 0; k < nLon; k++) {
    const k2 = (k + 1) % nLon;
    m.tri(south, rings[0][k], rings[0][k2]);
    m.tri(north, rings[rings.length - 1][k2], rings[rings.length - 1][k]);
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < nLon; k++) {
      const k2 = (k + 1) % nLon;
      m.quad(rings[i][k], rings[i + 1][k], rings[i + 1][k2], rings[i][k2]);
    }
  }
}

// orca whale: nose +z, tail -z, dorsal +y; aux = spine swim weight (0 head -> 1 fluke tip) for vertical undulation
function meshOrca() {
  const m = new Mesh(), NZ = LV > 1 ? 30 : 60, M = LV > 1 ? 14 : 26, rings = [];
  for (let i = 0; i <= NZ; i++) {
    const t = i / NZ, z = mix(1.16, -1.10, t);
    // smooth blunt rostrum -> sculpted melon -> muscular fuselage -> vertically keeled peduncle
    const noseCap = pow(sstep(0.0, 0.075, t), 0.52);
    const env = pow(max(sin(t * PI), 0), 0.54);
    const melon = 0.088 * exp(-pow((t - 0.135) / 0.095, 2));
    const neckFull = 0.022 * exp(-pow((t - 0.28) / 0.14, 2));
    const tailTap = mix(1, 0.21, sstep(0.50, 0.96, t));
    const rx = (0.245 * env * tailTap + neckFull + 0.007) * noseCap * (1 - 0.26 * sstep(0.62, 1, t)) + 0.004;
    const ry = (0.275 * env * tailTap + melon + 0.007) * noseCap * (1 + 0.28 * sstep(0.66, 0.98, t)) + 0.004;
    const yc = 0.032 * exp(-pow((t - 0.15) / 0.13, 2)) - 0.042 * sstep(0.54, 1, t);
    // subtle dorsal blowhole depression at crown (t ≈ 0.18) and jaw crease along cheeks (t ≈ 0.04..0.18)
    const blowEnv = exp(-pow((t - 0.185) / 0.022, 2));
    const jawEnv = exp(-pow((t - 0.095) / 0.065, 2));
    const keelEnv = sstep(0.64, 0.92, t);
    const ring = [];
    for (let k = 0; k < M; k++) {
      const a = k / M * TAU, sa = sin(a), ca = cos(a);
      const flat = sa < 0 ? 0.85 : 1.06;
      // slight lateral compression into dorsal/ventral keel on caudal peduncle
      const keel = 1.0 + 0.14 * keelEnv * pow(abs(sa), 2.5);
      // subtle blowhole dimple on top midline
      const blowDimple = 1.0 - 0.055 * blowEnv * pow(max(sa, 0), 8.0);
      // subtle lower-jaw crease along sides of rostrum
      const jawCrease = 1.0 - 0.052 * jawEnv * exp(-pow((sa + 0.26) / 0.14, 2)) * pow(abs(ca), 1.4);
      ring.push(m.v(rx * ca * jawCrease, yc + ry * sa * flat * keel * blowDimple, z, 0));
    }
    rings.push(ring);
  }
  for (let i = 0; i < NZ; i++) for (let k = 0; k < M; k++) { const k2 = (k + 1) % M; m.quad(rings[i][k], rings[i + 1][k], rings[i + 1][k2], rings[i][k2]); }
  // clean nose & tail end caps (outward winding)
  const nosePt = m.v(0, -0.008, 1.175, 0), tailPt = m.v(0, -0.042, -1.125, 0);
  for (let k = 0; k < M; k++) {
    const k2 = (k + 1) % M;
    m.tri(nosePt, rings[0][k], rings[0][k2]);
    m.tri(tailPt, rings[NZ][k2], rings[NZ][k]);
  }

  // subtle glossy lateral eye domes (just ahead of the white eye patch)
  for (const sx of [-1, 1]) {
    addEllipsoid(m, sx * 0.174, 0.010, 0.872, 0.014, 0.016, 0.018, LV > 1 ? 4 : 6, LV > 1 ? 8 : 10);
  }

  // tall iconic curved falcate dorsal fin
  const dors = [], ND = LV > 1 ? 10 : 14;
  for (let j = 0; j <= ND; j++) {
    const u = j / ND, y = 0.16 + u * 0.60;
    const zl = 0.10 - 0.29 * pow(u, 1.25) - 0.04 * pow(u, 2.4);
    const zt = -0.27 - 0.09 * pow(u, 1.55) + 0.055 * sin(u * PI) * (1 - u * 0.35);
    dors.push([[0, y, zl], [0, y, zt], 0.040 * pow(1 - u, 0.72) + 0.003]);
  }
  addFin(m, dors, LV > 1 ? 10 : 16);

  // broad rounded paddle pectoral flippers (signature orca teardrop silhouette)
  const NP = LV > 1 ? 10 : 14;
  for (const sx of [-1, 1]) {
    const pec = [];
    for (let j = 0; j <= NP; j++) {
      const u = j / NP, x = sx * (0.15 + u * 0.46), y = -0.085 - u * 0.15 - 0.02 * sin(u * PI);
      const chord = 0.27 * pow(max(sin(u * PI * 0.85 + 0.26), 0), 0.58);
      const zc = 0.35 - u * 0.23;
      pec.push([[x, y, zc + chord * 0.56], [x, y, zc - chord * 0.44], 0.028 * pow(1 - u, 0.68) + 0.003]);
    }
    addFin(m, pec, LV > 1 ? 10 : 16);
  }

  // wide swept horizontal tail flukes with deep authentic median notch & capped tips
  const NF = LV > 1 ? 22 : 40, MF = LV > 1 ? 10 : 16, fr = [];
  for (let j = 0; j <= NF; j++) {
    const u = j / NF * 2 - 1, au = abs(u), x = u * 0.55;
    const zl = -0.97 - 0.25 * pow(au, 1.18) - 0.03 * pow(au, 2.5);
    const notch = 0.095 * exp(-pow(au / 0.068, 2));
    const zt = -1.27 - 0.14 * pow(au, 1.15) + notch;
    const th = 0.028 * pow(1 - au, 0.82) + 0.003, ring = [];
    for (let k = 0; k < MF; k++) {
      const a = k / MF * TAU;
      ring.push(m.v(x, -0.042 + th * sin(a) * (0.62 + 0.38 * cos(a)), mix(zt, zl, 0.5 + 0.5 * cos(a)), 0));
    }
    fr.push(ring);
  }
  for (let j = 0; j < NF; j++) for (let k = 0; k < MF; k++) { const k2 = (k + 1) % MF; m.quad(fr[j][k], fr[j + 1][k], fr[j + 1][k2], fr[j][k2]); }
  const fTipL = m.v(-0.565, -0.042, -1.32, 0), fTipR = m.v(0.565, -0.042, -1.32, 0);
  for (let k = 0; k < MF; k++) {
    const k2 = (k + 1) % MF;
    m.tri(fr[0][k], fr[0][k2], fTipL);
    m.tri(fr[NF][k], fTipR, fr[NF][k2]);
  }

  // assign smooth spine swim weight to aux (0 at head/chest -> 1 at tail fluke tips)
  for (let k = 0; k < m.aux.length; k++) m.aux[k] = pow(clamp((0.35 - m.p[k * 3 + 2]) / 1.72, 0, 1), 1.4);
  return m;
}

// hammerhead shark (Sphyrna mokarran — adults, alphas & baby Chuchudu): nose +z, tail -z, dorsal +y
function meshHammerhead() {
  const m = new Mesh(), NZ = LV > 1 ? 30 : 60, M = LV > 1 ? 14 : 26, rings = [];
  for (let i = 0; i <= NZ; i++) {
    const t = i / NZ, z = mix(1.03, -0.98, t);
    const nose = pow(sstep(0.0, 0.07, t), 0.58);
    const env = pow(max(sin(t * PI), 0), 0.58);
    const taper = mix(1, 0.17, sstep(0.44, 0.98, t));
    // muscular shoulder arch behind gills & sleek precaudal peduncle
    const shoulder = 0.022 * exp(-pow((t - 0.31) / 0.12, 2));
    const rx = (0.178 * env * taper + 0.006) * nose * (1 - 0.14 * sstep(0.68, 0.98, t)) + 0.004;
    const ry = (0.190 * env * taper + shoulder + 0.006) * nose * (1 + 0.12 * sstep(0.72, 0.98, t)) + 0.004;
    const yc = 0.026 * sin(t * PI) - 0.012 * exp(-pow((t - 0.08) / 0.08, 2));
    // recessed ventral crescent shark mouth (z ≈ 0.68..0.85) & 5 subtle lateral gill indentations (z ≈ 0.45..0.69)
    const mouthEnv = exp(-pow((t - 0.135) / 0.042, 2));
    const gillEnv = sstep(0.15, 0.18, t) * sstep(0.30, 0.27, t) * (0.5 + 0.5 * sin(z * 96.0));
    const keelEnv = sstep(0.74, 0.94, t);
    const ring = [];
    for (let k = 0; k < M; k++) {
      const a = k / M * TAU, sa = sin(a), ca = cos(a);
      const vFlat = sa < 0 ? 0.72 : 1.09;
      // sculpted ventral jaw recess
      const mouthCarve = 1.0 - 0.24 * mouthEnv * pow(max(-sa, 0), 2.2) * exp(-pow(ca / 0.55, 2));
      // subtle 5-slit gill grooves along lateral neck
      const gillCarve = 1.0 - 0.038 * gillEnv * exp(-pow(sa / 0.32, 2)) * pow(abs(ca), 2.0);
      // subtle lateral precaudal keel
      const keel = 1.0 + 0.12 * keelEnv * exp(-pow(sa / 0.22, 2)) * pow(abs(ca), 2.0);
      ring.push(m.v(rx * ca * gillCarve * keel, yc + ry * sa * vFlat * mouthCarve, z, 0));
    }
    rings.push(ring);
  }
  for (let i = 0; i < NZ; i++) for (let k = 0; k < M; k++) { const k2 = (k + 1) % M; m.quad(rings[i][k], rings[i + 1][k], rings[i + 1][k2], rings[i][k2]); }
  // clean nose & tail end caps
  const hNose = m.v(0, -0.008, 1.045, 0), hTail = m.v(0, 0.0, -1.00, 0);
  for (let k = 0; k < M; k++) {
    const k2 = (k + 1) % M;
    m.tri(hNose, rings[0][k], rings[0][k2]);
    m.tri(hTail, rings[NZ][k2], rings[NZ][k]);
  }

  // sculpted hydrofoil cephalofoil (central frontal indentation, twin narial notches, flared eye stalks & capped tips)
  const NH = LV > 1 ? 26 : 52, MH = LV > 1 ? 12 : 20, hr = [];
  for (let j = 0; j <= NH; j++) {
    const u = j / NH * 2 - 1, au = abs(u), x = u * 0.465;
    const centerNotch = 0.028 * exp(-pow(au / 0.095, 2));
    const narialNotch = 0.015 * exp(-pow((au - 0.66) / 0.075, 2));
    const zl = 1.085 - 0.125 * pow(au, 1.25) - centerNotch - narialNotch;
    const zt = 0.875 - 0.135 * pow(au, 1.15) - 0.045 * exp(-pow(au / 0.26, 2)) + 0.025 * exp(-pow((au - 0.94) / 0.12, 2));
    const eyeBulb = 0.025 * exp(-pow((au - 0.95) / 0.085, 2));
    const th = 0.036 * pow(1 - au * 0.52, 0.8) + 0.032 * exp(-pow(au / 0.24, 2)) + eyeBulb;
    const y0 = 0.010 - 0.018 * au * au, ring = [];
    for (let k = 0; k < MH; k++) {
      const a = k / MH * TAU, ca = cos(a), sa = sin(a);
      // slight hydrofoil camber: gently arched top, flatter ventral plane
      const cam = sa < 0 ? 0.78 : 1.08;
      ring.push(m.v(x, y0 + th * sa * cam * (0.66 + 0.34 * ca), mix(zt, zl, 0.5 + 0.5 * ca), 0));
    }
    hr.push(ring);
  }
  for (let j = 0; j < NH; j++) for (let k = 0; k < MH; k++) { const k2 = (k + 1) % MH; m.quad(hr[j][k], hr[j + 1][k], hr[j + 1][k2], hr[j][k2]); }
  // cleanly cap lateral hammer tips (outward winding)
  const hTipL = m.v(-0.478, -0.008, 0.88, 0), hTipR = m.v(0.478, -0.008, 0.88, 0);
  for (let k = 0; k < MH; k++) {
    const k2 = (k + 1) % MH;
    m.tri(hr[0][k], hr[0][k2], hTipL);
    m.tri(hr[NH][k], hTipR, hr[NH][k2]);
  }
  // protruding realistic shark eye domes on the outer tips of the cephalofoil
  for (const sx of [-1, 1]) {
    addEllipsoid(m, sx * 0.468, -0.006, 0.878, 0.018, 0.021, 0.022, LV > 1 ? 5 : 7, LV > 1 ? 8 : 12);
  }

  // tall sickle-curved first dorsal fin (iconic Sphyrna mokarran sail)
  const d1 = [], ND1 = LV > 1 ? 10 : 14;
  for (let j = 0; j <= ND1; j++) {
    const u = j / ND1, y = 0.12 + u * 0.48;
    const zl = 0.25 - 0.36 * pow(u, 1.15) - 0.04 * pow(u, 2.2);
    const zt = -0.11 - 0.17 * pow(u, 1.45) + 0.065 * sin(u * PI) * (1 - u * 0.3);
    d1.push([[0, y, zl], [0, y, zt], 0.024 * pow(1 - u, 0.78) + 0.002]);
  }
  addFin(m, d1, LV > 1 ? 10 : 16);

  // sleek curved second dorsal fin + opposing anal fin
  const d2 = [];
  for (let j = 0; j <= 7; j++) {
    const u = j / 7, y = 0.04 + u * 0.15;
    d2.push([[0, y, -0.53 - 0.14 * pow(u, 1.15)], [0, y, -0.68 - 0.05 * u + 0.025 * sin(u * PI)], 0.011 * (1 - u * 0.78) + 0.0015]);
  }
  addFin(m, d2, LV > 1 ? 8 : 10);
  const an = [];
  for (let j = 0; j <= 7; j++) {
    const u = j / 7, y = -0.04 - u * 0.125;
    an.push([[0, y, -0.55 - 0.13 * pow(u, 1.15)], [0, y, -0.70 - 0.05 * u + 0.022 * sin(u * PI)], 0.010 * (1 - u * 0.78) + 0.0015]);
  }
  addFin(m, an, LV > 1 ? 8 : 10);

  // cambered swept-back pectoral fins & pelvic fins
  const NP = LV > 1 ? 10 : 14;
  for (const sx of [-1, 1]) {
    const pec = [];
    for (let j = 0; j <= NP; j++) {
      const u = j / NP, x = sx * (0.12 + u * 0.56), y = -0.065 - u * 0.13 - 0.018 * sin(u * PI);
      const zl = 0.45 - 0.40 * pow(u, 1.08);
      const zt = 0.14 - 0.27 * pow(u, 1.18) + 0.045 * sin(u * PI) * (1 - u * 0.3);
      pec.push([[x, y, zl], [x, y, zt], 0.020 * pow(1 - u, 0.74) + 0.002]);
    }
    addFin(m, pec, LV > 1 ? 10 : 16);
    const pel = [];
    for (let j = 0; j <= 7; j++) {
      const u = j / 7, x = sx * (0.06 + u * 0.185), y = -0.05 - u * 0.055;
      pel.push([[x, y, -0.25 - 0.13 * u], [x, y, -0.40 - 0.06 * u + 0.02 * sin(u * PI)], 0.011 * (1 - u * 0.78) + 0.0015]);
    }
    addFin(m, pel, LV > 1 ? 8 : 10);
  }

  // heterocercal caudal fin: swept upper lobe WITH authentic shark subterminal notch + muscular lower lobe
  const cu = [], NC = LV > 1 ? 12 : 18;
  for (let j = 0; j <= NC; j++) {
    const u = j / NC, y = 0.0 + u * 0.49;
    const subNotch = 0.055 * exp(-pow((u - 0.83) / 0.065, 2));
    const zl = -0.88 - 0.52 * pow(u, 1.04);
    const zt = -1.06 - 0.39 * pow(u, 1.16) + 0.035 * sin(u * PI) - subNotch;
    cu.push([[0, y, zl], [0, y, zt], 0.018 * pow(1 - u, 0.78) + 0.002]);
  }
  addFin(m, cu, LV > 1 ? 10 : 14);
  const cl = [], NCL = LV > 1 ? 8 : 12;
  for (let j = 0; j <= NCL; j++) {
    const u = j / NCL, y = 0.0 - u * 0.26;
    cl.push([[0, y, -0.88 - 0.26 * pow(u, 1.05)], [0, y, -1.05 - 0.14 * pow(u, 1.12) + 0.025 * sin(u * PI)], 0.015 * pow(1 - u, 0.78) + 0.002]);
  }
  addFin(m, cl, LV > 1 ? 8 : 12);

  // assign smooth lateral swim wave weight to aux (0 at hammer head -> 1 at caudal tip)
  for (let k = 0; k < m.aux.length; k++) m.aux[k] = pow(clamp((0.55 - m.p[k * 3 + 2]) / 1.98, 0, 1), 1.35);
  return m;
}

// big axolotl (realistic leucistic Ambystoma mexicanum + cute expressive emoji aesthetics): nose +z, tail -z, dorsal +y
function meshAxolotl() {
  const m = new Mesh(), NZ = LV > 1 ? 36 : 68, M = LV > 1 ? 16 : 26, rings = [];

  // helper: organic elliptical limb & gill stalk loft
  const addLimb = (pts, radX, radY, seg = LV > 1 ? 6 : 10) => {
    const N = pts.length, lr = [];
    for (let j = 0; j < N; j++) {
      const p = pts[j], p0 = pts[max(j - 1, 0)], p1 = pts[min(j + 1, N - 1)];
      let tx = p1[0] - p0[0], ty = p1[1] - p0[1], tz = p1[2] - p0[2];
      const tl = hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      let bx = -tz, by = 0, bz = tx;
      const bl = hypot(bx, bz) || 1; bx /= bl; bz /= bl;
      const ux = ty * bz - tz * by, uy = tz * bx - tx * bz, uz = tx * by - ty * bx;
      const rx = radX(j), ry = radY(j), ring = [];
      for (let k = 0; k < seg; k++) {
        const a = k / seg * TAU, ca = cos(a), sa = sin(a);
        ring.push(m.v(p[0] + bx * ca * rx + ux * sa * ry, p[1] + by * ca * rx + uy * sa * ry, p[2] + bz * ca * rx + uz * sa * ry, 0));
      }
      lr.push(ring);
    }
    for (let j = 0; j < N - 1; j++) for (let k = 0; k < seg; k++) { const k2 = (k + 1) % seg; m.quad(lr[j][k], lr[j + 1][k], lr[j + 1][k2], lr[j][k2]); }
    const last = lr[N - 1], tip = pts[N - 1], prev = pts[N - 2];
    const tc = m.v(tip[0] + (tip[0] - prev[0]) * 0.25, tip[1] + (tip[1] - prev[1]) * 0.25, tip[2] + (tip[2] - prev[2]) * 0.25, 0);
    for (let k = 0; k < seg; k++) m.tri(last[k], last[(k + 1) % seg], tc);
  };

  // --- 1. Main body: plump pillowy broad cute head -> tapered neck -> costal-grooved torso -> compressed tail
  for (let i = 0; i <= NZ; i++) {
    const t = i / NZ, z = mix(1.03, -1.39, t);
    // rounder, softer blunt snout so cute emoji face reads clearly from front, 3/4, and slight top views
    const nose = pow(sstep(0.0, 0.068, t), 0.52);
    const tailTip = pow(sstep(1.0, 0.92, t), 0.65);
    const head = 0.278 * exp(-pow((t - 0.115) / 0.098, 2));
    const neck = -0.056 * exp(-pow((t - 0.245) / 0.055, 2));
    const torso = 0.210 * exp(-pow((t - 0.44) / 0.19, 2));
    const shHip = 0.022 * exp(-pow((t - 0.30) / 0.045, 2)) + 0.020 * exp(-pow((t - 0.56) / 0.045, 2));
    // authentic vertical costal grooves along axolotl flanks
    const grooves = 1.0 - 0.032 * sstep(0.28, 0.34, t) * sstep(0.60, 0.52, t) * (0.5 + 0.5 * sin(t * 102.0));
    const tailW = 0.086 * pow(max(1.0 - sstep(0.46, 1.0, t), 0), 0.88) * sstep(0.32, 0.56, t);
    const rx = max(0.004, (head + neck + torso + shHip + tailW) * nose * tailTip * grooves) * mix(1.0, 0.32, sstep(0.56, 0.96, t));

    const ryHead = 0.146 * exp(-pow((t - 0.125) / 0.118, 2));
    const ryTorso = 0.156 * exp(-pow((t - 0.44) / 0.20, 2));
    const ryTail = 0.098 * pow(max(1.0 - sstep(0.48, 1.0, t), 0), 0.72) * sstep(0.34, 0.56, t);
    const ry = max(0.004, (ryHead + ryTorso + ryTail) * nose * tailTip);

    // gently rounded nose bridge & soft plump underside
    const yc = -0.015 * exp(-pow((t - 0.065) / 0.085, 2)) + 0.012 * exp(-pow((t - 0.44) / 0.18, 2));
    const ring = [];
    for (let k = 0; k < M; k++) {
      const a = k / M * TAU, sa = sin(a), ca = cos(a);
      const bellyFlat = sa < 0 ? 0.74 : 1.04;
      // chubby kawaii smiling cheeks
      const cheek = 1.0 + 0.14 * exp(-pow((t - 0.12) / 0.08, 2)) * pow(abs(ca), 2.0) * sstep(0.22, -0.32, sa);
      // delicate upturned smile crease along lower snout
      const smileIndent = 1.0 - 0.045 * exp(-pow((t - 0.042) / 0.032, 2)) * exp(-pow((sa + 0.25) / 0.16, 2));
      ring.push(m.v(rx * ca * cheek * smileIndent, yc + ry * sa * bellyFlat, z, 0));
    }
    rings.push(ring);
  }
  for (let i = 0; i < NZ; i++) for (let k = 0; k < M; k++) { const k2 = (k + 1) % M; m.quad(rings[i][k], rings[i + 1][k], rings[i + 1][k2], rings[i][k2]); }
  // watertight snout & tail caps
  const aNose = m.v(0, -0.012, 1.042, 0), aTail = m.v(0, 0.0, -1.405, 0);
  for (let k = 0; k < M; k++) {
    const k2 = (k + 1) % M;
    m.tri(aNose, rings[0][k], rings[0][k2]);
    m.tri(aTail, rings[NZ][k2], rings[NZ][k]);
  }

  // --- 2. Continuous silky dorsal-to-caudal translucent ribbon fin
  const NC = LV > 1 ? 26 : 46, crestU = [], crestL = [];
  for (let j = 0; j <= NC; j++) {
    const u = j / NC, z = mix(0.44, -1.48, u);
    const hTop = 0.195 * pow(max(sin(u * PI), 0), 0.48) * (0.34 + 0.88 * sstep(0.10, 0.62, u));
    const yBase = 0.075 * (1.0 - u * 0.92);
    const wave = 0.014 * sin(u * 16.0);
    crestU.push([[0, yBase, z], [wave, yBase + hTop, z - 0.025], 0.011 * (1.0 - u * 0.55) + 0.002]);
  }
  addFin(m, crestU, LV > 1 ? 8 : 10);
  const NCL = LV > 1 ? 16 : 24;
  for (let j = 0; j <= NCL; j++) {
    const u = j / NCL, z = mix(-0.30, -1.48, u);
    const hBot = 0.155 * pow(max(sin(u * PI), 0), 0.52);
    const yBase = -0.055 * (1.0 - u * 0.9);
    crestL.push([[0, yBase - hBot, z - 0.02], [0, yBase, z], 0.009 * (1.0 - u * 0.55) + 0.002]);
  }
  addFin(m, crestL, LV > 1 ? 8 : 10);

  // --- 3. Lush floral-crown feathery gills, glossy prominent emoji bead eyes & plump salamander limbs
  const nFimb = LV > 1 ? 5 : 8;
  for (const sx of [-1, 1]) {
    // 6 external feathery gill stalks (3 per side), arched back like an iconic lush floral crown
    for (let g = 0; g < 3; g++) {
      const ang = -0.24 + g * 0.42, z0 = 0.57 - g * 0.052, y0 = 0.014 + g * 0.038;
      const len = 0.36 + (g === 1 ? 0.065 : 0.01), pts = [];
      for (let k = 0; k <= nFimb; k++) {
        const u = k / nFimb;
        pts.push([sx * (0.145 + u * len * cos(ang * 0.52)), y0 + u * len * sin(ang) + 0.052 * u * u, z0 - 0.12 * u - 0.075 * u * u]);
      }
      addLimb(pts, (k) => 0.025 * pow(1 - k / (nFimb + 0.8), 0.68), (k) => 0.019 * pow(1 - k / (nFimb + 0.8), 0.68), LV > 1 ? 5 : 7);
      // dense curved feathery gill fimbriae pairs along each stalk
      for (let f = 1; f <= nFimb; f++) {
        const p = pts[f], u = f / (nFimb + 0.4), fl = (0.095 + (g === 1 ? 0.014 : 0)) * pow(max(sin(u * PI), 0), 0.72);
        const rBase = 0.0072 * (1 - u * 0.25);
        m.tube([p, [p[0] + sx * fl * 0.24, p[1] + fl * 0.52, p[2] - fl * 0.45], [p[0] + sx * fl * 0.34, p[1] + fl * 0.90, p[2] - fl * 0.98]], (k) => rBase * (1 - k * 0.44), 4, true);
        m.tube([p, [p[0] + sx * fl * 0.22, p[1] - fl * 0.42, p[2] - fl * 0.52], [p[0] + sx * fl * 0.30, p[1] - fl * 0.74, p[2] - fl * 1.02]], (k) => rBase * (1 - k * 0.44), 4, true);
      }
    }

    // cute prominent glossy emoji bead-eye domes on upper-front head
    addEllipsoid(m, sx * 0.162, 0.056, 0.875, 0.036, 0.035, 0.034, LV > 1 ? 6 : 9, LV > 1 ? 10 : 14);

    // plump foreleg (4 toes) and hindleg (5 toes) — rooted deep inside torso
    const limbs = [
      { z: 0.31, toes: 4, sweep: 0.16, reach: 0.34 },
      { z: -0.30, toes: 5, sweep: 0.22, reach: 0.36 },
    ];
    for (const lb of limbs) {
      const root = [sx * 0.08, -0.025, lb.z];
      const shld = [sx * 0.17, -0.045, lb.z - lb.sweep * 0.22];
      const elbw = [sx * 0.26, -0.085, lb.z - lb.sweep * 0.62];
      const wrst = [sx * 0.32, -0.115, lb.z - lb.sweep * 0.95];
      const palm = [sx * lb.reach, -0.125, lb.z - lb.sweep * 1.15];
      addLimb([root, shld, elbw, wrst, palm],
        (k) => [0.074, 0.058, 0.042, 0.034, 0.042][k],
        (k) => [0.070, 0.052, 0.038, 0.028, 0.022][k],
        LV > 1 ? 6 : 10
      );
      for (let ti = 0; ti < lb.toes; ti++) {
        const u = (ti / (lb.toes - 1)) * 2 - 1;
        const tLen = 0.084 * (1.0 - 0.22 * u * u);
        const tBase = [palm[0] - sx * 0.012, palm[1], palm[2] + u * 0.018];
        const tMid = [palm[0] + sx * tLen * 0.55, palm[1] - 0.008, palm[2] + u * 0.048 - tLen * 0.25];
        const tTip = [palm[0] + sx * tLen, palm[1] - 0.014, palm[2] + u * 0.072 - tLen * 0.52];
        addLimb([tBase, tMid, tTip], (k) => [0.015, 0.011, 0.005][k], (k) => [0.012, 0.009, 0.004][k], 5);
      }
    }
  }

  // assign smooth salamander S-wave weight to aux (0 at head -> 1 at tail tip)
  for (let k = 0; k < m.aux.length; k++) m.aux[k] = pow(clamp((0.55 - m.p[k * 3 + 2]) / 2.02, 0, 1), 1.3);
  return m;
}

function meshFish() {
  const m = new Mesh();
  const X = [0.5, 0.3, 0.05, -0.22, -0.34], H = [0.01, 0.13, 0.17, 0.09, 0.035], Wd = [0.01, 0.05, 0.065, 0.03, 0.012], rings = [];
  for (let i = 0; i < 5; i++) { const r = []; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; r.push(m.v(X[i], sin(a) * H[i], cos(a) * Wd[i])); } rings.push(r); }
  for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) { const k2 = (k + 1) % 6; m.quad(rings[i][k], rings[i + 1][k], rings[i + 1][k2], rings[i][k2]); }
  const a = m.v(-0.33, 0, 0), b = m.v(-0.56, 0.2, 0), c = m.v(-0.47, 0, 0), d = m.v(-0.56, -0.2, 0);
  m.tri(a, b, c); m.tri(a, c, d);
  return m;
}
