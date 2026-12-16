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
  {
    id: 'llm',
    title: L('Dil modelleri', 'Language models', '语言模型'),
    desc: L('Prompt yazımı, brief sohbeti, hikâye ve kalite kontrolü', 'Prompt writing, brief chat, story and quality checks', '提示词编写、需求简报对话、故事创作和质量检查')
  },
  {
    id: 'model3d',
    title: L('3D modeller', '3D models', '3D 模型'),
    desc: L('Metinden ya da görselden 3D model, doku ve rig', '3D models, textures and rigs from text or images', '从文字或图像生成 3D 模型、纹理和绑定')
  },
  {
    id: 'image',
    title: L('Görsel ve doku', 'Images and textures', '图像和纹理'),
    desc: L('Konsept görseli, sprite, doku ve arayüz görselleri', 'Concept art, sprites, textures and UI art', '概念图、精灵图、纹理和界面素材')
  },
  {
    id: 'sfx',
    title: L('Ses efektleri', 'Sound effects', '音效'),
    desc: L('Silah, adım, motor, ortam ve arayüz sesleri', 'Weapons, footsteps, engines, ambience and UI sounds', '武器、脚步、引擎、环境音和界面音效')
  },
  {
    id: 'music',
    title: L('Müzik', 'Music', '音乐'),
    desc: L('Oyun müziği, döngüler, sözlü ya da enstrümantal parçalar', 'Game music, loops, vocal or instrumental tracks', '游戏音乐、循环、人声或器乐曲目')
  },
  { id: 'voice', title: L('Seslendirme', 'Voice', '配音'), desc: L('Karakter sesleri ve diyalog okuma', 'Character voices and dialogue', '角色配音和对话') },
  {
    id: 'anim',
    title: L('Animasyon', 'Animation', '动画'),
    desc: L('Rig, metinden hareket ve karakter animasyonu', 'Rigging, motion from text and character animation', '绑定、从文字生成动作以及角色动画')
  }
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
    what: L(
      'AssetForge’un varsayılan beyni: prompt motoru, brief sohbeti, kalite kontrolü',
      'AssetForge’s default brain: prompt engine, brief chat, quality checks',
      '造物工坊的默认大脑：提示词引擎、需求简报对话、质量检查'
    ),
    best: [
      L('Uzun ve tutarlı yazı: hikâye, diyalog, tasarım belgesi', 'Long, consistent writing: story, dialogue, design docs', '长篇幅且连贯的写作：故事、对话、设计文档'),
      L('Araç kullanımı ve yapılandırılmış çıktıda çok güvenilir', 'Very reliable at tool use and structured output', '工具调用和结构化输出非常可靠'),
      L('Görsel kalite kontrolünde ayrıntıya bakar', 'Looks at the details in visual quality checks', '在视觉质量检查中能把握细节')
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
    what: L('Claude aboneliğinle, API anahtarı olmadan', 'With your Claude subscription, no API key', '使用 Claude 订阅，无需 API 密钥'),
    best: [
      L('Pro / Max aboneliğin varsa ek ücret yok', 'No extra cost if you have Pro / Max', '已有 Pro / Max 订阅无需额外费用'),
      L('Kurulu ve giriş yapılmışsa AssetForge kendisi bulur', 'AssetForge finds it if it is installed and signed in', '只要已安装并登录，造物工坊会自动找到它')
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
    what: L('ChatGPT aboneliğinle, API anahtarı olmadan', 'With your ChatGPT subscription, no API key', '使用你的 ChatGPT 订阅，无需 API 密钥'),
    best: [
      L('ChatGPT Plus / Pro ile anahtar gerekmez', 'No key needed with ChatGPT Plus / Pro', 'ChatGPT Plus / Pro 不需要密钥'),
      L('Kodda ve yapılandırılmış çıktıda güçlü', 'Strong at code and structured output', '擅长代码和结构化输出')
    ],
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
    what: L('GPT modelleri; aynı anahtar görsel üretimini ve seslendirmeyi de açar', 'GPT models; the same key also opens image generation and voice', 'GPT 模型；同一个密钥还可用于图像生成和配音'),
    best: [
      L('Genel amaçlı, hızlı ve dengeli', 'General purpose, fast and balanced', '通用、快速且均衡'),
      L('Tek anahtarla metin + görsel + ses', 'Text + image + voice with one key', '一个密钥即可使用文本、图像和配音')
    ],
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
    what: L('Gemini modelleri, Google AI Studio anahtarıyla', 'Gemini models with a Google AI Studio key', '使用 Google AI Studio 密钥的 Gemini 模型'),
    best: [
      L('Çok uzun bağlam: büyük belgeleri tek seferde okur', 'Very long context: reads big documents in one go', '超长上下文：可一次读完大型文档'),
      L('Görselleri anlamada güçlü', 'Strong at understanding images', '擅长理解图像'),
      L('Anahtarı dakikalar içinde alınır; ücretsiz kotayla denenebilir', 'Get a key in minutes; can be tried on the free quota', '几分钟即可获取密钥，可用免费额度试用')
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
    what: L('Google hesabınla terminalde Gemini', 'Gemini in the terminal with your Google account', '在终端中通过你的 Google 账号使用 Gemini'),
    best: [L('Google hesabıyla giriş, anahtar yok', 'Sign in with Google, no key', '使用 Google 账号登录，无需密钥')],
    note: L(
      'AssetForge henüz bağlanmıyor; şimdilik Google Gemini anahtarını kullanın.',
      'AssetForge does not connect to it yet; use a Google Gemini key for now.',
      '造物工坊尚未接入该服务，请暂时使用 Google Gemini 密钥。'
    ),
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
    what: L('xAI’ın Grok modelleri', 'xAI’s Grok models', 'xAI 的 Grok 模型'),
    best: [L('Hızlı; sohbet ve yaratıcı metinde iyi', 'Fast; good at chat and creative writing', '速度快，擅长聊天和创意写作'), L('Görselleri de anlar', 'Understands images too', '也能理解图像')],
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
    what: L('Çok uygun fiyatlı güçlü modeller', 'Strong models at a very low price', '能力强大、价格低廉的模型'),
    best: [L('Fiyatına göre çok güçlü', 'Very strong for the price', '性价比很高'), L('Akıl yürütme ve kodda iyi', 'Good at reasoning and code', '擅长推理和代码')],
    note: L(
      'Görselleri anlamaz: kalite kontrolü (görsel) görevine atanmaz.',
      'Does not read images: not assigned to the (visual) quality check task.',
      '无法读取图像：不会分配到质量检查（视觉）任务。'
    ),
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
    what: L('Avrupa merkezli modeller', 'Europe-based models', '总部位于欧洲的模型'),
    best: [L('Hızlı ve uygun fiyatlı', 'Fast and affordable', '快速且价格实惠'), L('Veri Avrupa’da kalır', 'Data stays in Europe', '数据留在欧洲')],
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
    what: L('Açık modelleri (GPT-OSS, Llama, Qwen …) çok hızlı çalıştırır', 'Runs open models (GPT-OSS, Llama, Qwen …) very fast', '能极快地运行开源模型（GPT-OSS、Llama、Qwen 等）'),
    best: [L('Yanıtlar neredeyse anında', 'Answers almost instantly', '几乎即时响应'), L('Ücretsiz kotayla denenebilir', 'Can be tried on the free quota', '可用免费额度试用')],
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
    what: L('Tek hesapla yüzlerce model', 'Hundreds of models with one account', '一个账号即可使用数百个模型'),
    best: [
      L('Anahtar kopyalamak yok: giriş yap, onayla', 'No key copying: sign in and approve', '无需复制密钥：登录并确认即可'),
      L('Modelleri tek faturada dene', 'Try models on one bill', '用一张账单试用多种模型')
    ],
    url: 'https://openrouter.ai',
    tags: 'router many models'
  },
  {
    id: 'ollama',
    name: 'Ollama / LM Studio',
    maker: L('Yerel', 'Local', '本地'),
    group: 'llm',
    status: 'local',
    jump: 'models',
    what: L('Açık modelleri kendi bilgisayarında çalıştır', 'Run open models on your own computer', '在自己的电脑上运行开源模型'),
    best: [L('Ücretsiz ve çevrimdışı', 'Free and offline', '免费、可离线使用'), L('Veriler bilgisayarından çıkmaz', 'Data never leaves your computer', '数据不会离开你的电脑')],
    note: L('İyi bir ekran kartı ister; büyük modeller yavaş olabilir.', 'Needs a good graphics card; big models can be slow.', '需要性能不错的显卡；大模型可能较慢。'),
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
    what: L('Metinden ve görselden 3D, doku, rig ve animasyon tek yerde', 'Text and image to 3D, textures, rigging and animation in one place', '从文字或图像生成 3D、纹理、绑定和动画，一站式完成'),
    best: [
      L('AssetForge’un hazır 3D hatları onunla çalışır', 'AssetForge’s ready-made 3D pipelines use it', '造物工坊现成的 3D 管线都使用它'),
      L('Oyun için PBR doku ve düşük poligon', 'PBR textures and low poly for games', '面向游戏的 PBR 纹理和低面数模型'),
      L('Sert yüzeyli eşyalarda (sandık, varil, alet) çok iyi', 'Very good at hard-surface props (crates, barrels, tools)', '擅长硬表面道具（板条箱、木桶、工具）')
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
    what: L('Hızlı metin / görselden 3D, otomatik rig', 'Fast text / image to 3D, auto rigging', '从文字或图像快速生成 3D，自动绑定'),
    best: [L('Temiz geometri, hızlı sonuç', 'Clean geometry, quick results', '几何体干净，出结果快'), L('Karakterler için otomatik rig', 'Auto rigging for characters', '自动为角色绑定')],
    note: L('Resmi API’si var; AssetForge henüz bağlanmıyor.', 'Has an official API; AssetForge does not connect to it yet.', '已有官方 API；造物工坊尚未接入。'),
    url: 'https://www.tripo3d.ai',
    tags: '3d model tripo3d rig'
  },
  {
    id: 'rodin',
    name: 'Hyper3D Rodin',
    maker: 'Deemos',
    group: 'model3d',
    status: 'planned',
    what: L('Yüksek ayrıntılı, gerçekçi 3D modeller', 'Highly detailed, realistic 3D models', '细节丰富、写实的 3D 模型'),
    best: [
      L('Gerçekçi modellerde ve PBR malzemede güçlü', 'Strong at realistic models and PBR materials', '擅长写实模型和 PBR 材质'),
      L('Kahraman (hero) asset’ler için', 'For hero assets', '适合主角级资产')
    ],
    note: L('Resmi API’si var; AssetForge henüz bağlanmıyor.', 'Has an official API; AssetForge does not connect to it yet.', '已有官方 API；造物工坊尚未接入。'),
    url: 'https://hyper3d.ai',
    tags: '3d rodin realistic gercekci'
  },
  {
    id: '3daistudio',
    name: '3D AI Studio',
    maker: '3D AI Studio',
    group: 'model3d',
    status: 'planned',
    what: L(
      'Tek hesapla birçok 3D model (Tripo, Hunyuan3D, TRELLIS …)',
      'Many 3D models with one account (Tripo, Hunyuan3D, TRELLIS …)',
      '一个账号即可使用多款 3D 生成模型（Tripo、Hunyuan3D、TRELLIS 等）'
    ),
    best: [
      L('Modelleri karşılaştırmak için iyi', 'Good for comparing models', '适合对比不同模型'),
      L('Kredi ile öde, abonelik şart değil', 'Pay with credits, no subscription needed', '使用额度支付，无需订阅')
    ],
    note: L('API’si var; AssetForge henüz bağlanmıyor.', 'Has an API; AssetForge does not connect to it yet.', '已有 API；造物工坊尚未接入。'),
    url: 'https://www.3daistudio.com',
    tags: '3d hunyuan trellis tripo aggregator'
  },
  {
    id: 'krea',
    name: 'Krea',
    maker: 'Krea',
    group: 'model3d',
    status: 'planned',
    what: L(
      'Görsel ve 3D (Hunyuan3D, TRELLIS, Tripo, Rodin) tek yerde',
      'Images and 3D (Hunyuan3D, TRELLIS, Tripo, Rodin) in one place',
      '在同一处生成图像与 3D 模型（Hunyuan3D、TRELLIS、Tripo、Rodin）'
    ),
    best: [L('Gerçek zamanlı görsel üretimi', 'Real-time image generation', '实时图像生成'), L('Görselden 3D’ye aynı yerde', 'Image to 3D in the same place', '在同一处将图像转为 3D')],
    note: L('API’si var; AssetForge henüz bağlanmıyor.', 'Has an API; AssetForge does not connect to it yet.', '已有 API；造物工坊尚未接入。'),
    url: 'https://www.krea.ai',
    tags: 'image gorsel 3d realtime'
  },
  {
    id: 'open3d',
    name: 'Hunyuan3D / TRELLIS',
    maker: L('Açık kaynak', 'Open source', '开源'),
    group: 'model3d',
    status: 'local',
    jump: 'tools',
    what: L('Açık kaynak 3D modelleri kendi ekran kartında çalıştır', 'Run open-source 3D models on your own graphics card', '在自己的显卡上运行开源的 3D 模型'),
    best: [
      L('Ücretsiz, sınırsız deneme', 'Free, unlimited tries', '免费，可无限次尝试'),
      L('“Özel arka uç” ile git deposundan kurulur', 'Installed from a git repository with “Custom backend”', '通过“自定义后端”从 Git 仓库安装')
    ],
    note: L('Güçlü bir NVIDIA ekran kartı ister.', 'Needs a strong NVIDIA graphics card.', '需要性能强劲的 NVIDIA 显卡。'),
    url: 'https://github.com/Tencent-Hunyuan/Hunyuan3D-2',
    tags: 'local yerel open source acik kaynak tencent microsoft trellis'
  },

  // ── Görsel ──
  {
    id: 'openai-image',
    name: L('OpenAI görsel', 'OpenAI images', 'OpenAI 图像'),
    maker: 'OpenAI',
    group: 'image',
    status: 'ready',
    connect: 'openai',
    what: L('Metinden görsel ve görselden düzenleme', 'Text to image and image editing', '从文字生成图像，也支持图像编辑'),
    best: [
      L('Yazıyı ve ayrıntılı tarifi iyi uygular', 'Follows text and detailed prompts well', '能很好地遵循文字和详细提示词'),
      L('Arayüz ve ikon görsellerinde iyi', 'Good at UI and icon art', '擅长界面和图标素材')
    ],
    url: 'https://platform.openai.com',
    tags: 'image gorsel gpt-image icon ui'
  },
  {
    id: 'meshy-image',
    name: L('Meshy görsel', 'Meshy images', 'Meshy 图像'),
    maker: 'Meshy',
    group: 'image',
    status: 'ready',
    connect: 'meshy',
    pick: true,
    what: L('Konsept görseli, sonra aynı yerde 3D', 'Concept image, then 3D in the same place', '先生成概念图，再在同一处转为 3D'),
    best: [
      L('Görsel → 3D hattı için en kolay yol', 'The easiest route for image → 3D', '图像 → 3D 流程最便捷的选择'),
      L('Meshy kredisiyle, ayrı hesap yok', 'Uses Meshy credits, no extra account', '使用 Meshy 额度，无需额外账号')
    ],
    url: 'https://www.meshy.ai',
    tags: 'image gorsel concept konsept nano banana'
  },
  {
    id: 'comfyui',
    name: 'ComfyUI',
    maker: L('Açık kaynak', 'Open source', '开源'),
    group: 'image',
    status: 'local',
    jump: 'tools',
    what: L(
      'FLUX, SDXL, Qwen Image gibi açık modeller kendi bilgisayarında',
      'Open models such as FLUX, SDXL, Qwen Image on your own computer',
      '在自己的电脑上运行 FLUX、SDXL、Qwen Image 等开源模型'
    ),
    best: [
      L('Ücretsiz ve sınırsız', 'Free and unlimited', '免费且无限制'),
      L('Kendi iş akışlarını ekleyebilirsin', 'You can add your own workflows', '你可以添加自己的工作流'),
      L('Doku ve sprite için çok esnek', 'Very flexible for textures and sprites', '对纹理和精灵图非常灵活')
    ],
    note: L('Ekran kartı ister.', 'Needs a graphics card.', '需要显卡。'),
    url: 'https://www.comfy.org',
    tags: 'local yerel flux sdxl stable diffusion texture doku sprite'
  },
  {
    id: 'scenario',
    name: 'Scenario',
    maker: 'Scenario',
    group: 'image',
    status: 'planned',
    what: L('Kendi oyun sanatınla model eğit, aynı stilde asset üret', 'Train a model on your own game art and make assets in that style', '用自己的游戏美术素材训练模型，并按该风格生成资产'),
    best: [
      L('Stil tutarlılığı: yüzlerce asset aynı elden', 'Style consistency: hundreds of assets in one hand', '风格统一：数百个资产如出一手'),
      L('Oyun stüdyoları için tasarlandı', 'Built for game studios', '专为游戏工作室打造')
    ],
    note: L('API’si var; AssetForge henüz bağlanmıyor.', 'Has an API; AssetForge does not connect to it yet.', '已有 API；造物工坊尚未接入。'),
    url: 'https://www.scenario.com',
    tags: 'image style train egit game assets'
  },
  {
    id: 'leonardo',
    name: 'Leonardo',
    maker: 'Leonardo.Ai',
    group: 'image',
    status: 'planned',
    what: L('Oyun asset’leri için hazır stiller ve modeller', 'Ready styles and models for game assets', '面向游戏资产的现成风格和模型'),
    best: [
      L('Karakter ve eşya görsellerinde hızlı', 'Fast at character and item art', '快速生成角色和物品素材'),
      L('Kendi stilini eğitebilirsin', 'You can train your own style', '你可以训练自己的风格')
    ],
    note: L('API’si var; AssetForge henüz bağlanmıyor.', 'Has an API; AssetForge does not connect to it yet.', '已有 API；造物工坊尚未接入。'),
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
    what: L('Metinden ses efekti ve motor sesi', 'Sound effects and engine sounds from text', '从文字生成音效和引擎声'),
    best: [
      L('Gerçekçi efektler, hızlı', 'Realistic effects, fast', '效果逼真，生成速度快'),
      L('Aynı anahtar müzik ve seslendirmeyi de açar', 'The same key also opens music and voice', '同一个密钥也可用于音乐和配音')
    ],
    url: 'https://elevenlabs.io',
    tags: 'sound ses efekt sfx'
  },
  {
    id: 'sound-studio',
    name: L('Ses Stüdyosu', 'Sound Studio', '音频'),
    maker: L('AssetForge', 'AssetForge', '造物工坊'),
    group: 'sfx',
    status: 'builtin',
    what: L('AssetForge’un içinde: efekt, ortam ve ritim sentezi', 'Built into AssetForge: effect, ambience and beat synthesis', '内置于造物工坊：音效、环境音与节拍合成'),
    best: [L('Ücretsiz ve çevrimdışı', 'Free and offline', '免费、可离线使用'), L('Arayüz ve retro oyun seslerinde ideal', 'Ideal for UI and retro game sounds', '非常适合界面音效和复古游戏音效')],
    url: 'https://herkanuzun.github.io/AssetForge/guide/sound/',
    tags: 'builtin yerlesik synth ambience ortam'
  },
  {
    id: 'stable-audio',
    name: 'Stable Audio',
    maker: 'Stability AI',
    group: 'sfx',
    status: 'planned',
    what: L('Metinden ses efekti ve müzik', 'Sound effects and music from text', '从文字生成音效和音乐'),
    best: [
      L('Kısa efekt ve döngülerde iyi', 'Good at short effects and loops', '擅长短音效和循环'),
      L('Açık ağırlıklı küçük modeli yerelde de çalışır', 'Its small open-weight model also runs locally', '其小型开放权重模型也能在本地运行')
    ],
    note: L('API’si var; AssetForge henüz bağlanmıyor.', 'Has an API; AssetForge does not connect to it yet.', '已有 API；造物工坊尚未接入。'),
    url: 'https://stability.ai/stable-audio',
    tags: 'sound ses efekt music muzik stability'
  },

  // ── Müzik ──
  {
    id: 'music-room',
    name: L('Müzik Odası', 'Music Room', '音乐'),
    maker: L('AssetForge', 'AssetForge', '造物工坊'),
    group: 'music',
    status: 'builtin',
    pick: true,
    what: L('AssetForge’un içinde: orkestral oyun müziği bestecisi', 'Built into AssetForge: an orchestral game-music composer', '内置于造物工坊：管弦乐游戏音乐创作器'),
    best: [
      L('Ücretsiz, çevrimdışı, kusursuz döngü', 'Free, offline, seamless loops', '免费、可离线使用、无缝循环'),
      L('Duruma göre değişen katmanlı müzik (Unreal MetaSound)', 'Layered music that changes with the game state (Unreal MetaSound)', '随游戏状态变化的分层音乐（Unreal MetaSound）')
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
    what: L('Metinden tam parça: sözlü ya da enstrümantal', 'Full tracks from text: vocal or instrumental', '从文字生成完整曲目：人声或器乐'),
    best: [
      L('Bölüm bölüm plan (giriş, nakarat …)', 'Section-by-section plans (intro, chorus …)', '分段规划（前奏、副歌等）'),
      L('Ticari kullanım için lisanslı sunuluyor', 'Offered as licensed for commercial use', '可授权用于商业用途')
    ],
    url: 'https://elevenlabs.io/music',
    tags: 'music muzik song sarki vocal'
  },
  {
    id: 'lyria',
    name: 'Lyria',
    maker: 'Google',
    group: 'music',
    status: 'planned',
    what: L('Google’ın müzik modeli, Gemini API ile', 'Google’s music model, through the Gemini API', 'Google 的音乐模型，通过 Gemini API'),
    best: [L('Yüksek kaliteli stereo, sözlü parça', 'High-quality stereo, songs with lyrics', '高品质立体声，歌曲可带歌词'), L('Görselden müzik', 'Music from images', '从图像生成音乐')],
    note: L('Gemini anahtarıyla çalışır; AssetForge henüz bağlanmıyor.', 'Works with a Gemini key; AssetForge does not connect to it yet.', '使用 Gemini 密钥即可运行；造物工坊尚未接入。'),
    url: 'https://ai.google.dev/gemini-api/docs/music-generation',
    tags: 'music muzik google gemini'
  },
  {
    id: 'suno',
    name: 'Suno',
    maker: 'Suno',
    group: 'music',
    status: 'planned',
    what: L('En çok kullanılan şarkı üreticisi', 'The most used song generator', '最常用的歌曲生成器'),
    best: [L('Vokal ve şarkı kalitesi çok iyi', 'Excellent vocals and songs', '人声和歌曲表现出色')],
    note: L(
      'Herkese açık API’si yok (yalnızca davetli program): AssetForge bağlanamaz. Ürettiğiniz parçayı Kütüphane’ye dosya olarak ekleyebilirsiniz.',
      'No public API (invite-only program): AssetForge cannot connect. You can add a track you made to the Library as a file.',
      '没有公开 API（仅限邀请制）：造物工坊无法接入。你可以把自己制作的曲目作为文件添加到资产库。'
    ),
    url: 'https://suno.com',
    tags: 'music muzik song sarki vocal'
  },
  {
    id: 'ace-step',
    name: 'ACE-Step',
    maker: L('Açık kaynak', 'Open source', '开源'),
    group: 'music',
    status: 'local',
    jump: 'tools',
    what: L('Açık kaynak müzik modeli, ComfyUI ile', 'Open-source music model, through ComfyUI', '开源音乐模型，通过 ComfyUI 运行'),
    best: [
      L('Ücretsiz, kendi bilgisayarında', 'Free, on your own computer', '免费，在自己的电脑上运行'),
      L('AssetForge’da hazır iş akışı var', 'AssetForge has a ready workflow', '造物工坊中已有现成的工作流')
    ],
    note: L('ComfyUI ve ekran kartı ister.', 'Needs ComfyUI and a graphics card.', '需要 ComfyUI 和一块显卡。'),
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
    what: L('Doğal karakter sesleri, çok dilli', 'Natural character voices, many languages', '自然逼真的角色配音，支持多种语言'),
    best: [L('En doğal duran sesler', 'The most natural-sounding voices', '最自然的声音'), L('Türkçe dahil birçok dil', 'Many languages, Turkish included', '支持包括土耳其语在内的多种语言')],
    url: 'https://elevenlabs.io',
    tags: 'voice ses tts dialogue diyalog'
  },
  {
    id: 'openai-voice',
    name: L('OpenAI ses', 'OpenAI voice', 'OpenAI 语音'),
    maker: 'OpenAI',
    group: 'voice',
    status: 'ready',
    connect: 'openai',
    what: L('Metinden konuşma', 'Text to speech', '文字转语音'),
    best: [L('Hızlı ve uygun fiyatlı', 'Fast and affordable', '快速且价格实惠'), L('OpenAI anahtarıyla, ayrı hesap yok', 'With the OpenAI key, no extra account', '使用 OpenAI 密钥，无需额外账号')],
    url: 'https://platform.openai.com',
    tags: 'voice tts speech'
  },
  {
    id: 'kokoro',
    name: 'Kokoro',
    maker: L('Açık kaynak', 'Open source', '开源'),
    group: 'voice',
    status: 'local',
    jump: 'models',
    what: L('Kendi bilgisayarında hızlı seslendirme', 'Fast speech on your own computer', '在自己的电脑上快速合成语音'),
    best: [L('Ücretsiz ve çevrimdışı', 'Free and offline', '免费、可离线使用'), L('Ekran kartı olmadan da çalışır', 'Runs even without a graphics card', '没有显卡也能运行')],
    url: 'https://github.com/remsky/Kokoro-FastAPI',
    tags: 'voice tts local yerel'
  },

  // ── Animasyon ──
  {
    id: 'meshy-anim',
    name: L('Meshy rig ve animasyon', 'Meshy rig and animation', 'Meshy 绑定与动画'),
    maker: 'Meshy',
    group: 'anim',
    status: 'ready',
    connect: 'meshy',
    pick: true,
    what: L('Karakteri otomatik rigle, hazır animasyon ekle', 'Auto-rig a character and add ready animations', '自动为角色完成绑定并添加现成动画'),
    best: [
      L('Yürüme, koşma, saldırı gibi hazır hareketler', 'Ready moves such as walk, run, attack', '内置行走、奔跑、攻击等现成动作'),
      L('Unreal’a iskeletle birlikte gider', 'Goes to Unreal with the skeleton', '会连同骨架一起导入 Unreal')
    ],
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
    what: L('Metinden hareket (BVH), Hugging Face anahtarıyla', 'Motion from text (BVH), with a Hugging Face key', '从文字生成动作（BVH），需要 Hugging Face 密钥'),
    best: [L('Tarif ettiğin hareketi üretir', 'Makes the motion you describe', '按你的描述生成动作'), L('Kendi bilgisayarında çalışır', 'Runs on your own computer', '在自己的电脑上运行')],
    note: L('Hugging Face’te Llama-3 lisansını kabul etmek gerekir.', 'You need to accept the Llama-3 license on Hugging Face.', '你需要在 Hugging Face 上接受 Llama-3 许可证。'),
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
