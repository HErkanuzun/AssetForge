// SPDX-License-Identifier: AGPL-3.0-only
// Piksel Atölyesi: palet tabanlı, kare kare animasyonlu sprite düzenleyici. Kalem, silgi, doldurma, çizgi,
// dikdörtgen, damlalık, kaydırma, ayna; soğan kabuğu; geri al; görselden ya da üretilenlerden içe aktarma; Claude ile
// palet; sprite sheet (PNG + Aseprite JSON), ayrı kareler ve hareketli GIF olarak sprites/ altına dışa aktarma.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AiEngine } from '../../../shared/aiFill'
import {
  MAX_COLORS,
  MAX_FRAMES,
  PALETTES,
  PIXEL_SIZES,
  decodeFrame,
  encodeFrame,
  encodeGif,
  fill,
  flipX,
  frameRgba,
  line,
  newPixelDoc,
  paletteFrom,
  quantize,
  rect,
  remap,
  removeColor,
  setPx,
  sheetJson,
  sheetRgba,
  shift
} from '../../../shared/pixel'
import { L } from '../../../shared/i18n'
import type { PixelDoc } from '../../../shared/types'
import { forgeUrl, useStore } from '../store'
import { Icon, type IconName } from '../components/icons'
import { Empty, Modal, PageHead, confirmDialog } from '../components/overlay'
import { AI_ENGINES, readEngine, saveEngine } from '../components/AiFill'
import { OpenWith } from '../components/OpenWith'
import '../sound.css'
import '../pixel.css'

type Tool = 'pencil' | 'eraser' | 'fill' | 'line' | 'rect' | 'picker' | 'move'
const TOOLS: { id: Tool; icon: IconName; label: string; key: string }[] = [
  { id: 'pencil', icon: 'edit', label: L('Kalem', 'Pencil'), key: 'B' },
  { id: 'eraser', icon: 'eraser', label: L('Silgi', 'Eraser'), key: 'E' },
  { id: 'fill', icon: 'bucket', label: L('Doldur', 'Fill'), key: 'G' },
  { id: 'line', icon: 'line', label: L('Çizgi', 'Line'), key: 'L' },
  { id: 'rect', icon: 'rect', label: L('Dikdörtgen (Shift: dolu)', 'Rectangle (Shift: filled)'), key: 'R' },
  { id: 'picker', icon: 'dropper', label: L('Damlalık', 'Picker'), key: 'I' },
  { id: 'move', icon: 'move', label: L('Kaydır', 'Move'), key: 'M' }
]

interface Snap {
  frames: Uint8Array[]
  palette: string[]
  cur: number
}

let lastOpen = ''

export default function PixelPage() {
  const { jobs, toast } = useStore()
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
  const [importOpen, setImportOpen] = useState(false)
  const [palOpen, setPalOpen] = useState(false)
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

  // ---- geri al
  const snap = (): Snap => ({ frames: [...frames.current], palette: meta!.palette, cur })
  const pushUndo = () => {
    undo.current.push(snap())
    if (undo.current.length > 80) undo.current.shift()
    redo.current = []
  }
  const restore = (s: Snap) => {
    frames.current = s.frames
    setMeta((m) => (m ? { ...m, palette: s.palette } : m))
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
    if (onion && cur > 0) put(frames.current[cur - 1], 0.28)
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
  const stroke = useRef<{ tool: Tool; v: number; start: { x: number; y: number }; last: { x: number; y: number }; base: Uint8Array; filled: boolean } | null>(null)
  const raf = useRef(0)
  const redraw = () => {
    cancelAnimationFrame(raf.current)
    raf.current = requestAnimationFrame(draw)
  }

  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!meta || e.button === 1) return
    e.preventDefault()
    const p = at(e)
    const erase = e.button === 2
    const t: Tool = erase && (tool === 'pencil' || tool === 'line' || tool === 'rect' || tool === 'fill') ? (tool === 'pencil' ? 'eraser' : tool) : tool
    const v = erase || t === 'eraser' ? 0 : color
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
    if (t === 'pencil' || t === 'eraser') setPx(c, p.x, p.y, v, mirror)
    stroke.current = { tool: t, v, start: p, last: p, base: data.slice(), filled: e.shiftKey }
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
      if (s.tool === 'pencil' || s.tool === 'eraser') line(c, s.last.x, s.last.y, p.x, p.y, s.v, mirror)
      else if (s.tool === 'line' || s.tool === 'rect') {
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
      title={L('Piksel Atölyesi', 'Pixel Studio')}
      lead={
        meta
          ? `${meta.name} · ${meta.w}×${meta.h} · ${L(`${frames.current.length} kare`, `${frames.current.length} frames`)} · ${L(`${meta.palette.length} renk`, `${meta.palette.length} colors`)}`
          : L('Kare kare piksel sanatı', 'Frame-by-frame pixel art')
      }
      info={L(
        'Palet tabanlı sprite ve animasyon çizin. Belgeler proje klasöründe pixel/ altında saklanır ve her değişiklikte kendiliğinden kaydedilir. Dışa aktarma sprites/<ad>/ altına sprite sheet (PNG ve Aseprite uyumlu JSON), istenirse ayrı kareler ve hareketli GIF yazar.',
        'Draw palette-based sprites and animations. Documents are kept under pixel/ in the project folder and saved automatically on every change. Export writes a sprite sheet (PNG and Aseprite-style JSON) under sprites/<name>/, plus separate frames and an animated GIF if you want them.'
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
          <button className="btn ghost" onClick={() => setNewOpen(true)}>
            <Icon name="plus" size={14} /> {L('Yeni', 'New')}
          </button>
          <button className="btn ghost" title={L('Kopyasını oluştur', 'Duplicate')} onClick={() => void create(newPixelDocFrom(meta, frames.current))}>
            <Icon name="copy" size={14} />
          </button>
          <button
            className="btn ghost"
            title={L('Sil', 'Delete')}
            onClick={async () => {
              if (
                !(await confirmDialog({
                  title: L(`"${meta.name}" silinsin mi?`, `Delete "${meta.name}"?`),
                  message: L('Belge pixel/.trash klasörüne taşınır; dışa aktarılmış dosyalar kalır.', 'The document moves to pixel/.trash; exported files stay.'),
                  danger: true,
                  ok: L('Sil', 'Delete')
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
          title={L('İlk sprite’ınızı çizin', 'Draw your first sprite')}
          text={L(
            'Bir boyut ve palet seçin; kalem, doldurma ve ayna ile çizin, kareler ekleyip canlandırın, sprite sheet ya da GIF olarak dışa aktarın.',
            'Pick a size and a palette; draw with the pencil, fill and mirror, add frames to animate, export a sprite sheet or a GIF.'
          )}
        >
          <button className="btn primary" onClick={() => setNewOpen(true)}>
            <Icon name="plus" size={14} /> {L('Yeni sprite', 'New sprite')}
          </button>
        </Empty>
        <NewDialog open={newOpen} onClose={() => setNewOpen(false)} onCreate={(d) => void create(d)} />
      </div>
    )

  const pal = meta.palette
  const n = frames.current.length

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
          <button className={`px-tool ${mirror ? 'on' : ''}`} title={L('Ayna (X)', 'Mirror (X)')} onClick={() => setMirror((m) => !m)}>
            <Icon name="mirror" size={17} />
          </button>
          <button className={`px-tool ${onion ? 'on' : ''}`} title={L('Soğan kabuğu: önceki kare soluk', 'Onion skin: previous frame faded')} onClick={() => setOnion((o) => !o)}>
            <Icon name="onion" size={17} />
          </button>
          <button className={`px-tool ${grid ? 'on' : ''}`} title={L('Izgara', 'Grid')} onClick={() => setGrid((g) => !g)}>
            <Icon name="grid" size={17} />
          </button>
          <span className="px-sep" />
          <button className="px-tool" title={L('Geri al (Ctrl+Z)', 'Undo (Ctrl+Z)')} disabled={!undo.current.length} onClick={doUndo}>
            <Icon name="undo" size={17} />
          </button>
          <button className="px-tool" title={L('Yinele (Ctrl+Y)', 'Redo (Ctrl+Y)')} disabled={!redo.current.length} onClick={doRedo}>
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
            <button
              className="btn ghost"
              title={L('Kareyi yatay çevir', 'Flip the frame horizontally')}
              onClick={() =>
                structural(() => {
                  frames.current = frames.current.map((f, i) => (i === cur ? flipX(f, meta.w, meta.h) : f))
                })
              }
            >
              <Icon name="mirror" size={14} /> {L('Çevir', 'Flip')}
            </button>
            <button className="btn ghost" onClick={() => setImportOpen(true)}>
              <Icon name="image" size={14} /> {L('Görselden', 'From image')}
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
              {frames.current.map((f, i) => (
                <button key={i} className={`px-frame ${i === cur ? 'on' : ''}`} onClick={() => setCur(i)}>
                  <FrameThumb data={f} w={meta.w} h={meta.h} pal={pal} ver={i === cur ? tick : 0} />
                  <small>{i + 1}</small>
                </button>
              ))}
              <button
                className="px-frame add"
                disabled={n >= MAX_FRAMES}
                title={L('Boş kare ekle', 'Add a blank frame')}
                onClick={() =>
                  structural(() => {
                    frames.current = [...frames.current.slice(0, cur + 1), new Uint8Array(meta.w * meta.h), ...frames.current.slice(cur + 1)]
                    setCur(cur + 1)
                  })
                }
              >
                <Icon name="plus" size={16} />
              </button>
            </div>
            <div className="px-frame-ops">
              <button
                className="btn ghost"
                disabled={n >= MAX_FRAMES}
                title={L('Kareyi çoğalt', 'Duplicate the frame')}
                onClick={() =>
                  structural(() => {
                    frames.current = [...frames.current.slice(0, cur + 1), frames.current[cur].slice(), ...frames.current.slice(cur + 1)]
                    setCur(cur + 1)
                  })
                }
              >
                <Icon name="copy" size={14} />
              </button>
              <button
                className="btn ghost"
                disabled={cur === 0}
                title={L('Sola taşı', 'Move left')}
                onClick={() =>
                  structural(() => {
                    const a = [...frames.current]
                    ;[a[cur - 1], a[cur]] = [a[cur], a[cur - 1]]
                    frames.current = a
                    setCur(cur - 1)
                  })
                }
              >
                ‹
              </button>
              <button
                className="btn ghost"
                disabled={cur >= n - 1}
                title={L('Sağa taşı', 'Move right')}
                onClick={() =>
                  structural(() => {
                    const a = [...frames.current]
                    ;[a[cur + 1], a[cur]] = [a[cur], a[cur + 1]]
                    frames.current = a
                    setCur(cur + 1)
                  })
                }
              >
                ›
              </button>
              <button
                className="btn ghost"
                disabled={n <= 1}
                title={L('Kareyi sil', 'Delete the frame')}
                onClick={() =>
                  structural(() => {
                    frames.current = frames.current.filter((_, i) => i !== cur)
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
          <div className="px-card">
            <h4>
              {L('Palet', 'Palette')} <span>{pal.length}</span>
            </h4>
            <div className="px-pal">
              {pal.map((c, i) => (
                <label
                  key={i}
                  className={`px-sw ${color === i + 1 ? 'on' : ''}`}
                  style={{ background: c }}
                  title={`${c} · ${L('çift tık: değiştir', 'double-click: edit')}`}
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
                <label className="px-sw add" title={L('Renk ekle', 'Add a color')}>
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
                <option value="">{L('Hazır palet…', 'Preset palette…')}</option>
                {PALETTES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.colors.length})
                  </option>
                ))}
              </select>
              <button
                className="lm-x"
                disabled={pal.length <= 1}
                title={L('Seçili rengi sil (o renkli pikseller en yakın renge geçer)', 'Remove the selected color (its pixels move to the nearest color)')}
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
            <button className="btn ai-fill-btn px-ai" onClick={() => setPalOpen(true)}>
              <Icon name="wand" size={14} /> {L('Claude ile palet', 'Palette with Claude')}
            </button>
          </div>

          <div className="px-card">
            <h4>
              {L('Önizleme', 'Preview')}
              <button className="sb-play" onClick={() => setPlaying((p) => !p)} title={L('Oynat / durdur (Boşluk)', 'Play / pause (Space)')}>
                <Icon name={playing ? 'pause' : 'play'} size={10} />
              </button>
            </h4>
            <Preview frames={frames.current} cur={cur} w={meta.w} h={meta.h} pal={pal} fps={meta.fps} playing={playing} tick={tick} />
            <label className="px-fps">
              FPS
              <input type="range" min={1} max={24} value={meta.fps} onChange={(e) => setMetaSave({ fps: Number(e.target.value) })} />
              <b>{meta.fps}</b>
            </label>
          </div>

          <ExportCard doc={meta} frames={frames.current} />
        </aside>
      </div>

      <NewDialog open={newOpen} onClose={() => setNewOpen(false)} onCreate={(d) => void create(d)} />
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
              frames.current = [...frames.current.slice(0, cur + 1), data, ...frames.current.slice(cur + 1)]
              setCur(cur + 1)
            } else frames.current = frames.current.map((f, i) => (i === cur ? data : f))
          })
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
  const copy = newPixelDoc(`${d.name} ${L('kopya', 'copy')}`, d.w, d.h, d.palette)
  return { ...copy, fps: d.fps, frames: frames.map(encodeFrame) }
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

function Preview(props: { frames: Uint8Array[]; cur: number; w: number; h: number; pal: string[]; fps: number; playing: boolean; tick: number }) {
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
    let i = 0
    show(0)
    const t = setInterval(() => show(++i), 1000 / props.fps)
    return () => clearInterval(t)
  }, [props.playing, props.fps, props.cur, props.tick, scale, props.frames.length])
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
        { part: 'sheet.json', bytes: new TextEncoder().encode(JSON.stringify(sheetJson(d.name, `${base}_sheet.png`, layout, d.fps, scale), null, 2)) }
      ]
      if (separate)
        for (let i = 0; i < props.frames.length; i++)
          files.push({ part: `f${String(i).padStart(2, '0')}.png`, bytes: await png(frameRgba(props.frames[i], d.w, d.h, d.palette, scale), d.w * scale, d.h * scale) })
      if (gif) files.push({ part: 'anim.gif', bytes: encodeGif(props.frames, d.w, d.h, d.palette, d.fps, scale) })
      const r = await window.forge.pixel.export(d.name, files)
      setDone(r)
      toast(L(`${files.length} dosya yazıldı: sprites/${r.folder.split(/[\\/]/).pop()}`, `${files.length} files written: sprites/${r.folder.split(/[\\/]/).pop()}`), 'ok')
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="px-card">
      <h4>{L('Dışa aktar', 'Export')}</h4>
      <div className="px-exp">
        <label>
          {L('Ölçek', 'Scale')}
          <select value={scale} onChange={(e) => setScale(Number(e.target.value))}>
            {[1, 2, 4, 8].map((s) => (
              <option key={s} value={s}>
                {s}× ({props.doc.w * s}×{props.doc.h * s})
              </option>
            ))}
          </select>
        </label>
        <label>
          {L('Düzen', 'Layout')}
          <select value={gridLayout ? 'grid' : 'strip'} onChange={(e) => setGridLayout(e.target.value === 'grid')}>
            <option value="strip">{L('Tek sıra', 'One row')}</option>
            <option value="grid">{L('Izgara', 'Grid')}</option>
          </select>
        </label>
        <label className="lm-check">
          <input type="checkbox" checked={gif} onChange={(e) => setGif(e.target.checked)} /> {L('Hareketli GIF', 'Animated GIF')}
        </label>
        <label className="lm-check">
          <input type="checkbox" checked={separate} onChange={(e) => setSeparate(e.target.checked)} /> {L('Kareler ayrı PNG', 'Frames as separate PNGs')}
        </label>
      </div>
      <button className="btn primary px-go" disabled={busy} onClick={() => void go()}>
        {busy ? <span className="spinner" /> : <Icon name="download" size={14} />} {L('Sprite sheet yaz', 'Write sprite sheet')}
      </button>
      {done && (
        <div className="px-done">
          <button className="btn ghost" onClick={() => void window.forge.texture.show(done.files[0]).catch((e: Error) => toast(e.message, 'error'))}>
            <Icon name="folder" size={14} /> {L('Klasörde göster', 'Show in folder')}
          </button>
          <OpenWith file={done.files[0]} compact />
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------

function NewDialog(props: { open: boolean; onClose: () => void; onCreate: (d: PixelDoc) => void }) {
  const [name, setName] = useState(L('Kahraman', 'Hero'))
  const [size, setSize] = useState(32)
  const [h, setH] = useState(32)
  const [pal, setPal] = useState('endesga32')
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={L('Yeni sprite', 'New sprite')}
      icon={<Icon name="pixel" size={18} />}
      size="sm"
      footer={
        <>
          <span className="grow" />
          <button className="btn ghost" onClick={props.onClose}>
            {L('Vazgeç', 'Cancel')}
          </button>
          <button
            className="btn primary"
            onClick={() => {
              props.onCreate(newPixelDoc(name.trim() || 'Sprite', size, h, PALETTES.find((p) => p.id === pal)!.colors))
              props.onClose()
            }}
          >
            {L('Oluştur', 'Create')}
          </button>
        </>
      }
    >
      <div className="gen px-new">
        <label>
          {L('Ad', 'Name')}
          <input className="input" value={name} autoFocus onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          {L('Boyut', 'Size')}
          <div className="chip-row">
            {PIXEL_SIZES.map((s) => (
              <button
                key={s}
                type="button"
                className={`chip soft ${size === s && h === s ? 'on' : ''}`}
                onClick={() => {
                  setSize(s)
                  setH(s)
                }}
              >
                {s}×{s}
              </button>
            ))}
            <button
              type="button"
              className={`chip soft ${size === 32 && h === 16 ? 'on' : ''}`}
              onClick={() => {
                setSize(32)
                setH(16)
              }}
            >
              32×16
            </button>
          </div>
        </label>
        <label>
          {L('Palet', 'Palette')}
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
  const load = async (file: string) => {
    setBusy(true)
    try {
      const bytes = await window.forge.pixel.readImage(file)
      const bmp = await createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>]))
      const { w, h } = props.doc
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const g = c.getContext('2d')!
      g.imageSmoothingEnabled = true
      g.imageSmoothingQuality = 'high'
      const k = Math.min(w / bmp.width, h / bmp.height)
      const dw = Math.max(1, Math.round(bmp.width * k))
      const dh = Math.max(1, Math.round(bmp.height * k))
      g.drawImage(bmp, Math.floor((w - dw) / 2), Math.floor((h - dh) / 2), dw, dh)
      const rgba = g.getImageData(0, 0, w, h).data
      const palette = mode === 'new' ? paletteFrom(rgba, colors) : props.doc.palette
      props.onImport(quantize(rgba, palette), palette, asNew)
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
      title={L('Görselden içe aktar', 'Import from an image')}
      sub={L(
        `Görsel ${props.doc.w}×${props.doc.h} boyutuna sığdırılır ve palete indirgenir; sonra elle düzeltebilirsiniz.`,
        `The image is fitted to ${props.doc.w}×${props.doc.h} and reduced to the palette; then you can touch it up by hand.`
      )}
      icon={<Icon name="image" size={18} />}
      size="md"
      footer={
        <>
          {busy && <span className="spinner" />}
          <span className="grow" />
          <button className="btn ghost" onClick={props.onClose}>
            {L('Vazgeç', 'Cancel')}
          </button>
          <button
            className="btn primary"
            disabled={busy}
            onClick={async () => {
              const [f] = await window.forge.pickFiles([{ name: L('Görsel', 'Image'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }])
              if (f) void load(f)
            }}
          >
            <Icon name="folder" size={14} /> {L('Bilgisayardan seç…', 'Choose a file…')}
          </button>
        </>
      }
    >
      <div className="gen">
        <div className="px-imp-opts">
          <div className="seg">
            <button className={mode === 'keep' ? 'on' : ''} onClick={() => setMode('keep')}>
              {L('Mevcut paleti kullan', 'Use the current palette')}
            </button>
            <button className={mode === 'new' ? 'on' : ''} onClick={() => setMode('new')}>
              {L('Görselin renklerinden palet', 'Palette from the image')}
            </button>
          </div>
          {mode === 'new' && (
            <select value={colors} onChange={(e) => setColors(Number(e.target.value))}>
              {[4, 8, 12, 16, 24, 32].map((c) => (
                <option key={c} value={c}>
                  {c} {L('renk', 'colors')}
                </option>
              ))}
            </select>
          )}
          <label className="lm-check">
            <input type="checkbox" checked={asNew} onChange={(e) => setAsNew(e.target.checked)} /> {L('Yeni kare olarak ekle', 'Add as a new frame')}
          </label>
        </div>
        <h5 className="px-imp-h">{L('Projede üretilen görseller', 'Images made in the project')}</h5>
        {files.length ? (
          <div className="px-imp-grid">
            {files.map((f) => (
              <button key={f} disabled={busy} title={f.split(/[\\/]/).pop()} onClick={() => void load(f)}>
                <img src={forgeUrl(f)} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        ) : (
          <p className="fx-tip">{L('Henüz üretilmiş bir görsel yok. Bilgisayarınızdan bir dosya seçebilirsiniz.', 'No generated images yet. You can choose a file from your computer.')}</p>
        )}
      </div>
    </Modal>
  )
}

const PAL_EXAMPLES = [
  L('Çölde gün batımı: kum, turuncu gökyüzü, mor gölgeler', 'Desert sunset: sand, orange sky, purple shadows'),
  L('Karanlık zindan, meşale ışığı', 'Dark dungeon by torchlight'),
  L('Sevimli orman: yeşiller, mantar kırmızısı', 'Cute forest: greens and mushroom red'),
  L('Neon siberpunk şehir', 'Neon cyberpunk city')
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
      title={L('Claude ile palet', 'Palette with Claude')}
      sub={L(
        'Sahneyi ya da havayı anlatın; Claude kontur, gölge ve parlaklık geçişleri olan bir piksel paleti kurar. Uygulayınca mevcut pikseller en yakın yeni renge geçer.',
        'Describe the scene or mood; Claude builds a pixel palette with outline, shade and highlight ramps. When applied, existing pixels move to the nearest new color.'
      )}
      icon={<Icon name="wand" size={18} />}
      size="md"
      footer={
        <>
          <label className="ai-engine" title={L('Yapay zekâ motoru', 'AI engine')}>
            <Icon name="bolt" size={13} />
            <select
              value={engine}
              onChange={(e) => {
                setEngine(e.target.value as AiEngine)
                saveEngine(e.target.value as AiEngine)
              }}
            >
              {AI_ENGINES.map((e) => (
                <option key={e.value} value={e.value}>
                  {e.label}
                </option>
              ))}
            </select>
          </label>
          <span className="grow" />
          <button className="btn ghost" disabled={busy || !text.trim()} onClick={() => void go()}>
            {busy ? <span className="spinner" /> : <Icon name="wand" size={14} />} {res ? L('Yeniden dene', 'Try again') : L('Üret', 'Make it')}
          </button>
          <button
            className="btn primary"
            disabled={!res}
            onClick={() => {
              props.onApply(res!.colors)
              props.onClose()
            }}
          >
            {L('Uygula', 'Apply')}
          </button>
        </>
      }
    >
      <div className="gen">
        <textarea className="input" rows={2} autoFocus value={text} placeholder={L('Hangi sahne, hangi hava?', 'Which scene, which mood?')} onChange={(e) => setText(e.target.value)} />
        <div className="chip-row">
          {PAL_EXAMPLES.map((x) => (
            <button key={x} type="button" className="chip soft ai-example" onClick={() => setText(x)}>
              {x}
            </button>
          ))}
        </div>
        <label className="lm-inline">
          {L('Renk sayısı', 'Colors')}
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
