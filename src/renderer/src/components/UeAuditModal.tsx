// SPDX-License-Identifier: AGPL-3.0-only
// "Unreal'ı denetle" (Kütüphane): AssetForge asset'lerinin açık Unreal projesindeki durumu. Yerinde, taşınmış,
// üretildiği hâlde Unreal'da yok, henüz gönderilmemiş ve (etiketler açıksa) projede artık olmayan kalıntılar.
// Unreal'da hiçbir şey değişmez; yalnız Content Browser istenen dosyalara götürülür.
import { useEffect, useMemo, useState } from 'react'
import type { UeAuditReport, UeAuditRow, UeAuditState } from '../../../shared/ueAudit'
import { L } from '../../../shared/i18n'
import { useStore } from '../store'
import { Icon } from './icons'
import { Modal } from './overlay'
import '../ueaudit.css'

type Filter = 'issues' | UeAuditState | 'orphans'

export const UE_STATE_LABEL = (s: UeAuditState): string =>
  ({
    ok: L('Yerinde', 'In place', '原位'),
    moved: L('Taşınmış', 'Moved', '已移动'),
    missing: L('Unreal’da yok', 'Not in Unreal', 'Unreal 中不存在'),
    pending: L('Gönderilmedi', 'Not sent yet', '尚未发送')
  })[s]

const short = (p: string): string => p.replace(/^\/Game\//, '')

export default function UeAuditModal(props: {
  open: boolean
  onClose: () => void
  /** son rapor (kartlardaki rozetler için) */
  report: UeAuditReport | null
  onReport: (r: UeAuditReport) => void
  /** Kütüphanede bu asset'leri seç (yeniden üretmek / göndermek için) */
  onSelect: (ids: string[]) => void
}) {
  const { open, onClose, report, onReport, onSelect } = props
  const { project, toast } = useStore()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [filter, setFilter] = useState<Filter>('issues')
  const names = useMemo(() => new Map((project?.assets ?? []).map((a) => [a.id, a.name])), [project?.assets])

  const scan = async () => {
    setBusy(true)
    setErr('')
    try {
      const r = await window.forge.ueAudit()
      onReport(r)
      const issues = r.counts.moved + r.counts.missing + r.orphans.length
      setFilter(issues ? 'issues' : 'ok')
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  // Pencere her açılışta taze tarar (Unreal'da elle yapılan taşımalar da görünsün)
  useEffect(() => {
    if (open) void scan()
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const show = async (paths: string[]) => {
    try {
      const r = await window.forge.ueShow(paths)
      if (r.shown) toast(L(`Unreal’da ${r.shown} dosya seçildi`, `${r.shown} files selected in Unreal`, `已在 Unreal 中选择 ${r.shown} 个文件`), 'ok')
      else toast(L('Bu dosyalar artık Unreal’da yok; yeniden tarayın', 'These files are no longer in Unreal; scan again', '这些文件已不在 Unreal 中；请重新扫描'), 'info')
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }

  const r = report
  const issues = r ? r.counts.moved + r.counts.missing + r.orphans.length : 0
  const rows: UeAuditRow[] = !r || filter === 'orphans' ? [] : r.rows.filter((x) => (filter === 'issues' ? x.state === 'moved' || x.state === 'missing' : x.state === filter))
  const orphans = r && (filter === 'orphans' || filter === 'issues') ? r.orphans : []
  const movedPaths = r ? r.rows.flatMap((x) => (x.state === 'moved' ? x.outside : [])) : []
  const missingIds = r ? r.rows.filter((x) => x.state === 'missing').map((x) => x.id) : []

  const tabs: { id: Filter; label: string; n: number; tone?: string }[] = r
    ? [
        { id: 'issues', label: L('Sorunlu', 'Needs a look', '待处理'), n: issues, tone: issues ? 'warn' : '' },
        { id: 'moved', label: UE_STATE_LABEL('moved'), n: r.counts.moved },
        { id: 'missing', label: UE_STATE_LABEL('missing'), n: r.counts.missing },
        ...(r.tags ? [{ id: 'orphans' as Filter, label: L('Kalıntı', 'Leftovers', '残留项'), n: r.orphans.length }] : []),
        { id: 'ok', label: UE_STATE_LABEL('ok'), n: r.counts.ok, tone: 'ok' },
        { id: 'pending', label: UE_STATE_LABEL('pending'), n: r.counts.pending }
      ]
    : []

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      icon={<Icon name="gauge" size={18} />}
      title={L('Unreal denetimi', 'Unreal check', 'Unreal 检查')}
      sub={L(
        'Bu projenin asset’leri açık Unreal projesinde nerede? Unreal’da hiçbir şey değişmez.',
        'Where are this project’s assets in the open Unreal project? Nothing changes in Unreal.',
        '查看本项目资产在当前 Unreal 项目中的位置；不会改动 Unreal 中的任何内容。'
      )}
      footer={
        <>
          <button className="btn ghost" disabled={busy} onClick={() => void scan()}>
            {busy ? <span className="spinner" /> : <Icon name="refresh" size={14} />} {L('Yeniden tara', 'Scan again', '重新扫描')}
          </button>
          <span className="grow" />
          {movedPaths.length > 0 && (filter === 'issues' || filter === 'moved') && (
            <button className="btn" onClick={() => void show(movedPaths)}>
              <Icon name="search" size={14} /> {L('Taşınanları Unreal’da göster', 'Show moved ones in Unreal', '在 Unreal 中显示已移动的资产')}
            </button>
          )}
          {missingIds.length > 0 && (filter === 'issues' || filter === 'missing') && (
            <button
              className="btn"
              title={L(
                'Kütüphanede seçer: oradan yeniden üretip Unreal’a gönderebilirsiniz',
                'Selects them in the Library: generate and send them to Unreal again from there',
                '在资产库中选中它们：可以在那里重新生成并发送到 Unreal'
              )}
              onClick={() => {
                onSelect(missingIds)
                onClose()
              }}
            >
              <Icon name="check" size={14} /> {L(`Eksik ${missingIds.length} asset’i seç`, `Select the ${missingIds.length} missing`, `选择 ${missingIds.length} 个缺失资产`)}
            </button>
          )}
          <button className="btn primary" onClick={onClose}>
            {L('Kapat', 'Close', '关闭')}
          </button>
        </>
      }
    >
      {err && (
        <div className="ua-note err">
          <Icon name="alert" size={15} />
          <div>
            <b>{L('Unreal denetlenemedi', 'Could not check Unreal', 'Unreal 检查失败')}</b>
            <p>{err}</p>
            <p className="muted">
              {L(
                'Unreal Editor’ün açık olduğundan ve Python Editor Script Plugin ile Remote Execution’ın açık olduğundan emin olun (Ayarlar → Unreal Engine).',
                'Make sure Unreal Editor is open with the Python Editor Script Plugin and Remote Execution turned on (Settings → Unreal Engine).',
                '请确认 Unreal 编辑器已打开，并启用 Python Editor Script Plugin 和 Remote Execution（设置 → Unreal Engine）。'
              )}
            </p>
            {r && <p className="muted">{L('Aşağıdaki liste bir önceki denetimden.', 'The list below is from the previous check.', '以下列表来自上一次检查。')}</p>}
          </div>
        </div>
      )}
      {busy && !r && (
        <div className="ua-busy">
          <span className="spinner" /> {L('Unreal taranıyor…', 'Scanning Unreal…', '正在扫描 Unreal…')}
        </div>
      )}
      {r && (
        <>
          <div className="seg ua-tabs" style={{ flexWrap: 'wrap' }}>
            {tabs.map((t) => (
              <button key={t.id} className={filter === t.id ? 'on' : ''} onClick={() => setFilter(t.id)}>
                {t.tone && <span className="st-dot" style={{ background: t.tone === 'ok' ? 'var(--ok)' : 'var(--warn)' }} />}
                {t.label} <span className="n">{t.n}</span>
              </button>
            ))}
          </div>
          {!rows.length && !orphans.length ? (
            <div className="ua-empty">
              {filter === 'issues' ? (
                <>
                  <Icon name="check" size={18} />{' '}
                  {r.counts.ok
                    ? L(
                        `Her şey yerinde: ${r.counts.ok} asset Unreal’da beklenen klasöründe.`,
                        `All in place: ${r.counts.ok} assets are in their expected folder in Unreal.`,
                        `一切正常：${r.counts.ok} 个资产都在 Unreal 中预期的文件夹里。`
                      )
                    : L(
                        'Unreal’da bu projenin asset’i yok. Üretilen asset’ler Unreal’a gönderilince burada görünür.',
                        'No assets of this project are in Unreal yet. Generated assets show up here once sent to Unreal.',
                        'Unreal 中还没有这个项目的资产。生成的资产发送到 Unreal 后会显示在这里。'
                      )}
                </>
              ) : (
                L('Bu grupta asset yok.', 'No assets in this group.', '此分组中没有资产。')
              )}
            </div>
          ) : (
            <ul className="ua-list">
              {rows.map((x) => (
                <li key={x.id} className={`ua-row ${x.state}`}>
                  <span className={`ua-st ${x.state}`}>{UE_STATE_LABEL(x.state)}</span>
                  <div className="ua-main">
                    <b>
                      {x.id} <span>{names.get(x.id) ?? ''}</span>
                    </b>
                    {x.state === 'moved' &&
                      x.outside.slice(0, 3).map((p) => (
                        <code key={p} title={p}>
                          {short(p)}
                        </code>
                      ))}
                    {x.state === 'moved' && x.outside.length > 3 && (
                      <span className="muted">{L(`…ve ${x.outside.length - 3} dosya daha`, `…and ${x.outside.length - 3} more files`, `……以及另外 ${x.outside.length - 3} 个文件`)}</span>
                    )}
                    {x.state === 'ok' && <code title={x.folder}>{short(x.folder)}</code>}
                    {(x.state === 'moved' || x.state === 'missing' || x.state === 'pending') && (
                      <span className="muted">
                        {x.state === 'moved' ? L('beklenen klasör: ', 'expected folder: ', '预期文件夹：') : L('aktarılınca buraya gider: ', 'goes here once imported: ', '导入后将放在这里：')}
                        {short(x.folder)}
                      </span>
                    )}
                  </div>
                  {x.paths.length > 0 && (
                    <button className="btn ghost" onClick={() => void show(x.state === 'moved' ? x.outside : x.paths)}>
                      <Icon name="search" size={13} /> {L('Göster', 'Show', '显示')}
                    </button>
                  )}
                </li>
              ))}
              {orphans.map((o) => (
                <li key={'o:' + o.id} className="ua-row orphan">
                  <span className="ua-st orphan">{L('Kalıntı', 'Leftover', '残留')}</span>
                  <div className="ua-main">
                    <b>
                      {o.id} <span>{L('bu projede artık yok', 'no longer in this project', '已不在此项目中')}</span>
                    </b>
                    {o.paths.slice(0, 3).map((p) => (
                      <code key={p} title={p}>
                        {short(p)}
                      </code>
                    ))}
                    {o.paths.length > 3 && (
                      <span className="muted">{L(`…ve ${o.paths.length - 3} dosya daha`, `…and ${o.paths.length - 3} more files`, `……以及另外 ${o.paths.length - 3} 个文件`)}</span>
                    )}
                  </div>
                  <button className="btn ghost" onClick={() => void show(o.paths)}>
                    <Icon name="search" size={13} /> {L('Göster', 'Show', '显示')}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="muted ua-foot">
            {r.tags
              ? L(
                  `Bütün /Game klasörü AssetForge etiketleriyle tarandı (${r.scanned} asset). Taşınmış asset’ler Unreal’ın kendi taşımasıyla bağlantılarını korur; yerlerine geri almak için Proje Kitabı → Teknik kurallar → Unreal’da düzenle…`,
                  `The whole /Game folder was scanned using AssetForge tags (${r.scanned} assets). Moved assets keep their links through Unreal’s own move; to put them back use Project Bible → Technical rules → Tidy up in Unreal…`,
                  `已使用造物工坊标签扫描整个 /Game 文件夹（${r.scanned} 个资产）。已移动的资产通过 Unreal 自身的移动操作保持链接；要放回原位，请使用「项目设定集 → 技术规则 → 在 Unreal 中整理…」`
                )
              : L(
                  `Yalnız AssetForge kök klasörü tarandı (${r.scanned} asset); oradan dışarı taşınanlar “Unreal’da yok” görünebilir. Bütün projede bulmak için Proje Kitabı → Teknik kurallar → Aranabilir yap…`,
                  `Only the AssetForge root folder was scanned (${r.scanned} assets); ones moved out of it can show as “Not in Unreal”. To find them anywhere in the project use Project Bible → Technical rules → Make searchable…`,
                  `只扫描了造物工坊根文件夹（${r.scanned} 个资产）；从中移出的资产可能显示为“Unreal 中不存在”。要在整个项目中查找它们，请使用「项目设定集 → 技术规则 → 设为可搜索…」`
                )}
          </p>
        </>
      )}
    </Modal>
  )
}
