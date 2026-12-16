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
  project_overview: [L('Projeye baktı', 'Looked at the project', '查看了项目'), 'gauge'],
  list_assets: [L('Kütüphaneyi taradı', 'Scanned the library', '浏览了资产库'), 'library'],
  get_asset: [L('Asset’i inceledi', 'Inspected an asset', '检查了资产'), 'cube'],
  view_asset: [L('Önizlemelere baktı', 'Looked at previews', '查看了预览'), 'image'],
  upsert_asset: [L('Asset yazdı', 'Wrote an asset', '写入了资产'), 'plus'],
  delete_asset: [L('Asset sildi', 'Deleted an asset', '删除了资产'), 'trash'],
  get_bible: [L('Proje Kitabı’nı okudu', 'Read the Project Bible', '读取了项目设定集'), 'book'],
  update_bible: [L('Proje Kitabı’nı güncelledi', 'Updated the Project Bible', '更新了项目设定集'), 'book'],
  list_pipelines: [L('Hatlara baktı', 'Looked at pipelines', '查看了管线'), 'flow'],
  run_pipeline: [L('Üretim başlattı', 'Started generation', '启动了生成'), 'bolt'],
  list_jobs: [L('İşlere baktı', 'Looked at jobs', '查看了任务'), 'jobs'],
  get_job: [L('İşi inceledi', 'Inspected a job', '检查了任务'), 'jobs'],
  wait_for_job: [L('İşin bitmesini bekledi', 'Waited for a job', '等待任务完成'), 'jobs'],
  cancel_job: [L('İşi iptal etti', 'Canceled a job', '取消了任务'), 'x'],
  generate_animation: [L('Animasyon üretti', 'Generated an animation', '生成了动画'), 'anim'],
  list_briefs: [L('Brief’lere baktı', 'Looked at briefs', '查看了简报'), 'chat'],
  get_brief: [L('Brief’i okudu', 'Read a brief', '读取了简报'), 'chat'],
  kimodo_status: [L('Kimodo’yu kontrol etti', 'Checked Kimodo', '检查了 Kimodo'), 'anim'],
  unreal_status: [L('Unreal’ı aradı', 'Looked for Unreal', '查找了 Unreal'), 'cube'],
  unreal_python: [L('Unreal’da Python çalıştırdı', 'Ran Python in Unreal', '在 Unreal 中执行了 Python'), 'terminal'],
  web_search: [L('Web’de araştırdı', 'Searched the web', '搜索了网络'), 'search']
}

const SUGGEST = [
  L('Projeye bak, eksikleri ve sıradaki adımları söyle', 'Look at the project and tell me what is missing and what comes next', '查看项目，告诉我缺少什么以及接下来的步骤'),
  L('Seçtiğim asset’leri üret, sonuçları kontrol edip düzelt', 'Generate the assets I selected, check the results and fix them', '生成我选中的资产，检查结果并修正问题'),
  L(
    'Gerçekçi bir çöl kasabası için asset listesi çıkar ve kütüphaneye ekle',
    'Draw up an asset list for a realistic desert town and add it to the library',
    '为一个写实的沙漠小镇起草一份资产清单，并添加到资产库'
  ),
  L(
    'Karakterim için motion matching’e uygun lokomosyon animasyon seti üret',
    'Generate a motion-matching-ready locomotion animation set for my character',
    '为我的角色生成一套适用于运动匹配的移动动画集'
  ),
  L('Unreal’da açık sahneyi incele ve ışığı gerçekçi hale getir', 'Inspect the open level in Unreal and make the lighting realistic', '检查 Unreal 中打开的关卡，让光照更真实')
]

function ToolCard({ t, convId }: { t: Extract<AgentViewItem, { kind: 'tool' }>; convId: string }) {
  const [open, setOpen] = useState(false)
  const ext = t.name.includes('__')
  const [label, icon] = TOOL_LABEL[t.name] ?? [ext ? t.name.replace('__', ' → ') : t.name, 'link' as IconName]
  const st = {
    running: L('çalışıyor', 'running', '运行中'),
    done: '',
    error: L('hata', 'error', '错误'),
    awaiting: L('onay bekliyor', 'awaiting approval', '等待批准'),
    denied: L('reddedildi', 'denied', '已拒绝')
  }[t.status]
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
              <Icon name="check" size={14} /> {L('Onayla', 'Approve', '批准')}
            </button>
            <button className="btn" onClick={() => window.forge.agent.approve(convId, t.id, false)}>
              {L('Reddet', 'Deny', '拒绝')}
            </button>
          </div>
        </div>
      )}
      {open && (
        <div className="tcard-body">
          <div className="dim small">{L('Girdi', 'Input', '输入')}</div>
          <pre>{JSON.stringify(t.input, null, 1)}</pre>
          {t.result && (
            <>
              <div className="dim small">{L('Sonuç', 'Result', '结果')}</div>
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
      .catch((e: Error) => toast(L('Sohbetler yüklenemedi: ', 'Could not load the conversations: ', '无法加载对话：') + e.message, 'error'))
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
      home: L('Atölye', 'Workshop', '工作台'),
      library: L('Kütüphane', 'Library', '资产库'),
      anim: L('Animasyon', 'Animation', '动画'),
      sound: L('Ses Stüdyosu', 'Sound Studio', '音频'),
      texture: L('Doku Laboratuvarı', 'Texture Lab', '纹理'),
      vfx: L('VFX Laboratuvarı', 'VFX Lab', '特效'),
      music: L('Müzik Odası', 'Music Room', '音乐'),
      uistudio: L('Arayüz Stüdyosu', 'UI Studio', '界面'),
      pixel: L('Piksel Atölyesi', 'Pixel Studio', '像素画'),
      pipeline: L('Hatlar', 'Pipelines', '管线'),
      jobs: L('Üretim', 'Production', '生成队列'),
      design: L('Oyun Tasarımı', 'Game Design', '游戏设计'),
      story: L('Hikâye Odası', 'Story Room', '故事'),
      world: L('Evren', 'World', '世界'),
      map: L('Harita Masası', 'Map Table', '地图'),
      gamedata: L('Oyun Verisi', 'Game Data', '游戏数据'),
      release: L('Yayın', 'Release', '发布'),
      bible: L('Proje Kitabı', 'Project Bible', '项目设定集'),
      settings: L('Ayarlar', 'Settings', '设置')
    }[nav.page],
    nav.briefId ? L('brief açık', 'brief open', '已打开简报') : '',
    selectedAssets.length ? L(`${selectedAssets.length} seçili asset`, `${selectedAssets.length} selected assets`, `${selectedAssets.length} 个已选资产`) : ''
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
          (err: Error) => toast(L('Görsel eklenemedi: ', 'Could not add image: ', '无法添加图像：') + err.message, 'error')
        )
      }}
    >
      <div className="as-head">
        <ForgeMark size={26} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{L('Yapımcı', 'Producer', '制作人')}</b>
          <div className="dim small ellipsis">
            {prov
              ? `${prov.name} · ${prov.model}`
              : conv
                ? L(`${conv.model} (sağlayıcı silinmiş — yeni sohbet aç)`, `${conv.model} (provider deleted — start a new chat)`, `${conv.model}（服务商已删除，请新建对话）`)
                : '—'}
            {conv && conv.costUsd > 0 ? ` · $${conv.costUsd.toFixed(3)}` : ''}
          </div>
        </div>
        <button className="btn ghost" title={L('Sohbetler', 'Chats', '对话')} onClick={() => setShowList(!showList)}>
          <Icon name="list" size={15} />
        </button>
        <button className="btn ghost" title={L('Yeni sohbet', 'New chat', '新建对话')} onClick={newChat}>
          <Icon name="plus" size={15} />
        </button>
        <button className="btn ghost" title={L('Kapat (Ctrl+J)', 'Close (Ctrl+J)', '关闭（Ctrl+J）')} onClick={onClose}>
          <Icon name="x" size={15} />
        </button>
      </div>

      {showList && (
        <div className="as-list">
          <div className="row" style={{ marginBottom: 8 }}>
            <span className="dim small">{L('Yeni sohbet modeli', 'New chat model', '新对话模型')}</span>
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
                {c.title === 'Yeni sohbet' && !c.view.length ? L('Yeni sohbet', 'New chat', '新建对话') : c.title}
              </span>
              {c.busy && <span className="pulse" />}
              <button
                className="btn ghost"
                style={{ height: 22, padding: '0 4px' }}
                title={L('Sohbeti sil', 'Delete the conversation', '删除对话')}
                aria-label={L('Sohbeti sil', 'Delete the conversation', '删除对话')}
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
          {!convs.length && <div className="dim small">{L('Henüz sohbet yok.', 'No chats yet.', '还没有对话。')}</div>}
        </div>
      )}

      <div className="as-log" ref={log}>
        {!conv?.view.length && (
          <div className="as-empty">
            <ForgeMark size={48} />
            <h3>{L('Oyununu birlikte yapalım', 'Let’s make your game together', '让我们一起来做游戏吧')}</h3>
            <p className="muted small">
              {L(
                'Asset üretir, sonuçlara bakıp eleştiririm, animasyon çıkarırım, Unreal’da sahne kurarım. Para harcayan ya da geri alınamayan her adımda önce onay isterim.',
                'I generate assets, review the results, make animations and build scenes in Unreal. I ask for approval first on every step that costs money or cannot be undone.',
                '我会生成资产、检查结果、制作动画，并在 Unreal 中搭建场景。对于每个会花钱或无法撤销的步骤，我都会先征求你的批准。'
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
            <i /> {thinking ? L('Düşünüyor…', 'Thinking…', '正在思考…') : L('Çalışıyor…', 'Working…', '正在处理…')}
          </div>
        )}
      </div>

      <div className="as-input">
        {ctxLabel && (
          <div className="dim small" style={{ marginBottom: 6 }}>
            <Icon name="link" size={11} /> {L('Bağlam', 'Context', '上下文')}: {ctxLabel}
          </div>
        )}
        {images.length > 0 && (
          <div className="pending-attach">
            {images.map((im, i) => (
              <div key={i} className="pa">
                {im.preview ? <img src={im.preview} alt="" /> : <Icon name="image" size={18} />}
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
          </div>
        )}
        <div className="composer" style={{ maxWidth: 'none', padding: '6px 6px 6px 8px' }}>
          <button
            className="btn ghost"
            title={L('Görsel ekle', 'Add image', '添加图像')}
            onClick={async () => {
              const f = await window.forge.pickFiles([{ name: L('Görseller', 'Images', '图像'), extensions: ['png', 'jpg', 'jpeg', 'webp'] }], true)
              setImages((cur) => [...cur, ...f.map((p) => ({ path: p }))])
            }}
          >
            <Icon name="image" size={16} />
          </button>
          <textarea
            rows={1}
            value={text}
            placeholder={busy ? L('Çalışıyor…', 'Working…', '正在处理…') : L('Ne yapalım?', 'What shall we do?', '要做什么？')}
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
            <button className="btn" title={L('Durdur', 'Stop', '停止')} onClick={() => conv && window.forge.agent.stop(conv.id)}>
              <Icon name="pause" size={14} />
            </button>
          ) : (
            <button
              className="btn primary"
              title={L('Gönder (Enter)', 'Send (Enter)', '发送（Enter）')}
              aria-label={L('Gönder (Enter)', 'Send (Enter)', '发送（Enter）')}
              disabled={!text.trim() && !images.length}
              onClick={() => send()}
            >
              <Icon name="send" size={15} />
            </button>
          )}
        </div>
      </div>
      {drag && <div className="dropzone">{L('Görseli bırak', 'Drop the image', '将图像拖放到此处')}</div>}
    </aside>
  )
}
