// SPDX-License-Identifier: AGPL-3.0-only
import { useMemo, useState } from 'react'
import type { AssetKind, AssetSpec } from '../../../shared/types'
import { AsyncButton, Field, NumberInput, Select, TextArea, TextInput } from '../components/ui'
import { useStore } from '../store'
import { suggestPipeline } from '../../../shared/templates'
import BatchDialog from '../components/BatchDialog'
import { Empty, confirmDialog } from '../components/overlay'
import { Icon } from '../components/icons'
import { AiFillButton } from '../components/AiFill'
import { useAssetMenu } from '../components/assetMenu'
import { KIND_LABEL, applyAsset, assetSpec, assetsAddSpec, nextAssetIds, toAssets } from '../../../shared/aiForms'

import { L, statusLabel } from '../../../shared/i18n'
import { ensureNeeds } from '../needs'
export { KIND_LABEL }

export default function AssetsPage({ goJobs }: { goPipeline: () => void; goJobs: () => void }) {
  const { project, update, toast, selectedAssets, setSelectedAssets, saveNow } = useStore()
  const p = project!
  const [q, setQ] = useState('')
  const [kind, setKind] = useState('')
  const [prio, setPrio] = useState('')
  const [status, setStatus] = useState('')
  const [batchIds, setBatchIds] = useState<string[] | null>(null)
  // Kütüphane'de sağ tık → Düzenle buraya bu asset açık gelir
  const [openId, setOpenId] = useState<string | null>(() => {
    try {
      const v = sessionStorage.getItem('forge.assets.open')
      sessionStorage.removeItem('forge.assets.open')
      return v
    } catch {
      return null
    }
  })
  const assetMenu = useAssetMenu({ onEdit: setOpenId })
  const [pipelineId, setPipelineId] = useState('')

  const priorities = useMemo(() => [...new Set(p.assets.map((a) => a.priority).filter(Boolean))].sort(), [p.assets])
  const statuses = useMemo(() => [...new Set(p.assets.map((a) => a.status).filter(Boolean))].sort(), [p.assets])
  const filtered = useMemo(() => {
    const needle = q.toLocaleLowerCase('tr')
    return p.assets.filter(
      (a) =>
        (!kind || a.kind === kind) &&
        (!prio || a.priority === prio) &&
        (!status || a.status === status) &&
        (!needle || `${a.id} ${a.name} ${a.description} ${a.category} ${a.subcategory}`.toLocaleLowerCase('tr').includes(needle))
    )
  }, [p.assets, q, kind, prio, status])

  const selected = new Set(selectedAssets)
  const toggle = (id: string) => setSelectedAssets(selected.has(id) ? selectedAssets.filter((x) => x !== id) : [...selectedAssets, id])
  const allVisibleSelected = filtered.length > 0 && filtered.every((a) => selected.has(a.id))
  const open = p.assets.find((a) => a.id === openId)
  const edit = (id: string, patch: Partial<AssetSpec>) => update((pr) => ({ ...pr, assets: pr.assets.map((a) => (a.id === id ? { ...a, ...patch } : a)) }))
  const addBlank = () => {
    const [id] = nextAssetIds(p.assets, 1)
    const a: AssetSpec = {
      id,
      name: L('Yeni asset', 'New asset', '新资产'),
      kind: (kind as AssetKind) || 'model',
      category: '',
      subcategory: '',
      description: '',
      size: '',
      materials: '',
      variants: '',
      triBudget: 0,
      budgetNote: '',
      priority: 'P1',
      status: '',
      source: L('Elle', 'Manual', '手动'),
      extra: {}
    }
    a.pipelineId = suggestPipeline(a)
    update((pr) => ({ ...pr, assets: [...pr.assets, a] }))
    setOpenId(id)
  }
  const addAi = (rows: Parameters<typeof toAssets>[0]) => {
    const added = toAssets(rows, p.assets)
    update((pr) => ({ ...pr, assets: [...pr.assets, ...added] }))
    if (added[0]) setOpenId(added[0].id)
  }
  const remove = (id: string) => {
    update((pr) => ({ ...pr, assets: pr.assets.filter((a) => a.id !== id) }))
    setSelectedAssets(selectedAssets.filter((x) => x !== id))
    setOpenId(null)
  }

  const selAssets = p.assets.filter((a) => selected.has(a.id))
  const kindCounts = selAssets.reduce<Record<string, number>>((m, a) => ((m[a.kind] = (m[a.kind] ?? 0) + 1), m), {})
  const dominant = (Object.entries(kindCounts).sort((a, b) => b[1] - a[1])[0]?.[0] as AssetKind) ?? 'model'
  const suggested =
    p.pipelines.find((pl) => pl.id === (selAssets.find((a) => a.kind === dominant) ? suggestPipeline(selAssets.find((a) => a.kind === dominant)!) : suggestPipeline({ kind: dominant })))?.id ??
    p.pipelines[0]?.id ??
    ''
  const runPipeline = pipelineId || suggested

  const importFile = async () => {
    const [file] = await window.forge.pickFiles([{ name: L('Asset listesi', 'Asset list', '资产列表'), extensions: ['xlsx', 'csv', 'tsv'] }])
    if (!file) return
    try {
      const r = await window.forge.importAssets(file)
      update((pr) => {
        const byId = new Map(pr.assets.map((a) => [a.id, a]))
        for (const a of r.assets) {
          const old = byId.get(a.id)
          byId.set(a.id, old?.status === 'Üretildi' ? { ...a, status: old.status } : a)
        }
        return {
          ...pr,
          assets: [...byId.values()],
          bible: {
            ...pr.bible,
            palette: r.palette.length ? r.palette : pr.bible.palette,
            materials: r.materials.length ? r.materials : pr.bible.materials
          }
        }
      })
      const summary = r.sheets
        .filter((s) => s.rows)
        .map((s) => `${s.name}: ${s.rows}`)
        .join(' · ')
      toast(L(`İçe aktarıldı — ${summary}`, `Imported — ${summary}`, `已导入：${summary}`), 'ok')
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }

  const run = async () => {
    if (!(await ensureNeeds({ pipelineIds: [runPipeline] }))) return
    await saveNow()
    const jobs = await window.forge.run.start(runPipeline, selectedAssets)
    toast(L(`${jobs.length} iş kuyruğa eklendi`, `${jobs.length} jobs queued`, `${jobs.length} 个任务已加入队列`), 'ok')
    goJobs()
  }

  return (
    <div className="page split">
      {batchIds && (
        <BatchDialog
          assetIds={batchIds}
          onClose={() => setBatchIds(null)}
          onStarted={() => {
            setBatchIds(null)
            goJobs()
          }}
        />
      )}
      <div className="split-main">
        <header className="page-head">
          <div>
            <h1>{L('Asset Listesi', 'Asset List', '资产列表')}</h1>
            <p className="muted">
              {L(
                `${p.assets.length} asset · ${filtered.length} gösteriliyor · ${selectedAssets.length} seçili`,
                `${p.assets.length} assets · ${filtered.length} shown · ${selectedAssets.length} selected`,
                `${p.assets.length} 项资产 · 显示 ${filtered.length} 项 · 已选 ${selectedAssets.length} 项`
              )}
            </p>
          </div>
          <div className="row">
            {p.assets.length > 0 && (
              <button
                className="btn"
                title={L(
                  'Tüm listeyi (ya da filtredekileri) maliyet tahmini ve bütçe tavanıyla tek seferde üret',
                  'Generate the whole list (or the filtered rows) in one go, with a cost estimate and a budget cap',
                  '一次生成整个列表（或筛选出的行），并提供成本估算和预算上限'
                )}
                onClick={() => setBatchIds(filtered.map((a) => a.id))}
              >
                ⚡{' '}
                {filtered.length === p.assets.length
                  ? L('Tümünü toplu üret…', 'Batch generate all…', '批量生成全部…')
                  : L(`Filtredeki ${filtered.length} asset’i toplu üret…`, `Batch generate ${filtered.length} filtered assets…`, `批量生成筛选出的 ${filtered.length} 项资产…`)}
              </button>
            )}
            <AsyncButton onClick={importFile}>📥 {L('Excel / CSV içe aktar', 'Import Excel / CSV', '导入 Excel / CSV')}</AsyncButton>
            <button
              className="btn"
              onClick={addBlank}
              title={L('Boş bir satır ekler; sağdaki panelden doldurursunuz', 'Adds an empty row; fill it in the panel on the right', '添加一个空行，然后在右侧面板中填写')}
            >
              <Icon name="plus" size={14} /> {L('Yeni asset', 'New asset', '新资产')}
            </button>
            <AiFillButton label={L('Yapay zekâ ile ekle', 'Add with AI', '用 AI 添加')} spec={() => assetsAddSpec(p)} onApply={(r) => r.items && addAi(r.items)} />
          </div>
        </header>

        <div className="toolbar">
          <input className="input search" placeholder={L('Ara: ID, ad, açıklama…', 'Search: ID, name, description…', '搜索：ID、名称、描述…')} value={q} onChange={(e) => setQ(e.target.value)} />
          <Select
            value={kind}
            onChange={setKind}
            options={[{ value: '', label: L('Tüm türler', 'All kinds', '所有类型') }, ...Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))]}
          />
          <Select value={prio} onChange={setPrio} options={[{ value: '', label: L('Tüm öncelikler', 'All priorities', '所有优先级') }, ...priorities.map((x) => ({ value: x, label: x }))]} />
          <Select value={status} onChange={setStatus} options={[{ value: '', label: L('Tüm durumlar', 'All statuses', '所有状态') }, ...statuses.map((x) => ({ value: x, label: statusLabel(x) }))]} />
        </div>

        {selectedAssets.length > 0 && (
          <div className="runbar">
            <span>
              <b>{selectedAssets.length}</b> {L('asset seçili', 'assets selected', '项资产已选')}
            </span>
            <Select
              value={runPipeline}
              onChange={setPipelineId}
              options={p.pipelines.map((pl) => ({ value: pl.id, label: pl.name + (pl.id === suggested ? L(' (önerilen)', ' (suggested)', '（建议）') : '') }))}
            />
            <AsyncButton className="primary" onClick={run} disabled={!runPipeline}>
              ▶ {L('Üret', 'Generate', '生成')}
            </AsyncButton>
            <button
              className="btn"
              title={L(
                'Her asset kendi önerilen hattıyla; maliyet tahmini ve bütçe tavanı',
                'Each asset with its own suggested pipeline; cost estimate and budget cap',
                '每项资产使用各自的建议管线；附带成本估算和预算上限'
              )}
              onClick={() => setBatchIds(selectedAssets)}
            >
              ⚡ {L('Toplu üret…', 'Batch generate…', '批量生成…')}
            </button>
            <button className="btn ghost" onClick={() => setSelectedAssets([])}>
              {L('Seçimi temizle', 'Clear selection', '清除选择')}
            </button>
          </div>
        )}

        {p.assets.length === 0 ? (
          <Empty
            icon={<Icon name="list" size={26} />}
            title={L('Henüz asset yok', 'No assets yet', '暂无资产')}
            text={
              <>
                {L('Asset listenizi (ör. ', 'Import your asset list (e.g. ', '导入你的资产列表（例如 ')}
                <span className="mono">Oyun_Asset_Listesi.xlsx</span>
                {L(
                  ') içe aktarın. Modeller, Sesler, Karakterler, Yaratıklar sayfaları asset olarak; Palet ve Malzemeler sayfaları Proje Kitabına aktarılır.',
                  '). Models, Sounds, Characters and Creatures sheets become assets; Palette and Materials sheets go into the Project Bible.',
                  '）。模型、声音、角色和生物工作表会成为资产；调色板和材质工作表会进入“项目设定集”。'
                )}
              </>
            }
          >
            <div className="row" style={{ justifyContent: 'center' }}>
              <AiFillButton label={L('Yapay zekâ ile liste oluştur', 'Create the list with AI', '用 AI 创建列表')} spec={() => assetsAddSpec(p)} onApply={(r) => r.items && addAi(r.items)} />
              <AsyncButton onClick={importFile}>📥 {L('İçe aktar', 'Import', '导入')}</AsyncButton>
              <button className="btn" onClick={addBlank}>
                <Icon name="plus" size={14} /> {L('Yeni asset', 'New asset', '新资产')}
              </button>
            </div>
          </Empty>
        ) : (
          <div className="table-wrap">
            <table className="table hover">
              <thead>
                <tr>
                  <th style={{ width: 32 }}>
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={() =>
                        setSelectedAssets(allVisibleSelected ? selectedAssets.filter((id) => !filtered.some((a) => a.id === id)) : [...new Set([...selectedAssets, ...filtered.map((a) => a.id)])])
                      }
                    />
                  </th>
                  <th style={{ width: 100 }}>ID</th>
                  <th>{L('Ad', 'Name', '名称')}</th>
                  <th style={{ width: 90 }}>{L('Tür', 'Kind', '类型')}</th>
                  <th style={{ width: 80 }}>{L('Kategori', 'Category', '类别')}</th>
                  <th style={{ width: 110 }}>{L('Boyut', 'Size', '尺寸')}</th>
                  <th style={{ width: 80 }}>{L('Bütçe', 'Budget', '预算')}</th>
                  <th style={{ width: 60 }}>{L('Önc.', 'Prio.', '优先级')}</th>
                  <th style={{ width: 100 }}>{L('Durum', 'Status', '状态')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, 600).map((a) => (
                  <tr key={a.id} className={`${openId === a.id ? 'active' : ''}`} onClick={() => setOpenId(a.id)} onContextMenu={(e) => assetMenu(e, a)}>
                    <td onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" checked={selected.has(a.id)} onChange={() => toggle(a.id)} />
                    </td>
                    <td className="mono">{a.id}</td>
                    <td>
                      <div className="ellipsis">{a.name}</div>
                      <div className="muted small ellipsis">{a.description}</div>
                    </td>
                    <td>
                      <span className={`kind k-${a.kind}`}>{KIND_LABEL[a.kind]}</span>
                    </td>
                    <td>{a.category}</td>
                    <td className="small">{a.size}</td>
                    <td className="small">{a.triBudget || ''}</td>
                    <td>{a.priority}</td>
                    <td>
                      <span className={`status ${a.status === 'Üretildi' ? 'ok' : ''}`}>{statusLabel(a.status)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filtered.length > 600 && (
              <p className="muted center">{L('İlk 600 satır gösteriliyor — filtreyi daraltın.', 'Showing the first 600 rows — narrow the filter.', '仅显示前 600 行，请缩小筛选范围。')}</p>
            )}
          </div>
        )}
      </div>

      {open && (
        <aside className="split-side">
          <div className="row between">
            <h2 className="mono">{open.id}</h2>
            <div className="row" style={{ gap: 6 }}>
              <AiFillButton className="small" label={L('Doldur', 'Fill', '填充')} spec={() => assetSpec(open)} onApply={(r) => r.values && edit(open.id, applyAsset(r.values))} />
              <button className="icon-btn" title={L('Kapat', 'Close', '关闭')} onClick={() => setOpenId(null)}>
                ✕
              </button>
            </div>
          </div>
          <Field label={L('Ad', 'Name', '名称')}>
            <TextInput value={open.name} onChange={(v) => edit(open.id, { name: v })} />
          </Field>
          <Field label={L('Tür', 'Kind', '类型')}>
            <Select value={open.kind} onChange={(v) => edit(open.id, { kind: v as AssetKind })} options={Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))} />
          </Field>
          <div className="grid2">
            <Field label={L('Kategori', 'Category', '类别')}>
              <TextInput value={open.category} onChange={(v) => edit(open.id, { category: v })} />
            </Field>
            <Field label={L('Alt kategori', 'Subcategory', '子类别')}>
              <TextInput value={open.subcategory} onChange={(v) => edit(open.id, { subcategory: v })} />
            </Field>
          </div>
          <Field label={L('Tasarım notu / açıklama', 'Design note / description', '设计说明 / 描述')}>
            <TextArea rows={5} value={open.description} onChange={(v) => edit(open.id, { description: v })} />
          </Field>
          <div className="grid2">
            <Field
              label={L('Boyut (m)', 'Size (m)', '尺寸（米）')}
              help={L('ör. 4x4x0.3 — Blender bu boyuta ölçekler', 'e.g. 4x4x0.3 — Blender scales to this size', '例如 4x4x0.3，Blender 会缩放至此尺寸')}
            >
              <TextInput value={open.size} onChange={(v) => edit(open.id, { size: v })} />
            </Field>
            <Field label={L('Üçgen bütçesi', 'Triangle budget', '三角面预算')} help={open.budgetNote}>
              <NumberInput value={open.triBudget} onChange={(v) => edit(open.id, { triBudget: v })} />
            </Field>
          </div>
          <Field label={L('Renk / malzeme', 'Color / material', '颜色 / 材质')}>
            <TextInput value={open.materials} onChange={(v) => edit(open.id, { materials: v })} />
          </Field>
          <div className="grid2">
            <Field label={L('Öncelik', 'Priority', '优先级')}>
              <TextInput value={open.priority} onChange={(v) => edit(open.id, { priority: v })} />
            </Field>
            <Field label={L('Durum', 'Status', '状态')}>
              <TextInput value={open.status} onChange={(v) => edit(open.id, { status: v })} />
            </Field>
          </div>
          {Object.keys(open.extra).length > 0 && (
            <div className="extra">
              <div className="field-label">{L('Diğer sütunlar (prompt motoru bunları da okur)', 'Other columns (the prompt engine reads these too)', '其他列（提示词引擎也会读取）')}</div>
              {Object.entries(open.extra).map(([k, v]) => (
                <div key={k} className="kv">
                  <span>{k}</span>
                  <span>{v}</span>
                </div>
              ))}
            </div>
          )}
          <div className="row between">
            <span className="muted small">
              {L('Kaynak', 'Source', '来源')}: {open.source}
            </span>
            <button
              className="btn ghost danger small"
              onClick={async () =>
                (await confirmDialog({
                  title: L(`“${open.name || open.id}” silinsin mi?`, `Delete “${open.name || open.id}”?`, `删除“${open.name || open.id}”？`),
                  message: L('Üretilmiş dosyalar silinmez; yalnızca listeden çıkar.', 'Generated files are kept; it is only removed from the list.', '生成的文件会保留，只会从列表中移除。'),
                  danger: true
                })) && remove(open.id)
              }
            >
              <Icon name="trash" size={14} /> {L('Listeden sil', 'Remove from list', '从列表中移除')}
            </button>
          </div>
        </aside>
      )}
    </div>
  )
}
