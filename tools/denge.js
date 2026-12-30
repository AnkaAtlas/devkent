// Botları kafa kafaya oynatıp denge özeti çıkarır.
// node tools/denge.js [--n 24] [--dk 20] [--zorluk 1 | karisik | 0,2,1,1] [--kisi 4] [--tohum 1] [--json] [--iz]
// Deneme ayarı: --ayar '{"2":{"aggr":0.5}}' zorluk tablosunu yalnız bu koşu için değiştirir.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { pathToFileURL } from 'node:url';
import { createGame, createWorld, step, command, unitPrice } from '../shared/sim.js';
import { runBots, BOT_KINDS, BOT_DIFF } from '../shared/ai.js';
import { TICK, SPECIES_IDS, BUILDINGS, GOODS, PERK_IDS, buildCost } from '../shared/config.js';

export function play({ seed, minutes = 20, diffs = [1, 1, 1, 1], onTick }) {
  const n = diffs.length, rot = Math.imul(seed, 2654435761) >>> 7;
  const step1 = (rot >> 4) % 2 ? 1 : 3; // tür dizilişi tohumla döner; kişilik ve doğuş yeriyle eşleşip kalmasın
  const players = diffs.map((d, i) => ({ id: 'b' + i, name: 'Bot ' + i, bot: true, diff: diffs[(i + (rot >> 5)) % n], species: SPECIES_IDS[(i * step1 + rot) % 4] }));
  const s = createGame({ seed, duration: minutes * 60, players }), w = createWorld(seed);
  const by = Object.fromEntries(s.players.map(p => [p.id, { id: p.id, species: p.species, diff: p.diff, firstSell: null, firstBuild: null, lv: { 1: 0 }, inc: { sat: 0, ihale: 0, vergi: 0, yildiz: 0 }, built: {}, goods: {}, kubbe: 0, spilled: 0, worms: 0, idle: 0 }]));
  const curve = []; let ai = 0, max = 0, ticks = 0, bad = 0;
  const cmd = (st, wd, id, c) => { // satışları mal mal say
    const p = st.players.find(q => q.id === id), b = by[id], before = { ...p.cargo }, g0 = p.gold, town = p.town;
    const r = command(st, wd, id, c);
    if (r.err) { bad++; (play.errs ||= {})[c.t + ':' + r.err] = ((play.errs ||= {})[c.t + ':' + r.err] || 0) + 1; }
    if (r.ok && (c.t === 'sell' || c.t === 'contract')) { const gain = p.gold - g0; b.firstSell ??= st.t; b.inc[c.t === 'sell' ? 'sat' : 'ihale'] += gain;
      const g = Object.keys(before).find(k => (p.cargo[k] || 0) !== before[k]); if (g) { const o = b.goods[g] ||= [0, 0]; o[0] += before[g] - (p.cargo[g] || 0); o[1] += gain; if (c.t === 'sell' && (g === 'yildiz' || g === 'mucevher')) b.inc.yildiz += gain; } }
    if (r.ok && (c.t === 'build' || c.t === 'upgrade')) { if (c.t === 'build') b.firstBuild ??= st.t; const ty = p.tiles[c.tile].type, o = b.built[ty] ||= []; if (c.t === 'build') { o.push(Math.round(st.t)); if (ty === 'kubbe') b.kubbe++; } }
    if (r.ok && c.t === 'grow') b.lv[p.level] = st.t;
    return r;
  };
  while (!s.over) {
    const t0 = performance.now(); runBots(s, w, TICK, cmd); const e = performance.now() - t0; ai += e; if (e > max && ticks > 400) max = e; ticks++;
    for (const p of s.players) { by[p.id].inc.vergi += p.d.tax * TICK; if (Math.abs(p.v) < 1 && p.field < 0 && p.meteor < 0 && p.stun <= 0) by[p.id].idle += TICK; }
    step(s, w, TICK); onTick?.(s, w, s.events); s.events.length = 0;
    if (Math.floor(s.t / 60) !== Math.floor((s.t - TICK) / 60)) curve.push(s.players.map(p => p.worth));
  }
  for (const p of s.players) Object.assign(by[p.id], { worth: p.worth, level: p.level, kind: p.ai.kind, line: p.ai.line, stats: p.stats, perks: p.perks, stuck: p.ai.stuck, tiles: p.tiles.filter(Boolean).map(t => t.type + t.level) });
  return { seed, by: Object.values(by), curve, ms: ai / ticks, max, bad, errs: play.errs };
}

const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), med = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1] ?? 0; };
const dk = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
export function summary(games, minutes) {
  const out = [], P = games.flatMap(g => g.by), win = g => g.by.reduce((a, b) => (b.worth > a.worth ? b : a)), W = games.map(win);
  out.push(`${games.length} oyun x ${minutes} dk, ${games[0].by.length} bot`);
  out.push('servet (son/ortanca/ilk): ' + [2, 5, 8, 10, 12, 15, 18, 20, 30].filter(m => m <= minutes).map(m => { const c = games.map(g => [...(g.curve[m - 1] || g.by.map(b => b.worth))].sort((a, b) => a - b)); return `${m}dk ${Math.round(avg(c.map(x => x[0])))}/${Math.round(avg(c.map(x => x[x.length >> 1])))}/${Math.round(avg(c.map(x => x.at(-1))))}`; }).join(' · '));
  const ratio = games.map(g => { const v = g.by.map(b => b.worth); return Math.max(...v) / Math.min(...v); });
  out.push(`lider/sonuncu: ortanca ${med(ratio).toFixed(2)}, en çok ${Math.max(...ratio).toFixed(2)}, 1.5-4 içinde %${Math.round(100 * ratio.filter(r => r >= 1.5 && r <= 4).length / ratio.length)}`);
  out.push(`ilk satış ${Math.round(med(P.map(b => b.firstSell ?? 999)))} sn (en geç ${Math.round(Math.max(...P.map(b => b.firstSell ?? 9999)))}), ilk yapı ${Math.round(med(P.map(b => b.firstBuild ?? 999)))} sn`);
  out.push('seviye (ortanca · en iyi oyuncu · ulaşan): ' + [2, 3, 4, 5, 6, 7].map(l => { const v = P.filter(b => b.lv[l]).map(b => b.lv[l]); const w = W.filter(b => b.lv[l]).map(b => b.lv[l]); return `S${l} ${v.length ? dk(med(v)) : '-'}·${w.length ? dk(med(w)) : '-'}·%${Math.round(100 * v.length / P.length)}`; }).join('  '));
  const I = k => P.reduce((s, b) => s + b.inc[k], 0), all = I('sat') + I('ihale') + I('vergi');
  out.push(`gelir/dk ${Math.round(all / P.length / minutes)}; pay: ihale %${(100 * I('ihale') / all).toFixed(1)}, göktaşı(yıldız+mücevher) %${(100 * I('yildiz') / all).toFixed(1)}, vergi %${(100 * I('vergi') / all).toFixed(1)}`);
  const S = k => (P.reduce((s, b) => s + b.stats[k], 0) / games.length).toFixed(1);
  out.push(`oyun başına: tos ${S('rams')}, ihale ${S('contracts')}, yıldız ${S('stars')}, saçılan ${S('spilled')}, aşırılan ${S('stolen')}, solucan ${S('worms')}, kubbe ${(P.reduce((s, b) => s + b.kubbe, 0) / games.length).toFixed(1)}, takılma ${(P.reduce((s, b) => s + b.stuck, 0) / games.length).toFixed(1)}, bekleme %${Math.round(100 * avg(P.map(b => b.idle)) / minutes / 60)}`);
  const table = (ad, key, ids) => out.push(ad + ': ' + ids.map(k => { const q = P.filter(b => key(b) === k), w = W.filter(b => key(b) === k).length; return `${k} n${q.length} kazanma %${q.length ? Math.round(100 * w / q.length) : 0} servet ${Math.round(avg(q.map(b => b.worth)))}`; }).join(' · '));
  table('tür', b => b.species, SPECIES_IDS); table('kişilik', b => b.kind, Object.keys(BOT_KINDS)); table('hat', b => b.line, [...new Set(P.map(b => b.line))]);
  if (new Set(P.map(b => b.diff)).size > 1) table('zorluk', b => b.diff, [0, 1, 2].filter(d => P.some(b => b.diff === d)));
  out.push('mal: ' + Object.keys(GOODS).map(g => { const q = P.reduce((s, b) => s + (b.goods[g]?.[0] || 0), 0), v = P.reduce((s, b) => s + (b.goods[g]?.[1] || 0), 0); return `${g} ${Math.round(q / P.length)}ad ort ${q ? (v / q).toFixed(0) : '-'}`; }).join(' · '));
  out.push('yapı (oyuncu başına adet · ilk): ' + Object.keys(BUILDINGS).map(t => { const a = P.flatMap(b => b.built[t] || []), f = P.filter(b => b.built[t]).map(b => b.built[t][0]); return `${t} ${(a.length / P.length).toFixed(2)}·${f.length ? dk(med(f)) : '-'}`; }).join('  '));
  out.push('yetenek (alanların göreli serveti): ' + PERK_IDS.map(k => { const q = games.flatMap(g => { const m = avg(g.by.map(b => b.worth)); return g.by.filter(b => b.perks.includes(k)).map(b => b.worth / m); }); return `${k} ${q.length}:${avg(q).toFixed(2)}`; }).join(' '));
  out.push(`yapay zekâ: tik başına ${avg(games.map(g => g.ms)).toFixed(3)} ms (en uzun ${Math.max(...games.map(g => g.max)).toFixed(1)} ms), reddedilen komut ${avg(games.map(g => g.bad)).toFixed(1)}`);
  return out.join('\n');
}

// Zincirlerin kâğıt üstü kârı: toplanan bir ham maldan ele geçen altın ve atölyenin geri dönüş süresi
export function chains() {
  const maker = {}, rows = []; for (const k in BUILDINGS) if (BUILDINGS[k].recipe) maker[BUILDINGS[k].recipe.out] = BUILDINGS[k].recipe;
  const raws = g => (maker[g] ? Object.entries(maker[g].in).reduce((s, [h, n]) => s + raws(h) * n, 0) : 1);
  const mean = g => (maker[g] ? Object.entries(maker[g].in).reduce((s, [h, n]) => s + mean(h) * n, 0) : GOODS[g].price); // işlenmeden satılsaydı
  for (const k in BUILDINGS) { const r = BUILDINGS[k].recipe; if (!r) continue; const g = r.out, inp = Object.entries(r.in).reduce((s, [h, n]) => s + GOODS[h].price * n, 0), gain = (GOODS[g].price - inp) * r.rate * 60;
    rows.push(`${k}: ham başına ${(GOODS[g].price / raws(g)).toFixed(1)} (işlenmemişi ${(mean(g) / raws(g)).toFixed(1)}), tam yükte +${gain.toFixed(0)}/dk, geri dönüş ${(buildCost(k, 1) / gain * 60).toFixed(0)} sn`); }
  return rows.join('\n');
}

if (!isMainThread && workerData?.denge) { for (const k in workerData.ayar || {}) Object.assign(BOT_DIFF[k], workerData.ayar[k]); parentPort.on('message', o => { try { parentPort.postMessage(play(o)); } catch (e) { parentPort.postMessage({ hata: `tohum ${o.seed}: ${e.stack}` }); } }); }
else if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
  const n = +arg('n', 24), minutes = +arg('dk', 20), size = +arg('kisi', 4), z = arg('zorluk', '1'), first = +arg('tohum', 1);
  const diffs = Array.from({ length: size }, (_, i) => (z === 'karisik' ? [0, 2, 1, 2, 0, 1][i % 6] : z.includes(',') ? +z.split(',')[i % z.split(',').length] : +z));
  if (process.argv.includes('--iz')) { console.log(JSON.stringify(play({ seed: first, minutes, diffs }), null, 1)); process.exit(); }
  const jobs = Array.from({ length: n }, (_, i) => ({ seed: first + i * 37, minutes, diffs })), res = [];
  await Promise.all(Array.from({ length: Math.min(n, Math.max(1, cpus().length - 2)) }, () => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { denge: true, ayar: JSON.parse(arg('ayar', '{}')) } });
    const next = () => { const j = jobs.shift(); if (j) w.postMessage(j); else { w.terminate(); ok(); } };
    w.on('message', r => { if (r.hata) console.error(r.hata); else res.push(r); next(); }); w.on('error', no); next();
  })));
  if (process.argv.includes('--json')) console.log(JSON.stringify(res)); else { console.log(chains()); console.log(summary(res, minutes)); }
}
