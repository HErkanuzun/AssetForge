# AssetForge → "Oyun Evreni Fabrikası" Planı

Tarih: 2026-11-20 · Başlangıç sürümü: **v0.6.0**

Hedef: tek bir tarif ya da evren dosyasından **müzik, ses, 3D, doku, VFX, UI, animasyon ve dünya**
üretmek, bunları **oyuna hazır** şekilde Unreal Engine 5'e koymak ve ortaya çıkan oyunu ya da asset
paketini **satılabilir** (lisansı temiz, AI beyanı hazır) hale getirmek.

---

## 1. Bugünkü durum (v0.6.0)

### Güçlü olan

- **Orkestrasyon çok iyi.** Node tabanlı hat, kuyruk, kalite kontrol + tekrar döngüsü, Brief sohbeti,
  Proje Kitabı, Yapımcı asistanı, MCP sunucu/istemci, ajan görevi, çoklu ComfyUI sunucusu, Gradio ve
  git deposundan özel arka uç, takım için web sunucusu. 25 test dosyası, 394 test geçiyor.
- **Animasyon en olgun bölüm.** Blend Space 1D/2D, Montage, Aim Offset, zıplama durum makinesi,
  Motion Matching; dikişsiz döngü, sync marker, UE 5.8'de doğrulanmış.
- **Karakter hattı:** Meshy rig → Manny kemik adları, LOD, IK Rig, retarget.
- **Dinamik motor sesi:** devir katmanları → MetaSound (RPM/Throttle girişli).

### Kodda doğrulanan eksikler

| Alan | Bulgu | Yer |
|---|---|---|
| Müzik | `music` türü var ama `tpl_sfx`'e (ElevenLabs ses efekti) yönleniyor; SFX promptu "no music" diyor. Fiilen **müzik üretimi yok**. | `src/shared/templates.ts` `suggestPipeline`, `src/shared/nodes.ts:211` |
| Statik mesh LOD | LOD yalnızca iskelet mesh için kuruluyor. Statik mesh'te LOD yok. | `resources/python/ue_import.py` `setup_character` |
| Çarpışma (collision) | UCX / convex collision üretimi yok. Prop'lar oyunda içinden geçilir. | `blender_process.py`, `ue_import.py` |
| Nanite | Seçenek yok. | `ue_import.py` |
| Materyal | Materyal instance yalnızca kullanıcı bir master materyal verirse kuruluyor, iskelet mesh'e hiç atanmıyor. AssetForge'un kendi master materyali yok. | `ue_import.py` (son bölüm) |
| Doku | ComfyUI dokusu tek görsel (albedo). Normal / roughness / AO / height üretimi yok. | `comfy_texture` prompt tanımı |
| VFX | "VFX" = Meshy text-to-image ile tek sprite. Flipbook dizisi ve Niagara sistemi kurulumu yok. | `tpl_vfx_sprite` |
| UI / 2D | Asset türü yok (ikon, HUD, buton, sprite sheet, tileset). Tasarım sayfası ekran taslağı çiziyor ama UMG widget üretmiyor. | `AssetKind` |
| Dünya / seviye | Arazi, foliage, modüler kit, gökyüzü, PCG, seviye yerleşimi yok. | — |
| Oynanış | Blueprint / DataTable (eşya, düşman, diyalog) üretimi yok. | — |
| Hız | Bağımsız adımlar aynı anda çalışmıyor (yol haritasında bekliyor). Hazır ComfyUI workflow'ları paketlenmemiş, yerel ücretsiz üretim için kullanıcı kendi workflow'unu getirmeli. Uygulamada 3D model önizleyici yok (yalnız BVH). | `ROADMAP.md`, `BvhViewer.tsx` |
| Satış | Asset başına kaynak / model lisansı kaydı yok. Steam AI beyanı, Fab paketi dışa aktarımı yok. | — |
| Ürün | İngilizce arayüz, imzalı kurulum, otomatik güncelleme yok. Kimodo canlı üretim ve UE araç kurulumu canlıda doğrulanmadı. | `ROADMAP.md` |

### Hedefe göre hazırlık puanı (tahmini)

| Asset türü | Hazırlık | Not |
|---|---|---|
| Animasyon sistemleri | 80 % | Kimodo canlı doğrulama kaldı |
| Karakter | 70 % | Materyal atama eksik |
| Dinamik motor sesi | 70 % | |
| Statik prop / silah | 55 % | LOD, collision, materyal eksik |
| Ses efekti (SFX) | 55 % | Varyant seti, attenuation, ses sınıfı yok |
| Araç | 50 % | UE kurulumu canlı test edilmedi |
| Doku / materyal | 30 % | Tam PBR seti yok |
| Konuşma / diyalog | 25 % | TTS var; karakter sesi, altyazı, DataTable yok |
| VFX | 15 % | |
| Müzik | 10 % | |
| UI / 2D | 5 % | |
| Dünya / seviye | 5 % | |
| Oynanış iskeleti | 5 % | |
| Satışa hazırlık (lisans, beyan) | 15 % | |
| **Genel (hedefe göre)** | **~30 %** | Altyapı hazır, içerik türleri eksik |

Kalite notu: Meshy / TRELLIS / Hunyuan3D gibi üreticilerin çıktısı arka plan prop'ları ve indie
oyunlar için yeterli. Topoloji dağınık, UV parçalı olur. Ana karakter ve kahraman prop'larda temizlik
(remesh, UV kontrolü, texel density) şart. Asıl tutarlılığı Proje Kitabı + referans görsel sağlar.

### Güncel durum (v0.34.0, 2026-12-03)

| Sürüm | Durum | Canlı doğrulama |
|---|---|---|
| v0.7.0 Oyuna hazır 3D | Tamam | Birim testleri; UE tarafı Kırılma_Proto'da denenmeli |
| v0.8.0 Ses ve müzik stüdyosu | Tamam | Ses işleme testli; v0.21'de UE 5.8'de canlı testli (rastgele varyasyon, müzik durumları ve motor sesi MetaSound'ları, altyazı, ses sınıfları, 3B ses) |
| v0.9.0 Hız ve ölçek | Tamam | Workflow paketi ComfyUI 0.44 `/prompt` ile doğrulandı (modeller indirilmeden); toplu üretim ve iş motoru testli |
| v0.10.0 VFX, UI ve 2D | Tamam (UMG widget kurulumu ve video modelinden flipbook v0.12'ye kaldı) | Blender betikleri canlı testli; Niagara (emitter MCP ile), 9-slice UI fırçası ve Paper2D sprite / tileset v0.21'de UE 5.8'de canlı testli |
| v0.11.0 Dünya ve evren | Kısmen: Evren sayfası, bölgeden asset listesi, modüler kit, ortam / ışık ön ayarı. Arazi (heightmap + landscape), foliage rüzgârı / impostor ve PCG dağıtımı sonraki sürüme | Kit betiği canlı testli; ortam ön ayarı v0.21'de UE 5.8'de canlı testli |
| v0.12.0 Oynanış iskeleti | Kısmen: Oyun Verisi (eşya, düşman, görev, diyalog) → Data Asset + StringTable; 5 oynanış Blueprint şablonu. Tür başlangıç şablonları, Behavior Tree'li düşman AI, UMG widget kurulumu ve video modelinden flipbook sonraki sürüme | Veri aktarımı ve Blueprint şablonları UE 5.8'de canlı testli (`AF_UE_LIVE=1`) |
| v0.13.0 Satışa hazır | Kısmen: köken ve lisans defteri, ticari mod, Steam AI beyanı, satış paketi (Source + Unreal içeriği + önizleme + dönen tabla + README / AI beyanı + ZIP). Kapsül görseli, ekran görüntüsü, Sequencer fragmanı ve oyun derlemesi paketleme sonraki sürüme | Paket çözümleyici UE 5.8'de canlı testli (yalnızca okur, registry değişmez); önizleme ve dönen tabla Blender 5.2 ile canlı testli |
| v0.14.0 Dünya tamamlama | Kısmen: biyoma göre arazi (yükseklik haritası, erozyon, Nanite mesh, Landscape için 16 bit PNG ve ölçekler, katman maskesi), bölge dağıtımı (kaya / bitki / dekor → açık seviyeye HISM, ışınla oturtma); MCP üzerinden büyük betiklerin çalışmaması düzeltildi. Landscape aktörünü doğrudan kurma (Python API'si yok), foliage rüzgârı / impostor, Behavior Tree'li düşman AI, UMG ve tür şablonları sonraki sürüme | Arazi Blender 5.2'de ve UE 5.8 içe aktarmada canlı testli (Nanite, karmaşık çarpışma, materyal); seviyeye dağıtım (arazi + HISM kayalar) v0.21'de geçici projenin seviyesinde canlı testli |
| v0.15.0 Mağaza ve derleme | Tamam: tek tıkla Win64 oyun derlemesi (RunUAT BuildCookRun, Blueprint / C++ algılama, aşamalar, iptal, ZIP), Steam (SteamPipe VDF + yükleme betiği) ve itch.io (butler) betikleri, mağaza görselleri (12 Steam + 2 itch.io görseli, otomatik odak, başlık / logo yerleşimi), anahtar görsel hattı, Unreal kameralarından ekran görüntüsü | Gerçek UE 5.8.4 ile boş Blueprint projesi paketlendi (~2 dk); mağaza görselleri Blender 5.2'de canlı testli; ekran görüntüsü Kırılma_Proto'da canlı testli (görünüm ve editör ayarı geri kondu) |
| v0.16.0 Oynanabilir dilim | Tamam: düşman AI (Blueprint durum makinesi: devriye, görüş konisi + işitme, kovalama, saldırı, arama, ölüm; EnemyData'dan davranış), tür başlangıç şablonları (üçüncü şahıs, FPS, top-down, hayatta kalma, yarış: tasarım, 5 ekran, başlangıç asset'leri, örnek eşya / düşman), tasarım ekranlarından UMG widget'ları (düğmeler bağlı, menüler duraklatır, Esc / P duraklatma) + BP_AF_HUD + BP_AF_GameMode, Sequencer mağaza fragmanı (otomatik çekim, müzik, MP4 render), rüzgârlı bitki materyali ve Nanite alan koruma (impostor yerine) | Hepsi UE 5.8'de canlı testli (`AF_UE_LIVE=1`): düşman BP'si uyarılar hata sayılarak derlenir, fragman gerçek MP4 render etti, UMG widget / HUD / GameMode derlenir ve olay grafikleri geri okunup denetlenir, bitki materyali derlenir. PIE'de oynayarak denenmedi (açık seviyeyi değiştirir) |
| v0.17.0 İngilizce arayüz | Tamam: tüm sayfalar, bileşenler, düğüm kataloğu, tür / dünya / animasyon şablonları, iş günlükleri, kalite ve toplu üretim raporları, hata mesajları, derleme / mağaza / lisans belgeleri İngilizce ya da Türkçe. Dil Windows'u izler ya da Ayarlar'dan seçilir; değişince (iş yoksa) uygulama yeni dille yeniden başlar. Yapay zekâ yanıtları ve ürettiği metinler arayüz dilinde. Veri değerleri (durum, extra anahtarları) Türkçe kalır, iki dilde oluşturulmuş kategoriler tanınır | İngilizce açılış Electron'da yalıtılmış klasörle ekran görüntüsüyle denetlendi (Atölye, Hatlar, Ayarlar); `tests/i18n.test.ts` İngilizce açılışta düğüm kataloğunda Türkçe metin kalmadığını denetler. Ajan araç çıktıları (yalnızca yapay zekâ okur) ve UE ajan becerileri Türkçe kaldı |
| v0.18.0 Güncelleme, imza, format dondurma | Tamam: kurulu sürüm GitHub Releases'ten yeni sürümü bulur, indirir, SHA-512 ile doğrular (imzalıysa yayıncıyı da) ve iş yokken sessizce kurup yeniden açılır; taşınabilir sürüm haber verir. Derleme sertifika ya da Azure Trusted Signing tanımlıysa imzalar, imza durumunu NOTES.md ve arşive yazar. forge-project.json biçim 1'de donduruldu (eski biçim yedeklenip yükseltilir, yeni biçim açılmaz / üzerine yazılmaz); MCP araç listesi docs/api/mcp-tools.json'da, uyumsuz değişiklik test hatası | Güncelleme paketli uygulamada yerel deneme beslemesiyle uçtan uca denendi (denetim, sürüm notu, 123 MB indirme + SHA-512, kurulumun deneme modunda engellenmesi, arayüz); "daha yeni biçim" ekranı İngilizce denendi. Gerçek GitHub sürümü yayımlanmadığı için GitHub'dan denetim ve kurulumun kendisi denenmedi; sertifika olmadığından sürümler imzasız |
| v0.19.0 Belge sitesi | Tamam: 13 İngilizce rehber sayfası (kurulum / güncelleme, ilk asset, hatlar, animasyon, dünya, oyun tasarımı / verisi, yayın, Unreal, ComfyUI, ajanlar / MCP, ekip, sorun giderme); düğüm ve MCP başvurusu koddan üretilir ve kod değişince test kırılır; bağımlılıksız statik site (arama, açık / koyu tema, telefon), kırık bağlantıda derleme durur, GitHub Pages iş akışı; üst çubukta sayfaya özel Yardım düğmesi (0.19.1). Producer / MCP araç açıklamaları ve çıktıları İngilizce | Site yerelde derlenip masaüstü ve telefon genişliğinde ekran görüntüsüyle denetlendi, arama dizini denendi. GitHub Pages yayını depo itilip Pages açılınca çalışır (henüz yayımlanmadı) |
| v0.20.0 Uçtan uca Unreal testi | Tamam: Oyun Verisi sayfasında deneme haritası (L_AF_Slice: zemin, duvarlar, kapılı orta, ışık / gök / sis, PlayerStart, NavMesh, 5 oynanış şablonu, üretilen prop sırası, BP_AF_GameMode; yeniden kurulumda yalnız AF_Slice etiketli aktörler yenilenir; isteğe bağlı oyunun ve editörün açılış haritası). Hedef Unreal projesi ayarı (birden çok editör açıkken yanlış projeye yazmaz). UE 5.8 glTF içe aktarmasındaki alt klasör hatası düzeltildi (Meshy GLB'lerinde LOD / çarpışma / materyal sessizce atlanıyordu); GLB materyal adları asset'e özgü. Oyun derlemesine eklenti denetimi (oyunun açılış denetimi taklit edilir: UBT makbuzu pişirmeden önce, yalnızca Blueprint projede sahneleme manifest'i sahnelemeden hemen sonra; UE 5.8'de EditorToolset / UMGToolSet → ToolsetRegistry ve Fab'den Cargo → USDImporter paketli oyunu açılışta düşürüyordu; derleme durur ve tüm kırık zincirleri birden listeler, ".uproject'i düzelt" bu eklentileri yedek alıp editörle sınırlar) ve her derlemeden sonra penceresiz açılış denemesi. Unreal ajan becerileri arayüz dilinde | `tests/slice.live.test.ts` geçici boş UE 5.8 projesinde: GLB → hat → içe aktarma (4 LOD, çarpışma, materyal, motor pipeline'ı değişmeden), oyun verisi + 5 BP, UMG + GameMode, harita + NavMesh, PIE'de menü düğmesi / eşya / kapı / kırılan / düşman devriye ve kovalama / hasar alanı, eklenti sorunlu ilk derlemenin pişirmeden durması, düzeltme, Win64 paket derlemesi ve paketli oyunun deneme haritasıyla açılması. Kırılma_Proto'ya dokunulmadı |
| v0.21.0 Canlı içerik turu | Tamam: hiç canlı denenmemiş içerik türleri gerçek Unreal'da doğrulandı ve bulunan UE 5.8 hataları düzeltildi: efekt varyasyonları rastgele MetaSound'a dönüşmüyordu (yanlış düğüm adı, döngülü kaynakta OnFinished yok), altyazı eklenmiyordu (spoken_text kullanımdan kalktı), Paper2D sprite / tileset oluşturulamıyordu (fabrikanın dokusu Python'a kapalı), dağıtılan kayaların materyali kaydedilmemiş kalıyordu (editör örneklenmiş mesh kullanımını ilk çizimde işaretliyor), SC_Master kaydedilmiyordu. Unreal'da başarısız olan adımlar artık iş günlüğünde uyarı (önceden ✓). Unreal MCP araç çağrıları da hedef projeyi denetler | `tests/content.live.test.ts` geçici boş UE 5.8 projesinde (kendi MCP portuyla): ses varyasyonları, konuşma + altyazı, müzik döngüsü, uyarlanabilir müzik, motor sesi, VFX flipbook + Niagara, 9-slice UI ve ikon, Paper2D, PBR materyal, iskeletli karakter (LOD, IK Rig), modüler kit, arazi, bölge ortamı (gün batımı), bölge dağıtımı; tur sonunda kaydedilmemiş asset yok |
| v0.22.0 Anahtarsız bağlantı | Tamam: bilgisayarda kurulu ve giriş yapılmış Claude Code ya da Codex, API anahtarı olmadan dil modeli olur (Ayarlar → Hesaplar ve API → "Bu bilgisayardaki yapay zekâ" → Kullan / Giriş yap): prompt motoru, brief sohbeti, kalite kontrol, Proje Kitabı, Yapımcı asistanı ve ajan görevleri. Yanıtlar JSON şemasıyla denetlenir, araç adımları şemalı "eylem" olarak taklit edilir; her çağrı kişisel ayarlar / MCP kapalı, kaydedilmeyen yeni bir oturum. `claude setup-token`'ın verdiği sk-ant-oat token'ı API anahtarı değildir: anahtar alanı ve hızlı bağlantı artık onu reddedip karta yönlendirir | `tests/cli.live.test.ts` (görselli yapılandırılmış yanıt, araç çağrısı + sonuç) ve `tests/cliApp.live.test.ts` (prompt motoru, brief sohbeti) iki CLI ile de geçti, ortamda anahtar yokken; arayüz yalıtılmış klasörde ekran görüntüsüyle denetlendi |
| v0.23.0 Üyelik | Tamam (sunucu bağlanınca etkin): kayıt / giriş ekranı (ad, e-posta, şifre, e-postadaki 6 haneli kod, kodla şifre sıfırlama); oturum Windows şifrelemesiyle saklanır, 14 gün çevrimdışı açılır; girişten önce yalnızca hesap / güncelleme / tanılama işlemleri çalışır, MCP ve web sunucusu girişten sonra başlar. Ayarlar → Hesabım (ad, şifre, sayfa paylaşımı, çıkış, hesabı silme) ve yöneticiye Kullanıcılar görünümü (kayıt, son görülme, sürüm, açılış, aktif gün, en çok bakılan sayfa, arama, CSV). Sunucu ücretsiz Supabase: `server/accounts.sql` (RLS açık, doğrudan tablo erişimi yok, her şey yetki denetimli işlevlerden); `npm run account:setup` gizli anahtarı reddeder. Gönderilen: hesap, açılış / günlük kayıt, sürüm, Windows sürümü, dil; sayfa açılışları yalnızca kabul edenden (varsayılan kapalı). Proje, dosya, istem, anahtar gitmez. cross-spawn 7.1.2 güvenlik düzeltmesi | `tests/account.test.ts` sahte Supabase sunucusuyla (kayıt, kod, giriş, yenileme, çevrimdışı süre, geçersiz oturum, şifre sıfırlama, sayfa kaydı ve kuyruğu, yönetici, çıkış, silme, gizli anahtar); SQL PGlite'ta (gerçek Postgres) denendi (RLS, yetkiler, yönetici, silme zinciri); arayüz Electron'da sahte sunucuyla ekran görüntüsüyle denetlendi. Gerçek Supabase projesi henüz kurulmadı |
| v0.23.1–v0.23.2 Üyelik açık | Tamam: derleme AssetForge Supabase projesine bağlı (Tokyo), uygulama giriş ekranıyla açılır; ilk kayıt olan hesap kendiliğinden yönetici. Supabase'in yerleşik e-postası yalnızca proje ekibine gider ve şablonu düzenlenemez (yalnızca bağlantı): kod kutusu e-postadaki bağlantıyı ya da tıklandıktan sonra tarayıcının açtığı adresi de kabul eder; e-posta gönderilemeyen adreste anlaşılır uyarı. Herkese açmak için özel SMTP (ya da "Confirm email" kapalı) kararı kullanıcıda | Gerçek Supabase'de: şema kuruldu (RLS, anon'a kapalı işlevler), SQL ile açılan test hesaplarıyla yanlış şifre, giriş, açılış kaydı, sayfa kaydı ve paylaşım, tabloya doğrudan erişimin kapalılığı, yönetici listesi ve yönetici olmayana kapalılığı, yenileme, hesap silme; 6 haneli kod, kayıt / sıfırlama bağlantısı ve tarayıcı adresiyle doğrulama; uygulama gerçek sunucuya yanlış şifre ve yönetici girişiyle ekran görüntüsünde denendi. Test hesapları silindi, tablolar boş |
| v0.24.0 Arayüz, bulut, web | Tamam: daha sade arayüz (uzun açıklamalar başlık yanındaki ⓘ'ye, ortalanmış içerik, Yayın ve Proje Kitabı sekmeli, temalı uyarı pencereleri, yan panel ve yeni hat penceresi, boş durumlar, geçiş animasyonları). Bulut yedeği: proje dosyası ve tercihler hesaba (Supabase, `server/cloud.sql`), her kayıttan sonra gönderilir, başka bilgisayardaki / web'deki değişiklik alınıp üç yollu birleştirilir; anahtar, token, yol, gömülü dosya, model / görsel / ses gitmez; Ayarlar → Hesabım → Bulut yedeği (aç / kapa, eşitle, liste, indir, sil). Web sürümü: `npm run build:cloud` statik site, aynı hesapla tarayıcıda Oyun Tasarımı, Evren, Oyun Verisi, Proje Kitabı, Hatlar; üretim ve yapay zekâ masaüstünde. Kullanıcıda: `cloud.sql`'i SQL Editor'da çalıştırmak, siteyi yayınlama yeri | `tests/cloud.test.ts` (masaüstü eşitleme, çakışma, yeniden kurulum, kopya klasör), `tests/cloudData.test.ts`, `tests/cloudBridge.test.ts` (web köprüsü, masaüstüyle birleştirme) sahte Supabase'le; `cloud.sql` PGlite'ta 22 denetim (yalıtım, sürüm çakışması, sınırlar, hesapla silinme); masaüstü ve web arayüzü TR / EN ekran görüntüsüyle; paketli sürüm yalıtılmış klasörde gerçek sunucuya giriş ekranıyla açıldı |
| v0.27.0 Hikâye Odası | Tamam: yeni sayfa. Yazı masası (bölüm planı, durum, bakış açısı, kelime sayısı, odak modu; yapay zekâ ile taslak, devam, seçimi ya da bölümü genişletme, isteğe göre yeniden yazma, özet, yeni bölüm, bölüm planı; önizleme, uygulama seçimi, geri al; anlatım üslubu her isteğe gider), mantar pano (6 renk iğneli kart, sürükle-bırak, bölüme bağlama, kırmızı ip, yakınlaştırma, bölümlere göre dizme, yapay zekâ ile kart önerisi), hikâye döngüleri (Hikâye Çemberi, Kahramanın Yolculuğu, Kishōtenketsu, görev döngüsü; parlayan çember, yapay zekâ ile doldurma, döngüden bölüm planı), `story/Story.md` dışa aktarımı. Web sürümünde yazma ve düzenleme açık, yapay zekâ masaüstünde | `tests/story.test.ts` (veri düzeltme, kart yerleşimi, dışa aktarım, bağlam, tüm eylemler sahte modelle); `tests/story.live.test.ts` Claude Code ile özet ve kart önerisi; üç sekme, kart sürükleme / menü ve yapay zekâ penceresi yalıtılmış klasörde ekran görüntüsüyle denetlendi |
| v0.28.0 Ses Stüdyosu | Tamam: çok kanallı mikser (Web Audio). Ses listesi: üretilenler (iş çıktıları, müzik durumları, motor katmanları), bilgisayardan eklenenler (`audio/imported`'a kopyalanır) ve miksler. Kanal: fader, pan, sustur / solo, 3 bant EQ, yankı gönderimi (16'ya kadar). Klip: taşı (kanallar arası), iki uçtan kırp, fade, böl, çoğalt, kazanç; tempo ızgarası, yakınlaştırma, kısayollar. "Ses üret": Asset Listesi'ne ses satırı ekler, hattını çalıştırır, bitince sonucu kanala düşürür. Master: seviye, oda, limiter, stereo ölçer. Dışa aktarma: 48 kHz WAV `audio/mixes`'e, isteğe bağlı LUFS hedefiyle. Web sürümünde yok (ses dosyaları bu bilgisayarda) | `tests/mix.test.ts` (oturum düzeltme, yerleşim, ızgara, bölme, fade, sustur / solo, yollar, ses listesi, içe aktarma, miks kaydı); uygulamada yalıtılmış klasörde 4 kanallı miks çalındı (çalma çizgisi, ölçer), 26 sn WAV -18 LUFS'a dışa aktarıldı. "Ses üret" canlı denenmedi (servis kredisi harcar) |
| v0.29.0 Blender köprüsü | Tamam: model, görsel ve seslerde "Düzenle / aç" menüsü bu bilgisayarda bulunan uygulamaları listeler. "Blender'da düzenle": model kullanıcının kendi Blender'ında `blender/<model>-<iş>/` altında .blend olarak açılır; her Ctrl+S'de GLB (orijinal FBX ise Unreal ayarlı FBX de) dışa aktarılır, arka planda yeni istatistik ve önizleme çıkar, iş kaydındaki model düzenlenmişle değişir; "Orijinale dön" geri getirir, .blend saklanır. Görseller Krita / GIMP / Aseprite'ta, sesler Audacity'de (Ses Stüdyosu listesinden de), SVG Inkscape'te açılır; üzerine kaydedince önizleme tazelenir. Arayüz yalnızca araç kimliği gönderir; yalnızca proje klasöründeki dosyalar açılır. Biten işe gelen güncelleme artık "hazır" bildirimini yinelemez | `tests/external.test.ts` (araç bulma, çalışma klasörü, işe işleme / geri alma, güvenlik; `AF_BLENDER` ile gerçek Blender'da köprü betiği); uygulamada: menüden Blender açıldı, pah eklenip kaydedilen model 188 üçgen ve yeni render'larla döndü, "Orijinale dön" 12 üçgenlik asla geri getirdi |
| v0.30.0 Ritim Makinesi | Tamam: Ses Stüdyosu'nda "Ritim Makinesi" sekmesi. Davullar ve synth'ler uygulamada sentezlenir (örnek dosya ya da servis gerekmez). Davul satırları: vurgu, güç, sürükleyerek boyama, sustur, seviye, ton, sönüm. Bas / melodi: tona ve gamaya kilitli ızgara (7 gama), 5 ses rengi, oktav, parlaklık, pan; nota çiz, uzat, taşı, sil, akor. Tempo, 16/32 adım, swing, proje başına çok döngü. "Claude ile öner": tarif → hemen çalan davul + bas + melodi; yeni döngü, değiştir ya da mevcut döngüyü istenen yönde değiştir. "Mikse ekle": kesintisiz WAV döngü (1-8 tekrar) `audio/loops`'a, seçilen kanala | `tests/loops.test.ts` (gama, zaman, düzeltme, 16/32, gama değişimi, yapay zekâ çıktısı, saklama, audio/loops); `tests/loops.live.test.ts` Claude Code ile geçti; uygulamada melodi çizildi, çalındı, 8 sn WAV miks kanalına eklendi, Claude önerisi pencereden çaldı |
| v0.31.0 Efekt Laboratuvarı | Tamam: Ses Stüdyosu'nda "Efekt Lab" sekmesi. Retro / arcade oyun sesleri ayarlardan, uygulamada sentezlenir (dosya ya da servis gerekmez). Tür başına tek tık (para, lazer, patlama, güçlenme, vuruş, zıplama, blip, büyü, arayüz tıkı), rastgele ve "biraz değiştir". Beş grupta 24 düğme: zarf, perde (kayma, ivme, taban, titreme, sıçrama, tekrar), dalga (5 dalga, darbe genişliği), filtre (kaymalı ve rezonanslı alçak geçiren, yüksek geçiren), efekt (flanger, bit, örnek düşürme, seviye); perde ve filtre logaritmik. "Claude'a tarif et": tarif → hemen çalan ayarlar ya da açık sesin istenen yönde değişimi. Proje dosyasında ses bankası; WAV yaz, 4 varyasyon, mikse ekle; ses listesinde "Efektler" grubu | `tests/sfx.test.ts` (her tür 40 tohumla duyulur, sınırlı, NaN yok; tohum tekrarı; tür karakteri; taban frekansında durma; düzeltme; mutasyon; banka; audio/sfx); `tests/sfx.live.test.ts` Claude Code ile geçti; uygulamada bankaya 3 ses, 4 varyasyon, Efekt kanalına ekleme ve Claude tarifi denendi |
| v0.32.0 Doku Laboratuvarı | Tamam: sol menüde yeni "Doku Lab" sayfası. Dikişsiz PBR dokular ayarlardan, uygulamada üretilir (dosya ya da servis gerekmez). 8 desen (bulut/toprak, kaya, hücre/kaldırım, tuğla, karo, ahşap, mermer, dokuma) kenarda tam tekrar eden gürültüyle kurulur. 12 başlangıç dokusu, rastgele, yeni tohum. Yüksekliğe göre renk rampası düzenleyici; desen, yapı ve yüzey düğmeleri. Küre / küp / zemin üzerinde yansımalı, kabartmalı canlı 3B önizleme; döşeme ve harita görünümleri; hesap ayrı iş parçacığında. "Claude'a tarif et". 512/1024/2048 PNG: BaseColor, Normal (DirectX/OpenGL), ORM, Height → `textures/<ad>/`; klasörde göster, başka uygulamayla aç. Proje dosyasında doku bankası | `tests/texture.test.ts` (her desen ve başlangıç kenarda tam tekrar; tek tuğla satırı çifte yuvarlanır; 0-1 aralık, NaN yok; rampa; DirectX/OpenGL normal; ORM kanalları; düzeltme; tohum; textures/ yazma, PNG dışı / bilinmeyen / yinelenen harita ve klasör dışı ad reddi); `tests/texture.live.test.ts` Claude Code ile geçti; uygulamada tüm görünümler, bankaya 2 doku, 1024 px 4 harita 1,3 sn, Claude tarifi denendi |
| v0.33.0 Piksel Atölyesi | Tamam: sol menüde "Piksel" sayfası. Palet tabanlı piksel sanatı düzenleyici; belgeler `pixel/` altında kendiliğinden kaydedilir. Kalem, silgi, doldurma, çizgi, dikdörtgen, damlalık, kaydırma (kısayollarla); ayna, soğan kabuğu, çevirme, geri al / yinele. Hazır paletler (PICO-8, Sweetie 16, Endesga 32, Game Boy, siyah beyaz), renk düzenleme / ekleme / silme. "Claude ile palet". Kareler: ekle, çoğalt, sırala, sil; FPS ayarlı canlı önizleme. "Görselden": üretilen görsel ya da dosya sprite boyutuna indirilip palete çevrilir. Dışa aktarma `sprites/<ad>/`: sheet PNG (sıra/ızgara, 1-8×), Aseprite JSON, döngülü GIF, ayrı kareler | `tests/pixel.test.ts` (kodlama, düzeltme, çizim, renk, palet, sheet, JSON, GIF gidiş-dönüş, dosyalar, güvenlik); `tests/pixel.live.test.ts` Claude Code ile geçti; uygulamada gerçek fare sürüklemeleriyle karakter çizildi, 3 kare canlandırıldı, dışa aktarıldı; üretilmiş görsel içe aktarıldı; Claude paleti uygulanıp geri alındı |
| v0.34.0 Ortam Sesi | Tamam: Ses Stüdyosu'nda "Ortam Sesi" sekmesi. Yağmur, rüzgâr, ateş, deniz, dere, kuş, cırcır, mağara damlası, uğultu / makine ve gök gürültüsü katmanları uygulama içinde sentezlenir; kesintisiz döngü (sonu başına karışır). 8 hazır sahne; katman başına seviye, pan, yoğunluk, ton, genişlik, sessiz / yalnız / yeni varyasyon. Çalarken değişiklik kesintisiz geçişle duyulur; akış grafiği ve oynatma çizgisi. "Claude'a tarif et". Sahne bankası; WAV döngü (`audio/ambience`) ve mikse ekleme. Döner düğmeler: üzerinde el imleci, sürüklerken imleç gizli ve ekran kenarına takılmıyor (işaretçi kilidi, yalnız uygulamanın kendi sayfası için izinli), değer balonu, daha büyük ve gölgeli tasarım | `tests/ambience.test.ts` (düzeltme, tüm türler, dikişsiz döngü, sessiz/yalnız, önbellek, zarflar, hazır sahneler, WAV ve liste); `tests/ambience.live.test.ts` Claude Code ile geçti; uygulamada gerçek fare sürüklemeleriyle denendi, mikse eklendi, Claude 5 katmanlı sahne kurdu |
| v0.35.0 Düzenli arayüz | Tamam: sol menü gruplandı (Üretim, Stüdyolar, Tasarım ve Hikâye, Oyun ve Yayın); gruplar başlığından açılıp kapanır, kapalı grup sayfa sayısını ve içinde açık sayfa / çalışan iş varsa nokta gösterir. Menü yalnız simgeye daraltılabilir (alttaki düğme ya da Ctrl+B), seçimler hatırlanır; proje adı ve asset sayısı altta, üst çubukta grup › sayfa yolu. Proje Kitabı ve Oyun Tasarımı uzun formları açılır kapanır kartlara bölündü: simge, kısa açıklama, doluluk halkası, kapalıyken tek satır önizleme, ilgili alanlar yan yana, boş listelerde tek "ilk … ekle" düğmesi. Metin kutuları içerikle büyüyor. Hatlar sayfasındaki node listesinde arama ve açılır kapanır kategoriler | Tüm testler geçti; uygulamada (yalıtılmış klasör) menü grupları kapatılıp açıldı, dar görünüm denendi, Proje Kitabı ve Oyun Tasarımı kartları açılıp kapatıldı, node listesi kategorileri kapatıldı |
| v0.36.0 Komut paleti | Tamam: Ctrl+K (ya da üst çubuğun ortasındaki arama kutusu) her yere yazarak gider: sayfalar, sayfa içi sekmeler (Ses Stüdyosu: Miks, Ritim Makinesi, Efekt Lab, Ortam Sesi; Oyun Tasarımı, Proje Kitabı, Hikâye Odası, Yayın, Animasyon sekmeleri), Ayarlar bölümleri ve projedeki asset'ler (Kütüphane o asset'e süzülmüş açılır). Eylemler: yeni brief, Yapımcı aç / kapat, menüyü daralt, bu sayfanın yardımı, proje klasörünü aç. Arama hoşgörülü: Türkçe harf / aksan fark etmez, kelime sırası serbest, kısaltma çalışır ("sst" → Ses Stüdyosu), eşleşen harfler vurgulanır; son kullanılanlar üstte. Evren'de boş listelere açıklama ve "ilk … ekle" düğmesi; menüde açık sayfa şeridi artık her sayfada görünüyor | `tests/fuzzy.test.ts` (harf katlama, bitişik / kısaltma eşleşmesi, kelime sırası, vurgulama, puan sırası, ek kelimeler, sınır); uygulamada Ctrl+K ile açıldı, "ortam" yazıp Enter ile Ortam Sesi sekmesine, aynı sayfadayken Efekt Lab'a ve Ayarlar › MCP bölümüne gidildi |
| v0.37.0 Sürümlü ve çok dilli yardım | Tamam: belge sitesi her sürümün belgesini kendi adresinde tutar (0.19'dan itibaren, `…/v/0.30/tr/guide/install/`); sayfa başındaki listeden sürüm değişir, eski sürüm sayfası bunu söyler ve güncel sayfaya ve sürüm notlarına (artık sitenin parçası) bağlanır. Belgeler dört dilde: English, Türkçe, Español, 简体中文 (giriş, kurulum, ilk asset, kısayollar ve sorun giderme çevrildi; diğerleri çevrilene kadar İngilizce ve menüde EN işaretli). Adresler `.html` olmadan temiz; eski adresler aynı sayfaya yönlenir. Uygulamadaki Yardım düğmesi kurulu sürümün belgesini arayüz dilinde açar. Yeni Klavye kısayolları sayfası. Çeviri iş akışı: `<!-- source: özet -->` işareti, `--i18n-status`, başlıklarda `{#ingilizce-baglanti}` | `tests/docsSite.test.ts` (temiz adres, sabit başlık bağlantısı, Çince satır birleştirme, her dilde her sayfa, sürüm kopyası, çevrilmemiş sayfa notu, dil başına arama, eski adres yönlendirmesi, örnek eski sürüm şeridi, çeviri kaynak işareti ve başlık eşleşmesi, uygulamanın bağlandığı her sayfa ve başlık her dilde); site 18 sürüm × 4 dille kuruldu, sayfalar tarayıcıda denetlendi |
| v0.37.1 Türkçe rehber | Tamam: kalan 15 rehber sayfası Türkçeye çevrildi (Hatlar, Animasyon, Ses Stüdyosu, Doku Lab, Piksel Atölyesi, Blender ve diğer araçlar, Evren, Oyun tasarımı ve verisi, Hikâye Odası, Yayın, Unreal, ComfyUI, Ajanlar ve MCP, Ekip, Hesaplar ve gizlilik); düğme ve menü adları Türkçe arayüzle aynı. Geliştirici sayfaları (düğüm / MCP başvurusu, dosya biçimi, sürüm çıkarma) İngilizce kalır. Yardım sitesi GitHub'a gönderildi: kurulu 0.37'nin Yardım düğmesi artık canlı sitede doğru sayfayı açıyor | `tests/docsSite.test.ts` (her çevirinin kaynak işareti ve İngilizceyle aynı başlık bağlantıları); site her dilde kırık bağlantısız kuruldu |
| v0.38.0 VFX Laboratuvarı | Tamam: Stüdyolar → VFX Lab. Parçacık efektleri uygulamada bir simülasyondan çizilir ve Niagara için flipbook atlası olarak yazılır. 12 başlangıç (kıvılcım, patlama, alev, duman, büyü pırıltısı, iyileşme, şok dalgası, darbe, kan, zehir, portal, toz), Rastgele, Yeni tohum, Claude'a tarif et. Tek seferlik / kesintisiz döngü, ışık (toplamalı) / madde (saydam), Niagara şablonu, 4×4–8×8 ızgara, saydamlıklı ömür boyu renk, 23 düğme (yayım, hareket, görünüm). Canlı önizleme (oynat, duraklat, kare kare), atlas görünümü, koyu / dama / sahne arka planı. `vfx/<Ad>/T_<Ad>_Flipbook.png` ve ızgara JSON'u; adlar Unreal'a uygun ASCII. Unreal'a gönder: doku, flipbook malzeme örneği, Niagara sistemi ve sprite malzemesi. Efekt bankası. Rehber sayfası İngilizce ve Türkçe | `tests/vfxLab.test.ts` (görünür kareler, kenar taşmaması, söner, döngü kesintisiz, tohumla tekrar, kare dizilişi, toplamalı alfa, atlas sınırı, ayar düzeltme, rastgele efekt, dosya yazma, yalnız vfx/ altındaki atlasın gönderilmesi); arayüz geliştirme uygulamasında denendi, PNG yazıldı |
| v0.39.0 Diyalog haritası | Tamam: Oyun Verisi → Diyalog artık varsayılan olarak Harita (Liste satırları gösterir). Satırlar konuşmacıya göre renkli kartlar, seçenekler ve "sonra" oklar; başlangıç ve ulaşılamaz satırlar işaretli. Tutamaktan karta sürükle: bağla; boş yere bırak: yeni satır (aynı konuşmacı ve görev). Delete ok / kart siler. Yan panel: kimlik (oklar ve görevler izler), konuşmacı, metin, seçenekler, görev, olay. Otomatik düzen (çakışmasız), taşınan kart yerinde kalır. Dene / Buradan dene: konuşma balonlarıyla oynatma. Düzeltme: yeniden adlandırma okları koparmıyor, yapay zekâ güncellemesi kartın yerini koruyor | `tests/dialogueGraph.test.ts` (oklar, başlangıç, ulaşılamaz halka, çakışmasız yerleşim, kayıtlı konum, bağla / çöz / sil / yeniden adlandır, bırakınca yeni satır, oynatma, birleştirmede konum); arayüzde örnek konuşmayla denendi (seçme, yeniden adlandırma, sürükleyip satır açma, oynatma) |
| v0.40.0 Müzik Odası | Tamam: sol menüde Müzik Odası. Sekiz rol (Giriş, Ana menü, Keşif, Savaş, Boss savaşı, Gerilim, Zafer, Yenilgi) kendi tempo, ton, gama, düzenleme ve davuluyla başlar. Besteci akor, melodi, ostinato, bas ve davul yazar; sentez yaylılar, staccato, bakırlar, koro, piyano, arp, flüt, bas, epik davullar ve sinematik efektler (braam, yükselen, darbe, drone), salon yankısı. Ton, gama, akor yürüyüşü, akor hızı, uzunluk, melodi çalgısı, döngü / tek sefer, BPM, yoğunluk, melodi, salon, 10 katmanlı mikser (M / S). Partisyon: akorlar, bölümler, enerji, renkli notalar, davul şeridi, dalga, tıkla-çal, Boşluk. Kesintisiz döngü, −18 LUFS, tepe < −1 dBFS. Banka, “Bu temadan katmanlar” (Keşif / Gerilim / Savaş), Claude tarifi, WAV yaz, Unreal: döngülü SoundWave (SC_Music) ya da 2-4 döngüden “State” geçişli MetaSound | `tests/musicRoom.test.ts` (ayarlar, akor adları, tonda kalma, bas akor kökünde, kapanış, enerji, tema katmanları, belirlenimcilik, döngü dikişi, tepe, LUFS, solo, önbellekli yeniden karışım, yazma ve gönderme doğrulaması); katman LUFS ve spektrogramla dengelendi; arayüzde çalma, rol değiştirme, katman üretme ve WAV yazma denendi |
| v0.41.0 Arayüz Stüdyosu | Tamam: sol menüde Arayüz Stüdyosu. Altı hazır tema, Rastgele, Yeni ses varyasyonu, Claude tarifi. Görünüş: 7 renk + okunurluk denetimi, 5 biçim (Düz, Kabartma, Cam, Çerçeve, Piksel), köşe / kenarlık / kabartma / parıltı / gölge, önizleme yazı tipi. Hareket: geçiş eğrisi, süre, büyüme, yükselme, basma, gömülme, seçim işareti (parıltı, çerçeve, ok, alt çizgi), dalga. UI ses seti tek tınıdan (Cam, Ahşap, Dijital, Yumuşak, Metal, Retro): 12 olay (üzerine gelme, seçim kayması, tıklama, onay, geri, hata, aç, kapat, kaydırıcı, sekme, panel açılış / kapanış), her biri açık / kapalı, seviye, perde. Canlı menü dışa aktarılan dokularla: Yeni oyun, Devam et (hata + sallanma), Ayarlar (çalışan müzik / efekt kaydırıcıları, altyazı, zorluk), Çıkış penceresi; ok tuşları / Enter / Esc; Müzik Odası'ndan menü müziği. Tema bankası. Dosyalar: ui/<Ad>/ 9 dilimli PNG (2x), WAV, tema JSON. Unreal: UI dokuları + 9 dilimli fırçalar, SC_UI sesleri, Slate Widget Style (düğme / onay kutusu / kaydırıcı, sesler bağlı), Common UI düğme stili | `tests/uiStudio.test.ts` (tema düzeltme, okunurluk, doku boyutu, saydam köşe ve kenar, 9 dilim, durum farkı, piksel kenar, ses seviyeleri, yumuşak bitiş, belirlenimcilik, tını / uzunluk / perde, yazma, güvenli okuma, Unreal manifesti); arayüzde temalar, klavye gezinmesi, ayarlar, çıkış penceresi, hata sesi, menü müziği ve dosya yazma denendi. `tests/uiStudio.live.test.ts` geçici UE 5.8 projesinde 2/2 (UI dokuları, 9 dilimli fırçalar, SC_UI sesleri, düğme ve onay kutusu Slate stilleri, Common UI düğme stili) |
| v0.61.0 Harita Masası | Tamam: Tasarım ve Hikâye → Harita Masası. Arazi üret (tepeler, dağlar, ada, havza, ova, vadi) ya da içe aktar (16 bit yükseklik haritası; çizilmiş renkli harita renklerine ayrılıp su / ova / tepe / dağ / zirve ve bölgeye atanır). Fırçalar (yükselt, alçalt, yumuşat, düzle, pürüzlendir, geri al), deniz, yatağını oyan nehirler, çukurunu dolduran göller, Evren bölgeleriyle biyom boyası. Seviye aralıklı, hikâye aşamasıyla açılan, isteğe bağlı görünmez duvarlı alanlar; başlangıç, hikâye, NPC, görev, yerleşim, zindan, boss… noktaları ve **kırılma noktaları**. Aşama ve oyuncu seviyesine göre erişim; Denetim ulaşılamayan hikâye noktalarını, açılmayan aşamaları, su altı / uçurum noktalarını, seviye sıçramalarını listeler, hikâye yolunu süresiyle çizer. Hikâye haritada: perdeler, bölümler, karakterler ve görevler yapay zekâyla ya da otomatik yerleşir (önce önizleme), Hikâyeyi oynat yolu kamerayla yürür, kırılma noktasında aşama değişir. Unreal: AssetForge Editor Helper eklentisiyle (UE 5.8, derlenmiş) Landscape + boya katmanları, su, etiketli alan hacimleri, Target Point'ler, spline'lar, dünya haritası dokusu | `tests/worldMap.test.ts`, `tests/mapStory.test.ts`; `tests/map.live.test.ts` geçici UE 5.8 World Partition seviyesinde 4/4 (eksen ve yükseklik 1 m içinde, ikinci gönderimde güncelleme); uygulamada otomatik ve yapay zekâ (Claude Code) yerleşimi ve oynatma denendi |
| v0.62.0 Sahneli menü | Tamam: Arayüz Stüdyosu → Sahneli menü. Oyun Tasarımı'ndaki menü ekranlarının arkasında üç boyutlu bir set (hangar / gemi içi, kamp ateşi, taht salonu, yörünge ya da Harita Masası haritası; gündüz, gün batımı, gece); her ekranın kamera çekimi (ekran adından önerilir, konu menünün öbür üçte birinde), geçişler (uç, kay, dön, savur, karart, kes), bekleme hareketi, görüş açısı ve arka plan bulanıklığı; serbest kamerayla açı kaydı, tur, örnek menü ekranları. Unreal: her çekim için etiketli CineCameraActor (odak uzaklığı, diyafram, odak mesafesi); menü widget'ları düğmeye basınca SetViewTargetWithBlend ile ekranın kamerasına geçer, Oyna oyuncuya döner, oyun ilk menünün kamerasıyla açılır | `tests/menuScene.test.ts`; `tests/menuScene.live.test.ts` geçici UE 5.8 projesinde 3/3 (kamera konumu 1 cm, dönüş 0,2° içinde; ikinci gönderimde güncelleme ve silme; Blueprint grafiklerinde görüş karışımı, derleme temiz); beş set uygulamada ekran görüntüsüyle denendi |
| v1.0 | Sırada: kararlı sürüm (sürüm notu, belge sitesinin yayını, sertifika varsa imzalı kurulum) | |

Güncel hazırlık (tahmini): müzik 60 %, SFX 75 %, konuşma 55 %, statik prop 75 %, doku 55 %,
VFX 55 %, UI / 2D 65 %, dünya / seviye 65 %, oynanış 65 %, satışa hazırlık 90 %, ürünleşme 88 %, **genel ~81 %**.
Kalan büyük boşluklar: kod imzalama sertifikası (altyapı hazır), belge sitesinin yayını (depo itilince); UMG widget'larının
oyun verisine bağlanması (can çubuğu ↔ karakter) elle; iskeletli mesh / araç kurulumunun canlı Unreal testi.

---

## 2. Sürüm planı

Her sürüm tek bir hedefe odaklanır ve bir **bitti ölçütü** vardır. Ölçütler gerçek bir projede
(Kırılma_Proto) canlı denenir. Tarihler tek geliştirici için tahmindir.

### v0.7.0 — Oyuna gerçekten hazır 3D (Aralık 2026)

- Statik mesh LOD'ları (UE LOD grupları veya Blender decimate zinciri)
- Collision: basit kutu/kapsül, convex decomposition (UCX) veya UE auto-convex, türe göre kural
- Nanite seçeneği (Proje Kitabı'nda kategori kuralı)
- AssetForge'un kendi master materyalleri: `M_AF_Opaque`, `M_AF_Masked`, `M_AF_Emissive`,
  `M_AF_Character`; Python ile kurulur, MI her mesh'e (iskelet dahil) atanır
- Tam PBR seti: albedo'dan normal / roughness / AO / height (ComfyUI workflow veya yerel algoritma),
  ORM paketleme
- Pivot / origin düzeltme (tabana oturt), gerçek ölçek kontrolü
- Mesh kalite ölçümü: UV çakışması, texel density, non-manifold, açık kenar → QA puanına girer
- Uygulama içi GLB önizleyici (three.js): döndür, wireframe, doku kanalları, **Kabul / Reddet**

**Bitti ölçütü:** 10 prop'luk liste tek tıkla UE'ye girer; her biri LOD'lu, collision'lı, materyali
atanmış, sahneye sürüklenince düzgün durur ve içinden geçilmez.

### v0.8.0 — Ses ve müzik stüdyosu (Ocak 2027)

- **Müzik hattı:** ACE-Step (yerel, ComfyUI hazır workflow), ElevenLabs Music, Stable Audio
  seçenekleri. Müzik özelliği: BPM, ton, süre, ruh hali, enstrüman, döngülü mü
- Döngü noktası bulma + crossfade, BPM / ton ölçümü, LUFS normalizasyonu (müzik, SFX, diyalog için
  ayrı hedefler)
- **Uyarlanabilir müzik:** yoğunluk katmanları (keşif / gerilim / savaş) → MetaSound + `Intensity`
  parametresi
- SFX varyant setleri (ör. 6 ayak sesi) → MetaSound random / Sound Cue, pitch-volume rastgeleliği
- UE ses altyapısı: Sound Class, Submix, Attenuation, Concurrency hazır ayarları
- Ambiyans katmanları ve UI ses paketi (tık, onay, hata, açılış)
- **Karakter sesi:** Proje Kitabı'nda karakter başına sabit ses (TTS sesi / klon), diyalog
  DataTable'ı, altyazı, isteğe bağlı lip-sync verisi

**Bitti ölçütü:** "Karanlık orman bölümü" tarifinden 3 katmanlı uyarlanabilir müzik + 20 SFX + 10
diyalog satırı üretilir, UE'de bir test sahnesinde doğru seviyede çalar.

### v0.9.0 — Hız ve ölçek (Şubat 2027)

- Bağımsız hat adımları aynı anda (3D bir sunucuda, ses diğerinde)
- **Toplu üretim:** tüm asset listesi tek seferde; önce maliyet ve süre tahmini, bütçe tavanı
- Aday üretimi: her asset için N varyant → QA ve görsel inceleme en iyisini seçer
- Önbellek: aynı prompt + seed tekrar üretilmez
- Hazır ComfyUI workflow paketi: TRELLIS.2, Hunyuan3D, Flux/SDXL doku, PBR haritaları, ACE-Step,
  Stable Audio; tek tıkla kurulum
- İlk açılış sihirbazı (anahtarlar, Blender, UE, ComfyUI tespiti)

**Bitti ölçütü:** 50 asset'lik liste, gece boyunca gözetimsiz üretilir; sabah özet raporu ve
reddedilenlerin listesi hazırdır.

### v0.10.0 — VFX, UI ve 2D (Mart 2027)

- Flipbook dizisi üretimi (video modeli veya kare kare) → atlas doku
- **Niagara şablonları** Python ile kurulur: ateş, duman, kıvılcım, çarpma, büyü, toz, yağmur;
  parçacık materyalleri dahil
- Yeni asset türleri: `icon`, `ui`, `sprite`, `tileset`
- Eşya ikonları: 3D modelden Blender'da otomatik render (tutarlı ışık ve açı)
- HUD öğeleri, 9-slice butonlar, font önerisi; Tasarım sayfasındaki ekranlardan **UMG widget** kurulumu
- 2D oyunlar için sprite sheet, tileset, Paper2D içe aktarma

**Bitti ölçütü:** Tasarım sayfasındaki ana menü + HUD ekranı UE'de çalışan bir UMG widget olarak
açılır; 5 Niagara efekti sahnede oynar.

### v0.11.0 — Dünya ve evren üretici (Nisan 2027)

- **Evren Kitabı:** fraksiyonlar, bölgeler, biyomlar, eşyalar, karakterler bir grafikte. Grafikten
  otomatik asset listesi ("bu biyomda hangi kayalar, ağaçlar, sesler, müzikler var?")
- Modüler kit üretimi: grid'e oturan duvar / zemin / kapı / pencere / merdiven (2 m / 4 m modül)
- Foliage seti: ağaç, çalı, kaya, LOD + rüzgâr + impostor
- Arazi: heightmap + katmanlı landscape materyali, biyoma göre
- Gökyüzü / HDRI, decal'ler, ışık ön ayarları
- UE'de seviye kurulumu: PCG grafiğiyle dağıtım, metinden blockout

**Bitti ölçütü:** "Çöl kasabası" tarifinden 1 km² oynanabilir bir harita: arazi, 15 modüler bina
parçası, dağıtılmış foliage, gökyüzü ve ambiyans.

### v0.12.0 — Oynanış iskeleti (Mayıs 2027)

- Tür başlangıç şablonları: üçüncü şahıs aksiyon, FPS, top-down, hayatta kalma, yarış (araç rigi ile)
- Üretilen DataTable'lar: eşyalar, düşman istatistikleri, diyalog, görevler
- Blueprint şablonları: toplanabilir eşya, kapı, etkileşim, düşman AI (Behavior Tree), sağlık / hasar
- Tasarım sayfası (döngüler, hikâye) → UE proje iskeleti
- Agent Skills ile Unreal tarafında ajan destekli kurulum

**Bitti ölçütü:** Tarif → 15 dakikalık oynanabilir **dikey dilim** (bir bölge, bir görev, iki düşman
türü, müzik, UI).

### v0.13.0 — Satışa hazır (Haziran 2027)

- **Köken ve lisans defteri:** her asset için servis, model, model lisansı, prompt, seed, tarih,
  ücretli plan bilgisi
- "Ticari mod": ticari kullanımı kısıtlayan model ve servisleri hatta engeller ya da uyarır
- Steam AI içerik beyanı raporu (hangi içerik AI ile üretildi, nasıl denetlendi)
- Fab / asset paketi dışa aktarıcı: temiz UE projesi, önizleme render'ları, turntable videosu,
  dokümantasyon, AI etiketi
- Tanıtım asset'leri: kapsül görselleri, ekran görüntüsü, Sequencer ile fragman çekimleri

**Bitti ölçütü:** Bir paket ve bir oyun derlemesi, lisans raporu ve AI beyan metniyle birlikte
mağazaya yüklemeye hazır çıkar.

### v0.14.0 → v1.0.0 — Beta ve kararlı sürüm (Temmuz–Ağustos 2027)

- İngilizce arayüz, imzalı kurulum, otomatik güncelleme, belge sitesi
- Proje dosya biçimi ve MCP API dondurulur, 0.x projelerinden yükseltme yolu
- 1.x: yerel Unreal Editor eklentisi, Godot / Unity dışa aktarımı, Linux / macOS araştırması

---

## 3. Satış için önemli uyarılar

- **Model lisansları farklı.** Bazı açık modeller ticari kullanımı ya da belirli bölgeleri kısıtlar
  (ör. Hunyuan3D topluluk lisansının bölge sınırları var). Ücretsiz servis planları çoğu zaman ticari
  hak vermez ya da atıf ister. Her modelin güncel lisansı v0.13'teki defterde tutulmalı ve
  kullanmadan önce kontrol edilmeli.
- **Steam**, AI ile üretilmiş içerik için yayın formunda beyan istiyor. **Fab**, AI ile yapılmış
  ürünlerin etiketlenmesini istiyor. Defter bu beyanları kolaylaştırır.
- Ses klonlamada gerçek bir kişinin sesi yalnızca izinle kullanılmalı.

---

## 4. Çalışma şekli

- Her sürüm ayrı bir dalda (`feat/v0.7-game-ready-3d` gibi) geliştirilir; `npm run check` geçmeden
  birleştirilmez.
- Her sürüm sonunda CHANGELOG, `ROADMAP.md` ve bu dosyadaki puan tablosu güncellenir.
- Bitti ölçütü Kırılma_Proto'da canlı denenir, sonuç bu dosyaya not edilir.
