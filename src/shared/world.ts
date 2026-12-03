// SPDX-License-Identifier: AGPL-3.0-only
// Evren Kitabı: fraksiyonlar ve bölgeler → bölge başına önerilen asset listesi ve Unreal ortam ön ayarı
import type { AssetKind, AssetSpec, BiomeType, Faction, Region, World } from './types'
import { L } from './i18n'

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

/** Biyom adları (Türkçe, İngilizce): asset'lere yazılan etiket hangi dilde olursa olsun tanınsın */
const BIOME_NAMES: Record<BiomeType, [string, string]> = {
  desert: ['Çöl', 'Desert'],
  forest: ['Orman', 'Forest'],
  jungle: ['Tropik orman', 'Jungle'],
  snow: ['Karlı tundra', 'Snowy tundra'],
  swamp: ['Bataklık', 'Swamp'],
  grassland: ['Bozkır / çayır', 'Steppe / meadow'],
  mountain: ['Dağ', 'Mountain'],
  coast: ['Sahil', 'Coast'],
  volcanic: ['Volkanik', 'Volcanic'],
  cave: ['Mağara', 'Cave'],
  urban: ['Modern şehir', 'Modern city'],
  ruins: ['Antik harabe', 'Ancient ruins'],
  scifi: ['Bilimkurgu üssü', 'Sci-fi base']
}

export const BIOMES: Record<BiomeType, BiomeDef> = {
  desert: {
    label: L(...BIOME_NAMES.desert),
    ground: ['Kum zemin', L('Çatlak kuru toprak', 'Cracked dry earth'), L('Kumtaşı kaya yüzeyi', 'Sandstone rock face')],
    rock: L('Rüzgârla aşınmış kumtaşı kaya', 'Wind-worn sandstone rock'),
    plants: [L('Kuru ölü ağaç', 'Dry dead tree'), L('Kaktüs', 'Cactus'), L('Kuru çalı', 'Dry shrub')],
    props: ['Su testisi', L('Yarı gömülü sandık', 'Half-buried chest'), L('Hayvan kafatası', 'Animal skull'), L('Çadır', 'Tent')],
    arch: L('kerpiç evler', 'adobe houses'),
    ambience: L('sıcak çöl rüzgârı, uzakta kum savrulması', 'hot desert wind, sand blowing in the distance'),
    sfx: [L('Kum fırtınası uğultusu', 'Sandstorm roar'), L('Kumda ayak sesi', 'Footsteps on sand')],
    vfx: L('Rüzgârla savrulan kum tozu', 'Wind-blown sand dust'),
    music: L('Çöl keşif müziği, ud ve ney, geniş ve sıcak', 'Desert exploration music, oud and ney, wide and warm'),
    creature: L('Çöl akrebi', 'Desert scorpion'),
    env: env(0.012, [1.0, 0.82, 0.62], 6000, false, 1.1)
  },
  forest: {
    label: L(...BIOME_NAMES.forest),
    ground: ['Yosunlu orman zemini', L('Toprak patika', 'Dirt path'), L('Yaprak örtüsü', 'Leaf litter')],
    rock: 'Yosunlu granit kaya',
    plants: [L('Meşe ağacı', 'Oak tree'), L('Çam ağacı', 'Pine tree'), L('Eğrelti otu çalısı', 'Fern bush')],
    props: [L('Devrilmiş kütük', 'Fallen log'), L('Mantar kümesi', 'Mushroom cluster'), L('Odun yığını', 'Woodpile'), L('Ahşap tabela', 'Wooden sign')],
    arch: L('ahşap kulübeler', 'wooden huts'),
    ambience: L('kuş cıvıltıları, yaprak hışırtısı, hafif rüzgâr', 'birdsong, rustling leaves, a light breeze'),
    sfx: [L('Dal çatırdaması', 'Twig snap'), L('Baykuş ötüşü', 'Owl hoot')],
    vfx: L('Işık hüzmesinde uçuşan polen', 'Pollen drifting in a light shaft'),
    music: L('Orman keşif müziği, yaylılar ve flüt, huzurlu', 'Forest exploration music, strings and flute, peaceful'),
    creature: 'Orman kurdu',
    env: env(0.03, [0.62, 0.74, 0.66], 5800, true, 1)
  },
  jungle: {
    label: L(...BIOME_NAMES.jungle),
    ground: [L('Islak çamurlu toprak', 'Wet muddy ground'), L('Kökler arası zemin', 'Ground between roots')],
    rock: L('Sarmaşık kaplı kaya', 'Vine-covered rock'),
    plants: [L('Dev tropik ağaç', 'Giant jungle tree'), L('Palmiye', 'Palm tree'), L('Geniş yapraklı bitki', 'Broadleaf plant')],
    props: [L('Kırık totem', 'Broken totem'), L('Sarmaşıklı taş heykel', 'Vine-covered stone statue'), L('Dev çiçek', 'Giant flower')],
    arch: L('bambu ve saz kulübeler', 'bamboo and reed huts'),
    ambience: L('böcek vızıltısı, uzak kuş çığlıkları, damlayan su', 'buzzing insects, distant bird cries, dripping water'),
    sfx: [L('Maymun çığlığı', 'Monkey screech'), L('Tropik yağmur damlaları', 'Tropical raindrops')],
    vfx: L('Ateş böcekleri', 'Fireflies'),
    music: L('Tropik keşif müziği, tribal perküsyon, gizemli', 'Jungle exploration music, tribal percussion, mysterious'),
    creature: 'Jaguar',
    env: env(0.05, [0.55, 0.72, 0.5], 5600, true, 0.9)
  },
  snow: {
    label: L(...BIOME_NAMES.snow),
    ground: ['Taze kar', L('Buz yüzeyi', 'Ice surface'), L('Karlı kaya zemini', 'Snowy rock ground')],
    rock: L('Buz tutmuş kaya', 'Frozen rock'),
    plants: [L('Karlı çam ağacı', 'Snowy pine tree'), L('Donmuş çalı', 'Frozen bush')],
    props: [L('Kızak', 'Sled'), L('Buz sarkıtı kümesi', 'Icicle cluster'), L('Kürk kaplı sandık', 'Fur-covered chest')],
    arch: L('taş ve kütük dağ evleri', 'stone and log mountain houses'),
    ambience: L('soğuk rüzgâr uğultusu, kar çıtırtısı', 'howling cold wind, crunching snow'),
    sfx: ['Karda ayak sesi', L('Buz çatlaması', 'Ice crack')],
    vfx: L('Yağan kar taneleri', 'Falling snowflakes'),
    music: L('Kuzey keşif müziği, koro ve çanlar, soğuk ve geniş', 'Northern exploration music, choir and bells, cold and wide'),
    creature: L('Kutup ayısı', 'Polar bear'),
    env: env(0.04, [0.82, 0.88, 1.0], 7500, true, 1.2)
  },
  swamp: {
    label: L(...BIOME_NAMES.swamp),
    ground: [L('Çamurlu bataklık zemini', 'Muddy swamp ground'), L('Durgun su yüzeyi', 'Still water surface')],
    rock: L('Çamura gömülü kaya', 'Rock sunk in mud'),
    plants: [L('Çürümüş bataklık ağacı', 'Rotten swamp tree'), L('Saz ve kamış', 'Reeds and rushes'), L('Asılı yosun', 'Hanging moss')],
    props: [L('Çürük iskele', 'Rotten pier'), L('Batık kayık', 'Sunken boat'), L('Kemik yığını', 'Pile of bones')],
    arch: L('kazıklar üstünde kulübeler', 'huts on stilts'),
    ambience: L('kurbağa vıraklaması, sinek vızıltısı, kabarcıklar', 'croaking frogs, buzzing flies, bubbles'),
    sfx: [L('Çamurda ayak sesi', 'Footsteps in mud'), L('Su kabarcığı patlaması', 'Bubble pop')],
    vfx: L('Yerden yükselen bataklık sisi', 'Swamp mist rising from the ground'),
    music: L('Bataklık gerilim müziği, düşük yaylılar, rahatsız edici', 'Swamp tension music, low strings, unsettling'),
    creature: L('Bataklık sürüngeni', 'Swamp reptile'),
    env: env(0.08, [0.45, 0.55, 0.38], 5200, true, 0.7)
  },
  grassland: {
    label: L(...BIOME_NAMES.grassland),
    ground: [L('Çimen zemin', 'Grass ground'), L('Toprak yol', 'Dirt road'), L('Çakıllı patika', 'Gravel path')],
    rock: L('Yuvarlak çayır kayası', 'Round meadow boulder'),
    plants: [L('Tek başına geniş ağaç', 'Lone broad tree'), L('Uzun çimen kümesi', 'Tall grass clump'), L('Kır çiçekleri', 'Wildflowers')],
    props: [L('Ahşap çit', 'Wooden fence'), L('Saman balyası', 'Hay bale'), L('El arabası', 'Wheelbarrow'), 'Kuyu'],
    arch: L('taş temelli çiftlik evleri', 'farmhouses on stone foundations'),
    ambience: L('çimen hışırtısı, uzakta kuşlar, açık rüzgâr', 'rustling grass, distant birds, open wind'),
    sfx: [L('Çimende ayak sesi', 'Footsteps on grass'), L('Rüzgârda çan', 'Wind chime')],
    vfx: L('Uçuşan karahindiba tohumları', 'Drifting dandelion seeds'),
    music: L('Açık alan keşif müziği, gitar ve keman, umutlu', 'Open field exploration music, guitar and fiddle, hopeful'),
    creature: 'Yaban domuzu',
    env: env(0.015, [0.7, 0.8, 0.95], 6200, true, 1)
  },
  mountain: {
    label: L(...BIOME_NAMES.mountain),
    ground: [L('Kayalık dağ yüzeyi', 'Rocky mountain face'), L('Çakıl yamaç', 'Scree slope'), L('Seyrek çimen', 'Sparse grass')],
    rock: L('Keskin kenarlı dağ kayası', 'Sharp-edged mountain rock'),
    plants: [L('Rüzgârla eğilmiş çam', 'Wind-bent pine'), L('Dağ çalısı', 'Mountain shrub')],
    props: [L('Taş kule (cairn)', 'Cairn'), L('Halat köprü parçası', 'Rope bridge section'), L('Madenci arabası', 'Mine cart')],
    arch: L('taş kale ve gözetleme kuleleri', 'stone fort and watchtowers'),
    ambience: L('yüksek rüzgâr, uzak kartal sesi', 'high wind, a distant eagle cry'),
    sfx: [L('Kaya yuvarlanması', 'Rockfall'), L('Çakılda ayak sesi', 'Footsteps on gravel')],
    vfx: 'Zirveden savrulan kar',
    music: L('Dağ keşif müziği, boru ve davul, destansı', 'Mountain exploration music, horns and drums, epic'),
    creature: L('Dağ keçisi', 'Mountain goat'),
    env: env(0.02, [0.75, 0.82, 0.95], 6500, true, 1.1)
  },
  coast: {
    label: L(...BIOME_NAMES.coast),
    ground: ['Islak kum', L('Çakıllı sahil', 'Pebble beach'), 'Yosunlu kaya'],
    rock: L('Dalga aşındırmış sahil kayası', 'Wave-worn coastal rock'),
    plants: ['Palmiye', L('Sahil otu', 'Beach grass')],
    props: [L('Balıkçı ağı', 'Fishing net'), L('Kayık', 'Rowboat'), L('Deniz kabukları', 'Seashells'), L('Fıçı', 'Barrel')],
    arch: L('ahşap iskele ve liman evleri', 'wooden pier and harbor houses'),
    ambience: L('dalga sesi, martılar, rüzgâr', 'waves, seagulls, wind'),
    sfx: [L('Dalga kırılması', 'Breaking wave'), L('Martı çığlığı', 'Seagull cry')],
    vfx: L('Kayaya çarpan dalga köpüğü', 'Wave foam crashing on rocks'),
    music: L('Liman keşif müziği, akordeon ve gitar, neşeli', 'Harbor exploration music, accordion and guitar, cheerful'),
    creature: L('Dev yengeç', 'Giant crab'),
    env: env(0.02, [0.72, 0.85, 0.98], 6300, true, 1.1)
  },
  volcanic: {
    label: L(...BIOME_NAMES.volcanic),
    ground: [L('Soğumuş lav kayası', 'Cooled lava rock'), L('Kül kaplı zemin', 'Ash-covered ground'), L('Akan lav yüzeyi', 'Flowing lava surface')],
    rock: L('Gözenekli bazalt kaya', 'Porous basalt rock'),
    plants: [L('Yanmış ağaç gövdesi', 'Burnt tree trunk')],
    props: ['Obsidyen kristal', L('Kükürt bacası', 'Sulfur vent'), 'Eriyik metal pota'],
    arch: L('siyah taş kale', 'black stone fortress'),
    ambience: L('derin gürültü, lav fokurtusu, ateş çıtırtısı', 'deep rumble, bubbling lava, crackling fire'),
    sfx: [L('Lav fışkırması', 'Lava eruption'), L('Kaya patlaması', 'Rock burst')],
    vfx: L('Havada uçuşan köz ve kıvılcım', 'Embers and sparks in the air'),
    music: L('Volkanik savaş müziği, ağır davullar ve koro, tehditkâr', 'Volcanic battle music, heavy drums and choir, menacing'),
    creature: L('Ateş elementali', 'Fire elemental'),
    env: env(0.06, [0.9, 0.45, 0.25], 3800, false, 0.8)
  },
  cave: {
    label: L(...BIOME_NAMES.cave),
    ground: [L('Nemli mağara taşı', 'Damp cave stone'), L('Çamurlu mağara zemini', 'Muddy cave floor')],
    rock: L('Sarkıt ve dikit kayası', 'Stalactite and stalagmite rock'),
    plants: [L('Parlayan mağara mantarı', 'Glowing cave mushroom')],
    props: [L('Kristal kümesi', 'Crystal cluster'), L('Eski meşale', 'Old torch'), L('Madenci kazması', 'Miner’s pickaxe')],
    arch: L('kaya oyma geçitler', 'rock-cut passages'),
    ambience: L('damla sesleri, uzak yankılar, derin uğultu', 'dripping, distant echoes, a deep hum'),
    sfx: [L('Su damlası yankısı', 'Echoing water drip'), L('Yarasa kanat sesi', 'Bat wing flaps')],
    vfx: L('Havada süzülen toz zerreleri', 'Dust motes floating in the air'),
    music: L('Mağara gerilim müziği, ambient ve düşük tonlar, gizemli', 'Cave tension music, ambient and low tones, mysterious'),
    creature: L('Mağara örümceği', 'Cave spider'),
    env: env(0.1, [0.2, 0.25, 0.35], 4500, false, 0.3)
  },
  urban: {
    label: L(...BIOME_NAMES.urban),
    ground: ['Asfalt yol', L('Kaldırım taşı', 'Paving stone'), 'Beton zemin'],
    rock: L('Kırık beton blok', 'Broken concrete block'),
    plants: [L('Şehir ağacı', 'City tree'), L('Saksı bitkisi', 'Potted plant')],
    props: [L('Sokak lambası', 'Street lamp'), L('Çöp konteyneri', 'Dumpster'), 'Bank', 'Trafik konisi'],
    arch: L('beton ve tuğla bina cepheleri', 'concrete and brick building facades'),
    ambience: L('şehir uğultusu, uzak trafik, korna', 'city hum, distant traffic, horns'),
    sfx: [L('Araba geçişi', 'Car pass-by'), L('Asfaltta ayak sesi', 'Footsteps on asphalt')],
    vfx: L('Rögardan çıkan buhar', 'Steam from a manhole'),
    music: L('Şehir müziği, elektronik ve bas, gergin', 'City music, electronic and bass, tense'),
    creature: L('Sokak köpeği', 'Stray dog'),
    env: env(0.02, [0.7, 0.75, 0.82], 6000, true, 1)
  },
  ruins: {
    label: L(...BIOME_NAMES.ruins),
    ground: [L('Çatlak taş döşeme', 'Cracked flagstones'), L('Otlarla kaplı taş', 'Overgrown stone'), 'Toz ve moloz'],
    rock: L('Yıkık sütun parçası', 'Fallen column piece'),
    plants: [L('Taşı saran sarmaşık', 'Ivy wrapping the stone'), L('Harabe ağacı', 'Ruins tree')],
    props: [L('Kırık heykel', 'Broken statue'), L('Antik amfora', 'Ancient amphora'), L('Yazıtlı taş tablet', 'Inscribed stone tablet')],
    arch: L('antik taş sütunlar ve kemerler', 'ancient stone columns and arches'),
    ambience: L('boş rüzgâr, taşlarda yankı, uzak kuşlar', 'empty wind, echoes on stone, distant birds'),
    sfx: [L('Taş kayması', 'Stone slide'), L('Gizemli fısıltı', 'Mysterious whisper')],
    vfx: L('Antik rün parıltısı', 'Ancient rune glow'),
    music: L('Harabe keşif müziği, arp ve koro, hüzünlü ve gizemli', 'Ruins exploration music, harp and choir, melancholic and mysterious'),
    creature: L('Taş muhafız golem', 'Stone guardian golem'),
    env: env(0.025, [0.85, 0.8, 0.7], 5800, true, 1)
  },
  scifi: {
    label: L(...BIOME_NAMES.scifi),
    ground: ['Metal panel zemin', L('Izgaralı platform', 'Grated platform'), L('Uzaylı toprak', 'Alien soil')],
    rock: L('Uzaylı kristal kaya', 'Alien crystal rock'),
    plants: [L('Biyolüminesan uzaylı bitki', 'Bioluminescent alien plant')],
    props: ['Kargo konteyneri', L('Holografik terminal', 'Holographic terminal'), L('Yakıt tankı', 'Fuel tank'), L('Kablo makarası', 'Cable reel')],
    arch: L('modüler metal üs koridorları', 'modular metal base corridors'),
    ambience: L('havalandırma uğultusu, elektrik vızıltısı, bip sesleri', 'ventilation hum, electric buzz, beeps'),
    sfx: [L('Otomatik kapı açılması', 'Automatic door opening'), L('Metal zeminde ayak sesi', 'Footsteps on metal floor')],
    vfx: L('Elektrik kıvılcımı', 'Electric sparks'),
    music: L('Bilimkurgu keşif müziği, synth pad ve arpej, soğuk', 'Sci-fi exploration music, synth pads and arpeggios, cold'),
    creature: L('Güvenlik dronu', 'Security drone'),
    env: env(0.02, [0.6, 0.75, 1.0], 7000, false, 0.9)
  }
}

export const BIOME_OPTIONS = (Object.keys(BIOMES) as BiomeType[]).map((k) => ({ value: k, label: BIOMES[k].label }))

export const TIME_LABEL: Record<Region['time'], string> = { day: L('Gündüz', 'Day'), sunset: L('Gün batımı', 'Sunset'), night: L('Gece', 'Night'), overcast: L('Kapalı hava', 'Overcast') }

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
    name: L(`${region.name} arazisi`, `${region.name} terrain`),
    kind: 'model',
    category: L('Arazi', 'Terrain'),
    desc: L(
      `${b.label} arazisi: yükseklik haritası, Nanite arazi mesh'i, katman maskesi (çimen / kaya / kum / kar)`,
      `${b.label} terrain: heightmap, Nanite terrain mesh, layer mask (grass / rock / sand / snow)`
    ),
    role: 'terrain',
    pipelineId: 'tpl_terrain'
  })
  b.ground
    .slice(0, sparse ? 2 : 3)
    .forEach((g, i) =>
      out.push({ key: `ground${i}`, name: g, kind: 'texture', category: L('Zemin', 'Ground'), desc: L(`Döşenebilir zemin dokusu: ${g.toLowerCase()}`, `Tileable ground texture: ${g.toLowerCase()}`) })
    )
  for (const [i, size] of (sparse ? [L('büyük', 'large'), L('küçük', 'small')] : [L('büyük', 'large'), L('orta', 'medium'), L('küçük', 'small')]).entries())
    out.push({
      key: `rock${i}`,
      name: L(`${b.rock} (${size})`, `${b.rock} (${size})`),
      kind: 'model',
      category: L('Kaya', 'Rock'),
      desc: L(`${size} boy ${b.rock.toLowerCase()}`, `${size} ${b.rock.toLowerCase()}`),
      variants: v
    })
  b.plants.slice(0, sparse ? 1 : b.plants.length).forEach((p, i) => out.push({ key: `plant${i}`, name: p, kind: 'model', category: L('Bitki', 'Foliage'), desc: p, variants: v }))
  b.props.slice(0, sparse ? 2 : b.props.length).forEach((p, i) => out.push({ key: `prop${i}`, name: p, kind: 'model', category: L('Dekor', 'Props'), desc: p }))
  const arch = region.architecture?.trim() || b.arch
  out.push({
    key: 'kit',
    name: L(`Modüler yapı kiti — ${arch}`, `Modular building kit — ${arch}`),
    kind: 'model',
    category: L('Yapı', 'Structure'),
    desc: L(
      `Izgaraya oturan modüler yapı parçaları (duvar, kapılı / pencereli duvar, zemin, sütun, merdiven): ${arch}`,
      `Grid-snapping modular building pieces (wall, wall with door / window, floor, pillar, stairs): ${arch}`
    ),
    role: 'modular_kit',
    pipelineId: 'tpl_modular_kit'
  })
  out.push({
    key: 'ambience',
    name: L(`${region.name} ambiyansı`, `${region.name} ambience`),
    kind: 'sfx',
    category: L('Ambiyans', 'Ambience'),
    desc: L(`Döngülü ortam sesi: ${b.ambience}`, `Looping ambient sound: ${b.ambience}`),
    role: 'ambience_loop'
  })
  b.sfx.forEach((s, i) => out.push({ key: `sfx${i}`, name: s, kind: 'sfx', category: L('Ses', 'Audio'), desc: s }))
  out.push({ key: 'vfx', name: b.vfx, kind: 'vfx', category: 'VFX', desc: b.vfx })
  out.push({ key: 'music', name: L(`${region.name} müziği`, `${region.name} music`), kind: 'music', category: L('Müzik', 'Music'), desc: b.music })
  if (!sparse)
    out.push({
      key: 'creature',
      name: b.creature,
      kind: 'creature',
      category: L('Yaratık', 'Creature'),
      desc: L(`${b.label} bölgesinde yaşayan ${b.creature.toLowerCase()}`, `A ${b.creature.toLowerCase()} living in the ${b.label} region`)
    })
  if (faction) {
    out.push({
      key: 'banner',
      name: L(`${faction.name} sancağı`, `${faction.name} banner`),
      kind: 'icon',
      category: L('Fraksiyon', 'Faction'),
      desc: L(`${faction.name} amblemi / sancak ikonu. Renkler: ${faction.colors}. ${faction.style}`, `${faction.name} emblem / banner icon. Colors: ${faction.colors}. ${faction.style}`)
    })
    out.push({
      key: 'guard',
      name: L(`${faction.name} muhafızı`, `${faction.name} guard`),
      kind: 'character',
      category: L('Fraksiyon', 'Faction'),
      desc: L(
        `${faction.name} fraksiyonundan muhafız. ${faction.description} Renkler: ${faction.colors}. ${faction.style}`,
        `A guard from the ${faction.name} faction. ${faction.description} Colors: ${faction.colors}. ${faction.style}`
      )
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
  const hit = (Object.entries(BIOMES) as [BiomeType, BiomeDef][]).find(([k, b]) => b.label === label || k === label || BIOME_NAMES[k].includes(label ?? ''))
  return hit ? hit[0] : 'grassland'
}
