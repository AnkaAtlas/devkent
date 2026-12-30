// Dünyanın çizimi: arazi, bitki örtüsü, kentler, yataklar, gökyüzü, bulut denizi. Oyun kuralı içermez.
import * as THREE from 'three';
import { WORLD_R, TOWN_R, FIELD_R, DAY_LEN, GOODS } from '/shared/config.js';
import { rng, noise } from '/shared/world.js';

const EDGE_R = 960, EXT = 1000, MAP = 1024, TAU = Math.PI * 2;
const QUALITY = [
  { cell: 15, dens: 0.55, range: 0.68, shadow: 0, puffs: 40 },
  { cell: 11.5, dens: 1, range: 1, shadow: 2048, puffs: 72 },
  { cell: 9, dens: 1.35, range: 1.35, shadow: 3072, puffs: 110 },
];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const lerp = (a, b, k) => a + (b - a) * k;
const colCache = new Map();
const col = h => { let c = colCache.get(h); if (!c) colCache.set(h, c = new THREE.Color(h)); return c; };

// ---------------------------------------------------------------- geometri birleştirici
// Köşe öznitelikleri: position, normal, color, aFx = (ışıma, rüzgârda salınma).
// ışıma: 0..1 gece parlar, 2 = pencere (gündüz koyu, gece sıcak), <0 = hep parlar (lav).
const prims = new Map();
function prim(key, make) { let p = prims.get(key); if (!p) { const g = make(), n = g.index ? g.toNonIndexed() : g; prims.set(key, p = n.attributes.position.array); } return p; }
const P = {
  box: () => prim('box', () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)),
  quad: () => prim('quad', () => new THREE.PlaneGeometry(1, 1)),
  cyl: (n = 8, top = 1, open = false) => prim(`c${n},${top},${open}`, () => new THREE.CylinderGeometry(top, 1, 1, n, 1, open).translate(0, 0.5, 0)),
  cone: (n = 8) => prim('k' + n, () => new THREE.ConeGeometry(1, 1, n, 1).translate(0, 0.5, 0)),
  ico: (d = 1) => prim('i' + d, () => new THREE.IcosahedronGeometry(1, d)),
  disc: (n = 7) => prim('disk' + n, () => new THREE.CircleGeometry(1, n).rotateX(-Math.PI / 2)),
  oct: () => prim('oct', () => new THREE.OctahedronGeometry(1, 0)),
  dome: (n = 12, m = 4) => prim(`d${n},${m}`, () => new THREE.SphereGeometry(1, n, m, 0, TAU, 0, Math.PI / 2)),
  gable: () => prim('gable', () => { const g = new THREE.BufferGeometry(), a = [-.5, 0, .5], b = [.5, 0, .5], c = [0, 1, .5], d = [-.5, 0, -.5], e = [.5, 0, -.5], f = [0, 1, -.5]; g.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, e, d, f, b, e, f, b, f, c, d, a, c, d, c, f, a, d, e, a, e, b].flat(), 3)); return g; }),
  torus: (t, n, m, arc) => prim(`t${t},${n},${m},${arc}`, () => new THREE.TorusGeometry(1, t, n, m, arc)),
};
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), Va = new THREE.Vector3(), Vb = new THREE.Vector3(), Vc = new THREE.Vector3();
const compose = (m, p, r, s) => m.compose(V.set(p[0], p[1], p[2]), Q.setFromEuler(E.set(r[0], r[1], r[2], 'YXZ')), typeof s === 'number' ? S.set(s, s, s) : S.set(s[0], s[1], s[2]));
const O3 = [0, 0, 0];
const place = (m, x, y, z, ry, s) => m.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), S.set(s, s, s));
class Build {
  constructor(seed = 1) { this.R = rng(seed); this.p = []; this.n = []; this.c = []; this.f = []; this.m = new THREE.Matrix4(); }
  // o: p konum, r dönüş, s ölçek, c2 tepe rengi, g ışıma, w salınma, j renk oynaması, d düzensizlik
  add(pr, color, o = {}) {
    compose(M, o.p || O3, o.r || O3, o.s ?? 1); M.premultiply(this.m);
    const c1 = col(color), c2 = o.c2 ? col(o.c2) : null, j = o.j ?? 0.07, g = o.g || 0, w = o.w || 0, d = o.d || 0;
    let lo = Infinity, hi = -Infinity; if (c2) for (let i = 1; i < pr.length; i += 3) { if (pr[i] < lo) lo = pr[i]; if (pr[i] > hi) hi = pr[i]; }
    const v = [Va, Vb, Vc];
    for (let i = 0; i < pr.length; i += 9) {
      const k = 1 + (this.R() - 0.5) * 2 * j;
      for (let a = 0; a < 3; a++) {
        const q = i + a * 3; let x = pr[q], y = pr[q + 1], z = pr[q + 2];
        if (d) { const h = Math.sin(Math.round(x * 50) * 12.9 + Math.round(y * 50) * 78.2 + Math.round(z * 50) * 37.7 + d * 91) * 4375.5, e = 1 + (h - Math.floor(h) - 0.5) * 2 * d; x *= e; y *= e; z *= e; }
        v[a].set(x, y, z).applyMatrix4(M); this.p.push(v[a].x, v[a].y, v[a].z);
        const t = c2 ? (pr[q + 1] - lo) / (hi - lo || 1) : 0;
        this.c.push((c2 ? lerp(c1.r, c2.r, t) : c1.r) * k, (c2 ? lerp(c1.g, c2.g, t) : c1.g) * k, (c2 ? lerp(c1.b, c2.b, t) : c1.b) * k);
        this.f.push(g, w ? w * Math.max(0, v[a].y) : 0);
      }
      const ux = Vb.x - Va.x, uy = Vb.y - Va.y, uz = Vb.z - Va.z, wx = Vc.x - Va.x, wy = Vc.y - Va.y, wz = Vc.z - Va.z;
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    }
    return this;
  }
  at(x, y, z, ry, s, fn) { const old = this.m.clone(); this.m.multiply(compose(M2, [x, y, z], [0, ry, 0], s)); fn(this); this.m.copy(old); return this; }
  geo(ao = 0) { // ao: tabana doğru soğuk koyulaşma yüksekliği
    if (ao) for (let i = 0; i < this.p.length; i += 3) { const k = clamp(this.p[i + 1] / ao, 0, 1), m = 0.6 + 0.4 * k; this.c[i] *= m * lerp(0.92, 1, k); this.c[i + 1] *= m * lerp(0.92, 1, k); this.c[i + 2] *= lerp(m * 1.1, 1, k); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aFx', new THREE.Float32BufferAttribute(this.f, 2));
    g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

// ---------------------------------------------------------------- ortak parçalar
const WIN = '#ffca6b';
const win = (b, x, y, z, ry, w = 1.3, h = 1.8) => b.add(P.quad(), WIN, { p: [x, y, z], r: [0, ry, 0], s: [w, h, 1], g: 2, j: 0.15 });
function house(b, { w = 9, d = 8, h = 9, wall = '#fff1dc', roof = '#d9583b', rh = 6, beam = '#8a5a3c', floors = 2, chimney = true }) {
  b.add(P.box(), wall, { s: [w, h, d], j: 0.03 });
  b.add(P.box(), '#a08a7c', { s: [w + 0.7, 1.1, d + 0.7] });
  b.add(P.gable(), roof, { p: [0, h - 0.4, 0], s: [w + 2.4, rh, d + 1.8], c2: roof, j: 0.09 });
  b.add(P.gable(), wall, { p: [0, h, 0], s: [w * 0.98, rh * 0.82, d + 2], j: 0.03 });
  if (beam) for (const z of [d / 2 + 0.08, -d / 2 - 0.08]) { for (const x of [-w / 2 + 0.3, w / 2 - 0.3]) b.add(P.box(), beam, { p: [x, 0, z], s: [0.7, h, 0.4] }); for (let f = 1; f <= floors; f++) b.add(P.box(), beam, { p: [0, h * f / floors - 0.6, z], s: [w, 0.6, 0.4] }); }
  for (let f = 0; f < floors; f++) { const y = h * (f + 0.52) / floors; for (const s of [-1, 1]) { win(b, s * w * 0.24, y, d / 2 + 0.12, 0); win(b, s * w * 0.24, y, -d / 2 - 0.12, Math.PI); win(b, w / 2 + 0.1, y, s * d * 0.22, Math.PI / 2); win(b, -w / 2 - 0.1, y, s * d * 0.22, -Math.PI / 2); } }
  win(b, 0, h + rh * 0.3, d / 2 + 1.05, 0, 1.4, 1.6); b.add(P.box(), '#5f3a2a', { p: [0, 0, d / 2], s: [1.9, 3.3, 0.5] });
  if (chimney) b.add(P.box(), '#9a6a58', { p: [w * 0.27, h, -d * 0.2], s: [1.4, rh * 0.95, 1.4], c2: '#6e4a44' });
}
function flag(b, x, y, z, h, c, ry = 0) { b.add(P.cyl(5), '#6a4631', { p: [x, y, z], s: [0.28, h, 0.28] }); b.at(x, y, z, ry, 1, () => b.add(P.box(), c, { p: [2.1, h - 2.9, 0], s: [4, 2.6, 0.18], w: 0.015 })); }
function lantern(b, x, y, z, s = 0.8) { b.add(P.oct(), '#ffc15a', { p: [x, y, z], s: [s, s * 1.3, s], g: 1 }); }
function tent(b, x, z, ry, c) { b.at(x, 0, z, ry, 1, () => { for (const [a, e] of [[-2.6, -2], [2.6, -2], [-2.6, 2], [2.6, 2]]) b.add(P.box(), '#8a5a3c', { p: [a, 0, e], s: [0.35, 4, 0.35] }); for (let i = 0; i < 6; i++) b.add(P.box(), i % 2 ? '#fff1dc' : c, { p: [-2.75 + i * 1.1, 4, 0], r: [0.28, 0, 0], s: [1.1, 0.35, 5.6] }); b.add(P.box(), '#a86b3c', { p: [0, 0, 0.8], s: [5, 1.6, 1.8] }); for (let i = 0; i < 4; i++) b.add(P.ico(0), ['#d8627f', '#f5b83d', '#8fb65a', '#2fb6c9'][i], { p: [-1.7 + i * 1.15, 2, 0.8], s: 0.65 }); }); }
function crystal(b, x, y, z, r, h, tilt, dir, c1 = '#3c9fd6', c2 = '#a4e4fa', g = 0.5) {
  const rot = [tilt, dir, 0]; b.add(P.cyl(6, 1.12), c1, { p: [x, y, z], r: rot, s: [r, h * 0.76, r], c2, g, j: 0.1 });
  E.set(tilt, dir, 0, 'YXZ'); V.set(0, h * 0.76, 0).applyEuler(E); b.add(P.cone(6), c2, { p: [x + V.x, y + V.y, z + V.z], r: rot, s: [r * 1.12, h * 0.24, r * 1.12], g, j: 0.12 });
}
function shroom(b, x, z, h, R, cap, { stem = '#f3dfcf', cap2, glow = 0.35, spots = '#ffe9d2', under = '#8fe6d8', n = 12, lean = 0, w = 0, dots = 7, y = 0, m = 4 } = {}) {
  const sr = Math.max(h * 0.09, R * 0.2);
  b.add(P.cyl(8, 0.62, true), stem, { p: [x, y, z], r: [lean, 0, 0], s: [sr * 1.35, h * 0.96, sr * 1.35], c2: '#fff4e6', w });
  const cy = y + h * 0.9, cz = z + Math.sin(lean) * h * 0.9;
  b.add(P.cone(n), under, { p: [x, cy + 0.02 * h, cz], r: [Math.PI, 0, 0], s: [R * 0.98, R * 0.2, R * 0.98], c2: '#c9fff0', g: glow * 2, w });
  b.add(P.dome(n, m), cap, { p: [x, cy, cz], s: [R, R * 0.66, R], c2: cap2 || cap, g: glow * 0.4, j: 0.05, w });
  for (let i = 0; i < dots; i++) { const a = i * 2.4, e = 0.3 + (i % 3) * 0.36, rr = Math.cos(e) * R, yy = Math.sin(e) * R * 0.66; b.add(P.oct(), spots, { p: [x + Math.sin(a) * rr, cy + yy, cz + Math.cos(a) * rr], s: [R * 0.13, R * 0.08, R * 0.13], g: glow, w }); }
}
function palm(b, x, z, h) { let px = x, py = 0; for (let i = 0; i < 4; i++) { b.add(P.cyl(6, 0.82), '#9a6b42', { p: [px, py, z], r: [0, 0, -0.1 * i], s: [0.75 - i * 0.08, h / 4 + 0.3, 0.75 - i * 0.08] }); px += Math.sin(0.1 * i) * h / 4; py += h / 4 * Math.cos(0.1 * i); } for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; b.at(px, py, z, a, 1, () => { b.add(P.gable(), '#5f9a55', { p: [0, 0.1, 2], r: [0.35, 0, 0], s: [1.8, 0.5, 4.4], w: 0.006 }); b.add(P.gable(), '#7fb560', { p: [0, -1.1, 5], r: [0.85, 0, 0], s: [1.3, 0.4, 3], w: 0.006 }); }); } b.add(P.ico(0), '#c9703a', { p: [px + 0.6, py - 0.5, z + 0.5], s: 0.7 }); b.add(P.ico(0), '#c9703a', { p: [px - 0.6, py - 0.5, z - 0.3], s: 0.7 }); }
function mill(b, h, wall, capc) { // yel değirmeni gövdesi; kanat göbeği (0, h*0.94, r)
  b.add(P.cyl(8, 0.62), wall, { s: [h * 0.24, h * 0.86, h * 0.24], c2: '#fff6e8', j: 0.03 }); b.add(P.cyl(8, 0.94), '#a7806a', { s: [h * 0.26, h * 0.12, h * 0.26] });
  b.add(P.cyl(8), '#8a5a3c', { p: [0, h * 0.34, 0], s: [h * 0.26, h * 0.025, h * 0.26] }); for (let i = 0; i < 8; i++) b.add(P.box(), '#8a5a3c', { p: [Math.sin(i * TAU / 8) * h * 0.25, h * 0.36, Math.cos(i * TAU / 8) * h * 0.25], s: [0.4, h * 0.05, 0.4] });
  b.add(P.cone(8), capc, { p: [0, h * 0.85, 0], s: [h * 0.2, h * 0.22, h * 0.2], c2: '#e0755a' }); b.add(P.cyl(6), '#6a4631', { p: [0, h * 0.92, 0], r: [Math.PI / 2, 0, 0], s: [h * 0.03, h * 0.22, h * 0.03] });
  for (const [y, k] of [[0.2, 0.232], [0.5, 0.198], [0.7, 0.172]]) for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + (y > 0.4 ? TAU / 8 : 0); win(b, Math.sin(a) * h * k, h * y, Math.cos(a) * h * k, a, h * 0.045, h * 0.07); }
  b.add(P.box(), '#5f3a2a', { p: [0, 0, h * 0.235], s: [h * 0.09, h * 0.15, 1] });
}
const millHub = h => [0, h * 0.92, h * 0.23];

// ---------------------------------------------------------------- bitki ve kaya modelleri
const blob = (b, c, c2, p, s, w = 0.012, det = 1) => b.add(P.ico(det), c, { p, s, c2, d: 0.09, w, j: 0.06 });
const DECOR = {
  // çayır
  agac: b => { b.add(P.cyl(6, 0.6, true), '#6e4630', { s: [0.85, 5, 0.85], c2: '#8a5a3c' }); blob(b, '#4f8a4e', '#86b856', [0, 6.6, 0], [3.7, 3, 3.6]); blob(b, '#69a24f', '#b4d267', [0.7, 9, -0.4], [2.6, 2.3, 2.6]); blob(b, '#4a8450', '#79ae54', [-2.3, 5.6, 1.4], [2.2, 1.9, 2.2], 0.012, 0); return b.geo(5); },
  cicekagac: b => { b.add(P.cyl(6, 0.6, true), '#6e4038', { s: [0.8, 4.6, 0.8] }); blob(b, '#cf6f8c', '#f6b3bf', [0, 6.2, 0], [3.7, 2.7, 3.5]); blob(b, '#e08aa0', '#ffd3d0', [-0.8, 8.4, 0.5], [2.4, 1.9, 2.4]); return b.geo(5); },
  kavak: b => { b.add(P.cyl(5, 0.7, true), '#6e4630', { s: [0.7, 4, 0.7] }); b.add(P.ico(1), '#3f7a56', { p: [0, 8, 0], s: [2.2, 6, 2.2], c2: '#9cc55e', d: 0.07, w: 0.02 }); return b.geo(6); },
  cali: b => { blob(b, '#4d8a4e', '#90bf58', [0, 1.2, 0], [2.2, 1.7, 2]); blob(b, '#5b9850', '#a4cb60', [1.9, 0.9, 0.6], [1.6, 1.4, 1.6], 0.012, 0); for (let i = 0; i < 3; i++) b.add(P.oct(), '#f08a94', { p: [Math.sin(i * 2.3) * 1.7, 2 + (i % 2) * 0.6, Math.cos(i * 2.3) * 1.5], s: 0.32 }); return b.geo(2); },
  kaya: b => { b.add(P.ico(0), '#8d8596', { p: [0, 1.4, 0], s: [3, 2.4, 2.4], c2: '#c9bfc0', d: 0.16 }); b.add(P.ico(0), '#857c90', { p: [2.6, 0.7, 1], s: [1.5, 1.2, 1.5], c2: '#beb4b8', d: 0.16 }); b.add(P.dome(6, 2), '#7fae52', { p: [-0.2, 3.1, 0], s: [1.6, 0.6, 1.4] }); return b.geo(3); },
  ot: b => { for (let i = 0; i < 5; i++) { const a = i * 1.26; b.add(P.cone(3), '#5f9648', { p: [Math.sin(a) * 0.55, 0, Math.cos(a) * 0.55], r: [Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35], s: [0.3, 1.7 + (i % 3) * 0.5, 0.3], c2: '#c2dd72', w: 0.09 }); } return b.geo(); },
  cicek: b => { for (let i = 0; i < 4; i++) { const a = i * 2.4, r = 0.5 + i * 0.35, x = Math.sin(a) * r, z = Math.cos(a) * r, h = 1.3 + (i % 3) * 0.45; b.add(P.cone(3), '#5f9648', { p: [x, 0, z], s: [0.2, h, 0.2], w: 0.06 }); b.add(P.oct(), '#ffffff', { p: [x, h, z], s: [0.62, 0.38, 0.62], w: 0.06, j: 0.12 }); } return b.geo(); },
  // çöl
  kaktus: b => { const c = '#4c8a63', d = '#86b87a', o = { c2: d, w: 0.004 }; const lim = (x, y, z, r, h) => { b.add(P.cyl(6, 0.95, true), c, { ...o, p: [x, y, z], s: [r, h, r] }); b.add(P.dome(6, 2), d, { p: [x, y + h, z], s: r * 0.95, w: 0.004 }); }; lim(0, 0, 0, 1.3, 8.4); b.add(P.cyl(6), c, { p: [0.8, 4, 0], r: [0, 0, -Math.PI / 2], s: [0.8, 2.4, 0.8] }); lim(3.1, 3.6, 0, 0.85, 3.4); b.add(P.cyl(6), c, { p: [-0.8, 2.6, 0], r: [0, 0, Math.PI / 2], s: [0.75, 2, 0.75] }); lim(-2.8, 2.2, 0, 0.8, 4); b.add(P.oct(), '#f08a94', { p: [0, 9.8, 0], s: 0.8 }); b.add(P.oct(), '#f08a94', { p: [3.1, 7.9, 0], s: 0.6 }); return b.geo(3); },
  topkaktus: b => { for (const [x, z, s] of [[0, 0, 1.7], [2.1, 0.8, 1.1], [-0.9, 1.9, 0.9]]) { b.add(P.ico(s > 1.5 ? 1 : 0), '#4f8d66', { p: [x, s * 0.75, z], s, c2: '#9cc786', d: 0.04 }); b.add(P.oct(), '#ffb14f', { p: [x, s * 1.75, z], s: s * 0.32 }); } return b.geo(1.5); },
  katkaya: b => { let y = 0; const cs = ['#a85e46', '#cf8656', '#b86a4a', '#e0a066', '#c0724c']; for (let i = 0; i < 5; i++) { const r = 5.2 - i * 0.55 + (i % 2) * 0.7, h = 1.6 + (i % 2) * 0.9; b.add(P.cyl(7, 0.93), cs[i], { p: [Math.sin(i * 2) * 0.4, y, Math.cos(i * 3) * 0.4], r: [0, i * 0.4, 0], s: [r, h, r * 0.8], d: 0.05 }); y += h; } b.add(P.cyl(6, 0.8), '#c0724c', { p: [6, 0, 2.4], s: [2.4, 3, 2] }); return b.geo(5); },
  hurma: b => { palm(b, 0, 0, 10); return b.geo(3); },
  kuruot: b => { for (let i = 0; i < 6; i++) { const a = i * 1.05; b.add(P.cone(3), '#b07f45', { p: [Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3], r: [Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6], s: [0.2, 1.9, 0.2], c2: '#f0cf85', w: 0.06 }); } return b.geo(); },
  cakil: b => { b.add(P.ico(0), '#b67850', { p: [0, 0.4, 0], s: [1.1, 0.7, 0.9], c2: '#edbd80', d: 0.15 }); b.add(P.ico(0), '#a86c4c', { p: [1.4, 0.2, 0.6], s: 0.5, c2: '#e0a870' }); return b.geo(); },
  // mantar ormanı
  mantardev: b => { shroom(b, 0, 0, 24, 11, '#a83f72', { cap2: '#ec7f94', n: 14, glow: 0.5, dots: 11 }); shroom(b, 7, 3, 11, 5, '#7a4fa8', { cap2: '#c78be0', glow: 0.5, n: 9, dots: 4 }); return b.geo(6); },
  mantarorta: b => { shroom(b, 0, 0, 10, 4.6, '#3b8f99', { cap2: '#7fe0d0', n: 9, m: 3, dots: 4, glow: 0.6, under: '#ffd58a', w: 0.004 }); shroom(b, 3.4, 1.4, 5.5, 2.5, '#c0567c', { cap2: '#f59aa6', n: 7, m: 3, dots: 2, w: 0.004 }); return b.geo(3); },
  morcam: b => { b.add(P.cyl(5, 0.6, true), '#4d3a4e', { s: [0.8, 4, 0.8] }); for (let i = 0; i < 4; i++) b.add(P.cone(7), '#3d3f73', { p: [0, 2.4 + i * 2.5, 0], r: [0, i, 0], s: [3.4 - i * 0.68, 4.1, 3.4 - i * 0.68], c2: '#7f78b8', w: 0.012, j: 0.1 }); return b.geo(5); },
  egrelti: b => { for (let i = 0; i < 5; i++) { const a = i * TAU / 5, t = i % 2 ? 1.05 : 0.75; b.add(P.cone(3), '#35736f', { p: [0, 0, 0], r: [t, a, 0], s: [0.7, 3.3, 0.18], c2: '#7cc7a8', w: 0.05 }); } return b.geo(); },
  minimantar: b => { for (const [x, z, h, R, c] of [[0, 0, 1.9, 1, '#e07a8b'], [1.3, 0.5, 1.3, 0.72, '#ffb58a'], [-0.4, 1.3, 1, 0.6, '#7fe0d0']]) { b.add(P.cone(3), '#f3dfcf', { p: [x, 0, z], s: [R * 0.4, h * 1.2, R * 0.4], w: 0.02 }); b.add(P.cone(6), c, { p: [x, h * 0.8, z], s: [R, R * 0.8, R], g: 0.8, w: 0.02 }); } return b.geo(); },
  // buzul
  karcam: b => { b.add(P.cyl(5, 0.6, true), '#5d4438', { s: [0.85, 3.4, 0.85] }); for (let i = 0; i < 4; i++) { const r = 3.6 - i * 0.74, y = 2.2 + i * 2.6; b.add(P.cone(8), '#2f6f62', { p: [0, y, 0], r: [0, i, 0], s: [r, 3.6, r], c2: '#4f9484', w: 0.008 }); b.add(P.cone(8), '#dfeffa', { p: [0, y + 1.25, 0], r: [0, i, 0], s: [r * 0.74, 2.6, r * 0.74], c2: '#ffffff', w: 0.008, j: 0.03 }); } return b.geo(4); },
  kristal: b => { crystal(b, 0, -1, 0, 1.9, 17, 0.06, 0.4); crystal(b, 2.4, -1, 1, 1.3, 11, 0.28, 1.2, '#66b2dc'); crystal(b, -2, -1, 1.4, 1.2, 9, 0.32, -0.9, '#8fd2ec'); crystal(b, 0.4, -1, -2.4, 1, 7, 0.4, 3.1, '#9fb6ee'); return b.geo(4); },
  buzkaya: b => { b.add(P.ico(0), '#5fa8d4', { p: [0, 1.6, 0], s: [3.4, 2.6, 2.7], c2: '#eefaff', d: 0.18 }); b.add(P.ico(0), '#e9f5fb', { p: [-0.3, 3.1, 0], s: [2.5, 1.1, 2], c2: '#ffffff', d: 0.1 }); b.add(P.ico(0), '#8fc2dc', { p: [3, 0.6, 1.5], s: 1.4, c2: '#eefaff', d: 0.15 }); return b.geo(3); },
  karkume: b => { b.add(P.dome(8, 3), '#c4dbe9', { s: [2.4, 0.9, 1.8], c2: '#ffffff' }); b.add(P.dome(7, 2), '#cfe3ef', { p: [2, 0, 0.7], s: [1.3, 0.6, 1.1], c2: '#ffffff' }); return b.geo(); },
  buzdiken: b => { for (let i = 0; i < 4; i++) { const a = i * 1.7; b.add(P.cone(4), '#7cc4e4', { p: [Math.sin(a) * 0.6, -0.1, Math.cos(a) * 0.6], r: [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3], s: [0.45, 1.8 + (i % 2), 0.45], c2: '#f4fdff', g: 0.5 }); } return b.geo(); },
  // kül dağları
  bazalt: b => { const R = b.R; for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) { const e = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)); if (e > 2 || (e === 2 && R() < 0.45)) continue; const h = 12 - e * 3.6 + R() * 3; b.add(P.cyl(6), '#4a3f4c', { p: [1.75 * (q + r / 2), 0, 1.5 * r], r: [0, Math.PI / 6 * 0, 0], s: [1, h, 1], c2: '#8d7880', j: 0.12 }); } return b.geo(6); },
  sivrikaya: b => { b.add(P.cone(5), '#40353f', { p: [0, -0.5, 0], r: [0.1, 0, 0.06], s: [3.3, 11, 2.9], c2: '#92706a', d: 0.1 }); b.add(P.cone(5), '#4a3c44', { p: [3, -0.5, 1], r: [0.1, 1, -0.24], s: [2, 6.5, 2], c2: '#8d6a64', d: 0.1 }); return b.geo(4); },
  kuruagac: b => { b.add(P.cyl(5, 0.45, true), '#35292f', { s: [0.8, 7, 0.8], c2: '#5b444a' }); for (const [y, a, l, t] of [[3.6, 0.5, 3.6, 0.9], [4.8, 2.7, 3.2, 0.8], [5.8, 4.4, 2.8, 0.6], [6.6, 1.6, 2.6, 0.35]]) b.add(P.cone(4), '#4a383e', { p: [0, y, 0], r: [t, a, 0], s: [0.34, l, 0.34], w: 0.004 }); return b.geo(3); },
  kor: b => { b.add(P.cyl(7, 0.5), '#3a2f38', { s: [2.6, 2.4, 2.6], c2: '#6a5054' }); b.add(P.cyl(7), '#ff8a3a', { p: [0, 2.15, 0], s: [1.15, 0.35, 1.15], c2: '#ffd36a', g: -1 }); for (let i = 0; i < 3; i++) b.add(P.cone(3), '#ff6b2e', { p: [Math.sin(i * 2.1) * 1.6, 1.2, Math.cos(i * 2.1) * 1.6], r: [Math.cos(i * 2.1) * 2.2, 0, -Math.sin(i * 2.1) * 2.2], s: [0.35, 1.9, 0.2], g: -1 }); return b.geo(); },
  curuf: b => { b.add(P.ico(0), '#41363f', { p: [0, 0.5, 0], s: [1.3, 0.9, 1.1], c2: '#8a6d6a', d: 0.18 }); b.add(P.ico(0), '#4b3e45', { p: [1.5, 0.3, 0.5], s: 0.6, c2: '#927470' }); return b.geo(); },
  // nirengi yapıları
  kemer: b => { const n = 17, cs = ['#b86a4a', '#c67a50', '#bd7049', '#cc8456']; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI, x = Math.cos(a) * 50, y = Math.sin(a) * 58 - 4, t = 1 - Math.sin(a) * 0.42; b.add(P.ico(1), cs[i % 4], { p: [x, y, Math.sin(i * 1.7) * 3], s: [14 * t, 13, 13 * t], c2: '#dfa46e', d: 0.12, r: [0, i, a] }); } for (const s of [-1, 1]) b.add(P.ico(1), '#a85e46', { p: [s * 55, 0, 4], s: [19, 12, 17], c2: '#dc9a62', d: 0.14 }); b.add(P.ico(1), '#b86a4a', { p: [72, 0, 16], s: [9, 7, 8], c2: '#e0a066', d: 0.14 }); return b.geo(18); },
  iskelet: b => { const c = '#cdb698', d = '#fff6e2'; for (let i = 0; i < 9; i++) { const z = -34 + i * 9, r = 17 * Math.sin((i + 1.6) / 10.6 * Math.PI) + 4; for (const s of [-1, 1]) { b.add(P.torus(0.09, 5, 8, 2.2), c, { p: [0, 2, z], r: [0, s > 0 ? 0 : Math.PI, 0.25], s: [r, r * 1.35, r * 1.3], c2: d }); } b.add(P.ico(0), d, { p: [0, r * 1.35 + 1.4, z], s: [2.4, 2.4, 3.4], d: 0.1 }); }
    b.at(0, 7, 56, 0, 1, () => { b.add(P.ico(1), c, { s: [12, 10, 14], c2: d, d: 0.06 }); b.add(P.box(), '#e6d3b4', { p: [0, -7, 13], s: [13, 8, 16], c2: d }); for (const s of [-1, 1]) { b.add(P.ico(0), '#3a2c3c', { p: [s * 7.6, 2.4, 8.5], s: [3.2, 3.4, 3] }); b.add(P.cone(6), d, { p: [s * 8, 5, -3], r: [-0.9, 0, -s * 0.7], s: [2.6, 18, 2.6] }); for (let i = 0; i < 4; i++) b.add(P.cone(4), d, { p: [s * 5.6, -5, 9 + i * 3.6], r: [Math.PI, 0, 0], s: [1, 4, 1] }); } });
    for (let i = 0; i < 5; i++) b.add(P.ico(0), c, { p: [Math.sin(i) * 3, 1.6 - i * 0.5, -44 - i * 6], s: [2.6 - i * 0.3, 2.4 - i * 0.3, 3], c2: d }); return b.geo(8); },
  gemi: b => { b.at(0, 1, 0, 0, 1, () => { const m = b.m; b.m = m.clone().multiply(compose(new THREE.Matrix4(), O3, [-0.14, 0, 0.2], 1)); for (let i = 0; i < 9; i++) { const z = -28 + i * 7, w = 10 * Math.sin((i + 1.4) / 10.2 * Math.PI) + 2, h = 11 + Math.pow(Math.abs(i - 4) / 4, 2) * 6; b.add(P.cyl(4, 1.42), i % 2 ? '#7a4d38' : '#8a5a3c', { p: [0, 0, z], r: [0, Math.PI / 4, 0], s: [w * 0.95, h, 5.6], c2: '#a87550' }); b.add(P.box(), '#eaf6fc', { p: [0, h, z], s: [w * 1.7, 0.9, 7], j: 0.03 }); }
      for (const [z, h] of [[-12, 38], [10, 46]]) { b.add(P.cyl(6, 0.6), '#6a4631', { p: [0, 10, z], s: [1.1, h, 1.1] }); for (const [y, w] of [[0.5, 24], [0.82, 16]]) { b.add(P.box(), '#6a4631', { p: [0, 10 + h * y, z], s: [w, 0.9, 0.9] }); b.add(P.box(), '#dfe6ee', { p: [0, 10 + h * y - h * 0.24, z + 0.8], r: [0.1, 0, 0], s: [w * 0.88, h * 0.23, 0.4], c2: '#ffffff' }); for (let k = -2; k <= 2; k++) b.add(P.cone(4), '#bfe9fb', { p: [k * w * 0.2, 10 + h * y, z], r: [Math.PI, 0, 0], s: [0.5, 3.4, 0.5], g: 0.4 }); } }
      b.add(P.box(), '#8a5a3c', { p: [0, 14, -26], s: [15, 8, 11] }); for (const s of [-1, 0, 1]) win(b, s * 4, 18, -31.6, Math.PI, 2.4, 3); b.add(P.cone(5), '#a87550', { p: [0, 17, 30], r: [1.1, 0, 0], s: [1.2, 18, 1.2] }); b.m = m; });
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; b.add(P.ico(0), '#8fc8e4', { p: [Math.sin(a) * 15, 0, Math.cos(a) * 34], s: [6, 4 + (i % 3) * 2, 7], c2: '#f2fbff', d: 0.2, g: 0.25 }); } crystal(b, 17, -1, 12, 3, 20, 0.35, 1.3); crystal(b, -16, -1, -18, 2.6, 16, 0.3, -1.6); return b.geo(8); },
  degirmen: b => { mill(b, 30, '#efd9bd', '#c94f3a'); for (let i = 0; i < 4; i++) b.add(P.cyl(8), '#d9b45c', { p: [11 + (i % 2) * 3.4, 1.5, -4 + i * 2.4], r: [0, 0, Math.PI / 2], s: [1.5, 2.8, 1.5], c2: '#f0d584' }); return b.geo(5); },
  yanardag: b => { b.add(P.cyl(11, 0.3, true), '#3d333c', { s: [44, 42, 44], c2: '#8a625a', d: 0.07, j: 0.12 }); b.add(P.cyl(11, 0.2), '#ff7a2e', { p: [0, 40, 0], r: [Math.PI, 0, 0], s: [13, 9, 13], c2: '#ffd36a', g: -1 }); for (let i = 0; i < 5; i++) { const a = i * 1.27 + 0.4; for (let k = 0; k < 4; k++) { const f = 0.93 - k * 0.2, r = lerp(43, 13.4, f), q = a + Math.sin(k * 2 + i) * 0.13; b.add(P.box(), k ? '#ff7a2e' : '#ffc14f', { p: [Math.sin(q) * r, 42 * f - 8, Math.cos(q) * r], r: [-0.63, q, 0], s: [3.6 - k * 0.55, 11.5, 1.4], g: -1 }); } } return b.geo(10); },
  // işaretler
  bayrak: b => { b.add(P.cyl(6, 0.7), '#f0dcc0', { s: [0.55, 13, 0.55] }); b.add(P.cyl(8, 0.8), '#c9b09a', { s: [1.7, 1.2, 1.7] }); b.add(P.oct(), '#ffc15a', { p: [0, 13.8, 0], s: [0.95, 1.3, 0.95], g: 1 }); b.add(P.cone(4), '#ffffff', { p: [0.4, 10.7, 0], r: [0, 0, -Math.PI / 2], s: [1.9, 7, 0.16], w: 0.016, j: 0.03 }); b.add(P.cone(4), '#fff1dc', { p: [0.4, 10.7, 0], r: [0, 0, -Math.PI / 2], s: [0.8, 4.4, 0.24], w: 0.016 }); return b.geo(2); },
  fenerdirek: b => { b.add(P.cyl(6, 0.75), '#6a4631', { s: [0.7, 10, 0.7], c2: '#8a5a3c' }); b.add(P.cyl(6, 0.7), '#a08a7c', { s: [1.9, 1.4, 1.9] }); b.add(P.cyl(6, 1.2), '#ffd27a', { p: [0, 10, 0], s: [1.3, 2.4, 1.3], g: 1 }); b.add(P.cone(6), '#f5b83d', { p: [0, 12.4, 0], s: [2.3, 2, 2.3] }); return b.geo(2); },
};
// Yatak öğeleri: mal -> istif
const ITEMS = {
  odun: b => { const log = (x, y, z, r, l) => { b.add(P.cyl(6, 1, true), '#7d4e34', { p: [x - l / 2, y, z], r: [0, 0, -Math.PI / 2], s: [r, l, r], c2: '#a06a44' }); for (const e of [-1, 1]) { b.add(P.disc(6), '#a86b3c', { p: [x + e * l / 2, y, z], r: [0, 0, -e * Math.PI / 2], s: r }); b.add(P.disc(6), '#f0c890', { p: [x + e * (l / 2 + 0.05), y, z], r: [0, 0, -e * Math.PI / 2], s: r * 0.78 }); } }; log(0, 1.1, -2.3, 1.15, 9); log(0.4, 1.1, 0, 1.15, 9.6); log(-0.2, 1.1, 2.3, 1.15, 8.8); log(0, 3, -1.15, 1.1, 9.2); log(0.3, 3, 1.15, 1.1, 8.6); log(0, 4.8, 0, 1.05, 9); b.add(P.cyl(8, 0.85), '#7d4e34', { p: [6.6, 0, 4], s: [1.7, 2, 1.7] }); b.add(P.cyl(8), '#f0c890', { p: [6.6, 2, 4], s: [1.35, 0.12, 1.35] }); b.add(P.box(), '#8a5a3c', { p: [6.6, 2, 4], r: [0, 0.5, 0.5], s: [0.3, 2.8, 0.3] }); return b.geo(2); },
  kum: b => { for (const [x, z, R, h, n] of [[0, 0, 6, 6.2, 10], [4.8, 2, 3.8, 3.7, 8], [-3.8, 3.2, 3.2, 2.7, 7]]) { b.add(P.cyl(n, 0.62, true), '#d9963a', { p: [x, -0.4, z], s: [R, h * 0.5, R * 0.94], c2: '#f0bd58', j: 0.05 }); b.add(P.cyl(n, 0.4, true), '#f0bd58', { p: [x, h * 0.5 - 0.4, z], s: [R * 0.62, h * 0.33, R * 0.58], c2: '#ffdc80', j: 0.05 }); b.add(P.cone(n), '#ffdc80', { p: [x, h * 0.83 - 0.4, z], s: [R * 0.248, h * 0.13, R * 0.232], c2: '#fff0b0' }); } for (let i = 0; i < 5; i++) b.add(P.oct(), '#fff2b8', { p: [Math.sin(i * 2.4) * 3.7, 2.7, Math.cos(i * 2.4) * 3.4], s: 0.5, g: 0.7 }); return b.geo(); },
  mantar: b => { shroom(b, 0, 0, 7, 3.8, '#c43f63', { cap2: '#f58a94', n: 9, m: 3, dots: 5, glow: 0.3, w: 0.006 }); shroom(b, 4, 1.8, 4.6, 2.6, '#d8627f', { cap2: '#ffb0a8', n: 8, m: 3, dots: 3, w: 0.006 }); shroom(b, -3, 2.6, 3.8, 2.2, '#c43f63', { cap2: '#f58a94', n: 7, m: 3, dots: 2, w: 0.006 }); shroom(b, 0.8, -3.6, 2.8, 1.7, '#d8627f', { cap2: '#ffb0a8', n: 6, m: 3, dots: 0 }); return b.geo(2); },
  buz: b => { const cube = (x, y, z, s, r) => { b.add(P.box(), '#3fa8d8', { p: [x, y, z], r: [0, r, 0], s: [s, s * 0.86, s], c2: '#9fe2fa', g: 0.35, j: 0.1 }); b.add(P.box(), '#f2fcff', { p: [x, y + s * 0.86, z], r: [0, r, 0], s: [s * 0.94, 0.3, s * 0.94], j: 0.02 }); }; cube(-2.4, 0, 0, 4.4, 0.1); cube(2.4, 0, 0.6, 4.2, -0.2); cube(0, 0, 4, 3.4, 0.5); cube(-0.2, 4, 0.3, 3.9, 0.35); return b.geo(); },
  demir: b => { b.add(P.ico(1), '#4b4552', { p: [0, 2, 0], s: [4.6, 4, 4], c2: '#8d8794', d: 0.17, j: 0.1 }); b.add(P.ico(0), '#4b4552', { p: [4.4, 1, 1.6], s: [2.3, 2, 2.1], c2: '#8d8794', d: 0.15 }); b.add(P.ico(0), '#544a55', { p: [-3.6, 0.8, 2.6], s: 1.8, c2: '#938b98', d: 0.15 }); for (let i = 0; i < 10; i++) { const a = i * 2.4, e = 0.25 + (i % 4) * 0.3; b.add(P.oct(), i % 3 ? '#e07a45' : '#d5dcec', { p: [Math.sin(a) * Math.cos(e) * 4.2, 2 + Math.sin(e) * 3.7, Math.cos(a) * Math.cos(e) * 3.7], r: [a, e, 0], s: [1, 0.6, 0.75], g: 0.15 }); } return b.geo(2); },
};

// Yüksekten bakışta kullanılan sade eşlenikler
const FAR_Y = 260, LOD = {
  agac: b => { b.add(P.cyl(3, 0.6, true), '#6e4630', { s: [0.85, 5, 0.85] }); b.add(P.ico(0), '#4f8a4e', { p: [0, 7.3, 0], s: [3.8, 4, 3.8], c2: '#a4c862' }); return b.geo(5); },
  cicekagac: b => { b.add(P.ico(0), '#cf6f8c', { p: [0, 6.8, 0], s: [3.7, 3.4, 3.5], c2: '#f9bcc4' }); return b.geo(5); },
  karcam: b => { for (let i = 0; i < 2; i++) { b.add(P.cone(5), '#2f6f62', { p: [0, 1.5 + i * 4.6, 0], s: [3.6 - i * 1.4, 5.6, 3.6 - i * 1.4] }); b.add(P.cone(5), '#f4faff', { p: [0, 3.4 + i * 4.6, 0], s: [2.7 - i * 1.1, 4.2, 2.7 - i * 1.1] }); } return b.geo(4); },
  mantarorta: b => { shroom(b, 0, 0, 10, 4.6, '#3b8f99', { cap2: '#7fe0d0', n: 6, dots: 0, glow: 0.6, under: '#ffd58a' }); return b.geo(3); },
  mantardev: b => { shroom(b, 0, 0, 24, 11, '#a83f72', { cap2: '#ec7f94', n: 9, glow: 0.5, dots: 5 }); return b.geo(6); },
  odun: b => { for (const [z, y] of [[-2.3, 0], [0, 0], [2.3, 0], [-1.1, 2], [1.1, 2], [0, 3.9]]) b.add(P.box(), '#7d4e34', { p: [0, y, z], s: [9, 2.1, 2], c2: '#a87046' }); return b.geo(2); },
  kum: b => { b.add(P.cone(6), '#dd9c3c', { p: [0, -0.4, 0], s: [6, 6.4, 5.6], c2: '#ffe08a' }); b.add(P.cone(5), '#dd9c3c', { p: [4.6, -0.4, 2], s: [3.8, 3.8, 3.6], c2: '#ffdf86' }); return b.geo(); },
  mantar: b => { shroom(b, 0, 0, 7, 3.8, '#c43f63', { cap2: '#f58a94', n: 6, dots: 0 }); shroom(b, 4, 1.8, 4.6, 2.6, '#d8627f', { cap2: '#ffb0a8', n: 5, dots: 0 }); return b.geo(2); },
  buz: b => { for (const [x, y, z, e] of [[-2.4, 0, 0, 4.4], [2.4, 0, 0.6, 4.2], [0, 3.9, 0.3, 3.9]]) b.add(P.box(), '#3fa8d8', { p: [x, y, z], s: e, c2: '#c4f0fc', g: 0.35 }); return b.geo(); },
  demir: b => { b.add(P.ico(0), '#4b4552', { p: [0, 2, 0], s: [4.8, 4, 4.2], c2: '#a39dab' }); b.add(P.oct(), '#e07a45', { p: [2, 4, 2], s: 1.5 }); b.add(P.oct(), '#d5dcec', { p: [-2, 4, 1.5], s: 1.3 }); return b.geo(2); },
};

// ---------------------------------------------------------------- kentler
const plaza = (b, c, c2, r = 33) => { b.add(P.cyl(28, 0.97), c, { p: [0, -1.5, 0], s: [r, 2.3, r], c2 }); };
const TOWNS = {
  merkez(b) {
    plaza(b, '#c9a88e', '#ecd2b0'); b.add(P.cyl(28), '#d9b998', { p: [0, 0.8, 0], s: [17, 0.5, 17] });
    // saat kulesi
    b.add(P.box(), '#d8b89c', { s: [17, 11, 17], c2: '#f1dabb' }); b.add(P.box(), '#c98a72', { p: [0, 11, 0], s: [18.4, 1.4, 18.4] });
    b.add(P.box(), '#e7c9a6', { p: [0, 12, 0], s: [11.5, 34, 11.5], c2: '#fff1dc', j: 0.03 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) { b.add(P.box(), '#c98a72', { p: [x * 5.6, 12, z * 5.6], s: [2, 34, 2] }); b.add(P.cone(6), '#2f6f62', { p: [x * 7.6, 12.4, z * 7.6], s: [1.7, 6, 1.7], c2: '#4f9484' }); b.add(P.cyl(6), '#fff1dc', { p: [x * 7.1, 61, z * 7.1], s: [1.4, 5, 1.4] }); b.add(P.cone(6), '#d9583b', { p: [x * 7.1, 66, z * 7.1], s: [2.3, 7, 2.3], c2: '#f08a5c' }); }
    b.add(P.box(), '#c98a72', { p: [0, 45, 0], s: [15.5, 1.6, 15.5] }); b.add(P.box(), '#fff1dc', { p: [0, 46.6, 0], s: [14, 13.4, 14], j: 0.02 }); b.add(P.box(), '#c98a72', { p: [0, 60, 0], s: [16.6, 1.6, 16.6] });
    b.add(P.cone(4), '#b8402f', { p: [0, 61.6, 0], r: [0, Math.PI / 4, 0], s: [10.6, 24, 10.6], c2: '#f08a5c' }); b.add(P.ico(1), '#f5b83d', { p: [0, 86.4, 0], s: 1.9, g: 0.5 }); b.add(P.cone(5), '#f5b83d', { p: [0, 87.5, 0], s: [0.6, 6, 0.6] });
    for (let i = 0; i < 4; i++) b.at(0, 0, 0, i * Math.PI / 2, 1, () => { b.add(P.cyl(20), '#8a5a3c', { p: [0, 53.3, 7], r: [Math.PI / 2, 0, 0], s: [6.2, 0.5, 6.2] }); b.add(P.cyl(20), '#fff0c4', { p: [0, 53.3, 7.3], r: [Math.PI / 2, 0, 0], s: [5.5, 0.4, 5.5], g: 0.95, j: 0 }); for (let k = 0; k < 12; k++) b.add(P.box(), '#5e3b30', { p: [Math.sin(k * TAU / 12) * 4.7, 53.3 + Math.cos(k * TAU / 12) * 4.7 - 0.4, 7.75], s: [0.45, k % 3 ? 0.6 : 1.1, 0.1] }); for (const y of [18, 26, 34]) { win(b, -1.8, y, 5.85, 0, 1.7, 3.4); win(b, 1.8, y, 5.85, 0, 1.7, 3.4); } b.add(P.box(), '#6a3f30', { p: [0, 0, 8.3], s: [5, 7.4, 0.8] }); for (const s of [-1, 1]) win(b, s * 5.4, 5.6, 8.62, 0, 2, 3); });
    const wall = ['#fff1dc', '#f2a69a', '#9fd6d2', '#f7d58a', '#fff1dc', '#c9b0dc', '#f7c3a0'], roof = ['#d9583b', '#5e548e', '#d9583b', '#2f6f62', '#2b7f92', '#d9583b', '#8a4a5e'];
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; b.at(Math.sin(a) * 24.5, 0.8, Math.cos(a) * 24.5, a, 1, () => house(b, { w: 10.5, d: 8.5, h: 12 + (i * 5 % 4) * 2.2, rh: 7.5, wall: wall[i], roof: roof[i], floors: 3 }));
      const q = a + TAU / 14; tent(b, Math.sin(q) * 28, Math.cos(q) * 28, q, ['#d9583b', '#2fb6c9', '#f5b83d', '#9b6bff'][i % 4]); b.at(Math.sin(q) * 31.5, 0.8, Math.cos(q) * 31.5, q, 1, () => { for (const s of [-1, 1]) { b.add(P.cyl(6, 0.8), '#e7c9a6', { p: [s * 4.6, 0, 0], s: [0.9, 9, 0.9] }); lantern(b, s * 4.6, 10.2, 0, 1); } });
      for (let k = 1; k < 9; k++) { const f = k / 9, r = lerp(6.5, 24, f); lantern(b, Math.sin(a) * r, lerp(43, 21, f) - Math.sin(f * Math.PI) * 6, Math.cos(a) * r, 0.62); } }
  },
  col(b) {
    plaza(b, '#d59a62', '#f3d09a'); const w = '#f2d3a2', w2 = '#fdebc8';
    b.add(P.cyl(8, 0.96), '#d8a56e', { s: [18, 6, 18], c2: w }); b.add(P.cyl(16), w, { p: [0, 6, 0], s: [14.4, 13, 14.4], c2: w2, j: 0.03 }); b.add(P.cyl(16), '#2f8fa8', { p: [0, 17, 0], s: [15, 1.6, 15] });
    b.add(P.dome(16, 6), '#1f8fa6', { p: [0, 18.6, 0], s: [14.6, 16.5, 14.6], c2: '#7fdcd8', j: 0.05 }); for (let i = 0; i < 8; i++) b.add(P.torus(0.02, 4, 10, Math.PI / 2), '#f5b83d', { p: [0, 18.6, 0], r: [0, i * TAU / 8, 0], s: [14.8, 16.7, 20], g: 0.3 }); b.add(P.ico(1), '#f5b83d', { p: [0, 36.4, 0], s: 1.8, g: 0.5 }); b.add(P.cone(6), '#f5b83d', { p: [0, 37, 0], s: [0.8, 9, 0.8], g: 0.3 });
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) * TAU / 8; win(b, Math.sin(a) * 14.3, 12, Math.cos(a) * 14.3, a, 2.6, 5); }
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + TAU / 8, x = Math.sin(a) * 23, z = Math.cos(a) * 23; b.add(P.box(), w, { p: [x, 0, z], s: [7, 8, 7], c2: w2 }); b.add(P.cyl(10, 0.8), w, { p: [x, 8, z], s: [2.7, 32, 2.7], c2: w2 }); b.add(P.cyl(10, 1.25), '#d59a62', { p: [x, 31, z], s: [2.6, 2, 2.6] }); b.add(P.cyl(10), '#2f8fa8', { p: [x, 39.6, z], s: [2.6, 1.2, 2.6] }); b.add(P.dome(10, 4), '#f0a93a', { p: [x, 40.8, z], s: [2.9, 5.4, 2.9], c2: '#ffdf86', g: 0.2 }); b.add(P.cone(5), '#f5b83d', { p: [x, 45.8, z], s: [0.4, 4.4, 0.4] }); for (const y of [16, 25, 36]) for (let k = 0; k < 4; k++) win(b, x + Math.sin(k * TAU / 4) * 2.62, y, z + Math.cos(k * TAU / 4) * 2.62, k * TAU / 4, 1, 2.4); }
    const dc = ['#d9583b', '#2fb6c9', '#f0a93a', '#fff1dc'];
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + 0.12, r = 27 + (i % 2) * 1.5, h = 6 + (i * 7 % 5) * 1.6; if (i % 3 === 1) { palm(b, Math.sin(a) * (r + 1), Math.cos(a) * (r + 1), 11 + i % 4); continue; } b.at(Math.sin(a) * r, 0.8, Math.cos(a) * r, a, 1, () => { b.add(P.box(), i % 2 ? w : '#eec08a', { s: [8, h, 7.4], c2: w2, j: 0.03 }); b.add(P.box(), '#d59a62', { p: [0, h, 0], s: [8.6, 0.9, 8] }); if (i % 2) b.add(P.dome(10, 4), dc[i % 4], { p: [0, h + 0.8, 0], s: [3.3, 3.6, 3.3], c2: '#ffe3b0' }); else b.add(P.box(), w, { p: [-1.4, h + 0.8, -1], s: [4, 3.4, 4], c2: w2 }); b.add(P.box(), '#7a4a34', { p: [0, 0, 3.7], s: [2, 3.4, 0.4] }); for (const s of [-1, 1]) win(b, s * 2.7, h * 0.62, 3.85, 0, 1.2, 1.9); win(b, 4.1, h * 0.6, 0, Math.PI / 2); win(b, -4.1, h * 0.6, 0, -Math.PI / 2); b.add(P.box(), dc[(i + 1) % 3], { p: [0, 3.8, 5], r: [0.35, 0, 0], s: [4.4, 0.25, 3] }); }); }
  },
  buzul(b) {
    plaza(b, '#8fb9d2', '#eef8fd'); const R = b.R;
    crystal(b, 0, 0, 0, 8, 74, 0, 0.3, '#5aa6d6', '#a6e6ff', 0.55); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; crystal(b, Math.sin(a) * 8.5, 0, Math.cos(a) * 8.5, 4 + (i % 2), 34 + (i * 5 % 4) * 6, 0.16, a, ['#6ab8e0', '#8f9fe6', '#5fc4d8'][i % 3], '#a6e6ff', 0.55); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; crystal(b, Math.sin(a) * 15.5, 0, Math.cos(a) * 15.5, 1.8, 10 + (i % 3) * 4, 0.34, a, '#5fb4dc', '#c8f2ff', 0.6); }
    b.add(P.torus(0.045, 5, 28, TAU), '#f5b83d', { p: [0, 40, 0], r: [Math.PI / 2, 0, 0], s: [12, 12, 12], g: 0.6 });
    for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + 0.2, x = Math.sin(a) * 26, z = Math.cos(a) * 26; b.at(x, 0.8, z, a, 1, () => { if (i % 2) { b.add(P.dome(10, 4), '#b4d6e8', { s: [5.4, 5, 5.4], c2: '#ffffff', j: 0.09 }); b.add(P.cyl(8), '#cfe6f2', { p: [0, 1.6, 3.6], r: [Math.PI / 2, 0, 0], s: [2.2, 3.6, 2.2] }); b.add(P.cyl(8), WIN, { p: [0, 1.6, 7.1], r: [Math.PI / 2, 0, 0], s: [1.6, 0.2, 1.6], g: 2 }); for (const s of [-1, 1]) win(b, s * 3.3, 3, 3.9, s * 0.7, 1.2, 1.2); b.add(P.cyl(5), '#8a5a3c', { p: [-2, 3.6, -1], s: [0.5, 3.4, 0.5] }); }
      else { house(b, { w: 7.6, d: 7, h: 6.5 + (i % 4), rh: 9.5, wall: ['#c98a5e', '#d9a07a', '#b8705a'][i % 3], roof: '#f4fbff', floors: 1 }); for (let k = -3; k <= 3; k++) for (const s of [-1, 1]) b.add(P.cone(4), '#c9effc', { p: [s * 4.8, 6 + (i % 4), k * 1.1], r: [Math.PI, 0, 0], s: [0.32, 1.4 + (k & 1), 0.32], g: 0.3 }); } }); }
    for (let i = 0; i < 11; i++) { const a = (i + 0.5) / 11 * TAU + 0.2; b.add(P.cyl(5), '#6a4631', { p: [Math.sin(a) * 31, 0.6, Math.cos(a) * 31], s: [0.35, 7, 0.35] }); lantern(b, Math.sin(a) * 31, 8.4, Math.cos(a) * 31, 1); }
  },
  orman(b) {
    plaza(b, '#5b4a78', '#8f7aa6');
    const ev = (x, z, h, R, cap, cap2, a) => { shroom(b, x, z, h, R, cap, { cap2, glow: 0.45, n: 14, dots: 10 }); const sr = Math.max(h * 0.09, R * 0.2) * 1.35; for (let k = 0; k < Math.ceil(h / 9); k++) for (let q = 0; q < 3; q++) { const e = a + (q - 1) * 1.1 + k, y = 5 + k * 8.5, r = sr * (1 - 0.38 * y / h) * 0.98; if (y < h * 0.8) win(b, x + Math.sin(e) * r, y, z + Math.cos(e) * r, e, 1.6, 2.2); } b.add(P.box(), '#6a3f30', { p: [x + Math.sin(a) * sr * 0.95, 0, z + Math.cos(a) * sr * 0.95], r: [0, a, 0], s: [2, 3.6, 0.6] }); b.add(P.cone(6), '#f5b83d', { p: [x + Math.sin(a) * sr * 1.1, 3.8, z + Math.cos(a) * sr * 1.1], s: [1.8, 1, 1.4] }); };
    ev(0, 0, 58, 23, '#b03a5c', '#f58a94', 0); shroom(b, 0, 0, 34, 14.5, '#7a4fa8', { cap2: '#c78be0', n: 14, dots: 9, glow: 0.45 }); b.add(P.cyl(10, 1.15), '#8a5a3c', { p: [0, 17, 0], s: [8.6, 1.2, 8.6] }); for (let i = 0; i < 12; i++) { b.add(P.box(), '#a86b3c', { p: [Math.sin(i * TAU / 12) * 9.4, 18, Math.cos(i * TAU / 12) * 9.4], s: [0.4, 2, 0.4] }); if (i % 2) lantern(b, Math.sin(i * TAU / 12) * 9.4, 21, Math.cos(i * TAU / 12) * 9.4, 0.7); }
    for (let i = 0; i < 26; i++) { const a = i * 0.42; b.add(P.box(), '#a86b3c', { p: [Math.sin(a) * 7.6, 0.8 + i * 0.62, Math.cos(a) * 7.6], r: [0, a, 0], s: [2, 0.5, 3.6] }); }
    const cs = [['#3b8f99', '#8fe6d8'], ['#c0567c', '#ffb0a8'], ['#d98a3d', '#ffdb8f'], ['#7a4fa8', '#c78be0']];
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, r = 25 + (i % 2) * 1.5; ev(Math.sin(a) * r, Math.cos(a) * r, 11 + (i * 5 % 4) * 3.6, 6 + (i % 3) * 0.9, ...cs[i % 4], a); const q = a + TAU / 18; b.add(P.cyl(5), '#4d3a4e', { p: [Math.sin(q) * 31, 0, Math.cos(q) * 31], s: [0.35, 5.6, 0.35] }); lantern(b, Math.sin(q) * 31, 6.8, Math.cos(q) * 31, 1.1); }
  },
  volkan(b) {
    plaza(b, '#382d37', '#6d5558'); const st = '#4b3e49', s2 = '#8a7076';
    b.add(P.cyl(8, 0.93), '#3f343f', { s: [26, 9, 26], c2: '#77606a' }); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; b.add(P.box(), s2, { p: [Math.sin(a) * 23.2, 8.6, Math.cos(a) * 23.2], r: [0, a, 0], s: [3.2, 2.4, 1.8] }); }
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) * TAU / 8; b.at(Math.sin(a) * 23.4, 0, Math.cos(a) * 23.4, a, 1, () => { if (i % 2) { b.add(P.box(), '#ff8a3a', { p: [0, 0, 0.4], r: [-0.07, 0, 0], s: [2.6, 8.6, 0.8], c2: '#ffc14f', g: -1 }); b.add(P.box(), '#ff7a2e', { p: [0, 0.4, 5], s: [2.4, 0.6, 9], g: -1 }); } else { b.add(P.box(), '#2b2029', { p: [0, 0, 0.2], s: [5, 6.4, 1.2] }); for (const s of [-1, 1]) win(b, s * 4.8, 5.4, 0.9, 0, 1.3, 2.2); } }); }
    b.add(P.box(), st, { p: [0, 9, 0], s: [21, 20, 21], c2: s2, j: 0.05 }); b.add(P.box(), '#a34a38', { p: [0, 27, 0], s: [22, 1.6, 22] }); for (let i = -2; i <= 2; i++) for (const s of [-1, 1]) { b.add(P.box(), s2, { p: [i * 4.6, 29, s * 9.8], s: [2.6, 2.6, 1.8] }); b.add(P.box(), s2, { p: [s * 9.8, 29, i * 4.6], s: [1.8, 2.6, 2.6] }); }
    for (let f = 0; f < 4; f++) b.at(0, 0, 0, f * Math.PI / 2, 1, () => { for (const x of [-5.5, 0, 5.5]) for (const y of [15, 22]) win(b, x, y, 10.65, 0, 1.6, 3); b.add(P.box(), '#c23b30', { p: [0, 11, 10.8], s: [0.1, 0.1, 0.1] }); });
    for (const x of [-1, 1]) for (const z of [-1, 1]) { b.add(P.cyl(8, 0.86), st, { p: [x * 13, 6, z * 13], s: [5, 30, 5], c2: s2 }); b.add(P.cyl(8), '#a34a38', { p: [x * 13, 35, z * 13], s: [5.3, 1.4, 5.3] }); b.add(P.cone(8), '#8f3330', { p: [x * 13, 36.4, z * 13], s: [5.6, 11, 5.6], c2: '#d9583b' }); for (const y of [18, 28]) for (let k = 0; k < 3; k++) { const a = Math.atan2(x, z) + (k - 1) * 0.8; win(b, x * 13 + Math.sin(a) * 4.7, y, z * 13 + Math.cos(a) * 4.7, a, 1.2, 2.6); } flag(b, x * 13, 46, z * 13, 7, '#f5b83d', x * 0.4); }
    // dev örs
    const ir = '#5d6272', i2 = '#a9b2c6'; b.add(P.box(), ir, { p: [0, 29, 0], s: [15, 4, 11], c2: '#7d8496' }); b.add(P.box(), ir, { p: [0, 33, 0], s: [8, 7, 7] }); b.add(P.box(), '#ff8a3a', { p: [0, 39.4, 0], s: [20.4, 1, 11.4], g: -1 }); b.add(P.box(), '#747b8e', { p: [-1, 40.4, 0], s: [22, 7.6, 12], c2: i2, j: 0.04 }); b.add(P.cone(8), '#747b8e', { p: [9.6, 44.6, 0], r: [0, 0, -Math.PI / 2 + 0.1], s: [3.7, 17, 5.4], c2: i2 }); b.add(P.box(), '#747b8e', { p: [-14.5, 43.4, 0], s: [6, 4.6, 9], c2: i2 });
    b.at(-2, 48, 0, 0.5, 1, () => { b.add(P.cyl(6), '#8a5a3c', { p: [0, 1.4, 0], r: [0, 0, 1.1], s: [0.9, 18, 0.9] }); b.add(P.box(), '#474b5a', { p: [1.4, 0, 0], r: [0, 0, 1.1], s: [6, 9, 6], c2: '#8d95aa' }); });
    for (const [x, z, h] of [[-20, 3, 40], [20, -5, 34]]) { b.add(P.cyl(8, 0.66), '#5a4850', { p: [x, 0, z], s: [4.4, h, 4.4], c2: '#9a7a78' }); b.add(P.cyl(8, 1.1), '#3a2e36', { p: [x, h, z], s: [3.2, 2.4, 3.2] }); b.add(P.cyl(8), '#ffb04a', { p: [x, h + 2.2, z], s: [2.6, 0.5, 2.6], g: -1 }); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; b.at(Math.sin(a) * 29, 0.7, Math.cos(a) * 29, a, 1, () => house(b, { w: 7, d: 5.6, h: 5.5 + i % 3, rh: 4.6, wall: '#8a6e6c', roof: i % 2 ? '#8f3330' : '#3f343f', beam: '#4a3338', floors: 1 })); }
  },
  cayir(b) {
    plaza(b, '#8a9a55', '#b9cf78'); b.add(P.cyl(20), '#dcbf92', { p: [0, 0.8, 0], s: [15, 0.35, 15] });
    b.at(0, 1, 0, 0, 1, () => mill(b, 52, '#eecfa6', '#c94f3a'));
    const wall = ['#fff1dc', '#ffdcb0', '#f7c3a0', '#fff1dc'], roof = ['#d8a44e', '#c98a4b', '#d9583b', '#e0b25c'];
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.35; b.at(Math.sin(a) * 25.5, 0.8, Math.cos(a) * 25.5, a, 1, () => { if (i === 4) { b.add(P.box(), '#b8402f', { s: [13, 9, 10], c2: '#d9583b' }); b.add(P.cyl(8, 0.55), '#7a4038', { p: [0, 9, -5.4], r: [0, 0, 0], s: [0.1, 0.1, 0.1] }); b.add(P.gable(), '#6e4a44', { p: [0, 8.6, 0], s: [15, 7, 12], c2: '#a87060' }); b.add(P.gable(), '#fff1dc', { p: [0, 9, 0], s: [12, 5.6, 12.2] }); b.add(P.box(), '#fff1dc', { p: [0, 0, 5], s: [5.4, 6, 0.3] }); b.add(P.box(), '#8f3330', { p: [0, 0, 5.1], s: [4.6, 5.4, 0.4] }); win(b, 0, 11, 6.2, 0, 2, 2); } else house(b, { w: 9, d: 7.6, h: 7 + (i % 3) * 1.4, rh: 7, wall: wall[i % 4], roof: roof[i % 4], floors: i % 3 ? 2 : 1 }); });
      const q = a + TAU / 18, x = Math.sin(q) * 29.5, z = Math.cos(q) * 29.5; if (i % 3 === 0) { b.add(P.cyl(6, 0.6), '#6e4630', { p: [x, 0, z], s: [0.9, 5, 0.9] }); blob(b, '#4f8a4e', '#9cc55e', [x, 8, z], [4, 3.6, 4]); blob(b, '#69a24f', '#b4d267', [x + 1, 11, z], [2.7, 2.4, 2.7]); } else if (i % 3 === 1) { for (let k = 0; k < 3; k++) b.add(P.cyl(9), '#d9b45c', { p: [x + (k - 1) * 1.4 + 1.4, 2.2 + (k === 1 ? 2.4 : 0), z + (k - 1) * 1.6], r: [0, 0.4, Math.PI / 2], s: [1.6, 3, 1.6], c2: '#f3dc92' }); } else { b.add(P.cyl(8, 0.95), '#a89a94', { p: [x, 0.6, z], s: [2, 2.2, 2] }); b.add(P.gable(), '#d9583b', { p: [x, 6, z], s: [5, 2, 4] }); for (const s of [-1, 1]) b.add(P.box(), '#8a5a3c', { p: [x + s * 1.7, 2, z], s: [0.4, 4.2, 0.4] }); } }
    for (let i = 0; i < 40; i++) { const a = i / 40 * TAU; if (i % 10 < 2) continue; b.add(P.box(), '#c9976a', { p: [Math.sin(a) * 32.4, 0.4, Math.cos(a) * 32.4], r: [0, a, 0], s: [0.7, 2.8, 0.5] }); b.add(P.box(), '#dcae7e', { p: [Math.sin(a + 0.04) * 32.4, 2, Math.cos(a + 0.04) * 32.4], r: [0, a, 0], s: [4.6, 0.5, 0.35] }); }
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; b.add(P.cyl(5), '#6a4631', { p: [Math.sin(a) * 16, 0.8, Math.cos(a) * 16], s: [0.35, 6, 0.35] }); lantern(b, Math.sin(a) * 16, 7.8, Math.cos(a) * 16, 0.9); }
  },
};

// ---------------------------------------------------------------- dünya kenarındaki dev nirengi adaları (diyarı uzaktan tanıtır)
const isleBase = (b, r, top, rock) => { b.add(P.cyl(13, 0.94), rock, { p: [0, -16, 0], s: [r, 17, r], c2: top, d: 0.06 }); b.add(P.cyl(11, 0.55), '#4c3c5c', { p: [0, -62, 0], s: [r * 0.52, 48, r * 0.52], c2: rock, d: 0.12 }); b.add(P.cyl(11, 0.55), '#4c3c5c', { p: [0, -62, 0], s: [r * 0.8, 47, r * 0.8], c2: rock, d: 0.12 }); b.add(P.cone(9), '#3b2f52', { p: [0, -60, 0], r: [Math.PI, 0, 0], s: [r * 0.78, 70, r * 0.78], c2: '#5e4a6a', d: 0.12 }); };
const ISLES = {
  cayir(b) { isleBase(b, 92, '#8fb65a', '#8a6a58'); b.add(P.cyl(9, 0.45), '#5f3d2e', { p: [0, -4, 0], s: [26, 92, 26], c2: '#8a5a3c', d: 0.08 }); for (let i = 0; i < 6; i++) b.add(P.cone(5), '#6e4630', { p: [Math.sin(i) * 16, 14, Math.cos(i) * 16], r: [1.95, i, 0], s: [8, 48, 8] }); for (const [x, y, z, r] of [[0, 118, 0, 58], [44, 98, 18, 36], [-42, 102, 22, 38], [6, 96, -46, 36], [10, 152, -4, 38], [-18, 100, 48, 30]]) blob(b, '#3f7a4c', '#a9cf63', [x, y, z], [r, r * 0.74, r], 0); for (let i = 0; i < 16; i++) lantern(b, Math.sin(i * 2.4) * 46, 74 + (i % 4) * 7, Math.cos(i * 2.4) * 46, 3); },
  col(b) { isleBase(b, 100, '#e9bd74', '#b86a4a'); for (let i = 0; i < 7; i++) b.add(P.cyl(4, 0.93), i % 2 ? '#d99a5c' : '#edc283', { p: [0, i * 17 - 2, 0], r: [0, Math.PI / 4, 0], s: [92 - i * 12.6, 17, 92 - i * 12.6], c2: '#f7d9a0' }); b.add(P.cone(4), '#f5b83d', { p: [0, 117, 0], r: [0, Math.PI / 4, 0], s: [15, 24, 15], c2: '#ffe9a0', g: 0.8 }); for (let k = 0; k < 4; k++) b.at(0, 0, 0, k * Math.PI / 2, 1, () => { b.add(P.box(), '#c98350', { p: [0, 0, 44], r: [-0.62, 0, 0], s: [14, 106, 8] }); b.add(P.quad(), WIN, { p: [0, 122, 0], s: 0.1, g: 1 }); }); for (const s of [-1, 1]) for (const e of [-1, 1]) { b.add(P.cyl(4, 0.6), '#d99a5c', { p: [s * 70, 0, e * 40], s: [7, 62, 7], c2: '#f7d9a0' }); b.add(P.cone(4), '#f5b83d', { p: [s * 70, 62, e * 40], s: [4.4, 9, 4.4], g: 0.8 }); } },
  orman(b) { isleBase(b, 92, '#6d5a8c', '#4d3f6c'); shroom(b, 0, 0, 150, 78, '#a83f72', { cap2: '#f58a94', n: 18, dots: 14, glow: 0.5 }); shroom(b, 52, 20, 84, 38, '#3b8f99', { cap2: '#8fe6d8', n: 14, dots: 9, glow: 0.5, under: '#ffd58a' }); shroom(b, -50, 30, 62, 30, '#7a4fa8', { cap2: '#c78be0', n: 13, dots: 8, glow: 0.5 }); shroom(b, -20, -56, 48, 24, '#d98a3d', { cap2: '#ffdb8f', n: 12, dots: 6, glow: 0.5 }); },
  buzul(b) { isleBase(b, 96, '#eef8fd', '#7fa8c4'); crystal(b, 0, -5, 0, 26, 180, 0.03, 0.3, '#3f8cc8', '#c4f0ff', 0.5); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; crystal(b, Math.sin(a) * 36, -5, Math.cos(a) * 36, 11 + (i % 3) * 3, 66 + (i * 5 % 4) * 20, 0.24, a, ['#6ab8e0', '#8f9fe6', '#5fc4d8'][i % 3], '#b8ecff', 0.5); } for (let i = 0; i < 8; i++) b.add(P.ico(0), '#dfeffa', { p: [Math.sin(i * 0.8) * 70, 0, Math.cos(i * 0.8) * 70], s: [17, 10, 15], c2: '#ffffff', d: 0.15 }); },
  volkan(b) { isleBase(b, 104, '#6a5054', '#4a3a44'); b.add(P.cyl(14, 0.5, true), '#352b36', { p: [0, -4, 0], s: [98, 72, 98], c2: '#5e464a', d: 0.06, j: 0.12 }); b.add(P.cyl(14, 0.42, true), '#54404a', { p: [0, 60, 0], s: [52, 76, 52], c2: '#9a6a5c', d: 0.06, j: 0.12 }); b.add(P.cyl(14, 0.2), '#ff6b2e', { p: [0, 134, 0], r: [Math.PI, 0, 0], s: [21.5, 24, 21.5], c2: '#ffd36a', g: -1.2 }); for (let i = 0; i < 6; i++) { const a = i * 1.05; for (let k = 0; k < 8; k++) { const y = 128 - k * 16, r = y > 66 ? lerp(52, 22.5, (y - 60) / 74) : lerp(97, 52, y / 66), q = a + Math.sin(k * 1.4 + i * 2) * 0.13; b.add(P.box(), k < 3 ? '#ffb04a' : '#ff6b2e', { p: [Math.sin(q) * r, y - 14, Math.cos(q) * r], r: [y > 78 ? -0.38 : -0.6, q, 0], s: [10 - k * 0.7, 20, 13], g: -1 }); } } },
  gezgin(b) { b.add(P.cyl(9, 0.95), '#8a6a58', { p: [0, -8, 0], s: [30, 9, 30], c2: '#a4c766', d: 0.07 }); b.add(P.cone(8), '#4c3c5c', { p: [0, -7, 0], r: [Math.PI, 0, 0], s: [27, 46, 27], c2: '#7a5c66', d: 0.12 }); for (const [x, z, s] of [[-14, 6, 1.5], [-8, -12, 1.2], [15, -6, 1.7], [6, 15, 1.1]]) { b.add(P.cyl(5, 0.7), '#6e4630', { p: [x, 0, z], s: [1.2 * s, 8 * s, 1.2 * s] }); blob(b, '#4f8a4e', '#a9cf63', [x, 11 * s, z], [6 * s, 5 * s, 6 * s], 0); } b.at(2, 0, 0, 0.6, 1.5, () => house(b, { wall: '#fff1dc', roof: '#d9583b' })); },
};

// ---------------------------------------------------------------- gölgelendirici eklentileri
const VERT_PARS = `
attribute vec2 aFx; varying float vGlow; uniform float uTime, uFar; uniform vec3 uCam; uniform vec3 uBeasts[8];
`;
const VERT_PROJECT = `
vec4 wp;
#ifdef USE_INSTANCING
  vec3 iBase = instanceMatrix[3].xyz, iRel = mat3(instanceMatrix) * transformed; float fd = instanceMatrix[0].w;
  vec2 sway = vec2(sin(uTime * 1.7 + iBase.x * .05 + iBase.z * .03), cos(uTime * 1.3 + iBase.z * .06)) * aFx.y;
  if (fd != 0.) iRel *= 1. - smoothstep(.86, 1., distance(uCam.xz, iBase.xz) / (abs(fd) * uFar));
  if (fd > 0.) {
    float bk = 0.; vec2 bd = vec2(0.);
    for (int i = 0; i < 8; i++) { vec2 dd = iBase.xz - uBeasts[i].xy; float l = length(dd), k = 1. - smoothstep(uBeasts[i].z * .7, uBeasts[i].z * 1.25 + 2., l); if (k > bk) { bk = k; bd = dd / max(l, .01); } }
    iRel.xz += bd * iRel.y * bk * .9; iRel.y *= 1. - .86 * bk;
  }
  iRel.xz += sway; wp = modelMatrix * vec4(iBase + iRel, 1.);
#else
  wp = modelMatrix * vec4(transformed, 1.);
#endif
vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
`;
function patchDecor(mat, U) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + VERT_PARS + 'varying float vWarm;').replace('#include <project_vertex>', VERT_PROJECT + `vGlow = aFx.x;
#ifndef USE_INSTANCING
 vWarm = clamp(exp(-position.y / 13.), 0., 1.) * step(length(position.xz), 36.) * step(0., modelMatrix[3].y);
#else
 vWarm = 0.;
#endif
`).replace('#include <worldpos_vertex>', 'vec4 worldPosition = wp;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow, vWarm; uniform float uNight, uFade;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { // kameranın önüne giren dekor noktalı eriyerek açılır
          float cd = length(vViewPosition) / max(uFade, .01); vec2 px = floor(mod(gl_FragCoord.xy, 4.));
          if (cd < 1. && (cd - .72) / .28 < fract(dot(px, vec2(.5, .25)) + floor(px.y / 2.) * .125 + floor(px.x / 2.) * .0625 + .03)) discard; }
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .5, .2) * vWarm * uNight * .95;
        if (vGlow > 1.5) { totalEmissiveRadiance += diffuseColor.rgb * uNight * 1.25; diffuseColor.rgb *= mix(vec3(.42, .36, .46), vec3(1.), uNight); }
        else if (vGlow < 0.) totalEmissiveRadiance += diffuseColor.rgb * -vGlow * (.55 + .55 * uNight);
        else totalEmissiveRadiance += diffuseColor.rgb * vGlow * uNight * 1.15;`);
  };
  return mat;
}
function patchDepth(mat, U) {
  mat.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + VERT_PARS).replace('#include <project_vertex>', VERT_PROJECT); };
  return mat;
}
function patchTerrain(mat, U) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vXZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvXZ = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vXZ; uniform sampler2D uMap, uNoise; uniform float uNight, uTime; uniform vec3 uBeasts[8];')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 mk = texture2D(uMap, vXZ / ${(EXT * 2).toFixed(1)} + .5);
        float n1 = texture2D(uNoise, vXZ * .0045).r, n2 = texture2D(uNoise, vXZ * .021 + .3).r;
        float tag = diffuseColor.a; vec3 g0 = diffuseColor.rgb;
        diffuseColor.rgb *= .86 + .28 * n1; diffuseColor.rgb *= .92 + .16 * n2;
        float rd = mk.r + (n2 - .5) * .1, road = smoothstep(.49, .53, rd), rim = smoothstep(.41, .5, rd) - road;
        vec3 rc = mix(g0 * .85, vec3(.62, .40, .24), .62) * (.9 + .25 * n2);
        diffuseColor.rgb = mix(diffuseColor.rgb, rc, road * .9) * (1. - rim * .2);
        float cr = mk.g + (n2 - .5) * .05, core = smoothstep(.885, .935, cr), halo = smoothstep(.45, .95, cr);
        if (halo > 0.) {
          float puls = .75 + .35 * sin(uTime * .7 + n1 * 22.);
          vec3 cc = tag > .9 ? mix(vec3(1., .13, .02), vec3(1., .62, .12), smoothstep(.93, 1., cr)) : tag > .4 ? vec3(.10, .47, .70) : vec3(.20, .50, .46);
          float day = tag > .9 ? .7 : 0., nite = tag > .9 ? 1.1 : tag > .4 ? .2 : .34;
          diffuseColor.rgb = mix(diffuseColor.rgb * (1. - .45 * halo * step(.9, tag)), cc, core * (tag > .9 ? .3 : .72));
          totalEmissiveRadiance += cc * (core + halo * halo * .16 * uNight) * (day + nite * uNight) * puls;
        }
        totalEmissiveRadiance += (diffuseColor.rgb + .05) * (vec3(1., .52, .2) * mk.b * mk.b * .85 + vec3(.25, .95, .85) * mk.a * mk.a * 1.1) * uNight;
        float ao = 1.; for (int i = 0; i < 8; i++) ao *= mix(.5, 1., smoothstep(.55, 1.4, distance(vXZ, uBeasts[i].xy) / max(uBeasts[i].z, .01)));
        diffuseColor.rgb *= ao;`);
  };
  return mat;
}

// ---------------------------------------------------------------- gün döngüsü (t=0 sabah)
const KEYS = [ // [evre, gök tepesi, gök orta, ufuk/sis, güneş rengi, güneş gücü, göksel ışık, yer ışığı, güç]
  [0.00, '#6aa6d6', '#a9cfe0', '#ffe0bd', '#ffd3a0', 2.7, '#cfe0ff', '#ae92a4', 1.5],
  [0.10, '#4796d2', '#86c6e4', '#cde8ec', '#fff0d6', 3.0, '#d9eaff', '#a591b0', 1.5],
  [0.36, '#4796d2', '#94c8e2', '#e6e8dc', '#ffe9c4', 3.0, '#d9e6ff', '#a591b0', 1.45],
  [0.47, '#7a72ba', '#e0a0ac', '#ffc394', '#ffb474', 2.8, '#d3bdec', '#97729a', 1.4],
  [0.55, '#4a3f86', '#b0709a', '#f29a86', '#ff8d62', 1.7, '#b49ce0', '#75588a', 1.4],
  [0.62, '#1d1746', '#3f3478', '#6a4a86', '#8f86e0', 0.5, '#a89fdc', '#5e5284', 1.5],
  [0.68, '#120e30', '#2a2360', '#43386f', '#c0c8f4', 1.2, '#a4a8dc', '#5c5280', 1.4],
  [0.88, '#120e30', '#2a2360', '#43386f', '#c0c8f4', 1.2, '#a4a8dc', '#5c5280', 1.4],
  [0.93, '#34397c', '#7a66a4', '#c07f94', '#d8a0c0', 0.5, '#a9a2e6', '#6b5c86', 1.45],
  [0.97, '#5583bd', '#c0a6bc', '#ffbf98', '#ffb585', 1.8, '#c6c8f6', '#957c98', 1.45],
  [1.00, '#6aa6d6', '#a9cfe0', '#ffe0bd', '#ffd3a0', 2.7, '#cfe0ff', '#ae92a4', 1.5],
].map(k => k.map(v => (typeof v === 'string' ? new THREE.Color(v) : v)));

const BIOME_TINT = { merkez: '#f5b83d', cayir: '#8fd06a', col: '#ff9f4a', orman: '#e07ac0', buzul: '#6fd0ee', volkan: '#ff6a45' };

// ================================================================
export function createWorldView(scene, renderer, world, quality = 1) {
  const seed = world.seed, noiseTex = makeNoise(), root = new THREE.Group(); root.name = 'dunya'; scene.add(root);
  const beasts = Array.from({ length: 8 }, () => new THREE.Vector3(1e6, 1e6, 1));
  const U = { uTime: { value: 0 }, uNight: { value: 0 }, uFar: { value: 1 }, uFade: { value: 0 }, uCam: { value: new THREE.Vector3() }, uBeasts: { value: beasts }, uNoise: { value: noiseTex }, uMap: { value: null } };
  const decorMat = patchDecor(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), U);
  const depthMat = patchDepth(new THREE.MeshDepthMaterial(), U);
  const terrainMat = patchTerrain(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), U);
  const cliffMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const ringMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  const geos = new Map(), geo = (k, fn) => { let g = geos.get(k); if (!g) { geos.set(k, g = fn()); g.userData.k = k; } return g; };
  const decorGeo = k => geo(k, () => DECOR[k](new Build(k.length * 31 + k.charCodeAt(0))));

  const lodGeo = k => geo('uzak' + k, () => LOD[k](new Build(3)));
  const pickGeo = (u, far) => { u.mesh.geometry = far && u.lod ? u.lod : u.full; };

  // ---- ışık, sis, gök ----
  const sun = new THREE.DirectionalLight('#fff', 3), hemi = new THREE.HemisphereLight('#fff', '#888', 1.4);
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.7; root.add(sun, sun.target, hemi);
  { const c = sun.shadow.camera, r = 158; c.left = c.bottom = -r; c.right = c.top = r; c.near = 20; c.far = 760; }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const fog = scene.fog = new THREE.Fog('#fff', 260, 1900);
  const skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunCol: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, moonDir: { value: new THREE.Vector3(0, 1, 0) }, night: U.uNight, time: U.uTime, cLight: { value: new THREE.Color() }, cShade: { value: new THREE.Color() }, uNoise: U.uNoise };
  const dome = new THREE.Mesh(geo('gok', () => new THREE.SphereGeometry(1, 32, 20)), new THREE.ShaderMaterial({
    uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform vec3 top, mid, hor, sunCol, sunDir, moonDir; uniform float night, time;
      float h3(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      void main(){ vec3 d = normalize(vD); float h = d.y;
        vec3 c = mix(hor, mid, smoothstep(.0, .2, h)); c = mix(c, top, smoothstep(.12, .65, h));
        float s = max(dot(d, sunDir), 0.), up = smoothstep(-.03, .02, h);
        c += sunCol * (pow(s, 6.) * .16 + pow(s, 40.) * .3) * (1. - night) * up;
        c = mix(c, vec3(1., .95, .8), smoothstep(.9975, .9982, s) * (1. - night) * up);
        vec3 q = d * 60., ce = floor(q), f = fract(q) - .5; float r = h3(ce);
        if (r > .93) { vec3 o = (vec3(h3(ce + 7.), h3(ce + 13.), h3(ce + 29.)) - .5) * .5; float sz = .06 + .13 * fract(r * 91.); c += vec3(1., .93, .82) * smoothstep(sz, sz * .3, length(f - o)) * night * smoothstep(.02, .25, h) * (.6 + .4 * sin(time * 2. + r * 900.)); }
        float m = dot(d, moonDir); if (m > .9 && night > 0.) {
          vec3 rx = normalize(cross(vec3(0., 1., 0.), moonDir)), ry = cross(moonDir, rx); vec2 p = vec2(dot(d, rx), dot(d, ry)) / .13; float l = length(p);
          float cra = smoothstep(.28, .22, length(p - vec2(.3, .25))) + smoothstep(.2, .15, length(p - vec2(-.35, -.2))) + smoothstep(.15, .1, length(p - vec2(.1, -.5))) + smoothstep(.12, .08, length(p - vec2(-.3, .45)));
          vec3 mc = mix(vec3(1., .9, .72), vec3(.86, .70, .62), clamp(cra, 0., 1.) * .7) * (1. - .22 * l * l);
          c += vec3(.55, .5, .8) * exp(-l * 1.3) * .5 * night * smoothstep(.9, .97, m); c = mix(c, mc, smoothstep(1., .97, l) * night); }
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }` }));
  dome.frustumCulled = false; dome.renderOrder = 50; root.add(dome);
  // bulut denizi: dünyanın altında akan iki halka
  const cloudMat = (y, alpha, k) => new THREE.ShaderMaterial({ uniforms: { ...skyU, k: { value: k } }, transparent: alpha, depthWrite: !alpha, fog: false,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 vW; uniform vec3 cLight, cShade, hor; uniform sampler2D uNoise; uniform float time, k;
      void main(){ vec2 p = vW.xz * .00042 * k; float n = texture2D(uNoise, p + vec2(time * .0011 * k, 0.)).r * .62 + texture2D(uNoise, p * 2.7 - vec2(0., time * .0016)).r * .38;
        float fr = smoothstep(1000., 2700., length(vW.xz)); vec3 c = mix(cShade, cLight, smoothstep(.34, .66, n)); c = mix(c, hor, fr);
        gl_FragColor = vec4(c, ${alpha ? 'smoothstep(.46, .6, n) * .85 * (1. - fr)' : '1.'});
        #include <colorspace_fragment>
      }` });
  const ringG = geo('bulutlar', () => new THREE.RingGeometry(820, 2800, 48, 1).rotateX(-Math.PI / 2));
  const seaMats = [cloudMat(-150, false, 1), cloudMat(-105, true, 1.7)];
  seaMats.forEach((m, i) => { const s = new THREE.Mesh(ringG, m); s.position.y = i ? -100 : -150; s.renderOrder = i ? 60 : 40; root.add(s); });
  const puffMat = new THREE.MeshLambertMaterial({ color: '#fff', emissive: '#fff', emissiveIntensity: 0.25 });
  const puffG = geo('puf', () => { const parts = [[0, 0, 0, 1], [1.05, -0.15, 0.2, 0.72], [-1, -0.2, -0.1, 0.66]].map(([x, y, z, s]) => new THREE.IcosahedronGeometry(s, 1).scale(1, 0.74, 1).translate(x, y, z)); const p = [], n = []; for (const g of parts) { p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g; });

  // ---- kaliteden bağımsız: yollar ve zemin haritası, kentler ----
  const roads = makeRoads(), sdf = makeMap(), shroomSpots = []; U.uMap.value = sdf.tex;
  const roadD = (x, z) => sdf.data[(clamp(Math.floor((z / (2 * EXT) + 0.5) * MAP), 0, MAP - 1) * MAP + clamp(Math.floor((x / (2 * EXT) + 0.5) * MAP), 0, MAP - 1)) * 4] / 255; // >0.5 yolun içi
  const crackAt = (x, z) => sdf.data[(clamp(Math.floor((z / (2 * EXT) + 0.5) * MAP), 0, MAP - 1) * MAP + clamp(Math.floor((x / (2 * EXT) + 0.5) * MAP), 0, MAP - 1)) * 4 + 1] / 255;
  const mills = [], townGroup = new THREE.Group(); root.add(townGroup);
  for (const t of world.towns) {
    const m = new THREE.Mesh(geo('kent' + t.biome, () => { const b = new Build(77 + t.id); TOWNS[t.biome](b); return b.geo(3); }), decorMat);
    m.position.set(t.x, 2, t.z); m.rotation.y = t.biome === 'merkez' ? world.rot : Math.atan2(-t.x, -t.z); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = depthMat; m.matrixAutoUpdate = false; m.updateMatrix(); townGroup.add(m);
    if (t.biome === 'cayir') { const hb = millHub(52), a = m.rotation.y; mills.push({ x: t.x + Math.sin(a) * hb[2], y: 3 + hb[1], z: t.z + Math.cos(a) * hb[2], a, s: 25 }); }
  }
  const hands = new THREE.InstancedMesh(geo('ibre', () => new Build().add(P.box(), '#4a2c2a', { s: 1, j: 0 }).geo()), decorMat, 8); hands.position.set(0, 2, 0); hands.rotation.y = world.rot; hands.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 53, 0), 16); root.add(hands);
  const isleGroup = new THREE.Group(); root.add(isleGroup);
  let volcano = null;
  world.order.forEach((b, i) => { const a = world.rot + (i + 0.5) * TAU / 5, m = new THREE.Mesh(geo('ada' + b, () => { const q = new Build(5 + i); ISLES[b](q); return q.geo(); }), decorMat); m.position.set(Math.sin(a) * 1112, -4, Math.cos(a) * 1112); m.rotation.y = a + Math.PI; isleGroup.add(m); if (b === 'volkan') volcano = m.position; });
  const drift = new THREE.InstancedMesh(geo('gezgin', () => { const q = new Build(9); ISLES.gezgin(q); return q.geo(); }), decorMat, 7); drift.frustumCulled = false; root.add(drift);
  const blades = new THREE.InstancedMesh(geo('kanat', () => { const b = new Build(3); for (let i = 0; i < 4; i++) { const m = b.m; b.m = new THREE.Matrix4().makeRotationZ(i * Math.PI / 2); b.add(P.box(), '#8a5a3c', { s: [0.05, 1, 0.03] }); b.add(P.box(), '#fff1dc', { p: [0.11, 0.2, 0], s: [0.2, 0.78, 0.015], c2: '#ffd9b0' }); for (let k = 0; k < 5; k++) b.add(P.box(), '#a86b3c', { p: [0.1, 0.2 + k * 0.19, 0], s: [0.23, 0.018, 0.03] }); b.m = m; } b.add(P.oct(), '#f5b83d', { s: 0.09 }); return b.geo(); }), decorMat, 8); blades.castShadow = true; blades.customDepthMaterial = depthMat; blades.frustumCulled = false; root.add(blades);
  const smoke = new THREE.InstancedMesh(puffG, new THREE.MeshLambertMaterial({ color: '#8d7580' }), 9); smoke.boundingSphere = new THREE.Sphere(new THREE.Vector3(volcano.x + 30, 230, volcano.z + 17), 190); root.add(smoke);

  // ---- kaliteye bağlı içerik ----
  let q = -1, Qs, content = null, H, GW, GI, GJ, SX, SZ; // yükseklik kafesi: eşkenar üçgen örgü
  function heightAt(x, z) { // çizilen üçgenin tam yüksekliği
    const v = z / SZ, u = x / SX - v * 0.5, j = Math.floor(v), i = Math.floor(u), a = u - i, b = v - j;
    if (i < -GI || i >= GI || j < -GJ || j >= GJ) return -80;
    const k = (j + GJ) * GW + i + GI;
    return a + b <= 1 ? H[k] + (H[k + 1] - H[k]) * a + (H[k + GW] - H[k]) * b
      : H[k + GW + 1] + (H[k + GW] - H[k + GW + 1]) * (1 - a) + (H[k + 1] - H[k + GW + 1]) * (1 - b);
  }
  function setQuality(n) {
    n = clamp(Math.round(n ?? 1), 0, 2); if (n === q) return; q = n; Qs = QUALITY[n];
    if (content) content.dispose();
    sun.castShadow = Qs.shadow > 0;
    if (Qs.shadow && sun.shadow.mapSize.x !== Qs.shadow) { sun.shadow.mapSize.set(Qs.shadow, Qs.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    content = buildContent();
  }

  function buildContent() {
    const g = new THREE.Group(); root.add(g); const own = [];
    buildTerrain(g, own);
    const scatter = buildScatter(g, own), fields = buildFields(g, own); buildRings(g, own); buildPuffs(g, own);
    return { scatter, fields, dispose() { root.remove(g); own.forEach(o => o.dispose()); } };
  }

  function buildTerrain(g, own) {
    SX = Qs.cell; SZ = SX * 0.8660254; GJ = Math.ceil((EXT + 20) / SZ); GI = Math.ceil((EXT + 20) / SX + GJ / 2) + 1; GW = 2 * GI + 1;
    const N = GW * (2 * GJ + 1), inside = new Uint8Array(N), edge = new Uint8Array(N), W = new Array(N); H = new Float32Array(N).fill(-80);
    const X = (i, j) => (i + j * 0.5) * SX, id = (i, j) => (j + GJ) * GW + i + GI;
    for (let j = -GJ; j <= GJ; j++) for (let i = -GI; i <= GI; i++) { const x = X(i, j), z = j * SZ, r = Math.hypot(x, z); if (r > EDGE_R + SX * 1.5) continue; const k = id(i, j); H[k] = world.height(x, z); W[k] = world.weights(x, z); if (r <= EDGE_R) inside[k] = 1; }
    const A = (i, j) => inside[id(i, j)] && inside[id(i + 1, j)] && inside[id(i, j + 1)], B = (i, j) => inside[id(i + 1, j + 1)] && inside[id(i + 1, j)] && inside[id(i, j + 1)];
    const chunks = new Map(), CS = 400, rim = [];
    const tri = (a, b, c) => { const cx = (X(...a) + X(...b) + X(...c)) / 3, cz = (a[1] + b[1] + c[1]) / 3 * SZ, k = Math.floor((cx + 990) / CS) * 10 + Math.floor((cz + 990) / CS); let l = chunks.get(k); if (!l) chunks.set(k, l = []); l.push(a, b, c); };
    for (let j = -GJ + 1; j < GJ - 1; j++) for (let i = -GI + 1; i < GI - 1; i++) {
      const p = [i, j], p1 = [i + 1, j], p2 = [i, j + 1], p3 = [i + 1, j + 1];
      if (A(i, j)) { tri(p, p2, p1); if (!B(i, j - 1)) rim.push(p1, p); if (!B(i - 1, j)) rim.push(p, p2); if (!B(i, j)) rim.push(p2, p1); }
      if (B(i, j)) { tri(p3, p1, p2); if (!A(i, j)) rim.push(p1, p2); if (!A(i + 1, j)) rim.push(p3, p1); if (!A(i, j + 1)) rim.push(p2, p3); }
    }
    for (const [i, j] of rim) edge[id(i, j)] = 1;
    const pos = (v, o) => { const k = id(v[0], v[1]); let x = X(v[0], v[1]), z = v[1] * SZ; if (edge[k]) { const r = Math.hypot(x, z), a = Math.atan2(x, z), R = EDGE_R - 2 + noise(a * 14 + 50, 3, seed) * 14; x *= R / r; z *= R / r; o.set(x, world.height(x, z), z); } else o.set(x, H[k], z); return o; };
    const out = new THREE.Color(), tmp = new THREE.Color(), wm = {};
    for (const list of chunks.values()) {
      const n = list.length, ps = new Float32Array(n * 3), nr = new Float32Array(n * 3), cl = new Float32Array(n * 4);
      for (let i = 0; i < n; i += 3) {
        pos(list[i], Va); pos(list[i + 1], Vb); pos(list[i + 2], Vc);
        const x = (Va.x + Vb.x + Vc.x) / 3, y = (Va.y + Vb.y + Vc.y) / 3, z = (Va.z + Vb.z + Vc.z) / 3;
        V.copy(Vb).sub(Va); S.copy(Vc).sub(Va); V.cross(S).normalize();
        const wa = W[id(...list[i])], wb = W[id(...list[i + 1])], wc = W[id(...list[i + 2])]; for (const k in wa) wm[k] = (wa[k] + wb[k] + wc[k]) / 3;
        const tag = groundColor(x, y, z, V.y, wm, out, tmp);
        for (let k = 0; k < 3; k++) { const v = k === 0 ? Va : k === 1 ? Vb : Vc, o = (i + k) * 3, e = (i + k) * 4; ps[o] = v.x; ps[o + 1] = v.y; ps[o + 2] = v.z; nr[o] = V.x; nr[o + 1] = V.y; nr[o + 2] = V.z; cl[e] = out.r; cl[e + 1] = out.g; cl[e + 2] = out.b; cl[e + 3] = tag; }
      }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(ps, 3)); ge.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); ge.setAttribute('color', new THREE.BufferAttribute(cl, 4)); ge.computeBoundingSphere(); own.push(ge);
      const m = new THREE.Mesh(ge, terrainMat); m.receiveShadow = true; m.matrixAutoUpdate = false; g.add(m);
    }
    // uçurum: kenar çizgisinden aşağı katman katman daralan kaya
    const D = [0, 5, 20, 46, 92, 175], IN = [0, -3, 6, 4, 40, 130], cs = ['#a47a62', '#b07a5e', '#8a5f62', '#6f5068', '#4f3f62', '#3a3058'], ps = [], cl = [], lv = (v, k, o) => { pos(v, o); const r = Math.hypot(o.x, o.z), a = Math.atan2(o.x, o.z), n = noise(a * 26 + 60, k * 1.7, seed + 4) - 0.5, R = r - IN[k] + (k ? n * 22 : 0); o.x *= R / r; o.z *= R / r; o.y -= D[k] * (1 + (k > 1 ? n * 0.5 : 0)); };
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3();
    for (let i = 0; i < rim.length; i += 2) for (let k = 0; k < 5; k++) { lv(rim[i], k, a); lv(rim[i + 1], k, b); lv(rim[i], k + 1, c); lv(rim[i + 1], k + 1, d); ps.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z, a.x, a.y, a.z, d.x, d.y, d.z, c.x, c.y, c.z); for (let t = 0; t < 2; t++) { out.copy(col(cs[k])).multiplyScalar(0.86 + 0.28 * noise(a.x / 9 + t * 5, a.z / 9 + k * 7, seed)); for (let w = 0; w < 3; w++) cl.push(out.r, out.g, out.b); } }
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3)); ge.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); ge.computeVertexNormals(); own.push(ge); g.add(new THREE.Mesh(ge, cliffMat));
  }

  // Diyar zemin rengi; dönüş: çatlak türü etiketi (1 lav, .5 buz, 0 mantar ipliği)
  function groundColor(x, y, z, up, w, out, tmp) {
    const n = noise(x / 46, z / 46, seed + 21), m = noise(x / 15, z / 15, seed + 22), steep = sstep(0.93, 0.8, up); let r = 0, g = 0, b = 0, best = 0, tag = 0;
    const P3 = GROUND;
    for (const k in w) { const wk = w[k]; if (wk <= 0) continue; if (wk > best) { best = wk; tag = k === 'volkan' ? 1 : k === 'buzul' ? 0.5 : 0; }
      const p = P3[k]; tmp.copy(p[0]).lerp(p[1], sstep(0.3, 0.75, n)); tmp.lerp(p[2], sstep(0.58, 0.85, m) * 0.7); tmp.lerp(p[4], sstep(3, 16, y) * 0.55); tmp.lerp(p[3], steep * 0.85); r += tmp.r * wk; g += tmp.g * wk; b += tmp.b * wk; }
    out.setRGB(r, g, b);
    for (const f of world.fields) { const d = Math.hypot(x - f.x, z - f.z); if (d < FIELD_R + 6) { out.lerp(tmp.copy(FIELD_SOIL[f.good]), (1 - sstep(FIELD_R - 14, FIELD_R + 6, d + m * 10)) * 0.62); break; } }
    out.multiplyScalar(0.94 + 0.12 * Math.abs(Math.sin(x * 12.9 + z * 78.2) * 43.7 % 1)); return tag;
  }

  // ---- serpiştirme: her tür tek InstancedMesh; her parça (chunk) için aralık tutulur, görünenler sıkıştırılıp yüklenir ----
  // Gölge haritasına yalnız dizinin başındaki yakın örnekler (nearCount) girer
  function shadowCount(m) { m.nearCount = 0; m.onBeforeShadow = () => { m.full = m.count; m.count = m.nearCount; }; m.onAfterShadow = () => { m.count = m.full; }; }
  function buildScatter(g, own) {
    const CH = 125, NC = 16, R = rng(seed + 99), types = new Map(), NOCAST = new Set(['cali', 'topkaktus', 'egrelti', 'karkume', 'kor', 'bayrak']);
    const T = (k, cast) => { const id = k + cast; let t = types.get(id); if (!t) types.set(id, t = { k, cast, items: [] }); return t; };
    const put = (k, range, x, z, s, o = {}) => {
      const t = T(k, o.cast ?? !NOCAST.has(k)), rg = range * Qs.range, cx = clamp(Math.floor((x + 1000) / CH), 0, NC - 1), cz = clamp(Math.floor((z + 1000) / CH), 0, NC - 1);
      compose(M, [x, heightAt(x, z) - (o.sink ?? 0.25) * s, z], [o.rx || 0, o.ry ?? R() * TAU, o.rz || 0], [s, s * (o.sy || 1), s]);
      const fd = o.keep ? -rg : rg * (1 - 0.5 * R()); M.elements[3] = fd; const c = o.c || [1, 1, 1];
      t.items.push({ c: cz * NC + cx, fd: Math.abs(fd), m: M.elements.slice(), r: c[0], g: c[1], b: c[2] });
    };
    const free = (x, z, pad) => { for (const t of world.towns) if (Math.hypot(x - t.x, z - t.z) < TOWN_R + 8 + pad) return false; for (const f of world.fields) if (Math.hypot(x - f.x, z - f.z) < FIELD_R + 4 + pad) return false; return roadD(x, z) < 0.42 - pad * 0.016; };
    const pick = (list, v) => { for (const e of list) if ((v -= e[1]) < 0) return e; return list[list.length - 1]; };
    const hue = (a, b) => { const v = R(); return [lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v)]; };
    // [tür, pay, en küçük, en büyük ölçek, renk aralığı]
    const MID = {
      cayir: [['agac', .52, .75, 1.4, [.82, .9, .85], [1.2, 1.05, .8]], ['kavak', .16, .8, 1.3, [.85, .9, .85], [1.15, 1.05, .85]], ['cicekagac', .1, .8, 1.25], ['cali', .14, .7, 1.3], ['kaya', .1, .6, 1.4]],
      col: [['kaktus', .34, .7, 1.4], ['topkaktus', .2, .7, 1.4], ['katkaya', .3, .6, 1.7, [.92, .9, .9], [1.1, 1.05, 1]], ['hurma', .16, .8, 1.3]],
      orman: [['mantarorta', .32, .7, 1.5, [.85, .85, 1], [1.15, 1, 1]], ['morcam', .4, .75, 1.35, [.8, .9, 1], [1.2, .95, 1.1]], ['mantardev', .14, .7, 1.35, [.8, .9, 1.1], [1.15, 1.05, .95]], ['egrelti', .14, 1.2, 2.2]],
      buzul: [['karcam', .58, .75, 1.4, [.9, .95, 1], [1.02, 1, 1]], ['kristal', .16, .6, 1.3], ['buzkaya', .16, .6, 1.6], ['karkume', .1, 1.2, 2.4]],
      volkan: [['bazalt', .26, .7, 1.5, [.88, .88, .95], [1.15, 1.02, 1]], ['sivrikaya', .3, .6, 1.6], ['kuruagac', .3, .8, 1.5], ['kor', .14, .7, 1.4]],
    };
    const SMALL = {
      cayir: [['ot', .72, .8, 1.7, [.85, .9, .8], [1.2, 1.1, .8]], ['cicek', .28, .8, 1.5]], col: [['kuruot', .55, .8, 1.6], ['cakil', .45, .6, 1.8]],
      orman: [['minimantar', .42, .8, 1.8], ['egrelti', .58, .5, 1]], buzul: [['karkume', .5, .6, 1.4], ['buzdiken', .5, .7, 1.6]], volkan: [['curuf', .75, .6, 1.8], ['kor', .06, .35, .6], ['kuruot', .19, .6, 1.2, [.5, .4, .45], [.7, .5, .5]]],
    };
    const FLOWER = [[1, .45, .5], [1, .75, .25], [.95, .95, 1], [.75, .5, 1], [1, .6, .8]];
    const biome = (x, z) => { const w = world.weights(x, z); let v = R(), k; for (k in w) if ((v -= w[k]) < 0) return k; return k; };
    // nirengiler
    const taken = [], spot = (b, pad, n, key, s0, s1, o = {}) => { for (let i = 0, c = 0; i < 700 && c < n; i++) { const a = R() * TAU, r = 230 + Math.sqrt(R()) * 640, x = Math.sin(a) * r, z = Math.cos(a) * r; if (world.weights(x, z)[b] < 0.95 || !free(x, z, pad * (i < 350 ? 1 : 0.6)) || taken.some(t => Math.hypot(t[0] - x, t[1] - z) < t[2] + pad + 30)) continue; const s = lerp(s0, s1, R()), ry = R() * TAU; put(key, 1500, x, z, s, { ry, keep: true, ...o }); taken.push([x, z, pad]); c++; if (key === 'degirmen') { const hb = millHub(30); mills.push({ x: x + Math.sin(ry) * hb[2] * s, y: heightAt(x, z) + hb[1] * s, z: z + Math.cos(ry) * hb[2] * s, a: ry, s: 14.5 * s, dyn: true }); } } };
    for (let i = mills.length - 1; i >= 0; i--) if (mills[i].dyn) mills.splice(i, 1);
    spot('col', 34, 1, 'iskelet', 0.95, 1.1, { sink: 1 }); spot('col', 22, 4, 'kemer', 0.75, 1.15, { sink: 3 }); spot('buzul', 34, 1, 'gemi', 1.05, 1.15, { sink: 1 }); spot('cayir', 14, 4, 'degirmen', 0.9, 1.1, { sink: 0 }); spot('volkan', 34, 3, 'yanardag', 0.8, 1.25, { sink: 6 });
    const clear = (x, z, p) => { for (const t of taken) if (Math.hypot(t[0] - x, t[1] - z) < t[2] * 0.85 + p) return false; return true; };
    // orta boy
    let sp = 17.5 / Math.sqrt(Qs.dens);
    for (let gz = -905; gz < 905; gz += sp) for (let gx = -905; gx < 905; gx += sp) {
      const x = gx + R() * sp, z = gz + R() * sp, v = R(), v2 = R(), r = Math.hypot(x, z); if (r > 938) continue;
      const cl = noise(x / 95, z / 95, seed + 40) * 0.75 + noise(x / 34, z / 34, seed + 41) * 0.25; if (v > sstep(0.32, 0.56, cl) * 0.92 + 0.12) continue;
      if (!free(x, z, 3)) continue; const b = biome(x, z), e = pick(MID[b], v2); if (!clear(x, z, 4) || crackAt(x, z) > 0.55 || (e[0] === 'mantardev' && !free(x, z, 9))) continue;
      const s = lerp(e[2], e[3], Math.pow(R(), 1.4)); put(e[0], b === 'col' ? 400 : 465, x, z, s, { c: e[4] ? hue(e[4], e[5]) : undefined, rx: (R() - 0.5) * 0.09, rz: (R() - 0.5) * 0.09 });
    }
    // küçük örtü
    sp = 10.5 / Math.sqrt(Qs.dens);
    for (let gz = -900; gz < 900; gz += sp) for (let gx = -900; gx < 900; gx += sp) {
      const x = gx + R() * sp, z = gz + R() * sp, v = R(), v2 = R(); if (x * x + z * z > 940 * 940 || v > 0.35 + noise(x / 60, z / 60, seed + 50) * 0.75 || roadD(x, z) > 0.45 || crackAt(x, z) > 0.75) continue;
      let ok = true; for (const t of world.towns) if (Math.hypot(x - t.x, z - t.z) < 42) ok = false; if (!ok) continue;
      const b = biome(x, z), e = pick(SMALL[b], v2), s = lerp(e[2], e[3], R()); put(e[0], 240, x, z, s, { cast: false, sink: 0.05, c: e[0] === 'cicek' ? FLOWER[Math.floor(noise(x / 40, z / 40, seed + 51) * 4.99)] : e[4] ? hue(e[4], e[5]) : undefined });
    }
    // sınır bayrakları ve zengin yatak fenerleri
    for (const t of world.towns) { const c = col(BIOME_TINT[t.biome]), n = 14; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU, x = t.x + Math.sin(a) * TOWN_R, z = t.z + Math.cos(a) * TOWN_R; if (roadD(x, z) > 0.45) continue; put('bayrak', 900, x, z, 1, { ry: a, c: [lerp(1, c.r, 0.75), lerp(1, c.g, 0.75), lerp(1, c.b, 0.75)] }); } }
    for (const f of world.fields) if (f.rich) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.4; put('fenerdirek', 800, f.x + Math.sin(a) * 53, f.z + Math.cos(a) * 53, 1.1, { ry: a }); }

    const list = [];
    for (const t of types.values()) {
      const n = t.items.length; if (!n) continue; t.items.sort((a, b) => a.c - b.c || b.fd - a.fd);
      const src = new Float32Array(n * 19), start = new Int32Array(NC * NC + 1).fill(-1), fds = new Float32Array(n);
      t.items.forEach((it, i) => { src.set(it.m, i * 19); src[i * 19 + 16] = it.r; src[i * 19 + 17] = it.g; src[i * 19 + 18] = it.b; fds[i] = it.fd; if (start[it.c] < 0) start[it.c] = i; });
      start[NC * NC] = n; for (let c = NC * NC - 1; c >= 0; c--) if (start[c] < 0) start[c] = start[c + 1];
      const mesh = new THREE.InstancedMesh(decorGeo(t.k), decorMat, n); mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false; mesh.castShadow = t.cast; mesh.receiveShadow = true; mesh.customDepthMaterial = depthMat; mesh.count = 0; mesh.visible = false; if (t.cast) shadowCount(mesh); g.add(mesh); own.push(mesh);
      list.push({ mesh, full: mesh.geometry, lod: LOD[t.k] ? lodGeo(t.k) : null, src, start, fds, n, cast: t.cast }); t.items = null;
    }
    const cy = new Float32Array(NC * NC); for (let i = 0; i < NC * NC; i++) cy[i] = heightAt(((i % NC) + 0.5) * CH - 1000, (Math.floor(i / NC) + 0.5) * CH - 1000);
    const vis = new Uint8Array(NC * NC), cd = new Float32Array(NC * NC), nearF = new Uint8Array(NC * NC), sph = new THREE.Sphere();
    const half = CH / 2;
    return {
      list,
      refresh(cam, frustum, fx, fz) {
        const far = U.uFar.value * 1.03;
        for (let i = 0; i < vis.length; i++) {
          const x = ((i % NC) + 0.5) * CH - 1000, z = (Math.floor(i / NC) + 0.5) * CH - 1000, dx = Math.max(0, Math.abs(cam.x - x) - half - 8), dz = Math.max(0, Math.abs(cam.z - z) - half - 8); cd[i] = Math.hypot(dx, dz) / far;
          nearF[i] = Math.hypot(x - fx, z - fz) < 215 ? 1 : 0; sph.center.set(x, cy[i] + 12, z); sph.radius = 112; vis[i] = frustum.intersectsSphere(sph) ? 1 : Math.hypot(x - fx, z - fz) < 185 ? 2 : 0;
        }
        for (const t of list) {
          pickGeo(t, cam.y > FAR_Y); let o = 0; const ma = t.mesh.instanceMatrix.array, ca = t.mesh.instanceColor.array, s = t.src;
          for (let pass = t.cast && Qs.shadow ? 0 : 1; pass < 2; pass++) { for (let i = 0; i < vis.length; i++) { const v = vis[i], e = t.start[i + 1]; if (!v || t.start[i] === e || (t.cast && Qs.shadow ? (nearF[i] ? 0 : 1) !== pass : v === 2)) continue;
            for (let k = t.start[i]; k < e && t.fds[k] > cd[i]; k++) { const a = k * 19, b = o * 16, c = o * 3; for (let y = 0; y < 16; y++) ma[b + y] = s[a + y]; ca[c] = s[a + 16]; ca[c + 1] = s[a + 17]; ca[c + 2] = s[a + 18]; o++; } } if (!pass) t.mesh.nearCount = o; }
          t.mesh.count = o; t.mesh.visible = o > 0; t.mesh.castShadow = t.cast && t.mesh.nearCount > 0;
          if (o) { const im = t.mesh.instanceMatrix, ic = t.mesh.instanceColor; im.clearUpdateRanges(); im.addUpdateRange(0, o * 16); im.needsUpdate = true; ic.clearUpdateRanges(); ic.addUpdateRange(0, o * 3); ic.needsUpdate = true; }
        }
      },
    };
  }

  // ---- yataklar ----
  function buildFields(g, own) {
    const R = rng(seed + 555), groups = [];
    for (const good of Object.keys(ITEMS)) {
      const fs = world.fields.filter(f => f.good === good), items = [];
      for (const f of fs) { const n = f.rich ? 26 : 17, order = Array.from({ length: n }, (_, i) => i).sort(() => R() - 0.5);
        for (let i = 0; i < n; i++) { const r = 5 + 37 * Math.sqrt((i + 0.4) / n), a = i * 2.39996 + f.id, x = f.x + Math.sin(a) * r + (R() - 0.5) * 3, z = f.z + Math.cos(a) * r + (R() - 0.5) * 3, s = (0.72 + R() * 0.45) * (f.rich ? 1.22 : 1); items.push({ f: f.id, k: order[i], n, x, y: heightAt(x, z) - 0.3, z, s, a: R() * TAU, v: 1 }); } }
      const mesh = new THREE.InstancedMesh(geo('ist' + good, () => ITEMS[good](new Build(good.length * 7))), decorMat, items.length); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.customDepthMaterial = depthMat; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false; shadowCount(mesh); g.add(mesh); own.push(mesh); groups.push({ mesh, full: mesh.geometry, lod: lodGeo(good), items, dirty: true });
    }
    const vis = new Uint8Array(world.fields.length), sph = new THREE.Sphere();
    return {
      refresh(cam, frustum, fx, fz) { for (const f of world.fields) { sph.center.set(f.x, 6, f.z); sph.radius = 75; vis[f.id] = Math.hypot(cam.x - f.x, cam.z - f.z) < 640 * Qs.range * U.uFar.value && (frustum.intersectsSphere(sph) || Math.hypot(fx - f.x, fz - f.z) < 190) ? (Math.hypot(fx - f.x, fz - f.z) < 215 ? 2 : 1) : 0; } for (const u of groups) { u.dirty = true; pickGeo(u, cam.y > FAR_Y); } },
      update(dt, amounts) {
        const k = Math.min(1, dt * 3.5);
        for (const u of groups) {
          for (const it of u.items) { const f = world.fields[it.f], fill = amounts ? clamp(amounts[it.f] / f.max, 0, 1) : 1, want = clamp(fill * it.n * 1.06 - it.k, 0, 1); if (Math.abs(want - it.v) > 0.004) { it.v += (want - it.v) * k; if (vis[it.f]) u.dirty = true; } }
          if (!u.dirty) continue; u.dirty = false; let o = 0; const a = u.mesh.instanceMatrix.array, fd = 660 * Qs.range;
          for (let pass = 2; pass > 0; pass--) { for (const it of u.items) { if (vis[it.f] !== pass || it.v < 0.03) continue; const e = it.v * (1 + 0.35 * Math.sin(it.v * Math.PI)), s = it.s * e, c = Math.cos(it.a) * s, n = Math.sin(it.a) * s, b = o * 16; a[b] = c; a[b + 1] = 0; a[b + 2] = -n; a[b + 3] = fd; a[b + 4] = 0; a[b + 5] = s; a[b + 6] = 0; a[b + 7] = 0; a[b + 8] = n; a[b + 9] = 0; a[b + 10] = c; a[b + 11] = 0; a[b + 12] = it.x; a[b + 13] = it.y; a[b + 14] = it.z; a[b + 15] = 1; o++; } if (pass === 2) { u.mesh.nearCount = o; u.mesh.castShadow = o > 0; } }
          u.mesh.count = o; u.mesh.visible = o > 0; const im = u.mesh.instanceMatrix; im.clearUpdateRanges(); im.addUpdateRange(0, o * 16); im.needsUpdate = true;
        }
      },
    };
  }

  // ---- yerdeki halkalar: araziye yapışan şeritler ----
  function buildRings(g, own) {
    const ps = [], cl = [], v = (x, z) => ps.push(x, heightAt(x, z) + 0.45, z);
    const strip = (cx, cz, r0, r1, a0, a1, n, c, al0, al1) => { for (let i = 0; i < n; i++) { const A = lerp(a0, a1, i / n), B = lerp(a0, a1, (i + 1) / n), s0 = Math.sin(A), c0 = Math.cos(A), s1 = Math.sin(B), c1 = Math.cos(B); v(cx + s0 * r0, cz + c0 * r0); v(cx + s0 * r1, cz + c0 * r1); v(cx + s1 * r1, cz + c1 * r1); v(cx + s0 * r0, cz + c0 * r0); v(cx + s1 * r1, cz + c1 * r1); v(cx + s1 * r0, cz + c1 * r0); for (const w of [al0, al1, al1, al0, al1, al0]) cl.push(c.r, c.g, c.b, w); } };
    for (const t of world.towns) { const c = col(BIOME_TINT[t.biome]).clone().lerp(col('#fff1dc'), 0.45); strip(t.x, t.z, TOWN_R - 0.9, TOWN_R + 0.9, 0, TAU, 140, c, 0.95, 0.95); strip(t.x, t.z, TOWN_R - 6, TOWN_R - 0.9, 0, TAU, 140, c, 0.08, 0.34); strip(t.x, t.z, TOWN_R - 13, TOWN_R - 6, 0, TAU, 90, c, 0, 0.08); strip(t.x, t.z, TOWN_R + 0.9, TOWN_R + 4, 0, TAU, 140, c, 0.3, 0); }
    for (const f of world.fields) { const c = col(GOODS[f.good].color).clone().lerp(col('#fff6e0'), 0.35), n = 26, r = FIELD_R; for (let i = 0; i < n; i++) strip(f.x, f.z, r - 1, r + 1, i / n * TAU, (i + 0.6) / n * TAU, 3, c, 0.9, 0.9); strip(f.x, f.z, r - 7, r - 1, 0, TAU, 72, c, 0, 0.2); if (f.rich) { const y = col('#ffd45c'); strip(f.x, f.z, r + 3, r + 3.9, 0, TAU, 80, y, 0.9, 0.9); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; strip(f.x, f.z, r + 5.2, r + 8, a - 0.02, a + 0.02, 1, y, 0.9, 0.9); } } }
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3)); ge.setAttribute('color', new THREE.Float32BufferAttribute(cl, 4)); own.push(ge); const m = new THREE.Mesh(ge, ringMat); m.renderOrder = 5; m.frustumCulled = false; g.add(m);
  }

  // ---- kenardaki pufuduk bulutlar ----
  let puffs = [];
  function buildPuffs(g, own) {
    const R = rng(seed + 8), n = Qs.puffs, K = 6, per = Math.ceil(n / K); puffs = [];
    for (let k = 0; k < K; k++) { const m = new THREE.InstancedMesh(puffG, puffMat, per); for (let i = 0; i < per; i++) { const a = (k + (i + R()) / per) / K * TAU, far = R(), r = far < 0.6 ? 985 + R() * 130 : 1150 + R() * 700, s = (far < 0.6 ? 24 : 55) + R() * 40, y = far < 0.6 ? -62 - R() * 34 : far > 0.88 ? 130 + R() * 130 : -90 + R() * 45; compose(M, [Math.sin(a) * r, y, Math.cos(a) * r], [0, R() * TAU, 0], [s * 1.3, s * 0.7, s]); m.setMatrixAt(i, M); } m.computeBoundingSphere(); g.add(m); own.push(m); puffs.push(m); }
  }

  // ---- yol çizgileri ve zemin haritası ----
  function makeRoads() {
    const R = rng(seed + 321), out = [], T = world.towns;
    const link = (ax, az, bx, bz, w, wig, tries = 24) => { let best = null, bs = -1e9; const L = Math.hypot(bx - ax, bz - az), nx = (bz - az) / L, nz = -(bx - ax) / L, n = Math.max(8, Math.round(L / 16)); for (let t = 0; t < tries; t++) { const a = (R() - 0.5) * 2 * wig, b = (R() - 0.5) * 2 * wig * 0.7, pts = []; let sc = -Math.abs(a) * 0.05; for (let i = 0; i <= n; i++) { const f = i / n, o = Math.sin(f * Math.PI) * a + Math.sin(f * TAU) * b, x = lerp(ax, bx, f) + nx * o, z = lerp(az, bz, f) + nz * o; pts.push([x, z]); for (const q of world.fields) { const d = Math.hypot(q.x - x, q.z - z); if (d < 66) sc -= 66 - d; } if (Math.hypot(x, z) > 885) sc -= 40; for (const t2 of T) if (f > 0.15 && f < 0.85 && Math.hypot(t2.x - x, t2.z - z) < 100) sc -= 60; } if (sc > bs) { bs = sc; best = pts; } } out.push({ pts: best, w }); };
    for (let i = 1; i < 6; i++) { const t = T[i], r = Math.hypot(t.x, t.z), x = t.x / r, z = t.z / r; link(x * 30, z * 30, t.x - x * 30, t.z - z * 30, 8, 70); const n = T[i % 5 + 1], d = Math.hypot(n.x - t.x, n.z - t.z), ux = (n.x - t.x) / d, uz = (n.z - t.z) / d; link(t.x + ux * 30, t.z + uz * 30, n.x - ux * 30, n.z - uz * 30, 6, 130); }
    for (let i = 0; i < 2; i++) { const a = world.rot + (i * 2 + 1) * TAU / 5; link(Math.sin(a) * 30, Math.cos(a) * 30, Math.sin(a) * 860, Math.cos(a) * 860, 7, 80); }
    return out;
  }
  function makeMap() { // R: yol, G: çatlak, B: kent ışığı, A: mantar ışığı
    const data = new Uint8Array(MAP * MAP * 4), k = MAP / (2 * EXT), R = rng(seed + 654);
    const line = (ax, az, bx, bz, reach, ch, enc) => { const x0 = clamp(Math.floor((Math.min(ax, bx) - reach + EXT) * k), 0, MAP - 1), x1 = clamp(Math.ceil((Math.max(ax, bx) + reach + EXT) * k), 0, MAP - 1), z0 = clamp(Math.floor((Math.min(az, bz) - reach + EXT) * k), 0, MAP - 1), z1 = clamp(Math.ceil((Math.max(az, bz) + reach + EXT) * k), 0, MAP - 1), dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
      for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const x = (i + 0.5) / k - EXT, z = (j + 0.5) / k - EXT, f = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), d = Math.hypot(x - ax - dx * f, z - az - dz * f), v = enc(d, f), o = (j * MAP + i) * 4 + ch; if (v > data[o]) data[o] = v; } };
    for (const r of roads) for (let i = 1; i < r.pts.length; i++) line(...r.pts[i - 1], ...r.pts[i], 26, 0, d => clamp(0.5 + (r.w - d) / 40, 0, 1) * 255);
    for (const t of world.towns) line(t.x, t.z, t.x, t.z, 100, 2, d => (1 - sstep(26, 98, d)) * 255);
    for (const t of world.towns) line(t.x, t.z, t.x, t.z, 62, 0, d => clamp(0.5 + (38 - d) / 40, 0, 1) * 255);
    for (const f of world.fields) if (f.rich) line(f.x, f.z, f.x, f.z, 66, 2, d => 0.55 * (1 - Math.abs(clamp((d - 50) / 16, -1, 1))) * 255);
    // çatlaklar: volkanda lav, buzulda mavi yarık, ormanda ışıyan mantar ipliği
    const bad = (x, z) => Math.hypot(x, z) > 925 || world.towns.some(t => Math.hypot(t.x - x, t.z - z) < 96) || world.fields.some(f => Math.hypot(f.x - x, f.z - z) < 58);
    const walk = (b, x, z, a, n, w) => { for (let i = 0; i < n; i++) { const L = 13 + R() * 15, nx = x + Math.sin(a) * L, nz = z + Math.cos(a) * L; if (bad(nx, nz) || world.weights(nx, nz)[b] < 0.7) return; const w0 = w * (1 - i / n), w1 = w * (1 - (i + 1) / n); line(x, z, nx, nz, 22, 1, (d, f) => clamp(1 - Math.max(0, d - lerp(w0, w1, f)) / 20 - (1 - lerp(w0, w1, f) / w) * 0.05, 0, 1) * 255); if (R() < 0.3 && n > 5) walk(b, nx, nz, a + (R() < 0.5 ? 1 : -1) * (0.6 + R() * 0.6), Math.floor(n * 0.5), w * 0.6); x = nx; z = nz; a += (R() - 0.5) * 1.1; } };
    for (const [b, cnt, w] of [['volkan', 20, 1.2], ['buzul', 14, 0.9], ['orman', 13, 0.3]]) for (let i = 0, c = 0; i < 900 && c < cnt; i++) { const a = R() * TAU, r = 120 + Math.sqrt(R()) * 780, x = Math.sin(a) * r, z = Math.cos(a) * r; if (world.weights(x, z)[b] < 0.9 || bad(x, z)) continue; const a2 = R() * TAU; if ([25, 50, 75].some(d => bad(x + Math.sin(a2) * d, z + Math.cos(a2) * d) || world.weights(x + Math.sin(a2) * d, z + Math.cos(a2) * d)[b] < 0.7)) continue; walk(b, x, z, a2, 9 + Math.floor(R() * 6), w); c++; }
    const tex = new THREE.DataTexture(data, MAP, MAP, THREE.RGBAFormat); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true; return { data, tex, line };
  }

  // ---- kare güncellemesi ----
  const cs = { top: new THREE.Color(), mid: new THREE.Color(), hor: new THREE.Color(), sun: new THREE.Color(), hs: new THREE.Color(), hg: new THREE.Color() }, CSL = [cs.top, cs.mid, cs.hor, cs.sun, cs.hs, cs.hg], CSN = [1, 2, 3, 4, 6, 7], WHITE = new THREE.Color('#fff'), frustum = new THREE.Frustum(), PM = new THREE.Matrix4(), dir = new THREE.Vector3(), look = new THREE.Vector3(), lastPos = new THREE.Vector3(1e9, 0, 0), lastDir = new THREE.Vector3(), foc = { x: 0, z: 0 }, hit = { x: 0, z: 0 };
  const lx = new THREE.Vector3(), ly = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  let clock = 0, stale = true;
  function march(o, d, max, out) { // ışın yürütme
    let t = 0, prev = 0; if (o.y > 60 && d.y < 0) t = prev = (60 - o.y) / d.y;
    while (t < max) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, dh = y - (Math.hypot(x, z) < EDGE_R ? heightAt(x, z) : -200);
      if (dh < 0) { let a = prev, b = t; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (o.y + d.y * m < heightAt(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; } out.x = o.x + d.x * b; out.z = o.z + d.z * b; return Math.hypot(out.x, out.z) < EDGE_R; }
      if (y < -120 || (d.y >= 0 && y > 80)) return false; prev = t; t += Math.max(1.5, dh * 0.45); }
    return false;
  }
  function sky(t) {
    const ph = ((t / DAY_LEN) % 1 + 1) % 1; let i = 0; while (KEYS[i + 1][0] <= ph) i++; const a = KEYS[i], b = KEYS[i + 1], k = sstep(0, 1, (ph - a[0]) / (b[0] - a[0]));
    for (let c = 0; c < 6; c++) CSL[c].copy(a[CSN[c]]).lerp(b[CSN[c]], k);
    const night = ph < 0.5 ? 0 : ph < 0.9 ? sstep(0.51, 0.64, ph) : 1 - sstep(0.9, 0.98, ph); U.uNight.value = view.night = night;
    const moon = ph > 0.62 && ph < 0.93, az = world.rot + 0.7;
    // görünen güneş -0.06 → 0.60 arası doğudan batıya; ışık yönü çok yatmaz ki gölgeler okunsun
    const s = ((ph > 0.93 ? ph - 1 : ph) + 0.06) / 0.66, sa = s * Math.PI; skyU.sunDir.value.set(Math.cos(sa) * Math.cos(az), Math.sin(sa) * 0.8, Math.cos(sa) * Math.sin(az)).normalize();
    const ms = clamp((ph - 0.6) / 0.35, 0, 1); skyU.moonDir.value.set(lerp(0.75, -0.55, ms), 0.36 + Math.sin(ms * Math.PI) * 0.12, 0.6).applyAxisAngle(UP, az).normalize();
    if (moon) dir.copy(skyU.moonDir.value).setY(0.95).normalize(); else dir.set(Math.cos(clamp(sa, 0.5, 2.64)) * Math.cos(az) + Math.sin(az) * 0.35, 0.42 + Math.max(0, Math.sin(sa)) * 0.62, Math.cos(clamp(sa, 0.5, 2.64)) * Math.sin(az) - Math.cos(az) * 0.35).normalize();
    sun.color.copy(cs.sun); sun.intensity = lerp(a[5], b[5], k) * (Math.min(1, Math.abs(ph - 0.62) / 0.02) * Math.min(1, Math.abs(ph - 0.93) / 0.02)); hemi.color.copy(cs.hs); hemi.groundColor.copy(cs.hg); hemi.intensity = lerp(a[8], b[8], k);
    fog.color.copy(cs.hor); const fk = 1 + (U.uFar.value - 1) * 1.3; fog.near = lerp(300, 220, night) * fk; fog.far = lerp(2000, 1700, night) * fk;
    skyU.top.value.copy(cs.top); skyU.mid.value.copy(cs.mid); skyU.hor.value.copy(cs.hor); skyU.sunCol.value.copy(cs.sun);
    skyU.cLight.value.copy(cs.hor).lerp(WHITE, 0.5 * (1 - night) + 0.12); skyU.cShade.value.copy(cs.hor).lerp(cs.mid, 0.75); puffMat.emissive.copy(cs.hor); puffMat.emissiveIntensity = lerp(0.28, 0.35, night);
  }
  const view = {
    night: 0, sun, set fade(v) { U.uFade.value = v; }, focus: null, // focus = {x,z}: gölge merkezi; boşsa kameranın baktığı yer kullanılır
    heightAt, setQuality(n) { setQuality(n); stale = true; },
    pickGround(rc) { return march(rc.ray.origin, rc.ray.direction, 4000, hit) ? { x: hit.x, z: hit.z } : null; },
    update(dt, t, camera, state) {
      clock += dt; U.uTime.value = clock; camera.updateMatrixWorld(); sky(t);
      const cp = look.setFromMatrixPosition(camera.matrixWorld); U.uCam.value.copy(cp); camera.getWorldDirection(lx);
      // yaratık konumları: bitkiler ezilir, zeminde yumuşak gölge
      const pl = state?.players; for (let i = 0; i < 8; i++) { const p = pl?.[i], b = beasts[i]; if (!p) { b.set(1e6, 1e6, 1); continue; } const r = p.d?.shellR || 15, k = Math.min(1, dt * 12); if (b.x > 1e5 || Math.hypot(b.x - p.x, b.y - p.z) > 60) b.set(p.x, p.z, r); else { b.x += (p.x - b.x) * k; b.y += (p.z - b.y) * k; b.z += (r - b.z) * k; } }
      if (view.focus) { foc.x = view.focus.x; foc.z = view.focus.z; } else if (march(cp, lx, 900, hit)) { foc.x = hit.x; foc.z = hit.z; } else { foc.x = cp.x + lx.x * 120; foc.z = cp.z + lx.z * 120; }
      const far = 1 + clamp((cp.y - 130) / 400, 0, 1.5); if (Math.abs(far - U.uFar.value) > 0.04) { U.uFar.value = far; stale = true; }
      if (stale || lastPos.distanceToSquared(cp) > 64 || lastDir.dot(lx) < 0.9988) { stale = false; lastPos.copy(cp); lastDir.copy(lx); PM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(PM); content.scatter.refresh(cp, frustum, foc.x, foc.z); content.fields.refresh(cp, frustum, foc.x, foc.z); }
      content.fields.update(dt, state?.fields);
      // gölge kamerası: odağı izler, teksele yapışır
      const hl = Math.hypot(lx.x, lx.z) || 1; let sx = foc.x + lx.x / hl * 45, sz = foc.z + lx.z / hl * 45, sy = 8; ly.set(0, 0, 0);
      if (sun.castShadow) { const tx = 316 / Qs.shadow; lx.crossVectors(UP, dir).normalize(); ly.crossVectors(dir, lx); const u = sx * lx.x + sy * lx.y + sz * lx.z, v = sx * ly.x + sy * ly.y + sz * ly.z, du = Math.round(u / tx) * tx - u, dv = Math.round(v / tx) * tx - v; sx += lx.x * du + ly.x * dv; sy += lx.y * du + ly.y * dv; sz += lx.z * du + ly.z * dv; }
      sun.target.position.set(sx, sy, sz); sun.position.set(sx + dir.x * 380, sy + dir.y * 380, sz + dir.z * 380);
      // hareketliler
      mills.forEach((w, i) => { if (i > 7) return; place(M, w.x, w.y, w.z, w.a, w.s); M.multiply(M2.makeRotationZ(-clock * 0.55 - i)); blades.setMatrixAt(i, M); }); blades.count = Math.min(8, mills.length); blades.instanceMatrix.needsUpdate = true;
      const hr = (t / DAY_LEN) * 24 + 7; for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) { const a = k ? hr * TAU : hr / 12 * TAU; M.makeRotationY(i * Math.PI / 2).multiply(M2.makeTranslation(0, 53.3, 7.8 + k * 0.15)).multiply(M2.makeRotationZ(-a)).multiply(M2.makeScale(k ? 0.5 : 0.75, k ? 4.6 : 3.1, 0.14)); hands.setMatrixAt(i * 2 + k, M); } hands.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + clock * 0.0035 + 0.5, r = 1330 + (i * 37 % 5) * 110; place(M, Math.sin(a) * r, 30 + (i * 53 % 4) * 34 + Math.sin(clock * 0.25 + i) * 5, Math.cos(a) * r, i + clock * 0.01, 1.2 + (i % 3) * 0.7); drift.setMatrixAt(i, M); } drift.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 9; i++) { const f = (i / 9 + clock * 0.012) % 1; place(M, volcano.x + f * 60 + Math.sin(i * 2) * 8, 135 + f * 190, volcano.z + f * 34, i * 2 + f, (12 + f * 46) * Math.min(1, f * 6) * (1 - sstep(0.75, 1, f))); smoke.setMatrixAt(i, M); } smoke.instanceMatrix.needsUpdate = true;
      puffs.forEach((p, i) => { p.position.y = Math.sin(clock * 0.12 + i) * 3; }); ringMat.opacity = lerp(0.62, 0.95, view.night) * (0.92 + 0.08 * Math.sin(clock * 1.6));
    },
    dispose() { content.dispose(); scene.remove(root); if (scene.fog === fog) scene.fog = null; geos.forEach(g => g.dispose()); [decorMat, depthMat, terrainMat, cliffMat, ringMat, puffMat, smoke.material, dome.material, ...seaMats, noiseTex, sdf.tex, hands, drift, blades, smoke].forEach(o => o.dispose()); sun.shadow.map?.dispose(); },
  };
  setQuality(quality); sky(0); return view;
}

// ---------------------------------------------------------------- tablolar ve gürültü dokusu
const GROUND = Object.fromEntries(Object.entries({ // [koyu, açık, benek, dik yamaç, yüksek]
  cayir: ['#74a24c', '#a2c862', '#c3d678', '#a07c58', '#b8d272'], col: ['#e2a863', '#f1cd8e', '#f8dda6', '#bd7449', '#f6d69c'], orman: ['#5a4a7c', '#7a689c', '#4f7484', '#473a63', '#8f7fae'],
  buzul: ['#c3dcea', '#eaf4f9', '#a3d0e6', '#7fa9c6', '#ffffff'], volkan: ['#4e4048', '#6b5556', '#7f5a4e', '#352b35', '#84696a'],
}).map(([k, v]) => [k, v.map(h => new THREE.Color(h))]));
const FIELD_SOIL = Object.fromEntries(Object.entries({ odun: '#a9825a', kum: '#f3c868', mantar: '#7f4f78', buz: '#b4e2f4', demir: '#6d5c64' }).map(([k, v]) => [k, new THREE.Color(v)]));
function makeNoise() {
  const N = 256, d = new Uint8Array(N * N), R = rng(4242), lat = [8, 16, 32, 64].map(n => ({ n, v: Float32Array.from({ length: n * n }, () => R()) }));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0, w = 0.5; for (const { n, v } of lat) { const fx = x / N * n, fy = y / N * n, i = Math.floor(fx), j = Math.floor(fy); let a = fx - i, b = fy - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const i1 = (i + 1) % n, j1 = (j + 1) % n; s += w * lerp(lerp(v[j * n + i], v[j * n + i1], a), lerp(v[j1 * n + i], v[j1 * n + i1], a), b); w *= 0.5; } d[y * N + x] = clamp((s / 0.9375 - 0.5) * 1.5 + 0.5, 0, 1) * 255; }
  const t = new THREE.DataTexture(d, N, N, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
