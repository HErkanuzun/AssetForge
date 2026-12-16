// SPDX-License-Identifier: AGPL-3.0-only
// Piksel Atölyesi yardımcı pencereleri: açılır menü, tuval boyutu ve piksel yoğunluğu, hareket üretici (nefes,
// zıplama, vuruş parlaması, renk döngüsü), ton kaydırmalı renk rampası, animasyon etiketi; küçük oynatıcı ve görsel
// okuma yardımcıları.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { L } from '../../../shared/i18n'
import { MAX_COLORS, MAX_FRAMES, PIXEL_MAX, PIXEL_MIN, TAG_DIRECTIONS, frameMs, frameRgba, hexRgb, playOrder } from '../../../shared/pixel'
import { breathe, flash, hueRamp, jump, paletteCycle, resizeCanvas, scaleIndexed, type Rgba } from '../../../shared/pixelFx'
import type { PixelTag, TagDirection } from '../../../shared/types'
import { Icon, type IconName } from '../components/icons'
import { Modal } from '../components/overlay'

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

// ---------------------------------------------------------------------------
// Açılır menü

export function PxMenu(props: { icon: IconName; label: string; title?: string; children: (close: () => void) => ReactNode }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!at) return
    const close = (e: Event) => {
      const t = e.target as Element | null
      if (!t?.closest?.('.px-menu') && !btn.current?.contains(t)) setAt(null)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAt(null)
    const off = () => setAt(null)
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('keydown', esc)
    window.addEventListener('resize', off)
    return () => {
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('keydown', esc)
      window.removeEventListener('resize', off)
    }
  }, [at])
  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`btn ghost ${at ? 'on' : ''}`}
        title={props.title}
        aria-haspopup="menu"
        aria-expanded={!!at}
        onClick={() => {
          if (at) return setAt(null)
          const r = btn.current!.getBoundingClientRect()
          setAt({ x: Math.max(8, Math.min(r.left, window.innerWidth - 300)), y: r.bottom + 6 })
        }}
      >
        <Icon name={props.icon} size={14} /> {props.label} <Icon name="chevron" size={11} className="px-caret" />
      </button>
      {at &&
        createPortal(
          <div className="px-menu" style={{ left: at.x, top: at.y }} role="menu">
            {props.children(() => setAt(null))}
          </div>,
          document.body
        )}
    </>
  )
}

export function MenuItem(props: { icon?: IconName; label: string; hint?: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" className="px-mi" role="menuitem" disabled={props.disabled} onClick={props.onClick}>
      {props.icon ? <Icon name={props.icon} size={14} /> : <span className="px-mi-ico" />}
      <span>
        <b>{props.label}</b>
        {props.hint && <small>{props.hint}</small>}
      </span>
    </button>
  )
}

// ---------------------------------------------------------------------------
// Küçük oynatıcı (pencerelerdeki önizlemeler)

export function MiniAnim(props: { frames: Uint8Array[]; w: number; h: number; palette: string[]; fps?: number; durations?: number[]; tag?: PixelTag | null; size?: number; playing?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const box = props.size ?? 160
  const scale = Math.max(1, Math.floor(box / Math.max(props.w, props.h)))
  const data = useRef(props)
  useEffect(() => {
    data.current = props
  })
  useEffect(() => {
    const c = ref.current
    if (!c || !props.frames.length) return
    const g = c.getContext('2d')!
    const show = (i: number) => {
      const p = data.current
      const f = p.frames[i]
      if (!f || f.length !== p.w * p.h) return
      g.clearRect(0, 0, c.width, c.height)
      g.putImageData(new ImageData(frameRgba(f, p.w, p.h, p.palette, scale) as Uint8ClampedArray<ArrayBuffer>, p.w * scale, p.h * scale), 0, 0)
    }
    const order = playOrder(props.frames.length, props.tag)
    if (props.playing === false || order.length < 2) {
      show(order[0] ?? 0)
      return
    }
    let k = 0
    let t: ReturnType<typeof setTimeout>
    const step = () => {
      const i = order[k % order.length]
      show(i)
      k++
      t = setTimeout(step, frameMs(data.current.durations, i, data.current.fps ?? 8))
    }
    step()
    return () => clearTimeout(t)
  }, [props.frames, props.w, props.h, props.palette, props.playing, props.tag, scale])
  return <canvas ref={ref} className="px-preview" width={props.w * scale} height={props.h * scale} />
}

// ---------------------------------------------------------------------------
// Görsel okuma

/** Dosyayı RGBA'ya çevirir; uzun kenar en çok `max` piksel (büyük yapay zekâ görselleri için) */
export async function loadRgba(file: string, max = 1024): Promise<Rgba> {
  const bytes = await window.forge.pixel.readImage(file)
  const bmp = await createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>]))
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const w = Math.max(1, Math.round(bmp.width * k))
  const h = Math.max(1, Math.round(bmp.height * k))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  g.imageSmoothingEnabled = k < 1
  g.imageSmoothingQuality = 'high'
  g.drawImage(bmp, 0, 0, w, h)
  return { w, h, data: g.getImageData(0, 0, w, h).data }
}

// ---------------------------------------------------------------------------
// Tuval boyutu ve piksel yoğunluğu

const ANCHORS: [number, number][] = [
  [0, 0],
  [0.5, 0],
  [1, 0],
  [0, 0.5],
  [0.5, 0.5],
  [1, 0.5],
  [0, 1],
  [0.5, 1],
  [1, 1]
]

export function ResizeDialog(props: {
  open: boolean
  onClose: () => void
  w: number
  h: number
  frame: Uint8Array
  palette: string[]
  onApply: (nw: number, nh: number, map: (f: Uint8Array) => Uint8Array) => void
}) {
  const [mode, setMode] = useState<'canvas' | 'scale'>('scale')
  const [nw, setNw] = useState(props.w)
  const [nh, setNh] = useState(props.h)
  const [lock, setLock] = useState(true)
  const [anchor, setAnchor] = useState(4)
  useEffect(() => {
    if (!props.open) return
    setNw(props.w)
    setNh(props.h)
  }, [props.open, props.w, props.h])
  const W = clamp(Math.round(nw) || props.w, PIXEL_MIN, PIXEL_MAX)
  const H = clamp(Math.round(nh) || props.h, PIXEL_MIN, PIXEL_MAX)
  const [ax, ay] = ANCHORS[anchor]
  const map = (f: Uint8Array) => (mode === 'scale' ? scaleIndexed(f, props.w, props.h, W, H) : resizeCanvas(f, props.w, props.h, W, H, ax, ay))
  const preview = useMemo(
    () => (props.open ? [mode === 'scale' ? scaleIndexed(props.frame, props.w, props.h, W, H) : resizeCanvas(props.frame, props.w, props.h, W, H, ax, ay)] : []),
    [props.open, props.frame, props.w, props.h, mode, W, H, ax, ay]
  )
  const setW = (v: number) => {
    setNw(v)
    if (lock && mode === 'scale') setNh(Math.round((v * props.h) / props.w))
  }
  const setH = (v: number) => {
    setNh(v)
    if (lock && mode === 'scale') setNw(Math.round((v * props.w) / props.h))
  }
  const factor = (k: number) => {
    setNw(clamp(Math.round(props.w * k), PIXEL_MIN, PIXEL_MAX))
    setNh(clamp(Math.round(props.h * k), PIXEL_MIN, PIXEL_MAX))
  }
  const same = W === props.w && H === props.h
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={L('Tuval ve piksel yoğunluğu', 'Canvas and pixel density', '画布与像素密度')}
      sub={L(
        'Ölçekle piksel sayısını değiştirir ve çizimi yeni boyuta taşır; Tuval boyutu çizime dokunmadan kenar ekler ya da kırpar. Bütün karelere uygulanır.',
        'Scale changes the pixel count and carries the drawing to the new size; Canvas size adds or crops edges without touching the drawing. Applies to every frame.',
        '“缩放”会改变像素数量，并把绘图调整到新尺寸；“画布大小”只增减边缘，不改动绘图。适用于所有帧。'
      )}
      icon={<Icon name="expand" size={18} />}
      size="md"
      footer={
        <>
          <span className="px-dim">
            {props.w}×{props.h} →{' '}
            <b>
              {W}×{H}
            </b>
          </span>
          <span className="grow" />
          <button className="btn ghost" onClick={props.onClose}>
            {L('Vazgeç', 'Cancel', '取消')}
          </button>
          <button
            className="btn primary"
            disabled={same}
            onClick={() => {
              props.onApply(W, H, map)
              props.onClose()
            }}
          >
            {L('Uygula', 'Apply', '应用')}
          </button>
        </>
      }
    >
      <div className="px-rs">
        <div className="px-rs-form">
          <div className="seg">
            <button className={mode === 'scale' ? 'on' : ''} onClick={() => setMode('scale')}>
              {L('Ölçekle (yoğunluk)', 'Scale (density)', '缩放（密度）')}
            </button>
            <button className={mode === 'canvas' ? 'on' : ''} onClick={() => setMode('canvas')}>
              {L('Tuval boyutu', 'Canvas size', '画布大小')}
            </button>
          </div>
          {mode === 'scale' && (
            <div className="chip-row">
              {[
                [0.25, '¼'],
                [0.5, '½'],
                [2, '2×'],
                [3, '3×'],
                [4, '4×']
              ].map(([k, t]) => (
                <button key={t} type="button" className="chip soft" disabled={props.w * (k as number) < PIXEL_MIN || props.w * (k as number) > PIXEL_MAX} onClick={() => factor(k as number)}>
                  {t}
                </button>
              ))}
            </div>
          )}
          <div className="px-rs-wh">
            <label>
              {L('Genişlik', 'Width', '宽度')}
              <input className="input" type="number" min={PIXEL_MIN} max={PIXEL_MAX} value={nw} onChange={(e) => setW(Number(e.target.value))} />
            </label>
            <span>×</span>
            <label>
              {L('Yükseklik', 'Height', '高度')}
              <input className="input" type="number" min={PIXEL_MIN} max={PIXEL_MAX} value={nh} onChange={(e) => setH(Number(e.target.value))} />
            </label>
            {mode === 'scale' && (
              <label className="lm-check">
                <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} /> {L('Oranı koru', 'Keep ratio', '保持比例')}
              </label>
            )}
          </div>
          {mode === 'canvas' ? (
            <div className="px-rs-anchor-row">
              <span>{L('Çizimin yeri', 'Drawing position', '绘图位置')}</span>
              <div className="px-anchor">
                {ANCHORS.map((_, i) => (
                  <button key={i} type="button" className={anchor === i ? 'on' : ''} onClick={() => setAnchor(i)} aria-label={String(i)} />
                ))}
              </div>
            </div>
          ) : (
            <p className="fx-tip">
              {L(
                'Büyütmede her piksel bir bloğa dönüşür; ayrıntı eklemek için büyüttükten sonra yeni piksellerle işleyin. Küçültmede her hücrenin en sık rengi kalır, ince çizgiler korunur.',
                'Scaling up turns each pixel into a block; to add detail, scale up and then rework with new pixels. Scaling down keeps the most common color of each cell and preserves thin lines.',
                '放大时，每个像素会变成一个色块；如需增加细节，请先放大，再用新像素细化。缩小时取每个单元格中最常见的颜色，并保留细线。'
              )}
            </p>
          )}
        </div>
        <MiniAnim frames={preview} w={W} h={H} palette={props.palette} size={180} playing={false} />
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Hareket üretici

type Motion = 'breathe' | 'jump' | 'flash' | 'cycle'
const MOTIONS: { id: Motion; label: string; hint: string; tag: string }[] = [
  {
    id: 'breathe',
    label: L('Bekleme / nefes', 'Idle / breathing', '待机 / 呼吸'),
    hint: L('Üst gövde dalga halinde iner kalkar; alt kısım yerinde kalır.', 'The upper body sinks and rises in a wave; the lower part stays put.', '上半身呈波浪状起伏，下半身保持不动。'),
    tag: 'idle'
  },
  {
    id: 'jump',
    label: L('Zıplama (ezme-uzatma)', 'Jump (squash and stretch)', '跳跃（挤压与拉伸）'),
    hint: L(
      'Hazırlıkta ezilir, kalkışta uzar, tepede durur, konarken yine ezilir.',
      'Squashes in anticipation, stretches on take-off, holds at the peak, squashes again on landing.',
      '蓄力时挤压，起跳时拉伸，到达最高点停顿，落地时再次挤压。'
    ),
    tag: 'jump'
  },
  {
    id: 'flash',
    label: L('Vuruş parlaması', 'Hit flash', '受击闪白'),
    hint: L(
      'Bütün dolu pikseller seçilen renge döner: hasar anı için tek kare.',
      'Every filled pixel turns the chosen color: one frame for the moment of impact.',
      '所有已填充的像素都会变为所选颜色：用一帧表现受击瞬间。'
    ),
    tag: 'hit'
  },
  {
    id: 'cycle',
    label: L('Renk döngüsü', 'Color cycling', '颜色循环'),
    hint: L(
      'Seçili renkten başlayan aralık her karede bir adım döner: su, lav, ateş, ışık için.',
      'The range starting at the selected color rotates one step per frame: for water, lava, fire, light.',
      '从所选颜色开始的区间每帧轮转一格，适用于水、熔岩、火焰、光照。'
    ),
    tag: 'cycle'
  }
]

export function lightest(palette: string[]): number {
  let best = 0
  let bl = -1
  palette.forEach((c, i) => {
    const [r, g, b] = hexRgb(c)
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
    if (l > bl) [best, bl] = [i, l]
  })
  return best + 1
}

export function MotionDialog(props: {
  open: boolean
  onClose: () => void
  frame: Uint8Array
  w: number
  h: number
  palette: string[]
  color: number
  fps: number
  room: number
  onApply: (frames: Uint8Array[], tag: string | null) => void
}) {
  const [kind, setKind] = useState<Motion>('breathe')
  const [count, setCount] = useState(4)
  const [amp, setAmp] = useState(1)
  const [height, setHeight] = useState(20)
  const [squashAmt, setSquashAmt] = useState(18)
  const [flashColor, setFlashColor] = useState(0)
  const [cycleLen, setCycleLen] = useState(4)
  const [reverse, setReverse] = useState(false)
  const [tagIt, setTagIt] = useState(true)
  const spec = MOTIONS.find((m) => m.id === kind)!
  const fc = flashColor || lightest(props.palette)
  const from = clamp(props.color, 1, props.palette.length)
  const to = Math.min(props.palette.length, from + cycleLen - 1)
  const frames = useMemo(() => {
    if (!props.open) return []
    if (kind === 'breathe') return breathe(props.frame, props.w, props.h, count, amp)
    if (kind === 'jump') return jump(props.frame, props.w, props.h, height / 100, squashAmt / 100)
    if (kind === 'flash') return [props.frame, flash(props.frame, fc)]
    return paletteCycle(props.frame, from, to, reverse)
  }, [props.open, props.frame, props.w, props.h, kind, count, amp, height, squashAmt, fc, from, to, reverse])
  // İlk kare mevcut karenin aynısı: yalnızca sonrakiler eklenir
  const added = frames.slice(1)
  const tooMany = added.length > props.room
  const empty = !props.frame.some((v) => v)
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={L('Hareket üret', 'Generate motion', '生成动作')}
      sub={L(
        'Seçili kareden animasyon kareleri üretir ve hemen arkasına ekler. Sonra kareleri elle düzeltebilirsiniz.',
        'Builds animation frames from the selected frame and adds them right after it. You can touch them up by hand afterwards.',
        '从所选帧生成动画帧，并紧接在该帧后插入。之后可以手动微调这些帧。'
      )}
      icon={<Icon name="anim" size={18} />}
      size="md"
      footer={
        <>
          <label className="lm-check">
            <input type="checkbox" checked={tagIt} onChange={(e) => setTagIt(e.target.checked)} /> {L(`"${spec.tag}" etiketi ekle`, `Add a "${spec.tag}" tag`, `添加“${spec.tag}”标签`)}
          </label>
          <span className="grow" />
          <button className="btn ghost" onClick={props.onClose}>
            {L('Vazgeç', 'Cancel', '取消')}
          </button>
          <button
            className="btn primary"
            disabled={empty || tooMany || !added.length}
            onClick={() => {
              props.onApply(added, tagIt ? spec.tag : null)
              props.onClose()
            }}
          >
            {L(`${added.length} kare ekle`, `Add ${added.length} frames`, `添加 ${added.length} 帧`)}
          </button>
        </>
      }
    >
      <div className="px-rs">
        <div className="px-rs-form">
          <div className="px-motion-list">
            {MOTIONS.map((m) => (
              <button key={m.id} type="button" className={kind === m.id ? 'on' : ''} onClick={() => setKind(m.id)}>
                <b>{m.label}</b>
                <small>{m.hint}</small>
              </button>
            ))}
          </div>
          {kind === 'breathe' && (
            <div className="px-motion-opts">
              <label>
                {L('Kare', 'Frames', '帧数')}
                <input type="range" min={2} max={8} value={count} onChange={(e) => setCount(Number(e.target.value))} />
                <b>{count}</b>
              </label>
              <label>
                {L('Genlik', 'Amplitude', '振幅')}
                <input type="range" min={1} max={3} value={amp} onChange={(e) => setAmp(Number(e.target.value))} />
                <b>{amp}px</b>
              </label>
            </div>
          )}
          {kind === 'jump' && (
            <div className="px-motion-opts">
              <label>
                {L('Yükseklik', 'Height', '高度')}
                <input type="range" min={5} max={45} value={height} onChange={(e) => setHeight(Number(e.target.value))} />
                <b>%{height}</b>
              </label>
              <label>
                {L('Ezme', 'Squash', '挤压')}
                <input type="range" min={5} max={35} value={squashAmt} onChange={(e) => setSquashAmt(Number(e.target.value))} />
                <b>%{squashAmt}</b>
              </label>
            </div>
          )}
          {kind === 'flash' && (
            <div className="px-motion-opts">
              <span className="px-dim">{L('Parlama rengi', 'Flash color', '闪光颜色')}</span>
              <div className="px-pal mini">
                {props.palette.map((c, i) => (
                  <button key={i} type="button" className={`px-sw ${fc === i + 1 ? 'on' : ''}`} style={{ background: c }} title={c} onClick={() => setFlashColor(i + 1)} />
                ))}
              </div>
            </div>
          )}
          {kind === 'cycle' && (
            <div className="px-motion-opts">
              <span className="px-dim">
                {L(
                  `Aralık: ${from}. renkten ${to}. renge (paletten başlangıç rengini seçin)`,
                  `Range: color ${from} to color ${to} (pick the start color in the palette)`,
                  `范围：第 ${from} 色到第 ${to} 色（在调色板中选择起始颜色）`
                )}
              </span>
              <div className="px-ai-sw">
                {props.palette.slice(from - 1, to).map((c, i) => (
                  <i key={i} style={{ background: c }} />
                ))}
              </div>
              <label>
                {L('Uzunluk', 'Length', '长度')}
                <input type="range" min={2} max={Math.max(2, Math.min(8, props.palette.length - from + 1))} value={cycleLen} onChange={(e) => setCycleLen(Number(e.target.value))} />
                <b>{to - from + 1}</b>
              </label>
              <label className="lm-check">
                <input type="checkbox" checked={reverse} onChange={(e) => setReverse(e.target.checked)} /> {L('Ters yön', 'Reverse', '反向')}
              </label>
            </div>
          )}
          {empty && <div className="ai-error">{L('Seçili kare boş; önce bir şey çizin.', 'The selected frame is empty; draw something first.', '所选帧为空，请先绘制一些内容。')}</div>}
          {tooMany && <div className="ai-error">{L(`En çok ${props.room} kare daha eklenebilir.`, `At most ${props.room} more frames fit.`, `最多还能添加 ${props.room} 帧。`)}</div>}
        </div>
        <MiniAnim frames={frames} w={props.w} h={props.h} palette={props.palette} fps={kind === 'cycle' ? 8 : props.fps} size={180} />
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Ton kaydırmalı renk rampası

export function RampDialog(props: { open: boolean; onClose: () => void; base: string; room: number; onApply: (colors: string[]) => void }) {
  const [steps, setSteps] = useState(5)
  const [shift, setShift] = useState(20)
  const [range, setRange] = useState(60)
  const ramp = useMemo(() => hueRamp(props.base, steps, shift, range / 100), [props.base, steps, shift, range])
  const fits = ramp.length <= props.room
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={L('Ton rampası', 'Color ramp', '色阶')}
      sub={L(
        'Seçili renkten koyudan açığa bir rampa: gölgeler maviye, ışıklar sarıya kayar. Düz koyulaştırmanın çamurlu görünümünü önleyen klasik piksel sanatı tekniği. Renkler paletin sonuna eklenir.',
        'A dark-to-light ramp from the selected color: shadows shift toward blue, lights toward yellow. The classic pixel art technique that avoids the muddy look of plain darkening. The colors go to the end of the palette.',
        '从所选颜色生成由暗到亮的色阶：阴影偏向蓝色，亮部偏向黄色。这是经典的像素画技法，可避免直接调暗导致的浑浊观感。新颜色会添加到调色板末尾。'
      )}
      icon={<Icon name="sliders" size={18} />}
      size="sm"
      footer={
        <>
          <span className="grow" />
          <button className="btn ghost" onClick={props.onClose}>
            {L('Vazgeç', 'Cancel', '取消')}
          </button>
          <button
            className="btn primary"
            disabled={!fits}
            onClick={() => {
              props.onApply(ramp)
              props.onClose()
            }}
          >
            {L('Palete ekle', 'Add to palette', '添加到调色板')}
          </button>
        </>
      }
    >
      <div className="px-ramp">
        <div className="px-ramp-sw">
          {ramp.map((c, i) => (
            <i key={i} style={{ background: c }} title={c} />
          ))}
        </div>
        <div className="px-motion-opts">
          <label>
            {L('Adım', 'Steps', '步数')}
            <input type="range" min={3} max={8} value={steps} onChange={(e) => setSteps(Number(e.target.value))} />
            <b>{steps}</b>
          </label>
          <label>
            {L('Ton kayması', 'Hue shift', '色相偏移')}
            <input type="range" min={0} max={45} value={shift} onChange={(e) => setShift(Number(e.target.value))} />
            <b>{shift}°</b>
          </label>
          <label>
            {L('Işık aralığı', 'Light range', '亮度范围')}
            <input type="range" min={30} max={85} value={range} onChange={(e) => setRange(Number(e.target.value))} />
            <b>%{range}</b>
          </label>
        </div>
        {!fits && (
          <div className="ai-error">
            {L(
              `Palette ${props.room} renklik yer kaldı (en çok ${MAX_COLORS}).`,
              `Only ${props.room} colors fit in the palette (max ${MAX_COLORS}).`,
              `调色板只能再容纳 ${props.room} 种颜色（最多 ${MAX_COLORS} 种）。`
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Animasyon etiketi

const DIR_LABEL: Record<TagDirection, string> = {
  forward: L('İleri', 'Forward', '正向'),
  reverse: L('Geri', 'Reverse', '反向'),
  pingpong: L('Git-gel', 'Ping-pong', '往返')
}

export function TagDialog(props: { open: boolean; onClose: () => void; n: number; tag: PixelTag | null; cur: number; onSave: (t: PixelTag) => void; onDelete?: () => void }) {
  const [name, setName] = useState('')
  const [from, setFrom] = useState(1)
  const [to, setTo] = useState(1)
  const [dir, setDir] = useState<TagDirection>('forward')
  useEffect(() => {
    if (!props.open) return
    setName(props.tag?.name ?? 'idle')
    setFrom((props.tag?.from ?? props.cur) + 1)
    setTo((props.tag?.to ?? Math.min(props.n - 1, props.cur + 3)) + 1)
    setDir(props.tag?.dir ?? 'forward')
  }, [props.open, props.tag, props.cur, props.n])
  const a = clamp(Math.round(from), 1, props.n)
  const b = clamp(Math.round(to), a, props.n)
  const clean = name
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .trim()
    .slice(0, 40)
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={props.tag ? L('Etiketi düzenle', 'Edit tag', '编辑标签') : L('Animasyon etiketi', 'Animation tag', '动画标签')}
      sub={L(
        'Etiket bir kare aralığına ad verir (idle, walk, attack…). Önizleme etiketi oynatabilir; dışa aktarmada Aseprite frameTags olarak yazılır, oyun motorları animasyonları buradan ayırır.',
        'A tag names a range of frames (idle, walk, attack…). The preview can play a tag; export writes it as Aseprite frameTags, which game engines use to split the animations.',
        '标签用于为一组帧命名（idle、walk、attack……）。预览可以按标签播放；导出时会写入 Aseprite frameTags，游戏引擎据此拆分动画。'
      )}
      icon={<Icon name="list" size={18} />}
      size="sm"
      footer={
        <>
          {props.onDelete && (
            <button
              className="btn ghost danger"
              onClick={() => {
                props.onDelete!()
                props.onClose()
              }}
            >
              <Icon name="trash" size={13} /> {L('Sil', 'Delete', '删除')}
            </button>
          )}
          <span className="grow" />
          <button className="btn ghost" onClick={props.onClose}>
            {L('Vazgeç', 'Cancel', '取消')}
          </button>
          <button
            className="btn primary"
            disabled={!clean}
            onClick={() => {
              props.onSave({ name: clean, from: a - 1, to: b - 1, dir })
              props.onClose()
            }}
          >
            {L('Kaydet', 'Save', '保存')}
          </button>
        </>
      }
    >
      <div className="gen px-new">
        <label>
          {L('Ad', 'Name', '名称')}
          <input className="input" value={name} autoFocus onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="chip-row">
          {['idle', 'walk', 'run', 'attack', 'jump', 'hurt', 'death'].map((t) => (
            <button key={t} type="button" className={`chip soft ${name === t ? 'on' : ''}`} onClick={() => setName(t)}>
              {t}
            </button>
          ))}
        </div>
        <div className="px-rs-wh">
          <label>
            {L('İlk kare', 'First frame', '起始帧')}
            <input className="input" type="number" min={1} max={props.n} value={from} onChange={(e) => setFrom(Number(e.target.value))} />
          </label>
          <span>–</span>
          <label>
            {L('Son kare', 'Last frame', '结束帧')}
            <input className="input" type="number" min={1} max={props.n} value={to} onChange={(e) => setTo(Number(e.target.value))} />
          </label>
        </div>
        <label>
          {L('Yön', 'Direction', '方向')}
          <div className="seg">
            {TAG_DIRECTIONS.map((d) => (
              <button key={d} type="button" className={dir === d ? 'on' : ''} onClick={() => setDir(d)}>
                {DIR_LABEL[d]}
              </button>
            ))}
          </div>
        </label>
      </div>
    </Modal>
  )
}

export const FRAME_ROOM = (n: number) => Math.max(0, MAX_FRAMES - n)
