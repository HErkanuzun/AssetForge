// SPDX-License-Identifier: AGPL-3.0-only
// Sağ tık menüsü: listelerde düzenle / üret / sil gibi işler geniş panellere gitmeden tek yerden yapılır. Uygulamada
// tek kopya çizilir (ContextMenuHost); her yer openContextMenu(e, öğeler) ya da openMenuAt(öğe, öğeler) çağırır.
// Klavye: ↑ ↓ gez, → alt menüyü aç, ← geri, Enter seç, Esc kapat. Menü tuşu / Shift+F10 da onContextMenu'yu tetikler.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon, type IconName } from './icons'

export interface MenuItem {
  label: string
  icon?: IconName
  /** Sağda soluk yazı: kısayol ya da sayı */
  hint?: string
  danger?: boolean
  disabled?: boolean
  /** Seçili seçenek (alt menülerde: geçerli durum, öncelik…) */
  checked?: boolean
  onSelect?: () => unknown
  /** Alt menü */
  items?: MenuEntry[]
}
/** 'sep' ayraçtır; false / null / undefined atlanır, böylece koşullu öğeler satır içinde yazılabilir */
export type MenuEntry = MenuItem | 'sep' | false | null | undefined
type Row = MenuItem | 'sep'

interface Panel {
  rows: Row[]
  x: number
  y: number
  /** Alt menü: üst öğenin kutusu (sığmazsa sola açılır) */
  from?: DOMRect
  active: number
  /** Kök menü: kapanınca çağrılır (düğmenin açık görünümü için) */
  onClose?: () => void
  /** Kök menünün bağlı olduğu düğme: yeniden tıklanınca menü kapanır */
  anchor?: Element
  /** Alt menü: üst menüde onu açan satır */
  opener?: number
}

let push: ((p: Panel | null) => void) | null = null
let current: Panel | null = null

/** Ayraçları temizler: baştaki, sondaki ve art arda gelenler atılır */
export function menuRows(entries: MenuEntry[]): Row[] {
  const out: Row[] = []
  for (const e of entries) {
    if (!e) continue
    if (e === 'sep') {
      if (out.length && out[out.length - 1] !== 'sep') out.push('sep')
    } else out.push(e)
  }
  while (out[out.length - 1] === 'sep') out.pop()
  return out
}

const firstEnabled = (rows: Row[], from = 0, step = 1): number => {
  for (let i = 0, k = from; i < rows.length; i++, k = (k + step + rows.length) % rows.length) {
    const r = rows[k]
    if (r !== 'sep' && !r.disabled) return k
  }
  return -1
}

type MouseLike = { clientX: number; clientY: number; preventDefault(): void; stopPropagation(): void; currentTarget?: EventTarget | null }

/** Sağ tıkta çağrılır: tarayıcının kendi menüsü çıkmaz. Klavyeyle açıldıysa (konum 0,0) öğenin altına yerleşir */
export function openContextMenu(e: MouseLike, entries: MenuEntry[]): void {
  const rows = menuRows(entries)
  if (!rows.length || !push) return
  e.preventDefault()
  e.stopPropagation()
  let { clientX: x, clientY: y } = e
  const el = e.currentTarget instanceof Element ? e.currentTarget : null
  if (x === 0 && y === 0 && el) {
    const r = el.getBoundingClientRect()
    x = r.left + Math.min(24, r.width / 2)
    y = r.top + Math.min(r.height, 28)
  }
  push({ rows, x, y, active: -1 })
}

/** Bir düğmeye bağlı menü (ör. sol alttaki proje kutusu): düğmenin üstüne ya da altına açılır */
export function openMenuAt(el: Element, entries: MenuEntry[], place: 'below' | 'above' = 'below', onClose?: () => void): void {
  if (current?.anchor === el) {
    push?.(null)
    return
  }
  const rows = menuRows(entries)
  if (!rows.length || !push) return onClose?.()
  const r = el.getBoundingClientRect()
  push({
    rows,
    x: r.left,
    y: place === 'below' ? r.bottom + 4 : r.top - 4,
    active: firstEnabled(rows),
    from: place === 'above' ? new DOMRect(r.left, r.top, 0, 0) : undefined,
    onClose,
    anchor: el
  })
}

export function ContextMenuHost() {
  const [stack, setStack] = useState<Panel[]>([])
  const refs = useRef<(HTMLDivElement | null)[]>([])
  const close = useCallback(() => setStack([]), [])
  // Fareyle gezinti kısa bir gecikmeyle alt menü açar / kapatır: alt menüye çaprazdan giderken üstünden geçilen
  // satırlar açık alt menüyü değiştirmesin
  const hover = useRef(0)
  const later = (f: () => void) => {
    clearTimeout(hover.current)
    hover.current = window.setTimeout(f, 140)
  }
  useEffect(() => () => clearTimeout(hover.current), [])
  useEffect(() => {
    if (!stack.length) clearTimeout(hover.current)
  }, [stack.length])

  useEffect(() => {
    push = (p) => setStack(p ? [p] : [])
    return () => {
      push = null
    }
  }, [])

  // Kök menü değişince ya da kapanınca öncekinin onClose'u çağrılır
  const rootClose = stack[0]?.onClose
  const rootAnchor = stack[0]?.anchor
  useEffect(() => {
    current = stack[0] ?? null
  })
  useEffect(() => () => rootClose?.(), [rootClose, rootAnchor])

  const choose = useCallback(
    (level: number, index: number, from?: DOMRect) => {
      const row = stack[level]?.rows[index]
      if (!row || row === 'sep' || row.disabled) return
      if (row.items) {
        const rows = menuRows(row.items)
        if (!rows.length) return
        const r = from ?? refs.current[level]?.querySelectorAll<HTMLElement>('.cm-item')[rowIndexToItem(stack[level].rows, index)]?.getBoundingClientRect()
        if (!r) return
        setStack((s) => [...s.slice(0, level), { ...s[level], active: index }, { rows, x: r.right, y: r.top - 5, from: r, active: firstEnabled(rows), opener: index }])
        return
      }
      setStack([])
      // Menü kapandıktan sonra çalışsın: onay penceresi açılırsa odak menüde kalmasın
      if (row.onSelect) setTimeout(() => void row.onSelect!(), 0)
    },
    [stack]
  )

  // Dışarı tıklayınca, pencere kayınca ya da boyut değişince kapanır
  useEffect(() => {
    if (!stack.length) return
    const down = (e: MouseEvent) => {
      const t = e.target as Node
      // Bağlı düğmeye basılırsa kapatmayı onun tıklaması yapar (aç/kapa)
      if (stack[0].anchor?.contains(t)) return
      if (!refs.current.some((el) => el && el.contains(t))) close()
    }
    const key = (e: KeyboardEvent) => {
      const level = stack.length - 1
      const top = stack[level]
      if (e.key === 'Escape') {
        e.preventDefault()
        if (level > 0) setStack((s) => s.slice(0, -1))
        else close()
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const step = e.key === 'ArrowDown' ? 1 : -1
        const next = firstEnabled(top.rows, top.active < 0 ? (step > 0 ? 0 : top.rows.length - 1) : (top.active + step + top.rows.length) % top.rows.length, step)
        setStack((s) => s.map((p, i) => (i === level ? { ...p, active: next } : p)))
      } else if (e.key === 'ArrowRight') {
        const row = top.rows[top.active]
        if (row && row !== 'sep' && row.items) {
          e.preventDefault()
          choose(level, top.active)
        }
      } else if (e.key === 'ArrowLeft' && level > 0) {
        e.preventDefault()
        setStack((s) => s.slice(0, -1))
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (top.active >= 0) {
          e.preventDefault()
          choose(level, top.active)
        }
      } else if (e.key === 'Tab') close()
    }
    const away = () => close()
    // Uzun alt menü kendi içinde kayar; dışarıda tekerlek menüyü kapatır
    const wheel = (e: WheelEvent) => {
      if (!refs.current.some((el) => el && el.contains(e.target as Node))) close()
    }
    window.addEventListener('mousedown', down, true)
    window.addEventListener('keydown', key, true)
    window.addEventListener('resize', away)
    window.addEventListener('blur', away)
    window.addEventListener('wheel', wheel, { passive: true })
    return () => {
      window.removeEventListener('mousedown', down, true)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('resize', away)
      window.removeEventListener('blur', away)
      window.removeEventListener('wheel', wheel)
    }
  }, [stack, close, choose])

  // Ekrana sığdır: sağa taşan sola, alta taşan yukarı kayar; alt menü sığmazsa üst menünün soluna açılır
  useLayoutEffect(() => {
    stack.forEach((p, i) => {
      const el = refs.current[i]
      if (!el) return
      const w = el.offsetWidth
      const h = el.offsetHeight
      const pad = 8
      let x = p.x
      let y = p.y
      if (p.from && i > 0) {
        if (x + w > innerWidth - pad) x = p.from.left - w
      } else if (p.from) {
        y = p.from.top - h - 4
      }
      if (x + w > innerWidth - pad) x = innerWidth - w - pad
      if (y + h > innerHeight - pad) y = Math.max(pad, innerHeight - h - pad)
      el.style.left = `${Math.max(pad, x)}px`
      el.style.top = `${Math.max(pad, y)}px`
      el.style.visibility = 'visible'
    })
  }, [stack])

  if (!stack.length) return null
  return (
    <>
      {stack.map((p, level) => (
        <div
          key={level}
          ref={(el) => {
            refs.current[level] = el
          }}
          className="cm"
          role="menu"
          style={{ left: p.x, top: p.y, visibility: 'hidden' }}
          onContextMenu={(e) => e.preventDefault()}
          onMouseEnter={() => {
            if (level === 0 || p.opener === undefined) return
            // Alt menüye varıldı: bekleyen değişikliği bırak, üst menüde açan satır seçili kalsın
            clearTimeout(hover.current)
            setStack((s) => s.map((x, k) => (k === level - 1 ? { ...x, active: p.opener! } : x)))
          }}
        >
          {p.rows.map((r, i) =>
            r === 'sep' ? (
              <div key={`s${i}`} className="cm-sep" role="separator" />
            ) : (
              <button
                key={`${i}-${r.label}`}
                type="button"
                role="menuitem"
                className={`cm-item${r.danger ? ' danger' : ''}${p.active === i ? ' active' : ''}`}
                disabled={r.disabled}
                aria-haspopup={r.items ? 'menu' : undefined}
                aria-checked={r.checked}
                onMouseEnter={(e) => {
                  if (r.disabled) return
                  const rect = e.currentTarget.getBoundingClientRect()
                  setStack((s) => s.map((x, k) => (k === level ? { ...x, active: i } : x)))
                  if (r.items && stack[level + 1]?.opener === i) return clearTimeout(hover.current)
                  later(() => (r.items ? choose(level, i, rect) : setStack((s) => s.slice(0, level + 1))))
                }}
                onClick={(e) => choose(level, i, e.currentTarget.getBoundingClientRect())}
              >
                <span className="cm-ico">{r.checked ? <Icon name="check" size={14} strokeWidth={2.6} /> : r.icon ? <Icon name={r.icon} size={14} /> : null}</span>
                <span className="cm-label">{r.label}</span>
                {r.items ? <Icon name="chevron" size={12} className="cm-more" /> : r.hint ? <span className="cm-hint">{r.hint}</span> : null}
              </button>
            )
          )}
        </div>
      ))}
    </>
  )
}

/** Ayraçlar düğme olmadığından satır sırasını düğme sırasına çevirir */
function rowIndexToItem(rows: Row[], index: number): number {
  let n = 0
  for (let i = 0; i < index; i++) if (rows[i] !== 'sep') n++
  return n
}
