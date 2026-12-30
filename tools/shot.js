// Başsız Chrome ile ekran görüntüsü. Kendi geçici sunucusunu açar.
// node tools/shot.js <yol> <çıktı.png> [--w 1280] [--h 720] [--wait 2500] [--js "ifade"] [--after 800]
// --js sayfada çalışır (await olabilir), sonucu yazdırılır; sonra --after ms beklenip görüntü alınır. Konsol hataları da yazdırılır.
import puppeteer from 'puppeteer-core'; import http from 'node:http'; import { serveFile } from '../server.js';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const srv = http.createServer(serveFile); await new Promise(r => srv.listen(0, r));
const b = await puppeteer.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
try {
  const p = await b.newPage(); await p.setViewport({ width: +opt('w', 1280), height: +opt('h', 720) });
  p.on('console', m => { if (['error', 'warn', 'log'].includes(m.type())) console.log(`[${m.type()}]`, m.text().slice(0, 400)); }); p.on('pageerror', e => console.log('[HATA]', e.message, (e.stack || '').split('\n')[1] || ''));
  p.on('response', r => { if (r.status() >= 400) console.log('[' + r.status() + ']', r.url()); });
  await p.goto(`http://localhost:${srv.address().port}/${a[0].replace(/^\//, '')}`, { waitUntil: 'load' }); await new Promise(r => setTimeout(r, +opt('wait', 2500)));
  if (opt('js')) { console.log('js →', JSON.stringify(await p.evaluate(`(async()=>{return (${opt('js')})})()`))); await new Promise(r => setTimeout(r, +opt('after', 800))); }
  await p.screenshot({ path: a[1] }); console.log('kaydedildi', a[1]);
} finally { await b.close(); srv.close(); process.exit(0); }
