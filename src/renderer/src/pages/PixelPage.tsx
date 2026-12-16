// SPDX-License-Identifier: AGPL-3.0-only
// Piksel Atölyesi: palet tabanlı, kare kare animasyonlu sprite düzenleyici. Kalem (pixel-perfect), silgi, doldurma,
// çizgi, dikdörtgen, dama (dithering) ve gölgelendirme fırçaları, damlalık, kaydırma, ayna; soğan kabuğu; geri al;
// kontur, kırıntı temizliği, çevirme; tuval boyutu ve piksel yoğunluğu; kare süreleri ve animasyon etiketleri;
// hareket üretici; ton rampası; yapay zekâ ile sprite ve animasyon; görselden ya da üretilenlerden pikselleştirerek
// içe aktarma; Claude ile palet; sprite sheet (PNG + Aseprite JSON), ayrı kareler ve hareketli GIF olarak dışa aktarma.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AiEngine } from '../../../shared/aiFill'
import {
  MAX_COLORS,
  MAX_FRAMES,
  MAX_MS,
  MIN_MS,
  PALETTES,
  PIXEL_MAX,
  PIXEL_MIN,
  PIXEL_SIZES,
  decodeFrame,
  encodeFrame,
  encodeGif,
  fill,
  flipX,
  frameMs,
  frameRgba,
  line,
  newPixelDoc,
  rect,
  remap,
  removeColor,
  setPx,
  sheetJson,
  sheetRgba,
  playOrder,
  shift,
  spliceTimeline
} from '../../../shared/pixel'
import { cleanOrphans, ditherPx, flipY, isLCorner, linePoints, outline, pixelizeImage, shadePx, type OutlineMode } from '../../../shared/pixelFx'
import { enPlural, L } from '../../../shared/i18n'
import type { PixelDoc, PixelTag } from '../../../shared/types'
import { forgeUrl, useStore } from '../store'
import { Icon, type IconName } from '../components/icons'
import { Empty, Modal, PageHead, confirmDialog } from '../components/overlay'
import { readEngine, saveEngine } from '../components/AiFill'
import { OpenWith } from '../components/OpenWith'
import { AiSpriteDialog, TechniqueFields, readTech, techOptions, type Technique } from './PixelAi'
import { FRAME_ROOM, MenuItem, MotionDialog, PxMenu, RampDialog, ResizeDialog, TagDialog, loadRgba } from './PixelTools'
import '../sound.css'
import '../pixel.css'
import { engineOptions } from '../needs'

type Tool = 'pencil' | 'eraser' | 'fill' | 'line' | 'rect' | 'dither' | 'shade' | 'picker' | 'move'
const TOOLS: { id: Tool; icon: IconName; label: string; key: string }[] = [
  { id: 'pencil', icon: 'edit', label: L('Kalem', 'Pencil', '铅笔'), key: 'B' },
  { id: 'eraser', icon: 'eraser', label: L('Silgi', 'Eraser', '橡皮擦'), key: 'E' },
  { id: 'fill', icon: 'bucket', label: L('Doldur', 'Fill', '填充'), key: 'G' },
  { id: 'line', icon: 'line', label: L('Çizgi', 'Line', '直线'), key: 'L' },
  { id: 'rect', icon: 'rect', label: L('Dikdörtgen (Shift: dolu)', 'Rectangle (Shift: filled)', '矩形（Shift：填充）'), key: 'R' },
  { id: 'dither', icon: 'dither', label: L('Dama fırçası: dithering deseni', 'Dither brush: checker pattern', '抖动笔刷：棋盘格图案'), key: 'D' },
  {
    id: 'shade',
    icon: 'shade',
    label: L(
      'Gölgelendirme: sol tık paletteki sonraki renge, sağ tık öncekine geçirir',
      'Shading: left click moves to the next palette color, right click to the previous',
      '明暗：左键切换到调色板中的下一种颜色，右键切换到上一种'
    ),
    key: 'S'
  },
  { id: 'picker', icon: 'dropper', label: L('Damlalık', 'Picker', '吸管'), key: 'I' },
  { id: 'move', icon: 'move', label: L('Kaydır', 'Move', '移动'), key: 'M' }
]

interface Snap {
  frames: Uint8Array[]
  palette: string[]
  cur: number
  w: number
  h: number
  durations?: number[]
  tags?: PixelTag[]
}

type Pt = { x: number; y: number }

let lastOpen = ''

export default function PixelPage() {
  const { jobs, toast, project } = useStore()
  const [docs, setDocs] = useState<PixelDoc[] | null>(null)
  const [meta, setMeta] = useState<PixelDoc | null>(null)
  const frames = useRef<Uint8Array[]>([])
  const [cur, setCur] = useState(0)
  const [tick, setTick] = useState(0)
  const [tool, setTool] = useState<Tool>('pencil')
  const [color, setColor] = useState(1)
  const [mirror, setMirror] = useState(false)
  const [grid, setGrid] = useState(true)
  const [onion, setOnion] = useState(false)
  const [zoomPref, setZoomPref] = useState<number | 'fit'>('fit')
  const [playing, setPlaying] = useState(true)
  const [newOpen, setNewOpen] = useState(false)
  /** Yeni sprite penceresi bir asset'ten açıldıysa: adı ve boyutu dolu gelir */
  const [preset, setPreset] = useState<SpritePreset | null>(null)
  const openNew = (p: SpritePreset | null) => {
    setPreset(p)
    setNewOpen(true)
  }
  // Asset listesindeki piksel işleri (sprite, tileset): boş ekranda tek tıkla başlanır
  const listed = (project?.assets ?? []).filter((a) => a.kind === 'sprite' || a.kind === 'tileset').slice(0, 8)
  const [importOpen, setImportOpen] = useState(false)
  const [palOpen, setPalOpen] = useState(false)
  const [aiOpen, setAiOpen] = useState<'new' | 'animate' | null>(null)
  const [resizeOpen, setResizeOpen] = useState(false)
  const [motionOpen, setMotionOpen] = useState(false)
  const [rampOpen, setRampOpen] = useState(false)
  const [tagEdit, setTagEdit] = useState<{ tag: PixelTag | null; index: number } | null>(null)
  const [playTag, setPlayTag] = useState('')
  const [perfect, setPerfect] = useState(() => localStorage.getItem('forge.px.perfect') !== '0')
  const [allFrames, setAllFrames] = useState(false)
  const undo = useRef<Snap[]>([])
  const redo = useRef<Snap[]>([])
  const bump = () => setTick((t) => t + 1)

  // ---- belgeler
  const open = useCallback((d: PixelDoc) => {
    frames.current = d.frames.map((f) => decodeFrame(f, d.w * d.h, d.palette.length))
    undo.current = []
    redo.current = []
    setMeta(d)
    setCur(0)
    setColor(Math.min(2, d.palette.length))
    lastOpen = d.id
    bump()
  }, [])
  useEffect(() => {
    window.forge.pixel
      .list()
      .then((list) => {
        setDocs(list)
        const d = list.find((x) => x.id === lastOpen) ?? list[0]
        if (d) open(d)
      })
      .catch((e: Error) => toast(e.message, 'error'))
  }, [open, toast])

  // ---- kaydetme (değişiklikten 700 ms sonra)
  const dirty = useRef(false)
  const metaRef = useRef(meta)
  useEffect(() => {
    metaRef.current = meta
  }, [meta])
  const flush = useCallback(async () => {
    const m = metaRef.current
    if (!dirty.current || !m) return
    dirty.current = false
    try {
      const saved = await window.forge.pixel.save({ ...m, frames: frames.current.map(encodeFrame) })
      setDocs((list) => (list ? [saved, ...list.filter((x) => x.id !== saved.id)] : [saved]))
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }, [toast])
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const touch = useCallback(() => {
    dirty.current = true
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => void flush(), 700)
  }, [flush])
  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
      void flush()
    },
    [flush]
  )
  const setMetaSave = (patch: Partial<PixelDoc>) => {
    setMeta((m) => (m ? { ...m, ...patch } : m))
    touch()
  }

  useEffect(() => localStorage.setItem('forge.px.perfect', perfect ? '1' : '0'), [perfect])

  // ---- geri al
  const snap = (): Snap => ({ frames: [...frames.current], palette: meta!.palette, cur, w: meta!.w, h: meta!.h, durations: meta!.durations, tags: meta!.tags })
  const pushUndo = () => {
    undo.current.push(snap())
    if (undo.current.length > 80) undo.current.shift()
    redo.current = []
  }
  const restore = (s: Snap) => {
    frames.current = s.frames
    setMeta((m) => (m ? { ...m, palette: s.palette, w: s.w, h: s.h, durations: s.durations, tags: s.tags } : m))
    setCur(Math.min(s.cur, s.frames.length - 1))
    touch()
    bump()
  }
  const doUndo = () => {
    const s = undo.current.pop()
    if (!s || !meta) return
    redo.current.push(snap())
    restore(s)
  }
  const doRedo = () => {
    const s = redo.current.pop()
    if (!s || !meta) return
    undo.current.push(snap())
    restore(s)
  }
  /** Kare yapısını ya da paleti değiştiren işlem */
  const structural = (fn: () => void) => {
    pushUndo()
    fn()
    touch()
    bump()
  }
  /** Kare ekler/siler; süreler ve etiket aralıkları birlikte kayar (structural içinde çağrılır) */
  const spliceFrames = (at: number, remove: number, insert: Uint8Array[], ms: number[] = []) => {
    const m = meta!
    const tl = spliceTimeline({ n: frames.current.length, durations: m.durations, tags: m.tags }, at, remove, insert.length, ms)
    const a = [...frames.current]
    a.splice(at, remove, ...insert)
    frames.current = a
    setMeta((x) => (x ? { ...x, durations: tl.durations, tags: tl.tags } : x))
  }
  const swapFrames = (i: number, j: number) => {
    const a = [...frames.current]
    ;[a[i], a[j]] = [a[j], a[i]]
    frames.current = a
    const d = meta!.durations
    if (d) {
      const nd = [...d]
      ;[nd[i], nd[j]] = [nd[j], nd[i]]
      setMeta((x) => (x ? { ...x, durations: nd } : x))
    }
  }
  /** Seçili kareye (ya da Tüm kareler açıksa hepsine) bir dönüşüm uygular */
  const applyFrames = (fn: (f: Uint8Array) => Uint8Array) =>
    structural(() => {
      frames.current = frames.current.map((f, i) => (allFrames || i === cur ? fn(f) : f))
    })

  // ---- tuval
  const area = useRef<HTMLDivElement>(null)
  const cv = useRef<HTMLCanvasElement>(null)
  const [areaSize, setAreaSize] = useState({ w: 600, h: 480 })
  useEffect(() => {
    const el = area.current
    if (!el) return
    const ro = new ResizeObserver(() => setAreaSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [meta?.id])
  const fitZoom = meta ? Math.max(1, Math.floor(Math.min((areaSize.w - 32) / meta.w, (areaSize.h - 32) / meta.h))) : 8
  const zoom = zoomPref === 'fit' ? fitZoom : zoomPref
  const hover = useRef<{ x: number; y: number } | null>(null)

  const draw = useCallback(() => {
    const c = cv.current
    if (!c || !meta) return
    const { w, h, palette } = meta
    const W = w * zoom
    const H = h * zoom
    const dpr = window.devicePixelRatio || 1
    if (c.width !== Math.round(W * dpr)) c.width = Math.round(W * dpr)
    if (c.height !== Math.round(H * dpr)) c.height = Math.round(H * dpr)
    c.style.width = `${W}px`
    c.style.height = `${H}px`
    const g = c.getContext('2d')!
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, W, H)
    g.imageSmoothingEnabled = false
    const tmp = document.createElement('canvas')
    tmp.width = w
    tmp.height = h
    const tg = tmp.getContext('2d')!
    const put = (data: Uint8Array, alpha: number) => {
      tg.putImageData(new ImageData(frameRgba(data, w, h, palette) as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0)
      g.globalAlpha = alpha
      g.drawImage(tmp, 0, 0, W, H)
      g.globalAlpha = 1
    }
    if (onion && cur > 0) put(frames.current[cur - 1], 0.3)
    if (onion && cur < frames.current.length - 1) put(frames.current[cur + 1], 0.14)
    if (frames.current[cur]) put(frames.current[cur], 1)
    if (grid && zoom >= 6) {
      g.strokeStyle = 'rgba(255,255,255,0.07)'
      g.lineWidth = 1
      g.beginPath()
      for (let x = 1; x < w; x++) {
        g.moveTo(x * zoom + 0.5, 0)
        g.lineTo(x * zoom + 0.5, H)
      }
      for (let y = 1; y < h; y++) {
        g.moveTo(0, y * zoom + 0.5)
        g.lineTo(W, y * zoom + 0.5)
      }
      g.stroke()
    }
    if (mirror) {
      g.strokeStyle = 'rgba(255,106,43,0.55)'
      g.setLineDash([4, 4])
      g.beginPath()
      g.moveTo(W / 2, 0)
      g.lineTo(W / 2, H)
      g.stroke()
      g.setLineDash([])
    }
    const hv = hover.current
    if (hv) {
      g.strokeStyle = 'rgba(255,255,255,0.85)'
      g.strokeRect(hv.x * zoom + 0.5, hv.y * zoom + 0.5, zoom - 1, zoom - 1)
      if (mirror) g.strokeRect((w - 1 - hv.x) * zoom + 0.5, hv.y * zoom + 0.5, zoom - 1, zoom - 1)
    }
  }, [meta, zoom, onion, grid, mirror, cur])
  useEffect(() => draw(), [draw, tick])

  const at = (e: { clientX: number; clientY: number }) => {
    const r = cv.current!.getBoundingClientRect()
    return { x: Math.floor((e.clientX - r.left) / zoom), y: Math.floor((e.clientY - r.top) / zoom) }
  }
  const stroke = useRef<{ tool: Tool; v: number; dir: 1 | -1; start: Pt; last: Pt; base: Uint8Array; filled: boolean; pts: Pt[] } | null>(null)
  const raf = useRef(0)
  const redraw = () => {
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(draw)
  }

  /** Serbest fırça noktası: kalem, silgi, dama, gölge. Pixel-perfect açıksa "L" köşelerini geri alır. */
  const paint = (s: NonNullable<typeof stroke.current>, data: Uint8Array, p: Pt) => {
    if (!meta) return
    const c = { w: meta.w, h: meta.h, data }
    if (s.tool === 'dither') ditherPx(c, p.x, p.y, s.v, mirror)
    else if (s.tool === 'shade') shadePx(c, s.base, p.x, p.y, s.dir, meta.palette.length, mirror)
    else setPx(c, p.x, p.y, s.v, mirror)
    if (!perfect || (s.tool !== 'pencil' && s.tool !== 'eraser')) return
    s.pts.push(p)
    const n = s.pts.length
    if (n < 3 || !isLCorner(s.pts[n - 3], s.pts[n - 2], s.pts[n - 1])) return
    const b = s.pts[n - 2]
    for (const x of mirror ? [b.x, meta.w - 1 - b.x] : [b.x]) if (x >= 0 && x < meta.w && b.y >= 0 && b.y < meta.h) data[b.y * meta.w + x] = s.base[b.y * meta.w + x]
    s.pts.splice(n - 2, 1)
  }
  const freehand = (t: Tool) => t === 'pencil' || t === 'eraser' || t === 'dither' || t === 'shade'

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!meta || e.button === 1) return
    e.preventDefault()
    const p = at(e)
    const erase = e.button === 2
    const t: Tool = erase && (tool === 'pencil' || tool === 'line' || tool === 'rect' || tool === 'fill') ? (tool === 'pencil' ? 'eraser' : tool) : tool
    const v = (erase && t !== 'shade') || t === 'eraser' ? 0 : color
    if (t === 'picker') {
      const k = frames.current[cur][p.y * meta.w + p.x]
      if (k) setColor(k)
      return
    }
    pushUndo()
    frames.current = [...frames.current]
    frames.current[cur] = frames.current[cur].slice()
    const data = frames.current[cur]
    const c = { w: meta.w, h: meta.h, data }
    if (t === 'fill') {
      fill(c, p.x, p.y, v)
      if (mirror) fill(c, meta.w - 1 - p.x, p.y, v)
      touch()
      bump()
      return
    }
    stroke.current = { tool: t, v, dir: erase ? -1 : 1, start: p, last: p, base: data.slice(), filled: e.shiftKey, pts: [] }
    if (freehand(t)) paint(stroke.current, data, p)
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* sentetik olay */
    }
    redraw()
  }
  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!meta) return
    const p = at(e)
    hover.current = p.x >= 0 && p.y >= 0 && p.x < meta.w && p.y < meta.h ? p : null
    const s = stroke.current
    if (s) {
      const data = frames.current[cur]
      const c = { w: meta.w, h: meta.h, data }
      if (freehand(s.tool)) {
        if (p.x !== s.last.x || p.y !== s.last.y) for (const q of linePoints(s.last.x, s.last.y, p.x, p.y).slice(1)) paint(s, data, q)
      } else if (s.tool === 'line' || s.tool === 'rect') {
        data.set(s.base)
        if (s.tool === 'line') line(c, s.start.x, s.start.y, p.x, p.y, s.v, mirror)
        else rect(c, s.start.x, s.start.y, p.x, p.y, s.v, s.filled || e.shiftKey, mirror)
      } else if (s.tool === 'move') data.set(shift(s.base, meta.w, meta.h, p.x - s.start.x, p.y - s.start.y))
      s.last = p
    }
    redraw()
  }
  const onUp = () => {
    const s = stroke.current
    if (!s || !meta) return
    stroke.current = null
    if ((s.tool === 'line' || s.tool === 'rect') && s.start.x === s.last.x && s.start.y === s.last.y) setPx({ w: meta.w, h: meta.h, data: frames.current[cur] }, s.start.x, s.start.y, s.v, mirror)
    touch()
    bump()
  }

  // ---- klavye
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined)
  keys.current = (e) => {
    const el = e.target as HTMLElement
    if (!meta || el.closest?.('input, textarea, select, [contenteditable]') || document.querySelector('.ov')) return
    const k = e.key.toLowerCase()
    if (e.ctrlKey && k === 'z') {
      e.preventDefault()
      if (e.shiftKey) doRedo()
      else doUndo()
      return
    }
    if (e.ctrlKey && k === 'y') {
      e.preventDefault()
      doRedo()
      return
    }
    if (e.ctrlKey || e.altKey) return
    const t = TOOLS.find((x) => x.key.toLowerCase() === k)
    if (t) setTool(t.id)
    else if (k === 'x') setMirror((m) => !m)
    else if (k === 'p') setPerfect((v) => !v)
    else if (k === ',') setCur((c) => Math.max(0, c - 1))
    else if (k === '.') setCur((c) => Math.min(frames.current.length - 1, c + 1))
    else if (e.code === 'Space') {
      e.preventDefault()
      setPlaying((p) => !p)
    } else return
    bump()
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => keys.current(e)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])

  // ---- belge işlemleri
  const create = async (d: PixelDoc) => {
    await flush()
    const saved = await window.forge.pixel.save(d)
    setDocs((list) => [saved, ...(list ?? [])])
    open(saved)
  }
  const switchTo = async (id: string) => {
    await flush()
    const d = docs?.find((x) => x.id === id)
    if (d) open(d)
  }

  if (docs === null) return <div className="page pixel" />

  const head = (
    <PageHead
      icon={<Icon name="pixel" size={22} />}
      title={L('Piksel Atölyesi', 'Pixel Studio', '像素画')}
      lead={
        meta
          ? `${meta.name} · ${meta.w}×${meta.h} · ${L(`${frames.current.length} kare`, `${frames.current.length} ${enPlural(frames.current.length, 'frame')}`, `${frames.current.length} 帧`)} · ${L(`${meta.palette.length} renk`, `${meta.palette.length} colors`, `${meta.palette.length} 种颜色`)}`
          : L('Kare kare piksel sanatı', 'Frame-by-frame pixel art', '逐帧像素画')
      }
      info={L(
        'Palet tabanlı sprite ve animasyon çizin. Belgeler proje klasöründe pixel/ altında saklanır ve her değişiklikte kendiliğinden kaydedilir. Dışa aktarma sprites/<ad>/ altına sprite sheet (PNG ve Aseprite uyumlu JSON), istenirse ayrı kareler ve hareketli GIF yazar.',
        'Draw palette-based sprites and animations. Documents are kept under pixel/ in the project folder and saved automatically on every change. Export writes a sprite sheet (PNG and Aseprite-style JSON) under sprites/<name>/, plus separate frames and an animated GIF if you want them.',
        '用调色板绘制精灵图和动画。文档保存在项目文件夹的 pixel/ 下，每次更改都会自动保存。导出会在 sprites/<name>/ 下写出精灵图集（PNG 和 Aseprite 兼容的 JSON），还可以按需输出单独的帧和动态 GIF。'
      )}
    >
      {docs.length > 0 && meta && (
        <div className="px-docs">
          <select value={meta.id} onChange={(e) => void switchTo(e.target.value)}>
            {docs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} · {d.w}×{d.h}
              </option>
            ))}
          </select>
          <button className="btn ghost" onClick={() => openNew(null)}>
            <Icon name="plus" size={14} /> {L('Yeni', 'New', '新建')}
          </button>
          <button className="btn ghost" title={L('Kopyasını oluştur', 'Duplicate', '复制')} onClick={() => void create(newPixelDocFrom(meta, frames.current))}>
            <Icon name="copy" size={14} />
          </button>
          <button
            className="btn ghost"
            title={L('Sil', 'Delete', '删除')}
            onClick={async () => {
              if (
                !(await confirmDialog({
                  title: L(`"${meta.name}" silinsin mi?`, `Delete "${meta.name}"?`, `删除“${meta.name}”？`),
                  message: L(
                    'Belge pixel/.trash klasörüne taşınır; dışa aktarılmış dosyalar kalır.',
                    'The document moves to pixel/.trash; exported files stay.',
                    '文档会移到 pixel/.trash；已导出的文件会保留。'
                  ),
                  danger: true,
                  ok: L('Sil', 'Delete', '删除')
                }))
              )
                return
              dirty.current = false
              await window.forge.pixel.remove(meta.id)
              const rest = docs.filter((d) => d.id !== meta.id)
              setDocs(rest)
              if (rest[0]) open(rest[0])
              else setMeta(null)
            }}
          >
            <Icon name="trash" size={14} />
          </button>
        </div>
      )}
    </PageHead>
  )

  if (!meta)
    return (
      <div className="page pixel">
        {head}
        <Empty
          icon={<Icon name="pixel" size={30} />}
          title={L('İlk sprite’ınızı çizin', 'Draw your first sprite', '绘制你的第一个精灵图')}
          text={L(
            'Bir boyut ve palet seçin; kalem, doldurma ve ayna ile çizin, kareler ekleyip canlandırın, sprite sheet ya da GIF olarak dışa aktarın.',
            'Pick a size and a palette; draw with the pencil, fill and mirror, add frames to animate, export a sprite sheet or a GIF.',
            '选择尺寸和调色板，用铅笔、填充和镜像绘制，添加帧让画面动起来，最后导出精灵图集或 GIF。'
          )}
        >
          <button className="btn primary" onClick={() => openNew(null)}>
            <Icon name="plus" size={14} /> {L('Yeni sprite', 'New sprite', '新建精灵图')}
          </button>
          {listed.length > 0 && (
            <div className="px-listed">
              <span className="muted small">{L('Asset listenden başla:', 'Start from your asset list:', '从你的资产列表开始：')}</span>
              <div className="px-listed-row">
                {listed.map((a) => (
                  <button key={a.id} className="chip soft" title={a.description} onClick={() => openNew(presetOf(a))}>
                    {a.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </Empty>
        <NewDialog key={preset?.name ?? ''} preset={preset} open={newOpen} onClose={() => setNewOpen(false)} onCreate={(d) => void create(d)} />
      </div>
    )

  const pal = meta.palette
  const n = frames.current.length
  const playTagObj = meta.tags?.find((t) => t.name === playTag) ?? null
  const tagRows = packTags(meta.tags)
  const totalMs = (playTagObj ? Array.from({ length: playTagObj.to - playTagObj.from + 1 }, (_, i) => playTagObj.from + i) : frames.current.map((_, i) => i)).reduce(
    (a, i) => a + frameMs(meta.durations, i, meta.fps),
    0
  )

  return (
    <div className="page pixel">
      {head}
      <div className="px">
        <div className="px-tools">
          {TOOLS.map((t) => (
            <button key={t.id} className={`px-tool ${tool === t.id ? 'on' : ''}`} title={`${t.label} (${t.key})`} onClick={() => setTool(t.id)}>
              <Icon name={t.icon} size={17} />
            </button>
          ))}
          <span className="px-sep" />
          <button className={`px-tool ${mirror ? 'on' : ''}`} title={L('Ayna (X)', 'Mirror (X)', '镜像（X）')} onClick={() => setMirror((m) => !m)}>
            <Icon name="mirror" size={17} />
          </button>
          <button
            className={`px-tool ${onion ? 'on' : ''}`}
            title={L('Soğan kabuğu: önceki kare soluk', 'Onion skin: previous frame faded', '洋葱皮：上一帧淡化显示')}
            onClick={() => setOnion((o) => !o)}
          >
            <Icon name="onion" size={17} />
          </button>
          <button className={`px-tool ${grid ? 'on' : ''}`} title={L('Izgara', 'Grid', '网格')} onClick={() => setGrid((g) => !g)}>
            <Icon name="grid" size={17} />
          </button>
          <button
            className={`px-tool ${perfect ? 'on' : ''}`}
            title={L(
              'Pixel-perfect kalem (P): serbest çizgilerdeki çift köşeleri siler',
              'Pixel-perfect pencil (P): removes doubled corners in freehand lines',
              '像素完美铅笔（P）：去除手绘线条中重复的拐角'
            )}
            onClick={() => setPerfect((v) => !v)}
          >
            <Icon name="perfect" size={17} />
          </button>
          <span className="px-sep" />
          <button className="px-tool" title={L('Geri al (Ctrl+Z)', 'Undo (Ctrl+Z)', '撤销（Ctrl+Z）')} disabled={!undo.current.length} onClick={doUndo}>
            <Icon name="undo" size={17} />
          </button>
          <button className="px-tool" title={L('Yinele (Ctrl+Y)', 'Redo (Ctrl+Y)', '重做（Ctrl+Y）')} disabled={!redo.current.length} onClick={doRedo}>
            <Icon name="redo" size={17} />
          </button>
        </div>

        <section className="px-center">
          <div className="px-bar">
            <input className="px-name" value={meta.name} onChange={(e) => setMetaSave({ name: e.target.value.slice(0, 80) })} />
            <span className="grow" />
            <div className="seg px-zoom">
              <button onClick={() => setZoomPref(Math.max(1, zoom - (zoom > 8 ? 2 : 1)))}>−</button>
              <button className={zoomPref === 'fit' ? 'on' : ''} onClick={() => setZoomPref('fit')}>
                {zoom}×
              </button>
              <button onClick={() => setZoomPref(Math.min(48, zoom + (zoom >= 8 ? 2 : 1)))}>+</button>
            </div>
            <button className="btn ghost" title={L('Tuval boyutu ve piksel yoğunluğu', 'Canvas size and pixel density', '画布尺寸和像素密度')} onClick={() => setResizeOpen(true)}>
              <Icon name="expand" size={14} /> {L('Tuval', 'Canvas', '画布')}
            </button>
            <PxMenu icon="sliders" label={L('Teknikler', 'Techniques', '技巧')} title={L('Piksel sanatı teknikleri', 'Pixel art techniques', '像素画技巧')}>
              {(close) => {
                const run = (fn: (f: Uint8Array) => Uint8Array) => {
                  applyFrames(fn)
                  close()
                }
                const ol = (mode: OutlineMode) => run((f) => outline(f, meta.w, meta.h, color, mode))
                return (
                  <>
                    <MenuItem
                      icon="rect"
                      label={L('Dış kontur', 'Outer outline', '外轮廓')}
                      hint={L('Seçili renkle, 4 yön (temiz köşeler)', 'Selected color, 4 directions (clean corners)', '用所选颜色，4 个方向（边角干净）')}
                      onClick={() => ol('outer4')}
                    />
                    <MenuItem
                      icon="rect"
                      label={L('Kalın dış kontur', 'Thick outer outline', '粗外轮廓')}
                      hint={L('Seçili renkle, 8 yön (çaprazlar dahil)', 'Selected color, 8 directions (diagonals too)', '用所选颜色，8 个方向（含斜向）')}
                      onClick={() => ol('outer8')}
                    />
                    <MenuItem
                      icon="rect"
                      label={L('İç kontur', 'Inner outline', '内轮廓')}
                      hint={L('Kenardaki pikseller seçili renge döner', 'Edge pixels turn the selected color', '边缘像素变为所选颜色')}
                      onClick={() => ol('inner')}
                    />
                    <MenuItem
                      icon="eraser"
                      label={L('Kırıntıları temizle', 'Clean stray pixels', '清除杂散像素')}
                      hint={L('Etrafı tek renk olan tek pikselleri siler', 'Removes single pixels surrounded by one color', '删除周围全是同一种颜色的单个像素')}
                      onClick={() => run((f) => cleanOrphans(f, meta.w, meta.h))}
                    />
                    <MenuItem icon="mirror" label={L('Yatay çevir', 'Flip horizontally', '水平翻转')} onClick={() => run((f) => flipX(f, meta.w, meta.h))} />
                    <MenuItem icon="mirror" label={L('Dikey çevir', 'Flip vertically', '垂直翻转')} onClick={() => run((f) => flipY(f, meta.w, meta.h))} />
                    <label className="lm-check px-mi-check">
                      <input type="checkbox" checked={allFrames} onChange={(e) => setAllFrames(e.target.checked)} />{' '}
                      {L(`Bütün karelere uygula (${n})`, `Apply to every frame (${n})`, `应用到每一帧（${n}）`)}
                    </label>
                  </>
                )
              }}
            </PxMenu>
            <button
              className="btn ghost"
              title={L('Seçili kareden animasyon kareleri üret', 'Generate animation frames from the selected frame', '从所选帧生成动画帧')}
              onClick={() => setMotionOpen(true)}
            >
              <Icon name="anim" size={14} /> {L('Hareket', 'Motion', '动作')}
            </button>
            <button className="btn ghost" title={L('Görselden pikselleştirerek içe aktar', 'Import from an image by pixelizing it', '导入图像并像素化')} onClick={() => setImportOpen(true)}>
              <Icon name="image" size={14} /> {L('Görselden', 'From image', '从图像导入')}
            </button>
          </div>
          <div ref={area} className="px-area" onContextMenu={(e) => e.preventDefault()}>
            <canvas
              ref={cv}
              className={`px-canvas t-${tool}`}
              style={{ backgroundSize: `${Math.max(8, zoom * 2)}px ${Math.max(8, zoom * 2)}px`, ['--half' as string]: `${Math.max(4, zoom)}px` }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerLeave={() => {
                hover.current = null
                redraw()
              }}
            />
          </div>
          <div className="px-frames">
            <div className="px-strip">
              <div className="px-timeline" style={{ gridTemplateColumns: `repeat(${n + 1}, 58px)` }}>
                {(meta.tags ?? []).map((t, i) => (
                  <button
                    key={`${t.name}-${i}`}
                    type="button"
                    className={`px-tag c${i % 6} ${playTag === t.name ? 'on' : ''}`}
                    style={{ gridColumn: `${t.from + 1} / ${t.to + 2}`, gridRow: tagRows.rows[i] + 1 }}
                    title={L(
                      `${t.name}: ${t.from + 1}–${t.to + 1}. kareler · düzenlemek için tıklayın`,
                      `${t.name}: frames ${t.from + 1}–${t.to + 1} · click to edit`,
                      `${t.name}：第 ${t.from + 1}–${t.to + 1} 帧 · 点击编辑`
                    )}
                    onClick={() => setTagEdit({ tag: t, index: i })}
                  >
                    <span>{t.name}</span>
                    {t.dir !== 'forward' && <small>{t.dir === 'pingpong' ? '⇄' : '←'}</small>}
                  </button>
                ))}
                {frames.current.map((f, i) => (
                  <button key={i} className={`px-frame ${i === cur ? 'on' : ''}`} style={{ gridRow: tagRows.count + 1 }} onClick={() => setCur(i)}>
                    <FrameThumb data={f} w={meta.w} h={meta.h} pal={pal} ver={i === cur ? tick : 0} />
                    <small>{i + 1}</small>
                    {meta.durations?.[i] ? <em>{meta.durations[i]}</em> : null}
                  </button>
                ))}
                <button
                  className="px-frame add"
                  style={{ gridRow: tagRows.count + 1 }}
                  disabled={n >= MAX_FRAMES}
                  title={L('Boş kare ekle', 'Add a blank frame', '添加空白帧')}
                  onClick={() =>
                    structural(() => {
                      spliceFrames(cur + 1, 0, [new Uint8Array(meta.w * meta.h)])
                      setCur(cur + 1)
                    })
                  }
                >
                  <Icon name="plus" size={16} />
                </button>
              </div>
            </div>
            <div className="px-frame-ops">
              <label className="px-ms" title={L('Bu karenin süresi; boş bırakılırsa FPS’e uyar', 'How long this frame shows; left empty it follows the FPS', '该帧的显示时长；留空则跟随 FPS')}>
                <input
                  type="number"
                  min={MIN_MS}
                  max={MAX_MS}
                  step={10}
                  value={meta.durations?.[cur] || ''}
                  placeholder={String(frameMs(undefined, cur, meta.fps))}
                  onChange={(e) => {
                    const v = Number(e.target.value)
                    const d = Array.from({ length: n }, (_, i) => meta.durations?.[i] ?? 0)
                    d[cur] = v > 0 ? Math.min(MAX_MS, Math.max(MIN_MS, Math.round(v))) : 0
                    setMetaSave({ durations: d.some((x) => x > 0) ? d : undefined })
                  }}
                />
                ms
              </label>
              <button
                className="btn ghost"
                title={L('Animasyon etiketi ekle (idle, walk…)', 'Add an animation tag (idle, walk…)', '添加动画标签（idle、walk…）')}
                onClick={() => setTagEdit({ tag: null, index: -1 })}
              >
                <Icon name="list" size={14} />
              </button>
              <button
                className="btn ghost"
                disabled={n >= MAX_FRAMES}
                title={L('Kareyi çoğalt', 'Duplicate the frame', '复制该帧')}
                onClick={() =>
                  structural(() => {
                    spliceFrames(cur + 1, 0, [frames.current[cur].slice()], [meta.durations?.[cur] ?? 0])
                    setCur(cur + 1)
                  })
                }
              >
                <Icon name="copy" size={14} />
              </button>
              <button
                className="btn ghost"
                disabled={cur === 0}
                title={L('Sola taşı', 'Move left', '向左移动')}
                onClick={() =>
                  structural(() => {
                    swapFrames(cur - 1, cur)
                    setCur(cur - 1)
                  })
                }
              >
                ‹
              </button>
              <button
                className="btn ghost"
                disabled={cur >= n - 1}
                title={L('Sağa taşı', 'Move right', '向右移动')}
                onClick={() =>
                  structural(() => {
                    swapFrames(cur, cur + 1)
                    setCur(cur + 1)
                  })
                }
              >
                ›
              </button>
              <button
                className="btn ghost"
                disabled={n <= 1}
                title={L('Kareyi sil', 'Delete the frame', '删除该帧')}
                onClick={() =>
                  structural(() => {
                    spliceFrames(cur, 1, [])
                    setCur(Math.max(0, cur - 1))
                  })
                }
              >
                <Icon name="trash" size={14} />
              </button>
            </div>
          </div>
        </section>

        <aside className="px-side">
          <div className="px-card px-ai-card">
            <h4>{L('Yapay zekâ', 'AI')}</h4>
            <button className="btn ai-fill-btn px-ai" onClick={() => setAiOpen('new')}>
              <Icon name="wand" size={14} /> {L('Tariften sprite', 'Sprite from a description', '根据描述生成精灵图')}
            </button>
            <button className="btn ghost px-ai" disabled={!frames.current[cur]?.some((v) => v) || n >= MAX_FRAMES} onClick={() => setAiOpen('animate')}>
              <Icon name="anim" size={14} /> {L('Bu kareyi canlandır', 'Animate this frame', '让这一帧动起来')}
            </button>
            <button className="btn ghost px-ai" onClick={() => setPalOpen(true)}>
              <Icon name="sliders" size={14} /> {L('Yapay zekâ ile palet', 'Palette with AI', '用 AI 生成调色板')}
            </button>
          </div>

          <div className="px-card">
            <h4>
              {L('Palet', 'Palette', '调色板')} <span>{pal.length}</span>
            </h4>
            <div className="px-pal">
              {pal.map((c, i) => (
                <label
                  key={i}
                  className={`px-sw ${color === i + 1 ? 'on' : ''}`}
                  style={{ background: c }}
                  title={`${c} · ${L('çift tık: değiştir', 'double-click: edit', '双击：编辑')}`}
                  onClick={() => setColor(i + 1)}
                >
                  <input
                    type="color"
                    value={c}
                    tabIndex={-1}
                    onClick={(e) => {
                      if (e.detail < 2) e.preventDefault()
                    }}
                    onChange={(e) => {
                      const v = e.target.value
                      setMeta((m) => (m ? { ...m, palette: m.palette.map((x, j) => (j === i ? v : x)) } : m))
                      touch()
                      bump()
                    }}
                  />
                </label>
              ))}
              {pal.length < MAX_COLORS && (
                <label className="px-sw add" title={L('Renk ekle', 'Add a color', '添加颜色')}>
                  <Icon name="plus" size={12} />
                  <input
                    type="color"
                    defaultValue="#ffffff"
                    onChange={(e) => {
                      const v = e.target.value
                      structural(() => setMeta((m) => (m ? { ...m, palette: [...m.palette, v] } : m)))
                      setColor(pal.length + 1)
                    }}
                  />
                </label>
              )}
            </div>
            <div className="px-pal-ops">
              <select
                value=""
                onChange={(e) => {
                  const p = PALETTES.find((x) => x.id === e.target.value)
                  if (!p) return
                  structural(() => {
                    frames.current = frames.current.map((f) => remap(f, pal, p.colors))
                    setMeta((m) => (m ? { ...m, palette: [...p.colors] } : m))
                    setColor(Math.min(color, p.colors.length))
                  })
                }}
              >
                <option value="">{L('Hazır palet…', 'Preset palette…', '预设调色板…')}</option>
                {PALETTES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.colors.length})
                  </option>
                ))}
              </select>
              <button
                className="lm-x"
                disabled={pal.length >= MAX_COLORS}
                title={L('Seçili renkten ton kaydırmalı rampa', 'Hue-shifted ramp from the selected color', '从所选颜色生成色相偏移的色阶')}
                onClick={() => setRampOpen(true)}
              >
                <Icon name="sliders" size={12} />
              </button>
              <button
                className="lm-x"
                disabled={pal.length <= 1}
                title={L(
                  'Seçili rengi sil (o renkli pikseller en yakın renge geçer)',
                  'Remove the selected color (its pixels move to the nearest color)',
                  '移除所选颜色（其像素会映射到最接近的颜色）'
                )}
                onClick={() =>
                  structural(() => {
                    let p2 = pal
                    frames.current = frames.current.map((f) => {
                      const r = removeColor(f, pal, color - 1)
                      p2 = r.palette
                      return r.data
                    })
                    setMeta((m) => (m ? { ...m, palette: p2 } : m))
                    setColor(Math.max(1, Math.min(color, p2.length)))
                  })
                }
              >
                <Icon name="trash" size={12} />
              </button>
            </div>
          </div>

          <div className="px-card">
            <h4>
              {L('Önizleme', 'Preview', '预览')}
              <button className="sb-play" onClick={() => setPlaying((p) => !p)} title={L('Oynat / durdur (Boşluk)', 'Play / pause (Space)', '播放 / 暂停（空格）')}>
                <Icon name={playing ? 'pause' : 'play'} size={10} />
              </button>
            </h4>
            <Preview frames={frames.current} cur={cur} w={meta.w} h={meta.h} pal={pal} fps={meta.fps} durations={meta.durations} tag={playTagObj} playing={playing} tick={tick} />
            {(meta.tags?.length ?? 0) > 0 && (
              <label className="px-exp-row">
                {L('Oynat', 'Play', '播放')}
                <select value={playTagObj?.name ?? ''} onChange={(e) => setPlayTag(e.target.value)}>
                  <option value="">{L(`Bütün kareler (${n})`, `Every frame (${n})`, `每一帧（${n}）`)}</option>
                  {meta.tags!.map((t, i) => (
                    <option key={i} value={t.name}>
                      {t.name} · {t.from + 1}–{t.to + 1}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="px-fps" title={L('Süresi ayrıca verilmemiş karelerin hızı', 'Speed of frames without their own duration', '没有单独设置时长的帧的播放速度')}>
              FPS
              <input type="range" min={1} max={30} value={meta.fps} onChange={(e) => setMetaSave({ fps: Number(e.target.value) })} />
              <b>{meta.fps}</b>
            </label>
            <span className="px-dim">{L(`Toplam ${(totalMs / 1000).toFixed(2)} sn`, `Total ${(totalMs / 1000).toFixed(2)} s`, `总时长 ${(totalMs / 1000).toFixed(2)} 秒`)}</span>
          </div>

          <ExportCard doc={meta} frames={frames.current} />
        </aside>
      </div>

      <NewDialog key={preset?.name ?? ''} preset={preset} open={newOpen} onClose={() => setNewOpen(false)} onCreate={(d) => void create(d)} />
      <ImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        jobs={jobs}
        doc={meta}
        onImport={(data, palette, asNew) =>
          structural(() => {
            if (palette !== pal) {
              frames.current = frames.current.map((f) => remap(f, pal, palette))
              setMeta((m) => (m ? { ...m, palette } : m))
            }
            if (asNew && n < MAX_FRAMES) {
              spliceFrames(cur + 1, 0, [data])
              setCur(cur + 1)
            } else frames.current = frames.current.map((f, i) => (i === cur ? data : f))
          })
        }
      />
      <AiSpriteDialog
        open={aiOpen !== null}
        start={aiOpen ?? 'new'}
        onClose={() => setAiOpen(null)}
        doc={meta}
        frame={frames.current[cur] ?? null}
        room={FRAME_ROOM(n)}
        onNew={(d) => void create(d)}
        onAdd={(list, tagName, replaceFirst) =>
          structural(() => {
            const at = replaceFirst ? cur : cur + 1
            const fit = list.slice(0, FRAME_ROOM(n) + (replaceFirst ? 1 : 0))
            const tl = spliceTimeline({ n, durations: meta.durations, tags: meta.tags }, at, replaceFirst ? 1 : 0, fit.length)
            const a = [...frames.current]
            a.splice(at, replaceFirst ? 1 : 0, ...fit)
            frames.current = a
            const tags = tagName ? [...(tl.tags ?? []), { name: uniqueTag(tagName, tl.tags), from: at, to: at + fit.length - 1, dir: 'forward' as const }] : tl.tags
            setMeta((m) => (m ? { ...m, durations: tl.durations, tags } : m))
            setCur(at)
            if (tagName) setPlayTag(uniqueTag(tagName, tl.tags))
          })
        }
      />
      <ResizeDialog
        open={resizeOpen}
        onClose={() => setResizeOpen(false)}
        w={meta.w}
        h={meta.h}
        frame={frames.current[cur]}
        palette={pal}
        onApply={(nw, nh, map) =>
          structural(() => {
            frames.current = frames.current.map(map)
            setMeta((m) => (m ? { ...m, w: nw, h: nh } : m))
          })
        }
      />
      <MotionDialog
        open={motionOpen}
        onClose={() => setMotionOpen(false)}
        frame={frames.current[cur]}
        w={meta.w}
        h={meta.h}
        palette={pal}
        color={color}
        fps={meta.fps}
        room={FRAME_ROOM(n)}
        onApply={(list, tagName) =>
          structural(() => {
            const tl = spliceTimeline({ n, durations: meta.durations, tags: meta.tags }, cur + 1, 0, list.length)
            const a = [...frames.current]
            a.splice(cur + 1, 0, ...list)
            frames.current = a
            const name = tagName ? uniqueTag(tagName, tl.tags) : ''
            const tags = name ? [...(tl.tags ?? []), { name, from: cur, to: cur + list.length, dir: 'forward' as const }] : tl.tags
            setMeta((m) => (m ? { ...m, durations: tl.durations, tags } : m))
            if (name) setPlayTag(name)
          })
        }
      />
      <RampDialog
        open={rampOpen}
        onClose={() => setRampOpen(false)}
        base={pal[color - 1] ?? '#808080'}
        room={MAX_COLORS - pal.length}
        onApply={(colors) =>
          structural(() => {
            setMeta((m) => (m ? { ...m, palette: [...m.palette, ...colors].slice(0, MAX_COLORS) } : m))
          })
        }
      />
      <TagDialog
        open={tagEdit !== null}
        onClose={() => setTagEdit(null)}
        n={n}
        cur={cur}
        tag={tagEdit?.tag ?? null}
        onSave={(t) =>
          structural(() => {
            const list = [...(meta.tags ?? [])]
            const others = list.filter((_, i) => i !== tagEdit?.index)
            const named = { ...t, name: uniqueTag(t.name, others) }
            if (tagEdit && tagEdit.index >= 0) list[tagEdit.index] = named
            else list.push(named)
            setMeta((m) => (m ? { ...m, tags: list } : m))
            setPlayTag(named.name)
          })
        }
        onDelete={
          tagEdit?.tag
            ? () =>
                structural(() => {
                  const list = (meta.tags ?? []).filter((_, i) => i !== tagEdit.index)
                  setMeta((m) => (m ? { ...m, tags: list.length ? list : undefined } : m))
                })
            : undefined
        }
      />
      <PaletteDialog
        open={palOpen}
        onClose={() => setPalOpen(false)}
        onApply={(colors) =>
          structural(() => {
            frames.current = frames.current.map((f) => remap(f, pal, colors))
            setMeta((m) => (m ? { ...m, palette: colors } : m))
            setColor(Math.min(color, colors.length))
          })
        }
      />
    </div>
  )
}

function newPixelDocFrom(d: PixelDoc, frames: Uint8Array[]): PixelDoc {
  const copy = newPixelDoc(`${d.name} ${L('kopya', 'copy', '副本')}`, d.w, d.h, d.palette)
  return { ...copy, fps: d.fps, frames: frames.map(encodeFrame), durations: d.durations, tags: d.tags }
}

/** Etiket çubuklarını satırlara yerleştirir: çakışmayanlar aynı satırı paylaşır */
function packTags(tags: PixelTag[] | undefined): { rows: number[]; count: number } {
  const ends: number[] = []
  const rows = (tags ?? []).map((t) => {
    let r = ends.findIndex((end) => end < t.from)
    if (r < 0) r = ends.length
    ends[r] = t.to
    return r
  })
  return { rows, count: ends.length }
}

/** Aynı adlı etiket varsa sonuna numara ekler (walk, walk 2…) */
function uniqueTag(name: string, tags: PixelTag[] | undefined): string {
  const taken = new Set((tags ?? []).map((t) => t.name))
  if (!taken.has(name)) return name
  for (let i = 2; ; i++) if (!taken.has(`${name} ${i}`)) return `${name} ${i}`
}

const FrameThumb = memo(function FrameThumb(props: { data: Uint8Array; w: number; h: number; pal: string[]; ver: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    c.width = props.w
    c.height = props.h
    c.getContext('2d')!.putImageData(new ImageData(frameRgba(props.data, props.w, props.h, props.pal) as Uint8ClampedArray<ArrayBuffer>, props.w, props.h), 0, 0)
  }, [props.data, props.w, props.h, props.pal, props.ver])
  return <canvas ref={ref} />
})

function Preview(props: { frames: Uint8Array[]; cur: number; w: number; h: number; pal: string[]; fps: number; durations?: number[]; tag: PixelTag | null; playing: boolean; tick: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const scale = Math.max(1, Math.floor(160 / Math.max(props.w, props.h)))
  const data = useRef(props)
  useEffect(() => {
    data.current = props
  })
  useEffect(() => {
    const c = ref.current!
    const g = c.getContext('2d')!
    const show = (i: number) => {
      const p = data.current
      const f = p.frames[i % p.frames.length]
      if (!f) return
      g.clearRect(0, 0, c.width, c.height)
      g.putImageData(new ImageData(frameRgba(f, p.w, p.h, p.pal, scale) as Uint8ClampedArray<ArrayBuffer>, p.w * scale, p.h * scale), 0, 0)
    }
    if (!props.playing) {
      show(props.cur)
      return
    }
    // Kare süreleri ve etiket yönü (ileri, geri, git-gel) gözetilir
    const order = playOrder(props.frames.length, props.tag)
    let k = 0
    let t: ReturnType<typeof setTimeout>
    const step = () => {
      const i = order[k % order.length]
      show(i)
      k++
      t = setTimeout(step, frameMs(data.current.durations, i, data.current.fps))
    }
    step()
    return () => clearTimeout(t)
  }, [props.playing, props.fps, props.cur, props.tick, scale, props.frames.length, props.tag])
  return <canvas ref={ref} className="px-preview" width={props.w * scale} height={props.h * scale} />
}

function ExportCard(props: { doc: PixelDoc; frames: Uint8Array[] }) {
  const { toast } = useStore()
  const [scale, setScale] = useState(() => Number(localStorage.getItem('forge.px.scale')) || 4)
  const [gridLayout, setGridLayout] = useState(() => localStorage.getItem('forge.px.grid') === '1')
  const [separate, setSeparate] = useState(() => localStorage.getItem('forge.px.sep') === '1')
  const [gif, setGif] = useState(() => localStorage.getItem('forge.px.gif') !== '0')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ folder: string; files: string[] } | null>(null)
  useEffect(() => {
    localStorage.setItem('forge.px.scale', String(scale))
    localStorage.setItem('forge.px.grid', gridLayout ? '1' : '0')
    localStorage.setItem('forge.px.sep', separate ? '1' : '0')
    localStorage.setItem('forge.px.gif', gif ? '1' : '0')
  }, [scale, gridLayout, separate, gif])
  const png = async (rgba: Uint8ClampedArray, w: number, h: number) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    c.getContext('2d')!.putImageData(new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0)
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'))
    return new Uint8Array(await b!.arrayBuffer())
  }
  const go = async () => {
    setBusy(true)
    try {
      const d = props.doc
      const base = (d.name.trim() || 'Sprite').replace(/\s+/g, '_')
      const { layout, rgba } = sheetRgba(props.frames, d, scale, gridLayout)
      const files: { part: string; bytes: Uint8Array }[] = [
        { part: 'sheet.png', bytes: await png(rgba, layout.width, layout.height) },
        { part: 'sheet.json', bytes: new TextEncoder().encode(JSON.stringify(sheetJson(d.name, `${base}_sheet.png`, layout, d.fps, scale, d.durations, d.tags), null, 2)) }
      ]
      if (separate)
        for (let i = 0; i < props.frames.length; i++)
          files.push({ part: `f${String(i).padStart(2, '0')}.png`, bytes: await png(frameRgba(props.frames[i], d.w, d.h, d.palette, scale), d.w * scale, d.h * scale) })
      if (gif) files.push({ part: 'anim.gif', bytes: encodeGif(props.frames, d.w, d.h, d.palette, d.fps, scale, d.durations) })
      const r = await window.forge.pixel.export(d.name, files)
      setDone(r)
      toast(
        L(
          `${files.length} dosya yazıldı: sprites/${r.folder.split(/[\\/]/).pop()}`,
          `${files.length} files written: sprites/${r.folder.split(/[\\/]/).pop()}`,
          `已写入 ${files.length} 个文件：sprites/${r.folder.split(/[\\/]/).pop()}`
        ),
        'ok'
      )
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="px-card">
      <h4>{L('Dışa aktar', 'Export', '导出')}</h4>
      <div className="px-exp">
        <label>
          {L('Ölçek', 'Scale', '缩放')}
          <select value={scale} onChange={(e) => setScale(Number(e.target.value))}>
            {[1, 2, 3, 4, 6, 8, 12, 16]
              .filter((s) => s <= 4 || Math.max(props.doc.w, props.doc.h) * s <= 2048)
              .map((s) => (
                <option key={s} value={s}>
                  {s}× ({props.doc.w * s}×{props.doc.h * s})
                </option>
              ))}
          </select>
        </label>
        <label>
          {L('Düzen', 'Layout', '布局')}
          <select value={gridLayout ? 'grid' : 'strip'} onChange={(e) => setGridLayout(e.target.value === 'grid')}>
            <option value="strip">{L('Tek sıra', 'One row', '单行')}</option>
            <option value="grid">{L('Izgara', 'Grid', '网格')}</option>
          </select>
        </label>
        <label className="lm-check">
          <input type="checkbox" checked={gif} onChange={(e) => setGif(e.target.checked)} /> {L('Hareketli GIF', 'Animated GIF', '动态 GIF')}
        </label>
        <label className="lm-check">
          <input type="checkbox" checked={separate} onChange={(e) => setSeparate(e.target.checked)} /> {L('Kareler ayrı PNG', 'Frames as separate PNGs', '每帧单独导出为 PNG')}
        </label>
      </div>
      <button className="btn primary px-go" disabled={busy} onClick={() => void go()}>
        {busy ? <span className="spinner" /> : <Icon name="download" size={14} />} {L('Sprite sheet yaz', 'Write sprite sheet', '导出精灵图集')}
      </button>
      {done && (
        <div className="px-done">
          <button className="btn ghost" onClick={() => void window.forge.texture.show(done.files[0]).catch((e: Error) => toast(e.message, 'error'))}>
            <Icon name="folder" size={14} /> {L('Klasörde göster', 'Show in folder', '在文件夹中显示')}
          </button>
          <OpenWith file={done.files[0]} compact />
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------

/** Yaygın sprite boyutları: kare döşeme ve karakterler, uzun karakterler, geniş nesneler */
const SIZE_PRESETS: [number, number][] = [...PIXEL_SIZES.map((s) => [s, s] as [number, number]), [256, 256], [16, 24], [24, 32], [32, 48], [32, 16], [64, 32]]

function densityHint(w: number, h: number): string {
  const m = Math.max(w, h)
  if (m <= 16) return L('8-bit: kalın siluet, az ayrıntı', '8-bit: bold silhouette, little detail', '8 位：轮廓醒目，细节较少')
  if (m <= 32) return L('16-bit: göz, toka gibi tek piksel ayrıntılar', '16-bit: single-pixel details like eyes and buckles', '16 位：眼睛、搭扣等单像素细节')
  if (m <= 64) return L('Ayrıntılı: malzeme başına 3–4 ton', 'Detailed: 3–4 tones per material', '精细：每种材质 3–4 个色阶')
  return L('HD piksel: çizim gibi, emek ister', 'HD pixel: illustration-like, takes work', 'HD 像素：接近插画，需要下功夫')
}

interface SpritePreset {
  name: string
  w: number
  h: number
}

/** Asset'ten sprite ayarı: adı ve adındaki / boyutundaki / açıklamasındaki "32×32" (yoksa 32; tileset karosu 16) */
function presetOf(a: { kind: string; name: string; size?: string; description?: string }): SpritePreset {
  const m = /(\d{1,3})\s*[×x*]\s*(\d{1,3})/i.exec(`${a.name} ${a.size ?? ''} ${a.description ?? ''}`)
  const fit = (n: number) => Math.min(PIXEL_MAX, Math.max(PIXEL_MIN, n))
  const d = a.kind === 'tileset' ? 16 : 32
  const name = a.name.replace(/\s*\(\s*\d{1,3}\s*[×x*]\s*\d{1,3}\s*\)\s*/i, ' ').trim() || a.name
  return m ? { name, w: fit(Number(m[1])), h: fit(Number(m[2])) } : { name, w: d, h: d }
}

function NewDialog(props: { open: boolean; preset?: SpritePreset | null; onClose: () => void; onCreate: (d: PixelDoc) => void }) {
  const [name, setName] = useState(props.preset?.name ?? L('Kahraman', 'Hero', '英雄'))
  const [size, setSize] = useState(props.preset?.w ?? 32)
  const [h, setH] = useState(props.preset?.h ?? 32)
  const [pal, setPal] = useState('endesga32')
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={L('Yeni sprite', 'New sprite', '新建精灵图')}
      icon={<Icon name="pixel" size={18} />}
      size="sm"
      footer={
        <>
          <span className="grow" />
          <button className="btn ghost" onClick={props.onClose}>
            {L('Vazgeç', 'Cancel', '取消')}
          </button>
          <button
            className="btn primary"
            onClick={() => {
              props.onCreate(newPixelDoc(name.trim() || 'Sprite', Math.round(size) || 32, Math.round(h) || 32, PALETTES.find((p) => p.id === pal)!.colors))
              props.onClose()
            }}
          >
            {L('Oluştur', 'Create', '创建')}
          </button>
        </>
      }
    >
      <div className="gen px-new">
        <label>
          {L('Ad', 'Name', '名称')}
          <input className="input" value={name} autoFocus onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          {L('Boyut (piksel sayısı)', 'Size (pixel count)', '尺寸（像素数）')}
          <div className="chip-row">
            {SIZE_PRESETS.map(([w, hh]) => (
              <button
                key={`${w}x${hh}`}
                type="button"
                className={`chip soft ${size === w && h === hh ? 'on' : ''}`}
                onClick={() => {
                  setSize(w)
                  setH(hh)
                }}
              >
                {w}×{hh}
              </button>
            ))}
          </div>
        </label>
        <div className="px-rs-wh">
          <label>
            {L('Genişlik', 'Width', '宽度')}
            <input className="input" type="number" min={PIXEL_MIN} max={PIXEL_MAX} value={size} onChange={(e) => setSize(Number(e.target.value))} />
          </label>
          <span>×</span>
          <label>
            {L('Yükseklik', 'Height', '高度')}
            <input className="input" type="number" min={PIXEL_MIN} max={PIXEL_MAX} value={h} onChange={(e) => setH(Number(e.target.value))} />
          </label>
          <span className="px-dim">{densityHint(size, h)}</span>
        </div>
        <label>
          {L('Palet', 'Palette', '调色板')}
          <div className="px-pal-pick">
            {PALETTES.map((p) => (
              <button key={p.id} type="button" className={pal === p.id ? 'on' : ''} onClick={() => setPal(p.id)}>
                <span>
                  {p.colors.slice(0, 16).map((c) => (
                    <i key={c} style={{ background: c }} />
                  ))}
                </span>
                {p.name}
              </button>
            ))}
          </div>
        </label>
      </div>
    </Modal>
  )
}

function imageArtifacts(jobs: ReturnType<typeof useStore>['jobs']): string[] {
  const out: string[] = []
  for (const j of jobs) {
    for (const n of Object.values(j.nodes ?? {}))
      for (const a of Object.values(n.outputs ?? {})) if (a && a.kind === 'image') for (const f of a.files) if (/\.(png|jpe?g|webp)$/i.test(f) && !out.includes(f)) out.push(f)
    if (out.length >= 40) break
  }
  return out.slice(0, 40)
}

function ImportDialog(props: {
  open: boolean
  onClose: () => void
  jobs: ReturnType<typeof useStore>['jobs']
  doc: PixelDoc
  onImport: (data: Uint8Array, palette: string[], asNew: boolean) => void
}) {
  const { toast } = useStore()
  const files = useMemo(() => (props.open ? imageArtifacts(props.jobs) : []), [props.open, props.jobs])
  const [mode, setMode] = useState<'keep' | 'new'>('keep')
  const [colors, setColors] = useState(16)
  const [asNew, setAsNew] = useState(true)
  const [busy, setBusy] = useState(false)
  const [tech, setTech] = useState<Technique>(() => ({ ...readTech(), knockout: false, clean: false }))
  const load = async (file: string) => {
    setBusy(true)
    try {
      const src = await loadRgba(file)
      const r = pixelizeImage(src, techOptions(tech, props.doc.w, props.doc.h, mode === 'new' ? undefined : props.doc.palette, colors))
      props.onImport(r.data, mode === 'new' ? r.palette : props.doc.palette, asNew)
      props.onClose()
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={L('Görselden içe aktar', 'Import from an image', '从图像导入')}
      sub={L(
        `Görsel ${props.doc.w}×${props.doc.h} boyutuna sığdırılır ve palete indirgenir; sonra elle düzeltebilirsiniz.`,
        `The image is fitted to ${props.doc.w}×${props.doc.h} and reduced to the palette; then you can touch it up by hand.`,
        `图像会适配到 ${props.doc.w}×${props.doc.h} 并归并到调色板颜色；之后可以手动修饰。`
      )}
      icon={<Icon name="image" size={18} />}
      size="md"
      footer={
        <>
          {busy && <span className="spinner" />}
          <span className="grow" />
          <button className="btn ghost" onClick={props.onClose}>
            {L('Vazgeç', 'Cancel', '取消')}
          </button>
          <button
            className="btn primary"
            disabled={busy}
            onClick={async () => {
              const [f] = await window.forge.pickFiles([{ name: L('Görsel', 'Image', '图像'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }])
              if (f) void load(f)
            }}
          >
            <Icon name="folder" size={14} /> {L('Bilgisayardan seç…', 'Choose a file…', '选择文件…')}
          </button>
        </>
      }
    >
      <div className="gen">
        <div className="px-imp-opts">
          <div className="seg">
            <button className={mode === 'keep' ? 'on' : ''} onClick={() => setMode('keep')}>
              {L('Mevcut paleti kullan', 'Use the current palette', '使用当前调色板')}
            </button>
            <button className={mode === 'new' ? 'on' : ''} onClick={() => setMode('new')}>
              {L('Görselin renklerinden palet', 'Palette from the image', '从图像提取调色板')}
            </button>
          </div>
          {mode === 'new' && (
            <select value={colors} onChange={(e) => setColors(Number(e.target.value))}>
              {[4, 8, 12, 16, 24, 32].map((c) => (
                <option key={c} value={c}>
                  {c} {L('renk', 'colors', '种颜色')}
                </option>
              ))}
            </select>
          )}
          <label className="lm-check">
            <input type="checkbox" checked={asNew} onChange={(e) => setAsNew(e.target.checked)} /> {L('Yeni kare olarak ekle', 'Add as a new frame', '作为新帧添加')}
          </label>
        </div>
        <TechniqueFields value={tech} onChange={setTech} />
        <h5 className="px-imp-h">{L('Projede üretilen görseller', 'Images made in the project', '项目中生成的图像')}</h5>
        {files.length ? (
          <div className="px-imp-grid">
            {files.map((f) => (
              <button key={f} disabled={busy} title={f.split(/[\\/]/).pop()} onClick={() => void load(f)}>
                <img src={forgeUrl(f)} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        ) : (
          <p className="fx-tip">
            {L(
              'Henüz üretilmiş bir görsel yok. Bilgisayarınızdan bir dosya seçebilirsiniz.',
              'No generated images yet. You can choose a file from your computer.',
              '还没有生成的图像。可以从电脑上选择文件。'
            )}
          </p>
        )}
      </div>
    </Modal>
  )
}

const PAL_EXAMPLES = [
  L('Çölde gün batımı: kum, turuncu gökyüzü, mor gölgeler', 'Desert sunset: sand, orange sky, purple shadows', '沙漠日落：沙子、橙色天空、紫色阴影'),
  L('Karanlık zindan, meşale ışığı', 'Dark dungeon by torchlight', '火把照亮的黑暗地牢'),
  L('Sevimli orman: yeşiller, mantar kırmızısı', 'Cute forest: greens and mushroom red', '可爱森林：绿色与蘑菇红'),
  L('Neon siberpunk şehir', 'Neon cyberpunk city', '霓虹赛博朋克城市')
]

function PaletteDialog(props: { open: boolean; onClose: () => void; onApply: (colors: string[]) => void }) {
  const { project, toast } = useStore()
  const [text, setText] = useState('')
  const [count, setCount] = useState(16)
  const [engine, setEngine] = useState<AiEngine>(readEngine)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [res, setRes] = useState<{ name: string; colors: string[]; note: string } | null>(null)
  const go = async () => {
    setBusy(true)
    setError('')
    try {
      const r = await window.forge.pixel.palette({ project: project!, engine, prompt: text, count })
      setRes(r)
      if (r.usd) toast(`$${r.usd.toFixed(3)}`, 'info')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={L('Yapay zekâ ile palet', 'Palette with AI', '用 AI 生成调色板')}
      sub={L(
        'Sahneyi ya da havayı anlatın; Claude kontur, gölge ve parlaklık geçişleri olan bir piksel paleti kurar. Uygulayınca mevcut pikseller en yakın yeni renge geçer.',
        'Describe the scene or mood; Claude builds a pixel palette with outline, shade and highlight ramps. When applied, existing pixels move to the nearest new color.',
        '描述场景或氛围；Claude 会构建一套像素调色板，包含轮廓、阴影和高光的色阶。应用后，现有像素会映射到最接近的新颜色。'
      )}
      icon={<Icon name="wand" size={18} />}
      size="md"
      footer={
        <>
          <label className="ai-engine" title={L('Yapay zekâ motoru', 'AI engine', 'AI 引擎')}>
            <Icon name="bolt" size={13} />
            <select
              value={engine}
              onChange={(e) => {
                setEngine(e.target.value as AiEngine)
                saveEngine(e.target.value as AiEngine)
              }}
            >
              {engineOptions().map((e) => (
                <option key={e.value} value={e.value}>
                  {e.label}
                </option>
              ))}
            </select>
          </label>
          <span className="grow" />
          <button className="btn ghost" disabled={busy || !text.trim()} onClick={() => void go()}>
            {busy ? <span className="spinner" /> : <Icon name="wand" size={14} />} {res ? L('Yeniden dene', 'Try again', '重试') : L('Üret', 'Make it', '生成')}
          </button>
          <button
            className="btn primary"
            disabled={!res}
            onClick={() => {
              props.onApply(res!.colors)
              props.onClose()
            }}
          >
            {L('Uygula', 'Apply', '应用')}
          </button>
        </>
      }
    >
      <div className="gen">
        <textarea
          className="input"
          rows={2}
          autoFocus
          value={text}
          placeholder={L('Hangi sahne, hangi hava?', 'Which scene, which mood?', '什么场景，什么氛围？')}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="chip-row">
          {PAL_EXAMPLES.map((x) => (
            <button key={x} type="button" className="chip soft ai-example" onClick={() => setText(x)}>
              {x}
            </button>
          ))}
        </div>
        <label className="lm-inline">
          {L('Renk sayısı', 'Colors', '颜色数量')}
          <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
            {[4, 8, 12, 16, 24, 32].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        {error && <div className="ai-error">{error}</div>}
        {res && (
          <div className="px-ai-res">
            <b>{res.name}</b>
            <div className="px-ai-sw">
              {res.colors.map((c, i) => (
                <i key={i} style={{ background: c }} title={c} />
              ))}
            </div>
            <p className="ai-note">{res.note}</p>
          </div>
        )}
      </div>
    </Modal>
  )
}
