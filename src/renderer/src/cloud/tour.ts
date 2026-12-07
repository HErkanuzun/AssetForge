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
      'Write what your game needs; the Workshop drafts a plan, turns it into an asset list and starts production.'
    ),
    points: [
      L('Sohbetle brief: tür, stil, bütçe, platform', 'Brief by chat: genre, style, budget, platform'),
      L('Oyunundan 4–10 görselle öğrenilen tasarım dili', 'A design language learned from 4–10 images of your game'),
      L('Rehberli ya da otomatik üretim', 'Guided or automatic production'),
      L('Yapımcı asistanı her sayfada yanında', 'The producer assistant on every page')
    ],
    shot: 'home'
  },
  jobs: {
    lead: L(
      'Her asset adım adım üretilir: konsept, model, temizlik, kalite kontrol ve Unreal’e teslim. Hepsini canlı izlersin.',
      'Every asset is produced step by step: concept, model, cleanup, quality check and delivery into Unreal. You watch it live.'
    ),
    points: [
      L('Adım adım zaman çizelgesi ve maliyet', 'Step-by-step timeline and cost'),
      L('Tutmayan sonuç durdurulur, en iyi deneme korunur', 'Misses are stopped, the best attempt is kept'),
      L('Toplu üretim ve yeniden deneme', 'Batch production and retries'),
      L('Her sayfadan izlenen küçük üretim penceresi', 'A small production window you can follow from any page')
    ],
    shot: 'jobs'
  },
  library: {
    lead: L(
      'Üretilen her model, doku, ses ve animasyon tek yerde: önizle, karşılaştır, Unreal’de nerede olduğunu denetle.',
      'Every produced model, texture, sound and animation in one place: preview, compare and check where it is in Unreal.'
    ),
    points: [
      L('3B önizleme ve sürümler', '3D preview and versions'),
      L('Unreal’ı denetle: yerinde, taşınmış, eksik', 'Check Unreal: in place, moved, missing'),
      L('Kalite puanı ve model karnesi', 'Quality score and the model scorecard')
    ],
    shot: 'quality'
  },
  anim: {
    lead: L(
      'Karakterine hareket seti: metinden hareket, durum makinesi ve Unreal Animation Blueprint’e kadar.',
      'A motion set for your character: text to motion, a state machine and all the way to an Unreal Animation Blueprint.'
    ),
    points: [
      L('Metinden hareket (yerel model)', 'Text to motion (local model)'),
      L('Tür profiline göre temel hareketler', 'Base moves from the genre profile'),
      L('Unreal’de hazır durum makinesi', 'A ready state machine in Unreal')
    ],
    shot: 'anim'
  },
  sound: {
    lead: L(
      'Ses Stüdyosu, Beat Maker, SFX Lab ve ortam sesi: oyunun bütün sesleri tek yerde, Unreal’e hazır.',
      'Sound Studio, Beat Maker, SFX Lab and ambience: every sound of your game in one place, ready for Unreal.'
    ),
    points: [
      L('Metinden ses efekti ve konuşma', 'Sound effects and speech from text'),
      L('Döngü ve ritim üretici', 'Loop and beat maker'),
      L('Katmanlı ortam sesi', 'Layered ambience'),
      L('Unreal ses sınıfları ve Sound Cue', 'Unreal sound classes and Sound Cues')
    ],
    shot: 'sound'
  },
  music: {
    lead: L('Oyununun müziği: tema, katmanlı döngüler ve duruma göre değişen müzik.', 'Your game’s music: themes, layered loops and music that follows the game state.'),
    points: [L('Sahne ve duygu ile müzik', 'Music by scene and mood'), L('Kesintisiz döngüler', 'Seamless loops'), L('Unreal’e MetaSound olarak', 'Into Unreal as MetaSounds')],
    shot: 'music'
  },
  uistudio: {
    lead: L('Menüler, HUD ve ekranlar: tasarla, oyunun stiline uydur ve Unreal UMG olarak al.', 'Menus, HUD and screens: design them, match your game’s style and get them as Unreal UMG.'),
    points: [
      L('Ekran düzeni ve bileşenler', 'Screen layout and components'),
      L('Oyunun stiline göre görseller', 'Art that follows your game’s style'),
      L('Unreal UMG widget’ları', 'Unreal UMG widgets')
    ],
    shot: 'uistudio'
  },
  texture: {
    lead: L('Dokular ve malzemeler: döşenebilir PBR dokular, renk rampaları ve Unreal malzemeleri.', 'Textures and materials: tileable PBR textures, color ramps and Unreal materials.'),
    points: [
      L('Metinden döşenebilir doku', 'Tileable textures from text'),
      L('PBR haritaları (normal, pürüzlülük…)', 'PBR maps (normal, roughness…)'),
      L('Unreal Material Instance', 'Unreal Material Instances')
    ],
    shot: 'texture'
  },
  vfx: {
    lead: L('Ateş, duman, büyü, patlama: Niagara efektleri için doku ve ayarlar.', 'Fire, smoke, magic, explosions: textures and settings for Niagara effects.'),
    points: [L('Efekt dokuları ve sprite sayfaları', 'Effect textures and flipbooks'), L('Hazır Niagara ayarları', 'Ready Niagara settings'), L('Unreal’de önizleme', 'Preview in Unreal')],
    shot: 'vfx'
  },
  pixel: {
    lead: L(
      'Piksel sanat: yapay zekâyla sprite ve animasyon, piksel teknikleri ve oyuna hazır sprite sayfası.',
      'Pixel art: sprites and animation with AI, pixel techniques and a game-ready sprite sheet.'
    ),
    points: [
      L('Yapay zekâyla sprite ve kare kare animasyon', 'Sprites and frame-by-frame animation with AI'),
      L('Dithering, dış çizgi, temizlik', 'Dithering, outline, cleanup'),
      L('Kare süreleri ve etiketler', 'Frame timing and tags')
    ],
    shot: 'pixel-ai'
  },
  release: {
    lead: L('Oyununu paketle: Unreal derlemesi, ekran görüntüleri, tanıtım metinleri ve fragman.', 'Package your game: the Unreal build, screenshots, store texts and a trailer.'),
    points: [L('Tek tıkla Unreal paketleme', 'One-click Unreal packaging'), L('Mağaza metinleri ve görseller', 'Store texts and images'), L('Fragman', 'Trailer')]
  }
}

/** Ekran görüntüsünün adresi: web sürümü sitenin app/ klasöründe, görüntüler ../shots/ (Türkçe arayüzde shots/tr/) */
export const tourShot = (name: string): string => `../shots/${getLang() === 'tr' ? 'tr/' : ''}${name}.webp`

/** Giriş ekranında: ücretsiz hesapla açılan her şey */
export const EVERYTHING: { icon: IconName; label: string }[] = [
  { icon: 'chat', label: L('Atölye', 'Workshop') },
  { icon: 'spark', label: L('Oyun tasarımı', 'Game design') },
  { icon: 'quill', label: L('Hikâye', 'Story') },
  { icon: 'globe', label: L('Evren', 'World') },
  { icon: 'list', label: L('Oyun verisi', 'Game data') },
  { icon: 'cube', label: L('3B model ve kitler', '3D models and kits') },
  { icon: 'texture', label: L('Doku ve malzeme', 'Textures and materials') },
  { icon: 'anim', label: L('Animasyon', 'Animation') },
  { icon: 'sliders', label: L('Ses ve SFX', 'Sound and SFX') },
  { icon: 'music', label: L('Müzik', 'Music') },
  { icon: 'fire', label: 'VFX' },
  { icon: 'uistudio', label: L('Arayüz (UI)', 'UI') },
  { icon: 'pixel', label: L('Piksel sanat', 'Pixel art') },
  { icon: 'gauge', label: L('Kalite kontrol', 'Quality checks') },
  { icon: 'check', label: L('Unreal’e teslim', 'Delivery into Unreal') },
  { icon: 'play', label: L('Yayın ve fragman', 'Release and trailer') }
]
