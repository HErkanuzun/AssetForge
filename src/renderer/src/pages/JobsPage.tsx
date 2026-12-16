// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useMemo, useState } from 'react'
import { PIP_VT_NAME } from '../components/ProductionPip'
import type { Artifact, Job } from '../../../shared/types'
import { StatusPill } from '../components/ui'
import { forgeUrl, useStore } from '../store'
import ModelViewer from '../components/ModelViewer'
import BatchPanel from '../components/BatchPanel'
import FlipbookPreview from '../components/FlipbookPreview'
import { Empty } from '../components/overlay'
import { Icon } from '../components/icons'
import { useNav } from '../App'
import { OpenWith } from '../components/OpenWith'
import { openContextMenu } from '../components/ContextMenu'

import { L, locale } from '../../../shared/i18n'
import { NODE_DEF_MAP } from '../../../shared/nodes'
import { JOB_FILTERS, JOB_SORTS, jobCounts, queryJobs, type JobFilter, type JobSort } from '../../../shared/jobQuery'
const VIEWABLE = /\.(glb|gltf|fbx|obj)$/i

function ModelArtifact({ a, jobId }: { a: Extract<Artifact, { kind: 'model' }>; jobId?: string }) {
  const { toast } = useStore()
  const [open3d, setOpen3d] = useState(false)
  const file = a.glb ?? a.file
  const s = a.stats
  // Düzenlenmiş modelin render'ı çıkmadıysa doğrudan 3D önizleme
  const show3d = open3d || (!!a.edited && !a.previews?.length && !a.thumbnail)
  return (
    <div className="artifact">
      {a.edited && (
        <div className="edited-badge">
          <span className="ow-ico t-blender">B</span>
          {L('Blender’da düzenlendi', 'Edited in Blender', '在 Blender 中编辑')} · {new Date(a.edited.at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}
          {jobId && a.original && (
            <button
              onClick={() =>
                window.forge.external.revert(jobId, a.file).then(
                  () => toast(L('Orijinal modele dönüldü. Blender dosyası saklandı.', 'Back to the original model. The Blender file is kept.', '已还原为原始模型，Blender 文件仍保留。'), 'ok'),
                  (e: Error) => toast(e.message, 'error')
                )
              }
            >
              {L('Orijinale dön', 'Revert to original', '还原为原始模型')}
            </button>
          )}
        </div>
      )}
      {show3d && VIEWABLE.test(file) ? (
        <ModelViewer key={forgeUrl(file)} url={forgeUrl(file)} file={file} />
      ) : (
        <div className="thumbs">
          {(a.previews?.length ? a.previews : a.thumbnail ? [a.thumbnail] : []).map((f) => (
            <img key={f} src={forgeUrl(f)} onClick={() => window.forge.openPath(f)} />
          ))}
        </div>
      )}
      {s && (
        <div className="small muted">
          {s.tris.toLocaleString(locale())} {L('üçgen', 'tris', '三角面')} · {s.dims.join(' × ')} m · UV {s.hasUV ? '✓' : '✗'}
          {s.decimated ? L(' · azaltıldı', ' · decimated', ' · 已减面') : ''}
          {a.rigged ? L(' · riglenmiş', ' · rigged', ' · 已绑定骨骼') : ''}
          {s.collisionHulls ? L(` · ${s.collisionHulls} çarpışma parçası`, ` · ${s.collisionHulls} collision hulls`, ` · ${s.collisionHulls} 个碰撞凸包`) : ''}
          {s.texelDensity ? ` · ${s.texelDensity} px/m` : ''}
          {s.uvOverlap !== undefined ? L(` · UV çakışma %${Math.round(s.uvOverlap * 100)}`, ` · UV overlap ${Math.round(s.uvOverlap * 100)}%`, ` · UV 重叠 ${Math.round(s.uvOverlap * 100)}%`) : ''}
        </div>
      )}
      <div className="row" style={{ gap: 10 }}>
        {VIEWABLE.test(file) && (a.previews?.length || a.thumbnail) ? (
          <button className="link" onClick={() => setOpen3d((v) => !v)}>
            {open3d ? L('🖼 Render’lar', '🖼 Renders', '🖼 渲染图') : L('🧊 3D önizleme', '🧊 3D preview', '🧊 3D 预览')}
          </button>
        ) : null}
        <button className="link" onClick={() => window.forge.showItem(a.file)}>
          📁 {a.file.split(/[\\/]/).pop()}
        </button>
        {!a.parts && !a.terrain && <OpenWith file={a.file} jobId={jobId} />}
      </div>
    </div>
  )
}

function ArtifactView({ a, jobId }: { a: Artifact; jobId?: string }) {
  switch (a.kind) {
    case 'prompt':
      return (
        <div className="artifact">
          <div className="prompt-text">{a.prompt.prompt}</div>
          {a.prompt.texture_prompt && (
            <div className="prompt-text sub">
              <b>{L('Doku:', 'Texture:', '纹理：')}</b> {a.prompt.texture_prompt}
            </div>
          )}
          {a.prompt.negative_prompt && (
            <div className="prompt-text sub">
              <b>{L('Negatif:', 'Negative:', '负面提示词：')}</b> {a.prompt.negative_prompt}
            </div>
          )}
          <div className="muted small">{a.prompt.rationale}</div>
        </div>
      )
    case 'image':
      if (a.flipbook && a.files[0]) return <FlipbookPreview file={a.files[0]} fb={a.flipbook} />
      return a.maps && Object.keys(a.maps).length ? (
        <div className="artifact thumbs">
          {Object.entries(a.maps).map(([role, f]) => (
            <figure key={f} style={{ margin: 0, textAlign: 'center' }}>
              <img src={forgeUrl(f)} onClick={() => window.forge.openPath(f)} title={f} />
              <figcaption className="small muted">{role}</figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <div className="artifact">
          <div className={`thumbs ${a.ui ? 'checker' : ''}`}>
            {a.files.map((f) => (
              <img key={f} src={forgeUrl(f)} onClick={() => window.forge.openPath(f)} title={f} />
            ))}
          </div>
          {a.files.length === 1 && <OpenWith file={a.files[0]} />}
          {a.ui && (
            <div className="muted small">
              {{ icon: L('İkon', 'Icon', '图标'), ui: L('Arayüz öğesi', 'UI element', '界面元素'), sprite: '2D sprite', tileset: 'Tileset' }[a.ui.use]} · {a.ui.width}×{a.ui.height} px
              {a.ui.sizes ? ` · ${a.ui.sizes.join(' / ')} px` : ''}
              {a.ui.nine ? L(` · 9-slice kenarları ${a.ui.nine.join('/')} px`, ` · 9-slice borders ${a.ui.nine.join('/')} px`, ` · 九宫格边界 ${a.ui.nine.join('/')} px`) : ''}
              {a.ui.tile ? L(` · ${a.ui.cols}×${a.ui.rows} karo, ${a.ui.tile} px`, ` · ${a.ui.cols}×${a.ui.rows} tiles, ${a.ui.tile} px`, ` · ${a.ui.cols}×${a.ui.rows} 个瓦片，${a.ui.tile} px`) : ''}
              {a.ui.pixel ? L(' · piksel sanatı', ' · pixel art', ' · 像素画') : ''}
            </div>
          )}
        </div>
      )
    case 'model':
      return <ModelArtifact a={a} jobId={jobId} />
    case 'audio':
    case 'musicset': {
      const rows = a.kind === 'audio' ? a.files.map((f) => ({ f, label: '' })) : a.states.map((st) => ({ f: st.file, label: st.label }))
      const m = a.meta
      return (
        <div className="artifact">
          {rows.map(({ f, label }) => (
            <div key={f} className="audio-row">
              <audio controls src={forgeUrl(f)} />
              <OpenWith file={f} compact />
              <span className="small mono">
                {label ? <b>{label} · </b> : null}
                {f.split(/[\\/]/).pop()}
              </span>
            </div>
          ))}
          {m && (m.bpm || m.lufs !== undefined || m.text) && (
            <div className="small muted">
              {[
                m.purpose,
                m.bpm ? `${m.bpm} BPM` : '',
                m.bars ? L(`${m.bars} ölçü`, `${m.bars} bars`, `${m.bars} 小节`) : '',
                m.lufs !== undefined ? `${m.lufs} LUFS` : '',
                m.loop ? L('döngü', 'loop', '循环') : '',
                m.text ? `“${m.text}”` : ''
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          )}
        </div>
      )
    }
    case 'report':
      return (
        <div className={`artifact report ${a.report.pass ? 'pass' : 'fail'}`}>
          <div>
            <b>{a.report.score}/10</b> — {a.report.summary}
          </div>
          {a.report.issues.length > 0 && (
            <ul>
              {a.report.issues.map((i, k) => (
                <li key={k}>{i}</li>
              ))}
            </ul>
          )}
        </div>
      )
    default:
      return null
  }
}

const fmtMs = (ms: number) => (ms < 60000 ? `${Math.max(1, Math.round(ms / 1000))} ${L('sn', 's', '秒')}` : `${Math.round(ms / 60000)} ${L('dk', 'min', '分钟')}`)

/** Zaman çizelgesindeki işaret: durumu renk ve simgeyle gösterir */
function StepMark({ status }: { status: string }) {
  const icon = status === 'done' ? 'check' : status === 'failed' ? 'x' : status === 'retrying' ? 'refresh' : null
  return <span className="jd-mark">{icon ? <Icon name={icon} size={11} /> : status === 'running' ? <span className="jd-spin" /> : null}</span>
}

function JobStep({ job, id, type, last }: { job: Job; id: string; type?: string; last: boolean }) {
  const s = job.nodes[id]
  const outs = Object.values(s.outputs ?? {}).filter((a) => a.kind !== 'asset')
  const ended = job.status === 'failed' || job.status === 'canceled'
  // Ulaşılmamış adım: iş sürüyorsa "bekliyor", bittiyse "atlandı"
  const status = s.status === 'idle' && ended ? 'skipped' : s.status
  const title = type ? (NODE_DEF_MAP[type]?.label ?? type) : id
  const head = (
    <>
      <span className="jd-name">
        <b>{title}</b>
        {title !== id && <code>{id}</code>}
      </span>
      <span className="jd-meta">
        {s.attempts > 1 && <span>{L(`deneme ${s.attempts}`, `attempt ${s.attempts}`, `第 ${s.attempts} 次尝试`)}</span>}
        {s.cached && (
          <span
            className="badge-cache"
            title={L(
              'Aynı girdiyle önceden üretilmiş sonuç kullanıldı; harcama yapılmadı',
              'A result made earlier with the same input was reused; nothing was spent',
              '已复用之前用相同输入生成的结果，未产生任何费用。'
            )}
          >
            ⚡ {L('önbellek', 'cache', '缓存')}
          </span>
        )}
        {s.candidates && (
          <span>
            {L('adaylar', 'candidates', '候选')} {s.candidates.map((c) => (c.chosen ? `[${c.score}]` : c.score)).join(' · ')}
          </span>
        )}
        {(s.status === 'running' || s.status === 'retrying') && (
          <span className="jd-prog" title={`${Math.round(s.progress)}%`}>
            <span style={{ transform: `scaleX(${Math.min(1, Math.max(0.02, s.progress / 100))})` }} />
          </span>
        )}
        {s.ms !== undefined && s.status === 'done' && !s.cached && <span className="jd-time">{fmtMs(s.ms)}</span>}
        <StatusPill status={status} />
      </span>
    </>
  )
  const body = outs.length > 0 || s.logs.length > 0 || !!s.error
  return (
    <li className={`jd-step st-${status}${last ? ' last' : ''}`}>
      <StepMark status={status} />
      {body ? (
        <details className="jd-card" open={s.status === 'running' || s.status === 'failed' || s.status === 'retrying' || outs.length > 0}>
          <summary>{head}</summary>
          <div className="jd-body">
            {s.error && <div className="jd-err">{s.error}</div>}
            {outs.length > 0 && (
              <div className="jd-outs">
                {outs.map((a, i) => (
                  <ArtifactView key={i} a={a} jobId={job.id} />
                ))}
              </div>
            )}
            {s.logs.length > 0 && (
              <div className="logs small">
                {s.logs.map((l, i) => (
                  <div key={i}>{l}</div>
                ))}
              </div>
            )}
          </div>
        </details>
      ) : (
        <div className="jd-card flat">{head}</div>
      )}
    </li>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className={`jd-stat${tone ? ` ${tone}` : ''}`}>
      <span>{label}</span>
      <b>{value}</b>
    </div>
  )
}

function JobDetail({ job }: { job: Job }) {
  const { project } = useStore()
  const types = new Map((project?.pipelines.find((p) => p.id === job.pipelineId)?.nodes ?? []).map((n) => [n.id, n.type]))
  // Girdi düğümü (asset) bir adım değil
  const order = Object.keys(job.nodes).filter((id) => id !== 'asset' && types.get(id) !== 'asset.input')
  const done = order.filter((id) => job.nodes[id].status === 'done').length
  const live = job.status === 'running' || job.status === 'queued'
  const elapsed = (job.finishedAt ?? Date.now()) - job.createdAt
  return (
    <div className="job-detail">
      <header className="jd-head">
        <div className="jd-title">
          <div className="jd-title-row">
            <h2>{job.assetName}</h2>
            <StatusPill status={job.status} />
          </div>
          <div className="muted small">
            {job.pipelineName} · {new Date(job.createdAt).toLocaleString(locale())}
          </div>
        </div>
        <div className="jd-actions">
          {live && (
            <button className="btn ghost danger" onClick={() => window.forge.run.cancel(job.id)}>
              <Icon name="x" size={13} /> {L('İptal', 'Cancel', '取消')}
            </button>
          )}
          <button className="btn ghost" onClick={() => window.forge.openPath(job.outDir)}>
            <Icon name="folder" size={13} /> {L('Çıktı klasörü', 'Output folder', '输出文件夹')}
          </button>
        </div>
      </header>
      <div className="jd-stats">
        <Stat label={L('Adım', 'Steps', '步骤')} value={`${done}/${order.length}`} tone={job.status === 'done' ? 'ok' : undefined} />
        {(job.finishedAt || job.status === 'running') && <Stat label={L('Süre', 'Time', '时间')} value={fmtMs(elapsed)} />}
        <Stat label={L('Yapay zekâ', 'AI')} value={`$${job.cost.claudeUsd.toFixed(3)}`} />
        {job.cost.meshyCredits > 0 && <Stat label="Meshy" value={L(`${job.cost.meshyCredits} kredi`, `${job.cost.meshyCredits} credits`, `${job.cost.meshyCredits} 额度`)} />}
        {job.cost.audioChars > 0 && <Stat label="ElevenLabs" value={L(`${job.cost.audioChars} karakter`, `${job.cost.audioChars} characters`, `${job.cost.audioChars} 字符`)} />}
      </div>
      {job.error && <div className="error-box">{job.error}</div>}
      {job.warnings.map((w, i) => (
        <div key={i} className="warn-box">
          {w}
        </div>
      ))}
      <ol className="jd-steps">
        {order.map((id, i) => (
          <JobStep key={id} job={job} id={id} type={types.get(id)} last={i === order.length - 1} />
        ))}
      </ol>
    </div>
  )
}

const VIEW_KEY = 'forge.jobs.view'
const FILTER_LABEL = (): Record<JobFilter, string> => ({
  all: L('Tümü', 'All', '全部'),
  running: L('Sürüyor', 'Running', '运行中'),
  queued: L('Sırada', 'Queued', '排队中'),
  failed: L('Hata', 'Failed', '失败'),
  done: L('Bitti', 'Done', '已完成'),
  canceled: L('İptal', 'Canceled', '已取消')
})
const SORT_LABEL = (): Record<JobSort, string> => ({
  newest: L('En yeni', 'Newest', '最新'),
  oldest: L('En eski', 'Oldest', '最早'),
  status: L('Duruma göre', 'By status', '按状态'),
  name: L('Ada göre', 'By name', '按名称'),
  duration: L('En uzun süren', 'Longest', '最长'),
  cost: L('En pahalı', 'Most expensive', '花费最高')
})

export default function JobsPage() {
  const { jobs, refreshJobs, project, startRun, toast } = useStore()
  const nav = useNav()

  // İşe sağ tık: ayrıntı, aynı hatla yeniden üret, iptal, klasör, asset'e git, hatayı kopyala
  const jobMenu = (e: React.MouseEvent, j: Job) => {
    const live = j.status === 'running' || j.status === 'queued'
    const pipelineThere = !j.external && !!project?.pipelines.some((p) => p.id === j.pipelineId)
    const assetThere = !j.external && !!project?.assets.some((a) => a.id === j.assetId)
    const copy = async (text: string) => {
      try {
        await navigator.clipboard.writeText(text)
        toast(L('Kopyalandı', 'Copied', '已复制'), 'ok')
      } catch {
        toast(text, 'info')
      }
    }
    openContextMenu(e, [
      { label: L('Ayrıntıyı aç', 'Open details', '打开详情'), icon: 'info', onSelect: () => setSel(j.id) },
      !live &&
        pipelineThere &&
        assetThere && {
          label: L('Yeniden üret', 'Run again', '重新运行'),
          icon: 'refresh',
          hint: j.pipelineName,
          onSelect: () =>
            startRun(j.pipelineId, [j.assetId])
              .then(() => toast(L(`${j.assetName} yeniden sıraya alındı`, `${j.assetName} queued again`, `已将 ${j.assetName} 重新加入队列`), 'ok'))
              .catch((err: Error) => toast(err.message, 'error'))
        },
      live && { label: L('İptal et', 'Cancel', '取消'), icon: 'x', danger: true, onSelect: () => window.forge.run.cancel(j.id) },
      'sep',
      {
        label: L('Çıktı klasörünü aç', 'Open the output folder', '打开输出文件夹'),
        icon: 'folder',
        onSelect: () => window.forge.openPath(j.outDir).catch((err: Error) => toast(err.message, 'error'))
      },
      assetThere && {
        label: L('Asset’e git', 'Go to the asset', '前往资产'),
        icon: 'library',
        onSelect: () => {
          try {
            sessionStorage.setItem('forge.library.q', j.assetName || j.assetId)
          } catch {
            /* depolama kapalı */
          }
          nav.go('library')
        }
      },
      'sep',
      !!j.error && { label: L('Hatayı kopyala', 'Copy the error', '复制错误'), icon: 'copy', onSelect: () => copy(j.error!) },
      { label: L('İş kimliğini kopyala', 'Copy the job ID', '复制任务 ID'), icon: 'copy', hint: j.id.slice(-6), onSelect: () => copy(j.id) }
    ])
  }
  // Resim içinde resim kartından gelindiyse kartta gösterilen iş seçili açılır
  const [sel, setSel] = useState<string>(() => {
    try {
      const focus = sessionStorage.getItem('forge.jobs.focus') ?? ''
      sessionStorage.removeItem('forge.jobs.focus')
      return focus
    } catch {
      return ''
    }
  })
  const [text, setText] = useState('')
  // Süzgeç ve sıralama hatırlanır; arama metni hatırlanmaz
  const [view, setView] = useState<{ filter: JobFilter; sort: JobSort }>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(VIEW_KEY) ?? '{}') as { filter?: JobFilter; sort?: JobSort }
      return { filter: JOB_FILTERS.includes(v.filter as JobFilter) ? v.filter! : 'all', sort: JOB_SORTS.includes(v.sort as JobSort) ? v.sort! : 'newest' }
    } catch {
      return { filter: 'all', sort: 'newest' }
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(VIEW_KEY, JSON.stringify(view))
    } catch {
      /* depolama kapalı */
    }
  }, [view])
  const counts = useMemo(() => jobCounts(jobs), [jobs])
  const shown = useMemo(() => queryJobs(jobs, { text, ...view }), [jobs, text, view])
  const job = shown.find((j) => j.id === sel) ?? shown[0] ?? (jobs.length && !shown.length ? undefined : jobs.find((j) => j.id === sel))
  const totals = jobs.reduce((t, j) => ({ usd: t.usd + j.cost.claudeUsd, credits: t.credits + j.cost.meshyCredits }), { usd: 0, credits: 0 })

  return (
    <div className="page split" style={{ viewTransitionName: PIP_VT_NAME }}>
      <div className="jobs-list">
        <div className="row between">
          <h1>{L('Üretim İşleri', 'Production Jobs', '生成队列')}</h1>
          <span className="row" style={{ gap: 4 }}>
            {nav.minimizeJobs && (
              <button
                className="icon-btn"
                onClick={nav.minimizeJobs}
                title={L('Küçült: üretimi köşedeki pencerede izle', 'Minimize: follow the production in the corner window', '最小化：在角落窗口中跟踪生成进度')}
              >
                <Icon name="shrink" size={14} />
              </button>
            )}
            <button className="icon-btn" onClick={refreshJobs} title={L('Yenile', 'Refresh', '刷新')}>
              ⟳
            </button>
          </span>
        </div>
        <div className="muted small">
          {L(
            `Toplam: yapay zekâ $${totals.usd.toFixed(2)} · Meshy ${totals.credits} kredi`,
            `Total: AI $${totals.usd.toFixed(2)} · Meshy ${totals.credits} credits`,
            `合计：AI $${totals.usd.toFixed(2)} · Meshy ${totals.credits} 额度`
          )}
        </div>
        <BatchPanel />
        {jobs.length === 0 && <p className="muted small">{L('Henüz iş yok.', 'No jobs yet.', '还没有任务。')}</p>}
        {jobs.length > 0 && (
          <div className="jq">
            <label className="jq-search">
              <Icon name="search" size={14} />
              <input
                className="input"
                type="search"
                value={text}
                placeholder={L('Asset, hat ya da hata ara…', 'Search asset, pipeline or error…', '搜索资产、管线或错误…')}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setText('')}
              />
            </label>
            <div className="jq-filters" role="tablist" aria-label={L('Duruma göre süz', 'Filter by status', '按状态筛选')}>
              {JOB_FILTERS.filter((f) => f === 'all' || counts[f] > 0 || view.filter === f).map((f) => (
                <button key={f} role="tab" aria-selected={view.filter === f} className={`jq-f s-${f} ${view.filter === f ? 'on' : ''}`} onClick={() => setView((v) => ({ ...v, filter: f }))}>
                  {FILTER_LABEL()[f]} <span className="jq-n">{counts[f]}</span>
                </button>
              ))}
            </div>
            <div className="jq-sort">
              <span className="dim small">{L('Sırala', 'Sort', '排序')}</span>
              <select className="input" value={view.sort} onChange={(e) => setView((v) => ({ ...v, sort: e.target.value as JobSort }))}>
                {JOB_SORTS.map((o) => (
                  <option key={o} value={o}>
                    {SORT_LABEL()[o]}
                  </option>
                ))}
              </select>
              <span className="dim small jq-count">{shown.length === jobs.length ? jobs.length : `${shown.length} / ${jobs.length}`}</span>
            </div>
          </div>
        )}
        {jobs.length > 0 && shown.length === 0 && (
          <div className="muted small jq-none">
            {L('Bu süzgece uyan iş yok.', 'No jobs match.', '没有匹配的任务。')}{' '}
            <button className="link" onClick={() => (setText(''), setView((v) => ({ ...v, filter: 'all' })))}>
              {L('Süzgeci temizle', 'Clear filter', '清除筛选')}
            </button>
          </div>
        )}
        {shown.map((j) => {
          const nodes = Object.values(j.nodes)
          const done = nodes.filter((n) => n.status === 'done').length
          return (
            <button key={j.id} className={`job-item ${job?.id === j.id ? 'active' : ''}`} onClick={() => setSel(j.id)} onContextMenu={(e) => jobMenu(e, j)}>
              <div className="row between">
                <span className="ellipsis">{j.assetName}</span>
                <StatusPill status={j.status} />
              </div>
              <div className="muted small ellipsis">
                {j.pipelineName} · {done}/{nodes.length} {L('adım', 'steps', '步骤')}
              </div>
              {j.status === 'failed' && j.error && (
                <div className="small ellipsis job-err" title={j.error}>
                  {j.error}
                </div>
              )}
            </button>
          )
        })}
      </div>
      <div className="split-main">
        {job ? (
          <JobDetail job={job} />
        ) : (
          <Empty
            icon={<Icon name="jobs" size={26} />}
            title={L('Henüz üretim yok', 'Nothing in production yet', '暂无生成任务')}
            text={L(
              'Kütüphane’de asset seçip “Üret”e basın ya da Atölye’de ne istediğinizi anlatın; işler burada adım adım görünür.',
              'Pick assets in the Library and press “Generate”, or describe what you want in the Workshop; jobs show up here step by step.',
              '在资产库中挑选资产并点击“生成”，或在“工作台”中描述你想要的内容；任务会在这里逐步显示。'
            )}
          >
            <button className="btn primary" onClick={() => nav.go('home')}>
              {L('Atölye’ye git', 'Go to the Workshop', '前往工作台')}
            </button>
            <button className="btn ghost" onClick={() => nav.go('library')}>
              {L('Kütüphane', 'Library', '资产库')}
            </button>
          </Empty>
        )}
      </div>
    </div>
  )
}
