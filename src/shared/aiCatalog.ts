// SPDX-License-Identifier: AGPL-3.0-only
// Ayarlar → Hızlı bağlantı kataloğu: yapay zekâ servisleri kategori kategori, her birinin en iyi olduğu alanla.
// Durum dürüst tutulur: "ready" yalnızca AssetForge'un gerçekten bağlanıp kullandığı servisler; "planned" henüz
// bağlanmayanlar (yalnızca bilgi ve sitesi). OpenAI uyumlu dil modeli servislerinin bağlantı bilgisi (LLM_SERVICES)
// ve anahtar doğrulandıktan sonra hangi modelin seçileceği (pickModel) de burada. Bu modül saf: Electron'a bağlı değil.
import { L } from './i18n'
import type { ConnectService } from './types'

// ── OpenAI uyumlu dil modeli servisleri ────────────────────────────────────────────────────────────────────────────────

export type LlmKeyService = 'openai' | 'gemini' | 'xai' | 'deepseek' | 'mistral' | 'groq'

export interface LlmServiceSpec {
  name: string
  baseUrl: string
  /** Anahtar oluşturma sayfası */
  keyUrl: string
  /** Panoda aranan anahtar biçimi (düzenli ifade gövdesi) */
  key: string
  /** Kullanıcıya gösterilen başlangıç ("AIza", "xai-" …); önek yoksa boş */
  hint: string
  /** Görselleri anlar mı (kalite kontrol görevine atanabilir) */
  vision: boolean
  /** Anahtar doğrulanınca /models listesinden seçilecek model: sırayla denenen kalıplar */
  prefer: RegExp[]
}

export const LLM_SERVICES: Record<LlmKeyService, LlmServiceSpec> = {
  openai: {
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    keyUrl: 'https://platform.openai.com/api-keys',
    key: 'sk-(?!ant-)(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}',
    hint: 'sk-',
    vision: true,
    prefer: [/^gpt-\d+(?:\.\d+)*$/, /^gpt-\d+(?:\.\d+)*-mini$/, /^gpt-4o$/]
  },
  gemini: {
    name: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    keyUrl: 'https://aistudio.google.com/app/apikey',
    key: 'AIza[0-9A-Za-z_-]{35}',
    hint: 'AIza',
    vision: true,
    prefer: [/^gemini-\d+(?:\.\d+)*-flash$/, /^gemini-\d+(?:\.\d+)*-pro$/, /^gemini-\d+(?:\.\d+)*-flash/, /^gemini-/]
  },
  xai: {
    name: 'xAI Grok',
    baseUrl: 'https://api.x.ai/v1',
    keyUrl: 'https://console.x.ai',
    key: 'xai-[A-Za-z0-9]{20,}',
    hint: 'xai-',
    vision: true,
    prefer: [/^grok-\d+(?:\.\d+)*$/, /^grok-\d+(?:\.\d+)*-latest$/, /^grok-/]
  },
  deepseek: {
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    key: 'sk-[A-Za-z0-9]{32,}',
    hint: 'sk-',
    vision: false,
    prefer: [/^deepseek-chat$/, /^deepseek-/]
  },
  mistral: {
    name: 'Mistral',
    baseUrl: 'https://api.mistral.ai/v1',
    keyUrl: 'https://console.mistral.ai/api-keys',
    key: '[A-Za-z0-9]{32}',
    hint: '',
    vision: false,
    prefer: [/^mistral-medium-latest$/, /^mistral-large-latest$/, /^mistral-small-latest$/, /^mistral-/]
  },
  groq: {
    name: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    keyUrl: 'https://console.groq.com/keys',
    key: 'gsk_[A-Za-z0-9]{40,}',
    hint: 'gsk_',
    vision: false,
    prefer: [/gpt-oss-120b/, /kimi-k2/, /llama-4-maverick/, /70b/, /./]
  }
}

export const isLlmKeyService = (s: string): s is LlmKeyService => s in LLM_SERVICES

const host = (url: string): string => {
  try {
    return new URL(url).host.toLowerCase()
  } catch {
    return ''
  }
}

/** Sağlayıcının adresi hangi servise ait (yoksa null) */
export function llmServiceOf(baseUrl: string): LlmKeyService | null {
  const h = host(baseUrl)
  if (!h) return null
  return (Object.keys(LLM_SERVICES) as LlmKeyService[]).find((k) => host(LLM_SERVICES[k].baseUrl) === h) ?? null
}

/**
 * Yalnızca sohbet modeli sunan uçlar: görsel / ses düğümü sağlayıcı seçilmeden çalışınca bunlar varsayılan olmaz
 * (OpenAI görsel isteği Gemini'ye gitmesin).
 */
export function chatOnlyHost(baseUrl: string): boolean {
  const h = host(baseUrl)
  return h === 'openrouter.ai' || (Object.keys(LLM_SERVICES) as LlmKeyService[]).some((k) => k !== 'openai' && host(LLM_SERVICES[k].baseUrl) === h)
}

/** Sohbet için uygun olmayan modeller (gömme, ses, görsel, denetim …) */
const NOT_CHAT = /(embed|whisper|tts|audio|transcri|realtime|moderation|guard|image|imagine|dall-e|davinci|babbage|search|computer-use|aqa|veo|imagen|lyria|live|ocr|safety|codex)/i
const PREVIEW = /(preview|-exp\b|-exp-|experimental)/i

/** "gemini-2.5-flash" → [2, 5]; sürümleri karşılaştırmak için */
function version(id: string): number[] {
  return (id.match(/\d+(?:\.\d+)*/g) ?? []).flatMap((x) => x.split('.').map(Number))
}
function newer(a: string, b: string): number {
  const x = version(a)
  const y = version(b)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (y[i] ?? -1) - (x[i] ?? -1)
    if (d) return d
  }
  return a.localeCompare(b)
}

/**
 * /models listesinden varsayılan sohbet modeli: servisin kalıplarından ilk tutan; aynı kalıpta önizleme olmayan ve en
 * yeni sürüm. Gemini kimlikleri "models/" önekiyle gelebilir. Hiçbiri tutmazsa ''.
 */
export function pickModel(service: LlmKeyService, ids: string[]): string {
  const list = ids.map((x) => x.replace(/^models\//, '')).filter((x) => x && !NOT_CHAT.test(x))
  for (const re of LLM_SERVICES[service].prefer) {
    const hit = list.filter((x) => re.test(x))
    if (!hit.length) continue
    const stable = hit.filter((x) => !PREVIEW.test(x))
    return (stable.length ? stable : hit).sort(newer)[0]
  }
  return ''
}

// ── Katalog ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type CatalogGroup = 'llm' | 'model3d' | 'image' | 'sfx' | 'music' | 'voice' | 'anim'

/**
 * ready: Bağlan düğmesi var, AssetForge kullanır · local: bu bilgisayarda kurulur/çalışır (Ayarlar'da) ·
 * builtin: AssetForge'un içinde, bağlanacak bir şey yok · planned: henüz bağlanmıyor (bilgi ve site)
 */
export type CatalogStatus = 'ready' | 'local' | 'builtin' | 'planned'

/** "local" girişlerin Ayarlar'da açılacağı bölüm; 'clis' = aynı sayfadaki CLI kartı */
export type CatalogJump = 'models' | 'tools' | 'anim' | 'clis'

export interface CatalogEntry {
  id: string
  name: string
  maker: string
  group: CatalogGroup
  status: CatalogStatus
  /** status ready: hangi bağlantı akışı */
  connect?: ConnectService
  jump?: CatalogJump
  /** Ne işe yarar, tek satır */
  what: string
  /** En iyi olduğu alanlar: 2–3 kısa madde */
  best: string[]
  /** Uyarı / sınır (ör. resmi API yok) */
  note?: string
  /** Bu alanda başlamak için önerilen */
  pick?: boolean
  url: string
  /** Aramada ek kelimeler */
  tags: string
}

export interface CatalogGroupInfo {
  id: CatalogGroup
  title: string
  desc: string
}

export const CATALOG_GROUPS: () => CatalogGroupInfo[] = () => [
  { id: 'llm', title: L('Dil modelleri', 'Language models'), desc: L('Prompt yazımı, brief sohbeti, hikâye ve kalite kontrolü', 'Prompt writing, brief chat, story and quality checks') },
  { id: 'model3d', title: L('3D modeller', '3D models'), desc: L('Metinden ya da görselden 3D model, doku ve rig', '3D models, textures and rigs from text or images') },
  { id: 'image', title: L('Görsel ve doku', 'Images and textures'), desc: L('Konsept görseli, sprite, doku ve arayüz görselleri', 'Concept art, sprites, textures and UI art') },
  { id: 'sfx', title: L('Ses efektleri', 'Sound effects'), desc: L('Silah, adım, motor, ortam ve arayüz sesleri', 'Weapons, footsteps, engines, ambience and UI sounds') },
  { id: 'music', title: L('Müzik', 'Music'), desc: L('Oyun müziği, döngüler, sözlü ya da enstrümantal parçalar', 'Game music, loops, vocal or instrumental tracks') },
  { id: 'voice', title: L('Seslendirme', 'Voice'), desc: L('Karakter sesleri ve diyalog okuma', 'Character voices and dialogue') },
  { id: 'anim', title: L('Animasyon', 'Animation'), desc: L('Rig, metinden hareket ve karakter animasyonu', 'Rigging, motion from text and character animation') }
]

export const CATALOG: () => CatalogEntry[] = () => [
  // ── Dil modelleri ──
  {
    id: 'claude',
    name: 'Claude',
    maker: 'Anthropic',
    group: 'llm',
    status: 'ready',
    connect: 'anthropic',
    pick: true,
    what: L('AssetForge’un varsayılan beyni: prompt motoru, brief sohbeti, kalite kontrolü', 'AssetForge’s default brain: prompt engine, brief chat, quality checks'),
    best: [
      L('Uzun ve tutarlı yazı: hikâye, diyalog, tasarım belgesi', 'Long, consistent writing: story, dialogue, design docs'),
      L('Araç kullanımı ve yapılandırılmış çıktıda çok güvenilir', 'Very reliable at tool use and structured output'),
      L('Görsel kalite kontrolünde ayrıntıya bakar', 'Looks at the details in visual quality checks')
    ],
    url: 'https://platform.claude.com',
    tags: 'anthropic sonnet opus haiku llm chat api'
  },
  {
    id: 'claude-code',
    name: 'Claude Code',
    maker: 'Anthropic',
    group: 'llm',
    status: 'local',
    jump: 'clis',
    what: L('Claude aboneliğinle, API anahtarı olmadan', 'With your Claude subscription, no API key'),
    best: [
      L('Pro / Max aboneliğin varsa ek ücret yok', 'No extra cost if you have Pro / Max'),
      L('Kurulu ve giriş yapılmışsa AssetForge kendisi bulur', 'AssetForge finds it if it is installed and signed in')
    ],
    url: 'https://claude.com/claude-code',
    tags: 'cli terminal abonelik subscription'
  },
  {
    id: 'codex',
    name: 'Codex',
    maker: 'OpenAI',
    group: 'llm',
    status: 'local',
    jump: 'clis',
    what: L('ChatGPT aboneliğinle, API anahtarı olmadan', 'With your ChatGPT subscription, no API key'),
    best: [L('ChatGPT Plus / Pro ile anahtar gerekmez', 'No key needed with ChatGPT Plus / Pro'), L('Kodda ve yapılandırılmış çıktıda güçlü', 'Strong at code and structured output')],
    url: 'https://developers.openai.com/codex',
    tags: 'cli chatgpt gpt terminal abonelik subscription'
  },
  {
    id: 'openai',
    name: 'OpenAI (ChatGPT)',
    maker: 'OpenAI',
    group: 'llm',
    status: 'ready',
    connect: 'openai',
    what: L('GPT modelleri; aynı anahtar görsel üretimini ve seslendirmeyi de açar', 'GPT models; the same key also opens image generation and voice'),
    best: [L('Genel amaçlı, hızlı ve dengeli', 'General purpose, fast and balanced'), L('Tek anahtarla metin + görsel + ses', 'Text + image + voice with one key')],
    url: 'https://platform.openai.com',
    tags: 'gpt chatgpt api'
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    maker: 'Google',
    group: 'llm',
    status: 'ready',
    connect: 'gemini',
    what: L('Gemini modelleri, Google AI Studio anahtarıyla', 'Gemini models with a Google AI Studio key'),
    best: [
      L('Çok uzun bağlam: büyük belgeleri tek seferde okur', 'Very long context: reads big documents in one go'),
      L('Görselleri anlamada güçlü', 'Strong at understanding images'),
      L('Anahtarı dakikalar içinde alınır; ücretsiz kotayla denenebilir', 'Get a key in minutes; can be tried on the free quota')
    ],
    url: 'https://aistudio.google.com',
    tags: 'google ai studio flash pro'
  },
  {
    id: 'gemini-cli',
    name: 'Gemini CLI',
    maker: 'Google',
    group: 'llm',
    status: 'planned',
    what: L('Google hesabınla terminalde Gemini', 'Gemini in the terminal with your Google account'),
    best: [L('Google hesabıyla giriş, anahtar yok', 'Sign in with Google, no key')],
    note: L('AssetForge henüz bağlanmıyor; şimdilik Google Gemini anahtarını kullanın.', 'AssetForge does not connect to it yet; use a Google Gemini key for now.'),
    url: 'https://github.com/google-gemini/gemini-cli',
    tags: 'google cli terminal'
  },
  {
    id: 'grok',
    name: 'Grok',
    maker: 'xAI',
    group: 'llm',
    status: 'ready',
    connect: 'xai',
    what: L('xAI’ın Grok modelleri', 'xAI’s Grok models'),
    best: [L('Hızlı; sohbet ve yaratıcı metinde iyi', 'Fast; good at chat and creative writing'), L('Görselleri de anlar', 'Understands images too')],
    url: 'https://console.x.ai',
    tags: 'xai x twitter'
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    maker: 'DeepSeek',
    group: 'llm',
    status: 'ready',
    connect: 'deepseek',
    what: L('Çok uygun fiyatlı güçlü modeller', 'Strong models at a very low price'),
    best: [L('Fiyatına göre çok güçlü', 'Very strong for the price'), L('Akıl yürütme ve kodda iyi', 'Good at reasoning and code')],
    note: L('Görselleri anlamaz: kalite kontrolü (görsel) görevine atanmaz.', 'Does not read images: not assigned to the (visual) quality check task.'),
    url: 'https://platform.deepseek.com',
    tags: 'ucuz cheap reasoner'
  },
  {
    id: 'mistral',
    name: 'Mistral',
    maker: 'Mistral AI',
    group: 'llm',
    status: 'ready',
    connect: 'mistral',
    what: L('Avrupa merkezli modeller', 'Europe-based models'),
    best: [L('Hızlı ve uygun fiyatlı', 'Fast and affordable'), L('Veri Avrupa’da kalır', 'Data stays in Europe')],
    url: 'https://console.mistral.ai',
    tags: 'avrupa europe le chat'
  },
  {
    id: 'groq',
    name: 'Groq',
    maker: 'Groq',
    group: 'llm',
    status: 'ready',
    connect: 'groq',
    what: L('Açık modelleri (GPT-OSS, Llama, Qwen …) çok hızlı çalıştırır', 'Runs open models (GPT-OSS, Llama, Qwen …) very fast'),
    best: [L('Yanıtlar neredeyse anında', 'Answers almost instantly'), L('Ücretsiz kotayla denenebilir', 'Can be tried on the free quota')],
    url: 'https://console.groq.com',
    tags: 'hizli fast llama qwen gpt-oss'
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    maker: 'OpenRouter',
    group: 'llm',
    status: 'ready',
    connect: 'openrouter',
    what: L('Tek hesapla yüzlerce model', 'Hundreds of models with one account'),
    best: [L('Anahtar kopyalamak yok: giriş yap, onayla', 'No key copying: sign in and approve'), L('Modelleri tek faturada dene', 'Try models on one bill')],
    url: 'https://openrouter.ai',
    tags: 'router many models'
  },
  {
    id: 'ollama',
    name: 'Ollama / LM Studio',
    maker: L('Yerel', 'Local'),
    group: 'llm',
    status: 'local',
    jump: 'models',
    what: L('Açık modelleri kendi bilgisayarında çalıştır', 'Run open models on your own computer'),
    best: [L('Ücretsiz ve çevrimdışı', 'Free and offline'), L('Veriler bilgisayarından çıkmaz', 'Data never leaves your computer')],
    note: L('İyi bir ekran kartı ister; büyük modeller yavaş olabilir.', 'Needs a good graphics card; big models can be slow.'),
    url: 'https://ollama.com',
    tags: 'local yerel offline qwen llama lmstudio'
  },

  // ── 3D ──
  {
    id: 'meshy',
    name: 'Meshy',
    maker: 'Meshy',
    group: 'model3d',
    status: 'ready',
    connect: 'meshy',
    pick: true,
    what: L('Metinden ve görselden 3D, doku, rig ve animasyon tek yerde', 'Text and image to 3D, textures, rigging and animation in one place'),
    best: [
      L('AssetForge’un hazır 3D hatları onunla çalışır', 'AssetForge’s ready-made 3D pipelines use it'),
      L('Oyun için PBR doku ve düşük poligon', 'PBR textures and low poly for games'),
      L('Sert yüzeyli eşyalarda (sandık, varil, alet) çok iyi', 'Very good at hard-surface props (crates, barrels, tools)')
    ],
    url: 'https://www.meshy.ai',
    tags: '3d model text to 3d image to 3d rig texture'
  },
  {
    id: 'tripo',
    name: 'Tripo AI',
    maker: 'VAST',
    group: 'model3d',
    status: 'planned',
    what: L('Hızlı metin / görselden 3D, otomatik rig', 'Fast text / image to 3D, auto rigging'),
    best: [L('Temiz geometri, hızlı sonuç', 'Clean geometry, quick results'), L('Karakterler için otomatik rig', 'Auto rigging for characters')],
    note: L('Resmi API’si var; AssetForge henüz bağlanmıyor.', 'Has an official API; AssetForge does not connect to it yet.'),
    url: 'https://www.tripo3d.ai',
    tags: '3d model tripo3d rig'
  },
  {
    id: 'rodin',
    name: 'Hyper3D Rodin',
    maker: 'Deemos',
    group: 'model3d',
    status: 'planned',
    what: L('Yüksek ayrıntılı, gerçekçi 3D modeller', 'Highly detailed, realistic 3D models'),
    best: [L('Gerçekçi modellerde ve PBR malzemede güçlü', 'Strong at realistic models and PBR materials'), L('Kahraman (hero) asset’ler için', 'For hero assets')],
    note: L('Resmi API’si var; AssetForge henüz bağlanmıyor.', 'Has an official API; AssetForge does not connect to it yet.'),
    url: 'https://hyper3d.ai',
    tags: '3d rodin realistic gercekci'
  },
  {
    id: '3daistudio',
    name: '3D AI Studio',
    maker: '3D AI Studio',
    group: 'model3d',
    status: 'planned',
    what: L('Tek hesapla birçok 3D model (Tripo, Hunyuan3D, TRELLIS …)', 'Many 3D models with one account (Tripo, Hunyuan3D, TRELLIS …)'),
    best: [L('Modelleri karşılaştırmak için iyi', 'Good for comparing models'), L('Kredi ile öde, abonelik şart değil', 'Pay with credits, no subscription needed')],
    note: L('API’si var; AssetForge henüz bağlanmıyor.', 'Has an API; AssetForge does not connect to it yet.'),
    url: 'https://www.3daistudio.com',
    tags: '3d hunyuan trellis tripo aggregator'
  },
  {
    id: 'krea',
    name: 'Krea',
    maker: 'Krea',
    group: 'model3d',
    status: 'planned',
    what: L('Görsel ve 3D (Hunyuan3D, TRELLIS, Tripo, Rodin) tek yerde', 'Images and 3D (Hunyuan3D, TRELLIS, Tripo, Rodin) in one place'),
    best: [L('Gerçek zamanlı görsel üretimi', 'Real-time image generation'), L('Görselden 3D’ye aynı yerde', 'Image to 3D in the same place')],
    note: L('API’si var; AssetForge henüz bağlanmıyor.', 'Has an API; AssetForge does not connect to it yet.'),
    url: 'https://www.krea.ai',
    tags: 'image gorsel 3d realtime'
  },
  {
    id: 'open3d',
    name: 'Hunyuan3D / TRELLIS',
    maker: L('Açık kaynak', 'Open source'),
    group: 'model3d',
    status: 'local',
    jump: 'tools',
    what: L('Açık kaynak 3D modelleri kendi ekran kartında çalıştır', 'Run open-source 3D models on your own graphics card'),
    best: [L('Ücretsiz, sınırsız deneme', 'Free, unlimited tries'), L('“Özel arka uç” ile git deposundan kurulur', 'Installed from a git repository with “Custom backend”')],
    note: L('Güçlü bir NVIDIA ekran kartı ister.', 'Needs a strong NVIDIA graphics card.'),
    url: 'https://github.com/Tencent-Hunyuan/Hunyuan3D-2',
    tags: 'local yerel open source acik kaynak tencent microsoft trellis'
  },

  // ── Görsel ──
  {
    id: 'openai-image',
    name: L('OpenAI görsel', 'OpenAI images'),
    maker: 'OpenAI',
    group: 'image',
    status: 'ready',
    connect: 'openai',
    what: L('Metinden görsel ve görselden düzenleme', 'Text to image and image editing'),
    best: [L('Yazıyı ve ayrıntılı tarifi iyi uygular', 'Follows text and detailed prompts well'), L('Arayüz ve ikon görsellerinde iyi', 'Good at UI and icon art')],
    url: 'https://platform.openai.com',
    tags: 'image gorsel gpt-image icon ui'
  },
  {
    id: 'meshy-image',
    name: L('Meshy görsel', 'Meshy images'),
    maker: 'Meshy',
    group: 'image',
    status: 'ready',
    connect: 'meshy',
    pick: true,
    what: L('Konsept görseli, sonra aynı yerde 3D', 'Concept image, then 3D in the same place'),
    best: [L('Görsel → 3D hattı için en kolay yol', 'The easiest route for image → 3D'), L('Meshy kredisiyle, ayrı hesap yok', 'Uses Meshy credits, no extra account')],
    url: 'https://www.meshy.ai',
    tags: 'image gorsel concept konsept nano banana'
  },
  {
    id: 'comfyui',
    name: 'ComfyUI',
    maker: L('Açık kaynak', 'Open source'),
    group: 'image',
    status: 'local',
    jump: 'tools',
    what: L('FLUX, SDXL, Qwen Image gibi açık modeller kendi bilgisayarında', 'Open models such as FLUX, SDXL, Qwen Image on your own computer'),
    best: [
      L('Ücretsiz ve sınırsız', 'Free and unlimited'),
      L('Kendi iş akışlarını ekleyebilirsin', 'You can add your own workflows'),
      L('Doku ve sprite için çok esnek', 'Very flexible for textures and sprites')
    ],
    note: L('Ekran kartı ister.', 'Needs a graphics card.'),
    url: 'https://www.comfy.org',
    tags: 'local yerel flux sdxl stable diffusion texture doku sprite'
  },
  {
    id: 'scenario',
    name: 'Scenario',
    maker: 'Scenario',
    group: 'image',
    status: 'planned',
    what: L('Kendi oyun sanatınla model eğit, aynı stilde asset üret', 'Train a model on your own game art and make assets in that style'),
    best: [L('Stil tutarlılığı: yüzlerce asset aynı elden', 'Style consistency: hundreds of assets in one hand'), L('Oyun stüdyoları için tasarlandı', 'Built for game studios')],
    note: L('API’si var; AssetForge henüz bağlanmıyor.', 'Has an API; AssetForge does not connect to it yet.'),
    url: 'https://www.scenario.com',
    tags: 'image style train egit game assets'
  },
  {
    id: 'leonardo',
    name: 'Leonardo',
    maker: 'Leonardo.Ai',
    group: 'image',
    status: 'planned',
    what: L('Oyun asset’leri için hazır stiller ve modeller', 'Ready styles and models for game assets'),
    best: [L('Karakter ve eşya görsellerinde hızlı', 'Fast at character and item art'), L('Kendi stilini eğitebilirsin', 'You can train your own style')],
    note: L('API’si var; AssetForge henüz bağlanmıyor.', 'Has an API; AssetForge does not connect to it yet.'),
    url: 'https://leonardo.ai',
    tags: 'image game assets style'
  },

  // ── Ses efektleri ──
  {
    id: 'elevenlabs-sfx',
    name: 'ElevenLabs',
    maker: 'ElevenLabs',
    group: 'sfx',
    status: 'ready',
    connect: 'elevenlabs',
    pick: true,
    what: L('Metinden ses efekti ve motor sesi', 'Sound effects and engine sounds from text'),
    best: [L('Gerçekçi efektler, hızlı', 'Realistic effects, fast'), L('Aynı anahtar müzik ve seslendirmeyi de açar', 'The same key also opens music and voice')],
    url: 'https://elevenlabs.io',
    tags: 'sound ses efekt sfx'
  },
  {
    id: 'sound-studio',
    name: L('Ses Stüdyosu', 'Sound Studio'),
    maker: 'AssetForge',
    group: 'sfx',
    status: 'builtin',
    what: L('AssetForge’un içinde: efekt, ortam ve ritim sentezi', 'Built into AssetForge: effect, ambience and beat synthesis'),
    best: [L('Ücretsiz ve çevrimdışı', 'Free and offline'), L('Arayüz ve retro oyun seslerinde ideal', 'Ideal for UI and retro game sounds')],
    url: 'https://herkanuzun.github.io/AssetForge/guide/sound/',
    tags: 'builtin yerlesik synth ambience ortam'
  },
  {
    id: 'stable-audio',
    name: 'Stable Audio',
    maker: 'Stability AI',
    group: 'sfx',
    status: 'planned',
    what: L('Metinden ses efekti ve müzik', 'Sound effects and music from text'),
    best: [L('Kısa efekt ve döngülerde iyi', 'Good at short effects and loops'), L('Açık ağırlıklı küçük modeli yerelde de çalışır', 'Its small open-weight model also runs locally')],
    note: L('API’si var; AssetForge henüz bağlanmıyor.', 'Has an API; AssetForge does not connect to it yet.'),
    url: 'https://stability.ai/stable-audio',
    tags: 'sound ses efekt music muzik stability'
  },

  // ── Müzik ──
  {
    id: 'music-room',
    name: L('Müzik Odası', 'Music Room'),
    maker: 'AssetForge',
    group: 'music',
    status: 'builtin',
    pick: true,
    what: L('AssetForge’un içinde: orkestral oyun müziği bestecisi', 'Built into AssetForge: an orchestral game-music composer'),
    best: [
      L('Ücretsiz, çevrimdışı, kusursuz döngü', 'Free, offline, seamless loops'),
      L('Duruma göre değişen katmanlı müzik (Unreal MetaSound)', 'Layered music that changes with the game state (Unreal MetaSound)')
    ],
    url: 'https://herkanuzun.github.io/AssetForge/guide/music-room/',
    tags: 'builtin yerlesik orchestral orkestra loop dongu'
  },
  {
    id: 'elevenlabs-music',
    name: 'Eleven Music',
    maker: 'ElevenLabs',
    group: 'music',
    status: 'ready',
    connect: 'elevenlabs',
    what: L('Metinden tam parça: sözlü ya da enstrümantal', 'Full tracks from text: vocal or instrumental'),
    best: [L('Bölüm bölüm plan (giriş, nakarat …)', 'Section-by-section plans (intro, chorus …)'), L('Ticari kullanım için lisanslı sunuluyor', 'Offered as licensed for commercial use')],
    url: 'https://elevenlabs.io/music',
    tags: 'music muzik song sarki vocal'
  },
  {
    id: 'lyria',
    name: 'Lyria',
    maker: 'Google',
    group: 'music',
    status: 'planned',
    what: L('Google’ın müzik modeli, Gemini API ile', 'Google’s music model, through the Gemini API'),
    best: [L('Yüksek kaliteli stereo, sözlü parça', 'High-quality stereo, songs with lyrics'), L('Görselden müzik', 'Music from images')],
    note: L('Gemini anahtarıyla çalışır; AssetForge henüz bağlanmıyor.', 'Works with a Gemini key; AssetForge does not connect to it yet.'),
    url: 'https://ai.google.dev/gemini-api/docs/music-generation',
    tags: 'music muzik google gemini'
  },
  {
    id: 'suno',
    name: 'Suno',
    maker: 'Suno',
    group: 'music',
    status: 'planned',
    what: L('En çok kullanılan şarkı üreticisi', 'The most used song generator'),
    best: [L('Vokal ve şarkı kalitesi çok iyi', 'Excellent vocals and songs')],
    note: L(
      'Herkese açık API’si yok (yalnızca davetli program): AssetForge bağlanamaz. Ürettiğiniz parçayı Kütüphane’ye dosya olarak ekleyebilirsiniz.',
      'No public API (invite-only program): AssetForge cannot connect. You can add a track you made to the Library as a file.'
    ),
    url: 'https://suno.com',
    tags: 'music muzik song sarki vocal'
  },
  {
    id: 'ace-step',
    name: 'ACE-Step',
    maker: L('Açık kaynak', 'Open source'),
    group: 'music',
    status: 'local',
    jump: 'tools',
    what: L('Açık kaynak müzik modeli, ComfyUI ile', 'Open-source music model, through ComfyUI'),
    best: [L('Ücretsiz, kendi bilgisayarında', 'Free, on your own computer'), L('AssetForge’da hazır iş akışı var', 'AssetForge has a ready workflow')],
    note: L('ComfyUI ve ekran kartı ister.', 'Needs ComfyUI and a graphics card.'),
    url: 'https://github.com/ace-step/ACE-Step',
    tags: 'music muzik local yerel comfyui'
  },

  // ── Seslendirme ──
  {
    id: 'elevenlabs-voice',
    name: 'ElevenLabs',
    maker: 'ElevenLabs',
    group: 'voice',
    status: 'ready',
    connect: 'elevenlabs',
    pick: true,
    what: L('Doğal karakter sesleri, çok dilli', 'Natural character voices, many languages'),
    best: [L('En doğal duran sesler', 'The most natural-sounding voices'), L('Türkçe dahil birçok dil', 'Many languages, Turkish included')],
    url: 'https://elevenlabs.io',
    tags: 'voice ses tts dialogue diyalog'
  },
  {
    id: 'openai-voice',
    name: L('OpenAI ses', 'OpenAI voice'),
    maker: 'OpenAI',
    group: 'voice',
    status: 'ready',
    connect: 'openai',
    what: L('Metinden konuşma', 'Text to speech'),
    best: [L('Hızlı ve uygun fiyatlı', 'Fast and affordable'), L('OpenAI anahtarıyla, ayrı hesap yok', 'With the OpenAI key, no extra account')],
    url: 'https://platform.openai.com',
    tags: 'voice tts speech'
  },
  {
    id: 'kokoro',
    name: 'Kokoro',
    maker: L('Açık kaynak', 'Open source'),
    group: 'voice',
    status: 'local',
    jump: 'models',
    what: L('Kendi bilgisayarında hızlı seslendirme', 'Fast speech on your own computer'),
    best: [L('Ücretsiz ve çevrimdışı', 'Free and offline'), L('Ekran kartı olmadan da çalışır', 'Runs even without a graphics card')],
    url: 'https://github.com/remsky/Kokoro-FastAPI',
    tags: 'voice tts local yerel'
  },

  // ── Animasyon ──
  {
    id: 'meshy-anim',
    name: L('Meshy rig ve animasyon', 'Meshy rig and animation'),
    maker: 'Meshy',
    group: 'anim',
    status: 'ready',
    connect: 'meshy',
    pick: true,
    what: L('Karakteri otomatik rigle, hazır animasyon ekle', 'Auto-rig a character and add ready animations'),
    best: [L('Yürüme, koşma, saldırı gibi hazır hareketler', 'Ready moves such as walk, run, attack'), L('Unreal’a iskeletle birlikte gider', 'Goes to Unreal with the skeleton')],
    url: 'https://www.meshy.ai',
    tags: 'anim rig animation karakter character'
  },
  {
    id: 'kimodo',
    name: 'Kimodo',
    maker: 'NVIDIA',
    group: 'anim',
    status: 'ready',
    connect: 'huggingface',
    what: L('Metinden hareket (BVH), Hugging Face anahtarıyla', 'Motion from text (BVH), with a Hugging Face key'),
    best: [L('Tarif ettiğin hareketi üretir', 'Makes the motion you describe'), L('Kendi bilgisayarında çalışır', 'Runs on your own computer')],
    note: L('Hugging Face’te Llama-3 lisansını kabul etmek gerekir.', 'You need to accept the Llama-3 license on Hugging Face.'),
    url: 'https://huggingface.co/meta-llama/Meta-Llama-3-8B-Instruct',
    tags: 'anim motion hareket bvh huggingface nvidia'
  }
]

// ── Arama ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Küçük harf ve Türkçe karakterler sadeleşir: "Müzik" ~ "muzik", "İ" ~ "i" */
export function fold(s: string): string {
  return s.toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').normalize('NFD').replace(/[̀-ͯ]/g, '')
}

/** Aramaya uyan girişler: her kelime adda, yapanda, açıklamada, ipuçlarında, etiketlerde ya da grup adında geçmeli */
export function searchCatalog(entries: CatalogEntry[], query: string, groups: CatalogGroupInfo[] = CATALOG_GROUPS()): CatalogEntry[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (!words.length) return entries
  return entries.filter((e) => {
    const g = groups.find((x) => x.id === e.group)
    const hay = fold([e.name, e.maker, e.what, ...e.best, e.note ?? '', e.tags, g?.title ?? '', g?.desc ?? ''].join(' '))
    return words.every((w) => hay.includes(w))
  })
}
