<!-- source: f591efb08a (guide/game.md) -->
# Oyun tasarımı ve oyun verisi

## Oyun Tasarımı {#game-design}

**Oyun Tasarımı** sayfası tasarım belgenizi beş sekmede tutar:

- **Özet:** çekirdek fikir (tek cümlede oyun), oyuncu fantezisi, hedef kitle / platform, tasarım sütunları ve
  mekanikler.
- **Döngüler:** akış şemaları olarak çizilmiş oynanış ve hikâye döngüleri (eylem → zorluk → ödül → ilerleme).
- **Hikâye:** öncül, temalar, perdeler ve olay örgüsü, gelişim çizgileriyle karakterler.
- **Arayüz:** öğeleriyle (metin, düğme, çubuk, görsel, ikon, liste, giriş) ekranlar (HUD, tam ekran menüler,
  açılır pencereler), `Player.Health` gibi veri bağlamaları ve ekranlar arası geçişler.
- **Unreal:** arayüzü Unreal'da kurar ve Unreal'ın yapay zekâ ajanına oyununuzu öğretir (aşağıda).

**Yapay zekâ ile oluştur** / **Yapay zekâ ile geliştir**, Proje Kitabı'ndan ve asset listesinden bir bölümü API ya
da Claude Code / Codex aboneliğiniz üzerinden yazar ya da iyileştirir. **GDD'yi dışa aktar ve aç** bir Markdown
tasarım belgesi yazar.

### Tür başlangıç şablonları {#genre-starter-templates}

**Tür başlangıç şablonu** (Özet) bir projeyi üçüncü şahıs aksiyon, FPS, yukarıdan bakış, hayatta kalma ya da
yarış olarak başlatır: sütunlar, mekanikler, bir çekirdek döngü, türe göre biçimlenmiş beş arayüz ekranı, önerilen
hatlarıyla 10-13 başlangıç asset'i ve örnek eşyalar ve düşmanlar. Yalnızca boş alanlar doldurulur; iki kez
uygulamak bir şey eklemez.

### Unreal'da arayüz (UMG) {#ui-in-unreal-umg}

**Unreal** sekmesinde **Arayüzü Unreal'da kur (UMG)**, Unreal'ın UMG araçlarıyla (5.8'de UMG Toolset eklentisi, 5.9'da
motorun içinde) her ekranı
`<içerik kökü>/UI` altında bir Widget Blueprint'e (`WBP_AF_<Ekran>`) çevirir. Düğmeler bağlanır (devam, yeniden
başla, çık, geri, bağlı bir ekranı aç), menüler oyunu duraklatır ve imleci gösterir, her widget da Blueprint'lerden
yönetebileceğiniz bir değişkendir. Ayrıca `BP_AF_HUD` (HUD'u ve ana menüyü açar, Esc / P ile duraklatır) ve
`BP_AF_GameMode` (varsayılan GameMode'unuzdan türer ve o HUD'u kullanır; World Settings → GameMode Override'da
seçin) oluşturulur. Var olan widget'lara dokunulmaz; **Yeniden kur** onları yeniden oluşturur.

**Unreal'daki yapay zekâya öğret**, tasarımı ve adlandırma kurallarını Unreal'ın ajanına beceri olarak gönderir.

## Oyun Verisi {#game-data}

**Oyun Verisi** sayfasında dört tablo vardır: eşyalar, düşmanlar, görevler ve dallanan diyalog.

- **Asset'lerden doldur**, silah ve eşya modellerinden eşyalar, yaratıklardan ve düşman karakterlerden düşmanlar
  (istatistikler bölgeye göre ölçeklenir) ve her bölge için bir konuşmayla bir av görevi oluşturur. Yeniden
  çalıştırmak yalnızca eksikleri ekler.
- **Yapay zekâ ile yaz / dengele**, seçili tabloları Kitap'tan, tasarımdan, hikâyeden, evrenden ve asset'lerden
  yazar ve yeniden dengeler. Var olan satırlar korunur; aynı kimlikli bir satır güncellenir.
- Uyarılar kırık bağlantıları gösterir (bilinmeyen düşen eşyalar, görev hedefleri, ödüller, diyalog satırları,
  asset'ler).
- **Unreal'a aktar** her tablo için bir veri sınıfı, her satır için bir Data Asset ve diyalog için
  yerelleştirilebilir bir StringTable (`ST_AF_Dialogue`) oluşturur. Model, ikon ve ses alanları AssetForge'un zaten
  aktardığı asset'lere bağlanır. CSV / JSON kopyaları `<proje>/gamedata/` klasörüne gider.

### Diyalog haritası {#dialogue-map}

**Diyalog** sekmesi **Harita** olarak açılır (satırlar için **Liste**'ye geçin). Her satır, konuşmacısına göre
renklenmiş bir karttır: metni, görevi, olayı ve seçenekleriyle; oklar her seçeneğin ve her düz "sonra"nın nereye
gittiğini gösterir. **Başlangıç** işaretli kartlar bir konuşmayı başlatır (bir görevin ilk satırı ya da hiçbir satırın
göstermediği satır); **Ulaşılamaz** kartlara yalnızca birbirlerinden ulaşılır.

- Bir kartın ya da seçeneğin sağındaki noktadan başka bir karta sürükleyin: bağlanır. Boş bir yere bırakın: onu
  izleyen, aynı konuşmacı ve görevle yeni bir satır açılır.
- Bir kartı seçince yan panelde düzenlenir: kimlik (oklar ve görevler yeni kimliği izler), konuşmacı, metin,
  seçenekler ve her birinin gittiği yer, görev ve olay. **+ Seçenek** düz bir "sonra"yı ilk seçeneğe çevirir.
- Bir oku ya da kartı seçip Delete ile silin; silinen satıra giden oklar boşalır.
- **Otomatik düzen** her konuşmayı soldan sağa, birbirinin altına dizer. Taşıdığınız kartlar bıraktığınız yerde
  kalır.
- **Dene** (kart seçiliyken **Buradan dene**) konuşmayı oyuncunun göreceği gibi oynatır: satırlar konuşma balonu,
  seçimleriniz cevap olarak görünür; olaylar tetiklendikleri anda gösterilir.

## Oynanış şablonları (Unreal) {#gameplay-templates-unreal}

**Unreal'da kur**, açık editörde oynanış Blueprint'leri oluşturur ve derler:

| Blueprint | Davranış |
|---|---|
| `BP_AF_Pickup` | Döner; dokunulunca bir ses çalar, bir mesaj gösterir ve kaybolur |
| `BP_AF_Door` | Oyuncu yaklaşınca açılır, uzaklaşınca kapanır |
| `BP_AF_Breakable` | Hasar alır ve bir sesle kırılır |
| `BP_AF_DamageZone` | İçindeki her şeye hasar verir |
| `BP_AF_EnemyBase` | Devriye gezer, oyuncuyu görür (görüş konisi + görüş hattı) ve duyar, kovalar, saldırır, en son gördüğü yeri arar, evine döner, darbelere tepki verir ve bir montajla ölür. Can, hasar, hız ve davranışı `EnemyData` asset'inden okur. NavMesh gerekir |

`ItemData` / `EnemyData` alanlarının türü oyun verisi sınıflarıdır. Var olan Blueprint'ler değiştirilmez; **Yeniden
kur** onların yerini alır.

## Deneme haritası (Unreal) {#test-level-unreal}

**Haritayı kur** (oynanış şablonlarının altında) oynanabilir bir dikey kesit oluşturur:
`<içerik kökü>/Maps/L_AF_Slice`:

- Duvarlarla çevrili 40 × 24 m gri kutu bir zemin ve kapısı `BP_AF_Door` ile kapalı bir orta duvar.
- Güneş, gökyüzü atmosferi, gökyüzü ışığı ve sis, bir oyuncu başlangıç noktası ve düşmanın devriye gezmesi için
  bir navigasyon ağı. AssetForge navigasyonu yeniden kurar ve kaydetmeden önce bekler.
- Oynanış şablonlarından üç toplanabilir, iki kırılabilir, bir hasar alanı ve bir düşman. İçerik köküne aktardığınız
  statik modeller duvarlar boyunca dizilir. Sandık ya da varil gibi adlandırılmış bir model kırılabilirin görünümü,
  madeni para, mücevher ya da iksir gibi adlandırılmış bir model de toplanabilirin görünümü olur.
- Arayüz kurulduysa World Settings → GameMode `BP_AF_GameMode` olur; böylece Play ana menüyü, HUD'u ve Esc / P ile
  duraklatmayı açar.

Yerleştirdiği her aktör `AF_Slice` etiketi taşır. Yeniden kurmak yalnızca bu aktörlerin yerini alır ve sizin
eklediklerinizi korur. Açık haritada kaydedilmemiş değişiklikler varsa hiçbir şey olmaz; böylece çalışmanız asla
kaybolmaz. Project Settings → Maps & Modes'u ayarlamak için **Oyunun ve editörün açılış haritası yap**'ı işaretleyin
(`Config/DefaultEngine.ini` dosyasını yazar); paketlenmiş bir derleme o zaman bu haritayla açılır.

AssetForge bu zincirin tamamını geçici, boş bir projede dener: aktarma, oyun verisi, şablonlar, UMG, deneme
haritası, editörde oynama (menü düğmesi, toplanabilir, kapı, kırma, hasar, devriye) ve paketlenmiş bir Win64
derlemesi.
