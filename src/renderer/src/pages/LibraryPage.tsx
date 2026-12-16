// SPDX-License-Identifier: AGPL-3.0-only
import { Empty } from '../components/overlay'
import { useEffect, useMemo, useState } from 'react'
import type { AssetKind, Job } from '../../../shared/types'
import { suggestPipeline } from '../../../shared/templates'
import { useNav } from '../App'
import { Icon } from '../components/icons'
import { KIND_THEME } from '../components/KindArt'
import { AssetThumb, hashSeed } from '../components/Thumb'
import { Select } from '../components/ui'
import { useStore } from '../store'
import AssetsPage from './AssetsPage'
import { AiFillButton } from '../components/AiFill'
import { assetsAddSpec, toAssets } from '../../../shared/aiForms'
import { searchOn, ueSearchQuery } from '../../../shared/ueSearch'

import { L, statusLabel } from '../../../shared/i18n'
import type { UeAuditReport } from '../../../shared/ueAudit'
import UeAuditModal, { UE_STATE_LABEL } from '../components/UeAuditModal'
import { useAssetMenu } from '../components/assetMenu'
import { confirmDialog } from '../components/overlay'
/** Asset listelerindeki bilinen durumların rengi (serbest metin; bilinmeyen gri) */
const STATUS_COLOR: Record<string, string> = {
  Üretildi: 'var(--ok)',
  Hazır: 'var(--ok)',
  Tamamlandı: 'var(--ok)',
  Brief: 'var(--accent2)',
  Taslak: 'var(--accent2)',
  Üretiliyor: 'var(--accent)',
  Sırada: 'var(--muted)',
  Hata: 'var(--err)',
  Başarısız: 'var(--err)'
}

export default function LibraryPage() {
  const { project, jobs, selectedAssets, setSelectedAssets, startRun, toast, update, me } = useStore()
  // "Unreal'da bul" bu bilgisayardaki editörde çalışır: masaüstünde ya da web'den bağlanan sahipte
  const canUe = !import.meta.env.VITE_FORGE_CLOUD && (!me || me.role === 'owner')
  const [finding, setFinding] = useState(false)
  const [auditOpen, setAuditOpen] = useState(false)
  const [audit, setAudit] = useState<UeAuditReport | null>(null)
  const nav = useNav()
  const [view, setView] = useState<'gallery' | 'table'>('gallery')
  const [kind, setKind] = useState<AssetKind | ''>('')
  // Komut paletinden bir asset'e gelindiyse arama kutusu onunla açılır
  const [q, setQ] = useState(() => {
    try {
      const v = sessionStorage.getItem('forge.library.q') ?? ''
      sessionStorage.removeItem('forge.library.q')
      return v
    } catch {
      return ''
    }
  })
  const [pipelineId, setPipelineId] = useState('')
  const p = project!
  const assetMenu = useAssetMenu({
    deleteKey: true,
    onEdit: (id) => {
      try {
        sessionStorage.setItem('forge.assets.open', id)
      } catch {
        /* depolama kapalı */
      }
      setView('table')
    }
  })

  // Sil tuşu: seçili asset'leri (onaydan sonra) listeden çıkarır; yazı alanındayken çalışmaz
  useEffect(() => {
    const onKey = async (e: KeyboardEvent) => {
      if (e.key !== 'Delete' || !selectedAssets.length || e.defaultPrevented) return
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      if (document.querySelector('.ov-panel, .cm')) return
      e.preventDefault()
      const ids = [...selectedAssets]
      const ok = await confirmDialog({
        title: L(`${ids.length} asset listeden silinsin mi?`, `Remove ${ids.length} assets from the list?`, `从列表中删除 ${ids.length} 个资产？`),
        message: L('Üretilmiş dosyalar silinmez; yalnızca listeden çıkar.', 'Generated files are kept; only the list entries are removed.', '已生成的文件会保留，只会移除列表条目。'),
        danger: true
      })
      if (!ok) return
      update((pr) => ({ ...pr, assets: pr.assets.filter((x) => !ids.includes(x.id)) }))
      setSelectedAssets([])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedAssets, update, setSelectedAssets])

  const counts = useMemo(() => p.assets.reduce<Record<string, number>>((m, a) => ((m[a.kind] = (m[a.kind] ?? 0) + 1), m), {}), [p.assets])
  const runningIds = useMemo(() => new Set(jobs.filter((j) => j.status === 'running' || j.status === 'queued').map((j) => j.assetId)), [jobs])
  /** Son işi başarısız olan asset'ler → hata metni (kartta kırmızı rozet; üretim kuyruğuna gitmeden görülür) */
  const failedLast = useMemo(() => {
    const last = new Map<string, Job>()
    for (const j of jobs) if (!last.has(j.assetId) || last.get(j.assetId)!.createdAt < j.createdAt) last.set(j.assetId, j)
    const out = new Map<string, string>()
    for (const [id, j] of last) if (j.status === 'failed') out.set(id, j.error ?? '')
    return out
  }, [jobs])
  const list = useMemo(() => {
    const n = q.toLocaleLowerCase('tr')
    return p.assets.filter((a) => (!kind || a.kind === kind) && (!n || `${a.id} ${a.name} ${a.description} ${a.category}`.toLocaleLowerCase('tr').includes(n)))
  }, [p.assets, kind, q])

  const sel = new Set(selectedAssets)
  // Son "Unreal'ı denetle" sonucu kartlarda rozet olur (henüz gönderilmemişler rozetsiz)
  const ueState = useMemo(() => new Map((audit?.rows ?? []).filter((r) => r.state !== 'pending').map((r) => [r.id, r.state])), [audit])
  const selAssets = p.assets.filter((a) => sel.has(a.id))
  const suggested = selAssets[0] ? suggestPipeline(selAssets[0]) : ''
  const pl = pipelineId || (p.pipelines.some((x) => x.id === suggested) ? suggested : p.pipelines[0]?.id) || ''

  if (view === 'table')
    return (
      <div className="library">
        <div className="lib-head">
          <h1 style={{ margin: 0 }}>{L('Kütüphane', 'Library', '资产库')}</h1>
          <span className="spacer" />
          <div className="seg">
            <button onClick={() => setView('gallery')}>
              <Icon name="grid" size={14} /> {L('Galeri', 'Gallery', '画廊')}
            </button>
            <button className="on">
              <Icon name="list" size={14} /> {L('Tablo', 'Table', '表格')}
            </button>
          </div>
        </div>
        <div className="legacy" style={{ margin: '0 -12px 12px 0' }}>
          <AssetsPage goPipeline={() => nav.go('pipeline')} goJobs={() => nav.go('jobs')} />
        </div>
      </div>
    )

  return (
    <div className="library" style={{ position: 'relative' }}>
      <div className="lib-head">
        <h1 style={{ margin: 0 }}>{L('Kütüphane', 'Library', '资产库')}</h1>
        <span className="muted">{L(`${p.assets.length} asset`, `${p.assets.length} ${p.assets.length === 1 ? 'asset' : 'assets'}`, `${p.assets.length} 个资产`)}</span>
        <span className="spacer" />
        {canUe && p.assets.length > 0 && (
          <button
            className="btn ghost"
            title={L(
              'Bu projenin asset’leri açık Unreal projesinde yerinde mi, taşınmış mı, eksik mi? Unreal’da hiçbir şey değişmez.',
              'Are this project’s assets in place, moved or missing in the open Unreal project? Nothing changes in Unreal.',
              '本项目的资产在已打开的 Unreal 项目中是原位、已移动还是缺失？Unreal 中的任何内容都不会改变。'
            )}
            onClick={() => setAuditOpen(true)}
          >
            <Icon name="gauge" size={14} /> {L('Unreal’ı denetle', 'Check Unreal', '检查 Unreal')}
          </button>
        )}
        <div className="composer" style={{ padding: '2px 4px 2px 12px', maxWidth: 280, borderRadius: 12 }}>
          <Icon name="search" size={15} style={{ color: 'var(--muted)', alignSelf: 'center' }} />
          <input className="input" style={{ border: 0, background: 'none', boxShadow: 'none', flex: 1 }} placeholder={L('Ara…', 'Search…', '搜索…')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="seg">
          <button className="on">
            <Icon name="grid" size={14} /> {L('Galeri', 'Gallery', '画廊')}
          </button>
          <button onClick={() => setView('table')}>
            <Icon name="list" size={14} /> {L('Tablo', 'Table', '表格')}
          </button>
        </div>
      </div>
      <div className="row wrap" style={{ marginBottom: 14 }}>
        <div className="seg" style={{ flexWrap: 'wrap' }}>
          <button className={kind === '' ? 'on' : ''} onClick={() => setKind('')}>
            {L('Tümü', 'All', '全部')} <span className="n">{p.assets.length}</span>
          </button>
          {(Object.keys(KIND_THEME) as AssetKind[])
            .filter((k) => counts[k])
            .map((k) => (
              <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
                <span className="st-dot" style={{ background: KIND_THEME[k].a }} />
                {KIND_THEME[k].label} <span className="n">{counts[k]}</span>
              </button>
            ))}
        </div>
      </div>

      {list.length === 0 ? (
        <div className="stage-empty" style={{ position: 'relative', flex: 1 }}>
          <Empty
            icon={<Icon name="library" size={26} />}
            title={L('Burası henüz boş', 'Nothing here yet', '这里还是空的')}
            text={L(
              'Yapay zekâya oyununuz için bir asset listesi hazırlatın, Atölye’de bir brief başlatın ya da Tablo görünümünden Excel/CSV içe aktarın.',
              'Have the AI draft an asset list for your game, start a brief in the Workshop, or import Excel/CSV from the Table view.',
              '让 AI 为你的游戏起草一份资产列表，在工作台中发起需求简报，或从表格视图中导入 Excel/CSV。'
            )}
          >
            <div className="row" style={{ justifyContent: 'center' }}>
              <AiFillButton
                className="primary"
                label={L('Yapay zekâ ile liste oluştur', 'Create the list with AI', '用 AI 创建列表')}
                spec={() => assetsAddSpec(p)}
                onApply={(r) => r.items && update((pr) => ({ ...pr, assets: [...pr.assets, ...toAssets(r.items!, pr.assets)] }))}
              />
              <button className="btn" onClick={() => nav.go('home')}>
                <Icon name="spark" size={15} /> {L('Atölye’ye git', 'Go to Workshop', '前往工作台')}
              </button>
              <button className="btn ghost" onClick={() => setView('table')}>
                <Icon name="list" size={14} /> {L('Tablo / içe aktar', 'Table / import', '表格/导入')}
              </button>
            </div>
          </Empty>
        </div>
      ) : (
        <div className="gallery">
          {list.map((a) => (
            <div
              key={a.id}
              className={`acard ${sel.has(a.id) ? 'sel' : ''}`}
              draggable
              onDragStart={(e) => e.dataTransfer.setData('application/x-forge-asset', a.id)}
              onClick={() => setSelectedAssets(sel.has(a.id) ? selectedAssets.filter((x) => x !== a.id) : [...selectedAssets, a.id])}
              onContextMenu={(e) => assetMenu(e, a)}
              title={a.description}
            >
              <div className="thumb">
                <AssetThumb id={a.id} kind={a.kind} seed={hashSeed(a.id)} hint={`${a.subcategory ?? ''} ${a.name}`} />
                {runningIds.has(a.id) ? (
                  <span className="st chip" style={{ background: 'rgba(0,0,0,.55)' }}>
                    <span className="pulse" />
                    {L('üretiliyor', 'generating', '生成中')}
                  </span>
                ) : failedLast.has(a.id) ? (
                  <span className="st chip failed" title={L('Son üretim başarısız: ', 'The last generation failed: ', '上次生成失败：') + failedLast.get(a.id)!.slice(0, 240)}>
                    <span className="st-dot" style={{ background: 'var(--err)', marginRight: 0 }} />
                    {L('başarısız', 'failed', '失败')}
                  </span>
                ) : (
                  <span className="st chip" style={{ background: 'rgba(0,0,0,.55)' }}>
                    <span className="st-dot" style={{ background: STATUS_COLOR[a.status] ?? 'var(--dim)', marginRight: 0 }} />
                    {statusLabel(a.status) || L('bekliyor', 'pending', '待处理')}
                  </span>
                )}
                <span className="tick">{sel.has(a.id) && <Icon name="check" size={13} strokeWidth={3} />}</span>
                {ueState.has(a.id) && (
                  <span className={`ua-badge ${ueState.get(a.id)}`} title={L('Son Unreal denetimi: ', 'Last Unreal check: ', '最近一次 Unreal 检查：') + UE_STATE_LABEL(ueState.get(a.id)!)}>
                    UE {ueState.get(a.id) === 'ok' ? '✓' : '!'}
                  </span>
                )}
              </div>
              <div className="meta">
                <b>{a.name}</b>
                <span>
                  {KIND_THEME[a.kind]?.label ?? a.kind} · {a.id}
                  {a.parentId ? ' · kit' : ''}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {selAssets.length > 0 && (
        <div className="selbar">
          <b>{L(`${selAssets.length} seçili`, `${selAssets.length} selected`, `已选 ${selAssets.length} 项`)}</b>
          <div style={{ width: 260 }}>
            <Select value={pl} onChange={setPipelineId} options={p.pipelines.map((x) => ({ value: x.id, label: x.name + (x.id === suggested ? ' ★' : '') }))} />
          </div>
          <button
            className="btn primary"
            disabled={!pl}
            onClick={async () => {
              try {
                await startRun(
                  pl,
                  selAssets.map((a) => a.id)
                )
                toast(L(`${selAssets.length} iş başlatıldı`, `${selAssets.length} jobs started`, `已启动 ${selAssets.length} 个任务`), 'ok')
                setSelectedAssets([])
              } catch (e) {
                toast((e as Error).message, 'error')
              }
            }}
          >
            <Icon name="bolt" size={15} /> {L('Üret', 'Generate', '生成')}
          </button>
          {selAssets.length === 1 && canUe && (
            <button
              className="btn"
              disabled={finding}
              title={L(
                'Açık Unreal editöründe bu asset’in dosyalarını bulur ve Content Browser’da seçer',
                'Finds this asset’s files in the open Unreal editor and selects them in the Content Browser',
                '在已打开的 Unreal 编辑器中查找此资产的文件，并在 Content Browser 中选中它们'
              )}
              onClick={async () => {
                setFinding(true)
                try {
                  const r = await window.forge.ueReveal(selAssets[0].id)
                  if (r.found)
                    toast(L(`Unreal’da ${r.found} dosya seçildi · ${r.folder}`, `${r.found} files selected in Unreal · ${r.folder}`, `已在 Unreal 中选中 ${r.found} 个文件 · ${r.folder}`), 'ok')
                  else
                    toast(
                      L(`Unreal’da henüz yok. Aktarılınca burada olacak: ${r.folder}`, `Not in Unreal yet. Once imported it goes to: ${r.folder}`, `Unreal 中还没有。导入后会放到：${r.folder}`),
                      'info'
                    )
                } catch (e) {
                  toast((e as Error).message, 'error')
                } finally {
                  setFinding(false)
                }
              }}
            >
              {finding ? <span className="spinner" /> : <Icon name="search" size={14} />} {L('Unreal’da bul', 'Find in Unreal', '在 Unreal 中查找')}
            </button>
          )}
          {selAssets.length === 1 && searchOn(p.bible) && (
            <button
              className="btn ghost"
              title={L(
                'Unreal Content Browser’ın arama kutusuna yapıştırılacak satırı kopyalar: bu asset ve kitinin üyeleri',
                'Copies the line to paste into Unreal’s Content Browser search box: this asset and its kit’s members',
                '复制要粘贴到 Unreal Content Browser 搜索框中的文本：此资产及其套件成员'
              )}
              onClick={async () => {
                const line = ueSearchQuery(selAssets[0])
                try {
                  await navigator.clipboard.writeText(line)
                  toast(L(`Kopyalandı: ${line}`, `Copied: ${line}`, `已复制：${line}`), 'ok')
                } catch {
                  toast(line, 'info')
                }
              }}
            >
              <Icon name="copy" size={14} /> {L('Arama satırı', 'Search line', '搜索文本')}
            </button>
          )}
          <button
            className="btn ghost"
            title={L('Seçimi temizle', 'Clear the selection', '清除选择')}
            aria-label={L('Seçimi temizle', 'Clear the selection', '清除选择')}
            onClick={() => setSelectedAssets([])}
          >
            <Icon name="x" size={14} />
          </button>
        </div>
      )}
      {canUe && (
        <UeAuditModal
          open={auditOpen}
          onClose={() => setAuditOpen(false)}
          report={audit}
          onReport={setAudit}
          onSelect={(ids) => {
            setKind('')
            setQ('')
            setSelectedAssets(ids)
          }}
        />
      )}
    </div>
  )
}
