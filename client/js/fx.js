// Hareketli dünya nesneleri ve efektler: göktaşı, solucan, fırtına, sandık, zıpkın, toz, para, havai fişek, yazılar.
// Her tür tek InstancedMesh'tir; parçacıklar düz Float32Array havuzlarında yaşar, karede nesne yaratılmaz.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GOODS, GOOD_IDS, BIOMES, RULES, tilePos } from '../../shared/config.js';
import { createWorld } from '../../shared/world.js';
import { meteorVisible } from '../../shared/sim.js';

const TAU = Math.PI * 2, { sin, cos, min, max, abs, floor, random, sqrt, hypot, PI } = Math;
const clamp = (v, a, b) => max(a, min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const rr = (a, b) => a + random() * (b - a);
const wrap = a => { a = (a + PI) % TAU; return a < 0 ? a + PI : a - PI; };
const C = h => new THREE.Color(h);
const COL = { gece: C('#231942'), mor: C('#5e548e'), gul: C('#e07a8b'), seftali: C('#ffb58a'), krem: C('#fff1dc'), bal: C('#f5b83d'), cam: C('#2f6f62'), turkuaz: C('#2fb6c9'), kiremit: C('#d9583b'), ahsap: C('#8a5a3c'), alev: C('#ff8a3c'), yildiz: C('#ffe27a'), is: C('#4a3a48'), beyaz: C('#ffffff') };
const PARTY = [COL.gul, COL.bal, COL.turkuaz, COL.krem, COL.seftali, C('#9b6bff'), C('#4fbf67')];
const SKY = [C('#ff5f7e'), C('#ffb02e'), C('#2fd0e0'), C('#9b6bff'), C('#62d66f'), C('#ff8a3c')]; // havai fişek
const GOODC = Object.fromEntries(GOOD_IDS.map(g => [g, C(GOODS[g].color)]));
const pick = a => a[floor(random() * a.length)];
// Diyarın toz ve toprak renkleri
const DUST = { cayir: C('#e6d9a8'), col: C('#f3d49a'), orman: C('#a58fc4'), buzul: C('#f4fbff'), volkan: C('#8d7a7c'), merkez: C('#dcc79a') };
const SOIL = { cayir: C('#96694a'), col: C('#cf9d58'), orman: C('#4d3c63'), buzul: C('#b9d3e2'), volkan: C('#3c3035'), merkez: C('#8a6a48') };
const STORMC = { cayir: [C('#e0d3a0'), C('#97895e')], col: [C('#ffd998'), C('#c98a4e')], orman: [C('#d3b2e6'), C('#75588f')], buzul: [C('#ffffff'), C('#a3c4dc')], volkan: [C('#a58e8e'), C('#4f3d45')] };
for (const k in BIOMES) DUST[k].lerp(C(BIOMES[k].ground), 0.15);

// ---- geometri yardımcıları ----
function paint(g, col, fn) { // köşe rengi; fn(x,y,z,c) rengi değiştirebilir
  g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
  const p = g.attributes.position, a = new Float32Array(p.count * 3), c = new THREE.Color(), base = C(col);
  for (let i = 0; i < p.count; i++) { c.copy(base); if (fn) fn(p.getX(i), p.getY(i), p.getZ(i), c); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
function lathe(rows, seg, axisZ = true) { // rows: [r, z, renk]; renk alt halkadan alınır
  const pos = [], col = [];
  for (let i = 0; i < rows.length - 1; i++) { const [r0, z0, h] = rows[i], [r1, z1] = rows[i + 1], c = C(h);
    for (let k = 0; k < seg; k++) { const a = k / seg * TAU, b = (k + 1) / seg * TAU;
      const P = (r, z, t) => axisZ ? [sin(t) * r, cos(t) * r, z] : [cos(t) * r, z, sin(t) * r];
      const A = P(r0, z0, a), B = P(r0, z0, b), D = P(r1, z1, a), E = P(r1, z1, b);
      pos.push(...A, ...D, ...B, ...B, ...D, ...E); for (let q = 0; q < 6; q++) col.push(c.r, c.g, c.b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}

// ---- parıltı dokusu: 4x4 hücre ----
const SH = { dot: 0, spark: 1, ring: 2, smoke: 3, beam: 4, star: 5, streak: 6, note: 7, flame: 8, foot: 9, heart: 10, disc: 11 };
function makeAtlas() {
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S * 4; const g = cv.getContext('2d');
  const cell = (i, f) => { g.save(); g.beginPath(); g.rect(i % 4 * S, floor(i / 4) * S, S, S); g.clip(); g.translate(i % 4 * S + S / 2, floor(i / 4) * S + S / 2); f(); g.restore(); };
  const rad = (r, st) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, r); for (const [k, a] of st) q.addColorStop(k, `rgba(255,255,255,${a})`); g.fillStyle = q; g.fillRect(-64, -64, 128, 128); };
  cell(SH.dot, () => rad(60, [[0, 1], [0.18, 0.75], [0.45, 0.26], [0.75, 0.06], [1, 0]]));
  cell(SH.spark, () => { rad(26, [[0, 1], [0.4, 0.5], [1, 0]]); g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 7 : 58, a = i * PI / 4; g.lineTo(sin(a) * r, cos(a) * r); } g.fill(); });
  cell(SH.ring, () => rad(60, [[0, 0], [0.7, 0], [0.8, 0.95], [0.88, 0.95], [1, 0]]));
  cell(SH.smoke, () => { for (const [x, y, r] of [[0, 0, 42], [-20, 12, 30], [22, 8, 30], [4, -22, 30], [-14, -16, 26]]) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,.6)'); q.addColorStop(0.6, 'rgba(255,255,255,.35)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(-64, -64, 128, 128); } });
  cell(SH.beam, () => { const im = g.createImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = (x - 63.5) / 58, k = abs(u) >= 1 ? 0 : (0.35 * (1 - u * u) ** 2 + 0.65 * Math.exp(-u * u * 40)), v = smooth(0, 0.7, y / 127) * smooth(0, 0.03, 1 - y / 127), o = (y * S + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; im.data[o + 3] = 255 * k * v; } g.putImageData(im, SH.beam % 4 * S, floor(SH.beam / 4) * S); });
  const poly5 = (R, r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? r : R, a = i * PI / 5; g.lineTo(sin(a) * q, -cos(a) * q); } g.closePath(); };
  cell(SH.star, () => { g.lineJoin = 'round'; poly5(48, 25); g.strokeStyle = '#7a4a2a'; g.lineWidth = 18; g.stroke(); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 6; g.stroke(); g.fill(); });
  cell(SH.streak, () => { const im = g.createImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = (x - 63.5) / 60, v = y / 127, w = sin(PI * v) ** 0.7, k = max(0, 1 - abs(u) / (0.25 + 0.75 * w)), o = (y * S + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; im.data[o + 3] = 255 * k * w; } g.putImageData(im, SH.streak % 4 * S, floor(SH.streak / 4) * S); });
  cell(SH.note, () => { g.lineCap = 'round'; for (const [c, w] of [['#4a3050', 12], ['#fff', 0]]) { g.fillStyle = g.strokeStyle = c; g.lineWidth = w || 1; for (const x of [-26, 20]) { g.beginPath(); g.ellipse(x, 30, 15, 11, -0.4, 0, TAU); g.fill(); if (w) g.stroke(); } g.lineWidth = 8 + w; g.beginPath(); g.moveTo(-14, 26); g.lineTo(-14, -30); g.lineTo(32, -40); g.lineTo(32, 26); g.stroke(); g.lineWidth = 14 + w; g.beginPath(); g.moveTo(-14, -28); g.lineTo(32, -38); g.stroke(); } });
  cell(SH.flame, () => { const im = g.createImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const v = y / 127, u = (x - 63.5) / 60, w = 0.08 + 0.84 * v ** 1.1 * (v > 0.86 ? sqrt(max(0, 1 - ((v - 0.86) / 0.14) ** 2)) : 1), k = max(0, 1 - (u / w) ** 2), o = (y * S + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = 255; im.data[o + 3] = 255 * k ** 1.4 * v ** 1.5; } g.putImageData(im, SH.flame % 4 * S, floor(SH.flame / 4) * S); });
  cell(SH.foot, () => { g.filter = 'blur(2px)'; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, 12, 34, 38, 0, 0, TAU); g.fill(); for (const [x, y] of [[-28, -28], [0, -42], [28, -28]]) { g.beginPath(); g.ellipse(x, y, 12, 14, x / 90, 0, TAU); g.fill(); } });
  cell(SH.heart, () => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, 44); g.bezierCurveTo(-80, -10, -36, -62, 0, -24); g.bezierCurveTo(36, -62, 80, -10, 0, 44); g.fill(); });
  cell(SH.disc, () => rad(60, [[0, 1], [0.85, 1], [0.95, 0]]));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return t;
}

const FOG_PARS = '#include <common>\n#include <fog_pars_vertex>\n';
const shaderMat = (o, uniforms) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, ...o, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...uniforms } });
const FOGK = `float fogK = 0.0;
#ifdef USE_FOG
 #ifdef FOG_EXP2
  fogK = 1.0 - exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
 #else
  fogK = smoothstep(fogNear, fogFar, vFogDepth);
 #endif
#endif\n`;
// Ton eşleme + renk uzayı düz renge uygulanır, saydamlık sonra çarpılır (önceden çarpılmış alfa; add=1 ise toplamalı).
const OUT = `gl_FragColor = vec4(col, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - add));`;
const PREMUL = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };

const quadGeo = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity); return g; };
const push = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; };

// ---- katı parçacıklar (topak, kaya, mal, para, ses halkası) ----
const F = 23; // x y z  vx vy vz  yaş ömür boy  yerçekimi sürtünme eğri  r g b  açı dönüş  sx sy sz  zıpla eksenTohumu taban
class Solid {
  constructor(geo, mat, cap, extra = 0, shadow = false) {
    this.cap = cap; this.n = 0; this.d = new Float32Array(cap * F); this.k = 0;
    const m = this.mesh = new THREE.InstancedMesh(geo, mat, cap + extra); this.total = cap + extra;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array((cap + extra) * 3), 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; m.visible = false; m.castShadow = shadow; m.matrixAutoUpdate = false;
  }
  emit(x, y, z, vx, vy, vz, life, size, c, grav = 0, drag = 0, curve = 0) {
    const i = (this.n < this.cap ? this.n++ : floor(random() * this.cap)) * F, d = this.d;
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = vx; d[i + 4] = vy; d[i + 5] = vz; d[i + 6] = 0; d[i + 7] = life; d[i + 8] = size; d[i + 9] = grav; d[i + 10] = drag; d[i + 11] = curve;
    d[i + 12] = c.r; d[i + 13] = c.g; d[i + 14] = c.b; d[i + 15] = random() * TAU; d[i + 16] = 0; d[i + 17] = d[i + 18] = d[i + 19] = 1; d[i + 20] = 0; d[i + 21] = random(); d[i + 22] = 0; return i;
  }
  begin() { this.k = 0; }
  // eksen-açı + ölçek matrisini doğrudan tampona yazar
  put(x, y, z, sx, sy, sz, ax, ay, az, ang, r, g, b) {
    if (this.k >= this.total) return; const k = this.k++, m = this.mesh.instanceMatrix.array, o = k * 16, s = sin(ang), c = cos(ang), t = 1 - c;
    m[o] = (t * ax * ax + c) * sx; m[o + 1] = (t * ax * ay + s * az) * sx; m[o + 2] = (t * ax * az - s * ay) * sx; m[o + 3] = 0;
    m[o + 4] = (t * ax * ay - s * az) * sy; m[o + 5] = (t * ay * ay + c) * sy; m[o + 6] = (t * ay * az + s * ax) * sy; m[o + 7] = 0;
    m[o + 8] = (t * ax * az + s * ay) * sz; m[o + 9] = (t * ay * az - s * ax) * sz; m[o + 10] = (t * az * az + c) * sz; m[o + 11] = 0;
    m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    const q = this.mesh.instanceColor.array, u = k * 3; q[u] = r; q[u + 1] = g; q[u + 2] = b;
  }
  putMatrix(M, c, k = 1) { if (this.k >= this.total) return; const i = this.k++; M.toArray(this.mesh.instanceMatrix.array, i * 16); const q = this.mesh.instanceColor.array; q[i * 3] = c.r * k; q[i * 3 + 1] = c.g * k; q[i * 3 + 2] = c.b * k; }
  sim(dt, H) {
    const d = this.d;
    for (let p = 0; p < this.n; p++) {
      const i = p * F; let age = d[i + 6] += dt; const life = d[i + 7];
      if (age >= life) { const l = --this.n * F; if (l !== i) d.copyWithin(i, l, l + F); p--; continue; }
      if (age < 0) continue;
      const dr = Math.exp(-d[i + 10] * dt); d[i + 3] *= dr; d[i + 5] *= dr; d[i + 4] = d[i + 4] * dr - d[i + 9] * dt;
      d[i] += d[i + 3] * dt; d[i + 1] += d[i + 4] * dt; d[i + 2] += d[i + 5] * dt; d[i + 15] += d[i + 16] * dt;
      if (d[i + 20] > 0 && d[i + 4] < 0) { const g = H(d[i], d[i + 2]) + d[i + 8] * 0.4; if (d[i + 1] < g) { d[i + 1] = g; d[i + 4] *= -d[i + 20]; d[i + 3] *= 0.6; d[i + 5] *= 0.6; d[i + 16] *= 0.5; if (d[i + 4] < 3) d[i + 4] = 0; } }
      const k = age / life, cv = d[i + 11]; let s = d[i + 8], sz = d[i + 19];
      if (cv === 0) s *= k < 0.22 ? 0.35 + 0.65 * sin(k / 0.22 * PI / 2) : 1 - smooth(0.22, 1, k); // toz: çabuk kabar, yavaş erir
      else if (cv === 1) s *= (k > 0.75 ? 1 - (k - 0.75) * 4 : 1);
      else if (cv === 2) { s *= 0.25 + 0.75 * sqrt(k); sz *= max(0.02, 1 - k * k); } // halka: büyür, incelir
      const e = d[i + 21]; let ax = 0, ay = 1, az = 0;
      if (e >= 0 && !this.upright) { ax = sin(e * 40); ay = cos(e * 40) * 0.6; az = cos(e * 91); const q = 1 / (hypot(ax, ay, az) || 1); ax *= q; ay *= q; az *= q; }
      this.put(d[i], d[i + 1], d[i + 2], s * d[i + 17], s * d[i + 18], s * sz, ax, ay, az, d[i + 15], d[i + 12], d[i + 13], d[i + 14]);
    }
  }
  end() { const m = this.mesh; m.count = this.k; if (!(m.visible = this.k > 0)) return; push(m.instanceMatrix, this.k); push(m.instanceColor, this.k); }
}

// ---- parıltılar: tek çağrılık yüzler ----
const G = 24; // x y z vx vy vz yaş ömür w0 w1 h(oran) rot dönüş r g b alfa biçim kip toplama sisYok yerçekimi sürtünme parıl
class Glow {
  constructor(tex, cap, extra) {
    this.cap = cap; this.total = cap + extra; this.n = 0; this.k = 0; this.d = new Float32Array(cap * G);
    const g = quadGeo(), at = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.total * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.aPos = at('aPos', 3); this.aSize = at('aSize', 4); this.aCol = at('aCol', 4); this.aMisc = at('aMisc', 3); this.aDir = at('aDir', 3);
    this.mesh = new THREE.Mesh(g, shaderMat({ ...PREMUL, side: THREE.DoubleSide,
      vertexShader: FOG_PARS + `attribute vec3 aPos,aMisc,aDir; attribute vec4 aSize,aCol; varying vec2 vUv; varying vec4 vCol; varying vec2 vM;
void main(){ vec2 c=position.xy; float i=aMisc.x; vUv=vec2((mod(i,4.0)+c.x+0.5)*0.25, 1.0-(floor(i/4.0)+0.5-c.y)*0.25); vCol=aCol; vM=aMisc.yz;
 float s=sin(aSize.z),k=cos(aSize.z); vec2 q=c*aSize.xy; vec4 mvPosition;
 if(aSize.w<0.5){ mvPosition=viewMatrix*vec4(aPos,1.0); mvPosition.xy+=vec2(q.x*k-q.y*s,q.x*s+q.y*k); }
 else if(aSize.w<1.5){ mvPosition=viewMatrix*vec4(aPos+vec3(q.x*k-q.y*s,0.0,q.x*s+q.y*k),1.0); }
 else { vec3 ax=normalize(aDir), sd=normalize(cross(ax,cameraPosition-aPos)+vec3(1e-5)); mvPosition=viewMatrix*vec4(aPos+ax*q.y+sd*q.x,1.0); }
 gl_Position=projectionMatrix*mvPosition;
 #include <fog_vertex>
}`,
      fragmentShader: `#include <common>\n#include <fog_pars_fragment>\nuniform sampler2D map; varying vec2 vUv; varying vec4 vCol; varying vec2 vM;
void main(){ vec4 t=texture2D(map,vUv); float a=t.a*vCol.a, add=vM.x; if(a<0.004) discard; vec3 col=t.rgb*vCol.rgb; ${FOGK}
 fogK*=1.0-vM.y;
#ifdef USE_FOG
 col=mix(col,fogColor,fogK*(1.0-add)); a*=1.0-fogK*add;
#endif
 ${OUT} }` }, { map: { value: tex } }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 6; this.mesh.matrixAutoUpdate = false;
  }
  emit(x, y, z, vx, vy, vz, life, w0, w1, c, alpha, shape = 0, add = 1) {
    const i = (this.n < this.cap ? this.n++ : floor(random() * this.cap)) * G, d = this.d;
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = vx; d[i + 4] = vy; d[i + 5] = vz; d[i + 6] = 0; d[i + 7] = life; d[i + 8] = w0; d[i + 9] = w1; d[i + 10] = 1; d[i + 11] = 0; d[i + 12] = 0;
    d[i + 13] = c.r; d[i + 14] = c.g; d[i + 15] = c.b; d[i + 16] = alpha; d[i + 17] = shape; d[i + 18] = 0; d[i + 19] = add; d[i + 20] = 0; d[i + 21] = 0; d[i + 22] = 0; d[i + 23] = 0; return i;
  }
  begin() { this.k = 0; }
  put(x, y, z, w, h, rot, mode, r, g, b, a, shape, add, nofog, dx, dy, dz) {
    if (this.k >= this.total || a <= 0.003) return; const k = this.k++, k3 = k * 3, k4 = k * 4; let q = this.aPos.array; q[k3] = x; q[k3 + 1] = y; q[k3 + 2] = z;
    q = this.aSize.array; q[k4] = w; q[k4 + 1] = h; q[k4 + 2] = rot; q[k4 + 3] = mode; q = this.aCol.array; q[k4] = r; q[k4 + 1] = g; q[k4 + 2] = b; q[k4 + 3] = a;
    q = this.aMisc.array; q[k3] = shape; q[k3 + 1] = add; q[k3 + 2] = nofog; q = this.aDir.array; q[k3] = dx; q[k3 + 1] = dy; q[k3 + 2] = dz;
  }
  now(x, y, z, s, c, a, shape = 0, add = 1, nofog = 0, rot = 0) { this.put(x, y, z, s, s, rot, 0, c.r, c.g, c.b, a, shape, add, nofog, 0, 1, 0); }
  beam(x, y, z, w, h, c, a, nofog = 1) { this.put(x, y + h / 2, z, w, h, 0, 2, c.r, c.g, c.b, a, SH.beam, 0.85, nofog, 0, 1, 0); }
  sim(dt) {
    const d = this.d;
    for (let p = 0; p < this.n; p++) {
      const i = p * G, age = d[i + 6] += dt, life = d[i + 7];
      if (age >= life) { const l = --this.n * G; if (l !== i) d.copyWithin(i, l, l + G); p--; continue; }
      if (age < 0) continue;
      const dr = Math.exp(-d[i + 22] * dt); d[i + 3] *= dr; d[i + 5] *= dr; d[i + 4] = d[i + 4] * dr - d[i + 21] * dt;
      d[i] += d[i + 3] * dt; d[i + 1] += d[i + 4] * dt; d[i + 2] += d[i + 5] * dt; d[i + 11] += d[i + 12] * dt;
      const k = age / life, w = lerp(d[i + 8], d[i + 9], 1 - (1 - k) * (1 - k)); let a = d[i + 16] * min(1, k * 12) * (1 - k * k); if (d[i + 23]) a *= 0.55 + 0.45 * sin(age * 34 + i);
      this.put(d[i], d[i + 1], d[i + 2], w, w * d[i + 10], d[i + 11], d[i + 18], d[i + 13], d[i + 14], d[i + 15], a, d[i + 17], d[i + 19], d[i + 20], d[i + 3], d[i + 4], d[i + 5]);
    }
  }
  end() { if (!(this.mesh.visible = this.k > 0)) return; this.mesh.geometry.instanceCount = this.k; for (const a of [this.aPos, this.aSize, this.aCol, this.aMisc, this.aDir]) push(a, this.k); }
}

// ---- araziye oturan halkalar ----
const RSEG = 60, RROW = 4, RMAX = 18;
class Rings {
  constructor(H) {
    this.H = H; this.list = Array.from({ length: 14 }, () => ({ on: false, c: C('#fff') })); this.k = 0;
    const g = this.g = new THREE.BufferGeometry(), V = (RSEG + 1) * RROW; g.setAttribute('position', this.p = new THREE.BufferAttribute(new Float32Array(RMAX * V * 3), 3)); g.setAttribute('color', this.c = new THREE.BufferAttribute(new Float32Array(RMAX * V * 4), 4));
    this.p.setUsage(THREE.DynamicDrawUsage); this.c.setUsage(THREE.DynamicDrawUsage);
    const ix = []; for (let r = 0; r < RMAX; r++) for (let j = 0; j < RROW - 1; j++) for (let i = 0; i < RSEG; i++) { const a = r * V + j * (RSEG + 1) + i, b = a + RSEG + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); } g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 3; this.mesh.matrixAutoUpdate = false;
  }
  emit(x, z, r0, r1, w, life, c, a, delay = 0, y = null) { const o = this.list.find(q => !q.on) || this.list[0]; o.on = true; o.x = x; o.z = z; o.r0 = r0; o.r1 = r1; o.w = w; o.life = life; o.age = -delay; o.c.copy(c); o.a = a; o.y = y; }
  // y verilirse halka havada düzdür, verilmezse araziye oturur
  put(x, z, r, w, c, a, dash = 0, rot = 0, y = null, inner = 0) {
    if (this.k >= RMAX || a <= 0.004 || r <= 0.1) return; const V = (RSEG + 1) * RROW, base = this.k++ * V, P = this.p.array, K = this.c.array;
    for (let j = 0; j < RROW; j++) { const rad = max(0, j === 0 ? r - w : j === 1 ? r - w * 0.35 : j === 2 ? r + w * 0.15 : r + w * 0.3), al = j === 0 ? inner : j === 3 ? 0 : a;
      for (let i = 0; i <= RSEG; i++) { const t = i / RSEG * TAU + rot, px = x + sin(t) * rad, pz = z + cos(t) * rad, o = base + j * (RSEG + 1) + i;
        P[o * 3] = px; P[o * 3 + 1] = y === null ? this.H(px, pz) + 0.8 : y; P[o * 3 + 2] = pz; K[o * 4] = c.r; K[o * 4 + 1] = c.g; K[o * 4 + 2] = c.b; K[o * 4 + 3] = dash ? al * smooth(-0.15, 0.15, sin(i / RSEG * TAU * dash)) : al; } }
  }
  begin() { this.k = 0; }
  sim(dt) { for (const o of this.list) { if (!o.on) continue; o.age += dt; if (o.age >= o.life) { o.on = false; continue; } if (o.age < 0) continue; const k = o.age / o.life, e = 1 - (1 - k) ** 2.2; this.put(o.x, o.z, lerp(o.r0, o.r1, e), o.w * (1 - k * 0.5), o.c, o.a * (1 - k) ** 1.2, 0, 0, o.y); } }
  end() { if (!(this.mesh.visible = this.k > 0)) return; const V = (RSEG + 1) * RROW; push(this.p, this.k * V); push(this.c, this.k * V); this.g.setDrawRange(0, this.k * (RROW - 1) * RSEG * 6); }
}

// ---- yazı yüzleri (yüzen yazı ve çizgi roman) ----
class Cards {
  constructor(cv, cols, rows, cap, order) {
    this.cols = cols; this.rows = rows; this.cap = cap; this.k = 0; const g = quadGeo(), at = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.aPos = at('aPos', 3); this.aSize = at('aSize', 4); this.aCell = at('aCell', 2);
    this.tex = new THREE.CanvasTexture(cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.mesh = new THREE.Mesh(g, shaderMat({ ...PREMUL, depthTest: false, fog: false,
      vertexShader: `attribute vec3 aPos; attribute vec4 aSize; attribute vec2 aCell; varying vec2 vUv; varying float vA; void main(){ vUv=vec2((mod(aCell.x,${cols}.0)+position.x+0.5)/${cols}.0,1.0-(floor(aCell.x/${cols}.0)+0.5-position.y)/${rows}.0); vA=aCell.y; vec4 m=viewMatrix*vec4(aPos,1.0); float s=sin(aSize.z),k=cos(aSize.z); vec2 q=position.xy*aSize.xy; m.xy+=vec2(q.x*k-q.y*s,q.x*s+q.y*k); gl_Position=projectionMatrix*m; }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vA; void main(){ vec4 t=texture2D(map,vUv); float a=t.a*vA, add=0.0; if(a<0.01) discard; gl_FragColor=vec4(t.rgb,1.0);
#include <colorspace_fragment>
gl_FragColor=vec4(gl_FragColor.rgb*a,a); }` }, { map: { value: this.tex } }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = order; this.mesh.matrixAutoUpdate = false;
  }
  put(x, y, z, w, h, rot, cell, a) { if (this.k >= this.cap) return; const k = this.k++; this.aPos.setXYZ(k, x, y, z); this.aSize.setXYZW(k, w, h, rot, 0); this.aCell.setXY(k, cell, a); }
  end() { if (!(this.mesh.visible = this.k > 0)) return; this.mesh.geometry.instanceCount = this.k; push(this.aPos, this.k); push(this.aSize, this.k); push(this.aCell, this.k); }
}
const FONT = '"Arial Black","Segoe UI Black","Verdana",sans-serif';
const WORDS = ['GÜM!', 'KÜT!', 'HAP!', 'ÇAT!', 'BOM!', 'PAT!'];
function comicCanvas() {
  const W = 512, H = 320, cv = document.createElement('canvas'); cv.width = W * 2; cv.height = H * 3; const g = cv.getContext('2d'); g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const st = [['#f5b83d', '#d9583b'], ['#ffb58a', '#e07a8b'], ['#e07a8b', '#5e548e'], ['#f5b83d', '#2fb6c9'], ['#ffb58a', '#d9583b'], ['#f5b83d', '#e07a8b']];
  WORDS.forEach((w, i) => { g.save(); g.translate((i % 2 + 0.5) * W, (floor(i / 2) + 0.5) * H);
    const burst = (k, c) => { g.fillStyle = c; g.beginPath(); for (let j = 0; j < 26; j++) { const a = j / 26 * TAU, q = (j % 2 ? 0.68 : 0.9 + 0.1 * sin(j * 7.3 + i)) * k; g.lineTo(sin(a) * 245 * q, cos(a) * 152 * q); } g.closePath(); g.fill(); };
    burst(1, '#231942'); burst(0.94, st[i][1]); burst(0.79, st[i][0]); burst(0.62, '#fff1dc');
    g.rotate(-0.1); g.transform(1, 0, -0.12, 1, 0, 0); g.font = `900 122px ${FONT}`; const k = min(1, 380 / g.measureText(w).width); g.scale(k, k * 1.12);
    g.strokeStyle = '#231942'; g.lineWidth = 30; g.strokeText(w, 6, 12); g.strokeText(w, 0, 0); g.fillStyle = '#231942'; g.fillText(w, 6, 12); const q = g.createLinearGradient(0, -60, 0, 60); q.addColorStop(0, '#fff1dc'); q.addColorStop(0.45, '#ffd35e'); q.addColorStop(1, '#ff7a45'); g.fillStyle = q; g.fillText(w, 0, 0); g.restore(); });
  return cv;
}

// ---- modeller ----
const lambert = (o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...o });
function puffGeo() { // kabarık bulut topağı; normaller yukarı eğik ki yumuşak ışık alsın
  const v = new THREE.Vector3(), g = mergeGeometries([[0, 0, 0, 0.42], [0.3, 0.02, 0.12, 0.27], [-0.22, 0.08, 0.24, 0.29], [-0.12, 0.14, -0.27, 0.27], [0.14, 0.28, -0.04, 0.26]].map(([x, y, z, r]) => {
    const q = new THREE.IcosahedronGeometry(r, 1), P = q.attributes.position, N = q.attributes.normal; for (let j = 0; j < P.count; j++) { v.fromBufferAttribute(P, j).normalize(); v.y = v.y * 0.6 + 0.55; v.normalize(); N.setXYZ(j, v.x, v.y, v.z); } return q.translate(x, y, z); }));
  return paint(g, '#fff', (x, y, z, c) => c.multiplyScalar(0.72 + 0.5 * clamp(y + 0.4, 0, 1)));
}
function parcelGeo() { // iple bağlanmış mal kutusu; renk örnekten gelir
  const box = new THREE.BoxGeometry(1, 0.86, 1), p = box.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * 0.88); p.setZ(i, p.getZ(i) * 0.88); } box.computeVertexNormals();
  return mergeGeometries([paint(box, '#ffffff', (x, y, z, c) => { if (y < 0) c.multiplyScalar(0.8); }), paint(new THREE.BoxGeometry(0.2, 0.92, 1.05), '#fff3d8'), paint(new THREE.BoxGeometry(1.05, 0.92, 0.2), '#fff3d8'), paint(new THREE.BoxGeometry(0.3, 0.16, 0.3).rotateY(PI / 4).translate(0, 0.5, 0), '#ffe0a8')]);
}
function chestGeo() {
  const W = '#8a5a3c', D = '#5f3a2a', B = '#f5b83d', p = [];
  const box = (w, h, d, x, y, z, c) => p.push(paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c));
  box(7, 3.4, 4.8, 0, 1.9, 0, W); box(7.3, 0.7, 5.1, 0, 0.5, 0, D); box(6.4, 0.3, 4.2, 0, 3.6, 0, '#3a2030');
  for (const x of [-2.6, 2.6]) box(0.8, 3.7, 5.2, x, 1.95, 0, B);
  box(7.4, 0.6, 5.2, 0, 3.4, 0, D); box(1.5, 1.7, 0.6, 0, 2.7, 2.6, B); box(0.5, 0.8, 0.3, 0, 2.6, 2.95, '#3a2030');
  const lid = [], add = (g, c) => lid.push(paint(g, c)); // yarı açık kubbeli kapak
  add(new THREE.CylinderGeometry(2.45, 2.45, 7, 8, 1, false, 0, PI).rotateZ(PI / 2).rotateX(-PI / 2 + PI / 2), W);
  for (const x of [-2.6, 2.6]) add(new THREE.CylinderGeometry(2.62, 2.62, 0.8, 8, 1, false, 0, PI).rotateZ(PI / 2).translate(x, 0, 0), B);
  const l = mergeGeometries(lid); l.computeBoundingBox(); // yarım silindir +y'ye baksın
  const m = new THREE.Matrix4(); if (l.boundingBox.min.y < -1) l.applyMatrix4(m.makeRotationX(PI)); else if (l.boundingBox.max.z > 1 && l.boundingBox.min.z > -1) l.applyMatrix4(m.makeRotationX(-PI / 2)); else if (l.boundingBox.min.z < -1 && l.boundingBox.max.z < 1) l.applyMatrix4(m.makeRotationX(PI / 2));
  l.translate(0, 0, 2.4).rotateX(-0.75).translate(0, 3.8, -2.4); p.push(l); return mergeGeometries(p);
}
function sackGeo() {
  const g = lathe([[0.1, 0, '#a87443'], [2.9, 0.1, '#b98350'], [3.6, 1.6, '#cf9a62'], [3.1, 3.4, '#dcab74'], [1.5, 4.7, '#e07a8b'], [1.45, 5.2, '#e8bd8a'], [2.5, 6.3, '#8a5a3c'], [1.6, 6, '#5f3a2a'], [0.1, 5.4, '#5f3a2a']], 9, false);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.07 * sin(x * 2 + y * 3) ; p.setXYZ(i, x * k + (y > 4.5 ? 0.3 : 0), y, z * k); }
  g.computeVertexNormals(); return mergeGeometries([g, paint(new THREE.BoxGeometry(1.7, 1.9, 0.3).rotateZ(0.2).translate(0.8, 2.2, 3.35), '#d9583b')]);
}
const flip = g => { // iç yüz sırası
  const p = g.attributes.position.array, c = g.attributes.color.array; for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { let t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t; t = c[i + 3 + k]; c[i + 3 + k] = c[i + 6 + k]; c[i + 6 + k] = t; } g.computeVertexNormals(); return g; };
// Solucan: +Z ileri, yarıçap ~8
const WS = { skin: '#c9627a', dark: '#7a3a5e', light: '#ee9a94', belly: '#ffd0a0', gum: '#8c2340', tooth: '#fff1dc' };
const bellyPaint = g => { const p = g.attributes.position, c = g.attributes.color, b = C(WS.belly); for (let i = 0; i < p.count; i += 3) { const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3; if (y < -4.2) for (let k = 0; k < 3; k++) c.setXYZ(i + k, b.r, b.g, b.b); } return g; };
function wormSegGeo() {
  const g = bellyPaint(lathe([[6.4, -3.6, WS.dark], [7.4, -2.6, WS.skin], [8.2, -0.8, WS.light], [8, 1, WS.skin], [7, 2.5, WS.dark], [6.2, 3.6, WS.dark]], 14));
  const sp = [paint(new THREE.ConeGeometry(1.5, 3.8, 5).rotateX(-0.5).translate(0, 9, -0.6), WS.belly)]; for (const s of [-1, 1]) sp.push(paint(new THREE.ConeGeometry(1.1, 2.6, 5).rotateX(-0.5).translate(0, 8.8, -0.4).rotateZ(s * 0.75), WS.belly));
  return mergeGeometries([g, ...sp]);
}
function wormHeadGeo() {
  const out = [bellyPaint(lathe([[6.4, -4, WS.dark], [8, -2.2, WS.skin], [9.4, 1, WS.light], [9.8, 4, WS.skin], [9.2, 7, WS.dark], [8.6, 8.4, WS.gum]], 16)), lathe([[8.6, 8.4, WS.gum], [7.2, 7.6, WS.gum], [6, 3, '#5e1734'], [3.6, -1, '#3a0f28'], [0.05, -2.5, '#1d0818']], 16)];
  for (const [n, r, z, s, o] of [[14, 7.6, 7.6, 1, 0], [10, 5.9, 4, 0.8, 0.2]]) for (let i = 0; i < n; i++) out.push(paint(new THREE.ConeGeometry(0.95 * s, 3.4 * s, 4).rotateX(PI - 0.35).translate(0, r - 1.2 * s, z).rotateZ(i / n * TAU + o), WS.tooth)); // içe bakan diş halkaları
  for (const s of [-1, 1]) { const e = [
    paint(new THREE.CylinderGeometry(1.6, 2.3, 3.4, 8).translate(0, -2.6, 0), WS.skin), paint(new THREE.IcosahedronGeometry(3.5, 2), '#fff8ea'),
    paint(new THREE.IcosahedronGeometry(1.6, 1).scale(1, 1, 0.55).translate(-s * 0.7, -0.1, 3.05), '#231942'), paint(new THREE.IcosahedronGeometry(0.55, 0).translate(-s * 0.7 + 0.6, 0.7, 3.9), '#ffffff'),
    paint(new THREE.SphereGeometry(3.75, 10, 4, 0, TAU, 0, PI * 0.36).rotateX(0.35).rotateZ(s * 0.5), WS.dark)]; // kızgın göz kapağı
    out.push(mergeGeometries(e).translate(s * 4.4, 12.2, 1.5)); }
  return mergeGeometries(out);
}
function wormJawGeo() { // çiçek gibi açılan çene yaprağı; menteşe başlangıç noktasında
  const pos = [], col = [], NU = 6, NV = 6, L = 12.5, w = v => 6.7 * max(0.02, 1 - v ** 2.1), pt = (u, v, o) => [u * w(v), 2.1 * sin(PI * v * 0.8) - u * u * w(v) * 0.42 - o * (1 - v * 0.7), v * L];
  const quad = (a, b, c, d, h) => { const k = C(h); pos.push(...a, ...b, ...c, ...b, ...d, ...c); for (let i = 0; i < 6; i++) col.push(k.r, k.g, k.b); };
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const u0 = i / NU * 2 - 1, u1 = u0 + 2 / NU, v0 = j / NV, v1 = v0 + 1 / NV;
    quad(pt(u0, v0, 0), pt(u0, v1, 0), pt(u1, v0, 0), pt(u1, v1, 0), j % 2 ? WS.skin : WS.light); quad(pt(u1, v0, 1.1), pt(u1, v1, 1.1), pt(u0, v0, 1.1), pt(u0, v1, 1.1), j < 2 ? '#5e1734' : WS.gum); }
  for (const u of [-1, 1]) for (let j = 0; j < NV; j++) { const v0 = j / NV, v1 = v0 + 1 / NV; u < 0 ? quad(pt(u, v0, 1.1), pt(u, v1, 1.1), pt(u, v0, 0), pt(u, v1, 0), WS.dark) : quad(pt(u, v0, 0), pt(u, v1, 0), pt(u, v0, 1.1), pt(u, v1, 1.1), WS.dark); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); const out = [g];
  for (const v of [0.15, 0.36, 0.56, 0.76]) for (const u of [-0.82, 0.82]) { const q = pt(u, v, 1.1); out.push(paint(new THREE.ConeGeometry(0.9 * (1.2 - v * 0.5), 3.4 * (1.2 - v * 0.5), 4).rotateX(PI + 0.25).translate(q[0], q[1] - 1.2, q[2]), WS.tooth)); }
  const t = pt(0, 0.97, 0.5); out.push(paint(new THREE.ConeGeometry(0.9, 3.8, 5).rotateX(PI / 2 + 0.8).translate(0, t[1] - 0.9, t[2] + 0.6), WS.tooth)); return mergeGeometries(out);
}
function moundGeo() { // kabaran toprak: topak topak halka, ortası çukur
  const p = []; let s = 5; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  p.push(lathe([[1.45, -0.5, '#cfcfcf'], [1.05, 0.28, '#ffffff'], [0.72, 0.3, '#8a8a8a'], [0.05, 0.02, '#6a6a6a']], 11, false));
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + R() * 0.4, k = 0.2 + R() * 0.2; p.push(paint(new THREE.IcosahedronGeometry(k, 0).rotateY(R() * 6).translate(sin(a) * (0.95 + R() * 0.3), 0.2 + R() * 0.14, cos(a) * (0.95 + R() * 0.3)), i % 3 ? '#ffffff' : '#d8d0c8')); }
  return mergeGeometries(p.map(g => { g.computeVertexNormals(); return g; }));
}
function crystalGeo() { return mergeGeometries([lathe([[0.62, -0.6, '#ffb84a'], [0.8, 0.3, '#ffe9a0'], [0.66, 1.9, '#fffbe4'], [0.02, 3, '#ffffff']], 6, false)]); }
function hookGeo() { const M = '#5e548e', p = [paint(new THREE.ConeGeometry(1.3, 4, 6).rotateX(PI / 2).translate(0, 0, 2), '#fff1dc'), paint(new THREE.CylinderGeometry(0.45, 0.45, 4, 6).rotateX(PI / 2).translate(0, 0, -1.5), '#8a5a3c')]; for (let i = 0; i < 3; i++) p.push(paint(new THREE.ConeGeometry(0.55, 2.6, 4).rotateX(-PI / 2 - 0.6).translate(0, 1.4, 0.2).rotateZ(i * TAU / 3), M)); return mergeGeometries(p); }
function arrowGeo() { return mergeGeometries([paint(new THREE.ConeGeometry(4.2, 5.4, 7).rotateX(PI).translate(0, 2.7, 0), '#ffd35e'), paint(new THREE.CylinderGeometry(1.7, 1.7, 5, 7).translate(0, 7.6, 0), '#f5b83d'), paint(new THREE.CylinderGeometry(2.1, 2.1, 1, 7).translate(0, 10.2, 0), '#fff1dc')]); }

export function createFx(scene, heightAt) {
  const H = heightAt, root = new THREE.Group(); root.name = 'fx'; scene.add(root);
  let mul = 1, quality = 2, time = 0, simT = 0, simDt = 0, world = null, last = null, me = null, getB = () => null;
  const cam = new THREE.Vector3(0, 60, 120), camDir = new THREE.Vector3(0, 0, -1);
  const V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), V4 = new THREE.Vector3(), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4(), TC = new THREE.Color(), TC2 = new THREE.Color();

  // ---- katmanlar ----
  const atlas = makeAtlas();
  const puffs = new Solid(puffGeo(), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x4a3f50, emissiveIntensity: 0.5 }), 360, 64); puffs.upright = true;
  const rocks = new Solid(paint(new THREE.DodecahedronGeometry(0.5, 0), '#fff'), lambert(), 380);
  const goods = new Solid(parcelGeo(), lambert({ emissive: 0x3a2a30 }), 90, 130);
  const coins = new Solid(mergeGeometries([paint(new THREE.CylinderGeometry(0.5, 0.5, 0.16, 10).rotateX(PI / 2), '#ffc93f'), paint(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 8).rotateX(PI / 2), '#fff0a8')]), lambert({ emissive: 0x6a4410 }), 40, 90);
  const torusMat = new THREE.MeshBasicMaterial({ vertexColors: true }); // sz/sx oranı halkanın kalınlığıdır
  torusMat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `float th=length(instanceMatrix[2].xyz)/max(length(instanceMatrix[0].xyz),1e-4); vec2 rc=normalize(position.xy)*0.44; vec3 transformed=vec3(rc,0.0)+(position-vec3(rc,0.0))*th; transformed.z/=max(th,1e-3);`); };
  const hoops = new Solid(paint(new THREE.TorusGeometry(0.44, 0.06, 6, 40), '#fff'), torusMat, 40);
  const glow = new Glow(atlas, 640, 220), rings = new Rings(H);
  const chests = new Solid(chestGeo(), lambert(), 0, 48, true), sacks = new Solid(sackGeo(), lambert(), 0, 24, true);
  const crystals = new Solid(crystalGeo(), lambert({ emissive: 0xd08a28, emissiveIntensity: 0.75 }), 0, 48);
  const comets = new Solid(paint(new THREE.IcosahedronGeometry(1, 1), '#fff', (x, y, z, c) => { if (sin(x * 9) + sin(y * 7) + sin(z * 8) > 0.3) c.set('#ffb04a'); }), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), 0, 4);
  const wormBody = new Solid(wormSegGeo(), lambert({ side: THREE.DoubleSide }), 0, 24, true), wormHead = new Solid(wormHeadGeo(), lambert({ side: THREE.DoubleSide }), 0, 1, true), wormJaw = new Solid(wormJawGeo(), lambert({ side: THREE.DoubleSide }), 0, 5);
  const mounds = new Solid(moundGeo(), lambert(), 0, 48);
  const rope = new Solid(paint(new THREE.CylinderGeometry(0.5, 0.5, 1, 5).rotateX(PI / 2), '#fff'), lambert({ emissive: 0x40302a }), 0, 96), hooks = new Solid(hookGeo(), lambert({ emissive: 0x302838 }), 0, 6);
  const arrow = new Solid(arrowGeo(), lambert({ emissive: 0x7a4a10, emissiveIntensity: 0.8 }), 0, 1);
  const comic = new Cards(comicCanvas(), 2, 3, 12, 20);
  const solids = [puffs, rocks, goods, coins, hoops], immed = [chests, sacks, crystals, comets, wormBody, wormHead, wormJaw, mounds, rope, hooks, arrow];
  for (const s of [...solids, ...immed]) root.add(s.mesh); root.add(glow.mesh, rings.mesh, comic.mesh);

  // ---- yüzen yazı ----
  const FW = 320, FH = 80, FN = 24, fcv = document.createElement('canvas'); fcv.width = FW * 4; fcv.height = FH * 6; const fctx = fcv.getContext('2d', { willReadFrequently: false });
  const words = new Cards(fcv, 4, 6, FN, 21); root.add(words.mesh);
  const cells = Array.from({ length: FN }, () => ({ key: '', used: -1, w: 1 })), floats = Array.from({ length: FN }, () => ({ on: false, age: 0, x: 0, y: 0, z: 0, cell: 0, dx: 0 }));
  function float(text, x, y, z, color = '#ffe27a') {
    const key = text + '|' + color; let ci = cells.findIndex(c => c.key === key);
    if (ci < 0) {
      ci = 0; let best = Infinity; for (let i = 0; i < FN; i++) { const busy = floats.some(f => f.on && f.cell === i); const s = cells[i].used + (busy ? 1e9 : 0); if (s < best) { best = s; ci = i; } }
      const c = cells[ci], ox = ci % 4 * FW, oy = floor(ci / 4) * FH; c.key = key; fctx.save(); fctx.beginPath(); fctx.rect(ox, oy, FW, FH); fctx.clip(); fctx.clearRect(ox, oy, FW, FH); fctx.translate(ox + FW / 2, oy + FH / 2 + 2);
      fctx.font = `900 46px ${FONT}, "Segoe UI Emoji"`; fctx.textAlign = 'center'; fctx.textBaseline = 'middle'; fctx.lineJoin = 'round'; const k = min(1, (FW - 26) / fctx.measureText(text).width); fctx.scale(k, k);
      fctx.strokeStyle = '#231942'; fctx.lineWidth = 15; fctx.strokeText(text, 0, 2); fctx.fillStyle = typeof color === 'string' ? color : '#' + new THREE.Color(color).getHexString(); fctx.fillText(text, 0, 0); fctx.restore(); words.tex.needsUpdate = true;
    }
    cells[ci].used = time; let f = floats.find(q => !q.on) || floats.reduce((a, b) => (b.age > a.age ? b : a)); let near = 0; for (const q of floats) if (q.on && q.age < 0.5 && hypot(q.x - x, q.z - z) < 12) near++;
    f.on = true; f.age = -near * 0.12; f.x = x; f.y = y; f.z = z; f.cell = ci; f.dx = rr(-1, 1);
  }
  const pops = Array.from({ length: 10 }, () => ({ on: false }));
  function pow(word, x, y, z, size = 1) { const p = pops.find(q => !q.on) || pops[0]; p.on = true; p.age = 0; p.x = x; p.y = y; p.z = z; p.s = size; p.w = max(0, WORDS.indexOf(word)); p.r = rr(-0.22, 0.22); }
  function updateCards(dt) {
    words.k = comic.k = 0;
    for (const f of floats) { if (!f.on) continue; f.age += dt; if (f.age < 0) continue; if (f.age > 1.9) { f.on = false; continue; }
      const D = clamp(cam.distanceTo(V1.set(f.x, f.y, f.z)), 40, 420), s = D * 0.021 * (f.age < 0.16 ? 0.4 + 0.75 * sin(f.age / 0.16 * PI / 2) : 1 + 0.15 * max(0, 1 - (f.age - 0.16) * 6)), up = (1 - (1 - f.age / 1.9) ** 2) * D * 0.085;
      words.put(f.x + f.dx * D * 0.008, f.y + up, f.z, s * 9.6, s * 2.4, 0, f.cell, 1 - smooth(1.35, 1.9, f.age)); }
    for (const p of pops) { if (!p.on) continue; p.age += dt; if (p.age > 1.15) { p.on = false; continue; }
      const D = clamp(cam.distanceTo(V1.set(p.x, p.y, p.z)), 60, 380), k = p.age, e = k < 0.12 ? k / 0.12 * 1.3 : 1 + 0.3 * Math.exp(-(k - 0.12) * 9) * cos((k - 0.12) * 26), s = D * 0.034 * p.s * e * (k > 0.9 ? 1 - (k - 0.9) * 3.6 : 1);
      comic.put(p.x, p.y + k * 4, p.z, s * 8, s * 5, p.r + sin(k * 30) * 0.05 * max(0, 1 - k * 2), p.w, k > 0.9 ? 1 - (k - 0.9) * 4 : 1); }
    words.end(); comic.end();
  }

  // ---- ayak izleri: konumu sabit, solmayı gölgelendirici yapar ----
  const DN = 140, dgeo = quadGeo(), dInfo = new THREE.InstancedBufferAttribute(new Float32Array(DN * 2).fill(-999), 2);
  dgeo.setAttribute('aM0', new THREE.InstancedBufferAttribute(new Float32Array(DN * 3), 3)); dgeo.setAttribute('aM1', new THREE.InstancedBufferAttribute(new Float32Array(DN * 3), 3)); dgeo.setAttribute('aM2', new THREE.InstancedBufferAttribute(new Float32Array(DN * 3), 3)); dgeo.setAttribute('aInfo', dInfo); dgeo.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(DN * 3), 3));
  const decals = new THREE.Mesh(dgeo, shaderMat({ ...PREMUL, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: FOG_PARS + `attribute vec3 aM0,aM1,aM2,aCol; attribute vec2 aInfo; uniform float uT; varying vec2 vUv; varying float vA; varying vec3 vC; void main(){ float k=(uT-aInfo.x)/aInfo.y; vA=k>=1.0||k<0.0?0.0:0.5*(1.0-k*k); vC=aCol; vUv=vec2((1.0+position.x+0.5)*0.25,1.0-(2.5-position.y)*0.25); vec4 mvPosition=viewMatrix*vec4(aM2+aM0*position.x+aM1*position.y,1.0); gl_Position=vA<=0.0?vec4(2.0,2.0,2.0,1.0):projectionMatrix*mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `#include <common>\n#include <fog_pars_fragment>\nuniform sampler2D map; varying vec2 vUv; varying float vA; varying vec3 vC; void main(){ float a=texture2D(map,vUv).a*vA, add=0.0; vec3 col=vC; ${FOGK} a*=1.0-fogK; if(a<0.01) discard; ${OUT} }` }, { map: { value: atlas }, uT: { value: 0 } }));
  decals.frustumCulled = false; decals.visible = false; decals.renderOrder = 2; decals.matrixAutoUpdate = false; root.add(decals); let dNext = 0, dUntil = -1; dgeo.instanceCount = DN;
  function decal(x, z, size, h, c, life) {
    const i = dNext; dNext = (dNext + 1) % DN; const e = size * 0.5, y = H(x, z), nx = (H(x - e, z) - H(x + e, z)) / (2 * e), nz = (H(x, z - e) - H(x, z + e)) / (2 * e);
    const s = sin(h), k = cos(h), A = dgeo.attributes; // sağ = (cos h, -sin h), ileri = (sin h, cos h); eğime yatırılır
    A.aM0.setXYZ(i, k * size, -(k * nx - s * nz) * size, -s * size); A.aM1.setXYZ(i, s * size, -(s * nx + k * nz) * size, k * size); A.aM2.setXYZ(i, x, y + 0.45, z); A.aCol.setXYZ(i, c.r, c.g, c.b); dInfo.setXY(i, time, life);
    for (const n of ['aM0', 'aM1', 'aM2', 'aCol', 'aInfo']) A[n].needsUpdate = true; dUntil = max(dUntil, time + life);
  }

  // ---- krater: üç yuva, iniş anında araziye göre kurulur ----
  const CS = 26, CR = 7, CV = CS * (CR - 1) * 6, craterG = new THREE.BufferGeometry(), cP = new THREE.BufferAttribute(new Float32Array(3 * CV * 3), 3), cC = new THREE.BufferAttribute(new Float32Array(3 * CV * 3), 3);
  craterG.setAttribute('position', cP); craterG.setAttribute('color', cC); craterG.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(3 * CV * 3), 3)); craterG.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
  const craterM = new THREE.Mesh(craterG, lambert()); craterM.frustumCulled = false; craterM.visible = false; craterM.receiveShadow = true; craterM.matrixAutoUpdate = false; root.add(craterM);
  const craters = [0, 1, 2].map(i => ({ i, id: -1, k: 0, x: 0, z: 0, base: new Float32Array(CV * 3), top: new Float32Array(CV * 3) }));
  function digCrater(o, x, z) {
    const soil = SOIL[biome(x, z)], prof = [[0, 0.5, 0], [6, 0.7, 1], [11, 2, 2], [15, 5.4, 3], [18, 4.6, 4], [23, 1.4, 5], [29, -0.6, 5]], cc = [C('#ffcf6a'), C('#c8593a'), C('#43303c'), null, null, null]; let q = 0; o.x = x; o.z = z;
    const pt = (j, i) => { const a = i / CS * TAU, w = j > 1 ? 1 + 0.13 * sin(i * 5.3 + j) : 1, r = prof[j][0] * w, px = x + sin(a) * r, pz = z + cos(a) * r, y = H(px, pz); o.base[q] = px; o.base[q + 1] = y - 2; o.base[q + 2] = pz; o.top[q] = px; o.top[q + 1] = y + prof[j][1] * (j > 2 && j < 5 ? 0.75 + 0.45 * abs(sin(i * 2.7)) : 1); o.top[q + 2] = pz; q += 3; };
    for (let j = 0; j < CR - 1; j++) for (let i = 0; i < CS; i++) { const at = o.i * CV + q / 3; pt(j, i); pt(j + 1, i); pt(j, i + 1); pt(j, i + 1); pt(j + 1, i); pt(j + 1, i + 1); TC.copy(cc[prof[j][2]] || soil); if (!cc[prof[j][2]]) TC.lerp(COL.is, (j === 3 ? 0.45 : 0.15) + 0.2 * ((i * 7) % 3 === 0)); for (let k = 0; k < 6; k++) cC.setXYZ(at + k, TC.r, TC.g, TC.b); }
    cC.needsUpdate = true;
  }
  function poseCraters(dt) { let any = false, dirty = false; for (const o of craters) { const want = o.id >= 0 ? 1 : 0, old = o.k; o.k = want ? min(1, o.k + dt * 4) : max(0, o.k - dt * 0.4); if (o.k > 0) any = true; if (o.k !== old) { dirty = true; const A = cP.array, b = o.i * CV * 3; for (let i = 0; i < CV * 3; i++) A[b + i] = o.k > 0 ? o.base[i] + (o.top[i] - o.base[i]) * o.k : 0; } } craterM.visible = any; if (dirty) cP.needsUpdate = true; }

  // ---- fırtına ----
  const NT = 128, nd = new Uint8Array(NT * NT * 4); { // döşenebilir gürültü
    const oct = (n, s) => { const v = Array.from({ length: n * n }, (_, i) => { const q = sin((i + 1) * 12.9898 * s) * 43758.5453; return q - floor(q); }); return (x, y) => { x = x / NT * n; y = y / NT * n; const i = floor(x), j = floor(y), f = smooth(0, 1, x - i), g = smooth(0, 1, y - j), a = v[(j % n) * n + i % n], b = v[(j % n) * n + (i + 1) % n], c = v[((j + 1) % n) * n + i % n], d = v[((j + 1) % n) * n + (i + 1) % n]; return lerp(lerp(a, b, f), lerp(c, d, f), g); }; };
    const a = oct(4, 1.1), b = oct(8, 1.7), c = oct(16, 2.3), d = oct(32, 3.1); for (let y = 0; y < NT; y++) for (let x = 0; x < NT; x++) { const o = (y * NT + x) * 4, v = a(x, y) * 0.45 + b(x, y) * 0.28 + c(x, y) * 0.17 + d(x, y) * 0.1; nd[o] = nd[o + 1] = nd[o + 2] = clamp((v - 0.5) * 1.7 + 0.5, 0, 1) * 255; nd[o + 3] = 255; } }
  const noiseT = new THREE.DataTexture(nd, NT, NT); noiseT.wrapS = noiseT.wrapT = THREE.RepeatWrapping; noiseT.magFilter = THREE.LinearFilter; noiseT.minFilter = THREE.LinearMipmapLinearFilter; noiseT.generateMipmaps = true; noiseT.needsUpdate = true;
  const wallG = new THREE.CylinderGeometry(1, 1, 1, 56, 8, true); wallG.translate(0, 0.5, 0); const SH2 = 185;
  const storms = [0, 1].map(() => { const m = new THREE.Mesh(wallG, shaderMat({ ...PREMUL, side: THREE.DoubleSide, forceSinglePass: false,
    vertexShader: FOG_PARS + `uniform float uT; varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec3 p=position; float y=p.y; float a=atan(p.x,p.z); p.xz*=1.0-0.10*sin(y*2.6)+0.30*y*y+0.035*sin(a*5.0+uT*1.3+y*5.0)+0.03*sin(a*9.0-uT*1.9); vec4 w=modelMatrix*vec4(p,1.0); vW=w.xyz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `#include <common>\n#include <fog_pars_fragment>\nuniform sampler2D map; uniform vec3 uA,uB; uniform float uT,uK; varying vec2 vUv; varying vec3 vW;
void main(){ vec2 p=vec2(vUv.x*5.0+uT*0.055+vUv.y*0.55, vUv.y*0.75-uT*0.02); float n=texture2D(map,p).r; float m=texture2D(map,vec2(vUv.x*9.0+uT*0.13+vUv.y*0.9, vUv.y*1.6+uT*0.03)).r; float d=n*0.62+m*0.38;
 float top=1.0-smoothstep(0.42,1.0,vUv.y+(d-0.5)*0.9), foot=smoothstep(0.55,0.0,vUv.y);
 float band=smoothstep(0.30,0.36,d)*0.42+smoothstep(0.47,0.53,d)*0.3+smoothstep(0.62,0.68,d)*0.28; // kademeli, elle boyanmış gibi
 float a=(0.34+0.5*band+0.34*foot)*top*uK; float near=distance(cameraPosition,vW); a*=smoothstep(8.0,75.0,near); a=min(a,0.93); float add=0.0;
 vec3 col=mix(uB,uA,clamp(band*0.95+0.05-foot*0.15,0.0,1.0)); ${FOGK}
#ifdef USE_FOG
 col=mix(col,fogColor,fogK*0.6); a*=1.0-fogK*0.35;
#endif
 if(a<0.01) discard; ${OUT} }` }, { map: { value: noiseT }, uA: { value: C('#ffd998') }, uB: { value: C('#c98a4e') }, uT: { value: 0 }, uK: { value: 1 } }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 4; root.add(m); return { m, id: -1, x: 0, z: 0, r: 0, y: 0, a: C('#fff'), b: C('#fff') }; });
  // Kamera fırtınadayken çevresinde savrulan taneler (konum tamamen gölgelendiricide)
  const GN = 340, gg = quadGeo(); { const s = new Float32Array(GN * 4); for (let i = 0; i < s.length; i++) s[i] = random(); gg.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 4)); }
  const grit = new THREE.Mesh(gg, shaderMat({ ...PREMUL, side: THREE.DoubleSide,
    vertexShader: FOG_PARS + `attribute vec4 aS; uniform vec3 uO,uC,uW; uniform float uT,uK; varying vec2 vUv; varying float vA; varying float vS;
void main(){ vec3 B=vec3(190.0,90.0,190.0); vec3 p=mod(aS.xyz*B+uO*(0.75+aS.w*0.5)+vec3(0.0,sin(uT*2.0+aS.w*40.0)*4.0,0.0)-uC,B)-B*0.5; float e=max(abs(p.x),abs(p.z))/95.0; vec3 w=p+uC; vS=step(0.78,aS.w);
 vec3 ax=normalize(uW+vec3(0.0,sin(uT*3.0+aS.x*30.0)*0.25,0.0)), sd=normalize(cross(ax,cameraPosition-w)); float len=mix(9.0,30.0,vS)*(0.6+aS.x), wid=mix(0.34,15.0,vS)*(0.6+aS.y);
 w+=ax*position.y*len+sd*position.x*wid; vUv=vec2(((vS>0.5?3.0:2.0)+position.x+0.5)*0.25,1.0-((vS>0.5?0.0:1.0)+0.5-position.y)*0.25); vA=uK*(1.0-smoothstep(0.7,1.0,e))*smoothstep(6.0+vS*14.0,22.0+vS*50.0,length(cameraPosition-w)); vec4 mvPosition=viewMatrix*vec4(w,1.0); gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`,
    fragmentShader: `#include <common>\n#include <fog_pars_fragment>\nuniform sampler2D map; uniform vec3 uA,uB; varying vec2 vUv; varying float vA; varying float vS; void main(){ float a=texture2D(map,vUv).a*vA*mix(0.9,0.42,vS), add=0.0; if(a<0.01) discard; vec3 col=mix(uA,uB,vS*0.8); ${OUT} }` },
    { map: { value: atlas }, uO: { value: new THREE.Vector3() }, uC: { value: new THREE.Vector3() }, uW: { value: new THREE.Vector3(1, 0, 0) }, uT: { value: 0 }, uK: { value: 1 }, uA: { value: C('#fff') }, uB: { value: C('#fff') } }));
  grit.frustumCulled = false; grit.visible = false; grit.renderOrder = 7; grit.matrixAutoUpdate = false; root.add(grit); let gritK = 0;

  // ---- yardımcılar ----
  const biome = (x, z) => (world ? world.biomeAt(x, z) : 'cayir');
  const lod = (x, z) => { const d = hypot(cam.x - x, cam.z - z); return (d < 260 ? 1 : d < 480 ? 0.55 : d < 800 ? 0.25 : 0) * mul; };
  const beasts = new Map();
  function beast(id, p) { // güncel yaratık kaydı (yoksa null)
    let b = beasts.get(id); if (!b) beasts.set(id, b = { id, x: 0, y: 0, z: 0, deckY: 20, radius: 14, color: C('#fff'), h: 0, v: 0, boost: false, ok: false, acc: 0, hv: 0 });
    const g = getB(id); if (!(b.ok = !!g)) return null; b.x = g.x; b.y = g.y; b.z = g.z; b.deckY = g.deckY || 20; b.radius = g.radius || 14; if (g.color && b.hex !== g.color) { b.hex = g.color; b.color.set(g.color); }
    p ??= last?.players.find(q => q.id === id); if (p) { b.h = p.h; b.v = p.v; b.boost = p.boosting; } return b;
  }
  const tileAt = (b, i, v) => { const t = tilePos(i), s = sin(b.h), c = cos(b.h); return v.set(b.x + t.x * c + t.z * s, b.y + b.deckY + t.y, b.z - t.x * s + t.z * c); };
  const townAt = (i, v) => { const t = world?.towns[i]; return t ? v.set(t.x, H(t.x, t.z) + 16, t.z) : null; };

  function dust(x, y, z, n, c, spread, up, size, life = 1) { for (let i = 0; i < n; i++) { const a = random() * TAU, s = rr(0.4, 1) * spread, k = rr(0.88, 1.08); TC.copy(c).multiplyScalar(k); puffs.emit(x + sin(a) * size * 0.5, y + rr(0, size * 0.4), z + cos(a) * size * 0.5, sin(a) * s, rr(0.3, 1) * up, cos(a) * s, life * rr(0.7, 1.25), size * rr(0.6, 1.2), TC, -1, 2.4); } }
  function dustRing(x, z, n, c, r, speed, size, life = 1.1) { for (let i = 0; i < n; i++) { const a = (i + random() * 0.6) / n * TAU, px = x + sin(a) * r, pz = z + cos(a) * r, s = speed * rr(0.8, 1.2); TC.copy(c).multiplyScalar(rr(0.9, 1.08)); puffs.emit(px, H(px, pz) + size * 0.25, pz, sin(a) * s, rr(1, 5), cos(a) * s, life * rr(0.8, 1.2), size * rr(0.7, 1.2), TC, 0, 2.6); } }
  function debris(x, y, z, n, c, spread, up, size) { for (let i = 0; i < n; i++) { const a = random() * TAU, s = rr(0.3, 1) * spread; TC.copy(c).multiplyScalar(rr(0.75, 1.15)); const o = rocks.emit(x, y, z, sin(a) * s, rr(0.5, 1) * up, cos(a) * s, rr(1, 1.9), size * rr(0.5, 1.3), TC, 52, 0.2, 1); rocks.d[o + 16] = rr(-9, 9); rocks.d[o + 20] = 0.35; rocks.d[o + 18] = rr(0.6, 1); } }
  function confetti(x, y, z, n, spread, up, size = 1.5) { for (let i = 0; i < n; i++) { const a = random() * TAU, s = sqrt(random()) * spread, o = rocks.emit(x, y, z, sin(a) * s, rr(0.55, 1) * up, cos(a) * s, rr(1.7, 2.9), size * rr(0.8, 1.35), TC.copy(pick(PARTY)).multiplyScalar(1.7), 20, 1.5, 1), d = rocks.d; d[o + 16] = rr(5, 14) * (random() < 0.5 ? -1 : 1); d[o + 17] = 1; d[o + 18] = 0.62; d[o + 19] = 0.1; } }
  function sparks(x, y, z, n, c, speed, size, life = 0.8, shape = SH.spark, grav = 0) { for (let i = 0; i < n; i++) { const a = random() * TAU, u = rr(-0.3, 1), q = sqrt(1 - u * u), s = speed * rr(0.5, 1), o = glow.emit(x, y, z, sin(a) * q * s, u * s, cos(a) * q * s, life * rr(0.7, 1.2), size * rr(0.6, 1.1), size * 0.2, c, 1, shape); glow.d[o + 22] = 1.8; glow.d[o + 21] = grav; glow.d[o + 11] = rr(0, 6); glow.d[o + 12] = rr(-3, 3); glow.d[o + 23] = shape === SH.spark ? 1 : 0; } }
  function cartoonStars(x, y, z, n, speed, size) { for (let i = 0; i < n; i++) { const a = (i + random() * 0.5) / n * TAU, s = speed * rr(0.7, 1.1), o = glow.emit(x, y, z, sin(a) * s, rr(0.3, 1.1) * speed * 0.7, cos(a) * s, rr(0.7, 1.15), size, size * 0.5, i % 3 ? COL.bal : COL.krem, 1, SH.star, 0), d = glow.d; d[o + 21] = 30; d[o + 22] = 1.2; d[o + 11] = rr(0, 6); d[o + 12] = rr(-7, 7); } }
  function burst(x, y, z, c, n, speed) { // havai fişek patlaması
    const o = glow.emit(x, y, z, 0, 0, 0, 0.45, speed * 0.5, speed * 1.5, c, 0.7); glow.d[o + 20] = 0.5;
    for (let i = 0; i < n; i++) { const u = 1 - 2 * (i + 0.5) / n, a = i * 2.39996, q = sqrt(1 - u * u), s = speed * rr(0.9, 1.05), k = glow.emit(x, y, z, sin(a) * q * s, u * s, cos(a) * q * s, rr(1.1, 1.8), 2.3, 0.9, i % 5 ? c : COL.krem, 1, SH.streak, 0.35), d = glow.d; d[k + 10] = 3.2; d[k + 18] = 2; d[k + 21] = 13; d[k + 22] = 1.7; d[k + 20] = 0.5; }
    for (let i = 0; i < n * 0.5; i++) { const a = random() * TAU, u = rr(-1, 1), q = sqrt(1 - u * u), s = speed * rr(0.4, 0.9), k = glow.emit(x, y, z, sin(a) * q * s, u * s, cos(a) * q * s, rr(1.2, 2.1), 2.6, 0.8, COL.yildiz, 1, SH.spark); glow.d[k + 6] = -0.25; glow.d[k + 21] = 9; glow.d[k + 22] = 1.8; glow.d[k + 23] = 1; }
  }
  // gecikmeli işler: [süre, tür, x, y, z, renk]
  const jobs = Array.from({ length: 40 }, () => ({ on: false }));
  function job(t, kind, x, y, z, c, a = 1) { const j = jobs.find(q => !q.on); if (!j) return; j.on = true; j.t = t; j.kind = kind; j.x = x; j.y = y; j.z = z; j.c = c; j.a = a; }
  function rocket(x, y, z, c, delay, hgt = 55) { job(delay, 'rocket', x + rr(-5, 5), y, z + rr(-5, 5), c, hgt); }
  function runJobs(dt) { for (const j of jobs) { if (!j.on || (j.t -= dt) > 0) continue; j.on = false;
    if (j.kind === 'rocket') { const T0 = 0.75, vx = rr(-8, 8), vz = rr(-8, 8), k = glow.emit(j.x, j.y, j.z, vx, j.a / T0, vz, T0, 2.4, 1.6, COL.seftali, 1, SH.streak); glow.d[k + 10] = 6; glow.d[k + 18] = 2; for (let i = 1; i < 6; i++) { const q = i / 6 * T0, p = glow.emit(j.x + vx * q, j.y + j.a / T0 * q, j.z + vz * q, 0, -3, 0, 0.6, 2, 0.6, COL.bal, 0.8, SH.spark); glow.d[p + 6] = -q; } job(T0 - 0.03, 'burst', j.x + vx * T0, j.y + j.a, j.z + vz * T0, j.c); }
    else if (j.kind === 'burst') burst(j.x, j.y, j.z, j.c, floor(48 * max(0.4, lod(j.x, j.z))), 50);
    else if (j.kind === 'pop') { dust(j.x, j.y, j.z, 6, DUST[biome(j.x, j.z)], 16, 12, 9); sparks(j.x, j.y, j.z, 6, COL.yildiz, 30, 5); confetti(j.x, j.y, j.z, 4, 20, 26, 1.8); }
  } }

  // ---- uçuşlar: nokta/yaratıktan nokta/yaratığa giden mal, para, sandık ----
  const flights = Array.from({ length: 150 }, () => ({ on: false, c: C('#fff') }));
  let fly0 = 0;
  function fly(kind, from, x0, y0, z0, to, x1, y1, z1, c, size, delay, dur, arc) { // from/to: yaratık id'si ya da null (dünya noktası); id varsa xyz sapmadır
    let f = null; for (let i = 0; i < flights.length; i++) { const q = flights[(fly0 + i) % flights.length]; if (!q.on) { f = q; fly0 = (fly0 + i + 1) % flights.length; break; } } if (!f) return;
    f.on = true; f.kind = kind; f.from = from; f.x0 = x0; f.y0 = y0; f.z0 = z0; f.to = to; f.x1 = x1; f.y1 = y1; f.z1 = z1; f.c.copy(c); f.s = size; f.t = -delay; f.dur = dur; f.arc = arc; f.rot = random() * 6;
  }
  const endPt = (id, x, y, z, v) => { if (id === null) return v.set(x, y, z); const b = beasts.get(id); if (!b) return null; return v.set(b.x + x, b.y + b.deckY + y, b.z + z); };
  function updateFlights(dt) {
    for (const f of flights) { if (!f.on) continue; f.t += dt; if (f.t < 0) continue; const k = f.t / f.dur;
      const A = endPt(f.from, f.x0, f.y0, f.z0, V1), B = endPt(f.to, f.x1, f.y1, f.z1, V2);
      if (!A || !B) { f.on = false; continue; }
      if (k >= 1) { f.on = false; if (f.kind === 1) sparks(B.x, B.y, B.z, 1, COL.yildiz, 6, 4, 0.4); else if (f.kind !== 4) { glow.emit(B.x, B.y, B.z, 0, 3, 0, 0.35, 3, 8, f.c, 0.5); } continue; }
      const e = k * k * (3 - 2 * k) * 0.6 + k * 0.4, x = lerp(A.x, B.x, e), z = lerp(A.z, B.z, e), y = lerp(A.y, B.y, e) + f.arc * 4 * k * (1 - k), s = f.s * min(1, k * 8) * (k > 0.88 ? 0.35 + (1 - k) / 0.12 * 0.65 : 1), a = f.rot + f.t * 7;
      if (f.kind === 1) coins.put(x, y, z, s, s, s, 0, 1, 0, a * 1.6, 1, 1, 1);
      else if (f.kind === 2) { chests.put(x, y, z, s, s, s, 0, 1, 0, a, 1, 1, 1); glow.now(x, y + 2, z, 14, f.c, 0.5); }
      else if (f.kind === 3) sacks.put(x, y, z, s, s, s, 0, 1, 0, a, 1, 1, 1);
      else if (f.kind === 5) { crystals.put(x, y, z, s * 0.42, s * 0.42, s * 0.42, 0.6, 0.8, 0, a, 1, 1, 1); glow.now(x, y, z, s * 3, COL.yildiz, 0.6); }
      else goods.put(x, y, z, s, s, s, 0.38, 0.88, 0.28, a, f.c.r, f.c.g, f.c.b); }
  }

  // ---- sandıklar ----
  const loots = new Map(); let stamp = 0;
  const bestGood = g => { let b = 'odun', m = -1; for (const k in g) if (g[k] > 0 && GOODS[k] && GOODS[k].price > m) { m = GOODS[k].price; b = k; } return b; };
  function updateLoot(dt, state) {
    stamp++;
    for (const l of state.loot || []) {
      let r = loots.get(l.id);
      if (!r) { r = { id: l.id, x: l.x, z: l.z, y: H(l.x, l.z), age: 0, good: bestGood(l.goods), sack: l.id % 3 === 0, fx: 0, fy: 0, fz: 0, arc: false, rot: random() * 6, st: 0, ttl: l.ttl, from: l.from };
        const b = l.from && beasts.get(l.from); if (b?.ok && l.ttl > RULES.lootTTL - 3) { r.arc = true; r.fx = b.x; r.fy = b.y + b.deckY; r.fz = b.z; } else if (l.ttl > RULES.lootTTL - 3) { r.arc = true; r.fx = l.x; r.fy = r.y + 2; r.fz = l.z; } else r.age = 1; loots.set(l.id, r); }
      r.st = stamp; r.ttl = l.ttl; r.age += dt; if ((r.chk = (r.chk || 0) - dt) <= 0) { r.chk = 0.4; r.good = bestGood(l.goods); }
      const D = hypot(cam.x - r.x, cam.z - r.z); if (D > 900) continue; const c = GOODC[r.good];
      let x = r.x, z = r.z, y = r.y, s = 1, rot = r.rot + time * 0.9, sq = 1;
      if (r.arc && r.age < 0.75) { const k = r.age / 0.75; x = lerp(r.fx, r.x, k); z = lerp(r.fz, r.z, k); y = lerp(r.fy, r.y, k * k) + 34 * 4 * k * (1 - k) * 0.6; s = 0.5 + 0.5 * k; rot += (1 - k) * 9; }
      else { if (r.arc && !r.land) { r.land = true; if (lod(x, z) > 0) dust(x, y, z, 3, DUST[biome(x, z)], 12, 5, 4); } const q = abs(sin(time * 2.6 + r.rot)); y += q * 2.2 + 0.3; sq = 0.86 + 0.2 * min(1, q * 3); }
      if (r.ttl < 8) s *= 0.82 + 0.18 * sin(time * (18 - r.ttl)); if (r.ttl < 0.6) s *= max(0, r.ttl / 0.6);
      s *= 1.15; (r.sack ? sacks : chests).put(x, y, z, s / sqrt(sq), s * sq, s / sqrt(sq), 0, 1, 0, rot, 1, 1, 1);
      if (!r.sack) { for (let i = 0; i < 3; i++) { const a = rot + i * 2.1, q = i ? 1.7 : 0.4; goods.put(x + sin(a) * q * s, y + (4.2 + (i % 2) * 0.5) * s * sq, z + cos(a) * q * s, 2 * s, 2 * s, 2 * s, 0, 1, 0, a * 1.3 + i, c.r, c.g, c.b); } }
      else goods.put(x, y + 6.6 * s * sq, z, 2.3 * s, 2.3 * s, 2.3 * s, 0.3, 0.95, 0, rot + 1, c.r, c.g, c.b);
      const pul = 0.75 + 0.25 * sin(time * 4 + r.rot); glow.now(x, y + 4, z, 20 * s, c, 0.42 * pul);
      if (r.age > 0.75) glow.beam(x, r.y, z, 4.5, 46, c, 0.5 * pul * (r.ttl < 8 ? 0.5 : 1), 0.4);
      if (random() < dt * 1.6 * mul && D < 300) { const o = glow.emit(x + rr(-4, 4), y + rr(3, 7), z + rr(-4, 4), 0, 5, 0, 0.8, 3.4, 1, i2(c), 1, SH.spark); glow.d[o + 23] = 1; }
    }
    for (const [id, r] of loots) if (r.st !== stamp) { loots.delete(id); if (r.ttl < 0.5) { if (lod(r.x, r.z) > 0) dust(r.x, r.y + 2, r.z, 4, DUST[biome(r.x, r.z)], 6, 6, 4); continue; }
      let bb = null, bd = 1e9; for (const b of beasts.values()) if (b.ok) { const d = hypot(b.x - r.x, b.z - r.z) - b.radius; if (d < bd) { bd = d; bb = b; } }
      if (bb && bd < 45) fly(r.sack ? 3 : 2, null, r.x, r.y + 1, r.z, bb.id, 0, 3, 0, GOODC[r.good], 1.1, 0, 0.6, 16); }
  }
  const i2 = c => TC2.copy(c).lerp(COL.beyaz, 0.5);

  // ---- göktaşları ----
  const mets = new Map();
  function impact(r) {
    if (r.landed) return; r.landed = true; const { x, z } = r, y = r.y, q = lod(x, z), bio = biome(x, z);
    const o = craters.find(c => c.id < 0 && c.k <= 0) || craters.find(c => c.id < 0) || craters[0]; o.id = r.id; o.k = 0.02; digCrater(o, x, z); r.crater = o;
    if (q <= 0) return; const N = n => Math.ceil(n * q);
    rings.emit(x, z, 8, 130, 26, 1.3, COL.krem, 0.95); rings.emit(x, z, 4, 85, 16, 1.2, COL.alev, 0.9, 0.12); rings.emit(x, z, 2, 50, 10, 1.1, COL.gul, 0.8, 0.28);
    let k = glow.emit(x, y + 14, z, 0, 0, 0, 0.6, 60, 210, COL.krem, 1); glow.d[k + 20] = 0.7; k = glow.emit(x, y + 10, z, 0, 0, 0, 1.4, 90, 140, COL.alev, 0.65); glow.d[k + 20] = 0.5;
    for (let i = 0; i < N(26); i++) { // toz sütunu: gövde yükselir, tepesi mantarlaşır
      const u = i / N(26), a = random() * TAU, s = 5 + 13 * u * u; TC.copy(DUST[bio]).lerp(u > 0.55 ? COL.seftali : COL.is, 0.3 * random()); const p = puffs.emit(x + sin(a) * 4, y + 2, z + cos(a) * 4, sin(a) * s, 24 + 62 * u, cos(a) * s, rr(1.7, 2.9), 11 + 13 * u, TC, 3, 1.15); puffs.d[p + 6] = -0.03 * random(); }
    dustRing(x, z, N(30), DUST[bio], 14, 78, 13, 1.7); debris(x, y + 3, z, N(34), SOIL[bio], 46, 62, 3.6); sparks(x, y + 6, z, N(26), COL.yildiz, 80, 6, 1.4, SH.spark, 40);
    pow('BOM!', x, y + 34, z, 1.15);
  }
  function updateMeteors(dt, state) {
    stamp++; const meP = state.players?.find(p => p.id === me) || null;
    for (const m of state.meteors || []) {
      const left = m.land - simT; if (left > 0 && !meteorVisible(state, meP, m)) continue;
      let r = mets.get(m.id); if (!r) { const a = (m.id * 2.399) % TAU; mets.set(m.id, r = { id: m.id, x: m.x, z: m.z, y: H(m.x, m.z), dx: sin(a) * 0.72, dz: cos(a) * 0.72, dy: 0.69, amt: 0, age: 0, landed: false, acc: 0, late: left < -1.5 }); if (r.late) { r.landed = true; const o = craters.find(c => c.id < 0) || craters[0]; o.id = r.id; digCrater(o, r.x, r.z); r.crater = o; } }
      r.st = stamp; r.age += dt; const { x, z, y } = r;
      if (left > 0) {
        const W = RULES.meteorWarn, near = clamp(1 - left / W, 0, 1), fade = min(1, r.age * 1.5), pul = 0.5 + 0.5 * sin(time * lerp(3, 13, near * near)); TC.copy(COL.bal).lerp(COL.kiremit, near);
        const R = lerp(9, 32, smooth(0, 0.85, near)); rings.put(x, z, R, R * 0.8, TC, fade * (0.3 + 0.2 * pul + 0.2 * near), 0, 0, null, 0.08); rings.put(x, z, R + 3, 5, TC, fade, 10, time * 0.5); // dolgu + dönen kesikli çember
        const q = (time * lerp(0.5, 1.6, near)) % 1; rings.put(x, z, lerp(R * 2.1, R, q), 4, TC, fade * q * 0.7); glow.beam(x, y, z, 9, 170, TC, fade * (0.2 + 0.12 * pul), 0.8);
        // kuyruklu yıldız
        const D = min(1250, 26 + left * 92), hx = x + r.dx * D, hy = y + 2 + r.dy * D, hz = z + r.dz * D, s = 6.5 + min(D, 1250) * 0.006, fl = 1 + 0.08 * sin(time * 31) + 0.05 * sin(time * 47), L = 190 + D * 0.1;
        comets.put(hx, hy, hz, s, s, s, 0.6, 0.64, 0.48, time * 5, 1, 0.93, 0.75);
        const tail = (w, l, c, a, add) => glow.put(hx + r.dx * (l / 2 - w * 0.42), hy + r.dy * (l / 2 - w * 0.42), hz + r.dz * (l / 2 - w * 0.42), w, l, 0, 2, c.r, c.g, c.b, a * fade, SH.flame, add, 1, r.dx, r.dy, r.dz);
        tail(s * 6.5, L * 1.35 * fl, COL.gul, 0.55, 0.5); tail(s * 4.6, L * fl, COL.alev, 0.9, 0.7); tail(s * 2.9, L * 0.62 * fl, COL.yildiz, 1, 0.8); glow.now(hx, hy, hz, s * 11, COL.alev, 0.55 * fade, 0, 1, 1); glow.now(hx, hy, hz, s * 5, COL.krem, 0.8 * fade, 0, 1, 1);
        if (D < 700) { r.acc += dt * 26 * mul; while (r.acc > 1) { r.acc--; const o = glow.emit(hx + rr(-4, 4), hy + rr(-4, 4), hz + rr(-4, 4), r.dx * 40 + rr(-9, 9), r.dy * 40 + rr(-9, 9), r.dz * 40 + rr(-9, 9), rr(0.7, 1.4), 6, 1.5, random() < 0.5 ? COL.yildiz : COL.alev, 1, SH.spark); glow.d[o + 23] = 1; glow.d[o + 20] = 0.8; } }
      } else {
        impact(r); r.amt += (clamp(m.amount / RULES.meteorAmount, 0, 1) - r.amt) * min(1, dt * 4); drawCrystals(r, dt);
      }
    }
    for (const [id, r] of mets) if (r.st !== stamp) { r.amt -= dt * 0.7; if (r.landed && r.amt > 0) { drawCrystals(r, dt); continue; } mets.delete(id); if (r.crater && r.crater.id === id) r.crater.id = -1; }
    poseCraters(dt);
  }
  function drawCrystals(r, dt) {
    const { x, y, z } = r, k = r.amt, pul = 0.82 + 0.18 * sin(time * 2.4 + r.id);
    for (let i = 0; i < 11; i++) { const g = clamp(k * 11 * 1.05 - i * 0.92 + 0.35, 0, 1); if (g <= 0) continue; const a = i * 2.4 + r.id, d = i ? 3 + sqrt(i) * 2.5 : 0, s = (i ? 2.1 + 1.5 * abs(sin(i * 5.1)) : 4.8) * g * (0.75 + 0.25 * k), px = x + sin(a) * d, pz = z + cos(a) * d, tl = i ? 0.28 + 0.045 * d : 0.08, b = 0.92 + 0.22 * sin(time * 3 + i * 1.7); crystals.put(px, H(px, pz) + 0.6, pz, s, s * 1.15, s, cos(a), 0, -sin(a), tl, b, b, b * 0.95); }
    glow.now(x, y + 7, z, 46 * (0.4 + 0.6 * k), COL.yildiz, 0.5 * pul); glow.beam(x, y, z, 15, 320, COL.bal, (0.3 + 0.4 * k) * pul);
    rings.put(x, z, 26 + sin(time * 2) * 1.5, 7, COL.yildiz, 0.35 * k * pul);
    if (random() < dt * 7 * k * mul && lod(x, z) > 0.3) { const o = glow.emit(x + rr(-11, 11), y + rr(1, 10), z + rr(-11, 11), 0, rr(5, 14), 0, rr(0.9, 1.7), rr(3, 6), 1, random() < 0.6 ? COL.yildiz : COL.krem, 1, SH.spark); glow.d[o + 23] = 1; }
  }

  // ---- kum solucanı ----
  // Baş yolu yay uzunluğuyla kaydedilir; gövde aynı izden geçer. Dalga dünyaya sabittir: delikler yerinde durur, solucan içinden akar.
  const WN = 18, WSTEP = 5.1, PS = 1.5, PN = 160, LAM = 92, trail = new Float32Array(PN * 3), wp = Array.from({ length: WN + 2 }, () => new THREE.Vector3());
  const W = { mode: 'none', x: 0, z: 0, h: 0, s: 0, s0: 0, sd: 1e9, rec: 0, id: -1, hurt: 0, raise: 0, open: 0, t: 0, ax: 0, az: 0, popped: 0, next: 0, stars: 0, sp: 31 };
  const mnd = Array.from({ length: 40 }, () => ({ on: false, c: C('#fff') }));
  function mound(x, z, r, h, hold) { const m = mnd.find(q => !q.on) || mnd.reduce((a, b) => (b.t > a.t ? b : a)); m.on = true; m.x = x; m.z = z; m.r = r; m.h = h; m.t = 0; m.hold = hold; m.rot = random() * 6; m.c.copy(SOIL[biome(x, z)]).lerp(DUST[biome(x, z)], random() * 0.25); }
  function updateMounds(dt) { for (const m of mnd) { if (!m.on) continue; m.t += dt; const out = m.t - m.hold, k = m.t < 0.35 ? 1.15 * sin(m.t / 0.35 * PI / 2) : 1 + 0.15 * max(0, 1 - (m.t - 0.35) * 5); if (out > 3) { m.on = false; continue; } const s = out > 0 ? 1 - out / 3 : 1; mounds.put(m.x, H(m.x, m.z) - (1 - s) * m.h * 0.6, m.z, m.r * (0.7 + 0.3 * s), m.h * k * s + 0.01, m.r * (0.7 + 0.3 * s), 0, 1, 0, m.rot, m.c.r, m.c.g, m.c.b); } }
  const wave = s => { const a = (s - W.s0) / LAM * TAU, v = sin(a); let y = v > 0 ? v * 19 : v * 17; if (s < W.s0) y = -20 * smooth(0, 14, W.s0 - s); if (s > W.sd) y = min(y, y - (s - W.sd) * (W.mode === 'bite' ? 1.8 : 0.9)); return y; };
  function trailAt(s, v) { const f = max(0, s) / PS, i = floor(f), k = f - i, a = (i % PN) * 3, b = ((i + 1) % PN) * 3; return v.set(lerp(trail[a], trail[b], k), lerp(trail[a + 1], trail[b + 1], k), lerp(trail[a + 2], trail[b + 2], k)); }
  function record() { while (W.rec * PS <= W.s + PS) { const o = (W.rec % PN) * 3, d = W.rec * PS - W.s, x = W.x + sin(W.h) * d, z = W.z + cos(W.h) * d; trail[o] = x; trail[o + 1] = H(x, z); trail[o + 2] = z; W.rec++; } }
  function wormStart(w) { W.mode = 'live'; W.id = w.id; W.x = w.x; W.z = w.z; W.h = w.h; W.s = 120; W.s0 = 126; W.sd = 1e9; W.rec = 0; W.t = 0; W.raise = W.open = W.hurt = 0; W.popped = 0; W.next = floor(126 / 7); W.stars = 0; W.sp = RULES.wormSpeed; record(); }
  function updateWorm(dt, state) {
    const w = state.worm;
    if (w && (W.mode === 'none' || W.id !== w.id)) wormStart(w);
    if (W.mode === 'none') return;
    W.t += dt; let sp = 0;
    if (W.mode === 'live') {
      if (!w) { wormEnd('gone', W.x, W.z); }
      else { W.hurt = w.hurt; sp = simDt > 0 ? RULES.wormSpeed * (w.hurt > 0 ? 0.2 : 1) : 0; W.h = wrap(W.h + wrap(w.h - W.h) * min(1, dt * 7)); W.x += sin(W.h) * sp * dt; W.z += cos(W.h) * sp * dt; const ex = w.x - W.x, ez = w.z - W.z;
        if (hypot(ex, ez) > 40) { wormStart(w); } else { const k = min(1, dt * 3.5); W.x += ex * k; W.z += ez * k; } W.s += sp * dt; }
    } else if (W.mode === 'bite') { // atıl, kapan, dal
      const k = W.t; sp = k < 0.55 ? 0 : 52; if (k > 0.55 && W.sd > 1e8) W.sd = W.s + 4; W.x += sin(W.h) * sp * dt; W.z += cos(W.h) * sp * dt; W.s += sp * dt; if (k > 3.2) { W.mode = 'none'; return; }
    } else if (W.mode === 'gone') { sp = 46; W.x += sin(W.h) * sp * dt; W.z += cos(W.h) * sp * dt; W.s += sp * dt; if (W.t > 3) { W.mode = 'none'; return; } }
    else if (W.mode === 'dead') { const n = floor((W.t - 0.75) / 0.075); while (W.popped < n && W.popped <= WN) { const i = WN - W.popped++, p = wp[max(0, i)]; if (p.y > H(p.x, p.z) - 6) { job(0, 'pop', p.x, p.y, p.z); } if (i <= 0) { burst(p.x, p.y, p.z, COL.yildiz, 40, 44); pow('PAT!', p.x, p.y + 14, p.z, 1.1); confetti(p.x, p.y, p.z, 24 * mul, 40, 50, 2.2); } } if (W.popped > WN) { W.mode = 'none'; return; } }
    record();
    // en yakın yaratığa göre ağız açıklığı ve dikilme
    let nd = 1e9; for (const b of beasts.values()) if (b.ok) nd = min(nd, hypot(b.x - W.x, b.z - W.z) - b.radius);
    const live = W.mode === 'live', dizzy = live && W.hurt > 0, att = live && !dizzy ? smooth(60, 26, nd) : 0; let wantR = dizzy ? 1 : att * 0.75, wantO = dizzy ? 0.45 + 0.2 * sin(time * 5) : 0.25 + 0.2 * sin(time * 4) + att * 0.75;
    if (W.mode === 'bite') { wantR = W.t < 0.6 ? 1 : 0; wantO = W.t < 0.24 ? 1.15 : 0; } if (W.mode === 'dead') { wantR = 1; wantO = 1.2; } if (W.mode === 'gone') { wantR = 0; wantO = 0; }
    W.raise += (wantR - W.raise) * min(1, dt * (W.mode === 'bite' ? 9 : 3.2)); W.open += (wantO - W.open) * min(1, dt * (W.mode === 'bite' ? 24 : 8));
    const R = W.raise, sway = (dizzy ? 5 : 1.5) * R, snap = W.mode === 'bite' ? smooth(0.12, 0.3, W.t) * (1 - smooth(0.5, 0.8, W.t)) : 0;
    for (let i = 0; i <= WN + 1; i++) { const u = i * WSTEP, k = clamp(1 - u / 52, 0, 1), rs = R * smooth(0, 0.35, k), s = W.s - u + 0.42 * R * min(u, 45), p = trailAt(s, wp[i]); // dikilirken izin üstünde toplanır
      const base = wave(s), up = -9 + 40 * k ** 0.9 - snap * 17 * k * k; p.y += lerp(base, max(base * 0.3, up), rs); const wob = sin(time * (dizzy ? 4.5 : 2.6) - u * 0.07) * sway * k; p.x += cos(W.h) * wob; p.z -= sin(W.h) * wob; if (k > 0) { const lean = (snap * 13 - R * 3 * (1 - snap)) * k * k + (dizzy ? cos(time * 4.5) * 3.5 * k : 0); p.x += sin(W.h) * lean; p.z += cos(W.h) * lean; }
      if (W.mode === 'dead') { p.x += sin(time * 40 + i) * 0.8; p.y += cos(time * 37 + i * 2) * 0.8; } }
    const drawTo = W.mode === 'dead' ? WN - W.popped : WN;
    for (let i = 0; i <= drawTo; i++) {
      const p = wp[i], a = i ? wp[i - 1] : p, b = wp[i + 1], g = H(p.x, p.z), tp = i < 9 ? 1 - 0.06 * max(0, 2 - i) : 1 - ((i - 9) / (WN - 8)) ** 1.5 * 0.86; if (p.y + 11 * tp < g) continue;
      V1.set(a.x - b.x, a.y - b.y, a.z - b.z).normalize(); let hx = V1.x, hz = V1.z; const hl = hypot(hx, hz); if (hl < 0.15) { hx = sin(W.h); hz = cos(W.h); } else { hx /= hl; hz /= hl; }
      V2.set(hz, 0, -hx); V3.crossVectors(V1, V2).normalize(); V2.crossVectors(V3, V1); // sağ, yukarı, ileri
      if (i === 0) { if (R > 0.05) { const f = R * (0.55 + snap * 0.9); V4.set(V1.x + hx * f * 1.5, V1.y - f * 0.8, V1.z + hz * f * 1.5).normalize(); V1.copy(V4); V3.crossVectors(V1, V2).normalize(); }
        const sq = 1 + 0.03 * sin(time * 8), roll = dizzy ? sin(time * 4.5) * 0.25 : sin(time * 2) * 0.05; M1.makeBasis(V2, V3, V1).setPosition(p.x, p.y, p.z); M2.makeRotationZ(roll).scale(V4.set(sq, sq, 1)); M1.multiply(M2); wormHead.putMatrix(M1, COL.beyaz);
        for (let j = 0; j < 4; j++) { M2.makeRotationZ(j * PI / 2 + PI / 4); M3.makeTranslation(0, 8.5, 7.8); M2.multiply(M3); M3.makeRotationX(lerp(0.92, -0.5, clamp(W.open, -0.1, 1.2))); M2.multiply(M3); M2.premultiply(M1); wormJaw.putMatrix(M2, COL.beyaz); }
      } else { const q = tp * (1 + 0.05 * sin(time * 9 - i * 1.1)); M1.makeBasis(V2, V3, V1).setPosition(p.x, p.y, p.z); M2.makeScale(q, q, a.distanceTo(b) * 0.5 / 5.6); M1.multiply(M2); wormBody.putMatrix(M1, COL.beyaz, i % 2 ? 1 : 0.9); }
    }
    // toprak: baş yerin altındayken sırt sırt kabarır, girip çıktığı yer patlar
    const idx = floor(W.s / 7); if (idx > W.next && (live || W.mode === 'gone' || W.mode === 'bite')) { W.next = idx; const y = wave(W.s), y0 = wave(W.s - 7), p = trailAt(W.s, V1), q = lod(p.x, p.z), bio = biome(p.x, p.z);
      if (R < 0.5 || W.mode !== 'live') { if ((y > 0) !== (y0 > 0) || (W.sd < 1e8 && y < 0 && y0 > -4)) { const f = abs(y) / (abs(y) + abs(y0) || 1), c = trailAt(W.s - f * 7, V1); mound(c.x, c.z, 13, 6.5, 3.6); if (q > 0) { dustRing(c.x, c.z, Math.ceil(12 * q), DUST[bio], 9, 20, 8.5, 1.3); debris(c.x, c.y + 3, c.z, Math.ceil(14 * q), SOIL[bio], 22, 34, 2.8); } }
        else if (y < -2 && y > -40 && W.mode !== 'bite') { mound(p.x + rr(-1.5, 1.5), p.z + rr(-1.5, 1.5), rr(7, 8.5), rr(3, 4.4), 2.2); if (q > 0) dust(p.x, p.y + 1, p.z, Math.ceil(2 * q), DUST[bio], 9, 6, 5); } } }
    // gövdenin toprağa değdiği yerlerde sürekli toz
    if (lod(W.x, W.z) > 0) { const n = min(WN, floor(random() * (WN + 1))), p = wp[n], g = H(p.x, p.z); if (abs(p.y - g) < 7 && random() < dt * 40 * mul && sp > 1) { TC.copy(DUST[biome(p.x, p.z)]); puffs.emit(p.x + rr(-9, 9), g + 1, p.z + rr(-9, 9), rr(-6, 6), rr(3, 9), rr(-6, 6), rr(0.7, 1.2), rr(3, 6), TC, 0, 2); } }
    if (dizzy || (W.mode === 'dead' && W.t < 0.7)) { const p = wp[0]; for (let i = 0; i < 5; i++) { const a = time * 4.2 + i * TAU / 5; glow.put(p.x + sin(a) * 13 + sin(W.h) * 5, p.y + 21 + sin(a * 2) * 1.2, p.z + cos(a) * 13 + cos(W.h) * 5, 7, 7, a, 0, COL.bal.r, COL.bal.g, COL.bal.b, 1, SH.star, 0, 0, 0, 1, 0); } }
  }
  function wormEnd(mode, x, z) { if (W.mode === 'none') return; W.mode = mode; W.t = 0; W.ax = x; W.az = z; W.sd = mode === 'gone' ? W.s : 1e9; if (mode === 'dead') W.popped = 0; }

  // ---- fırtına güncelle ----
  function updateStorms(dt, state) {
    let inside = null, best = 0; const L = state.storms || [];
    for (let i = 0; i < 2; i++) { const o = storms[i], st = L[i]; if (!st) { o.id = -1; o.m.visible = false; continue; }
      const cc = STORMC[biome(st.x, st.z)]; if (o.id !== st.id) { o.id = st.id; o.x = st.x; o.z = st.z; o.r = st.r; o.y = H(st.x, st.z); o.a.copy(cc[0]); o.b.copy(cc[1]); }
      const k = min(1, dt * 6), kc = min(1, dt * 0.5); o.x += (st.x - o.x) * k; o.z += (st.z - o.z) * k; o.r += (st.r - o.r) * k; o.y += (H(o.x, o.z) - o.y) * kc; o.a.lerp(cc[0], kc); o.b.lerp(cc[1], kc);
      const f = clamp(o.r / RULES.stormR, 0, 1), m = o.m, u = m.material.uniforms; m.visible = o.r > 6; m.position.set(o.x, o.y - 26, o.z); m.scale.set(o.r, (SH2 + 26) * sqrt(f), o.r); u.uT.value = time; u.uK.value = smooth(0.03, 0.3, f); u.uA.value.copy(o.a); u.uB.value.copy(o.b);
      const dc = hypot(cam.x - o.x, cam.z - o.z); if (dc < 1100) { const n = quality ? 34 : 16; // eteğinde yuvarlanan toz bulutları
        for (let j = 0; j < n; j++) { const a = j / n * TAU + time * (0.2 + 0.05 * (j % 3)), rr2 = o.r * (1 + 0.08 * sin(j * 5.1 + time * 0.7)), x = o.x + sin(a) * rr2, z = o.z + cos(a) * rr2, dn = hypot(cam.x - x, cam.z - z), s = (48 + 26 * abs(sin(j * 3.7))) * (0.35 + 0.65 * f) * (1 + 0.08 * sin(time * 2 + j)); TC.copy(o.b).lerp(o.a, 0.35 + 0.65 * abs(sin(j * 1.9))); glow.put(x, H(x, z) + s * 0.24, z, s * 1.5, s, sin(j + time * 0.8) * 0.3, 0, TC.r, TC.g, TC.b, 0.75 * u.uK.value * smooth(30, 90, dn), SH.smoke, 0, 0.3, 0, 1, 0); } }
      const q = smooth(o.r + 25, o.r - 25, dc); if (q > best) { best = q; inside = o; } }
    gritK += (best - gritK) * min(1, dt * 3); if (!(grit.visible = gritK > 0.02)) return; const u = grit.material.uniforms; gg.instanceCount = floor(GN * max(0.35, mul));
    if (inside) { const dx = cam.x - inside.x, dz = cam.z - inside.z, l = hypot(dx, dz) || 1; V1.set(dz / l * 0.95 - dx / l * 0.2, 0.05, -dx / l * 0.95 - dz / l * 0.2).normalize(); u.uW.value.lerp(V1, min(1, dt * 2)).normalize(); u.uA.value.copy(inside.a); u.uB.value.copy(inside.b); }
    u.uO.value.addScaledVector(u.uW.value, dt * 62); u.uC.value.copy(cam).addScaledVector(camDir, 70); u.uT.value = time; u.uK.value = gritK;
  }

  // ---- zıpkın ----
  const harps = Array.from({ length: 6 }, () => ({ on: false }));
  function updateHarps(dt) {
    for (const h of harps) { if (!h.on) continue; h.t += dt; const a = beasts.get(h.a), b = beasts.get(h.b); if (!a?.ok || !b?.ok || h.t > 1.15) { h.on = false; continue; }
      V1.set(b.x - a.x, 0, b.z - a.z); const L = V1.length() || 1; V1.multiplyScalar(1 / L); const ax = a.x + V1.x * a.radius * 0.6, ay = a.y + a.deckY + 6, az = a.z + V1.z * a.radius * 0.6, bx = b.x - V1.x * b.radius * 0.55, by = b.y + b.deckY + 4, bz = b.z - V1.z * b.radius * 0.55;
      const k = h.t < 0.24 ? h.t / 0.24 : h.t < 0.4 ? 1 : 1 - smooth(0.4, 1.12, h.t), pull = h.t > 0.4, tx = lerp(ax, bx, k), tz = lerp(az, bz, k), ty = lerp(ay, by, k) + (pull ? sin(k * PI) * 13 : sin(k * PI) * 5);
      if (!h.hit && h.t >= 0.24) { h.hit = true; sparks(bx, by, bz, 5, COL.krem, 24, 5, 0.5); cartoonStars(bx, by, bz, 3, 14, 4.5); dust(bx, by, bz, 2, COL.krem, 8, 8, 4); }
      const N = 15, ten = h.t < 0.24 ? 0.35 : h.t < 0.4 ? 0.05 : 0.5; let px = ax, py = ay, pz = az;
      for (let i = 1; i <= N; i++) { const u = i / N, wv = sin(u * PI) * ten, x = lerp(ax, tx, u) + V1.z * sin(u * 14 - time * 30) * wv * 1.8, z = lerp(az, tz, u) - V1.x * sin(u * 14 - time * 30) * wv * 1.8, y = lerp(ay, ty, u) - wv * L * k * 0.12;
        V2.set(x - px, y - py, z - pz); const l = V2.length() || 0.01; V2.multiplyScalar(1 / l); V3.set(V2.z, 0, -V2.x).normalize(); V4.crossVectors(V2, V3); M1.makeBasis(V3, V4, V2).setPosition((x + px) / 2, (y + py) / 2, (z + pz) / 2); M2.makeScale(1.5, 1.5, l * 1.08); M1.multiply(M2); rope.putMatrix(M1, i % 2 ? COL.krem : COL.ahsap); px = x; py = y; pz = z; }
      V2.set(bx - ax, by - ay, bz - az).normalize(); V3.set(V2.z, 0, -V2.x).normalize(); V4.crossVectors(V2, V3); M1.makeBasis(V3, V4, V2).setPosition(tx, ty, tz); M2.makeScale(1.7, 1.7, 1.7); M1.multiply(M2); hooks.putMatrix(M1, COL.beyaz);
      if (pull) { const c = GOODC[h.good] || COL.bal; goods.put(tx, ty - 1, tz, 5, 5, 5, 0, 1, 0, time * 4, c.r, c.g, c.b); glow.now(tx, ty, tz, 15, c, 0.55); if (random() < dt * 30 * mul) glow.emit(tx, ty, tz, rr(-3, 3), 2, rr(-3, 3), 0.6, 3, 0.8, c, 1, SH.spark); }
    }
  }

  // ---- işaret ----
  const mk = { on: false, x: 0, z: 0, t: 0, k: 0 };
  function updateMarker(dt) { mk.k = clamp(mk.k + (mk.on ? dt * 6 : -dt * 6), 0, 1); if (mk.k <= 0) return; mk.t += dt; const y = H(mk.x, mk.z), D = clamp(hypot(cam.x - mk.x, cam.y - y, cam.z - mk.z) / 150, 0.75, 3), b = abs(sin(mk.t * 4)), s = 1.3 * D * mk.k * (1 + 0.5 * max(0, 1 - mk.t * 4));
    const sq = 1 - 0.18 * max(0, 1 - b * 4); arrow.put(mk.x, y + 2 + b * 6 * D, mk.z, s / sqrt(sq), s * sq, s / sqrt(sq), 0, 1, 0, mk.t * 1.8, 1, 1, 1); rings.put(mk.x, mk.z, (7 + sin(mk.t * 4) * 0.6) * D, 2.6 * D, COL.bal, 0.95 * mk.k, 6, mk.t); const q = (mk.t * 0.9) % 1; rings.put(mk.x, mk.z, (4 + 11 * q) * D, 2 * D, COL.krem, 0.7 * (1 - q) * mk.k); }

  // ---- koşu izi ----
  function updateRun(dt) {
    for (const b of beasts.values()) { if (!b.ok || abs(b.v) < 6) continue; const q = lod(b.x, b.z); if (q <= 0) continue; const s = sin(b.h), c = cos(b.h), R = b.radius;
      if (b.boost && b.v > 14) { b.acc += dt * 20 * q; const dc = DUST[biome(b.x, b.z)];
        while (b.acc > 1) { b.acc--; const sd = rr(-0.75, 0.75) * R, bk = -R * rr(0.7, 1.1), x = b.x + s * bk + c * sd, z = b.z + c * bk - s * sd; TC.copy(dc).multiplyScalar(rr(0.9, 1.08)); puffs.emit(x, H(x, z) + 1.5, z, -s * 9 + rr(-6, 6), rr(3, 9), -c * 9 + rr(-6, 6), rr(0.8, 1.5), R * rr(0.28, 0.5), TC, -1, 1.6);
          if (random() < 0.6) { const sg = random() < 0.5 ? -1 : 1, l = sg * R * rr(1, 1.45), f = R * rr(-0.2, 1), o = glow.emit(b.x + s * f + c * l, b.y + rr(3, b.deckY * 1.15), b.z + c * f - s * l, -s * 34, 0, -c * 34, 0.42, 1.25, 0.6, COL.krem, 0.9, SH.streak, 0.3); glow.d[o + 10] = R * 1.1; glow.d[o + 18] = 2; } } } }
  }

  // ---- dışa açık ----
  function footstep(x, z, size = 4, bio) {
    bio = DUST[bio] ? bio : biome(x, z); let h = 0, run = false, bd = 1e9; for (const b of beasts.values()) if (b.ok) { const d = hypot(b.x - x, b.z - z); if (d < bd) { bd = d; h = b.h; run = b.boost; } }
    const q = lod(x, z); if (q < 0.2) return; TC2.copy(SOIL[bio]).multiplyScalar(0.55); decal(x, z, size * 2.1, h, TC2, run ? 9 : 13);
    const n = Math.ceil((run ? 5 : 2) * q), y = H(x, z); for (let i = 0; i < n; i++) { const a = random() * TAU, s = rr(4, 8) * (run ? 1.6 : 1); TC.copy(DUST[bio]).multiplyScalar(rr(0.9, 1.06)); puffs.emit(x + sin(a) * size * 0.5, y + 0.6, z + cos(a) * size * 0.5, sin(a) * s, rr(1, 4) * (run ? 1.7 : 1), cos(a) * s, rr(0.5, 0.95), size * rr(0.4, 0.75) * (run ? 1.25 : 1), TC, 0, 2.6); }
  }

  const pay = (b, v, gold, n, col) => { // mal gider, altın gelir
    for (let i = 0; i < n; i++) fly(0, b.id, rr(-0.5, 0.5) * b.radius, 3, rr(-0.5, 0.5) * b.radius, null, v.x + rr(-9, 9), v.y + rr(-6, 4), v.z + rr(-9, 9), col || GOODC[pick(GOOD_IDS)], rr(3.4, 4.6), i * 0.06, rr(0.75, 0.95), rr(18, 34));
    const m = Math.ceil(clamp(4 + sqrt(max(0, gold)) * 0.55, 5, 30) * max(0.5, mul)); for (let i = 0; i < m; i++) fly(1, null, v.x + rr(-9, 9), v.y + rr(-4, 6), v.z + rr(-9, 9), b.id, rr(-0.4, 0.4) * b.radius, 3, rr(-0.4, 0.4) * b.radius, COL.yildiz, rr(3.4, 4.8), 0.5 + i * 0.045, rr(0.7, 1), rr(22, 42)); };

  function event(ev, gb) {
    if (gb) getB = gb; const b = ev.p != null ? beast(ev.p) : null, mine = ev.p === me; if (ev.to != null && ev.e !== 'worm') beast(ev.to);
    const q = b ? lod(b.x, b.z) : ev.x != null ? lod(ev.x, ev.z) : 0, N = n => Math.ceil(n * q);
    switch (ev.e) {
      case 'honk': { if (!b || q <= 0) break; const s = sin(b.h), c = cos(b.h), x = b.x + s * b.radius * 1.35, z = b.z + c * b.radius * 1.35, y = b.y + b.deckY * 0.62;
        for (let i = 0; i < 5; i++) { const o = hoops.emit(x, y, z, s * 58, 3, c * 58, 0.85, b.radius * (1.5 + i * 0.12), i % 2 ? COL.krem : b.color, 0, 0.5, 2), d = hoops.d; d[o + 6] = -i * 0.11; d[o + 15] = b.h; d[o + 21] = -1; d[o + 19] = 1.5; }
        for (let i = 0; i < N(5); i++) { const o = glow.emit(x, y, z, s * rr(20, 38) + rr(-14, 14), rr(9, 20), c * rr(20, 38) + rr(-14, 14), rr(1, 1.5), 7, 6, pick(PARTY), 1, SH.note, 0); glow.d[o + 6] = -i * 0.09; glow.d[o + 11] = rr(-0.3, 0.3); glow.d[o + 12] = rr(-1.4, 1.4); glow.d[o + 22] = 0.8; } break; }
      case 'build': { if (!b || q <= 0) break; const v = tileAt(b, ev.tile, V4); dust(v.x, v.y + 1, v.z, N(9), COL.krem, 17, 8, 5); rings.emit(v.x, v.z, 2, 13, 4, 0.7, COL.bal, 0.95, 0, v.y + 1.5); confetti(v.x, v.y + 4, v.z, N(16), 15, 26, 1.3); sparks(v.x, v.y + 5, v.z, N(8), COL.yildiz, 20, 4.5); break; }
      case 'upgrade': { if (!b || q <= 0) break; const v = tileAt(b, ev.tile, V4), x = v.x, y = v.y, z = v.z; for (let i = 0; i < 3; i++) rings.emit(x, z, 9, 5.5, 2.6, 0.75, i % 2 ? COL.krem : COL.bal, 1, i * 0.13, y + 2 + i * 4.5); let o = glow.emit(x, y + 14, z, 0, 0, 0, 0.9, 14, 10, COL.yildiz, 0.85, SH.beam); glow.d[o + 10] = 2.6; glow.d[o + 18] = 0;
        for (let i = 0; i < N(14); i++) { const a = random() * TAU; o = glow.emit(x + sin(a) * 5, y + rr(0, 4), z + cos(a) * 5, 0, rr(12, 26), 0, rr(0.7, 1.2), 4.5, 1.2, i % 2 ? COL.yildiz : COL.krem, 1, SH.spark); glow.d[o + 23] = 1; } confetti(x, y + 7, z, N(24), 20, 34, 1.4); if (ev.level >= 3) rocket(x, y + 6, z, b.color, 0.1, 34); break; }
      case 'demolish': { if (!b || q <= 0) break; const v = tileAt(b, ev.tile, V4); dust(v.x, v.y + 2, v.z, N(12), COL.krem, 14, 8, 5.5); debris(v.x, v.y + 3, v.z, N(8), COL.ahsap, 16, 20, 1.6); break; }
      case 'swap': { if (!b || q <= 0) break; for (const t of [ev.a, ev.b]) { const v = tileAt(b, t, V4); dust(v.x, v.y + 1, v.z, N(6), COL.krem, 12, 5, 4); sparks(v.x, v.y + 4, v.z, N(3), COL.krem, 14, 4); } break; }
      case 'sell': { const v = townAt(ev.town, V4); if (!b || q <= 0) break; if (!v) V4.set(b.x + 60, b.y + 16, b.z); pay(b, V4, ev.gold, Math.ceil(clamp(ev.n, 2, 16) * max(0.5, q))); break; }
      case 'contract': { const v = townAt(ev.town, V4); if (!b || q <= 0) break; if (!v) V4.set(b.x + 60, b.y + 16, b.z); const x = V4.x, y = V4.y, z = V4.z; pay(b, V4, ev.gold, N(12), GOODC[ev.good]); for (let i = 0; i < 4; i++) rocket(x + rr(-20, 20), y, z + rr(-20, 20), pick(SKY), 0.5 + i * 0.32, rr(45, 70)); confetti(b.x, b.y + b.deckY + 10, b.z, N(40), 26, 44, 1.9); rings.emit(b.x, b.z, b.radius, b.radius * 2.6, 9, 1, COL.bal, 0.9); break; }
      case 'grow': { if (!b || q <= 0) break; const top = b.y + b.deckY; for (let i = 0; i < 3; i++) rings.emit(b.x, b.z, b.radius * 0.8, b.radius * (2.4 + i * 0.7), 9, 1.2, i % 2 ? COL.krem : b.color, 0.95, i * 0.22); for (let i = 0; i < 3; i++) rings.emit(b.x, b.z, b.radius * 1.5, b.radius * 1.15, 4, 1, COL.bal, 0.9, 0.1 + i * 0.16, b.y + 5 + i * b.deckY * 0.55);
        const o = glow.emit(b.x, top + 26, b.z, 0, 0, 0, 1.4, b.radius * 3, b.radius * 2.2, COL.yildiz, 0.7, SH.beam); glow.d[o + 10] = 2.4; dustRing(b.x, b.z, N(18), DUST[biome(b.x, b.z)], b.radius, 34, 9); confetti(b.x, top + 8, b.z, N(70), 34, 56, 2); sparks(b.x, top + 6, b.z, N(20), COL.yildiz, 46, 6, 1.2); for (let i = 0; i < 4; i++) rocket(b.x + rr(-18, 18), top, b.z + rr(-18, 18), i % 2 ? pick(SKY) : b.color, 0.25 + i * 0.28, rr(42, 62)); break; }
      case 'perk': { if (!b || q <= 0) break; const top = b.y + b.deckY; for (let i = 0; i < N(26); i++) { const a = i * 0.7, r = b.radius * 0.95, o = glow.emit(b.x + sin(a) * r, b.y + 4 + i * 0.4, b.z + cos(a) * r, cos(a) * 14, b.deckY * 0.9 + 12, -sin(a) * 14, 1.3, 6, 1.5, i % 3 ? COL.bal : COL.krem, 1, i % 4 ? SH.spark : SH.star, i % 4 ? 1 : 0); glow.d[o + 6] = -i * 0.025; } rings.emit(b.x, b.z, b.radius * 1.3, b.radius * 0.4, 6, 0.9, COL.bal, 0.9, 0.2, top + 8); break; }
      case 'harvest': { if (!b || q < 0.2 || b.hv > time) break; b.hv = time + (mine ? 0.1 : 0.22); const star = ev.good === 'yildiz', p = last?.players.find(k => k.id === ev.p), mt = star && p ? mets.get(p.meteor) : null, c = GOODC[ev.good] || COL.bal, n = min(3, Math.ceil(ev.n * q));
        for (let i = 0; i < n; i++) { let x, z; if (mt) { x = mt.x + rr(-8, 8); z = mt.z + rr(-8, 8); } else { const a = random() * TAU, r = b.radius + rr(6, 20); x = b.x + sin(a) * r; z = b.z + cos(a) * r; } const y = H(x, z); fly(star ? 5 : 0, null, x, y + 1, z, ev.p, rr(-0.4, 0.4) * b.radius, 2, rr(-0.4, 0.4) * b.radius, c, star ? 5 : rr(2.6, 3.4), i * 0.07, rr(0.55, 0.75), rr(9, 16)); if (i === 0) { TC.copy(DUST[biome(x, z)]); puffs.emit(x, y + 0.8, z, 0, 5, 0, 0.6, 4, TC, 0, 2); glow.emit(x, y + 2, z, 0, 9, 0, 0.5, 5, 2, c, 0.9, SH.spark); } } break; }
      case 'craft': { if (!mine || !b) break; const t = tilePos(ev.tile), s = sin(b.h), c = cos(b.h), ox = t.x * c + t.z * s, oz = -t.x * s + t.z * c, col = GOODC[ev.good] || COL.bal; fly(4, ev.p, ox, t.y + 6, oz, ev.p, ox, t.y + 17, oz, col, 2.6, 0, 1, 0); const v = V4.set(b.x + ox, b.y + b.deckY + t.y + 7, b.z + oz); sparks(v.x, v.y, v.z, 3, col, 10, 3.6, 0.7); break; }
      case 'ram': { const x = ev.x, z = ev.z, y = H(x, z), a = b, t = beasts.get(ev.to), dy = max(a?.deckY || 20, t?.deckY || 20), qq = lod(x, z), M = n => Math.ceil(n * qq); if (qq <= 0) break; const big = clamp(0.85 + (ev.n || 0) / 60, 0.85, 1.5);
        pow('GÜM!', x, y + dy + 16, z, big); glow.emit(x, y + dy * 0.6, z, 0, 0, 0, 0.3, 26, 72, COL.krem, 1); cartoonStars(x, y + dy * 0.7, z, M(12), 36, 8.5); dustRing(x, z, M(24), DUST[biome(x, z)], 10, 58, 11, 1.4); dust(x, y + 4, z, M(8), DUST[biome(x, z)], 18, 18, 10); debris(x, y + 4, z, M(14), SOIL[biome(x, z)], 32, 40, 2.6); rings.emit(x, z, 8, 80, 15, 0.9, COL.krem, 0.95); rings.emit(x, z, 4, 52, 9, 0.85, COL.bal, 0.8, 0.1);
        if (t?.ok) { const v = last?.players.find(k => k.id === ev.to), gs = v ? Object.keys(v.cargo || {}) : null, n = M(min(20, ev.n || 0)); for (let i = 0; i < n; i++) { const w = random() * TAU, sp = rr(14, 42), k = goods.emit(t.x, t.y + t.deckY + 3, t.z, sin(w) * sp, rr(28, 52), cos(w) * sp, rr(1.3, 2), rr(2.8, 3.8), GOODC[gs?.length ? pick(gs) : pick(GOOD_IDS)], 78, 0.2, 1); goods.d[k + 16] = rr(-10, 10); goods.d[k + 20] = 0.45; } } break; }
      case 'loot': { if (!b || q <= 0) break; const y = H(ev.x, ev.z); let c = COL.bal, bd = 400; for (const r of loots.values()) { const d = (r.x - ev.x) ** 2 + (r.z - ev.z) ** 2; if (d < bd) { bd = d; c = GOODC[r.good]; } } for (let i = 0; i < min(8, Math.ceil((ev.n || 1) * q)); i++) fly(0, null, ev.x + rr(-3, 3), y + 3, ev.z + rr(-3, 3), ev.p, rr(-0.4, 0.4) * b.radius, 2, rr(-0.4, 0.4) * b.radius, c, 3.2, i * 0.05, 0.6, 15); sparks(ev.x, y + 5, ev.z, N(10), c, 28, 5.5); rings.emit(ev.x, ev.z, 3, 18, 5, 0.6, c, 0.9); break; }
      case 'zipkin': { if (!b || q <= 0 || !beasts.get(ev.to)?.ok) break; const h = harps.find(k => !k.on) || harps[0]; h.on = true; h.t = 0; h.hit = false; h.a = ev.p; h.b = ev.to; h.good = ev.good; break; }
      case 'meteor': { const r = mets.get(ev.id); if (r) impact(r); break; }
      case 'worm': W.id = -1; break;
      case 'wormhit': { const x = ev.x, z = ev.z, y = H(x, z); if (q <= 0) break; pow('KÜT!', x, y + 34, z, 1.1); cartoonStars(x, y + 16, z, N(14), 36, 8); dustRing(x, z, N(16), DUST[biome(x, z)], 9, 44, 9); rings.emit(x, z, 6, 60, 12, 0.9, COL.krem, 0.9); break; }
      case 'wormdead': wormEnd('dead', ev.x, ev.z); if (q > 0) { pow('KÜT!', ev.x, H(ev.x, ev.z) + 38, ev.z, 1.2); cartoonStars(ev.x, H(ev.x, ev.z) + 16, ev.z, N(16), 40, 9); rings.emit(ev.x, ev.z, 6, 95, 16, 1.1, COL.yildiz, 0.95); } break;
      case 'wormbite': { wormEnd('bite', ev.x, ev.z); if (b) { W.h = Math.atan2(b.x - W.x, b.z - W.z); } if (q <= 0) break; pow('HAP!', ev.x, H(ev.x, ev.z) + 56, ev.z, 1.15); dustRing(ev.x, ev.z, N(18), DUST[biome(ev.x, ev.z)], 12, 40, 9); if (b) for (let i = 0; i < N(min(14, ev.n || 0)); i++) { const w = random() * TAU, sp = rr(14, 36), k = goods.emit(b.x, b.y + b.deckY + 3, b.z, sin(w) * sp, rr(26, 44), cos(w) * sp, rr(1.2, 1.9), 3.2, GOODC[pick(GOOD_IDS)], 78, 0.2, 1); goods.d[k + 16] = rr(-10, 10); goods.d[k + 20] = 0.45; } break; }
      case 'wormgone': wormEnd('gone', ev.x, ev.z); break;
      case 'over': { const m = beasts.get(me) || [...beasts.values()].find(k => k.ok); if (!m) break; for (let i = 0; i < 12; i++) rocket(m.x + rr(-70, 70), m.y + m.deckY * 0.5, m.z + rr(-70, 70), pick(SKY), i * 0.35, rr(50, 85)); confetti(m.x, m.y + m.deckY + 12, m.z, floor(80 * mul), 38, 60, 2.2); break; }
    }
  }

  function update(dt, state, camera, gb, meId) {
    dt = min(dt, 0.1); time += dt; me = meId; if (gb) getB = gb; camera.getWorldPosition(cam); camera.getWorldDirection(camDir);
    if (state && state !== last) { if (!last || last.seed !== state.seed) world = createWorld(state.seed); last = state; }
    if (state) { const old = simT; simT = min(simT + dt, state.t + 0.12); if (abs(simT - state.t) > 0.4) simT = state.t; simDt = max(0, simT - old); } // durum 10-20 Hz gelir, arası akıcı
    for (const s of solids) s.begin(); for (const s of immed) s.begin(); glow.begin(); rings.begin();
    for (const b of beasts.values()) b.ok = false; if (state) for (const p of state.players) beast(p.id, p);
    runJobs(dt); updateRun(dt); for (const s of solids) s.sim(dt, H); glow.sim(dt); rings.sim(dt);
    if (state) { updateMeteors(dt, state); updateLoot(dt, state); updateWorm(dt, state); updateStorms(dt, state); }
    updateMounds(dt); updateHarps(dt); updateFlights(dt); updateMarker(dt); updateCards(dt);
    decals.visible = time < dUntil; decals.material.uniforms.uT.value = time;
    for (const s of solids) s.end(); for (const s of immed) s.end(); glow.end(); rings.end();
  }

  return {
    update, event, footstep, float,
    marker(x, z) { if (!mk.on || hypot(mk.x - x, mk.z - z) > 1) mk.t = 0; mk.x = x; mk.z = z; mk.on = true; }, clearMarker() { mk.on = false; },
    setQuality(v) { quality = v; mul = [0.4, 0.75, 1][v] ?? 1; },
    stats: () => ({ calls: root.children.filter(c => c.visible).length, puffs: puffs.n, rocks: rocks.n, glow: glow.k, goods: goods.k }),
    dispose() { scene.remove(root); root.traverse(o => { if (o.isInstancedMesh) o.dispose(); o.geometry?.dispose(); o.material?.dispose(); }); atlas.dispose(); noiseT.dispose(); words.tex.dispose(); comic.tex.dispose(); },
  };
}
