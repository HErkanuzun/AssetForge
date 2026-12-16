// SPDX-License-Identifier: AGPL-3.0-only
// Hikâye haritası: Oyun Tasarımı'ndaki perdeler, Hikâye Odası'ndaki bölümler, karakterler, görevler ve diyalog konuşmacıları
// haritaya bağlanır. Neyin haritada olduğu / olmadığı (kapsam), yapay zekâya verilen harita özeti ve yapay zekâsız
// otomatik yerleşim (başlangıçtan dışa doğru, bölüm sırasıyla, perde sonlarında kırılma noktası, karakterler ilk
// göründükleri bölümün yanında) burada.
import type { GameQuest, MapPoi, MapPoiKind, MapPoint, MapStage, Project, StoryAct, StoryChapter, StoryCharacter, WorldMap } from './types'
import { POI_KINDS, rid, stageIndex } from './worldMap'
import { DEEP_WATER_M, type MapIssue, type NavGrid } from './mapRaster'
import { L } from './i18n'

export interface NpcRef {
  /** StoryCharacter.id ya da (karakter listesinde yoksa) konuşmacı adı */
  key: string
  name: string
  role: string
  /** Verdiği görevler (GameQuest.id) */
  quests: string[]
}

export interface StorySource {
  acts: StoryAct[]
  chapters: StoryChapter[]
  characters: StoryCharacter[]
  quests: GameQuest[]
  npcs: NpcRef[]
  /** Dünya bölgeleri (görevin bölgesi Region.id tutar) */
  regions: { id: string; name: string }[]
}

const NOT_NPC = /^(player|oyuncu|narrator|anlatıcı|you|sen|system|sistem)$/i

/** Projeden hikâye kaynağı (eksik bölümler boş liste) */
export function storySource(p: Partial<Pick<Project, 'design' | 'storyRoom' | 'gameData' | 'world'>>): StorySource {
  const acts = p.design?.story?.acts ?? []
  const characters = p.design?.story?.characters ?? []
  const chapters = p.storyRoom?.chapters ?? []
  const quests = p.gameData?.quests ?? []
  const npcs: NpcRef[] = characters.map((c) => ({ key: c.id, name: c.name, role: c.role, quests: [] }))
  const byName = (n: string) => npcs.find((x) => x.name.trim().toLowerCase() === n.trim().toLowerCase())
  const add = (name: string, role: string) => {
    const n = name.trim()
    if (!n || NOT_NPC.test(n) || byName(n)) return
    npcs.push({ key: n, name: n, role, quests: [] })
  }
  for (const q of quests) if (q.giver) add(q.giver, L('Görev veren', 'Quest giver', '任务发布者'))
  for (const d of p.gameData?.dialogue ?? []) if (d.speaker) add(d.speaker, L('Konuşmacı', 'Speaker', '说话人'))
  for (const q of quests) {
    const n = q.giver ? byName(q.giver) : undefined
    if (n) n.quests.push(q.id)
  }
  const regions = (p.world?.regions ?? []).map((r) => ({ id: r.id, name: r.name }))
  return { acts, chapters, characters, quests, npcs, regions }
}

export const npcName = (src: StorySource, key: string | undefined): string => (key ? (src.npcs.find((n) => n.key === key)?.name ?? key) : '')

export interface StoryCoverage {
  /** on: bu haritada değil ama projenin başka bir haritasında (adı) */
  chapters: { chapter: StoryChapter; index: number; poi?: MapPoi; on?: string }[]
  npcs: { npc: NpcRef; poi?: MapPoi; on?: string }[]
  quests: { quest: GameQuest; poi?: MapPoi; on?: string }[]
  acts: { act: StoryAct; stage?: MapStage }[]
  issues: MapIssue[]
}

/** Hikâyenin ne kadarı haritada ve tutarlı mı. Projenin öteki haritalarında yeri olan şey eksik sayılmaz */
export function storyCoverage(m: WorldMap, src: StorySource, maps: WorldMap[] = []): StoryCoverage {
  const issues: MapIssue[] = []
  const others = maps.filter((x) => x.id !== m.id)
  const find = (is: (p: MapPoi) => boolean): { poi?: MapPoi; on?: string } => {
    const poi = m.pois.find(is)
    return poi ? { poi } : { on: others.find((x) => x.pois.some(is))?.name }
  }
  const chapters = src.chapters.map((chapter, index) => ({ chapter, index, ...find((p) => p.chapter === chapter.id) }))
  const npcs = src.npcs.map((npc) => ({ npc, ...find((p) => p.kind === 'npc' && p.npc === npc.key) }))
  const quests = src.quests.map((quest) => ({ quest, ...find((p) => p.quest === quest.id) }))
  const acts = src.acts.map((act) => ({ act, stage: m.stages.find((s) => s.actId === act.id) }))

  const missing = chapters.filter((c) => !c.poi && c.on === undefined)
  if (src.chapters.length && missing.length)
    issues.push({
      level: 'info',
      text: L(
        `${missing.length} hikâye bölümü haritada yok: ${missing
          .slice(0, 4)
          .map((c) => `“${c.chapter.title}”`)
          .join(', ')}${missing.length > 4 ? '…' : ''}`,
        `${missing.length} story chapters are not on the map: ${missing
          .slice(0, 4)
          .map((c) => `“${c.chapter.title}”`)
          .join(', ')}${missing.length > 4 ? '…' : ''}`,
        `${missing.length} 个故事章节不在地图上：${missing
          .slice(0, 4)
          .map((c) => `“${c.chapter.title}”`)
          .join(', ')}${missing.length > 4 ? '…' : ''}`
      )
    })
  // bölüm sırası ile aşama sırası çelişmesin: sonraki bölüm daha önceki bir aşamada olmasın
  let lastStage = -1
  let lastTitle = ''
  for (const c of chapters) {
    if (!c.poi || c.poi.kind === 'spawn') continue
    const st = stageIndex(m, c.poi.stage)
    if (st < lastStage)
      issues.push({
        level: 'warn',
        text: L(
          `“${c.chapter.title}” bölümü “${lastTitle}” bölümünden sonra geliyor ama haritada daha önceki bir aşamada (${m.stages[st]?.name ?? '?'}).`,
          `Chapter “${c.chapter.title}” comes after “${lastTitle}” but is in an earlier stage on the map (${m.stages[st]?.name ?? '?'}).`,
          `章节“${c.chapter.title}”排在“${lastTitle}”之后，但在地图上处于更早的阶段（${m.stages[st]?.name ?? '?'}）。`
        ),
        at: c.poi,
        ref: c.poi.id
      })
    lastStage = Math.max(lastStage, st)
    lastTitle = c.chapter.title
  }
  for (const q of quests) {
    if (q.poi || q.on !== undefined) continue
    const giver = q.quest.giver ? src.npcs.find((n) => n.name.toLowerCase() === q.quest.giver.toLowerCase()) : undefined
    const g = giver ? npcs.find((n) => n.npc.key === giver.key) : undefined
    if (!g?.poi && g?.on === undefined)
      issues.push({
        level: 'info',
        text: L(
          `“${q.quest.title}” görevinin haritada yeri yok${q.quest.giver ? ` (veren: ${q.quest.giver})` : ''}.`,
          `Quest “${q.quest.title}” has no place on the map${q.quest.giver ? ` (giver: ${q.quest.giver})` : ''}.`,
          `任务“${q.quest.title}”在地图上没有位置${q.quest.giver ? `（发布者：${q.quest.giver}）` : ''}。`
        )
      })
  }
  for (const p of m.pois)
    if (p.kind === 'npc' && !p.npc)
      issues.push({
        level: 'info',
        text: L(`NPC noktası “${p.name || '?'}” bir karaktere bağlı değil.`, `NPC point “${p.name || '?'}” is not linked to a character.`, `NPC 点“${p.name || '?'}”没有关联角色。`),
        at: p,
        ref: p.id
      })
  return { chapters, npcs, quests, acts, issues }
}

// ---------------------------------------------------------------------------
// Öneri (yapay zekâ ya da otomatik) ve uygulanması

export interface PlacementPoi {
  kind: MapPoiKind
  name: string
  x: number
  y: number
  /** Aşama sırası (0 = ilk) */
  stage: number
  /** Kırılma noktası: açtığı aşamanın sırası */
  unlocks?: number
  chapter?: string
  npc?: string
  quest?: string
  order?: number
  note?: string
}

export interface StoryPlacement {
  stages: { name: string; actId?: string }[]
  pois: PlacementPoi[]
  note: string
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0.5))

/**
 * Öneriyi haritaya ekler: aşamalar sırayla mevcut aşamaların üstüne yazılır (kimlikleri korunur, alanların açılış
 * aşaması bozulmaz), fazlası eklenir. Haritada zaten olan bölüm, NPC, görev ve başlangıç yeniden eklenmez.
 */
export function applyPlacement(m: WorldMap, pl: StoryPlacement, snap: (p: MapPoint) => MapPoint = (p) => p): { map: WorldMap; added: number } {
  const stages: MapStage[] = m.stages.map((s) => ({ ...s }))
  pl.stages.forEach((s, i) => {
    const name = s.name.trim() || L(`Aşama ${i + 1}`, `Stage ${i + 1}`, `阶段 ${i + 1}`)
    if (stages[i]) stages[i] = { ...stages[i], name, ...(s.actId ? { actId: s.actId } : {}) }
    else stages.push({ id: rid('st'), name, ...(s.actId ? { actId: s.actId } : {}) })
  })
  if (!stages.length) stages.push({ id: rid('st'), name: L('Başlangıç', 'Beginning', '开始') })
  const sid = (i: number | undefined) => (i === undefined || i < 0 ? '' : (stages[Math.min(stages.length - 1, Math.round(i))]?.id ?? ''))
  const pois = [...m.pois]
  let added = 0
  for (const q of pl.pois) {
    if (!(q.kind in POI_KINDS)) continue
    const dup =
      (q.kind === 'spawn' && pois.some((p) => p.kind === 'spawn')) ||
      (!!q.chapter && pois.some((p) => p.chapter === q.chapter)) ||
      (q.kind === 'npc' && !!q.npc && pois.some((p) => p.kind === 'npc' && p.npc === q.npc)) ||
      (q.kind === 'quest' && !!q.quest && pois.some((p) => p.quest === q.quest)) ||
      (q.kind === 'breaking' && q.unlocks !== undefined && !!sid(q.unlocks) && pois.some((p) => p.kind === 'breaking' && p.unlocks === sid(q.unlocks))) ||
      (!q.chapter && !q.npc && !q.quest && !!q.name.trim() && pois.some((p) => p.kind === q.kind && p.name.trim() === q.name.trim()))
    if (dup) continue
    const at = snap({ x: clamp01(q.x), y: clamp01(q.y) })
    const poi: MapPoi = { id: rid('poi'), name: q.name.slice(0, 120), kind: q.kind, x: at.x, y: at.y, stage: q.kind === 'spawn' ? '' : sid(q.stage), note: (q.note ?? '').slice(0, 2000) }
    if (q.kind === 'breaking' && q.unlocks !== undefined && q.unlocks >= 0) poi.unlocks = sid(q.unlocks) || undefined
    if (q.order) poi.order = Math.round(q.order)
    if (q.chapter) poi.chapter = q.chapter
    if (q.npc) poi.npc = q.npc
    if (q.quest) poi.quest = q.quest
    pois.push(poi)
    added++
  }
  return { map: { ...m, stages, pois, updatedAt: Date.now() }, added }
}

/** Yürünebilir ve kuru en yakın noktaya çeker (analiz ızgarasında) */
export function snapper(nav: NavGrid, water: Float32Array | null): (p: MapPoint) => MapPoint {
  const n = nav.n
  const ok = (i: number) => nav.walk[i] === 1 && (!water || water[i] <= DEEP_WATER_M * 0.3)
  return (p) => {
    const cx = Math.round(clamp01(p.x) * (n - 1))
    const cy = Math.round(clamp01(p.y) * (n - 1))
    if (ok(cy * n + cx)) return { x: clamp01(p.x), y: clamp01(p.y) }
    // halka halka ara; ilk bulunan halkadan sonra √2 katına kadar bakıp düz uzaklıkça en yakını al
    let best = -1
    let bestD = Infinity
    let limit = n
    for (let r = 1; r < n && r <= limit; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
          const x = cx + dx
          const y = cy + dy
          if (x < 0 || y < 0 || x >= n || y >= n || !ok(y * n + x)) continue
          const d = dx * dx + dy * dy
          if (d < bestD) {
            bestD = d
            best = y * n + x
            if (limit === n) limit = Math.ceil(r * Math.SQRT2)
          }
        }
    if (best >= 0) return { x: (best % n) / (n - 1), y: ((best / n) | 0) / (n - 1) }
    return p
  }
}

export interface RegionSpot {
  value: number
  /** Region.id ('' = bilinmiyor) */
  id: string
  name: string
  x: number
  y: number
  /** Haritanın yüzde kaçı */
  share: number
}

/** Bölge boyasından her bölgenin ağırlık merkezi ve payı */
export function regionSpots(paint: Uint8Array | undefined, size: number, regionOf: (v: number) => { id: string; name: string } | undefined): RegionSpot[] {
  if (!paint) return []
  const acc = new Map<number, { sx: number; sy: number; n: number }>()
  const step = Math.max(1, Math.floor(size / 128))
  let total = 0
  for (let y = 0; y < size; y += step)
    for (let x = 0; x < size; x += step) {
      total++
      const v = paint[y * size + x]
      if (!v) continue
      const a = acc.get(v) ?? { sx: 0, sy: 0, n: 0 }
      a.sx += x
      a.sy += y
      a.n++
      acc.set(v, a)
    }
  return [...acc.entries()]
    .map(([value, a]) => ({ value, id: regionOf(value)?.id ?? '', name: regionOf(value)?.name ?? `#${value}`, x: a.sx / a.n / (size - 1), y: a.sy / a.n / (size - 1), share: a.n / total }))
    .sort((a, b) => a.value - b.value)
}

/** Yapay zekâya verilen harita özeti: kaba ızgara (su, uçurum, bölge), bölgeler, mevcut noktalar ve alanlar */
export function mapDigest(m: WorldMap, nav: NavGrid, water: Float32Array | null, spots: RegionSpot[], paint?: Uint8Array, paintSize = 0, cells = 16): string {
  const n = nav.n
  const rows: string[] = []
  const sym = (v: number) => (v ? String.fromCharCode(v <= 9 ? 48 + v : 55 + v) : '.')
  for (let r = 0; r < cells; r++) {
    let row = ''
    for (let c = 0; c < cells; c++) {
      const x = Math.round(((c + 0.5) / cells) * (n - 1))
      const y = Math.round(((r + 0.5) / cells) * (n - 1))
      const i = y * n + x
      if (water && water[i] > DEEP_WATER_M) row += '~'
      else if (!nav.walk[i]) row += '^'
      else if (paint && paintSize) row += sym(paint[Math.round(((r + 0.5) / cells) * (paintSize - 1)) * paintSize + Math.round(((c + 0.5) / cells) * (paintSize - 1))])
      else row += '.'
    }
    rows.push(row)
  }
  const f = (v: number) => v.toFixed(2)
  return [
    `Map: ${m.name}, ${m.sizeM} m × ${m.sizeM} m, height range ${m.heightM} m${m.seaM !== undefined ? `, sea level ${m.seaM} m` : ''}. Coordinates x (west→east) and y (north→south) run 0..1.`,
    `Grid ${cells}×${cells} (row = y, column = x, each cell ${(m.sizeM / cells).toFixed(0)} m): '~' deep water, '^' cliff / too steep, '.' unpainted land, digit/letter = region code.`,
    ...rows.map((r, i) => `${String(i).padStart(2, '0')} ${r}`),
    spots.length
      ? `Regions: ${spots.map((s) => `${s.value <= 9 ? s.value : String.fromCharCode(55 + s.value)} = ${s.name} (centre ${f(s.x)},${f(s.y)}, ${Math.round(s.share * 100)}%)`).join('; ')}`
      : 'Regions: none painted.',
    m.pois.length
      ? `Existing points: ${m.pois.map((p) => `${p.kind} "${p.name || POI_KINDS[p.kind].label}" at ${f(p.x)},${f(p.y)} stage ${p.kind === 'spawn' ? '-' : stageIndex(m, p.stage)}`).join('; ')}`
      : 'Existing points: none.',
    m.zones.length
      ? `Areas: ${m.zones
          .map((z) => {
            const xs = z.points.map((p) => p.x)
            const ys = z.points.map((p) => p.y)
            return `${z.kind} "${z.name}" box ${f(Math.min(...xs))},${f(Math.min(...ys))}–${f(Math.max(...xs))},${f(Math.max(...ys))}${z.opensAt ? ` opens at stage ${stageIndex(m, z.opensAt)}` : ''}${z.minLevel ? ` level ${z.minLevel}-${z.maxLevel || '?'}` : ''}`
          })
          .join('; ')}`
      : 'Areas: none.',
    `Current stages: ${m.stages.map((s, i) => `${i} "${s.name}"`).join(', ')}`
  ].join('\n')
}

/** Hikâyenin yapay zekâya özeti (bölümler kısaltılır) */
export function storyDigest(src: StorySource, maxChars = 9000): string {
  const out: string[] = []
  if (src.acts.length) out.push(`Acts (in order):\n${src.acts.map((a, i) => `${i}. [${a.id}] ${a.title}: ${a.summary}${a.beats.length ? ` Beats: ${a.beats.join(' / ')}` : ''}`).join('\n')}`)
  if (src.chapters.length)
    out.push(
      `Chapters (in order):\n${src.chapters.map((c, i) => `${i + 1}. [${c.id}] ${c.title}${c.pov ? ` (POV ${c.pov})` : ''}: ${(c.summary || c.text.slice(0, 280)).replace(/\s+/g, ' ').slice(0, 400)}`).join('\n')}`
    )
  if (src.npcs.length) out.push(`Characters / NPCs:\n${src.npcs.map((n) => `- [${n.key}] ${n.name} (${n.role})${n.quests.length ? ` gives quests ${n.quests.join(', ')}` : ''}`).join('\n')}`)
  if (src.quests.length)
    out.push(
      `Quests:\n${src.quests.map((q) => `- [${q.id}] ${q.title}: ${q.summary.slice(0, 200)}${q.giver ? ` Giver: ${q.giver}.` : ''}${q.region ? ` Region: ${src.regions.find((r) => r.id === q.region)?.name ?? q.region}.` : ''}${q.requires ? ` Requires ${q.requires}.` : ''}`).join('\n')}`
    )
  const s = out.join('\n\n')
  return s.length > maxChars ? `${s.slice(0, maxChars)}…` : s
}

// ---------------------------------------------------------------------------
// Yapay zekâsız otomatik yerleşim

export interface AutoPlaceInput {
  map: WorldMap
  src: StorySource
  nav: NavGrid
  water: Float32Array | null
  spots?: RegionSpot[]
}

const GOLDEN = 2.399963

/** Başlangıçtan yürüme uzaklığı (hücre); ulaşılamayan -1 */
function walkDistance(nav: NavGrid, ok: (i: number) => boolean, start: number): Float32Array {
  const n = nav.n
  const dist = new Float32Array(n * n).fill(-1)
  if (!ok(start)) return dist
  // Dijkstra yerine katmanlı BFS (8 komşu, köşegen √2 yaklaşık): ızgara küçük, yeterince doğru
  dist[start] = 0
  let frontier = [start]
  while (frontier.length) {
    const next: number[] = []
    for (const i of frontier) {
      const x = i % n
      const y = (i / n) | 0
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue
          const xx = x + dx
          const yy = y + dy
          if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue
          const j = yy * n + xx
          if (!ok(j)) continue
          const d = dist[i] + (dx && dy ? Math.SQRT2 : 1)
          if (dist[j] < 0 || d < dist[j] - 1e-6) {
            dist[j] = d
            next.push(j)
          }
        }
    }
    frontier = next
  }
  return dist
}

/** Bölümleri başlangıçtan dışa doğru sırayla, her perdenin sonuna kırılma noktası, karakterleri ilk göründükleri yere koyar */
export function autoPlace(i: AutoPlaceInput): StoryPlacement {
  const { map: m, src, nav } = i
  const n = nav.n
  const water = i.water
  const ok = (k: number) => nav.walk[k] === 1 && (!water || water[k] <= DEEP_WATER_M * 0.3)
  const snap = snapper(nav, water)
  const cell = (p: MapPoint) => Math.round(p.y * (n - 1)) * n + Math.round(p.x * (n - 1))
  const pt = (k: number): MapPoint => ({ x: (k % n) / (n - 1), y: ((k / n) | 0) / (n - 1) })
  const spots = i.spots ?? []

  const stages = src.acts.length ? src.acts.map((a) => ({ name: a.title, actId: a.id })) : m.stages.map((s) => ({ name: s.name, actId: s.actId }))
  const S = Math.max(1, stages.length)
  const pois: PlacementPoi[] = []

  // başlangıç
  const existing = m.pois.find((p) => p.kind === 'spawn')
  let spawn: MapPoint
  if (existing) spawn = existing
  else {
    const first = spots[0]
    spawn = snap(first ? { x: first.x, y: first.y } : { x: 0.3, y: 0.7 })
    pois.push({ kind: 'spawn', name: L('Başlangıç', 'Spawn', '出生点'), x: spawn.x, y: spawn.y, stage: 0 })
  }
  const dist = walkDistance(nav, ok, cell(snap(spawn)))
  let maxD = 0
  for (const d of dist) maxD = Math.max(maxD, d)
  // kenardan %5 pay: oyuncu haritanın sınırında hikâye yaşamasın
  const edge = Math.round(0.05 * (n - 1))
  const inner = (k: number) => {
    const x = k % n
    const y = (k / n) | 0
    return x >= edge && y >= edge && x <= n - 1 - edge && y <= n - 1 - edge
  }
  const cands: number[] = []
  for (let k = 0; k < dist.length; k++) if (dist[k] > 0 && inner(k)) cands.push(k)
  if (!cands.length) for (let k = 0; k < dist.length; k++) if (dist[k] > 0) cands.push(k)
  let maxIn = 0
  for (const k of cands) maxIn = Math.max(maxIn, dist[k])
  if (maxIn > 0) maxD = maxIn

  const used: MapPoint[] = [spawn]
  const minGap = 0.05
  const pick = (target: number, angle: number, near?: MapPoint): MapPoint => {
    // hedef uzaklıkta, tercih edilen yöne en yakın, öncekilerden yeterince uzak hücre
    const want = near ?? { x: spawn.x + Math.cos(angle) * 0.5, y: spawn.y + Math.sin(angle) * 0.5 }
    let best = -1
    let bestScore = Infinity
    for (const k of cands) {
      const p = pt(k)
      const dd = Math.abs(dist[k] - target) / Math.max(1, maxD)
      const dir = Math.hypot(p.x - want.x, p.y - want.y)
      const crowd = used.some((u) => Math.hypot(u.x - p.x, u.y - p.y) < minGap) ? 1 : 0
      const score = (near ? dir * 3 : dd * 3 + dir) + crowd * 2
      if (score < bestScore) {
        bestScore = score
        best = k
      }
    }
    const p = best >= 0 ? pt(best) : snap({ x: spawn.x + 0.05, y: spawn.y })
    used.push(p)
    return p
  }

  const regionFor = (text: string): MapPoint | undefined => {
    const t = text.toLowerCase()
    const s = spots.find((r) => r.name.length > 2 && t.includes(r.name.toLowerCase()))
    return s ? snap({ x: s.x, y: s.y }) : undefined
  }

  // bölümler: perdelere eşit bölünür, uzaklık sırayla artar
  const C = src.chapters.length
  const chapterAt = new Map<string, { p: MapPoint; stage: number }>()
  src.chapters.forEach((c, j) => {
    const stage = Math.min(S - 1, Math.floor((j * S) / Math.max(1, C)))
    const target = maxD * ((j + 1) / (C + 1))
    const p = pick(target, j * GOLDEN, regionFor(`${c.title} ${c.summary}`))
    chapterAt.set(c.id, { p, stage })
    pois.push({ kind: 'story', name: c.title, x: p.x, y: p.y, stage, chapter: c.id, order: j + 1, note: c.summary.slice(0, 400) })
  })
  if (!C)
    // bölüm yoksa perde başına bir hikâye anı
    stages.forEach((s, j) => {
      const p = pick(maxD * ((j + 1) / (S + 1)), j * GOLDEN)
      pois.push({ kind: 'story', name: s.name, x: p.x, y: p.y, stage: j, order: 1 })
    })

  // kırılma noktaları: perdenin son anının biraz ötesinde
  for (let s = 0; s < S - 1; s++) {
    const last = [...pois].reverse().find((p) => p.kind === 'story' && p.stage === s)
    const base = last ? { x: last.x, y: last.y } : spawn
    const d = dist[cell(snap(base))] ?? 0
    const p = pick(Math.min(maxD, d + maxD * 0.06), (s + 0.5) * GOLDEN)
    pois.push({ kind: 'breaking', name: L(`Kırılma: ${stages[s + 1].name}`, `Break: ${stages[s + 1].name}`, `转折点：${stages[s + 1].name}`), x: p.x, y: p.y, stage: s, unlocks: s + 1, order: 999 })
  }

  // karakterler: bakış açısı ya da adı geçtiği ilk bölümün yanında; yoksa başlangıç yakınında
  src.npcs.forEach((npc, j) => {
    const name = npc.name.toLowerCase()
    const ch = src.chapters.find((c) => (c.pov ?? '').toLowerCase() === name || `${c.title} ${c.summary} ${c.text.slice(0, 4000)}`.toLowerCase().includes(name))
    const at = ch ? chapterAt.get(ch.id) : undefined
    const base = at?.p ?? spawn
    const a = j * GOLDEN
    const p = snap({ x: clamp01(base.x + Math.cos(a) * 0.025), y: clamp01(base.y + Math.sin(a) * 0.025) })
    used.push(p)
    pois.push({ kind: 'npc', name: npc.name, x: p.x, y: p.y, stage: at?.stage ?? 0, npc: npc.key, note: npc.role })
  })

  // görevler: verenin yanında, yoksa bölgesinde
  src.quests.forEach((q, j) => {
    const giver = pois.find((p) => p.kind === 'npc' && q.giver && p.name.toLowerCase() === q.giver.toLowerCase())
    const region = q.region ? spots.find((s) => s.id === q.region || s.name === q.region) : undefined
    const base = giver ?? (region ? snap({ x: region.x, y: region.y }) : undefined)
    const a = j * GOLDEN + 1
    const p = base ? snap({ x: clamp01(base.x + Math.cos(a) * 0.03), y: clamp01(base.y + Math.sin(a) * 0.03) }) : pick(maxD * 0.3, a)
    pois.push({ kind: 'quest', name: q.title, x: p.x, y: p.y, stage: giver?.stage ?? 0, quest: q.id, note: q.summary.slice(0, 300) })
  })

  return {
    stages,
    pois,
    note: L(
      `${C} bölüm başlangıçtan dışa doğru sırayla, ${Math.max(0, S - 1)} kırılma noktası perde sonlarında, ${src.npcs.length} karakter ilk göründükleri yerde.`,
      `${C} chapters in order outward from the spawn, ${Math.max(0, S - 1)} breaking points at the act ends, ${src.npcs.length} characters where they first appear.`,
      `${C} 个章节从出生点向外依次排列，${Math.max(0, S - 1)} 个转折点位于各幕结尾，${src.npcs.length} 个角色位于其首次登场处。`
    )
  }
}
