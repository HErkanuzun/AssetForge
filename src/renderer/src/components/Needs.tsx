// SPDX-License-Identifier: AGPL-3.0-only
// Eksik kurulum uyarıları (shared/needs.ts):
//   - ensureNeeds (../needs.ts): bir hat başlamadan önce sorulur; eksik varsa iş kuyruğa girmeden pencere çıkar: ne eksik, ne işe
//     yarıyor, neden; her birinin yanında onu kuran / bağlayan yere götüren düğme. "Yine de başlat" da var.
//   - NeedsBar: stüdyonun üstünde, o stüdyonun hatları için eksik olanları baştan gösteren şerit.
import { useCallback, useEffect, useState } from 'react'
import { L } from '../../../shared/i18n'
import { needInfo, type NeedId, type NeedState } from '../../../shared/needs'
import { useNav } from '../App'
import { acceptNeeds, refreshNeeds, setNeedsPrompt, useNeeds, type NeedsPending } from '../needs'
import { Icon } from './icons'
import { Modal } from './overlay'

/** Eksik bir gereksinimi düzeltilecek yere götürür */
export function useFixNeed(): (id: NeedId) => void {
  const nav = useNav()
  return useCallback(
    (id: NeedId) => {
      const f = needInfo(id).fix
      if (f.kind === 'connect') {
        try {
          sessionStorage.setItem('forge.qcFocus', f.service)
        } catch {
          /* depolama kapalı */
        }
        window.dispatchEvent(new CustomEvent('forge:qc-focus', { detail: f.service }))
        nav.openSettings('connect')
      } else if (f.kind === 'settings') nav.openSettings(f.section)
      else {
        try {
          sessionStorage.setItem('forge.kimodoSetup', '1')
        } catch {
          /* depolama kapalı */
        }
        window.dispatchEvent(new CustomEvent('forge:kimodo-setup'))
        nav.go('anim')
      }
    },
    [nav]
  )
}

function NeedRow({ m, onFix }: { m: NeedState; onFix: () => void }) {
  const info = needInfo(m.id)
  return (
    <div className="need-row">
      <span className="need-ic">
        <Icon name="alert" size={14} />
      </span>
      <div className="need-text">
        <b>{info.title}</b> <span className="dim small">· {info.what}</span>
        {m.why && <div className="small need-why">{m.why}</div>}
      </div>
      <button className="btn primary" onClick={onFix}>
        {info.fixLabel}
      </button>
    </div>
  )
}

/** Uygulamada bir kez çizilir (App): ensureNeeds pencerelerini gösterir */
export function NeedsHost() {
  const [cur, setCur] = useState<NeedsPending | null>(null)
  const fix = useFixNeed()
  useEffect(() => setNeedsPrompt((p) => setCur(p)), [])
  const done = (start: boolean) => {
    if (!cur) return
    if (start) acceptNeeds(cur.miss)
    cur.res(start)
    setCur(null)
  }
  return (
    <Modal
      open={!!cur}
      onClose={() => done(false)}
      size="md"
      tone="warn"
      icon={<Icon name="alert" size={18} />}
      title={L('Bu üretim için kurulum eksik', 'Setup is missing for this production', '本次生成缺少必要配置')}
      sub={L(
        'İş kuyruğa girmeden önce söylüyoruz: aşağıdakiler olmadan yarıda kalır. Düğmeler kurulacağı yere götürür.',
        'We are telling you before the job is queued: without these it would stop halfway. The buttons take you to where they are set up.',
        '任务入队前先提醒你：缺少以下配置会导致任务中途停止。点击按钮可前往对应设置。'
      )}
      footer={
        <>
          <button className="btn ghost" onClick={() => done(true)} title={L('Eksik adımlar başarısız olabilir', 'The missing steps may fail', '缺少的步骤可能会失败')}>
            {L('Yine de başlat', 'Start anyway', '仍然开始')}
          </button>
          <span className="grow" />
          <button className="btn" onClick={() => done(false)}>
            {L('Vazgeç', 'Cancel', '取消')}
          </button>
        </>
      }
    >
      <div className="need-list">
        {cur?.miss.map((m) => (
          <NeedRow
            key={m.id}
            m={m}
            onFix={() => {
              done(false)
              fix(m.id)
            }}
          />
        ))}
      </div>
    </Modal>
  )
}

/**
 * Stüdyonun üstünde: bu sayfanın hatları (pipelines) ya da doğrudan verilen gereksinimler (needs) için eksik olanlar.
 * Eksik yoksa hiçbir şey çizmez. onFix ile bir gereksinimin düzeltmesi sayfaya özel yapılabilir (ör. kurulum kutusunu aç).
 */
export function NeedsBar(props: { pipelines?: string[]; needs?: NeedId[]; onFix?: Partial<Record<NeedId, () => void>>; title?: string }) {
  const report = useNeeds()
  const fix = useFixNeed()
  const [miss, setMiss] = useState<NeedState[]>([])
  const key = `${(props.pipelines ?? []).join(',')}|${(props.needs ?? []).join(',')}`
  useEffect(() => {
    let live = true
    const direct = (props.needs ?? []).map((id) => report?.needs[id]).filter((x): x is NeedState => !!x && !x.ok)
    const viaPipelines = props.pipelines?.length ? window.forge.needs.check({ pipelineIds: props.pipelines }).catch(() => [] as NeedState[]) : Promise.resolve([] as NeedState[])
    viaPipelines.then((list) => {
      if (!live) return
      const all = [...direct, ...(list ?? [])]
      setMiss(all.filter((m, i) => all.findIndex((x) => x.id === m.id) === i))
    })
    return () => {
      live = false
    }
    // report: bağlantı / ayar değişince yeniden hesaplanır
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, report])
  if (!miss.length) return null
  return (
    <div className="needs-bar" role="status">
      <Icon name="alert" size={16} />
      <div className="needs-bar-text">
        <b>{props.title ?? L('Bu stüdyo için kurulum eksik', 'Setup is missing for this studio', '此页面缺少必要配置')}</b>
        <div className="muted small">
          {miss.map((m, i) => (
            <span key={m.id} title={m.why}>
              {i ? ' · ' : ''}
              {needInfo(m.id).title}: {needInfo(m.id).what}
            </span>
          ))}
        </div>
      </div>
      <span className="spacer" />
      <div className="needs-bar-actions">
        {miss.map((m) => (
          <button key={m.id} className="btn primary" title={m.why} onClick={() => (props.onFix?.[m.id] ?? (() => fix(m.id)))()}>
            {needInfo(m.id).fixLabel}
            {miss.length > 1 && needInfo(m.id).fix.kind !== 'kimodo' ? `: ${needInfo(m.id).title}` : ''}
          </button>
        ))}
        <button className="btn ghost icon-only" title={L('Yeniden denetle', 'Check again', '重新检查')} aria-label={L('Yeniden denetle', 'Check again', '重新检查')} onClick={() => refreshNeeds()}>
          <Icon name="refresh" size={14} />
        </button>
      </div>
    </div>
  )
}
