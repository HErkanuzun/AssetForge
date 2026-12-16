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
  input: { label: L('Girdi', 'Input', '输入'), color: '#64748b' },
  prompt: { label: L('Prompt', 'Prompt', '提示词'), color: '#a855f7' },
  agent: { label: L('Ajan', 'Agent', '智能体'), color: '#6366f1' },
  comfy: { label: 'ComfyUI', color: '#84cc16' },
  custom: { label: L('Özel API', 'Custom API', '自定义 API'), color: '#06b6d4' },
  image: { label: L('Görsel', 'Image', '图像'), color: '#0ea5e9' },
  '3d': { label: '3D', color: '#f97316' },
  audio: { label: L('Ses', 'Audio', '音频'), color: '#22c55e' },
  anim: { label: L('Animasyon', 'Animation', '动画'), color: '#ec4899' },
  process: { label: L('İşleme', 'Processing', '处理'), color: '#eab308' },
  qa: { label: L('Kalite', 'Quality', '质量'), color: '#ef4444' },
  output: { label: L('Çıktı', 'Output', '输出'), color: '#14b8a6' }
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
    label: L('Meshy Metin→3D', 'Meshy Text→3D', 'Meshy 文本→3D'),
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
    label: L('Meshy Yeniden Doku', 'Meshy Retexture', 'Meshy 重绘纹理'),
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
    label: L('Konsept Görsel (Görsel→3D için)', 'Concept Image (for Image→3D)', '概念图（用于图像→3D）'),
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
    label: L('Karakter Konsepti (A-pose)', 'Character Concept (A-pose)', '角色概念图（A-pose）'),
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
    label: L('ComfyUI Tileable Doku', 'ComfyUI Tileable Texture', 'ComfyUI 无缝纹理'),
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
    label: L('ComfyUI Konsept Görsel', 'ComfyUI Concept Image', 'ComfyUI 概念图'),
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
    label: L('OpenAI Uyumlu Görsel', 'OpenAI-Compatible Image', 'OpenAI 兼容图像'),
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
    label: L('Ses Satırı (konuşma)', 'Voice Line (speech)', '语音台词'),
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
    label: L('ElevenLabs Ses Efekti', 'ElevenLabs Sound Effect', 'ElevenLabs 音效'),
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
    label: L('Motor Karakteri (dinamik ses)', 'Engine Character (dynamic sound)', '引擎特征（动态声音）'),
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
    label: L('VFX Sprite (Niagara için)', 'VFX Sprite (for Niagara)', 'VFX 精灵（用于 Niagara）'),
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
    label: L('Arayüz Öğesi (UI)', 'UI Element', 'UI 元素'),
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
    label: L('Eşya İkonu (2D)', 'Item Icon (2D)', '物品图标（2D）'),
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
    label: L('2D Sprite', '2D Sprite', '2D 精灵图'),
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
    label: L('2D Tileset', '2D Tileset', '2D 瓦片集'),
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
    label: L('Oyun Müziği', 'Game Music', '游戏音乐'),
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
    label: L('Kimodo Hareket Promptu', 'Kimodo Motion Prompt', 'Kimodo 动作提示词'),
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
  ['latest', L('Meshy en güncel', 'Meshy latest', 'Meshy 最新')],
  ['meshy-7.1', 'Meshy 7.1'],
  ['meshy-6', 'Meshy 6'],
  ['meshy-6-lite', 'Meshy 6 Lite (ucuz)'],
  ['meshy-t2.5', 'Smart Topology T2.5'],
  ['meshy-t2', 'Smart Topology T2']
)
const POSE = opts(['', L('Yok', 'None', '无')], ['a-pose', 'A-pose'], ['t-pose', 'T-pose'], ['auto', L('Prompttan al', 'From the prompt', '根据提示词')])
const TEX_RES = opts(['2k', '2K'], ['4k', '4K'], ['8k', '8K'])
const BUDGET_HELP = L('0 = asset listesindeki / Proje Kitabındaki bütçe', '0 = budget from the asset list / Project Bible', '0 = 使用资产列表或项目设定集中的预算')

export const NODE_DEFS: NodeDef[] = [
  {
    type: 'asset.input',
    label: L('Asset', 'Asset', '资产'),
    category: 'input',
    description: L(
      'Çalıştırırken seçilen asset satırı (asset listesinden). Her hat bununla başlar.',
      'The asset row picked when running (from the asset list). Every pipeline starts with it.',
      '运行时从资产列表中选择的资产条目。每条管线都从它开始。'
    ),
    inputs: [],
    outputs: [{ id: 'asset', label: L('Asset', 'Asset', '资产'), type: 'asset' }],
    params: []
  },
  {
    type: 'model.file',
    label: L('Yerel Model', 'Local Model', '本地模型'),
    category: 'input',
    description: L(
      'Diskteki bir modeli (GLB/FBX/OBJ) hatta sokar — ör. daha önce üretilmiş Meshy çıktıları. {id} yazılırsa asset ID ile değiştirilir.',
      'Feeds a model on disk (GLB/FBX/OBJ) into the pipeline — e.g. Meshy outputs generated earlier. {id} is replaced with the asset ID.',
      '将磁盘上的模型（GLB/FBX/OBJ）送入管线，例如之前生成的 Meshy 输出。写入 {id} 时会替换为资产 ID。'
    ),
    inputs: [],
    outputs: [{ id: 'model', label: L('Model', 'Model', '模型'), type: 'model' }],
    params: [
      {
        id: 'file',
        label: L('Dosya yolu', 'File path', '文件路径'),
        type: 'text',
        default: '',
        help: L('ör. C:\\Projelerim\\Export\\{id}.glb', 'e.g. C:\\Projects\\Export\\{id}.glb', '例如 C:\\Projects\\Export\\{id}.glb')
      },
      { id: 'rigged', label: L('Riglenmiş', 'Rigged', '已绑定'), type: 'bool', default: false }
    ]
  },
  {
    type: 'image.file',
    label: L('Yerel Görsel', 'Local Image', '本地图像'),
    category: 'input',
    description: L(
      'Diskteki konsept/referans görseli hatta sokar (görsel→3D için). {id} asset ID ile değiştirilir.',
      'Feeds a concept/reference image on disk into the pipeline (for image→3D). {id} is replaced with the asset ID.',
      '将磁盘上的概念图或参考图像送入管线（用于图像→3D）。写入 {id} 时会替换为资产 ID。'
    ),
    inputs: [],
    outputs: [{ id: 'image', label: L('Görsel', 'Image', '图像'), type: 'image' }],
    params: [{ id: 'file', label: L('Dosya yolu', 'File path', '文件路径'), type: 'text', default: '' }]
  },
  {
    type: 'prompt.generate',
    label: L('Prompt Motoru', 'Prompt Engine', '提示词引擎'),
    category: 'prompt',
    description: L(
      'Claude, Proje Kitabı + asset bilgisi + hedef servisin kurallarıyla prompt yazar. Kalite kontrol başarısız olursa geri bildirimle yeniden yazar.',
      'Claude writes the prompt from the Project Bible + asset info + the target service’s rules. If the quality check fails, it rewrites with the feedback.',
      'Claude 根据项目设定集、资产信息和目标服务的规则编写提示词。如果质量检查未通过，它会结合反馈重写。'
    ),
    inputs: [{ id: 'asset', label: L('Asset', 'Asset', '资产'), type: 'asset' }],
    outputs: [{ id: 'prompt', label: L('Prompt', 'Prompt', '提示词'), type: 'prompt' }],
    params: [
      {
        id: 'target',
        label: L('Hedef servis', 'Target service', '目标服务'),
        type: 'select',
        default: 'meshy_text3d',
        options: Object.values(PROMPT_TARGETS).map((t) => ({ value: t.id, label: t.label }))
      },
      {
        id: 'extra',
        label: L('Ek talimat', 'Extra instruction', '额外指令'),
        type: 'textarea',
        default: '',
        help: L('Bu hatta her prompta eklenecek özel yönlendirme', 'Custom guidance added to every prompt in this pipeline', '添加到本管线每条提示词中的自定义说明')
      }
    ]
  },
  {
    type: 'image.meshy',
    label: L('Meshy Görsel', 'Meshy Image', 'Meshy 图像'),
    category: 'image',
    description: L('Meshy text-to-image ile konsept/referans görsel üretir.', 'Generates a concept/reference image with Meshy text-to-image.', '使用 Meshy 文生图生成概念图或参考图像。'),
    inputs: [{ id: 'prompt', label: L('Prompt', 'Prompt', '提示词'), type: 'prompt' }],
    outputs: [{ id: 'image', label: L('Görsel', 'Image', '图像'), type: 'image' }],
    params: [
      {
        id: 'ai_model',
        label: L('Model', 'Model', '模型'),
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
        label: L('En-boy', 'Aspect', '宽高比'),
        type: 'select',
        default: 'auto',
        options: opts(
          ['auto', L('Otomatik (asset boyutundan)', 'Automatic (from the asset size)', '自动（根据资产尺寸）')],
          ['1:1', '1:1'],
          ['4:3', '4:3'],
          ['3:4', '3:4'],
          ['16:9', '16:9'],
          ['9:16', '9:16']
        ),
        help: L(
          'Otomatik: 4 m × 3 m bir duvar 4:3, uzun bir dolap 3:4 çizilir; kare görselde nesne de kareleşiyordu.',
          'Automatic: a 4 m × 3 m wall is drawn 4:3, a tall cabinet 3:4; in a square image the object came out square too.',
          '自动：4 米 × 3 米的墙按 4:3 绘制，高柜按 3:4；在方形图像中，物体也会变成方形。'
        )
      },
      {
        id: 'multi_view',
        label: L('Çoklu açı', 'Multi-view', '多视图'),
        type: 'bool',
        default: false,
        help: L('Birden çok açıdan görsel üretir (3D için daha iyi)', 'Generates images from several angles (better for 3D)', '从多个角度生成图像（更适合 3D）')
      },
      { id: 'pose_mode', label: L('Poz', 'Pose', '姿势'), type: 'select', default: 'auto', options: POSE },
      { id: 'remove_background', label: L('Arka planı kaldır', 'Remove background', '移除背景'), type: 'bool', default: true }
    ]
  },
  {
    type: 'image.comfyui',
    label: L('ComfyUI Görsel', 'ComfyUI Image', 'ComfyUI 图像'),
    category: 'image',
    description: L(
      'Bilgisayarındaki ComfyUI ile (API formatı workflow) görsel/doku üretir. Ücretsiz, yerel. Görselden başka çıktılar için “ComfyUI İş Akışı” düğümünü kullanın.',
      'Generates images/textures with ComfyUI on your computer (API-format workflow). Free, local. For outputs other than images, use the “ComfyUI Workflow” node.',
      '使用本机的 ComfyUI 生成图像或纹理（需 API 格式工作流）。免费、本地运行。如需图像以外的输出，请使用“ComfyUI 工作流”节点。'
    ),
    inputs: [{ id: 'prompt', label: L('Prompt', 'Prompt', '提示词'), type: 'prompt' }],
    outputs: [{ id: 'image', label: L('Görsel', 'Image', '图像'), type: 'image' }],
    params: [
      {
        id: 'workflow',
        label: L('Workflow', 'Workflow', '工作流'),
        type: 'select',
        default: '',
        source: 'comfyWorkflow',
        help: L('Ayarlar → Yerel araçlar → ComfyUI → Workflow kitaplığı', 'Settings → Local tools → ComfyUI → Workflow library', '设置 → 本地工具 → ComfyUI → 工作流库')
      },
      {
        id: 'server',
        label: L('ComfyUI sunucusu', 'ComfyUI server', 'ComfyUI 服务器'),
        type: 'select',
        default: '',
        source: 'comfyServer',
        help: L(
          'Otomatik = açık, gerekli düğüm ve modelleri olan, kuyruğu en kısa sunucu',
          'Automatic = the server that is online, has the needed nodes and models, and has the shortest queue',
          '自动 = 选择在线、具备所需节点和模型且队列最短的服务器'
        )
      },
      { id: 'seed', label: L('Seed', 'Seed', '随机种子'), type: 'number', default: -1, help: L('-1 = rastgele', '-1 = random', '-1 = 随机') }
    ]
  },
  {
    type: 'comfy.workflow',
    label: L('ComfyUI İş Akışı', 'ComfyUI Workflow', 'ComfyUI 工作流'),
    category: 'comfy',
    description: L(
      'Herhangi bir ComfyUI workflow’unu çalıştırır ve çıktısını (görsel, 3D model, ses, animasyon) hatta verir. Yerel modeller ücretsizdir; Meshy, Tripo, Rodin, Hunyuan3D, ElevenLabs gibi partner düğümleri Comfy hesabı kredisiyle çalışır. Girişlerin gideceği düğümlerin başlığını AF:prompt, AF:image, AF:model, AF:audio, AF:seed yapın.',
      'Runs any ComfyUI workflow and passes its output (image, 3D model, audio, animation) into the pipeline. Local models are free; partner nodes such as Meshy, Tripo, Rodin, Hunyuan3D and ElevenLabs run on Comfy account credits. Title the nodes that should receive inputs AF:prompt, AF:image, AF:model, AF:audio, AF:seed.',
      '运行任意 ComfyUI 工作流，并将其输出（图像、3D 模型、音频、动画）送入管线。本地模型免费；Meshy、Tripo、Rodin、Hunyuan3D、ElevenLabs 等合作伙伴节点会消耗 Comfy 账号额度。把用于接收输入的节点标题设为 AF:prompt、AF:image、AF:model、AF:audio、AF:seed。'
    ),
    inputs: [
      { id: 'prompt', label: L('Prompt', 'Prompt', '提示词'), type: 'prompt', optional: true },
      { id: 'image', label: L('Görsel', 'Image', '图像'), type: 'image', optional: true },
      { id: 'model', label: L('Model', 'Model', '模型'), type: 'model', optional: true },
      { id: 'audio', label: L('Ses', 'Audio', '音频'), type: 'audio', optional: true }
    ],
    outputs: [
      { id: 'image', label: L('Görsel', 'Image', '图像'), type: 'image' },
      { id: 'model', label: L('Model', 'Model', '模型'), type: 'model' },
      { id: 'audio', label: L('Ses', 'Audio', '音频'), type: 'audio' },
      { id: 'anim', label: L('Animasyon', 'Animation', '动画'), type: 'anim' }
    ],
    params: [
      {
        id: 'workflow',
        label: L('Workflow', 'Workflow', '工作流'),
        type: 'select',
        default: '',
        source: 'comfyWorkflow',
        help: L(
          'Ayarlar → Yerel araçlar → ComfyUI → Workflow kitaplığına ekleyin (ComfyUI → Workflow → Export (API))',
          'Add it under Settings → Local tools → ComfyUI → Workflow library (ComfyUI → Workflow → Export (API))',
          '请在“设置 → 本地工具 → ComfyUI → 工作流库”中添加（ComfyUI → Workflow → Export (API)）。'
        )
      },
      {
        id: 'server',
        label: L('ComfyUI sunucusu', 'ComfyUI server', 'ComfyUI 服务器'),
        type: 'select',
        default: '',
        source: 'comfyServer',
        help: L(
          'Otomatik = açık, gerekli düğüm ve modelleri olan, kuyruğu en kısa sunucu. Örn. 3D’yi bir bilgisayarda, sesi diğerinde üretin.',
          'Automatic = the server that is online, has the needed nodes and models, and has the shortest queue. E.g. generate 3D on one computer and audio on another.',
          '自动 = 选择在线、具备所需节点和模型且队列最短的服务器。例如在一台电脑上生成 3D，在另一台电脑上生成音频。'
        )
      },
      { id: 'text', label: L('Metin (prompt bağlı değilse)', 'Text (if no prompt is connected)', '文本（未连接提示词时）'), type: 'textarea', default: '' },
      { id: 'seed', label: L('Seed', 'Seed', '随机种子'), type: 'number', default: -1, help: L('-1 = her çalıştırmada yeni', '-1 = new on every run', '-1 = 每次运行都使用新种子') },
      {
        id: 'seconds',
        label: L('Süre (sn, ses/animasyon)', 'Duration (s, audio/animation)', '时长（秒，音频/动画）'),
        type: 'number',
        default: 0,
        help: L('0 = prompttaki süre ya da workflow’daki değer', '0 = duration from the prompt or the workflow’s value', '0 = 使用提示词或工作流中指定的时长')
      },
      { id: 'timeout', label: L('Zaman aşımı (dk)', 'Timeout (min)', '超时（分钟）'), type: 'number', default: 30 }
    ]
  },
  {
    type: 'image.openai',
    label: L('OpenAI Uyumlu Görsel', 'OpenAI-Compatible Image', 'OpenAI 兼容图像'),
    category: 'image',
    description: L(
      'OpenAI uyumlu bir görsel ucuyla (/images/generations; görsel bağlıysa /images/edits) görsel üretir: OpenAI gpt-image, LocalAI, LiteLLM, Together, Fireworks … Sağlayıcıyı Ayarlar → Yapay zeka modelleri’nden ekleyin.',
      'Generates images with an OpenAI-compatible image endpoint (/images/generations; /images/edits when an image is connected): OpenAI gpt-image, LocalAI, LiteLLM, Together, Fireworks … Add the provider under Settings → AI models.',
      '通过兼容 OpenAI 的图像接口（/images/generations；连接输入图像时使用 /images/edits）生成图像：OpenAI gpt-image、LocalAI、LiteLLM、Together、Fireworks……请在“设置 → AI 模型”中添加服务商。'
    ),
    inputs: [
      { id: 'prompt', label: L('Prompt', 'Prompt', '提示词'), type: 'prompt' },
      { id: 'image', label: L('Kaynak görsel (düzenleme)', 'Source image (edit)', '源图像（编辑）'), type: 'image', optional: true }
    ],
    outputs: [{ id: 'image', label: L('Görsel', 'Image', '图像'), type: 'image' }],
    params: [
      { id: 'provider', label: L('Sağlayıcı', 'Provider', '服务商'), type: 'select', default: '', source: 'openaiProvider' },
      {
        id: 'model',
        label: L('Model', 'Model', '模型'),
        type: 'text',
        default: 'gpt-image-1',
        help: L(
          'Sunucudaki görsel modelinin adı (ör. gpt-image-1, dall-e-3, flux-schnell, stablediffusion)',
          'Name of the image model on the server (e.g. gpt-image-1, dall-e-3, flux-schnell, stablediffusion)',
          '服务器上的图像模型名称（例如 gpt-image-1、dall-e-3、flux-schnell、stablediffusion）'
        )
      },
      {
        id: 'size',
        label: L('Boyut', 'Size', '尺寸'),
        type: 'select',
        default: '',
        options: opts(
          ['', L('Sunucunun varsayılanı', 'Server default', '服务器默认值')],
          ['1024x1024', '1024×1024'],
          ['1536x1024', L('1536×1024 (yatay)', '1536×1024 (landscape)', '1536×1024（横向）')],
          ['1024x1536', L('1024×1536 (dikey)', '1024×1536 (portrait)', '1024×1536（纵向）')],
          ['512x512', '512×512']
        )
      },
      {
        id: 'quality',
        label: L('Kalite', 'Quality', '质量'),
        type: 'select',
        default: '',
        options: opts(
          ['', L('Sunucunun varsayılanı', 'Server default', '服务器默认值')],
          ['low', L('Düşük', 'Low', '低')],
          ['medium', L('Orta', 'Medium', '中')],
          ['high', L('Yüksek', 'High', '高')],
          ['standard', 'standard (dall-e-3)'],
          ['hd', 'hd (dall-e-3)']
        )
      },
      { id: 'n', label: L('Adet', 'Count', '数量'), type: 'number', default: 1 }
    ]
  },
  {
    type: 'audio.speech',
    label: L('Ses Satırı (TTS)', 'Voice Line (TTS)', '语音台词（TTS）'),
    category: 'audio',
    description: L(
      'Metni OpenAI uyumlu bir konuşma ucuyla (/audio/speech) seslendirir: OpenAI TTS, Kokoro-FastAPI, openedai-speech, LocalAI, Chatterbox … Prompt Motoru “Ses Satırı” hedefiyle karakterin repliğini yazabilir.',
      'Voices text with an OpenAI-compatible speech endpoint (/audio/speech): OpenAI TTS, Kokoro-FastAPI, openedai-speech, LocalAI, Chatterbox … The Prompt Engine can write the character’s line with the “Voice Line” target.',
      '使用兼容 OpenAI 的语音端点（/audio/speech）朗读文本：OpenAI TTS、Kokoro-FastAPI、openedai-speech、LocalAI、Chatterbox……提示词引擎也可以用“语音台词”目标编写角色台词。'
    ),
    inputs: [{ id: 'prompt', label: L('Replik', 'Line', '台词'), type: 'prompt', optional: true }],
    outputs: [{ id: 'audio', label: L('Ses', 'Audio', '音频'), type: 'audio' }],
    params: [
      { id: 'provider', label: L('Sağlayıcı', 'Provider', '服务商'), type: 'select', default: '', source: 'openaiProvider' },
      {
        id: 'model',
        label: L('Model', 'Model', '模型'),
        type: 'text',
        default: 'gpt-4o-mini-tts',
        help: L('ör. gpt-4o-mini-tts, tts-1, kokoro', 'e.g. gpt-4o-mini-tts, tts-1, kokoro', '例如 gpt-4o-mini-tts、tts-1、kokoro')
      },
      {
        id: 'voice',
        label: L('Ses', 'Voice', '音色'),
        type: 'text',
        default: 'alloy',
        help: L('Sunucudaki ses adı (ör. alloy, nova, af_bella)', 'Voice name on the server (e.g. alloy, nova, af_bella)', '服务器上的音色名称（例如 alloy、nova、af_bella）')
      },
      { id: 'text', label: L('Metin (replik bağlı değilse)', 'Text (if no line is connected)', '文本（未连接台词时）'), type: 'textarea', default: '' },
      {
        id: 'instructions',
        label: L('Söyleyiş talimatı', 'Delivery instruction', '语气指导'),
        type: 'textarea',
        default: '',
        help: L('Destekleyen modeller için: “yorgun, fısıltıyla” gibi', 'For models that support it: e.g. “tired, whispering”', '支持的模型可填写，例如“疲惫、低语”')
      },
      { id: 'format', label: L('Biçim', 'Format', '格式'), type: 'select', default: 'wav', options: opts(['wav', 'WAV'], ['mp3', 'MP3'], ['flac', 'FLAC'], ['opus', 'Opus']) },
      { id: 'speed', label: L('Hız', 'Speed', '速度'), type: 'number', default: 1, help: '0.25 – 4' },
      {
        id: 'use_cast',
        label: L('Ses kadrosunu kullan', 'Use the voice cast', '使用配音阵容'),
        type: 'bool',
        default: true,
        help: L(
          'Karakterin Proje Kitabı’nda sabit sesi varsa “Ses” alanının yerine o kullanılır',
          'If the character has a fixed voice in the Project Bible, it is used instead of the “Voice” field',
          '如果角色在项目设定集中设有固定音色，则改用该音色，不再使用“音色”字段。'
        )
      }
    ]
  },
  {
    type: 'http.request',
    label: L('HTTP İsteği', 'HTTP Request', 'HTTP 请求'),
    category: 'custom',
    description: L(
      'Standart API’si olmayan herhangi bir projeyi bağlar (kendi 3D/ses/hareket sunucunuz, iş kimliği dönen bulut API’leri). İsteği şablonla kurun: {{PROMPT}}, {{NEGATIVE}}, {{SEED}}, {{SECONDS}}, {{ASSET}}, {{IMAGE_B64}}, {{IMAGE_DATA_URI}}, {{AUDIO_B64}}, {{MODEL_B64}}. Sonucu yanıttaki yoldan (ör. data.0.url) ya da yanıtın kendisinden alır.',
      'Connects any project without a standard API (your own 3D/audio/motion server, cloud APIs that return a job ID). Build the request with a template: {{PROMPT}}, {{NEGATIVE}}, {{SEED}}, {{SECONDS}}, {{ASSET}}, {{IMAGE_B64}}, {{IMAGE_DATA_URI}}, {{AUDIO_B64}}, {{MODEL_B64}}. Takes the result from a path in the response (e.g. data.0.url) or the response itself.',
      '连接没有标准 API 的任意项目，例如自建 3D、音频、动作服务或返回任务 ID 的云 API。请求模板支持 {{PROMPT}}、{{NEGATIVE}}、{{SEED}}、{{SECONDS}}、{{ASSET}}、{{IMAGE_B64}}、{{IMAGE_DATA_URI}}、{{AUDIO_B64}}、{{MODEL_B64}}。可从响应中的指定路径（例如 data.0.url）取结果，也可直接使用完整响应。'
    ),
    inputs: [
      { id: 'prompt', label: L('Prompt', 'Prompt', '提示词'), type: 'prompt', optional: true },
      { id: 'image', label: L('Görsel', 'Image', '图像'), type: 'image', optional: true },
      { id: 'model', label: L('Model', 'Model', '模型'), type: 'model', optional: true },
      { id: 'audio', label: L('Ses', 'Audio', '音频'), type: 'audio', optional: true }
    ],
    outputs: [
      { id: 'image', label: L('Görsel', 'Image', '图像'), type: 'image' },
      { id: 'model', label: L('Model', 'Model', '模型'), type: 'model' },
      { id: 'audio', label: L('Ses', 'Audio', '音频'), type: 'audio' },
      { id: 'anim', label: L('Animasyon', 'Animation', '动画'), type: 'anim' }
    ],
    params: [
      {
        id: 'output',
        label: L('Çıktı türü', 'Output type', '输出类型'),
        type: 'select',
        default: 'model',
        options: opts(
          ['image', L('Görsel', 'Image', '图像')],
          ['model', '3D model'],
          ['audio', L('Ses', 'Audio', '音频')],
          ['anim', L('Animasyon (BVH/FBX)', 'Animation (BVH/FBX)', '动画（BVH/FBX）')]
        )
      },
      { id: 'method', label: L('Yöntem', 'Method', '方法'), type: 'select', default: 'POST', options: opts(['POST', 'POST'], ['GET', 'GET']) },
      {
        id: 'url',
        label: L('Adres', 'Address', '地址'),
        type: 'text',
        default: 'http://127.0.0.1:7860/generate',
        help: L('{{PROMPT}} gibi yer tutucular kullanılabilir', 'Placeholders like {{PROMPT}} can be used', '可以使用 {{PROMPT}} 这类占位符')
      },
      {
        id: 'auth',
        label: L('Kimlik (anahtar)', 'Credentials (key)', '凭据（密钥）'),
        type: 'select',
        default: '',
        source: 'openaiProvider',
        help: L(
          'Anahtarı bu sağlayıcıdan alıp Authorization: Bearer olarak gönderir; anahtar projeye yazılmaz',
          'Takes the key from this provider and sends it as Authorization: Bearer; the key is not written into the project',
          '使用该服务商的密钥，并以 Authorization: Bearer 形式发送；密钥不会写入项目。'
        )
      },
      {
        id: 'headers',
        label: L('Başlıklar', 'Headers', '请求头'),
        type: 'textarea',
        default: '',
        help: L(
          'Her satıra “Ad: değer”. Anahtar yazmayın; “Kimlik” alanını kullanın',
          'One “Name: value” per line. Do not write keys here; use the “Credentials” field',
          '每行一个“名称: 值”。不要在此填写密钥，请使用“凭据”字段。'
        )
      },
      {
        id: 'body_type',
        label: L('Gövde', 'Body', '请求体'),
        type: 'select',
        default: 'json',
        options: opts(
          ['json', L('JSON şablonu', 'JSON template', 'JSON 模板')],
          ['multipart', L('Çok parçalı (dosya yükleme)', 'Multipart (file upload)', 'Multipart 表单（文件上传）')],
          ['none', L('Yok', 'None', '无')]
        )
      },
      {
        id: 'body',
        label: L('Gövde şablonu', 'Body template', '请求体模板'),
        type: 'textarea',
        default: '{\n  "prompt": "{{PROMPT}}",\n  "seed": {{SEED}}\n}',
        help: L(
          'JSON: metin yer tutucularını tırnak içine yazın. Çok parçalı: her satıra alan=değer; dosya için alan=@image / @model / @audio',
          'JSON: put text placeholders in quotes. Multipart: one field=value per line; for files field=@image / @model / @audio',
          'JSON：文本占位符需加引号。Multipart：每行一个“字段=值”；文件字段写成 field=@image / field=@model / field=@audio'
        )
      },
      {
        id: 'result_path',
        label: L('Sonuç yolu', 'Result path', '结果路径'),
        type: 'text',
        default: '',
        help: L(
          'Boş = yanıtın kendisi dosya. Ör. data.0.url, output.mesh, images.*.url (adres, data: ya da base64)',
          'Empty = the response itself is the file. E.g. data.0.url, output.mesh, images.*.url (URL, data: or base64)',
          '留空 = 响应本身即为文件。例如 data.0.url、output.mesh、images.*.url（URL、data: 或 base64）'
        )
      },
      {
        id: 'id_path',
        label: L('İş kimliği yolu (async)', 'Job ID path (async)', '任务 ID 路径（异步）'),
        type: 'text',
        default: '',
        help: L('Uç hemen bir iş kimliği dönüyorsa, ör. id', 'If the endpoint returns a job ID right away, e.g. id', '如果接口立即返回任务 ID，例如 id')
      },
      {
        id: 'poll_url',
        label: L('Durum sorgu adresi', 'Status poll URL', '状态查询 URL'),
        type: 'text',
        default: '',
        help: L(
          'ör. https://api.ornek.com/v1/jobs/{{ID}}; sonuç yolu bu yanıta uygulanır',
          'e.g. https://api.example.com/v1/jobs/{{ID}}; the result path is applied to this response',
          '例如 https://api.example.com/v1/jobs/{{ID}}；结果路径会应用到该地址返回的响应上。'
        )
      },
      { id: 'status_path', label: L('Durum yolu', 'Status path', '状态路径'), type: 'text', default: 'status' },
      {
        id: 'done_values',
        label: L('Bitti değerleri', 'Done values', '完成值'),
        type: 'text',
        default: '',
        help: L('Virgülle; boş = succeeded, completed, done …', 'Comma-separated; empty = succeeded, completed, done …', '逗号分隔；留空 = 默认视为 succeeded、completed、done 等')
      },
      { id: 'seed', label: L('Seed', 'Seed', '随机种子'), type: 'number', default: -1, help: L('-1 = her çalıştırmada yeni', '-1 = new on every run', '-1 = 每次运行都使用新种子') },
      { id: 'timeout', label: L('Zaman aşımı (dk)', 'Timeout (min)', '超时（分钟）'), type: 'number', default: 30 }
    ]
  },
  {
    type: 'gradio.app',
    label: L('Gradio Uygulaması', 'Gradio App', 'Gradio 应用'),
    category: 'custom',
    description: L(
      'Herhangi bir Gradio uygulamasını çalıştırır: git deposundan kurduğun özel arka uç, Pinokio’nun açtığı bir uygulama, ağdaki başka bir bilgisayar ya da Hugging Face Space. Girişler (prompt, görsel, model, ses, seed, süre) uygulamanın alanlarına kendiliğinden eşlenir; çıktıdaki görsel / 3D model / ses sonraki düğümlere geçer.',
      'Runs any Gradio app: a custom backend you installed from a git repository, an app opened by Pinokio, another computer on the network or a Hugging Face Space. Inputs (prompt, image, model, audio, seed, duration) are matched to the app’s fields automatically; the image / 3D model / audio in the output passes to the next nodes.',
      '运行任意 Gradio 应用：你从 git 仓库安装的自定义后端、Pinokio 启动的应用、网络上的另一台电脑，或 Hugging Face Space。输入（提示词、图像、模型、音频、随机种子、时长）会自动匹配到应用的字段；输出中的图像、3D 模型或音频会传给后续节点。'
    ),
    inputs: [
      { id: 'prompt', label: L('Prompt', 'Prompt', '提示词'), type: 'prompt', optional: true },
      { id: 'image', label: L('Görsel', 'Image', '图像'), type: 'image', optional: true },
      { id: 'model', label: L('Model', 'Model', '模型'), type: 'model', optional: true },
      { id: 'audio', label: L('Ses', 'Audio', '音频'), type: 'audio', optional: true }
    ],
    outputs: [
      { id: 'image', label: L('Görsel', 'Image', '图像'), type: 'image' },
      { id: 'model', label: L('Model', 'Model', '模型'), type: 'model' },
      { id: 'audio', label: L('Ses', 'Audio', '音频'), type: 'audio' }
    ],
    params: [
      {
        id: 'backend',
        label: L('Uygulama', 'App', '应用'),
        type: 'select',
        default: '',
        source: 'backend',
        help: L(
          'Özel arka uç seçilirse gerekince kendiliğinden başlatılır. Boş = aşağıdaki adres',
          'If a custom backend is selected, it starts by itself when needed. Empty = the address below',
          '如果选择了自定义后端，需要时会自动启动。留空 = 使用下方地址。'
        )
      },
      {
        id: 'url',
        label: L('Adres (arka uç seçilmediyse)', 'Address (if no backend is selected)', '地址（未选择后端时）'),
        type: 'text',
        default: '',
        help: L(
          'ör. http://127.0.0.1:7860 ya da https://kullanici-uygulama.hf.space',
          'e.g. http://127.0.0.1:7860 or https://user-app.hf.space',
          '例如 http://127.0.0.1:7860 或 https://user-app.hf.space'
        )
      },
      {
        id: 'endpoint',
        label: L('Uç nokta', 'Endpoint', '端点'),
        type: 'text',
        default: '',
        help: L(
          'Boş = ilki. Ayarlar → Yerel araçlar → Özel arka uçlar → “Uç noktaları göster” ile görün (ör. /predict)',
          'Empty = the first one. See them under Settings → Local tools → Custom backends → “Show endpoints” (e.g. /predict)',
          '留空时使用第一个端点。请在“设置 → 本地工具 → 自定义后端与 Gradio 应用”中点击“显示端点”查看，例如 /predict。'
        )
      },
      { id: 'text', label: L('Metin (prompt bağlı değilse)', 'Text (if no prompt is connected)', '文本（未连接提示词时）'), type: 'textarea', default: '' },
      {
        id: 'values',
        label: L('Sabit değerler (JSON)', 'Fixed values (JSON)', '固定值（JSON）'),
        type: 'textarea',
        default: '',
        help: L(
          'Parametre adı ya da etiketi → değer, ör. {"steps": 30, "guidance_scale": 7}',
          'Parameter name or label → value, e.g. {"steps": 30, "guidance_scale": 7}',
          '参数名或标签 → 值，例如 {"steps": 30, "guidance_scale": 7}'
        )
      },
      { id: 'seed', label: L('Seed', 'Seed', '随机种子'), type: 'number', default: -1, help: L('-1 = rastgele', '-1 = random', '-1 = 随机') },
      {
        id: 'seconds',
        label: L('Süre (sn, ses)', 'Duration (s, audio)', '时长（秒，音频）'),
        type: 'number',
        default: 0,
        help: L('0 = prompttaki süre ya da uygulamanın varsayılanı', '0 = duration from the prompt or the app’s default', '0 = 使用提示词中的时长或应用的默认值')
      },
      { id: 'timeout', label: L('Zaman aşımı (dk)', 'Timeout (min)', '超时（分钟）'), type: 'number', default: 30 }
    ]
  },
  {
    type: 'agent.task',
    label: L('Ajan Görevi', 'Agent Task', '智能体任务'),
    category: 'agent',
    description: L(
      'Seçtiğin yapay zekâ (Claude, OpenAI uyumlu bir model, Claude Code ya da Codex) bu adımı kendi başına yapar: bağladığın araçları (Blender MCP, Unreal MCP, terminal…) kullanır, dosyaları bu düğümün klasörüne bırakır. Model / görsel / ses olarak sonraki düğümlere geçer. Kalite kontrol geri bildirimi bu düğüme gelir.',
      'The AI you pick (Claude, an OpenAI-compatible model, Claude Code or Codex) does this step on its own: it uses the tools you connect (Blender MCP, Unreal MCP, terminal…) and leaves files in this node’s folder. They pass to the next nodes as model / image / audio. Quality check feedback comes back to this node.',
      '你选择的 AI（Claude、兼容 OpenAI 的模型、Claude Code 或 Codex）会自行完成这一步：使用你连接的工具（Blender MCP、Unreal MCP、终端……），并把文件保存到该节点的文件夹中，再作为模型、图像或音频传给后续节点。质量检查的反馈会回到该节点。'
    ),
    inputs: [
      { id: 'asset', label: L('Asset', 'Asset', '资产'), type: 'asset', optional: true },
      { id: 'prompt', label: L('Prompt', 'Prompt', '提示词'), type: 'prompt', optional: true },
      { id: 'image', label: L('Görsel', 'Image', '图像'), type: 'image', optional: true },
      { id: 'model', label: L('Model', 'Model', '模型'), type: 'model', optional: true },
      { id: 'audio', label: L('Ses', 'Audio', '音频'), type: 'audio', optional: true }
    ],
    outputs: [
      { id: 'model', label: L('Model', 'Model', '模型'), type: 'model' },
      { id: 'image', label: L('Görsel', 'Image', '图像'), type: 'image' },
      { id: 'audio', label: L('Ses', 'Audio', '音频'), type: 'audio' }
    ],
    params: [
      {
        id: 'engine',
        label: L('Motor', 'Engine', '引擎'),
        type: 'select',
        default: 'api',
        options: opts(
          ['api', L('API (Ayarlar’daki LLM)', 'API (the LLM in Settings)', 'API（使用设置中的 LLM）')],
          ['claude-code', L('Claude Code (aboneliğinle)', 'Claude Code (your subscription)', 'Claude Code（使用你的订阅）')],
          ['codex', L('Codex CLI (aboneliğinle)', 'Codex CLI (your subscription)', 'Codex CLI（使用你的订阅）')]
        ),
        help: L(
          'API: Ayarlar → Yapay zeka modelleri’ndeki sağlayıcı. Claude Code / Codex: bilgisayarında kurulu, giriş yapılmış CLI',
          'API: the provider in Settings → AI models. Claude Code / Codex: the CLI installed and signed in on your computer',
          'API 使用“设置 → AI 模型”中配置的服务商。Claude Code / Codex 使用已在本机安装并登录的 CLI。'
        )
      },
      {
        id: 'provider',
        label: L('LLM (API motoru)', 'LLM (API engine)', 'LLM（API 引擎）'),
        type: 'select',
        default: '',
        source: 'llm',
        help: L('Boş = Yapımcı asistanının modeli', 'Empty = the Producer assistant’s model', '留空 = 使用制作人助手的模型')
      },
      {
        id: 'mcp',
        label: L('Araçlar (MCP)', 'Tools (MCP)', '工具（MCP）'),
        type: 'select',
        default: '',
        source: 'mcp',
        help: L(
          'Ayarlar → MCP ve dış araçlar’da eklediğin sunucular. Bu düğümde onay sormadan çalışırlar; bu yüzden ilk çalıştırmada bu bilgisayarda bu proje için bir kez izin istenir (görev ya da araçlar değişirse yeniden)',
          'Servers you added under Settings → MCP and external tools. In this node they run without asking for approval, so the first run asks once for permission on this computer for this project (again if the task or tools change)',
          '你在“设置 → MCP 与外部工具”中添加的服务器。它们在该节点中运行时会直接执行，不再逐一询问，因此首次运行时会针对当前项目在本机请求一次授权（任务或工具发生变化时会再次询问）。'
        )
      },
      {
        id: 'shell',
        label: L('Terminal kullanabilsin', 'Allow terminal', '允许终端'),
        type: 'bool',
        default: false,
        help: L(
          'Komut çalıştırabilir (blender --background, ffmpeg, python…). Yalnızca güvendiğin görevlerde aç; ilk çalıştırmada bir kez izin istenir',
          'Can run commands (blender --background, ffmpeg, python…). Only turn on for tasks you trust; the first run asks once for permission',
          '允许运行命令（blender --background、ffmpeg、python……）。请仅在你信任的任务中开启；首次运行时会请求一次授权。'
        )
      },
      {
        id: 'skill',
        label: L('Ön kontrol (beceri)', 'Pre-check (skill)', '预检（技能）'),
        type: 'select',
        default: '',
        options: opts(['', L('Yok', 'None', '无')], ['asset-intake', L('Asset brief denetimi', 'Asset brief check', '资产需求简报检查')]),
        help: L(
          'Ajan başlamadan asset’in tanımını Proje Kitabı ile denetler (küçük bir yapay zekâ isteği). Üretimi engelleyen bir eksik varsa ajan hiç çalışmaz ve neyin eksik olduğu söylenir; yoksa bütçe, stil ve önerilen değerler göreve eklenir',
          'Checks the asset’s description against the Project Bible before the agent starts (one small AI request). If something blocks production the agent does not run and you are told what is missing; otherwise the budget, style and suggested values are added to the task',
          '在智能体开始前，对照项目设定集检查资产描述（一次小型 AI 请求）。如果有会阻碍生成的缺项，智能体不会运行，并会告知缺少什么；否则会把预算、风格和建议值添加到任务中。'
        )
      },
      {
        id: 'task',
        label: L('Görev', 'Task', '任务'),
        type: 'textarea',
        default: '',
        help: L(
          'Ne yapsın? Ör. "Blender’da asset’in low-poly modelini kur, tekerlekleri ayrı obje yap, GLB olarak kaydet". {asset} = asset adı',
          'What should it do? E.g. "Build a low-poly model of the asset in Blender, make the wheels separate objects, save as GLB". {asset} = asset name',
          '它应该做什么？例如“在 Blender 中搭建该资产的低多边形模型，把轮子做成独立对象，保存为 GLB”。{asset} = 资产名称。'
        )
      },
      {
        id: 'expect',
        label: L('Beklenen çıktı', 'Expected output', '预期输出'),
        type: 'select',
        default: 'model',
        options: opts(['model', '3D model'], ['image', L('Görsel', 'Image', '图像')], ['audio', L('Ses', 'Audio', '音频')], ['any', L('Ne üretirse', 'Whatever it makes', '不限')])
      },
      {
        id: 'cli_model',
        label: L('CLI modeli', 'CLI model', 'CLI 模型'),
        type: 'text',
        default: '',
        help: L('Claude Code / Codex için; boş = CLI varsayılanı', 'For Claude Code / Codex; empty = CLI default', '用于 Claude Code / Codex；留空使用 CLI 默认值')
      },
      { id: 'max_rounds', label: L('En fazla tur (API)', 'Max turns (API)', '最大轮次（API）'), type: 'number', default: 40 },
      { id: 'timeout', label: L('Zaman aşımı (dk)', 'Timeout (min)', '超时（分钟）'), type: 'number', default: 30 }
    ]
  },
  {
    type: 'model.meshy.text3d',
    label: L('Meshy Metin→3D', 'Meshy Text→3D', 'Meshy 文本→3D'),
    category: '3d',
    description: L(
      'Prompttan 3D model üretir (önizleme + isteğe bağlı doku/refine).',
      'Generates a 3D model from a prompt (preview + optional texture/refine).',
      '根据提示词生成 3D 模型（预览 + 可选纹理/细化）。'
    ),
    inputs: [{ id: 'prompt', label: L('Prompt', 'Prompt', '提示词'), type: 'prompt' }],
    outputs: [{ id: 'model', label: L('Model', 'Model', '模型'), type: 'model' }],
    params: [
      { id: 'ai_model', label: L('Model', 'Model', '模型'), type: 'select', default: 'latest', options: MESHY_3D_MODELS },
      { id: 'refine', label: L('Doku üret (refine)', 'Generate texture (refine)', '生成纹理（细化）'), type: 'bool', default: true },
      { id: 'enable_pbr', label: L('PBR haritaları', 'PBR maps', 'PBR 贴图'), type: 'bool', default: true },
      { id: 'texture_resolution', label: L('Doku çözünürlüğü', 'Texture resolution', '纹理分辨率'), type: 'select', default: '2k', options: TEX_RES },
      { id: 'should_remesh', label: L('Remesh (poly kontrolü)', 'Remesh (poly control)', 'Remesh（面数控制）'), type: 'bool', default: true },
      { id: 'target_polycount', label: L('Hedef poligon', 'Target polygons', '目标多边形'), type: 'number', default: 0, help: BUDGET_HELP },
      { id: 'pose_mode', label: L('Poz', 'Pose', '姿势'), type: 'select', default: 'auto', options: POSE }
    ]
  },
  {
    type: 'model.meshy.image3d',
    label: L('Meshy Görsel→3D', 'Meshy Image→3D', 'Meshy 图像→3D'),
    category: '3d',
    description: L('Görselden (tek veya çoklu açı) 3D model üretir.', 'Generates a 3D model from images (single or multi-view).', '根据图像生成 3D 模型（单张或多视图）。'),
    inputs: [
      { id: 'image', label: L('Görsel', 'Image', '图像'), type: 'image' },
      { id: 'prompt', label: L('Doku promptu', 'Texture prompt', '纹理提示词'), type: 'prompt', optional: true }
    ],
    outputs: [{ id: 'model', label: L('Model', 'Model', '模型'), type: 'model' }],
    params: [
      { id: 'ai_model', label: L('Model', 'Model', '模型'), type: 'select', default: 'latest', options: MESHY_3D_MODELS },
      { id: 'should_texture', label: L('Doku üret', 'Generate texture', '生成纹理'), type: 'bool', default: true },
      { id: 'enable_pbr', label: L('PBR haritaları', 'PBR maps', 'PBR 贴图'), type: 'bool', default: true },
      { id: 'texture_resolution', label: L('Doku çözünürlüğü', 'Texture resolution', '纹理分辨率'), type: 'select', default: '2k', options: TEX_RES },
      { id: 'should_remesh', label: L('Remesh (poly kontrolü)', 'Remesh (poly control)', 'Remesh（面数控制）'), type: 'bool', default: true },
      { id: 'target_polycount', label: L('Hedef poligon', 'Target polygons', '目标多边形'), type: 'number', default: 0, help: BUDGET_HELP },
      { id: 'pose_mode', label: L('Poz', 'Pose', '姿势'), type: 'select', default: 'auto', options: POSE }
    ]
  },
  {
    type: 'model.meshy.retexture',
    label: L('Meshy Yeniden Doku', 'Meshy Retexture', 'Meshy 重绘纹理'),
    category: '3d',
    description: L('Var olan modele prompt ile yeni doku giydirir.', 'Gives an existing model a new texture from a prompt.', '根据提示词为已有模型应用新纹理。'),
    inputs: [
      { id: 'model', label: L('Model', 'Model', '模型'), type: 'model' },
      { id: 'prompt', label: L('Doku promptu', 'Texture prompt', '纹理提示词'), type: 'prompt' }
    ],
    outputs: [{ id: 'model', label: L('Model', 'Model', '模型'), type: 'model' }],
    params: [
      {
        id: 'ai_model',
        label: L('Model', 'Model', '模型'),
        type: 'select',
        default: 'latest',
        options: opts(['latest', L('En güncel', 'Latest', '最新')], ['meshy-6', 'Meshy 6'], ['meshy-6-lite', 'Meshy 6 Lite'])
      },
      { id: 'enable_original_uv', label: L('Orijinal UV koru', 'Keep original UVs', '保留原始 UV'), type: 'bool', default: true },
      { id: 'enable_pbr', label: L('PBR haritaları', 'PBR maps', 'PBR 贴图'), type: 'bool', default: true },
      { id: 'texture_resolution', label: L('Doku çözünürlüğü', 'Texture resolution', '纹理分辨率'), type: 'select', default: '2k', options: TEX_RES }
    ]
  },
  {
    type: 'model.meshy.remesh',
    label: L('Meshy Remesh', 'Meshy Remesh', 'Meshy 网格重构'),
    category: '3d',
    description: L(
      'Poligon bütçesine indirir / topolojiyi düzenler (LOD için de kullanılır).',
      'Reduces to the polygon budget / cleans up topology (also used for LODs).',
      '按多边形预算减面 / 整理拓扑（也可用于 LOD）。'
    ),
    inputs: [{ id: 'model', label: L('Model', 'Model', '模型'), type: 'model' }],
    outputs: [{ id: 'model', label: L('Model', 'Model', '模型'), type: 'model' }],
    params: [
      { id: 'topology', label: L('Topoloji', 'Topology', '拓扑'), type: 'select', default: 'triangle', options: opts(['triangle', L('Üçgen', 'Triangle', '三角形')], ['quad', 'Quad']) },
      { id: 'target_polycount', label: L('Hedef poligon', 'Target polygons', '目标多边形'), type: 'number', default: 0, help: BUDGET_HELP }
    ]
  },
  {
    type: 'model.meshy.rig',
    label: L('Meshy Rig', 'Meshy Rig', 'Meshy 绑定'),
    category: '3d',
    description: L(
      'Dokulu insansı (iki ayaklı) modeli rigler; yürüme/koşma animasyonu da verir.',
      'Rigs a textured humanoid (biped) model; also gives walk/run animations.',
      '为带纹理的人形（双足）模型绑定骨骼，还会生成行走/跑步动画。'
    ),
    inputs: [{ id: 'model', label: L('Model', 'Model', '模型'), type: 'model' }],
    outputs: [{ id: 'model', label: L('Riglenmiş model', 'Rigged model', '已绑定模型'), type: 'model' }],
    params: [{ id: 'height_meters', label: L('Boy (m)', 'Height (m)', '高度（m）'), type: 'number', default: 0, help: L('0 = asset boyutundan', '0 = from the asset size', '0 = 根据资产尺寸') }]
  },
  {
    type: 'blender.process',
    label: L('Blender Temizlik', 'Blender Cleanup', 'Blender 清理'),
    category: 'process',
    description: L(
      'Blender arka planda: ölçeği asset boyutuna oturtur, pivotu tabana alır, bütçeye göre azaltır, isimlendirir, FBX çıkarır ve kalite kontrol için önizleme render eder.',
      'Blender in the background: fits the scale to the asset size, moves the pivot to the base, reduces to budget, names, exports FBX and renders previews for the quality check.',
      '在后台运行 Blender：按资产尺寸调整缩放，把轴心移到底部，按预算减面，重命名物体，导出 FBX，并渲染用于质量检查的预览图。'
    ),
    inputs: [{ id: 'model', label: L('Model', 'Model', '模型'), type: 'model' }],
    outputs: [{ id: 'model', label: L('Model', 'Model', '模型'), type: 'model' }],
    params: [
      { id: 'format', label: L('Çıktı formatı', 'Output format', '输出格式'), type: 'select', default: 'fbx', options: opts(['fbx', 'FBX'], ['glb', 'GLB']) },
      { id: 'fit_size', label: L('Boyuta ölçekle', 'Scale to size', '按尺寸缩放'), type: 'bool', default: true },
      { id: 'decimate', label: L('Bütçeye indir', 'Reduce to budget', '减面至预算'), type: 'bool', default: true },
      {
        id: 'origin',
        label: L('Pivot', 'Pivot', '轴心'),
        type: 'select',
        default: 'bottom',
        options: opts(['bottom', L('Taban ortası', 'Bottom center', '底部中心')], ['center', L('Merkez', 'Center', '中心')], ['keep', L('Değiştirme', 'Keep', '保留')])
      },
      { id: 'preview', label: L('Önizleme render', 'Preview render', '渲染预览'), type: 'bool', default: true },
      {
        id: 'skeleton',
        label: L('İskelet standardı', 'Skeleton standard', '骨骼标准'),
        type: 'select',
        default: 'none',
        options: opts(['none', L('Değiştirme', 'Keep', '保留')], ['manny', L('UE5 Manny/Quinn adları', 'UE5 Manny/Quinn names', 'UE5 Manny/Quinn 名称')]),
        help: L(
          'Rigli karakterlerde kemik adlarını Manny standardına çevirir; IK Rig ve retarget otomatik eşleşir',
          'Renames bones on rigged characters to the Manny standard; IK Rig and retargeting match automatically',
          '将已绑定角色上的骨骼重命名为 Manny 标准；IK Rig 和重定向会自动匹配。'
        )
      },
      {
        id: 'collision',
        label: L('Çarpışma parçaları', 'Collision parts', '碰撞部件'),
        type: 'select',
        default: 'ucx',
        options: opts(['ucx', L('Dışbükey parçalar (UCX)', 'Convex parts (UCX)', '凸包部件（UCX）')], ['none', L('Üretme', 'None', '无')]),
        help: L(
          'Statik mesh için: ayrı parçalar ya da kümeler kendi dışbükey zarfını alır, Unreal bunları basit çarpışma olarak içe aktarır',
          'For static meshes: separate parts or clusters get their own convex hull, which Unreal imports as simple collision',
          '用于静态网格体：单独部件或部件组会各自生成凸包，Unreal 会把这些凸包导入为简单碰撞。'
        )
      },
      {
        id: 'max_hulls',
        label: L('En fazla parça', 'Max parts', '最大部件'),
        type: 'number',
        default: 6,
        help: L('1-16; kutu gibi şekiller kendiliğinden tek parçada kalır', '1-16; box-like shapes stay in one part by themselves', '1–16；箱形物体会自动保持为单个部件')
      }
    ]
  },
  {
    type: 'vfx.flipbook',
    label: L('VFX Flipbook', 'VFX Flipbook', '特效序列帧'),
    category: 'process',
    description: L(
      'Efekt görselini Unreal’a hazır flipbook atlasına çevirir: tek görselden hareket üretir (büyüyüp sönme, titreyen alev, nabız, dönme, yükselme, dağılma), hazır sprite sheet’i dilimler ya da kare dizisini paketler. Siyah zemini saydamlığa çevirir. Davranış (döngü, patlama, kıvılcım, toz, yağmur) asset’in adından seçilir; Unreal Export flipbook materyalini ve Niagara sistemini kurar. Yerel ve ücretsiz (Blender).',
      'Turns an effect image into an Unreal-ready flipbook atlas: animates a single image (grow and fade, flickering flame, pulse, spin, rise, disperse), slices a ready sprite sheet or packs a frame sequence. Turns the black background into transparency. The behavior (loop, burst, sparks, dust, rain) is picked from the asset’s name; Unreal Export sets up the flipbook material and the Niagara system. Local and free (Blender).',
      '将效果图像转换为可直接导入 Unreal 的 flipbook 图集：可由单张图像生成动画（放大淡出、火焰闪烁、脉冲、旋转、上升、扩散），也可切分现成的精灵图集或打包帧序列。黑色背景会转为透明。行为（循环、爆发、火花、灰尘、雨）根据资产名称选择；“导出到 Unreal”节点会设置好 flipbook 材质和 Niagara 系统。本地运行、免费（Blender）。'
    ),
    inputs: [{ id: 'image', label: L('Efekt görseli', 'Effect image', '效果图像'), type: 'image' }],
    outputs: [{ id: 'image', label: L('Flipbook', 'Flipbook', '序列帧'), type: 'image' }],
    params: [
      {
        id: 'behavior',
        label: L('Niagara davranışı', 'Niagara behavior', 'Niagara 行为'),
        type: 'select',
        default: 'auto',
        options: opts(
          ['auto', L('Asset’ten seç', 'From the asset', '根据资产')],
          ['loop', L('Yerinde döngü (ateş, aura)', 'Looping in place (fire, aura)', '原地循环（火焰、光环）')],
          ['burst', L('Tek patlama (çarpma, duman)', 'Single burst (impact, smoke)', '单次爆发（撞击、烟雾）')],
          ['sparks', L('Kıvılcım saçılması', 'Spark spray', '火花喷洒')],
          ['ambient', L('Havada asılı (toz, sis)', 'Floating (dust, fog)', '空中漂浮（灰尘、雾气）')],
          ['weather', L('Hava durumu (yağmur, kar)', 'Weather (rain, snow)', '天气（雨、雪）')],
          ['directional', L('Yönlü fışkırma (kan, su)', 'Directional spurt (blood, water)', '定向喷射（血液、水）')]
        )
      },
      {
        id: 'motion',
        label: L('Hareket (tek görselden)', 'Motion (from a single image)', '运动方式（单张图像）'),
        type: 'select',
        default: 'auto',
        options: opts(
          ['auto', L('Asset’ten seç', 'From the asset', '根据资产')],
          ['grow_fade', L('Büyüyüp sönme', 'Grow and fade', '放大淡出')],
          ['rise_fade', L('Yükselip sönme', 'Rise and fade', '上升淡出')],
          ['flicker', L('Titreme (alev)', 'Flicker (flame)', '闪烁（火焰）')],
          ['pulse', L('Nabız', 'Pulse', '脉冲')],
          ['spin', L('Dönme', 'Spin', '旋转')],
          ['dissolve', L('Dağılma', 'Disperse', '扩散')],
          ['none', L('Hareketsiz (tek kare)', 'Still (single frame)', '静止（单帧）')]
        )
      },
      {
        id: 'mode',
        label: L('Kaynak', 'Source', '来源'),
        type: 'select',
        default: 'auto',
        options: opts(
          ['auto', L('Otomatik', 'Automatic', '自动')],
          ['procedural', L('Tek görselden hareket', 'Motion from a single image', '由单张图像生成动画')],
          ['sheet', L('Hazır sprite sheet', 'Ready sprite sheet', '现成精灵图集')],
          ['frames', L('Kare dizisi (her görsel bir kare)', 'Frame sequence (each image is a frame)', '帧序列（每张图像为一帧）')]
        )
      },
      {
        id: 'sheet_grid',
        label: L('Sprite sheet ızgarası', 'Sprite sheet grid', '精灵图集网格'),
        type: 'text',
        default: '',
        help: L('Hazır sheet için sütun×satır, ör. 4x4. Boş = tek görsel', 'Columns×rows for a ready sheet, e.g. 4x4. Empty = single image', '现成精灵图集的列×行，例如 4x4；留空 = 单张图像')
      },
      {
        id: 'frames',
        label: L('Kare sayısı', 'Frame count', '帧数'),
        type: 'number',
        default: 16,
        help: L('Tek görselden hareket için (2-64)', 'For motion from a single image (2-64)', '单张图像生成动画时使用（2–64）')
      },
      { id: 'size', label: L('Kare boyutu (px)', 'Frame size (px)', '帧尺寸（px）'), type: 'select', default: '256', options: opts(['128', '128'], ['256', '256'], ['512', '512']) },
      {
        id: 'blend',
        label: L('Karışım', 'Blend', '混合'),
        type: 'select',
        default: 'auto',
        options: opts(
          ['auto', L('Asset’ten seç', 'From the asset', '根据资产')],
          ['additive', L('Toplamalı (parlayan: ateş, kıvılcım, büyü)', 'Additive (glowing: fire, sparks, magic)', '叠加（发光：火焰、火花、魔法）')],
          ['translucent', L('Saydam (duman, toz, kan)', 'Translucent (smoke, dust, blood)', '半透明（烟雾、灰尘、血液）')]
        )
      },
      {
        id: 'loops',
        label: L('Ömür başına tur', 'Loops per lifetime', '生命周期内循环次数'),
        type: 'number',
        default: 1,
        help: L('Flipbook parçacığın ömrü boyunca kaç kez oynasın', 'How many times the flipbook plays over the particle’s lifetime', 'flipbook 在粒子生命周期内播放的次数')
      }
    ]
  },
  {
    type: 'image.ui',
    label: L('UI / 2D Hazırlama', 'UI / 2D Prep', 'UI / 2D 准备'),
    category: 'process',
    description: L(
      'Görseli oyun arayüzüne ya da 2D oyuna hazırlar: düz arka planı saydamlaştırır, kırpar, ikonları kareye oturtup birkaç boyutta kaydeder, buton ve panellerde 9-slice kenarlarını bulur, tileset’i tam karo ızgarasına oturtur. Unreal Export UI dokusu + 9-slice fırça, Paper2D sprite ya da tileset olarak kurar. Yerel ve ücretsiz (Blender).',
      'Prepares an image for a game UI or a 2D game: makes a flat background transparent, crops, fits icons to a square and saves several sizes, finds 9-slice margins on buttons and panels, snaps a tileset to an exact tile grid. Unreal Export sets it up as a UI texture + 9-slice brush, a Paper2D sprite or a tileset. Local and free (Blender).',
      '为游戏 UI 或 2D 游戏准备图像：把纯色背景变透明、裁剪、将图标调整为正方形并保存多种尺寸、检测按钮和面板的九宫格边距、把瓦片集对齐到精确的瓦片网格。“导出到 Unreal”节点会把它设为 UI 纹理 + 九宫格画刷、Paper2D 精灵或瓦片集。本地运行、免费（Blender）。'
    ),
    inputs: [{ id: 'image', label: L('Görsel', 'Image', '图像'), type: 'image' }],
    outputs: [{ id: 'image', label: L('Hazır görsel', 'Prepared image', '处理后的图像'), type: 'image' }],
    params: [
      {
        id: 'use',
        label: L('Kullanım', 'Use', '使用'),
        type: 'select',
        default: 'auto',
        options: opts(
          ['auto', L('Asset türünden', 'From the asset kind', '根据资产类型')],
          ['icon', L('İkon', 'Icon', '图标')],
          ['ui', L('Arayüz öğesi', 'UI element', 'UI 元素')],
          ['sprite', '2D sprite'],
          ['tileset', 'Tileset']
        )
      },
      {
        id: 'sizes',
        label: L('Boyutlar (px)', 'Sizes (px)', '尺寸（px）'),
        type: 'text',
        default: '',
        help: L(
          'İkon: 512,256,128 (varsayılan). Diğerleri: en uzun kenar, boş = olduğu gibi',
          'Icon: 512,256,128 (default). Others: longest edge, empty = as is',
          '图标：512,256,128（默认）。其他：最长边，留空 = 保持原样'
        )
      },
      {
        id: 'nine',
        label: L('9-slice kenarları', '9-slice margins', '九宫格边距'),
        type: 'text',
        default: 'auto',
        help: L('auto = bul, off = yok, ya da sol,üst,sağ,alt piksel', 'auto = detect, off = none, or left,top,right,bottom pixels', 'auto = 自动检测，off = 无边距，或填写左、上、右、下像素')
      },
      {
        id: 'key',
        label: L('Düz arka planı saydamlaştır', 'Make flat background transparent', '将纯色背景变透明'),
        type: 'select',
        default: 'auto',
        options: opts(['auto', L('Görselde saydamlık yoksa', 'If the image has no transparency', '图像没有透明度时')], ['off', L('Hayır', 'No', '否')])
      },
      { id: 'pad', label: L('Kenar boşluğu (px)', 'Padding (px)', '内边距（px）'), type: 'number', default: -1, help: L('-1 = kullanıma göre', '-1 = by use', '-1 = 按用途决定') },
      {
        id: 'pixel',
        label: L('Piksel sanatı', 'Pixel art', '像素画'),
        type: 'select',
        default: 'auto',
        options: opts(
          ['auto', L('Proje Kitabı’ndan', 'From the Project Bible', '按项目设定集')],
          ['yes', L('Evet (keskin ölçekleme)', 'Yes (sharp scaling)', '是（锐利缩放）')],
          ['no', L('Hayır', 'No', '否')]
        )
      },
      { id: 'tile', label: L('Karo boyutu (px)', 'Tile size (px)', '瓦片尺寸（px）'), type: 'number', default: 32, help: L('Tileset için', 'For tilesets', '用于瓦片集') },
      {
        id: 'grid',
        label: L('Karo ızgarası', 'Tile grid', '瓦片网格'),
        type: 'text',
        default: '',
        help: L('Tileset için sütun×satır, ör. 8x8. Boş = görsel boyutundan', 'Columns×rows for a tileset, e.g. 8x8. Empty = from the image size', '瓦片集的列×行，例如 8x8；留空 = 根据图像尺寸推断')
      }
    ]
  },
  {
    type: 'image.icon_render',
    label: L('Modelden İkon', 'Icon from Model', '模型图标'),
    category: 'image',
    description: L(
      '3D modelden eşya ikonu render eder: her ikonda aynı kamera açısı ve üç noktalı ışık, saydam arka plan, böylece envanter seti tutarlı görünür. Ardından “UI / 2D Hazırlama” ile ikon boyutlarına getirin. Yerel ve ücretsiz (Blender Eevee).',
      'Renders an item icon from a 3D model: the same camera angle and three-point light on every icon, transparent background, so the inventory set looks consistent. Then bring it to icon sizes with “UI / 2D Prep”. Local and free (Blender Eevee).',
      '从 3D 模型渲染物品图标：所有图标使用相同的相机角度和三点布光，背景透明，让整套物品栏图标保持一致。之后可用“UI / 2D 准备”调整到需要的图标尺寸。本地运行、免费（Blender Eevee）。'
    ),
    inputs: [{ id: 'model', label: L('Model', 'Model', '模型'), type: 'model' }],
    outputs: [{ id: 'image', label: L('İkon render', 'Icon render', '图标渲染'), type: 'image' }],
    params: [
      {
        id: 'angle',
        label: L('Açı', 'Angle', '角度'),
        type: 'select',
        default: 'three_quarter',
        options: opts(
          ['three_quarter', L('3/4 (envanter)', '3/4 (inventory)', '3/4（物品栏）')],
          ['front', L('Önden', 'Front', '正面')],
          ['side', L('Yandan', 'Side', '侧面')],
          ['top', L('Üstten', 'Top', '顶部')]
        )
      },
      { id: 'size', label: L('Boyut (px)', 'Size (px)', '尺寸（px）'), type: 'number', default: 1024 },
      {
        id: 'engine',
        label: L('Render motoru', 'Render engine', '渲染引擎'),
        type: 'select',
        default: 'auto',
        options: opts(['auto', L('Eevee, olmazsa Cycles', 'Eevee, else Cycles', '优先 Eevee，否则 Cycles')], ['eevee', 'Eevee'], ['cycles', 'Cycles'])
      }
    ]
  },
  {
    type: 'kit.modular',
    label: L('Modüler Yapı Kiti', 'Modular Building Kit', '模块化建筑套件'),
    category: '3d',
    description: L(
      'Izgaraya oturan modüler yapı parçaları üretir: düz ve yarım duvar, kapılı ve pencereli duvar, zemin, köşe sütunu, merdiven. Pivot ızgara köşesinde, UV dünya ölçeğinde (yan yana dizilen parçalarda doku kesintisiz), her parçanın çarpışması (UCX) hazır; merdivenin çarpışması rampa. Doku seti bağlanırsa tüm parçalara aynı materyal. Yerel ve ücretsiz (Blender).',
      'Generates grid-snapping modular building pieces: full and half wall, wall with door and window, floor, corner pillar, stairs. Pivot at the grid corner, UVs in world scale (textures continue across pieces placed side by side), collision (UCX) ready on every piece; the stairs get a ramp collision. If a texture set is connected, all pieces get the same material. Local and free (Blender).',
      '生成可对齐网格的模块化建筑构件：整墙和半墙、带门和窗的墙、地板、角柱、楼梯。轴心位于网格角点，UV 采用世界尺度（并排摆放时纹理连续），每个构件都带有碰撞（UCX）；楼梯使用斜坡碰撞。连接纹理集后，所有构件共用同一材质。本地运行、免费（Blender）。'
    ),
    inputs: [{ id: 'image', label: L('Doku seti (PBR)', 'Texture set (PBR)', '纹理集（PBR）'), type: 'image', optional: true }],
    outputs: [{ id: 'model', label: L('Kit', 'Kit', '套件'), type: 'model' }],
    params: [
      { id: 'module', label: L('Modül (m)', 'Module (m)', '模块（m）'), type: 'select', default: '4', options: opts(['2', '2 m'], ['4', '4 m'], ['3', '3 m'], ['5', '5 m']) },
      { id: 'height', label: L('Kat yüksekliği (m)', 'Floor height (m)', '层高（m）'), type: 'number', default: 3 },
      { id: 'thickness', label: L('Duvar kalınlığı (m)', 'Wall thickness (m)', '墙厚（m）'), type: 'number', default: 0.2 },
      {
        id: 'pieces',
        label: L('Parçalar', 'Pieces', '构件'),
        type: 'text',
        default: 'wall,wall_half,wall_door,wall_window,floor,pillar,stairs',
        help: 'wall, wall_half, wall_door, wall_window, floor, pillar, stairs'
      },
      {
        id: 'tile',
        label: L('Doku tekrarı (m)', 'Texture repeat (m)', '纹理重复（m）'),
        type: 'number',
        default: 2,
        help: L('Doku kaç metrede bir tekrarlansın', 'How many meters before the texture repeats', '纹理每隔多少米重复一次')
      },
      { id: 'bevel', label: L('Kenar pahı (m)', 'Edge bevel (m)', '边缘倒角（m）'), type: 'number', default: 0.01, help: L('0 = keskin kenar', '0 = sharp edge', '0 = 无倒角，保持锐边') }
    ]
  },
  {
    type: 'world.terrain',
    label: L('Arazi', 'Terrain', '地形'),
    category: '3d',
    description: L(
      'Biyoma göre arazi üretir: fraktal yükseklik haritası (sırt, kum tepesi, volkan, kıyı, basamaklı plato), termal erozyon; Nanite’a hazır arazi mesh’i, Unreal Landscape için 16 bit PNG yükseklik haritası ve içe aktarma ölçekleri, katman maskesi (çimen / kaya / kum / kar), makro renk ve ayrıntı normal haritası. Yerel ve ücretsiz (Blender).',
      'Generates terrain by biome: fractal heightmap (ridges, dunes, volcano, coast, terraced plateau), thermal erosion; a Nanite-ready terrain mesh, a 16-bit PNG heightmap for Unreal Landscape with import scales, a layer mask (grass / rock / sand / snow), macro color and a detail normal map. Local and free (Blender).',
      '按生物群系生成地形：分形高度图（山脊、沙丘、火山、海岸、阶梯状高原）、热力侵蚀；可直接用于 Nanite 的地形网格体、供 Unreal Landscape 使用的 16 位 PNG 高度图及导入缩放参数、图层遮罩（草、岩石、沙、雪）、宏观颜色和细节法线贴图。本地运行、免费（Blender）。'
    ),
    inputs: [],
    outputs: [{ id: 'model', label: L('Arazi', 'Terrain', '地形'), type: 'model' }],
    params: [
      {
        id: 'biome',
        label: L('Biyom', 'Biome', '生物群系'),
        type: 'select',
        default: 'auto',
        options: opts(
          ['auto', L('Asset’ten (Evren)', 'From the asset (World)', '根据资产（世界）')],
          ['grassland', L('Çimenlik', 'Grassland', '草地')],
          ['forest', L('Orman', 'Forest', '森林')],
          ['jungle', L('Tropik orman', 'Jungle', '丛林')],
          ['mountain', L('Dağ', 'Mountain', '山地')],
          ['snow', L('Karlı', 'Snowy', '雪地')],
          ['desert', L('Çöl', 'Desert', '沙漠')],
          ['coast', L('Kıyı', 'Coast', '海岸')],
          ['swamp', L('Bataklık', 'Swamp', '沼泽')],
          ['volcanic', L('Volkanik', 'Volcanic', '火山')],
          ['ruins', L('Harabe', 'Ruins', '废墟')],
          ['scifi', L('Bilimkurgu', 'Sci-fi', '科幻')],
          ['urban', L('Şehir', 'City', '城市')],
          ['cave', L('Kayalık', 'Rocky', '岩地')]
        )
      },
      { id: 'size', label: L('Kenar (m)', 'Edge (m)', '边长（m）'), type: 'number', default: 2000 },
      { id: 'height', label: L('Yükseklik (m)', 'Height (m)', '高度（m）'), type: 'number', default: 0, help: L('0 = biyomun varsayılanı', '0 = the biome’s default', '0 = 使用生物群系默认值') },
      {
        id: 'res',
        label: L('Yükseklik haritası', 'Heightmap', '高度图'),
        type: 'select',
        default: '1009',
        options: opts(['505', '505²'], ['1009', '1009²'], ['2017', '2017²'], ['4033', L('4033² (yavaş)', '4033² (slow)', '4033²（较慢）')])
      },
      {
        id: 'mesh_res',
        label: L('Mesh ızgarası', 'Mesh grid', '网格分辨率'),
        type: 'number',
        default: 512,
        help: L('Kare sayısı; 512 ≈ 0,5 M üçgen (Nanite)', 'Number of squares; 512 ≈ 0.5 M triangles (Nanite)', '方格数量；512 约对应 50 万个三角面（Nanite）。')
      },
      { id: 'erosion', label: L('Erozyon', 'Erosion', '侵蚀'), type: 'text', default: 'auto', help: L('auto ya da adım sayısı (0-100)', 'auto or number of steps (0-100)', 'auto 或步数（0–100）') },
      { id: 'seed', label: L('Seed', 'Seed', '随机种子'), type: 'number', default: 0, help: L('0 = asset’e göre sabit', '0 = fixed per asset', '0 = 每个资产固定') }
    ]
  },
  {
    type: 'texture.pbr',
    label: L('PBR Haritaları', 'PBR Maps', 'PBR 贴图'),
    category: 'process',
    description: L(
      'Tek renk dokudan (albedo) Unreal’a hazır PBR seti üretir: normal (DirectX), pürüzlülük, ortam kapanması, yükseklik ve paketli ORM. Dikiş belirginse dokuyu döşenebilir yapar. Yerel ve ücretsiz (Blender). Unreal Export bunları master materyalden bir materyal instance’ı olarak kurar.',
      'Generates an Unreal-ready PBR set from a color texture (albedo): normal (DirectX), roughness, ambient occlusion, height and packed ORM. Makes the texture tileable if the seam is visible. Local and free (Blender). Unreal Export sets these up as a material instance of the master material.',
      '根据颜色纹理（albedo）生成可直接用于 Unreal 的 PBR 贴图集：法线（DirectX）、粗糙度、环境光遮蔽、高度和打包的 ORM。接缝明显时会自动处理成可平铺。本地运行、免费（Blender）。“导出到 Unreal”节点会把它设为基于主材质的材质实例。'
    ),
    inputs: [{ id: 'image', label: L('Albedo', 'Albedo', '反照率'), type: 'image' }],
    outputs: [{ id: 'image', label: L('PBR seti', 'PBR set', 'PBR 贴图集'), type: 'image' }],
    params: [
      {
        id: 'seamless',
        label: L('Döşenebilir yap', 'Make tileable', '设为可平铺'),
        type: 'select',
        default: 'auto',
        options: opts(['auto', L('Dikiş belirginse', 'If the seam is visible', '接缝明显时')], ['yes', L('Her zaman', 'Always', '总是')], ['no', L('Dokunma', 'Don’t touch', '不处理')])
      },
      {
        id: 'normal_strength',
        label: L('Normal gücü', 'Normal strength', '法线强度'),
        type: 'number',
        default: 4,
        help: L('Yüzey kabartmasının derinliği (1-10)', 'Depth of the surface relief (1-10)', '表面凹凸深度（1–10）')
      },
      { id: 'roughness', label: L('Taban pürüzlülük (0-1)', 'Base roughness (0-1)', '基础粗糙度（0–1）'), type: 'number', default: 0.7 },
      { id: 'metallic', label: L('Metalik (0-1)', 'Metallic (0-1)', '金属度（0–1）'), type: 'number', default: 0 },
      {
        id: 'size',
        label: L('Boyut (px)', 'Size (px)', '尺寸（px）'),
        type: 'number',
        default: 0,
        help: L('0 = kaynağın boyutu; ör. 2048 kareye ölçekler', '0 = the source size; e.g. 2048 scales to a square', '0 = 源图尺寸；例如 2048 会缩放为正方形')
      }
    ]
  },
  {
    type: 'rig.assembly',
    label: L('Montaj ve Hareket Rigi', 'Assembly and Motion Rig', '装配与运动绑定'),
    category: 'process',
    description: L(
      'Modeli Blender’da ölçer; yapay zekâ ölçülü görünüşlere bakıp hareketli parçaları (tekerlek, kapı, kaput, bagaj, kapak…) keser, pivotlarına kemik koyar, efekt noktalarını (egzoz, far, toz), ezilme bölgelerini (morph target + hasar maskesi) ve açılma/kapanma kliplerini ekler, kit seslerini kliplere eşler. Kontrol render’larına bakıp kendi planını düzeltir. Unreal Export bunu iskeletli mesh + araç / obje Blueprint’i olarak kurar.',
      'Measures the model in Blender; the AI looks at dimensioned views, cuts out the moving parts (wheels, doors, hood, trunk, lid…), puts bones at their pivots, adds effect points (exhaust, headlights, dust), crush zones (morph targets + damage mask) and open/close clips, and maps the kit sounds to the clips. It checks control renders and corrects its own plan. Unreal Export sets this up as a skeletal mesh + vehicle / object Blueprint.',
      '在 Blender 中测量模型；AI 会查看带尺寸标注的视图，切出可动部件（车轮、车门、引擎盖、后备箱、盖板……），在各自的轴心处放置骨骼，添加特效点（排气、车灯、灰尘）、碰撞变形部位（变形目标 + 损伤遮罩）和开合动画片段，并把套件音效对应到片段。它还会检查控制渲染图并自行修正方案。“导出到 Unreal”节点会把它构建为骨骼网格体 + 车辆/物体蓝图。'
    ),
    inputs: [
      { id: 'model', label: L('Model', 'Model', '模型'), type: 'model' },
      { id: 'image', label: L('Referans görsel', 'Reference image', '参考图像'), type: 'image', optional: true }
    ],
    outputs: [{ id: 'model', label: L('Rigli model', 'Rigged model', '已绑定模型'), type: 'model' }],
    params: [
      {
        id: 'engine',
        label: L('Motor', 'Engine', '引擎'),
        type: 'select',
        default: 'api',
        options: opts(
          ['api', L('API (Ayarlar’daki LLM)', 'API (the LLM in Settings)', 'API（使用设置中的 LLM）')],
          ['claude-code', L('Claude Code (aboneliğinle)', 'Claude Code (your subscription)', 'Claude Code（使用你的订阅）')],
          ['codex', L('Codex CLI (aboneliğinle)', 'Codex CLI (your subscription)', 'Codex CLI（使用你的订阅）')]
        ),
        help: L(
          'Claude Code / Codex: kontrol render’larına kendisi bakar, Blender’ı kendisi çalıştırır',
          'Claude Code / Codex: looks at the control renders itself and runs Blender itself',
          'Claude Code / Codex：会自行查看控制渲染图并运行 Blender'
        )
      },
      {
        id: 'provider',
        label: L('LLM (API motoru, görsel destekli)', 'LLM (API engine, with vision)', 'LLM（API 引擎，支持视觉）'),
        type: 'select',
        default: '',
        source: 'llm',
        help: L('Boş = Ayarlar’daki kalite kontrol (görsel) modeli', 'Empty = the quality check (vision) model in Settings', '留空 = 使用设置中的质量检查（视觉）模型')
      },
      {
        id: 'extra',
        label: L('Ek talimat', 'Extra instruction', '额外指令'),
        type: 'textarea',
        default: '',
        help: L('Ör. "4 kapı ve bagaj açılsın, kaput açılmasın"', 'E.g. "4 doors and the trunk should open, the hood should not"', '例如“四扇车门和后备箱可以打开，引擎盖不要打开”')
      },
      {
        id: 'length',
        label: L('Gerçek uzunluk (m)', 'Real length (m)', '实际长度（m）'),
        type: 'number',
        default: 0,
        help: L('0 = asset boyutundan ya da modelden', '0 = from the asset size or the model', '0 = 使用资产尺寸或模型自身尺寸')
      },
      {
        id: 'rounds',
        label: L('Kontrol turu', 'Check rounds', '检查轮次'),
        type: 'number',
        default: 2,
        help: L(
          'Yapay zekâ kontrol render’larına bakıp planı en fazla bu kadar düzeltir',
          'The AI looks at the control renders and corrects the plan at most this many times',
          'AI 会查看控制渲染图，最多按此次数修正方案'
        )
      },
      {
        id: 'plan',
        label: L('Elle plan (JSON)', 'Manual plan (JSON)', '手动方案（JSON）'),
        type: 'textarea',
        default: '',
        help: L(
          'Doluysa yapay zekâ atlanır; biçim resources/python/forge_assembly.py başında',
          'If filled, the AI is skipped; the format is at the top of resources/python/forge_assembly.py',
          '填写后不再调用 AI；格式说明见 resources/python/forge_assembly.py 开头'
        )
      }
    ]
  },
  {
    type: 'qa.review',
    label: L('Kalite Kontrol', 'Quality Check', '质量检查'),
    category: 'qa',
    description: L(
      'Model ve görsel: teknik kontrol (poligon, UV, ölçü) + Claude görsel inceleme. Animasyon: ayak kayması, zemine girme, titreme, kopukluk, hedef hız/yön/dönüş. Ses: sessizlik, kırpılma, seviye, süre, döngü dikişi (ücretsiz, yerel ölçüm). Puan düşükse en yakın Prompt Motoruna ya da Kimodo düğümüne geri bildirim gönderip yeniden ürettirir.',
      'Models and images: technical check (polygons, UVs, size) + Claude visual review. Animation: foot sliding, ground penetration, jitter, discontinuities, target speed/direction/turn. Audio: silence, clipping, level, duration, loop seam (free, local measurement). If the score is low, it sends feedback to the nearest Prompt Engine or Kimodo node and has it regenerate.',
      '模型和图像：技术检查（多边形、UV、尺寸）+ Claude 视觉审核。动画：脚部滑动、穿透地面、抖动、不连续、目标速度/方向/转向。音频：静音、削波、电平、时长、循环接缝（免费，本地测量）。如果分数偏低，会向最近的提示词引擎或 Kimodo 节点发送反馈并重新生成。'
    ),
    inputs: [{ id: 'subject', label: L('İncelenecek', 'To review', '待审查'), type: 'media' }],
    outputs: [
      { id: 'subject', label: L('Onaylı', 'Approved', '已通过'), type: 'media' },
      { id: 'report', label: L('Rapor', 'Report', '报告'), type: 'report' }
    ],
    params: [
      { id: 'min_score', label: L('Geçme puanı (0-10)', 'Passing score (0-10)', '及格分数（0–10）'), type: 'number', default: 7 },
      { id: 'max_retries', label: L('En fazla yeniden deneme', 'Max retries', '最大重试'), type: 'number', default: 2 },
      {
        id: 'candidates',
        label: L('Aday sayısı', 'Candidates', '候选数量'),
        type: 'number',
        default: 1,
        help: L(
          '2-4: Prompt Motoru ile bu düğüm arasındaki üretim adımları bu kadar kez çalışır, en yüksek puanlı aday seçilir. Maliyet aday sayısı kadar artar.',
          '2-4: the generation steps between the Prompt Engine and this node run this many times and the highest-scoring candidate is picked. Cost grows with the number of candidates.',
          '2–4：提示词引擎到该节点之间的生成步骤会运行相应次数，并选出得分最高的候选。费用会随候选数量相应增加。'
        )
      },
      {
        id: 'on_fail',
        label: L('Hâlâ başarısızsa', 'If it still fails', '仍然失败时'),
        type: 'select',
        default: 'stop',
        options: opts(
          ['stop', L('Durdur', 'Stop', '停止')],
          ['best', L('En iyi denemeyle devam', 'Continue with the best try', '使用最佳尝试继续')],
          ['continue', L('Uyarıyla devam', 'Continue with a warning', '继续并给出警告')]
        ),
        help: L(
          'Ayarlar → Kalite tür kuralı bunu geçersiz kılabilir. "En iyi denemeyle devam": denemeler bitince en yüksek puanlı sonuç kullanılır, iş uyarıyla tamamlanır.',
          'A Settings → Quality rule can override this. "Continue with the best try": when the tries run out, the highest-scoring result is used and the job finishes with a warning.',
          '“设置 → 质量”中的规则可覆盖此选项。选择“使用最佳尝试继续”时，尝试次数用完后会选用评分最高的结果，并在任务完成时显示警告。'
        )
      },
      {
        id: 'focus',
        label: L('Ek kriter', 'Extra criterion', '额外标准'),
        type: 'textarea',
        default: '',
        help: L('Ör. "silüet uzaktan okunmalı"', 'E.g. "the silhouette should read from afar"', '例如“从远处也能清楚辨认轮廓”')
      }
    ]
  },
  {
    type: 'audio.elevenlabs',
    label: L('ElevenLabs SFX', 'ElevenLabs SFX', 'ElevenLabs 音效'),
    category: 'audio',
    description: L(
      'Ses efekti / ambiyans üretir. Varyasyon sayısı kadar dosya çıkarır.',
      'Generates a sound effect / ambience. Outputs as many files as variations.',
      '生成音效或环境音，输出的文件数量与变体数量相同。'
    ),
    inputs: [{ id: 'prompt', label: L('Prompt', 'Prompt', '提示词'), type: 'prompt' }],
    outputs: [{ id: 'audio', label: L('Ses', 'Audio', '音频'), type: 'audio' }],
    params: [
      {
        id: 'model_id',
        label: L('Model', 'Model', '模型'),
        type: 'select',
        default: 'eleven_text_to_sound_v2',
        options: opts(['eleven_text_to_sound_v2', 'Sound v2'], ['eleven_text_to_sound_v3', 'Sound v3'])
      },
      { id: 'variations', label: L('Varyasyon', 'Variations', '变体数量'), type: 'number', default: 2 },
      {
        id: 'duration',
        label: L('Süre (sn)', 'Duration (s)', '时长（秒）'),
        type: 'number',
        default: 0,
        help: L('0 = prompt motoru seçsin', '0 = let the prompt engine choose', '0 = 由提示词引擎选择')
      },
      {
        id: 'loop',
        label: L('Döngü', 'Loop', '循环'),
        type: 'select',
        default: 'auto',
        options: opts(['auto', L('Prompttan al', 'From the prompt', '根据提示词')], ['yes', L('Evet', 'Yes', '是')], ['no', L('Hayır', 'No', '否')])
      },
      { id: 'prompt_influence', label: L('Prompt etkisi (0-1)', 'Prompt influence (0-1)', '提示词影响（0–1）'), type: 'number', default: 0.4 }
    ]
  },
  {
    type: 'audio.engine',
    label: L('Dinamik Motor Sesi', 'Dynamic Engine Sound', '动态引擎声音'),
    category: 'audio',
    description: L(
      'Aynı motordan farklı devirlerde kusursuz döngü katmanları üretir. Unreal export bunları RPM ve Throttle girişli bir MetaSound’a bağlar: oyunda devir değiştikçe perde ve katmanlar akıcı geçiş yapar.',
      'Generates seamless loop layers of the same engine at different RPMs. Unreal export wires them into a MetaSound with RPM and Throttle inputs: in game, pitch and layers blend smoothly as the RPM changes.',
      '生成同一引擎在不同转速下的无缝循环层。“导出到 Unreal”节点会把它们接入带 RPM 和 Throttle 输入的 MetaSound：游戏中转速变化时，音高和各层会平滑过渡。'
    ),
    inputs: [{ id: 'prompt', label: L('Motor karakteri', 'Engine character', '引擎特征'), type: 'prompt' }],
    outputs: [{ id: 'audio', label: L('Ses seti', 'Sound set', '声音集'), type: 'audio' }],
    params: [
      {
        id: 'layers',
        label: L('Katman sayısı', 'Layer count', '层数'),
        type: 'number',
        default: 5,
        help: L('2-8; fazlası daha akıcı geçiş', '2-8; more means smoother blending', '2–8；数值越大，过渡越平滑')
      },
      { id: 'idle_rpm', label: L('Rölanti devri', 'Idle RPM', '怠速转速'), type: 'number', default: 900 },
      { id: 'max_rpm', label: L('En yüksek devir', 'Max RPM', '最大 RPM'), type: 'number', default: 7000 },
      { id: 'seconds', label: L('Katman süresi (sn)', 'Layer length (s)', '单层时长（秒）'), type: 'number', default: 6 },
      {
        id: 'model_id',
        label: L('Model', 'Model', '模型'),
        type: 'select',
        default: 'eleven_text_to_sound_v2',
        options: opts(['eleven_text_to_sound_v2', 'Sound v2'], ['eleven_text_to_sound_v3', 'Sound v3'])
      },
      { id: 'prompt_influence', label: L('Prompt etkisi (0-1)', 'Prompt influence (0-1)', '提示词影响（0–1）'), type: 'number', default: 0.55 }
    ]
  },
  {
    type: 'audio.music',
    label: L('Müzik', 'Music', '音乐'),
    category: 'audio',
    description: L(
      'Metinden oyun müziği üretir: ElevenLabs Music ya da yerel ComfyUI (hazır ACE-Step workflow’u, ücretsiz). “Durumlar” doluysa aynı tempoda her oyun durumu için bir döngü üretir (keşif, gerilim, savaş); Unreal Export bunları “State” girişli tek bir MetaSound’a bağlar.',
      'Generates game music from text: ElevenLabs Music or local ComfyUI (the bundled ACE-Step workflow, free). If “States” is filled, it generates one loop per game state at the same tempo (explore, tension, combat); Unreal Export wires them into a single MetaSound with a “State” input.',
      '根据文本生成游戏音乐：使用 ElevenLabs Music 或本地 ComfyUI（内置 ACE-Step 工作流，免费）。如果填写了“状态”，会以相同节拍为每个游戏状态生成一段循环（探索、紧张、战斗）；“导出到 Unreal”节点会把它们接入带“State”输入的单个 MetaSound。'
    ),
    inputs: [{ id: 'prompt', label: L('Müzik tarifi', 'Music description', '音乐描述'), type: 'prompt', optional: true }],
    outputs: [{ id: 'audio', label: L('Müzik', 'Music', '音乐'), type: 'audio' }],
    params: [
      {
        id: 'provider',
        label: L('Üretici', 'Generator', '生成方式'),
        type: 'select',
        default: 'elevenlabs',
        options: opts(['elevenlabs', 'ElevenLabs Music'], ['comfy', L('ComfyUI (ACE-Step ya da kendi workflow’un)', 'ComfyUI (ACE-Step or your own workflow)', 'ComfyUI（ACE-Step 或自定义工作流）')])
      },
      { id: 'workflow', label: L('Workflow (ComfyUI)', 'Workflow (ComfyUI)', '工作流（ComfyUI）'), type: 'select', default: 'builtin:ace_step_music', source: 'comfyWorkflow' },
      { id: 'server', label: L('ComfyUI sunucusu', 'ComfyUI server', 'ComfyUI 服务器'), type: 'select', default: '', source: 'comfyServer' },
      { id: 'text', label: L('Tarif (prompt bağlı değilse)', 'Description (if no prompt is connected)', '描述（未连接提示词时）'), type: 'textarea', default: '' },
      {
        id: 'seconds',
        label: L('Süre (sn)', 'Duration (s)', '时长（秒）'),
        type: 'number',
        default: 0,
        help: L('0 = prompt motorunun önerisi (10-300)', '0 = the prompt engine’s suggestion (10-300)', '0 表示使用提示词引擎建议的数值（10–300）')
      },
      {
        id: 'states',
        label: L('Durumlar', 'States', '状态'),
        type: 'text',
        default: '',
        help: L(
          'Boş = tek parça. Ör. "keşif, gerilim, savaş": her biri için aynı tempoda bir döngü',
          'Empty = a single track. E.g. "explore, tension, combat": one loop per state at the same tempo',
          '留空 = 只生成一首。例如“探索、紧张、战斗”：每个状态一段循环，节拍相同'
        )
      },
      { id: 'instrumental', label: L('Enstrümantal', 'Instrumental', '纯音乐'), type: 'bool', default: true },
      {
        id: 'seed',
        label: L('Seed (ComfyUI)', 'Seed (ComfyUI)', '随机种子（ComfyUI）'),
        type: 'number',
        default: -1,
        help: L('Durumlar aynı seed’le üretilir; -1 = rastgele', 'States are generated with the same seed; -1 = random', '各状态使用相同的种子；-1 = 随机')
      },
      { id: 'timeout', label: L('Zaman aşımı (dk)', 'Timeout (min)', '超时（分钟）'), type: 'number', default: 30 }
    ]
  },
  {
    type: 'audio.process',
    label: L('Ses İşleme', 'Audio Processing', '音频处理'),
    category: 'audio',
    description: L(
      'Yerel ve ücretsiz: her biçimi WAV’a çevirir, baştaki/sondaki sessizliği atar, müzikte tempoyu (BPM) bulup tam ölçüde kusursuz döngü keser, tek seslere fade ekler ve oyun içi yükseklik hedefine (LUFS) normalleştirir. Müzik −18, efekt −16, konuşma −18, ambiyans −24 LUFS.',
      'Local and free: converts any format to WAV, trims leading/trailing silence, finds the tempo (BPM) in music and cuts a seamless loop on a full bar, adds fades to one-shots and normalizes to the in-game loudness target (LUFS). Music −18, effects −16, speech −18, ambience −24 LUFS.',
      '本地运行、免费：将任意格式转换为 WAV，裁掉首尾静音，检测音乐速度（BPM）并按整小节切出无缝循环，为单次音效添加淡入淡出，并归一化到游戏内响度目标（LUFS）。音乐 −18、音效 −16、语音 −18、环境音 −24 LUFS。'
    ),
    inputs: [{ id: 'audio', label: L('Ses', 'Audio', '音频'), type: 'audio' }],
    outputs: [{ id: 'audio', label: L('İşlenmiş ses', 'Processed audio', '已处理的音频'), type: 'audio' }],
    params: [
      {
        id: 'purpose',
        label: L('Amaç', 'Purpose', '用途'),
        type: 'select',
        default: 'auto',
        options: opts(
          ['auto', L('Asset türünden', 'From the asset kind', '根据资产类型')],
          ['music', L('Müzik', 'Music', '音乐')],
          ['sfx', L('Efekt', 'Effect', '音效')],
          ['voice', L('Konuşma', 'Speech', '语音')],
          ['ambience', L('Ambiyans', 'Ambience', '环境音')],
          ['ui', L('Arayüz', 'UI')]
        )
      },
      { id: 'normalize', label: L('Yüksekliği normalleştir', 'Normalize loudness', '响度归一化'), type: 'bool', default: true },
      { id: 'target_lufs', label: L('Hedef LUFS', 'Hedef LUFS', '目标 LUFS'), type: 'number', default: 0, help: L('0 = amaca göre', '0 = by purpose', '0 = 按用途决定') },
      {
        id: 'trim',
        label: L('Sessizliği kırp', 'Trim silence', '裁掉静音'),
        type: 'select',
        default: 'auto',
        options: opts(['auto', L('Döngü değilse', 'Unless looping', '循环时不裁剪')], ['yes', L('Evet', 'Yes', '是')], ['no', L('Hayır', 'No', '否')])
      },
      {
        id: 'loop',
        label: L('Döngü', 'Loop', '循环'),
        type: 'select',
        default: 'auto',
        options: opts(['auto', L('Hedeften / amaçtan', 'From target / purpose', '根据目标或用途')], ['yes', L('Evet', 'Yes', '是')], ['no', L('Hayır', 'No', '否')])
      },
      {
        id: 'bars',
        label: L('Ölçü sayısı', 'Bar count', '小节数'),
        type: 'number',
        default: 0,
        help: L('Müzik döngüsü; 0 = süreye göre 4/8/16', 'Music loop; 0 = 4/8/16 by duration', '音乐循环；0 = 按时长自动选择 4/8/16 小节')
      },
      {
        id: 'crossfade_ms',
        label: L('Döngü geçişi (ms)', 'Loop crossfade (ms)', '循环交叉淡化（ms）'),
        type: 'number',
        default: 0,
        help: L('0 = müzik 150, diğer 40', '0 = music 150, others 40', '0 = 音乐 150、其他 40')
      }
    ]
  },
  {
    type: 'audio.voice_eleven',
    label: L('ElevenLabs Konuşma', 'ElevenLabs Speech', 'ElevenLabs 语音'),
    category: 'audio',
    description: L(
      'Repliği ElevenLabs sesiyle okur (çok dilli, Türkçe dahil). Ses kimliği boşsa Proje Kitabı → Ses kadrosundaki karakter sesi kullanılır; altyazı metni Unreal’a taşınır.',
      'Reads the line with an ElevenLabs voice (multilingual). If the voice ID is empty, the character voice from Project Bible → Voice cast is used; the subtitle text is carried into Unreal.',
      '用 ElevenLabs 音色朗读台词（支持多语言）。如果音色 ID 为空，则使用项目设定集 → 配音阵容中的角色音色；字幕文本会一并带入 Unreal。'
    ),
    inputs: [{ id: 'prompt', label: L('Replik', 'Line', '台词'), type: 'prompt', optional: true }],
    outputs: [{ id: 'audio', label: L('Ses', 'Audio', '音频'), type: 'audio' }],
    params: [
      {
        id: 'voice_id',
        label: L('Ses kimliği (voice ID)', 'Voice ID', '音色 ID'),
        type: 'text',
        default: '',
        help: L('Boş = Ses kadrosundan', 'Empty = from the voice cast', '留空 = 使用配音阵容中的音色')
      },
      {
        id: 'model_id',
        label: L('Model', 'Model', '模型'),
        type: 'select',
        default: 'eleven_multilingual_v2',
        options: opts(['eleven_multilingual_v2', 'Multilingual v2'], ['eleven_v3', 'Eleven v3'], ['eleven_flash_v2_5', L('Flash v2.5 (hızlı)', 'Flash v2.5 (fast)', 'Flash v2.5（快速）')])
      },
      { id: 'text', label: L('Metin (replik bağlı değilse)', 'Text (if no line is connected)', '文本（未连接台词时）'), type: 'textarea', default: '' },
      { id: 'stability', label: L('Kararlılık (0-1)', 'Stability (0-1)', '稳定性（0–1）'), type: 'number', default: 0.5 },
      { id: 'similarity', label: L('Benzerlik (0-1)', 'Similarity (0-1)', '相似度（0–1）'), type: 'number', default: 0.75 },
      { id: 'style', label: L('Stil (0-1)', 'Style (0-1)', '风格（0–1）'), type: 'number', default: 0.2 }
    ]
  },
  {
    type: 'anim.kimodo',
    label: L('Kimodo Hareket', 'Kimodo Motion', 'Kimodo 动作'),
    category: 'anim',
    description: L(
      'NVIDIA Kimodo ile metinden insan hareketi üretir (SOMA iskeleti), Blender’da Manny adlarına çevirip root motion’lı FBX yapar. Unreal export ana karaktere otomatik retarget eder.',
      'Generates human motion from text with NVIDIA Kimodo (SOMA skeleton), renames it to Manny names in Blender and makes an FBX with root motion. Unreal export retargets it to the main character automatically.',
      '使用 NVIDIA Kimodo（SOMA 骨架）根据文本生成人体动作，在 Blender 中把骨骼改为 Manny 命名，并导出带根运动的 FBX。“导出到 Unreal”节点会自动重定向到主角。'
    ),
    inputs: [{ id: 'asset', label: L('Asset', 'Asset', '资产'), type: 'asset' }],
    outputs: [{ id: 'anim', label: L('Animasyon', 'Animation', '动画'), type: 'anim' }],
    params: [
      {
        id: 'prompt',
        label: L('Hareket', 'Motion', '动作'),
        type: 'textarea',
        default: '',
        help: L(
          'Boş = asset açıklamasından Claude yazar. Her satır = sıralı bir segment',
          'Empty = Claude writes it from the asset description. Each line = one segment in order',
          '留空 = 由 Claude 根据资产描述编写。每行对应一个按顺序执行的片段'
        )
      },
      {
        id: 'seconds',
        label: L('Süre (sn)', 'Duration (s)', '时长（秒）'),
        type: 'text',
        default: '',
        help: L('ör. "4" veya segment başına "3 2"; boş = otomatik', 'e.g. "4" or "3 2" per segment; empty = automatic', '例如“4”，或每段“3 2”；留空 = 自动')
      },
      {
        id: 'root_motion',
        label: L('Root motion', 'Root motion', '根运动'),
        type: 'select',
        default: 'root',
        options: opts(['root', L('Root kemiğine aktar', 'Transfer to root bone', '转移到根骨骼')], ['inplace', 'Yerinde (in-place)'], ['raw', L('Ham', 'Raw', '原始')])
      },
      { id: 'steps', label: L('Difüzyon adımı', 'Diffusion steps', '扩散步数'), type: 'number', default: 100 },
      { id: 'seed', label: L('Seed', 'Seed', '随机种子'), type: 'number', default: -1, help: L('-1 = rastgele', '-1 = random', '-1 = 随机') }
    ]
  },
  {
    type: 'export.ue',
    label: L('Unreal Export', 'Unreal Export', '导出到 Unreal'),
    category: 'output',
    description: L(
      'Dosyaları isimlendirme kurallarıyla export klasörüne koyar; Unreal açıksa Python Remote Execution ile otomatik import eder.',
      'Puts the files into the export folder with the naming rules; if Unreal is open, imports them automatically with Python Remote Execution.',
      '按命名规则将文件放入导出文件夹；如果 Unreal 已打开，会通过 Python Remote Execution 自动导入。'
    ),
    inputs: [{ id: 'subject', label: L('Asset', 'Asset', '资产'), type: 'media' }],
    outputs: [],
    params: [
      { id: 'auto_import', label: L("Unreal'a otomatik import", 'Auto import into Unreal', '自动导入到 Unreal'), type: 'bool', default: true },
      {
        id: 'content_path',
        label: L('İçerik yolu', 'Content path', '内容路径'),
        type: 'text',
        default: '',
        help: L('Boş = <UE kökü>/<kategori>', 'Empty = <UE root>/<category>', '留空 = <UE root>/<category>')
      },
      {
        id: 'niagara',
        label: L('VFX: Niagara sistemi kur', 'VFX: set up Niagara system', 'VFX：设置 Niagara 系统'),
        type: 'bool',
        default: true,
        help: L(
          'Flipbook gelirse emitter şablonu + materyal (Unreal’da Niagara Toolsets eklentisi gerekir)',
          'If a flipbook comes in, an emitter template + material (requires the Niagara Toolsets plugin in Unreal)',
          '如果输入了 flipbook，会创建发射器模板 + 材质（需要 Unreal 的 Niagara Toolsets 插件）'
        )
      },
      {
        id: 'lods',
        label: L('LOD oranları', 'LOD ratios', 'LOD 比例'),
        type: 'text',
        default: '0.5,0.25,0.1',
        help: L(
          'Statik ve iskeletli mesh; boş = LOD yok. Proje Kitabı kategori kuralı varsa o kullanılır',
          'Static and skeletal meshes; empty = no LODs. A Project Bible category rule is used if present',
          '适用于静态网格体和骨骼网格体；留空 = 不生成 LOD。如果项目设定集中有类别规则，则使用该规则。'
        )
      },
      {
        id: 'collision',
        label: L('Çarpışma', 'Collision', '碰撞'),
        type: 'select',
        default: 'category',
        options: opts(
          ['category', L('Proje Kitabı kategorisinden (yoksa Otomatik)', 'From the Project Bible category (else Automatic)', '使用项目设定集类别中的设置（否则自动）')],
          ['auto', L('Otomatik: UCX parçaları, yoksa dışbükey ayrıştırma', 'Automatic: UCX parts, else convex decomposition', '自动：使用 UCX 部件，否则使用凸分解')],
          ['box', L('Kutu', 'Box', '盒体')],
          ['convex', L('Dışbükey ayrıştırma (V-HACD)', 'Convex decomposition (V-HACD)', '凸分解（V-HACD）')],
          ['complex', L('Mesh’in kendisi (karmaşık)', 'The mesh itself (complex)', '网格体本身（复杂）')],
          ['none', L('Yok', 'None', '无')]
        ),
        help: L('Statik mesh için', 'For static meshes', '用于静态网格体')
      },
      {
        id: 'nanite',
        label: 'Nanite',
        type: 'select',
        default: 'category',
        options: opts(['category', L('Proje Kitabı kategorisinden', 'From the Project Bible category', '按项目设定集类别')], ['yes', L('Açık', 'On', '开启')], ['no', L('Kapalı', 'Off', '关闭')]),
        help: L('Açıkken statik LOD üretilmez', 'When on, no static LODs are generated', '开启时不生成静态 LOD')
      },
      {
        id: 'material',
        label: L('Materyal', 'Material', '材质'),
        type: 'select',
        default: 'category',
        options: opts(
          [
            'category',
            L(
              'Proje Kitabı kategorisinden (yoksa Bitki → rüzgârlı, diğerleri → opak)',
              'From the Project Bible category (else Foliage → wind, others → opaque)',
              '按项目设定集类别（否则植被 → 风动，其他 → 不透明）'
            )
          ],
          ['Standard', L('Opak (M_AF_Standard)', 'Opaque (M_AF_Standard)', '不透明（M_AF_Standard）')],
          ['Masked', L('Alfa kesmeli, çift yüz (M_AF_Masked)', 'Alpha masked, two-sided (M_AF_Masked)', 'Alpha 遮罩、双面（M_AF_Masked）')],
          [
            'Foliage',
            L(
              'Bitki: alfa kesmeli, çift yüz, rüzgârda sallanır (M_AF_Foliage)',
              'Foliage: alpha masked, two-sided, sways in the wind (M_AF_Foliage)',
              '植被：Alpha 遮罩、双面、随风摆动（M_AF_Foliage）'
            )
          ]
        ),
        help: L(
          'Proje Kitabı’nda master materyal boşsa AssetForge’un materyali kurulur ve dokular buna bağlanır',
          'If the Project Bible’s master material is empty, AssetForge’s material is set up and the textures are wired to it',
          '如果项目设定集中的主材质为空，会设置造物工坊的材质，并把纹理连接到该材质。'
        )
      },
      {
        id: 'ik_rig',
        label: L('IK Rig + Manny retarget', 'IK Rig + Manny retarget', 'IK Rig 与 Manny 动画重定向'),
        type: 'bool',
        default: true,
        help: L(
          'İskeletli mesh için IK Rig ve Manny→karakter retargeter kurar',
          'Sets up an IK Rig and a Manny→character retargeter for skeletal meshes',
          '为骨骼网格体设置 IK Rig 和 Manny→角色重定向器'
        )
      },
      {
        id: 'template',
        label: L('Araç şablonu', 'Vehicle template', '车辆模板'),
        type: 'text',
        default: '',
        help: L(
          'Montajlı araç için kopyalanacak araç Blueprint’i (/Game/...). Boş = projedeki KV şablonlarından uygun olanı',
          'Vehicle Blueprint to copy for an assembled vehicle (/Game/...). Empty = a matching one from the project’s KV templates',
          '装配好的车辆需要复制的车辆蓝图（/Game/...）。留空 = 从项目的 KV 模板中选择匹配的一个'
        )
      },
      {
        id: 'kit_wait',
        label: L('Kit seslerini bekle (dk)', 'Wait for kit sounds (min)', '等待套件音效（分钟）'),
        type: 'number',
        default: 20,
        help: L(
          'Montajlı araçta kapı / motor / korna sesleri hâlâ üretiliyorsa en fazla bu kadar beklenir',
          'If door / engine / horn sounds of an assembled vehicle are still generating, wait at most this long',
          '如果装配完成的车辆还有车门、引擎或喇叭音效在生成，最多等待此处设置的分钟数'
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
