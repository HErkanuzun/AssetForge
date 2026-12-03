<!-- source: 714a94c002 (guide/texture-lab.md) -->
# Doku Lab

**Doku Lab** (soldaki menüde Doku Lab) uygulamanın içinde ayarlardan dikişsiz PBR dokular üretir: taş duvarlar,
tuğlalar, arnavut kaldırımı, toprak, kum, kayalıklar, ahşap tahtalar, mermer, karolar, paslı metal, kumaş, lav.
Hiçbir şey indirilmez ve hiçbir şey para tutmaz. Her doku görünür bir ek yeri olmadan döşenir; çünkü her desen,
karonun kenarında birebir tekrar eden gürültüden kurulur.

## Başlangıç {#start}

- **Başlangıçlar:** on iki hazır doku. Her tıklama o görünümden yeni, rastgele bir yerleşimle başlar.
- **Rastgele** bir başlangıcı başka ayarlarla, bazen de başka bir başlangıcın renkleriyle karıştırır.
- **Yeni tohum** her ayarı korur ve yalnızca yerleşimi değiştirir (taşların, çatlakların ve halkaların nereye
  düştüğünü).
- **Claude'a tarif et:** istediğiniz yüzeyi yazın ("yosunlu eski bir kale duvarı", "cilalı koyu ceviz zemin");
  Claude deseni, renkleri ve yüzey ayarlarını seçer, önizleme hemen değişir. Claude'un o anki dokuyu
  değiştirmesi için ("daha küçük tuğlalar, daha aşınmış") "Açık olan dokuyu temel al"ı işaretleyin.

## Önizleme {#preview}

**Küre**, **Küp** ya da **Zemin**'i fareyle çevirin; ışık ve yansımalar kabartıyı, pürüzlülüğü ve metali
gösterir. **Döşeme** dokuyu yan yana tekrarlanmış gösterir; böylece ek yeri ya da göze batan bir tekrar olmadığını
denetleyebilirsiniz. **Haritalar** yazılacak dört haritayı gösterir.

## Ayarlar {#settings}

- **Desen:** bulut / toprak (yumuşak gürültü), kaya (keskin sırtlar), hücre / kaldırım (harçlı taşlar), tuğla
  (kaydırılmış sıralar), karo (ızgara), ahşap (tahtalar boyunca halkalar), mermer (damarlar), örgü (kumaş
  iplikleri).
- **Renk rampası:** çubuk yüzeyi yüksekliğe göre renklendirir: sol uç çukurlar ve harç, sağ uç kabarık yüzeydir.
  Bir durağı taşımak için sürükleyin, rengini seçmek için ona tıklayın, durak eklemek için boş bir yere tıklayın
  (sekize kadar) ve seçili olanı silmek için çöp kutusunu kullanın.
- **Desen düğmeleri:** ölçek, katman (ayrıntı katmanları), ayrıntı, bükme (gürültüyü kıvırır; tuğla ve karoları
  elle döşenmiş gibi gösterir), kontrast, kaydır.
- **Yapı düğmeleri** (tuğla, karo, hücre, ahşap, örgü): sütun, satır, derz (harç), pah (yuvarlak kenarlar),
  çeşitlilik (parçalar arası fark), yüzey (üstteki aşınma).
- **Yüzey düğmeleri:** kir (alçak bölgelerdeki kir ve ortam gölgelemesi), kabartı (normal gücü), alçak ve yüksek
  bölgelerde pürüzlülük, metal.

Bir düğmeyi yukarı ya da aşağı sürükleyin (ince adımlar için Shift), sıfırlamak için çift tıklayın. Değiştirilen
düğmeler yanar.

## Haritaları yazın {#write-the-maps}

Bir **boyut** (512, 1024 ya da 2048) ve **normal** biçimini (Unreal için DirectX; Unity, Godot ve Blender için
OpenGL) seçin, ardından **PNG haritalarını yaz**'a basın. Proje klasöründe `textures/<ad>/` altına dört dosya
yazılır:

| Dosya | Ne tutar |
| --- | --- |
| `<ad>_BaseColor.png` | renk (sRGB) |
| `<ad>_Normal.png` | normal haritası |
| `<ad>_ORM.png` | kırmızı: ortam gölgelemesi, yeşil: pürüzlülük, mavi: metal (Unreal'ın paketli düzeni) |
| `<ad>_Height.png` | yükseklik (yer değiştirme ya da paralaks için) |

Aynı adla yeniden yazmak bu dosyaların yerini alır. Yazdıktan sonra **Klasörde göster** klasörü açar; birlikte aç
menüsü de renk haritasını Krita'ya, GIMP'e ya da sahip olduğunuz başka bir araca gönderir.

Unreal'da PNG'leri içe aktarın, Normal dokusunun sıkıştırmasını Normalmap yapın ve ORM ile Height'ta sRGB'yi
kapatın.

## Doku bankası {#texture-bank}

**Bankaya kaydet** ayarları (resimleri değil) proje dosyasında tutar; böylece bir dokuyu sonra açıp değiştirip
yeniden yazabilirsiniz. Kayıtlı bir dokuyu açmak için ona tıklayın; çöp kutusu onu bankadan siler (yazılmış
PNG'ler kalır).
