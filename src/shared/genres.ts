// SPDX-License-Identifier: AGPL-3.0-only
// Tür başlangıç şablonları: üçüncü şahıs aksiyon, FPS, top-down, hayatta kalma, yarış. Bir şablon projeye uygulanınca
// yalnız boş olanı doldurur (sizin yazdıklarınız korunur): tasarım sütunları, mekanikler, çekirdek döngü, arayüz
// ekranları (ana menü, HUD, duraklatma, oyun sonu), başlangıç asset listesi, örnek eşya / düşman ve önerilen oynanış
// Blueprint'leri. Asset'ler aynı adlı varsa eklenmez; eşya / düşman aynı id'li varsa eklenmez.
import { circleLayout, normalizeDesign } from './design'
import { suggestPipeline } from './templates'
import type { AssetKind, AssetSpec, DesignGraph, DesignNodeType, EnemyBehavior, GameData, GameEnemy, GameItem, ItemType, Project, Rarity, UiScreen, UiWidget } from './types'
import { L } from './i18n'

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
    screen(
      'scr_main',
      L('Ana Menü', 'Main Menu'),
      'menu',
      L('Oyunu başlatma ve ayarlar', 'Start the game and settings'),
      L('açılışta', 'at startup'),
      [w('button', L('Yeni Oyun', 'New Game')), w('button', L('Ayarlar', 'Settings')), w('button', L('Çıkış', 'Quit'))],
      [hud.id, 'scr_settings']
    ),
    screen('scr_settings', 'Ayarlar', 'popup', L('Ses, görüntü ve kontrol ayarları', 'Audio, video and control settings'), L('ana menüden', 'from the main menu'), [
      w('text', L('Ses', 'Volume'), 'Settings.Volume'),
      w('text', L('Fare hassasiyeti', 'Mouse sensitivity'), 'Settings.Sensitivity'),
      w('button', L('Geri', 'Back'))
    ]),
    { ...hud, next: ['scr_pause', 'scr_over'] },
    screen(
      'scr_pause',
      'Duraklatma',
      'popup',
      L('Oyunu durdurup devam etme ya da menüye dönme', 'Pause and resume or return to the menu'),
      'Esc / P',
      [w('button', L('Devam', 'Continue')), w('button', L('Ana menüye dön', 'Back to main menu'))],
      ['scr_main']
    ),
    screen(
      'scr_over',
      over.name,
      'menu',
      L('Bölüm sonu özeti', 'End of level summary'),
      L('ölünce ya da bitişte', 'on death or at the end'),
      [...over.widgets, w('button', L('Yeniden Başla', 'Restart')), w('button', L('Ana menüye dön', 'Back to main menu'))],
      ['scr_main']
    )
  ]
}

const COMMON_AUDIO: AssetSeed[] = [
  {
    name: L('Ana tema', 'Main theme'),
    kind: 'music',
    category: L('Müzik', 'Music'),
    description: L('Ana menü ve keşif için akılda kalan, döngüye uygun ana tema', 'A memorable, loopable main theme for the main menu and exploration'),
    priority: 'P1'
  },
  {
    name: L('Arayüz tıklama sesi', 'UI click sound'),
    kind: 'sfx',
    category: L('Arayüz', 'UI'),
    description: L('Kısa, temiz menü düğmesi tıklama sesi', 'Short, clean menu button click'),
    priority: 'P2'
  }
]

export const GENRES: GenreTemplate[] = [
  {
    id: 'tps',
    label: L('Üçüncü şahıs aksiyon', 'Third-person action'),
    hint: L('Omuz üstü kamera, yakın dövüş ve kaçınma, düşman kampları', 'Over-the-shoulder camera, melee and dodging, enemy camps'),
    genre: L('Üçüncü şahıs aksiyon macera', 'Third-person action adventure'),
    pillars: [L('Akıcı, tepkisi hızlı dövüş', 'Fluid, responsive combat'), L('Keşfetmeye değer bir dünya', 'A world worth exploring'), L('Güçlenme hissi', 'A sense of growing stronger')],
    mechanics: [
      {
        name: L('Yakın dövüş', 'Melee'),
        description: L('Hafif ve ağır saldırı, kombo; vuruşta kısa durma ve kamera sarsıntısı', 'Light and heavy attacks, combos; hit stop and camera shake on impact')
      },
      { name: L('Kaçınma', 'Dodge'), description: L('Yuvarlanma ile kısa dokunulmazlık; dayanıklılık harcar', 'Brief invulnerability with a roll; costs stamina') },
      { name: L('Hedefe kilitlenme', 'Lock-on'), description: L('En yakın düşmana kilitlenip etrafında dönme', 'Lock onto the nearest enemy and circle it') },
      { name: L('İyileşme', 'Healing'), description: L('Sınırlı sayıda iksirle can doldurma', 'Restore health with a limited number of potions') },
      { name: L('Ganimet', 'Loot'), description: L('Düşmanlar ve sandıklar eşya düşürür', 'Enemies and chests drop items') }
    ],
    loop: [
      [L('Keşfet', 'Explore'), 'action', L('bölgede ilerle, gizli yolları bul', 'move through the area, find hidden paths')],
      [L('Savaş', 'Fight'), 'challenge', L('düşman grubuyla karşılaş', 'face a group of enemies')],
      ['Ganimet', 'reward', L('eşya ve deneyim topla', 'collect items and experience')],
      [L('Güçlen', 'Grow stronger'), 'progress', L('silahı ve yetenekleri geliştir', 'upgrade your weapon and skills')]
    ],
    screens: menus(
      screen('scr_hud', 'Oyun HUD', 'hud', L('Savaş sırasında temel bilgiler', 'Key info during combat'), L('oyun sırasında', 'during play'), [
        w('bar', L('Can', 'Health'), 'Player.Health'),
        w('bar', L('Dayanıklılık', 'Stamina'), 'Player.Stamina'),
        w('icon', L('İksir', 'Potion'), 'Player.Potions'),
        w('list', L('Görevler', 'Quests'), 'Quests.Active')
      ]),
      {
        name: L('Öldün', 'You Died'),
        widgets: [w('text', L('Öldün', 'You Died'))]
      }
    ),
    assets: [
      {
        name: L('Kahraman', 'Hero'),
        kind: 'character',
        category: L('Karakter', 'Character'),
        description: L(
          'Oyuncu karakteri, hafif zırhlı savaşçı, okunaklı silüet, rig ve animasyona hazır',
          'Player character, lightly armored warrior, readable silhouette, ready for rigging and animation'
        ),
        size: '1,80 m',
        priority: 'P0'
      },
      {
        name: L('Kılıç', 'Sword'),
        kind: 'weapon',
        category: L('Silah', 'Weapon'),
        description: L('Tek elle kullanılan kılıç, kahramanın ana silahı', 'One-handed sword, the hero’s main weapon'),
        size: '1 m',
        priority: 'P0'
      },
      {
        name: L('Haydut', 'Bandit'),
        kind: 'character',
        category: L('Karakter', 'Character'),
        description: L('Yakın dövüşçü düşman, yıpranmış deri zırh', 'Melee enemy, worn leather armor'),
        size: '1,75 m',
        priority: 'P0'
      },
      {
        name: L('Okçu haydut', 'Bandit archer'),
        kind: 'character',
        category: L('Karakter', 'Character'),
        description: L('Menzilli düşman, yay ve ok sadağı', 'Ranged enemy, bow and quiver'),
        size: '1,75 m',
        priority: 'P1'
      },
      { name: L('Sandık', 'Chest'), kind: 'model', category: 'Prop', description: L('Ganimet sandığı, demir köşeli tahta', 'Loot chest, wood with iron corners'), size: '1x0,6x0,6', priority: 'P1' },
      { name: L('Kamp çadırı', 'Camp tent'), kind: 'model', category: L('Yapı', 'Structure'), description: L('Haydut kampı çadırı', 'Bandit camp tent'), size: '4x4x3', priority: 'P1' },
      {
        name: L('Kayalık', 'Rock cluster'),
        kind: 'model',
        category: L('Kaya', 'Rock'),
        description: L('Arazide kullanılacak orta boy kaya kümesi', 'Medium rock cluster for the terrain'),
        size: '3x3x2',
        priority: 'P1'
      },
      {
        name: L('Çalı', 'Bush'),
        kind: 'model',
        category: L('Bitki', 'Foliage'),
        description: L('Rüzgârda sallanan yoğun çalı', 'Dense bush that sways in the wind'),
        size: '1,5x1,5x1',
        priority: 'P2'
      },
      {
        name: L('Kılıç savurma sesi', 'Sword swing sound'),
        kind: 'sfx',
        category: L('Dövüş', 'Combat'),
        description: L('Havayı yaran kılıç savurma, üç varyasyon', 'Sword swing cutting the air, three variations'),
        priority: 'P0'
      },
      {
        name: L('Vuruş kıvılcımı', 'Impact sparks'),
        kind: 'vfx',
        category: L('Dövüş', 'Combat'),
        description: L('Metal metale vuruşta kısa kıvılcım patlaması', 'Short burst of sparks on metal-on-metal hits'),
        priority: 'P1'
      },
      { name: L('Savaş müziği', 'Combat music'), kind: 'music', category: L('Müzik', 'Music'), description: L('Gergin, davullu savaş döngüsü', 'Tense, drum-driven combat loop'), priority: 'P1' },
      ...COMMON_AUDIO
    ],
    items: [
      item('sword_iron', L('Demir Kılıç', 'Iron Sword'), 'weapon', L('Dengeli başlangıç kılıcı', 'Balanced starter sword'), { damage: 20, value: 50, weight: 3 }),
      item('potion_small', L('Küçük İksir', 'Small Potion'), 'consumable', 'Biraz can doldurur', { heal: 30, value: 15, maxStack: 5 }),
      item('armor_leather', L('Deri Zırh', 'Leather Armor'), 'armor', 'Hafif koruma', { armor: 10, value: 60, weight: 6 }),
      item('coin', L('Altın', 'Gold'), 'misc', 'Para birimi', { value: 1, weight: 0, maxStack: 999 })
    ],
    enemies: [
      enemy('bandit', 'Haydut', 'melee', L('Gruplar halinde saldıran yakın dövüşçü', 'Melee fighter that attacks in groups'), { health: 80, damage: 12, speed: 350, drops: ['coin', 'potion_small'] }),
      enemy('bandit_archer', L('Okçu Haydut', 'Bandit Archer'), 'ranged', 'Mesafeyi korur, ok atar', { health: 60, damage: 15, speed: 300, drops: ['coin'] }),
      enemy('bandit_chief', 'Haydut Reisi', 'boss', L('Kampın lideri, ağır saldırılar', 'The camp leader, heavy attacks'), {
        level: 5,
        health: 600,
        damage: 30,
        speed: 280,
        xp: 300,
        drops: ['sword_iron', 'coin']
      })
    ],
    gameplay: ['BP_AF_EnemyBase', 'BP_AF_Pickup', 'BP_AF_Breakable', 'BP_AF_Door'],
    ueNote: L(
      'Unreal’ın Third Person şablonundaki karakteri (BP_ThirdPersonCharacter) oyuncu olarak kullanın.',
      'Use the character from Unreal’s Third Person template (BP_ThirdPersonCharacter) as the player.'
    )
  },
  {
    id: 'fps',
    label: 'FPS',
    hint: L('Birinci şahıs nişancı: silahlar, cephane, koridorlar', 'First-person shooter: guns, ammo, corridors'),
    genre: L('Birinci şahıs nişancı', 'First-person shooter'),
    pillars: ['Silah hissi: tepme, ses ve isabet geri bildirimi', L('Sıkı seviye tasarımı', 'Tight level design'), L('Taktik seçim', 'Tactical choices')],
    mechanics: [
      { name: L('Nişan alma', 'Aiming'), description: L('Kalça ateşi ve nişangâh; nişanda yayılma azalır', 'Hip fire and aim down sights; spread is lower when aiming') },
      {
        name: L('Şarjör ve cephane', 'Magazines and ammo'),
        description: L('Şarjör değiştirme süresi; cephane sınırlı, haritada toplanır', 'Reload time; ammo is limited and picked up around the map')
      },
      { name: L('Siper', 'Cover'), description: L('Engellerin arkasından eğilerek ateş etme', 'Lean out and shoot from behind obstacles') },
      { name: L('Silah değiştirme', 'Weapon switching'), description: L('Birincil ve ikincil silah arasında hızlı geçiş', 'Quick switch between primary and secondary weapons') }
    ],
    loop: [
      [L('İlerle', 'Advance'), 'action', L('koridor ve odaları temizle', 'clear corridors and rooms')],
      [L('Çatış', 'Firefight'), 'challenge', L('düşmanlarla siper alarak savaş', 'fight enemies from cover')],
      ['Topla', 'reward', 'cephane, can ve yeni silah'],
      [L('Sonraki bölge', 'Next area'), 'progress', L('kapıyı aç, yeni alana geç', 'open the door, move to a new area')]
    ],
    screens: menus(
      screen('scr_hud', 'Oyun HUD', 'hud', L('Çatışma sırasında silah ve can', 'Weapon and health during firefights'), L('oyun sırasında', 'during play'), [
        w('bar', L('Can', 'Health'), 'Player.Health'),
        w('bar', L('Zırh', 'Armor'), 'Player.Armor'),
        w('text', L('Cephane', 'Ammo'), 'Weapon.Ammo'),
        w('text', L('Silah', 'Weapon'), 'Weapon.Name')
      ]),
      { name: L('Görev Başarısız', 'Mission Failed'), widgets: [w('text', L('Görev başarısız', 'Mission failed')), w('text', L('Öldürme', 'Kills'), 'Stats.Kills')] }
    ),
    assets: [
      {
        name: L('Tüfek', 'Rifle'),
        kind: 'weapon',
        category: L('Silah', 'Weapon'),
        description: L('Birinci şahıs görünüm için ayrıntılı saldırı tüfeği, şarjörü ayrı parça', 'Detailed assault rifle for first-person view, magazine as a separate part'),
        size: '0,9 m',
        priority: 'P0',
        triBudget: 20000
      },
      { name: L('Tabanca', 'Pistol'), kind: 'weapon', category: L('Silah', 'Weapon'), description: L('Yan silah tabanca', 'Sidearm pistol'), size: '0,2 m', priority: 'P0' },
      {
        name: L('Asker', 'Soldier'),
        kind: 'character',
        category: L('Karakter', 'Character'),
        description: L('Düşman asker, taktik yelek ve kask', 'Enemy soldier, tactical vest and helmet'),
        size: '1,80 m',
        priority: 'P0'
      },
      { name: L('Taret', 'Turret'), kind: 'model', category: 'Prop', description: L('Sabit otomatik taret düşman', 'Stationary automatic turret enemy'), size: '1x1x1,2', priority: 'P2' },
      { name: L('Cephane kutusu', 'Ammo box'), kind: 'model', category: 'Prop', description: L('Toplanabilir cephane kutusu', 'Pickup ammo box'), size: '0,4x0,25x0,2', priority: 'P0' },
      { name: L('Sağlık çantası', 'Medkit'), kind: 'model', category: 'Prop', description: L('Toplanabilir ilk yardım çantası', 'Pickup first aid kit'), size: '0,4x0,3x0,15', priority: 'P0' },
      {
        name: L('Beton siper', 'Concrete cover'),
        kind: 'model',
        category: L('Yapı', 'Structure'),
        description: L('Arkasına saklanılan beton blok', 'Concrete block to hide behind'),
        size: '2x0,5x1,1',
        priority: 'P1'
      },
      {
        name: L('Patlayan varil', 'Explosive barrel'),
        kind: 'model',
        category: 'Prop',
        description: L('Vurulunca patlayan kırmızı varil', 'Red barrel that explodes when shot'),
        size: '0,6x0,6x0,9',
        priority: 'P1'
      },
      {
        name: L('Tüfek atış sesi', 'Rifle shot sound'),
        kind: 'sfx',
        category: L('Silah', 'Weapon'),
        description: L('Güçlü tüfek atışı, iç ve dış mekân varyasyonları', 'Powerful rifle shot, indoor and outdoor variations'),
        priority: 'P0'
      },
      {
        name: L('Şarjör değiştirme sesi', 'Reload sound'),
        kind: 'sfx',
        category: L('Silah', 'Weapon'),
        description: L('Şarjör çıkarma, takma ve horoz çekme', 'Magazine out, magazine in and charging handle'),
        priority: 'P1'
      },
      { name: L('Namlu alevi', 'Muzzle flash'), kind: 'vfx', category: L('Silah', 'Weapon'), description: L('Kısa namlu alevi ve duman', 'Short muzzle flash and smoke'), priority: 'P0' },
      {
        name: L('Mermi izi', 'Bullet impact'),
        kind: 'vfx',
        category: L('Silah', 'Weapon'),
        description: L('Duvarda mermi çarpma tozu ve kıvılcım', 'Bullet impact dust and sparks on walls'),
        priority: 'P1'
      },
      ...COMMON_AUDIO
    ],
    items: [
      item('rifle', L('Tüfek', 'Rifle'), 'weapon', L('Otomatik saldırı tüfeği', 'Automatic assault rifle'), { damage: 18, value: 200, weight: 4 }),
      item('pistol', 'Tabanca', 'weapon', L('Yarı otomatik yan silah', 'Semi-automatic sidearm'), { damage: 25, value: 80, weight: 1 }),
      item('ammo_rifle', L('Tüfek Mermisi', 'Rifle Ammo'), 'consumable', L('30’luk şarjör', '30-round magazine'), { value: 5, weight: 0.3, maxStack: 300 }),
      item('medkit', L('Sağlık Çantası', 'Medkit'), 'consumable', L('Canı büyük ölçüde doldurur', 'Restores most of your health'), { heal: 60, value: 30, maxStack: 3 })
    ],
    enemies: [
      enemy('soldier', 'Asker', 'ranged', L('Siper alıp ateş eden düşman', 'Enemy that takes cover and shoots'), { health: 100, damage: 12, speed: 380, drops: ['ammo_rifle'] }),
      enemy('heavy', L('Ağır Asker', 'Heavy Soldier'), 'ranged', L('Yavaş, dayanıklı, ağır silahlı', 'Slow, tough, heavily armed'), {
        level: 3,
        health: 300,
        damage: 20,
        speed: 220,
        xp: 80,
        drops: ['ammo_rifle', 'medkit']
      })
    ],
    gameplay: ['BP_AF_EnemyBase', 'BP_AF_Pickup', 'BP_AF_Breakable', 'BP_AF_Door', 'BP_AF_DamageZone'],
    ueNote: L(
      'Unreal’ın First Person şablonundaki karakteri (BP_FirstPersonCharacter) ve silah bileşenini kullanın.',
      'Use the character (BP_FirstPersonCharacter) and weapon component from Unreal’s First Person template.'
    )
  },
  {
    id: 'topdown',
    label: 'Top-down',
    hint: L('Yukarıdan kamera, tıkla-yürü ya da çift çubuk, kalabalık düşman', 'Top-down camera, click-to-move or twin-stick, crowds of enemies'),
    genre: L('Yukarıdan bakışlı aksiyon RPG', 'Top-down action RPG'),
    pillars: [
      L('Okunaklı sahne: her şey bir bakışta anlaşılır', 'A readable scene: everything is clear at a glance'),
      L('Çok düşman, güçlü yetenekler', 'Many enemies, powerful skills'),
      L('Kısa ve tekrar oynanabilir koşular', 'Short, replayable runs')
    ],
    mechanics: [
      { name: L('Tıkla ve yürü', 'Click to move'), description: L('Fareyle hedef seçip yürüme ve saldırma', 'Pick a target with the mouse to walk and attack') },
      { name: L('Yetenekler', 'Skills'), description: L('Bekleme süreli 3-4 yetenek; alan hasarı', '3-4 skills with cooldowns; area damage') },
      { name: L('Seviye atlama', 'Leveling up'), description: L('Deneyimle seviye atlayıp yetenek puanı kazanma', 'Level up with experience and earn skill points') },
      { name: L('Ganimet nadirliği', 'Loot rarity'), description: L('Renkle ayrılan nadirlik seviyeleri', 'Rarity tiers told apart by color') }
    ],
    loop: [
      ['Zindana gir', 'action', L('rastgele odalardan geç', 'go through random rooms')],
      [L('Sürüyle savaş', 'Fight the horde'), 'challenge', L('kalabalık düşman dalgaları', 'crowded enemy waves')],
      ['Ganimet', 'reward', L('nadir eşyalar ve altın', 'rare items and gold')],
      [L('Yetenek seç', 'Pick a skill'), 'decision', L('seviye atlayınca yetenek geliştir', 'upgrade a skill on level up')]
    ],
    screens: menus(
      screen('scr_hud', 'Oyun HUD', 'hud', 'Yetenekler ve kaynaklar', L('oyun sırasında', 'during play'), [
        w('bar', L('Can', 'Health'), 'Player.Health'),
        w('bar', 'Mana', 'Player.Mana'),
        w('bar', L('Deneyim', 'Experience'), 'Player.XP'),
        w('icon', L('Yetenek 1', 'Ability 1'), 'Skills.Slot1'),
        w('icon', L('Yetenek 2', 'Ability 2'), 'Skills.Slot2'),
        w('text', L('Altın', 'Gold'), 'Player.Gold')
      ]),
      { name: L('Koşu Bitti', 'Run Over'), widgets: [w('text', L('Koşu bitti', 'Run over')), w('text', L('Ulaşılan kat', 'Floor reached'), 'Run.Floor')] }
    ),
    assets: [
      {
        name: L('Kahraman', 'Hero'),
        kind: 'character',
        category: L('Karakter', 'Character'),
        description: L('Yukarıdan okunaklı büyücü-savaşçı, belirgin renkli pelerin', 'Battle mage readable from above, with a boldly colored cloak'),
        size: '1,80 m',
        priority: 'P0'
      },
      {
        name: L('İskelet', 'Skeleton'),
        kind: 'character',
        category: L('Karakter', 'Character'),
        description: L('Sürü halinde gelen iskelet düşman', 'Skeleton enemy that comes in hordes'),
        size: '1,70 m',
        priority: 'P0'
      },
      {
        name: L('Zindan duvar kiti', 'Dungeon wall kit'),
        kind: 'model',
        category: L('Yapı', 'Structure'),
        description: L('Modüler zindan duvarı, köşe ve kapı parçaları, 4 m ızgara', 'Modular dungeon wall, corner and door pieces, 4 m grid'),
        size: '4x0,5x4',
        priority: 'P0'
      },
      {
        name: L('Zindan zemini', 'Dungeon floor'),
        kind: 'texture',
        category: L('Doku', 'Texture'),
        description: L('Taş döşeme zemin, kesintisiz döşenebilir', 'Flagstone floor, seamlessly tileable'),
        priority: 'P0'
      },
      { name: L('Meşale', 'Torch'), kind: 'model', category: 'Prop', description: L('Duvar meşalesi', 'Wall torch'), size: '0,2x0,2x0,6', priority: 'P1' },
      { name: L('Hazine sandığı', 'Treasure chest'), kind: 'model', category: 'Prop', description: L('Altın süslemeli sandık', 'Chest with gold trim'), size: '1x0,6x0,6', priority: 'P1' },
      {
        name: L('Ateş topu', 'Fireball'),
        kind: 'vfx',
        category: L('Yetenek', 'Skill'),
        description: L('Fırlatılan ateş topu ve çarpma patlaması', 'Thrown fireball and impact explosion'),
        priority: 'P0'
      },
      {
        name: L('Seviye atlama efekti', 'Level up effect'),
        kind: 'vfx',
        category: L('Yetenek', 'Skill'),
        description: L('Karakterin etrafında yükselen altın ışık', 'Golden light rising around the character'),
        priority: 'P2'
      },
      {
        name: L('Yetenek ikonları', 'Skill icons'),
        kind: 'icon',
        category: L('Arayüz', 'UI'),
        description: L('Ateş topu, kalkan, atılma ve şifa yetenek ikonları', 'Fireball, shield, dash and heal skill icons'),
        priority: 'P1'
      },
      {
        name: L('Zindan ambiyansı', 'Dungeon ambience'),
        kind: 'music',
        category: L('Müzik', 'Music'),
        description: L('Karanlık, yankılı zindan ambiyansı', 'Dark, echoing dungeon ambience'),
        priority: 'P1'
      },
      ...COMMON_AUDIO
    ],
    items: [
      item('staff_oak', L('Meşe Asa', 'Oak Staff'), 'weapon', L('Büyü gücünü artırır', 'Increases spell power'), { damage: 12, value: 40, weight: 2 }),
      item('ring_fire', L('Ateş Yüzüğü', 'Ring of Fire'), 'armor', L('Ateş hasarını artırır', 'Increases fire damage'), { rarity: 'rare', armor: 2, value: 250, weight: 0.1 }),
      item('potion_mana', L('Mana İksiri', 'Mana Potion'), 'consumable', 'Mana doldurur', { value: 15, maxStack: 10 }),
      item('gold', L('Altın', 'Gold'), 'misc', 'Para birimi', { value: 1, weight: 0, maxStack: 9999 })
    ],
    enemies: [
      enemy('skeleton', L('İskelet', 'Skeleton'), 'swarm', L('Sürüyle gelen zayıf düşman', 'Weak enemy that comes in hordes'), { health: 40, damage: 6, speed: 320, xp: 5, drops: ['gold'] }),
      enemy('skeleton_mage', L('İskelet Büyücü', 'Skeleton Mage'), 'caster', L('Uzaktan büyü atar', 'Casts spells from afar'), { health: 60, damage: 14, speed: 260, xp: 15, drops: ['potion_mana'] }),
      enemy('lich', 'Lich', 'boss', L('Zindanın efendisi', 'Lord of the dungeon'), { level: 10, health: 1500, damage: 40, speed: 250, xp: 1000, drops: ['ring_fire'] })
    ],
    gameplay: ['BP_AF_EnemyBase', 'BP_AF_Pickup', 'BP_AF_Breakable', 'BP_AF_DamageZone'],
    ueNote: L('Unreal’ın Top Down şablonundaki kamera ve tıkla-yürü kontrolcüsünü kullanın.', 'Use the camera and click-to-move controller from Unreal’s Top Down template.')
  },
  {
    id: 'survival',
    label: L('Hayatta kalma', 'Survival'),
    hint: L('Toplama, üretim, açlık / susuzluk, gece tehlikesi', 'Gathering, crafting, hunger / thirst, danger at night'),
    genre: L('Açık dünya hayatta kalma', 'Open-world survival'),
    pillars: [
      L('Kaynak baskısı: her karar bir şeyden vazgeçmek', 'Resource pressure: every choice means giving something up'),
      L('Kendi sığınağını kurmanın tatmini', 'The satisfaction of building your own shelter'),
      L('Gece ile gündüz arasındaki gerilim', 'Tension between night and day')
    ],
    mechanics: [
      { name: L('Toplama', 'Gathering'), description: L('Ağaç kesme, taş kırma, bitki toplama', 'Chopping trees, breaking stone, gathering plants') },
      { name: L('Üretim', 'Crafting'), description: L('Tariflerle alet, silah ve yapı parçası üretme', 'Craft tools, weapons and building parts from recipes') },
      { name: L('Açlık ve susuzluk', 'Hunger and thirst'), description: L('Zamanla azalır; sıfırda can kaybı', 'Drops over time; health is lost at zero') },
      { name: L('Gece döngüsü', 'Night cycle'), description: L('Gece daha tehlikeli yaratıklar çıkar', 'More dangerous creatures come out at night') },
      { name: L('Barınak', 'Shelter'), description: L('Duvar, kapı ve ateş yakarak güvenli alan kurma', 'Build a safe area with walls, doors and a fire') }
    ],
    loop: [
      ['Topla', 'action', L('odun, taş, yiyecek', 'wood, stone, food')],
      [L('Üret', 'Craft'), 'progress', L('alet ve yapı parçası', 'tools and building parts')],
      [L('İnşa et', 'Build'), 'reward', L('barınağı genişlet', 'expand the shelter')],
      ['Geceyi atlat', 'challenge', L('yaratıklara karşı savun', 'defend against creatures')],
      [L('Uzaklaş', 'Venture out'), 'decision', L('daha zengin ama tehlikeli bölgelere git', 'go to richer but more dangerous areas')]
    ],
    screens: menus(
      screen('scr_hud', 'Oyun HUD', 'hud', L('Hayati değerler ve hızlı erişim', 'Vitals and quick access'), L('oyun sırasında', 'during play'), [
        w('bar', L('Can', 'Health'), 'Player.Health'),
        w('bar', L('Açlık', 'Hunger'), 'Player.Hunger'),
        w('bar', L('Susuzluk', 'Thirst'), 'Player.Thirst'),
        w('bar', L('Dayanıklılık', 'Stamina'), 'Player.Stamina'),
        w('list', L('Hızlı erişim', 'Quick access'), 'Inventory.Hotbar'),
        w('text', L('Gün', 'Day'), 'World.Day')
      ]),
      { name: L('Hayatta Kalamadın', 'You Did Not Survive'), widgets: [w('text', L('Hayatta kalamadın', 'You did not survive')), w('text', L('Gün', 'Day'), 'World.Day')] }
    ),
    assets: [
      {
        name: L('Hayatta kalan', 'Survivor'),
        kind: 'character',
        category: L('Karakter', 'Character'),
        description: L('Sade giysili oyuncu karakteri, sırt çantası', 'Plainly dressed player character with a backpack'),
        size: '1,75 m',
        priority: 'P0'
      },
      { name: L('Kurt', 'Wolf'), kind: 'creature', category: L('Yaratık', 'Creature'), description: L('Gece avlanan gri kurt', 'Gray wolf that hunts at night'), size: '1,4 m', priority: 'P0' },
      {
        name: L('Çam ağacı', 'Pine tree'),
        kind: 'model',
        category: L('Ağaç', 'Tree'),
        description: L('Kesilebilir çam ağacı, rüzgârda sallanır', 'Choppable pine tree that sways in the wind'),
        size: '3x3x10',
        priority: 'P0'
      },
      {
        name: L('Taş yığını', 'Stone pile'),
        kind: 'model',
        category: L('Kaya', 'Rock'),
        description: L('Kırılıp taş veren kaya yığını', 'Rock pile that breaks into stone'),
        size: '2x2x1,2',
        priority: 'P0'
      },
      {
        name: L('Böğürtlen çalısı', 'Blackberry bush'),
        kind: 'model',
        category: L('Bitki', 'Foliage'),
        description: L('Meyve toplanan çalı', 'Bush you pick berries from'),
        size: '1x1x0,8',
        priority: 'P1'
      },
      { name: L('Taş balta', 'Stone axe'), kind: 'weapon', category: L('Alet', 'Tool'), description: L('İlkel taş balta', 'Primitive stone axe'), size: '0,6 m', priority: 'P0' },
      {
        name: L('Kamp ateşi', 'Campfire'),
        kind: 'model',
        category: L('Yapı', 'Structure'),
        description: L('Taş çemberli kamp ateşi', 'Campfire with a stone ring'),
        size: '1,2x1,2x0,5',
        priority: 'P0'
      },
      {
        name: L('Ahşap duvar', 'Wooden wall'),
        kind: 'model',
        category: L('Yapı', 'Structure'),
        description: L('Modüler ahşap barınak duvarı, 3 m', 'Modular wooden shelter wall, 3 m'),
        size: '3x0,3x3',
        priority: 'P1'
      },
      {
        name: L('Ateş ve duman', 'Fire and smoke'),
        kind: 'vfx',
        category: L('Çevre', 'Environment'),
        description: L('Kamp ateşi alevi ve yükselen duman', 'Campfire flames and rising smoke'),
        priority: 'P0'
      },
      {
        name: L('Orman ambiyansı', 'Forest ambience'),
        kind: 'sfx',
        category: L('Çevre', 'Environment'),
        description: L('Gündüz kuş sesleri ve rüzgâr, döngü', 'Daytime birdsong and wind, loop'),
        priority: 'P1'
      },
      { name: L('Kurt uluması', 'Wolf howl'), kind: 'sfx', category: L('Yaratık', 'Creature'), description: L('Uzaktan gece uluması', 'Distant howl at night'), priority: 'P1' },
      ...COMMON_AUDIO
    ],
    items: [
      item('wood', 'Odun', 'material', L('Temel yapı malzemesi', 'Basic building material'), { value: 1, weight: 1, maxStack: 50 }),
      item('stone', L('Taş', 'Stone'), 'material', L('Alet ve yapı malzemesi', 'Tool and building material'), { value: 1, weight: 1.5, maxStack: 50 }),
      item('berries', L('Böğürtlen', 'Blackberry'), 'consumable', L('Biraz açlık giderir', 'Eases hunger a little'), { heal: 5, value: 2, weight: 0.1, maxStack: 30 }),
      item('stone_axe', L('Taş Balta', 'Stone Axe'), 'weapon', L('Ağaç keser, savunmada iş görür', 'Chops trees, handy for defense'), { damage: 10, value: 10, weight: 2 }),
      item('waterskin', 'Su Tulumu', 'consumable', L('Susuzluğu giderir', 'Quenches thirst'), { value: 5, maxStack: 3 })
    ],
    enemies: [
      enemy('wolf', 'Kurt', 'melee', L('Gece sürüyle avlanır', 'Hunts in packs at night'), { health: 70, damage: 12, speed: 500, xp: 15, drops: [] }),
      enemy('deer', 'Geyik', 'passive', L('Avlanabilir, kaçar', 'Huntable, runs away'), { health: 50, damage: 0, speed: 550, xp: 5, drops: [] })
    ],
    gameplay: ['BP_AF_Pickup', 'BP_AF_Breakable', 'BP_AF_EnemyBase', 'BP_AF_DamageZone'],
    ueNote: L(
      'Unreal’ın Third Person şablonuyla başlayın; açık arazi için Evren → Arazi ve bölge dağıtımını kullanın.',
      'Start with Unreal’s Third Person template; for open terrain use World → Terrain and region scattering.'
    )
  },
  {
    id: 'racing',
    label: L('Yarış', 'Racing'),
    hint: L('Araç rigi, pist, tur zamanı ve rakipler', 'Vehicle rig, track, lap times and rivals'),
    genre: L('Arcade yarış', 'Arcade racing'),
    pillars: [L('Hız hissi', 'A sense of speed'), L('Kolay öğrenilen, ustalaşması zor sürüş', 'Driving that is easy to learn and hard to master'), L('Kıl payı bitişler', 'Photo finishes')],
    mechanics: [
      { name: L('Sürüş', 'Driving'), description: L('Gaz, fren, el freni ile drift', 'Throttle, brake, drifting with the handbrake') },
      { name: 'Nitro', description: L('Drift ve yakın geçişle dolan hız takviyesi', 'Speed boost that fills up from drifting and near misses') },
      { name: L('Tur zamanı', 'Lap time'), description: L('Kontrol noktaları ve en iyi tur kaydı', 'Checkpoints and best lap record') },
      { name: L('Araç geliştirme', 'Vehicle upgrades'), description: L('Kazanılan parayla motor ve lastik yükseltme', 'Upgrade the engine and tires with earned money') }
    ],
    loop: [
      [L('Yarış', 'Racing'), 'challenge', L('rakiplere karşı turlar', 'laps against rivals')],
      [L('Ödül', 'Reward'), 'reward', L('para ve sıralama', 'money and ranking')],
      ['Garaj', 'decision', L('aracı geliştir ya da yenisini al', 'upgrade the car or buy a new one')],
      ['Yeni pist', 'progress', 'sonraki kupa']
    ],
    screens: menus(
      screen('scr_hud', L('Yarış HUD', 'Race HUD'), 'hud', L('Hız, tur ve sıralama', 'Speed, lap and position'), L('yarış sırasında', 'during a race'), [
        w('text', L('Hız', 'Speed'), 'Vehicle.Speed'),
        w('bar', 'Nitro', 'Vehicle.Nitro'),
        w('text', L('Tur', 'Lap'), 'Race.Lap'),
        w('text', L('Sıra', 'Position'), 'Race.Position'),
        w('text', L('Süre', 'Time'), 'Race.Time')
      ]),
      {
        name: L('Yarış Sonucu', 'Race Result'),
        widgets: [w('text', L('Sıralama', 'Standings'), 'Race.Position'), w('text', L('En iyi tur', 'Best lap'), 'Race.BestLap'), w('button', L('Garaj', 'Garage'))]
      }
    ),
    assets: [
      {
        name: L('Oyuncu aracı', 'Player car'),
        kind: 'vehicle',
        category: L('Araç', 'Vehicle'),
        description: L('Spor yarış arabası, tekerlekler ayrı parça, sürülebilir araç rigine hazır', 'Sports race car, wheels as separate parts, ready for a drivable vehicle rig'),
        size: '4,4x1,9x1,3',
        priority: 'P0',
        triBudget: 40000
      },
      {
        name: L('Rakip aracı', 'Rival car'),
        kind: 'vehicle',
        category: L('Araç', 'Vehicle'),
        description: L('Farklı silüetli rakip yarış arabası', 'Rival race car with a different silhouette'),
        size: '4,5x1,9x1,3',
        priority: 'P1',
        triBudget: 30000
      },
      {
        name: L('Pist bariyeri', 'Track barrier'),
        kind: 'model',
        category: L('Pist', 'Track'),
        description: L('Kırmızı-beyaz beton pist bariyeri, modüler', 'Red-and-white concrete track barrier, modular'),
        size: '4x0,6x1',
        priority: 'P0'
      },
      {
        name: L('Lastik yığını', 'Tire stack'),
        kind: 'model',
        category: L('Pist', 'Track'),
        description: L('Viraj kenarı lastik bariyeri', 'Tire barrier at the corner edge'),
        size: '1,2x1,2x1',
        priority: 'P1'
      },
      {
        name: L('Başlangıç kapısı', 'Start gate'),
        kind: 'model',
        category: L('Pist', 'Track'),
        description: L('Başlangıç-bitiş takı, ışıklı', 'Start-finish arch with lights'),
        size: '14x2x7',
        priority: 'P0'
      },
      {
        name: L('Asfalt', 'Asphalt'),
        kind: 'texture',
        category: L('Doku', 'Texture'),
        description: L('Yarış asfaltı, lastik izli, kesintisiz', 'Race asphalt with tire marks, seamless'),
        priority: 'P0'
      },
      {
        name: L('Motor sesi', 'Engine sound'),
        kind: 'sfx',
        category: L('Araç', 'Vehicle'),
        description: L('Devirle değişen motor sesi döngüleri (rölanti, orta, yüksek)', 'Engine sound loops that change with RPM (idle, mid, high)'),
        priority: 'P0'
      },
      { name: L('Lastik sürtünme sesi', 'Tire screech'), kind: 'sfx', category: L('Araç', 'Vehicle'), description: L('Drift lastik bağırması', 'Drift tire squeal'), priority: 'P1' },
      {
        name: L('Egzoz alevi', 'Exhaust flame'),
        kind: 'vfx',
        category: L('Araç', 'Vehicle'),
        description: L('Nitro sırasında egzozdan çıkan mavi alev', 'Blue flame from the exhaust during nitro'),
        priority: 'P1'
      },
      { name: L('Lastik dumanı', 'Tire smoke'), kind: 'vfx', category: L('Araç', 'Vehicle'), description: L('Drift sırasında beyaz lastik dumanı', 'White tire smoke while drifting'), priority: 'P1' },
      { name: L('Yarış müziği', 'Race music'), kind: 'music', category: L('Müzik', 'Music'), description: L('Enerjik elektronik yarış müziği', 'Energetic electronic race music'), priority: 'P1' },
      ...COMMON_AUDIO.slice(1)
    ],
    items: [
      item('upgrade_engine', L('Motor Yükseltmesi', 'Engine Upgrade'), 'misc', L('Azami hızı artırır', 'Increases top speed'), { value: 500, weight: 0, maxStack: 3 }),
      item('upgrade_tires', L('Yarış Lastiği', 'Racing Tires'), 'misc', L('Yol tutuşu artırır', 'Increases grip'), { value: 300, weight: 0, maxStack: 3 }),
      item('nitro', L('Nitro Tüpü', 'Nitro Tank'), 'consumable', 'Nitro kapasitesi', { value: 100, weight: 0, maxStack: 5 })
    ],
    enemies: [],
    gameplay: ['BP_AF_Pickup', 'BP_AF_DamageZone'],
    ueNote: L(
      'Oyuncu aracını “Sürülebilir araç” hattıyla (Chaos Vehicle rigi) üretin; Unreal’ın Vehicle şablonundaki kontrolcüyü kullanın.',
      'Generate the player car with the “Drivable vehicle” pipeline (Chaos Vehicle rig); use the controller from Unreal’s Vehicle template.'
    )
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
    name: L('Çekirdek döngü', 'Core loop'),
    scope: 'core',
    description: L(`${g.label}: dakika dakika tekrar eden ana döngü`, `${g.label}: the main loop that repeats minute to minute`),
    nodes,
    edges: nodes.map((n, i) => ({ id: `e${i + 1}`, from: n.id, to: nodes[(i + 1) % nodes.length].id, label: '' }))
  }
}

/** Şablonu uygular: boş alanları doldurur, eksik asset / eşya / düşmanı ekler; var olanlara dokunmaz */
export function applyGenre(p: Project, id: GenreId, now = Date.now()): GenreApplyResult {
  const g = genreById(id)
  if (!g) throw new Error(L(`Bilinmeyen tür şablonu: ${id}`, `Unknown genre template: ${id}`))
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
      source: L(`Tür şablonu: ${g.label}`, `Genre template: ${g.label}`),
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
