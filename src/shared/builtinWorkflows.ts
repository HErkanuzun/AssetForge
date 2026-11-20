// SPDX-License-Identifier: AGPL-3.0-only
// AssetForge ile gelen hazır ComfyUI workflow'ları (resources/comfyui altında). Düğümde "builtin:<ad>" ile seçilir.

export interface BuiltinWorkflow {
  id: string
  name: string
  /** resources/comfyui altındaki yol */
  file: string
  kind: 'image' | 'model' | 'audio' | 'anim'
  /** Sunucuda bulunması gereken model dosyaları (bilgi için) */
  models: string[]
  note: string
}

export const BUILTIN_WORKFLOWS: BuiltinWorkflow[] = [
  { id: 'builtin:sdxl', name: 'Hazır: SDXL görsel', file: 'default_workflow_api.json', kind: 'image', models: ['sd_xl_base_1.0.safetensors'], note: 'Metinden görsel (doku, konsept)' },
  {
    id: 'builtin:ace_step_music',
    name: 'Hazır: ACE-Step müzik',
    file: 'workflows/ace_step_music_api.json',
    kind: 'audio',
    models: ['ace_step_v1_3.5b.safetensors'],
    note: 'Metinden müzik, yerel ve ücretsiz (ComfyUI ≥ 0.3.30, checkpoints klasöründe ACE-Step)'
  }
]
