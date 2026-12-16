// SPDX-License-Identifier: AGPL-3.0-only
// Hikâye Odası: bölümler, mantar pano kartları ve hikâye döngüleri için ortak yardımcılar
// (normalleştirme, döngü kalıpları, kart yerleşimi, sayım, Markdown dışa aktarma, yapay zekâ bağlamı).
import type { CardColor, ChapterStatus, CircleModel, Project, StoryCard, StoryChapter, StoryCircle, StoryRoom } from './types'
import { newId } from './design'
import { L } from './i18n'
import type { AiEngine } from './aiFill'

export type StoryAction = 'draft' | 'continue' | 'expand' | 'rewrite' | 'next' | 'summarize' | 'cards' | 'circle' | 'outline'

export interface StoryAiRequest {
  action: StoryAction
  project: Project
  engine: AiEngine
  chapterId?: string
  /** Seçili metin (genişlet / yeniden yaz yalnız onu değiştirir) */
  selection?: string
  instruction?: string
  circleId?: string
  /** Kart ya da bölüm sayısı */
  count?: number
}

export interface StoryAiResponse {
  text?: string
  title?: string
  summary?: string
  cards?: { title: string; text: string; color: CardColor; chapterId?: string }[]
  steps?: string[]
  chapters?: { title: string; summary: string }[]
  note: string
  usd: number
}

export const CARD_W = 210
export const CARD_H = 150
/** Pano alanı (kartlar bunun içinde kalır) */
export const BOARD_W = 2600
export const BOARD_H = 1700

export const CARD_COLORS: CardColor[] = ['yellow', 'pink', 'blue', 'green', 'orange', 'white']

export const CARD_COLOR_LABEL: Record<CardColor, string> = {
  yellow: L('Sarı', 'Yellow', '黄色'),
  pink: L('Pembe', 'Pink', '粉色'),
  blue: L('Mavi', 'Blue', '蓝色'),
  green: L('Yeşil', 'Green', '绿色'),
  orange: L('Turuncu', 'Orange', '橙色'),
  white: L('Beyaz', 'White', '白色')
}

export const STATUS_LABEL: Record<ChapterStatus, string> = {
  idea: L('Fikir', 'Idea', '构思'),
  draft: L('Taslak', 'Draft', '草稿'),
  done: L('Bitti', 'Done', '完成')
}

interface CircleDef {
  label: string
  blurb: string
  steps: { title: string; hint: string }[]
}

/** Döngü kalıpları: adım adları ve her adımda ne olduğu */
export const CIRCLES: Record<CircleModel, CircleDef> = {
  harmon: {
    label: L('Hikâye Çemberi (8 adım)', 'Story Circle (8 steps)', '故事圈（8 步）'),
    blurb: L(
      'Kahraman rahat alanından çıkar, istediğini bulur, bedelini öder ve değişmiş olarak döner.',
      'The hero leaves their comfort zone, finds what they wanted, pays for it and returns changed.',
      '主角离开舒适区，得到想要的东西，为此付出代价，归来时已脱胎换骨。'
    ),
    steps: [
      {
        title: L('Sen', 'You', '你'),
        hint: L('Kahraman rahat alanında: kim, nerede, neye alışkın?', 'The hero in their comfort zone: who, where, used to what?', '主角身处舒适区：是谁、在哪里、习惯了什么？')
      },
      {
        title: L('İhtiyaç', 'Need', '需求'),
        hint: L('Bir şey eksik ya da yanlış; kahraman bir şey istiyor.', 'Something is missing or wrong; the hero wants something.', '缺了点什么，或有些不对劲；主角想要得到某样东西。')
      },
      { title: L('Git', 'Go', '出发'), hint: L('Bilinmeyen bir duruma girer.', 'They enter an unfamiliar situation.', '主角进入陌生的处境。') },
      { title: L('Ara', 'Search', '寻找'), hint: L('Uyum sağlamaya çalışır, sınanır.', 'They adapt and are tested.', '主角努力适应，并经受考验。') },
      { title: L('Bul', 'Find', '找到'), hint: L('İstediğini elde eder.', 'They get what they wanted.', '主角得到了想要的东西。') },
      { title: L('Bedel', 'Take', '代价'), hint: L('Bunun ağır bir bedeli olur.', 'It costs them dearly.', '主角为此付出沉重的代价。') },
      { title: L('Dönüş', 'Return', '返回'), hint: L('Tanıdık duruma geri döner.', 'They return to the familiar situation.', '主角回到熟悉的环境。') },
      { title: L('Değişim', 'Change', '改变'), hint: L('Artık başka biridir; dünya da değişmiştir.', 'They are someone else now; the world has changed too.', '主角已脱胎换骨，世界也随之改变。') }
    ]
  },
  hero: {
    label: L('Kahramanın Yolculuğu (12 adım)', "Hero's Journey (12 steps)", '英雄之旅（12 步）'),
    blurb: L(
      'Çağrı, eşik, sınavlar, en büyük sınav, ödül ve dönüş: destansı yolculukların klasik iskeleti.',
      'Call, threshold, trials, ordeal, reward and return: the classic shape of epic journeys.',
      '召唤、门槛、考验、磨难、奖励与归来：史诗旅程的经典结构。'
    ),
    steps: [
      { title: L('Olağan dünya', 'Ordinary world', '平凡世界'), hint: L('Kahramanın sıradan hayatı.', "The hero's everyday life.", '主角的日常生活。') },
      { title: L('Macera çağrısı', 'Call to adventure', '冒险的召唤'), hint: L('Düzeni bozan olay.', 'The event that breaks the routine.', '打破日常的事件。') },
      { title: L('Çağrıyı reddetme', 'Refusal of the call', '拒绝召唤'), hint: L('Korku, şüphe, tereddüt.', 'Fear, doubt, hesitation.', '恐惧、怀疑、犹豫。') },
      { title: L('Akıl hocası', 'Meeting the mentor', '遇见导师'), hint: L('Yol gösteren biri ya da bir şey.', 'Someone or something shows the way.', '有人或某样事物指引方向。') },
      { title: L('Eşiği geçmek', 'Crossing the threshold', '跨越门槛'), hint: L('Geri dönüşü olmayan adım.', 'The step with no way back.', '这一步没有回头路。') },
      {
        title: L('Sınavlar, dostlar, düşmanlar', 'Tests, allies, enemies', '考验、盟友与敌人'),
        hint: L('Yeni dünyanın kuralları öğrenilir.', "The new world's rules are learned.", '主角逐渐掌握新世界的规则。')
      },
      { title: L('Mağaraya yaklaşma', 'Approach', '接近'), hint: L('En büyük tehlikeye hazırlık.', 'Preparing for the greatest danger.', '为最大的危险做准备。') },
      { title: L('Büyük sınav', 'Ordeal', '磨难'), hint: L('Ölüm kalım anı.', 'The life-or-death moment.', '生死关头。') },
      { title: L('Ödül', 'Reward', '奖励'), hint: L('Kazanılan güç, bilgi ya da eşya.', 'The power, knowledge or item won.', '赢得的力量、知识或物品。') },
      { title: L('Dönüş yolu', 'The road back', '归途'), hint: L('Kovalama, bedel, son tehlike.', 'Chase, cost, the last danger.', '追捕、代价和最后的危险。') },
      {
        title: L('Yeniden doğuş', 'Resurrection', '复活'),
        hint: L('Son ve en sert sınav; kahraman dönüşür.', 'The final, hardest test; the hero is transformed.', '最后也最艰难的考验；主角由此蜕变。')
      },
      { title: L('İksirle dönüş', 'Return with the elixir', '携灵药归来'), hint: L('Kazandığını eve getirir.', 'They bring what they won back home.', '主角把赢得的东西带回家。') }
    ]
  },
  kishotenketsu: {
    label: L('Kishōtenketsu (4 adım)', 'Kishōtenketsu (4 steps)', 'Kishōtenketsu（4 步）'),
    blurb: L(
      'Çatışma yerine beklenmedik bir dönüşle ilerleyen dört bölümlü yapı.',
      'A four-part shape that moves through an unexpected twist instead of conflict.',
      '由四部分组成的结构，不靠冲突推动，而是以出人意料的转折展开。'
    ),
    steps: [
      { title: L('Ki · Giriş', 'Ki · Introduction', 'Ki · 引入'), hint: L('Karakterler ve dünya tanıtılır.', 'Characters and world are introduced.', '介绍角色与世界。') },
      { title: L('Shō · Gelişme', 'Shō · Development', 'Shō · 发展'), hint: L('Durum derinleşir, büyük değişiklik yok.', 'The situation deepens, no big change.', '局势逐步展开，没有大的变化。') },
      {
        title: L('Ten · Dönüş', 'Ten · Twist', 'Ten · 转折'),
        hint: L('Beklenmedik bir gelişme her şeyi yeniden çerçeveler.', 'An unexpected turn reframes everything.', '出人意料的转折让一切有了新的解读。')
      },
      {
        title: L('Ketsu · Sonuç', 'Ketsu · Conclusion', 'Ketsu · 结论'),
        hint: L('Parçalar yeni anlamıyla birleşir.', 'The parts come together with their new meaning.', '各个部分在新的含义下融为一体。')
      }
    ]
  },
  quest: {
    label: L('Görev döngüsü (6 adım)', 'Quest loop (6 steps)', '任务循环（6 步）'),
    blurb: L(
      'Oyunlarda tekrar eden anlatı döngüsü: kanca, hedef, engel, seçim, sonuç, ödül.',
      'The narrative loop games repeat: hook, goal, obstacle, choice, consequence, reward.',
      '游戏中反复出现的叙事循环：钩子、目标、障碍、选择、后果、奖励。'
    ),
    steps: [
      { title: L('Kanca', 'Hook', '钩子'), hint: L('Oyuncuyu çeken soru ya da olay.', 'The question or event that pulls the player in.', '吸引玩家投入的问题或事件。') },
      { title: L('Hedef', 'Goal', '目标'), hint: L('Açık ve ölçülebilir amaç.', 'A clear, measurable aim.', '清晰、可衡量的目标。') },
      { title: L('Engel', 'Obstacle', '障碍'), hint: L('Hedefin önündeki zorluk.', 'What stands in the way.', '挡在目标前面的困难。') },
      { title: L('Seçim', 'Choice', '选择'), hint: L('Oyuncunun verdiği karar.', 'The decision the player makes.', '玩家做出的决定。') },
      { title: L('Sonuç', 'Consequence', '后果'), hint: L('Kararın dünyaya etkisi.', 'How the decision changes the world.', '这个决定如何改变世界。') },
      { title: L('Ödül', 'Reward', '奖励'), hint: L('Kazanç ve bir sonraki kanca.', 'The payoff, and the next hook.', '收获，以及下一个钩子。') }
    ]
  }
}

export const CIRCLE_MODELS = Object.keys(CIRCLES) as CircleModel[]

export function newCircle(model: CircleModel, name?: string): StoryCircle {
  const def = CIRCLES[model]
  return { id: newId('circle'), name: name ?? def.label.replace(/\s*\(.*\)$/, ''), model, steps: def.steps.map((s) => ({ id: newId('step'), title: s.title, text: '' })) }
}

export const emptyStoryRoom = (): StoryRoom => ({ chapters: [], cards: [], links: [], circles: [], voice: '' })

const str = (v: unknown, max = 200000) => (typeof v === 'string' ? v.slice(0, max) : '')
const num = (v: unknown, def: number) => (typeof v === 'number' && Number.isFinite(v) ? v : def)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const arr = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []) as Record<string, unknown>[]

/** Eksik ya da bozuk alanları tamamlar; kartlar panonun içinde kalır, kopuk ipler atılır */
export function normalizeStoryRoom(r?: Partial<StoryRoom> | null): StoryRoom {
  const src = (r ?? {}) as Record<string, unknown>
  const chapters: StoryChapter[] = arr(src.chapters).map((c) => ({
    id: str(c.id, 80) || newId('ch'),
    title: str(c.title, 300),
    summary: str(c.summary, 4000),
    text: str(c.text),
    status: (['idea', 'draft', 'done'] as const).includes(c.status as ChapterStatus) ? (c.status as ChapterStatus) : 'idea',
    ...(str(c.pov, 120) ? { pov: str(c.pov, 120) } : {}),
    ...(typeof c.updatedAt === 'number' ? { updatedAt: c.updatedAt } : {})
  }))
  const chapterIds = new Set(chapters.map((c) => c.id))
  const cards: StoryCard[] = arr(src.cards).map((c) => ({
    id: str(c.id, 80) || newId('card'),
    title: str(c.title, 300),
    text: str(c.text, 4000),
    color: CARD_COLORS.includes(c.color as CardColor) ? (c.color as CardColor) : 'yellow',
    x: clamp(Math.round(num(c.x, 40)), 0, BOARD_W - CARD_W),
    y: clamp(Math.round(num(c.y, 40)), 0, BOARD_H - CARD_H),
    rot: clamp(num(c.rot, 0), -6, 6),
    ...(typeof c.chapterId === 'string' && chapterIds.has(c.chapterId) ? { chapterId: c.chapterId } : {})
  }))
  const cardIds = new Set(cards.map((c) => c.id))
  const links = arr(src.links)
    .map((l) => ({ id: str(l.id, 80) || newId('link'), from: str(l.from, 80), to: str(l.to, 80), ...(str(l.label, 120) ? { label: str(l.label, 120) } : {}) }))
    .filter((l) => l.from !== l.to && cardIds.has(l.from) && cardIds.has(l.to))
  const circles: StoryCircle[] = arr(src.circles).map((c) => {
    const model = (CIRCLE_MODELS as string[]).includes(c.model as string) ? (c.model as CircleModel) : 'harmon'
    const steps = arr(c.steps).map((s) => ({ id: str(s.id, 80) || newId('step'), title: str(s.title, 200), text: str(s.text, 4000) }))
    return { id: str(c.id, 80) || newId('circle'), name: str(c.name, 200) || CIRCLES[model].label, model, steps: steps.length ? steps : newCircle(model).steps }
  })
  return { chapters, cards, links, circles, voice: str(src.voice, 2000), ...(typeof src.updatedAt === 'number' ? { updatedAt: src.updatedAt } : {}) }
}

export function wordCount(text: string): number {
  const m = text.trim().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)
  return m ? m.length : 0
}

/** Okuma süresi (dakika, ~230 kelime/dk) */
export const readingMinutes = (words: number) => Math.max(1, Math.round(words / 230))

export function totals(r: StoryRoom): { words: number; chapters: number; done: number } {
  return { words: r.chapters.reduce((n, c) => n + wordCount(c.text), 0), chapters: r.chapters.length, done: r.chapters.filter((c) => c.status === 'done').length }
}

/** Yeni kartlar için boş yerler: soldan sağa, üstten alta ızgara; dolu hücreler atlanır */
export function freeSpots(existing: { x: number; y: number }[], n: number, origin = { x: 40, y: 40 }): { x: number; y: number }[] {
  const gapX = CARD_W + 36
  const gapY = CARD_H + 40
  const cols = Math.max(1, Math.floor((BOARD_W - origin.x) / gapX))
  const taken = (x: number, y: number) => existing.some((e) => Math.abs(e.x - x) < CARD_W * 0.7 && Math.abs(e.y - y) < CARD_H * 0.7)
  const out: { x: number; y: number }[] = []
  for (let i = 0; out.length < n && i < 400; i++) {
    const x = origin.x + (i % cols) * gapX
    const y = origin.y + Math.floor(i / cols) * gapY
    if (y > BOARD_H - CARD_H) break
    if (!taken(x, y) && !out.some((o) => o.x === x && o.y === y)) out.push({ x, y })
  }
  while (out.length < n) out.push({ x: clamp(origin.x + out.length * 24, 0, BOARD_W - CARD_W), y: clamp(origin.y + out.length * 24, 0, BOARD_H - CARD_H) })
  return out
}

/** Kartlara hafif, kalıcı bir eğiklik (kimlikten türer: her açılışta aynı) */
export function tiltOf(id: string): number {
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0
  return ((Math.abs(h) % 9) - 4) * 0.6
}

export function makeCards(existing: StoryCard[], rows: { title: string; text: string; color?: string; chapterId?: string }[]): StoryCard[] {
  const spots = freeSpots(existing, rows.length)
  return rows.map((r, i) => {
    const id = newId('card')
    return {
      id,
      title: r.title.slice(0, 300),
      text: r.text.slice(0, 4000),
      color: CARD_COLORS.includes(r.color as CardColor) ? (r.color as CardColor) : CARD_COLORS[i % 4],
      x: spots[i].x,
      y: spots[i].y,
      rot: tiltOf(id),
      ...(r.chapterId ? { chapterId: r.chapterId } : {})
    }
  })
}

/** Kartları bölümlere göre sütunlara dizer (bağsızlar en sağda) */
export function arrangeByChapter(r: StoryRoom): StoryCard[] {
  const cols = [...r.chapters.map((c) => c.id), '']
  const gapX = CARD_W + 40
  const gapY = CARD_H + 26
  const counts = new Map<string, number>()
  return r.cards.map((c) => {
    const key = c.chapterId && cols.includes(c.chapterId) ? c.chapterId : ''
    const col = cols.indexOf(key)
    const row = counts.get(key) ?? 0
    counts.set(key, row + 1)
    return { ...c, x: clamp(40 + col * gapX, 0, BOARD_W - CARD_W), y: clamp(90 + row * gapY, 0, BOARD_H - CARD_H) }
  })
}

const paragraphs = (t: string) =>
  t
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)

/** Yazılan metni Markdown kitap dosyasına çevirir */
export function storyMarkdown(p: Project): string {
  const r = normalizeStoryRoom(p.storyRoom)
  const title = p.bible.projectName || p.name
  const out: string[] = [`# ${title}`, '']
  const premise = p.design?.story?.premise
  if (premise) out.push(`> ${premise.replace(/\n+/g, ' ')}`, '')
  r.chapters.forEach((c, i) => {
    out.push(`## ${c.title || L(`Bölüm ${i + 1}`, `Chapter ${i + 1}`, `第 ${i + 1} 章`)}`, '')
    const body = paragraphs(c.text)
    if (body.length) out.push(body.join('\n\n'), '')
    else if (c.summary) out.push(`*${c.summary}*`, '')
  })
  if (r.circles.length) {
    out.push('---', '', L('## Hikâye döngüleri', '## Story loops', '## 故事循环'), '')
    for (const c of r.circles) {
      out.push(`### ${c.name}`, '')
      c.steps.forEach((s, i) => out.push(`${i + 1}. **${s.title}**${s.text ? ` — ${s.text}` : ''}`))
      out.push('')
    }
  }
  return (
    out
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim() + '\n'
  )
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s)
const tail = (s: string, n: number) => (s.length > n ? `…${s.slice(-n)}` : s)

/** Yapay zekâya verilecek hikâye bağlamı: üslup, bölüm özetleri, kartlar, döngüler (sınırlı uzunlukta) */
export function storyContext(r: StoryRoom, focusId?: string): string {
  const lines: string[] = []
  if (r.voice) lines.push(`NARRATIVE VOICE: ${r.voice}`)
  if (r.chapters.length) {
    lines.push('CHAPTERS SO FAR:')
    r.chapters.forEach((c, i) => {
      const mark = c.id === focusId ? ' ← THIS CHAPTER' : ''
      lines.push(`${i + 1}. ${c.title || '(untitled)'} [${c.status}, ${wordCount(c.text)} words]${mark}: ${clip(c.summary || c.text.replace(/\s+/g, ' '), 500)}`)
    })
  }
  const focus = r.cards.filter((c) => c.chapterId && c.chapterId === focusId)
  const free = r.cards.filter((c) => !c.chapterId)
  if (focus.length) lines.push(`SCENE CARDS FOR THIS CHAPTER:\n${focus.map((c) => `- ${c.title}: ${clip(c.text, 300)}`).join('\n')}`)
  if (free.length)
    lines.push(
      `IDEA CARDS ON THE BOARD:\n${free
        .slice(0, 30)
        .map((c) => `- ${c.title}: ${clip(c.text, 200)}`)
        .join('\n')}`
    )
  for (const c of r.circles.slice(0, 3)) {
    const filled = c.steps.filter((s) => s.text)
    if (filled.length) lines.push(`STORY LOOP "${c.name}" (${c.model}): ${filled.map((s) => `${s.title}: ${clip(s.text, 160)}`).join(' → ')}`)
  }
  return lines.join('\n')
}

/** Önceki bölümün son kısmı (devamlılık için) */
export function previousTail(r: StoryRoom, chapterId: string, n = 2500): string {
  const i = r.chapters.findIndex((c) => c.id === chapterId)
  if (i <= 0) return ''
  return tail(r.chapters[i - 1].text.trim(), n)
}

export { clip as clipText, tail as tailText }
