<!-- source: 555613d71f (guide/game-style.md) -->
# Oyununuzun tasarım dili

AssetForge, yönetmen bir şey üretmeden önce oyununuzun nasıl göründüğünü öğrenebilir. Bundan sonra her yeni
karakter, efekt, ses ve müzik aynı tarzda üretilir; yönetmen de oyununuzun türüne uyan soruları sorar.

## Oyununu tanıt {#introduce-your-game}

**Atölye**'deki **Oyununu tanıt** kartında iki yol vardır:

- **Oyunum var**: oyunun adını, türünü ve birkaç cümlelik tanımını yazın, sonra tasarımlarından görseller yükleyin.
- **Sıfırdan başla**: aynı bilgileri verin, birkaç görünüm seçin (stilize low poly, el boyaması, çizgi film, anime,
  yarı gerçekçi, gerçekçi PBR, piksel art, voksel, karanlık / yıpranmış, sevimli / pastel); isterseniz ilham
  görselleri de ekleyin.

Tür bir **tür profili** seçer. Profil yazdığınız türden tahmin edilir, isterseniz başkasını seçebilirsiniz (bkz.
[Tür profilleri](#genre-profiles)).

### Kaç görsel gerekir {#how-many-images}

Tek görselden ancak tarz tahmin edilir. Farklı türden birkaç görselde ise ortak olan görülür. Yükleme sayfası
görselleri beş grupta ister:

| Grup | En az | Önerilen |
| --- | --- | --- |
| Karakterler ve yaratıklar | 2 | 3 |
| Ortam ve sahne | 1 | 3 |
| Eşya ve prop | 1 | 2 |
| Arayüz | 0 | 1 |
| Efektler | 0 | 1 |
| **Toplam** | **4** | **10** |

Oyun içi ekran görüntüsü, konsept çizim ve model görüntüsü olur. Görselleri bir grubun üstüne bırakın ya da **+**'ya
tıklayın; bir gösterge önerilen sayıya ne kadar yaklaştığınızı gösterir. En çok 16 görsel birlikte incelenir. En az
sayının altında da çalışır ama sonuç daha az güvenilir olur.

Görseller proje klasöründe `style_refs/` altına kopyalanır. 1568 pikselden büyük görseller önce küçültülür.

## Ne anladığını kontrol edin {#check-what-it-understood}

**Tasarım dilini tanı**, görselleri görsel modele gönderir (**Ayarlar → Hesaplar ve API** bölümünde seçilir). Bir iki
dakika sonra **Böyle anladım** şunları gösterir:

- arayüz dilinizde kısa bir özet ve ne kadar emin olduğu;
- bulduğu renkler;
- görsellerin göstermediği şeyler (örneğin "yandan bir karakter") ve **Görsel ekle** düğmesi;
- her üretim promptuna eklenen İngilizce **stil cümlesi**;
- şekil, renk, malzeme, ışık, detay yoğunluğu, oranlar, arayüz, efektler ve ses / müzik notları;
- **Asla olmasın** listesi, örneğin "fotogerçekçi cilt gözenekleri, neon renkler".

Her alan düzenlenebilir. Yanlış bir şey varsa düz cümleyle yazın, örneğin "karakterler daha kısa ve tombul; renkler
daha soluk", ve **Düzelterek tekrar tanı**'ya tıklayın. Düzeltmeniz görsellerden önce gelir.

Kaydetmeden önce **Proje Kitabı**'na ne olacağını seçin:

- **Boş alanları doldur**: sanat yönü, gerçekçilik, ruh hali kelimeleri, ses yönü ve palet yalnız boşsa doldurulur.
- **Hepsini yenile**: bu alanlar değiştirilir.
- **Yalnız tasarım dili**: Proje Kitabı kendi değerlerini korur.

**Asla olmasın** listesi her durumda Proje Kitabı'nın yasaklarına eklenir.

**Doğru, kaydet** tasarım dilini Proje Kitabı'na yazar. Bundan sonra:

- hatların yazdığı her prompt onu içerir;
- her kalite kontrolü asset'leri onunla karşılaştırır;
- yönetmen seçeneklerini onun içinde tutar; örneğin üç ayrı tarz yerine aynı tarzda üç siluet sunar.

Sonradan değiştirmek için Atölye kartındaki **Düzenle**'ye tıklayın.

## Bu tarzda üretin {#make-things-in-this-style}

Kaydettikten sonra sihirbaz **Ne üretelim?** diye sorar ve iki mod sunar.

**Konuşarak**: yönetmen her seferinde tek soru sorar, tıklanabilir seçenekler sunar ve söylediklerinizi tekrar
sormaz. Her asset türü için bir konu listesi izler:

| İstediğiniz | Yönetmenin sorduğu |
| --- | --- |
| Karakter ya da yaratık | Görünüş ve oranlar, yetenekler, nasıl koştuğu ve hareket ettiği, animasyon seti, efektler ve sesler. Her yetenek kitte bir animasyon, bir efekt ve bir ses olur. |
| Müzik | Nerede çalacağı, atmosfer, tempo ve enerji, enstrümanlar, döngü ya da uyarlanabilir katmanlar. Kütüphane'den bir animasyon bırakırsanız tempo ve vuruş anları ondan çıkarılır. Örnek isterseniz kite seçmeniz için 2-3 farklı kısa varyasyon eklenir. |
| Ses efektleri | Hangi an, malzeme ve ağırlık, kaç varyasyon, örnek sesler. Animasyon eklerseniz her olay (ayak basışı, savurma, vuruş) için bir ses eklenir. |
| Görsel efekt | Ne zaman çıktığı, şekil ve renk, tek seferlik ya da döngü, eşlik eden ses. |
| Araç | Tip ve görünüş, karmaşıklık seviyesi, zeminler, motor sesi, hasar. |
| Prop, silah ya da yapı | Ne işe yaradığı, görünüş ve boyut, etkileşim, sesler ve efektler. |
| Animasyon | Hangi karakter, hareket tarzı, klip listesi, döngüler. |
| Doku | Yüzey, tarz, ölçek ve aşınma. |
| Arayüz, ikon ya da tanıtım görseli | Ekran ya da öğe, tarz, boyut ve durumlar. |
| Sprite ya da tileset | Piksel boyutu, bakış açısı, animasyon durumları ve kareler, palet. |

**Otomatik**: her şeyi tek seferde yazın. Yönetmen eksikleri tasarım dilinden ve tür profilinden doldurur. Sonra ne
karar verdiğini birkaç cümleyle söyler, kiti kurar ve soru sormadan brief'i bitirir. Otomatik modda bir türe
tıklamak, bu konuları doldurabileceğiniz bir şablon getirir.

Aynı **Konuşarak / Otomatik** seçimi Atölye'deki yazı kutusunun altında ve her brief sohbetinin üstünde de vardır.
Açık bir sorunun altındaki **Gerisini sen seç** otomatik moda geçer ve yönetmenin bitirmesine izin verir.

## Tür profilleri {#genre-profiles}

Profil, yönetmenin sunduğu aralıkları belirler:

- üçgen bütçeleri;
- doku boyutu;
- oynanabilir karakterin temel animasyon seti;
- temel ses ve efekt setleri;
- her asset türünün hangi hazır hatla üretileceği.

| Profil | Kahraman karakter | Prop | Doku | Not |
| --- | --- | --- | --- | --- |
| 2D / piksel / platform | — | — | 1K | Karakter ve prop'lar 2D sprite, ortamlar tileset olur; 3D model ya da üçgen bütçesi yok |
| Yarış / araç | 30k–50k | 500–8k | 4K | Araçlar 60k–120k; her zaman dinamik motor sesi, zemine göre kayma ve toz |
| Mobil / casual | 3k–10k | 200–3k | 1K | Okunaklı siluetler, vurucu ödül sesleri ve efektleri |
| Korku / gerilim | 30k–60k | 500–10k | 2K | Ambiyans katmanları ve ani vurgular; karanlıkta okunan yaratıklar |
| Nişancı (FPS / TPS) | 30k–50k | 1k–30k | 2K | Silahlar ateş, şarjör ve vuruş sesleri ve namlu alevi olan kahraman prop'lardır |
| Açık dünya / hayatta kalma | 30k–50k | 300–8k | 2K | Düşük prop bütçesi, modüler ve döşenebilir asset'ler, her zemin için adım sesi |
| Top-down / izometrik / strateji | 10k–25k | 300–5k | 2K | Yüzey detayından çok siluet ve renk kodlaması |
| Sevimli / yaşam simülasyonu | 8k–20k | 200–4k | 1K | Çiftlik, kasaba ve yaşam simülasyonu: her alet hareketi (çapa, sulama, hasat, balık) bir animasyon, küçük bir efekt ve yumuşak bir ses alır; sen istemedikçe kan ya da sert vuruş yok |
| Üçüncü şahıs aksiyon / macera | 40k–60k | 1k–15k | 2K | Her yeteneğe bir animasyon, bir efekt ve bir ses |
| Genel 3D | 25k–50k | 1k–15k | 2K | Tür verilmediğinde kullanılır |

LOD'lar otomatik üretilir; bütçeler tam detaylı model içindir.

## İpuçları {#tips}

- Görsel türlerini karıştırın: bir karakter, bir sahne ve bir eşya, aynı karakterin beş resminden daha çok şey öğretir.
- Bir projenin bir tasarım dili vardır. Başka bir oyun için başka bir proje kullanın.
- Sıfırdan mı başladınız? Birkaç asset üretin, sonra onlarla **Oyunum var**'ı çalıştırıp tarzı netleştirin.
