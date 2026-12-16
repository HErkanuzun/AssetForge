// SPDX-License-Identifier: AGPL-3.0-only
import type { Bible, Pipeline, PipelineEdge, PipelineNode, Project } from './types'
import { defaultParams } from './nodes'
import { L } from './i18n'

type NodeSpec = [id: string, type: string, params?: Record<string, string | number | boolean>]
type EdgeSpec = [from: string, fromPort: string, to: string, toPort: string]

function chain(id: string, name: string, description: string, nodes: NodeSpec[], edges: EdgeSpec[]): Pipeline {
  const pnodes: PipelineNode[] = nodes.map(([nid, type, params], i) => ({
    id: nid,
    type,
    position: { x: 40 + i * 235, y: 120 + (i % 2) * 110 },
    params: { ...defaultParams(type), ...params }
  }))
  const pedges: PipelineEdge[] = edges.map(([s, sh, t, th]) => ({
    id: `${s}.${sh}->${t}.${th}`,
    source: s,
    sourceHandle: sh,
    target: t,
    targetHandle: th
  }))
  return { id, name, description, nodes: pnodes, edges: pedges }
}

export const PIPELINE_TEMPLATES: Pipeline[] = [
  chain(
    'tpl_prop_text3d',
    L('Prop — Metin→3D (QA)', 'Prop — Text→3D (QA)', '道具 — 文本→3D（质量检查）'),
    L(
      'Hızlı prop/yapı parçası: prompt → Meshy metin→3D (dokulu) → Blender temizlik → kalite kontrol → Unreal.',
      'Quick prop/building piece: prompt → Meshy text→3D (textured) → Blender cleanup → quality check → Unreal.',
      '快速道具/建筑构件：提示词 → Meshy 文本→3D（带纹理）→ Blender 清理 → 质量检查 → Unreal。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'meshy_text3d' }],
      ['gen', 'model.meshy.text3d'],
      ['blender', 'blender.process'],
      ['qa', 'qa.review'],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'gen', 'prompt'],
      ['gen', 'model', 'blender', 'model'],
      ['blender', 'model', 'qa', 'subject'],
      ['qa', 'subject', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_prop_concept3d',
    L('Prop — Konsept→Görsel→3D (QA)', 'Prop — Concept→Image→3D (QA)', '道具 — 概念→图像→3D（质量检查）'),
    L(
      'En yüksek kalite: önce referans görsel üretilip onaylanır, sonra görselden 3D yapılır. İki kalite kapısı vardır.',
      'Highest quality: a reference image is generated and approved first, then 3D is made from the image. There are two quality gates.',
      '最高质量：先生成参考图像并通过审核，再由图像生成 3D。流程中共有两道质量关。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'meshy_image_ref' }],
      ['img', 'image.meshy'],
      ['qa_img', 'qa.review', { min_score: 7 }],
      ['gen', 'model.meshy.image3d'],
      ['blender', 'blender.process'],
      ['rig', 'rig.assembly', { engine: 'claude-code' }],
      ['qa', 'qa.review'],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'img', 'prompt'],
      ['img', 'image', 'qa_img', 'subject'],
      ['qa_img', 'subject', 'gen', 'image'],
      ['prompt', 'prompt', 'gen', 'prompt'],
      ['gen', 'model', 'blender', 'model'],
      ['blender', 'model', 'rig', 'model'],
      ['qa_img', 'subject', 'rig', 'image'],
      ['rig', 'model', 'qa', 'subject'],
      ['qa', 'subject', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_character_rig',
    L('Karakter — Riglenmiş (A-pose)', 'Character — Rigged (A-pose)', '角色 — 已绑定（A-pose）'),
    L(
      'İnsansı karakter: A-pose konsept → görsel→3D → rig (yürüme/koşma dahil) → Unreal. Rig yalnızca iki ayaklı insansılarda çalışır.',
      'Humanoid character: A-pose concept → image→3D → rig (walk/run included) → Unreal. Rigging only works on biped humanoids.',
      '人形角色：A-pose 概念图 → 图像→3D → 绑定（含行走/奔跑动画）→ Unreal。绑定仅支持双足人形角色。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'meshy_image_character' }],
      ['img', 'image.meshy', { pose_mode: 'a-pose', aspect_ratio: '3:4' }],
      ['qa_img', 'qa.review'],
      ['gen', 'model.meshy.image3d', { pose_mode: 'a-pose', target_polycount: 0 }],
      ['rig', 'model.meshy.rig'],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'img', 'prompt'],
      ['img', 'image', 'qa_img', 'subject'],
      ['qa_img', 'subject', 'gen', 'image'],
      ['prompt', 'prompt', 'gen', 'prompt'],
      ['gen', 'model', 'rig', 'model'],
      ['rig', 'model', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_sfx',
    L('Ses Efekti (ElevenLabs)', 'Sound Effect (ElevenLabs)', '音效（ElevenLabs）'),
    L(
      'Ses listesindeki satırdan SFX/ambiyans: prompt → ElevenLabs (varyasyonlu) → kalite kontrol → yerel işleme (kırpma, döngü, yükseklik) → Unreal: ses sınıfı, 3B ses, varyasyonlar için rastgele MetaSound.',
      'SFX/ambience from a row in the sound list: prompt → ElevenLabs (with variations) → quality check → local processing (trim, loop, loudness) → Unreal: sound class, 3D audio, a random MetaSound for variations.',
      '音效列表某一行的 SFX/环境音：提示词 → ElevenLabs（含变体）→ 质量检查 → 本地处理（裁剪、循环、响度）→ Unreal：声音类、3D 音频，以及用于变体的随机 MetaSound。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'elevenlabs_sfx' }],
      ['sfx', 'audio.elevenlabs', { variations: 4 }],
      ['qa', 'qa.review', { on_fail: 'continue', max_retries: 1 }],
      ['proc', 'audio.process'],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'sfx', 'prompt'],
      ['sfx', 'audio', 'qa', 'subject'],
      ['qa', 'subject', 'proc', 'audio'],
      ['proc', 'audio', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_music',
    L('Müzik — ElevenLabs Music', 'Music — ElevenLabs Music', '音乐 — ElevenLabs Music'),
    L(
      'Oyun müziği: Proje Kitabı’na uygun müzik tarifi → ElevenLabs Music → yerel işleme (tempo, ölçüde kusursuz döngü, −18 LUFS) → kalite kontrol → Unreal: döngülü SoundWave, müzik ses sınıfı.',
      'Game music: a music description that fits the Project Bible → ElevenLabs Music → local processing (tempo, seamless loop on the bar, −18 LUFS) → quality check → Unreal: looping SoundWave, music sound class.',
      '游戏音乐：符合项目设定集的音乐描述 → ElevenLabs Music → 本地处理（速度、按小节无缝循环、−18 LUFS）→ 质量检查 → Unreal：循环 SoundWave、音乐声音类。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'music_track' }],
      ['music', 'audio.music', { provider: 'elevenlabs' }],
      ['proc', 'audio.process', { purpose: 'music' }],
      ['qa', 'qa.review', { on_fail: 'continue', max_retries: 1 }],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'music', 'prompt'],
      ['music', 'audio', 'proc', 'audio'],
      ['proc', 'audio', 'qa', 'subject'],
      ['qa', 'subject', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_music_local',
    L('Müzik — Yerel ACE-Step (ComfyUI, ücretsiz)', 'Music — Local ACE-Step (ComfyUI, free)', '音乐 — 本地 ACE-Step（ComfyUI，免费）'),
    L(
      'Kendi GPU’nda ücretsiz müzik: müzik tarifi → ComfyUI hazır ACE-Step workflow’u → yerel işleme (tempo, döngü, yükseklik) → kalite kontrol → Unreal.',
      'Free music on your own GPU: music description → the bundled ComfyUI ACE-Step workflow → local processing (tempo, loop, loudness) → quality check → Unreal.',
      '在自己 GPU 上免费生成音乐：音乐描述 → 内置的 ComfyUI ACE-Step 工作流 → 本地处理（速度、循环、响度）→ 质量检查 → Unreal。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'music_track' }],
      ['music', 'audio.music', { provider: 'comfy', workflow: 'builtin:ace_step_music' }],
      ['proc', 'audio.process', { purpose: 'music' }],
      ['qa', 'qa.review', { on_fail: 'continue', max_retries: 1 }],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'music', 'prompt'],
      ['music', 'audio', 'proc', 'audio'],
      ['proc', 'audio', 'qa', 'subject'],
      ['qa', 'subject', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_music_adaptive',
    L('Müzik — Uyarlanabilir (keşif / gerilim / savaş)', 'Music — Adaptive (explore / tension / combat)', '音乐 — 自适应（探索/紧张/战斗）'),
    L(
      'Aynı müziğin üç durumu aynı tempoda ve aynı ölçü sayısında döngü olarak üretilir → Unreal: “State” girişli MetaSound. Oyunda AudioComponent.SetFloatParameter("State", 0…2) ile durumlar arasında yumuşak geçiş.',
      'Three states of the same music are generated as loops at the same tempo and bar count → Unreal: a MetaSound with a “State” input. In game, AudioComponent.SetFloatParameter("State", 0…2) blends smoothly between states.',
      '同一首音乐的三种状态会以相同的速度和相同的小节数生成循环 → Unreal：带“State”输入的 MetaSound。在游戏中，用 AudioComponent.SetFloatParameter("State", 0…2) 在三种状态间平滑过渡。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'music_track' }],
      ['music', 'audio.music', { states: L('keşif, gerilim, savaş', 'explore, tension, combat', '探索、紧张、战斗') }],
      ['proc', 'audio.process', { purpose: 'music', loop: 'yes' }],
      ['qa', 'qa.review', { on_fail: 'continue', max_retries: 0 }],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'music', 'prompt'],
      ['music', 'audio', 'proc', 'audio'],
      ['proc', 'audio', 'qa', 'subject'],
      ['qa', 'subject', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_voice_eleven',
    L('Ses Satırı — Replik + ElevenLabs', 'Voice Line — Line + ElevenLabs', '语音台词 — 台词 + ElevenLabs'),
    L(
      'Karakter repliği: Prompt Motoru repliği yazar → ElevenLabs karakter sesi (Ses kadrosundan) → yerel işleme (kırpma, −18 LUFS) → Unreal: konuşma ses sınıfı, altyazı.',
      'Character line: the Prompt Engine writes the line → ElevenLabs character voice (from the voice cast) → local processing (trim, −18 LUFS) → Unreal: dialogue sound class, subtitles.',
      '角色台词：提示词引擎撰写台词 → ElevenLabs 角色配音（来自配音阵容）→ 本地处理（裁剪、−18 LUFS）→ Unreal：对话声音类、字幕。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'voice_line' }],
      ['voice', 'audio.voice_eleven'],
      ['proc', 'audio.process', { purpose: 'voice' }],
      ['qa', 'qa.review', { on_fail: 'continue', max_retries: 1 }],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'voice', 'prompt'],
      ['voice', 'audio', 'proc', 'audio'],
      ['proc', 'audio', 'qa', 'subject'],
      ['qa', 'subject', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_existing_model',
    L('Mevcut Model → Temizlik → Unreal', 'Existing Model → Cleanup → Unreal', '现有模型 → 清理 → Unreal'),
    L(
      'Elinizdeki modeli (ör. önceki Meshy çıktıları) boyuta ölçekler, bütçeye indirir, kalite kontrolden geçirir ve Unreal\'a aktarır. "Yerel Model" node\'unda dosya yolunu ayarlayın.',
      'Scales a model you already have (e.g. earlier Meshy outputs) to size, reduces it to budget, runs it through the quality check and imports it into Unreal. Set the file path in the "Local Model" node.',
      '把已有模型（如之前的 Meshy 输出）缩放到实际尺寸，精简到面数预算，通过质量检查后导入 Unreal。请设置“本地模型”节点中的文件路径。'
    ),
    [
      ['file', 'model.file'],
      ['blender', 'blender.process'],
      ['qa', 'qa.review', { on_fail: 'continue', max_retries: 0 }],
      ['export', 'export.ue']
    ],
    [
      ['file', 'model', 'blender', 'model'],
      ['blender', 'model', 'qa', 'subject'],
      ['qa', 'subject', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_voice_tts',
    L('Ses Satırı — Replik + TTS', 'Voice Line — Line + TTS', '语音台词 — 台词 + TTS'),
    L(
      'Karakter repliği: Prompt Motoru repliği yazar → OpenAI uyumlu konuşma ucu (OpenAI TTS, Kokoro, LocalAI…) seslendirir → Unreal.',
      'Character line: the Prompt Engine writes the line → an OpenAI-compatible speech endpoint (OpenAI TTS, Kokoro, LocalAI…) voices it → Unreal.',
      '角色台词：提示词引擎撰写台词 → 由 OpenAI 兼容的语音端点（OpenAI TTS、Kokoro、LocalAI…）配音 → Unreal。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'voice_line' }],
      ['voice', 'audio.speech'],
      ['proc', 'audio.process', { purpose: 'voice' }],
      ['qa', 'qa.review', { on_fail: 'continue', max_retries: 1 }],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'voice', 'prompt'],
      ['voice', 'audio', 'proc', 'audio'],
      ['proc', 'audio', 'qa', 'subject'],
      ['qa', 'subject', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_texture_comfy',
    L('Doku — ComfyUI → PBR Materyal (QA)', 'Texture — ComfyUI → PBR Material (QA)', '纹理 — ComfyUI → PBR 材质（质量检查）'),
    L(
      'Malzeme/zemin dokusu: tileable prompt → yerel ComfyUI → kalite kontrol → PBR haritaları (normal, pürüzlülük, AO, yükseklik, ORM) → Unreal: dokular + materyal instance.',
      'Material/ground texture: tileable prompt → local ComfyUI → quality check → PBR maps (normal, roughness, AO, height, ORM) → Unreal: textures + material instance.',
      '材质/地面纹理：可平铺的提示词 → 本地 ComfyUI → 质量检查 → PBR 贴图（法线、粗糙度、AO、高度、ORM）→ Unreal：纹理 + 材质实例。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'comfy_texture' }],
      ['img', 'image.comfyui'],
      ['qa', 'qa.review'],
      ['pbr', 'texture.pbr'],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'img', 'prompt'],
      ['img', 'image', 'qa', 'subject'],
      ['qa', 'subject', 'pbr', 'image'],
      ['pbr', 'image', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_texture_openai',
    L('Doku — OpenAI Uyumlu Görsel → PBR Materyal', 'Texture — OpenAI-Compatible Image → PBR Material', '纹理 — OpenAI 兼容图像 → PBR 材质'),
    L(
      'GPU’suz doku: tileable prompt → OpenAI uyumlu görsel (OpenAI, LocalAI, ağ geçidi) → kalite kontrol → döşenebilir PBR seti → Unreal materyal instance.',
      'Texture without a GPU: tileable prompt → OpenAI-compatible image (OpenAI, LocalAI, a gateway) → quality check → tileable PBR set → Unreal material instance.',
      '无需 GPU 的纹理：可平铺的提示词 → OpenAI 兼容图像（OpenAI、LocalAI、网关）→ 质量检查 → 可平铺 PBR 贴图集 → Unreal 材质实例。'
    ),
    [
      ['asset', 'asset.input'],
      [
        'prompt',
        'prompt.generate',
        { target: 'openai_image', extra: 'Seamless tileable material texture, top-down orthographic, flat even lighting, no objects, no perspective, fills the whole frame.' }
      ],
      ['img', 'image.openai', { size: '1024x1024' }],
      ['qa', 'qa.review', { on_fail: 'continue' }],
      ['pbr', 'texture.pbr', { seamless: 'yes' }],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'img', 'prompt'],
      ['img', 'image', 'qa', 'subject'],
      ['qa', 'subject', 'pbr', 'image'],
      ['pbr', 'image', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_agent_blender',
    L('Ajan — Blender MCP ile Model (QA)', 'Agent — Model with Blender MCP (QA)', '智能体 — 通过 Blender MCP 建模（质量检查）'),
    L(
      'Seçtiğin yapay zekâ Blender MCP üzerinden modeli Blender’da kendisi kurar (parçalar ayrı objeler), GLB kaydeder → Blender temizlik → kalite kontrol → Unreal. Kalite kontrol beğenmezse geri bildirim ajana gider. Blender açık ve BlenderMCP eklentisi bağlı olmalı (Ayarlar → MCP ve dış araçlar).',
      'The AI you pick builds the model in Blender itself through Blender MCP (parts as separate objects) and saves a GLB → Blender cleanup → quality check → Unreal. If the quality check is not happy, feedback goes back to the agent. Blender must be open with the BlenderMCP add-on connected (Settings → MCP and external tools).',
      '你选择的 AI 会通过 Blender MCP 直接在 Blender 中建模（各部件为独立对象）并保存 GLB → Blender 清理 → 质量检查 → Unreal。如果质量检查未通过，反馈会发回智能体。Blender 必须保持打开并已连接 BlenderMCP 插件（设置 → MCP 与外部工具）。'
    ),
    [
      ['asset', 'asset.input'],
      [
        'agent',
        'agent.task',
        {
          task: 'Build {asset} in Blender through the Blender MCP tools as a game-ready low-poly model that matches the asset description and the project bible. Use clean, separate, well-named objects for parts that must move (wheels, doors, lids, levers), apply simple PBR materials, keep the triangle budget, then export the whole model as GLB into the output folder and render a preview PNG there.',
          expect: 'model'
        }
      ],
      ['blender', 'blender.process'],
      ['qa', 'qa.review'],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'agent', 'asset'],
      ['agent', 'model', 'blender', 'model'],
      ['blender', 'model', 'qa', 'subject'],
      ['qa', 'subject', 'export', 'subject']
    ]
  )
]

// Brief'ten otomatik kurulan üretim hatları
PIPELINE_TEMPLATES.push(
  chain(
    'tpl_character_game',
    L('Karakter — Oyuna Hazır (Manny)', 'Character — Game-Ready (Manny)', '角色 — 可直接用于游戏（Manny）'),
    L(
      'A-pose konsept → görsel→3D (bütçeli) → Meshy rig → Blender: Manny kemik adları + bütçeye indirme → kalite kontrol → Unreal: LOD 50/25/10, IK Rig, Manny→karakter retargeter.',
      'A-pose concept → image→3D (on budget) → Meshy rig → Blender: Manny bone names + reduce to budget → quality check → Unreal: LOD 50/25/10, IK Rig, Manny→character retargeter.',
      'A-pose 概念图 → 图像→3D（控制预算）→ Meshy 绑定 → Blender：Manny 骨骼命名 + 精简到面数预算 → 质量检查 → Unreal：LOD 50/25/10、IK Rig、Manny→角色重定向器。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'meshy_image_character' }],
      ['img', 'image.meshy', { pose_mode: 'a-pose', aspect_ratio: '3:4' }],
      ['qa_img', 'qa.review'],
      ['gen', 'model.meshy.image3d', { pose_mode: 'a-pose' }],
      ['rig', 'model.meshy.rig'],
      ['blender', 'blender.process', { skeleton: 'manny', origin: 'keep' }],
      ['qa', 'qa.review', { on_fail: 'continue' }],
      ['export', 'export.ue', { lods: '0.5,0.25,0.1', ik_rig: true }]
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'img', 'prompt'],
      ['img', 'image', 'qa_img', 'subject'],
      ['qa_img', 'subject', 'gen', 'image'],
      ['prompt', 'prompt', 'gen', 'prompt'],
      ['gen', 'model', 'rig', 'model'],
      ['rig', 'model', 'blender', 'model'],
      ['blender', 'model', 'qa', 'subject'],
      ['qa', 'subject', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_vehicle_rig',
    L('Araç — Konsept→3D + Rig → Unreal', 'Vehicle — Concept→3D + Rig → Unreal', '车辆 — 概念→3D + 绑定 → Unreal'),
    L(
      'Araç: referans görsel → kalite kapısı → görsel→3D → Blender (boyut, bütçe, pivot) → montaj ve hareket rigi (tekerlek, kapı, bagaj, efekt noktaları, ezilme bölgeleri, klipler) → kalite kontrol → Unreal (iskeletli mesh, fizik, Anim BP, kit sesleri, araç Blueprint’i).',
      'Vehicle: reference image → quality gate → image→3D → Blender (size, budget, pivot) → assembly and motion rig (wheels, doors, trunk, effect points, crush zones, clips) → quality check → Unreal (skeletal mesh, physics, Anim BP, kit sounds, vehicle Blueprint).',
      '车辆：参考图像 → 质量关 → 图像→3D → Blender（尺寸、面数预算、轴心）→ 装配与运动绑定（车轮、车门、后备箱、特效点、碰撞变形部位、动画片段）→ 质量检查 → Unreal（骨骼网格体、物理资产、动画蓝图、套件音效、车辆蓝图）。'
    ),
    [
      ['asset', 'asset.input'],
      [
        'prompt',
        'prompt.generate',
        {
          target: 'meshy_image_ref',
          extra: 'This is a game vehicle: show the full vehicle from a three-quarter front view, wheels clearly visible and separated from the body, doors and windows readable.'
        }
      ],
      ['img', 'image.meshy', { aspect_ratio: '4:3' }],
      ['qa_img', 'qa.review'],
      ['gen', 'model.meshy.image3d'],
      ['blender', 'blender.process'],
      ['qa', 'qa.review'],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'img', 'prompt'],
      ['img', 'image', 'qa_img', 'subject'],
      ['qa_img', 'subject', 'gen', 'image'],
      ['prompt', 'prompt', 'gen', 'prompt'],
      ['gen', 'model', 'blender', 'model'],
      ['blender', 'model', 'qa', 'subject'],
      ['qa', 'subject', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_engine_dynamic',
    L('Dinamik Motor Sesi (MetaSound)', 'Dynamic Engine Sound (MetaSound)', '动态引擎声（MetaSound）'),
    L(
      'Motor karakteri → farklı devirlerde döngü katmanları (ElevenLabs) → Unreal: RPM + Throttle girişli MetaSound. Oyunda AudioComponent ile devir parametresi verilir.',
      'Engine character → loop layers at different RPMs (ElevenLabs) → Unreal: a MetaSound with RPM + Throttle inputs. In game, the RPM parameter is set with an AudioComponent.',
      '引擎声特征 → 不同转速下的循环层（ElevenLabs）→ Unreal：带 RPM + Throttle 输入的 MetaSound。游戏中通过 AudioComponent 设置转速参数。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'elevenlabs_engine' }],
      ['engine', 'audio.engine'],
      ['qa', 'qa.review', { on_fail: 'continue', max_retries: 1 }],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'engine', 'prompt'],
      ['engine', 'audio', 'qa', 'subject'],
      ['qa', 'subject', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_anim_kimodo',
    L('Animasyon — Kimodo → Karakter', 'Animation — Kimodo → Character', '动画 — Kimodo → 角色'),
    L(
      'Metinden hareket (NVIDIA Kimodo) → Blender: Manny adları + root motion → kalite kontrol (ayak kayması, titreme, hedef hız/yön; kötüyse yeniden üretir) → Unreal: ortak SOMA iskeleti → ana karaktere otomatik retarget.',
      'Motion from text (NVIDIA Kimodo) → Blender: Manny names + root motion → quality check (foot sliding, jitter, target speed/direction; regenerates if bad) → Unreal: shared SOMA skeleton → automatic retarget to the main character.',
      '根据文本生成动作（NVIDIA Kimodo）→ Blender：Manny 骨骼命名 + 根运动 → 质量检查（脚部滑动、抖动、目标速度/方向；不合格会重新生成）→ Unreal：共享 SOMA 骨架 → 自动重定向到主角色。'
    ),
    [
      ['asset', 'asset.input'],
      ['anim', 'anim.kimodo'],
      ['qa', 'qa.review', { on_fail: 'continue', max_retries: 2 }],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'anim', 'asset'],
      ['anim', 'anim', 'qa', 'subject'],
      ['qa', 'subject', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_vfx_sprite',
    'VFX — Sprite/Flipbook',
    L(
      'Duman, toz, kıvılcım gibi parçacık sprite’ı: prompt → görsel (siyah zemin) → kalite kontrol → Unreal doku. Niagara şablonları VFX modülünde.',
      'Particle sprites like smoke, dust, sparks: prompt → image (black background) → quality check → Unreal texture. Niagara templates are in the VFX module.',
      '烟雾、尘埃、火花等粒子精灵图：提示词 → 图像（黑色背景）→ 质量检查 → Unreal 纹理。Niagara 模板位于 VFX 模块中。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'vfx_sprite' }],
      ['img', 'image.meshy', { remove_background: false, pose_mode: '' }],
      ['qa', 'qa.review', { on_fail: 'continue' }],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'img', 'prompt'],
      ['img', 'image', 'qa', 'subject'],
      ['qa', 'subject', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_modular_kit',
    L('Modüler yapı kiti (ızgara)', 'Modular building kit (grid)', '模块化建筑套件（网格体）'),
    L(
      'Bölgenin mimarisine göre döşenebilir doku (ComfyUI) → PBR haritaları → Blender’da ızgaraya oturan duvar / kapı / pencere / zemin / sütun / merdiven parçaları (UCX çarpışmalı) → Unreal: her parça ayrı statik mesh, tek materyal.',
      'A tileable texture matching the region’s architecture (ComfyUI) → PBR maps → grid-snapping wall / door / window / floor / pillar / stairs pieces in Blender (with UCX collision) → Unreal: every piece a separate static mesh, one material.',
      '与区域建筑风格相匹配的可平铺纹理（ComfyUI）→ PBR 贴图 → 在 Blender 中制作对齐网格的墙、门、窗、地板、柱子、楼梯部件（带 UCX 碰撞）→ Unreal：每个部件都是独立的静态网格体，共用一个材质。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'comfy_texture' }],
      ['img', 'image.comfyui'],
      ['qa', 'qa.review', { on_fail: 'continue' }],
      ['pbr', 'texture.pbr'],
      ['kit', 'kit.modular'],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'img', 'prompt'],
      ['img', 'image', 'qa', 'subject'],
      ['qa', 'subject', 'pbr', 'image'],
      ['pbr', 'image', 'kit', 'image'],
      ['kit', 'model', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_terrain',
    L('Arazi (biyom)', 'Terrain (biome)', '地形（生物群系）'),
    L(
      'Bölgenin biyomuna göre Blender’da arazi: yükseklik haritası, erozyon, katman maskesi ve makro renk → Unreal: Nanite arazi mesh’i (karmaşık çarpışma); Landscape için 16 bit PNG ve içe aktarma ölçekleri export klasöründe.',
      'Terrain in Blender by the region’s biome: heightmap, erosion, layer mask and macro color → Unreal: Nanite terrain mesh (complex collision); a 16-bit PNG and import scales for Landscape in the export folder.',
      '按区域生物群系在 Blender 中制作地形：高度图、侵蚀、图层遮罩和宏观颜色 → Unreal：Nanite 地形网格体（复杂碰撞）；导出文件夹中提供 Landscape 用的 16 位 PNG 和导入缩放参数。'
    ),
    [
      ['asset', 'asset.input'],
      ['terrain', 'world.terrain'],
      ['export', 'export.ue']
    ],
    [['terrain', 'model', 'export', 'subject']]
  ),
  chain(
    'tpl_key_art',
    L('Tanıtım — Anahtar görsel (key art)', 'Promo — Key art', '宣传素材 — 主视觉图'),
    L(
      'Mağaza kapsülleri için geniş anahtar görsel: Proje Kitabı’ndan sinematik prompt (metinsiz, konu sol üçte birde, başlık için sağda sakin alan) → OpenAI uyumlu görsel (1536×1024) → kalite kontrol. Sonra Yayın → Mağaza görselleri.',
      'Wide key art for store capsules: a cinematic prompt from the Project Bible (no text, subject on the left third, a calm area on the right for the title) → OpenAI-compatible image (1536×1024) → quality check. Then Release → Store art.',
      '用于商店胶囊图的宽幅主视觉图：根据项目设定集生成电影感提示词（无文字，主体位于左侧三分之一，右侧留出放标题的干净区域）→ OpenAI 兼容图像（1536×1024）→ 质量检查。然后前往“发布 → 商店素材”。'
    ),
    [
      ['asset', 'asset.input'],
      [
        'prompt',
        'prompt.generate',
        {
          target: 'openai_image',
          extra: 'Video game key art, wide cinematic composition, hero subject on the left third, calm area on the right for the title. Absolutely no text, letters, logo or watermark.'
        }
      ],
      ['img', 'image.openai', { size: '1536x1024', quality: 'high' }],
      ['qa', 'qa.review', { on_fail: 'continue' }]
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'img', 'prompt'],
      ['img', 'image', 'qa', 'subject']
    ]
  ),
  chain(
    'tpl_vfx_flipbook',
    L('VFX — Flipbook + Niagara', 'VFX — Flipbook + Niagara', '特效 — 序列帧 + Niagara'),
    L(
      'Efekt görseli → hareketli flipbook atlası (Blender) → flipbook materyali + Niagara sistemi. Davranış asset’in adından seçilir: ateş döngüsü, patlama, kıvılcım, toz, yağmur.',
      'Effect image → animated flipbook atlas (Blender) → flipbook material + Niagara system. The behavior is picked from the asset’s name: fire loop, burst, sparks, dust, rain.',
      '特效图像 → 动画序列帧图集（Blender）→ 序列帧材质 + Niagara 系统。行为根据资产名称选择：火焰循环、爆炸、火花、灰尘、雨。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'vfx_sprite' }],
      ['img', 'image.meshy', { remove_background: false, pose_mode: '' }],
      ['qa', 'qa.review', { on_fail: 'continue' }],
      ['step', 'vfx.flipbook'],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'img', 'prompt'],
      ['img', 'image', 'qa', 'subject'],
      ['qa', 'subject', 'step', 'image'],
      ['step', 'image', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_icon_2d',
    L('İkon — 2D çizim', 'Icon — 2D drawing', '图标 — 2D 绘制'),
    L(
      'Eşya / yetenek ikonu: Proje Kitabı stilinde çizim → kalite kontrol → kare, 512/256/128 px → Unreal UI dokusu.',
      'Item / skill icon: a drawing in the Project Bible style → quality check → square, 512/256/128 px → Unreal UI texture.',
      '物品/技能图标：按项目设定集风格绘制 → 质量检查 → 正方形，512/256/128 px → Unreal UI 纹理。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'icon_2d' }],
      ['img', 'image.meshy', { remove_background: true, pose_mode: '' }],
      ['qa', 'qa.review', { on_fail: 'continue' }],
      ['step', 'image.ui', { use: 'icon' }],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'img', 'prompt'],
      ['img', 'image', 'qa', 'subject'],
      ['qa', 'subject', 'step', 'image'],
      ['step', 'image', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_item_icon3d',
    L('Eşya — 3D model + ikon', 'Item — 3D model + icon', '物品 — 3D 模型 + 图标'),
    L(
      'Konsept → görselden 3D → Blender temizliği → Unreal; aynı modelden tutarlı ışık ve açıyla envanter ikonu da render edilip UI dokusu olarak eklenir.',
      'Concept → image to 3D → Blender cleanup → Unreal; an inventory icon is also rendered from the same model with consistent light and angle and added as a UI texture.',
      '概念图 → 图像→3D → Blender 清理 → Unreal；还会用一致的光照和角度从同一模型渲染物品栏图标，并添加为 UI 纹理。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'meshy_image_ref' }],
      ['img', 'image.meshy'],
      ['qa_img', 'qa.review', { min_score: 7 }],
      ['gen', 'model.meshy.image3d'],
      ['blender', 'blender.process'],
      ['qa', 'qa.review'],
      ['export', 'export.ue'],
      ['icon', 'image.icon_render'],
      ['icon_ui', 'image.ui', { use: 'icon' }],
      ['export_icon', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'img', 'prompt'],
      ['img', 'image', 'qa_img', 'subject'],
      ['qa_img', 'subject', 'gen', 'image'],
      ['prompt', 'prompt', 'gen', 'prompt'],
      ['gen', 'model', 'blender', 'model'],
      ['blender', 'model', 'qa', 'subject'],
      ['qa', 'subject', 'export', 'subject'],
      ['blender', 'model', 'icon', 'model'],
      ['icon', 'image', 'icon_ui', 'image'],
      ['icon_ui', 'image', 'export_icon', 'subject']
    ]
  ),
  chain(
    'tpl_ui_element',
    L('Arayüz öğesi (buton, panel, çerçeve)', 'UI element (button, panel, frame)', 'UI 元素（按钮、面板、边框）'),
    L(
      'Proje stilinde UI öğesi → arka planı ayıkla, kırp, 9-slice kenarlarını bul → Unreal UI dokusu + 9-slice fırça (UMG’de gerilebilir).',
      'A UI element in the project style → remove the background, crop, find 9-slice margins → Unreal UI texture + 9-slice brush (stretchable in UMG).',
      '符合项目风格的 UI 元素：去除背景、裁剪、检测九宫格边距 → Unreal UI 纹理 + 九宫格画刷（可在 UMG 中拉伸）。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'ui_element' }],
      ['img', 'image.meshy', { remove_background: false, pose_mode: '' }],
      ['qa', 'qa.review', { on_fail: 'continue' }],
      ['step', 'image.ui', { use: 'ui' }],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'img', 'prompt'],
      ['img', 'image', 'qa', 'subject'],
      ['qa', 'subject', 'step', 'image'],
      ['step', 'image', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_sprite_2d',
    '2D sprite (Paper2D)',
    L(
      '2D oyun karakteri / nesnesi → arka planı ayıkla, kırp (piksel sanatında keskin ölçekleme) → Unreal Paper2D sprite.',
      '2D game character / object → remove the background, crop (sharp scaling for pixel art) → Unreal Paper2D sprite.',
      '2D 游戏角色/物件 → 去除背景、裁剪（像素画使用锐利缩放）→ Unreal Paper2D 精灵。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'sprite_2d' }],
      ['img', 'image.meshy', { remove_background: true, pose_mode: '' }],
      ['qa', 'qa.review', { on_fail: 'continue' }],
      ['step', 'image.ui', { use: 'sprite' }],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'img', 'prompt'],
      ['img', 'image', 'qa', 'subject'],
      ['qa', 'subject', 'step', 'image'],
      ['step', 'image', 'export', 'subject']
    ]
  ),
  chain(
    'tpl_tileset_2d',
    '2D tileset (Paper2D)',
    L(
      'Biyom / malzeme tileset’i → tam karo ızgarasına oturt → Unreal Paper2D tileset (Tile Map’te boyanabilir).',
      'Biome / material tileset → snap to an exact tile grid → Unreal Paper2D tileset (paintable in a Tile Map).',
      '生物群系/材质瓦片集 → 对齐到精确的瓦片网格 → Unreal Paper2D 瓦片集（可在 Tile Map 中绘制）。'
    ),
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'tileset_2d' }],
      ['img', 'image.meshy', { remove_background: false, pose_mode: '' }],
      ['qa', 'qa.review', { on_fail: 'continue' }],
      ['step', 'image.ui', { use: 'tileset', tile: 32 }],
      ['export', 'export.ue']
    ],
    [
      ['asset', 'asset', 'prompt', 'asset'],
      ['prompt', 'prompt', 'img', 'prompt'],
      ['img', 'image', 'qa', 'subject'],
      ['qa', 'subject', 'step', 'image'],
      ['step', 'image', 'export', 'subject']
    ]
  )
)

/** Asset türüne/rolüne göre önerilen hat */
export function suggestPipeline(a: { kind: string; role?: string; dynamic?: unknown; category?: string }): string {
  if (a.dynamic) return 'tpl_engine_dynamic'
  switch (a.kind) {
    case 'character':
      return 'tpl_character_game'
    case 'creature':
      return 'tpl_prop_concept3d'
    case 'vehicle':
      return 'tpl_vehicle_rig'
    case 'music':
      return 'tpl_music'
    case 'sfx':
      return /voice|dialog|replik|konuşma|vo_/i.test(`${a.role ?? ''} ${a.category ?? ''}`) ? 'tpl_voice_tts' : 'tpl_sfx'
    case 'texture':
      return 'tpl_texture_comfy'
    case 'vfx':
      return 'tpl_vfx_flipbook'
    case 'icon':
      return 'tpl_icon_2d'
    case 'ui':
      return 'tpl_ui_element'
    case 'sprite':
      return 'tpl_sprite_2d'
    case 'tileset':
      return 'tpl_tileset_2d'
    case 'animation':
      return 'tpl_anim_kimodo'
    case 'weapon':
      return 'tpl_item_icon3d'
    case 'model':
    default:
      return 'tpl_prop_concept3d'
  }
}

export function defaultBible(): Bible {
  return {
    projectName: '',
    genre: '',
    setting: '',
    loreSummary: '',
    artDirection: '',
    realism: 'Stylized-realistic, PBR',
    moodKeywords: [],
    forbidden: ['text', 'logos', 'brand names'],
    audioDirection: '',
    palette: [],
    materials: [],
    categories: [],
    technical: {
      defaultTriBudget: 8000,
      textureRes: '2k',
      pbr: true,
      ueContentRoot: '/Game/AssetForge',
      ueLayout: 'organized',
      masterMaterial: '',
      texelDensity: 512,
      naming: { staticMesh: 'SM_', skeletalMesh: 'SK_', texture: 'T_', materialInstance: 'MI_', sound: 'S_' }
    }
  }
}

export function defaultProject(name: string): Project {
  return {
    version: 1,
    name,
    bible: defaultBible(),
    assets: [],
    pipelines: PIPELINE_TEMPLATES.map((p) => structuredClone(p))
  }
}

/** "4x4x0.3", "1,80 m (ayarlanabilir)", "0,5 m / 15 kg" → metre cinsinden boyutlar */
export function parseSizeMeters(size: string): number[] {
  if (!size) return []
  const head = size.split('/')[0].replace(/,/g, '.')
  const nums = head.match(/\d+(?:\.\d+)?/g)
  if (!nums) return []
  const values = nums.map(Number).filter((n) => n > 0)
  if (/\bcm\b/i.test(head)) return values.map((v) => v / 100)
  return values
}

/** Sahnede gerçek ölçüsü olan türler: boyut alanı boşsa ölçü açıklamadan okunur */
const SIZED_KINDS = new Set(['model', 'character', 'creature', 'vehicle', 'weapon'])
// Ölçü sözcüğü (sözcük sonunda biter: "boyalı" boy sayılmasın)
const SIZE_WORD = '(?:boy(?:u|unda|utunda)?|uzun(?:lu[ğg]u(?:nda)?)?|y[üu]ksek(?:li[ğg]i(?:nde)?)?|geni[şs](?:li[ğg]i(?:nde)?)?|[çc]ap(?:ı|ında)?|tall|long|high|wide|length|height|diameter)(?!\\p{L})'
const SIZE_NUM = '(\\d+(?:[.,]\\d+)?)\\s*(cm|m(?:etre|eter)?s?)(?!\\p{L})'

/**
 * Açıklamadaki ölçü: "yaklaşık 0,9 m boyunda" → "0,9 m", "1.2 m long" → "1.2 m", "120 × 60 × 80 cm" aynen. Tek sayı
 * yalnızca bir ölçü sözcüğüyle birlikte alınır; "10 m menzil", "3 m ileride", "6-8k üçgen" boyut sanılmaz. Yoksa ''.
 */
export function sizeFromText(text: string): string {
  if (!text) return ''
  const t = text.replace(/\s+/g, ' ')
  const dims = t.match(/(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)(?:\s*[x×]\s*(\d+(?:[.,]\d+)?))?\s*(cm|m)(?!\p{L})/iu)
  if (dims) return dims[0]
  const m = t.match(new RegExp(`${SIZE_NUM}\\s*(?:\\S+\\s+)?${SIZE_WORD}`, 'iu')) ?? t.match(new RegExp(`${SIZE_WORD}\\s*(?:\\S+\\s+){0,2}?${SIZE_NUM}`, 'iu'))
  if (!m) return ''
  return `${m[1]} ${/^cm$/i.test(m[2]) ? 'cm' : 'm'}`
}

/** Asset'in ölçüsü: boyut alanı; boşsa (fiziksel türlerde) açıklamada yazan ölçü. Brief kitlerinde alan çoğu kez boş kalıyordu. */
export function assetSize(a: { kind: string; size?: string; description?: string }): string {
  if (a.size?.trim()) return a.size
  return SIZED_KINDS.has(a.kind) ? sizeFromText(a.description ?? '') : ''
}

/** "1-4K + Nanite yok" → 4000, "12000" → 12000 */
export function parseTriBudget(text: string): number {
  if (!text) return 0
  let best = 0
  for (const m of text.replace(/,/g, '.').matchAll(/(\d+(?:\.\d+)?)\s*([kK])?/g)) {
    const v = Number(m[1]) * (m[2] ? 1000 : 1)
    if (v > best) best = v
  }
  return Math.round(best)
}

/** Türkçe karakterleri sadeleştirip PascalCase güvenli isim üretir. */
export function safeName(s: string): string {
  const map: Record<string, string> = { ç: 'c', Ç: 'C', ğ: 'g', Ğ: 'G', ı: 'i', İ: 'I', ö: 'o', Ö: 'O', ş: 's', Ş: 'S', ü: 'u', Ü: 'U', â: 'a', î: 'i', û: 'u' }
  const ascii = s
    .replace(/[çÇğĞıİöÖşŞüÜâîû]/g, (c) => map[c] ?? c)
    .normalize('NFKD')
    .replace(/[^\p{ASCII}]/gu, '')
  return ascii
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join('')
    .slice(0, 48)
}

export function assetBaseName(asset: { id: string; name: string }): string {
  const code = asset.id.replace(/[^A-Za-z0-9]/g, '')
  const n = safeName(asset.name)
  return code ? `${code}_${n}` : n
}
