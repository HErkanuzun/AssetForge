// SPDX-License-Identifier: AGPL-3.0-only
import type { QualitySettings } from './quality'
import type { LangSetting } from './i18n'
// Uygulamanın her katmanında (main, preload, arayüz) paylaşılan veri tipleri.
import type { ReleaseSettings } from './build'
import type { SkillRunRecord } from './skillContracts'

export type AssetKind = 'model' | 'character' | 'creature' | 'vehicle' | 'weapon' | 'texture' | 'image' | 'sfx' | 'music' | 'vfx' | 'animation' | 'icon' | 'ui' | 'sprite' | 'tileset'

/** Niagara'da nasıl davranacağı: yerinde döngü, tek patlama, kıvılcım saçılması, havada asılı, hava durumu, yönlü fışkırma */
export type VfxBehavior = 'loop' | 'burst' | 'sparks' | 'ambient' | 'weather' | 'directional'

/** VFX atlası: satır satır, sol üstten; kare parçacığın ömrüyle ilerler */
export interface FlipbookMeta {
  rows: number
  cols: number
  frames: number
  blend: 'additive' | 'translucent'
  behavior: VfxBehavior
  loop: boolean
  /** Parçacık ömrü başına kaç tur */
  loops: number
}

/** UI / 2D hazırlığı */
export interface UiMeta {
  use: 'ui' | 'icon' | 'sprite' | 'tileset'
  width: number
  height: number
  /** ikon boyutları (dosyalar bu sırayla) */
  sizes?: number[]
  /** 9-slice kenarları, piksel: sol, üst, sağ, alt */
  nine?: [number, number, number, number]
  tile?: number
  cols?: number
  rows?: number
  pixel?: boolean
}

export interface AssetSpec {
  id: string
  name: string
  kind: AssetKind
  category: string
  subcategory: string
  description: string
  /** Ham boyut metni, ör. "4x4x0.3" veya "1,80 m" */
  size: string
  materials: string
  variants: string
  /** Üçgen bütçesi (0 = Proje Kitabı varsayılanı) */
  triBudget: number
  budgetNote: string
  priority: string
  status: string
  /** Hangi tablodan geldiği (ör. "Modeller") */
  source: string
  /** Eşlenmemiş tüm sütunlar; prompt motoru bunları da okur */
  extra: Record<string, string>
  /** Brief'ten doğan asset'ler: ana asset ve kit üyeleri */
  briefId?: string
  parentId?: string
  /** Kit içindeki görevi, ör. "engine_loop", "door_open", "dust_sand" */
  role?: string
  /** Karmaşıklık seviyesi (Brief'te seçilen) */
  tier?: string
  /** Görsel stil (ör. "stylized low poly", "realistic PBR") */
  style?: string
  /** Referans görsel dosyaları */
  refs?: string[]
  /** İlişkili kütüphane asset'leri (ör. araç → kum dokusu) */
  links?: string[]
  /** Brief'in önerdiği hat */
  pipelineId?: string
  /** Dinamik ses ayarı (motor sesi gibi) */
  dynamic?: DynamicSoundSpec
}

export interface DynamicSoundSpec {
  type: 'engine'
  layers: number
  idleRpm: number
  maxRpm: number
  /** Motor karakteri: ör. "inline-4 petrol", "V8 muscle", "diesel truck" */
  engine: string
}

export interface PaletteEntry {
  code: string
  group: string
  name: string
  hex: string
  usage: string
}

export interface MaterialEntry {
  name: string
  group: string
  description: string
  palette: string
  notes: string
  priority: string
}

export type CollisionMode = 'auto' | 'box' | 'convex' | 'complex' | 'none'

export interface CategoryRule {
  code: string
  name: string
  styleNotes: string
  triBudget: number
  textureRes: TextureRes
  /** Unreal çarpışması: auto = Blender UCX parçaları, yoksa dışbükey ayrıştırma */
  collision?: CollisionMode
  /** Nanite açık (LOD üretilmez) */
  nanite?: boolean
  /** LOD oranları, ör. "0.5,0.25,0.1"; boş = düğümdeki değer */
  lods?: string
  /** AssetForge master materyali; boş = Bitki kategorisi Foliage, diğerleri Standard */
  material?: MaterialVariant
}

/** M_AF_Standard (opak) | M_AF_Masked (alfa kesmeli, çift yüz) | M_AF_Foliage (alfa kesmeli, çift yüz, rüzgârda sallanır) */
export type MaterialVariant = 'Standard' | 'Masked' | 'Foliage'

export type TextureRes = '1k' | '2k' | '4k' | '8k'

export interface NamingRules {
  staticMesh: string
  skeletalMesh: string
  texture: string
  materialInstance: string
  sound: string
}

/** Karakter başına sabit ses: her replik aynı sesle okunur */
export interface VoiceCast {
  character: string
  provider: 'openai' | 'elevenlabs'
  /** OpenAI uyumlu ses adı (alloy, nova, af_bella…) ya da ElevenLabs voice ID */
  voice: string
  model?: string
  /** Söyleyiş talimatı (destekleyen modeller), ör. "yorgun, kısık sesli yaşlı asker" */
  instructions?: string
}

/** Tasarım dili: yönetmen sohbetine, prompt motoruna ve kalite kontrolüne giden kısa, somut stil tarifi */
export interface StyleProfile {
  /** 'existing' = oyunun tasarımlarından tanındı; 'scratch' = sıfırdan, sözle kuruldu */
  source: 'existing' | 'scratch'
  /** Tür profili (src/shared/gameStyle.ts GENRE_PROFILES id'si): bütçe aralıkları, temel animasyon / ses setleri, hatlar */
  genreProfile: string
  /** Arayüz dilinde 2-3 cümlelik özet: kullanıcıya "böyle anladım" diye gösterilir */
  summary: string
  /** İngilizce, her üretim promptuna eklenecek tek cümlelik stil tarifi */
  promptStyle: string
  shapes: string
  colors: string
  materials: string
  lighting: string
  detail: string
  proportions: string
  ui: string
  vfx: string
  audio: string
  /** Bu oyunda asla olmaması gerekenler */
  avoid: string[]
  /** Tanımada kullanılan görseller (proje klasörüne göreli, style_refs/…) */
  refs: string[]
  /** refs ile aynı sırada her görselin grubu (src/shared/gameStyle.ts RefSlotId: characters, environment…) */
  refGroups?: string[]
  analyzedAt: number
  /** Kullanıcı "doğru" dedi */
  confirmedAt?: number
}

export interface Bible {
  projectName: string
  genre: string
  setting: string
  loreSummary: string
  artDirection: string
  realism: string
  moodKeywords: string[]
  forbidden: string[]
  audioDirection: string
  /** Ses kadrosu */
  voices?: VoiceCast[]
  /** Oyunun tasarım dili (src/shared/gameStyle.ts): yüklenen tasarımlardan tanınır ya da sıfırdan kurulur; yönetmen ve
   *  bütün üretim promptları buna uyar */
  style?: StyleProfile
  palette: PaletteEntry[]
  materials: MaterialEntry[]
  categories: CategoryRule[]
  technical: {
    defaultTriBudget: number
    textureRes: TextureRes
    pbr: boolean
    ueContentRoot: string
    /** Unreal klasör düzeni (src/shared/ueLayout.ts): 'organized' = her asset kendi klasöründe, türe ve kategoriye göre
     *  (yeni projeler); 'classic' = <kök>/<kategori>/ (bu ayardan önceki projeler; asset'leri yer değiştirmesin) */
    ueLayout?: 'organized' | 'classic'
    /** Hedef platform (src/shared/platform.ts): 'mobile' = Android / iOS (Nanite yok, LOD, doku sınırı, SafeZone). Yoksa PC / konsol */
    platform?: 'pc' | 'mobile'
    /** Unreal koleksiyonları (src/shared/ueCollections.ts): içe aktarılanlar AssetForge → proje → tür koleksiyonlarına
     *  eklenir. Yoksa açık; false = kapalı */
    ueCollections?: boolean
    /** Unreal'da arama (src/shared/ueSearch.ts): AssetForge.* metaverisi Asset Registry etiketi yapıldı (Proje Kitabı →
     *  "Unreal'da aranabilir yap"); Content Browser'da AssetForge.Id=… ile aranır */
    ueSearchTags?: boolean
    /** Master materyal yolu (ör. /Game/Materials/M_Master). Boş = AssetForge'un M_AF_Standard'ı, "none" = FBX materyali kalsın */
    masterMaterial: string
    /** Hedef texel yoğunluğu (px/m); kalite kontrol bunun yarısının altını uyarır. 0 = kontrol yok */
    texelDensity?: number
    naming: NamingRules
  }
}

export interface PipelineNode {
  id: string
  type: string
  position: { x: number; y: number }
  params: Record<string, ParamValue>
}

export interface PipelineEdge {
  id: string
  source: string
  sourceHandle: string
  target: string
  targetHandle: string
}

export interface Pipeline {
  id: string
  name: string
  description: string
  nodes: PipelineNode[]
  edges: PipelineEdge[]
}

export interface Project {
  /** Proje dosyası biçimi (shared/projectFormat.ts PROJECT_FORMAT; docs/FORMAT.md) */
  version: number
  /** Ortak düzenleme için sürüm numarası (diske yazılmaz; birleştirmede kullanılır) */
  rev?: number
  name: string
  bible: Bible
  assets: AssetSpec[]
  pipelines: Pipeline[]
  /** Animasyon Stüdyosu klipleri */
  clips?: AnimClip[]
  /** Bu projeye uygulanmış bir kerelik içerik güncellemeleri (hazır hatlar); aynı güncelleme bir daha uygulanmaz */
  upgrades?: string[]
  /** Animasyon sistemleri (Blend Space, Motion Matching ...) */
  animSystems?: AnimSystem[]
  /** Oyun tasarımı: döngüler, hikâye, arayüz ekranları */
  design?: GameDesign
  /** Evren Kitabı: fraksiyonlar ve bölgeler */
  world?: World
  /** Harita Masası: oyun haritaları (yükseklik ve bölge boyası maps/<id>/ altında PNG) */
  maps?: WorldMap[]
  /** Sahneli menü: menü ekranlarının arkasındaki 3B sahne ve her ekranın kamera çekimi */
  menuScene?: MenuScene
  /** Oyun verisi: eşyalar, düşmanlar, görevler, diyalog */
  gameData?: GameData
  /** Yayın: Unreal projesi, sürüm, mağaza kimlikleri, mağaza görselleri */
  release?: ReleaseSettings
  /** Hikâye Odası: bölümler (metin), mantar pano kartları ve hikâye döngüleri */
  storyRoom?: StoryRoom
  /** Ses Stüdyosu: çok kanallı miks oturumları (klipler proje klasörüne göre yollarla) */
  soundStudio?: SoundStudio
  /** Doku Laboratuvarı: kayıtlı prosedürel dokular (ayarlar; PNG'ler textures/ altında) */
  textureLab?: TexDesign[]
  /** VFX Laboratuvarı: kayıtlı parçacık efektleri (ayarlar; flipbook PNG'leri vfx/ altında) */
  vfxLab?: VfxDesign[]
  /** Müzik Odası bankası: yerelde bestelenen oyun müziği parçaları */
  musicRoom?: MusicCue[]
  /** Arayüz Stüdyosu: kayıtlı UI temaları (renk, biçim, hareket ve ses seti) */
  uiStudio?: UiDesign[]
}

// ---------------------------------------------------------------------------
// Piksel Atölyesi (belgeler proje klasöründe pixel/<id>.json)

export interface PixelDoc {
  id: string
  name: string
  w: number
  h: number
  /** #rrggbb; piksel değeri k (1…n) paletin k-1. rengi, 0 saydam */
  palette: string[]
  /** Kareler: RLE + base64 (shared/pixel.ts encodeFrame) */
  frames: string[]
  fps: number
  /** Kare başına süre (ms); 0 olan kare FPS'e uyar. Hepsi 0 ise alan yazılmaz. */
  durations?: number[]
  /** Adlı animasyon aralıkları (idle, walk…): Aseprite frameTags olarak dışa aktarılır */
  tags?: PixelTag[]
  at: number
}

export type TagDirection = 'forward' | 'reverse' | 'pingpong'

export interface PixelTag {
  name: string
  /** İlk ve son kare (0 tabanlı, dahil) */
  from: number
  to: number
  dir: TagDirection
}

// ---------------------------------------------------------------------------
// Doku Laboratuvarı

export type TexPattern = 'clouds' | 'rock' | 'cells' | 'bricks' | 'tiles' | 'wood' | 'marble' | 'weave'
export interface TexStop {
  /** 0…1 yükseklik */
  at: number
  /** #rrggbb */
  color: string
}
/** Birimler ve aralıklar shared/texture.ts TEX_PARAMS'ta */
export interface TexParams {
  pattern: TexPattern
  seed: number
  scale: number
  octaves: number
  detail: number
  warp: number
  contrast: number
  bias: number
  cols: number
  rows: number
  gap: number
  bevel: number
  jitter: number
  noise: number
  grime: number
  normal: number
  roughLo: number
  roughHi: number
  metal: number
  ramp: TexStop[]
}
export interface TexDesign {
  id: string
  name: string
  params: TexParams
  at: number
}

// ---------------------------------------------------------------------------
// VFX Laboratuvarı

/** burst: hepsi başta doğar (tek seferlik); stream: sürekli doğar, klip kesintisiz döner */
export type VfxEmit = 'burst' | 'stream'
export interface VfxStop {
  /** 0…1 parçacık yaşı */
  at: number
  /** #rrggbb */
  color: string
  /** 0…1 */
  alpha: number
}
/** Birimler ve aralıklar shared/vfxLab.ts VFX_PARAMS'ta */
export interface VfxParams {
  emit: VfxEmit
  seed: number
  blend: 'additive' | 'translucent'
  behavior: VfxBehavior
  cols: number
  rows: number
  duration: number
  count: number
  life: number
  lifeVar: number
  angle: number
  spread: number
  speed: number
  speedVar: number
  origin: number
  originY: number
  gravity: number
  drag: number
  turbulence: number
  swirl: number
  sizeStart: number
  sizeEnd: number
  sizeVar: number
  softness: number
  grain: number
  stretch: number
  glow: number
  flash: number
  ring: number
  ramp: VfxStop[]
}
export interface VfxDesign {
  id: string
  name: string
  params: VfxParams
  at: number
}

/** Müzik Odası: parçanın oyundaki yeri (düzeni, temposu ve vurmalıları buna göre seçilir) */
export type MusicRole = 'intro' | 'menu' | 'explore' | 'battle' | 'boss' | 'tension' | 'victory' | 'defeat'
export type MusicMode = 'minor' | 'harmonic' | 'dorian' | 'phrygian' | 'major' | 'lydian' | 'mixolydian'
/** Enstrüman katmanları; her birinin seviyesi 0 (kapalı) ile 1 arası */
export type MusicLayer = 'strings' | 'ostinato' | 'brass' | 'choir' | 'keys' | 'harp' | 'winds' | 'bass' | 'drums' | 'fx'
/** Melodiyi çalan katman */
export type MusicLead = 'brass' | 'strings' | 'choir' | 'winds' | 'keys'

export interface MusicParams {
  role: MusicRole
  seed: number
  /** Ton: 0 = C … 11 = B */
  root: number
  mode: MusicMode
  bpm: number
  bars: number
  loop: boolean
  /** 0..1: katmanların ne kadar erken girdiği, vurmalı yoğunluğu */
  intensity: number
  /** Gamaya göre akor yürüyüşü sırası */
  progression: number
  /** Her akorun süresi (ölçü): aynı temanın katmanlarında akorlar böylece aynı yerde değişir */
  chordBars: 1 | 2
  lead: MusicLead
  /** 0..1: melodi yoğunluğu (0 = melodi yok) */
  melody: number
  /** 0..1: salon yankısı */
  reverb: number
  levels: Record<MusicLayer, number>
}

export interface MusicCue {
  id: string
  name: string
  params: MusicParams
  at: number
}

export type UiEvent = 'hover' | 'move' | 'click' | 'confirm' | 'back' | 'error' | 'toggleOn' | 'toggleOff' | 'slider' | 'tab' | 'open' | 'close'
export type UiTimbre = 'glass' | 'wood' | 'digital' | 'soft' | 'metal' | 'retro'
export type UiShapeStyle = 'flat' | 'bevel' | 'glass' | 'outline' | 'pixel'
export type UiFont = 'sans' | 'serif' | 'condensed' | 'mono' | 'rounded'
export type UiEase = 'smooth' | 'snappy' | 'bouncy' | 'linear'
export type UiFocus = 'glow' | 'outline' | 'arrow' | 'underline'
export interface UiPalette {
  bg: string
  panel: string
  accent: string
  text: string
  muted: string
  danger: string
  success: string
}
export interface UiShape {
  style: UiShapeStyle
  /** köşe yarıçapı, px (0..32) */
  radius: number
  /** kenarlık, px (0..6) */
  border: number
  /** dikey ışık / gölge geçişi (0..1) */
  bevel: number
  /** dış parıltı (0..1) */
  glow: number
  /** alt gölge (0..1) */
  shadow: number
}
export interface UiMotion {
  /** geçiş süresi, ms (40..500) */
  duration: number
  ease: UiEase
  /** üzerine gelince büyüme (1..1.15) */
  hoverScale: number
  /** üzerine gelince yükselme, px (0..8) */
  hoverLift: number
  /** basınca küçülme (0.85..1) */
  pressScale: number
  /** basınca içeri gömülme, px (0..6) */
  pressDepth: number
  ripple: boolean
  focus: UiFocus
}
export interface UiSoundEvent {
  on: boolean
  /** 0..1 */
  gain: number
  /** yarım ton, -12..12 */
  pitch: number
}
export interface UiSoundSet {
  timbre: UiTimbre
  /** temel perde, yarım ton (-12..12) */
  root: number
  /** parlaklık 0..1 */
  bright: number
  /** uzunluk çarpanı 0.5..2 */
  length: number
  /** oda yankısı 0..1 */
  space: number
  /** genel ses 0..1 */
  volume: number
  seed: number
  events: Record<UiEvent, UiSoundEvent>
}
export interface UiTheme {
  preset: string
  palette: UiPalette
  shape: UiShape
  font: UiFont
  motion: UiMotion
  sounds: UiSoundSet
}
export interface UiDesign {
  id: string
  name: string
  theme: UiTheme
  at: number
}

// ---------------------------------------------------------------------------
// Ses Stüdyosu

export interface MixClip {
  id: string
  trackId: string
  /** Ses dosyası: proje klasörü içindeyse ona göre (eğik çizgili), değilse tam yol */
  file: string
  name: string
  /** Zaman çizelgesindeki başlangıç (sn) */
  start: number
  /** Kaynak dosyada başlangıç (sn) */
  offset: number
  /** Çalan uzunluk (sn) */
  length: number
  /** Kaynağın tam süresi (sn): kırpma sınırı */
  source: number
  /** dB */
  gain: number
  fadeIn: number
  fadeOut: number
}

export interface MixTrack {
  id: string
  name: string
  color: string
  /** dB */
  volume: number
  /** -1 sol … 1 sağ */
  pan: number
  mute: boolean
  solo: boolean
  /** Üç bantlı EQ (dB) */
  low: number
  mid: number
  high: number
  /** Yankı gönderimi 0…1 */
  reverb: number
}

export interface MixSession {
  id: string
  name: string
  bpm: number
  snap: boolean
  tracks: MixTrack[]
  clips: MixClip[]
  master: { volume: number; limiter: boolean; reverbSeconds: number }
  updatedAt?: number
}

export interface SoundStudio {
  sessions: MixSession[]
  current?: string
  /** Ritim ve Melodi Makinesi desenleri */
  loops?: LoopPattern[]
  currentLoop?: string
  /** Efekt Laboratuvarı ses bankası */
  sfx?: SfxDesign[]
  /** Ortam Sesi Stüdyosu sahneleri */
  ambience?: AmbScene[]
}

export type AmbKind = 'rain' | 'wind' | 'fire' | 'ocean' | 'stream' | 'birds' | 'crickets' | 'drips' | 'hum' | 'thunder'
/** Ortam sesi katmanı (aralıklar shared/ambience.ts AMB_PARAMS'ta) */
export interface AmbLayer {
  id: string
  kind: AmbKind
  /** dB */
  gain: number
  pan: number
  density: number
  tone: number
  width: number
  seed: number
  mute: boolean
}
export interface AmbScene {
  id: string
  name: string
  /** Döngü uzunluğu, saniye */
  length: number
  /** dB */
  master: number
  layers: AmbLayer[]
  at: number
}

export type SfxWave = 'square' | 'saw' | 'triangle' | 'sine' | 'noise'
export type SfxKind = 'coin' | 'laser' | 'explosion' | 'powerup' | 'hit' | 'jump' | 'blip' | 'magic' | 'click'

/** Efekt Laboratuvarı parametreleri (birimler ve aralıklar shared/sfx.ts PARAMS'ta) */
export interface SfxParams {
  wave: SfxWave
  /** Gürültü ve rastgelelik tohumu */
  seed: number
  attack: number
  sustain: number
  punch: number
  decay: number
  freq: number
  slide: number
  deltaSlide: number
  minFreq: number
  vibDepth: number
  vibSpeed: number
  arpMult: number
  arpTime: number
  repeat: number
  duty: number
  dutySweep: number
  lpf: number
  lpfSweep: number
  resonance: number
  hpf: number
  flanger: number
  flangerSweep: number
  crushBits: number
  crushRate: number
  gain: number
}

export interface SfxDesign {
  id: string
  name: string
  kind: SfxKind
  params: SfxParams
  at: number
}

export type DrumVoice = 'kick' | 'snare' | 'clap' | 'hat' | 'openhat' | 'tom' | 'rim' | 'shaker'
export type SynthPreset = 'bass' | 'pluck' | 'keys' | 'pad' | 'lead'
export type ScaleId = 'minor' | 'major' | 'dorian' | 'phrygian' | 'harmonicMinor' | 'minorPentatonic' | 'majorPentatonic'

/** Davul kanalı: adım başına vuruş gücü (0 = boş, 1 = vurgu) */
export interface DrumLane {
  id: string
  voice: DrumVoice
  steps: number[]
  gain: number
  pan: number
  /** Yarım ton */
  tune: number
  /** Sönüm çarpanı (0.3…2) */
  decay: number
  mute: boolean
}

/** deg: gama derecesi (0 = alttaki kök); len: adım */
export interface SynthNote {
  step: number
  deg: number
  len: number
  vel: number
}

export interface SynthLane {
  id: string
  preset: SynthPreset
  octave: number
  notes: SynthNote[]
  gain: number
  pan: number
  /** Parlaklık (filtre) 0…1 */
  cutoff: number
  mute: boolean
}

export interface LoopPattern {
  id: string
  name: string
  bpm: number
  steps: 16 | 32
  /** Tek adımların gecikmesi (adımın 0…0.5'i) */
  swing: number
  /** Kök nota (0 = C … 11 = B) */
  root: number
  scale: ScaleId
  drums: DrumLane[]
  synths: SynthLane[]
  updatedAt?: number
}

// ---------------------------------------------------------------------------
// Hikâye Odası

export type ChapterStatus = 'idea' | 'draft' | 'done'

export interface StoryChapter {
  id: string
  title: string
  /** Kısa özet: yapay zekâ yazarken plan, sonraki bölümler için hafıza */
  summary: string
  /** Bölümün metni (düz yazı, paragraflar boş satırla ayrılır) */
  text: string
  status: ChapterStatus
  /** Bakış açısı karakteri (isteğe bağlı) */
  pov?: string
  updatedAt?: number
}

export type CardColor = 'yellow' | 'pink' | 'blue' | 'green' | 'white' | 'orange'

/** Mantar panodaki not kartı (sahne, fikir, ipucu) */
export interface StoryCard {
  id: string
  title: string
  text: string
  color: CardColor
  /** Panodaki yeri (piksel, sol üst köşe) */
  x: number
  y: number
  /** Hafif eğiklik (derece) */
  rot: number
  /** Bağlı bölüm (isteğe bağlı) */
  chapterId?: string
}

/** Kartlar arasındaki kırmızı ip */
export interface StoryLink {
  id: string
  from: string
  to: string
  label?: string
}

export type CircleModel = 'harmon' | 'hero' | 'kishotenketsu' | 'quest'

export interface StoryCircleStep {
  id: string
  title: string
  text: string
}

/** Hikâye döngüsü: çember üzerinde sıralı adımlar (Hikâye Çemberi, Kahramanın Yolculuğu ...) */
export interface StoryCircle {
  id: string
  name: string
  model: CircleModel
  steps: StoryCircleStep[]
}

export interface StoryRoom {
  chapters: StoryChapter[]
  cards: StoryCard[]
  links: StoryLink[]
  circles: StoryCircle[]
  /** Anlatım üslubu (yapay zekâ yazarken uyar): kişi, zaman, ton */
  voice: string
  updatedAt?: number
}

// ---------------------------------------------------------------------------
// Oyun verisi (Unreal'da Data Asset + StringTable olur)

export type ItemType = 'weapon' | 'armor' | 'consumable' | 'material' | 'key' | 'quest' | 'misc'
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary'

export interface GameItem {
  /** Satır adı: küçük harf, ASCII, alt çizgi */
  id: string
  name: string
  type: ItemType
  rarity: Rarity
  description: string
  value: number
  weight: number
  maxStack: number
  damage: number
  armor: number
  heal: number
  /** Mesh (ve ikon) gelen asset (AssetSpec.id) */
  asset?: string
  /** Ayrı ikon asset'i (yoksa asset'in ikonu) */
  icon?: string
}

export type EnemyBehavior = 'melee' | 'ranged' | 'caster' | 'swarm' | 'boss' | 'passive'

export interface GameEnemy {
  id: string
  name: string
  description: string
  /** Region.id ('' = her yerde) */
  region: string
  level: number
  health: number
  damage: number
  /** cm/s */
  speed: number
  xp: number
  behavior: EnemyBehavior
  /** GameItem.id */
  drops: string[]
  asset?: string
}

export type ObjectiveType = 'kill' | 'collect' | 'talk' | 'reach' | 'use'

export interface QuestObjective {
  type: ObjectiveType
  /** kill → GameEnemy.id, collect / use → GameItem.id, talk → konuşmacı, reach → yer */
  target: string
  count: number
  text: string
}

export interface GameQuest {
  id: string
  title: string
  summary: string
  region: string
  giver: string
  objectives: QuestObjective[]
  rewardXp: number
  rewardGold: number
  rewardItems: string[]
  /** Önce bitmesi gereken görev ('' = yok) */
  requires: string
  /** Görevi veren konuşmanın ilk satırı (DialogueLine.id) */
  dialogue: string
}

export interface DialogueLine {
  id: string
  speaker: string
  text: string
  /** Seçenek yoksa sonraki satır ('' = konuşma biter) */
  next: string
  choices: { text: string; next: string }[]
  /** İlgili görev */
  quest: string
  /** Oyunun tepki vereceği olay, ör. quest_accept, quest_complete, open_shop */
  event: string
  /** Seslendirme asset'i (AssetSpec.id) */
  voice?: string
  /** Diyalog haritasındaki konum (yalnız düzenleyici; dışa aktarılmaz) */
  x?: number
  y?: number
}

export interface GameData {
  items: GameItem[]
  enemies: GameEnemy[]
  quests: GameQuest[]
  dialogue: DialogueLine[]
  updatedAt?: number
}

export type GameDataTable = 'items' | 'enemies' | 'quests' | 'dialogue'

// ---------------------------------------------------------------------------
// Evren Kitabı

export type BiomeType = 'desert' | 'forest' | 'jungle' | 'snow' | 'swamp' | 'grassland' | 'mountain' | 'coast' | 'volcanic' | 'cave' | 'urban' | 'ruins' | 'scifi'

export interface Faction {
  id: string
  name: string
  description: string
  /** ör. "lacivert ve altın" */
  colors: string
  /** Görsel üslup: zırh, mimari, amblem */
  style: string
}

export interface Region {
  id: string
  name: string
  biome: BiomeType
  description: string
  time: 'day' | 'sunset' | 'night' | 'overcast'
  /** Faction.id */
  faction?: string
  density: 'sparse' | 'normal' | 'dense'
  /** Boş = biyomun tipik mimarisi */
  architecture?: string
  /** Haritadaki rengi (sRGB 0-255); yoksa biyomun rengi */
  color?: [number, number, number]
}

export interface World {
  factions: Faction[]
  regions: Region[]
}

// ---------------------------------------------------------------------------
// Harita Masası: yükseklik, su, bölge boyası, oynanış alanları, önemli noktalar, yollar
// Konumlar 0-1 arası (x doğuya / görselin sağına, y güneye / görselin altına); Unreal'da x → +X, y → +Y.

export interface MapPoint {
  x: number
  y: number
}

/** Hikâye aşaması: alanların açıldığı, noktaların ait olduğu sıra (ör. perdeler) */
export interface MapStage {
  id: string
  name: string
  /** Oyun Tasarımı'ndaki perde (StoryAct.id) */
  actId?: string
  note?: string
}

export type MapZoneKind = 'open' | 'story' | 'level' | 'safe' | 'danger' | 'blocked'

/** Oynanış alanı (çokgen): seviye aralığı, hangi aşamada açıldığı, kilitliyken geçilip geçilemeyeceği */
export interface MapZone {
  id: string
  name: string
  kind: MapZoneKind
  points: MapPoint[]
  /** Önerilen en düşük / en yüksek oyuncu seviyesi (0 = yok) */
  minLevel: number
  maxLevel: number
  /** Açıldığı aşama (MapStage.id; '' = baştan açık) */
  opensAt: string
  /** Açılana kadar görünmez duvar (yoksa yalnız uyarı) */
  hard: boolean
  note: string
}

export type MapPoiKind = 'spawn' | 'story' | 'breaking' | 'quest' | 'npc' | 'settlement' | 'camp' | 'dungeon' | 'boss' | 'landmark' | 'vista' | 'travel' | 'resource' | 'secret'

export interface MapPoi {
  id: string
  name: string
  kind: MapPoiKind
  x: number
  y: number
  /** Hikâyede ait olduğu aşama (MapStage.id; '' = herhangi) */
  stage: string
  /** Kırılma noktası: ulaşılınca açtığı aşama (MapStage.id) */
  unlocks?: string
  /** Aşama içindeki hikâye sırası (küçük önce) */
  order?: number
  /** Önerilen seviye (0 = yok) */
  level?: number
  /** Bağlı görev (GameQuest.id) */
  quest?: string
  /** Bağlı hikâye bölümü (StoryChapter.id) */
  chapter?: string
  /** NPC: karakter (StoryCharacter.id) ya da diyalogdaki konuşmacı adı */
  npc?: string
  note: string
}

export interface MapPath {
  id: string
  name: string
  kind: 'road' | 'trail'
  points: MapPoint[]
  /** Genişlik (m) */
  width: number
}

export interface MapRiver {
  id: string
  name: string
  points: MapPoint[]
  /** Ağızdaki genişlik ve derinlik (m); kaynakta daha dar başlar */
  width: number
  depth: number
  /** Doğal kıvrım (0 düz, 1 çok kıvrımlı); yoksa 0 */
  meander?: number
}

/** Göl: tohum noktasından su seviyesinin altında kalan çukur dolar */
export interface MapLake {
  id: string
  name: string
  x: number
  y: number
  /** Su yüzeyi (m, haritanın en alçak noktasına göre) */
  level: number
}

export interface WorldMap {
  id: string
  name: string
  /** Kenar uzunluğu (m) */
  sizeM: number
  /** Yükseklik aralığı (m): 0 en alçak, 1 en yüksek nokta */
  heightM: number
  /** Yükseklik haritası çözünürlüğü (Unreal Landscape: 505, 1009, 2017, 4033, 8129) */
  res: number
  /** Deniz seviyesi (m, en alçak noktaya göre); yoksa deniz yok */
  seaM?: number
  /** Bölge boyasındaki bölgeler: boya değeri i (1..n) → regionIds[i - 1] (Region.id); 0 = boyanmamış */
  regionIds: string[]
  stages: MapStage[]
  zones: MapZone[]
  pois: MapPoi[]
  paths: MapPath[]
  rivers: MapRiver[]
  lakes: MapLake[]
  /** İçe aktarılan kaynak görsel (proje klasörüne göre) */
  source?: string
  /** Son Unreal aktarımı */
  ue?: { at: number; folder: string; landscape?: string; level?: string }
  /** Gezegen üreticisinden geldiyse tarifi: aynı tarif aynı dünyayı verir */
  planet?: PlanetRecipe
  updatedAt?: number
}

export type PlanetType = 'living' | 'ocean' | 'desert' | 'ice' | 'crystal' | 'volcanic' | 'barren' | 'heavy'

/** Denizini dolduran şey (shared/planetModel.ts → PLANET_LIQUIDS) */
export type PlanetLiquid = 'water' | 'ice' | 'lava' | 'acid' | 'metal' | 'cloud'

/** Arazi kalıbı: biyomun yeryüzü biçimi (shared/planetModel.ts → PLANET_FORMS) */
export type PlanetForm =
  | 'meadow'
  | 'swamp'
  | 'forest'
  | 'giantForest'
  | 'terraces'
  | 'canyons'
  | 'badlands'
  | 'crystal'
  | 'dunes'
  | 'saltFlats'
  | 'pillars'
  | 'plates'
  | 'peaks'
  | 'snowPeaks'
  | 'iceField'
  | 'iceShell'
  | 'volcano'
  | 'lava'
  | 'craters'
  | 'reef'
  | 'abyss'

export interface PlanetBiome {
  form: PlanetForm
  name: string
  /** İklimdeki yeri: 0 karanın en soğuk, 1 en sıcak yeri */
  temp: number
  /** 0 karanın en kuru, 1 en nemli yeri */
  wet: number
  /** Haritadaki rengi; yoksa kalıbın rengi */
  color?: [number, number, number]
}

export interface PlanetRecipe {
  type: PlanetType
  name: string
  seed: number
  /** Kenar uzunluğu (m) */
  sizeM: number
  /** En yüksek dağ (deniz seviyesinden m) */
  peakM: number
  /** Denizin en derin yeri (m) */
  depthM: number
  /** Denizin payı (0-0.9) */
  water: number
  /** fixed: güneş göğün bir yerinde durur, sıcaklık ona uzaklığa göre; turning: sıcaklık kuzeyden güneye */
  sun: 'fixed' | 'turning'
  /** Sabit güneşin altındaki nokta (0-1) */
  sunX: number
  sunY: number
  /** -1 soğuk biyomlar yayılır, 1 sıcak biyomlar yayılır */
  warmth: number
  /** En fazla nehir sayısı */
  rivers: number
  /** Yağmurun oyması (0-1) */
  erosion: number
  /** En fazla mağara sayısı */
  caves: number
  /** Oyun için bilgi: yer çekimi (g), bir günün süresi (dk; 0 = gece yok), tehlike */
  gravity: number
  dayMin: number
  hazard: string
  /** Karadaki biyomlar; ilki başlangıç biyomudur */
  biomes: PlanetBiome[]
  sea?: { form: PlanetForm; name: string }
  /** Deniz, göl ve nehirdeki sıvı; yoksa su */
  liquid?: PlanetLiquid
}

// ---------------------------------------------------------------------------
// Oyun tasarımı

export type DesignNodeType = 'action' | 'challenge' | 'reward' | 'progress' | 'decision' | 'story' | 'state'

export interface DesignNode {
  id: string
  label: string
  type: DesignNodeType
  note: string
  x: number
  y: number
}

export interface DesignEdge {
  id: string
  from: string
  to: string
  label: string
}

/** Akış şeması: oyun döngüsü (çekirdek / oturum / meta), hikâye döngüsü ya da serbest akış */
export interface DesignGraph {
  id: string
  name: string
  scope: 'core' | 'session' | 'meta' | 'story' | 'other'
  description: string
  nodes: DesignNode[]
  edges: DesignEdge[]
}

export interface StoryAct {
  id: string
  title: string
  summary: string
  beats: string[]
}

export interface StoryCharacter {
  id: string
  name: string
  role: string
  description: string
  arc: string
}

export type UiWidgetType = 'text' | 'button' | 'image' | 'bar' | 'list' | 'icon' | 'input' | 'panel'

export interface UiWidget {
  type: UiWidgetType
  label: string
  /** Oyundaki veri kaynağı, ör. "Player.Health", "Vehicle.Speed" */
  binding: string
}

export interface UiScreen {
  id: string
  name: string
  purpose: string
  /** Ne zaman görünür (ör. "sürüş sırasında", "Esc") */
  when: string
  /** HUD (oyun üstü) mı, tam ekran menü mü */
  layer: 'hud' | 'menu' | 'popup'
  widgets: UiWidget[]
  /** Geçilebilen ekranların id'leri */
  next: string[]
}

/** Sahneli menünün arka planı: hazır set ya da Harita Masası'ndan bir harita */
export type SceneSet = 'hangar' | 'campfire' | 'hall' | 'orbit' | 'map'
/** Çekime nasıl gelinir */
export type ShotMove = 'fly' | 'dolly' | 'orbit' | 'whip' | 'fade' | 'cut'
/** Çekimde beklerken kamera hareketi */
export type ShotIdle = 'still' | 'drift' | 'orbit' | 'sway'
export type MenuSide = 'left' | 'center' | 'right'

export interface MenuShot {
  /** UiScreen.id */
  screen: string
  /** Kamera ve baktığı nokta (metre: x doğu, y yukarı, z güney) */
  pos: [number, number, number]
  look: [number, number, number]
  /** Yatay görüş açısı (derece) */
  fov: number
  /** Alan derinliği bulanıklığı 0..1 */
  blur: number
  /** Menünün ekrandaki yeri */
  side: MenuSide
  move: ShotMove
  /** Geçiş süresi (ms) */
  ms: number
  idle: ShotIdle
}

export interface MenuScene {
  set: SceneSet
  /** set 'map' ise WorldMap.id */
  mapId?: string
  time: 'day' | 'sunset' | 'night'
  /** Odakta duran 3B asset (AssetSpec.id; üretilmiş GLB) */
  centerpiece?: string
  shots: MenuShot[]
  updatedAt?: number
}

export interface GameDesign {
  pitch: string
  fantasy: string
  audience: string
  pillars: string[]
  mechanics: { name: string; description: string }[]
  loops: DesignGraph[]
  story: { premise: string; themes: string[]; acts: StoryAct[]; characters: StoryCharacter[] }
  screens: UiScreen[]
  updatedAt?: number
}

export type DesignSection = 'core' | 'loops' | 'story' | 'screens'

export type ParamValue = string | number | boolean

export interface GeneratedPrompt {
  target: string
  prompt: string
  negative_prompt: string
  texture_prompt: string
  duration_seconds: number
  loop: boolean
  pose: 'none' | 'a-pose' | 't-pose'
  rationale: string
}

export interface QAReport {
  score: number
  pass: boolean
  issues: string[]
  strengths: string[]
  prompt_fix: string
  summary: string
  technical: string[]
  /** Denetçiye göre daha iyi bir prompt'la aynı üretici bu sorunları giderebilir mi (yoksa üreticinin / hattın sınırı mı) */
  fixable?: boolean
  /** Sorun türleri (QA_TAGS) */
  tags?: string[]
}

export type MeshyResource = 'text-to-3d' | 'image-to-3d' | 'multi-image-to-3d' | 'retexture' | 'remesh' | 'rigging' | 'text-to-image'

export interface ModelStats {
  tris: number
  originalTris: number
  verts: number
  objects: number
  materials: number
  hasUV: boolean
  dims: [number, number, number]
  rigged: boolean
  decimated: boolean
  scaled: number
  /** Blender'ın çıkardığı UCX çarpışma parçası sayısı */
  collisionHulls?: number
  /** 0-1 karesinde kullanılan UV alanı (0-1) */
  uvCoverage?: number
  /** Üst üste binen UV alanı / kullanılan alan (0-1) */
  uvOverlap?: number
  /** px/m (doku çözünürlüğüne göre) */
  texelDensity?: number
  surfaceArea?: number
  boundaryEdges?: number
  nonManifoldEdges?: number
}

export type Artifact =
  | { kind: 'asset'; asset: AssetSpec }
  | { kind: 'prompt'; prompt: GeneratedPrompt }
  /** maps: PBR seti (BaseColor, Normal, Roughness, AO, Height, ORM…) — Unreal'da materyal instance olur */
  | { kind: 'image'; files: string[]; meshyTaskId?: string; meshyResource?: MeshyResource; maps?: Record<string, string>; flipbook?: FlipbookMeta; ui?: UiMeta }
  | {
      kind: 'model'
      file: string
      glb?: string
      meshyTaskId?: string
      meshyResource?: MeshyResource
      thumbnail?: string
      previews?: string[]
      textures?: Record<string, string>
      stats?: ModelStats
      rigged?: boolean
      animations?: Record<string, string>
      textured?: boolean
      /** Montaj ve hareket rigi sonucu (assembly.json): parçalar, soketler, hasar, klipler */
      assembly?: string
      /** Modüler kit: her parça ayrı statik mesh (file ilk parçadır) */
      parts?: { key: string; name: string; file: string; tris: number; collision: number }[]
      /** Modüler kit ızgarası (metre) */
      grid?: { module: number; height: number }
      /** Arazi: yükseklik haritası, katman maskesi ve Unreal Landscape içe aktarma değerleri */
      terrain?: TerrainMeta
      /** Dış araçta (Blender) düzenlendi: file / glb köprü klasöründeki dışa aktarımı gösterir */
      edited?: { tool: string; blend: string; at: number }
      /** Düzenlemeden önceki hali ("Orijinale dön") */
      original?: { file: string; glb?: string; stats?: ModelStats; previews?: string[]; thumbnail?: string }
    }
  /** target: istenen süre ve döngü (kalite kontrol karşılaştırır) */
  | { kind: 'audio'; files: string[]; target?: { seconds?: number; loop?: boolean }; meta?: AudioMeta }
  /** Uyarlanabilir müzik: aynı tempoda durum döngüleri (keşif / gerilim / savaş); Unreal'da "State" girişli MetaSound */
  | { kind: 'musicset'; states: { file: string; label: string }[]; target?: { seconds?: number; loop?: boolean }; meta?: AudioMeta }
  | { kind: 'audioset'; layers: { file: string; baseRpm: number; label: string }[]; dynamic: DynamicSoundSpec; target?: { seconds?: number; loop?: boolean } }
  | { kind: 'animation'; clip: string; bvh: string; fbx: string; seconds: number; rootMotion: string; loop?: boolean; motion?: ClipMotionInfo }
  | { kind: 'report'; report: QAReport }

export interface TerrainMeta {
  biome: string
  /** 16 bit gri PNG (Unreal Landscape → Import from File) */
  heightmap: string
  /** RGBA katman ağırlıkları: R çimen, G kaya, B kum / kıyı, A kar */
  splat: string
  sizeM: number
  heightM: number
  water: boolean
  /** Deniz seviyesi (en alçak noktaya göre, m); mesh'te deniz seviyesi z = 0 */
  seaLevelM?: number
  /** Landscape içe aktarma: çözünürlük, XY ölçeği (cm / kare), Z ölçeği, konum Z (cm) */
  landscape: { resolution: number; scaleXyCm: number; scaleZ: number; locationZCm: number }
  coverage: Record<string, number>
}

export interface AudioMeta {
  purpose?: 'music' | 'sfx' | 'voice' | 'ambience' | 'ui'
  bpm?: number
  bars?: number
  lufs?: number
  loop?: boolean
  /** Konuşma: altyazı metni ve konuşan */
  text?: string
  character?: string
}

export type NodeStatus = 'idle' | 'running' | 'done' | 'failed' | 'skipped' | 'retrying'

export interface NodeRunState {
  status: NodeStatus
  progress: number
  logs: string[]
  outputs?: Record<string, Artifact>
  attempts: number
  error?: string
  /** Sonuç önbellekten geldi (yeniden üretilmedi) */
  cached?: boolean
  /** Bu düğümün harcaması ve süresi (tahminler geçmişten öğrenir) */
  cost?: { usd: number; credits: number; chars: number }
  ms?: number
  /** Kalite kontrol: aday puanları ve seçilen */
  candidates?: { score: number; chosen: boolean }[]
  /** Köken: servis, model, workflow, seed (lisans defteri için) */
  provenance?: Provenance
  /** Denetleyici kaydı (Ajan Görevi): izin kararı, ön kontrol becerisi, çıktı doğrulaması */
  harness?: HarnessRecord
}

/** Ajan Görevi izninin arayüzdeki görünümü */
export interface AgentTrustView {
  /** Onay sormadan dış araç ya da terminal kullanacak */
  needs: boolean
  /** Bu bilgisayarda bu proje ve bu içerik için izin verilmiş */
  granted: boolean
  servers: string[]
  shell: boolean
}

/** Bir ajan adımının denetim kaydı: neye izin verildi, hangi beceri sonucu, hangi dosyalar kabul edildi */
export interface HarnessRecord {
  /** not-needed: dış araç ve terminal yok; granted: bu bilgisayarda bu içerik için izin verilmiş */
  policy: 'not-needed' | 'granted'
  servers: string[]
  shell: boolean
  skill?: SkillRunRecord
  output?: { ok: boolean; accepted: number; errors: string[]; warnings: string[] }
}

/** Bir adımın kökeni (licenses.ts SERVICES / MODELS anahtarları) */
export interface Provenance {
  service: string
  model?: string
  workflow?: string
  seed?: number
}

export type JobStatus = 'queued' | 'running' | 'done' | 'failed' | 'canceled'

export interface Job {
  id: string
  pipelineId: string
  pipelineName: string
  assetId: string
  assetName: string
  status: JobStatus
  createdAt: number
  finishedAt?: number
  outDir: string
  nodes: Record<string, NodeRunState>
  cost: { claudeUsd: number; meshyCredits: number; audioChars: number }
  error?: string
  warnings: string[]
  /** Toplu üretimin parçasıysa */
  batchId?: string
  /** Açık proje dışındaki bir projenin işi (web'den istenen üretim): o projenin adı; açık projenin asset'leri değişmez */
  external?: string
  /** Kalite kontrol sonucu: geçti mi, son / seçilen puan, eşik tutmayınca en iyi deneme mi tutuldu */
  quality?: { passed: boolean; score?: number; kept?: boolean }
}

/** Toplu üretim planındaki bir asset */
export interface BatchPlanItem {
  assetId: string
  assetName: string
  kind: AssetKind
  pipelineId: string
  pipelineName: string
  expected: { usd: number; credits: number; chars: number; seconds: number }
  worst: { usd: number; credits: number; chars: number; seconds: number }
  /** Doluysa üretilmeyecek: neden */
  skip?: string
}

export interface BatchPlan {
  items: BatchPlanItem[]
  expected: { usd: number; credits: number; chars: number; seconds: number }
  worst: { usd: number; credits: number; chars: number; seconds: number }
  /** Tahmini toplam (Meshy kredisi ve ElevenLabs karakteri dolara çevrilmiş) */
  expectedUsd: number
  worstUsd: number
  /** Tahmini duvar saati süresi (aynı anda çalışan işlerle) */
  wallSeconds: number
  /** Tahmin geçmiş işlerden öğrenildi mi */
  learned: boolean
}

export interface BatchRecord {
  id: string
  name: string
  createdAt: number
  finishedAt?: number
  status: 'running' | 'done' | 'stopped'
  /** 0 = sınırsız */
  budgetUsd: number
  expectedUsd: number
  worstUsd: number
  wallSeconds: number
  useCache: boolean
  jobIds: string[]
  skipped: { assetId: string; assetName: string; reason: string }[]
  counts: { total: number; done: number; failed: number; canceled: number }
  spentUsd: number
  stoppedReason?: string
  /** Rapor yazıldı */
  report?: boolean
}

/** Uygulama güncellemesi: kurulu sürüm indirip kurar, taşınabilir sürüm yalnızca haber verir */
export interface UpdateState {
  mode: 'installed' | 'portable' | 'dev'
  current: string
  status: 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error'
  /** Bulunan yeni sürüm */
  version?: string
  releaseDate?: string
  /** Sürüm notları (Markdown ya da düz metin) */
  notes?: string
  /** İndirme yüzdesi (0–100) */
  percent?: number
  error?: string
  checkedAt?: number
  /** Sürüm sayfası (taşınabilir sürüm buradan indirir) */
  pageUrl?: string
}

export interface SettingsPublic {
  claudeModel: string
  /** Arayüz dili: 'auto' = sistem dili */
  language: LangSetting
  hasKeys: { anthropic: boolean; meshy: boolean; elevenlabs: boolean; huggingface: boolean; comfy: boolean }
  /** Manny/Quinn IK Rig yolu (retarget kaynağı) */
  mannyIkRig: string
  wslDistro: string
  kimodoUrl: string
  kimodoBackend: 'native' | 'wsl'
  kimodoHome: string
  /** ComfyUI sunucuları (bu bilgisayar, ağdaki diğer bilgisayarlar, uzak GPU) */
  comfyServers: (ComfyServer & { hasToken: boolean })[]
  /** '' / 'auto' = uygun olanı seç, yoksa sunucu kimliği */
  comfyDefaultServer: string
  /** Kayıtlı workflow'lar */
  comfyWorkflows: ComfyWorkflowEntry[]
  /** '' = yerleşik SDXL şablonu */
  comfyDefaultWorkflow: string
  comfyHome: string
  /** Web sunucusu: aynı arayüzü tarayıcıdan paylaşma */
  web: WebConfig
  /** Git deposundan kurulan özel arka uçlar (Gradio / HTTP) */
  customBackends: CustomBackend[]
  /** Özel arka uçların kurulduğu klasör */
  backendsHome: string
  blenderPath: string
  /** Unreal MCP sunucusu (Remote Execution yoksa yedek yol) */
  ueMcpUrl: string
  /** Komutların gideceği Unreal projesi (birden çok editör açıkken); boş = ilk bulunan */
  ueProject: string
  projectDir: string
  audioFormat: string
  concurrency: number
  parallelSteps: number
  nodeCache: boolean
  /** Ticari mod: ticari kullanılamayan servis / modelle hat başlatılmaz */
  commercialMode: boolean
  /** Ücretli planı olan servisler (meshy, elevenlabs): lisans durumu buna göre */
  paidPlans: string[]
  llmProviders: LlmProvider[]
  llmRoles: LlmRoles
  mcpServers: McpServerConfig[]
  mcpExpose: McpExpose
  /** Kalite politikası (Ayarlar → Kalite) */
  quality: QualitySettings
  webSearch: boolean
  /** Açılışta yeni sürüm denetimi (GitHub Releases) */
  updateCheck: boolean
  cloudSync: boolean
}

export interface SettingsPatch {
  claudeModel?: string
  language?: LangSetting
  comfyServers?: ComfyServer[]
  comfyDefaultServer?: string
  comfyDefaultWorkflow?: string
  /** Sunucu erişim token'ları (sunucu kimliği → token; boş = sil) */
  comfyTokens?: Record<string, string>
  comfyHome?: string
  web?: WebConfig
  customBackends?: CustomBackend[]
  backendsHome?: string
  blenderPath?: string
  ueMcpUrl?: string
  ueProject?: string
  projectDir?: string
  audioFormat?: string
  concurrency?: number
  parallelSteps?: number
  nodeCache?: boolean
  commercialMode?: boolean
  paidPlans?: string[]
  mannyIkRig?: string
  wslDistro?: string
  kimodoUrl?: string
  kimodoBackend?: 'native' | 'wsl'
  kimodoHome?: string
  secrets?: { anthropic?: string; meshy?: string; elevenlabs?: string; huggingface?: string; comfy?: string }
  llmProviders?: LlmProvider[]
  llmRoles?: LlmRoles
  mcpServers?: McpServerConfig[]
  mcpExpose?: McpExpose
  webSearch?: boolean
  updateCheck?: boolean
  cloudSync?: boolean
  /** Sağlayıcı anahtarları (id → anahtar; boş = sil) */
  providerKeys?: Record<string, string>
  quality?: QualitySettings
}

export interface ImportResult {
  assets: AssetSpec[]
  palette: PaletteEntry[]
  materials: MaterialEntry[]
  sheets: { name: string; rows: number; usedAs: string }[]
}

export interface UeNode {
  nodeId: string
  projectName: string
  engineVersion: string
  machine: string
}

// ---------------------------------------------------------------------------
// Brief Chat (Atölye)

export interface BriefOption {
  label: string
  description?: string
}

export interface BriefQuestion {
  toolUseId: string
  question: string
  options: BriefOption[]
  multi: boolean
}

export type BriefViewItem =
  | { kind: 'user'; text: string; images?: string[]; links?: string[] }
  | { kind: 'assistant'; text: string }
  | { kind: 'question'; question: BriefQuestion; answer?: string }
  | { kind: 'event'; text: string }

export interface BriefSpec {
  name: string
  kind: AssetKind
  category: string
  description: string
  style: string
  tier: string
  triBudget: number
  size: string
  palette: string[]
  materials: string
  world: string
  notes: string
}

export interface KitItem {
  key: string
  group: 'model' | 'doku' | 'ses' | 'vfx' | 'animasyon'
  kind: AssetKind
  name: string
  role: string
  purpose: string
  description: string
  priority: string
  include: boolean
  /** Ek modeller: gerçek ölçü ("0,9 m") ve nesnenin kendi malzemesi; boşsa ana asset'inki kullanılır */
  size?: string
  materials?: string
  /** Kütüphanede zaten varsa onun id'si (yeniden üretilmez) */
  existingId?: string
  dynamic?: DynamicSoundSpec
  /** Animasyon kitleri için Kimodo prompt'u ve süresi */
  motion?: { prompt: string; seconds: number; loop: boolean }
}

export interface Brief {
  id: string
  title: string
  status: 'drafting' | 'ready' | 'committed'
  createdAt: number
  updatedAt: number
  spec: BriefSpec
  kit: KitItem[]
  refs: string[]
  links: string[]
  view: BriefViewItem[]
  /** Claude mesaj geçmişi (append-only, thinking blokları dahil olduğu gibi saklanır) */
  history: unknown[]
  pending?: BriefQuestion
  /** ask_question dışındaki araçların, kullanıcı cevabıyla birlikte gönderilecek sonuçları */
  pendingResults?: unknown[]
  summary?: string
  costUsd: number
  committedAssetIds?: string[]
  /** 'guided' (varsayılan) = yönetmen soru sorar; 'auto' = verilenle ve tasarım diliyle eksikleri kendi doldurup kiti tek seferde çıkarır */
  mode?: BriefMode
}

export type BriefMode = 'guided' | 'auto'

export type BriefEvent =
  { type: 'delta'; briefId: string; text: string } | { type: 'thinking'; briefId: string; on: boolean } | { type: 'brief'; brief: Brief } | { type: 'error'; briefId: string; error: string }

export interface BriefInput {
  text: string
  images?: string[]
  links?: string[]
  /** Bekleyen soruya cevap */
  answer?: string
}

// ---------------------------------------------------------------------------
// Animasyon (Kimodo)

export interface AnimSegment {
  text: string
  seconds: number
}

export interface AnimClip {
  id: string
  characterId: string
  name: string
  segments: AnimSegment[]
  loop: boolean
  rootMotion: 'root' | 'inplace' | 'raw'
  seed: number
  steps: number
  status: 'idle' | 'queued' | 'running' | 'done' | 'failed'
  error?: string
  bvh?: string
  fbx?: string
  seconds?: number
  updatedAt: number
}

// ---------------------------------------------------------------------------
// Animasyon sistemleri: birbiriyle senkron, birbirini tamamlayan klip setleri

export type AnimSystemKind = 'single' | 'montage' | 'blendspace1d' | 'blendspace2d' | 'statemachine' | 'aimoffset' | 'motionmatching'

/** Klibin sistemdeki görevi — kök yolu ve poz eşleme bundan türetilir */
export type AnimClipRole = 'idle' | 'loop' | 'start' | 'stop' | 'turn' | 'pivot' | 'action' | 'jump_start' | 'jump_loop' | 'land' | 'aim' | 'other'

export interface AnimSystemClip {
  /** Sistem içi anahtar, ör. "walk_fwd" */
  key: string
  label: string
  /** Kart grubu, ör. "Döngüler", "Başlangıçlar" */
  group: string
  role: AnimClipRole
  /** Kimodo promptu (İngilizce, "A person ..." ile başlar) */
  prompt: string
  seconds: number
  loop: boolean
  rootMotion: 'root' | 'inplace'
  /** Hedef hız (m/sn); start/stop/pivot için başlangıç hızı */
  speed: number
  /** Bitiş hızı (m/sn) — start: 0→speed, stop: speed→0 gibi */
  speedEnd?: number
  /** Hareket yönü, bakışa göre derece (0 ileri, 90 sağ, -90 sol, 180 geri) */
  moveDir: number
  /** Klip boyunca toplam dönüş, derece (sağ +) */
  turn: number
  /** Başlangıç pozu bu klibin son pozuna eşlenir */
  from?: string
  /** Bitiş pozu bu klibin ilk pozuna eşlenir */
  to?: string
  /** Kök yolu kısıtı uygulansın mı (hız/yön/dönüş tam tutsun) */
  constrainPath: boolean
  /** Blend Space / Aim Offset koordinatı (boşsa ölçümden) */
  sample?: { x: number; y?: number }
  /** Aim Offset için hedef açılar */
  aim?: { yaw: number; pitch: number }
  enabled: boolean
  seed?: number
  /** Üretimde oluşturulan ANM asset'i */
  assetId?: string
}

export interface AnimSystemAxis {
  name: string
  min: number
  max: number
  grid: number
}

export interface AnimSystem {
  id: string
  name: string
  kind: AnimSystemKind
  characterId: string
  /** Kimodo özne ifadesi, ör. "A tired soldier" (her prompta aynı stil) */
  style: string
  description: string
  clips: AnimSystemClip[]
  axes?: { x: AnimSystemAxis; y?: AnimSystemAxis }
  createdAt: number
  updatedAt: number
  producing?: boolean
  lastBuild?: { at: number; ok: boolean; notes: string[]; errors: string[]; script?: string; assets?: string[] }
}

export interface ClipMotionInfo {
  measured: { seconds: number; distance: number; speed: number; displacementSpeed: number; direction: number; turn: number }
  markers: { L: number[]; R: number[] }
  loop: { start: number; end: number; cost: number; sourceFrames: number } | null
  frames: number
  fps: number
}

export interface AnimSystemClipState {
  key: string
  assetId?: string
  status: 'none' | 'waiting' | 'queued' | 'running' | 'done' | 'failed'
  progress: number
  error?: string
  motion?: ClipMotionInfo
  bvhUrl?: string
  /** Son üretimin kalite kontrol sonucu (ayak kayması, titreme, hedef hız/yön) */
  qa?: { score: number; pass: boolean; summary: string; issues: string[]; technical: string[] }
}

export interface KimodoSetupStep {
  id: string
  label: string
  done: boolean
  hint?: string
}

/** "Kimodo'yu kur" öncesi denetim (main/integrations/kimodo.ts kimodoPrecheck) */
export interface KimodoPrecheck {
  backend: 'native' | 'wsl'
  home: string
  diskFreeGb?: number
  needsGb: number
  /** Kurulum klasörünün diski dar: boş yeri en bol sürücüde önerilen klasör */
  suggestHome?: { path: string; freeGb: number }
  /** NVIDIA ekran kartı (nvidia-smi); yoksa Kimodo çalışmaz */
  gpu?: { name: string; vramGb?: number }
  huggingface: boolean
  blender: boolean
  installed: boolean
}

export interface KimodoStatus {
  backend: 'native' | 'wsl'
  steps: KimodoSetupStep[]
  running: boolean
  healthy: boolean
  model?: string
  device?: string
  busy?: boolean
  postprocess?: boolean
  /** BIOS sanallaştırma (yalnızca WSL yolu için gerekli) */
  virtualization?: boolean
  /** Kurulum klasörünün diskindeki boş alan (GB) */
  diskFreeGb?: number
  error?: string
}

export type ComfyOutputKind = 'image' | 'model' | 'audio' | 'anim'

/** Bir ComfyUI sunucusu. Token şifreli olarak ayrı saklanır. */
export interface ComfyServer {
  id: string
  name: string
  url: string
  enabled: boolean
  /** AssetForge'un bu bilgisayara kurduğu ComfyUI (kurulum/başlatma yönetilir); en fazla bir tane */
  managed?: boolean
}

/** Sunucunun anlık durumu (Ayarlar'daki gösterge için) */
export interface ComfyServerState {
  id: string
  online: boolean
  /** Sürüm ve GPU */
  info?: string
  /** Kuyruktaki iş (çalışan + bekleyen) */
  queue?: number
  error?: string
}

/** Kitaplıktaki workflow; dosyası AssetForge'un veri klasöründe saklanır */
export interface ComfyWorkflowEntry {
  id: string
  name: string
  /** Çıktı türleri (kaydetme düğümlerinden) */
  produces: ComfyOutputKind[]
  /** AssetForge'un doldurabildiği girişler: prompt, negative, seed, image, model, audio … */
  roles: string[]
  /** Kullandığı düğüm türleri (sunucu uygunluğu için) */
  classTypes: string[]
  /** Kullandığı model dosyaları */
  models: string[]
  /** Tercih edilen sunucu; '' = düğümün ya da Ayarlar'ın seçimi */
  serverId: string
  addedAt: number
  /** İçe aktarıldığı dosya (bilgi için) */
  source?: string
}

/** Bir workflow'un bir sunucuda çalışıp çalışamayacağı */
/** Hazır workflow paketinin bu bilgisayardaki durumu */
export interface BuiltinPackStatus {
  id: string
  /** AssetForge'un kurduğu ComfyUI bu bilgisayarda var mı */
  localInstalled: boolean
  /** Eksik model dosyaları */
  missing: string[]
  ready: boolean
}

export interface ComfyFit {
  serverId: string
  serverName: string
  online: boolean
  ok: boolean
  missingNodes: string[]
  missingModels: string[]
  queue?: number
  error?: string
}

/** Özel arka uç kurulum tarifi (deponun kökündeki assetforge.json ya da Ayarlar'da düzenlenen) */
export interface BackendRecipe {
  name: string
  /** https git adresi */
  repo: string
  /** Dal / etiket / commit (boş = varsayılan dal) */
  ref?: string
  /** Sanal ortamın Python sürümü (uv ile); boş = sanal ortam yok */
  python: string
  /** Depo klasöründe sırayla çalışan komutlar; {uv} {python} {port} {repo} yer tutucuları */
  install: string[]
  /** Sunucuyu başlatan komut */
  start: string
  port: number
  /** gradio = Gradio uygulaması (Gradio Uygulaması düğümü), http = başka bir HTTP sunucusu */
  api: 'gradio' | 'http'
  env: Record<string, string>
  /** Hazır olduğunu anlamak için sorgulanan yol */
  ready: string
  /** İlk açılışta model indirme dahil bekleme (sn) */
  startTimeout: number
  produces: ComfyOutputKind[]
  notes?: string
}

export interface CustomBackend {
  id: string
  name: string
  recipe: BackendRecipe
  addedAt: number
  /** Tarif deponun kendi assetforge.json'undan mı geldi */
  recipeFromRepo?: boolean
}

export interface BackendStatus {
  id: string
  cloned: boolean
  installed: boolean
  /** Tarif kurulumdan sonra değişti: yeniden kurulmalı */
  stale: boolean
  running: boolean
  healthy: boolean
  url: string
  error?: string
}

/** Gradio uygulamasının bir uç noktası ve AssetForge'un girişleri nasıl eşleyeceği */
export interface GradioEndpointInfo {
  name: string
  params: { name: string; label: string; component: string; type: string; hasDefault: boolean; default?: unknown; role?: string }[]
  returns: { label: string; component: string; kind?: ComfyOutputKind | null }[]
}

/** AssetForge'un yerel olarak kurduğu ComfyUI */
export interface ComfyLocalStatus {
  steps: KimodoSetupStep[]
  /** Adresteki sunucu yanıt veriyor (AssetForge'un kurduğu ya da kullanıcının kendi ComfyUI'ı) */
  healthy: boolean
  /** Bizim kurduğumuz sunucu süreci çalışıyor (henüz yanıt vermiyor olabilir) */
  running: boolean
  /** Sürüm ve GPU */
  info?: string
  home: string
  url: string
  /** Adres bu bilgisayar değil: kurulum yönetilmez */
  remote: boolean
  error?: string
}

// ---------------------------------------------------------------------------
// Yapay zeka sağlayıcıları, Yapımcı asistanı ve MCP bağlantıları

/** Aboneliğinle çalışan ajan CLI'ları (Ajan Görevi, Montaj, Oyun Tasarımı motorları) */
export interface AgentCliInfo {
  id: 'claude-code' | 'codex'
  name: string
  installed: boolean
  path?: string
  version?: string
  /** Kurulu ama sürüm okunamadı */
  error?: string
  install: string
}

export type LlmKind = 'anthropic' | 'openai' | 'cli'

/** Bu bilgisayarda kurulu, dil modeli olarak kullanılabilen CLI */
export type CliEngine = 'claude' | 'codex'

/** Claude Code / Codex CLI'nın durumu (Ayarlar → Hesaplar ve API) */
export interface CliStatus {
  engine: CliEngine
  name: string
  installed: boolean
  version?: string
  /** Giriş yapılmış mı (bilinmiyorsa undefined) */
  loggedIn?: boolean
  /** Giriş yolu: Claude hesabı, ChatGPT, API anahtarı… */
  method?: string
  /** Kurulu ama sorgulanamadı */
  error?: string
  install: string
}

export interface LlmProvider {
  id: string
  name: string
  /**
   * anthropic: Claude API (veya uyumlu uç) · openai: OpenAI uyumlu (Ollama, LM Studio, OpenRouter, vLLM…) ·
   * cli: bu bilgisayardaki Claude Code / Codex (anahtar gerekmez, CLI'nın kendi girişi kullanılır)
   */
  kind: LlmKind
  /** kind = cli: hangi CLI */
  cli?: CliEngine
  baseUrl: string
  model: string
  /** Görsel girdi destekliyor mu (kalite kontrol ve önizleme incelemesi için) */
  vision: boolean
  /** Yerleşik Claude sağlayıcısı (silinemez; modeli Claude modeli ayarından gelir) */
  builtin?: boolean
  hasKey?: boolean
}

export interface LlmRoles {
  /** Yapımcı asistanı */
  assistant: string
  /** Prompt motoru, Proje Kitabı çıkarımı, hareket segmentleri */
  prompts: string
  /** Görsel kalite kontrol */
  vision: string
}

export interface McpServerConfig {
  id: string
  name: string
  transport: 'stdio' | 'http'
  /** stdio: çalıştırılacak komut (ör. npx, uvx, python) */
  command: string
  /** stdio: argümanlar (boşlukla ayrılmış, tırnak desteklenir) */
  args: string
  /** stdio: KEY=VALUE satırları */
  env: string
  /** http: Streamable HTTP adresi */
  url: string
  /** http: "Başlık: değer" satırları */
  headers: string
  enabled: boolean
  /** Araçları onay sormadan çalıştır */
  autoApprove: boolean
}

export interface McpServerStatus {
  id: string
  connected: boolean
  tools: string[]
  error?: string
}

export interface McpExpose {
  enabled: boolean
  port: number
  token: string
}

export type AgentViewItem =
  | { kind: 'user'; text: string; images?: string[]; context?: string }
  | { kind: 'assistant'; text: string }
  | {
      kind: 'tool'
      id: string
      name: string
      input: unknown
      status: 'running' | 'done' | 'error' | 'awaiting' | 'denied'
      /** Onay isteniyorsa kullanıcıya gösterilecek açıklama */
      ask?: string
      result?: string
      images?: string[]
    }
  | { kind: 'event'; text: string }

export interface AgentConversation {
  id: string
  title: string
  providerId: string
  model: string
  createdAt: number
  updatedAt: number
  view: AgentViewItem[]
  /** Sağlayıcıya özgü mesaj geçmişi (olduğu gibi saklanır) */
  history: unknown[]
  costUsd: number
  busy?: boolean
}

export interface AgentContext {
  page: string
  selectedAssets: string[]
  briefId?: string
}

export interface AgentInput {
  text: string
  images?: string[]
  context?: AgentContext
}

export type AgentEvent =
  { type: 'delta'; convId: string; text: string } | { type: 'thinking'; convId: string; on: boolean } | { type: 'conv'; conv: AgentConversation } | { type: 'error'; convId: string; error: string }

/** Hızlı bağlantı: tarayıcıda giriş / anahtar sayfası */
/** Hızlı bağlantı akışları; son altısı OpenAI uyumlu dil modeli servisleri (shared/aiCatalog.ts LLM_SERVICES) */
export type ConnectService = 'anthropic' | 'meshy' | 'elevenlabs' | 'huggingface' | 'openrouter' | 'openai' | 'gemini' | 'xai' | 'deepseek' | 'mistral' | 'groq'

export interface ConnectEvent {
  service: ConnectService
  phase: 'waiting' | 'checking' | 'done' | 'error' | 'canceled'
  message: string
  /** Hata olsa da pano izlenmeye devam ediyor */
  pending?: boolean
}

// ---------------------------------------------------------------------------
// Web sunucusu: masaüstü arayüzünün tarayıcıdan birebir kopyası, hesaplar ve roller

export type WebRole = 'owner' | 'editor' | 'viewer'

export interface WebConfig {
  enabled: boolean
  port: number
  /** Ağdaki diğer cihazlar bağlanabilsin (0.0.0.0); kapalıysa yalnızca bu bilgisayar (127.0.0.1) */
  lan: boolean
  /** Uygulama açılırken pencere açılmasın, yalnızca sunucu çalışsın (bildirim alanı simgesiyle) */
  headless: boolean
}

export interface WebUserPublic {
  id: string
  name: string
  role: WebRole
  createdAt: number
  lastSeen?: number
}

export interface WebInvitePublic {
  token: string
  role: WebRole
  createdAt: number
  expiresAt: number
  uses: number
  maxUses: number
  url: string
}

export interface WebStatus {
  running: boolean
  port: number
  /** Bağlanılabilecek adresler (bu bilgisayar + ağ adresleri) */
  urls: string[]
  error?: string
  ownerSet: boolean
  users: WebUserPublic[]
  invites: WebInvitePublic[]
  /** Şu an bağlı tarayıcılar */
  online: { name: string; role: WebRole; since: number }[]
}

export interface WebMe {
  name: string
  role: WebRole
  /** Tarayıcıdan mı bağlı (false = masaüstü penceresi) */
  web: boolean
}

/**
 * Üyelik: uygulamayı kullanmak için hesap. account.config.json'da sunucu tanımlıysa zorunludur.
 * off = üyelik kapalı (sunucu tanımlı değil); checking = kayıtlı oturum doğrulanıyor (bu sırada uygulama açık);
 * offline = sunucuya ulaşılamıyor ama son doğrulama yakın (çevrimdışı süre içinde).
 */
/** guest: hesapsız devam ediliyor (her yerel özellik açık; bulut yedeği ve masaüstüne iş gönderme hesap ister) */
export type AccountStatus = 'off' | 'checking' | 'signedOut' | 'signedIn' | 'offline' | 'guest'

export interface AccountUser {
  id: string
  email: string
  name: string
  admin: boolean
  /** Hangi sayfaların açıldığını paylaşmayı kabul etti */
  usageStats: boolean
  createdAt?: string
}

export interface AccountState {
  required: boolean
  status: AccountStatus
  user?: AccountUser
  /** Çevrimdışıyken uygulamanın açık kalacağı gün sayısı */
  offlineDaysLeft?: number
  /** Gizlilik bildirimi */
  privacyUrl: string
  /** Oturum düştüyse nedeni (ör. hesap silindi, süre doldu) */
  notice?: string
  /** Bu kurulumun anonim sayımı açık (rastgele kimlik, sürüm, sistem, dil; ad ve e-posta yok) */
  anonStats?: boolean
  /** İlk giriş soruları henüz yanıtlanmadı ya da geçilmedi */
  survey?: boolean
  /** Hesapsızken ilk üretimden sonra "hesap aç" kartı gösterilebilir (henüz kapatılmadı) */
  guestNudge?: boolean
  /** Hesapsız deneme: kullanılan ve toplam hak (yapay zekâ isteği ya da üretim başlatma; src/shared/trial.ts) */
  trial?: { used: number; limit: number }
  /** Deneme hakkı bitmişken istenen işlem sayısı: arttıkça arayüz "ücretsiz hesap aç" penceresini açar */
  trialAsk?: number
}

/** İlk giriş soruları: hepsi isteğe bağlı, seçenekler src/shared/survey.ts'te */
export interface SurveyAnswers {
  purpose: string[]
  orgSize?: string
  orgName?: string
  heard?: string
  heardOther?: string
}

/** Yönetici görünümü: anonim kurulum sayımı ve ilk giriş sorularının özeti (server/guests.sql) */
export interface AdminInstalls {
  installs: number
  guests: number
  members: number
  /** Önce hesapsız açılıp sonra hesap açan kurulumlar */
  converted: number
  active7: number
  active30: number
  guests7: number
  new7: number
  versions: Record<string, number>
  locales: Record<string, number>
  answered: number
  purpose: Record<string, number>
  orgSize: Record<string, number>
  heard: Record<string, number>
  orgs: { name: string; size?: string; member: boolean; at: string }[]
  heardOther: string[]
}

export interface AccountSignUp {
  name: string
  email: string
  password: string
  usageStats: boolean
}

export interface AccountResult {
  state: AccountState
  /** verify: e-postadaki kod bekleniyor; reset: yeni şifre belirlenecek */
  next?: 'verify' | 'reset'
  info?: string
}

/** Yönetici görünümü: bir kullanıcı ve kullanım özeti */
export interface AdminUserRow {
  id: string
  email: string
  name: string
  role: 'user' | 'admin'
  confirmed: boolean
  usageStats: boolean
  createdAt: string
  lastSeenAt?: string
  appVersion?: string
  os?: string
  locale?: string
  opens: number
  /** Son 30 günde uygulamanın açık olduğu gün sayısı */
  activeDays30: number
  /** Son 30 günde sayfa açılışları (yalnızca paylaşmayı kabul edenler) */
  pages30: Record<string, number>
}

// ---------------------------------------------------------------------------
// Bulut depolama (hesaba bağlı projeler ve ayarlar; server/cloud.sql)

export type CloudStatus = 'off' | 'signedOut' | 'idle' | 'syncing' | 'offline' | 'error' | 'missing'

export interface CloudState {
  status: CloudStatus
  /** Açık projenin buluttaki kimliği (henüz gönderilmediyse yok) */
  projectId?: string
  /** Son başarılı eşitleme (ms) */
  lastSync?: number
  /** Son eşitlemede buluta gitmeyen (gizli ya da çok büyük) alan sayısı */
  dropped?: number
  /** Son eşitlemede buluttaki değişiklikler bu bilgisayardakilerle birleştirildi */
  merged?: boolean
  error?: string
}

export interface CloudProject {
  id: string
  name: string
  rev: number
  bytes: number
  source: 'desktop' | 'web'
  createdAt: string
  updatedAt: string
  /** Bu bilgisayarda bağlı olduğu klasör */
  localDir?: string
}

// ---------------------------------------------------------------------------
// Web'den (ya da başka bilgisayardan) istenen üretim: işi hesabın masaüstü yapar, dosyalar orada kalır (server/remote.sql)

/** Hesaba bağlı bir masaüstü (AssetForge açıkken birkaç saniyede bir kendini bildirir) */
export interface RemoteDevice {
  id: string
  name: string
  platform?: string
  appVersion?: string
  /** Web'den gelen işleri kabul ediyor (masaüstünde Ayarlar → Hesabım) */
  accepts: boolean
  lastSeen: string
  /** Son 2 dakikada görüldü */
  online: boolean
}

export type RemoteJobStatus = 'queued' | 'running' | 'done' | 'failed' | 'canceled'

/** Masaüstünün geri yazdığı kısa özet (dosya ve klasör yolu yok) */
export interface RemoteJobSummary {
  total: number
  done: number
  failed: number
  assets: { id: string; name: string; status: string }[]
}

export interface RemoteJob {
  id: string
  projectId: string
  projectName: string
  deviceId?: string
  deviceName?: string
  kind: 'run'
  pipelineId: string
  assetIds: string[]
  status: RemoteJobStatus
  result?: RemoteJobSummary
  error?: string
  createdAt: string
  updatedAt: string
  finishedAt?: string
}

/** Masaüstünde web'den üretimin durumu */
export interface RemoteState {
  /** Hesapla açık ve sunucu destekliyor */
  available: boolean
  /** Web'den gelen işleri bu bilgisayarda çalıştır */
  enabled: boolean
  deviceName: string
  /** Şu an bu bilgisayarda çalışan web işi */
  active?: RemoteJob
  error?: string
}

// ---------------------------------------------------------------------------
// Kapanış koruması: üretim sürerken kapatılınca arayüzdeki pencerede sorulur

/** Kapanışta yarıda kalacak bir şey; kind arayüzde simgeyi seçer */
export interface BusyItem {
  kind: 'running' | 'queued' | 'deferred' | 'build' | 'trailer' | 'task' | 'unsaved'
  text: string
}
/** Arayüzdeki kapanış penceresine giden soru */
export interface CloseAsk {
  items: BusyItem[]
  /** "İşler bitince kapat" sunulur (kendiliğinden biten işler var) */
  canWait: boolean
}
export type CloseChoice = 'cancel' | 'wait' | 'close'
