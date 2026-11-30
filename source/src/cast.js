// ============================================================================
// the story cast: the garden's own manta, hammerhead, orca and axolotl meshes
// ============================================================================
// This file runs after main.js, so MANTA / HAMMER / ORCA / AXO are the vertex
// ranges of those four animals inside the world's big mesh buffer. The film and
// the game add instanced copies with their own position, heading, scale, phase
// and tint: one pipeline, a handful of draws, no extra animal geometry.
// Kinds 4 and 5 are the quest rings and motes used by the game mode.
// Children are just smaller instances of the same adult meshes (scale < 1).

// a flat annulus: reads as a glowing hoop from both sides and cannot fill in
function meshRing(seg = 72, inner = 0.84, outer = 1) {
  const m = new Mesh();
  for (let i = 0; i < seg; i++) {
    const a = i / seg * TAU, b = (i + 1) / seg * TAU;
    const i0 = m.v(cos(a) * inner, sin(a) * inner, 0, 0), o0 = m.v(cos(a) * outer, sin(a) * outer, 0, 0);
    const i1 = m.v(cos(b) * inner, sin(b) * inner, 0, 0), o1 = m.v(cos(b) * outer, sin(b) * outer, 0, 0);
    m.quad(i0, o0, o1, i1);
  }
  return m.build();
}
function meshOrb(seg = 16, rows = 9, r = 1) {
  const m = new Mesh(), rings = [];
  for (let i = 0; i <= rows; i++) {
    const a = i / rows * PI, sr = sin(a), y = cos(a), ring = [];
    for (let j = 0; j < seg; j++) { const b = j / seg * TAU; ring.push(m.v(r * sr * cos(b), r * y, r * sr * sin(b), 0)); }
    rings.push(ring);
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) {
    const j2 = (j + 1) % seg;
    m.quad(rings[i][j], rings[i + 1][j], rings[i + 1][j2], rings[i][j2]);
  }
  return m.build();
}

function meshMantaHand(side) {
  const m = new Mesh(), NU = 8, M = 10, rings = [];
  for (let j = 0; j <= NU; j++) {
    const u = j / NU, x = side * u * 0.24;
    const zl = 0.14 - 0.14 * u * u, zt = -0.14 - 0.05 * u;
    const th = 0.017 * (1 - 0.65 * u) + 0.003, ring = [];
    for (let k = 0; k < M; k++) {
      const a = k / M * TAU;
      ring.push(m.v(x, th * sin(a) * (0.65 + 0.35 * cos(a)), mix(zt, zl, 0.5 + 0.5 * cos(a)), side * u));
    }
    rings.push(ring);
  }
  for (let j = 0; j < NU; j++) for (let k = 0; k < M; k++) {
    const k2 = (k + 1) % M;
    if (side > 0) m.quad(rings[j][k], rings[j + 1][k], rings[j + 1][k2], rings[j][k2]);
    else m.quad(rings[j][k], rings[j][k2], rings[j + 1][k2], rings[j + 1][k]);
  }
  // curled front cephalic feeding horn/scoop protruding forward along +z
  m.tube([[0, -0.004, 0.10], [-side * 0.02, -0.012, 0.18], [-side * 0.045, -0.022, 0.25], [-side * 0.06, -0.032, 0.31]], (k) => 0.022 * (1 - k / 4.2), 6, true);
  return m.build();
}

const ACTOR_CAP = [8, 8, 8, 8, 16, 48, 2, 2, 4, 2, 2];
const actorGeom = [MANTA, HAMMER, ORCA, AXO];
// the marker meshes live in their own buffers; the animal meshes are ranges of
// the world's shared mesh buffer
const markerGeom = [meshRing(), meshOrb(), meshMantaHand(1), meshMantaHand(-1)].map((g) => ({ vb: buf(new Uint8Array(g.vb), BU.VERTEX), ib: buf(g.ib, BU.INDEX), ni: g.ib.length }));
const actorInst = ACTOR_CAP.map((n) => device.createBuffer({ size: n * 64, usage: BU.VERTEX | BU.COPY_DST }));
const actorData = ACTOR_CAP.map((n) => new Float32Array(n * 16));
const actorN = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

const ibActor = { arrayStride: 64, stepMode: 'instance', attributes: [VA(2, 0, 'float32x4'), VA(3, 16, 'float32x4'), VA(4, 32, 'float32x4'), VA(5, 48, 'float32x4')] };
const mActor = mod(W_ACTOR);
mActor.getCompilationInfo().then((ci) => { for (const m of ci.messages) console.error('CAST WGSL ' + m.type + ' ' + m.lineNum + ':' + m.linePos + ' ' + m.message); });
const pActor = scenePipe(mActor, 'vs', 'fs', [vbSolid, ibActor]);
const GHOST_BLEND = { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
const pGhost = scenePipe(mActor, 'vs', 'fsGhost', [vbSolid, ibActor], { blend: GHOST_BLEND });
// VR uses a single-sample target and its own color/depth formats: a second matching pipeline
let pActorXR = null, pGhostXR = null, xrPipeKey = '';
function ensureActorXR() {
  const cf = typeof xrColorFmt !== 'undefined' ? xrColorFmt : FMT;
  const df = typeof xrDepthFmt !== 'undefined' ? xrDepthFmt : DEPTH;
  const key = cf + '|' + df;
  if (pActorXR && xrPipeKey === key) return;
  xrPipeKey = key;
  pActorXR = scenePipe(mActor, 'vs', 'fs', [vbSolid, ibActor], { fmt: cf, dfmt: df, aa: 1 });
  pGhostXR = scenePipe(mActor, 'vs', 'fsGhost', [vbSolid, ibActor], { fmt: cf, dfmt: df, aa: 1, blend: GHOST_BLEND });
}

CAST = {
  begin() { for (let k = 0; k < 11; k++) actorN[k] = 0; },
  get counts() { return actorN.slice(); },
  get data() { return actorData.map((a, k) => Array.from(a.slice(0, actorN[k] * 16))); },
  // kind: 0 manta, 1 hammerhead, 2 orca, 3 axolotl, 4 ring, 5 mote, 6/7 solid hands, 8 ghost manta, 9/10 ghost hands.
  // phase is in turns; speed multiplies the swim frequency; glow adds self-light; pitch/bank tilt the body.
  add(kind, x, y, z, yaw, sc, phase, speed, r, g, b, glow, pitch = 0, bank = 0, meta = 0, seed = 0) {
    const n = actorN[kind]; if (n >= ACTOR_CAP[kind]) return;
    const o = n * 16, d = actorData[kind];
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = yaw;
    d[o + 4] = sc; d[o + 5] = phase; d[o + 6] = speed; d[o + 7] = kind;
    d[o + 8] = r; d[o + 9] = g; d[o + 10] = b; d[o + 11] = glow;
    d[o + 12] = pitch; d[o + 13] = bank; d[o + 14] = meta; d[o + 15] = seed;
    actorN[kind] = n + 1;
  },
  flush() {
    for (let k = 0; k < 11; k++) { const n = actorN[k]; if (n) Q.writeBuffer(actorInst[k], 0, actorData[k].subarray(0, n * 16)); }
  },
  draw(r, xr) {
    let any = false;
    for (let k = 0; k < 8; k++) if (actorN[k]) any = true;
    if (!any) return;
    if (xr) ensureActorXR();
    r.setPipeline(xr ? pActorXR : pActor);
    r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
    for (let k = 0; k < 8; k++) {
      const n = actorN[k]; if (!n) continue;
      if (k < 4) {
        const g = actorGeom[k];
        r.setVertexBuffer(1, actorInst[k]);
        r.drawIndexed(g.ib.length, n, g.i0, g.v0, 0);
      } else {
        const g = markerGeom[k - 4];
        r.setVertexBuffer(0, g.vb); r.setIndexBuffer(g.ib, 'uint32');
        r.setVertexBuffer(1, actorInst[k]);
        r.drawIndexed(g.ni, n, 0, 0, 0);
      }
    }
  },
  drawGhost(r, xr) {
    if (!actorN[8] && !actorN[9] && !actorN[10]) return;
    if (xr) ensureActorXR();
    r.setPipeline(xr ? pGhostXR : pGhost);
    if (actorN[8]) {
      const g = actorGeom[0];
      r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
      r.setVertexBuffer(1, actorInst[8]);
      r.drawIndexed(g.ib.length, actorN[8], g.i0, g.v0, 0);
    }
    for (let k = 9; k <= 10; k++) {
      const n = actorN[k]; if (!n) continue;
      const g = markerGeom[k - 7];
      r.setVertexBuffer(0, g.vb); r.setIndexBuffer(g.ib, 'uint32');
      r.setVertexBuffer(1, actorInst[k]);
      r.drawIndexed(g.ni, n, 0, 0, 0);
    }
  },
};

window.__cast = CAST;
