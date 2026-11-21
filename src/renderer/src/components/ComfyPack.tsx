// SPDX-License-Identifier: AGPL-3.0-only
// Hazır ComfyUI workflow paketi: her workflow'un ne ürettiği, model boyutu, bu bilgisayarda kurulu mu, tek tıkla indir
import { useCallback, useEffect, useState } from 'react'
import { BUILTIN_WORKFLOWS } from '../../../shared/builtinWorkflows'
import type { BuiltinPackStatus } from '../../../shared/types'
import { useStore } from '../store'
import { AsyncButton } from './ui'

import { L } from '../../../shared/i18n'
const KIND: Record<string, string> = { image: L('görsel', 'image'), model: '3D', audio: L('ses', 'audio'), anim: L('animasyon', 'animation') }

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
        <p className="muted small">
          {L(
            'Bu bilgisayarda AssetForge’un kurduğu ComfyUI yok: modelleri aşağıdaki kurulumla indirebilir ya da kendi sunucunuza elle koyabilirsiniz.',
            'There is no AssetForge-installed ComfyUI on this computer: you can download the models with the setup below or put them on your own server by hand.'
          )}
        </p>
      )}
      <table className="table">
        <thead>
          <tr>
            <th>Workflow</th>
            <th style={{ width: 70 }}>{L('Üretir', 'Makes')}</th>
            <th style={{ width: 110 }}>{L('Boyut / GPU', 'Size / GPU')}</th>
            <th style={{ width: 210 }}>{L('Durum', 'Status')}</th>
          </tr>
        </thead>
        <tbody>
          {BUILTIN_WORKFLOWS.map((b) => {
            const st = status.find((x) => x.id === b.id)
            const p = prog[b.id]
            return (
              <tr key={b.id}>
                <td>
                  <div>{b.name.replace(/^(Hazır|Ready): /, '')}</div>
                  <div className="muted small">{b.note}</div>
                </td>
                <td>{KIND[b.kind]}</td>
                <td className="small">
                  {b.sizeGb} GB · {b.vramGb}+ GB
                </td>
                <td>
                  {st?.ready ? (
                    <span className="status ok">{L('✓ modeller hazır', '✓ models ready')}</span>
                  ) : p && p.total && p.done < p.total ? (
                    <span className="small">
                      {p.file}: {L(`%${Math.round((p.done / p.total) * 100)}`, `${Math.round((p.done / p.total) * 100)}%`)}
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
                              toast(L(`${b.name}: modeller indirildi`, `${b.name}: models downloaded`), 'ok')
                            } finally {
                              setProg((m) => ({ ...m, [b.id]: { file: '', done: 0, total: 0 } }))
                              refresh()
                            }
                          }}
                        >
                          ↓ {L('İndir', 'Download')}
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
        {L(
          'Düğümlerde “Hazır: …” adıyla seçilir; hepsi çekirdek ComfyUI düğümleriyle çalışır, custom node gerekmez. Arayüz biçiminde kaydedilmiş (Save) workflow’ları da kitaplığa ekleyebilirsiniz: AssetForge açık bir sunucuyla API biçimine çevirir.',
          'Pick them in nodes by their “Ready: …” names; all run on core ComfyUI nodes, no custom nodes needed. You can also add workflows saved in UI format (Save) to the library: AssetForge converts them to API format with a running server.'
        )}
      </p>
    </div>
  )
}
