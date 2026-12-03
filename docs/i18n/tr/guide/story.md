<!-- source: 471111268b (guide/story.md) -->
# Hikâye Odası

**Hikâye Odası** oyununuzun hikâyesini yazdığınız yerdir: bir **yazı masasında** bölüm bölüm, bir **mantar
panoda** sahne sahne ve bir **hikâye döngüsünde** bir biçim olarak. Yapay zekâ sizinle birlikte taslak yazabilir,
devam ettirebilir, genişletebilir ve yeniden yazabilir; bir sonucu nasıl uygulayacağınızı seçene kadar hiçbir şey
değişmez, **Geri al** da önceki metni geri getirir.

[Oyun Tasarımı](game.md#game-design)'ndaki öncül, temalar, karakterler ve perdeler ile
[Proje Kitabı](workshop.md#4-the-project-bible) yapay zekâya bağlam olarak gider; böylece adları ve olguları
karıştırmaz.

## Yazı masası {#writing-desk}

Sol sütun bölümleri durumları (**Fikir**, **Taslak**, **Bitti**) ve kelime sayılarıyla listeler. Ortada sayfa
vardır: bir başlık, bölüm için kısa bir **plan** (yapay zekâ ondan yazar) ve metin. Sağ sütun bu bölüme bağlı
mantar pano kartlarını gösterir: onlar sahne planıdır.

Sayfanın üstündeki araç çubuğu:

| Düğme | Ne yapar |
| --- | --- |
| **Taslak yaz** | Bölümün tamamını planından, kartlarından ve önceki bölümün sonundan yazar. Metin zaten varsa **Sona ekle** ya da **Yerine koy**'u seçersiniz. |
| **Devam ettir** | Son cümlenin hemen ardından sonraki birkaç paragrafı yazar. |
| **Genişlet** | Bölümü ya da yalnızca seçtiğiniz metni daha zengin bir sahneye çevirir: yaklaşık iki kat uzun, aynı olaylar. |
| **Yeniden yaz…** | Bölümü ya da seçimi istediğiniz gibi yeniden yazar ("daha karanlık", "birinci tekil şahıs", "daha kısa"). |
| **Özetle** | Bölümün planını metninden yazar. |
| **Odak** | Yan sütunları gizler: yalnızca sayfa. |
| **Dışa aktar** | Tüm bölümleri proje klasöründe `story/Story.md` dosyasına yazar ve açar. |

Bölüm listesinin altında **Yeni bölüm üret** hikâyeyi ilerleten yepyeni bir bölüm yazar, **Bölüm planı çıkar** da
sonraki bölümler için başlıklar ve planlar önerir. **Anlatım üslubu** ("üçüncü şahıs, geçmiş zaman; kuru mizah")
her istekle birlikte gönderilir.

Her istekte bir dilek ekleyebilir ("sürprizle bitsin", "600 kelime") ve yapay zekâyı seçebilirsiniz: Claude Code
ya da Codex aboneliğiniz veya Ayarlar'daki API. Bir şey değişmeden önce sonucu görürsünüz.

## Mantar pano {#cork-board}

Fiş kartlarını büyük bir mantar panonun herhangi bir yerine iğneleyin. Bir kartı taşımak için sürükleyin,
düzenlemek için çift tıklayın. Seçili kart küçük bir menü gösterir: renk, ait olduğu bölüm, düzenle, başka bir
karta **kırmızı iple bağla**, sil. Bir ipi kaldırmak için ona tıklayın.

Renkler kural değil, öneridir: sarı sahneler, pembe karakter anları, mavi mekân ve evren bilgisi, yeşil dönemeçler
ve açığa çıkanlar, turuncu çatışma, beyaz açık sorular.

**Yapay zekâ ile kart öner** hikâyeye uyan ve panodakileri tekrarlamayan yeni kartlar (sahneler, açığa çıkanlar,
zor seçimler) önerir. **Bölümlere göre diz** kartları her bölüm için bir sütunda sıralar. Genel bakış için
yakınlaştırma düğmelerini kullanın.

## Hikâye döngüleri {#story-loops}

Bir hikâye döngüsü, hikâyenizin adımlardan oluşan bir halka olarak biçimidir. Birini seçin:

- **Hikâye Çemberi**: sekiz adım; bir karakter bir şey ister, bilinmeyene geçer, bedelini öder ve değişmiş olarak
  döner.
- **Kahramanın Yolculuğu**: olağan dünyadan iksirle dönüşe on iki aşama.
- **Kishōtenketsu**: çatışma yerine bir dönemeçle dört bölüm.
- **Görev döngüsü**: kanca, hedef, engel, seçim, sonuç, ödül: yan görevler için iyidir.

Orada ne olduğunu yazmak için halkadaki bir adıma tıklayın; dolu adımlar yanar ve birleşir. **Yapay zekâ ile
doldur** her adımı hikâyeniz için doldurur ve sizin yazdığınız iyi adımları korur. **Bölüm planına çevir**
döngüden bir bölüm planı çıkarır ve bölümleri yazı masasına ekler.

## Tarayıcıda {#in-the-browser}

Hikâye Odası tarayıcı sürümünde de açılır: orada yazabilir, kartları düzenleyebilir ve döngüleri
doldurabilirsiniz. Yapay zekâ ve dışa aktarma masaüstü uygulamasında çalışır.
