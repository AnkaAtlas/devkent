// Bütün oyun verisi burada. Simülasyon, yapay zekâ ve arayüz aynı tabloyu okur.

export const TICK = 1 / 20;
export const WORLD_R = 900;          // haritanın yarıçapı
export const TOWN_R = 85;            // kente bu mesafede ticaret yapılır, toslama yasaktır
export const TOWN_SOLID = 34;        // kentin içine girilemez
export const FIELD_R = 48;           // hammadde bölgesinin toplama yarıçapı
export const DAY_LEN = 240;          // bir gün-gece döngüsü (sn)

export const GOODS = {
  odun:    { ad: 'Odun',          tier: 1, price: 8,   color: '#a86b3c', icon: '🪵' },
  kum:     { ad: 'Kum',           tier: 1, price: 8,   color: '#e8c36a', icon: '🏜️' },
  mantar:  { ad: 'Mantar',        tier: 1, price: 11,  color: '#d8627f', icon: '🍄' },
  buz:     { ad: 'Buz',           tier: 1, price: 11,  color: '#8fdcf0', icon: '🧊' },
  demir:   { ad: 'Demir',         tier: 1, price: 13,  color: '#8d8f9c', icon: '⛏️' },
  yildiz:  { ad: 'Yıldız Taşı',   tier: 1, price: 95,  color: '#ffe27a', icon: '🌟' },
  mobilya: { ad: 'Mobilya',       tier: 2, price: 30,  color: '#c98a4b', icon: '🪑' },
  cam:     { ad: 'Cam',           tier: 2, price: 30,  color: '#9be8d8', icon: '🔮' },
  iksir:   { ad: 'İksir',         tier: 2, price: 44,  color: '#c25be0', icon: '🧪' },
  dondurma:{ ad: 'Dondurma',      tier: 2, price: 48,  color: '#ffc4dc', icon: '🍦' },
  celik:   { ad: 'Çelik',         tier: 2, price: 48,  color: '#b9c4d6', icon: '🔩' },
  fener:   { ad: 'Fener',         tier: 3, price: 135, color: '#ffb347', icon: '🏮' },
  muzik:   { ad: 'Müzik Kutusu',  tier: 3, price: 135, color: '#7f9cff', icon: '🎶' },
  mucevher:{ ad: 'Yıldız Mücevheri', tier: 3, price: 300, color: '#fff3b0', icon: '💎' },
};
export const GOOD_IDS = Object.keys(GOODS);

// Yapılar. cost: seviye 1 fiyatı; seviye n fiyatı = cost * UPG_COST[n-1].
// adj: komşu karodaki yapı türü -> üretim/etki çarpanına eklenen oran (komşu başına).
export const UPG_COST = [1, 2, 4.4];
export const UPG_POWER = [1, 1.9, 3.3];
export const MAX_BLEVEL = 3;

export const BUILDINGS = {
  ev:         { ad: 'Ev',               cat: 'halk',   cost: 90,   pop: 6, tax: 0.4, adj: { cay: 0.42, hamam: 0.15 }, desc: 'İşçi barındırır ve vergi getirir.' },
  cay:        { ad: 'Çay Bahçesi',      cat: 'halk',   cost: 100,  workers: 2, taxBoost: 0.03, adj: {}, desc: 'Yanındaki evlerin vergisini çok artırır, bütün evleri biraz neşelendirir.' },
  hamam:      { ad: 'Hamam',            cat: 'halk',   cost: 260,  workers: 2, speed: 0.06, stamina: 0.25, adj: {}, desc: 'Yaratığın kaslarını gevşetir: daha hızlı yürür, daha çabuk dinlenir.' },
  ambar:      { ad: 'Ambar',            cat: 'lojistik', cost: 110, cap: 32, adj: {}, desc: 'Yük kapasitesi. Yanındaki atölyeleri de hızlandırır.' },
  vinc:       { ad: 'Toplama Vinci',    cat: 'lojistik', cost: 140, workers: 2, harvest: 0.8, adj: { ambar: 0.2 }, desc: 'Hammaddeyi çok daha hızlı toplar.' },
  pazar:      { ad: 'Pazar Çadırı',     cat: 'lojistik', cost: 320, workers: 3, sale: 0.04, adj: { ev: 0.1 }, desc: 'Her satışın fiyatını artırır.' },
  rasathane:  { ad: 'Rasathane',        cat: 'lojistik', cost: 320, workers: 2, foresight: 14, adj: {}, desc: 'Göktaşının düşeceği yeri rakiplerden önce görür.' },
  marangoz:   { ad: 'Marangoz',         cat: 'atolye', cost: 190,  workers: 3, recipe: { in: { odun: 2 }, out: 'mobilya', rate: 0.32 }, adj: { ambar: 0.15 }, desc: '2 Odun → 1 Mobilya' },
  camocagi:   { ad: 'Cam Ocağı',        cat: 'atolye', cost: 190,  workers: 3, recipe: { in: { kum: 2 }, out: 'cam', rate: 0.32 }, adj: { ambar: 0.15 }, desc: '2 Kum → 1 Cam' },
  iksirhane:  { ad: 'İksirhane',        cat: 'atolye', cost: 300,  workers: 3, recipe: { in: { mantar: 2 }, out: 'iksir', rate: 0.3 }, adj: { ambar: 0.15 }, desc: '2 Mantar → 1 İksir' },
  dondurmaci: { ad: 'Dondurmacı',       cat: 'atolye', cost: 320,  workers: 3, recipe: { in: { buz: 1, mantar: 1 }, out: 'dondurma', rate: 0.33 }, adj: { ambar: 0.15, cay: 0.1 }, desc: '1 Buz + 1 Mantar → 1 Dondurma' },
  dokumhane:  { ad: 'Dökümhane',        cat: 'atolye', cost: 380,  workers: 4, recipe: { in: { demir: 2 }, out: 'celik', rate: 0.3 }, adj: { ambar: 0.15 }, desc: '2 Demir → 1 Çelik' },
  fenerci:    { ad: 'Fener Atölyesi',   cat: 'usta',   cost: 1100, workers: 5, recipe: { in: { cam: 1, celik: 1 }, out: 'fener', rate: 0.22 }, adj: { camocagi: 0.2, dokumhane: 0.2 }, desc: '1 Cam + 1 Çelik → 1 Fener' },
  muzikci:    { ad: 'Müzik Kutucusu',   cat: 'usta',   cost: 1100, workers: 5, recipe: { in: { mobilya: 1, celik: 1 }, out: 'muzik', rate: 0.22 }, adj: { marangoz: 0.2, dokumhane: 0.2 }, desc: '1 Mobilya + 1 Çelik → 1 Müzik Kutusu' },
  kuyumcu:    { ad: 'Kuyumcu',          cat: 'usta',   cost: 1500, workers: 5, recipe: { in: { yildiz: 1, cam: 1 }, out: 'mucevher', rate: 0.2 }, adj: { camocagi: 0.2, rasathane: 0.2 }, desc: '1 Yıldız Taşı + 1 Cam → 1 Mücevher' },
  zipkin:     { ad: 'Zıpkın Kulesi',    cat: 'savas',  cost: 360,  workers: 3, steal: 0.28, adj: {}, desc: 'Yakındaki rakiplerin yükünden mal aşırır.' },
  sur:        { ad: 'Kabuk Suru',       cat: 'savas',  cost: 240,  workers: 1, armor: 0.22, adj: {}, desc: 'Toslama ve zıpkında daha az mal kaybettirir, tosunu güçlendirir.' },
  kubbe:      { ad: 'Altın Kubbe', tek: true,      cat: 'anit',   cost: 36000, workers: 6, prestige: 1.4, max: 1, adj: { cay: 0.02 }, desc: 'Servetini göklere çıkaran anıt; şehir başına bir tane. Değeri maliyetinin çok üstündedir.' },
};
export const BUILDING_IDS = Object.keys(BUILDINGS);
export const CATS = { halk: 'Halk', lojistik: 'Lojistik', atolye: 'Atölye', usta: 'Usta İşi', savas: 'Savaş', anit: 'Anıt' };

export const SPECIES = {
  kaplumbaga: { ad: 'Kaplumbağa', speed: 24, turn: 0.95, mass: 1.25, cap: 48, stamina: 100, armor: 0.15, harvest: 1.6, tax: 1,   desc: 'Sağlam kabuk: toslanınca daha az mal kaybeder.' },
  yengec:     { ad: 'Yengeç',     speed: 25.5, turn: 1.45, mass: 0.9,  cap: 34, stamina: 110, armor: 0,    harvest: 1.35, tax: 1,   desc: 'En hızlısı. Göktaşına ilk o varır ama az yük taşır.' },
  mamut:      { ad: 'Mamut',      speed: 24, turn: 0.85, mass: 1.7,  cap: 42, stamina: 120, armor: 0.05, harvest: 1.45, tax: 1,  desc: 'Tosu korkunçtur. Rakipler yolundan çekilir.' },
  salyangoz:  { ad: 'Salyangoz',  speed: 21.5, turn: 1.05, mass: 1.1,  cap: 58, stamina: 85,  armor: 0.05, harvest: 1.8, tax: 1.2, desc: 'Yavaş ama bereketli: çok taşır, çok toplar, bol vergi alır.' },
};
export const SPECIES_IDS = Object.keys(SPECIES);

// Yaratık seviyeleri: karo sayısı, sırt yarıçapı, büyüme bedeli (bir sonraki seviyeye)
export const LEVELS = [
  { tiles: 7,  shellR: 15,   grow: 650 },
  { tiles: 10, shellR: 19,   grow: 2500 },
  { tiles: 13, shellR: 20.5, grow: 7000 },
  { tiles: 19, shellR: 23.5, grow: 12500 },
  { tiles: 25, shellR: 27,   grow: 16500 },
  { tiles: 31, shellR: 29.5, grow: 24000 },
  { tiles: 37, shellR: 32.5, grow: 0 },
];
export const MAX_LEVEL = LEVELS.length;

export const PERKS = {
  uzunbacak:  { ad: 'Uzun Bacaklar',     icon: '🦵', desc: 'Yürüyüş hızı +%14', speed: 0.14 },
  demirkafa:  { ad: 'Demir Kafa',        icon: '🐏', desc: 'Tosun iki kat mal saçtırır', ram: 1 },
  tuccar:     { ad: 'Tüccar Dili',       icon: '🗣️', desc: 'Satış fiyatları +%10', sale: 0.10 },
  dipsiz:     { ad: 'Dipsiz Heybe',      icon: '🎒', desc: 'Yük kapasitesi +50', cap: 50 },
  kepce:      { ad: 'Koca Kepçe',        icon: '🥄', desc: 'Toplama hızı +%50', harvest: 0.5 },
  vardiya:    { ad: 'Gece Vardiyası',    icon: '🌙', desc: 'Atölyeler +%25 hızlı', prod: 0.25 },
  vergi:      { ad: 'Güler Yüzlü Vergi', icon: '😊', desc: 'Vergi geliri +%40', tax: 0.4 },
  ihaleci:    { ad: 'İhale Kurdu',       icon: '📜', desc: 'İhale ödülleri +%35', contract: 0.35 },
  mimar:      { ad: 'Usta Mimar',        icon: '📐', desc: 'Yapılar %15 ucuz', build: 0.15 },
  nefes:      { ad: 'Dev Ciğer',         icon: '💨', desc: 'Nefes +%50, daha çabuk dolar', stamina: 0.5 },
  zirh:       { ad: 'Kalın Deri',        icon: '🛡️', desc: 'Mal kaybı %35 azalır', armor: 0.35 },
  avci:       { ad: 'Yıldız Avcısı',     icon: '☄️', desc: 'Yıldız Taşını iki kat hızlı toplar, satışı +%20', star: 1 },
};
export const PERK_IDS = Object.keys(PERKS);

export const BIOMES = {
  cayir:  { ad: 'Çayır',          good: 'odun',   ground: '#8fb65a' },
  col:    { ad: 'Altın Çöl',      good: 'kum',    ground: '#e9bd74' },
  orman:  { ad: 'Mantar Ormanı',  good: 'mantar', ground: '#6d5a8c' },
  buzul:  { ad: 'Buzul',          good: 'buz',    ground: '#dcebf2' },
  volkan: { ad: 'Kül Dağları',    good: 'demir',  ground: '#5b4a4e' },
};

export const PLAYER_COLORS = ['#ff6b4a', '#2fb6c9', '#f5b83d', '#9b6bff', '#4fbf67', '#ff7fb0', '#4a7dff', '#e8e2d0'];

export const RULES = {
  startGold: 320,
  baseHarvest: 1,
  boostMul: 1.85, boostDrain: 26, staminaRegen: 9, boostMin: 15,
  ramSpill: 0.32, ramStun: 1.6, ramImmune: 9,
  lootTTL: 50, lootR: 26,
  harpoonR: 110,
  pricePush: 0.0072, priceMin: 0.35, priceRecover: 1 / 80,
  contractEvery: 38, contractMax: 4, contractTTL: 210, contractMul: 1.75,
  meteorEvery: 105, meteorWarn: 14, meteorAmount: 26, meteorTTL: 110,
  wormEvery: 200, wormLife: 45, wormSpeed: 31, wormBite: 0.3,
  stormEvery: 150, stormLife: 70, stormR: 170, stormSlow: 0.6,
  sellback: 0.6,
};

export const BOT_NAMES = ['Lokman Kaptan', 'Zümrüt Hatun', 'Kara Nuri', 'Pamuk Nine', 'Tilki Rıza', 'Gülbahar', 'Deli Dumrul', 'Şeker Paşa', 'Cin Ali', 'Fırtına Fatma'];

// ---- Altıgen karo düzeni ----
export const HEX = 5; // çevrel yarıçap (sivri uç z yönünde)
export const TILE_Q = (() => {
  const all = [];
  for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
    if (Math.abs(q + r) > 3) continue;
    const x = HEX * Math.sqrt(3) * (q + r / 2), z = HEX * 1.5 * r;
    const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
    const corner = ring > 1 && (q === 0 || r === 0 || q + r === 0);
    all.push({ q, r, x, z, ring, corner, a: Math.atan2(x, z) });
  }
  // sıra: halka, sonra kenar ortaları, sonra köşeler; dengeli büyüsün diye karşılıklı dizilir
  const key = t => {
    const idx = Math.round(((t.a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * (t.ring * 6 || 1));
    return t.ring * 1000 + (t.corner ? 500 : 0) + (idx % 4 < 2 ? 0 : 100) + idx;
  };
  all.sort((a, b) => key(a) - key(b));
  return all;
})();
// Karonun güverte üzerindeki yeri (yaratığın "deck" grubuna göre). Kubbe hafif bombelidir.
export function tilePos(i) { const t = TILE_Q[i]; return { x: t.x, z: t.z, y: -0.0055 * (t.x * t.x + t.z * t.z) }; }
export const NEIGH = TILE_Q.map(a => TILE_Q.reduce((out, b, j) => {
  const dq = a.q - b.q, dr = a.r - b.r;
  if (Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr)) === 1) out.push(j);
  return out;
}, []));

export function buildCost(type, level, perks = []) {
  const m = perks.reduce((s, p) => s - (PERKS[p].build || 0), 1);
  return Math.round(BUILDINGS[type].cost * UPG_COST[level - 1] * m / 5) * 5;
}
