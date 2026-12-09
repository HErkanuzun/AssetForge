<!-- source: 78fcf6f14a (guide/pipelines.md) -->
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

## Çalışmadan önce: neye ihtiyaç var {#before-a-run-what-it-needs}

Her hat, düğümlerinin neye ihtiyaç duyduğunu bilir: bir dil modeli (promptlar ve görsel denetim), Meshy,
ElevenLabs, bir OpenAI görsel ya da ses hizmeti, ComfyUI, Blender, Kimodo ya da bir Hugging Face anahtarı.
AssetForge bir şeyi kuyruğa koymadan önce bunları denetler. Eksik bir şey varsa bir pencere onu, ne işe yaradığını
ve kurulacağı yere götüren bir düğmeyi listeler (**Bağla** Hızlı bağlantı'da hizmeti vurgular, **Kimodo'yu kur**
Kimodo kutusunu açar); böylece iş yarıda düşmez. **Yine de başlat** yine de çalıştırır. Açık hat aynı listeyi
tuvalin üstündeki bir şeritte gösterir. Unreal isteğe bağlıdır: proje yoksa dosyalar çıktı klasöründe kalır.
Yapımcı, MCP istemcileri ve web sürümü de başarısız bir iş yerine aynı yanıtı alır.

Stüdyolardaki yapay zekâ motoru listeleri (Claude Code, Codex, API) kurulu olmayan ya da giriş yapılmamış motoru
işaretler; stüdyo çalışan bir motorla açılır.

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
   yeniden dener); düğümün yeniden deneme sınırına kadar. Denetçi sorunun daha iyi bir istemle düzelmeyeceğini
   söylerse (örneğin tek görselden 3D'de görünmeyen arka yüz) ya da ölçülen bir teknik denetim başarısızsa
   (üçgen bütçesi, UV) yeniden deneme yapılmaz: yalnızca kredi harcardı.
7. Unreal dışa aktarımı sonucu içe aktarır.

Her adım hangi hizmeti, modeli, iş akışını ve tohumu kullandığını kaydeder. Bu,
[lisans defterini](release.md#license-ledger-and-commercial-mode) besler.

## Kalite ayarları ve model karnesi {#quality-settings-and-the-model-scorecard}

**Ayarlar → Kalite**, kalite kurallarını tüm hatlar için bir kerede, üretim türüne göre (3D model, 2D görsel,
doku, ses, müzik, animasyon, VFX) belirler:

- **Art arda hata**: birlikte başlatılan işler kalite kontrolünü geçemedikçe o türün kalanı başlatılmaz.
  Varsayılan 3 ile on modelin ilk üçü başarısız olursa kalan yedisi kredi harcamaz. Geçen bir iş sayacı
  sıfırlar. 0 kapatır.
- **Eşik**, **Yeniden deneme** ve **Tutmazsa**, hattaki Kalite Kontrol adımının yerine geçer. *En iyiyle devam*,
  işi atmak yerine en yüksek puanlı denemeyle ve bir uyarıyla tamamlar.
- **Denetçi neye baksın**: katılık (esnek, dengeli, katı), hangi ölçütlerin en önemli ya da önemsiz olduğu
  (brief, palet, oran, stil, teknik, temizlik) ve serbest bir not.
- **Yapay zekâ ile ayarla**: ne istediğinizi anlatın ("sesler esnek olsun, 3D'de 2 hatada dur"), Claude
  değişiklikleri önerir. Uygulamadan önce değişikliklerin listesini görürsünüz.

Her kalite kontrolü **model karnesine** yazılır: her modelin ortalama puanı, geçme oranı, eğilimi, istenen
stile göre (gerçekçi, stilize, pixel art, low poly) nasıl yaptığı ve en çok karşılaştığı sorunlar. Zorlanan
bir model için öneri çıkar: aynı türde işte daha iyi sonuç veren bir model ya da henüz denemediğiniz bir
üretici. **Yetenek haritası** her üreticinin ne üretebildiğini (2D, 3D, doku, ses, animasyon) ve bilinen
sınırlarını gösterir; başlangıç bilgisidir, asıl ölçü sizin üretimlerinizden çıkan karnedir.

3D'ye çevrilecek konsept görseller asset'in kendi oranında (4 m × 3 m bir duvar 4:3) ve nesneye zıt bir zeminde
çizilir; böylece arka plan temizliği açık renkli yüzeylerde delik açmaz.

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
