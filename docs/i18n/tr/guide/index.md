<!-- source: 33235331ac (guide/index.md) -->
# AssetForge belgeleri

AssetForge, kısa bir tariften Unreal Engine 5 için oyuna hazır asset'ler üreten ücretsiz ve açık kaynaklı bir
Windows uygulamasıdır: LOD'ları, çarpışması ve malzemesiyle 3D modeller, PBR dokular, ses efektleri ve müzik,
VFX, arayüz görselleri, animasyon sistemleri, arazi, oyun verisi ve oynanış Blueprint'leri. Oyunu yayına
çıkarmaya da yardım eder: lisans defteri, Steam yapay zekâ beyanı, mağaza görselleri, fragman ve paketlenmiş
oyun derlemesi.

Ne istediğinizi anlatırsınız; AssetForge istemleri Proje Kitabı'nıza göre yazar, bağladığınız hizmetleri
çağırır (Claude ya da başka bir dil modeli, Meshy, ElevenLabs, ComfyUI, NVIDIA Kimodo), sonuçları denetler,
Blender'da temizler ve açık Unreal Editor'e aktarır.

## Yolunuzu bulmak {#finding-your-way}

Soldaki menü gruplara ayrılmıştır:

| Grup | Sayfalar |
|---|---|
| (en üst) | **Atölye**: işlerin çoğunun başladığı brief sohbeti |
| Üretim | **Üretim kuyruğu** (çalışan ve biten işler), **Hatlar** (her asset türünün nasıl üretildiği), **Kütüphane** (projedeki tüm asset'ler) |
| Stüdyolar | **Animasyon**, **Ses Stüdyosu** (miks, Ritim Makinesi, Efekt Lab, Ortam Sesi), **Doku Lab**, **Piksel** |
| Tasarım ve Hikâye | **Oyun Tasarımı**, **Hikâye Odası**, **Evren**, **Proje Kitabı** |
| Oyun ve Yayın | **Oyun Verisi**, **Yayın** |

Bir grubu kapatıp açmak için başlığına tıklayın. Kapalı grup kaç sayfa içerdiğini gösterir; açık olan sayfa
ya da çalışan bir iş o gruptaysa yanında bir nokta belirir. Alttaki düğme (ya da **Ctrl+B**) menüyü yalnız
simgelere daraltır; adını görmek için simgenin üzerine gelin. Ayarlar ve açık proje en alttadır. Menü bu
seçimleri hatırlar.

### Komut paleti {#command-palette}

**Ctrl+K**'ye basın ya da üst çubuğun ortasındaki arama kutusuna tıklayın ve gitmek istediğiniz yeri yazın:
bir sayfa ("kütüphane"), sayfa içindeki bir sekme ("ortam sesi", "ritim makinesi", "mağaza görselleri"), bir
Ayarlar bölümü ("api", "mcp") ya da bir asset'in adı (Kütüphane o asset'e süzülmüş açılır). Birkaç eylemi de
çalıştırır: yeni brief başlatmak, Yapımcı'yı açıp kapatmak, menüyü daraltmak, açık sayfanın yardımını ve proje
klasörünü açmak. Aksanlar ve Türkçe harfler fark etmez, kelimeler herhangi bir sırayla yazılabilir, kısaltmalar
da çalışır: "sst" Ses Stüdyosu'nu bulur. Ok tuşları ve Enter ile seçin; en son kullandığınız komutlar en üstte
listelenir.

Proje Kitabı ve Oyun Tasarımı gibi uzun formlar kartlara bölünmüştür. Bir kartı kapatıp açmak için başlığına
tıklayın: kapalı kart tek satırlık bir önizleme gösterir, başlığın yanındaki halka da alanlarının kaçının dolu
olduğunu gösterir. Her kart açık mı kapalı mı bıraktığınızı hatırlar.

## Buradan başlayın {#start-here}

1. [Kurulum ve ayarlar](install.md): gereksinimler, API anahtarları, Blender, Unreal, güncellemeler.
2. [İlk asset'inizi üretin](workshop.md): Atölye'deki brief sohbeti, Kütüphane ve üretim kuyruğu.
3. [Oyununuzun tasarım dili](game-style.md): oyununuzun tasarımlarını yükleyin (ya da sıfırdan başlayın), yeni her
   şey onun tarzında üretilsin; konuşarak ya da otomatik üretim.
4. [Klavye kısayolları](shortcuts.md): komut paleti, menü ve her stüdyonun tuşları.
5. [Hatlar ve kalite denetimleri](pipelines.md): üretimin nasıl işlediği ve nasıl değiştirileceği.

## Oyun yapın {#build-a-game}

- [Animasyon](animation.md): metinden hareket klipleri ve eksiksiz animasyon sistemleri (Blend Space, Motion Matching).
- [Ses Stüdyosu](sound.md): çok kanallı miks, Ritim Makinesi, Efekt Lab ve Ortam Sesi; Unreal için WAV olarak yazılır.
- [Doku Lab](texture-lab.md): ayarlardan üretilen dikişsiz PBR dokular, 3D önizlemeyle.
- [VFX Lab](vfx-lab.md): flipbook atlası olarak çizilen parçacık efektleri; Unreal'a Niagara sistemi olarak gönderilir.
- [Müzik Odası](music-room.md): uygulamada bestelenen giriş, menü, keşif, savaş ve boss müzikleri; Unreal için uyarlanabilir katmanlar.
- [Arayüz Stüdyosu](ui-studio.md): oyun arayüzü teması (renkler, düğmeler, hareket) ve uyumlu UI ses seti; canlı menüde denenir, Unreal'a doku, ses ve stil olarak gider.
- [Piksel Atölyesi](pixel-studio.md): piksel sanatı sprite ve animasyonlar, paletler, sprite sheet ve GIF.
- [Blender ve diğer araçlar](external-tools.md): bir modeli Blender'da düzenleyin, kaydedince geri gelsin; dosyaları Krita, GIMP, Aseprite, Audacity ya da Inkscape'te açın.
- [Evren](world.md): fraksiyonlar ve bölgeler, arazi, kaya ve bitki saçma, gökyüzü ve ışık.
- [Harita Masası](map-designer.md): oyun haritası: arazi, su, biyomlar, seviye ve hikâyeyle açılan alanlar, kırılma noktaları; Unreal'a Landscape olarak gider.
- [Oyun tasarımı ve oyun verisi](game.md): GDD, tür başlangıç şablonları, eşyalar, düşmanlar, görevler, diyaloglar, oynanış Blueprint'leri ve UMG ekranları.
- [Hikâye Odası](story.md): yapay zekâyla yazılan bölümler, mantar pano ve hikâye döngüleri.
- [Yayın](release.md): lisans defteri, ticari mod, Steam yapay zekâ beyanı, satış paketleri, mağaza görselleri, fragman ve oyun derlemesi.

## Araçları bağlayın {#connect-tools}

- [Unreal Engine](unreal.md): neleri açmanız gerektiği ve AssetForge'un projenizde neler oluşturduğu.
- [ComfyUI ve diğer arka uçlar](comfyui.md): yerel modeller, birden çok sunucu, iş akışı kütüphanesi, özel arka uçlar.
- [Yapay zekâ ajanları ve MCP](agents.md): Yapımcı asistanı, MCP üzerinden Claude Code / Desktop, dil modeli sağlayıcıları.
- [Ekip olarak çalışmak](team.md): uygulamayı tarayıcıda açın, editör ya da izleyici davet edin.
- [Hesaplar ve gizlilik](accounts.md): ücretsiz hesap, nelerin saklandığı ve hesabın nasıl silineceği.

## Başvuru {#reference}

- [Düğüm başvurusu](../reference/nodes.md): her hat düğümü, girdileri, çıktıları ve ayarları.
- [MCP araçları](../reference/mcp.md): AssetForge'un MCP istemcilerine sunduğu araçlar.
- [Proje dosya biçimi ve API kararlılığı](../FORMAT.md)
- [Sorun giderme](troubleshooting.md)
- [Sürüm notları](../../CHANGELOG.md): her sürümde neyin değiştiği.
- [AssetForge sürümü çıkarmak](../RELEASING.md) (geliştiriciler için)

## Bu belgeler hakkında {#about-these-docs}

AssetForge'daki **Yardım** düğmesi, kurulu sürümünüzün sayfasını arayüz dilinizde açar. Her sayfanın üstündeki
liste başka bir sürümün belgesine geçer: eski bir sürümün sayfaları bunu belirtir, güncel belgeye ve her
sürümde neyin değiştiğini listeleyen [sürüm notlarına](../../CHANGELOG.md) bağlantı verir.

Belgeler English, Türkçe, Español ve 简体中文 dillerindedir. Henüz çevrilmemiş bir sayfa İngilizce gösterilir ve
menüde **EN** ile işaretlenir. Uygulamanın arayüzü İngilizce ve Türkçedir (Ayarlar → Genel ve proje → Arayüz
dili).
