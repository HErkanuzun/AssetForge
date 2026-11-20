// SPDX-License-Identifier: AGPL-3.0-only
// Hazır ComfyUI workflow paketini resmî ComfyUI şablonlarından (comfyui-workflow-templates, MIT) üretir.
// Kullanım: node scripts/build-comfy-pack.ts <şablon klasörü> [ComfyUI adresi]
//   ör. node scripts/build-comfy-pack.ts D:/AssetForgeData/comfyui/venv/Lib/site-packages/comfyui_workflow_templates_json/templates
// Çalışan bir ComfyUI gerekir (düğüm şemaları /object_info'dan alınır, sonuç /prompt ile doğrulanır).
import fs from 'node:fs'
import path from 'node:path'
import { missingInputs, uiToApi, type ApiWorkflow, type ObjectInfo } from '../src/shared/comfyConvert.ts'

interface PackItem {
  template: string
  out: string
  titles: Record<string, string>
  patch?: (wf: ApiWorkflow) => void
}

const PACK: PackItem[] = [
  { template: 'flux_schnell.json', out: 'flux_schnell_api.json', titles: { '6': 'AF:prompt', '31': 'AF:seed' } },
  { template: '3d_hunyuan3d-v2.1.json', out: 'hunyuan3d_21_api.json', titles: { '2': 'AF:image', '19:7': 'AF:seed' } },
  {
    template: '3d_pixal3d_trellis2_image_to_model.json',
    out: 'trellis2_api.json',
    titles: { '122': 'AF:image' },
    // 700 bin yüz oyun için çok; AssetForge Blender'da kategori bütçesine ayrıca indirir
    patch: (wf) => {
      for (const n of Object.values(wf)) if (n.class_type === 'DecimateMesh') n.inputs.target_face_count = 150000
    }
  },
  { template: 'audio_stable_audio_example.json', out: 'stable_audio_sfx_api.json', titles: { '6': 'AF:prompt', '7': 'AF:negative', '11': 'AF:seconds', '3': 'AF:seed' } }
]

const [dir, url = 'http://127.0.0.1:8188'] = process.argv.slice(2)
if (!dir) throw new Error('şablon klasörü verilmedi')
const info = (await (await fetch(`${url}/object_info`)).json()) as ObjectInfo
const outDir = path.join(import.meta.dirname, '..', 'resources', 'comfyui', 'workflows')
const manifest: Record<string, unknown> = {}

for (const item of PACK) {
  const ui = JSON.parse(fs.readFileSync(path.join(dir, item.template), 'utf8'))
  const r = uiToApi(ui, info)
  for (const [id, title] of Object.entries(item.titles)) {
    if (!r.workflow[id]) throw new Error(`${item.template}: düğüm ${id} yok`)
    r.workflow[id]._meta = { title }
  }
  item.patch?.(r.workflow)
  const miss = missingInputs(r.workflow, info)
  if (miss.length) throw new Error(`${item.template}: eksik girişler ${miss.join(', ')}`)
  const res = await fetch(`${url}/prompt`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: r.workflow }) })
  const body = (await res.json()) as { node_errors?: Record<string, { errors: { type: string }[] }> }
  // Model dosyası ve örnek görsel bu makinede olmayabilir; başka hata yapısal sorundur
  const bad = Object.entries(body.node_errors ?? {}).flatMap(([id, e]) => e.errors.filter((x) => x.type !== 'value_not_in_list' && x.type !== 'custom_validation_failed').map((x) => `${id}:${x.type}`))
  if (bad.length) throw new Error(`${item.template}: doğrulama hatası ${bad.join(', ')}`)
  fs.writeFileSync(path.join(outDir, item.out), JSON.stringify(r.workflow, null, 1) + '\n')
  manifest[item.out] = r.models
  console.log(`${item.out}: ${Object.keys(r.workflow).length} düğüm, ${r.models.length} model`)
}
console.log(JSON.stringify(manifest, null, 1))
