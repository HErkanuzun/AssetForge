// SPDX-License-Identifier: AGPL-3.0-only
// Ajan Görevi düğümünün izin kartı: düğüm onay sormadan dış araç ya da terminal kullanacaksa bu bilgisayarda izinli
// olup olmadığını gösterir; izin verir ya da kaldırır. İzin içeriğe bağlıdır (görev, araçlar, terminal, beceri).
import { useEffect, useState } from 'react'
import type { AgentTrustView, ParamValue } from '../../../shared/types'
import { L } from '../../../shared/i18n'
import { AsyncButton } from './ui'
import { Icon } from './icons'
import { useStore } from '../store'

export function AgentTrust({ pipelineId, nodeId, params }: { pipelineId: string; nodeId: string; params: Record<string, ParamValue> }) {
  const { toast } = useStore()
  const [view, setView] = useState<AgentTrustView | null>(null)
  const sig = JSON.stringify([pipelineId, nodeId, params.engine, params.mcp, params.shell, params.task, params.skill])
  useEffect(() => {
    let alive = true
    const t = setTimeout(() => {
      window.forge.agent
        .trustState(pipelineId, nodeId, params)
        .then((v) => alive && setView(v))
        .catch(() => alive && setView(null))
    }, 250)
    return () => {
      alive = false
      clearTimeout(t)
    }
    // sig, izni etkileyen değerlerin tamamıdır
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig])
  if (!view?.needs) return null
  const what = [...view.servers, view.shell ? L('terminal', 'terminal') : ''].filter(Boolean).join(', ')
  const act = async (fn: typeof window.forge.agent.trustGrant) => {
    try {
      setView(await fn(pipelineId, nodeId, params))
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }
  return (
    <div className={`agent-trust ${view.granted ? 'ok' : 'warn'}`}>
      <Icon name={view.granted ? 'check' : 'alert'} size={16} />
      <div>
        <b>{view.granted ? L('Bu bilgisayarda izinli', 'Allowed on this computer') : L('İzin gerekli', 'Permission needed')}</b>
        <p className="small">
          {view.granted
            ? L(
                `Onay sormadan kullanır: ${what}. Görev, araçlar ya da terminal ayarı değişirse izin düşer.`,
                `Uses without asking: ${what}. If the task, the tools or the terminal setting change, the permission is dropped.`
              )
            : L(
                `Onay sormadan kullanacak: ${what}. Masaüstünde başlatınca bir kez sorulur; Yapımcı ya da web’den başlatılacaksa şimdi izin ver.`,
                `Will use without asking: ${what}. Starting it on the desktop asks once; if the Producer or the web will start it, allow it now.`
              )}
        </p>
        <AsyncButton className={view.granted ? 'ghost small' : 'small'} onClick={() => act(view.granted ? window.forge.agent.trustRevoke : window.forge.agent.trustGrant)}>
          {view.granted ? L('İzni kaldır', 'Remove permission') : L('İzin ver', 'Allow')}
        </AsyncButton>
      </div>
    </div>
  )
}
