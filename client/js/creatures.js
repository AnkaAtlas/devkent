// Sırtında şehir taşıyan dört dev yaratık. Her yaratık tek iskeletli tek ağdır (+ ışıyan parçalar için bir ağ).
// Model birimi: sırt yarıçapı = 1. Ayaklar dünyada sabit basar, bacaklar iki kemikli ters kinematikle uzanır.
import * as THREE from 'three';
import { LEVELS, HEX, TILE_Q } from '/shared/config.js';

const PI = Math.PI, TAU = PI * 2, DECK = 0.92, BOMBE = 0.0055;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = a => { a = (a + PI) % TAU; return a < 0 ? a + PI : a - PI; };
const fr = x => x - Math.floor(x);
const hash = (x, y, z) => fr(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k;
  const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = h * h * (3 - 2 * h), H = (a, b, c) => hash(i + a, j + b, k + c);
  return lerp(lerp(lerp(H(0, 0, 0), H(1, 0, 0), u), lerp(H(0, 1, 0), H(1, 1, 0), u), v), lerp(lerp(H(0, 0, 1), H(1, 0, 1), u), lerp(H(0, 1, 1), H(1, 1, 1), u), v), w);
}
const C = h => new THREE.Color(h), mix = (a, b, t) => a.clone().lerp(b, t);
const NIGHT = C('#231942'), CREAM = C('#fff1dc'), GOLD = C('#f5b83d'), GOLD2 = C('#c9822a'), WOOD = C('#8a5a3c'), PINE = C('#2f6f62'), MOSS = C('#7fa648'), MOSS2 = C('#4f8045'),
  GRASS = C('#93bd57'), GRASS2 = C('#6fa04c'), SOIL = C('#7a5140'), STONE = C('#cbb79f'), STONE2 = C('#a8937f'), MOUTH = C('#7d2f45'), TONGUE = C('#e9788a'), ROSE = C('#e07a8b'), PUPIL = C('#241a35'), WHITE = C('#fffaf0'),
  TURQ = C('#53d6dd'), VIOLET = C('#b48cff'), LANTERN = C('#ffcf73');

const mk = () => ({ p: [], n: [], c: [], si: [], sw: [] });
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
// kemik zinciri: s = kaçıncı kemiğin üstündeyiz (eklemlerde yarı yarıya)
const chain = (...ids) => s => { const f = clamp(s - 0.5, 0, ids.length - 1.0001), i = Math.floor(f); return [ids[i], ids[i + 1] ?? ids[i], smooth(0.1, 0.9, f - i)]; };

class Kit {
  constructor() { this.main = mk(); this.glow = mk(); this.bones = []; this.B = {}; let a = 7; this.r = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  bone(name, parent, p) { this.B[name] = this.bones.length; this.bones.push({ name, parent: parent == null ? -1 : this.B[parent], p }); return this.B[name]; }
  face(a, b, c, wa, wb, wc, col, o, u, v, ctr) {
    let n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]); const l = Math.hypot(...n); if (l < 1e-8) return; n = [n[0] / l, n[1] / l, n[2] / l];
    const m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    if (ctr && (m[0] - ctr[0]) * n[0] + (m[1] - ctr[1]) * n[1] + (m[2] - ctr[2]) * n[2] < 0) { [b, c] = [c, b]; [wb, wc] = [wc, wb]; n = [-n[0], -n[1], -n[2]]; }
    const k = typeof col === 'function' ? col(u, v, m, n) : col; if (!k) return;
    const out = o.glow ? this.glow : this.main, j = 1 + (hash(m[0] * 9, m[1] * 9, m[2] * 9) - 0.5) * (o.j ?? 0.1);
    for (const [q, w] of [[a, wa], [b, wb], [c, wc]]) {
      out.p.push(q[0], q[1], q[2]); out.n.push(n[0], n[1], n[2]); out.c.push(k.r * j, k.g * j, k.b * j);
      if (typeof w === 'number') { out.si.push(w, 0, 0, 0); out.sw.push(1, 0, 0, 0); } else { out.si.push(w[0], w[1], 0, 0); out.sw.push(1 - w[2], w[2], 0, 0); }
    }
    if (o.dbl) { const { dbl, ...rest } = o; this.face(a, c, b, wa, wc, wb, k, rest, u, v, null); }
  }
  grid(nu, nv, P, o) {
    const pts = [], ws = [], W = typeof o.w === 'function' ? o.w : () => o.w;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = P(i / nu, j / nv); pts.push(p); ws.push(W(i / nu, j / nv, p)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1, u = (i + 0.5) / nu, v = (j + 0.5) / nv, ctr = typeof o.ctr === 'function' ? o.ctr(u, v) : o.ctr;
      this.face(pts[a], pts[c], pts[b], ws[a], ws[c], ws[b], o.col, o, u, v, ctr); this.face(pts[b], pts[c], pts[d], ws[b], ws[c], ws[d], o.col, o, u, v, ctr);
    }
  }
  ball(c, r, o) { // def: birim küre noktasını bozar
    const R = typeof r === 'number' ? [r, r, r] : r, q = o.rot ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...o.rot)) : null, t = V(0, 0, 0);
    this.grid(o.nu || 12, o.nv || 8, (u, v) => {
      let p = [Math.sin(v * PI) * Math.sin(u * TAU), Math.cos(v * PI), Math.sin(v * PI) * Math.cos(u * TAU)]; if (o.def) p = o.def(p);
      t.set(p[0] * R[0], p[1] * R[1], p[2] * R[2]); if (q) t.applyQuaternion(q); return [c[0] + t.x, c[1] + t.y, c[2] + t.z];
    }, { ...o, ctr: o.ctr || c });
  }
  loft(pts, rad, o) { // boru: pts noktaları, rad yarıçaplar; o.w(s) — s nokta sırası
    const cv = new THREE.CatmullRomCurve3(pts.map(p => V(...p)), false, 'catmullrom', o.ten ?? 0.5), N = pts.length - 1, seg = o.seg || N * 3, n = o.n || 8, rows = [];
    let up = o.up || [0, 0, 1], q = V(0, 0, 0);
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, s = t * N, k = Math.min(N - 1, Math.floor(s)), f = s - k, ra = rad[k], rb = rad[k + 1]; cv.getPoint(t, q); const c = [q.x, q.y, q.z]; cv.getTangent(t, q); const d = nrm([q.x, q.y, q.z]);
      let e = cross(d, up); if (Math.hypot(...e) < 0.05) e = cross(d, [1, 0, 0]); e = nrm(e); up = nrm(cross(e, d));
      const R = m => lerp(Array.isArray(ra) ? ra[m] : ra, Array.isArray(rb) ? rb[m] : rb, f); rows.push({ c, e, f: up, a: R(0), b: R(1), s, w: typeof o.w === 'function' ? o.w(s) : o.w });
    }
    const all = [{ ...rows[0], a: 0, b: 0 }, ...rows, { ...rows[seg], a: 0, b: 0 }], M = all.length - 1;
    this.grid(n, M, (u, v) => { const r = all[Math.round(v * M)], a = u * TAU + (o.tw || 0), k = o.shape ? o.shape(a, r.s) : 1; return add(add(r.c, r.e, Math.cos(a) * r.a * k), r.f, Math.sin(a) * r.b * k); },
      { ...o, w: (u, v) => all[Math.round(v * M)].w, ctr: (u, v) => { const a = all[Math.floor(v * M)], b = all[Math.ceil(v * M)]; return add(add([0, 0, 0], a.c, 0.5), b.c, 0.5).map((x, i) => (Math.floor(v * M) === 0 ? x + (rows[1].c[i] - x) * 0.3 : Math.ceil(v * M) === M ? x + (rows[seg - 1].c[i] - x) * 0.3 : x)); }, col: typeof o.col === 'function' ? (u, v, m, nn) => o.col(u, clamp((v * M - 1) / seg, 0, 1), m, nn) : o.col });
  }
  geo(g, p, r, s, col, w, o = {}) {
    const m = new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(r || [0, 0, 0]))), typeof s === 'number' ? V(s, s, s) : V(...s));
    const x = g.index ? g.toNonIndexed() : g, a = x.attributes.position, t = V(0, 0, 0), P = i => { t.fromBufferAttribute(a, i).applyMatrix4(m); return [t.x, t.y, t.z]; };
    for (let i = 0; i < a.count; i += 3) { const A = P(i), B = P(i + 1), D = P(i + 2); this.face(A, B, D, ...(typeof w === 'function' ? [w(A), w(B), w(D)] : [w, w, w]), col, o, 0, 0, null); }
  }
  cap(c, R, d, ang, col, w, o = {}) { // küre üstünde başlık (göz bebeği, göz kapağı)
    const e = nrm(cross([0, 1, 0.01], d)), f = nrm(cross(d, e)), nv = o.nv || 2, sx = o.sx || 1;
    this.grid(o.nu || 14, nv, (u, v) => { const a = v * ang, b = u * TAU; return add(add(add(c, d, Math.cos(a) * R), e, Math.sin(a) * Math.cos(b) * R * sx), f, Math.sin(a) * Math.sin(b) * R); }, { ...o, col, w, ctr: c });
  }
  geometry(which) {
    const s = this[which], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(s.n.map(x => Math.round(x * 127))), 3, true));
    g.setAttribute('color', new THREE.Float32BufferAttribute(s.c, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(s.si), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(s.sw, 4)); return g;
  }
}
const ICO0 = new THREE.IcosahedronGeometry(1, 0), ICO1 = new THREE.IcosahedronGeometry(1, 1), CONE5 = new THREE.ConeGeometry(1, 1, 5), CYL6 = new THREE.CylinderGeometry(1, 1, 1, 6), BOX = new THREE.BoxGeometry(1, 1, 1), COIN = new THREE.CylinderGeometry(1, 1, 0.18, 14);
const fac = (c, d = mix(c, NIGHT, 0.45), l = mix(c, WHITE, 0.45)) => (u, v, m, n) => { const k = n[0] * 0.4 + n[1] * 0.75 + n[2] * 0.45; return k > 0 ? mix(c, l, k) : mix(c, d, -k); };
const under = (c, d, t = 0.55) => (u, v, m, n) => mix(c, d, clamp(-n[1] * t + 0.05, 0, 1)); // altı koyu
// (r,y) kırık çizgisi üstünde v konumu
const along = path => v => { const s = clamp(v, 0, 1) * (path.length - 1), i = Math.min(path.length - 2, Math.floor(s)), f = s - i; return [lerp(path[i][0], path[i + 1][0], f), lerp(path[i][1], path[i + 1][1], f)]; };

// ---------- ortak parçalar ----------
// Sırt yarıçapı ile açık karoların köşeleri; seviye 2 ve 5'te karo köşesi shellR'yi ~1 birim aşar, korkuluk ona göre dışa kayar.
function deckSpec(level) {
  const { shellR: R, tiles } = LEVELS[level - 1]; let far = 0;
  for (let i = 0; i < tiles; i++) for (let k = 0; k < 6; k++) far = Math.max(far, Math.hypot(TILE_Q[i].x + Math.sin(k * PI / 3) * HEX, TILE_Q[i].z + Math.cos(k * PI / 3) * HEX));
  const ri = Math.max(R, far + 0.15) / R, rr = ri + (1 + R * 0.025) / R, yAt = r => DECK - BOMBE * R * r * r;
  return { R, ri, rr, ry: yAt(rr), yAt, tier: level >= 7 ? 3 : level >= 5 ? 2 : level >= 3 ? 1 : 0 };
}
function terrace(k, S, P, wallCol) {
  const { ri, rr, ry, yAt, R } = S, b = k.B.body, dg = k.B.dang, N = 54, PL = mix(P, CREAM, 0.35), PD = mix(P, NIGHT, 0.3);
  k.grid(N, 9, (u, v) => { const r = v * ri; return [Math.sin(u * TAU) * r, yAt(r) - 0.007, Math.cos(u * TAU) * r]; }, { w: b, ctr: [0, -9, 0], j: 0.07, col: (u, v, m) => { const n = noise(m[0] * 5 + 9, 1, m[2] * 5 + 9), e = noise(m[0] * 11, 4, m[2] * 11); return v > 0.94 ? mix(SOIL, STONE, 0.4) : mix(mix(mix(GRASS2, GRASS, smooth(0.25, 0.7, n)), SOIL, smooth(0.62, 0.85, n) * 0.25), CREAM, smooth(0.7, 0.95, e) * 0.18); } });
  // taş korkuluk
  const M = Math.round(TAU * rr * R / 3.1), h = (0.75 + R * 0.02) / R;
  for (let i = 0; i < M; i++) {
    const a0 = (i + 0.04) / M * TAU, a1 = (i + 0.96) / M * TAU, hh = h * (0.8 + k.r() * 0.45), y0 = yAt(rr) - 0.05, y1 = yAt(rr) + hh, c = mix(STONE, STONE2, k.r()), g = 0.006, cc = k.r() > 0.75 ? mix(c, MOSS, 0.55) : c;
    const pt = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r], am = (a0 + a1) / 2, ctr = pt(am, (ri + rr) / 2, (y0 + y1) / 2 - 0.02);
    const q = [pt(a0, ri, y0), pt(a1, ri, y0), pt(a1, rr, y0), pt(a0, rr, y0), pt(a0 + g, ri + g, y1), pt(a1 - g, ri + g, y1), pt(a1 - g, rr - g, y1), pt(a0 + g, rr - g, y1)];
    for (const [A, B, D, E] of [[4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]]) { k.face(q[A], q[B], q[D], b, b, b, cc, {}, 0, 0, ctr); k.face(q[A], q[D], q[E], b, b, b, cc, {}, 0, 0, ctr); }
  }
  // dış duvar + oyuncu renginde kuşak
  k.grid(N, 2, (u, v) => { const r = lerp(rr + 0.004, rr - 0.02, v); return [Math.sin(u * TAU) * r, ry - v * 0.13 + 0.012, Math.cos(u * TAU) * r]; }, { w: b, ctr: [0, ry, 0], col: (u, v, m) => v < 0.5 ? P : mix(wallCol, SOIL, noise(m[0] * 6, m[1] * 9, m[2] * 6)) });
  const F = Math.round(rr * 40 / 2) * 2;
  for (let i = 0; i < F; i++) { const a0 = i / F * TAU, a1 = (i + 1) / F * TAU, am = (a0 + a1) / 2, r = rr + 0.012, y = ry - 0.03, t = [Math.sin(am) * (r + 0.018), y - 0.105, Math.cos(am) * (r + 0.018)]; k.face([Math.sin(a0) * r, y, Math.cos(a0) * r], [Math.sin(a1) * r, y, Math.cos(a1) * r], t, b, b, [b, dg, 0.35], i % 2 ? CREAM : i % 4 ? P : PL, {}, 0, 0, [0, y - 0.05, 0]); }
  // fenerler
  const L = 6 + S.tier * 2;
  for (let i = 0; i < L; i++) { const a = (i + 0.5) / L * TAU, r = (ri + rr) / 2, x = Math.sin(a) * r, z = Math.cos(a) * r, y = yAt(r) + h; k.geo(CYL6, [x, y + 0.045, z], null, [0.011, 0.11, 0.011], WOOD, b); k.geo(ICO0, [x, y + 0.12, z], null, [0.027, 0.032, 0.027], fac(LANTERN, C('#ff9d4a')), b, { glow: 1 }); k.geo(CONE5, [x, y + 0.155, z], null, [0.034, 0.03, 0.034], PD, b); }
  // arkada iki uzun flama
  for (const s of [-1, 1]) {
    const a = PI + s * 0.62, r = rr - 0.01, x = Math.sin(a) * r, z = Math.cos(a) * r, y = ry, H = 0.62;
    k.geo(CYL6, [x, y + H / 2, z], null, [0.014, H, 0.014], WOOD, b); k.geo(ICO1, [x, y + H + 0.02, z], null, 0.03, GOLD, b);
    const f1 = k.B.flag1, f2 = k.B.flag2;
    k.grid(8, 3, (u, v) => { const w = 0.27 * (1 - u * 0.45) * (u > 0.99 && Math.abs(v - 0.5) < 0.2 ? 0.2 : 1); return [x + s * 0.05 * u, y + H - 0.02 - 0.13 + (0.5 - v) * w, z - u * 0.55]; }, { dbl: 1, w: u => (u < 0.5 ? [b, f1, u * 2] : [f1, f2, u * 2 - 1]), j: 0.05, col: (u, v) => (Math.abs(v - 0.5) < 0.17 && u < 0.85 ? CREAM : P) });
  }
}
// şehir örtüsü (eyer): kabuk yüzeyini izleyen, püsküllü, desenli kumaş
function drape(k, th, half, path, sc, P, o = {}) {
  const b = k.B.body, dg = k.B.dang, f = along(path), PD = mix(P, NIGHT, 0.35), PL = mix(P, CREAM, 0.45), nu = o.nu || 21, nv = o.nv || 13, off = o.off ?? 0.03;
  const pt = (u, v) => { const [r, y] = f(v), a = th + (u - 0.5) * 2 * half, q = v * v, rip = Math.sin(u * nu * PI) * 0.012 * q; return [Math.sin(a) * (r * sc[0] + off + rip), y, Math.cos(a) * (r * sc[1] + off + rip)]; };
  k.grid(nu, nv, pt, { dbl: 1, j: 0.05, w: (u, v) => [b, dg, v * v * 0.7], col: (u, v) => {
    const e = Math.min(u, 1 - u) * half * 2, bt = 1 - v; if (bt < 0.09 || e < 0.035) return GOLD; if (bt < 0.17 || e < 0.075) return PD;
    const i = Math.floor(u * nu), j = Math.floor(v * nv), rp = o.rep || 7, d = Math.abs((i - (nu - 1) / 2 + rp * 50.5) % rp - rp / 2) + Math.abs(j - nv * 0.48); return d < 1.1 ? GOLD : d < 2.1 ? PD : d < 3.1 ? CREAM : j === 0 ? PL : P; } });
  const T = o.tas || 7; for (let i = 0; i < T; i++) { const p = pt((i + 0.5) / T, 1), w = [b, dg, 0.8]; k.geo(ICO0, [p[0], p[1] - 0.012, p[2]], null, 0.022, GOLD, w); k.geo(CONE5, [p[0], p[1] - 0.06, p[2]], null, [0.024, 0.085, 0.024], i % 2 ? GOLD : CREAM, w); }
}
function vines(k, S, path, sc, n, seed, skip) {
  const b = k.B.body, dg = k.B.dang, f = along(path); let i = 0, tries = 0;
  while (i < n && tries++ < 200) {
    const a = k.r() * TAU; if (skip(a)) continue; i++; const len = 0.35 + k.r() * 0.45, pts = [], rad = [];
    for (let j = 0; j <= 5; j++) { const v = j / 5 * len, [r, y] = f(v), aa = a + Math.sin(j * 1.7 + a) * 0.03; pts.push([Math.sin(aa) * (r * sc[0] + 0.03), y + (j ? 0 : 0.03), Math.cos(aa) * (r * sc[1] + 0.03)]); rad.push(0.012 - j * 0.0012); }
    const w = s => [b, dg, (s / 5) ** 2 * 0.5]; k.loft(pts, rad, { n: 3, seg: 5, w, col: PINE });
    for (let j = 1; j <= 5; j++) for (const s of [-1, 1]) { const p = pts[j], c = k.r() > 0.5 ? MOSS2 : MOSS, d = [Math.cos(a) * s * 0.045, 0.02, -Math.sin(a) * s * 0.045], e = [Math.sin(a) * 0.02, 0, Math.cos(a) * 0.02]; const t = add(add(p, d), e), m1 = add(add(p, d, 0.55), [0, 0.022, 0]), m2 = add(add(p, d, 0.5), [0, -0.025, 0]), W = w(j); k.face(p, m2, t, W, W, W, c, { dbl: 1 }, 0, 0, null); k.face(p, t, m1, W, W, W, c, { dbl: 1 }, 0, 0, null); }
    if (k.r() > 0.35) k.geo(ICO0, add(pts[5], [0, -0.01, 0]), null, 0.026, k.r() > 0.5 ? ROSE : C('#ffd0a8'), w(5));
  }
}
const moss = (k, p, s, w) => { for (let i = 0; i < 4; i++) k.geo(ICO0, [p[0] + (k.r() - 0.5) * s * 1.6, p[1] + k.r() * s * 0.3, p[2] + (k.r() - 0.5) * s * 1.6], [k.r() * 3, k.r() * 3, 0], [s * 0.7, s * 0.45, s * 0.7], k.r() > 0.5 ? MOSS : MOSS2, w); };
function mushroom(k, p, s, c, w) { k.geo(CYL6, [p[0], p[1] + s * 0.4, p[2]], null, [s * 0.16, s * 0.9, s * 0.16], CREAM, w); k.ball([p[0], p[1] + s * 0.8, p[2]], [s * 0.5, s * 0.42, s * 0.5], { nu: 9, nv: 5, w, col: (u, v) => v > 0.6 ? CREAM : c, def: q => [q[0], Math.max(q[1], -0.12), q[2]] }); for (let i = 0; i < 4; i++) { const a = i * 1.7; k.geo(ICO0, [p[0] + Math.sin(a) * s * 0.3, p[1] + s * 1.1, p[2] + Math.cos(a) * s * 0.3], null, s * 0.075, CREAM, w); } }
function tree(k, p, s, w, c = MOSS2) { k.geo(CYL6, [p[0], p[1] + s * 0.3, p[2]], [0.05, 0, 0.06], [s * 0.075, s * 0.7, s * 0.075], WOOD, w); for (const [x, y, z, r] of [[0, 0.85, 0, 0.36], [0.24, 0.66, 0.05, 0.25], [-0.2, 0.7, 0.14, 0.27], [0.02, 0.68, -0.22, 0.24]]) k.geo(ICO1, [p[0] + x * s, p[1] + y * s, p[2] + z * s], [r * 9, x, 0], [r * s, r * s * 0.85, r * s], (u, v, m, n) => mix(c, MOSS, clamp(n[1] * 0.8 + 0.2, 0, 1)), w); }
function crystal(k, p, dir, s, c, w) { const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(...nrm(dir)))); const n = nrm(dir); k.geo(CYL6, add(p, n, s * 0.3), [e.x, e.y, e.z], [s * 0.15, s * 0.7, s * 0.15], fac(c), w, { glow: 1 }); k.geo(new THREE.ConeGeometry(1, 1, 6), add(p, n, s * 0.8), [e.x, e.y, e.z], [s * 0.15, s * 0.3, s * 0.15], fac(mix(c, WHITE, 0.25)), w, { glow: 1 }); }
const crystals = (k, p, out, s, c, w) => { crystal(k, p, [out[0] * 0.35, 1, out[2] * 0.35], s, c, w); crystal(k, add(p, [out[2], 0, -out[0]], s * 0.22), [out[0] * 0.8 + out[2] * 0.5, 1, out[2] * 0.8 - out[0] * 0.5], s * 0.7, mix(c, VIOLET, 0.4), w); crystal(k, add(p, [out[2], 0, -out[0]], -s * 0.22), [out[0] * 0.7 - out[2] * 0.6, 1, out[2] * 0.7 + out[0] * 0.6], s * 0.6, c, w); };
function coin(k, p, r, w, rot = [PI / 2, 0, 0]) { k.geo(COIN, p, rot, r, (u, v, m, n) => (Math.abs(n[2]) > 0.8 ? GOLD : GOLD2), w); k.geo(BOX, add(p, [0, 0, r * 0.1]), [0, 0, PI / 4], [r * 0.62, r * 0.62, r * 0.08], C('#ffdf8a'), w); }
function bell(k, p, s, w) { k.loft([[p[0], p[1], p[2]], [p[0], p[1] - s * 0.5, p[2]], [p[0], p[1] - s, p[2]], [p[0], p[1] - s * 1.15, p[2]]], [s * 0.2, s * 0.42, s * 0.55, s * 0.72], { n: 10, seg: 6, w, col: (u, v) => (v > 0.82 ? GOLD2 : GOLD) }); k.geo(ICO0, [p[0], p[1] - s * 1.25, p[2]], null, s * 0.18, WOOD, w); }

const LID = 126 * PI / 180;
// göz: ak, iris, bebek, parıltı, kapak ve sersemleyince çıkan sarmal
function eye(k, tag, parent, c, r, dir, iris, skin) {
  const d = nrm(dir), e = k.bone('eye' + tag, parent, c), l = k.bone('lid' + tag, parent, c), sp = k.bone('spi' + tag, parent, add(c, d, r * 1.08)), n = nrm(cross(d, [0, 1, 0])), up = nrm(cross(n, d));
  k.ball(c, r, { nu: 14, nv: 10, w: e, col: WHITE, j: 0.02 }); k.cap(c, r * 1.03, d, 0.82, mix(iris, NIGHT, 0.35), e, { nu: 16, j: 0 }); k.cap(c, r * 1.05, d, 0.7, iris, e, { nu: 16, j: 0 }); k.cap(c, r * 1.075, d, 0.47, PUPIL, e, { nu: 14, j: 0 });
  k.cap(c, r * 1.11, nrm(add(add(d, up, 0.38), [0.3, 0, 0])), 0.2, WHITE, e, { nu: 9, glow: 1, j: 0 }); k.cap(c, r * 1.1, nrm(add(add(d, up, -0.32), [-0.25, 0, 0])), 0.1, WHITE, e, { nu: 7, glow: 1, j: 0 });
  const ax = nrm(add(add([0, 0, 0], d, Math.cos(LID)), up, Math.sin(LID))); k.cap(c, r * 1.17, ax, PI / 2, under(skin, NIGHT, 0.2), l, { nu: 14, nv: 5, j: 0.04 });
  const s0 = add(c, d, r * 1.08); k.grid(34, 1, (u, v) => { const a = u * TAU * 2.4, q = r * (0.1 + u * 0.72) + (v - 0.5) * r * 0.17; return add(add(add(s0, n, Math.cos(a) * q), up, Math.sin(a) * q), d, -q * q / r * 0.35); }, { dbl: 1, w: sp, col: C('#5e3a8c'), j: 0 });
  return { eye: e, lid: l, spi: sp, axis: V(...n), d: V(...d) };
}
function stars(k, parent, c, r, s) {
  const b = k.bone('stars', parent, c);
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, p = [c[0] + Math.sin(a) * r, c[1] + Math.sin(i * 2.4) * s * 0.5, c[2] + Math.cos(a) * r], T = [Math.cos(a), 0, -Math.sin(a)], O = [Math.sin(a), 0, Math.cos(a)], q = j => { const t = j / 10 * TAU, m = j % 2 ? s * 0.45 : s; return add(add(p, T, Math.sin(t) * m), [0, 1, 0], Math.cos(t) * m); };
    for (let j = 0; j < 10; j++) for (const z of [-1, 1]) k.face(add(p, O, z * s * 0.3), q(j), q(j + 1), b, b, b, j % 2 ? C('#ffe27a') : C('#ffcb3d'), { glow: 1, j: 0 }, 0, 0, p); }
}
// ağız: üst yarı + ayrı çene. Kesik yüzler koyu ağız içi olur.
const cut = (lo, y, k = 0) => p => { const h = y + p[2] * k; return lo ? [p[0], Math.min(p[1], h), p[2]] : [p[0], Math.max(p[1], h), p[2]]; };

// ---- iki kemikli bacak ----
const _a = V(0, 0, 0), _b = V(0, 0, 0);
function knee(H, F, a, b, pole, out) { // H kalça, F bilek → diz konumu
  _a.subVectors(F, H); const d = Math.min(_a.length(), (a + b) * 0.999), x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x)); _a.normalize();
  _b.copy(pole).addScaledVector(_a, -pole.dot(_a)).normalize(); return out.copy(H).addScaledVector(_a, x).addScaledVector(_b, h);
}
function leg(k, i, hip, foot, ankle, a, b, pole, phase) {
  const H = V(...hip), A = V(foot[0], ankle, foot[1]), P = V(...pole), K = knee(H, A, a, b, P, V(0, 0, 0));
  const L = { i, hip: H, home: V(foot[0], 0, foot[1]), ankle, a, b, pole: P, phase, knee: K, d1: V(0, 0, 0).subVectors(K, H).normalize(), d2: V(0, 0, 0).subVectors(A, K).normalize(), bones: [k.bone('up' + i, null, hip), k.bone('lo' + i, null, [K.x, K.y, K.z]), k.bone('ft' + i, null, [A.x, A.y, A.z])] };
  (k.legs ||= []).push(L); return L;
}
const arr = v => [v.x, v.y, v.z];
const core = k => { k.bone('body', null, [0, 0.5, 0]); k.bone('dang', 'body', [0, 0.5, 0]); k.bone('flag1', 'body', [0, 1, -1]); k.bone('flag2', 'body', [0, 1, -1]); };

// ---------- KAPLUMBAĞA ----------
function turtle(k, S, P) {
  core(k); const { rr, ry, tier } = S, b = k.B.body, skin = C('#a5cf86'), skinD = C('#7fb07c'), belly = C('#f0d9a4'), PL = mix(P, CREAM, 0.4), PD = mix(P, NIGHT, 0.4), GR = C('#4a3a3c');
  terrace(k, S, P, SOIL);
  const prof = [[rr - 0.03, ry - 0.09], [rr + 0.075, ry - 0.14], [1.21, 0.58], [1.27, 0.51]], f = along(prof), sc = [1, 1.05];
  // kabuk plakaları: oyuncu renginde halkalar
  const NP = 13; k.grid(NP * 8, 10, (u, v) => { const [r, y] = f(v), a = u * TAU, x = Math.abs(fr(u * NP) - 0.5) * 2, z = Math.abs(v - 0.5) * 2, m = Math.max(x, z), q = 0.05 * (1 - smooth(0.62, 0.95, m)) + 0.02 * (1 - smooth(0, 0.5, m)); return [Math.sin(a) * (r + q) * sc[0], y + q * 0.7, Math.cos(a) * (r + q) * sc[1]]; },
    { w: b, ctr: [0, 0.3, 0], col: (u, v) => { const x = Math.abs(fr(u * NP) - 0.5) * 2, z = Math.abs(v - 0.5) * 2, m = Math.max(x, z); return m > 0.86 ? GR : m > 0.66 ? PD : m > 0.36 ? P : PL; } });
  // kenar pulları
  const NE = 26, edge = along([[1.24, 0.535], [1.325, 0.485], [1.31, 0.445], [1.12, 0.42], [0.7, 0.37], [0, 0.34]]);
  k.grid(NE * 3, 10, (u, v) => { const [r, y] = edge(v), t = fr(u * NE), n = v < 0.55 ? Math.sin(t * PI) * 0.035 : 0; return [Math.sin(u * TAU) * (r + n) * sc[0], y, Math.cos(u * TAU) * (r + n) * sc[1]]; }, { w: b, ctr: [0, 0.6, 0], col: (u, v) => v > 0.45 ? belly : Math.floor(u * NE) % 2 ? C('#d9b071') : C('#a9744a') });
  for (const s of [-1, 1]) drape(k, s * PI / 2, 0.42, [[rr + 0.0, ry - 0.03], [rr + 0.13, ry - 0.12], [1.27, 0.6], [1.355, 0.5], [1.36, 0.42], [1.35, 0.3]], sc, P, { off: 0.045 });
  // boyun + baş
  const n1 = k.bone('neck1', 'body', [0, 0.52, 0.95]), n2 = k.bone('neck2', 'neck1', [0, 0.66, 1.33]), hd = k.bone('head', 'neck2', [0, 0.86, 1.56]), jw = k.bone('jaw', 'head', [0, 0.87, 1.66]);
  const sk = (u, v, m, n) => { const q = noise(m[0] * 9, m[1] * 9, m[2] * 9); return n[1] < -0.45 ? belly : mix(mix(skin, belly, q * 0.2), skinD, smooth(0.5, 0.68, q)); };
  k.loft([[0, 0.5, 0.8], [0, 0.55, 1.12], [0, 0.7, 1.38], [0, 0.9, 1.62]], [0.32, 0.29, 0.25, 0.24], { n: 14, seg: 11, w: s => chain(n1, n2, hd)(s * 1.05 - 0.3), col: sk, shape: (a, s) => 1 + Math.sin(s * 14) * 0.03 });
  const hc = [0, 0.97, 1.82];
  k.ball(hc, [0.37, 0.33, 0.42], { nu: 20, nv: 14, w: hd, def: p => { let [x, y, z] = p; if (z > 0.2) { x *= 1 - (z - 0.2) * 0.22; y += (z - 0.2) * -0.12; } return cut(0, -0.24, -0.12)([x, y, z]); }, col: (u, v, m, n) => (n[1] < -0.93 ? MOUTH : sk(u, v, m, [0, 1, 0])) });
  k.ball([0, 0.955, 1.8], [0.335, 0.27, 0.385], { nu: 18, nv: 10, w: jw, ctr: [0, 0.82, 1.8], def: cut(1, -0.2, -0.12), col: (u, v, m, n) => (n[1] > 0.93 ? MOUTH : belly) }); k.ball([0, 0.88, 1.92], [0.17, 0.035, 0.2], { nu: 10, nv: 5, w: jw, col: TONGUE });
  k.loft([[-0.3, 0.975, 1.86], [-0.27, 0.9, 1.97], [-0.15, 0.84, 2.16], [0, 0.82, 2.215], [0.15, 0.84, 2.16], [0.27, 0.9, 1.97], [0.3, 0.975, 1.86]], [0.012, 0.018, 0.02, 0.022, 0.02, 0.018, 0.012], { n: 5, seg: 18, w: hd, col: C('#e7c27a') }); // gaga kenarı
  for (const s of [-1, 1]) { k.ball([s * 0.07, 1.0, 2.2], [0.02, 0.024, 0.02], { nu: 6, nv: 4, w: hd, col: skinD }); k.ball([s * 0.305, 0.99, 1.94], [0.03, 0.055, 0.075], { nu: 8, nv: 6, w: hd, col: C('#f2a08c') }); }
  k.eyes = [-1, 1].map((s, i) => { const c = [s * 0.225, 1.11, 2.0]; k.ball(add(c, [-s * 0.03, 0.005, -0.045]), [0.155, 0.16, 0.14], { nu: 12, nv: 8, w: hd, col: skinD }); return eye(k, i, 'head', c, 0.135, [s * 0.42, 0.06, 1], C('#e08a2e'), skin); });
  [-1, 1].forEach((s, i) => { const br = k.bone('brow' + i, 'head', [s * 0.2, 1.24, 2.0]); for (let j = 0; j < 5; j++) k.geo(ICO0, [s * (0.09 + j * 0.065), 1.255 + Math.sin(j / 4 * PI) * 0.035, 2.03 - j * 0.02], [j, s, 0], [0.055, 0.04, 0.05], j % 2 ? MOSS : MOSS2, br); });
  // kafada filiz ve çiçek
  moss(k, [0, 1.27, 1.74], 0.14, hd); moss(k, [0.12, 1.25, 1.62], 0.1, hd); k.loft([[0, 1.28, 1.76], [0.01, 1.4, 1.74], [0.05, 1.5, 1.77]], [0.016, 0.013, 0.01], { n: 4, w: hd, col: MOSS2 });
  for (const s of [-1, 1]) k.ball([0.05 + s * 0.075, 1.53, 1.77], [0.085, 0.018, 0.045], { nu: 8, nv: 4, w: hd, rot: [0, 0, s * 0.45], col: MOSS });
  if (tier) { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; k.ball([-0.15 + Math.sin(a) * 0.055, 1.3 + Math.cos(a) * 0.02, 1.8 + Math.cos(a) * 0.055], [0.034, 0.016, 0.034], { nu: 6, nv: 4, w: hd, col: C('#ffc4dc') }); } k.geo(ICO0, [-0.15, 1.325, 1.8], null, 0.028, GOLD, hd); }
  if (tier > 1) for (const s of [-1, 1]) k.loft([[s * 0.24, 1.2, 1.7], [s * 0.38, 1.32, 1.6], [s * 0.44, 1.5, 1.52], [s * 0.4, 1.64, 1.55]].slice(0, tier + 2 > 4 ? 4 : 4), [0.07, 0.058, 0.035, 0.006], { n: 7, seg: 9, w: hd, col: (u, v) => (Math.floor(v * 7) % 2 ? CREAM : C('#dcb57e')) });
  if (tier > 2) { k.geo(CYL6, [0, 1.33, 1.93], [0.5, 0, 0], [0.07, 0.03, 0.07], GOLD, hd); crystal(k, [0, 1.33, 1.94], [0, 1, 0.4], 0.24, TURQ, hd); }
  // sikke kolye
  k.loft([-1, -0.6, 0, 0.6, 1].map(t => [Math.sin(t * 1.9) * 0.31, 0.63 - Math.cos(t * 1.9) * 0.26 + 0.05, 1.33 + Math.cos(t * 1.9) * 0.14]), [0.02, 0.022, 0.024, 0.022, 0.02], { n: 5, seg: 14, w: n2, col: P }); coin(k, [0, 0.37, 1.53], 0.115, n2, [PI / 2 - 0.25, 0, 0]);
  // bacaklar
  const HO = [[1, 1, 0.25], [-1, 1, 0.75], [1, -1, 0], [-1, -1, 0.5]];
  HO.forEach(([sx, sz, ph], i) => {
    const L = leg(k, i, [sx * 0.74, 0.44, sz * 0.74], [sx * 1.16, sz * 1.08], 0.13, 0.46, 0.46, [sx * 1.1, 0.4, sz * 0.5], ph), K = arr(L.knee), A = [L.home.x, 0.13, L.home.z], [u, l, ft] = L.bones;
    k.loft([arr(L.hip), K, A, [A[0], 0.03, A[2]]], [0.25, 0.215, 0.185, 0.21], { n: 11, seg: 10, w: chain(u, l, ft), col: (a, v, m, n) => { const q = noise(m[0] * 11, m[1] * 11, m[2] * 11); return mix(skin, skinD, smooth(0.45, 0.62, q)); } });
    k.ball([A[0], 0.075, A[2] + 0.05], [0.235, 0.13, 0.25], { nu: 12, nv: 7, w: ft, def: p => [p[0], Math.max(p[1], -0.55), p[2]], col: skinD }); for (let j = -1; j <= 1; j++) k.ball([A[0] + j * 0.13, 0.055, A[2] + 0.265 - Math.abs(j) * 0.045], [0.05, 0.06, 0.06], { nu: 7, nv: 5, w: ft, col: CREAM });
  });
  const t1 = k.bone('tail1', 'body', [0, 0.46, -1.15]), t2 = k.bone('tail2', 'tail1', [0, 0.4, -1.42]); k.loft([[0, 0.48, -1.0], [0, 0.44, -1.35], [0, 0.4, -1.58], [0.0, 0.46, -1.78]], [0.17, 0.12, 0.07, 0.015], { n: 8, seg: 8, w: s => chain(t1, t2)(s * 0.75), col: sk });
  // yaşayan kabuk
  const at = (a, v, o = 0.03) => { const [r, y] = f(v); return [Math.sin(a) * (r + o) * sc[0], y + 0.02, Math.cos(a) * (r + o) * sc[1]]; }, side = a => Math.abs(Math.abs(wrap(a)) - PI / 2) < 0.5;
  vines(k, S, [[rr + 0.01, ry - 0.02], ...prof.map(q => [q[0] + 0.03, q[1]]), [1.35, 0.5], [1.36, 0.3]], sc, 7 + tier * 5, 1, a => side(a) || Math.abs(wrap(a)) < 0.35);
  for (let i = 0; i < 9 + tier * 5; i++) { const a = k.r() * TAU; if (!side(a)) moss(k, at(a, 0.55 + k.r() * 0.45), 0.05 + k.r() * 0.05, b); }
  if (tier) [[0.75, 0.15], [2.55, 0.17], [-2.4, 0.13], [-0.65, 0.12]].forEach(([a, s], i) => mushroom(k, at(a, 0.75), s, i % 2 ? ROSE : C('#ff9d5c'), b));
  if (tier > 1) { [[0.95, 0.3], [-0.9, 0.26], [2.3, 0.34], [-2.75, 0.3]].forEach(([a, s]) => tree(k, at(a, 0.7), s, b)); [[2.75, 0.24], [-2.15, 0.26]].forEach(([a, s]) => crystals(k, at(a, 0.7), [Math.sin(a), 0, Math.cos(a)], s, TURQ, b)); }
  if (tier > 2) { [[0.55, 0.3], [-0.5, 0.3], [2.05, 0.3], [-2.0, 0.28], [3.1, 0.34]].forEach(([a, s], i) => (i % 2 ? crystals(k, at(a, 0.75), [Math.sin(a), 0, Math.cos(a)], s, VIOLET, b) : tree(k, at(a, 0.75), s, b, C('#d9828f')))); }
  stars(k, 'head', [0, 1.62, 1.85], 0.42, 0.095);
  return { neck: [n1, n2], stride: [0.95, 1.45], duty: [0.68, 0.55], lift: 0.2, reach: 0.4, foot: 0.24, eat: [0.55, 0.45, -0.25], roll: 1.5, bob: 0.018, roar: 0.8 };
}

// ---------- YENGEÇ ----------
function crab(k, S, P) {
  core(k); const { rr, ry, tier } = S, b = k.B.body, dg = k.B.dang, PL = mix(P, CREAM, 0.45), PD = mix(P, NIGHT, 0.35), skin = C('#f3b98d'), skinD = C('#cf7f62'), belly = C('#ffe6c4'), tip = C('#5a3350');
  terrace(k, S, P, C('#d6a878'));
  const prof = [[rr - 0.03, ry - 0.09], [rr + 0.09, ry - 0.13], [1.27, 0.62], [1.31, 0.54]], f = along(prof), el = v => [1 + 0.08 * v, 1 - 0.02 * v];
  const pt = (a, v, o = 0) => { const [r, y] = f(v), e = el(v); return [Math.sin(a) * (r + o) * e[0], y, Math.cos(a) * (r + o) * e[1]]; };
  const spots = []; for (let i = 0; i < 34; i++) spots.push([k.r() * TAU, 0.2 + k.r() * 0.65, 0.05 + k.r() * 0.05]);
  k.grid(84, 9, (u, v) => { const a = u * TAU, sp = Math.max(0, Math.sin(a * 11)) ** 3 * 0.07 * smooth(0.65, 1, v); return pt(a, v, sp + noise(u * 40, v * 5, 3) * 0.012 + Math.sin(v * PI) * 0.03); }, { w: b, ctr: [0, 0.2, 0], col: (u, v, m) => { for (const s of spots) { const d = Math.hypot(wrap(u * TAU - s[0]) * 1.2, (v - s[1]) * 0.45); if (d < s[2]) return d < s[2] * 0.55 ? CREAM : PL; } return v > 0.9 ? PD : mix(P, PD, v * 0.5); } });
  k.grid(48, 6, (u, v) => { const [r, y] = along([[1.34, 0.54], [1.3, 0.47], [1.05, 0.39], [0.6, 0.34], [0, 0.33]])(v), a = u * TAU; return [Math.sin(a) * r * 1.08, y, Math.cos(a) * r * 0.98]; }, { w: b, ctr: [0, 0.7, 0], col: (u, v) => (v < 0.12 ? skinD : v < 0.4 ? skin : belly) });
  // yüz
  const hd = k.bone('head', 'body', [0, 0.55, 1.05]), jw = k.bone('jaw', 'head', [0, 0.47, 1.28]);
  k.ball([0, 0.55, 1.2], [0.46, 0.2, 0.2], { nu: 18, nv: 10, w: hd, col: (u, v) => (v > 0.6 ? belly : skin) });
  k.loft([-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map(t => [t * 0.24, 0.5 + t * t * 0.075, 1.405 - t * t * 0.05]), [0.008, 0.016, 0.02, 0.022, 0.02, 0.016, 0.008], { n: 5, seg: 16, w: hd, col: MOUTH });
  k.ball([0, 0.475, 1.36], [0.17, 0.055, 0.07], { nu: 12, nv: 7, w: jw, col: (u, v) => (v < 0.35 ? MOUTH : belly) }); for (const s of [-1, 1]) { k.ball([s * 0.33, 0.55, 1.325], [0.06, 0.04, 0.03], { nu: 8, nv: 5, w: hd, col: C('#f58f86') }); k.loft([[s * 0.13, 0.5, 1.38], [s * 0.17, 0.43, 1.45], [s * 0.1, 0.38, 1.45]], [0.035, 0.03, 0.008], { n: 5, seg: 5, w: jw, col: skinD }); }
  k.eyes = [-1, 1].map((s, i) => { const st = k.bone('stalk' + i, 'head', [s * 0.25, 0.66, 1.18]), c = [s * 0.33, 1.13, 1.36]; k.loft([[s * 0.24, 0.62, 1.16], [s * 0.27, 0.82, 1.25], [s * 0.32, 1.04, 1.33]], [0.075, 0.058, 0.066], { n: 9, seg: 7, w: s2 => [hd, st, smooth(0, 0.8, s2)], col: (u, v) => (Math.floor(v * 6) % 2 ? skinD : skin) }); k.ball(add(c, [0, -0.02, -0.05]), 0.17, { nu: 12, nv: 8, w: st, col: P }); return eye(k, i, 'stalk' + i, c, 0.165, [s * 0.16, 0.03, 1], C('#3aa7a0'), P); });
  [-1, 1].forEach((s, i) => { const br = k.bone('brow' + i, 'stalk' + i, [s * 0.33, 1.3, 1.4]); k.loft([[s * 0.2, 1.33, 1.42], [s * 0.33, 1.365, 1.42], [s * 0.46, 1.33, 1.38]], [0.012, 0.03, 0.01], { n: 5, seg: 6, w: br, col: tip }); });
  for (const s of [-1, 1]) k.loft([[s * 0.1, 0.66, 1.32], [s * 0.14, 0.85, 1.5], [s * 0.12, 0.95, 1.7]], [0.018, 0.012, 0.005], { n: 4, seg: 6, w: hd, col: skinD });
  // kıskaçlar (sağ kıskaç daha büyük)
  k.claws = [-1, 1].map((s, i) => {
    const m = s > 0 ? 1.22 : 0.95, sh = [s * 0.78, 0.5, 0.95], elb = [s * 1.2, 0.56, 1.38], wr = [s * 0.98, 0.6, 1.76], a1 = k.bone('arm' + i, 'body', sh), a2 = k.bone('fore' + i, 'arm' + i, elb), pa = k.bone('palm' + i, 'fore' + i, wr);
    k.loft([sh, elb, wr], [0.13, 0.12, 0.09], { n: 9, seg: 9, w: chain(a1, a2), col: (u, v) => (Math.abs(v - 0.5) < 0.09 ? PD : v > 0.25 && v < 0.33 ? CREAM : skin) });
    const d = nrm([-s * 0.38, 0.18, 1]), at = (z, x, y) => [wr[0] + d[0] * z * m + s * x * m, wr[1] + d[1] * z * m + y * m, wr[2] + d[2] * z * m + x * 0.35 * m];
    k.ball(at(0.24, 0, 0.02), [0.2 * m, 0.225 * m, 0.27 * m], { nu: 14, nv: 10, w: pa, rot: [-0.15, -s * 0.36, 0], col: (u, v, q, n) => (n[1] < -0.45 ? belly : mix(P, PL, clamp(n[1] * 0.45, 0, 1))) });
    k.loft([at(0.36, 0, -0.08), at(0.55, 0.02, -0.12), at(0.75, 0, -0.06), at(0.88, -0.02, 0.03)], [0.13 * m, 0.105 * m, 0.06 * m, 0.008], { n: 8, seg: 9, w: pa, col: (u, v) => (v > 0.68 ? tip : PD) });
    const fi = k.bone('fing' + i, 'palm' + i, at(0.36, 0, 0.12)); k.loft([at(0.32, 0, 0.12), at(0.52, 0.02, 0.24), at(0.75, 0, 0.2), at(0.87, -0.02, 0.07)], [0.1 * m, 0.1 * m, 0.06 * m, 0.008], { n: 8, seg: 9, w: fi, col: (u, v) => (v > 0.68 ? tip : P) });
    for (let j = 0; j < 3; j++) { k.geo(CONE5, at(0.5 + j * 0.1, 0, -0.01 + j * 0.02), null, [0.024 * m, 0.05 * m, 0.024 * m], CREAM, pa); k.geo(CONE5, at(0.5 + j * 0.1, 0, 0.14 - j * 0.015), [PI, 0, 0], [0.024 * m, 0.045 * m, 0.024 * m], CREAM, fi); }
    if (s > 0) { k.loft([0, 1, 2, 3, 4, 5, 6].map(t => at(0.02 + 0.02 * Math.sin(t), Math.sin(t / 6 * TAU) * 0.125, Math.cos(t / 6 * TAU) * 0.13)), [0.022, 0.022, 0.022, 0.022, 0.022, 0.022, 0.022], { n: 5, seg: 14, w: pa, col: GOLD }); }
    if (tier > 1) for (let j = 0; j < 3; j++) k.geo(CONE5, at(0.12 + j * 0.13, 0.02, 0.25 - j * 0.005), [0.2, 0, -s * 0.2], [0.035 * m, 0.11 * m, 0.035 * m], tier > 2 ? GOLD : CREAM, pa);
    return { a1, a2, pa, fi, s };
  });
  // sekiz bacak
  const zs = [0.5, 0.17, -0.17, -0.5];
  for (const s of [-1, 1]) zs.forEach((z, j) => {
    const i = (s > 0 ? 4 : 0) + j, L = leg(k, i, [s * 1.02, 0.5, z * 1.1], [s * (1.62 - Math.abs(z) * 0.28), z * 2.35], 0.05, 0.52, 0.86, [s * 0.7, 1, z * 0.3], fr(j * 0.25 + (s > 0 ? 0.5 : 0) + (j % 2) * 0.25)), A = [L.home.x, 0.05, L.home.z], [u, l, ft] = L.bones;
    k.loft([arr(L.hip), arr(L.knee)], [0.11, 0.1], { n: 8, seg: 4, w: x => [u, l, smooth(0.8, 1.15, x)], col: (a, v) => (v > 0.4 && v < 0.62 ? PD : skin) }); k.ball(arr(L.knee), 0.112, { nu: 8, nv: 6, w: l, col: P });
    const M = V(0, 0, 0).lerpVectors(L.knee, V(...A), 0.45).add(V(s * 0.05, 0.03, 0)); k.loft([arr(L.knee), arr(M), A, [A[0], -0.02, A[2]]], [0.092, 0.075, 0.034, 0.012], { n: 7, seg: 8, w: x => [l, ft, smooth(1.5, 2.1, x)], col: (a, v) => (v > 0.5 ? tip : v > 0.4 ? CREAM : skin) });
  });
  // eyer, çapa, deniz süsleri
  drape(k, PI, 0.5, [[rr, ry - 0.03], [rr + 0.13, ry - 0.11], [1.31, 0.62], [1.38, 0.53], [1.39, 0.42], [1.37, 0.28]], [1.02, 0.98], P, { off: 0.045, nu: 21, tas: 9 });
  const back = a => Math.abs(wrap(a - PI)) < 0.6, front = a => Math.abs(wrap(a)) < 0.45;
  for (let i = 0; i < 13 + tier * 5; i++) { const a = k.r() * TAU; if (back(a)) continue; const p = pt(a, 0.35 + k.r() * 0.55, 0.03), s = 0.035 + k.r() * 0.03; k.loft([p, add(p, [Math.sin(a) * s, s * 1.3, Math.cos(a) * s])], [s, s * 0.55], { n: 7, seg: 1, w: b, col: (u, v, m, n) => (n[1] > 0.8 ? tip : CREAM) }); }
  { const a = 1.02, p = pt(a, 0.75, 0.05), T = [Math.cos(a), 0, -Math.sin(a)], c = add(p, [0, -0.17, 0]), W = [b, dg, 0.5], q = (x, y) => add(add(c, T, x), [Math.sin(a) * 0.03, y, Math.cos(a) * 0.03]); const an = C('#6c6f8c'); // çapa
    k.loft([q(0, 0.2), q(0, 0), q(0, -0.2)], [0.02, 0.022, 0.026], { n: 5, seg: 4, w: W, col: an }); k.loft([q(-0.1, 0.12), q(0.1, 0.12)], [0.018, 0.018], { n: 5, seg: 2, w: W, col: WOOD }); k.loft([q(-0.16, -0.06), q(-0.12, -0.17), q(0, -0.22), q(0.12, -0.17), q(0.16, -0.06)], [0.006, 0.024, 0.03, 0.024, 0.006], { n: 5, seg: 10, w: W, col: an }); }
  { const a = -1.05, p = pt(a, 0.55, 0.045), o = [Math.sin(a) * 0.8, 0.6, Math.cos(a) * 0.8]; for (let i = 0; i < 5; i++) { const t = i / 5 * TAU, T = [Math.cos(a), 0, -Math.sin(a)], U = nrm(cross(o, T)); k.loft([p, add(add(p, T, Math.sin(t) * 0.09), U, Math.cos(t) * 0.09), add(add(p, T, Math.sin(t) * 0.16), U, Math.cos(t) * 0.16)], [0.045, 0.034, 0.012], { n: 5, seg: 4, w: b, col: C('#ff9d5c') }); } } // denizyıldızı
  const coral = (p, s, c) => { for (const [x, z, h] of [[0, 0, 1], [0.35, 0.1, 0.75], [-0.35, -0.05, 0.8], [0.08, 0.35, 0.6]]) k.loft([p, add(p, [x * s * 0.6, h * s * 0.55, z * s * 0.6]), add(p, [x * s, h * s, z * s])], [s * 0.1, s * 0.08, s * 0.06], { n: 5, seg: 4, w: b, col: (u, v) => mix(c, CREAM, v * 0.5) }); };
  coral(pt(-0.7, 0.55), 0.2, C('#ff8fa3')); coral(pt(2.3, 0.6), 0.17, C('#ffb58a'));
  vines(k, S, [[rr + 0.01, ry - 0.02], ...prof.map(q => [q[0] + 0.05, q[1]]), [1.42, 0.45], [1.4, 0.3]], [1.04, 0.99], 5 + tier * 4, 2, a => back(a) || front(a));
  if (tier) { coral(pt(0.68, 0.55), 0.24, C('#c98bff')); coral(pt(-2.35, 0.55), 0.24, C('#ff8fa3')); mushroom(k, pt(1.75, 0.6), 0.14, TURQ, b); }
  if (tier > 1) { [[-1.5, 0.27], [1.5, 0.25]].forEach(([a, s]) => crystals(k, pt(a, 0.6), [Math.sin(a), 0, Math.cos(a)], s, C('#ff9fc0'), b)); coral(pt(-1.9, 0.55), 0.34, C('#ffb58a')); coral(pt(1.95, 0.55), 0.32, C('#ff8fa3')); }
  if (tier > 2) { [[-0.55, 0.3], [0.5, 0.28], [2.45, 0.3], [-2.4, 0.3]].forEach(([a, s]) => crystals(k, pt(a, 0.6), [Math.sin(a), 0, Math.cos(a)], s, TURQ, b)); for (let i = -2; i <= 2; i++) k.geo(CONE5, [i * 0.09, 0.78 - Math.abs(i) * 0.02, 1.24], [0.25, 0, -i * 0.12], [0.035, 0.15 - Math.abs(i) * 0.025, 0.035], GOLD, hd); }
  stars(k, 'head', [0, 1.55, 1.3], 0.5, 0.095);
  return { neck: [], stride: [0.62, 0.95], duty: [0.55, 0.5], lift: 0.16, reach: 0.34, foot: 0.09, eat: [0, 0, 0.12], roll: 0.9, bob: 0.012, crab: 1 };
}

// ---------- MAMUT ----------
function mammoth(k, S, P) {
  core(k); const { rr, ry, tier } = S, b = k.B.body, PD = mix(P, NIGHT, 0.35), F1 = C('#8a5348'), F2 = C('#b87556'), F3 = C('#dfa875'), skin = C('#b98474'), ivory = C('#fff0d2');
  terrace(k, S, P, F1);
  const fur = (u, v, m, n) => { const q = noise(m[0] * 7, m[1] * 5, m[2] * 7); return mix(q > 0.5 ? F2 : F1, F3, clamp(n[1] * 0.25 + q * 0.15, 0, 1)); };
  const prof = [[rr - 0.03, ry - 0.08], [rr + 0.07, 0.68], [1.13, 0.54], [1.0, 0.42], [0.6, 0.35], [0, 0.33]], f = along(prof), sc = [0.98, 1.06];
  k.grid(52, 10, (u, v) => { const [r, y] = f(v), a = u * TAU, n = noise(Math.sin(a) * 4 + 9, y * 6, Math.cos(a) * 4 + 9) * 0.04; return [Math.sin(a) * (r + n) * sc[0], y, Math.cos(a) * (r + n) * sc[1]]; }, { w: b, ctr: [0, 0.55, 0], col: fur });
  // kürk tutamları
  const tuft = (p, d, len, w, col, bo) => { const e = add(p, d, len * 0.5), t = add(add(p, d, len), [0, -len * 0.18, 0]); k.loft([p, e, t], [[w, w * 0.45], [w * 0.85, w * 0.4], [0.004, 0.004]], { n: 4, seg: 2, w: bo, up: [d[0], 0.01, d[2]], col: (u, v) => mix(col, F3, v * 0.6) }); };
  for (const [v, n, len, o] of [[0.12, 40, 0.24, 0.0], [0.26, 38, 0.26, 0.03], [0.42, 34, 0.24, 0.02]]) for (let i = 0; i < n; i++) { const a = (i + (n % 4) * 0.25 + k.r() * 0.4) / n * TAU, [r, y] = f(v); if (Math.abs(Math.abs(wrap(a)) - PI / 2) < 0.5 && v < 0.3) continue; tuft([Math.sin(a) * (r + o) * sc[0], y, Math.cos(a) * (r + o) * sc[1]], nrm([Math.sin(a) * 0.32, -1, Math.cos(a) * 0.32]), len * (0.8 + k.r() * 0.4), 0.075, k.r() > 0.5 ? F1 : F2, [b, k.B.dang, 0.15]); }
  for (const s of [-1, 1]) drape(k, s * PI / 2, 0.62, [[rr, ry - 0.03], [rr + 0.09, ry - 0.09], [1.2, 0.62], [1.2, 0.48], [1.17, 0.34], [1.15, 0.24]], [1.0, 1.04], P, { off: 0.05, nu: 21, tas: 9 });
  drape(k, PI, 0.36, [[rr, ry - 0.03], [rr + 0.09, ry - 0.09], [1.2, 0.62], [1.2, 0.5], [1.18, 0.4]], [1.0, 1.05], P, { off: 0.06, nu: 21, nv: 11, tas: 7 });
  // baş
  const n1 = k.bone('neck1', 'body', [0, 0.62, 0.98]), n2 = k.bone('neck2', 'neck1', [0, 0.74, 1.2]), hd = k.bone('head', 'neck2', [0, 0.86, 1.34]), jw = k.bone('jaw', 'head', [0, 0.72, 1.6]);
  k.loft([[0, 0.45, 0.8], [0, 0.56, 1.14], [0, 0.84, 1.42]], [[0.46, 0.24], [0.44, 0.27], [0.38, 0.32]], { n: 16, seg: 7, w: s => chain(n1, n2, hd)(s * 1.4), col: fur });
  const hs = (u, v, m, n) => (m[1] > 1.2 + noise(m[0] * 9, 1, m[2] * 9) * 0.12 ? fur(u, v, m, n) : mix(F2, skin, smooth(1.55, 1.85, m[2])));
  k.ball([0, 1.02, 1.6], [0.43, 0.44, 0.38], { nu: 20, nv: 14, w: hd, def: ([x, y, z]) => [x * (y > 0 ? 1 - y * 0.18 : 1 + y * 0.18), y * (y > 0 ? 1.08 : 1), z * (y > 0.3 ? 0.92 : 1)], col: hs });
  // tepe perçemi
  for (let i = 0; i < 26; i++) { const a = k.r() * TAU, r = Math.sqrt(k.r()) * 0.24, d = nrm([Math.sin(a) * 1.0, 0.35 - r, Math.cos(a) * 1.0 + 0.25]); tuft([Math.sin(a) * r, 1.47 - r * r * 1.3, 1.56 + Math.cos(a) * r * 0.9], d, 0.17 + k.r() * 0.1, 0.06, k.r() > 0.4 ? F1 : F2, hd); }
  k.ball([0, 0.69, 1.68], [0.17, 0.09, 0.2], { nu: 12, nv: 7, w: jw, col: (u, v) => (v < 0.35 ? MOUTH : skin) }); for (let i = 0; i < 7; i++) tuft([(i - 3) * 0.045, 0.65, 1.72 - Math.abs(i - 3) * 0.02], [0, -1, 0.1], 0.2 - Math.abs(i - 3) * 0.02, 0.045, F1, jw);
  k.eyes = [-1, 1].map((s, i) => { const c = [s * 0.275, 1.07, 1.855]; k.ball(add(c, [-s * 0.02, 0, -0.04]), [0.115, 0.12, 0.09], { nu: 12, nv: 8, w: hd, col: skin }); return eye(k, i, 'head', c, 0.1, [s * 0.5, 0.02, 1], C('#7fb0d8'), F2); });
  [-1, 1].forEach((s, i) => { const br = k.bone('brow' + i, 'head', [s * 0.25, 1.21, 1.88]); for (let j = 0; j < 5; j++) tuft([s * (0.13 + j * 0.06), 1.205 + Math.sin(j / 4 * PI) * 0.03, 1.915 - j * 0.028], nrm([s * 0.75, 0.12, 0.45]), 0.12, 0.035, F1, br); k.ball([s * 0.31, 0.92, 1.84], [0.06, 0.035, 0.03], { nu: 8, nv: 5, w: hd, col: ROSE, rot: [0, s * 0.6, 0] }); });
  // kulaklar
  k.ears = [-1, 1].map((s, i) => { const e = k.bone('ear' + i, 'head', [s * 0.38, 1.12, 1.5]); const P2 = (u, v, z) => { const a = u * TAU, r = v; return [s * (0.36 + r * (0.2 + Math.sin(a) * 0.2)), 1.06 + Math.cos(a) * r * 0.27 - 0.03 * r, 1.48 - r * (0.1 + Math.sin(a) * 0.09) + z * (1 - r * r) * 0.05]; };
    k.grid(14, 3, (u, v) => P2(u, v, 1), { w: e, ctr: [s * 0.55, 1.05, 1.2], col: (u, v) => (v > 0.7 ? F2 : C('#e0a08c')) }); k.grid(14, 3, (u, v) => P2(u, v, -1), { w: e, ctr: [s * 0.5, 1.05, 1.9], col: fur }); for (let j = 0; j < 5; j++) tuft(P2(0.12 + j * 0.09, 0.92, 0), nrm([s * 0.5, -0.8, 0]), 0.13, 0.045, F1, e); return e; });
  // hortum
  const tp = [[0, 0.98, 1.88], [0, 0.82, 2.06], [0, 0.63, 2.16], [0, 0.45, 2.2], [0, 0.28, 2.22], [0, 0.15, 2.3], [0, 0.12, 2.43]], tb = []; for (let i = 0; i < 6; i++) tb.push(k.bone('tr' + i, i ? 'tr' + (i - 1) : 'head', tp[i])); k.trunk = tb;
  k.loft(tp, [0.2, 0.165, 0.135, 0.115, 0.1, 0.09, 0.085], { n: 12, seg: 26, w: chain(...tb), shape: (a, s) => 1 + Math.sin(s * 13) * 0.035, col: (u, v, m, n) => (v > 0.985 ? MOUTH : mix(mix(F2, skin, smooth(0, 0.25, v)), C('#e0b09c'), clamp(n[2] * -0.3 + noise(m[0] * 9, m[1] * 14, 3) * 0.3, 0, 0.6))) });
  // dişler
  const g = 1 + tier * 0.1; for (const s of [-1, 1]) { const T = [[s * 0.21, 0.82, 1.78], [s * 0.35, 0.6, 1.98], [s * 0.46, 0.45, 2.22], [s * 0.45, 0.46, 2.5], [s * 0.33, 0.64, 2.68], [s * 0.2, 0.84, 2.7]].map((p, i) => add([s * 0.21, 0.82, 1.78], add(p, [s * 0.21, 0.82, 1.78], -1), i ? g : 1));
    k.loft(T, [0.085, 0.085, 0.078, 0.066, 0.045, 0.008], { n: 9, seg: 18, w: hd, col: (u, v) => (v < 0.06 ? skin : (tier && v > 0.3 && v < 0.37) || (tier > 1 && v > 0.5 && v < 0.56) || (tier > 2 && v > 0.9) ? GOLD : mix(C('#e8c592'), ivory, clamp(v * 1.8, 0, 1))) }); if (tier > 1) { const p = T[2]; k.geo(ICO0, add(p, [s * 0.02, -0.16, 0]), null, [0.035, 0.05, 0.035], fac(P), hd, { glow: 1 }); k.loft([add(p, [0, -0.05, 0]), add(p, [s * 0.02, -0.14, 0])], [0.01, 0.01], { n: 4, seg: 1, w: hd, col: GOLD }); } }
  // alınlık
  k.grid(8, 5, (u, v) => { const x = (u - 0.5) * lerp(0.36, 0.05, v * v), y = 1.44 - v * 0.36; return [x, y, 1.6 + 0.4 * Math.sqrt(Math.max(0, 1 - ((y - 1.0) / 0.5) ** 2)) - x * x * 1.0 + 0.02]; }, { dbl: 1, w: hd, j: 0.04, col: (u, v) => { const e = Math.min(u, 1 - u); return e < 0.13 || v < 0.2 ? GOLD : Math.abs(u - 0.5) + Math.abs(v - 0.5) * 0.9 < 0.2 ? CREAM : P; } }); k.geo(ICO0, [0, 1.09, 2.03], null, [0.035, 0.045, 0.03], fac(TURQ), hd, { glow: 1 });
  // boyun kuşağı + çan
  k.loft([0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => { const a = i / 8 * TAU; return [Math.sin(a) * 0.475, 0.6 + Math.cos(a) * 0.285, 1.19 - Math.cos(a) * 0.1]; }), Array(9).fill(0.045), { n: 6, seg: 24, w: n1, col: P }); bell(k, [0, 0.33, 1.34], 0.15, n1);
  // bacaklar
  [[1, 1, 0.25], [-1, 1, 0.75], [1, -1, 0], [-1, -1, 0.5]].forEach(([sx, sz, ph], i) => {
    const L = leg(k, i, [sx * 0.74, 0.5, sz * 0.8], [sx * 0.84, sz * 0.92], 0.14, 0.3, 0.3, [sx * 0.25, 0, sz > 0 ? 1 : -1], ph), A = [L.home.x, 0.14, L.home.z], [u, l, ft] = L.bones;
    k.loft([arr(L.hip), arr(L.knee), A, [A[0], 0.0, A[2]]], [0.26, 0.25, 0.235, 0.265], { n: 12, seg: 10, w: chain(u, l, ft), col: (a, v, m, n) => (v > 0.8 ? skin : fur(a, v, m, n)) });
    for (let j = 0; j < 13; j++) { const a = j / 13 * TAU; tuft([A[0] + Math.sin(a) * 0.215, 0.26, A[2] + Math.cos(a) * 0.215], nrm([Math.sin(a) * 0.4, -1, Math.cos(a) * 0.4]), 0.16, 0.06, j % 2 ? F1 : F2, [l, ft, 0.6]); }
    for (let j = -1; j <= 1; j++) k.ball([A[0] + j * 0.13, 0.045, A[2] + 0.245 - Math.abs(j) * 0.04], [0.06, 0.06, 0.045], { nu: 7, nv: 5, w: ft, col: ivory });
  });
  const t1 = k.bone('tail1', 'body', [0, 0.6, -1.2]), t2 = k.bone('tail2', 'tail1', [0, 0.45, -1.44]); k.loft([[0, 0.62, -1.2], [0, 0.56, -1.4], [0, 0.4, -1.45]], [0.06, 0.045, 0.03], { n: 6, seg: 6, w: chain(t1, t2), col: F2 }); for (let i = 0; i < 6; i++) tuft([Math.sin(i) * 0.02, 0.41, -1.45 + Math.cos(i) * 0.02], nrm([Math.sin(i) * 0.25, -1, Math.cos(i) * 0.25]), 0.17, 0.04, F1, t2);
  const at = (a, o = 0.03) => [Math.sin(a) * (rr + o) * sc[0], ry - 0.1, Math.cos(a) * (rr + o) * sc[1]], side = a => Math.abs(Math.abs(wrap(a)) - PI / 2) < 0.66 || Math.abs(wrap(a - PI)) < 0.4;
  for (let i = 0; i < 8 + tier * 6; i++) { const a = k.r() * TAU; if (!side(a)) moss(k, at(a, 0.05), 0.07, b); } vines(k, S, [[rr + 0.02, ry - 0.02], [rr + 0.13, ry - 0.13], [1.24, 0.58], [1.22, 0.35], [1.2, 0.2]], sc, 5 + tier * 5, 3, a => side(a) || Math.abs(wrap(a)) < 0.4);
  if (tier) [[0.72, 0.15], [-0.78, 0.13], [2.6, 0.16], [-2.6, 0.13]].forEach(([a, s], i) => mushroom(k, at(a, 0.07), s, i % 2 ? C('#9b6bff') : ROSE, b));
  if (tier > 1) [[0.85, 0.3], [-0.9, 0.26], [2.5, 0.27], [-2.5, 0.29]].forEach(([a, s], i) => (i % 2 ? crystals(k, at(a, 0.06), [Math.sin(a), 0, Math.cos(a)], s, C('#9fe3ff'), b) : tree(k, at(a, 0.09), s, b, PINE)));
  if (tier > 2) { [[0.58, 0.34], [-0.6, 0.34], [2.62, 0.38], [-2.36, 0.38]].forEach(([a, s]) => crystals(k, at(a, 0.06), [Math.sin(a), 0, Math.cos(a)], s * 0.8, VIOLET, b)); for (let i = -2; i <= 2; i++) k.geo(CONE5, [i * 0.095, 1.53 - i * i * 0.015, 1.78 - i * i * 0.02], [0.3, 0, -i * 0.15], [0.04, 0.2 - Math.abs(i) * 0.03, 0.04], GOLD, hd); }
  stars(k, 'head', [0, 1.72, 1.65], 0.48, 0.1);
  return { neck: [n1, n2], stride: [0.82, 1.2], duty: [0.68, 0.55], lift: 0.17, reach: 0.33, foot: 0.27, eat: [0.16, 0.12, 0.12], roll: 1.7, bob: 0.02, roar: 0.42 };
}

// ---------- SALYANGOZ ----------
function snail(k, S, P) {
  core(k); const { rr, ry, tier } = S, b = k.B.body, PL = mix(P, CREAM, 0.5), PD = mix(P, NIGHT, 0.35), skin = C('#f2c9a5'), skinD = C('#d38f8c'), belly = C('#ffe9cd'), lip = C('#fff1dc');
  terrace(k, S, P, C('#c99a78'));
  const prof = [[rr - 0.03, ry - 0.08], [rr + 0.09, ry - 0.14], [1.2, 0.58], [1.17, 0.42], [1.0, 0.27], [0.6, 0.2]], f = along(prof), sc = [0.98, 1.04];
  // boğumlu, çizgili kabuk
  const NR = 22; k.grid(NR * 4, 11, (u, v) => { const [r, y] = f(v), a = u * TAU - v * 0.35, t = Math.sin(fr(u * NR) * PI) * 0.045 * Math.sin(clamp(v * 1.3, 0, 1) * PI); return [Math.sin(a) * (r + t) * sc[0], y, Math.cos(a) * (r + t) * sc[1]]; }, { w: b, ctr: [0, 0.5, 0], col: (u, v) => { const i = Math.floor(u * NR) % 2, e = fr(u * NR); return e < 0.13 || e > 0.87 ? PD : v > 0.72 ? mix(i ? P : CREAM, SOIL, 0.35) : i ? P : mix(CREAM, C('#ffd9a8'), v); } });
  // yanlarda helezon
  for (const s of [-1, 1]) {
    const cx = s * 1.12, cy = 0.55, cz = -0.12, T = 2.6, pts = [], rad = [], N = 26; for (let i = 0; i <= N; i++) { const t = i / N, a = t * TAU * T + 0.4, r = 0.03 + 0.36 * t ** 1.25, w = 0.045 + 0.062 * t; pts.push([cx + s * (0.2 - 0.2 * t * t), cy + Math.sin(a) * r * 0.82, cz + Math.cos(a) * r]); rad.push([w * 1.25, w * 1.1]); }
    k.loft(pts, rad, { n: 8, seg: 78, w: b, up: [1, 0, 0], col: (u, v) => { const q = v * 26 * 1; return Math.floor(q) % 2 ? P : Math.floor(q / 2) % 2 ? CREAM : PL; } }); k.ball([cx + s * 0.03, cy, cz], [0.2, 0.33, 0.4], { nu: 14, nv: 8, w: b, col: PD }); k.geo(ICO1, [cx + s * 0.235, cy, cz], null, 0.055, GOLD, b);
  }
  // kabuk ağzı
  k.loft([-1, -0.7, -0.35, 0, 0.35, 0.7, 1].map(t => { const a = t * 2.0, x = Math.sin(a) * 0.6, y = 0.41 + Math.cos(a) * 0.24; return [x, y, Math.sqrt((y > 0.42 ? 1.19 : lerp(1.0, 1.17, (y - 0.27) / 0.15)) ** 2 - x * x) * 1.04 - 0.01]; }), [0.05, 0.075, 0.085, 0.085, 0.085, 0.075, 0.05], { n: 8, seg: 20, w: b, col: (u, v) => (Math.floor(v * 18) % 2 ? lip : C('#ffd3a3')) });
  // ayak (sürünen taban)
  const Z = [1.42, 0.98, 0.54, 0.1, -0.36, -0.84, -1.32, -1.78], sp = Z.map((z, i) => k.bone('sp' + i, null, [0, 0, z])); k.spine = sp; k.spineZ = Z;
  const wd = [0.42, 0.66, 0.84, 0.92, 0.88, 0.7, 0.42, 0.12], ht = [0.26, 0.3, 0.32, 0.32, 0.31, 0.28, 0.2, 0.07];
  const ws = z => { let i = 0; while (i < Z.length - 2 && z < Z[i + 1]) i++; return [sp[i], sp[i + 1], clamp((Z[i] - z) / (Z[i] - Z[i + 1]), 0, 1)]; };
  k.grid(22, 44, (u, v) => { const s = v * 7, i = Math.min(6, Math.floor(s)), g = s - i, e = Math.sin(clamp(v * 12, 0, 1) * PI / 2) * Math.sin(clamp((1 - v) * 9, 0.02, 1) * PI / 2), w = lerp(wd[i], wd[i + 1], g) * e, h = lerp(ht[i], ht[i + 1], g) * e, z = lerp(1.62, -1.98, v), a = u * PI, c = Math.cos(a), q = Math.sin(a), fl = Math.abs(c) ** 6 * (1 + Math.sin(v * 95) * 0.5) * 0.09 * e; return [c * w + Math.sign(c) * fl, 0.015 + Math.max(0, q) ** 0.62 * h, z]; },
    { w: (u, v, p) => ws(p[2]), ctr: (u, v) => [0, 0.05, lerp(1.62, -1.98, v) * 0.97], col: (u, v, m) => { const q = noise(m[0] * 7, 2, m[2] * 7), e = Math.min(u, 1 - u); return e < 0.06 ? C('#f7a9a0') : e < 0.12 ? belly : mix(mix(skin, belly, q * 0.4), skinD, smooth(0.5, 0.72, q) * 0.8); } });
  // boyun, baş
  const n1 = k.bone('neck1', 'sp1', [0, 0.26, 1.18]), n2 = k.bone('neck2', 'neck1', [0, 0.52, 1.5]), hd = k.bone('head', 'neck2', [0, 0.8, 1.66]), jw = k.bone('jaw', 'head', [0, 0.84, 1.76]);
  const sk = (u, v, m, n) => { const q = noise(m[0] * 9, m[1] * 9, m[2] * 9); return n[2] > 0.35 && m[1] < 0.85 ? belly : mix(skin, skinD, smooth(0.5, 0.75, q) * 0.7); };
  k.loft([[0, 0.12, 0.98], [0, 0.3, 1.3], [0, 0.58, 1.54], [0, 0.84, 1.68]], [[0.46, 0.27], [0.36, 0.28], [0.28, 0.25], [0.27, 0.25]], { n: 14, seg: 11, w: s => (s < 0.8 ? [sp[1], n1, smooth(0.2, 0.8, s)] : chain(n1, n2, hd)(s - 0.5)), col: sk });
  k.ball([0, 0.96, 1.78], [0.33, 0.29, 0.34], { nu: 18, nv: 12, w: hd, def: cut(0, -0.3, 0), col: (u, v, m, n) => (n[1] < -0.93 ? MOUTH : sk(u, v, [m[0], 1, m[2]], n)) }); k.ball([0, 0.95, 1.77], [0.31, 0.25, 0.32], { nu: 16, nv: 9, w: jw, ctr: [0, 0.82, 1.77], def: cut(1, -0.27, 0), col: (u, v, m, n) => (n[1] > 0.93 ? MOUTH : belly) }); k.ball([0, 0.875, 1.88], [0.15, 0.03, 0.16], { nu: 9, nv: 5, w: jw, col: TONGUE });
  k.loft([-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map(t => [Math.sin(t * 1.05) * 0.335, 0.875 + t ** 4 * 0.07, 1.78 + Math.cos(t * 1.05) * 0.335]), [0.008, 0.013, 0.015, 0.016, 0.015, 0.013, 0.008], { n: 5, seg: 16, w: hd, col: MOUTH });
  for (const s of [-1, 1]) { k.ball([s * 0.235, 0.97, 2.0], [0.055, 0.045, 0.04], { nu: 8, nv: 6, w: hd, col: C('#ff9d94') }); k.ball([s * 0.045, 1.0, 2.115], [0.013, 0.016, 0.01], { nu: 5, nv: 4, w: hd, col: skinD }); }
  k.feel = [-1, 1].map((s, i) => { const e = k.bone('feel' + i, 'head', [s * 0.16, 0.93, 2.03]); k.loft([[s * 0.17, 0.92, 2.0], [s * 0.2, 0.82, 2.1], [s * 0.23, 0.74, 2.12]], [0.045, 0.033, 0.028], { n: 7, seg: 6, w: e, col: skinD }); k.ball([s * 0.235, 0.72, 2.12], 0.042, { nu: 7, nv: 5, w: e, col: ROSE }); return e; });
  k.eyes = [-1, 1].map((s, i) => { const s1 = k.bone('stalk' + i, 'head', [s * 0.14, 1.16, 1.78]), s2 = k.bone('stalkb' + i, 'stalk' + i, [s * 0.22, 1.38, 1.83]), c = [s * 0.3, 1.66, 1.9]; k.loft([[s * 0.13, 1.1, 1.76], [s * 0.2, 1.34, 1.82], [s * 0.29, 1.58, 1.87]], [0.085, 0.056, 0.062], { n: 9, seg: 9, w: q => chain(s1, s2)(q), col: (u, v) => (v > 0.45 && v < 0.55 ? skinD : v > 0.68 && v < 0.76 ? P : skin) }); k.ball(add(c, [0, -0.015, -0.045]), 0.155, { nu: 12, nv: 8, w: s2, col: skin }); return eye(k, i, 'stalkb' + i, c, 0.15, [s * 0.14, 0.02, 1], C('#8a62c9'), skin); });
  [-1, 1].forEach((s, i) => { const br = k.bone('brow' + i, 'stalkb' + i, [s * 0.3, 1.84, 1.93]); k.loft([[s * 0.19, 1.835, 1.96], [s * 0.3, 1.87, 1.965], [s * 0.41, 1.835, 1.93]], [0.01, 0.022, 0.008], { n: 5, seg: 6, w: br, col: C('#8a4f63') }); });
  // boyunda atkı + çan
  k.loft([0, 1, 2, 3, 4, 5, 6, 7, 8].map(t => { const a = t / 8 * TAU; return [Math.sin(a) * 0.31, 0.55 - Math.cos(a) * 0.1, 1.52 + Math.cos(a) * 0.27]; }), Array(9).fill(0.052), { n: 7, seg: 20, w: n2, col: (u, v) => (Math.floor(v * 20) % 4 === 0 ? CREAM : P) }); bell(k, [0, 0.42, 1.83], 0.15, n2);
  drape(k, PI, 0.42, [[rr, ry - 0.03], [rr + 0.12, ry - 0.11], [1.24, 0.6], [1.26, 0.48], [1.25, 0.38]], sc, P, { off: 0.045 });
  const at = (a, v, o = 0.02) => { const [r, y] = f(v); return [Math.sin(a) * (r + o) * sc[0], y, Math.cos(a) * (r + o) * sc[1]]; }, bad = a => Math.abs(wrap(a - PI)) < 0.5 || Math.abs(wrap(a)) < 0.5 || Math.abs(Math.abs(wrap(a)) - PI / 2 - 0.1) < 0.4;
  vines(k, S, [[rr + 0.01, ry - 0.02], [rr + 0.13, ry - 0.13], [1.25, 0.6], [1.24, 0.42], [1.2, 0.25]], sc, 6 + tier * 4, 4, a => Math.abs(wrap(a - PI)) < 0.5 || Math.abs(wrap(a)) < 0.5); for (let i = 0; i < 9 + tier * 6; i++) { const a = k.r() * TAU; if (!bad(a)) moss(k, at(a, 0.2 + k.r() * 0.15), 0.06, b); }
  [[0.75, 0.13], [-2.45, 0.12]].forEach(([a, s]) => mushroom(k, at(a, 0.22), s, ROSE, b));
  if (tier) [[-0.72, 0.18], [2.5, 0.19], [0.95, 0.14], [-2.25, 0.14]].forEach(([a, s], i) => mushroom(k, at(a, 0.22), s, i % 2 ? C('#9b6bff') : C('#ff9d5c'), b));
  if (tier > 1) { [[0.6, 0.27], [-2.6, 0.28]].forEach(([a, s]) => crystals(k, at(a, 0.22), [Math.sin(a), 0, Math.cos(a)], s, VIOLET, b)); [[-0.95, 0.3], [2.25, 0.32]].forEach(([a, s]) => tree(k, at(a, 0.22), s, b, C('#d9828f'))); k.loft([-1, -0.5, 0, 0.5, 1].map(t => [Math.sin(t * 1.3) * 0.27, 1.17 + Math.cos(t * 1.3) * 0.06, 1.75]), [0.018, 0.024, 0.028, 0.024, 0.018], { n: 5, seg: 10, w: hd, col: GOLD }); }
  if (tier > 2) { [[1.05, 0.3], [-0.55, 0.3], [2.65, 0.3], [-2.1, 0.3]].forEach(([a, s]) => crystals(k, at(a, 0.22), [Math.sin(a), 0, Math.cos(a)], s, TURQ, b)); for (let i = -1; i <= 1; i++) crystal(k, [i * 0.1, 1.24, 1.78], [i * 0.4, 1, 0.1], 0.24 - Math.abs(i) * 0.07, VIOLET, hd); }
  stars(k, 'head', [0, 2.0, 1.85], 0.5, 0.1);
  return { neck: [n1, n2], stride: [1, 1], duty: [0.6, 0.6], lift: 0, reach: 0, foot: 0.4, eat: [0.38, 0.42, 0.1], roll: 0.6, bob: 0.012, snail: 1, roar: 0.3 };
}
const MAKE = { kaplumbaga: turtle, yengec: crab, mamut: mammoth, salyangoz: snail };

const matMain = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), matGlow = new THREE.MeshBasicMaterial({ vertexColors: true });
const POKE = { ram: 0.75, hit: 0.9, honk: 1.5, grow: 2.0, happy: 1.6 };
const X = V(1, 0, 0), Y = V(0, 1, 0), Q = () => new THREE.Quaternion(), q1 = Q(), q2 = Q(), v1 = V(0, 0, 0), v2 = V(0, 0, 0), v3 = V(0, 0, 0), eu = new THREE.Euler();
const FLAT = () => null, TRAIL = 40;

export function createBeast({ species = 'kaplumbaga', color = '#ff6b4a', level = 1, portre = false } = {}) {
  const group = new THREE.Group(), rig = new THREE.Group(), deck = new THREE.Group(), P = C(color); group.add(rig, deck); group.name = 'yaratik-' + species;
  let info, kit, bones = [], skel, mesh, glow, legs = [], lvl = level, S = LEVELS[level - 1].shellR, from = S, to = S, gT = 1, off = [];
  const st = { t: Math.random() * 50, first: true, px: 0, pz: 0, ph: 0, vx: 0, vz: 0, yr: 0, phase: 0, run: 0, walk: 0, gy: 0, tp: 0, tr: 0, blink: 1 + Math.random() * 3, look: 0, lookT: 0, lx: 0, ly: 0, dgx: 0, dgz: 0, dvx: 0, dvz: 0, harv: 0, stun: 0, mv: 0, honkWas: false, wave: 0, clack: 0 };
  if (portre) Object.assign(st, { t: 3, blink: 99, lookT: 99, lx: 0.35 }); // göz kırpmadan poz verir
  const poke = {}, HB = {}; let trail = null;

  function rebuild(level) {
    kit = new Kit(); info = MAKE[species](kit, deckSpec(level), P); const gm = kit.geometry('main'), gg = kit.geometry('glow'), inv = [];
    if (!skel) bones = kit.bones.map(d => { const o = new THREE.Bone(); o.name = d.name; return o; });
    kit.bones.forEach((d, i) => { const o = bones[i], p = d.parent < 0 ? [0, 0, 0] : kit.bones[d.parent].p; if (!skel) (d.parent < 0 ? rig : bones[d.parent]).add(o); off[i] = V(d.p[0] - p[0], d.p[1] - p[1], d.p[2] - p[2]); o.position.copy(off[i]); inv.push(new THREE.Matrix4().makeTranslation(-d.p[0], -d.p[1], -d.p[2])); HB[d.name] = o; });
    if (!skel) {
      skel = new THREE.Skeleton(bones, inv); mesh = new THREE.SkinnedMesh(gm, matMain); glow = new THREE.SkinnedMesh(gg, matGlow); mesh.castShadow = mesh.receiveShadow = true;
      for (const m of [mesh, glow]) { m.boundingSphere = new THREE.Sphere(V(0, 0.7, 0.2), 3); rig.add(m); m.bind(skel, new THREE.Matrix4()); }
    } else { mesh.geometry.dispose(); glow.geometry.dispose(); mesh.geometry = gm; glow.geometry = gg; skel.boneInverses = inv; }
    const old = legs; legs = (kit.legs || []).map((L, i) => Object.assign(L, { pos: old[i]?.pos || V(0, 0, 0), a0: old[i]?.a0 || V(0, 0, 0), yaw: old[i]?.yaw || 0, y0: old[i]?.y0 || 0, sw: old[i]?.sw ?? -1, dur: 0.3, rest: 9, lift: 0 }));
  }
  rebuild(level); rig.scale.setScalar(S);

  if (species === 'salyangoz') {
    const g = new THREE.BufferGeometry(), idx = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL * 9), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRAIL * 12), 4).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < TRAIL - 1; i++) for (const j of [0, 1]) { const a = i * 3 + j; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.frustumCulled = false; group.add(m); trail = { m, pts: Array.from({ length: TRAIL }, () => ({ x: 0, y: 0, z: 0, nx: 0, nz: 0, age: 99 })), n: 0, acc: 0, lx: 0, lz: 0 };
  }
  const H = (hf, x, z) => { const y = hf(x, z); return y == null ? group.position.y : y; };

  function resetFeet(hf) { const h = group.rotation.y, c = Math.cos(h), s = Math.sin(h); for (const L of legs) { const x = L.home.x * S, z = L.home.z * S; L.pos.set(group.position.x + x * c + z * s, 0, group.position.z - x * s + z * c); L.pos.y = H(hf, L.pos.x, L.pos.z); L.yaw = h; L.sw = -1; L.rest = 9; } }

  function feet(dt, hf, beast) {
    const h = group.rotation.y, sp = Math.hypot(st.vx, st.vz), eff = sp + Math.abs(st.yr) * S * 0.9, stride = lerp(info.stride[0], info.stride[1], st.run) * S, duty = lerp(info.duty[0], info.duty[1], st.run), moving = eff > S * 0.05;
    const freq = clamp(eff / stride, 0.35, info.crab ? 5 : 3), stance = duty / freq; if (moving) st.phase = fr(st.phase + freq * dt);
    let gy = 0, fz = 0, bz = 0, rx = 0, lx = 0, busy = 0; for (const L of legs) if (L.sw >= 0) busy++;
    const maxR = info.reach * S;
    for (const L of legs) {
      const rem = L.sw >= 0 ? (1 - L.sw) * L.dur : 0, lead = moving ? rem + stance * 0.5 : 0, hh = h + clamp(st.yr * lead, -0.5, 0.5), c = Math.cos(hh), s = Math.sin(hh), x = L.home.x * S, z = L.home.z * S;
      let ox = st.vx * stance * 0.5 * (moving ? 1 : 0), oz = st.vz * stance * 0.5 * (moving ? 1 : 0); const ol = Math.hypot(ox, oz); if (ol > maxR) { ox *= maxR / ol; oz *= maxR / ol; }
      const tx = group.position.x + st.vx * rem + ox + x * c + z * s, tz = group.position.z + st.vz * rem + oz - x * s + z * c;
      if (L.sw < 0) {
        L.rest += dt; const ph = fr(st.phase - L.phase), ex = L.pos.x - (tx - ox), ez = L.pos.z - (tz - oz), err = Math.hypot(ex, ez), far = err > maxR * 1.7;
        const go = moving ? (ph < (1 - duty) * 0.6 && L.rest > stance * 0.45) || (far && L.rest > 0.08) : busy < (info.crab ? 3 : 1) && (err > S * 0.1 || Math.abs(wrap(L.yaw - h)) > 0.3) && L.rest > 0.12;
        if (go) { L.sw = 0; busy++; L.a0.copy(L.pos); L.y0 = L.yaw; L.dur = moving ? clamp((1 - duty) / freq, 0.1, 0.9) : info.crab ? 0.16 : 0.42; }
      }
      if (L.sw >= 0) {
        L.sw += dt / L.dur; const u = Math.min(1, L.sw), e = u * u * (3 - 2 * u); L.pos.x = lerp(L.a0.x, tx, e); L.pos.z = lerp(L.a0.z, tz, e); L.yaw = L.y0 + wrap(hh - L.y0) * e;
        const g = H(hf, L.pos.x, L.pos.z); L.lift = Math.sin(Math.min(1, u * 1.02) * PI) ** 0.85 * info.lift * S * (1 + st.run * 0.4); L.pos.y = lerp(L.a0.y, g, e) + 0; if (L.pos.y < g) L.pos.y = g;
        if (L.sw >= 1) { L.sw = -1; L.rest = 0; L.lift = 0; L.pos.y = g; st.thud = (st.thud || 0) + (info.crab ? 0.1 : 0.5); if (beast.onStep) beast.onStep(L.pos.x, L.pos.z, info.foot * S); }
      }
      const y = L.pos.y - group.position.y; gy += y; if (L.home.z > 0) fz += y; else bz += y; if (L.home.x > 0) rx += y; else lx += y;
    }
    const n = legs.length, k = 1 - Math.exp(-dt * 5); st.gy += (gy / n - st.gy) * k; st.tp += (Math.atan2(bz - fz, n * S) - st.tp) * k; st.tr += (Math.atan2(rx - lx, n * S * 0.9) - st.tr) * k;
  }
  // bacak kemiklerini yerleştir (gövde hesaplandıktan sonra)
  function solveLegs() {
    const h = group.rotation.y, c = Math.cos(h), s = Math.sin(h), body = HB.body;
    for (const L of legs) {
      const dx = (L.pos.x - group.position.x) / S, dz = (L.pos.z - group.position.z) / S; v1.set(dx * c - dz * s, (L.pos.y + L.lift - group.position.y) / S + L.ankle, dx * s + dz * c);
      v2.copy(L.hip).sub(kit.bones[0]._p ||= V(...kit.bones[0].p)).applyQuaternion(body.quaternion).add(body.position); const d = v3.subVectors(v1, v2).length(), k = Math.max(1, d / ((L.a + L.b) * 0.985));
      knee(v2, v1, L.a * k, L.b * k, L.pole, v3); const [u, l, f] = L.bones; bones[u].position.copy(v2); bones[l].position.copy(v3); bones[f].position.copy(v1);
      _a.subVectors(v3, v2).normalize(); bones[u].quaternion.setFromUnitVectors(L.d1, _a); _a.subVectors(v1, v3).normalize(); bones[l].quaternion.setFromUnitVectors(L.d2, _a);
      const u01 = L.sw >= 0 ? L.sw : 0; eu.set(info.crab ? 0 : Math.sin(u01 * TAU) * 0.45, wrap(L.yaw - h), 0, 'YXZ'); bones[f].quaternion.setFromEuler(eu);
    }
  }
  function drawTrail(dt, hf) {
    const h = group.rotation.y, bx = group.position.x - Math.sin(h) * S * 1.3, bz = group.position.z - Math.cos(h) * S * 1.3, T = trail, step = S * 0.22, nx = Math.cos(h), nz = -Math.sin(h);
    const put = p => { p.x = bx; p.z = bz; p.y = H(hf, bx, bz); p.nx = nx; p.nz = nz; p.age = 0; };
    const all = T.pts[0].age > 90, far = Math.hypot(bx - T.lx, bz - T.lz) > step; if (far || all) { const last = T.pts.pop(); T.pts.unshift(last); T.lx = bx; T.lz = bz; } put(T.pts[0]); if (all) for (const p of T.pts) { put(p); p.age = 60; }
    const pos = T.m.geometry.attributes.position, col = T.m.geometry.attributes.color, w = S * 0.36;
    T.pts.forEach((p, i) => { p.age += dt; const f = 1 - i / (TRAIL - 1), a = 0.8 * Math.sqrt(f) * clamp(1 - p.age / 8, 0, 1), ww = w * (0.55 + 0.45 * f) * (1 + Math.sin(p.x * 0.5 + p.z * 0.45) * 0.12), sh = 0.5 + 0.5 * Math.sin(p.x * 0.21 + p.z * 0.19 + st.t * 2.2), pk = 0.5 + 0.5 * Math.sin(p.x * 0.13 - p.z * 0.11 + st.t * 0.9);
      for (let j = 0; j < 3; j++) { const s = j - 1; pos.setXYZ(i * 3 + j, p.x + p.nx * ww * s, p.y + 0.35, p.z + p.nz * ww * s); col.setXYZW(i * 3 + j, 0.5 + pk * 0.5, 0.92 - pk * 0.25 + sh * 0.08, 0.95, s ? 0 : a * (0.55 + sh * 0.45)); } });
    pos.needsUpdate = col.needsUpdate = true;
  }
  const rot = (n, x, y = 0, z = 0) => HB[n] && HB[n].rotation.set(x, y, z);

  const beast = {
    group, deck, onStep: null, get deckY() { return DECK * S; }, get level() { return lvl; },
    setLevel(l) { l = clamp(l | 0, 1, LEVELS.length); if (l === lvl) return; lvl = l; from = S; to = LEVELS[l - 1].shellR; gT = 0; rebuild(l); beast.poke('grow'); },
    poke(kind) { if (POKE[kind]) poke[kind] = POKE[kind]; },
    update(dt, s = {}, heightAt = FLAT) {
      dt = clamp(dt || 0, 0, 0.1); if (dt <= 0) return; const t = (st.t += dt), hf = heightAt || FLAT, k6 = 1 - Math.exp(-dt * 6), k3 = 1 - Math.exp(-dt * 3), k10 = 1 - Math.exp(-dt * 10);
      if (gT < 1) { gT = Math.min(1, gT + dt / 1.5); const e = gT >= 1 ? 1 : 1 - Math.pow(2, -9 * gT) * Math.cos(gT * 9.5); S = lerp(from, to, e); }
      rig.scale.setScalar(S);
      const gp = group.position, h = group.rotation.y, dx = gp.x - st.px, dz = gp.z - st.pz, dh = wrap(h - st.ph);
      if (st.first || Math.hypot(dx, dz) > 40 + S) { st.first = false; st.vx = st.vz = st.yr = st.gy = 0; resetFeet(hf); if (trail) for (const p of trail.pts) p.age = 99; }
      else { st.vx += (dx / dt - st.vx) * k10; st.vz += (dz / dt - st.vz) * k10; st.yr += (dh / dt - st.yr) * k10; }
      st.px = gp.x; st.pz = gp.z; st.ph = h;
      const sp = Math.hypot(st.vx, st.vz), stun = s.stun > 0 ? 1 : 0; st.run += ((s.boosting ? 1 : 0) - st.run) * k6; st.mv += (clamp(sp / 12, 0, 1) - st.mv) * k6; st.harv += ((s.harvesting && !stun ? 1 : 0) - st.harv) * k3; st.stun += (stun - st.stun) * k6;
      if (s.honk && !st.honkWas) beast.poke('honk'); st.honkWas = !!s.honk;
      const env = {}; for (const p in POKE) { if (poke[p] > 0) poke[p] = Math.max(0, poke[p] - dt); const u = poke[p] > 0 ? 1 - poke[p] / POKE[p] : 0; env[p] = u; }
      const honk = env.honk ? smooth(0, 0.18, env.honk) * (1 - smooth(0.72, 1, env.honk)) : 0, ram = env.ram ? (env.ram < 0.25 ? -smooth(0, 0.25, env.ram) * 0.45 : (1 - smooth(0.42, 1, env.ram)) * smooth(0.25, 0.4, env.ram)) : 0, joy = Math.max(env.grow ? Math.sin(env.grow * PI) : 0, env.happy ? Math.sin(env.happy * PI) : 0), hit = env.hit ? (1 - env.hit) ** 2 : 0;

      if (!info.snail) feet(dt, hf, beast); else {
        st.wave += dt * (0.5 + sp / S * 2.6 + Math.abs(st.yr)); const c = Math.cos(h), n = Math.sin(h), f = H(hf, gp.x + n * S, gp.z + c * S), b = H(hf, gp.x - n * S, gp.z - c * S), r = H(hf, gp.x + c * S, gp.z - n * S), l = H(hf, gp.x - c * S, gp.z + n * S), y = gp.y;
        st.gy += (((f + b + r + l) / 4 - y) * 0.8 - st.gy) * k6; st.tp += (Math.atan2(b - f, 2 * S) - st.tp) * k6; st.tr += (Math.atan2(r - l, 2 * S) - st.tr) * k6; st.phase = fr(st.phase + dt * sp / S * 0.45);
        st.acc = (st.acc || 0) + sp * dt; if (st.acc > S * 0.9) { st.acc = 0; if (beast.onStep) beast.onStep(gp.x - n * S * 1.2, gp.z - c * S * 1.2, info.foot * S * 0.6); }
      }
      // gövde: ağır salınım; toplam eğim en çok ~3 derece
      const ph = st.phase * TAU, D2 = PI / 180, body = HB.body; st.thud = (st.thud || 0) * Math.exp(-dt * 9);
      let rx = st.tp * 0.35 + Math.sin(ph * 2 + 0.6) * 0.55 * D2 * st.mv + st.run * 1.4 * D2 - honk * 1.8 * D2 + ram * 1.6 * D2 + st.harv * 1.0 * D2 + Math.sin(t * 9) * joy * 0.8 * D2;
      let rz = st.tr * 0.35 + Math.sin(ph) * info.roll * D2 * st.mv - st.yr * 0.9 * D2 + Math.sin(t * 38) * hit * 2.6 * D2 + Math.sin(t * 2.6) * st.stun * 1.6 * D2; const tl = Math.hypot(rx, rz), mx = 3 * D2; if (tl > mx) { rx *= mx / tl; rz *= mx / tl; }
      const ry = info.crab ? (Math.sin(t * 0.55) * 0.16 * st.mv + Math.sin(t * 3) * joy * 0.08) : Math.sin(ph) * 0.012 * st.mv, breathe = Math.sin(t * 1.35);
      eu.set(rx, ry, rz, 'YXZ'); body.quaternion.setFromEuler(eu);
      body.position.set(Math.sin(t * 43) * hit * 0.03 + Math.sin(ph) * 0.012 * st.mv, 0.5 + st.gy / S + breathe * 0.006 - Math.cos(ph * 2) * info.bob * st.mv * (1 + st.run * 0.5) - st.thud * 0.012 - st.run * 0.02 - st.stun * 0.03 - Math.max(0, -ram) * 0.05 + Math.abs(Math.sin(t * 6)) * joy * 0.07, ram * 0.2 + Math.sin(ph * 2) * 0.008 * st.mv);
      deck.position.set(0, DECK - 0.5, 0).applyQuaternion(body.quaternion).add(body.position).multiplyScalar(S); deck.quaternion.copy(body.quaternion);
      // sarkan şeyler: gövdenin gerisinden gelen yay
      const c = Math.cos(h), sn = Math.sin(h), lvx = st.vx * c - st.vz * sn, lvz = st.vx * sn + st.vz * c, gx = clamp(-lvx * 0.002 - rz * 2 + Math.sin(ph) * 0.03 * st.mv + Math.sin(t * 1.3) * 0.008, -0.12, 0.12), gz = clamp(-lvz * 0.0016 + Math.sin(ph * 2) * 0.02 * st.mv + Math.sin(t * 1.7) * 0.006, -0.12, 0.12);
      st.dvx += ((gx - st.dgx) * 60 - st.dvx * 5) * dt; st.dvz += ((gz - st.dgz) * 60 - st.dvz * 5) * dt; st.dgx += st.dvx * dt; st.dgz += st.dvz * dt; HB.dang.position.copy(off[1]); HB.dang.position.x += st.dgx; HB.dang.position.z += st.dgz;
      const fs = 3 + st.mv * 5, fa = 0.05 + st.mv * 0.03, droop = (1 - st.mv) * 0.09; HB.flag1.position.copy(off[2]); HB.flag1.position.x += Math.sin(t * fs) * fa; HB.flag1.position.y -= droop * 0.6; HB.flag2.position.copy(off[3]); HB.flag2.position.x += Math.sin(t * fs - 1.5) * fa * 1.5; HB.flag2.position.y -= droop * 1.8 - Math.sin(t * fs * 0.6) * 0.02; HB.flag2.position.z += droop * 1.3;

      // baş
      if ((st.lookT -= dt) < 0) { st.lookT = 1.4 + Math.random() * 3; st.lx = (Math.random() - 0.5) * 1.1; st.ly = (Math.random() - 0.5) * 0.35; }
      const calm = (1 - st.run * 0.8) * (1 - st.harv) * (1 - st.stun) * (1 - honk); st.look += ((st.lx * calm + clamp(st.yr, -1, 1) * 0.45) - st.look) * k3;
      const nod = Math.sin(ph * 2 - 0.7) * 0.05 * st.mv, dz1 = Math.sin(t * 2.7) * st.stun, dz2 = Math.cos(t * 2.7) * st.stun, chew = st.harv * Math.sin(t * 9), E = info.eat, low = st.harv * (0.92 + 0.08 * Math.sin(t * 1.8));
      if (info.neck.length) {
        rot('neck1', E[0] * low * 1.2 + st.run * 0.14 - honk * 0.32 * info.roar + ram * 0.2 + nod + (dz2 + st.stun) * 0.08 + breathe * 0.015 - joy * 0.15 * info.roar, st.look * 0.3, dz1 * 0.12);
        rot('neck2', E[1] * low * 1.2 + st.run * 0.1 - honk * 0.3 * info.roar + ram * 0.05 - joy * 0.1 * info.roar, st.look * 0.35, dz1 * 0.12); rot('head', E[2] * low - st.run * 0.1 - honk * 0.25 + ram * 0.25 - nod * 1.6 + dz2 * 0.12 + chew * 0.03 + hit * Math.sin(t * 33) * 0.12, st.look * 0.45, dz1 * 0.18 + Math.sin(t * 8) * joy * 0.14 + st.lx * 0.12 * calm); HB.neck1.position.copy(off[kit.B.neck1]); HB.neck1.position.z += honk * 0.1; HB.neck1.position.y += honk * 0.05;
      } else { rot('head', E[2] * low + dz2 * 0.05 + chew * 0.03 - honk * 0.12, st.look * 0.12, dz1 * 0.08); }
      const yell = honk * (0.85 + 0.15 * Math.sin(t * 30)); rot('jaw', 0.02 + yell * 0.55 + st.harv * (0.13 + 0.13 * Math.sin(t * 9)) + joy * 0.22 + st.stun * 0.2 + st.run * 0.06 + hit * 0.25);
      // gözler
      st.blink -= dt; if (st.blink < -0.17) st.blink = Math.random() < 0.18 ? 0.12 : 1.8 + Math.random() * 3.6; const shut = Math.max(st.blink < 0 ? Math.sin(-st.blink / 0.17 * PI) : 0, joy > 0.35 ? 0.72 : 0, honk * 0.6, hit * 0.95) * (1 - st.stun), mood = 0.13 + st.run * 0.16 + st.harv * 0.12;
      kit.eyes.forEach((e, i) => { const E1 = bones[e.eye], L1 = bones[e.lid], S1 = bones[e.spi]; q1.setFromAxisAngle(Y, st.look * 0.5 * calm + st.lx * 0.25 * calm); q2.setFromAxisAngle(X, -st.ly * calm + st.harv * 0.4 - honk * 0.2 - st.run * (info.snail ? 0.55 : info.crab ? 0.35 : 0.1)); E1.quaternion.multiplyQuaternions(q1, q2); if (st.stun > 0.3) E1.quaternion.setFromAxisAngle(Y, PI); L1.quaternion.setFromAxisAngle(e.axis, -clamp(lerp(mood * (1 - st.stun), 1.35, shut), 0, 1.4)); const z = st.stun > 0.3 ? 1 : 0.0001; S1.scale.setScalar(z); S1.quaternion.setFromAxisAngle(e.d, (i ? 1 : -1) * t * 7); });
      [0, 1].forEach(i => { const b = HB['brow' + i], s = i ? 1 : -1; if (!b) return; const id = kit.B['brow' + i]; b.position.copy(off[id]); b.position.y += (joy + honk) * 0.04 - st.run * 0.035 - shut * 0.02 + st.stun * 0.03; b.rotation.z = s * (st.run * 0.42 - (honk + st.stun) * 0.3 + Math.max(0, ram) * 0.4); });
      HB.stars.scale.setScalar(st.stun > 0.02 ? st.stun : 0.0001); HB.stars.rotation.y = t * 3.4;
      // türe özel
      rot('tail1', -0.1 + breathe * 0.04 - joy * 0.3, Math.sin(ph) * 0.2 * st.mv + Math.sin(t * 1.1) * 0.12 + Math.sin(t * 14) * joy * 0.5); rot('tail2', 0, Math.sin(ph - 0.8) * 0.3 * st.mv + Math.sin(t * 1.1 - 0.7) * 0.2 + Math.sin(t * 14 - 1) * joy * 0.5);
      if (kit.trunk) { const up = Math.max(honk, joy * 0.8); kit.trunk.forEach((b, i) => { const x = lerp(lerp(Math.sin(t * 0.9 - i * 0.55) * 0.05 + st.run * -0.13 + Math.sin(ph * 2 - i * 0.6) * 0.05 * st.mv, i < 3 ? -0.05 : 0.32 + chew * 0.12, st.harv), i < 1 ? -0.55 : -0.42, up); bones[b].rotation.set(x - Math.max(0, ram) * 0.2, Math.sin(ph - i * 0.5) * 0.05 * st.mv, Math.sin(t * 0.7 - i * 0.5) * 0.07 * calm + dz1 * 0.12); });
        kit.ears.forEach((b, i) => { const s = i ? 1 : -1; bones[b].rotation.set(0, s * (0.05 + Math.sin(t * 1.9 + i * 0.4) * 0.12 + st.run * 0.4 - honk * 0.75 * (0.8 + 0.2 * Math.sin(t * 25)) + Math.sin(t * 13) * joy * 0.3 + Math.max(0, Math.sin(ph * 2)) * 0.12 * st.mv), s * Math.sin(ph * 2 + 1) * 0.05 * st.mv); }); }
      if (kit.claws) { st.clack += dt; const cl = st.clack % 5 < 0.7 ? Math.abs(Math.sin(st.clack % 5 * 13)) : 0; for (const c of kit.claws) { const s = c.s, up = Math.max(honk, joy * 0.9), eat = st.harv * (0.5 + 0.5 * Math.sin(t * 5 + s * 1.6)); bones[c.a1].rotation.set(-up * 0.65 - Math.sin(ph + s) * 0.06 * st.mv + low * 0.22 + breathe * 0.02 - Math.max(0, ram) * 0.1, -s * (Math.max(0, ram) * 0.25 + st.run * 0.12), s * (up * 0.25)); bones[c.a2].rotation.set(-up * 0.4 - st.run * 0.12 - eat * 0.55 + low * 0.3 + st.stun * 0.3, -s * eat * 0.35 + s * Math.sin(t * 7) * joy * 0.2, 0); bones[c.pa].rotation.set(low * 0.25 - eat * 0.4 + st.stun * 0.35, 0, 0); bones[c.fi].rotation.x = -(0.05 + cl * 0.35 * calm + eat * 0.3 + up * (0.35 + 0.35 * Math.sin(t * 16)) + st.run * 0.2 + (ram < 0 ? 0.7 : 0)); }
        [0, 1].forEach(i => { const s = i ? 1 : -1; rot('stalk' + i, st.run * 0.35 + nod * 1.5 + low * 0.3 - honk * 0.1 + (dz2 * s + st.stun) * 0.18 + Math.sin(t * 1.3 + i * 2) * 0.05, 0, -s * (honk + joy) * 0.12 + dz1 * 0.35 * s + Math.sin(ph * 2 + i) * 0.05 * st.mv + Math.sin(t * 0.9 + i) * 0.05); }); }
      if (info.snail) {
        const Zs = kit.spineZ, cY = Math.cos(h), sY = Math.sin(h); st.bend = (st.bend || 0) + (st.yr - (st.bend || 0)) * k3; let py = null;
        kit.spine.forEach((b, i) => { const z = Zs[i], bx = -st.bend * z * Math.abs(z) * 0.22 * (z < 0 ? 1.25 : 0.7), wz = z * S, wx = bx * S, gy = (H(hf, gp.x + wx * cY + wz * sY, gp.z - wx * sY + wz * cY) - gp.y) / S, w = Math.sin(st.wave * 3.2 + i * 1.55), a = 0.25 + st.mv * 0.75, o = bones[b]; o.position.set(bx, gy + 0.004, z + w * 0.035 * a); o.scale.set(1 + w * 0.06 * a, 1 + Math.cos(st.wave * 3.2 + i * 1.55) * 0.13 * a, 1); o.rotation.set(0, -st.bend * z * 0.3, 0); if (i) { const p = bones[kit.spine[i - 1]]; const sl = Math.atan2(p.position.y - o.position.y, Zs[i - 1] - z); o.rotation.x = -sl * 0.7; if (i === 1) p.rotation.x = -sl * 0.7; } });
        HB.neck1.rotation.x += body.quaternion.x; const lift = Math.sin(st.wave * 3.2) * 0.03 * st.mv; HB.neck2.rotation.x += lift;
        [0, 1].forEach(i => { const s = i ? 1 : -1, w = Math.sin(t * 1.5 + i * 1.9) * 0.09; rot('stalk' + i, st.run * 0.16 + w + low * -0.25 + honk * 0.3 + (dz2 * s + st.stun) * 0.22, 0, -s * (0.02 + (joy + honk) * 0.18) + dz1 * 0.4 * s + Math.sin(t * 1.1 + i) * 0.05); rot('stalkb' + i, st.run * 0.1 + Math.sin(t * 1.5 + i * 1.9 - 0.8) * 0.12 - low * 0.2 + nod * 2 + honk * 0.15, 0, dz1 * 0.4 * s - s * joy * 0.2); rot('feel' + i, Math.sin(t * 3 + i * 2) * 0.2 + low * 0.2, s * 0.1 + Math.sin(t * 2.3 + i) * 0.15); });
        drawTrail(dt, hf);
      }
      if (legs.length) solveLegs();
    },
    dispose() { mesh.geometry.dispose(); glow.geometry.dispose(); skel.dispose(); if (trail) { trail.m.geometry.dispose(); trail.m.material.dispose(); } group.removeFromParent(); },
  };
  beast.update(1e-3, {}, FLAT); st.first = true;
  return beast;
}

// ---------- seçim ekranı portresi ----------
let studio = null, idle = 0; const cache = new Map();
function getStudio() {
  if (studio) return studio;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  const sc = new THREE.Scene(), sun = new THREE.DirectionalLight('#ffd9b0', 3.1), rim = new THREE.DirectionalLight('#8f7bff', 1.3); sun.position.set(-26, 46, 38); rim.position.set(30, 18, -40); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 140 }); sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = 0.3;
  sc.add(sun, rim, new THREE.HemisphereLight('#cfd4ff', '#6b4a63', 1.5)); return (studio = { r, sc, cam: new THREE.PerspectiveCamera(26, 1, 1, 400) });
}
// portrede sırtta küçük bir köy dursun
function hamlet(color) {
  const k = new Kit(); k.bone('b', null, [0, 0, 0]); const roof = C(color), tint = [C('#d9583b'), roof, C('#5e548e'), roof, C('#2f6f62'), C('#e07a8b'), roof], HX = new THREE.CylinderGeometry(1, 1, 1, 4), CN = new THREE.ConeGeometry(1, 1, 4);
  for (let i = 0; i < 7; i++) { const t = TILE_Q[i], y = -BOMBE * (t.x ** 2 + t.z ** 2), h = i ? 2.6 + (i * 37 % 5) * 0.4 : 5.5, w = i ? 2.5 : 2.3, r = i * 0.9 + 0.5; k.geo(HX, [t.x, y + h / 2, t.z], [0, r, 0], [w, h, w], CREAM, 0); k.geo(CN, [t.x, y + h + 1.4, t.z], [0, r, 0], [w * 1.35, 2.9, w * 1.35], tint[i], 0); for (let a = 0; a < 4; a++) k.geo(BOX, [t.x + Math.sin(r + PI / 4 + a * PI / 2) * w * 0.71, y + h * 0.6, t.z + Math.cos(r + PI / 4 + a * PI / 2) * w * 0.71], [0, r + PI / 4 + a * PI / 2, 0], [0.8, 1, 0.15], LANTERN, 0, { glow: 1 }); }
  const g = new THREE.Group(), a = new THREE.Mesh(k.geometry('main'), matMain); a.castShadow = a.receiveShadow = true; g.add(a, new THREE.Mesh(k.geometry('glow'), matGlow)); return g;
}
// kadraj: görünen köşelerin izdüşümünü kareye sığdır
function frame(g, cam) {
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9; const p = V(0, 0, 0);
  g.traverse(m => { if (!m.isMesh || !m.frustumCulled) return; if (m.isSkinnedMesh) m.skeleton.update(); const n = m.geometry.attributes.position.count; for (let i = 0; i < n; i += 7) { m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld).project(cam); if (p.z > 1) continue; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } });
  const w = Math.max(x1 - x0, y1 - y0) / 2 * 1.05; cam.setViewOffset(1, 1, (x0 + x1) / 4 + 0.5 - w / 2, 0.5 - (y0 + y1) / 4 - w / 2, w, w);
}
const SHOT = { kaplumbaga: [0.62, 0.3, 0.2, 105], yengec: [0.42, 0.33, 0.24, 112], mamut: [0.66, 0.26, 0.42, 116], salyangoz: [0.68, 0.27, 0.28, 118] };
export function beastIcon(species, color, size = 256) {
  const key = species + color + size; if (cache.has(key)) return cache.get(key);
  const job = new Promise(res => setTimeout(() => {
    const { r, sc, cam } = getStudio(); clearTimeout(idle); const b = createBeast({ species, color, level: 1, portre: true }), town = hamlet(color); b.deck.add(town); sc.add(b.group); for (let i = 0; i < 20; i++) b.update(0.05, { v: 0 });
    b.group.updateMatrixWorld(true); const [a, e, z, d] = SHOT[species]; const c = V(0, 13.5, z * 15); cam.position.set(c.x + Math.sin(a) * Math.cos(e) * d, c.y + Math.sin(e) * d, c.z + Math.cos(a) * Math.cos(e) * d); cam.lookAt(c); cam.clearViewOffset(); cam.updateMatrixWorld(); frame(b.group, cam); r.setSize(size, size, false); r.setClearColor(0, 0); r.render(sc, cam);
    const url = r.domElement.toDataURL('image/png'); sc.remove(b.group); town.children.forEach(m => m.geometry.dispose()); b.dispose();
    idle = setTimeout(() => { if (studio) { studio.r.dispose(); studio.r.forceContextLoss(); studio = null; } }, 4000); res(url);
  }, 0)); cache.set(key, job); return job;
}
