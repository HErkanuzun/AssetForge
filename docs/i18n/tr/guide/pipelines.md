<!-- source: d9cd1e57e0 (guide/pipelines.md) -->
# Hatlar ve kalite denetimleri

Her asset bir **hat** tarafından üretilir: *Asset → Prompt Motoru → Meshy Text→3D → Blender Temizlik → Kalite
Kontrol → Unreal Export* gibi düğümlerden oluşan bir çizge. Görmek ve düzenlemek için **Hatlar**'ı açın.

## Hazır hatlar {#ready-made-pipelines}

AssetForge karakterler, yaratıklar, araçlar, silahlar, objeler, PBR dokular, ses efektleri, dinamik motor sesi,
müzik, VFX sprite ve flipbook'lar, ikonlar ve arayüz görselleri, modüler bina kitleri, arazi, tanıtım görseli ve
animasyon için hatlarla gelir. Her asset türünün önerilen bir hattı vardır; asset tablosu onu gösterir ve asset
başına değiştirebilirsiniz. Bir güncellemeyle gelen yeni hazır hatlar mevcut projelerde kendiliğinden görünür.

## Düzenleme {#editing}

- Düğümleri paletten sürükleyin, bir çıkışı aynı türden bir girişe bağlayın (model → model, görsel → görsel…)
  ve her düğümün seçeneklerini yan panelde ayarlayın.
- Hazır bir hattı değiştirmeden önce **Bu hattı kopyala**'ya basın ya da **+ Yeni hat…** ile başlayın (boş ya da
  bir şablondan).
- **Çalıştır** hangi asset'lerin üretileceğini sorar.

Her düğüm türü, girdileri, çıktıları ve ayarlarıyla [düğüm başvurusunda](../reference/nodes.md) listelenir.

## Bir çalışma nasıl ilerler {#how-a-run-works}

1. Düğümler bağımlılık sırasıyla çalışır. Bağımsız dallar (örneğin 3D model ve sesleri) **Bir işte aynı anda
   çalışan adım** sınırına kadar aynı anda çalışır.
2. **Prompt Motoru**, Proje Kitabı'ndan, asset'in açıklamasından ve hedef hizmetin kurallarından o hizmete özel bir
   istem yazar.
3. Üretim düğümleri hizmeti çağırır (Meshy, ElevenLabs, ComfyUI, Kimodo, OpenAI uyumlu bir API, özel bir arka uç
   ya da herhangi bir HTTP API).
4. İşleme düğümleri Blender'da temizler: asset'in gerçek boyutuna ölçekleme, pivotu zemine koyma, LOD'lar,
   çarpışma, albedodan PBR haritaları, ikonlar, flipbook'lar, ses yüksekliği ve döngüler.
5. **Kalite Kontrol** sonucu puanlar. Teknik denetimler (üçgenler, UV'ler, boyut, manifold olmayan kenarlar, açık
   kenarlar), render edilmiş önizlemelerin yapay zekâ ile görsel incelemesi, animasyon denetimleri (ayak kayması,
   zemine girme, titreme, hız, yön) ve ses denetimleri (sessizlik, kırpılma, ses yüksekliği, döngü ekleri).
6. Puan çok düşükse istem geri bildirimle yeniden yazılır ve hat yeniden çalışır (animasyon yeni bir tohumla
   yeniden dener); düğümün yeniden deneme sınırına kadar.
7. Unreal dışa aktarımı sonucu içe aktarır.

Her adım hangi hizmeti, modeli, iş akışını ve tohumu kullandığını kaydeder. Bu,
[lisans defterini](release.md#license-ledger-and-commercial-mode) besler.

## Üretim sürerken kapatma {#closing-while-work-runs}

AssetForge kapanırken önce son değişikliğinizi kaydeder. Çalışan bir şey yoksa hemen kapanır. Çalışan ya da sırada
bekleyen işler varsa, derleme ya da fragman hazırlanıyorsa veya süren bir yapay zekâ, Unreal ya da ComfyUI işlemi
varsa önce sorar ve neyin yarıda kalacağını listeler:

- **Vazgeç**: AssetForge açık kalır.
- **İşler bitince kapat**: son iş bitince AssetForge kendisi kapanır. Köşedeki not beklediğini gösterir; nottaki
  **Vazgeç** AssetForge'u açık tutar.
- **Yine de kapat**: hemen kapanır. Çalışan işler yarıda kalır.

AssetForge kapandığı için yarıda kalan iş, uygulamayı bir sonraki açışınızda iptal edilmiş görünür ("AssetForge
kapandığı için yarıda kaldı"). **İşler**'den yeniden çalıştırın; biten adımlar önbellekten gelir.

Web sunucusu açıkken pencereyi kapatmak hiçbir şeyi durdurmaz: AssetForge bildirim alanında çalışmayı sürdürür.
Oradaki menüden **Çık** aynı soruyu sorar.

## Ticari mod {#commercial-mode}

**Ticari mod** açıkken (Yayın sayfasında), lisansı ticari kullanımı yasaklayan bir hizmet ya da model kullanacak
bir hat başlamaz. Koşullu lisanslar işte uyarıya dönüşür.
