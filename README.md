# RK Screen

Windows x64 için kullanıcı onayıyla ekran paylaşımı ve uzaktan destek. Açık temalı Türkçe
arayüz, iki isimli görsel işaretçi, fare/klavye kontrolü, sohbet ve onaylı dosya aktarımı.
MIT lisansıyla açık kaynak.

**Güncel yayın: Beta 1 / 20261219.1.** Yerel setup `dist/1.0.0-beta.1/` altındadır
(112.701.449 bayt, SHA-256 `2e55264d…`); GitHub indirme kaydı (`meruem-sma/rk-screen-downloads`)
aynı boyut ve özeti gösterir. `20261219.1`, bağlantı ayrıntıları panelini, son oturum özetli
tanılama raporunu, protokol 10'u ve ayrı ikili kanaldan (`rk-screen-file-v10`) dosya aktarımı
2.0'ı getirir; renk/çizgi/köşe token'ları siteyle eşitlendi. `20261218.2`'nin açık arayüzü ve
marka simgesi korunur; `20261218.2` ve öncesiyle ekran paylaşımı veya dosya aktarımı kurulamaz.
Site (`../rk-screen-web/`, 40 dosya, 12 HTML sayfası) yeni hero görseli ve gerçek uygulama
arayüzünden alınan altı ekranlık galeriyle (`20261219.1` varlık sürümü) güncellendi;
görüntülerdeki cihaz/mesaj/dosya verileri örnektir. `../RK-Screen-Site.zip` (40 girdi, 1.922.294
bayt, SHA-256 `860fee55…`) bu klasörle birebir aynıdır. InfinityFree yüklemesi yapılmadığı için
canlı site hâlâ eski yapıyı gösterebilir.

## Kaynaktan çalıştırma

Windows 10/11 x64 ve Node.js 22.12+ gerekir. Bağımlılıklar sürüm kontrolünde tutulmaz;
ilk açılıştan önce `npm ci` ile hazırlanır:

```powershell
npm ci
npm run check:source
npm start
```

check:source yalnızca sözdizimini kontrol eder. Kullanıcının açık isteğiyle test
kaynakları kaldırıldı; bu komut işlev veya cihaz uyumluluğu testi değildir.

İmzasız beta kurulumu üretmek için `npm run release:beta` kullanılır.
Bu komut yeni kurulumu `dist/1.0.0-beta.1/` altında üretir; otomatik yayın yapmaz.
Adaya gerçek iki cihazda bağlantı ve temiz Windows kurulumu kabulü ayrıca gerekir.
İmzalı dağıtım hattı gerçek imzalama kimliği ister. Mevcut ücretsiz setup imzasızdır;
Windows güven kontrollerini kaldırmaz veya korumaları devre dışı bırakmaz.

## Kullanım

İki cihazda da aynı güncel yapıyı kullanın. Karşı kimliği girin; ekran sahibi
monitör ve izinleri seçerek isteği kabul eder. Ortak doğrulama kodunu başka güvenilir
iletişim yoluyla karşılaştırın. Ekran sahibi kontrolü duraklatabilir veya oturumu bitirebilir.
Otomatik profil genel kullanım, Net metin küçük yazılar, Düşük veri (30 FPS hedefi, 720p'ye
kadar ölçekleme) kısıtlı ağlar içindir; diğer profiller çözünürlüğü korur.
Hedef FPS gerçek FPS garantisi değildir. Son cihazlar ve favoriler onayı atlatmaz.
F11 tam ekranı değiştirir. Ctrl+Alt+Shift+Boşluk uzak girdiyi bırakır, izlemeye ve
pencere moduna döner. Kontrolün bekleme nedeni oturum başlığında gösterilir.
Dosya başına 512 MB, kuyrukta en fazla 20 dosya ve her dosyada ayrı alıcı onayı vardır. Dosya
baytları ayrı ve güvenilir sıralı `rk-screen-file-v10` ikili kanalından ham çerçevelerle taşınır;
eski JSON `file-chunk` iletileri kabul edilmez. Aktarım tamamlanınca SHA-256 özeti karşılaştırılır.

Setup sihirbazı Türkçe/English dil seçimi, lisans onayı, hedef klasör ve isteğe bağlı masaüstü
kısayolu sunar; güncelleme kurulumlarında kısayol sayfası gizlenir ve mevcut kısayol korunur.
Başlat Menüsü kısayolu otomatik eklenir, kurulum sonunda uygulama hemen başlatılabilir ve
kaldırma yerel uygulama verilerini silmez.

## Bu klasörde ne var?

src uygulama kodu; assets logo kaynakları; scripts kaynak/paket/imza araçları;
package.json ve package-lock.json tekrar kurulabilir bağımlılıklar; .github kaynak/derleme
iş akışlarıdır. Güvenlik, gizlilik ve lisans belgeleri korunur.
Güncel setup ve paket içeriği dist/1.0.0-beta.1 altındadır; kaynak deposuna girmez.
Kalıcı test kaynakları, eski karşılaştırma notu ve editör önerileri yoktur.
Geliştirme için yeniden kurulan node_modules sürüm kontrolüne veya site paketine girmez.

Çalışma alanında bu proje klasörü, web sitesi kaynakları ve site arşivi bulunur:

- `../RK-Screen-Site.zip`: doğrudan hosting `htdocs/` dizinine yüklenebilecek site paketi.
- `../rk-screen-web/`: web sitesi (`rkscreen.com.tr`) kaynak dosyaları. GitHub yayınları
  `meruem-sma/rk-screen-downloads` deposundan sunulur.

## Açık sınırlar

Çalışan varsayılan TURN yoktur; bazı ağ çiftleri doğrudan bağlanamaz. Ayarlar'daki ağ testi
doğrudan (STUN) ve ayarlanmışsa aktarmalı (TURN) adayları dener; karşı bilgisayarla bağlantıyı
veya TURN'ün çalıştığını garanti etmez. Bu paketin
Windows 7/8, 32 bit Windows, ARM64 yerel sürümü, macOS veya Linux desteği yoktur.
Eski sürücüler, yönetici pencereleri ve güvenli masaüstü kontrolü sınırlayabilir.
Kalıcı cihaz kimliği, bağımsız güvenlik denetimi ve kesilen dosyaya devam tamamlanmadı.

Araştırma, yapılan değişiklikler ve kalan kabul işleri: [GUNCEL-DURUM.md](GUNCEL-DURUM.md).
Kontrol, iki imleç, tam ekran, bağlantı, görüntü ve dosya aktarımı için sıralı çalışma ve kabul planı: [GELISTIRME-PLANI.md](GELISTIRME-PLANI.md).
[Güvenlik modeli](GUVENLIK-MODELI.md) · [Gizlilik](PRIVACY.md) · [Güvenlik bildirimi](SECURITY.md)
