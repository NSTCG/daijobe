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

const ACTOR_CAP = [8, 8, 8, 8, 16, 16];
const actorGeom = [MANTA, HAMMER, ORCA, AXO];
// the marker meshes live in their own buffers; the animal meshes are ranges of
// the world's shared mesh buffer
const markerGeom = [meshRing(), meshOrb()].map((g) => ({ vb: buf(new Uint8Array(g.vb), BU.VERTEX), ib: buf(g.ib, BU.INDEX), ni: g.ib.length }));
const actorInst = ACTOR_CAP.map((n) => device.createBuffer({ size: n * 48, usage: BU.VERTEX | BU.COPY_DST }));
const actorData = ACTOR_CAP.map((n) => new Float32Array(n * 12));
const actorN = [0, 0, 0, 0, 0, 0];

const ibActor = { arrayStride: 48, stepMode: 'instance', attributes: [VA(2, 0, 'float32x4'), VA(3, 16, 'float32x4'), VA(4, 32, 'float32x4')] };
const mActor = mod(W_ACTOR);
mActor.getCompilationInfo().then((ci) => { for (const m of ci.messages) console.error('CAST WGSL ' + m.type + ' ' + m.lineNum + ':' + m.linePos + ' ' + m.message); });
const pActor = scenePipe(mActor, 'vs', 'fs', [vbSolid, ibActor]);
// VR uses a single-sample target and its own depth format: a second matching pipeline
let pActorXR = null, xrPipeFmt = '';
function ensureActorXR() {
  const df = typeof xrDepthFmt !== 'undefined' ? xrDepthFmt : DEPTH;
  if (pActorXR && xrPipeFmt === df) return;
  xrPipeFmt = df;
  pActorXR = scenePipe(mActor, 'vs', 'fs', [vbSolid, ibActor], { fmt: FMT, dfmt: df, aa: 1 });
}

CAST = {
  begin() { for (let k = 0; k < 6; k++) actorN[k] = 0; },
  get counts() { return [actorN[0], actorN[1], actorN[2], actorN[3], actorN[4], actorN[5]]; },
  get data() { return actorData.map((a, k) => Array.from(a.slice(0, actorN[k] * 12))); },
  // kind: 0 manta, 1 hammerhead, 2 orca, 3 axolotl, 4 ring, 5 mote.
  // phase is in turns; speed multiplies the swim frequency; glow adds self-light.
  add(kind, x, y, z, yaw, sc, phase, speed, r, g, b, glow) {
    const n = actorN[kind]; if (n >= ACTOR_CAP[kind]) return;
    const o = n * 12, d = actorData[kind];
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = yaw;
    d[o + 4] = sc; d[o + 5] = phase; d[o + 6] = speed; d[o + 7] = kind;
    d[o + 8] = r; d[o + 9] = g; d[o + 10] = b; d[o + 11] = glow;
    actorN[kind] = n + 1;
  },
  flush() {
    for (let k = 0; k < 6; k++) { const n = actorN[k]; if (n) Q.writeBuffer(actorInst[k], 0, actorData[k].subarray(0, n * 12)); }
  },
  draw(r, xr) {
    let any = false;
    for (let k = 0; k < 6; k++) if (actorN[k]) any = true;
    if (!any) return;
    if (xr) ensureActorXR();
    r.setPipeline(xr ? pActorXR : pActor);
    r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
    for (let k = 0; k < 6; k++) {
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
};

window.__cast = CAST;
