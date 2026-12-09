<!-- source: c5d5f49125 (guide/ui-studio.md) -->
# Arayüz Stüdyosu

**Arayüz Stüdyosu** (sol menüde Arayüz Stüdyosu) oyununuzun arayüzünün nasıl göründüğünü, nasıl hareket ettiğini ve
nasıl duyulduğunu tek bir tema olarak tasarlar: renkler, düğme ve panel biçimi, yazı tipi, düğmelerin üzerine gelince
ve basınca nasıl tepki verdiği ve bunlarla uyumlu bir UI ses seti. Canlı bir oyun menüsü temayı siz değiştirdikçe
gösterir. Hiçbir şey indirilmez, hiçbir şey ücretli değildir.

## Başlangıç {#start}

- **Hazır temalar:** Fantastik altın, Bilim kurgu neon, Sade modern, Sıcak pastel, Karanlık korku ve Retro piksel. Her
  biri bütün renk, biçim, hareket ve ses ayarlarını belirler.
- **Rastgele** bir hazır temanın renklerini (vurgusu başka bir tona kaydırılmış olarak) başka temaların biçimi,
  hareketi ve sesleriyle karıştırır.
- **Yeni ses varyasyonu** ses ayarlarını korur, her sesin küçük ayrıntılarını değiştirir.
- **Yapay zekâya tarif et** bir cümleyi ("karanlık fantastik RPG, eski altın ve parşömen") temaya çevirir. Açık olan temayı
  istenen yönde değiştirmek için **Açık olan temayı temel al** kutusunu işaretleyin.

## Canlı önizleme {#live-preview}

Önizleme küçük bir oyun menüsüdür: **Yeni oyun** (yükleme ekranı oynatır), **Devam et** (kullanılamaz, bu yüzden
sallanır ve hata sesini çalar), **Ayarlar** ve **Çıkış** (önce soran bir pencere). Düğmeler, panel, kaydırıcılar ve
onay kutusu, **Dosyaları yaz** ve **Unreal'a gönder** ile dışa aktarılan dokuların aynısıyla çizilir.

Fareyi kullanın ya da önizlemeye tıklayıp klavyeyi bir gamepad gibi kullanın:

- **↑ ↓** seçimi düğmeden düğmeye kaydırır ve seçim kayması sesini çalar.
- **← →** seçili kaydırıcıyı ya da zorluk sekmesini değiştirir.
- **Enter** seçili düğmeye basar; **Esc** geri döner.

**Ayarlar**'da **Müzik** ve **Efektler** önizlemenin müzik ve UI ses düzeyini gerçekten değiştirir. Kaydırıcının her
adımı kaydırıcı sesini çalar; değer yükseldikçe ses de biraz incelir. **Altyazılar** aç / kapat seslerini, **Zorluk**
sekme sesini çalar.

**Menü müziği** [Müzik Odası](music-room.md)'ndan yeni bir menü parçası ya da onun bankasındaki herhangi bir parçayı
çalar. Çıkış penceresi açıkken müzik alçalır.

## Görünüş {#look}

- **Renkler:** arka plan, panel, vurgu, yazı, soluk yazı, tehlike ve başarı. Okunurluk satırı panel yazısının ve düğme
  yazısının kontrastını gösterir; düşükse uyarır (yazıda 4,5:1, düğmede 3:1 altı).
- **Biçim:** Düz, Kabartma, Cam, Çerçeve ya da Piksel; ardından **Köşe**, **Kenarlık**, **Kabartma** (üstte ışık, altta
  gölge), **Parıltı** ve **Gölge**. Düğme yazısı, düğmenin üstünde en okunur rengi seçer.
- **Yazı tipi:** yalnız önizlemede kullanılır. Yazı tipleri dışa aktarılmaz; oyun motorunda kendi yazı tipinizi seçin.

## Hareket ve his {#motion-and-feel}

- **Yumuşak**, **Çevik**, **Yaylı** ya da **Doğrusal** geçiş eğrisi ve her değişimin **Süre**si.
- Üzerine gelince **Büyüme** ve **Yükselme**, basınca **Basma** (küçülme) ve **Gömülme**.
- Klavye ve gamepad seçimi için **Seçim işareti**: parıltı, çerçeve, ok işareti ya da alt çizgi.
- **Basınca dalga efekti** imlecin olduğu yerden bir dalga yayar.

## UI ses seti {#ui-sound-set}

Her UI sesi aynı **tını**dan üretilir, böylece set bir bütün gibi duyulur: **Cam**, **Ahşap**, **Dijital**,
**Yumuşak**, **Metal** ya da **Retro 8-bit**. **Perde**, **Parlaklık**, **Uzunluk**, **Oda** ve **Ses** bütün sete
uygulanır.

On iki olay vardır: üzerine gelme, seçim kayması, tıklama, onay, geri, hata, aç, kapat, kaydırıcı, sekme, panel açılışı
ve panel kapanışı. Her birinin dinleme düğmesi, açık / kapalı kutusu, seviyesi ve perdesi vardır. Kapalı olayın sesi
olmaz ve dışa aktarılmaz.

## Banka, dosyalar ve Unreal {#bank-files-and-unreal}

**Bankaya kaydet** temayı proje dosyasında saklar.

**Dosyaları yaz** proje klasöründe `ui/<Ad>/` klasörünü yazar:

- `textures/`: düğme (normal, üzerinde, basılı, kapalı), panel, kaydırıcı yolu, dolgusu ve topuzu, onay kutusu (boş,
  işaretli); keskin ekranlar için iki kat boyutta PNG.
- `sounds/`: açık olan her olay için bir WAV.
- `<Ad>_ui.json`: renkler, biçim, hareket (geçiş eğrisi kübik Bézier olarak), düğme yazısı rengi, 9 dilim kenarları ve
  dosya adları; her oyun motoru için.

**Unreal'a gönder** gerekirse dosyaları yazar ve açık editöre `<içerik kökü>/UI/<Ad>` altına aktarır:

- Dokular UI dokusu olarak (mip yok, UI sıkıştırması); gerilebilen her parça için 9 dilimli bir Slate fırçası.
- Sesler **SC_UI** ses sınıfında.
- Slate Widget Style varlıkları: üzerine gelme ve tıklama sesleri bağlı `WS_UI_<Ad>_Button` ve aç / kapat sesleri
  bağlı `WS_UI_<Ad>_CheckBox`.
- Unreal'da kaydırıcı için stil varlığı yoktur. Kaydırıcı fırçalarını (`SB_UI_<Ad>_Slider_Bar`, `SB_UI_<Ad>_Slider_Fill`)
  ve tutamaç dokusunu bir Slider bileşeninin **Style** ayarında kullanın.
- Common UI eklentisi açıksa bir Common UI düğme stili: `BP_UI_<Ad>_ButtonStyle`.

Sonuç, nelerin oluşturulduğunu listeler. Bu Unreal sürümünün kabul etmediği bir ayar uyarı olarak bildirilir, geri
kalanı yine aktarılır.

Unreal editörü açık ve AssetForge bağlantısı çalışıyor olmalıdır; [Unreal Engine](unreal.md#connect) sayfasına bakın.
