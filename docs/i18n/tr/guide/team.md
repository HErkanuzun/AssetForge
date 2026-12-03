<!-- source: c57c6ec112 (guide/team.md) -->
# Ekip olarak çalışmak

AssetForge kendi arayüzünü bir tarayıcıya sunabilir; böylece birkaç kişi tek bir bilgisayardaki tek bir proje
üzerinde çalışır. Her şey o bilgisayarda çalışır; diğerlerinin yalnızca bir tarayıcıya ihtiyacı vardır.

## Açmak {#turn-it-on}

**Ayarlar → Web ve paylaşım**:

1. **Sunucu açık.** Varsayılan olarak yalnız bu bilgisayarı dinler. Aynı ağdaki başkalarının bağlanabilmesi için
   **yerel ağ**'ı seçin.
2. **Sahip hesabı**'nı oluşturun (ad ve en az 8 karakterlik bir parola). Sahip, Ayarlar dahil her şeyi
   yapabilir.
3. Bir rol, geçerlilik süresi (1 saatten 1 haftaya) ve kaç kişinin kullanabileceği ile **Davet oluştur**'a
   basın. Kopyalanan bağlantıyı gönderin. Kişiler bağlantıyı açar, bir ad ve parola seçer ve katılır.

| Rol | Yapabildikleri |
|---|---|
| Sahip | Ayarlar, anahtarlar, oyun derlemeleri ve ajan adımları için terminal erişimi dahil her şey |
| Editör | Üretir ve düzenler: asset'ler, hatlar, brief'ler, animasyon, evren, oyun verisi, satış paketleri, mağaza görselleri, fragmanlar |
| İzleyici | Yalnızca bakar |

**Kişiler** kimlerin bağlı olduğunu gösterir. Bir rolü değiştirebilir ya da bir hesabı kaldırabilir (açık
bağlantısı kapanır) ve davet bağlantılarını iptal edebilirsiniz.

Düzenlemeler birleştirilir: iki kişi aynı anda farklı asset'leri, hatları ya da düğümleri değiştirdiğinde iki
değişiklik de korunur. Aynı alanı değiştirirlerse son kaydeden kazanır.

## Yalnızca sunucu {#server-only}

**Açılışta pencere açılmasın (yalnızca sunucu)** ya da AssetForge'u `--headless` ile başlatmak, yalnız sunucuyu
bir tepsi simgesiyle çalıştırır. Sunucu açıkken pencereyi kapatmak da AssetForge'u tepside çalışır durumda
tutar.

## Ağınızın dışından erişim {#access-from-outside-your-network}

Yerel ağda bağlantı düz HTTP'dir. Uygulamaya başka bir yerden ya da güvenmediğiniz bir ağdan ulaşmak için bir
bağlantı noktası açmak yerine **Tailscale** (önerilen) ya da **Cloudflare Tunnel** gibi bir tünel kullanın. API
anahtarları ana bilgisayarda kalır ve asla tarayıcılara gönderilmez.
