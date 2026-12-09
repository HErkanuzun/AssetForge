<!-- source: b8996f25f6 (guide/animation.md) -->
# Animasyon

AssetForge, ekran kartınızda yerel olarak çalışan **NVIDIA Kimodo** ile metinden insan hareketi üretir ve klip
setlerini eksiksiz Unreal animasyon sistemlerine dönüştürür.

## Kimodo'yu kurun {#set-up-kimodo}

**Animasyon**'u açın. Kimodo kurulana kadar iki sekmenin de üstündeki şerit bunu söyler; şeritteki
**Kimodo'yu kur**'a basın. **NVIDIA Kimodo** kutusu bir şey indirmeden önce bu bilgisayarı denetler:

- **Ekran kartı:** Kimodo CUDA'lı bir NVIDIA kartı ister (kutu kartın adını ve belleğini gösterir).
- **Disk:** kurulum yaklaşık 25 GB tutar. Kurulum klasörünün sürücüsünde 30 GB'tan az boş yer varsa bir düğme
  klasörü en çok boş yeri olan sürücüye tek tıkla taşır (örneğin *D: diskine kur*).
- **Hugging Face:** Kimodo bir Llama-3 metin kodlayıcısı kullanır; bu yüzden Llama-3 lisansı bir kez kabul
  edilmiş bir Hugging Face anahtarı ister. **Bağla** anahtar sayfasını, **Lisans** lisans sayfasını açar.
- **Blender:** üretilen hareket Unreal için Blender'da FBX'e çevrilir.

Sonra **Kimodo'yu kur**'a basın. Tek düğme Python ve PyTorch'u, NVIDIA'nın Kimodo deposunu ve bağımlılıklarını
kurar, Hugging Face erişimini denetler ve servisi açar; çıktı aşağıda görünür ve bağlantınıza göre 15–40 dakika
sürer. Büyük indirmeler Hugging Face anahtarını beklemez: anahtar yoksa kurulum son adımda durur ve ne yapılacağını
söyler. Kurulum herhangi bir nedenle durursa aynı düğme **Kuruluma devam et** olur ve kaldığı yerden sürdürür.
Tek tek adımlar ileri kullanım için düğmenin altında durur; WSL2 + Docker yolunda (Ayarlar → Animasyon) onları
sırayla kurarsınız.

Kimodo kurulmadan hiçbir şey kuyruğa girmez. Kurulduktan sonra **Başlat**'a basmanız gerekmez: üretim servisi
kendisi açar ve hazır olmasını bekler (ilk açılışta modeller iner, birkaç dakika sürebilir).

## Tek klipler {#single-clips}

Bir karakter seçin (iskeleti olan bir karakter asset'i), ardından **Yeni klip**: hareketi anlatın, kök hareketi
için **Döngü**, **Yerinde** ya da **Ham** seçin ve **Üret**'e basın. **Claude ile segmentlere çevir** daha uzun
bir eylemi 2-10 saniyelik parçalara böler. Klipler Kimodo'nun iskeletinde yapılır, Blender'da kök hareketiyle
UE5 Manny kemik adlarına çevrilir ve Unreal'da karakterinize yeniden hedeflenir.

## Animasyon sistemleri {#animation-systems}

**Sistemler** sekmesi eksiksiz, birbirine uyumlu klip setleri kurar:

| Sistem | Unreal'da elinize geçen |
|---|---|
| Tek Klip | Bir Anim Sequence |
| Aksiyon Montajı | Bekleme pozunda başlayıp biten eylemler |
| Hız Blend Space (1D) | Ölçülmüş klip hızlarıyla hız karışımı |
| Yön × Hız Blend Space (2D) | Yön × hız |
| Zıplama Durum Makinesi | Pozları eşleşen başlangıç → döngü → iniş |
| Nişan Ofseti | Model uzayında eklemeli pozlar |
| Motion Matching | 26 kliplik bir dans kartı, bir Pose Search Schema (yörünge + ayaklar / pelvis) ve doldurulmuş bir Pose Search Database |

İş akışı: **1. Sistem seç** (her kart ne olduğunu, ne zaman kullanılacağını, profesyonellerin nasıl yaptığını,
AssetForge'un neyi otomatikleştirdiğini ve sınırlarını anlatır). **2. Uyarla**: bir tarz konusu verin ("yorgun
bir asker") ve isterseniz hızları, istemleri ve klipleri karakterinize göre ayarlamak için **AI ile uyarla**'ya
basın. **3. Üret**: klipler poz eşleştirme sırasıyla üretilir (önce bekleme ve döngüler, sonra geçişler).
**4. Unreal'da kur**.

## Klipleri kullanılabilir yapan şeyler {#what-makes-the-clips-usable}

- **Dikişsiz döngüler**, Kimodo'nun ayak temaslarıyla sol ayak basışından sol ayak basışına kesilir; kalan ek
  hatası klibe yayılır.
- **Ölçülmüş hareket:** gerçek hız, yön ve dönüş hızı ölçülür ve Blend Space'e yazılır; karışım için sol/sağ ayak
  senkron işaretleri eklenir.
- **Poz eşleşmeli geçişler:** başlama, durma, dönüş ve pivot klipleri, kare kare bir kök yolu boyunca ilk ve son
  kareleri komşu klibin pozuna kilitlenerek üretilir.
- **Kalite denetimi:** ayak kayması, zemine girme, titreme, hız ve yön. Başarısız olan klip yeni bir tohumla
  yeniden üretilir.

Yapımcı ve MCP istemcileri de bunların hepsini yapabilir (`create_anim_system`, `produce_anim_system`,
`build_anim_system`); bkz. [MCP araçları](../reference/mcp.md).
