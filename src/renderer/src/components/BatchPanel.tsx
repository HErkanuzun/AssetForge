// SPDX-License-Identifier: AGPL-3.0-only
// İşler sayfası: toplu üretimler (ilerleme, harcama / tavan, durdur, başarısızları yeniden üret, rapor)
import { useEffect, useState } from 'react'
import type { BatchRecord } from '../../../shared/types'
import { fmtDuration } from '../../../shared/estimate'
import { useStore } from '../store'
import Markdown from './Markdown'
import { AsyncButton } from './ui'

import { L } from '../../../shared/i18n'
export default function BatchPanel() {
  const { toast } = useStore()
  const [list, setList] = useState<BatchRecord[]>([])
  const [report, setReport] = useState<{ name: string; text: string } | null>(null)

  useEffect(() => {
    window.forge.batch.list().then(setList, () => undefined)
    return window.forge.batch.onUpdate((b) => setList((l) => [b, ...l.filter((x) => x.id !== b.id)].sort((a, c) => c.createdAt - a.createdAt)))
  }, [])

  if (!list.length) return null
  return (
    <div className="batch-list">
      <div className="muted small">{L('Toplu üretimler', 'Batch runs', '批量生成')}</div>
      {list.slice(0, 5).map((b) => {
        const finished = b.counts.done + b.counts.failed + b.counts.canceled
        return (
          <div key={b.id} className="batch-row">
            <div className="row between">
              <b className="ellipsis small">{b.name}</b>
              <span className={`status ${b.status === 'done' ? 'ok' : ''}`}>
                {b.status === 'running' ? L('sürüyor', 'running', '运行中') : b.status === 'done' ? L('bitti', 'done', '已完成') : L('durdu', 'stopped', '已停止')}
              </span>
            </div>
            <div className="progress inline" style={{ width: '100%' }}>
              <span style={{ width: `${b.counts.total ? (finished / b.counts.total) * 100 : 0}%` }} />
            </div>
            <div className="muted small">
              {b.counts.done}✓ {b.counts.failed ? `${b.counts.failed}✗ ` : ''}
              {b.counts.canceled ? `${b.counts.canceled}⏹ ` : ''}/ {b.counts.total} · ~{b.spentUsd.toFixed(2)} ${b.budgetUsd ? ` / ${b.budgetUsd.toFixed(0)} $` : ''}
              {b.status === 'running' && b.wallSeconds ? L(` · tahmini ${fmtDuration(b.wallSeconds)}`, ` · about ${fmtDuration(b.wallSeconds)}`, ` · 约 ${fmtDuration(b.wallSeconds)}`) : ''}
            </div>
            {b.stoppedReason && <div className="small warn-text">{b.stoppedReason}</div>}
            <div className="row" style={{ gap: 6, marginTop: 4 }}>
              {b.status === 'running' && (
                <AsyncButton className="ghost small" onClick={() => window.forge.batch.stop(b.id)}>
                  {L('⏹ Durdur', '⏹ Stop', '⏹ 停止')}
                </AsyncButton>
              )}
              {b.report && (
                <AsyncButton className="ghost small" onClick={async () => setReport({ name: b.name, text: await window.forge.batch.report(b.id) })}>
                  {L('📄 Rapor', '📄 Report', '📄 报告')}
                </AsyncButton>
              )}
              {b.status !== 'running' && b.counts.failed + b.counts.canceled > 0 && (
                <AsyncButton
                  className="ghost small"
                  onClick={async () => {
                    const r = await window.forge.batch.retry(b.id)
                    toast(
                      L(
                        `${r.counts.total} iş yeniden kuyrukta (biten adımlar önbellekten)`,
                        `${r.counts.total} jobs queued again (finished steps come from the cache)`,
                        `${r.counts.total} 个任务已重新排队（已完成的步骤直接使用缓存）`
                      ),
                      'ok'
                    )
                  }}
                >
                  ↻ {L('Başarısızları yeniden üret', 'Regenerate failed ones', '重新生成失败项')}
                </AsyncButton>
              )}
            </div>
          </div>
        )
      })}
      {report && (
        <div className="modal-back" onClick={() => setReport(null)}>
          <div className="modal wide" onClick={(e) => e.stopPropagation()}>
            <div className="row between">
              <h2>{report.name}</h2>
              <button className="icon-btn" title={L('Kapat', 'Close', '关闭')} aria-label={L('Kapat', 'Close', '关闭')} onClick={() => setReport(null)}>
                ✕
              </button>
            </div>
            <div className="report-md">
              <Markdown text={report.text || L('Rapor henüz yazılmadı.', 'The report has not been written yet.', '报告尚未生成。')} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
