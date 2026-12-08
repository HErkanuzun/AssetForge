<div align="center">

<a href="https://github.com/HErkanuzun/AssetForge/releases/latest"><img src="docs/screenshots/tr/banner.png" alt="AssetForge: oyununun neye ihtiyacı olduğunu anlat, gerisini AssetForge üretsin" width="100%" /></a>

<br />

[![Tarayıcıda aç](https://img.shields.io/badge/Taray%C4%B1c%C4%B1da-a%C3%A7-ff9a5c?style=for-the-badge&logo=googlechrome&logoColor=white)](https://herkanuzun.github.io/AssetForge/app/) [![Windows için indir](https://img.shields.io/badge/%C4%B0ndir-Windows%20kurulum-ff6a3d?style=for-the-badge&logo=windows)](https://github.com/HErkanuzun/AssetForge/releases/latest) [![Belgeler](https://img.shields.io/badge/Belgeler-rehber%20ve%20ba%C5%9Fvuru-2f2f2f?style=for-the-badge&logo=readthedocs)](https://herkanuzun.github.io/AssetForge/tr/) [![Yenilikler](https://img.shields.io/badge/Yenilikler-s%C3%BCr%C3%BCm%20notlar%C4%B1-8a2be2?style=for-the-badge)](CHANGELOG.md)

[![Lisans: AGPL-3.0](https://img.shields.io/badge/lisans-AGPL--3.0-blue)](LICENSE)
![Platform](https://img.shields.io/badge/platform-Windows%2010%2F11-0078d4)
![Unreal Engine](https://img.shields.io/badge/Unreal%20Engine-5.x-313131?logo=unrealengine)
![Electron](https://img.shields.io/badge/Electron-React%20%2B%20TypeScript-47848f?logo=electron)
![MCP](https://img.shields.io/badge/MCP-sunucu%20%2B%20istemci-8a2be2)
![Sürüm](https://img.shields.io/badge/s%C3%BCr%C3%BCm-0.59.1%20alpha-orange)
![1.0 yolu](https://img.shields.io/badge/1.0%20yolunda-%2589-2ea44f)

[English](README.md) · **Türkçe** · [Español](README.es.md) · [简体中文](README.zh-CN.md)

</div>

---

**AssetForge**, Windows için ücretsiz ve açık kaynaklı, **yapay zekâ destekli bir oyun üretim stüdyosudur**. Oyununun neye ihtiyacı olduğunu sade bir dille anlatırsın. AssetForge bunu bir plana çevirir, her parçayı seçtiğin araçlarla üretir (bulut servisleri, yerel modeller ya da uygulamanın içindeki stüdyolar), her sonucu projenin stiline ve bütçelerine göre denetler ve **oyuna hazır halde Unreal Engine 5'e** teslim eder.

<table>
<tr>
<td align="center" width="20%"><h3>17</h3>stüdyo ve çalışma alanı</td>
<td align="center" width="20%"><h3>27</h3>hazır üretim hattı</td>
<td align="center" width="20%"><h3>Her LLM</h3>Claude, OpenAI uyumlu, yerel ya da Claude Code / Codex aboneliğin</td>
<td align="center" width="20%"><h3>MCP</h3>Claude Code ya da herhangi bir ajanla yönet</td>
<td align="center" width="20%"><h3>1.300+</h3>otomatik test, canlı Unreal denetimi</td>
</tr>
</table>

## İçindekiler

[Nasıl çalışır](#nasıl-çalışır) · [Tur](#stüdyoda-bir-tur) · [Neler üretebilirsin](#neler-üretebilirsin) · [Yenilikler](#yenilikler) · [Neredeyiz](#neredeyiz) · [Yol haritası](#yol-haritası) · [Kurulum](#indirme-ve-kurulum) · [Derleme](#kaynaktan-derleme) · [SSS](#sss) · [Lisans](#lisans)

## Nasıl çalışır

```mermaid
flowchart LR
  A["Anlat<br/>Atölye sohbeti, bir görsel,<br/>bir tablo ya da GDD'n"] --> B["Planla<br/>Proje Kitabı, üretim kiti,<br/>servise özel promptlar"]
  B --> C["Üret<br/>Meshy · ComfyUI · ElevenLabs · Kimodo<br/>ya da uygulama içi stüdyolar"]
  C --> D{"Denetle<br/>teknik + yapay zekâ ile görsel,<br/>ses ve hareket ölçümleri"}
  D -- "eşiğin altında:<br/>daha iyi prompt, yeniden dene" --> B
  D -- geçti --> E["Teslim et<br/>Blender temizliği, LOD,<br/>Unreal Engine 5'e aktarım"]
```

AssetForge **araçlardan bağımsızdır**: her üretici değiştirilebilir bir bağlantıdır. Aynı proje bugün bir bulut servisini, yarın yerel bir modeli kullanabilir. Neyin hangi araçla yapıldığını kaydeder, her sonucu puanlar ve araçları *senin* projende ne kadar iyi iş çıkardıklarına göre sıralar.

## Stüdyoda bir tur

### Atölye: anlat, fabrika üretsin

"Çölde giden paslı bir pikap" yaz. Yapay zekâ yönetmen birkaç tıklanabilir soru sorar (tempo, zemin, stil, palet, poligon bütçesi) ve bir **üretim kiti** hazırlar: model, motor sesi, kapı ve çarpışma sesleri, toz VFX'i, hasar varyantları ve animasyonlar. Tek tıkla hepsi kuyruğa girer.

Elinde oyun mu var? **Oyununu tanıt**, 4–10 görselinden oyunun tasarım dilini öğrenir; yeni karakter, efekt, ses ve müzik o tarzda üretilir. Sıfırdan başlıyorsan tasarım dilini birkaç seçimle kurarsın. Her şeyi tek seferde mi yazdın? **Otomatik**'e geç: yönetmen eksikleri doldurur ve kiti soru sormadan kurar.

<img src="docs/screenshots/tr/home.webp" alt="AssetForge Atölye: bir oyun asset'ini anlat, yapay zekâ fabrikası bütün seti üretsin" width="100%" />

### Üretim kuyruğu: her adım bir zaman çizelgesinde

Her iş adım adım bir zaman çizelgesi olarak görünür: durum, süre, deneme sayısı, çıktılar ve maliyet. Kalite kontrolden geçemeyen işler nedenini gösterir; kuyrukta arama, süzme ve sıralama var. Resim içinde resim penceresi, başka bir yerde çalışırken süren işi gözünün önünde tutar.

<img src="docs/screenshots/tr/jobs.webp" alt="Her yapay zekâ üretim işi için adım zaman çizelgesi olan üretim kuyruğu" width="100%" />

### Stüdyolar: uygulamanın içinde üret

Pek çok içerik **uygulamanın kendisinde** üretilir, prosedürel olarak ya da yapay zekâyla, ve tek tıkla Unreal'a gider.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/tr/pixel.webp" alt="Piksel Atölyesi: animasyon zaman çizelgesi ve etiketleri olan piksel sanatı editörü" /><br /><b>Piksel Atölyesi</b><br /><sub>Paletler, dama ve gölgelendirme fırçaları, pixel-perfect çizgi, kontur, kare süreleri ve etiketlerle sprite ve animasyon. Sprite sheet, Aseprite JSON ve GIF olarak dışa aktarır.</sub></td>
<td width="50%"><img src="docs/screenshots/tr/pixel-ai.webp" alt="Yapay zekâ ile sprite: Claude piksel piksel çizer ya da görsel modeli pikselleştirilir" /><br /><b>Yapay zekâ ile sprite</b><br /><sub>Claude ızgarayı senin paletinle piksel piksel çizer ve canlandırır (bekleme, yürüme, saldırı…) ya da bir görsel modelinin resmi dithering ve kontur teknikleriyle pikselleştirilir.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/tr/texture.webp" alt="Doku Laboratuvarı: 3D önizlemeli dikişsiz PBR dokular" /><br /><b>Doku Lab</b><br /><sub>Ayarlardan dikişsiz PBR dokular (tuğla, taş, ahşap, kum, metal…), 3D önizleme ve Unreal için haritalar.</sub></td>
<td><img src="docs/screenshots/tr/vfx.webp" alt="VFX Laboratuvarı: Niagara için flipbook atlasına dönüşen parçacık efektleri" /><br /><b>VFX Lab</b><br /><sub>Ateş, duman, kıvılcım, büyü ve daha fazlası dikişsiz flipbook atlası olarak; tek tıkla Unreal'da doku, materyal ve Niagara sistemi.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/tr/music.webp" alt="Müzik Odası: uygulamada bestelenen uyarlanabilir oyun müziği" /><br /><b>Müzik Odası</b><br /><sub>Menü, keşif, savaş, boss ve zafer müzikleri uygulamada bestelenir; dikişsiz döngüler ve uyarlanabilir katmanlar Unreal'a tek bir MetaSound olarak gider.</sub></td>
<td><img src="docs/screenshots/tr/uistudio.webp" alt="Arayüz Stüdyosu: canlı menü önizlemeli oyun arayüzü teması" /><br /><b>Arayüz Stüdyosu</b><br /><sub>Eksiksiz bir oyun arayüzü teması: renkler, 9-slice düğme ve paneller, hareket, uyumlu bir arayüz ses seti ve oynanabilir canlı bir menü.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/tr/beatmaker.webp" alt="Ritim Makinesi: davul ve melodili adım sıralayıcı" /><br /><b>Ritim Makinesi</b><br /><sub>Yerleşik davul ve synth'lerle adım sıralayıcı, gamı kilitli melodi ve Claude önerileri; döngüler doğrudan miksa gider.</sub></td>
<td><img src="docs/screenshots/tr/sfxlab.webp" alt="Efekt Lab: ayarlardan retro oyun ses efektleri" /><br /><b>Efekt Lab</b><br /><sub>Ayarlardan retro oyun ses efektleri: her kategori için tek tık (para, lazer, zıplama, vuruş…), varyasyon setleri ve ses bankası.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/tr/ambience.webp" alt="Ortam Sesi: katmanlı, dikişsiz arka plan döngüleri" /><br /><b>Ortam Sesi</b><br /><sub>Katmanlı, dikişsiz arka plan döngüleri (yağmur, rüzgâr, ateş, kuşlar, okyanus, uğultu…); WAV olarak yazılır ya da miksa eklenir.</sub></td>
<td><img src="docs/screenshots/tr/sound.webp" alt="Ses Stüdyosu: çok kanallı mikser" /><br /><b>Ses Stüdyosu</b><br /><sub>Müzik, ortam, efekt ve ses için çok kanallı mikser; hedef ses seviyesinde WAV dışa aktarma.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/tr/anim.webp" alt="Animasyon Stüdyosu: blend space, montaj ve motion matching" /><br /><b>Animasyon Stüdyosu</b><br /><sub>NVIDIA Kimodo ile metinden hareket ve Unreal'da kurulan bütün animasyon sistemleri: Blend Space, Montage, Aim Offset, zıplama durum makinesi ve Motion Matching.</sub></td>
<td><img src="docs/screenshots/tr/pipeline.webp" alt="Düğüm tabanlı hat editörü" /><br /><b>Hatlar</b><br /><sub>27 hazır hatlı düğüm editörü; her adım bir bulut servisi, bir ComfyUI workflow'u, bir Gradio uygulaması ya da düz bir HTTP API'si olabilir.</sub></td>
</tr>
</table>

### Tasarım, hikâye ve kalite

<table>
<tr>
<td width="50%"><img src="docs/screenshots/tr/design.webp" alt="Oyun Tasarımı: öncül, sütunlar, mekanikler ve oyun döngüleri" /><br /><b>Oyun Tasarımı</b><br /><sub>Öncül, tasarım sütunları, mekanikler, oyun döngüleri, hikâye perdeleri, karakterler ve arayüz ekranları; tür başlangıç şablonları ve GDD dışa aktarma.</sub></td>
<td width="50%"><img src="docs/screenshots/tr/story.webp" alt="Hikâye Odası mantar panosu: kartlar ve kırmızı ip" /><br /><b>Hikâye Odası</b><br /><sub>Yapay zekâyla yazılan bölümler, kartlar ve kırmızı ipli bir mantar pano, hikâye döngüleri (Kahramanın Yolculuğu, Kishōtenketsu…).</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/tr/gamedata.webp" alt="Dallanan satırlı diyalog haritası" /><br /><b>Oyun Verisi ve diyalog haritası</b><br /><sub>Eşyalar, düşmanlar, görevler ve kart-ok olarak dallanan diyaloglar, oynatarak deneme; Unreal'a Data Asset ve String Table olarak gider.</sub></td>
<td><img src="docs/screenshots/tr/quality.webp" alt="Üretim türüne göre kalite ayarları" /><br /><b>Kalite kontrol</b><br /><sub>Üretim türüne göre kurallar, model karnesi ve yetenek haritası: neyin yeniden deneneceği, ne zaman durulacağı ve hangi aracın en iyi iş çıkardığı.</sub></td>
</tr>
</table>

### Yeni görünüm

0.52 sürümüyle duyurular ve planlarla pencereyi dolduran bir giriş ekranı, geniş ve 21:9 ekranlar için içeriğe göre boyutlanan bir yerleşim ve kuyrukta adım zaman çizelgeleri geldi. Yerel çalışmak için hesap şart değil; anahtarların ve dosyaların bilgisayarında kalır.

<img src="docs/screenshots/tr/signin.webp" alt="Duyurular ve üyelik planlarıyla AssetForge giriş ekranı" width="100%" />

## Neler üretebilirsin

| İçerik | Ne ile | Unreal'a nasıl gider |
|---|---|---|
| 3D nesneler, yapılar, modüler kitler | Meshy, ComfyUI (TRELLIS.2, Hunyuan3D…), Blender temizliği | %50/25/10 LOD'lu statik mesh, materyal, çarpışma |
| Karakterler ve yaratıklar | Meshy rig, UE5 Manny/Quinn adlandırması | Skeletal mesh, IK Rig ve retargeter |
| Araçlar | Blender'da montaj rig'i (parçalar, soketler, hasar) | Unreal'da süren araç kurulumu (canlı editör testi bekliyor) |
| Arazi ve yerleştirme | Yükseklik haritası, katman maskeleri, bölge kuralları | Landscape ve yerleştirilmiş bitki örtüsü |
| Dokular | Doku Lab, ComfyUI, OpenAI uyumlu görsel API'leri | PBR materyal örnekleri |
| Sprite, piksel sanatı, tileset, simge | Piksel Atölyesi (Claude ya da görsel modeli + pikselleştirme), 2D düğümler | Doku, flipbook, sprite sheet |
| VFX | VFX Lab, flipbook düğümleri | Doku + flipbook materyal + Niagara sistemi |
| Ses efektleri ve motor sesi | ElevenLabs, Efekt Lab | Ses dalgaları ve devir katmanlı MetaSound |
| Müzik ve ortam sesi | Müzik Odası, Ritim Makinesi, Ortam Sesi, ACE-Step | Dikişsiz döngüler ve uyarlanabilir MetaSound |
| Oyun arayüzü | Arayüz Stüdyosu | Doku, arayüz sesleri ve Slate stilleri |
| Animasyon | NVIDIA Kimodo, animasyon sistemleri | Klip, Blend Space, Montage, Pose Search veritabanı |
| Oyun verisi, hikâye, diyalog | Oyun Tasarımı, Hikâye Odası, Oyun Verisi | Data Asset, String Table, oynanış şablonları |
| Yayın | Mağaza görselleri, fragman, satış paketi, lisans defteri | Oyun derlemesi, mağaza ekran görüntüleri, Sequencer fragmanı |

### Bağlantılar

| Adım | Servis | Çıktı |
|---|---|---|
| Prompt motoru, sanat yönetimi, görsel kalite kontrol | Claude ya da OpenAI uyumlu / yerel her LLM (Ollama, LM Studio, vLLM, OpenRouter) ya da anahtarsız Claude Code / Codex | Proje Kitabı'na uygun, servise özel promptlar |
| Metin/görselden 3D, yeniden dokulama, rig | Meshy | GLB/FBX modeller, PBR dokular, UE5 Manny uyumlu rig |
| Metinden hareket | NVIDIA Kimodo (yerel, CUDA) | Döngülü, root motion'lı animasyon klipleri |
| Ses efektleri ve dinamik motor sesi | ElevenLabs | SFX ve MetaSound'a bağlı devir katmanları |
| Görsel, doku, 3D, ses ve hareket | ComfyUI (her workflow: TRELLIS.2, ACE-Step gibi ücretsiz yerel modeller ya da Comfy hesabıyla Meshy, Tripo, Rodin, ElevenLabs gibi partner düğümleri) | Dokular, sprite'lar, görselden 3D model, müzik, hareket klipleri |
| Temizlik ve LOD | Blender (arka planda) | Ölçeklenmiş, sadeleştirilmiş, isimlendirilmiş FBX + %50/25/10 LOD |
| İçe aktarma | Unreal Engine 5 Python Remote Execution ve MCP | Doğru klasörlere asset, materyal örnekleri, Blend Space, Montage, Pose Search veritabanı |

Her adım değiştirilebilir: OpenAI uyumlu bir uç nokta, git deposundan kurulan özel bir arka uç, bir Gradio uygulaması, herhangi bir ComfyUI workflow'u ya da düz bir HTTP API'si yerleşik servisin yerini alabilir.

### Öne çıkanlar

- **Yapımcı asistanı (Ctrl+J):** 20'den fazla araçla uygulama içi asistan. Asset yazar, hat çalıştırır, önizlemeleri inceler, Unreal'da Python çalıştırır. Para harcayan ya da geri alınamayan işlemler her zaman önce sorar.
- **MCP sunucusu ve istemcisi:** `http://127.0.0.1:9560/mcp` adresindeki token korumalı [Model Context Protocol](https://modelcontextprotocol.io) sunucusu sayesinde Claude Code, Claude Desktop ya da herhangi bir MCP istemcisi hattını yönetebilir; dış MCP sunucuları (Blender, Unreal, dosya sistemi…) araç olarak eklenir.
- **Proje Kitabı:** sanat yönü, palet, malzemeler, kategori kuralları ve teknik bütçeler; GDD ya da evren el kitabı PDF'lerinden otomatik doldurulur.
- **Dikişsiz animasyon:** ayak basışından ayak basışına kesilen döngüler (Unreal'da ölçülen dikiş hatası 0.00°), poz eşli geçişler ve Blend Space için ölçülen hızlar.
- **Unreal düzeni:** asset başına bir klasör, toparlama, Unreal'da bulma ve arama, koleksiyonlar ve AssetForge üst verisi.
- **Mobil hedef:** dokunmaya uygun arayüz, mobil sesler ve Google Play / App Store mağaza görselleri.
- **Ekip ve tarayıcı:** aynı uygulamayı tarayıcıda aç, düzenleyici ya da izleyici davet et; yalnız sunucu olarak da çalışabilir. Projelerin bulut yedeği isteğe bağlıdır.
- **Komut paleti (Ctrl+K)**, gruplu ve daraltılabilir menü, Türkçe ve İngilizce arayüz, dört dilde belgeler.

## Yenilikler

| Sürüm | Öne çıkanlar |
|---|---|
| **0.58** | **Ücretsiz dene:** hesapsız her sayfa ve stüdyo açık, 10 ücretsiz yapay zekâ isteği ya da üretim; sonra sınırsız kullanım için ücretsiz hesap. Web sürümü de bütün stüdyoları gösteriyor |
| **0.57** | **Tarayıcıda AssetForge:** GitHub Pages'te bir giriş sayfası ve web sürümü (kurulum yok, her cihazda, hesapsız denenir); **Masaüstünde üret** web'deki işi bilgisayarına gönderir, o da projeyi indirip dosyaları oraya kaydeder |
| **0.56** | **Hesapsız kullan:** **Hesapsız devam et** ile her özellik açık; dört isteğe bağlı ilk giriş sorusu; kapatılabilen anonim kurulum sayımı; hesabın projeleri yedeklediğini hatırlatan nazik bir öneri; yöneticiye kurulum ve yanıt özeti |
| **0.55** | **Unreal'ı denetle:** asset'lerin açık Unreal projesinde yerinde mi, taşınmış mı, eksik mi, kalıntı mı olduğunu gör ve onlara git; Sevimli / yaşam simülasyonu tür profili; en dar pencerede de okunur yerleşim; Electron 45.6.1 ve sabit commit'lere kilitli CI eylemleri |
| **0.54** | **Oyununun tasarım dili:** oyunundan 4–10 görsel yükle (ya da sıfırdan başla), yeni her şey onun tarzında üretilsin; türe göre doğru bütçeler ve temel animasyon / ses setleri; her asset türü için soru listesi; **Konuşarak** ya da **Otomatik** üretim |
| **0.53** | **Yapay zekâlı Piksel Atölyesi:** Claude ya da görsel modeliyle sprite ve animasyon, pikselleştirme teknikleri (dithering, kontur, kırıntı temizliği), piksel yoğunluğu ön ayarları ve Tuval boyutlandırma, kare süreleri ve etiketler, Hareket üreteci |
| **0.52** | Duyuru ve planlarla tam pencere giriş ekranı, geniş ekranda içeriğe göre yerleşim, işler için adım zaman çizelgesi, ön sürüm kanalı |
| **0.51** | Yakınlaşma geçişli, resim içinde resim üretim penceresi |
| **0.50** | Üretim türüne göre kalite ayarları, kaliteyi yapay zekâyla kurma, model karnesi, 3D için konsept görseller |
| **0.49** | Her ekran boyutuna uyan yerleşim, kuyrukta arama / süzme / sıralama, hızlı bağlantı |
| **0.48** | Daha hafif uygulama: daha düşük boşta işlemci, daha hızlı ilk ekran (674 → 484 ms), daha küçük kurulum (421 → 319 MB) |
| **0.42 – 0.47** | Unreal klasörleri, koleksiyonlar ve arama, mobil hedef ve mağaza görselleri, oyun derlemesi, yapay zekânın kendiliğinden bağlanması |

Bütün geçmiş: [CHANGELOG.md](CHANGELOG.md)

## Neredeyiz

Şu anki sürüm: **0.59.1 (alpha)**; 1.0 yolunun yaklaşık %89'u tamam. Çekirdek hat ve bütün içerik türleri (ses, müzik, VFX, arayüz, 2D, materyaller, karakterler, kitler, arazi, bölge ışığı ve yerleştirme) canlı bir Unreal editöründe test edildi.

| ✅ Tamam | 🟡 Sürüyor | ⏭️ Sırada |
|---|---|---|
| Hat editörü, çalıştırıcı ve kalite kontrol döngüsü | ComfyUI: hazır workflow'lar, bağımsız adımların aynı anda çalışması | Araç rig'i 3. seviye (süspansiyon, fren) |
| Meshy, ElevenLabs, Blender, UE5 aktarımı, MCP | Unreal araç kurulumunun canlı editörde testi | VFX sprite'ları için Niagara şablonları |
| Brief sohbeti (konuşarak ya da otomatik), üretim kitleri, görsellerden öğrenilen tasarım dili, Proje Kitabı, tablo içe aktarma | Kimodo canlı üretiminin uçtan uca doğrulanması | İmzalı kurulum (beta) |
| UE 5.8'de doğrulanmış animasyon sistemleri | Kod imzalama (hazır; sertifika bekleniyor) | 1.0: kararlı sürüm, 0.x projelerinden yükseltme yolu |
| Bütün uygulama içi stüdyolar (Piksel, Doku, VFX, Ses, Ritim, Efekt, Ortam, Müzik, Arayüz, Hikâye, Diyalog) | | 1.x: Unreal Editor eklentisi, daha fazla yapay zekâ sağlayıcısı, Linux/macOS araştırması |
| Otomatik güncelleme, dondurulmuş proje biçimi ve MCP API'si, belge sitesi, uçtan uca Unreal testi | | |
| Anahtarsız dil modeli, hesaplar, bulut yedeği, ekipler için web sunucusu | | |

Ayrıntılar: [ROADMAP.md](ROADMAP.md)

## Yol haritası

| Kilometre taşı | Ne zaman | Hedef |
|---|---|---|
| 0.4 – 0.16 | Kasım 2026 ✅ | İlk açık alfa, ComfyUI, ajan görevleri, araç rig'i, oyun tasarımı, evren, oyun verisi, yayın sayfası |
| 0.17 – 0.23 | Kasım – Aralık 2026 ✅ | İngilizce arayüz, otomatik güncelleme, dondurulmuş biçim ve MCP API'si, belge sitesi, canlı Unreal testleri, anahtarsız LLM, hesaplar |
| 0.24 – 0.41 | Aralık 2026 ✅ | Tarayıcıdan erişim ve bulut yedeği, Hikâye Odası, Ses Stüdyosu, Ritim Makinesi, Efekt Lab, Doku Lab, Piksel Atölyesi, Ortam Sesi, VFX Lab, Müzik Odası, Arayüz Stüdyosu |
| 0.42 – 0.58 | Aralık 2026 ✅ | Unreal düzeni, mobil hedef, hafif uygulama, uyarlanabilir yerleşim, kalite kontrol, yeni görünüm, yapay zekâlı Piksel Atölyesi, oyunundan öğrenilen tasarım dili, Unreal denetimi, hesapsız kullanım, masaüstünde üreten web sürümü, ücretsiz deneme |
| 0.8 | Mart 2027 | İçerik: araç rig'i 3. seviye, Niagara şablonları, daha fazla hat şablonu |
| 0.9 | Nisan 2027 | Beta: imzalı kurulum |
| **1.0** | Mayıs 2027 | Kararlı sürüm: dondurulmuş proje biçimi ve MCP API'si, 0.x'ten yükseltme yolu |

## İndirme ve kurulum

1. [Son sürümden](https://github.com/HErkanuzun/AssetForge/releases/latest) **`AssetForge-Setup-x.y.z.exe`** dosyasını (ya da taşınabilir `.exe`'yi) indir.
2. Kurulumu çalıştır. Kurulum dosyası henüz imzalı değil; Windows SmartScreen uyarırsa **Ek bilgi → Yine de çalıştır**'a tıkla. Kurulum (Windows'a göre Türkçe ya da İngilizce) klasörü, herkes için mi yalnız senin için mi kurulacağını ve masaüstü kısayolunu sorar.
3. **Ayarlar**'dan kullanacağın servisleri ekle. Bilgisayarında oturum açmış Claude Code ya da Codex anahtarsız çalışır; API anahtarları Windows şifrelemesiyle (DPAPI) saklanır.
4. Proje klasörünü seç ve **Atölye**'de başla.

> **Güncellemeler:** kurulu uygulama yeni sürümleri kendisi bulur ve **Ayarlar → Hakkında → Güncellemeler**'den kurar (kurmadan önce doğrular; ayarlar ve projeler korunur). Taşınabilir sürüm yeni sürüm çıkınca haber verir. Ön sürümler ayrı bir `development` kanalından gelir ve kararlı kurulumlara hiç ulaşmaz.

> Arayüz **Türkçe** ya da **İngilizce**dir ve varsayılan olarak Windows dilini izler (Ayarlar → Genel ve proje → Arayüz dili).

### Gereksinimler

| Bileşen | Ne için | Not |
|---|---|---|
| Windows 10/11 x64 | uygulama | |
| Unreal Engine 5.x | içe aktarma ve kurulum | *Python Editor Script Plugin* ve *Project Settings → Python → Enable Remote Execution* açık olmalı. UE 5.8'de test edildi. |
| Blender 4.x / 5.x | temizlik, LOD, FBX | Otomatik bulunur. Blender 5.2'de test edildi. |
| Bu bilgisayardaki Claude Code ya da Codex (anahtarsız) **veya** Anthropic API anahtarı **veya** OpenAI uyumlu uç | prompt, Brief, kalite kontrol, asistan, Claude'un çizdiği sprite'lar | Claude Code / Codex aboneliğinle çalışır. Ollama ya da LM Studio ile yerel modeller de çalışır. |
| Meshy API anahtarı | 3D model, doku, rig, sprite görselleri | |
| ElevenLabs API anahtarı | ses efektleri, motor sesi | |
| Özel arka uçlar (isteğe bağlı) | Gradio demosu ya da HTTP API'si olan her proje | Bir yapay zekâ projesini git deposundan kurulum tarifiyle kur; kendi Python ortamında durur, bir düğüm gerektirince açılır. |
| ComfyUI (isteğe bağlı) | görsel, 3D, ses, hareket | API formatında her workflow; birden çok sunucu (bu bilgisayar, ağın, kiralık GPU) ve otomatik seçim. Comfy hesabı anahtarı yalnızca partner düğümleri için gerekir. |
| NVIDIA GPU + ~25 GB disk (isteğe bağlı) | Kimodo metinden hareket | Animasyon sayfasından tek tıkla kurulum. Hugging Face token gerekir. |

Uygulama içi stüdyolar (Piksel, Doku, VFX, Ses, Ritim, Efekt, Ortam, Müzik, Arayüz) hiçbir anahtar olmadan çalışır.

## Kaynaktan derleme

```bash
git clone https://github.com/HErkanuzun/AssetForge.git
cd AssetForge
npm install
npm run dev        # geliştirme, sıcak yenilemeyle
npm run check      # tip kontrolü, lint, biçim, testler, lisans notları ve güvenlik denetimi (CI ile aynı)
npm run dist       # Windows kurulum dosyası (dist/), versions/ arşivine de kopyalanır
npm run docs:site  # belge sitesini site/ klasörüne derler
```

### Mimari

- `src/main/engine`: hat çalıştırıcı (sıralama, kalite kontrol tekrarları, iş kuyruğu) ve düğüm çalıştırıcıları
- `src/main/anim`: animasyon sistemleri (kök yolu, üretim fazları, UE manifesti)
- `src/main/agent`: Yapımcı asistanı, MCP sunucusu ve istemcisi
- `src/shared`: proje biçimi, düğüm tanımları ve stüdyoların üreticileri (piksel, doku, VFX, müzik, arayüz)
- `resources/kimodo/forge_motion.py`: Kimodo kısıtları, döngü çıkarma, ölçüm ve senkron işaretleri
- `resources/python/ue_animsys.py`: Unreal'da Blend Space, Aim Offset, Montage ve Pose Search asset'lerini kurar

Yeni bir yapay zekâ servisi eklemek için `src/shared/nodes.ts`'e düğüm tanımı, `src/main/engine/executors.ts`'e çalıştırıcı ekle.

## SSS

**AssetForge ücretsiz mi?**
Evet. AGPL-3.0 ile açık kaynaklıdır, ticari oyun yapan stüdyolar dahil herkes için ücretsizdir. Ürettiğin asset'leri, onları üreten yapay zekâ servislerinin koşullarıyla kullanırsın. Ticari lisans yalnızca AssetForge kodunu kapalı kaynaklı ürünlere koymak için gerekir ([Lisans](#lisans)).

**API anahtarı gerekiyor mu?**
Başlamak için hayır. Uygulama içi stüdyolar anahtar istemez; bilgisayarında oturum açmış Claude Code ya da Codex yapay zekâ özelliklerini aboneliğinle çalıştırır. Meshy, ElevenLabs gibi servislerin anahtarları yalnızca kullandığın şey için eklenir.

**Piksel sanatı yapabiliyor mu?**
Evet. Piksel Atölyesi sprite ve animasyonları Claude'a senin paletinle piksel piksel çizdirir ya da bir görsel modelinin resmini pikselleştirir; sprite sheet, Aseprite JSON ve GIF olarak dışa aktarır.

**Unreal Engine için motion matching verisi üretebilir mi?**
Evet. NVIDIA Kimodo ile tam bir hareket klip seti üretir, ardından UE5'te Pose Search Schema ve Database oluşturup bütün klipleri otomatik ekler.

**Claude olmadan çalışır mı?**
Evet. Tamamen yerel LLM'ler dahil, OpenAI ya da Anthropic uyumlu her uç nokta çalışır.

**Claude Code ya da başka bir yapay zekâ ajanıyla yönetebilir miyim?**
Evet. Herhangi bir MCP istemcisini Ayarlar'da gösterilen token ile `http://127.0.0.1:9560/mcp` adresine bağla.

**Ekibimle birlikte kullanabilir miyim?**
Evet. Ayarlar → "Web ve paylaşım"dan web sunucusunu aç, bir sahip parolası belirle ve davet bağlantıları gönder. Varsayılan olarak yalnızca kendi bilgisayarından erişilir. Yerel ağına açabilir ya da dışarıdan erişim için Tailscale veya Cloudflare Tunnel kullanabilirsin. Yerel ağda bağlantı şifresiz HTTP'dir; güvenmediğin ağlarda tünel kullan.

**Animasyonlar hangi iskeleti kullanıyor?**
Klipler Kimodo'nun SOMA iskeletinde üretilir, Blender'da root motion ile UE5 Manny kemik adlarına çevrilir ve Unreal'da senin karakterine retarget edilir.

## Katkı

Hata bildirimleri, fikirler, çeviriler ve pull request'ler memnuniyetle karşılanır; İngilizce ya da Türkçe yazabilirsin. [CONTRIBUTING.md](CONTRIBUTING.md) ile başla. [Davranış kurallarına](CODE_OF_CONDUCT.md) uy, güvenlik açıklarını [SECURITY.md](SECURITY.md)'de anlatıldığı gibi gizli bildir. Her pull request elle incelenir; hiçbir şey otomatik birleştirilmez.

## Lisans

AssetForge, [GNU Affero Genel Kamu Lisansı v3.0](LICENSE) (AGPL-3.0-only) ile **ücretsiz ve açık kaynaklıdır**. Bağlayıcı metin İngilizce lisans dosyasıdır; aşağıdaki özet bilgi içindir.

- ✅ Herkes için ücretsiz: bireyler, stüdyolar, okullar ve şirketler; ticari oyun projeleri dahil
- ✅ Ürettiğin asset'ler AGPL kapsamında değildir. Onlarla ne yapabileceğin, onları üreten yapay zekâ servislerinin ve modellerin koşullarına bağlıdır ([THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md))
- ✅ Değiştirip paylaşabilirsin; değişikliklerinin kaynak kodunu da AGPL ile paylaşman şartıyla
- ⚠️ Değiştirilmiş bir sürümü başkalarına ağ üzerinden hizmet olarak sunarsan, kaynak kodunu onlara da sunman gerekir (AGPL madde 13)

**Ticari lisans:** AssetForge kodunu kapalı kaynaklı bir ürün ya da hizmette veya AGPL dışı koşullarla kullanmak için [COMMERCIAL.md](COMMERCIAL.md). Katkılar [CLA](CLA.md) ile kabul edilir; bkz. [CONTRIBUTING.md](CONTRIBUTING.md).

0.4.2'ye kadarki sürümler PolyForm Noncommercial 1.0.0 lisansıyla yayınlandı. 0.4.3'ten itibaren AssetForge AGPL-3.0'dır.

Telif hakkı © 2026 Hasan Erkan Uzun. Unreal Engine, Meshy, ElevenLabs, ComfyUI, Blender, Claude ve NVIDIA Kimodo ilgili sahiplerinin markalarıdır; AssetForge bu şirketlerle bağlantılı değildir. Her servis kendi kullanım koşullarına tabidir. Ekran görüntüleri bu sayfa için hazırlanmış örnek bir projeyi gösterir.
