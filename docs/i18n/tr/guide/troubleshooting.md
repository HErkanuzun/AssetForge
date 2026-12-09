<!-- source: 20225bc8e5 (guide/troubleshooting.md) -->
# Sorun giderme

## Sorun bildirme {#report-a-problem}

**Ayarlar → Hakkında → Sorun bildirme → Tanılama dosyası kaydet** sürümleri, sistem bilgisini, ayarların bir
özetini ve son günlük satırlarını yazar. API anahtarları, belirteçler ve kullanıcı adınız kendiliğinden gizlenir.
Dosyayı bir [hata bildirimine](https://github.com/HErkanuzun/AssetForge/issues/new?template=bug_report.yml)
ekleyin. **Günlük klasörünü aç** ham günlükleri gösterir.

## Sık karşılaşılan sorunlar {#common-problems}

**Windows bilgisayarınızı korudu (SmartScreen).** Sürümler henüz kod imzalı değil. **Ek bilgi → Yine de
çalıştır**'a tıklayın. Her sürümün notları imzalı olup olmadığını belirtir.

**Claude Code belirtecini yapıştırınca "Claude API anahtarı geçersiz".** `claude setup-token` komutunun yazdığı
belirteç (`sk-ant-oat…`) Claude aboneliğinize aittir ve bir API anahtarı değildir; bu yüzden Claude API onu
reddeder. Ayarlar → Hesaplar ve API → **Bu bilgisayardaki yapay zekâ**'yı açın ve Claude Code'un yanındaki
**Kullan**'a basın. AssetForge bundan sonra aboneliğinizle Claude Code üzerinden çalışır. Bkz.
[Kurulum ve ayarlar](install.md#connect-services).

**Anahtar giriyorum ama hiçbir şey olmuyor.** Anahtarlar kaydedilmeden önce hizmete sorulur; reddedilen anahtar
kırmızı bir mesaj gösterir ve saklanmaz. Yapay zeka modelleri altındaki bir sağlayıcı satırında anahtar alandan
çıkınca ya da Enter'a basınca kaydedilir ve **Test** bunu bekler. Görevler hâlâ başka bir sağlayıcıda çalışıyorsa
Yapay zeka modelleri altında **Otomatik seç**'e ya da Claude satırındaki **Görevlerde kullan**'a basın.

**"Claude Code / Codex'e giriş yapılmamış".** Aynı karttaki **Giriş yap**'a basın ve girişi tarayıcıda bitirin.
Aboneliğinizin kullanım sınırına ulaşıldıysa sıfırlanmasını bekleyin ya da görevi Yapay zeka modelleri altında
başka bir sağlayıcıya verin.

**"Proje açılamadı".** Proje daha yeni bir AssetForge ile (daha yeni bir proje biçimiyle) kaydedilmiş. Dosyaya
dokunulmaz. AssetForge'u güncelleyin (aynı ekrandaki **Güncellemeleri denetle**) ya da başka bir proje klasörü
seçin. Bkz. [Proje dosya biçimi](../FORMAT.md).

**Unreal bulunamıyor.** Editör, Python Editor Script Plugin etkin ve **Enable Remote Execution** işaretli olarak
açık olmalıdır (Project Settings → Plugins → Python). Ardından Ayarlar → Unreal Engine'de **Unreal'ı bul**'a
basın. Yerel çok noktaya yayını engelleyen bir güvenlik duvarı keşfi durdurabilir; Unreal MCP yedeği yardımcı
olabilir.

**Paketlenen oyun hemen kapanıyor ("Unable to load plugin").** Oyun için yalnız editöre ait bir eklenti açık ama
bağımlılığı derlemede yok (UE 5.8: EditorToolset / UMGToolSet → ToolsetRegistry, Fab'ın Cargo'su →
USDImporter). Yayın → Oyun derlemesi zinciri ve bir **.uproject'i düzelt** düğmesi gösterir; bkz.
[Oyun derlemesi](release.md#game-build-win64).

**Blender bulunamıyor.** Blender 4 ya da 5'i kurun veya yolunu Ayarlar → Yerel araçlar altında belirtin.

**Unreal'da aktarmalar "in use" hatasıyla başarısız oluyor.** 0.16'da düzeltildi: betikler artık arkalarını
topluyor. Daha eski bir sürümde görürseniz editörü yeniden başlatın.

**ComfyUI adımı eksik modeller yüzünden başarısız oluyor.** Ayarlar → Yerel araçlar'ı açın: iş akışı kütüphanesi
her iş akışının gerektirdiği modellerin hangi sunucularda olduğunu gösterir; hazır paket onları indirebilir.

**Bir pencere çalıştırmadan önce kurulumun eksik olduğunu söylüyor.** Hat henüz bağlanmamış ya da kurulmamış bir
şey kullanıyor; pencere onun ne işe yaradığını yazar. Kurmak için düğmesine basın ya da **Yine de başlat**'ı
seçin. Bkz. [Çalışmadan önce](pipelines.md#before-a-run-what-it-needs).

**Kimodo başlamıyor.** CUDA'lı bir NVIDIA ekran kartı, yaklaşık 25 GB disk ve Llama-3 lisansı kabul edilmiş bir
Hugging Face belirteci gerekir. Animasyon sayfasında **Kimodo'yu kur**'a basın: **NVIDIA Kimodo** kutusu önce
bunları denetler, sonra her şeyi tek düğmeyle kurar ve çıktıyı gösterir. Hugging Face adımı durursa aynı hesapla
Llama-3 sayfasında lisansı kabul edin (onay birkaç dakika sürebilir) ve **Kuruluma devam et**'e basın.

**Bir güncelleme görünmüyor.** Denetim açılıştan 15 saniye sonra ve günde bir kez çalışır; Ayarlar → Hakkında →
Güncellemeler'de **Şimdi denetle**'ye basın. Taşınabilir sürüm kendini güncellemez.

**Arayüz yanlış dilde.** Ayarlar → Genel ve proje → Arayüz dili. Otomatik, Windows'un dilini izler.
