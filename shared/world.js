// Tohumdan üretilen dünya. Saf JS: sunucu, simülasyon ve çizim aynı sonucu alır.
import { WORLD_R, BIOMES, GOODS } from './config.js';

export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hash(ix, iz, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, seed), b = hash(ix + 1, iz, seed), c = hash(ix, iz + 1, seed), d = hash(ix + 1, iz + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const TOWN_NAMES = {
  cayir: ['Yeşilpınar', 'Söğütlü'], col: ['Kumkent', 'Serapova'], orman: ['Şapkalı', 'Sporluk'],
  buzul: ['Ayazköy', 'Kristalya'], volkan: ['Külhisar', 'Örsbaşı'], merkez: ['Yedi Yol'],
};
const AMP = { cayir: 9, col: 13, orman: 10, buzul: 14, volkan: 24 };

export function createWorld(seed) {
  const R = rng(seed);
  const order = ['cayir', 'col', 'volkan', 'orman', 'buzul'];
  // Beş diyar pasta dilimi gibi dizilir; sıra tohuma göre karışır, sınırlar gürültüyle kıvrılır.
  for (let i = 4; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const rot = R() * Math.PI * 2, slice = Math.PI * 2 / 5;

  function weights(x, z) { // her diyarın ağırlığı (toplam 1); yumuşak geçiş
    const wob = (noise(x / 260, z / 260, seed + 7) - 0.5) * 1.1;
    const a = ((Math.atan2(x, z) - rot + wob) % (Math.PI * 2) + Math.PI * 4) % (Math.PI * 2) / slice;
    const r = Math.hypot(x, z);
    const i = Math.floor(a) % 5, f = a - Math.floor(a);
    const soft = Math.min(0.5, 45 / Math.max(r * slice, 1));
    const w = { cayir: 0, col: 0, orman: 0, buzul: 0, volkan: 0 };
    let near = 0, other = i;
    if (f < soft) { near = 0.5 * (1 - f / soft); other = (i + 4) % 5; }
    else if (f > 1 - soft) { near = 0.5 * (1 - (1 - f) / soft); other = (i + 1) % 5; }
    w[order[i]] += 1 - near; w[order[other]] += near;
    return w;
  }
  function biomeAt(x, z) { const w = weights(x, z); let b = 'cayir', m = -1; for (const k in w) if (w[k] > m) { m = w[k]; b = k; } return b; }

  // ---- kentler ----
  const towns = [{ id: 0, ad: 'Yedi Yol', biome: 'merkez', x: 0, z: 0 }];
  order.forEach((b, i) => {
    const a = rot + (i + 0.5) * slice, r = 520 + R() * 90;
    let x = Math.sin(a) * r, z = Math.cos(a) * r;
    towns.push({ id: i + 1, ad: TOWN_NAMES[b][Math.floor(R() * 2)], biome: b, x, z });
  });
  // Her kent kendi hammaddesini ucuza, uzak diyarların malını pahalıya alır.
  for (const t of towns) {
    t.mult = {};
    for (const g in GOODS) t.mult[g] = Math.round((0.85 + R() * 0.45) * 100) / 100;
    if (t.biome !== 'merkez') t.mult[BIOMES[t.biome].good] = 0.55;
    const likes = Object.keys(GOODS).filter(g => GOODS[g].tier >= 2).sort(() => R() - 0.5).slice(0, 2);
    likes.forEach(g => { t.mult[g] = 1.5; }); t.likes = likes;
  }

  // ---- hammadde bölgeleri ----
  const fields = [];
  const far = (x, z, d, list) => list.every(o => Math.hypot(o.x - x, o.z - z) > d);
  for (const b of order) {
    let n = 0, tries = 0;
    while (n < 6 && tries++ < 4000) {
      const a = R() * Math.PI * 2, r = 170 + Math.sqrt(R()) * 640;
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (weights(x, z)[b] < 0.9 || !far(x, z, 150, towns) || !far(x, z, 125 - tries / 50, fields)) continue;
      const rich = n === 5 || r > 660; // uçtaki yataklar zengindir
      fields.push({ id: fields.length, good: BIOMES[b].good, biome: b, x, z, max: rich ? 170 : 90, rich });
      n++;
    }
  }

  function height(x, z) {
    const w = weights(x, z);
    let amp = 0; for (const k in w) amp += w[k] * AMP[k];
    const n = noise(x / 170, z / 170, seed) * 0.65 + noise(x / 70, z / 70, seed + 3) * 0.28 + noise(x / 28, z / 28, seed + 5) * 0.07;
    let h = (n - 0.42) * amp * 2;
    if (w.col > 0) h += w.col * Math.sin(x / 26 + noise(x / 90, z / 90, seed + 9) * 6) * 1.6; // kumullar
    // kentlerin altı düzdür
    for (const t of towns) { const d = Math.hypot(x - t.x, z - t.z); if (d < 130) { const k = Math.min(1, Math.max(0, (d - 55) / 75)); h = h * k * k * (3 - 2 * k) + 2 * (1 - k * k * (3 - 2 * k)); } }
    // dünyanın kenarı bulutlara düşer
    const r = Math.hypot(x, z); if (r > WORLD_R + 15) h -= Math.pow((r - WORLD_R - 15) / 14, 2);
    return h;
  }

  const spawns = Array.from({ length: 8 }, (_, i) => { const a = rot + i * Math.PI / 4 + 0.2; return { x: Math.sin(a) * 200, z: Math.cos(a) * 200, h: a }; });
  return { seed, R: WORLD_R, order, rot, towns, fields, spawns, height, weights, biomeAt };
}
