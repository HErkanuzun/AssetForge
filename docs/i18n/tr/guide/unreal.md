<!-- source: 55f1203a97 (guide/unreal.md) -->
# Unreal Engine

AssetForge **açık Unreal Editor**'ü Python ile yönetir. Projenize hiçbir eklenti kurulmaz ve `.uproject`
dosyanız değişmez; AssetForge yalnızca kendi içerik klasörünün altında asset oluşturur. Proje yapılandırması
yalnızca siz istediğinizde yazılır (Oyun Verisi → Deneme haritası → başlangıç haritası).

## Bağlanma {#connect}

1. **Edit → Plugins → Python Editor Script Plugin**: etkinleştirin ve editörü yeniden başlatın.
2. **Project Settings → Plugins → Python → Enable Remote Execution**: işaretleyin.
3. Projenizi açın, ardından **Ayarlar → Unreal Engine** altında **Unreal'ı bul**'a basın. Atölye'deki Kurulum
   paneli onu bağlı olarak gösterir.

Birden çok editör açıksa **Ayarlar → Unreal Engine → Hedef proje**'yi **Unreal'ı bul**'un gösterdiği proje
adına (örneğin `KirilmaProto`) ayarlayın. Komutlar o zaman yalnızca o editöre gider ve AssetForge, MCP üzerinden
de dahil, onları başka bir yerde çalıştırmayı reddeder.

Remote Execution'a ulaşılamazsa AssetForge bunun yerine Unreal 5.8 ve 5.9'da Unreal'ın MCP sunucusunu kullanır
(adresi Ayarlar → Unreal Engine altında). İkisi de çalışmazsa mesaj gerçek nedeni söyler. Unreal'ın araç setleri üzerine kurulu özellikler (UMG widget'ları, oynanış
Blueprint'leri) bu araç setlerinin projenizde etkin olmasını gerektirir (Edit → Plugins): Unreal 5.8'de Editor
Toolset ve UMG Toolset, Unreal 5.9'da Editor Toolset ve Blueprint Toolsets.

## Neler oluşturulur {#what-gets-created}

Her şey Proje Kitabı'ndaki **UE içerik kökü**'nün altına gider (örneğin `/Game/AssetForge`):

- LOD'ları, çarpışması (kategoriye göre basit, dışbükey ya da karmaşık), isteğe bağlı Nanite'ı, gerçek ölçekte
  zemindeki pivotu ve bir AssetForge ana malzemesinin (`M_AF_Standard`, `M_AF_Masked`, rüzgârlı `M_AF_Foliage`,
  efektler için `M_AF_FX`) ya da Proje Kitabı'ndaki kendi ana malzemenizin bir malzeme örneğiyle **statik
  modeller**.
- Manny kemik adları, LOD'lar, IK Rig ve yeniden hedeflemeyle **iskeletli modeller**.
- PBR haritalarıyla (normal, ORM) **dokular**.
- Ses sınıfları, zayıflama ve eşzamanlılık ayarlarıyla **sesler**; dinamik motor sesi ve uyarlanabilir müzik için
  MetaSound'lar; altyazılar.
- **Animasyonlar** ve animasyon sistemleri (Blend Space, Aim Offset, Montage, Pose Search).
- Niagara sistemleriyle **VFX** flipbook'ları, **arayüz** dokuları ve Paper2D sprite'ları.
- **Evren**: arazi modelleri, saçılmış örnekler ve açık haritadaki ortam ayarları.
- **Oyun verisi**: Data Asset'ler, bir diyalog StringTable'ı, oynanış Blueprint'leri ve UMG widget'ları.
- **Deneme haritası**: oynanış şablonları, bir NavMesh ve AssetForge GameMode'u ile oynanabilir gri kutu bir
  harita ([Deneme haritası](game.md#test-level-unreal)).

## Klasörler {#folders}

Yeni projeler **düzenli** klasör düzenini kullanır (Proje Kitabı → Teknik → Unreal klasör düzeni). Her asset,
türüne ve kategorisine göre gruplanmış kendi klasörünü alır ve ona ait her şey bu klasörün içinde durur:

```
/Game/AssetForge/
  Vehicles/Arac/V01_PasliKamyonet/     SM_, MI_, Blueprint, fizik
    Textures/                          T_ haritaları
    Audio/                             kitteki motor, kapı ve çarpma sesleri
    VFX/                               kitteki toz efekti
  Characters/Npc/C02_Koylu/
  Props/Sandik/P01_AhsapKutu/
  Audio/SFX/…   Audio/Music/…   UI/…   Sprites/…
  _Forge/                              AssetForge'un ortak malzemeleri, ses sınıfları
```

- Kit üyeleri (bir ana asset'e bağlı sesler, efektler, animasyonlar) ana asset'in `Audio`, `VFX` ya da
  `Animations` alt klasörüne gider; böylece bir aracın, karakterin ya da silahın bütün dosyaları tek yerde durur.
- Klasör adları Unreal'a uygun hale getirilir: boşluk, virgül, `&` ve ASCII dışı harfler çıkarılır
  (`Sandık & Kutu, v2` → `SandikKutuV2`). Dışarıdan eklenen sesler asset'in adını alır
  (`hit.wav` → `S_P01_AhsapKutu_Hit`).
- İçe aktarılan her asset **AssetForge metaverisi** taşır (`AssetForge.Id`, `Name`, `Kind`, `Category`,
  `Parent`, `Project`). Unreal'da: asset'e sağ tıklayın → Asset Actions → Show Metadata.
- **Unreal'da bul**: Kütüphane'de tek bir asset seçin ve seçim çubuğundaki düğmeye basın. AssetForge açık
  editörde dosyalarını bulur ve Content Browser'da seçer.
- **Koleksiyonlar**: içe aktarılan her asset, Content Browser'ın Collections panelinde türüne göre bir
  koleksiyona da eklenir: **AssetForge → KumYolu → KumYolu_Props**, `KumYolu_Characters`, `KumYolu_Audio_SFX`…
  (proje adı boşluksuz). Bir projenin bütün sesleri ya da karakterleri, hangi klasörde olurlarsa olsunlar tek
  tıkla listelenir. Koleksiyonlar yereldir (Unreal projesinin bu bilgisayardaki `Saved/Collections` klasörü);
  `Content` klasörüne ve kaynak denetimine dosya eklemez. Daha önce aktarılanlar için **Koleksiyonları güncelle**
  düğmesine basın (Proje Kitabı → Teknik → Unreal koleksiyonları): onları Unreal'da bul gibi adlarından bulur,
  hiçbir şeyi taşımaz ya da silmez.
- **Unreal'da arama**: her Unreal projesi için bir kez **Aranabilir yap…** düğmesine basın (Proje Kitabı → Teknik →
  Unreal'da arama). AssetForge metaverisi aranabilir etiket olur; Content Browser'ın arama kutusuna
  `AssetForge.Id=P01`, `AssetForge.Kind=sfx` ya da `AssetForge.Parent=P01` (kitin üyeleri) yazılır. Düğme altı
  etiketi açık editörde Proje Ayarları → Asset Manager → Metadata Tags For Asset Registry'ye ekler,
  `Config/DefaultGame.ini`'ye yazar (dosyada başka bir şey değişmez; kaynak denetimi kullanıyorsanız değişiklik
  orada görünür) ve daha önce aktarılan asset'leri etiketleri okunsun diye yeniden kaydeder. Sonra aktarılanlar
  hemen etiketli gelir. Kütüphane'de tek bir asset seçiliyken **Arama satırı** düğmesi yapıştırılacak satırı
  kopyalar.
- **Unreal'ı denetle**: Kütüphane'deki **Unreal'ı denetle** düğmesi bu projenin asset'lerinin açık Unreal
  projesinde nerede olduğunu listeler, orada hiçbir şeyi değiştirmez:
  - **Yerinde**: beklenen klasöründe.
  - **Taşınmış**: bazı dosyaları onun dışında, örneğin Content Browser'da elle taşınmış. **Göster** onları
    Content Browser'da seçer; **Unreal'da düzenle…** yerlerine geri alır.
  - **Unreal'da yok**: üretilmiş ama bulunamadı. **Eksik asset'leri seç** onları Kütüphane'de seçer; yeniden
    üretip gönderebilirsiniz.
  - **Gönderilmedi**: henüz üretilmedi.
  - **Kalıntı**: artık bu projede olmayan asset'lerin dosyaları.

  **Aranabilir yap…** yapıldıysa bütün `/Game` klasörü etiketle taranır; taşınan dosyalar ve kalıntılar her yerde
  bulunur. Yapılmadıysa yalnız AssetForge kök klasörü dosya adından taranır, oradan dışarı taşınanlar Unreal'da
  yok görünür. Denetimden sonra Kütüphane kartlarında sonucu gösteren küçük bir **UE** rozeti olur.

Bu düzenden önce kaydedilmiş projeler **klasik** düzende kalır (`<kök>/<kategori>/`); böylece Unreal'daki
asset'ler yer değiştirmez. Proje Kitabı'nda düzeni değiştirmek var olan asset'leri taşımaz; yeni aktarılanlar
yeni düzene gider.

Klasik bir projenin asset'lerini taşımak için düzen seçicisinin yanındaki **Unreal'da düzenle…** düğmesine basın.
AssetForge önce hangi asset'in nereye taşınacağını gösterir ve siz onaylayana kadar hiçbir şeyi değiştirmez.
Unreal'ın kendi taşıma işlemini kullanır; bu yüzden asset'leri kullanan haritalar ve Blueprint'ler yeni yola
bağlanıp kaydedilir. Ardından yönlendiricileri düzeltir ve boşalan klasörleri siler. Yalnızca bir AssetForge
asset'inin adını taşıyan dosyalar taşınır; kendi asset'leriniz ve `_Forge` klasörü yerinde kalır. Önce Unreal'da
her şeyi kaydedin.

Betikler kendi Python ad alanında çalışır ve bu alan ardından temizlenir; böylece AssetForge asset'lerinizi
"kullanımda" tutmaz. Harita değişiklikleri (ortam, saçma) sizin yerinize kaydedilmez; böylece onları inceleyip
geri alabilirsiniz. Deneme haritası AssetForge'un kendi haritasıdır ve kaydedilir.

## Mobil oyunlar {#mobile-games}

**Proje Kitabı → Teknik → Hedef platform**'u **Mobil (Android / iOS)** yapın. AssetForge daha küçük bir varsayılan
üçgen bütçesi ve doku çözünürlüğü önerir (yalnızca değerleri düşürür; kategori kuralları olduğu gibi kalır).
Ardından Unreal'a aktarırken:

- Nanite kapanır ve yerine LOD'lar kurulur (düğümün ya da kategorinin LOD ayarı; yoksa %50, %25 ve %12), çünkü
  mobil işleyici Nanite çizmez. Bir kategori kuralı ya da düğüm Nanite istese de böyledir.
- Dokular Unreal'da 1024 pikselle sınırlanır (Maximum Texture Size). Kaynak dosyalar tam boyutunda kalır.
- Tasarım sayfasından kurulan UMG ekranları içeriklerini bir **SafeZone** içine koyar; böylece düğmeler ve
  çubuklar çentikten ve yuvarlak köşelerden uzak durur. Menü arka planları yine bütün ekranı kaplar.
- UMG yazıları, öğeleri ve boşlukları iki kat büyük kurulur ve her düğmenin dokunma alanı en az 120 birimdir
  (yaklaşık 44 pt / 48 dp; Apple ve Google'ın parmak için önerdiği boyut). Unreal ekranın kısa kenarını 1080 birim
  sayar: bu, bir monitörde yaklaşık 30 cm, yatay tutulan bir telefonda yaklaşık 6,5 cm'dir; PC'ye göre boyutlanan
  yazı telefonda bir milimetre kadar kalır.
- **Oyun Tasarımı → Arayüz**, seçilen ekranın PC, telefon ya da tablet çerçevesinde, çentik, yuvarlak köşeler ve
  güvenli alanla, Unreal'ın kuracağı yerleşimde bir **önizlemesini** gösterir. Önizlemenin altında o cihazda en
  küçük yazının ve düğmelerin kaç milimetre olacağı yazar; PC ölçeğindeki bir ekran telefonda çok küçük kalacaksa
  uyarır.
- Sesler amaçlarına göre (ses sınıflarından okunur) mobil ayarlar alır: müzik ve ortam sesleri çalınınca yüklenir
  (Loading Behavior Override: Load on Demand), bellekte durmaz ve daha sıkı sıkıştırılır; konuşma ve ortam sesleri
  orta örnekleme hızını kullanır (varsayılan platform ayarlarıyla yaklaşık 24 kHz); arayüz sesleri bellekte durur ve
  ADPCM'dir, böylece tıklamalar gecikmesiz çalar ve çözmesi ucuzdur. Efekt seslerinin örnekleme hızına dokunulmaz;
  cam ya da metal gibi tiz sesler düşük hızda bozulur. Müzik Odası, Arayüz Stüdyosu ve VFX Lab'dan gelenler de aynı
  ayarları alır ve [koleksiyonlara](#folders) eklenir.

Google Play ve App Store için mağaza görselleri, Android ve iOS uygulama simgeleriyle birlikte
[Yayın → Mağaza görselleri](release.md#store-art-steam--itchio) altındadır.

## İpuçları {#tips}

- Unreal arka plandayken yavaş render eder. Ekran görüntüleri ve fragman render'ları için AssetForge "Use Less
  CPU when in Background" ayarını bellekte kapatır ve ardından eski haline getirir.
- Paketleme diskte kayıtlı olanı kullanır; **Yayın → Oyun derlemesi**'nden önce her şeyi kaydedin.
