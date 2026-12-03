<!-- source: f0d0f33fd3 (guide/vfx-lab.md) -->
# VFX Lab

**VFX Laboratuvarı** (sol menüde VFX Lab) parçacık efektlerini uygulamanın içinde üretir ve Unreal'ın Niagara'sı için
flipbook atlası olarak yazar: kıvılcım, patlama, alev, duman, büyü pırıltısı, iyileşme halesi, şok dalgası, darbe,
kan sıçraması, zehir kabarcığı, portal ve toz. Hiçbir şey indirilmez, hiçbir şey para tutmaz. Her kareyi küçük bir
parçacık simülasyonu çizer; aynı ayarlar ve aynı tohum her zaman aynı atlası verir.

## Başlangıç {#start}

- **Başlangıçlar:** on iki hazır efekt. Her tıklama o efektten yeni, rastgele bir dağılımla başlar.
- **Rastgele** bir başlangıcı başka hareket ve görünüm ayarlarıyla, bazen de başka bir başlangıcın renkleriyle
  karıştırır.
- **Yeni tohum** her ayarı korur, yalnızca parçacıkların gittiği yeri değiştirir.
- **Claude'a tarif et:** istediğiniz efekti yazın ("mavi büyü füzesi çarpması", "meşale alevi, döngü"); Claude yayımı,
  hareketi, renkleri ve Niagara ayarlarını seçer, önizleme hemen değişir. Claude'un açık olan efekti değiştirmesi
  için ("daha çok duman, daha yavaş") "Açık olan efekti temel al"ı işaretleyin.

## Önizleme {#preview}

**Oynat** efekti gerçek uzunluğunda oynatır; duraklatıp kaydırıcıyı sürükleyerek kareleri tek tek gezebilirsiniz.
**Atlas** kare ızgarasıyla birlikte flipbook'un tamamını gösterir. Efektin bir haritada nasıl durduğunu görmek için
arka planı **Koyu**, **Dama** (saydamlığı değerlendirmek için) ve **Sahne** (gökyüzü ve zemin) arasında değiştirin.

## Ayarlar {#settings}

- **Tek seferlik** ya da **Döngü:** tek seferlik bir efekt her şeyi başta doğurur ve söner (patlama, darbe, duman
  bulutu). Döngü sürekli parçacık doğurur ve son kareden ilk kareye iz bırakmadan geçer (ateş, hale, portal, toz).
- **Işık (toplamalı)** ya da **Madde (saydam):** ışık arkasındakine eklenir, bu yüzden koyu renkler görünmez olur
  (ateş, kıvılcım, büyü). Madde arkasındakini örter ve hem rengi hem saydamlığı kullanır (duman, kan, toz,
  kabarcık). Bu seçim Unreal malzemesini de belirler.
- **Niagara:** Unreal'da eklenecek emitter şablonu: tek patlama, kıvılcım saçılması, yönlü fışkırma, yerinde döngü,
  havada asılı ya da hava durumu.
- **Izgara:** 4 × 4, 5 × 5, 6 × 6, 8 × 4 ya da 8 × 8 kare. Kare sayısı arttıkça oynatma akıcılaşır; her kare aynı
  dokuda daha küçük olur.
- **Ömür boyu renk:** çubuk her parçacığı doğumdan (sol) ölüme (sağ) kadar renklendirir. Rengini ve saydamlığını (α)
  seçmek için bir durağa tıklayın, taşımak için sürükleyin, durak eklemek için boş bir yere tıklayın (en fazla
  sekiz), seçili durağı silmek için çöp kutusunu kullanın. Yeni parçacıklar yavaşça belirsin diye bir döngüyü
  görünmez bir durakla başlatın ve her efekti görünmez bitirin.
- **Yayım düğmeleri:** adet, ömür (her parçacığın klibin ne kadarı boyunca yaşadığı), ömür farkı, yön (0 yukarı, 90
  sağ), açı (360 her yön), hız, hız farkı, kaynak (yayan alanın büyüklüğü), yükseklik (yayıcının karedeki yeri) ve
  süre (klibin saniye cinsinden uzunluğu).
- **Hareket düğmeleri:** yerçekimi (artı aşağı çeker, eksi sıcak hava gibi kaldırır), sürtünme, türbülans (alev ve
  duman için girdaplı gürültü) ve girdap (yayıcının çevresinde dönüş; portal ve hortum için).
- **Görünüm düğmeleri:** ilk boyut, son boyut, boyut farkı, yumuşaklık (sert diskten yumuşak lekeye), doku (her
  parçacığın içinde gürültü; kabarık duman ve alev dilleri için), uzama (hareket boyunca iz; kıvılcım için), hale,
  parlama (parlak bir çekirdek: tek seferlikte başta bir parlama, döngüde sürekli bir ışıltı) ve şok halkası
  (genişleyen bir halka).

Bir düğmeyi yukarı ya da aşağı sürükleyin (ince adım için Shift), sıfırlamak için çift tıklayın. Değiştirilen
düğmeler yanar; bir düğmenin ne yaptığını görmek için üzerine gelin.

## Flipbook'u yazın {#write-the-flipbook}

Bir **kare boyutu** seçin (64 ile 512 piksel arası; atlas en fazla 4096 piksel genişlikte kalır) ve **Flipbook PNG
yaz**'a basın. Proje klasöründe `vfx/<Ad>/` altına iki dosya gider; ad Unreal'a uygun bir ada çevrilir (`Büyü
pırıltısı` → `BuyuPiriltisi`):

| Dosya | İçinde ne var |
| --- | --- |
| `T_<Ad>_Flipbook.png` | sol üstten başlayarak satır satır kareler. Işık efektleri siyah üzerine renktir, madde efektlerinde saydamlık vardır. |
| `<Ad>_flipbook.json` | Unity, Godot ya da başka bir araç için ızgara (sütun, satır, kare), karışım kipi, Niagara şablonu ve döngü olup olmadığı |

Aynı adla yeniden yazmak bu dosyaların yerini alır. **Klasörde göster** klasörü açar.

## Unreal'a gönderin {#send-to-unreal}

Unreal editörü açık ve bağlıyken ([Unreal Engine](unreal.md)'e bakın) **Unreal'a gönder** flipbook'u yazar ve
`<içerik kökü>/VFX` altında kurar:

- efekt doku grubunda `T_<Ad>_Flipbook` dokusu;
- AssetForge'un ışıksız parçacık malzemesinden (toplamalı ya da saydam) `MI_<Ad>` malzeme örneği; satırlar,
  sütunlar ve atlas doldurulmuştur, böylece kare her parçacığın ömrüyle ilerler;
- seçilen emitter şablonu ve o malzemeye ayarlanmış sprite renderer'ıyla `NS_<Ad>` Niagara sistemi.

Sonuç her adımı listeler. Unreal'da Niagara araç seti açık değilse doku ve malzeme yine oluşturulur, sonuç da
emitter'ın elle nasıl ekleneceğini söyler. Zaten var olan bir Niagara sistemine dokunulmaz; yeniden kurmak için onu
Unreal'da silin.

## Efekt bankası {#effect-bank}

**Bankaya kaydet** ayarları (resimleri değil) proje dosyasında saklar; böylece bir efekti sonra açıp değiştirebilir ve
yeniden yazabilirsiniz. Açmak için kayıtlı bir efekte tıklayın; çöp kutusu onu bankadan siler (yazılmış dosyalar ve
Unreal asset'leri kalır).
