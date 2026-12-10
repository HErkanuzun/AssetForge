// SPDX-License-Identifier: AGPL-3.0-only
// Yapımcı — her ekrandan açılan, projeyi araçlarla yöneten asistan paneli
import { useEffect, useMemo, useRef, useState } from 'react'
import type { AgentConversation, AgentViewItem } from '../../../shared/types'
import { useNav } from '../App'
import { forgeUrl, useStore } from '../store'
import { ForgeMark, Icon, type IconName } from './icons'
import Markdown from './Markdown'

import { L } from '../../../shared/i18n'
const TOOL_LABEL: Record<string, [string, IconName]> = {
  project_overview: [L('Projeye baktı', 'Looked at the project'), 'gauge'],
  list_assets: [L('Kütüphaneyi taradı', 'Scanned the library'), 'library'],
  get_asset: [L('Asset’i inceledi', 'Inspected an asset'), 'cube'],
  view_asset: [L('Önizlemelere baktı', 'Looked at previews'), 'image'],
  upsert_asset: [L('Asset yazdı', 'Wrote an asset'), 'plus'],
  delete_asset: [L('Asset sildi', 'Deleted an asset'), 'trash'],
  get_bible: [L('Proje Kitabı’nı okudu', 'Read the Project Bible'), 'book'],
  update_bible: [L('Proje Kitabı’nı güncelledi', 'Updated the Project Bible'), 'book'],
  list_pipelines: [L('Hatlara baktı', 'Looked at pipelines'), 'flow'],
  run_pipeline: [L('Üretim başlattı', 'Started generation'), 'bolt'],
  list_jobs: [L('İşlere baktı', 'Looked at jobs'), 'jobs'],
  get_job: [L('İşi inceledi', 'Inspected a job'), 'jobs'],
  wait_for_job: [L('İşin bitmesini bekledi', 'Waited for a job'), 'jobs'],
  cancel_job: [L('İşi iptal etti', 'Canceled a job'), 'x'],
  generate_animation: [L('Animasyon üretti', 'Generated an animation'), 'anim'],
  list_briefs: [L('Brief’lere baktı', 'Looked at briefs'), 'chat'],
  get_brief: [L('Brief’i okudu', 'Read a brief'), 'chat'],
  kimodo_status: [L('Kimodo’yu kontrol etti', 'Checked Kimodo'), 'anim'],
  unreal_status: [L('Unreal’ı aradı', 'Looked for Unreal'), 'cube'],
  unreal_python: [L('Unreal’da Python çalıştırdı', 'Ran Python in Unreal'), 'terminal'],
  web_search: [L('Web’de araştırdı', 'Searched the web'), 'search']
}

const SUGGEST = [
  L('Projeye bak, eksikleri ve sıradaki adımları söyle', 'Look at the project and tell me what is missing and what comes next'),
  L('Seçtiğim asset’leri üret, sonuçları kontrol edip düzelt', 'Generate the assets I selected, check the results and fix them'),
  L('Gerçekçi bir çöl kasabası için asset listesi çıkar ve kütüphaneye ekle', 'Draw up an asset list for a realistic desert town and add it to the library'),
  L('Karakterim için motion matching’e uygun lokomosyon animasyon seti üret', 'Generate a motion-matching-ready locomotion animation set for my character'),
  L('Unreal’da açık sahneyi incele ve ışığı gerçekçi hale getir', 'Inspect the open level in Unreal and make the lighting realistic')
]

function ToolCard({ t, convId }: { t: Extract<AgentViewItem, { kind: 'tool' }>; convId: string }) {
  const [open, setOpen] = useState(false)
  const ext = t.name.includes('__')
  const [label, icon] = TOOL_LABEL[t.name] ?? [ext ? t.name.replace('__', ' → ') : t.name, 'link' as IconName]
  const st = { running: L('çalışıyor', 'running'), done: '', error: L('hata', 'error'), awaiting: L('onay bekliyor', 'awaiting approval'), denied: L('reddedildi', 'denied') }[t.status]
  return (
    <div className={`tcard ${t.status}`}>
      <div className="tcard-head" onClick={() => setOpen(!open)}>
        <span className="tcard-ico">{t.status === 'running' ? <span className="spinner" /> : <Icon name={icon} size={14} />}</span>
        <span className="ellipsis" style={{ flex: 1 }}>
          {label}
          {ext && <span className="dim"> · MCP</span>}
        </span>
        {st && <span className={`chip ${t.status === 'error' || t.status === 'denied' ? 'pink' : t.status === 'awaiting' ? 'accent' : ''}`}>{st}</span>}
        <Icon name="chevron" size={12} style={{ transform: open ? 'rotate(90deg)' : undefined, opacity: 0.5 }} />
      </div>
      {t.status === 'awaiting' && (
        <div className="tcard-ask">
          <pre>{t.ask}</pre>
          <div className="row">
            <button className="btn primary" onClick={() => window.forge.agent.approve(convId, t.id, true)}>
              <Icon name="check" size={14} /> {L('Onayla', 'Approve')}
            </button>
            <button className="btn" onClick={() => window.forge.agent.approve(convId, t.id, false)}>
              {L('Reddet', 'Deny')}
            </button>
          </div>
        </div>
      )}
      {open && (
        <div className="tcard-body">
          <div className="dim small">{L('Girdi', 'Input')}</div>
          <pre>{JSON.stringify(t.input, null, 1)}</pre>
          {t.result && (
            <>
              <div className="dim small">{L('Sonuç', 'Result')}</div>
              <pre>{t.result}</pre>
            </>
          )}
        </div>
      )}
      {!!t.images?.length && (
        <div className="tcard-imgs">
          {t.images.map((f) => (
            <img key={f} src={forgeUrl(f)} alt="" onClick={() => window.forge.openPath(f)} />
          ))}
        </div>
      )}
    </div>
  )
}

export default function AssistantPanel({ onClose }: { onClose: () => void }) {
  const { settings, selectedAssets, toast } = useStore()
  const nav = useNav()
  const [convs, setConvs] = useState<AgentConversation[]>([])
  const [conv, setConv] = useState<AgentConversation | null>(null)
  const [stream, setStream] = useState('')
  const [thinking, setThinking] = useState(false)
  const [text, setText] = useState('')
  const [images, setImages] = useState<{ path: string; preview?: string }[]>([])
  const [showList, setShowList] = useState(false)
  const [providerId, setProviderId] = useState('')
  const [drag, setDrag] = useState(false)
  const log = useRef<HTMLDivElement>(null)
  const convRef = useRef<string | null>(null)
  convRef.current = conv?.id ?? null

  const providers = settings?.llmProviders ?? []
  const defaultProvider = settings?.llmRoles.assistant ?? 'claude'
  const prov = providers.find((p) => p.id === (conv?.providerId ?? (providerId || defaultProvider)))

  useEffect(() => {
    window.forge.agent
      .list()
      .then((l) => {
        setConvs(l)
        if (l[0]) return window.forge.agent.get(l[0].id).then(setConv)
      })
      .catch((e: Error) => toast(L('Sohbetler yüklenemedi: ', 'Could not load the conversations: ') + e.message, 'error'))
    return window.forge.agent.onEvent((e) => {
      if (e.type === 'conv') {
        setConvs((l) => [e.conv, ...l.filter((c) => c.id !== e.conv.id)])
        if (e.conv.id === convRef.current) {
          setConv(e.conv)
          setStream('')
        }
        return
      }
      if (e.convId !== convRef.current) return
      if (e.type === 'delta') setStream((s) => s + e.text)
      else if (e.type === 'thinking') setThinking(e.on)
      else if (e.type === 'error') toast(e.error, 'error')
    })
  }, [toast])

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' })
  }, [conv?.view.length, conv?.updatedAt, stream, thinking])

  const busy = !!conv?.busy
  const awaiting = useMemo(() => conv?.view.some((v) => v.kind === 'tool' && v.status === 'awaiting'), [conv])

  const newChat = async () => {
    const c = await window.forge.agent.create(providerId || defaultProvider)
    setConv(c)
    setConvs((l) => [c, ...l])
    setShowList(false)
    return c
  }

  const send = async (msg?: string) => {
    const t = (msg ?? text).trim()
    if ((!t && !images.length) || busy) return
    const c = conv ?? (await newChat())
    setText('')
    const imgs = images.map((i) => i.path)
    setImages([])
    setStream('')
    setConv({ ...c, busy: true })
    try {
      const r = await window.forge.agent.send(c.id, { text: t, images: imgs, context: { page: nav.page, selectedAssets, briefId: nav.briefId } })
      setConv(r)
    } catch (e) {
      toast((e as Error).message, 'error')
      window.forge.agent.get(c.id).then(
        (x) => x && setConv(x),
        () => undefined
      )
    }
  }

  const ctxLabel = [
    {
      home: L('Atölye', 'Workshop'),
      library: L('Kütüphane', 'Library'),
      anim: L('Animasyon', 'Animation'),
      sound: L('Ses Stüdyosu', 'Sound Studio'),
      texture: L('Doku Laboratuvarı', 'Texture Lab'),
      vfx: L('VFX Laboratuvarı', 'VFX Lab'),
      music: L('Müzik Odası', 'Music Room'),
      uistudio: L('Arayüz Stüdyosu', 'UI Studio'),
      pixel: L('Piksel Atölyesi', 'Pixel Studio'),
      pipeline: L('Hatlar', 'Pipelines'),
      jobs: L('Üretim', 'Production'),
      design: L('Oyun Tasarımı', 'Game Design'),
      story: L('Hikâye Odası', 'Story Room'),
      world: L('Evren', 'World'),
      map: L('Harita Masası', 'Map Table'),
      gamedata: L('Oyun Verisi', 'Game Data'),
      release: L('Yayın', 'Release'),
      bible: L('Proje Kitabı', 'Project Bible'),
      settings: L('Ayarlar', 'Settings')
    }[nav.page],
    nav.briefId ? L('brief açık', 'brief open') : '',
    selectedAssets.length ? L(`${selectedAssets.length} seçili asset`, `${selectedAssets.length} selected assets`) : ''
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <aside
      className="assistant"
      onDragOver={(e) => {
        e.preventDefault()
        setDrag(true)
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDrag(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDrag(false)
        const files = [...e.dataTransfer.files].filter((f) => /\.(png|jpe?g|webp)$/i.test(f.name))
        Promise.all(files.map(async (f) => ({ path: await window.forge.dropFile(f), preview: URL.createObjectURL(f) }))).then(
          (list) => setImages((cur) => [...cur, ...list]),
          (err: Error) => toast(L('Görsel eklenemedi: ', 'Could not add image: ') + err.message, 'error')
        )
      }}
    >
      <div className="as-head">
        <ForgeMark size={26} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{L('Yapımcı', 'Producer')}</b>
          <div className="dim small ellipsis">
            {prov ? `${prov.name} · ${prov.model}` : conv ? L(`${conv.model} (sağlayıcı silinmiş — yeni sohbet aç)`, `${conv.model} (provider deleted — start a new chat)`) : '—'}
            {conv && conv.costUsd > 0 ? ` · $${conv.costUsd.toFixed(3)}` : ''}
          </div>
        </div>
        <button className="btn ghost" title={L('Sohbetler', 'Chats')} onClick={() => setShowList(!showList)}>
          <Icon name="list" size={15} />
        </button>
        <button className="btn ghost" title={L('Yeni sohbet', 'New chat')} onClick={newChat}>
          <Icon name="plus" size={15} />
        </button>
        <button className="btn ghost" title={L('Kapat (Ctrl+J)', 'Close (Ctrl+J)')} onClick={onClose}>
          <Icon name="x" size={15} />
        </button>
      </div>

      {showList && (
        <div className="as-list">
          <div className="row" style={{ marginBottom: 8 }}>
            <span className="dim small">{L('Yeni sohbet modeli', 'New chat model')}</span>
            <select className="input" style={{ flex: 1, height: 30, padding: '0 8px' }} value={providerId || defaultProvider} onChange={(e) => setProviderId(e.target.value)}>
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.model}
                </option>
              ))}
            </select>
          </div>
          {convs.map((c) => (
            <div
              key={c.id}
              className={`as-item ${c.id === conv?.id ? 'on' : ''}`}
              onClick={async () => {
                setConv(await window.forge.agent.get(c.id))
                setShowList(false)
              }}
            >
              <span className="ellipsis" style={{ flex: 1 }}>
                {c.title}
              </span>
              {c.busy && <span className="pulse" />}
              <button
                className="btn ghost"
                style={{ height: 22, padding: '0 4px' }}
                title={L('Sohbeti sil', 'Delete the conversation')}
                aria-label={L('Sohbeti sil', 'Delete the conversation')}
                onClick={async (e) => {
                  e.stopPropagation()
                  await window.forge.agent.remove(c.id)
                  setConvs((l) => l.filter((x) => x.id !== c.id))
                  if (conv?.id === c.id) setConv(null)
                }}
              >
                <Icon name="trash" size={12} />
              </button>
            </div>
          ))}
          {!convs.length && <div className="dim small">{L('Henüz sohbet yok.', 'No chats yet.')}</div>}
        </div>
      )}

      <div className="as-log" ref={log}>
        {!conv?.view.length && (
          <div className="as-empty">
            <ForgeMark size={48} />
            <h3>{L('Oyununu birlikte yapalım', 'Let’s make your game together')}</h3>
            <p className="muted small">
              {L(
                'Asset üretir, sonuçlara bakıp eleştiririm, animasyon çıkarırım, Unreal’da sahne kurarım. Para harcayan ya da geri alınamayan her adımda önce onay isterim.',
                'I generate assets, review the results, make animations and build scenes in Unreal. I ask for approval first on every step that costs money or cannot be undone.'
              )}
            </p>
            {SUGGEST.map((s) => (
              <button key={s} className="as-sug" onClick={() => send(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
        {conv?.view.map((v, i) => {
          if (v.kind === 'event')
            return (
              <div key={i} className="event">
                {v.text}
              </div>
            )
          if (v.kind === 'tool') return <ToolCard key={v.id + i} t={v} convId={conv.id} />
          if (v.kind === 'user')
            return (
              <div key={i} className="as-user">
                {v.text}
                {!!v.images?.length && (
                  <div className="tcard-imgs">
                    {v.images.map((f) => (
                      <img key={f} src={forgeUrl(f)} alt="" />
                    ))}
                  </div>
                )}
              </div>
            )
          return (
            <div key={i} className="as-ai">
              <Markdown text={v.text} />
            </div>
          )
        })}
        {busy && stream && (
          <div className="as-ai">
            <Markdown text={stream} />
          </div>
        )}
        {busy && !awaiting && (thinking || !stream) && (
          <div className="typing" style={{ marginLeft: 0 }}>
            <i />
            <i />
            <i /> {thinking ? L('Düşünüyor…', 'Thinking…') : L('Çalışıyor…', 'Working…')}
          </div>
        )}
      </div>

      <div className="as-input">
        {ctxLabel && (
          <div className="dim small" style={{ marginBottom: 6 }}>
            <Icon name="link" size={11} /> {L('Bağlam', 'Context')}: {ctxLabel}
          </div>
        )}
        {images.length > 0 && (
          <div className="pending-attach">
            {images.map((im, i) => (
              <div key={i} className="pa">
                {im.preview ? <img src={im.preview} alt="" /> : <Icon name="image" size={18} />}
                <button
                  title={L('Görseli kaldır', 'Remove the image')}
                  aria-label={L('Görseli kaldır', 'Remove the image')}
                  className="btn ghost"
                  style={{ height: 22, padding: '0 4px' }}
                  onClick={() => setImages(images.filter((_, j) => j !== i))}
                >
                  <Icon name="x" size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="composer" style={{ maxWidth: 'none', padding: '6px 6px 6px 8px' }}>
          <button
            className="btn ghost"
            title={L('Görsel ekle', 'Add image')}
            onClick={async () => {
              const f = await window.forge.pickFiles([{ name: L('Görseller', 'Images'), extensions: ['png', 'jpg', 'jpeg', 'webp'] }], true)
              setImages((cur) => [...cur, ...f.map((p) => ({ path: p }))])
            }}
          >
            <Icon name="image" size={16} />
          </button>
          <textarea
            rows={1}
            value={text}
            placeholder={busy ? L('Çalışıyor…', 'Working…') : L('Ne yapalım?', 'What shall we do?')}
            disabled={busy}
            onChange={(e) => {
              setText(e.target.value)
              e.target.style.height = 'auto'
              e.target.style.height = Math.min(160, e.target.scrollHeight) + 'px'
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send()
              }
            }}
          />
          {busy ? (
            <button className="btn" title={L('Durdur', 'Stop')} onClick={() => conv && window.forge.agent.stop(conv.id)}>
              <Icon name="pause" size={14} />
            </button>
          ) : (
            <button
              className="btn primary"
              title={L('Gönder (Enter)', 'Send (Enter)')}
              aria-label={L('Gönder (Enter)', 'Send (Enter)')}
              disabled={!text.trim() && !images.length}
              onClick={() => send()}
            >
              <Icon name="send" size={15} />
            </button>
          )}
        </div>
      </div>
      {drag && <div className="dropzone">{L('Görseli bırak', 'Drop the image')}</div>}
    </aside>
  )
}
