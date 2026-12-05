// SPDX-License-Identifier: AGPL-3.0-only
// Mağaza görselleri: Steam, itch.io, Google Play ve App Store ölçüleri, Android / iOS uygulama simgeleri, logo kuralları; anahtar görsel (key art) prompt'u.
import type { AssetSpec, Project } from './types'
import { L } from './i18n'

export type StoreId = 'steam' | 'itch' | 'gplay' | 'appstore'
export type LogoRule = 'yes' | 'no' | 'only'
export type PromoLayout = 'wide' | 'banner' | 'small' | 'tall' | 'square' | 'hero' | 'background'

export interface StoreAsset {
  id: string
  store: StoreId
  label: string
  w: number
  h: number
  /** yes = logo / oyun adı zorunlu, no = metin yasak, only = yalnızca saydam logo */
  logo: LogoRule
  layout: PromoLayout
  /** Çıktı yolu (mağaza klasörüne göre) */
  file: string
  note: string
}

/** Steamworks "Store Graphical Assets" ve "Library Assets" (2025) ile itch.io önerilen ölçüleri */
export const STORE_ASSETS: StoreAsset[] = [
  {
    id: 'steam_header',
    store: 'steam',
    label: 'Header Capsule',
    w: 920,
    h: 430,
    logo: 'yes',
    layout: 'wide',
    file: 'steam/header_capsule.png',
    note: L('Mağaza sayfasının üstü, öneriler; logo okunaklı olmalı', 'Top of the store page, recommendations; the logo must be readable')
  },
  {
    id: 'steam_small',
    store: 'steam',
    label: 'Small Capsule',
    w: 462,
    h: 174,
    logo: 'yes',
    layout: 'small',
    file: 'steam/small_capsule.png',
    note: L('Listeler ve arama; neredeyse yalnızca logo', 'Lists and search; almost logo only')
  },
  { id: 'steam_main', store: 'steam', label: 'Main Capsule', w: 1232, h: 706, logo: 'yes', layout: 'wide', file: 'steam/main_capsule.png', note: L('Ana sayfa vitrini', 'Front page showcase') },
  {
    id: 'steam_vertical',
    store: 'steam',
    label: 'Vertical Capsule',
    w: 748,
    h: 896,
    logo: 'yes',
    layout: 'tall',
    file: 'steam/vertical_capsule.png',
    note: L('Mevsimlik indirim sayfaları', 'Seasonal sale pages')
  },
  {
    id: 'steam_page_bg',
    store: 'steam',
    label: 'Page Background',
    w: 1438,
    h: 810,
    logo: 'no',
    layout: 'background',
    file: 'steam/page_background.png',
    note: L('Sayfa arka planı; sakin, düşük kontrast', 'Page background; calm, low contrast')
  },
  { id: 'steam_lib_capsule', store: 'steam', label: 'Library Capsule', w: 600, h: 900, logo: 'yes', layout: 'tall', file: 'steam/library_capsule.png', note: L('Kütüphane ızgarası', 'Library grid') },
  { id: 'steam_lib_header', store: 'steam', label: 'Library Header', w: 920, h: 430, logo: 'yes', layout: 'wide', file: 'steam/library_header.png', note: L('Kütüphane başlığı', 'Library header') },
  {
    id: 'steam_lib_hero',
    store: 'steam',
    label: 'Library Hero',
    w: 3840,
    h: 1240,
    logo: 'no',
    layout: 'hero',
    file: 'steam/library_hero.png',
    note: L('Metin ve logo yasak; logo ayrıca yüklenir', 'No text or logo; the logo is uploaded separately')
  },
  {
    id: 'steam_lib_logo',
    store: 'steam',
    label: 'Library Logo',
    w: 1280,
    h: 720,
    logo: 'only',
    layout: 'wide',
    file: 'steam/library_logo.png',
    note: L('Saydam PNG; kahraman görselin üstüne konur', 'Transparent PNG; placed over the hero image')
  },
  {
    id: 'steam_event_cover',
    store: 'steam',
    label: 'Event Cover',
    w: 800,
    h: 450,
    logo: 'yes',
    layout: 'wide',
    file: 'steam/event_cover.png',
    note: L('Etkinlik / duyuru kapağı', 'Event / announcement cover')
  },
  {
    id: 'steam_event_header',
    store: 'steam',
    label: 'Event Header',
    w: 1920,
    h: 622,
    logo: 'yes',
    layout: 'banner',
    file: 'steam/event_header.png',
    note: L('Etkinlik sayfası başlığı', 'Event page header')
  },
  { id: 'steam_icon', store: 'steam', label: 'Community Icon', w: 184, h: 184, logo: 'no', layout: 'square', file: 'steam/community_icon.png', note: L('Topluluk simgesi', 'Community icon') },
  {
    id: 'itch_cover',
    store: 'itch',
    label: 'Cover Image',
    w: 630,
    h: 500,
    logo: 'yes',
    layout: 'square',
    file: 'itch/cover.png',
    note: L('itch.io kapak görseli (önerilen 630×500)', 'itch.io cover image (recommended 630×500)')
  },
  { id: 'itch_banner', store: 'itch', label: 'Banner', w: 960, h: 300, logo: 'yes', layout: 'banner', file: 'itch/banner.png', note: L('Oyun sayfası başlık görseli', 'Game page header image') },
  // Google Play: Play Console → mağaza girişi; Android başlatıcı simgeleri (res/mipmap-*; Android Studio, Godot, Unreal)
  {
    id: 'gplay_icon',
    store: 'gplay',
    label: 'App icon',
    w: 512,
    h: 512,
    logo: 'no',
    layout: 'square',
    file: 'google-play/app_icon_512.png',
    note: L('Play Console → Mağaza girişi → Uygulama simgesi; köşe yuvarlatmayı Google Play yapar', 'Play Console → Store listing → App icon; Google Play rounds the corners')
  },
  {
    id: 'gplay_feature',
    store: 'gplay',
    label: 'Feature graphic',
    w: 1024,
    h: 500,
    logo: 'yes',
    layout: 'wide',
    file: 'google-play/feature_graphic.png',
    note: L('Mağaza sayfasının üstü; önemli içeriği kenarlardan uzak tutun', 'Top of the store page; keep important content away from the edges')
  },
  ...(
    [
      ['mdpi', 48],
      ['hdpi', 72],
      ['xhdpi', 96],
      ['xxhdpi', 144],
      ['xxxhdpi', 192]
    ] as const
  ).map(([d, n]): StoreAsset => ({
    id: `android_${d}`,
    store: 'gplay',
    label: `Launcher icon ${d}`,
    w: n,
    h: n,
    logo: 'no',
    layout: 'square',
    file: `android/res/mipmap-${d}/ic_launcher.png`,
    note: L(`Android başlatıcı simgesi (${n}×${n})`, `Android launcher icon (${n}×${n})`)
  })),
  {
    id: 'appstore_icon',
    store: 'appstore',
    label: 'App icon',
    w: 1024,
    h: 1024,
    logo: 'no',
    layout: 'square',
    file: 'app-store/AppIcon.appiconset/icon_1024.png',
    note: L(
      'Xcode: tek 1024 simge yeterli (Contents.json yanında); saydamlık yok, köşeleri iOS yuvarlatır',
      'Xcode: one 1024 icon is enough (Contents.json next to it); no transparency, iOS rounds the corners'
    )
  }
]

/** Mağazanın çıktı klasörleri (release/store altında) */
export function storeFolders(store: StoreId): string[] {
  return [...new Set(STORE_ASSETS.filter((a) => a.store === store).map((a) => a.file.split('/')[0]))]
}

/** iOS uygulama simgesi seti (Xcode 14+: tek 1024×1024 görsel) */
export const IOS_APPICON_CONTENTS = { images: [{ filename: 'icon_1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }], info: { author: 'xcode', version: 1 } }

export const STORE_LABEL: Record<StoreId, string> = { steam: 'Steam', itch: 'itch.io', gplay: 'Google Play', appstore: 'App Store' }

/** Anahtar görselde en büyük kapsülü kırpmadan kaplamak için önerilen en küçük boyut */
export const KEY_ART_MIN = { w: 3840, h: 2160 }

export function keyArtPrompt(p: Project): string {
  const b = p.bible
  const mood = b.moodKeywords?.length ? ` Mood: ${b.moodKeywords.join(', ')}.` : ''
  return [
    `Key art for the video game "${b.projectName || p.name}" (${b.genre || 'game'}).`,
    b.setting ? `Setting: ${b.setting}.` : '',
    b.loreSummary ? `Story: ${b.loreSummary.slice(0, 300)}.` : '',
    b.artDirection ? `Art direction: ${b.artDirection}.` : '',
    mood,
    'Wide cinematic composition, a clear hero subject on the left third, atmospheric depth and readable silhouette,',
    'calmer area on the right for the title, dramatic lighting, high detail, store capsule quality.',
    'No text, no letters, no logo, no watermark, no UI.'
  ]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Tanıtım asset'leri için boş kimlik (TAN001, TAN002 …) */
export function nextPromoId(assets: AssetSpec[]): string {
  const used = new Set(assets.map((a) => a.id))
  let n = 1
  while (used.has(`TAN${String(n).padStart(3, '0')}`)) n++
  return `TAN${String(n).padStart(3, '0')}`
}

/** Projeye "Anahtar görsel" asset'i (Tanıtım kategorisi, key art hattı) */
export function keyArtAsset(p: Project, id: string): AssetSpec {
  return {
    id,
    name: L('Anahtar görsel (key art)', 'Key art'),
    kind: 'image',
    category: L('Tanıtım', 'Promo'),
    subcategory: 'Key art',
    description: keyArtPrompt(p),
    size: '',
    materials: '',
    variants: '',
    triBudget: 0,
    budgetNote: '',
    priority: 'P0',
    status: '',
    source: L('Yayın', 'Release'),
    extra: { Tanıtım: 'key_art' },
    role: 'key_art',
    pipelineId: 'tpl_key_art'
  }
}

export interface PromoOptions {
  keyArt: string
  title: string
  subtitle?: string
  logo?: string
  font?: string
  accent?: string
  /** "auto" ya da "x,y" (0-1) */
  focus?: string
  stores: StoreId[]
}

export interface PromoResult {
  dir: string
  files: { id: string; label: string; store: StoreId; file: string; w: number; h: number }[]
  focus: [number, number]
  keyArt: [number, number]
  warnings: string[]
}

/** Mağaza klasörü için kısa yükleme notu */
export function promoReadme(p: Project, r: PromoResult): string {
  const out = [
    L(`# ${p.bible.projectName || p.name} — mağaza görselleri`, `# ${p.bible.projectName || p.name} — store art`),
    '',
    L(
      `Anahtar görsel ${r.keyArt[0]}×${r.keyArt[1]}, odak ${r.focus.map((v) => v.toFixed(2)).join(', ')}.`,
      `Key art ${r.keyArt[0]}×${r.keyArt[1]}, focus ${r.focus.map((v) => v.toFixed(2)).join(', ')}.`
    ),
    ''
  ]
  const HEAD: Record<StoreId, string> = {
    steam: '## Steam (Steamworks → Store Assets / Library Assets)',
    itch: '## itch.io (Edit game → Cover image / Banner)',
    gplay: L('## Google Play (Play Console → Mağaza girişi) ve Android simgeleri', '## Google Play (Play Console → Store listing) and Android icons'),
    appstore: L('## App Store (Xcode → Assets → AppIcon)', '## App Store (Xcode → Assets → AppIcon)')
  }
  for (const store of ['steam', 'itch', 'gplay', 'appstore'] as StoreId[]) {
    const fs = r.files.filter((f) => f.store === store)
    if (!fs.length) continue
    out.push(HEAD[store], '')
    for (const f of fs) {
      const a = STORE_ASSETS.find((x) => x.id === f.id)
      out.push(`- \`${a?.file ?? f.file}\` — ${f.label} ${f.w}×${f.h}${a ? ` · ${a.note}` : ''}`)
    }
    if (store === 'gplay')
      out.push(
        '',
        L(
          '`android/res` klasörü Android Studio projesinin `app/src/main/res` klasörüne kopyalanır. Godot: Dışa aktar → Android → Launcher Icons (192×192). Unreal: Project Settings → Platforms → Android. Android 8+ uyarlanabilir simge için Android Studio → New → Image Asset ile 512 simgeden üretebilirsiniz.',
          'Copy the `android/res` folder into an Android Studio project’s `app/src/main/res`. Godot: Export → Android → Launcher Icons (192×192). Unreal: Project Settings → Platforms → Android. For an Android 8+ adaptive icon, make one from the 512 icon with Android Studio → New → Image Asset.'
        )
      )
    if (store === 'appstore')
      out.push(
        '',
        L(
          '`AppIcon.appiconset` klasörü Xcode projesinin `Assets.xcassets` klasörüne kopyalanır. Godot: Dışa aktar → iOS → Icons. Unreal: Project Settings → Platforms → iOS.',
          'Copy the `AppIcon.appiconset` folder into an Xcode project’s `Assets.xcassets`. Godot: Export → iOS → Icons. Unreal: Project Settings → Platforms → iOS.'
        )
      )
    out.push('')
  }
  out.push(
    '## Kontrol',
    '',
    L('- Small Capsule’da oyun adı küçük boyutta da okunuyor mu?', '- Is the game name readable on the Small Capsule at small size?'),
    L(
      '- Library Hero’da metin yok; logo ayrı (Library Logo) yüklenir ve Steam’de konumu ayarlanır.',
      '- No text on the Library Hero; the logo is uploaded separately (Library Logo) and positioned in Steam.'
    ),
    L('- Anahtar görsel yapay zekâ ile üretildiyse Steam AI beyanına ekleyin (Yayın sayfası).', '- If the key art was made with AI, add it to the Steam AI disclosure (Release page).'),
    L('- Kendi yazı tipinizi kullandıysanız lisansının görsellerde kullanıma izin verdiğinden emin olun.', '- If you used your own font, make sure its license allows use in images.'),
    ''
  )
  if (r.warnings.length) out.push('## Uyarılar', '', ...r.warnings.map((w) => `- ${w}`), '')
  return out.join('\n')
}
