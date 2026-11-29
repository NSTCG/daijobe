// ============================================================================
// WGSL sources
// ============================================================================

const W_NOISE = /*wgsl*/`
fn ss(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
fn h31(p: vec3f) -> f32 { var q = fract(p * vec3f(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn h33(p: vec3f) -> vec3f { var q = fract(p * vec3f(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yxx) * q.zyx); }
fn vn(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3f(1., 0., 0.)), u.x), mix(h31(i + vec3f(0., 1., 0.)), h31(i + vec3f(1., 1., 0.)), u.x), u.y),
             mix(mix(h31(i + vec3f(0., 0., 1.)), h31(i + vec3f(1., 0., 1.)), u.x), mix(h31(i + vec3f(0., 1., 1.)), h31(i + vec3f(1., 1., 1.)), u.x), u.y), u.z);
}
fn fbm(p: vec3f, n: i32) -> f32 {
  var a = .5; var s = 0.; var q = p;
  for (var i = 0; i < n; i++) { s += a * vn(q); q = q * 2.03 + vec3f(17.1, 31.7, 5.3); a *= .5; }
  return s / (1. - 2. * a);
}
fn wor(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); var d = 9.;
  for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { for (var z = -1; z <= 1; z++) {
    let o = vec3f(f32(x), f32(y), f32(z)); let r = o + h33(i + o) - f; d = min(d, dot(r, r));
  } } }
  return sqrt(d);
}
`;

// ---------------------------------------------------------------- terrain density (compute)
const W_DENS = W_NOISE + /*wgsl*/`
struct U { n: vec4u, o: vec4f, c: vec4u };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read_write> D: array<f32>;
@group(0) @binding(2) var<storage, read> P: array<vec4f>;
fn smax(a: f32, b: f32, k: f32) -> f32 { let h = max(k - abs(a - b), 0.) / k; return max(a, b) + h * h * k * .25; }
fn smin(a: f32, b: f32, k: f32) -> f32 { return -smax(-a, -b, k); }
fn seg2(p: vec2f, a: vec2f, b: vec2f) -> f32 { let pa = p - a; let ba = b - a; let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0., 1.); return length(pa - ba * h); }
fn seg3(p: vec3f, a: vec3f, b: vec3f) -> f32 { let pa = p - a; let ba = b - a; let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0., 1.); return length(pa - ba * h); }
fn dens(p: vec3f) -> f32 {
  let w = vec3f(fbm(p * .04 + 11., 3), fbm(p * .04 + 47., 3), fbm(p * .04 + 83., 3)) - .5;
  let q = p + w * vec3f(15., 6., 15.);
  let g0 = -45.5 + 7. * (fbm(vec3f(q.xz * .011, 3.), 4) - .5) + 1.6 * (fbm(vec3f(q.xz * .07, 9.), 3) - .5);
  let tn = 3. * (fbm(vec3f(q.xz * .09, 2.), 3) - .5);
  var dm = -1e3; var de = 1e3;
  var k = 0u;
  for (var i = 0u; i < u.c.x; i++) {
    let a = P[k]; let b = P[k + 1u]; k += 2u;
    let yr = clamp((p.y - g0) / (b.y - g0), 0., 1.3);
    var e = seg2(q.xz, a.xy, a.zw) - b.x;
    e -= b.z * ss(.3, .92, yr) + 3. * (1. - yr) * (1. - yr) - b.w * ss(.0, .5, yr) * (1. - ss(.5, 1., yr));
    dm = smax(dm, smin(-e, b.y + tn - p.y, 3.), 2.5);
    de = min(de, e);
  }
  var clr = 0.;
  let kc = (u.c.x + u.c.y + u.c.z) * 2u;
  for (var i = 0u; i < u.c.w; i++) {
    let a = P[kc + i * 2u]; let b = P[kc + i * 2u + 1u];
    clr = max(clr, 1. - ss(0., b.y, seg2(q.xz, a.xy, a.zw) - b.x));
  }
  let rad = length(p.xz) + w.x * 14.;
  let n = fbm(vec3f(q.xz * .0125, 1.7), 4);
  let ring = ss(156., 172., rad);
  let plat = max(ss(.5, .565, n) * (1. - clr), ring);
  let th = g0 + plat * mix(26. + 17. * fbm(vec3f(q.xz * .03, 5.), 2), 60., ring);
  var d = smax(g0 + 4.5 * ss(10., 0., de) - p.y, dm, 3.);
  d = smax(d, (th - p.y) * .7, 3.);
  k = u.c.x * 2u;
  for (var i = 0u; i < u.c.y; i++) {
    let a = P[k]; let b = P[k + 1u]; k += 2u;
    var r = p + w * 3. - a.xyz;
    let cs = cos(a.w); let sn = sin(a.w);
    r = vec3f(cs * r.x + sn * r.z, r.y / b.z, -sn * r.x + cs * r.z);
    d = smax(d, b.y - length(vec2f(length(r.xy) - b.x, r.z)), 1.5);
  }
  let hg = p.y - g0;
  let rk = mix(.25, 1., ss(.5, 5., hg));
  d += rk * ((.5 - wor(p * .17 + w * 2.)) * 3.4 + (.5 - wor(p * .41 + 7.)) * 1.3 + (fbm(p * .3, 3) - .5) * 2.2);
  d += rk * 2.2 * (abs(fract(p.y * .21 + w.y * 2.2) - .5) - .25);
  for (var i = 0u; i < u.c.z; i++) {
    let a = P[k]; let b = P[k + 1u]; k += 2u;
    d = smin(d, seg3(p + w * 2., a.xyz, b.xyz) - a.w, 2.);
  }
  return min(d, 3. - p.y);
}
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id >= u.n.xyz)) { return; }
  var d = dens(u.o.xyz + vec3f(id) * u.o.w);
  if (id.x == 0u || id.z == 0u || id.x == u.n.x - 1u || id.z == u.n.z - 1u || id.y == u.n.y - 1u) { d = -1.; }
  D[id.x + u.n.x * (id.y + u.n.y * id.z)] = d;
}
`;

// ---------------------------------------------------------------- fullscreen helpers
const W_FS = /*wgsl*/`
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0., 1.); }
`;

// rock detail texture (tileable): rg = slope, b = height, a = mottling
const W_DETAIL = W_NOISE + W_FS + /*wgsl*/`
fn hp(p: vec2f, per: f32) -> f32 { return h31(vec3f(p - per * floor(p / per), per)); }
fn tn(p: vec2f, per: f32) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f);
  return mix(mix(hp(i, per), hp(i + vec2f(1., 0.), per), u.x), mix(hp(i + vec2f(0., 1.), per), hp(i + vec2f(1., 1.), per), u.x), u.y);
}
fn tf(uv: vec2f, per: f32, n: i32) -> f32 { var a = .5; var s = 0.; var pr = per; for (var i = 0; i < n; i++) { s += a * tn(uv * pr + f32(i) * 7.3, pr); pr *= 2.; a *= .5; } return s / (1. - 2. * a); }
fn tw(p: vec2f, per: f32) -> vec3f {
  let i = floor(p); let f = fract(p); var d = vec2f(9.); var id = 0.;
  for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) {
    let o = vec2f(f32(x), f32(y)); let c = i + o; let cw = c - per * floor(c / per);
    let hh = h33(vec3f(cw, per)); let r = o + hh.xy - f; let l = dot(r, r);
    if (l < d.x) { d.y = d.x; d.x = l; id = hh.z; } else if (l < d.y) { d.y = l; }
  } }
  return vec3f(sqrt(d), id);
}
fn H(uv: vec2f) -> f32 {
  let wq = uv + .11 * (vec2f(tf(uv, 3., 4), tf(uv + .5, 3., 4)) - .5);
  let f = tf(wq, 3., 8);
  let r1 = 1. - abs(tf(wq + 1.7, 5., 6) * 2. - 1.);
  let cr = min(abs(tf(wq + 4.1, 4., 5) * 2. - 1.) * 7., 1.);
  let cr2 = min(abs(tf(wq.yx + 2.3, 9., 4) * 2. - 1.) * 9., 1.);
  let pt = tw(wq * 29., 29.);
  let pit = (1. - ss(.0, .34, pt.x)) * step(.62, pt.z);
  return f * .50 + r1 * r1 * .24 + cr * cr2 * .26 - pit * .07;
}
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = fc.xy / 1024.; let e = 1. / 1024.;
  let h = H(uv);
  let gx = H(uv + vec2f(e, 0.)) - H(uv - vec2f(e, 0.)); let gy = H(uv + vec2f(0., e)) - H(uv - vec2f(0., e));
  let s = clamp(vec2f(gx, gy) * 1024. * .5 * .075, vec2f(-1.), vec2f(1.));
  return vec4f(-s * .5 + .5, h, tf(uv + 3.7, 3., 5));
}
`;

// blit / mip / bloom chain
const W_BLIT = W_FS + /*wgsl*/`
@group(0) @binding(0) var t: texture_2d<f32>;
@group(0) @binding(1) var s: sampler;
fn uvOf(fc: vec4f, k: f32) -> vec2f { return fc.xy * k / vec2f(textureDimensions(t)); }
@fragment fn fsMip(@builtin(position) fc: vec4f) -> @location(0) vec4f { return textureSampleLevel(t, s, uvOf(fc, 2.), 0.); }
fn kar(c: vec3f) -> vec4f { let w = 1. / (1. + max(c.r, max(c.g, c.b))); return vec4f(c * w, w); }
@fragment fn fsDown0(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = uvOf(fc, 2.); let e = 1. / vec2f(textureDimensions(t));
  let a = kar(min(textureSampleLevel(t, s, uv + e * vec2f(-1., -1.), 0.).rgb, vec3f(24.)));
  let b = kar(min(textureSampleLevel(t, s, uv + e * vec2f(1., -1.), 0.).rgb, vec3f(24.)));
  let c = kar(min(textureSampleLevel(t, s, uv + e * vec2f(-1., 1.), 0.).rgb, vec3f(24.)));
  let d = kar(min(textureSampleLevel(t, s, uv + e * vec2f(1., 1.), 0.).rgb, vec3f(24.)));
  let m = a + b + c + d;
  return vec4f(m.rgb / m.a, 1.);
}
@fragment fn fsDown(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = uvOf(fc, 2.); let e = 1. / vec2f(textureDimensions(t));
  return (textureSampleLevel(t, s, uv + e * vec2f(-1., -1.), 0.) + textureSampleLevel(t, s, uv + e * vec2f(1., -1.), 0.)
        + textureSampleLevel(t, s, uv + e * vec2f(-1., 1.), 0.) + textureSampleLevel(t, s, uv + e * vec2f(1., 1.), 0.)) * .25;
}
@fragment fn fsUp(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = uvOf(fc, .5); let e = .75 / vec2f(textureDimensions(t));
  return (textureSampleLevel(t, s, uv + e * vec2f(-1., -1.), 0.) + textureSampleLevel(t, s, uv + e * vec2f(1., -1.), 0.)
        + textureSampleLevel(t, s, uv + e * vec2f(-1., 1.), 0.) + textureSampleLevel(t, s, uv + e * vec2f(1., 1.), 0.)) * .25;
}
`;

// animated water texture: r = caustic, ba = surface slope
const W_WATER = W_FS + /*wgsl*/`
@group(0) @binding(0) var<uniform> tm: vec4f;
fn caus(uv: vec2f, t: f32) -> f32 {
  let p = uv * 6.2831853;
  var i = p; var c = 0.;
  for (var n = 1; n <= 5; n++) {
    let tt = t * (1. - 3.5 / f32(n));
    i = p + vec2f(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    let s = sin(i.x + tt); let k = cos(i.y + tt);
    c += abs(s * k) / (1.25 * sqrt(s * s + k * k) + 1e-4);
  }
  c = 1.17 - pow(c / 5., 1.4);
  return pow(abs(c), 8.);
}
const WK = array<vec3f, 10>(vec3f(1., 2., 1.), vec3f(-2., 1., .9), vec3f(3., 1., .6), vec3f(1., -4., .5), vec3f(4., 3., .4),
  vec3f(-3., 5., .32), vec3f(6., -2., .28), vec3f(5., 7., .2), vec3f(-8., 3., .18), vec3f(2., 11., .14));
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = fc.xy / ${WATER}.; let t = tm.x;
  let c = caus(uv, t * .45 + 23.);
  let wu = uv + .02 * vec2f(sin(6.2831853 * (uv.y * 2. + .1 * t)), cos(6.2831853 * (uv.x * 3. - .07 * t)));
  var s = vec2f(0.);
  for (var i = 0; i < 10; i++) {
    let k = WK[i];
    s += k.xy * k.z * cos(dot(k.xy, wu) * 6.2831853 + t * (.5 + .35 * sqrt(length(k.xy))) * select(-1., 1., (i & 1) == 0) + f32(i) * 1.7);
  }
  return vec4f(c, c, s * .06);
}
`;

// ---------------------------------------------------------------- shared scene code
const S_G = /*wgsl*/`__F16__
struct G {
  vp: mat4x4f, sm: mat4x4f,
  cam: vec4f, right: vec4f, up: vec4f, fwd: vec4f, sun: vec4f, res: vec4f, mis: vec4f,
  wcol: vec4f, scol: vec4f, atmo: vec4f, pL0: vec4f, pL1: vec4f, vpo: vec4f, out: vec4f, funnel: vec4f
};
const SIG = vec3f(.058, .0235, .0195);
const KD = vec3f(.056, .0245, .0170);
const WCOL = vec3f(.16, .58, .90);
const KDZ = vec3f(.034, .023, .018);
const PCOL = vec3f(.58, .66, .98);
const SUNC = vec3f(1.7, 1.6, 1.45);
const TAU = 6.2831853;
const LOW = ${LV > 1};
fn sat(x: f32) -> f32 { return clamp(x, 0., 1.); }
fn ss(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
fn satH(x: h1) -> h1 { return clamp(x, h1(0.), h1(1.)); }
fn ssH(a: h1, b: h1, x: h1) -> h1 { let t = clamp((x - a) / (b - a), h1(0.), h1(1.)); return t * t * (h1(3.) - h1(2.) * t); }
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(.06711056, .00583715)))); }
fn hs(x: f32) -> f32 { return fract(sin(x * 127.1) * 43758.5453); }
fn kd(z: f32) -> vec3f { return mix(KD, KDZ, z) * max(g.atmo.w, .15); }
fn sg(z: f32) -> vec3f { return mix(SIG, vec3f(.034, .026, .022), z) * max(g.atmo.x, .15); }
fn wcol(z: f32) -> vec3f {
  let base = mix(WCOL, PCOL, z);
  let dyn = mix(base, g.wcol.rgb, g.wcol.a);
  return mix(dyn, vec3f(.38, .05, .12), g.atmo.y * .72);
}
fn sunc() -> vec3f { return SUNC * mix(vec3f(1.), g.scol.rgb, g.scol.a); }
fn sat3(x: vec3f) -> vec3f { return clamp(x, vec3f(0.), vec3f(1.)); }
fn tmap(x: vec3f) -> vec3f { return sat3((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14)); }
const KDF = vec3f(.043, .045, .042);
fn fogIn(ro: vec3f, rd: vec3f, d: f32, z: f32, sun: vec3f) -> vec3f {
  let k = mix(KD, KDF, z) * max(g.atmo.w, .15);
  let a = max(sg(z) - k * rd.y, vec3f(.001));
  let I = (1. - exp(-a * d)) / a;
  let mu = max(dot(rd, sun), 0.);
  let m2 = mu * mu;
  return wcol(z) * sg(z) * exp(k * ro.y) * I * (1.22 + .3 * m2 * m2);
}
`;

const S_B = S_G + /*wgsl*/`
@group(0) @binding(0) var<uniform> g: G;
@group(0) @binding(1) var sR: sampler;
@group(0) @binding(2) var sC: sampler;
@group(0) @binding(3) var sS: sampler_comparison;
@group(0) @binding(4) var tSh: texture_depth_2d;
@group(0) @binding(5) var tW: texture_2d<f32>;
@group(0) @binding(6) var tD: texture_2d<f32>;
@group(0) @binding(7) var tV: texture_3d<f32>;
@group(0) @binding(8) var tM: texture_2d<f32>;
fn fin(c: vec3f) -> vec4f {
  if (g.mis.w > 2.5) {
    var x = tmap(c * g.mis.x);
    let l0 = dot(x, vec3f(.2126, .7152, .0722));
    let l = mix(l0, l0 * l0 * (3. - 2. * l0), .55);
    x *= l / max(l0, 1e-4);
    x = mix(x, vec3f(l), ss(.55, 1., l) * .1);
    x = mix(vec3f(l), x, .93) + vec3f(.008, .002, 0.);
    return vec4f(pow(max(x, vec3f(0.)), vec3f(1. / 2.2)), 1.);
  }
  return vec4f(min(max(c, vec3f(0.)), vec3f(40.)), 1.);
}
fn finA(c: vec3f, a: f32) -> vec4f { let r = fin(c); return vec4f(r.rgb, a); }
fn shUV(p: vec3f) -> vec3f { let s = g.sm * vec4f(p, 1.); return vec3f(s.x * .5 + .5, .5 - s.y * .5, s.z - .0007); }
fn shadow1(p: vec3f) -> f32 { let s = shUV(p); return textureSampleCompareLevel(tSh, sS, s.xy, s.z); }
fn shadow4(p: vec3f) -> f32 {
  let s = shUV(p); let e = 1.8 / ${SHADOW}.;
  return (textureSampleCompareLevel(tSh, sS, s.xy + vec2f(-e, -e), s.z) + textureSampleCompareLevel(tSh, sS, s.xy + vec2f(e, -e), s.z)
        + textureSampleCompareLevel(tSh, sS, s.xy + vec2f(-e, e), s.z) + textureSampleCompareLevel(tSh, sS, s.xy + vec2f(e, e), s.z)) * .25;
}
fn shadow9(p: vec3f) -> f32 {
  if (LOW) { return shadow1(p); }
  let s = shUV(p); let e = 2.1 / ${SHADOW}.; var a = 0.;
  for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { a += textureSampleCompareLevel(tSh, sS, s.xy + vec2f(f32(x), f32(y)) * e, s.z); } }
  return a / 9.;
}
fn cuv(p: vec3f) -> vec2f { return p.xz - g.sun.xz * (p.y / g.sun.y); }
fn caus(p: vec3f, d: f32) -> vec3f {
  let q = cuv(p);
  let o = vec2f(.004, .0025);
  let a = vec3f(textureSample(tW, sR, q / 3.3 + o).r, textureSample(tW, sR, q / 3.3).r, textureSample(tW, sR, q / 3.3 - o).r);
  let b = textureSample(tW, sR, q.yx / 6.9 + .37).r;
  let c = min(pow(a, vec3f(2.3)) * 5. * (.45 + b * 1.3), vec3f(4.));
  return mix(c, vec3f(.33), ss(35., 100., d)) * mix(vec3f(1.), g.scol.rgb, g.scol.a * .65);
}
fn caus2(p: vec3f, d: f32) -> f32 {
  let q = cuv(p);
  let c = min(pow(textureSample(tW, sR, q / 4.1).r, 1.4) * 2.6 * (.45 + textureSample(tW, sR, q.yx / 6.9 + .37).r * 1.3), 2.6);
  return mix(c, .33, ss(35., 100., d));
}
fn sunE(y: f32, z: f32) -> vec3f { return sunc() * exp(kd(z) * (min(y, 0.) / g.sun.y)) * (.5 + .5 * sat(-y / 30.)); }
fn vol(p: vec3f) -> vec4f { return textureSampleLevel(tV, sC, (p - vec3f(-192., -56., -192.)) / vec3f(384., 60., 384.), 0.); }
fn amb(p: vec3f, n: vec3f, sky: f32, z: f32) -> vec3f {
  let up = n.y * .5 + .5;
  let base = mix(vec3f(.22, .60, .80), vec3f(.34, .56, .82), z);
  let c = mix(base, g.wcol.rgb * 1.35 + vec3f(.05), g.wcol.a * .75);
  let ang = mix(c, vec3f(.45, .08, .16), g.atmo.y * .5);
  return ang * exp(kd(z) * min(p.y, 0.) * 1.2) * (.3 + .7 * sky) * (.24 + .76 * up * up) * 1.3 * (.55 + .45 * sat(-p.y / 30.)) * max(g.atmo.z, .1) + vec3f(.003, .010, .016);
}
fn zone(p: vec3f) -> f32 { return mix(g.sun.w, textureSampleLevel(tM, sC, p.xz / 384. + .5, 0.).b, .2); }
fn side(p: vec3f, n: vec3f, open: f32, z: f32) -> vec3f { return wcol(z) * exp(kd(z) * min(p.y, 0.)) * open * (1. - abs(n.y)) * .7 * max(g.atmo.z, .15); }
fn pLight(wp: vec3f, n: vec3f) -> vec3f {
  var acc = vec3f(0.);
  if (g.pL0.w > .001) {
    let v = g.pL0.xyz - wp; let d2 = dot(v, v) + 1.2; let l = v / sqrt(d2);
    let w = max(dot(n, l) * .65 + .35, .1);
    acc += vec3f(.26, .98, .94) * (g.pL0.w * w / (1. + d2 * .045));
  }
  if (g.pL1.w > .001) {
    let v = g.pL1.xyz - wp; let d2 = dot(v, v) + 1.2; let l = v / sqrt(d2);
    let w = max(dot(n, l) * .65 + .35, .1);
    acc += vec3f(1., .84, .42) * (g.pL1.w * w / (1. + d2 * .04));
  }
  return acc;
}
fn fog(c: vec3f, wp: vec3f, z: f32) -> vec3f {
  let v = wp - g.cam.xyz; let d = length(v); let rd = v / max(d, 1e-4);
  let xr = LOW || g.mis.w > 2.5;
  let farD = select(230., 110., xr); let nearD = select(185., 64., xr); let fd = select(d, min(d, 115.), xr);
  return c * exp(-sg(z) * d) * ss(farD, nearD, d) + fogIn(g.cam.xyz, rd, fd, z, g.sun.xyz) * (.58 + .42 * vol(g.cam.xyz + rd * min(fd, 150.)).g);
}
fn fogFast(c: vec3f, wp: vec3f, z: f32, vg: f32) -> vec3f {
  let v = wp - g.cam.xyz; let d = length(v); let rd = v / max(d, 1e-4);
  let xr = LOW || g.mis.w > 2.5;
  let farD = select(230., 110., xr); let nearD = select(185., 64., xr); let fd = select(d, min(d, 115.), xr);
  return c * exp(-sg(z) * d) * ss(farD, nearD, d) + fogIn(g.cam.xyz, rd, fd, z, g.sun.xyz) * (.58 + .42 * vg);
}
fn qrot(q: vec4f, v: vec3f) -> vec3f { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;

// ---------------------------------------------------------------- solid meshes (terrain, rocks, set pieces, sponges, coral)
const W_SOLID = S_B + /*wgsl*/`
struct VI { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) b: vec4f, @location(4) c: vec4f };
struct VO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) op: vec3f, @location(3) on: vec3f,
  @location(4) @interpolate(flat) m: vec4f, @location(5) @interpolate(flat) q: vec4f, @location(6) ao: f32 };
@vertex fn vs(i: VI) -> VO {
  var o: VO;
  var sc = i.a.w;
  if (i.c.x < 1.5 && i.c.z > 1.5 && g.res.x > 0.) { sc *= 1. - ss(i.c.z * .7, i.c.z, distance(i.a.xyz, g.cam.xyz) / g.mis.z); }
  if (LOW || g.mis.w > 2.5) {
    let cd = distance(i.a.xyz, g.cam.xyz);
    if (i.c.x > 3.5) { sc *= 1. - ss(36. * g.mis.z, 52. * g.mis.z, cd); }
    else if (i.c.x > .5 && i.c.x < 1.5 && i.c.z <= 1.5) { sc *= 1. - ss(58. * g.mis.z, 82. * g.mis.z, cd); }
  }
  var w = i.a.xyz + qrot(i.b, i.p * sc);
  w.y += sin(g.cam.w * .3 + i.c.y * 40.) * i.c.w;
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = qrot(i.b, i.n.xyz); o.op = i.p * i.a.w + i.c.y * 37.; o.on = i.n.xyz;
  o.m = i.c; o.q = i.b; o.ao = i.n.w;
  return o;
}
struct TP { h: f32, c: f32, n: vec3f };
fn tri(p: vec3f, n: vec3f, s: f32) -> TP {
  if (LOW) {
    let an = abs(n);
    let q = p * s;
    let uzy = q.zy; let uxz = q.xz; let uxy = q.xy;
    let dxzy = dpdx(uzy); let dyzy = dpdy(uzy);
    let dxxz = dpdx(uxz); let dyxz = dpdy(uxz);
    let dxxy = dpdx(uxy); let dyxy = dpdy(uxy);
    var t: vec4f; var rn: vec3f;
    if (an.y >= an.x && an.y >= an.z) {
      t = textureSampleGrad(tD, sR, uxz, dxxz, dyxz);
      let b = t.rg * 2. - 1.; rn = vec3f(b.x, 0., b.y);
    } else if (an.x >= an.z) {
      t = textureSampleGrad(tD, sR, uzy, dxzy, dyzy);
      let a = t.rg * 2. - 1.; rn = vec3f(0., a.y, a.x);
    } else {
      t = textureSampleGrad(tD, sR, uxy, dxxy, dyxy);
      let c = t.rg * 2. - 1.; rn = vec3f(c.x, c.y, 0.);
    }
    return TP(t.b, t.a, rn);
  }
  let n2 = n * n; var w = n2 * n2; w /= (w.x + w.y + w.z);
  let x = textureSample(tD, sR, p.zy * s); let y = textureSample(tD, sR, p.xz * s); let z = textureSample(tD, sR, p.xy * s);
  var o: TP;
  o.h = x.b * w.x + y.b * w.y + z.b * w.z;
  o.c = x.a * w.x + y.a * w.y + z.a * w.z;
  let a = x.rg * 2. - 1.; let b = y.rg * 2. - 1.; let c = z.rg * 2. - 1.;
  o.n = vec3f(0., a.y, a.x) * w.x + vec3f(b.x, 0., b.y) * w.y + vec3f(c.x, c.y, 0.) * w.z;
  return o;
}
@fragment fn fs(i: VO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let mat = i32(i.m.x + .5); let sd = i.m.y; let fl_ = select(-1., 1., ff);
  let on = normalize(i.on) * fl_; let n0 = normalize(i.n) * fl_;
  let dist = length(i.wp - g.cam.xyz);
  let ts = select(1., i.m.z, mat >= 2);
  let A = tri(i.op, on, .1 * ts);
  var B: TP;
  if (LOW) {
    let bs = textureSample(tD, sR, (i.op.xz + vec2f(i.op.y * .7, -i.op.y * .5)) * .43 * ts);
    let bn = bs.rg * 2. - 1.;
    B = TP(bs.b, bs.a, vec3f(bn.x, 0., bn.y));
  } else {
    B = tri(i.op, on, .43 * ts);
  }
  var C = B; if (!LOW) { C = tri(i.op, on, 1.9 * ts); }
  let fk = select(0., ss(10., 1.5, dist) * f32(mat <= 1), !LOW);
  var fh = .5; var fn_ = vec3f(0.);
  if (!LOW) { let F = tri(i.op, on, 6.7 * ts); fh = F.h; fn_ = F.n; }
  var big = A.c;
  if (!LOW) { big = textureSample(tD, sR, i.op.xz * .013 + i.op.y * .021).a; }
  var big2 = big; if (!LOW) { big2 = textureSample(tD, sR, i.op.zx * .031 + i.op.y * .043 + .37).a; }
  var sgro = 0.;
  let gm = textureSample(tM, sC, i.wp.xz / 384. + .5);
  var ca = vec3f(0.);
  if (LOW) {
    let c0 = textureSample(tW, sR, cuv(i.wp) / 4.1).r;
    ca = vec3f(min(c0 * c0 * 2.4, 2.2));
  } else { ca = caus(i.wp, dist); }
  let hgt = h1(A.h * .5 + B.h * .35 + C.h * .15);
  var bump = h1(1.7); var gloss = h1(.1); var alb = h3(0.); var emi = h3(0.); var vao = h1(1.); var flu = h1(0.);
  let flt = ssH(h1(.72), h1(.93), h1(n0.y));
  let ah = h1(A.h); let ac = h1(A.c); let bh = h1(B.h); let bc = h1(B.c); let ch_ = h1(C.h); let cc = h1(C.c);
  let bigh = h1(big); let big2h = h1(big2); let gmh = h4(gm);
  if (mat <= 1) {
    // layered rock: grey / olive / brown beds, warm encrustation patches, algae on up-facing parts
    let st = i.op.y * .55 + A.h * 1.6 + big * 5. + big2 * 3.;
    let bed = h1(hs(floor(st))); let sf = h1(fract(st));
    alb = mix(h3(.11, .12, .13), h3(.33, .30, .25), satH(ac * h1(1.5) - h1(.25)));
    alb = mix(alb, mix(h3(.26, .19, .10), h3(.20, .22, .14), bed), ssH(h1(.42), h1(.66), bigh) * h1(.7));
    alb *= mix(h1(.72), h1(1.15), bed) * (h1(1.) - h1(.45) * ssH(h1(.12), h1(0.), sf) * (h1(1.) - abs(h1(on.y))));
    let enc = ssH(h1(.46), h1(.6), big2h * h1(.6) + bc * h1(.5)) * ssH(h1(.3), h1(.6), hgt);
    alb = mix(alb, mix(h3(.34, .07, .10), h3(.40, .25, .07), ssH(h1(.45), h1(.6), ac)) * (h1(.5) + h1(.8) * bh), enc * h1(.75));
    alb = mix(alb, h3(.50, .50, .46) * (h1(.5) + h1(.7) * ch_), ssH(h1(.60), h1(.70), bc * h1(.6) + cc * h1(.5)) * h1(.5));
    let alg = ssH(h1(-.1), h1(.6), h1(n0.y)) * ssH(h1(.3), h1(.52), bc * h1(.55) + bigh * h1(.5));
    alb = mix(alb, h3(.035, .14, .07), alg * h1(.8));
    alb *= (h1(.22) + h1(1.3) * hgt) * mix(h1(1.), h1(.62 + .76 * fh), h1(fk));
    sgro = -ss(.14, .0, f32(sf)) * (1. - abs(on.y)) * 1.2;
    if (mat == 0) {
      alb = mix(alb, h3(.13, .15, .14) * (h1(.55) + h1(.6) * bh), flt * gmh.a * h1(.7));
      let mg = flt * satH(gmh.r * h1(1.5) - h1(.45) + (bc - h1(.5)) * h1(1.6)) * ssH(h1(.35), h1(.6), ah) * ssH(h1(-34.), h1(-40.), h1(i.wp.y));
      alb = mix(alb, h3(.20, .02, .12) * (h1(.4) + h1(.9) * bh), mg * h1(.8));
      flu = mg * h1(.35);
      alb = mix(alb, alb * h3(.85, .8, 1.4) + h3(.015, .0, .05), gmh.b * h1(.8));
    }
  } else if (mat == 3) {
    let Wd = h4(textureSampleLevel(tD, sR, vec2f(i.op.x * .06, (i.op.y + i.op.z) * .7), 0.));
    alb = mix(h3(.13, .085, .05), h3(.36, .25, .14), Wd.b) * (h1(.6) + h1(.5) * bh);
    let pk = h1(fract(atan2(i.op.z, 2. - i.op.y) * 7.));
    alb *= h1(.35) + h1(.65) * ssH(h1(0.), h1(.12), min(pk, h1(1.) - pk));
    alb = mix(alb, h3(.08, .22, .16), ssH(h1(.5), h1(.7), ac) * h1(.6));
    gloss = h1(.2); bump = h1(.7);
  } else if (mat == 4) {
    let hue = h1(fract(sd * 7.31));
    alb = mix(h3(.60, .17, .08), h3(.64, .35, .10), fract(hue * h1(3.)));
    if (hue > h1(.75)) { alb = h3(.44, .18, .42); }
    alb *= (h1(.45) + h1(.75) * bh) * (h1(.7) + h1(.3) * ch_);
    vao = h1(i.ao * i.ao); gloss = h1(.2); bump = h1(1.4); flu = h1(.55);
  } else {
    let hue = h1(fract(sd * 5.73));
    alb = mix(h3(.80, .08, .10), h3(.90, .22, .40), fract(hue * h1(4.)));
    if (hue > h1(.7)) { alb = h3(.88, .42, .10); }
    if (hue > h1(.9)) { alb = h3(.55, .22, .75); }
    alb *= (h1(.4) + h1(.8) * bh) * h1(.5 + .9 * i.ao * i.ao);
    alb = mix(alb, h3(1., .75, .6), ssH(h1(.8), h1(1.), h1(i.ao)) * h1(.35));
    emi = alb * h1(.01); flu = h1(.75); gloss = h1(.25); bump = h1(1.5);
  }
  let rip = select(0., f32(flt * gmh.a) * cos((i.wp.x * .8 + i.wp.z * .35) * 5. + A.c * 9.) * .65, mat == 0);
  let N = qrot(i.q, normalize(on + (A.n * .85 + B.n * .65 + C.n * .45 * ss(60., 12., dist) + fn_ * .5 * fk) * f32(bump) + vec3f(.8, sgro, .35) * vec3f(rip, 1., rip)));
  let L = g.sun.xyz; let V = normalize(g.cam.xyz - i.wp);
  let v1 = vol(i.wp + n0 * 1.5); var v2 = v1; if (!LOW) { v2 = vol(i.wp + n0 * 4.5); }
  let ao = h1(sat((v1.r - .5) * 8.) * .55 + sat((v2.r - .5) * 2.7) * .45) * vao * ssH(h1(.12), h1(.6), hgt);
  let z = mix(g.sun.w, gm.b, .2);
  let E = h3(sunE(i.wp.y, z) * shadow9(i.wp + n0 * .35));
  let Nh = h3(N); let Lh = h3(L); let Vh = h3(V); let cah = h3(ca);
  let ndl = satH(dot(Nh, Lh));
  let am = h3(amb(i.wp, N, v1.g, z) + side(i.wp, N, sat((v2.r - .5) * 2.7), z)) * ao;
  let dl = E * ndl * (h1(.10) + mix(h3(.33), cah, ssH(h1(.1), h1(.45), satH(dot(h3(n0), Lh)))) * h1(2.5));
  var c = alb * (dl + am) + emi + alb * flu * dot(dl + am, h3(.1, .5, .5));
  let Hh = normalize(Vh + Lh);
  if (LOW) {
    let ndh = satH(dot(Nh, Hh)); let s2 = ndh * ndh; let s4 = s2 * s2; let s8 = s4 * s4;
    let sp = select(s8, s8 * s8 * s8, gloss > h1(.5));
    c += E * (h3(.25) + cah) * sp * gloss * ndl * h1(1.8);
    let f1 = h1(1.) - satH(dot(Nh, Vh));
    c += am * (h1(.08) + gloss) * h1(.6) * (f1 * f1 * f1);
    return fin(fogFast(vec3f(c), i.wp, z, v1.g));
  }
  let cf = vec3f(c) + vec3f(E) * (.25 + ca) * pow(sat(dot(N, normalize(V + L))), mix(10., 70., f32(gloss))) * f32(gloss) * f32(ndl) * 1.8
    + (amb(i.wp, reflect(-V, N), v1.g, z) + side(i.wp, reflect(-V, N), sat((v2.r - .5) * 2.7), z)) * f32(ao) * (.08 + f32(gloss)) * .6 * pow(1. - sat(dot(N, V)), 2.5);
  return fin(fog(cf, i.wp, z));
}
`;

// ---------------------------------------------------------------- leaves (kelp, grasses, ground cover)
const W_LEAF = S_B + /*wgsl*/`
override ROWS: f32 = 7.;
override FAR: f32 = 150.;
override NEAR_FADE: f32 = 0.;
struct LI { @location(0) a: vec4f, @location(1) b: vec4f, @location(2) c: vec4f };
struct LO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f,
  @location(3) @interpolate(flat) col: vec3f, @location(4) @interpolate(flat) pr: vec4f,
  @location(5) @interpolate(flat) sd: vec2f, @location(6) @interpolate(flat) spc: vec3f, @location(7) lit: vec4f };
fn sway(p: vec2f, h: f32, t: f32) -> vec2f {
  let ph = dot(p, vec2f(.031, .017));
  let a = .024 * pow(max(h, 0.), 1.25);
  return a * (vec2f(sin(t * .5 + ph + h * .09), cos(t * .37 + ph * 1.3 + h * .07)) + .35 * vec2f(sin(t * 1.3 + ph * 3. + h * .3), cos(t * 1.1 + ph * 2. + h * .23)));
}
fn shape2(v: f32) -> f32 { return sin(3.14159 * sat(v)); }
fn pal(h: f32) -> vec3f {
  if (h < .3) { return vec3f(1., .62, .08); }
  if (h < .6) { return vec3f(.12, 1., .22); }
  if (h < .8) { return vec3f(.2, .85, 1.); }
  return vec3f(1., .3, .8);
}
@vertex fn vs(@builtin(vertex_index) vi: u32, i: LI) -> LO {
  var o: LO;
  let u = f32(vi & 1u) * 2. - 1.; let v = sin(f32(vi >> 1u) / (ROWS - 1.) * 1.5708);
  let ty = i32(i.c.x * 255. + .5); let s1 = i.c.y; let s2 = i.c.z;
  let t = g.cam.w;
  let len = i.a.w; let hA = i.b.w;
  let cy = cos(i.b.x); let sy = sin(i.b.x); let ct = cos(i.b.y); let st = sin(i.b.y);
  let d = vec3f(st * cy, ct, st * sy); let pe = vec3f(ct * cy, -st, ct * sy); let sd = vec3f(-sy, 0., cy);
  // per type: x sparkle prob, y translucency, z iridescence, w emissive
  var col = vec3f(0.); var pr = vec4f(0.); var spc = vec3f(0.); var shp = vec2f(.75, .7); var wav = 1.; var fls = 1.;
  let hsel = hs(s1 * 13.7 + s2 * 71.3);
  switch ty {
    case 0 { col = mix(vec3f(.11, .125, .022), vec3f(.04, .10, .04), s1); col = mix(col, vec3f(.25, .17, .025), step(.72, s2)); pr = vec4f(.24, .9, 0., 0.); spc = pal(hsel * .72); shp = vec2f(.5, .32); wav = 1.9; }
    case 1 { col = vec3f(.10, .11, .035); pr = vec4f(0., .2, 0., 0.); shp = vec2f(.05, .1); wav = .3; fls = .3; }
    case 2 { col = mix(vec3f(.05, .20, .16), vec3f(.12, .26, .22), s1); col = mix(col, vec3f(.30, .14, .24), step(.85, s2)); pr = vec4f(.05, 1.0, .25, 0.); spc = vec3f(.6, 1., .9); shp = vec2f(.45, .35); wav = 2.2; }
    case 3 { col = mix(vec3f(.02, .05, .065), vec3f(.05, .03, .08), s1); col = mix(col, vec3f(.09, .03, .09), step(.8, s2)); pr = vec4f(.2, .85, .55, .02); spc = mix(vec3f(.5, .35, 1.), vec3f(.2, 1., .7), step(.6, hsel)); shp = vec2f(.7, .6); wav = 2.4; }
    case 4 { col = mix(vec3f(.30, .15, .02), vec3f(.42, .25, .04), s1); pr = vec4f(.2, 1., .1, 0.); spc = vec3f(1., .85, .5); shp = vec2f(.5, .4); wav = 1.8; }
    case 5 { col = mix(vec3f(.85, .05, .40), vec3f(.60, .10, .80), step(.7, s1)); col = mix(col, vec3f(.95, .25, .55), step(.75, s2)); pr = vec4f(.22, .8, 0., .30); spc = vec3f(1., .35, .8); shp = vec2f(.6, .6); fls = 2.; }
    case 6 { col = mix(vec3f(.80, .16, .16), vec3f(.92, .36, .42), s1); pr = vec4f(.06, 1., 0., .10); spc = vec3f(1., .5, .5); shp = vec2f(.4, .3); wav = 2.; }
    default { col = mix(vec3f(.05, .40, .36), vec3f(.10, .52, .58), s1); pr = vec4f(.1, .9, .2, .04); spc = vec3f(.3, 1., .9); shp = vec2f(.6, .5); }
  }
  pr.x = step(hs(s1 * 91.7 + s2 * 37.1 + i.b.x), pr.x);
  let k = (i.c.w - .3) * 2.0 + sin(t * (.8 + s1) * fls + s2 * 40. + hA * .25) * .10 * fls;
  let wph = v * (3. + 5. * s2) + s1 * 30. + t * 1.1;
  let wv = sin(wph) * .12 * wav;
  let kq = k * 1.7; let ka = select(kq, .06, abs(kq) < .06);
  let sK = sin(ka * v); let cK = cos(ka * v);
  let c = i.a.xyz + len * (d * (sK / ka) + pe * ((1. - cK) / ka + wv * v));
  let sl = sK + wv + cos(wph) * .10 * wav * v * (3. + 5. * s2);
  let N = normalize(pe * cK - d * sl); let T0 = normalize(d * cK + pe * sl);
  let shp_ = g.res.x == 0.;
  let longK = !shp_ && (ty < 5 || ty == 6);
  let tw = select((s1 - .5) * 2.4 * v + sin(t * .9 + s2 * 20.) * .25 * v, select(clamp(s1 - .5, -.35, .35) * 1.4 * v + sin(t * .9 + s2 * 20.) * .22 * v, 0., ty == 1), longK);
  var bS = sd; var bN = N;
  if (longK) {
    let cr = cross(T0, g.cam.xyz - c);
    let cl2 = dot(cr, cr);
    bS = select(select(sd, g.right.xyz, ty == 1), cr * inverseSqrt(max(cl2, 1e-6)), cl2 > 1e-4);
    bN = normalize(cross(bS, T0));
  }
  let S = bS * cos(tw) + bN * sin(tw); let N2 = bN * cos(tw) - bS * sin(tw);
  let shape = select(pow(max(sin(3.14159 * pow(v, shp.x)), 0.), shp.y), 1., ty == 1);
  let cd = distance(i.a.xyz, g.cam.xyz); let far = FAR * g.mis.z;
  let nearK = select(1. - ss(26., 40., cd), 0., shp_);
  let nf = select(1., ss(NEAR_FADE * .7 * g.mis.z, NEAR_FADE * g.mis.z, cd), NEAR_FADE > 0.);
  let nLim = select(len * .6 + .4, .7, ty == 1);
  let farK = select((1. - ss(far * .78, far, cd)) * nf * ss(.6, 2.2, distance(c, g.cam.xyz)) * ss(nLim, nLim * 2. + .4, distance(i.a.xyz + d * (len * .5), g.cam.xyz)), 1., shp_);
  let ruf = select(sin(v * 10. + s2 * 30. + t * .6) * i.b.z * .36 * u * shape2(v) * nearK, 0., ty == 1);
  var p = c + S * (u * farK * select(i.b.z * .5 * shape, select(max(i.b.z * .5, .09) * shape, 0., ty == 1), shp_));
  p += N2 * ruf;
  let sw = sway(i.a.xz, hA + (p.y - i.a.y), t);
  p.x += sw.x; p.z += sw.y;
  o.cp = g.vp * vec4f(p, 1.); o.wp = p; o.n = normalize(N2 + S * u * .55 - T0 * cos(v * 10. + s2 * 30. + t * .6) * u * .7 * nearK * f32(ty != 1)); o.uv = vec2f(u, v);
  o.col = col; o.pr = pr; o.sd = vec2f(s1, s2); o.spc = spc;
  if (LOW) {
    let v0 = vol(p + vec3f(0., .8, 0.));
    o.lit = vec4f(shadow1(p + g.sun.xyz * .3), zone(p), v0.r, v0.g);
  } else {
    o.lit = vec4f(1., 0., 0., 0.);
  }
  return o;
}
struct GO { @builtin(position) cp: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) col: vec3f };
@vertex fn vsGl(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> GO {
  var o: GO; let q = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2. - 1.; let t = g.cam.w;
  var p = a.xyz; let sw = sway(a.xz, a.w, t); p.x += sw.x; p.z += sw.y;
  p += .1 * vec3f(sin(t * .7 + b.x * 50.), sin(t * .9 + b.x * 70.), cos(t * .8 + b.x * 90.));
  let d = length(p - g.cam.xyz);
  let maxGd = select(120., 42., LOW || g.mis.w > 2.5);
  if (d > maxGd || dot(p - g.cam.xyz, g.fwd.xyz) < -1.) { o.cp = vec4f(0., 0., 2., 1.); return o; }
  let tw = pow(.5 + .5 * sin(t * (.35 + .9 * hs(b.x)) + b.x * 100.), 4.);
  let sz = min(max(b.z, d * .0026), d * .0045) * (1. - ss(maxGd * .7, maxGd, d));
  let w = p + (g.right.xyz * q.x + g.up.xyz * q.y) * sz;
  o.cp = g.vp * vec4f(w, 1.); o.uv = q;
  let z = zone(p);
  let lit = .3 + 1.8 * shadow1(p) * sunE(p.y, z).g;
  let e = b.z / sz;
  o.col = pal(b.y) * (.12 + tw * 1.7) * lit * e * e * exp(-SIG.g * d) * ss(.4, 1.5, d) * 17.;
  return o;
}
@fragment fn fsGl(i: GO) -> @location(0) vec4f {
  let r = dot(i.uv, i.uv);
  let col = min(i.col * exp(-r * 7.) * (1. - ss(.7, 1., r)), vec3f(10.));
  if (g.mis.w > 2.5) { return vec4f(pow(max(tmap(col * g.mis.x), vec3f(0.)), vec3f(1. / 2.2)) * .75, 0.); }
  return vec4f(col, 0.);
}
@fragment fn fs(i: LO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let dist = length(i.wp - g.cam.xyz);
  var n = normalize(i.n); if (!ff) { n = -n; }
  let V = normalize(g.cam.xyz - i.wp); let L = g.sun.xyz;
  let z = select(zone(i.wp), i.lit.y, LOW);
  let lt = textureSample(tD, sR, vec2f(i.uv.x * .13 + i.sd.x * 3.7, i.uv.y * .8 + i.sd.y * 5.3));
  if (LOW) {
    let ca = h1(min(textureSample(tW, sR, i.wp.xz / 4.1).r * 1.4, 2.2));
    let E = h3(sunE(i.wp.y, z) * i.lit.x);
    let ndl = h1(dot(n, L));
    let lth = h4(lt);
    let alb = h3(i.col) * (h1(.72) + h1(.28) * ssH(h1(0.), h1(.25), abs(h1(i.uv.x)))) * mix(h1(.5), h1(1.12), h1(i.uv.y)) * (h1(.5) + lth.b) * (h1(.65) + h1(.7) * lth.a);
    let tr = (max(-ndl, h1(0.)) * h1(.85) + h1(.15)) * h1(i.pr.y);
    let aov = satH(h1((i.lit.z - .5) * 6.)) * mix(h1(.4), h1(1.), h1(i.uv.y));
    let am = h3(amb(i.wp, n, i.lit.w, z)) * (h1(.3) + h1(.7) * aov);
    var c = E * (h1(.06) + ca * h1(1.5)) * alb * (max(ndl, h1(0.)) + tr * h1(1.3)) + alb * am;
    c += alb * h1(i.pr.w) * (h1(.5) + h1(3.) * dot(am + E * h1(.3), h3(.1, .5, .5)));
    return fin(fogFast(vec3f(c), i.wp, z, i.lit.w));
  }
  let ca = caus2(i.wp, dist);
  let vv = vol(i.wp + vec3f(0., .8, 0.));
  let sh = shadow1(i.wp + L * .3);
  let E = sunE(i.wp.y, z) * sh;
  let ndl = dot(n, L);
  var alb = i.col * (.72 + .28 * ss(0., .25, abs(i.uv.x))) * mix(.5, 1.12, i.uv.y) * (1. - .45 * ss(30., 8., dist) * ss(.6, 1., sin(i.uv.y * 40. - abs(i.uv.x) * 7. + i.sd.x * 40.))) * (.58 + .42 * ss(0., .13, abs(i.uv.x))) * (.5 + 1.0 * lt.b) * (.65 + .7 * lt.a);
  let ndv = sat(dot(n, V));
  let ir = .5 + .5 * cos(TAU * (vec3f(0., .33, .67) + ndv * 1.1 + i.sd.x * .22 + i.uv.y * .5 + .55));
  alb = mix(alb, alb * .5 + ir * vec3f(.15, .13, .30), i.pr.z * (1. - ndv) * .8);
  let tr = (max(-ndl, 0.) * .85 + .15) * i.pr.y;
  let trc = alb * mix(vec3f(1.), vec3f(1.5, 1.4, .75), sat(i.pr.y) * (1. - i.pr.z));
  let aov = sat((vv.r - .5) * 6.) * mix(.4, 1., i.uv.y);
  let am0 = amb(i.wp, n, vv.g, z);
  let am = (am0 + amb(i.wp, -n, vv.g, z) * i.pr.y * .55 * vec3f(1.1, 1.15, .7) + side(i.wp, n, sat((vv.r - .5) * 4.), z) * .6) * (.3 + .7 * aov);
  var c = E * (.06 + ca * 1.5) * (alb * max(ndl, 0.) + trc * tr) + alb * am;
  let H = normalize(V + L);
  let ndh = sat(dot(n, H));
  let bvl = sat(dot(-V, L));
  let f1 = 1. - ndv;
  c += E * (pow(ndh, 40.) * (.45 + ir * i.pr.z * 2.) + pow(ndh, 9.) * .07) + am * ir * i.pr.z * pow(f1, 3.) * 1.5;
  c += E * trc * i.pr.y * pow(bvl, 3.) * 1.2;
  c += alb * i.pr.w * (.5 + 3. * dot(am + E * .3, vec3f(.1, .5, .5)));
  // sparkle: whole-leaf glints that twinkle slowly
  let s0 = .5 + .5 * sin(g.cam.w * (.5 + i.sd.y * 1.4) + i.sd.x * 90.);
  let tw = s0 * s0 * s0 * s0 * s0;
  let m = ss(.2, .0, abs(i.uv.y - (.35 + .45 * i.sd.y))) * (1. - i.uv.x * i.uv.x);
  let lit = .35 + E.g * 1.2;
  c += i.spc * i.pr.x * (.1 + tw) * m * lit * .6;
  return fin(fog(c, i.wp, z));
}
`;

// ---------------------------------------------------------------- fish + mantas
const W_ANIM = S_B + /*wgsl*/`
struct VI { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) b: vec4f };
struct VO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) op: vec3f, @location(3) @interpolate(flat) sd: f32, @location(4) lt: f32 };
@vertex fn vsFish(i: VI) -> VO {
  var o: VO;
  let s = i.b.x; let h = vec3f(hs(s), hs(s + .37), hs(s + .71));
  let R = i.a.w; let t = g.cam.w;
  let ta = t * i.b.y + i.b.w * 6.3 + (h.x - .5) * (26. / R);
  let ph = i.b.w * 17.;
  let P = i.a.xyz + vec3f(R * cos(ta), 2.2 * sin(3. * ta + ph), R * .6 * sin(ta));
  var T = normalize(vec3f(-R * sin(ta), 6.6 * cos(3. * ta + ph), R * .6 * cos(ta))) * sign(i.b.y);
  var S = normalize(cross(vec3f(0., 1., 0.), T)); var Up = cross(T, S);
  let off = S * ((h.y - .5) * 5. + sin(t * .6 + s * 40.) * .5) + Up * ((h.z - .5) * 3.2 + cos(t * .5 + s * 31.) * .4);
  var fp = P + off;
  var eatSc = 1.;
  if (g.funnel.w > .02) {
    let fdv = g.funnel.xyz - fp;
    let fdd = length(fdv);
    let pull = g.funnel.w * ss(8., .8, fdd);
    if (pull > .001) {
      let sw = normalize(cross(vec3f(0., 1., 0.), fdv) + vec3f(.001, 0., 0.));
      fp = mix(fp, g.funnel.xyz + sw * min(fdd * .25, .6), pull * .82);
      T = normalize(mix(T, fdv / max(fdd, .05), pull * .85));
      S = normalize(cross(vec3f(0., 1., 0.), T) + vec3f(.001, 0., 0.));
      Up = cross(T, S);
      eatSc = ss(.18, 1.1, fdd);
    }
  }
  let fd = length(fp - g.cam.xyz);
  if ((LOW || g.mis.w > 2.5) && (fd > 45. || dot(fp - g.cam.xyz, g.fwd.xyz) < -3.)) { o.cp = vec4f(0., 0., 2., 1.); return o; }
  let fsc = select(1., ss(45., 30., fd), LOW || g.mis.w > 2.5) * eatSc;
  var l = i.p * i.b.z * (.75 + .5 * h.z) * fsc;
  l.z += sin(t * 9. + s * 50. + l.x * 5.) * .22 * (.25 * i.b.z - l.x);
  let w = fp + T * l.x + Up * l.y + S * l.z;
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = T * i.n.x + Up * i.n.y + S * i.n.z; o.op = i.p; o.sd = s;
  o.lt = shadow1(w);
  return o;
}
@fragment fn fsFish(i: VO) -> @location(0) vec4f {
  let n = normalize(i.n); let L = g.sun.xyz; let V = normalize(g.cam.xyz - i.wp);
  let z = zone(i.wp); let vv = vol(i.wp);
  var alb = mix(vec3f(.50, .68, .80), vec3f(.10, .22, .40), ss(-.05, .2, i.op.y));
  alb = mix(alb, vec3f(.95, .8, .3), step(.86, fract(i.sd * 7.7)) * .6);
  let E = sunE(i.wp.y, z) * i.lt;
  var c = alb * (E * (.25 + .75 * sat(dot(n, L))) + amb(i.wp, n, vv.g, z) * 1.3);
  c += E * pow(sat(dot(n, normalize(V + L))), 24.) * 1.6 + vec3f(.3, .6, .7) * pow(1. - sat(dot(n, V)), 3.) * .25 * vv.g;
  if (LOW) { return fin(fogFast(c, i.wp, z, vv.g)); }
  return fin(fog(c, i.wp, z));
}
@vertex fn vsManta(i: VI) -> VO {
  var o: VO;
  let t = g.cam.w; let R = i.a.w; let sz = i.b.z;
  let ta = t * i.b.y + i.b.x;
  let P = i.a.xyz + vec3f(R * cos(ta), 2.5 * sin(2. * ta + i.b.w), R * .75 * sin(ta));
  let T = normalize(vec3f(-R * sin(ta), 5. * cos(2. * ta + i.b.w) * 1., R * .75 * cos(ta))) * sign(i.b.y);
  var S = normalize(cross(vec3f(0., 1., 0.), T)); var Up = cross(T, S);
  let bank = -.28 * sign(i.b.y);
  let S2 = S * cos(bank) + Up * sin(bank); Up = Up * cos(bank) - S * sin(bank); S = S2;
  let u = i.n.w; let au = abs(u);
  let fp = t * 1.25 + i.b.w * 5. - au * 1.2;
  let amp = .36 * pow(au, 1.6);
  var l = i.p;
  l.y += amp * sin(fp) - .1 * sin(t * 1.25 + i.b.w * 5.);
  let tail = ss(-.5, -1.9, l.z) * step(au, .001);
  l.x += tail * sin(t * .8 + l.z * 2.) * .12;
  let sl = (.576 * pow(au, .6) * sin(fp) - .43 * pow(au, 1.6) * cos(fp)) * sign(u);
  let ln = normalize(vec3f(i.n.x - sl * i.n.y, i.n.y + sl * i.n.x, i.n.z));
  let w = P + (S * l.x + Up * l.y + T * l.z) * sz;
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = S * ln.x + Up * ln.y + T * ln.z; o.op = i.p; o.sd = i.b.w;
  o.lt = 1.;
  return o;
}
@fragment fn fsManta(i: VO) -> @location(0) vec4f {
  let dist = length(i.wp - g.cam.xyz);
  var ca = vec3f(caus2(i.wp, dist)); if (!LOW) { ca = caus(i.wp, dist); }
  let tx = textureSample(tD, sR, i.op.xz * .9 + i.sd);
  let n = normalize(i.n + (vec3f(tx.r, 0., tx.g) - vec3f(.5, 0., .5)) * .5); let L = g.sun.xyz; let V = normalize(g.cam.xyz - i.wp);
  let z = zone(i.wp); let vv = vol(i.wp);
  let top = ss(-.2, .25, normalize(i.n).y);
  let au = abs(i.op.x);
  let gill = ss(.25, .0, abs(au - .13) * 8.) * ss(.04, .12, i.op.z) * ss(.34, .26, i.op.z) * ss(.2, .8, sin(i.op.z * 110.));
  var belly = vec3f(.13, .17, .21) * (.6 + .6 * tx.b) * (1. - .7 * gill);
  belly = mix(belly, vec3f(.05, .08, .11), sat(ss(.45, .9, au + tx.a * .35) + ss(-.1, -.4, i.op.z + tx.b * .2) * .7));
  var back = vec3f(.04, .065, .10) + vec3f(.10, .16, .2) * ss(.5, .75, tx.a);
  back = mix(back, vec3f(.36, .46, .52), ss(.25, .0, abs(au - .26) * 3.5 + abs(i.op.z - .12) * 5.) * .8);
  var alb = mix(belly, back, top);
  let E = sunE(i.wp.y, z);
  let ndv = sat(dot(n, V));
  let ir = .5 + .5 * cos(TAU * (vec3f(0., .33, .67) + ndv * 1.1 + tx.a * 1.5 + .55));
  let fillN = vec3f(n.x, abs(n.y) * .55 + .25, n.z);
  var c = alb * (E * sat(dot(n, L)) * (.3 + ca) + amb(i.wp, fillN, vv.g, z) * 1.1 + side(i.wp, n, 1., z) * .8);
  c += ir * vec3f(.35, .16, .6) * (.07 + .22 * tx.b) * (.4 + E.g * .2 * ca.g) * (1. - top * .3);
  c += E * pow(sat(dot(n, normalize(V + L))), 30.) * .5 * (.3 + ca);
  let sky = amb(i.wp, vec3f(0., 1., 0.), vv.g, z);
  c += alb * sky * ca * .45 * (1. - top) + sky * pow(1. - ndv, 3.) * .35;
  return fin(fog(c, i.wp, z));
}

// ---------------------------------------------------------------- orca whale
@vertex fn vsOrca(i: VI) -> VO {
  var o: VO;
  let t = g.cam.w; let R = i.a.w; let sz = i.b.z;
  let ta = t * i.b.y + i.b.x;
  let P = i.a.xyz + vec3f(R * cos(ta), 2.0 * sin(2. * ta + i.b.w), R * .75 * sin(ta));
  let T = normalize(vec3f(-R * sin(ta), 4. * cos(2. * ta + i.b.w), R * .75 * cos(ta))) * sign(i.b.y);
  var S = normalize(cross(vec3f(0., 1., 0.), T)); var Up = cross(T, S);
  let bank = -.18 * sign(i.b.y);
  let S2 = S * cos(bank) + Up * sin(bank); Up = Up * cos(bank) - S * sin(bank); S = S2;
  let wgt = i.n.w;
  let ph = t * 2.6 + i.b.w * 6.28 - wgt * 3.2;
  var l = i.p;
  l.y += sin(ph) * wgt * .22;
  let sl = -cos(ph) * wgt * .42;
  let ln = normalize(vec3f(i.n.x, i.n.y - sl * i.n.z, i.n.z + sl * i.n.y));
  let w = P + (S * l.x + Up * l.y + T * l.z) * sz;
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = S * ln.x + Up * ln.y + T * ln.z; o.op = i.p; o.sd = i.b.w;
  o.lt = 1.;
  return o;
}
@fragment fn fsOrca(i: VO) -> @location(0) vec4f {
  let dist = length(i.wp - g.cam.xyz);
  var ca = vec3f(caus2(i.wp, dist)); if (!LOW) { ca = caus(i.wp, dist); }
  let tx = textureSample(tD, sR, i.op.xz * .85 + i.sd);
  let tx2 = textureSample(tD, sR, i.op.zy * 2.1 - i.sd * 1.7);
  // smooth taut wet skin with very subtle micro-variation
  let n = normalize(i.n + (vec3f(tx.r, 0., tx.g) - vec3f(.5, 0., .5)) * .12);
  let L = g.sun.xyz; let V = normalize(g.cam.xyz - i.wp);
  let z = zone(i.wp); let vv = vol(i.wp);
  let p = i.op; let ax = abs(p.x);

  // --- anatomical masks (matched to meshOrca)
  // keep pectoral flippers solid black
  let isPec = ss(.18, .25, ax) * ss(.55, .38, p.z) * ss(-.08, .06, p.z) * ss(.02, -.08, p.y);
  // keep dorsal fin solid black
  let isDorsal = ss(.16, .24, p.y) * ss(.14, -.02, p.z) * ss(-.38, -.20, p.z);

  // 1. White chin & belly (narrows slightly between flippers, runs from jaw to tail stock)
  let bellyW = mix(.14, .09, ss(.55, .25, p.z) * ss(-.10, .18, p.z));
  let belly = ss(.02, -.06, p.y + .035 * ss(.4, 1.05, p.z)) * ss(bellyW + .04, bellyW - .02, ax) * ss(-0.82, -.55, p.z) * ss(1.08, .92, p.z);

  // 2. Iconic upward-sweeping white flank/loin patch
  let fz = (p.z + .42) * 1.35;
  let fy = (p.y + .01 - .14 * ss(-.20, -.68, p.z)) * 2.4;
  let flank = ss(.36, .24, length(vec2f(fz, fy))) * ss(.06, .13, ax) * ss(-.08, .02, p.y + .09);

  // 3. Elongated tilted white eye patch (above & behind the eye)
  let ez = (p.z - .72) * 1.1;
  let ey = (p.y - .045 - (p.z - .72) * .12) * 3.1;
  let eyePatch = ss(.20, .13, length(vec2f(ez, ey))) * ss(.11, .17, ax);

  // 4. Feathered ash-grey saddle patch behind the dorsal fin
  let sz = (p.z + .34) * 1.45;
  let sy = (ax - .02) * 2.1;
  let saddle = ss(.34, .14, length(vec2f(sz, sy)) + (tx.a - .5) * .12) * ss(.02, .12, p.y) * (1. - isDorsal);

  // 5. White underside of tail flukes with crisp dark trailing/leading margin
  let flukeMask = ss(-.94, -1.04, p.z) * ss(.0, -.045, p.y) * ss(-.1, -.55, normalize(i.n).y);
  let flukeMargin = ss(.48, .34, ax) * ss(-1.32, -1.16, p.z) * ss(-.98, -1.06, p.z);
  let flukeWhite = flukeMask * flukeMargin;

  // 6. Subtle pale rake marks / social scars on upper flanks
  let scar = ss(.76, .88, tx2.b) * ss(.62, .78, tx.a) * ss(-.04, .12, p.y) * .22;

  // 7. Dark eye (just in front of/below the white eye patch)
  let eye = ss(.028, .012, length(vec2f(p.z - .87, p.y - .015))) * ss(.12, .18, ax);

  // --- compose realistic wet skin albedo
  var alb = vec3f(.016, .022, .032) * (.88 + .24 * tx.b);
  alb = mix(alb, vec3f(.25, .30, .34) * (.9 + .2 * tx.a), saddle * .62);
  let whiteMask = sat((belly + flank + eyePatch + flukeWhite) * (1. - isPec) * (1. - isDorsal));
  let whiteCol = vec3f(.86, .89, .91) * (.92 + .12 * tx.b);
  alb = mix(alb, whiteCol, whiteMask);
  alb += vec3f(.18, .21, .24) * scar * (1. - whiteMask);
  alb = mix(alb, vec3f(.005, .007, .01), eye);

  // --- underwater lighting: crisp caustics, seafloor bounce, dual-lobe wet specular
  let E = sunE(i.wp.y, z);
  let ndl = sat(dot(n, L));
  let ndv = sat(dot(n, V));
  let H = normalize(V + L);
  let ndh = sat(dot(n, H));
  let fillN = vec3f(n.x, abs(n.y) * .55 + .25, n.z);

  var c = alb * (E * ndl * (.28 + ca * 1.15) + amb(i.wp, fillN, vv.g, z) * 1.15 + side(i.wp, n, 1., z) * .75);
  // subtle seafloor caustic bounce onto white belly & fluke undersides
  let under = ss(.1, -.6, n.y);
  let sky = amb(i.wp, vec3f(0., 1., 0.), vv.g, z);
  c += alb * sky * (.35 + ca * .45) * under * .45;

  // dual-lobe wet skin specular (broad rubbery sheen + tight sun glint)
  let specTight = pow(ndh, 72.) * 1.15;
  let specBroad = pow(ndh, 14.) * .18;
  c += E * (specTight + specBroad) * (.35 + ca * .85) * (1. - whiteMask * .35);

  // grazing-angle water/sky Fresnel reflection
  let fres = pow(1. - ndv, 3.2);
  c += sky * fres * (.42 + .18 * (1. - whiteMask));

  if (LOW) { return fin(fogFast(c, i.wp, z, vv.g)); }
  return fin(fog(c, i.wp, z));
}

// ---------------------------------------------------------------- hammerhead shark
@vertex fn vsHammerhead(i: VI) -> VO {
  var o: VO;
  let t = g.cam.w; let R = i.a.w; let sz = i.b.z;
  let ta = t * i.b.y + i.b.x;
  let P = i.a.xyz + vec3f(R * cos(ta), 1.6 * sin(2. * ta + i.b.w), R * .75 * sin(ta));
  let T = normalize(vec3f(-R * sin(ta), 3.2 * cos(2. * ta + i.b.w), R * .75 * cos(ta))) * sign(i.b.y);
  var S = normalize(cross(vec3f(0., 1., 0.), T)); var Up = cross(T, S);
  let bank = -.24 * sign(i.b.y);
  let S2 = S * cos(bank) + Up * sin(bank); Up = Up * cos(bank) - S * sin(bank); S = S2;
  let wgt = i.n.w;
  let ph = t * 4.2 + i.b.w * 6.28 - wgt * 4.0;
  var l = i.p;
  // lateral S-wave + subtle head counter-sway
  l.x += sin(ph) * wgt * .24 - sin(t * 4.2 + i.b.w * 6.28) * (1. - wgt) * .03;
  let sl = -cos(ph) * wgt * .48;
  let ln = normalize(vec3f(i.n.x - sl * i.n.z, i.n.y, i.n.z + sl * i.n.x));
  let w = P + (S * l.x + Up * l.y + T * l.z) * sz;
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = S * ln.x + Up * ln.y + T * ln.z; o.op = i.p; o.sd = i.b.w;
  o.lt = 1.;
  return o;
}
@fragment fn fsHammerhead(i: VO) -> @location(0) vec4f {
  let dist = length(i.wp - g.cam.xyz);
  var ca = vec3f(caus2(i.wp, dist)); if (!LOW) { ca = caus(i.wp, dist); }
  let tx = textureSample(tD, sR, i.op.xz * 1.4 + i.sd);
  let n = normalize(i.n + (vec3f(tx.r, 0., tx.g) - vec3f(.5, 0., .5)) * .25);
  let L = g.sun.xyz; let V = normalize(g.cam.xyz - i.wp);
  let z = zone(i.wp); let vv = vol(i.wp);
  let p = i.op; let ax = abs(p.x);
  // countershaded olive-slate back to pale belly + dark eyes at cephalofoil tips
  let top = ss(-.06, .06, p.y);
  var alb = mix(vec3f(.56, .62, .64), vec3f(.14, .19, .22) * (.85 + .3 * tx.b), top);
  let gill = ss(.05, .0, abs(p.y)) * ss(.42, .48, p.z) * ss(.72, .66, p.z) * ss(.3, .85, sin(p.z * 95.));
  alb *= 1. - .45 * gill;
  let eye = ss(.05, .02, length(vec2f(ax - .43, p.z - .90)));
  alb = mix(alb, vec3f(.01, .015, .02), eye);
  let E = sunE(i.wp.y, z);
  let fillN = vec3f(n.x, abs(n.y) * .55 + .25, n.z);
  var c = alb * (E * sat(dot(n, L)) * (.3 + ca) + amb(i.wp, fillN, vv.g, z) * 1.15 + side(i.wp, n, 1., z) * .8);
  c += E * pow(sat(dot(n, normalize(V + L))), 32.) * .45 * (.3 + ca);
  c += amb(i.wp, vec3f(0., 1., 0.), vv.g, z) * pow(1. - sat(dot(n, V)), 3.) * .3;
  if (LOW) { return fin(fogFast(c, i.wp, z, vv.g)); }
  return fin(fog(c, i.wp, z));
}

// ---------------------------------------------------------------- big axolotl
@vertex fn vsAxolotl(i: VI) -> VO {
  var o: VO;
  let t = g.cam.w; let R = i.a.w; let sz = i.b.z;
  let ta = t * i.b.y + i.b.x;
  let P = i.a.xyz + vec3f(R * cos(ta), 1.8 * sin(2. * ta + i.b.w), R * .75 * sin(ta));
  let T = normalize(vec3f(-R * sin(ta), 3.6 * cos(2. * ta + i.b.w), R * .75 * cos(ta))) * sign(i.b.y);
  var S = normalize(cross(vec3f(0., 1., 0.), T)); var Up = cross(T, S);
  let bank = -.15 * sign(i.b.y);
  let S2 = S * cos(bank) + Up * sin(bank); Up = Up * cos(bank) - S * sin(bank); S = S2;
  let wgt = i.n.w;
  let ph = t * 3.4 + i.b.w * 6.28 - wgt * 4.6;
  var l = i.p;
  l.x += sin(ph) * wgt * .26;
  // subtle feathery gill flutter
  let gill = ss(.20, .34, abs(i.p.x)) * ss(.34, .46, i.p.z) * ss(.72, .60, i.p.z);
  l.z += sin(t * 6.0 + i.b.w * 12. + abs(i.p.x) * 8.) * gill * .035;
  let sl = -cos(ph) * wgt * .5;
  let ln = normalize(vec3f(i.n.x - sl * i.n.z, i.n.y, i.n.z + sl * i.n.x));
  let w = P + (S * l.x + Up * l.y + T * l.z) * sz;
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = S * ln.x + Up * ln.y + T * ln.z; o.op = i.p; o.sd = i.b.w;
  o.lt = 1.;
  return o;
}
@fragment fn fsAxolotl(i: VO) -> @location(0) vec4f {
  let dist = length(i.wp - g.cam.xyz);
  var ca = vec3f(caus2(i.wp, dist)); if (!LOW) { ca = caus(i.wp, dist); }
  let tx = textureSample(tD, sR, i.op.xz * 1.15 + i.sd);
  let n = normalize(i.n + (vec3f(tx.r, 0., tx.g) - vec3f(.5, 0., .5)) * .08); let L = g.sun.xyz; let V = normalize(g.cam.xyz - i.wp);
  let z = zone(i.wp); let vv = vol(i.wp);
  let p = i.op; let ax = abs(p.x); let t = g.cam.w;

  // --- anatomical masks (matched to updated meshAxolotl)
  let gill = ss(.17, .26, ax) * ss(.24, .40, p.z) * ss(.66, .52, p.z) * ss(-.06, .02, p.y);
  let gillTip = ss(.28, .46, ax) * gill;
  let crest = ss(.04, .012, ax) * max(ss(.075, .14, p.y) * ss(.44, .32, p.z), ss(-.055, -.11, p.y) * ss(-.30, -.42, p.z));
  let belly = ss(.02, -.10, p.y);

  // pearlescent leucistic base: soft warm-cream underside -> blush-rose back
  var alb = mix(vec3f(.98, .88, .90), vec3f(.95, .66, .76), ss(-.06, .12, p.y) * (.72 + .28 * tx.b));
  alb = mix(alb, vec3f(1., .95, .94), belly * .45);

  // subtle golden-rose freckles along upper flanks & head
  let spNoise = fract(sin(dot(floor(p.xz * 26. + i.sd * 10.), vec2f(12.9898, 78.233))) * 43758.5453);
  let spots = step(.86, spNoise) * ss(-.01, .08, p.y) * (1. - gill) * ss(.92, .72, p.z);
  alb = mix(alb, vec3f(1., .76, .52), spots * .55);

  // rich coral-crimson gills & delicate translucent fin crest
  alb = mix(alb, mix(vec3f(.98, .20, .42), vec3f(1., .62, .45), gillTip), gill);
  alb = mix(alb, vec3f(1., .78, .86), crest * .65);

  // --- cute upturned smiley mouth (curves gently upward toward the cheeks)
  let mArcY = -.048 + .026 * ss(.02, .16, ax);
  let mArcZ = .955 - .11 * ss(.0, .18, ax);
  let mouth = ss(.015, .004, abs(p.y - mArcY)) * ss(.038, .010, abs(p.z - mArcZ)) * ss(.175, .135, ax) * ss(.80, .86, p.z);
  let cheekBlush = ss(.085, .01, length(vec2f(ax - .155, p.z - .81))) * ss(.04, -.04, p.y);
  alb = mix(alb, vec3f(1., .42, .56), cheekBlush * .45);
  alb = mix(alb, vec3f(.24, .06, .11), mouth * .92);

  // glossy dark bead eyes with a crisp white catchlight
  let eyeD = length(vec2f(ax - .172, p.z - .852));
  let eye = ss(.042, .022, eyeD) * ss(.035, .062, p.y);
  let eyeHl = ss(.014, .004, length(vec2f(ax - .164, p.z - .862))) * ss(.055, .072, p.y);
  alb = mix(alb, vec3f(.01, .012, .02), eye);
  alb = mix(alb, vec3f(1., .98, .96), eyeHl);

  // --- underwater lighting + subsurface scattering
  let E = sunE(i.wp.y, z);
  let ndv = sat(dot(n, V));
  let ndl = dot(n, L);
  let fillN = vec3f(n.x, abs(n.y) * .55 + .25, n.z);
  var c = alb * (E * sat(ndl) * (.3 + ca) + amb(i.wp, fillN, vv.g, z) * 1.25 + side(i.wp, n, 1., z) * .85);
  // warm fleshy subsurface wrap light
  let sss = pow(sat(-ndl * .5 + .5), 2.) * (1. - eye);
  c += vec3f(1., .45, .58) * sss * (E.g * .35 + .08) * (.55 + crest * .8 + gill * .6);

  // --- stunning organic bioluminescence (traveling pulse from gills down the crest & tail)
  let pulse = .65 + .35 * sin(t * 2.4 - p.z * 2.8 + i.sd * 6.28);
  let gillPulse = .72 + .28 * sin(t * 3.8 + ax * 9.0 + i.sd * 12.);
  let bioGill = mix(vec3f(1., .24, .48), vec3f(1., .74, .38), gillTip) * gill * (1.05 + .85 * gillTip) * gillPulse;
  let bioCrest = mix(vec3f(1., .38, .62), vec3f(.45, .95, .88), ss(.35, -1.25, p.z)) * crest * .78 * pulse;
  let bioSpots = vec3f(1., .82, .45) * spots * (.45 + .55 * pulse);
  // slimy wet-skin clearcoat reflection + dual-lobe gel specular
  let slime = 1. - gill * .8;
  let R = reflect(-V, n);
  let rim = pow(1. - ndv, 2.6);
  let fres = .04 + .96 * pow(1. - ndv, 3.2);
  let envR = amb(i.wp, R, vv.g, z) * 1.15 + side(i.wp, R, 1., z) * .45;
  let opal = mix(vec3f(1., .68, .82), vec3f(.62, .96, .92), rim);
  let ndh = sat(dot(n, normalize(V + L)));
  let specSlimy = (pow(ndh, 140.) * 2.2 + pow(ndh, 18.) * .42) * slime;

  c += bioGill + bioCrest + bioSpots;
  c += envR * fres * (.75 + .35 * ca) * slime;
  c += opal * rim * (.45 + .25 * pulse) * (1. - eye * .8);
  c += E * (specSlimy + pow(ndh, 90.) * 1.6 * eye) * (.4 + ca * .9);

  if (LOW) { return fin(fogFast(c, i.wp, z, vv.g)); }
  return fin(fog(c, i.wp, z));
}
`;

// ---------------------------------------------------------------- story cast: rays, hammerheads, orcas, spirit
// The film reuses the world's own animated meshes. An instance is
// (position, yaw), (scale, phase, speed, kind) and (tint, glow): the vertex shader
// flaps or swims it, and the fragment shader lights it with the scene's sun, fog,
// caustics and the story's own point lights, so the cast sits in the water.
const W_ACTOR = S_B + /*wgsl*/`
struct VI { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) b: vec4f, @location(4) c: vec4f, @location(5) d: vec4f };
struct VO {
  @builtin(position) cp: vec4f,
  @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) op: vec3f,
  @location(3) @interpolate(flat) kind: f32,
  @location(4) tint: vec3f,
  @location(5) @interpolate(flat) glow: f32,
  @location(6) sd: f32
};
@vertex fn vs(i: VI) -> VO {
  var o: VO;
  let t = g.cam.w;
  let yaw = i.a.w; let sz = i.b.x; let ph = i.b.y * TAU; let spd = max(i.b.z, .3); let kind = i.b.w;
  let pitch = i.d.x; let bank = i.d.y;
  let aux = clamp(i.n.w, 0., 1.);
  var l = i.p;
  // the manta's area-weighted normals come out inward; turn them around (both solid 0 and ghost 8)
  var nn = select(i.n.xyz, -i.n.xyz, kind < .5 || kind > 7.5);
  var bob = sin(t * .9 + ph) * .04;
  if (kind < .5 || kind > 7.5) {
    // manta: exact match with world manta wing flap and normal tilt
    let au = clamp(abs(i.n.w), 0., 1.);
    let fp = t * 1.25 * spd + ph - au * 1.2;
    l.y += .36 * pow(au, 1.6) * sin(fp) - .1 * sin(t * 1.25 * spd + ph);
    let tail = ss(-.5, -1.9, l.z) * step(au, .001);
    l.x += tail * sin(t * .8 + l.z * 2.) * .12;
    let sl = (.576 * pow(au, .6) * sin(fp) - .43 * pow(au, 1.6) * cos(fp)) * sign(i.n.w);
    nn = normalize(vec3f(nn.x - sl * nn.y, nn.y + sl * nn.x, nn.z));
    bob = sin(t * .8 + ph) * .06;
  } else if (kind < 1.5) {
    // hammerhead: a lateral S-wave growing toward the caudal fin
    let w = pow(aux, 1.25);
    l.x += sin(t * spd * 3.3 + ph - w * 4.2) * w * .26;
    bob = sin(t * spd * 1.5 + ph) * .025;
  } else if (kind < 2.5) {
    // orca: a slow vertical undulation of the spine and flukes
    let w = pow(aux, 1.4);
    l.y += sin(t * spd * 1.9 + ph - w * 3.5) * w * .17;
    bob = sin(t * spd * 1.1 + ph) * .05;
  } else if (kind < 3.5) {
    // axolotl: salamander tail sweep + feathery gill flutter
    let w = pow(aux, 1.35);
    l.x += sin(t * spd * 3.0 + ph - w * 4.4) * w * .20;
    l.z += sin(t * 5.2 + ph + abs(i.p.x) * 8.) * ss(.20, .34, abs(i.p.x)) * .02;
    bob = sin(t * 1.4 + ph) * .03;
  } else if (kind < 5.5) {
    // marker geometry (quest rings and motes): no swimming, just a slow pulse
    bob = 0.;
  } else {
    // VR manta ray hands / cephalic scoop fins
    let au = clamp(abs(i.n.w), 0., 1.);
    l.y += sin(t * 2.1 + l.z * 4.5 + ph) * .018 * au;
    bob = 0.;
  }
  l.y += bob;
  // local bank (around +z), then pitch (+z nose up toward +y), then yaw (around +y)
  let cb = cos(bank); let sb = sin(bank);
  let cp = cos(pitch); let sp = sin(pitch);
  let cy = cos(yaw); let sy = sin(yaw);
  let x1 = l.x * cb - l.y * sb; let y1 = l.x * sb + l.y * cb;
  let y2 = y1 * cp + l.z * sp; let z2 = l.z * cp - y1 * sp;
  let w = i.a.xyz + vec3f(cy * x1 + sy * z2, y2, -sy * x1 + cy * z2) * sz;
  let nx1 = nn.x * cb - nn.y * sb; let ny1 = nn.x * sb + nn.y * cb;
  let ny2 = ny1 * cp + nn.z * sp; let nz2 = nn.z * cp - ny1 * sp;
  let n = normalize(vec3f(cy * nx1 + sy * nz2, ny2, -sy * nx1 + cy * nz2));
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = n; o.op = i.p;
  o.kind = kind; o.tint = i.c.rgb; o.glow = i.c.w; o.sd = ph;
  return o;
}
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let n = normalize(i.n);
  let V = normalize(g.cam.xyz - i.wp);
  let L = g.sun.xyz;
  let dist = length(i.wp - g.cam.xyz);
  var ca = vec3f(caus2(i.wp, dist)); if (!LOW) { ca = caus(i.wp, dist); }
  let z = zone(i.wp); let vv = vol(i.wp);
  let E = sunE(i.wp.y, z) * (.55 + .45 * shadow1(i.wp));
  let p = i.op; let ax = abs(p.x); let kind = i.kind;
  let tx = textureSample(tD, sR, p.xz * .9 + i.sd);
  var alb = vec3f(.35, .55, .55);
  var gloss = .5;
  var isManta = false;
  var outC = vec3f(0.);
  if (kind > 3.5 && kind < 5.5) {
    // quest rings and motes: pure emissive, soft rim, gentle pulse
    let rim = pow(1. - sat(abs(dot(n, V))), 1.4);
    let pulse = .78 + .22 * sin(g.cam.w * 3.1 + i.sd * 6.28);
    outC = i.tint * (1.15 + .85 * rim) * pulse * (1. + .7 * i.glow);
    if (kind > 4.5) { outC *= 1.35; outC += i.tint * .22; }
  } else {
  if (kind < .5 || kind > 5.5) {
    // manta ray (world-accurate dark dorsal + shoulder chevrons + gill-slit belly) & VR manta hands
    isManta = true;
    let top = ss(-.2, .25, select(n.y, clamp(i.op.y * 40., -1., 1.), kind > 5.5));
    let gill = ss(.25, .0, abs(ax - .13) * 8.) * ss(.04, .12, p.z) * ss(.34, .26, p.z) * ss(.2, .8, sin(p.z * 110.));
    var belly = vec3f(.13, .17, .21) * (.6 + .6 * tx.b) * (1. - .7 * select(0., gill, kind < .5));
    belly = mix(belly, vec3f(.05, .08, .11), sat(ss(.45, .9, ax + tx.a * .35) + ss(-.1, -.4, p.z + tx.b * .2) * .7));
    var back = vec3f(.04, .065, .10) + vec3f(.10, .16, .2) * ss(.5, .75, tx.a);
    let chev = select(0., ss(.25, .0, abs(ax - .26) * 3.5 + abs(p.z - .12) * 5.) * .8, kind < .5);
    back = mix(back, vec3f(.36, .46, .52), chev);
    alb = mix(belly, back, top);
    gloss = .8;
  } else if (kind < 1.5) {
    // hammerhead: slate back, pale belly, dark eyes at the foil tips
    let top = ss(-.07, .07, p.y);
    alb = mix(vec3f(.52, .58, .60), vec3f(.12, .17, .20) * (.9 + .2 * ss(.3, .8, sin(p.z * 40.) * .5 + .5)), top);
    let eye = ss(.055, .025, length(vec2f(ax - .44, p.z - .94)));
    alb = mix(alb, vec3f(.008, .012, .016), eye);
    let gill = ss(.015, .0, abs(p.y)) * ss(.40, .46, p.z) * ss(.74, .68, p.z) * ss(.3, .8, sin(p.z * 90.));
    alb *= 1. - .35 * gill;
    gloss = .9;
  } else if (kind < 2.5) {
    // orca: black above, white chin, flank and eye patch, grey saddle behind the fin
    let bellyW = mix(.13, .085, ss(.55, .25, p.z) * ss(-.10, .18, p.z));
    let belly = ss(.02, -.06, p.y + .035 * ss(.4, 1.05, p.z)) * ss(bellyW + .05, bellyW - .02, ax) * ss(-.82, -.55, p.z) * ss(1.08, .92, p.z);
    let fz = (p.z + .42) * 1.35; let fy = (p.y + .01 - .14 * ss(-.20, -.68, p.z)) * 2.4;
    let flank = ss(.36, .24, length(vec2f(fz, fy))) * ss(.06, .13, ax) * ss(-.08, .02, p.y + .09);
    let ez = (p.z - .72) * 1.1; let ey = (p.y - .045 - (p.z - .72) * .12) * 3.1;
    let eyePatch = ss(.20, .13, length(vec2f(ez, ey))) * ss(.11, .17, ax);
    let sz2 = (p.z + .34) * 1.45; let sy2 = (ax - .02) * 2.1;
    let saddle = ss(.34, .14, length(vec2f(sz2, sy2))) * ss(.02, .12, p.y) * (1. - ss(.16, .24, p.y) * ss(.14, -.02, p.z));
    alb = vec3f(.014, .020, .030) * (.9 + .2 * ss(.2, .8, sin(p.z * 20.) * .5 + .5));
    alb = mix(alb, vec3f(.24, .29, .33), saddle * .55);
    alb = mix(alb, vec3f(.86, .89, .91), sat(belly + flank + eyePatch));
    let eye = ss(.028, .012, length(vec2f(p.z - .87, p.y - .015))) * ss(.12, .18, ax);
    alb = mix(alb, vec3f(.005, .007, .01), eye);
    gloss = 1.4;
  } else {
    // axolotl spirit: cream-rose body, coral gills and a soft bioluminescent crest
    let gill = ss(.17, .26, ax) * ss(.24, .40, p.z) * ss(.66, .52, p.z) * ss(-.06, .02, p.y);
    let crest = ss(.04, .012, ax) * max(ss(.075, .14, p.y) * ss(.44, .32, p.z), ss(-.055, -.11, p.y) * ss(-.30, -.42, p.z));
    alb = mix(vec3f(.96, .80, .84), vec3f(.98, .60, .72), ss(-.06, .12, p.y));
    alb = mix(alb, vec3f(1., .36, .55), gill);
    let eye = ss(.042, .022, length(vec2f(ax - .172, p.z - .852))) * ss(.035, .062, p.y);
    alb = mix(alb, vec3f(.01, .012, .02), eye);
    gloss = 1.1;
  }
  let ndl = sat(dot(n, L)); let ndv = sat(dot(n, V));
  let fillN = vec3f(n.x, abs(n.y) * .55 + .25, n.z);
  var c = alb * (E * ndl * (.3 + ca) + amb(i.wp, fillN, vv.g, z) * 1.15 + side(i.wp, n, 1., z) * .8);
  // the story's own lights: cyan spirit in the abyss, gold in the dream
  c += pLight(i.wp, n) * (alb * 1.15 + .03);
  let H = normalize(V + L);
  let ndh = sat(dot(n, H));
  c += E * (pow(ndh, 46.) * (.25 + gloss) + pow(ndh, 12.) * .06) * (.4 + ca);
  let rim = pow(1. - ndv, 2.8);
  c += (amb(i.wp, reflect(-V, n), vv.g, z) * .65 + wcol(z) * .10) * rim * (.25 + .35 * gloss);
  if (isManta) {
    let ir = .5 + .5 * cos(TAU * (vec3f(0., .33, .67) + ndv * 1.1 + i.sd * .2 + .55));
    c += ir * vec3f(.32, .15, .58) * (.08 + .16 * rim) * (.4 + E.g * .2);
  }
  if (kind > 2.5 && kind < 3.5) { c += vec3f(.22, .85, .82) * (.06 + .12 * rim); }
  c *= i.tint;
  if (i.glow > .001) { c += i.tint * i.glow * (.22 + .55 * rim) * select(.35, 1.0, kind > 2.5); }
  outC = c;
  }
  if (LOW) { return fin(fogFast(outC, i.wp, z, vv.g)); }
  return fin(fog(outC, i.wp, z));
}
@fragment fn fsGhost(i: VO) -> @location(0) vec4f {
  let n = normalize(i.n);
  let V = normalize(g.cam.xyz - i.wp);
  let z = zone(i.wp); let vv = vol(i.wp);
  let dist = length(i.wp - g.cam.xyz);
  var ca = vec3f(caus2(i.wp, dist)); if (!LOW) { ca = caus(i.wp, dist); }
  let p = i.op; let ax = abs(p.x);
  let tx = textureSample(tD, sR, p.xz * .9 + i.sd + vec2f(0., g.cam.w * .06));
  let ndv = sat(abs(dot(n, V)));
  let rim = pow(1. - ndv, 1.75);
  let chev = ss(.26, .0, abs(ax - .26) * 3.5 + abs(p.z - .12) * 5.) * .8;
  let gill = ss(.25, .0, abs(ax - .13) * 8.) * ss(.04, .12, p.z) * ss(.34, .26, p.z) * ss(.2, .8, sin(p.z * 110.));
  let ir = .5 + .5 * cos(TAU * (vec3f(.08, .38, .72) + ndv * .9 + g.cam.w * .14 + tx.a * .6));
  var c = mix(vec3f(.36, .82, .98), vec3f(.86, .96, 1.0), rim * .75 + chev * .6);
  c += ir * vec3f(.42, .68, 1.0) * (.32 + .45 * rim);
  c += vec3f(.55, .95, 1.0) * (ca * .35 + rim * (1.05 + .55 * i.glow) + chev * .45);
  c *= i.tint;
  let pulse = .92 + .08 * sin(g.cam.w * 2.6 + p.z * 3.5);
  let alpha = clamp((.18 + .54 * rim + .15 * chev + .09 * gill + .06 * tx.b) * pulse, .15, .80);
  if (LOW) { return finA(fogFast(c, i.wp, z, vv.g), alpha); }
  return finA(fog(c, i.wp, z), alpha);
}
`;

// ---------------------------------------------------------------- water surface seen from below
const W_SURF = S_B + /*wgsl*/`
struct VO { @builtin(position) cp: vec4f, @location(0) wp: vec3f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {
  var o: VO;
  let p = vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.;
  o.wp = vec3f(g.cam.x + p.x * 900., 0., g.cam.z + p.y * 900.);
  o.cp = g.vp * vec4f(o.wp, 1.);
  return o;
}
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let v = i.wp - g.cam.xyz; let d = length(v); let V = v / d;
  let fl = ss(260., 60., d);
  var s = textureSample(tW, sR, i.wp.xz / 13.).ba + textureSample(tW, sR, i.wp.zx / 4.7 + .2).ba * .7;
  if (!LOW) { s += textureSample(tW, sR, i.wp.xz / 37. + .6).ba * .8; }
  s *= fl;
  let n = normalize(vec3f(-s.x * .8, -1., -s.y * .8));
  let ci = sat(dot(V, -n));
  let k = 1. - 1.769 * (1. - ci * ci);
  let win = ss(0., .22, k);
  let rr = refract(V, n, 1.33);
  let sd = max(dot(rr, g.sun.xyz), 0.);
  let f1 = 1. - sqrt(max(k, 0.)); let f2 = f1 * f1; let fr = f2 * f2 * f1;
  var sp = 0.;
  if (LOW) { let s2 = sd * sd; let s4 = s2 * s2; let s8 = s4 * s4; let s64 = s8 * s8 * s8 * s8; sp = s64 * 1.3 + s64 * s64 * s64 * 12.; }
  else { sp = pow(sd, 60.) * 1.3 + pow(sd, 500.) * 12.; }
  let sky = (vec3f(.30, .78, 1.) * 1.3 * clamp(1. + 3.8 * (s.x * .6 - s.y * .8), .25, 3.) + vec3f(1., .95, .85) * sp) * (1. - fr);
  let z = zone(i.wp);
  let R = reflect(V, n);
  let refl = fogIn(i.wp, R, 300., z, g.sun.xyz) * 1.15;
  let c = mix(refl, sky, win);
  if (LOW) { return fin(fogFast(c, i.wp, z, .75)); }
  return fin(fog(c, i.wp, z));
}
// behind everything: where no terrain is drawn (it stops at ~240 m) the water looks as it does at that distance
@vertex fn vsB(@builtin(vertex_index) i: u32) -> VO {
  var o: VO;
  let p = vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.;
  let pp = p + g.vpo.zw;
  o.wp = g.cam.xyz + g.fwd.xyz + g.right.xyz * (pp.x * g.right.w) + g.up.xyz * (pp.y * g.up.w);
  o.cp = vec4f(p, 1e-5, 1.);
  return o;
}
@fragment fn fsB(i: VO) -> @location(0) vec4f {
  let bd = select(240., 115., LOW || g.mis.w > 2.5);
  let p = g.cam.xyz + normalize(i.wp - g.cam.xyz) * bd;
  let bz = zone(p);
  if (LOW) { return fin(fogFast(vec3f(0.), p, bz, .7)); }
  return fin(fog(vec3f(0.), p, bz));
}
`;

// ---------------------------------------------------------------- sprites: bubbles (alpha) and drifting particles (additive)
const W_SPR = S_B + /*wgsl*/`
struct VO { @builtin(position) cp: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) pr: vec4f, @location(2) wp: vec3f };
fn quad(i: u32) -> vec2f { return vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.; }
@vertex fn vsBub(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> VO {
  var o: VO; let q = quad(vi); let t = g.cam.w;
  let life = fract(t * b.y / b.z + b.x);
  let h = life * b.z;
  var p = a.xyz + vec3f(0., h, 0.);
  let wob = b.w * (.3 + h * .035);
  p.x += sin(t * 1.7 + b.x * 50. + h * .6) * wob + sin(h * .13 + b.x * 9.) * b.w * 2.;
  p.z += cos(t * 1.3 + b.x * 33. + h * .5) * wob + cos(h * .11 + b.x * 7.) * b.w * 2.;
  let sz = a.w * (.55 + .7 * life) * ss(0., .03, life) * ss(0., -1.2, p.y);
  let w = p + (g.right.xyz * q.x + g.up.xyz * q.y) * sz;
  o.cp = g.vp * vec4f(w, 1.); o.uv = q; o.wp = p;
  o.pr = vec4f(b.x, sz, shadow1(p), 0.);
  return o;
}
@fragment fn fsBub(i: VO) -> @location(0) vec4f {
  let t = g.cam.w;
  let an = atan2(i.uv.y, i.uv.x + 1e-4);
  let big = ss(.04, .22, i.pr.y);
  let r = length(i.uv) / (.9 + big * .05 * sin(an * 3. + t * 5. + i.pr.x * 40.) + big * .02 * sin(an * 5. - t * 7.));
  let aa = fwidth(r) * 1.5;
  let disc = 1. - ss(1. - aa, 1., r);
  let rim = ss(.55, .98, r);
  let hl = ss(.34, .0, length(i.uv - vec2f(-.36, .42))) + .5 * ss(.2, .0, length(i.uv - vec2f(.4, -.42)));
  let z = zone(i.wp);
  let E = sunE(i.wp.y, z) * (.25 + .75 * i.pr.z);
  let hi = fogIn(i.wp, vec3f(0., 1., 0.), 80., z, g.sun.xyz) * 1.5;
  let lo = fogIn(i.wp, vec3f(0., -1., 0.), 80., z, g.sun.xyz);
  var c = mix(lo, hi, ss(-.5, .8, i.uv.y + rim * .4)) * (.5 + 1.2 * rim) + E * hl * 1.6;
  var al = disc * sat(.03 + rim * rim * rim * .9 + hl);
  let v = i.wp - g.cam.xyz; let d = length(v);
  let T = exp(-SIG.g * d) * ss(1.2, 3., d);
  c = c * T + fogIn(g.cam.xyz, v / d, d, z, g.sun.xyz) * (1. - T);
  al *= mix(.35, 1., T);
  if (g.mis.w > 2.5) { return vec4f(pow(max(tmap(c * g.mis.x), vec3f(0.)), vec3f(1. / 2.2)) * al, al); }
  return vec4f(min(max(c * al, vec3f(0.)), vec3f(20.)), al);
}
@vertex fn vsSnow(@builtin(vertex_index) vi: u32, @location(0) a: vec4f) -> VO {
  var o: VO; let q = quad(vi); let t = g.cam.w;
  let B = select(44., 28., LOW || g.mis.w > 2.5);
  var p = a.xyz * B + vec3f(t * .22, t * .05, t * .13) + .5 * vec3f(sin(t * .3 + a.x * 60.), sin(t * .23 + a.y * 50.), cos(t * .27 + a.z * 70.));
  p = g.cam.xyz + (fract((p - g.cam.xyz) / B + .5) - .5) * B;
  let d = length(p - g.cam.xyz);
  let sz = (.012 + .045 * a.w * a.w * a.w);
  let w = p + (g.right.xyz * q.x + g.up.xyz * q.y) * max(sz, d * .0011);
  o.cp = g.vp * vec4f(w, 1.); o.uv = q; o.wp = p;
  let fade = ss(B * .5, B * .32, d) * ss(.6, 2.5, d) * min(1., sz / (d * .0011)) * ss(-.3, -1.5, p.y);
  let tw = .6 + .4 * sin(t * (1. + a.w * 2.) + a.x * 100.);
  o.pr = vec4f(fade * tw, shadow1(p), a.w, d);
  return o;
}
@fragment fn fsSnow(i: VO) -> @location(0) vec4f {
  let r = length(i.uv);
  let m = ss(1., .2, r);
  let z = zone(i.wp);
  let c = (sunE(i.wp.y, z) * i.pr.y * .8 + amb(i.wp, vec3f(0., 1., 0.), 1., z) * .3) * mix(vec3f(1.), vec3f(.7, 1., .9), i.pr.z);
  let sc = c * m * m * i.pr.x * exp(-SIG.g * i.pr.w);
  if (g.mis.w > 2.5) { return vec4f(pow(max(tmap(sc * g.mis.x), vec3f(0.)), vec3f(1. / 2.2)) * .75, 0.); }
  return vec4f(min(max(sc, vec3f(0.)), vec3f(8.)), 0.);
}
`;

// ---------------------------------------------------------------- volumetric light shafts (half res)
const W_RAYS = S_G + W_FS + /*wgsl*/`
@group(0) @binding(0) var<uniform> g: G;
@group(0) @binding(1) var sR: sampler;
@group(0) @binding(2) var sS: sampler_comparison;
@group(0) @binding(3) var tSh: texture_depth_2d;
@group(0) @binding(4) var tW: texture_2d<f32>;
@group(0) @binding(5) var tDp: texture_depth${AA > 1 ? '_multisampled' : ''}_2d;
@group(0) @binding(6) var tV: texture_3d<f32>;
@group(0) @binding(7) var sC: sampler;
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let rs = g.mis.w;
  let sp = clamp(vec2i(g.vpo.xy + fc.xy * rs), vec2i(g.vpo.xy), vec2i(g.vpo.xy + g.out.zw) - 1);
  let dp = textureLoad(tDp, sp, 0);
  let uv = fc.xy * rs * g.out.xy;
  let nd = vec2f(uv.x * 2. - 1., 1. - uv.y * 2.) + g.vpo.zw;
  let rv = g.fwd.xyz + g.right.xyz * (nd.x * g.right.w) + g.up.xyz * (nd.y * g.up.w);
  let rl = length(rv); let rd = rv / rl;
  let zl = g.fwd.w / max(dp, 1e-6);
  var tm = min(zl * rl, 120.);
  if (rd.y > 1e-4) { tm = min(tm, -g.cam.y / rd.y); }
  let ro = g.cam.xyz; let sx = g.sun.xyz; let k = kd(g.sun.w); let sgz = sg(g.sun.w);
  let dt = tm / ${RAYN}.;
  let j = ign(fc.xy);
  var acc = vec3f(0.);
  for (var n = 0; n < ${RAYN}; n++) {
    let t = (f32(n) + j) * dt;
    let p = ro + rd * t;
    let s = g.sm * vec4f(p, 1.);
    let vis = textureSampleCompareLevel(tSh, sS, vec2f(s.x * .5 + .5, .5 - s.y * .5), s.z - .0006);
    let q = p.xz - sx.xz * (p.y / sx.y);
    let pat = ss(.3, .7, textureSampleLevel(tW, sR, q / 27., 2.5).r) * ss(.15, .6, textureSampleLevel(tW, sR, q.yx / 11. + .3, 2.).r);
    let o = textureSampleLevel(tV, sC, (p - vec3f(-192., -56., -192.)) / vec3f(384., 60., 384.), 0.).r;
    let mist = sat(1. - (o - .5) * 3.4);
    acc += exp(-sgz * t + k * (p.y / sx.y)) * (vis * (.012 + pat * 6.) * (1. + 1.2 * mist * mist));
  }
  let mu = max(dot(rd, sx), 0.);
  let ph = mix(.2 + 2.0 * mu * mu * mu, .8, g.sun.w);
  let wc = mix(WCOL + vec3f(.04, .07, .05), PCOL + vec3f(.28, .16, .12), g.sun.w);
  return vec4f(min(acc * dt * sgz * wc * SUNC * ph * g.mis.y * (1. - .55 * g.sun.w), vec3f(20.)), zl);
}
`;
// depth-aware 3x3 blur of the half-res shafts (hides the sampling dither)
const W_RBLUR = W_FS + /*wgsl*/`
@group(0) @binding(0) var tR: texture_2d<f32>;
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let p = vec2i(fc.xy); let mx = vec2i(textureDimensions(tR)) - 1;
  let c = textureLoad(tR, p, 0);
  var acc = vec3f(0.); var ws = 0.;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let r = textureLoad(tR, clamp(p + vec2i(x, y) , vec2i(0), mx), 0);
    let w = 1. / (.03 + abs(r.a - c.a) / c.a);
    acc += r.rgb * w; ws += w;
  } }
  return vec4f(acc / ws, c.a);
}
`;

// ---------------------------------------------------------------- final composite
const W_POST = S_G + W_FS + /*wgsl*/`
@group(0) @binding(0) var<uniform> g: G;
@group(0) @binding(1) var sC: sampler;
@group(0) @binding(2) var tS: texture_2d<f32>;
@group(0) @binding(3) var tR: texture_2d<f32>;
@group(0) @binding(4) var tB: texture_2d<f32>;
@group(0) @binding(5) var tDp: texture_depth${AA > 1 ? '_multisampled' : ''}_2d;
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let lfc = fc.xy - g.vpo.xy;
  let uv = lfc * g.out.xy;
  let px = clamp(vec2i(uv * g.res.xy), vec2i(0), vec2i(g.res.xy) - 1);
  var rays = vec3f(0.);
  if (g.mis.w < 4.5) {
    if (g.mis.w > 2.5) {
      rays = textureSampleLevel(tR, sC, uv, 0.).rgb;
    } else {
      let zf = g.fwd.w / max(textureLoad(tDp, px, 0), 1e-6);
      // depth-aware upsample of the half-res shafts
      let h = uv * vec2f(textureDimensions(tR)) - .5; let b = floor(h); let f = h - b; let bi = vec2i(b);
      let mx = vec2i(textureDimensions(tR)) - 1;
      var acc = vec3f(0.); var ws = 0.;
      for (var k = 0; k < 4; k++) {
        let o = vec2i(k & 1, k >> 1);
        let r = textureLoad(tR, clamp(bi + o, vec2i(0), mx), 0);
        let bw = mix(1. - f.x, f.x, f32(o.x)) * mix(1. - f.y, f.y, f32(o.y));
        let w = (bw + .02) / (.02 + abs(r.a - zf) / zf);
        acc += r.rgb * w; ws += w;
      }
      rays = acc / ws;
    }
  }
  var sc: vec3f;
  if (g.res.x == g.out.z) { sc = textureLoad(tS, px, 0).rgb; } else { sc = textureSampleLevel(tS, sC, uv, 0.).rgb; }
  var c = sc + rays;
  if (g.mis.w < 2.5) {
    let bl = textureSampleLevel(tB, sC, uv, 0.).rgb;
    c = mix(c, bl, .06) + bl * .03;
  }
  c *= g.mis.x;
  let q = uv - .5;
  c *= 1. - dot(q, q) * .55;
  c = tmap(c);
  let l0 = dot(c, vec3f(.2126, .7152, .0722));
  let l = mix(l0, l0 * l0 * (3. - 2. * l0), .55);
  c *= l / max(l0, 1e-4);
  c = mix(c, vec3f(l), ss(.55, 1., l) * .1);
  c = mix(vec3f(l), c, .93) + vec3f(.008, .002, 0.);
  c = pow(max(c, vec3f(0.)), vec3f(1. / 2.2));
  let n = select(ign(fc.xy) + ign(fc.xy + 37.) - 1., ign(fc.xy) - .5, g.mis.w > 2.5);
  return vec4f(c + n / 255., 1.);
}
`;
const W_RAYADD = S_G + W_FS + /*wgsl*/`
@group(0) @binding(0) var<uniform> g: G;
@group(0) @binding(1) var sC: sampler;
@group(0) @binding(2) var tR: texture_2d<f32>;
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = clamp((fc.xy - g.vpo.xy) * g.out.xy, vec2f(0.002), vec2f(0.998));
  let r = textureSampleLevel(tR, sC, uv, 0.).rgb;
  return vec4f(pow(max(tmap(r * g.mis.x), vec3f(0.)), vec3f(1. / 2.2)) * .75, 0.);
}
`;
const W_UI = /*wgsl*/`
struct UIU { top: vec4f, bot: vec4f, prm: vec4f, blink: vec4f };
@group(0) @binding(0) var<uniform> u: UIU;
@group(0) @binding(1) var sC: sampler;
@group(0) @binding(2) var tU: texture_2d<f32>;
struct VO { @builtin(position) p: vec4f, @location(0) uv: vec2f, @location(1) a: f32, @location(2) @interpolate(flat) lid: f32 };
@vertex fn vs(@builtin(vertex_index) vi: u32) -> VO {
  var o: VO;
  let q = vi / 6u;
  let k = vi % 6u;
  let idx = select(select(select(k, 2u, k == 3u), 1u, k == 4u), 3u, k == 5u);
  let sx = f32(idx & 1u) * 2. - 1.;
  let sy = 1. - f32(idx >> 1u) * 2.;
  let isLid = select(0., 1., q == 0u);
  let r = select(select(u.bot, u.top, q == 1u), vec4f(0., 0., 1., 1.), q == 0u);
  let v0 = select(select(u.prm.y, 0., q == 1u), 0., q == 0u);
  let v1 = select(select(1., u.prm.x, q == 1u), 1., q == 0u);
  o.p = vec4f(r.x + sx * r.z, r.y + sy * r.w, 0., 1.);
  o.uv = vec2f(f32(idx & 1u), mix(v0, v1, f32(idx >> 1u)));
  o.a = select(select(u.prm.w, u.prm.z, q == 1u), 1., q == 0u);
  o.lid = isLid;
  return o;
}
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let c = textureSample(tU, sC, i.uv);
  if (i.lid > .5) {
    let p = i.uv - vec2f(.5);
    let openH = mix(-.06, .85, u.blink.y);
    let curve = .28 * p.x * p.x * 4. * (1. - u.blink.y * .65);
    let slit = openH - curve;
    let e = smoothstep(slit - .075, slit + .055, abs(p.y));
    let a = max(u.blink.x, select(e, 0., u.blink.y > .998));
    let col = mix(vec3f(0.), vec3f(.28, .02, .03), u.blink.z);
    return vec4f(col, clamp(a, 0., 1.));
  }
  return vec4f(c.rgb, c.a * i.a);
}
`;
