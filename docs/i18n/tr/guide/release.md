<!-- source: b198a5b1bf (guide/release.md) -->
# Yayın

**Yayın** sayfası asset'lerinizi ve oyununuzu mağazalara hazırlar.

## Lisans defteri ve ticari mod {#license-ledger-and-commercial-mode}

Her hat adımı hizmetini, modelini, ComfyUI iş akışını ve tohumunu kaydeder. **Defter** üretilen her asset'i hizmet
/ model, lisansı ve **ticari olarak kullanılabilir** olup olmadığıyla (evet, koşullu, hayır, bilinmiyor) listeler;
bölge sınırları ya da atıf gibi notlarla birlikte. Meshy ve ElevenLabs ücretli bir planınız olup olmamasına
bağlıdır; varsa **Meshy ücretli plan** / **ElevenLabs ücretli plan**'ı işaretleyin. **Dikkat gerekenler** bakılması
gereken asset'lere süzer.

**Ticari mod açık**, lisansı ticari kullanımı yasaklayan bir hizmet ya da model kullanacak hatları durdurur.
Satmadan önce her modelin güncel lisansını her zaman kendiniz denetleyin.

**Defteri dışa aktar** `release/ledger.md`, `ledger.csv`, `ledger.json` ve `steam_ai_disclosure.txt` dosyalarını
yazar.

## Steam yapay zekâ içerik beyanı {#steam-ai-content-disclosure}

**Steam AI içerik beyanı (taslak)**, içerik türüne göre gruplanmış İngilizce bir metindir; Steam yayın formu için
uyarlamaya hazırdır. Fab da yapay zekâyla yapılan ürünlerin etiketlenmesini ister; defter ve paketin
`AI_DISCLOSURE.md` dosyası bunu karşılar.

Üretilmiş bir asset'in işinde onu yapan araçların kaydı yoksa (hattı silinmiş eski ya da elle düzenlenmiş bir iş)
ya da bir asset **Üretildi** olarak işaretli olduğu hâlde hiç işi yoksa (elle işaretlenmiş ya da işi kuyruktan
silinmiş), defter onu "yapay zekâsız" değil **Bilinmiyor** olarak işaretler ve taslağın başına, göndermeden önce
bu asset'leri kontrol etmenizi isteyen bir satır eklenir.

## Satış paketi (Fab / mağaza) {#sales-pack-fab--store}

Üretilmiş asset'leri seçin ve **Paketi oluştur**'a basın. `release/packs/<Ad>/` altında şunlar oluşur:

- `Source/`: motordan bağımsız dosyalar (FBX / GLB, dokular ve PBR haritaları, ses, animasyon FBX).
- `Unreal/`: açık editörden kopyalanan, yalnızca bu asset'leri ve bağımlılıklarını içeren temiz bir Unreal projesi
  (salt okunur; uyarılar eksik ya da kaydedilmemiş her şeyi listeler).
- `Previews/`: Blender render'ları ve isteğe bağlı dönen tabla videoları (4 sn MP4).
- Alıcı belgeleri (`README.md`, `AI_DISCLOSURE.md`, `CONTENTS.csv`), ayrı alıcı ZIP'leri ve bir satıcı denetim
  listesi.

Lisansı ticari kullanımı yasaklayan asset'ler kendiliğinden dışarıda bırakılır.

## Mağaza görselleri (Steam / itch.io) {#store-art-steam--itchio}

Bir anahtar görsel seçin (ya da anahtar görsel hattıyla **+ Anahtar görsel üret**), oyun adını, isteğe bağlı bir
alt başlığı ya da saydam bir logoyu, yazı tipini ve vurgu rengini ayarlayın, ardından **Görselleri üret**'e
basın. Tam boyutlarında 12 Steam görselini (başlık, küçük, ana, dikey, sayfa arka planı, kütüphane kapsülü /
başlığı / kahraman görseli / logosu, etkinlik kapağı / başlığı, topluluk ikonu) ve itch.io kapağını ve afişini
alırsınız. Konu kendiliğinden bulunur; ya da yerleştirmek için önizlemeye tıklayın.

Mobil bir oyun için **Google Play** ve **App Store**'u işaretleyin (Proje Kitabı'ndaki hedef platform Mobil ise
bunlar baştan işaretli gelir). Google Play; 512 uygulama simgesini, 1024×500 tanıtım görselini ve
`android/res/mipmap-*` içinde Android başlatıcı simgelerini (48'den 192 piksele) verir. App Store; Xcode'un
`AppIcon.appiconset` klasörünü, saydamlığı olmayan tek bir 1024 simge ve `Contents.json` dosyasıyla verir.
Simgelerde metin yoktur. `release/store/` içindeki `STORE_ASSETS.md` her dosyanın nereye gideceğini söyler
(Play Console, Android Studio, Xcode, Godot, Unreal).

**Ekran görüntüleri (Unreal)**, açık haritadaki her kameradan (ya da o anki görünümden) oyun görünümünde yüksek
çözünürlüklü bir görüntü alır, ardından editör kamerasını eski haline getirir.

## Fragman (Unreal Sequencer) {#trailer-unreal-sequencer}

**Sekansı kur** açık haritadan bir Level Sequence oluşturur: her kamera için yavaş yaklaşan bir çekim, harita
hiç kamera içermiyorsa planlanmış dört çekim; geçişler ve müzikle (aktarılmış en uzun müzik parçası, seçtiğiniz
bir parça ya da sessiz). Kameralar sekansın içinde yaşar; böylece haritanız değişmez. **Kur ve MP4 render et**
Movie Render Queue ile `release/store/trailer/LS_AF_Trailer.mp4` dosyasına render eder (4K'ya kadar, 24 / 30 / 60
fps); canlı ilerleme ve iptal ile.

## Oyun derlemesi (Win64) {#game-build-win64}

**Derle**, Unreal projesini editörün *Package Project* komutu gibi paketler (RunUAT BuildCookRun); yalnız
Blueprint'li ve C++ projeleri için. Sürümü, yapılandırmayı (yayın için **Shipping (mağaza)**) ve isteğe bağlı
olarak Steam uygulama / depo kimliklerini ve dalı ya da bir itch.io hedefini ayarlayın. Çıktı
`release/builds/<Oyun>_<sürüm>_<yapılandırma>/` klasörüne gider: bir ZIP, bir SteamPipe derleme betiği, bir itch.io
butler betiği ve yükleme denetim listesiyle `BUILD_INFO.md`. Önce Unreal'da çalışmanızı kaydedin: derleme diskte
olanı kullanır ve AssetForge kaydedilmemiş paketler için uyarır.

**Açılış denemesi.** Derlemeden sonra AssetForge paketlenmiş oyunu penceresiz ve sessiz olarak birkaç saniye
başlatır ve günlüğünü okur: derleme ancak oyun bir harita yüklediğinde (Development) ya da açık kaldığında
(Shipping günlük yazmaz) hazır olarak bildirilir. Sonuç haritayı ve GameMode'u gösterir; günlük derlemenin
yanındaki `launch-test.log` dosyasıdır.

**Paketlenmiş oyunu çökerten eklentiler.** Bazı editör eklentileri, oyun derlemesine hiç girmeyen eklentilere
bağlıdır. UE 5.8'de bu, deneysel Toolset eklentileriyle (EditorToolset, UMGToolSet → ToolsetRegistry) ve motora
kurulu bazı Fab eklentileriyle (örneğin Cargo → USDImporter) olur. Oyun o zaman açılışta *Unable to load plugin*
hatasıyla kapanır. AssetForge derlemenin eklenti listesini oyunun açılışta yaptığı gibi denetler: UBT proje için bir
hedef derlediğinde pişirmeden önce (hedef makbuzu), aksi halde sahnelemenin hemen ardından (oyunun okuduğu eklenti
manifestosu). Bir zincir kırıksa derleme orada durur ve tüm kırık zincirleri bir kerede listeler. **.uproject'i
düzelt** bu eklentileri editörle sınırlar (`"TargetAllowList": ["Editor"]`): editörde açık kalırlar, oyun onları
yüklemez ve önce `.uproject` dosyasının bir yedeği alınır. Ardından yeniden derleyin.
