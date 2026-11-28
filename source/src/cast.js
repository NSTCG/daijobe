// ============================================================================
// the story cast: procedural, animated models that play the film's characters
// ============================================================================
// Four species are built once at load: a manta/stingray, a hammerhead shark, an
// orca and the bioluminescent axolotl spirit. story.js places them in front of
// the film camera every frame; this file owns their geometry, instancing and
// one extra scene pipeline. They cost one draw per visible species.

// body rings: [z, halfWidth, halfHeight, yCentre]; nose at +z as the actors face +z
function actorBody(m, rows, seg = 14) {
  const rings = [];
  for (const [z, w, h, yc = 0] of rows) {
    const r = [];
    for (let k = 0; k < seg; k++) { const a = k / seg * TAU; r.push(m.v(cos(a) * w, yc + sin(a) * h, z)); }
    rings.push(r);
  }
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < seg; k++) {
    const k2 = (k + 1) % seg;
    m.quad(rings[i][k], rings[i + 1][k], rings[i + 1][k2], rings[i][k2]);
  }
  const nose = rings[0], tail = rings[rings.length - 1], z0 = rows[0][0], z1 = rows[rows.length - 1][0];
  const c0 = m.v(0, rows[0][3] || 0, z0), c1 = m.v(0, rows[rows.length - 1][3] || 0, z1);
  for (let k = 0; k < seg; k++) {
    const k2 = (k + 1) % seg;
    m.tri(nose[k], nose[k2], c0);
    m.tri(tail[k], c1, tail[k2]);
  }
}

function actorEllipsoid(m, cx, cy, cz, rx, ry, rz, seg = 12, rows = 7) {
  const rings = [];
  for (let i = 0; i <= rows; i++) {
    const a = i / rows * PI, rr2 = sin(a), y = cos(a), r = [];
    for (let k = 0; k < seg; k++) { const b = k / seg * TAU; r.push(m.v(cx + cos(b) * rr2 * rx, cy + y * ry, cz + sin(b) * rr2 * rz)); }
    rings.push(r);
  }
  for (let i = 0; i < rows; i++) for (let k = 0; k < seg; k++) {
    const k2 = (k + 1) % seg;
    m.quad(rings[i][k], rings[i + 1][k], rings[i + 1][k2], rings[i][k2]);
  }
}

// sand-grey baby hammerhead with the wide cephalofoil, dorsal fin, tail and pectorals
function meshHammer() {
  const m = new Mesh();
  actorBody(m, [
    [1.24, 0.045, 0.035, 0.02], [1.10, 0.20, 0.11, 0.02], [0.92, 0.36, 0.19, 0.015],
    [0.60, 0.40, 0.235, 0.0], [0.20, 0.34, 0.235, -0.012], [-0.30, 0.26, 0.19, -0.02],
    [-0.80, 0.155, 0.12, -0.04], [-1.22, 0.075, 0.065, -0.065], [-1.52, 0.02, 0.02, -0.075],
  ], 14);
  // cephalofoil: a tapered flat wing across x, with a slight sweep back at the tips
  const foil = [];
  for (let i = 0; i <= 12; i++) { const u = i / 12 * 2 - 1; foil.push([u * 0.92, 0.02 + u * u * 0.035, 1.03 - u * u * 0.10]); }
  m.sweep(foil, (k) => { const u = abs(k / 12 * 2 - 1); return 0.34 * (1 - 0.52 * u * u) + 0.025; }, () => 0.078, () => [0, 1, 0]);
  // dorsal fin
  m.sweep([[0, 0.14, 0.20], [0, 0.46, 0.04], [0, 0.66, -0.14]], () => 0.05, (k) => [0.55, 0.30, 0.10][k] || 0.1, () => [0, 0, 1]);
  // vertical tail fin
  m.sweep([[0, 0.02, -1.35], [0, 0.40, -1.72], [0, 0.03, -1.92]], () => 0.042, (k) => [0.18, 0.52, 0.24][k] || 0.1, () => [0, 0, 1]);
  // pectoral fins
  for (const s of [-1, 1]) m.sweep([[s * 0.16, -0.04, 0.28], [s * 0.52, -0.18, -0.02], [s * 0.68, -0.22, -0.24]], () => 0.035, (k) => [0.28, 0.40, 0.10][k] || 0.1, () => [0, 1, 0]);
  return m.build();
}

// black-and-white orca, long body, tall dorsal, horizontal flukes and flippers
function meshOrca() {
  const m = new Mesh();
  actorBody(m, [
    [2.25, 0.03, 0.025, 0.02], [1.95, 0.14, 0.12, 0.0], [1.50, 0.34, 0.28, -0.02],
    [0.95, 0.55, 0.46, -0.03], [0.30, 0.66, 0.55, -0.02], [-0.40, 0.58, 0.48, -0.03],
    [-1.05, 0.40, 0.34, -0.05], [-1.65, 0.22, 0.20, -0.07], [-2.10, 0.09, 0.09, -0.09], [-2.30, 0.025, 0.025, -0.10],
  ], 16);
  // tall dorsal fin
  m.sweep([[0, 0.36, 0.28], [0, 0.88, 0.08], [0.02, 1.34, -0.14], [0.04, 1.46, -0.30]], () => 0.075, (k) => [0.52, 0.55, 0.38, 0.12][k] || 0.1, () => [0, 0, 1]);
  // tail flukes
  const flukes = [];
  for (let i = 0; i <= 10; i++) { const u = i / 10 * 2 - 1; flukes.push([u * 0.72, -0.04 - u * u * 0.02, -2.16 - u * u * 0.10]); }
  m.sweep(flukes, (k) => { const u = abs(k / 10 * 2 - 1); return 0.34 * (1 - 0.55 * u * u) + 0.02; }, () => 0.055, () => [0, 1, 0]);
  // pectoral flippers
  for (const s of [-1, 1]) m.sweep([[s * 0.28, -0.12, 1.02], [s * 0.82, -0.30, 0.62], [s * 1.02, -0.36, 0.34]], () => 0.06, (k) => [0.34, 0.44, 0.16][k] || 0.1, () => [0, 1, 0]);
  return m.build();
}

// the small glowing axolotl: round body, head, tail, four legs and six feathery gills
function meshAxolotl() {
  const m = new Mesh();
  actorEllipsoid(m, 0, 0, 0.06, 0.17, 0.15, 0.30, 12, 7);
  actorEllipsoid(m, 0, 0.015, 0.36, 0.165, 0.145, 0.16, 12, 6);
  m.tube([[0, 0.0, -0.20], [0, 0.02, -0.40], [0, 0.0, -0.60], [0, -0.03, -0.78]], (k) => 0.075 * (1 - k / 4.2) + 0.008, 8, true);
  // legs
  for (const s of [-1, 1]) {
    m.tube([[s * 0.12, -0.02, 0.16], [s * 0.22, -0.12, 0.12], [s * 0.27, -0.19, 0.06]], () => 0.028, 5, true);
    m.tube([[s * 0.11, -0.02, -0.12], [s * 0.21, -0.11, -0.20], [s * 0.25, -0.17, -0.28]], () => 0.026, 5, true);
  }
  // three gills each side, swept back
  for (const s of [-1, 1]) for (let j = 0; j < 3; j++) {
    m.tube([[s * 0.11, 0.08, 0.40 + j * 0.02], [s * 0.24, 0.16 + j * 0.03, 0.40 - j * 0.03], [s * 0.33, 0.24 + j * 0.02, 0.34 - j * 0.06]],
      (k) => 0.022 - k * 0.004, 5, true);
  }
  // little eye ridges
  for (const s of [-1, 1]) actorEllipsoid(m, s * 0.085, 0.075, 0.48, 0.035, 0.03, 0.03, 8, 4);
  return m.build();
}

const ACTOR_CAP = [8, 8, 4, 2];
// the ray mesh's area-weighted normals come out inward; turn them around for the cast shader
function flipN(g) { const s = new Int8Array(g.vb); for (let i = 0; i < g.nv; i++) { s[i * 16 + 12] = -s[i * 16 + 12]; s[i * 16 + 13] = -s[i * 16 + 13]; s[i * 16 + 14] = -s[i * 16 + 14]; } return g; }
const actorGeom = [flipN(meshManta().build()), meshHammer(), meshOrca(), meshAxolotl()];
const actorBuf = actorGeom.map((g) => ({ vb: buf(new Uint8Array(g.vb), BU.VERTEX), ib: buf(g.ib, BU.INDEX), ni: g.ib.length }));
const actorInst = ACTOR_CAP.map((n) => device.createBuffer({ size: n * 48, usage: BU.VERTEX | BU.COPY_DST }));
const actorData = ACTOR_CAP.map((n) => new Float32Array(n * 12));
const actorN = [0, 0, 0, 0];

const ibActor = { arrayStride: 48, stepMode: 'instance', attributes: [VA(2, 0, 'float32x4'), VA(3, 16, 'float32x4'), VA(4, 32, 'float32x4')] };
const mActor = mod(W_ACTOR);
mActor.getCompilationInfo().then((ci) => { for (const m of ci.messages) console.error('WGSL ' + m.type + ' ' + m.lineNum + ':' + m.linePos + ' ' + m.message); });
device.createRenderPipelineAsync({ layout: pl0, vertex: { module: mActor, entryPoint: 'vs', buffers: [vbSolid, ibActor] }, fragment: { module: mActor, entryPoint: 'fs', targets: [{ format: HDR }] }, primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: AA } }).then(() => console.log('ACTOR PIPE OK')).catch((e) => console.error('ACTOR PIPE FAIL: ' + e.message));
const pActor = scenePipe(mActor, 'vs', 'fs', [vbSolid, ibActor]);
window.__actorDebug = { info: mActor.getCompilationInfo(), pipe: pActor, ap: device.createRenderPipelineAsync({ layout: pl0, vertex: { module: mActor, entryPoint: 'vs', buffers: [vbSolid, ibActor] }, fragment: { module: mActor, entryPoint: 'fs', targets: [{ format: HDR }] }, primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: AA } }).then(() => 'OK', (e) => e.message) };

CAST = {
  begin() { for (let k = 0; k < 4; k++) actorN[k] = 0; },
  get counts() { return [actorN[0], actorN[1], actorN[2], actorN[3]]; },
  get data() { return actorData.map((a, k) => Array.from(a.slice(0, actorN[k] * 12))); },
  add(kind, x, y, z, yaw, sx, sy, sz, phase, r, g, b) {
    const n = actorN[kind]; if (n >= ACTOR_CAP[kind]) return;
    const o = n * 12, d = actorData[kind];
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = yaw;
    d[o + 4] = sx; d[o + 5] = sy; d[o + 6] = sz; d[o + 7] = phase;
    d[o + 8] = r; d[o + 9] = g; d[o + 10] = b; d[o + 11] = kind;
    actorN[kind] = n + 1;
  },
  flush() {
    for (let k = 0; k < 4; k++) {
      const n = actorN[k]; if (n) Q.writeBuffer(actorInst[k], 0, actorData[k].subarray(0, n * 12));
    }
  },
  draw(r) {
    window.__drawN = (window.__drawN | 0) + 1; window.__drawInfo = [actorN[0], actorN[1], actorN[2], actorN[3]];
    let any = false;
    for (let k = 0; k < 4; k++) if (actorN[k]) any = true;
    if (!any) return;
    r.setPipeline(pActor);
    for (let k = 0; k < 4; k++) {
      const n = actorN[k]; if (!n) continue;
      const g = actorBuf[k];
      r.setVertexBuffer(0, g.vb); r.setIndexBuffer(g.ib, 'uint32'); r.setVertexBuffer(1, actorInst[k]);
      r.drawIndexed(g.ni, n, 0, 0, 0);
    }
  },
};


window.__cast = CAST;

