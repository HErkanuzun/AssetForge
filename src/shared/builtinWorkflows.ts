// SPDX-License-Identifier: AGPL-3.0-only
// AssetForge ile gelen hazır ComfyUI workflow'ları (resources/comfyui altında). Düğümde "builtin:<ad>" ile seçilir.
// Çoğu resmî ComfyUI şablonlarından (comfyui-workflow-templates, MIT) scripts/build-comfy-pack.ts ile üretilir;
// yalnız çekirdek ComfyUI düğümleri kullanır (custom node gerekmez).

export interface BuiltinModel {
  name: string
  /** ComfyUI models/ altındaki klasör */
  dir: string
  url: string
}

export interface BuiltinWorkflow {
  id: string
  name: string
  /** resources/comfyui altındaki yol */
  file: string
  kind: 'image' | 'model' | 'audio' | 'anim'
  /** Sunucuda bulunması gereken model dosyaları */
  models: BuiltinModel[]
  /** Yaklaşık toplam indirme (GB) */
  sizeGb: number
  /** Önerilen en az GPU belleği (GB) */
  vramGb: number
  note: string
}

const HF = 'https://huggingface.co'

export const BUILTIN_WORKFLOWS: BuiltinWorkflow[] = [
  {
    id: 'builtin:sdxl',
    name: 'Hazır: SDXL görsel',
    file: 'default_workflow_api.json',
    kind: 'image',
    models: [{ name: 'sd_xl_base_1.0.safetensors', dir: 'checkpoints', url: `${HF}/stabilityai/stable-diffusion-xl-base-1.0/resolve/main/sd_xl_base_1.0.safetensors` }],
    sizeGb: 6.9,
    vramGb: 8,
    note: 'Metinden görsel: doku, konsept, referans'
  },
  {
    id: 'builtin:flux_schnell',
    name: 'Hazır: Flux.1 Schnell görsel (4 adım, hızlı)',
    file: 'workflows/flux_schnell_api.json',
    kind: 'image',
    models: [{ name: 'flux1-schnell-fp8.safetensors', dir: 'checkpoints', url: `${HF}/Comfy-Org/flux1-schnell/resolve/main/flux1-schnell-fp8.safetensors` }],
    sizeGb: 17.2,
    vramGb: 12,
    note: 'Metinden görsel, SDXL’den daha iyi istem takibi; Apache-2.0 (ticari kullanım serbest)'
  },
  {
    id: 'builtin:hunyuan3d_21',
    name: 'Hazır: Hunyuan3D 2.1 görselden 3D (dokusuz)',
    file: 'workflows/hunyuan3d_21_api.json',
    kind: 'model',
    models: [{ name: 'hunyuan_3d_v2.1.safetensors', dir: 'checkpoints', url: `${HF}/Comfy-Org/hunyuan3D_2.1_repackaged/resolve/main/hunyuan_3d_v2.1.safetensors` }],
    sizeGb: 4.9,
    vramGb: 10,
    note: 'Tek görselden beyaz mesh (blockout, prop gövdesi); doku için Meshy Retexture ya da TRELLIS.2. Tencent Hunyuan lisansı: AB, Birleşik Krallık ve Güney Kore’de kullanım kapsam dışı'
  },
  {
    id: 'builtin:trellis2',
    name: 'Hazır: TRELLIS.2 / Pixal3D görselden dokulu 3D',
    file: 'workflows/trellis2_api.json',
    kind: 'model',
    models: [
      { name: 'trellis_2_int8_convrot.safetensors', dir: 'diffusion_models', url: `${HF}/Comfy-Org/TRELLIS.2/resolve/main/diffusion_models/trellis_2_int8_convrot.safetensors` },
      { name: 'pixal3d_int8_convrot.safetensors', dir: 'diffusion_models', url: `${HF}/Comfy-Org/Pixal3D/resolve/main/diffusion_models/pixal3d_int8_convrot.safetensors` },
      { name: 'trellis_2_shape_vae_bf16.safetensors', dir: 'vae', url: `${HF}/Comfy-Org/Pixal3D/resolve/main/vae/trellis_2_shape_vae_bf16.safetensors` },
      { name: 'trellis_2_texture_vae_bf16.safetensors', dir: 'vae', url: `${HF}/Comfy-Org/Pixal3D/resolve/main/vae/trellis_2_texture_vae_bf16.safetensors` },
      { name: 'dino_v3_L_naf_fp32.safetensors', dir: 'clip_vision', url: `${HF}/Comfy-Org/Pixal3D/resolve/main/clip_vision/dino_v3_L_naf_fp32.safetensors` },
      { name: 'moge_2_vitl_normal_fp16.safetensors', dir: 'geometry_estimation', url: `${HF}/Comfy-Org/MoGe/resolve/main/geometry_estimation/moge_2_vitl_normal_fp16.safetensors` },
      { name: 'birefnet.safetensors', dir: 'background_removal', url: `${HF}/Comfy-Org/BiRefNet/resolve/main/background_removal/birefnet.safetensors` }
    ],
    sizeGb: 15.4,
    vramGb: 16,
    note: 'Tek görselden PBR dokulu, UV açılmış mesh; arka plan temizleme, remesh ve 150 bin yüze indirme dahil. ComfyUI ≥ 0.40'
  },
  {
    id: 'builtin:ace_step_music',
    name: 'Hazır: ACE-Step müzik',
    file: 'workflows/ace_step_music_api.json',
    kind: 'audio',
    models: [{ name: 'ace_step_v1_3.5b.safetensors', dir: 'checkpoints', url: `${HF}/Comfy-Org/ACE-Step_ComfyUI_repackaged/resolve/main/all_in_one/ace_step_v1_3.5b.safetensors` }],
    sizeGb: 7.7,
    vramGb: 8,
    note: 'Metinden müzik, yerel ve ücretsiz; Apache-2.0'
  },
  {
    id: 'builtin:stable_audio_sfx',
    name: 'Hazır: Stable Audio Open ses efekti',
    file: 'workflows/stable_audio_sfx_api.json',
    kind: 'audio',
    models: [
      { name: 'stable-audio-open-1.0.safetensors', dir: 'checkpoints', url: `${HF}/Comfy-Org/stable-audio-open-1.0_repackaged/resolve/main/stable-audio-open-1.0.safetensors` },
      { name: 't5-base.safetensors', dir: 'text_encoders', url: `${HF}/ComfyUI-Wiki/t5-base/resolve/main/t5-base.safetensors` }
    ],
    sizeGb: 5.7,
    vramGb: 6,
    note: 'Metinden ses efekti ve ambiyans (en çok 47 sn). Stability AI Community lisansı: yıllık geliri 1 milyon $ altı için ticari kullanım serbest'
  }
]

export const builtinById = (id: string): BuiltinWorkflow | undefined => BUILTIN_WORKFLOWS.find((w) => w.id === id)
