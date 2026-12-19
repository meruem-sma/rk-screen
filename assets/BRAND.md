# RK Screen işareti

18 Aralık 2026. İşaret ilk olarak 15 Ekim 2026'da image_gen aracıyla üretildi; CLI veya ücretli
API anahtarı kullanılmadı. `20261218.2` yapısı için renkleri yenilendi: koyu antrasit zemin
(`#16181b`) ve krem monogram (`#f5f2ec`). Harf biçimi, oranlar ve yuvarlatılmış kare çerçeve
korundu; yalnızca çerçevenin dışı saydamdır.

- `assets/rk-screen.png`: 1254×1254 kaynak PNG.
- `assets/rk-screen-mark.png`: 256×256 PNG; uygulama kenar çubuğunda ve site başlığında kullanılır.
- `assets/rk-screen.ico`: aynı PNG'nin 16/24/32/48/64/128/256 piksel ICO dönüşümü. Kaynak PNG
  değişince `scripts/create-icon.cjs` ile yeniden üretilir.
- `../rk-screen-web/favicon.ico` ve `../rk-screen-web/assets/rk-screen-mark.png`: sitenin
  kullandığı kopyalar.

İlk istem: “Production Windows app icon for RK Screen, a remote desktop and screen sharing app.
One original, balanced, compact geometric uppercase RK monogram with a subtle screen corner /
connection idea. Bold, legible at 16–48 pixels, optically centered, equal visual weight, sage
green #b2c6a7 inside a deep charcoal #18201d rounded-square tile; transparent outside the tile.
No extra words, mockups, watermarks, circuitry or imitation of AnyDesk/TeamViewer logos.”

Son düzeltme istemi: “Preserve the RK monogram shape, proportions, layout and rounded-square tile.
Make the sage monogram uniform #b2c6a7 and tile opaque #18201d. Remove grain, shading and accidental
transparent artifacts. Transparent pixels only outside the rounded-square boundary. Crisp small-icon edges.”

18 Aralık 2026 renk güncellemesi: aynı monogram ve kare çerçeve korunarak zemin `#16181b`,
monogram `#f5f2ec` yapıldı; uygulama simgesi, kenar çubuğu işareti ve site kopyaları bu paletle
yeniden üretildi.

19 Aralık 2026 arayüz uyumu (`20261219.1`): işaretin kendi renkleri değişmedi; uygulama
arayüzünün zemin, çizgi ve vurgu token'ları siteyle eşitlendi (`#f2f1ed` zemin, `#181a1d`
mürekkep, `#c22b1b` vurgu, `--r: 3px`). Segoe UI Variable korundu.
