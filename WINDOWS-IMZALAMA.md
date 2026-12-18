# RK Screen Beta 1: Windows kod imzalama

18 Aralık 2026. Yerel dağıtım `1.0.0-beta.1`, yapı `20261218.2`, Windows x64 NSIS setup
(imzasız; 112.694.298 bayt). Güncel dosya özeti `dist/1.0.0-beta.1/SHA256SUMS.txt` içindedir.
Temiz Windows kurulum kabulü bekleniyor.

## Mevcut karar

Paket imzasızdır. Bakım sorumlusu Windows'un engelleyebileceğini bilerek ücretsiz,
başvuru gerektirmeyen setup dağıtımını seçti. Ücretli hizmet satın alınmaz, hesap
başvurusu yapılmaz. Eski taşınabilir paket ve başvuru taslakları kaldırıldı.
Güncel özellikler ve sınırlar [GUNCEL-DURUM.md](GUNCEL-DURUM.md) içindedir.

Setup biçimi Windows Akıllı Uygulama Denetimi kararını kaldırmaz. Web sitesinin
TLS sertifikası uygulamaya yayıncı imzası sağlamaz. Windows korumaları değiştirilmez;
yerel geliştirme çalıştırıcısı dağıtılan setup'ın imzalandığı anlamına gelmez.

## Korunan derleme yolları

- `npm run release:beta`: kaynak sözdizimini kontrol eder ve açıkça imzasız beta setup üretir.
  Çıktı `dist/1.0.0-beta.1/` altındadır. Güncel yayını bu dizinde oluşturur.
- `npm run release` ve `npm run dist:setup`: güvenilir kod imzalama kimliği ister;
  kimlik yoksa durur. Bu yol gelecekte gerçek kimlik sağlanırsa kullanılabilir.
- `scripts/signing-config.cjs` ve `scripts/signing-preflight.cjs` yapılandırmayı,
  `scripts/check-signing-store.ps1` sertifika deposunu denetler.
- `scripts/sign.ps1` iç/dış çalıştırılabilir dosyaların geçerli, zaman damgalı
  imzalarını doğrular. İmza anahtarları kaynak koduna veya siteye konmaz.
- Desteklenen ayarlar `RKSCREEN_SIGN_THUMBPRINT` veya `CSC_LINK` /
  `CSC_KEY_PASSWORD`; eski `RKSCREEN_SIGN_CERT` / `RKSCREEN_SIGN_PASSWORD`
  eşlemesi de korunur. Parola ve özel anahtar sohbete gönderilmez.

Gerçek imzalama kimliği olmadığı için başarılı imzalama yolu doğrulanmış değildir.
İmzalı bir paket üretilmeden sitedeki imza açıklaması kaldırılmaz.

## Yayını yenileme

Aday test edilir, paket içeriği doğrulanır, güncel setup, `release.json`, `SHA256SUMS.txt` ve
`latest.yml` birlikte GitHub (`meruem-sma/rk-screen-downloads`) deposuna alınır. Site dosyaları
`../rk-screen-web/` klasöründe bulunur ve hosting paketi `../RK-Screen-Site.zip` olarak
hazırlanır. Kurulu uygulamalar kendiliğinden güncellenmez; iki bilgisayar da güncel setup'ı kurar.
