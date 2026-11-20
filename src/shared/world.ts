// SPDX-License-Identifier: AGPL-3.0-only
// Evren Kitabı: fraksiyonlar ve bölgeler → bölge başına önerilen asset listesi ve Unreal ortam ön ayarı
import type { AssetKind, AssetSpec, BiomeType, Faction, Region, World } from './types'

export interface EnvPreset {
  /** ExponentialHeightFog yoğunluğu */
  fog: number
  fogColor: [number, number, number]
  /** Güneş rengi sıcaklığı (K), gündüz için; saat bunu değiştirir */
  sunTemp: number
  clouds: boolean
  /** Gökyüzü ışığı çarpanı */
  sky: number
}

interface BiomeDef {
  label: string
  ground: string[]
  rock: string
  plants: string[]
  props: string[]
  arch: string
  ambience: string
  sfx: string[]
  vfx: string
  music: string
  creature: string
  env: EnvPreset
}

const env = (fog: number, fogColor: [number, number, number], sunTemp: number, clouds: boolean, sky = 1): EnvPreset => ({ fog, fogColor, sunTemp, clouds, sky })

export const BIOMES: Record<BiomeType, BiomeDef> = {
  desert: {
    label: 'Çöl',
    ground: ['Kum zemin', 'Çatlak kuru toprak', 'Kumtaşı kaya yüzeyi'],
    rock: 'Rüzgârla aşınmış kumtaşı kaya',
    plants: ['Kuru ölü ağaç', 'Kaktüs', 'Kuru çalı'],
    props: ['Su testisi', 'Yarı gömülü sandık', 'Hayvan kafatası', 'Çadır'],
    arch: 'kerpiç evler',
    ambience: 'sıcak çöl rüzgârı, uzakta kum savrulması',
    sfx: ['Kum fırtınası uğultusu', 'Kumda ayak sesi'],
    vfx: 'Rüzgârla savrulan kum tozu',
    music: 'Çöl keşif müziği, ud ve ney, geniş ve sıcak',
    creature: 'Çöl akrebi',
    env: env(0.012, [1.0, 0.82, 0.62], 6000, false, 1.1)
  },
  forest: {
    label: 'Orman',
    ground: ['Yosunlu orman zemini', 'Toprak patika', 'Yaprak örtüsü'],
    rock: 'Yosunlu granit kaya',
    plants: ['Meşe ağacı', 'Çam ağacı', 'Eğrelti otu çalısı'],
    props: ['Devrilmiş kütük', 'Mantar kümesi', 'Odun yığını', 'Ahşap tabela'],
    arch: 'ahşap kulübeler',
    ambience: 'kuş cıvıltıları, yaprak hışırtısı, hafif rüzgâr',
    sfx: ['Dal çatırdaması', 'Baykuş ötüşü'],
    vfx: 'Işık hüzmesinde uçuşan polen',
    music: 'Orman keşif müziği, yaylılar ve flüt, huzurlu',
    creature: 'Orman kurdu',
    env: env(0.03, [0.62, 0.74, 0.66], 5800, true, 1)
  },
  jungle: {
    label: 'Tropik orman',
    ground: ['Islak çamurlu toprak', 'Kökler arası zemin'],
    rock: 'Sarmaşık kaplı kaya',
    plants: ['Dev tropik ağaç', 'Palmiye', 'Geniş yapraklı bitki'],
    props: ['Kırık totem', 'Sarmaşıklı taş heykel', 'Dev çiçek'],
    arch: 'bambu ve saz kulübeler',
    ambience: 'böcek vızıltısı, uzak kuş çığlıkları, damlayan su',
    sfx: ['Maymun çığlığı', 'Tropik yağmur damlaları'],
    vfx: 'Ateş böcekleri',
    music: 'Tropik keşif müziği, tribal perküsyon, gizemli',
    creature: 'Jaguar',
    env: env(0.05, [0.55, 0.72, 0.5], 5600, true, 0.9)
  },
  snow: {
    label: 'Karlı tundra',
    ground: ['Taze kar', 'Buz yüzeyi', 'Karlı kaya zemini'],
    rock: 'Buz tutmuş kaya',
    plants: ['Karlı çam ağacı', 'Donmuş çalı'],
    props: ['Kızak', 'Buz sarkıtı kümesi', 'Kürk kaplı sandık'],
    arch: 'taş ve kütük dağ evleri',
    ambience: 'soğuk rüzgâr uğultusu, kar çıtırtısı',
    sfx: ['Karda ayak sesi', 'Buz çatlaması'],
    vfx: 'Yağan kar taneleri',
    music: 'Kuzey keşif müziği, koro ve çanlar, soğuk ve geniş',
    creature: 'Kutup ayısı',
    env: env(0.04, [0.82, 0.88, 1.0], 7500, true, 1.2)
  },
  swamp: {
    label: 'Bataklık',
    ground: ['Çamurlu bataklık zemini', 'Durgun su yüzeyi'],
    rock: 'Çamura gömülü kaya',
    plants: ['Çürümüş bataklık ağacı', 'Saz ve kamış', 'Asılı yosun'],
    props: ['Çürük iskele', 'Batık kayık', 'Kemik yığını'],
    arch: 'kazıklar üstünde kulübeler',
    ambience: 'kurbağa vıraklaması, sinek vızıltısı, kabarcıklar',
    sfx: ['Çamurda ayak sesi', 'Su kabarcığı patlaması'],
    vfx: 'Yerden yükselen bataklık sisi',
    music: 'Bataklık gerilim müziği, düşük yaylılar, rahatsız edici',
    creature: 'Bataklık sürüngeni',
    env: env(0.08, [0.45, 0.55, 0.38], 5200, true, 0.7)
  },
  grassland: {
    label: 'Bozkır / çayır',
    ground: ['Çimen zemin', 'Toprak yol', 'Çakıllı patika'],
    rock: 'Yuvarlak çayır kayası',
    plants: ['Tek başına geniş ağaç', 'Uzun çimen kümesi', 'Kır çiçekleri'],
    props: ['Ahşap çit', 'Saman balyası', 'El arabası', 'Kuyu'],
    arch: 'taş temelli çiftlik evleri',
    ambience: 'çimen hışırtısı, uzakta kuşlar, açık rüzgâr',
    sfx: ['Çimende ayak sesi', 'Rüzgârda çan'],
    vfx: 'Uçuşan karahindiba tohumları',
    music: 'Açık alan keşif müziği, gitar ve keman, umutlu',
    creature: 'Yaban domuzu',
    env: env(0.015, [0.7, 0.8, 0.95], 6200, true, 1)
  },
  mountain: {
    label: 'Dağ',
    ground: ['Kayalık dağ yüzeyi', 'Çakıl yamaç', 'Seyrek çimen'],
    rock: 'Keskin kenarlı dağ kayası',
    plants: ['Rüzgârla eğilmiş çam', 'Dağ çalısı'],
    props: ['Taş kule (cairn)', 'Halat köprü parçası', 'Madenci arabası'],
    arch: 'taş kale ve gözetleme kuleleri',
    ambience: 'yüksek rüzgâr, uzak kartal sesi',
    sfx: ['Kaya yuvarlanması', 'Çakılda ayak sesi'],
    vfx: 'Zirveden savrulan kar',
    music: 'Dağ keşif müziği, boru ve davul, destansı',
    creature: 'Dağ keçisi',
    env: env(0.02, [0.75, 0.82, 0.95], 6500, true, 1.1)
  },
  coast: {
    label: 'Sahil',
    ground: ['Islak kum', 'Çakıllı sahil', 'Yosunlu kaya'],
    rock: 'Dalga aşındırmış sahil kayası',
    plants: ['Palmiye', 'Sahil otu'],
    props: ['Balıkçı ağı', 'Kayık', 'Deniz kabukları', 'Fıçı'],
    arch: 'ahşap iskele ve liman evleri',
    ambience: 'dalga sesi, martılar, rüzgâr',
    sfx: ['Dalga kırılması', 'Martı çığlığı'],
    vfx: 'Kayaya çarpan dalga köpüğü',
    music: 'Liman keşif müziği, akordeon ve gitar, neşeli',
    creature: 'Dev yengeç',
    env: env(0.02, [0.72, 0.85, 0.98], 6300, true, 1.1)
  },
  volcanic: {
    label: 'Volkanik',
    ground: ['Soğumuş lav kayası', 'Kül kaplı zemin', 'Akan lav yüzeyi'],
    rock: 'Gözenekli bazalt kaya',
    plants: ['Yanmış ağaç gövdesi'],
    props: ['Obsidyen kristal', 'Kükürt bacası', 'Eriyik metal pota'],
    arch: 'siyah taş kale',
    ambience: 'derin gürültü, lav fokurtusu, ateş çıtırtısı',
    sfx: ['Lav fışkırması', 'Kaya patlaması'],
    vfx: 'Havada uçuşan köz ve kıvılcım',
    music: 'Volkanik savaş müziği, ağır davullar ve koro, tehditkâr',
    creature: 'Ateş elementali',
    env: env(0.06, [0.9, 0.45, 0.25], 3800, false, 0.8)
  },
  cave: {
    label: 'Mağara',
    ground: ['Nemli mağara taşı', 'Çamurlu mağara zemini'],
    rock: 'Sarkıt ve dikit kayası',
    plants: ['Parlayan mağara mantarı'],
    props: ['Kristal kümesi', 'Eski meşale', 'Madenci kazması'],
    arch: 'kaya oyma geçitler',
    ambience: 'damla sesleri, uzak yankılar, derin uğultu',
    sfx: ['Su damlası yankısı', 'Yarasa kanat sesi'],
    vfx: 'Havada süzülen toz zerreleri',
    music: 'Mağara gerilim müziği, ambient ve düşük tonlar, gizemli',
    creature: 'Mağara örümceği',
    env: env(0.1, [0.2, 0.25, 0.35], 4500, false, 0.3)
  },
  urban: {
    label: 'Modern şehir',
    ground: ['Asfalt yol', 'Kaldırım taşı', 'Beton zemin'],
    rock: 'Kırık beton blok',
    plants: ['Şehir ağacı', 'Saksı bitkisi'],
    props: ['Sokak lambası', 'Çöp konteyneri', 'Bank', 'Trafik konisi'],
    arch: 'beton ve tuğla bina cepheleri',
    ambience: 'şehir uğultusu, uzak trafik, korna',
    sfx: ['Araba geçişi', 'Asfaltta ayak sesi'],
    vfx: 'Rögardan çıkan buhar',
    music: 'Şehir müziği, elektronik ve bas, gergin',
    creature: 'Sokak köpeği',
    env: env(0.02, [0.7, 0.75, 0.82], 6000, true, 1)
  },
  ruins: {
    label: 'Antik harabe',
    ground: ['Çatlak taş döşeme', 'Otlarla kaplı taş', 'Toz ve moloz'],
    rock: 'Yıkık sütun parçası',
    plants: ['Taşı saran sarmaşık', 'Harabe ağacı'],
    props: ['Kırık heykel', 'Antik amfora', 'Yazıtlı taş tablet'],
    arch: 'antik taş sütunlar ve kemerler',
    ambience: 'boş rüzgâr, taşlarda yankı, uzak kuşlar',
    sfx: ['Taş kayması', 'Gizemli fısıltı'],
    vfx: 'Antik rün parıltısı',
    music: 'Harabe keşif müziği, arp ve koro, hüzünlü ve gizemli',
    creature: 'Taş muhafız golem',
    env: env(0.025, [0.85, 0.8, 0.7], 5800, true, 1)
  },
  scifi: {
    label: 'Bilimkurgu üssü',
    ground: ['Metal panel zemin', 'Izgaralı platform', 'Uzaylı toprak'],
    rock: 'Uzaylı kristal kaya',
    plants: ['Biyolüminesan uzaylı bitki'],
    props: ['Kargo konteyneri', 'Holografik terminal', 'Yakıt tankı', 'Kablo makarası'],
    arch: 'modüler metal üs koridorları',
    ambience: 'havalandırma uğultusu, elektrik vızıltısı, bip sesleri',
    sfx: ['Otomatik kapı açılması', 'Metal zeminde ayak sesi'],
    vfx: 'Elektrik kıvılcımı',
    music: 'Bilimkurgu keşif müziği, synth pad ve arpej, soğuk',
    creature: 'Güvenlik dronu',
    env: env(0.02, [0.6, 0.75, 1.0], 7000, false, 0.9)
  }
}

export const BIOME_OPTIONS = (Object.keys(BIOMES) as BiomeType[]).map((k) => ({ value: k, label: BIOMES[k].label }))

export const TIME_LABEL: Record<Region['time'], string> = { day: 'Gündüz', sunset: 'Gün batımı', night: 'Gece', overcast: 'Kapalı hava' }

export interface PlannedAsset {
  key: string
  spec: AssetSpec
}

const PREFIX: Record<string, string> = {
  model: 'PRP',
  character: 'KRK',
  creature: 'YRT',
  texture: 'DOK',
  sfx: 'SES',
  music: 'MZK',
  vfx: 'VFX',
  icon: 'IKN',
  ui: 'ARY'
}

interface Entry {
  key: string
  name: string
  kind: AssetKind
  category: string
  desc: string
  role?: string
  pipelineId?: string
  variants?: string
}

function entries(region: Region, faction: Faction | undefined): Entry[] {
  const b = BIOMES[region.biome] ?? BIOMES.grassland
  const sparse = region.density === 'sparse'
  const dense = region.density === 'dense'
  const v = sparse ? '1' : dense ? '3' : '2'
  const out: Entry[] = []
  out.push({
    key: 'terrain',
    name: `${region.name} arazisi`,
    kind: 'model',
    category: 'Arazi',
    desc: `${b.label} arazisi: yükseklik haritası, Nanite arazi mesh'i, katman maskesi (çimen / kaya / kum / kar)`,
    role: 'terrain',
    pipelineId: 'tpl_terrain'
  })
  b.ground.slice(0, sparse ? 2 : 3).forEach((g, i) => out.push({ key: `ground${i}`, name: g, kind: 'texture', category: 'Zemin', desc: `Döşenebilir zemin dokusu: ${g.toLowerCase()}` }))
  for (const [i, size] of (sparse ? ['büyük', 'küçük'] : ['büyük', 'orta', 'küçük']).entries())
    out.push({ key: `rock${i}`, name: `${b.rock} (${size})`, kind: 'model', category: 'Kaya', desc: `${size} boy ${b.rock.toLowerCase()}`, variants: v })
  b.plants.slice(0, sparse ? 1 : b.plants.length).forEach((p, i) => out.push({ key: `plant${i}`, name: p, kind: 'model', category: 'Bitki', desc: p, variants: v }))
  b.props.slice(0, sparse ? 2 : b.props.length).forEach((p, i) => out.push({ key: `prop${i}`, name: p, kind: 'model', category: 'Dekor', desc: p }))
  const arch = region.architecture?.trim() || b.arch
  out.push({
    key: 'kit',
    name: `Modüler yapı kiti — ${arch}`,
    kind: 'model',
    category: 'Yapı',
    desc: `Izgaraya oturan modüler yapı parçaları (duvar, kapılı / pencereli duvar, zemin, sütun, merdiven): ${arch}`,
    role: 'modular_kit',
    pipelineId: 'tpl_modular_kit'
  })
  out.push({ key: 'ambience', name: `${region.name} ambiyansı`, kind: 'sfx', category: 'Ambiyans', desc: `Döngülü ortam sesi: ${b.ambience}`, role: 'ambience_loop' })
  b.sfx.forEach((s, i) => out.push({ key: `sfx${i}`, name: s, kind: 'sfx', category: 'Ses', desc: s }))
  out.push({ key: 'vfx', name: b.vfx, kind: 'vfx', category: 'VFX', desc: b.vfx })
  out.push({ key: 'music', name: `${region.name} müziği`, kind: 'music', category: 'Müzik', desc: b.music })
  if (!sparse) out.push({ key: 'creature', name: b.creature, kind: 'creature', category: 'Yaratık', desc: `${b.label} bölgesinde yaşayan ${b.creature.toLowerCase()}` })
  if (faction) {
    out.push({ key: 'banner', name: `${faction.name} sancağı`, kind: 'icon', category: 'Fraksiyon', desc: `${faction.name} amblemi / sancak ikonu. Renkler: ${faction.colors}. ${faction.style}` })
    out.push({
      key: 'guard',
      name: `${faction.name} muhafızı`,
      kind: 'character',
      category: 'Fraksiyon',
      desc: `${faction.name} fraksiyonundan muhafız. ${faction.description} Renkler: ${faction.colors}. ${faction.style}`
    })
  }
  return out
}

/**
 * Bölge için önerilen asset'ler. Daha önce eklenenler (extra.Evren anahtarı aynı) atlanır.
 * suggest: asset → hat id (templates.suggestPipeline; burada döngüsel içe aktarmayı önlemek için dışarıdan)
 */
export function planRegionAssets(world: World, region: Region, existing: AssetSpec[], suggest: (a: AssetSpec) => string): PlannedAsset[] {
  const faction = world.factions.find((f) => f.id === region.faction)
  const b = BIOMES[region.biome] ?? BIOMES.grassland
  const have = new Set(existing.map((a) => a.extra?.Evren).filter(Boolean))
  const used = new Set(existing.map((a) => a.id))
  const nextId = (kind: string) => {
    const pre = 'W' + (PREFIX[kind] ?? 'AST')
    let n = 1
    while (used.has(`${pre}${String(n).padStart(3, '0')}`)) n++
    const id = `${pre}${String(n).padStart(3, '0')}`
    used.add(id)
    return id
  }
  const out: PlannedAsset[] = []
  for (const e of entries(region, faction)) {
    const key = `${region.id}:${e.key}`
    if (have.has(key)) continue
    const spec: AssetSpec = {
      id: nextId(e.kind),
      name: e.name,
      kind: e.kind,
      category: e.category,
      subcategory: region.name,
      description: [`${region.name} — ${b.label}${region.time !== 'day' ? `, ${TIME_LABEL[region.time].toLowerCase()}` : ''}.`, e.desc + '.', region.description].filter(Boolean).join(' '),
      size: '',
      materials: '',
      variants: e.variants ?? '',
      triBudget: 0,
      budgetNote: '',
      priority: e.key === 'kit' || e.key === 'terrain' || e.key.startsWith('ground') ? 'P0' : 'P1',
      status: '',
      source: 'Evren',
      extra: { Evren: key, Bölge: region.name, Biyom: b.label, ...(faction ? { Fraksiyon: faction.name } : {}) }
    }
    if (e.role) spec.role = e.role
    spec.pipelineId = e.pipelineId ?? suggest(spec)
    out.push({ key, spec })
  }
  return out
}

/** Unreal ortam ön ayarı: biyom + saat */
export function envFor(region: Region): EnvPreset & { time: Region['time']; name: string } {
  const b = BIOMES[region.biome] ?? BIOMES.grassland
  return { ...b.env, time: region.time, name: region.name }
}

export function emptyWorld(): World {
  return { factions: [], regions: [] }
}

/** Unreal Landscape'in önerdiği yükseklik haritası çözünürlükleri */
export const TERRAIN_SIZES = [505, 1009, 2017, 4033]

/** Asset'in biyomu: extra.Biyom etiketinden (Evren sayfası yazar), yoksa çimenlik */
export function biomeOf(asset: { extra?: Record<string, string> }): BiomeType {
  const label = asset.extra?.Biyom
  const hit = (Object.entries(BIOMES) as [BiomeType, BiomeDef][]).find(([k, b]) => b.label === label || k === label)
  return hit ? hit[0] : 'grassland'
}
