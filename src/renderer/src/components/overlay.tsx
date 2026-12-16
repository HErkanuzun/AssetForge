// SPDX-License-Identifier: AGPL-3.0-only
// Katmanlı arayüz parçaları: ipucu (hover), pencere/yan panel, onay penceresi, sayfa ve kart başlıkları.
// Uzun açıklamalar sayfada yazı kalabalığı yapmasın diye ipucuna taşınır; window.confirm yerine
// temaya uyan onay penceresi kullanılır.
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './icons'
import { L } from '../../../shared/i18n'

/* ------------------------------------------------------------------ İpucu */

/**
 * Üzerine gelince (ya da klavyeyle odaklanınca) açıklama gösterir. Çocuk verilmezse küçük bir
 * "i" simgesi çizer. Açıklama gövdeye (portal) çizilir; kaydırılan kutularda kesilmez.
 */
export function Tip({ text, children, wide, className }: { text: ReactNode; children?: ReactNode; wide?: boolean; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const [at, setAt] = useState<{ x: number; top: number; bottom: number } | null>(null)
  const [place, setPlace] = useState<{ left: number; top: number; below: boolean } | null>(null)

  const show = (): void => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const r = ref.current?.getBoundingClientRect()
      if (r) setAt({ x: r.left + r.width / 2, top: r.top, bottom: r.bottom })
    }, 140)
  }
  const hide = (): void => {
    window.clearTimeout(timer.current)
    setAt(null)
    setPlace(null)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(() => {
    if (!at) return
    const off = (): void => hide()
    window.addEventListener('scroll', off, true)
    window.addEventListener('blur', off)
    return () => {
      window.removeEventListener('scroll', off, true)
      window.removeEventListener('blur', off)
    }
  }, [at])
  // Ölç ve ekrana sığdır: üstte yer yoksa alta, kenarlarda içeri kaydır
  useLayoutEffect(() => {
    if (!at || !pop.current) return
    const w = pop.current.offsetWidth
    const h = pop.current.offsetHeight
    const below = at.top - h - 10 < 8
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, at.x - w / 2))
    setPlace({ left, top: below ? at.bottom + 8 : at.top - h - 8, below })
  }, [at])

  return (
    <span
      ref={ref}
      className={`tip-anchor ${children ? '' : 'tip-i'} ${className ?? ''}`}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      tabIndex={children ? undefined : 0}
      aria-label={!children && typeof text === 'string' ? text : undefined}
    >
      {children ?? <Icon name="info" size={14} />}
      {at &&
        createPortal(
          <div
            ref={pop}
            role="tooltip"
            className={`tip-pop ${wide ? 'wide' : ''} ${place ? 'on' : ''} ${place?.below ? 'below' : ''}`}
            style={place ? { left: place.left, top: place.top } : { left: -9999, top: 0 }}
          >
            {text}
          </div>,
          document.body
        )}
    </span>
  )
}

/* ------------------------------------------------------------------ Pencere / yan panel */

// Üst üste açılan pencerelerde Esc yalnız en üsttekini kapatsın
const stack: number[] = []
let seq = 0

/**
 * Animasyonlu pencere. `side` verilirse sağdan kayan yan panel olur (uzun formlar için).
 * Esc ve arka plana tıklama kapatır; kapanırken kısa bir çıkış animasyonu oynar.
 */
export function Modal(props: {
  open: boolean
  onClose: () => void
  title: ReactNode
  sub?: ReactNode
  icon?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
  side?: boolean
  tone?: 'danger' | 'warn'
}) {
  const { open, onClose } = props
  const [shown, setShown] = useState(open)
  const [closing, setClosing] = useState(false)
  const id = useRef(0)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    if (open) {
      setShown(true)
      setClosing(false)
      return
    }
    if (!shown) return
    setClosing(true)
    const t = window.setTimeout(() => {
      setShown(false)
      setClosing(false)
    }, 170)
    return () => window.clearTimeout(t)
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!shown) return
    id.current = ++seq
    stack.push(id.current)
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && stack[stack.length - 1] === id.current) {
        e.stopPropagation()
        closeRef.current()
      }
    }
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('keydown', key)
      const i = stack.indexOf(id.current)
      if (i >= 0) stack.splice(i, 1)
    }
  }, [shown])

  if (!shown) return null
  return createPortal(
    <div className={`ov ${props.side ? 'side' : ''} ${closing ? 'out' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`ov-panel size-${props.size ?? 'md'} ${props.tone ?? ''}`} role="dialog" aria-modal="true">
        <header className="ov-head">
          {props.icon && <span className="ov-icon">{props.icon}</span>}
          <div className="ov-title">
            <h2>{props.title}</h2>
            {props.sub && <p>{props.sub}</p>}
          </div>
          <button className="ov-x" onClick={onClose} aria-label={L('Kapat', 'Close', '关闭')} title={L('Kapat (Esc)', 'Close (Esc)', '关闭（Esc）')}>
            <Icon name="x" size={16} />
          </button>
        </header>
        {props.children !== undefined && props.children !== null && <div className="ov-body">{props.children}</div>}
        {props.footer && <footer className="ov-foot">{props.footer}</footer>}
      </div>
    </div>,
    document.body
  )
}

/* ------------------------------------------------------------------ Onay penceresi */

export interface ConfirmOpts {
  title: string
  message?: ReactNode
  ok?: string
  cancel?: string
  /** Silme gibi geri alınamaz işler: kırmızı düğme ve uyarı simgesi */
  danger?: boolean
}
type Pending = { o: ConfirmOpts; res: (v: boolean) => void }
let push: ((p: Pending) => void) | null = null

/** window.confirm yerine: temaya uyan, animasyonlu onay. Sunucu yoksa sistem onayına düşer. */
export function confirmDialog(o: ConfirmOpts | string): Promise<boolean> {
  const opts = typeof o === 'string' ? { title: o } : o
  if (!push) return Promise.resolve(window.confirm(opts.message && typeof opts.message === 'string' ? `${opts.title}\n\n${opts.message}` : opts.title))
  return new Promise((res) => push!({ o: opts, res }))
}

/** Uygulamada bir kez çizilir; confirmDialog çağrılarını gösterir */
export function ConfirmHost() {
  const [cur, setCur] = useState<Pending | null>(null)
  const [open, setOpen] = useState(false)
  const settled = useRef(true)
  useEffect(() => {
    push = (p) => {
      settled.current = false
      setCur(p)
      setOpen(true)
    }
    return () => {
      push = null
    }
  }, [])
  const done = useCallback(
    (v: boolean) => {
      if (settled.current) return
      settled.current = true
      cur?.res(v)
      setOpen(false)
    },
    [cur]
  )
  const o = cur?.o
  return (
    <Modal
      open={open}
      onClose={() => done(false)}
      size="sm"
      tone={o?.danger ? 'danger' : undefined}
      icon={<Icon name={o?.danger ? 'alert' : 'info'} size={18} />}
      title={o?.title ?? ''}
      footer={
        <>
          <button className="btn ghost" onClick={() => done(false)}>
            {o?.cancel ?? L('Vazgeç', 'Cancel', '取消')}
          </button>
          <button className={`btn ${o?.danger ? 'danger-solid' : 'primary'}`} autoFocus onClick={() => done(true)}>
            {o?.ok ?? (o?.danger ? L('Sil', 'Delete', '删除') : L('Tamam', 'OK', '确定'))}
          </button>
        </>
      }
    >
      {o?.message ? <div className="ov-msg">{o.message}</div> : null}
    </Modal>
  )
}

/* ------------------------------------------------------------------ Başlıklar */

/** Sayfa başlığı: kısa bir satır görünür, uzun açıklama başlığın yanındaki ipucunda */
export function PageHead({ title, lead, info, icon, children }: { title: ReactNode; lead?: ReactNode; info?: ReactNode; icon?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-head ph">
      {icon && <span className="ph-icon">{icon}</span>}
      <div className="ph-text">
        <h1>
          {title}
          {info && <Tip text={info} wide />}
        </h1>
        {lead && <p className="ph-lead">{lead}</p>}
      </div>
      {children && <div className="ph-actions">{children}</div>}
    </header>
  )
}

/**
 * Uzun açıklamayı ikiye böler: kısa ilk cümle görünür kalır, metnin tamamı ipucuna gider.
 * Kısa metin olduğu gibi alt yazı olur; metin olmayan içerik (bağlantı, kod) ipucuna taşınır.
 */
export function splitDesc(d: ReactNode): { sub?: ReactNode; info?: ReactNode } {
  if (d === undefined || d === null || d === false || d === '') return {}
  if (typeof d !== 'string') return { info: d }
  if (d.length <= 110) return { sub: d }
  const m = d.match(/^(.{16,120}?[.!?])\s/)
  return m ? { sub: m[1], info: d } : { info: d }
}

/** Kart başlığı: başlık + ipucu + (isteğe bağlı) tek satırlık alt yazı + sağda düğmeler */
export function CardHead({ title, info, sub, desc, children }: { title: ReactNode; info?: ReactNode; sub?: ReactNode; desc?: ReactNode; children?: ReactNode }) {
  const auto = desc !== undefined ? splitDesc(desc) : {}
  const tip = info ?? auto.info
  const line = sub ?? auto.sub
  return (
    <div className="card-head">
      <div className="ch-text">
        <h2>
          {title}
          {tip && <Tip text={tip} wide />}
        </h2>
        {line && <p className="ch-sub">{line}</p>}
      </div>
      {children && <div className="ch-actions">{children}</div>}
    </div>
  )
}

/** Boş durum: simge + başlık + kısa açıklama + düğme */
export function Empty({ icon, title, text, children }: { icon?: ReactNode; title: ReactNode; text?: ReactNode; children?: ReactNode }) {
  return (
    <div className="empty-state">
      {icon && <span className="es-icon">{icon}</span>}
      <b>{title}</b>
      {text && <p>{text}</p>}
      {children && <div className="es-actions">{children}</div>}
    </div>
  )
}
