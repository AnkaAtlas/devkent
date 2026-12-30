import test from 'node:test'; import assert from 'node:assert/strict';
import { createGame, createWorld, step, command } from '../shared/sim.js';
import { runBots, BOT_KINDS } from '../shared/ai.js';
import { play } from './denge.js';
import { TICK, SPECIES_IDS, LEVELS } from '../shared/config.js';

const mk = (seed, n = 4, duration = 1200, diff = 1) => { const s = createGame({ seed, duration, players: Array.from({ length: n }, (_, i) => ({ id: 'b' + i, name: 'B' + i, bot: true, diff, species: SPECIES_IDS[i % 4] })) }); return [s, createWorld(seed)]; };
const run = (s, w, sec, watch) => { for (let i = Math.round(sec / TICK); i > 0 && !s.over; i--) { runBots(s, w, TICK, command); step(s, w, TICK); watch?.(s.events); s.events.length = 0; } };
const finite = (o, path = '') => { for (const k in o) { const v = o[k]; if (typeof v === 'number') assert.ok(Number.isFinite(v), path + k + ' = ' + v); else if (v && typeof v === 'object') finite(v, path + k + '.'); } };

test('20 dakikalık tam oyun: çökmez, sayı bozulmaz, herkes şehir kurar', () => {
  const [s, w] = mk(11, 8); run(s, w, 1201); assert.ok(s.over); finite(s);
  for (const p of s.players) {
    assert.ok(p.tiles.filter(Boolean).length >= 10, p.id + ' yapı ' + p.tiles.filter(Boolean).length); assert.ok(p.level >= 4, p.id + ' seviye ' + p.level); assert.ok(p.gold >= 0);
    assert.equal(p.choices, null, 'yetenek seçilmiş olmalı'); assert.ok(BOT_KINDS[p.ai.kind]); assert.ok(p.stats.sold > 300); assert.ok(p.tiles.slice(LEVELS[p.level - 1].tiles).every(t => !t));
  }
  assert.ok(new Set(s.players.map(p => p.ai.kind)).size === 4, 'dört kişilik de sahnede');
});
test('kayıt/devam aynı sonucu verir', () => {
  const [s, w] = mk(4); run(s, w, 333); const c = JSON.parse(JSON.stringify(s)); assert.deepEqual(c, s, 'hafıza düz JSON');
  run(s, w, 200); run(c, createWorld(4), 200); assert.deepEqual(JSON.parse(JSON.stringify(c)), JSON.parse(JSON.stringify(s)));
});
test('ilk satış ve ilk yapı erken gelir, ihale ve göktaşı kovalanır', () => {
  const g = [2, 39, 76].map(seed => play({ seed, minutes: 12 })), P = g.flatMap(x => x.by);
  const med = k => P.map(b => b[k] ?? 1e9).sort((a, b) => a - b)[P.length >> 1];
  assert.ok(med('firstSell') <= 90, 'ilk satış ' + med('firstSell')); assert.ok(med('firstBuild') <= 90, 'ilk yapı ' + med('firstBuild'));
  assert.ok(P.some(b => b.stats.contracts > 0)); assert.ok(P.some(b => b.stats.stars > 0)); assert.ok(P.every(b => b.level >= 3));
  assert.ok(P.every(b => b.idle < 90), 'kentte oturup kalmasın');
});
test('insan yağmalanmaz: aynı kişiye ardı ardına yığılmazlar', () => {
  const s = createGame({ seed: 21, duration: 900, players: [{ id: 'i', name: 'İnsan' }, ...[1, 2, 3, 4, 5].map(i => ({ id: 'b' + i, name: 'B', bot: true, diff: 2 }))] }), w = createWorld(21), hit = [];
  const f = w.fields.find(q => q.good === 'demir'); s.players[0].x = f.x; s.players[0].z = f.z; s.players[0].cargo = { demir: 40 };
  run(s, w, 900, evs => { for (const e of evs) if (e.e === 'ram' && e.to === 'i') hit.push(s.t); if (Math.floor(s.t) % 60 === 0) s.players[0].cargo = { demir: 40 }; });
  assert.ok(hit.length <= 9, 'tos ' + hit.length); for (let i = 1; i < hit.length; i++) assert.ok(hit[i] - hit[i - 1] > 20, 'aralık ' + (hit[i] - hit[i - 1]));
});
test('bağlantısı kopan insan oynatılır, dönen insana karışılmaz', () => {
  const s = createGame({ seed: 8, players: [{ id: 'i', name: 'İnsan' }, { id: 'b', name: 'B', bot: true, diff: 0 }] }), w = createWorld(8), p = s.players[0];
  run(s, w, 60); assert.equal(p.stats.dist, 0); p.gone = true; run(s, w, 240); assert.ok(p.stats.sold > 0 && p.stats.built > 0);
  p.gone = false; p.goal = null; p.thr = 0; p.v = 0; const b = p.stats.built; run(s, w, 60); assert.equal(p.stats.built, b);
});
test('zor bot kolay bottan üstün', () => {
  let win = 0; for (const seed of [5, 16, 27, 38, 49, 60]) { const g = play({ seed, minutes: 10, diffs: [0, 2, 0, 2] }).by, w = g.reduce((a, b) => (b.worth > a.worth ? b : a)); if (w.diff === 2) win++; }
  assert.ok(win >= 4, `zor bot 6 oyunda ${win} kazandı`);
});
test('süre bütçesi: 8 bot, tik başına ortalama < 0.3 ms', () => {
  play({ seed: 3, minutes: 2 }); let best = 9; for (let i = 0; i < 3 && best > 0.3; i++) best = Math.min(best, play({ seed: 3 + i, minutes: 10, diffs: Array(8).fill(1) }).ms);
  assert.ok(best < 0.3, best.toFixed(3) + ' ms');
});
test('git komutu eski elle sürüşü unutur (varınca kendi kendine yürümez)', () => {
  const s = createGame({ seed: 5, players: [{ id: 'a', name: 'A' }] }), w = createWorld(5), a = s.players[0];
  command(s, w, 'a', { t: 'move', thr: -0.5, turn: 1 }); command(s, w, 'a', { t: 'goto', x: a.x + 60, z: a.z + 60 }); for (let i = 0; i < 600; i++) step(s, w, TICK);
  assert.equal(a.goal, null); assert.ok(Math.abs(a.v) < 0.5, 'hız ' + a.v);
});
