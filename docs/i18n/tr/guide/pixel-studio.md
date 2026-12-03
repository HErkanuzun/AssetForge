<!-- source: 196169bd18 (guide/pixel-studio.md) -->
# Piksel Atölyesi

Soldaki menüde **Piksel**, sprite, eşya, ikon ve küçük animasyonlar için bir piksel sanatı editörü açar. Her şey
uygulamada çizilir; belgeler proje klasöründe `pixel/` altına kendiliğinden kaydedilir.

## Bir sprite başlatın {#start-a-sprite}

**Yeni** bir ad, bir boyut (16×16'dan 128×128'e ya da 32×16) ve bir palet sorar: PICO-8, Sweetie 16, Endesga 32,
Game Boy ya da siyah beyaz. Üstteki liste sprite'lar arasında geçiş yapar; kopyala düğmesi birini çoğaltır, çöp
kutusu onu `pixel/.trash` klasörüne taşır (dışa aktarılmış dosyalar kalır).

## Çizim {#draw}

| Araç | Tuş | Ne yapar |
| --- | --- | --- |
| Kalem | B | Her seferinde bir piksel boyar; sürüklemek kesintisiz bir çizgi çizer |
| Silgi | E | Pikselleri temizler (kalemle sağ fare düğmesi de siler) |
| Doldur | G | Aynı renkteki bitişik alanı doldurur |
| Çizgi | L | Başlangıçtan bitişe sürükleyin |
| Dikdörtgen | R | Bir kutu sürükleyin; dolu olanı için Shift'e basılı tutun |
| Damlalık | I | İmlecin altındaki rengi alır |
| Kaydır | M | Tüm kareyi sürükler; bir kenardan çıkan diğer kenardan geri gelir |

**Ayna (X)** iki yarıyı aynı anda boyar; karakterler ve simetrik eşyalarda işe yarar. **Soğan kabuğu** önceki
kareyi o anki karenin altında soluk gösterir. **Çevir** kareyi ters çevirir. Ctrl+Z geri alır, Ctrl+Y yineler; kare
ve palet değişiklikleri de dahil.

## Palet {#palette}

Bir renkle çizmek için ona tıklayın; değiştirmek için çift tıklayın, o renkteki her piksel de değişir. **+** renk
ekler, çöp kutusu seçili rengi siler (pikselleri kalan en yakın renge geçer). **Hazır palet** başka bir palete
geçer ve her pikseli yeni paletin en yakın rengine taşır.

**Claude ile palet:** bir sahne ya da hava tarif edin ("çölde gün batımı: kum, turuncu gökyüzü, mor gölgeler") ve
kaç renk olacağını seçin. Claude dış hat rengi, parlak noktalar ve gölge geçişleri olan bir palet kurar;
**Uygula** sprite'ı bu palete taşır.

## Canlandırma {#animate}

Tuvalin altındaki şerit kareleri tutar: **+** boş bir kare ekler, düğmeler seçili kareyi çoğaltır, taşır ve siler;
`,` ve `.` kareler arasında gezinir. Sağdaki önizleme animasyonu ayarladığınız FPS ile oynatır; Boşluk oynatır ve
duraklatır.

## Görselden {#from-an-image}

**Görselden**, bir resmi sprite'ın boyutuna sığdırır ve palete indirger; böylece elle rötuş yapabilirsiniz.
Projenin ürettiği bir görseli (sprite'lar, ikonlar, arayüz) ya da bilgisayarınızdan bir dosyayı seçin. **Mevcut
paleti kullan**'ı ya da 4-32 renkle **Görselin renklerinden palet**'i seçin; o anki kareyi korumak için **Yeni
kare olarak ekle**'yi işaretleyin.

## Dışa aktarma {#export}

**Sprite sheet yaz** şunları `sprites/<ad>/` klasörüne yazar:

- `<ad>_sheet.png`: tüm kareler tek satırda ya da bir ızgarada, bulanıklaşmadan 1×, 2×, 4× ya da 8× ölçekli.
- `<ad>_sheet.json`: Godot, Phaser ve Unity aktarıcılarının okuduğu Aseprite düzeninde kare konumları ve
  zamanlama.
- `<ad>_anim.gif`: döngüsel GIF olarak animasyon (isteğe bağlı).
- `<ad>_f00.png`, `<ad>_f01.png`…: her kare ayrı ayrı (isteğe bağlı).

Yazdıktan sonra **Klasörde göster** klasörü açar; birlikte aç menüsü de sheet'i Aseprite'a ya da sahip olduğunuz
başka bir editöre gönderir.
