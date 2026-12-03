<!-- source: 365e4f007f (guide/unreal.md) -->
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

Remote Execution'a ulaşılamazsa AssetForge bunun yerine Unreal'ın MCP sunucusunu kullanabilir (adresi Ayarlar →
Unreal Engine altında). Unreal 5.8'in araç setleri üzerine kurulu özellikler (UMG widget'ları, oynanış
Blueprint'leri) bu araç setlerinin projenizde etkin olmasını gerektirir (Edit → Plugins).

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

Betikler kendi Python ad alanında çalışır ve bu alan ardından temizlenir; böylece AssetForge asset'lerinizi
"kullanımda" tutmaz. Harita değişiklikleri (ortam, saçma) sizin yerinize kaydedilmez; böylece onları inceleyip
geri alabilirsiniz. Deneme haritası AssetForge'un kendi haritasıdır ve kaydedilir.

## İpuçları {#tips}

- Unreal arka plandayken yavaş render eder. Ekran görüntüleri ve fragman render'ları için AssetForge "Use Less
  CPU when in Background" ayarını bellekte kapatır ve ardından eski haline getirir.
- Paketleme diskte kayıtlı olanı kullanır; **Yayın → Oyun derlemesi**'nden önce her şeyi kaydedin.
