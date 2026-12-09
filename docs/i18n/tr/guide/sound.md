<!-- source: ac12298abd (guide/sound.md) -->
# Ses Stüdyosu

**Ses Stüdyosu**, AssetForge'un içinde küçük, çok kanallı bir miks masasıdır. Projenizin ürettiği sesleri ya da
bilgisayarınızdaki dosyaları kanallara dizin; kırpın ve yumuşak geçiş verin; kanal başına EQ, pan ve yankı
ayarlayın; miksi WAV olarak dışa aktarın. Bilgisayarınızda çalışır (Web Audio): hiçbir şey yüklenmez.

## Ses listesi {#the-sound-list}

Sol sütun projedeki her sesi listeler:

- **Üretilenler:** ses üreten bitmiş işler: efektler, müzik, müzik durumları, motor katmanları, replikler.
- **Dışarıdan:** klasör düğmesiyle ya da Gezgin'den bir kanala sürükleyerek eklediğiniz dosyalar. Proje klasöründe
  `audio/imported` altına kopyalanırlar (WAV, MP3, OGG, FLAC, M4A, AAC, WebM; en fazla 200 MB).
- **Efektler:** Efekt Lab'ın yazdığı sesler, `audio/sfx` altında.
- **Döngüler:** Ritim Makinesi'nden döngüler, `audio/loops` altında.
- **Ortam:** Ortam Sesi sekmesinden döngüler, `audio/ambience` altında.
- **Miksler:** dışa aktardığınız miksler, `audio/mixes` altında.

Dinlemek için ▶'ye basın. Bir sesi bir kanala sürükleyin ya da seçili kanala oynatma çizgisinden koymak için çift
tıklayın.

## Bir kanala ses üretin {#generate-a-sound-onto-a-track}

**Ses üret**, sesin neye benzemesi gerektiğini (efekt, müzik ya da ortam), ne kadar süreceğini ve hangi kanala
gideceğini sorar. AssetForge Asset Listesi'ne bir ses satırı ekler ve hattını başlatır; Kütüphane'den üretmekle
aynıdır. Kesikli bir yer tutucu nereye ineceğini gösterir. İş bitince ses o kanala, oynatma çizgisine düşer.
Ayarlar'daki ses hizmetini kullanır (bir ElevenLabs anahtarı ya da bir ComfyUI sunucusu).

## Kanallar {#tracks}

Her kanalın bir sürgüsü, bir pan düğmesi, **M** (sessiz) ve **S** (solo) düğmeleri vardır. **FX** üç bantlı bir EQ
(220 Hz'de alçak raf, 1,2 kHz'de çan, 4,5 kHz'de yüksek raf) ve bir yankı gönderimi açar. Döner düğmeler: yukarı ya
da aşağı sürükleyin, ince adımlar için Shift'e basılı tutun, sıfırlamak için çift tıklayın. En fazla 16 kanal.

## Klipler {#clips}

- Bir klibi taşımak için sürükleyin, başka bir kanala da. Izgara açıkken vuruşlara (uzaklaştırınca ölçülere)
  yapışır; tempoyu **BPM** ile ayarlayın.
- Kırpmak için klibin sol ya da sağ kenarını sürükleyin; kırpılan kısım yeniden dışarı sürükleyince geri gelir.
- Yumuşak giriş ya da çıkış için üst köşedeki küçük noktayı sürükleyin.
- Zaman çizelgesinin altındaki çubuk seçili klibin kazancını ve geçişlerini ayarlar; klibi böler, çoğaltır ya da
  siler.

Tuşlar: **Boşluk** çal / duraklat, **S** oynatma çizgisinden böl, **Ctrl+D** çoğalt, **Delete** sil.

## Ritim Makinesi {#beat-maker}

**Miks**'in yanındaki **Ritim Makinesi** sekmesi kendi sesleri olan bir adım sıralayıcısıdır: indirilecek bir şey
yok, ödenecek bir şey yok. Davullar (kick, snare, clap, hi-hat, açık hat, tom, rim, shaker) ve synth'ler (bas,
pluck, klavye, pad, lead) çalarken uygulamada üretilir.

- **Davul:** her satır bir ses, her kare bir on altılık nota. Bir adımı açıp kapatmak için tıklayın, vurgu için
  Shift ile tıklayın, ne kadar sert vurduğunu değiştirmek için sağ tıklayın, boyamak için sürükleyin. Her satırın
  sessiz, seviye, akort ve sönüm ayarı vardır; **Ses ekle** ile başka sesler ekleyin.
- **Bas ve melodi:** davulların altındaki ızgara bir tona ve gamaya kilitlidir (minör, majör, dorian, frigyen,
  armonik minör, iki pentatonik); böylece her nota uyar. Nota eklemek için tıklayın, uzatmak için sağa sürükleyin;
  taşımak için notayı sürükleyin, silmek için ona tıklayın. Her şeridin bir sesi, oktavı, seviyesi, parlaklığı ve
  pan'ı vardır. En fazla dört şerit; bir akor tek adımdaki birkaç notadır.
- **Döngü ayarları:** tempo, 16 ya da 32 adım (32'ye geçmek döngüyü ikinci yarıya kopyalar), swing, ton ve gama.
  İstediğiniz kadar döngü tutun ve aralarında geçiş yapın.
- **Yapay zekâ ile öner:** bir tarz tarif edin ("karanlık synthwave kovalamaca, 110 BPM", "lo-fi köy akşamı"); yapay zekâ
  hemen çalmaya başlayan davul, bas ve melodi yazar. Yeni bir döngü olarak ekleyin ya da o ankinin yerine koyun;
  Döngünüzü istediğiniz yönde değiştirmesi için "temel al"ı işaretleyin.
- **Mikse ekle** döngüyü dikişsiz bir WAV olarak (1, 2, 4 ya da 8 tekrar) `audio/loops` altına yazar ve seçtiğiniz
  kanala, oynatma çizgisine koyar. Ses listesinde **Döngüler** altında da görünür.

Bu sekmedeyken **Boşluk** döngüyü çalar ve durdurur.

## Efekt Lab {#sfx-lab}

**Efekt Lab** sekmesi uygulamanın içinde ayarlardan retro ve arcade oyun sesleri üretir: madeni paralar, lazerler,
patlamalar, güçlendirmeler, darbeler, zıplamalar, menü bip'leri, büyü ve arayüz tıkları. Hiçbir şey indirilmez ve
hiçbir şey para tutmaz.

- **Bir tık, bir ses:** her kategori düğmesi yeni bir varyasyon üretir ve çalar. **Rastgele** her şeyi üretir,
  **Biraz değiştir** o anki sesi hafifçe kaydırır.
- **İnce ayar:** düğmeler zarf (atak, sürdürme, vuruş, sönüm), perde (başlangıç perdesi, kayma, eğri, taban,
  vibrato, perde sıçraması, tekrar), dalga (kare, testere, üçgen, sinüs, gürültü; kare genişliği), filtre
  (süpürmeli ve rezonanslı alçak geçiren, yüksek geçiren) ve efektler (flanger, bit derinliği, örnekleme düşürme,
  seviye) olarak gruplanmıştır. Bir düğmeyi yukarı ya da aşağı sürükleyin (ince adımlar için Shift), sıfırlamak
  için çift tıklayın; bıraktığınızda ses yeniden çalar. Değiştirilen düğmeler yanar.
- **Yapay zekâya tarif et:** duymak istediğinizi yazın ("uzakta boğuk bir top atışı", "menü için yumuşak bir tık");
  Yapay zekâ ayarları seçer ve ses hemen çalar. O anki sesi değiştirmesi için ("daha kısa ve daha parlak")
  "Açık olan sesi temel al"ı işaretleyin.
- **Ses bankası:** **Bankaya kaydet** ayarları proje dosyasında tutar; böylece bir sese sonra dönüp ince ayar
  yapabilirsiniz. Kayıtlı bir sesi açmak için ona, dinlemek için ▶'ye tıklayın.
- **WAV yaz** sesi `audio/sfx` altına kaydeder; **4 varyasyon** dört hafif farklı çekim yazar (`Ad 01`…`04`),
  böylece oyunda sık çalan bir ses tekrar gibi hissettirmez. **Mikse ekle** sesi yazar ve seçtiğiniz kanala, oynatma
  çizgisine koyar.

Bu sekmedeyken **Boşluk** sesi yeniden çalar.

## Ortam Sesi {#ambience}

**Ortam Sesi** sekmesi haritalar ve sahneler için katmanlardan arka plan ses yatakları kurar, uygulamanın içinde:
yağmur, rüzgâr, ateş, okyanus dalgaları, bir dere, kuşlar, cırcır böcekleri, mağara damlaları (yankılı), uğultu ya
da makine ve gök gürültüsü. Sonuç dikişsiz bir döngüdür: sonu başlangıcına karıştırılır; böylece oyun onu
tekrarladığında ek yeri duyulmaz.

- **Hazır sahneler:** hazır bir sahneden başlayın (yağmurlu orman, çöl gecesi, mağara, kamp ateşi, deniz kıyısı,
  fırtına, uzay gemisi, yaz çayırı). Her tıklama yeni bir varyasyon üretir ve çalmaya başlar.
- **Katmanlar:** soldaki düğmelerden en fazla 8 tane ekleyin. Her katmanın **Seviye**, **Pan**, **Yoğunluk** (daha
  sağanak yağmur, daha sert rüzgâr, daha çok kuş, daha çok çıtırtı, daha sık gök gürültüsü), **Ton** (daha
  karanlıktan daha parlağa; uğultu ve damlalarda daha pesten daha tize de) ve **Genişlik** (monodan genişe) ayarı
  vardır. **M** bir katmanı susturur, **S** onu tek başına çalar, ↻ aynı ayarları farklı rastgelelikle verir, × onu
  siler. Aynı tür iki kez olabilir; örneğin pes ve tiz birer uğultu.
- Değişiklikler çalarken kısa bir çapraz geçişle ve konum kaybolmadan duyulur. Katmanların üstündeki resim her
  katmanın döngü boyunca ne kadar yüksek olduğunu gösterir; beyaz çizgi oynatma çizgisidir.
- **Uzunluk** döngüyü 12 ile 60 saniye arasında ayarlar; **Ana** genel seviyeyi ayarlar.
- **Yapay zekâya tarif et:** yeri, zamanı ve havayı anlatın ("tipide bir dağ kulübesi, ocakta ateş"); yapay zekâ katmanları
  seçer ve ayarlar. O anki sahneyi değiştirmesi için "Açık sahneyi temel al"ı işaretleyin.
- **Sahne bankası:** **Bankaya kaydet** sahneyi proje dosyasında tutar; çalmak ve düzenlemek için kayıtlı bir sahneye
  tıklayın.
- **WAV döngü yaz** 44,1 kHz stereo olarak `audio/ambience` altına kaydeder; **Mikse ekle** yazar ve seçtiğiniz
  kanala koyar (önce Ortam adlı bir kanal seçilir).

Bu sekmedeyken **Boşluk** çalar ve durdurur.

## Döner düğmeler {#knobs}

Bir düğmeyi yukarı ya da aşağı sürükleyin; Shift onu ince adımlarla hareket ettirir, çift tıklama sıfırlar.
Sürüklerken imleç gizlenir, böylece ekranın kenarını geçip devam edebilirsiniz; değer düğmenin üstünde gösterilir.
Bıraktığınızda imleç bulunduğu yere geri gelir.

## Ana çıkış ve dışa aktarma {#master-and-export}

Ana çıkış bölümünde bir seviye düğmesi, yankının oda boyutu, tepeleri -2 dB'de tutan bir **limiter** ve bir stereo
ölçer vardır (kırmızı kırpılma ışığını sıfırlamak için ona tıklayın).

**Dışa aktar** miksi çevrim dışı olarak 48 kHz stereo 16 bit bir WAV'a, yankı kuyruğuyla birlikte, `audio/mixes`
altına render eder. Bu sırada bir ses yüksekliği hedefine getirebilirsiniz: yayın için -14 LUFS, efektler için -16,
oyun müziği için -18, ortam sesi için -23. Miks ardından ses listesinde görünür; başka bir kanalda ya da Unreal'da
kullanmaya hazırdır.

Miks düzeni proje dosyasına kaydedilir (ses yolları proje klasörüne göre); böylece ses dosyaları da oradaysa başka
bir bilgisayarda aynı şekilde açılır. Ses Stüdyosu tarayıcı sürümünde yoktur: ses dosyaları bu bilgisayarda kalır.
