<!-- source: 1a6f2245b3 (guide/world.md) -->
# Evren

**Evren** sayfası oyununuzun dünyasını **fraksiyonlar** ve **bölgeler** olarak anlatır ve her bölgeyi asset'lere
ve bir Unreal harita kurulumuna dönüştürür.

## Fraksiyonlar {#factions}

Bir fraksiyonun adı, renkleri, tarzı ve kısa bir "kimdir bunlar?" açıklaması vardır. Bir fraksiyona ait
bölgelerin önerilen asset'leri arasına onun sancak ikonu ve bir muhafız karakteri girer. **Yapay zekâ ile öner**
projeye uyan fraksiyonlar önerir ([Yapay zekâ ile doldur](workshop.md#fill-with-ai)); aynı düğme **Bölgeler**'de
de vardır, **Bu bölgeyi doldur** da seçili bölgeyi tamamlar.

## Bölgeler {#regions}

Bir bölgenin **biyomu** (çöl, orman, cangıl, kar, bataklık, çayır, dağ, kıyı, volkanik, mağara, modern şehir,
antik kalıntılar, bilimkurgu üssü), **saati / havası**, **yoğunluğu**, fraksiyonu, mimarisi ve açıklaması vardır.

Bir bölge için **önerilen asset'ler**: zemin dokuları, üç boyda kayalar, bitkiler, objeler, modüler bir bina kiti,
arazi, bir ortam sesi döngüsü, ses efektleri, bir VFX, bir keşif müziği ve bir yaratık. Her biri kendi hattına
gider ve açıklamasında bölgenin bağlamını taşır. Onları **Asset Listesi**'ne ekleyin ve toplu bir çalışmayla
üretin.

## Arazi {#terrain}

**Arazi** düğümü Blender'da biyoma uyan, aşınma uygulanmış bir yükseklik haritası üretir (sırtlı dağlar, kum
tepeleri, kraterli bir volkan, kıyı şeritleri, basamaklı platolar, inişli çıkışlı tepeler, düz bataklıklar).
Elinize geçenler:

- Nanite'a hazır bir arazi modeli (deniz seviyesi z = 0'da), Unreal'a karmaşık çarpışmayla aktarılır;
- Unreal Landscape için **16 bit PNG yükseklik haritası** ve iş günlüğünde ona uyan aktarma değerleri
  (çözünürlük, X/Y/Z ölçeği, Z konumu);
- bir RGBA katman maskesi (çimen / kaya / kum / kar), bir renk haritası, bir ayrıntı normal haritası ve bir
  kabartma önizlemesi.

## Unreal'da ortamı kurun {#set-up-the-environment-in-unreal}

Açık haritanın güneş açısını, yoğunluğunu ve renk sıcaklığını günün saatine göre ayarlar; gökyüzü atmosferini,
gökyüzü ışığını, biyoma göre yükseklik sisini ve gerektiğinde hacimsel bulutları kurar. Var olan aktörler
güncellenir. Harita kaydedilmez; böylece sonuca önce bakabilirsiniz.

## Unreal'da yerleştirin {#place-in-unreal}

Bölge için üretilmiş kayaları, bitkileri ve objeleri açık haritada bölgenin arazisine örneklenmiş modeller
(HISM) olarak saçar ve eksikse arazi modelini ekler. Yerleşim kategori başına kurallara uyar (eğim, su, katman
maskesi, aralık, ölçek, zemine hizalama, gömme); büyük kayalar seyrek, küçük kayalar sıktır. Unreal her noktayı
araziye izdüşürür. Tek bir geri alma adımı olarak çalışır, haritayı kaydetmez ve aynı tohum her zaman aynı
yerleşimi verir. Yeniden çalıştırmak bölgenin önceki saçılımının yerini alır.

Bitkiler rüzgârda salınan `M_AF_Foliage` malzemesini kullanır (`WindIntensity`, `WindSpeed`, `WindWeight`) ve
Nanite'ın alan koruması sayesinde uzakta da yapraklarını korur.
