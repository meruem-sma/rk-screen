# RK Screen: yerel geliştirme ve araştırma

19 Aralık 2026. Uygulama yapısı 20261219.1; sürüm adı 1.0.0-beta.1. Kararlı 1.0 ilan edilmedi.
Setup `dist/1.0.0-beta.1/` altında üretildi (112.701.449 bayt, SHA-256 `2e55264d…`); GitHub indirme
kaydı (`meruem-sma/rk-screen-downloads`) ve site kaydı bu yapıyı gösterecek şekilde yenilendi.
Site (`../rk-screen-web/`, 40 dosya, 12 HTML sayfası) `20261219.1` varlık sürümüyle güncellendi;
`../RK-Screen-Site.zip` (40 girdi, 1.922.294 bayt, SHA-256 `860fee55…`) kaynak klasörle birebir
aynıdır ancak InfinityFree alanına henüz yüklenmemiştir. Canlı site 18 Aralık 2026 sabahı yapılan
denetimde hâlâ eski yapıyı (`20261016.3`) gösteriyordu; yükleme kullanıcıda.

## 20261219.1: bağlantı tanılama, ikili dosya aktarımı ve site uyumu (19 Aralık 2026, güncel)

Protokol 10'a yükseltildi; `20261218.2` ve öncesiyle ekran paylaşımı veya dosya aktarımı kurulamaz.
PeerJS kimlik öneki keşif uyumu için `rkscreen-v9-` olarak korundu. Taraflar sürüm uyuşmazlığında
sessizce beklemeden ret verir: uyumsuz bağlantıya `denied` / `reason:'version'` gönderilir,
`granted` sürümü uyuşmazsa oturum `errors.explain('version')` açıklamasıyla kapanır.

- **Bağlantı ayrıntıları paneli ve oturum ölçümü:** Uzak oturumdaki panel rota, medya/veri RTT'si,
  alınan/gösterilen FPS, çözme süresi, bit hızı, kayıp, donma ve ağ tavanını
  (`availableOutgoingBitrate`) gösterir; gönderen tarafta oturum ölçüm satırı vardır. `SessionMeter`
  ölçümleri PeerConnection istatistikleri ve gerçekten gösterilen video karelerinden
  (`requestVideoFrameCallback`) toplar; eksik ölçüm sıfır sayılmaz. `diagnose` olası darboğazı (ağ,
  gönderen işlemcisi veya alan taraf) kesin neden iddiası taşımayan ipucu olarak açıklar.
- **Rapor özeti:** Kaydedilen tanılama raporuna, en fazla 120 ölçüm olayının yanına son oturum
  özeti (`summary`: rota, FPS, kayıp, donma) eklenir; `sanitizeSummary` ve `sanitizeEvents` ekran
  görüntüsü, sohbet, IP adresi, cihaz kimliği veya kimlik bilgisi geçirmez. Rapor yalnızca kullanıcı
  kaydetmeye bastığında oluşur; dışarı otomatik gönderilmez.
- **Ağ testi ve TURN:** Ayarlar'daki "Bağlantıyı test et" ekran paylaşmadan doğrudan (STUN) ve
  kullanıcı tanımladıysa aktarmalı (TURN) bağlantı adaylarını toplar. Bu test karşı bilgisayarla
  bağlantıyı veya TURN'ün çalıştığını garanti etmez. Varsayılan/çalışan TURN sunucusu yoktur; TURN
  adresi ve parolası Ayarlar'dan kullanıcı tarafından girilir, parola yerel `safeStorage` ile
  şifrelenir. Ücretli VPS/TURN altyapısı veya hesap kullanılmadı; sıkı NAT/kapalı UDP'de bağlantı
  garantisi verilmez.
- **Dosya aktarımı 2.0:** Dosya baytları PeerJS JSON kanalında Base64 olarak değil, ayrı ve
  güvenilir sıralı `rk-screen-file-v10` RTCDataChannel'ında ham ikili çerçevelerle taşınır. Çerçeve
  12 baytlık başlık ("RKSF" imi, sürüm 1, tür 1, big-endian sıra numarası) ve en çok 64 KiB
  (`CHUNK_SIZE=65536`) veriden oluşur; gönderen kanalı `transmitFile` içinde açar, alıcı
  `ondatachannel` ile kabul eder. Dosya önerisi/yanıtı/bitişi JSON kontrol kanalında kalır; parça
  onayı JSON `file-reply` (`status:'chunk'`, sıra numarası) ile döner. Alıcı çerçeveyi hem
  arayüzde hem ana süreçte doğrular, baytları yazdıktan sonra onaylar ve dosya tamamlanınca SHA-256
  özetini karşılaştırır. Uzak JSON `file-chunk` iletileri reddedilir. Dosya başına 512 MB, 20
  dosyalık kuyruk, alıcı onayı, ilerleme/hız/kuyruk görünümü ve geçici dosya temizliği korunur.
- **Arayüz ve marka uyumu:** Uygulama token'ları siteyle eşitlendi: zemin `#f2f1ed`, kenar çubuğu
  `#e8e6df`, mürekkep `#181a1d`, çizgiler `#d5d1c7`/`#aba79c`, aksan `#c22b1b`/`#a32416`, köşe
  yarıçapı `--r: 3px`. Segoe UI Variable korunur; harici yazı tipi paketlenmedi. TURN durum satırı,
  gönderen ölçüm satırı, bağlantı ayrıntıları paneli ve güncel durum metinleri eklendi; dar
  ekranlarda panel taşmaz.
- **Kontrolün güvenli tarafı:** `src/core/session.js` ve `src/main.js`, fare hareketi ve düğme
  iletilerinde pozitif `sequence` doğrular; video kaynağı değiştiğinde önceki hedefe ait
  `inputError` temizlenir. Yerel klavye önceliği, native hook/Raw Input katmanı ve işletim sistemi
  girdi yolları değiştirilmedi; bu konu ayrı prototip/fazdır.
- **Site:** `../rk-screen-web/` ana sayfasına gerçek uygulama arayüzünden alınan altı ekranlık
  galeri eklendi (`#ekranlar`, Şekil 2–7; bağlantı, ayarlar, TURN, oturum ayrıntıları, dosya
  aktarımı, sohbet). Görüntüler 1440×900 gerçek Electron `BrowserWindow` render'ından alındı;
  sahte Peer/medya katmanı ve örnek cihaz/mesaj/dosya verileri kullanıldı. Hero `assets/app.png`
  1160×790 yeni bağlantı ekranıyla yenilendi; `surum-notlari` sayfası 20261219.1 içeriğiyle
  güncellendi; tüm HTML'lerde `?v=20261219.1`, `?rk=2e55264d34fa46b5`, `112.701.449` bayt ve
  `2e55264d…` özeti kullanılır.
- **Paketleme:** Windows x64 NSIS setup imzasız beta olarak üretildi; `dist/1.0.0-beta.1/` içinde
  yalnızca setup, `release.json`, `SHA256SUMS.txt` ve `latest.yml` vardır. Setup 112.701.449 bayt,
  SHA-256 `2e55264d34fa46b52da1b582838cd648c1f1737e409b00ef50d17687feb41d80`; `release.json` 454
  bayt (LF), `signed:false`, `installVerified:false`. `build/license_*.txt` kaynakta BOM'suzdur;
  electron-builder lisans sayfası için BOM'u paketleme sırasında ekler.
- **Doğrulama:** `npm run check:source` 36 JavaScript dosyasının sözdizimini doğruladı; paket
  denetimi 34 güncel uygulama dosyasını (`app.asar` içindeki `package.json`: `1.0.0-beta.1` /
  `20261219.1`) kontrol etti. Depo dışındaki geçici `node` testleri 11 grupta protokol 10, ikili
  RKSF kanalı ve akış kontrolü, eski JSON `file-chunk` reddi, `summary` temizleme, oturum ölçümü,
  pozitif `sequence` ve `inputError` temizliğini sınadı (`ALL TESTS PASSED: 11`). Electron 44.8.0
  penceresinde gerçek `index.html`/`styles.css`/`renderer.js` ile sahte Peer/medya köprüsü
  kullanılarak 1440×900 altı ekran görüntüsü alındı; konsol hatası, yatay taşma ve eksik görsel yok.
  Arayüz görüntüleri gerçek UI'dan alınmıştır; sahte bağlantı/medya katmanı ve örnek veriler
  kullanılmıştır, gerçek iki cihaz testi değildir.
- **Site doğrulaması:** Depo dışı geçici statik denetim 40 dosya, 12 HTML ve 257 kontrolü geçti.
  Playwright 1.66.1 ile Edge (msedge), Firefox ve WebKit üzerinde 1035 kontrol geçti: 320–1920 px
  arası 14 genişlikte yatay taşma 0, galeri altı kart ve iki sütun/mobil tek sütun, yeni hero
  `app.png` 1160×790 ve altı galeri PNG'si 1440×900 yüklendi, tüm `data-*` değerleri
  `20261219.1`/`112.701.449`/`2e55264d…`/`?rk=2e55264d34fa46b5`, `window.RKScreenSite.ready`,
  tam boy galeri bağlantısı yeni sekmede PNG açtı, indirme toast'ı ve kopyalama düğmesi çalıştı,
  mobil menü/Escape/odak, 404 durumu, CSP ve konsol hatası yok, JS kapalıyken 1440/768/390/320 px'te
  içerik ve galeri okunur kaldı. WebKit'in ham PNG sekmesinde kendi enjekte ettiği stil sayfası
  reddi beklenen tarayıcı davranışı olarak ayrıldı; sayfa hatası değildir.
- **Paket:** `../rk-screen-web/` 40 dosya, 2.165.231 bayt; `../RK-Screen-Site.zip` 40 girdi,
  1.922.294 bayt, SHA-256 `860fee559f2d2f5ba7e6cab8193c54ae2aeb4fff52fb64dd6096f3b717e288d1`;
  arşivden çıkarılan tüm dosyalar kaynakla bayt bayt aynıdır.
- **GitHub dağıtımı:** `v1.0.0-beta.1` asset'leri (setup, `release.json`, `SHA256SUMS.txt`,
  `latest.yml`) yeni dosyalarla değiştirildi; asset digest'leri yerel SHA-256 değerleriyle
  eşleşiyor. İndirme adresi (`?rk=2e55264d34fa46b5`) 302 → 200 yönlendirmesiyle 112.701.449 bayt
  döndürdü; indirilen dosyanın SHA-256'sı `2e55264d…` ile eşleşti. Release notu ve
  `rk-screen-downloads` deposundaki `release.json` ile `README.md` 20261219.1'e güncellendi;
  `raw.githubusercontent.com/.../release.json` kaydı yeni yapıyı döndürdü. Site, eski CDN kaydını
  daha yeni saymadığı için önbellek gecikmesinde değerleri düşürmez.

## Site görsel revizyonu: 20261218.3 (19 Aralık 2026, tarihsel)

Uygulama yapısı `20261218.2`, setup ve `release.json` değişmedi; yalnızca web sitesi yenilendi:

- **Kimlik korundu:** Açık "basılı kılavuz/kâğıt" düzeni ve token'lar korundu (zemin `#f2f1ed`,
  yüzey `#ffffff`, mürekkep `#181a1d`, metin `#24272c`, soluk `#575c63`, çizgi
  `#d5d1c7`/`#aba79c`, ana aksan `#c22b1b`/`#9d2113`, 3 px köşe yarıçapı; ağır gölge, gradyan,
  glow ve pill yok; kendi barındırılan Fira Sans + Fira Code). Sınırlı ikincil palet eklendi:
  bağlantı/mavi `#1b5ea6`, onay/yeşil `#1c6b45`, uyarı/amber `#8c5a10`; kırmızı birincil CTA
  olarak kaldı. Sayfa bazlı vurgu `body[data-accent]` ile verilir (index/hakkinda/indir/404
  kırmızı; kurulum/surum-notlari mavi; guvenlik/gizlilik/lisans yeşil;
  sss/destek/kullanim-kosullari amber).
- **Ana sayfa (`index.html`):** Daha belirgin yapışkan üst menü; hero'da gerçek uygulama ekran
  görüntüsü (`assets/app.png`, 1160×788), iki CSS animasyonlu imleç (`guest-drift`, `host-drift`),
  onay kartı katmanı ve kısaltılmış açıklama; künye şeridi; 3 adımlı görselli akış
  (`install-fill`, `step-pulse`); 6 ikonlu özellik kartı; profil paneli (5 seçenekli seçici,
  ≤700 px'te `data-label` ile yığılmış tablo, yatay kaydırma yok); güvenlik/kapsam kartları;
  soru bağlantıları; indirme paneli. Animasyonlar `prefers-reduced-motion: reduce` ile kapanır.
- **Sürüm ve önbellek:** Tüm 12 HTML'de varlık sürümü `?v=20261218.3`, "Son güncelleme:
  19 Aralık 2026"; `sitemap.xml` `lastmod` `2026-12-19`; `.htaccess` yapı yorumu `20261218.3`;
  indirme bağlantıları aynı GitHub URL'si (`?rk=a94489c7acd781ab`); `release.json` ve uygulama
  yapısı `20261218.2` değişmedi. Inline script/style/event yok; CSP (`script-src 'self';
  style-src 'self'`, `font-src 'self'`, `connect-src 'self' https://raw.githubusercontent.com`)
  ve `window.RKScreenSite.ready` korundu; JS kapalıyken içerik statik okunur.
- **Doğrulama:** Depo dışındaki geçici `audit.cjs` 34 dosya, 12 HTML, 11 sitemap URL'si ve 407
  bağlantıyı denetledi (1103 kontrol, STATIC AUDIT OK). Playwright 1.66.1 ile Edge (msedge),
  Firefox ve WebKit üzerinde 1046 kontrol geçti: 320–1920 px arası 14 genişlik (320, 360, 390,
  414, 620, 700, 701, 768, 860, 861, 1024, 1280, 1440, 1920; 1440×900 masaüstü ve 390×844 mobil
  ayrıca), yatay taşma 0; stiller ve yazı tipleri yüklendi; CSP/konsol hatası yok;
  `window.RKScreenSite.ready` release değerleri (`1.0.0-beta.1`, `20261218.2`, 112.694.298 bayt,
  `a94489c7…`); profil seçici 5 seçenekte okuma metnini ve etkin satırı güncelledi; kopyalama
  düğmesi etiketi değiştirip geri döndü (Edge'de pano SHA-256 ile doğrulandı); indirme
  bağlantıları tıklanınca gezinme engellenip toast ve rehber bağlantısı doğrulandı; mobil menü
  açma, Escape ile odak dönüşü, dış tıklama ve gezinme; `/indir/` otomatik indirme isteği; 404
  durumu/`noindex`/mobil görünüm; `prefers-reduced-motion`; JavaScript kapalıyken 1440, 768,
  390 ve 320 px'te içerik, bağlantılar, görsel ve statik menü okunur kaldı (seçici, kopyalama ve
  mobil menü düğmesi gizli). `site.js` işlevsel mantığına dokunulmadı; uygulama için yeni işlev
  testi yapılmadı.
- **Paket:** `../rk-screen-web/` 34 dosya, 853.322 bayt; `../RK-Screen-Site.zip` 34 girdi,
  655.776 bayt, SHA-256 `4981e55c6e6a940085065a810efd74f55cfe961863cf5bcd66df4dc999f8409c`;
  arşivden çıkarılan tüm dosyalar kaynakla bayt bayt aynı.

## Beta 1 dağıtımı: 20261218.2 (önceki uygulama yapısı)

18 Aralık 2026'da `20261218.2` yapısı üretildi ve doğrulandı:

- Kurulum dosyası: `RK-Screen-Setup-1.0.0-beta.1.exe`, 112.694.298 bayt (107,5 MB),
  SHA-256 `a94489c7acd781abe683508717c9daecb42e514798320ea54811bdad95c2e4d0`.
- `latest.yml` (electron-builder) yeni boyut ve sha512 ile güncel; `dist/1.0.0-beta.1/` içinde
  yalnızca setup, `release.json`, `SHA256SUMS.txt` ve `latest.yml` bırakıldı (`win-unpacked`,
  `.blockmap`, `builder-debug.yml` silindi).
- `npm run release:beta` → `check:source` 36 JavaScript dosyası (sözdizimi) ve paket denetimi
  (`scripts/check-package.cjs --unsigned-beta`): 34 güncel uygulama dosyası; sertifika, anahtar,
  script veya test artefaktı yok. Paketlenen `app.asar` içindeki `package.json`:
  `1.0.0-beta.1` / `20261218.2`.
- `release.json` (454 bayt, LF): `version` `1.0.0-beta.1`, `build` `20261218.2`, `stage` `Beta 1`,
  `signed:false`, `installVerified:false`, `files.setup` (ad, bayt, SHA-256, GitHub URL). Aynı
  dosya `../rk-screen-web/release.json` ve GitHub indirme deposunda (`main`) bulunur. Site
  bağlantıları `?rk=a94489c7acd781ab`, varlıklar `?v=20261218.2` kullanır.
- GitHub release (`v1.0.0-beta.1`, pre-release): `RK-Screen-Setup-1.0.0-beta.1.exe` (asset
  digest `sha256:a94489c7…`), `release.json`, `SHA256SUMS.txt` ve `latest.yml` yüklendi; release
  notu `20261218.2` için yenilendi. İndirme adresi 302 ile GitHub varlık sunucusuna yönleniyor
  ve `Content-Length: 112694298` dönüyor. `raw.githubusercontent.com/.../release.json` kaydı
  CDN önbelleği dolduktan sonra `20261218.2`, 112.694.298 bayt ve `a94489c7…` döndürdü. CDN
  birkaç dakika eski kaydı sunsa bile site eski kaydı daha yeni saymadığı için değerleri
  düşürmez; gömülü `20261218.2` yedeği ve kendi `release.json` dosyasıyla çalışır.
- `release.json` alanları `signed:false`, `installVerified:false`. Temiz Windows kurulumu,
  yükseltme veya saha kabulü değildir.

## 20261218.2 değişiklikleri (20261218.1 üzerine)

- **Uygulama arayüzü:** Koyu tema yerine açık tema (`--bg #f1f0ec`, `--sidebar #e8e6e0`, aksan
  `#c62f1e`, Segoe UI Variable). Üst çubukta yalnızca sayfa etiketi kaldı; kenar çubuğundaki
  bölüm başlığı, süs etiketleri, numaralar ve bağlantı okları kaldırıldı. Cihaz kimliği alanı
  `000 000 000` yer tutucusuyla açılıyor. Uzak oturum görünümü koyu kalıyor.
- **İkinci imleç katmanı:** `src/cursor-overlay.css` turuncu-kırmızı ve beyaz palete çekildi.
- **Marka simgesi:** `#16181b` zemin ve `#f5f2ec` monogram; `rk-screen.png`,
  `rk-screen-mark.png` (256×256) ve `rk-screen.ico` yenilendi; sitenin `favicon.ico` ve
  `assets/rk-screen-mark.png` kopyaları güncellendi.
- **Site:** `../rk-screen-web/` açık "basılı kılavuz/kağıt" düzeninde tamamlandı (34 dosya, 12 HTML
  sayfası, 11 sitemap URL'si; o günkü kaynak toplamı 829.713 bayt; 19 Aralık 2026 görsel
  revizyonuyla varlık sürümü `20261218.3`, kaynak toplamı 853.322 bayt oldu; güncel ayrıntılar
  yukarıdaki "Site görsel revizyonu" bölümündedir): zemin `#f2f1ed`, yüzey `#ffffff`, mürekkep `#181a1d`,
  tek aksan `#c22b1b`/`#9d2113`; gölge, gradyan, pill ve kicker yok. Kendi barındırılan Fira Sans
  (400/500/600/700) ve Fira Code (400) woff2 dosyaları (10 dosya), yeni başlık sırası (hero,
  bağlantı adımları, özellikler, oturum sırasında araçlar ve görüntü profilleri tablosu, onay ve
  güvenlik, Beta 1 kapsamı, SSS, kurulum dosyası). Son turda `/sss/`, `/hakkinda/` (iletişim
  dahil), `/destek/` ve `/lisans/` sayfaları eklendi; üst menüye `SSS`, alt bilgiye 3 sütunlu
  bağlantı düzeni ve iletişim e-postası geldi. Ana sayfada 4 sütunlu künye şeridi (Platform,
  Lisans, Kurulum, Hesap), 3 düğümlü bağlantı akışı ve JS ile açılan 5 seçenekli görüntü profili
  seçici (tablo satırlarını ve canlı hedef metnini günceller; JS kapalıyken gizli kalır, tablo
  statik çalışır) bulunur. Yeni `assets/app.png` (1160×790), `assets/og-image.png` (1200×630,
  73.609 bayt), `assets/apple-touch-icon.png` (180×180, 20.799 bayt), `manifest.webmanifest`,
  `robots.txt`, 11 URL'li `sitemap.xml` ve `noindex, follow` taşıyan kendi canonical'lı
  `404.html` (kök-göreli asset yolları düzeltildi) eklendi. Inline script/style/event yok; CSP
  `script-src 'self'; style-src 'self'`, `font-src 'self'` ve
  `connect-src 'self' https://raw.githubusercontent.com` ile uyumlu; varlıklar `?v=20261218.2`,
  indirme bağlantıları `?rk=a94489c7acd781ab`. JS kapalıyken kopyalama düğmeleri ve mobil menü
  düğmesi gizlenir, mobil menü bağlantıları üstte statik listelenir. `.htaccess`
  `manifest.webmanifest` MIME türünü, önbellek ve deflate kurallarını içerir. `site.js` yalnızca
  gömülü yedekten veya yerel/GitHub `release.json` kayıtlarından daha yenisini uygular.
- **Site doğrulaması:** Depo dışında tutulan geçici `check-site.cjs` 34 dosya, 12 HTML sayfası ve
  11 sitemap URL'sini denetledi (STATIC AUDIT OK: kırık iç bağlantı/çapa yok, inline
  script/style/event yok, sürüm ve indirme parametreleri doğru, canonical'lar eşleşiyor, dış
  kaynak yok, manifest/`release.json` geçerli, görsellerde alt var). Electron 44.8.0 offscreen
  `BrowserWindow` ile `.htaccess` CSP başlıklarını taklit eden yerel HTTP sunucusundan 236 kontrol
  yapıldı; tümü geçti. Yedi sayfa 1440×900'de, ana sayfa ayrıca 1024×800 ve 900×800'de, altı
  sayfa 390×844'te açıldı; 404 durumu ve `noindex` doğrulandı. Tek h1, benzersiz id, kırık görsel
  yok, yatay taşma yok, CSP/konsol hatası yok, yazı tipleri yüklendi, `window.RKScreenSite.ready`
  yeni `release.json` değerlerini döndürdü (`1.0.0-beta.1`, `20261218.2`, 112.694.298 bayt,
  `a94489c7…`, indirme bağlantısı `?rk=a94489c7acd781ab`). Künye şeridi 4 sütun; profil seçici
  "Düşük veri" seçiminde ilgili tablo satırını etkinleştirip "Düşük veri: 1280 × 720, 30 FPS
  hedefi, 4 Mbps tavan." metnini yazdı; `/indir/` sayfası GitHub indirme adresini hedefledi; mobil
  menü açıldı ve Escape ile odak düğmeye dönerek kapandı. `site.js` engellendiğinde ve JavaScript
  tamamen kapalıyken ana sayfa ile dört yeni sayfa mobilde statik HTML'den okunur kaldı; seçici ve
  çıktı gizli, kopyalama düğmeleri ve mobil menü düğmesi gizli, mobil menü bağlantıları üstte
  listelendi, bağlantılar ve indirme adresi yerinde. Bu kontroller yalnızca siteyi kapsar;
  uygulamanın işlev testi değildir.
- **Paketleme:** `rkScreenBuild` `20261218.2`; setup yeniden üretildi. `build/license_*.txt`
  kaynakta BOM'suz kalıyor; electron-builder lisans sayfası için BOM'u paketleme sırasında
  ekliyor (2 Aralık 2026 notuyla aynı davranış).

## Canlı site denetimi: 18 Aralık 2026 (yükleme öncesi)

`https://rkscreen.com.tr/` HTTP üzerinden (InfinityFree challenge çerezi çözülerek) denetlendi:

- Kök sayfa hâlâ eski siteyi sunuyor: 18.351 bayt, yapı 20261016.3. Yeni sitenin `/style.css`,
  `/site.js`, `/favicon.ico`, `/assets/rk-screen-mark.png`, `/kurulum/`, `/surum-notlari/`,
  `/guvenlik/`, `/indir/` ve `/kullanim-kosullari/` adresleri 404 dönüyor; yalnızca eski
  `/gizlilik/` sayfası var.
- Canlı `/release.json` eski setup'ı gösteriyor: yapı `20261016.3`, 112.828.231 bayt, SHA-256
  `c8dd674dec3fac7a44b8ccaf1eaeb4a8190e5deddf29b26e85bc8ecb9bb9da89`.
- O günkü yerel `../rk-screen-web/` klasörü 16 dosyalık 20261127.1 paketiyle eşleşiyordu; yeni
  17 dosyalık site henüz yazılmamıştı.

Yapılacak işlem: güncel `RK-Screen-Site.zip` içeriğini (40 dosya, `.htaccess` dahil) hosting
`htdocs/` köküne çıkarmak. Yükleme sonrasında `/release.json` yapı `20261219.1`, 112.701.449 bayt
ve `2e55264d34fa46b52da1b582838cd648c1f1737e409b00ef50d17687feb41d80` özetini göstermeli;
`/`, `/indir/`, `/kurulum/`, `/surum-notlari/`, `/guvenlik/`, `/gizlilik/`,
`/kullanim-kosullari/`, `/sss/`, `/hakkinda/`, `/destek/`, `/lisans/`, `/style.css`, `/site.js`,
`/manifest.webmanifest`, `/sitemap.xml`, `/robots.txt`, `/assets/app.png`, `/assets/galeri-*.png`
(altı dosya), `/assets/og-image.png`, `/assets/rk-screen-mark.png`, `/assets/apple-touch-icon.png`,
`/favicon.ico` ve `/assets/fonts/` altındaki yazı tipleri 200 dönmelidir. Hosting paneline erişim
olmadığı için yükleme yapılmadı; bu denetim canlı sitenin yeni sürüme geçtiği anlamına gelmez.

## Beta 1 dağıtımı: 20261127.1 (önceki yapı)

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

## 20261218.1 değişiklikleri (tarihsel)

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
  Bu site tasarımı ve 17 dosyalık paket `20261218.2`'de 34 dosyalık açık kâğıt düzeniyle
  değiştirildi.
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

## Önceki yapı: 20261016.3, kontrol, iki işaretçi ve tam ekran (tarihsel)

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
testlere bağlı npm/CI adımları silindi. 20261127.1, 20261218.1, 20261218.2 ve 20261219.1 için
bu belgede kalıcı otomatik test kaynağı yoktur. 19 Aralık 2026'da `npm run check:source` (36
dosya, sözdizimi) ve paket denetimi (34 güncel uygulama dosyası; `app.asar` içindeki
`package.json`: `1.0.0-beta.1` / `20261219.1`) çalıştırıldı; setup boyutu/SHA-256'sı, `latest.yml`,
`release.json` ve GitHub asset digest'leri karşılaştırıldı. Depo dışındaki geçici `node` testleri
11 grupta protokol 10, ikili dosya kanalı, eski JSON `file-chunk` reddi, `summary` temizleme,
oturum ölçümü, pozitif `sequence` ve `inputError` temizliğini sınadı (`ALL TESTS PASSED: 11`).
Uygulama arayüzü Electron 44.8.0 penceresinde gerçek `index.html`/`styles.css`/`renderer.js` ve
sahte (stub) Peer/medya köprüsüyle açılarak altı ekran görüntülendi (1440×900); `app.png`
1160×790 bağlantı ekranı ve geçici Playwright testleri de bu turda çalıştırıldı. Geçici testler
ve çıktılar iş bitince silindi. Bu kontroller gerçek iki uzak cihazda kalite ölçümü, TURN sahası
veya temiz Windows kurulum kabulü değildir.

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

- 20261219.1 (ve sonraki paket) iki gerçek bilgisayarda zayıf/iyi ağ, Türkçe Q/F, karma
  DPI/çoklu monitör, uyku/uyanma ve ağ değişimi açısından sınanmalı; iki cihazda da aynı yapı
  kurulu olmalı.
- Güncel `RK-Screen-Site.zip` içeriği (40 dosya) InfinityFree `htdocs/` köküne yüklenmeli ve
  yükleme sonrası canlı site denetlenmeli (`/release.json` → `20261219.1` / 112.701.449 bayt /
  `2e55264d…`; galeri görselleri dahil tüm yollar 200).
- Yeni setup'ın GitHub indirmesi (`?rk=2e55264d34fa46b5`) 19 Aralık 2026'da 302 → 200
  yönlendirmesi ve `Content-Length: 112701449` ile doğrulandı; indirilen dosyanın SHA-256'sı
  `2e55264d34fa46b52da1b582838cd648c1f1737e409b00ef50d17687feb41d80` eşleşti; asset digest'leri
  `sha256:2e55264d…` ve diğer üç yardımcı dosyanın özetleriyle aynı. `raw.githubusercontent.com/.../release.json`
  kaydı CDN önbelleği dolduktan sonra `20261219.1` / `112701449` / `2e55264d…` döndürdü.
- Çalışan varsayılan TURN, bağımsız güvenlik denetimi, kalıcı doğrulanmış cihaz kimliği ve temiz
  Windows kurulum/yükseltme/kaldırma kabulü tamamlanmadı. Oturum kodu veri bağlantısına dayanır;
  ayrı medya sertifikalarını kapsamaz. Ağ testi yalnızca aday toplar; bağlantı garantisi değildir.
- Gerçek cihaz raporu olmadan bütün sorunların çözüldüğü söylenmez. Bir sonraki paketleme
  sonrasında iki cihaz da aynı yapıyı kullanmalı.

## Çalışma alanı ve temizlik

16 Ekim 2026 temizliğinde kurulu uygulama kalıntıları, test kaynakları/çıktıları, derlenmiş
uygulama, indirilebilir bağımlılık kopyaları, eski karşılaştırma notu, editör önerileri ve yerel
GitHub CLI kopyası kaldırıldı; kullanıcının İndirilenler dosyaları silinmedi. Kalıcı test
kaynakları geri eklenmedi. Çalışma alanında bugün `menzil/` (kaynak deposu), `rk-screen-web/`
(40 dosyalık güncel site kaynakları) ve `RK-Screen-Site.zip` (hosting'e yüklenecek aynı içerik)
bulunur. `node_modules` geliştirme için yeniden kuruldu; sürüm kontrolüne ve site paketine
girmez. Geçici doğrulama script'leri depo dışında tutuldu ve iş bitince silindi.
