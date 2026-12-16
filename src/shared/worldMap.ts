// SPDX-License-Identifier: AGPL-3.0-only
// Harita Masası — model: tür sözlükleri, yeni harita, geometri, Unreal Landscape ölçüleri, hikâye aşaması ve seviye
// kilitleri. Raster işlemleri (yükseklik, su, boya, analiz ızgarası) shared/mapRaster.ts'te.
import type { BiomeType, MapPoi, MapPoiKind, MapPoint, MapStage, MapZone, MapZoneKind, WorldMap } from './types'
import { L } from './i18n'
import { normalizePlanet } from './planetModel'

/** Unreal Landscape'in önerdiği yükseklik haritası çözünürlükleri (bileşen düzenine tam oturur) */
export const MAP_RESOLUTIONS = [505, 1009, 2017, 4033] as const

/** Boya katmanı çözünürlüğü (bölge sınırları için yeterli; Unreal'a giderken yumuşatılarak büyütülür) */
export const PAINT_RES = 1024

export const POI_KINDS: Record<MapPoiKind, { label: string; color: string; glyph: string; help: string }> = {
  spawn: { label: L('Başlangıç', 'Spawn', '出生点'), color: '#4ade80', glyph: '▶', help: L('Oyuncunun oyuna başladığı yer', 'Where the player starts', '玩家开始游戏的位置') },
  story: { label: L('Hikâye anı', 'Story beat', '剧情节点'), color: '#60a5fa', glyph: '✦', help: L('Hikâyenin ilerlediği bir sahne', 'A scene where the story moves on', '剧情推进的场景') },
  breaking: {
    label: L('Kırılma noktası', 'Breaking point', '转折点'),
    color: '#f43f5e',
    glyph: '⚡',
    help: L('Ulaşılınca hikâyeyi sonraki aşamaya geçiren an: yeni alanlar açılır', 'Reaching it moves the story to the next stage: new areas open', '到达后剧情进入下一阶段：新区域开放')
  },
  quest: { label: L('Görev', 'Quest', '任务'), color: '#facc15', glyph: '!', help: L('Görev verilen ya da görevin geçtiği yer', 'Where a quest is given or takes place', '接取任务或任务发生的地点') },
  npc: {
    label: L('NPC', 'NPC'),
    color: '#f472b6',
    glyph: '☻',
    help: L('Hikâyedeki bir karakterin ya da görev verenin durduğu yer', 'Where a story character or quest giver stands', '故事中的角色或任务发布者所在的位置')
  },
  settlement: { label: L('Yerleşim', 'Settlement', '聚落'), color: '#f59e0b', glyph: '⌂', help: L('Köy, kasaba, üs: güvenli merkez', 'Village, town, base: a safe hub', '村庄、城镇、基地：安全枢纽') },
  camp: { label: L('Kamp', 'Camp', '营地'), color: '#fb923c', glyph: '▲', help: L('Dinlenme ya da kayıt noktası', 'Rest or save point', '休息或存档点') },
  dungeon: {
    label: L('Zindan / iç mekân', 'Dungeon / interior', '地牢 / 室内'),
    color: '#a78bfa',
    glyph: '◆',
    help: L('Mağara, bunker, zindan girişi', 'Cave, bunker, dungeon entrance', '洞穴、掩体、地牢入口')
  },
  boss: { label: L('Boss', 'Boss', '首领'), color: '#ef4444', glyph: '☠', help: L('Güçlü düşman ya da boss dövüşü', 'A strong enemy or boss fight', '强大的敌人或首领战') },
  landmark: {
    label: L('Simge yapı', 'Landmark', '地标'),
    color: '#e2e8f0',
    glyph: '♜',
    help: L('Uzaktan görünen, yön bulduran yapı', 'Seen from afar, helps the player find their way', '从远处就能看到，帮助玩家辨明方向')
  },
  vista: { label: L('Manzara', 'Vista', '观景点'), color: '#22d3ee', glyph: '◉', help: L('Haritayı gösteren seyir noktası', 'A lookout that shows the map', '能显示地图的观景点') },
  travel: { label: L('Hızlı seyahat', 'Fast travel', '快速旅行'), color: '#38bdf8', glyph: '⇄', help: L('Hızlı seyahat noktası', 'Fast travel point', '快速旅行点') },
  resource: { label: L('Kaynak', 'Resource', '资源'), color: '#84cc16', glyph: '✚', help: L('Toplanabilir kaynak alanı', 'A gatherable resource area', '可采集资源的区域') },
  secret: { label: L('Gizli', 'Secret', '隐藏点'), color: '#c084fc', glyph: '?', help: L('Gizli alan ya da ödül', 'A hidden area or reward', '隐藏区域或奖励') }
}

export const POI_KIND_ORDER = Object.keys(POI_KINDS) as MapPoiKind[]

export const ZONE_KINDS: Record<MapZoneKind, { label: string; color: string; help: string }> = {
  open: { label: L('Serbest', 'Open', '开放'), color: '#4ade80', help: L('Her zaman gezilebilir', 'Always explorable', '随时可以探索') },
  story: { label: L('Hikâyeyle açılır', 'Story-gated', '剧情解锁'), color: '#60a5fa', help: L('Seçilen aşamaya gelince açılır', 'Opens at the chosen stage', '到达选定阶段后开放') },
  level: { label: L('Seviye alanı', 'Level area', '等级区域'), color: '#facc15', help: L('Önerilen seviye aralığı olan alan', 'An area with a recommended level range', '有推荐等级范围的区域') },
  safe: { label: L('Güvenli bölge', 'Safe area', '安全区'), color: '#22d3ee', help: L('Düşman yok: yerleşim, üs', 'No enemies: settlement, base', '没有敌人：聚落、基地') },
  danger: { label: L('Tehlikeli', 'Dangerous', '危险'), color: '#f97316', help: L('Yüksek tehdit: radyasyon, güçlü düşman', 'High threat: radiation, strong enemies', '高威胁：辐射、强敌') },
  blocked: { label: L('Geçilmez', 'Impassable', '不可通行'), color: '#94a3b8', help: L('Harita sınırı ya da hiç girilmeyen yer', 'Map border or a place never entered', '地图边界或从未进入的地方') }
}

export const ZONE_KIND_ORDER = Object.keys(ZONE_KINDS) as MapZoneKind[]

/** Biyomun haritadaki rengi (bölge boyası, sRGB 0-255) */
export const BIOME_COLOR: Record<BiomeType, [number, number, number]> = {
  desert: [214, 180, 118],
  forest: [74, 112, 58],
  jungle: [52, 110, 48],
  snow: [226, 232, 240],
  swamp: [92, 104, 62],
  grassland: [132, 160, 82],
  mountain: [138, 128, 118],
  coast: [218, 200, 150],
  volcanic: [80, 62, 56],
  cave: [96, 92, 88],
  urban: [150, 150, 156],
  ruins: [168, 152, 120],
  scifi: [120, 138, 168]
}

/** Unreal Landscape boya katmanları: ad (ASCII), renk (otomatik malzeme), açıklama */
export const GROUND_LAYERS = {
  Grass: { color: [0.2, 0.3, 0.1], label: L('Çimen', 'Grass', '草地') },
  Forest: { color: [0.16, 0.2, 0.09], label: L('Orman zemini', 'Forest floor', '森林地表') },
  Sand: { color: [0.62, 0.52, 0.34], label: L('Kum', 'Sand', '沙地') },
  Snow: { color: [0.85, 0.88, 0.92], label: L('Kar', 'Snow', '雪') },
  Rock: { color: [0.3, 0.29, 0.27], label: L('Kaya', 'Rock', '岩石') },
  Mud: { color: [0.2, 0.17, 0.12], label: L('Çamur', 'Mud', '泥土') },
  Gravel: { color: [0.4, 0.38, 0.35], label: L('Çakıl / yol', 'Gravel / road', '砾石 / 道路') },
  Ash: { color: [0.18, 0.16, 0.15], label: L('Kül', 'Ash', '灰烬') }
} as const satisfies Record<string, { color: [number, number, number]; label: string }>

export type GroundLayer = keyof typeof GROUND_LAYERS
export const GROUND_LAYER_ORDER = Object.keys(GROUND_LAYERS) as GroundLayer[]

/** Biyomun ana zemin katmanı */
export const BIOME_LAYER: Record<BiomeType, GroundLayer> = {
  desert: 'Sand',
  forest: 'Forest',
  jungle: 'Forest',
  snow: 'Snow',
  swamp: 'Mud',
  grassland: 'Grass',
  mountain: 'Rock',
  coast: 'Sand',
  volcanic: 'Ash',
  cave: 'Rock',
  urban: 'Gravel',
  ruins: 'Gravel',
  scifi: 'Gravel'
}

export const rid = (p: string): string => `${p}_${Math.random().toString(36).slice(2, 8)}`

const clampNum = (v: unknown, lo: number, hi: number, d: number): number => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d
}
const str = (v: unknown, max = 400): string => (typeof v === 'string' ? v.slice(0, max) : '')
const pt = (p: unknown): MapPoint | null => {
  const o = p as { x?: unknown; y?: unknown } | null
  if (!o || typeof o !== 'object') return null
  const x = Number(o.x)
  const y = Number(o.y)
  return Number.isFinite(x) && Number.isFinite(y) ? { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) } : null
}
const pts = (v: unknown, max = 4000): MapPoint[] =>
  Array.isArray(v)
    ? v
        .slice(0, max)
        .map(pt)
        .filter((p): p is MapPoint => !!p)
    : []

/** En yakın Unreal çözünürlüğü */
export function snapRes(n: number): number {
  return [...MAP_RESOLUTIONS].sort((a, b) => Math.abs(a - n) - Math.abs(b - n))[0]
}

export function newMap(name: string, o: Partial<Pick<WorldMap, 'sizeM' | 'heightM' | 'res' | 'seaM'>> = {}): WorldMap {
  return {
    id: rid('map'),
    name: name || L('Yeni harita', 'New map', '新地图'),
    sizeM: o.sizeM ?? 2000,
    heightM: o.heightM ?? 300,
    res: snapRes(o.res ?? 1009),
    seaM: o.seaM,
    regionIds: [],
    stages: [{ id: rid('st'), name: L('Başlangıç', 'Beginning', '开始') }],
    zones: [],
    pois: [],
    paths: [],
    rivers: [],
    lakes: [],
    updatedAt: Date.now()
  }
}

/** Diskten / buluttan gelen haritayı güvenli şekle sokar (eksik alanlar doldurulur, sayılar sınırlanır) */
export function normalizeMap(raw: unknown): WorldMap | null {
  const m = raw as Partial<WorldMap> | null
  if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !m.id) return null
  const planet = normalizePlanet(m.planet)
  const stages: MapStage[] = (Array.isArray(m.stages) ? m.stages : [])
    .filter((s) => s && typeof s.id === 'string')
    .slice(0, 64)
    .map((s) => ({ id: s.id, name: str(s.name, 120), ...(s.actId ? { actId: str(s.actId, 80) } : {}), ...(s.note ? { note: str(s.note, 1000) } : {}) }))
  const stageIds = new Set(stages.map((s) => s.id))
  const stageRef = (v: unknown) => (typeof v === 'string' && stageIds.has(v) ? v : '')
  const zones: MapZone[] = (Array.isArray(m.zones) ? m.zones : [])
    .filter((z) => z && typeof z.id === 'string')
    .slice(0, 500)
    .map((z) => ({
      id: z.id,
      name: str(z.name, 120),
      kind: (z.kind in ZONE_KINDS ? z.kind : 'open') as MapZoneKind,
      points: pts(z.points, 400),
      minLevel: Math.round(clampNum(z.minLevel, 0, 999, 0)),
      maxLevel: Math.round(clampNum(z.maxLevel, 0, 999, 0)),
      opensAt: stageRef(z.opensAt),
      hard: !!z.hard,
      note: str(z.note, 2000)
    }))
  const pois: MapPoi[] = (Array.isArray(m.pois) ? m.pois : [])
    .filter((p) => p && typeof p.id === 'string' && pt(p))
    .slice(0, 2000)
    .map((p) => {
      const at = pt(p)!
      const out: MapPoi = { id: p.id, name: str(p.name, 120), kind: (p.kind in POI_KINDS ? p.kind : 'landmark') as MapPoiKind, x: at.x, y: at.y, stage: stageRef(p.stage), note: str(p.note, 2000) }
      if (stageRef(p.unlocks)) out.unlocks = stageRef(p.unlocks)
      if (Number.isFinite(Number(p.order))) out.order = Math.round(clampNum(p.order, 0, 9999, 0))
      if (Number(p.level) > 0) out.level = Math.round(clampNum(p.level, 0, 999, 0))
      if (p.quest) out.quest = str(p.quest, 80)
      if (p.chapter) out.chapter = str(p.chapter, 80)
      if (p.npc) out.npc = str(p.npc, 120)
      return out
    })
  return {
    id: m.id,
    name: str(m.name, 120) || L('Harita', 'Map', '地图'),
    sizeM: clampNum(m.sizeM, 50, 64000, 2000),
    heightM: clampNum(m.heightM, 1, 9000, 300),
    res: snapRes(clampNum(m.res, 505, 4033, 1009)),
    ...(Number.isFinite(Number(m.seaM)) && m.seaM !== undefined && m.seaM !== null ? { seaM: clampNum(m.seaM, 0, 9000, 0) } : {}),
    regionIds: (Array.isArray(m.regionIds) ? m.regionIds : []).filter((x): x is string => typeof x === 'string').slice(0, 250),
    stages: stages.length ? stages : [{ id: rid('st'), name: L('Başlangıç', 'Beginning', '开始') }],
    zones,
    pois,
    paths: (Array.isArray(m.paths) ? m.paths : [])
      .filter((p) => p && typeof p.id === 'string')
      .slice(0, 500)
      .map((p) => ({ id: p.id, name: str(p.name, 120), kind: p.kind === 'trail' ? 'trail' : 'road', points: pts(p.points), width: clampNum(p.width, 0.5, 60, 4) })),
    rivers: (Array.isArray(m.rivers) ? m.rivers : [])
      .filter((r) => r && typeof r.id === 'string')
      .slice(0, 200)
      .map((r) => ({
        id: r.id,
        name: str(r.name, 120),
        points: pts(r.points),
        width: clampNum(r.width, 1, 500, 12),
        depth: clampNum(r.depth, 0.2, 60, 2),
        ...(Number(r.meander) > 0 ? { meander: clampNum(r.meander, 0, 1, 0) } : {})
      })),
    lakes: (Array.isArray(m.lakes) ? m.lakes : [])
      .filter((l) => l && typeof l.id === 'string' && pt(l))
      .slice(0, 200)
      .map((l) => ({ id: l.id, name: str(l.name, 120), x: pt(l)!.x, y: pt(l)!.y, level: clampNum(l.level, 0, 9000, 0) })),
    ...(m.source ? { source: str(m.source, 400) } : {}),
    ...(m.ue && typeof m.ue === 'object'
      ? { ue: { at: Number(m.ue.at) || 0, folder: str(m.ue.folder, 300), ...(m.ue.landscape ? { landscape: str(m.ue.landscape, 300) } : {}), ...(m.ue.level ? { level: str(m.ue.level, 300) } : {}) } }
      : {}),
    ...(planet ? { planet } : {}),
    ...(m.updatedAt ? { updatedAt: Number(m.updatedAt) || undefined } : {})
  }
}

// ---------------------------------------------------------------------------
// Geometri (0-1 koordinatları)

export function pointInPolygon(p: MapPoint, poly: MapPoint[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y || 1e-12) + a.x) inside = !inside
  }
  return inside
}

export function polygonArea(poly: MapPoint[]): number {
  let s = 0
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) s += (poly[j].x + poly[i].x) * (poly[j].y - poly[i].y)
  return Math.abs(s) / 2
}

export function polygonCentroid(poly: MapPoint[]): MapPoint {
  if (!poly.length) return { x: 0.5, y: 0.5 }
  let a = 0
  let cx = 0
  let cy = 0
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const f = poly[j].x * poly[i].y - poly[i].x * poly[j].y
    a += f
    cx += (poly[j].x + poly[i].x) * f
    cy += (poly[j].y + poly[i].y) * f
  }
  if (Math.abs(a) < 1e-12) return { x: poly.reduce((s, p) => s + p.x, 0) / poly.length, y: poly.reduce((s, p) => s + p.y, 0) / poly.length }
  return { x: cx / (3 * a), y: cy / (3 * a) }
}

export function distToSegment(p: MapPoint, a: MapPoint, b: MapPoint): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const l2 = dx * dx + dy * dy
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

export function distToPolyline(p: MapPoint, line: MapPoint[]): number {
  if (!line.length) return Infinity
  if (line.length === 1) return Math.hypot(p.x - line[0].x, p.y - line[0].y)
  let d = Infinity
  for (let i = 1; i < line.length; i++) d = Math.min(d, distToSegment(p, line[i - 1], line[i]))
  return d
}

/** Çizginin uzunluğu (m) */
export function polylineLengthM(line: MapPoint[], sizeM: number): number {
  let s = 0
  for (let i = 1; i < line.length; i++) s += Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y)
  return s * sizeM
}

/** Çokgen kenarı kendini kesiyor mu (alan çizimini uyarmak için) */
export function selfIntersects(poly: MapPoint[]): boolean {
  const n = poly.length
  if (n < 4) return false
  const cross = (o: MapPoint, a: MapPoint, b: MapPoint) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const hit = (p1: MapPoint, p2: MapPoint, p3: MapPoint, p4: MapPoint) => {
    const d1 = cross(p3, p4, p1)
    const d2 = cross(p3, p4, p2)
    const d3 = cross(p1, p2, p3)
    const d4 = cross(p1, p2, p4)
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
  }
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      if (hit(poly[i], poly[(i + 1) % n], poly[j], poly[(j + 1) % n])) return true
    }
  return false
}

// ---------------------------------------------------------------------------
// Yumuşak çizgiler ve doğal nehirler

/**
 * Merkezcil Catmull-Rom eğrisi: tıklanan her noktadan geçer, köşe yapmaz, kendi üstüne kıvrılmaz. Örnekler ~step
 * aralıkla (0-1 birimi). İki noktalı çizgi düz kalır.
 */
export function smoothLine(points: MapPoint[], step = 0.002): MapPoint[] {
  const n = points.length
  if (n < 3) return points.slice()
  const P = (i: number): MapPoint => {
    if (i < 0) return { x: 2 * points[0].x - points[1].x, y: 2 * points[0].y - points[1].y }
    if (i >= n) return { x: 2 * points[n - 1].x - points[n - 2].x, y: 2 * points[n - 1].y - points[n - 2].y }
    return points[i]
  }
  const knot = (a: MapPoint, b: MapPoint) => Math.max(1e-9, Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y)))
  const lerp = (a: MapPoint, b: MapPoint, ta: number, tb: number, t: number): MapPoint => {
    const d = tb - ta || 1e-12
    return { x: ((tb - t) / d) * a.x + ((t - ta) / d) * b.x, y: ((tb - t) / d) * a.y + ((t - ta) / d) * b.y }
  }
  const out: MapPoint[] = [points[0]]
  for (let i = 0; i < n - 1; i++) {
    const p0 = P(i - 1)
    const p1 = P(i)
    const p2 = P(i + 1)
    const p3 = P(i + 2)
    const t0 = 0
    const t1 = t0 + knot(p0, p1)
    const t2 = t1 + knot(p1, p2)
    const t3 = t2 + knot(p2, p3)
    const k = Math.max(1, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / step))
    for (let j = 1; j <= k; j++) {
      const t = t1 + ((t2 - t1) * j) / k
      const a1 = lerp(p0, p1, t0, t1, t)
      const a2 = lerp(p1, p2, t1, t2, t)
      const a3 = lerp(p2, p3, t2, t3, t)
      const b1 = lerp(a1, a2, t0, t2, t)
      const b2 = lerp(a2, a3, t1, t3, t)
      const c = lerp(b1, b2, t1, t2, t)
      out.push({ x: Math.min(1, Math.max(0, c.x)), y: Math.min(1, Math.max(0, c.y)) })
    }
  }
  return out
}

/** Dizgiden kararlı tohum */
export function hashSeed(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** 1B gradyan gürültü (yaklaşık -1..1) */
function noise1(seed: number): (x: number) => number {
  const g = (i: number) => {
    let h = Math.imul(i ^ seed, 0x27d4eb2d) ^ 0x165667b1
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
    return (((h ^ (h >>> 16)) >>> 0) / 4294967296) * 2 - 1
  }
  return (x: number) => {
    const i = Math.floor(x)
    const f = x - i
    const u = f * f * (3 - 2 * f)
    const a = g(i) * f
    const b = g(i + 1) * (f - 1)
    return (a + (b - a) * u) * 2
  }
}

const smooth01 = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0 || 1e-9)))
  return t * t * (3 - 2 * t)
}

export interface RiverLine {
  /** Kaynaktan ağza sık örnekler (0-1) */
  pts: MapPoint[]
  /** Her örnekte genişlik (m): kaynakta dar, ağza doğru açılır */
  widthM: number[]
}

/**
 * Nehrin gerçek çizgisi: tıklanan noktalardan geçen yumuşak eğri, üstüne doğal kıvrım (dalga boyu genişliğin ~11 ve
 * ~38 katı; kaynak ve ağız yerinde kalır) ve kaynaktan ağza açılan genişlik. Kazıma, ekran ve Unreal aynı çizgiyi kullanır.
 */
export function riverLine(r: { id?: string; points: MapPoint[]; width: number; meander?: number }, sizeM: number): RiverLine {
  if (r.points.length < 2) return { pts: r.points.slice(), widthM: r.points.map(() => r.width) }
  const stepM = Math.min(8, Math.max(1.5, r.width / 3))
  let base = smoothLine(r.points, stepM / sizeM)
  if (base.length === 2) {
    // düz iki nokta: kıvrım uygulanabilsin diye böl
    const [a, b] = base
    const k = Math.max(1, Math.ceil((Math.hypot(b.x - a.x, b.y - a.y) * sizeM) / stepM))
    base = Array.from({ length: k + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / k, y: a.y + ((b.y - a.y) * i) / k }))
  }
  const n = base.length
  const s = new Float64Array(n)
  for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(base[i].x - base[i - 1].x, base[i].y - base[i - 1].y) * sizeM
  const L = s[n - 1] || 1
  const mea = Math.min(1, Math.max(0, r.meander ?? 0))
  const w = Math.max(4, r.width)
  const pts: MapPoint[] = []
  const widthM: number[] = []
  const nA = noise1(hashSeed(r.id ?? 'river'))
  const nB = noise1(hashSeed(r.id ?? 'river') ^ 0x9e3779b9)
  const edge = Math.min(L * 0.15, 30 * w)
  for (let i = 0; i < n; i++) {
    const a = base[Math.max(0, i - 1)]
    const b = base[Math.min(n - 1, i + 1)]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const l = Math.hypot(dx, dy) || 1
    let off = 0
    if (mea > 0) {
      const env = smooth01(0, edge, s[i]) * smooth01(0, edge, L - s[i])
      off = (mea * w * (2.2 * nA(s[i] / (11 * w)) + 4.5 * nB(s[i] / (38 * w) + 50)) * env) / sizeM
    }
    pts.push({ x: Math.min(1, Math.max(0, base[i].x - (dy / l) * off)), y: Math.min(1, Math.max(0, base[i].y + (dx / l) * off)) })
    widthM.push(Math.max(Math.min(r.width, 2.5), r.width * (0.4 + 0.6 * smooth01(0, 0.7, s[i] / L))))
  }
  return { pts, widthM }
}

/** Şeridin dış çizgisi (sol kenar ileri, sağ kenar geri); genişlikler m, k = genişlik çarpanı */
export function ribbonOutline(line: RiverLine, sizeM: number, k = 1): MapPoint[] {
  const n = line.pts.length
  if (n < 2) return []
  const left: MapPoint[] = []
  const right: MapPoint[] = []
  for (let i = 0; i < n; i++) {
    const a = line.pts[Math.max(0, i - 1)]
    const b = line.pts[Math.min(n - 1, i + 1)]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const l = Math.hypot(dx, dy) || 1
    const h = (line.widthM[i] * k) / 2 / sizeM
    const p = line.pts[i]
    left.push({ x: p.x - (dy / l) * h, y: p.y + (dx / l) * h })
    right.push({ x: p.x + (dy / l) * h, y: p.y - (dx / l) * h })
  }
  return [...left, ...right.reverse()]
}

// ---------------------------------------------------------------------------
// Unreal Landscape ölçüleri

export interface UeLandscapeScale {
  resolution: number
  /** cm / kare */
  scaleXyCm: number
  /** Landscape Z ölçeği (100 = ±256 m) */
  scaleZ: number
  /** Landscape aktörünün Z konumu (cm) */
  locationZCm: number
  /** Unreal'da Z = 0'ın haritadaki yüksekliği (m, en alçak noktaya göre): deniz varsa deniz seviyesi */
  zeroM: number
}

/**
 * Yükseklik 0-1 → 16 bit (0-65535). Unreal: Z(cm) = konumZ + (değer - 32768) / 128 × ölçekZ.
 * Ölçek, 0-65535 aralığı tam heightM metreye denk gelecek, Z = 0 deniz seviyesine (yoksa en alçak noktaya) oturacak şekilde seçilir.
 */
export function ueLandscapeScale(m: Pick<WorldMap, 'sizeM' | 'heightM' | 'res' | 'seaM'>): UeLandscapeScale {
  const zeroM = m.seaM ?? 0
  const scaleZ = (m.heightM * 100 * 128) / 65535
  return {
    resolution: m.res,
    scaleXyCm: (m.sizeM * 100) / (m.res - 1),
    scaleZ,
    locationZCm: -zeroM * 100 + (32768 / 128) * scaleZ,
    zeroM
  }
}

/** Haritadaki nokta (0-1) ve normalize yükseklik → Unreal dünya konumu (cm); harita merkezi dünya merkezinde */
export function toUe(m: Pick<WorldMap, 'sizeM' | 'heightM' | 'seaM'>, x: number, y: number, h01: number): [number, number, number] {
  const zeroM = m.seaM ?? 0
  return [(x - 0.5) * m.sizeM * 100, (y - 0.5) * m.sizeM * 100, (h01 * m.heightM - zeroM) * 100]
}

// ---------------------------------------------------------------------------
// Hikâye aşamaları ve kilitler

/** Aşamanın sırası; '' (baştan) ve bilinmeyen → 0 */
export function stageIndex(m: Pick<WorldMap, 'stages'>, id: string | undefined): number {
  if (!id) return 0
  const i = m.stages.findIndex((s) => s.id === id)
  return i < 0 ? 0 : i
}

/** Alan bu aşamada açık mı */
export function zoneOpen(m: Pick<WorldMap, 'stages'>, z: MapZone, stage: number): boolean {
  if (z.kind === 'blocked') return false
  return !z.opensAt || stageIndex(m, z.opensAt) <= stage
}

export interface Access {
  /** Oyuncu buraya girebilir mi (hikâye ve geçilmez alanlar; seviye yalnız uyarı) */
  open: boolean
  /** Seviyesi yetiyor mu */
  levelOk: boolean
  /** Kilitleyen alan */
  zone?: MapZone
  reason?: 'story' | 'blocked' | 'level'
}

/** Noktanın erişimi: üst üste binen alanlarda en kısıtlayıcı olan kazanır */
export function accessAt(m: Pick<WorldMap, 'stages' | 'zones'>, p: MapPoint, stage: number, level: number): Access {
  let out: Access = { open: true, levelOk: true }
  for (const z of m.zones) {
    if (z.points.length < 3 || !pointInPolygon(p, z.points)) continue
    if (z.kind === 'blocked') return { open: false, levelOk: true, zone: z, reason: 'blocked' }
    if (!zoneOpen(m, z, stage)) {
      if (z.hard) return { open: false, levelOk: true, zone: z, reason: 'story' }
      out = { open: true, levelOk: out.levelOk, zone: z, reason: 'story' }
    }
    if (z.minLevel > 0 && level > 0 && level < z.minLevel && out.levelOk) out = { ...out, levelOk: false, zone: out.zone ?? z, reason: out.reason ?? 'level' }
  }
  return out
}

/** Hikâye sırasındaki noktalar: aşamaya, sonra sıraya göre; başlangıç en önde */
export function storyPois(m: Pick<WorldMap, 'stages' | 'pois'>): MapPoi[] {
  const rank = (p: MapPoi) => (p.kind === 'spawn' ? -1 : stageIndex(m, p.stage))
  return m.pois
    .filter((p) => p.kind === 'spawn' || p.kind === 'story' || p.kind === 'breaking' || (p.kind === 'quest' && !!p.stage) || (p.kind === 'boss' && !!p.stage))
    .map((p, i) => ({ p, i }))
    .sort((a, b) => rank(a.p) - rank(b.p) || (a.p.order ?? 9999) - (b.p.order ?? 9999) || (a.p.kind === 'breaking' ? 1 : 0) - (b.p.kind === 'breaking' ? 1 : 0) || a.i - b.i)
    .map((x) => x.p)
}

/** Aşamayı açan kırılma noktaları */
export function breakersOf(m: Pick<WorldMap, 'pois'>, stageId: string): MapPoi[] {
  return m.pois.filter((p) => p.kind === 'breaking' && p.unlocks === stageId)
}

/** Alanın kısa özeti (liste ve ipucu için) */
export function zoneSummary(m: Pick<WorldMap, 'stages'>, z: MapZone): string {
  const parts = [ZONE_KINDS[z.kind].label]
  if (z.minLevel || z.maxLevel) parts.push(L(`Sv ${z.minLevel || '?'}–${z.maxLevel || '?'}`, `Lv ${z.minLevel || '?'}–${z.maxLevel || '?'}`, `等级 ${z.minLevel || '?'}–${z.maxLevel || '?'}`))
  if (z.opensAt)
    parts.push(L(`açılır: ${m.stages[stageIndex(m, z.opensAt)]?.name ?? '?'}`, `opens: ${m.stages[stageIndex(m, z.opensAt)]?.name ?? '?'}`, `解锁：${m.stages[stageIndex(m, z.opensAt)]?.name ?? '?'}`))
  if (z.hard && z.opensAt) parts.push(L('duvarlı', 'walled', '有围墙'))
  return parts.join(' · ')
}

/** Unreal etiketleri ve dosya adları için ASCII ad */
export function asciiName(s: string, fallback = 'Map'): string {
  const map: Record<string, string> = { ç: 'c', Ç: 'C', ğ: 'g', Ğ: 'G', ı: 'i', İ: 'I', ö: 'o', Ö: 'O', ş: 's', Ş: 'S', ü: 'u', Ü: 'U' }
  const out = s
    .replace(/[çÇğĞıİöÖşŞüÜ]/g, (c) => map[c] ?? c)
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join('')
  return out.slice(0, 48) || fallback
}

/** Unreal'a gönderme seçenekleri */
export interface MapUeOptions {
  /** Landscape kur / güncelle (eklenti gerekir) */
  landscape?: boolean
  /** Eklenti yoksa Nanite arazi mesh'i koy */
  meshFallback?: boolean
  water?: boolean
  zones?: boolean
  pois?: boolean
  paths?: boolean
  /** Önceki aktarımın aktörlerini sil (varsayılan) */
  rebuild?: boolean
  /** 'own' (varsayılan): haritanın kendi seviyesi, yoksa oluşturulur; 'open': Unreal'da açık olan seviyenin içine */
  target?: 'own' | 'open'
  /** target 'open': kullanıcının onayladığı seviye; başka bir seviye açıksa gönderilmez */
  openLevel?: string
}
