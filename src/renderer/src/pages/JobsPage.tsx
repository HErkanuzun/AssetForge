// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from 'react'
import type { Artifact, Job } from '../../../shared/types'
import { StatusPill } from '../components/ui'
import { forgeUrl, useStore } from '../store'
import ModelViewer from '../components/ModelViewer'
import BatchPanel from '../components/BatchPanel'
import FlipbookPreview from '../components/FlipbookPreview'
import { Empty } from '../components/overlay'
import { Icon } from '../components/icons'
import { useNav } from '../App'

import { L, locale } from '../../../shared/i18n'
const VIEWABLE = /\.(glb|gltf|fbx|obj)$/i

function ModelArtifact({ a }: { a: Extract<Artifact, { kind: 'model' }> }) {
  const [open3d, setOpen3d] = useState(false)
  const file = a.glb ?? a.file
  const s = a.stats
  return (
    <div className="artifact">
      {open3d && VIEWABLE.test(file) ? (
        <ModelViewer url={forgeUrl(file)} file={file} />
      ) : (
        <div className="thumbs">
          {(a.previews?.length ? a.previews : a.thumbnail ? [a.thumbnail] : []).map((f) => (
            <img key={f} src={forgeUrl(f)} onClick={() => window.forge.openPath(f)} />
          ))}
        </div>
      )}
      {s && (
        <div className="small muted">
          {s.tris.toLocaleString(locale())} {L('üçgen', 'tris')} · {s.dims.join(' × ')} m · UV {s.hasUV ? '✓' : '✗'}
          {s.decimated ? L(' · azaltıldı', ' · decimated') : ''}
          {a.rigged ? L(' · riglenmiş', ' · rigged') : ''}
          {s.collisionHulls ? L(` · ${s.collisionHulls} çarpışma parçası`, ` · ${s.collisionHulls} collision hulls`) : ''}
          {s.texelDensity ? ` · ${s.texelDensity} px/m` : ''}
          {s.uvOverlap !== undefined ? L(` · UV çakışma %${Math.round(s.uvOverlap * 100)}`, ` · UV overlap ${Math.round(s.uvOverlap * 100)}%`) : ''}
        </div>
      )}
      <div className="row" style={{ gap: 10 }}>
        {VIEWABLE.test(file) && (
          <button className="link" onClick={() => setOpen3d((v) => !v)}>
            {open3d ? L('🖼 Render’lar', '🖼 Renders') : L('🧊 3D önizleme', '🧊 3D preview')}
          </button>
        )}
        <button className="link" onClick={() => window.forge.showItem(a.file)}>
          📁 {a.file.split(/[\\/]/).pop()}
        </button>
      </div>
    </div>
  )
}

function ArtifactView({ a }: { a: Artifact }) {
  switch (a.kind) {
    case 'prompt':
      return (
        <div className="artifact">
          <div className="prompt-text">{a.prompt.prompt}</div>
          {a.prompt.texture_prompt && (
            <div className="prompt-text sub">
              <b>Doku:</b> {a.prompt.texture_prompt}
            </div>
          )}
          {a.prompt.negative_prompt && (
            <div className="prompt-text sub">
              <b>Negatif:</b> {a.prompt.negative_prompt}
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
          {a.ui && (
            <div className="muted small">
              {{ icon: L('İkon', 'Icon'), ui: L('Arayüz öğesi', 'UI element'), sprite: '2D sprite', tileset: 'Tileset' }[a.ui.use]} · {a.ui.width}×{a.ui.height} px
              {a.ui.sizes ? ` · ${a.ui.sizes.join(' / ')} px` : ''}
              {a.ui.nine ? L(` · 9-slice kenarları ${a.ui.nine.join('/')} px`, ` · 9-slice borders ${a.ui.nine.join('/')} px`) : ''}
              {a.ui.tile ? L(` · ${a.ui.cols}×${a.ui.rows} karo, ${a.ui.tile} px`, ` · ${a.ui.cols}×${a.ui.rows} tiles, ${a.ui.tile} px`) : ''}
              {a.ui.pixel ? L(' · piksel sanatı', ' · pixel art') : ''}
            </div>
          )}
        </div>
      )
    case 'model':
      return <ModelArtifact a={a} />
    case 'audio':
    case 'musicset': {
      const rows = a.kind === 'audio' ? a.files.map((f) => ({ f, label: '' })) : a.states.map((st) => ({ f: st.file, label: st.label }))
      const m = a.meta
      return (
        <div className="artifact">
          {rows.map(({ f, label }) => (
            <div key={f} className="audio-row">
              <audio controls src={forgeUrl(f)} />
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
                m.bars ? L(`${m.bars} ölçü`, `${m.bars} bars`) : '',
                m.lufs !== undefined ? `${m.lufs} LUFS` : '',
                m.loop ? L('döngü', 'loop') : '',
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

function JobDetail({ job }: { job: Job }) {
  const order = Object.keys(job.nodes)
  return (
    <div className="job-detail">
      <div className="row between">
        <div>
          <h2>{job.assetName}</h2>
          <div className="muted small">
            {job.pipelineName} · {new Date(job.createdAt).toLocaleString(locale())}
            {job.finishedAt ? L(` · ${Math.round((job.finishedAt - job.createdAt) / 1000)} sn`, ` · ${Math.round((job.finishedAt - job.createdAt) / 1000)} s`) : ''}
          </div>
        </div>
        <div className="row">
          <StatusPill status={job.status} />
          {(job.status === 'running' || job.status === 'queued') && (
            <button className="btn danger" onClick={() => window.forge.run.cancel(job.id)}>
              {L('İptal', 'Cancel')}
            </button>
          )}
          <button className="btn" onClick={() => window.forge.openPath(job.outDir)}>
            📁 {L('Çıktı klasörü', 'Output folder')}
          </button>
        </div>
      </div>
      <div className="cost">
        Claude ${job.cost.claudeUsd.toFixed(3)} · Meshy {job.cost.meshyCredits} kredi · ElevenLabs {job.cost.audioChars} karakter
      </div>
      {job.error && <div className="error-box">{job.error}</div>}
      {job.warnings.map((w, i) => (
        <div key={i} className="warn-box">
          {w}
        </div>
      ))}
      {order.map((id) => {
        const s = job.nodes[id]
        if (s.status === 'idle') return null
        const outs = Object.values(s.outputs ?? {}).filter((a) => a.kind !== 'asset')
        return (
          <details key={id} className="node-block" open={s.status === 'running' || s.status === 'failed' || outs.length > 0}>
            <summary>
              <StatusPill status={s.status} />
              <b>{id}</b>
              {s.attempts > 1 && <span className="muted small">deneme {s.attempts}</span>}
              {s.cached && (
                <span
                  className="badge-cache"
                  title={L('Aynı girdiyle önceden üretilmiş sonuç kullanıldı; harcama yapılmadı', 'A result made earlier with the same input was reused; nothing was spent')}
                >
                  ⚡ {L('önbellek', 'cache')}
                </span>
              )}
              {s.candidates && <span className="muted small">adaylar {s.candidates.map((c) => (c.chosen ? `[${c.score}]` : c.score)).join(' · ')}</span>}
              {s.ms !== undefined && s.status === 'done' && !s.cached && (
                <span className="muted small">{s.ms < 60000 ? `${Math.round(s.ms / 1000)} ${L('sn', 's')}` : `${Math.round(s.ms / 60000)} ${L('dk', 'min')}`}</span>
              )}
              {s.status === 'running' && (
                <span className="progress inline">
                  <span style={{ width: `${s.progress}%` }} />
                </span>
              )}
            </summary>
            {outs.map((a, i) => (
              <ArtifactView key={i} a={a} />
            ))}
            {s.logs.length > 0 && (
              <div className="logs small">
                {s.logs.map((l, i) => (
                  <div key={i}>{l}</div>
                ))}
              </div>
            )}
          </details>
        )
      })}
    </div>
  )
}

export default function JobsPage() {
  const { jobs, refreshJobs } = useStore()
  const nav = useNav()
  const [sel, setSel] = useState<string>('')
  const job = jobs.find((j) => j.id === sel) ?? jobs[0]
  const totals = jobs.reduce((t, j) => ({ usd: t.usd + j.cost.claudeUsd, credits: t.credits + j.cost.meshyCredits }), { usd: 0, credits: 0 })

  return (
    <div className="page split">
      <div className="jobs-list">
        <div className="row between">
          <h1>{L('Üretim İşleri', 'Production Jobs')}</h1>
          <button className="icon-btn" onClick={refreshJobs} title={L('Yenile', 'Refresh')}>
            ⟳
          </button>
        </div>
        <div className="muted small">{L(`Toplam: Claude $${totals.usd.toFixed(2)} · Meshy ${totals.credits} kredi`, `Total: Claude $${totals.usd.toFixed(2)} · Meshy ${totals.credits} credits`)}</div>
        <BatchPanel />
        {jobs.length === 0 && <p className="muted small">{L('Henüz iş yok.', 'No jobs yet.')}</p>}
        {jobs.map((j) => {
          const nodes = Object.values(j.nodes)
          const done = nodes.filter((n) => n.status === 'done').length
          return (
            <button key={j.id} className={`job-item ${job?.id === j.id ? 'active' : ''}`} onClick={() => setSel(j.id)}>
              <div className="row between">
                <span className="ellipsis">{j.assetName}</span>
                <StatusPill status={j.status} />
              </div>
              <div className="muted small ellipsis">
                {j.pipelineName} · {done}/{nodes.length} {L('adım', 'steps')}
              </div>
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
            title={L('Henüz üretim yok', 'Nothing in production yet')}
            text={L(
              'Kütüphane’de asset seçip “Üret”e basın ya da Atölye’de ne istediğinizi anlatın; işler burada adım adım görünür.',
              'Pick assets in the Library and press “Generate”, or describe what you want in the Workshop; jobs show up here step by step.'
            )}
          >
            <button className="btn primary" onClick={() => nav.go('home')}>
              {L('Atölye’ye git', 'Go to the Workshop')}
            </button>
            <button className="btn ghost" onClick={() => nav.go('library')}>
              {L('Kütüphane', 'Library')}
            </button>
          </Empty>
        )}
      </div>
    </div>
  )
}
