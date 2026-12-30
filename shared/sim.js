// Oyunun kuralları. Çizim ve ağ bilmez; durum düz JSON'dur, bu yüzden kaydedilip gönderilebilir.
import {
  GOODS, GOOD_IDS, BUILDINGS, SPECIES, LEVELS, MAX_LEVEL, PERKS, PERK_IDS, RULES, UPG_POWER, MAX_BLEVEL,
  NEIGH, buildCost, TOWN_R, TOWN_SOLID, FIELD_R, WORLD_R, PLAYER_COLORS,
} from './config.js';
import { createWorld, rng } from './world.js';

export { createWorld };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); return a < 0 ? a + Math.PI : a - Math.PI; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rand = s => { const r = rng(s.rs); const v = r(); s.rs = (s.rs + 0x6D2B79F5) >>> 0; return v; };

export function createGame({ seed = 1, duration = 1200, players = [], fast = 1 }) {
  const world = createWorld(seed);
  const s = {
    seed, duration, t: 0, over: false, rs: (seed * 7919) >>> 0, nextId: 1,
    players: [], fields: world.fields.map(f => f.max),
    pressure: world.towns.map(() => Object.fromEntries(GOOD_IDS.map(g => [g, 1]))),
    contracts: [], meteors: [], loot: [], storms: [], worm: null,
    timers: { contract: 8, meteor: 70, worm: 240, storm: 90 }, events: [],
  };
  players.forEach(p => addPlayer(s, world, p));
  return s;
}

export function addPlayer(s, world, { id, name, species = 'kaplumbaga', color, bot = false, diff = 1 }) {
  const i = s.players.length, sp = world.spawns[i % 8];
  const p = {
    id, name, species, color: color || PLAYER_COLORS[i % 8], bot, diff,
    x: sp.x, z: sp.z, h: sp.h, v: 0, thr: 0, turn: 0, boost: false, boosting: false, goal: null,
    stamina: SPECIES[species].stamina, level: 1, gold: RULES.startGold, cargo: {}, keep: {},
    tiles: Array(37).fill(null), perks: [], choices: null, owed: 0,
    stun: 0, immune: 6, town: -1, field: -1, meteor: -1, hAcc: 0, zAcc: 0, honkT: 0, worth: 0, gone: false,
    stats: { harvested: 0, sold: 0, earned: 0, built: 0, rams: 0, rammed: 0, spilled: 0, stolen: 0, contracts: 0, stars: 0, worms: 0, crafted: 0, dist: 0 },
    d: null,
  };
  p.tiles[0] = { type: 'ev', level: 1, acc: 0, off: false, on: false };
  s.players.push(p); derive(p); p.worth = worthOf(s, p);
  return p;
}

export const load = p => { let n = 0; for (const g in p.cargo) n += p.cargo[g]; return n; };
const perk = (p, k) => p.perks.reduce((v, id) => v + (PERKS[id][k] || 0), 0);

// Bir yapının komşuluk çarpanı (1 = etkisiz). Arayüz yerleştirme önizlemesinde de bunu kullanır.
export function adjacency(tiles, i, type = tiles[i]?.type) {
  const adj = BUILDINGS[type].adj; let m = 1;
  for (const j of NEIGH[i]) { const n = tiles[j]; if (n && !n.off && adj[n.type]) m += adj[n.type]; }
  return m;
}

// Yapılardan ve yeteneklerden türeyen değerler; yalnız şehir değişince hesaplanır.
export function derive(p) {
  const sp = SPECIES[p.species], n = LEVELS[p.level - 1].tiles;
  const d = { cap: sp.cap + 18 * (p.level - 1) + perk(p, 'cap'), pop: 4, workers: 0, eff: 1, tax: 0, harvest: 1, speed: 1, stamina: 1, armor: sp.armor + perk(p, 'armor'), sale: perk(p, 'sale'), steal: 0, foresight: 0, rates: {}, shellR: LEVELS[p.level - 1].shellR };
  let taxBoost = 1;
  for (let i = 0; i < n; i++) { const t = p.tiles[i]; if (!t || t.off) continue; const b = BUILDINGS[t.type], w = UPG_POWER[t.level - 1];
    if (b.pop) d.pop += b.pop * w;
    if (b.workers) d.workers += b.workers * (1 + (t.level - 1) * 0.6); }
  d.pop = Math.round(d.pop); d.workers = Math.round(d.workers);
  d.eff = d.workers > d.pop ? d.pop / d.workers : 1;
  for (let i = 0; i < n; i++) { const t = p.tiles[i]; if (!t || t.off) continue;
    const b = BUILDINGS[t.type], w = UPG_POWER[t.level - 1] * adjacency(p.tiles, i), e = b.workers ? d.eff : 1;
    if (b.tax) d.tax += b.tax * w;
    if (b.taxBoost) taxBoost += b.taxBoost * w * e;
    if (b.cap) d.cap += Math.round(b.cap * w);
    if (b.harvest) d.harvest += b.harvest * w * e;
    if (b.speed) { d.speed += b.speed * w * e; d.stamina += b.stamina * w * e; }
    if (b.sale) d.sale += b.sale * w * e;
    if (b.foresight) d.foresight = Math.max(d.foresight, b.foresight * w * e);
    if (b.steal) d.steal += b.steal * w * e;
    if (b.armor) d.armor += b.armor * w * e;
    if (b.recipe) d.rates[i] = b.recipe.rate * w * e * (1 + perk(p, 'prod')); }
  d.tax *= taxBoost * sp.tax * (1 + perk(p, 'tax'));
  d.harvest *= RULES.baseHarvest * sp.harvest * (1 + perk(p, 'harvest'));
  d.speed = sp.speed * Math.min(d.speed, 1.5) * (1 + perk(p, 'speed'));
  d.staminaMax = Math.round(sp.stamina * (1 + perk(p, 'stamina')));
  d.staminaRegen = RULES.staminaRegen * Math.min(d.stamina, 3) * (1 + perk(p, 'stamina'));
  d.armor = Math.min(d.armor, 0.8);
  d.mass = sp.mass * (1 + (p.level - 1) * 0.16);
  d.radius = d.shellR * 0.92;
  p.d = d; return d;
}

export function worthOf(s, p) {
  let w = p.gold;
  for (const t of p.tiles) if (t) for (let l = 1; l <= t.level; l++) w += buildCost(t.type, l) * (BUILDINGS[t.type].prestige || 1);
  for (let l = 0; l < p.level - 1; l++) w += LEVELS[l].grow;
  for (const g in p.cargo) w += p.cargo[g] * GOODS[g].price * 0.7;
  return Math.round(w);
}

// ---- fiyat ----
const push = g => RULES.pricePush * [1, 1.8, 3.6][GOODS[g].tier - 1];
export function unitPrice(s, world, p, town, good) {
  const star = good === 'yildiz' || good === 'mucevher' ? 0.2 * perk(p, 'star') : 0;
  return GOODS[good].price * world.towns[town].mult[good] * s.pressure[town][good] * (1 + p.d.sale + star);
}
export function quote(s, world, p, town, good, qty) { // qty birimin toplam getirisi (piyasa düşerek)
  const u = unitPrice(s, world, p, town, good), pr = s.pressure[town][good]; let q = pr, sum = 0;
  for (let i = 0; i < qty; i++) { sum += u * q / pr; q = Math.max(RULES.priceMin, q * (1 - push(good))); }
  return { total: Math.round(sum), pressure: q };
}
export const contractReward = (p, c) => Math.round(c.reward * (1 + perk(p, 'contract')));
export function meteorVisible(s, p, m) { return s.t >= m.land - RULES.meteorWarn - (p?.d?.foresight || 0); }

function add(p, good, n) { const room = p.d.cap - load(p), k = Math.max(0, Math.min(n, Math.floor(room))); if (k) p.cargo[good] = (p.cargo[good] || 0) + k; return k; }
function take(p, good, n) { p.cargo[good] -= n; if (p.cargo[good] <= 0) delete p.cargo[good]; }
function dropLoot(s, x, z, goods, from) {
  s.loot.push({ id: s.nextId++, x, z, goods, ttl: RULES.lootTTL, from, lock: 2.5 });
}

// ---- komutlar ----
export function command(s, world, pid, c) {
  const p = s.players.find(q => q.id === pid);
  if (!p || s.over) return { err: 'Oyun bitti' };
  const err = m => ({ err: m }), ok = { ok: true }, n = LEVELS[p.level - 1].tiles;
  const num = v => (Number.isFinite(v) ? v : 0);
  const okTile = i => Number.isInteger(i) && i >= 0 && i < n;
  const ev = (e, o = {}) => s.events.push({ e, p: p.id, ...o });
  switch (c.t) {
    case 'move': p.thr = clamp(num(c.thr), -0.5, 1); p.turn = clamp(num(c.turn), -1, 1); p.boost = !!c.boost; if (p.thr || p.turn) p.goal = null; return ok;
    case 'goto': { let x = num(c.x), z = num(c.z); const r = Math.hypot(x, z), m = WORLD_R - 20; if (r > m) { x *= m / r; z *= m / r; } p.goal = { x, z }; p.thr = p.turn = 0; p.boost = !!c.boost; return ok; }
    case 'stop': p.goal = null; p.thr = p.turn = 0; p.boost = false; return ok;
    case 'honk': if (p.honkT > 0) return err('Nefesi yetmedi'); p.honkT = 1.5; ev('honk'); return ok;
    case 'build': {
      if (!okTile(c.tile) || p.tiles[c.tile]) return err('Bu karo dolu');
      if (!Object.hasOwn(BUILDINGS, c.type)) return err('Böyle yapı yok');
      if (BUILDINGS[c.type].tek && p.tiles.some(t => t?.type === c.type)) return err('Bundan yalnız bir tane kurabilirsin');
      const cost = buildCost(c.type, 1, p.perks); if (p.gold < cost) return err('Altın yetmiyor');
      p.gold -= cost; p.tiles[c.tile] = { type: c.type, level: 1, acc: 0, off: false, on: false }; p.stats.built++; derive(p); ev('build', { tile: c.tile, type: c.type }); return ok; }
    case 'upgrade': {
      const t = okTile(c.tile) && p.tiles[c.tile]; if (!t) return err('Yapı yok');
      if (t.level >= (BUILDINGS[t.type].max || MAX_BLEVEL)) return err('En üst seviyede');
      const cost = buildCost(t.type, t.level + 1, p.perks); if (p.gold < cost) return err('Altın yetmiyor');
      p.gold -= cost; t.level++; p.stats.built++; derive(p); ev('upgrade', { tile: c.tile, type: t.type, level: t.level }); return ok; }
    case 'demolish': {
      const t = okTile(c.tile) && p.tiles[c.tile]; if (!t) return err('Yapı yok');
      let back = 0; for (let l = 1; l <= t.level; l++) back += buildCost(t.type, l, p.perks);
      p.gold += Math.round(back * RULES.sellback); p.tiles[c.tile] = null; derive(p); ev('demolish', { tile: c.tile }); return ok; }
    case 'swap': {
      if (!okTile(c.a) || !okTile(c.b) || c.a === c.b) return err('Olmaz');
      [p.tiles[c.a], p.tiles[c.b]] = [p.tiles[c.b], p.tiles[c.a]]; derive(p); ev('swap', { a: c.a, b: c.b }); return ok; }
    case 'toggle': { const t = okTile(c.tile) && p.tiles[c.tile]; if (!t) return err('Yapı yok'); t.off = !t.off; t.on = false; derive(p); return ok; }
    case 'keep': if (!Object.hasOwn(GOODS, c.good)) return err('Yok'); if (p.keep[c.good]) delete p.keep[c.good]; else p.keep[c.good] = true; return ok;
    case 'sell': case 'sellAll': {
      if (p.town < 0) return err('Satış için bir kente gir');
      const list = c.t === 'sell' ? [c.good] : Object.keys(p.cargo).filter(g => !p.keep[g]);
      let gain = 0, count = 0;
      for (const g of list) {
        const have = Object.hasOwn(p.cargo, g) ? p.cargo[g] : 0;
        const q = c.t === 'sell' ? Math.min(have, Math.max(0, Math.floor(num(c.qty ?? 1e9)))) : have; if (!q) continue;
        const r = quote(s, world, p, p.town, g, q); s.pressure[p.town][g] = r.pressure; take(p, g, q); gain += r.total; count += q;
      }
      if (!count) return err('Satacak mal yok');
      p.gold += gain; p.stats.sold += count; p.stats.earned += gain; ev('sell', { gold: gain, n: count, town: p.town }); return { ok: true, gold: gain }; }
    case 'contract': {
      const i = s.contracts.findIndex(k => k.id === c.id), k = s.contracts[i];
      if (!k) return err('İhale kapandı'); if (p.town !== k.town) return err('Önce kente git');
      if ((p.cargo[k.good] || 0) < k.qty) return err('Mal eksik');
      take(p, k.good, k.qty); const g = contractReward(p, k); p.gold += g; p.stats.contracts++; p.stats.earned += g; s.contracts.splice(i, 1); ev('contract', { gold: g, good: k.good, town: k.town }); return ok; }
    case 'grow': {
      if (p.level >= MAX_LEVEL) return err('Daha büyüyemez'); const cost = LEVELS[p.level - 1].grow; if (p.gold < cost) return err('Altın yetmiyor');
      p.gold -= cost; p.level++; derive(p); p.owed++; offer(s, p); ev('grow', { level: p.level }); return ok; }
    case 'perk': {
      const id = p.choices?.[c.i]; if (!id) return err('Seçim yok');
      p.perks.push(id); p.choices = null; p.owed--; offer(s, p); derive(p); ev('perk', { id }); return ok; }
  }
  return err('Bilinmeyen komut');
}
function offer(s, p) {
  if (p.choices || p.owed <= 0) return;
  const pool = PERK_IDS.filter(k => !p.perks.includes(k)), out = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rand(s) * pool.length), 1)[0]);
  p.choices = out;
}

// ---- tik ----
export function step(s, world, dt) {
  if (s.over) return;
  s.t += dt;
  for (const p of s.players) { movePlayer(s, world, p, dt); work(s, world, p, dt); }
  collide(s, world);
  loot(s, dt); harpoons(s, dt); market(s, world, dt); meteors(s, world, dt); worm(s, world, dt); storms(s, dt);
  for (const p of s.players) p.worth = worthOf(s, p);
  if (s.t >= s.duration) { s.over = true; s.events.push({ e: 'over' }); }
}

function movePlayer(s, world, p, dt) {
  const d = p.d; p.stun = Math.max(0, p.stun - dt); p.immune = Math.max(0, p.immune - dt); p.honkT = Math.max(0, p.honkT - dt);
  let thr = p.thr, turn = p.turn;
  if (p.goal) {
    const dx = p.goal.x - p.x, dz = p.goal.z - p.z, r = Math.hypot(dx, dz);
    if (r < 14) { p.goal = null; thr = turn = 0; p.boost = false; }
    else { const a = wrap(Math.atan2(dx, dz) - p.h); turn = clamp(a * 2.2, -1, 1); thr = Math.abs(a) > 1.3 ? 0.35 : clamp(r / 30, 0.35, 1); }
  }
  if (p.stun > 0) { thr = 0; turn = 0; }
  // koşu: nefes bitince eşiğe kadar dolmadan yeniden başlamaz
  if (p.boost && thr > 0.3 && p.stamina > (p.boosting ? 0 : RULES.boostMin)) { p.boosting = true; p.stamina = Math.max(0, p.stamina - RULES.boostDrain * dt); }
  else { p.boosting = false; p.stamina = Math.min(d.staminaMax, p.stamina + d.staminaRegen * dt * (Math.abs(p.v) < 3 ? 1.8 : 1)); }
  let top = d.speed * (p.boosting ? RULES.boostMul : 1) * (1 - 0.14 * clamp(load(p) / d.cap, 0, 1));
  for (const st of s.storms) if (dist(p, st) < st.r) { top *= RULES.stormSlow; break; }
  const want = top * thr; p.v += clamp(want - p.v, -40 * dt, (p.boosting ? 30 : 16) * dt);
  p.h = wrap(p.h + turn * SPECIES[p.species].turn * dt * (p.boosting ? 0.65 : 1) * (p.v < -0.5 ? -1 : 1));
  p.x += Math.sin(p.h) * p.v * dt; p.z += Math.cos(p.h) * p.v * dt; p.stats.dist += Math.abs(p.v) * dt;
  // kent duvarı: teğet boyunca kaydır
  p.town = -1;
  for (const t of world.towns) {
    const dx = p.x - t.x, dz = p.z - t.z, r = Math.hypot(dx, dz) || 1, min = TOWN_SOLID + d.radius * 0.8;
    if (r < min) { const nx = dx / r, nz = dz / r, side = Math.sin(p.h) * nz - Math.cos(p.h) * nx >= 0 ? 1 : -1; p.x = t.x + nx * min + nz * side * Math.abs(p.v) * dt * 0.8; p.z = t.z + nz * min - nx * side * Math.abs(p.v) * dt * 0.8; }
    if (r < TOWN_R + d.radius * 0.5) p.town = t.id;
  }
  const r = Math.hypot(p.x, p.z); if (r > WORLD_R) { p.x *= WORLD_R / r; p.z *= WORLD_R / r; }
}

function work(s, world, p, dt) {
  const d = p.d; p.gold += d.tax * dt;
  // toplama
  p.field = -1; p.meteor = -1; let src = null, good, mul = 1;
  for (const m of s.meteors) if (s.t >= m.land && m.amount >= 1 && dist(p, m) < FIELD_R) { p.meteor = m.id; src = m; good = 'yildiz'; mul = 0.6 * (1 + perk(p, 'star')); }
  if (!src) for (const f of world.fields) if (dist(p, f) < FIELD_R) { p.field = f.id; good = f.good; break; }
  if (p.field >= 0 || src) {
    const avail = src ? src.amount : s.fields[p.field];
    if (avail >= 1 && load(p) < d.cap && p.stun <= 0) {
      p.hAcc += d.harvest * mul * dt;
      const k = Math.min(Math.floor(p.hAcc), Math.floor(avail));
      if (k > 0) { p.hAcc -= k; const got = add(p, good, k); if (src) { src.amount -= got; p.stats.stars += got; } else s.fields[p.field] -= got; p.stats.harvested += got; if (got) s.events.push({ e: 'harvest', p: p.id, good, n: got }); }
    } else p.hAcc = 0;
  }
  // atölyeler
  const n = LEVELS[p.level - 1].tiles;
  for (let i = 0; i < n; i++) {
    const t = p.tiles[i]; if (!t || t.off) continue; const rc = BUILDINGS[t.type].recipe; if (!rc) { t.on = true; continue; }
    let can = true; for (const g in rc.in) if ((p.cargo[g] || 0) < rc.in[g]) can = false;
    t.on = can; if (!can) continue;
    t.acc += d.rates[i] * dt;
    while (t.acc >= 1) {
      for (const g in rc.in) if ((p.cargo[g] || 0) < rc.in[g]) can = false;
      if (!can) { t.acc = 0; break; }
      t.acc -= 1; for (const g in rc.in) take(p, g, rc.in[g]);
      p.cargo[rc.out] = (p.cargo[rc.out] || 0) + 1; p.stats.crafted++; s.events.push({ e: 'craft', p: p.id, tile: i, good: rc.out });
    }
  }
}

// Yükün bir kısmını yere saçar
export function spill(s, p, frac) {
  const lost = {}; let n = 0;
  for (const g of Object.keys(p.cargo)) { let k = Math.floor(p.cargo[g] * frac + rand(s)); k = Math.min(k, p.cargo[g]); if (k > 0) { take(p, g, k); lost[g] = k; n += k; } }
  if (!n) return 0;
  const crates = clamp(Math.ceil(n / 8), 1, 6), parts = Array.from({ length: crates }, () => ({}));
  let i = 0; for (const g in lost) for (let k = 0; k < lost[g]; k++) { const c = parts[i++ % crates]; c[g] = (c[g] || 0) + 1; }
  parts.forEach(c => { const a = rand(s) * Math.PI * 2, r = p.d.radius + 14 + rand(s) * 24; dropLoot(s, p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, c, p.id); });
  p.stats.spilled += n; return n;
}

function ram(s, a, b, nx, nz) { // a, b'ye toslar; n: a->b
  const ratio = clamp(Math.sqrt(a.d.mass / b.d.mass), 0.6, 1.6);
  const frac = clamp(RULES.ramSpill * ratio * (1 + perk(a, 'ram')) * (1 + a.d.armor * 0.5) * (1 - b.d.armor), 0.04, 0.75);
  const n = spill(s, b, frac); b.stun = RULES.ramStun; b.immune = RULES.ramImmune; b.v = 0; b.x += nx * 9; b.z += nz * 9;
  a.v *= 0.35; a.stamina = Math.max(0, a.stamina - 20); a.stats.rams++; b.stats.rammed++;
  s.events.push({ e: 'ram', p: a.id, to: b.id, n, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
}
function collide(s) {
  const P = s.players;
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
    const a = P[i], b = P[j], dx = b.x - a.x, dz = b.z - a.z, r = Math.hypot(dx, dz) || 0.01, min = a.d.radius + b.d.radius;
    if (r >= min) continue;
    const nx = dx / r, nz = dz / r, over = min - r, ma = a.d.mass / (a.d.mass + b.d.mass);
    a.x -= nx * over * (1 - ma); a.z -= nz * over * (1 - ma); b.x += nx * over * ma; b.z += nz * over * ma;
    if (a.town >= 0 || b.town >= 0) continue; // pazar barışı
    const fa = Math.sin(a.h) * nx + Math.cos(a.h) * nz, fb = -(Math.sin(b.h) * nx + Math.cos(b.h) * nz);
    const ra = a.boosting && fa > 0.5 && a.v > 18 && b.immune <= 0, rb = b.boosting && fb > 0.5 && b.v > 18 && a.immune <= 0;
    if (ra) ram(s, a, b, nx, nz); if (rb) ram(s, b, a, -nx, -nz);
  }
}

function loot(s, dt) {
  for (const l of s.loot) {
    l.ttl -= dt; l.lock -= dt;
    for (const p of s.players) {
      if (dist(p, l) > p.d.radius + 9 || (p.id === l.from && l.lock > 0) || p.stun > 0) continue;
      let got = 0; for (const g of Object.keys(l.goods)) { const k = add(p, g, l.goods[g]); got += k; l.goods[g] -= k; if (!l.goods[g]) delete l.goods[g]; }
      if (got) { if (p.id !== l.from && l.from) p.stats.stolen += got; s.events.push({ e: 'loot', p: p.id, n: got, x: l.x, z: l.z }); }
      if (!Object.keys(l.goods).length) { l.ttl = 0; break; }
    }
  }
  s.loot = s.loot.filter(l => l.ttl > 0);
}

function harpoons(s, dt) {
  for (const p of s.players) {
    if (!p.d.steal || p.town >= 0 || p.stun > 0 || load(p) >= p.d.cap) continue;
    let best = null, bd = RULES.harpoonR + p.d.radius;
    for (const q of s.players) { if (q === p || q.town >= 0 || !load(q)) continue; const r = dist(p, q); if (r < bd) { bd = r; best = q; } }
    if (!best) { p.zAcc = Math.min(p.zAcc, 0.9); continue; }
    p.zAcc += p.d.steal * (1 - best.d.armor) * dt;
    if (p.zAcc < 1) continue; p.zAcc -= 1;
    const g = Object.keys(best.cargo).sort((a, b) => GOODS[b].price - GOODS[a].price)[0];
    take(best, g, 1); add(p, g, 1); p.stats.stolen++; s.events.push({ e: 'zipkin', p: p.id, to: best.id, good: g });
  }
}

function market(s, world, dt) {
  for (const pr of s.pressure) for (const g in pr) pr[g] += (1 - pr[g]) * RULES.priceRecover * dt;
  world.fields.forEach((f, i) => { s.fields[i] = Math.min(f.max, s.fields[i] + f.max / 130 * dt); });
  s.contracts = s.contracts.filter(c => c.until > s.t);
  if ((s.timers.contract -= dt) > 0) return; s.timers.contract = RULES.contractEvery * (0.75 + rand(s) * 0.5);
  if (s.contracts.length >= RULES.contractMax) return;
  const r = rand(s), tier = s.t > 540 && r < 0.4 ? 3 : s.t > 170 && r < 0.8 ? 2 : 1;
  const list = GOOD_IDS.filter(g => GOODS[g].tier === tier && g !== 'yildiz' && (g !== 'mucevher' || s.t > 800));
  const town = Math.floor(rand(s) * world.towns.length); let good = list[Math.floor(rand(s) * list.length)];
  if (world.towns[town].mult[good] === 0.55) good = list[(list.indexOf(good) + 1) % list.length];
  const qty = Math.round([18 + rand(s) * 20, 9 + rand(s) * 13, 4 + rand(s) * 7][tier - 1]);
  const c = { id: s.nextId++, town, good, qty, reward: Math.round(qty * GOODS[good].price * RULES.contractMul * (1 + rand(s) * 0.4) / 10) * 10 + 40, until: s.t + RULES.contractTTL };
  s.contracts.push(c); s.events.push({ e: 'newcontract', id: c.id });
}

function meteors(s, world, dt) {
  s.meteors = s.meteors.filter(m => (s.t < m.land + RULES.meteorTTL) && (s.t < m.land || m.amount >= 1));
  for (const m of s.meteors) if (!m.hit && s.t >= m.land) { m.hit = true; s.events.push({ e: 'meteor', id: m.id, x: m.x, z: m.z });
    for (const p of s.players) if (dist(p, m) < 32 && p.town < 0) { spill(s, p, 0.2); p.stun = 1.2; } }
  if ((s.timers.meteor -= dt) > 0) return; s.timers.meteor = RULES.meteorEvery * (0.8 + rand(s) * 0.4);
  let x = 0, z = 0; for (let i = 0; i < 40; i++) { const a = rand(s) * Math.PI * 2, r = 150 + Math.sqrt(rand(s)) * 560; x = Math.sin(a) * r; z = Math.cos(a) * r; if (world.towns.every(t => dist(t, { x, z }) > 150)) break; }
  s.meteors.push({ id: s.nextId++, x, z, land: s.t + RULES.meteorWarn + 45, amount: RULES.meteorAmount, hit: false });
}

export const leader = s => s.players.reduce((a, b) => (b.worth > a.worth ? b : a));
function worm(s, world, dt) {
  const w = s.worm;
  if (!w) {
    if ((s.timers.worm -= dt) > 0) return; s.timers.worm = RULES.wormEvery;
    const t = leader(s), a = rand(s) * Math.PI * 2; let x = t.x + Math.sin(a) * 260, z = t.z + Math.cos(a) * 260;
    s.worm = { id: s.nextId++, x, z, h: a + Math.PI, target: t.id, life: RULES.wormLife, hp: 2, hurt: 0 }; s.events.push({ e: 'worm', to: t.id }); return;
  }
  w.life -= dt; w.hurt = Math.max(0, w.hurt - dt);
  const t = s.players.find(p => p.id === w.target);
  if (!t || w.life <= 0) { s.worm = null; s.events.push({ e: 'wormgone', x: w.x, z: w.z }); return; }
  const want = Math.atan2(t.x - w.x, t.z - w.z), safe = t.town >= 0, sp = RULES.wormSpeed * (w.hurt > 0 ? 0.2 : 1);
  w.h = wrap(w.h + clamp(wrap(want + (safe && dist(w, t) < 130 ? Math.PI / 2 : 0) - w.h), -1.3 * dt, 1.3 * dt));
  w.x += Math.sin(w.h) * sp * dt; w.z += Math.cos(w.h) * sp * dt;
  for (const p of s.players) {
    if (dist(p, w) > p.d.radius + 12) continue;
    const f = Math.sin(p.h) * (w.x - p.x) + Math.cos(p.h) * (w.z - p.z);
    if (p.boosting && f > 0 && w.hurt <= 0) {
      w.hp--; w.hurt = 3; p.v *= 0.3; s.events.push({ e: 'wormhit', p: p.id, x: w.x, z: w.z });
      if (w.hp <= 0) { for (let i = 0; i < 4; i++) dropLoot(s, w.x + (rand(s) - 0.5) * 70, w.z + (rand(s) - 0.5) * 70, { yildiz: 3 }, null); p.gold += 250; p.stats.worms++; s.events.push({ e: 'wormdead', p: p.id, x: w.x, z: w.z }); s.worm = null; return; }
    } else if (p.id === w.target && w.hurt <= 0 && !safe && p.immune <= 0) {
      const n = spill(s, p, RULES.wormBite * (1 - p.d.armor)); p.stun = 1.8; p.immune = 8; s.events.push({ e: 'wormbite', p: p.id, n, x: w.x, z: w.z }); s.worm = null; return;
    }
  }
}

function storms(s, dt) {
  for (const st of s.storms) { st.life -= dt; st.x += st.vx * dt; st.z += st.vz * dt; st.r = RULES.stormR * clamp(Math.min(st.life / 8, (RULES.stormLife - st.life) / 8), 0.05, 1); }
  s.storms = s.storms.filter(st => st.life > 0);
  if ((s.timers.storm -= dt) > 0) return; s.timers.storm = RULES.stormEvery;
  const a = rand(s) * Math.PI * 2, b = a + Math.PI + (rand(s) - 0.5);
  s.storms.push({ id: s.nextId++, x: Math.sin(a) * 600, z: Math.cos(a) * 600, vx: Math.sin(b) * 11, vz: Math.cos(b) * 11, r: 10, life: RULES.stormLife });
  s.events.push({ e: 'storm' });
}

export function ranking(s) { return [...s.players].sort((a, b) => b.worth - a.worth); }
export function awards(s) {
  const top = (k, ad, birim) => { const p = [...s.players].sort((a, b) => b.stats[k] - a.stats[k])[0]; return p && p.stats[k] > 0 ? { k, ad, id: p.id, n: Math.round(p.stats[k]), birim } : null; };
  return [top('rams', 'Koçbaşı', 'tos'), top('stolen', 'Eşkıya', 'mal aşırdı'), top('contracts', 'İhale Kurdu', 'ihale'), top('stars', 'Yıldız Avcısı', 'yıldız taşı'),
    top('spilled', 'Delik Heybe', 'mal saçtı'), top('crafted', 'Usta Eller', 'üretim'), top('dist', 'Yol Yorgunu', 'adım'), top('worms', 'Solucan Belası', 'solucan')].filter(Boolean);
}
