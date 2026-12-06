// SPDX-License-Identifier: AGPL-3.0-only
// Resim içinde resim üretim penceresi: üretime gönderilen işler sağ altta küçük, canlı bir kartta akar.
// Tıklayınca kart Üretim kuyruğuna büyüyerek dönüşür (View Transitions); adımlar ve işler sırayla kayarak değişir.
import { useStore } from '../store'
import { Icon } from './icons'
import { L } from '../../../shared/i18n'
import { activeStep, jobSteps, type PipSession } from '../../../shared/pipView'

/** Kart ile Üretim kuyruğu sayfasının ortak geçiş adı (biri diğerine dönüşür) */
export const PIP_VT_NAME = 'af-production'

export default function ProductionPip({ session, onExpand, onClose, shifted }: { session: PipSession; onExpand: () => void; onClose: () => void; shifted: boolean }) {
  const { project } = useStore()
  const job = session.current
  const pipeline = job ? project?.pipelines.find((p) => p.id === job.pipelineId) : undefined
  const steps = job ? jobSteps(job, pipeline) : []
  const step = activeStep(steps)
  const finishedCount = session.done + session.failed + session.canceled
  const ratio = session.total ? finishedCount / session.total : 0
  const R = 15
  const C = 2 * Math.PI * R
  const state = session.finished ? (session.failed ? 'warn' : 'ok') : 'run'

  return (
    <aside className={`pip ${state} ${shifted ? 'shifted' : ''}`} style={{ viewTransitionName: PIP_VT_NAME }} aria-label={L('Üretim hattı', 'Production line')}>
      <header className="pip-head">
        <button type="button" className="pip-open" onClick={onExpand} title={L('Üretim kuyruğunu aç', 'Open the production queue')}>
          <span className="pip-ring" aria-hidden>
            <svg viewBox="0 0 36 36" width="36" height="36">
              <circle cx="18" cy="18" r={R} className="pip-ring-bg" />
              <circle cx="18" cy="18" r={R} className="pip-ring-fg" strokeDasharray={C} strokeDashoffset={C * (1 - ratio)} />
            </svg>
            <b>{session.finished ? (session.failed ? '!' : '✓') : finishedCount}</b>
          </span>
          <span className="pip-title">
            <b>{session.finished ? L('Üretim bitti', 'Production finished') : L('Üretim hattı', 'Production line')}</b>
            <small>
              {L(`${session.total} işten ${session.done} bitti`, `${session.done} of ${session.total} done`)}
              {session.failed ? L(` · ${session.failed} hata`, ` · ${session.failed} failed`) : ''}
              {session.queued ? L(` · ${session.queued} sırada`, ` · ${session.queued} queued`) : ''}
            </small>
          </span>
        </button>
        <button type="button" className="pip-btn" onClick={onExpand} aria-label={L('Büyüt', 'Expand')} title={L('Büyüt', 'Expand')}>
          <Icon name="expand" size={14} />
        </button>
        <button type="button" className="pip-btn" onClick={onClose} aria-label={L('Gizle', 'Hide')} title={L('Gizle (üretim sürer)', 'Hide (production continues)')}>
          <Icon name="x" size={14} />
        </button>
      </header>

      {job && (
        <button type="button" key={job.id} className="pip-job" onClick={onExpand}>
          <span className="pip-asset">
            <b>{job.assetName}</b>
            <small>{job.pipelineName}</small>
          </span>
          <span className="pip-steps" aria-hidden>
            {steps.map((s) => (
              <i key={s.id} className={`pip-dot ${s.status} ${s.id === step?.id && !session.finished ? 'cur' : ''}`} />
            ))}
          </span>
          {step && (
            <span key={`${job.id}:${step.id}:${step.status}`} className={`pip-step ${step.status}`}>
              <span>
                {job.status === 'failed'
                  ? L('Hata: ', 'Failed: ') + (job.error ?? '')
                  : job.status === 'done'
                    ? L('Tamamlandı', 'Completed')
                    : job.status === 'queued'
                      ? L('Sırada bekliyor', 'Waiting in the queue')
                      : `${step.label}${step.status === 'retrying' ? L(' · yeniden deneniyor', ' · retrying') : ''}`}
              </span>
              {job.status === 'running' && step.status === 'running' && step.progress > 0 && <em>{step.progress}%</em>}
            </span>
          )}
        </button>
      )}

      {session.next && !session.finished && (
        <div className="pip-next" key={session.next.id}>
          {L('Sıradaki:', 'Up next:')} <b>{session.next.assetName}</b>
        </div>
      )}
    </aside>
  )
}
