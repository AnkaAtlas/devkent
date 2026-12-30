// Oyunun bütün sesi: uyarlanan makam müziği, efektler, ortam. Hepsi WebAudio ile üretilir, dosya yüklenmez.
// createAudio({ context, seed, log }) — context yalnız ölçüm/deneme içindir (OfflineAudioContext verilebilir).

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hz = m => 440 * 2 ** ((m - 69) / 12);
const mulberry = a => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ───────────────────────── Beste ─────────────────────────
// Ezgi "derece:süre" yazılır (derece 0 = karar sesi, 7 = tizi; süre sekizlik; r = sus). Aynı ezgi her diyarın kendi makamında çalınır.
const TONIC = 62; // re
const parse = s => s.split('|').map(b => b.trim().split(/\s+/).map(n => { const [d, l] = n.split(':'); return [d === 'r' ? null : +d, +l]; }));
const SECTIONS = {
  A: { mel: parse('4:3 5:1 4:2 3:2 | 2:2 3:1 2:1 1:4 | 1:2 2:1 3:1 4:2 3:2 | 2:1 1:1 0:6 | 4:3 5:1 4:2 7:2 | 6:2 5:1 6:1 4:4 | 3:2 4:1 3:1 2:2 1:2 | 2:1 1:1 0:6'), ch: 'TVSTTTST', e: 0.55 },
  B: { mel: parse('7:2 7:1 8:1 9:2 8:2 | 7:1 8:1 7:1 6:1 7:4 | 6:2 6:1 7:1 8:2 7:2 | 6:1 7:1 6:1 5:1 4:4 | 5:1 6:1 7:2 6:2 5:2 | 4:1 5:1 4:1 3:1 4:4 | 3:1 4:1 5:2 4:1 3:1 2:2 | 1:1 2:1 1:1 0:5'), ch: 'TTVTSTST', e: 0.7 },
  C: { mel: parse('r:2 4:6 | 3:1 4:1 5:2 4:4 | r:2 2:2 3:2 4:2 | 3:3 2:1 1:4 | r:2 7:6 | 6:1 5:1 6:2 4:4 | 3:2 2:2 1:2 2:2 | 0:8'), ch: 'TTTVTTVT', e: 0.28 },
  D: { mel: parse('0:1 4:1 4:1 3:1 4:1 5:1 4:2 | 0:1 4:1 4:1 3:1 2:1 3:1 2:2 | 1:1 3:1 3:1 2:1 3:1 4:1 3:2 | 2:1 3:1 2:1 1:1 0:4 | 7:1 6:1 5:1 6:1 5:1 4:1 5:2 | 6:1 5:1 4:1 5:1 4:1 3:1 4:2 | 5:1 4:1 3:1 4:1 3:1 2:1 3:1 1:1 | 2:1 1:1 0:6'), ch: 'TTSTSTST', e: 0.65 },
  I: { mel: null, ch: 'TT', e: 0.3 },
  ara: { mel: null, ch: 'TSVT', e: 0.45 },
};
const FORMS = [['A', 'B', 'A', 'D'], ['A', 'C', 'B', 'A'], ['A', 'D', 'C', 'A'], ['D', 'A', 'C', 'B'], ['A', 'C', 'D', 'B']];
// Makamlar yarım ses cinsinden; küsuratlar koma farklarıdır. ch: karar / güçlü yanı / yeden akorları (derece olarak)
const SCALES = {
  rast:    { n: [0, 2, 3.88, 5, 7, 9, 10],  ch: { T: [0, 2, 4], S: [3, 5, 7], V: [6, 8, 10] } },
  ussak:   { n: [0, 1.72, 3, 5, 7, 8, 10],  ch: { T: [0, 2, 4], S: [3, 5, 7], V: [6, 6, 10] } },
  hicaz:   { n: [0, 1.1, 3.9, 5, 7, 8, 10], ch: { T: [0, 2, 4], S: [3, 5, 7], V: [6, 8, 10] } },
  nikriz:  { n: [0, 2, 3, 6, 7, 9, 10],     ch: { T: [0, 2, 4], S: [1, 3, 5], V: [4, 6, 8] } },
  buselik: { n: [0, 2, 3, 5, 7, 8, 10],     ch: { T: [0, 2, 4], S: [3, 5, 7], V: [6, 8, 10] } },
  kurdi:   { n: [0, 1, 3, 5, 7, 8, 10],     ch: { T: [0, 2, 4], S: [3, 5, 7], V: [6, 8, 10] } },
};
// lead/second: [çalgı, oktav]; perc: hangi vurmalılar; swing: sekizlik gecikmesi
const STYLE = {
  cayir:  { scale: 'rast',    night: 'ussak',   bpm: 102, lead: [['saz', 0], ['saz', 0], ['klarnet', 0]], second: [['ney', 0], ['ud', -1]], acc: 'saz', dum: 'dum', tek: 'tek', extra: 'kasik', pad: 0.8, swing: 0 },
  col:    { scale: 'hicaz',   night: 'hicaz',   bpm: 90,  lead: [['ney', 0], ['ney', 0], ['ud', 0]], second: [['ud', -1], ['saz', 0]], acc: 'ud', dum: 'bendir', tek: 'ka', extra: 'zil', pad: 0.9, swing: 0 },
  orman:  { scale: 'nikriz',  night: 'nikriz',  bpm: 92,  lead: [['marimba', 0], ['marimba', 0], ['klarnet', 0]], second: [['celesta', 1], ['marimba', -1]], acc: 'marimba', dum: 'dum', tek: 'ka', extra: 'kasik', pad: 1.1, swing: 0.16 },
  buzul:  { scale: 'buselik', night: 'buselik', bpm: 86,  lead: [['celesta', 1], ['celesta', 1], ['ney', 0]], second: [['ney', 0], ['celesta', 0]], acc: 'celesta', dum: 'bendir', tek: 'ka', extra: 'zil', pad: 1.25, swing: 0 },
  volkan: { scale: 'kurdi',   night: 'kurdi',   bpm: 88,  lead: [['zurna', 0], ['ud', 0], ['saz', 0]], second: [['ud', -1], ['klarnet', -1]], acc: 'ud', dum: 'davul', tek: 'ka', extra: 'zil', pad: 0.9, swing: 0, drone: true },
};

// ───────────────────────── Örnek üretimi (24 kHz tampon) ─────────────────────────
const SR = 24000;
const LEN = { saz: 1.7, ud: 1.6, celesta: 2, marimba: 0.9 };
function finish(o, fade = 0.15) {
  let pk = 0; for (const v of o) pk = Math.max(pk, Math.abs(v));
  const n = o.length, f = Math.floor(n * fade); for (let i = 0; i < n; i++) o[i] *= (i > n - f ? (n - i) / f : 1) / (pk || 1);
  return o;
}
// Karplus-Strong: kesirli gecikme tüm-geçiren süzgeçle ayarlanır (akort tam oturur)
function string(out, f, t60, damp, bright, pick, rnd, amp) {
  const P = SR / f - damp, N = Math.floor(P - 0.3), fr = P - N, c = (1 - fr) / (1 + fr), g = 0.001 ** (1 / (f * t60));
  const raw = new Float32Array(N); let lp = 0, mean = 0;
  for (let k = 0; k < 3; k++) for (let i = 0; i < N; i++) { if (k === 0) raw[i] = rnd() * 2 - 1; else { lp += bright * (raw[i] - lp); if (k === 2) raw[i] = lp; } }
  const line = new Float32Array(N), pp = Math.max(1, Math.round(N * pick));
  for (let i = 0; i < N; i++) { line[i] = raw[i] - 0.8 * raw[(i - pp + N) % N]; mean += line[i] / N; }
  for (let i = 0; i < N; i++) line[i] -= mean;
  let p = 0, prev = 0, ax = 0, ay = 0;
  for (let i = 0; i < out.length; i++) {
    const x = line[p], y = g * ((1 - damp) * x + damp * prev); prev = x;
    const a = c * y + ax - c * ay; ax = y; ay = a; line[p] = a; out[i] += x * amp; if (++p === N) p = 0;
  }
}
function tonal(kind, m, rnd) {
  const f = hz(m), o = new Float32Array(Math.floor(SR * LEN[kind]));
  if (kind === 'saz') { string(o, f * 1.0014, 2.6, 0.32, 0.62, 0.13, rnd, 0.6); string(o, f * 0.9986, 2.2, 0.36, 0.5, 0.19, rnd, 0.5); }
  else if (kind === 'ud') { string(o, f, 1.9, 0.5, 0.3, 0.24, rnd, 1); }
  else {
    const parts = kind === 'celesta' ? [[1, 1, 1.5], [2, 0.16, 0.8], [4, 0.2, 0.28], [6.1, 0.05, 0.1]] : [[1, 1, 0.42], [3.93, 0.22, 0.09], [9.1, 0.06, 0.03]];
    for (const [r, a, d] of parts) { if (f * r > SR * 0.42) continue;
      const w = 2 * Math.PI * f * r / SR, k = Math.exp(-1 / (d * 0.45 * SR)), n = Math.min(o.length, Math.floor(d * 3.2 * SR)); let en = a, wob = 0;
      for (let i = 0; i < n; i++) { if (kind === 'marimba' && i % 32 === 0) wob = 0.5 * Math.sin(i / SR * 34) * Math.min(1, i / SR * 6); o[i] += en * (i < 48 ? i / 48 : 1) * Math.sin(w * i + wob); en *= k; } }
  }
  return finish(o, 0.25);
}
function drum(kind, rnd) {
  const S = { dum: [0.42, 150, 78, 0.16, 0.12], bendir: [0.7, 118, 84, 0.24, 0.3], davul: [0.8, 105, 50, 0.3, 0.2], tek: [0.16], ka: [0.1], kasik: [0.09], zil: [0.14] }[kind];
  const o = new Float32Array(Math.floor(SR * S[0])); let ph = 0, l1 = 0, l2 = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / SR, w = rnd() * 2 - 1; l1 += 0.35 * (w - l1); l2 += 0.06 * (w - l2); const band = l1 - l2;
    if (S.length > 1) {
      ph += 2 * Math.PI * (S[2] + (S[1] - S[2]) * Math.exp(-t * 32)) / SR;
      o[i] = (Math.sin(ph) + 0.25 * Math.sin(ph * 1.59)) * Math.exp(-t / S[3]) * Math.min(1, t * 700) + band * S[4] * Math.exp(-t * 90) * 2;
      if (kind === 'bendir') o[i] += band * 0.35 * Math.exp(-t * 11) * (0.5 + 0.5 * Math.sin(ph)); // kiriş hışırtısı
      if (kind === 'davul') o[i] += band * 0.9 * Math.exp(-t * 60);
    } else if (kind === 'tek') o[i] = (band * 1.2 + 0.7 * Math.sin(t * 2 * Math.PI * 940) + 0.4 * Math.sin(t * 2 * Math.PI * 1580)) * Math.exp(-t * 42) * Math.min(1, t * 1500);
    else if (kind === 'ka') o[i] = (band * 1.1 + 0.6 * Math.sin(t * 2 * Math.PI * 620)) * Math.exp(-t * 60) * Math.min(1, t * 1200);
    else if (kind === 'kasik') o[i] = (Math.sin(t * 2 * Math.PI * 1720) + 0.6 * Math.sin(t * 2 * Math.PI * 2610) + band * 0.5) * Math.exp(-t * 85) * Math.min(1, t * 1500);
    else o[i] = (w - l1) * Math.exp(-t * 34) * Math.min(1, t * 120);
  }
  return finish(o);
}

// ───────────────────────── Efekt ayarı: [düzey, en kısa aralık sn, öncelik 0-2, yankı] ─────────────────────────
const FX = {
  click: [0.62, 0.03, 1, 0.05], open: [0.55, 0.08, 1, 0.2], error: [0.65, 0.12, 1, 0.08], coin: [0.8, 0.05, 1, 0.15], sell: [0.9, 0.15, 2, 0.2],
  build: [0.75, 0.1, 2, 0.18], upgrade: [0.6, 0.1, 2, 0.25], demolish: [0.9, 0.1, 2, 0.18], craft: [0.2, 0.22, 0, 0.12], harvest: [0.2, 0.13, 0, 0.08],
  ram: [0.95, 0.15, 2, 0.25], spill: [0.8, 0.2, 1, 0.15], loot: [0.55, 0.1, 1, 0.18], honk: [0.7, 0.12, 2, 0.35], step: [0.4, 0.09, 0, 0.1],
  harpoon: [0.8, 0.15, 1, 0.15], contract: [0.62, 0.2, 2, 0.3], newcontract: [0.42, 0.5, 1, 0.3], grow: [0.75, 0.5, 2, 0.35], perk: [0.5, 0.3, 2, 0.4],
  meteorWarn: [0.5, 1, 2, 0.5], meteorFall: [0.6, 0.8, 2, 0.3], meteorHit: [0.95, 0.3, 2, 0.45], worm: [0.8, 0.8, 2, 0.4], wormHit: [0.8, 0.2, 2, 0.3], wormBite: [0.85, 0.3, 2, 0.2],
  storm: [0.9, 1, 2, 0.45], tick: [0.62, 0.2, 1, 0.12], win: [0.62, 2, 2, 0.35], lose: [0.48, 2, 2, 0.4], leader: [0.55, 1, 2, 0.35],
};
export const SOUND_NAMES = Object.keys(FX);
const HEAR = 260, MAX_VOICES = 24;

export function createAudio({ context = null, seed = (Date.now() & 0xfffffff), log = null } = {}) {
  let ctx = null, B = null, timer = 0, dead = false, hidden = false;
  const vol = { master: 0.8, music: 0.6, sfx: 0.8 }, own = !context, offline = !!context;
  const rnd = mulberry(seed), jit = mulberry(seed ^ 0x5bd1e995);
  const cache = new Map(), last = {}; let ends = [];
  const env = { night: 0, biome: 'cayir', tension: 0, speed: 0, boosting: false, inTown: false };

  // ── ses yolu ──
  function build(c) {
    ctx = c; const G = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    // Eğri ±2 girişi ±0.92'ye yumuşakça sıkıştırır: hiçbir koşulda kırpma olmaz.
    const clip = ctx.createWaveShaper(), curve = new Float32Array(2049);
    for (let i = 0; i < 2049; i++) { const x = (i / 1024 - 1) * 2, a = Math.abs(x); curve[i] = Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.32 * Math.tanh((a - 0.6) / 0.32)); }
    clip.curve = curve; clip.connect(ctx.destination);
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -12; lim.knee.value = 12; lim.ratio.value = 5; lim.attack.value = 0.004; lim.release.value = 0.2;
    lim.connect(G(0.5, clip)); const master = G(0, lim);
    const duck = G(1, master), music = G(vol.music, duck), sfx = G(vol.sfx, master), wetS = G(vol.sfx), wetM = G(vol.music);
    const con = ctx.createConvolver(); con.buffer = reverb(); wetS.connect(con); wetM.connect(con); con.connect(G(0.85, master));
    B = { master, duck, music, sfx, wetS, wetM, inst: {} };
    const inst = (name, g, pan, wet, filt) => {
      const inp = G(g); let n = inp;
      if (filt) { const f = ctx.createBiquadFilter(); f.type = filt[0]; f.frequency.value = filt[1]; f.Q.value = filt[2] ?? 0.7; if (filt[3]) f.gain.value = filt[3]; n.connect(f); n = f; }
      if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; n.connect(p); n = p; }
      n.connect(music); n.connect(G(wet, wetM)); B.inst[name] = inp;
    };
    inst('saz', 0.5, -0.18, 0.22, ['peaking', 320, 0.8, 4]); inst('ud', 0.62, 0.2, 0.18, ['lowpass', 2600]); inst('celesta', 0.3, 0.25, 0.45); inst('marimba', 0.5, -0.22, 0.35);
    inst('ney', 0.4, 0.08, 0.42, ['lowpass', 3600]); inst('klarnet', 0.3, 0.12, 0.32, ['lowpass', 1900]); inst('zurna', 0.24, 0.05, 0.5, ['lowpass', 2100]);
    inst('drum', 0.62, 0, 0.14); inst('pad', 0.075, 0, 0.35, ['lowpass', 1100, 0.4]);
    B.waves = { ney: wave([1, 0.32, 0.13, 0.05, 0.03]), klarnet: wave([1, 0.06, 0.42, 0.04, 0.2, 0.02, 0.09]), zurna: wave([0.7, 0.8, 0.6, 0.42, 0.3, 0.2, 0.12, 0.08]), pad: wave([1, 0.4, 0.18, 0.08, 0.05]) };
    const nb = ctx.createBuffer(1, SR * 3, SR), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = jit() * 2 - 1;
    B.noise = nb; ambience(G);
    master.gain.setValueAtTime(0, ctx.currentTime); master.gain.linearRampToValueAtTime(vol.master, ctx.currentTime + (offline ? 0.001 : 0.4));
    M.next = ctx.currentTime + 0.15;
  }
  function wave(h) { const re = new Float32Array(h.length + 1), im = new Float32Array(h.length + 1); h.forEach((v, i) => { im[i + 1] = v; }); return ctx.createPeriodicWave(re, im); }
  function reverb() {
    const n = Math.floor(ctx.sampleRate * 1.9), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0;
      for (let i = 0; i < n; i++) { const t = i / n; lp += (0.45 - 0.38 * t) * ((jit() * 2 - 1) - lp); d[i] = lp * Math.exp(-5.2 * t) * Math.min(1, i / (ctx.sampleRate * 0.012)); } }
    return b;
  }
  function sample(kind, m) { // m verilmezse vurmalı
    const key = m === undefined ? kind : kind + m; let b = cache.get(key);
    if (!b) { const d = m === undefined ? drum(kind, jit) : tonal(kind, m, jit); b = ctx.createBuffer(1, d.length, SR); b.copyToChannel(d, 0); cache.set(key, b); }
    return b;
  }

  // ── müzik çalgıları ──
  const drop = (src, ...rest) => { src.onended = () => { src.disconnect(); for (const n of rest) n.disconnect(); }; };
  function hit(inst, m, t, g, dur) {
    const s = ctx.createBufferSource(), a = ctx.createGain(), base = m === undefined ? undefined : Math.round(m);
    s.buffer = sample(inst, base); if (base !== undefined) s.playbackRate.value = 2 ** ((m - base) / 12);
    a.gain.setValueAtTime(g, t); if (dur) a.gain.setTargetAtTime(0, t + dur, 0.09);
    s.connect(a); a.connect(B.inst[base === undefined ? 'drum' : inst]); s.start(t); if (dur) s.stop(t + dur + 0.6); drop(s, a);
  }
  function blow(inst, m, t, dur, g) { // ney, klarnet, zurna: kaydırarak girer, uzun seste titrer
    const o = ctx.createOscillator(), a = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(), f = hz(m), end = t + dur + 0.14, at = Math.min(0.07, dur * 0.3);
    o.setPeriodicWave(B.waves[inst]); o.frequency.value = f; o.detune.setValueAtTime(-38, t); o.detune.linearRampToValueAtTime(0, t + 0.08);
    l.frequency.value = 5 + jit() * 0.6; lg.gain.setValueAtTime(0, t); lg.gain.setValueAtTime(0, t + 0.22); lg.gain.linearRampToValueAtTime(dur > 0.5 ? 16 : 4, t + 0.6); l.connect(lg); lg.connect(o.detune);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + at); a.gain.setTargetAtTime(g * 0.78, t + at, 0.15); a.gain.setTargetAtTime(0, t + dur, 0.035);
    o.connect(a); a.connect(B.inst[inst]); const rest = [a, lg, l];
    if (inst === 'ney') { const n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ng = ctx.createGain(); n.buffer = B.noise; n.loop = true; bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 1.6; ng.gain.value = 0.2; n.connect(bp); bp.connect(ng); ng.connect(a); n.start(t, jit() * 2.5); n.stop(end); rest.push(n, bp, ng); }
    drop(o, ...rest); o.start(t); l.start(t); o.stop(end); l.stop(end);
  }
  function pad(notes, t, dur, g) {
    const a = ctx.createGain(); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + dur * 0.35); a.gain.setValueAtTime(g, t + dur * 0.75); a.gain.linearRampToValueAtTime(0, t + dur + 0.9); a.connect(B.inst.pad);
    notes.forEach((m, i) => { for (const dt of [-5, 5]) { const o = ctx.createOscillator(); o.setPeriodicWave(B.waves.pad); o.frequency.value = hz(m); o.detune.value = dt; o.connect(a); o.start(t); o.stop(t + dur + 0.95); if (i === 0 && dt === 5) drop(o, a); else drop(o); } });
  }

  // ── besteci: her ölçüyü başında yazar, kuyruğa atar; pump() ufka gelenleri çalar ──
  const M = { next: 0, q: [], style: 'cayir', wait: 0, scale: SCALES.rast, scaleName: 'rast', root: 0, form: [], lastForm: -1, sec: 'I', bar: 0, lead: null, second: null, acc: 0, seen: {}, since: 0, cycles: 0, chord: '', pick: null };
  const pitch = (deg, oct = 0) => TONIC + M.root + 12 * (Math.floor(deg / 7) + oct) + M.scale.n[((deg % 7) + 7) % 7];
  const choose = a => a[Math.floor(rnd() * a.length)];
  function setSection(name) {
    const st = STYLE[M.style]; M.sec = name; M.bar = 0; M.seen[name] = (M.seen[name] || 0) + 1; M.chord = '';
    M.scaleName = env.night > 0.55 ? st.night : st.scale; M.scale = SCALES[M.scaleName];
    M.lead = env.night > 0.55 && rnd() < 0.6 && M.style !== 'buzul' ? ['ney', 0] : M.seen[name] === 1 && name === 'A' ? st.lead[0] : choose(st.lead);
    if (name === 'C' && M.lead[0] === 'saz') M.lead = ['klarnet', 0];
    M.second = rnd() < 0.55 ? choose(st.second) : null; if (M.second && M.second[0] === M.lead[0] && M.second[1] === M.lead[1]) M.second = null;
    M.acc = Math.floor(rnd() * 4);
  }
  function nextSection() {
    if (!M.form.length) {
      let i; do i = Math.floor(rnd() * FORMS.length); while (i === M.lastForm); if (!M.cycles) i = 0;
      M.lastForm = i; M.form = [...FORMS[i]]; if (M.cycles++) { M.root = choose([0, 0, -2, 3, 5]); M.form.unshift('ara'); }
    }
    setSection(M.form.shift());
  }
  function writeBar() {
    // Diyar değişimi: 3 sn kararlı kalınca, çift ölçü başında
    const want = STYLE[env.biome] ? env.biome : 'cayir';
    if (want !== M.style && M.wait > 3 && M.bar % 2 === 0 && M.since >= 4) { M.style = want; M.root = 0; M.form = ['A', choose(['B', 'D', 'C'])]; M.seen = {}; M.since = 0; nextSection(); }
    else if (M.bar >= SECTIONS[M.sec].ch.length) nextSection();
    const st = STYLE[M.style], S = SECTIONS[M.sec], ten = clamp(env.tension, 0, 1), nt = clamp(env.night, 0, 1) * (1 - ten), i = M.bar, lastBar = i === S.ch.length - 1;
    const e = 30 / (st.bpm * (1 + 0.2 * ten - 0.09 * nt)), t0 = M.next, E = clamp(S.e + ten * 0.6 - nt * 0.32, 0.05, 1), soft = 1 - 0.32 * nt;
    const at = p => t0 + (p + (Math.floor(p) % 2 ? st.swing : 0)) * e, hum = () => (jit() - 0.3) * 0.012;
    const add = (t, f) => M.q.push({ t, f });
    const note = (inst, m, p, len, g, role) => { const t = Math.max(t0, at(p) + hum()), d = len * e; if (log) log.push({ t, inst, m, d, role, sec: M.sec, bar: i, scale: M.scaleName, root: M.root, chord: S.ch[i] });
      add(t, B.waves[inst] ? () => blow(inst, m, t, d * 0.94, g) : () => hit(inst, m, t, g, inst === 'saz' || inst === 'ud' ? d * 1.6 + 0.12 : 0)); };
    const beat = (k, p, g) => { if (log) log.push({ t: at(p), inst: k, drum: true }); const t = at(p) + jit() * 0.004; add(t, () => hit(k, undefined, t, g * (0.88 + jit() * 0.2))); };

    // ezgi: her tekrarda daha çok süs (çarpma, geçit, tezene), her seferinde başka
    if (S.mel) {
      const [inst, oct] = M.lead, wild = clamp(0.12 + 0.12 * M.seen[M.sec] + ten * 0.1 - nt * 0.1, 0.1, 0.45), plucked = !B.waves[inst]; let p = 0;
      const bar = S.mel[i];
      bar.forEach(([d, l], k) => {
        const nx = bar[k + 1], g = (p % 4 === 0 ? 0.95 : 0.78) * soft;
        if (d === null) { if (rnd() < 0.5) { const c = M.scale.ch[S.ch[i]]; note(st.acc, pitch(c[2], -1), p + 1, 1, 0.45 * soft, 'dolgu'); } }
        else if (l >= 2 && l < 4 && rnd() < wild) { note(inst, pitch(d + 1, oct), p, 0.5, g * 0.6, 'sus'); note(inst, pitch(d, oct), p + 0.5, l - 0.5, g, 'ezgi'); }
        else if (l === 2 && nx && nx[0] !== null && Math.abs(nx[0] - d) === 2 && rnd() < wild * 1.6) { note(inst, pitch(d, oct), p, 1, g, 'ezgi'); note(inst, pitch((d + nx[0]) / 2, oct), p + 1, 1, g * 0.75, 'sus'); }
        else if (l >= 4 && inst === 'saz' && rnd() < 0.55) { note(inst, pitch(d, oct), p, 2, g, 'ezgi'); for (let q = 2; q < l; q += 0.5) note(inst, pitch(d, oct), p + q, 0.5, g * (0.34 + 0.2 * (q % 1 === 0) - 0.02 * q), 'tezene'); }
        else { note(inst, pitch(d, oct), p, l, g, 'ezgi');
          if (l >= 5 && plucked && rnd() < 0.6) { const c = M.scale.ch[S.ch[i]]; [0, 1, 2].forEach(j => note(inst, pitch(c[j], oct), p + 3 + j * 0.5, 1, g * 0.4, 'dolgu')); } }
        if (M.second && l >= 2 && d !== null && (M.sec !== 'C' || l > 2)) note(M.second[0], pitch(d, M.second[1]), p, l, 0.42 * soft, 'ikinci');
        p += l;
      });
    }
    // eşlik + bas
    const ch = M.scale.ch[S.ch[i]], low = st.acc === 'celesta' ? 0 : -1, acc = nt > 0.5 ? 3 : M.acc, ag = (S.mel ? 0.34 : 0.55) * soft;
    [[[0, 0], [1, 2], [2, 1], [3, 2], [4, 0], [5, 2], [6, 1], [7, 2]], [[1, 1], [1, 2], [3, 1], [3, 2], [6, 1], [6, 2]], [[0, 0], [2, 2], [3, 1], [5, 2], [6, 1]], [[0, 0], [3, 2], [6, 1]]][acc]
      .forEach(([p, c]) => note(st.acc, pitch(ch[c], low), p, 1.5, ag * (0.85 + rnd() * 0.3), 'eslik'));
    const br = ch[0] >= 3 ? ch[0] - 7 : ch[0];
    note('ud', pitch(br, -1), 0, 3, 0.7 * soft, 'bas'); if (E > 0.3) note('ud', pitch(rnd() < 0.3 ? ch[2] - 7 : br, -1), 4, 2, 0.5 * soft, 'bas');
    if (ten > 0.45) for (let p = 0; p < 8; p++) if (p !== 0 && p !== 4) note('ud', pitch(br, -1), p, 0.6, 0.34 * ten, 'bas');
    // pad: akor değişince ya da iki ölçüde bir
    if (S.ch[i] !== M.chord || i % 2 === 0) {
      const len = S.ch[i + 1] === S.ch[i] && i % 2 === 0 ? 2 : 1, ns = [pitch(ch[0], ch[0] >= 4 ? -2 : -1), pitch(ch[2], -1), pitch(ch[1], ch[1] >= 5 ? -1 : 0)], g = st.pad * (0.8 + 0.15 * nt), t = t0;
      if (log) ns.forEach(m => log.push({ t, inst: 'pad', m, d: len * 8 * e, role: 'pad', scale: M.scaleName, root: M.root }));
      add(t, () => pad(ns, t, len * 8 * e, g)); M.chord = S.ch[i];
      if (st.drone && i % 2 === 0) { const m = pitch(0, -1), d = 15.5 * e; if (log) log.push({ t, inst: 'zurna', m, d, role: 'dem', scale: M.scaleName, root: M.root }); add(t, () => blow('zurna', m, t, d, 0.3)); }
    }
    // vurmalılar: düyek (düm tek . tek düm . tek .)
    const dg = (0.5 + 0.45 * E) * (1 - 0.35 * nt);
    beat(st.dum, 0, 0.9 * dg); if (E > 0.2) beat(st.dum, 4, 0.7 * dg);
    if (E > 0.32) { beat(st.tek, 1, 0.42 * dg); beat(st.tek, 3, 0.5 * dg); beat(st.tek, 6, 0.55 * dg); }
    if (E > 0.5) { for (const p of [2.5, 5, 5.5, 7, 7.5]) if (rnd() < 0.2 + E * 0.4) beat('ka', p, 0.26 * dg); for (const p of [2, 6]) beat(st.extra, p, 0.26); if (st.extra === 'kasik' && rnd() < 0.5) { beat('kasik', 6.5, 0.18); beat('kasik', 7, 0.2); } }
    if (ten > 0.3) { beat('davul', 0, 0.75 * ten); beat('davul', 3, 0.5 * ten); beat('davul', 4, 0.65 * ten); if (ten > 0.65) { beat('davul', 6, 0.55 * ten); beat('davul', 7, 0.4 * ten); for (let p = 0.5; p < 8; p++) beat('tek', p, 0.24 * ten); } }
    if (lastBar && E > 0.4) for (const [p, g] of [[6, 0.3], [6.5, 0.4], [7, 0.5], [7.5, 0.62]]) beat(st.tek, p, g * dg);
    M.next = t0 + 8 * e; M.bar++; M.since++; M.bpm = 30 / e;
  }
  function pump(until, dry) { // dry: yalnız besteler (log ölçümü için), ses üretmez
    let guard = 0; while (M.next < until && guard++ < 2000) { writeBar(); if (dry) M.q.length = 0; M.q.sort((a, b) => a.t - b.t); }
    let k = 0; while (k < M.q.length && M.q[k].t < until) M.q[k++].f(); if (k) M.q.splice(0, k);
  }
  function tick() {
    if (!ctx || hidden || ctx.state !== 'running') return;
    const now = ctx.currentTime; if (M.next < now - 0.3) { M.q.length = 0; M.next = now + 0.1; } // uzun takılmadan sonra yetişmeye çalışma
    M.q = M.q.filter(x => x.t > now - 0.12); if (vol.music * vol.master > 0.001) pump(now + 0.18); else M.next = Math.max(M.next, now + 0.1);
  }

  // ── efekt yapı taşları ──
  function voice(name, o) {
    const F = FX[name]; if (!ctx || !F) return null; const now = o.at ?? ctx.currentTime, gain = clamp(o.gain ?? 1, 0, 1.6);
    if (gain < 0.015 || vol.sfx * vol.master < 0.001) return null; const key = name === 'honk' ? name + o.species : name;
    if (now - (last[key] ?? -9) < F[1]) return null;
    const live = offline ? now : ctx.currentTime; ends = ends.filter(x => x > live); if (ends.length >= (F[2] === 0 ? 12 : F[2] === 1 ? 19 : MAX_VOICES)) return null;
    last[key] = now; const out = ctx.createGain(), wet = ctx.createGain(); let tail = out; out.gain.value = F[0] * gain; wet.gain.value = F[3];
    const all = [out, wet]; if (o.pan && ctx.createStereoPanner) { tail = ctx.createStereoPanner(); tail.pan.value = clamp(o.pan, -1, 1); out.connect(tail); all.push(tail); }
    tail.connect(B.sfx); tail.connect(wet); wet.connect(B.wetS);
    return { t: now, out, r: clamp(o.rate ?? 1, 0.4, 2.5), n: 0, end: now, all };
  }
  function run(v, src, nodes, t, stop, off) {
    v.n++; v.end = Math.max(v.end, stop); src.onended = () => { src.disconnect(); for (const n of nodes) n.disconnect(); if (--v.n === 0) for (const n of v.all) n.disconnect(); };
    if (off !== undefined) src.start(t, off); else src.start(t); src.stop(stop);
  }
  function shape(p, t, a, d, g, hold = 0) { p.setValueAtTime(0.0001, t); p.linearRampToValueAtTime(g, t + a); if (hold) p.setValueAtTime(g, t + a + hold); p.exponentialRampToValueAtTime(0.0001, t + a + hold + d); }
  // f: sayı ya da [baş, son] ya da [[an,frekans],...]
  function glide(p, t, f, d, r) { if (typeof f === 'number') return p.setValueAtTime(f * r, t); if (typeof f[0] === 'number') { p.setValueAtTime(f[0] * r, t); p.exponentialRampToValueAtTime(f[1] * r, t + d); return; } f.forEach(([x, y], i) => (i ? p.exponentialRampToValueAtTime(y * r, t + x) : p.setValueAtTime(y * r, t + x))); }
  function tone(v, f, { t = 0, d = 0.3, a = 0.005, g = 0.5, type = 'sine', hold = 0, lp, bp, q = 1, vib, am } = {}) {
    const T = v.t + t, o = ctx.createOscillator(), e = ctx.createGain(), stop = T + a + hold + d + 0.02, nodes = [e]; let n = o;
    if (B.waves[type]) o.setPeriodicWave(B.waves[type]); else o.type = type; glide(o.frequency, T, f, a + hold + d, v.r);
    if (lp || bp) { const b = ctx.createBiquadFilter(); b.type = lp ? 'lowpass' : 'bandpass'; glide(b.frequency, T, lp || bp, a + hold + d, 1); b.Q.value = q; n.connect(b); n = b; nodes.push(b); }
    n.connect(e); e.connect(v.out); shape(e.gain, T, a, d, g, hold);
    const mod = (rate, depth, target) => { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = rate; lg.gain.value = depth; l.connect(lg); lg.connect(target); nodes.push(l, lg); l.start(T); l.stop(stop); };
    if (vib) mod(vib[0], vib[1], o.detune); if (am) mod(am[0], am[1] * g, e.gain);
    run(v, o, nodes, T, stop);
  }
  function hiss(v, f, { t = 0, d = 0.2, a = 0.004, g = 0.5, type = 'bandpass', q = 0.8, hold = 0 } = {}) {
    const T = v.t + t, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), e = ctx.createGain(); s.buffer = B.noise; s.loop = true;
    b.type = type; b.Q.value = q; glide(b.frequency, T, f, a + hold + d, v.r); s.connect(b); b.connect(e); e.connect(v.out); shape(e.gain, T, a, d, g, hold); run(v, s, [b, e], T, T + a + hold + d + 0.02, jit() * 2.5);
  }
  function smp(v, kind, m, { t = 0, g = 0.5, r = 1 } = {}) {
    const s = ctx.createBufferSource(), e = ctx.createGain(), base = m === undefined ? undefined : Math.round(m), rate = (base === undefined ? 1 : 2 ** ((m - base) / 12)) * r * v.r; s.buffer = sample(kind, base); s.playbackRate.value = rate; e.gain.value = g;
    s.connect(e); e.connect(v.out); run(v, s, [e], v.t + t, v.t + t + s.buffer.duration / rate + 0.01);
  }
  const vary = (k = 0.08) => 1 + (jit() * 2 - 1) * k, P = (deg, oct = 0) => pitch(deg, oct); // tınılı efektler çalan makama uyar
  const duckMusic = (v, depth, hold) => { const g = B.duck.gain; g.cancelScheduledValues(v.t); g.setTargetAtTime(depth, v.t, 0.06); g.setTargetAtTime(1, v.t + hold, 0.5); };

  const MAT = { // malına göre toplama sesi
    odun: (v, k) => { smp(v, 'ka', undefined, { g: 0.9, r: 0.8 * k }); tone(v, [330 * k, 240 * k], { d: 0.07, g: 0.35, type: 'triangle' }); },
    kum: (v, k) => { hiss(v, [2100 * k, 900 * k], { a: 0.03, d: 0.13, g: 0.9, q: 0.6 }); },
    mantar: (v, k) => { tone(v, [210 * k, 430 * k], { d: 0.09, g: 0.8 }); },
    buz: (v, k) => { tone(v, 1380 * k, { d: 0.14, g: 0.6 }); tone(v, 2070 * k, { t: 0.02, d: 0.08, g: 0.26 }); hiss(v, 2600, { d: 0.04, g: 0.3 }); },
    demir: (v, k) => { tone(v, 620 * k, { d: 0.16, g: 0.6, type: 'triangle' }); tone(v, 1013 * k, { d: 0.12, g: 0.4 }); hiss(v, 1800, { d: 0.03, g: 0.7 }); },
    yildiz: (v) => { smp(v, 'celesta', P([4, 7, 8, 11][Math.floor(jit() * 4)], 1), { g: 0.8 }); },
  };
  const HONK = {
    kaplumbaga: v => { const f = [[0, 62], [0.25, 88], [0.9, 78], [1.5, 52]]; tone(v, f, { type: 'sawtooth', a: 0.12, hold: 0.7, d: 0.65, g: 0.75, lp: [[0, 260], [0.35, 720], [1.4, 240]], q: 2, am: [17, 0.25] }); tone(v, f.map(([x, y]) => [x, y * 1.503]), { type: 'triangle', a: 0.15, hold: 0.6, d: 0.6, g: 0.45, vib: [6, 25] }); tone(v, f.map(([x, y]) => [x, y * 2.01]), { type: 'sawtooth', a: 0.15, hold: 0.6, d: 0.6, g: 0.4, bp: 420, q: 2.5 }); },
    yengec: v => { for (let i = 0; i < 6; i++) smp(v, 'kasik', undefined, { t: i * 0.055 + (i > 2 ? 0.05 : 0), g: 0.55, r: 0.75 + (i % 2) * 0.25 }); tone(v, [[0, 740], [0.05, 900], [0.12, 880]], { t: 0.36, type: 'klarnet', a: 0.015, d: 0.1, g: 0.4 }); tone(v, [[0, 880], [0.08, 1190], [0.42, 1110]], { t: 0.52, type: 'klarnet', a: 0.02, hold: 0.18, d: 0.22, g: 0.45, vib: [24, 40] }); },
    mamut: v => { const f = [[0, 165], [0.16, 330], [0.42, 415], [0.8, 370], [1.25, 200]]; tone(v, f, { type: 'sawtooth', a: 0.05, hold: 0.7, d: 0.5, g: 0.95, bp: [[0, 500], [0.35, 1250], [1.2, 600]], q: 1.1, vib: [27, 45] }); tone(v, f.map(([x, y]) => [x, y * 0.5]), { type: 'zurna', a: 0.06, hold: 0.65, d: 0.5, g: 0.6, lp: 900, vib: [27, 35] }); hiss(v, [700, 1500], { a: 0.08, hold: 0.4, d: 0.5, g: 0.18 }); },
    salyangoz: v => { tone(v, [[0, 230], [0.09, 330], [0.36, 980], [0.62, 860], [0.72, 240]], { a: 0.03, hold: 0.45, d: 0.26, g: 0.5, vib: [11, 60] }); tone(v, [[0, 460], [0.36, 1500], [0.7, 480]], { type: 'triangle', a: 0.06, hold: 0.3, d: 0.25, g: 0.16 }); for (let i = 0; i < 5; i++) tone(v, [190 + jit() * 180, 520 + jit() * 420], { t: 0.05 + i * 0.13 + jit() * 0.05, d: 0.06, g: 0.34 }); hiss(v, [500, 1500], { a: 0.1, d: 0.35, g: 0.2, q: 3 }); },
  };
  const boom = (v, f0, f1, d, g) => tone(v, [f0, f1], { d, g, a: 0.004 });
  const R = {
    click: v => { smp(v, 'kasik', undefined, { g: 0.45, r: 0.7 * vary(0.05) }); tone(v, [520, 380], { d: 0.05, g: 0.35 }); },
    open: v => { hiss(v, [500, 1500], { a: 0.05, d: 0.16, g: 0.25 }); [0, 4].forEach((d, i) => smp(v, 'marimba', P(d), { t: i * 0.07, g: 0.6 })); },
    error: v => { [0, 0.13].forEach((t, i) => tone(v, [175 - i * 28, 150 - i * 28], { t, d: 0.13, g: 0.6, type: 'klarnet', a: 0.01 })); },
    coin: v => { const k = vary(0.03); [[1180, 0], [1770, 0.055]].forEach(([f, t]) => { tone(v, f * k, { t, d: 0.22, g: 0.32 }); tone(v, f * k * 2.41, { t, d: 0.07, g: 0.08 }); }); },
    sell: v => { for (let i = 0; i < 6; i++) { const f = 1050 + jit() * 700; tone(v, f, { t: 0.02 + i * 0.05 + jit() * 0.02, d: 0.16, g: 0.2 }); } hiss(v, 2300, { a: 0.02, d: 0.25, g: 0.14 }); [0, 2, 4, 7].forEach((d, i) => smp(v, 'saz', P(d), { t: i * 0.07, g: 0.5 })); },
    build: v => { [0, 0.15, 0.27].forEach((t, i) => { smp(v, 'ka', undefined, { t, g: 0.7, r: 0.75 + i * 0.08 }); tone(v, [190 + i * 30, 120], { t, d: 0.09, g: 0.5, type: 'triangle' }); }); smp(v, 'dum', undefined, { t: 0.4, g: 0.85 }); hiss(v, [900, 250], { t: 0.4, d: 0.3, g: 0.28 }); smp(v, 'marimba', P(4), { t: 0.42, g: 0.4 }); smp(v, 'marimba', P(7), { t: 0.5, g: 0.45 }); },
    upgrade: v => { smp(v, 'dum', undefined, { g: 0.5 }); [0, 2, 4, 7, 9].forEach((d, i) => { smp(v, 'saz', P(d), { t: i * 0.065, g: 0.5 }); if (i > 1) smp(v, 'celesta', P(d, 1), { t: i * 0.065 + 0.02, g: 0.35 }); }); },
    demolish: v => { hiss(v, [1300, 160], { d: 0.6, g: 0.75, type: 'lowpass' }); boom(v, 120, 45, 0.4, 0.7); for (let i = 0; i < 6; i++) smp(v, 'ka', undefined, { t: 0.05 + i * 0.07 + jit() * 0.03, g: 0.5 - i * 0.05, r: 0.55 + jit() * 0.4 }); },
    craft: (v, o) => { const k = vary(0.06); smp(v, 'ka', undefined, { g: 0.6, r: k }); const d = [0, 2, 4, 7][Math.floor(jit() * 4)]; smp(v, 'marimba', P(d), { t: 0.06, g: 0.75 }); if (o.good === 'fener' || o.good === 'muzik' || o.good === 'mucevher') { smp(v, 'celesta', P(d + 4, 1), { t: 0.13, g: 0.6 }); smp(v, 'celesta', P(d + 7, 1), { t: 0.2, g: 0.5 }); } },
    harvest: (v, o) => (MAT[o.good] || MAT.odun)(v, vary(0.14)),
    ram: v => { duckMusic(v, 0.55, 0.35); boom(v, 170, 38, 0.55, 1); smp(v, 'davul', undefined, { g: 0.9, r: 0.85 }); hiss(v, [1500, 200], { d: 0.35, g: 0.9, type: 'lowpass' }); tone(v, [420, 130], { t: 0.01, d: 0.22, g: 0.75, type: 'triangle' }); for (let i = 0; i < 4; i++) smp(v, 'kasik', undefined, { t: 0.08 + i * 0.06 + jit() * 0.03, g: 0.3, r: 0.4 + jit() * 0.4 }); },
    spill: v => { for (let i = 0; i < 9; i++) { const t = i * 0.055 + jit() * 0.04; tone(v, [260 + jit() * 340, 150], { t, d: 0.07, g: 0.36, type: 'triangle' }); if (i % 2) smp(v, 'ka', undefined, { t, g: 0.45, r: 0.7 + jit() * 0.6 }); } hiss(v, [1600, 500], { d: 0.45, g: 0.22 }); },
    loot: v => { tone(v, [240, 620], { d: 0.12, g: 0.55 }); [4, 7, 9].forEach((d, i) => smp(v, 'marimba', P(d), { t: 0.07 + i * 0.055, g: 0.62 })); },
    honk: (v, o) => (HONK[o.species] || HONK.kaplumbaga)(v),
    step: (v, o) => { const s = clamp((o.size ?? 4) / 10, 0.1, 1), k = vary(0.12) * (1.25 - 0.5 * s); boom(v, 105 * k, 44 * k, 0.16 + 0.14 * s, 0.6); tone(v, [290 * k, 130 * k], { d: 0.09, g: 0.45, type: 'triangle' }); hiss(v, [900 * k, 260], { d: 0.13, g: 0.75, type: 'lowpass' }); },
    harpoon: v => { tone(v, [180, 70], { d: 0.16, g: 0.7, type: 'triangle' }); hiss(v, [700, 2400], { a: 0.03, d: 0.22, g: 0.55, q: 1.6 }); smp(v, 'tek', undefined, { t: 0.24, g: 0.7, r: 0.7 }); tone(v, [520, 380], { t: 0.24, d: 0.14, g: 0.25, vib: [30, 60], type: 'triangle' }); },
    contract: v => { [0, 4, 7].forEach((d, i) => { smp(v, 'saz', P(d), { t: i * 0.1, g: 0.6 }); smp(v, 'saz', P(d, -1), { t: i * 0.1, g: 0.35 }); }); smp(v, 'dum', undefined, { t: 0.32, g: 0.7 }); [7, 9, 11].forEach((d, i) => smp(v, 'celesta', P(d), { t: 0.33 + i * 0.03, g: 0.5 })); hiss(v, 2400, { t: 0.32, a: 0.02, d: 0.35, g: 0.1 }); },
    newcontract: v => { smp(v, 'celesta', P(4), { g: 0.7 }); smp(v, 'celesta', P(7), { t: 0.14, g: 0.7 }); tone(v, 196, { d: 0.12, g: 0.2, type: 'triangle' }); },
    grow: v => { duckMusic(v, 0.5, 1.3); boom(v, 42, 88, 1.1, 0.75); hiss(v, [140, 700], { a: 0.5, d: 0.7, g: 0.45, type: 'lowpass' }); tone(v, [82, 164], { a: 0.35, hold: 0.4, d: 0.5, g: 0.4, type: 'klarnet', lp: 700 }); [0, 2, 4, 7, 9, 11, 14].forEach((d, i) => smp(v, i > 3 ? 'celesta' : 'saz', P(d), { t: 0.35 + i * 0.09, g: 0.5 })); smp(v, 'davul', undefined, { t: 0.98, g: 0.7 }); },
    perk: v => { [7, 9, 11, 14, 11, 16].forEach((d, i) => smp(v, 'celesta', P(d), { t: i * 0.075, g: 0.55 - i * 0.04 })); tone(v, hz(P(0)), { a: 0.15, hold: 0.25, d: 0.5, g: 0.22, type: 'ney' }); tone(v, hz(P(4)), { a: 0.2, hold: 0.25, d: 0.5, g: 0.18, type: 'ney' }); },
    meteorWarn: v => { [0, 0.45, 0.9].forEach((t, i) => { smp(v, 'celesta', P(7), { t, g: 0.6 - i * 0.1 }); smp(v, 'celesta', P(11), { t: t + 0.12, g: 0.45 - i * 0.08 }); }); tone(v, [330, 660], { a: 0.6, hold: 0.3, d: 0.8, g: 0.2, vib: [5, 25] }); tone(v, 110, { a: 0.4, hold: 0.5, d: 0.8, g: 0.35, type: 'klarnet' }); },
    meteorFall: v => { tone(v, [1250, 190], { a: 0.5, hold: 0.9, d: 0.6, g: 0.28, vib: [9, 30] }); hiss(v, [1900, 260], { a: 1.1, hold: 0.4, d: 0.5, g: 0.8, q: 0.9 }); boom(v, 55, 70, 1.8, 0.3); },
    meteorHit: v => { duckMusic(v, 0.4, 0.8); boom(v, 125, 28, 1.4, 1); smp(v, 'davul', undefined, { g: 1, r: 0.65 }); hiss(v, [2600, 90], { d: 1.3, g: 1, type: 'lowpass' }); for (let i = 0; i < 7; i++) smp(v, 'celesta', P([4, 7, 9, 11, 14][Math.floor(jit() * 5)]), { t: 0.25 + i * 0.11, g: 0.3 - i * 0.025 }); },
    worm: v => { duckMusic(v, 0.6, 1.6); tone(v, [[0, 44], [0.7, 74], [1.3, 58], [2, 38]], { type: 'sawtooth', a: 0.35, hold: 0.9, d: 0.8, g: 0.8, lp: [[0, 180], [0.8, 620], [2, 150]], q: 3, am: [13, 0.35] }); hiss(v, [160, 420], { a: 0.4, hold: 0.7, d: 0.8, g: 0.8, type: 'lowpass' }); tone(v, [[0, 180], [0.8, 330], [1.8, 120]], { t: 0.2, type: 'zurna', a: 0.3, hold: 0.5, d: 0.7, g: 0.2, bp: 700, q: 2, vib: [19, 90] }); },
    wormHit: v => { boom(v, 150, 48, 0.4, 0.9); hiss(v, [900, 250], { d: 0.25, g: 0.7, type: 'lowpass' }); tone(v, [[0, 520], [0.12, 760], [0.6, 190]], { t: 0.05, type: 'zurna', a: 0.02, hold: 0.15, d: 0.4, g: 0.34, lp: 1700, vib: [22, 110] }); },
    wormBite: v => { duckMusic(v, 0.55, 0.5); smp(v, 'ka', undefined, { g: 1, r: 0.5 }); smp(v, 'davul', undefined, { t: 0.05, g: 0.9 }); tone(v, [230, 52], { t: 0.04, d: 0.4, g: 0.7, type: 'sawtooth', lp: 650 }); hiss(v, [380, 1500], { t: 0.03, a: 0.05, d: 0.25, g: 0.6, q: 2 }); tone(v, [130, 340], { t: 0.42, d: 0.13, g: 0.5 }); },
    storm: v => { hiss(v, [[0, 90], [0.15, 320], [2.4, 70]], { a: 0.05, hold: 0.3, d: 2.2, g: 1, type: 'lowpass' }); boom(v, 62, 32, 1.6, 0.7); hiss(v, 180, { t: 0.45, a: 0.1, d: 1.2, g: 0.8, type: 'lowpass' }); hiss(v, [[0, 380], [1.2, 950], [2.6, 420]], { a: 1, hold: 0.4, d: 1.3, g: 0.3, q: 3 }); },
    tick: v => { smp(v, 'kasik', undefined, { g: 0.6, r: 0.62 }); tone(v, [880, 820], { d: 0.07, g: 0.35 }); tone(v, 220, { d: 0.06, g: 0.35, type: 'triangle' }); },
    // Bitiş ezgileri ana temanın atlayışını (4 5 4 7) kullanır
    win: v => { duckMusic(v, 0.12, 4.2); const q = 0.17; [[4, 0], [4, 2], [5, 3], [4, 4], [7, 6], [9, 9], [8, 10], [7, 11], [11, 13]].forEach(([d, p]) => { smp(v, 'saz', P(d), { t: p * q, g: 0.62 }); tone(v, hz(P(d)), { t: p * q, a: 0.02, hold: p === 13 ? 0.9 : 0.12, d: p === 13 ? 0.7 : 0.16, g: 0.24, type: 'zurna', lp: 2200, vib: [5.5, 12] }); }); [0, 2, 3, 4, 6, 9, 10, 11, 13].forEach(p => smp(v, 'davul', undefined, { t: p * q, g: p % 4 === 0 || p === 13 ? 0.6 : 0.35 })); [0, 2, 4, 7].forEach((d, i) => { tone(v, hz(P(d, -1)), { t: 13 * q, a: 0.05, hold: 0.9, d: 0.9, g: 0.2, type: 'pad' }); smp(v, 'celesta', P(d + 7), { t: 13 * q + i * 0.07, g: 0.4 }); }); },
    lose: v => { duckMusic(v, 0.12, 3.8); [[4, 0, 0.42], [3, 0.5, 0.42], [2, 1, 0.42], [1, 1.5, 0.6], [0, 2.3, 1]].forEach(([d, t, l]) => { tone(v, hz(P(d)), { t, a: 0.04, hold: l * 0.6, d: l * 0.6, g: 0.42, type: 'klarnet', vib: [5, 14] }); smp(v, 'ud', P(d, -1), { t, g: 0.5 }); }); tone(v, hz(P(0, -2)), { t: 2.3, a: 0.1, hold: 0.4, d: 1.1, g: 0.5, type: 'pad' }); smp(v, 'bendir', undefined, { t: 2.3, g: 0.6 }); },
    leader: v => { [[4, 0], [5, 0.1], [7, 0.2]].forEach(([d, t], i) => { tone(v, hz(P(d)), { t, a: 0.015, hold: i === 2 ? 0.3 : 0.04, d: i === 2 ? 0.4 : 0.1, g: 0.34, type: 'zurna', lp: 2000 }); smp(v, 'saz', P(d), { t, g: 0.55 }); }); smp(v, 'davul', undefined, { t: 0.2, g: 0.65 }); [11, 14].forEach((d, i) => smp(v, 'celesta', P(d), { t: 0.28 + i * 0.08, g: 0.4 })); },
  };
  function play(name, o = {}) {
    if (dead || !ctx || hidden || !R[name] || (!offline && ctx.state !== 'running')) return;
    const v = voice(name, o); if (!v) return; R[name](v, o); ends.push(v.end);
  }

  // Sim olayı → ses. x: { species, size, pan } isteğe bağlı ek bilgi
  function event(ev, isMe, distance, x = {}) {
    if (!ctx || !ev) return; const d = isMe ? 0 : distance ?? 0, g = d > HEAR ? 0 : (1 - d / HEAR) ** 1.4, o = { pan: x.pan, gain: g }, near = (n, k = 1, more) => { if (g > 0) play(n, { ...o, gain: g * k, ...more }); }, mine = (n, more) => { if (isMe) play(n, { ...more }); };
    const later = s => ({ at: ctx.currentTime + s });
    switch (ev.e) {
      case 'honk': near('honk', isMe ? 1 : 0.8, { species: ev.species ?? x.species }); break;
      case 'build': case 'upgrade': case 'demolish': case 'contract': case 'grow': case 'perk': case 'loot': mine(ev.e); break;
      case 'swap': mine('click'); break;
      case 'sell': mine('sell', { gain: clamp(0.7 + (ev.gold || 0) / 2500, 0.7, 1.15) }); break;
      case 'harvest': mine('harvest', { good: ev.good }); break;
      case 'craft': mine('craft', { good: ev.good }); break;
      case 'ram': near('ram', isMe ? 1 : 0.85); if (ev.n > 0) near('spill', 0.9, later(0.16)); break;
      case 'zipkin': near('harpoon', isMe ? 1 : 0.6); break;
      case 'newcontract': play('newcontract'); break;
      case 'meteor': near('meteorHit'); break;
      case 'worm': play('worm', { gain: isMe ? 1 : 0.45 }); break;
      case 'wormhit': near('wormHit'); break;
      case 'wormdead': near('wormHit'); near('loot', 0.9, later(0.3)); break;
      case 'wormbite': near('wormBite'); if (ev.n > 0) near('spill', 0.9, later(0.3)); break;
      case 'wormgone': near('step', 1, { size: 10 }); break;
      case 'storm': play('storm', { gain: 0.6 }); break;
    }
  }

  // ── ortam: üç sürekli gürültü kanalı (rüzgâr, kalabalık, koşu) + seyrek küçük sesler ──
  let A = null;
  const WIND = { cayir: [420, 0.05, 0.6], col: [300, 0.075, 0.8], orman: [260, 0.045, 0.7], buzul: [780, 0.07, 2.2], volkan: [130, 0.13, 0.7] };
  function ambience(G) {
    const chan = (type, f, q, to = B.sfx) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = G(0, to); s.buffer = B.noise; s.loop = true; s.playbackRate.value = 0.8 + jit() * 0.3; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(g); s.start(ctx.currentTime, jit() * 2.5); return { b, g: g.gain }; };
    A = { wind: chan('bandpass', 400, 0.7), m1: chan('bandpass', 420, 2.2), m2: chan('bandpass', 900, 3), breath: chan('bandpass', 700, 1.1), rumble: chan('lowpass', 95, 0.7), t: 0, acc: 0, tw: 0, run: 0, m: [0, 0], small: 2 };
  }
  function small() { // kuş, cırcır, damla, köz, çan
    const n = env.night > 0.5, v = voice('click', { gain: 0.3, pan: jit() * 1.4 - 0.7 }); if (!v) return; delete last.click; const b = env.biome;
    if (env.inTown && jit() < 0.6) { if (jit() < 0.5) smp(v, 'kasik', undefined, { g: 0.4, r: 0.45 + jit() * 0.2 }); else smp(v, 'celesta', P([0, 4, 7][Math.floor(jit() * 3)]), { g: 0.5 }); }
    else if (b === 'volkan') for (let i = 0; i < 3; i++) hiss(v, 700 + jit() * 1400, { t: i * 0.07 + jit() * 0.06, d: 0.025, g: 0.6 });
    else if (b === 'orman') { const f = 420 + jit() * 500; tone(v, [f, f * 1.7], { d: 0.08, g: 0.6 }); tone(v, [f * 1.2, f * 1.9], { t: 0.16, d: 0.06, g: 0.3 }); }
    else if (b === 'buzul') smp(v, 'celesta', P([4, 7, 9, 11][Math.floor(jit() * 4)], 1), { g: 0.35 });
    else if (n) for (let i = 0; i < 5; i++) tone(v, 3100, { t: i * 0.055, a: 0.01, d: 0.03, g: 0.09 });
    else if (b === 'cayir') { const f = 1900 + jit() * 700; for (let i = 0, k = 2 + Math.floor(jit() * 3); i < k; i++) tone(v, [f * (1 + jit() * 0.15), f * 1.35], { t: i * 0.12, a: 0.015, d: 0.07, g: 0.2 }); }
    else hiss(v, [900, 1600], { a: 0.3, d: 0.6, g: 0.25, q: 4 });
    if (v.n) ends.push(v.end); else for (const x of v.all) x.disconnect();
  }
  function update(dt, s = {}) {
    for (const k in env) if (s[k] !== undefined) env[k] = s[k];
    M.wait = (STYLE[env.biome] ? env.biome : 'cayir') !== M.style ? M.wait + dt : 0;
    if (!A || hidden || dead) return;
    A.t += dt; A.tw += ((env.inTown ? 1 : 0) - A.tw) * Math.min(1, dt * 1.2); A.run += ((env.boosting ? 1 : 0) - A.run) * Math.min(1, dt * 4);
    if ((A.acc += dt) < 0.07) return; A.acc = 0; // param güncellemesi saniyede ~14 kez yeter
    const now = ctx.currentTime, set = (p, v, k = 0.12) => p.setTargetAtTime(v, now, k), W = WIND[env.biome] || WIND.cayir, sp = clamp(env.speed / 45, 0, 1), t = A.t;
    const gust = 0.6 + 0.25 * Math.sin(t * 0.37) + 0.15 * Math.sin(t * 1.13 + 2);
    set(A.wind.g, W[1] * gust * (0.8 + sp * 0.9) * (1 - 0.5 * A.tw), 0.3); set(A.wind.b.frequency, W[0] * (0.75 + 0.5 * gust + sp * 0.35), 0.3); A.wind.b.Q.value = W[2];
    for (let i = 0; i < 2; i++) { A.m[i] += (jit() - A.m[i]) * 0.35; set(i ? A.m2.g : A.m1.g, A.tw * (0.03 + A.m[i] * (i ? 0.06 : 0.12)) * (1 - 0.45 * env.night), 0.08); set((i ? A.m2 : A.m1).b.frequency, (i ? 850 : 360) * (0.85 + A.m[i] * 0.4), 0.1); }
    const ph = (t / 0.85) % 1, inhale = ph < 0.4 ? Math.sin(ph / 0.4 * Math.PI) * 0.5 : Math.sin((ph - 0.4) / 0.6 * Math.PI); // al-ver
    set(A.breath.g, A.run * inhale * 0.13, 0.05); set(A.breath.b.frequency, ph < 0.4 ? 950 : 560, 0.05); set(A.rumble.g, A.run * (0.4 + 0.3 * Math.max(0, Math.sin(t * 13))) + sp * 0.08, 0.05);
    if ((A.small -= 0.07) < 0) { A.small = env.inTown ? 0.8 + jit() * 1.6 : 2.5 + jit() * 5; if (offline || ctx.state === 'running') small(); }
  }

  // ── yaşam döngüsü ──
  function onVis() {
    hidden = document.hidden; if (!ctx || dead) return;
    if (hidden) { B.master.gain.setTargetAtTime(0, ctx.currentTime, 0.08); setTimeout(() => { if (hidden && !dead) ctx.suspend().catch(() => {}); }, 450); }
    else ctx.resume().then(() => { if (!hidden && !dead) B.master.gain.setTargetAtTime(vol.master, ctx.currentTime, 0.25); }).catch(() => {});
  }
  function unlock() {
    if (dead || offline) return;
    try {
      if (!ctx) { const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) return; build(new C({ latencyHint: 'interactive' })); timer = setInterval(tick, 25); document.addEventListener('visibilitychange', onVis); hidden = document.hidden; }
      if (ctx.state !== 'running' && !hidden) ctx.resume().catch(() => {});
    } catch (e) { console.warn('Ses açılamadı:', e.message); ctx = B = A = null; }
  }
  function setVolume(v = {}) {
    for (const k in vol) if (Number.isFinite(v[k])) vol[k] = clamp(v[k], 0, 1);
    if (!ctx) return; const s = (n, x) => n.gain.setTargetAtTime(x, ctx.currentTime, 0.04);
    if (!hidden) { B.master.gain.cancelScheduledValues(ctx.currentTime); s(B.master, vol.master); } s(B.music, vol.music); s(B.wetM, vol.music); s(B.sfx, vol.sfx); s(B.wetS, vol.sfx);
  }
  function dispose() { if (dead) return; dead = true; clearInterval(timer); if (!offline) document.removeEventListener('visibilitychange', onVis); if (ctx && own) ctx.close().catch(() => {}); cache.clear(); M.q.length = 0; }

  if (context) build(context);
  return { unlock, setVolume, play, event, update, dispose, pump, get info() { return { style: M.style, section: M.sec, bar: M.bar, bpm: M.bpm, scale: M.scaleName, voices: ends.length, state: ctx?.state }; } };
}
export const _music = { SCALES, SECTIONS, STYLE, TONIC, hz, tonal, SR };
