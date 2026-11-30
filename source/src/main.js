// ============================================================================
// renderer, camera and input
// ============================================================================
const $ = (id) => document.getElementById(id);
const canvas = $('c'), info = $('i'), body = document.body;
// a phone held upright gets the page turned on its side (see template.html)
const rot = matchMedia('(orientation:portrait) and (pointer:coarse)');
// loading bar: each stage glides it to `to` (the share done) over ~`ms` on the compositor, so it moves while this
// thread is busy
let loaded = 0, dead; // dead: the graphics device was lost
const say = (m, to, ms) => {
  if (!dead) $('s').textContent = m;
  const a = $('b').animate({ transform: [`scaleX(${loaded})`, `scaleX(${to})`] }, { duration: ms, fill: 'forwards', easing: 'cubic-bezier(.3,.5,.5,1)' });
  loaded = to;
  // go on once the animation runs: one not started before the thread gets busy stays stuck (timer: hidden tabs)
  return new Promise((r) => { a.ready.then(() => setTimeout(r)); setTimeout(r, document.hidden ? 0 : 1e3); });
};
const fail = (m) => { throw new Error(m, { cause: 1 }); }; // cause marks a message that is shown as it is
if (!navigator.gpu) fail('This scene needs WebGPU. Try a current Chrome or Edge.');
const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance', xrCompatible: true }) || await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
if (!adapter) fail('No WebGPU adapter found.');
$('w').hidden = !!navigator.userAgentData; // only Chromium-based browsers have it
let noReadback = false;
try { noReadback = localStorage.abyssalNoReadback === '1'; } catch { }
const hasTS = !noReadback && adapter.features.has('timestamp-query');
const has11 = (isQuest || LV > 1) && adapter.features.has('rg11b10ufloat-renderable');
const hasF16 = adapter.features.has('shader-f16');
const reqF = []; if (hasTS) reqF.push('timestamp-query'); if (has11) reqF.push('rg11b10ufloat-renderable'); if (hasF16) reqF.push('shader-f16');
const device = await adapter.requestDevice({ requiredFeatures: reqF });
device.addEventListener('uncapturederror', (e) => console.error('GPU: ' + e.error.message));
// out of memory or a GPU timeout: reload a level lower, or on Low say what happened
device.lost.then((l) => {
  if (l.reason === 'destroyed') return; // the page is closing
  if (LV < 2) { keep('abyssal', LV + 1); location.reload(); }
  dead = body.className = 'l e'; $('s').textContent = 'The graphics device was lost. Reload the page to try again.';
});
const ctx = canvas.getContext('webgpu'), FMT = navigator.gpu.getPreferredCanvasFormat();
const Q = device.queue, HDR = has11 ? 'rg11b10ufloat' : 'rgba16float', DEPTH = 'depth32float';
const TU = GPUTextureUsage, BU = GPUBufferUsage, SS = GPUShaderStage;

const F16H = hasF16 ? 'enable f16;alias h1=f16;alias h2=vec2<f16>;alias h3=vec3<f16>;alias h4=vec4<f16>;' : 'alias h1=f32;alias h2=vec2f;alias h3=vec3f;alias h4=vec4f;';
const mod = (code) => device.createShaderModule({ code: code.replace('__F16__', F16H) });
const buf = (data, usage) => {
  const b = device.createBuffer({ size: (data.byteLength + 3) & ~3, usage, mappedAtCreation: true });
  new Uint8Array(b.getMappedRange()).set(new Uint8Array(data.buffer || data, data.byteOffset || 0, data.byteLength));
  b.unmap();
  return b;
};
const tex = (w, h, format, usage, o = {}) => device.createTexture({ size: [w, h, o.d || 1], format, usage, mipLevelCount: o.mips || 1, sampleCount: o.samples || 1, dimension: o.d ? '3d' : '2d' });

// ---------------------------------------------------------------- static resources
const sRep = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: LV > 1 ? 4 : 8 });
const sClamp = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
const sCmp = device.createSampler({ compare: 'less-equal', magFilter: 'linear', minFilter: 'linear' });
const tShadow = tex(SHADOW, SHADOW, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
const tDummy = tex(1, 1, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
const tWater = tex(WATER, WATER, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING, { mips: 5 });
const tDetail = tex(1024, 1024, 'rgba8unorm', TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING, { mips: 11 });
const tVol = tex(NX / 2, NY / 2, 'rg8unorm', TU.TEXTURE_BINDING | TU.COPY_DST, { d: NZ / 2 });
const tMap = tex(512, 512, 'rgba8unorm', TU.TEXTURE_BINDING | TU.COPY_DST);

const UB = new Float32Array(92), UBS = new Float32Array(92);
const ubo = device.createBuffer({ size: 368, usage: BU.UNIFORM | BU.COPY_DST }), ubo1 = device.createBuffer({ size: 368, usage: BU.UNIFORM | BU.COPY_DST }), uboS = device.createBuffer({ size: 368, usage: BU.UNIFORM | BU.COPY_DST });
const WT = new Float32Array(4), uboW = device.createBuffer({ size: 16, usage: BU.UNIFORM | BU.COPY_DST });
// f[60..79] of the scene uniform: per-scene colour grade / lights, filled by story.js (GRADE).
// wcol rgba, scol rgba, atmo x(fog) y(tint) z(ambient) w(absorption), pL0 xyzw, pL1 xyzw
const GRADE = new Float32Array(20);
GRADE[8] = 1; GRADE[10] = 1; GRADE[11] = 1;

const VF = SS.VERTEX | SS.FRAGMENT;
const bgl0 = device.createBindGroupLayout({
  entries: [
    { binding: 0, visibility: VF, buffer: {} },
    { binding: 1, visibility: VF, sampler: {} }, { binding: 2, visibility: VF, sampler: {} }, { binding: 3, visibility: VF, sampler: { type: 'comparison' } },
    { binding: 4, visibility: VF, texture: { sampleType: 'depth' } },
    { binding: 5, visibility: VF, texture: {} }, { binding: 6, visibility: VF, texture: {} },
    { binding: 7, visibility: VF, texture: { viewDimension: '3d' } }, { binding: 8, visibility: VF, texture: {} }]
});
const mkBG0 = (u, sh) => device.createBindGroup({
  layout: bgl0, entries: [
    { binding: 0, resource: { buffer: u } }, { binding: 1, resource: sRep }, { binding: 2, resource: sClamp }, { binding: 3, resource: sCmp },
    { binding: 4, resource: sh.createView() }, { binding: 5, resource: tWater.createView() }, { binding: 6, resource: tDetail.createView() },
    { binding: 7, resource: tVol.createView() }, { binding: 8, resource: tMap.createView() }]
});
const bg0 = mkBG0(ubo, tShadow), bg0_1 = mkBG0(ubo1, tShadow), bg0s = mkBG0(uboS, tDummy);
const pl0 = device.createPipelineLayout({ bindGroupLayouts: [bgl0] });

const bglBlit = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: SS.FRAGMENT, texture: {} }, { binding: 1, visibility: SS.FRAGMENT, sampler: {} }] });
const plBlit = device.createPipelineLayout({ bindGroupLayouts: [bglBlit] });
const mBlit = mod(W_BLIT);
const blitPipe = (entry, format, add) => device.createRenderPipeline({
  layout: plBlit, vertex: { module: mBlit, entryPoint: 'vs' },
  fragment: { module: mBlit, entryPoint: entry, targets: [{ format, blend: add ? { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } } : undefined }] }
});
const pMip8 = blitPipe('fsMip', 'rgba8unorm'), pMip16 = blitPipe('fsMip', HDR), pDown0 = blitPipe('fsDown0', HDR), pDown = blitPipe('fsDown', HDR), pUp = blitPipe('fsUp', HDR, true);
const blitBG = (view) => device.createBindGroup({ layout: bglBlit, entries: [{ binding: 0, resource: view }, { binding: 1, resource: sClamp }] });
const colorAtt = (view, clear) => ({ view, loadOp: clear ? 'clear' : 'load', storeOp: 'store', clearValue: [0, 0, 0, 0] });

// vertex layouts
const VA = (shaderLocation, offset, format) => ({ shaderLocation, offset, format });
const vbSolid = { arrayStride: 16, attributes: [VA(0, 0, 'float32x3'), VA(1, 12, 'snorm8x4')] };
const ibSolid = { arrayStride: 48, stepMode: 'instance', attributes: [VA(2, 0, 'float32x4'), VA(3, 16, 'float32x4'), VA(4, 32, 'float32x4')] };
const ibLeaf = { arrayStride: 36, stepMode: 'instance', attributes: [VA(0, 0, 'float32x4'), VA(1, 16, 'float32x4'), VA(2, 32, 'unorm8x4')] };
const ibAnim = { arrayStride: 32, stepMode: 'instance', attributes: [VA(2, 0, 'float32x4'), VA(3, 16, 'float32x4')] };
const ibBub = { arrayStride: 32, stepMode: 'instance', attributes: [VA(0, 0, 'float32x4'), VA(1, 16, 'float32x4')] };
const ibSnow = { arrayStride: 16, stepMode: 'instance', attributes: [VA(0, 0, 'float32x4')] };

const optLow = LV > 1, sceneFmt = optLow ? FMT : HDR;
const scenePipe = (m, vsE, fsE, buffers, o = {}) => device.createRenderPipeline({
  layout: pl0,
  vertex: { module: m, entryPoint: vsE, buffers, constants: o.constants },
  fragment: { module: m, entryPoint: fsE, targets: [{ format: o.fmt || sceneFmt, blend: o.blend }] },
  primitive: { topology: o.strip ? 'triangle-strip' : 'triangle-list', cullMode: o.cull || 'none' },
  depthStencil: { format: o.dfmt || DEPTH, depthWriteEnabled: !o.blend, depthCompare: 'greater' }, multisample: { count: o.aa || AA }
});
const shadowPipe = (m, vsE, buffers, o = {}) => device.createRenderPipeline({
  layout: pl0,
  vertex: { module: m, entryPoint: vsE, buffers, constants: o.constants },
  primitive: { topology: o.strip ? 'triangle-strip' : 'triangle-list', cullMode: o.cull || 'none' },
  depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'less', depthBias: 2, depthBiasSlopeScale: 1.5 }
});

await say('Compiling shadersâ€¦', 0.05, 300);
const mSolid = mod(W_SOLID), mLeaf = mod(W_LEAF), mAnim = mod(W_ANIM), mSurf = mod(W_SURF), mSpr = mod(W_SPR);
const pTerrain = scenePipe(mSolid, 'vs', 'fs', [vbSolid, ibSolid], { cull: 'back' });
const pSolid = scenePipe(mSolid, 'vs', 'fs', [vbSolid, ibSolid]);
const pSolidCull = scenePipe(mSolid, 'vs', 'fs', [vbSolid, ibSolid], { cull: 'back' });
const pLeaf = optLow ? null : scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 9 } });
const pLeaf5 = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: optLow ? { ROWS: 5, FAR: 22 } : { ROWS: 5 } });
const pLeafS = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 3, FAR: optLow ? 36 : 70 } });
const pLeafF = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: optLow ? { ROWS: 3, NEAR_FADE: 20, FAR: 92 } : { ROWS: 3 } });
const pFish = scenePipe(mAnim, 'vsFish', 'fsFish', [vbSolid, ibAnim]);
const pManta = scenePipe(mAnim, 'vsManta', 'fsManta', [vbSolid, ibAnim]);
const pOrca = scenePipe(mAnim, 'vsOrca', 'fsOrca', [vbSolid, ibAnim]);
const pHammerhead = scenePipe(mAnim, 'vsHammerhead', 'fsHammerhead', [vbSolid, ibAnim]);
const pAxolotl = scenePipe(mAnim, 'vsAxolotl', 'fsAxolotl', [vbSolid, ibAnim]);
const pSurf = scenePipe(mSurf, 'vs', 'fs', [], { strip: true }), pBack = scenePipe(mSurf, 'vsB', 'fsB', [], { strip: true });
const pBub = scenePipe(mSpr, 'vsBub', 'fsBub', [ibBub], { strip: true, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } });
const ADD = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } };
const pSnow = scenePipe(mSpr, 'vsSnow', 'fsSnow', [ibSnow], { strip: true, blend: ADD });
const pGl = scenePipe(mLeaf, 'vsGl', 'fsGl', [ibBub], { strip: true, blend: ADD, constants: { ROWS: 7 } });
const pSolidSh = shadowPipe(mSolid, 'vs', [vbSolid, ibSolid]), pTerrSh = shadowPipe(mSolid, 'vs', [vbSolid, ibSolid], { cull: 'front' });
const pLeafSh = shadowPipe(mLeaf, 'vs', [ibLeaf], { strip: true, constants: { ROWS: 3 } });
const deskPipes = { terrain: pTerrain, solidCull: pSolidCull, solid: pSolid, leaf: pLeaf, leaf5: pLeaf5, leafF: pLeafF, leafS: pLeafS, manta: pManta, orca: pOrca, hammerhead: pHammerhead, axolotl: pAxolotl, fish: pFish, surf: pSurf, back: pBack, bub: pBub, gl: pGl, snow: pSnow };

const mWater = mod(W_WATER);
const pWater = device.createRenderPipeline({ layout: 'auto', vertex: { module: mWater, entryPoint: 'vs' }, fragment: { module: mWater, entryPoint: 'fs', targets: [{ format: HDR }] } });
const bgWater = device.createBindGroup({ layout: pWater.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: uboW } }] });
const waterViews = [0, 1, 2, 3, 4].map((m) => tWater.createView({ baseMipLevel: m, mipLevelCount: 1 }));
const waterBG = waterViews.map((v) => blitBG(v));
const waterPass = waterViews.map((v) => ({ colorAttachments: [colorAtt(v, true)] }));

const mRays = mod(W_RAYS), mPost = mod(W_POST), mRB = mod(W_RBLUR), mRayAdd = mod(W_RAYADD);
const pRB = device.createRenderPipeline({ layout: 'auto', vertex: { module: mRB, entryPoint: 'vs' }, fragment: { module: mRB, entryPoint: 'fs', targets: [{ format: HDR }] } });
const pRays = device.createRenderPipeline({ layout: 'auto', vertex: { module: mRays, entryPoint: 'vs' }, fragment: { module: mRays, entryPoint: 'fs', targets: [{ format: HDR }] } });
const pRaysXR = AA > 1 ? device.createRenderPipeline({ layout: 'auto', vertex: { module: mod(W_RAYS.replace('_multisampled', '')), entryPoint: 'vs' }, fragment: { module: mod(W_RAYS.replace('_multisampled', '')), entryPoint: 'fs', targets: [{ format: HDR }] } }) : pRays;
const pPost = device.createRenderPipeline({ layout: 'auto', vertex: { module: mPost, entryPoint: 'vs' }, fragment: { module: mPost, entryPoint: 'fs', targets: [{ format: FMT }] } });
const bglRayAdd = device.createBindGroupLayout({
  entries: [
    { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
    { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
    { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: {} },
  ]
});
const plRayAdd = device.createPipelineLayout({ bindGroupLayouts: [bglRayAdd] });
const pRayAdd = device.createRenderPipeline({ layout: plRayAdd, vertex: { module: mRayAdd, entryPoint: 'vs' }, fragment: { module: mRayAdd, entryPoint: 'fs', targets: [{ format: FMT, blend: ADD }] } });
let pRayAddXR = pRayAdd, pRayAddXRFmt = FMT;

// Shared PC + VR overlay HUD (1024x512 Canvas2D -> writeTexture + mips -> pUI quad)
const UI_W = 1024, UI_H = 512, UI_SPLIT = 160, UI_MIPS = 5;
const uiCv = document.createElement('canvas'); uiCv.width = UI_W; uiCv.height = UI_H;
const uiCtx = uiCv.getContext('2d', { willReadFrequently: true });
const tUI = tex(UI_W, UI_H, 'rgba8unorm', TU.TEXTURE_BINDING | TU.COPY_DST | TU.RENDER_ATTACHMENT, { mips: UI_MIPS });
const sUI = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
const uiViews = Array.from({ length: UI_MIPS }, (_, m) => tUI.createView({ baseMipLevel: m, mipLevelCount: 1 }));
const uiMipPass = uiViews.slice(1).map((v) => ({ colorAttachments: [colorAtt(v, true)] }));
const uiMipBG = uiViews.slice(0, -1).map((v) => blitBG(v));
const uboUI0 = device.createBuffer({ size: 64, usage: BU.UNIFORM | BU.COPY_DST });
const uboUI1 = device.createBuffer({ size: 64, usage: BU.UNIFORM | BU.COPY_DST });
const uiData = new Float32Array(16);
const mUI = mod(W_UI);
const bglUI = device.createBindGroupLayout({
  entries: [
    { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
    { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
    { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: {} },
  ]
});
const plUI = device.createPipelineLayout({ bindGroupLayouts: [bglUI] });
const UI_BLEND = { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
const pUI = device.createRenderPipeline({
  layout: plUI,
  vertex: { module: mUI, entryPoint: 'vs' },
  fragment: { module: mUI, entryPoint: 'fs', targets: [{ format: FMT, blend: UI_BLEND }] },
  primitive: { topology: 'triangle-list' },
});
let pUIXR3D = null, pUIXRCFmt = '', pUIXRDFmt = '';
const bgUI0 = device.createBindGroup({ layout: bglUI, entries: [{ binding: 0, resource: { buffer: uboUI0 } }, { binding: 1, resource: sUI }, { binding: 2, resource: tUI.createView() }] });
const bgUI1 = device.createBindGroup({ layout: bglUI, entries: [{ binding: 0, resource: { buffer: uboUI1 } }, { binding: 1, resource: sUI }, { binding: 2, resource: tUI.createView() }] });
const uiState = { act: '', obj: '', count: '', frac: 0, prompt: '', speaker: '', text: '', thought: false, tag: '', gold: false, fadeA: 0, eyeOpen: 1, fadeRed: 0, key: '', hasTop: false, hasBot: false, mipsDirty: false };
function wrapLines(ctx2, text, maxW, maxLines) {
  const words = String(text || '').split(/\s+/).filter(Boolean), lines = []; let cur = '';
  for (const w of words) {
    const nxt = cur ? cur + ' ' + w : w;
    if (ctx2.measureText(nxt).width <= maxW) cur = nxt;
    else { if (cur) lines.push(cur); cur = w; if (lines.length >= maxLines - 1) break; }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}
function rrect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function paintUI(e) {
  const key = `${uiState.act}|${uiState.obj}|${uiState.count}|${uiState.frac.toFixed(2)}|${uiState.prompt}|${uiState.speaker}|${uiState.text}|${uiState.thought ? 1 : 0}|${uiState.tag}|${uiState.gold ? 1 : 0}`;
  if (key !== uiState.key) {
    uiState.key = key;
    const c = uiCtx; c.clearRect(0, 0, UI_W, UI_H);
    uiState.hasTop = !!(uiState.act || uiState.obj || uiState.prompt);
    uiState.hasBot = !!uiState.text;
    if (uiState.hasTop) {
      const px = 48, py = 10, pw = UI_W - 96, ph = 94;
      c.save();
      rrect(c, px, py, pw, ph, 16);
      c.fillStyle = 'rgba(4, 15, 24, 0.84)'; c.fill();
      c.lineWidth = 1.6; c.strokeStyle = 'rgba(182, 236, 255, 0.24)'; c.stroke();
      c.font = '600 17px ui-monospace, Consolas, monospace'; c.fillStyle = 'rgba(176, 224, 242, 0.82)'; c.textBaseline = 'top'; c.textAlign = 'left';
      c.fillText(uiState.act.toUpperCase(), px + 26, py + 16);
      if (uiState.count) { c.textAlign = 'right'; c.fillStyle = '#9befff'; c.fillText(uiState.count, px + pw - 26, py + 16); }
      c.font = '600 24px system-ui, sans-serif'; c.fillStyle = '#f2fbff'; c.textAlign = 'left';
      c.fillText(uiState.obj, px + 26, py + 44, pw - 52);
      if (uiState.frac > 0.001) {
        rrect(c, px + 26, py + ph - 11, pw - 52, 3, 1.5); c.fillStyle = 'rgba(255,255,255,0.12)'; c.fill();
        rrect(c, px + 26, py + ph - 11, max(8, (pw - 52) * min(1, uiState.frac)), 3, 1.5); c.fillStyle = '#8beeff'; c.fill();
      }
      if (uiState.prompt) {
        c.font = '600 18px system-ui, sans-serif';
        const tw = min(520, c.measureText(uiState.prompt).width + 52), bx = (UI_W - tw) * .5, by = 114;
        rrect(c, bx, by, tw, 36, 10);
        c.fillStyle = 'rgba(5, 22, 34, 0.90)'; c.fill();
        c.strokeStyle = 'rgba(155, 238, 255, 0.42)'; c.lineWidth = 1.5; c.stroke();
        c.fillStyle = '#dffbff'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(uiState.prompt, UI_W * .5, by + 18);
      }
      c.restore();
    }
    if (uiState.hasBot) {
      c.save();
      const isThought = uiState.thought;
      const isDlg = !!uiState.speaker || isThought;
      const bx = 56, by = isDlg ? 220 : 262, bw = UI_W - 112, bh = isDlg ? 228 : 186;
      rrect(c, bx, by, bw, bh, 18);
      c.fillStyle = uiState.gold ? 'rgba(28, 20, 8, 0.88)' : 'rgba(4, 15, 24, 0.86)'; c.fill();
      c.lineWidth = 1.8;
      c.strokeStyle = uiState.gold ? 'rgba(255, 222, 138, 0.45)' : isThought ? 'rgba(165, 225, 255, 0.36)' : 'rgba(182, 236, 255, 0.24)';
      c.stroke();
      if (isDlg) {
        const colors = { Mother: '#ffd9b3', Father: '#b7f5e8', You: '#8ceeff', Chuchudu: '#ffc285', 'Axolotl Spirit': '#8ef7ff', 'Orca Matriarch': '#dceeff', 'Alpha Hammerhead': '#ff9d94', 'Bully Shark': '#ff9d94', 'Golden Spirit': '#ffe29a' };
        const hdr = isThought ? (uiState.tag || uiState.speaker || 'MEMORY') : uiState.speaker;
        const col = uiState.gold ? '#ffe39a' : (colors[uiState.speaker] || '#9de8f7');
        c.font = '700 16px ui-monospace, Consolas, monospace';
        c.fillStyle = col; c.textAlign = 'left'; c.textBaseline = 'top';
        c.fillText(hdr.toUpperCase(), bx + 32, by + 24);
        c.font = (isThought ? 'italic ' : '') + '500 28px system-ui, sans-serif';
        c.fillStyle = uiState.gold ? '#fff2d0' : '#f4fbff';
        const lines = wrapLines(c, uiState.text, bw - 64, 3);
        lines.forEach((ln, idx) => c.fillText(ln, bx + 32, by + 62 + idx * 42));
      } else {
        c.font = '500 28px system-ui, sans-serif'; c.fillStyle = uiState.gold ? '#fff0c8' : '#eefaff';
        c.textAlign = 'center'; c.textBaseline = 'top';
        const lines = wrapLines(c, uiState.text, bw - 64, 3);
        const y0 = by + (bh - lines.length * 42) * .5;
        lines.forEach((ln, idx) => c.fillText(ln, UI_W * .5, y0 + idx * 42));
      }
      c.restore();
    }
    if (uiState.hasTop || uiState.hasBot) {
      const px = uiCtx.getImageData(0, 0, UI_W, UI_H).data;
      Q.writeTexture({ texture: tUI }, px, { bytesPerRow: UI_W * 4, rowsPerImage: UI_H }, [UI_W, UI_H]);
      uiState.mipsDirty = true;
    }
  }
  if (e && uiState.mipsDirty) {
    uiState.mipsDirty = false;
    for (let i = 0; i < UI_MIPS - 1; i++) {
      const mr = e.beginRenderPass(uiMipPass[i]); mr.setPipeline(pMip8); mr.setBindGroup(0, uiMipBG[i]); mr.draw(3); mr.end();
    }
  }
}
function fillUIData(isVR, vp, pm, ipdX, hideCards) {
  if (isVR && pm) {
    // Significant, legible VR spatial HUD at D=2.3 m inside the sharp central lens zone
    const sx = pm[0], sy = pm[5], ox = pm[8], oy = pm[9], D = 2.3;
    const hwT = sx * (0.56 / D), hhT = sy * (0.56 / D) * (UI_SPLIT / UI_W);
    const hwB = sx * (0.72 / D), hhB = sy * (0.72 / D) * ((UI_H - UI_SPLIT) / UI_W);
    const cxN = -ox + sx * (-ipdX / D);
    uiData[0] = cxN; uiData[1] = -oy + sy * (0.44 / D); uiData[2] = hwT; uiData[3] = hhT;
    uiData[4] = cxN; uiData[5] = -oy + sy * (-0.42 / D); uiData[6] = hwB; uiData[7] = hhB;
  } else {
    uiData[0] = 0; uiData[1] = 2; uiData[2] = 0; uiData[3] = 0;
    uiData[4] = 0; uiData[5] = -2; uiData[6] = 0; uiData[7] = 0;
  }
  uiData[8] = UI_SPLIT / UI_H; uiData[9] = UI_SPLIT / UI_H;
  uiData[10] = (isVR && !hideCards && uiState.hasTop) ? 1 : 0; uiData[11] = (isVR && !hideCards && uiState.hasBot) ? 1 : 0;
  uiData[12] = uiState.fadeA; uiData[13] = 1; uiData[14] = uiState.fadeRed; uiData[15] = 0;
}
function drawUIPass(e, outView, vp, isVR, pm, ipdX) {
  if (!ADV || !ADV.on) return;
  const hasFade = uiState.fadeA > 0.002;
  // Flat PC/mobile uses crisp minimalist DOM HUD so center vision is unobstructed; GPU pass only draws full-screen fades
  if (!isVR) {
    if (!hasFade) return;
    fillUIData(false, vp, pm, ipdX, true);
    Q.writeBuffer(uboUI0, 0, uiData);
    const r = e.beginRenderPass({ colorAttachments: [{ view: outView, loadOp: 'load', storeOp: 'store' }] });
    r.setPipeline(pUI); r.setBindGroup(0, bgUI0);
    r.draw(6);
    r.end();
    return;
  }
  const hideCards = body.classList.contains('qp') || body.classList.contains('qe');
  paintUI(e);
  if (hideCards && !hasFade) return;
  if (!hasFade && !uiState.hasTop && !uiState.hasBot) return;
  fillUIData(isVR, vp, pm, ipdX, hideCards);
  Q.writeBuffer(uboUI0, 0, uiData);
  const r = e.beginRenderPass({ colorAttachments: [{ view: outView, loadOp: 'load', storeOp: 'store' }] });
  r.setPipeline(pUI); r.setBindGroup(0, bgUI0);
  if (hasFade) r.draw(18);
  else r.draw(12, 1, 6);
  r.end();
}
function drawUIXR(r, vp, vi, pm, ipdX) {
  if (!ADV || !ADV.on || !pUIXR3D) return;
  const hideCards = body.classList.contains('qp') || body.classList.contains('qe');
  const hasFade = uiState.fadeA > 0.002;
  if (hideCards && !hasFade) return;
  if (!hasFade && !uiState.hasTop && !uiState.hasBot) return;
  fillUIData(vi + 1, vp, pm, ipdX, hideCards);
  const ubuf = vi === 1 ? uboUI1 : uboUI0;
  Q.writeBuffer(ubuf, 0, uiData);
  r.setPipeline(pUIXR3D); r.setBindGroup(0, vi === 1 ? bgUI1 : bgUI0);
  if (hasFade) r.draw(18);
  else r.draw(12, 1, 6);
}
window.GAME_UI = {
  set(s) { Object.assign(uiState, s); },
  fade(a, _eye = 1, red = 0) { uiState.fadeA = clamp(a, 0, 1); uiState.eyeOpen = 1; uiState.fadeRed = clamp(red, 0, 1); },
  clear() { uiState.act = uiState.obj = uiState.count = uiState.prompt = uiState.speaker = uiState.text = uiState.tag = ''; uiState.frac = 0; uiState.thought = uiState.gold = false; uiState.fadeA = 0; uiState.eyeOpen = 1; uiState.fadeRed = 0; },
};

// ---------------------------------------------------------------- sun + shadow matrix
const SUN = (() => { const v = [0.27, 1, -0.24], l = hypot(...v); return v.map((c) => c / l); })();
{
  const L = SUN, lr = [L[1], -L[0], 0], ll = hypot(...lr); lr[0] /= ll; lr[1] /= ll;
  const lu = [L[1] * lr[2] - L[2] * lr[1], L[2] * lr[0] - L[0] * lr[2], L[0] * lr[1] - L[1] * lr[0]];
  const R = 225, d0 = -175, d1 = 125, m = UBS;
  m[0] = lr[0] / R; m[4] = lr[1] / R; m[8] = lr[2] / R; m[12] = 0;
  m[1] = lu[0] / R; m[5] = lu[1] / R; m[9] = lu[2] / R; m[13] = 0;
  m[2] = -L[0] / (d1 - d0); m[6] = -L[1] / (d1 - d0); m[10] = -L[2] / (d1 - d0); m[14] = d1 / (d1 - d0);
  m[3] = 0; m[7] = 0; m[11] = 0; m[15] = 1;
  for (let i = 0; i < 16; i++) { UBS[16 + i] = m[i]; UB[16 + i] = m[i]; }
  for (let i = 0; i < 3; i++) { UB[48 + i] = UBS[48 + i] = SUN[i]; }
  UBS[32] = 0; UBS[33] = -20; UBS[34] = 0; UBS[35] = 0; UBS[58] = 1;
  for (let i = 60; i < 80; i++) UB[i] = UBS[i] = 0;
  UBS[68] = 1; UBS[70] = 1; UBS[71] = 1;
  Q.writeBuffer(uboS, 0, UBS);
}

// ---------------------------------------------------------------- world generation
await say('Sculpting the seabedâ€¦', 0.25, 1200);
// marks a load in progress (quality.js); leaving the page before it ends is not a crash
keep('abyssalLoad', 1);
addEventListener('pagehide', () => keep('abyssalLoad', ''));
let D;
{
  const prims = primBuffer();
  const m = mod(W_DENS), p = device.createComputePipeline({ layout: 'auto', compute: { module: m, entryPoint: 'main' } });
  const size = NX * NY * NZ * 4;
  const u = new ArrayBuffer(48), uu = new Uint32Array(u), uf = new Float32Array(u);
  uu[0] = NX; uu[1] = NY; uu[2] = NZ; uf[4] = OX; uf[5] = OY; uf[6] = OZ; uf[7] = VS;
  uu[8] = MESAS.length; uu[9] = ARCHES.length; uu[10] = HOLES.length; uu[11] = CLEARS.length;
  const bu = buf(new Uint8Array(u), BU.UNIFORM), bp = buf(prims, BU.STORAGE);
  const bd = device.createBuffer({ size, usage: BU.STORAGE | BU.COPY_SRC }), br = device.createBuffer({ size, usage: BU.MAP_READ | BU.COPY_DST });
  const bg = device.createBindGroup({ layout: p.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: bu } }, { binding: 1, resource: { buffer: bd } }, { binding: 2, resource: { buffer: bp } }] });
  const e = device.createCommandEncoder(), c = e.beginComputePass();
  c.setPipeline(p); c.setBindGroup(0, bg); c.dispatchWorkgroups(NX / 4, NY / 4, NZ / 4); c.end();
  e.copyBufferToBuffer(bd, 0, br, 0, size);
  Q.submit([e.finish()]);
  await br.mapAsync(GPUMapMode.READ);
  D = new Float32Array(br.getMappedRange().slice(0));
  br.unmap(); br.destroy(); bd.destroy();
  // rock connected to the seabed: each column's unbroken run up from the bottom is, and the rock above a gap
  // (overhangs, specks) is when it touches rock that is. What never connects is a speck of noise floating in
  // the water (surface nets would make it a small box), so it becomes water
  const S = NX * NY, R = new Uint8Array(D.length), O = [1, -1, NX, -NX, S, -S], b = new Uint8Array(NX), L = [];
  for (let i = 0; i < D.length;) { b.fill(1); for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++, i++) if (D[i] <= 0) b[x] = 0; else if (b[x]) R[i] = 1; else L.push(i); }
  for (let k = 1; k; L.reverse()) { k = 0; for (const i of L) if (!R[i] && O.some((o) => R[i + o])) R[i] = k = 1; }
  for (const i of L) if (!R[i]) D[i] = -D[i];
}
// Distance to the rock for collide(), in 1/127 m (> 0 in rock, clamped to Â±1 m), kept only in the 4x4x4-voxel
// bricks near the surface within the camera's reach (~2 MB). CI per brick: 0 all water, 1 all rock, n brick n-2 in CG.
const CO = 52, CN = 102, CI = new Uint16Array(CN * CN * NY / 4);
let CG = new Int8Array(64 * 65534);
{
  let n = 0;
  for (let bz = 0; bz < CN; bz++) for (let by = 1; by < NY / 4 - 1; by++) for (let bx = 0; bx < CN; bx++) {
    if (hypot(bx - CN / 2 + 0.5, bz - CN / 2 + 0.5) > 52) continue; // more than 156 m out: never reached
    let lo = 127, hi = -127;
    for (let z = 0; z < 4; z++) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const i = CO + bx * 4 + x + NX * (by * 4 + y + NY * (CO + bz * 4 + z)), gz = D[i + NX * NY] - D[i - NX * NY];
      const gx = D[i + 1] - D[i - 1], g = D[i + NX] - D[i - NX], l = sqrt(gx * gx + g * g + gz * gz) / 1.5;
      const q = round(clamp(D[i] / max(l, 0.05), -1, 1) * 127);
      CG[n * 64 + x + 4 * y + 16 * z] = q; if (q < lo) lo = q; if (q > hi) hi = q;
    }
    CI[bx + CN * (by + NY / 4 * bz)] = lo === hi && lo * lo === 16129 ? +(lo > 0) : (n++, n + 1);
  }
  CG = CG.slice(0, n * 64);
}
await say('Carving canyonsâ€¦', 0.32, 400);
const T = buildTerrain(D);

// preset viewpoints (position, look-at), keys 1-6; the world generator dresses the scene around them
const POSES = [
  [10, 1.3, 7, -9, -31, -10],
  [50, 1.3, 34, 58, -23, 8],
  [-26, 2.2, -100, 0, -9, -108],
  [-55, 1.5, -18, -60, -30, 8],
  [10, 1.2, -62, 6, -22, -90],
  [3, 1.6, 62, 1, -28, 100],
];
// 60 s camera path (position + look-at, Catmull-Rom): the world generator keeps it clear, dev.js flies along it
const FLY = new Float32Array([
  10, -42.2, 7, -9, -31, -10,
  7.5, -41.8, 5.5, -10, -31, -12,
  9, -40.5, 18, 17, -37, 42,
  22, -39.2, 40, 48, -36, 45,
  38, -39.2, 46, 57, -27, 18,
  50, -40.4, 35, 58, -24, 8,
  55, -39, 20, 60, -18, -10,
  58, -34, -12, 40, -26, -60,
  50, -30, -44, 10, -26, -80,
  30, -30, -70, 4, -28, -90,
  12, -38.5, -62, 6, -27, -90,
  -4, -36.5, -70, 0, -14, -100,
  -16, -37, -84, 0, -22, -108,
  -29, -38, -90, -44, -34, -60,
  -41, -38, -70, -56, -34, -40,
  -53, -38, -50, -60, -34, -20,
  -58, -38, -28, -60, -32, 0,
  -57, -38, -10, -60, -30, 16,
  -60, -38, 10, -50, -36, 40,
  -52, -37, 36, -20, -35, 44,
  -22, -38, 43, 4, -38, 52,
  -6, -39.2, 44.5, 4, -37, 70,
  3, -40.6, 53, 3, -35, 84,
  3, -41.5, 62, 1, -30, 100,
  4, -39, 76, 3, -22, 100,
]);
const FLYN = FLY.length / 6, FLYT = 60, LUTN = 1024, flyLUT = new Float32Array(LUTN + 1);
const flyPts = [];
// per-frame float state lives in one preallocated array, so the frame loop allocates no heap numbers
const F = new Float64Array(32), P6 = new Float64Array(6);
const CX = 0, CY = 1, CZ = 2, YAW = 3, PIT = 4, FX = 5, FY = 6, FZ = 7, RX = 8, RZ = 9, UX = 10, UY = 11, UZ = 12, VX = 13, VY = 14, VZ = 15, TIME = 16, FLT = 17, LAST = 18, GPU = 19, HUDT = 20, SPL = 21, MX = 22, MY = 23, MZ = 24;
// aim the camera from P6 = position + look-at point
function aim() {
  const dx = P6[3] - P6[0], dy = P6[4] - P6[1], dz = P6[5] - P6[2];
  F[CX] = P6[0]; F[CY] = P6[1]; F[CZ] = P6[2];
  F[YAW] = atan2(dx, -dz); F[PIT] = atan2(dy, sqrt(dx * dx + dz * dz));
}
const lookAt = (x, y, z, tx, ty, tz) => { P6[0] = x; P6[1] = y; P6[2] = z; P6[3] = tx; P6[4] = ty; P6[5] = tz; aim(); };
// camera spline (Catmull-Rom over position + look-at) at parameter F[SPL]
function flyRaw() {
  const s = F[SPL]; let i = floor(s) | 0; if (i > FLYN - 2) i = FLYN - 2;
  const u = s - i, i0 = (i > 0 ? i - 1 : 0) * 6, i1 = i * 6, i2 = (i + 1) * 6, i3 = (i + 2 < FLYN ? i + 2 : FLYN - 1) * 6;
  for (let o = 0; o < 6; o++) {
    const a = FLY[i0 + o], b = FLY[i1 + o], c = FLY[i2 + o], d = FLY[i3 + o];
    P6[o] = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
  }
  aim();
}
{ // arc-length table: flyLUT[k] = spline parameter at fraction k/LUTN of the total path length
  const M = 4096, len = new Float32Array(M + 1); let px = 0, py = 0, pz = 0;
  for (let k = 0; k <= M; k++) { F[SPL] = k / M * (FLYN - 1); flyRaw(); if (k) len[k] = len[k - 1] + hypot(F[CX] - px, F[CY] - py, F[CZ] - pz); px = F[CX]; py = F[CY]; pz = F[CZ]; }
  for (let k = 0, j = 0; k <= LUTN; k++) { const d = k / LUTN * len[M]; while (j < M - 1 && len[j + 1] < d) j++; flyLUT[k] = (j + (d - len[j]) / max(len[j + 1] - len[j], 1e-6)) / M * (FLYN - 1); }
}
// camera on the scripted path at time F[FLT]
function flyAt() {
  let s = F[FLT] / FLYT; s = s < 0 ? 0 : s > 1 ? 1 : s; s = s * s * (3 - 2 * s) * 0.25 + s * 0.75;
  s *= LUTN; let k = floor(s) | 0; if (k > LUTN - 1) k = LUTN - 1;
  F[SPL] = flyLUT[k] + (flyLUT[k + 1] - flyLUT[k]) * (s - k); flyRaw();
}
for (let t = 0; t <= FLYT; t += 0.1) { F[FLT] = t; flyAt(); flyPts.push([F[CX], F[CY], F[CZ]]); }
for (const p of POSES) flyPts.push([p[0], -40, p[2]]);

await say('Growing kelpâ€¦', 0.73, 2500);
const Wd = makeWorld(D, T, flyPts, POSES);
for (const p of POSES) p[1] += Wd.gy(p[0], p[2]);
D = Wd.gy = T.smp = null; // with gy goes the generator's working memory (about 200 MB)

await say('Building set piecesâ€¦', 0.94, 1200);
// mesh ids: 0-3 boulders, 4-6 sponges, 7-8 coral, 9 tube sponge, 10 unused, 11 ship, 12 manta, 13 fish,
// 14-20 rock chunks + pebbles, 21-22 coral LOD, 23-25 far LOD of the large rock chunks, 26 orca, 27 hammerhead, 28 axolotl
const meshes = [meshChunk(1, 3), meshChunk(7, 3), meshChunk(13, 3), meshChunk(22, 3),
meshLathe([[0, 0, 0.5], [0.34, 0, 0.6], [0.5, 0.2, 0.85], [0.6, 0.6, 1], [0.55, 0.95, 1], [0.47, 1.08, 1], [0.38, 1.1, 0.9], [0.3, 1.0, 0.45], [0.26, 0.6, 0.15], [0, 0.35, 0.05]], 18, 0.3, 9),
meshLathe([[0, 0, 0.5], [0.2, 0, 0.6], [0.26, 0.5, 0.85], [0.4, 1.25, 1], [0.4, 1.42, 1], [0.33, 1.48, 0.9], [0.26, 1.38, 0.4], [0.18, 0.8, 0.12], [0, 0.5, 0.05]], 16, 0.35, 8),
meshLathe([[0, 0, 0.5], [0.5, 0, 0.7], [0.72, 0.18, 1], [0.74, 0.38, 1], [0.62, 0.5, 0.9], [0.48, 0.42, 0.45], [0.4, 0.2, 0.15], [0, 0.14, 0.06]], 18, 0.25, 10),
meshCoral(0), meshCoral(1), meshTubes()].map((m) => m.build());
meshes.push({ vb: new ArrayBuffer(0), ib: new Uint32Array(0), nv: 0 }, meshShip().build(), meshManta().build(), meshFish().build(),
  meshChunk(3).build(), meshChunk(11).build(), meshChunk(29).build(), meshChunk(5, 3).build(), meshChunk(17, 3).build(), meshChunk(41, 3).build(), meshChunk(9, 1).build(), meshCoral(0, 1).build(), meshCoral(1, 1).build(), meshChunk(5, 2, 1).build(), meshChunk(17, 2, 1).build(), meshChunk(41, 2, 1).build(),
  meshOrca().build(), meshHammerhead().build(), meshAxolotl().build());
let nV = 0, nI = 0;
for (const m of meshes) { m.v0 = nV; m.i0 = nI; nV += m.nv; nI += m.ib.length; }
const allV = new Uint8Array(nV * 16), allI = new Uint32Array(nI);
for (const m of meshes) { allV.set(new Uint8Array(m.vb), m.v0 * 16); allI.set(m.ib, m.i0); }
const vbMesh = buf(allV, BU.VERTEX), ibMesh = buf(allI, BU.INDEX);
const vbTerrain = buf(new Uint8Array(T.vb), BU.VERTEX), ibTerrain = buf(T.ib, BU.INDEX);
const nSolid = Wd.solids.data.length / 12;
const solidData = new Float32Array((nSolid + 1) * 12); solidData.set(Wd.solids.data); solidData.set([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0], nSolid * 12);
const ibSolids = buf(solidData, BU.VERTEX);
const ibChunk = Wd.chunks.map((c) => buf(c.data, BU.VERTEX)), ibProp = Wd.props.map((c) => buf(c.data, BU.VERTEX));
const ibBig = buf(new Uint8Array(Wd.big.buf), BU.VERTEX), ibBigF = buf(new Uint8Array(Wd.bigF.buf), BU.VERTEX), ibSmall = buf(new Uint8Array(Wd.small.buf), BU.VERTEX);
const ibFish = buf(Wd.fish, BU.VERTEX), ibManta = buf(Wd.mantas, BU.VERTEX), ibOrca = buf(Wd.orcas, BU.VERTEX), ibHammer = buf(Wd.hammerheads, BU.VERTEX), ibAxo = buf(Wd.axolotls, BU.VERTEX), ibBubbles = buf(Wd.bubbles, BU.VERTEX), ibSnowB = buf(Wd.snow, BU.VERTEX);
const ibGl = buf(Wd.glints, BU.VERTEX), nGl = Wd.glints.length / 8;
const nFish = Wd.fish.length / 8, nManta = Wd.mantas.length / 8, nOrca = Wd.orcas.length / 8, nHammer = Wd.hammerheads.length / 8, nAxo = Wd.axolotls.length / 8, nBub = Wd.bubbles.length / 8, nSnow = Wd.snow.length / 4;
const MANTA = meshes[12], FISH = meshes[13], ORCA = meshes[26], HAMMER = meshes[27], AXO = meshes[28];
Q.writeTexture({ texture: tVol }, Wd.volD, { bytesPerRow: NX, rowsPerImage: NY / 2 }, [NX / 2, NY / 2, NZ / 2]);
Q.writeTexture({ texture: tMap }, Wd.gm, { bytesPerRow: 2048 }, [512, 512]);

// ---------------------------------------------------------------- one-time bakes: detail texture, shadow map
{
  const m = mod(W_DETAIL), p = device.createRenderPipeline({ layout: 'auto', vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] } });
  const e = device.createCommandEncoder();
  let r = e.beginRenderPass({ colorAttachments: [colorAtt(tDetail.createView({ baseMipLevel: 0, mipLevelCount: 1 }), true)] });
  r.setPipeline(p); r.draw(3); r.end();
  for (let i = 1; i < 11; i++) {
    r = e.beginRenderPass({ colorAttachments: [colorAtt(tDetail.createView({ baseMipLevel: i, mipLevelCount: 1 }), true)] });
    r.setPipeline(pMip8); r.setBindGroup(0, blitBG(tDetail.createView({ baseMipLevel: i - 1, mipLevelCount: 1 }))); r.draw(3); r.end();
  }
  r = e.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: tShadow.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } });
  r.setBindGroup(0, bg0s);
  r.setPipeline(pTerrSh);
  r.setVertexBuffer(0, vbTerrain); r.setVertexBuffer(1, ibSolids); r.setIndexBuffer(ibTerrain, 'uint32');
  r.drawIndexed(T.ib.length, 1, 0, 0, nSolid);
  r.setPipeline(pSolidSh); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
  for (let i = 0; i < 12; i++) { const g = Wd.solids.ranges[i]; if (g[1]) r.drawIndexed(meshes[i].ib.length, g[1], meshes[i].i0, meshes[i].v0, g[0]); }
  // small rocks, sponges and corals (~35M triangles) only on High: too much for a phone's driver
  if (!LV) for (let i = 0; i < NCHUNK; i++) { r.setVertexBuffer(1, ibChunk[i]); r.drawIndexed(meshes[14 + i].ib.length, Wd.chunks[i].n, meshes[14 + i].i0, meshes[14 + i].v0, 0); }
  if (!LV) for (let i = 0; i < 6; i++) if (Wd.props[i].n) { r.setVertexBuffer(1, ibProp[i]); r.drawIndexed(meshes[4 + i].ib.length, Wd.props[i].n, meshes[4 + i].i0, meshes[4 + i].v0, 0); }
  r.setPipeline(pLeafSh); r.setVertexBuffer(0, ibBig); r.draw(6, Wd.big.n);
  r.end();
  Q.submit([e.finish()]);
}
// the GPU has its own copies now: let go of the generator's (about 300 MB)
for (const o of [Wd.big, Wd.bigF, Wd.small, ...Wd.chunks, ...Wd.props]) o.buf = o.data = 0;
Wd.glints = Wd.volD = Wd.gm = T.vb = T.ib = T.wp = T.wn = 0;

// ---------------------------------------------------------------- render targets (rebuilt on resize)
// The scene is drawn at `pix` pixels and scaled up to the window. frame() tunes it and the draw distance scale `det`
// for 60 fps; both start where the last visit left them.
const PIXMAX = 2560 * 1440, PIXMIN = mob ? 25e4 : 5e5, DETMIN = 0.4;
let W = 0, H = 0, DW = 0, DH = 0, pix = optLow ? 0 : (+SV[1] || (mob ? 1280 * 720 : PIXMAX)), det = optLow ? min(0.85, max(0.45, +SV[2] || 0.65)) : (+SV[2] || 1), dynN = 0, dynT = 0, dynG = 0, dynGN = 0, dynBad = 0, dynOk = 0, dynWait = 3;
let passScene, passRays, passBlur, bgBlur, passPost = null, passRayAdd = null, bgRays, bgRays1, bgPost, bgPost1, bgRayAdd0 = null, bgRayAdd1 = null, bloomPass = [], bloomBG = [], targets = [];
let xrSession = null, xrGpuBinding = null, xrProjLayer = null, xrRefSpace = null;
const NB = 6;
function resizeTo(w, h) {
  if (w === W && h === H) return;
  dynN = dynG = dynGN = 0; dynT = optLow ? 0 : -300; // let the new size settle before measuring again
  W = w; H = h;
  if (!xrSession) { canvas.width = W; canvas.height = H; ctx.configure({ device, format: FMT, alphaMode: 'opaque' }); }
  for (const t of targets) t.destroy();
  targets = [];
  const rayDiv = optLow || xrSession ? 4 : 2;
  const rw = max(2, (W / rayDiv) | 0), rh = max(2, (H / rayDiv) | 0);
  if (optLow) {
    const tDp = tex(W, H, DEPTH, TU.RENDER_ATTACHMENT | (noReadback ? 0 : TU.TEXTURE_BINDING));
    targets.push(tDp);
    const vDp = tDp.createView();
    passScene = {
      colorAttachments: [{ view: null, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }],
      depthStencilAttachment: { view: vDp, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: noReadback ? 'discard' : 'store' }
    };
    passPost = bgPost = bgPost1 = null; bloomPass = []; bloomBG = [];
    if (!noReadback) {
      const tRay = tex(rw, rh, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING), tRay2 = tex(rw, rh, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
      targets.push(tRay, tRay2);
      const vRay = tRay.createView(), vRay2 = tRay2.createView();
      passRays = { colorAttachments: [colorAtt(vRay, true)] };
      passBlur = { colorAttachments: [colorAtt(vRay2, true)] };
      bgBlur = device.createBindGroup({ layout: pRB.getBindGroupLayout(0), entries: [{ binding: 0, resource: vRay }] });
      bgRays = device.createBindGroup({
        layout: pRays.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubo } }, { binding: 1, resource: sRep }, { binding: 2, resource: sCmp },
        { binding: 3, resource: tShadow.createView() }, { binding: 4, resource: tWater.createView() }, { binding: 5, resource: vDp }, { binding: 6, resource: tVol.createView() }, { binding: 7, resource: sClamp }]
      });
      passRayAdd = { colorAttachments: [{ view: null, loadOp: 'load', storeOp: 'store' }] };
      bgRayAdd0 = device.createBindGroup({ layout: pRayAdd.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubo } }, { binding: 1, resource: sClamp }, { binding: 2, resource: vRay2 }] });
    } else {
      passRayAdd = bgRayAdd0 = null;
    }
  } else {
    const tMS = tex(AA > 1 ? W : 1, H, HDR, TU.RENDER_ATTACHMENT, { samples: AA }), tDp = tex(W, H, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING, { samples: AA });
    const tRes = tex(W, H, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING), tRay = tex(rw, rh, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING), tRay2 = tex(rw, rh, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
    targets = [tMS, tDp, tRes, tRay, tRay2];
    const bl = [];
    for (let i = 0; i < NB; i++) { const t = tex(max(1, W >> (i + 1)), max(1, H >> (i + 1)), HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING); bl.push(t); targets.push(t); }
    const vDp = tDp.createView(), vRes = tRes.createView(), vRay = tRay.createView(), vRay2 = tRay2.createView(), vBl = bl.map((t) => t.createView());
    // without anti-aliasing (Low) the scene goes straight into the resolve target, and tMS is one unused column
    passScene = {
      colorAttachments: [{ view: AA > 1 ? tMS.createView() : vRes, resolveTarget: AA > 1 ? vRes : undefined, loadOp: 'clear', storeOp: AA > 1 ? 'discard' : 'store', clearValue: [0, 0, 0, 1] }],
      depthStencilAttachment: { view: vDp, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: noReadback ? 'discard' : 'store' }
    };
    passRays = { colorAttachments: [colorAtt(vRay, true)] };
    passBlur = { colorAttachments: [colorAtt(vRay2, true)] };
    bgBlur = device.createBindGroup({ layout: pRB.getBindGroupLayout(0), entries: [{ binding: 0, resource: vRay }] });
    passPost = { colorAttachments: [{ view: null, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] };
    passRayAdd = bgRayAdd0 = null;
    bgRays = device.createBindGroup({
      layout: pRays.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubo } }, { binding: 1, resource: sRep }, { binding: 2, resource: sCmp },
      { binding: 3, resource: tShadow.createView() }, { binding: 4, resource: tWater.createView() }, { binding: 5, resource: vDp }, { binding: 6, resource: tVol.createView() }, { binding: 7, resource: sClamp }]
    });
    bgRays1 = device.createBindGroup({
      layout: pRays.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubo1 } }, { binding: 1, resource: sRep }, { binding: 2, resource: sCmp },
      { binding: 3, resource: tShadow.createView() }, { binding: 4, resource: tWater.createView() }, { binding: 5, resource: vDp }, { binding: 6, resource: tVol.createView() }, { binding: 7, resource: sClamp }]
    });
    bgPost = device.createBindGroup({
      layout: pPost.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubo } }, { binding: 1, resource: sClamp }, { binding: 2, resource: vRes },
      { binding: 3, resource: vRay2 }, { binding: 4, resource: vBl[0] }, { binding: 5, resource: vDp }]
    });
    bgPost1 = device.createBindGroup({
      layout: pPost.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubo1 } }, { binding: 1, resource: sClamp }, { binding: 2, resource: vRes },
      { binding: 3, resource: vRay2 }, { binding: 4, resource: vBl[0] }, { binding: 5, resource: vDp }]
    });
    bloomPass = []; bloomBG = [];
    // down: res -> b0 -> ... -> b5 ; up: b5 -> b4 (additive) ... -> b0
    for (let i = 0; i < NB; i++) { bloomPass.push({ colorAttachments: [colorAtt(vBl[i], true)] }); bloomBG.push(blitBG(i ? vBl[i - 1] : vRes)); }
    for (let i = NB - 1; i > 0; i--) { bloomPass.push({ colorAttachments: [colorAtt(vBl[i - 1], false)] }); bloomBG.push(blitBG(vBl[i])); }
  }
  UB[52] = W; UB[53] = H; UB[54] = 1 / W; UB[55] = 1 / H;
}
function resize() {
  if (xrSession) return;
  DW = max(2, round(canvas.clientWidth * devicePixelRatio)); DH = max(2, round(canvas.clientHeight * devicePixelRatio));
  const top = min(PIXMAX, optLow ? round(DW * 0.75) * round(DH * 0.75) : DW * DH);
  if (!pix) pix = top;
  const s = min(optLow ? 0.75 : 1, sqrt(pix / (DW * DH)));
  resizeTo(max(2, round(DW * s) & ~1), max(2, round(DH * s) & ~1));
}
resize();
addEventListener('resize', resize);

// ---------------------------------------------------------------- timing (GPU timestamp queries)
let qs, qResolve, qRead = [], tsBegin, tsEnd;
if (hasTS) {
  qs = device.createQuerySet({ type: 'timestamp', count: 2 });
  qResolve = device.createBuffer({ size: 16, usage: BU.QUERY_RESOLVE | BU.COPY_SRC });
  for (let i = 0; i < 6; i++) {
    const b = device.createBuffer({ size: 16, usage: BU.MAP_READ | BU.COPY_DST });
    const o = { b, busy: false, done: null };
    o.done = () => {
      const a = new BigInt64Array(b.getMappedRange());
      const ms = Number(a[1] - a[0]) / 1e6; F[GPU] = ms; b.unmap(); o.busy = false;
      if (dynT > 0 && ms > 0 && ms < 1e3) { dynG += ms; dynGN++; }
    };
    qRead.push(o);
  }
  tsBegin = { querySet: qs, beginningOfPassWriteIndex: 0 }; tsEnd = { querySet: qs, endOfPassWriteIndex: 1 };
}

// ---------------------------------------------------------------- frame
let hud = false;
let STORY = null; // story.js fills this in after the renderer is ready
let CAST = null;  // cast.js turns on the story's 3D actors
let ADV = null;   // adventure.js turns on the playable story
let kf = 0, kb = 0, kl = 0, kr = 0, ku = 0, kd = 0, ks = 0, mdx = 0, mdy = 0, lkx = 0, lky = 0, l2x = 0, l2y = 0, hN = 0, hMax = 0, hMin = 1e9, hPer = 1e9, hLate = 0, hTot = 0, tId = -1, tN = 0, tx0 = 0, ty0 = 0, tx = 0, ty = 0;
const TANH = 0.6, NEAR = 0.1, RAYS = 0.54;
let EXPO = 0.62;
let cullTX = TANH, cullTY = TANH;
const submitList = [null];
const rowOrd = new Uint8Array(CELLS);
// Draws the cells of a cell-sorted buffer that are in view and within [minD, maxD) (scaled by `det`, but not for the
// terrain) as merged runs, nearest rows first.
function drawCells(r, start, lo, hi, mar, indexed, verts, minD, maxD) {
  const cx = F[CX], cy = F[CY], cz = F[CZ], fx = F[FX], fy = F[FY], fz = F[FZ], rx = F[RX], rz = F[RZ], ux = F[UX], uy = F[UY], uz = F[UZ];
  const ds = indexed === 1 ? 1 : det * det;
  const tx = cullTX, ty = cullTY, hw = CELLW * 0.5, ex = hw + mar, min2 = minD * minD * ds, max2 = maxD * maxD * ds;
  for (let k = 0; k < CELLS; k++) {
    const rw = rowOrd[k], row = rw * CELLS, pz = OZ + (rw + 0.5) * CELLW - cz, hz = max(abs(pz) - hw, 0);
    let run = -1;
    for (let x = 0; x <= CELLS; x++) {
      const c = row + x; let v = false;
      if (x < CELLS) {
        const l = lo[c], h = hi[c];
        if (l <= h) {
          const px = OX + (x + 0.5) * CELLW - cx, py = (l + h) * 0.5 - cy, ey = (h - l) * 0.5 + mar, ax = abs(px), az = abs(pz), hx = max(ax - hw, 0), h2 = hx * hx + hz * hz, fx2 = (ax + hw) * (ax + hw) + (az + hw) * (az + hw);
          if (h2 < max2 && fx2 >= min2) {
            const lim = px * fx + py * fy + pz * fz + ex * abs(fx) + ey * abs(fy) + ex * abs(fz);
            if (lim >= 0 && abs(px * rx + pz * rz) - ex * (abs(rx) + abs(rz)) <= lim * tx) v = abs(px * ux + py * uy + pz * uz) - ex * (abs(ux) + abs(uz)) - ey * abs(uy) <= lim * ty;
          }
        }
      }
      if (v) { if (run < 0) run = c; } else if (run >= 0) {
        const a = start[run], n = start[c] - a;
        if (n > 0) { if (indexed === 1) r.drawIndexed(n * 6, 1, a * 6, 0, nSolid); else if (indexed) r.drawIndexed(indexed.ib.length, n, indexed.i0, indexed.v0, a); else r.draw(verts, n, 0, a); }
        run = -1;
      }
    }
  }
}
let waterBaked = false, noGlow = false, xrFrameIdx = 0, xrTargetFps = 72;
try { noGlow = localStorage.abyssalNoGlow === '1'; } catch { }
const solidVis = (idx, rad) => {
  const g = Wd.solids.ranges[idx]; if (!g[1]) return false;
  const o = g[0] * 12, px = solidData[o] - F[CX], py = solidData[o + 1] - F[CY], pz = solidData[o + 2] - F[CZ];
  const lim = px * F[FX] + py * F[FY] + pz * F[FZ] + rad;
  if (lim < 0) return false;
  if (abs(px * F[RX] + pz * F[RZ]) - rad > lim * cullTX) return false;
  return abs(px * F[UX] + py * F[UY] + pz * F[UZ]) - rad <= lim * cullTY;
};
function drawScene(r, P, opt) {
  r.setPipeline(P.terrain); r.setVertexBuffer(0, vbTerrain); r.setVertexBuffer(1, ibSolids); r.setIndexBuffer(ibTerrain, 'uint32');
  drawCells(r, T.start, T.lo, T.hi, 1.5, 1, 0, 0, opt ? 112 : 240);
  if (opt) {
    r.setPipeline(P.solidCull); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
    for (let i = 0; i < NCHUNK; i++) {
      const c = Wd.chunks[i], big = i > 2 && i < 6; r.setVertexBuffer(1, ibChunk[i]);
      drawCells(r, c.start, c.lo, c.hi, 3, meshes[14 + i], 0, 0, i > 5 ? 16 : big ? 28 : 52);
      if (big) drawCells(r, c.start, c.lo, c.hi, 3, meshes[20 + i], 0, 28, 82);
    }
    for (let i = 0; i < 4; i++) { const g = Wd.solids.ranges[i]; if (g[1]) r.drawIndexed(meshes[i].ib.length, g[1], meshes[i].i0, meshes[i].v0, g[0]); }
    for (let i = 0; i < 3; i++) {
      r.setVertexBuffer(1, ibProp[i]);
      drawCells(r, Wd.props[i].start, Wd.props[i].lo, Wd.props[i].hi, 3, meshes[4 + i], 0, 0, 52);
    }
    r.setPipeline(P.solid);
    for (let i = 4; i < 12; i++) {
      if (i === 11 && !solidVis(11, 24)) continue;
      const g = Wd.solids.ranges[i]; if (g[1]) r.drawIndexed(meshes[i].ib.length, g[1], meshes[i].i0, meshes[i].v0, g[0]);
    }
    for (let i = 3; i < 6; i++) {
      const lod = i === 3 || i === 4; r.setVertexBuffer(1, ibProp[i]);
      drawCells(r, Wd.props[i].start, Wd.props[i].lo, Wd.props[i].hi, 3, meshes[4 + i], 0, 0, lod ? 7 : 52);
      if (lod) drawCells(r, Wd.props[i].start, Wd.props[i].lo, Wd.props[i].hi, 3, meshes[18 + i], 0, 7, 52);
    }
    r.setPipeline(P.fish); r.setVertexBuffer(1, ibFish); r.drawIndexed(FISH.ib.length, nFish, FISH.i0, FISH.v0, 0);
    if (CAST) CAST.draw(r, !!xrSession);
    r.setPipeline(P.leaf5); r.setVertexBuffer(0, ibBig); drawCells(r, Wd.big.start, Wd.big.lo, Wd.big.hi, 5, false, 10, 0, 22);
    r.setPipeline(P.leafF); r.setVertexBuffer(0, ibBigF); drawCells(r, Wd.bigF.start, Wd.bigF.lo, Wd.bigF.hi, 5, false, 6, 13, 92);
    r.setPipeline(P.leafS); r.setVertexBuffer(0, ibSmall); drawCells(r, Wd.small.start, Wd.small.lo, Wd.small.hi, 1.5, false, 6, 0, 36);
    if (CAST && CAST.drawGhost) CAST.drawGhost(r, !!xrSession);
    r.setPipeline(P.surf); r.draw(4);
    r.setPipeline(P.back); r.draw(4);
    r.setPipeline(P.bub); r.setVertexBuffer(0, ibBubbles); r.draw(4, nBub >> 2);
    if (!noGlow) {
      r.setPipeline(P.gl); r.setVertexBuffer(0, ibGl); r.draw(4, nGl >> 2);
      r.setPipeline(P.snow); r.setVertexBuffer(0, ibSnowB); r.draw(4, nSnow >> 2);
    }
  } else {
    r.setPipeline(P.solid); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
    for (let i = 0; i < 12; i++) { const g = Wd.solids.ranges[i]; if (g[1]) r.drawIndexed(meshes[i].ib.length, g[1], meshes[i].i0, meshes[i].v0, g[0]); }
    for (let i = 0; i < NCHUNK; i++) {
      const c = Wd.chunks[i], big = i > 2 && i < 6; r.setVertexBuffer(1, ibChunk[i]);
      drawCells(r, c.start, c.lo, c.hi, 3, meshes[14 + i], 0, 0, i > 5 ? 30 : big ? 40 : 96);
      if (big) drawCells(r, c.start, c.lo, c.hi, 3, meshes[20 + i], 0, 40, 150);
    }
    for (let i = 0; i < 6; i++) {
      const lod = i === 3 || i === 4; r.setVertexBuffer(1, ibProp[i]);
      drawCells(r, Wd.props[i].start, Wd.props[i].lo, Wd.props[i].hi, 3, meshes[4 + i], 0, 0, lod ? 6 : 110);
      if (lod) drawCells(r, Wd.props[i].start, Wd.props[i].lo, Wd.props[i].hi, 3, meshes[18 + i], 0, 6, 110);
    }
    r.setPipeline(P.fish); r.setVertexBuffer(1, ibFish); r.drawIndexed(FISH.ib.length, nFish, FISH.i0, FISH.v0, 0);
    if (CAST) CAST.draw(r, !!xrSession);
    // kelp and plants: 9-row blades up close, 5 rows mid-range, a decimated set far away
    r.setPipeline(P.leaf); r.setVertexBuffer(0, ibBig); drawCells(r, Wd.big.start, Wd.big.lo, Wd.big.hi, 5, false, 18, 0, 24);
    r.setPipeline(P.leaf5); drawCells(r, Wd.big.start, Wd.big.lo, Wd.big.hi, 5, false, 10, 24, 58);
    r.setPipeline(P.leafF); r.setVertexBuffer(0, ibBigF); drawCells(r, Wd.bigF.start, Wd.bigF.lo, Wd.bigF.hi, 5, false, 6, 58, 150);
    r.setPipeline(P.leafS); r.setVertexBuffer(0, ibSmall); drawCells(r, Wd.small.start, Wd.small.lo, Wd.small.hi, 1.5, false, 6, 0, 70);
    if (CAST && CAST.drawGhost) CAST.drawGhost(r, !!xrSession);
    r.setPipeline(P.surf); r.draw(4);
    r.setPipeline(P.back); r.draw(4);
    r.setPipeline(P.bub); r.setVertexBuffer(0, ibBubbles); r.draw(4, nBub);
    if (!noGlow) {
      r.setPipeline(P.gl); r.setVertexBuffer(0, ibGl); r.draw(4, nGl);
      r.setPipeline(P.snow); r.setVertexBuffer(0, ibSnowB); r.draw(4, nSnow);
    }
  }
}
function render() {
  // camera basis (right vector is horizontal)
  const cx = F[CX], cy = F[CY], cz = F[CZ], pitch = F[PIT], yaw = F[YAW];
  const cp = cos(pitch), fy = sin(pitch), rx = cos(yaw), rz = sin(yaw), fx = cp * rz, fz = -cp * rx;
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
  F[FX] = fx; F[FY] = fy; F[FZ] = fz; F[RX] = rx; F[RZ] = rz; F[UX] = ux; F[UY] = uy; F[UZ] = uz;
  if (typeof setAudioListener === 'function') setAudioListener(cx, cy, cz, fx, fy, fz, ux, uy, uz);
  const asp = W / H, sx = 1 / (TANH * asp), sy = 1 / TANH, m = UB;
  cullTX = TANH * asp; cullTY = TANH;
  m[0] = rx * sx; m[4] = 0; m[8] = rz * sx; m[12] = -(rx * cx + rz * cz) * sx;
  m[1] = ux * sy; m[5] = uy * sy; m[9] = uz * sy; m[13] = -(ux * cx + uy * cy + uz * cz) * sy;
  m[2] = 0; m[6] = 0; m[10] = 0; m[14] = NEAR;
  m[3] = fx; m[7] = fy; m[11] = fz; m[15] = -(fx * cx + fy * cy + fz * cz);
  m[32] = cx; m[33] = cy; m[34] = cz; m[35] = F[TIME];
  m[36] = rx; m[37] = 0; m[38] = rz; m[39] = TANH * asp;
  m[40] = ux; m[41] = uy; m[42] = uz; m[43] = TANH;
  m[44] = fx; m[45] = fy; m[46] = fz; m[47] = NEAR;
  const zx = cx - PURPLE[0], zz = cz - PURPLE[1]; let zt = (44 - sqrt(zx * zx + zz * zz)) / 18; zt = zt < 0 ? 0 : zt > 1 ? 1 : zt;
  m[51] = zt * zt * (3 - 2 * zt);
  let ek = (-cy - 8) / 26; ek = ek < 0 ? 0 : ek > 1 ? 1 : ek;
  m[56] = EXPO * (0.6 + 0.4 * ek); m[57] = RAYS; m[58] = det; m[59] = optLow ? 4 : noReadback ? 5 : 2;
  m.set(GRADE, 60);
  if (optLow) m[70] = max(GRADE[10], 1.55);
  m[80] = 0; m[81] = 0; m[82] = 0; m[83] = 0;
  m[84] = 1 / W; m[85] = 1 / H; m[86] = W; m[87] = H;
  m[88] = 0; m[89] = 0; m[90] = 0; m[91] = 0;
  Q.writeBuffer(ubo, 0, UB);
  WT[0] = F[TIME]; Q.writeBuffer(uboW, 0, WT);

  { let cr = floor((cz - OZ) / CELLW) | 0; cr = cr < 0 ? 0 : cr > CELLS - 1 ? CELLS - 1 : cr; let n = 0; rowOrd[n++] = cr; for (let d = 1; d < CELLS; d++) { if (cr - d >= 0) rowOrd[n++] = cr - d; if (cr + d < CELLS) rowOrd[n++] = cr + d; } }
  const e = device.createCommandEncoder();
  let slot = null;
  if (hasTS) { for (let i = 0; i < qRead.length; i++) if (!qRead[i].busy) { slot = qRead[i]; break; } }
  const doWater = noReadback ? !waterBaked : (!optLow || (xrFrameIdx++ & 1) === 0);
  waterBaked = true;
  waterPass[0].timestampWrites = passScene.timestampWrites = undefined;
  if (passRayAdd) passRayAdd.timestampWrites = undefined;
  if (passPost) passPost.timestampWrites = undefined;
  if (slot) {
    const first = doWater ? waterPass[0] : passScene;
    const last = optLow ? (passRayAdd || passScene) : passPost;
    if (first === last) first.timestampWrites = { querySet: qs, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 };
    else { first.timestampWrites = tsBegin; last.timestampWrites = tsEnd; }
  }
  // animated water texture + mips
  let r;
  if (doWater) {
    r = e.beginRenderPass(waterPass[0]); r.setPipeline(pWater); r.setBindGroup(0, bgWater); r.draw(3); r.end();
    for (let i = 1; i < 5; i++) { r = e.beginRenderPass(waterPass[i]); r.setPipeline(pMip16); r.setBindGroup(0, waterBG[i - 1]); r.draw(3); r.end(); }
  }
  // scene
  const outView = optLow ? ctx.getCurrentTexture().createView() : null;
  if (optLow) passScene.colorAttachments[0].view = outView;
  r = e.beginRenderPass(passScene);
  r.setBindGroup(0, bg0);
  drawScene(r, deskPipes, optLow);
  r.end();
  if (!noReadback) {
    // light shafts
    r = e.beginRenderPass(passRays); r.setPipeline(pRays); r.setBindGroup(0, bgRays); r.draw(3); r.end();
    r = e.beginRenderPass(passBlur); r.setPipeline(pRB); r.setBindGroup(0, bgBlur); r.draw(3); r.end();
    if (!optLow) {
      // bloom
      for (let i = 0; i < bloomPass.length; i++) {
        r = e.beginRenderPass(bloomPass[i]); r.setPipeline(i === 0 ? pDown0 : i < NB ? pDown : pUp); r.setBindGroup(0, bloomBG[i]); r.draw(3); r.end();
      }
    }
  }
  // composite + shared Canvas/WebGPU UI
  if (optLow) {
    if (passRayAdd) {
      passRayAdd.colorAttachments[0].view = outView;
      r = e.beginRenderPass(passRayAdd); r.setPipeline(pRayAdd); r.setBindGroup(0, bgRayAdd0); r.draw(3); r.end();
    }
    drawUIPass(e, outView, null, false);
  } else {
    const swapView = ctx.getCurrentTexture().createView();
    passPost.colorAttachments[0].view = swapView;
    r = e.beginRenderPass(passPost); r.setPipeline(pPost); r.setBindGroup(0, bgPost); r.draw(3); r.end();
    drawUIPass(e, swapView, null, false);
  }
  if (slot) { e.resolveQuerySet(qs, 0, 2, qResolve, 0); e.copyBufferToBuffer(qResolve, 0, slot.b, 0, 16); }
  submitList[0] = e.finish();
  Q.submit(submitList);
  if (slot) { slot.busy = true; slot.b.mapAsync(GPUMapMode.READ).then(slot.done); }
}

// CS[j] = distance to the rock (metres, < 0 in water) at the camera + CE[3j..3j+2]: the camera, then Â±0.375 m on
// each axis for the gradient
const CE = new Float64Array([0, 0, 0, .375, 0, 0, -.375, 0, 0, 0, .375, 0, 0, -.375, 0, 0, 0, .375, 0, 0, -.375]), CS = new Float64Array(7);
const cv = (x, y, z) => { const b = CI[(x >> 2) + CN * ((y >> 2) + NY / 4 * (z >> 2))]; return b > 1 ? CG[b * 64 - 128 + (x & 3) + 4 * (y & 3) + 16 * (z & 3)] : b * 254 - 127; };
function sd(j) {
  const x = (F[CX] + CE[j * 3] - OX) / VS - CO, y = (F[CY] + CE[j * 3 + 1] - OY) / VS, z = (F[CZ] + CE[j * 3 + 2] - OZ) / VS - CO;
  const ix = x | 0, iy = y | 0, iz = z | 0, u = x - ix, v = y - iy, a = cv(ix, iy, iz), b = cv(ix, iy + 1, iz), c = cv(ix, iy, iz + 1), d = cv(ix, iy + 1, iz + 1);
  const p = a + (cv(ix + 1, iy, iz) - a) * u, q = b + (cv(ix + 1, iy + 1, iz) - b) * u, r = c + (cv(ix + 1, iy, iz + 1) - c) * u, s = d + (cv(ix + 1, iy + 1, iz + 1) - d) * u;
  const e = p + (q - p) * v; CS[j] = (e + (r + (s - r) * v - e) * (z - iz)) / 127;
}
// Moves the camera by F[MX..MZ] in steps shorter than its radius CR (so it can't pass through thin rock), pushing it
// back out after each step and dropping velocity into the rock, so it slides along.
const CR = 0.5;
function collide() {
  const n = floor(sqrt(F[MX] * F[MX] + F[MY] * F[MY] + F[MZ] * F[MZ]) / 0.4) + 1;
  for (let i = 0; i < n; i++) {
    F[CX] += F[MX] / n; F[CY] += F[MY] / n; F[CZ] += F[MZ] / n;
    for (let k = 0; k < 2; k++) {
      sd(0); const s = CS[0] + CR; if (s <= 0) break;
      for (let j = 1; j < 7; j++) sd(j);
      let gx = CS[1] - CS[2], gy = CS[3] - CS[4], gz = CS[5] - CS[6]; const l = sqrt(gx * gx + gy * gy + gz * gz);
      if (l < 0.075) break; // flat: deep in rock
      gx /= l; gy /= l; gz /= l; const vn = F[VX] * gx + F[VY] * gy + F[VZ] * gz;
      F[CX] -= gx * s; F[CY] -= gy * s; F[CZ] -= gz * s;
      if (vn > 0) { F[VX] -= gx * vn; F[VY] -= gy * vn; F[VZ] -= gz * vn; }
    }
  }
}

function frame(now) {
  if (xrSession) return;
  requestAnimationFrame(frame);
  const dtr = now - F[LAST]; F[LAST] = now;
  let dt = dtr / 1000; if (dt > 0.1) dt = 0.1;
  // Dynamic resolution for 60 fps: every second (0.4 s behind the menu) scale the load by k
  if (optLow) {
    if (dtr > 0 && dtr < 500 && (dynT += dtr, ++dynN, dynT > 900)) {
      const a = dynT / dynN, g = dynGN ? dynG / dynGN : 0, budget = 1000 / xrTargetFps;
      if (g ? g > 14.5 : a > budget * 1.06) det = max(0.45, det * 0.94);
      else if (g ? g < 11.5 : a < budget * 0.85) det = min(0.85, det * 1.04);
      dynN = dynT = dynG = dynGN = 0;
    }
  } else if (dtr < 1e3 && (dynT += dtr) > 0 && (dynN++, dynT > (menu ? 400 : 1000))) {
    const a = dynT / dynN, g = dynGN ? dynG / dynGN : 0; let k = 1;
    // with GPU timing: keep it between 9.8 and 13.6 ms
    if (g) { if (g > 13.6 || g < 9.8) k = 11.7 / g; }
    // without: slow for two periods in a row means fewer pixels, and twice as long before trying to go back up
    else if (a > 17.6) { dynOk = 0; if (++dynBad > 1) { k = 15 / a; dynBad = 0; dynWait = min(dynWait * 2, 60); } }
    // at the display's rate there is no telling if there is room, so try a little more now and then
    else { dynBad = 0; if (a < 12.5) k = 15 / a; else if (++dynOk > dynWait) { k = 1.17; dynOk = 0; } }
    k = k < 0.5 ? 0.5 : k > 1.7 ? 1.7 : k; const top = min(PIXMAX, DW * DH), mid = max(top / 2, PIXMIN), was = pix + det;
    // too slow: pixels down to `mid` first, then draw distance, then the remaining pixels; faster goes back the same way
    if (k < 1 ? pix > mid || det <= DETMIN : pix < mid || det >= 1) {
      const end = k < 1 ? (det > DETMIN ? mid : PIXMIN) : det < 1 ? mid : top;
      pix *= k; if (k < 1 ? pix < end : pix > end) pix = end;
    } else { det *= sqrt(k); det = det < DETMIN ? DETMIN : det > 1 ? 1 : det; }
    if (was !== pix + det) keep('abyssal', [LV, pix < top ? pix | 0 : '', det]); // nothing kept at full resolution
    dynN = dynT = dynG = dynGN = 0; resize();
  }
  F[TIME] += dt;
  if (ADV && ADV.on) ADV.tick(dt);
  else if (STORY && STORY.on) STORY.tick(dt);
  else {
    // mouse & left-half mobile touch look through two cascaded low-pass stages
    const kq = 1 - exp(-dt * 30); lkx += mdx * 0.0022; lky += mdy * 0.0022; mdx = 0; mdy = 0;
    const ax = lkx * kq, ay = lky * kq; lkx -= ax; lky -= ay; l2x += ax; l2y += ay;
    const dyw = l2x * kq, dpt = l2y * kq; l2x -= dyw; l2y -= dpt;
    const yaw = F[YAW] + dyw; let pitch = F[PIT] - dpt; pitch = pitch < -1.55 ? -1.55 : pitch > 1.55 ? 1.55 : pitch;
    const sp = (ks || TOUCH_IN.boost) ? 24 : 7.5, k = 1 - exp(-dt * 4.5);
    const mf = kf - kb - TOUCH_IN.jy, mr = kr - kl + TOUCH_IN.jx, mu = ku - kd;
    const cp = cos(pitch), sy = sin(yaw), cw = cos(yaw);
    const vx = F[VX] + ((sy * cp * mf + cw * mr) * sp - F[VX]) * k;
    const vy = F[VY] + ((sin(pitch) * mf + mu) * sp - F[VY]) * k;
    const vz = F[VZ] + ((-cw * cp * mf + sy * mr) * sp - F[VZ]) * k;
    if (freeView === 1 && !menu) {
      if (!freeP.init) { freeP.x = F[CX]; freeP.y = F[CY]; freeP.z = F[CZ]; freeP.face = atan2(sy, -cw); freeP.init = true; }
      F[CX] = freeP.x; F[CY] = freeP.y; F[CZ] = freeP.z;
      let x = freeP.x + vx * dt, y = freeP.y + vy * dt, z = freeP.z + vz * dt;
      const rad = sqrt(x * x + z * z); if (rad > 148) { x *= 148 / rad; z *= 148 / rad; }
      y = y < -51 ? -51 : y > -3.4 ? -3.4 : y;
      F[YAW] = yaw; F[PIT] = pitch; F[VX] = vx; F[VY] = vy; F[VZ] = vz; F[MX] = x - F[CX]; F[MY] = y - F[CY]; F[MZ] = z - F[CZ];
      collide();
      freeP.x = F[CX]; freeP.y = F[CY]; freeP.z = F[CZ];
      const spd = hypot(vx, vy, vz);
      const tgtFace = spd > 0.7 ? atan2(vx, vz) : atan2(sy, -cw);
      let da = tgtFace - freeP.face; while (da > PI) da -= TAU; while (da < -PI) da += TAU;
      freeP.face += da * min(1, dt * 5.5);
      const lat = (vx * cw + vz * sy) / 10;
      freeP.bank += (clamp(-lat * .35, -.4, .4) - freeP.bank) * min(1, dt * 5);
      freeP.pitch += (clamp(pitch * .55, -.45, .45) - freeP.pitch) * min(1, dt * 5);
      freeP.effort += (clamp(spd / 14, 0, 1) - freeP.effort) * min(1, dt * 5);
      freeP.phase = (freeP.phase + dt * 1.25 * (.72 + clamp(spd / 10, 0, 1.3)) / TAU) % 1000;
      // Place 3rd-person follow camera behind player with rock-SDF raymarch
      const fvx = sy * cp, fvy = sin(pitch), fvz = -cw * cp;
      const wx = freeP.x - fvx * 7.4, wy = min(-2.8, freeP.y + 2.1 - fvy * 2.4), wz = freeP.z - fvz * 7.4;
      let bestT = 0;
      for (let s = 1; s <= 10; s++) {
        const u = s / 10;
        F[CX] = freeP.x + (wx - freeP.x) * u; F[CY] = freeP.y + 0.9 + (wy - (freeP.y + 0.9)) * u; F[CZ] = freeP.z + (wz - freeP.z) * u;
        sd(0); if (CS[0] > -0.65) break;
        bestT = u;
      }
      const camX = freeP.x + (wx - freeP.x) * max(0.22, bestT);
      const camY = min(-2.6, freeP.y + 0.9 + (wy - (freeP.y + 0.9)) * max(0.22, bestT));
      const camZ = freeP.z + (wz - freeP.z) * max(0.22, bestT);
      if (!freeP.camReady) { freeP.cx = camX; freeP.cy = camY; freeP.cz = camZ; freeP.camReady = true; }
      const ck = 1 - exp(-dt * 9);
      freeP.cx += (camX - freeP.cx) * ck; freeP.cy += (camY - freeP.cy) * ck; freeP.cz += (camZ - freeP.cz) * ck;
      F[CX] = freeP.cx; F[CY] = freeP.cy; F[CZ] = freeP.cz;
      if (CAST) {
        CAST.begin();
        CAST.add(0, freeP.x, freeP.y, freeP.z, freeP.face, 1.05, freeP.phase, 0, 1, 1, 1, 0, freeP.pitch, freeP.bank, freeP.effort, 0.37);
        CAST.flush();
      }
    } else {
      let x = F[CX] + vx * dt, y = F[CY] + vy * dt, z = F[CZ] + vz * dt;
      const rad = sqrt(x * x + z * z); if (rad > 150) { x *= 150 / rad; z *= 150 / rad; }
      y = y < -52 ? -52 : y > -2.8 ? -2.8 : y;
      F[YAW] = yaw; F[PIT] = pitch; F[VX] = vx; F[VY] = vy; F[VZ] = vz; F[MX] = x - F[CX]; F[MY] = y - F[CY]; F[MZ] = z - F[CZ];
      collide();
    }
  }
  render();
  if (hud) {
    hN++; if (dtr > hMax) hMax = dtr; if (dtr < hMin) hMin = dtr; if (dtr > hPer * 1.5) { hLate++; hTot++; }
    F[HUDT] += dtr / 1000;
    if (F[HUDT] > 0.5) { info.textContent = `${(hN / F[HUDT]).toFixed(0)} fps  ·  worst frame ${hMax.toFixed(1)} ms  ·  late frames ${hLate} (total ${hTot})  ·  GPU ${F[GPU].toFixed(2)} ms  ·  ${W}x${H} (${W * 100 / DW | 0}%)`; F[HUDT] = 0; hPer = hMin; hN = 0; hMax = 0; hMin = 1e9; hLate = 0; }
  }
}

// ---------------------------------------------------------------- input & mobile vanishing joystick
const TOUCH_IN = { jx: 0, jy: 0, boost: 0, active: false };
window.TOUCH_IN = TOUCH_IN;
let freeView = 0; // 0 = 1st Person, 1 = 3rd Person in Free Swim
const freeP = { x: 0, y: -20, z: 0, cx: 0, cy: -18, cz: 0, face: 0, pitch: 0, bank: 0, phase: 0, effort: 0, init: false, camReady: false };
const bFreeView = $('freeViewBtn'), bFreeMute = $('freeMuteBtn');
const syncFreeHud = () => {
  if (bFreeView) bFreeView.textContent = freeView ? '3rd Person' : '1st Person';
  if (bFreeMute) bFreeMute.textContent = muted ? 'Muted' : 'Sound';
};
const toggleFreeView = () => {
  freeView = freeView ? 0 : 1;
  if (freeView === 1) {
    freeP.x = F[CX]; freeP.y = F[CY]; freeP.z = F[CZ];
    freeP.face = atan2(sin(F[YAW]), -cos(F[YAW]));
    freeP.init = true; freeP.camReady = false;
  } else {
    if (freeP.init) { F[CX] = freeP.x; F[CY] = freeP.y; F[CZ] = freeP.z; }
    freeP.init = false; freeP.camReady = false;
    if (CAST && (!ADV || !ADV.on) && (!STORY || !STORY.on)) { CAST.begin(); CAST.flush(); }
  }
  syncFreeHud();
};
if (bFreeView) bFreeView.onclick = (e) => { e.stopPropagation(); toggleFreeView(); };
if (bFreeMute) bFreeMute.onclick = (e) => { e.stopPropagation(); sound(); mute(); syncFreeHud(); };

const key = (e, v) => {
  switch (e.code) {
    case 'KeyW': kf = v; break; case 'KeyS': kb = v; break; case 'KeyA': kl = v; break; case 'KeyD': kr = v; break;
    case 'KeyE': ku = v; break; case 'KeyQ': kd = v; break; case 'ShiftLeft': case 'ShiftRight': ks = v; break;
    default: if (v && !e.repeat) {
      if (e.code === 'KeyH') { hud = !hud; hTot = 0; hPer = 1e9; info.textContent = ''; }
      else if (e.code === 'KeyM') { mute(); syncFreeHud(); }
      else if (e.code === 'KeyV') toggleFreeView();
      else if (e.code === 'Escape') ui(true);
      else if (e.code >= 'Digit1' && e.code <= 'Digit6') { freeP.init = false; freeP.camReady = false; lookAt(...POSES[e.code.charCodeAt(5) - 49]); }
    }
  }
};
// behind the menu only the stats and mute keys work; the film has its own keys
addEventListener('keydown', (e) => { if (STORY && STORY.on) return; if (ADV && ADV.on) return; if (menu && e.code !== 'KeyH' && e.code !== 'KeyM') return; sound(); key(e, 1); });
addEventListener('keyup', (e) => key(e, 0));

// Block browser pinch-zoom & Safari gestures on mobile everywhere
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

const vJoy = $('vJoy'), vJoyNub = $('vJoyNub');
let lookId = -1, lookX = 0, lookY = 0, joyId = -1, joyX0 = 0, joyY0 = 0;
const hideJoy = () => {
  joyId = -1; TOUCH_IN.jx = 0; TOUCH_IN.jy = 0; TOUCH_IN.boost = 0; TOUCH_IN.active = false;
  if (vJoy) vJoy.classList.remove('on');
  if (vJoyNub) vJoyNub.style.transform = '';
};
const release = () => { kf = kb = kl = kr = ku = kd = ks = 0; lookId = -1; tId = -1; tN = 0; hideJoy(); };
const capture = () => { sound(); const p = canvas.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(() => canvas.requestPointerLock()).catch(() => 0); };
canvas.addEventListener('click', () => { if (!mob && (!STORY || !STORY.on)) capture(); });
addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) { mdx += e.movementX; mdy += e.movementY; } });
addEventListener('blur', release);

// Mobile dual-zone touch: Left half = look around, Right half = on-demand vanishing movement joystick
const visXY = (t) => {
  const r = rot.matches;
  const vw = r ? innerHeight : innerWidth, vh = r ? innerWidth : innerHeight;
  return { x: r ? t.clientY : t.clientX, y: r ? innerWidth - t.clientX : t.clientY, vw, vh };
};
canvas.addEventListener('touchstart', (e) => {
  e.preventDefault(); sound();
  if (menu || (STORY && STORY.on)) return;
  for (const t of e.changedTouches) {
    const p = visXY(t);
    if (p.x < p.vw * 0.5) {
      if (lookId < 0) { lookId = t.identifier; lookX = p.x; lookY = p.y; }
    } else if (joyId < 0) {
      joyId = t.identifier; joyX0 = p.x; joyY0 = p.y;
      TOUCH_IN.jx = 0; TOUCH_IN.jy = 0; TOUCH_IN.boost = 0; TOUCH_IN.active = true;
      if (vJoy) { vJoy.style.left = p.x + 'px'; vJoy.style.top = p.y + 'px'; vJoy.classList.add('on'); }
      if (vJoyNub) vJoyNub.style.transform = 'translate(0px, 0px)';
    }
  }
}, { passive: false });
canvas.addEventListener('touchmove', (e) => {
  e.preventDefault();
  if (menu || (STORY && STORY.on)) return;
  for (const t of e.changedTouches) {
    const p = visXY(t);
    if (t.identifier === lookId) {
      const s = 920 / min(p.vw, p.vh);
      mdx += (p.x - lookX) * s; mdy += (p.y - lookY) * s;
      lookX = p.x; lookY = p.y;
    } else if (t.identifier === joyId) {
      const R = 48;
      let dx = (p.x - joyX0) / R, dy = (p.y - joyY0) / R;
      const len = hypot(dx, dy);
      const cl = len > 1 ? 1 : len;
      if (len > 1) { dx /= len; dy /= len; }
      TOUCH_IN.jx = dx; TOUCH_IN.jy = dy; TOUCH_IN.boost = len > 0.92 ? 1 : 0; TOUCH_IN.active = true;
      if (vJoyNub) vJoyNub.style.transform = `translate(${dx * cl * 34}px, ${dy * cl * 34}px)`;
    }
  }
}, { passive: false });
const endTouch = (e) => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === lookId) lookId = -1;
    if (t.identifier === joyId) hideJoy();
  }
};
canvas.addEventListener('touchend', endTouch, { passive: false });
canvas.addEventListener('touchcancel', endTouch, { passive: false });

// ---------------------------------------------------------------- menu
// The scene keeps rendering (blurred by CSS) behind the menu. Esc, losing the mouse or the corner button open it.
let menu = true;
const bDive = $('d');
const ui = (m) => {
  if (dead) return;
  menu = m; body.className = m ? 'm' : document.pointerLockElement ? 'g p' : 'g';
  if (m && mob) {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => 0);
    screen.orientation?.unlock?.();
  }
  if (m) {
    release();
    if (freeView === 1 && CAST && (!ADV || !ADV.on) && (!STORY || !STORY.on)) { CAST.begin(); CAST.flush(); freeP.init = false; freeP.camReady = false; }
    setTimeout(() => menu && ($('playStory') || bDive).focus(), 100);
  } else {
    document.activeElement.blur();
    syncFreeHud();
  }
};
const go = () => {
  sound(); ui(false); bDive.textContent = 'Resume Swim';
  // phones: go fullscreen and ask for landscape; where that is refused the CSS rotation still applies
  if (mob) document.documentElement.requestFullscreen?.()?.then(() => screen.orientation.lock('landscape')).catch(() => 0);
  if (!mob) capture();
};
bDive.onclick = go; $('o').onclick = () => ui(true);
const optBtn = $('optToggle'), optBox = $('xrOpts');
if (optBtn && optBox) optBtn.onclick = () => { const open = optBox.hidden; optBox.hidden = !open; optBtn.setAttribute('aria-expanded', open ? 'true' : 'false'); optBtn.textContent = open ? 'Hide Options' : 'Options'; };
// detail buttons: the current level is lit, the others reload the page with theirs
$('q').querySelectorAll('button').forEach((b, i) => { if (i === 2 - LV) b.className = 'on'; else b.onclick = () => { keep('abyssal', 2 - i); location.reload(); }; });
document.addEventListener('pointerlockchange', () => { if (ADV && ADV.on) return; ui(!document.pointerLockElement); });

// draw the first frame and wait for the GPU to finish it (pipelines get compiled on first use) before the reveal
lookAt(...POSES[0]);
await say('Letting the light in…', 1, 400);
render(); await Q.onSubmittedWorkDone();
setTimeout(keep, 15e3, 'abyssalLoad', ''); // the load counts as survived after 15 s of frames
ui(true);
let xrFovMode = 0, xrSnapMode = 1, xrYaw = 0, xrSnapHold = 0;
try { xrFovMode = +(localStorage.abyssalFov || 0); xrTargetFps = +(localStorage.abyssalFps || 72) === 90 ? 90 : 72; if ('abyssalSnap' in localStorage) xrSnapMode = +localStorage.abyssalSnap || 0; } catch { }
const fovLabel = () => ['OFF', 'MED', 'MAX'][xrFovMode] || 'OFF';
const fovVal = () => [0, 0.5, 1][xrFovMode] || 0;
const snapLabel = () => ['OFF', '30°', '45°'][xrSnapMode] || 'OFF';
const snapDeg = () => [0, 30, 45][xrSnapMode] || 0;
$('noReadBtn').textContent = 'No-Readback: ' + (noReadback ? 'ON' : 'OFF');
$('glowBtn').textContent = 'Glow Particles: ' + (noGlow ? 'OFF' : 'ON');
$('glowBtn').onclick = () => {
  noGlow = !noGlow;
  keep('abyssalNoGlow', noGlow ? '1' : '');
  $('glowBtn').textContent = 'Glow Particles: ' + (noGlow ? 'OFF' : 'ON');
};
if (navigator.xr && typeof XRGPUBinding !== 'undefined') {
  navigator.xr.isSessionSupported('immersive-vr').then((ok) => {
    if (ok) {
      $('vrBtn').hidden = false;
      $('snapBtn').hidden = false;
      $('snapBtn').textContent = 'Snap Turn: ' + snapLabel();
      $('fovBtn').hidden = false;
      $('fovBtn').textContent = 'Foveation: ' + fovLabel();
      $('fpsBtn').hidden = false;
      $('fpsBtn').textContent = 'Target FPS: ' + xrTargetFps;
    }
  }).catch(() => { });
}
$('noReadBtn').onclick = () => {
  keep('abyssalNoReadback', noReadback ? '' : '1');
  location.reload();
};
$('snapBtn').onclick = () => {
  xrSnapMode = (xrSnapMode + 1) % 3;
  keep('abyssalSnap', xrSnapMode === 1 ? '' : String(xrSnapMode));
  $('snapBtn').textContent = 'Snap Turn: ' + snapLabel();
};
$('fovBtn').onclick = () => {
  xrFovMode = (xrFovMode + 1) % 3;
  keep('abyssalFov', xrFovMode ? String(xrFovMode) : '');
  $('fovBtn').textContent = 'Foveation: ' + fovLabel();
};
$('fpsBtn').onclick = () => {
  xrTargetFps = xrTargetFps === 72 ? 90 : 72;
  keep('abyssalFps', xrTargetFps === 90 ? '90' : '');
  $('fpsBtn').textContent = 'Target FPS: ' + xrTargetFps;
};
const xrSelects = new Set(), rayBGCache = new WeakMap();
let xrScale = 1.0, xrDynT = 0, xrDynN = 0, XW = 0, XH = 0, xrPipes = null, xrPassScene = null, xrPassRayAdd = null, xrDepthFmt = DEPTH, xrColorFmt = FMT, xrHasDepth = false, xrDepthSample = false, xrLastDepth = false, xrLastDfmt = '';
function initXRPipes(cfmt, dfmt) {
  if (pRayAddXRFmt !== cfmt) {
    pRayAddXRFmt = cfmt;
    pRayAddXR = cfmt === FMT ? pRayAdd : device.createRenderPipeline({ layout: plRayAdd, vertex: { module: mRayAdd, entryPoint: 'vs' }, fragment: { module: mRayAdd, entryPoint: 'fs', targets: [{ format: cfmt, blend: ADD }] } });
  }
  if (pUIXRCFmt !== cfmt || pUIXRDFmt !== dfmt) {
    pUIXRCFmt = cfmt; pUIXRDFmt = dfmt;
    pUIXR3D = device.createRenderPipeline({
      layout: plUI,
      vertex: { module: mUI, entryPoint: 'vs' },
      fragment: { module: mUI, entryPoint: 'fs', targets: [{ format: cfmt, blend: UI_BLEND }] },
      primitive: { topology: 'triangle-list' },
      depthStencil: { format: dfmt, depthWriteEnabled: false, depthCompare: 'always' },
    });
  }
  if (xrPipes && xrColorFmt === cfmt && xrDepthFmt === dfmt) return;
  xrColorFmt = cfmt; xrDepthFmt = dfmt;
  if (optLow && dfmt === DEPTH && cfmt === FMT) { xrPipes = deskPipes; return; }
  const xp = (m, vsE, fsE, buffers, o = {}) => scenePipe(m, vsE, fsE, buffers, { ...o, fmt: cfmt, dfmt, aa: 1 });
  xrPipes = {
    terrain: xp(mSolid, 'vs', 'fs', [vbSolid, ibSolid], { cull: 'back' }),
    solidCull: xp(mSolid, 'vs', 'fs', [vbSolid, ibSolid], { cull: 'back' }),
    solid: xp(mSolid, 'vs', 'fs', [vbSolid, ibSolid]),
    leaf5: xp(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 5, FAR: 22 } }),
    leafF: xp(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 3, NEAR_FADE: 20, FAR: 92 } }),
    leafS: xp(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 3, FAR: 36 } }),
    fish: xp(mAnim, 'vsFish', 'fsFish', [vbSolid, ibAnim]),
    manta: xp(mAnim, 'vsManta', 'fsManta', [vbSolid, ibAnim]),
    orca: xp(mAnim, 'vsOrca', 'fsOrca', [vbSolid, ibAnim]),
    hammerhead: xp(mAnim, 'vsHammerhead', 'fsHammerhead', [vbSolid, ibAnim]),
    axolotl: xp(mAnim, 'vsAxolotl', 'fsAxolotl', [vbSolid, ibAnim]),
    surf: xp(mSurf, 'vs', 'fs', [], { strip: true }),
    back: xp(mSurf, 'vsB', 'fsB', [], { strip: true }),
    bub: xp(mSpr, 'vsBub', 'fsBub', [ibBub], { strip: true, blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } } }),
    gl: xp(mLeaf, 'vsGl', 'fsGl', [ibBub], { strip: true, blend: ADD, constants: { ROWS: 7 } }),
    snow: xp(mSpr, 'vsSnow', 'fsSnow', [ibSnow], { strip: true, blend: ADD })
  };
}
if (navigator.xr && typeof XRGPUBinding !== 'undefined') initXRPipes(FMT, 'depth24plus');
function resizeXR(cw, ch, vw, vh, useXRDepth, dfmt) {
  if (cw === W && ch === H && vw === XW && vh === XH && useXRDepth === xrLastDepth && dfmt === xrLastDfmt) return;
  W = cw; H = ch; XW = vw; XH = vh; xrLastDepth = useXRDepth; xrLastDfmt = dfmt;
  for (const t of targets) t.destroy();
  targets = [];
  let vDp = null;
  if (!useXRDepth) {
    const tDp = tex(cw, ch, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
    targets.push(tDp);
    vDp = tDp.createView();
  }
  const hasStencil = !!(useXRDepth && dfmt.includes('stencil'));
  xrPassScene = {
    colorAttachments: [{ view: null, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }],
    depthStencilAttachment: {
      view: vDp, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: noReadback ? 'discard' : 'store',
      ...(hasStencil ? { stencilClearValue: 0, stencilLoadOp: 'clear', stencilStoreOp: 'discard' } : {})
    }
  };
  if (!noReadback && (!useXRDepth || xrDepthSample)) {
    const rw = max(2, vw >> 2), rh = max(2, vh >> 2);
    const tRay = tex(rw, rh, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
    const tRay2 = tex(rw, rh, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
    targets.push(tRay, tRay2);
    const vRay = tRay.createView(), vRay2 = tRay2.createView();
    passRays = { colorAttachments: [colorAtt(vRay, true)] };
    passBlur = { colorAttachments: [colorAtt(vRay2, true)] };
    bgBlur = device.createBindGroup({ layout: pRB.getBindGroupLayout(0), entries: [{ binding: 0, resource: vRay }] });
    if (vDp) {
      bgRays = device.createBindGroup({
        layout: pRaysXR.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubo } }, { binding: 1, resource: sRep }, { binding: 2, resource: sCmp },
        { binding: 3, resource: tShadow.createView() }, { binding: 4, resource: tWater.createView() }, { binding: 5, resource: vDp }, { binding: 6, resource: tVol.createView() }, { binding: 7, resource: sClamp }]
      });
      bgRays1 = device.createBindGroup({
        layout: pRaysXR.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubo1 } }, { binding: 1, resource: sRep }, { binding: 2, resource: sCmp },
        { binding: 3, resource: tShadow.createView() }, { binding: 4, resource: tWater.createView() }, { binding: 5, resource: vDp }, { binding: 6, resource: tVol.createView() }, { binding: 7, resource: sClamp }]
      });
    }
    xrPassRayAdd = { colorAttachments: [{ view: null, loadOp: 'load', storeOp: 'store' }] };
    bgRayAdd0 = device.createBindGroup({ layout: pRayAdd.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubo } }, { binding: 1, resource: sClamp }, { binding: 2, resource: vRay2 }] });
    bgRayAdd1 = device.createBindGroup({ layout: pRayAdd.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ubo1 } }, { binding: 1, resource: sClamp }, { binding: 2, resource: vRay2 }] });
  } else {
    xrPassRayAdd = null;
  }
}
const startXR = async () => {
  if (xrSession || !navigator.xr || typeof XRGPUBinding === 'undefined') return;
  try {
    xrSession = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['webgpu'], optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking', 'high-fixed-foveation-level'] });
    if (xrSession.updateTargetFrameRate) {
      const rates = xrSession.supportedFrameRates ? Array.from(xrSession.supportedFrameRates) : null;
      const targetRate = !rates || rates.includes(xrTargetFps) ? xrTargetFps : (rates.includes(72) ? 72 : rates[0]);
      if (targetRate) xrSession.updateTargetFrameRate(targetRate).catch(() => { });
    }
    xrGpuBinding = new XRGPUBinding(xrSession, device);
    const xrPrefFmt = xrGpuBinding.getPreferredColorFormat ? xrGpuBinding.getPreferredColorFormat() : FMT;
    xrProjLayer = null;
    if (!noReadback) {
      try { xrProjLayer = xrGpuBinding.createProjectionLayer({ colorFormat: xrPrefFmt, depthStencilFormat: 'depth32float', textureUsage: TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING, scaleFactor: 0.75 }); } catch { }
    }
    if (!xrProjLayer) {
      try { xrProjLayer = xrGpuBinding.createProjectionLayer({ colorFormat: xrPrefFmt, depthStencilFormat: 'depth24plus', scaleFactor: 0.75 }); } catch { }
    }
    if (!xrProjLayer) {
      try { xrProjLayer = xrGpuBinding.createProjectionLayer({ colorFormat: xrPrefFmt, scaleFactor: 0.75 }); } catch { }
    }
    if (!xrProjLayer) {
      try { xrProjLayer = xrGpuBinding.createProjectionLayer({ colorFormat: xrPrefFmt, depthStencilFormat: 'depth24plus' }); } catch { }
    }
    if (!xrProjLayer) {
      try { xrProjLayer = xrGpuBinding.createProjectionLayer({ colorFormat: xrPrefFmt }); } catch { }
    }
    if (!xrProjLayer) {
      xrProjLayer = xrGpuBinding.createProjectionLayer({ colorFormat: FMT });
    }
    try { if ('fixedFoveation' in xrProjLayer) xrProjLayer.fixedFoveation = fovVal(); } catch { }
    xrSession.updateRenderState({ layers: [xrProjLayer] });
    xrRefSpace = await xrSession.requestReferenceSpace('local-floor').catch(() => xrSession.requestReferenceSpace('local'));
    window.__xrActive = true;
    xrSelects.clear();
    xrScale = 1.0; det = min(det, 0.65); xrDynT = 0; xrDynN = 0; xrFrameIdx = 0; W = 0; XW = 0; xrHasDepth = false; xrDepthSample = false; xrLastDfmt = ''; xrYaw = 0; xrSnapHold = 0;
    xrSession.addEventListener('selectstart', (ev) => { xrSelects.add(ev.inputSource); if (ADV && ADV.on) ADV.interact?.(); });
    xrSession.addEventListener('selectend', (ev) => xrSelects.delete(ev.inputSource));
    xrSession.addEventListener('inputsourceschange', (ev) => { for (const s of ev.removed) xrSelects.delete(s); });
    if (ADV && ADV.on) ADV.resumeXR?.();
    body.className = ADV && ADV.on ? 'q' : 'g'; menu = false;
    xrSession.addEventListener('end', () => {
      window.__xrActive = false;
      xrSession = xrGpuBinding = xrProjLayer = xrRefSpace = null;
      xrSelects.clear();
      W = 0; XW = 0; resize();
      if (passPost) passPost.colorAttachments[0].loadOp = 'clear';
      body.className = ADV && ADV.on ? 'q' : 'g';
      requestAnimationFrame((t) => { F[LAST] = t; requestAnimationFrame(frame); });
    }, { once: true });
    xrSession.requestAnimationFrame(xrFrame);
  } catch (err) {
    window.__xrActive = false;
    console.error('WebXR WebGPU failed:', err);
    if (xrSession) { xrSession.end().catch(() => { }); xrSession = null; }
  }
};
const xrHands = { left: null, right: null }, xrFunnel = new Float32Array(4);
let xrFeedCd = 0;
function pulseXR(val = 0.5, ms = 60) {
  if (!xrSession) return;
  for (const s of xrSession.inputSources) s.gamepad?.hapticActuators?.[0]?.pulse?.(val, ms).catch?.(() => 0);
}
window.__xrHands = xrHands; window.__xrFunnel = xrFunnel; window.__pulseXR = pulseXR;
$('vrBtn').onclick = startXR;
window.__startXR = startXR;
const _xrHm = new Float32Array(16), _xrVm = new Float32Array(16), _xrMm = new Float32Array(16), _xrPose = { transform: { matrix: _xrHm }, views: null };
function rotYMat(m, a, out) {
  if (abs(a) < 1e-6) return m;
  const c = cos(a), s = sin(a);
  for (let i = 0; i < 16; i += 4) {
    out[i] = m[i] * c + m[i + 2] * s;
    out[i + 1] = m[i + 1];
    out[i + 2] = -m[i] * s + m[i + 2] * c;
    out[i + 3] = m[i + 3];
  }
  return out;
}
function renderXR(pose) {
  WT[0] = F[TIME]; Q.writeBuffer(uboW, 0, WT);
  const views = pose.views, doWater = noReadback ? (xrFrameIdx++ === 0) : ((xrFrameIdx++ & 1) === 0);
  const sub0 = xrGpuBinding.getViewSubImage(xrProjLayer, views[0]);
  const isArr = sub0.colorTexture.depthOrArrayLayers > 1;
  const cw = isArr ? sub0.viewport.width : sub0.colorTexture.width;
  const ch = isArr ? sub0.viewport.height : sub0.colorTexture.height;
  xrHasDepth = !!sub0.depthStencilTexture;
  xrDepthSample = !noReadback && xrHasDepth && !!(sub0.depthStencilTexture.usage & TU.TEXTURE_BINDING);
  const cfmt = sub0.colorTexture.format;
  const dfmt = xrHasDepth ? sub0.depthStencilTexture.format : DEPTH;
  initXRPipes(cfmt, dfmt);
  resizeXR(cw, ch, sub0.viewport.width, sub0.viewport.height, xrHasDepth, dfmt);
  const e = device.createCommandEncoder();
  if (ADV && ADV.on) paintUI(e);
  let r;
  if (doWater) {
    r = e.beginRenderPass(waterPass[0]); r.setPipeline(pWater); r.setBindGroup(0, bgWater); r.draw(3); r.end();
    for (let i = 1; i < 5; i++) { r = e.beginRenderPass(waterPass[i]); r.setPipeline(pMip16); r.setBindGroup(0, waterBG[i - 1]); r.draw(3); r.end(); }
  }
  for (let vi = 0; vi < views.length; vi++) {
    const view = views[vi];
    const sub = vi === 0 ? sub0 : xrGpuBinding.getViewSubImage(xrProjLayer, view);
    const vp = sub.viewport;
    const vm = rotYMat(view.transform.matrix, xrYaw, _xrVm), pm = view.projectionMatrix;
    const rx = vm[0], ry = vm[1], rz = vm[2];
    const ux = vm[4], uy = vm[5], uz = vm[6];
    const fx = -vm[8], fy = -vm[9], fz = -vm[10];
    const cx = F[CX] + vm[12], cy = F[CY] + vm[13], cz = F[CZ] + vm[14];
    F[FX] = fx; F[FY] = fy; F[FZ] = fz; F[RX] = rx; F[RZ] = rz; F[UX] = ux; F[UY] = uy; F[UZ] = uz;
    const sx = pm[0], sy = pm[5], ox = pm[8], oy = pm[9], m = UB;
    cullTX = (1 + abs(ox)) / sx; cullTY = (1 + abs(oy)) / sy;
    m[0] = rx * sx - fx * ox; m[4] = ry * sx - fy * ox; m[8] = rz * sx - fz * ox;
    m[12] = -((rx * cx + ry * cy + rz * cz) * sx - (fx * cx + fy * cy + fz * cz) * ox);
    m[1] = ux * sy - fx * oy; m[5] = uy * sy - fy * oy; m[9] = uz * sy - fz * oy;
    m[13] = -((ux * cx + uy * cy + uz * cz) * sy - (fx * cx + fy * cy + fz * cz) * oy);
    m[2] = 0; m[6] = 0; m[10] = 0; m[14] = NEAR;
    m[3] = fx; m[7] = fy; m[11] = fz; m[15] = -(fx * cx + fy * cy + fz * cz);
    m[32] = cx; m[33] = cy; m[34] = cz; m[35] = F[TIME];
    m[36] = rx; m[37] = ry; m[38] = rz; m[39] = 1 / sx;
    m[40] = ux; m[41] = uy; m[42] = uz; m[43] = 1 / sy;
    m[44] = fx; m[45] = fy; m[46] = fz; m[47] = NEAR;
    const zx = cx - PURPLE[0], zz = cz - PURPLE[1]; let zt = (44 - sqrt(zx * zx + zz * zz)) / 18; zt = zt < 0 ? 0 : zt > 1 ? 1 : zt;
    m[51] = zt * zt * (3 - 2 * zt);
    let ek = (-cy - 8) / 26; ek = ek < 0 ? 0 : ek > 1 ? 1 : ek;
    m[56] = EXPO * (0.6 + 0.4 * ek); m[57] = RAYS; m[58] = det; m[59] = 4;
    m.set(GRADE, 60);
    m[70] = max(GRADE[10], 1.55);
    m[80] = vp.x; m[81] = vp.y; m[82] = ox; m[83] = oy;
    m[84] = 1 / vp.width; m[85] = 1 / vp.height; m[86] = vp.width; m[87] = vp.height;
    m.set(xrFunnel, 88);
    Q.writeBuffer(vi === 0 ? ubo : ubo1, 0, UB);
    { let cr = floor((cz - OZ) / CELLW) | 0; cr = cr < 0 ? 0 : cr > CELLS - 1 ? CELLS - 1 : cr; let n = 0; rowOrd[n++] = cr; for (let d = 1; d < CELLS; d++) { if (cr - d >= 0) rowOrd[n++] = cr - d; if (cr + d < CELLS) rowOrd[n++] = cr + d; } }
    const viewDesc = sub.getViewDescriptor ? sub.getViewDescriptor() : (isArr ? { dimension: '2d', baseArrayLayer: sub.imageIndex ?? vi, arrayLayerCount: 1 } : undefined);
    const outView = sub.colorTexture.createView(viewDesc);
    xrPassScene.colorAttachments[0].view = outView;
    xrPassScene.colorAttachments[0].loadOp = vi === 0 || isArr || sub.colorTexture !== sub0.colorTexture ? 'clear' : 'load';
    let dpView = xrPassScene.depthStencilAttachment.view, dpSampleView = dpView;
    if (xrHasDepth) {
      const dIsArr = sub.depthStencilTexture.depthOrArrayLayers > 1;
      const dDesc = sub.getViewDescriptor ? sub.getViewDescriptor() : (dIsArr ? { dimension: '2d', baseArrayLayer: sub.imageIndex ?? vi, arrayLayerCount: 1 } : undefined);
      dpView = sub.depthStencilTexture.createView(dDesc);
      dpSampleView = dfmt.includes('stencil') ? sub.depthStencilTexture.createView({ ...(dDesc || {}), aspect: 'depth-only' }) : dpView;
      xrPassScene.depthStencilAttachment.view = dpView;
    }
    const dpLoad = vi === 0 || isArr || !xrHasDepth || sub.depthStencilTexture !== sub0.depthStencilTexture ? 'clear' : 'load';
    xrPassScene.depthStencilAttachment.depthLoadOp = dpLoad;
    if (xrPassScene.depthStencilAttachment.stencilLoadOp !== undefined) xrPassScene.depthStencilAttachment.stencilLoadOp = dpLoad;
    r = e.beginRenderPass(xrPassScene);
    r.setViewport(vp.x, vp.y, vp.width, vp.height, 0, 1);
    r.setScissorRect(vp.x, vp.y, vp.width, vp.height);
    r.setBindGroup(0, vi === 0 ? bg0 : bg0_1);
    drawScene(r, xrPipes, true);
    const hm = pose.transform.matrix;
    const ex = vm[12] - hm[12], ey = vm[13] - hm[13], ez = vm[14] - hm[14];
    const ipdX = ex * hm[0] + ey * hm[1] + ez * hm[2];
    drawUIXR(r, vp, vi, pm, ipdX);
    r.end();
    if (xrPassRayAdd) {
      let rayBG = vi === 0 ? bgRays : bgRays1;
      if (xrDepthSample) {
        let pair = rayBGCache.get(sub.depthStencilTexture);
        if (!pair) { pair = {}; rayBGCache.set(sub.depthStencilTexture, pair); }
        const key = (sub.imageIndex ?? vi) * 2 + vi;
        rayBG = pair[key];
        if (!rayBG) {
          rayBG = device.createBindGroup({
            layout: pRaysXR.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: vi === 0 ? ubo : ubo1 } }, { binding: 1, resource: sRep }, { binding: 2, resource: sCmp },
            { binding: 3, resource: tShadow.createView() }, { binding: 4, resource: tWater.createView() }, { binding: 5, resource: dpSampleView }, { binding: 6, resource: tVol.createView() }, { binding: 7, resource: sClamp }]
          });
          pair[key] = rayBG;
        }
      }
      r = e.beginRenderPass(passRays); r.setPipeline(pRaysXR); r.setBindGroup(0, rayBG); r.draw(3); r.end();
      r = e.beginRenderPass(passBlur); r.setPipeline(pRB); r.setBindGroup(0, bgBlur); r.draw(3); r.end();
      xrPassRayAdd.colorAttachments[0].view = outView;
      r = e.beginRenderPass(xrPassRayAdd);
      r.setViewport(vp.x, vp.y, vp.width, vp.height, 0, 1);
      r.setScissorRect(vp.x, vp.y, vp.width, vp.height);
      r.setPipeline(pRayAddXR); r.setBindGroup(0, vi === 0 ? bgRayAdd0 : bgRayAdd1); r.draw(3); r.end();
    }
  }
  submitList[0] = e.finish();
  Q.submit(submitList);
}
function xrFrame(now, xf) {
  if (!xrSession) return;
  xrSession.requestAnimationFrame(xrFrame);
  const dtr = now - F[LAST]; F[LAST] = now;
  let dt = dtr / 1000; if (dt > 0.1) dt = 0.1;
  // Gentle draw-distance adaptation so LOD transitions stay smooth
  if (dtr > 0 && dtr < 500 && (xrDynT += dtr, ++xrDynN, xrDynT > 900)) {
    const a = xrDynT / xrDynN, budget = 1000 / xrTargetFps;
    if (a > budget * 1.06) det = max(0.45, det * 0.94);
    else if (a < budget * 0.85) det = min(0.85, det * 1.04);
    xrDynT = 0; xrDynN = 0;
  }
  F[TIME] += dt;
  const pose = xf.getViewerPose(xrRefSpace);
  if (pose) {
    // Swim in looking direction via trigger / hand pinch (2 triggers or grip = fast boost)
    let trig = 0, boost = xrSelects.size > 1, strafe = 0, snapAx = 0, hasSnapStick = false;
    const sDeg = snapDeg();
    let hasRightCtrl = false;
    for (const s of xrSession.inputSources) if (s.handedness === 'right') { hasRightCtrl = true; break; }
    if (xrSelects.size > 0) trig = 1;
    for (const src of xrSession.inputSources) {
      const gp = src.gamepad;
      if (!gp) continue;
      const b0 = gp.buttons[0], b1 = gp.buttons[1];
      if (b0 && (b0.pressed || b0.value > 0.08)) trig = max(trig, b0.value || 1);
      if (b1 && b1.pressed) boost = true;
      if (gp.axes && gp.axes.length >= 4) {
        if (abs(gp.axes[3]) > 0.15) trig = max(-1, min(1, trig - gp.axes[3]));
        if (sDeg > 0 && (src.handedness === 'right' || !hasRightCtrl)) {
          hasSnapStick = true;
          if (abs(gp.axes[2]) > abs(snapAx)) snapAx = gp.axes[2];
        } else if (abs(gp.axes[2]) > 0.15) {
          strafe += gp.axes[2];
        }
      }
    }
    if (!hasSnapStick || abs(snapAx) < 0.35) xrSnapHold = 0;
    else if (abs(snapAx) > 0.65 && !xrSnapHold) {
      xrSnapHold = snapAx > 0 ? 1 : -1;
      const hx = pose.transform.matrix[12], hz = pose.transform.matrix[14];
      const c0 = cos(xrYaw), s0 = sin(xrYaw), ox0 = hx * c0 + hz * s0, oz0 = -hx * s0 + hz * c0;
      xrYaw -= xrSnapHold * sDeg * PI / 180;
      const c1 = cos(xrYaw), s1 = sin(xrYaw), ox1 = hx * c1 + hz * s1, oz1 = -hx * s1 + hz * c1;
      F[CX] += ox0 - ox1; F[CZ] += oz0 - oz1;
    }
    const hm = rotYMat(pose.transform.matrix, xrYaw, _xrHm);
    _xrPose.transform.matrix = hm; _xrPose.views = pose.views;
    const fx = -hm[8], fy = -hm[9], fz = -hm[10], rx = hm[0], rz = hm[2];
    if (typeof setAudioListener === 'function') setAudioListener(F[CX] + hm[12], F[CY] + hm[13], F[CZ] + hm[14], fx, fy, fz, hm[4], hm[5], hm[6]);
    const sp = boost ? 26 : 7, k = 1 - exp(-dt * 4.5);
    const vx = F[VX] + ((fx * trig + rx * strafe) * sp - F[VX]) * k;
    const vy = F[VY] + ((fy * trig) * sp - F[VY]) * k;
    const vz = F[VZ] + ((fz * trig + rz * strafe) * sp - F[VZ]) * k;
    let x = F[CX] + vx * dt, y = F[CY] + vy * dt, z = F[CZ] + vz * dt;
    const rad = sqrt(x * x + z * z); if (rad > 150) { x *= 150 / rad; z *= 150 / rad; }
    const maxXrY = -3.8 - max(0, hm[13]);
    y = y < -52 ? -52 : y > maxXrY ? maxXrY : y;
    F[VX] = vx; F[VY] = vy; F[VZ] = vz; F[MX] = x - F[CX]; F[MY] = y - F[CY]; F[MZ] = z - F[CZ];
    collide();
    xrHands.left = xrHands.right = null; xrFunnel.fill(0); xrFeedCd = max(0, xrFeedCd - dt);
    const isMantaXR = !ADV || !ADV.on || ADV.player.kind === 0;
    if (isMantaXR) {
      for (const src of xrSession.inputSources) {
        if (src.handedness !== 'left' && src.handedness !== 'right') continue;
        const spc = src.gripSpace || src.targetRaySpace;
        if (!spc) continue;
        let hp = null; try { hp = xf.getPose(spc, xrRefSpace); } catch { }
        if (!hp) continue;
        const mm = rotYMat(hp.transform.matrix, xrYaw, _xrMm);
        const hfx = -mm[8], hfy = -mm[9], hfz = -mm[10], hux = mm[4], huy = mm[5], huz = mm[6];
        const hyaw = atan2(hfx, hfz), hpitch = asin(max(-1, min(1, hfy)));
        const ch = cos(hpitch), sh = sin(hpitch), cy2 = cos(hyaw), sy2 = sin(hyaw);
        const hbank = atan2(-(hux * cy2 - huz * sy2), hux * (-sy2 * sh) + huy * ch + huz * (-cy2 * sh));
        const gp = src.gamepad, actv = max(gp?.buttons?.[0]?.value || 0, gp?.buttons?.[1]?.value || 0, xrSelects.has(src) ? 1 : 0);
        xrHands[src.handedness] = { x: F[CX] + mm[12], y: F[CY] + mm[13], z: F[CZ] + mm[14], yaw: hyaw, pitch: hpitch, bank: hbank, fx: hfx, fy: hfy, fz: hfz, act: actv };
      }
      const L = xrHands.left, R = xrHands.right;
      if (L && R) {
        const mx = (L.x + R.x) * .5 + (L.fx + R.fx) * .12, my = (L.y + R.y) * .5 + (L.fy + R.fy) * .12, mz = (L.z + R.z) * .5 + (L.fz + R.fz) * .12;
        const hd = hypot(L.x - R.x, L.y - R.y, L.z - R.z);
        xrFunnel[0] = mx; xrFunnel[1] = my; xrFunnel[2] = mz;
        xrFunnel[3] = max(0, min(1, (1.15 - hd) / .7 + (L.act + R.act) * .25));
      } else {
        const H = L || R;
        if (H && H.act > .15) { xrFunnel[0] = H.x + H.fx * .22; xrFunnel[1] = H.y + H.fy * .22; xrFunnel[2] = H.z + H.fz * .22; xrFunnel[3] = .65 * H.act; }
      }
      if (xrFunnel[3] > .25 && xrFeedCd <= 0 && Wd.schools) {
        for (const s of Wd.schools) {
          if (hypot(xrFunnel[0] - s[0], xrFunnel[1] - s[1], xrFunnel[2] - s[2]) < s[3] + 7) {
            xrFeedCd = .42;
            pulseXR(.25 * xrFunnel[3], 45);
            if (ADV && ADV.on && ADV.onFeed) ADV.onFeed(xrFunnel);
            break;
          }
        }
      }
    }
    if (ADV && ADV.on) ADV.tickXR(dt, _xrPose);
    else if ((!STORY || !STORY.on) && CAST && (xrHands.left || xrHands.right)) {
      CAST.begin();
      const fg = xrFunnel[3] * .6;
      if (xrHands.left) { const h = xrHands.left; CAST.add(6, h.x, h.y, h.z, h.yaw, 1, 0, 1, 1, 1, 1, fg, h.pitch, h.bank); }
      if (xrHands.right) { const h = xrHands.right; CAST.add(7, h.x, h.y, h.z, h.yaw, 1, .3, 1, 1, 1, 1, fg, h.pitch, h.bank); }
      CAST.flush();
    }
    renderXR(_xrPose);
  }
}

requestAnimationFrame((t) => { F[LAST] = t; requestAnimationFrame(frame); });
