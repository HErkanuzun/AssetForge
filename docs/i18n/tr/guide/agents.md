<!-- source: 565fe0727d (guide/agents.md) -->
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
