<!-- source: 05db721a21 (guide/accounts.md) -->
# Hesaplar ve gizlilik

Bir hesap sunucusuna bağlı bir AssetForge derlemesi bir giriş ekranıyla açılır. **Ücretsiz kayıt ol**'u seçin,
giriş yapın ya da önce göz atmak için **Hesapsız ücretsiz dene**'yi seçin. Ücretsiz hesabın sınırı yoktur:
projelerinizi yedekler, böylece onları başka bir bilgisayarda açabilirsiniz; [web sürümünün](#use-assetforge-in-the-browser)
üretimi masaüstünüze göndermesini de sağlar. Dosyalarınız bilgisayarınızda kalır.

Kaynak koddan hesap sunucusu olmadan yapılan derlemeler (`account.config.json` boş) hiçbir zaman hesap istemez.

## Hesap oluşturun ve giriş yapın {#create-an-account-and-sign-in}

1. AssetForge'u açın ve **Kayıt ol**'u seçin. Adınızı, e-posta adresinizi ve en az 8 karakterlik bir parola girin.
2. Size **6 haneli bir kod** e-postalarız. Kodu yazın, içeridesiniz. E-postada kod yerine bir bağlantı varsa
   bağlantıya sağ tıklayın, adresini kopyalayın ve kod kutusuna yapıştırın. (Zaten tıkladınız mı? Geri dönün ve
   **E-postadaki bağlantıya tıkladım, giriş yap**'a basın.) E-posta gelmedi mi? İstenmeyen klasörüne bakın ya da
   **Kodu yeniden gönder**'i seçin.
3. Bir dahaki sefere AssetForge hemen açılır: oturum bu bilgisayarda Windows ile şifrelenmiş olarak saklanır.

**Şifremi unuttum**: giriş ekranında **Şifremi unuttum**'u seçin, e-postadaki kodu girin (ya da e-postanın
bağlantısını aynı şekilde yapıştırın) ve yeni bir parola seçin.

**İnternet yok**: bir kez giriş yaptıktan sonra AssetForge hesap sunucusuna ulaşmadan **14 gün** açılmaya devam
eder. Ardından bağlanıp yeniden giriş yapmanızı ister.

**Ayarlar → Hesabım** adınızı, parolanızı, kullanım paylaşımını ve bulut yedeğini değiştirir, oturumunuzu kapatır
ya da hesabı siler.

## AssetForge'u hesapsız kullanın {#use-assetforge-without-an-account}

Giriş ekranında **Hesapsız ücretsiz dene**'yi seçin. Bütün sayfalar ve stüdyolar açılır; projenizi dilediğiniz
kadar düzenleyip kaydedebilir, Unreal, ComfyUI ve araçlarınızı kurabilirsiniz. **Yapay zekâ istekleri ve üretim
başlatma 10 kez ücretsizdir**: Atölye'ye ya da asistana yazılan her mesaj, bir stüdyodaki her yapay zekâ ile
doldurma ya da üretme ve başlattığınız her üretim (kaç asset içerirse içersin) bir hak kullanır. Hata veren
istek sayılmaz. Bir dahaki sefere AssetForge doğrudan açılır.

- Üstteki çubuk kalan hakkı gösterir; tıklayınca kayıt açılır. Haklar bitince AssetForge sınırsız devam etmek
  için **Ücretsiz kayıt ol**'u (ya da giriş yapmayı) önerir. Yaptıklarınız kaybolmaz: gezinmek, düzenlemek ve
  kaydetmek açık kalır.
- Hak sayısı yalnızca bu bilgisayarda tutulur, hiçbir yere gönderilmez.
- Projeleriniz yalnızca bu bilgisayardadır. Yedeklemek için **Ayarlar → Hesabım**'ı açıp **Ücretsiz kayıt ol**'u
  (ya da **Hesabım var, giriş yap**'ı) seçin. Projeleriniz yerinde kalır ve giriş yapınca buluta gönderilir.
  İlk üretiminiz bitince AssetForge bunu bir kez hatırlatır; kartı kapatırsanız bir daha çıkmaz.
- Hesapsızken yalnızca bu kurulumun anonim sayımı gönderilir (bkz. [Gizlilik](#privacy)).
- Hesaptan çıkış yapınca giriş ekranı aynı seçenekle yeniden gelir.

## İlk giriş soruları {#first-run-questions}

Uygulama ilk açıldığında (hesapla ya da hesapsız) dört kısa soru sorar: AssetForge'u ne için kullanacağınız,
ekibinizin kaç kişilik olduğu, stüdyo ya da ekip adınız ve bizi nereden duyduğunuz. Her soru isteğe bağlıdır,
**Geç** pencereyi kapatır. Yanıtlar adınız, e-postanız ya da hesabınızla değil, bu kurulumun rastgele kimliğiyle
saklanır ve önce neyin geliştirileceğine karar vermeye yardım eder.

## Bulut yedeği {#cloud-backup}

**Projelerimi ve tercihlerimi hesabıma yedekle** açıkken (Ayarlar → Hesabım, varsayılan olarak açık) açık proje her
kayıttan birkaç saniye sonra yüklenir; AssetForge giriş yaptığınızda, proje değiştirdiğinizde ve birkaç dakikada
bir değişiklik olup olmadığına bakar.

- **Neler yüklenir:** proje dosyası (Proje Kitabı, asset listesi, hatlar, oyun tasarımı, evren, oyun verisi, yayın
  ayarları) ve tercihleriniz (dil, model, ticari mod, eşzamanlılık, arama ve güncelleme seçimleri).
- **Neler asla yüklenmez:** API anahtarları ve belirteçler (`api_key`, `token`, `secret`, `password` gibi
  adlandırılmış alanlar, anahtara benzeyen değerler, `Authorization` başlık satırları), klasör yolları, sunucu
  adresleri, gömülü dosyalar (`data:` içeriği), üretilen modeller, görseller, sesler ve Unreal projesi. Kart kaç
  gizli alanın dışarıda bırakıldığını gösterir; bunlar bilgisayarınızdaki projede kalır.
- **Başka bir bilgisayar:** aynı hesapla giriş yapın, **Ayarlar → Hesabım → Buluttaki projeler**'i açın ve bir
  projede **İndir**'i seçin. Boş bir klasör seçin; proje orada açılır ve aynı bulut kopyasına bağlı kalır.
  Tercihler o bilgisayardaki ilk girişte bir kez gelir.
- **Yeniden kurdunuz ya da taşıdınız mı?** Proje klasörü bulut kopyasının kimliğini içeren küçük bir
  `.forge-cloud.json` dosyası tutar; böylece yeniden kurulumdan sonra aynı klasör aynı bulut projesine yeniden
  bağlanır (iki taraf birleştirilir). Kopyalanmış bir klasör ayrı bir bulut projesi olur. Bir klasörün bağını
  koparmak için dosyayı silin.
- **İki yerde değişiklik:** bulut kopyası bu bilgisayarın son eşitlemesinden bu yana değiştiyse ikisi birleştirilir
  (farklı asset'ler, hatlar ve bölümler iki taraftan da korunur; ikisi de aynı alanı değiştirdiyse bu bilgisayar
  kazanır). **Şimdi eşitle** bunu hemen yapar.
- **Sınırlar:** hesap başına en fazla 50 proje ve proje dosyası başına 4 MB.
- **Buluttan sil** (çöp kutusu simgesi) yalnızca bulut kopyasını siler. Yedekleme açıksa açık proje bir sonraki
  kayıtta yeniden yüklenir.
- **Kapatın**, artık hiçbir şey yüklenmez; bulutta zaten olan, siz onu ya da hesabınızı silene kadar kalır.

## AssetForge'u tarayıcıda kullanın {#use-assetforge-in-the-browser}

**[herkanuzun.github.io/AssetForge/app/](https://herkanuzun.github.io/AssetForge/app/)** adresini herhangi bir
tarayıcıda açın (telefon, tablet, Mac, Linux ya da başka bir bilgisayar): kurulacak bir şey yok. **Oyun Tasarımı,
Hikâye Odası, Evren, Oyun Verisi, Proje Kitabı** ve **Hatlar** düzenlenir. Diğer sayfalar da (Üretim kuyruğu,
Kütüphane ve stüdyolar) menüde ekran simgesiyle görünür: masaüstü uygulamasında çalışırlar, açınca ne yaptıklarını
anlatırlar. [Giriş sayfasında](https://herkanuzun.github.io/AssetForge/) aynı bağlantı ve Windows indirmesi vardır.

Uygulama **Başlangıç** sayfasında açılır: üç renkli şeritte tarayıcıda hemen çalışanlar, ücretsiz hesapla açılanlar
(hesapsız denerken sarı bir kilitle işaretli) ve masaüstü uygulamasında çalışanlar görünür. Menü aynı renkleri
kullanır, altta kısa bir açıklama vardır.

- **Hesapla** bulut projelerinizi düzenler. Değişiklikler siz yazarken hesabınıza kaydedilir; aynı hesaptaki bir
  masaüstü onları birkaç dakika içinde alır (iki yerde yapılan değişiklikler birleştirilir).
- **Hesapsız** (giriş ekranında **Hesapsız ücretsiz dene**) projeniz yalnızca o tarayıcıda tutulur ve sunucuya
  hiçbir şey gitmez: denerken bir proje. Tarayıcının site verilerini temizlemek onu siler. Sonra **Ücretsiz kayıt
  ol**'u seçerseniz (üst çubuktan, Ayarlar'dan ya da proje seçiciden) hesabınıza taşınır ve bulutta açılır.
  Sığmayan projeler (50'den fazlası ya da 4 MB'tan büyükler) tarayıcıda kalır.
- Başka bir projeyi açmak, yenisini başlatmak ya da birini silmek için üstteki proje adına tıklayın.
- **Ayarlar**'da hesabınız, parolanız, kullanım paylaşımı ve arayüz dili vardır.
- Üretim masaüstünüzde yapılır: bkz. [Web'den masaüstünüzde üretin](#produce-on-your-desktop-from-the-web).
  Bölümleri yapay zekâ ile doldurma, Kütüphane, Animasyon ve Yayın bir bilgisayardaki dosya ve araçlara ihtiyaç
  duyar; bu yüzden masaüstü uygulamasında kalır. Düğmeleri bunu söyler.
- Oturumunuz o tarayıcıda tutulur. Ortak bilgisayarlarda **Çıkış yap**'ı kullanın.

## Web'den masaüstünüzde üretin {#produce-on-your-desktop-from-the-web}

Üretim Blender, Unreal, yerel modeller ve dosyalar için yer ister; bu yüzden her zaman bir bilgisayardaki
AssetForge'da yapılır. Web sürümü işi oraya gönderir:

1. AssetForge'u Windows bilgisayarınıza kurun ve aynı hesapla giriş yapın. Açık bırakın (simge durumunda olabilir).
2. Tarayıcıda **Hatlar**'ı açın, bir hat seçin ve **Masaüstünde üret**'e basın. Asset'leri seçin (bir seferde en
   çok 50) ve **Masaüstüne gönder**'e basın. Pencere işi hangi bilgisayarın yapacağını gösterir: açık olan birkaç
   saniye içinde başlar; kapalı olan, AssetForge açıldığında sıradakileri alır.
3. Proje o bilgisayarda yoksa masaüstü onu indirir (**Belgeler/AssetForge/** altına, projenin adıyla); varsa önce
   buluttaki son değişiklikleri alır. Sonra her iş gibi üretir: **Üretim** sayfasında görürsünüz ve bildirim
   gelir. Dosyalar o proje klasörüne kaydedilir.
4. Bitince asset'ler üretildi olarak işaretlenir ve proje buluta geri gider; web sürümü bunu gösterir. Hatlar
   sayfasındaki (ve **Ayarlar → Hesabım**'daki) **Masaüstüne gönderilen işler** listesi her işin durumunu ve kaç
   asset'in bittiğini gösterir.

- Sıradaki bir iş web'den iptal edilebilir. Başlamış bir iş masaüstünün **Üretim** sayfasından durdurulur.
- Masaüstü web işlerini birer birer, kendi kuyruğunun yanında ve kendi ayarları, anahtarları ve bütçeleriyle yapar.
- Bir bilgisayarda **kapatmak** için: **Ayarlar → Hesabım → Web'den gelen üretimi bu bilgisayarda çalıştır**.
  Bulut yedeği kapalıyken bilgisayar iş kuyruğuyla hiç konuşmaz.
- Sunucudan yalnızca iş (proje, hat ve asset kimlikleri) ve durumu geçer, kısa bir özetle (asset adları, kaçının
  bittiği). Modeller, görseller, sesler ve klasör yolları hiç geçmez.
- Hesapsız web sürümü iş gönderemez: masaüstünün kimin işlerini alacağını bilmesi gerekir.

## Gizlilik {#privacy}

| Hesabınızla saklanan | Ne zaman |
|---|---|
| E-posta adresi, ad | Kayıtta |
| Kayıt zamanı, uygulamanın son açık olduğu zaman, kaç kez açıldığı, açık olduğu günler | Her açılışta ve açıkken günde bir kez |
| AssetForge sürümü, Windows sürümü, arayüz dili | Her açılışta |
| Hangi sayfaları açtığınız (yalnızca sayfa adı ve zaman) | Yalnızca **Hangi sayfaları açtığımı paylaş**'ı açarsanız (varsayılan olarak kapalı) |
| Anahtarlar, belirteçler, yollar ya da medya olmadan proje dosyalarınız ve tercihleriniz | **Bulut yedeği** açıkken (varsayılan olarak açık); bkz. [Bulut yedeği](#cloud-backup) |
| Giriş yapmış her masaüstü: rastgele bir kimlik, bilgisayarın adı, AssetForge sürümü, Windows sürümü, web işlerini alıp almadığı, en son ne zaman açık olduğu | Giriş yapılmış ve bulut yedeği açıkken 15 saniyede bir; 90 gün görünmezse silinir |
| Web'den gönderilen işler: proje, hat, asset kimlikleri, işi hangi bilgisayarın aldığı, durumu ve kısa bir özet (asset adları, kaçının bittiği) | Gönderdiğinizde; 30 gün sonra silinir |

| Bu kurulum için saklanan, hesapla ya da hesapsız (hesaba bağlanmaz) | Ne zaman |
|---|---|
| Rastgele bir kurulum kimliği, AssetForge sürümü, Windows sürümü, arayüz dili, hesapla mı açık olduğu, ilk ve son açık olduğu zaman | Her açılışta ve günde bir kez; **Kaç kişinin kullandığını saymaya katıl**'ı kapatmadıkça |
| İlk giriş yanıtlarınız: ne için kullandığınız, ekip büyüklüğü, stüdyo ya da ekip adı, nereden duyduğunuz | Yalnızca doldurursanız |

Hesapsızken kalan ücretsiz deneme hakkı yalnızca bu bilgisayarda (`install.json` içinde) tutulur, hiçbir yere
gönderilmez.

**Asla gönderilmez:** API anahtarları, belirteçler, klasör yolları, bilgisayarınızdaki dosyalar, üretilen modeller,
görseller ve sesler, asistan sohbetleri ve yapay zekâ kutularına yazdığınız istemler.

Bulut projelerinizi yalnızca siz okuyabilirsiniz: her istek, yalnızca çağıranın kendi satırlarına dokunan bir
veritabanı fonksiyonundan geçer. Geliştiricinin yöneticileri Supabase'de boyutlarını ve sayılarını görebilir.

- **Kullanım paylaşımı** **Ayarlar → Hesabım**'dan her zaman açılıp kapatılabilir. Kapatmak geçmiş sayfa
  kayıtlarınızı da siler.
- **Kaç kişinin kullandığını saymaya katıl** (Ayarlar → Hesabım, varsayılan olarak açık) her zaman kapatılabilir.
  Kapatmak bu kurulumun kaydını ve ilk giriş yanıtlarını sunucudan siler ve kuruluma yeni bir rastgele kimlik
  verir. 13 ay hiç açılmayan kurulumun kaydı kendiliğinden silinir. Ağ adresiniz hiç saklanmaz: tek bir ağ sayımı
  doldurmasın diye yalnızca özeti bir gün tutulur.
- **Hesabı sil** (Ayarlar → Hesabım) hesabınızı ve tüm kayıtlarını, projelerinizin ve tercihlerinizin bulut
  kopyaları dahil, sunucudan siler. Bilgisayarınızdaki proje klasörleri kalır.
- Veriler geliştiricinin [Supabase](https://supabase.com) projesinde saklanır ve yalnızca yöneticilerine görünür.
  Satılmaz ve paylaşılmaz.
- Bilgisayarınızdaki oturum Windows ile şifrelenir (API anahtarlarıyla aynı koruma).
- Giriş ekranı duyurularını ve planlarını belge sitesinden (GitHub Pages'teki `news.json`) en çok 6 saatte bir
  indirir. İstek sizinle ilgili hiçbir şey taşımaz: hesap, çerez ya da sürüm yok.

## Hesap sunucusunu kurun (geliştiriciler) {#set-up-the-account-server-maintainers}

Hesaplar ücretsiz bir Supabase projesi kullanır: e-postayla kayıt, kodlar, parola sıfırlama ve veritabanı. Uygulama
onunla doğrudan konuşur; çalıştırmanız gereken kendi sunucunuz yoktur.

1. [supabase.com](https://supabase.com)'da bir proje oluşturun (ücretsiz plan yeterli).
2. **SQL Editor** → [`server/accounts.sql`](../../server/accounts.sql) dosyasını yapıştırıp çalıştırın. `af_profiles`
   ve `af_usage` tablolarını ve uygulamanın çağırdığı fonksiyonları oluşturur. Yeniden çalıştırmak güvenlidir.
   Tablolar doğrudan okunamaz ya da yazılamaz: her çağrı yalnızca çağıranın kendi kaydına dokunan bir fonksiyondan
   geçer ve kullanıcıları yalnızca yöneticiler listeleyebilir.
   Ardından [`server/cloud.sql`](../../server/cloud.sql) dosyasını aynı şekilde çalıştırın: bulut yedeği için aynı
   kurallarla (herkes yalnızca kendi satırlarına ulaşır) `af_projects` ve `af_user_settings` tablolarını ekler. O
   çalışana kadar uygulamanın bulut kartı "Sunucuda bulut depolama kurulu değil" der.
   Ardından [`server/guests.sql`](../../server/guests.sql) dosyasını çalıştırın: anonim kurulum sayımı ve ilk giriş
   yanıtları. Tabloları uygulamanın hiç okuyamadığı özel `af_private` şemasındadır; uygulama yalnızca üç sınırlı
   işlevle kendi kurulumunu ekleyebilir (tek ağdan günde en fazla 20, toplamda 5000 yeni kurulum) ve özeti
   yalnızca yöneticiler okur.
   Ardından [`server/remote.sql`](../../server/remote.sql) dosyasını çalıştırın: web sürümü üretimi bir masaüstüne
   gönderebilsin diye `af_devices` ve `af_remote_jobs`. Herkes yalnızca kendi bilgisayarlarına ve işlerine ulaşır;
   bir işi yalnızca gönderenin kendi bilgisayarlarından biri alabilir ve aynı anda en çok 20 iş bekleyebilir.
   Çalıştırılana kadar masaüstü sessiz kalır, web sürümü "Sunucuda masaüstüne iş gönderme kurulu değil" der.
3. **Authentication → Sign In / Providers → Email**: açık. İnsanların adreslerini bir kodla doğrulaması için
   **Confirm email**'i açık bırakın.
4. **Authentication → Emails → SMTP Settings**: kendi e-posta göndericinizi kurun. Supabase'in yerleşik göndericisi
   yalnızca projenizin ekip üyelerine ve saatte birkaç e-posta gönderir: diğer herkes kayıtta "Hesap sunucusu bu
   adrese henüz e-posta gönderemiyor" hatası alır. O zamana kadar **Confirm email**'i kapatabilirsiniz: insanlar
   kayıttan hemen sonra içeri girer, ama adresin onlara ait olduğunu kimse denetlemez ve parola sıfırlama yine
   e-posta gerektirir. [Brevo](https://www.brevo.com) ile (ücretsiz plan: günde 300 e-posta):
   1. Brevo'da **Senders, Domains & Dedicated IPs → Senders → Add a sender**: ad `AssetForge` ve e-postaların
      geleceği adres. Brevo onaylamak için o adrese bir kod gönderir. Kendi alan adınızdaki bir adres (alan adı
      **Domains** altında doğrulanmış) istenmeyen klasörüne ücretsiz bir posta kutusundan daha seyrek düşer.
   2. **SMTP & API → SMTP → Generate a new SMTP key**. Anahtarı kendinize saklayın: sizin adınıza e-posta
      gönderebilir.
   3. Supabase'de **Enable custom SMTP**'yi açın ve doldurun: gönderen e-postası = 1. adımdaki adres, gönderen adı
      `AssetForge`, sunucu `smtp-relay.brevo.com`, bağlantı noktası `587`, kullanıcı adı = Brevo'nun SMTP
      sayfasında gösterilen **Login** (`@smtp-brevo.com` ile biter), parola = SMTP anahtarı.
   4. **Authentication → Rate Limits**: e-posta sınırı saatte 30 ile başlar; çok kişi aynı anda kaydoluyorsa
      yükseltin. Günlük kotanızın epey altında tutun (Brevo'nun günde 300'üyle saatte 50 pay bırakır).
   5. Tek bir kişinin kotayı atılık hesaplarla tüketmemesi için **SQL Editor**'de
      [`server/signup-limit.sql`](../../server/signup-limit.sql) dosyasını çalıştırın, ardından **Authentication →
      Auth Hooks → Before User Created** altında **Postgres**'i ve `public.af_before_user_created` fonksiyonunu
      seçin. Her ağ o zaman günde en fazla 5 hesap açabilir (başka bir sayı için dosyadaki `max_per_day` değerini
      değiştirip yeniden çalıştırın). Adres yalnızca özet olarak tutulur ve bir gün sonra silinir; IPv6'da sayım /64
      blok başınadır, çünkü tek bir bağlantı onun içinde adres değiştirebilir. Ortak bir adresin arkasındaki
      insanlar (bir okul, bir ofis) de 5'i paylaşır.
5. **Authentication → Emails → Templates** (kendi göndericiniz kurulunca düzenlenebilir):
   [`server/email/confirm-signup.html`](../../server/email/confirm-signup.html) dosyasını **Confirm signup**'a,
   [`server/email/reset-password.html`](../../server/email/reset-password.html) dosyasını **Reset password**'e
   yapıştırın (konu satırı her dosyanın başındaki yorumdadır). 6 haneli kodu Türkçe ve İngilizce gösterirler;
   altında yapıştırmayı tercih edenler için bağlantı vardır. **Security** altında **Password changed**'i açın ve
   [`server/email/password-changed.html`](../../server/email/password-changed.html) dosyasını yapıştırın: parolası
   değiştiğinde kişiyi uyarır, böylece bunu yapan o değilse fark eder. E-postalardaki logo bu GitHub deposundan
   yüklenir. Supabase'in varsayılan, yalnızca bağlantı içeren e-postalarıyla insanlar bağlantıyı kod kutusuna
   yapıştırır; bu çalışır ama daha zahmetlidir.
6. **Project Settings → API Keys**: **Project URL**'yi ve **Publishable key**'i (`sb_publishable_…` ya da eski
   `anon` anahtarı) kopyalayın. **secret** / `service_role` anahtarını asla kullanmayın: uygulamaya gömülen her şeyi
   herkes okuyabilir ve o anahtar tüm veritabanını açar. Kurulum komutu ve uygulama onu reddeder.
7. Derlemeyi bağlayın:

   ```
   npm run account:setup -- https://<project>.supabase.co sb_publishable_...
   ```

   Adresi, anahtarı, kayıt ayarlarını ve SQL'in çalıştığını denetler, ardından `account.config.json` dosyasını
   yazar. Onu commit'leyin; bundan sonraki her derleme hesap ister (`npm run dev` de).
8. Önce uygulamada kaydolun: **ilk hesap kendiliğinden yönetici olur**. Sonradan başka birini yönetici yapmak için
   **SQL Editor**'de:

   ```sql
   update public.af_profiles set role = 'admin' where email = 'them@example.com';
   ```

   Bir sonraki açılıştan sonra görür. **Ayarlar → Hesabım → Kullanıcılar** herkesi listeler: ne zaman katıldıkları,
   en son ne zaman görüldükleri, sürüm, açılış sayısı, son 30 gündeki aktif günler ve en çok görüntülenen
   sayfalar; arama ve CSV kopyalama ile. Aynı veriler Supabase → **Table Editor**'dedir (`af_profiles`,
   `af_usage`, `af_projects`, `af_user_settings`).
   Üstündeki **Kurulumlar ve ilk giriş soruları** hesaplı ve hesapsız kurulumları, sonradan hesap açan
   misafirleri, son bir haftada açık kurulumları, sürümleri ve girilen stüdyo adlarıyla ilk giriş yanıtlarını sayar.

**Birinin erişimini kaldırın**: Supabase → **Authentication → Users** → kullanıcıyı silin. Uygulaması bir sonraki
açılışta ya da bir saat içinde giriş ister.

**Ücretsiz planda duraklatma**: Supabase, bir hafta hiç istek almayan ücretsiz bir projeyi duraklatır. İnsanlar
AssetForge'u kullandıkça uyanık kalır. Duraklatılırsa giriş yapmış kişiler 14 gün çevrim dışı çalışmaya devam eder;
projeyi Supabase panosundan geri yükleyin.

**Hesapları kapatın**: `npm run account:setup -- --off`, ardından derleyin.

## Giriş ekranındaki duyurular ve planlar (geliştiriciler) {#announcements-and-plans-on-the-sign-in-screen-maintainers}

Giriş ekranının sol yarısı AssetForge'un ne yaptığını, dönen duyuruları ve üyelik planlarını gösterir. Bunlar
belge sitesinin `https://herkanuzun.github.io/AssetForge/news.json` adresinde yayınladığı
[`docs/news.json`](../../../news.json) dosyasından gelir; dosyayı düzenleyip `main`'e gönderin, kurulu uygulamalar
güncelleme gerekmeden 6 saat içinde alır. İnternet yoksa uygulama son indirdiği kopyayı ya da yerleşik içeriği
gösterir.

```json
{
  "items": [
    {
      "id": "bahar",
      "kind": "promo",
      "title": { "tr": "Bahar kampanyası", "en": "Spring offer" },
      "body": { "tr": "…", "en": "…" },
      "url": "https://example.com/kampanya",
      "cta": { "tr": "İncele", "en": "See the offer" },
      "from": "2027-03-01",
      "until": "2027-03-31"
    }
  ],
  "plans": [
    {
      "id": "pro",
      "name": "Pro",
      "price": { "tr": "Yakında", "en": "Coming soon" },
      "note": { "tr": "…", "en": "…" },
      "features": [{ "tr": "…", "en": "…" }],
      "highlight": false,
      "url": "https://example.com/pro",
      "cta": { "tr": "Haber ver", "en": "Notify me" }
    }
  ]
}
```

- `kind`: `news` (Yenilik), `promo` (Kampanya), `event` (Etkinlik) ya da `tip` (İpucu). Her metin düz bir dize ya
  da `{ "tr": …, "en": … }` olabilir.
- Yalnızca düz metin, HTML yok. Bağlantılar `https://` olmalı ve tarayıcıda açılır.
- `from` / `until` (YYYY-AA-GG, dahil) duyuruyu zamanlar. En çok 8 duyuru ve 4 plan gösterilir; uzun metinler
  kısaltılır (başlık 90, metin 320 karakter).
- `FORGE_NEWS_URL=<adres>` geliştirme derlemesini başka bir akışa yönlendirir, `FORGE_NEWS_URL=off` kapatır.

## Web sürümünü yayınlayın (geliştiriciler) {#host-the-web-version-maintainers}

Web sürümü aynı Supabase projesiyle doğrudan konuşan statik bir sitedir; çalıştırılacak bir sunucu yoktur.
Bu deponun **Docs** iş akışı onu zaten belge sitesine, giriş sayfasının (`scripts/landing.mjs`) yanına `/app/`
olarak derler; belgelere ya da arayüze dokunan her `main` gönderiminde.

Başka bir yerde yayınlamak için:

1. Projelerin saklanabilmesi ve masaüstüne gönderilebilmesi için `server/cloud.sql` ve `server/remote.sql`
   dosyalarını çalıştırın (yukarıya bakın).
2. Derleyin: `npm run build:cloud`. Site `out/cloud` klasörüne yazılır (bir `index.html` ve bir `assets` klasörü;
   bağlantılar görelidir, böylece her yoldan çalışır). `account.config.json` dosyasındaki adresi ve publishable
   anahtarı kullanır; içerik güvenlik politikası da yalnızca o adrese bağlantıya izin verir.
3. `out/cloud` klasörünü herhangi bir statik sunucuya koyun (Cloudflare Pages, Netlify, Vercel, GitHub Pages, kendi
   web sunucunuz).
4. E-postalardaki bağlantılar oraya gitsin diye Supabase → **Authentication → URL Configuration**'da **Site URL**'yi
   sitenin adresine ayarlayın.

`npm run dev:cloud` üzerinde çalışırken onu yerelde `http://localhost:5190` adresinde sunar.
