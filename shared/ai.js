// Botların aklı. Dünyayı oyuncuyla aynı pencereden görür, yalnız command() ile oynar.
// Hafıza p.ai içinde düz JSON'dur; rastgelelik p.ai.rs'ten gelir, bu yüzden kayıt/devam aynı sonucu verir.
import {
  GOODS, GOOD_IDS, BUILDINGS, BUILDING_IDS, SPECIES, LEVELS, MAX_LEVEL, PERKS, RULES, UPG_POWER, MAX_BLEVEL,
  NEIGH, buildCost, TOWN_R, TOWN_SOLID, FIELD_R,
} from './config.js';
import { rng } from './world.js';
import { load, adjacency, meteorVisible, contractReward } from './sim.js';

export const BOT_KINDS = {
  tuccar: { ad: 'Tüccar', aggr: 0.15, contract: 1.3, meteor: 0.9, lines: { muzik: 2, fener: 2, dondurma: 1, iksir: 1 }, build: { pazar: 1.5, cay: 1.15, ambar: 1.15 }, perks: { tuccar: 5, ihaleci: 4, dipsiz: 3, vergi: 3, mimar: 2 } },
  eskiya: { ad: 'Eşkıya', aggr: 0.9, contract: 0.9, meteor: 1, lines: { iksir: 1, dondurma: 1, muzik: 2, fener: 2 }, build: { zipkin: 2.4, sur: 1.8, hamam: 1.3 }, perks: { demirkafa: 4, nefes: 2, uzunbacak: 3, dipsiz: 3, zirh: 1 } },
  usta: { ad: 'Usta', aggr: 0.05, contract: 1, meteor: 0.8, lines: { muzik: 2, fener: 2, mucevher: 1 }, build: { marangoz: 1.2, camocagi: 1.2, dokumhane: 1.25, fenerci: 1.3, muzikci: 1.3, kuyumcu: 1.1 }, perks: { vardiya: 6, dipsiz: 4, mimar: 4, kepce: 3, tuccar: 3 } },
  gezgin: { ad: 'Gezgin', aggr: 0.25, contract: 1.1, meteor: 1.25, lines: { mucevher: 3, dondurma: 1, fener: 1 }, build: { rasathane: 2.2, hamam: 1.4, vinc: 1.2, kuyumcu: 1.4 }, perks: { avci: 5, uzunbacak: 5, kepce: 4, nefes: 3, dipsiz: 3 } },
};
const KINDS = Object.keys(BOT_KINDS);
// lag: karar aralığı · err: ölçüp biçme hatası · idle: dalıp gitme olasılığı · boost: koşuya başlamak için nefes oranı
export const BOT_DIFF = [
  { lag: 3.4, replan: 9, err: 0.6, ierr: 0.6, idle: 0.12, boost: 1.1, aggr: 0.4, save: 0.4, swap: 0, work: 0.55, lam: 0.4, rho: 0.2, grow: 1, res: 1.2, keep: 70 },
  { lag: 1.3, replan: 5, err: 0.18, ierr: 0.2, idle: 0.02, boost: 0.55, aggr: 0.8, save: 0.9, swap: 15, work: 0.85, lam: 0.6, rho: 0.5, grow: 1, res: 1, keep: 50 },
  { lag: 0.6, replan: 4, err: 0.13, ierr: 0.03, idle: 0, boost: 0.2, aggr: 0.8, save: 1, swap: 5, work: 1, lam: 1, rho: 0.8, grow: 0.8, res: 0.6, keep: 18 },
];
const LINES = {
  muzik: ['marangoz', 'dokumhane', 'muzikci'], fener: ['camocagi', 'dokumhane', 'fenerci'], mucevher: ['camocagi', 'kuyumcu', 'rasathane'],
  dondurma: ['dondurmaci'], iksir: ['iksirhane'],
};

// ---- ön hesap: mallar ve tarifler sayı dizini ile ----
const NG = GOOD_IDS.length, GI = Object.fromEntries(GOOD_IDS.map((g, i) => [g, i]));
const PRICE = GOOD_IDS.map(g => GOODS[g].price), TIER = GOOD_IDS.map(g => GOODS[g].tier);
const KEEP1 = GOOD_IDS.map(g => 1 - RULES.pricePush * [1, 1.8, 3.6][GOODS[g].tier - 1]); // bir satıştan sonra kalan fiyat oranı
const LK = KEEP1.map(Math.log);
const STAR = GI.yildiz, GEM = GI.mucevher;
const REC = BUILDING_IDS.filter(b => BUILDINGS[b].recipe).map(b => {
  const r = BUILDINGS[b].recipe; return { type: b, in: Object.keys(r.in).map(g => GI[g]), q: Object.values(r.in), out: GI[r.out], tier: GOODS[r.out].tier };
}).sort((a, b) => a.tier - b.tier);
const RI = Object.fromEntries(REC.map((r, i) => [r.type, i]));
const PRODUCER = {}; REC.forEach(r => { PRODUCER[r.out] = r.type; });

// Geçici tamponlar (her çağrıda baştan doldurulur, durum taşımaz)
const C0 = new Float64Array(NG), C1 = new Float64Array(NG), C2 = new Float64Array(NG), C3 = new Float64Array(NG);
const RATE = new Float64Array(REC.length), NEED = new Float64Array(NG), HOLD = new Float64Array(NG), PE = new Float64Array(NG), FLOW = new Float64Array(NG);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hyp = (x, z) => Math.sqrt(x * x + z * z);
const dist = (a, b) => hyp(a.x - b.x, a.z - b.z);
const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return a < 0 ? a + Math.PI : a - Math.PI; };
const rnd = ai => { const v = rng(ai.rs)(); ai.rs = (ai.rs + 0x6D2B79F5) >>> 0; return v; };
const r2 = v => Math.round(v * 100) / 100;
function pick(ai, weights) { let sum = 0; for (const k in weights) sum += weights[k]; let r = rnd(ai) * sum; for (const k in weights) if ((r -= weights[k]) <= 0) return k; return Object.keys(weights)[0]; }

function newMind(state, p, i) {
  let h = 2166136261; for (const c of String(p.id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const ai = { rs: (h ^ Math.imul(state.seed + 13, 2654435761)) >>> 0, kind: 'gezgin', line: 'fener', next: 0, reflex: 0, plan: 0, city: 0, swap: 20, honk: 0, lam: 3.5, earned: p.stats.earned, lt: state.t,
    act: null, sold: -1, hits: {}, last: null, ramT: state.t + 60, sx: p.x, sz: p.z, st: state.t, stuck: 0, noise: 1 };
  if (p.bot) ai.kind = KINDS[(i + state.seed) % 4];
  ai.line = pick(ai, BOT_KINDS[ai.kind].lines);
  ai.next = state.t + 0.3 + rnd(ai) * 0.9; ai.reflex = state.t + rnd(ai) * 0.2; ai.plan = 0; ai.city = 0;
  return ai;
}
const diffOf = p => BOT_DIFF[p.bot ? clamp(p.diff | 0, 0, 2) : 1];

export function runBots(state, world, dt, command) {
  if (state.over) return;
  let busy = false; // ağır düşünme tik başına bir bota düşer, kare takılmasın
  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    if (!p.bot && !p.gone) continue;
    const ai = p.ai || (p.ai = newMind(state, p, i));
    if (state.t >= ai.reflex) { ai.reflex = state.t + 0.2; reflex(state, world, p, ai, command); }
    if (state.t >= ai.next && !busy) { busy = true; const D = diffOf(p); ai.next = state.t + D.lag * (0.8 + rnd(ai) * 0.4); decide(state, world, p, ai, D, command); }
  }
}

// ---------------------------------------------------------------- hareket
// Hedefe giderken kentlerin içinden geçme: yolun üstündeki kentin yanından dolan.
function goTo(state, world, p, command, x, z, boost) {
  const dx = x - p.x, dz = z - p.z, L = hyp(dx, dz) || 1, ux = dx / L, uz = dz / L;
  let tx = x, tz = z, near = 1e9;
  for (const t of world.towns) {
    const ox = t.x - p.x, oz = t.z - p.z, along = ox * ux + oz * uz, clear = TOWN_SOLID + p.d.radius * 0.8 + 10;
    if (along < 0 || along > L + 10 || along > near) continue;
    const side = ox * uz - oz * ux; // + ise kent yolun sağında kalır
    if (Math.abs(side) >= clear || hyp(x - t.x, z - t.z) < clear) continue;
    near = along; const s = side >= 0 ? -1 : 1, off = clear + 14;
    tx = t.x + uz * s * off; tz = t.z - ux * s * off;
    if (hyp(tx - p.x, tz - p.z) < 24) { tx += ux * 50; tz += uz * 50; }
  }
  const g = p.goal;
  if (g && hyp(g.x - tx, g.z - tz) < 5 && !!p.boost === !!boost) return;
  command(state, world, p.id, { t: 'goto', x: tx, z: tz, boost: !!boost });
}
const halt = (state, world, p, command) => { if (p.goal || p.thr || p.turn) command(state, world, p.id, { t: 'stop' }); };

// Koşarken yolundakine istemeden toslama (yoksa bütün botlar yoldaki insanı biçer).
function wouldRam(state, p) {
  const hx = Math.sin(p.h), hz = Math.cos(p.h);
  for (const q of state.players) {
    if (q === p || q.immune > 0 || q.town >= 0) continue;
    const dx = q.x - p.x, dz = q.z - p.z, r = hyp(dx, dz);
    if (r < p.d.radius + q.d.radius + 45 && dx * hx + dz * hz > r * 0.6) return true;
  }
  return false;
}
function threat(state, p) { // üstüme koşan var mı?
  if (p.immune > 0 || p.town >= 0) return null;
  for (const q of state.players) {
    if (q === p || !q.boosting || q.town >= 0) continue;
    const dx = p.x - q.x, dz = p.z - q.z, r = hyp(dx, dz);
    if (r < 95 + q.d.radius && (dx * Math.sin(q.h) + dz * Math.cos(q.h)) > r * 0.88) return q;
  }
  return null;
}

function reflex(state, world, p, ai, command) {
  const a = ai.act, D = diffOf(p); if (!a || p.stun > 0) return;
  if (a.k === 'ram') {
    const q = state.players.find(o => o.id === a.id), r = q && dist(p, q);
    if (!q || q.town >= 0 || q.immune > 0 || r > 210 || state.t - a.t0 > 11 || (r > 110 && p.stamina < 25)) {
      if (q && q.immune > RULES.ramImmune - 1.5) { ai.hits[q.id] = r2(state.t); ai.last = q.id; if (rnd(ai) < 0.7) command(state, world, p.id, { t: 'honk' }); }
      ai.act = null; ai.ramT = r2(state.t + 28 + rnd(ai) * 40); ai.plan = 0; ai.next = state.t; return;
    }
    const lead = clamp(r / 45, 0, 1.6), x = q.x + Math.sin(q.h) * q.v * lead, z = q.z + Math.cos(q.h) * q.v * lead;
    const off = Math.abs(wrap(Math.atan2(x - p.x, z - p.z) - p.h));
    // goto hedefe varınca yavaşlar; tosta hız gerektiği için hedefin arkasını nişanla
    const L = hyp(x - p.x, z - p.z) || 1; goTo(state, world, p, command, x + (x - p.x) / L * 45, z + (z - p.z) / L * 45, r < 95 + q.d.radius && off < 0.45);
    return;
  }
  if (a.k === 'worm') {
    const w = state.worm; if (!w || state.t - a.t0 > 40) { ai.act = null; ai.plan = 0; ai.next = state.t; return; }
    const r = dist(p, w) || 1, ux = (w.x - p.x) / r, uz = (w.z - p.z) / r, touch = p.d.radius + 12;
    const off = Math.abs(wrap(Math.atan2(ux, uz) - p.h));
    if (w.hurt > 0.5) goTo(state, world, p, command, p.x - ux * 60, p.z - uz * 60, false); // sersemken açıl, sonra yine yüklen
    else goTo(state, world, p, command, w.x + ux * 45, w.z + uz * 45, off < 0.9 && r < touch + 75);
    return;
  }
  if (a.k === 'free') { if (state.t > a.until) { ai.act = null; ai.plan = 0; ai.next = state.t; } return; }
  // tehlike: koşan rakipten yana kaç
  if (D.aggr > 0.5 && load(p) > 8) {
    const q = threat(state, p);
    if (q && p.stamina > 20) {
      if (ai.dodge !== q.id) { ai.dodge = q.id; ai.dodgeOk = rnd(ai) < D.work - 0.35; }
      if (ai.dodgeOk) {
        const dx = p.x - q.x, dz = p.z - q.z, r = hyp(dx, dz) || 1, s = Math.sin(p.h) * dz - Math.cos(p.h) * dx >= 0 ? 1 : -1;
        goTo(state, world, p, command, p.x + dx / r * 40 + dz / r * s * 70, p.z + dz / r * 40 - dx / r * s * 70, true); a.off = true; return;
      }
    } else if (!q) ai.dodge = null;
  }
  travel(state, world, p, ai, D, command);
}

function travel(state, world, p, ai, D, command) {
  const a = ai.act; if (!a) return;
  const there = a.k === 'field' ? p.field === a.id && dist(p, a) < FIELD_R - 8 : a.k === 'town' ? p.town === a.id : a.k === 'meteor' ? dist(p, a) < 6 || (p.meteor === a.id) : a.k === 'loot' ? false : dist(p, a) < 14;
  if (there) { halt(state, world, p, command); return; }
  const far = dist(p, a) > 45, eager = p.boosting ? 0.03 : a.rush ? 0.2 : D.boost;
  goTo(state, world, p, command, a.x, a.z, far && p.stamina > p.d.staminaMax * eager && !wouldRam(state, p));
}

// ---------------------------------------------------------------- değer biçme
const speedOf = (p, D) => p.d.speed * 0.92 * (D.boost < 0.3 ? 1.2 : D.boost < 0.8 ? 1.12 : 1);
const unit = (p, t, s, i, T = 0) => { const pr = s.pressure[t.id][GOOD_IDS[i]], pp = T ? 1 - (1 - pr) * Math.exp(-T * RULES.priceRecover) : pr; return PRICE[i] * t.mult[GOOD_IDS[i]] * pp * SALE[i]; };
const SALE = new Float64Array(NG);
let KEEPS = 50; const RES = new Float64Array(NG); // malı elde tutmanın birim değeri: bu fiyatın altına satılmaz
const cut = (u, i, n) => (u <= RES[i] ? 0 : Math.min(n, Math.ceil(Math.log(RES[i] / u) / LK[i])));
const bulk = (u, i, n) => (n <= 0 ? 0 : u * (1 - Math.pow(KEEP1[i], n)) / (1 - KEEP1[i]));

function fillRates(state, world, p, D) {
  KEEPS = D.keep; RATE.fill(0); NEED.fill(0); HOLD.fill(0);
  for (const i in p.d.rates) RATE[RI[p.tiles[i].type]] += p.d.rates[i];
  const star = p.perks.includes('avci') ? 0.2 : 0;
  for (let i = 0; i < NG; i++) SALE[i] = 1 + p.d.sale + (i === STAR || i === GEM ? star : 0);
  const full = load(p) / p.d.cap > 0.75 ? 0.8 : 1;
  for (let i = 0; i < NG; i++) { let b = 0; for (const t of world.towns) { const u = unit(p, t, state, i, 40); if (u > b) b = u; } RES[i] = Math.min(b * 0.62, PRICE[i] * SALE[i] * 0.72) * full * D.res; }
  for (let k = REC.length - 1; k >= 0; k--) { if (!RATE[k]) continue; const r = REC[k];
    // ortak malzemeli tarifte (Fener) öbür malzeme yoksa saklamak boşuna: ihtiyacı üretilebilene göre say
    let ok = true; for (const g of r.in) if (TIER[g] > 1 && !RATE[RI[PRODUCER[g]]] && !(p.cargo[GOOD_IDS[g]] > 0)) ok = false; if (!ok) continue;
    const out = Math.max(PRICE[r.out], HOLD[r.out]); let base = 0; r.in.forEach((g, j) => { base += PRICE[g] * r.q[j]; });
    r.in.forEach((g, j) => { NEED[g] += RATE[k] * r.q[j]; HOLD[g] = Math.max(HOLD[g], out * 0.8 * PRICE[g] / base); }); }
}
// Atölyeler T saniye çalışsaydı yük ne olurdu?
function convert(c, T) {
  for (let k = 0; k < REC.length; k++) { if (!RATE[k]) continue; const r = REC[k]; let n = RATE[k] * T;
    for (let j = 0; j < r.in.length; j++) n = Math.min(n, c[r.in[j]] / r.q[j]);
    if (n <= 0) continue; for (let j = 0; j < r.in.length; j++) c[r.in[j]] -= n * r.q[j]; c[r.out] += n; }
}
const total = c => { let n = 0; for (let i = 0; i < NG; i++) n += c[i]; return n; };
function gather(c, good, D, H, stock, cap) { // toplanan miktarı döndürür
  let left = stock;
  for (let h = 0; h < 2; h++) { const g = Math.max(0, Math.min(H * D / 2, left, cap - total(c))); c[good] += g; left -= g; convert(c, D / 2); }
  return stock - left;
}
// c yüküyle T sn sonra t kentine varmanın değeri
const U = new Float64Array(NG * 8); // kent × mal birim fiyatı (planın başında doldurulur)
function saleValue(s, p, t, c, T, ck, end) {
  let v = 0; const o = t.id * NG;
  for (let i = 0; i < NG; i++) { if (c[i] < 0.7) continue; const n = Math.floor(c[i] + 0.3), u = U[o + i]; let sell = n, hold = 0;
    if (!end && NEED[i] > 0 && HOLD[i] > u) { hold = Math.min(n, NEED[i] * KEEPS); sell = n - hold; }
    const q = end ? sell : cut(u, i, sell); // fiyat tabana inene dek sat, kalanı taşı
    v += bulk(u, i, q) + (sell - q) * RES[i] * 0.9 + hold * HOLD[i];
  }
  for (const k of s.contracts) { if (k.town !== t.id || k.until < s.t + T + 2) continue; const i = GI[k.good]; if (c[i] + 0.3 < k.qty) continue;
    const u = U[o + i], n = Math.floor(c[i] + 0.3); v += Math.max(0, (contractReward(p, k) - bulk(u, i, n) + bulk(u, i, n - k.qty)) * ck * (T < 40 ? 0.95 : 0.75)); }
  return v;
}
function cross(state, ax, az, bx, bz) { // yolun fırtınada kalan uzunluğu
  let extra = 0; const L = hyp(bx - ax, bz - az); if (L < 1) return 0;
  for (const st of state.storms) { const f = clamp(((st.x - ax) * (bx - ax) + (st.z - az) * (bz - az)) / (L * L), 0, 1), d = hyp(ax + (bx - ax) * f - st.x, az + (bz - az) * f - st.z), R = RULES.stormR * 0.9;
    if (d < R) extra += Math.min(L, 2 * Math.sqrt(R * R - d * d)) * (1 / RULES.stormSlow - 1); }
  return extra;
}

// ---------------------------------------------------------------- rota planı
// Olası turları (yatak → [yatak] → kent) tek tek değerlendirir, "kazanç − λ·süre" en büyük olanı seçer.
const DUR1 = [5, 12, 22, 36, 55, 80], DUR2 = [10, 26], DUR3 = [10, 26, 48], WAIT = [0, 12, 30];
const geo = new WeakMap(); // yatak → kent uzaklıkları (dünyadan türer, durum değildir)
function geography(world) {
  let g = geo.get(world); if (g) return g;
  g = world.fields.map(f => world.towns.map(t => ({ t, d: dist(f, t) })).sort((a, b) => a.d - b.d).slice(0, 3).map(o => o.t)); geo.set(world, g); return g;
}
let N = 0; const V = new Float64Array(900), TT = new Float64Array(900), ERR = new Float64Array(900), PL = Array(900).fill(null);
function plan(state, world, p, ai, D) {
  const K = BOT_KINDS[ai.kind], v = speedOf(p, D), H = p.d.harvest, cap = p.d.cap, rem = state.duration - state.t, cur = ai.act, G = geography(world), stormy = state.storms.length > 0;
  const works = Object.keys(p.d.rates).length > 0, end = rem < 75, lim = Math.max(8, rem - 3);
  fillRates(state, world, p, D); for (let i = 0; i < NG; i++) C0[i] = p.cargo[GOOD_IDS[i]] || 0;
  for (const t of world.towns) for (let i = 0; i < NG; i++) U[t.id * NG + i] = unit(p, t, state, i, 30);
  const go = (ax, az, bx, bz) => (hyp(bx - ax, bz - az) + (stormy ? cross(state, ax, az, bx, bz) : 0)) / v;
  // aday yataklar: her maldan en uygun iki tane + bulunduğun
  const F = [], seen = {};
  const dir = world.fields.map(f => ({ f, d: Math.max(0, hyp(f.x - p.x, f.z - p.z) - 30) + (state.fields[f.id] < 25 ? 90 : 0) - (NEED[GI[f.good]] ? 60 : 0) })).sort((a, b) => a.d - b.d);
  for (const { f, d } of dir) { const c = seen[f.good] || 0, here = p.field === f.id; if ((c >= (d < 350 ? 2 : 1) || F.length > 8) && !here) continue; seen[f.good] = c + 1;
    let n = 0; for (const q of state.players) if (q !== p && hyp(q.x - f.x, q.z - f.z) < 75) n++;
    const T = Math.max(0, go(p.x, p.z, f.x, f.z) - 28 / v);
    F.push({ k: 'field', id: f.id, x: f.x, z: f.z, g: GI[f.good], T, H, stock: Math.min(f.max, state.fields[f.id] + f.max / 130 * T) / (1 + n * 0.75), reg: f.max / 130 / (1 + n), towns: G[f.id] }); }
  for (const m of state.meteors) { if (!meteorVisible(state, p, m)) continue;
    const T = Math.max(0, go(p.x, p.z, m.x, m.z) - 30 / v, m.land - state.t); if (state.t + T > m.land + RULES.meteorTTL - 5) continue;
    let riv = 0; for (const q of state.players) if (q !== p && hyp(q.x - m.x, q.z - m.z) < Math.max(80, dist(p, m) + 40)) riv++;
    F.push({ k: 'meteor', id: m.id, x: m.x, z: m.z, g: STAR, T, H: H * 0.6 * (p.perks.includes('avci') ? 2 : 1), stock: m.amount / (1 + riv * 0.6) * (0.9 * K.meteor), reg: 0, land: m.land, towns: world.towns }); }
  const back = world.towns.map(t => { let b = 1e9; for (const f of world.fields) { const d = hyp(f.x - t.x, f.z - t.z) + (NEED[GI[f.good]] ? 0 : 60); if (d < b) b = d; } return b / v; });
  N = 0; const rho = end ? 0 : clamp((ai.roi || 0.008) * D.rho, 0, 0.006); // geç gelen para daha az eder: yatırıma dönüşemez
  const fin = (c, x, z, T, first, wait, towns) => { // sonunda hangi kente?
    for (const t of towns) {
      if (!first && !wait && t.id === p.town) continue; // zaten buradayım, satılacak satıldı
      const Tt = Math.max(0, go(x, z, t.x, t.z) - (TOWN_R - 5) / v), T2 = T + Tt; if (T2 > lim || N >= 900) continue;
      C3.set(c); convert(C3, Tt); V[N] = saleValue(state, p, t, C3, T2, K.contract, end) / (1 + rho * T2); TT[N] = T2 + (end ? 0 : back[t.id]) + 2;
      ERR[N] = first ? first.id + 1 : 90 + t.id; PL[N] = { first, town: t, wait, key: first ? first.k + first.id : 'town' + t.id }; N++;
    } };
  if (total(C0) >= 1) for (const w of WAIT) { if (w && !works) break; C1.set(C0); convert(C1, w); fin(C1, p.x, p.z, w, null, w, world.towns); }
  const far = world.towns.filter(t => state.contracts.some(k => k.town === t.id && (p.cargo[k.good] || RATE[RI[PRODUCER[GI[k.good]]]]))); // ihale veren kentler uzak da olsa bakılır
  for (const f of F) { if (f.towns !== world.towns) { f.towns = f.towns.concat(world.towns.filter(t => !f.towns.includes(t) && (far.includes(t) || state.contracts.some(k => k.town === t.id && k.good === GOOD_IDS[f.g])))); }
    C1.set(C0); convert(C1, f.T); let left = f.stock, d0 = 0;
    for (const d of DUR1) {
      if (f.T + d > lim || (total(C1) > cap - 1 && !works)) break;
      left += f.reg * (d - d0); left -= gather(C1, f.g, d - d0, f.H, left, cap); d0 = d; fin(C1, f.x, f.z, f.T + d, f, 0, f.towns);
      if (left < 2 && d > 20 && !works) break;
    } }
  for (const f of F) { if (!NEED[f.g] && f.g !== STAR) continue; for (const f2 of F) { if (f2.g === f.g || (!NEED[f2.g] && f2.g !== STAR) || f2.land > state.t + 40) continue;
    const Tm = Math.max(0, go(f.x, f.z, f2.x, f2.z) - 40 / v); if (Tm > 22) continue;
    for (const d1 of DUR2) { C2.set(C0); convert(C2, f.T); gather(C2, f.g, d1, f.H, f.stock + f.reg * d1, cap); convert(C2, Tm);
      let d0 = 0, left = f2.stock; for (const d2 of DUR3) { const T = f.T + d1 + Tm + d2; if (T > lim) break; left -= gather(C2, f2.g, d2 - d0, f2.H, left, cap); left += f2.reg * (d2 - d0); d0 = d2; fin(C2, f2.x, f2.z, T, f, 0, f2.towns); } } } }
  // λ: ulaşılabilir en iyi kazanç hızını aşamaz (aşarsa hiçbir tur kârlı görünmez, bot kentte oturur)
  let v0 = 0; for (let i = 0; i < NG; i++) v0 += C0[i] * (NEED[i] ? HOLD[i] : RES[i]) * 0.9;
  let top = 0; for (let i = 0; i < N; i++) if (TT[i] > 12) top = Math.max(top, (V[i] - v0) / TT[i]);
  const lam = clamp(Math.max(ai.lam, (ai.inc || 0) * D.lam), 2, Math.max(2, top)); ai.top = r2(lam);
  const rookie = p.stats.sold === 0 && state.t < 90; // ilk para çabuk gelsin
  let best = null, bs = -1e9;
  for (let i = 0; i < N; i++) { let s = V[i] - lam * TT[i]; const m = V[i] * D.err * (rnd01(ai, ERR[i]) - 0.5); s += m; if (cur && cur.key === PL[i].key) s += 0.04 * V[i] + lam * 3; if (rookie) s -= lam * 2 * Math.max(0, TT[i] - 55); if (s > bs) { bs = s; best = PL[i]; } }
  return best;
}
// Kararlılık için aynı adaya bir süre aynı hatayı verir (her saniye fikir değiştirmesin)
function rnd01(ai, k) { let h = Math.imul((ai.noise + 1) ^ (k * 2654435761), 1597334677); h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; }

// ---------------------------------------------------------------- karar
function decide(state, world, p, ai, D, command) {
  const cmd = c => command(state, world, p.id, c), K = BOT_KINDS[ai.kind], t = state.t;
  // geçim hızı (λ): son dakikalardaki kazancın yumuşak ortalaması
  const el = t - ai.lt; if (el > 0) { const k = 1 - Math.exp(-el / 130); ai.lam = Math.max(3, ai.lam + ((p.stats.earned - ai.earned) / el - ai.lam) * k); ai.earned = p.stats.earned; ai.lt = t; }
  if (p.choices) choosePerk(p, ai, D, cmd);
  if (p.town < 0) ai.sold = -1; else trade(state, world, p, ai, D, cmd);
  if (t >= ai.city) { ai.city = t + D.lag * 2; if (invest(state, world, p, ai, D, cmd)) ai.city = t + D.lag; }
  if (D.swap && t > ai.swap) { ai.swap = t + D.swap; tidy(p, ai, cmd); }
  if (t > ai.honk) { if (ai.honk && rnd(ai) < 0.6 && state.players.some(q => q !== p && dist(p, q) < 160)) cmd({ t: 'honk' }); ai.honk = r2(t + 35 + rnd(ai) * 70); }
  if (p.stun > 0) return;
  if (stuck(state, world, p, ai, cmd)) return;
  const a = ai.act;
  if (a && (a.k === 'free' || a.k === 'ram')) return;

  // solucan
  const w = state.worm;
  if (w) {
    const r = dist(p, w), mine = w.target === p.id, brave = D.work > 0.6 && p.stamina > p.d.staminaMax * (a?.k === 'worm' ? 0.15 : 0.6);
    if (a?.k === 'worm' && (brave || w.hurt > 0)) return;
    if (brave && p.town < 0 && r < (mine ? 190 : 60 + K.aggr * 90) && (mine || rnd(ai) < 0.35)) { ai.act = { k: 'worm', key: 'worm', t0: r2(t) }; return; }
    if (mine && r < 260 && load(p) > 5) {
      if (p.town >= 0) { halt(state, world, p, command); ai.act = null; return; }
      const c = world.towns.reduce((x, y) => (dist(p, x) < dist(p, y) ? x : y));
      if (dist(p, c) < 420) { set(ai, t, { k: 'town', id: c.id, x: c.x, z: c.z, key: 'town' + c.id, rush: true }); return; }
    } else if (a?.k === 'worm') ai.act = null;
  }
  if (D.idle && rnd(ai) < D.idle) return; // dalıp gitti

  // yük sandıkları: yakındaysa ve değiyorsa uğra
  const room = p.d.cap - load(p), v = speedOf(p, D);
  if (room >= 2 && state.loot.length) {
    let b = null, bs = 0;
    for (const l of state.loot) {
      const d = dist(p, l), T = Math.max(0, d - p.d.radius) / v; if (d > 260 || T > l.ttl - 1 || (l.from === p.id && l.lock > T)) continue;
      let val = 0, n = 0; for (const g in l.goods) { val += l.goods[g] * GOODS[g].price * 0.75; n += l.goods[g]; }
      val *= Math.min(1, room / n); let riv = 0; for (const q of state.players) if (q !== p && dist(q, l) < d) riv++;
      const s = val / (1 + riv) - (ai.top || ai.lam) * T * 1.5 * (a?.k === 'loot' && a.id === l.id ? 0.7 : 1); if (s > bs) { bs = s; b = l; }
    }
    if (b) { set(ai, t, { k: 'loot', id: b.id, x: b.x, z: b.z, key: 'loot' + b.id }); travel(state, world, p, ai, D, command); return; }
  }
  if (a?.k === 'loot') { ai.act = null; ai.plan = 0; }
  if (t > ai.ramT && hunt(state, world, p, ai, D, K)) return;

  const c = ai.act, arrived = c && ((c.k === 'field' && p.field === c.id) || (c.k === 'town' && p.town === c.id) || c.k === 'meteor');
  const gone = c && ((c.k === 'meteor' && !state.meteors.some(m => m.id === c.id)) || (c.k === 'field' && (state.fields[c.id] < 1 || load(p) >= p.d.cap)));
  if (!c || gone || c.k === 'town' && p.town === c.id || t >= ai.plan) {
    if (t - (ai.nt || 0) > 25) { ai.nt = r2(t); ai.noise = Math.floor(rnd(ai) * 1e9); }
    ai.plan = r2(t + D.replan * (arrived ? 0.7 : 1.4)); const b = plan(state, world, p, ai, D);
    if (b) {
      if (b.first) { const f = b.first, an = (ai.noise % 628) / 100, off = f.k === 'meteor' ? (f.land > t ? 40 : 22) : 16; // düşerken tam altında durma
        const dx = p.x - f.x, dz = p.z - f.z, r = hyp(dx, dz) || 1, same = c && c.key === b.key && (f.k !== 'meteor' || (f.land > t) === !!c.air);
        const ox = f.k === 'meteor' ? dx / r * off : Math.sin(an) * off, oz = f.k === 'meteor' ? dz / r * off : Math.cos(an) * off;
        if (!same) set(ai, t, { k: f.k, id: f.id, x: f.x + ox, z: f.z + oz, key: b.key, rush: f.k === 'meteor', air: f.land > t }); }
      else if (b.wait > 0 && p.field >= 0) { /* atölyeler bitirene dek yerinde kal */ }
      else set(ai, t, { k: 'town', id: b.town.id, x: b.town.x, z: b.town.z, key: b.key });
    } else if (!c) { const f = world.towns.reduce((x, y) => (dist(p, x) < dist(p, y) ? x : y)); set(ai, t, { k: 'town', id: f.id, x: f.x, z: f.z, key: 'town' + f.id }); }
  }
}
function set(ai, t, act) { if (ai.act?.key === act.key && ai.act.k === act.k && ai.act.x === act.x) return; act.t0 = r2(t); act.x ??= 0; act.z ??= 0; act.x = r2(act.x); act.z = r2(act.z); ai.act = act; }

function stuck(state, world, p, ai, cmd) {
  if (dist(p, { x: ai.sx, z: ai.sz }) > 12 || !ai.act || (!p.goal && !p.thr) || p.stun > 0) { ai.sx = r2(p.x); ai.sz = r2(p.z); ai.st = r2(state.t); return false; }
  if (state.t - ai.st < 7) return false;
  ai.st = r2(state.t); ai.stuck++; const s = rnd(ai) < 0.5 ? -1 : 1;
  ai.act = { k: 'free', key: 'free', x: 0, z: 0, until: r2(state.t + 2.2) };
  if (ai.stuck % 2) cmd({ t: 'move', thr: -0.5, turn: s, boost: false }); else { const h = p.h + s * 1.9; cmd({ t: 'goto', x: p.x + Math.sin(h) * 90, z: p.z + Math.cos(h) * 90 }); }
  return true;
}

// ---------------------------------------------------------------- tos avı
export function cargoValue(p) { let v = 0; for (const g in p.cargo) v += p.cargo[g] * GOODS[g].price; return v; }
function hunt(state, world, p, ai, D, K) {
  const ag = K.aggr * D.aggr; if (rnd(ai) > ag * 0.8 || p.town >= 0 || p.stamina < 70 || p.immune > 4) return false;
  const rem = state.duration - state.t; if (rem < 25) return false;
  let b = null, bs = 0, avg = 0; for (const q of state.players) avg += q.worth / state.players.length;
  for (const q of state.players) {
    if (q === p || q.town >= 0 || q.immune > 0 || q.gone) continue;
    const r = dist(p, q); if (r > 90 + 80 * ag) continue;
    if (world.towns.some(t => dist(t, q) < TOWN_R + 45)) continue; // pazar kapısında pusu yok
    // yığılma ve kin yok: başka bir botun hedefi ya da yakın zamanda vurulan geçilir
    let skip = false; for (const o of state.players) if (o.ai && ((o !== p && o.ai.act?.k === 'ram' && o.ai.act.id === q.id) || (o.ai.hits[q.id] ?? -99) > state.t - 55)) skip = true;
    if (skip || (ai.last === q.id && state.t - (ai.hits[q.id] ?? 0) < 150)) continue;
    const frac = RULES.ramSpill * Math.sqrt(p.d.mass / q.d.mass) * (p.perks.includes('demirkafa') ? 2 : 1) * (1 - q.d.armor);
    let s = cargoValue(q) * Math.min(frac, 0.7) * 0.55 * Math.min(1, (p.d.cap - load(p) + 4) / Math.max(4, load(q) * frac));
    s *= q.worth < avg * 0.75 ? 0.3 : q.worth > avg * 1.15 ? 1.4 : 1; // zayıfı ezme, lideri kolla
    s -= ai.lam * (6 + r / 18) * (1.6 - ag); if (s > bs) { bs = s; b = q; }
  }
  if (!b) return false;
  ai.act = { k: 'ram', id: b.id, key: 'ram' + b.id, x: r2(b.x), z: r2(b.z), t0: r2(state.t) }; return true;
}

// ---------------------------------------------------------------- ticaret
function trade(state, world, p, ai, D, cmd) {
  const t = world.towns[p.town], rem = state.duration - state.t;
  fillRates(state, world, p, D);
  const con = state.contracts.filter(k => k.town === p.town).sort((a, b) => b.reward - a.reward);
  for (const k of con) { const i = GI[k.good], n = p.cargo[k.good] || 0; if (n < k.qty) continue;
    const u = unit(p, t, state, i); if (contractReward(p, k) > bulk(u, i, n) - bulk(u, i, n - k.qty)) cmd({ t: 'contract', id: k.id }); }
  const end = rem < 75;
  for (const g of Object.keys(p.cargo)) {
    const i = GI[g]; let n = p.cargo[g];
    if (!end && NEED[i] > 0 && HOLD[i] > unit(p, t, state, i)) n -= Math.min(n, Math.ceil(NEED[i] * (g === 'yildiz' ? 240 : KEEPS * 1.2)));
    if (!end) for (const k of state.contracts) if (k.good === g && k.town !== p.town && k.until > state.t + 45 && p.cargo[g] >= k.qty && dist(p, world.towns[k.town]) < 750) { n = Math.min(n, p.cargo[g] - k.qty); break; }
    if (n <= 0) continue;
    // piyasa çökene dek sat; kalanı başka kente götür
    const u = unit(p, t, state, i); let q = end ? n : cut(u, i, n);
    if (end && rem < 30) q = Math.min(n, u <= PRICE[i] * 0.7 ? 0 : Math.ceil(Math.log(PRICE[i] * 0.7 / u) / LK[i]));
    if (q < 4 && TIER[i] < 3 && ai.sold === p.town && !end) q = 0; // damla damla satma
    if (D.work < 0.6) q = q ? n : 0; // acemi hepsini döker
    if (q > 0) cmd({ t: 'sell', good: g, qty: q });
  }
  ai.sold = p.town;
}

function choosePerk(p, ai, D, cmd) {
  const W = BOT_KINDS[ai.kind].perks, base = { dipsiz: 2.5, kepce: 2.6, vardiya: 2.4, tuccar: 2.6, uzunbacak: 2.4, vergi: 1.6, ihaleci: 1.8, mimar: 2.2, nefes: 1.2, zirh: 1.1, demirkafa: 0.9, avci: 1.4 };
  let b = 0, bs = -1; p.choices.forEach((id, i) => { const s = (base[id] || 1) + (W[id] || 0) * 0.7 + rnd(ai) * (0.5 + D.err * 6); if (s > bs) { bs = s; b = i; } });
  cmd({ t: 'perk', i: b });
}

// ---------------------------------------------------------------- şehircilik
// Şehrin sn başına kazancını kaba bir tur modeliyle tahmin eder. m: denenen şehir özeti
function summary(p, tiles, level) {
  // derive()'ın hafif sürümü: yalnız karar için gerekenler
  const n = LEVELS[level - 1].tiles, sp = SPECIES[p.species]; let pop = 4, workers = 0, tb = 1, tax = 0, harvest = 1, speed = 1, sale = 0, armor = 0;
  const pk = { cap: 0, sale: 0, prod: 0, tax: 0, harvest: 0, speed: 0 }; for (const id of p.perks) for (const k in pk) pk[k] += PERKS[id][k] || 0;
  let cap = sp.cap + 18 * (level - 1) + pk.cap; RATE.fill(0);
  for (let i = 0; i < n; i++) { const t = tiles[i]; if (!t || t.off) continue; const b = BUILDINGS[t.type]; if (b.pop) pop += b.pop * UPG_POWER[t.level - 1]; if (b.workers) workers += b.workers * (1 + (t.level - 1) * 0.6); }
  const eff = workers > pop ? pop / workers : 1;
  for (let i = 0; i < n; i++) { const t = tiles[i]; if (!t || t.off) continue; const b = BUILDINGS[t.type], w = UPG_POWER[t.level - 1] * adjacency(tiles, i), e = b.workers ? eff : 1;
    if (b.tax) tax += b.tax * w; if (b.taxBoost) tb += b.taxBoost * w * e; if (b.cap) cap += b.cap * w; if (b.harvest) harvest += b.harvest * w * e; if (b.speed) speed += b.speed * w * e; if (b.sale) sale += b.sale * w * e; if (b.armor) armor += b.armor * w * e;
    if (b.recipe) RATE[RI[t.type]] += b.recipe.rate * w * e * (1 + pk.prod); }
  return { pop, workers, tax: tax * tb * sp.tax * (1 + pk.tax), harvest: harvest * RULES.baseHarvest * sp.harvest * (1 + pk.harvest), speed: sp.speed * Math.min(speed, 1.5) * (1 + pk.speed), cap, sale: 1 + sale + pk.sale, armor };
}
const HS = [14, 26, 42, 65, 95];
function income(p, m, stars) {
  let raws = 0, dem = 0; for (let k = 0; k < REC.length; k++) { const r = REC[k]; if (!RATE[k] || r.tier > 2) continue; for (let j = 0; j < r.in.length; j++) dem += RATE[k] * r.q[j]; raws += r.in.length; }
  let raw = 0, best = 0; for (let i = 0; i < NG; i++) if (TIER[i] === 1 && i !== STAR && PE[i] > raw) raw = PE[i];
  const legs = (430 + 95 * Math.max(0, raws - 1)) / (m.speed * 1.03) + 7;
  for (const h of HS) {
    const T = legs + h, N = Math.min(m.harvest * h, 105 * Math.max(1, raws)), D = dem * T, u = D > 0 ? Math.min(1, N / D) : 0; FLOW.fill(0); FLOW[STAR] = stars * T;
    for (let k = 0; k < REC.length; k++) { if (!RATE[k]) continue; const r = REC[k]; let n = RATE[k] * T * (r.tier === 2 ? u : 1);
      if (r.tier === 3) { for (const g of r.in) n = Math.min(n, FLOW[g]); for (const g of r.in) FLOW[g] -= n; } FLOW[r.out] += n; }
    let L = Math.max(0, N - D), V = 0; const over = L;
    for (let i = 0; i < NG; i++) { const n = FLOW[i]; if (n <= 0) continue; if (i !== STAR) L += n; V += bulk(PE[i] * 0.93, i, n); }
    V += bulk(raw * 0.93, 0, over); L += Math.min(N, D) * 0.25; if (L > m.cap) V *= m.cap / L;
    if (V / T > best) best = V / T;
  }
  return best * m.sale + m.tax;
}
const WEIGHT = { ev: 1, cay: 0.6, ambar: 0.8, vinc: 1.2, pazar: 1.2, hamam: 0.4, marangoz: 1.6, camocagi: 1.6, iksirhane: 1.8, dondurmaci: 1.8, dokumhane: 2, fenerci: 5, muzikci: 5, kuyumcu: 6 };
function siteScore(tiles, i, type) {
  let s = (WEIGHT[type] || 0.3) * (adjacency(tiles, i, type) - 1) + 0.0005 * NEIGH[i].length - 0.0001 * i;
  for (const j of NEIGH[i]) { const n = tiles[j]; if (n) s += (WEIGHT[n.type] || 0.3) * UPG_POWER[n.level - 1] * (BUILDINGS[n.type].adj[type] || 0); }
  return s;
}
function site(p, tiles, type, n) { let b = -1, bs = -1; for (let i = 0; i < n; i++) if (!tiles[i]) { const s = siteScore(tiles, i, type); if (s > bs) { bs = s; b = i; } } return b; }
// Boşta kaldıkça iki yapının yerini değiştirip komşuluğu iyileştirir (taşımak bedavadır)
function tidy(p, ai, cmd) {
  const n = LEVELS[p.level - 1].tiles, T = p.tiles; let bg = 0.12, ba = -1, bb = -1;
  const val = i => { const t = T[i]; return t ? (WEIGHT[t.type] || 0.3) * UPG_POWER[t.level - 1] * adjacency(T, i) : 0; };
  const area = (a, b) => { let v = val(a) + val(b); for (const j of NEIGH[a]) if (j !== b) v += val(j); for (const j of NEIGH[b]) if (j !== a && !NEIGH[a].includes(j)) v += val(j); return v; };
  const a0 = Math.floor(rnd(ai) * n); // her seferinde birkaç karoya bak
  for (let k = 0; k < 7; k++) for (let a = (a0 + k * 5) % n, b = 0; b < n; b++) { if (a === b || T[a]?.type === T[b]?.type) continue; const v0 = area(a, b); [T[a], T[b]] = [T[b], T[a]]; const g = area(a, b) - v0; [T[a], T[b]] = [T[b], T[a]]; if (g > bg) { bg = g; ba = a; bb = b; } }
  if (ba >= 0) cmd({ t: 'swap', a: ba, b: bb });
}

function invest(state, world, p, ai, D, cmd) {
  const K = BOT_KINDS[ai.kind], n = LEVELS[p.level - 1].tiles, rem = state.duration - state.t, tiles = p.tiles, pk = p.perks;
  if (p.gold < 60) return false;
  // malların bugünkü gerçekçi fiyatı: en iyi iki kentin ortalaması
  for (let i = 0; i < NG; i++) { const g = GOOD_IDS[i]; let a = 0, b = 0; for (let t = 0; t < state.pressure.length; t++) { const v = world.towns[t].mult[g] * (0.35 + 0.65 * state.pressure[t][g]); if (v > a) { b = a; a = v; } else if (v > b) b = v; } PE[i] = PRICE[i] * (a + b) / 2; }
  const stars = Math.max(p.stats.stars / Math.max(state.t, 240), ai.kind === 'gezgin' ? 0.03 : 0.012);
  const count = {}; let free = 0, filled = 0; for (let i = 0; i < n; i++) { const t = tiles[i]; if (t) { count[t.type] = (count[t.type] || 0) + 1; filled++; } else free++; }
  const m0 = summary(p, tiles, p.level), I0 = income(p, m0, stars), wealth = Math.max(I0, ai.lam * 0.8);
  ai.inc = r2(I0);
  const kub = buildCost('kubbe', 1, pk), gainK = buildCost('kubbe', 1) * BUILDINGS.kubbe.prestige - kub;
  let best = null, bs = 0;
  const offer = (cost, gain, act, w = 1) => { if (gain <= 0) return; const wait = Math.max(0, cost - p.gold) / wealth; if (wait > rem - 5) return;
    const s = gain / cost * w * (1 + (rnd(ai) - 0.5) * D.ierr) / (1 + wait / (75 * D.save)); if (s > bs) { bs = s; best = { cost, act, gain }; } };
  const trial = tiles.slice(), line = LINES[ai.line];
  const evaluate = (list, w) => { // listeyi sırayla kur; işçi yetmezse ev ekle
    const put = []; let cost = 0; const add = type => { const i = site(p, trial, type, n); if (i < 0) return false; trial[i] = { type, level: 1 }; put.push([i, type]); cost += buildCost(type, 1, pk); return true; };
    let ok = true; for (const x of list) if (!add(x)) { ok = false; break; }
    if (ok) { let m = summary(p, trial, p.level); if (m.workers > m.pop + 1 && list[0] !== 'ev' && add('ev')) m = summary(p, trial, p.level);
      const g = income(p, m, stars) - I0; const f = put[put.length - 1][1] === 'ev' && m0.pop < m0.workers + 1 ? put[put.length - 1] : put[0];
      offer(cost, g + (EXTRA[list[list.length - 1]]?.(p, ai, K, count, I0) || 0), { t: 'build', tile: f[0], type: f[1], c: buildCost(f[1], 1, pk) }, w); }
    for (const [i] of put) trial[i] = null; };
  if (free > 0) for (const type of BUILDING_IDS) {
    if (type === 'kubbe') continue; const b = BUILDINGS[type]; if (count[type] >= (LIMIT[type] ?? 9)) continue;
    const w = (K.build[type] || 1) * (line.includes(type) ? 1.3 : 1);
    if (b.cat === 'usta') { const miss = Object.keys(b.recipe.in).map(g => PRODUCER[GI[g]]).filter(x => x && !count[x]); evaluate([...miss, type], w); }
    else evaluate([type], w);
  }
  for (let i = 0; i < n; i++) { const t = tiles[i]; if (!t || t.level >= (BUILDINGS[t.type].max || MAX_BLEVEL)) continue;
    let dup = false; for (let j = 0; j < i; j++) if (tiles[j] && tiles[j].type === t.type && tiles[j].level === t.level) { dup = true; break; } if (dup) continue;
    trial[i] = { type: t.type, level: t.level + 1 }; const m = summary(p, trial, p.level), g = income(p, m, stars) - I0; trial[i] = t;
    offer(buildCost(t.type, t.level + 1, pk), g + (EXTRA[t.type]?.(p, ai, K, {}, I0) || 0) * 0.8, { t: 'upgrade', tile: i, c: buildCost(t.type, t.level + 1, pk) }, (K.build[t.type] || 1) * 0.95); }
  if (p.level < MAX_LEVEL) { // büyümek: heybe + yeni karolar + yetenek
    const L = LEVELS[p.level], extra = L.tiles - n, m = summary(p, tiles, p.level + 1), per = I0 / Math.max(5, filled);
    const g = income(p, m, stars) - I0 + D.grow * per * extra * (free > 2 ? 0.25 : free > 0 ? 0.55 : 0.8) + I0 * 0.07;
    offer(LEVELS[p.level - 1].grow, g, { t: 'grow', c: LEVELS[p.level - 1].grow }, 1); }
  ai.roi = best ? Math.round(best.gain / best.cost * 1e5) / 1e5 : 0;
  // Oyunun sonu: yatırımın geri dönüşü Altın Kubbe'nin itibarından azsa kubbeye biriktir
  const roi = best ? best.gain / best.cost * rem * 0.6 : 0, reach = p.gold + wealth * Math.max(0, rem - 10) * 0.8;
  if (!count.kubbe && D.work > 0.6 && reach >= kub && roi < gainK / kub) {
    if (p.gold < kub) return false;
    let i = site(p, tiles, 'kubbe', n);
    if (i < 0) { let c = 1e9; for (let j = 0; j < n; j++) { const t = tiles[j]; if (!t || t.type === 'kubbe') continue; let v = 0; for (let l = 1; l <= t.level; l++) v += buildCost(t.type, l); if (v < c) { c = v; i = j; } }
      if (i < 0 || c * 0.4 > gainK * 0.6) return false; cmd({ t: 'demolish', tile: i }); }
    return !!cmd({ t: 'build', tile: i, type: 'kubbe' }).ok;
  }
  if (!best || p.gold < best.act.c) return false;
  return !!cmd(best.act).ok;
}
// Modelin görmediği faydalar (altın/sn)
const LIMIT = { rasathane: 1, zipkin: 2, sur: 1, hamam: 3, pazar: 3 };
const EXTRA = {
  rasathane: (p, ai, K, c) => (c.rasathane ? 0 : 2.2 * K.meteor + (ai.line === 'mucevher' ? 1 : 0)),
  zipkin: (p, ai, K, c, I) => 0.4 + K.aggr * I * 0.09,
  sur: (p, ai, K, c, I) => I * 0.02,
  hamam: (p, ai, K) => 0.2 + K.aggr * 0.4,
};
