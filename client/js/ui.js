// Oyunun bütün arayüzü: menüler, HUD, bildirimler, bitiş ekranı. Tuvalin üstünde duran saf DOM.
import {
  GOODS, GOOD_IDS, BUILDINGS, BUILDING_IDS, CATS, SPECIES, SPECIES_IDS, LEVELS, MAX_LEVEL, PERKS, BIOMES, RULES,
  PLAYER_COLORS, UPG_POWER, MAX_BLEVEL, DAY_LEN, WORLD_R, FIELD_R, NEIGH, buildCost,
} from '/shared/config.js';
import { load, adjacency, unitPrice, quote, contractReward, meteorVisible, ranking, awards } from '/shared/sim.js';

// ───────────────────────── çizimler ─────────────────────────
const K = '#231942', C = {
  // mallar
  odun: '<path fill="#a86b3c" d="M4 13 20 7q7-1 8 6t-4 9L10 27z"/><ellipse cx="8" cy="20" rx="5.2" ry="7" fill="#f3d2a0"/><ellipse cx="8" cy="20" rx="2" ry="3" fill="none"/>',
  kum: '<path fill="#e8c36a" d="M2 26Q8 9 14 9q5 0 8 7 2-3 4-3 3 0 4 13z"/><path fill="none" d="M9 21h.1M15 16h.1M18 22h.1M24 20h.1"/>',
  mantar: '<path fill="#fff1dc" d="M12 16h8l2 9q0 3-6 3t-6-3z"/><path fill="#d8627f" d="M3 17Q3 4 16 4t13 13q-13 4-26 0z"/><path fill="#fff1dc" stroke="none" d="M9 9.500a2.200 2.200 0 1 0 .1 0M18 7a2.500 2.500 0 1 0 .1 0M24 11.500a1.800 1.800 0 1 0 .1 0"/>',
  buz: '<path fill="#c9f1fb" d="M16 3 28 9 16 15 4 9z"/><path fill="#8fdcf0" d="M4 9v13l12 7V15z"/><path fill="#62bfd9" d="M28 9v13l-12 7V15z"/>',
  demir: '<path fill="#8d8f9c" d="M5 20 9 9l9-5 8 6 2 11-7 7H10z"/><path fill="#c9774a" stroke="none" d="m12 12 5-2 2 5-5 2zM19 19l4-1 1 4-4 1z"/>',
  yildiz: '<path fill="#ffe27a" d="m16 2 4 9 10 1-7.500 6.500L25 29l-9-5-9 5 2.500-10.500L2 12l10-1z"/>',
  mobilya: '<path fill="#c98a4b" d="M8 3h4v13h13v5H8z"/><path fill="none" stroke-width="3" d="M9.500 21v8M23.500 21v8"/>',
  cam: '<path fill="#9be8d8" d="M8 3h16q1 13-6 14v7h5v4H9v-4h5v-7Q7 16 8 3z"/><path stroke="#fff" fill="none" d="M12 7q0 4 2 6"/>',
  iksir: '<path fill="#fff1dc" d="M12 4h8v7l7 12q1 6-5 6H10q-6 0-5-6l7-12z"/><path fill="#c25be0" stroke="none" d="M9 19h14l3 5q0 4-4 4H10q-4 0-4-4z"/><path fill="#a86b3c" d="M11 2h10v4H11z"/>',
  dondurma: '<path fill="#e0a45c" d="m9 16 7 14 7-14z"/><path fill="#ffc4dc" d="M7 16Q5 10 9.500 8.500 11 2 17 3q6 1 5.500 6Q27 11 25 16q-9 3-18 0z"/>',
  celik: '<path fill="#dfe6f0" d="m9 9 15-1 5 5-15 1z"/><path fill="#b9c4d6" d="m9 9 5 5v11l-11 0z"/><path fill="#94a1b8" d="m14 14 15-1v9l-15 3z"/>',
  fener: '<path fill="none" d="M11 8q0-6 5-6t5 6"/><path fill="#ffb347" d="M9 10h14l2 15H7z"/><path fill="#fff3b0" stroke="none" d="M16 13q4 5 0 9-4-4 0-9z"/><path fill="#d9583b" d="M8 7h16v4H8zM6 25h20v4H6z"/>',
  muzik: '<path fill="#7f9cff" d="M4 14h24v14H4z"/><path fill="#a9bcff" d="m4 14 4-9h16l4 9z"/><path fill="#fff1dc" stroke="none" d="M13 26a2.500 2 0 1 1 1.500-2v-7l6-1v7a2.500 2 0 1 1-1.500-2v-3l-3 .5V24.500Q15 26 13 26z"/>',
  mucevher: '<path fill="#fff3b0" d="M9 5h14l6 8-13 16L3 13z"/><path fill="#f5b83d" stroke="none" d="m11 13 5 13 5-13z"/><path fill="none" d="M4 13h24M9 5l2 8 5-8 5 8 2-8"/>',
  // arayüz
  para: '<circle cx="16" cy="16" r="13" fill="#f5b83d"/><circle cx="16" cy="16" r="8.500" fill="#ffd978"/><path fill="none" d="M16 11v10M12.500 13.500h5q2 1.200 0 2.500h-3q-2 1.200 0 2.500h5"/>',
  halk: '<path fill="#e07a8b" d="M4 29q0-13 12-13t12 13z"/><circle cx="16" cy="10" r="7" fill="#ffd9b0"/><path fill="#8a5a3c" d="M9 9q0-7 7-7t7 7q-7-3-14 0z"/>',
  gunes: '<path fill="none" stroke="#f5b83d" stroke-width="3" d="M16 1v4M16 27v4M1 16h4M27 16h4M5.500 5.500l3 3M23.500 23.500l3 3M5.500 26.500l3-3M23.500 8.500l3-3"/><circle cx="16" cy="16" r="7.500" fill="#ffd978"/>',
  ay: '<path fill="#cfd8ff" d="M20 3A13.500 13.500 0 1 0 29 21 11 11 0 0 1 20 3z"/>',
  cekic: '<path fill="#a86b3c" d="m14 12 5 5-11 12-5-5z"/><path fill="#b9c4d6" d="m11 8 8-6 11 11-4 4-3-3-4 4-7-7 3-3z"/>',
  buyu: '<path fill="#4fbf67" d="M16 2 28 15h-6v7H10v-7H4z"/><path fill="#fff1dc" d="M10 25h12v4H10z"/>',
  boru: '<path fill="#f5b83d" d="M3 12h8L26 4q4 12 0 23l-15-8H3z"/><path fill="none" d="M11 12v7M8 19l2 9h4l-2-8"/>',
  harita: '<path fill="#fff1dc" d="m3 7 9-3 8 3 9-3v21l-9 3-8-3-9 3z"/><path fill="none" d="M12 4v21M20 7v21"/><path stroke="#d9583b" fill="none" d="m22 13 4 4m0-4-4 4"/>',
  menu: '<path fill="none" stroke="currentColor" stroke-width="4" d="M6 9h20M6 16h20M6 23h20"/>',
  kilit: '<path fill="none" stroke-width="3" d="M10 15v-5q0-6 6-6t6 6v5"/><path fill="#f5b83d" d="M6 14h20v14H6z"/><path fill="none" stroke-width="3" d="M16 19v4"/>',
  acik: '<path fill="none" stroke-width="3" stroke="currentColor" d="M10 15V9q0-6 6-6 5 0 6 4"/><path fill="none" stroke="currentColor" stroke-width="3" d="M6 15h20v13H6z"/>',
  carpi: '<path fill="none" stroke="currentColor" stroke-width="4.500" d="m8 8 16 16M24 8 8 24"/>',
  tac: '<path fill="#f5b83d" d="m3 9 7 6 6-11 6 11 7-6-3 18H6z"/>',
  solucan: '<path fill="none" stroke-width="11" d="M6 26V14q0-7 7-7 6 0 6 6v6q0 5 6 5"/><path fill="none" stroke="#e07a8b" stroke-width="7" d="M6 26V14q0-7 7-7 6 0 6 6v6q0 5 6 5"/>',
  firtina: '<path fill="none" stroke="#8fdcf0" stroke-width="4" d="M4 10h16q5 0 5-4t-4-3M3 17h22q5 0 4 5-2 4-6 1M7 24h9q4 1 2 5"/>',
  goktasi: '<path fill="none" stroke="#d9583b" stroke-width="3.500" d="m13 17 13-13M18 21l11-10M9 13l9-10"/><circle cx="10" cy="22" r="7.500" fill="#ffe27a"/>',
  dur: '<path fill="none" stroke="currentColor" stroke-width="6" d="M10 7v18M22 7v18"/>',
  ihale: '<path fill="#fff1dc" d="M7 3h20v22q0 4-4 4H9q4-1 4-5H7z"/><path fill="none" d="M12 9h10M12 14h10M16 19h6"/><path fill="#d9583b" d="M3 24h10q0 5-4 5t-6-5z"/>',
  ok: '<path fill="none" stroke="currentColor" stroke-width="4" d="M5 16h20M17 8l8 8-8 8"/>',
  heybe: '<path fill="#c98a4b" d="M11 10h10q9 7 8 14-1 5-6 5H9q-5 0-6-5-1-7 8-14z"/><path fill="#e8b77a" d="M9 3q3 2 7 0 4 2 7 0l-3 7h-8z"/><path fill="none" stroke="#d9583b" stroke-width="3.500" d="M11 10.500h10"/>',
  tas: '<path fill="none" stroke="currentColor" stroke-width="3" d="M16 3v26M3 16h26M12 7l4-4 4 4M12 25l4 4 4-4M7 12l-4 4 4 4M25 12l4 4-4 4"/>',
  guc: '<path fill="none" stroke="currentColor" stroke-width="3.500" d="M16 3v12M9 7a11.500 11.500 0 1 0 14 0"/>',
  yik: '<path fill="none" stroke="currentColor" stroke-width="3" d="M5 9h22M12 9V4h8v5M8 9l2 19h12l2-19M14 14v9M18 14v9"/>',
  kopya: '<path fill="none" stroke="currentColor" stroke-width="3" d="M4 4h16v16H4zM12 24v4h16V12h-4"/>',
  ayar: '<path fill="#b9c4d6" d="m13 2-1 4-3 2-4-1-3 5 3 3v3l-3 3 3 5 4-1 3 2 1 4h6l1-4 3-2 4 1 3-5-3-3v-3l3-3-3-5-4 1-3-2-1-4z"/><circle cx="16" cy="16.500" r="4.500" fill="#fff1dc"/>',
  soru: '<path fill="none" stroke="currentColor" stroke-width="4.500" d="M9 11q0-7 7-7t7 6q0 4-4 6-3 1.500-3 5M16 28h.1"/>',
  kos: '<path fill="none" stroke="#fff1dc" stroke-width="3.500" d="M2 11h8M1 17h7M4 23h6"/><path fill="#f5b83d" d="M13 6 30 16 13 26l4-10z"/>',
  goz: '<path fill="#fff1dc" d="M2 16Q9 6 16 6t14 10q-7 10-14 10T2 16z"/><circle cx="16" cy="16" r="5.500" fill="#2f6f62"/><circle cx="16" cy="16" r="2" fill="#231942"/>',
  tos: '<path fill="#fff1dc" d="M16 12q8-9 13-3 3 6-3 9-3 1-4-1 5 0 4-4-3-3-7 3zM16 12Q8 3 3 9q-3 6 3 9 3 1 4-1-5 0-4-4 3-3 7 3z"/><path fill="#a86b3c" d="M10 13h12l-2 13q-4 4-8 0z"/><path fill="none" d="M13.500 18h.1M18.500 18h.1"/>',
  // yetenekler
  uzunbacak: '<path fill="#4fbf67" d="M7 2h9l-2 13 11 7q4 3 2 7H13l-6-9z"/><path fill="none" d="M20 28v-3M24 28v-2"/>',
  tuccar: '<path fill="#fff1dc" d="M4 4h24v17H17l-7 8v-8H4z"/><circle cx="16" cy="12.500" r="5" fill="#f5b83d"/>',
  dipsiz: '<path fill="#5e548e" d="M11 9h10q8 8 7 15-1 5-6 5H10q-5 0-6-5-1-7 7-15z"/><path fill="#d9583b" d="M10 3h12l-2 6h-8z"/><path stroke="#fff1dc" fill="none" d="M16 15v8M12 19h8"/>',
  kepce: '<path fill="#a86b3c" d="m19 11 9-9 3 3-9 9z"/><path fill="#b9c4d6" d="M4 12h18v4q-1 12-10 12-9-1-8-16z"/><path fill="#8fdcf0" d="M4 12q9-5 18 0-9 4-18 0z"/>',
  vardiya: '<path fill="#cfd8ff" d="M20 2A13 13 0 1 0 30 20 11 11 0 0 1 20 2z"/><path fill="#ffe27a" d="m22 7 1.500 3 3.500.5-2.500 2.500.5 3.500-3-1.500-3 1.500.5-3.500-2.500-2.500 3.500-.5z"/>',
  vergi: '<circle cx="16" cy="16" r="13" fill="#ffd978"/><path fill="none" stroke-width="2.500" d="M8 12q2-3 4 0M20 12q2-3 4 0"/><path fill="#d9583b" d="M8 17h16q-1 8-8 8t-8-8z"/>',
  mimar: '<path fill="#f5b83d" d="M4 3v26h26z"/><path fill="#fff1dc" d="M10 17v6h6z"/>',
  zirh: '<path fill="#2fb6c9" d="M16 2q6 4 12 4 0 17-12 24Q4 23 4 6q6 0 12-4z"/><path fill="none" stroke="#fff1dc" stroke-width="3" d="m10 15 5 5 8-9"/>',
};
C.demirkafa = C.tos; C.ihaleci = C.ihale; C.nefes = C.firtina; C.avci = C.goktasi;
const parser = document.createElement('template');
function ic(name, cls = '') {
  parser.innerHTML = `<svg class="i ${cls}" viewBox="0 0 32 32" aria-hidden="true" stroke="${K}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" fill="none">${C[name] || ''}</svg>`;
  return parser.content.firstChild;
}

// Logo: KENT kelimesi yürüyen bir yaratığın sırtındadır; harfler evdir. DEV tepesinde durur.
function logo() {
  const L = {
    D: [62, 'M10 8V92H26Q56 89 56 50 56 11 26 8Z'], E: [50, 'M48 8H10V92H50M10 50H41'], V: [64, 'M6 8 32 92 58 8'],
    K: [60, 'M10 7V93M52 8 12 56M27 42 55 93'], N: [66, 'M10 93V8L56 92V7'], T: [62, 'M5 8H57M31 8V93'],
  };
  const put = (w, x, y, k) => { let o = ''; for (const c of w) { const [l, d] = L[c]; o += `<path d="${d}" transform="translate(${x} ${y}) scale(${k})"/>`; x += (l + 27) * k; } return o; };
  const a = put('DEV', 46, -34, 0.74), b = put('KENT', 50, 98, 1);
  const roof = (x, w, c) => `<path fill="${c}" d="M${x - w} 90 ${x} 58 ${x + w} 90Z"/>`;
  const leg = (x, d) => `<path class="bacak" style="animation-delay:${d}s" fill="#2f6f62" d="M${x} 206h30l3 32q-18 8-36 0z"/>`;
  parser.innerHTML = `<svg class="logo" viewBox="0 -48 470 298" role="img" aria-label="Devkent" stroke-linejoin="round" stroke-linecap="round">
  <g stroke="${K}" stroke-width="7">${leg(98, 0)}${leg(152, -0.6)}${leg(255, -0.3)}${leg(325, -0.9)}
  <path fill="#2f6f62" d="M40 214Q18 214 8 230q18 2 40-2zM368 206q24-44 52-40 30 4 32 26 0 18-22 22-20 4-44 12z"/><path fill="#245a50" d="M34 196h352q4 26-26 26H58q-26 0-24-26z"/></g>
  <circle cx="432" cy="185" r="5" fill="${K}"/><path d="M424 202q10 4 20-2" stroke="${K}" stroke-width="4" fill="none"/>
  <g stroke="${K}" stroke-width="7"><path fill="#8a5a3c" d="M354 60h12v28h-12z"/>${roof(62, 17, '#e07a8b')}${roof(166, 28, '#d9583b')}${roof(224, 17, '#e07a8b')}${roof(270, 17, '#e07a8b')}${roof(338, 32, '#d9583b')}</g>
  <g fill="none"><g stroke="${K}" stroke-width="38">${b}</g><g stroke="#b9741f" stroke-width="24" transform="translate(0 4)">${b}</g><g stroke="#f5b83d" stroke-width="22">${b}</g></g>
  <g fill="#fff1dc" stroke="${K}" stroke-width="4"><path d="M54.500 120h11v14h-11zM54.500 166h11v14h-11zM141.500 122h11v14h-11zM141.500 162h11v14h-11zM218.500 164h11v14h-11zM264.500 122h11v14h-11zM332.500 130h11v14h-11zM332.500 162h11v14h-11z"/></g>
  <g fill="none"><g stroke="${K}" stroke-width="44">${a}</g><g stroke="#fff1dc" stroke-width="21">${a}</g></g></svg>`;
  return parser.content.firstChild;
}

// ───────────────────────── yardımcılar ─────────────────────────
function el(sel, props, ...kids) {
  const [tag, ...cls] = sel.split('.'), n = document.createElement(tag || 'div'); if (cls.length) n.className = cls.join(' ');
  for (const k in props || {}) { const v = props[k]; if (v == null) continue; if (k === 'on') for (const e in v) n.addEventListener(e, v[e]); else if (k === 'style') n.style.cssText = v; else if (k in n && k !== 'list') n[k] = v; else n.setAttribute(k, v); }
  add(n, kids); return n;
}
const add = (n, kids) => { for (const c of kids.flat(9)) if (c != null && c !== false) n.append(c); return n; };
const fill = (n, ...kids) => { n.replaceChildren(); return add(n, kids); };
const txt = (n, v) => { if (n._t !== v) { n._t = v; n.textContent = v; } };
const cls = (n, c, on) => { on = !!on; const k = '_c' + c; if (n[k] !== on) { n[k] = on; n.classList.toggle(c, on); } };
const css = (n, p, v) => { const k = '_s' + p; if (n[k] !== v) { n[k] = v; n.style.setProperty(p, v); } };
const NF = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 }), N1 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });
const num = v => (Math.abs(v) >= 1e6 ? N1.format(v / 1e6) + ' Mn' : NF.format(Math.floor(v)));
const kisa = v => (Math.abs(v) >= 1e6 ? N1.format(v / 1e6) + ' Mn' : Math.abs(v) >= 1e4 ? N1.format(v / 1e3) + ' B' : NF.format(Math.round(v)));
const sure = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const yuz = v => '%' + Math.round(v * 100), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hyp = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('ssehir.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('ssehir.' + k, JSON.stringify(v)); } catch { /* gizli sekme */ } } };

const UNVAN = [[0, 'Çırak'], [250, 'Kalfa'], [700, 'Seyyar Satıcı'], [1500, 'Tüccar'], [3000, 'Kervanbaşı'], [5500, 'Usta Tüccar'], [9000, 'Şehremini'], [15000, 'Efsane']];
const unvan = p => { let i = 0; while (i < UNVAN.length - 1 && p >= UNVAN[i + 1][0]) i++; return { ad: UNVAN[i][1], next: UNVAN[i + 1], base: UNVAN[i][0] }; };
const ZORLUK = ['Kolay', 'Normal', 'Zor'], SURE = [600, 900, 1200, 1800, 2700];
const BIYOM_KENT = { cayir: 'Çayır kenti', col: 'Çöl kenti', orman: 'Orman kenti', buzul: 'Buzul kenti', volkan: 'Yanardağ kenti', merkez: 'Yolların kesiştiği kent' };

// Bir yapının verdiği, seviye ve komşuluk çarpanıyla
function etki(type, level, m = 1) {
  const b = BUILDINGS[type], w = UPG_POWER[level - 1] * m, o = [];
  if (b.pop) o.push(`+${Math.round(b.pop * UPG_POWER[level - 1])} nüfus`); if (b.tax) o.push(`+${N1.format(b.tax * w)} altın/sn`);
  if (b.taxBoost) o.push(`vergi +${yuz(b.taxBoost * w)}`); if (b.cap) o.push(`+${Math.round(b.cap * w)} yük`); if (b.harvest) o.push(`toplama +${yuz(b.harvest * w)}`);
  if (b.speed) o.push(`hız +${yuz(b.speed * w)}`); if (b.sale) o.push(`satış +${yuz(b.sale * w)}`); if (b.foresight) o.push(`${Math.round(b.foresight * w)} sn erken görür`);
  if (b.steal) o.push(`dakikada ${Math.round(b.steal * w * 60)} mal`); if (b.armor) o.push(`kayıp −${yuz(b.armor * w)}`); if (b.prestige) o.push(`servet +${kisa(b.cost * b.prestige)}`);
  if (b.recipe) o.push(`dakikada ${Math.round(b.recipe.rate * w * 60)} ${GOODS[b.recipe.out].ad}`); return o;
}
const komsuMetni = type => {
  const al = Object.entries(BUILDINGS[type].adj).map(([k, v]) => `${BUILDINGS[k].ad} +${yuz(v)}`), ver = BUILDING_IDS.filter(b => BUILDINGS[b].adj[type]).map(b => BUILDINGS[b].ad);
  return [al.length && `Yanına yakışır: ${al.join(', ')}`, ver.length && `Yanındakini güçlendirir: ${ver.length > 4 ? ver.slice(0, 3).join(', ') + ` ve ${ver.length - 3} yapı daha` : ver.join(', ')}`].filter(Boolean).join('. ');
};

export function createUI(root, api) {
  const profil = Object.assign({ name: '', species: 'kaplumbaga', color: PLAYER_COLORS[0], bots: 5, diff: 1, duration: 1200 }, store.get('profil', {}));
  if (!SPECIES[profil.species]) profil.species = 'kaplumbaga';
  const saveProfil = () => store.set('profil', profil);
  let kariyer = Object.assign({ oyun: 0, galibiyet: 0, enIyi: 0, puan: 0, son: '' }, store.get('kariyer', {}));
  const off = new AbortController(), timers = new Set();
  const later = (f, ms) => { const t = setTimeout(() => { timers.delete(t); f(); }, ms); timers.add(t); return t; };
  const sfx = n => { try { api.sfx?.(n); } catch { /* ses yok */ } };

  // düğme: tıklama sesi, odağı oyuna geri verme
  function btn(sel, props, ...kids) {
    const click = props.click; delete props.click; const b = el('button.' + sel, { type: 'button', ...props }, ...kids);
    b.addEventListener('click', e => { if (b.getAttribute('aria-disabled') === 'true') return sfx('error'); sfx('click'); if (e.detail) b.blur(); click?.(e); }); return b;
  }
  const imgs = new Map();
  const img = (key, make, sel, alt = '') => { const i = el('img.' + sel, { alt, draggable: false }); if (!imgs.has(key)) imgs.set(key, Promise.resolve().then(make).catch(() => null)); imgs.get(key).then(u => { if (u) i.src = u; }); return i; };
  const yapiImg = (t, l = 1) => img(`b${t}${l}`, () => api.icon(t, l), 'yapi', '');
  const dev = (s, c) => img(`d${s}${c}`, () => api.beastIcon(s, c), 'dev', SPECIES[s].ad);
  const cmd = async c => { const r = (await api.cmd(c)) || {}; if (r.err) { sfx('error'); toast(r.err, 'error'); } return r; };

  const L = { menu: el('div.sahne'), hud: el('div.hud', { hidden: true }), modal: el('div.ortu', { hidden: true }), off: el('div.ortu.kopuk', { hidden: true }), tost: el('div.tostlar', { role: 'status', 'aria-live': 'polite' }) };
  root.classList.add('ss'); root.append(L.menu, L.hud, L.tost, L.modal, L.off);
  addEventListener('touchstart', () => root.classList.add('dokun'), { once: true, passive: true, signal: off.signal });
  if (matchMedia('(pointer: coarse)').matches) root.classList.add('dokun');

  let cur = '', state = null, meId = null, world = null, extra = {}, roomTimer = 0;

  // ───────────── bildirimler ─────────────
  function toast(text, tur = 'info', o = {}) {
    const same = [...L.tost.children].find(t => t._m === text && !t._x); if (same) { same.classList.remove('hop'); void same.offsetWidth; same.classList.add('hop'); return; }
    const kill = () => { if (t._x) return; t._x = true; t.classList.add('git'); later(() => t.remove(), 260); };
    const t = el(`div.tost.${tur}`, null, o.icon && ic(o.icon), el('span', null, text), o.act && btn('dugme.mini', { title: o.act, click: () => { o.go(); kill(); } }, o.act)); t._m = text;
    L.tost.append(t); const live = [...L.tost.children].filter(x => !x._x); if (live.length > (innerHeight < 520 ? 2 : 3)) { live[0]._x = true; live[0].remove(); } later(kill, o.ms || 3800);
  }

  // ───────────── ortak parçalar ─────────────
  const secim = (opts, val, set, title) => { const w = el('div.secim', { role: 'group', 'aria-label': title }); const draw = v => { fill(w, opts.map(([k, ad]) => btn('sec', { title: `${title}: ${ad}`, 'aria-pressed': String(k === v), click: () => { draw(k); set(k); } }, ad))); }; draw(val); return w; };
  const renkler = (val, set, dolu = []) => { const w = el('div.renkler', { role: 'group', 'aria-label': 'Renk' }); const draw = v => fill(w, PLAYER_COLORS.map((c, i) => btn('renk', { title: dolu.includes(c) ? 'Bu renk alınmış' : `Renk ${i + 1}`, disabled: dolu.includes(c), 'aria-pressed': String(c === v), style: `--c:${c}`, click: () => { draw(c); set(c); } }))); draw(val); return w; };
  const max = k => Math.max(...SPECIES_IDS.map(s => SPECIES[s][k])), OZ = [['speed', 'Hız'], ['turn', 'Çeviklik'], ['mass', 'Güç'], ['cap', 'Yük'], ['harvest', 'Toplama']];
  function yaratiklar(color, val, set, kisaMi) {
    const w = el('div.yaratiklar' + (kisaMi ? '.kisa' : ''), { role: 'group', 'aria-label': 'Yaratık' });
    const draw = v => fill(w, SPECIES_IDS.map(s => btn('yaratik', { title: SPECIES[s].desc, 'aria-pressed': String(s === v), click: () => { draw(s); set(s); } }, dev(s, w._c), el('b', null, SPECIES[s].ad),
      !kisaMi && el('div.oz', null, OZ.map(([k, ad]) => el('div', null, el('span', null, ad), el('i', { style: `--v:${(SPECIES[s][k] / max(k)) ** 1.6}` })))), !kisaMi && el('p', null, SPECIES[s].desc))));
    w._c = color; draw(val); w.renk = c => { w._c = c; draw(set.val()); }; return w;
  }
  const isimKutusu = () => el('input.yazi', { type: 'text', maxLength: 16, value: profil.name, placeholder: 'Gezgin', 'aria-label': 'Adın', autocomplete: 'off', spellcheck: false, on: { input: e => { profil.name = e.target.value.trim(); saveProfil(); } } });
  const satir = (ad, n) => el('div.satir', null, el('label', null, ad), n);
  const sayfa = (ad, geri, body, foot) => el('div.sayfa', null, el('header', null, geri && btn('yuvarlak', { title: 'Geri', click: geri }, ic('ok', 'ters')), el('h2', null, ad)), el('div.govde', null, body), foot && el('footer', null, foot));
  const kariyerEtiketi = () => { const u = unvan(kariyer.puan); return el('div.etiket.kariyer', { title: 'Kariyerin bu tarayıcıda saklanır' }, el('b', null, u.ad), el('span', null, kariyer.oyun ? `${NF.format(kariyer.oyun)} oyun, ${NF.format(kariyer.galibiyet)} galibiyet` : 'İlk yolculuğun seni bekliyor'), kariyer.enIyi > 0 && el('span', null, `En büyük servet ${num(kariyer.enIyi)}`),
    u.next && el('i.cubuk', { style: `--v:${(kariyer.puan - u.base) / (u.next[0] - u.base)}`, title: `${u.next[1]} unvanına ${num(u.next[0] - kariyer.puan)} puan` })); };

  // ───────────── menü ekranları ─────────────
  const E = {
    menu() {
      const s = api.savedSolo?.(), t = (c, ad, alt, f) => btn('tabela.' + c, { title: ad, click: f }, el('b', null, ad), alt && el('small', null, alt));
      return el('div.giris', null, logo(), el('nav.direk', null,
        s && t('bal.dev', 'Kaldığın Yerden Devam', `${s.name}, ${s.rank}. sırada, ${sure(s.duration - s.t)} kaldı`, () => api.resumeSolo()),
        t(s ? 'krem' : 'bal.dev', 'Tek Başına', 'Botlara karşı bir yolculuk', () => screen('solo')), t('krem', "Aynı Wi‑Fi'de", 'Arkadaşlarınla yarış', () => screen('rooms')),
        t('koyu', 'Nasıl Oynanır', '', () => modal('yardim')), t('koyu', 'Ayarlar', '', () => modal('ayar')), kariyerEtiketi()));
    },
    solo() {
      const setS = v => { profil.species = v; saveProfil(); }; setS.val = () => profil.species;
      const y = yaratiklar(profil.color, profil.species, setS);
      return sayfa('Yaratığını seç', () => screen('menu'), [y,
        el('div.ikili', null, el('div', null, satir('Adın', isimKutusu()), satir('Renk', renkler(profil.color, c => { profil.color = c; saveProfil(); y.renk(c); }))),
          el('div', null, satir('Rakip', secim([1, 2, 3, 4, 5, 6, 7].map(n => [n, String(n)]), profil.bots, v => { profil.bots = v; saveProfil(); }, 'Rakip sayısı')), satir('Zorluk', secim(ZORLUK.map((z, i) => [i, z]), profil.diff, v => { profil.diff = v; saveProfil(); }, 'Zorluk')),
            satir('Süre', secim(SURE.map(d => [d, `${d / 60} dk`]), profil.duration, v => { profil.duration = v; saveProfil(); }, 'Süre'))))],
      [api.savedSolo?.() && el('span.not', null, 'Yarım kalan oyunun silinir.'), btn('dugme.bal.buyuk', { title: 'Oyunu başlat', click: basla }, 'Yola Çık')]);
    },
    rooms() {
      const kod = el('input.yazi.kod', { type: 'text', inputMode: 'numeric', maxLength: 4, placeholder: '0000', 'aria-label': 'Oda kodu', autocomplete: 'off', on: { keydown: e => { if (e.key === 'Enter') katil(kod.value); }, input: () => { kod.value = kod.value.replace(/\D/g, ''); if (kod.value.length === 4) katil(kod.value); } } });
      E.liste = el('div.odalar'); odalar(E.rooms.son); const adr = el('div.adresler', null, el('span.not', null, 'Adres aranıyor…'));
      Promise.resolve(api.addresses?.()).catch(() => []).then(a => adresler(adr, a || []));
      return sayfa("Aynı Wi‑Fi'de oyna", () => screen('menu'), el('div.ikili.oda', null,
        el('div', null, satir('Adın', isimKutusu()), el('h3', null, 'Açık odalar'), E.liste),
        el('div', null, el('div.kutu', null, el('h3', null, 'Kendi odanı kur'), el('p', null, 'Yaratığını ve kuralları odada seçersin.'), btn('dugme.bal', { title: 'Oda kur', click: () => api.net({ m: 'create', ...kim(), opts: ayarlar() }) }, 'Oda Kur')),
          el('div.kutu', null, el('h3', null, 'Kodla katıl'), el('div.yan', null, kod, btn('dugme', { title: 'Odaya katıl', click: () => katil(kod.value) }, 'Katıl'))),
          el('div.kutu', null, el('h3', null, 'Arkadaşların bu adresi açsın'), adr))));
    },
    lobby(r) {
      const me = r.members.find(m => m.id === (r.me ?? E.lobiBen)) || [...r.members].reverse().find(m => m.name === (profil.name || 'Gezgin')) || r.members[0]; E.lobiBen = me.id;
      const patron = r.host === me.id, dolu = r.members.filter(m => m !== me).map(m => m.color), o = r.opts;
      const yolla = p => { Object.assign(profil, p); saveProfil(); api.net({ m: 'profile', ...kim(), ...p }); }, setO = p => { Object.assign(profil, p); saveProfil(); api.net({ m: 'opts', opts: { ...o, ...p } }); };
      profil.color = me.color; const setS = v => yolla({ species: v }); setS.val = () => me.species;
      const adr = el('div.adresler'); (E.adres ||= Promise.resolve(api.addresses?.()).catch(() => [])).then(a => adresler(adr, a || []));
      const p = sayfa('Oda', () => { api.net({ m: 'leave' }); E.lobiBen = null; screen('rooms'); }, el('div.ikili.oda', null,
        el('div', null, el('h3', null, `Yolcular ${r.members.length}/8`), el('div.uyeler', null, r.members.map(m => el('div.uye' + (m === me ? '.ben' : ''), { style: `--c:${m.color}` }, dev(m.species, m.color), el('b', null, m.name), el('span', null, m.on ? SPECIES[m.species].ad : 'Bağlantısı koptu'), m.id === r.host && ic('tac'))),
          Array.from({ length: Math.min(o.bots, 8 - r.members.length) }, () => el('div.uye.bot', null, ic('halk'), el('b', null, 'Bot'), el('span', null, ZORLUK[o.diff])))), adr),
        el('div', null, el('h3', null, 'Senin yaratığın'), yaratiklar(me.color, me.species, setS, true), el('p.not', null, SPECIES[me.species].desc), renkler(me.color, c => yolla({ color: c }), dolu),
          el('h3', null, patron ? 'Oyunun kuralları' : 'Kuralları oda sahibi seçiyor'),
          patron ? [satir('Bot', secim([0, 1, 2, 3, 4, 5, 6, 7].map(n => [n, String(n)]), o.bots, v => setO({ bots: v }), 'Bot sayısı')), satir('Zorluk', secim(ZORLUK.map((z, i) => [i, z]), o.diff, v => setO({ diff: v }), 'Zorluk')), satir('Süre', secim(SURE.map(d => [d, `${d / 60} dk`]), o.duration, v => setO({ duration: v }), 'Süre'))]
            : el('p', null, `${o.bots} bot, ${ZORLUK[o.diff].toLocaleLowerCase('tr')} zorluk, ${o.duration / 60} dakika`))),
      patron ? [r.members.length + o.bots < 2 && el('span.not', null, 'Yarışmak için en az bir bot ekle ya da birini bekle.'), btn('dugme.bal.buyuk', { title: 'Herkes için başlat', 'aria-disabled': String(r.members.length + o.bots < 2), click: () => api.net({ m: 'start' }) }, 'Başlat')] : el('span.not', null, 'Oda sahibinin başlatması bekleniyor…'));
      p.querySelector('header').append(btn('etiket.kodu', { title: 'Oda kodunu kopyala', click: () => kopyala(r.code) }, el('small', null, 'Oda kodu'), el('b', null, r.code), ic('kopya'))); return p;
    },
    loading: d => el('div.yukleme', null, logo(), el('p', null, d?.text || 'Dünya kuruluyor…')),
    end: d => bitis(d),
  };
  const kim = () => ({ name: profil.name || 'Gezgin', species: profil.species, color: profil.color }), ayarlar = () => ({ bots: profil.bots, diff: profil.diff, duration: profil.duration });
  const basla = () => { saveProfil(); api.startSolo({ ...kim(), ...ayarlar() }); };
  const katil = k => { if (!/^\d{4}$/.test(k)) return toast('Oda kodu 4 rakamdır', 'error'); api.net({ m: 'join', code: k, ...kim() }); };
  const kopyala = t => { const ok = () => toast('Kopyalandı: ' + t, 'good'); const eski = () => { const a = el('textarea', { value: t, style: 'position:fixed;opacity:0' }); document.body.append(a); a.select(); try { document.execCommand('copy') ? ok() : toast(t); } catch { toast(t); } a.remove(); }; navigator.clipboard?.writeText ? navigator.clipboard.writeText(t).then(ok, eski) : eski(); };
  const adresler = (w, a) => fill(w, a.length ? a.map(u => btn('adres', { title: 'Adresi kopyala', click: () => kopyala(u) }, el('span', null, u.replace(/^http:\/\//, '')), ic('kopya'))) : el('span.not', null, 'Ağ adresi bulunamadı. Bu bilgisayarın Wi‑Fi bağlantısını kontrol et.'));
  function odalar(l) {
    E.rooms.son = l; if (!E.liste) return;
    fill(E.liste, !l ? el('p.not', null, 'Odalar aranıyor…') : !l.length ? el('p.not', null, 'Henüz açık oda yok. İlk odayı sen kur, kodu arkadaşlarına söyle.') : l.map(r => el('div.odam', null, el('b', null, r.name), el('span', null, r.running ? 'Oyun sürüyor' : `${r.n}/8 yolcu`), el('code', null, r.code), btn('dugme.mini', { title: 'Odaya katıl', disabled: r.running || r.n >= 8, click: () => katil(r.code) }, 'Katıl'))));
  }

  function screen(ad, veri) {
    if (ad === 'offline') { fill(L.off, el('div.sayfa.dar', null, el('h2', null, 'Bağlantı koptu'), el('p', null, 'Yeniden bağlanılıyor. Şehrin bu sırada kendi başının çaresine bakıyor.'), el('div.bekle'), btn('dugme', { title: 'Oyundan çık', click: () => api.exit() }, 'Menüye dön'))); L.off.hidden = false; return; }
    L.off.hidden = true;
    if (ad === 'rooms' && veri) { E.rooms.son = Array.isArray(veri) ? veri : veri.rooms; if (cur === 'rooms') odalar(E.rooms.son); return; }
    if (ad === 'game' && cur === 'game') return;
    clearInterval(roomTimer); kapat(true); if (cur === 'game') L.tost.replaceChildren(); cur = ad; root.dataset.ekran = ad;
    L.hud.hidden = ad !== 'game'; L.menu.hidden = ad === 'game';
    if (ad === 'game') { L.menu.replaceChildren(); H.reset(); return; }
    const top = ad === 'lobby' ? L.menu.querySelector('.govde')?.scrollTop : 0;
    if (ad === 'rooms') { E.rooms.son = null; roomTimer = setInterval(() => api.net({ m: 'list' }), 3000); }
    fill(L.menu, E[ad](veri)); if (top) L.menu.querySelector('.govde').scrollTop = top;
    if (ad === 'rooms') api.net({ m: 'list' });
  }

  // ───────────── üst pencereler ─────────────
  let acik = null;
  const M = {
    duraklat: () => el('div.sayfa.dar', null, el('h2', null, extra.solo ? 'Mola' : 'Menü'), !extra.solo && el('p', null, 'Oyun arkada sürüyor.'), btn('dugme.bal', { title: 'Oyuna dön', click: () => kapat() }, 'Devam'), btn('dugme', { title: 'Ayarlar', click: () => modal('ayar', 'duraklat') }, 'Ayarlar'), btn('dugme', { title: 'Nasıl Oynanır', click: () => modal('yardim', 'duraklat') }, 'Nasıl Oynanır'),
      btn('dugme.kiremit', { title: 'Menüye dön', click: () => { kapat(true); api.exit(); } }, extra.solo ? 'Kaydet ve Çık' : 'Oyundan Çık')),
    ayar() {
      const s = api.settings || {}, kay = (k, ad) => satir(ad, el('input.kaydir', { type: 'range', min: 0, max: 1, step: 0.05, value: s[k] ?? 0.8, title: ad, 'aria-label': ad, style: `--v:${s[k] ?? 0.8}`, on: { input: e => { e.target.style.setProperty('--v', e.target.value); api.setSetting(k, +e.target.value); }, change: () => sfx('click') } }));
      return sayfa('Ayarlar', () => geri(), [satir('Görüntü', secim([[0, 'Hafif'], [1, 'Dengeli'], [2, 'Şölen']], s.quality ?? 1, v => api.setSetting('quality', v), 'Görüntü')), el('p.not', null, 'Oyun takılırsa Hafif seç.'), kay('master', 'Genel ses'), kay('music', 'Müzik'), kay('sfx', 'Efektler')]);
    },
    yardim() {
      const k = (i, ad, t) => el('div.adim', null, ic(i), el('b', null, ad), el('p', null, t)), t = (a, b) => el('div', null, el('kbd', null, a), el('span', null, b));
      return sayfa('Nasıl Oynanır', () => geri(), [el('p', null, 'Bir devin sırtında şehir kuruyorsun. Süre bittiğinde en zengin gezgin kazanır.'),
        el('div.adimlar', null, k('odun', 'Topla', 'Renkli yatakların üstünde dur, heyben kendiliğinden dolar.'), k('cekic', 'Kur', 'Sırtına ev ve atölye kur. Yan yana yakışan yapılar daha çok üretir.'), k('para', 'Sat', 'Her kentin fiyatı başkadır. Çok satarsan fiyat düşer, biraz bekle.'), k('buyu', 'Büyü', 'Altınla yaratığını büyüt: yeni karolar ve bir yetenek gelir.'), k('ihale', 'İhale yap', 'İstenen malı süresinde götür, normalin çok üstünde ödeme al.'), k('tos', 'Tosla', 'Koşarak rakibe çarp, yükü yere saçılsın. Kentlerde toslamak yasak.')),
        el('div.tuslar', null, t('W A S D', 'yürü'), t('Tıkla', 'oraya git'), t('Shift', 'koş, tosla'), t('H', 'böğür'), t('B', 'yapı kur'), t('E', 'kentte hepsini sat'), t('M', 'büyük harita'), t('F', 'sokağa in'), t('Tab', 'tam sıralama'), t('1 2 3', 'yetenek seç'), t('X', 'dur'), t('Esc', 'mola'))],
      Q.i < 0 && btn('dugme.mini', { title: 'İlk adımları yeniden göster', click: () => { Q.i = 0; store.set('egitim', 0); toast('İlk adımlar yeniden açıldı', 'good'); } }, 'İlk adımları yeniden göster'));
    },
    harita: () => buyukHarita(),
  };
  let oncekiModal = null;
  function modal(ad, once = null) { if (acik !== ad) sfx('open'); acik = ad; oncekiModal = once; fill(L.modal, M[ad]()); L.modal.hidden = false; L.modal.className = 'ortu ' + ad; if (cur === 'game' && ad === 'duraklat') api.pause?.(true); if (ad === 'harita') haritaCiz(true); }
  const geri = () => (oncekiModal ? modal(oncekiModal) : kapat());
  function kapat(sessiz) { if (!acik) return; const a = acik; acik = oncekiModal = null; L.modal.hidden = true; L.modal.replaceChildren(); if (cur === 'game' && a !== 'harita') api.pause?.(false); if (!sessiz) sfx('click'); }
  L.modal.addEventListener('pointerdown', e => { if (e.target === L.modal) geri(); });

  // ───────────── HUD iskeleti ─────────────
  const H = {}; const tip = (k, ad) => `${ad} (${k})`;
  H.para = el('b.sayi'); H.vergi = el('span'); H.nufus = el('b.sayi'); H.nufusAlt = el('span'); H.saat = el('b.sayi'); H.gun = el('div.gun', null, ic('gunes'), ic('ay')); H.saatK = el('div.saat', { title: 'Kalan süre' }, H.gun, H.saat);
  H.paraK = el('div.etiket.para', { title: 'Altının ve saniyelik vergi gelirin' }, ic('para'), H.para, H.vergi); H.nufusK = el('div.etiket.nufus', null, ic('halk'), H.nufus, H.nufusAlt);
  H.yukBar = el('i'); H.yukSayi = el('b.sayi'); H.mallar = el('div.mallar'); H.defter = el('div.defter'); H.yukBas = el('div.yukbas', null, ic('heybe'), el('div.bar', null, H.yukBar), H.yukSayi);
  H.yuk = el('section.yuk', { 'aria-label': 'Yük' }, H.yukBas, H.mallar, H.defter);
  H.gorev = el('section.gorev', { hidden: true }); H.sira = el('section.sira', { 'aria-label': 'Sıralama' });
  H.kucuk = el('canvas.kucukharita', { title: 'Haritaya tıkla, oraya git', width: 300, height: 300 });
  H.ihaleler = el('section.ihaleler', { 'aria-label': 'İhaleler' }); H.ihaleTus = btn('yuvarlak.ihaletus', { title: 'İhaleler', click: () => cls(H.sag, 'acik', !H.sag._cacik) }, ic('ihale'), H.ihaleN = el('em'));
  H.sag = el('div.sag', null, el('div.kure', null, H.kucuk, btn('yuvarlak.haritatus', { title: tip('M', 'Büyük harita'), click: () => modal('harita') }, ic('harita')), btn('yuvarlak.molatus', { title: tip('Esc', 'Menü'), click: () => modal('duraklat') }, ic('dur')), H.ihaleTus), H.sira, H.ihaleler);
  H.uyari = el('div.uyari', { hidden: true, role: 'alert' }); H.yetenek = el('section.yetenek', { hidden: true, 'aria-label': 'Yetenek seç' }); H.geri = el('div.gerisayim', { hidden: true });
  H.orta = el('div.orta', null, H.saatK, H.uyari, H.yetenek);
  H.nefesI = el('i'); H.nefes = el('div.nefes', { title: 'Nefes: koştukça azalır' }, H.nefesI);
  H.tepsi = el('section.tepsi', { hidden: true, 'aria-label': 'Yapılar' });
  H.yapi = btn('eylem.yap', { title: tip('B', 'Yapı kur'), click: () => insa() }, ic('cekic'), el('span', null, 'Yapı'));
  H.buyuBar = el('i'); H.buyuAd = el('b'); H.buyuB = el('span'); H.buyu = btn('eylem.buyut', { title: 'Yaratığını büyüt: yeni karolar ve bir yetenek', click: () => cmd({ t: 'grow' }) }, H.buyuBar, ic('buyu'), el('div', null, H.buyuAd, H.buyuB));
  H.bogur = btn('eylem.bogur', { title: tip('H', 'Böğür'), click: () => api.cmd({ t: 'honk' }) }, ic('boru'), el('span', null, 'Böğür')); H.sokak = btn('eylem.sokaga', { title: tip('F', 'Şehrinin sokaklarında gez'), click: () => api.setMode(extra.mode === 'sokak' ? 'gez' : 'sokak') }, ic('goz'), H.sokakAd = el('span', null, 'Sokak'));
  H.alt = el('div.alt', null, H.tepsi, H.nefes, el('div.eylemler', null, H.yapi, H.buyu, H.bogur, H.sokak));
  H.etiketler = el('div.etiketler'); H.kol = el('div.kol', { 'aria-label': 'Yön kolu' }, el('i')); H.kos = el('button.kosu', { type: 'button', title: 'Koş ve tosla' }, ic('kos'), el('span', null, 'Koş'));
  H.sol = el('div.sol', null, el('div.ust', null, H.paraK, H.nufusK), H.yuk, H.gorev);
  L.hud.append(H.etiketler, H.sol, H.orta, H.sag, H.alt, H.kol, H.kos, H.geri);

  let sel = null, kat = 'halk', yik = false, saticiKapali = -1, tumSira = false, gorPara = 0, sonT = 0, ihaleMap = new Map(), malMap = new Map(), satirMap = new Map(), etMap = new Map(), kentMap = new Map(), tepsiAnahtar = '', seri = null, lider = null, liderAday = null, liderT = 0, doluT = 0, zipT = 0, gorulen = new Set(), son60 = false, islenmisSat = false, onceki = null, yetKucuk = false, yetAnahtar = '';
  H.reset = () => { sel = null; saticiKapali = -1; tumSira = false; gorPara = 0; sonT = 0; lider = liderAday = null; doluT = zipT = 0; gorulen = new Set(); son60 = false; islenmisSat = false; onceki = null; tepsiAnahtar = yetAnahtar = ''; yetKucuk = false; satirMap.clear(); H.defter.replaceChildren(); H.defter._k = ''; for (const m of [ihaleMap, malMap]) { for (const v of m.values()) v.n.remove(); m.clear(); } for (const m of [etMap, kentMap]) { for (const v of m.values()) v.remove(); m.clear(); } L.tost.replaceChildren(); H.gorev._k = ''; };

  H.sira.addEventListener('click', () => { tumSira = !tumSira; sfx('click'); });
  const benim = () => state?.players.find(p => p.id === meId);
  const insa = () => api.setMode(extra.mode === 'insa' ? 'gez' : 'insa');
  const birak = () => { if (sel == null) return; sel = null; tepsiAnahtar = ''; api.select?.(null); };

  // dokunmatik kol
  { let id = null, bx = 0, by = 0, r = 50, m = { thr: 0, turn: 0, boost: false }; const knob = H.kol.firstChild, yolla = () => api.move?.(m.thr || m.turn || m.boost ? { ...m } : null);
    const kur = e => { let x = (e.clientX - bx) / r, y = (e.clientY - by) / r; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } knob.style.transform = `translate(${x * r * 0.6}px,${y * r * 0.6}px)`; if (Math.hypot(x, y) < 0.18) { m.thr = m.turn = 0; } else { m.turn = Math.abs(x) < 0.12 ? 0 : -x; m.thr = y > 0.55 ? -0.5 : Math.max(0.35, -y + Math.abs(x) * 0.4); } yolla(); };
    const bit = e => { if (e.pointerId !== id) return; id = null; m.thr = m.turn = 0; knob.style.transform = ''; yolla(); };
    H.kol.addEventListener('pointerdown', e => { const b = H.kol.getBoundingClientRect(); id = e.pointerId; H.kol.setPointerCapture(id); bx = b.x + b.width / 2; by = b.y + b.height / 2; r = b.width / 2; kur(e); });
    H.kol.addEventListener('pointermove', e => { if (e.pointerId === id) kur(e); }); H.kol.addEventListener('pointerup', bit); H.kol.addEventListener('pointercancel', bit);
    const kos = v => e => { e.preventDefault(); if (m.boost === v) return; if (v) H.kos.setPointerCapture(e.pointerId); m.boost = v; H.kos.classList.toggle('basili', v); yolla(); };
    H.kos.addEventListener('pointerdown', kos(true)); H.kos.addEventListener('pointerup', kos(false)); H.kos.addEventListener('pointercancel', kos(false)); }

  // ───────────── harita ─────────────
  let zemin = null, zeminSeed = null; const G = WORLD_R + 25;
  function zeminKur() {
    if (zeminSeed === world.seed) return; zeminSeed = world.seed; const n = 230, c = zemin = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n), rgb = {};
    for (const b in BIOMES) { const v = parseInt(BIOMES[b].ground.slice(1), 16); rgb[b] = [v >> 16, (v >> 8) & 255, v & 255]; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n * 2 - 1) * G, z = ((j + 0.5) / n * 2 - 1) * G, k = (j * n + i) * 4; if (Math.hypot(x, z) > WORLD_R + 8) continue;
      const w = world.weights(x, z); let r = 0, gg = 0, b = 0; for (const q in w) if (w[q]) { r += rgb[q][0] * w[q]; gg += rgb[q][1] * w[q]; b += rgb[q][2] * w[q]; }
      const h = world.height(x, z), s = 1 + clamp(Math.round((h - world.height(x + 9, z + 9)) * 0.7) * 0.09, -0.2, 0.18); im.data[k] = r * s; im.data[k + 1] = gg * s; im.data[k + 2] = b * s; im.data[k + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }
  function haritaBoya(cv, buyuk) {
    zeminKur(); const g = cv.getContext('2d'), n = cv.width, u = n / 300 * (buyuk ? 0.62 : 1), P = v => (v / G + 1) / 2 * n, me = benim(); g.clearRect(0, 0, n, n); g.imageSmoothingQuality = 'high'; g.drawImage(zemin, 0, 0, n, n);
    g.lineJoin = g.lineCap = 'round'; g.strokeStyle = K; g.lineWidth = 7 * u; g.beginPath(); g.arc(n / 2, n / 2, WORLD_R / G * n / 2, 0, 7); g.stroke();
    const daire = (x, z, r, f, s, w = 2.5) => { g.beginPath(); g.arc(P(x), P(z), r, 0, 7); if (f) { g.fillStyle = f; g.fill(); } if (s) { g.strokeStyle = s; g.lineWidth = w * u; g.stroke(); } };
    for (const s of state.storms) { g.globalAlpha = 0.45; daire(s.x, s.z, s.r / G * n / 2, '#8fdcf0', '#fff'); g.globalAlpha = 1; }
    for (const f of world.fields) { const o = state.fields[f.id] / f.max, r = (f.rich ? 8.5 : 6.5) * u; daire(f.x, f.z, r, K + 'cc', K); g.fillStyle = GOODS[f.good].color; g.beginPath(); g.moveTo(P(f.x), P(f.z)); g.arc(P(f.x), P(f.z), r - u, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * o); g.fill(); }
    for (const l of state.loot) { g.fillStyle = '#fff1dc'; g.fillRect(P(l.x) - 2 * u, P(l.z) - 2 * u, 4 * u, 4 * u); }
    const istek = new Set(state.contracts.map(c => c.town));
    for (const t of world.towns) { const x = P(t.x), y = P(t.z), r = 9 * u; g.beginPath(); g.moveTo(x - r, y + r * 0.8); g.lineTo(x - r, y - r * 0.2); g.lineTo(x, y - r * 1.2); g.lineTo(x + r, y - r * 0.2); g.lineTo(x + r, y + r * 0.8); g.closePath(); g.fillStyle = '#fff1dc'; g.strokeStyle = K; g.lineWidth = 3 * u; g.stroke(); g.fill(); if (istek.has(t.id)) { g.beginPath(); g.arc(x + r, y - r, 5 * u, 0, 7); g.fillStyle = '#d9583b'; g.fill(); g.lineWidth = 2 * u; g.stroke(); }
      if (buyuk) { g.font = `700 ${15 * u * 1.35}px ${getComputedStyle(root).fontFamily}`; g.textAlign = 'center'; g.lineWidth = 6 * u; g.strokeStyle = K; g.strokeText(t.ad, x, y + 30 * u); g.fillStyle = '#fff1dc'; g.fillText(t.ad, x, y + 30 * u); } }
    const nabiz = 0.5 + 0.5 * Math.sin(performance.now() / 160);
    for (const m of state.meteors) if (meteorVisible(state, me, m)) { const x = P(m.x), y = P(m.z), r = (9 + (state.t < m.land ? nabiz * 4 : 0)) * u; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fillStyle = '#ffe27a'; g.strokeStyle = K; g.lineWidth = 3 * u; g.stroke(); g.fill(); }
    if (state.worm) daire(state.worm.x, state.worm.z, (7 + nabiz * 3) * u, '#d9583b', '#fff1dc');
    const ok = (p, r, f, s) => { const x = P(p.x), y = P(p.z), a = p.h; g.save(); g.translate(x, y); g.rotate(-a); g.beginPath(); g.moveTo(0, r * 1.35); g.lineTo(r * 0.95, -r * 0.8); g.lineTo(0, -r * 0.35); g.lineTo(-r * 0.95, -r * 0.8); g.closePath(); g.lineWidth = 5 * u; g.strokeStyle = s; g.stroke(); g.fillStyle = f; g.fill(); g.restore(); };
    for (const p of state.players) if (p.id !== meId) ok(p, 7.5 * u, p.color, K); if (!me) return;
    if (me.goal) { g.setLineDash([5 * u, 6 * u]); g.beginPath(); g.moveTo(P(me.x), P(me.z)); g.lineTo(P(me.goal.x), P(me.goal.z)); g.strokeStyle = '#fff1dc'; g.lineWidth = 3 * u; g.stroke(); g.setLineDash([]); }
    ok(me, 11 * u, me.color, '#fff1dc');
  }
  const haritaNokta = (cv, e) => { const b = cv.getBoundingClientRect(); return { x: ((e.clientX - b.x) / b.width * 2 - 1) * G, z: ((e.clientY - b.y) / b.height * 2 - 1) * G }; };
  H.kucuk.addEventListener('click', e => { if (!state) return; const p = haritaNokta(H.kucuk, e); if (Math.hypot(p.x, p.z) < G) { sfx('click'); api.goto(p.x, p.z, e.shiftKey); } });
  const HB = {};
  function buyukHarita() {
    HB.cv = el('canvas', { width: 1000, height: 1000 }); HB.bilgi = el('div.bilgi'); HB.sec = null; HB.sabit = false;
    const bul = p => { let b = null, d = 75; for (const t of world.towns) { const r = hyp(t, p); if (r < d) { d = r; b = { t }; } } for (const f of world.fields) { const r = hyp(f, p); if (r < Math.min(d, 60)) { d = r; b = { f }; } } return b; };
    const git = (x, z) => { api.goto(x, z, false); kapat(); };
    HB.cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { const b = bul(haritaNokta(HB.cv, e)); HB.cv.style.cursor = b ? 'pointer' : 'crosshair'; if (b) { HB.sec = b; haritaBilgi(); } } });
    HB.cv.addEventListener('click', e => { const p = haritaNokta(HB.cv, e), b = bul(p); if (Math.hypot(p.x, p.z) > G) return; if (b && root.classList.contains('dokun')) { HB.sec = b; haritaBilgi(); return; } const h = b?.t || b?.f || p; git(h.x, h.z); });
    HB.git = git; haritaBilgi(); return el('div.sayfa.haritali', null, HB.cv, HB.bilgi, btn('yuvarlak.kapa', { title: tip('Esc', 'Haritayı kapat'), click: () => kapat() }, ic('carpi')));
  }
  function haritaBilgi() {
    const me = benim(), b = HB.sec; if (!me) return; const gitB = o => btn('dugme.bal', { title: 'Oraya git', click: () => HB.git(o.x, o.z) }, 'Oraya git');
    if (b?.t) { const t = b.t, l = GOOD_IDS.map(g => ({ g, u: unitPrice(state, world, me, t.id, g), r: t.mult[g] * state.pressure[t.id][g] })).sort((x, y) => (me.cargo[y.g] ? 1 : 0) - (me.cargo[x.g] ? 1 : 0) || y.r - x.r);
      fill(HB.bilgi, el('h2', null, t.ad), el('p', null, BIYOM_KENT[t.biome]), el('div.fiyatlar', null, l.map(q => el('div' + (me.cargo[q.g] ? '.var' : ''), null, ic(q.g), el('span', null, GOODS[q.g].ad), el('b.sayi', null, NF.format(q.u)), oran(q.r)))), gitB(t)); return; }
    if (b?.f) { const f = b.f; fill(HB.bilgi, el('h2', null, `${GOODS[f.good].ad} yatağı`), el('p', null, `${BIOMES[f.biome].ad}${f.rich ? ', zengin damar' : ''}`), el('div.bar', null, el('i', { style: `--v:${state.fields[f.id] / f.max}` })), el('p', null, `${NF.format(state.fields[f.id])} / ${f.max} kaldı`), gitB(f)); return; }
    fill(HB.bilgi, el('h2', null, 'Harita'), el('p', null, root.classList.contains('dokun') ? 'Bir kente ya da yatağa dokun, fiyatını ve doluluğunu gör.' : 'Fiyatları ve doluluğu görmek için kentin ya da yatağın üstüne gel. Tıklarsan oraya yürürsün.'),
      el('div.lejant', null, world.order.map(o => el('div', null, el('i', { style: `background:${BIOMES[o].ground}` }), el('span', null, BIOMES[o].ad), ic(BIOMES[o].good), el('span', null, GOODS[BIOMES[o].good].ad)))), el('p.not', null, 'Kırmızı noktalı kentte ihale var. Yıldız: göktaşı. Kırmızı daire: solucan.'));
  }
  let haritaT = 0; function haritaCiz(zorla) { if (acik !== 'harita' || !state) return; const n = performance.now(); if (!zorla && n - haritaT < 110) return; haritaT = n; haritaBoya(HB.cv, true); }
  const oran = r => { const v = Math.round((r - 1) * 100); return el('em.oran' + (v >= 4 ? '.art' : v <= -4 ? '.eks' : ''), null, v >= 4 ? `▲${v}` : v <= -4 ? `▼${-v}` : '•'); };

  // ───────────── yapı tepsisi ve karo paneli ─────────────
  function tepsi(me) {
    const n = LEVELS[me.level - 1].tiles, t = sel != null && sel < n ? me.tiles[sel] : null, ac = extra.mode === 'insa' || sel != null; if (sel != null && sel >= n) sel = null;
    H.tepsi.hidden = !ac; cls(L.hud, 'insada', ac); if (!ac) { tepsiAnahtar = ''; return; }
    const bos = me.tiles.slice(0, n).filter(x => !x).length, pl = extra.placing, mv = extra.moving, hov = extra.hover;
    const k = pl ? `p${pl}|${hov}` : mv != null ? `m${mv}|${me.tiles[mv]?.type}` : t ? `t${sel}|${t.type}|${t.level}|${t.off}|${yik}|${me.tiles.map(x => (x ? x.type[0] + x.level + (x.off ? 0 : 1) : '-')).join('')}|${me.perks.length}` : `k${kat}|${sel}|${bos}|${me.level}|${me.perks.length}`;
    if (k !== tepsiAnahtar) {
      if (!t) yik = false; tepsiAnahtar = k; H.tepsi.className = 'tepsi ' + (pl || mv != null ? 'ipucu' : t ? 'karo' : 'katalog');
      if (pl) {
        const m = hov >= 0 && hov < n && !me.tiles[hov] ? adjacency(me.tiles, hov, pl) : 0;
        fill(H.tepsi, yapiImg(pl), el('div', null, el('b', null, `${BUILDINGS[pl].ad} için boş bir karo seç`), el('p', null, m > 1 ? `Bu karoda komşuluk bonusu +${yuz(m - 1)}` : komsuMetni(pl) || 'Nereye koysan olur.')), btn('dugme.mini', { title: 'Vazgeç (Esc)', click: () => { api.placing(null); tepsiAnahtar = ''; } }, 'Vazgeç'));
      } else if (mv != null) fill(H.tepsi, me.tiles[mv] && yapiImg(me.tiles[mv].type, me.tiles[mv].level), el('div', null, el('b', null, 'Yeni yerini seç'), el('p', null, 'Dolu bir karo seçersen iki yapı yer değiştirir.')), btn('dugme.mini', { title: 'Vazgeç (Esc)', click: () => { api.moving(null); tepsiAnahtar = ''; } }, 'Vazgeç'));
      else if (t) karo(me, t); else katalog(me, n, bos);
    }
    if (H.kartlar && !pl && mv == null && !t) for (const c of H.kartlar) cls(c, 'yok', me.gold < c._f || (!bos && sel == null));
    if (H.yuks && t) { cls(H.yuks, 'yok', me.gold < H.yuks._f); if (H.durum) { const r = BUILDINGS[t.type].recipe; txt(H.durum, t.off ? 'Kapalı: işçi kullanmıyor, üretmiyor' : !r ? (me.d.eff < 1 && BUILDINGS[t.type].workers ? `İşçi eksik, verim ${yuz(me.d.eff)}` : 'Çalışıyor') : t.on ? (me.d.eff < 1 ? `İşçi eksik, verim ${yuz(me.d.eff)}` : 'Üretiyor') : `Bekliyor: ${Object.entries(r.in).filter(([g, q]) => (me.cargo[g] || 0) < q).map(([g]) => GOODS[g].ad).join(' ve ')} lazım`); cls(H.durum, 'dert', !t.off && ((r && !t.on) || (me.d.eff < 1 && BUILDINGS[t.type].workers))); } }
  }
  function katalog(me, n, bos) {
    const alt = el('p.aciklama'), genel = sel != null ? 'Bu boş karoya ne kurulsun?' : bos ? `${bos} boş karo var. Bir yapı seç, sonra karoya tıkla.` : 'Boş karo kalmadı. Büyü ya da bir yapıyı yık.'; alt.textContent = genel;
    H.kartlar = BUILDING_IDS.filter(b => BUILDINGS[b].cat === kat).map(b => {
      const B = BUILDINGS[b], f = buildCost(b, 1, me.perks), r = B.recipe, anlat = () => { alt.textContent = [r ? '' : B.desc, B.workers ? `${B.workers} işçi ister.` : '', komsuMetni(b)].filter(Boolean).join(' '); };
      const c = btn('kart', { title: `${B.ad}: ${B.desc}`, on: { pointerenter: anlat, focus: anlat, pointerleave: () => { alt.textContent = genel; } }, click: () => { const p = benim(); if (p.gold < f) { sfx('error'); return toast(`${num(f - p.gold)} altın daha lazım`, 'error'); } if (sel != null) { const s = sel; cmd({ t: 'build', tile: s, type: b }).then(x => { if (x.ok) tepsiAnahtar = ''; }); } else if (!bos) toast('Boş karo yok. Büyü ya da bir yapıyı yık.', 'error'); else api.placing(b); } },
        yapiImg(b), el('b', null, B.ad), r ? el('div.tarif', null, Object.entries(r.in).map(([g, q]) => [q > 1 && el('span', null, q), ic(g)]), ic('ok'), ic(r.out)) : el('div.tarif', null, el('span', null, etki(b, 1)[0])), el('div.fiyat', null, ic('para'), el('b.sayi', null, NF.format(f)), B.workers ? [ic('halk'), el('span', null, B.workers)] : null)); c._f = f; return c; });
    fill(H.tepsi, el('div.sekmeler', { role: 'tablist' }, Object.entries(CATS).map(([k, ad]) => btn('sekme', { title: ad, role: 'tab', 'aria-selected': String(k === kat), click: () => { kat = k; tepsiAnahtar = ''; tepsi(benim()); } }, ad)), btn('yuvarlak.kapa', { title: 'Kapat', click: () => { birak(); if (extra.mode === 'insa') api.setMode('gez'); } }, ic('carpi'))), el('div.kartlar', null, H.kartlar), alt);
  }
  function karo(me, t) {
    const B = BUILDINGS[t.type], m = adjacency(me.tiles, sel), mx = B.max || MAX_BLEVEL, ust = t.level < mx, f = ust ? buildCost(t.type, t.level + 1, me.perks) : 0; let geriO = 0; for (let l = 1; l <= t.level; l++) geriO += buildCost(t.type, l, me.perks);
    H.durum = el('p.durum'); H.yuks = ust ? btn('dugme.bal', { title: `Sonraki seviye: ${etki(t.type, t.level + 1, m).join(', ')}`, click: () => cmd({ t: 'upgrade', tile: sel }) }, el('span', null, 'Yükselt'), el('b.sayi', null, NF.format(f))) : el('span.enust', null, 'En üst seviye'); H.yuks._f = f;
    const kom = NEIGH[sel].filter(j => me.tiles[j] && !me.tiles[j].off && B.adj[me.tiles[j].type]).map(j => `${BUILDINGS[me.tiles[j].type].ad} +${yuz(B.adj[me.tiles[j].type])}`);
    fill(H.tepsi, el('div.portre', null, yapiImg(t.type, t.level), el('div.yildizlar', { title: `Seviye ${t.level}` }, Array.from({ length: mx }, (_, i) => el('i' + (i < t.level ? '.on' : ''))))),
      el('div.bilgi', null, el('h3', null, B.ad), el('p.etki', null, etki(t.type, t.level, m).join(', ')), ust && el('p.sonra', null, `Yükselince ${etki(t.type, t.level + 1, m).join(', ')}`), H.durum, el('p.not', null, kom.length ? `Komşuluk ×${N1.format(m)}: ${kom.join(', ')}` : komsuMetni(t.type) || B.desc)),
      el('div.isler', null, H.yuks, el('div.yan', null, btn('dugme.mini', { title: 'Başka karoya taşı', click: () => api.moving(sel) }, ic('tas'), 'Taşı'), btn('dugme.mini', { title: t.off ? 'Yeniden çalıştır' : 'Kapat: işçileri serbest kalır', click: () => cmd({ t: 'toggle', tile: sel }) }, ic('guc'), t.off ? 'Aç' : 'Kapat'),
        btn('dugme.mini' + (yik ? '.kiremit' : ''), { title: `Yık, ${num(geriO * RULES.sellback)} altın geri al`, click: () => { if (!yik) { yik = true; const s = sel; later(() => { if (yik && sel === s) yik = false; }, 3000); } else { const s = sel; yik = false; cmd({ t: 'demolish', tile: s }).then(() => { tepsiAnahtar = ''; }); } } }, ic('yik'), yik ? `Yık +${num(geriO * RULES.sellback)}` : 'Yık'))),
      btn('yuvarlak.kapa', { title: 'Kapat', click: birak }, ic('carpi')));
  }

  // ───────────── yük ve satış ─────────────
  const enIyiKent = (me, g) => world.towns.reduce((a, t) => { const u = unitPrice(state, world, me, t.id, g); return u > a.u ? { t, u } : a; }, { u: -1 });
  function yuk(me) {
    const n = load(me), v = n / me.d.cap; css(H.yukBar, '--v', clamp(v, 0, 1).toFixed(3)); txt(H.yukSayi, `${n}/${me.d.cap}`); cls(H.yukBas, 'dolu', v >= 0.99);
    const ids = GOOD_IDS.filter(g => me.cargo[g]).sort((a, b) => GOODS[b].price - GOODS[a].price), satis = me.town >= 0 && saticiKapali !== me.town && extra.mode === 'gez' && sel == null; if (me.town < 0) saticiKapali = -1;
    cls(H.yuk, 'satis', satis); cls(H.yuk, 'bos', !ids.length); cls(L.hud, 'kentte', satis);
    if (!satis) {
      for (const [g, c] of malMap) if (!me.cargo[g]) { c.n.remove(); malMap.delete(g); }
      ids.forEach((g, i) => { let c = malMap.get(g); if (!c) { const s = el('b.sayi'); c = { s, n: btn('mal', { click: () => cmd({ t: 'keep', good: g }) }, ic(g), s, ic('kilit', 'kilitli')) }; malMap.set(g, c); H.mallar.append(c.n); }
        const q = me.cargo[g]; if (c.q !== undefined && q > c.q) { c.n.classList.remove('hop'); void c.n.offsetWidth; c.n.classList.add('hop'); } c.q = q; txt(c.s, String(q)); css(c.n, 'order', i); const kp = !!me.keep[g]; if (c.kp !== kp) { c.kp = kp; cls(c.n, 'sakli', kp); c.n.title = `${GOODS[g].ad}: ${kp ? 'saklanıyor, tıkla ki satılsın' : 'tıkla, toplu satışta sakla'}`; } }); return;
    }
    const T = world.towns[me.town], ih = state.contracts.filter(c => c.town === me.town), k = `${me.town}|${ids}|${ih.map(c => c.id)}`;
    if (H.defter._k !== k) {
      H.defter._k = k; satirMap.clear();
      const rows = ids.map(g => { const r = { q: el('b.sayi'), u: el('b.sayi'), o: el('em.oran'), h: el('small'), t: el('b.sayi') };
        r.kil = btn('yuvarlak.saklat', { title: 'Toplu satışta sakla', click: () => cmd({ t: 'keep', good: g }) }, ic('acik'), ic('kilit')); r.on = btn('dugme.mini.on', { title: '10 tane sat', click: () => cmd({ t: 'sell', good: g, qty: 10 }) }, '10'); r.sat = btn('dugme.mini.bal', { title: `Bütün ${GOODS[g].ad} yükünü sat`, click: () => cmd({ t: 'sell', good: g }) }, 'Sat ', r.t);
        r.n = el('div.satirm', null, r.kil, el('span.kac', null, ic(g), r.q), el('span.ad', null, el('b', null, GOODS[g].ad), r.h), el('span.birim', null, r.u, r.o), r.on, r.sat); satirMap.set(g, r); return r.n; });
      H.ihRows = ih.map(c => ({ c, b: btn('dugme.mini.bal', { title: 'İhaleyi teslim et', click: () => cmd({ t: 'contract', id: c.id }) }, 'Teslim et') }));
      H.top = el('b.sayi'); H.hepsi = btn('dugme.bal.hepsi', { title: tip('E', 'Kilitli olmayan her şeyi sat'), click: () => cmd({ t: 'sellAll' }) }, 'Hepsini Sat', H.top);
      fill(H.defter, el('header', null, el('h3', null, T.ad), el('span', null, 'En çok aradığı', T.likes.map(g => { const i = ic(g); i.append(document.createElementNS('http://www.w3.org/2000/svg', 'title')); i.lastChild.textContent = GOODS[g].ad; return i; })), btn('yuvarlak.kapa', { title: 'Satış defterini kapat', click: () => { saticiKapali = me.town; } }, ic('carpi'))),
        el('div.satirlar', null, H.ihRows.map(r => el('div.teslim', null, ic(r.c.good), el('span', null, el('b', null, `${r.c.qty} ${GOODS[r.c.good].ad}`), r.s = el('small')), el('b.odul', null, ic('para'), num(contractReward(me, r.c))), r.b)), rows.length ? rows : el('p.not', null, 'Heyben boş. Bir yataktan mal topla, buraya getir.')), ids.length > 0 && H.hepsi);
    }
    let top = 0; for (const g of ids) { const r = satirMap.get(g), q = me.cargo[g], u = unitPrice(state, world, me, me.town, g), or = T.mult[g] * state.pressure[me.town][g], pc = Math.round((or - 1) * 100), tot = quote(state, world, me, me.town, g, q).total, kp = !!me.keep[g], b = enIyiKent(me, g);
      if (!kp) top += tot; txt(r.q, String(q)); txt(r.u, NF.format(u)); txt(r.o, pc >= 4 ? `▲${pc}` : pc <= -4 ? `▼${-pc}` : '•'); cls(r.o, 'art', pc >= 4); cls(r.o, 'eks', pc <= -4); txt(r.t, num(tot)); txt(r.h, b.t.id === me.town || b.u < u * 1.05 ? 'En iyisi burada' : `${b.t.ad} ${NF.format(b.u)}`); cls(r.h, 'iyi', b.t.id === me.town || b.u < u * 1.05); cls(r.n, 'sakli', kp); cls(r.on, 'gizle', q <= 10); }
    if (ids.length) { txt(H.top, num(top)); H.hepsi.setAttribute('aria-disabled', String(!top)); }
    for (const r of H.ihRows) { const var_ = me.cargo[r.c.good] || 0, ok = var_ >= r.c.qty; txt(r.s, ok ? 'Hazır' : `Sende ${var_} var`); r.b.setAttribute('aria-disabled', String(!ok)); }
  }

  // ───────────── ihale, sıralama, etiketler ─────────────
  function ihaleler(me) {
    const L2 = state.contracts; for (const [id, c] of ihaleMap) if (!L2.some(x => x.id === id)) { c.n.remove(); ihaleMap.delete(id); }
    let hazir = 0; for (const c of L2) { let r = ihaleMap.get(c.id); const T = world.towns[c.town];
      if (!r) { r = { v: el('span.kacvar'), b: el('i'), t: el('span.sure.sayi'), o: el('b.odul') }; r.n = btn('ihale', { title: `${T.ad} kentine git`, click: () => api.goto(T.x, T.z, false) }, el('span.mal2', null, ic(c.good), el('b.sayi', null, c.qty)), el('span.kim', null, el('b', null, GOODS[c.good].ad), el('small', null, T.ad)), el('span.para2', null, r.o, r.v), r.t, el('div.bar', null, r.b), el('span.gitsin', null, 'Oraya git')); ihaleMap.set(c.id, r); H.ihaleler.append(r.n); }
      const v = me.cargo[c.good] || 0, k = c.until - state.t, ok = v >= c.qty; hazir += ok; txt(r.o, '+' + num(contractReward(me, c))); txt(r.v, ok ? 'Hazır' : `${v}/${c.qty}`); cls(r.n, 'hazir', ok); cls(r.n, 'az', k < 40); css(r.b, '--v', (k / RULES.contractTTL).toFixed(2)); txt(r.t, sure(k)); }
    txt(H.ihaleN, String(L2.length)); cls(H.ihaleTus, 'hazir', hazir); H.ihaleTus.hidden = !L2.length;
  }
  function siralama(me) {
    const R = ranking(state), mi = R.indexOf(me); let l = tumSira ? R : R.slice(0, 3); if (!tumSira && mi > 2) l = [...l, me]; const k = l.map(p => p.id + p.name).join() + tumSira; cls(H.sira, 'tum', tumSira);
    if (H.sira._k !== k) { H.sira._k = k; H.satirlar = l.map(p => { const r = { p: p.id, s: el('b.no'), w: el('b.sayi'), f: el('small.sayi'), l: el('small.sv') }; r.n = el('div.srow' + (p === me ? '.ben' : ''), { style: `--c:${p.color}` }, r.s, el('span', null, p.name), r.l, r.f, r.w); return r; }); fill(H.sira, H.satirlar.map(r => r.n)); H.sira.title = 'Sıralama (Tab: herkesi göster). Küçük sayı sana olan fark.'; }
    for (const r of H.satirlar) { const p = state.players.find(q => q.id === r.p), fark = p.worth - me.worth; txt(r.s, String(R.indexOf(p) + 1)); txt(r.w, kisa(p.worth)); txt(r.f, p === me ? '' : (fark >= 0 ? '+' : '−') + kisa(Math.abs(fark))); cls(r.f, 'onde', fark > 0); txt(r.l, `Sv ${p.level}`); }
    return R;
  }
  function etiketle() {
    const uygula = (map, l, kur, s) => { for (const o of l || []) { let n = map.get(o.id); if (!n) { n = kur(o); if (!n) continue; map.set(o.id, n); H.etiketler.append(n); } if (n._v !== o.vis) { n._v = o.vis; n.style.visibility = o.vis ? 'visible' : 'hidden'; } if (o.vis) n.style.transform = `translate3d(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px,0) translate(-50%,-100%) scale(${s(o)})`; } };
    const olc = o => clamp(1.12 - (o.dist || 0) / 1400, 0.62, 1).toFixed(2);
    uygula(etMap, extra.labels, o => { const p = state.players.find(q => q.id === o.id); if (!p) return null; const n = el('div.rakip', { style: `--c:${p.color}` }, el('b.no'), el('span', null, p.name)); n._no = n.firstChild; return n; }, olc);
    uygula(kentMap, extra.townLabels, o => { const t = world.towns[o.id]; return t && el('div.kentad', null, t.ad); }, olc);
  }

  // ───────────── ilk adımlar ─────────────
  const Q = { i: store.get('egitim', 0) }; if (!Number.isInteger(Q.i)) Q.i = 0;
  const yakin = (me, l) => l.reduce((a, b) => (hyp(b, me) < hyp(a, me) ? b : a));
  const git = o => api.goto(o.x, o.z, false), rec = t => t && BUILDINGS[t.type].recipe, iyiKent = me => { const g = Object.keys(me.cargo).sort((a, b) => me.cargo[b] * GOODS[b].price - me.cargo[a] * GOODS[a].price)[0]; if (!g) return yakin(me, world.towns); return world.towns.reduce((a, t) => { const p = unitPrice(state, world, me, t.id, g) * 1000 / (900 + hyp(t, me)); return p > a.p ? { t, p } : a; }, { p: -1 }).t; };
  const ADIM = [
    { i: 'odun', ad: 'Bir yatağa yürü', t: 'Haritadaki renkli daireler hammadde yataklarıdır.', ok: m => m.field >= 0 || m.stats.harvested > 0, b: 'Yatağa git', f: m => git(yakin(m, world.fields.filter(f => state.fields[f.id] > f.max * 0.5))) },
    { i: 'heybe', ad: 'Heybeni doldur', t: 'Yatağın üstünde dur, mal kendiliğinden yüklenir.', ok: m => load(m) >= m.d.cap * 0.6 || m.stats.sold > 0, v: m => load(m) / (m.d.cap * 0.6) },
    { i: 'para', ad: 'Bir kentte sat', t: 'Kente yaklaş, defter açılır. Her kentin fiyatı başkadır.', ok: m => m.stats.sold > 0, b: 'Kente git', f: m => git(iyiKent(m)) },
    { i: 'cekic', ad: 'Bir atölye kur', t: 'Topladığın malı işleyen atölyeyi seç. İşçi yetmezse ev ekle.', ok: m => m.tiles.some(rec), b: 'Yapıları aç', f: () => { kat = 'atolye'; tepsiAnahtar = ''; if (extra.mode !== 'insa') api.setMode('insa'); } },
    { i: 'mobilya', ad: 'İşlenmiş mal sat', t: 'Atölye hammaddeyi işler. İşlenmiş mal çok daha pahalıdır.', ok: () => islenmisSat, v: m => Math.min(1, m.stats.crafted / 10), b: 'Kente git', f: m => git(iyiKent(m)) },
    { i: 'buyu', ad: 'Yaratığını büyüt', t: 'Altının yetince Büyü düğmesi parlar. Yeni karolar açılır.', ok: m => m.level > 1, v: m => m.gold / LEVELS[0].grow },
    { i: 'ihale', ad: 'Bir ihale kazan', t: 'Sağdaki kartlardan birini seç, istenen malı kentine götür.', ok: m => m.stats.contracts > 0 },
    { i: 'tos', ad: 'Bir rakibe tosla', t: 'Koşarak çarp, saçılan malı topla. Kentlerde yasaktır.', ok: m => m.stats.rams > 0 },
  ];
  const gorevBitir = () => { Q.i = -1; store.set('egitim', -1); H.gorev.hidden = true; };
  function gorev(me) {
    if (Q.i < 0 || Q.i >= ADIM.length) { H.gorev.hidden = true; return; } let a = ADIM[Q.i];
    if (a.ok(me) && !H.gorev._b) { H.gorev._b = true; H.gorev.classList.add('tamam'); sfx('open'); later(() => { H.gorev._b = false; H.gorev.classList.remove('tamam'); if (Q.i < 0) return; Q.i++; if (Q.i >= ADIM.length) { gorevBitir(); toast('Yolun kurallarını öğrendin. Şimdi en zengin sen ol!', 'good', { icon: 'tac', ms: 6000 }); } else store.set('egitim', Q.i); }, 900); }
    H.gorev.hidden = false; if (H.gorev._k !== Q.i) { H.gorev._k = Q.i; H.gorevBar = a.v ? el('i') : null; fill(H.gorev, ic(a.i), el('div', null, el('b', null, a.ad), el('p', null, a.t), a.v && el('div.bar', null, H.gorevBar)), a.b && btn('dugme.mini.bal', { title: a.b, click: () => a.f(benim()) }, a.b), el('span.kacinci', null, `${Q.i + 1}/${ADIM.length}`), btn('yuvarlak.kapa', { title: 'İlk adımları kapat', click: gorevBitir }, ic('carpi'))); }
    if (H.gorevBar && a.v) css(H.gorevBar, '--v', clamp(a.v(me), 0, 1).toFixed(2));
  }

  function yetenekler(me) {
    const k = me.choices ? me.choices.join() + me.owed + yetKucuk : ''; if (k === yetAnahtar) return; const yeni = me.choices && !yetAnahtar; yetAnahtar = k; H.yetenek.hidden = !k; cls(L.hud, 'secimde', k && !yetKucuk); if (yeni) sfx('open');
    if (!k) { yetKucuk = false; return; } cls(H.yetenek, 'kucuk', yetKucuk); 
    fill(H.yetenek, yetKucuk ? btn('dugme.bal', { title: 'Yetenek seç', click: () => { yetKucuk = false; } }, 'Yetenek seç') : [el('header', null, el('h3', null, 'Yaratığın büyüdü, bir yetenek seç'), btn('dugme.mini', { title: 'Kartları küçült, sonra seç', click: () => { yetKucuk = true; } }, 'Sonra')),
      el('div.kartlar', null, me.choices.map((id, i) => btn('yetkart', { title: PERKS[id].desc, click: () => cmd({ t: 'perk', i }) }, ic(id), el('b', null, PERKS[id].ad), el('p', null, PERKS[id].desc), el('kbd', null, i + 1))))]);
  }

  // ───────────── her kare ─────────────
  function update(s, id, w, ex) {
    state = s; meId = id; world = w; extra = ex || {}; const me = benim(); if (!me) return;
    ornekle(); if (cur !== 'game') return; etiketle(); haritaCiz();
    const now = performance.now(), dt = Math.min(0.5, (now - sonT) / 1000); if (now - sonT < 120) return; sonT = now;
    // altın sayacı hedefe akar
    if (Math.abs(me.gold - gorPara) < 2 || !gorPara) gorPara = me.gold; else gorPara += (me.gold - gorPara) * Math.min(1, dt * 5);
    const p = num(gorPara); if (H.para._t !== p) { cls(H.paraK, 'art', me.gold - gorPara > 8); cls(H.paraK, 'eks', gorPara - me.gold > 8); } txt(H.para, p); txt(H.vergi, `+${N1.format(me.d.tax)}/sn`);
    const az = me.d.workers > me.d.pop; txt(H.nufus, `${me.d.workers}/${me.d.pop}`); txt(H.nufusAlt, az ? `verim ${yuz(me.d.eff)}` : 'işçi'); cls(H.nufusK, 'dert', az); const nt = az ? 'İşçi yetmiyor: ev kur ya da bir yapıyı kapat' : 'Çalışan işçi / nüfus'; if (H.nufusK.title !== nt) H.nufusK.title = nt;
    const kalan = s.duration - s.t; txt(H.saat, sure(kalan)); cls(H.saatK, 'az', kalan < 60); const gece = extra.night ?? ((s.t / DAY_LEN) % 1 > 0.575 && (s.t / DAY_LEN) % 1 < 0.94 ? 1 : 0); css(H.gun, '--d', (gece > 0.5 ? 180 : 0) + 'deg');
    if (kalan <= 60 && !son60 && s.duration > 90) { son60 = true; toast('Son 60 saniye! Heybendekini satmayı unutma', 'error', { ms: 6000 }); sfx('open'); }
    const son = kalan <= 10 && kalan > 0; H.geri.hidden = !son; if (son) { const v = String(Math.ceil(kalan)); if (H.geri._t !== v) { txt(H.geri, v); H.geri.classList.remove('hop'); void H.geri.offsetWidth; H.geri.classList.add('hop'); } }
    yuk(me); ihaleler(me); const R = siralama(me); tepsi(me); yetenekler(me); gorev(me); haritaBoya(H.kucuk, false);
    for (const [i, n] of etMap) { const r = R.findIndex(q => q.id === i); txt(n._no, String(r + 1)); cls(n, 'lider', r === 0); }
    css(H.nefesI, '--v', (me.stamina / me.d.staminaMax).toFixed(2)); cls(H.nefes, 'bitik', me.stamina < RULES.boostMin); cls(H.nefes, 'dolu', me.stamina >= me.d.staminaMax - 0.5);
    const g = LEVELS[me.level - 1].grow, enb = me.level >= MAX_LEVEL; txt(H.buyuAd, enb ? 'En büyük' : 'Büyü'); txt(H.buyuB, enb ? `Seviye ${me.level}` : `Sv ${me.level + 1}: ${num(g)}`); css(H.buyuBar, '--v', enb ? 1 : clamp(me.gold / g, 0, 1).toFixed(3)); cls(H.buyu, 'hazir', !enb && me.gold >= g); H.buyu.setAttribute('aria-disabled', String(enb || me.gold < g));
    cls(H.yapi, 'on', extra.mode === 'insa'); cls(H.sokak, 'on', extra.mode === 'sokak'); txt(H.sokakAd, extra.mode === 'sokak' ? 'Çık' : 'Sokak'); cls(L.hud, 'sokakta', extra.mode === 'sokak');
    uyarilar(me, R); if (onceki) { const isl = o => Object.keys(o).reduce((n, q) => n + (GOODS[q].tier > 1 ? o[q] : 0), 0); if (me.stats.sold > onceki.s && isl(me.cargo) < isl(onceki.c)) islenmisSat = true; } onceki = { s: me.stats.sold, c: { ...me.cargo } };
  }
  function uyarilar(me, R) {
    const w = state.worm, benimki = w && w.target === me.id, firt = state.storms.some(s => hyp(s, me) < s.r), k = benimki ? 'solucan' : firt ? 'firtina' : ''; H.uyari.hidden = !k;
    if (H.uyari._k !== k) { H.uyari._k = k; H.uyari.className = 'uyari ' + k; if (k) fill(H.uyari, ic(k), el('div', null, el('b', null, benimki ? 'Dev solucan peşinde!' : 'Kum fırtınasındasın'), H.uyMetin = el('p'))); }
    if (benimki) txt(H.uyMetin, `${Math.round(hyp(w, me))} adım geride. Bir kente sığın ya da dönüp koşarak tosla.`); else if (firt) txt(H.uyMetin, 'Yavaşladın. Kenarına doğru yürü.');
    for (const m of state.meteors) if (!gorulen.has(m.id) && meteorVisible(state, me, m)) { gorulen.add(m.id); const s = Math.ceil(m.land - state.t); if (s > 0) toast(`Göktaşı ${s} saniye sonra düşüyor`, 'yildizli', { icon: 'goktasi', act: 'Oraya git', go: () => api.goto(m.x, m.z, true), ms: 9000 }); }
    if (load(me) >= me.d.cap && (me.field >= 0 || me.meteor >= 0) && state.t - doluT > 45) { doluT = state.t; toast('Heyben doldu. Satma vakti!', 'info', { icon: 'heybe' }); }
    const l = R[0].id; if (lider === null) lider = l; if (l !== lider) { if (liderAday !== l) { liderAday = l; liderT = state.t; } else if (state.t - liderT > 2.5) { lider = l; if (state.t > 25) toast(l === meId ? 'Artık en zengin sensin!' : `Yeni lider: ${R[0].name}`, l === meId ? 'good' : 'info', { icon: 'tac' }); } } else liderAday = null;
  }

  function event(ev, s, me) {
    const mine = ev.p === me, ad = i => s.players.find(p => p.id === i)?.name || 'Biri', T = i => world?.towns[i];
    switch (ev.e) {
      case 'newcontract': { const c = s.contracts.find(x => x.id === ev.id), t = c && T(c.town); if (t) toast(`${t.ad}: ${c.qty} ${GOODS[c.good].ad} aranıyor`, 'info', { icon: 'ihale' }); break; }
      case 'contract': if (mine) toast(`İhale tamam, +${num(ev.gold)} altın`, 'good', { icon: 'ihale' }); else toast(`İhaleyi ${ad(ev.p)} kaptı`, 'info', { icon: 'ihale' }); break;
      case 'sell': if (mine) toast(`${ev.n} mal satıldı, +${num(ev.gold)} altın`, 'good', { icon: 'para', ms: 2600 }); break;
      case 'grow': if (mine) toast(`Yaratığın ${ev.level}. seviyeye büyüdü`, 'good', { icon: 'buyu' }); break;
      case 'ram': if (ev.to === me) toast(ev.n ? `${ad(ev.p)} sana tosladı, ${ev.n} mal saçıldı` : `${ad(ev.p)} sana tosladı`, 'error', { icon: 'tos' }); else if (mine) toast(ev.n ? `${ad(ev.to)} ${ev.n} mal saçtı, topla!` : `Tosladın ama ${ad(ev.to)} boş çıktı`, 'good', { icon: 'tos' }); break;
      case 'zipkin': if (ev.to === me && s.t - zipT > 12) { zipT = s.t; toast(`${ad(ev.p)} zıpkınla yükünü aşırıyor, uzaklaş`, 'error'); } break;
      case 'worm': if (ev.to !== me) toast(`Solucan uyandı, hedefi ${ad(ev.to)}`, 'info', { icon: 'solucan' }); break;
      case 'wormhit': if (mine) toast('Solucanı sersemlettin, bir tos daha!', 'good', { icon: 'solucan' }); break;
      case 'wormdead': toast(mine ? 'Solucanı devirdin! Yıldız taşlarını topla' : `${ad(ev.p)} solucanı devirdi`, mine ? 'good' : 'info', { icon: 'solucan' }); break;
      case 'wormbite': if (mine) toast(`Solucan ısırdı, ${ev.n} mal saçıldı`, 'error', { icon: 'solucan' }); break;
      case 'meteor': toast('Göktaşı düştü, yıldız taşı kapış kapış', 'yildizli', { icon: 'yildiz', act: 'Oraya git', go: () => api.goto(ev.x, ev.z, true), ms: 6000 }); break;
      case 'storm': toast('Haritada fırtına çıktı', 'info', { icon: 'firtina', ms: 2800 }); break;
    }
  }

  // ───────────── bitiş ─────────────
  function ornekle() { // servet geçmişi
    if (!seri || seri.k !== state.seed || state.t < seri.t.at(-1) - 1) seri = { k: state.seed, t: [], w: {} };
    const ad = Math.max(2, state.duration / 140); if (seri.t.length && state.t - seri.t.at(-1) < ad && !(state.over && state.t > seri.t.at(-1))) return;
    seri.t.push(state.t); for (const p of state.players) (seri.w[p.id] ||= []).push(p.worth);
  }
  function grafik(s, R) {
    const W = 560, Y = 210, a = { l: 44, r: 96, t: 10, b: 22 }, t = seri?.t || []; if (t.length < 2) return el('p.not', null, 'Bu oyun için servet kaydı yok.');
    const t0 = t[0], t1 = t.at(-1), mx = Math.max(...R.map(p => Math.max(...(seri.w[p.id] || [0])))) * 1.04, X = v => a.l + (v - t0) / (t1 - t0) * (W - a.l - a.r), Z = v => Y - a.b - v / mx * (Y - a.t - a.b), ns = 'http://www.w3.org/2000/svg';
    const sv = (n, o, tx) => { const e = document.createElementNS(ns, n); for (const k in o) e.setAttribute(k, o[k]); if (tx != null) e.textContent = tx; return e; }, g = sv('svg', { viewBox: `0 0 ${W} ${Y}`, class: 'grafik', role: 'img', 'aria-label': 'Servetin zamana göre değişimi' });
    const adim = [500, 1000, 2000, 5000, 1e4, 2e4, 5e4, 1e5, 2e5, 5e5, 1e6].find(q => mx / q <= 4.5) || 2e6; for (let v = 0; v <= mx; v += adim) g.append(sv('line', { x1: a.l, x2: W - a.r, y1: Z(v), y2: Z(v), class: 'cizgi' }), sv('text', { x: a.l - 6, y: Z(v) + 4, 'text-anchor': 'end' }, kisa(v)));
    const dk = Math.max(60, Math.ceil((t1 - t0) / 60 / 5) * 60); for (let v = Math.ceil(t0 / dk) * dk; v <= t1; v += dk) g.append(sv('text', { x: X(v), y: Y - 5, 'text-anchor': 'middle' }, `${v / 60} dk`));
    const ys = []; [...R].reverse().forEach(p => { const w = seri.w[p.id]; if (w) g.append(sv('path', { d: 'M' + w.map((v, i) => `${X(t[i + t.length - w.length]).toFixed(1)} ${Z(v).toFixed(1)}`).join('L'), fill: 'none', stroke: p.color, 'stroke-width': p.id === meId ? 4 : 2, 'stroke-linejoin': 'round', opacity: p.id === meId ? 1 : 0.85 })); });
    for (const p of R) { const w = seri.w[p.id]; if (!w) continue; let y = Z(w.at(-1)) + 4; if (ys.length && y < ys.at(-1) + 14) y = ys.at(-1) + 14; if (y > Y - 6) break; ys.push(y); g.append(sv('text', { x: W - a.r + 8, y, class: p.id === meId ? 'ben' : '', style: 'fill:' + p.color + ';font-weight:700' }, p.name.length > 13 ? p.name.slice(0, 12) + '…' : p.name)); }
    const iz = sv('line', { y1: a.t, y2: Y - a.b, class: 'iz', visibility: 'hidden' }), kutu = el('div.grafiktip', { hidden: true }); g.append(iz); const k = el('div.grafikk', null, g, kutu);
    g.addEventListener('pointermove', e => { const b = g.getBoundingClientRect(), x = (e.clientX - b.x) / b.width * W, q = clamp(Math.round((x - a.l) / (W - a.l - a.r) * (t.length - 1)), 0, t.length - 1); iz.setAttribute('x1', X(t[q])); iz.setAttribute('x2', X(t[q])); iz.setAttribute('visibility', 'visible'); const l = R.map(p => ({ p, w: seri.w[p.id]?.[q] || 0 })).sort((m, n) => n.w - m.w).slice(0, 4); kutu.hidden = false; kutu.style.left = clamp(X(t[q]) / W * 100, 12, 70) + '%'; fill(kutu, el('b', null, sure(t[q])), l.map(o => el('div', { style: `--c:${o.p.color}` }, el('i'), el('span', null, o.p.name), el('b.sayi', null, kisa(o.w))))); });
    g.addEventListener('pointerleave', () => { kutu.hidden = true; iz.setAttribute('visibility', 'hidden'); }); return k;
  }
  function bitis(d) {
    const s = d?.state || state, id = d?.meId ?? meId; if (!s) return E.menu(); state = s; meId = id; const R = ranking(s), me = s.players.find(p => p.id === id), yer = R.indexOf(me), anahtar = `${s.seed}-${s.duration}-${me?.worth}`;
    let kazanc = kariyer.kazanc || 0; const once = unvan(kariyer.puan - (kariyer.son === anahtar ? kazanc : 0)).ad;
    if (me && kariyer.son !== anahtar) { const zor = [0.7, 1, 1.4][me && R.find(p => p.bot && !p.gone)?.diff] ?? 1.3; kazanc = Math.round(((R.length - 1 - yer) * 25 + (yer === 0 ? 75 : 0) + Math.min(250, Math.sqrt(me.worth))) * zor * (s.duration / 1200) ** 0.5); kariyer = { oyun: kariyer.oyun + 1, galibiyet: kariyer.galibiyet + (yer === 0 ? 1 : 0), enIyi: Math.max(kariyer.enIyi, me.worth), puan: kariyer.puan + kazanc, son: anahtar, kazanc }; store.set('kariyer', kariyer); }
    const u = unvan(kariyer.puan), kutu = (p, i) => p && el(`div.basamak.b${i}` + (p === me ? '.ben' : ''), { style: `--c:${p.color}` }, i === 0 && ic('tac'), dev(p.species, p.color), el('span', null, p.name), el('div', null, el('b', null, i + 1), el('b.sayi', null, num(p.worth))));
    return sayfa(yer === 0 ? 'Bütün yollar senin oldu!' : `${yer + 1}. sıradasın, kazanan ${R[0].name}`, null, el('div.ikili.son', null,
      el('div', null, el('div.podyum', null, kutu(R[1], 1), kutu(R[0], 0), kutu(R[2], 2)), el('div.oduller', null, awards(s).slice(0, 6).map(a => { const p = s.players.find(q => q.id === a.id); return el('div.odulk' + (a.id === id ? '.ben' : ''), { style: `--c:${p.color}` }, el('b', null, a.ad), el('span', null, p.name), el('small', null, `${NF.format(a.n)} ${a.birim}`)); }))),
      el('div', null, grafik(s, R), el('table.tablo', null, el('thead', null, el('tr', null, ['', 'Gezgin', 'Seviye', 'Satış', 'İhale', 'Tos', 'Servet'].map(h => el('th', null, h)))), el('tbody', null, R.map((p, i) => el('tr' + (p === me ? '.ben' : ''), { style: `--c:${p.color}` }, el('td', null, i + 1), el('td.ad', null, p.name), el('td', null, p.level), el('td', null, kisa(p.stats.earned)), el('td', null, p.stats.contracts), el('td', null, p.stats.rams), el('td', null, el('b', null, num(p.worth))))))),
        me && el('div.etiket.kariyer', null, el('b', null, u.ad === once ? u.ad : `Yeni unvan: ${u.ad}`), el('span', null, `+${NF.format(kazanc)} puan, toplam ${num(kariyer.puan)}`), u.next && el('span', null, `${u.next[1]} için ${num(u.next[0] - kariyer.puan)} puan`), u.next && el('i.cubuk', { style: `--v:${(kariyer.puan - u.base) / (u.next[0] - u.base)}` })))),
    [btn('dugme', { title: 'Menüye dön', click: () => api.exit() }, extra.solo === false ? 'Odaya Dön' : 'Menüye Dön'), extra.solo !== false && btn('dugme.bal.buyuk', { title: 'Aynı kurallarla yeni oyun', click: basla }, 'Yeniden Oyna')]);
  }

  // ───────────── klavye ─────────────
  function key(code) {
    if (code === 'Escape') { if (acik) { geri(); return true; } if (cur === 'solo' || cur === 'rooms') { screen('menu'); return true; } if (cur !== 'game') return false; if (sel != null) birak(); else if (extra.mode === 'insa') api.setMode('gez'); else modal('duraklat'); return true; }
    if (cur !== 'game') return false; if (acik) { if (code === 'KeyM' && acik === 'harita') kapat(); return acik !== 'harita' || code === 'KeyM' || code === 'Tab'; }
    const me = benim(); if (!me) return false;
    switch (code) {
      case 'KeyB': insa(); sfx('click'); return true;
      case 'KeyM': modal('harita'); return true;
      case 'Tab': tumSira = !tumSira; return true;
      case 'KeyE': if (me.town < 0) return false; cmd({ t: 'sellAll' }); return true;
      case 'Digit1': case 'Digit2': case 'Digit3': case 'Numpad1': case 'Numpad2': case 'Numpad3': if (!me.choices) return false; cmd({ t: 'perk', i: +code.at(-1) - 1 }); return true;
    } return false;
  }
  function selectTile(i) { const v = i == null || i < 0 ? null : i; if (v === sel) return; sel = v; yik = false; tepsiAnahtar = ''; if (v != null && cur === 'game') sfx('open'); }

  return { screen, update, event, toast, selectTile, key, get current() { return cur; }, dispose() { off.abort(); clearInterval(roomTimer); timers.forEach(clearTimeout); root.replaceChildren(); root.classList.remove('ss', 'dokun'); } };
}
