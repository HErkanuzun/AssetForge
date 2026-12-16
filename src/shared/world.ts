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

/** Biyom adları: asset'lere yazılan etiket hangi dilde olursa olsun tanınsın */
const BIOME_NAMES: Record<BiomeType, [string, string, string]> = {
  desert: ['Çöl', 'Desert', '沙漠'],
  forest: ['Orman', 'Forest', '森林'],
  jungle: ['Tropik orman', 'Jungle', '热带丛林'],
  snow: ['Karlı tundra', 'Snowy tundra', '雪地苔原'],
  swamp: ['Bataklık', 'Swamp', '沼泽'],
  grassland: ['Bozkır / çayır', 'Steppe / meadow', '草原 / 草甸'],
  mountain: ['Dağ', 'Mountain', '山地'],
  coast: ['Sahil', 'Coast', '海岸'],
  volcanic: ['Volkanik', 'Volcanic', '火山地带'],
  cave: ['Mağara', 'Cave', '洞穴'],
  urban: ['Modern şehir', 'Modern city', '现代城市'],
  ruins: ['Antik harabe', 'Ancient ruins', '古代遗迹'],
  scifi: ['Bilimkurgu üssü', 'Sci-fi base', '科幻基地']
}

export const BIOMES: Record<BiomeType, BiomeDef> = {
  desert: {
    label: L(...BIOME_NAMES.desert),
    ground: ['Kum zemin', L('Çatlak kuru toprak', 'Cracked dry earth', '干裂的泥土'), L('Kumtaşı kaya yüzeyi', 'Sandstone rock face', '砂岩岩面')],
    rock: L('Rüzgârla aşınmış kumtaşı kaya', 'Wind-worn sandstone rock', '风蚀砂岩'),
    plants: [L('Kuru ölü ağaç', 'Dry dead tree', '干枯的树'), L('Kaktüs', 'Cactus', '仙人掌'), L('Kuru çalı', 'Dry shrub', '干枯的灌木')],
    props: ['Su testisi', L('Yarı gömülü sandık', 'Half-buried chest', '半埋的箱子'), L('Hayvan kafatası', 'Animal skull', '动物头骨'), L('Çadır', 'Tent', '帐篷')],
    arch: L('kerpiç evler', 'adobe houses', '土坯房'),
    ambience: L('sıcak çöl rüzgârı, uzakta kum savrulması', 'hot desert wind, sand blowing in the distance', '炎热的沙漠风，远处沙尘飞扬'),
    sfx: [L('Kum fırtınası uğultusu', 'Sandstorm roar', '沙尘暴呼啸'), L('Kumda ayak sesi', 'Footsteps on sand', '沙地上的脚步声')],
    vfx: L('Rüzgârla savrulan kum tozu', 'Wind-blown sand dust', '随风飞扬的沙尘'),
    music: L('Çöl keşif müziği, ud ve ney, geniş ve sıcak', 'Desert exploration music, oud and ney, wide and warm', '沙漠探索音乐，乌德琴与奈伊笛，辽阔而温暖'),
    creature: L('Çöl akrebi', 'Desert scorpion', '沙漠蝎子'),
    env: env(0.012, [1.0, 0.82, 0.62], 6000, false, 1.1)
  },
  forest: {
    label: L(...BIOME_NAMES.forest),
    ground: ['Yosunlu orman zemini', L('Toprak patika', 'Dirt path', '泥土小径'), L('Yaprak örtüsü', 'Leaf litter', '落叶层')],
    rock: 'Yosunlu granit kaya',
    plants: [L('Meşe ağacı', 'Oak tree', '橡树'), L('Çam ağacı', 'Pine tree', '松树'), L('Eğrelti otu çalısı', 'Fern bush', '蕨类灌丛')],
    props: [L('Devrilmiş kütük', 'Fallen log', '倒下的原木'), L('Mantar kümesi', 'Mushroom cluster', '蘑菇丛'), L('Odun yığını', 'Woodpile', '柴堆'), L('Ahşap tabela', 'Wooden sign', '木制标牌')],
    arch: L('ahşap kulübeler', 'wooden huts', '木屋'),
    ambience: L('kuş cıvıltıları, yaprak hışırtısı, hafif rüzgâr', 'birdsong, rustling leaves, a light breeze', '鸟鸣，树叶沙沙作响，微风轻拂'),
    sfx: [L('Dal çatırdaması', 'Twig snap', '树枝折断声'), L('Baykuş ötüşü', 'Owl hoot', '猫头鹰叫声')],
    vfx: L('Işık hüzmesinde uçuşan polen', 'Pollen drifting in a light shaft', '光束中飘浮的花粉'),
    music: L('Orman keşif müziği, yaylılar ve flüt, huzurlu', 'Forest exploration music, strings and flute, peaceful', '森林探索音乐，弦乐与长笛，宁静平和'),
    creature: 'Orman kurdu',
    env: env(0.03, [0.62, 0.74, 0.66], 5800, true, 1)
  },
  jungle: {
    label: L(...BIOME_NAMES.jungle),
    ground: [L('Islak çamurlu toprak', 'Wet muddy ground', '潮湿泥泞的地面'), L('Kökler arası zemin', 'Ground between roots', '树根之间的地面')],
    rock: L('Sarmaşık kaplı kaya', 'Vine-covered rock', '藤蔓覆盖的岩石'),
    plants: [L('Dev tropik ağaç', 'Giant jungle tree', '巨型丛林树'), L('Palmiye', 'Palm tree', '棕榈树'), L('Geniş yapraklı bitki', 'Broadleaf plant', '阔叶植物')],
    props: [L('Kırık totem', 'Broken totem', '破损的图腾'), L('Sarmaşıklı taş heykel', 'Vine-covered stone statue', '藤蔓覆盖的石像'), L('Dev çiçek', 'Giant flower', '巨型花朵')],
    arch: L('bambu ve saz kulübeler', 'bamboo and reed huts', '竹子和芦苇搭建的小屋'),
    ambience: L('böcek vızıltısı, uzak kuş çığlıkları, damlayan su', 'buzzing insects, distant bird cries, dripping water', '昆虫的嗡嗡声、远处鸟儿的啼鸣、滴水声'),
    sfx: [L('Maymun çığlığı', 'Monkey screech', '猴子尖叫声'), L('Tropik yağmur damlaları', 'Tropical raindrops', '热带雨滴声')],
    vfx: L('Ateş böcekleri', 'Fireflies', '萤火虫'),
    music: L('Tropik keşif müziği, tribal perküsyon, gizemli', 'Jungle exploration music, tribal percussion, mysterious', '丛林探索音乐，部落打击乐，神秘幽深'),
    creature: 'Jaguar',
    env: env(0.05, [0.55, 0.72, 0.5], 5600, true, 0.9)
  },
  snow: {
    label: L(...BIOME_NAMES.snow),
    ground: ['Taze kar', L('Buz yüzeyi', 'Ice surface', '冰面'), L('Karlı kaya zemini', 'Snowy rock ground', '积雪的岩石地面')],
    rock: L('Buz tutmuş kaya', 'Frozen rock', '结冰的岩石'),
    plants: [L('Karlı çam ağacı', 'Snowy pine tree', '积雪的松树'), L('Donmuş çalı', 'Frozen bush', '结冰的灌木')],
    props: [L('Kızak', 'Sled', '雪橇'), L('Buz sarkıtı kümesi', 'Icicle cluster', '冰柱丛'), L('Kürk kaplı sandık', 'Fur-covered chest', '裹着毛皮的箱子')],
    arch: L('taş ve kütük dağ evleri', 'stone and log mountain houses', '石块与原木建造的山间小屋'),
    ambience: L('soğuk rüzgâr uğultusu, kar çıtırtısı', 'howling cold wind, crunching snow', '寒风呼啸，积雪咯吱作响'),
    sfx: ['Karda ayak sesi', L('Buz çatlaması', 'Ice crack', '冰面开裂声')],
    vfx: L('Yağan kar taneleri', 'Falling snowflakes', '飘落的雪花'),
    music: L('Kuzey keşif müziği, koro ve çanlar, soğuk ve geniş', 'Northern exploration music, choir and bells, cold and wide', '北方探索音乐，合唱与钟声，清冷辽阔'),
    creature: L('Kutup ayısı', 'Polar bear', '北极熊'),
    env: env(0.04, [0.82, 0.88, 1.0], 7500, true, 1.2)
  },
  swamp: {
    label: L(...BIOME_NAMES.swamp),
    ground: [L('Çamurlu bataklık zemini', 'Muddy swamp ground', '泥泞的沼泽地面'), L('Durgun su yüzeyi', 'Still water surface', '平静的水面')],
    rock: L('Çamura gömülü kaya', 'Rock sunk in mud', '陷入泥中的岩石'),
    plants: [L('Çürümüş bataklık ağacı', 'Rotten swamp tree', '腐烂的沼泽树'), L('Saz ve kamış', 'Reeds and rushes', '芦苇与灯心草'), L('Asılı yosun', 'Hanging moss', '垂挂的苔藓')],
    props: [L('Çürük iskele', 'Rotten pier', '腐朽的码头'), L('Batık kayık', 'Sunken boat', '沉船'), L('Kemik yığını', 'Pile of bones', '骨堆')],
    arch: L('kazıklar üstünde kulübeler', 'huts on stilts', '高脚木屋'),
    ambience: L('kurbağa vıraklaması, sinek vızıltısı, kabarcıklar', 'croaking frogs, buzzing flies, bubbles', '蛙鸣阵阵，苍蝇嗡嗡，气泡翻涌'),
    sfx: [L('Çamurda ayak sesi', 'Footsteps in mud', '泥地里的脚步声'), L('Su kabarcığı patlaması', 'Bubble pop', '气泡破裂声')],
    vfx: L('Yerden yükselen bataklık sisi', 'Swamp mist rising from the ground', '从地面升起的沼泽雾气'),
    music: L('Bataklık gerilim müziği, düşük yaylılar, rahatsız edici', 'Swamp tension music, low strings, unsettling', '沼泽紧张氛围音乐，低音弦乐，令人不安'),
    creature: L('Bataklık sürüngeni', 'Swamp reptile', '沼泽爬行动物'),
    env: env(0.08, [0.45, 0.55, 0.38], 5200, true, 0.7)
  },
  grassland: {
    label: L(...BIOME_NAMES.grassland),
    ground: [L('Çimen zemin', 'Grass ground', '草地'), L('Toprak yol', 'Dirt road', '土路'), L('Çakıllı patika', 'Gravel path', '碎石小径')],
    rock: L('Yuvarlak çayır kayası', 'Round meadow boulder', '圆润的草甸巨石'),
    plants: [L('Tek başına geniş ağaç', 'Lone broad tree', '孤立的阔叶树'), L('Uzun çimen kümesi', 'Tall grass clump', '高草丛'), L('Kır çiçekleri', 'Wildflowers', '野花')],
    props: [L('Ahşap çit', 'Wooden fence', '木栅栏'), L('Saman balyası', 'Hay bale', '干草捆'), L('El arabası', 'Wheelbarrow', '独轮手推车'), 'Kuyu'],
    arch: L('taş temelli çiftlik evleri', 'farmhouses on stone foundations', '石基上的农舍'),
    ambience: L('çimen hışırtısı, uzakta kuşlar, açık rüzgâr', 'rustling grass, distant birds, open wind', '草丛沙沙作响，远处鸟鸣，旷野的风'),
    sfx: [L('Çimende ayak sesi', 'Footsteps on grass', '草地上的脚步声'), L('Rüzgârda çan', 'Wind chime', '风铃')],
    vfx: L('Uçuşan karahindiba tohumları', 'Drifting dandelion seeds', '飘散的蒲公英种子'),
    music: L('Açık alan keşif müziği, gitar ve keman, umutlu', 'Open field exploration music, guitar and fiddle, hopeful', '旷野探索音乐，吉他与小提琴，充满希望'),
    creature: 'Yaban domuzu',
    env: env(0.015, [0.7, 0.8, 0.95], 6200, true, 1)
  },
  mountain: {
    label: L(...BIOME_NAMES.mountain),
    ground: [L('Kayalık dağ yüzeyi', 'Rocky mountain face', '多岩的山壁'), L('Çakıl yamaç', 'Scree slope', '碎石坡'), L('Seyrek çimen', 'Sparse grass', '稀疏的草地')],
    rock: L('Keskin kenarlı dağ kayası', 'Sharp-edged mountain rock', '棱角分明的山岩'),
    plants: [L('Rüzgârla eğilmiş çam', 'Wind-bent pine', '迎风弯曲的松树'), L('Dağ çalısı', 'Mountain shrub', '山地灌木')],
    props: [L('Taş kule (cairn)', 'Cairn', '石堆'), L('Halat köprü parçası', 'Rope bridge section', '绳索桥组件'), L('Madenci arabası', 'Mine cart', '矿车')],
    arch: L('taş kale ve gözetleme kuleleri', 'stone fort and watchtowers', '石砌堡垒与瞭望塔'),
    ambience: L('yüksek rüzgâr, uzak kartal sesi', 'high wind, a distant eagle cry', '高处强风，远处鹰鸣'),
    sfx: [L('Kaya yuvarlanması', 'Rockfall', '落石声'), L('Çakılda ayak sesi', 'Footsteps on gravel', '砾石上的脚步声')],
    vfx: 'Zirveden savrulan kar',
    music: L('Dağ keşif müziği, boru ve davul, destansı', 'Mountain exploration music, horns and drums, epic', '山地探索音乐，号角与鼓声，史诗般恢宏'),
    creature: L('Dağ keçisi', 'Mountain goat', '山羊'),
    env: env(0.02, [0.75, 0.82, 0.95], 6500, true, 1.1)
  },
  coast: {
    label: L(...BIOME_NAMES.coast),
    ground: ['Islak kum', L('Çakıllı sahil', 'Pebble beach', '卵石滩'), 'Yosunlu kaya'],
    rock: L('Dalga aşındırmış sahil kayası', 'Wave-worn coastal rock', '海浪侵蚀的海岸岩石'),
    plants: ['Palmiye', L('Sahil otu', 'Beach grass', '海滩草')],
    props: [L('Balıkçı ağı', 'Fishing net', '渔网'), L('Kayık', 'Rowboat', '划艇'), L('Deniz kabukları', 'Seashells', '贝壳'), L('Fıçı', 'Barrel', '木桶')],
    arch: L('ahşap iskele ve liman evleri', 'wooden pier and harbor houses', '木制码头与港口房屋'),
    ambience: L('dalga sesi, martılar, rüzgâr', 'waves, seagulls, wind', '海浪声、海鸥鸣叫、风声'),
    sfx: [L('Dalga kırılması', 'Breaking wave', '海浪拍岸声'), L('Martı çığlığı', 'Seagull cry', '海鸥叫声')],
    vfx: L('Kayaya çarpan dalga köpüğü', 'Wave foam crashing on rocks', '拍打岩石的浪花'),
    music: L('Liman keşif müziği, akordeon ve gitar, neşeli', 'Harbor exploration music, accordion and guitar, cheerful', '港口探索音乐，手风琴与吉他，欢快明朗'),
    creature: L('Dev yengeç', 'Giant crab', '巨型螃蟹'),
    env: env(0.02, [0.72, 0.85, 0.98], 6300, true, 1.1)
  },
  volcanic: {
    label: L(...BIOME_NAMES.volcanic),
    ground: [L('Soğumuş lav kayası', 'Cooled lava rock', '冷却的熔岩'), L('Kül kaplı zemin', 'Ash-covered ground', '覆盖火山灰的地面'), L('Akan lav yüzeyi', 'Flowing lava surface', '流动的熔岩表面')],
    rock: L('Gözenekli bazalt kaya', 'Porous basalt rock', '多孔玄武岩'),
    plants: [L('Yanmış ağaç gövdesi', 'Burnt tree trunk', '烧焦的树干')],
    props: ['Obsidyen kristal', L('Kükürt bacası', 'Sulfur vent', '硫磺喷口'), 'Eriyik metal pota'],
    arch: L('siyah taş kale', 'black stone fortress', '黑石堡垒'),
    ambience: L('derin gürültü, lav fokurtusu, ateş çıtırtısı', 'deep rumble, bubbling lava, crackling fire', '低沉的轰鸣，熔岩翻涌，火焰噼啪作响'),
    sfx: [L('Lav fışkırması', 'Lava eruption', '熔岩喷发声'), L('Kaya patlaması', 'Rock burst', '岩石爆裂声')],
    vfx: L('Havada uçuşan köz ve kıvılcım', 'Embers and sparks in the air', '空中飘散的火星与余烬'),
    music: L('Volkanik savaş müziği, ağır davullar ve koro, tehditkâr', 'Volcanic battle music, heavy drums and choir, menacing', '火山战斗音乐，沉重的鼓声与合唱，充满威胁感'),
    creature: L('Ateş elementali', 'Fire elemental', '火元素'),
    env: env(0.06, [0.9, 0.45, 0.25], 3800, false, 0.8)
  },
  cave: {
    label: L(...BIOME_NAMES.cave),
    ground: [L('Nemli mağara taşı', 'Damp cave stone', '潮湿的洞穴岩石'), L('Çamurlu mağara zemini', 'Muddy cave floor', '泥泞的洞穴地面')],
    rock: L('Sarkıt ve dikit kayası', 'Stalactite and stalagmite rock', '钟乳石与石笋'),
    plants: [L('Parlayan mağara mantarı', 'Glowing cave mushroom', '发光的洞穴蘑菇')],
    props: [L('Kristal kümesi', 'Crystal cluster', '水晶簇'), L('Eski meşale', 'Old torch', '旧火把'), L('Madenci kazması', 'Miner’s pickaxe', '矿工的镐')],
    arch: L('kaya oyma geçitler', 'rock-cut passages', '岩壁开凿的通道'),
    ambience: L('damla sesleri, uzak yankılar, derin uğultu', 'dripping, distant echoes, a deep hum', '滴水声，远处的回声，低沉的嗡鸣'),
    sfx: [L('Su damlası yankısı', 'Echoing water drip', '滴水回声'), L('Yarasa kanat sesi', 'Bat wing flaps', '蝙蝠振翅声')],
    vfx: L('Havada süzülen toz zerreleri', 'Dust motes floating in the air', '空气中漂浮的尘埃'),
    music: L('Mağara gerilim müziği, ambient ve düşük tonlar, gizemli', 'Cave tension music, ambient and low tones, mysterious', '洞穴紧张氛围音乐，环境音与低沉音色，神秘幽深'),
    creature: L('Mağara örümceği', 'Cave spider', '洞穴蜘蛛'),
    env: env(0.1, [0.2, 0.25, 0.35], 4500, false, 0.3)
  },
  urban: {
    label: L(...BIOME_NAMES.urban),
    ground: ['Asfalt yol', L('Kaldırım taşı', 'Paving stone', '铺路石'), 'Beton zemin'],
    rock: L('Kırık beton blok', 'Broken concrete block', '破损的混凝土块'),
    plants: [L('Şehir ağacı', 'City tree', '城市树木'), L('Saksı bitkisi', 'Potted plant', '盆栽植物')],
    props: [L('Sokak lambası', 'Street lamp', '路灯'), L('Çöp konteyneri', 'Dumpster', '垃圾箱'), 'Bank', 'Trafik konisi'],
    arch: L('beton ve tuğla bina cepheleri', 'concrete and brick building facades', '混凝土与砖砌建筑立面'),
    ambience: L('şehir uğultusu, uzak trafik, korna', 'city hum, distant traffic, horns', '城市喧嚣，远处的车流，鸣笛声'),
    sfx: [L('Araba geçişi', 'Car pass-by', '汽车驶过'), L('Asfaltta ayak sesi', 'Footsteps on asphalt', '沥青路面上的脚步声')],
    vfx: L('Rögardan çıkan buhar', 'Steam from a manhole', '井盖冒出的蒸汽'),
    music: L('Şehir müziği, elektronik ve bas, gergin', 'City music, electronic and bass, tense', '城市音乐，电子与低音，紧张压抑'),
    creature: L('Sokak köpeği', 'Stray dog', '流浪狗'),
    env: env(0.02, [0.7, 0.75, 0.82], 6000, true, 1)
  },
  ruins: {
    label: L(...BIOME_NAMES.ruins),
    ground: [L('Çatlak taş döşeme', 'Cracked flagstones', '开裂的石板'), L('Otlarla kaplı taş', 'Overgrown stone', '杂草丛生的石头'), 'Toz ve moloz'],
    rock: L('Yıkık sütun parçası', 'Fallen column piece', '倒塌的柱子残段'),
    plants: [L('Taşı saran sarmaşık', 'Ivy wrapping the stone', '缠绕石头的常春藤'), L('Harabe ağacı', 'Ruins tree', '遗迹中的树')],
    props: [L('Kırık heykel', 'Broken statue', '残破的雕像'), L('Antik amfora', 'Ancient amphora', '古代双耳瓶'), L('Yazıtlı taş tablet', 'Inscribed stone tablet', '刻有铭文的石碑')],
    arch: L('antik taş sütunlar ve kemerler', 'ancient stone columns and arches', '古代石柱和拱门'),
    ambience: L('boş rüzgâr, taşlarda yankı, uzak kuşlar', 'empty wind, echoes on stone, distant birds', '空旷的风声，石壁间的回响，远处的鸟鸣'),
    sfx: [L('Taş kayması', 'Stone slide', '石块滑落声'), L('Gizemli fısıltı', 'Mysterious whisper', '神秘的耳语')],
    vfx: L('Antik rün parıltısı', 'Ancient rune glow', '古老符文的微光'),
    music: L('Harabe keşif müziği, arp ve koro, hüzünlü ve gizemli', 'Ruins exploration music, harp and choir, melancholic and mysterious', '遗迹探索音乐，竖琴与合唱，忧郁而神秘'),
    creature: L('Taş muhafız golem', 'Stone guardian golem', '石制守卫魔像'),
    env: env(0.025, [0.85, 0.8, 0.7], 5800, true, 1)
  },
  scifi: {
    label: L(...BIOME_NAMES.scifi),
    ground: ['Metal panel zemin', L('Izgaralı platform', 'Grated platform', '格栅平台'), L('Uzaylı toprak', 'Alien soil', '外星土壤')],
    rock: L('Uzaylı kristal kaya', 'Alien crystal rock', '外星水晶岩'),
    plants: [L('Biyolüminesan uzaylı bitki', 'Bioluminescent alien plant', '生物发光的外星植物')],
    props: ['Kargo konteyneri', L('Holografik terminal', 'Holographic terminal', '全息终端'), L('Yakıt tankı', 'Fuel tank', '燃料箱'), L('Kablo makarası', 'Cable reel', '电缆卷盘')],
    arch: L('modüler metal üs koridorları', 'modular metal base corridors', '模块化金属基地走廊'),
    ambience: L('havalandırma uğultusu, elektrik vızıltısı, bip sesleri', 'ventilation hum, electric buzz, beeps', '通风管道的嗡鸣，电流的嗡嗡声，电子提示音'),
    sfx: [L('Otomatik kapı açılması', 'Automatic door opening', '自动门开启声'), L('Metal zeminde ayak sesi', 'Footsteps on metal floor', '金属地板上的脚步声')],
    vfx: L('Elektrik kıvılcımı', 'Electric sparks', '电火花'),
    music: L('Bilimkurgu keşif müziği, synth pad ve arpej, soğuk', 'Sci-fi exploration music, synth pads and arpeggios, cold', '科幻探索音乐，合成器铺底与琶音，冷峻'),
    creature: L('Güvenlik dronu', 'Security drone', '安保无人机'),
    env: env(0.02, [0.6, 0.75, 1.0], 7000, false, 0.9)
  }
}

export const BIOME_OPTIONS = (Object.keys(BIOMES) as BiomeType[]).map((k) => ({ value: k, label: BIOMES[k].label }))

export const TIME_LABEL: Record<Region['time'], string> = {
  day: L('Gündüz', 'Day', '白天'),
  sunset: L('Gün batımı', 'Sunset', '日落'),
  night: L('Gece', 'Night', '夜间'),
  overcast: L('Kapalı hava', 'Overcast', '阴天')
}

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
    name: L(`${region.name} arazisi`, `${region.name} terrain`, `${region.name} 地形`),
    kind: 'model',
    category: L('Arazi', 'Terrain', '地形'),
    desc: L(
      `${b.label} arazisi: yükseklik haritası, Nanite arazi mesh'i, katman maskesi (çimen / kaya / kum / kar)`,
      `${b.label} terrain: heightmap, Nanite terrain mesh, layer mask (grass / rock / sand / snow)`,
      `${b.label}地形：高度图、Nanite 地形网格体、图层遮罩（草、岩石、沙、雪）`
    ),
    role: 'terrain',
    pipelineId: 'tpl_terrain'
  })
  b.ground.slice(0, sparse ? 2 : 3).forEach((g, i) =>
    out.push({
      key: `ground${i}`,
      name: g,
      kind: 'texture',
      category: L('Zemin', 'Ground', '地面'),
      desc: L(`Döşenebilir zemin dokusu: ${g.toLowerCase()}`, `Tileable ground texture: ${g.toLowerCase()}`, `可平铺的地面纹理：${g.toLowerCase()}`)
    })
  )
  for (const [i, size] of (sparse ? [L('büyük', 'large', '大型'), L('küçük', 'small', '小型')] : [L('büyük', 'large', '大型'), L('orta', 'medium', '中型'), L('küçük', 'small', '小型')]).entries())
    out.push({
      key: `rock${i}`,
      name: L(`${b.rock} (${size})`, `${b.rock} (${size})`, `${b.rock}（${size}）`),
      kind: 'model',
      category: L('Kaya', 'Rock', '岩石'),
      desc: L(`${size} boy ${b.rock.toLowerCase()}`, `${size} ${b.rock.toLowerCase()}`, `${size}${b.rock}`),
      variants: v
    })
  b.plants.slice(0, sparse ? 1 : b.plants.length).forEach((p, i) => out.push({ key: `plant${i}`, name: p, kind: 'model', category: L('Bitki', 'Foliage', '植被'), desc: p, variants: v }))
  b.props.slice(0, sparse ? 2 : b.props.length).forEach((p, i) => out.push({ key: `prop${i}`, name: p, kind: 'model', category: L('Dekor', 'Props', '道具'), desc: p }))
  const arch = region.architecture?.trim() || b.arch
  out.push({
    key: 'kit',
    name: L(`Modüler yapı kiti — ${arch}`, `Modular building kit — ${arch}`, `模块化建筑套件——${arch}`),
    kind: 'model',
    category: L('Yapı', 'Structure', '结构'),
    desc: L(
      `Izgaraya oturan modüler yapı parçaları (duvar, kapılı / pencereli duvar, zemin, sütun, merdiven): ${arch}`,
      `Grid-snapping modular building pieces (wall, wall with door / window, floor, pillar, stairs): ${arch}`,
      `可吸附网格的模块化建筑部件（墙、带门或窗的墙、地板、柱子、楼梯）：${arch}`
    ),
    role: 'modular_kit',
    pipelineId: 'tpl_modular_kit'
  })
  out.push({
    key: 'ambience',
    name: L(`${region.name} ambiyansı`, `${region.name} ambience`, `${region.name} 环境音`),
    kind: 'sfx',
    category: L('Ambiyans', 'Ambience', '环境音'),
    desc: L(`Döngülü ortam sesi: ${b.ambience}`, `Looping ambient sound: ${b.ambience}`, `循环环境音：${b.ambience}`),
    role: 'ambience_loop'
  })
  b.sfx.forEach((s, i) => out.push({ key: `sfx${i}`, name: s, kind: 'sfx', category: L('Ses', 'Audio', '音频'), desc: s }))
  out.push({ key: 'vfx', name: b.vfx, kind: 'vfx', category: 'VFX', desc: b.vfx })
  out.push({ key: 'music', name: L(`${region.name} müziği`, `${region.name} music`, `${region.name} 音乐`), kind: 'music', category: L('Müzik', 'Music', '音乐'), desc: b.music })
  if (!sparse)
    out.push({
      key: 'creature',
      name: b.creature,
      kind: 'creature',
      category: L('Yaratık', 'Creature', '生物'),
      desc: L(`${b.label} bölgesinde yaşayan ${b.creature.toLowerCase()}`, `A ${b.creature.toLowerCase()} living in the ${b.label} region`, `生活在${b.label}地区的${b.creature.toLowerCase()}`)
    })
  if (faction) {
    out.push({
      key: 'banner',
      name: L(`${faction.name} sancağı`, `${faction.name} banner`, `${faction.name} 旗帜`),
      kind: 'icon',
      category: L('Fraksiyon', 'Faction', '阵营'),
      desc: L(
        `${faction.name} amblemi / sancak ikonu. Renkler: ${faction.colors}. ${faction.style}`,
        `${faction.name} emblem / banner icon. Colors: ${faction.colors}. ${faction.style}`,
        `${faction.name} 徽章 / 旗帜图标。颜色：${faction.colors}。${faction.style}`
      )
    })
    out.push({
      key: 'guard',
      name: L(`${faction.name} muhafızı`, `${faction.name} guard`, `${faction.name} 守卫`),
      kind: 'character',
      category: L('Fraksiyon', 'Faction', '阵营'),
      desc: L(
        `${faction.name} fraksiyonundan muhafız. ${faction.description} Renkler: ${faction.colors}. ${faction.style}`,
        `A guard from the ${faction.name} faction. ${faction.description} Colors: ${faction.colors}. ${faction.style}`,
        `来自${faction.name}阵营的守卫。${faction.description}颜色：${faction.colors}。${faction.style}`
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
