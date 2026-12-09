<!-- source: 545286dcd4 (guide/music-room.md) -->
# Müzik Odası

**Müzik Odası** (sol menüde Müzik Odası) oyun müziğini uygulamanın içinde besteler: açılış ve giriş müzikleri, ana
menü döngüleri, keşif, savaş ve boss döngüleri, gizlilik ve gerilim müzikleri, kısa zafer ve yenilgi müzikleri. Hiçbir
şey indirilmez, hiçbir şey ücretli değildir. Uygulama akorları, melodiyi, ostinatoları, bas hattını ve davulları yazar,
sonra bunları sentezlenmiş orkestra sesleriyle bir konser salonunda çalar: yaylılar, staccato yaylılar, bakırlar, koro,
piyano, arp, flüt, bas, epik davullar (taiko, tom, trampet, timpani, zil) ve sinematik efektler (braam, yükselen ses,
darbe, drone). Aynı ayarlar her zaman aynı müziği verir.

## Başlangıç {#start}

- **Oyundaki yeri:** sekiz rol. Her tıklama o rol için kendi temposu, tonu, gaması, düzenlemesi ve davul tarzıyla yeni
  bir parça başlatır; melodi de yenidir.
  - **Giriş** bir drone ve bir braam ile yavaşça büyüyüp büyük bir darbeyle biter. Döngü değildir.
  - **Ana menü** piyano, arp ve yumuşak yaylılarla sakin bir döngüdür.
  - **Keşif** flüt melodisi, arp ve hafif vurmalılarla gezinen bir döngüdür.
  - **Savaş** taiko, staccato yaylılar ve bakır melodisiyle epik bir döngüdür.
  - **Boss savaşı** koro, braam ve daha hızlı davullarla daha ağırdır.
  - **Gerilim** gizlilik için nabız gibi atan bir bas ve alçak bir drone kullanır.
  - **Zafer** ve **Yenilgi** sesi yavaşça sönen kısa müziklerdir. Döngü değildir.
- **Rastgele** bir rol, ton, gama ve akor yürüyüşü seçer, katmanları da değiştirir.
- **Yeni melodi** bütün ayarları korur, yeni bir melodi ve ritim yazar.
- **Yapay zekâya tarif et** bir cümleyi ("ejderhaya karşı epik boss savaşı, koro ve davullar") ayarlara çevirir. Açık olan
  parçayı istenen yönde değiştirmek için **Açık olan parçayı temel al** kutusunu işaretleyin.

## Partisyon {#the-score}

Partisyon her ölçünün üstünde akoru, her notayı kendi katmanının renginde, davulları ve efektleri alttaki şeritte,
dalga biçimini de en altta gösterir. Ölçülerin üstündeki turuncu çizgi enerjidir: döngüler ikinci yarılarında
güçlenir, giriş müzikleri sona doğru yükselir. Oradan çalmak için partisyonda herhangi bir yere tıklayın. **Boşluk**
çalar ve durdurur. Çalarken bir ayarı değiştirirseniz yeni hâli aynı yerden devam eder.

Ölçer ses yüksekliğini gösterir. Her parça, ses işleme adımının müzik için kullandığı −18 LUFS seviyesine getirilir;
tepeler −1 dBFS'in altında kalır.

## Ayarlar {#settings}

- **Ton** ve **Gama**: epik ve karanlık müzik için minör ve armonik minör, daha eski ya da tuhaf renkler için Dorian
  ve Frigyen, parlak ve kahramanca müzik için majör, Lidyen ve Miksolidyen.
- **Akorlar**: gamanın akor yürüyüşleri, seçilen tonda yazılmış olarak (örneğin Dm – Bb – F – C).
- **Akor / 1 ölçü** ya da **Akor / 2 ölçü**: armoninin ne kadar hızlı ilerlediği.
- **Uzunluk**: 4 ile 32 ölçü arası (en fazla iki buçuk dakika).
- **Melodi** seçimi: melodiyi çalan çalgı (bakırlar, yaylılar, koro, flüt ya da piyano).
- **Döngü** ya da **Tek sefer**: döngü sonundan başına kesintisiz geçer (salonun yankı kuyruğu başa taşınır); tek
  seferlik parça ana akorda biter ve sesi söner.
- **BPM**, **Yoğunluk** (katmanların ne kadar erken girdiği ve davulların ne kadar yoğun çaldığı), **Melodi** düğmesi
  (melodinin yoğunluğu; 0 melodiyi çıkarır) ve **Salon**.
- **Mikser**: on katmanın her biri için bir seviye. **M** katmanı kapatır, **S** yalnız onu çalar.

## Banka ve uyarlanabilir müzik {#bank-and-adaptive-music}

**Bankaya kaydet** parçanın ayarlarını proje dosyasında saklar. Banka her parçayı tonu, temposu ve uzunluğuyla
listeler.

**Bu temadan katmanlar** açık olan parçadan üç döngü üretir: Keşif, Gerilim ve Savaş. Tonları, tempoları, uzunlukları,
akorları ve melodileri aynıdır; çalgıları ve davulları farklıdır. Bankaya işaretli olarak eklenirler. **Unreal'a set
olarak gönder** aynı tempo ve uzunluktaki 2-4 işaretli döngüyü tek bir MetaSound olarak gönderir. Birlikte çalarlar ve
oyunda **State** girişi (0, 1, 2…) aralarında yumuşak geçiş yapar. Savaş başlarken
`AudioComponent → Set Float Parameter ("State", 2)` ile ayarlayın, bitince yeniden 0 yapın.

## Yazma ve gönderme {#writing-and-sending}

- **WAV yaz** parçayı 44,1 kHz'de işler ve proje klasöründe `audio/music/<Ad>/<Ad>.wav` dosyasını yazar; yanında rolü,
  tempoyu, ölçü sayısını, döngüyü ve tonu tutan küçük bir JSON dosyası olur. Adlar Unreal'a uygun hâle getirilir ("Kale
  kapısı savaşı" → `KaleKapisiSavasi`). Dosyalar Ses Stüdyosu'nda da **Müzik Odası** altında görünür.
- **Unreal'a gönder** gerekirse WAV'ı yazar ve açık editöre `<içerik kökü>/Audio/Music` altına aktarır. Döngü,
  **SC_Music** ses sınıfına bağlı döngülü bir SoundWave olur.

Unreal editörü açık ve AssetForge bağlantısı çalışıyor olmalıdır; [Unreal Engine](unreal.md#connect) sayfasına bakın.
