// SPDX-License-Identifier: AGPL-3.0-only
// Oyunun tasarım dili ve konuşarak üretim. Elinde oyunu olan kullanıcı tasarımlarını yükler: kaç görsel gerektiği
// burada (REF_SLOTS), görsel analiz Proje Kitabı'na bir StyleProfile yazar. Sıfırdan başlayan aynı profili birkaç
// seçimle kurar. Yönetmen (src/main/providers/brief.ts) bu profili, oyun türünün aralıklarını (GENRE_PROFILES: üçgen
// bütçeleri, temel animasyon / ses / efekt setleri, hazır hatlar) ve her asset türü için soru listesini (PLAYBOOKS)
// sistem metninde görür. Otomatik modda soru sormaz: eksikleri bunlardan doldurup kiti tek seferde çıkarır.
import type { AssetKind, Bible, BriefMode, StyleProfile, TextureRes } from './types'
import { L } from './i18n'

// ---------------------------------------------------------------------------
// Tanıma için gereken görseller

export type RefSlotId = 'characters' | 'environment' | 'props' | 'ui' | 'vfx'

export interface RefSlot {
  id: RefSlotId
  label: string
  hint: string
  min: number
  recommended: number
}

export function refSlots(): RefSlot[] {
  return [
    {
      id: 'characters',
      label: L('Karakterler ve yaratıklar', 'Characters and creatures', '角色与生物'),
      hint: L(
        'Konsept, model ya da oyun içi ekran görüntüsü; mümkünse önden ve yandan',
        'Concept, model or in-game screenshot; front and side if you can',
        '概念图、模型或游戏内截图；尽量提供正面和侧面'
      ),
      min: 2,
      recommended: 3
    },
    {
      id: 'environment',
      label: L('Ortam ve sahne', 'Environment and scenes', '环境与场景'),
      hint: L('Oyun içi ekran görüntüsü, seviye, arka plan', 'In-game screenshot, level, background', '游戏内截图、关卡、背景'),
      min: 1,
      recommended: 3
    },
    {
      id: 'props',
      label: L('Eşya ve prop', 'Items and props', '物品与道具'),
      hint: L('Silah, araç, toplanabilir eşya, yapı', 'Weapon, vehicle, pickup, building', '武器、车辆、可拾取物品、建筑'),
      min: 1,
      recommended: 2
    },
    { id: 'ui', label: L('Arayüz', 'Interface', '界面'), hint: L('HUD, menü, ikonlar (varsa)', 'HUD, menus, icons (if you have them)', 'HUD、菜单、图标（如果有）'), min: 0, recommended: 1 },
    {
      id: 'vfx',
      label: L('Efektler', 'Effects', '特效'),
      hint: L('Büyü, patlama, vuruş anı (varsa)', 'Spells, explosions, hit moments (if you have them)', '法术、爆炸、命中瞬间（如果有）'),
      min: 0,
      recommended: 1
    }
  ]
}

/** Tanımanın güvenilir olması için en az / önerilen / en çok görsel (tek görsel isteğine sığacak kadar) */
export const REF_MIN = 4
export const REF_RECOMMENDED = 10
export const REF_MAX = 16

export interface RefStatus {
  total: number
  /** 'none' = hiç yok; 'low' = en azın altında; 'ok' = en az tamam; 'good' = önerilen tamam */
  level: 'none' | 'low' | 'ok' | 'good'
  /** En azını tutturmamış bölmeler */
  missing: RefSlotId[]
  /** Fazla görsel: REF_MAX üstü analize girmez */
  over: number
}

export function refStatus(counts: Partial<Record<RefSlotId, number>>): RefStatus {
  const slots = refSlots()
  const total = slots.reduce((n, s) => n + Math.max(0, counts[s.id] ?? 0), 0)
  const missing = slots.filter((s) => (counts[s.id] ?? 0) < s.min).map((s) => s.id)
  const level = total === 0 ? 'none' : total < REF_MIN || missing.length ? 'low' : total < REF_RECOMMENDED ? 'ok' : 'good'
  return { total, level, missing, over: Math.max(0, total - REF_MAX) }
}

// ---------------------------------------------------------------------------
// Tür profilleri: oyun türüne göre doğru aralıklar

export type Range = [number, number]

export interface GenreProfile {
  id: string
  label: string
  /** Serbest tür metninde bu profili açıkça gösteren sözcükler (Proje Kitabı → tür) */
  match: RegExp
  /** Zayıf ipuçları (macera, fantastik…): yalnız başına da seçtirir, ama güçlü bir sözcüğü geçemez */
  hint?: RegExp
  /** Güçlü sözcüğün puanı (varsayılan 3). 2D, boyutu değiştirdiği için her şeyin önüne geçer. */
  weight?: number
  dimension: '3d' | '2d'
  /** Üçgen aralıkları (2D'de 0) */
  tris: { hero: Range; npc: Range; creature: Range; vehicle: Range; prop: Range }
  textureRes: TextureRes
  /** Oynanabilir karakterin temel animasyon seti (İngilizce klip adları) */
  animations: string[]
  /** Temel ses seti */
  audio: string[]
  /** Temel efekt seti */
  vfx: string[]
  /** Bu türde tercih edilen hazır hat (yoksa src/shared/templates.ts suggestPipeline) */
  pipelines: Partial<Record<AssetKind, string>>
  /** Yönetmene İngilizce not */
  notes: string
}

const T = (hero: Range, npc: Range, creature: Range, vehicle: Range, prop: Range) => ({ hero, npc, creature, vehicle, prop })
const NONE: Range = [0, 0]

export function genreProfiles(): GenreProfile[] {
  return [
    {
      id: 'pixel2d',
      label: L('2D / piksel / platform', '2D / pixel / platformer', '2D / 像素 / 平台跳跃'),
      match: /pixel|piksel|\b2d\b|2 ?boyut|(?<!(?:cross|multi)[- ]?|çapraz |çok )platform(?!lu|lar|s\b)|metroidvania|side.?scroll|sprite/i,
      hint: /retro|8.?bit|16.?bit/i,
      weight: 10,
      dimension: '2d',
      tris: T(NONE, NONE, NONE, NONE, NONE),
      textureRes: '1k',
      animations: ['idle', 'run', 'jump', 'fall', 'attack', 'hurt', 'death'],
      audio: ['jump', 'land', 'coin / pickup', 'hit', 'enemy death', 'short music loops per level', 'menu clicks'],
      vfx: ['pixel dust puff', 'hit spark', 'small explosion', 'pickup sparkle'],
      pipelines: {
        character: 'tpl_sprite_2d',
        creature: 'tpl_sprite_2d',
        model: 'tpl_sprite_2d',
        weapon: 'tpl_icon_2d',
        texture: 'tpl_tileset_2d',
        vfx: 'tpl_vfx_sprite',
        icon: 'tpl_icon_2d',
        ui: 'tpl_ui_element'
      },
      notes:
        'This is a 2D game. Make characters, creatures and props as kind "sprite" and environments as kind "tileset"; never propose 3D models, triangle budgets, LODs or Kimodo animation items. Put the animation states each sprite needs (idle, run, jump…) into its description and ask about frame counts and sprite size (e.g. 32x32, 64x64) instead of polygon tiers.'
    },
    {
      id: 'racing',
      label: L('Yarış / araç', 'Racing / driving', '竞速 / 驾驶'),
      match: /yar[ıi]ş|racing|\brace\b|\bdrift|\brally|ralli|go.?kart|karting|\bdriving|sürüş/i,
      dimension: '3d',
      tris: T([30000, 50000], [10000, 20000], [10000, 25000], [60000, 120000], [500, 8000]),
      textureRes: '4k',
      animations: ['driver idle in seat', 'steering', 'enter / exit vehicle', 'celebrate'],
      audio: ['dynamic engine (RPM layers)', 'tire skid per surface', 'collision per material', 'gear shift', 'turbo / blow-off', 'wind', 'crowd / ambience'],
      vfx: ['tire smoke', 'dust per surface', 'sparks on scrape', 'exhaust backfire', 'water spray'],
      pipelines: { vehicle: 'tpl_vehicle_rig' },
      notes: 'Vehicles are the hero assets: offer tiers up to a full physics rig, and always add the dynamic engine item plus surface-specific skid and dust items.'
    },
    {
      id: 'mobile',
      label: L('Mobil / casual', 'Mobile / casual', '移动端 / 休闲'),
      match: /(?<!oto)mobil(?!ya)|\bmobile|\bcasual|idle (game|oyun)|clicker|tıklama oyunu|puzzle|bulmaca|match.?3|kart oyunu|card game/i,
      dimension: '3d',
      tris: T([3000, 10000], [1500, 5000], [2000, 8000], [3000, 12000], [200, 3000]),
      textureRes: '1k',
      animations: ['idle', 'run', 'jump', 'celebrate', 'fail'],
      audio: ['UI tap', 'reward / coin', 'level complete jingle', 'fail sting', 'bright music loop'],
      vfx: ['confetti', 'coin sparkle', 'pop / burst', 'glow trail'],
      pipelines: {},
      notes: 'Mobile budgets are tight: offer low triangle tiers, 1k textures, readable silhouettes and bright, punchy feedback sounds and effects.'
    },
    {
      id: 'horror',
      label: L('Korku / gerilim', 'Horror / thriller', '恐怖 / 惊悚'),
      match: /korku|horror|gerilim|thriller|psikolojik|creepy|ürkütücü/i,
      dimension: '3d',
      tris: T([30000, 60000], [15000, 30000], [20000, 50000], [30000, 60000], [500, 10000]),
      textureRes: '2k',
      animations: ['idle', 'walk', 'sneak / crouch walk', 'run scared', 'interact', 'hide', 'stumble', 'death'],
      audio: ['low drones', 'stingers', 'creaks and knocks', 'breathing / heartbeat', 'footsteps per surface', 'distant whispers'],
      vfx: ['dust motes in light', 'fog', 'light flicker', 'blood drip (if allowed)'],
      pipelines: {},
      notes: 'Tension comes from sound and light: always offer ambience layers and stingers, and keep creature silhouettes readable in the dark.'
    },
    {
      id: 'shooter',
      label: L('Nişancı (FPS / TPS)', 'Shooter (FPS / TPS)', '射击（FPS / TPS）'),
      match: /\bfps\b|\btps\b|shooter|nişancı|(?<!\p{L})atış|first.?person|military|askeri|battle royale/iu,
      dimension: '3d',
      tris: T([30000, 50000], [15000, 30000], [15000, 35000], [40000, 80000], [1000, 30000]),
      textureRes: '2k',
      animations: ['idle', 'walk', 'run', 'sprint', 'crouch', 'aim', 'fire', 'reload', 'hit react', 'death'],
      audio: ['gunshot close / distant tails', 'reload foley', 'bullet impacts per material', 'footsteps per surface', 'shell casings', 'explosions'],
      vfx: ['muzzle flash', 'impact puff per material', 'shell eject', 'smoke', 'explosion'],
      pipelines: {},
      notes: 'Weapons are hero props (10-30k tris); every weapon needs fire, reload and impact sounds and a muzzle flash.'
    },
    {
      id: 'openworld',
      label: L('Açık dünya / hayatta kalma', 'Open world / survival', '开放世界 / 生存'),
      match: /açık dünya|open.?world|\bsurvival|hayatta kalma|crafting|\bcraft\b|minecraft|sandbox/i,
      hint: /keşif|exploration/i,
      dimension: '3d',
      tris: T([30000, 50000], [15000, 25000], [10000, 30000], [30000, 70000], [300, 8000]),
      textureRes: '2k',
      animations: ['idle', 'walk', 'run', 'crouch', 'jump', 'gather', 'chop', 'craft', 'eat / drink', 'swim', 'hit react', 'death'],
      audio: ['ambience day / night / weather', 'footsteps per surface', 'gathering foley', 'crafting', 'animal calls', 'calm exploration music'],
      vfx: ['campfire', 'smoke', 'rain splash', 'dust', 'falling leaves'],
      pipelines: {},
      notes: 'Many props are repeated across a large world: keep prop budgets low, prefer modular and tileable assets, and cover every surface in footsteps.'
    },
    {
      id: 'topdown',
      label: L('Top-down / izometrik / strateji', 'Top-down / isometric / strategy', '俯视角 / 等距 / 策略'),
      match: /top.?down|izometrik|isometric|strateji|strategy|\brts\b|\bmoba\b|\barpg\b|diablo|tower defense|kule savunma|tactics|taktik/i,
      dimension: '3d',
      tris: T([10000, 25000], [5000, 15000], [5000, 20000], [8000, 25000], [300, 5000]),
      textureRes: '2k',
      animations: ['idle', 'run', 'attack', 'cast', 'hit react', 'death', 'victory'],
      audio: ['UI clicks / select / command', 'spell casts', 'impacts', 'unit acknowledgements', 'battle ambience', 'adaptive music'],
      vfx: ['spell circle', 'area-of-effect ring', 'hit flash', 'projectile trail', 'selection marker'],
      pipelines: {},
      notes: 'The camera is far away: silhouettes and colour coding matter more than surface detail; keep budgets moderate.'
    },
    {
      id: 'cozy',
      label: L('Sevimli / yaşam simülasyonu', 'Cozy / life sim', '温馨 / 生活模拟'),
      match: /cozy|çiftlik|\bfarm|life.?sim|yaşam sim|hasat|harvest|kasaba|town.?build|wholesome|rahatlatıcı|relaxing/i,
      hint: /sevimli|\bcute|tatlı/i,
      dimension: '3d',
      tris: T([8000, 20000], [5000, 12000], [3000, 12000], [5000, 15000], [200, 4000]),
      textureRes: '1k',
      animations: ['idle', 'walk', 'run', 'pick up / put down', 'use tool (hoe, watering can, axe)', 'harvest', 'fish', 'sit', 'wave / emote', 'happy reaction'],
      audio: ['gentle music loops (day, night, seasons)', 'nature ambience and birdsong', 'soft footsteps per surface', 'tool foley', 'harvest / pickup pop', 'animal sounds', 'UI pops and chimes'],
      vfx: ['sparkle', 'dust puff', 'water splash', 'falling leaves / petals', 'heart / happy bubble', 'crop growth puff'],
      pipelines: {},
      notes:
        'Cozy games are read at a glance and should feel soft: offer low to moderate budgets, chunky readable shapes and gentle sounds; avoid gore, harsh impacts or aggressive effects unless the developer asks. Every tool action gets an animation, a small effect and a satisfying sound.'
    },
    {
      id: 'action3p',
      label: L('Üçüncü şahıs aksiyon / macera', 'Third-person action / adventure', '第三人称动作 / 冒险'),
      match: /üçüncü şahıs|third.?person|3rd.?person|aksiyon|\baction|souls.?like|hack.?(and|&|n).?slash|dövüş|\bfight|brawler|beat.?em.?up/i,
      hint: /macera|adventure|\brpg|fantastik|fantasy/i,
      dimension: '3d',
      tris: T([40000, 60000], [15000, 30000], [15000, 40000], [30000, 80000], [1000, 15000]),
      textureRes: '2k',
      animations: ['idle', 'walk', 'run', 'sprint', 'jump', 'land', 'dodge roll', 'light attack', 'heavy attack', 'block', 'hit react', 'death'],
      audio: ['footsteps per surface', 'cloth / armour foley', 'weapon swings and impacts', 'voice efforts', 'ability sounds', 'combat music layers'],
      vfx: ['hit sparks', 'weapon trail', 'dust on landing', 'ability effects', 'heal glow'],
      pipelines: {},
      notes: 'Characters and their abilities are the core: each ability needs an animation, an effect and a sound.'
    },
    {
      id: 'general',
      label: L('Genel 3D', 'General 3D', '通用 3D'),
      match: /$^/,
      dimension: '3d',
      tris: T([25000, 50000], [15000, 30000], [15000, 30000], [30000, 80000], [1000, 15000]),
      textureRes: '2k',
      animations: ['idle', 'walk', 'run', 'jump', 'interact', 'hit react', 'death'],
      audio: ['footsteps per surface', 'interaction sounds', 'ambience', 'music loop'],
      vfx: ['dust', 'sparks', 'smoke'],
      pipelines: {},
      notes: 'No genre given: use moderate budgets and ask what kind of game it is if it matters.'
    }
  ]
}

export const GENRE_IDS = ['pixel2d', 'racing', 'mobile', 'horror', 'shooter', 'openworld', 'topdown', 'cozy', 'action3p', 'general'] as const

export function genreProfile(id: string | undefined): GenreProfile {
  const all = genreProfiles()
  return all.find((g) => g.id === id) ?? all[all.length - 1]
}

const hits = (re: RegExp | undefined, t: string) => (re ? [...t.matchAll(new RegExp(re.source, re.flags + 'g'))].length : 0)

/**
 * Serbest tür metnini (TR / EN) en yakın profile eşler; bulamazsa 'general'.
 * Her profil puan toplar: güçlü sözcük 3 (2D'de 10), zayıf ipucu 1. Eşitlikte listede önce gelen kazanır.
 */
export function matchGenreProfile(text: string): string {
  const t = text.trim()
  let best = 'general'
  let top = 0
  if (!t) return best
  for (const g of genreProfiles()) {
    const score = hits(g.match, t) * (g.weight ?? 3) + hits(g.hint, t)
    if (score > top) [best, top] = [g.id, score]
  }
  return best
}

/** Projenin geçerli tür profili: tasarım dilindeki seçim, yoksa Proje Kitabı türünden */
export function projectGenre(b: Bible): GenreProfile {
  return genreProfile(b.style?.genreProfile || matchGenreProfile(b.genre))
}

const k = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n))
export const fmtRange = (r: Range) => (r[1] ? `${k(r[0])}-${k(r[1])}` : '—')

/** Bu tür için tercih edilen hazır hat (yoksa undefined: suggestPipeline karar verir) */
export function genrePipeline(b: Bible, kind: AssetKind): string | undefined {
  return projectGenre(b).pipelines[kind]
}

// ---------------------------------------------------------------------------
// Soru listeleri: yönetmen her asset türü için neyi sorar

export interface Playbook {
  id: string
  kinds: AssetKind[]
  /** Arayüzde gösterilen başlıklar ("yönetmen bunları soracak") */
  topics: () => string[]
  /** Yönetmene İngilizce talimat */
  prompt: string
}

export const PLAYBOOKS: Playbook[] = [
  {
    id: 'character',
    kinds: ['character', 'creature'],
    topics: () => [
      L('Görünüş ve oranlar', 'Look and proportions', '外观与比例'),
      L('Yetenekler', 'Abilities', '能力'),
      L('Nasıl koşar / hareket eder', 'How it runs / moves', '如何奔跑 / 移动'),
      L('Animasyon seti', 'Animation set', '动画集'),
      L('Efektler ve sesler', 'Effects and sounds', '特效与声音')
    ],
    prompt:
      'CHARACTER / CREATURE: role in the game (hero, NPC, enemy, boss) → look inside the design language (silhouette, proportions, outfit, colours; offer 3 variations of the SAME style) → abilities/skills (offer genre-fitting options, multi-select) → how it moves (weight, speed, gait: e.g. heavy stomping, light agile run, floating) → animation set (start from the genre base set, add one clip per ability) → effects and sounds per ability and footsteps per surface. Each ability becomes a group of kit items: an animation clip (humanoid: "motion" prompt), a VFX item and an SFX item, all named after the ability.'
  },
  {
    id: 'vehicle',
    kinds: ['vehicle'],
    topics: () => [
      L('Tip ve görünüş', 'Type and look', '类型与外观'),
      L('Karmaşıklık seviyesi', 'Complexity tier', '复杂度档位'),
      L('Zeminler', 'Surfaces', '行驶表面'),
      L('Motor sesi', 'Engine sound', '引擎声音'),
      L('Hasar', 'Damage', '损坏')
    ],
    prompt: 'VEHICLE: type and look → complexity tier → surfaces it drives on → engine character (dynamic engine item) → collision and damage. Follow the vehicle rules below.'
  },
  {
    id: 'prop',
    kinds: ['model', 'weapon'],
    topics: () => [L('Ne işe yarar', 'What it is for', '用途'), L('Görünüş', 'Look', '外观'), L('Etkileşim', 'Interaction', '交互'), L('Sesler ve efektler', 'Sounds and effects', '声音与特效')],
    prompt:
      'PROP / WEAPON / BUILDING: what it is for → look and size → static, interactive (moving parts) or hero → use / impact / destruction sounds and effects. Weapons: fire or swing, reload, impact per material, muzzle flash or trail.'
  },
  {
    id: 'music',
    kinds: ['music'],
    topics: () => [
      L('Nerede çalacak', 'Where it plays', '播放场景'),
      L('Atmosfer', 'Atmosphere', '氛围'),
      L('Tempo ve enerji', 'Tempo and energy', '节奏与能量'),
      L('Enstrümanlar', 'Instruments', '乐器'),
      L('Döngü / katman', 'Loop / layers', '循环 / 分层'),
      L('Örnek varyasyonlar', 'Sample variations', '示例变体')
    ],
    prompt:
      'MUSIC: where it plays (menu, exploration, combat, boss, cutscene, a specific animation) → atmosphere (offer 3 moods that fit the design language and the audio direction) → tempo/energy → instruments/palette → loop, stinger or adaptive layers → length. If the user attaches a LIBRARY animation or describes what happens on screen, derive tempo, intensity, hit points and length from it and say so. When they ask for "examples" or "samples", put 2-3 contrasting short variations in the kit (e.g. "Sample A: dark pulse 90 BPM", "Sample B: …") so they can pick one.'
  },
  {
    id: 'sfx',
    kinds: ['sfx'],
    topics: () => [
      L('Hangi an', 'Which moment', '触发时刻'),
      L('Malzeme ve ağırlık', 'Material and weight', '材质与重量'),
      L('Varyasyon sayısı', 'Variation count', '变体数量'),
      L('Örnek sesler', 'Sample sounds', '示例声音')
    ],
    prompt:
      'SOUND EFFECTS: the moment (action, impact, UI, ambience, voice) → source material and weight → feel (realistic, punchy, cartoony, retro) → how many variations (3-5 for repeated sounds like footsteps) → length. If an animation or clip is attached, list the sound events it needs (e.g. foot plant, swing, hit) and make one kit item per event. For "sample sounds" offer 2-3 contrasting versions.'
  },
  {
    id: 'vfx',
    kinds: ['vfx'],
    topics: () => [
      L('Ne zaman çıkar', 'When it appears', '出现时机'),
      L('Şekil ve renk', 'Shape and colour', '形状与颜色'),
      L('Süre / döngü', 'Duration / loop', '持续时间 / 循环'),
      L('Eşlik eden ses', 'Matching sound', '配套声音')
    ],
    prompt:
      'VISUAL EFFECT: trigger (hit, ability, ambience, pickup) → shape and motion (burst, trail, ring, smoke) → colours from the palette and the style (painterly, pixel, realistic) → one-shot or loop, duration → matching sound. One VFX kit item per effect; add the matching SFX item.'
  },
  {
    id: 'animation',
    kinds: ['animation'],
    topics: () => [L('Hangi karakter', 'Which character', '哪个角色'), L('Hareket tarzı', 'Movement style', '动作风格'), L('Klip listesi', 'Clip list', '片段列表'), L('Döngü', 'Loop', '循环')],
    prompt:
      'ANIMATION: which character (ask the user to drop it from the LIBRARY if it exists) → movement style (weight, exaggeration, mood) → clip list starting from the genre base set → loop or one-shot per clip. Humanoid clips get English "motion" prompts.'
  },
  {
    id: 'texture',
    kinds: ['texture'],
    topics: () => [L('Yüzey', 'Surface', '表面'), L('Stil', 'Style', '风格'), L('Ölçek ve aşınma', 'Scale and wear', '缩放与磨损')],
    prompt: 'TEXTURE / MATERIAL: surface type → style (hand-painted, stylized, realistic PBR, pixel) → scale, wear and variation → where it is used.'
  },
  {
    id: 'ui',
    kinds: ['ui', 'icon', 'image'],
    topics: () => [L('Ekran / öğe', 'Screen / element', '界面 / 元素'), L('Stil', 'Style', '风格'), L('Boyut', 'Size', '尺寸')],
    prompt: 'UI / ICON / KEY ART: which screen or element → style matching the design language (frame shapes, colours, fonts in words) → size and states (normal, hover, pressed, disabled).'
  },
  {
    id: 'sprite',
    kinds: ['sprite', 'tileset'],
    topics: () => [L('Boyut (px)', 'Size (px)', '尺寸（px）'), L('Animasyon durumları', 'Animation states', '动画状态'), L('Palet', 'Palette', '调色板'), L('Görünüş', 'View', '视角')],
    prompt: 'SPRITE / TILESET: pixel size (16, 32, 64…) → view (side, top-down, isometric) → animation states and frame counts → palette size → for tilesets: which terrain and transitions.'
  }
]

export function playbookFor(kind: AssetKind): Playbook | undefined {
  return PLAYBOOKS.find((p) => p.kinds.includes(kind))
}

// ---------------------------------------------------------------------------
// Prompt metinleri

/** Tasarım dili, her üretim promptuna ve kalite kontrolüne giden kısa blok (bibleContext içinde) */
export function styleContext(s: StyleProfile): string {
  const rows: [string, string][] = [
    ['Shapes', s.shapes],
    ['Colours', s.colors],
    ['Materials', s.materials],
    ['Lighting', s.lighting],
    ['Detail', s.detail],
    ['Proportions', s.proportions],
    ['UI', s.ui],
    ['VFX', s.vfx],
    ['Audio', s.audio]
  ]
  return [
    `DESIGN LANGUAGE (${s.source === 'existing' ? "learned from the game's own art" : 'set up by the team'}; every new asset must match it): ${s.promptStyle}`,
    ...rows.filter(([, v]) => v?.trim()).map(([k2, v]) => `- ${k2}: ${v.trim()}`),
    s.avoid.length ? `- Never: ${s.avoid.join(', ')}` : ''
  ]
    .filter(Boolean)
    .join('\n')
}

/** Yönetmenin sistem metnine giden bölüm: tasarım dili, tür aralıkları, soru listeleri (mod ayrı: modeInstruction) */
export function directorContext(b: Bible): string {
  const g = projectGenre(b)
  const parts: string[] = []
  if (b.style?.promptStyle?.trim()) {
    // Tasarım dilinin kendisi PROJECT BIBLE içinde (bibleContext → styleContext); burada nasıl kullanılacağı
    parts.push(
      `DESIGN LANGUAGE USE: every kit item must follow the DESIGN LANGUAGE in the bible above${b.style.summary ? ` (${b.style.summary.trim()})` : ''}. When you offer options with ask_question, make them variations INSIDE this language (e.g. three silhouettes in the same style), not different styles, unless the user asks for something new. Write the style into update_brief "style" in English, starting from the design language.`
    )
  } else {
    parts.push('DESIGN LANGUAGE: not set up yet. Ask about the style early and keep every kit item consistent with the answer.')
  }
  const t = g.tris
  parts.push(
    [
      `GENRE RANGES (${g.label}, ${g.dimension.toUpperCase()}; use these for tier, budget and kit options):`,
      g.dimension === '3d'
        ? `- Triangles: hero character ${fmtRange(t.hero)}, NPC ${fmtRange(t.npc)}, creature ${fmtRange(t.creature)}, vehicle ${fmtRange(t.vehicle)}, props ${fmtRange(t.prop)}; textures ${g.textureRes}`
        : '- 2D: no triangle budgets; sprite sizes and frame counts instead',
      `- Base animation set for a playable character: ${g.animations.join(', ')}`,
      `- Base audio set: ${g.audio.join(', ')}`,
      `- Base effects: ${g.vfx.join(', ')}`,
      `- ${g.notes}`
    ].join('\n')
  )
  parts.push(['QUESTION PLAYBOOKS (what to cover per asset type; skip what the user already told you):', ...PLAYBOOKS.map((p) => '- ' + p.prompt)].join('\n'))
  return parts.join('\n\n')
}

/** Sohbet modu: sistem metninin sonunda, önbellekli bölümün dışında (sohbet ortasında değişebilir) */
export function modeInstruction(mode: BriefMode): string {
  return mode === 'auto'
    ? 'MODE: AUTO. The user wants the result without an interview. Do not call ask_question (only exception: the request cannot be understood at all; then ask exactly one question). Decide everything that is missing yourself from the design language, the genre ranges and the bible, picking the option you would have recommended. In this same turn: write 2-4 short sentences naming the key decisions you made (so the user can correct them), then call update_brief with every field, set_kit with the complete kit and finalize_brief. If a question from earlier is still open, treat it as "you decide".'
    : 'MODE: GUIDED. Interview as described, one question at a time. If the first message already answers some topics, skip them and ask only what is missing. If the user says "you decide" / "sen seç" / "gerisini sen yap", decide the rest yourself and finish (update_brief, set_kit, finalize_brief) in that turn.'
}

/** Tasarım dili görselinin tam yolu: profilde proje klasörüne göreli saklanır (proje taşınınca da bulunsun) */
export function styleRefPath(projectDir: string | undefined, f: string): string {
  return /^([a-z]:[\\/]|[\\/])/i.test(f) || !projectDir ? f : `${projectDir.replace(/[\\/]+$/, '')}/${f}`
}

/** Boş bir profil (sıfırdan kurulum ve düzenleme için) */
export function emptyStyle(source: StyleProfile['source'] = 'scratch'): StyleProfile {
  return {
    source,
    genreProfile: 'general',
    summary: '',
    promptStyle: '',
    shapes: '',
    colors: '',
    materials: '',
    lighting: '',
    detail: '',
    proportions: '',
    ui: '',
    vfx: '',
    audio: '',
    avoid: [],
    refs: [],
    analyzedAt: 0
  }
}

/** Sıfırdan kurulumda sunulan stil yönleri (İngilizce değer modele gider) */
export function styleDirections(): { value: string; label: string }[] {
  return [
    { value: 'stylized low poly, flat or gradient colours', label: L('Stilize low poly', 'Stylized low poly', '风格化低多边形') },
    { value: 'hand-painted textures, painterly, soft shapes', label: L('El boyaması', 'Hand-painted', '手绘') },
    { value: 'cartoon / toon shaded, bold outlines, exaggerated proportions', label: L('Çizgi film / toon', 'Cartoon / toon', '卡通 / 卡通渲染') },
    { value: 'anime cel shading, clean line art', label: L('Anime / cel', 'Anime / cel', '动漫 / 赛璐璐') },
    { value: 'semi-realistic, stylized silhouettes with PBR materials', label: L('Yarı gerçekçi', 'Semi-realistic', '半写实') },
    { value: 'grounded realistic PBR, photoreal materials', label: L('Gerçekçi PBR', 'Realistic PBR', '写实 PBR') },
    { value: 'pixel art, limited palette, crisp pixels', label: L('Piksel art', 'Pixel art', '像素画') },
    { value: 'voxel, blocky cubes', label: L('Voksel', 'Voxel', '体素') },
    { value: 'dark gritty, desaturated, worn', label: L('Karanlık / yıpranmış', 'Dark / gritty', '暗黑 / 粗粝') },
    { value: 'cute, round, pastel colours', label: L('Sevimli / pastel', 'Cute / pastel', '可爱 / 粉彩') }
  ]
}

/** Tanınan profil Proje Kitabı'na: 'empty' = yalnız boş alanlar, 'all' = hepsi yeniden, 'none' = yalnız tasarım dili */
export function applyStyleToBible(
  bible: Bible,
  style: StyleProfile,
  extra: { name?: string; genre?: string; artDirection?: string; realism?: string; mood?: string[]; audioDirection?: string; palette?: { name: string; hex: string; usage: string }[] },
  how: 'empty' | 'all' | 'none'
): Bible {
  const out: Bible = { ...bible, style }
  if (extra.name && !out.projectName.trim()) out.projectName = extra.name
  if (extra.genre && !out.genre.trim()) out.genre = extra.genre
  if (how === 'none') return out
  const take = (cur: string, next?: string) => (next?.trim() && (how === 'all' || !cur.trim()) ? next.trim() : cur)
  out.artDirection = take(out.artDirection, extra.artDirection)
  out.realism = take(out.realism, extra.realism)
  out.audioDirection = take(out.audioDirection, extra.audioDirection)
  if (extra.mood?.length && (how === 'all' || !out.moodKeywords.length)) out.moodKeywords = extra.mood
  const avoid = style.avoid.filter((a) => !out.forbidden.some((f) => f.toLocaleLowerCase('en') === a.toLocaleLowerCase('en')))
  if (avoid.length) out.forbidden = [...out.forbidden, ...avoid]
  const pal = (extra.palette ?? []).filter((p) => /^#[0-9a-f]{6}$/i.test(p.hex))
  if (pal.length && (how === 'all' || !out.palette.length)) {
    out.palette = pal.map((p, i) => ({ code: `S${String(i + 1).padStart(2, '0')}`, group: L('Tasarım dili', 'Design language', '设计语言'), name: p.name, hex: p.hex.toUpperCase(), usage: p.usage }))
  }
  return out
}

// ---------------------------------------------------------------------------
// Tanıma isteği / sonucu (src/main/providers/style.ts)

export interface StyleRef {
  /** Proje klasöründeki kopya (style_refs/…) */
  path: string
  slot: RefSlotId
}

export interface StyleAnalyzeInput {
  source: StyleProfile['source']
  name: string
  genre: string
  /** Kullanıcının seçtiği tür profili; boş = model seçsin */
  genreProfile?: string
  description: string
  refs: StyleRef[]
  /** Sıfırdan kurulumda seçilen stil yönleri (styleDirections değerleri) */
  directions?: string[]
  /** "Yanlış anladığın şu": bir önceki sonuca düzeltme */
  correction?: string
  prev?: StyleProfile
}

export interface StyleSuggestion {
  artDirection: string
  realism: string
  mood: string[]
  audioDirection: string
  palette: { name: string; hex: string; usage: string }[]
}

export interface StyleAnalyzeResult {
  profile: StyleProfile
  suggest: StyleSuggestion
  /** 0-1: görseller ne kadar tutarlı / yeterli */
  confidence: number
  /** Görsellerin göstermediği, eklenirse tanımayı iyileştirecek şeyler (arayüz dilinde) */
  gaps: string[]
  /** Okunamayan ya da çok büyük olduğu için atlanan görseller */
  skipped: string[]
  usd: number
}
