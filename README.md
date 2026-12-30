# 🐢 DEVKENT

**Devin sırtında bir kent kur.** Tarayıcıda çalışan, rekabetçi 3D tycoon oyunu.

![Devkent ana menü](docs/gorseller/menu.jpg)

Herkesin şehri, yürüyen dev bir yaratığın sırtında. Diyar diyar gez, hammadde topla, atölyelerinde işle, kentlerde sat, yaratığını büyüt.
Rakiplerin de aynısını yapıyor. Süre dolduğunda en zengin şehir kazanır.

- **4 yaratık:** kaplumbağa, yengeç, mamut, salyangoz
- **5 diyar, 6 kent, 14 mal, 18 yapı** ve komşuluk bonusları
- **Ortak pazar:** çok satılan malın fiyatı herkes için düşer
- **Tosla!** Koşarak çarptığın rakibin yükü yere saçılır
- **İhaleler, göktaşları, fırtınalar** ve en zengini kovalayan dev solucan
- **Sokağa in:** yaratık yürürken kendi şehrinde yaya gez
- **Tek başına** botlara karşı ya da **aynı Wi‑Fi'de** 8 kişiye kadar

| Gece şehri | Tos! |
|---|---|
| ![Gece](docs/gorseller/gece.jpg) | ![Tos](docs/gorseller/tos.jpg) |

## Kurulum
[Node.js](https://nodejs.org) gerekir.

**Windows:** `baslat.bat` dosyasına çift tıkla. İlk açılışta gerekenleri kendisi kurar.

**Diğer sistemler:**
```
npm install --omit=dev
npm start
```
Sonra `http://localhost:4600` adresini aç. Aynı Wi‑Fi'deki cihazlar, pencerede yazan `http://192.168…:4600` adresine girer.

## Kumanda
| Tuş | İş |
|---|---|
| Sol tık (yere) | Oraya yürü; çift tık = koşarak |
| W A S D / oklar | Yaratığı sür |
| Shift ya da Boşluk | Koş. Koşarken rakibe çarparsan tos! |
| Sürükle, tekerlek | Kamera |
| B | Yapı menüsü |
| E | Kentte hepsini sat |
| F | Şehrinin sokaklarına in, yürü |
| H | Böğür |
| M | Harita |
| X | Dur |
| Tab / Esc | Sıralama / duraklat |

Telefonda ekrandaki kol ve düğmeler çıkar.

## Geliştirme
Derleme adımı yoktur; modellerin, dokuların ve seslerin tamamı kodla üretilir (Three.js + WebAudio).

- `shared/` kurallar, denge sayıları (`config.js`), dünya, yapay zekâ
- `client/` çizim, arayüz, ses
- `server.js` dosya ve oda sunucusu
- `docs/SOZLESME.md` modüllerin birbirine nasıl bağlandığı
- `npm test` testler · `node tools/denge.js` denge ölçümü · `node tools/oyna.js solo .` oyunu Chrome'da uçtan uca oynar
