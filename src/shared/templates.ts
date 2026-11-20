// SPDX-License-Identifier: AGPL-3.0-only
import type { Bible, Pipeline, PipelineEdge, PipelineNode, Project } from './types'
import { defaultParams } from './nodes'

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
    'Prop — Metin→3D (QA)',
    'Hızlı prop/yapı parçası: prompt → Meshy metin→3D (dokulu) → Blender temizlik → kalite kontrol → Unreal.',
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
    'Prop — Konsept→Görsel→3D (QA)',
    'En yüksek kalite: önce referans görsel üretilip onaylanır, sonra görselden 3D yapılır. İki kalite kapısı vardır.',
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
    'Karakter — Riglenmiş (A-pose)',
    'İnsansı karakter: A-pose konsept → görsel→3D → rig (yürüme/koşma dahil) → Unreal. Rig yalnızca iki ayaklı insansılarda çalışır.',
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
    'Ses Efekti (ElevenLabs)',
    'Ses listesindeki satırdan SFX/ambiyans: prompt → ElevenLabs (varyasyonlu) → kalite kontrol → yerel işleme (kırpma, döngü, yükseklik) → Unreal: ses sınıfı, 3B ses, varyasyonlar için rastgele MetaSound.',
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
    'Müzik — ElevenLabs Music',
    'Oyun müziği: Proje Kitabı’na uygun müzik tarifi → ElevenLabs Music → yerel işleme (tempo, ölçüde kusursuz döngü, −18 LUFS) → kalite kontrol → Unreal: döngülü SoundWave, müzik ses sınıfı.',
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
    'Müzik — Yerel ACE-Step (ComfyUI, ücretsiz)',
    'Kendi GPU’nda ücretsiz müzik: müzik tarifi → ComfyUI hazır ACE-Step workflow’u → yerel işleme (tempo, döngü, yükseklik) → kalite kontrol → Unreal.',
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
    'Müzik — Uyarlanabilir (keşif / gerilim / savaş)',
    'Aynı müziğin üç durumu aynı tempoda ve aynı ölçü sayısında döngü olarak üretilir → Unreal: “State” girişli MetaSound. Oyunda AudioComponent.SetFloatParameter("State", 0…2) ile durumlar arasında yumuşak geçiş.',
    [
      ['asset', 'asset.input'],
      ['prompt', 'prompt.generate', { target: 'music_track' }],
      ['music', 'audio.music', { states: 'keşif, gerilim, savaş' }],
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
    'Ses Satırı — Replik + ElevenLabs',
    'Karakter repliği: Prompt Motoru repliği yazar → ElevenLabs karakter sesi (Ses kadrosundan) → yerel işleme (kırpma, −18 LUFS) → Unreal: konuşma ses sınıfı, altyazı.',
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
    'Mevcut Model → Temizlik → Unreal',
    'Elinizdeki modeli (ör. önceki Meshy çıktıları) boyuta ölçekler, bütçeye indirir, kalite kontrolden geçirir ve Unreal\'a aktarır. "Yerel Model" node\'unda dosya yolunu ayarlayın.',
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
    'Ses Satırı — Replik + TTS',
    'Karakter repliği: Prompt Motoru repliği yazar → OpenAI uyumlu konuşma ucu (OpenAI TTS, Kokoro, LocalAI…) seslendirir → Unreal.',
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
    'Doku — ComfyUI → PBR Materyal (QA)',
    'Malzeme/zemin dokusu: tileable prompt → yerel ComfyUI → kalite kontrol → PBR haritaları (normal, pürüzlülük, AO, yükseklik, ORM) → Unreal: dokular + materyal instance.',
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
    'Doku — OpenAI Uyumlu Görsel → PBR Materyal',
    'GPU’suz doku: tileable prompt → OpenAI uyumlu görsel (OpenAI, LocalAI, ağ geçidi) → kalite kontrol → döşenebilir PBR seti → Unreal materyal instance.',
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
    'Ajan — Blender MCP ile Model (QA)',
    'Seçtiğin yapay zekâ Blender MCP üzerinden modeli Blender’da kendisi kurar (parçalar ayrı objeler), GLB kaydeder → Blender temizlik → kalite kontrol → Unreal. Kalite kontrol beğenmezse geri bildirim ajana gider. Blender açık ve BlenderMCP eklentisi bağlı olmalı (Ayarlar → MCP).',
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
    'Karakter — Oyuna Hazır (Manny)',
    'A-pose konsept → görsel→3D (bütçeli) → Meshy rig → Blender: Manny kemik adları + bütçeye indirme → kalite kontrol → Unreal: LOD 50/25/10, IK Rig, Manny→karakter retargeter.',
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
    'Araç — Konsept→3D + Rig → Unreal',
    'Araç: referans görsel → kalite kapısı → görsel→3D → Blender (boyut, bütçe, pivot) → montaj ve hareket rigi (tekerlek, kapı, bagaj, efekt noktaları, ezilme bölgeleri, klipler) → kalite kontrol → Unreal (iskeletli mesh, fizik, Anim BP, kit sesleri, araç Blueprint’i).',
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
    'Dinamik Motor Sesi (MetaSound)',
    'Motor karakteri → farklı devirlerde döngü katmanları (ElevenLabs) → Unreal: RPM + Throttle girişli MetaSound. Oyunda AudioComponent ile devir parametresi verilir.',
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
    'Animasyon — Kimodo → Karakter',
    'Metinden hareket (NVIDIA Kimodo) → Blender: Manny adları + root motion → kalite kontrol (ayak kayması, titreme, hedef hız/yön; kötüyse yeniden üretir) → Unreal: ortak SOMA iskeleti → ana karaktere otomatik retarget.',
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
    'Duman, toz, kıvılcım gibi parçacık sprite’ı: prompt → görsel (siyah zemin) → kalite kontrol → Unreal doku. Niagara şablonları VFX modülünde.',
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
    'Modüler yapı kiti (ızgara)',
    'Bölgenin mimarisine göre döşenebilir doku (ComfyUI) → PBR haritaları → Blender’da ızgaraya oturan duvar / kapı / pencere / zemin / sütun / merdiven parçaları (UCX çarpışmalı) → Unreal: her parça ayrı statik mesh, tek materyal.',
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
    'Arazi (biyom)',
    'Bölgenin biyomuna göre Blender’da arazi: yükseklik haritası, erozyon, katman maskesi ve makro renk → Unreal: Nanite arazi mesh’i (karmaşık çarpışma); Landscape için 16 bit PNG ve içe aktarma ölçekleri export klasöründe.',
    [
      ['asset', 'asset.input'],
      ['terrain', 'world.terrain'],
      ['export', 'export.ue']
    ],
    [['terrain', 'model', 'export', 'subject']]
  ),
  chain(
    'tpl_key_art',
    'Tanıtım — Anahtar görsel (key art)',
    'Mağaza kapsülleri için geniş anahtar görsel: Proje Kitabı’ndan sinematik prompt (metinsiz, konu sol üçte birde, başlık için sağda sakin alan) → OpenAI uyumlu görsel (1536×1024) → kalite kontrol. Sonra Yayın → Mağaza görselleri.',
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
    'VFX — Flipbook + Niagara',
    'Efekt görseli → hareketli flipbook atlası (Blender) → flipbook materyali + Niagara sistemi. Davranış asset’in adından seçilir: ateş döngüsü, patlama, kıvılcım, toz, yağmur.',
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
    'İkon — 2D çizim',
    'Eşya / yetenek ikonu: Proje Kitabı stilinde çizim → kalite kontrol → kare, 512/256/128 px → Unreal UI dokusu.',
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
    'Eşya — 3D model + ikon',
    'Konsept → görselden 3D → Blender temizliği → Unreal; aynı modelden tutarlı ışık ve açıyla envanter ikonu da render edilip UI dokusu olarak eklenir.',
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
    'Arayüz öğesi (buton, panel, çerçeve)',
    'Proje stilinde UI öğesi → arka planı ayıkla, kırp, 9-slice kenarlarını bul → Unreal UI dokusu + 9-slice fırça (UMG’de gerilebilir).',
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
    '2D oyun karakteri / nesnesi → arka planı ayıkla, kırp (piksel sanatında keskin ölçekleme) → Unreal Paper2D sprite.',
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
    'Biyom / malzeme tileset’i → tam karo ızgarasına oturt → Unreal Paper2D tileset (Tile Map’te boyanabilir).',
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
