// SPDX-License-Identifier: AGPL-3.0-only
// Ayarlar → Yerel araçlar → ComfyUI: bu bilgisayara kurulum, başlat/durdur ve düğüm editörünü açma
import { useCallback, useEffect, useState } from 'react'
import type { ComfyLocalStatus } from '../../../shared/types'
import { useStore } from '../store'
import { Icon } from './icons'

import { L } from '../../../shared/i18n'
export default function ComfyLocal() {
  const { toast } = useStore()
  const [st, setSt] = useState<ComfyLocalStatus | null>(null)
  const [busy, setBusy] = useState('')
  const [lines, setLines] = useState<string[]>([])

  const refresh = useCallback(
    () =>
      window.forge.comfy
        .status()
        .then(setSt, (e: Error) => setSt((prev) => ({ steps: prev?.steps ?? [], healthy: false, running: false, home: prev?.home ?? '', url: prev?.url ?? '', remote: false, error: e.message }))),
    []
  )
  useEffect(() => {
    refresh()
    const t = window.setInterval(refresh, 8000)
    const off = window.forge.comfy.onLog((l) => setLines((x) => [...x.slice(-300), l]))
    return () => {
      window.clearInterval(t)
      off()
    }
  }, [refresh])

  const step = async (id: string) => {
    setBusy(id)
    setLines((x) => [...x, `▶ ${id}`])
    try {
      await window.forge.comfy.step(id)
      toast(L(`ComfyUI: ${id} tamam`, `ComfyUI: ${id} done`), 'ok')
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusy('')
      refresh()
    }
  }

  const led = st?.healthy ? 'on' : st?.running ? 'wait' : ''
  const installed = !!st && st.steps.length > 0 && st.steps.filter((s) => s.id !== 'start').every((s) => s.done)
  const next = st?.steps.find((s) => !s.done)
  return (
    <div className="comfy-local">
      <div className="svc">
        <span className={`led ${led}`} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{st?.healthy ? L('ComfyUI çalışıyor', 'ComfyUI is running') : st?.running ? L('ComfyUI açılıyor…', 'ComfyUI is starting…') : L('ComfyUI kapalı', 'ComfyUI is stopped')}</b>
          <div className="muted small ellipsis">
            {st?.healthy
              ? st.info
              : (st?.error ?? (st?.remote ? L(`Uzak sunucu: ${st.url}`, `Remote server: ${st.url}`) : L(`Bu bilgisayarda: ${st?.home ?? '…'}`, `On this computer: ${st?.home ?? '…'}`)))}
          </div>
        </div>
        {st?.healthy && (
          <button
            className="btn"
            onClick={() => window.forge.comfy.open()}
            title={L(
              'ComfyUI’ın düğüm editörünü tarayıcıda açar; workflow’larınızı orada kurup Export (API) ile kaydedin',
              'Opens the ComfyUI node editor in the browser; build your workflows there and save them with Export (API)'
            )}
          >
            <Icon name="link" size={13} /> {L('Düğüm editörünü aç', 'Open node editor')}
          </button>
        )}
        {!st?.remote &&
          (st?.healthy || st?.running ? (
            <button className="btn" disabled={!!busy} onClick={() => step('stop')}>
              {L('Durdur', 'Stop')}
            </button>
          ) : (
            <button className="btn primary" disabled={!!busy || !installed} onClick={() => step('start')}>
              {busy === 'start' ? <span className="spinner" /> : <Icon name="play" size={13} />} {L('Başlat', 'Start')}
            </button>
          ))}
      </div>
      {!st?.remote && (
        <div className="steps">
          {st?.steps.map((s, i) => (
            <div key={s.id} className={`step ${s.done ? 'done' : ''}`}>
              <span className="dot">{s.done ? <Icon name="check" size={11} strokeWidth={3} /> : i + 1}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div>{s.label}</div>
                {s.hint && <div className="dim small">{s.hint}</div>}
              </div>
              {s.id !== 'start' && (
                <button className={`btn ${next?.id === s.id ? 'primary' : ''}`} disabled={!!busy} onClick={() => step(s.id)} style={{ height: 28 }}>
                  {busy === s.id ? <span className="spinner" /> : s.done ? L('Tekrar', 'Again') : L('Kur', 'Install')}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {(lines.length > 0 || busy) && <div className="console">{lines.join('\n')}</div>}
      {!st?.remote && (
        <button className="btn ghost" style={{ marginTop: 6 }} onClick={async () => setLines((await window.forge.comfy.logs()).split(/\r?\n/).slice(-200))}>
          <Icon name="terminal" size={14} /> {L('Sunucu günlüğü', 'Server log')}
        </button>
      )}
    </div>
  )
}
