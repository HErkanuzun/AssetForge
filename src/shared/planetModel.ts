// SPDX-License-Identifier: AGPL-3.0-only
// Gezegen üretici — model: arazi kalıpları, gezegen türleri (hazır tarifler), tarif doğrulama. Üretimin kendisi shared/planet.ts'te.
// Biyomun iklimdeki yeri 0-1 arasıdır ve karadaki sıralamaya göredir: temp 0 = karanın en soğuk yeri, 1 = en sıcak yeri;
// wet 0 = en kuru, 1 = en nemli. Böylece her tohumda her biyoma yer kalır.
import type { LiquidLook } from './mapRaster'
import type { BiomeType, PlanetBiome, PlanetForm, PlanetLiquid, PlanetRecipe, PlanetType } from './types'
import { L } from './i18n'

export interface PlanetFormInfo {
  label: string
  /** Evren'deki bölgenin biyomu (Unreal zemin katmanı bundan seçilir) */
  biome: BiomeType
  /** Haritadaki rengi (sRGB 0-255) */
  color: [number, number, number]
  /** Deniz tabanı kalıbı: yalnız denizde kullanılır */
  sea?: boolean
  help: string
}

export const PLANET_FORMS: Record<PlanetForm, PlanetFormInfo> = {
  meadow: { label: L('Çayır', 'Meadow', '草地'), biome: 'grassland', color: [138, 154, 90], help: L('Alçak, geniş, yumuşak tepeler', 'Low, wide, gentle hills', '低矮宽阔的平缓山丘') },
  swamp: {
    label: L('Bataklık', 'Swamp', '沼泽'),
    biome: 'swamp',
    color: [98, 102, 56],
    help: L('Deniz seviyesinde düzlük, sığ su gözleri', 'Flat land at sea level with shallow pools', '海平面上的平地，点缀着浅水池')
  },
  forest: { label: L('Orman', 'Forest', '森林'), biome: 'forest', color: [72, 108, 62], help: L('Dalgalı tepeler', 'Rolling hills', '起伏的山丘') },
  giantForest: {
    label: L('Dev orman', 'Giant forest', '巨型森林'),
    biome: 'jungle',
    color: [50, 84, 56],
    help: L('Derin çukurlar ve sırtlar: dev ağaçların altı', 'Deep hollows and ridges: the floor under giant trees', '深邃的凹地与山脊：巨树之下的地面')
  },
  terraces: {
    label: L('Basamaklı kayalık', 'Stepped rock', '阶梯岩地'),
    biome: 'mountain',
    color: [98, 92, 90],
    help: L('Bazalt basamaklar, düz raflar', 'Basalt steps with flat shelves', '玄武岩台阶与平坦的岩架')
  },
  canyons: { label: L('Kanyon', 'Canyons', '峡谷'), biome: 'desert', color: [172, 142, 100], help: L('Yüksek düzlüğü kesen derin yarıklar', 'Deep cuts through a high plateau', '切开高原的深邃裂谷') },
  badlands: {
    label: L('Yarık topraklar', 'Badlands', '恶地'),
    biome: 'ruins',
    color: [144, 112, 94],
    help: L('Sık, keskin sırtlar ve dar dereler', 'Dense sharp ridges and narrow gullies', '密集陡峭的山脊与狭窄的沟壑')
  },
  crystal: {
    label: L('Kristal vadi', 'Crystal valley', '水晶谷'),
    biome: 'scifi',
    color: [160, 116, 168],
    help: L('Alçak vadilerde yükselen ince kristal duvarlar', 'Thin crystal walls rising from low valleys', '从低洼山谷中拔起的纤薄晶壁')
  },
  dunes: {
    label: L('Kumullar', 'Dunes', '沙丘'),
    biome: 'desert',
    color: [202, 178, 138],
    help: L('Rüzgârın dizdiği uzun kum dalgaları', 'Long waves of sand lined up by the wind', '被风梳理成行的连绵沙浪')
  },
  saltFlats: {
    label: L('Tuz düzlüğü', 'Salt flats', '盐滩'),
    biome: 'coast',
    color: [224, 214, 194],
    help: L('Ufka kadar düz, birkaç yalnız tepe', 'Flat to the horizon with a few lone hills', '一望无际的平地，零星点缀着几座孤立小山')
  },
  pillars: {
    label: L('Taş sütunlar', 'Stone pillars', '石柱'),
    biome: 'mountain',
    color: [124, 128, 108],
    help: L('Düz tepeli, dik duvarlı yüzlerce sütun', 'Hundreds of steep pillars with flat tops', '数百根顶部平坦的陡峭石柱')
  },
  plates: {
    label: L('Yatık levhalar', 'Tilted plates', '倾斜岩板'),
    biome: 'mountain',
    color: [132, 116, 104],
    help: L('Bir yanı uçurum olan dev kaya levhaları', 'Huge rock slabs with a cliff on one side', '一侧是悬崖的巨大岩板')
  },
  peaks: { label: L('Kayalık dağlar', 'Rocky mountains', '岩石山脉'), biome: 'mountain', color: [136, 128, 120], help: L('Yüksek, sivri dağlar', 'High, sharp mountains', '高耸尖锐的山峦') },
  snowPeaks: {
    label: L('Karlı tepeler', 'Snowy peaks', '雪峰'),
    biome: 'snow',
    color: [202, 210, 220],
    help: L('En yüksek dağlar: zirve ve mağara için', 'The highest mountains: for summits and caves', '最高的山脉：适合作为山顶和洞穴地形')
  },
  iceField: {
    label: L('Buzul ovası', 'Glacier field', '冰川原'),
    biome: 'snow',
    color: [224, 236, 246],
    help: L('Yüksekte düz buz, derin çatlaklar', 'Flat ice high up, with deep crevasses', '高处的平坦冰面，布满深深的裂隙')
  },
  iceShell: { label: L('Buz kabuğu', 'Ice shell', '冰壳'), biome: 'snow', color: [184, 208, 224], help: L('Donmuş denizin çatlamış yüzü', 'The cracked face of a frozen sea', '冰封海面裂开的表面') },
  volcano: {
    label: L('Volkanlar', 'Volcanoes', '火山'),
    biome: 'volcanic',
    color: [92, 64, 58],
    help: L('Tepesi çukur, tek başına yükselen koniler', 'Lone cones with a crater on top', '顶部带有火山口的孤立锥体')
  },
  lava: {
    label: L('Kor tarlası', 'Ember field', '余烬原'),
    biome: 'volcanic',
    color: [112, 66, 52],
    help: L('Soğumuş kabuk sırtları, sıcak çatlaklar', 'Ridges of cooled crust, hot cracks', '冷却硬壳形成的山脊与炽热的裂隙')
  },
  craters: {
    label: L('Kraterler', 'Craters', '陨石坑'),
    biome: 'mountain',
    color: [146, 142, 138],
    help: L('Havasız dünyaların göktaşı izleri', 'Impact marks of airless worlds', '无大气世界上留下的撞击痕迹')
  },
  reef: {
    label: L('Resif', 'Reef', '珊瑚礁'),
    biome: 'coast',
    color: [96, 170, 160],
    sea: true,
    help: L('Sığ deniz, yüzeye yaklaşan sırtlar', 'Shallow sea with ridges close to the surface', '浅海，海脊贴近水面')
  },
  abyss: {
    label: L('Derin deniz', 'Deep sea', '深海'),
    biome: 'coast',
    color: [40, 78, 122],
    sea: true,
    help: L('Karanlık taban, uzun hendekler', 'A dark floor with long trenches', '幽暗的海底，分布着长长的海沟')
  }
}

export const PLANET_FORM_ORDER = Object.keys(PLANET_FORMS) as PlanetForm[]

/** Denizi, gölü ve nehri dolduran sıvılar; su, haritanın kendi renklerini kullanır */
export const PLANET_LIQUIDS: Record<PlanetLiquid, { label: string; look?: LiquidLook }> = {
  water: { label: L('Su', 'Water', '水') },
  ice: { label: L('Donmuş deniz', 'Frozen sea', '冻海'), look: { shallow: [196, 222, 232], deep: [112, 156, 186], edge: [240, 248, 252], shore: [214, 226, 234] } },
  lava: { label: L('Lav', 'Lava', '岩浆'), look: { shallow: [255, 176, 64], deep: [206, 62, 22], edge: [86, 40, 34], shore: [74, 54, 50] } },
  acid: { label: L('Asit', 'Acid', '酸液'), look: { shallow: [196, 214, 96], deep: [104, 140, 44], edge: [232, 238, 168], shore: [170, 164, 112] } },
  metal: { label: L('Sıvı metal', 'Liquid metal', '液态金属'), look: { shallow: [186, 190, 200], deep: [104, 108, 124], edge: [226, 228, 236], shore: [112, 104, 108] } },
  cloud: { label: L('Bulut denizi', 'Cloud sea', '云海'), look: { shallow: [216, 212, 226], deep: [158, 154, 188], edge: [238, 236, 244], shore: [150, 146, 152] } }
}

export const PLANET_LIQUID_ORDER = Object.keys(PLANET_LIQUIDS) as PlanetLiquid[]

/** Haritadaki sıvı rengi; su ise boş (haritanın kendi suyu) */
export const planetLiquid = (r: PlanetRecipe | undefined): LiquidLook | undefined => PLANET_LIQUIDS[r?.liquid ?? 'water'].look

type Preset = Omit<PlanetRecipe, 'type' | 'name' | 'seed' | 'biomes' | 'sea'> & {
  label: string
  help: string
  biomes: [PlanetForm, number, number][]
  sea?: PlanetForm
}

/** Hazır gezegen türleri: 12 km'lik dünya için; yükseklik boyuta göre ölçeklenir (peakFor) */
export const PLANET_TYPES: Record<PlanetType, Preset> = {
  living: {
    label: L('Canlı dünya', 'Living world', '生命世界'),
    help: L(
      'Her iklimden biraz: çayır, bataklık, dev orman, kanyon, karlı tepeler, buzul',
      'A bit of every climate: meadow, swamp, giant forest, canyons, snowy peaks, glacier',
      '每种气候都有一点：草地、沼泽、巨型森林、峡谷、雪峰、冰川'
    ),
    sizeM: 12000,
    peakM: 1300,
    depthM: 110,
    water: 0.28,
    sun: 'turning',
    sunX: 0.7,
    sunY: 0.7,
    warmth: 0,
    rivers: 8,
    erosion: 0.7,
    caves: 24,
    gravity: 1,
    dayMin: 40,
    hazard: '',
    biomes: [
      ['meadow', 0.58, 0.36],
      ['forest', 0.42, 0.5],
      ['swamp', 0.72, 0.85],
      ['giantForest', 0.5, 0.82],
      ['canyons', 0.88, 0.3],
      ['snowPeaks', 0.16, 0.66],
      ['iceField', 0.07, 0.22]
    ],
    sea: 'reef'
  },
  ocean: {
    label: L('Okyanus dünyası', 'Ocean world', '海洋世界'),
    help: L('Dağınık adalar, geniş deniz, resifler ve volkanik adalar', 'Scattered islands, a wide sea, reefs and volcanic islands', '零散的岛屿、辽阔的海洋、珊瑚礁与火山岛'),
    sizeM: 12000,
    peakM: 620,
    depthM: 260,
    water: 0.72,
    sun: 'turning',
    sunX: 0.5,
    sunY: 0.5,
    warmth: 0.2,
    rivers: 3,
    erosion: 0.6,
    caves: 12,
    gravity: 0.9,
    dayMin: 30,
    hazard: L('Gelgit ve fırtına', 'Tides and storms', '潮汐与风暴'),
    biomes: [
      ['meadow', 0.6, 0.3],
      ['giantForest', 0.6, 0.8],
      ['terraces', 0.2, 0.45],
      ['volcano', 0.9, 0.5]
    ],
    sea: 'abyss'
  },
  desert: {
    label: L('Çöl dünyası', 'Desert world', '沙漠世界'),
    help: L('Kumullar, tuz düzlükleri, kanyonlar; su yalnız derinde', 'Dunes, salt flats and canyons; water only deep below', '沙丘、盐滩与峡谷；水只存在于深处'),
    sizeM: 12000,
    peakM: 760,
    depthM: 0,
    water: 0,
    sun: 'turning',
    sunX: 0.5,
    sunY: 0.5,
    warmth: 0.3,
    rivers: 0,
    erosion: 0.35,
    caves: 16,
    gravity: 0.8,
    dayMin: 60,
    hazard: L('Susuzluk, sıcak gün, donduran gece', 'Thirst, hot days, freezing nights', '干渴、酷热的白昼、严寒的夜晚'),
    biomes: [
      ['dunes', 0.72, 0.3],
      ['saltFlats', 0.85, 0.75],
      ['canyons', 0.4, 0.62],
      ['badlands', 0.38, 0.2],
      ['peaks', 0.1, 0.5]
    ]
  },
  ice: {
    label: L('Buz dünyası', 'Ice world', '冰雪世界'),
    help: L('Donmuş deniz kabuğu, buz dağları, sıcak çatlaklar ve erime gölleri', 'A frozen sea shell, ice mountains, hot cracks and melt lakes', '冰封的海壳、冰山、炽热裂隙与融水湖'),
    sizeM: 12000,
    peakM: 980,
    depthM: 220,
    water: 0.24,
    liquid: 'ice',
    sun: 'fixed',
    sunX: 0.85,
    sunY: 0.5,
    warmth: -0.3,
    rivers: 4,
    erosion: 0.45,
    caves: 22,
    gravity: 0.7,
    dayMin: 0,
    hazard: L('Donma, kırılan buz, derinde basınç', 'Freezing, breaking ice, pressure in the deep', '严寒、冰层断裂、深水高压'),
    biomes: [
      ['iceShell', 0.5, 0.35],
      ['iceField', 0.14, 0.25],
      ['snowPeaks', 0.2, 0.75],
      ['lava', 0.92, 0.4],
      ['swamp', 0.78, 0.82]
    ],
    sea: 'abyss'
  },
  crystal: {
    label: L('Kristal dünya', 'Crystal world', '水晶世界'),
    help: L('Işığı kıran vadiler, cam kumullar, kor dağlar', 'Valleys that split the light, glass dunes, ember mountains', '折射光线的山谷、玻璃沙丘、余烬山脉'),
    sizeM: 12000,
    peakM: 900,
    depthM: 40,
    water: 0.03,
    sun: 'fixed',
    sunX: 0.5,
    sunY: 0.2,
    warmth: 0.1,
    rivers: 0,
    erosion: 0.25,
    caves: 26,
    gravity: 1,
    dayMin: 0,
    hazard: L('Radyasyon fırtınaları', 'Radiation storms', '辐射风暴'),
    biomes: [
      ['dunes', 0.74, 0.24],
      ['crystal', 0.52, 0.68],
      ['badlands', 0.6, 0.94],
      ['volcano', 0.94, 0.6],
      ['terraces', 0.16, 0.4]
    ]
  },
  volcanic: {
    label: L('Volkanik dünya', 'Volcanic world', '火山世界'),
    help: L('Koniler, kor tarlaları, kül düzlükleri', 'Cones, ember fields and ash plains', '火山锥、余烬原与火山灰平原'),
    sizeM: 12000,
    peakM: 1200,
    depthM: 60,
    water: 0.1,
    liquid: 'lava',
    sun: 'turning',
    sunX: 0.5,
    sunY: 0.5,
    warmth: 0.5,
    rivers: 0,
    erosion: 0.35,
    caves: 24,
    gravity: 1.1,
    dayMin: 24,
    hazard: L('Zehirli gaz, kül yağmuru, depremler', 'Toxic gas, ash rain, quakes', '有毒气体、火山灰雨、地震'),
    biomes: [
      ['volcano', 0.78, 0.35],
      ['lava', 0.88, 0.78],
      ['badlands', 0.42, 0.25],
      ['terraces', 0.3, 0.72],
      ['peaks', 0.08, 0.4]
    ]
  },
  barren: {
    label: L('Havasız ay', 'Airless moon', '无大气卫星'),
    help: L('Kraterler, sessiz düzlükler, gölgede buz', 'Craters, silent plains, ice in the shadows', '撞击坑、寂静的平原、阴影中的冰'),
    sizeM: 8000,
    peakM: 620,
    depthM: 0,
    water: 0,
    sun: 'turning',
    sunX: 0.5,
    sunY: 0.5,
    warmth: 0,
    rivers: 0,
    erosion: 0,
    caves: 10,
    gravity: 0.2,
    dayMin: 120,
    hazard: L('Hava yok, göktaşı yağmuru', 'No air, meteor showers', '无空气、流星雨'),
    biomes: [
      ['craters', 0.6, 0.5],
      ['saltFlats', 0.88, 0.5],
      ['peaks', 0.24, 0.8],
      ['iceField', 0.08, 0.25]
    ]
  },
  heavy: {
    label: L('Ağır dünya', 'Heavy world', '高重力世界'),
    help: L(
      'Yüksek çekim: yatık dev levhalar, taş sütunlar, kısa ve geniş dağlar',
      'High gravity: huge tilted plates, stone pillars, short and wide mountains',
      '高重力：巨大的倾斜岩板、石柱、矮而宽阔的山脉'
    ),
    sizeM: 12000,
    peakM: 520,
    depthM: 70,
    water: 0.12,
    sun: 'turning',
    sunX: 0.5,
    sunY: 0.5,
    warmth: 0,
    rivers: 5,
    erosion: 0.3,
    caves: 18,
    gravity: 1.8,
    dayMin: 50,
    hazard: L('Her düşüş ölümcül, yük yarıya iner', 'Every fall is deadly, half the carrying capacity', '任何一次坠落都致命，负重上限减半'),
    biomes: [
      ['plates', 0.5, 0.35],
      ['pillars', 0.7, 0.75],
      ['canyons', 0.86, 0.25],
      ['forest', 0.4, 0.82],
      ['terraces', 0.15, 0.4]
    ]
  }
}

export const PLANET_TYPE_ORDER = Object.keys(PLANET_TYPES) as PlanetType[]

export const PLANET_LIMITS = { sizeM: [1000, 32000], peakM: [40, 4000], depthM: [0, 2000], water: [0, 0.9], rivers: [0, 24], caves: [0, 60], gravity: [0.01, 10], dayMin: [0, 100000] } as const

/** Haritada en fazla bu kadar biyom */
export const MAX_PLANET_BIOMES = 12

/** Küçük haritada aynı dağ duvara döner: zirve, kenar uzunluğuyla birlikte alçalır (10 m'ye yuvarlı) */
export function peakFor(type: PlanetType, sizeM: number): number {
  const p = PLANET_TYPES[type]
  return Math.max(40, Math.round((p.peakM * Math.pow(Math.min(1.6, sizeM / p.sizeM), 0.65)) / 10) * 10)
}

export function planetRecipe(type: PlanetType, seed = 1, name = ''): PlanetRecipe {
  const { label, help: _help, biomes, sea, ...p } = PLANET_TYPES[type]
  return {
    type,
    name: name || label,
    seed,
    ...p,
    biomes: biomes.map(([form, temp, wet]) => ({ form, name: PLANET_FORMS[form].label, temp, wet })),
    ...(sea ? { sea: { form: sea, name: PLANET_FORMS[sea].label } } : {})
  }
}

const num = (v: unknown, [lo, hi]: readonly [number, number], d: number): number => {
  const n = Number(v)
  return v !== undefined && v !== null && v !== '' && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d
}
const text = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '')

/** Bozuk ya da eksik tarifi türün hazır değerleriyle tamamlar; tarif hiç yoksa null */
export function normalizePlanet(raw: unknown): PlanetRecipe | null {
  const r = raw as Partial<PlanetRecipe> | null
  if (!r || typeof r !== 'object' || !r.type || !(r.type in PLANET_TYPES)) return null
  const d = planetRecipe(r.type)
  const biomes: PlanetBiome[] = (Array.isArray(r.biomes) ? r.biomes : [])
    .filter((b) => b && typeof b === 'object' && b.form in PLANET_FORMS && !PLANET_FORMS[b.form].sea)
    .slice(0, MAX_PLANET_BIOMES)
    .map((b) => ({
      form: b.form,
      name: text(b.name, 120) || PLANET_FORMS[b.form].label,
      temp: num(b.temp, [0, 1], 0.5),
      wet: num(b.wet, [0, 1], 0.5),
      ...(Array.isArray(b.color) && b.color.length === 3 ? { color: b.color.map((c) => Math.round(num(c, [0, 255], 128))) as [number, number, number] } : {})
    }))
  const sea =
    r.sea && typeof r.sea === 'object' && r.sea.form in PLANET_FORMS && PLANET_FORMS[r.sea.form].sea ? { form: r.sea.form, name: text(r.sea.name, 120) || PLANET_FORMS[r.sea.form].label } : undefined
  const lim = PLANET_LIMITS
  return {
    type: r.type,
    name: text(r.name, 120) || d.name,
    seed: Math.round(num(r.seed, [0, 999999], 1)),
    sizeM: Math.round(num(r.sizeM, lim.sizeM, d.sizeM)),
    peakM: Math.round(num(r.peakM, lim.peakM, d.peakM)),
    depthM: Math.round(num(r.depthM, lim.depthM, d.depthM)),
    water: num(r.water, lim.water, d.water),
    sun: r.sun === 'fixed' || r.sun === 'turning' ? r.sun : d.sun,
    sunX: num(r.sunX, [0, 1], d.sunX),
    sunY: num(r.sunY, [0, 1], d.sunY),
    warmth: num(r.warmth, [-1, 1], d.warmth),
    rivers: Math.round(num(r.rivers, lim.rivers, d.rivers)),
    erosion: num(r.erosion, [0, 1], d.erosion),
    caves: Math.round(num(r.caves, lim.caves, d.caves)),
    gravity: num(r.gravity, lim.gravity, d.gravity),
    dayMin: num(r.dayMin, lim.dayMin, d.dayMin),
    hazard: text(r.hazard, 300),
    biomes: biomes.length ? biomes : d.biomes,
    ...(sea ? { sea } : {}),
    ...(r.liquid && r.liquid !== 'water' && r.liquid in PLANET_LIQUIDS ? { liquid: r.liquid } : {})
  }
}

/** Biyomun haritadaki rengi */
export const biomeColor = (b: Pick<PlanetBiome, 'form' | 'color'>): [number, number, number] => b.color ?? PLANET_FORMS[b.form].color

/** Karlı biyomu olmayan gezegenin zirvelerine kendiliğinden kar çizilmez */
export const planetSnow = (r: PlanetRecipe | undefined): boolean => !r || r.biomes.some((b) => PLANET_FORMS[b.form].biome === 'snow')
