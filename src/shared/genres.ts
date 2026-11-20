// SPDX-License-Identifier: AGPL-3.0-only
// Tür başlangıç şablonları: üçüncü şahıs aksiyon, FPS, top-down, hayatta kalma, yarış. Bir şablon projeye uygulanınca
// yalnız boş olanı doldurur (sizin yazdıklarınız korunur): tasarım sütunları, mekanikler, çekirdek döngü, arayüz
// ekranları (ana menü, HUD, duraklatma, oyun sonu), başlangıç asset listesi, örnek eşya / düşman ve önerilen oynanış
// Blueprint'leri. Asset'ler aynı adlı varsa eklenmez; eşya / düşman aynı id'li varsa eklenmez.
import { circleLayout, normalizeDesign } from './design'
import { suggestPipeline } from './templates'
import type { AssetKind, AssetSpec, DesignGraph, DesignNodeType, EnemyBehavior, GameData, GameEnemy, GameItem, ItemType, Project, Rarity, UiScreen, UiWidget } from './types'

export type GenreId = 'tps' | 'fps' | 'topdown' | 'survival' | 'racing'

interface AssetSeed {
  name: string
  kind: AssetKind
  category: string
  description: string
  size?: string
  priority?: 'P0' | 'P1' | 'P2'
  triBudget?: number
}

export interface GenreTemplate {
  id: GenreId
  label: string
  hint: string
  /** Proje Kitabı "tür" alanı (boşsa) */
  genre: string
  pillars: string[]
  mechanics: { name: string; description: string }[]
  /** Çekirdek döngü: [etiket, tür, not] */
  loop: [string, DesignNodeType, string][]
  screens: UiScreen[]
  assets: AssetSeed[]
  items: GameItem[]
  enemies: GameEnemy[]
  /** Önerilen oynanış Blueprint'leri (Oyun Verisi → Oynanış şablonları) */
  gameplay: string[]
  /** Unreal tarafında oyuncu kurulumu için not (kamera, kontrol) */
  ueNote: string
}

const w = (type: UiWidget['type'], label: string, binding = ''): UiWidget => ({ type, label, binding })
const screen = (id: string, name: string, layer: UiScreen['layer'], purpose: string, when: string, widgets: UiWidget[], next: string[] = []): UiScreen => ({
  id,
  name,
  purpose,
  when,
  layer,
  widgets,
  next
})

function item(id: string, name: string, type: ItemType, description: string, o: Partial<GameItem> = {}): GameItem {
  return { id, name, type, rarity: 'common' as Rarity, description, value: 10, weight: 0.5, maxStack: type === 'weapon' || type === 'armor' ? 1 : 20, damage: 0, armor: 0, heal: 0, ...o }
}

function enemy(id: string, name: string, behavior: EnemyBehavior, description: string, o: Partial<GameEnemy> = {}): GameEnemy {
  return { id, name, description, region: '', level: 1, health: 100, damage: 10, speed: 300, xp: 20, behavior, drops: [], ...o }
}

/** Her türde ortak menü ekranları; HUD türe göre değişir */
function menus(hud: UiScreen, over: { name: string; widgets: UiWidget[] }): UiScreen[] {
  return [
    screen('scr_main', 'Ana Menü', 'menu', 'Oyunu başlatma ve ayarlar', 'açılışta', [w('button', 'Yeni Oyun'), w('button', 'Ayarlar'), w('button', 'Çıkış')], [hud.id, 'scr_settings']),
    screen('scr_settings', 'Ayarlar', 'popup', 'Ses, görüntü ve kontrol ayarları', 'ana menüden', [
      w('text', 'Ses', 'Settings.Volume'),
      w('text', 'Fare hassasiyeti', 'Settings.Sensitivity'),
      w('button', 'Geri')
    ]),
    { ...hud, next: ['scr_pause', 'scr_over'] },
    screen('scr_pause', 'Duraklatma', 'popup', 'Oyunu durdurup devam etme ya da menüye dönme', 'Esc / P', [w('button', 'Devam'), w('button', 'Ana menüye dön')], ['scr_main']),
    screen('scr_over', over.name, 'menu', 'Bölüm sonu özeti', 'ölünce ya da bitişte', [...over.widgets, w('button', 'Yeniden Başla'), w('button', 'Ana menüye dön')], ['scr_main'])
  ]
}

const COMMON_AUDIO: AssetSeed[] = [
  { name: 'Ana tema', kind: 'music', category: 'Müzik', description: 'Ana menü ve keşif için akılda kalan, döngüye uygun ana tema', priority: 'P1' },
  { name: 'Arayüz tıklama sesi', kind: 'sfx', category: 'Arayüz', description: 'Kısa, temiz menü düğmesi tıklama sesi', priority: 'P2' }
]

export const GENRES: GenreTemplate[] = [
  {
    id: 'tps',
    label: 'Üçüncü şahıs aksiyon',
    hint: 'Omuz üstü kamera, yakın dövüş ve kaçınma, düşman kampları',
    genre: 'Üçüncü şahıs aksiyon macera',
    pillars: ['Akıcı, tepkisi hızlı dövüş', 'Keşfetmeye değer bir dünya', 'Güçlenme hissi'],
    mechanics: [
      { name: 'Yakın dövüş', description: 'Hafif ve ağır saldırı, kombo; vuruşta kısa durma ve kamera sarsıntısı' },
      { name: 'Kaçınma', description: 'Yuvarlanma ile kısa dokunulmazlık; dayanıklılık harcar' },
      { name: 'Hedefe kilitlenme', description: 'En yakın düşmana kilitlenip etrafında dönme' },
      { name: 'İyileşme', description: 'Sınırlı sayıda iksirle can doldurma' },
      { name: 'Ganimet', description: 'Düşmanlar ve sandıklar eşya düşürür' }
    ],
    loop: [
      ['Keşfet', 'action', 'bölgede ilerle, gizli yolları bul'],
      ['Savaş', 'challenge', 'düşman grubuyla karşılaş'],
      ['Ganimet', 'reward', 'eşya ve deneyim topla'],
      ['Güçlen', 'progress', 'silahı ve yetenekleri geliştir']
    ],
    screens: menus(
      screen('scr_hud', 'Oyun HUD', 'hud', 'Savaş sırasında temel bilgiler', 'oyun sırasında', [
        w('bar', 'Can', 'Player.Health'),
        w('bar', 'Dayanıklılık', 'Player.Stamina'),
        w('icon', 'İksir', 'Player.Potions'),
        w('list', 'Görevler', 'Quests.Active')
      ]),
      {
        name: 'Öldün',
        widgets: [w('text', 'Öldün')]
      }
    ),
    assets: [
      { name: 'Kahraman', kind: 'character', category: 'Karakter', description: 'Oyuncu karakteri, hafif zırhlı savaşçı, okunaklı silüet, rig ve animasyona hazır', size: '1,80 m', priority: 'P0' },
      { name: 'Kılıç', kind: 'weapon', category: 'Silah', description: 'Tek elle kullanılan kılıç, kahramanın ana silahı', size: '1 m', priority: 'P0' },
      { name: 'Haydut', kind: 'character', category: 'Karakter', description: 'Yakın dövüşçü düşman, yıpranmış deri zırh', size: '1,75 m', priority: 'P0' },
      { name: 'Okçu haydut', kind: 'character', category: 'Karakter', description: 'Menzilli düşman, yay ve ok sadağı', size: '1,75 m', priority: 'P1' },
      { name: 'Sandık', kind: 'model', category: 'Prop', description: 'Ganimet sandığı, demir köşeli tahta', size: '1x0,6x0,6', priority: 'P1' },
      { name: 'Kamp çadırı', kind: 'model', category: 'Yapı', description: 'Haydut kampı çadırı', size: '4x4x3', priority: 'P1' },
      { name: 'Kayalık', kind: 'model', category: 'Kaya', description: 'Arazide kullanılacak orta boy kaya kümesi', size: '3x3x2', priority: 'P1' },
      { name: 'Çalı', kind: 'model', category: 'Bitki', description: 'Rüzgârda sallanan yoğun çalı', size: '1,5x1,5x1', priority: 'P2' },
      { name: 'Kılıç savurma sesi', kind: 'sfx', category: 'Dövüş', description: 'Havayı yaran kılıç savurma, üç varyasyon', priority: 'P0' },
      { name: 'Vuruş kıvılcımı', kind: 'vfx', category: 'Dövüş', description: 'Metal metale vuruşta kısa kıvılcım patlaması', priority: 'P1' },
      { name: 'Savaş müziği', kind: 'music', category: 'Müzik', description: 'Gergin, davullu savaş döngüsü', priority: 'P1' },
      ...COMMON_AUDIO
    ],
    items: [
      item('sword_iron', 'Demir Kılıç', 'weapon', 'Dengeli başlangıç kılıcı', { damage: 20, value: 50, weight: 3 }),
      item('potion_small', 'Küçük İksir', 'consumable', 'Biraz can doldurur', { heal: 30, value: 15, maxStack: 5 }),
      item('armor_leather', 'Deri Zırh', 'armor', 'Hafif koruma', { armor: 10, value: 60, weight: 6 }),
      item('coin', 'Altın', 'misc', 'Para birimi', { value: 1, weight: 0, maxStack: 999 })
    ],
    enemies: [
      enemy('bandit', 'Haydut', 'melee', 'Gruplar halinde saldıran yakın dövüşçü', { health: 80, damage: 12, speed: 350, drops: ['coin', 'potion_small'] }),
      enemy('bandit_archer', 'Okçu Haydut', 'ranged', 'Mesafeyi korur, ok atar', { health: 60, damage: 15, speed: 300, drops: ['coin'] }),
      enemy('bandit_chief', 'Haydut Reisi', 'boss', 'Kampın lideri, ağır saldırılar', { level: 5, health: 600, damage: 30, speed: 280, xp: 300, drops: ['sword_iron', 'coin'] })
    ],
    gameplay: ['BP_AF_EnemyBase', 'BP_AF_Pickup', 'BP_AF_Breakable', 'BP_AF_Door'],
    ueNote: 'Unreal’ın Third Person şablonundaki karakteri (BP_ThirdPersonCharacter) oyuncu olarak kullanın.'
  },
  {
    id: 'fps',
    label: 'FPS',
    hint: 'Birinci şahıs nişancı: silahlar, cephane, koridorlar',
    genre: 'Birinci şahıs nişancı',
    pillars: ['Silah hissi: tepme, ses ve isabet geri bildirimi', 'Sıkı seviye tasarımı', 'Taktik seçim'],
    mechanics: [
      { name: 'Nişan alma', description: 'Kalça ateşi ve nişangâh; nişanda yayılma azalır' },
      { name: 'Şarjör ve cephane', description: 'Şarjör değiştirme süresi; cephane sınırlı, haritada toplanır' },
      { name: 'Siper', description: 'Engellerin arkasından eğilerek ateş etme' },
      { name: 'Silah değiştirme', description: 'Birincil ve ikincil silah arasında hızlı geçiş' }
    ],
    loop: [
      ['İlerle', 'action', 'koridor ve odaları temizle'],
      ['Çatış', 'challenge', 'düşmanlarla siper alarak savaş'],
      ['Topla', 'reward', 'cephane, can ve yeni silah'],
      ['Sonraki bölge', 'progress', 'kapıyı aç, yeni alana geç']
    ],
    screens: menus(
      screen('scr_hud', 'Oyun HUD', 'hud', 'Çatışma sırasında silah ve can', 'oyun sırasında', [
        w('bar', 'Can', 'Player.Health'),
        w('bar', 'Zırh', 'Player.Armor'),
        w('text', 'Cephane', 'Weapon.Ammo'),
        w('text', 'Silah', 'Weapon.Name')
      ]),
      { name: 'Görev Başarısız', widgets: [w('text', 'Görev başarısız'), w('text', 'Öldürme', 'Stats.Kills')] }
    ),
    assets: [
      { name: 'Tüfek', kind: 'weapon', category: 'Silah', description: 'Birinci şahıs görünüm için ayrıntılı saldırı tüfeği, şarjörü ayrı parça', size: '0,9 m', priority: 'P0', triBudget: 20000 },
      { name: 'Tabanca', kind: 'weapon', category: 'Silah', description: 'Yan silah tabanca', size: '0,2 m', priority: 'P0' },
      { name: 'Asker', kind: 'character', category: 'Karakter', description: 'Düşman asker, taktik yelek ve kask', size: '1,80 m', priority: 'P0' },
      { name: 'Taret', kind: 'model', category: 'Prop', description: 'Sabit otomatik taret düşman', size: '1x1x1,2', priority: 'P2' },
      { name: 'Cephane kutusu', kind: 'model', category: 'Prop', description: 'Toplanabilir cephane kutusu', size: '0,4x0,25x0,2', priority: 'P0' },
      { name: 'Sağlık çantası', kind: 'model', category: 'Prop', description: 'Toplanabilir ilk yardım çantası', size: '0,4x0,3x0,15', priority: 'P0' },
      { name: 'Beton siper', kind: 'model', category: 'Yapı', description: 'Arkasına saklanılan beton blok', size: '2x0,5x1,1', priority: 'P1' },
      { name: 'Patlayan varil', kind: 'model', category: 'Prop', description: 'Vurulunca patlayan kırmızı varil', size: '0,6x0,6x0,9', priority: 'P1' },
      { name: 'Tüfek atış sesi', kind: 'sfx', category: 'Silah', description: 'Güçlü tüfek atışı, iç ve dış mekân varyasyonları', priority: 'P0' },
      { name: 'Şarjör değiştirme sesi', kind: 'sfx', category: 'Silah', description: 'Şarjör çıkarma, takma ve horoz çekme', priority: 'P1' },
      { name: 'Namlu alevi', kind: 'vfx', category: 'Silah', description: 'Kısa namlu alevi ve duman', priority: 'P0' },
      { name: 'Mermi izi', kind: 'vfx', category: 'Silah', description: 'Duvarda mermi çarpma tozu ve kıvılcım', priority: 'P1' },
      ...COMMON_AUDIO
    ],
    items: [
      item('rifle', 'Tüfek', 'weapon', 'Otomatik saldırı tüfeği', { damage: 18, value: 200, weight: 4 }),
      item('pistol', 'Tabanca', 'weapon', 'Yarı otomatik yan silah', { damage: 25, value: 80, weight: 1 }),
      item('ammo_rifle', 'Tüfek Mermisi', 'consumable', '30’luk şarjör', { value: 5, weight: 0.3, maxStack: 300 }),
      item('medkit', 'Sağlık Çantası', 'consumable', 'Canı büyük ölçüde doldurur', { heal: 60, value: 30, maxStack: 3 })
    ],
    enemies: [
      enemy('soldier', 'Asker', 'ranged', 'Siper alıp ateş eden düşman', { health: 100, damage: 12, speed: 380, drops: ['ammo_rifle'] }),
      enemy('heavy', 'Ağır Asker', 'ranged', 'Yavaş, dayanıklı, ağır silahlı', { level: 3, health: 300, damage: 20, speed: 220, xp: 80, drops: ['ammo_rifle', 'medkit'] })
    ],
    gameplay: ['BP_AF_EnemyBase', 'BP_AF_Pickup', 'BP_AF_Breakable', 'BP_AF_Door', 'BP_AF_DamageZone'],
    ueNote: 'Unreal’ın First Person şablonundaki karakteri (BP_FirstPersonCharacter) ve silah bileşenini kullanın.'
  },
  {
    id: 'topdown',
    label: 'Top-down',
    hint: 'Yukarıdan kamera, tıkla-yürü ya da çift çubuk, kalabalık düşman',
    genre: 'Yukarıdan bakışlı aksiyon RPG',
    pillars: ['Okunaklı sahne: her şey bir bakışta anlaşılır', 'Çok düşman, güçlü yetenekler', 'Kısa ve tekrar oynanabilir koşular'],
    mechanics: [
      { name: 'Tıkla ve yürü', description: 'Fareyle hedef seçip yürüme ve saldırma' },
      { name: 'Yetenekler', description: 'Bekleme süreli 3-4 yetenek; alan hasarı' },
      { name: 'Seviye atlama', description: 'Deneyimle seviye atlayıp yetenek puanı kazanma' },
      { name: 'Ganimet nadirliği', description: 'Renkle ayrılan nadirlik seviyeleri' }
    ],
    loop: [
      ['Zindana gir', 'action', 'rastgele odalardan geç'],
      ['Sürüyle savaş', 'challenge', 'kalabalık düşman dalgaları'],
      ['Ganimet', 'reward', 'nadir eşyalar ve altın'],
      ['Yetenek seç', 'decision', 'seviye atlayınca yetenek geliştir']
    ],
    screens: menus(
      screen('scr_hud', 'Oyun HUD', 'hud', 'Yetenekler ve kaynaklar', 'oyun sırasında', [
        w('bar', 'Can', 'Player.Health'),
        w('bar', 'Mana', 'Player.Mana'),
        w('bar', 'Deneyim', 'Player.XP'),
        w('icon', 'Yetenek 1', 'Skills.Slot1'),
        w('icon', 'Yetenek 2', 'Skills.Slot2'),
        w('text', 'Altın', 'Player.Gold')
      ]),
      { name: 'Koşu Bitti', widgets: [w('text', 'Koşu bitti'), w('text', 'Ulaşılan kat', 'Run.Floor')] }
    ),
    assets: [
      { name: 'Kahraman', kind: 'character', category: 'Karakter', description: 'Yukarıdan okunaklı büyücü-savaşçı, belirgin renkli pelerin', size: '1,80 m', priority: 'P0' },
      { name: 'İskelet', kind: 'character', category: 'Karakter', description: 'Sürü halinde gelen iskelet düşman', size: '1,70 m', priority: 'P0' },
      { name: 'Zindan duvar kiti', kind: 'model', category: 'Yapı', description: 'Modüler zindan duvarı, köşe ve kapı parçaları, 4 m ızgara', size: '4x0,5x4', priority: 'P0' },
      { name: 'Zindan zemini', kind: 'texture', category: 'Doku', description: 'Taş döşeme zemin, kesintisiz döşenebilir', priority: 'P0' },
      { name: 'Meşale', kind: 'model', category: 'Prop', description: 'Duvar meşalesi', size: '0,2x0,2x0,6', priority: 'P1' },
      { name: 'Hazine sandığı', kind: 'model', category: 'Prop', description: 'Altın süslemeli sandık', size: '1x0,6x0,6', priority: 'P1' },
      { name: 'Ateş topu', kind: 'vfx', category: 'Yetenek', description: 'Fırlatılan ateş topu ve çarpma patlaması', priority: 'P0' },
      { name: 'Seviye atlama efekti', kind: 'vfx', category: 'Yetenek', description: 'Karakterin etrafında yükselen altın ışık', priority: 'P2' },
      { name: 'Yetenek ikonları', kind: 'icon', category: 'Arayüz', description: 'Ateş topu, kalkan, atılma ve şifa yetenek ikonları', priority: 'P1' },
      { name: 'Zindan ambiyansı', kind: 'music', category: 'Müzik', description: 'Karanlık, yankılı zindan ambiyansı', priority: 'P1' },
      ...COMMON_AUDIO
    ],
    items: [
      item('staff_oak', 'Meşe Asa', 'weapon', 'Büyü gücünü artırır', { damage: 12, value: 40, weight: 2 }),
      item('ring_fire', 'Ateş Yüzüğü', 'armor', 'Ateş hasarını artırır', { rarity: 'rare', armor: 2, value: 250, weight: 0.1 }),
      item('potion_mana', 'Mana İksiri', 'consumable', 'Mana doldurur', { value: 15, maxStack: 10 }),
      item('gold', 'Altın', 'misc', 'Para birimi', { value: 1, weight: 0, maxStack: 9999 })
    ],
    enemies: [
      enemy('skeleton', 'İskelet', 'swarm', 'Sürüyle gelen zayıf düşman', { health: 40, damage: 6, speed: 320, xp: 5, drops: ['gold'] }),
      enemy('skeleton_mage', 'İskelet Büyücü', 'caster', 'Uzaktan büyü atar', { health: 60, damage: 14, speed: 260, xp: 15, drops: ['potion_mana'] }),
      enemy('lich', 'Lich', 'boss', 'Zindanın efendisi', { level: 10, health: 1500, damage: 40, speed: 250, xp: 1000, drops: ['ring_fire'] })
    ],
    gameplay: ['BP_AF_EnemyBase', 'BP_AF_Pickup', 'BP_AF_Breakable', 'BP_AF_DamageZone'],
    ueNote: 'Unreal’ın Top Down şablonundaki kamera ve tıkla-yürü kontrolcüsünü kullanın.'
  },
  {
    id: 'survival',
    label: 'Hayatta kalma',
    hint: 'Toplama, üretim, açlık / susuzluk, gece tehlikesi',
    genre: 'Açık dünya hayatta kalma',
    pillars: ['Kaynak baskısı: her karar bir şeyden vazgeçmek', 'Kendi sığınağını kurmanın tatmini', 'Gece ile gündüz arasındaki gerilim'],
    mechanics: [
      { name: 'Toplama', description: 'Ağaç kesme, taş kırma, bitki toplama' },
      { name: 'Üretim', description: 'Tariflerle alet, silah ve yapı parçası üretme' },
      { name: 'Açlık ve susuzluk', description: 'Zamanla azalır; sıfırda can kaybı' },
      { name: 'Gece döngüsü', description: 'Gece daha tehlikeli yaratıklar çıkar' },
      { name: 'Barınak', description: 'Duvar, kapı ve ateş yakarak güvenli alan kurma' }
    ],
    loop: [
      ['Topla', 'action', 'odun, taş, yiyecek'],
      ['Üret', 'progress', 'alet ve yapı parçası'],
      ['İnşa et', 'reward', 'barınağı genişlet'],
      ['Geceyi atlat', 'challenge', 'yaratıklara karşı savun'],
      ['Uzaklaş', 'decision', 'daha zengin ama tehlikeli bölgelere git']
    ],
    screens: menus(
      screen('scr_hud', 'Oyun HUD', 'hud', 'Hayati değerler ve hızlı erişim', 'oyun sırasında', [
        w('bar', 'Can', 'Player.Health'),
        w('bar', 'Açlık', 'Player.Hunger'),
        w('bar', 'Susuzluk', 'Player.Thirst'),
        w('bar', 'Dayanıklılık', 'Player.Stamina'),
        w('list', 'Hızlı erişim', 'Inventory.Hotbar'),
        w('text', 'Gün', 'World.Day')
      ]),
      { name: 'Hayatta Kalamadın', widgets: [w('text', 'Hayatta kalamadın'), w('text', 'Gün', 'World.Day')] }
    ),
    assets: [
      { name: 'Hayatta kalan', kind: 'character', category: 'Karakter', description: 'Sade giysili oyuncu karakteri, sırt çantası', size: '1,75 m', priority: 'P0' },
      { name: 'Kurt', kind: 'creature', category: 'Yaratık', description: 'Gece avlanan gri kurt', size: '1,4 m', priority: 'P0' },
      { name: 'Çam ağacı', kind: 'model', category: 'Ağaç', description: 'Kesilebilir çam ağacı, rüzgârda sallanır', size: '3x3x10', priority: 'P0' },
      { name: 'Taş yığını', kind: 'model', category: 'Kaya', description: 'Kırılıp taş veren kaya yığını', size: '2x2x1,2', priority: 'P0' },
      { name: 'Böğürtlen çalısı', kind: 'model', category: 'Bitki', description: 'Meyve toplanan çalı', size: '1x1x0,8', priority: 'P1' },
      { name: 'Taş balta', kind: 'weapon', category: 'Alet', description: 'İlkel taş balta', size: '0,6 m', priority: 'P0' },
      { name: 'Kamp ateşi', kind: 'model', category: 'Yapı', description: 'Taş çemberli kamp ateşi', size: '1,2x1,2x0,5', priority: 'P0' },
      { name: 'Ahşap duvar', kind: 'model', category: 'Yapı', description: 'Modüler ahşap barınak duvarı, 3 m', size: '3x0,3x3', priority: 'P1' },
      { name: 'Ateş ve duman', kind: 'vfx', category: 'Çevre', description: 'Kamp ateşi alevi ve yükselen duman', priority: 'P0' },
      { name: 'Orman ambiyansı', kind: 'sfx', category: 'Çevre', description: 'Gündüz kuş sesleri ve rüzgâr, döngü', priority: 'P1' },
      { name: 'Kurt uluması', kind: 'sfx', category: 'Yaratık', description: 'Uzaktan gece uluması', priority: 'P1' },
      ...COMMON_AUDIO
    ],
    items: [
      item('wood', 'Odun', 'material', 'Temel yapı malzemesi', { value: 1, weight: 1, maxStack: 50 }),
      item('stone', 'Taş', 'material', 'Alet ve yapı malzemesi', { value: 1, weight: 1.5, maxStack: 50 }),
      item('berries', 'Böğürtlen', 'consumable', 'Biraz açlık giderir', { heal: 5, value: 2, weight: 0.1, maxStack: 30 }),
      item('stone_axe', 'Taş Balta', 'weapon', 'Ağaç keser, savunmada iş görür', { damage: 10, value: 10, weight: 2 }),
      item('waterskin', 'Su Tulumu', 'consumable', 'Susuzluğu giderir', { value: 5, maxStack: 3 })
    ],
    enemies: [
      enemy('wolf', 'Kurt', 'melee', 'Gece sürüyle avlanır', { health: 70, damage: 12, speed: 500, xp: 15, drops: [] }),
      enemy('deer', 'Geyik', 'passive', 'Avlanabilir, kaçar', { health: 50, damage: 0, speed: 550, xp: 5, drops: [] })
    ],
    gameplay: ['BP_AF_Pickup', 'BP_AF_Breakable', 'BP_AF_EnemyBase', 'BP_AF_DamageZone'],
    ueNote: 'Unreal’ın Third Person şablonuyla başlayın; açık arazi için Evren → Arazi ve bölge dağıtımını kullanın.'
  },
  {
    id: 'racing',
    label: 'Yarış',
    hint: 'Araç rigi, pist, tur zamanı ve rakipler',
    genre: 'Arcade yarış',
    pillars: ['Hız hissi', 'Kolay öğrenilen, ustalaşması zor sürüş', 'Kıl payı bitişler'],
    mechanics: [
      { name: 'Sürüş', description: 'Gaz, fren, el freni ile drift' },
      { name: 'Nitro', description: 'Drift ve yakın geçişle dolan hız takviyesi' },
      { name: 'Tur zamanı', description: 'Kontrol noktaları ve en iyi tur kaydı' },
      { name: 'Araç geliştirme', description: 'Kazanılan parayla motor ve lastik yükseltme' }
    ],
    loop: [
      ['Yarış', 'challenge', 'rakiplere karşı turlar'],
      ['Ödül', 'reward', 'para ve sıralama'],
      ['Garaj', 'decision', 'aracı geliştir ya da yenisini al'],
      ['Yeni pist', 'progress', 'sonraki kupa']
    ],
    screens: menus(
      screen('scr_hud', 'Yarış HUD', 'hud', 'Hız, tur ve sıralama', 'yarış sırasında', [
        w('text', 'Hız', 'Vehicle.Speed'),
        w('bar', 'Nitro', 'Vehicle.Nitro'),
        w('text', 'Tur', 'Race.Lap'),
        w('text', 'Sıra', 'Race.Position'),
        w('text', 'Süre', 'Race.Time')
      ]),
      { name: 'Yarış Sonucu', widgets: [w('text', 'Sıralama', 'Race.Position'), w('text', 'En iyi tur', 'Race.BestLap'), w('button', 'Garaj')] }
    ),
    assets: [
      {
        name: 'Oyuncu aracı',
        kind: 'vehicle',
        category: 'Araç',
        description: 'Spor yarış arabası, tekerlekler ayrı parça, sürülebilir araç rigine hazır',
        size: '4,4x1,9x1,3',
        priority: 'P0',
        triBudget: 40000
      },
      { name: 'Rakip aracı', kind: 'vehicle', category: 'Araç', description: 'Farklı silüetli rakip yarış arabası', size: '4,5x1,9x1,3', priority: 'P1', triBudget: 30000 },
      { name: 'Pist bariyeri', kind: 'model', category: 'Pist', description: 'Kırmızı-beyaz beton pist bariyeri, modüler', size: '4x0,6x1', priority: 'P0' },
      { name: 'Lastik yığını', kind: 'model', category: 'Pist', description: 'Viraj kenarı lastik bariyeri', size: '1,2x1,2x1', priority: 'P1' },
      { name: 'Başlangıç kapısı', kind: 'model', category: 'Pist', description: 'Başlangıç-bitiş takı, ışıklı', size: '14x2x7', priority: 'P0' },
      { name: 'Asfalt', kind: 'texture', category: 'Doku', description: 'Yarış asfaltı, lastik izli, kesintisiz', priority: 'P0' },
      { name: 'Motor sesi', kind: 'sfx', category: 'Araç', description: 'Devirle değişen motor sesi döngüleri (rölanti, orta, yüksek)', priority: 'P0' },
      { name: 'Lastik sürtünme sesi', kind: 'sfx', category: 'Araç', description: 'Drift lastik bağırması', priority: 'P1' },
      { name: 'Egzoz alevi', kind: 'vfx', category: 'Araç', description: 'Nitro sırasında egzozdan çıkan mavi alev', priority: 'P1' },
      { name: 'Lastik dumanı', kind: 'vfx', category: 'Araç', description: 'Drift sırasında beyaz lastik dumanı', priority: 'P1' },
      { name: 'Yarış müziği', kind: 'music', category: 'Müzik', description: 'Enerjik elektronik yarış müziği', priority: 'P1' },
      ...COMMON_AUDIO.slice(1)
    ],
    items: [
      item('upgrade_engine', 'Motor Yükseltmesi', 'misc', 'Azami hızı artırır', { value: 500, weight: 0, maxStack: 3 }),
      item('upgrade_tires', 'Yarış Lastiği', 'misc', 'Yol tutuşu artırır', { value: 300, weight: 0, maxStack: 3 }),
      item('nitro', 'Nitro Tüpü', 'consumable', 'Nitro kapasitesi', { value: 100, weight: 0, maxStack: 5 })
    ],
    enemies: [],
    gameplay: ['BP_AF_Pickup', 'BP_AF_DamageZone'],
    ueNote: 'Oyuncu aracını “Sürülebilir araç” hattıyla (Chaos Vehicle rigi) üretin; Unreal’ın Vehicle şablonundaki kontrolcüyü kullanın.'
  }
]

export function genreById(id: string): GenreTemplate | undefined {
  return GENRES.find((g) => g.id === id)
}

export interface GenreApplyResult {
  project: Project
  added: { pillars: number; mechanics: number; loops: number; screens: number; assets: number; items: number; enemies: number }
}

function coreLoop(g: GenreTemplate): DesignGraph {
  const nodes = circleLayout(g.loop.map(([label, type, note], i) => ({ id: `n${i + 1}`, label, type, note, x: 0, y: 0 })))
  return {
    id: `loop_${g.id}_core`,
    name: 'Çekirdek döngü',
    scope: 'core',
    description: `${g.label}: dakika dakika tekrar eden ana döngü`,
    nodes,
    edges: nodes.map((n, i) => ({ id: `e${i + 1}`, from: n.id, to: nodes[(i + 1) % nodes.length].id, label: '' }))
  }
}

/** Şablonu uygular: boş alanları doldurur, eksik asset / eşya / düşmanı ekler; var olanlara dokunmaz */
export function applyGenre(p: Project, id: GenreId, now = Date.now()): GenreApplyResult {
  const g = genreById(id)
  if (!g) throw new Error(`Bilinmeyen tür şablonu: ${id}`)
  const d = normalizeDesign(p.design)
  const added = { pillars: 0, mechanics: 0, loops: 0, screens: 0, assets: 0, items: 0, enemies: 0 }
  if (!d.pillars.length) {
    d.pillars = [...g.pillars]
    added.pillars = g.pillars.length
  }
  if (!d.mechanics.length) {
    d.mechanics = g.mechanics.map((m) => ({ ...m }))
    added.mechanics = g.mechanics.length
  }
  if (!d.loops.length) {
    d.loops = [coreLoop(g)]
    added.loops = 1
  }
  if (!d.screens.length) {
    d.screens = structuredClone(g.screens)
    added.screens = g.screens.length
  }
  const names = new Set(p.assets.map((a) => a.name.toLocaleLowerCase('tr')))
  const assets: AssetSpec[] = [...p.assets]
  g.assets.forEach((s, i) => {
    if (names.has(s.name.toLocaleLowerCase('tr'))) return
    assets.push({
      id: `${g.id}_${now.toString(36)}_${i}`,
      name: s.name,
      kind: s.kind,
      category: s.category,
      subcategory: '',
      description: s.description,
      size: s.size ?? '',
      materials: '',
      variants: '',
      triBudget: s.triBudget ?? 0,
      budgetNote: '',
      priority: s.priority ?? 'P1',
      status: '',
      source: `Tür şablonu: ${g.label}`,
      extra: {},
      pipelineId: suggestPipeline(s)
    })
    added.assets++
  })
  const data: GameData = { items: [], enemies: [], quests: [], dialogue: [], ...p.gameData }
  const itemIds = new Set(data.items.map((x) => x.id))
  const newItems = g.items.filter((x) => !itemIds.has(x.id))
  const enemyIds = new Set(data.enemies.map((x) => x.id))
  const newEnemies = g.enemies.filter((x) => !enemyIds.has(x.id))
  added.items = newItems.length
  added.enemies = newEnemies.length
  const project: Project = {
    ...p,
    bible: { ...p.bible, genre: p.bible.genre.trim() ? p.bible.genre : g.genre },
    design: { ...d, updatedAt: now },
    assets,
    gameData:
      newItems.length || newEnemies.length ? { ...data, items: [...data.items, ...structuredClone(newItems)], enemies: [...data.enemies, ...structuredClone(newEnemies)], updatedAt: now } : p.gameData
  }
  return { project, added }
}
