// SPDX-License-Identifier: AGPL-3.0-only
// AssetForge'un bütün sayfaları ve stüdyoları kısaca: web sürümünde masaüstüne kalan sayfaların tanıtımı
// (components/DesktopPreview.tsx) ve giriş ekranındaki "neler var" listesi aynı yerden okur. Ekran görüntüleri sitenin
// shots/ klasöründe (scripts/landing.mjs APP_SHOTS); web sürümü app/ altında olduğu için ../shots/.
import { getLang, L } from '../../../shared/i18n'
import type { IconName } from '../components/icons'

export interface PageTour {
  lead: string
  points: string[]
  /** shots/ altındaki ekran görüntüsü (yoksa görselsiz) */
  shot?: string
}

/** Web sürümünde açılmayan, masaüstünde çalışan sayfalar */
export const DESKTOP_TOUR: Record<string, PageTour> = {
  home: {
    lead: L(
      'Oyununun neye ihtiyacı olduğunu yaz; Atölye bir plan çıkarır, asset listesine çevirir ve üretimi başlatır.',
      'Write what your game needs; the Workshop drafts a plan, turns it into an asset list and starts production.',
      '写下你的游戏需要什么；工作台会起草一份计划，转成资产清单，并开始生成。'
    ),
    points: [
      L('Sohbetle brief: tür, stil, bütçe, platform', 'Brief by chat: genre, style, budget, platform', '通过对话填写需求简报：类型、风格、预算、平台'),
      L('Oyunundan 4–10 görselle öğrenilen tasarım dili', 'A design language learned from 4–10 images of your game', '从你的游戏 4–10 张图像中提炼的设计语言'),
      L('Rehberli ya da otomatik üretim', 'Guided or automatic production', '引导式或自动生成'),
      L('Yapımcı asistanı her sayfada yanında', 'The producer assistant on every page', '每个页面都有制作人助手')
    ],
    shot: 'home'
  },
  jobs: {
    lead: L(
      'Her asset adım adım üretilir: konsept, model, temizlik, kalite kontrol ve Unreal’e teslim. Hepsini canlı izlersin.',
      'Every asset is produced step by step: concept, model, cleanup, quality check and delivery into Unreal. You watch it live.',
      '每个资产都分步骤生成：概念、模型、清理、质量检查和交付到 Unreal。整个过程可以实时查看。'
    ),
    points: [
      L('Adım adım zaman çizelgesi ve maliyet', 'Step-by-step timeline and cost', '分步骤时间线和费用'),
      L('Tutmayan sonuç durdurulur, en iyi deneme korunur', 'Misses are stopped, the best attempt is kept', '不达标的结果会停止生成，并保留最佳尝试'),
      L('Toplu üretim ve yeniden deneme', 'Batch production and retries', '批量生成与重试'),
      L('Her sayfadan izlenen küçük üretim penceresi', 'A small production window you can follow from any page', '任意页面都能跟踪的小型生成窗口')
    ],
    shot: 'jobs'
  },
  library: {
    lead: L(
      'Üretilen her model, doku, ses ve animasyon tek yerde: önizle, karşılaştır, Unreal’de nerede olduğunu denetle.',
      'Every produced model, texture, sound and animation in one place: preview, compare and check where it is in Unreal.',
      '所有已生成的模型、纹理、声音和动画集中在一处：预览、对比，并检查它们在 Unreal 中的位置。'
    ),
    points: [
      L('3B önizleme ve sürümler', '3D preview and versions', '3D 预览和版本'),
      L('Unreal’ı denetle: yerinde, taşınmış, eksik', 'Check Unreal: in place, moved, missing', '检查 Unreal：原位、已移动、缺失'),
      L('Kalite puanı ve model karnesi', 'Quality score and the model scorecard', '质量评分和模型评分卡')
    ],
    shot: 'quality'
  },
  anim: {
    lead: L(
      'Karakterine hareket seti: metinden hareket, durum makinesi ve Unreal Animation Blueprint’e kadar.',
      'A motion set for your character: text to motion, a state machine and all the way to an Unreal Animation Blueprint.',
      '为角色准备整套动作：从文本生成动作、构建状态机，直到输出 Unreal 动画蓝图。'
    ),
    points: [
      L('Metinden hareket (yerel model)', 'Text to motion (local model)', '文本生成动作（本地模型）'),
      L('Tür profiline göre temel hareketler', 'Base moves from the genre profile', '按类型配置提供的基础动作'),
      L('Unreal’de hazır durum makinesi', 'A ready state machine in Unreal', 'Unreal 中开箱即用的状态机')
    ],
    shot: 'anim'
  },
  sound: {
    lead: L(
      'Ses Stüdyosu, Beat Maker, SFX Lab ve ortam sesi: oyunun bütün sesleri tek yerde, Unreal’e hazır.',
      'Sound Studio, Beat Maker, SFX Lab and ambience: every sound of your game in one place, ready for Unreal.',
      '音频、节拍、音效和环境音：游戏的所有声音集中在一处，可直接用于 Unreal。'
    ),
    points: [
      L('Metinden ses efekti ve konuşma', 'Sound effects and speech from text', '从文本生成音效和语音'),
      L('Döngü ve ritim üretici', 'Loop and beat maker', '循环与节拍制作'),
      L('Katmanlı ortam sesi', 'Layered ambience', '分层环境音'),
      L('Unreal ses sınıfları ve Sound Cue', 'Unreal sound classes and Sound Cues', 'Unreal 声音类与 Sound Cue')
    ],
    shot: 'sound'
  },
  music: {
    lead: L(
      'Oyununun müziği: tema, katmanlı döngüler ve duruma göre değişen müzik.',
      'Your game’s music: themes, layered loops and music that follows the game state.',
      '你的游戏音乐：主题曲、分层循环，以及随游戏状态变化的音乐。'
    ),
    points: [
      L('Sahne ve duygu ile müzik', 'Music by scene and mood', '按场景和情绪配乐'),
      L('Kesintisiz döngüler', 'Seamless loops', '无缝循环'),
      L('Unreal’e MetaSound olarak', 'Into Unreal as MetaSounds', '以 MetaSound 形式导入 Unreal')
    ],
    shot: 'music'
  },
  uistudio: {
    lead: L(
      'Menüler, HUD ve ekranlar: tasarla, oyunun stiline uydur ve Unreal UMG olarak al.',
      'Menus, HUD and screens: design them, match your game’s style and get them as Unreal UMG.',
      '菜单、HUD 和界面：设计并贴合你的游戏风格，再以 Unreal UMG 交付。'
    ),
    points: [
      L('Ekran düzeni ve bileşenler', 'Screen layout and components', '界面布局和组件'),
      L('Oyunun stiline göre görseller', 'Art that follows your game’s style', '贴合游戏风格的美术'),
      L('Unreal UMG widget’ları', 'Unreal UMG widgets', 'Unreal UMG 控件')
    ],
    shot: 'uistudio'
  },
  texture: {
    lead: L(
      'Dokular ve malzemeler: döşenebilir PBR dokular, renk rampaları ve Unreal malzemeleri.',
      'Textures and materials: tileable PBR textures, color ramps and Unreal materials.',
      '纹理和材质：可平铺的 PBR 纹理、颜色渐变和 Unreal 材质。'
    ),
    points: [
      L('Metinden döşenebilir doku', 'Tileable textures from text', '从文本生成可平铺纹理'),
      L('PBR haritaları (normal, pürüzlülük…)', 'PBR maps (normal, roughness…)', 'PBR 贴图（法线、粗糙度…）'),
      L('Unreal Material Instance', 'Unreal Material Instances', 'Unreal 材质实例')
    ],
    shot: 'texture'
  },
  vfx: {
    lead: L(
      'Ateş, duman, büyü, patlama: Niagara efektleri için doku ve ayarlar.',
      'Fire, smoke, magic, explosions: textures and settings for Niagara effects.',
      '火焰、烟雾、魔法、爆炸：Niagara 特效所需的纹理和设置。'
    ),
    points: [
      L('Efekt dokuları ve sprite sayfaları', 'Effect textures and flipbooks', '特效纹理和 Flipbook'),
      L('Hazır Niagara ayarları', 'Ready Niagara settings', '预置的 Niagara 设置'),
      L('Unreal’de önizleme', 'Preview in Unreal', '在 Unreal 中预览')
    ],
    shot: 'vfx'
  },
  pixel: {
    lead: L(
      'Piksel sanat: yapay zekâyla sprite ve animasyon, piksel teknikleri ve oyuna hazır sprite sayfası.',
      'Pixel art: sprites and animation with AI, pixel techniques and a game-ready sprite sheet.',
      '像素画：用 AI 制作精灵和动画，配合像素画技法，输出可直接用于游戏的精灵图集。'
    ),
    points: [
      L('Yapay zekâyla sprite ve kare kare animasyon', 'Sprites and frame-by-frame animation with AI', '用 AI 制作精灵和逐帧动画'),
      L('Dithering, dış çizgi, temizlik', 'Dithering, outline, cleanup', '抖动、描边、清理'),
      L('Kare süreleri ve etiketler', 'Frame timing and tags', '帧时长和标签')
    ],
    shot: 'pixel-ai'
  },
  release: {
    lead: L(
      'Oyununu paketle: Unreal derlemesi, ekran görüntüleri, tanıtım metinleri ve fragman.',
      'Package your game: the Unreal build, screenshots, store texts and a trailer.',
      '打包你的游戏：Unreal 构建、截图、商店文案和预告片。'
    ),
    points: [
      L('Tek tıkla Unreal paketleme', 'One-click Unreal packaging', '一键打包 Unreal'),
      L('Mağaza metinleri ve görseller', 'Store texts and images', '商店文案和图片'),
      L('Fragman', 'Trailer', '预告片')
    ]
  }
}

/** Ekran görüntüsünün adresi: web sürümü sitenin app/ klasöründe, görüntüler ../shots/ (Türkçe arayüzde shots/tr/) */
export const tourShot = (name: string): string => `../shots/${getLang() === 'tr' ? 'tr/' : ''}${name}.webp`

/** Giriş ekranında: ücretsiz hesapla açılan her şey */
export const EVERYTHING: { icon: IconName; label: string }[] = [
  { icon: 'chat', label: L('Atölye', 'Workshop', '工作台') },
  { icon: 'spark', label: L('Oyun tasarımı', 'Game design', '游戏设计') },
  { icon: 'quill', label: L('Hikâye', 'Story', '故事') },
  { icon: 'globe', label: L('Evren', 'World', '世界') },
  { icon: 'list', label: L('Oyun verisi', 'Game data', '游戏数据') },
  { icon: 'cube', label: L('3B model ve kitler', '3D models and kits', '3D 模型和套件') },
  { icon: 'texture', label: L('Doku ve malzeme', 'Textures and materials', '纹理和材质') },
  { icon: 'anim', label: L('Animasyon', 'Animation', '动画') },
  { icon: 'sliders', label: L('Ses ve SFX', 'Sound and SFX', '音频和音效') },
  { icon: 'music', label: L('Müzik', 'Music', '音乐') },
  { icon: 'fire', label: L('VFX', 'VFX', '特效') },
  { icon: 'uistudio', label: L('Arayüz (UI)', 'UI', '界面') },
  { icon: 'pixel', label: L('Piksel sanat', 'Pixel art', '像素画') },
  { icon: 'gauge', label: L('Kalite kontrol', 'Quality checks', '质量检查') },
  { icon: 'check', label: L('Unreal’e teslim', 'Delivery into Unreal', '交付到 Unreal') },
  { icon: 'play', label: L('Yayın ve fragman', 'Release and trailer', '发布与预告片') }
]
