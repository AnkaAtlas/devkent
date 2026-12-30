import * as THREE from 'three';
import { LocalHost, NetHost, lastRoom } from './host.js';
import { createBeast, beastIcon } from './creatures.js';
import { createCity, buildingIcon } from './buildings.js';
import { createWorldView } from './worldview.js';
import { createFx } from './fx.js';
import { createUI } from './ui.js';
import { createAudio } from './audio.js';
import { LEVELS, tilePos, RULES, GOODS } from '/shared/config.js';
import { ranking, leader, meteorVisible } from '/shared/sim.js';

const $ = id => document.getElementById(id), canvas = $('c');
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), damp = (r, dt) => 1 - Math.exp(-r * dt);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// ---- ayarlar ----
const SKEY = 'ssehir.ayar', settings = { quality: 1, master: 0.8, music: 0.6, sfx: 0.8 };
try { Object.assign(settings, JSON.parse(localStorage.getItem(SKEY)) || {}); } catch { /* yok */ }

const renderer = new THREE.WebGLRenderer({ canvas, antialias: settings.quality > 0, powerPreference: 'high-performance' });
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.5, 3000), ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
const audio = createAudio(); audio.setVolume(settings);
let resScale = 1;
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, [0.8, 1.25, 2][settings.quality]) * resScale);
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); if (camera.view?.enabled) viewShift();
}
addEventListener('resize', resize); resize();

// ---- sahne ----
let host = null, net = null, view = null, fx = null, actors = new Map(), screen = 'menu', room = null;
let mode = 'gez', placing = null, moving = null, selected = -1, hover = -1, overShown = false;
const cam = { yaw: 0, pitch: 0.42, zoom: 1, byaw: 0, bpitch: 1.02, bzoom: 1, idle: 9, pos: new THREE.Vector3(), look: new THREE.Vector3(), snap: true, shake: 0, off: 0, sx: 0, sz: 6, syaw: 0, spitch: 0 };

function setHost(h) {
  dropActors(); if (host && host !== h && host !== net) host.close();
  host = h; mode = 'gez'; placing = moving = null; selected = hover = -1; overShown = false; cam.snap = true; cam.zoom = 1; keys.clear(); lastMove = ''; Object.assign(cue, { tick: 0, lead: null, leadT: 0 }); cue.warn.clear(); cue.fall.clear();
  if (!view || view.seed !== h.world.seed) { fx?.dispose(); view?.dispose(); view = createWorldView(scene, renderer, h.world, settings.quality); view.seed = h.world.seed; }
  else fx?.dispose();
  fx = createFx(scene, view.heightAt); fx.setQuality?.(settings.quality);
  for (const p of h.state.players) actor(p);
  const me = h.player(); if (me) cam.yaw = me.h;
}
function actor(p) {
  const beast = createBeast({ species: p.species, color: p.color, level: p.level }), city = createCity(p.color);
  beast.deck.add(city.group); scene.add(beast.group);
  const a = { id: p.id, beast, city, level: p.level, x: p.x, z: p.z, h: p.h, v: 0, y: view.heightAt(p.x, p.z), honk: 0, bite: 0, near: 0, info: { x: 0, y: 0, z: 0, deckY: 0, radius: 0, color: p.color, h: 0, species: p.species, v: 0, boosting: false } };
  beast.onStep = (x, z, size) => { if (a.near > 420) return; fx.footstep(x, z, size, host.world.biomeAt(x, z)); audio.play('step', { gain: clamp(1 - a.near / 260, 0, 1) * (a.id === host.me ? 0.8 : 0.5), size }); if (a.id === host.me && mode === 'sokak') cam.shake = Math.max(cam.shake, 0.12); };
  actors.set(p.id, a); return a;
}
function dropActors() { for (const a of actors.values()) { scene.remove(a.beast.group); a.city.dispose(); a.beast.dispose(); } actors.clear(); }
const getBeast = id => actors.get(id)?.info || null;

// ---- arayüzün kullandığı kapı ----
const clearPick = () => { placing = moving = null; hover = -1; };
const api = {
  settings, icon: buildingIcon, beastIcon,
  setSetting(k, v) { settings[k] = v; try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch { /* yok */ } if (k === 'quality') { resScale = 1; resize(); view?.setQuality(v); fx?.setQuality?.(v); } else audio.setVolume(settings); },
  startSolo(o) { go('loading'); defer(() => { setHost(LocalHost.fresh(o)); go('game'); }); },
  savedSolo: () => LocalHost.saved(),
  resumeSolo() { const h = LocalHost.resume(); if (!h) return ui.toast('Kayıt bulunamadı', 'error'); go('loading'); defer(() => { setHost(h); go('game'); }); },
  net(msg) { netUp(); if (msg.m === 'leave') { room = null; net.forget(); } net.send(msg); },
  addresses: () => fetch('/api/adres').then(r => r.json()).catch(() => []),
  async cmd(c) { if (!host || screen !== 'game') return { err: 'Oyun yok' }; const r = await host.cmd(c); if (r.err && c.t !== 'move') audio.play('error', {}); return r; },
  setMode, select(i) { select(i ?? -1); }, placing(t) { moving = null; placing = t; if (t && mode !== 'insa') setMode('insa'); }, moving(i) { placing = null; moving = i; if (i !== null && mode !== 'insa') setMode('insa'); },
  pause(v) { if (host?.solo) host.paused = v; },
  exit() {
    if (host === net && net) { const back = overShown && room; if (!back) { net.close(); net = null; room = null; } setHost(LocalHost.menu()); if (back) return go('lobby', room); }
    else { if (net) { net.close(); net = null; room = null; } if (host?.save !== false) setHost(LocalHost.menu()); }
    go('menu');
  },
  goto(x, z, boost = false) { api.cmd({ t: 'goto', x, z, boost }); fx.marker(x, z); },
  move(m) { touch = m; }, sfx: n => audio.play(n, {}),
};
const ui = createUI($('ui'), api);
let touch = null;
const defer = f => setTimeout(() => { try { f(); } catch (e) { console.error(e); ui.toast('Dünya kurulamadı: ' + e.message, 'error'); go('menu'); } }, 60);
function go(name, data) { screen = name; ui.screen(name, data); if (name !== 'game') setMode('gez'); }
function netUp(cred) {
  if (net) return; net = new NetHost({
    start() { room = room || {}; go('loading'); defer(() => { setHost(net); go('game'); }); },
    lobby(r) { r.me = net?.myId; room = r; if (r.running || (host === net && (screen === 'end' || (host.state?.over && screen === 'game')))) return; go('lobby', r); },
    rooms(l) { if (screen === 'rooms' || screen === 'menu') go('rooms', l); },
    err: t => ui.toast(t, 'error'), offline(inRoom) { if (inRoom) ui.screen('offline'); else if (screen === 'rooms') ui.toast('Sunucuya ulaşılamıyor', 'error'); },
    online() { if (screen === 'game' && host === net) ui.screen('game'); }, lost() { room = null; if (host === net) setHost(LocalHost.menu()); go('menu'); },
  }, cred);
}
function setMode(m) {
  if (m === mode) return; mode = m; if (m !== 'insa') { clearPick(); select(-1); } if (m === 'insa') { cam.byaw = 0; }
  if (m === 'sokak') { const a = actors.get(host.me); cam.sx = 0; cam.syaw = 0; cam.spitch = 0.05; if (a) cam.sz = -(LEVELS[a.level - 1].shellR - 1.6); else mode = 'gez'; canvas.requestPointerLock?.()?.catch?.(() => {}); } else if (document.pointerLockElement) document.exitPointerLock();
}
function select(i) { if (i === selected) return; selected = i; ui.selectTile(i < 0 ? null : i); }

// ---- girdi ----
const keys = new Set(); let lastMove = '', drag = null; const touches = new Map(); let pinch = 0;
const inGame = () => screen === 'game' && host?.state && !host.state.over;
addEventListener('keydown', e => {
  audio.unlock(); if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if (screen === 'game' && (e.code === 'Tab' || e.code === 'Space')) e.preventDefault(); if (e.repeat) return;
  if (inGame() && e.code === 'Escape' && (placing || moving !== null)) { clearPick(); return; }
  if (inGame() && e.code === 'Escape' && mode === 'sokak') return setMode('gez');
  if (ui.key?.(e.code)) { e.preventDefault(); return; }
  if (!inGame()) return;
  if (e.code === 'KeyF') return setMode(mode === 'sokak' ? 'gez' : 'sokak'); if (e.code === 'KeyH') return void api.cmd({ t: 'honk' });
  if (e.code === 'KeyX') { fx.clearMarker(); return void api.cmd({ t: 'stop' }); }
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && mode === 'sokak' && locked) setMode('gez'); locked = !!document.pointerLockElement; }); let locked = false;
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => { audio.unlock(); canvas.setPointerCapture?.(e.pointerId); touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = touches.size === 1 ? { x: e.clientX, y: e.clientY, moved: 0, b: e.button, t: performance.now() } : null; pinch = 0; if (document.activeElement !== canvas) document.activeElement?.blur?.(); });
canvas.addEventListener('pointermove', e => {
  if (locked) return look(e.movementX, e.movementY);
  const t = touches.get(e.pointerId); ptr.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); if (!t) return;
  const dx = e.clientX - t.x, dy = e.clientY - t.y; t.x = e.clientX; t.y = e.clientY;
  if (touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) zoom(pinch / d); pinch = d; return; }
  if (drag) { drag.moved += Math.abs(dx) + Math.abs(dy); if (drag.moved > 6) look(dx, dy); }
});
const up = e => { touches.delete(e.pointerId); if (drag && drag.moved <= 6 && e.type === 'pointerup' && drag.b === 0) { ptr.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); click(e.shiftKey, performance.now()); } else if (drag && drag.moved <= 6 && drag.b === 2) { clearPick(); select(-1); } drag = null; };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -200, 200) * 0.0012)); }, { passive: false });
function zoom(f) { if (mode === 'insa') cam.bzoom = clamp(cam.bzoom * f, 0.45, 1.6); else if (mode === 'gez') cam.zoom = clamp(cam.zoom * f, 0.45, 2.6); }
function look(dx, dy) {
  if (mode === 'sokak') { cam.syaw -= dx * 0.0032; cam.spitch = clamp(cam.spitch - dy * 0.0032, -1.2, 1.2); }
  else if (mode === 'insa') { cam.byaw -= dx * 0.005; cam.bpitch = clamp(cam.bpitch + dy * 0.004, 0.45, 1.45); }
  else { cam.yaw -= dx * 0.005; cam.pitch = clamp(cam.pitch + dy * 0.0035, 0.1, 1.35); cam.idle = 0; }
}
let lastClick = 0;
function pickTile() { ray.setFromCamera(ptr, camera); return actors.get(host.me)?.city.pick(ray) ?? -1; }
function click(shift, now) {
  if (!inGame() || mode === 'sokak') return; const me = host.player(), i = pickTile(), open = i >= 0 && i < LEVELS[me.level - 1].tiles;
  if (placing) { if (open && !me.tiles[i]) { const type = placing; api.cmd({ t: 'build', tile: i, type }).then(r => { if (r.err) ui.toast(r.err, 'error'); else if (!shift && !(host.player().gold >= 0 && type === 'ev')) clearPick(); }); } else if (!open) clearPick(); return; }
  if (moving !== null) { if (open && i !== moving) { const a = moving; api.cmd({ t: 'swap', a, b: i }).then(r => r.err && ui.toast(r.err, 'error')); } clearPick(); select(-1); return; }
  if (open) { audio.play('click', {}); return select(i); }
  if (selected >= 0) select(-1); if (mode === 'insa') return;
  const g = view.pickGround(ray); if (!g) return; const dbl = now - lastClick < 350; lastClick = now; api.goto(g.x, g.z, shift || dbl);
}

function controls(dt) {
  if (!inGame()) return; let thr = 0, turn = 0, boost = false; const k = (...c) => c.some(q => keys.has(q));
  if (mode === 'sokak') { walk(dt, k); return; }
  if (k('KeyW', 'ArrowUp')) thr = 1; if (k('KeyS', 'ArrowDown')) thr -= thr ? 1 : 0.5; if (k('KeyA', 'ArrowLeft')) turn += 1; if (k('KeyD', 'ArrowRight')) turn -= 1; if (k('ShiftLeft', 'ShiftRight', 'Space')) boost = true;
  if (touch) { thr = thr || touch.thr || 0; turn = turn || touch.turn || 0; boost = boost || !!touch.boost; }
  if (turn && !thr) thr = 0.35;
  const me = host.player();
  if (!thr && !turn && me.goal) { if (boost !== !!me.boost && boost !== wantBoost) { wantBoost = boost; api.cmd({ t: 'goto', ...me.goal, boost }); } return; }
  const m = `${thr.toFixed(2)}|${turn.toFixed(2)}|${boost}`; if (m !== lastMove) { lastMove = m; host.cmd({ t: 'move', thr, turn, boost }); if (thr || turn) fx.clearMarker(); }
}
let wantBoost = null;
function walk(dt, k) { // şehrin sokaklarında yaya gezinti
  let f = 0, s = 0; if (k('KeyW', 'ArrowUp')) f++; if (k('KeyS', 'ArrowDown')) f--; if (k('KeyA', 'ArrowLeft')) s++; if (k('KeyD', 'ArrowRight')) s--;
  const v = (k('ShiftLeft', 'ShiftRight') ? 15 : 8) * dt, me = host.player(), sn = Math.sin(cam.syaw), cs = Math.cos(cam.syaw);
  let x = cam.sx + (sn * f + cs * s) * v, z = cam.sz + (cs * f - sn * s) * v; const R = LEVELS[me.level - 1].shellR - 1.2, r = Math.hypot(x, z); if (r > R) { x *= R / r; z *= R / r; }
  for (let i = 0; i < LEVELS[me.level - 1].tiles; i++) { if (!me.tiles[i]) continue; const t = tilePos(i), dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz) || 0.01; if (d < 4) { x = t.x + dx / d * 4; z = t.z + dz / d * 4; } }
  cam.sx = x; cam.sz = z;
}

// ---- kamera ----
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler(0, 0, 0, 'YXZ');
function moveCamera(dt) {
  const id = screen === 'game' || screen === 'loading' || screen === 'offline' ? host.me : screen === 'end' && host.state ? leader(host.state).id : host.me, a = actors.get(id); if (!a) return;
  const shell = LEVELS[a.level - 1].shellR, showcase = screen !== 'game' && screen !== 'offline'; cam.idle += dt; let rate = 7;
  if (mode === 'sokak') {
    if (cam.off) { cam.off = 0; camera.clearViewOffset(); }
    a.beast.deck.updateWorldMatrix(true, false); const y = -0.0055 * (cam.sx * cam.sx + cam.sz * cam.sz);
    camera.position.set(cam.sx, y + 2.3, cam.sz).applyMatrix4(a.beast.deck.matrixWorld);
    a.beast.deck.getWorldQuaternion(q1); e1.set(cam.spitch, cam.syaw + Math.PI, 0); camera.quaternion.setFromEuler(e1).premultiply(q1); cam.snap = true; shake(dt); return;
  }
  const deckY = a.y + a.beast.deckY;
  if (showcase) { cam.yaw += dt * 0.09; v1.set(a.x, deckY - 1, a.z); const d = shell * 3.4 + 18; v2.set(Math.sin(cam.yaw), 0.42, Math.cos(cam.yaw)).multiplyScalar(d).add(v1); rate = 3;
    if (screen !== 'end') { const s = Math.min(1, camera.aspect / 1.6) * shell * 1.1; v1.x -= Math.cos(cam.yaw) * s; v1.z += Math.sin(cam.yaw) * s; } } // yaratık menünün sağında dursun
  else if (mode === 'insa') { const d = (shell * 2.35 + 14) * cam.bzoom, yaw = a.h + Math.PI + cam.byaw, cp = Math.cos(cam.bpitch); v1.set(a.x, deckY, a.z); v2.set(Math.sin(yaw) * cp, Math.sin(cam.bpitch), Math.cos(yaw) * cp).multiplyScalar(d).add(v1); rate = 9; }
  else {
    if (cam.idle > 1.6 && Math.abs(a.v) > 4) cam.yaw += wrap(a.h - cam.yaw) * damp(keys.size ? 1.5 : 0.7, dt);
    const d = (shell * 2.7 + 34) * cam.zoom * (a.info.boosting ? 1.1 : 1), cp = Math.cos(cam.pitch); v1.set(a.x, deckY + shell * 0.12, a.z);
    v2.set(-Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), -Math.cos(cam.yaw) * cp).multiplyScalar(d).add(v1);
  }
  if (v2.y < 95) for (const t of host.world.towns) { const dx = v2.x - t.x, dz = v2.z - t.z, r = Math.hypot(dx, dz) || 1; if (r < 48) { v2.x = t.x + dx / r * 48; v2.z = t.z + dz / r * 48; } } // kentin içine girme
  v2.y = Math.max(v2.y, view.heightAt(v2.x, v2.z) + 5); const k = cam.snap ? 1 : damp(rate, dt); cam.pos.lerp(v2, k); cam.look.lerp(v1, cam.snap ? 1 : damp(11, dt)); cam.snap = false;
  camera.position.copy(cam.pos); camera.lookAt(cam.look); shake(dt);
  const off = mode === 'insa' ? 0.17 : 0; if (Math.abs(cam.off - off) > 0.002) { cam.off = lerp(cam.off, off, damp(8, dt)); viewShift(); }
  const fov = a.info.boosting && screen === 'game' ? 57 : 50; if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = lerp(camera.fov, fov, damp(4, dt)); camera.updateProjectionMatrix(); }
}
// Yapı panelinin arkasında kalmasın diye görüntüyü yukarı kaydırır
function viewShift() { const w = innerWidth, h = innerHeight; if (cam.off < 0.003) camera.clearViewOffset(); else camera.setViewOffset(w, h, 0, cam.off * h, w, h); }
let time = 0;
function shake(dt) { if (cam.shake < 0.01) return; camera.position.x += Math.sin(time * 71) * cam.shake; camera.position.y += Math.sin(time * 83 + 1) * cam.shake; cam.shake *= Math.exp(-5 * dt); }

// ---- olaylar ----
function events() {
  const live = screen === 'game';
  for (const ev of host.drain()) {
    const a = actors.get(ev.p), b = actors.get(ev.to), me = host.me, mine = ev.p === me, src = Number.isFinite(ev.x) ? ev : a || actors.get(me), d = src ? Math.hypot(src.x - cam.look.x, src.z - cam.look.z) : 0;
    fx.event(ev, getBeast); if (live) { audio.event({ ...ev, species: a?.info.species }, mine || (ev.e === 'worm' && ev.to === me), d, { pan: panOf(src) }); ui.event(ev, host.state, me); }
    if (a) switch (ev.e) {
      case 'build': case 'upgrade': a.city.sync(host.player(a.id).tiles, a.level); a.city.popup(ev.tile); break;
      case 'craft': if (a.near < 260) a.city.craftPuff(ev.tile); break;
      case 'ram': a.beast.poke('ram'); b?.beast.poke('hit'); if (mine || ev.to === me) cam.shake = 2.2; break;
      case 'honk': a.beast.poke('honk'); a.honk = 1; break; case 'grow': a.beast.poke('grow'); break;
      case 'contract': case 'wormdead': a.beast.poke('happy'); break; case 'wormbite': a.beast.poke('hit'); if (mine) cam.shake = 2.5; break;
    }
    if (live) floats(ev, mine, a, b);
    if (ev.e === 'meteor') cam.shake = Math.max(cam.shake, clamp(2.5 - d / 160, 0, 2.5));
  }
}

const panOf = o => { if (!o) return 0; const dx = o.x - cam.look.x, dz = o.z - cam.look.z, e = camera.matrixWorld.elements; return clamp((dx * e[0] + dz * e[2]) / 200, -0.7, 0.7); };
// Olayı olmayan sesler: göktaşı uyarısı, düşüş ıslığı, son saniyeler, lider değişimi
const cue = { warn: new Set(), fall: new Set(), tick: 0, lead: null, leadT: 0 };
function cues(s, me) {
  for (const m of s.meteors) { if (m.hit) continue; const src = { gain: 1, pan: panOf(m) };
    if (!cue.warn.has(m.id) && meteorVisible(s, me, m)) { cue.warn.add(m.id); audio.play('meteorWarn', src); }
    if (!cue.fall.has(m.id) && m.land - s.t < 2.4) { cue.fall.add(m.id); src.gain = clamp(1 - Math.hypot(m.x - cam.look.x, m.z - cam.look.z) / 500, 0, 1); if (src.gain > 0) audio.play('meteorFall', src); } }
  const left = Math.ceil(s.duration - s.t); if (left <= 10 && left > 0 && left !== cue.tick) { cue.tick = left; audio.play('tick', {}); }
  const mine = leader(s) === me; if (cue.lead !== null && mine !== cue.lead && s.t - cue.leadT > 20) { if (mine) audio.play('leader', {}); cue.leadT = s.t; } cue.lead = mine;
}

// Yüzen yazılar: yalnız beni ilgilendirenler
function floats(ev, mine, a, b) {
  const up = (o, t, c) => o && fx.float(t, o.x, o.y + o.info.deckY + 14, o.z, c), toMe = ev.to === host.me;
  if (mine) switch (ev.e) {
    case 'sell': case 'contract': return up(a, `+${ev.gold.toLocaleString('tr-TR')} altın`, '#f5b83d');
    case 'loot': return up(a, `+${ev.n} mal`, '#9be8d8');
    case 'zipkin': return up(a, `+1 ${GOODS[ev.good].ad}`, '#9be8d8');
    case 'grow': return up(a, `Seviye ${ev.level}!`, '#fff1dc');
    case 'wormdead': return up(a, '+250 altın', '#f5b83d');
    case 'wormbite': return up(a, `-${ev.n} mal`, '#ff6b4a');
  }
  if (toMe && ev.e === 'zipkin') up(b, `-1 ${GOODS[ev.good].ad}`, '#ff6b4a');
  if (toMe && ev.e === 'ram') up(b, `-${ev.n} mal`, '#ff6b4a');
}

// ---- döngü ----
const pose = { x: 0, z: 0, h: 0, v: 0 }, labels = [], townLabels = [], extra = { mode, labels, townLabels, fps: 60 }, beastIn = { v: 0, turn: 0, boosting: false, stun: false, harvesting: false, honk: false };
const project = (o, x, y, z) => { v1.set(x, y, z).project(camera); o.vis = v1.z < 1 && Math.abs(v1.x) < 1.05 && Math.abs(v1.y) < 1.1; o.x = (v1.x + 1) / 2 * innerWidth; o.y = (1 - v1.y) / 2 * innerHeight; };
let last = performance.now(), hadGoal = false, slow = 0, fast = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; const dt = clamp(raw, 0.001, 0.1); time += dt;
  if (!host) return; controls(dt); host.update(dt); if (!host.state) return; const s = host.state, me = host.player(), pdt = host.paused ? 0 : dt;
  for (const p of s.players) {
    const a = actors.get(p.id) || actor(p); if (!host.pose(p.id, pose)) continue; const turn = pdt ? wrap(pose.h - a.h) / pdt : 0;
    a.x = pose.x; a.z = pose.z; a.h = pose.h; a.v = pose.v; a.near = Math.hypot(a.x - cam.look.x, a.z - cam.look.z);
    if (p.level !== a.level) { a.level = p.level; a.beast.setLevel(p.level); }
    const r = LEVELS[a.level - 1].shellR * 0.6, H = view.heightAt, y = (H(a.x, a.z) + H(a.x + r, a.z) + H(a.x - r, a.z) + H(a.x, a.z + r) + H(a.x, a.z - r)) / 5; a.y = cam.snap ? y : lerp(a.y, y, damp(6, dt));
    a.beast.group.position.set(a.x, a.y, a.z); a.beast.group.rotation.y = a.h; a.honk = Math.max(0, a.honk - dt);
    beastIn.v = pdt ? a.v : 0; beastIn.turn = clamp(turn, -2, 2); beastIn.boosting = p.boosting; beastIn.stun = p.stun > 0; beastIn.harvesting = (p.field >= 0 || p.meteor >= 0) && Math.abs(a.v) < 6; beastIn.honk = a.honk > 0;
    a.beast.update(pdt, beastIn, H); a.city.sync(p.tiles, a.level); a.city.setLod?.(a.near > (settings.quality ? 330 : 180)); a.city.update(pdt, view.night);
    Object.assign(a.info, { x: a.x, y: a.y, z: a.z, deckY: a.beast.deckY, radius: LEVELS[a.level - 1].shellR, h: a.h, v: a.v, boosting: p.boosting });
  }
  events(); moveCamera(dt); if (screen === 'game' && me && !me.goal && hadGoal) fx.clearMarker(); hadGoal = !!me?.goal;
  const mine = actors.get(host.me);
  if (screen === 'game' && mine && me) {
    const building = mode === 'insa'; mine.city.setGrid(building); mine.city.setSelected(moving ?? selected);
    if (building && (placing || moving !== null)) { hover = pickTile(); const n = LEVELS[me.level - 1].tiles, on = hover >= 0 && hover < n; const type = placing || me.tiles[moving]?.type; if (!type) clearPick(); else mine.city.setGhost(on ? hover : -1, type, on && (placing ? !me.tiles[hover] : true)); } else mine.city.setGhost(-1, null, true);
  }
  view.fade = mode === 'sokak' || screen !== 'game' || !mine ? 0 : Math.max(0, camera.position.distanceTo(cam.look) - LEVELS[mine.level - 1].shellR * 1.1);
  view.focus = mine ? { x: cam.look.x, z: cam.look.z } : null; view.beasts = actors;
  view.update(pdt || 0.0001, s.t, camera, s); fx.update(pdt, s, camera, getBeast, host.me);
  // etiketler
  labels.length = 0; if (screen === 'game') for (const a of actors.values()) if (a.id !== host.me) { const o = a.label ||= { id: a.id }; project(o, a.x, a.y + a.info.deckY + a.info.radius * 0.75 + 8, a.z); o.dist = a.near; labels.push(o); }
  townLabels.length = 0; if (screen === 'game') for (const t of host.world.towns) { const o = (t.label ||= { id: t.id }); project(o, t.x, view.heightAt(t.x, t.z) + 62, t.z); o.dist = Math.hypot(t.x - cam.look.x, t.z - cam.look.z); townLabels.push(o); }
  Object.assign(extra, { mode, placing, moving, selected, hover, night: view.night, solo: host.solo, paused: host.paused }); extra.fps = lerp(extra.fps, 1 / Math.max(raw, 0.001), 0.05);
  if (screen === 'game' && me) cues(s, me);
  if (screen === 'game' || screen === 'end') ui.update(s, host.me, host.world, extra);
  if (s.over && screen === 'game' && !overShown) { overShown = true; const win = ranking(s)[0].id === host.me; setMode('gez'); audio.play(win ? 'win' : 'lose', {}); setTimeout(() => { if (host.state === s || host.state?.over) go('end', { state: host.state, meId: host.me }); }, 1400); }
  if (mine && me) audio.update(dt, { night: view.night, biome: host.world.biomeAt(mine.x, mine.z), tension: screen !== 'game' ? 0 : clamp((s.duration - s.t < 60 ? 0.8 : 0) + (s.worm?.target === host.me ? 0.7 : 0) + (me.stun > 0 ? 0.3 : 0), 0, 1), speed: Math.abs(mine.v), boosting: me.boosting && screen === 'game', inTown: me.town >= 0 });
  renderer.render(scene, camera); quality(raw);
}
// Kare hızı düşerse çözünürlüğü kıs, rahatlarsa geri aç
function quality(raw) {
  if (raw > 0.2 || document.hidden) return; if (raw > 1 / 38) { slow += raw; fast = 0; } else { slow = Math.max(0, slow - raw * 0.5); fast += raw; }
  if (slow > 2.5 && resScale > 0.55) { resScale -= 0.15; slow = 0; resize(); } else if (fast > 25 && resScale < 1) { resScale = Math.min(1, resScale + 0.15); fast = 0; resize(); }
}

addEventListener('beforeunload', () => { if (host?.solo) host.close(); });
window.__oyun = { get host() { return host; }, get view() { return view; }, get fx() { return fx; }, actors, cam, api, camera, renderer, scene, ui, setMode, RULES, get mode() { return mode; } };
try { setHost(LocalHost.menu()); go('menu'); $('boot').remove(); requestAnimationFrame(frame); const c = lastRoom(); if (c) netUp(c); }
catch (e) { console.error(e); $('boot').textContent = 'Oyun açılamadı: ' + e.message; }
