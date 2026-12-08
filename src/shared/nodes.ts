// SPDX-License-Identifier: AGPL-3.0-only
// Node editöründeki tüm node tiplerinin tanımı. Hem arayüz hem çalıştırma motoru bunu kullanır.
import { L } from './i18n'

export type PortType = 'asset' | 'prompt' | 'image' | 'model' | 'audio' | 'anim' | 'media' | 'report'

export interface PortDef {
  id: string
  label: string
  type: PortType
  optional?: boolean
}

export interface ParamOption {
  value: string
  label: string
}

export interface ParamDef {
  id: string
  label: string
  type: 'text' | 'textarea' | 'number' | 'select' | 'bool'
  default: string | number | boolean
  options?: ParamOption[]
  /** Seçenekler ayarlardan gelir: llm = LLM sağlayıcıları, mcp = MCP sunucuları, comfyWorkflow = workflow kitaplığı, comfyServer = ComfyUI sunucuları, openaiProvider = OpenAI uyumlu sağlayıcılar, backend = özel arka uçlar */
  source?: 'llm' | 'mcp' | 'comfyWorkflow' | 'comfyServer' | 'openaiProvider' | 'backend'
  help?: string
}

export type NodeCategory = 'input' | 'prompt' | 'agent' | 'comfy' | 'custom' | 'image' | '3d' | 'audio' | 'anim' | 'process' | 'qa' | 'output'

export interface NodeDef {
  type: string
  label: string
  category: NodeCategory
  description: string
  inputs: PortDef[]
  outputs: PortDef[]
  params: ParamDef[]
}

export const CATEGORY_META: Record<NodeCategory, { label: string; color: string }> = {
  input: { label: L('Girdi', 'Input'), color: '#64748b' },
  prompt: { label: 'Prompt', color: '#a855f7' },
  agent: { label: L('Ajan', 'Agent'), color: '#6366f1' },
  comfy: { label: 'ComfyUI', color: '#84cc16' },
  custom: { label: L('Özel API', 'Custom API'), color: '#06b6d4' },
  image: { label: L('Görsel', 'Image'), color: '#0ea5e9' },
  '3d': { label: '3D', color: '#f97316' },
  audio: { label: L('Ses', 'Audio'), color: '#22c55e' },
  anim: { label: L('Animasyon', 'Animation'), color: '#ec4899' },
  process: { label: L('İşleme', 'Processing'), color: '#eab308' },
  qa: { label: L('Kalite', 'Quality'), color: '#ef4444' },
  output: { label: L('Çıktı', 'Output'), color: '#14b8a6' }
}

export const PORT_COLORS: Record<PortType, string> = {
  asset: '#94a3b8',
  prompt: '#c084fc',
  image: '#38bdf8',
  model: '#fb923c',
  audio: '#4ade80',
  anim: '#f472b6',
  media: '#f8fafc',
  report: '#f87171'
}

const MEDIA: PortType[] = ['image', 'model', 'audio', 'anim']

/** Çıkış portu giriş portuna bağlanabilir mi? "media" her medya tipini kabul eder. */
export function portsCompatible(out: PortType, inp: PortType): boolean {
  if (out === inp) return true
  if (inp === 'media' && MEDIA.includes(out)) return true
  if (out === 'media' && MEDIA.includes(inp)) return true
  return false
}

// ---------------------------------------------------------------------------
// Prompt hedefleri: her AI servisinin sınırları ve iyi prompt kuralları.
// Prompt motoru (Claude) bu kurallara göre yazar; uzunluk limiti kodda da doğrulanır.

export interface PromptTarget {
  id: string
  label: string
  maxChars: number
  /** texture_prompt sınırı; boşsa maxChars. Meshy Görsel→3D ve Metin→3D refine en çok 800 karakter kabul eder */
  textureMaxChars?: number
  usesNegative: boolean
  usesTexturePrompt: boolean
  usesDuration: boolean
  rules: string[]
}

/** Meshy'nin texture_prompt / text_style_prompt alanlarına kabul ettiği en uzun metin */
export const MESHY_TEXTURE_MAX = 800

/** Hedefin texture_prompt sınırı */
export const textureLimit = (t: Pick<PromptTarget, 'maxChars' | 'textureMaxChars'>): number => t.textureMaxChars ?? t.maxChars

export const PROMPT_TARGETS: Record<string, PromptTarget> = {
  meshy_text3d: {
    id: 'meshy_text3d',
    label: L('Meshy Metin→3D', 'Meshy Text→3D'),
    maxChars: 800,
    usesNegative: false,
    usesTexturePrompt: true,
    usesDuration: false,
    rules: [
      'Write in English. Describe ONE isolated object only; never a scene, background, ground plane, lighting or camera.',
      'Lead with the object type and silhouette, then construction details, proportions and real-world size, then materials and wear.',
      'For modular kit pieces state that it is a single modular piece with clean flat edges for snapping.',
      'Avoid brand names, text/logos, and vague style words without concrete visual meaning.',
      'texture_prompt: describe surface colors (translate palette hex codes into precise color names), material response (rough/metallic/wet), dirt, rust, decals-free wear. Max 800 chars.'
    ]
  },
  meshy_retexture: {
    id: 'meshy_retexture',
    label: L('Meshy Yeniden Doku', 'Meshy Retexture'),
    maxChars: 800,
    usesNegative: false,
    usesTexturePrompt: true,
    usesDuration: false,
    rules: [
      'Write in English. The geometry already exists: describe ONLY surface appearance.',
      'Name concrete materials per part (e.g. "riveted scrap steel panels, olive canvas tarp straps"), colors as precise names, roughness, metalness, wear, grime and moisture.',
      'Put the full description in both prompt and texture_prompt.'
    ]
  },
  meshy_image_ref: {
    id: 'meshy_image_ref',
    label: L('Konsept Görsel (Görsel→3D için)', 'Concept Image (for Image→3D)'),
    maxChars: 1500,
    textureMaxChars: MESHY_TEXTURE_MAX,
    usesNegative: false,
    usesTexturePrompt: true,
    usesDuration: false,
    rules: [
      'Write in English. This image will be converted to a 3D model, so it must be a clean reference image.',
      'Single subject, centered, entire object visible and not cropped, three-quarter front view, slight elevation.',
      'Plain seamless studio background in a neutral tone that clearly contrasts with the object (dark charcoal for light or white objects, light grey for dark objects), soft even studio lighting, no cast shadows on the background, no motion blur, no depth of field.',
      'Every surface of the object is solid and opaque: closed panels, walls and plates are drawn as filled surfaces, never as see-through holes; glass is tinted and clearly visible.',
      'No text, watermark, UI, people or additional props unless they are part of the asset.',
      'Describe materials and colors precisely from the palette so the texture is baked correctly.'
    ]
  },
  meshy_image_character: {
    id: 'meshy_image_character',
    label: L('Karakter Konsepti (A-pose)', 'Character Concept (A-pose)'),
    maxChars: 1500,
    textureMaxChars: MESHY_TEXTURE_MAX,
    usesNegative: false,
    usesTexturePrompt: true,
    usesDuration: false,
    rules: [
      'Write in English. Full-body character turnaround reference for 3D conversion and auto-rigging.',
      'Standing in a neutral A-pose, arms slightly away from the body, legs slightly apart, facing the viewer, whole body visible head to toe.',
      'Plain light-grey background, flat even lighting, no props in hands, no cape or loose cloth hiding the limbs.',
      'Describe silhouette, outfit layers, armor plates, materials and colors precisely.',
      'Set pose to "a-pose".'
    ]
  },
  comfy_texture: {
    id: 'comfy_texture',
    label: L('ComfyUI Tileable Doku', 'ComfyUI Tileable Texture'),
    maxChars: 900,
    usesNegative: true,
    usesTexturePrompt: false,
    usesDuration: false,
    rules: [
      'Write in English for Stable Diffusion style models: comma-separated descriptive phrases, most important first.',
      'Seamless tileable texture, top-down orthographic view, flat even diffuse lighting, no shadows, no perspective, no objects, physically plausible albedo.',
      'negative_prompt: list artifacts to avoid (perspective, vignette, text, watermark, seams, harsh shadows, blurry, low detail).'
    ]
  },
  comfy_concept: {
    id: 'comfy_concept',
    label: L('ComfyUI Konsept Görsel', 'ComfyUI Concept Image'),
    maxChars: 900,
    usesNegative: true,
    usesTexturePrompt: false,
    usesDuration: false,
    rules: [
      'Write in English for Stable Diffusion style models: comma-separated descriptive phrases, most important first.',
      'Match the art direction, palette and mood of the project bible.',
      'negative_prompt: text, watermark, blurry, deformed, extra limbs, low quality, off-palette colors.'
    ]
  },
  openai_image: {
    id: 'openai_image',
    label: L('OpenAI Uyumlu Görsel', 'OpenAI-Compatible Image'),
    maxChars: 1500,
    usesNegative: false,
    usesTexturePrompt: false,
    usesDuration: false,
    rules: [
      'Write in English as natural descriptive sentences (these models follow full sentences better than tag lists).',
      'State the subject first, then composition and camera, materials, colors (translate palette hex codes into color names), lighting and style from the project bible.',
      'For reference images for 3D: one isolated object or character, neutral background, even lighting, whole subject in frame, no text or watermark.'
    ]
  },
  voice_line: {
    id: 'voice_line',
    label: L('Ses Satırı (konuşma)', 'Voice Line (speech)'),
    maxChars: 600,
    usesNegative: false,
    usesTexturePrompt: false,
    usesDuration: false,
    rules: [
      'prompt: ONLY the exact words the character speaks, ready to be read aloud. No stage directions, no quotes, no speaker name.',
      'Use the language the asset asks for (Language/Dil column or the asset description); default to English.',
      'Match the character and situation from the project bible; keep it short and natural for games (one to three sentences).',
      'Use punctuation for delivery (commas for pauses, ! for shouting, ... for hesitation).'
    ]
  },
  elevenlabs_sfx: {
    id: 'elevenlabs_sfx',
    label: L('ElevenLabs Ses Efekti', 'ElevenLabs Sound Effect'),
    maxChars: 450,
    usesNegative: false,
    usesTexturePrompt: false,
    usesDuration: true,
    rules: [
      'Write in English. One sound event or one continuous ambience per prompt; no music, no voice unless asked.',
      'Describe the sound source, action, materials involved, acoustic space (open forest, small metal room), distance/perspective and intensity.',
      'duration_seconds: 0.5 to 30. Use the asset length column if present (pick a sensible value inside the range). For loops use 6-10 seconds.',
      'loop: true for ambiences, engines, rain, hums; false for one-shots.'
    ]
  },
  elevenlabs_engine: {
    id: 'elevenlabs_engine',
    label: L('Motor Karakteri (dinamik ses)', 'Engine Character (dynamic sound)'),
    maxChars: 260,
    usesNegative: false,
    usesTexturePrompt: false,
    usesDuration: false,
    rules: [
      'Write in English. Describe ONLY the timbre of this vehicle engine: engine type and cylinder count, intake/exhaust character, mechanical details (valve clatter, turbo whistle, rattling body panels), microphone perspective (exterior rear, close).',
      'Do NOT mention RPM, revving, acceleration, gear shifts, starting or stopping: the pipeline appends a steady RPM per layer and renders several seamless loops that Unreal crossfades by RPM.',
      'Keep it short and concrete (max 260 characters). loop: true.'
    ]
  },
  vfx_sprite: {
    id: 'vfx_sprite',
    label: L('VFX Sprite (Niagara için)', 'VFX Sprite (for Niagara)'),
    maxChars: 1200,
    usesNegative: false,
    usesTexturePrompt: false,
    usesDuration: false,
    rules: [
      'Write in English. A single particle sprite texture for a game VFX (smoke puff, dust cloud, spark, debris chunk, splash, flame).',
      'Isolated element centered on a pure black background, soft edges fading to black so it can be used additively or as alpha, no hard crop, nothing touching the borders.',
      'Orthographic, no scene, no ground, no text. Match the material colors described (e.g. dust tinted like the referenced sand/soil).',
      'Describe a single frame only: AssetForge animates it into a flipbook (growth, fade, flicker) and builds the Niagara system. Only if a sprite-sheet grid is requested, describe a 4x4 grid of evolving frames of the same element.'
    ]
  },
  ui_element: {
    id: 'ui_element',
    label: L('Arayüz Öğesi (UI)', 'UI Element'),
    maxChars: 900,
    usesNegative: false,
    usesTexturePrompt: false,
    usesDuration: false,
    rules: [
      'Write in English. One game UI element (button, panel, frame, health bar, slot, tooltip box, dialog window) matching the project art direction.',
      'Flat front view, centered, on a plain solid light-gray background, nothing else in the image. No text, no letters, no numbers, no icons inside unless asked.',
      'For buttons, panels and frames: a clear decorative border of even thickness on all sides and a plain, uniform center area so it can be 9-sliced and stretched.',
      'State the material and style concretely (e.g. hammered bronze rim with rivets, dark leather center; or clean sci-fi glass with cyan edge glow).'
    ]
  },
  icon_2d: {
    id: 'icon_2d',
    label: L('Eşya İkonu (2D)', 'Item Icon (2D)'),
    maxChars: 800,
    usesNegative: false,
    usesTexturePrompt: false,
    usesDuration: false,
    rules: [
      'Write in English. A single inventory / ability icon of the item, painted in the project art direction, readable at 64 px.',
      'The object fills most of the square, three-quarter view, strong silhouette, soft rim light, centered on a plain solid background. No frame, no text, no shadow on the ground.',
      'Use the same lighting direction and rendering style for every icon so the set looks consistent.'
    ]
  },
  sprite_2d: {
    id: 'sprite_2d',
    label: '2D Sprite',
    maxChars: 900,
    usesNegative: false,
    usesTexturePrompt: false,
    usesDuration: false,
    rules: [
      'Write in English. A single 2D game sprite (character, enemy, prop or pickup) for a side-view or top-down game, as stated in the project bible.',
      'Full body, centered, plain solid background, no scene, no ground shadow, no text. Clean readable silhouette.',
      'If the art direction is pixel art, say so explicitly with the target resolution (e.g. 64x64 pixel art, limited palette, no anti-aliasing).'
    ]
  },
  tileset_2d: {
    id: 'tileset_2d',
    label: '2D Tileset',
    maxChars: 900,
    usesNegative: false,
    usesTexturePrompt: false,
    usesDuration: false,
    rules: [
      'Write in English. A 2D game tileset sheet: a regular square grid of tiles for one biome or material (ground, walls, edges, corners, decorations).',
      'Orthographic, every tile the same size and aligned to the grid, tiles that connect seamlessly with their neighbours, no perspective, no text, no grid lines drawn.',
      'If the art direction is pixel art, say so with the tile size (e.g. 32x32 pixel tiles).'
    ]
  },
  music_track: {
    id: 'music_track',
    label: L('Oyun Müziği', 'Game Music'),
    maxChars: 450,
    usesNegative: false,
    usesTexturePrompt: false,
    usesDuration: true,
    rules: [
      'Write in English. One game music cue. Start with comma-separated tags (genre, mood, lead instruments, tempo as "NN bpm", key) so tag-based models (ACE-Step) understand it, then one short sentence on arrangement and energy for sentence-based models (ElevenLabs Music).',
      'Match the audio direction, setting and mood of the project bible. Name concrete instruments and production style (e.g. "taiko drums, low brass, string ostinato, cinematic hybrid").',
      'Instrumental unless the asset asks for vocals. Background/level music must loop: write "seamless loop, steady energy, no intro, no fade-out ending".',
      'duration_seconds: 30-180 (60 for a level loop, 20-40 for a stinger or menu theme). loop: true for background and level music, false for stingers and jingles.'
    ]
  },
  kimodo_motion: {
    id: 'kimodo_motion',
    label: L('Kimodo Hareket Promptu', 'Kimodo Motion Prompt'),
    maxChars: 300,
    usesNegative: false,
    usesTexturePrompt: false,
    usesDuration: true,
    rules: [
      'Write in English, present tense, starting with "A person". One clear full-body action, with speed, style and emotion (e.g. "A person sprints forward, then slows down and stops, out of breath.").',
      'No props, weapons, vehicles or other characters unless the action is clearly mimed. No camera or environment words.',
      'duration_seconds: realistic length of the action, 2-10 seconds. loop: true for cyclic locomotion (walk, run, idle).'
    ]
  }
}

const opts = (...pairs: [string, string][]): ParamOption[] => pairs.map(([value, label]) => ({ value, label }))

const MESHY_3D_MODELS = opts(
  ['latest', L('Meshy en güncel', 'Meshy latest')],
  ['meshy-7.1', 'Meshy 7.1'],
  ['meshy-6', 'Meshy 6'],
  ['meshy-6-lite', 'Meshy 6 Lite (ucuz)'],
  ['meshy-t2.5', 'Smart Topology T2.5'],
  ['meshy-t2', 'Smart Topology T2']
)
const POSE = opts(['', L('Yok', 'None')], ['a-pose', 'A-pose'], ['t-pose', 'T-pose'], ['auto', L('Prompttan al', 'From the prompt')])
const TEX_RES = opts(['2k', '2K'], ['4k', '4K'], ['8k', '8K'])
const BUDGET_HELP = L('0 = asset listesindeki / Proje Kitabındaki bütçe', '0 = budget from the asset list / Project Bible')

export const NODE_DEFS: NodeDef[] = [
  {
    type: 'asset.input',
    label: 'Asset',
    category: 'input',
    description: L('Çalıştırırken seçilen asset satırı (asset listesinden). Her hat bununla başlar.', 'The asset row picked when running (from the asset list). Every pipeline starts with it.'),
    inputs: [],
    outputs: [{ id: 'asset', label: 'Asset', type: 'asset' }],
    params: []
  },
  {
    type: 'model.file',
    label: L('Yerel Model', 'Local Model'),
    category: 'input',
    description: L(
      'Diskteki bir modeli (GLB/FBX/OBJ) hatta sokar — ör. daha önce üretilmiş Meshy çıktıları. {id} yazılırsa asset ID ile değiştirilir.',
      'Feeds a model on disk (GLB/FBX/OBJ) into the pipeline — e.g. Meshy outputs generated earlier. {id} is replaced with the asset ID.'
    ),
    inputs: [],
    outputs: [{ id: 'model', label: 'Model', type: 'model' }],
    params: [
      { id: 'file', label: L('Dosya yolu', 'File path'), type: 'text', default: '', help: L('ör. C:\\Projelerim\\Export\\{id}.glb', 'e.g. C:\\Projects\\Export\\{id}.glb') },
      { id: 'rigged', label: L('Riglenmiş', 'Rigged'), type: 'bool', default: false }
    ]
  },
  {
    type: 'image.file',
    label: L('Yerel Görsel', 'Local Image'),
    category: 'input',
    description: L(
      'Diskteki konsept/referans görseli hatta sokar (görsel→3D için). {id} asset ID ile değiştirilir.',
      'Feeds a concept/reference image on disk into the pipeline (for image→3D). {id} is replaced with the asset ID.'
    ),
    inputs: [],
    outputs: [{ id: 'image', label: L('Görsel', 'Image'), type: 'image' }],
    params: [{ id: 'file', label: L('Dosya yolu', 'File path'), type: 'text', default: '' }]
  },
  {
    type: 'prompt.generate',
    label: L('Prompt Motoru', 'Prompt Engine'),
    category: 'prompt',
    description: L(
      'Claude, Proje Kitabı + asset bilgisi + hedef servisin kurallarıyla prompt yazar. Kalite kontrol başarısız olursa geri bildirimle yeniden yazar.',
      'Claude writes the prompt from the Project Bible + asset info + the target service’s rules. If the quality check fails, it rewrites with the feedback.'
    ),
    inputs: [{ id: 'asset', label: 'Asset', type: 'asset' }],
    outputs: [{ id: 'prompt', label: 'Prompt', type: 'prompt' }],
    params: [
      {
        id: 'target',
        label: L('Hedef servis', 'Target service'),
        type: 'select',
        default: 'meshy_text3d',
        options: Object.values(PROMPT_TARGETS).map((t) => ({ value: t.id, label: t.label }))
      },
      {
        id: 'extra',
        label: L('Ek talimat', 'Extra instruction'),
        type: 'textarea',
        default: '',
        help: L('Bu hatta her prompta eklenecek özel yönlendirme', 'Custom guidance added to every prompt in this pipeline')
      }
    ]
  },
  {
    type: 'image.meshy',
    label: L('Meshy Görsel', 'Meshy Image'),
    category: 'image',
    description: L('Meshy text-to-image ile konsept/referans görsel üretir.', 'Generates a concept/reference image with Meshy text-to-image.'),
    inputs: [{ id: 'prompt', label: 'Prompt', type: 'prompt' }],
    outputs: [{ id: 'image', label: L('Görsel', 'Image'), type: 'image' }],
    params: [
      {
        id: 'ai_model',
        label: 'Model',
        type: 'select',
        default: 'nano-banana-2',
        options: opts(
          ['nano-banana-2', 'Nano Banana 2'],
          ['nano-banana-2-lite', 'Nano Banana 2 Lite'],
          ['nano-banana', 'Nano Banana'],
          ['nano-banana-pro', 'Nano Banana Pro (Pro plan)'],
          ['gpt-image-2', 'GPT Image 2']
        )
      },
      {
        id: 'aspect_ratio',
        label: L('En-boy', 'Aspect'),
        type: 'select',
        default: 'auto',
        options: opts(['auto', L('Otomatik (asset boyutundan)', 'Automatic (from the asset size)')], ['1:1', '1:1'], ['4:3', '4:3'], ['3:4', '3:4'], ['16:9', '16:9'], ['9:16', '9:16']),
        help: L(
          'Otomatik: 4 m × 3 m bir duvar 4:3, uzun bir dolap 3:4 çizilir; kare görselde nesne de kareleşiyordu.',
          'Automatic: a 4 m × 3 m wall is drawn 4:3, a tall cabinet 3:4; in a square image the object came out square too.'
        )
      },
      {
        id: 'multi_view',
        label: L('Çoklu açı', 'Multi-view'),
        type: 'bool',
        default: false,
        help: L('Birden çok açıdan görsel üretir (3D için daha iyi)', 'Generates images from several angles (better for 3D)')
      },
      { id: 'pose_mode', label: L('Poz', 'Pose'), type: 'select', default: 'auto', options: POSE },
      { id: 'remove_background', label: L('Arka planı kaldır', 'Remove background'), type: 'bool', default: true }
    ]
  },
  {
    type: 'image.comfyui',
    label: L('ComfyUI Görsel', 'ComfyUI Image'),
    category: 'image',
    description: L(
      'Bilgisayarındaki ComfyUI ile (API formatı workflow) görsel/doku üretir. Ücretsiz, yerel. Görselden başka çıktılar için “ComfyUI İş Akışı” düğümünü kullanın.',
      'Generates images/textures with ComfyUI on your computer (API-format workflow). Free, local. For outputs other than images, use the “ComfyUI Workflow” node.'
    ),
    inputs: [{ id: 'prompt', label: 'Prompt', type: 'prompt' }],
    outputs: [{ id: 'image', label: L('Görsel', 'Image'), type: 'image' }],
    params: [
      {
        id: 'workflow',
        label: 'Workflow',
        type: 'select',
        default: '',
        source: 'comfyWorkflow',
        help: L('Ayarlar → Yerel araçlar → ComfyUI → Workflow kitaplığı', 'Settings → Local tools → ComfyUI → Workflow library')
      },
      {
        id: 'server',
        label: L('ComfyUI sunucusu', 'ComfyUI server'),
        type: 'select',
        default: '',
        source: 'comfyServer',
        help: L('Otomatik = açık, gerekli düğüm ve modelleri olan, kuyruğu en kısa sunucu', 'Automatic = the server that is online, has the needed nodes and models, and has the shortest queue')
      },
      { id: 'seed', label: 'Seed', type: 'number', default: -1, help: L('-1 = rastgele', '-1 = random') }
    ]
  },
  {
    type: 'comfy.workflow',
    label: L('ComfyUI İş Akışı', 'ComfyUI Workflow'),
    category: 'comfy',
    description: L(
      'Herhangi bir ComfyUI workflow’unu çalıştırır ve çıktısını (görsel, 3D model, ses, animasyon) hatta verir. Yerel modeller ücretsizdir; Meshy, Tripo, Rodin, Hunyuan3D, ElevenLabs gibi partner düğümleri Comfy hesabı kredisiyle çalışır. Girişlerin gideceği düğümlerin başlığını AF:prompt, AF:image, AF:model, AF:audio, AF:seed yapın.',
      'Runs any ComfyUI workflow and passes its output (image, 3D model, audio, animation) into the pipeline. Local models are free; partner nodes such as Meshy, Tripo, Rodin, Hunyuan3D and ElevenLabs run on Comfy account credits. Title the nodes that should receive inputs AF:prompt, AF:image, AF:model, AF:audio, AF:seed.'
    ),
    inputs: [
      { id: 'prompt', label: 'Prompt', type: 'prompt', optional: true },
      { id: 'image', label: L('Görsel', 'Image'), type: 'image', optional: true },
      { id: 'model', label: 'Model', type: 'model', optional: true },
      { id: 'audio', label: L('Ses', 'Audio'), type: 'audio', optional: true }
    ],
    outputs: [
      { id: 'image', label: L('Görsel', 'Image'), type: 'image' },
      { id: 'model', label: 'Model', type: 'model' },
      { id: 'audio', label: L('Ses', 'Audio'), type: 'audio' },
      { id: 'anim', label: L('Animasyon', 'Animation'), type: 'anim' }
    ],
    params: [
      {
        id: 'workflow',
        label: 'Workflow',
        type: 'select',
        default: '',
        source: 'comfyWorkflow',
        help: L(
          'Ayarlar → Yerel araçlar → ComfyUI → Workflow kitaplığına ekleyin (ComfyUI → Workflow → Export (API))',
          'Add it under Settings → Local tools → ComfyUI → Workflow library (ComfyUI → Workflow → Export (API))'
        )
      },
      {
        id: 'server',
        label: L('ComfyUI sunucusu', 'ComfyUI server'),
        type: 'select',
        default: '',
        source: 'comfyServer',
        help: L(
          'Otomatik = açık, gerekli düğüm ve modelleri olan, kuyruğu en kısa sunucu. Örn. 3D’yi bir bilgisayarda, sesi diğerinde üretin.',
          'Automatic = the server that is online, has the needed nodes and models, and has the shortest queue. E.g. generate 3D on one computer and audio on another.'
        )
      },
      { id: 'text', label: L('Metin (prompt bağlı değilse)', 'Text (if no prompt is connected)'), type: 'textarea', default: '' },
      { id: 'seed', label: 'Seed', type: 'number', default: -1, help: L('-1 = her çalıştırmada yeni', '-1 = new on every run') },
      {
        id: 'seconds',
        label: L('Süre (sn, ses/animasyon)', 'Duration (s, audio/animation)'),
        type: 'number',
        default: 0,
        help: L('0 = prompttaki süre ya da workflow’daki değer', '0 = duration from the prompt or the workflow’s value')
      },
      { id: 'timeout', label: L('Zaman aşımı (dk)', 'Timeout (min)'), type: 'number', default: 30 }
    ]
  },
  {
    type: 'image.openai',
    label: L('OpenAI Uyumlu Görsel', 'OpenAI-Compatible Image'),
    category: 'image',
    description: L(
      'OpenAI uyumlu bir görsel ucuyla (/images/generations; görsel bağlıysa /images/edits) görsel üretir: OpenAI gpt-image, LocalAI, LiteLLM, Together, Fireworks … Sağlayıcıyı Ayarlar → Yapay zeka modelleri’nden ekleyin.',
      'Generates images with an OpenAI-compatible image endpoint (/images/generations; /images/edits when an image is connected): OpenAI gpt-image, LocalAI, LiteLLM, Together, Fireworks … Add the provider under Settings → AI models.'
    ),
    inputs: [
      { id: 'prompt', label: 'Prompt', type: 'prompt' },
      { id: 'image', label: L('Kaynak görsel (düzenleme)', 'Source image (edit)'), type: 'image', optional: true }
    ],
    outputs: [{ id: 'image', label: L('Görsel', 'Image'), type: 'image' }],
    params: [
      { id: 'provider', label: L('Sağlayıcı', 'Provider'), type: 'select', default: '', source: 'openaiProvider' },
      {
        id: 'model',
        label: 'Model',
        type: 'text',
        default: 'gpt-image-1',
        help: L(
          'Sunucudaki görsel modelinin adı (ör. gpt-image-1, dall-e-3, flux-schnell, stablediffusion)',
          'Name of the image model on the server (e.g. gpt-image-1, dall-e-3, flux-schnell, stablediffusion)'
        )
      },
      {
        id: 'size',
        label: L('Boyut', 'Size'),
        type: 'select',
        default: '',
        options: opts(
          ['', L('Sunucunun varsayılanı', 'Server default')],
          ['1024x1024', '1024×1024'],
          ['1536x1024', L('1536×1024 (yatay)', '1536×1024 (landscape)')],
          ['1024x1536', L('1024×1536 (dikey)', '1024×1536 (portrait)')],
          ['512x512', '512×512']
        )
      },
      {
        id: 'quality',
        label: L('Kalite', 'Quality'),
        type: 'select',
        default: '',
        options: opts(
          ['', L('Sunucunun varsayılanı', 'Server default')],
          ['low', L('Düşük', 'Low')],
          ['medium', L('Orta', 'Medium')],
          ['high', L('Yüksek', 'High')],
          ['standard', 'standard (dall-e-3)'],
          ['hd', 'hd (dall-e-3)']
        )
      },
      { id: 'n', label: L('Adet', 'Count'), type: 'number', default: 1 }
    ]
  },
  {
    type: 'audio.speech',
    label: L('Ses Satırı (TTS)', 'Voice Line (TTS)'),
    category: 'audio',
    description: L(
      'Metni OpenAI uyumlu bir konuşma ucuyla (/audio/speech) seslendirir: OpenAI TTS, Kokoro-FastAPI, openedai-speech, LocalAI, Chatterbox … Prompt Motoru “Ses Satırı” hedefiyle karakterin repliğini yazabilir.',
      'Voices text with an OpenAI-compatible speech endpoint (/audio/speech): OpenAI TTS, Kokoro-FastAPI, openedai-speech, LocalAI, Chatterbox … The Prompt Engine can write the character’s line with the “Voice Line” target.'
    ),
    inputs: [{ id: 'prompt', label: L('Replik', 'Line'), type: 'prompt', optional: true }],
    outputs: [{ id: 'audio', label: L('Ses', 'Audio'), type: 'audio' }],
    params: [
      { id: 'provider', label: L('Sağlayıcı', 'Provider'), type: 'select', default: '', source: 'openaiProvider' },
      { id: 'model', label: 'Model', type: 'text', default: 'gpt-4o-mini-tts', help: L('ör. gpt-4o-mini-tts, tts-1, kokoro', 'e.g. gpt-4o-mini-tts, tts-1, kokoro') },
      { id: 'voice', label: L('Ses', 'Voice'), type: 'text', default: 'alloy', help: L('Sunucudaki ses adı (ör. alloy, nova, af_bella)', 'Voice name on the server (e.g. alloy, nova, af_bella)') },
      { id: 'text', label: L('Metin (replik bağlı değilse)', 'Text (if no line is connected)'), type: 'textarea', default: '' },
      {
        id: 'instructions',
        label: L('Söyleyiş talimatı', 'Delivery instruction'),
        type: 'textarea',
        default: '',
        help: L('Destekleyen modeller için: “yorgun, fısıltıyla” gibi', 'For models that support it: e.g. “tired, whispering”')
      },
      { id: 'format', label: L('Biçim', 'Format'), type: 'select', default: 'wav', options: opts(['wav', 'WAV'], ['mp3', 'MP3'], ['flac', 'FLAC'], ['opus', 'Opus']) },
      { id: 'speed', label: L('Hız', 'Speed'), type: 'number', default: 1, help: '0.25 – 4' },
      {
        id: 'use_cast',
        label: L('Ses kadrosunu kullan', 'Use the voice cast'),
        type: 'bool',
        default: true,
        help: L('Karakterin Proje Kitabı’nda sabit sesi varsa “Ses” alanının yerine o kullanılır', 'If the character has a fixed voice in the Project Bible, it is used instead of the “Voice” field')
      }
    ]
  },
  {
    type: 'http.request',
    label: L('HTTP İsteği', 'HTTP Request'),
    category: 'custom',
    description: L(
      'Standart API’si olmayan herhangi bir projeyi bağlar (kendi 3D/ses/hareket sunucunuz, iş kimliği dönen bulut API’leri). İsteği şablonla kurun: {{PROMPT}}, {{NEGATIVE}}, {{SEED}}, {{SECONDS}}, {{ASSET}}, {{IMAGE_B64}}, {{IMAGE_DATA_URI}}, {{AUDIO_B64}}, {{MODEL_B64}}. Sonucu yanıttaki yoldan (ör. data.0.url) ya da yanıtın kendisinden alır.',
      'Connects any project without a standard API (your own 3D/audio/motion server, cloud APIs that return a job ID). Build the request with a template: {{PROMPT}}, {{NEGATIVE}}, {{SEED}}, {{SECONDS}}, {{ASSET}}, {{IMAGE_B64}}, {{IMAGE_DATA_URI}}, {{AUDIO_B64}}, {{MODEL_B64}}. Takes the result from a path in the response (e.g. data.0.url) or the response itself.'
    ),
    inputs: [
      { id: 'prompt', label: 'Prompt', type: 'prompt', optional: true },
      { id: 'image', label: L('Görsel', 'Image'), type: 'image', optional: true },
      { id: 'model', label: 'Model', type: 'model', optional: true },
      { id: 'audio', label: L('Ses', 'Audio'), type: 'audio', optional: true }
    ],
    outputs: [
      { id: 'image', label: L('Görsel', 'Image'), type: 'image' },
      { id: 'model', label: 'Model', type: 'model' },
      { id: 'audio', label: L('Ses', 'Audio'), type: 'audio' },
      { id: 'anim', label: L('Animasyon', 'Animation'), type: 'anim' }
    ],
    params: [
      {
        id: 'output',
        label: L('Çıktı türü', 'Output type'),
        type: 'select',
        default: 'model',
        options: opts(['image', L('Görsel', 'Image')], ['model', '3D model'], ['audio', L('Ses', 'Audio')], ['anim', L('Animasyon (BVH/FBX)', 'Animation (BVH/FBX)')])
      },
      { id: 'method', label: L('Yöntem', 'Method'), type: 'select', default: 'POST', options: opts(['POST', 'POST'], ['GET', 'GET']) },
      {
        id: 'url',
        label: L('Adres', 'Address'),
        type: 'text',
        default: 'http://127.0.0.1:7860/generate',
        help: L('{{PROMPT}} gibi yer tutucular kullanılabilir', 'Placeholders like {{PROMPT}} can be used')
      },
      {
        id: 'auth',
        label: L('Kimlik (anahtar)', 'Credentials (key)'),
        type: 'select',
        default: '',
        source: 'openaiProvider',
        help: L(
          'Anahtarı bu sağlayıcıdan alıp Authorization: Bearer olarak gönderir; anahtar projeye yazılmaz',
          'Takes the key from this provider and sends it as Authorization: Bearer; the key is not written into the project'
        )
      },
      {
        id: 'headers',
        label: L('Başlıklar', 'Headers'),
        type: 'textarea',
        default: '',
        help: L('Her satıra “Ad: değer”. Anahtar yazmayın; “Kimlik” alanını kullanın', 'One “Name: value” per line. Do not write keys here; use the “Credentials” field')
      },
      {
        id: 'body_type',
        label: L('Gövde', 'Body'),
        type: 'select',
        default: 'json',
        options: opts(['json', L('JSON şablonu', 'JSON template')], ['multipart', L('Çok parçalı (dosya yükleme)', 'Multipart (file upload)')], ['none', L('Yok', 'None')])
      },
      {
        id: 'body',
        label: L('Gövde şablonu', 'Body template'),
        type: 'textarea',
        default: '{\n  "prompt": "{{PROMPT}}",\n  "seed": {{SEED}}\n}',
        help: L(
          'JSON: metin yer tutucularını tırnak içine yazın. Çok parçalı: her satıra alan=değer; dosya için alan=@image / @model / @audio',
          'JSON: put text placeholders in quotes. Multipart: one field=value per line; for files field=@image / @model / @audio'
        )
      },
      {
        id: 'result_path',
        label: L('Sonuç yolu', 'Result path'),
        type: 'text',
        default: '',
        help: L(
          'Boş = yanıtın kendisi dosya. Ör. data.0.url, output.mesh, images.*.url (adres, data: ya da base64)',
          'Empty = the response itself is the file. E.g. data.0.url, output.mesh, images.*.url (URL, data: or base64)'
        )
      },
      {
        id: 'id_path',
        label: L('İş kimliği yolu (async)', 'Job ID path (async)'),
        type: 'text',
        default: '',
        help: L('Uç hemen bir iş kimliği dönüyorsa, ör. id', 'If the endpoint returns a job ID right away, e.g. id')
      },
      {
        id: 'poll_url',
        label: L('Durum sorgu adresi', 'Status poll URL'),
        type: 'text',
        default: '',
        help: L('ör. https://api.ornek.com/v1/jobs/{{ID}}; sonuç yolu bu yanıta uygulanır', 'e.g. https://api.example.com/v1/jobs/{{ID}}; the result path is applied to this response')
      },
      { id: 'status_path', label: L('Durum yolu', 'Status path'), type: 'text', default: 'status' },
      {
        id: 'done_values',
        label: L('Bitti değerleri', 'Done values'),
        type: 'text',
        default: '',
        help: L('Virgülle; boş = succeeded, completed, done …', 'Comma-separated; empty = succeeded, completed, done …')
      },
      { id: 'seed', label: 'Seed', type: 'number', default: -1, help: L('-1 = her çalıştırmada yeni', '-1 = new on every run') },
      { id: 'timeout', label: L('Zaman aşımı (dk)', 'Timeout (min)'), type: 'number', default: 30 }
    ]
  },
  {
    type: 'gradio.app',
    label: L('Gradio Uygulaması', 'Gradio App'),
    category: 'custom',
    description: L(
      'Herhangi bir Gradio uygulamasını çalıştırır: git deposundan kurduğun özel arka uç, Pinokio’nun açtığı bir uygulama, ağdaki başka bir bilgisayar ya da Hugging Face Space. Girişler (prompt, görsel, model, ses, seed, süre) uygulamanın alanlarına kendiliğinden eşlenir; çıktıdaki görsel / 3D model / ses sonraki düğümlere geçer.',
      'Runs any Gradio app: a custom backend you installed from a git repository, an app opened by Pinokio, another computer on the network or a Hugging Face Space. Inputs (prompt, image, model, audio, seed, duration) are matched to the app’s fields automatically; the image / 3D model / audio in the output passes to the next nodes.'
    ),
    inputs: [
      { id: 'prompt', label: 'Prompt', type: 'prompt', optional: true },
      { id: 'image', label: L('Görsel', 'Image'), type: 'image', optional: true },
      { id: 'model', label: 'Model', type: 'model', optional: true },
      { id: 'audio', label: L('Ses', 'Audio'), type: 'audio', optional: true }
    ],
    outputs: [
      { id: 'image', label: L('Görsel', 'Image'), type: 'image' },
      { id: 'model', label: 'Model', type: 'model' },
      { id: 'audio', label: L('Ses', 'Audio'), type: 'audio' }
    ],
    params: [
      {
        id: 'backend',
        label: L('Uygulama', 'App'),
        type: 'select',
        default: '',
        source: 'backend',
        help: L('Özel arka uç seçilirse gerekince kendiliğinden başlatılır. Boş = aşağıdaki adres', 'If a custom backend is selected, it starts by itself when needed. Empty = the address below')
      },
      {
        id: 'url',
        label: L('Adres (arka uç seçilmediyse)', 'Address (if no backend is selected)'),
        type: 'text',
        default: '',
        help: L('ör. http://127.0.0.1:7860 ya da https://kullanici-uygulama.hf.space', 'e.g. http://127.0.0.1:7860 or https://user-app.hf.space')
      },
      {
        id: 'endpoint',
        label: L('Uç nokta', 'Endpoint'),
        type: 'text',
        default: '',
        help: L(
          'Boş = ilki. Ayarlar → Yerel araçlar → Özel arka uçlar → “Uç noktaları göster” ile görün (ör. /predict)',
          'Empty = the first one. See them under Settings → Local tools → Custom backends → “Show endpoints” (e.g. /predict)'
        )
      },
      { id: 'text', label: L('Metin (prompt bağlı değilse)', 'Text (if no prompt is connected)'), type: 'textarea', default: '' },
      {
        id: 'values',
        label: L('Sabit değerler (JSON)', 'Fixed values (JSON)'),
        type: 'textarea',
        default: '',
        help: L('Parametre adı ya da etiketi → değer, ör. {"steps": 30, "guidance_scale": 7}', 'Parameter name or label → value, e.g. {"steps": 30, "guidance_scale": 7}')
      },
      { id: 'seed', label: 'Seed', type: 'number', default: -1, help: L('-1 = rastgele', '-1 = random') },
      {
        id: 'seconds',
        label: L('Süre (sn, ses)', 'Duration (s, audio)'),
        type: 'number',
        default: 0,
        help: L('0 = prompttaki süre ya da uygulamanın varsayılanı', '0 = duration from the prompt or the app’s default')
      },
      { id: 'timeout', label: L('Zaman aşımı (dk)', 'Timeout (min)'), type: 'number', default: 30 }
    ]
  },
  {
    type: 'agent.task',
    label: L('Ajan Görevi', 'Agent Task'),
    category: 'agent',
    description: L(
      'Seçtiğin yapay zekâ (Claude, OpenAI uyumlu bir model, Claude Code ya da Codex) bu adımı kendi başına yapar: bağladığın araçları (Blender MCP, Unreal MCP, terminal…) kullanır, dosyaları bu düğümün klasörüne bırakır. Model / görsel / ses olarak sonraki düğümlere geçer. Kalite kontrol geri bildirimi bu düğüme gelir.',
      'The AI you pick (Claude, an OpenAI-compatible model, Claude Code or Codex) does this step on its own: it uses the tools you connect (Blender MCP, Unreal MCP, terminal…) and leaves files in this node’s folder. They pass to the next nodes as model / image / audio. Quality check feedback comes back to this node.'
    ),
    inputs: [
      { id: 'asset', label: 'Asset', type: 'asset', optional: true },
      { id: 'prompt', label: 'Prompt', type: 'prompt', optional: true },
      { id: 'image', label: L('Görsel', 'Image'), type: 'image', optional: true },
      { id: 'model', label: 'Model', type: 'model', optional: true },
      { id: 'audio', label: L('Ses', 'Audio'), type: 'audio', optional: true }
    ],
    outputs: [
      { id: 'model', label: 'Model', type: 'model' },
      { id: 'image', label: L('Görsel', 'Image'), type: 'image' },
      { id: 'audio', label: L('Ses', 'Audio'), type: 'audio' }
    ],
    params: [
      {
        id: 'engine',
        label: L('Motor', 'Engine'),
        type: 'select',
        default: 'api',
        options: opts(
          ['api', L('API (Ayarlar’daki LLM)', 'API (the LLM in Settings)')],
          ['claude-code', L('Claude Code (aboneliğinle)', 'Claude Code (your subscription)')],
          ['codex', L('Codex CLI (aboneliğinle)', 'Codex CLI (your subscription)')]
        ),
        help: L(
          'API: Ayarlar → Yapay zeka modelleri’ndeki sağlayıcı. Claude Code / Codex: bilgisayarında kurulu, giriş yapılmış CLI',
          'API: the provider in Settings → AI models. Claude Code / Codex: the CLI installed and signed in on your computer'
        )
      },
      {
        id: 'provider',
        label: L('LLM (API motoru)', 'LLM (API engine)'),
        type: 'select',
        default: '',
        source: 'llm',
        help: L('Boş = Yapımcı asistanının modeli', 'Empty = the Producer assistant’s model')
      },
      {
        id: 'mcp',
        label: L('Araçlar (MCP)', 'Tools (MCP)'),
        type: 'select',
        default: '',
        source: 'mcp',
        help: L(
          'Ayarlar → MCP ve dış araçlar’da eklediğin sunucular. Bu düğümde onay sormadan çalışırlar; bu yüzden ilk çalıştırmada bu bilgisayarda bu proje için bir kez izin istenir (görev ya da araçlar değişirse yeniden)',
          'Servers you added under Settings → MCP and external tools. In this node they run without asking for approval, so the first run asks once for permission on this computer for this project (again if the task or tools change)'
        )
      },
      {
        id: 'shell',
        label: L('Terminal kullanabilsin', 'Allow terminal'),
        type: 'bool',
        default: false,
        help: L(
          'Komut çalıştırabilir (blender --background, ffmpeg, python…). Yalnızca güvendiğin görevlerde aç; ilk çalıştırmada bir kez izin istenir',
          'Can run commands (blender --background, ffmpeg, python…). Only turn on for tasks you trust; the first run asks once for permission'
        )
      },
      {
        id: 'skill',
        label: L('Ön kontrol (beceri)', 'Pre-check (skill)'),
        type: 'select',
        default: '',
        options: opts(['', L('Yok', 'None')], ['asset-intake', L('Asset brief denetimi', 'Asset brief check')]),
        help: L(
          'Ajan başlamadan asset’in tanımını Proje Kitabı ile denetler (küçük bir yapay zekâ isteği). Üretimi engelleyen bir eksik varsa ajan hiç çalışmaz ve neyin eksik olduğu söylenir; yoksa bütçe, stil ve önerilen değerler göreve eklenir',
          'Checks the asset’s description against the Project Bible before the agent starts (one small AI request). If something blocks production the agent does not run and you are told what is missing; otherwise the budget, style and suggested values are added to the task'
        )
      },
      {
        id: 'task',
        label: L('Görev', 'Task'),
        type: 'textarea',
        default: '',
        help: L(
          'Ne yapsın? Ör. "Blender’da asset’in low-poly modelini kur, tekerlekleri ayrı obje yap, GLB olarak kaydet". {asset} = asset adı',
          'What should it do? E.g. "Build a low-poly model of the asset in Blender, make the wheels separate objects, save as GLB". {asset} = asset name'
        )
      },
      {
        id: 'expect',
        label: L('Beklenen çıktı', 'Expected output'),
        type: 'select',
        default: 'model',
        options: opts(['model', '3D model'], ['image', L('Görsel', 'Image')], ['audio', L('Ses', 'Audio')], ['any', L('Ne üretirse', 'Whatever it makes')])
      },
      { id: 'cli_model', label: L('CLI modeli', 'CLI model'), type: 'text', default: '', help: L('Claude Code / Codex için; boş = CLI varsayılanı', 'For Claude Code / Codex; empty = CLI default') },
      { id: 'max_rounds', label: L('En fazla tur (API)', 'Max turns (API)'), type: 'number', default: 40 },
      { id: 'timeout', label: L('Zaman aşımı (dk)', 'Timeout (min)'), type: 'number', default: 30 }
    ]
  },
  {
    type: 'model.meshy.text3d',
    label: L('Meshy Metin→3D', 'Meshy Text→3D'),
    category: '3d',
    description: L('Prompttan 3D model üretir (önizleme + isteğe bağlı doku/refine).', 'Generates a 3D model from a prompt (preview + optional texture/refine).'),
    inputs: [{ id: 'prompt', label: 'Prompt', type: 'prompt' }],
    outputs: [{ id: 'model', label: 'Model', type: 'model' }],
    params: [
      { id: 'ai_model', label: 'Model', type: 'select', default: 'latest', options: MESHY_3D_MODELS },
      { id: 'refine', label: L('Doku üret (refine)', 'Generate texture (refine)'), type: 'bool', default: true },
      { id: 'enable_pbr', label: L('PBR haritaları', 'PBR maps'), type: 'bool', default: true },
      { id: 'texture_resolution', label: L('Doku çözünürlüğü', 'Texture resolution'), type: 'select', default: '2k', options: TEX_RES },
      { id: 'should_remesh', label: L('Remesh (poly kontrolü)', 'Remesh (poly control)'), type: 'bool', default: true },
      { id: 'target_polycount', label: L('Hedef poligon', 'Target polygons'), type: 'number', default: 0, help: BUDGET_HELP },
      { id: 'pose_mode', label: L('Poz', 'Pose'), type: 'select', default: 'auto', options: POSE }
    ]
  },
  {
    type: 'model.meshy.image3d',
    label: L('Meshy Görsel→3D', 'Meshy Image→3D'),
    category: '3d',
    description: L('Görselden (tek veya çoklu açı) 3D model üretir.', 'Generates a 3D model from images (single or multi-view).'),
    inputs: [
      { id: 'image', label: L('Görsel', 'Image'), type: 'image' },
      { id: 'prompt', label: L('Doku promptu', 'Texture prompt'), type: 'prompt', optional: true }
    ],
    outputs: [{ id: 'model', label: 'Model', type: 'model' }],
    params: [
      { id: 'ai_model', label: 'Model', type: 'select', default: 'latest', options: MESHY_3D_MODELS },
      { id: 'should_texture', label: L('Doku üret', 'Generate texture'), type: 'bool', default: true },
      { id: 'enable_pbr', label: L('PBR haritaları', 'PBR maps'), type: 'bool', default: true },
      { id: 'texture_resolution', label: L('Doku çözünürlüğü', 'Texture resolution'), type: 'select', default: '2k', options: TEX_RES },
      { id: 'should_remesh', label: L('Remesh (poly kontrolü)', 'Remesh (poly control)'), type: 'bool', default: true },
      { id: 'target_polycount', label: L('Hedef poligon', 'Target polygons'), type: 'number', default: 0, help: BUDGET_HELP },
      { id: 'pose_mode', label: L('Poz', 'Pose'), type: 'select', default: 'auto', options: POSE }
    ]
  },
  {
    type: 'model.meshy.retexture',
    label: L('Meshy Yeniden Doku', 'Meshy Retexture'),
    category: '3d',
    description: L('Var olan modele prompt ile yeni doku giydirir.', 'Gives an existing model a new texture from a prompt.'),
    inputs: [
      { id: 'model', label: 'Model', type: 'model' },
      { id: 'prompt', label: L('Doku promptu', 'Texture prompt'), type: 'prompt' }
    ],
    outputs: [{ id: 'model', label: 'Model', type: 'model' }],
    params: [
      { id: 'ai_model', label: 'Model', type: 'select', default: 'latest', options: opts(['latest', L('En güncel', 'Latest')], ['meshy-6', 'Meshy 6'], ['meshy-6-lite', 'Meshy 6 Lite']) },
      { id: 'enable_original_uv', label: L('Orijinal UV koru', 'Keep original UVs'), type: 'bool', default: true },
      { id: 'enable_pbr', label: L('PBR haritaları', 'PBR maps'), type: 'bool', default: true },
      { id: 'texture_resolution', label: L('Doku çözünürlüğü', 'Texture resolution'), type: 'select', default: '2k', options: TEX_RES }
    ]
  },
  {
    type: 'model.meshy.remesh',
    label: 'Meshy Remesh',
    category: '3d',
    description: L('Poligon bütçesine indirir / topolojiyi düzenler (LOD için de kullanılır).', 'Reduces to the polygon budget / cleans up topology (also used for LODs).'),
    inputs: [{ id: 'model', label: 'Model', type: 'model' }],
    outputs: [{ id: 'model', label: 'Model', type: 'model' }],
    params: [
      { id: 'topology', label: L('Topoloji', 'Topology'), type: 'select', default: 'triangle', options: opts(['triangle', L('Üçgen', 'Triangle')], ['quad', 'Quad']) },
      { id: 'target_polycount', label: L('Hedef poligon', 'Target polygons'), type: 'number', default: 0, help: BUDGET_HELP }
    ]
  },
  {
    type: 'model.meshy.rig',
    label: 'Meshy Rig',
    category: '3d',
    description: L('Dokulu insansı (iki ayaklı) modeli rigler; yürüme/koşma animasyonu da verir.', 'Rigs a textured humanoid (biped) model; also gives walk/run animations.'),
    inputs: [{ id: 'model', label: 'Model', type: 'model' }],
    outputs: [{ id: 'model', label: L('Riglenmiş model', 'Rigged model'), type: 'model' }],
    params: [{ id: 'height_meters', label: L('Boy (m)', 'Height (m)'), type: 'number', default: 0, help: L('0 = asset boyutundan', '0 = from the asset size') }]
  },
  {
    type: 'blender.process',
    label: L('Blender Temizlik', 'Blender Cleanup'),
    category: 'process',
    description: L(
      'Blender arka planda: ölçeği asset boyutuna oturtur, pivotu tabana alır, bütçeye göre azaltır, isimlendirir, FBX çıkarır ve kalite kontrol için önizleme render eder.',
      'Blender in the background: fits the scale to the asset size, moves the pivot to the base, reduces to budget, names, exports FBX and renders previews for the quality check.'
    ),
    inputs: [{ id: 'model', label: 'Model', type: 'model' }],
    outputs: [{ id: 'model', label: 'Model', type: 'model' }],
    params: [
      { id: 'format', label: L('Çıktı formatı', 'Output format'), type: 'select', default: 'fbx', options: opts(['fbx', 'FBX'], ['glb', 'GLB']) },
      { id: 'fit_size', label: L('Boyuta ölçekle', 'Scale to size'), type: 'bool', default: true },
      { id: 'decimate', label: L('Bütçeye indir', 'Reduce to budget'), type: 'bool', default: true },
      {
        id: 'origin',
        label: 'Pivot',
        type: 'select',
        default: 'bottom',
        options: opts(['bottom', L('Taban ortası', 'Bottom center')], ['center', L('Merkez', 'Center')], ['keep', L('Değiştirme', 'Keep')])
      },
      { id: 'preview', label: L('Önizleme render', 'Preview render'), type: 'bool', default: true },
      {
        id: 'skeleton',
        label: L('İskelet standardı', 'Skeleton standard'),
        type: 'select',
        default: 'none',
        options: opts(['none', L('Değiştirme', 'Keep')], ['manny', L('UE5 Manny/Quinn adları', 'UE5 Manny/Quinn names')]),
        help: L(
          'Rigli karakterlerde kemik adlarını Manny standardına çevirir; IK Rig ve retarget otomatik eşleşir',
          'Renames bones on rigged characters to the Manny standard; IK Rig and retargeting match automatically'
        )
      },
      {
        id: 'collision',
        label: L('Çarpışma parçaları', 'Collision parts'),
        type: 'select',
        default: 'ucx',
        options: opts(['ucx', L('Dışbükey parçalar (UCX)', 'Convex parts (UCX)')], ['none', L('Üretme', 'None')]),
        help: L(
          'Statik mesh için: ayrı parçalar ya da kümeler kendi dışbükey zarfını alır, Unreal bunları basit çarpışma olarak içe aktarır',
          'For static meshes: separate parts or clusters get their own convex hull, which Unreal imports as simple collision'
        )
      },
      {
        id: 'max_hulls',
        label: L('En fazla parça', 'Max parts'),
        type: 'number',
        default: 6,
        help: L('1-16; kutu gibi şekiller kendiliğinden tek parçada kalır', '1-16; box-like shapes stay in one part by themselves')
      }
    ]
  },
  {
    type: 'vfx.flipbook',
    label: 'VFX Flipbook',
    category: 'process',
    description: L(
      'Efekt görselini Unreal’a hazır flipbook atlasına çevirir: tek görselden hareket üretir (büyüyüp sönme, titreyen alev, nabız, dönme, yükselme, dağılma), hazır sprite sheet’i dilimler ya da kare dizisini paketler. Siyah zemini saydamlığa çevirir. Davranış (döngü, patlama, kıvılcım, toz, yağmur) asset’in adından seçilir; Unreal Export flipbook materyalini ve Niagara sistemini kurar. Yerel ve ücretsiz (Blender).',
      'Turns an effect image into an Unreal-ready flipbook atlas: animates a single image (grow and fade, flickering flame, pulse, spin, rise, disperse), slices a ready sprite sheet or packs a frame sequence. Turns the black background into transparency. The behavior (loop, burst, sparks, dust, rain) is picked from the asset’s name; Unreal Export sets up the flipbook material and the Niagara system. Local and free (Blender).'
    ),
    inputs: [{ id: 'image', label: L('Efekt görseli', 'Effect image'), type: 'image' }],
    outputs: [{ id: 'image', label: 'Flipbook', type: 'image' }],
    params: [
      {
        id: 'behavior',
        label: L('Niagara davranışı', 'Niagara behavior'),
        type: 'select',
        default: 'auto',
        options: opts(
          ['auto', L('Asset’ten seç', 'From the asset')],
          ['loop', L('Yerinde döngü (ateş, aura)', 'Looping in place (fire, aura)')],
          ['burst', L('Tek patlama (çarpma, duman)', 'Single burst (impact, smoke)')],
          ['sparks', L('Kıvılcım saçılması', 'Spark spray')],
          ['ambient', L('Havada asılı (toz, sis)', 'Floating (dust, fog)')],
          ['weather', L('Hava durumu (yağmur, kar)', 'Weather (rain, snow)')],
          ['directional', L('Yönlü fışkırma (kan, su)', 'Directional spurt (blood, water)')]
        )
      },
      {
        id: 'motion',
        label: L('Hareket (tek görselden)', 'Motion (from a single image)'),
        type: 'select',
        default: 'auto',
        options: opts(
          ['auto', L('Asset’ten seç', 'From the asset')],
          ['grow_fade', L('Büyüyüp sönme', 'Grow and fade')],
          ['rise_fade', L('Yükselip sönme', 'Rise and fade')],
          ['flicker', L('Titreme (alev)', 'Flicker (flame)')],
          ['pulse', L('Nabız', 'Pulse')],
          ['spin', L('Dönme', 'Spin')],
          ['dissolve', L('Dağılma', 'Disperse')],
          ['none', L('Hareketsiz (tek kare)', 'Still (single frame)')]
        )
      },
      {
        id: 'mode',
        label: L('Kaynak', 'Source'),
        type: 'select',
        default: 'auto',
        options: opts(
          ['auto', L('Otomatik', 'Automatic')],
          ['procedural', L('Tek görselden hareket', 'Motion from a single image')],
          ['sheet', L('Hazır sprite sheet', 'Ready sprite sheet')],
          ['frames', L('Kare dizisi (her görsel bir kare)', 'Frame sequence (each image is a frame)')]
        )
      },
      {
        id: 'sheet_grid',
        label: L('Sprite sheet ızgarası', 'Sprite sheet grid'),
        type: 'text',
        default: '',
        help: L('Hazır sheet için sütun×satır, ör. 4x4. Boş = tek görsel', 'Columns×rows for a ready sheet, e.g. 4x4. Empty = single image')
      },
      { id: 'frames', label: L('Kare sayısı', 'Frame count'), type: 'number', default: 16, help: L('Tek görselden hareket için (2-64)', 'For motion from a single image (2-64)') },
      { id: 'size', label: L('Kare boyutu (px)', 'Frame size (px)'), type: 'select', default: '256', options: opts(['128', '128'], ['256', '256'], ['512', '512']) },
      {
        id: 'blend',
        label: L('Karışım', 'Blend'),
        type: 'select',
        default: 'auto',
        options: opts(
          ['auto', L('Asset’ten seç', 'From the asset')],
          ['additive', L('Toplamalı (parlayan: ateş, kıvılcım, büyü)', 'Additive (glowing: fire, sparks, magic)')],
          ['translucent', L('Saydam (duman, toz, kan)', 'Translucent (smoke, dust, blood)')]
        )
      },
      {
        id: 'loops',
        label: L('Ömür başına tur', 'Loops per lifetime'),
        type: 'number',
        default: 1,
        help: L('Flipbook parçacığın ömrü boyunca kaç kez oynasın', 'How many times the flipbook plays over the particle’s lifetime')
      }
    ]
  },
  {
    type: 'image.ui',
    label: L('UI / 2D Hazırlama', 'UI / 2D Prep'),
    category: 'process',
    description: L(
      'Görseli oyun arayüzüne ya da 2D oyuna hazırlar: düz arka planı saydamlaştırır, kırpar, ikonları kareye oturtup birkaç boyutta kaydeder, buton ve panellerde 9-slice kenarlarını bulur, tileset’i tam karo ızgarasına oturtur. Unreal Export UI dokusu + 9-slice fırça, Paper2D sprite ya da tileset olarak kurar. Yerel ve ücretsiz (Blender).',
      'Prepares an image for a game UI or a 2D game: makes a flat background transparent, crops, fits icons to a square and saves several sizes, finds 9-slice margins on buttons and panels, snaps a tileset to an exact tile grid. Unreal Export sets it up as a UI texture + 9-slice brush, a Paper2D sprite or a tileset. Local and free (Blender).'
    ),
    inputs: [{ id: 'image', label: L('Görsel', 'Image'), type: 'image' }],
    outputs: [{ id: 'image', label: L('Hazır görsel', 'Prepared image'), type: 'image' }],
    params: [
      {
        id: 'use',
        label: L('Kullanım', 'Use'),
        type: 'select',
        default: 'auto',
        options: opts(['auto', L('Asset türünden', 'From the asset kind')], ['icon', L('İkon', 'Icon')], ['ui', L('Arayüz öğesi', 'UI element')], ['sprite', '2D sprite'], ['tileset', 'Tileset'])
      },
      {
        id: 'sizes',
        label: L('Boyutlar (px)', 'Sizes (px)'),
        type: 'text',
        default: '',
        help: L('İkon: 512,256,128 (varsayılan). Diğerleri: en uzun kenar, boş = olduğu gibi', 'Icon: 512,256,128 (default). Others: longest edge, empty = as is')
      },
      {
        id: 'nine',
        label: L('9-slice kenarları', '9-slice margins'),
        type: 'text',
        default: 'auto',
        help: L('auto = bul, off = yok, ya da sol,üst,sağ,alt piksel', 'auto = detect, off = none, or left,top,right,bottom pixels')
      },
      {
        id: 'key',
        label: L('Düz arka planı saydamlaştır', 'Make flat background transparent'),
        type: 'select',
        default: 'auto',
        options: opts(['auto', L('Görselde saydamlık yoksa', 'If the image has no transparency')], ['off', L('Hayır', 'No')])
      },
      { id: 'pad', label: L('Kenar boşluğu (px)', 'Padding (px)'), type: 'number', default: -1, help: L('-1 = kullanıma göre', '-1 = by use') },
      {
        id: 'pixel',
        label: L('Piksel sanatı', 'Pixel art'),
        type: 'select',
        default: 'auto',
        options: opts(['auto', L('Proje Kitabı’ndan', 'From the Project Bible')], ['yes', L('Evet (keskin ölçekleme)', 'Yes (sharp scaling)')], ['no', L('Hayır', 'No')])
      },
      { id: 'tile', label: L('Karo boyutu (px)', 'Tile size (px)'), type: 'number', default: 32, help: L('Tileset için', 'For tilesets') },
      {
        id: 'grid',
        label: L('Karo ızgarası', 'Tile grid'),
        type: 'text',
        default: '',
        help: L('Tileset için sütun×satır, ör. 8x8. Boş = görsel boyutundan', 'Columns×rows for a tileset, e.g. 8x8. Empty = from the image size')
      }
    ]
  },
  {
    type: 'image.icon_render',
    label: L('Modelden İkon', 'Icon from Model'),
    category: 'image',
    description: L(
      '3D modelden eşya ikonu render eder: her ikonda aynı kamera açısı ve üç noktalı ışık, saydam arka plan, böylece envanter seti tutarlı görünür. Ardından “UI / 2D Hazırlama” ile ikon boyutlarına getirin. Yerel ve ücretsiz (Blender Eevee).',
      'Renders an item icon from a 3D model: the same camera angle and three-point light on every icon, transparent background, so the inventory set looks consistent. Then bring it to icon sizes with “UI / 2D Prep”. Local and free (Blender Eevee).'
    ),
    inputs: [{ id: 'model', label: 'Model', type: 'model' }],
    outputs: [{ id: 'image', label: L('İkon render', 'Icon render'), type: 'image' }],
    params: [
      {
        id: 'angle',
        label: L('Açı', 'Angle'),
        type: 'select',
        default: 'three_quarter',
        options: opts(['three_quarter', L('3/4 (envanter)', '3/4 (inventory)')], ['front', L('Önden', 'Front')], ['side', L('Yandan', 'Side')], ['top', L('Üstten', 'Top')])
      },
      { id: 'size', label: L('Boyut (px)', 'Size (px)'), type: 'number', default: 1024 },
      {
        id: 'engine',
        label: L('Render motoru', 'Render engine'),
        type: 'select',
        default: 'auto',
        options: opts(['auto', L('Eevee, olmazsa Cycles', 'Eevee, else Cycles')], ['eevee', 'Eevee'], ['cycles', 'Cycles'])
      }
    ]
  },
  {
    type: 'kit.modular',
    label: L('Modüler Yapı Kiti', 'Modular Building Kit'),
    category: '3d',
    description: L(
      'Izgaraya oturan modüler yapı parçaları üretir: düz ve yarım duvar, kapılı ve pencereli duvar, zemin, köşe sütunu, merdiven. Pivot ızgara köşesinde, UV dünya ölçeğinde (yan yana dizilen parçalarda doku kesintisiz), her parçanın çarpışması (UCX) hazır; merdivenin çarpışması rampa. Doku seti bağlanırsa tüm parçalara aynı materyal. Yerel ve ücretsiz (Blender).',
      'Generates grid-snapping modular building pieces: full and half wall, wall with door and window, floor, corner pillar, stairs. Pivot at the grid corner, UVs in world scale (textures continue across pieces placed side by side), collision (UCX) ready on every piece; the stairs get a ramp collision. If a texture set is connected, all pieces get the same material. Local and free (Blender).'
    ),
    inputs: [{ id: 'image', label: L('Doku seti (PBR)', 'Texture set (PBR)'), type: 'image', optional: true }],
    outputs: [{ id: 'model', label: 'Kit', type: 'model' }],
    params: [
      { id: 'module', label: L('Modül (m)', 'Module (m)'), type: 'select', default: '4', options: opts(['2', '2 m'], ['4', '4 m'], ['3', '3 m'], ['5', '5 m']) },
      { id: 'height', label: L('Kat yüksekliği (m)', 'Floor height (m)'), type: 'number', default: 3 },
      { id: 'thickness', label: L('Duvar kalınlığı (m)', 'Wall thickness (m)'), type: 'number', default: 0.2 },
      {
        id: 'pieces',
        label: L('Parçalar', 'Pieces'),
        type: 'text',
        default: 'wall,wall_half,wall_door,wall_window,floor,pillar,stairs',
        help: 'wall, wall_half, wall_door, wall_window, floor, pillar, stairs'
      },
      { id: 'tile', label: L('Doku tekrarı (m)', 'Texture repeat (m)'), type: 'number', default: 2, help: L('Doku kaç metrede bir tekrarlansın', 'How many meters before the texture repeats') },
      { id: 'bevel', label: L('Kenar pahı (m)', 'Edge bevel (m)'), type: 'number', default: 0.01, help: L('0 = keskin kenar', '0 = sharp edge') }
    ]
  },
  {
    type: 'world.terrain',
    label: L('Arazi', 'Terrain'),
    category: '3d',
    description: L(
      'Biyoma göre arazi üretir: fraktal yükseklik haritası (sırt, kum tepesi, volkan, kıyı, basamaklı plato), termal erozyon; Nanite’a hazır arazi mesh’i, Unreal Landscape için 16 bit PNG yükseklik haritası ve içe aktarma ölçekleri, katman maskesi (çimen / kaya / kum / kar), makro renk ve ayrıntı normal haritası. Yerel ve ücretsiz (Blender).',
      'Generates terrain by biome: fractal heightmap (ridges, dunes, volcano, coast, terraced plateau), thermal erosion; a Nanite-ready terrain mesh, a 16-bit PNG heightmap for Unreal Landscape with import scales, a layer mask (grass / rock / sand / snow), macro color and a detail normal map. Local and free (Blender).'
    ),
    inputs: [],
    outputs: [{ id: 'model', label: L('Arazi', 'Terrain'), type: 'model' }],
    params: [
      {
        id: 'biome',
        label: L('Biyom', 'Biome'),
        type: 'select',
        default: 'auto',
        options: opts(
          ['auto', L('Asset’ten (Evren)', 'From the asset (World)')],
          ['grassland', L('Çimenlik', 'Grassland')],
          ['forest', L('Orman', 'Forest')],
          ['jungle', L('Tropik orman', 'Jungle')],
          ['mountain', L('Dağ', 'Mountain')],
          ['snow', L('Karlı', 'Snowy')],
          ['desert', L('Çöl', 'Desert')],
          ['coast', L('Kıyı', 'Coast')],
          ['swamp', L('Bataklık', 'Swamp')],
          ['volcanic', L('Volkanik', 'Volcanic')],
          ['ruins', L('Harabe', 'Ruins')],
          ['scifi', L('Bilimkurgu', 'Sci-fi')],
          ['urban', L('Şehir', 'City')],
          ['cave', L('Kayalık', 'Rocky')]
        )
      },
      { id: 'size', label: L('Kenar (m)', 'Edge (m)'), type: 'number', default: 2000 },
      { id: 'height', label: L('Yükseklik (m)', 'Height (m)'), type: 'number', default: 0, help: L('0 = biyomun varsayılanı', '0 = the biome’s default') },
      {
        id: 'res',
        label: L('Yükseklik haritası', 'Heightmap'),
        type: 'select',
        default: '1009',
        options: opts(['505', '505²'], ['1009', '1009²'], ['2017', '2017²'], ['4033', L('4033² (yavaş)', '4033² (slow)')])
      },
      { id: 'mesh_res', label: L('Mesh ızgarası', 'Mesh grid'), type: 'number', default: 512, help: L('Kare sayısı; 512 ≈ 0,5 M üçgen (Nanite)', 'Number of squares; 512 ≈ 0.5 M triangles (Nanite)') },
      { id: 'erosion', label: L('Erozyon', 'Erosion'), type: 'text', default: 'auto', help: L('auto ya da adım sayısı (0-100)', 'auto or number of steps (0-100)') },
      { id: 'seed', label: 'Seed', type: 'number', default: 0, help: L('0 = asset’e göre sabit', '0 = fixed per asset') }
    ]
  },
  {
    type: 'texture.pbr',
    label: L('PBR Haritaları', 'PBR Maps'),
    category: 'process',
    description: L(
      'Tek renk dokudan (albedo) Unreal’a hazır PBR seti üretir: normal (DirectX), pürüzlülük, ortam kapanması, yükseklik ve paketli ORM. Dikiş belirginse dokuyu döşenebilir yapar. Yerel ve ücretsiz (Blender). Unreal Export bunları master materyalden bir materyal instance’ı olarak kurar.',
      'Generates an Unreal-ready PBR set from a color texture (albedo): normal (DirectX), roughness, ambient occlusion, height and packed ORM. Makes the texture tileable if the seam is visible. Local and free (Blender). Unreal Export sets these up as a material instance of the master material.'
    ),
    inputs: [{ id: 'image', label: 'Albedo', type: 'image' }],
    outputs: [{ id: 'image', label: L('PBR seti', 'PBR set'), type: 'image' }],
    params: [
      {
        id: 'seamless',
        label: L('Döşenebilir yap', 'Make tileable'),
        type: 'select',
        default: 'auto',
        options: opts(['auto', L('Dikiş belirginse', 'If the seam is visible')], ['yes', L('Her zaman', 'Always')], ['no', L('Dokunma', 'Don’t touch')])
      },
      { id: 'normal_strength', label: L('Normal gücü', 'Normal strength'), type: 'number', default: 4, help: L('Yüzey kabartmasının derinliği (1-10)', 'Depth of the surface relief (1-10)') },
      { id: 'roughness', label: L('Taban pürüzlülük (0-1)', 'Base roughness (0-1)'), type: 'number', default: 0.7 },
      { id: 'metallic', label: L('Metalik (0-1)', 'Metallic (0-1)'), type: 'number', default: 0 },
      { id: 'size', label: L('Boyut (px)', 'Size (px)'), type: 'number', default: 0, help: L('0 = kaynağın boyutu; ör. 2048 kareye ölçekler', '0 = the source size; e.g. 2048 scales to a square') }
    ]
  },
  {
    type: 'rig.assembly',
    label: L('Montaj ve Hareket Rigi', 'Assembly and Motion Rig'),
    category: 'process',
    description: L(
      'Modeli Blender’da ölçer; yapay zekâ ölçülü görünüşlere bakıp hareketli parçaları (tekerlek, kapı, kaput, bagaj, kapak…) keser, pivotlarına kemik koyar, efekt noktalarını (egzoz, far, toz), ezilme bölgelerini (morph target + hasar maskesi) ve açılma/kapanma kliplerini ekler, kit seslerini kliplere eşler. Kontrol render’larına bakıp kendi planını düzeltir. Unreal Export bunu iskeletli mesh + araç / obje Blueprint’i olarak kurar.',
      'Measures the model in Blender; the AI looks at dimensioned views, cuts out the moving parts (wheels, doors, hood, trunk, lid…), puts bones at their pivots, adds effect points (exhaust, headlights, dust), crush zones (morph targets + damage mask) and open/close clips, and maps the kit sounds to the clips. It checks control renders and corrects its own plan. Unreal Export sets this up as a skeletal mesh + vehicle / object Blueprint.'
    ),
    inputs: [
      { id: 'model', label: 'Model', type: 'model' },
      { id: 'image', label: L('Referans görsel', 'Reference image'), type: 'image', optional: true }
    ],
    outputs: [{ id: 'model', label: L('Rigli model', 'Rigged model'), type: 'model' }],
    params: [
      {
        id: 'engine',
        label: L('Motor', 'Engine'),
        type: 'select',
        default: 'api',
        options: opts(
          ['api', L('API (Ayarlar’daki LLM)', 'API (the LLM in Settings)')],
          ['claude-code', L('Claude Code (aboneliğinle)', 'Claude Code (your subscription)')],
          ['codex', L('Codex CLI (aboneliğinle)', 'Codex CLI (your subscription)')]
        ),
        help: L('Claude Code / Codex: kontrol render’larına kendisi bakar, Blender’ı kendisi çalıştırır', 'Claude Code / Codex: looks at the control renders itself and runs Blender itself')
      },
      {
        id: 'provider',
        label: L('LLM (API motoru, görsel destekli)', 'LLM (API engine, with vision)'),
        type: 'select',
        default: '',
        source: 'llm',
        help: L('Boş = Ayarlar’daki kalite kontrol (görsel) modeli', 'Empty = the quality check (vision) model in Settings')
      },
      {
        id: 'extra',
        label: L('Ek talimat', 'Extra instruction'),
        type: 'textarea',
        default: '',
        help: L('Ör. "4 kapı ve bagaj açılsın, kaput açılmasın"', 'E.g. "4 doors and the trunk should open, the hood should not"')
      },
      { id: 'length', label: L('Gerçek uzunluk (m)', 'Real length (m)'), type: 'number', default: 0, help: L('0 = asset boyutundan ya da modelden', '0 = from the asset size or the model') },
      {
        id: 'rounds',
        label: L('Kontrol turu', 'Check rounds'),
        type: 'number',
        default: 2,
        help: L('Yapay zekâ kontrol render’larına bakıp planı en fazla bu kadar düzeltir', 'The AI looks at the control renders and corrects the plan at most this many times')
      },
      {
        id: 'plan',
        label: L('Elle plan (JSON)', 'Manual plan (JSON)'),
        type: 'textarea',
        default: '',
        help: L('Doluysa yapay zekâ atlanır; biçim resources/python/forge_assembly.py başında', 'If filled, the AI is skipped; the format is at the top of resources/python/forge_assembly.py')
      }
    ]
  },
  {
    type: 'qa.review',
    label: L('Kalite Kontrol', 'Quality Check'),
    category: 'qa',
    description: L(
      'Model ve görsel: teknik kontrol (poligon, UV, ölçü) + Claude görsel inceleme. Animasyon: ayak kayması, zemine girme, titreme, kopukluk, hedef hız/yön/dönüş. Ses: sessizlik, kırpılma, seviye, süre, döngü dikişi (ücretsiz, yerel ölçüm). Puan düşükse en yakın Prompt Motoruna ya da Kimodo düğümüne geri bildirim gönderip yeniden ürettirir.',
      'Models and images: technical check (polygons, UVs, size) + Claude visual review. Animation: foot sliding, ground penetration, jitter, discontinuities, target speed/direction/turn. Audio: silence, clipping, level, duration, loop seam (free, local measurement). If the score is low, it sends feedback to the nearest Prompt Engine or Kimodo node and has it regenerate.'
    ),
    inputs: [{ id: 'subject', label: L('İncelenecek', 'To review'), type: 'media' }],
    outputs: [
      { id: 'subject', label: L('Onaylı', 'Approved'), type: 'media' },
      { id: 'report', label: L('Rapor', 'Report'), type: 'report' }
    ],
    params: [
      { id: 'min_score', label: L('Geçme puanı (0-10)', 'Passing score (0-10)'), type: 'number', default: 7 },
      { id: 'max_retries', label: L('En fazla yeniden deneme', 'Max retries'), type: 'number', default: 2 },
      {
        id: 'candidates',
        label: L('Aday sayısı', 'Candidates'),
        type: 'number',
        default: 1,
        help: L(
          '2-4: Prompt Motoru ile bu düğüm arasındaki üretim adımları bu kadar kez çalışır, en yüksek puanlı aday seçilir. Maliyet aday sayısı kadar artar.',
          '2-4: the generation steps between the Prompt Engine and this node run this many times and the highest-scoring candidate is picked. Cost grows with the number of candidates.'
        )
      },
      {
        id: 'on_fail',
        label: L('Hâlâ başarısızsa', 'If it still fails'),
        type: 'select',
        default: 'stop',
        options: opts(['stop', L('Durdur', 'Stop')], ['best', L('En iyi denemeyle devam', 'Continue with the best try')], ['continue', L('Uyarıyla devam', 'Continue with a warning')]),
        help: L(
          'Ayarlar → Kalite tür kuralı bunu geçersiz kılabilir. "En iyi denemeyle devam": denemeler bitince en yüksek puanlı sonuç kullanılır, iş uyarıyla tamamlanır.',
          'A Settings → Quality rule can override this. "Continue with the best try": when the tries run out, the highest-scoring result is used and the job finishes with a warning.'
        )
      },
      { id: 'focus', label: L('Ek kriter', 'Extra criterion'), type: 'textarea', default: '', help: L('Ör. "silüet uzaktan okunmalı"', 'E.g. "the silhouette should read from afar"') }
    ]
  },
  {
    type: 'audio.elevenlabs',
    label: 'ElevenLabs SFX',
    category: 'audio',
    description: L('Ses efekti / ambiyans üretir. Varyasyon sayısı kadar dosya çıkarır.', 'Generates a sound effect / ambience. Outputs as many files as variations.'),
    inputs: [{ id: 'prompt', label: 'Prompt', type: 'prompt' }],
    outputs: [{ id: 'audio', label: L('Ses', 'Audio'), type: 'audio' }],
    params: [
      { id: 'model_id', label: 'Model', type: 'select', default: 'eleven_text_to_sound_v2', options: opts(['eleven_text_to_sound_v2', 'Sound v2'], ['eleven_text_to_sound_v3', 'Sound v3']) },
      { id: 'variations', label: L('Varyasyon', 'Variations'), type: 'number', default: 2 },
      { id: 'duration', label: L('Süre (sn)', 'Duration (s)'), type: 'number', default: 0, help: L('0 = prompt motoru seçsin', '0 = let the prompt engine choose') },
      { id: 'loop', label: L('Döngü', 'Loop'), type: 'select', default: 'auto', options: opts(['auto', L('Prompttan al', 'From the prompt')], ['yes', L('Evet', 'Yes')], ['no', L('Hayır', 'No')]) },
      { id: 'prompt_influence', label: L('Prompt etkisi (0-1)', 'Prompt influence (0-1)'), type: 'number', default: 0.4 }
    ]
  },
  {
    type: 'audio.engine',
    label: L('Dinamik Motor Sesi', 'Dynamic Engine Sound'),
    category: 'audio',
    description: L(
      'Aynı motordan farklı devirlerde kusursuz döngü katmanları üretir. Unreal export bunları RPM ve Throttle girişli bir MetaSound’a bağlar: oyunda devir değiştikçe perde ve katmanlar akıcı geçiş yapar.',
      'Generates seamless loop layers of the same engine at different RPMs. Unreal export wires them into a MetaSound with RPM and Throttle inputs: in game, pitch and layers blend smoothly as the RPM changes.'
    ),
    inputs: [{ id: 'prompt', label: L('Motor karakteri', 'Engine character'), type: 'prompt' }],
    outputs: [{ id: 'audio', label: L('Ses seti', 'Sound set'), type: 'audio' }],
    params: [
      { id: 'layers', label: L('Katman sayısı', 'Layer count'), type: 'number', default: 5, help: L('2-8; fazlası daha akıcı geçiş', '2-8; more means smoother blending') },
      { id: 'idle_rpm', label: L('Rölanti devri', 'Idle RPM'), type: 'number', default: 900 },
      { id: 'max_rpm', label: L('En yüksek devir', 'Max RPM'), type: 'number', default: 7000 },
      { id: 'seconds', label: L('Katman süresi (sn)', 'Layer length (s)'), type: 'number', default: 6 },
      { id: 'model_id', label: 'Model', type: 'select', default: 'eleven_text_to_sound_v2', options: opts(['eleven_text_to_sound_v2', 'Sound v2'], ['eleven_text_to_sound_v3', 'Sound v3']) },
      { id: 'prompt_influence', label: L('Prompt etkisi (0-1)', 'Prompt influence (0-1)'), type: 'number', default: 0.55 }
    ]
  },
  {
    type: 'audio.music',
    label: L('Müzik', 'Music'),
    category: 'audio',
    description: L(
      'Metinden oyun müziği üretir: ElevenLabs Music ya da yerel ComfyUI (hazır ACE-Step workflow’u, ücretsiz). “Durumlar” doluysa aynı tempoda her oyun durumu için bir döngü üretir (keşif, gerilim, savaş); Unreal Export bunları “State” girişli tek bir MetaSound’a bağlar.',
      'Generates game music from text: ElevenLabs Music or local ComfyUI (the bundled ACE-Step workflow, free). If “States” is filled, it generates one loop per game state at the same tempo (explore, tension, combat); Unreal Export wires them into a single MetaSound with a “State” input.'
    ),
    inputs: [{ id: 'prompt', label: L('Müzik tarifi', 'Music description'), type: 'prompt', optional: true }],
    outputs: [{ id: 'audio', label: L('Müzik', 'Music'), type: 'audio' }],
    params: [
      {
        id: 'provider',
        label: L('Üretici', 'Generator'),
        type: 'select',
        default: 'elevenlabs',
        options: opts(['elevenlabs', 'ElevenLabs Music'], ['comfy', L('ComfyUI (ACE-Step ya da kendi workflow’un)', 'ComfyUI (ACE-Step or your own workflow)')])
      },
      { id: 'workflow', label: 'Workflow (ComfyUI)', type: 'select', default: 'builtin:ace_step_music', source: 'comfyWorkflow' },
      { id: 'server', label: L('ComfyUI sunucusu', 'ComfyUI server'), type: 'select', default: '', source: 'comfyServer' },
      { id: 'text', label: L('Tarif (prompt bağlı değilse)', 'Description (if no prompt is connected)'), type: 'textarea', default: '' },
      { id: 'seconds', label: L('Süre (sn)', 'Duration (s)'), type: 'number', default: 0, help: L('0 = prompt motorunun önerisi (10-300)', '0 = the prompt engine’s suggestion (10-300)') },
      {
        id: 'states',
        label: L('Durumlar', 'States'),
        type: 'text',
        default: '',
        help: L('Boş = tek parça. Ör. "keşif, gerilim, savaş": her biri için aynı tempoda bir döngü', 'Empty = a single track. E.g. "explore, tension, combat": one loop per state at the same tempo')
      },
      { id: 'instrumental', label: L('Enstrümantal', 'Instrumental'), type: 'bool', default: true },
      { id: 'seed', label: 'Seed (ComfyUI)', type: 'number', default: -1, help: L('Durumlar aynı seed’le üretilir; -1 = rastgele', 'States are generated with the same seed; -1 = random') },
      { id: 'timeout', label: L('Zaman aşımı (dk)', 'Timeout (min)'), type: 'number', default: 30 }
    ]
  },
  {
    type: 'audio.process',
    label: L('Ses İşleme', 'Audio Processing'),
    category: 'audio',
    description: L(
      'Yerel ve ücretsiz: her biçimi WAV’a çevirir, baştaki/sondaki sessizliği atar, müzikte tempoyu (BPM) bulup tam ölçüde kusursuz döngü keser, tek seslere fade ekler ve oyun içi yükseklik hedefine (LUFS) normalleştirir. Müzik −18, efekt −16, konuşma −18, ambiyans −24 LUFS.',
      'Local and free: converts any format to WAV, trims leading/trailing silence, finds the tempo (BPM) in music and cuts a seamless loop on a full bar, adds fades to one-shots and normalizes to the in-game loudness target (LUFS). Music −18, effects −16, speech −18, ambience −24 LUFS.'
    ),
    inputs: [{ id: 'audio', label: L('Ses', 'Audio'), type: 'audio' }],
    outputs: [{ id: 'audio', label: L('İşlenmiş ses', 'Processed audio'), type: 'audio' }],
    params: [
      {
        id: 'purpose',
        label: L('Amaç', 'Purpose'),
        type: 'select',
        default: 'auto',
        options: opts(
          ['auto', L('Asset türünden', 'From the asset kind')],
          ['music', L('Müzik', 'Music')],
          ['sfx', L('Efekt', 'Effect')],
          ['voice', L('Konuşma', 'Speech')],
          ['ambience', L('Ambiyans', 'Ambience')],
          ['ui', L('Arayüz', 'UI')]
        )
      },
      { id: 'normalize', label: L('Yüksekliği normalleştir', 'Normalize loudness'), type: 'bool', default: true },
      { id: 'target_lufs', label: 'Hedef LUFS', type: 'number', default: 0, help: L('0 = amaca göre', '0 = by purpose') },
      {
        id: 'trim',
        label: L('Sessizliği kırp', 'Trim silence'),
        type: 'select',
        default: 'auto',
        options: opts(['auto', L('Döngü değilse', 'Unless looping')], ['yes', L('Evet', 'Yes')], ['no', L('Hayır', 'No')])
      },
      {
        id: 'loop',
        label: L('Döngü', 'Loop'),
        type: 'select',
        default: 'auto',
        options: opts(['auto', L('Hedeften / amaçtan', 'From target / purpose')], ['yes', L('Evet', 'Yes')], ['no', L('Hayır', 'No')])
      },
      { id: 'bars', label: L('Ölçü sayısı', 'Bar count'), type: 'number', default: 0, help: L('Müzik döngüsü; 0 = süreye göre 4/8/16', 'Music loop; 0 = 4/8/16 by duration') },
      { id: 'crossfade_ms', label: L('Döngü geçişi (ms)', 'Loop crossfade (ms)'), type: 'number', default: 0, help: L('0 = müzik 150, diğer 40', '0 = music 150, others 40') }
    ]
  },
  {
    type: 'audio.voice_eleven',
    label: L('ElevenLabs Konuşma', 'ElevenLabs Speech'),
    category: 'audio',
    description: L(
      'Repliği ElevenLabs sesiyle okur (çok dilli, Türkçe dahil). Ses kimliği boşsa Proje Kitabı → Ses kadrosundaki karakter sesi kullanılır; altyazı metni Unreal’a taşınır.',
      'Reads the line with an ElevenLabs voice (multilingual). If the voice ID is empty, the character voice from Project Bible → Voice cast is used; the subtitle text is carried into Unreal.'
    ),
    inputs: [{ id: 'prompt', label: L('Replik', 'Line'), type: 'prompt', optional: true }],
    outputs: [{ id: 'audio', label: L('Ses', 'Audio'), type: 'audio' }],
    params: [
      { id: 'voice_id', label: L('Ses kimliği (voice ID)', 'Voice ID'), type: 'text', default: '', help: L('Boş = Ses kadrosundan', 'Empty = from the voice cast') },
      {
        id: 'model_id',
        label: 'Model',
        type: 'select',
        default: 'eleven_multilingual_v2',
        options: opts(['eleven_multilingual_v2', 'Multilingual v2'], ['eleven_v3', 'Eleven v3'], ['eleven_flash_v2_5', L('Flash v2.5 (hızlı)', 'Flash v2.5 (fast)')])
      },
      { id: 'text', label: L('Metin (replik bağlı değilse)', 'Text (if no line is connected)'), type: 'textarea', default: '' },
      { id: 'stability', label: L('Kararlılık (0-1)', 'Stability (0-1)'), type: 'number', default: 0.5 },
      { id: 'similarity', label: L('Benzerlik (0-1)', 'Similarity (0-1)'), type: 'number', default: 0.75 },
      { id: 'style', label: L('Stil (0-1)', 'Style (0-1)'), type: 'number', default: 0.2 }
    ]
  },
  {
    type: 'anim.kimodo',
    label: L('Kimodo Hareket', 'Kimodo Motion'),
    category: 'anim',
    description: L(
      'NVIDIA Kimodo ile metinden insan hareketi üretir (SOMA iskeleti), Blender’da Manny adlarına çevirip root motion’lı FBX yapar. Unreal export ana karaktere otomatik retarget eder.',
      'Generates human motion from text with NVIDIA Kimodo (SOMA skeleton), renames it to Manny names in Blender and makes an FBX with root motion. Unreal export retargets it to the main character automatically.'
    ),
    inputs: [{ id: 'asset', label: 'Asset', type: 'asset' }],
    outputs: [{ id: 'anim', label: L('Animasyon', 'Animation'), type: 'anim' }],
    params: [
      {
        id: 'prompt',
        label: L('Hareket', 'Motion'),
        type: 'textarea',
        default: '',
        help: L('Boş = asset açıklamasından Claude yazar. Her satır = sıralı bir segment', 'Empty = Claude writes it from the asset description. Each line = one segment in order')
      },
      {
        id: 'seconds',
        label: L('Süre (sn)', 'Duration (s)'),
        type: 'text',
        default: '',
        help: L('ör. "4" veya segment başına "3 2"; boş = otomatik', 'e.g. "4" or "3 2" per segment; empty = automatic')
      },
      {
        id: 'root_motion',
        label: 'Root motion',
        type: 'select',
        default: 'root',
        options: opts(['root', L('Root kemiğine aktar', 'Transfer to root bone')], ['inplace', 'Yerinde (in-place)'], ['raw', L('Ham', 'Raw')])
      },
      { id: 'steps', label: L('Difüzyon adımı', 'Diffusion steps'), type: 'number', default: 100 },
      { id: 'seed', label: 'Seed', type: 'number', default: -1, help: L('-1 = rastgele', '-1 = random') }
    ]
  },
  {
    type: 'export.ue',
    label: 'Unreal Export',
    category: 'output',
    description: L(
      'Dosyaları isimlendirme kurallarıyla export klasörüne koyar; Unreal açıksa Python Remote Execution ile otomatik import eder.',
      'Puts the files into the export folder with the naming rules; if Unreal is open, imports them automatically with Python Remote Execution.'
    ),
    inputs: [{ id: 'subject', label: 'Asset', type: 'media' }],
    outputs: [],
    params: [
      { id: 'auto_import', label: L("Unreal'a otomatik import", 'Auto import into Unreal'), type: 'bool', default: true },
      { id: 'content_path', label: L('İçerik yolu', 'Content path'), type: 'text', default: '', help: L('Boş = <UE kökü>/<kategori>', 'Empty = <UE root>/<category>') },
      {
        id: 'niagara',
        label: L('VFX: Niagara sistemi kur', 'VFX: set up Niagara system'),
        type: 'bool',
        default: true,
        help: L(
          'Flipbook gelirse emitter şablonu + materyal (Unreal’da Niagara Toolsets eklentisi gerekir)',
          'If a flipbook comes in, an emitter template + material (requires the Niagara Toolsets plugin in Unreal)'
        )
      },
      {
        id: 'lods',
        label: L('LOD oranları', 'LOD ratios'),
        type: 'text',
        default: '0.5,0.25,0.1',
        help: L(
          'Statik ve iskeletli mesh; boş = LOD yok. Proje Kitabı kategori kuralı varsa o kullanılır',
          'Static and skeletal meshes; empty = no LODs. A Project Bible category rule is used if present'
        )
      },
      {
        id: 'collision',
        label: L('Çarpışma', 'Collision'),
        type: 'select',
        default: 'category',
        options: opts(
          ['category', L('Proje Kitabı kategorisinden (yoksa Otomatik)', 'From the Project Bible category (else Automatic)')],
          ['auto', L('Otomatik: UCX parçaları, yoksa dışbükey ayrıştırma', 'Automatic: UCX parts, else convex decomposition')],
          ['box', L('Kutu', 'Box')],
          ['convex', L('Dışbükey ayrıştırma (V-HACD)', 'Convex decomposition (V-HACD)')],
          ['complex', L('Mesh’in kendisi (karmaşık)', 'The mesh itself (complex)')],
          ['none', L('Yok', 'None')]
        ),
        help: L('Statik mesh için', 'For static meshes')
      },
      {
        id: 'nanite',
        label: 'Nanite',
        type: 'select',
        default: 'category',
        options: opts(['category', L('Proje Kitabı kategorisinden', 'From the Project Bible category')], ['yes', L('Açık', 'On')], ['no', L('Kapalı', 'Off')]),
        help: L('Açıkken statik LOD üretilmez', 'When on, no static LODs are generated')
      },
      {
        id: 'material',
        label: L('Materyal', 'Material'),
        type: 'select',
        default: 'category',
        options: opts(
          ['category', L('Proje Kitabı kategorisinden (yoksa Bitki → rüzgârlı, diğerleri → opak)', 'From the Project Bible category (else Foliage → wind, others → opaque)')],
          ['Standard', L('Opak (M_AF_Standard)', 'Opaque (M_AF_Standard)')],
          ['Masked', L('Alfa kesmeli, çift yüz (M_AF_Masked)', 'Alpha masked, two-sided (M_AF_Masked)')],
          ['Foliage', L('Bitki: alfa kesmeli, çift yüz, rüzgârda sallanır (M_AF_Foliage)', 'Foliage: alpha masked, two-sided, sways in the wind (M_AF_Foliage)')]
        ),
        help: L(
          'Proje Kitabı’nda master materyal boşsa AssetForge’un materyali kurulur ve dokular buna bağlanır',
          'If the Project Bible’s master material is empty, AssetForge’s material is set up and the textures are wired to it'
        )
      },
      {
        id: 'ik_rig',
        label: 'IK Rig + Manny retarget',
        type: 'bool',
        default: true,
        help: L('İskeletli mesh için IK Rig ve Manny→karakter retargeter kurar', 'Sets up an IK Rig and a Manny→character retargeter for skeletal meshes')
      },
      {
        id: 'template',
        label: L('Araç şablonu', 'Vehicle template'),
        type: 'text',
        default: '',
        help: L(
          'Montajlı araç için kopyalanacak araç Blueprint’i (/Game/...). Boş = projedeki KV şablonlarından uygun olanı',
          'Vehicle Blueprint to copy for an assembled vehicle (/Game/...). Empty = a matching one from the project’s KV templates'
        )
      },
      {
        id: 'kit_wait',
        label: L('Kit seslerini bekle (dk)', 'Wait for kit sounds (min)'),
        type: 'number',
        default: 20,
        help: L(
          'Montajlı araçta kapı / motor / korna sesleri hâlâ üretiliyorsa en fazla bu kadar beklenir',
          'If door / engine / horn sounds of an assembled vehicle are still generating, wait at most this long'
        )
      }
    ]
  }
]

export const NODE_DEF_MAP: Record<string, NodeDef> = Object.fromEntries(NODE_DEFS.map((d) => [d.type, d]))

export function defaultParams(type: string): Record<string, string | number | boolean> {
  const def = NODE_DEF_MAP[type]
  if (!def) return {}
  return Object.fromEntries(def.params.map((p) => [p.id, p.default]))
}
