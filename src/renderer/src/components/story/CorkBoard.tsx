// SPDX-License-Identifier: AGPL-3.0-only
// Mantar pano: iğneli not kartları, sürükle-bırak, kartlar arasında kırmızı ip, yakınlaştırma
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import type { CardColor, StoryCard, StoryLink, StoryRoom } from '../../../../shared/types'
import { BOARD_H, BOARD_W, CARD_COLORS, CARD_COLOR_LABEL, CARD_H, CARD_W, arrangeByChapter, makeCards } from '../../../../shared/story'
import { newId } from '../../../../shared/design'
import { L } from '../../../../shared/i18n'
import { Icon } from '../icons'
import { confirmDialog } from '../overlay'

interface Props {
  room: StoryRoom
  set: (patch: Partial<StoryRoom>) => void
  onAi: () => void
  aiDisabled?: boolean
}

const ZOOMS = [0.5, 0.65, 0.8, 1, 1.15]
/** İğnenin panodaki yeri: kartın merkezi etrafında kartla birlikte döner */
const pin = (c: { x: number; y: number; rot?: number }) => {
  const a = ((c.rot ?? 0) * Math.PI) / 180
  const dy = 14 - CARD_H / 2
  return { x: c.x + CARD_W / 2 - dy * Math.sin(a), y: c.y + CARD_H / 2 + dy * Math.cos(a) }
}

/** İpin sarkan eğrisi (iki iğne arasında, uzunluğa göre sarkar) */
export function stringPath(a: { x: number; y: number }, b: { x: number; y: number }): string {
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  const sag = 26 + Math.hypot(b.x - a.x, b.y - a.y) * 0.12
  return `M ${a.x} ${a.y} Q ${mx} ${my + sag} ${b.x} ${b.y}`
}

export function CorkBoard({ room, set, onAi, aiDisabled }: Props) {
  const [zoom, setZoom] = useState(() => {
    const v = Number(localStorage.getItem('forge.story.zoom'))
    return ZOOMS.includes(v) ? v : 0.8
  })
  const [sel, setSel] = useState<string | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [linkFrom, setLinkFrom] = useState<string | null>(null)
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number; x: number; y: number } | null>(null)
  const [hoverLink, setHoverLink] = useState<string | null>(null)
  const inner = useRef<HTMLDivElement>(null)

  useEffect(() => {
    try {
      localStorage.setItem('forge.story.zoom', String(zoom))
    } catch {
      /* depolama kapalı */
    }
  }, [zoom])

  // Esc: ip bağlamayı ya da düzenlemeyi bırak
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setLinkFrom(null)
      setEditing(null)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])

  const cards = useMemo(() => (drag ? room.cards.map((c) => (c.id === drag.id ? { ...c, x: drag.x, y: drag.y } : c)) : room.cards), [room.cards, drag])
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards])
  const chapterName = (id?: string) => {
    const i = room.chapters.findIndex((c) => c.id === id)
    return i < 0 ? '' : room.chapters[i].title || L(`Bölüm ${i + 1}`, `Chapter ${i + 1}`, `第 ${i + 1} 章`)
  }

  const setCard = (id: string, patch: Partial<StoryCard>) => set({ cards: room.cards.map((c) => (c.id === id ? { ...c, ...patch } : c)) })
  const removeCard = async (id: string) => {
    const c = room.cards.find((x) => x.id === id)
    if (
      c &&
      (c.title || c.text) &&
      !(await confirmDialog({ title: L('Kart silinsin mi?', 'Delete the card?', '删除这张卡片？'), message: c.title || c.text.slice(0, 80), ok: L('Sil', 'Delete', '删除'), danger: true }))
    )
      return
    set({ cards: room.cards.filter((x) => x.id !== id), links: room.links.filter((l) => l.from !== id && l.to !== id) })
    setSel(null)
  }
  const addCard = (color: CardColor = 'yellow') => {
    const el = inner.current?.parentElement
    // Görünen alanın sol üstüne yakın bir boş yer
    const origin = el ? { x: Math.max(20, el.scrollLeft / zoom + 40), y: Math.max(20, el.scrollTop / zoom + 40) } : undefined
    const [c] = makeCards(room.cards, [{ title: '', text: '', color }])
    const placed = origin ? { ...c, ...nearFree(room.cards, origin) } : c
    set({ cards: [...room.cards, placed] })
    setSel(placed.id)
    setEditing(placed.id)
  }

  const boardPoint = (e: { clientX: number; clientY: number }) => {
    const r = inner.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / zoom, y: (e.clientY - r.top) / zoom }
  }

  const down = (e: RPointerEvent, c: StoryCard) => {
    if (e.button !== 0 || editing === c.id) return
    if ((e.target as HTMLElement).closest?.('button, input, textarea, select')) return
    if (linkFrom) {
      e.preventDefault()
      if (linkFrom !== c.id && !room.links.some((l) => (l.from === linkFrom && l.to === c.id) || (l.from === c.id && l.to === linkFrom))) {
        const link: StoryLink = { id: newId('link'), from: linkFrom, to: c.id }
        set({ links: [...room.links, link] })
      }
      setLinkFrom(null)
      return
    }
    const p = boardPoint(e)
    try {
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    } catch {
      /* işaretçi yakalanamadı: sürükleme pano olaylarıyla yine çalışır */
    }
    setSel(c.id)
    setDrag({ id: c.id, dx: p.x - c.x, dy: p.y - c.y, x: c.x, y: c.y })
  }
  const move = (e: RPointerEvent) => {
    if (!drag) return
    const p = boardPoint(e)
    const x = Math.round(Math.min(BOARD_W - CARD_W, Math.max(0, p.x - drag.dx)))
    const y = Math.round(Math.min(BOARD_H - CARD_H, Math.max(0, p.y - drag.dy)))
    if (x !== drag.x || y !== drag.y) setDrag({ ...drag, x, y })
  }
  const up = () => {
    if (!drag) return
    const c = room.cards.find((x) => x.id === drag.id)
    if (c && (c.x !== drag.x || c.y !== drag.y)) {
      // Sürüklenen kart en üste çıksın
      set({ cards: [...room.cards.filter((x) => x.id !== drag.id), { ...c, x: drag.x, y: drag.y }] })
    }
    setDrag(null)
  }

  const removeLink = async (id: string) => {
    if (await confirmDialog({ title: L('İp kaldırılsın mı?', 'Remove the string?', '移除这根红线？'), ok: L('Kaldır', 'Remove', '移除') })) set({ links: room.links.filter((l) => l.id !== id) })
  }

  const zoomStep = (d: number) => setZoom((z) => ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, ZOOMS.indexOf(z) + d))])
  const selected = sel ? byId.get(sel) : undefined

  return (
    <div className="cork-wrap">
      <div className="cork-tools">
        <div className="cork-add">
          <button className="btn primary" onClick={() => addCard('yellow')}>
            <Icon name="plus" size={14} /> {L('Kart', 'Card', '新建卡片')}
          </button>
          <span className="cork-swatches">
            {CARD_COLORS.map((c) => (
              <button
                key={c}
                className={`sw sw-${c}`}
                title={L(`${CARD_COLOR_LABEL[c]} kart ekle`, `Add a ${CARD_COLOR_LABEL[c].toLowerCase()} card`, `添加一张${CARD_COLOR_LABEL[c].toLowerCase()}卡片`)}
                onClick={() => addCard(c)}
              />
            ))}
          </span>
        </div>
        <button className="btn ai-fill-btn" onClick={onAi} disabled={aiDisabled}>
          <Icon name="wand" size={14} /> {L('Yapay zekâ ile kart öner', 'Suggest cards with AI', '用 AI 推荐卡片')}
        </button>
        <button
          className="btn ghost"
          disabled={!room.cards.length}
          title={L('Kartları bağlı oldukları bölümlerin sütunlarına dizer', 'Lines the cards up in columns by chapter', '按章节把卡片排成列')}
          onClick={() => set({ cards: arrangeByChapter(room) })}
        >
          <Icon name="grid" size={14} /> {L('Bölümlere göre diz', 'Arrange by chapter', '按章节排列')}
        </button>
        <span className="grow" />
        {linkFrom && (
          <span className="cork-hint">{L('İpi bağlamak için ikinci karta tıklayın (Esc: vazgeç)', 'Click a second card to tie the string (Esc: cancel)', '点击第二张卡片连上红线（Esc：取消）')}</span>
        )}
        <div className="cork-zoom">
          <button className="btn ghost icon-only" onClick={() => zoomStep(-1)} title={L('Uzaklaş', 'Zoom out', '缩小')}>
            −
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button className="btn ghost icon-only" onClick={() => zoomStep(1)} title={L('Yakınlaş', 'Zoom in', '放大')}>
            +
          </button>
        </div>
      </div>

      <div className="cork-scroll" onPointerDown={(e) => e.target === e.currentTarget && (setSel(null), setEditing(null))}>
        <div className="cork-sizer" style={{ width: BOARD_W * zoom, height: BOARD_H * zoom }}>
          <div
            ref={inner}
            className={`cork ${linkFrom ? 'linking' : ''}`}
            style={{ width: BOARD_W, height: BOARD_H, transform: `scale(${zoom})` }}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) {
                setSel(null)
                setEditing(null)
              }
            }}
          >
            <svg className="cork-strings" width={BOARD_W} height={BOARD_H}>
              <defs>
                <filter id="string-shadow" x="-5%" y="-5%" width="110%" height="120%">
                  <feDropShadow dx="0" dy="3" stdDeviation="2" floodOpacity="0.35" />
                </filter>
                <radialGradient id="pin-head" cx="35%" cy="30%" r="70%">
                  <stop offset="0%" stopColor="#ff8a8a" />
                  <stop offset="45%" stopColor="#d62f3a" />
                  <stop offset="100%" stopColor="#7c1219" />
                </radialGradient>
              </defs>
              {room.links.map((l) => {
                const a = byId.get(l.from)
                const b = byId.get(l.to)
                if (!a || !b) return null
                const d = stringPath(pin(a), pin(b))
                return (
                  <g
                    key={l.id}
                    className={`string ${hoverLink === l.id ? 'hot' : ''}`}
                    onPointerEnter={() => setHoverLink(l.id)}
                    onPointerLeave={() => setHoverLink(null)}
                    onClick={() => removeLink(l.id)}
                  >
                    <path d={d} className="string-hit" />
                    <path d={d} className="string-line" filter="url(#string-shadow)" />
                  </g>
                )
              })}
              {/* İpin bağlandığı iğne başları ipin üstünde görünsün */}
              {[...new Set(room.links.flatMap((l) => [l.from, l.to]))].map((id) => {
                const c = byId.get(id)
                if (!c) return null
                const p = pin(c)
                return <circle key={`pin-${id}`} cx={p.x} cy={p.y} r={7} className="string-pin" />
              })}
            </svg>
            {cards.map((c) => {
              const isEdit = editing === c.id
              return (
                <div
                  key={c.id}
                  className={`note note-${c.color} ${sel === c.id ? 'sel' : ''} ${drag?.id === c.id ? 'dragging' : ''} ${linkFrom === c.id ? 'link-src' : ''}`}
                  style={{ left: c.x, top: c.y, width: CARD_W, minHeight: CARD_H, ['--rot' as string]: `${c.rot}deg` }}
                  onPointerDown={(e) => down(e, c)}
                  onDoubleClick={() => setEditing(c.id)}
                >
                  <span className="pin" />
                  {isEdit ? (
                    <div className="note-edit">
                      <input
                        className="note-title-in"
                        autoFocus
                        value={c.title}
                        placeholder={L('Başlık', 'Title', '标题')}
                        onChange={(e) => setCard(c.id, { title: e.target.value })}
                        onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget.nextElementSibling as HTMLTextAreaElement | null)?.focus()}
                      />
                      <textarea
                        className="note-text-in"
                        rows={4}
                        value={c.text}
                        placeholder={L('Ne oluyor?', 'What happens?', '发生了什么？')}
                        onChange={(e) => setCard(c.id, { text: e.target.value })}
                      />
                      <button className="btn ghost small" onClick={() => setEditing(null)}>
                        {L('Tamam', 'Done', '完成')}
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="note-title">{c.title || <span className="muted">{L('Başlıksız', 'Untitled', '无标题')}</span>}</div>
                      {c.text && <div className="note-text">{c.text}</div>}
                      {c.chapterId && <div className="note-chapter">{chapterName(c.chapterId)}</div>}
                    </>
                  )}
                </div>
              )
            })}
            {selected && !drag && editing !== selected.id && (
              <div className="note-menu" style={{ left: selected.x, top: Math.max(0, selected.y - 46) }} onPointerDown={(e) => e.stopPropagation()}>
                {CARD_COLORS.map((col) => (
                  <button key={col} className={`sw sw-${col} ${selected.color === col ? 'on' : ''}`} title={CARD_COLOR_LABEL[col]} onClick={() => setCard(selected.id, { color: col })} />
                ))}
                <select
                  value={selected.chapterId ?? ''}
                  title={L('Bağlı bölüm', 'Chapter', '章节')}
                  onChange={(e) => setCard(selected.id, e.target.value ? { chapterId: e.target.value } : { chapterId: undefined })}
                >
                  <option value="">{L('Bölüm yok', 'No chapter', '无章节')}</option>
                  {room.chapters.map((ch, i) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.title || L(`Bölüm ${i + 1}`, `Chapter ${i + 1}`, `第 ${i + 1} 章`)}
                    </option>
                  ))}
                </select>
                <button className="nm-btn" title={L('Düzenle', 'Edit', '编辑')} onClick={() => setEditing(selected.id)}>
                  <Icon name="edit" size={13} />
                </button>
                <button className="nm-btn" title={L('Kırmızı iple başka karta bağla', 'Tie a red string to another card', '用红线连接到另一张卡片')} onClick={() => setLinkFrom(selected.id)}>
                  <Icon name="link" size={13} />
                </button>
                <button className="nm-btn danger" title={L('Sil', 'Delete', '删除')} onClick={() => removeCard(selected.id)}>
                  <Icon name="trash" size={13} />
                </button>
              </div>
            )}
            {!room.cards.length && (
              <div className="cork-empty">
                <b>{L('Pano boş', 'The board is empty', '软木板还是空的')}</b>
                <span>
                  {L(
                    'Sahneleri, fikirleri ve ipuçlarını kartlara yazın; sürükleyip dizin, kırmızı iple bağlayın.',
                    'Write scenes, ideas and clues on cards; drag them around and tie them with red string.',
                    '把场景、想法和线索写在卡片上；随意拖动排布，用红线把它们连起来。'
                  )}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/** origin'e en yakın boş yer (yeni kart görünen alanda çıksın) */
function nearFree(cards: StoryCard[], origin: { x: number; y: number }): { x: number; y: number } {
  for (let r = 0; r < 12; r++) {
    for (let i = 0; i <= r; i++) {
      const x = Math.round(Math.min(BOARD_W - CARD_W, origin.x + i * (CARD_W + 30)))
      const y = Math.round(Math.min(BOARD_H - CARD_H, origin.y + (r - i) * (CARD_H + 30)))
      if (!cards.some((c) => Math.abs(c.x - x) < CARD_W * 0.7 && Math.abs(c.y - y) < CARD_H * 0.7)) return { x, y }
    }
  }
  return origin
}
