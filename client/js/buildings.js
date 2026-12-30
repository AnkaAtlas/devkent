// Dev yaratığın sırtındaki şehir: yapı modelleri, tek geometriye birleştirme, canlılık, seçim ve küçük resimler.
//
// Her yapı "kalıp" olarak bir kez üretilir (üç katman: durağan, ışıyan, hareketli). Şehir değişince kalıplar
// güverte uzayında üç geometriye kopyalanır. Zıplama, dönme ve ışıma köşe gölgelendiricisinde yapılır;
// bu yüzden dolu şehir bile birkaç çizim çağrısıdır.
import * as THREE from 'three';
import { BUILDINGS, BUILDING_IDS, LEVELS, HEX, TILE_Q, NEIGH, tilePos, UPG_POWER } from '../../shared/config.js';

const NT = 37, TAU = Math.PI * 2, { sin, cos, PI, min, max, abs, hypot, sqrt, floor } = Math;
const clamp = (v, a, b) => max(a, min(b, v));
const hash = (a, b = 0) => { let h = (a * 374761393 + b * 668265263 + 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---------------------------------------------------------------- renkler
const P = {
  krem: '#fff1dc', tas: '#cdb79c', tasK: '#a48f83', tasM: '#8b7a86', ahsap: '#8a5a3c', ahsapK: '#5d3b2e', ahsapA: '#b98352', tahta: '#d6a468',
  kiremit: '#d9583b', bal: '#f5b83d', altin: '#ffc94d', cam: '#2f6f62', turk: '#2fb6c9', gul: '#e07a8b', seftali: '#ffb58a', mor: '#5e548e', morK: '#3b2f63',
  yesil: '#6f9f56', yesilA: '#98bd62', yesilK: '#4a7a4c', bakir: '#d07a45', bakirK: '#9a5233', demir: '#6b6678', demirK: '#4a4458', tugla: '#c0664c', tuglaK: '#94483c',
  beyaz: '#fff9ee', kizil: '#c93f4a', isik: '#ffb545', kor: '#ff8a3d', gece: '#231942', toprak: '#a87b56', cim: '#86ac58', yol: '#cfa97f', yolK: '#a8835f',
};
const colCache = new Map();
const hex = c => { let k = colCache.get(c); if (!k) colCache.set(c, k = new THREE.Color(P[c] || c)); return k; };
const mixHex = (a, b, t) => '#' + hex(a).clone().lerp(hex(b), t).getHexString();

// ---------------------------------------------------------------- örgü kurucu
const ICO = new THREE.IcosahedronGeometry(1, 0).attributes.position.array;
const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color();

// Katmanlar: 0 durağan, 1 ışıyan, 2 hareketli. 1 ve 2'nin köşeleri canlandırma bilgisi de taşır.
class Mold {
  constructor(accent, seed = 1) {
    this.pos = [[], [], []]; this.col = [[], [], []]; this.gl = []; this.an = [[], [], []]; this.emit = [];
    this.m = new THREE.Matrix4(); this.stack = []; this.mo = null; this.glow = null; this.seed = seed; this.h = 1;
    this.A = accent; this.AK = mixHex(accent, 'gece', 0.32); this.AL = mixHex(accent, 'krem', 0.5);
  }
  rnd() { return hash(this.seed++, 77); }
  tr(x, y, z, fn, ry = 0, rx = 0, rz = 0, s = 1) {
    this.stack.push(this.m.clone()); _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(s, s, s)); this.m.multiply(_m); fn(); this.m = this.stack.pop(); return this;
  }
  // Işıma: day = gündüz parlaklığı, act = çalışmaya bağlılık (0..1)
  lit(day, act, fn) { const o = this.glow; this.glow = [day, act]; fn(); this.glow = o; return this; }
  // Hareket: kip 0 öteleme (axis boyunca genlik), 1 sürekli dönme, 2 salınım. wind: rüzgâr saatiyle (hep) oynar
  mov(mode, pivot, axis, speed, amp, fn, phase = 0, wind = false) {
    const o = this.mo, p = _v.set(...pivot).applyMatrix4(this.m), a = new THREE.Vector3(...axis).transformDirection(this.m);
    this.mo = { p: [p.x, p.y, p.z], a: [a.x, a.y, a.z], q: [mode + (wind ? 4 : 0), speed, amp, phase] }; fn(); this.mo = o; return this;
  }
  vert(L, x, y, z, c, k, amp, ph) {
    const e = this.m.elements, wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14];
    this.pos[L].push(wx, wy, wz); if (wy > this.h) this.h = wy;
    if (L === 1) this.gl.push(this.glow[0], this.glow[1]); else k *= 0.8 + 0.2 * clamp(wy / 1.5, 0, 1); // dibe doğru yumuşak karartma
    this.col[L].push(c.r * k, c.g * k, c.b * k);
    if (L) { const o = this.mo; if (o) this.an[L].push(...o.p, ...o.a, o.q[0], o.q[1], amp ?? o.q[2], ph ?? o.q[3]); else this.an[L].push(0, 0, 0, 0, 1, 0, 0, 0, 0, 0); }
  }
  tri(a, b, c, col, k = this.k ?? 1) { const L = this.glow ? 1 : this.mo ? 2 : 0, q = hex(col); for (const p of [a, b, c]) this.vert(L, p[0], p[1], p[2], q, k, p[3], p[4]); }
  quad(a, b, c, d, col, k) { this.tri(a, b, c, col, k); this.tri(a, c, d, col, k); }
  jit() { this.k = 0.95 + this.rnd() * 0.1; }
  // Kutu: y tabandır. tw/td üst yüzün daralması, bot: alt yüz çizilsin
  box(x, y, z, w, h, d, col, { ry = 0, tw = 1, td = 1, bot = false, top = true, back = true, tcol = col } = {}) {
    this.jit(); const c = cos(ry), s = sin(ry), hw = w / 2, hd = d / 2, f = (u, v, t) => [x + u * c + v * s, y + t, z - u * s + v * c];
    const a = f(-hw, hd, 0), b = f(hw, hd, 0), e = f(hw, -hd, 0), g = f(-hw, -hd, 0), A = f(-hw * tw, hd * td, h), B = f(hw * tw, hd * td, h), E = f(hw * tw, -hd * td, h), Gg = f(-hw * tw, -hd * td, h), k = this.k;
    this.quad(a, b, B, A, col, k); this.quad(b, e, E, B, col, k * 0.97); if (back) this.quad(e, g, Gg, E, col, k); this.quad(g, a, A, Gg, col, k * 0.97);
    if (top && tw * td > 0) this.quad(A, B, E, Gg, tcol, k * 1.03); if (bot) this.quad(b, a, g, e, col, k * 0.75);
  }
  // Döndürme yüzeyi. prof: [[r,y],...] aşağıdan yukarı; col tek renk ya da halka/dilim işlevi (j,i)
  lathe(x, y, z, prof, n, col, { cap = true, a0 = 0, sx = 1, sz = 1, bot = false } = {}) {
    this.jit(); const k = this.k, C = typeof col === 'function' ? col : () => col, pt = (j, i) => { const a = a0 + i * TAU / n; return [x + sin(a) * prof[j][0] * sx, y + prof[j][1], z + cos(a) * prof[j][0] * sz]; };
    for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < n; i++) {
      const c = C(j, i), r0 = prof[j][0], r1 = prof[j + 1][0];
      if (r1 > 0.001) { if (r0 > 0.001) this.tri(pt(j, i), pt(j, i + 1), pt(j + 1, i + 1), c, k); this.tri(pt(j, i), pt(j + 1, i + 1), pt(j + 1, i), c, k); } else this.tri(pt(j, i), pt(j, i + 1), pt(j + 1, i), c, k);
    }
    const t = prof.length - 1; if (cap && prof[t][0] > 0.001) for (let i = 1; i < n - 1; i++) this.tri(pt(t, 0), pt(t, i), pt(t, i + 1), C(t, i), k * 1.03);
    if (bot && prof[0][0] > 0.001) for (let i = 1; i < n - 1; i++) this.tri(pt(0, 0), pt(0, i + 1), pt(0, i), C(0, i), k * 0.75);
  }
  cyl(x, y, z, r0, r1, h, n, col, o) { this.lathe(x, y, z, [[r0, 0], [r1, h]], n, col, o); }
  cone(x, y, z, r, h, n, col, o) { this.lathe(x, y, z, [[r, 0], [0, h]], n, col, o); }
  dome(x, y, z, r, h, n, col, k = 3, o) { const p = []; for (let i = 0; i <= k; i++) { const a = i / k * PI / 2; p.push([i === k ? 0 : r * cos(a), h * sin(a)]); } this.lathe(x, y, z, p, n, col, o); }
  ball(x, y, z, r, col, n = 6, k = 4, sy = 1, o) { const p = []; for (let i = 0; i <= k; i++) { const a = -PI / 2 + i / k * PI; p.push([i === 0 || i === k ? 0 : r * cos(a), r * sy * sin(a)]); } this.lathe(x, y, z, p, n, col, o); }
  blob(x, y, z, r, col, sy = 1) { this.jit(); const t = this.rnd() * 6, c = cos(t), s = sin(t), q = i => { const a = ICO[i] * r, b = ICO[i + 1] * r * sy, d = ICO[i + 2] * r; return [x + a * c + d * s, y + b, z - a * s + d * c]; }; for (let i = 0; i < ICO.length; i += 9) this.tri(q(i), q(i + 3), q(i + 6), col); }
  rod(a, b, r, col, n = 4, r2 = r) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = hypot(dx, dy, dz) || 1, D = [dx / l, dy / l, dz / l], U = abs(D[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let u = [U[1] * D[2] - U[2] * D[1], U[2] * D[0] - U[0] * D[2], U[0] * D[1] - U[1] * D[0]]; const ul = hypot(...u); u = u.map(q => q / ul); const w = [D[1] * u[2] - D[2] * u[1], D[2] * u[0] - D[0] * u[2], D[0] * u[1] - D[1] * u[0]];
    this.jit(); const pt = (p, i, R) => { const t = (i + 0.5) * TAU / n, c = cos(t) * R, s = sin(t) * R; return [p[0] + u[0] * c + w[0] * s, p[1] + u[1] * c + w[1] * s, p[2] + u[2] * c + w[2] * s]; };
    for (let i = 0; i < n; i++) this.quad(pt(a, i, r), pt(a, i + 1, r), pt(b, i + 1, r2), pt(b, i, r2), col);
  }
  // Kırma çatı: geniş saçak, içe kavisli
  hip(x, y, z, w, d, h, col, ov = 0.45, ridge = 0.35) {
    const W = w + ov * 2, D = d + ov * 2; this.box(x, y - 0.12, z, W, 0.14, D, mixHex(col, 'gece', 0.25), { bot: true, top: false });
    this.box(x, y + 0.02, z, W, h * 0.42, D, col, { tw: 0.66, td: 0.6, top: false }); this.box(x, y + 0.02 + h * 0.42, z, W * 0.66, h * 0.58, D * 0.6, col, { tw: ridge, td: 0.12, top: true });
  }
  // Beşik çatı (mahya z boyunca), kavisli saçak; ön/arka alınlık duvarı dahil
  gable(x, y, z, w, d, h, col, wall, { ov = 0.4, ry = 0, th = 0.16 } = {}) {
    this.tr(x, y, z, () => {
      this.jit(); const p = [[w / 2 + ov, -0.28], [w * 0.26, h * 0.46], [0, h]], Z = d / 2 + ov, dk = mixHex(col, 'gece', 0.25);
      for (const s of [1, -1]) for (let i = 0; i < 2; i++) {
        const [ax, ay] = p[i], [bx, by] = p[i + 1], q = (X, Y, zz) => [X * s, Y, zz * s];
        this.quad(q(ax, ay, Z), q(ax, ay, -Z), q(bx, by, -Z), q(bx, by, Z), col, i ? 1.02 : 0.96); this.quad(q(ax, ay - th, -Z), q(ax, ay - th, Z), q(bx, by - th, Z), q(bx, by - th, -Z), dk);
        this.quad(q(ax, ay - th, Z), q(ax, ay, Z), q(bx, by, Z), q(bx, by - th, Z), dk); this.quad(q(ax, ay, -Z), q(ax, ay - th, -Z), q(bx, by - th, -Z), q(bx, by, -Z), dk);
        if (!i) this.quad(q(ax, ay - th, -Z), q(ax, ay, -Z), q(ax, ay, Z), q(ax, ay - th, Z), dk);
      }
      if (wall) for (const s of [1, -1]) { const q = (X, Y) => [X * s, Y, d / 2 * s]; this.tri(q(-w / 2, -0.1), q(w / 2, -0.1), q(w * 0.26, h * 0.46 - 0.05), wall); this.tri(q(-w / 2, -0.1), q(w * 0.26, h * 0.46 - 0.05), q(-w * 0.26, h * 0.46 - 0.05), wall); this.tri(q(-w * 0.26, h * 0.46 - 0.05), q(w * 0.26, h * 0.46 - 0.05), q(0, h - 0.05), wall); }
    }, ry);
  }
  // Pencere: çerçeve + ikiye bölünmüş ışıklı cam. ry duvarın baktığı yön
  win(x, y, z, w = 0.62, h = 0.85, ry = 0, { arch = false, frame = 'ahsapK', shut = null, act = 0.35, col = null, day = 0.09 } = {}) {
    this.tr(x, y, z, () => {
      const g = 0.03, W = w / 2, c = col || (this.rnd() < 0.22 ? '#d07a38' : this.rnd() < 0.5 ? '#ffb845' : '#ffa132');
      this.box(0, -0.1, 0.02, w + 0.24, h + 0.22, 0.14, frame, { back: false });
      this.lit(day, act, () => { this.quad([-W, 0, 0.12], [-g, 0, 0.12], [-g, h, 0.12], [-W, h, 0.12], c); this.quad([g, 0, 0.12], [W, 0, 0.12], [W, h, 0.12], [g, h, 0.12], c); });
      if (arch) this.lathe(0, h + 0.1, 0, [[W + 0.14, 0], [0, 0.32]], 4, frame, { a0: PI / 4, sz: 0.3 });
      if (shut) for (const s of [-1, 1]) { const a = s * (W + 0.1), b = s * (W + 0.1 + w * 0.48), l = min(a, b), r = max(a, b); this.quad([l, -0.06, 0.09], [r, -0.06, 0.09], [r, h + 0.06, 0.09], [l, h + 0.06, 0.09], shut); }
    }, ry);
  }
  door(x, y, z, w = 0.95, h = 1.5, ry = 0, col = 'ahsap', { arch = true, frame = 'tasK' } = {}) {
    this.tr(x, y, z, () => { this.box(0, 0, 0.03, w + 0.32, h + 0.14, 0.16, frame, { back: false }); if (arch) this.lathe(0, h + 0.13, 0, [[(w + 0.32) * 0.7, 0], [0, 0.42]], 4, frame, { a0: PI / 4, sz: 0.2 });
      this.quad([-w / 2, 0, 0.13], [w / 2, 0, 0.13], [w / 2, h, 0.13], [-w / 2, h, 0.13], col); this.quad([-0.03, 0, 0.14], [0.03, 0, 0.14], [0.03, h, 0.14], [-0.03, h, 0.14], 'ahsapK'); }, ry);
  }
  // Dalgalanan bayrak (hareketli). uç: flama
  flag(x, y, z, h = 1.8, w = 1.3, ht = 0.75, col = this.A, ry = 0.4, pole = true) {
    if (pole) { this.rod([x, y, z], [x, y + h, z], 0.05, 'ahsapK', 4); this.blob(x, y + h + 0.05, z, 0.12, 'altin'); }
    this.tr(x, y + h - 0.12, z, () => this.mov(0, [0, 0, 0], [0, 0, 1], 5, 0, () => {
      const N = 4, ph = this.rnd() * 6, c = [], half = i => ht / 2 * (1 - 0.8 * (i / N) ** 1.5);
      for (let i = 0; i <= N; i++) { const t = i / N, a = 0.28 * t * w, q = ph - t * 4; c.push([[t * w, -ht / 2 + half(i) - t * 0.12, 0, a, q], [t * w, -ht / 2 - half(i) - t * 0.12, 0, a, q]]); }
      for (let i = 0; i < N; i++) { const [a, b] = c[i], [d, e] = c[i + 1], k = i % 2 ? 0.93 : 1.05; this.quad(b, e, d, a, col, k); this.quad(a, d, e, b, col, k * 0.9); }
    }, 0, true), ry);
  }
  // İpe dizili renkli üçgenler
  bunting(a, b, sag = 0.4, n = 5, cols = [this.A, 'krem', 'bal']) {
    const p = i => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; };
    for (let i = 0; i < n; i++) { const q = p(i), r = p(i + 1), m = [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2 - 0.42, (q[2] + r[2]) / 2], c = cols[i % cols.length]; this.tri(q, m, r, c); this.tri(r, m, q, c, 0.85); }
  }
  lantern(x, y, z, s = 0.22, col = 'isik', { cap = 'ahsapK', day = 0.35, n = 5 } = {}) {
    this.lit(day, 0.2, () => this.lathe(x, y, z, [[s * 0.6, 0], [s, s], [s * 0.7, s * 2]], n, col, { cap: false, bot: true })); this.cone(x, y + s * 1.9, z, s * 0.95, s * 0.9, n, cap);
  }
  cypress(x, z, h = 3, r = 0.55) { this.cyl(x, 0, z, 0.12, 0.1, 0.5, 4, 'ahsapK', { cap: false }); this.lathe(x, 0.4, z, [[r * 0.6, 0], [r, h * 0.28], [r * 0.6, h * 0.68], [0, h]], 6, this.rnd() < 0.5 ? 'cam' : '#3d7a5c'); }
  bush(x, z, r = 0.5, col = 'yesil') { this.blob(x, r * 0.55, z, r, col, 0.8); }
  tree(x, z, h = 2.2, col = 'yesil') { this.cyl(x, 0, z, 0.15, 0.1, h * 0.6, 4, 'ahsapK', { cap: false }); this.blob(x, h * 0.85, z, h * 0.33, col, 0.9); this.blob(x + h * 0.17, h * 0.66, z + h * 0.1, h * 0.22, col); }
  crate(x, z, s, ry = 0, y = 0, col = 'ahsapA') { this.box(x, y, z, s, s * 0.85, s, col, { ry, tcol: 'ahsap' }); }
  barrel(x, z, r = 0.32, y = 0, col = 'ahsap') { this.lathe(x, y, z, [[r * 0.8, 0], [r, r * 1.1], [r * 0.8, r * 2.2]], 6, j => (j === 2 ? 'ahsapA' : col)); }
  sack(x, z, r = 0.34, y = 0, col = 'tahta') { this.lathe(x, y, z, [[r * 0.85, 0], [r, r * 0.7], [r * 0.45, r * 1.4], [r * 0.6, r * 1.75]], 5, col); }
  em(k, x, y, z, rate = 1, col = null) { _v.set(x, y, z).applyMatrix4(this.m); this.emit.push({ k, x: _v.x, y: _v.y, z: _v.z, rate, col }); }
  chimney(x, y, z, h = 1.4, s = 0.6, col = 'tasK', rate = 0.5) { this.box(x, y, z, s, h, s, col); this.box(x, y + h, z, s * 1.35, 0.18, s * 1.35, 'tasM', { bot: true }); this.em('duman', x, y + h + 0.3, z, rate); }
  // Külah çatı, hafif eğri (masal)
  hat(x, y, z, r, h, n, col, bend = 0.35, o) {
    this.jit(); const K = [[1.0, 0], [0.62, 0.3], [0.3, 0.64], [0, 1]], pt = (j, i) => { const a = i * TAU / n, R = K[j][0] * r, t = K[j][1]; return [x + sin(a) * R + bend * t * t * t * h * 0.4, y + t * h, z + cos(a) * R]; };
    for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const c = o ? o(j, i) : col; if (j < 2) this.quad(pt(j, i), pt(j, i + 1), pt(j + 1, i + 1), pt(j + 1, i), c); else this.tri(pt(j, i), pt(j, i + 1), pt(3, i), c); }
    for (let i = 1; i < n - 1; i++) this.tri(pt(0, 0), pt(0, i + 1), pt(0, i), mixHex(col, 'gece', 0.35), 0.8);
    return pt(3, 0);
  }
  // Dişli / testere: z eksenine bakan disk
  gear(x, y, z, r, d, teeth, col, hub = 'ahsapK', tooth = 0.18, saw = false) {
    this.jit(); const n = teeth * 2, pt = (i, Z) => { const a = -i * TAU / n, R = i % 2 ? r : r * (1 - tooth), b = saw && i % 2 ? a - 0.12 : a; return [x + sin(b) * R, y + cos(b) * R, z + Z]; };
    for (let i = 0; i < n; i++) { this.tri([x, y, z + d / 2], pt(i + 1, d / 2), pt(i, d / 2), col); this.tri([x, y, z - d / 2], pt(i, -d / 2), pt(i + 1, -d / 2), col, 0.9); this.quad(pt(i, d / 2), pt(i + 1, d / 2), pt(i + 1, -d / 2), pt(i, -d / 2), col, 0.85); }
    this.rod([x, y, z - d], [x, y, z + d], r * 0.2, hub, 5); this.tri([x + r * 0.2, y, z + d], [x, y + r * 0.2, z + d], [x - r * 0.2, y, z + d], hub); this.tri([x - r * 0.2, y, z + d], [x, y - r * 0.2, z + d], [x + r * 0.2, y, z + d], hub);
  }
  awning(x, y, z, w, d, drop, n, ry = 0, a = this.A, b = 'krem') { // çizgili tente; ön kenar +z'de ve aşağıda
    this.tr(x, y, z, () => { for (let i = 0; i < n; i++) { const l = -w / 2 + i * w / n, r = l + w / n, m = (l + r) / 2, c = i % 2 ? b : a; this.quad([l, -drop, d], [r, -drop, d], [r, 0, 0], [l, 0, 0], c, 1); this.quad([l, 0, -0.02], [r, 0, -0.02], [r, -drop - 0.02, d], [l, -drop - 0.02, d], c, 0.7); this.tri([l, -drop, d], [m, -drop - 0.34, d], [r, -drop, d], c, 0.95); this.tri([r, -drop, d], [m, -drop - 0.34, d], [l, -drop, d], c, 0.75); } }, ry);
  }
}

// ---------------------------------------------------------------- yapılar (ön yüz +Z; altıgenin düz kenarları ±Z)
// Kullanılabilir alan: z ±3.7, z=0'da x ±4.2, |z|=2.5'te x ±2.9
const WALLS = ['#fff1dc', '#f7cbb2', '#c9d9d2', '#f6dc9c', '#e6c2cf'];
const MAKE = {
  ev(g, L, v) {
    const w = WALLS[v % 5], s = v % 2 ? 1 : -1, roof = v % 3 === 1 ? g.AK : v % 3 === 2 ? mixHex(g.A, 'kiremit', 0.35) : g.A, sh = v % 2 ? g.AK : 'cam', Y = 1.9;
    g.box(0, 0, 0, 4.7, Y, 3.9, 'tas'); g.box(0, 0, 0, 5.0, 0.35, 4.2, 'tasK');
    g.door(-0.9 * s, 0.1, 1.95, 0.95, 1.35, 0, v % 2 ? 'turk' : 'kizil'); g.win(0.95 * s, 0.7, 1.95, 0.6, 0.75, 0); g.win(2.35, 0.75, 0.3, 0.6, 0.7, PI / 2);
    // çıkmalı üst katlar
    const floors = L === 1 ? 1 : 2; let y = Y;
    for (let f = 0; f < floors; f++) {
      const W = 5.3 + f * 0.25, D = 4.6 + f * 0.2; g.box(0, y, 0, W + 0.12, 0.2, D + 0.12, 'ahsapK', { bot: true }); g.box(0, y + 0.2, 0, W, 1.9, D, w);
      for (const a of [-1, 1]) { g.box(a * W / 2, y + 0.2, D / 2, 0.2, 1.9, 0.2, 'ahsapK', { top: false }); g.win(a * W / 2, y + 0.75, -0.75, 0.62, 0.85, a * PI / 2, { shut: sh }); g.win(a * W / 2, y + 0.75, 0.95, 0.62, 0.85, a * PI / 2, { shut: sh }); }
      g.win(-1.35, y + 0.75, -D / 2, 0.62, 0.85, PI); g.win(1.35, y + 0.75, -D / 2, 0.62, 0.85, PI);
      if (!f) { // cumba
        const cx = 1.25 * s, cz = D / 2 + 0.45; g.box(cx, y + 0.1, cz, 2.1, 2.0, 1.1, mixHex(w, 'ahsapA', 0.35), { bot: true }); for (const a of [-0.8, 0.8]) g.rod([cx + a, y + 0.15, cz + 0.4], [cx + a, y - 0.75, D / 2 - 0.35], 0.09, 'ahsapK');
        g.win(cx, y + 0.65, cz + 0.55, 1.15, 0.95, 0); g.win(cx - 1.05, y + 0.65, cz, 0.45, 0.9, -PI / 2); g.win(cx + 1.05, y + 0.65, cz, 0.45, 0.9, PI / 2); if (floors > 1) g.box(cx, y + 2.1, cz, 2.4, 0.4, 1.4, roof, { tw: 0.8, td: 0.4, bot: true });
        g.win(-1.35 * s, y + 0.75, D / 2, 0.62, 0.85, 0, { shut: sh });
      } else for (const a of [-1.55, 0, 1.55]) g.win(a, y + 0.7, D / 2, 0.6, 0.9, 0, { shut: a ? sh : null });
      y += 2.1;
    }
    g.hip(0, y + 0.1, 0.1, 5.2 + floors * 0.15, 4.7, 1.5, roof, 0.5);
    if (L < 3) g.chimney(-1.2 * s, y + 0.5, -0.8, 1.5, 0.55, 'tasK', 0.35);
    if (L >= 2) { // yan kanat ve çiçekli saksılar
      g.box(-3.35 * s, 0, -0.5, 1.7, 2.1, 2.5, mixHex(w, 'seftali', 0.3)); g.gable(-3.35 * s, 2.1, -0.5, 1.7, 2.5, 0.95, roof, w, { ov: 0.22 }); g.win(-3.35 * s, 0.75, 0.75, 0.6, 0.75, 0);
      g.box(-1.35 * s, Y + 0.72, 2.5, 1.0, 0.24, 0.35, 'ahsapA'); for (const a of [-0.3, 0, 0.3]) g.blob(-1.35 * s + a, Y + 1.02, 2.55, 0.17, a ? 'gul' : 'bal');
    }
    if (L === 3) { // cihannüma
      const t = y + 1.05; g.box(0, t, 0, 2.3, 1.5, 2.1, w); for (const a of [-1, 1]) { g.win(a * 0.5, t + 0.55, 1.05, 0.45, 0.7, 0); g.win(a * 1.15, t + 0.55, 0, 0.6, 0.7, a * PI / 2); }
      g.hip(0, t + 1.55, 0, 2.3, 2.1, 1.15, roof, 0.4, 0.12); g.flag(0, t + 2.6, 0, 1.4, 1.3, 0.75, g.A);
      if (v % 2) { g.chimney(1.7 * s, y + 0.4, -1.1, 1.5, 0.55, 'tasK', 0.35); } else { // leylek yuvası
        g.box(1.7 * s, y + 0.3, -1.1, 0.6, 1.5, 0.6, 'tasK'); const q = y + 1.8; g.lathe(1.7 * s, q, -1.1, [[0.4, 0], [0.7, 0.3]], 7, 'ahsapA'); g.ball(1.7 * s, q + 0.7, -1.1, 0.32, 'beyaz', 5, 3, 0.8); g.rod([1.7 * s, q + 0.8, -0.95], [1.7 * s, q + 1.35, -0.75], 0.07, 'beyaz'); g.blob(1.7 * s, q + 1.42, -0.7, 0.14, 'beyaz'); g.rod([1.7 * s, q + 1.42, -0.65], [1.7 * s, q + 1.3, -0.2], 0.05, 'kiremit', 3, 0.01); }
    }
    if (v % 3 === 0) g.cypress(3.35 * s, -1.0, 2.6 + L * 0.5, 0.5); else if (v % 3 === 1) g.tree(3.4 * s, 0.9, 2.1, 'yesilA'); else { g.bush(3.3 * s, 1, 0.55); g.bush(3.5 * s, 0.2, 0.42, 'gul'); }
    g.em('kalp', 0, y + 2, 1, 0.05);
  },

  cay(g, L) {
    const K = L === 3 ? 1.0 : L === 2 ? 0.86 : 0.7;
    g.lathe(0, 0, 0, [[3.9, 0], [3.8, 0.14]], 6, 'tahta', { a0: PI / 6 });
    // semaver
    g.tr(-1.5, 0.1, -1.1, () => {
      const c = 'bakir', b = 'altin'; g.box(0, 0, 0, 1.9, 0.5, 1.9, 'ahsap', { tw: 0.85, td: 0.85 });
      g.lathe(0, 0.5, 0, [[0.55, 0], [0.4, 0.35], [0.95, 0.8], [1.35, 1.6], [1.4, 2.3], [1.05, 3.0], [1.15, 3.12], [0.6, 3.45], [0.55, 3.9], [0.78, 4.05]], 9, j => (j === 0 || j === 5 || j === 6 || j === 8 ? b : c));
      for (const s of [-1, 1]) { g.rod([s * 1.3, 2.9, 0], [s * 1.85, 2.75, 0], 0.1, b); g.rod([s * 1.85, 2.8, 0], [s * 1.8, 2.1, 0], 0.12, 'ahsapK'); g.rod([s * 1.8, 2.15, 0], [s * 1.3, 2.0, 0], 0.1, b); }
      g.rod([0, 1.45, 1.2], [0, 1.4, 1.75], 0.12, b); g.rod([0, 1.4, 1.7], [0, 1.05, 1.75], 0.09, b); g.rod([-0.22, 1.72, 1.55], [0.22, 1.72, 1.55], 0.07, b); g.rod([0, 1.45, 1.55], [0, 1.75, 1.55], 0.06, b);
      g.lit(0.7, 0.8, () => g.lathe(0, 0.86, 0, [[0.42, 0], [0.9, 0.42]], 9, 'kor', { cap: false }));
      // demlik
      g.lathe(0, 4.5, 0, [[0.4, 0], [0.62, 0.35], [0.45, 0.75], [0.12, 0.9], [0.14, 1.1]], 7, j => (j === 3 ? 'altin' : L === 1 ? 'krem' : g.A)); g.rod([0.45, 4.8, 0], [1.05, 5.2, 0], 0.09, 'krem', 4, 0.05); g.em('buhar', 1.05, 5.3, 0, 1.4);
    }, 0.45, 0, 0, K);
    // asma çardağı
    const px = 1.35, Y = 2.7, pw = L === 1 ? 2.1 : 2.5; g.tr(px, 0.12, 0.3, () => {
      for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(a * pw / 2, 0, b * 1.7, 0.18, Y, 0.18, 'ahsap'); for (const a of [-1, 1]) g.box(a * pw / 2, Y, 0, 0.16, 0.16, 4.1, 'ahsapK', { bot: true });
      for (let i = -2; i <= 2; i++) g.box(0, Y + 0.14, i * 0.85, pw + 0.7, 0.12, 0.14, 'ahsapA', { bot: true });
      const n = 6 + L * 2; for (let i = 0; i < n; i++) g.blob((g.rnd() - 0.5) * pw, Y + 0.35, (i / (n - 1) - 0.5) * 3.7, 0.5 + g.rnd() * 0.22, i % 3 ? 'yesil' : 'yesilA', 0.5);
      for (let i = 0; i < 3 + L; i++) g.lathe((g.rnd() - 0.5) * pw, Y - 0.55, (g.rnd() - 0.5) * 3, [[0, 0], [0.18, 0.35], [0.1, 0.6]], 5, i % 2 ? 'mor' : '#8c5fa8');
      const tb = (x, z) => { g.cyl(x, 0, z, 0.12, 0.12, 0.6, 4, 'ahsapK', { cap: false }); g.cyl(x, 0.6, z, 0.62, 0.62, 0.1, 7, 'krem', { bot: true }); g.cyl(x, 0.7, z, 0.2, 0.2, 0.03, 5, 'kizil'); g.lathe(x, 0.72, z, [[0.09, 0], [0.06, 0.12], [0.11, 0.28]], 5, 'kiremit'); for (let i = 0; i < 3; i++) { const a = i * 2.1 + x; g.lathe(x + sin(a) * 0.95, 0, z + cos(a) * 0.95, [[0.28, 0], [0.22, 0.42]], 5, j => (j ? g.A : 'ahsapA')); } };
      tb(0, 0.85); if (L > 1) tb(-0.1, -1.05);
      g.lantern(0, Y - 0.6, 1.75, 0.2); if (L > 1) g.lantern(0, Y - 0.6, -1.75, 0.2);
    });
    if (L >= 2) { g.box(-2.6, 0.1, 1.6, 1.5, 1.0, 0.8, 'ahsapA', { ry: 0.5 }); for (let i = 0; i < 3; i++) g.lathe(-3.0 + i * 0.36, 1.1, 1.8 - i * 0.2, [[0.1, 0], [0.07, 0.14], [0.12, 0.3]], 5, i % 2 ? 'kiremit' : 'bal'); g.tr(-2.6, 0, 1.6, () => { for (const a of [-0.8, 0.8]) g.rod([a, 0, 0.45], [a, 2.5, 0.45], 0.06, 'ahsapK'); g.awning(0, 2.9, -0.6, 2.0, 1.3, 0.5, 5); }, 0.5); }
    if (L === 3) { g.rod([-3.3, 0, 0.2], [-3.3, 5.2, 0.2], 0.08, 'ahsapK'); g.rod([3.4, 0, -0.9], [3.4, 5.2, -0.9], 0.08, 'ahsapK'); g.bunting([-3.3, 5.1, 0.2], [3.4, 5.1, -0.9], 0.7, 9); g.flag(3.4, 4.9, -0.9, 0.9, 1.2, 0.7); for (const x of [-0.6, 1.6]) g.lantern(x, 3.9, -0.3 - x * 0.1, 0.25, x > 0 ? 'isik' : '#ff9d7a'); g.cypress(0.2, -3.0, 3.2, 0.45); }
    g.bush(-0.2, 3.0, 0.42, 'gul'); g.em('kalp', 1.3, 3.6, 0.5, 0.16);
  },

  hamam(g, L) {
    const w = 'tas', cb = L === 1 ? 'turk' : g.A, H = 2.2 + L * 0.35, dome = (x, y, z, r, h, n = 9) => { // filgözü camlı kubbe
      g.cyl(x, y, z, r * 1.06, r * 1.06, 0.4, n, 'krem', { cap: false }); g.dome(x, y + 0.4, z, r, h, n, '#e9b48f', 4); const k = r > 1.6 ? 2 : 1;
      for (let j = 1; j <= k; j++) { const a = j * 0.42, m = r > 1.6 ? 6 : 4; for (let i = 0; i < m; i++) { const t = (i + j / 2) * TAU / m, R = r * cos(a) * 1.0, Y = y + 0.4 + h * sin(a); g.lit(0.3, 0.3, () => g.blob(x + sin(t) * R, Y, z + cos(t) * R, r * 0.13, '#ffcf7a')); } }
      g.lathe(x, y + 0.36 + h, z, [[0.12, 0], [0.22, 0.18], [0.05, 0.4], [0.14, 0.55], [0, 0.95]], 5, 'altin'); };
    g.box(0, 0, 0, 6.0, 0.4, 5.6, 'tasK'); g.box(0, 0.3, 0, 5.4, H, 5.0, w); g.box(0, H + 0.05, 0, 5.6, 0.28, 5.2, 'krem', { bot: true });
    for (let i = 0; i < 9; i++) if (i % 2 === 0) g.quad([-2.7 + i * 0.6, H - 0.35, 2.53], [-2.1 + i * 0.6, H - 0.35, 2.53], [-2.1 + i * 0.6, H - 0.02, 2.53], [-2.7 + i * 0.6, H - 0.02, 2.53], cb);
    // eyvan kapı
    g.box(0, 0.2, 2.7, 2.3, H + 0.5, 0.7, 'krem'); g.lathe(0, H + 0.7, 2.7, [[1.6, 0], [0, 0.7]], 4, cb, { a0: PI / 4, sz: 0.32 }); g.door(0, 0.3, 3.05, 1.1, 1.7, 0, 'cam', { frame: cb });
    g.box(0, 0, 3.4, 1.7, 0.22, 0.6, 'krem'); for (const a of [-1, 1]) { g.win(a * 1.95, 1.0, 2.5, 0.55, 0.85, 0, { arch: true, frame: 'krem' }); g.win(a * 2.7, 1.0, 1.0, 0.55, 0.85, a * PI / 2, { arch: true, frame: 'krem' }); g.win(a * 2.7, 1.0, -1.0, 0.55, 0.85, a * PI / 2, { arch: true, frame: 'krem' }); }
    const y = H + 0.3; dome(0, y + (L === 3 ? 0.9 : 0), 0, 1.75 + L * 0.12, 1.55 + L * 0.2, 10); if (L === 3) { g.cyl(0, y, 0, 2.35, 2.25, 0.95, 10, 'krem', { cap: true }); for (let i = 0; i < 5; i++) { const t = (i - 2) * TAU / 10; g.win(sin(t) * 2.16, y + 0.25, cos(t) * 2.16, 0.4, 0.45, t, { frame: cb }); } }
    if (L >= 2) for (const a of [-1, 1]) dome(a * 3.1, 1.6, -0.6, 0.95, 0.9, 7); if (L >= 2) for (const a of [-1, 1]) g.cyl(a * 3.1, 0, -0.6, 1.08, 1.05, 1.65, 7, w);
    if (L === 3) { for (const a of [-1, 1]) g.tr(a * 2.2, y, 1.9, () => { g.cyl(0, 0, 0, 0.45, 0.42, 0.3, 6, 'krem'); g.dome(0, 0.3, 0, 0.45, 0.5, 6, cb, 2); }); g.flag(-2.3, y, -2.1, 2.2, 1.3, 0.75); }
    g.chimney(1.9, y, -1.8, 1.6 + L * 0.3, 0.6, 'tuglaK', 0.0); g.em('buhar', 1.9, y + 2.2 + L * 0.3, -1.8, 1.4); g.em('buhar', 0, y + 2.6, 0, 0.5); g.em('kabarcik', 0, y + 2, 0.5, 0.35, '#d8f3f7');
  },

  ambar(g, L, v) {
    const s = v % 2 ? 1 : -1, W = 4.2, D = 5.0, H = 2.3 + L * 0.35, w = '#b5553f', x0 = L > 1 ? 0.9 * s : 0; // kırık çatılı kırmızı ambar
    g.box(x0, 0, 0, W + 0.3, 0.4, D + 0.3, 'tasK'); g.box(x0, 0.3, 0, W, H, D, w); const y = H + 0.3, rh = 2.3;
    const pr = [[W / 2 + 0.35, -0.2], [W / 2 - 0.35, rh * 0.62], [0, rh]], Z = D / 2 + 0.4, q = (a, sg, z) => [x0 + a[0] * sg, y + a[1], z];
    for (const a of [-1, 1]) for (let i = 0; i < 2; i++) { const f = (t, z) => q(t, a, z * a); g.quad(f(pr[i], Z), f(pr[i], -Z), f(pr[i + 1], -Z), f(pr[i + 1], Z), g.A, i ? 1.06 : 0.95); g.quad(f(pr[i], -Z), f(pr[i], Z), f(pr[i + 1], Z), f(pr[i + 1], -Z), 'ahsapK', 0.8); }
    for (const a of [-1, 1]) { const e = D / 2 * a, f = (X, Y) => [x0 + X * a, y + Y, e]; g.quad(f(-W / 2, 0), f(W / 2, 0), f(W / 2 - 0.4, rh * 0.6), f(-W / 2 + 0.4, rh * 0.6), w); g.tri(f(-W / 2 + 0.4, rh * 0.6), f(W / 2 - 0.4, rh * 0.6), f(0, rh - 0.08), w);
      for (const b of [-1, 1]) for (let i = 0; i < 2; i++) g.rod([x0 + pr[i][0] * b, y + pr[i][1], Z * a], [x0 + pr[i + 1][0] * b, y + pr[i + 1][1], Z * a], 0.1, 'krem', 4); }
    g.tr(x0, 0.3, D / 2, () => { g.box(0, 0, 0.05, 2.3, 2.15, 0.14, 'krem', { back: false }); g.box(0, 0.08, 0.1, 2.05, 1.95, 0.14, 'ahsap', { back: false }); for (const a of [-1, 1]) g.rod([-0.95 * a, 0.15, 0.19], [0.95 * a, 1.95, 0.19], 0.07, 'krem'); g.box(0, 2.0, 0.14, 0.12, 0.01, 0.1, 'krem');
      g.box(0, H + 0.25, 0.03, 1.05, 1.0, 0.14, 'krem', { back: false }); g.lit(0.12, 0, () => g.quad([-0.4, H + 0.36, 0.13], [0.4, H + 0.36, 0.13], [0.4, H + 1.12, 0.13], [-0.4, H + 1.12, 0.13], 'isik'));
      g.rod([0, H + 1.75, -0.2], [0, H + 1.75, 1.0], 0.1, 'ahsapK'); g.rod([0, H + 1.75, 0.9], [0, H + 0.15, 0.9], 0.03, 'krem', 3); g.sack(0, 0.9, 0.32, H - 0.35); });
    for (const a of [-1, 1]) g.win(x0 + a * W / 2, 1.3, 0, 0.8, 0.6, a * PI / 2, { frame: 'krem' });
    const X = x0 - s * 2.9; g.crate(X, 2.0, 0.95, 0.3); g.sack(X + 0.1 * s, 0.9, 0.42); if (L === 1) { g.crate(X + 0.1, 2.0, 0.6, 0.8, 0.8); g.crate(-X, 1.4, 0.9, 0.2); g.barrel(-X, 0.2, 0.4); }
    const silo = (x, z, r, h) => { g.lathe(x, 0, z, [[r, 0], [r, h]], 9, 'tahta', { cap: false }); for (const t of [0.3, 0.68]) g.cyl(x, h * t, z, r * 1.05, r * 1.05, 0.16, 9, 'ahsapK', { cap: false }); g.lathe(x, h, z, [[r * 1.18, -0.05], [r * 0.75, 0.55], [0, 1.25]], 9, g.A); g.blob(x, h + 1.3, z, 0.16, 'altin'); };
    if (L >= 2) silo(X + 0.25 * s, -0.9, 1.05, L === 3 ? 6.2 : 4.2); if (L === 3) { silo(X + 0.55 * s, 0.75 + 0.35, 0.78, 4.4); g.flag(x0, y + rh, -1.6, 1.7, 1.4, 0.8); g.lathe(x0, y + rh - 0.35, 0.6, [[0.75, 0], [0.7, 0.9]], 4, 'krem', { a0: PI / 4 }); g.lathe(x0, y + rh + 0.55, 0.6, [[1.0, 0], [0, 0.8]], 4, g.AK, { a0: PI / 4 }); g.barrel(x0 + s * 2.6, 1.7, 0.42); }
  },

  vinc(g, L) {
    const H = 4.2 + L * 1.5, r = 1.35; g.lathe(0, 0, 0, [[3.4, 0], [3.2, 0.35]], 6, 'tahta', { a0: PI / 6 });
    // kafes kule
    for (const a of [-1, 1]) for (const b of [-1, 1]) g.rod([a * r, 0.3, b * r], [a * r * 0.62, H, b * r * 0.62], 0.16, 'ahsap', 4, 0.13);
    const n = 1 + L, at = t => r * (1 - 0.38 * t); for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, y0 = 0.3 + (H - 0.3) * t0, y1 = 0.3 + (H - 0.3) * t1, a = at(t0), b = at(t1); for (let k = 0; k < 4; k++) g.tr(0, 0, 0, () => { g.rod(i % 2 ? [-a, y0, a] : [a, y0, a], i % 2 ? [b, y1, b] : [-b, y1, b], 0.07, 'ahsapA', 3); g.rod([-b, y1, b], [b, y1, b], 0.09, 'ahsapK', 3); }, k * PI / 2); }
    // koşu çarkı (sincap çarkı)
    g.tr(1.9, 1.75, 0.6, () => { g.mov(1, [0, 0, 0], [0, 0, 1], 1.1, 0, () => { const N = 10; for (const z of [-0.45, 0.45]) for (let i = 0; i < N; i++) { const p = (a, R) => [sin(a) * R, cos(a) * R, z], a = i * TAU / N, b = a + TAU / N; g.quad(p(a, 1.45), p(a, 1.2), p(b, 1.2), p(b, 1.45), 'ahsap'); g.quad(p(b, 1.45), p(b, 1.2), p(a, 1.2), p(a, 1.45), 'ahsap', 0.85); } for (let i = 0; i < N; i++) { const a = i * TAU / N; g.rod([sin(a) * 1.32, cos(a) * 1.32, -0.5], [sin(a) * 1.32, cos(a) * 1.32, 0.5], 0.08, 'tahta', 3); } for (const a of [0, PI / 2]) g.rod([sin(a) * 1.25, cos(a) * 1.25, 0.45], [-sin(a) * 1.25, -cos(a) * 1.25, 0.45], 0.07, 'ahsapK', 3); }); for (const z of [-0.7, 0.7]) { g.rod([-0.6, -1.5, z], [0, 0.05, z], 0.1, 'ahsapK'); g.rod([0.6, -1.5, z], [0, 0.05, z], 0.1, 'ahsapK'); } });
    // dönen kol
    const R = 3.0 + L * 0.35; g.mov(2, [0, H, 0], [0, 1, 0], 0.55, 0.75, () => g.tr(0, H, 0, () => {
      g.cyl(0, 0, 0, 1.15, 1.15, 0.28, 8, 'ahsapK', { bot: true }); g.box(0, 0.28, -0.1, 1.5, 1.35, 1.6, 'krem'); g.hip(0, 1.7, -0.1, 1.5, 1.6, 0.9, g.A, 0.25, 0.15);
      g.rod([0, 1.2, 0.4], [0, 2.6, R], 0.17, 'ahsap', 4, 0.12); g.rod([0, 0.5, 0.6], [0, 2.1, R * 0.62], 0.1, 'ahsapA'); g.rod([0, 2.8, 0], [0, 2.65, R - 0.1], 0.035, 'krem', 3); g.box(0, 0.35, -1.6, 1.0, 0.9, 0.9, 'tasM', { bot: true }); g.rod([0, 2.6, 0], [0, 1.0, -1.8], 0.05, 'krem', 3); g.gear(0, 2.6, R, 0.32, 0.18, 4, 'altin');
      const d = H * 0.52; g.rod([0, 2.5, R + 0.1], [0, 2.4 - d, R + 0.1], 0.04, 'krem', 3); g.lathe(0, 1.3 - d, R + 0.1, [[0.5, 0], [0.8, 0.85]], 7, 'bakir', { bot: true }); for (const a of [-1, 1]) g.rod([a * 0.72, 2.1 - d, R + 0.1], [0, 2.75 - d, R + 0.1], 0.05, 'demirK', 3); g.blob(0.2, 2.15 - d, R, 0.42, 'ahsapA', 0.6); g.blob(-0.25, 2.15 - d, R + 0.3, 0.35, 'seftali', 0.6);
    }));
    g.crate(-2.4, 1.0, 0.95, 0.3); g.crate(-2.5, -0.3, 0.75, 0.9); g.lantern(1.2, H * 0.55, 1.2, 0.2); if (L > 1) { g.crate(-2.4, 1.0, 0.65, 0.7, 0.8); g.box(-0.2, 0.3, -2.3, 2.6, 1.7, 1.4, 'krem'); g.gable(-0.2, 2.0, -2.3, 1.4, 2.6, 0.9, g.A, 'krem', { ry: PI / 2, ov: 0.25 }); g.win(-0.2, 0.8, -3.0, 0.7, 0.7, PI); g.win(-1.5, 0.8, -2.3, 0.6, 0.7, -PI / 2); g.barrel(1.7, -1.9, 0.4); }
    if (L === 3) { for (const a of [-1, 1]) g.flag(a * 0.85, H * 0.66, 0.9, 0.1, 1.2, 0.7, a > 0 ? g.A : 'bal', a > 0 ? 0.3 : PI - 0.3, false); g.bunting([-2.9, 0.4, 0.4], [-0.9, H * 0.85, 0.7], 0.5, 6); g.crate(-1.5, 2.2, 0.8, 0.1); g.sack(-0.6, 2.5, 0.38); }
  },

  pazar(g, L) {
    const n = 12, R = 2.9 + L * 0.12, H = 2.5 + L * 0.15, st = (j, i) => (i % 2 ? 'krem' : g.A); g.lathe(0, 0, 0, [[4.0, 0], [3.9, 0.12]], 6, 'yolK', { a0: PI / 6 });
    const tent = (y, r, h, m) => { g.lathe(0, y, 0, [[r, 0], [r * 0.52, h * 0.38], [r * 0.2, h * 0.75], [0.07, h]], m, st); for (let i = 0; i < m; i++) { const a = i * TAU / m, b = a + TAU / m, c = (a + b) / 2, A = [sin(a) * r, y, cos(a) * r], B = [sin(b) * r, y, cos(b) * r], M = [sin(c) * r * 1.0, y - 0.55, cos(c) * r]; const q = i % 2 ? 'krem' : g.A; g.tri(A, M, B, q, 0.95); g.tri(B, M, A, q, 0.7); g.tri(A, B, [0, y + h * 0.3, 0], q, 0.6); } };
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + PI / 12; g.rod([sin(a) * (R - 0.25), 0, cos(a) * (R - 0.25)], [sin(a) * (R - 0.25), H + 0.1, cos(a) * (R - 0.25)], 0.09, 'ahsap'); }
    let top; if (L < 3) { tent(H, R, 2.7 + L * 0.2, n); top = H + 2.7 + L * 0.2; } else { g.lathe(0, H, 0, [[R, 0], [R * 0.45, 1.5]], n, st, { cap: false }); for (let i = 0; i < n; i++) { const a = i * TAU / n, b = a + TAU / n, c = (a + b) / 2, q = i % 2 ? 'krem' : g.A; g.tri([sin(a) * R, H, cos(a) * R], [sin(c) * R, H - 0.55, cos(c) * R], [sin(b) * R, H, cos(b) * R], q); g.tri([sin(b) * R, H, cos(b) * R], [sin(c) * R, H - 0.55, cos(c) * R], [sin(a) * R, H, cos(a) * R], q, 0.7); } g.cyl(0, H + 1.5, 0, R * 0.44, R * 0.44, 0.9, n, 'krem', { cap: false }); g.lit(0.25, 0, () => { for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + PI / 12; g.tr(sin(a) * R * 0.44, H + 1.8, cos(a) * R * 0.44, () => g.quad([-0.22, 0, 0], [0.22, 0, 0], [0.22, 0.55, 0], [-0.22, 0.55, 0], 'isik'), a); } }); tent(H + 2.4, R * 0.66, 2.3, n); top = H + 4.7; }
    g.flag(0, top - 0.1, 0, 1.4, 1.5, 0.8, 'bal'); g.lantern(0, H - 0.6, 0, 0.4, 'isik', { day: 0.5 });
    // tezgâhlar: rengârenk meyveler
    const stall = (x, z, ry, cs) => g.tr(x, 0.1, z, () => { g.box(0, 0, 0, 1.9, 0.75, 0.9, 'ahsapA'); g.box(0, 0.75, 0.05, 2.0, 0.12, 1.05, 'ahsapK', { tcol: 'ahsap' }); cs.forEach((c, i) => { const X = (i - 1) * 0.62; g.blob(X, 0.98, 0.2, 0.22, c); g.blob(X + 0.18, 0.98, -0.12, 0.2, c); g.blob(X, 1.2, 0.05, 0.19, c); }); }, ry);
    stall(0, 1.7, 0, ['kiremit', 'bal', 'yesilA']); stall(-1.6, -0.7, -PI * 0.62, ['mor', 'gul', 'seftali']); stall(1.7, -0.7, PI * 0.62, ['bal', 'yesil', 'kizil']);
    if (L >= 2) for (const a of [-1, 1]) g.tr(a * 3.2, 0, 1.5, () => { g.box(0, 0, 0, 1.3, 0.8, 0.8, 'ahsapA'); for (let i = 0; i < 3; i++) g.sack(-0.4 + i * 0.4, 0, 0.2, 0.8, ['bal', 'kizil', 'cam'][i]); for (const b of [-1, 1]) g.rod([b * 0.62, 0, 0.5], [b * 0.62, 1.9, 0.5], 0.05, 'ahsapK', 3); g.awning(0, 2.35, -0.45, 1.6, 1.1, 0.4, 5, 0, a > 0 ? 'turk' : 'bal'); }, a * 0.9);
    if (L === 3) { for (let i = 0; i < 6; i += 1) { const a = i * TAU / 6 + PI / 12, b = a + TAU / 6; if (i % 2 === 0) g.bunting([sin(a) * 4, 3.0, cos(a) * 3.6], [sin(b) * 4, 3.0, cos(b) * 3.6], 0.4, 5); g.rod([sin(a) * 4, 0, cos(a) * 3.6], [sin(a) * 4, 3.1, cos(a) * 3.6], 0.05, 'ahsapK', 3); g.lantern(sin(a) * 4, 3.0, cos(a) * 3.6, 0.18); } }
    g.crate(-2.7, -2.2, 0.8, 0.4); g.sack(2.6, -2.3, 0.4); g.em('parilti', 0, 2, 1.7, 0.2);
  },

  rasathane(g, L) {
    const H = 3.6 + L * 1.5, R = 2.15, n = 10; g.lathe(0, 0, 0, [[3.3, 0], [3.0, 0.5], [2.6, 0.5], [2.4, 0.9]], 10, 'tasK');
    g.lathe(0, 0.5, 0, [[2.5, 0], [R * 0.9, H * 0.5], [R, H - 0.4]], n, j => (j ? 'krem' : 'tas')); g.lathe(0, H - 0.1, 0, [[R + 0.05, 0], [R + 0.5, 0.35], [R + 0.5, 0.6]], n, 'ahsapK'); g.cyl(0, H * 0.52, 0, R * 0.98, R * 0.98, 0.25, n, g.A, { cap: false });
    g.door(0, 0.5, 2.38, 1.0, 1.6, 0, 'mor'); g.box(0, 0, 2.9, 1.8, 0.3, 1.0, 'tas'); for (let i = 1; i < 5; i++) { const a = i * TAU / 5; g.win(sin(a) * R * 0.96, 1.6 + (i % 2) * 0.7, cos(a) * R * 0.96, 0.55, 0.95, a, { arch: true, frame: 'mor' }); g.win(sin(a + 0.6) * R * 0.94, H - 1.5, cos(a + 0.6) * R * 0.94, 0.5, 0.85, a + 0.6, { arch: true, frame: 'mor' }); }
    // yarıklı kubbe: öndeki dilim ışıklı
    const y = H + 0.5, r = R + 0.12; g.dome(0, y, 0, r, 2.0, n, (j, i) => (i === 0 || i === n - 1 ? 'morK' : i % 2 ? g.A : mixHex(g.A, 'krem', 0.12)), 4); g.lit(0.25, 0, () => { const p = i => { const a = 0.08 + i * 0.34; return [y + 2.02 * sin(a), (r + 0.04) * cos(a)]; }; for (let i = 0; i < 4; i++) { const [a, b] = p(i), [c, d] = p(i + 1), w = 0.42; g.quad([-w, a, b], [w, a, b], [w, c, d], [-w, c, d], 'isik'); } }); g.lathe(0, y + 1.95, 0, [[0.25, 0], [0.1, 0.3], [0.24, 0.5], [0, 0.95]], 6, 'altin');
    // bakır teleskop
    const T = 2.6 + L * 0.7; g.mov(2, [0, y + 0.8, 0.2], [1, 0, 0], 0.35, 0.16, () => g.tr(0, y + 0.75, 0.3, () => g.lathe(0, 0, 0, [[0.34, -0.3], [0.36, T * 0.45], [0.48, T * 0.45], [0.5, T * 0.8], [0.64, T * 0.82], [0.72, T]], 8, j => (j === 1 || j === 3 ? 'altin' : 'bakir')), 0, 0.92)); g.mov(2, [0, y + 0.8, 0.2], [1, 0, 0], 0.35, 0.16, () => g.lit(0.55, 0.3, () => g.tr(0, y + 0.75, 0.3, () => g.lathe(0, T + 0.01, 0, [[0.6, 0], [0, 0.1]], 8, '#bfeaf5'), 0, 0.92)));
    if (L >= 2) { g.cyl(-2.9, 0, -1.2, 1.15, 1.05, 2.6, 8, 'tas'); g.cone(-2.9, 2.55, -1.2, 1.45, 1.6, 8, g.AK); g.win(-2.9, 1.0, -0.1, 0.5, 0.8, 0, { arch: true, frame: 'mor' }); g.box(2.9, 0, 0.8, 0.9, 0.7, 0.9, 'tas'); }
    const arm = (x, yy, z, q) => { g.cyl(x, yy, z, q * 0.35, q * 0.12, q * 0.9, 6, 'altin'); for (const [ax, sp] of [[[0, 1, 0], 0.9], [[1, 0, 0], 0.6]]) g.mov(1, [x, yy + q * 1.9, z], ax, sp, 0, () => { const N = 10; for (let i = 0; i < N; i++) { const a = i * TAU / N, b = a + TAU / N, p = t => (ax[0] ? [x, yy + q * 1.9 + cos(t) * q, z + sin(t) * q] : [x + cos(t) * q * 0.85, yy + q * 1.9 + sin(t) * q * 0.85, z]); g.rod(p(a), p(b), q * 0.08, 'altin', 3); } }); g.blob(x, yy + q * 1.9, z, q * 0.35, 'turk'); }; // zaman küresi
    if (L >= 2) arm(2.9, 0.7, 0.8, L === 3 ? 0.95 : 0.75);
    if (L === 3) { for (let i = 0; i < n; i++) { const a = i * TAU / n; g.rod([sin(a) * (R + 0.45), H + 0.5, cos(a) * (R + 0.45)], [sin(a) * (R + 0.45), H + 1.05, cos(a) * (R + 0.45)], 0.05, 'altin', 3); const b = a + TAU / n; g.rod([sin(a) * (R + 0.45), H + 1.05, cos(a) * (R + 0.45)], [sin(b) * (R + 0.45), H + 1.05, cos(b) * (R + 0.45)], 0.05, 'altin', 3); } g.flag(-2.9, 4.0, -1.2, 1.6, 1.3, 0.75); }
    g.cypress(1.9, -2.7, 2.6, 0.45); g.em('parilti', 0, y + 3, 1.8, 0.35);
  },

  marangoz(g, L) {
    const w = 'tahta'; // rüzgârla çalışan bıçkıhane
    g.lathe(0, 0, 0, [[4.0, 0], [3.9, 0.12]], 6, 'toprak', { a0: PI / 6 });
    const x = -1.3, z = -0.7, H = 3.3 + L * 1.05; g.lathe(x, 0, z, [[1.95, 0], [1.85, 0.7], [1.25, H]], 8, j => (j ? 'krem' : 'tas'), { cap: false }); for (let i = 1; i < 3; i++) g.cyl(x, H * 0.36 * i, z, 1.92 - i * 0.22, 1.9 - i * 0.22, 0.16, 8, 'ahsapK', { cap: false });
    g.lathe(x, H, z, [[1.6, -0.05], [1.25, 0.6], [0.5, 1.35], [0, 1.9]], 8, g.A); g.door(x, 0.05, z + 1.82, 0.95, 1.5, 0, 'ahsap'); g.win(x - 1.45, H * 0.52, z, 0.5, 0.75, -PI / 2); g.win(x, H * 0.55, z - 1.45, 0.5, 0.75, PI);
    // kanatlar
    const hy = H + 0.35, hz = z + 1.75, S = 2.2 + L * 0.4; g.rod([x, hy, z], [x, hy, hz + 0.2], 0.2, 'ahsapK', 5); g.mov(1, [x, hy, hz], [0, 0, 1], -1.3, 0, () => { for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4, c = cos(a), s = sin(a), p = (u, t, o = 0) => [x + s * u + c * t, hy + c * u - s * t, hz + 0.12 + o]; g.rod(p(0, 0), p(S, 0), 0.08, 'ahsapK', 4, 0.05); const q = [p(0.55, 0.04, 0.04), p(0.55, 0.78, -0.12), p(S, 0.78, -0.12), p(S, 0.04, 0.04)], cc = i % 2 ? 'krem' : g.AL; g.quad(q[0], q[3], q[2], q[1], cc); g.quad(q[1], q[2], q[3], q[0], cc, 0.85); for (const u of [0.55, S * 0.52, S]) g.rod(p(u, 0, 0.08), p(u, 0.8, -0.08), 0.04, 'ahsap', 3); } g.blob(x, hy, hz + 0.2, 0.32, 'altin'); });
    // sundurma ve dev testere
    const X = 1.9, sr = 0.85 + L * 0.17; g.tr(X, 0, -0.2, () => { for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(a * 1.3, 0, b * 1.5, 0.2, 2.3, 0.2, 'ahsap'); g.gable(0, 2.3, 0, 2.7, 3.2, 1.15, L > 1 ? g.A : 'ahsap', w, { ov: 0.3 }); g.box(0, 0.1, 0.2, 1.2, 0.8, 3.4, 'ahsapA'); });
    g.mov(1, [X, 0.95, 1.9], [0, 0, 1], 5, 0, () => g.gear(X, 0.95, 1.9, sr, 0.1, 10, '#c9c3cf', 'kiremit', 0.2, true)); g.box(X, 0, 1.9, 0.5, 0.75, 0.5, 'ahsapK');
    const log = (lx, ly, lz, r = 0.3, l = 1.9, ry = 0) => g.tr(lx, ly, lz, () => { g.rod([-l / 2, 0, 0], [l / 2, 0, 0], r, 'ahsap', 6); for (const s of [-1, 1]) g.tr(s * l / 2, 0, 0, () => { for (let i = 1; i < 5; i++) { const p = k => [0, sin((k + 0.5) * TAU / 6) * r, cos((k + 0.5) * TAU / 6) * r]; g.tri(p(0), s > 0 ? p(i + 1) : p(i), s > 0 ? p(i) : p(i + 1), 'tahta'); } }); }, ry);
    log(-0.2, 0.4, 2.9); log(0.1, 0.4, 2.3 + 0.05); log(0, 0.92, 2.65); if (L > 1) { for (let i = 0; i < 4; i++) g.box(-2.9 + i * 0.05, 0.12 + i * 0.2, 1.6, 0.9, 0.16, 2.0, i % 2 ? 'tahta' : 'ahsapA', { ry: 0.5 }); g.chimney(X + 0.7, 2.7, -1.0, 1.5, 0.5, 'tasK', 0.4); }
    if (L === 3) { g.box(X, 2.25, -0.8, 2.5, 1.6, 2.0, w); g.gable(X, 3.85, -0.8, 2.5, 2.0, 1.2, g.A, w, { ov: 0.3 }); g.win(X, 2.75, 0.2, 0.8, 0.75, 0); g.win(X + 1.25, 2.75, -0.8, 0.6, 0.75, PI / 2); g.flag(x, H + 1.75, z, 1.4, 1.3, 0.75); // dükkân tabelası: sandalye
      g.tr(3.3, 1.5, 1.1, () => { g.box(0, 0.5, 0, 0.6, 0.1, 0.6, 'bal', { bot: true }); g.box(0, 0.6, -0.27, 0.6, 0.75, 0.08, 'bal'); for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(a * 0.25, 0, b * 0.25, 0.09, 0.5, 0.09, 'ahsap', { top: false }); g.box(0, -1.5, 0, 0.2, 1.5, 0.2, 'ahsapK'); }, 0.4); }
    g.em('talas', X, 1.4, 2.0, 2.2, '#eec98f');
  },

  camocagi(g, L) {
    const kiln = (x, z, R, H) => { g.lathe(x, 0, z, [[R, 0], [R * 0.98, H * 0.3], [R * 0.72, H * 0.62], [R * 0.42, H * 0.85], [R * 0.36, H], [R * 0.46, H + 0.12], [R * 0.46, H + 0.45]], 9, (j, i) => (j === 0 ? 'tuglaK' : j >= 4 ? g.A : (i + j) % 3 ? '#dc8f62' : '#cf7c55')); g.tr(x, 0, z, () => { g.box(0, 0, R * 0.9, R * 0.95, R * 0.95, 0.55, 'tasK'); g.lathe(0, R * 0.95, R * 0.9, [[R * 0.62, 0], [0, 0.4]], 4, 'tasK', { a0: PI / 4, sz: 0.45 }); g.lit(0.75, 0.85, () => { const e = R * 0.9 + 0.3, a = R * 0.3; g.quad([-a, 0.25, e], [a, 0.25, e], [a, R * 0.55, e], [-a, R * 0.55, e], 'kor'); g.tri([-a, R * 0.55, e], [a, R * 0.55, e], [0, R * 0.82, e], '#ffb04d'); }); }); g.em('duman', x, H + 0.8, z, 0.9); g.em('kor', x, H + 0.6, z, 0.8); };
    const bottle = (x, y, z, s, c, k = 0) => g.lit(0.62, 0.1, () => g.lathe(x, y, z, k ? [[s * 0.6, 0], [s, s * 0.7], [s * 0.3, s * 1.7], [s * 0.3, s * 2.3], [s * 0.45, s * 2.45]] : [[s * 0.4, 0], [s, s], [s * 0.5, s * 1.8], [0, s * 2]], 7, c));
    const GL = ['#6fd6c9', '#ff9db0', '#ffd166', '#9ab8ff', '#a6e07a'];
    g.lathe(0, 0, 0, [[4.0, 0], [3.9, 0.12]], 6, 'yol', { a0: PI / 6 }); kiln(-1.2, -0.8, 2.2 + L * 0.1, 4.0 + L * 0.95);
    // tezgâh ve raflar
    g.tr(2.4, 0, 0.4, () => { g.box(0, 0, 0, 1.0, 0.95, 3.2, 'ahsapA'); g.box(0, 0.95, 0, 1.15, 0.12, 3.4, 'ahsapK', { tcol: 'ahsap' }); for (let i = 0; i < 4; i++) bottle(0, 1.07, -1.2 + i * 0.8, 0.27 + (i % 2) * 0.07, GL[i], i % 2); for (const b of [-1.6, 1.6]) g.rod([0.5, 0, b], [0.5, 3.0, b], 0.07, 'ahsapK'); g.awning(0.75, 3.1, 0, 3.7, 1.9, 0.75, 6, -PI / 2); });
    // üfleme borusu ve şişen cam balon
    g.tr(0.55, 0, 2.6, () => { g.rod([-0.9, 1.0, 0], [0.75, 1.9, 0], 0.05, 'demir'); g.rod([-0.5, 0, 0], [-0.5, 1.25, 0], 0.07, 'ahsapK'); g.rod([0.3, 0, 0], [0.3, 1.65, 0], 0.07, 'ahsapK'); g.lit(0.85, 0.5, () => g.ball(1.15, 2.1, 0, 0.42 + L * 0.06, '#ffb27a', 8, 5)); });
    if (L >= 2) { kiln(-2.9, 1.6, 0.95, 2.2); g.crate(1.2, -2.6, 0.9, 0.2); bottle(1.2, 0.77, -2.6, 0.38, GL[3], 1); g.sack(2.3, -2.3, 0.45, 0, '#f0cf82'); }
    if (L === 3) { // dev cam küre kulesi
      g.tr(1.0, 0, -1.6, () => { g.cyl(0, 0, 0, 0.95, 0.8, 5.6, 7, 'krem'); g.lathe(0, 5.6, 0, [[0.85, 0], [1.2, 0.3], [0.9, 0.5]], 7, 'altin'); g.lit(0.7, 0.15, () => g.ball(0, 7.0, 0, 1.15, (j, i) => GL[(i + j) % 5], 9, 6)); g.lathe(0, 8.1, 0, [[0.2, 0], [0, 0.6]], 5, 'altin'); g.win(0.86, 3.4, 0, 0.5, 0.8, PI / 2, { arch: true }); g.win(0, 3.4, 0.86, 0.5, 0.8, 0, { arch: true }); }); g.flag(-1.2, 7.1, -0.8, 1.2, 1.3, 0.7); }
    else g.box(1.0, 0, -1.4, 0.8, 0.8, 0.8, 'tasK');
    g.em('kabarcik', 1.7, 2.8, 2.6, 0.7, '#a8e8e0');
  },

  iksirhane(g, L, v) {
    const liq = v % 2 ? '#8ff06a' : '#d678ff', x = -0.9, z = -1.0, H = 2.8 + L * 1.15, r = 1.75;
    g.lathe(0, 0, 0, [[4.0, 0], [3.9, 0.12]], 6, '#8d7a96', { a0: PI / 6 });
    // eğri büğrü kule
    g.lathe(x, 0, z, [[r * 1.12, 0], [r, 0.6], [r * 0.8, H * 0.55], [r * 0.98, H]], 8, j => (j ? '#d9c3e0' : 'tasM')); g.cyl(x, H - 0.15, z, r * 1.12, r * 1.12, 0.22, 8, 'ahsapK', { bot: true });
    const tip = g.hat(x, H + 0.05, z, r * 1.5, 2.9 + L * 0.45, 8, g.A, 0.9, (j, i) => (j === 0 && i % 2 ? g.AK : g.A)); g.lit(0.5, 0.2, () => g.blob(tip[0], tip[1] + 0.1, tip[2], 0.28, liq));
    g.door(x, 0.1, z + 1.72, 0.95, 1.55, 0, 'morK', { frame: 'ahsapK' }); g.win(x, H * 0.62, z + r * 0.84, 0.75, 0.85, 0, { arch: true, col: liq, day: 0.35 }); g.win(x - r * 0.88, H * 0.6, z, 0.55, 0.8, -PI / 2, { arch: true, col: liq, day: 0.35 }); g.win(x + r * 0.9, H * 0.7, z, 0.5, 0.7, PI / 2, { arch: true, col: liq, day: 0.35 }); g.win(x, H * 0.6, z - r * 0.88, 0.5, 0.7, PI, { arch: true, col: liq, day: 0.35 });
    // kocaman kazan
    const R = 1.15 + L * 0.12, cx = 1.85, cz = 1.15; g.lit(0.8, 0.8, () => { for (let i = 0; i < 5; i++) { const a = i * TAU / 5; g.cone(cx + sin(a) * 0.55, 0.08, cz + cos(a) * 0.55, 0.32, 0.75, 4, i % 2 ? 'kor' : '#ffc24d'); } });
    for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + 0.5; g.rod([cx + sin(a) * 1.15, 0.15, cz + cos(a) * 1.15], [cx + sin(a) * 0.2, 0.22, cz + cos(a) * 0.2], 0.13, 'ahsapK'); }
    g.mov(2, [cx, 0.6, cz], [0.4, 0, 1], 7, 0.035, () => { g.lathe(cx, 0.6, cz, [[R * 0.45, 0], [R * 0.95, R * 0.42], [R, R * 0.95], [R * 0.82, R * 1.3], [R * 0.98, R * 1.42]], 10, j => (j === 3 ? 'demir' : 'demirK'), { cap: false }); g.lathe(cx, 0.6, cz, [[R * 0.98, R * 1.42], [R * 0.8, R * 1.36]], 10, 'demir', { cap: false }); });
    g.lit(0.75, 0.35, () => g.lathe(cx, 0.6 + R * 1.3, cz, [[R * 0.85, 0], [0, 0.08]], 10, liq)); for (const s of [-1, 1]) g.rod([cx + s * R * 1.0, 0.6 + R * 0.9, cz], [cx + s * R * 1.25, 0.6 + R * 0.75, cz], 0.1, 'demir');
    g.mov(2, [cx, 0.6 + R, cz], [0.3, 0, 1], 2.2, 0.28, () => g.rod([cx, 0.6 + R * 0.9, cz], [cx + 0.5, 0.6 + R * 2.6, cz - 0.2], 0.09, 'ahsapA')); g.em('kabarcik', cx, 0.8 + R * 1.5, cz, 3.2, liq); g.em('buhar', cx, 1 + R * 1.5, cz, 0.5);
    const mush = (a, b, c, s, q) => { g.cyl(a, b, c, 0.16 * s, 0.12 * s, 0.5 * s, 5, 'krem', { cap: false }); g.lathe(a, b + 0.45 * s, c, [[0.45 * s, 0], [0.34 * s, 0.24 * s], [0, 0.42 * s]], 7, q); }; mush(-3.0, 0.1, 1.1, 1.6, 'kizil'); mush(-2.4, 0.1, 1.9, 1.0, 'bal'); mush(-3.2, 0.1, 0.1, 0.9, 'gul');
    const flask = (a, b, c, s, q) => { g.lit(0.55, 0.2, () => g.lathe(a, b, c, [[s * 0.5, 0], [s, s * 0.6], [s * 0.85, s * 1.2], [s * 0.28, s * 1.8]], 8, q, { cap: false })); g.lathe(a, b + s * 1.8, c, [[s * 0.28, 0], [s * 0.28, s * 0.5], [s * 0.4, s * 0.55], [s * 0.3, s * 0.9]], 6, j => (j > 1 ? 'ahsapA' : 'krem')); };
    if (L >= 2) { g.box(-0.2, 0.1, 3.1, 2.0, 0.7, 0.6, 'ahsapA'); ['#6fd6c9', '#ff9db0', '#ffd166'].forEach((c, i) => flask(-0.85 + i * 0.62, 0.8, 3.1, 0.24, c)); g.cyl(1.5, 0, -2.2, 1.0, 0.85, 3.2, 7, '#c8b0d4'); g.hat(1.5, 3.2, -2.2, 1.35, 2.2, 7, g.AK, -0.7); g.win(1.5, 1.8, -1.32, 0.5, 0.7, 0, { arch: true, col: liq, day: 0.35 }); g.win(2.4, 1.8, -2.2, 0.5, 0.7, PI / 2, { arch: true, col: liq, day: 0.35 }); mush(-0.9 - 1.5, H + 0.75, z + 0.5, 0.9, 'kizil'); }
    if (L === 3) { g.box(3.0, 0, -0.8, 1.0, 1.2, 1.0, 'tasM'); flask(3.0, 1.2, -0.8, 0.8, liq); g.flag(1.0, 5.1, -2.2, 1.5, 1.2, 0.7); g.rod([x + r, H * 0.75, z + 0.7], [cx, H * 0.75 + 0.4, cz], 0.09, 'bakir'); g.rod([cx, H * 0.75 + 0.45, cz], [cx, 0.6 + R * 2.4, cz], 0.09, 'bakir'); g.chimney(x - 0.9, H + 0.9, z - 0.9, 2.0, 0.5, 'tasM', 0.6); }
  },

  dondurmaci(g, L) {
    const n = 8, R = 2.5, H = 2.5; g.lathe(0, 0, 0, [[3.5, 0], [3.35, 0.25]], 8, '#f7c9d4'); g.lathe(0, 0.2, 0, [[R, 0], [R, 1.0], [R * 0.92, 1.0]], n, (j, i) => (j ? 'krem' : i % 2 ? 'krem' : '#ffb3c4'), { a0: PI / 8 });
    for (let i = 0; i < n; i++) { const a = (i + 0.5) * TAU / n; g.rod([sin(a) * 2.35, 1.1, cos(a) * 2.35], [sin(a) * 2.35, H + 0.2, cos(a) * 2.35], 0.1, 'beyaz'); } g.lit(0.35, 0.3, () => g.cyl(0, 1.15, 0, 1.5, 1.5, H - 1.05, n, '#ffd9a0', { cap: false }));
    for (let i = 0; i < n; i++) g.awning(sin(i * TAU / n) * 1.7, H + 0.75, cos(i * TAU / n) * 1.7, 2.3, 1.35, 0.6, 3, i * TAU / n, i % 2 ? g.A : 'krem', i % 2 ? 'krem' : g.A); g.cyl(0, H + 0.55, 0, 2.0, 1.75, 0.5, n, 'beyaz');
    // çatıda dev külah
    const c = 0.92 + L * 0.06, y = H + 1.0; g.lathe(0, y - 0.2, 0, [[0.35, 0], [0.75 * c, 0.9], [1.4 * c, 2.7 * c], [1.55 * c, 2.7 * c], [1.55 * c, 3.05 * c]], 10, (j, i) => (j > 1 ? '#c98544' : (i + j) % 2 ? '#e8ab62' : '#d6924e'));
    const S = [['#ff9fb8', 1.5], ['#fff2d8', 1.28], ['#9fdcc4', 1.05]]; let yy = y + 2.9 * c; for (let i = 0; i < L; i++) { const r = S[i][1] * c, w = i ? 0.12 * (i % 2 ? 1 : -1) : 0; g.lathe(w, yy, 0, [[r * 0.95, -0.25], [r * 1.12, -0.05], [r * 1.0, r * 0.4], [r * 0.72, r * 0.85], [0, r * 1.12]], 10, S[i][0]); for (let k = 0; k < 4; k++) { const a = k * 1.7 + i; g.lathe(w + sin(a) * r * 1.02, yy - 0.5, cos(a) * r * 1.02, [[0, 0], [0.2, 0.25], [0.18, 0.55]], 5, S[i][0], { cap: false }); } yy += r * 0.98; }
    const r = S[L - 1][1] * c; g.ball(0.05, yy + 0.38, 0, 0.36, 'kizil', 7, 5); g.rod([0.05, yy + 0.7, 0], [0.4, yy + 1.35, 0.1], 0.045, 'yesilK', 3); g.rod([r * 0.5, yy - r * 0.45, -r * 0.2], [r * 1.05, yy + 0.95, -r * 0.5], 0.19, '#c98544', 6); if (L > 1) for (let i = 0; i < 9; i++) { const a = i * 2.4, q = S[0][1] * c; g.rod([sin(a) * q * 0.98, y + 2.9 * c + 0.3, cos(a) * q * 0.98], [sin(a + 0.16) * q * 0.94, y + 2.9 * c + 0.55, cos(a + 0.16) * q * 0.94], 0.06, ['bal', 'turk', 'kizil', 'krem'][i % 4], 3); }
    g.tr(0, 0, 2.6, () => { for (const [a, q] of [[-0.6, '#ff9fb8'], [0, '#fff2d8'], [0.6, '#9fdcc4']]) { g.lathe(a, 1.2, -0.2, [[0.24, 0], [0.26, 0.12], [0, 0.3]], 6, q); } });
    if (L >= 2) for (const a of [-1, 1]) { g.cyl(a * 3.3, 0, 1.0, 0.08, 0.08, 1.0, 4, 'krem', { cap: false }); g.cyl(a * 3.3, 1.0, 1.0, 0.55, 0.55, 0.1, 7, '#ffb3c4', { bot: true }); g.cyl(a * 3.3, 1.1, 1.0, 0.05, 0.05, 1.1, 4, 'krem', { cap: false }); g.lathe(a * 3.3, 2.1, 1.0, [[1.0, 0], [0, 0.65]], 8, (j, i) => (i % 2 ? 'krem' : g.A), { bot: true }); }
    if (L === 3) { for (const a of [-1, 1]) g.flag(a * 1.6, H + 1, -0.8, 1.9, 1.2, 0.7, a > 0 ? g.A : 'turk', a > 0 ? 0.3 : PI - 0.3); for (let i = 0; i < 4; i++) { const a = (i + 0.5) * TAU / 4; g.lantern(sin(a) * 2.9, H - 0.6, cos(a) * 2.9, 0.2, i % 2 ? '#ffb0c8' : 'isik'); } }
    g.em('parilti', 0, yy, 1.2, 0.3); g.em('kabarcik', 0, yy - 1, 1.5, 0.25, '#ffd6e4');
  },

  dokumhane(g, L) {
    const w = 'tugla', H = 2.7 + L * 0.3; g.lathe(0, 0, 0, [[4.05, 0], [3.95, 0.12]], 6, 'tasM', { a0: PI / 6 });
    g.box(-0.6, 0, -0.6, 4.6, H, 4.2, w); g.box(-0.6, 0, -0.6, 4.9, 0.6, 4.5, 'tuglaK'); for (const a of [-1, 1]) for (const b of [-1, 1]) g.box(-0.6 + a * 2.3, 0, -0.6 + b * 2.1, 0.45, H + 0.1, 0.45, 'tuglaK');
    // testere dişi çatı
    for (let i = 0; i < 2; i++) { const x = -1.75 + i * 2.3, a = [x - 1.15, H], b = [x + 1.15, H], c = [x - 1.15, H + 1.35], z0 = 1.6, z1 = -2.8, k = g.A; const q = (p, z) => [p[0], p[1], z]; g.quad(q(b, z0), q(b, z1), q(c, z1), q(c, z0), k); g.tri(q(a, z0), q(b, z0), q(c, z0), w); g.tri(q(b, z1), q(a, z1), q(c, z1), w); g.quad(q(a, z1), q(a, z0), q(c, z0), q(c, z1), 'demirK'); g.lit(0.3, 0.6, () => g.quad([x - 1.17, H + 0.3, z1 + 0.3], [x - 1.17, H + 0.3, z0 - 0.3], [x - 1.17, H + 1.1, z0 - 0.3], [x - 1.17, H + 1.1, z1 + 0.3], '#ffab4a')); }
    // ocak ağzı
    g.tr(-1.2, 0, 1.5, () => { g.box(0, 0, 0.2, 2.2, 2.3, 0.7, 'tasK', { tw: 0.8 }); g.lit(0.85, 0.85, () => { const z = 0.57; g.quad([-0.6, 0.35, z], [0.6, 0.35, z], [0.6, 1.2, z], [-0.6, 1.2, z], 'kor'); g.tri([-0.6, 1.2, z], [0.6, 1.2, z], [0, 1.75, z], '#ffb04d'); }); for (let i = -1; i <= 1; i++) g.rod([i * 0.35, 0.3, 0.62], [i * 0.35, 1.3, 0.62], 0.05, 'demirK', 3); });
    // erimiş çelik oluğu ve kalıplar
    g.box(-1.2, 0.05, 2.9, 0.7, 0.35, 1.4, 'demir', { tcol: 'demirK' }); g.lit(0.85, 0.7, () => g.quad([-1.4, 0.42, 3.5], [-1.0, 0.42, 3.5], [-1.0, 0.42, 2.2], [-1.4, 0.42, 2.2], '#ffa53d'));
    const stack = (x, z, r, h) => { g.lathe(x, 0, z, [[r * 1.35, 0], [r * 1.25, 0.8], [r, 0.95], [r * 0.72, h], [r * 0.98, h + 0.1], [r * 0.98, h + 0.55]], 8, j => (j === 1 || j >= 3 ? 'tuglaK' : w)); g.cyl(x, h * 0.72, z, r * 0.9, r * 0.88, 0.5, 8, g.A, { cap: false }); g.lit(0.6, 0.9, () => g.lathe(x, h + 0.57, z, [[r * 0.75, 0], [0, 0.03]], 8, 'kor')); g.em('duman', x, h + 0.9, z, 2.2, '#a596a6'); g.em('kor', x, h + 0.7, z, 1.0); };
    stack(-2.0, -1.9, 0.95, 6.2 + L * 1.1); if (L >= 2) stack(0.6, -2.1, 0.85, 5.6 + L * 0.9); if (L === 3) stack(2.75, -1.4, 0.75, 6.0);
    // çekiç ve dişliler
    g.tr(2.6, 0, 0.9, () => { g.box(0, 0, 0, 1.3, 0.8, 1.1, 'demirK', { tw: 0.75, td: 0.75 }); for (const a of [-1, 1]) g.box(a * 0.75, 0, 0, 0.25, 3.3, 0.5, 'ahsapK'); g.box(0, 3.3, 0, 2.0, 0.35, 0.7, 'ahsap', { bot: true }); g.mov(0, [0, 0, 0], [0, 1, 0], 4.5, 0.55, () => { g.box(0, 1.55, 0, 1.05, 0.85, 0.85, 'demir', { bot: true }); g.rod([0, 2.3, 0], [0, 3.9, 0], 0.14, 'demirK'); }); g.lit(0.8, 0.8, () => g.box(0, 0.8, 0, 0.6, 0.14, 0.4, 'kor')); });
    g.tr(1.88, H * 0.62, -0.9, () => g.mov(1, [0, 0, 0], [0, 0, 1], 1.4, 0, () => g.gear(0, 0, 0, 0.85 + L * 0.1, 0.22, 9, 'bakir', 'altin')), PI / 2);
    g.win(-2.9, 1.2, -0.6, 0.8, 0.9, -PI / 2, { act: 0.6 }); g.win(-0.6, 1.2, -2.7, 0.8, 0.9, PI, { act: 0.6 }); g.win(0.7, 1.1, 1.5, 0.8, 0.9, 0, { act: 0.6 });
    if (L >= 2) { for (let i = 0; i < 3; i++) g.box(0.8 + i * 0.05, 0.1 + i * 0.26, 2.7, 1.1 - i * 0.2, 0.24, 0.5, '#b9c4d6', { ry: 0.3 * i }); g.barrel(1.6, 3.0, 0.38); } if (L === 3) { g.flag(-0.6, H + 1.2, 1.2, 1.7, 1.3, 0.75); g.tr(0, 0, 0, () => g.rod([-2.0, H + 2.2, -1.9], [0.6, H + 2.2, -2.1], 0.22, 'bakir', 5)); }
    g.em('kor', 2.6, 1.1, 1.1, 1.4);
  },

  fenerci(g, L) {
    const n = 6, tier = (y, r, h, c = '#ffa336') => { g.lit(0.36, 0.45, () => g.cyl(0, y, 0, r * 0.92, r, h, n, c, { cap: false })); for (let i = 0; i < n; i++) { const a = i * TAU / n; g.rod([sin(a) * r * 0.95, y, cos(a) * r * 0.95], [sin(a) * r * 1.03, y + h, cos(a) * r * 1.03], 0.12, 'ahsapK'); const b = a + TAU / n; g.rod([sin(a) * r * 0.97, y + h * 0.5, cos(a) * r * 0.97], [sin(b) * r * 0.97, y + h * 0.5, cos(b) * r * 0.97], 0.07, 'ahsapK', 3); const m = a + TAU / n / 2, R = r * 0.87; g.rod([sin(m) * R, y, cos(m) * R], [sin(m) * R * 1.06, y + h, cos(m) * R * 1.06], 0.06, 'ahsapK', 3); } };
    const cap = (y, r, h, top = 0.5) => { g.lathe(0, y - 0.2, 0, [[r * 0.9, 0], [r * 1.22, 0.02], [r * 1.12, 0.26]], n, g.AK, { cap: false, bot: true }); g.lathe(0, y, 0, [[r * 1.15, 0], [r * 0.7, h * 0.4], [top, h]], n, g.A); for (let i = 0; i < n; i++) { const a = i * TAU / n; g.rod([sin(a) * r * 1.12, y - 0.02, cos(a) * r * 1.12], [sin(a) * r * 1.42, y + 0.45, cos(a) * r * 1.42], 0.09, 'altin', 3, 0.03); } };
    g.lathe(0, 0, 0, [[3.4, 0], [3.2, 0.4], [2.7, 0.4], [2.55, 0.8]], n, j => (j > 1 ? 'ahsap' : 'tasK')); g.box(0, 0, 3.0, 1.6, 0.4, 0.9, 'tas');
    let y = 0.8; tier(y, 2.35, 2.6); y += 2.6; cap(y, 2.4, 1.35, L > 1 ? 1.5 : 0.35); y += 1.3; if (L > 1) { tier(y, 1.65, 1.7, '#ff9d5c'); y += 1.7; cap(y, 1.7, 1.15, L > 2 ? 1.0 : 0.3); y += 1.1; } if (L > 2) { tier(y, 1.1, 1.2, '#ffd166'); y += 1.2; cap(y, 1.15, 1.15, 0.25); y += 1.1; }
    g.lathe(0, y - 0.05, 0, [[0.3, 0], [0.38, 0.2], [0.14, 0.45]], 6, 'altin'); { const N = 8, r = 0.42, c = y + 0.85; for (let i = 0; i < N; i++) { const a = i * TAU / N, b = a + TAU / N; g.rod([sin(a) * r, c + cos(a) * r, 0], [sin(b) * r, c + cos(b) * r, 0], 0.09, 'altin', 4); } }
    g.door(0, 0.75, 2.12, 1.0, 1.6, 0, 'ahsap', { frame: 'ahsapK' });
    // askıda fenerler
    const cols = ['#ff7f6b', 'isik', '#8fe0c8', '#c9a2ff'], post = (x, z, h, c, dir) => { g.rod([x, 0, z], [x, h, z], 0.09, 'ahsapK'); g.rod([x, h - 0.1, z], [x + dir * 0.8, h + 0.1, z + 0.1], 0.07, 'ahsapK'); g.mov(2, [x + dir * 0.75, h, z + 0.1], [0, 0, 1], 1.6, 0.16, () => { g.rod([x + dir * 0.75, h, z + 0.1], [x + dir * 0.75, h - 0.5, z + 0.1], 0.025, 'krem', 3); g.lantern(x + dir * 0.75, h - 1.3, z + 0.1, 0.38, c, { cap: g.A, n: 6 }); }, x, true); };
    post(-3.5, 0.6, 3.0, cols[0], 1); post(3.5, 0.6, 3.0, cols[2], -1); if (L > 1) { post(-2.6, 2.6, 2.5, cols[1], 1); post(2.6, 2.6, 2.5, cols[3], -1); } if (L > 2) { post(-2.6, -2.4, 3.2, cols[2], 1); post(2.6, -2.4, 3.2, cols[0], -1); }
    g.em('kor', 0, y + 1.4, 0, 0.7);
  },

  muzikci(g, L) {
    const W = 5.2, D = 4.2, H = 2.0 + L * 0.25; for (const a of [-1, 1]) for (const b of [-1, 1]) g.ball(a * 2.2, 0.32, b * 1.7, 0.42, 'altin', 6, 4); g.box(0, 0.45, 0, W + 0.5, 0.4, D + 0.5, 'ahsapK', { bot: true }); g.box(0, 0.85, 0, W, H, D, g.A); g.box(0, 0.85 + H, 0, W + 0.35, 0.28, D + 0.35, 'altin', { bot: true, tcol: '#7a3550' });
    for (const a of [-1, 1]) g.box(a * W / 2, 0.85, D / 2, 0.35, H, 0.35, 'altin', { top: false }); const y = H + 1.13;
    g.door(-1.35, 0.5, D / 2, 0.95, 1.6, 0, 'krem', { frame: 'altin' }); g.box(-1.35, 0, 2.7, 1.4, 0.5, 0.8, 'tas');
    // önde döner iğneli merdane
    g.box(0.95, 1.15, D / 2 + 0.05, 2.5, 1.35, 0.1, 'morK', { back: false }); g.mov(1, [0.95, 1.82, D / 2 + 0.2], [1, 0, 0], 1.6, 0, () => { g.rod([-0.15, 1.82, D / 2 + 0.2], [2.05, 1.82, D / 2 + 0.2], 0.46, 'altin', 8); for (let i = 0; i < 10; i++) { const a = i * 2.3, x = -0.02 + (i * 0.37) % 2, c = 1.82 + sin(a) * 0.46, z = D / 2 + 0.2 + cos(a) * 0.46; g.box(x, c - 0.06, z, 0.14, 0.14, 0.14, 'ahsapK', { bot: true }); } });
    // açık kapak
    g.tr(0, y, -D / 2, () => { g.box(0, 0, 0, W + 0.2, 3.1 + L * 0.2, 0.35, g.AK, { bot: true }); g.box(0, 0.25, 0.2, W - 0.5, 2.6 + L * 0.2, 0.1, '#ffe2b0', { back: false }); g.box(0, 0.35, -0.2, W - 0.7, 2.4 + L * 0.2, 0.08, 'altin'); g.box(0, 0.55, -0.25, W - 1.1, 2.0 + L * 0.2, 0.08, g.A); g.gear(0, 1.6, -0.36, 0.7, 0.12, 6, 'altin'); for (let i = 0; i < 5; i++) g.blob(-1.8 + i * 0.9, 1.6 + sin(i * 1.7) * 0.6, 0.3, 0.17, i % 2 ? 'gul' : 'bal'); }, 0, -0.2);
    // balerin
    g.cyl(0.9, y, 0.2, 1.0, 0.9, 0.25, 9, 'altin'); g.mov(1, [0.9, y, 0.2], [0, 1, 0], 1.8, 0, () => g.tr(0.9, y + 0.25, 0.2, () => { g.rod([0, 0, 0], [0, 0.75, 0], 0.07, 'seftali'); g.lathe(0, 0.6, 0, [[1.0, 0], [0.35, 0.35], [0.16, 0.55], [0.24, 1.0], [0.1, 1.15]], 9, j => (j < 2 ? 'gul' : 'krem'), { bot: true }); g.ball(0, 1.98, 0, 0.27, 'seftali', 6, 4); g.blob(0, 2.25, -0.08, 0.2, 'ahsapK'); for (const a of [-1, 1]) g.rod([a * 0.2, 1.5, 0], [a * 0.35, 2.45, 0], 0.055, 'seftali', 4); }, 0, 0, 0, 0.9 + L * 0.08));
    // altın boru
    const hs = 0.75 + L * 0.17; g.tr(-1.45, y, -0.2, () => { g.box(0, 0, 0, 1.1, 0.55, 1.1, 'ahsapA'); g.rod([0, 0.5, 0], [0, 1.4, -0.35], 0.13, 'altin', 6); g.rod([0, 1.35, -0.35], [0, 1.85, 0], 0.14, 'altin', 6); g.tr(0, 1.75, -0.05, () => { const p = [[0.16, 0], [0.28, 0.7], [0.62, 1.4], [1.35, 1.95], [1.5, 2.0]]; g.lathe(0, 0, 0, p, 10, (j, i) => (i % 2 ? 'altin' : 'bal'), { cap: false }); g.lathe(0, 0, 0, [[1.5, 2.0], [0.6, 1.4], [0.0, 1.0]], 10, j => (j ? 'ahsapK' : 'kiremit'), { cap: false }); }, 0, 0.95); }, -0.35, 0, 0, hs);
    // kurma kolu
    g.mov(1, [W / 2 + 0.3, 1.9, 0], [1, 0, 0], 1.6, 0, () => { g.rod([W / 2, 1.9, 0], [W / 2 + 0.55, 1.9, 0], 0.12, 'altin', 5); g.rod([W / 2 + 0.5, 1.9, 0], [W / 2 + 0.5, 2.9, 0], 0.11, 'altin'); g.rod([W / 2 + 0.4, 2.9, 0], [W / 2 + 1.05, 2.9, 0], 0.17, 'kizil', 6); });
    g.win(-W / 2, 1.4, 0.7, 0.6, 0.85, -PI / 2, { arch: true, frame: 'altin' }); g.win(-W / 2, 1.4, -0.9, 0.6, 0.85, -PI / 2, { arch: true, frame: 'altin' }); g.win(-1.2, 1.4, -D / 2, 0.6, 0.85, PI, { arch: true, frame: 'altin' }); g.win(1.2, 1.4, -D / 2, 0.6, 0.85, PI, { arch: true, frame: 'altin' });
    if (L >= 2) for (let i = 0; i < 7; i++) { g.box(-0.55 + i * 0.42, 0, 3.15, 0.4, 0.35, 1.0, 'beyaz'); if (i % 7 !== 2 && i < 6) g.box(-0.34 + i * 0.42, 0.35, 2.95, 0.22, 0.16, 0.6, 'morK'); } if (L === 3) { for (const a of [-1, 1]) { g.flag(a * 2.5, y + 3.2, -2.5, 1.5, 1.3, 0.75, a > 0 ? 'bal' : 'turk', a > 0 ? 0.2 : PI - 0.2); g.lantern(a * 2.3, y, 1.7, 0.32, 'isik'); } g.lathe(0, y + 3.75, -2.85, [[0.9, 0], [0, 0.9]], 4, 'altin', { a0: PI / 4, sz: 0.35 }); }
    g.em('nota', -1.6, y + 2.6 + L * 0.3, 1.2, 1.0);
  },

  kuyumcu(g, L) {
    const n = 8, R = 2.45, H = 2.7 + L * 0.3; g.lathe(0, 0, 0, [[3.7, 0], [3.6, 0.3], [3.2, 0.3], [3.1, 0.6]], n, j => (j > 1 ? 'krem' : 'tas'), { a0: PI / 8 }); g.lathe(0, 0.55, 0, [[R, 0], [R, H]], n, '#5a4a8a', { a0: PI / 8 }); g.lathe(0, H + 0.45, 0, [[R + 0.3, 0], [R + 0.45, 0.35], [R + 0.1, 0.4]], n, 'altin', { a0: PI / 8, bot: true });
    for (let i = 0; i < n; i++) { const a = (i + 0.5) * TAU / n; g.cyl(sin(a) * R, 0.55, cos(a) * R, 0.2, 0.17, H, 5, 'altin', { cap: false }); if (i) { const b = i * TAU / n, r = R * cos(PI / 8); g.win(sin(b) * r, 1.3, cos(b) * r, 0.85, 1.25, b, { arch: true, frame: 'altin', day: 0.3, col: i % 2 ? '#ffd98a' : '#bfe9ff' }); } }
    g.door(0, 0.6, R * cos(PI / 8), 1.05, 1.75, 0, 'cam', { frame: 'altin' }); g.box(0, 0, 3.5, 1.7, 0.3, 0.6, 'krem'); g.awning(0, 3.05, 2.2, 1.9, 0.95, 0.4, 5);
    const y = H + 0.85; g.lathe(0, y, 0, [[R + 0.1, 0], [R * 0.72, 0.75], [1.15, 1.15], [0.8, 1.5]], n, (j, i) => (i % 2 ? g.A : mixHex(g.A, 'krem', 0.18)), { a0: PI / 8 }); // pençeli taht
    const gy = y + 1.5, S = 0.95 + L * 0.27; for (let i = 0; i < 4; i++) { const a = (i + 0.5) * TAU / 4; g.rod([sin(a) * 0.6, gy - 0.1, cos(a) * 0.6], [sin(a) * S * 1.05, gy + 0.55, cos(a) * S * 1.05], 0.13, 'altin'); g.rod([sin(a) * S * 1.05, gy + 0.5, cos(a) * S * 1.05], [sin(a) * S * 0.98, gy + S * 1.15, cos(a) * S * 0.98], 0.13, 'altin', 4, 0.05); }
    const gem = (x, yy, z, s, c, k = 0.5) => g.mov(1, [x, yy, z], [0, 1, 0], 0.7, 0, () => g.lit(k, 0.12, () => g.lathe(x, yy, z, [[0, 0], [s, s * 1.15], [s * 0.98, s * 1.35], [s * 0.6, s * 1.75]], 8, (j, i) => c[(i + j * 3) % c.length], { cap: true })));
    gem(0, gy + 0.05, 0, S, ['#ffc93d', '#ff9a4d', '#ffe588', '#ff7f7a', '#ffd76a']);
    if (L >= 2) for (const a of [-1, 1]) g.tr(a * 3.15, 0.2, 0.9, () => { g.lathe(0, 0, 0, [[0.55, 0], [0.4, 0.3], [0.36, 1.2], [0.55, 1.4]], 6, j => (j === 2 ? 'altin' : 'krem')); gem(0, 1.4, 0, 0.5, a > 0 ? ['#ff7f9c', '#f04f7a', '#ffb0c2'] : ['#5fd0e6', '#2fa5cf', '#a5ebf7']); });
    if (L === 3) { for (const a of [-1, 1]) { g.cyl(a * 2.9, 0, -1.6, 0.85, 0.8, 5.2, 7, '#6b5a9c'); g.lathe(a * 2.9, 5.1, -1.6, [[1.1, 0], [0.6, 0.7], [0, 1.6]], 7, g.A); g.cyl(a * 2.9, 5.0, -1.6, 1.05, 1.1, 0.2, 7, 'altin', { bot: true }); g.win(a * 2.9, 3.4, -0.82, 0.5, 0.9, 0, { arch: true, frame: 'altin' }); g.win(a * 3.7, 3.0, -1.6, 0.5, 0.9, a * PI / 2, { arch: true, frame: 'altin' }); g.flag(a * 2.9, 6.6, -1.6, 1.3, 1.2, 0.7, g.A, a > 0 ? 0.2 : PI - 0.2); } }
    g.bush(-2.2, 2.9, 0.4); g.bush(2.2, 2.9, 0.4); g.em('parilti', 0, gy + S, 0, 1.5);
  },

  zipkin(g, L) {
    const H = 4.0 + L * 1.5, r = 1.9; g.lathe(0, 0, 0, [[3.2, 0], [2.9, 0.7], [2.3, 0.9], [r, H]], 6, j => (j < 2 ? 'tasK' : '#ad744a'), { a0: PI / 6 }); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + PI / 6; g.rod([sin(a) * 2.35, 0.8, cos(a) * 2.35], [sin(a) * (r + 0.05), H, cos(a) * (r + 0.05)], 0.17, 'ahsapK'); } for (let i = 0; i < L; i++) g.lathe(0, 1.9 + i * 1.7, 0, [[2.3 - i * 0.12, 0], [2.28 - i * 0.12, 0.3]], 6, i % 2 ? 'bakirK' : g.A, { a0: PI / 6, cap: false });
    g.door(0, 0.7, 1.98, 0.95, 1.5, 0, 'ahsapA', { frame: 'demirK' }); g.box(0, 0, 2.8, 1.5, 0.45, 0.8, 'tas'); g.win(1.75, H * 0.62, 1.0 - 0.1, 0.45, 0.7, PI / 3); g.win(-1.75, H * 0.62, 0.9, 0.45, 0.7, -PI / 3); g.win(0, H * 0.6, -1.78, 0.45, 0.7, PI);
    // mazgallı platform
    g.lathe(0, H, 0, [[r, -0.3], [2.75, 0.25], [2.75, 0.55]], 6, 'ahsapK', { a0: PI / 6 }); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + PI / 6; g.box(sin(a) * 2.5, H + 0.5, cos(a) * 2.5, 0.75, 0.75, 0.4, 'ahsap', { ry: a }); }
    g.tr(0, H * 0.78, 1.95, () => { g.quad([-0.6, -1.5, 0.12], [0.6, -1.5, 0.12], [0.6, 0, 0.12], [-0.6, 0, 0.12], g.A); g.tri([-0.6, -1.5, 0.12], [0, -2.0, 0.12], [0.6, -1.5, 0.12], g.A); g.blob(0, -0.75, 0.14, 0.26, 'krem', 1); g.rod([-0.8, 0.05, 0.12], [0.8, 0.05, 0.12], 0.07, 'altin'); });
    // dev zıpkın
    const Y = H + 1.95, T = 2.7 + L * 0.5, one = x => { g.rod([x, 0, -1.9], [x, 0.35, T], 0.16, 'tahta', 5); g.tr(x, 0.35, T, () => { g.lathe(0, 0, 0, [[0.0, 0], [0.55, 0.05], [0.0, 1.7]], 4, '#cfd6e4'); for (const s of [-1, 1]) g.rod([s * 0.3, 0.2, 0], [s * 0.85, -0.6, 0], 0.12, '#cfd6e4', 4, 0.02); }, 0, PI / 2 - 0.1); };
    g.cyl(0, H + 0.5, 0, 0.8, 0.5, 1.4, 6, 'demir'); g.mov(2, [0, Y, 0], [0, 1, 0], 0.7, 0.55, () => g.tr(0, Y, 0, () => { g.box(0, -0.2, -0.2, 0.8 + (L === 3 ? 0.7 : 0), 0.45, 3.4, 'ahsapK', { bot: true }); if (L === 3) { one(-0.42); one(0.42); } else one(0);
      const w = 1.7 + L * 0.25, zz = 1.05; for (const s of [-1, 1]) { g.rod([0, 0.1, zz], [s * w * 0.62, 0.2, zz - 0.15], 0.17, 'bakir', 4, 0.14); g.rod([s * w * 0.6, 0.2, zz - 0.15], [s * w, 0.3, zz - 0.95], 0.14, 'bakir', 4, 0.07); g.rod([s * w, 0.3, zz - 0.95], [0, 0.25, -1.6], 0.035, 'krem', 3); } g.rod([-0.75, 0.1, -1.6], [0.75, 0.1, -1.6], 0.28, 'tahta', 7); }, 0, -0.3));
    if (L >= 2) { g.flag(-2.2, H + 0.6, -1.2, 2.6, 1.5, 0.85); g.barrel(2.9, 1.0, 0.42); g.rod([-2.9, 0, 1.2], [-2.5, 3.2, 0.7], 0.07, 'ahsapA'); g.tr(-2.5, 3.2, 0.7, () => g.cone(0, 0, 0, 0.2, 0.7, 4, '#cfd6e4')); } if (L === 3) { g.flag(2.2, H + 0.6, -1.2, 2.6, 1.5, 0.85, 'bal', PI - 0.4); for (const a of [-1, 1]) g.lantern(a * 1.9, H - 0.6, 1.7, 0.24); g.crate(-2.7, -0.9, 0.9, 0.2); }
  },

  sur(g, L, v) {
    const H = 1.8 + L * 0.65, c = 'tas', k = 'tasK', R = 3.95, V = i => { const a = i * TAU / 6 + PI / 6; return [sin(a) * R, cos(a) * R]; };
    const seg = (i, gate) => { const p = V(i), q = V(i + 1), mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, a = Math.atan2(mx, mz), f = R * cos(PI / 6); g.tr(0, 0, 0, () => { g.box(0, 0, f, R + 0.1, H, 0.85, c, { tw: 0.99 }); g.box(0, 0, f, R + 0.2, 0.5, 1.1, k); g.box(0, H, f, R + 0.2, 0.18, 1.05, k, { bot: true }); for (let m = -1; m <= 1; m++) g.box(m * 1.15, H + 0.18, f + 0.2, 0.62, 0.6, 0.45, c);
      if (gate) { g.box(0, 0, f + 0.05, 2.0, H + 0.9, 1.25, k); g.lathe(0, H + 0.9, f + 0.05, [[1.5, 0], [0, 1.1]], 4, g.A, { a0: PI / 4, sz: 0.75 }); g.door(0, 0.05, f + 0.66, 1.2, 1.6, 0, 'ahsap', { frame: c }); } else { g.lit(0.1, 0, () => g.quad([-0.12, H * 0.42, f + 0.45], [0.12, H * 0.42, f + 0.45], [0.12, H * 0.72, f + 0.45], [-0.12, H * 0.72, f + 0.45], 'isik')); } }, a); };
    for (let i = 0; i < 6; i++) if (L > 1 || i !== 2) seg(i, i === 5); // 5 → öne bakan kenar
    const tower = (i, h, r, top) => { const p = V(i); g.lathe(p[0], 0, p[1], [[r * 1.18, 0], [r, 0.8], [r * 0.94, h], [r * 1.22, h + 0.35], [r * 1.22, h + 0.85]], 7, j => (j === 0 || j === 3 ? k : c)); const a = Math.atan2(p[0], p[1]); g.lit(0.12, 0, () => g.tr(p[0], h * 0.6, p[1], () => g.quad([-0.17, 0, r + 0.03], [0.17, 0, r + 0.03], [0.17, 0.75, r + 0.03], [-0.17, 0.75, r + 0.03], 'isik'), a)); if (top) { g.lathe(p[0], h + 0.85, p[1], [[r * 1.4, 0], [r * 0.75, 0.8], [0, 2.0]], 7, g.A, { bot: true }); } else for (let m = 0; m < 4; m++) { const b = m * TAU / 4 + a; g.box(p[0] + sin(b) * r, h + 0.85, p[1] + cos(b) * r, 0.5, 0.5, 0.32, c, { ry: b }); } };
    const T = L === 1 ? [[5, 3.6], [0, 3.6]] : L === 2 ? [[5, 4.6], [0, 4.6], [2, 4.0], [3, 4.0]] : [[5, 6.0], [0, 6.0], [1, 4.8], [2, 5.4], [3, 5.4], [4, 4.8]]; T.forEach(([i, h], n) => tower(i, h, L === 1 ? 0.8 : 0.88, L > 1 && n < 2 || L > 2 && n > 2 && n < 5 && n !== 2)); for (const n of [0, 1]) { const p = V(T[n][0]); g.flag(p[0], T[n][1] + (L > 1 ? 2.7 : 0.8), p[1], 1.6, 1.3, 0.8, g.A, n ? 0.2 : PI - 0.2); }
    // iç avlu: kabuk pullu burç
    const kh = 2.2 + L * 1.35; if (L > 1) { g.lathe(0, 0, -0.6, [[1.75, 0], [1.55, kh], [1.95, kh + 0.35], [1.95, kh + 0.95]], 8, j => (j === 2 ? k : c)); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; g.box(sin(a) * 1.75, kh + 0.95, -0.6 + cos(a) * 1.75, 0.6, 0.55, 0.32, c, { ry: a }); } for (let i = 0; i < 4; i++) { const a = i * TAU / 4; g.win(sin(a) * 1.52, kh * 0.62, -0.6 + cos(a) * 1.52, 0.5, 0.85, a, { arch: true, frame: k }); } if (L === 3) { g.dome(0, kh + 0.95, -0.6, 1.5, 1.7, 8, (j, i) => ((i + j) % 2 ? g.A : g.AK), 4); g.flag(0, kh + 2.6, -0.6, 1.8, 1.7, 0.95, 'bal'); } } else { g.box(-0.6, 0, -0.8, 2.2, 1.6, 1.8, 'ahsapA'); g.gable(-0.6, 1.6, -0.8, 1.8, 2.2, 0.9, g.AK, 'ahsapA', { ry: PI / 2, ov: 0.25 }); g.win(-0.6, 0.6, 0.1, 0.6, 0.65, 0); g.crate(1.3, -0.3, 0.8, 0.3); }
  },

  kubbe(g) {
    const n = 12, W = 'beyaz', A = 'altin'; g.lathe(0, 0, 0, [[4.35, 0], [4.3, 0.35], [4.0, 0.35], [3.95, 0.7], [3.65, 0.7], [3.6, 1.05]], n, j => (j % 2 ? 'krem' : W)); for (let i = 0; i < 3; i++) g.box(0, 0, 4.15 - i * 0.28, 2.0, 0.35 * (i + 1), 0.4, 'krem');
    g.lathe(0, 1.0, 0, [[3.1, 0], [3.1, 2.9], [3.45, 3.05], [3.45, 3.4], [3.0, 3.45]], n, j => (j === 1 || j === 2 ? A : W));
    for (let i = 0; i < n; i++) { const a = i * TAU / n + TAU / n / 2, b = i * TAU / n; g.cyl(sin(b) * 3.2, 1.0, cos(b) * 3.2, 0.17, 0.15, 2.9, 5, A, { cap: false }); const r = 3.1 * cos(PI / n); if (i === n - 1 || i === 0) { g.win(sin(a) * r, 1.5, cos(a) * r, 0.75, 1.7, a, { arch: true, frame: g.A, day: 0.35 }); } else g.win(sin(a) * r, 1.5, cos(a) * r, 0.75, 1.7, a, { arch: true, frame: i % 2 ? 'turk' : g.A, day: 0.35 }); g.lathe(sin(b) * 3.2, 4.4, cos(b) * 3.2, [[0.24, 0], [0.3, 0.2], [0, 0.7]], 5, g.A); }
    // ikinci kasnak
    g.lathe(0, 4.4, 0, [[2.75, 0], [2.65, 1.5], [2.95, 1.62], [2.95, 1.9]], n, j => (j > 0 ? A : W)); for (let i = 0; i < n; i++) { const a = (i + 0.5) * TAU / n, r = 2.7 * cos(PI / n); g.win(sin(a) * r, 4.75, cos(a) * r, 0.5, 0.75, a, { frame: 'turk', day: 0.35 }); }
    // soğan biçimli altın kubbe
    const dp = [[2.75, 0], [3.08, 0.7], [3.05, 1.5], [2.6, 2.6], [1.85, 3.6], [0.95, 4.5], [0.36, 5.3], [0.22, 5.8]]; g.lathe(0, 6.25, 0, dp, 16, (j, i) => (i % 4 === 0 ? g.A : i % 2 ? '#ffc23a' : '#ffd668'));
    g.lit(0.5, 0, () => { for (let i = 0; i < 8; i++) { const a = (i + 0.25) * TAU / 8; g.tr(sin(a) * 3.05, 7.25, cos(a) * 3.05, () => g.lathe(0, 0, 0, [[0.2, -0.2], [0.26, 0], [0, 0.25]], 4, '#fff0b8'), a); } });
    g.lathe(0, 12.0, 0, [[0.25, 0], [0.42, 0.25], [0.14, 0.55], [0.32, 0.85], [0.08, 1.15], [0.06, 1.9]], 7, A); g.mov(1, [0, 14.6, 0], [0, 1, 0], 0.9, 0, () => g.lit(0.8, 0, () => { const N = 10; for (const z of [1, -1]) for (let i = 0; i < N; i++) { const p = q => { const a = q * TAU / N, r = q % 2 ? 0.42 : 1.05; return [sin(a) * r, 14.7 + cos(a) * r, 0]; }, a = p(i), b = p(i + 1), c = [0, 14.7, 0.28 * z]; z > 0 ? g.tri(c, b, a, i % 2 ? '#ffe58a' : '#fff4c4') : g.tri(c, a, b, i % 2 ? '#ffe58a' : '#fff4c4'); } }));
    // köşe kuleleri
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + PI / 6, x = sin(a) * 3.95, z = cos(a) * 3.95, h = i % 3 === 0 ? 7.6 : i % 3 === 1 ? 6.4 : 7.6; g.lathe(x, 0, z, [[0.62, 0], [0.5, 0.9], [0.42, h - 1.4], [0.66, h - 1.2], [0.66, h - 0.95]], 7, j => (j > 1 ? A : W)); g.lit(0.4, 0, () => g.cyl(x, h - 0.95, z, 0.4, 0.4, 0.85, 6, 'isik', { cap: false })); g.lathe(x, h - 0.1, z, [[0.62, 0], [0.64, 0.35], [0.34, 0.9], [0, 1.5]], 7, i % 2 ? g.A : 'turk', { bot: true }); g.rod([x, h + 1.3, z], [x, h + 1.9, z], 0.05, A, 3); if (i % 2) g.flag(x, h + 1.35, z, 1.2, 1.2, 0.7, g.A, a); }
    g.em('parilti', 0, 9, 0, 2.2); g.em('kor', 0, 13, 0, 0.8, '#ffe58a');
  },
};

// ---------------------------------------------------------------- kalıp önbelleği
const molds = new Map(); // tür|seviye|çeşit|renk → { pos, col, gl, an, emit, h }
function mold(type, level, variant, color) {
  const L = clamp(level, 1, BUILDINGS[type].max || 3), key = type + '|' + L + '|' + variant + '|' + color; let t = molds.get(key); if (t) return t;
  const g = new Mold(color, 1 + variant * 997 + L * 31 + BUILDING_IDS.indexOf(type) * 7919); MAKE[type](g, L, variant);
  t = { pos: g.pos.map(a => new Float32Array(a)), col: g.col.map(a => new Float32Array(a)), gl: new Float32Array(g.gl), an: g.an.map(a => new Float32Array(a)), emit: g.emit, h: g.h };
  molds.set(key, t); return t;
}
const VARIED = { ev: 30, ambar: 2, iksirhane: 2 }; // çeşitlenen türler
const variantOf = (type, i) => floor(hash(i, 5) * (VARIED[type] || 1));

// ---------------------------------------------------------------- karo düzlemleri
const TILT = 0.8, TB = [], TM = [], TI = [], YAW = [];
for (let i = 0; i < NT; i++) {
  const p = tilePos(i), n = new THREE.Vector3(0.011 * p.x * TILT, 1, 0.011 * p.z * TILT).normalize();
  TB.push(new THREE.Vector3(p.x, p.y, p.z)); const m = new THREE.Matrix4().compose(TB[i], new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n), new THREE.Vector3(1, 1, 1)); TM.push(m); TI.push(m.clone().invert());
  // ön yüz dışarı bakar, karo no'ya göre bir kenar sağa ya da sola kayar; düz altıgen kenarına oturur
  const out = Math.atan2(p.x, p.z), k = Math.round((out - PI / 6) / (PI / 3)) + (i ? floor(hash(i, 9) * 3) - 1 : 0); YAW.push(PI / 6 + k * PI / 3);
}
TB.push(new THREE.Vector3());
const domeY = (x, z) => -0.0055 * (x * x + z * z), STREET = -0.3;
const corner = k => [sin(k * PI / 3) * HEX, cos(k * PI / 3) * HEX];

// Sokak ağı: altıgen köşeleri ve kenarları; hangi karolara değdikleriyle
const NODES = [], EDGES = []; {
  const nk = new Map(), ek = new Map();
  for (let i = 0; i < NT; i++) for (let k = 0; k < 6; k++) {
    const id = q => { const [cx, cz] = corner(q), x = TB[i].x + cx, z = TB[i].z + cz, key = Math.round(x * 10) + ',' + Math.round(z * 10); if (!nk.has(key)) { nk.set(key, NODES.length); NODES.push({ x, z, y: domeY(x, z) + STREET, e: [] }); } return nk.get(key); };
    const a = id(k), b = id((k + 1) % 6), key = min(a, b) + ',' + max(a, b); if (!ek.has(key)) { ek.set(key, EDGES.length); EDGES.push({ a, b, t: [], k }); NODES[a].e.push(EDGES.length - 1); NODES[b].e.push(EDGES.length - 1); } EDGES[ek.get(key)].t.push(i);
  }
}
const inner = (e, n) => e.t.length === 2 && e.t[0] < n && e.t[1] < n;

// ---------------------------------------------------------------- malzemeler
const ANIM = /* glsl */`
  float md = aQ.x, clk; if (md > 3.5) { md -= 4.0; clk = uTime; } else clk = uPop[ti].z;
  if (md < 0.5) transformed += aAx * aQ.z * sin(clk * aQ.y + aQ.w);
  else { float an = md < 1.5 ? clk * aQ.y + aQ.w : aQ.z * sin(clk * aQ.y + aQ.w); vec3 d = transformed - aPv; float c = cos(an), s = sin(an); transformed = aPv + d * c + cross(aAx, d) * s + aAx * dot(aAx, d) * (1.0 - c); }`;
function patch(mat, U, anim, glow, warm = false) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute float aTile; uniform vec4 uPop[38]; uniform vec3 uBase[38]; uniform float uTime;${anim ? ' attribute vec3 aPv; attribute vec3 aAx; attribute vec4 aQ;' : ''}${glow ? ' attribute vec2 aGl; varying float vE; uniform float uNight;' : ''}${warm ? ' varying float vW; uniform float uNight;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      int ti = int(aTile + 0.5); { ${anim ? ANIM : ''}
        vec4 pp = uPop[ti]; vec3 bs = uBase[ti], up = normalize(vec3(${(0.011 * TILT).toFixed(6)} * bs.x, 1.0, ${(0.011 * TILT).toFixed(6)} * bs.z)), d = transformed - bs; float hh = dot(d, up);
        transformed = bs + up * hh * pp.y + (d - up * hh) * pp.x; ${warm ? 'vW = uNight * exp(-max(0.0, transformed.y + 0.0055 * dot(transformed.xz, transformed.xz)) * 0.3);' : ''} ${glow ? 'vE = mix(aGl.x, 1.0, uNight) * mix(1.0, 0.25 + 0.85 * pp.w, aGl.y); vE *= 0.94 + 0.06 * sin(uTime * 3.0 + aTile * 2.3 + position.y);' : ''} }`);
    if (warm) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vW;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.5, 0.2) * vW * 0.42;');
    if (glow) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vE;').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = diffuseColor.rgb * (0.07 + 1.18 * vE) + vec3(0.035, 0.045, 0.1) * max(0.0, 1.0 - vE);');
  };
  mat.customProgramCacheKey = () => 'sehir' + (anim ? 'A' : '') + (glow ? 'G' : '') + (warm ? 'W' : ''); return mat;
}
const plainMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }); // küçük resim

// ---------------------------------------------------------------- birleştirici
const GREY = new THREE.Color('#8d86a0');
class Buf { // büyüyen köşe tamponu
  constructor(anim, glow) { this.n = 0; this.cap = 0; this.anim = anim; this.glow = glow; this.need(1); }
  need(k) {
    if (this.n + k <= this.cap) return; const c = max(1024, this.cap * 2, this.n + k), g = (o, T, s) => { const a = new T(c * s); if (o) a.set(o.subarray(0, this.n * s)); return a; };
    this.p = g(this.p, Float32Array, 3); this.c = g(this.c, Uint8Array, 4); this.nr = g(this.nr, Int8Array, 4); this.t = g(this.t, Uint8Array, 1); if (this.anim) this.a = g(this.a, Float32Array, 10); if (this.glow) this.g = g(this.g, Float32Array, 2); this.cap = c;
  }
  add(pos, col, m, tile, { off = false, an = null, gl = null } = {}) {
    const k = pos.length / 3, e = m.elements; this.need(k); let o = this.n;
    for (let i = 0; i < k; i++, o++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], q = o * 3; this.p[q] = e[0] * x + e[4] * y + e[8] * z + e[12]; this.p[q + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; this.p[q + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      let r = col[i * 3], g = col[i * 3 + 1], b = col[i * 3 + 2]; if (off) { const l = (r * 0.3 + g * 0.6 + b * 0.1) * (gl ? 0.25 : 0.8) + 0.02; r += (l * GREY.r * 2 - r) * 0.78; g += (l * GREY.g * 2 - g) * 0.78; b += (l * GREY.b * 2 - b) * 0.78; }
      this.c[o * 4] = min(255, r * 255 + 0.5); this.c[o * 4 + 1] = min(255, g * 255 + 0.5); this.c[o * 4 + 2] = min(255, b * 255 + 0.5); this.c[o * 4 + 3] = 255; this.t[o] = tile;
      if (this.anim) { const w = o * 10, j = i * 10, a = this.a; if (an) { const X = an[j], Y = an[j + 1], Z = an[j + 2], U = an[j + 3], V = an[j + 4], W = an[j + 5]; a[w] = e[0] * X + e[4] * Y + e[8] * Z + e[12]; a[w + 1] = e[1] * X + e[5] * Y + e[9] * Z + e[13]; a[w + 2] = e[2] * X + e[6] * Y + e[10] * Z + e[14]; a[w + 3] = e[0] * U + e[4] * V + e[8] * W; a[w + 4] = e[1] * U + e[5] * V + e[9] * W; a[w + 5] = e[2] * U + e[6] * V + e[10] * W; for (let h = 6; h < 10; h++) a[w + h] = an[j + h]; } else for (let h = 0; h < 10; h++) a[w + h] = h === 4 ? 1 : 0; }
      if (this.glow) { this.g[o * 2] = off ? 0 : gl[i * 2]; this.g[o * 2 + 1] = gl[i * 2 + 1]; if (off) this.g[o * 2 + 1] = 0; }
    }
    const P = this.p, N = this.nr; for (let t = this.n; t < o; t += 3) { const a = t * 3, ux = P[a + 3] - P[a], uy = P[a + 4] - P[a + 1], uz = P[a + 5] - P[a + 2], vx = P[a + 6] - P[a], vy = P[a + 7] - P[a + 1], vz = P[a + 8] - P[a + 2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = 127 / (hypot(nx, ny, nz) || 1); nx *= l; ny *= l; nz *= l; for (let i = 0; i < 3; i++) { const w = (t + i) * 4; N[w] = nx; N[w + 1] = ny; N[w + 2] = nz; } }
    this.n = o;
  }
  mold(g, L, m, tile, o) { this.add(g.pos[L], g.col[L], m, tile, o); }
  geometry(R) {
    const g = new THREE.BufferGeometry(), n = this.n, A = (a, s, norm) => new THREE.BufferAttribute(a.slice(0, n * s), s, norm);
    g.setAttribute('position', A(this.p, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(this.nr.slice(0, n * 4), 4), 3, 0, true)); g.setAttribute('color', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(this.c.slice(0, n * 4), 4), 3, 0, true)); g.setAttribute('aTile', A(this.t, 1));
    if (this.anim) { const b = new THREE.InterleavedBuffer(this.a.slice(0, n * 10), 10); g.setAttribute('aPv', new THREE.InterleavedBufferAttribute(b, 3, 0)); g.setAttribute('aAx', new THREE.InterleavedBufferAttribute(b, 3, 3)); g.setAttribute('aQ', new THREE.InterleavedBufferAttribute(b, 4, 6)); }
    if (this.glow) g.setAttribute('aGl', A(this.g, 2));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4, 0), R + 14); return g;
  }
}

const WORK = [new Buf(false, false), new Buf(true, true), new Buf(true, false)]; // yeniden kurulumlarda ortak kullanılan tamponlar

// ---------------------------------------------------------------- zemin kalıpları
const pads = new Map();
function pad(kind, color) { // 'taş' dolu karo, 'çim0..5' boş karo
  const key = kind + color; let t = pads.get(key); if (t) return t; const g = new Mold(color, 50 + kind.length * 13 + (kind.charCodeAt(3) || 0) * 101), full = kind === 'taş', v = full ? 0 : +kind[3], top = full ? 'yol' : v % 3 === 2 ? '#a9ad5c' : v % 3 ? '#93b45f' : 'cim';
  g.lathe(0, 0, 0, [[4.62, -1.5], [4.5, -0.1], [4.3, 0]], 6, j => (j === 0 ? (full ? 'yolK' : 'toprak') : j === 1 && full ? '#e2c49c' : top));
  if (!full) { const pt = i => { const a = hash(i, v + 20) * TAU, r = 1.1 + hash(i, v + 40) * 2.4; return [sin(a) * r, cos(a) * r]; }, F = ['gul', 'bal', 'krem', 'mor', 'seftali', 'kizil'];
    for (let i = 0; i < 5; i++) { const [x, z] = pt(i); g.rod([x, 0, z], [x + 0.05, 0.42, z], 0.035, 'yesilK', 3); g.lathe(x + 0.05, 0.38, z, [[0.0, 0], [0.2, 0.12], [0.0, 0.18]], 5, F[(i + v) % 6]); }
    for (let i = 5; i < 8; i++) { const [x, z] = pt(i); g.cone(x, 0, z, 0.22, 0.5, 3, 'yesilK'); g.cone(x + 0.22, 0, z + 0.1, 0.18, 0.36, 3, 'yesil'); }
    for (let i = 8; i < 10; i++) { const [x, z] = pt(i); g.blob(x, 0.08, z, 0.2 + hash(i, v) * 0.22, i % 2 ? 'tas' : 'tasK', 0.7); } if (v === 1) g.lathe(-1.2, 0, 1.1, [[0.45, 0], [0.4, 0.5]], 7, j => (j ? 'ahsapA' : 'ahsap')); if (v === 3) g.bush(1.3, -1.2, 0.5); if (v === 4) { g.lathe(1.5, 0, 0.5, [[0.13, 0], [0.1, 0.3]], 4, 'krem'); g.lathe(1.5, 0.28, 0.5, [[0.34, 0], [0, 0.3]], 6, 'kizil'); }
  }
  t = { pos: g.pos.map(a => new Float32Array(a)), col: g.col.map(a => new Float32Array(a)) }; pads.set(key, t); return t;
}
// Sokaklar, kenar etekleri, korkuluk ve sokak lambaları
function streets(n, color) {
  const g = new Mold(color, 9 + n); const y = (x, z) => domeY(x, z) + STREET; g.vert = streetVert; // güverte aşağı indikçe karartma olmasın
  for (let i = 0; i < n; i++) { const c = TB[i]; for (let k = 0; k < 6; k++) { const [ax, az] = corner(k), [bx, bz] = corner(k + 1); g.k = 0.93 + hash(i * 7 + k, 3) * 0.12; g.tri([c.x, c.y + STREET, c.z], [c.x + ax, y(c.x + ax, c.z + az), c.z + az], [c.x + bx, y(c.x + bx, c.z + bz), c.z + bz], '#d8b78c'); } }
  const rim = new Set(); for (const e of EDGES) {
    const own = e.t.filter(t => t < n); if (own.length !== 1) continue; const A = NODES[e.a], B = NODES[e.b], c = TB[own[0]], flip = (A.x - c.x) * (B.z - c.z) - (A.z - c.z) * (B.x - c.x) > 0, [p, q] = flip ? [B, A] : [A, B], o = 1.03;
    const lo = N => [N.x * 0.97, N.y - 2.2, N.z * 0.97], mid = N => [N.x + (N.x - c.x) * 0.05, N.y - 0.28, N.z + (N.z - c.z) * 0.05], up = N => [N.x, N.y, N.z]; g.k = 0.95 + hash(e.a, e.b) * 0.1;
    g.quad(mid(p), mid(q), up(q), up(p), '#e2c49c'); g.quad(lo(p), lo(q), mid(q), mid(p), 'ahsap'); rim.add(e.a).add(e.b);
    for (const h of [0.45, 0.8]) g.rod([p.x, p.y + h, p.z], [q.x, q.y + h, q.z], 0.055, 'ahsapA', 3); const m = [(p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2]; g.rod(m, [m[0], m[1] + 0.85, m[2]], 0.08, 'ahsap', 3);
  }
  for (const i of rim) { const N = NODES[i]; g.box(N.x, N.y - 0.1, N.z, 0.26, 1.15, 0.26, 'ahsap'); g.cone(N.x, N.y + 1.05, N.z, 0.22, 0.25, 4, color, { a0: PI / 4 }); }
  NODES.forEach((N, i) => { if (rim.has(i) ? hash(i, 2) > 0.3 : hash(i, 2) > 0.34) return; const e = N.e.filter(j => EDGES[j].t.some(t => t < n)); if (!e.length) return; const t = EDGES[e[0]].t.find(q => q < n), d = hypot(TB[t].x - N.x, TB[t].z - N.z), k = rim.has(i) ? 0 : 0.5 / d, x = N.x + (TB[t].x - N.x) * k, z = N.z + (TB[t].z - N.z) * k; g.rod([x, N.y, z], [x, N.y + 2.3, z], 0.07, 'morK'); g.lantern(x, N.y + 2.25, z, 0.24, 'isik', { cap: 'morK', day: 0.3 }); });
  return { pos: g.pos.map(a => new Float32Array(a)), col: g.col.map(a => new Float32Array(a)), gl: new Float32Array(g.gl), an: g.an.map(a => new Float32Array(a)) };
}
function streetVert(L, x, y, z, c, k) { this.pos[L].push(x, y, z); if (L === 1) { this.gl.push(this.glow[0], this.glow[1]); this.an[1].push(0, 0, 0, 0, 1, 0, 0, 0, 0, 0); } this.col[L].push(c.r * k, c.g * k, c.b * k); }
const streetCache = new Map(), street = (n, c) => { const k = n + c; if (!streetCache.has(k)) streetCache.set(k, streets(n, c)); return streetCache.get(k); };
let chainMold = null; // kapalı yapının kapısına çakılan tahtalar ve levha
function chains() {
  if (chainMold) return chainMold; const g = new Mold('#ffffff', 3);
  for (const s of [-1, 1]) { g.rod([s * -2.6, 0.5, 3.75], [s * 2.6, 3.0, 3.75], 0.17, '#a5764e', 4); for (const e of [-1, 1]) g.rod([e * 2.6, 0, 3.7], [e * 2.6, 3.3, 3.7], 0.12, '#6b4636', 4); }
  g.box(0, 1.25, 3.85, 1.25, 0.95, 0.14, '#fff1dc', { bot: true }); g.box(0, 1.65, 3.93, 0.8, 0.2, 0.06, '#c93f4a'); return chainMold = { pos: g.pos.map(a => new Float32Array(a)), col: g.col.map(a => new Float32Array(a)) };
}

// ---------------------------------------------------------------- paylaşılan küçük geometriler
let shared = null;
function common() {
  if (shared) return shared; const geo = (fill, extra) => { const g = new Mold('#ffffff', 5); fill(g); const b = new Buf(false, false); b.add(g.pos[0], g.col[0], new THREE.Matrix4(), 0); const o = b.geometry(40); if (extra) extra(o, g); return o; };
  // insancık: boyanabilir gövde + sabit renkli baş
  const paint = []; const man = geo(g => {
    const mark = (q, fn) => { const a = g.pos[0].length; fn(); for (let i = a; i < g.pos[0].length; i += 3) paint.push(q); };
    mark(1, () => { g.lathe(0, 0.06, 0, [[0.27, 0], [0.24, 0.25], [0.13, 0.66]], 6, '#ffffff', { bot: true }); for (const s of [-1, 1]) g.rod([s * 0.14, 0.62, 0], [s * 0.3, 0.3, 0.08], 0.06, '#ffffff', 3); });
    mark(0, () => { g.k = 1; g.ball(0, 0.9, 0, 0.23, '#f5c7a0', 6, 4); g.quad([-0.11, 0.9, 0.225], [-0.05, 0.9, 0.235], [-0.05, 0.98, 0.225], [-0.11, 0.98, 0.215], 'gece'); g.quad([0.05, 0.9, 0.235], [0.11, 0.9, 0.225], [0.11, 0.98, 0.215], [0.05, 0.98, 0.225], 'gece'); g.quad([-0.12, 0.8, 0.225], [0.12, 0.8, 0.225], [0.05, 0.86, 0.245], [-0.05, 0.86, 0.245], 'ahsapK'); });
    mark(0.6, () => g.lathe(0, 1.02, 0, [[0.24, 0], [0.15, 0.12], [0.13, 0.3]], 6, '#ffe9d0'));
  }, o => o.setAttribute('aPaint', new THREE.BufferAttribute(new Float32Array(paint), 1)));
  const puff = geo(g => { g.blob(0, 0, 0, 0.82, '#ffffff'); g.blob(0.62, -0.12, 0.2, 0.55, '#ffffff'); g.blob(-0.5, 0.1, 0.35, 0.58, '#ffffff'); }); puff.deleteAttribute('color');
  // simge atlası: Z, nota, parıltı, kalp
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const x = cv.getContext('2d'); x.lineJoin = x.lineCap = 'round'; x.fillStyle = x.strokeStyle = '#fff';
  x.lineWidth = 9; x.beginPath(); x.moveTo(16, 14); x.lineTo(48, 14); x.lineTo(16, 50); x.lineTo(48, 50); x.stroke(); // Z
  x.beginPath(); x.ellipse(82, 48, 10, 7, -0.3, 0, 7); x.ellipse(108, 43, 10, 7, -0.3, 0, 7); x.fill(); x.lineWidth = 5; x.beginPath(); x.moveTo(90, 47); x.lineTo(90, 16); x.lineTo(116, 10); x.lineTo(116, 42); x.stroke(); x.lineWidth = 9; x.beginPath(); x.moveTo(91, 18); x.lineTo(115, 12.5); x.stroke();
  x.beginPath(); for (let i = 0; i < 8; i++) { const a = i * PI / 4, r = i % 2 ? 7 : 28; x[i ? 'lineTo' : 'moveTo'](160 + sin(a) * r, 32 - cos(a) * r); } x.closePath(); x.fill();
  x.beginPath(); x.moveTo(224, 54); x.bezierCurveTo(190, 32, 202, 8, 224, 22); x.bezierCurveTo(246, 8, 258, 32, 224, 54); x.fill();
  const im = document.createElement('canvas'); im.width = 256; im.height = 64; im.getContext('2d').drawImage(cv, 0, 0); // koyu kenar: her zeminde okunur
  x.globalCompositeOperation = 'source-in'; x.fillStyle = '#4a3a78'; x.fillRect(0, 0, 256, 64); x.globalCompositeOperation = 'source-over'; { const o = document.createElement('canvas'); o.width = 256; o.height = 64; o.getContext('2d').drawImage(cv, 0, 0); for (let i = 0; i < 12; i++) x.drawImage(o, sin(i * TAU / 12) * 3.5, cos(i * TAU / 12) * 3.5); } x.drawImage(im, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  // seçim halkası ve boş karo işareti (r,g,b,a köşe rengi)
  const flat = fn => { const P = [], C = [], q = (a, b, c, d, A = 1, B = A) => { P.push(...a, ...b, ...c, ...a, ...c, ...d); for (const w of [A, A, B, A, B, B]) C.push(1, 1, 1, w); }; fn(q); const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); o.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60); return o; };
  const hx = (r, k, y) => [sin(k * PI / 3) * r, y, cos(k * PI / 3) * r];
  const ring = flat(q => { for (let k = 0; k < 6; k++) { q(hx(4.95, k, 0.12), hx(4.95, k + 1, 0.12), hx(4.45, k + 1, 0.12), hx(4.45, k, 0.12), 1); q(hx(4.95, k, 0.1), hx(4.95, k + 1, 0.1), hx(4.95, k + 1, 1.9), hx(4.95, k, 1.9), 0.5, 0); } });
  const mark = []; { const r = flat(q => { for (let k = 0; k < 6; k++) { q(hx(4.25, k, 0.14), hx(4.25, k + 1, 0.14), hx(3.9, k + 1, 0.14), hx(3.9, k, 0.14), 1); q(hx(3.9, k, 0.13), hx(3.9, k + 1, 0.13), hx(0.01, k + 1, 0.13), hx(0.01, k, 0.13), 0.5, 0.12); } const b = (w, d) => q([-w, 0.6, d], [w, 0.6, d], [w, 0.6, -d], [-w, 0.6, -d], 1); b(1.25, 0.3); b(0.3, 1.25); }); mark.push(r); }
  return shared = { man, puff, tex, quad: new THREE.PlaneGeometry(1, 1), ring, mark: mark[0] };
}

// ---------------------------------------------------------------- parçacık türleri
const KIND = { // puf: [ömür, ilk boy, son boy, yükselme, saçılma, renk]; simge: atlas karesi
  duman: { l: 3.4, a: 0.32, b: 0.95, up: 1.7, s: 0.35, c: '#d6c8cf' }, buhar: { l: 2.1, a: 0.22, b: 0.6, up: 1.5, s: 0.3, c: '#fff6ee' }, kabarcik: { l: 1.3, a: 0.16, b: 0.3, up: 1.2, s: 0.75, c: '#d678ff' },
  kor: { l: 1.0, a: 0.13, b: 0.02, up: 2.4, s: 0.9, c: '#ffae4a', hot: 2.2 }, talas: { l: 0.7, a: 0.1, b: 0.05, up: 1.6, s: 1.9, g: -5, c: '#eec98f' }, toz: { l: 0.85, a: 0.6, b: 0.1, up: 0.9, s: 0, c: '#e8cfa8' },
  zzz: { l: 2.6, a: 1.0, b: 2.1, up: 1.0, s: 0.3, c: '#cfc6ff', f: 0 }, nota: { l: 2.4, a: 1.1, b: 1.7, up: 1.5, s: 0.7, c: '#ffe08a', f: 1 }, parilti: { l: 0.9, a: 1.1, b: 0.2, up: 0.5, s: 1.6, c: '#fff3b8', f: 2 }, kalp: { l: 1.9, a: 0.6, b: 1.3, up: 1.1, s: 0.4, c: '#ff8fa8', f: 3 },
};
const NP = 44, NS = 24, NM = 24, CLOTH = ['#d9583b', '#2f6f62', '#f5b83d', '#5e548e', '#e07a8b', '#2fb6c9', '#fff1dc', '#8a5a3c'].map(c => new THREE.Color(c));

export function createCity(color) {
  const S = common(), group = new THREE.Group(), U = { uPop: { value: Array.from({ length: 38 }, () => new THREE.Vector4(1, 1, 0, 0)) }, uBase: { value: TB }, uNight: { value: 0 }, uTime: { value: 0 } };
  const empty = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([], 3)); return g; };
  const lam = o => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...o });
  const mStat = patch(lam(), U, false, false, true), mMove = patch(lam(), U, true, false, true), mGlow = patch(new THREE.MeshBasicMaterial({ vertexColors: true }), U, true, true), dStat = patch(new THREE.MeshDepthMaterial(), U, false, false), dMove = patch(new THREE.MeshDepthMaterial(), U, true, false);
  const stat = new THREE.Mesh(empty(), mStat), glow = new THREE.Mesh(empty(), mGlow), move = new THREE.Mesh(empty(), mMove); stat.castShadow = stat.receiveShadow = move.castShadow = move.receiveShadow = true; stat.customDepthMaterial = dStat; move.customDepthMaterial = dMove; group.add(stat, glow, move);
  const sphere = new THREE.Sphere(new THREE.Vector3(0, 4, 0), 50), inst = (geo, mat, n, col) => { const m = new THREE.InstancedMesh(geo, mat, n); m.count = 0; m.boundingSphere = sphere; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (col) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); m.frustumCulled = true; group.add(m); return m; };
  const mMan = lam(); mMan.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPaint;').replace('vColor.rgb *= instanceColor.rgb', 'vColor.rgb *= instanceColor.rgb').replace('#include <color_vertex>', 'vColor = vec4(color * mix(vec3(1.0), instanceColor.rgb, aPaint), 1.0);'); }; mMan.customProgramCacheKey = () => 'insan';
  const men = inst(S.man, mMan, NM, true); men.castShadow = true;
  const mPuff = new THREE.MeshLambertMaterial({ flatShading: true, emissive: '#7a6480', emissiveIntensity: 0.4 }), puffs = inst(S.puff, mPuff, NP, true);
  const mSym = new THREE.MeshBasicMaterial({ map: S.tex, transparent: true, depthWrite: false, toneMapped: false }); mSym.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aS;varying float vA;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2((vMapUv.x + aS.x) * 0.25, vMapUv.y); vA = aS.y;').replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); mvPosition.xy += position.xy * length(instanceMatrix[0].xyz); gl_Position = projectionMatrix * mvPosition;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vA;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vA;'); }; mSym.customProgramCacheKey = () => 'simge';
  const symGeo = S.quad.clone(), aS = new THREE.InstancedBufferAttribute(new Float32Array(NS * 2), 2).setUsage(THREE.DynamicDrawUsage); symGeo.setAttribute('aS', aS); const syms = inst(symGeo, mSym, NS, true); syms.renderOrder = 5;
  const over = (c, o) => new THREE.MeshBasicMaterial({ color: c, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, ...o });
  const ring = new THREE.Mesh(S.ring, over('#ffd24a', { toneMapped: false })); ring.visible = false; ring.matrixAutoUpdate = false; ring.renderOrder = 3; group.add(ring);
  const marks = inst(S.mark, over('#ffe066', { toneMapped: false }), NT, false); marks.visible = false; marks.renderOrder = 2;
  const mGhost = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.68 }), ghost = new THREE.Mesh(empty(), mGhost); ghost.visible = false; ghost.matrixAutoUpdate = false; ghost.renderOrder = 4; group.add(ghost); const ghostGeo = new Map();
  const ghostHex = new THREE.Mesh(S.ring, over('#8dffb0', { toneMapped: false })); ghostHex.visible = false; ghostHex.matrixAutoUpdate = false; ghostHex.renderOrder = 4; group.add(ghostHex);

  const sig = new Int32Array(NT).fill(-2), act = new Float32Array(NT), want = new Float32Array(NT), pop = new Float32Array(NT).fill(9), heights = new Float32Array(NT), phase = Float32Array.from({ length: NT }, (_, i) => hash(i, 1) * 9);
  let nOpen = 0, low = false, emitters = [], full = 0, fullLow = 0, menWant = 4, time = 0, selT = 0, night = 0, wx = null, wz = 0, wy = 0; const boundsR = () => LEVELS[LEVELS.findIndex(l => l.tiles >= nOpen)]?.shellR || 33;

  function rebuild(tiles) {
    const [A, G, M] = WORK, I = new THREE.Matrix4(), T = new THREE.Matrix4(), Ry = new THREE.Matrix4(), st = street(nOpen, color); emitters = []; let pop_ = 4, free = 0; A.n = G.n = M.n = 0;
    A.add(st.pos[0], st.col[0], I, NT); G.add(st.pos[1], st.col[1], I, NT, { gl: st.gl }); const late = [];
    for (let i = 0; i < nOpen; i++) {
      const t = tiles[i], pd = pad(t ? 'taş' : 'çim' + (i * 5 + 2) % 6, color); T.copy(TM[i]); if (!t) T.multiply(Ry.makeRotationY((i % 6) * PI / 3)); A.add(pd.pos[0], pd.col[0], T, NT); if (!t) { heights[i] = 0; marks.setMatrixAt(free++, TM[i]); continue; }
      const m = mold(t.type, t.level, variantOf(t.type, i), color); T.copy(TM[i]).multiply(Ry.makeRotationY(YAW[i])); heights[i] = m.h; const off = !!t.off; A.mold(m, 0, T, i, { off }); G.mold(m, 1, T, i, { off, gl: m.gl, an: off ? null : m.an[1] }); M.mold(m, 2, T, i, { off, an: m.an[2] }); late.push([m, T.clone(), i, off]);
      if (off) { const c = chains(); A.add(c.pos[0], c.col[0], T, i); emitters.push({ k: 'zzz', x: 0, y: m.h * 0.8, z: 0, rate: 0.8, tile: i, always: true, acc: hash(i, 4) }); _v.set(0, m.h * 0.8, 0).applyMatrix4(T); Object.assign(emitters.at(-1), { x: _v.x, y: _v.y, z: _v.z }); }
      else for (const e of m.emit) { _v.set(e.x, e.y, e.z).applyMatrix4(T); emitters.push({ k: e.k, x: _v.x, y: _v.y, z: _v.z, rate: e.rate, col: e.col ? new THREE.Color(e.col) : null, tile: i, always: false, acc: hash(i, 6) }); }
      if (t.type === 'ev' && !off) pop_ += 6 * UPG_POWER[t.level - 1];
    }
    full = A.n; for (const [m, T2, i, off] of late) A.mold(m, 2, T2, i, { off }); fullLow = A.n; // uzak görünüm: hareketli parçalar donuk olarak kabuğun sonunda
    for (const [mesh, b] of [[stat, A], [glow, G], [move, M]]) { mesh.geometry.dispose(); mesh.geometry = b.geometry(boundsR()); } move.userData.n = M.n; stat.geometry.setDrawRange(0, low ? fullLow : full); move.visible = !low && M.n > 0;
    marks.count = free; marks.instanceMatrix.needsUpdate = true; sphere.radius = boundsR() + 14; menWant = Math.round(clamp(pop_ * 0.4, 4, NM)); placeMen();
  }
  function sync(tiles, level) {
    const n = LEVELS[clamp(level, 1, LEVELS.length) - 1].tiles; let dirty = n !== nOpen; nOpen = n;
    for (let i = 0; i < NT; i++) { const t = i < n ? tiles[i] : null, s = t ? BUILDING_IDS.indexOf(t.type) * 8 + t.level * 2 + (t.off ? 1 : 0) : -1; if (s !== sig[i]) { sig[i] = s; dirty = true; } want[i] = t && t.on && !t.off ? 1 : 0; }
    if (dirty) rebuild(tiles);
  }

  // ---- insancıklar: iki açık karo arasındaki sokaklarda köşeden köşeye gezer
  const M = Array.from({ length: NM }, (_, i) => ({ a: -1, b: -1, t: 0, v: 1.1 + hash(i, 8) * 0.9, wait: 0, s: i % 5 === 4 ? 0.72 : 0.95 + hash(i, 3) * 0.2, h: 0, side: (hash(i, 7) - 0.5) * 0.5 }));
  const cloth = new THREE.Color(color); for (let i = 0; i < NM; i++) men.setColorAt(i, i % 4 === 0 ? cloth : CLOTH[i % 8]);
  const nextEdge = (node, from) => { let k = 0, pick = -1, back = -1; for (const j of NODES[node].e) { const e = EDGES[j]; if (!inner(e, nOpen)) continue; const o = e.a === node ? e.b : e.a; if (o === from) { back = o; continue; } if (Math.random() * ++k < 1) pick = o; } return pick >= 0 ? pick : back; };
  function placeMen() { const ok = []; NODES.forEach((N, i) => { if (N.e.some(j => inner(EDGES[j], nOpen))) ok.push(i); }); M.forEach((m, i) => { if (m.a >= 0 && NODES[m.a].e.some(j => { const e = EDGES[j]; return inner(e, nOpen) && (e.a === m.b || e.b === m.b); })) return; m.a = ok[floor(hash(i, nOpen) * ok.length)]; m.b = nextEdge(m.a, -1); m.t = hash(i, 13); }); }
  function moveMen(dt) {
    const n = Math.round(menWant * (1 - 0.45 * night)); men.count = n; const e = men.instanceMatrix.array;
    for (let i = 0; i < n; i++) {
      const m = M[i]; if (m.wait > 0) m.wait -= dt; else { m.t += dt * m.v / HEX; if (m.t >= 1) { const c = nextEdge(m.b, m.a); m.a = m.b; m.b = c; m.t = 0; if (hash(i, floor(time)) < 0.25) m.wait = 0.6 + (i % 5) * 0.5; } }
      const A = NODES[m.a], B = NODES[m.b], t = m.t, dx = B.x - A.x, dz = B.z - A.z, l = hypot(dx, dz) || 1, h = Math.atan2(dx, dz); let d = h - m.h; d -= Math.round(d / TAU) * TAU; m.h += d * min(1, dt * 7); const go = m.wait <= 0, hop = go ? abs(sin(time * 7 * m.v + i)) * 0.14 : 0, x = A.x + dx * t + dz / l * m.side, z = A.z + dz * t - dx / l * m.side, c = cos(m.h) * m.s, s = sin(m.h) * m.s, r = go ? sin(time * 7 * m.v + i) * 0.1 : 0, o = i * 16;
      e[o] = c; e[o + 1] = r * m.s; e[o + 2] = -s; e[o + 3] = 0; e[o + 4] = -r * c; e[o + 5] = m.s * (1 + hop * 0.6); e[o + 6] = r * s; e[o + 7] = 0; e[o + 8] = s; e[o + 9] = 0; e[o + 10] = c; e[o + 11] = 0; e[o + 12] = x; e[o + 13] = domeY(x, z) + STREET + hop; e[o + 14] = z; e[o + 15] = 1;
    }
    men.instanceMatrix.needsUpdate = true;
  }

  // ---- parçacıklar (düz diziler; ölen, sondakiyle yer değiştirir)
  const pool = n => ({ n: 0, max: n, d: new Float32Array(n * 12) }), pf = pool(NP), sy = pool(NS); // x y z vx vy vz yaş ömür boy0 boy1 yerçekimi kare
  function spawn(kind, x, y, z, col, sx = 0, svy = 0, sz = 0) {
    const K = KIND[kind], isS = K.f !== undefined, p = isS ? sy : pf, mesh = isS ? syms : puffs; if (p.n >= p.max || low) return; const o = p.n * 12, d = p.d, r = () => Math.random() - 0.5, q = kind === 'parilti' ? 1.6 : kind === 'kabarcik' ? 0.9 : 0.12;
    d[o] = x + r() * q; d[o + 1] = y + r() * q * 0.4; d[o + 2] = z + r() * q; d[o + 3] = sx + r() * K.s; d[o + 4] = K.up * (0.8 + Math.random() * 0.4) + svy; d[o + 5] = sz + r() * K.s; d[o + 6] = 0; d[o + 7] = K.l * (0.8 + Math.random() * 0.4); const m = 0.8 + Math.random() * 0.4; d[o + 8] = K.a * m; d[o + 9] = K.b * m; d[o + 10] = K.g || 0; d[o + 11] = K.f || 0;
    _c.copy(col || (K.C ||= new THREE.Color(K.c))); if (K.hot) _c.multiplyScalar(K.hot); _c.toArray(mesh.instanceColor.array, p.n * 3); mesh.instanceColor.needsUpdate = true; p.n++;
  }
  function flow(p, mesh, dt, dx, dy, dz, isS) {
    const d = p.d, e = mesh.instanceMatrix.array, C = mesh.instanceColor.array;
    for (let i = 0; i < p.n; i++) {
      const o = i * 12; d[o + 6] += dt; if (d[o + 6] >= d[o + 7]) { p.n--; const l = p.n * 12; for (let k = 0; k < 12; k++) d[o + k] = d[l + k]; for (let k = 0; k < 3; k++) C[i * 3 + k] = C[p.n * 3 + k]; mesh.instanceColor.needsUpdate = true; i--; continue; }
      const t = d[o + 6] / d[o + 7], drag = min(1, d[o + 6] * 1.2) * 0.8; d[o + 4] += d[o + 10] * dt; d[o] += d[o + 3] * dt - dx * drag; d[o + 1] += d[o + 4] * dt - dy * drag; d[o + 2] += d[o + 5] * dt - dz * drag;
      const s = (d[o + 8] + (d[o + 9] - d[o + 8]) * t) * (isS ? 1 : min(1, t * 8) * (t > 0.7 ? (1 - t) / 0.3 : 1)), w = i * 16; { const q = o * 0.7 + d[o + 7] * 40, C1 = cos(q + t) * s, S1 = sin(q + t) * s; e[w] = e[w + 10] = isS ? s : C1; e[w + 8] = isS ? 0 : S1; e[w + 2] = isS ? 0 : -S1; e[w + 5] = s; } e[w + 15] = 1; e[w + 12] = d[o]; e[w + 13] = d[o + 1]; e[w + 14] = d[o + 2]; if (isS) { aS.array[i * 2] = d[o + 11]; aS.array[i * 2 + 1] = min(1, t * 6) * min(1, (1 - t) * 2.5); }
    }
    mesh.count = p.n; mesh.visible = p.n > 0; mesh.instanceMatrix.needsUpdate = true; if (isS) aS.needsUpdate = true;
  }

  function update(dt, nt = 0) {
    dt = min(dt, 0.1); time += dt; U.uTime.value = time; U.uNight.value = night = clamp(nt, 0, 1);
    for (let i = 0; i < nOpen; i++) {
      const a = act[i] += (want[i] - act[i]) * min(1, dt * 3), v = U.uPop.value[i]; phase[i] += dt * a; v.z = phase[i]; v.w = a; let sx = 1, h = 1 + a * 0.008 * sin(phase[i] * 6 + i);
      if (pop[i] < 1.4) { const t = pop[i] += dt, k = Math.exp(-4.6 * t) * cos(13 * t); h *= max(0.02, 1 - k); sx = 1 + k * 0.45 * min(1, t * 5) - max(0, 1 - t * 9) * 0.5; } v.x = sx; v.y = h;
    }
    if (ring.visible) { selT += dt; ring.material.opacity = 0.75 + 0.25 * sin(selT * 5); } if (marks.visible) marks.material.opacity = 0.8 + 0.2 * sin(time * 3.2);
    if (ghost.visible) { ghostT += dt; mGhost.opacity = 0.78 + 0.1 * sin(ghostT * 5); }
    if (low) return; moveMen(dt); mMan.emissive.setRGB(0.12 * night, 0.055 * night, 0.03 * night);
    // yaratık yürürken duman geride kalsın: dünya kaymasını güverte uzayına çevir
    const e = group.matrixWorld.elements; let dx = 0, dy = 0, dz = 0; if (wx !== null) { const X = e[12] - wx, Y = e[13] - wy, Z = e[14] - wz; if (hypot(X, Z) < 12) { dx = X * e[0] + Y * e[1] + Z * e[2]; dy = X * e[4] + Y * e[5] + Z * e[6]; dz = X * e[8] + Y * e[9] + Z * e[10]; } } wx = e[12]; wy = e[13]; wz = e[14];
    const crowd = emitters.length > 24 ? 24 / emitters.length : 1; for (const m of emitters) { const p = m.always ? 1 : act[m.tile]; if (p < 0.3) continue; m.acc += dt * m.rate * crowd * p; if (m.acc >= 1) { m.acc = Math.random() * 0.4; spawn(m.k, m.x, m.y, m.z, m.col); } }
    flow(pf, puffs, dt, dx, dy, dz, false); flow(sy, syms, dt, dx * 0.5, dy * 0.5, dz * 0.5, true);
  }

  // ---- seçim: ışını karo uzayına al, altıgen prizmayla kes
  const O = new THREE.Vector3(), D = new THREE.Vector3(), inv = new THREE.Matrix4(), o2 = new THREE.Vector3(), d2 = new THREE.Vector3(), HN = [0, 1, 2].map(k => [cos(k * PI / 3), sin(k * PI / 3)]);
  function prism(ap, y0, y1) { let a = 0, b = 1e9; const slab = (o, d, lo, hi) => { if (abs(d) < 1e-7) { if (o < lo || o > hi) b = -1; return; } let p = (lo - o) / d, q = (hi - o) / d; if (p > q) [p, q] = [q, p]; a = max(a, p); b = min(b, q); }; slab(o2.y, d2.y, y0, y1); for (const [nx, nz] of HN) slab(o2.x * nx + o2.z * nz, d2.x * nx + d2.z * nz, -ap, ap); return b >= a ? a : Infinity; }
  function pick(ray) {
    group.updateWorldMatrix(true, false); inv.copy(group.matrixWorld).invert(); O.copy(ray.ray.origin).applyMatrix4(inv); D.copy(ray.ray.direction).transformDirection(inv); let best = -1, bt = Infinity;
    for (let i = 0; i < nOpen; i++) { o2.copy(O).applyMatrix4(TI[i]); d2.copy(D).transformDirection(TI[i]); let t = prism(HEX * 0.866, -1.2, 0.1); if (heights[i]) t = min(t, prism(3.1, 0, heights[i] * 0.72), prism(1.6, 0, heights[i])); if (t < bt) { bt = t; best = i; } } return best;
  }
  let gTile = -1, gType = null, ghostT = 0;
  function setGhost(tile, type, ok) {
    const on = tile >= 0 && !!type; ghost.visible = ghostHex.visible = on; if (!on) { gTile = -1; gType = null; return; }
    if (type !== gType) { let g = ghostGeo.get(type); if (!g) { const m = mold(type, 1, 0, color), b = new Buf(false, false), I = new THREE.Matrix4(); for (let L = 0; L < 3; L++) b.mold(m, L, I, 0); g = b.geometry(4); ghostGeo.set(type, g); } ghost.geometry = g; gType = type; }
    if (tile !== gTile) { gTile = tile; ghost.matrix.copy(TM[tile]).multiply(_m.makeRotationY(YAW[tile])); _m.makeScale(1.02, 1.02, 1.02); ghost.matrix.multiply(_m); ghostHex.matrix.copy(TM[tile]); ghost.matrixWorldNeedsUpdate = ghostHex.matrixWorldNeedsUpdate = true; }
    mGhost.color.set(ok ? '#b9ffc4' : '#ff8d84'); mGhost.emissive.set(ok ? '#1f5a34' : '#7a1520'); ghostHex.material.color.set(ok ? '#8dffb0' : '#ff6a5e');
  }
  let sel = -1;
  return {
    group, sync, update, pick, setGhost,
    setGrid(v) { marks.visible = !!v && marks.count > 0; },
    setSelected(i) { if (i === sel) return; sel = i; ring.visible = i >= 0 && i < NT; if (ring.visible) { ring.matrix.copy(TM[i]); ring.matrixWorldNeedsUpdate = true; selT = 0; } },
    setLod(v) { v = !!v; if (v === low) return; low = v; stat.geometry.setDrawRange(0, low ? fullLow : full); move.visible = !low && move.userData.n > 0; men.visible = !low; pf.n = sy.n = 0; puffs.visible = syms.visible = false; wx = null; },
    popup(i) { if (!(i >= 0 && i < NT)) return; pop[i] = 0; for (let k = 0; k < 12; k++) { const a = k * TAU / 12, c = TM[i].elements; _v.set(sin(a) * 3.6, 0.4, cos(a) * 3.6).applyMatrix4(TM[i]); spawn('toz', _v.x, _v.y, _v.z, null, sin(a) * 3.2, c[13] * 0, cos(a) * 3.2); } for (let k = 0; k < 4; k++) { const a = k * 1.6; spawn('parilti', TB[i].x + sin(a) * 2.5, TB[i].y + 5 + k, TB[i].z + cos(a) * 2.5, null); } },
    craftPuff(i) { if (!(i >= 0 && i < NT)) return; const y = TB[i].y + heights[i] * 0.75; for (let k = 0; k < 3; k++) spawn('parilti', TB[i].x + (k - 1) * 1.2, y + k * 0.7, TB[i].z + (k % 2) * 1.2, null, 0, 1.4, 0); },
    dispose() { group.removeFromParent(); for (const m of [stat, glow, move]) m.geometry.dispose(); symGeo.dispose(); for (const g of ghostGeo.values()) g.dispose(); for (const m of [men, puffs, syms, marks]) m.dispose(); for (const m of [mStat, mMove, mGlow, dStat, dMove, mMan, mPuff, mSym, ring.material, marks.material, mGhost, ghostHex.material]) m.dispose(); },
  };
}

// ---------------------------------------------------------------- küçük resimler (tek paylaşılan çizici, sıralı)
const icons = new Map(); let rig = null, queue = Promise.resolve();
function iconRig() {
  if (rig) return rig; const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setClearColor(0, 0); const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  const sun = new THREE.DirectionalLight('#ffd9ae', 3.1); sun.position.set(-5, 9, 7); scene.add(sun, new THREE.HemisphereLight('#ffeedd', '#7a5f9c', 1.9)); cam.position.set(16, 14.5, 26); const mesh = new THREE.Mesh(new THREE.BufferGeometry(), plainMat); scene.add(mesh); return rig = { r, scene, cam, mesh };
}
const ICON_YAW = { zipkin: -1.0, rasathane: 0.45 };
export function buildingIcon(type, level = 1, size = 128) {
  const L = clamp(level, 1, BUILDINGS[type].max || 3), key = type + L + '|' + size; if (icons.has(key)) return icons.get(key);
  const job = queue.then(() => new Promise(res => setTimeout(() => {
    const { r, scene, cam, mesh } = iconRig(), m = mold(type, L, type === 'ev' ? 6 : 0, '#d9583b'), b = new Buf(false, false), I = new THREE.Matrix4(), p = pad('taş', '#d9583b'), R = new THREE.Matrix4().makeRotationY(PI / 6 + (ICON_YAW[type] || 0)).scale(_s.set(1, 0.4, 1)); I.makeRotationY(ICON_YAW[type] || 0); _s.set(1, 1, 1);
    b.add(p.pos[0], p.col[0], R, 0); const boost = Float32Array.from(m.col[1], v => min(1, v * 1.15 + 0.03)); b.mold(m, 0, I, 0); b.add(m.pos[1], boost, I, 0); b.mold(m, 2, I, 0); mesh.geometry.dispose(); mesh.geometry = b.geometry(6);
    // çerçeveye sığdır: kamera düzlemindeki sınırlar
    cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); const V = cam.matrixWorldInverse, P0 = b.p; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < b.n; i++) { if (P0[i * 3 + 1] < -0.6) continue; _v.set(P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2]).applyMatrix4(V); x0 = min(x0, _v.x); x1 = max(x1, _v.x); y0 = min(y0, _v.y); y1 = max(y1, _v.y); }
    const h = max(x1 - x0, y1 - y0) / 2 * 1.06, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; cam.left = cx - h; cam.right = cx + h; cam.top = cy + h; cam.bottom = cy - h; cam.updateProjectionMatrix(); r.setSize(size, size, false); r.render(scene, cam); res(r.domElement.toDataURL('image/png'));
  }, 0)));
  icons.set(key, job); queue = job.catch(() => {}); return job;
}
export const cityStats = { molds, tris: (type, level) => { const m = mold(type, level, 0, '#d9583b'); return m.pos.map(a => a.length / 9); } }; // deneme sayfası için
