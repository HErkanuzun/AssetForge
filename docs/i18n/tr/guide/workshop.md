<!-- source: f40bb6c347 (guide/workshop.md) -->
# İlk asset'inizi üretin

## 1. Atölye'de tarif edin {#1-describe-it-in-the-workshop}

**Atölye** "Ne üretelim?" diye sorar. Bir fikir yazın ("çölde ilerleyen paslı bir kamyonet"), bir referans
görsel bırakın ya da **Ne tür bir şey?** altındaki bir kutucuğa tıklayın.

Yönetmenin bir dil modeline ihtiyacı vardır. Henüz bağlı değilse düğmede **Önce bir dil modeli bağla** yazar ve
düğme **Ayarlar → Hesaplar ve API** bölümünü açar; bkz. [Hizmetleri bağlayın](install.md#connect-services).

Yapay zekâ yönetmeni tıklanabilir birkaç soruyla yanıt verir: tarz, renkler, poligon bütçesi, boyut, oyun
dünyası. Yanıtları seçin ya da kendiniz yazın. Siz konuşurken sağdaki **Brief kartı** dolar (tarz, kategori,
boyut, malzeme, poligon bütçesi, renk paleti) ve bir **Üretim kiti** belirir: model ve ona ait her şey, örneğin
motor sesi, kapı ve çarpma sesleri, toz VFX'i, hasar varyantları ve animasyonlar. İstemediklerinizin işaretini
kaldırın.

Yazı kutusunun altındaki **Konuşarak** (varsayılan) seçeneğinde yönetmen adım adım sorar. **Otomatik** her şeyi tek
seferde yazdığınızda içindir: yönetmen eksikleri kendisi doldurur ve kiti soru sormadan kurar. Aynı seçim sohbetin
üstünde de vardır; bir sorunun altındaki **Gerisini sen seç** yönetmenin bitirmesine izin verir. Her şeyin oyununuzun
görünüşüne uymasını istiyorsanız önce **Oyununu tanıt** kartını kullanın; bkz. [Oyununuzun tasarım dili](game-style.md).

**Üretime gönder** kiti Kütüphane'ye ekler ve kuyruğa alır. Brief'ler kaydedilir; Atölye onları taslak, hazır ya
da üretime gönderilmiş olarak listeler ve istediğinizi yeniden açabilirsiniz.

## 2. Üretimi izleyin {#2-follow-production}

**Üretim kuyruğu** her işi hat adımları, canlı günlüğü, çıktıları, üçgen sayıları, 3D önizlemesi, render'ları ve
kalite raporuyla gösterir. İşler arka planda çalışır; çalışmaya devam edebilir ya da web sunucusu AssetForge'u
sistem tepsisinde tutuyorsa pencereyi kapatabilirsiniz.

Üretim başlayınca her sayfada sağ alt köşede küçük bir **üretim penceresi** belirir: kaç iş bitti, çalışan iş ve
birbirini izleyen adımları, sırada ne var. Tıklayınca kuyruğa büyür; kuyruktaki küçült düğmesi onu yeniden köşeye
alır ve bulunduğunuz sayfaya döner. Gizlemek üretimi durdurmaz.

Aynı anda kaç işin çalışacağı ve bir işin bağımsız adımlarından kaçının paralel çalışacağı **Ayarlar → Genel ve
proje** altında belirlenir (**Aynı anda çalışacak iş sayısı**, **Bir işte aynı anda çalışan adım**). **Düğüm
önbelleği** açıkken aynı girdiyle yeniden çalışan bir adım, yeniden ödeme yapmak yerine önceki sonucunu kullanır.

## 3. Kütüphane {#3-the-library}

**Kütüphane** her asset'i önizlemesiyle birlikte **Galeri** ya da **Tablo** (asset listesi) olarak tutar.
Tabloda bir asset'in türünü, kategorisini, metre cinsinden boyutunu, üçgen bütçesini, rengini / malzemesini,
önceliğini ve tasarım notunu düzenleyebilir, ardından:

- **Üret**, seçili asset'leri önerilen hatlarıyla (ya da seçtiğiniz bir hatla) çalıştırır.
- **Tümünü toplu üret…** birçok asset'i tek bir toplu iş olarak çalıştırır; kredi ve süre tahmini, isteğe bağlı
  bütçe sınırı ve sonda bir rapor sunar. Üretimdeki bir hat kurulmamış bir hizmete (Meshy ya da ElevenLabs
  anahtarı, Kimodo…) ihtiyaç duyuyorsa pencere bunu açılır açılmaz, düzeltme düğmesiyle birlikte söyler.
  **Başarısızları yeniden üret** başarısız olanları yeniden dener.
- **Excel / CSV içe aktar** var olan bir asset listesini okur. Palet ve malzeme sayfaları Proje Kitabı'na gider.
- **Yeni asset** boş bir satır ekler; **Yapay zekâ ile ekle** sizin için yeni satırlar yazar (bkz.
  [Yapay zekâ ile doldur](#fill-with-ai)). Açık bir asset'te **Doldur** tasarım notunu, boyutunu ve bütçesini
  iyileştirir, **Listeden sil** satırı siler (üretilen dosyalar diskte kalır).

## 4. Proje Kitabı {#4-the-project-bible}

AssetForge'un yazdığı her şey **Proje Kitabı**'na uyar: sanat yönü, gerçekçilik, atmosfer kelimeleri, yasaklar,
palet, malzeme kütüphanesi, ses yönü, ses kadrosu ve **teknik kurallar** (varsayılan üçgen bütçesi, doku
çözünürlüğü, texel yoğunluğu, adlandırma önekleri, Unreal içerik kökü, ana malzeme).

**Kategori kuralları** her kategori için tarz notlarını, üçgen bütçesini, çarpışma türünü, LOD oranlarını ve
malzemeyi (opak, alfa maskeli ya da rüzgârlı bitki örtüsü) belirler. **PDF'lerden doldur (Claude)** GDD'nizi ya
da dünya el kitabınızı okur ve Proje Kitabı'nı Claude ile doldurur.

### Yapay zekâ ile doldur {#fill-with-ai}

**✨ Yapay zekâ ile doldur** düğmeleri tek bir cümleden bir formu doldurur ya da bir listeye satır ekler. Proje
Kitabı'nda (kimlik, teknik kurallar, kategori kuralları, palet, malzeme kütüphanesi), Asset Listesi'nde (satır
ekleme ya da tek bir asset'i doldurma) ve Evren sayfasında (fraksiyonlar, bölgeler, seçili bölge) bulunurlar.

1. Ne istediğinizi söyleyin, örneğin "kıyamet sonrası Anadolu'da araç odaklı bir hayatta kalma oyunu". Boş
   bırakırsanız yapay zekâ en iyi seçenekleri Proje Kitabı'nızdan, tasarımınızdan ve listelerinizden kendisi
   seçer.
2. **Gerekirse önce bana sorular sorsun** işaretliyse yapay zekâ tek başına karar veremediği konularda 1-4 kısa
   çoktan seçmeli soru sorabilir. Önerilen yanıt seçili gelir; kendi yanıtınızı yazabilir ya da **Sen karar
   ver**'e basabilirsiniz.
3. Bir önizleme, önerilen her değeri mevcut değerin yanında (ya da her yeni satırı) gösterir. Yalnızca
   işaretledikleriniz uygulanır ve projeyi her zamanki gibi kaydedene kadar hiçbir şey kaydedilmez.

Motor (aboneliğinizle Claude Code ya da Codex, veya Ayarlar'daki API) pencerenin altından seçilir ve hatırlanır.

## 5. Unreal'a {#5-into-unreal}

Çoğu hat bir Unreal aktarma adımıyla biter: Unreal Editor açık ve Python Remote Execution etkinken asset'ler,
Proje Kitabı'ndaki içerik kökünün altına LOD'ları, çarpışması, malzeme örnekleri ve sesleri kurulmuş olarak
projenize iner. Bkz. [Unreal Engine](unreal.md).

Sonraki: [Hatlar ve kalite denetimleri](pipelines.md).
