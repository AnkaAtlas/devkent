// Statik dosyalar + aynı Wi-Fi için oda sunucusu. Oyunun hakemi burasıdır.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url'; import { WebSocketServer } from 'ws';
import { createGame, createWorld, step, command } from './shared/sim.js';
import { TICK, SPECIES, PLAYER_COLORS, BOT_NAMES, SPECIES_IDS } from './shared/config.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const MOUNT = [['/shared/', 'shared'], ['/three/addons/', 'node_modules/three/examples/jsm'], ['/three/', 'node_modules/three/build'], ['/', 'client']];

export function serveFile(req, res) {
  let url; try { url = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (url.endsWith('/')) url += 'index.html';
  const [pre, dir] = MOUNT.find(([p]) => url.startsWith(p)), base = path.join(ROOT, dir), file = path.join(base, url.slice(pre.length));
  if (!file.startsWith(base + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (e, buf) => {
    if (e) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Bulunamadı'); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': pre.startsWith('/three') ? 'max-age=86400' : 'no-cache' }).end(buf);
  });
}

const rooms = new Map();
const clean = (v, n = 16) => String(v ?? '').replace(/[<>&"'\u0000-\u001f]/g, '').trim().slice(0, n);
const send = (ws, o) => { if (ws?.readyState === 1) ws.send(typeof o === 'string' ? o : JSON.stringify(o)); };
const cast = (r, o) => { const m = JSON.stringify(o); for (const u of r.members) send(u.ws, m); };
const lobby = r => ({ m: 'lobby', room: { code: r.code, host: r.host, opts: r.opts, running: !!r.game, members: r.members.map(u => ({ id: u.id, name: u.name, species: u.species, color: u.color, on: !!u.ws })) } });
const list = () => ({ m: 'rooms', rooms: [...rooms.values()].map(r => ({ code: r.code, name: r.members.find(u => u.id === r.host)?.name || '?', n: r.members.length, running: !!r.game })) });
const opts = o => ({ duration: [600, 900, 1200, 1800, 2700].includes(o?.duration) ? o.duration : 1200, bots: Math.max(0, Math.min(7, Math.floor(o?.bots ?? 3) || 0)), diff: [0, 1, 2].includes(o?.diff) ? o.diff : 1 });

let runBots = () => {};
function person(ws, c) {
  return { id: 'p' + crypto.randomBytes(3).toString('hex'), token: crypto.randomBytes(9).toString('hex'), ws, name: clean(c.name) || 'Gezgin', species: Object.hasOwn(SPECIES, c.species) ? c.species : 'kaplumbaga', color: PLAYER_COLORS.includes(c.color) ? c.color : PLAYER_COLORS[0] };
}
function freeColor(r, u) { const used = r.members.filter(m => m !== u).map(m => m.color); if (used.includes(u.color)) u.color = PLAYER_COLORS.find(c => !used.includes(c)) || u.color; }
function start(r) {
  const seed = 1 + crypto.randomInt(1e6), used = r.members.map(u => u.color), free = PLAYER_COLORS.filter(c => !used.includes(c)), names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
  const players = r.members.map(u => ({ id: u.id, name: u.name, species: u.species, color: u.color }));
  for (let i = 0; i < r.opts.bots && players.length < 8; i++) players.push({ id: 'bot' + i, name: names[i], species: SPECIES_IDS[(i + seed) % 4], color: free[i], bot: true, diff: r.opts.diff });
  r.world = createWorld(seed); r.game = createGame({ seed, duration: r.opts.duration, players }); r.last = performance.now(); r.n = 0;
  for (const u of r.members) send(u.ws, { m: 'start', you: u.id, state: r.game });
  r.timer = setInterval(() => tick(r), TICK * 1000);
}
function tick(r) {
  const now = performance.now(); let k = Math.min(5, Math.floor((now - r.last) / (TICK * 1000)));
  if (now - r.last > 1000) r.last = now - TICK * 1000 * k; // uyuyan bilgisayar: farkı atla
  try { while (k-- > 0) { r.last += TICK * 1000; runBots(r.game, r.world, TICK, command); step(r.game, r.world, TICK); r.n++; } }
  catch (e) { console.error('Oyun hatası', e); }
  if (r.n >= 2 || r.game.over) { r.n = 0; const ev = r.game.events; r.game.events = []; cast(r, { m: 's', s: r.game, ev }); }
  if (r.game.over) { clearInterval(r.timer); r.game = null; r.members = r.members.filter(u => u.ws); if (!r.members.length) rooms.delete(r.code); else { if (!r.members.some(u => u.id === r.host)) r.host = r.members[0].id; cast(r, lobby(r)); } }
}
function drop(ws) {
  const r = ws.room, u = ws.user; ws.room = ws.user = null; if (!r || !u || u.ws !== ws) return;
  u.ws = null;
  if (r.game) { const p = r.game.players.find(q => q.id === u.id); if (p) { p.bot = true; p.gone = true; } }
  else r.members = r.members.filter(m => m !== u);
  if (r.members.every(m => !m.ws)) { setTimeout(() => { if (r.members.every(m => !m.ws)) { clearInterval(r.timer); rooms.delete(r.code); } }, r.game ? 90000 : 0); return; }
  if (u.id === r.host) r.host = r.members.find(m => m.ws).id;
  cast(r, lobby(r));
}
function onMsg(ws, d) {
  let c; try { c = JSON.parse(d); } catch { return; } if (!c || typeof c !== 'object') return;
  const r = ws.room, u = ws.user;
  switch (c.m) {
    case 'list': return send(ws, list());
    case 'create': { if (r) drop(ws); if (rooms.size >= 20) return send(ws, { m: 'err', text: 'Sunucu dolu' }); let code; do code = String(crypto.randomInt(1000, 10000)); while (rooms.has(code)); const n = person(ws, c), room = { code, host: n.id, opts: opts(c.opts), members: [n], game: null }; rooms.set(code, room); ws.room = room; ws.user = n; send(ws, { m: 'me', id: n.id, token: n.token, code }); return cast(room, lobby(room)); }
    case 'join': {
      if (r) drop(ws); const room = rooms.get(String(c.code)); if (!room) return send(ws, { m: 'err', text: 'Oda bulunamadı' });
      const old = c.token && room.members.find(m => m.token === c.token);
      if (old) { old.ws?.close(); old.ws = ws; ws.room = room; ws.user = old; send(ws, { m: 'me', id: old.id, token: old.token, code: room.code }); if (room.game) { const p = room.game.players.find(q => q.id === old.id); p.bot = p.gone = false; command(room.game, room.world, p.id, { t: 'stop' }); send(ws, { m: 'start', you: old.id, state: room.game }); } return cast(room, lobby(room)); }
      if (room.game) return send(ws, { m: 'err', text: 'Bu odada oyun başladı' }); if (room.members.length >= 8) return send(ws, { m: 'err', text: 'Oda dolu' });
      const n = person(ws, c); room.members.push(n); freeColor(room, n); ws.room = room; ws.user = n; send(ws, { m: 'me', id: n.id, token: n.token, code: room.code }); return cast(room, lobby(room)); }
    case 'profile': { if (!r || r.game) return; const n = person(ws, c); Object.assign(u, { name: n.name, species: n.species, color: n.color }); freeColor(r, u); return cast(r, lobby(r)); }
    case 'opts': if (r && !r.game && u.id === r.host) { r.opts = opts(c.opts); cast(r, lobby(r)); } return;
    case 'start': if (r && !r.game && u.id === r.host) start(r); return;
    case 'leave': return drop(ws);
    case 'cmd': { if (!r?.game || !c.c || typeof c.c !== 'object') return; const a = command(r.game, r.world, u.id, c.c); if (c.n) send(ws, { m: 'r', n: c.n, ...a }); return; }
  }
}

export async function listen(port) {
  try { ({ runBots } = await import('./shared/ai.js')); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }
  const srv = http.createServer((req, res) => {
    if (req.url === '/api/adres') { res.writeHead(200, { 'content-type': MIME['.json'] }).end(JSON.stringify(addresses(srv.address().port))); return; }
    serveFile(req, res);
  });
  const wss = new WebSocketServer({ server: srv, path: '/ws', maxPayload: 16384 });
  wss.on('connection', ws => { ws.live = true; ws.on('pong', () => { ws.live = true; }); ws.on('message', d => { try { onMsg(ws, d); } catch (e) { console.error(e); } }); ws.on('close', () => drop(ws)); ws.on('error', () => {}); });
  setInterval(() => { for (const ws of wss.clients) { if (!ws.live) ws.terminate(); else { ws.live = false; ws.ping(); } } }, 15000).unref();
  wss.on('error', () => {});
  await new Promise((ok, no) => { srv.once('error', no); srv.listen(port, ok); }); return srv;
}
const addresses = port => Object.values(os.networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254')).map(i => `http://${i.address}:${port}`);

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let port = Number(process.env.PORT) || 4600, srv;
  for (let i = 0; !srv; i++) try { srv = await listen(port); } catch (e) { if (e.code !== 'EADDRINUSE' || i > 15) throw e; port++; }
  console.log(`\n  DEVKENT hazır\n\n  Bu bilgisayar : http://localhost:${port}`); addresses(port).forEach(a => console.log(`  Aynı Wi-Fi    : ${a}`)); console.log('\n  Kapatmak için bu pencereyi kapat.\n');
  if (process.argv.includes('--ac')) import('node:child_process').then(c => c.exec(`start "" http://localhost:${port}`));
}
