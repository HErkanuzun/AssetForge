// SPDX-License-Identifier: AGPL-3.0-only
// Ses Stüdyosu küçük kontrolleri: döner düğme, dalga biçimi, seviye ölçeri
import { useEffect, useId, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { createPortal } from 'react-dom'

/** Döner düğme: yukarı / aşağı sürükle (Shift ince ayar), çift tık varsayılan. Sürüklerken imleç gizlenir ve
 * hareket ekran kenarına takılmaz (işaretçi kilidi); düğmenin üstünde değer balonu görünür. */
export function Knob(props: {
  value: number
  min: number
  max: number
  def?: number
  step?: number
  label: string
  fmt?: (v: number) => string
  color?: string
  size?: number
  /** Logaritmik ölçek (frekanslar): sürükleme ve yay oranla ilerler */
  log?: boolean
  onChange: (v: number) => void
}) {
  const { value, min, max, onChange } = props
  const size = props.size ?? 34
  const gid = 'kg' + useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const drag = useRef<{ y: number; v: number; acc: number; moved: number; lockAsked: boolean } | null>(null)
  const [active, setActive] = useState(false)
  const svg = useRef<SVGSVGElement>(null)
  const isLog = !!props.log && min > 0
  const clamp = (v: number) => {
    const st = props.step ?? (max - min) / 200
    return Math.min(max, Math.max(min, Math.round(v / st) * st))
  }
  const frac = isLog ? Math.log(Math.max(min, value) / min) / Math.log(max / min) : (value - min) / (max - min)
  // 270° yay, -135°'den başlar
  const a0 = -135
  const a = a0 + Math.min(1, Math.max(0, frac)) * 270
  const sw = Math.max(3, Math.round(size * 0.085))
  const r = size / 2 - sw / 2 - 1
  const c = size / 2
  const pt = (deg: number, rr = r) => {
    const rad = ((deg - 90) * Math.PI) / 180
    return [c + rr * Math.cos(rad), c + rr * Math.sin(rad)]
  }
  const arc = (from: number, to: number) => {
    const [x1, y1] = pt(from)
    const [x2, y2] = pt(to)
    return `M ${x1} ${y1} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`
  }
  // Ortası sıfır olan düğmeler (pan, EQ) sıfırdan dolar
  const zero = min < 0 && max > 0 ? a0 + ((0 - min) / (max - min)) * 270 : a0
  const [k1, k2] = a >= zero ? [zero, a] : [a, zero]
  const capR = r - sw - 1.5
  const [t1x, t1y] = pt(a, capR * 0.3)
  const [t2x, t2y] = pt(a, capR * 0.82)
  const text = props.fmt ? props.fmt(value) : value.toFixed(1)
  const end = () => {
    if (!drag.current) return
    drag.current = null
    setActive(false)
    document.body.classList.remove('knob-dragging')
    if (document.pointerLockElement) document.exitPointerLock()
  }
  useEffect(() => end, [])
  return (
    <div className={`knob ${active ? 'active' : ''}`} title={active ? undefined : `${props.label}: ${text}`}>
      {active &&
        svg.current &&
        (() => {
          // Kartların overflow kırpmasına takılmasın diye gövdeye, düğmenin üstüne konur
          const b = svg.current.getBoundingClientRect()
          return createPortal(
            <b className="knob-bubble" style={{ left: b.left + b.width / 2, top: b.top - 8 }}>
              {text}
            </b>,
            document.body
          )
        })()}
      <svg
        ref={svg}
        width={size}
        height={size}
        onPointerDown={(e: RPointerEvent) => {
          if (e.button !== 0) return
          e.preventDefault()
          try {
            ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
          } catch {
            /* yakalama desteklenmiyor */
          }
          drag.current = { y: e.clientY, v: value, acc: 0, moved: 0, lockAsked: false }
          setActive(true)
          document.body.classList.add('knob-dragging')
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d) return
          const el = e.currentTarget as Element
          const locked = document.pointerLockElement === el
          const dy = locked ? -e.movementY : d.y - e.clientY
          d.y = e.clientY
          d.moved += Math.abs(dy)
          // Gerçekten sürükleniyorsa imleci gizle ve kenar sınırını kaldır (çift tık bozulmasın diye hemen değil)
          if (!d.lockAsked && d.moved > 3) {
            d.lockAsked = true
            try {
              const p = (el as Element & { requestPointerLock: () => unknown }).requestPointerLock() as Promise<void> | undefined
              p?.catch?.(() => undefined)
            } catch {
              /* kilit yoksa imleç "tutuyor" görünür */
            }
          }
          d.acc += (dy / 180) * (e.shiftKey ? 0.15 : 1)
          // Uçlarda biriken fazlayı at: geri dönünce düğme hemen tepki versin
          const [lo, hi] = isLog ? [Math.log(min / d.v) / Math.log(max / min), Math.log(max / d.v) / Math.log(max / min)] : [(min - d.v) / (max - min), (max - d.v) / (max - min)]
          d.acc = Math.min(hi, Math.max(lo, d.acc))
          onChange(clamp(isLog ? d.v * (max / min) ** d.acc : d.v + d.acc * (max - min)))
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onDoubleClick={() => onChange(props.def ?? 0)}
      >
        <defs>
          <radialGradient id={gid} cx="50%" cy="30%" r="75%">
            <stop offset="0" stopColor="#3b4054" />
            <stop offset="0.55" stopColor="#232733" />
            <stop offset="1" stopColor="#14161e" />
          </radialGradient>
        </defs>
        <path d={arc(a0, a0 + 270)} className="knob-track" style={{ strokeWidth: sw }} />
        {Math.abs(k2 - k1) > 0.5 && <path d={arc(k1, k2)} className="knob-fill" style={{ strokeWidth: sw, ...(props.color ? { stroke: props.color, color: props.color } : {}) }} />}
        <circle cx={c} cy={c} r={capR} className="knob-cap" style={{ fill: `url(#${gid})` }} />
        <line x1={t1x} y1={t1y} x2={t2x} y2={t2y} className="knob-tick" style={{ strokeWidth: Math.max(2, sw * 0.6) }} />
      </svg>
      <span>{props.label}</span>
    </div>
  )
}

/** Klibin dalga biçimi: kaynağın [offset, offset+length] aralığı, genişliğe sığdırılmış */
export function Wave({ peaks, offset, length, width, height, color }: { peaks: Float32Array | null; offset: number; length: number; width: number; height: number; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const dpr = window.devicePixelRatio || 1
    const w = Math.max(1, Math.min(16000, Math.round(width)))
    cv.width = Math.round(w * dpr)
    cv.height = Math.round(height * dpr)
    const g = cv.getContext('2d')
    if (!g) return
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, w, height)
    if (!peaks) return
    g.fillStyle = color
    const mid = height / 2
    const a = offset * 200
    const per = (length * 200) / w
    for (let x = 0; x < w; x++) {
      const i0 = Math.floor(a + x * per)
      const i1 = Math.max(i0 + 1, Math.floor(a + (x + 1) * per))
      let m = 0
      for (let i = i0; i < i1 && i < peaks.length; i++) if (peaks[i] > m) m = peaks[i]
      const h = Math.max(0.5, Math.min(1, m) * (height / 2 - 2))
      g.fillRect(x, mid - h, 1, h * 2)
    }
  }, [peaks, offset, length, width, height, color])
  return <canvas ref={ref} className="wave" style={{ width, height }} />
}

/** Stereo seviye ölçeri: tepe değerleri dışarıdan okunur (requestAnimationFrame) */
export function Meter({ read }: { read: () => [number, number] }) {
  const l = useRef<HTMLDivElement>(null)
  const r = useRef<HTMLDivElement>(null)
  const [clip, setClip] = useState(false)
  useEffect(() => {
    let raf = 0
    const hold = [0, 0]
    // Değişmeyen değer yazılmaz: ses yokken her kare stil yeniden hesaplanmasın
    const shown = [-1, -1]
    const tick = () => {
      const v = read()
      ;[l, r].forEach((el, i) => {
        // dB ölçeği: -48…0
        const db = v[i] > 0 ? 20 * Math.log10(v[i]) : -96
        const f = Math.max(0, Math.min(1, (db + 48) / 48))
        hold[i] = Math.max(f, hold[i] - 0.015)
        if (el.current && hold[i] !== shown[i]) {
          shown[i] = hold[i]
          el.current.style.setProperty('--lv', String(hold[i]))
        }
        if (v[i] >= 0.99) setClip(true)
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [read])
  return (
    <div className={`meter ${clip ? 'clip' : ''}`} onClick={() => setClip(false)} title="L / R">
      <div ref={l} className="meter-bar" />
      <div ref={r} className="meter-bar" />
    </div>
  )
}
