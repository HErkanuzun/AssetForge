<!-- source: 24788b7a48 (guide/comfyui.md) -->
# ComfyUI ve diğer arka uçlar

[ComfyUI](https://www.comfy.org) görsel, doku, 3D, müzik ve hareket modellerini kendi ekran kartınızda ücretsiz
çalıştırır; bir Comfy hesabıyla iş ortağı düğümlerini (Meshy, Tripo, Rodin, ElevenLabs…) de kullanır. AssetForge
onu bir üretim arka ucu olarak kullanır. Her şey **Ayarlar → Yerel araçlar** altındadır.

## AssetForge'un yönettiği yerel ComfyUI {#a-local-comfyui-managed-by-assetforge}

**Kur**, ComfyUI'ı kendi Python ortamına kurar (Kimodo klasörünün yanına, böylece büyük bir diskte durabilir);
ardından **Başlat** / **Durdur** ile çalıştırılır. **Düğüm editörünü aç** ComfyUI'ı tarayıcıda açar. Sunucu
günlüğü kartta gösterilir.

## Hazır iş akışları {#ready-made-workflows}

İş akışı paketi yaygın işleri kapsar (örneğin FLUX görseller, Hunyuan3D ve TRELLIS.2 ile görselden 3D, ACE-Step
ve Stable Audio müzik). Kart hangi modellerin var olduğunu gösterir ve eksik olanları bu bilgisayardaki
ComfyUI'a indirir.

## Birden çok sunucu {#several-servers}

Bu bilgisayarda, ağınızdaki başka bilgisayarlarda ya da kiralık bir ekran kartında ComfyUI sunucuları ekleyin.
Her ComfyUI düğümü belirli bir sunucuyu ya da iş akışının gerektirdiği modellere sahip etkin bir sunucuyu seçen
**Otomatik**'i kullanabilir. Bağımsız adımlar aynı anda farklı sunucularda çalışabilir.

## İş akışı kütüphanesi {#workflow-library}

Herhangi bir **API biçimli** iş akışını içe aktarın (ComfyUI → Export (API)). AssetForge'un dolduracağı düğümleri
`AF:prompt`, `AF:image`, `AF:model`, `AF:audio`, `AF:seed` diye adlandırarak işaretleyin ya da `{{PROMPT}}` yer
tutucularını kullanın. Kütüphane her iş akışını hangi sunucuların çalıştırabileceğini denetler. **ComfyUI İş
Akışı** düğümünde bir iş akışı seçin.

## Diğer arka uçlar {#other-backends}

- **OpenAI Uyumlu Görsel** ve **Ses Satırı (TTS)** düğümleri uyumlu herhangi bir API'yi çağırır (sağlayıcıları
  Ayarlar → Yapay zekâ modelleri altında ekleyin).
- **HTTP İsteği** herhangi bir HTTP API'sini çağırır; kimlik bilgileri Ayarlar'da saklanır.
- **Özel arka uçlar:** bir yapay zekâ projesini git deposundan kurun. AssetForge kurulum tarifini okur
  (`assetforge.json` ya da önerdiği bir taslak), siz onayladıktan sonra kendi Python ortamına kurar ve bir düğüm
  ihtiyaç duyduğunda başlatır. **Gradio Uygulaması** düğümü Pinokio'nun başlattığı, başka bir bilgisayardaki ya
  da Hugging Face Spaces'teki uygulamalarla da konuşur.

Her düğümün ayarları için [düğüm başvurusuna](../reference/nodes.md) bakın.
