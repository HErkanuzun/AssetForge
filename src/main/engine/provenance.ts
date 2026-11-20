// SPDX-License-Identifier: AGPL-3.0-only
// Köken: ComfyUI workflow'undan model tespiti ve ticari mod için hattın lisans denetimi
import fs from 'node:fs'
import { detectComfyModel, licenseOf, nodeProvenance, SERVICES, type PlanInfo } from '../../shared/licenses'
import { NODE_DEF_MAP } from '../../shared/nodes'
import type { Pipeline, Provenance } from '../../shared/types'
import { resolveWorkflow } from '../integrations/comfyLibrary'

export function comfyProvenance(wf: { path: string; name: string }): Provenance {
  let text = wf.name
  try {
    text += '\n' + fs.readFileSync(wf.path, 'utf8')
  } catch {
    /* workflow okunamadı: yalnızca adı */
  }
  return { service: 'comfyui', model: detectComfyModel(text), workflow: wf.name }
}

/** Hattın üreten adımlarının lisansları: ticari kullanılamayanlar engellenir, koşullu / bilinmeyenler uyarı olur */
export function checkPipelineLicenses(pipeline: Pipeline, plans: PlanInfo): { blocked: string[]; warnings: string[] } {
  const blocked: string[] = []
  const warnings: string[] = []
  for (const node of pipeline.nodes) {
    let prov = nodeProvenance(node.type, node.params)
    const svc = SERVICES[prov.service]
    if (!svc?.ai) continue
    if (prov.service === 'comfyui') {
      try {
        prov = comfyProvenance(resolveWorkflow(String(node.params.workflow ?? '') || (node.type === 'audio.music' ? 'builtin:ace_step_music' : '')))
      } catch {
        /* workflow bulunamadı: model bilinmiyor */
      }
    }
    const lic = licenseOf(prov, plans)
    const label = `${NODE_DEF_MAP[node.type]?.label ?? node.type}${prov.model ? ` (${prov.model})` : ''}`
    if (lic.commercial === 'no') blocked.push(`${label}: ${lic.name}`)
    else if (lic.commercial !== 'yes') warnings.push(`Lisans — ${label}: ${lic.note}`)
  }
  return { blocked, warnings }
}
