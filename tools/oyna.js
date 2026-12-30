// Oyunu gerçek fare/klavyeyle uçtan uca oynar: node tools/oyna.js <solo|ag|tel> <çıktı klasörü>
import puppeteer from 'puppeteer-core'; import path from 'node:path'; import { listen } from '../server.js';
const [kip = 'solo', out = '.'] = process.argv.slice(2), srv = await listen(0), URL_ = `http://localhost:${srv.address().port}/`, bad = [], W = ms => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
const page = async (w = 1280, h = 720, touch = false) => { const c = await b.createBrowserContext(), p = await c.newPage(); await p.setViewport({ width: w, height: h, hasTouch: touch, isMobile: touch }); p.on('pageerror', e => bad.push(e.message + (e.stack || '').split('\n')[1])); p.on('console', m => { if (['error', 'warn'].includes(m.type())) bad.push(m.type() + ': ' + m.text().slice(0, 300)); }); await p.goto(URL_, { waitUntil: 'load' }); await p.waitForFunction(() => window.__oyun?.host && !document.getElementById('boot'), { timeout: 30000 }); await W(500); return p; };
const shot = (p, n) => p.screenshot({ path: path.join(out, `${kip}-${n}.png`) });
const tikla = (p, metin) => p.evaluate(t => { const n = [...document.querySelectorAll('#ui button')].filter(x => x.offsetParent !== null && x.innerText.replace(/\s+/g, ' ').includes(t)).at(-1); if (!n) throw new Error('düğme yok: ' + t); n.click(); }, metin);
const st = (p, f) => p.evaluate(`(()=>{const o=__oyun,s=o.host.state,me=o.host.player();return (${f})})()`);
const ileri = (p, sn) => p.evaluate(sn => { const h = __oyun.host; for (let i = 0; i < sn / 0.05; i++) h.update(0.05); }, sn);
const ok = (c, m) => { console.log(c ? '  ✔' : '  ✖', m); if (!c) process.exitCode = 1; };
const oyunda = p => p.waitForFunction(() => __oyun.host?.me && __oyun.host.player() && document.querySelector('#ui .eylem') && __oyun.host.state.duration < 1e8, { timeout: 30000 });
const karo = (p, i) => p.evaluate(async i => { const T = await import('three'), { tilePos } = await import('/shared/config.js'), o = __oyun, a = o.actors.get(o.host.me), t = tilePos(i), v = new T.Vector3(t.x, t.y + 0.3, t.z); a.beast.deck.updateWorldMatrix(true, false); v.applyMatrix4(a.beast.deck.matrixWorld).project(o.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }, i);
async function kur(p, sekme, ad, i) { await p.keyboard.press('KeyB'); await W(500); await tikla(p, sekme); await W(150); await tikla(p, ad); await W(700); const k = await karo(p, i); await p.mouse.move(k.x, k.y); await W(200); await p.mouse.click(k.x, k.y); await W(300); }
try {
  if (kip === 'solo') {
    const p = await page(); await tikla(p, 'Tek Başına'); await W(1500); await shot(p, '1secim'); await tikla(p, 'Yola'); await oyunda(p); await W(2500);
    await p.mouse.click(640, 250); await W(400); ok(await st(p, '!!me.goal'), 'yere tıklayınca yürüyor');
    await p.keyboard.down('KeyW'); await p.keyboard.down('ShiftLeft'); await W(1500); ok(await st(p, 'me.boosting && me.v>20'), 'W+Shift koşturuyor'); await p.keyboard.up('KeyW'); await p.keyboard.up('ShiftLeft');
    await kur(p, 'Lojistik', 'Ambar', 2); ok(await st(p, 'me.tiles[2]?.type==="ambar"'), 'menüden Ambar kuruldu'); await shot(p, '2insa'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await W(300);
    await p.evaluate(() => { const o = __oyun, m = o.host.player(), f = o.host.world.fields.reduce((a, b) => Math.hypot(b.x - m.x, b.z - m.z) < Math.hypot(a.x - m.x, a.z - m.z) ? b : a); o.api.goto(f.x, f.z); });
    if (await p.evaluate(() => __oyun.host.paused)) { console.log('  (mola açıldı, kapatılıyor)'); await p.keyboard.press('Escape'); }
    await ileri(p, 70); await W(700); ok(await st(p, 'Object.keys(me.cargo).length>0'), 'yataktan mal toplandı'); await shot(p, '3yatak');
    await p.evaluate(() => { const o = __oyun, m = o.host.player(), t = o.host.world.towns.reduce((a, b) => Math.hypot(b.x - m.x, b.z - m.z) < Math.hypot(a.x - m.x, a.z - m.z) ? b : a); o.api.goto(t.x, t.z); }); await ileri(p, 40); await W(1200); ok(await st(p, 'me.town>=0'), 'kente varıldı'); await shot(p, '4kent');
    const g = await st(p, 'me.gold'); await p.keyboard.press('KeyE'); await W(300); ok(await st(p, 'me.gold') > g + 50, 'E ile satıldı'); await W(250); await shot(p, '5satis');
    await p.evaluate(() => { __oyun.host.player().gold = 6000; }); await W(300); await tikla(p, 'Büyü'); await W(700); ok(await st(p, 'me.level===2 && !!me.choices'), 'büyüdü, yetenek soruluyor'); await shot(p, '6yetenek'); await p.keyboard.press('Digit1'); await W(300); ok(await st(p, 'me.perks.length===1'), '1 tuşuyla yetenek seçildi');
    await p.keyboard.press('KeyF'); await W(900); await shot(p, '7sokak'); await p.keyboard.press('KeyF'); await W(300);
    await p.keyboard.press('KeyM'); await W(600); await shot(p, '8harita'); await p.keyboard.press('KeyM');
    await p.mouse.move(640, 400); await p.mouse.wheel({ deltaY: 900 }); await ileri(p, 420); await W(1500); await shot(p, '9ilerisi');
    const f = await p.evaluate(() => new Promise(r => { let n = 0, t0 = performance.now(); const k = () => { n++; performance.now() - t0 > 4000 ? r({ fps: Math.round(n / 4), calls: __oyun.renderer.info.render.calls, tri: __oyun.renderer.info.render.triangles }) : requestAnimationFrame(k); }; k(); })); console.log('  hız', JSON.stringify(f));
    await p.keyboard.press('Escape'); await W(400); ok(await st(p, 'o.host.paused'), 'Esc duraklatıyor'); await tikla(p, 'Kaydet'); await W(1500); await tikla(p, 'Kaldığın'); await oyunda(p); await W(2000); ok(await st(p, 's.t>400 && me.perks.length===1'), 'kayıttan devam edildi');
    await ileri(p, 1200); await W(3500); await shot(p, '10son'); await tikla(p, 'Menüye'); await W(1500); await shot(p, '11menu'); ok(await st(p, 's.duration>1e8'), 'menüye dönüldü');
  } else if (kip === 'ag') {
    const p = await page(), q = await page(); await tikla(p, 'Aynı Wi'); await W(1000); await tikla(p, 'Oda Kur').catch(() => tikla(p, 'Kur')); await W(1200); await shot(p, '1oda'); await tikla(q, 'Aynı Wi'); await W(1500); await shot(q, '2liste'); const code = await p.evaluate(() => document.querySelector('#ui .kodu')?.innerText.match(/\d{4}/)?.[0]); console.log('  oda', code); await q.evaluate(c => __oyun.api.net({ m: 'join', code: c, name: 'Ali', species: 'yengec', color: '#2fb6c9' }), code); await W(1000); await shot(q, '3lobi'); await tikla(p, 'Başlat'); await oyunda(p); await oyunda(q); await W(2500);
    ok(await st(q, 's.players.filter(x=>!x.bot).length===2'), 'iki kişi aynı oyunda'); await p.bringToFront(); await p.keyboard.down('KeyW'); await W(1500); await p.keyboard.up('KeyW'); const id = await st(p, 'me.id'); ok(await st(q, `s.players.find(x=>x.id==='${id}').stats.dist>10`), 'birinin hareketi ötekinde görünüyor'); await shot(p, '4oyun');
    await q.reload({ waitUntil: 'load' }); await oyunda(q); await W(1500); ok(await st(q, 'me.bot===false && !o.host.solo'), 'sayfa yenileyen oyuna döndü'); await shot(q, '5donus');
  } else {
    const p = await page(844, 390, true); await shot(p, '1menu'); await tikla(p, 'Tek Başına'); await W(1200); await shot(p, '2secim'); await tikla(p, 'Yola'); await oyunda(p); await W(2500); await shot(p, '3oyun'); await p.touchscreen.tap(420, 130); await W(400); ok(await st(p, '!!me.goal'), 'dokununca yürüyor'); await tikla(p, 'Yapı'); await W(900); await shot(p, '4insa');
  }
} catch (e) { console.log('  ✖ DURDU', e.message); process.exitCode = 1; for (const c of b.browserContexts()) for (const p of await c.pages()) await shot(p, 'hata').catch(() => {}); }
console.log(bad.length ? 'KONSOL:\n' + [...new Set(bad)].slice(0, 12).join('\n') : '  konsol temiz'); await b.close(); process.exit();
