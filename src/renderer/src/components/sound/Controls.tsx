// SPDX-License-Identifier: AGPL-3.0-only
// Ses Stüdyosu küçük kontrolleri: döner düğme, dalga biçimi, seviye ölçeri
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'

/** Döner düğme: yukarı / aşağı sürükle (Shift ince ayar), çift tık varsayılan */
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
  const drag = useRef<{ y: number; v: number } | null>(null)
  const clamp = (v: number) => {
    const st = props.step ?? (max - min) / 200
    return Math.min(max, Math.max(min, Math.round(v / st) * st))
  }
  const frac = props.log && min > 0 ? Math.log(Math.max(min, value) / min) / Math.log(max / min) : (value - min) / (max - min)
  // 270° yay, -135°'den başlar
  const a0 = -135
  const a = a0 + frac * 270
  const r = size / 2 - 4
  const c = size / 2
  const pt = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180
    return [c + r * Math.cos(rad), c + r * Math.sin(rad)]
  }
  const arc = (from: number, to: number) => {
    const [x1, y1] = pt(from)
    const [x2, y2] = pt(to)
    return `M ${x1} ${y1} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`
  }
  // Ortası sıfır olan düğmeler (pan, EQ) sıfırdan dolar
  const zero = min < 0 && max > 0 ? a0 + ((0 - min) / (max - min)) * 270 : a0
  const [k1, k2] = a >= zero ? [zero, a] : [a, zero]
  const [hx, hy] = pt(a)
  return (
    <div className="knob" title={`${props.label}: ${props.fmt ? props.fmt(value) : value.toFixed(1)}`}>
      <svg
        width={size}
        height={size}
        onPointerDown={(e: RPointerEvent) => {
          ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
          drag.current = { y: e.clientY, v: value }
        }}
        onPointerMove={(e) => {
          if (!drag.current) return
          const k = e.shiftKey ? 0.2 : 1
          const dy = ((drag.current.y - e.clientY) / 140) * k
          if (props.log && min > 0) onChange(clamp(drag.current.v * (max / min) ** dy))
          else onChange(clamp(drag.current.v + dy * (max - min)))
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onDoubleClick={() => onChange(props.def ?? 0)}
      >
        <path d={arc(a0, a0 + 270)} className="knob-track" />
        {Math.abs(k2 - k1) > 0.5 && <path d={arc(k1, k2)} className="knob-fill" style={props.color ? { stroke: props.color } : undefined} />}
        <circle cx={c} cy={c} r={r - 5} className="knob-cap" />
        <line x1={c} y1={c} x2={c + (hx - c) * 0.62} y2={c + (hy - c) * 0.62} className="knob-tick" />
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
    const tick = () => {
      const v = read()
      ;[l, r].forEach((el, i) => {
        // dB ölçeği: -48…0
        const db = v[i] > 0 ? 20 * Math.log10(v[i]) : -96
        const f = Math.max(0, Math.min(1, (db + 48) / 48))
        hold[i] = Math.max(f, hold[i] - 0.015)
        if (el.current) el.current.style.setProperty('--lv', String(hold[i]))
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
