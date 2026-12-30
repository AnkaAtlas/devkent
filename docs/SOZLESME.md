# DEVKENT — modül sözleşmesi

Oyun: Herkes, yürüyen DEV BİR YARATIĞIN SIRTINDA kurulu şehri yönetir (kaplumbağa, yengeç, mamut, salyangoz).
Diyarları gezer, hammadde toplar, sırtındaki atölyelerde işler, kentlerde satar, yaratığını büyütür.
Pazarlar, yataklar, ihaleler, göktaşları ortaktır; rakibe toslanıp yükü yere saçılır. Süre bitince en zengin kazanır.
Tek başına (tarayıcıda, botlarla) veya aynı Wi‑Fi'de (Node sunucu) oynanır.

## Genel kurallar
- Düz ES modülleri, derleme adımı YOK, yeni bağımlılık YOK, dışarıdan (CDN, font, resim) hiçbir şey yüklenmez. `import * as THREE from 'three'`, `three/addons/...` importmap ile gelir.
- Three.js r188. Bütün modeller/dokular/sesler kodla üretilir.
- Oyuncunun gördüğü her metin doğru Türkçe karakterlidir.
- Veri tek yerde: `shared/config.js`. Kurallar: `shared/sim.js`. Dünya: `shared/world.js`. ÖNCE bu üçünü oku.
- Zayıf bilgisayarda akmalı: hedef tüm sahne < 250 çizim çağrısı, < 500 bin üçgen. Birleştirilmiş geometri / InstancedMesh kullan. Her karede nesne yaratma (GC).
- Test: `node tools/shot.js dev/<sayfa>.html <çıktı.png> --wait 2500 --js "ifade"` (başsız Chrome; konsol hatalarını da yazdırır).

## Yön ve ölçü
- Yaratık yönü `h`: ileri = (sin h, 0, cos h). Model +Z'ye bakar, `group.rotation.y = h`. Birim ≈ 1 m değil; yaratığın sırtı 30–65 birim, ev ≈ 5 birim yüksek, harita yarıçapı 900.
- Karolar: `tilePos(i)` güverte (deck) uzayında {x,y,z}; altıgen çevrel yarıçapı `HEX`=5, sivri ucu ±Z yönünde. Seviye L'de ilk `LEVELS[L-1].tiles` karo açıktır, sırt yarıçapı `LEVELS[L-1].shellR`.

## Sanat yönü: "Masal kitabı, alacakaranlık"
Yumuşak, yuvarlak hatlı low-poly; flatShading; vertex color; doygun ama tozlu renkler. Gölgeler soğuk mor-lacivert, ışık sıcak şeftali. Gece pencereler ve fenerler sıcacık yanar. Neon, metalik parlaklık, gri beton YOK. Minyatür/diorama hissi; siluetler uzaktan okunmalı.
Palet: gece `#231942`, mor `#5e548e`, gül `#e07a8b`, şeftali `#ffb58a`, krem `#fff1dc`, bal `#f5b83d`, çam `#2f6f62`, turkuaz `#2fb6c9`, kiremit `#d9583b`, ahşap `#8a5a3c`.
Ortak malzeme: `MeshLambertMaterial({ vertexColors: true, flatShading: true })`. Işıkları worldview kurar (1 yönlü + 1 hemisfer). three renk yönetimi açıktır: hex'i `new THREE.Color(hex)` ile al, vertex color'a r,g,b yaz.

## Modüller

### client/js/creatures.js
```js
createBeast({ species, color, level }) → {
  group,            // sahneye eklenir; konum/rotasyonu DIŞARIDAN verilir (y = arazi yüksekliği)
  deck,             // THREE.Group; şehir buna eklenir. Orijini sırtın tepesi = karo 0. Yürürken gövdeyle hafifçe salınır.
  setLevel(level),  // yumuşak büyüme animasyonu
  update(dt, { v, turn, boosting, stun, harvesting, honk }, heightAt), // v: birim/sn. heightAt(x,z) dünya yüksekliği (ayak basımı için)
  poke(kind),       // 'ram' | 'hit' | 'honk' | 'grow' | 'happy' tek seferlik tepki animasyonu
  deckY,            // güncel güverte yüksekliği (seviyeye göre), kamera için
  dispose()
}
beastIcon(species, color, size=256) → Promise<dataURL>  // seçim ekranı resmi, saydam zemin
```
### client/js/buildings.js
```js
createCity(color) → { group, sync(tiles, level), update(dt, night /*0..1*/), setGrid(visible), pick(raycaster) → karo no | -1,
   setGhost(tile | -1, type | null, ok), setSelected(tile | -1), popup(tile) /* inşa zıplaması */, craftPuff(tile), dispose() }
buildingIcon(type, level=1, size=128) → Promise<dataURL>   // saydam zemin, önbellekli
```
`tiles` = oyuncunun `p.tiles` dizisi (`{type, level, off, on}` | null).
### client/js/worldview.js
```js
createWorldView(scene, renderer, world, quality /*0 düşük,1 orta,2 yüksek*/) → {
  update(dt, t /*oyun saati sn*/, camera, state), // yatak doluluğu state.fields, gün döngüsü DAY_LEN
  night,            // 0..1 güncel
  sun,              // DirectionalLight
  heightAt(x,z), setQuality(q), pickGround(raycaster) → {x,z}|null, dispose() }
```
Arazi, bitki örtüsü/kayalar, kentler (diyarına göre mimari), yataklar, gökyüzü, bulut denizi (dünya kenarı), sis.
### client/js/fx.js
```js
createFx(scene, heightAt) → { update(dt, state, camera, getBeast /* id → {x,y,z,deckY,radius,color} | null */, meId),
  event(ev, getBeast),       // sim olayı (aşağıda)
  footstep(x, z, size, biome), float(text, x, y, z, color), marker(x,z) /* gidilecek yer işareti */, clearMarker(), dispose() }
```
Göktaşı, solucan, fırtına, sandıklar, zıpkın, toz, para/mal uçuşu, havai fişek.
### client/js/ui.js + client/ui.css
```js
createUI(root, api) → { screen(ad, veri), update(state, meId, world, extra), event(ev, state, meId), toast(text, tür), dispose() }
```
### client/js/audio.js
```js
createAudio() → { unlock(), setVolume({master, music, sfx}), play(ad, {gain, pan, rate}), event(ev, isMe, distance), update(dt, { night, biome, tension, speed, boosting, inTown }), dispose() }
```
### shared/ai.js
```js
runBots(state, world, dt, command) // p.bot olanları oynatır; hafızasını p.ai içinde düz JSON tutar
```

## Simülasyon olayları (`{e, p, ...}`; p = yapan oyuncu id'si)
honk; build{tile,type}; upgrade{tile,type,level}; demolish{tile}; swap{a,b}; sell{gold,n,town}; contract{gold,good,town}; grow{level}; perk{id}; harvest{good,n} (saniyede birkaç kez); craft{tile,good}; ram{to,n,x,z}; loot{n,x,z}; zipkin{to,good}; newcontract{id}; meteor{id,x,z} (düştü); worm{to} (çıktı); wormhit{x,z}; wormdead{x,z}; wormbite{n,x,z}; wormgone{x,z}; storm; over.
Göktaşı `state.meteors[]`: `{id,x,z,land,amount,hit}` — `land` anına kadar gökten düşer; yalnız `meteorVisible(state, me, m)` doğruysa göster.
