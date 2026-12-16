// SPDX-License-Identifier: AGPL-3.0-only
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AssetSpec, Brief, BriefMode, BriefOption, KitItem } from '../../../shared/types'
import { suggestPipeline } from '../../../shared/templates'
import { Icon, ForgeMark } from '../components/icons'
import KindArt, { KIND_THEME } from '../components/KindArt'
import { AssetThumb, hashSeed } from '../components/Thumb'
import { forgeUrl, useStore } from '../store'
import { useNav } from '../App'
import { settingsSectionOf } from '../settingsLink'

import { L, locale } from '../../../shared/i18n'
const GROUPS: { id: KitItem['group']; label: string; icon: 'cube' | 'texture' | 'sound' | 'fire' | 'anim' }[] = [
  { id: 'model', label: L('Modeller', 'Models', '模型'), icon: 'cube' },
  { id: 'doku', label: L('Dokular', 'Textures', '纹理'), icon: 'texture' },
  { id: 'ses', label: L('Sesler', 'Sounds', '声音'), icon: 'sound' },
  { id: 'vfx', label: L('Efektler', 'Effects', '特效'), icon: 'fire' },
  { id: 'animasyon', label: L('Animasyonlar', 'Animations', '动画'), icon: 'anim' }
]
const IMG_EXT = /\.(png|jpe?g|webp|gif|bmp)$/i
const DRAG_TYPE = 'application/x-forge-asset'

interface Pending {
  path: string
  preview?: string
}

/** **kalın** ve satır başı "- " listelerini basitçe biçimlendir */
function rich(text: string): ReactNode {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith('**') && part.endsWith('**') ? <b key={i}>{part.slice(2, -2)}</b> : <Fragment key={i}>{part}</Fragment>))
}

function parseOption(o: BriefOption): { label: string; rec: boolean } {
  const rec = /\((Önerilen|Recommended)\)\s*$/i.test(o.label) || /（推荐）\s*$/.test(o.label)
  return { label: o.label.replace(/\s*\((Önerilen|Recommended)\)\s*$/i, '').replace(/\s*（推荐）\s*$/, ''), rec }
}

export default function BriefPage({ id, firstMessage, onBack }: { id: string; firstMessage?: string; onBack: () => void }) {
  const { project, toast, update, saveNow, startRun, me } = useStore()
  const nav = useNav()
  const [brief, setBrief] = useState<Brief | null>(null)
  const [stream, setStream] = useState('')
  const [thinking, setThinking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [text, setText] = useState('')
  const [images, setImages] = useState<Pending[]>([])
  const [links, setLinks] = useState<string[]>([])
  const [multi, setMulti] = useState<string[]>([])
  const [drawer, setDrawer] = useState(false)
  const [drag, setDrag] = useState(false)
  const [libQ, setLibQ] = useState('')
  const [committing, setCommitting] = useState(false)
  const log = useRef<HTMLDivElement>(null)
  const sentFirst = useRef(false)

  const send = async (input: { text: string; images?: string[]; links?: string[] }) => {
    setBusy(true)
    setStream('')
    try {
      const b = await window.forge.brief.send(id, input)
      setBrief(b)
    } catch (e) {
      // Ana süreç hatayı sohbete yazar; bildirim yalnız hata sohbete düşmediyse (ör. bağlantı kesildi) çıkar
      const msg = (e as Error).message
      const b = await window.forge.brief.get(id).catch(() => null)
      if (b) setBrief(b)
      const last = b?.view[b.view.length - 1]
      if (!(last?.kind === 'event' && last.text.includes(msg))) toast(L('Yönetmen yanıt veremedi: ', 'The director could not reply: ', '导演无法回复： ') + msg, 'error')
    } finally {
      setBusy(false)
      setThinking(false)
      setStream('')
    }
  }

  useEffect(() => {
    window.forge.brief
      .get(id)
      .then((b) => {
        if (!b) return toast(L('Brief bulunamadı', 'Brief not found', '未找到需求简报'), 'error')
        setBrief(b)
        if (firstMessage && !sentFirst.current && b.view.length === 0) {
          sentFirst.current = true
          send({ text: firstMessage })
        }
      })
      .catch((e: Error) => toast(L('Brief açılamadı: ', 'Could not open the brief: ', '无法打开需求简报： ') + e.message, 'error'))
    return window.forge.brief.onEvent((e) => {
      if (e.type === 'brief') {
        if (e.brief.id === id) setBrief(e.brief)
        return
      }
      if (e.briefId !== id) return
      if (e.type === 'delta') setStream((s) => s + e.text)
      else if (e.type === 'thinking') setThinking(e.on)
      // 'error' olayı: hata zaten sohbete yazıldı (aynı hata üç kez görünmesin)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' })
  }, [brief?.view.length, stream, thinking, busy])

  useEffect(() => setMulti([]), [brief?.pending?.toolUseId])

  const assetsById = useMemo(() => new Map((project?.assets ?? []).map((a) => [a.id, a])), [project?.assets])

  const submit = (answer?: string) => {
    const t = (answer ?? text).trim()
    if (busy || (!t && !images.length && !links.length)) return
    send({ text: t, images: images.map((i) => i.path), links })
    setText('')
    setImages([])
    setLinks([])
  }

  const setMode = async (mode: BriefMode) => {
    if (!brief || (brief.mode ?? 'guided') === mode) return
    setBrief({ ...brief, mode })
    setBrief(await window.forge.brief.patch(id, { mode }))
  }

  /** Bekleyen soruda "gerisini sen seç": otomatik moda geç, yönetmen eksikleri kendi doldurup kiti tamamlasın */
  const decideRest = async () => {
    await setMode('auto')
    submit(L('Gerisini sen seç: önerdiğin seçenekleri kullan ve kiti tamamla.', 'You decide the rest: use your recommended options and finish the kit.', '其余由你决定：采用你推荐的选项，补齐套件。'))
  }

  const addLink = (assetId: string) => setLinks((l) => (l.includes(assetId) ? l : [...l, assetId]))

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDrag(false)
    const assetId = e.dataTransfer.getData(DRAG_TYPE)
    if (assetId) return addLink(assetId)
    const files = [...e.dataTransfer.files].filter((f) => IMG_EXT.test(f.name))
    if (!files.length) return toast(L('Yalnızca görsel dosyaları veya kütüphane asset’leri bırakılabilir', 'Only image files or library assets can be dropped', '只能拖入图像文件或资产库中的资产'))
    Promise.all(files.map(async (f) => ({ path: await window.forge.dropFile(f), preview: URL.createObjectURL(f) }))).then(
      (list) => setImages((cur) => [...cur, ...list]),
      (err: Error) => toast(L('Görsel eklenemedi: ', 'Could not add the image: ', '无法添加图像： ') + err.message, 'error')
    )
  }

  const pickImages = async () => {
    const files = await window.forge.pickFiles([{ name: L('Görseller', 'Images', '图像'), extensions: ['png', 'jpg', 'jpeg', 'webp'] }], true)
    setImages((cur) => [...cur, ...files.map((p) => ({ path: p }))])
  }

  const toggleKit = async (key: string) => {
    if (!brief) return
    const kit = brief.kit.map((k) => (k.key === key ? { ...k, include: !k.include } : k))
    setBrief({ ...brief, kit })
    setBrief(await window.forge.brief.patch(id, { kit }))
  }

  const commit = async () => {
    if (!brief || !project) return
    setCommitting(true)
    try {
      const prev = (brief.committedAssetIds ?? []).map((x) => assetsById.get(x)).filter((a): a is AssetSpec => !!a)
      const rerun = brief.status === 'committed' && prev.length > 0
      const assets = rerun ? prev : await window.forge.brief.toAssets(id)
      if (!assets.length)
        throw new Error(L('Üretilecek bir şey yok — kitten en az bir parça seç', 'Nothing to generate — pick at least one item from the kit', '没有可生成的内容——请至少选择套件中的一项'))
      const newIds = new Set(assets.map((a) => a.id))
      if (!rerun) update((p) => ({ ...p, assets: [...p.assets.filter((a) => !newIds.has(a.id)), ...assets] }))
      await saveNow()
      const pipelines = new Set(project.pipelines.map((p) => p.id))
      const pick = (a: AssetSpec) => (a.pipelineId && pipelines.has(a.pipelineId) ? a.pipelineId : suggestPipeline(a))
      const now = new Map<string, string[]>()
      let waiting = 0
      // Brief'in tüm parçaları tek üretim: farklı hatlarla başlasalar da aynı türde art arda kalite hatası ortak sayılır
      const group = `brief:${id}:${Date.now()}`
      for (const a of assets) {
        const pl = pick(a)
        if (!pipelines.has(pl)) continue
        const parent = a.parentId ? (assets.find((x) => x.id === a.parentId) ?? assetsById.get(a.parentId)) : undefined
        // Animasyonlar karakterin iskeletine retarget edilir → karakter bitmeden başlamasın
        if (a.kind === 'animation' && parent && (newIds.has(parent.id) || parent.status !== 'Üretildi')) {
          await startRun(pl, [a.id], parent.id, group)
          waiting++
        } else now.set(pl, [...(now.get(pl) ?? []), a.id])
      }
      for (const [pl, ids] of now) await startRun(pl, ids, undefined, group)
      setBrief(await window.forge.brief.patch(id, { status: 'committed', committedAssetIds: assets.map((a) => a.id) }))
      toast(
        L(`🔥 ${assets.length} asset üretime girdi`, `🔥 ${assets.length} assets went into production`, `🔥 ${assets.length} 个资产已进入生成队列`) +
          (waiting ? L(` (${waiting} animasyon karakteri bekliyor)`, ` (${waiting} animations wait for their character)`, ` （${waiting} 个动画正在等待对应角色）`) : ''),
        'ok'
      )
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setCommitting(false)
    }
  }

  if (!brief || !project) return <div className="stage-empty">{L('Yükleniyor…', 'Loading…', '正在加载…')}</div>

  const spec = brief.spec
  const kind = spec.kind || 'model'
  const pending = brief.pending
  const lastQ = [...brief.view].reverse().find((v) => v.kind === 'question')
  const included = brief.kit.filter((k) => k.include)
  const heroRef = brief.refs[0]
  const resolveColor = (c: string) => {
    if (/^#?[0-9a-f]{6}$/i.test(c.trim())) return c.trim().startsWith('#') ? c.trim() : '#' + c.trim()
    const e = project.bible.palette.find((p) => p.code === c || p.name.toLocaleLowerCase('tr') === c.toLocaleLowerCase('tr'))
    return e?.hex || null
  }
  const libList = project.assets.filter((a) => !libQ || `${a.name} ${a.id} ${a.category}`.toLocaleLowerCase('tr').includes(libQ.toLocaleLowerCase('tr')))

  return (
    <div className="brief">
      <section
        className="chat"
        onDragOver={(e) => {
          e.preventDefault()
          if (!drag) setDrag(true)
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDrag(false)
        }}
        onDrop={onDrop}
      >
        <div className="chat-head">
          <button className="btn ghost" onClick={onBack} title={L('Atölye', 'Workshop', '工作台')}>
            <Icon name="back" size={16} />
          </button>
          <div style={{ minWidth: 0, flex: 1 }}>
            <h2 className="ellipsis">{spec.name || brief.title}</h2>
            <div className="muted small">
              {L('Yönetmenle tasarım konuşması', 'Design conversation with the director', '与导演讨论设计')} · {brief.view.filter((v) => v.kind === 'question').length}{' '}
              {L('soru', 'questions', '个问题')}
            </div>
          </div>
          <div
            className="seg small"
            title={L(
              'Konuşarak: yönetmen adım adım sorar · Otomatik: sormadan eksikleri doldurup kiti çıkarır',
              'Guided: the director asks step by step · Auto: fills the gaps and builds the kit without asking',
              '引导：导演逐步提问 · 自动：不提问，直接补全缺失项并生成套件'
            )}
          >
            <button className={(brief.mode ?? 'guided') === 'guided' ? 'on' : ''} disabled={busy} onClick={() => setMode('guided')}>
              <Icon name="chat" size={13} /> {L('Konuşarak', 'Guided', '引导')}
            </button>
            <button className={brief.mode === 'auto' ? 'on' : ''} disabled={busy} onClick={() => setMode('auto')}>
              <Icon name="bolt" size={13} /> {L('Otomatik', 'Auto', '自动')}
            </button>
          </div>
          {brief.costUsd > 0 && <span className="chip">${brief.costUsd.toFixed(3)}</span>}
          <button className={`btn ${drawer ? 'primary' : ''}`} onClick={() => setDrawer(!drawer)}>
            <Icon name="library" size={15} /> {L('Kütüphane', 'Library', '资产库')}
          </button>
        </div>

        <div className="chat-log" ref={log}>
          {brief.view.length === 0 && !busy && (
            <div className="stage-empty" style={{ position: 'relative', minHeight: 300 }}>
              <div>
                <ForgeMark size={56} />
                <h2 style={{ marginTop: 14 }}>{L('Ne düşünüyorsun?', 'What do you have in mind?', '你有什么想法？')}</h2>
                <p className="muted">
                  {L(
                    'Fikrini yaz, referans görsel ya da kütüphaneden bir asset sürükle.',
                    'Write your idea, or drag in a reference image or an asset from the library.',
                    '写下你的想法，或者拖入一张参考图像或资产库中的资产。'
                  )}
                </p>
              </div>
            </div>
          )}
          {brief.view.map((v, i) => {
            if (v.kind === 'event') {
              const section = settingsSectionOf(v.text)
              return (
                <div key={i} className={`event ${section ? 'has-action' : ''}`}>
                  <span>{v.text}</span>
                  {section && (!me || me.role === 'owner') && (
                    <button className="btn ghost sm" onClick={() => nav.openSettings(section)}>
                      {L('Ayarları aç', 'Open settings', '打开设置')}
                    </button>
                  )}
                </div>
              )
            }
            if (v.kind === 'assistant')
              return (
                <div key={i} className="msg ai">
                  <div className="avatar">
                    <ForgeMark size={30} />
                  </div>
                  <div className="bubble">{rich(v.text)}</div>
                </div>
              )
            if (v.kind === 'user')
              return (
                <div key={i} className="msg user">
                  <div>
                    {v.text && <div className="bubble">{v.text}</div>}
                    {!!(v.images?.length || v.links?.length) && (
                      <div className="msg-attach">
                        {v.images?.map((f) => (
                          <img key={f} src={forgeUrl(f)} alt="" />
                        ))}
                        {v.links?.map((l) => {
                          const a = assetsById.get(l)
                          return (
                            <div key={l} className="pending-attach">
                              <div className="pa">
                                <AssetThumb id={l} kind={a?.kind ?? 'model'} hint={a?.name} />
                                {a?.name ?? l}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )
            const q = v.question
            const live = pending?.toolUseId === q.toolUseId && !busy
            return (
              <div key={i} className={`q-card ${v.answer ? 'answered' : ''}`}>
                <div className="q-title">{q.question}</div>
                <div className="opts">
                  {q.options.map((o) => {
                    const { label, rec } = parseOption(o)
                    const on = q.multi ? multi.includes(label) : v.answer === label || (v.answer ?? '').split(', ').includes(label)
                    return (
                      <button
                        key={o.label}
                        className={`opt ${rec ? 'rec' : ''} ${on ? 'on' : ''}`}
                        disabled={!live}
                        onClick={() => (q.multi ? setMulti((m) => (m.includes(label) ? m.filter((x) => x !== label) : [...m, label])) : submit(label))}
                      >
                        <b>{label}</b>
                        {o.description && <span>{o.description}</span>}
                      </button>
                    )
                  })}
                </div>
                {live && q.multi && (
                  <div className="row" style={{ marginTop: 10 }}>
                    <button className="btn primary" disabled={!multi.length} onClick={() => submit(multi.join(', '))}>
                      <Icon name="check" size={15} /> {L('Seçimleri gönder', 'Send choices', '提交选择')} ({multi.length})
                    </button>
                    <span className="muted small">{L('ya da aşağıya kendi cevabını yaz', 'or type your own answer below', '也可以在下方输入你自己的回答')}</span>
                  </div>
                )}
                {live && (
                  <div className="row" style={{ marginTop: 8 }}>
                    <button
                      className="btn ghost small"
                      onClick={decideRest}
                      title={L(
                        'Kalan soruları yönetmen tasarım diline göre kendisi cevaplar ve kiti tamamlar',
                        'The director answers the remaining questions from the design language and finishes the kit',
                        '导演会根据设计语言回答剩余问题，并补齐套件'
                      )}
                    >
                      <Icon name="bolt" size={13} /> {L('Gerisini sen seç', 'You decide the rest', '其余由你决定')}
                    </button>
                  </div>
                )}
                {v.answer && <div className="q-answer">→ {v.answer}</div>}
              </div>
            )
          })}
          {busy && stream && (
            <div className="msg ai">
              <div className="avatar">
                <ForgeMark size={30} />
              </div>
              <div className="bubble">{rich(stream)}</div>
            </div>
          )}
          {busy && (thinking || !stream) && (
            <div className="typing">
              <i />
              <i />
              <i /> {thinking ? L('Yönetmen düşünüyor…', 'The director is thinking…', '导演正在思考…') : L('Yönetmen yazıyor…', 'The director is writing…', '导演正在输入…')}
            </div>
          )}
        </div>

        <div className="chat-input">
          {(images.length > 0 || links.length > 0) && (
            <div className="pending-attach">
              {images.map((im, i) => (
                <div key={im.path + i} className="pa">
                  {im.preview ? <img src={im.preview} alt="" /> : <Icon name="image" size={20} />}
                  <span className="ellipsis" style={{ maxWidth: 140 }}>
                    {im.path.split(/[\\/]/).pop()}
                  </span>
                  <button
                    title={L('Görseli kaldır', 'Remove the image', '移除图像')}
                    aria-label={L('Görseli kaldır', 'Remove the image', '移除图像')}
                    className="btn ghost"
                    style={{ height: 22, padding: '0 4px' }}
                    onClick={() => setImages(images.filter((_, j) => j !== i))}
                  >
                    <Icon name="x" size={12} />
                  </button>
                </div>
              ))}
              {links.map((l) => {
                const a = assetsById.get(l)
                return (
                  <div key={l} className="pa">
                    <AssetThumb id={l} kind={a?.kind ?? 'model'} hint={a?.name} />
                    <span className="ellipsis" style={{ maxWidth: 140 }}>
                      {a?.name ?? l}
                    </span>
                    <button
                      className="btn ghost"
                      title={L('Bağlantıyı kaldır', 'Remove the link', '移除链接')}
                      aria-label={L('Bağlantıyı kaldır', 'Remove the link', '移除链接')}
                      style={{ height: 22, padding: '0 4px' }}
                      onClick={() => setLinks(links.filter((x) => x !== l))}
                    >
                      <Icon name="x" size={12} />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
          <div className="composer">
            <button className="btn ghost" title={L('Referans görsel ekle', 'Add a reference image', '添加参考图像')} onClick={pickImages}>
              <Icon name="image" size={17} />
            </button>
            <textarea
              rows={1}
              value={text}
              disabled={busy}
              placeholder={
                pending
                  ? L('Kendi cevabını yaz ya da yukarıdan seç…', 'Type your own answer or pick one above…', '输入你自己的回答，或在上方选择一项…')
                  : lastQ
                    ? L('Ekle, değiştir, sor… (Enter gönderir)', 'Add, change, ask… (Enter sends)', '补充、修改、提问…（Enter 发送）')
                    : L('Fikrini anlat…', 'Describe your idea…', '描述你的想法…')
              }
              onChange={(e) => {
                setText(e.target.value)
                e.target.style.height = 'auto'
                e.target.style.height = e.target.scrollHeight + 'px'
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  submit()
                }
              }}
            />
            <button
              className="btn primary"
              title={L('Gönder (Enter)', 'Send (Enter)', '发送（Enter）')}
              aria-label={L('Gönder (Enter)', 'Send (Enter)', '发送（Enter）')}
              disabled={busy || (!text.trim() && !images.length && !links.length)}
              onClick={() => submit()}
            >
              {busy ? <span className="spinner" /> : <Icon name="send" size={15} />}
            </button>
          </div>
        </div>

        {drag && (
          <div className="dropzone">
            {L('Bırak — görsel referans ya da kütüphane asset’i olarak eklenecek', 'Drop — it will be added as a reference image or a library asset', '拖放到此处——会作为参考图像或资产库中的资产添加')}
          </div>
        )}

        {drawer && (
          <aside className="drawer" onDragOver={(e) => e.stopPropagation()}>
            <div className="drawer-head">
              <div className="row between" style={{ marginBottom: 8 }}>
                <b>{L('Kütüphane', 'Library', '资产库')}</b>
                <button
                  className="btn ghost"
                  title={L('Kütüphaneyi kapat', 'Close the library', '关闭资产库')}
                  aria-label={L('Kütüphaneyi kapat', 'Close the library', '关闭资产库')}
                  onClick={() => setDrawer(false)}
                >
                  <Icon name="x" size={14} />
                </button>
              </div>
              <input className="input" style={{ width: '100%' }} placeholder={L('Ara…', 'Search…', '搜索…')} value={libQ} onChange={(e) => setLibQ(e.target.value)} />
              <div className="dim small" style={{ marginTop: 6 }}>
                {L(
                  'Sohbete sürükle ya da tıkla — yönetmen onu bağlam olarak kullanır (ör. kum dokusu → uygun toz efekti).',
                  'Drag into the chat or click — the director uses it as context (e.g. sand texture → a matching dust effect).',
                  '拖入对话区或点击——导演会用作上下文（例如沙子纹理 → 匹配的尘埃特效）。'
                )}
              </div>
            </div>
            <div className="drawer-grid">
              {libList.slice(0, 120).map((a) => (
                <div
                  key={a.id}
                  className={`acard ${links.includes(a.id) ? 'sel' : ''}`}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(DRAG_TYPE, a.id)
                    e.dataTransfer.effectAllowed = 'link'
                  }}
                  onClick={() => addLink(a.id)}
                >
                  <div className="thumb">
                    <AssetThumb id={a.id} kind={a.kind} seed={hashSeed(a.id)} hint={`${a.subcategory ?? ''} ${a.name}`} />
                  </div>
                  <div className="meta">
                    <b>{a.name}</b>
                    <span>{KIND_THEME[a.kind]?.label ?? a.kind}</span>
                  </div>
                </div>
              ))}
              {!libList.length && <div className="dim small">{L('Kütüphane boş.', 'The library is empty.', '资产库为空。')}</div>}
              {libList.length > 120 && (
                <div className="dim small" style={{ gridColumn: '1 / -1' }}>
                  {L(
                    `İlk 120 gösteriliyor (${libList.length}) — aramayla daraltın.`,
                    `Showing the first 120 of ${libList.length} — narrow it down with the search.`,
                    `仅显示前 120 个（共 ${libList.length} 个）——可用搜索缩小范围。`
                  )}
                </div>
              )}
            </div>
          </aside>
        )}
      </section>

      <aside className="sheet">
        <div className="sheet-body">
          <div className="sheet-hero">
            {heroRef ? <img src={forgeUrl(heroRef)} alt="" /> : <KindArt kind={kind} seed={hashSeed(id)} />}
            <div className="shade" />
            <div className="title">
              <div className="row wrap">
                <span className="chip accent">{KIND_THEME[kind]?.label ?? kind}</span>
                {spec.tier && <span className="chip cyan">{spec.tier}</span>}
                {brief.status === 'committed' && <span className="chip ok">{L('Üretimde', 'In production', '生成中')}</span>}
              </div>
              <h2>{spec.name || <span className="placeholder">{L('İsim bekleniyor…', 'Waiting for a name…', '等待名称…')}</span>}</h2>
            </div>
          </div>

          <div className="sheet-sec">
            <h4>{L('Brief kartı', 'Brief card', '需求简报卡')}</h4>
            {spec.description ? (
              <p style={{ fontSize: 12.5 }}>{spec.description}</p>
            ) : (
              <p className="placeholder small">{L('Konuştukça burası dolacak.', 'This fills in as you talk.', '对话过程中，这里会逐渐补全。')}</p>
            )}
            <div className="kv2">
              <span>{L('Stil', 'Style', '风格')}</span>
              <span>{spec.style || <i className="placeholder">—</i>}</span>
              <span>{L('Kategori', 'Category', '类别')}</span>
              <span>{spec.category || <i className="placeholder">—</i>}</span>
              <span>{L('Boyut', 'Size', '尺寸')}</span>
              <span>{spec.size || <i className="placeholder">—</i>}</span>
              <span>{L('Malzeme', 'Material', '材质')}</span>
              <span>{spec.materials || <i className="placeholder">—</i>}</span>
              <span>{L('Oyun dünyası', 'Game world', '游戏世界')}</span>
              <span>{spec.world || <i className="placeholder">—</i>}</span>
              {spec.notes && (
                <>
                  <span>{L('Notlar', 'Notes', '备注')}</span>
                  <span>{spec.notes}</span>
                </>
              )}
            </div>
          </div>

          {spec.triBudget > 0 && (
            <div className="sheet-sec">
              <h4>{L('Poligon bütçesi', 'Polygon budget', '多边形预算')}</h4>
              <div className="row between">
                <b style={{ fontSize: 18, fontFamily: 'var(--font-display)' }}>{spec.triBudget.toLocaleString(locale())}</b>
                <span className="muted small">
                  {L('üçgen', 'tris', '三角面')} · LOD1 {Math.round(spec.triBudget * 0.5).toLocaleString(locale())} · LOD2 {Math.round(spec.triBudget * 0.25).toLocaleString(locale())}
                </span>
              </div>
              <div className="budget">
                <div className="budget-track">
                  <div
                    className="budget-mark"
                    style={{ left: `calc(${Math.min(100, ((Math.log10(Math.max(500, spec.triBudget)) - Math.log10(500)) / (Math.log10(150000) - Math.log10(500))) * 100)}% - 1px)` }}
                  />
                </div>
                <div className="budget-scale">
                  <span>{L('500 · mobil', '500 · mobile', '500 · 移动端')}</span>
                  <span>15k · NPC</span>
                  <span>{L('60k · kahraman', '60k · hero', '60k · 主角')}</span>
                  <span>150k</span>
                </div>
              </div>
            </div>
          )}

          {spec.palette.length > 0 && (
            <div className="sheet-sec">
              <h4>{L('Renk paleti', 'Color palette', '调色板')}</h4>
              <div className="sw-row">
                {spec.palette.map((c) => {
                  const hex = resolveColor(c)
                  return hex ? (
                    <div key={c} className="sw" style={{ background: hex }} title={c} />
                  ) : (
                    <span key={c} className="chip">
                      {c}
                    </span>
                  )
                })}
              </div>
            </div>
          )}

          <div className="sheet-sec">
            <h4>
              {L('Üretim kiti', 'Production kit', '生成套件')} · {included.length}/{brief.kit.length}
            </h4>
            {!brief.kit.length && (
              <p className="placeholder small">
                {L(
                  'Yönetmen tasarımı netleştirince modelin yanında gereken her şeyi (ses, toz, doku, animasyon…) burada önerecek.',
                  'Once the design is clear, the director suggests everything the model needs here (sound, dust, textures, animation…).',
                  '设计明确后，导演会在这里推荐模型所需的全部内容（声音、尘埃、纹理、动画……）。'
                )}
              </p>
            )}
            {GROUPS.map((g) => {
              const items = brief.kit.filter((k) => k.group === g.id)
              if (!items.length) return null
              return (
                <div key={g.id} className="kit-group">
                  <div className="kit-group-title">
                    <Icon name={g.icon} size={14} /> {g.label}
                  </div>
                  {items.map((k) => (
                    <div key={k.key} className={`kit-item ${k.include ? '' : 'off'}`} onClick={() => brief.status !== 'committed' && toggleKit(k.key)}>
                      <div className="kit-check">{k.include && <Icon name="check" size={12} strokeWidth={3} />}</div>
                      <div style={{ minWidth: 0 }}>
                        <b>{k.name}</b>
                        <p>{k.purpose || k.description}</p>
                        <div className="kit-tags">
                          <span className="chip">{KIND_THEME[k.kind]?.label ?? k.kind}</span>
                          {k.dynamic && (
                            <span className="chip accent">
                              {L('dinamik ·', 'dynamic ·', '动态 ·')} {k.dynamic.layers} {L('katman ·', 'layers ·', '层 ·')} {k.dynamic.idleRpm}–{k.dynamic.maxRpm} RPM
                            </span>
                          )}
                          {k.motion && (
                            <span className="chip pink">
                              {k.motion.seconds} {L('sn', 's', '秒')}
                              {k.motion.loop ? L(' · döngü', ' · loop', ' · 循环') : ''}
                            </span>
                          )}
                          {k.existingId && <span className="chip ok">{L('kütüphanede var', 'in library', '资产库中已有')}</span>}
                          {k.priority && <span className="chip">{k.priority}</span>}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )
            })}
          </div>
        </div>
        <div className="sheet-foot">
          {brief.status === 'committed' ? (
            <div className="row between">
              <span className="muted small">
                {brief.committedAssetIds?.length ?? 0} {L('asset üretim kuyruğuna gönderildi.', 'assets sent to the production queue.', '个资产已发送到生成队列。')}
              </span>
              <button className="btn" onClick={commit} disabled={committing}>
                <Icon name="refresh" size={14} /> {L('Yeniden gönder', 'Send again', '重新发送')}
              </button>
            </div>
          ) : (
            <button className="btn primary big" style={{ width: '100%' }} disabled={committing || busy || (!spec.name && !brief.kit.length)} onClick={commit}>
              {committing ? <span className="spinner" /> : <Icon name="bolt" size={17} />}
              {L('Üretime gönder', 'Send to production', '开始生成')} {included.length ? `· ${included.length + 1} asset` : ''}
            </button>
          )}
        </div>
      </aside>
    </div>
  )
}
