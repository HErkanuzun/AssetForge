// SPDX-License-Identifier: AGPL-3.0-only
// Açılır kapanır bölüm kartı: başlık, kısa açıklama, kapalıyken doluluk özeti, sağda eylemler. Açık / kapalı hali
// bölüm kimliğiyle hatırlanır. Uzun formları (Proje Kitabı, Oyun Tasarımı) taranabilir bloklara böler.
import { useEffect, useState, type ReactNode } from 'react'
import { L } from '../../../shared/i18n'
import { Icon, type IconName } from './icons'

const key = (id: string) => `forge.fold.${id}`
function readOpen(id: string, def: boolean): boolean {
  try {
    const v = localStorage.getItem(key(id))
    return v === null ? def : v === '1'
  } catch {
    return def
  }
}

/** Dolu alan sayısı: boş olmayan metin, liste ya da sayı */
export function filled(values: unknown[]): { n: number; of: number } {
  const ok = (v: unknown) => (typeof v === 'string' ? v.trim().length > 0 : Array.isArray(v) ? v.length > 0 : typeof v === 'number' ? Number.isFinite(v) && v !== 0 : !!v)
  return { n: values.filter(ok).length, of: values.length }
}

export function Fold(props: {
  id: string
  title: ReactNode
  icon?: IconName
  desc?: string
  /** Doluluk: kapalıyken ve başlıkta halka olarak görünür */
  progress?: { n: number; of: number }
  /** Kapalıyken başlığın altında görünen kısa önizleme */
  preview?: string
  actions?: ReactNode
  defaultOpen?: boolean
  className?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(() => readOpen(props.id, props.defaultOpen ?? true))
  // Açılma bitince taşmaya izin ver (ipuçları, odak halkaları kırpılmasın)
  const [settled, setSettled] = useState(open)
  useEffect(() => {
    if (!open) return setSettled(false)
    const t = setTimeout(() => setSettled(true), 240)
    return () => clearTimeout(t)
  }, [open])
  const toggle = () =>
    setOpen((o) => {
      try {
        localStorage.setItem(key(props.id), o ? '0' : '1')
      } catch {
        /* depolama kapalı */
      }
      return !o
    })
  const p = props.progress
  const done = p && p.of > 0 && p.n >= p.of
  return (
    <section className={`card fold ${open ? 'open' : ''} ${settled ? 'settled' : ''} ${props.className ?? ''}`}>
      <header className="fold-head">
        <button type="button" className="fold-toggle" onClick={toggle} aria-expanded={open}>
          {props.icon && (
            <span className="fold-icon">
              <Icon name={props.icon} size={16} />
            </span>
          )}
          <span className="fold-text">
            <h2>{props.title}</h2>
            {open ? props.desc && <small>{props.desc}</small> : <small className="fold-preview">{props.preview || props.desc || L('Açmak için tıklayın', 'Click to open', '点击打开')}</small>}
          </span>
          {p && p.of > 0 && (
            <span className={`fold-prog ${done ? 'done' : ''}`} title={L(`${p.n}/${p.of} alan dolu`, `${p.n}/${p.of} fields filled`, `${p.n}/${p.of} 个字段已填写`)}>
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
                <circle cx="9" cy="9" r="7" className="fp-track" />
                <circle cx="9" cy="9" r="7" className="fp-fill" strokeDasharray={`${(p.n / p.of) * 44} 44`} />
              </svg>
              {p.n}/{p.of}
            </span>
          )}
          <Icon name="chevron" size={14} className="fold-caret" />
        </button>
        {props.actions && open && <div className="fold-actions">{props.actions}</div>}
      </header>
      <div className="fold-body">
        <div className="fold-inner">{props.children}</div>
      </div>
    </section>
  )
}
