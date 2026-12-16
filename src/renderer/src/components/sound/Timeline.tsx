// SPDX-License-Identifier: AGPL-3.0-only
// Zaman çizelgesi: kanal başlıkları (ses, pan, sustur / solo, EQ, yankı), şeritler, klipler
// (taşı, kanallar arası taşı, kenarlardan kırp, köşelerden fade), cetvel ve çalma çizgisi.
import { useEffect, useMemo, useRef, useState, type DragEvent, type PointerEvent as RPointerEvent } from 'react'
import type { MixClip, MixSession, MixTrack } from '../../../../shared/types'
import { MAX_SECONDS, beat, fmtTime, sessionLength, snapTime } from '../../../../shared/mix'
import { L } from '../../../../shared/i18n'
import { Icon } from '../icons'
import { Knob, Wave } from './Controls'
import type { MixEngine } from './engine'

export const HEAD_W = 236
export const ROW_H = 78
export const ROW_OPEN_H = 136
const RULER_H = 30

export interface Pending {
  id: string
  trackId: string
  at: number
  name: string
}

type DragMode = 'move' | 'left' | 'right' | 'fadeIn' | 'fadeOut'
interface Drag {
  id: string
  mode: DragMode
  x0: number
  orig: MixClip
  /** Geçici hali (bırakınca kaydedilir) */
  cur: MixClip
}

export function Timeline(props: {
  s: MixSession
  engine: MixEngine
  pxPerSec: number
  selected: string | null
  pending: Pending[]
  open: Set<string>
  toggleOpen: (id: string) => void
  select: (id: string | null) => void
  setTrack: (id: string, patch: Partial<MixTrack>) => void
  removeTrack: (id: string) => void
  setClip: (c: MixClip) => void
  seek: (t: number) => void
  playheadRef: React.RefObject<HTMLDivElement | null>
  onDropSound: (trackId: string, at: number, file: string) => void
  onDropFiles: (trackId: string, at: number, files: File[]) => void
}) {
  const { s, pxPerSec: pps, engine } = props
  const [drag, setDrag] = useState<Drag | null>(null)
  const [peaks, setPeaks] = useState<Record<string, Float32Array>>({})
  const [dropAt, setDropAt] = useState<{ trackId: string; x: number } | null>(null)
  const lanes = useRef<HTMLDivElement>(null)

  // Dalga biçimleri (dosya başına bir kez)
  useEffect(() => {
    let live = true
    for (const f of new Set(s.clips.map((c) => c.file))) {
      if (peaks[f]) continue
      engine.peaks(f).then(
        (p) => live && setPeaks((m) => ({ ...m, [f]: p })),
        () => undefined
      )
    }
    return () => {
      live = false
    }
  }, [s.clips, engine]) // eslint-disable-line react-hooks/exhaustive-deps

  const total = Math.min(MAX_SECONDS, Math.max(sessionLength(s) + 20, 60))
  const width = total * pps
  const rowTop = useMemo(() => {
    const tops = new Map<string, number>()
    let y = 0
    for (const t of s.tracks) {
      tops.set(t.id, y)
      y += props.open.has(t.id) ? ROW_OPEN_H : ROW_H
    }
    return { tops, height: y }
  }, [s.tracks, props.open])

  const timeAt = (clientX: number) => {
    const r = lanes.current!.getBoundingClientRect()
    return Math.max(0, (clientX - r.left) / pps)
  }
  const trackAt = (clientY: number): string | null => {
    const r = lanes.current!.getBoundingClientRect()
    const y = clientY - r.top
    for (const t of s.tracks) {
      const top = rowTop.tops.get(t.id)!
      const h = props.open.has(t.id) ? ROW_OPEN_H : ROW_H
      if (y >= top && y < top + h) return t.id
    }
    return null
  }

  const down = (e: RPointerEvent, c: MixClip, mode: DragMode) => {
    if (e.button !== 0) return
    e.stopPropagation()
    try {
      ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
    } catch {
      /* işaretçi yakalanamadı */
    }
    props.select(c.id)
    setDrag({ id: c.id, mode, x0: e.clientX, orig: c, cur: c })
  }
  const move = (e: RPointerEvent) => {
    if (!drag) return
    const dt = (e.clientX - drag.x0) / pps
    const o = drag.orig
    let cur = o
    if (drag.mode === 'move') {
      const trackId = trackAt(e.clientY) ?? o.trackId
      cur = { ...o, trackId, start: Math.min(MAX_SECONDS, snapTime(o.start + dt, s, pps)) }
    } else if (drag.mode === 'left') {
      const end = o.start + o.length
      const start = Math.min(end - 0.05, Math.max(o.start - o.offset, snapTime(o.start + dt, s, pps)))
      const offset = o.offset + (start - o.start)
      const length = end - start
      cur = { ...o, start, offset, length, fadeIn: Math.min(o.fadeIn, length / 2), fadeOut: Math.min(o.fadeOut, length / 2) }
    } else if (drag.mode === 'right') {
      const end = Math.max(o.start + 0.05, Math.min(o.start + o.source - o.offset, snapTime(o.start + o.length + dt, s, pps)))
      const length = end - o.start
      cur = { ...o, length, fadeIn: Math.min(o.fadeIn, length / 2), fadeOut: Math.min(o.fadeOut, length / 2) }
    } else if (drag.mode === 'fadeIn') cur = { ...o, fadeIn: Math.min(o.length / 2, Math.max(0, o.fadeIn + dt)) }
    else cur = { ...o, fadeOut: Math.min(o.length / 2, Math.max(0, o.fadeOut - dt)) }
    setDrag({ ...drag, cur })
  }
  const up = () => {
    if (!drag) return
    const o = drag.orig
    const c = drag.cur
    if (c.start !== o.start || c.trackId !== o.trackId || c.length !== o.length || c.offset !== o.offset || c.fadeIn !== o.fadeIn || c.fadeOut !== o.fadeOut) props.setClip(c)
    setDrag(null)
  }

  const dragOver = (e: DragEvent, trackId: string) => {
    if (!e.dataTransfer.types.includes('application/x-forge-sound') && !e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    setDropAt({ trackId, x: snapTime(timeAt(e.clientX), s, pps) * pps })
  }
  const drop = (e: DragEvent, trackId: string) => {
    e.preventDefault()
    setDropAt(null)
    const at = snapTime(timeAt(e.clientX), s, pps)
    const file = e.dataTransfer.getData('application/x-forge-sound')
    if (file) props.onDropSound(trackId, at, file)
    else if (e.dataTransfer.files.length) props.onDropFiles(trackId, at, [...e.dataTransfer.files])
  }

  // Cetvel: yakınlaştırmaya göre etiket aralığı
  const labelStep = [0.5, 1, 2, 5, 10, 15, 30, 60].find((x) => x * pps >= 70) ?? 60
  const labels = Array.from({ length: Math.floor(total / labelStep) + 1 }, (_, i) => i * labelStep)
  const b = beat(s.bpm)
  const grid = s.snap ? (b * pps < 14 ? b * 4 : b) * pps : labelStep * pps

  const clips = drag ? s.clips.map((c) => (c.id === drag.id ? drag.cur : c)) : s.clips

  return (
    <div className="tl" style={{ ['--head' as string]: `${HEAD_W}px` }}>
      <div className="tl-corner" style={{ height: RULER_H }}>
        <span>{L('Kanallar', 'Tracks', '音轨')}</span>
      </div>
      <div
        className="tl-ruler"
        style={{ width, height: RULER_H }}
        onPointerDown={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          props.seek(Math.max(0, (e.clientX - r.left) / pps))
        }}
      >
        {labels.map((t) => (
          <span key={t} style={{ left: t * pps }}>
            {t >= 60 ? fmtTime(t).replace(/\.00$/, '') : `${t}s`}
          </span>
        ))}
      </div>

      <div className="tl-heads">
        {s.tracks.map((t) => (
          <TrackHead
            key={t.id}
            t={t}
            open={props.open.has(t.id)}
            toggle={() => props.toggleOpen(t.id)}
            set={(p) => props.setTrack(t.id, p)}
            remove={() => props.removeTrack(t.id)}
            soloOn={s.tracks.some((x) => x.solo)}
          />
        ))}
      </div>

      <div
        ref={lanes}
        className="tl-lanes"
        style={{ width, height: rowTop.height, ['--grid' as string]: `${grid}px` }}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerDown={(e) => {
          if (e.target !== e.currentTarget && !(e.target as HTMLElement).classList.contains('lane')) return
          props.select(null)
          props.seek(timeAt(e.clientX))
        }}
      >
        {s.tracks.map((t) => (
          <div
            key={t.id}
            className={`lane ${props.open.has(t.id) ? 'open' : ''}`}
            style={{ top: rowTop.tops.get(t.id), height: props.open.has(t.id) ? ROW_OPEN_H : ROW_H }}
            onDragOver={(e) => dragOver(e, t.id)}
            onDragLeave={() => setDropAt(null)}
            onDrop={(e) => drop(e, t.id)}
          >
            {dropAt?.trackId === t.id && <span className="drop-line" style={{ left: dropAt.x }} />}
          </div>
        ))}
        {clips.map((c) => {
          const t = s.tracks.find((x) => x.id === c.trackId)
          if (!t) return null
          const top = rowTop.tops.get(t.id)! + 6
          const h = (props.open.has(t.id) ? ROW_OPEN_H : ROW_H) - 12
          const w = Math.max(6, c.length * pps)
          const muted = t.mute || (s.tracks.some((x) => x.solo) && !t.solo)
          return (
            <div
              key={c.id}
              className={`mx-clip ${props.selected === c.id ? 'sel' : ''} ${drag?.id === c.id ? 'dragging' : ''} ${muted ? 'muted' : ''}`}
              style={{ left: c.start * pps, top, width: w, height: h, ['--c' as string]: t.color }}
              onPointerDown={(e) => down(e, c, 'move')}
            >
              <Wave peaks={peaks[c.file] ?? null} offset={c.offset} length={c.length} width={w} height={h - 18} color={`${t.color}cc`} />
              <span className="clip-name">{c.name}</span>
              {c.gain !== 0 && <span className="clip-gain">{c.gain > 0 ? `+${c.gain.toFixed(1)}` : c.gain.toFixed(1)} dB</span>}
              <svg className="clip-fades" width={w} height={h} preserveAspectRatio="none">
                {c.fadeIn > 0 && <path d={`M0 ${h} L${c.fadeIn * pps} 0 L0 0 Z`} />}
                {c.fadeOut > 0 && <path d={`M${w} ${h} L${w - c.fadeOut * pps} 0 L${w} 0 Z`} />}
              </svg>
              <span className="edge left" onPointerDown={(e) => down(e, c, 'left')} title={L('Baştan kırp', 'Trim the start', '从开头裁剪')} />
              <span className="edge right" onPointerDown={(e) => down(e, c, 'right')} title={L('Sondan kırp', 'Trim the end', '从结尾裁剪')} />
              <span className="fade-h in" style={{ left: Math.max(2, c.fadeIn * pps - 5) }} onPointerDown={(e) => down(e, c, 'fadeIn')} title={L('Giriş fade’i', 'Fade in', '淡入')} />
              <span className="fade-h out" style={{ right: Math.max(2, c.fadeOut * pps - 5) }} onPointerDown={(e) => down(e, c, 'fadeOut')} title={L('Çıkış fade’i', 'Fade out', '淡出')} />
            </div>
          )
        })}
        {props.pending.map((g) => {
          const top = rowTop.tops.get(g.trackId)
          if (top === undefined) return null
          return (
            <div key={g.id} className="mx-clip pending" style={{ left: g.at * pps, top: top + 6, width: Math.max(140, 4 * pps), height: ROW_H - 12 }}>
              <span className="spinner" />
              <span className="clip-name">{g.name}</span>
            </div>
          )
        })}
        <div ref={props.playheadRef} className="playhead" style={{ height: rowTop.height, top: 0 }} />
      </div>
    </div>
  )
}

function TrackHead({ t, open, toggle, set, remove, soloOn }: { t: MixTrack; open: boolean; toggle: () => void; set: (p: Partial<MixTrack>) => void; remove: () => void; soloOn: boolean }) {
  const db = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`
  return (
    <div className={`th ${open ? 'open' : ''} ${t.mute || (soloOn && !t.solo) ? 'quiet' : ''}`} style={{ height: open ? ROW_OPEN_H : ROW_H, ['--c' as string]: t.color }}>
      <div className="th-top">
        <span className="th-color" />
        <input className="th-name" value={t.name} onChange={(e) => set({ name: e.target.value })} />
        <button className={`ms ${t.mute ? 'on m' : ''}`} title={L('Sustur', 'Mute', '静音')} onClick={() => set({ mute: !t.mute })}>
          M
        </button>
        <button className={`ms ${t.solo ? 'on s' : ''}`} title={L('Solo', 'Solo', '独奏')} onClick={() => set({ solo: !t.solo })}>
          S
        </button>
        <button className={`ms fx ${open ? 'on' : ''}`} title={L('EQ ve yankı', 'EQ and reverb', 'EQ 与混响')} onClick={toggle}>
          FX
        </button>
      </div>
      <div className="th-mix">
        <input
          type="range"
          className="fader"
          min={-60}
          max={6}
          step={0.5}
          value={t.volume}
          title={db(t.volume)}
          onChange={(e) => set({ volume: Number(e.target.value) })}
          onDoubleClick={() => set({ volume: 0 })}
          style={{ ['--f' as string]: `${((t.volume + 60) / 66) * 100}%` }}
        />
        <span className="th-db">{t.volume <= -60 ? '−∞' : t.volume.toFixed(1)}</span>
        <Knob
          label={L('Pan', 'Pan', '声像')}
          value={t.pan}
          min={-1}
          max={1}
          def={0}
          step={0.02}
          size={30}
          color={t.color}
          fmt={(v) => (Math.abs(v) < 0.02 ? 'C' : v < 0 ? `L${Math.round(-v * 100)}` : `R${Math.round(v * 100)}`)}
          onChange={(v) => set({ pan: v })}
        />
      </div>
      {open && (
        <div className="th-fx">
          <Knob label={L('Bas', 'Low', '低频')} value={t.low} min={-18} max={18} step={0.5} color={t.color} fmt={db} onChange={(v) => set({ low: v })} />
          <Knob label={L('Orta', 'Mid', '中频')} value={t.mid} min={-18} max={18} step={0.5} color={t.color} fmt={db} onChange={(v) => set({ mid: v })} />
          <Knob label={L('Tiz', 'High', '高频')} value={t.high} min={-18} max={18} step={0.5} color={t.color} fmt={db} onChange={(v) => set({ high: v })} />
          <Knob label={L('Yankı', 'Reverb', '混响')} value={t.reverb} min={0} max={1} step={0.01} color={t.color} fmt={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set({ reverb: v })} />
          <button className="nm-btn th-del" title={L('Kanalı sil', 'Delete the track', '删除音轨')} onClick={remove}>
            <Icon name="trash" size={13} />
          </button>
        </div>
      )}
    </div>
  )
}
