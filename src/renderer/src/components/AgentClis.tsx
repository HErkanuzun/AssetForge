// SPDX-License-Identifier: AGPL-3.0-only
// Ayarlar → Yapay zeka modelleri: aboneliğinle çalışan ajan CLI'ları (Claude Code, Codex) kurulu mu?
// Tarama yalnızca düğmeyle ya da bu kart ilk açıldığında bir kez yapılır; sonuç oturum boyunca saklanır.
import { useEffect, useState } from 'react'
import type { AgentCliInfo } from '../../../shared/types'
import { Icon } from './icons'

import { L } from '../../../shared/i18n'
export default function AgentClis() {
  const [list, setList] = useState<AgentCliInfo[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const scan = async (force: boolean) => {
    setBusy(true)
    setError('')
    try {
      setList(await window.forge.agent.clis(force))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    void scan(false)
  }, [])

  return (
    <section className="card">
      <h2>{L('Aboneliğinle çalışan ajanlar', 'Agents that run on your subscription')}</h2>
      <p className="muted small">
        {L(
          'Ajan Görevi, Montaj ve Hareket Rigi ve Oyun Tasarımı adımları API anahtarı yerine bilgisayarında kurulu Claude Code ya da Codex CLI ile de çalışabilir. Kullanmadan önce bir kez terminalde açıp giriş yapman yeterli.',
          'The Agent Task, Assembly and Motion Rig and Game Design steps can also run with Claude Code or Codex CLI installed on your computer instead of an API key. Just open it once in a terminal and sign in before use.'
        )}
      </p>
      {error && <div className="set-note warn">{error}</div>}
      {list?.map((c) => (
        <div key={c.id} className={`set-note ${c.installed && !c.error ? 'ok' : ''}`}>
          <Icon name={c.installed && !c.error ? 'check' : 'link'} size={15} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <b>{c.name}</b> — {c.installed ? (c.version ?? c.error) : L('bulunamadı', 'not found')}
            {c.path && (
              <span className="dim small ellipsis" style={{ display: 'block' }}>
                {c.path}
              </span>
            )}
          </span>
          {!c.installed && (
            <a className="small" href={c.install} target="_blank" rel="noreferrer">
              {L('Kurulum ↗', 'Install ↗')}
            </a>
          )}
        </div>
      ))}
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn" disabled={busy} onClick={() => scan(true)}>
          {busy ? <span className="spinner" /> : <Icon name="refresh" size={13} />} Yeniden tara
        </button>
      </div>
    </section>
  )
}
