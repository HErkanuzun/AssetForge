// SPDX-License-Identifier: AGPL-3.0-only
// Harita Masası: oyun haritasını tasarlar. Yükseklik (üret, fırça, içe aktar), su (deniz, göl, nehir), biyom / bölge
// boyası, oynanış alanları (seviye aralığı, hangi hikâye aşamasında açıldığı), önemli noktalar (başlangıç, hikâye anı,
// kırılma noktası…), yollar. Aşama önizlemesi oyuncunun o aşamada nereye gidebildiğini gösterir; denetim ulaşılamayan
// hikâye noktalarını ve seviye sıçramalarını bulur. Unreal'a Landscape + su + alanlar + noktalar olarak kurulur.
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import type { MapLake, MapPath, MapPoi, MapPoiKind, MapPoint, MapRiver, MapZone, MapZoneKind, Region, WorldMap } from '../../../shared/types'
import {
  BIOME_COLOR,
  MAP_RESOLUTIONS,
  POI_KINDS,
  POI_KIND_ORDER,
  ZONE_KINDS,
  ZONE_KIND_ORDER,
  accessAt,
  breakersOf,
  newMap,
  normalizeMap,
  polygonArea,
  polygonCentroid,
  polylineLengthM,
  ribbonOutline,
  rid,
  riverLine,
  smoothLine,
  stageIndex,
  storyPois,
  zoneSummary,
  type MapUeOptions
} from '../../../shared/worldMap'
import {
  RUN_MS,
  STYLE_SEA,
  TERRAIN_STYLES,
  analyzeMap,
  downsample,
  generateHeight,
  heightQuantile,
  navGrid,
  passable,
  reachable,
  renderView,
  resample,
  simplify,
  viewDetail,
  type BrushMode,
  type MapReport,
  type TerrainStyle,
  type ViewMode
} from '../../../shared/mapRaster'
import { autoRivers, traceRiver } from '../../../shared/mapNature'
import { L } from '../../../shared/i18n'
import { useStore } from '../store'
import { CardHead, Empty, PageHead, confirmDialog } from '../components/overlay'
import { AsyncButton, Field, Select, TextArea, TextInput, Toggle } from '../components/ui'
import { Icon } from '../components/icons'
import { MapSession, NAV_GRID, VIEW_GRID } from '../components/map/mapEngine'
import { MapPreview3D } from '../components/map/MapPreview3D'
import { MapImport, type MapImportResult } from '../components/map/MapImport'
import { MapStoryPanel, type PlacePreset } from '../components/map/MapStoryPanel'
import { useStoryPlayback } from '../components/map/useStoryPlayback'
import { PlanetDialog, type NewPlanet } from '../components/map/PlanetDialog'
import { PLANET_TYPES } from '../../../shared/planetModel'
import { applyPlacement, autoPlace, mapDigest, npcName, regionSpots, snapper, storyCoverage, storySource, type StoryPlacement } from '../../../shared/mapStory'
import '../map.css'

type Tool = 'select' | 'raise' | 'lower' | 'smooth' | 'flatten' | 'noise' | 'paint' | 'fill' | 'poi' | 'zone' | 'path' | 'river' | 'lake'
type Sel = { type: 'poi' | 'zone' | 'path' | 'river' | 'lake'; id: string } | null
type Tab = 'map' | 'story' | 'item' | 'check' | 'ue'

const BRUSHES: Tool[] = ['raise', 'lower', 'smooth', 'flatten', 'noise']
const DRAFT: Tool[] = ['zone', 'path', 'river']
const VIEW = 1024
const U = 1000

const TOOLS: { id: Tool; label: string; key: string; glyph: string; group: 'edit' | 'terrain' | 'paint' | 'design' }[] = [
  { id: 'select', label: L('Seç / taşı', 'Select / move', '选择/移动'), key: 'V', glyph: '↖', group: 'edit' },
  { id: 'raise', label: L('Yükselt', 'Raise', '升高'), key: 'B', glyph: '▲', group: 'terrain' },
  { id: 'lower', label: L('Alçalt', 'Lower', '降低'), key: 'N', glyph: '▼', group: 'terrain' },
  { id: 'smooth', label: L('Yumuşat', 'Smooth', '平滑'), key: 'S', glyph: '≈', group: 'terrain' },
  { id: 'flatten', label: L('Düzleştir (ilk tıklanan yüksekliğe)', 'Flatten (to the first clicked height)', '整平（以首次点击处的高度为准）'), key: 'F', glyph: '▬', group: 'terrain' },
  { id: 'noise', label: L('Pürüz ekle', 'Add roughness', '添加粗糙度'), key: 'J', glyph: '∿', group: 'terrain' },
  { id: 'paint', label: L('Bölge boya', 'Paint region', '绘制区域'), key: 'P', glyph: '✎', group: 'paint' },
  { id: 'fill', label: L('Bölge doldur', 'Fill region', '填充区域'), key: 'G', glyph: '◧', group: 'paint' },
  { id: 'poi', label: L('Nokta koy', 'Place point', '放置点'), key: 'O', glyph: '◉', group: 'design' },
  { id: 'zone', label: L('Alan çiz', 'Draw area', '圈定区域'), key: 'Z', glyph: '⬠', group: 'design' },
  { id: 'path', label: L('Yol çiz', 'Draw road', '绘制道路'), key: 'R', glyph: '⟋', group: 'design' },
  { id: 'river', label: L('Nehir çiz', 'Draw river', '绘制河流'), key: 'W', glyph: '〰', group: 'design' },
  { id: 'lake', label: L('Göl (çukuru doldurur)', 'Lake (fills the hollow)', '湖泊（填平洼地）'), key: 'L', glyph: '◍', group: 'design' }
]

const VIEW_MODES: { value: ViewMode; label: string }[] = [
  { value: 'terrain', label: L('Arazi', 'Terrain', '地形') },
  { value: 'regions', label: L('Bölgeler', 'Regions', '区域') },
  { value: 'height', label: L('Yükseklik', 'Height', '高度') },
  { value: 'slope', label: L('Eğim (yürünebilir mi)', 'Slope (walkable?)', '坡度（能否通行）') }
]

/** Harita yokken kancalara verilen boş harita */
const PLACEHOLDER = newMap('')

const fmtM = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(m >= 10000 ? 0 : 1)} km` : `${Math.round(m)} m`)
const rgb = (c: [number, number, number]) => `rgb(${c.join(',')})`
/** 0-1 noktalardan SVG yolu (U birimi) */
const svgPath = (pts: MapPoint[], close = false) => (pts.length ? `M${pts.map((p) => `${(p.x * U).toFixed(1)},${(p.y * U).toFixed(1)}`).join('L')}${close ? 'Z' : ''}` : '')
/** Arazi üretimini geri alırken birlikte dönen su */
type GenUndo = Record<'before' | 'after', Pick<WorldMap, 'rivers' | 'lakes' | 'seaM'>>
/** Çizim aracının kendi başına yeterli nokta sayısı */
const minDraft = (t: Tool) => (t === 'zone' ? 3 : 2)
const tick = () => new Promise((r) => setTimeout(r, 30))

export default function MapPage() {
  const { project, update, toast, saveNow, readOnly } = useStore()
  const maps = useMemo(() => (project?.maps ?? []).map((m) => normalizeMap(m)).filter((m): m is WorldMap => !!m), [project?.maps])
  const [selId, setSelId] = useState(() => localStorage.getItem('forge.map.sel') ?? '')
  const map = maps.find((m) => m.id === selId) ?? maps[0]
  const regionList = project?.world?.regions
  const regions: Region[] = useMemo(() => regionList ?? [], [regionList])

  // tuval oturumu
  const session = useRef<MapSession | null>(null)
  const [loadedId, setLoadedId] = useState('')
  const [hasHeight, setHasHeight] = useState(false)
  const [version, setVersion] = useState(0)
  const bump = useCallback(() => setVersion((v) => v + 1), [])
  const [saving, setSaving] = useState<'idle' | 'dirty' | 'saving'>('idle')

  // araçlar
  const [tool, setTool] = useState<Tool>('select')
  const [radius, setRadius] = useState(0.04)
  const [strength, setStrength] = useState(0.5)
  const [paintValue, setPaintValue] = useState(1)
  const [poiKind, setPoiKind] = useState<MapPoiKind>('story')
  const [zoneKind, setZoneKind] = useState<MapZoneKind>('story')
  const [draft, setDraft] = useState<MapPoint[]>([])
  const [sel, setSel] = useState<Sel>(null)
  const [tab, setTab] = useState<Tab>('map')
  const [mode, setMode] = useState<ViewMode>('terrain')
  const [contour, setContour] = useState(25)
  const [show3d, setShow3d] = useState(false)
  const [show, setShow] = useState({ zones: true, pois: true, paths: true, water: true, story: true, reach: false, labels: true })
  const [stage, setStage] = useState(0)
  const [level, setLevel] = useState(0)
  const [style, setStyle] = useState<TerrainStyle>('hills')
  const [rough, setRough] = useState(0.5)
  const [erosion, setErosion] = useState(0.5)
  const [autoWater, setAutoWater] = useState(true)
  const [variants, setVariants] = useState<{ seed: number; url: string }[]>([])
  const [riverMode, setRiverMode] = useState<'flow' | 'draw'>('flow')
  const [seed, setSeed] = useState(() => 1 + Math.floor(Math.random() * 9999))
  const [importOpen, setImportOpen] = useState(false)
  const [planetOpen, setPlanetOpen] = useState<'' | 'new' | 'again'>('')
  const [report, setReport] = useState<MapReport | null>(null)
  const [hover, setHover] = useState<MapPoint | null>(null)
  const [helper, setHelper] = useState<Awaited<ReturnType<typeof window.forge.map.helper>> | null>(null)
  const [helperErr, setHelperErr] = useState('')
  const [ueLevel, setUeLevel] = useState<Awaited<ReturnType<typeof window.forge.map.level>> | null>(null)
  const [ueOpts, setUeOpts] = useState<Required<MapUeOptions>>({ landscape: true, meshFallback: true, water: true, zones: true, pois: true, paths: true, rebuild: true, target: 'own', openLevel: '' })
  const [ueResult, setUeResult] = useState<Awaited<ReturnType<typeof window.forge.map.ue>> | null>(null)
  const [proposal, setProposal] = useState<{ by: 'ai' | 'auto'; usd?: number; note: string; result: WorldMap; added: number; stages: string[] } | null>(null)
  const [preset, setPreset] = useState<PlacePreset | null>(null)

  // görünüm (yakınlaştır / kaydır)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const viewport = useRef<HTMLDivElement>(null)
  const stageEl = useRef<HTMLDivElement>(null)
  // Sığdırılmış görünüm: harita görüş alanının ortasında; kullanıcı kaydırıp yakınlaştırana dek pencere boyutu değişince de ortalanır
  const fitted = useRef(true)
  const fitView = useCallback(() => {
    const vp = viewport.current
    const st = stageEl.current
    fitted.current = true
    setZoom(1)
    setPan({ x: vp && st ? Math.max(0, (vp.clientWidth - st.offsetWidth) / 2) : 0, y: vp && st ? Math.max(0, (vp.clientHeight - st.offsetHeight) / 2) : 0 })
  }, [])
  const [viewportOn, setViewportOn] = useState(false)
  useEffect(() => {
    const vp = viewport.current
    if (!vp) return
    const ro = new ResizeObserver(() => fitted.current && fitView())
    ro.observe(vp)
    return () => ro.disconnect()
  }, [fitView, viewportOn])
  const canvas = useRef<HTMLCanvasElement>(null)
  const reachCanvas = useRef<HTMLCanvasElement>(null)
  const image3d = useRef<HTMLCanvasElement | null>(null)
  /** 3B dokusu her yenilendiğinde artar: önizleme dokuyu yeniden yükler */
  const [image3dV, setImage3dV] = useState(0)
  const drag = useRef<
    | { kind: 'brush'; last: MapPoint; target: number }
    | { kind: 'pan'; sx: number; sy: number; px: number; py: number }
    | { kind: 'poi' | 'lake'; id: string }
    | { kind: 'vertex'; type: 'zone' | 'path' | 'river'; id: string; idx: number }
    | { kind: 'draw'; last: MapPoint; added: number }
    | null
  >(null)
  /** Taslak noktaların anlık kopyası (serbest çizim bitince durum güncellemesini beklemeden okunur) */
  const draftRef = useRef<MapPoint[]>([])
  draftRef.current = draft
  const stroking = useRef(false)
  const spaceDown = useRef(false)

  useEffect(() => {
    if (map) localStorage.setItem('forge.map.sel', map.id)
  }, [map])

  const setMap = useCallback(
    (fn: (m: WorldMap) => WorldMap) => {
      if (!map) return
      const id = map.id
      update((p) => ({ ...p, maps: (p.maps ?? []).map((m) => (m.id === id ? { ...fn(normalizeMap(m) ?? m), updatedAt: Date.now() } : m)) }))
    },
    [map, update]
  )

  // haritayı yükle
  const mapId = map?.id ?? ''
  const mapRes = map?.res ?? 0
  useEffect(() => {
    if (!mapId || window.forge.isWeb) return
    let gone = false
    setLoadedId('')
    session.current = null
    window.forge.map
      .load(mapId)
      .then((r) => {
        if (gone) return
        const s = r.height && r.res === mapRes ? MapSession.fromSaved(r.res, r.height, r.paint, r.paintSize) : MapSession.fromSaved(mapRes, null, r.paint, r.paintSize)
        if (r.height && r.res !== mapRes) {
          s.replaceHeight(
            resample(
              Float32Array.from(r.height, (v) => v / 65535),
              r.res,
              r.res,
              mapRes
            ),
            mapRes
          )
          s.dirtyHeight = true
        }
        session.current = s
        setHasHeight(!!r.height)
        setLoadedId(mapId)
        setSaving(s.dirtyHeight ? 'dirty' : 'idle')
        setSel(null)
        setDraft([])
        setReport(null)
        bump()
      })
      .catch((e) => toast((e as Error).message, 'error'))
    return () => {
      gone = true
    }
  }, [mapId, mapRes, bump, toast])

  // kaydetme (fırça bittikten 2 sn sonra; harita değişmeden ve Unreal'a göndermeden önce hemen)
  const saveRasters = useCallback(async () => {
    const s = session.current
    if (!s || !loadedId || readOnly || (!s.dirtyHeight && !s.dirtyPaint)) return
    setSaving('saving')
    const h = s.dirtyHeight ? s.height16() : null
    const p = s.dirtyPaint ? s.paint.slice() : null
    s.dirtyHeight = false
    s.dirtyPaint = false
    try {
      await window.forge.map.save(loadedId, s.g.res, h, p, s.paintSize)
      setHasHeight(true)
      setSaving(s.dirtyHeight || s.dirtyPaint ? 'dirty' : 'idle')
    } catch (e) {
      if (h) s.dirtyHeight = true
      if (p) s.dirtyPaint = true
      setSaving('dirty')
      toast((e as Error).message, 'error')
    }
  }, [loadedId, readOnly, toast])
  const saveTimer = useRef(0)
  const scheduleSave = useCallback(() => {
    setSaving('dirty')
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => void saveRasters(), 2000)
  }, [saveRasters])
  useEffect(() => () => window.clearTimeout(saveTimer.current), [])
  useEffect(() => {
    const flush = () => void saveRasters()
    window.addEventListener('beforeunload', flush)
    return () => {
      window.removeEventListener('beforeunload', flush)
      flush()
    }
  }, [saveRasters])

  /** Su / nehir değişti: ekran ızgarası yeniden hesaplanır */
  const waterChanged = useCallback(() => {
    if (session.current) session.current.stale = true
    bump()
  }, [bump])

  const regionOf = useCallback((v: number) => regions.find((r) => r.id === map?.regionIds[v - 1]), [regions, map?.regionIds])

  // çizim: yalnız görüntüyü değiştiren şeylerde (nokta / alan sürüklemek haritayı yeniden boyamaz)
  const mapRef = useRef(map)
  mapRef.current = map
  const viewSig = map ? `${map.id}|${map.sizeM}|${map.heightM}|${map.seaM ?? ''}` : ''
  useEffect(() => {
    if (session.current) session.current.stale = true
    bump()
  }, [viewSig, bump])
  const frame = useRef(0)
  useEffect(() => {
    const s = session.current
    const c = canvas.current
    const map = mapRef.current
    // 3B açıkken 2B tuval sayfada yoktur; doku yine de çizilir
    if (!s || (!c && !show3d) || !map || loadedId !== map.id) return
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      const size = stroking.current ? 512 : VIEW
      const px = s.render(map, size, mode, regionOf, mode === 'terrain' || mode === 'height' ? contour : 0)
      if (c) {
        if (c.width !== size) {
          c.width = size
          c.height = size
        }
        c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(px.buffer as ArrayBuffer, px.byteOffset, px.length), size, size), 0, 0)
      }
      if (show3d) {
        const img = image3d.current ?? (image3d.current = document.createElement('canvas'))
        const t = mode === 'terrain' ? px : s.render(map, size, 'terrain', regionOf, 0)
        img.width = size
        img.height = size
        img.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(t.buffer as ArrayBuffer, t.byteOffset, t.length), size, size), 0, 0)
        setImage3dV((v) => v + 1)
      }
    })
  }, [viewSig, loadedId, version, mode, contour, regionOf, show3d])

  // aşama önizlemesi: ulaşılamayan yerler karartılır, hikâye kilitli yumuşak alanlar sarı, seviyesi yetmeyen yerler turuncu
  useEffect(() => {
    const s = session.current
    const c = reachCanvas.current
    if (!s || !c || !map || !show.reach || loadedId !== map.id) return
    const t = window.setTimeout(() => {
      const { g, water } = s.navInput(map)
      const nav = navGrid(map, g, water)
      const open = passable(map, nav, stage)
      const spawns = map.pois.filter((p) => p.kind === 'spawn')
      const reach = spawns.length ? reachable(nav, open, spawns) : null
      const n = NAV_GRID
      c.width = n
      c.height = n
      const id = new ImageData(n, n)
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const i = y * n + x
          const o = i * 4
          if (reach && !reach[i]) {
            id.data.set([8, 10, 18, 150], o)
            continue
          }
          const a = accessAt(map, { x: x / (n - 1), y: y / (n - 1) }, stage, level)
          if (a.reason === 'story') id.data.set([250, 204, 21, 70], o)
          else if (!a.levelOk) id.data.set([249, 115, 22, 80], o)
        }
      c.getContext('2d')!.putImageData(id, 0, 0)
    }, 120)
    return () => window.clearTimeout(t)
  }, [map, loadedId, version, show.reach, stage, level])

  // denetim (gecikmeli)
  useEffect(() => {
    const s = session.current
    if (!s || !map || loadedId !== map.id || (!show.story && tab !== 'check')) return
    const t = window.setTimeout(() => {
      const { g, water } = s.navInput(map)
      const enemies = project?.gameData?.enemies ?? []
      setReport(
        analyzeMap(map, g, water, {
          paint: s.paint,
          paintSize: s.paintSize,
          regionName: (v) => regions.find((r) => r.id === map.regionIds[v - 1])?.name,
          enemyLevels: (v) => enemies.filter((e) => e.region && e.region === map.regionIds[v - 1]).map((e) => e.level)
        })
      )
    }, 450)
    return () => window.clearTimeout(t)
  }, [map, loadedId, version, show.story, tab, project?.gameData?.enemies, regions])

  // hikâye: perdeler, bölümler, karakterler, görevler ve haritadaki karşılıkları
  const design = project?.design
  const storyRoom = project?.storyRoom
  const gameData = project?.gameData
  const world = project?.world
  const src = useMemo(() => storySource({ design, storyRoom, gameData, world }), [design, storyRoom, gameData, world])
  const coverage = useMemo(() => (map ? storyCoverage(map, src, maps) : null), [map, src, maps])
  // oynatırken kamera işaretçiyi yumuşakça izler
  const follow = useCallback((p: MapPoint) => {
    const vp = viewport.current?.getBoundingClientRect()
    const st = stageEl.current
    if (!vp || !st) return
    const base = st.offsetWidth
    const z = 2.4
    fitted.current = false
    setZoom(z)
    setPan((cur) => {
      const tx = vp.width / 2 - p.x * base * z
      const ty = vp.height / 2 - p.y * base * z
      return { x: cur.x + (tx - cur.x) * 0.12, y: cur.y + (ty - cur.y) * 0.12 }
    })
  }, [])
  const play = useStoryPlayback({
    map: map ?? PLACEHOLDER,
    legs: report?.legs ?? [],
    src,
    onStage: setStage,
    onFollow: follow,
    chapterNo: (id) => src.chapters.findIndex((c) => c.id === id) + 1
  })
  useEffect(() => {
    if (!play.playing) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') play.stop()
      else if (e.code === 'Space') {
        e.preventDefault()
        play.toggle()
      } else if (e.key === 'ArrowRight') play.next()
      else return
      e.stopImmediatePropagation()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [play])

  // ---------------------------------------------------------------------------
  // fare

  const toMap = (e: { clientX: number; clientY: number }): MapPoint => {
    const r = stageEl.current!.getBoundingClientRect()
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }
  }

  const finishDraft = useCallback(
    (given?: MapPoint[]) => {
      if (!map) return
      const pts = given ?? draft
      setDraft([])
      if (tool === 'zone' && pts.length >= 3) {
        const z: MapZone = {
          id: rid('zn'),
          name: L(`${ZONE_KINDS[zoneKind].label} ${map.zones.length + 1}`, `${ZONE_KINDS[zoneKind].label} ${map.zones.length + 1}`),
          kind: zoneKind,
          points: pts,
          minLevel: 0,
          maxLevel: 0,
          opensAt: zoneKind === 'story' ? (map.stages[Math.min(map.stages.length - 1, stage + 1)]?.id ?? '') : '',
          hard: zoneKind === 'story',
          note: ''
        }
        setMap((m) => ({ ...m, zones: [...m.zones, z] }))
        setSel({ type: 'zone', id: z.id })
        setTab('item')
      } else if (tool === 'path' && pts.length >= 2) {
        const p: MapPath = { id: rid('pa'), name: L(`Yol ${map.paths.length + 1}`, `Road ${map.paths.length + 1}`, `道路 ${map.paths.length + 1}`), kind: 'road', points: pts, width: 6 }
        setMap((m) => ({ ...m, paths: [...m.paths, p] }))
        setSel({ type: 'path', id: p.id })
        setTab('item')
      } else if (tool === 'river' && pts.length >= 2) {
        const r: MapRiver = {
          id: rid('rv'),
          name: L(`Nehir ${map.rivers.length + 1}`, `River ${map.rivers.length + 1}`, `河流 ${map.rivers.length + 1}`),
          points: pts,
          width: 14,
          depth: 3,
          meander: 0.4
        }
        setMap((m) => ({ ...m, rivers: [...m.rivers, r] }))
        setSel({ type: 'river', id: r.id })
        setTab('item')
        waterChanged()
      }
    },
    [draft, map, tool, zoneKind, stage, setMap, waterChanged]
  )

  /** Kaynaktan yokuş aşağı nehir: su en dik inişi izler, çukurlar göl olur */
  const flowRiver = (p: MapPoint) => {
    const s = session.current
    if (!s || !map) return
    const v = s.viewGrid(map)
    const r = traceRiver(v.g, p, { heightM: map.heightM, seaM: map.seaM, water: v.water, width: 10, depth: 2 })
    if (!r || !r.rivers.length) {
      toast(
        L(
          'Buradan su hemen denize, göle ya da harita kenarına iniyor. Daha yüksek bir yere, nehrin doğacağı yere tıklayın.',
          'Water from here reaches the sea, a lake or the map edge at once. Click higher up, where the river should rise.',
          '此处的水会立刻流向大海、湖泊或地图边缘。请点击更高的位置，作为河流的源头。'
        ),
        'info'
      )
      return
    }
    const no = map.rivers.length + 1
    const rivers: MapRiver[] = r.rivers.map((x, i) => ({
      id: rid('rv'),
      name: i ? L(`Nehir ${no} (${i + 1})`, `River ${no} (${i + 1})`, `河流 ${no}（${i + 1}）`) : L(`Nehir ${no}`, `River ${no}`, `河流 ${no}`),
      ...x,
      meander: 0.4
    }))
    const lakes: MapLake[] = r.lakes.map((l, i) => ({ id: rid('lk'), name: L(`Göl ${map.lakes.length + i + 1}`, `Lake ${map.lakes.length + i + 1}`, `湖泊 ${map.lakes.length + i + 1}`), ...l }))
    setMap((m) => ({ ...m, rivers: [...m.rivers, ...rivers], lakes: [...m.lakes, ...lakes] }))
    setSel({ type: 'river', id: rivers[0].id })
    setTab('item')
    if (lakes.length) toast(L(`Nehir ${lakes.length} çukuru doldurup göl yaptı`, `The river filled ${lakes.length} hollow(s) into lakes`, `河流填平了 ${lakes.length} 处洼地，形成了湖泊`), 'ok')
    waterChanged()
  }

  const onDown = (e: RPointerEvent<HTMLDivElement>) => {
    const s = session.current
    if (!s || !map) return
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    if (e.button === 1 || e.button === 2 || spaceDown.current) {
      drag.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, px: pan.x, py: pan.y }
      fitted.current = false
      return
    }
    if (e.button !== 0 || readOnly) return
    const p = toMap(e)
    if (BRUSHES.includes(tool)) {
      s.beginStroke('height')
      stroking.current = true
      const target = s.heightAt(map, p.x, p.y)
      s.brush(p.x, p.y, radius, strength, tool as BrushMode, target)
      drag.current = { kind: 'brush', last: p, target }
      bump()
    } else if (tool === 'paint') {
      s.beginStroke('paint')
      stroking.current = true
      s.paintAt(p.x, p.y, radius, paintValue)
      drag.current = { kind: 'brush', last: p, target: 0 }
      bump()
    } else if (tool === 'fill') {
      s.fillAt(p.x, p.y, paintValue)
      bump()
      scheduleSave()
    } else if (tool === 'poi') {
      const kind = preset?.kind ?? poiKind
      const st = preset ? preset.stage : stage
      const poi: MapPoi = {
        id: rid('poi'),
        name: preset?.name ?? '',
        kind,
        x: p.x,
        y: p.y,
        stage: kind === 'spawn' ? '' : (map.stages[Math.min(map.stages.length - 1, st)]?.id ?? ''),
        unlocks: kind === 'breaking' ? map.stages[st + 1]?.id : undefined,
        note: ''
      }
      if (preset?.chapter) poi.chapter = preset.chapter
      if (preset?.npc) poi.npc = preset.npc
      if (preset?.quest) poi.quest = preset.quest
      setMap((m) => ({ ...m, pois: [...m.pois, poi] }))
      setSel({ type: 'poi', id: poi.id })
      if (preset) {
        setPreset(null)
        setTool('select')
        setTab('story')
      } else setTab('item')
    } else if (tool === 'lake') {
      const lake: MapLake = {
        id: rid('lk'),
        name: L(`Göl ${map.lakes.length + 1}`, `Lake ${map.lakes.length + 1}`, `湖泊 ${map.lakes.length + 1}`),
        x: p.x,
        y: p.y,
        level: Math.round(s.heightAt(map, p.x, p.y) * map.heightM + 4)
      }
      setMap((m) => ({ ...m, lakes: [...m.lakes, lake] }))
      setSel({ type: 'lake', id: lake.id })
      setTab('item')
      s.stale = true
      bump()
    } else if (tool === 'river' && riverMode === 'flow') {
      flowRiver(p)
    } else if (DRAFT.includes(tool)) {
      if (e.detail >= 2) finishDraft()
      else {
        draftRef.current = [...draftRef.current, p]
        setDraft(draftRef.current)
        drag.current = { kind: 'draw', last: p, added: 0 }
      }
    } else if (tool === 'select') {
      setSel(null)
    }
  }

  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    const s = session.current
    if (!s || !map) return
    const p = toMap(e)
    setHover(p)
    const d = drag.current
    if (!d) return
    if (d.kind === 'pan') {
      setPan({ x: d.px + e.clientX - d.sx, y: d.py + e.clientY - d.sy })
      return
    }
    if (d.kind === 'draw') {
      // basılı tutup sürükleyince serbest çizim: ekranda ~7 piksel aralıkla nokta
      const px = (stageEl.current?.getBoundingClientRect().width ?? 800) || 800
      if (Math.hypot(p.x - d.last.x, p.y - d.last.y) * px < 7) return
      draftRef.current = [...draftRef.current, p]
      setDraft(draftRef.current)
      d.last = p
      d.added++
      return
    }
    if (d.kind === 'brush') {
      const step = Math.max(radius * 0.25, 0.001)
      const dist = Math.hypot(p.x - d.last.x, p.y - d.last.y)
      if (dist < step) return
      const n = Math.ceil(dist / step)
      for (let i = 1; i <= n; i++) {
        const q = { x: d.last.x + ((p.x - d.last.x) * i) / n, y: d.last.y + ((p.y - d.last.y) * i) / n }
        if (tool === 'paint') s.paintAt(q.x, q.y, radius, paintValue)
        else s.brush(q.x, q.y, radius, strength, tool as BrushMode, d.target)
      }
      d.last = p
      bump()
      return
    }
    if (d.kind === 'poi') setMap((m) => ({ ...m, pois: m.pois.map((x) => (x.id === d.id ? { ...x, x: p.x, y: p.y } : x)) }))
    else if (d.kind === 'lake') setMap((m) => ({ ...m, lakes: m.lakes.map((x) => (x.id === d.id ? { ...x, x: p.x, y: p.y } : x)) }))
    else if (d.kind === 'vertex') {
      const mv = (pts: MapPoint[]) => pts.map((q, i) => (i === d.idx ? p : q))
      if (d.type === 'zone') setMap((m) => ({ ...m, zones: m.zones.map((z) => (z.id === d.id ? { ...z, points: mv(z.points) } : z)) }))
      else if (d.type === 'path') setMap((m) => ({ ...m, paths: m.paths.map((z) => (z.id === d.id ? { ...z, points: mv(z.points) } : z)) }))
      else setMap((m) => ({ ...m, rivers: m.rivers.map((z) => (z.id === d.id ? { ...z, points: mv(z.points) } : z)) }))
    }
  }

  const onUp = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (d.kind === 'draw') {
      // serbest çizim bitti: titremeyi alıp sadeleştir, aracı kapat
      if (d.added >= 3) {
        const px = (stageEl.current?.getBoundingClientRect().width ?? 800) || 800
        const pts = simplify(draftRef.current, 2.5 / px)
        if (pts.length >= minDraft(tool)) finishDraft(pts)
      }
      return
    }
    if (d.kind === 'brush') {
      session.current?.endStroke()
      stroking.current = false
      bump()
      scheduleSave()
    } else if (d.kind === 'lake' || (d.kind === 'vertex' && d.type === 'river')) {
      if (session.current) session.current.stale = true
      bump()
    }
  }

  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const vp = viewport.current!.getBoundingClientRect()
    const cx = e.clientX - vp.left
    const cy = e.clientY - vp.top
    const nz = Math.min(16, Math.max(0.5, zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)))
    fitted.current = false
    setPan({ x: cx - ((cx - pan.x) * nz) / zoom, y: cy - ((cy - pan.y) * nz) / zoom })
    setZoom(nz)
  }

  const startDrag = (e: RPointerEvent, d: typeof drag.current, s: Sel) => {
    if (tool !== 'select' || e.button !== 0) return
    e.stopPropagation()
    stageEl.current?.parentElement?.setPointerCapture(e.pointerId)
    setSel(s)
    setTab('item')
    if (!readOnly) drag.current = d
  }

  // klavye
  const deleteSel = useCallback(() => {
    if (!sel || !map) return
    if (sel.type === 'poi') setMap((m) => ({ ...m, pois: m.pois.filter((x) => x.id !== sel.id) }))
    if (sel.type === 'zone') setMap((m) => ({ ...m, zones: m.zones.filter((x) => x.id !== sel.id) }))
    if (sel.type === 'path') setMap((m) => ({ ...m, paths: m.paths.filter((x) => x.id !== sel.id) }))
    if (sel.type === 'river' || sel.type === 'lake') {
      setMap((m) => ({ ...m, rivers: m.rivers.filter((x) => x.id !== sel.id), lakes: m.lakes.filter((x) => x.id !== sel.id) }))
      if (session.current) session.current.stale = true
      bump()
    }
    setSel(null)
  }, [sel, map, setMap, bump])

  const undo = useCallback(
    (redo = false) => {
      const s = session.current
      if (!s) return
      const r = redo ? s.redoStep() : s.undoStep()
      if (r) {
        // arazi üretimi nehirleri, gölleri ve denizi de değiştirdiyse onlar da geri gelir
        const m = r.meta as GenUndo | undefined
        if (m) setMap((x) => ({ ...x, ...(redo ? m.after : m.before) }))
        s.stale = true
        bump()
        scheduleSave()
      }
    },
    [bump, scheduleSave, setMap]
  )

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      if (e.code === 'Space') spaceDown.current = true
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        undo(e.shiftKey)
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        undo(true)
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Enter' && draft.length) finishDraft()
      else if (e.key === 'Escape') {
        setDraft([])
        setSel(null)
      } else if (e.key === 'Backspace' && draft.length) setDraft((d) => d.slice(0, -1))
      else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) deleteSel()
      else {
        const t2 = TOOLS.find((x) => x.key.toLowerCase() === e.key.toLowerCase())
        if (t2) {
          setTool(t2.id)
          setDraft([])
        }
      }
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceDown.current = false
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [draft, sel, finishDraft, deleteSel, undo])

  // ---------------------------------------------------------------------------
  // harita işlemleri

  const createMap = (o: Partial<Pick<WorldMap, 'sizeM' | 'heightM' | 'res'>> = {}) => {
    const m = newMap(L(`Harita ${maps.length + 1}`, `Map ${maps.length + 1}`, `地图 ${maps.length + 1}`), o)
    if (!m.stages.length) m.stages.push({ id: rid('st'), name: L('Başlangıç', 'Beginning', '开端') })
    m.stages.push({ id: rid('st'), name: L('Kırılma sonrası', 'After the break', '转折之后') })
    m.regionIds = regions.slice(0, 1).map((r) => r.id)
    update((p) => ({ ...p, maps: [...(p.maps ?? []), m] }))
    setSelId(m.id)
    setTab('map')
  }

  /** Üretilen gezegen: dosyaları yazılır, bölgeleri Evren'e, kendisi haritalara eklenir */
  const addPlanet = async (p: NewPlanet) => {
    await saveRasters()
    await window.forge.map.save(p.map.id, p.map.res, p.height, p.paint, p.paintSize)
    update((x) => ({
      ...x,
      world: { ...(x.world ?? { factions: [], regions: [] }), regions: [...(x.world?.regions ?? []), ...p.regions] },
      maps: [...(x.maps ?? []), p.map]
    }))
    setSelId(p.map.id)
    setTab('map')
    setMode('terrain')
    fitView()
    toast(
      L(
        `${p.map.name} kuruldu: ${p.regions.length} bölge, ${p.map.pois.length} nokta`,
        `${p.map.name} is ready: ${p.regions.length} regions, ${p.map.pois.length} points`,
        `${p.map.name} 已就绪：${p.regions.length} 个区域，${p.map.pois.length} 个点`
      ),
      'ok'
    )
  }
  const planetDialog = <PlanetDialog open={!!planetOpen} onClose={() => setPlanetOpen('')} from={planetOpen === 'again' ? map?.planet : undefined} onCreate={addPlanet} />

  const deleteMap = async () => {
    if (!map) return
    const ok = await confirmDialog({
      title: L(`“${map.name}” silinsin mi?`, `Delete “${map.name}”?`, `要删除“${map.name}”吗？`),
      message: L(
        'Harita listeden kalkar; yükseklik ve boya dosyaları proje klasöründe maps/.trash altına taşınır.',
        'The map leaves the list; its height and paint files move to maps/.trash in the project folder.',
        '地图会从列表中移除，其高度和绘制文件会移至项目文件夹下的 maps/.trash。'
      ),
      ok: L('Sil', 'Delete', '删除'),
      danger: true
    })
    if (!ok) return
    await window.forge.map.trash(map.id).catch(() => undefined)
    update((p) => ({ ...p, maps: (p.maps ?? []).filter((m) => m.id !== map.id) }))
    setSelId('')
  }

  /** Arazi üretir; istenirse nehirleri ve gölleri de araziden çıkarır (suyun toplandığı yerler) */
  const generate = async (useSeed = seed) => {
    const s = session.current
    if (!s || !map) return
    await tick()
    const h = generateHeight(map.res, useSeed, style, rough, erosion)
    const share = STYLE_SEA[style]
    const seaM = share !== undefined ? Math.round(heightQuantile(h, share) * map.heightM) : map.seaM
    let water: Pick<WorldMap, 'rivers' | 'lakes'> | null = null
    if (autoWater) {
      const grid = map.res > VIEW_GRID ? downsample({ res: map.res, h }, VIEW_GRID) : { res: map.res, h }
      const basin = style === 'basin'
      const ar = autoRivers(grid, { sizeM: map.sizeM, heightM: map.heightM, seaM, lakeShare: basin ? 0.15 : undefined, maxLakeM: basin ? map.heightM * 0.2 : undefined })
      water = {
        rivers: ar.rivers.map((r, i) => ({ id: rid('rv'), name: L(`Nehir ${i + 1}`, `River ${i + 1}`, `河流 ${i + 1}`), ...r, meander: 0.45 })),
        lakes: ar.lakes.map((l, i) => ({ id: rid('lk'), name: L(`Göl ${i + 1}`, `Lake ${i + 1}`, `湖泊 ${i + 1}`), ...l }))
      }
    }
    const undoMeta: GenUndo = {
      before: { rivers: map.rivers, lakes: map.lakes, seaM: map.seaM },
      after: { rivers: water?.rivers ?? map.rivers, lakes: water?.lakes ?? map.lakes, seaM }
    }
    s.replaceHeight(h, map.res, undoMeta)
    setMap((m) => ({ ...m, ...undoMeta.after }))
    setVariants([])
    s.stale = true
    bump()
    scheduleSave()
  }

  /** Aynı biçimden dört küçük öneri: birini seçince o tohumla tam harita üretilir */
  const makeVariants = async () => {
    if (!map) return
    await tick()
    const list: { seed: number; url: string }[] = []
    const c = document.createElement('canvas')
    c.width = 128
    c.height = 128
    const ctx = c.getContext('2d')!
    for (let k = 0; k < 4; k++) {
      const sd = 1 + Math.floor(Math.random() * 99999)
      const h = generateHeight(129, sd, style, rough, erosion)
      const share = STYLE_SEA[style]
      const vm = { sizeM: map.sizeM, heightM: map.heightM, seaM: share !== undefined ? heightQuantile(h, share) * map.heightM : map.seaM }
      const g = { res: 129, h }
      const px = renderView({ map: vm, g, detail: viewDetail(vm, g), size: 128, mode: 'terrain' })
      ctx.putImageData(new ImageData(new Uint8ClampedArray(px.buffer as ArrayBuffer, px.byteOffset, px.length), 128, 128), 0, 0)
      list.push({ seed: sd, url: c.toDataURL('image/png') })
    }
    setVariants(list)
  }

  const changeRes = (res: number) => {
    const s = session.current
    if (!s || !map || res === map.res) return
    s.replaceHeight(resample(s.g.h, s.g.res, s.g.res, res), res)
    setMap((m) => ({ ...m, res }))
    bump()
    scheduleSave()
  }

  const applyImport = (r: MapImportResult) => {
    const s = session.current
    if (!s || !map) return
    if (r.res !== map.res) setMap((m) => ({ ...m, res: r.res }))
    s.replaceHeight(r.height, r.res)
    if (r.paint) s.replacePaint(r.paint)
    setMap((m) => ({ ...m, res: r.res, source: r.source, ...(r.regionIds ? { regionIds: r.regionIds } : {}), ...(r.seaM !== undefined ? { seaM: Math.round(r.seaM) } : {}) }))
    bump()
    void (async () => {
      // res değişince load etkisi yeniden yüklemesin diye önce kaydet
      s.dirtyHeight = true
      await saveRasters()
    })()
    toast(L('Harita içe aktarıldı', 'Map imported', '地图已导入'), 'ok')
  }

  const sendToUe = async () => {
    if (!map) return
    const opts = { ...ueOpts, openLevel: '' }
    if (opts.target === 'open') {
      // Unreal'da bu arada başka bir seviye açılmış olabilir: adı gönderirken sorulur
      const now = await window.forge.map.level(map.id)
      setUeLevel(now)
      if (
        !(await confirmDialog({
          title: L(`"${map.name}" ${now.name} seviyesinin içine kurulsun mu?`, `Build "${map.name}" inside the level ${now.name}?`, `要在关卡 ${now.name} 中构建“${map.name}”吗？`),
          message: L(
            `Harita, Unreal'da şu an açık olan bu seviyeye (${now.actors} aktör) eklenir; Ctrl+Z ile geri alınamaz, "Seviyeden kaldır" ile kaldırılır. Başka bir seviye istiyorsanız önce onu editörde açın.`,
            `The map is added to this level, which is open in Unreal now (${now.actors} actors). Ctrl+Z does not undo it; "Remove from the level" does. If you want another level, open it in the editor first.`,
            `地图会添加到 Unreal 中当前打开的这个关卡（${now.actors} 个 Actor）。Ctrl+Z 无法撤销此操作，需使用“从关卡中移除”。如需其他关卡，请先在编辑器中打开。`
          ),
          ok: L('Bu seviyeye kur', 'Build in this level', '在此关卡中构建')
        }))
      )
        return
      opts.openLevel = now.level
    }
    await saveRasters()
    await saveNow()
    const r = await window.forge.map.ue(map.id, opts)
    setUeResult(r)
    setMap((m) => ({ ...m, ue: { at: Date.now(), folder: r.folder, landscape: r.landscape || m.ue?.landscape, level: r.level } }))
    void refreshLevel()
    toast(
      r.errors.length
        ? L(`Unreal'a gönderildi, ${r.errors.length} sorun var`, `Sent to Unreal with ${r.errors.length} problems`, `已发送到 Unreal，有 ${r.errors.length} 个问题`)
        : L("Harita Unreal'a kuruldu", 'Map built in Unreal', '地图已在 Unreal 中构建'),
      r.errors.length ? 'info' : 'ok'
    )
  }

  const exportFiles = async () => {
    if (!map) return
    await saveRasters()
    await saveNow()
    const r = await window.forge.map.exportFiles(map.id, ueOpts)
    toast(L(`${r.files.length} dosya yazıldı: ${r.folder}`, `${r.files.length} files written: ${r.folder}`, `已写入 ${r.files.length} 个文件：${r.folder}`), 'ok')
  }

  const refreshHelper = async () => {
    setHelperErr('')
    try {
      setHelper(await window.forge.map.helper())
      await refreshLevel()
    } catch (e) {
      setHelper(null)
      setUeLevel(null)
      setHelperErr((e as Error).message)
    }
  }
  const refreshLevel = async () => {
    if (map) setUeLevel(await window.forge.map.level(map.id).catch(() => null))
  }
  useEffect(() => {
    if (tab !== 'ue') return
    void refreshHelper()
    // Unreal'da seviye değiştirip dönünce doğru ad görünsün
    const onFocus = () => void refreshLevel()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, map?.id])

  // ---------------------------------------------------------------------------

  if (!project) return null
  if (window.forge.isWeb)
    return (
      <div className="page">
        <Empty
          icon={<Icon name="map" size={22} />}
          title={L('Harita Masası masaüstünde çalışır', 'The Map Table runs on the desktop', '地图功能在桌面应用上运行')}
          text={L(
            'Yükseklik haritaları büyük dosyalardır; haritayı AssetForge masaüstü uygulamasında düzenleyin.',
            'Heightmaps are large files; edit the map in the AssetForge desktop app.',
            '高度图是较大的文件，请在造物工坊桌面应用中编辑地图。'
          )}
        />
      </div>
    )

  if (!map)
    return (
      <div className="page">
        <PageHead
          icon={<Icon name="map" size={22} />}
          title={L('Harita Masası', 'Map Table', '地图')}
          lead={L(
            'Oyun haritasını tasarlayın, hikâyeyle açılan alanları kurun, Unreal’a tek tıkla gönderin',
            'Design the game map, set up story-gated areas, send it to Unreal in one click',
            '设计游戏地图，设置随故事解锁的区域，一键发送到 Unreal'
          )}
        />
        <Empty
          icon={<Icon name="map" size={22} />}
          title={L('Henüz harita yok', 'No map yet', '还没有地图')}
          text={L(
            'Yeni bir harita açın ya da elinizdeki yükseklik haritasını / çizim haritayı içe aktarın. Yükseklik, su, biyom, seviye alanları, hikâye aşamaları ve kırılma noktaları burada tasarlanır.',
            'Start a new map or import a heightmap / drawn map you already have. Heights, water, biomes, level areas, story stages and breaking points are designed here.',
            '新建地图，或导入已有的高度图/绘制地图。高度、水体、生物群系、关卡区域、故事阶段和转折点都在这里设计。'
          )}
        >
          <button className="btn primary" disabled={readOnly} onClick={() => createMap()}>
            <Icon name="plus" size={14} /> {L('Yeni harita (2 km)', 'New map (2 km)', '新建地图（2 km）')}
          </button>
          <button className="btn" disabled={readOnly} onClick={() => createMap({ sizeM: 4000, heightM: 600, res: 2017 })}>
            {L('Büyük harita (4 km)', 'Large map (4 km)', '大型地图（4 km）')}
          </button>
          <button className="btn" disabled={readOnly} onClick={() => setPlanetOpen('new')}>
            <Icon name="globe" size={14} /> {L('Gezegen üret', 'Generate a planet', '生成行星')}
          </button>
        </Empty>
        {planetDialog}
      </div>
    )

  const loaded = loadedId === map.id && !!session.current
  const poi = sel?.type === 'poi' ? map.pois.find((p) => p.id === sel.id) : undefined
  const zone = sel?.type === 'zone' ? map.zones.find((p) => p.id === sel.id) : undefined
  const path = sel?.type === 'path' ? map.paths.find((p) => p.id === sel.id) : undefined
  const river = sel?.type === 'river' ? map.rivers.find((p) => p.id === sel.id) : undefined
  const lake = sel?.type === 'lake' ? map.lakes.find((p) => p.id === sel.id) : undefined
  const stageOpts = map.stages.map((s, i) => ({ value: s.id, label: `${i + 1}. ${s.name}` }))
  const u = 1 / zoom
  const hoverInfo = hover && loaded ? `${fmtM(hover.x * map.sizeM)}, ${fmtM(hover.y * map.sizeM)} · ${Math.round(session.current!.heightAt(map, hover.x, hover.y) * map.heightM)} m` : ''
  const issues = [...(report?.issues ?? []), ...(coverage?.issues ?? [])]
  const errCount = issues.filter((i) => i.level === 'error').length
  const warnCount = issues.filter((i) => i.level === 'warn').length
  const quests = project.gameData?.quests ?? []
  const brushTool = BRUSHES.includes(tool) || tool === 'paint'
  // nehirler şerit olarak (kaynakta dar, ağza doğru geniş, kıvrımlı); yollar yumuşak eğri
  const riverShapes = show.water
    ? map.rivers
        .filter((r) => r.points.length >= 2)
        .map((r) => {
          const line = riverLine(r, map.sizeM)
          const step = Math.max(1, Math.floor(line.pts.length / 400))
          const on = sel?.id === r.id
          // seçili nehirde akış yönü: ekranda ~70 piksel arayla ok
          const arrows: { x: number; y: number; a: number }[] = []
          if (on) {
            const gap = 0.1 / zoom
            let acc = gap / 2
            for (let i = 1; i < line.pts.length; i++) {
              const a = line.pts[i - 1]
              const b = line.pts[i]
              acc -= Math.hypot(b.x - a.x, b.y - a.y)
              if (acc > 0) continue
              acc = gap
              arrows.push({ x: b.x, y: b.y, a: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI })
            }
          }
          return { r, on, arrows, water: svgPath(ribbonOutline(line, map.sizeM), true), center: svgPath(line.pts.filter((_, i) => i % step === 0 || i === line.pts.length - 1)) }
        })
    : []
  const drawingRiver = tool === 'river' && riverMode === 'draw'

  // hikâye yerleşimi: analiz ızgarası, bölge merkezleri, öneri
  const navNow = () => {
    const { g, water } = session.current!.navInput(map)
    return { nav: navGrid(map, g, water), water }
  }
  const spotsNow = () => regionSpots(session.current!.paint, session.current!.paintSize, (v) => regions.find((r) => r.id === map.regionIds[v - 1]))
  const digestNow = () => {
    const { nav, water } = navNow()
    return mapDigest(map, nav, water, spotsNow(), session.current!.paint, session.current!.paintSize)
  }
  const autoPlanNow = () => {
    const { nav, water } = navNow()
    return autoPlace({ map, src, nav, water, spots: spotsNow() })
  }
  const propose = (pl: StoryPlacement, by: 'ai' | 'auto', usd?: number) => {
    const { nav, water } = navNow()
    const r = applyPlacement(map, pl, snapper(nav, water))
    const renamed = r.map.stages.filter((st, i) => map.stages[i]?.name !== st.name).map((st) => st.name)
    if (!r.added && !renamed.length) {
      toast(L('Eklenecek yeni bir şey yok: hikâye zaten haritada.', 'Nothing new to add: the story is already on the map.', '没有可新增的内容：故事已经在地图上了。'), 'info')
      return
    }
    setProposal({ by, usd, note: pl.note, result: r.map, added: r.added, stages: renamed })
    setShow((x) => ({ ...x, pois: true, labels: true }))
    fitView()
  }
  const ghosts = proposal ? proposal.result.pois.filter((p) => !map.pois.some((q) => q.id === p.id)) : []

  const setPoi = (patch: Partial<MapPoi>) => poi && setMap((m) => ({ ...m, pois: m.pois.map((x) => (x.id === poi.id ? { ...x, ...patch } : x)) }))
  const setZone = (patch: Partial<MapZone>) => zone && setMap((m) => ({ ...m, zones: m.zones.map((x) => (x.id === zone.id ? { ...x, ...patch } : x)) }))
  const setPath = (patch: Partial<MapPath>) => path && setMap((m) => ({ ...m, paths: m.paths.map((x) => (x.id === path.id ? { ...x, ...patch } : x)) }))
  const setRiver = (patch: Partial<MapRiver>) => {
    if (!river) return
    setMap((m) => ({ ...m, rivers: m.rivers.map((x) => (x.id === river.id ? { ...x, ...patch } : x)) }))
    waterChanged()
  }
  const setLake = (patch: Partial<MapLake>) => {
    if (!lake) return
    setMap((m) => ({ ...m, lakes: m.lakes.map((x) => (x.id === lake.id ? { ...x, ...patch } : x)) }))
    waterChanged()
  }
  const focus = (p: MapPoint) => {
    const vp = viewport.current?.getBoundingClientRect()
    const st = stageEl.current
    if (!vp || !st) return
    const base = st.offsetWidth
    const z = Math.max(zoom, 2)
    fitted.current = false
    setZoom(z)
    setPan({ x: vp.width / 2 - p.x * base * z, y: vp.height / 2 - p.y * base * z })
  }

  const regionRows = map.regionIds.map((id, i) => ({ value: i + 1, region: regions.find((r) => r.id === id) }))
  const unusedRegions = regions.filter((r) => !map.regionIds.includes(r.id))

  return (
    <div className="page map-page">
      <div className="map-top">
        <Icon name="map" size={20} />
        <Select value={map.id} onChange={(v) => void saveRasters().then(() => setSelId(v))} options={maps.map((m) => ({ value: m.id, label: m.name }))} />
        <button className="btn ghost small" disabled={readOnly} onClick={() => void saveRasters().then(() => createMap())} title={L('Yeni harita', 'New map', '新建地图')}>
          <Icon name="plus" size={14} />
        </button>
        <button className="btn ghost small" disabled={readOnly} onClick={() => setImportOpen(true)}>
          <Icon name="download" size={14} /> {L('İçe aktar', 'Import', '导入')}
        </button>
        <button
          className="btn ghost small"
          disabled={readOnly}
          onClick={() => setPlanetOpen('new')}
          title={L('Biyomları, dağları, mağaraları ve suyuyla yeni bir dünya', 'A new world with its biomes, mountains, caves and water', '包含生物群系、山脉、洞穴和水体的新世界')}
        >
          <Icon name="globe" size={14} /> {L('Gezegen üret', 'Generate a planet', '生成行星')}
        </button>
        <span className="map-top-sep" />
        <button className="btn ghost small" disabled={!session.current?.canUndo()} onClick={() => undo()} title={L('Geri al (Ctrl+Z)', 'Undo (Ctrl+Z)', '撤销（Ctrl+Z）')}>
          <Icon name="undo" size={14} />
        </button>
        <button className="btn ghost small" disabled={!session.current?.canRedo()} onClick={() => undo(true)} title={L('Yinele (Ctrl+Y)', 'Redo (Ctrl+Y)', '重做（Ctrl+Y）')}>
          <Icon name="redo" size={14} />
        </button>
        <span className={`map-save ${saving}`}>
          {saving === 'saving' ? L('Kaydediliyor…', 'Saving…', '正在保存…') : saving === 'dirty' ? L('Kaydedilmedi', 'Unsaved', '未保存') : L('Kaydedildi', 'Saved', '已保存')}
        </span>
        <span className="map-top-grow" />
        <Select value={mode} onChange={(v) => setMode(v as ViewMode)} options={VIEW_MODES} />
        <button className={`btn small ${show3d ? 'primary' : 'ghost'}`} onClick={() => setShow3d((v) => !v)}>
          <Icon name="cube" size={14} /> {L('3B', '3D')}
        </button>
        <button className="btn ghost small" onClick={fitView} title={L('Sığdır', 'Fit', '适应窗口')}>
          <Icon name="shrink" size={14} />
        </button>
      </div>

      <div className="map-body">
        <div className="map-tools">
          {TOOLS.map((t, i) => (
            <span key={t.id} className="map-tool-wrap">
              {i > 0 && TOOLS[i - 1].group !== t.group && <span className="map-tool-sep" />}
              <button className={`map-tool ${tool === t.id ? 'on' : ''}`} title={`${t.label} (${t.key})`} disabled={readOnly && t.id !== 'select'} onClick={() => (setTool(t.id), setDraft([]))}>
                {t.glyph}
              </button>
            </span>
          ))}
        </div>

        <div className="map-center">
          <div className="map-options">
            {brushTool && (
              <>
                <label>
                  {L('Boyut', 'Size', '尺寸')}
                  <input type="range" min={0.004} max={0.2} step={0.002} value={radius} onChange={(e) => setRadius(Number(e.target.value))} />
                  <span>{fmtM(radius * map.sizeM)}</span>
                </label>
                {tool !== 'paint' && (
                  <label>
                    {L('Güç', 'Strength', '强度')}
                    <input type="range" min={0.05} max={1} step={0.05} value={strength} onChange={(e) => setStrength(Number(e.target.value))} />
                  </label>
                )}
              </>
            )}
            {(tool === 'paint' || tool === 'fill') && (
              <div className="map-paint-pick">
                <button className={`map-chip ${paintValue === 0 ? 'on' : ''}`} onClick={() => setPaintValue(0)}>
                  <Icon name="eraser" size={12} /> {L('Sil', 'Erase', '擦除')}
                </button>
                {regionRows.map((r) => (
                  <button key={r.value} className={`map-chip ${paintValue === r.value ? 'on' : ''}`} onClick={() => setPaintValue(r.value)}>
                    <span className="map-dot" style={{ background: r.region ? rgb(r.region.color ?? BIOME_COLOR[r.region.biome]) : '#555' }} />
                    {r.region?.name ?? '?'}
                  </button>
                ))}
                {!regionRows.length && <span className="muted">{L('Önce “Harita” sekmesinden bölge ekleyin', 'Add a region in the “Map” tab first', '请先在“地图”标签页中添加区域')}</span>}
              </div>
            )}
            {tool === 'poi' && preset && (
              <span className="map-preset">
                {POI_KINDS[preset.kind].glyph} {L(`“${preset.name}” için haritaya tıklayın`, `Click the map to place “${preset.name}”`, `点击地图放置“${preset.name}”`)}
                <button className="btn ghost small" onClick={() => (setPreset(null), setTool('select'))}>
                  {L('Vazgeç', 'Cancel', '取消')}
                </button>
              </span>
            )}
            {tool === 'poi' && !preset && (
              <div className="map-paint-pick">
                {POI_KIND_ORDER.map((k) => (
                  <button key={k} className={`map-chip ${poiKind === k ? 'on' : ''}`} title={POI_KINDS[k].help} onClick={() => setPoiKind(k)}>
                    <span className="glyph" style={{ color: POI_KINDS[k].color }}>
                      {POI_KINDS[k].glyph}
                    </span>
                    {POI_KINDS[k].label}
                  </button>
                ))}
              </div>
            )}
            {tool === 'zone' && (
              <div className="map-paint-pick">
                {ZONE_KIND_ORDER.map((k) => (
                  <button key={k} className={`map-chip ${zoneKind === k ? 'on' : ''}`} title={ZONE_KINDS[k].help} onClick={() => setZoneKind(k)}>
                    <span className="map-dot" style={{ background: ZONE_KINDS[k].color }} />
                    {ZONE_KINDS[k].label}
                  </button>
                ))}
              </div>
            )}
            {tool === 'river' && (
              <div className="map-paint-pick">
                <button
                  className={`map-chip ${riverMode === 'flow' ? 'on' : ''}`}
                  onClick={() => (setRiverMode('flow'), setDraft([]))}
                  title={L(
                    'Kaynağa tıklayın: su yokuş aşağı kendi yolunu bulur, çukurlar göl olur',
                    'Click the source: the water finds its own way downhill, hollows become lakes',
                    '点击源头：水会自行顺坡而下，洼地会变成湖泊'
                  )}
                >
                  {L('Akıt', 'Flow', '自动流动')}
                </button>
                <button
                  className={`map-chip ${riverMode === 'draw' ? 'on' : ''}`}
                  onClick={() => setRiverMode('draw')}
                  title={L(
                    'Kaynaktan ağza tıklayarak ya da basılı tutup sürükleyerek çizin',
                    'Draw from the source to the mouth by clicking, or hold and drag',
                    '从源头到河口逐个点击，或按住并拖动来绘制'
                  )}
                >
                  {L('Kendim çizeyim', 'Draw it myself', '手动绘制')}
                </button>
              </div>
            )}
            {tool === 'river' && riverMode === 'flow' && (
              <span className="muted">
                {L('Nehrin doğacağı yüksek bir yere tıklayın: su yokuş aşağı akar', 'Click high ground where the river should rise: the water runs downhill', '点击高处作为河流源头：水会顺坡而下')}
              </span>
            )}
            {DRAFT.includes(tool) && (tool !== 'river' || drawingRiver) && (
              <span className="muted">
                {draft.length
                  ? L(
                      `${draft.length} nokta · Enter ya da çift tık: bitir · Esc: vazgeç`,
                      `${draft.length} points · Enter or double-click: finish · Esc: cancel`,
                      `${draft.length} 个点 · Enter 或双击：完成 · Esc：取消`
                    )
                  : L('Tıklayarak noktaları koyun ya da basılı tutup sürükleyerek çizin', 'Click to place the points, or hold and drag to draw', '点击放置点位，或按住并拖动来绘制')}
              </span>
            )}
            {tool === 'select' && (
              <span className="muted">
                {L(
                  'Boşluk + sürükle ya da sağ tık: kaydır · Tekerlek: yakınlaştır · Del: sil',
                  'Space + drag or right-drag: pan · Wheel: zoom · Del: delete',
                  '空格 + 拖动或右键拖动：平移 · 滚轮：缩放 · Del：删除'
                )}
              </span>
            )}
          </div>

          {proposal && (
            <div className="map-proposal">
              <div className="grow">
                <b>
                  {proposal.by === 'ai' ? L('Yapay zekânın önerisi', 'The AI’s proposal', 'AI 的建议') : L('Otomatik yerleşim', 'Auto layout', '自动布局')}:{' '}
                  {L(`${proposal.added} yeni nokta`, `${proposal.added} new points`, `新增 ${proposal.added} 个点`)}
                  {proposal.stages.length > 0 && L(` · aşamalar: ${proposal.stages.join(', ')}`, ` · stages: ${proposal.stages.join(', ')}`, ` · 阶段：${proposal.stages.join(', ')}`)}
                </b>
                {proposal.note && <div className="muted small">{proposal.note}</div>}
              </div>
              <button
                className="btn primary small"
                onClick={() => {
                  const r = proposal.result
                  setMap(() => r)
                  setProposal(null)
                  toast(L('Hikâye haritaya yerleşti. ▶ ile oynatabilirsiniz.', 'The story is on the map. Play it with ▶.', '故事已放置到地图上。点击 ▶ 即可播放。'), 'ok')
                }}
              >
                {L('Uygula', 'Apply', '应用')}
              </button>
              <button className="btn ghost small" onClick={() => setProposal(null)}>
                {L('Vazgeç', 'Discard', '放弃')}
              </button>
            </div>
          )}
          {show3d && loaded ? (
            <MapPreview3D map={map} grid={session.current!.g} image={image3d.current} version={version + image3dV} height={undefined} />
          ) : (
            <div
              ref={(el) => {
                viewport.current = el
                if (!!el !== viewportOn) setViewportOn(!!el)
              }}
              className={`map-viewport tool-${tool}`}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onPointerLeave={() => setHover(null)}
              onWheel={onWheel}
              onContextMenu={(e) => e.preventDefault()}
            >
              {!loaded && <div className="map-loading">{L('Harita yükleniyor…', 'Loading the map…', '正在加载地图…')}</div>}
              <div ref={stageEl} className="map-stage" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}>
                <canvas ref={canvas} className="map-canvas" />
                {show.reach && <canvas ref={reachCanvas} className="map-reach" />}
                <svg className="map-svg" viewBox={`0 0 ${U} ${U}`}>
                  {riverShapes.map(({ r, on, arrows, water, center }) => (
                    <g key={r.id} className={`map-river ${on ? 'sel' : ''}`} onPointerDown={(e) => startDrag(e, null, { type: 'river', id: r.id })}>
                      <path className="water" d={water} />
                      {on && <path className="flow" d={center} />}
                      {arrows.map((a, i) => (
                        <path
                          key={i}
                          className="arrow"
                          d="M-4,-3.5L1,0L-4,3.5"
                          transform={`translate(${(a.x * U).toFixed(1)} ${(a.y * U).toFixed(1)}) rotate(${a.a.toFixed(0)}) scale(${(u * 1.6).toFixed(3)})`}
                        />
                      ))}
                      <path className="hit" d={center} />
                    </g>
                  ))}
                  {show.zones &&
                    map.zones.map((z) => {
                      const open = z.kind !== 'blocked' && (!z.opensAt || stageIndex(map, z.opensAt) <= stage)
                      const c = polygonCentroid(z.points)
                      return (
                        <g key={z.id} className={`map-zone ${sel?.id === z.id ? 'sel' : ''} ${open ? '' : 'locked'}`}>
                          <polygon
                            points={z.points.map((p) => `${p.x * U},${p.y * U}`).join(' ')}
                            style={{ fill: ZONE_KINDS[z.kind].color, stroke: ZONE_KINDS[z.kind].color }}
                            onPointerDown={(e) => startDrag(e, null, { type: 'zone', id: z.id })}
                          />
                          {show.labels && (
                            <text x={c.x * U} y={c.y * U} style={{ fontSize: 13 * u }}>
                              {z.name}
                              {(z.minLevel > 0 || z.maxLevel > 0) && ` · ${L('Sv', 'Lv', '等级')} ${z.minLevel || '?'}–${z.maxLevel || '?'}`}
                              {!open && ' 🔒'}
                            </text>
                          )}
                        </g>
                      )
                    })}
                  {show.paths &&
                    map.paths.map((p) => {
                      const d = svgPath(smoothLine(p.points, 0.003))
                      return (
                        <g key={p.id} className={`map-path ${p.kind} ${sel?.id === p.id ? 'sel' : ''}`} onPointerDown={(e) => startDrag(e, null, { type: 'path', id: p.id })}>
                          <path className="casing" d={d} />
                          <path className="line" d={d} />
                        </g>
                      )
                    })}
                  {show.story && report?.legs.map((leg, i) => <polyline key={i} className={`map-story ${leg.ok ? '' : 'bad'}`} points={leg.points.map((q) => `${q.x * U},${q.y * U}`).join(' ')} />)}
                  {show.water &&
                    map.lakes.map((l) => (
                      <g
                        key={l.id}
                        className={`map-lake ${sel?.id === l.id ? 'sel' : ''}`}
                        transform={`translate(${l.x * U} ${l.y * U})`}
                        onPointerDown={(e) => startDrag(e, { kind: 'lake', id: l.id }, { type: 'lake', id: l.id })}
                      >
                        <circle r={7 * u} />
                        <text y={-11 * u} style={{ fontSize: 11 * u }}>
                          {l.name} · {l.level} m
                        </text>
                      </g>
                    ))}
                  {show.pois &&
                    map.pois.map((p) => {
                      const k = POI_KINDS[p.kind]
                      const st = p.kind === 'spawn' ? 0 : stageIndex(map, p.stage)
                      const future = st > stage
                      return (
                        <g
                          key={p.id}
                          className={`map-poi ${p.kind} ${sel?.id === p.id ? 'sel' : ''} ${future ? 'future' : ''}`}
                          transform={`translate(${p.x * U} ${p.y * U})`}
                          onPointerDown={(e) => startDrag(e, { kind: 'poi', id: p.id }, { type: 'poi', id: p.id })}
                        >
                          <circle r={(p.kind === 'breaking' ? 11 : 9) * u} style={{ stroke: k.color }} />
                          <text className="glyph" style={{ fontSize: 11 * u, fill: k.color }} dy={4 * u}>
                            {k.glyph}
                          </text>
                          {show.labels && (p.name || p.kind === 'breaking' || p.kind === 'npc') && (
                            <text className="label" y={-14 * u} style={{ fontSize: 12 * u }}>
                              {p.name || (p.kind === 'npc' ? npcName(src, p.npc) : '') || k.label}
                            </text>
                          )}
                        </g>
                      )
                    })}
                  {/* seçili çokgen / çizginin köşe tutamakları */}
                  {tool === 'select' &&
                    (zone || path || river) &&
                    (zone ?? path ?? river)!.points.map((p, i) => (
                      <rect
                        key={i}
                        className="map-handle"
                        x={p.x * U - 5 * u}
                        y={p.y * U - 5 * u}
                        width={10 * u}
                        height={10 * u}
                        onPointerDown={(e) =>
                          startDrag(
                            e,
                            { kind: 'vertex', type: zone ? 'zone' : path ? 'path' : 'river', id: (zone ?? path ?? river)!.id, idx: i },
                            { type: zone ? 'zone' : path ? 'path' : 'river', id: (zone ?? path ?? river)!.id }
                          )
                        }
                      />
                    ))}
                  {draft.length > 0 && (
                    <>
                      {tool === 'zone' ? (
                        <polyline className={`map-draft ${tool}`} points={[...draft, ...(hover ? [hover] : [])].map((q) => `${q.x * U},${q.y * U}`).join(' ')} />
                      ) : (
                        <path className={`map-draft ${tool}`} d={svgPath(smoothLine([...draft, ...(hover ? [hover] : [])], 0.003))} />
                      )}
                      {draft.map((q, i) => (
                        <circle key={i} className="map-draft-pt" cx={q.x * U} cy={q.y * U} r={4 * u} />
                      ))}
                    </>
                  )}
                  {ghosts.map((p) => (
                    <g key={p.id} className={`map-poi ghost ${p.kind}`} transform={`translate(${p.x * U} ${p.y * U})`}>
                      <circle r={(p.kind === 'breaking' ? 11 : 9) * u} style={{ stroke: POI_KINDS[p.kind].color }} />
                      <text className="glyph" style={{ fontSize: 11 * u, fill: POI_KINDS[p.kind].color }} dy={4 * u}>
                        {POI_KINDS[p.kind].glyph}
                      </text>
                      <text className="label" y={-14 * u} style={{ fontSize: 12 * u }}>
                        {p.name}
                      </text>
                    </g>
                  ))}
                  {play.trail.map((t, i) => (
                    <polyline key={i} className={`map-trail ${t.ok ? '' : 'bad'}`} points={t.points.map((q) => `${q.x * U},${q.y * U}`).join(' ')} />
                  ))}
                  {play.marker && (
                    <g className="map-marker" transform={`translate(${play.marker.x * U} ${play.marker.y * U})`}>
                      <circle className="pulse" r={16 * u} />
                      <circle r={6 * u} />
                    </g>
                  )}
                  {brushTool && hover && <circle className="map-brush" cx={hover.x * U} cy={hover.y * U} r={radius * U} />}
                </svg>
              </div>
              <div className="map-hud">
                {hoverInfo && <span>{hoverInfo}</span>}
                <span>
                  {map.sizeM / 1000} km × {map.sizeM / 1000} km · {map.res}² · {Math.round(zoom * 100)}%
                </span>
              </div>
              <div className="map-layers">
                {(
                  [
                    ['zones', L('Alanlar', 'Areas', '区域')],
                    ['pois', L('Noktalar', 'Points', '点位')],
                    ['paths', L('Yollar', 'Roads', '道路')],
                    ['water', L('Su', 'Water', '水体')],
                    ['story', L('Hikâye yolu', 'Story route', '故事路线')],
                    ['reach', L('Erişim', 'Reach', '可达范围')],
                    ['labels', L('Adlar', 'Labels', '标签')]
                  ] as [keyof typeof show, string][]
                ).map(([k, label]) => (
                  <button key={k} className={`map-chip ${show[k] ? 'on' : ''}`} onClick={() => setShow((s) => ({ ...s, [k]: !s[k] }))}>
                    {label}
                  </button>
                ))}
              </div>
              {play.playing && <div className="map-letterbox" />}
              {play.caption && (
                <div key={play.caption.poi.id} className={`map-caption ${play.caption.breaking ? 'breaking' : ''}`}>
                  {play.caption.breaking && (
                    <div className="map-caption-break">
                      {L('KIRILMA NOKTASI', 'BREAKING POINT', '转折点')} · {L(`${play.caption.breaking} açılıyor`, `${play.caption.breaking} opens`, `${play.caption.breaking} 开启`)}
                    </div>
                  )}
                  <div className="map-caption-kicker">
                    <span style={{ color: POI_KINDS[play.caption.poi.kind].color }}>{POI_KINDS[play.caption.poi.kind].glyph}</span> {play.caption.kicker}
                    <span className="map-caption-stage">{play.caption.stageName}</span>
                  </div>
                  <div className="map-caption-title">{play.caption.title}</div>
                  {play.caption.text && <p>{play.caption.text}</p>}
                  {(play.caption.npcs.length > 0 || play.caption.quest) && (
                    <div className="map-caption-meta">
                      {play.caption.npcs.length > 0 && (
                        <span>
                          {POI_KINDS.npc.glyph} {play.caption.npcs.join(', ')}
                        </span>
                      )}
                      {play.caption.quest && (
                        <span>
                          {POI_KINDS.quest.glyph} {play.caption.quest}
                        </span>
                      )}
                    </div>
                  )}
                  <div className="map-caption-step">
                    {play.caption.step} / {play.caption.total}
                  </div>
                </div>
              )}
              {play.playing && (
                <div className="map-play-controls">
                  <button className="btn ghost small" onClick={play.toggle}>
                    <Icon name={play.paused ? 'play' : 'pause'} size={13} />
                  </button>
                  <button className="btn ghost small" onClick={play.next} title={L('Sonraki (→)', 'Next (→)', '下一个（→）')}>
                    <Icon name="chevron" size={13} />
                  </button>
                  <button className="btn ghost small" onClick={play.stop} title={L('Bitir (Esc)', 'Stop (Esc)', '停止（Esc）')}>
                    <Icon name="x" size={13} />
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="map-stagebar">
            <button
              className={`btn small ${play.playing ? 'primary' : ''}`}
              disabled={!loaded || (!play.playing && !(report?.legs.length ?? 0))}
              title={
                report?.legs.length
                  ? L('Hikâyeyi haritada baştan oynat', 'Play the story on the map from the start', '在地图上从头播放故事')
                  : L('Önce başlangıç ve hikâye noktaları koyun', 'Place a spawn and story points first', '请先放置出生点和故事点')
              }
              onClick={() => {
                if (play.playing) play.stop()
                else {
                  setShow3d(false)
                  setShow((x) => ({ ...x, reach: true, story: true, pois: true }))
                  setSel(null)
                  play.start()
                }
              }}
            >
              <Icon name={play.playing ? 'x' : 'play'} size={13} /> {play.playing ? L('Bitir', 'Stop', '停止') : L('Hikâyeyi oynat', 'Play the story', '播放故事')}
            </button>
            <span className="muted">{L('Hikâye aşaması', 'Story stage', '故事阶段')}</span>
            {map.stages.map((s, i) => (
              <button key={s.id} className={`map-chip ${stage === i ? 'on' : ''}`} onClick={() => setStage(i)} title={s.note || s.name}>
                {i + 1}. {s.name}
              </button>
            ))}
            <label className="map-level">
              {L('Oyuncu seviyesi', 'Player level', '玩家等级')}
              <input type="number" min={0} max={999} value={level} onChange={(e) => setLevel(Math.max(0, Number(e.target.value) || 0))} />
            </label>
            {!show.reach && (
              <button className="btn ghost small" onClick={() => setShow((s) => ({ ...s, reach: true }))}>
                {L('Nereye gidebilir? Göster', 'Where can they go? Show', '显示可达范围')}
              </button>
            )}
          </div>
        </div>

        <aside className="map-side">
          <div className="map-tabs">
            {(
              [
                ['map', L('Harita', 'Map', '地图')],
                ['story', L('Hikâye', 'Story', '故事')],
                ['item', L('Seçili', 'Selected', '选中项')],
                ['check', L('Denetim', 'Check', '检查')],
                ['ue', 'Unreal']
              ] as [Tab, string][]
            ).map(([k, label]) => (
              <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
                {label}
                {k === 'check' && (errCount > 0 || warnCount > 0) && <span className={`count ${errCount ? 'err' : 'warn'}`}>{errCount + warnCount}</span>}
              </button>
            ))}
          </div>

          {tab === 'map' && (
            <div className="map-panel">
              <Field label={L('Ad', 'Name', '名称')}>
                <TextInput value={map.name} onChange={(v) => setMap((m) => ({ ...m, name: v }))} />
              </Field>
              <div className="grid2">
                <Field label={L('Kenar (m)', 'Edge (m)', '边长（m）')} help={L('Haritanın bir kenarının oyundaki uzunluğu', 'In-game length of one side of the map', '地图一条边在游戏中的长度')}>
                  <input
                    className="input"
                    type="number"
                    min={100}
                    max={64000}
                    step={100}
                    value={map.sizeM}
                    onChange={(e) => setMap((m) => ({ ...m, sizeM: Math.max(100, Number(e.target.value) || m.sizeM) }))}
                  />
                </Field>
                <Field
                  label={L('Yükseklik farkı (m)', 'Height range (m)', '高度范围（m）')}
                  help={L('En alçak ile en yüksek nokta arası', 'From the lowest to the highest point', '从最低点到最高点的高度差')}
                >
                  <input
                    className="input"
                    type="number"
                    min={5}
                    max={8000}
                    step={10}
                    value={map.heightM}
                    onChange={(e) => setMap((m) => ({ ...m, heightM: Math.max(5, Number(e.target.value) || m.heightM) }))}
                  />
                </Field>
                <Field
                  label={L('Çözünürlük', 'Resolution', '分辨率')}
                  help={L('Unreal Landscape boyutu; büyük harita için 2017 ya da 4033', 'Unreal Landscape size; 2017 or 4033 for a large map', 'Unreal Landscape 的尺寸；大型地图可用 2017 或 4033')}
                >
                  <Select
                    value={String(map.res)}
                    onChange={(v) => changeRes(Number(v))}
                    options={MAP_RESOLUTIONS.map((r) => ({ value: String(r), label: `${r}² · ${fmtM(map.sizeM / (r - 1))}/px` }))}
                  />
                </Field>
                <Field label={L('Deniz seviyesi (m)', 'Sea level (m)', '海平面（m）')}>
                  <div className="map-inline">
                    <Toggle
                      value={map.seaM !== undefined}
                      onChange={(v) => {
                        setMap((m) => ({ ...m, seaM: v ? Math.round(m.heightM * 0.1) : undefined }))
                        waterChanged()
                      }}
                    />
                    {map.seaM !== undefined && (
                      <input
                        className="input"
                        type="number"
                        min={0}
                        max={map.heightM}
                        value={map.seaM}
                        onChange={(e) => {
                          setMap((m) => ({ ...m, seaM: Math.max(0, Number(e.target.value) || 0) }))
                          waterChanged()
                        }}
                      />
                    )}
                  </div>
                </Field>
              </div>
              {(mode === 'terrain' || mode === 'height') && (
                <Field label={L('Eş yükselti aralığı (m)', 'Contour interval (m)', '等高线间距（m）')}>
                  <Select
                    value={String(contour)}
                    onChange={(v) => setContour(Number(v))}
                    options={[0, 5, 10, 25, 50, 100].map((n) => ({ value: String(n), label: n ? `${n} m` : L('Yok', 'None', '无') }))}
                  />
                </Field>
              )}

              {map.planet && (
                <div className="planet-card">
                  <b>
                    <Icon name="globe" size={13} /> {PLANET_TYPES[map.planet.type].label}
                  </b>
                  <span className="muted small">
                    {[
                      L(`çekim ${map.planet.gravity} g`, `gravity ${map.planet.gravity} g`, `重力 ${map.planet.gravity} g`),
                      map.planet.sun === 'fixed'
                        ? L('güneş sabit, gece yok', 'fixed sun, no night', '太阳固定，没有夜晚')
                        : L(`bir gün ${map.planet.dayMin} dk`, `a day is ${map.planet.dayMin} min`, `一天 ${map.planet.dayMin} 分钟`),
                      map.planet.hazard,
                      L(`tohum ${map.planet.seed}`, `seed ${map.planet.seed}`, `种子 ${map.planet.seed}`)
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <button className="btn ghost small" disabled={readOnly} onClick={() => setPlanetOpen('again')}>
                    {L('Tarifini aç', 'Open its recipe', '查看参数')}
                  </button>
                </div>
              )}

              <CardHead
                title={L('Arazi üret', 'Generate terrain', '生成地形')}
                info={L('Mevcut yüksekliğin yerine geçer (Ctrl+Z ile geri alınır).', 'Replaces the current heights (undo with Ctrl+Z).', '会替换当前高度（可用 Ctrl+Z 撤销）。')}
              />
              <div className="grid2">
                <Field label={L('Biçim', 'Shape', '形态')}>
                  <Select value={style} onChange={(v) => setStyle(v as TerrainStyle)} options={(Object.keys(TERRAIN_STYLES) as TerrainStyle[]).map((k) => ({ value: k, label: TERRAIN_STYLES[k] }))} />
                </Field>
                <Field label={L('Tohum', 'Seed', '种子')}>
                  <div className="map-inline">
                    <input className="input" type="number" value={seed} onChange={(e) => setSeed(Number(e.target.value) || 1)} />
                    <button className="btn ghost small" onClick={() => setSeed(1 + Math.floor(Math.random() * 99999))} title={L('Rastgele', 'Random', '随机')}>
                      <Icon name="refresh" size={13} />
                    </button>
                  </div>
                </Field>
              </div>
              <label className="map-range">
                {L('Pürüzlülük', 'Roughness', '粗糙度')}
                <input type="range" min={0} max={1} step={0.05} value={rough} onChange={(e) => setRough(Number(e.target.value))} />
              </label>
              <label className="map-range" title={L('Yağmur suyu vadileri oyar, sırtları keskinleştirir', 'Rainwater carves the valleys and sharpens the ridges', '雨水会冲刷出山谷，并让山脊更陡峭')}>
                {L('Erozyon', 'Erosion', '侵蚀')}
                <input type="range" min={0} max={1} step={0.05} value={erosion} onChange={(e) => setErosion(Number(e.target.value))} />
              </label>
              <Toggle
                value={autoWater}
                onChange={setAutoWater}
                label={L('Nehirleri ve gölleri de oluştur (eskilerin yerine)', 'Also make rivers and lakes (replaces the old ones)', '同时生成河流和湖泊（替换原有内容）')}
              />
              {STYLE_SEA[style] !== undefined && <p className="muted small">{L('Bu biçim deniz seviyesini de ayarlar.', 'This shape also sets the sea level.', '该形态还会设定海平面。')}</p>}
              <div className="map-gen-actions">
                <AsyncButton className="primary" disabled={!loaded || readOnly} onClick={() => generate()}>
                  <Icon name="wand" size={14} /> {hasHeight ? L('Yeniden üret', 'Regenerate', '重新生成') : L('Arazi üret', 'Generate terrain', '生成地形')}
                </AsyncButton>
                <AsyncButton
                  disabled={!loaded || readOnly}
                  onClick={makeVariants}
                  title={L('Bu biçimden dört farklı arazi önerir', 'Suggests four different lands in this shape', '按此形态提供四种不同的地形方案')}
                >
                  <Icon name="grid" size={14} /> {L('4 öneri', '4 ideas', '4 个方案')}
                </AsyncButton>
              </div>
              {variants.length > 0 && (
                <div className="map-variants">
                  {variants.map((v) => (
                    <button
                      key={v.seed}
                      className="map-variant"
                      disabled={readOnly}
                      title={L(`Tohum ${v.seed}: bununla üret`, `Seed ${v.seed}: generate this one`, `种子 ${v.seed}：用它生成`)}
                      onClick={() => {
                        setSeed(v.seed)
                        void generate(v.seed)
                      }}
                    >
                      <img src={v.url} alt="" />
                    </button>
                  ))}
                </div>
              )}

              <CardHead
                title={L('Bölgeler (biyom boyası)', 'Regions (biome paint)', '区域（生物群系绘制）')}
                info={L(
                  'Evren’deki bölgeleri haritaya boyayın: Unreal’da zemin katmanları (çimen, kum, kar, kaya…) biyoma, eğime ve suya göre otomatik dağıtılır.',
                  'Paint the World regions onto the map: in Unreal the ground layers (grass, sand, snow, rock…) are spread by biome, slope and water automatically.',
                  '将“世界”中的区域绘制到地图上：在 Unreal 中，地面层（草地、沙地、雪、岩石……）会按生物群系、坡度和水体自动分布。'
                )}
              />
              {regionRows.map((r) => (
                <div key={r.value} className="map-region-row">
                  <span className="map-dot" style={{ background: r.region ? rgb(r.region.color ?? BIOME_COLOR[r.region.biome]) : '#555' }} />
                  <span className="grow">{r.region?.name ?? L('(silinmiş bölge)', '(deleted region)', '（已删除的区域）')}</span>
                  <button className="btn ghost small" onClick={() => (setTool('paint'), setPaintValue(r.value))}>
                    {L('Boya', 'Paint', '绘制')}
                  </button>
                </div>
              ))}
              {unusedRegions.length > 0 ? (
                <Select
                  value=""
                  onChange={(v) => v && setMap((m) => ({ ...m, regionIds: [...m.regionIds, v] }))}
                  options={[{ value: '', label: L('+ Bölge ekle', '+ Add region', '+ 添加区域') }, ...unusedRegions.map((r) => ({ value: r.id, label: r.name }))]}
                />
              ) : (
                !regions.length && (
                  <p className="muted small">
                    {L('Evren sayfasında bölge oluşturun (biyom seçerek).', 'Create regions on the World page (pick a biome).', '请在“世界”页面创建区域（选择生物群系）。')}
                  </p>
                )
              )}
              <button className="btn ghost danger small map-delete" disabled={readOnly} onClick={() => void deleteMap()}>
                <Icon name="trash" size={13} /> {L('Haritayı sil', 'Delete map', '删除地图')}
              </button>
            </div>
          )}

          {tab === 'story' && (
            <div className="map-panel">
              <p className="muted small">
                {L(
                  'Hikâye aşamaları sırayla açılır. Her aşamaya bir “Kırılma noktası” geçirir: oyuncu oraya ulaşınca o aşamada açılan alanlar açılır. Alttaki çubuktan aşama seçip oyuncunun nereye gidebildiğini görün.',
                  'Story stages open in order. A “Breaking point” leads into each stage: when the player reaches it, the areas of that stage open. Pick a stage in the bar below to see where the player can go.',
                  '故事阶段按顺序开启。每个阶段都以一个“转折点”为入口：玩家到达该点后，该阶段的区域就会开启。可在下方栏中选择阶段，查看玩家能前往哪些区域。'
                )}
              </p>
              {map.stages.map((s, i) => {
                const br = breakersOf(map, s.id)
                return (
                  <div key={s.id} className={`map-stage-row ${stage === i ? 'on' : ''}`}>
                    <span className="num">{i + 1}</span>
                    <div className="grow">
                      <TextInput value={s.name} onChange={(v) => setMap((m) => ({ ...m, stages: m.stages.map((x) => (x.id === s.id ? { ...x, name: v } : x)) }))} />
                      <div className="muted small">
                        {i === 0
                          ? L('Oyun başında açık', 'Open from the start', '开局即开放')
                          : br.length
                            ? L(
                                `Açan: ${br.map((b) => b.name || POI_KINDS.breaking.label).join(', ')}`,
                                `Opened by: ${br.map((b) => b.name || POI_KINDS.breaking.label).join(', ')}`,
                                `开启者：${br.map((b) => b.name || POI_KINDS.breaking.label).join(', ')}`
                              )
                            : L('⚠ Bu aşamayı açan kırılma noktası yok', '⚠ No breaking point opens this stage', '⚠ 没有转折点能开启此阶段')}
                        {' · '}
                        {L(
                          `${map.zones.filter((z) => z.opensAt === s.id).length} alan açılır`,
                          `${map.zones.filter((z) => z.opensAt === s.id).length} areas open`,
                          `${map.zones.filter((z) => z.opensAt === s.id).length} 个区域开启`
                        )}
                        {report && report.stageLengthM[i] > 0 && ` · ${fmtM(report.stageLengthM[i])} ≈ ${Math.round(report.stageLengthM[i] / RUN_MS / 60)} ${L('dk koşu', 'min run', '分钟路程')}`}
                      </div>
                    </div>
                    <div className="map-stage-actions">
                      <button className="btn ghost small" onClick={() => setStage(i)} title={L('Önizle', 'Preview', '预览')}>
                        <Icon name="search" size={12} />
                      </button>
                      <button
                        className="btn ghost small"
                        disabled={i === 0}
                        onClick={() =>
                          setMap((m) => {
                            const st = [...m.stages]
                            ;[st[i - 1], st[i]] = [st[i], st[i - 1]]
                            return { ...m, stages: st }
                          })
                        }
                        title={L('Yukarı', 'Up', '上移')}
                      >
                        ↑
                      </button>
                      <button
                        className="btn ghost small"
                        disabled={map.stages.length <= 1 || readOnly}
                        onClick={() =>
                          setMap((m) => ({
                            ...m,
                            stages: m.stages.filter((x) => x.id !== s.id),
                            zones: m.zones.map((z) => (z.opensAt === s.id ? { ...z, opensAt: '' } : z)),
                            pois: m.pois.map((p) => ({ ...p, stage: p.stage === s.id ? '' : p.stage, unlocks: p.unlocks === s.id ? undefined : p.unlocks }))
                          }))
                        }
                        title={L('Sil', 'Delete', '删除')}
                      >
                        <Icon name="x" size={12} />
                      </button>
                    </div>
                  </div>
                )
              })}
              <button
                className="btn ghost small"
                disabled={readOnly}
                onClick={() =>
                  setMap((m) => ({ ...m, stages: [...m.stages, { id: rid('st'), name: L(`Aşama ${m.stages.length + 1}`, `Stage ${m.stages.length + 1}`, `阶段 ${m.stages.length + 1}`) }] }))
                }
              >
                <Icon name="plus" size={13} /> {L('Aşama ekle', 'Add stage', '添加阶段')}
              </button>

              <CardHead
                title={L('Hikâye sırası', 'Story order', '故事顺序')}
                info={L(
                  'Başlangıçtan itibaren hikâye noktaları; hikâye yolu bu sırayla çizilir.',
                  'Story points from the spawn on; the story route is drawn in this order.',
                  '从出生点开始的故事点位；故事路线按此顺序绘制。'
                )}
              />
              <ol className="map-story-list">
                {storyPois(map).map((p) => (
                  <li key={p.id} className={sel?.id === p.id ? 'on' : ''} onClick={() => (setSel({ type: 'poi', id: p.id }), setTab('item'), focus(p))}>
                    <span className="glyph" style={{ color: POI_KINDS[p.kind].color }}>
                      {POI_KINDS[p.kind].glyph}
                    </span>
                    <span className="grow">{p.name || POI_KINDS[p.kind].label}</span>
                    <span className="muted small">{p.kind === 'spawn' ? '' : `${stageIndex(map, p.stage) + 1}`}</span>
                  </li>
                ))}
                {!storyPois(map).length && <li className="muted">{L('Başlangıç ve hikâye noktası koyun (O tuşu).', 'Place a spawn and story points (O key).', '放置出生点和故事点（O 键）。')}</li>}
              </ol>
              {coverage && (
                <MapStoryPanel
                  map={map}
                  src={src}
                  coverage={coverage}
                  readOnly={readOnly}
                  ready={loaded}
                  digest={digestNow}
                  autoPlan={autoPlanNow}
                  onProposal={propose}
                  onPlace={(pr) => {
                    setPreset(pr)
                    setTool('poi')
                    setDraft([])
                  }}
                  onSelect={(id) => {
                    const p = map.pois.find((x) => x.id === id)
                    if (!p) return
                    setSel({ type: 'poi', id })
                    focus(p)
                  }}
                  onStagesFromActs={() => setMap((m) => applyPlacement(m, { stages: src.acts.map((a) => ({ name: a.title, actId: a.id })), pois: [], note: '' }).map)}
                />
              )}
            </div>
          )}

          {tab === 'item' && (
            <div className="map-panel">
              {!sel && (
                <p className="muted">
                  {L('Haritada bir nokta, alan, yol, nehir ya da göl seçin.', 'Select a point, area, road, river or lake on the map.', '请在地图上选择一个点、区域、道路、河流或湖泊。')}
                </p>
              )}
              {poi && (
                <>
                  <CardHead
                    title={
                      <>
                        {POI_KINDS[poi.kind].glyph} {L('Nokta', 'Point', '点位')}
                      </>
                    }
                  />
                  <Field label={L('Ad', 'Name', '名称')}>
                    <TextInput value={poi.name} placeholder={POI_KINDS[poi.kind].label} onChange={(v) => setPoi({ name: v })} />
                  </Field>
                  <Field label={L('Tür', 'Kind', '类型')} help={POI_KINDS[poi.kind].help}>
                    <Select value={poi.kind} onChange={(v) => setPoi({ kind: v as MapPoiKind })} options={POI_KIND_ORDER.map((k) => ({ value: k, label: POI_KINDS[k].label }))} />
                  </Field>
                  {poi.kind !== 'spawn' && (
                    <Field label={L('Hikâye aşaması', 'Story stage', '故事阶段')}>
                      <Select value={poi.stage} onChange={(v) => setPoi({ stage: v })} options={[{ value: '', label: L('— herhangi —', '— any —', '— 任意 —') }, ...stageOpts]} />
                    </Field>
                  )}
                  {poi.kind === 'breaking' && (
                    <Field label={L('Ulaşılınca açtığı aşama', 'Stage it opens when reached', '到达后开启的阶段')}>
                      <Select value={poi.unlocks ?? ''} onChange={(v) => setPoi({ unlocks: v || undefined })} options={[{ value: '', label: '—' }, ...stageOpts]} />
                    </Field>
                  )}
                  <div className="grid2">
                    <Field label={L('Sıra', 'Order', '顺序')}>
                      <input className="input" type="number" min={0} value={poi.order ?? 0} onChange={(e) => setPoi({ order: Number(e.target.value) || undefined })} />
                    </Field>
                    <Field label={L('Seviye', 'Level', '等级')}>
                      <input className="input" type="number" min={0} value={poi.level ?? 0} onChange={(e) => setPoi({ level: Number(e.target.value) || undefined })} />
                    </Field>
                  </div>
                  {quests.length > 0 && (
                    <Field label={L('Görev', 'Quest', '任务')}>
                      <Select
                        value={poi.quest ?? ''}
                        onChange={(v) => setPoi({ quest: v || undefined })}
                        options={[{ value: '', label: '—' }, ...quests.map((q) => ({ value: q.id, label: q.title }))]}
                      />
                    </Field>
                  )}
                  {src.chapters.length > 0 && (
                    <Field
                      label={L('Hikâye bölümü', 'Story chapter', '故事章节')}
                      help={L('Bu noktada geçen bölüm (Hikâye Odası)', 'The chapter that happens here (Story Room)', '在此处发生的故事章节（故事）')}
                    >
                      <Select
                        value={poi.chapter ?? ''}
                        onChange={(v) => setPoi({ chapter: v || undefined })}
                        options={[{ value: '', label: '—' }, ...src.chapters.map((c, i) => ({ value: c.id, label: `${i + 1}. ${c.title}` }))]}
                      />
                    </Field>
                  )}
                  {poi.kind === 'npc' && (
                    <Field label={L('Karakter', 'Character', '角色')}>
                      <Select
                        value={poi.npc ?? ''}
                        onChange={(v) => setPoi({ npc: v || undefined })}
                        options={[{ value: '', label: '—' }, ...src.npcs.map((n) => ({ value: n.key, label: `${n.name} · ${n.role}` }))]}
                      />
                    </Field>
                  )}
                  <Field label={L('Not', 'Note', '备注')}>
                    <TextArea value={poi.note} rows={3} onChange={(v) => setPoi({ note: v })} />
                  </Field>
                  {loaded && (
                    <p className="muted small">
                      {fmtM(poi.x * map.sizeM)}, {fmtM(poi.y * map.sizeM)} · {Math.round(session.current!.heightAt(map, poi.x, poi.y) * map.heightM)} m
                      {session.current!.waterAt(map, poi.x, poi.y) > 0.3 &&
                        L(
                          ` · ${session.current!.waterAt(map, poi.x, poi.y).toFixed(1)} m su altında`,
                          ` · ${session.current!.waterAt(map, poi.x, poi.y).toFixed(1)} m under water`,
                          ` · 位于水下 ${session.current!.waterAt(map, poi.x, poi.y).toFixed(1)} m`
                        )}
                    </p>
                  )}
                </>
              )}
              {zone && (
                <>
                  <CardHead title={L('Oynanış alanı', 'Gameplay area', '玩法区域')} sub={zoneSummary(map, zone)} />
                  <Field label={L('Ad', 'Name', '名称')}>
                    <TextInput value={zone.name} onChange={(v) => setZone({ name: v })} />
                  </Field>
                  <Field label={L('Tür', 'Kind', '类型')} help={ZONE_KINDS[zone.kind].help}>
                    <Select value={zone.kind} onChange={(v) => setZone({ kind: v as MapZoneKind })} options={ZONE_KIND_ORDER.map((k) => ({ value: k, label: ZONE_KINDS[k].label }))} />
                  </Field>
                  <div className="grid2">
                    <Field label={L('En düşük seviye', 'Min level', '最低等级')}>
                      <input className="input" type="number" min={0} value={zone.minLevel} onChange={(e) => setZone({ minLevel: Math.max(0, Number(e.target.value) || 0) })} />
                    </Field>
                    <Field label={L('En yüksek seviye', 'Max level', '最高等级')}>
                      <input className="input" type="number" min={0} value={zone.maxLevel} onChange={(e) => setZone({ maxLevel: Math.max(0, Number(e.target.value) || 0) })} />
                    </Field>
                  </div>
                  {zone.kind !== 'blocked' && (
                    <>
                      <Field label={L('Açıldığı aşama', 'Opens at stage', '开启阶段')}>
                        <Select value={zone.opensAt} onChange={(v) => setZone({ opensAt: v })} options={[{ value: '', label: L('Baştan açık', 'Open from the start', '开局即开放') }, ...stageOpts]} />
                      </Field>
                      {zone.opensAt && (
                        <Toggle
                          value={zone.hard}
                          onChange={(v) => setZone({ hard: v })}
                          label={L('Açılana kadar görünmez duvar (kapalıysa yalnız uyarı)', 'Invisible wall until it opens (off: just a warning)', '开启前为隐形墙（关闭时仅显示警告）')}
                        />
                      )}
                    </>
                  )}
                  <Field label={L('Not', 'Note', '备注')}>
                    <TextArea value={zone.note} rows={3} onChange={(v) => setZone({ note: v })} />
                  </Field>
                  <p className="muted small">
                    {L(
                      `Alan: ${(polygonArea(zone.points) * (map.sizeM / 1000) ** 2).toFixed(2)} km²`,
                      `Area: ${(polygonArea(zone.points) * (map.sizeM / 1000) ** 2).toFixed(2)} km²`,
                      `面积：${(polygonArea(zone.points) * (map.sizeM / 1000) ** 2).toFixed(2)} km²`
                    )}
                  </p>
                </>
              )}
              {path && (
                <>
                  <CardHead title={L('Yol', 'Road', '道路')} sub={fmtM(polylineLengthM(path.points, map.sizeM))} />
                  <Field label={L('Ad', 'Name', '名称')}>
                    <TextInput value={path.name} onChange={(v) => setPath({ name: v })} />
                  </Field>
                  <div className="grid2">
                    <Field label={L('Tür', 'Kind', '类型')}>
                      <Select
                        value={path.kind}
                        onChange={(v) => setPath({ kind: v as MapPath['kind'] })}
                        options={[
                          { value: 'road', label: L('Yol', 'Road', '道路') },
                          { value: 'trail', label: L('Patika', 'Trail', '小径') }
                        ]}
                      />
                    </Field>
                    <Field label={L('Genişlik (m)', 'Width (m)', '宽度（m）')}>
                      <input className="input" type="number" min={1} max={60} value={path.width} onChange={(e) => setPath({ width: Math.max(1, Number(e.target.value) || 1) })} />
                    </Field>
                  </div>
                </>
              )}
              {river && (
                <>
                  <CardHead title={L('Nehir', 'River', '河流')} sub={fmtM(polylineLengthM(river.points, map.sizeM))} />
                  <Field label={L('Ad', 'Name', '名称')}>
                    <TextInput value={river.name} onChange={(v) => setRiver({ name: v })} />
                  </Field>
                  <div className="grid2">
                    <Field label={L('Genişlik (m)', 'Width (m)', '宽度（m）')}>
                      <input className="input" type="number" min={2} max={400} value={river.width} onChange={(e) => setRiver({ width: Math.max(2, Number(e.target.value) || 2) })} />
                    </Field>
                    <Field label={L('Derinlik (m)', 'Depth (m)', '深度（m）')} help={L('1,5 m üstü yürüyerek geçilemez', 'Over 1.5 m cannot be walked through', '超过 1.5 m 无法步行通过')}>
                      <input className="input" type="number" min={0.5} max={40} step={0.5} value={river.depth} onChange={(e) => setRiver({ depth: Math.max(0.5, Number(e.target.value) || 0.5) })} />
                    </Field>
                  </div>
                  <label
                    className="map-range"
                    title={L('Nehrin doğal kıvrımları; kaynak ve ağız yerinde kalır', 'The river’s natural bends; the source and the mouth stay put', '河流的自然弯曲；源头和河口位置不变')}
                  >
                    {L('Kıvrım', 'Meander', '蜿蜒度')}
                    <input type="range" min={0} max={1} step={0.05} value={river.meander ?? 0} onChange={(e) => setRiver({ meander: Number(e.target.value) })} />
                  </label>
                  <p className="muted small">
                    {L(
                      'Nehir ilk noktadan akar: kaynakta dar ve sığ başlar, ağza doğru genişler. Genişlik ve derinlik ağızdaki değerdir; yatak araziye kazılır.',
                      'The river flows from the first point: narrow and shallow at the source, wider towards the mouth. Width and depth are the values at the mouth; the bed is carved into the land.',
                      '河流从第一个点开始流动：源头处窄而浅，向河口逐渐变宽。宽度和深度的数值以河口为准；河床会刻入地形中。'
                    )}
                  </p>
                  <button className="btn ghost small" disabled={readOnly} onClick={() => setRiver({ points: [...river.points].reverse() })}>
                    <Icon name="refresh" size={13} /> {L('Akış yönünü çevir', 'Reverse the flow', '反转流向')}
                  </button>
                </>
              )}
              {lake && (
                <>
                  <CardHead title={L('Göl', 'Lake', '湖泊')} />
                  <Field label={L('Ad', 'Name', '名称')}>
                    <TextInput value={lake.name} onChange={(v) => setLake({ name: v })} />
                  </Field>
                  <Field
                    label={L('Su yüzeyi (m)', 'Water surface (m)', '水面高度（m）')}
                    help={L(
                      'Bu noktadan başlayıp bu yüksekliğin altında kalan çukur dolar',
                      'The hollow below this height, starting from this point, fills up',
                      '以此点为起点，低于该高度的洼地会被填满'
                    )}
                  >
                    <input className="input" type="number" min={0} max={map.heightM} value={lake.level} onChange={(e) => setLake({ level: Math.max(0, Number(e.target.value) || 0) })} />
                  </Field>
                  {loaded && (
                    <p className="muted small">
                      {L(
                        `Buradaki zemin: ${Math.round(session.current!.heightAt(map, lake.x, lake.y) * map.heightM)} m`,
                        `Ground here: ${Math.round(session.current!.heightAt(map, lake.x, lake.y) * map.heightM)} m`,
                        `此处地面：${Math.round(session.current!.heightAt(map, lake.x, lake.y) * map.heightM)} m`
                      )}
                    </p>
                  )}
                </>
              )}
              {sel && (
                <button className="btn ghost danger small" disabled={readOnly} onClick={deleteSel}>
                  <Icon name="trash" size={13} /> {L('Sil', 'Delete', '删除')}
                </button>
              )}
            </div>
          )}

          {tab === 'check' && (
            <div className="map-panel">
              {!report && <p className="muted">{L('Denetleniyor…', 'Checking…', '正在检查…')}</p>}
              {report && !issues.length && (
                <p className="ok-text">{L('Sorun bulunmadı: hikâye noktalarının hepsine ulaşılabiliyor.', 'No problems: every story point can be reached.', '未发现问题：所有故事点均可到达。')}</p>
              )}
              <ul className="map-issues">
                {issues.map((i, k) => (
                  <li
                    key={k}
                    className={i.level}
                    onClick={() => {
                      if (i.at) focus(i.at)
                      if (i.ref) {
                        const t = map.pois.some((p) => p.id === i.ref) ? 'poi' : map.zones.some((z) => z.id === i.ref) ? 'zone' : null
                        if (t) setSel({ type: t, id: i.ref })
                      }
                    }}
                  >
                    <Icon name={i.level === 'error' ? 'alert' : i.level === 'warn' ? 'alert' : 'info'} size={13} />
                    <span>{i.text}</span>
                  </li>
                ))}
              </ul>
              {report && report.legs.length > 0 && (
                <>
                  <CardHead title={L('Hikâye yolu', 'Story route', '故事路线')} info={L(`Koşu hızı ${RUN_MS} m/sn ile`, `At a run speed of ${RUN_MS} m/s`, `按奔跑速度 ${RUN_MS} m/s 计算`)} />
                  <table className="map-legs">
                    <tbody>
                      {map.stages.map((s, i) =>
                        report.stageLengthM[i] > 0 ? (
                          <tr key={s.id}>
                            <td>
                              {i + 1}. {s.name}
                            </td>
                            <td>{fmtM(report.stageLengthM[i])}</td>
                            <td>
                              ≈ {Math.max(1, Math.round(report.stageLengthM[i] / RUN_MS / 60))} {L('dk', 'min', '分钟')}
                            </td>
                          </tr>
                        ) : null
                      )}
                    </tbody>
                  </table>
                </>
              )}
            </div>
          )}

          {tab === 'ue' && (
            <div className="map-panel">
              <p className="muted small">
                {L(
                  'Unreal’da kurulanlar: Landscape (16 bit yükseklik + boya katmanları), deniz, göller, nehirler, oynanış alanları (oyunda görünmez, etiketli hacimler), önemli noktalar ve hikâye yolu. Tekrar gönderince eskisi güncellenir.',
                  'Built in Unreal: a Landscape (16-bit heights + paint layers), sea, lakes, rivers, gameplay areas (invisible, tagged volumes in game), points of interest and the story route. Sending again updates the old one.',
                  '在 Unreal 中构建的内容：Landscape（16 位高度 + 绘制层）、海洋、湖泊、河流、玩法区域（游戏中不可见、带标签的体积）、兴趣点和故事路线。再次发送会更新原有内容。'
                )}
              </p>
              <div className={`map-helper ${helper?.loaded || helper?.native ? 'ok' : 'warn'}`}>
                <b>AssetForge Editor Helper</b>
                {helperErr ? (
                  <span>{helperErr}</span>
                ) : !helper ? (
                  <span>{L('Bakılıyor…', 'Checking…', '正在检查…')}</span>
                ) : helper.loaded ? (
                  <span>
                    {L(
                      `Yüklü (sürüm ${helper.version}). Landscape doğrudan kurulur.`,
                      `Loaded (version ${helper.version}). The Landscape is built directly.`,
                      `已加载（版本 ${helper.version}）。会直接构建 Landscape。`
                    )}
                  </span>
                ) : helper.native ? (
                  <span>
                    {L(
                      `Gerekmiyor: Unreal ${helper.engine.split('-')[0]} Landscape’i kendisi kuruyor.`,
                      `Not needed: Unreal ${helper.engine.split('-')[0]} builds the Landscape itself.`,
                      `无需插件：Unreal ${helper.engine.split('-')[0]} 会自行构建 Landscape。`
                    )}
                  </span>
                ) : helper.inProject ? (
                  <span>
                    {L(
                      'Projeye kopyalandı: Unreal’ı yeniden başlatın, açılışta derlemek isterse “Evet” deyin.',
                      'Copied into the project: restart Unreal and answer “Yes” if it asks to build it.',
                      '已复制到项目中：请重启 Unreal，如提示是否构建，请选择“是”。'
                    )}
                  </span>
                ) : (
                  <span>
                    {L(
                      'Unreal Python’u Landscape kuramaz; bunun için küçük bir editör eklentisi gerekir. Eklenti yokken arazi Nanite mesh olarak konur.',
                      'Unreal Python cannot create a Landscape; a small editor plugin is needed for that. Without it the terrain is placed as a Nanite mesh.',
                      'Unreal Python 无法创建 Landscape；这需要一个小型编辑器插件。没有插件时，地形会以 Nanite 网格体的形式放置。'
                    )}
                  </span>
                )}
                <div className="map-inline">
                  {helper && !helper.loaded && !helper.native && !helper.inProject && (
                    <AsyncButton
                      className="small"
                      disabled={readOnly}
                      onClick={async () => {
                        const r = await window.forge.map.installHelper()
                        toast(L(`Eklenti kopyalandı: ${r.folder}. Unreal’ı yeniden başlatın.`, `Plugin copied: ${r.folder}. Restart Unreal.`, `插件已复制到 ${r.folder}。请重启 Unreal。`), 'ok')
                        await refreshHelper()
                      }}
                    >
                      {L('Eklentiyi projeye kur', 'Install the plugin into the project', '安装插件到项目')}
                    </AsyncButton>
                  )}
                  <button className="btn ghost small" onClick={() => void refreshHelper()}>
                    <Icon name="refresh" size={12} />
                  </button>
                </div>
              </div>
              <div className="map-target">
                <b>{L('Nereye kurulsun?', 'Where should it go?', '构建到哪里？')}</b>
                <div className="seg small" role="radiogroup" aria-label={L('Nereye kurulsun?', 'Where should it go?', '构建到哪里？')}>
                  {(['own', 'open'] as const).map((t) => (
                    <button key={t} type="button" role="radio" aria-checked={ueOpts.target === t} className={ueOpts.target === t ? 'on' : ''} onClick={() => setUeOpts((o) => ({ ...o, target: t }))}>
                      {t === 'own' ? L('Kendi seviyesi', 'Its own level', '独立关卡') : L('Açık seviye', 'The open level', '当前打开的关卡')}
                    </button>
                  ))}
                </div>
                {ueLevel &&
                  (ueOpts.target === 'own' ? (
                    <>
                      <span>
                        {ueLevel.level === ueLevel.own
                          ? L('Bu haritanın seviyesi açık, güncellenir: ', 'This map’s level is open and will be updated: ', '此地图的关卡已打开，会更新：')
                          : ueLevel.ownExists
                            ? L('Bu haritanın seviyesi açılıp güncellenir: ', 'This map’s level will be opened and updated: ', '此地图的关卡会打开并更新：')
                            : L('Yeni bir seviye oluşturulur: ', 'A new level will be created: ', '会创建一个新关卡：')}
                        <code>{ueLevel.own}</code>
                      </span>
                      {ueLevel.level !== ueLevel.own &&
                        (ueLevel.unsaved ? (
                          <span className="map-target-warn">
                            {L(
                              `Şu an açık olan ${ueLevel.name} seviyesinde kaydedilmemiş değişiklikler var. Önce Unreal’da kaydedin, yoksa gönderilmez.`,
                              `${ueLevel.name}, the level open now, has unsaved changes. Save it in Unreal first, or the map will not be sent.`,
                              `${ueLevel.name}（当前打开的关卡）有未保存的更改。请先在 Unreal 中保存，否则不会发送地图。`
                            )}
                          </span>
                        ) : (
                          <span className="muted">
                            {L(`Şu an açık olan ${ueLevel.name} seviyesine dokunulmaz.`, `${ueLevel.name}, the level open now, is not touched.`, `${ueLevel.name}（当前打开的关卡）不会受到影响。`)}
                          </span>
                        ))}
                    </>
                  ) : (
                    <span className="map-target-warn">
                      {L(
                        `Harita, Unreal’da şu an açık olan ${ueLevel.name} seviyesinin içine kurulur (${ueLevel.actors} aktör). Başka bir seviye istiyorsanız önce onu editörde açın.`,
                        `The map is built inside ${ueLevel.name}, the level open in Unreal now (${ueLevel.actors} actors). If you want another level, open it in the editor first.`,
                        `地图会构建在 Unreal 当前打开的关卡 ${ueLevel.name} 中（${ueLevel.actors} 个 Actor）。如需使用其他关卡，请先在编辑器中打开它。`
                      )}
                    </span>
                  ))}
                {ueLevel && ueLevel.level !== ueLevel.own && ueLevel.maps.includes(map.id) && (
                  <div className="map-inline">
                    <span>{L(`Bu harita ${ueLevel.name} seviyesinin içinde duruyor.`, `This map is inside the level ${ueLevel.name}.`, `此地图位于关卡 ${ueLevel.name} 中。`)}</span>
                    <AsyncButton
                      className="small"
                      disabled={readOnly}
                      onClick={async () => {
                        if (
                          !(await confirmDialog({
                            title: L(
                              `"${map.name}" ${ueLevel.name} seviyesinden kaldırılsın mı?`,
                              `Remove "${map.name}" from the level ${ueLevel.name}?`,
                              `要从关卡 ${ueLevel.name} 中移除“${map.name}”吗？`
                            ),
                            message: L(
                              'Yalnız AssetForge’un bu harita için koyduğu arazi, su, alan ve noktalar silinir. Seviye kaydedilmez.',
                              'Only the terrain, water, areas and points AssetForge placed for this map are deleted. The level is not saved.',
                              '只会删除造物工坊为此地图放置的地形、水体、区域和点位。关卡不会保存。'
                            ),
                            danger: true,
                            ok: L('Seviyeden kaldır', 'Remove from the level', '从关卡中移除')
                          }))
                        )
                          return
                        const r = await window.forge.map.ueRemove(map.id)
                        toast(L(`${r.level} seviyesinden ${r.removed} aktör kaldırıldı`, `${r.removed} actors removed from ${r.level}`, `已从 ${r.level} 中移除 ${r.removed} 个 Actor`), 'ok')
                        await refreshLevel()
                      }}
                    >
                      {L('Seviyeden kaldır', 'Remove from the level', '从关卡中移除')}
                    </AsyncButton>
                  </div>
                )}
              </div>
              <Toggle
                value={ueOpts.landscape}
                onChange={(v) => setUeOpts((o) => ({ ...o, landscape: v }))}
                label={L('Landscape kur / güncelle', 'Build / update the Landscape', '构建/更新 Landscape')}
              />
              <Toggle
                value={ueOpts.meshFallback}
                onChange={(v) => setUeOpts((o) => ({ ...o, meshFallback: v }))}
                label={L('Eklenti yoksa arazi mesh’i koy', 'Place a terrain mesh when the plugin is missing', '插件缺失时放置地形网格体')}
              />
              <Toggle value={ueOpts.water} onChange={(v) => setUeOpts((o) => ({ ...o, water: v }))} label={L('Su (deniz, göl, nehir)', 'Water (sea, lakes, rivers)', '水体（海洋、湖泊、河流）')} />
              <Toggle value={ueOpts.zones} onChange={(v) => setUeOpts((o) => ({ ...o, zones: v }))} label={L('Oynanış alanları', 'Gameplay areas', '玩法区域')} />
              <Toggle value={ueOpts.pois} onChange={(v) => setUeOpts((o) => ({ ...o, pois: v }))} label={L('Önemli noktalar', 'Points of interest', '兴趣点')} />
              <Toggle value={ueOpts.paths} onChange={(v) => setUeOpts((o) => ({ ...o, paths: v }))} label={L('Yollar ve hikâye yolu', 'Roads and the story route', '道路和故事路线')} />
              <div className="map-inline">
                <AsyncButton className="primary" disabled={!hasHeight && saving === 'idle'} onClick={sendToUe}>
                  <Icon name="send" size={14} /> {L("Unreal'a gönder", 'Send to Unreal', '发送到 Unreal')}
                </AsyncButton>
                <AsyncButton className="ghost" disabled={!hasHeight && saving === 'idle'} onClick={exportFiles}>
                  <Icon name="folder" size={14} /> {L('Yalnız dosyaları yaz', 'Only write the files', '仅写入文件')}
                </AsyncButton>
              </div>
              {map.ue && (
                <p className="muted small">
                  {L('Son gönderim', 'Last sent', '上次发送')}: {new Date(map.ue.at).toLocaleString()}
                  {map.ue.level && ` · ${map.ue.level.split('/').pop()}`}
                  {map.ue.landscape && ` · ${map.ue.landscape}`}
                </p>
              )}
              {ueResult && (
                <div className="map-ue-result">
                  <div>
                    {L(`${ueResult.actors} aktör kuruldu: ${ueResult.level}`, `${ueResult.actors} actors built: ${ueResult.level}`, `已构建 ${ueResult.actors} 个 Actor：${ueResult.level}`)}
                    {' · '}
                    {ueResult.saved ? L('seviye kaydedildi', 'level saved', '关卡已保存') : L('seviye kaydedilmedi', 'level not saved', '关卡未保存')}
                  </div>
                  {ueResult.notes.map((n, i) => (
                    <div key={i} className="muted small">
                      · {n}
                    </div>
                  ))}
                  {ueResult.errors.map((n, i) => (
                    <div key={i} className="error-text small">
                      · {n}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {planetDialog}
      <MapImport open={importOpen} onClose={() => setImportOpen(false)} map={map} regions={regions} onApply={applyImport} />
    </div>
  )
}
