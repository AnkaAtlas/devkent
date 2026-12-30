// Oyunun hakemine bağlanmanın iki yolu: tarayıcının içi (tek başına) ya da sunucu (aynı Wi-Fi).
// İkisi de aynı yüzü gösterir: state, me, world, cmd(), update(dt), onEvents.
import { createGame, createWorld, step, command, ranking } from '/shared/sim.js';
import { TICK, PLAYER_COLORS, BOT_NAMES, SPECIES_IDS, LEVELS, BUILDING_IDS } from '/shared/config.js';
import { runBots } from '/shared/ai.js';

const KEY = 'ssehir.kayit';
const poses = s => { const o = {}; for (const p of s.players) o[p.id] = { x: p.x, z: p.z, h: p.h, v: p.v }; return { t: s.t, o }; };

class Base {
  snaps = []; rt = null; delay = 0.06; me = null; state = null; world = null; events = [];
  record() { this.snaps.push(poses(this.state)); if (this.snaps.length > 12) this.snaps.shift(); }
  // Çizim zamanı: son duruma göre küçük bir gecikmeyle akar, iki anlık görüntü arasını doldurur
  advance(dt) {
    const last = this.snaps.at(-1); if (!last) return; const want = last.t - this.delay;
    if (this.rt === null || Math.abs(want - this.rt) > 0.7) this.rt = want; else this.rt += dt + (want - this.rt) * Math.min(1, dt * 3);
    this.rt = Math.min(this.rt, last.t);
  }
  pose(id, out) {
    const S = this.snaps; let i = S.length - 1; if (i < 0) return null; while (i > 0 && S[i - 1].t >= this.rt) i--;
    const b = S[i].o[id], a = S[Math.max(0, i - 1)].o[id] || b; if (!b) return null;
    const span = S[i].t - S[Math.max(0, i - 1)].t, k = span > 0 ? Math.max(0, Math.min(1, (this.rt - S[i].t + span) / span)) : 1;
    let dh = b.h - a.h; if (dh > Math.PI) dh -= Math.PI * 2; if (dh < -Math.PI) dh += Math.PI * 2;
    out.x = a.x + (b.x - a.x) * k; out.z = a.z + (b.z - a.z) * k; out.h = a.h + dh * k; out.v = a.v + (b.v - a.v) * k; return out;
  }
  drain() { const e = this.events; this.events = []; return e; }
  player(id = this.me) { return this.state?.players.find(p => p.id === id); }
}

export class LocalHost extends Base {
  solo = true; paused = false; acc = 0; saveT = 0;
  constructor(state, me, { save = true } = {}) { super(); this.state = state; this.me = me; this.world = createWorld(state.seed); this.save = save; this.record(); }
  static fresh(o) {
    const seed = 1 + Math.floor(Math.random() * 1e6), free = PLAYER_COLORS.filter(c => c !== o.color), names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    const players = [{ id: 'ben', name: o.name || 'Gezgin', species: o.species, color: o.color }];
    for (let i = 0; i < o.bots; i++) players.push({ id: 'bot' + i, name: names[i], species: SPECIES_IDS[(seed + i) % 4], color: free[i], bot: true, diff: o.diff });
    return new LocalHost(createGame({ seed, duration: o.duration, players }), 'ben');
  }
  static menu() { // menü arkasında oynayan canlı sahne
    const seed = 1 + Math.floor(Math.random() * 1e6);
    const s = createGame({ seed, duration: 1e9, players: SPECIES_IDS.map((sp, i) => ({ id: 'm' + i, name: BOT_NAMES[i], species: sp, color: PLAYER_COLORS[i], bot: true, diff: 1 })) });
    const pool = BUILDING_IDS.filter(b => b !== 'kubbe');
    s.players.forEach((p, i) => { p.level = [5, 4, 6, 5][i]; p.gold = 4000; p.perks = ['uzunbacak'];
      for (let k = 0; k < LEVELS[p.level - 1].tiles; k++) if ((k * 7 + i) % 9) p.tiles[k] = { type: k % 3 === 0 ? 'ev' : pool[(k * 5 + i * 3) % pool.length], level: 1 + (k * 11 + i) % 3, acc: 0, off: false, on: false };
      if (i === 0) p.tiles[0] = { type: 'kubbe', level: 1, acc: 0, off: false, on: false }; });
    const h = new LocalHost(s, 'm0', { save: false }); for (const p of s.players) command(s, h.world, p.id, { t: 'toggle', tile: 1 }), command(s, h.world, p.id, { t: 'toggle', tile: 1 }); s.t = 190; h.snaps = []; h.record(); return h;
  }
  static saved() { try { const k = JSON.parse(localStorage.getItem(KEY)); if (!k?.state || k.state.over) return null; const me = k.state.players.find(p => p.id === k.me); return me && { name: me.name, t: k.state.t, duration: k.state.duration, rank: ranking(k.state).indexOf(me) + 1, raw: k }; } catch { return null; } }
  static resume() { const k = LocalHost.saved(); return k ? new LocalHost(k.raw.state, k.raw.me) : null; }
  store() { if (!this.save) return; try { if (this.state.over) localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify({ state: { ...this.state, events: [] }, me: this.me })); } catch { /* gizli sekme */ } }
  async cmd(c) { return command(this.state, this.world, this.me, c); }
  update(dt) {
    if (!this.paused && !this.state.over) {
      this.acc = Math.min(this.acc + dt, 0.25);
      while (this.acc >= TICK) { this.acc -= TICK; runBots(this.state, this.world, TICK, command); step(this.state, this.world, TICK); this.record(); if (this.state.over) break; }
      if (this.state.events.length) { this.events.push(...this.state.events); this.state.events = []; }
      if ((this.saveT += dt) > 8 || this.state.over) { this.saveT = 0; this.store(); }
      this.advance(dt);
    }
  }
  close() { if (!this.state.over) this.store(); }
}

// Sayfa yenilenirse aynı odaya dönebilmek için
const CKEY = 'ssehir.oda';
const remember = c => { try { c ? sessionStorage.setItem(CKEY, JSON.stringify(c)) : sessionStorage.removeItem(CKEY); } catch { /* gizli sekme */ } };
export const lastRoom = () => { try { return JSON.parse(sessionStorage.getItem(CKEY)); } catch { return null; } };

export class NetHost extends Base {
  solo = false; paused = false; delay = 0.16; n = 1; wait = new Map(); dead = false;
  constructor(cb, cred = null) { super(); this.cb = cb; this.cred = cred; this.queue = []; this.connect(); }
  connect() {
    const ws = this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => { if (this.cred) ws.send(JSON.stringify({ m: 'join', code: this.cred.code, token: this.cred.token })); for (const q of this.queue.splice(0)) ws.send(q); this.cb.online?.(); };
    ws.onmessage = e => this.recv(JSON.parse(e.data));
    ws.onclose = () => { for (const f of this.wait.values()) f({ err: 'Bağlantı koptu' }); this.wait.clear(); if (this.dead) return; this.cb.offline?.(!!this.cred); this.retry = setTimeout(() => this.connect(), 1500); };
  }
  send(o) { const m = JSON.stringify(o); if (this.ws.readyState === 1) this.ws.send(m); else if (o.m !== 'cmd') this.queue.push(m); }
  recv(d) {
    switch (d.m) {
      case 'me': this.cred = { code: d.code, token: d.token }; this.myId = d.id; remember(this.cred); return;
      case 'start': this.me = d.you; this.state = d.state; this.world = createWorld(d.state.seed); this.snaps = []; this.rt = null; this.events = []; this.record(); return this.cb.start();
      case 's': if (!this.world) return; this.state = d.s; this.record(); this.events.push(...d.ev); return;
      case 'r': this.wait.get(d.n)?.(d); this.wait.delete(d.n); return;
      case 'lobby': return this.cb.lobby(d.room);
      case 'rooms': return this.cb.rooms(d.rooms);
      case 'err': if (d.text === 'Oda bulunamadı' && this.cred) { this.forget(); this.cb.lost?.(); } return this.cb.err(d.text);
    }
  }
  cmd(c) { if (this.ws.readyState !== 1) return Promise.resolve({ err: 'Bağlantı yok' }); if (c.t === 'move') { this.send({ m: 'cmd', c }); return Promise.resolve({ ok: true }); } const n = this.n++; return new Promise(ok => { this.wait.set(n, ok); this.send({ m: 'cmd', n, c }); }); }
  forget() { this.cred = null; remember(null); }
  update(dt) { this.advance(dt); }
  close() { this.dead = true; this.forget(); clearTimeout(this.retry); this.send({ m: 'leave' }); this.ws.close(); }
}
