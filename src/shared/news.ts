// SPDX-License-Identifier: AGPL-3.0-only
// Giriş ekranının duyuruları ve üyelik planları: belge sitesindeki news.json'dan gelir (uygulamayı güncellemeden
// değiştirilebilir). Burada biçimin tanımı, doğrulaması ve internet yokken gösterilen yerleşik içerik var.
// Akış yalnız düz metin taşır (HTML yok); bağlantılar yalnız https olabilir ve tarayıcıda açılır.

import type { Lang } from './i18n'

/** Tek dilli ya da yerelleştirilmiş metin */
export type NewsText = string | Partial<Record<Lang, string>>

export const NEWS_KINDS = ['news', 'promo', 'event', 'tip'] as const
export type NewsKind = (typeof NEWS_KINDS)[number]

export interface NewsItem {
  id: string
  kind: NewsKind
  title: NewsText
  body: NewsText
  /** Düğme bağlantısı (https) */
  url?: string
  cta?: NewsText
  /** Gösterim aralığı (YYYY-MM-DD, dahil) */
  from?: string
  until?: string
}

export interface NewsPlan {
  id: string
  name: NewsText
  /** Ör. "Ücretsiz", "$9 / ay", "Yakında" */
  price?: NewsText
  note?: NewsText
  features: NewsText[]
  /** Öne çıkan plan (vurgulu çerçeve) */
  highlight?: boolean
  url?: string
  cta?: NewsText
}

export interface NewsFeed {
  items: NewsItem[]
  plans: NewsPlan[]
  /** live: siteden şimdi geldi, cache: son başarılı indirme, builtin: hiç indirilemedi */
  source?: 'live' | 'cache' | 'builtin'
}

export const NEWS_LIMITS = { items: 8, plans: 4, features: 6, title: 90, body: 320, cta: 32, feature: 80, name: 40, price: 32, note: 120 } as const

/** Denetim karakterleri (satır sonu, sekme, zil…) boşluk olur */
const plain = (v: string): string =>
  Array.from(v, (c) => {
    const n = c.charCodeAt(0)
    return n < 32 || n === 127 ? ' ' : c
  }).join('')

const str = (v: unknown, max: number): string => (typeof v === 'string' ? plain(v).trim().slice(0, max) : '')

/** Metni doğrular: düz metin, uzunluk sınırı; boşsa undefined */
function text(v: unknown, max: number): NewsText | undefined {
  if (typeof v === 'string') return str(v, max) || undefined
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    const tr = str(o.tr, max)
    const en = str(o.en, max)
    const zh = str(o['zh-CN'], max)
    if (!tr && !en && !zh) return undefined
    return { ...(tr ? { tr } : {}), ...(en ? { en } : {}), ...(zh ? { 'zh-CN': zh } : {}) }
  }
  return undefined
}

const url = (v: unknown): string | undefined => {
  if (typeof v !== 'string') return undefined
  try {
    const u = new URL(v)
    return u.protocol === 'https:' && !u.username && !u.password ? u.toString() : undefined
  } catch {
    return undefined
  }
}

const day = (v: unknown): string | undefined => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined)
const id = (v: unknown, i: number): string => str(v, 40).replace(/[^\w.-]/g, '') || `n${i}`

/** Sitedeki ham akışı doğrular; geçersiz öğeler atılır, süresi geçmiş ya da başlamamış duyurular gösterilmez */
export function normalizeFeed(raw: unknown, now = Date.now()): NewsFeed {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const today = new Date(now).toISOString().slice(0, 10)
  const items: NewsItem[] = []
  for (const [i, r] of (Array.isArray(o.items) ? o.items : []).entries()) {
    if (!r || typeof r !== 'object') continue
    const x = r as Record<string, unknown>
    const title = text(x.title, NEWS_LIMITS.title)
    const body = text(x.body, NEWS_LIMITS.body)
    if (!title || !body) continue
    const from = day(x.from)
    const until = day(x.until)
    if ((from && today < from) || (until && today > until)) continue
    const link = url(x.url)
    items.push({
      id: id(x.id, i),
      kind: NEWS_KINDS.includes(x.kind as NewsKind) ? (x.kind as NewsKind) : 'news',
      title,
      body,
      ...(link ? { url: link, cta: text(x.cta, NEWS_LIMITS.cta) } : {}),
      ...(from ? { from } : {}),
      ...(until ? { until } : {})
    })
    if (items.length >= NEWS_LIMITS.items) break
  }
  const plans: NewsPlan[] = []
  for (const [i, r] of (Array.isArray(o.plans) ? o.plans : []).entries()) {
    if (!r || typeof r !== 'object') continue
    const x = r as Record<string, unknown>
    const name = text(x.name, NEWS_LIMITS.name)
    if (!name) continue
    const link = url(x.url)
    plans.push({
      id: id(x.id, i),
      name,
      price: text(x.price, NEWS_LIMITS.price),
      note: text(x.note, NEWS_LIMITS.note),
      features: (Array.isArray(x.features) ? x.features : [])
        .map((f) => text(f, NEWS_LIMITS.feature))
        .filter((f): f is NewsText => !!f)
        .slice(0, NEWS_LIMITS.features),
      highlight: x.highlight === true,
      ...(link ? { url: link, cta: text(x.cta, NEWS_LIMITS.cta) } : {})
    })
    if (plans.length >= NEWS_LIMITS.plans) break
  }
  return { items, plans }
}

/** Metnin arayüz dilindeki hali (yoksa öteki dil) */
export function pickText(t: NewsText | undefined, lang: Lang): string {
  if (!t) return ''
  if (typeof t === 'string') return t
  return t[lang] ?? t.en ?? t.tr ?? t['zh-CN'] ?? ''
}

/** İnternet yokken ya da site akışı yokken: yalnız uygulamanın bugün yapabildikleri, söz yok */
export const BUILTIN_FEED: NewsFeed = {
  source: 'builtin',
  items: [
    {
      id: 'quality',
      kind: 'news',
      title: { tr: 'Kalite denetimi ve model karnesi', en: 'Quality checks and the model scorecard', 'zh-CN': '质量检查与模型评分卡' },
      body: {
        tr: 'Her sonuç Proje Kitabı’na göre denetlenir; art arda hatada üretim durur, en iyi deneme korunur. Hangi modelin projende gerçekten iyi iş çıkardığını karnede görürsün.',
        en: 'Every result is checked against your Project Bible; production stops after failures in a row and the best attempt is kept. The scorecard shows which model really delivers on your project.',
        'zh-CN': '每项结果都会对照项目设定集接受检查。连续失败时会停止生成，并保留表现最好的一次。评分卡会显示哪些模型在你的项目上真正靠得住。'
      }
    },
    {
      id: 'pip',
      kind: 'news',
      title: { tr: 'Üretimi her sayfadan izle', en: 'Follow production from any page', 'zh-CN': '在任意页面查看生成进度' },
      body: {
        tr: 'Üretim başlayınca köşede canlı bir pencere açılır; tıklayınca kuyruğa büyür, adımlar sırayla ilerler.',
        en: 'When production starts, a live window opens in the corner; click it and it grows into the queue, steps advancing in order.',
        'zh-CN': '开始生成后，页面角落会显示实时进度。点击即可展开任务队列，查看各步骤的执行情况。'
      }
    },
    {
      id: 'tools',
      kind: 'tip',
      title: { tr: 'Araçlarını sen seç', en: 'Pick your own tools', 'zh-CN': '选择自己的工具' },
      body: {
        tr: 'Bulut servisleri, yerel modeller, herhangi bir ComfyUI workflow’u ya da kendi API’n: her adımın üreticisi değiştirilebilir.',
        en: 'Hosted services, local models, any ComfyUI workflow or your own API: the generator of every step can be swapped.',
        'zh-CN': '托管服务、本地模型、ComfyUI 工作流或你自己的 API，都可以用作任一步骤的生成工具。'
      }
    }
  ],
  plans: [
    {
      id: 'free',
      name: { tr: 'Ücretsiz', en: 'Free', 'zh-CN': '免费' },
      price: { tr: 'Açık kaynak', en: 'Open source', 'zh-CN': '开源' },
      features: [
        { tr: 'Bütün stüdyolar ve hatlar, sınırsız', en: 'Every studio and pipeline, unlimited', 'zh-CN': '不限量使用所有工作室和流水线' },
        { tr: '3B, doku, ses, müzik, animasyon, VFX, UI, piksel', en: '3D, textures, sound, music, animation, VFX, UI, pixel', 'zh-CN': '3D、纹理、音效、音乐、动画、特效、界面、像素画' },
        { tr: 'Kendi anahtarların ya da yerel modeller', en: 'Your own keys or local models', 'zh-CN': '使用自己的 API 密钥或本地模型' },
        { tr: 'Kalite kontrol ve Unreal Engine 5’e teslim', en: 'Quality checks and delivery into Unreal Engine 5', 'zh-CN': '质量检查和 Unreal Engine 5 导入' },
        { tr: 'Projelerinin bulut yedeği', en: 'Cloud backup of your projects', 'zh-CN': '项目云端备份' },
        { tr: 'Web’de tasarla, kendi bilgisayarında üret', en: 'Design on the web, produce on your own computer', 'zh-CN': '在网页上设计，在自己的电脑上生成' }
      ],
      highlight: true
    }
  ]
}
