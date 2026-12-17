# RK Screen — yerel geliştirme ve araştırma

18 Aralık 2026. Güncel yapı 20261218.1; sürüm adı 1.0.0-beta.1. Kararlı 1.0 ilan edilmedi.
Setup `dist/1.0.0-beta.1/` altında üretildi (112.760.762 bayt, SHA-256 `db842952…`); GitHub indirme
kaydı (`meruem-sma/rk-screen-downloads`) ve site kaydı bu yapıyı gösterecek şekilde yenilendi.
Yeni site (`../rk-screen-web/`, 17 dosya) baştan yazıldı; `../RK-Screen-Site.zip` bu klasörle
birebir aynıdır ancak InfinityFree alanına henüz yüklenmemiştir. Canlı site 18 Aralık 2026 sabahı
yapılan denetimde hâlâ eski yapıyı (`20261016.3`) gösteriyordu; yükleme kullanıcıda.

## Beta 1 dağıtımı — 20261218.1 (güncel)

18 Aralık 2026'da `20261218.1` yapısı üretildi ve doğrulandı:

- Kurulum dosyası: `RK-Screen-Setup-1.0.0-beta.1.exe`, 112.760.762 bayt,
  SHA-256 `db842952d5a5c6122795278c4182798127463925759801746e24bd82b82611d6`.
- `latest.yml` (electron-builder) yeni boyut ve sha512 ile güncel; `dist/1.0.0-beta.1/` içinde
  yalnızca setup, `release.json`, `SHA256SUMS.txt` ve `latest.yml` bırakıldı (`win-unpacked`,
  `.blockmap`, `builder-debug.yml` silindi).
- `npm run release:beta` → `check:source` 36 JavaScript dosyası (sözdizimi) ve `check-package`:
  34 güncel uygulama dosyası; sertifika, anahtar, script veya test artefaktı yok. Paketlenen
  `app.asar` içindeki `package.json`: `1.0.0-beta.1` / `20261218.1`.
- Güncelleme kaydı `release.json` yeni biçimde (`version`, `build`, `stage`, `signed:false`,
  `installVerified:false`, `files.setup`); `src/core/updates.js` `validateRelease` ile
  20261127.1 → 20261218.1 güncellemesinin algılandığı, aynı yapıda güncelleme önerilmediği
  doğrulandı.
- `release.json` alanları `signed:false`, `installVerified:false`. Temiz Windows kurulumu,
  yükseltme veya saha kabulü değildir.

## Canlı site denetimi — 18 Aralık 2026 (yükleme öncesi)

`https://rkscreen.com.tr/` HTTP üzerinden (InfinityFree challenge çerezi çözülerek) denetlendi:

- Kök sayfa hâlâ eski siteyi sunuyor: 18.351 bayt, yapı 20261016.3. Yeni sitenin `/style.css`,
  `/site.js`, `/favicon.ico`, `/assets/rk-screen-mark.png`, `/kurulum/`, `/surum-notlari/`,
  `/guvenlik/`, `/indir/` ve `/kullanim-kosullari/` adresleri 404 dönüyor; yalnızca eski
  `/gizlilik/` sayfası var.
- Canlı `/release.json` eski setup'ı gösteriyor: yapı `20261016.3`, 112.828.231 bayt, SHA-256
  `c8dd674dec3fac7a44b8ccaf1eaeb4a8190e5deddf29b26e85bc8ecb9bb9da89`.
- O günkü yerel `../rk-screen-web/` klasörü 16 dosyalık 20261127.1 paketiyle eşleşiyordu; yeni
  17 dosyalık site henüz yazılmamıştı.

Yapılacak işlem: güncel `RK-Screen-Site.zip` içeriğini (17 dosya, `.htaccess` dahil) hosting
`htdocs/` köküne çıkarmak. Yükleme sonrasında `/release.json` yapı `20261218.1`, 112.760.762 bayt
ve `db842952d5a5c6122795278c4182798127463925759801746e24bd82b82611d6` özetini göstermeli;
`/`, `/indir/`, `/kurulum/`, `/surum-notlari/`, `/guvenlik/`, `/gizlilik/`,
`/kullanim-kosullari/`, `/style.css`, `/site.js`, `/assets/og-image.png` 200 dönmelidir.
Hosting paneline erişim olmadığı için yükleme yapılmadı; bu denetim canlı sitenin yeni sürüme
geçtiği anlamına gelmez.

## Beta 1 dağıtımı — 20261127.1 (önceki yapı)

Özel NSIS setup 27 Kasım 2026'da üretildi. 2 Aralık 2026'da `bd70305` ile kaynak lisans
dosyalarındaki BOM kaldırıldı; electron-builder paketleme sırasında lisans dosyalarını UTF-8 BOM'lu
hazırlar (kaynakta BOM varsa korur, yoksa ekler). Yapı ve setup dosyası bu düzeltmeyle değişmedi.
Kurulum dosyası 112.760.501 bayt, SHA-256:

`3d04f845ec2d389e0c04260082387ce8f3b698006175a769f2d8d568395f9685`

- Yerel `dist/1.0.0-beta.1/` içindeki `RK-Screen-Setup-1.0.0-beta.1.exe`, `release.json`,
  `SHA256SUMS.txt` ve `latest.yml` bu dosyayla eşleşir; setup dosyasının yerel SHA-256'sı 18 Aralık
  2026'da yeniden hesaplandı.
- GitHub Releases (`meruem-sma/rk-screen-downloads`, `v1.0.0-beta.1`) yayında; genel indirme
  adresi aynı boyut ve SHA-256'yı veriyor. `release.json` alanları: `signed:false`,
  `installVerified:false`.
- O günkü `../rk-screen-web/release.json` ve site dosyaları da 20261127.1 ile aynı hash'i
  gösteriyordu (18 Aralık 2026'da `20261218.1` ile yenilendi). Paketleme ve hash eşleşmesi temiz
  Windows kurulumu, yükseltme veya saha kabulü değildir.

## 20261127.1 değişiklikleri

- **Fiziksel piksel yakalama:** `sources` ekran boyutunu DIP × `scaleFactor` ile fiziksel piksel
  olarak döndürüyor; `display_id` eşleşmezse sırayla ekran dizini ve birincil ekran üzerinden
  eşleştiriliyor. Renderer yakalamada `minWidth/maxWidth/minHeight/maxHeight` değerlerini her
  zaman veriyor; görüntü bağlanınca `refreshVideoLayout()` çağrılıyor. Böylece yüksek DPI
  ekranlarda yakalama düşük çözünürlüğe düşmüyor.
- **Profil tabloları (1080p taban, `degradation: maintain-resolution`):**

  | Profil                  | Bitrate tavanı | FPS hedefi | Not                                                                                 |
  | ----------------------- | -------------- | ---------- | ----------------------------------------------------------------------------------- |
  | Otomatik (`auto`)       | 20 Mbps        | 60         | Çözünürlüğü korur                                                                   |
  | Dengeli (`balanced`)    | 16 Mbps        | 30         | Çözünürlüğü korur                                                                   |
  | Net metin (`detail`)    | 25 Mbps        | 30         | Metin ipucu; çözünürlüğü korur                                                      |
  | Akıcı hareket (`fluid`) | 28 Mbps        | 60         | Hareket ipucu; çözünürlüğü korur                                                    |
  | Düşük veri (`speed`)    | 4 Mbps         | 30         | 1080p'de 1.5× ölçek (1280×720); daha büyük kaynakta CPU yüküyle en çok 720p'ye iner |

  Bitrate çarpanı 1920×1080'e göre 1–2.5 arasında sınırlandı. Uyumluluk modu tüm profillerde
  hedefi en çok 30 FPS yapar. Önceki yapıda Otomatik/Akıcı/Düşük veri profilleri CPU yükünde
  çözünürlüğü düşürebiliyordu; artık yalnızca Düşük veri profili ölçeklenir. 4K kaynakta Düşük
  veri profili 1.5× ile başlar ve süren CPU yükünde en çok 720p'ye (3× ölçek) iner.

- **CPU uyarlaması:** Art arda her 3 CPU örneğinde FPS hedefi bir kademe düşer (60 FPS
  profillerinde 60 → 30 → 24 → 18 → 15; 30 FPS profillerinde 30 → 24 → 18 → 15). Düşük veri
  profilinde 6 örnekte `cpuScale` en çok 1.5'e, 12 örnekte `maxScale` sınırına (en çok 720p)
  çıkar. Art arda 3 temiz örnekte FPS profil hedefine döner, CPU ölçeği 0.25 azalır. Ağ
  darboğazı kademeleri aynı kaldı: 5/10/20 örnekte 30/15/8 FPS sınırı (60 FPS profillerinde
  60 → 30 → 15 → 8 FPS).
- **Yerel fare önceliği ve imleç:** hareket eşiği 2 → 3 px, enjekte hareket toleransı 1 → 5 px,
  yerel öncelik süresi 1.200 → 800 ms, ekran sahibinin imleç katmanı gizlenme süresi
  3.000 → 4.000 ms oldu. Yerel klavye için native kaynak ayrımı hâlâ yok.
- **Protokol uyuşmazlığı:** Denetleyici, `granted` mesajındaki protokol sürümü uyuşmazsa
  20 saniyelik zaman aşımını beklemeden oturumu kapatıp `version` hatasını gösteriyor.
- **Özel NSIS sihirbazı:** `build/installer.nsh` ile "Ek Kurulum Seçenekleri" sayfası eklendi
  (Türkçe/English): masaüstü kısayolu onay kutusu; güncelleme kurulumlarında sayfa gizlenir ve
  mevcut kısayol korunur. Başlat Menüsü kısayolu otomatik eklenir. `displayLanguageSelector`,
  `multiLanguageInstaller` (`tr_TR`, `en_US`, varsayılan 1055), `runAfterFinish`, kaldırma bilgi
  adresleri ve `deleteAppDataOnUninstall:false` eklendi. `build/license_tr.txt` ve
  `build/license_en.txt` lisans sayfasında kullanılır.
- **Paketleme çıktısı:** `scripts/beta-setup-config.cjs` çıktısı `dist/<sürüm>` oldu; GitHub
  iş akışı `dist/*/RK-Screen-Setup-*.exe` yüklüyor.
- Dosya aktarım protokolü, varsayılan TURN yokluğu ve güvenlik kapılarının geri kalanı bu yapıda
  değişmedi.

## 20261218.1 değişiklikleri (20261127.1 üzerine)

- **Katı ekran kimliği:** `session-begin` ve `video-state`, boş veya bağlı ekranlarla eşleşmeyen
  `displayId` değerini reddediyor ("Seçili ekran bulunamadı." / "Seçili ekran artık bağlı
  değil."). 20261127.1'de eklenen birincil ekrana sessiz düşüş kaldırıldı; böylece yakalanan
  kaynak ile girdi koordinat hedefi birbirinden ayrışamıyor ve `GUVENLIK-MODELI.md`'deki
  "bağlı olmayan ekran → ret" kuralı kodla uyumlu hale geliyor. Saf seçim yardımcısı
  `src/core/window.js` içindeki `findDisplay` oldu. `sources` içindeki `display_id` eşlemesi
  geriye dönük uyumluluk için korunuyor.
- **Arayüz etiketi:** `index.html` içindeki başlangıç kalitesi listesinde "Düşük veri · 24 FPS"
  etiketi `src/core/video.js` ile uyumlu olacak şekilde "Düşük veri · 30 FPS" yapıldı.
- **Site:** `../rk-screen-web/` baştan yazıldı (17 dosya): yeni koyu orman/antrasit tasarım,
  etkileşimli uygulama önizlemesi (Bağlantı Merkezi / Canlı Oturum sekmeleri, kalite profili ve
  kontrol modu seçici, çift imleç demosu), 5 profilli tablo, onay/güvenlik bölümü, "bugün var /
  henüz yok" kapsamı, SSS, SHA-256 doğrulama, ortak doküman düzeniyle alt sayfalar ve yeni
  `404.html`. Inline script/style yok; CSP `script-src 'self'; style-src 'self'` ile uyumlu;
  JS kapalıyken de içerik doğru. Varlıklar `?v=20261218.1` ile sürümlendi; indirme bağlantıları
  `?rk=db842952d5a5c612` önbellek kırıcısını kullanır. `og-image.png` (1200×630) eklendi.
- **Site doğrulaması:** geçici (depo dışı) doğrulama script'i bağlantı/varlık/çapa, inline
  kod yasağı, release/fallback tutarlılığı ve eski kalıntı taramasını geçti. Yerel HTTP sunucusu
  ve Electron 44.8.0 offscreen `BrowserWindow` ile 1440×900 (masaüstü) ve 390×844 (mobil)
  boyutlarında 8 sayfa + 404, CSP başlığıyla yüklendi: konsol hatası, yatay taşma veya kırık
  görsel yok. Sekme değiştirme, kalite profili, mod seçimi, imleç hareketi, mobil menü ve
  Escape ile kapatma; indir sayfası otomatik indirme davranışı; JS kapalıyken içerik kontrol
  edildi. Bu testler yalnızca siteyi kapsar; uygulamanın işlev testi değildir.
- **Paketleme:** yukarıdaki uygulama düzeltmeleri `20261218.1` setup'ına dahildir. Belgeler
  `GUNCEL-DURUM.md`, `GELISTIRME-PLANI.md`, `GUVENLIK-MODELI.md`, `README.md`,
  `WINDOWS-IMZALAMA.md` bu yapıyla güncellendi.

## Önceki yapı: 20261016.3 — kontrol, iki işaretçi ve tam ekran (tarihsel)

- Ana süreç girdi sonucu kabul/ret ve neden kodu içeriyor. Kontrol durumu, revizyonu ve işaretçi
  izni ayrı güvenilir kanaldan bildiriliyor; geç gelen imleç konumu daha yeni kontrol durumunu
  değiştirmiyor. Yerel kullanıcı, izin, görüntü bekleme ve Windows reddi arayüzde ayrı
  açıklanıyor.
- İzin kapansa veya görüntü beklese bile uygulamanın basılı girdileri bırakılabiliyor. Yerel fare
  önceliği korunuyor; o günkü eşikle iki piksele kadar küçük titreşim süreyi sürekli yenilemiyor
  (20261127.1'de eşik 3 px, süre 800 ms oldu). Yavaş gerçek hareket birikerek algılanıyor. Yerel
  klavye için native kaynak ayrımı henüz eklenmedi.
- Ekran sahibinin isimli işaretçisi yalnız uzak fare Windows imlecini taşırken değil, izin
  verilen görünür paylaşımda da çiziliyor. İşaretçi izni kapanınca iki native katman ve karşı
  taraftaki iki çizim gizleniyor.
- Tam ekran giriş/çıkış olayları düğme durumunu senkronize ediyor. Geçiş sırasında girdi
  bırakılıyor; diyalog/sohbet odağı zorla alınmıyor. F11 ana süreçte yakalanıyor;
  Ctrl+Alt+Shift+Boşluk kontrolü bırakıp izlemeye ve pencere moduna dönüyor.
- Raporlara desteklenen cihazlarda kare başına kodlama/çözme süresi, gönderilen FPS, jitter
  tampon beklemesi, atılan kare sayısı ve yerel IPC girdi süresi eklendi. Sonuncusu ağ gecikmesi
  değildir. Veri kanalı ping'i raporda ayrı olaydır; medya RTT'si ile karıştırılmaz. Rapora tuş
  metni/sohbet/parola eklenmez.

## Uygulanan iyileştirmeler (birikimli)

- Electron 44.4.5 yerine resmî kararlı 44.8.0 sabitlendi. Resmî notlarda Windows yerel pencere
  imleci, ağ hizmeti yeniden başladığında net.fetch/session.fetch ve tam ekran durumuna ilişkin
  düzeltmeler var; Chromium/V8 ve Node güncellemeleri de içeriyor. Bu, kullanıcının her
  sorununun aynı kökten geldiğini veya tümünün giderildiğini kanıtlamaz.
- Pencere ilk açılışta ekranın kullanılabilir DIP alanına sığar. Küçük ekran veya yüksek
  ölçeklendirmede minimum boyut ekranı aşmaz. Ekran alanı değişince/kaldırılınca mevcut pencere
  görünür alana alınır; tam ekran oturumuna müdahale edilmez.
- Süren işlemci darboğazında tüm profiller FPS hedefini kademeli düşürür (önce 30'a, sonra
  6'şar azalarak en az 15'e; 30 FPS profilleri 24 → 18 → 15). Yalnızca Düşük veri profilinde
  ölçekleme yapılır: 1080p'de başlangıçta 1280×720, 4K kaynakta başlangıçta 2560×1440 ve süren
  CPU yükünde en çok 720p. Otomatik, Dengeli, Net metin ve Akıcı hareket çözünürlüğü korur.
  İyi ölçümlerle kademeli dönülür; eksik ölçüm iyileşme sayılmaz; profilin bitrate tavanı tekrar
  tekrar kırpılmaz ve bitrate denetimi WebRTC'ye bırakılır.
- GPU'nun kapatıldığı Windows uyumluluk modunda yakalama ve kodlama hedefi en çok 30 FPS olur.
  Normal moddaki 60 FPS üst hedefi korunur. Yazılım çizimi ücretsizdir fakat işlemci yükünü
  artırabilir; bu yüzden herkese zorunlu varsayılan yapılmaz.
- Önceki yapının ayrı güvenilir klavye/tıklama kanalı, 256 KiB dosya penceresi, alındı onayına
  göre dosya bütçesi, ilerlemeyi izleyen zaman aşımı, iki görsel imleç, gerçek yerel fare
  önceliği, izinler ve SHA-256 bütünlük kontrolü korunur.

## Son kontroller ve kapsamları

16 Ekim 2026 temizliğinden önce 64 birim testi; arayüz, gerçek yerel WebRTC, 2 MB üzeri rastgele
veri aktarımı, sohbet, monitör geçişi, kontrol izni, işaretçi, açılış ve gerçek Windows ekran
yakalama kontrolleri uygulandı. Normal ve uyumluluk modu ayrıca denendi. Testler kullanıcının
gerçek faresine/klavyesine girdi göndermez. 44.8.0'de ilk gizli pencere görüntüsü denemesi
UnknownVizError verdi; temiz test profilindeki tekrar geçti. Eski profilden yükseltmenin bütün
cihazlarda kabul edildiği sonucu çıkarılamaz. Son npm taramasında bildirilen açık sayısı 0;
bu bağımsız güvenlik denetimi değildir.

Kullanıcının açık cevabı: "Test kaynaklarını da kaldır." Bu nedenle bu testler, sonuçları ve
testlere bağlı npm/CI adımları silindi. 20261127.1 ve 20261218.1 için bu belgede kayıtlı uygulama
işlev testi yoktur; 18 Aralık 2026'da `npm run check:source` (36 dosya, sözdizimi) ve
`npm run check-package` (34 güncel uygulama dosyası) çalıştırıldı; setup boyutu/SHA-256'sı,
`latest.yml`, `app.asar` içindeki yapı numarası ve `validateRelease` güncelleme algısı
karşılaştırıldı. Katı ekran kimliği için `findDisplay` davranışı ayrıca `node -e` ile sınandı;
Electron ana süreci/arayüzü uygulama olarak çalıştırılmadı (yalnızca site önizleme testi
yapıldı). Kalan `check:source` yalnızca sözdizimidir. Yerel kontrol gerçek iki uzak cihazda kalite
ölçümü veya temiz kurulum kabulü değildir.

## Araştırma ve alınan kararlar

| Sıkıntı                                       | Bu proje için sonuç                                                                                                                                                                                                                 |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| İşlemci/GPU kodlama yükü                      | Tek FPS değerini bütün cihazlara dayatmak yerine gerçek darboğaz ölçümüyle azaltma. Çözünürlük ölçeklemesi yalnızca Düşük veri profilinde yapılır; diğer profiller çözünürlüğü korur.                                               |
| Ana süreçte ağır iş ve fazla bileşen          | Dosyalar sınırlı parçalarla/asenkron işlenir; ek UI kütüphanesi veya arka plan hizmeti eklenmedi. Electron'un taban bellek maliyeti sürer.                                                                                          |
| Yüksek DPI ve küçük ekran                     | Fiziksel piksel ile DIP karıştırılmaz; yakalama fiziksel pikselle istenir, pencere alanı çalışma alanına göre sınırlanır. Çoklu monitörde gerçek saha kabulü yine gerekir.                                                          |
| NAT/CGNAT ve kapalı UDP                       | STUN her koşulda yeterli değildir. Çalışan TURN gerekir; statik site ve GitHub dosya barındırma bu işi yapmaz. Dil değiştirmek NAT sınırını kaldırmaz.                                                                              |
| Windows yetki sınırları                       | SendInput yalnızca izin verilen bütünlük düzeylerinde çalışır; yönetici ve UAC güvenli masaüstü normal kullanıcı uygulamasından yönetilemeyebilir.                                                                                  |
| Windows 7/8 ve 32 bit                         | Güncel Electron bu eski Windows sürümlerini desteklemez. Bu proje yalnızca Windows 10/11 x64 hedefler; eski motorla güvenliği düşürme kararı alınmadı.                                                                              |
| İmzasız paket                                 | Setup'a çevirmek yayıncı imzası sağlamaz. Bu tur sertifika, hizmet veya hesap alınmadı; Windows korumaları kapatılmadı.                                                                                                             |
| Sunucusuz aktarma adayı (18 Aralık 2026 notu) | Cloudflare Calls TURN ve kısa ömürlü kimlik bilgisi veren küçük bir Cloudflare Worker ile GitHub Releases üzerinden `electron-updater` değerlendirilebilir. Henüz kurulmadı veya uygulanmadı; hesap/alan adı taşıma gerektirebilir. |

Yararları: ortak Chromium/WebRTC altyapısı, şifreli taşıma, donanım destekli kodlama
imkânı, akış sırasında ölçüm ve kendimize ait arayüz. Sınırları: Electron taban
bellek/disk maliyeti, sürücü bağımlılığı, mevcut genel sinyal hizmeti ve eksik TURN.
Bu yüzden AnyDesk/TeamViewer ile eşdeğer güvenilirlik veya her cihazda kesintisizlik
iddiası yoktur. Yeni bir dile tam geçiş bu sorunları tek başına çözmez.

Kaynaklar:

- [Electron performans](https://www.electronjs.org/docs/latest/tutorial/performance)
- [Electron 44.8.0 resmî notları](https://github.com/electron/electron/releases/tag/v44.8.0)
- [Electron ekran/DIP API'si](https://www.electronjs.org/docs/latest/api/screen)
- [Electron eski Windows desteğinin sonu](https://releases.electronjs.org/release/v23.0.0)
- [WebRTC TURN](https://webrtc.org/getting-started/turn-server)
- [WebRTC ölçümleri](https://www.w3.org/TR/webrtc-stats/)
- [W3C görüntü tercihleri](https://www.w3.org/TR/mst-content-hint/)
- [Microsoft SendInput/UIPI](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-sendinput)
- [Electron güvenlik](https://www.electronjs.org/docs/latest/tutorial/security)

## Kalan kabul işleri

- 20261218.1 (ve sonraki paket) iki gerçek bilgisayarda zayıf/iyi ağ, Türkçe Q/F, karma
  DPI/çoklu monitör, uyku/uyanma ve ağ değişimi açısından sınanmalı.
- Güncel `RK-Screen-Site.zip` içeriği (17 dosya) InfinityFree `htdocs/` köküne yüklenmeli ve
  yükleme sonrası canlı site denetlenmeli (`/release.json` → `20261218.1` / `db842952…`).
- Yeni setup'ın GitHub indirmesi (`?rk=db842952d5a5c612`), release asset boyutu/SHA-256'sı ve
  `raw.githubusercontent.com/.../release.json` kaydı yayın sonrası API/HTTP ile doğrulanmalı.
- Çalışan varsayılan TURN, bağımsız güvenlik denetimi, kalıcı doğrulanmış cihaz kimliği ve temiz
  Windows kurulum/yükseltme/kaldırma kabulü tamamlanmadı. Oturum kodu veri bağlantısına dayanır;
  ayrı medya sertifikalarını kapsamaz.
- Gerçek cihaz raporu olmadan bütün sorunların çözüldüğü söylenmez. Bir sonraki paketleme
  sonrasında iki cihaz da aynı yapıyı kullanmalı.

## Çalışma alanı ve temizlik

16 Ekim 2026 temizliğinde kurulu uygulama kalıntıları, test kaynakları/çıktıları, derlenmiş
uygulama, indirilebilir bağımlılık kopyaları, eski karşılaştırma notu, editör önerileri ve yerel
GitHub CLI kopyası kaldırıldı; kullanıcının İndirilenler dosyaları silinmedi. Kalıcı test
kaynakları geri eklenmedi. Çalışma alanında bugün `menzil/` (kaynak deposu), `rk-screen-web/`
(17 dosyalık yeni site kaynakları) ve `RK-Screen-Site.zip` (hosting'e yüklenecek aynı içerik)
bulunur. `node_modules` geliştirme için yeniden kuruldu; sürüm kontrolüne ve site paketine
girmez. Geçici doğrulama script'leri depo dışında tutulur ve iş bitince silinir.
