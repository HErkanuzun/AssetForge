<!-- source: 8f769142ce (guide/map-designer.md) -->
# Harita Masası

**Harita Masası** (Tasarım ve Hikâye → Harita Masası) oyun haritasının kendisini tasarladığınız yerdir:
arazi, su, hangi bölgenin nerede olduğu, oyuncunun hikâyenin hangi anında hangi alanlara girebildiği ve
hikâyenin nerede ilerlediği. Hazır olunca tek tıkla açık Unreal seviyesine kurulur.

Harita Masası masaüstü uygulamasında çalışır; yükseklik haritaları büyük dosyalardır.

## Harita açın {#start-a-map}

- **Yeni harita** 2 km'lik bir harita açar (**Büyük harita** 4 km). Kenar uzunluğunu, yükseklik farkını (en
  alçak noktadan en yükseğe), çözünürlüğü ve deniz seviyesini **Harita** sekmesinden değiştirin.
- **Arazi üret** bir başlangıç arazisi yapar: tepeler, dağlar, ada, bir yanı deniz olan kıyı, takımada,
  ortasında göl olan havza, ova, ortadan geçen vadi ya da platoya oyulmuş kanyon. Aynı tohum aynı araziyi
  verir; **Pürüzlülük** ayrıntı ekler, **Erozyon** yağmur suyunun vadileri oymasını ve sırtları
  keskinleştirmesini sağlar. **Nehirleri ve gölleri de oluştur** açıksa nehirler yeni arazide suyun
  toplandığı yerlerden çıkar, yollarındaki derin çukurlar göl olur; haritadaki eski nehir ve göllerin yerine
  geçer. Ada, kıyı ve takımada biçimleri deniz seviyesini de ayarlar. **4 öneri** biçimin dört küçük
  önizlemesini gösterir; birine tıklayınca tam harita ondan üretilir. **Ctrl+Z** üretimi nehirleri, gölleri
  ve deniz seviyesiyle birlikte geri alır.
- **İçe aktar** elinizdeki haritayı alır:
  - **gri ya da 16 bit yükseklik haritası** (PNG, R16, RAW) olduğu gibi arazi olur. *Ters çevir* koyuyu
    yüksek yapar; *Tüm aralığa yay* yükseklik aralığının tamamını kullanır;
  - **renkli çizim harita** (eskiz, fantastik harita, tasarım belgenizdeki harita) renklerine ayrılır. Her
    renge bir arazi türü (su, ova, tepe, dağ, zirve ya da yazı ve çizgiler için *yok say*) ve isterseniz bir
    bölge seçersiniz. Yükseklik bu sınıflardan doğal bir pürüzle üretilir, su alanları denizin altına iner
    ve bölgeler sizin yerinize boyanır.

Çözünürlük bir Unreal Landscape boyutudur: kenar başına 505, 1009, 2017 ya da 4033 nokta. Liste bir
noktanın kaç metre tuttuğunu gösterir.

## Gezegen üretin {#generate-a-planet}

**Gezegen üret** tek seferde koca bir dünya kurar: kilometrelerce genişlikte, kendi iklimi, biyomları,
dağları, denizi, nehirleri, gölleri ve mağaralarıyla bir harita. Geniş bir açık dünya için ya da uzay
oyununda her gezegene ayrı bir harita yapmak için kullanın.

1. Bir **tür** seçin: canlı dünya, okyanus dünyası, çöl dünyası, buz dünyası, kristal dünya, volkanik dünya,
   havasız ay ya da ağır dünya (yüksek çekim). Önizleme kuracağınız dünyayı gösterir.
2. Aynı türden başka bir dünya için **tohumu** değiştirin. Aynı tarif hep aynı dünyayı verir.
3. Kenar uzunluğunu (en çok 24 km), en yüksek dağı, denizin payını, sıcaklığı, erozyonu ve kaç nehir, göl,
   mağara istediğinizi ayarlayın.
4. **Güneşi** seçin. *Doğup batar* kuzeyi soğuk, güneyi sıcak yapar. *Hep aynı yerde durur* kendi etrafında
   dönmeyen dünyalar içindir: güneşi yerleştirmek için önizlemeye tıklayın; ondan uzaklaştıkça hava soğur.
5. **Biyomları** iklim tablosunda dizin: sağ sıcak, yukarı nemli. Bir biyomun iklimini değiştirmek için
   noktasını sürükleyin; tabloda büyük yer tutan biyom karada da çok yer tutar. Biyomları yeniden
   adlandırın, çıkarın ya da ekleyin (en çok 12). İlk biyom başlangıç bölgesidir.
6. **Denizi ne dolduruyor?** seçin: su, buz, lav, asit, sıvı metal ya da bulut. Haritada denizin, göllerin ve
   nehirlerin rengi buna göre çizilir.
7. **Yeni harita olarak oluştur**. Öteki haritalarınıza dokunulmaz.

Her biyomun yalnız rengi değil, yeryüzü biçimi de farklıdır: çayırlar yumuşak dalgalanır, kanyonlar yüksek
bir düzlüğü keser, taş sütunlar yüzlercesiyle dikilir, kumullar rüzgâra göre dizilir, volkanların tepesi
çukurdur, buzullarda çatlaklar vardır. Yeni haritayla birlikte şunlar gelir:

- haritaya boyanmış biyomlar; **Evren**'e kendi renkleriyle bölge olarak eklenir;
- ilk biyomda bir iniş yeri, her biyomda bir simge yapı yeri ve iki kaynak alanı, seyir noktası olarak en
  yüksek zirve;
- dağın bir salonu taşıyacak kadar kalın olduğu yerlerde **mağara girişleri**. Noktanın notu salonun
  boyutunu, üstündeki kayayı ve sonraki mağaraya giden tüneli yazar. Landscape'te çatısı olan bir boşluk
  olamaz; mağaranın kendisini ayrı bir mesh ya da seviye olarak yapıp girişini oraya koyun.

**Harita** sekmesi gezegenin çekimini, gün uzunluğunu ve tehlikesini gösterir. Bunlar oyununuz için bilgidir
ve dışa aktarılan harita verisine yazılır. **Tarifini aç** ayarları geri getirir: bir çeşidini yapmak için.

## Araziyi düzenleyin {#edit-the-land}

| Araç | Tuş | Ne yapar |
| --- | --- | --- |
| Seç / taşı | V | Noktaları, gölleri, alanların, yolların ve nehirlerin köşelerini seçip sürükler |
| Yükselt, Alçalt | B, N | Zemini yükseltir ya da alçaltır |
| Yumuşat | S | Basamakları ve sivrilikleri yumuşatır |
| Düzleştir | F | İlk tıkladığınız yüksekliğe düzler (kasaba için düzlük) |
| Pürüz ekle | J | Doğal engebe ekler |
| Bölge boya, Bölge doldur | P, G | Evren'deki bir bölgeyi haritaya boyar ya da kapalı bir alanı doldurur |

Boyut ve güç haritanın üstündedir. **Ctrl+Z / Ctrl+Y** fırça darbelerini geri alır ve yineler. Tekerlek
yakınlaştırır, sağ tıkla ya da Boşluk + sürükleyerek kaydırırsınız. Harita her darbeden iki saniye sonra
kaydedilir.

**Görünümler:** *Arazi* (eş yükselti eğrili gölgeli kabartma), *Bölgeler*, *Yükseklik* ve *Eğim*. Eğim
oyuncunun nerede yürüyebildiğini gösterir: 42°'den dik her yer uçurum sayılır.

## Su {#water}

- **Deniz seviyesi** (Harita sekmesi): altında kalan her yer denizdir.
- **Nehir** (W) iki yolla çizilir:
  - **Akıt**: nehrin doğacağı yüksek bir yere tıklayın. Su kendiliğinden yokuş aşağı akar, yolundaki derin
    çukurlar dolup göl olur; nehir denize, bir göle, başka bir nehre ya da harita kenarına varınca biter.
  - **Kendim çizeyim**: kaynaktan ağza doğru tıklayın (bitirmek için Enter ya da çift tık) ya da basılı
    tutup sürükleyerek tek hamlede çizin.

  Nehir noktalarınızdan geçen yumuşak bir eğri olarak, doğal kıvrımlarla çizilir (**Kıvrım**, Seçili
  sekmesinde; kaynak ve ağız yerinde kalır). Kaynakta dar ve sığ başlar, ağza doğru genişler: verdiğiniz
  genişlik ve derinlik ağızdaki değerdir. Yatağı araziye kazılır. 1,5 m'den derin su yürüyerek geçilemez.
  **Akış yönünü çevir** kaynakla ağzın yerini değiştirir.
- **Göl** (L): bir çukura tıklayın. Göl, su yüzeyinin altında kalan ve o noktaya bağlı her yeri doldurur.

**Yollar** (R) da aynı şekilde, tıklayarak ya da sürükleyerek çizilir ve yumuşak eğriye dönüşür.

## Bölgeler ve biyomlar {#regions-and-biomes}

[Evren](world.md) sayfasındaki bölgeleri haritaya ekleyip boyayın. Unreal'da zemin katmanları (çimen, orman
zemini, kum, kar, kaya, çamur, çakıl, kül) bunlardan kendiliğinden dağıtılır: her biyomun ana katmanı vardır,
dik yamaçlar kaya, kıyılar kum, nehir yatakları çamur, yollar çakıl olur.

## Hikâye aşamaları ve kırılma noktaları {#story-stages-and-breaking-points}

**Hikâye** sekmesi hikâyenizin aşamalarını sırayla listeler, örneğin *Uyanış*, *Kırılma sonrası*, *Kuzey*.
İlk aşama baştan açıktır.

**Kırılma noktası** hikâyeyi ilerleten andır: haritaya bir tane koyun (O, sonra *Kırılma noktası*) ve
**ulaşılınca açtığı aşamayı** seçin. İlkinden sonraki her aşamaya bir tane gerekir.

**Alanlar** (Z) çokgen olarak çizilir ve şunları taşır:

- **tür**: serbest, hikâyeyle açılan, seviye alanı, güvenli, tehlikeli ya da geçilmez;
- **seviye aralığı** (en düşük ve en yüksek oyuncu seviyesi);
- **açıldığı aşama** ve o zamana kadar **duvarlı** mı (görünmez duvar) yoksa yalnız uyarı mı verdiği.

**Noktalar** (O) başlangıcı, hikâye anlarını, NPC'leri, görevleri, yerleşimleri, kampları, zindanları,
boss'ları, simge yapıları, manzaraları, hızlı seyahati, kaynakları ve gizli yerleri işaretler. Noktanın
aşaması, aşama içindeki sırası, seviyesi ve [Oyun Verisi](game.md#game-data) kullanıyorsanız görevi olur.
Bir nokta [Hikâye Odası](story.md)'ndaki bir bölümün geçtiği yer olabilir; NPC noktası
karakterlerinizden birini temsil eder.

### Oyuncu nereye gidebilir? {#where-can-the-player-go}

Haritanın altındaki çubuktan bir aşama seçip **Erişim**'i açın. Harita, oyuncunun o aşamada başlangıçtan
ulaşamadığı yerleri (uçurum, derin su, duvarlı ya da geçilmez alan yüzünden) karartır. Henüz açılmamış ama
duvarsız alanlar sarıdır. Bir oyuncu seviyesi yazarsanız seviyesinin yetmediği yerler turuncu olur. Sonraki
aşamaların noktaları soluk görünür.

## Hikâyeyi haritaya yerleştirin {#lay-the-story-on-the-map}

**Hikâye** sekmesinin alt yarısı başka yerde yazdığınız hikâyeyi getirir: [Oyun Tasarımı](game.md#game-design)'ndaki
perdeler ve karakterler, [Hikâye Odası](story.md)'ndaki bölümler, [Oyun Verisi](game.md#game-data)'ndeki
görevler, görev verenler ve diyalog konuşmacıları. Hangi bölüm, karakter ve görevin haritada olduğunu,
hangisinin olmadığını listeler. **Koy** eksik olanı yerleştirir: geçtiği yere tıklayın.
Projenizde birden çok harita varsa başka bir haritaya yerleştirilmiş olan, o haritanın adını gösterir ve
eksik sayılmaz.

Hepsini birden yerleştirmek için:

- **Yapay zekâ ile yerleştir** yapay zekâya haritanın özetini (su, uçurum ve bölgelerden kaba bir ızgara,
  alanlar ve mevcut noktalar) ve hikâyenizi gönderir. Aşamaları (perde başına bir), her bölüm için bir hikâye
  noktası, her perdenin sonunda bir kırılma noktası, her karakterin ilk karşılaşıldığı yerde bir NPC noktası
  ve her görev için bir görev noktası döner. Bir isteğiniz varsa kutuya yazın, örneğin *kuzey son perdeye
  kadar kapalı kalsın*.
- **Otomatik yerleştir** aynısını yapay zekâsız, hemen yapar: bölümler başlangıçtan dışa doğru sırayla,
  her perdenin son bölümünden sonra bir kırılma noktası, karakterler adlarının geçtiği ilk bölümün yanında,
  görevler verenin yanında ya da kendi bölgesinde.

Öneriyi önce haritada soluk olarak görürsünüz; **Uygula** ekler, **Vazgeç** atar. Noktalar yürünebilir
kuru zemine çekilir; haritada zaten olan hiçbir şey ikinci kez eklenmez. **Perdeleri aşama yap** yalnız
aşamaları perdelerinizin adıyla adlandırır.

Denetim, hikâyede daha sonra gelen bir bölüm haritada daha önceki bir aşamadaysa da uyarır.

### Hikâyeyi oynatın {#play-the-story}

**Hikâyeyi oynat** (haritanın altında) hikâye yolunu başlangıçtan yürür: kamera yol boyunca ilerleyen bir
işaretçiyi izler, her durakta bir kart bölümü, özetini, orada duran NPC'leri ve görevi gösterir. Kırılma
noktasında kart kırmızıya döner, aşama değişir ve açtığı alanlar erişime girer. Boşluk duraklatır, →
sonraki durağa geçer, Esc bitirir.

## Denetim {#the-check}

**Denetim** sekmesi tüm haritaya bakar ve oyunda neyin ters gideceğini listeler; bir maddeye tıklayınca
oraya gidersiniz:

- başlangıç noktası yok, ya da bir nokta su altında veya uçurumda;
- oyuncunun kendi aşamasında ulaşamadığı hikâye noktası ve nedeni;
- hiçbir şey açmayan ya da kendi aşamasını veya öncekini açan kırılma noktası; hiçbir şeyin açmadığı aşama;
- hiç ulaşılamayan alan ya da komşu alanlar arasında seviye sıçraması;
- [Oyun Verisi](game.md#game-data)'ndeki düşmanlardan seviyesi alanın aralığına uymayanlar.

Ayrıca **hikâye yolunu** (başlangıçtan hikâye noktalarına sırayla, uçurumların ve duvarların etrafından)
çizer ve her aşamanın uzunluğunu ve koşu süresini verir.

## Unreal'a gönderin {#send-it-to-unreal}

Önce **nereye kurulacağını** seçin:

- **Kendi seviyesi** (varsayılan): AssetForge haritanın asset'lerinin yanında, ışığı ve gökyüzüyle `L_<Harita>`
  seviyesini oluşturur, haritayı oraya kurar ve kaydeder. Sonraki gönderimde o seviyeyi açıp günceller.
  Çalıştığınız seviyeye dokunulmaz. O seviyede kaydedilmemiş değişiklik varsa AssetForge durur ve önce
  kaydetmenizi ister, çünkü başka bir seviye açmak onları silerdi;
- **Açık seviye**: harita, editörde açık olan seviyenin içine kurulur. Sekme seviyenin adını gösterir ve kurmadan
  önce sorar. Başka bir seviye istiyorsanız önce onu editörde açın. Seviye kaydedilmez. Ctrl+Z haritayı geri
  almaz; **Seviyeden kaldır** haritayı çıkarır, seviyenin geri kalanı olduğu gibi kalır.

Kurulanlar:

- 16 bit yükseklik ve boya katmanlarıyla bir **Landscape**, sizin için hazırlanan katman malzemesi, doğru
  boyut ve yükseklik: en alçak nokta ve deniz seviyesi verdiğiniz yerdedir. World Partition seviyesinde
  akış parçalarına bölünür;
- su malzemeli **deniz** düzlemi, **göl** düzlemleri ve **nehir** yüzeyleri;
- oyunda görünmez, etiketli hacimler olarak **alanlar** (`AF.Zone.Kind`, `AF.Zone.MinLevel`,
  `AF.Zone.OpensAt`, `AF.Zone.Walled`). Duvarlı ve geçilmez alanlar oyuncuyu durdurur; diğerleri yalnız
  örtüşme bildirir, böylece oyun kodunuz uyarı gösterebilir ya da aşamaya gelince duvarı açabilir;
- türüne göre klasörlenmiş, etiketli Target Point olarak **noktalar** (`AF.POI.Kind`, `AF.POI.Stage`,
  `AF.POI.Unlocks`, `AF.POI.Order`, `AF.POI.Quest`, `AF.POI.Chapter` ve karakterin adıyla `AF.NPC`);
- spline olarak **yollar** ve **hikâye yolu**;
- oyun içi harita ekranınız için **dünya haritası dokusu** (`T_<Harita>_WorldMap`).

Haritalar seviyenin ortasına kurulur; bu yüzden AssetForge başka bir haritanın durduğu yere harita kurmaz.

Tekrar gönderince aynı Landscape güncellenir (çözünürlük değiştiyse yeniden kurulur), diğer aktörler
yenilenir.

**Yalnız dosyaları yaz** aynı dosyaları proje klasörünüzde `maps/<id>/ue/` altına koyar: yükseklik haritası,
katman başına bir ağırlık haritası, dünya haritası, su ve alan mesh'leri ve bir JSON planı.

### AssetForge Editor Helper {#the-assetforge-editor-helper}

Unreal 5.9 ve sonrasında Landscape'i Unreal kendisi kurar, eklenti gerekmez: Unreal sekmesi bunu söyler.

Unreal 5.8'de Unreal'ın Python'u Landscape oluşturamaz; bu yüzden AssetForge küçük bir editör eklentisi getirir.
Unreal sekmesi eklentinin yüklü olup olmadığını gösterir. **Eklentiyi projeye kur** onu projenin `Plugins`
klasörüne kopyalar; Unreal'ı bir kez yeniden başlatın. Eklenti yokken arazi, dünya haritası dokusuyla bir
Nanite mesh olarak konur.
