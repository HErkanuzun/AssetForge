<!-- source: 7838150398 (guide/agents.md) -->
# Yapay zekâ ajanları ve MCP

## Yapımcı (Ctrl+J) {#the-producer-ctrlj}

**Yapımcı**, AssetForge'un içindeki asistandır. Hangi sayfada olduğunuzu ve hangi asset'leri seçtiğinizi bilir;
projeye bakabilir, asset yazıp düzenleyebilir, Proje Kitabı'nı okuyup güncelleyebilir, hat başlatabilir, işleri
ve önizlemeleri inceleyebilir, animasyon üretebilir ve Unreal'da Python çalıştırabilir. Kredi harcayan, veri
silen ya da Unreal'ı değiştiren her şey önce **Onayla / Reddet** sorar. Sohbetler proje başına kaydedilir.

## Dil modelleri {#language-models}

**Ayarlar → Yapay zekâ modelleri** altında her görev için modeli seçin: asistan, istem motoru ve görsel
denetimleri. Claude'un yanında OpenAI uyumlu herhangi bir sağlayıcıyı (OpenRouter, Ollama, LM Studio, vLLM…),
tamamen yerel modeller de dahil, ekleyebilirsiniz. Yanıtlar arayüz dilini izler.

## AssetForge'u Claude Code ya da Claude Desktop'tan kullanın (MCP sunucusu) {#use-assetforge-from-claude-code-or-claude-desktop-mcp-server}

AssetForge, `http://127.0.0.1:9560/mcp` adresinde belirteçle korunan bir MCP sunucusu çalıştırır. **Ayarlar →
MCP ve dış araçlar** bağlantı noktasını ve belirteci gösterir, Claude Code ve Claude Desktop için yapıştırmaya
hazır kurulum verir. Araçlar [MCP araçları başvurusunda](../reference/mcp.md) listelenir; adları ve
parametreleri sabittir (bkz. [API kararlılığı](../FORMAT.md#mcp-api)).

Claude Code için sayfa buna benzer bir komut gösterir (sizin belirtecinizle); Claude Desktop için `mcp-remote`
üzerinden bağlanan bir yapılandırma parçası gösterir:

```sh
claude mcp add --transport http assetforge http://127.0.0.1:9560/mcp --header "Authorization: Bearer <token>"
```

## Başka MCP sunucularını AssetForge içinde kullanın (MCP istemcisi) {#use-other-mcp-servers-inside-assetforge-mcp-client}

Aynı ayar sayfasından dış MCP sunucuları (Blender MCP, Unreal MCP, bir dosya sistemi sunucusu…) ekleyin.
Araçları Yapımcı'ya ve **Ajan Görevi** düğümlerine açılır.

## Ajan Görevi düğümü {#agent-task-node}

**Ajan Görevi** düğümü bir ajanı hat adımı olarak çalıştırır: API üzerinden ya da Claude Code veya Codex CLI
aboneliğinizle, AssetForge'un MCP araçları ve izin verdiğiniz dış MCP sunucularıyla. Bir ajan adımının terminal
erişimi siz açmadıkça kapalıdır; paylaşılan bir projede yalnızca sahip açabilir.

### Dış araçlar ve terminal için izin {#agent-permission}

Hat içinde ajan dış MCP araçlarını ve terminali her seferinde sormadan kullanır. Bu yüzden bunu yapacak bir Ajan
Görevi, siz **bu bilgisayarda, bu proje için** izin verene kadar çalışmaz:

- Hattı ya da toplu üretimi masaüstünde başlattığınızda AssetForge bir kez sorar; araçları, terminal ayarını ve
  görev metnini gösterir. **İzin ver ve başlat** cevabı hatırlar.
- Yapımcı'nın, web sürümünün ya da ekibinizden birinin web üzerinden başlattığı üretimde soru sorulmaz: önce
  **Hatlar**'da düğümü seçip **İzin ver**'e basın. İzin yoksa adım ajan başlamadan durur ve nedenini söyler.
- İzin, izin verdiğiniz içeriğe bağlıdır: görev metni, araçlar (ya da ayarları, ya da düğüm tüm sunucuları
  kullanıyorsa yeni açılan bir sunucu), terminal ayarı, motor ya da ön kontrol değişirse yeniden sorulur.
  Düğümdeki **İzni kaldır** izni geri alır.
- İzinler projede değil bu bilgisayarda tutulur; başkasından gelen bir proje yanında izin getiremez.

Ajan bitince yalnızca adımın çıktı klasörünün içindeki, türü bilinen (model, görsel, ses ya da veri) dosyalar
kullanılır; klasörün dışını gösteren bir bağ adımı durdurur. Kalite kontrolünün geri bildirimi ajana temizlenmiş
ve kısaltılmış olarak gider.

### Ön kontrol becerisi {#agent-precheck}

**Ön kontrol (beceri)** → **Asset brief denetimi**, ajan başlamadan önce [asset-intake becerisini](#skills)
çalıştırır. Üretimi engelleyen bir eksik varsa (örneğin boyutu hakkında hiçbir bilgi olmayan bir araç) ajan
çalışmaz ve adım neyin eksik olduğunu önerilen değeriyle söyler. Yoksa bütçe, stil ve önerilen değerler ajanın
görevine eklenir. Küçük bir yapay zekâ isteği harcar.

## Beceriler {#skills}

Beceriler, AssetForge ile gelen, tek bir dar iş için sürümlü küçük yapay zekâ adımlarıdır. Her birinin sabit bir
girdisi ve çıktısı, bir risk sınıfı ve süre, yanıt uzunluğu ve maliyet sınırları vardır. AssetForge her sonucu
kullanmadan önce denetler ve kabul edilen ya da reddedilen her çalıştırmanın kaydını proje klasöründe
`jobs/skill-runs.jsonl` dosyasında tutar.

| Beceri | Ne yapar |
| --- | --- |
| `asset-intake` | Asset'in tanımını Proje Kitabı ile okur: tür, üçgen bütçesi, doku çözünürlüğü, platform, stil kuralları, eksikler (önerilen değerleriyle), riskler ve üretime hazır olup olmadığı. |
| `pipeline-selection` | Bir asset için projedeki hatlardan en uygununu nedeni ve alternatifleriyle önerir. Gereken servisler ve bunlardan hangilerinin bağlı olmadığı hattın adımlarından hesaplanır. |

İkisi de yalnızca okur (risk sınıfı R0): hiçbir şey üretmez, değiştirmez ya da başlatmaz; aracı, dosyası ya da
terminali yoktur ve onaysız çalışır. Yazacak, kredi harcayacak ya da terminal kullanacak beceriler her
çalıştırmada onay isterdi; henüz böyle bir beceri yok. Beceriler yalnızca AssetForge'un kendisinden yüklenir,
asla bir projeden ya da internetten. Yapımcı ve MCP istemcileri bunları `list_skills` ve `run_skill` araçlarıyla
kullanır.
