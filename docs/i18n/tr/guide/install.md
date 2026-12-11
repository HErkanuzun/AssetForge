<!-- source: 47110ace93 (guide/install.md) -->
# Kurulum ve ayarlar

## Gereksinimler {#requirements}

| Bileşen | Ne için | Notlar |
|---|---|---|
| Windows 10 / 11 x64 | uygulama | Diskte yaklaşık 400 MB |
| Bir dil modeli: bu bilgisayardaki Claude Code ya da Codex (anahtarsız), bir Anthropic API anahtarı ya da OpenAI uyumlu herhangi bir uç nokta | istemler, brief sohbeti, kalite denetimleri, Yapımcı | Ollama ya da LM Studio üzerinden yerel modeller de çalışır |
| Blender 4.x / 5.x | temizlik, LOD, çarpışma, PBR haritaları, ikonlar, arazi | `C:\Program Files\Blender Foundation` altında kendiliğinden bulunur. Blender 5.2 ile denendi |
| Unreal Engine 5.x | projenize aktarma ve kurma | Bkz. [Unreal Engine](unreal.md). UE 5.8 ve 5.9 ile denendi |
| Meshy API anahtarı (isteğe bağlı) | 3D modeller, yeniden dokulama, iskelet | Ya da 3D'yi ComfyUI ile yerelde üretin |
| ElevenLabs API anahtarı (isteğe bağlı) | ses efektleri, motor sesleri, konuşma | Ya da sesi ComfyUI ile yerelde üretin |
| ComfyUI (isteğe bağlı) | kendi ekran kartınızda görsel, doku, 3D, müzik, hareket | AssetForge sizin için kurup çalıştırabilir |
| NVIDIA ekran kartı ve yaklaşık 25 GB (isteğe bağlı) | Kimodo ile metinden hareket | Animasyon sayfasında tek tıkla kurulum |

Yalnız dil modeli ve Blender zorunludur. Atölye sayfasındaki **Kurulum** paneli neyin bağlı olduğunu gösterir.

## Kurulum {#install}

1. `AssetForge-Setup-x.y.z.exe` dosyasını [en son sürümden](https://github.com/HErkanuzun/AssetForge/releases/latest) indirin.
2. Çalıştırın. Sürümler kod imzalı olana kadar Windows SmartScreen "Windows bilgisayarınızı korudu" diyebilir:
   **Ek bilgi → Yine de çalıştır**'a tıklayın. Klasörü, tüm kullanıcılar mı yalnız siz mi olacağını ve masaüstü
   kısayolunu seçebilirsiniz.
3. Kurmak istemiyor musunuz? `AssetForge-x.y.z-Portable.exe` kurulmadan çalışır ve aynı ayarları kullanır.
4. AssetForge giriş ekranıyla açılırsa e-postanızla ücretsiz bir hesap oluşturun: bkz.
   [Hesaplar ve gizlilik](accounts.md).

AssetForge'u görev çubuğuna sabitlemek için açıkken simgesine sağ tıklayıp **Görev çubuğuna sabitle**'yi seçin.
Sabitlenen simgenin sağ tık menüsü doğrudan Atölye, Kütüphane, Animasyon Stüdyosu, Üretim Kuyruğu ya da
Ayarlar'a götürür.

## Hizmetleri bağlayın {#connect-services}

### En kolay yol: bu bilgisayardaki yapay zekâ (API anahtarı gerekmez) {#the-easiest-way-ai-on-this-computer-no-api-key}

Bilgisayarınızda [Claude Code](https://claude.com/claude-code) ya da [Codex](https://developers.openai.com/codex)
kuruluysa AssetForge onu Claude ya da ChatGPT aboneliğinizle dil modeli olarak kullanabilir. API anahtarına
gerek yoktur.

Henüz bir dil modeli bağlı değilse AssetForge açıldıktan birkaç saniye sonra giriş yapılmış bir Claude Code'u (o
yoksa Codex'i) arar ve kendiliğinden seçer; seçtiğinde bir bildirimle söyler. Elle kurmak için:

1. **Ayarlar → Hesaplar ve API**'yi açın. Üstteki **Bu bilgisayardaki yapay zekâ** kartı her komut satırı
   aracını gösterir.
2. **Giriş yapılmamış** yazıyorsa **Giriş yap**'a basın. Küçük bir pencere açılır ve tarayıcınız giriş yapmanızı
   ister; bitirdiğinizde kart kendiliğinden güncellenir.
3. **Kullan**'a basın. AssetForge bağlantıyı dener ve onu istem motoru, brief sohbeti, kalite denetimleri, Proje
   Kitabı, Yapımcı asistanı ve ajan görevleri için kullanır.

Her çağrı, sizin CLAUDE.md dosyanız, kancalarınız, eklentileriniz ve MCP sunucularınız kapalı olarak yeni ve
kaydedilmeyen bir oturumda çalışır. **Yapay zeka modelleri** altında ona bir model seçebilir (örneğin Claude Code
için `sonnet` ya da `opus`; boş bırakılırsa aracın varsayılanı kullanılır) ya da görevleri farklı sağlayıcılara
dağıtabilirsiniz.

`claude setup-token` komutunun yazdığı belirteç (`sk-ant-oat…`) bir API anahtarı **değildir**; Claude anahtar
alanına yapıştırırsanız "geçersiz anahtar" hatası alırsınız. Bunun yerine **Kullan** düğmesini kullanın.

### API anahtarları {#api-keys}

**Ayarlar → Hesaplar ve API**'yi açın. **Hızlı bağlantı** her hizmetin anahtar sayfasını açar: giriş yapın, bir
anahtar oluşturun ya da kopyalayın; AssetForge onu panodan alır, dener ve saklar. Anahtarları elle de
yapıştırabilirsiniz (Ctrl+V ya da sağ tık → Yapıştır): **Doğrula ve kaydet** önce hizmete sorar, böylece yanlış
bir anahtar hiç saklanmaz ve mesaj neden reddedildiğini söyler. Anahtarlar bu bilgisayarda Windows DPAPI ile
şifrelenir ve proje dosyalarına asla yazılmaz.

Hızlı bağlantı yapay zekâ servislerini ürettikleri şeye göre gruplar: **dil modelleri**, **3D modeller**, **görsel
ve doku**, **ses efektleri**, **müzik**, **seslendirme** ve **animasyon**. Her kart servisin en iyi olduğu alanı
söyler; her alanda bir kart **Başlamak için** diye işaretlidir. Arama kutusu ve kategori düğmeleri listeyi daraltır
(arama Türkçe karakter olmadan da çalışır: *muzik* yazınca *Müzik* bulunur). Kartın rengi ne yaptığını gösterir:

- **Bağlanır ve kullanılır** (turuncu): **Bağlan** düğmesi vardır. Claude, OpenAI, Google Gemini, xAI Grok,
  DeepSeek, Mistral, Groq, OpenRouter, Meshy, ElevenLabs ve Hugging Face. OpenAI, Gemini, Grok, DeepSeek, Mistral
  ve Groq'ta anahtar servisin model listesine sorularak doğrulanır, servis **Yapay zeka modelleri** altına uygun bir
  sohbet modeliyle eklenir ve çalışan bir sağlayıcısı olmayan görevler ona geçer (görselleri anlamayan model görsel
  denetime atanmaz). Zaten çalışan görevlere dokunulmaz.
- **Bu bilgisayarda çalışır** (mavi): Claude Code, Codex, Ollama / LM Studio, ComfyUI, Hunyuan3D / TRELLIS,
  ACE-Step ve Kokoro. **Ayarlarda aç** kurulduğu bölüme götürür.
- **AssetForge'un içinde** (yeşil): Müzik Odası ve Ses Stüdyosu; bağlanacak bir şey yok.
- **Henüz bağlanmıyor** (kesikli): Tripo, Hyper3D Rodin, 3D AI Studio, Krea, Scenario, Leonardo, Stable Audio,
  Lyria, Suno ve Gemini CLI neye iyi geldikleri ve siteleriyle listelenir, ama AssetForge bunları henüz kullanmaz.
  Suno'nun herkese açık API'si olmadığı için bağlanamaz; ürettiğiniz parçayı Kütüphane'ye dosya olarak
  ekleyebilirsiniz.

Claude API anahtarı **Yapay zeka modelleri** altındaki **Claude** satırına da doğrudan yapıştırılabilir. Kabul
edilince Claude Code / Codex'te (ya da hiçbir şeyde) duran görevler Claude API'ye geçer; Ollama gibi kendi
kurduğunuz sağlayıcılar görevlerini korur. *Görev atamaları*'nın yanındaki **Otomatik seç** üç görev için en iyi
bağlantıyı seçer: Claude API anahtarı varsa o, yoksa Claude Code, o da yoksa Codex. Bir görev çalışamayan bir
sağlayıcıya (örneğin anahtarsız Claude) atanmışsa çalışan bir sonraki devreye girer ve sayfa bunu o görevin
altında yazar.

- **Yapay zeka modelleri:** istemleri hangi dil modelinin yazacağını, asistanı çalıştıracağını ve görselleri
  denetleyeceğini seçin. OpenAI uyumlu sağlayıcıları (OpenRouter, Ollama, LM Studio, vLLM…) ve **Kullan** ile
  eklenen Claude Code / Codex kayıtlarını burada bulursunuz.
- **Genel ve proje:** arayüz dili, proje klasörü, aynı anda kaç iş çalışacağı, ses biçimi.
- **Yerel araçlar:** Blender yolu, ComfyUI (sunucular, hazır iş akışı paketi, iş akışı kütüphanesi, AssetForge'un
  yönettiği yerel kurulum) ve özel arka uçlar.
- **Animasyon:** Kimodo kurulumu ve model klasörü.
- **Unreal Engine:** Remote Execution bağlantısı ve yeniden hedefleme için kullanılan Manny IK Rig.

## Projeler {#projects}

Bir proje, `forge-project.json` (Proje Kitabı, asset listesi, hatlar, evren, oyun verisi) ve üretilen dosyaları
içeren bir klasördür. **Ayarlar → Genel ve proje → Proje klasörü** altından bir proje seçin ya da oluşturun. Eski
sürümlerin projeleri bir yedek alındıktan sonra kendiliğinden yükseltilir; bkz.
[Proje dosya biçimi](../FORMAT.md).

## Güncellemeler {#updates}

Kurulu uygulama kendini günceller. Açıldıktan kısa süre sonra ve ardından birkaç saatte bir GitHub'a yeni sürüm
olup olmadığını sorar. Varsa arka planda indirip doğrular; üst çubukta önce indirme, sonra **kurulmaya hazır**
görünür. Güncelleme, uygulamayı bir sonraki kapatışınızda sessizce kurulur. Hemen kurmak için üst çubuktaki
düğmeye ya da **Ayarlar → Hakkında → Güncellemeler → Yeniden başlat ve kur**'a tıklayın: uygulama kapanır,
güncellenir ve yeniden açılır. Çalışan bir iş varsa uygulamayı kapatmanızı bekler. Ayarlar, anahtarlar ve
projeler korunur. Bunu kapatmak için aynı karttaki anahtarı kullanın; o zaman denetlemeyi ve indirmeyi kendiniz
yaparsınız. Taşınabilir sürüm yalnızca yeni sürümleri haber verir.

**Kurulu bir kopyanın üzerine daha yeni bir kurulum çalıştırmak.** AssetForge zaten kuruluyken daha yeni bir
`AssetForge-Setup-x.y.z.exe` açtığınızda kurulum, kurulu ve yeni sürümü gösteren tek bir sayfa ve **Güncelle**
düğmesi sunar. Lisans, klasör ve kısayol sayfalarını atlar, kurulum klasörünü ve kısayolları korur ve yerinde
günceller. Aynı sürümü açmak **Yeniden kur** seçeneği sunar (uygulama dosyalarını onarmak için). Daha eski bir
sürümü açmak önce sorar, çünkü yenisinin yerini alır. 0.18'den önceki sürümler kendilerini güncelleyemez; eski
bir kopyayı bir kez güncel hale getirmenin yolu da budur.

## Kaldırma {#uninstall}

Windows **Ayarlar → Uygulamalar**'ı kullanın. Kaldırıcı ayarların, şifreli anahtarların ve günlüklerin (ve
varsayılan klasördeki Kimodo modellerinin) silinip silinmeyeceğini sorar. Proje klasörleriniz asla silinmez.
