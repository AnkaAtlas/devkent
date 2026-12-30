import test from 'node:test'; import assert from 'node:assert/strict'; import WebSocket from 'ws'; import { listen } from '../server.js';
const cli = port => new Promise(ok => { const ws = new WebSocket(`ws://localhost:${port}/ws`), log = [], w = []; ws.on('message', d => { const m = JSON.parse(d); log.push(m); w.splice(0).forEach(f => f()); }); ws.on('open', () => ok({ ws, log, send: o => ws.send(JSON.stringify(o)), async until(f, ms = 6000) { const t = Date.now(); for (;;) { const i = log.findIndex(f); if (i >= 0) return log.splice(0, i + 1).at(-1); if (Date.now() - t > ms) throw new Error('beklenen mesaj gelmedi'); await Promise.race([new Promise(r => w.push(r)), new Promise(r => setTimeout(r, 200))]); } } })); });
test('oda kur, katıl, oyna, kop, geri dön', async () => {
  const srv = await listen(0), port = srv.address().port, a = await cli(port), b = await cli(port);
  a.send({ m: 'create', name: '<b>Ayşe</b>', species: 'yengec', color: '#ff6b4a', opts: { bots: 2, diff: 1, duration: 600 } }); const me = await a.until(m => m.m === 'me');
  b.send({ m: 'join', code: me.code, name: 'Ali', color: '#ff6b4a', species: '__proto__' }); const bm = await b.until(m => m.m === 'me'); const l = await a.until(m => m.m === 'lobby' && m.room.members.length === 2);
  assert.ok(!l.room.members[0].name.includes('<')); assert.notEqual(l.room.members[0].color, l.room.members[1].color); assert.equal(l.room.members[1].species, 'kaplumbaga'); assert.ok(!JSON.stringify(l).includes(me.token));
  b.send({ m: 'start' }); a.send({ m: 'start' }); const st = await a.until(m => m.m === 'start'); assert.equal(st.state.players.length, 4); await b.until(m => m.m === 'start');
  a.send({ m: 'cmd', n: 7, c: { t: 'build', tile: 1, type: 'ambar' } }); assert.ok((await a.until(m => m.m === 'r' && m.n === 7)).ok);
  a.send({ m: 'cmd', c: { t: 'goto', x: 0, z: 0 } }); a.ws.send('bozuk'); a.send({ m: 'cmd', c: null }); a.send(null);
  const s1 = await a.until(m => m.m === 's'); const s2 = await a.until(m => m.m === 's' && m.s.t > s1.s.t + 1); assert.ok(s2.s.t > 1);
  b.ws.close(); await a.until(m => m.m === 's' && m.s.players.find(p => p.id === bm.id).bot);
  const c = await cli(port); c.send({ m: 'join', code: me.code, token: bm.token }); const re = await c.until(m => m.m === 'start'); assert.equal(re.you, bm.id); assert.equal(re.state.players.find(p => p.id === bm.id).bot, false);
  const h = async p => (await fetch(`http://localhost:${port}${p}`)).status; assert.equal(await h('/shared/config.js'), 200); assert.equal(await h('/shared/..%2fserver.js'), 403); assert.equal(await h('/yok'), 404);
  a.ws.close(); c.ws.close(); srv.close(); setTimeout(() => process.exit(process.exitCode || 0), 100);
});
