// SPDX-License-Identifier: AGPL-3.0-only
// Hazır ComfyUI workflow paketi: her workflow'un ne ürettiği, model boyutu, bu bilgisayarda kurulu mu, tek tıkla indir
import { useCallback, useEffect, useState } from 'react'
import { BUILTIN_WORKFLOWS } from '../../../shared/builtinWorkflows'
import type { BuiltinPackStatus } from '../../../shared/types'
import { useStore } from '../store'
import { AsyncButton } from './ui'

const KIND: Record<string, string> = { image: 'görsel', model: '3D', audio: 'ses', anim: 'animasyon' }

export default function ComfyPack() {
  const { toast } = useStore()
  const [status, setStatus] = useState<BuiltinPackStatus[]>([])
  const [prog, setProg] = useState<Record<string, { file: string; done: number; total: number }>>({})
  const refresh = useCallback(() => window.forge.comfy.pack.status().then(setStatus, () => undefined), [])

  useEffect(() => {
    refresh()
    return window.forge.comfy.pack.onProgress((p) => setProg((m) => ({ ...m, [p.id]: p })))
  }, [refresh])

  const local = status[0]?.localInstalled ?? false
  return (
    <div className="pack-list">
      {!local && status.length > 0 && (
        <p className="muted small">Bu bilgisayarda AssetForge’un kurduğu ComfyUI yok: modelleri aşağıdaki kurulumla indirebilir ya da kendi sunucunuza elle koyabilirsiniz.</p>
      )}
      <table className="table">
        <thead>
          <tr>
            <th>Workflow</th>
            <th style={{ width: 70 }}>Üretir</th>
            <th style={{ width: 110 }}>Boyut / GPU</th>
            <th style={{ width: 210 }}>Durum</th>
          </tr>
        </thead>
        <tbody>
          {BUILTIN_WORKFLOWS.map((b) => {
            const st = status.find((x) => x.id === b.id)
            const p = prog[b.id]
            return (
              <tr key={b.id}>
                <td>
                  <div>{b.name.replace(/^Hazır: /, '')}</div>
                  <div className="muted small">{b.note}</div>
                </td>
                <td>{KIND[b.kind]}</td>
                <td className="small">
                  {b.sizeGb} GB · {b.vramGb}+ GB
                </td>
                <td>
                  {st?.ready ? (
                    <span className="status ok">✓ modeller hazır</span>
                  ) : p && p.total && p.done < p.total ? (
                    <span className="small">
                      {p.file}: %{Math.round((p.done / p.total) * 100)}
                    </span>
                  ) : (
                    <div className="row" style={{ gap: 6 }}>
                      {st && st.missing.length > 0 && (
                        <span className="muted small" title={st.missing.join('\n')}>
                          {st.missing.length} model eksik
                        </span>
                      )}
                      {local && (
                        <AsyncButton
                          className="small"
                          onClick={async () => {
                            try {
                              await window.forge.comfy.pack.download(b.id)
                              toast(`${b.name}: modeller indirildi`, 'ok')
                            } finally {
                              setProg((m) => ({ ...m, [b.id]: { file: '', done: 0, total: 0 } }))
                              refresh()
                            }
                          }}
                        >
                          ↓ İndir
                        </AsyncButton>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="muted small">
        Düğümlerde “Hazır: …” adıyla seçilir; hepsi çekirdek ComfyUI düğümleriyle çalışır, custom node gerekmez. Arayüz biçiminde kaydedilmiş (Save) workflow’ları da kitaplığa ekleyebilirsiniz:
        AssetForge açık bir sunucuyla API biçimine çevirir.
      </p>
    </div>
  )
}
