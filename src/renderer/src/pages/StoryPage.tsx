// SPDX-License-Identifier: AGPL-3.0-only
// Hikâye Odası: yazı masası (bölümler), mantar pano ve hikâye döngüleri; her yerde yapay zekâ yardımı
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { ChapterStatus, StoryChapter, StoryRoom } from '../../../shared/types'
import { STATUS_LABEL, makeCards, normalizeStoryRoom, readingMinutes, totals, wordCount, type StoryAiResponse } from '../../../shared/story'
import { newId } from '../../../shared/design'
import { enPlural, L, locale } from '../../../shared/i18n'
import { useStore } from '../store'
import { Icon } from '../components/icons'
import { Empty, PageHead, confirmDialog } from '../components/overlay'
import { CorkBoard } from '../components/story/CorkBoard'
import { StoryLoops } from '../components/story/StoryLoops'
import { StoryAiDialog, type StoryAiChoice, type StoryAiRequestUi } from '../components/story/StoryAiDialog'
import { isCloudMode } from '../cloud/DesktopNote'
import '../story.css'

type Tab = 'desk' | 'board' | 'loops'

const pref = (k: string, d: string) => {
  try {
    return localStorage.getItem(k) ?? d
  } catch {
    return d
  }
}
const savePref = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v)
  } catch {
    /* depolama kapalı */
  }
}

const chapterLabel = (c: StoryChapter | undefined, i: number) => c?.title || L(`Bölüm ${i + 1}`, `Chapter ${i + 1}`)
const joinText = (a: string, b: string) => (a.trim() ? `${a.replace(/\s+$/, '')}\n\n${b.trim()}` : b.trim())

export default function StoryPage() {
  const { project, update, toast } = useStore()
  const p = project!
  const room = useMemo(() => normalizeStoryRoom(p.storyRoom), [p.storyRoom])
  const [tab, setTab] = useState<Tab>(() => (['desk', 'board', 'loops'].includes(pref('forge.story.tab', 'desk')) ? (pref('forge.story.tab', 'desk') as Tab) : 'desk'))
  const [cur, setCur] = useState<string | null>(() => pref('forge.story.chapter', '') || null)
  const [ai, setAi] = useState<StoryAiRequestUi | null>(null)
  const [undo, setUndo] = useState<{ label: string; restore: () => void } | null>(null)
  const cloud = isCloudMode()

  const set = (patch: Partial<StoryRoom>) => update((pr) => ({ ...pr, storyRoom: { ...normalizeStoryRoom(pr.storyRoom), ...patch, updatedAt: Date.now() } }))
  const setChapter = (id: string, patch: Partial<StoryChapter>) =>
    update((pr) => {
      const r = normalizeStoryRoom(pr.storyRoom)
      return { ...pr, storyRoom: { ...r, chapters: r.chapters.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: Date.now() } : c)), updatedAt: Date.now() } }
    })
  const go = (t: Tab) => {
    setTab(t)
    savePref('forge.story.tab', t)
  }
  const chapter = room.chapters.find((c) => c.id === cur) ?? room.chapters[0]
  useEffect(() => {
    if (chapter && chapter.id !== cur) setCur(chapter.id)
    if (chapter) savePref('forge.story.chapter', chapter.id)
  }, [chapter, cur])
  useEffect(() => {
    if (!undo) return
    const t = window.setTimeout(() => setUndo(null), 30000)
    return () => window.clearTimeout(t)
  }, [undo])

  /** Bölüm metnini değiştirmeden önce geri alma noktası */
  const remember = (c: StoryChapter, label: string) => {
    const before = { text: c.text, summary: c.summary, title: c.title }
    setUndo({ label, restore: () => setChapter(c.id, before) })
  }

  const t = totals(room)
  const addChapter = (after?: StoryChapter): StoryChapter => {
    const c: StoryChapter = { id: newId('ch'), title: '', summary: '', text: '', status: 'idea' }
    const list = [...room.chapters]
    const i = after ? list.findIndex((x) => x.id === after.id) + 1 : list.length
    list.splice(i, 0, c)
    set({ chapters: list })
    setCur(c.id)
    return c
  }

  // ---- yapay zekâ önizleme ve uygulama
  const prose = (text: string) => (
    <div className="prose-preview">
      {text
        .split(/\n{2,}/)
        .filter((x) => x.trim())
        .map((para, i) => (
          <p key={i}>{para}</p>
        ))}
    </div>
  )
  const preview = (r: StoryAiResponse): ReactNode => {
    if (r.cards)
      return (
        <div className="cards-preview">
          {r.cards.map((c, i) => (
            <div key={i} className={`note mini note-${c.color}`}>
              <div className="note-title">{c.title}</div>
              <div className="note-text">{c.text}</div>
              {c.chapterId && (
                <div className="note-chapter">
                  {chapterLabel(
                    room.chapters.find((x) => x.id === c.chapterId),
                    room.chapters.findIndex((x) => x.id === c.chapterId)
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )
    if (r.chapters)
      return (
        <ol className="outline-preview">
          {r.chapters.map((c, i) => (
            <li key={i}>
              <b>{c.title}</b>
              <span>{c.summary}</span>
            </li>
          ))}
        </ol>
      )
    if (r.steps) {
      const circle = room.circles.find((c) => c.id === ai?.circleId)
      return (
        <ol className="outline-preview">
          {r.steps.map((s, i) => (
            <li key={i}>
              <b>{circle?.steps[i]?.title}</b>
              <span>{s}</span>
            </li>
          ))}
        </ol>
      )
    }
    return (
      <>
        {r.title && <h3 className="preview-title">{r.title}</h3>}
        {r.summary && <p className="preview-summary">{r.summary}</p>}
        {r.text && prose(r.text)}
        {r.text && <p className="small muted">{L(`${wordCount(r.text)} kelime`, `${wordCount(r.text)} ${enPlural(wordCount(r.text), 'word')}`)}</p>}
      </>
    )
  }

  const choices = (_r: StoryAiResponse): StoryAiChoice[] => {
    const req = ai
    if (!req) return []
    const c = room.chapters.find((x) => x.id === req.chapterId)
    switch (req.action) {
      case 'draft':
        return [
          ...(c && c.text.trim()
            ? [
                {
                  label: L('Sona ekle', 'Append'),
                  apply: (x: StoryAiResponse) => {
                    remember(c, L('Taslak eklendi', 'Draft appended'))
                    setChapter(c.id, { text: joinText(c.text, x.text ?? ''), summary: c.summary || x.summary || '', status: c.status === 'idea' ? 'draft' : c.status })
                  }
                }
              ]
            : []),
          {
            label: c?.text.trim() ? L('Yerine koy', 'Replace') : L('Bölüme yaz', 'Use it'),
            primary: true,
            apply: (x) => {
              if (!c) return
              remember(c, L('Taslak yazıldı', 'Draft written'))
              setChapter(c.id, { text: x.text ?? '', summary: c.summary || x.summary || '', status: c.status === 'idea' ? 'draft' : c.status })
            }
          }
        ]
      case 'continue':
        return [
          {
            label: L('Sona ekle', 'Append'),
            primary: true,
            apply: (x) => {
              if (!c) return
              remember(c, L('Devamı eklendi', 'Continuation added'))
              setChapter(c.id, { text: joinText(c.text, x.text ?? ''), status: c.status === 'idea' ? 'draft' : c.status })
            }
          }
        ]
      case 'expand':
      case 'rewrite':
        return [
          {
            label: req.selection ? L('Seçimin yerine koy', 'Replace the selection') : L('Bölümün yerine koy', 'Replace the chapter'),
            primary: true,
            apply: (x) => {
              if (!c) return
              remember(c, req.action === 'expand' ? L('Genişletildi', 'Expanded') : L('Yeniden yazıldı', 'Rewritten'))
              const sel = req.selection
              const text = sel && c.text.includes(sel) ? c.text.replace(sel, (x.text ?? '').trim()) : (x.text ?? '')
              setChapter(c.id, { text })
            }
          }
        ]
      case 'summarize':
        return [
          {
            label: L('Özeti kaydet', 'Save the summary'),
            primary: true,
            apply: (x) => c && setChapter(c.id, { summary: x.summary ?? '' })
          }
        ]
      case 'next':
        return [
          {
            label: L('Yeni bölüm olarak ekle', 'Add as a new chapter'),
            primary: true,
            apply: (x) => {
              const n: StoryChapter = { id: newId('ch'), title: x.title ?? '', summary: x.summary ?? '', text: x.text ?? '', status: 'draft', updatedAt: Date.now() }
              set({ chapters: [...room.chapters, n] })
              setCur(n.id)
              go('desk')
            }
          }
        ]
      case 'outline':
        return [
          {
            label: L('Bölümleri ekle', 'Add the chapters'),
            primary: true,
            apply: (x) => {
              const add = (x.chapters ?? []).map((ch): StoryChapter => ({ id: newId('ch'), title: ch.title, summary: ch.summary, text: '', status: 'idea' }))
              set({ chapters: [...room.chapters, ...add] })
              if (add[0]) setCur(add[0].id)
              go('desk')
            }
          }
        ]
      case 'cards':
        return [
          {
            label: L('Panoya as', 'Pin to the board'),
            primary: true,
            apply: (x) => set({ cards: [...room.cards, ...makeCards(room.cards, x.cards ?? [])] })
          }
        ]
      case 'circle':
        return [
          {
            label: L('Adımlara yaz', 'Fill the steps'),
            primary: true,
            apply: (x) => {
              const circle = room.circles.find((cc) => cc.id === req.circleId)
              if (!circle) return
              set({ circles: room.circles.map((cc) => (cc.id === circle.id ? { ...cc, steps: cc.steps.map((s, i) => ({ ...s, text: x.steps?.[i] ?? s.text })) } : cc)) })
            }
          }
        ]
    }
  }

  const head = (
    <PageHead
      icon={<Icon name="quill" size={22} />}
      title={L('Hikâye Odası', 'Story Room')}
      lead={
        <span className="story-stats">
          <span>{L(`${t.chapters} bölüm`, `${t.chapters} ${enPlural(t.chapters, 'chapter')}`)}</span>
          <span>{L(`${t.words.toLocaleString(locale())} kelime`, `${t.words.toLocaleString(locale())} ${enPlural(t.words, 'word')}`)}</span>
          <span>{L(`${room.cards.length} kart`, `${room.cards.length} ${enPlural(room.cards.length, 'card')}`)}</span>
          <span>{L(`${room.circles.length} döngü`, `${room.circles.length} ${enPlural(room.circles.length, 'loop')}`)}</span>
        </span>
      }
      info={L(
        'Bölüm bölüm yazın, yapay zekâyla genişletin ya da yeni bölüm ürettirin; sahneleri mantar panoda düzenleyin, hikâyeyi bir döngüye oturtun. Proje Kitabı ve Oyun Tasarımı’ndaki hikâye bilgisi yapay zekâya bağlam olarak gider.',
        'Write chapter by chapter, expand with AI or let it write the next chapter; arrange scenes on the cork board and fit the story to a loop. The Project Bible and the story in Game Design go to the AI as context.'
      )}
    >
      <div className="seg">
        <button className={tab === 'desk' ? 'on' : ''} onClick={() => go('desk')}>
          {L('Yazı masası', 'Writing desk')}
        </button>
        <button className={tab === 'board' ? 'on' : ''} onClick={() => go('board')}>
          {L('Mantar pano', 'Cork board')}
          {room.cards.length > 0 && <span className="n">{room.cards.length}</span>}
        </button>
        <button className={tab === 'loops' ? 'on' : ''} onClick={() => go('loops')}>
          {L('Döngüler', 'Loops')}
          {room.circles.length > 0 && <span className="n">{room.circles.length}</span>}
        </button>
      </div>
    </PageHead>
  )

  return (
    <div className={`page story tab-${tab}`}>
      {head}
      {tab === 'desk' && (
        <Desk
          room={room}
          chapter={chapter}
          cloud={cloud}
          undo={undo}
          clearUndo={() => setUndo(null)}
          select={setCur}
          set={set}
          setChapter={setChapter}
          addChapter={addChapter}
          openAi={setAi}
          exportMd={async () => {
            const f = await window.forge.story.exportMd(p)
            toast(L(`Kitap yazıldı: ${f}`, `Book written: ${f}`), 'ok')
            await window.forge.openPath(f)
          }}
        />
      )}
      {tab === 'board' && (
        <CorkBoard
          room={room}
          set={set}
          aiDisabled={cloud}
          onAi={() =>
            setAi({
              action: 'cards',
              title: L('Yapay zekâ ile kart öner', 'Suggest cards with AI'),
              sub: L('Sahneler, karakter anları, sırlar ve açık sorular', 'Scenes, character moments, reveals and open questions'),
              count: 8,
              examples: [
                L('İkinci perdeyi güçlendirecek sahneler', 'Scenes that strengthen the second act'),
                L('Kötü karakter için sırlar ve ipuçları', 'Secrets and clues for the villain'),
                L('Oyuncunun vereceği zor seçimler', 'Hard choices for the player')
              ]
            })
          }
        />
      )}
      {tab === 'loops' && (
        <StoryLoops
          room={room}
          set={set}
          aiDisabled={cloud}
          onAiFill={(id) => setAi({ action: 'circle', circleId: id, title: L('Döngüyü yapay zekâ ile doldur', 'Fill the loop with AI'), sub: room.circles.find((c) => c.id === id)?.name })}
          onOutline={(id) =>
            setAi({
              action: 'outline',
              circleId: id,
              count: 8,
              title: L('Döngüden bölüm planı', 'Chapter plan from the loop'),
              sub: L('Her bölüm için başlık ve kısa özet; metni sonra yazarsınız', 'A title and short summary per chapter; you write the text later')
            })
          }
        />
      )}
      <StoryAiDialog req={ai} onClose={() => setAi(null)} preview={preview} choices={choices} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Yazı masası

function Desk(props: {
  room: StoryRoom
  chapter?: StoryChapter
  cloud: boolean
  undo: { label: string; restore: () => void } | null
  clearUndo: () => void
  select: (id: string) => void
  set: (patch: Partial<StoryRoom>) => void
  setChapter: (id: string, patch: Partial<StoryChapter>) => void
  addChapter: (after?: StoryChapter) => StoryChapter
  openAi: (r: StoryAiRequestUi) => void
  exportMd: () => Promise<void>
}) {
  const { room, chapter: c, cloud, set, setChapter, openAi } = props
  const [focus, setFocus] = useState(() => pref('forge.story.focus', '0') === '1')
  const [voiceOpen, setVoiceOpen] = useState(false)
  const body = useRef<HTMLTextAreaElement>(null)
  const idx = c ? room.chapters.findIndex((x) => x.id === c.id) : -1

  // Metin kutusu içeriğe göre uzasın (kâğıt gibi)
  useLayoutEffect(() => {
    const el = body.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.max(420, el.scrollHeight)}px`
  }, [c?.text, c?.id, focus])

  const toggleFocus = () => {
    setFocus((f) => {
      savePref('forge.story.focus', f ? '0' : '1')
      return !f
    })
  }

  if (!room.chapters.length || !c) {
    return (
      <Empty
        icon={<Icon name="book" size={30} />}
        title={L('İlk bölümü yazın', 'Write the first chapter')}
        text={L(
          'Boş bir sayfayla başlayın ya da yapay zekâdan hikâyeniz için bölüm planı isteyin. Oyun Tasarımı’ndaki öncül ve karakterler bağlam olarak kullanılır.',
          'Start with a blank page, or ask the AI for a chapter plan. The premise and characters in Game Design are used as context.'
        )}
      >
        <button className="btn primary" onClick={() => props.addChapter()}>
          <Icon name="plus" size={14} /> {L('Boş bölüm', 'Blank chapter')}
        </button>
        <button
          className="btn ai-fill-btn"
          disabled={cloud}
          onClick={() =>
            openAi({
              action: 'outline',
              count: 8,
              title: L('Yapay zekâ ile bölüm planı', 'Chapter plan with AI'),
              examples: [L('Üç perdelik, 9 bölüm', 'Three acts, 9 chapters'), L('Kısa bir giriş hikâyesi, 4 bölüm', 'A short prologue story, 4 chapters')]
            })
          }
        >
          <Icon name="wand" size={14} /> {L('Bölüm planı çıkar', 'Plan the chapters')}
        </button>
      </Empty>
    )
  }

  const move = (d: -1 | 1) => {
    const list = [...room.chapters]
    const j = idx + d
    if (j < 0 || j >= list.length) return
    ;[list[idx], list[j]] = [list[j], list[idx]]
    set({ chapters: list })
  }
  const remove = async () => {
    if (
      !(await confirmDialog({
        title: L(`"${chapterLabel(c, idx)}" silinsin mi?`, `Delete "${chapterLabel(c, idx)}"?`),
        message: c.text ? L(`${wordCount(c.text)} kelimelik metin silinir.`, `${wordCount(c.text)} words of text are deleted.`) : undefined,
        danger: true,
        ok: L('Sil', 'Delete')
      }))
    )
      return
    set({ chapters: room.chapters.filter((x) => x.id !== c.id), cards: room.cards.map((k) => (k.chapterId === c.id ? { ...k, chapterId: undefined } : k)) })
  }
  const selection = () => {
    const el = body.current
    if (!el) return ''
    const s = el.value.slice(el.selectionStart, el.selectionEnd)
    return s.trim().length >= 20 ? s : ''
  }
  const words = wordCount(c.text)
  const cards = room.cards.filter((k) => k.chapterId === c.id)
  const aiTip = cloud ? L('Yapay zekâ masaüstü uygulamasında', 'AI is in the desktop app') : undefined

  const actions: { id: string; label: string; icon: 'wand' | 'play' | 'plus' | 'edit' | 'list'; run: () => void }[] = [
    {
      id: 'draft',
      label: c.text.trim() ? L('Yeniden taslak', 'Redraft') : L('Taslak yaz', 'Write draft'),
      icon: 'wand',
      run: () =>
        openAi({
          action: 'draft',
          chapterId: c.id,
          title: L(`Taslak: ${chapterLabel(c, idx)}`, `Draft: ${chapterLabel(c, idx)}`),
          sub: c.summary ? c.summary : L('Özet yoksa önceki bölümlerden ve kartlardan yola çıkılır', 'Without a summary it works from earlier chapters and the cards'),
          examples: [L('Diyalog ağırlıklı, gergin', 'Dialogue-heavy, tense'), L('Kısa, 600 kelime', 'Short, 600 words'), L('Atmosferik açılış, yavaş tempo', 'Atmospheric opening, slow pace')]
        })
    },
    {
      id: 'continue',
      label: L('Devam ettir', 'Continue'),
      icon: 'play',
      run: () =>
        openAi({
          action: 'continue',
          chapterId: c.id,
          title: L('Devam ettir', 'Continue'),
          sub: chapterLabel(c, idx),
          examples: [L('Bir sürprizle bitsin', 'End on a surprise'), L('Çatışmayı tırmandır', 'Escalate the conflict')]
        })
    },
    {
      id: 'expand',
      label: L('Genişlet', 'Expand'),
      icon: 'plus',
      run: () => {
        const s = selection()
        openAi({
          action: 'expand',
          chapterId: c.id,
          selection: s || undefined,
          title: s ? L('Seçimi genişlet', 'Expand the selection') : L('Bölümü genişlet', 'Expand the chapter'),
          sub: chapterLabel(c, idx),
          examples: [L('Duyusal ayrıntı ekle', 'Add sensory detail'), L('İç sesi derinleştir', 'Deepen the inner voice')]
        })
      }
    },
    {
      id: 'rewrite',
      label: L('Yeniden yaz…', 'Rewrite…'),
      icon: 'edit',
      run: () => {
        const s = selection()
        openAi({
          action: 'rewrite',
          chapterId: c.id,
          selection: s || undefined,
          needsInstruction: true,
          title: s ? L('Seçimi yeniden yaz', 'Rewrite the selection') : L('Bölümü yeniden yaz', 'Rewrite the chapter'),
          placeholder: L('Nasıl? Örn. daha karanlık bir ton, birinci tekil şahıs, daha kısa…', 'How? E.g. a darker tone, first person, shorter…'),
          examples: [L('Daha karanlık ve gergin', 'Darker and tenser'), L('Birinci tekil şahıs', 'First person'), L('Daha sade, kısa cümleler', 'Plainer, shorter sentences')]
        })
      }
    },
    {
      id: 'summarize',
      label: L('Özetle', 'Summarize'),
      icon: 'list',
      run: () => openAi({ action: 'summarize', chapterId: c.id, title: L('Bölümü özetle', 'Summarize the chapter'), sub: chapterLabel(c, idx) })
    }
  ]

  return (
    <div className={`desk ${focus ? 'focus' : ''}`}>
      <aside className="desk-list">
        <div className="desk-list-head">
          <span>{L('Bölümler', 'Chapters')}</span>
          <button className="btn ghost icon-only" title={L('Boş bölüm ekle', 'Add a blank chapter')} onClick={() => props.addChapter(c)}>
            <Icon name="plus" size={14} />
          </button>
        </div>
        <ol className="chapters">
          {room.chapters.map((ch, i) => (
            <li key={ch.id} className={`chap ${ch.id === c.id ? 'on' : ''}`} onClick={() => props.select(ch.id)}>
              <span className="chap-n">{String(i + 1).padStart(2, '0')}</span>
              <span className="chap-main">
                <span className="chap-title">{ch.title || <i>{L('Başlıksız', 'Untitled')}</i>}</span>
                <span className="chap-meta">
                  <span className={`dot st-${ch.status}`} />
                  {STATUS_LABEL[ch.status]} · {wordCount(ch.text).toLocaleString(locale())}
                </span>
              </span>
            </li>
          ))}
        </ol>
        <button
          className="btn ai-fill-btn wide"
          disabled={cloud}
          title={aiTip}
          onClick={() =>
            openAi({
              action: 'next',
              title: L('Yeni bölüm yaz', 'Write a new chapter'),
              sub: L(`${room.chapters.length + 1}. bölüm, hikâyenin kaldığı yerden`, `Chapter ${room.chapters.length + 1}, from where the story left off`),
              examples: [L('Büyük bir ihanetle', 'With a big betrayal'), L('Yan karakterin gözünden', 'From a side character’s view'), L('Kısa bir mola bölümü', 'A short breather chapter')]
            })
          }
        >
          <Icon name="wand" size={14} /> {L('Yeni bölüm üret', 'Generate next chapter')}
        </button>
        <button className="btn ghost wide" disabled={cloud} onClick={() => openAi({ action: 'outline', count: 5, title: L('Sonraki bölümleri planla', 'Plan the next chapters') })}>
          <Icon name="list" size={14} /> {L('Bölüm planı çıkar', 'Plan chapters')}
        </button>
        <div className={`voice ${voiceOpen ? 'open' : ''}`}>
          <button className="voice-head" onClick={() => setVoiceOpen((v) => !v)}>
            {L('Anlatım üslubu', 'Narrative voice')}
            <Icon name="chevron" size={12} />
          </button>
          {voiceOpen && (
            <textarea
              className="input"
              rows={4}
              value={room.voice}
              placeholder={L('Örn. üçüncü şahıs, geçmiş zaman; kuru mizah, kısa cümleler', 'E.g. third person, past tense; dry humor, short sentences')}
              onChange={(e) => set({ voice: e.target.value })}
            />
          )}
        </div>
      </aside>

      <section className="desk-main">
        <div className="desk-tools">
          {actions.map((a) => (
            <button key={a.id} className="tool" disabled={cloud} title={aiTip} onClick={a.run}>
              <Icon name={a.icon} size={13} /> {a.label}
            </button>
          ))}
          <span className="grow" />
          {props.undo && (
            <button
              className="tool undo"
              onClick={() => {
                props.undo?.restore()
                props.clearUndo()
              }}
            >
              <Icon name="back" size={13} /> {L('Geri al', 'Undo')} · {props.undo.label}
            </button>
          )}
          <button className={`tool ${focus ? 'on' : ''}`} title={L('Odak modu: yalnızca sayfa', 'Focus mode: just the page')} aria-label={L('Odak', 'Focus')} onClick={toggleFocus}>
            <Icon name="gauge" size={14} />
          </button>
          <button
            className="tool"
            disabled={cloud}
            title={L('Dışa aktar: bütün bölümler tek Markdown kitap dosyasına', 'Export: every chapter to one Markdown book file')}
            aria-label={L('Dışa aktar', 'Export')}
            onClick={() => void props.exportMd()}
          >
            <Icon name="download" size={14} />
          </button>
        </div>

        <article className="paper" key={c.id}>
          <div className="paper-kicker">
            {L(`Bölüm ${idx + 1}`, `Chapter ${idx + 1}`)}
            <span className="paper-nav">
              <button className="btn ghost icon-only" disabled={idx === 0} title={L('Yukarı taşı', 'Move up')} onClick={() => move(-1)}>
                ↑
              </button>
              <button className="btn ghost icon-only" disabled={idx === room.chapters.length - 1} title={L('Aşağı taşı', 'Move down')} onClick={() => move(1)}>
                ↓
              </button>
              <button className="btn ghost icon-only" title={L('Bölümü sil', 'Delete the chapter')} onClick={remove}>
                <Icon name="trash" size={13} />
              </button>
            </span>
          </div>
          <input className="paper-title" value={c.title} placeholder={L('Bölüm başlığı', 'Chapter title')} onChange={(e) => setChapter(c.id, { title: e.target.value })} />
          <textarea
            className="paper-summary"
            rows={2}
            value={c.summary}
            placeholder={L('Bu bölümde ne olacak? (plan; yapay zekâ buna göre yazar)', 'What happens in this chapter? (the plan the AI writes from)')}
            onChange={(e) => setChapter(c.id, { summary: e.target.value })}
          />
          <textarea
            ref={body}
            className="paper-body"
            value={c.text}
            spellCheck
            placeholder={L('Yazmaya başlayın… ya da yukarıdan "Taslak yaz".', 'Start writing… or use "Write draft" above.')}
            onChange={(e) => setChapter(c.id, { text: e.target.value, ...(c.status === 'idea' && e.target.value.trim() ? { status: 'draft' as ChapterStatus } : {}) })}
          />
        </article>

        <div className="paper-foot">
          <div className="seg small">
            {(['idea', 'draft', 'done'] as ChapterStatus[]).map((s) => (
              <button key={s} className={c.status === s ? 'on' : ''} onClick={() => setChapter(c.id, { status: s })}>
                <span className={`dot st-${s}`} /> {STATUS_LABEL[s]}
              </button>
            ))}
          </div>
          <label className="pov">
            {L('Bakış açısı', 'POV')}
            <input className="input" value={c.pov ?? ''} placeholder={L('Karakter', 'Character')} onChange={(e) => setChapter(c.id, { pov: e.target.value || undefined })} />
          </label>
          <span className="grow" />
          <span className="muted small">
            {L(`${words.toLocaleString(locale())} kelime · ~${readingMinutes(words)} dk okuma`, `${words.toLocaleString(locale())} words · ~${readingMinutes(words)} min read`)}
          </span>
        </div>
      </section>

      <aside className="desk-notes">
        <div className="desk-list-head">
          <span>{L('Sahne kartları', 'Scene cards')}</span>
          <button
            className="btn ghost icon-only"
            title={L('Bu bölüme kart ekle', 'Add a card to this chapter')}
            onClick={() => set({ cards: [...room.cards, ...makeCards(room.cards, [{ title: L('Yeni sahne', 'New scene'), text: '', chapterId: c.id }])] })}
          >
            <Icon name="plus" size={14} />
          </button>
        </div>
        {cards.length ? (
          cards.map((k) => (
            <div key={k.id} className={`note mini note-${k.color}`}>
              <input className="note-title-in" value={k.title} onChange={(e) => set({ cards: room.cards.map((x) => (x.id === k.id ? { ...x, title: e.target.value } : x)) })} />
              <textarea
                className="note-text-in"
                rows={3}
                value={k.text}
                placeholder={L('Ne oluyor?', 'What happens?')}
                onChange={(e) => set({ cards: room.cards.map((x) => (x.id === k.id ? { ...x, text: e.target.value } : x)) })}
              />
            </div>
          ))
        ) : (
          <p className="muted small">
            {L(
              'Mantar panodaki kartları bu bölüme bağlayın: yapay zekâ yazarken onları sahne planı olarak kullanır.',
              'Link cards on the cork board to this chapter: the AI uses them as the scene plan when it writes.'
            )}
          </p>
        )}
      </aside>
    </div>
  )
}
