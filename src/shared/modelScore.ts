// SPDX-License-Identifier: AGPL-3.0-only
// Model karnesi: her kalite kontrolünün sonucu deftere yazılır; buradan "hangi model hangi işte ne kadar iyi" çıkar.
// Yetenek haritası başlangıç bilgisidir (tahmin); asıl sıralama kullanıcının kendi üretimlerinin puanlarından gelir.
import { NODE_DEF_MAP } from './nodes'
import type { Pipeline, PipelineNode } from './types'
import type { ProductionKind, QaTag } from './quality'
import { L } from './i18n'

export type Produces = 'image' | 'model3d' | 'texture' | 'sound' | 'music' | 'voice' | 'animation'
export type StyleBucket = 'photoreal' | 'stylized' | 'pixel' | 'lowpoly' | 'other'
export const STYLE_BUCKETS: StyleBucket[] = ['photoreal', 'stylized', 'pixel', 'lowpoly', 'other']
export type Fit = 'good' | 'ok' | 'weak'

export interface QualityEntry {
  at: number
  /** Üretici düğüm türü (ör. image.meshy) ve modeli (ör. nano-banana-2) */
  gen: string
  model: string
  kind: ProductionKind
  style: StyleBucket
  score: number
  pass: boolean
  fixable?: boolean
  tags: string[]
  asset: string
  jobId: string
}

export interface Capability {
  produces: Produces[]
  styles: Partial<Record<StyleBucket, Fit>>
  notes: () => string[]
}

/** Başlangıç bilgisi: üretici türüne göre ne üretebildiği ve bilinen zayıf yanları (puan biriktikçe defter geçerli olur) */
export const CAPABILITIES: Record<string, Capability> = {
  'image.meshy': {
    produces: ['image'],
    styles: { photoreal: 'good', stylized: 'good', pixel: 'ok', lowpoly: 'ok' },
    notes: () => [
      L('Paletteki hex rengini birebir tutturmayı garanti etmez', 'Does not guarantee exact palette hex colors', '不保证精确匹配调色板中的十六进制颜色'),
      L('Arka plan kaldırma, zemine yakın renkteki yüzeyleri de silebilir', 'Background removal can also erase surfaces close to the background color', '移除背景时，也可能擦除接近背景色的表面')
    ]
  },
  'model.meshy.image3d': {
    produces: ['model3d'],
    styles: { photoreal: 'ok', stylized: 'good', lowpoly: 'ok', pixel: 'weak' },
    notes: () => [
      L(
        'Tek görselden arka ve görünmeyen yüzleri tahmin eder; çok açılı görsel bunu iyileştirir',
        'Guesses the back and hidden sides from one image; multi-view images improve this',
        '仅凭一张图像猜测背面和被遮挡的部分；多视角图像可以改善效果'
      ),
      L('İnce paneller, cam ve delikli yüzeylerde zorlanabilir', 'Can struggle with thin panels, glass and perforated surfaces', '处理薄板、玻璃和穿孔表面时可能吃力')
    ]
  },
  'model.meshy.text3d': {
    produces: ['model3d'],
    styles: { photoreal: 'ok', stylized: 'good', lowpoly: 'ok', pixel: 'weak' },
    notes: () => [L('Görsel referans olmadan biçim ve oran denetimi sınırlıdır', 'Without an image reference, control over shape and proportions is limited', '没有图像参考时，对形状和比例的控制有限')]
  },
  'model.meshy.retexture': { produces: ['texture'], styles: { photoreal: 'ok', stylized: 'good' }, notes: () => [] },
  'image.openai': {
    produces: ['image'],
    styles: { photoreal: 'good', stylized: 'good', pixel: 'ok' },
    notes: () => [L('Sonuç seçilen sağlayıcı ve modele bağlıdır', 'Results depend on the chosen provider and model', '结果取决于所选的服务商和模型')]
  },
  'image.comfyui': {
    produces: ['image'],
    styles: { photoreal: 'ok', stylized: 'ok', pixel: 'ok' },
    notes: () => [
      L(
        'Kalite workflow’a ve modele bağlıdır; pixel art gibi stiller için uygun model ya da LoRA gerekir',
        'Quality depends on the workflow and model; styles like pixel art need a suitable model or LoRA',
        '质量取决于工作流和模型；像素画等风格需要合适的模型或 LoRA'
      )
    ]
  },
  'comfy.workflow': {
    produces: ['image', 'model3d', 'texture'],
    styles: {},
    notes: () => [L('Kalite seçilen workflow’a bağlıdır', 'Quality depends on the chosen workflow', '质量取决于所选工作流')]
  },
  'gradio.app': { produces: ['image', 'model3d', 'sound'], styles: {}, notes: () => [L('Kalite bağlı uygulamaya bağlıdır', 'Quality depends on the connected app', '质量取决于所连接的应用')] },
  'texture.pbr': { produces: ['texture'], styles: { photoreal: 'good', stylized: 'ok' }, notes: () => [] },
  'audio.elevenlabs': { produces: ['sound'], styles: {}, notes: () => [L('Kısa ses efektleri için tasarlandı', 'Designed for short sound effects', '专为短音效设计')] },
  'audio.engine': { produces: ['sound'], styles: {}, notes: () => [] },
  'audio.music': { produces: ['music'], styles: {}, notes: () => [] },
  'audio.voice_eleven': { produces: ['voice'], styles: {}, notes: () => [] },
  'audio.speech': { produces: ['voice'], styles: {}, notes: () => [] },
  'anim.kimodo': { produces: ['animation'], styles: {}, notes: () => [L('İnsansı iskelet hareketi üretir', 'Produces humanoid skeleton motion', '生成人形骨骼动作')] }
}

/** Kalite kontrolünün değerlendirdiği şeyi üreten düğüm: yukarı doğru en yakın üretici (Blender gibi işleme adımları atlanır) */
export function generatorOf(p: Pick<Pipeline, 'nodes' | 'edges'>, qaNodeId: string): PipelineNode | undefined {
  const byId = new Map(p.nodes.map((n) => [n.id, n]))
  const seen = new Set<string>([qaNodeId])
  let frontier = [qaNodeId]
  while (frontier.length) {
    const next: string[] = []
    for (const id of frontier)
      for (const e of p.edges)
        if (e.target === id && !seen.has(e.source)) {
          seen.add(e.source)
          const n = byId.get(e.source)
          if (n && CAPABILITIES[n.type]) return n
          next.push(e.source)
        }
    frontier = next
  }
  return undefined
}

/** Düğümün kullandığı model: Meshy ai_model, ElevenLabs model_id, OpenAI model, ComfyUI workflow… */
export function modelOf(n: Pick<PipelineNode, 'type' | 'params'>): string {
  const p = n.params ?? {}
  for (const k of ['ai_model', 'model_id', 'model', 'workflow', 'backend', 'engine', 'provider']) {
    const v = p[k]
    if (typeof v === 'string' && v.trim()) return v.trim()
  }
  return ''
}

/** Üreticinin okunur adı (düğüm adı): "Meshy Görsel", "ElevenLabs SFX" */
export function generatorLabel(gen: string): string {
  return NODE_DEF_MAP[gen]?.label ?? gen
}

/** "Meshy Görsel · Nano Banana 2" gibi okunur ad: modelin seçenek etiketi varsa o kullanılır */
export function modelLabel(gen: string, model: string): string {
  const base = generatorLabel(gen)
  if (!model) return base
  const opt = NODE_DEF_MAP[gen]?.params.flatMap((p) => p.options ?? []).find((o) => o.value === model)
  const provider = base.split(' ')[0]
  let name = opt?.label ?? model
  // "Meshy Görsel · Meshy en güncel" yerine "Meshy Görsel · en güncel"
  if (name.toLowerCase().startsWith(provider.toLowerCase() + ' ')) name = name.slice(provider.length + 1)
  return `${base} · ${name}`
}

/** Brief'teki stil metninden kaba stil kümesi (ör. "grounded realistic PBR" → photoreal) */
export function styleBucket(text: string): StyleBucket {
  const t = (text || '').toLowerCase()
  if (/pixel|piksel|8-bit|16-bit/.test(t)) return 'pixel'
  if (/low.?poly|düşük poli/.test(t)) return 'lowpoly'
  if (/styli|stiliz|cartoon|toon|anime|hand.?painted|el boyaması|çizgi/.test(t)) return 'stylized'
  if (/photo|realis|gerçekçi|pbr|cinematic/.test(t)) return 'photoreal'
  return 'other'
}

export interface ModelCard {
  key: string
  gen: string
  model: string
  label: string
  kinds: ProductionKind[]
  tries: number
  passes: number
  /** Başarı oranı 0..1 */
  rate: number
  avg: number
  best: number
  last: number
  /** Kısa vadeli eğilim: son 5'in ortalaması − genel ortalama */
  trend: number
  /** Prompt'la düzelmez denen sonuç oranı (üreticinin sınırı) */
  limitRate: number
  tags: { tag: string; n: number }[]
  styles: Partial<Record<StyleBucket, { tries: number; avg: number; rate: number }>>
  capability?: Capability
}

const round1 = (n: number): number => Math.round(n * 10) / 10

/** Başarı oranının %95 güvenle alt sınırı */
export function wilson(passes: number, tries: number, z = 1.96): number {
  if (!tries) return 0
  const p = passes / tries
  const z2 = z * z
  return (p + z2 / (2 * tries) - z * Math.sqrt((p * (1 - p)) / tries + z2 / (4 * tries * tries))) / (1 + z2 / tries)
}

/** Defterden model başına karne, en güvenilirden en zayıfa */
export function scorecards(entries: QualityEntry[]): ModelCard[] {
  const groups = new Map<string, QualityEntry[]>()
  for (const e of entries) {
    const key = `${e.gen}|${e.model}`
    const g = groups.get(key) ?? []
    g.push(e)
    groups.set(key, g)
  }
  const cards: ModelCard[] = []
  for (const [key, list] of groups) {
    list.sort((a, b) => a.at - b.at)
    const { gen, model } = list[0]
    const scores = list.map((e) => e.score)
    const avg = scores.reduce((a, b) => a + b, 0) / list.length
    const recent = scores.slice(-5)
    const tagCount = new Map<string, number>()
    for (const e of list) for (const t of e.tags) tagCount.set(t, (tagCount.get(t) ?? 0) + 1)
    const styles: ModelCard['styles'] = {}
    for (const s of STYLE_BUCKETS) {
      const st = list.filter((e) => e.style === s)
      if (st.length) styles[s] = { tries: st.length, avg: round1(st.reduce((a, b) => a + b.score, 0) / st.length), rate: st.filter((e) => e.pass).length / st.length }
    }
    const failed = list.filter((e) => !e.pass)
    cards.push({
      key,
      gen,
      model,
      label: modelLabel(gen, model),
      kinds: [...new Set(list.map((e) => e.kind))],
      tries: list.length,
      passes: list.filter((e) => e.pass).length,
      rate: list.filter((e) => e.pass).length / list.length,
      avg: round1(avg),
      best: Math.max(...scores),
      last: scores[scores.length - 1],
      trend: round1(recent.reduce((a, b) => a + b, 0) / recent.length - avg),
      limitRate: failed.length ? failed.filter((e) => e.fixable === false).length / failed.length : 0,
      tags: [...tagCount].map(([tag, n]) => ({ tag, n })).sort((a, b) => b.n - a.n),
      styles,
      capability: CAPABILITIES[gen]
    })
  }
  // Az denemeli modeller şişmesin: başarı oranının Wilson alt sınırı (1 denemede 1 başarı, 4'te 3'ün gerisinde kalır)
  return cards.sort((a, b) => wilson(b.passes, b.tries) - wilson(a.passes, a.tries) || b.avg - a.avg)
}

export type Verdict = 'reliable' | 'mixed' | 'struggling' | 'unproven'

/** Karne yorumu: güvenilir / karışık / zorlanıyor / henüz az veri */
export function verdict(c: Pick<ModelCard, 'tries' | 'rate' | 'avg'>): Verdict {
  if (c.tries < 3) return 'unproven'
  if (c.rate >= 0.7 && c.avg >= 7) return 'reliable'
  if (c.rate < 0.34) return 'struggling'
  return 'mixed'
}

export const TAG_LABEL: () => Record<QaTag, string> = () => ({
  wrong_object: L('yanlış nesne', 'wrong object', '对象错误'),
  missing_parts: L('eksik parça', 'missing parts', '缺少部件'),
  holes: L('delik / eksik yüzey', 'holes / missing surfaces', '孔洞 / 缺少表面'),
  floating_fragments: L('kopuk parçalar', 'floating fragments', '悬浮碎片'),
  background: L('arka plan kalıntısı', 'background leftovers', '背景残留'),
  proportions: L('oran / boyut', 'proportions / size', '比例 / 大小'),
  palette: L('palet / renk', 'palette / color', '调色板 / 颜色'),
  style: L('stil uyumu', 'style fit', '风格匹配'),
  texture: L('doku bozukluğu', 'texture defects', '纹理缺陷'),
  lighting: L('gömülü ışık', 'baked lighting', '烘焙光照'),
  geometry: L('erimiş geometri', 'melted geometry', '几何体熔化'),
  hidden_sides: L('arka / gizli yüzler', 'back / hidden sides', '背面 / 隐藏面'),
  cropped: L('kırpılmış', 'cropped', '裁切'),
  text_logo: L('yazı / logo', 'text / logo', '文字 / 标志'),
  technical: L('teknik (üçgen, UV)', 'technical (tris, UV)', '技术（三角面、UV）'),
  audio: L('ses kalitesi', 'audio quality', '音频质量'),
  motion: L('hareket kalitesi', 'motion quality', '动作质量')
})

export const STYLE_LABEL: () => Record<StyleBucket, string> = () => ({
  photoreal: L('Gerçekçi', 'Photoreal', '写实'),
  stylized: L('Stilize', 'Stylized', '风格化'),
  pixel: 'Pixel art',
  lowpoly: 'Low poly',
  other: L('Diğer', 'Other', '其他')
})

export const PRODUCES_LABEL: () => Record<Produces, string> = () => ({
  image: L('2D görsel', '2D image', '2D 图像'),
  model3d: L('3D model', '3D model', '3D 模型'),
  texture: L('Doku', 'Texture', '纹理'),
  sound: L('Ses efekti', 'Sound effect', '音效'),
  music: L('Müzik', 'Music', '音乐'),
  voice: L('Seslendirme', 'Voice', '配音'),
  animation: L('Animasyon', 'Animation', '动画')
})

/**
 * Üst üste kalite hatası veren bir model için öneri: aynı işi yapan ve defterde daha iyi sonuç veren model,
 * yoksa aynı türde henüz denenmemiş üreticiler.
 */
export function suggestFor(card: ModelCard, all: ModelCard[]): { better: ModelCard[]; untried: string[] } {
  const produces = new Set(card.capability?.produces ?? [])
  const same = (c: ModelCard) => c.key !== card.key && (c.capability?.produces ?? []).some((p) => produces.has(p))
  const better = all.filter((c) => same(c) && c.tries >= 2 && c.rate > card.rate && c.avg > card.avg)
  const tried = new Set(all.map((c) => c.gen))
  const untried = Object.entries(CAPABILITIES)
    .filter(([gen, cap]) => !tried.has(gen) && cap.produces.some((p) => produces.has(p)))
    .map(([gen]) => gen)
  return { better, untried }
}
