// SPDX-License-Identifier: AGPL-3.0-only
// "Yapay zekâ ile doldur" düğmelerinin form tarifleri ve dönen değerleri proje verisine çeviren işlevler.
// Her form: alanlar (etiket, tür, seçenek, modele kısa yönerge), şimdiki değerler ya da listedeki satırlar.
import type { AiField, AiFormSpec, AiValue } from './aiFill'
import { L } from './i18n'
import { suggestPipeline } from './templates'
import type { AssetKind, AssetSpec, Bible, CategoryRule, CollisionMode, Faction, MaterialEntry, MaterialVariant, PaletteEntry, Project, Region, TextureRes, World } from './types'
import { BIOME_OPTIONS, TIME_LABEL } from './world'

type Row = Record<string, AiValue>

const str = (v: AiValue | undefined): string => (Array.isArray(v) ? v.join(', ') : v === undefined ? '' : String(v))
const num = (v: AiValue | undefined): number => (typeof v === 'number' ? v : Number(v) || 0)
const arr = (v: AiValue | undefined): string[] =>
  Array.isArray(v)
    ? v
    : str(v)
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)

export const KIND_LABEL: Record<AssetKind, string> = {
  model: '3D model',
  character: L('Karakter', 'Character'),
  creature: L('Yaratık', 'Creature'),
  vehicle: L('Araç', 'Vehicle'),
  weapon: L('Silah', 'Weapon'),
  texture: L('Doku', 'Texture'),
  image: L('Görsel', 'Image'),
  sfx: L('Ses efekti', 'Sound effect'),
  music: L('Müzik', 'Music'),
  vfx: 'VFX',
  animation: L('Animasyon', 'Animation'),
  icon: L('İkon', 'Icon'),
  ui: L('Arayüz öğesi', 'UI element'),
  sprite: '2D sprite',
  tileset: 'Tileset'
}
const KIND_OPTIONS = (Object.keys(KIND_LABEL) as AssetKind[]).map((value) => ({ value, label: KIND_LABEL[value] }))
const RES_OPTIONS: { value: TextureRes; label: string }[] = [
  { value: '1k', label: '1K' },
  { value: '2k', label: '2K' },
  { value: '4k', label: '4K' },
  { value: '8k', label: '8K' }
]
const PRIORITY_OPTIONS = [
  { value: 'P0', label: L('P0 — olmazsa olmaz', 'P0 — must have') },
  { value: 'P1', label: L('P1 — önemli', 'P1 — important') },
  { value: 'P2', label: L('P2 — sonra', 'P2 — later') }
]
const COLLISION_OPTIONS: { value: CollisionMode; label: string }[] = [
  { value: 'auto', label: L('Otomatik', 'Automatic') },
  { value: 'box', label: L('Kutu', 'Box') },
  { value: 'convex', label: L('Dışbükey', 'Convex') },
  { value: 'complex', label: L('Karmaşık', 'Complex') },
  { value: 'none', label: L('Yok', 'None') }
]
const MATERIAL_OPTIONS: { value: '' | MaterialVariant; label: string }[] = [
  { value: '', label: L('Otomatik', 'Automatic') },
  { value: 'Standard', label: L('Opak', 'Opaque') },
  { value: 'Masked', label: L('Alfa kesmeli', 'Alpha masked') },
  { value: 'Foliage', label: L('Bitki (rüzgâr)', 'Foliage (wind)') }
]
const TIME_OPTIONS = (Object.keys(TIME_LABEL) as Region['time'][]).map((value) => ({ value, label: TIME_LABEL[value] }))
const DENSITY_OPTIONS: { value: Region['density']; label: string }[] = [
  { value: 'sparse', label: L('Seyrek', 'Sparse') },
  { value: 'normal', label: 'Normal' },
  { value: 'dense', label: L('Yoğun', 'Dense') }
]

// --------------------------------------------------------------------------- Proje Kitabı

const IDENTITY_FIELDS: AiField[] = [
  { key: 'projectName', label: L('Proje adı', 'Project name'), type: 'text', hint: 'a short, memorable game title' },
  { key: 'genre', label: L('Tür', 'Genre'), type: 'text', hint: 'e.g. "coop third-person survival"' },
  { key: 'setting', label: L('Mekân / dönem', 'Setting / era'), type: 'textarea', hint: '2-4 sentences: where and when' },
  { key: 'loreSummary', label: L('Lore özeti', 'Lore summary'), type: 'textarea', hint: '4-8 sentences, focused on what shapes the look and the sound' },
  { key: 'artDirection', label: L('Sanat yönü', 'Art direction'), type: 'textarea', hint: 'IN ENGLISH, 4-8 sentences: shape language, construction logic, wear, lighting mood, reference games/films' },
  { key: 'realism', label: L('Gerçekçilik seviyesi', 'Realism level'), type: 'text', hint: 'e.g. "stylized realism, 70% realistic"' },
  { key: 'moodKeywords', label: L('Atmosfer kelimeleri', 'Mood words'), type: 'list', hint: '4-8 single words' },
  { key: 'forbidden', label: L('Yasaklar', 'Forbidden'), type: 'list', hint: 'things that must never appear in generated assets (style breakers, anachronisms)' },
  { key: 'audioDirection', label: L('Ses yönü', 'Audio direction'), type: 'textarea', hint: '2-4 sentences: music style, instruments, SFX character' }
]

export function bibleIdentitySpec(b: Bible): AiFormSpec {
  return {
    id: 'bible.identity',
    title: L('Proje Kitabı — kimlik ve atmosfer', 'Project Bible — identity and mood'),
    goal: 'The identity of the game. Every 3D model, texture, sound and music prompt AssetForge writes is built from these fields, so they must be concrete, visual and consistent with each other.',
    mode: 'single',
    fields: IDENTITY_FIELDS,
    current: {
      projectName: b.projectName,
      genre: b.genre,
      setting: b.setting,
      loreSummary: b.loreSummary,
      artDirection: b.artDirection,
      realism: b.realism,
      moodKeywords: b.moodKeywords,
      forbidden: b.forbidden,
      audioDirection: b.audioDirection
    },
    examples: [
      L('Kıyamet sonrası Anadolu’da geçen, araç odaklı bir hayatta kalma oyunu', 'A vehicle-focused survival game set in post-apocalyptic Anatolia'),
      L('Pastel renkli, sevimli bir çiftlik ve zanaat oyunu', 'A cute, pastel farming and crafting game'),
      L('Karanlık gotik fantastik aksiyon RPG, Souls benzeri', 'A dark gothic fantasy action RPG, Souls-like')
    ]
  }
}

export function applyBibleIdentity(v: Row): Partial<Bible> {
  const out: Partial<Bible> = {}
  for (const k of ['projectName', 'genre', 'setting', 'loreSummary', 'artDirection', 'realism', 'audioDirection'] as const) if (k in v) out[k] = str(v[k])
  if ('moodKeywords' in v) out.moodKeywords = arr(v.moodKeywords)
  if ('forbidden' in v) out.forbidden = arr(v.forbidden)
  return out
}

export function bibleTechSpec(b: Bible): AiFormSpec {
  return {
    id: 'bible.tech',
    title: L('Proje Kitabı — teknik kurallar', 'Project Bible — technical rules'),
    goal: 'Default technical budgets for generated assets in this UE5 project. Choose values that fit the target platform and art style.',
    mode: 'single',
    fields: [
      { key: 'defaultTriBudget', label: L('Varsayılan üçgen bütçesi', 'Default triangle budget'), type: 'number', min: 200, max: 2000000, hint: 'triangles for an average prop' },
      { key: 'textureRes', label: L('Doku çözünürlüğü', 'Texture resolution'), type: 'select', options: RES_OPTIONS },
      { key: 'pbr', label: 'PBR', type: 'bool', hint: 'physically based materials (false only for flat/toon styles)' },
      {
        key: 'texelDensity',
        label: L('Hedef texel yoğunluğu (px/m)', 'Target texel density (px/m)'),
        type: 'number',
        min: 0,
        max: 4096,
        hint: '512 for third person PC, 256 mobile, 1024 first person'
      }
    ],
    current: { defaultTriBudget: b.technical.defaultTriBudget, textureRes: b.technical.textureRes, pbr: b.technical.pbr, texelDensity: b.technical.texelDensity ?? 0 },
    examples: [L('PC, yüksek kalite, Nanite kullanacağım', 'PC, high quality, I will use Nanite'), L('Mobil için hafif olsun', 'Keep it light for mobile'), L('Stilize low poly', 'Stylized low poly')]
  }
}

export function applyBibleTech(v: Row, cur: Bible['technical']): Bible['technical'] {
  const t = { ...cur }
  if ('defaultTriBudget' in v) t.defaultTriBudget = Math.round(num(v.defaultTriBudget))
  if ('textureRes' in v) t.textureRes = str(v.textureRes) as TextureRes
  if ('pbr' in v) t.pbr = !!v.pbr
  if ('texelDensity' in v) t.texelDensity = Math.round(num(v.texelDensity))
  return t
}

const CATEGORY_FIELDS: AiField[] = [
  { key: 'code', label: L('Kod', 'Code'), type: 'text', hint: 'short code; reuse the category codes from the asset list when they exist' },
  { key: 'name', label: 'Ad', type: 'text' },
  { key: 'styleNotes', label: L('Stil notları', 'Style notes'), type: 'text', hint: 'IN ENGLISH, one sentence of category-specific style rules' },
  { key: 'triBudget', label: L('Üçgen', 'Tris'), type: 'number', min: 0, max: 2000000 },
  { key: 'textureRes', label: L('Doku', 'Texture'), type: 'select', options: RES_OPTIONS },
  { key: 'collision', label: L('Çarpışma', 'Collision'), type: 'select', options: COLLISION_OPTIONS },
  { key: 'nanite', label: 'Nanite', type: 'bool', hint: 'true for dense static meshes (rocks, buildings), false for foliage/skeletal/small props' },
  { key: 'material', label: L('Materyal', 'Material'), type: 'select', options: MATERIAL_OPTIONS }
]

export function categoriesSpec(b: Bible, used: string[]): AiFormSpec {
  return {
    id: 'bible.categories',
    title: L('Proje Kitabı — kategori kuralları', 'Project Bible — category rules'),
    goal: `Per-category production rules (budgets, collision, Nanite, material). Category codes already used in the asset list: ${used.join(', ') || 'none'}. Cover those first.`,
    mode: 'list',
    fields: CATEGORY_FIELDS,
    existing: b.categories.map((c) => ({ code: c.code, name: c.name, styleNotes: c.styleNotes, triBudget: c.triBudget, textureRes: c.textureRes })),
    maxItems: 12,
    examples: [
      L('Asset listesindeki tüm kategoriler için kural yaz', 'Write rules for every category in the asset list'),
      L('Bitki, kaya, bina ve araç kategorileri', 'Plant, rock, building and vehicle categories')
    ]
  }
}

export function toCategory(v: Row, fallbackRes: TextureRes): CategoryRule {
  const material = str(v.material) as '' | MaterialVariant
  return {
    code: str(v.code),
    name: str(v.name) || str(v.code),
    styleNotes: str(v.styleNotes),
    triBudget: Math.round(num(v.triBudget)),
    textureRes: (str(v.textureRes) as TextureRes) || fallbackRes,
    collision: (str(v.collision) as CollisionMode) || 'auto',
    nanite: !!v.nanite,
    ...(material ? { material } : {})
  }
}

export function paletteSpec(b: Bible): AiFormSpec {
  return {
    id: 'bible.palette',
    title: L('Proje Kitabı — renk paleti', 'Project Bible — color palette'),
    goal: 'The color palette every asset uses. Asset descriptions refer to colors by code. Give a coherent palette that fits the art direction and mood: base colors, accents, faction/UI colors, warning colors.',
    mode: 'list',
    fields: [
      { key: 'code', label: L('Kod', 'Code'), type: 'text', hint: 'short unique code like P01, P02 … continuing the existing ones' },
      { key: 'group', label: L('Grup', 'Group'), type: 'text', hint: 'e.g. base, accent, metal, foliage, UI' },
      { key: 'name', label: 'Ad', type: 'text', hint: 'evocative color name' },
      { key: 'hex', label: 'Hex', type: 'color' },
      { key: 'usage', label: L('Kullanım', 'Usage'), type: 'text', hint: 'where it is used' }
    ],
    existing: b.palette.map((p) => ({ code: p.code, group: p.group, name: p.name, hex: p.hex })),
    maxItems: 12,
    examples: [L('8 renklik ana palet', 'An 8-color main palette'), L('Fraksiyon ve arayüz renkleri ekle', 'Add faction and UI colors')]
  }
}

export function toPalette(v: Row): PaletteEntry {
  return { code: str(v.code), group: str(v.group), name: str(v.name), hex: str(v.hex), usage: str(v.usage) }
}

export function materialsSpec(b: Bible): AiFormSpec {
  return {
    id: 'bible.materials',
    title: L('Proje Kitabı — malzeme kütüphanesi', 'Project Bible — material library'),
    goal: 'Reusable surface materials (PBR) for this game, e.g. rusty steel, weathered wood. Asset prompts and textures use them.',
    mode: 'list',
    fields: [
      { key: 'name', label: L('Materyal', 'Material'), type: 'text', hint: 'short name' },
      { key: 'group', label: L('Grup', 'Group'), type: 'text', hint: 'metal, wood, stone, fabric, organic …' },
      { key: 'description', label: L('Açıklama', 'Description'), type: 'text', hint: 'IN ENGLISH, surface look: color, wear, roughness' },
      { key: 'palette', label: L('Palet', 'Palette'), type: 'text', hint: 'palette codes it uses, comma separated' },
      { key: 'notes', label: L('Not', 'Note'), type: 'text' },
      { key: 'priority', label: L('Öncelik', 'Priority'), type: 'select', options: PRIORITY_OPTIONS }
    ],
    existing: b.materials.map((m) => ({ name: m.name, group: m.group })),
    maxItems: 12,
    examples: [L('Oyunun ana 8 malzemesi', 'The game’s 8 main materials')]
  }
}

export function toMaterial(v: Row): MaterialEntry {
  return { name: str(v.name), group: str(v.group), description: str(v.description), palette: str(v.palette), notes: str(v.notes), priority: str(v.priority) }
}

// --------------------------------------------------------------------------- Asset listesi

const ASSET_FIELDS: AiField[] = [
  { key: 'name', label: 'Ad', type: 'text' },
  { key: 'kind', label: L('Tür', 'Kind'), type: 'select', options: KIND_OPTIONS },
  { key: 'category', label: L('Kategori', 'Category'), type: 'text', hint: 'reuse the existing category codes/names when they fit' },
  { key: 'subcategory', label: L('Alt kategori', 'Subcategory'), type: 'text' },
  { key: 'description', label: L('Tasarım notu', 'Design note'), type: 'textarea', hint: '1-3 sentences: shape, materials, condition, how it is used in the game' },
  { key: 'size', label: L('Boyut (m)', 'Size (m)'), type: 'text', hint: 'meters W x D x H like 1.2x0.6x0.9; empty for sounds, music, textures, UI' },
  { key: 'materials', label: L('Renk / malzeme', 'Color / material'), type: 'text', hint: 'palette codes or material names from the Project Bible' },
  { key: 'triBudget', label: L('Üçgen bütçesi', 'Triangle budget'), type: 'number', min: 0, max: 2000000, hint: '0 for non-3D assets or to use the project default' },
  { key: 'priority', label: L('Öncelik', 'Priority'), type: 'select', options: PRIORITY_OPTIONS }
]

export function assetsAddSpec(p: Project): AiFormSpec {
  return {
    id: 'assets.add',
    title: L('Asset listesine ekle', 'Add to the asset list'),
    goal: 'New entries for the game’s asset production list. Each row becomes a generation job (3D model, texture, sound, music, VFX …). Pick what the game actually needs next, given the design and what is already in the list.',
    mode: 'list',
    fields: ASSET_FIELDS,
    existing: p.assets.filter((a) => !a.parentId).map((a) => ({ name: a.name, kind: a.kind, category: a.category })),
    maxItems: 15,
    examples: [
      L('İlk oynanabilir sahne için gereken 10 asset', 'The 10 assets the first playable scene needs'),
      L('Ana karakter, silahı ve ses efektleri', 'The main character, their weapon and sound effects'),
      L('Ana menü ve savaş müzikleri', 'Main menu and combat music')
    ]
  }
}

/** Listede olmayan ilk kimlikler: AF001, AF002 … */
export function nextAssetIds(existing: { id: string }[], n: number, prefix = 'AF'): string[] {
  const used = new Set(existing.map((a) => a.id))
  const out: string[] = []
  for (let i = 1; out.length < n; i++) {
    const id = `${prefix}${String(i).padStart(3, '0')}`
    if (!used.has(id)) out.push(id)
  }
  return out
}

export function toAssets(rows: Row[], existing: { id: string }[]): AssetSpec[] {
  const ids = nextAssetIds(existing, rows.length)
  return rows.map((v, i) => {
    const a: AssetSpec = {
      id: ids[i],
      name: str(v.name),
      kind: (str(v.kind) as AssetKind) || 'model',
      category: str(v.category),
      subcategory: str(v.subcategory),
      description: str(v.description),
      size: str(v.size),
      materials: str(v.materials),
      variants: '',
      triBudget: Math.round(num(v.triBudget)),
      budgetNote: '',
      priority: str(v.priority) || 'P1',
      status: '',
      source: L('Yapay zekâ', 'AI'),
      extra: {}
    }
    a.pipelineId = suggestPipeline(a)
    return a
  })
}

export function assetSpec(a: AssetSpec): AiFormSpec {
  const fields = ASSET_FIELDS.filter((f) => f.key !== 'kind')
  fields.splice(6, 0, { key: 'variants', label: L('Varyantlar', 'Variants'), type: 'text', hint: 'e.g. "3 color variants, damaged version"; may be empty' })
  return {
    id: 'assets.one',
    title: L(`Asset: ${a.name || a.id}`, `Asset: ${a.name || a.id}`),
    goal: `One ${a.kind} entry of the asset production list. The prompt engine turns these fields into the generation prompt, so the design note should be visual and specific; size and budget realistic.`,
    mode: 'single',
    fields,
    current: Object.fromEntries(fields.map((f) => [f.key, (a as unknown as Record<string, AiValue>)[f.key] ?? ''])),
    examples: [
      L('Tasarım notunu prompt için zenginleştir', 'Enrich the design note for the prompt'),
      L('Boyutu ve bütçeyi gerçekçi yap', 'Make the size and budget realistic'),
      L('Daha yıpranmış, savaş görmüş olsun', 'Make it more worn and battle-scarred')
    ]
  }
}

export function applyAsset(v: Row): Partial<AssetSpec> {
  const out: Partial<AssetSpec> = {}
  for (const k of ['name', 'category', 'subcategory', 'description', 'size', 'materials', 'variants', 'priority'] as const) if (k in v) out[k] = str(v[k])
  if ('triBudget' in v) out.triBudget = Math.round(num(v.triBudget))
  return out
}

// --------------------------------------------------------------------------- Evren

export function factionsSpec(w: World): AiFormSpec {
  return {
    id: 'world.factions',
    title: L('Evren — fraksiyonlar', 'World — factions'),
    goal: 'Factions of the game world. Their colors and style drive banner icons, guard characters and architecture.',
    mode: 'list',
    fields: [
      { key: 'name', label: 'Ad', type: 'text' },
      { key: 'description', label: L('Kim bunlar?', 'Who are they?'), type: 'text', hint: 'one sentence' },
      { key: 'colors', label: L('Renkler', 'Colors'), type: 'text', hint: 'e.g. "navy and gold"' },
      { key: 'style', label: L('Üslup', 'Style'), type: 'text', hint: 'armor, architecture, emblem' }
    ],
    existing: w.factions.map((f) => ({ name: f.name, description: f.description })),
    maxItems: 6,
    examples: [L('Birbirine düşman 3 fraksiyon', '3 rival factions'), L('Bir de haydut grubu ekle', 'Add a bandit group')]
  }
}

export function toFaction(v: Row, id: string): Faction {
  return { id, name: str(v.name), description: str(v.description), colors: str(v.colors), style: str(v.style) }
}

function regionFields(w: World): AiField[] {
  return [
    { key: 'name', label: 'Ad', type: 'text' },
    { key: 'biome', label: L('Biyom', 'Biome'), type: 'select', options: BIOME_OPTIONS },
    { key: 'time', label: L('Saat', 'Time of day'), type: 'select', options: TIME_OPTIONS },
    { key: 'density', label: L('Yoğunluk', 'Density'), type: 'select', options: DENSITY_OPTIONS },
    { key: 'faction', label: L('Fraksiyon', 'Faction'), type: 'select', options: [{ value: '', label: L('Yok', 'None') }, ...w.factions.map((f) => ({ value: f.id, label: f.name }))] },
    { key: 'architecture', label: L('Mimari', 'Architecture'), type: 'text', hint: 'building style; empty = typical for the biome' },
    { key: 'description', label: L('Açıklama', 'Description'), type: 'textarea', hint: '2-3 sentences: landmarks, mood, what the player does here' }
  ]
}

export function regionsSpec(w: World): AiFormSpec {
  return {
    id: 'world.regions',
    title: L('Evren — bölgeler', 'World — regions'),
    goal: 'Playable regions of the game world. Each region’s biome, time and architecture suggest the assets it needs and set up its environment in Unreal.',
    mode: 'list',
    fields: regionFields(w),
    existing: w.regions.map((r) => ({ name: r.name, biome: r.biome })),
    maxItems: 8,
    examples: [L('Oyunun ilk 4 bölgesi, kolaydan zora', 'The game’s first 4 regions, easy to hard'), L('Gizli bir yeraltı bölgesi', 'A hidden underground region')]
  }
}

export function regionSpec(r: Region, w: World): AiFormSpec {
  const fields = regionFields(w)
  return {
    id: 'world.region',
    title: L(`Bölge: ${r.name}`, `Region: ${r.name}`),
    goal: 'One playable region. Its biome, time and architecture suggest the assets it needs and set up its environment in Unreal.',
    mode: 'single',
    fields,
    current: { name: r.name, biome: r.biome, time: r.time, density: r.density, faction: r.faction ?? '', architecture: r.architecture ?? '', description: r.description },
    examples: [L('Açıklamayı zenginleştir', 'Enrich the description'), L('Gece, sisli ve tehlikeli olsun', 'Make it night, foggy and dangerous')]
  }
}

export function toRegion(v: Row, base: Region): Region {
  const r: Region = { ...base }
  if ('name' in v) r.name = str(v.name)
  if ('biome' in v) r.biome = str(v.biome) as Region['biome']
  if ('time' in v) r.time = str(v.time) as Region['time']
  if ('density' in v) r.density = str(v.density) as Region['density']
  if ('faction' in v) r.faction = str(v.faction) || undefined
  if ('architecture' in v) r.architecture = str(v.architecture)
  if ('description' in v) r.description = str(v.description)
  return r
}
