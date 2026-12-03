<!-- source: 786e1ac987 (guide/external-tools.md) -->
# Blender ve diğer araçlar

AssetForge dosyaları üretir; siz onları zaten kullandığınız araçlarda bitirebilirsiniz. **Üretim** sayfasındaki
her modelin, görselin ve sesin (ve **Ses Stüdyosu** listesindeki her sesin) bu bilgisayarda bulunan uygulamaları
listeleyen bir **Düzenle / aç** menüsü vardır:

| Dosya | Uygulamalar |
| --- | --- |
| Modeller (FBX, GLB, glTF, OBJ) | Blender |
| Görseller (PNG, JPG, WebP, TGA, PSD…) | Krita, GIMP, Aseprite |
| Sesler (WAV, MP3, OGG, FLAC…) | Audacity |
| Vektör (SVG) | Inkscape |

Menüde ayrıca **Varsayılan uygulama** (Windows dosyayı neyle açıyorsa) ve **Klasörde göster** vardır. Blender,
Ayarlar → Blender yolu'ndan; diğerleri her zamanki kurulum klasörlerinden (Steam'deki Aseprite dahil) bulunur.
Sonradan kurduğunuz bir araç, menüyü bir sonraki açışınızda görünür.

## Bir modeli Blender'da düzenleyin {#edit-a-model-in-blender}

**Blender'da düzenle**, Blender'ı kendi tercihleriniz ve eklentilerinizle açar ve modeli proje klasöründeki bir
çalışma dosyasına koyar: `blender/<model>-<iş>/<model>.blend`. Dilediğiniz gibi değiştirin, sonra **Ctrl+S** ile
kaydedin.

Her kayıt modeli geri gönderir:

1. Blender sahneyi `.blend` dosyasının yanına dışa aktarır: bir GLB ve özgün dosya FBX ise Unreal ayarlarıyla
   bir FBX (değiştiriciler uygulanmış, uç kemik yok, dokular gömülü). Dosyalar bütün olarak yazılır; böylece
   AssetForge yarım yazılmış bir dışa aktarımı asla okumaz.
2. AssetForge kaydı fark eder, güncel üçgen sayıları, boyut, UV denetimleri ve önizleme render'ları için dışa
   aktarım üzerinde arka planda bir Blender çalıştırır ve düzenlenen modeli o işte özgünün yerine koyar. Üretim
   sayfası saatle birlikte **Blender'da düzenlendi** gösterir; bundan sonra Kütüphane kartı ve Unreal aktarımı
   düzenlenen modeli kullanır.

**Orijinale dön** üretilen modeli, sayılarını ve render'larını geri getirir. `.blend` diskte kalır: Blender'da
yeniden düzenleyin, kaldığınız yerden devam edersiniz.

Aynı Blender penceresinde başka bir `.blend` kaydetmek asset'e dokunmaz; modeli yalnızca çalışma dosyası geri
gönderir.

## Görseller ve sesler {#images-and-sounds}

Krita, GIMP, Aseprite ve Audacity dosyanın kendisini açar. Üzerine kaydettiğinizde AssetForge'daki önizleme
kendiliğinden yenilenir (Ses Stüdyosu dalga biçimini yeniden çizer ve yeni sürümü çalar). Özgünü de saklamak
istiyorsanız yeni bir adla kaydedin.

Bu menüler yalnızca masaüstü uygulamasındadır: uygulamalar bu bilgisayarda çalışır.
