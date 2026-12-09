<!-- source: fd5efe5869 (guide/pixel-studio.md) -->
# Piksel Atölyesi

Soldaki menüde **Piksel**, sprite, eşya, döşeme (tile), ikon ve animasyonlar için bir piksel sanatı editörü açar.
Elle çizebilir, yapay zekâya çizdirip canlandırabilir ya da bir görseli pikselleştirebilirsiniz. Belgeler proje
klasöründe `pixel/` altına kendiliğinden kaydedilir.

## Bir sprite başlatın {#start-a-sprite}

**Yeni** bir ad, bir boyut ve bir palet sorar (PICO-8, Sweetie 16, Endesga 32, Game Boy ya da siyah beyaz).
Boyutlar 16×16'dan 256×256'ya uzanır; uzun karakterler (16×24, 24×32, 32×48) ve geniş nesneler (32×16, 64×32) de
vardır. 4 ile 256 arasında istediğiniz genişlik ve yüksekliği de yazabilirsiniz. Boyutun altındaki not, o piksel
yoğunluğunun neye uygun olduğunu söyler:

- **16×16**: 8-bit görünüm, kalın siluet, az ayrıntı.
- **32×32**: 16-bit görünüm; göz, toka gibi ayrıntılar tek piksel.
- **48–64**: ayrıntılı, malzeme başına 3–4 ton.
- **96 ve üstü**: HD piksel sanatı, çizime yakın.

Üstteki liste sprite'lar arasında geçiş yapar; kopyala düğmesi birini çoğaltır, çöp kutusu onu `pixel/.trash`
klasörüne taşır (dışa aktarılmış dosyalar kalır).

## Çizim {#draw}

| Araç | Tuş | Ne yapar |
| --- | --- | --- |
| Kalem | B | Her seferinde bir piksel boyar; sürüklemek kesintisiz bir çizgi çizer |
| Silgi | E | Pikselleri temizler (kalemle sağ fare düğmesi de siler) |
| Doldur | G | Aynı renkteki bitişik alanı doldurur |
| Çizgi | L | Başlangıçtan bitişe sürükleyin |
| Dikdörtgen | R | Bir kutu sürükleyin; dolu olanı için Shift'e basılı tutun |
| Dama | D | Dama deseni boyar: iki rengi karıştırmanın klasik yolu (dithering); sağ düğme aynı desende siler |
| Gölgelendirme | S | Pikselleri paletteki bir sonraki (sol düğme) ya da önceki (sağ düğme) renge taşır; her piksel bir darbede bir kez değişir |
| Damlalık | I | İmlecin altındaki rengi alır |
| Kaydır | M | Tüm kareyi sürükler; bir kenardan çıkan diğer kenardan geri gelir |

Varsayılan olarak açık olan **Pixel-perfect (P)**, serbest kalem çizgilerindeki çift köşeleri siler; çizgiler tek
piksel kalınlığında çıkar. **Ayna (X)** iki yarıyı aynı anda boyar. **Soğan kabuğu** önceki kareyi o anki karenin
altında soluk, sonraki kareyi daha da soluk gösterir. Ctrl+Z geri alır, Ctrl+Y yineler; kare, palet ve boyut
değişiklikleri de dahil.

Gölgelendirme fırçası, rampaları kendi içinde koyudan açığa sıralı paletlerle en iyi çalışır; **Yapay zekâ ile palet**
ve **Ton rampası** böyle paletler kurar.

## Teknikler {#techniques}

**Teknikler** menüsü seçili kareye, **Bütün karelere uygula** işaretliyse bütün karelere uygulanır:

- **Dış kontur**: çizimin çevresine seçili renkle kontur. 4 yönlü olanı temiz köşeler verir; kalın olanı çaprazları
  da doldurur.
- **İç kontur**: çizimin kenar pikselleri seçili renge döner.
- **Kırıntıları temizle**: etrafı tek renk olan tek pikseller o rengi alır. Çizgilere ve köşelere dokunmaz.
- **Yatay çevir** ve **Dikey çevir**.

## Tuval ve piksel yoğunluğu {#canvas-and-pixel-density}

**Tuval**, bütün belgenin piksel sayısını değiştirir:

- **Ölçekle (yoğunluk)** çizimi yeni boyuta taşır. ½ ve ¼ daha az ayrıntılı bir sürüm çıkarır (her hücre en sık
  rengini korur, ince çizgiler kaybolmaz); 2×, 3× ve 4× her pikseli bir bloğa çevirir, yüksek yoğunlukta ayrıntı
  eklemeye hazırlar.
- **Tuval boyutu** çizime dokunmadan kenar ekler ya da kırpar; 3×3 ızgara çizimin nerede duracağını seçer.

## Palet {#palette}

Bir renkle çizmek için ona tıklayın; değiştirmek için çift tıklayın, o renkteki her piksel de değişir. **+** renk
ekler, çöp kutusu seçili rengi siler (pikselleri kalan en yakın renge geçer). **Hazır palet** başka bir palete
geçer ve her pikseli yeni paletin en yakın rengine taşır.

**Ton rampası** (hazır palet listesinin yanındaki kaydırıcı düğmesi), seçili renkten koyudan açığa 3–8 renklik bir
rampa kurar ve paletin sonuna ekler. Gölgeler maviye, ışıklar sarıya kayar (ton kaydırma); düz koyulaştırmanın
çamurlu görünümünü önler. Adım sayısını, tonun ne kadar kayacağını ve ışık aralığının genişliğini siz seçersiniz.

**Yapay zekâ ile palet:** bir sahne ya da hava tarif edin ("çölde gün batımı: kum, turuncu gökyüzü, mor gölgeler") ve
kaç renk olacağını seçin. Yapay zekâ dış hat rengi, parlak noktalar ve gölge geçişleri olan bir palet kurar;
**Uygula** sprite'ı bu palete taşır.

## Canlandırma {#animate}

Tuvalin altındaki şerit kareleri tutar: **+** boş bir kare ekler, düğmeler seçili kareyi çoğaltır, taşır ve siler;
`,` ve `.` kareler arasında gezinir. Sağdaki önizleme animasyonu oynatır; Boşluk oynatır ve duraklatır.

- **Kare süresi:** şeridin yanındaki ms kutusu seçili karenin ne kadar görüneceğini belirler; örneğin daha uzun
  bir hazırlık ya da vuruş karesi. Boş bırakılan kareler FPS'e uyar. Kendi süresi olan kareler bunu küçük resimde
  gösterir, önizleme de toplam süreyi yazar.
- **Etiketler:** liste düğmesi bir etiket ekler: idle, walk, attack gibi adlı bir kare aralığı ve yönü (ileri,
  geri ya da git-gel). Etiketler karelerin üstünde renkli çubuklar olarak görünür; düzenlemek ya da silmek için
  birine tıklayın. Önizleme kartındaki **Oynat** tek bir etiketi oynatır. Kare ekleyip sildiğinizde etiketler ve
  süreler de onlarla birlikte kayar.

**Hareket**, seçili kareden kareler üretir ve hemen arkasına ekler; isterseniz bir etiketle:

- **Bekleme / nefes:** ayaklar yerinde kalırken üst gövde dalga halinde iner kalkar (2–8 kare, 1–3 px).
- **Zıplama (ezme-uzatma):** hazırlıkta ezilme, kalkışta uzama, tepe, konarken ezilme; 6 kare.
- **Vuruş parlaması:** bütün dolu piksellerin seçilen renge (varsayılan en açık renk) döndüğü tek kare.
- **Renk döngüsü:** seçili palet renginden başlayan renkler her karede bir adım döner. Hiçbir şeyi yeniden çizmeden
  su, lav, ateş ya da yanıp sönen ışıklar için.

## Yapay zekâ ile çizim {#draw-with-ai}

Sağ sütunun üstündeki **Yapay zekâ** kartında üç düğme vardır:

- **Tariften sprite** yapay zekâ penceresini açar.
- **Bu kareyi canlandır** pencereyi seçili kareyi başlangıç alarak açar.
- **Yapay zekâ ile palet** yukarıda anlatılan palet penceresini açar.

Yapay zekâ penceresinde konuyu tarif eder ve şunları seçersiniz:

- **Tür:** karakter, yaratık, eşya ya da silah, nesne, döşeme, arayüz simgesi ya da efekt. Döşemeler kesintisiz
  tekrar eder ve tuvali doldurur; efektlerde kontur olmaz.
- **Görünüş:** yandan (platform), önden, 3/4 (RPG), tepeden ya da izometrik.
- **Hedef:** yeni bir sprite ya da bu belge (boyutu ve paleti korunur).
- **Piksel yoğunluğu:** Mini 16×16 (8 renk), 16-bit 32×32 (16), Ayrıntılı 48×48 (24), Yüksek 64×64 (32) ya da HD
  piksel 128×128 (48). Her düzey yapay zekâya ne kadar ayrıntı çizeceğini de söyler.

İki yöntem vardır:

**Yapay zekâ çizer:** ızgaraya piksel piksel, tam olarak sizin paletiniz ve tuval boyutunuzla, en çok 64×64 çizer.
Piksel sanatı kurallarına uyar: önce siluet, tek ışık kaynağı, gürültü yerine kümeler, temiz çaprazlar ve açık
bırakırsanız koyu kontur. Canlandırabilir de: bekleme, yürüme, koşma, saldırı, zıplama, hasar alma, ölme, büyü ya
da sizin tarif ettiğiniz bir hareket. Her animasyon türü yapım yönergesiyle gelir; örneğin yürüyüşte temas, iniş,
geçiş ve yükseliş pozları, saldırıda hazırlık, iz (smear) karesi, vuruş ve toparlanma. Boyuta göre en çok 12 kare.
**Seçili kareyi temel al** işaretliyse yapay zekâ tasarımınızı ve renklerinizi korur, kendi çiziminizi canlandırır.
Alttan seçtiğiniz motoru kullanır: Claude Code, Codex ya da API.

**Görsel modeli + pikselleştir:** bir görsel modelinden daha zengin bir görsel ister. Ayarlar → Yapay zeka
modelleri'ndeki OpenAI uyumlu bir sağlayıcıyla (gpt-image-1) ya da anahtarınız varsa Meshy ile çalışır. AssetForge
sonra görseli piksellere indirir. Kaynak görsel `pixel/refs/` altına kaydedilir. Teknikleri değiştirdiğinizde sonuç,
görsel yeniden üretilmeden anında yeniden hesaplanır:

- **Küçültme:** *Baskın renk* her hücrenin en sık rengini alır, yapay zekâ görsellerinin bulanıklığını ve
  gürültüsünü atar. *Ortalama* yumuşak geçişler verir. *En yakın* zaten büyütülmüş piksel sanatı olan görsellere
  uygundur.
- **Dithering:** yok (düz alanlar), animasyonda titremeyen 8/16-bit deseni için *Düzenli (Bayer)* ya da yumuşak
  geçişler için *Floyd–Steinberg*; güç ayarıyla.
- **Zemini sil:** kenarlara değen düz zemini saydam yapar. Konunun içindeki aynı renkli alanlar kalır.
- **Kırıntıları temizle** ve **Kontur ekle** (paletin en koyu rengi).
- **Palet:** seçilen yoğunluğun renk sayısıyla görselden çıkarılır ya da hazır bir palet kullanılır.

Sonuç sağda oynar. **Yeniden üret** başka bir sürüm dener; **Yeni sprite olarak aç** ya da **Kareleri ekle** onu
alır. Belgeye eklenen animasyon kendi etiketini alır. Seçili kareden başlandıysa yapay zekânın ilk karesi seçili
karenin yerine geçer.

## Görselden {#from-an-image}

**Görselden**, bir resmi sprite'ın boyutuna sığdırır ve palete indirger; böylece elle rötuş yapabilirsiniz.
Projenin ürettiği bir görseli (sprite'lar, ikonlar, arayüz) ya da bilgisayarınızdan bir dosyayı seçin. **Mevcut
paleti kullan**'ı ya da 4–32 renkle **Görselin renklerinden palet**'i seçin; o anki kareyi korumak için **Yeni
kare olarak ekle**'yi işaretleyin. Yapay zekâ penceresindeki pikselleştirme teknikleri burada da geçerlidir:
küçültme, dithering, zemin silme, kırıntı temizliği ve kontur.

## Dışa aktarma {#export}

**Sprite sheet yaz** şunları `sprites/<ad>/` klasörüne yazar:

- `<ad>_sheet.png`: tüm kareler tek satırda ya da bir ızgarada, bulanıklaşmadan 1×'ten 16×'e kadar ölçekli (büyük
  ölçekler yalnızca bir kare 2048 pikseli aşmıyorsa sunulur).
- `<ad>_sheet.json`: kare konumları, her karenin süresi ve etiketler; Godot, Phaser ve Unity aktarıcılarının
  animasyonları ayırmak için okuduğu Aseprite düzeninde (`frameTags`).
- `<ad>_anim.gif`: her karenin kendi süresiyle döngüsel GIF olarak animasyon (isteğe bağlı).
- `<ad>_f00.png`, `<ad>_f01.png`…: her kare ayrı ayrı (isteğe bağlı).

Yazdıktan sonra **Klasörde göster** klasörü açar; birlikte aç menüsü de sheet'i Aseprite'a ya da sahip olduğunuz
başka bir editöre gönderir.
