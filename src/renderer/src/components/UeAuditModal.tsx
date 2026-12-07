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
    ok: L('Yerinde', 'In place'),
    moved: L('Taşınmış', 'Moved'),
    missing: L('Unreal’da yok', 'Not in Unreal'),
    pending: L('Gönderilmedi', 'Not sent yet')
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
      if (r.shown) toast(L(`Unreal’da ${r.shown} dosya seçildi`, `${r.shown} files selected in Unreal`), 'ok')
      else toast(L('Bu dosyalar artık Unreal’da yok; yeniden tarayın', 'These files are no longer in Unreal; scan again'), 'info')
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
        { id: 'issues', label: L('Sorunlu', 'Needs a look'), n: issues, tone: issues ? 'warn' : '' },
        { id: 'moved', label: UE_STATE_LABEL('moved'), n: r.counts.moved },
        { id: 'missing', label: UE_STATE_LABEL('missing'), n: r.counts.missing },
        ...(r.tags ? [{ id: 'orphans' as Filter, label: L('Kalıntı', 'Leftovers'), n: r.orphans.length }] : []),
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
      title={L('Unreal denetimi', 'Unreal check')}
      sub={L('Bu projenin asset’leri açık Unreal projesinde nerede? Unreal’da hiçbir şey değişmez.', 'Where are this project’s assets in the open Unreal project? Nothing changes in Unreal.')}
      footer={
        <>
          <button className="btn ghost" disabled={busy} onClick={() => void scan()}>
            {busy ? <span className="spinner" /> : <Icon name="refresh" size={14} />} {L('Yeniden tara', 'Scan again')}
          </button>
          <span className="grow" />
          {movedPaths.length > 0 && (filter === 'issues' || filter === 'moved') && (
            <button className="btn" onClick={() => void show(movedPaths)}>
              <Icon name="search" size={14} /> {L('Taşınanları Unreal’da göster', 'Show moved ones in Unreal')}
            </button>
          )}
          {missingIds.length > 0 && (filter === 'issues' || filter === 'missing') && (
            <button
              className="btn"
              title={L('Kütüphanede seçer: oradan yeniden üretip Unreal’a gönderebilirsiniz', 'Selects them in the Library: generate and send them to Unreal again from there')}
              onClick={() => {
                onSelect(missingIds)
                onClose()
              }}
            >
              <Icon name="check" size={14} /> {L(`Eksik ${missingIds.length} asset’i seç`, `Select the ${missingIds.length} missing`)}
            </button>
          )}
          <button className="btn primary" onClick={onClose}>
            {L('Kapat', 'Close')}
          </button>
        </>
      }
    >
      {err && (
        <div className="ua-note err">
          <Icon name="alert" size={15} />
          <div>
            <b>{L('Unreal denetlenemedi', 'Could not check Unreal')}</b>
            <p>{err}</p>
            <p className="muted">
              {L(
                'Unreal Editor’ün açık olduğundan ve Python Editor Script Plugin ile Remote Execution’ın açık olduğundan emin olun (Ayarlar → Unreal Engine).',
                'Make sure Unreal Editor is open with the Python Editor Script Plugin and Remote Execution turned on (Settings → Unreal Engine).'
              )}
            </p>
            {r && <p className="muted">{L('Aşağıdaki liste bir önceki denetimden.', 'The list below is from the previous check.')}</p>}
          </div>
        </div>
      )}
      {busy && !r && (
        <div className="ua-busy">
          <span className="spinner" /> {L('Unreal taranıyor…', 'Scanning Unreal…')}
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
                    ? L(`Her şey yerinde: ${r.counts.ok} asset Unreal’da beklenen klasöründe.`, `All in place: ${r.counts.ok} assets are in their expected folder in Unreal.`)
                    : L(
                        'Unreal’da bu projenin asset’i yok. Üretilen asset’ler Unreal’a gönderilince burada görünür.',
                        'No assets of this project are in Unreal yet. Generated assets show up here once sent to Unreal.'
                      )}
                </>
              ) : (
                L('Bu grupta asset yok.', 'No assets in this group.')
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
                    {x.state === 'moved' && x.outside.length > 3 && <span className="muted">{L(`…ve ${x.outside.length - 3} dosya daha`, `…and ${x.outside.length - 3} more files`)}</span>}
                    {x.state === 'ok' && <code title={x.folder}>{short(x.folder)}</code>}
                    {(x.state === 'moved' || x.state === 'missing' || x.state === 'pending') && (
                      <span className="muted">
                        {x.state === 'moved' ? L('beklenen klasör: ', 'expected folder: ') : L('aktarılınca buraya gider: ', 'goes here once imported: ')}
                        {short(x.folder)}
                      </span>
                    )}
                  </div>
                  {x.paths.length > 0 && (
                    <button className="btn ghost" onClick={() => void show(x.state === 'moved' ? x.outside : x.paths)}>
                      <Icon name="search" size={13} /> {L('Göster', 'Show')}
                    </button>
                  )}
                </li>
              ))}
              {orphans.map((o) => (
                <li key={'o:' + o.id} className="ua-row orphan">
                  <span className="ua-st orphan">{L('Kalıntı', 'Leftover')}</span>
                  <div className="ua-main">
                    <b>
                      {o.id} <span>{L('bu projede artık yok', 'no longer in this project')}</span>
                    </b>
                    {o.paths.slice(0, 3).map((p) => (
                      <code key={p} title={p}>
                        {short(p)}
                      </code>
                    ))}
                    {o.paths.length > 3 && <span className="muted">{L(`…ve ${o.paths.length - 3} dosya daha`, `…and ${o.paths.length - 3} more files`)}</span>}
                  </div>
                  <button className="btn ghost" onClick={() => void show(o.paths)}>
                    <Icon name="search" size={13} /> {L('Göster', 'Show')}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="muted ua-foot">
            {r.tags
              ? L(
                  `Bütün /Game klasörü AssetForge etiketleriyle tarandı (${r.scanned} asset). Taşınmış asset’ler Unreal’ın kendi taşımasıyla bağlantılarını korur; yerlerine geri almak için Proje Kitabı → Teknik kurallar → Unreal’da düzenle…`,
                  `The whole /Game folder was scanned using AssetForge tags (${r.scanned} assets). Moved assets keep their links through Unreal’s own move; to put them back use Project Bible → Technical rules → Tidy up in Unreal…`
                )
              : L(
                  `Yalnız AssetForge kök klasörü tarandı (${r.scanned} asset); oradan dışarı taşınanlar “Unreal’da yok” görünebilir. Bütün projede bulmak için Proje Kitabı → Teknik kurallar → Aranabilir yap…`,
                  `Only the AssetForge root folder was scanned (${r.scanned} assets); ones moved out of it can show as “Not in Unreal”. To find them anywhere in the project use Project Bible → Technical rules → Make searchable…`
                )}
          </p>
        </>
      )}
    </Modal>
  )
}
