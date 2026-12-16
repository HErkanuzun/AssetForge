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
      L('Ana Menü', 'Main Menu', '主菜单'),
      'menu',
      L('Oyunu başlatma ve ayarlar', 'Start the game and settings', '开始游戏与设置'),
      L('açılışta', 'at startup', '启动时'),
      [w('button', L('Yeni Oyun', 'New Game', '新游戏')), w('button', L('Ayarlar', 'Settings', '设置')), w('button', L('Çıkış', 'Quit', '退出'))],
      [hud.id, 'scr_settings']
    ),
    screen('scr_settings', 'Ayarlar', 'popup', L('Ses, görüntü ve kontrol ayarları', 'Audio, video and control settings', '音频、视频和控制设置'), L('ana menüden', 'from the main menu', '从主菜单'), [
      w('text', L('Ses', 'Volume', '音量'), 'Settings.Volume'),
      w('text', L('Fare hassasiyeti', 'Mouse sensitivity', '鼠标灵敏度'), 'Settings.Sensitivity'),
      w('button', L('Geri', 'Back', '返回'))
    ]),
    { ...hud, next: ['scr_pause', 'scr_over'] },
    screen(
      'scr_pause',
      'Duraklatma',
      'popup',
      L('Oyunu durdurup devam etme ya da menüye dönme', 'Pause and resume or return to the menu', '暂停并继续游戏，或返回菜单'),
      'Esc / P',
      [w('button', L('Devam', 'Continue', '继续')), w('button', L('Ana menüye dön', 'Back to main menu', '返回主菜单'))],
      ['scr_main']
    ),
    screen(
      'scr_over',
      over.name,
      'menu',
      L('Bölüm sonu özeti', 'End of level summary', '关卡结束摘要'),
      L('ölünce ya da bitişte', 'on death or at the end', '死亡时或关卡结束时'),
      [...over.widgets, w('button', L('Yeniden Başla', 'Restart', '重新开始')), w('button', L('Ana menüye dön', 'Back to main menu', '返回主菜单'))],
      ['scr_main']
    )
  ]
}

const COMMON_AUDIO: AssetSeed[] = [
  {
    name: L('Ana tema', 'Main theme', '主题曲'),
    kind: 'music',
    category: L('Müzik', 'Music', '音乐'),
    description: L('Ana menü ve keşif için akılda kalan, döngüye uygun ana tema', 'A memorable, loopable main theme for the main menu and exploration', '主菜单与探索时令人难忘、可循环的主题音乐'),
    priority: 'P1'
  },
  {
    name: L('Arayüz tıklama sesi', 'UI click sound', '界面点击音效'),
    kind: 'sfx',
    category: L('Arayüz', 'UI'),
    description: L('Kısa, temiz menü düğmesi tıklama sesi', 'Short, clean menu button click', '短促、清脆的菜单按钮点击声'),
    priority: 'P2'
  }
]

export const GENRES: GenreTemplate[] = [
  {
    id: 'tps',
    label: L('Üçüncü şahıs aksiyon', 'Third-person action', '第三人称动作'),
    hint: L('Omuz üstü kamera, yakın dövüş ve kaçınma, düşman kampları', 'Over-the-shoulder camera, melee and dodging, enemy camps', '越肩相机、近战与闪避、敌方营地'),
    genre: L('Üçüncü şahıs aksiyon macera', 'Third-person action adventure', '第三人称动作冒险'),
    pillars: [
      L('Akıcı, tepkisi hızlı dövüş', 'Fluid, responsive combat', '流畅、响应迅捷的战斗'),
      L('Keşfetmeye değer bir dünya', 'A world worth exploring', '值得探索的世界'),
      L('Güçlenme hissi', 'A sense of growing stronger', '不断变强的感觉')
    ],
    mechanics: [
      {
        name: L('Yakın dövüş', 'Melee', '近战'),
        description: L(
          'Hafif ve ağır saldırı, kombo; vuruşta kısa durma ve kamera sarsıntısı',
          'Light and heavy attacks, combos; hit stop and camera shake on impact',
          '轻攻击与重攻击、连招；命中时有顿帧和镜头震动'
        )
      },
      {
        name: L('Kaçınma', 'Dodge', '闪避'),
        description: L('Yuvarlanma ile kısa dokunulmazlık; dayanıklılık harcar', 'Brief invulnerability with a roll; costs stamina', '翻滚时短暂无敌；消耗体力')
      },
      { name: L('Hedefe kilitlenme', 'Lock-on', '锁定'), description: L('En yakın düşmana kilitlenip etrafında dönme', 'Lock onto the nearest enemy and circle it', '锁定最近的敌人并绕其周旋') },
      { name: L('İyileşme', 'Healing', '治疗'), description: L('Sınırlı sayıda iksirle can doldurma', 'Restore health with a limited number of potions', '用数量有限的药水恢复生命') },
      { name: L('Ganimet', 'Loot', '战利品'), description: L('Düşmanlar ve sandıklar eşya düşürür', 'Enemies and chests drop items', '敌人和宝箱会掉落物品') }
    ],
    loop: [
      [L('Keşfet', 'Explore', '探索'), 'action', L('bölgede ilerle, gizli yolları bul', 'move through the area, find hidden paths', '穿越区域，寻找隐藏路径')],
      [L('Savaş', 'Fight', '战斗'), 'challenge', L('düşman grubuyla karşılaş', 'face a group of enemies', '遭遇一群敌人')],
      ['Ganimet', 'reward', L('eşya ve deneyim topla', 'collect items and experience', '收集物品和经验')],
      [L('Güçlen', 'Grow stronger', '变强'), 'progress', L('silahı ve yetenekleri geliştir', 'upgrade your weapon and skills', '升级你的武器和技能')]
    ],
    screens: menus(
      screen('scr_hud', 'Oyun HUD', 'hud', L('Savaş sırasında temel bilgiler', 'Key info during combat', '战斗中的关键信息'), L('oyun sırasında', 'during play', '游戏中'), [
        w('bar', L('Can', 'Health', '生命'), 'Player.Health'),
        w('bar', L('Dayanıklılık', 'Stamina', '体力'), 'Player.Stamina'),
        w('icon', L('İksir', 'Potion', '药水'), 'Player.Potions'),
        w('list', L('Görevler', 'Quests', '任务'), 'Quests.Active')
      ]),
      {
        name: L('Öldün', 'You Died', '你死了'),
        widgets: [w('text', L('Öldün', 'You Died', '你死了'))]
      }
    ),
    assets: [
      {
        name: L('Kahraman', 'Hero', '英雄'),
        kind: 'character',
        category: L('Karakter', 'Character', '角色'),
        description: L(
          'Oyuncu karakteri, hafif zırhlı savaşçı, okunaklı silüet, rig ve animasyona hazır',
          'Player character, lightly armored warrior, readable silhouette, ready for rigging and animation',
          '玩家角色，身着轻甲的战士，剪影清晰，可直接用于绑定和动画'
        ),
        size: '1,80 m',
        priority: 'P0'
      },
      {
        name: L('Kılıç', 'Sword', '剑'),
        kind: 'weapon',
        category: L('Silah', 'Weapon', '武器'),
        description: L('Tek elle kullanılan kılıç, kahramanın ana silahı', 'One-handed sword, the hero’s main weapon', '单手剑，英雄的主要武器'),
        size: '1 m',
        priority: 'P0'
      },
      {
        name: L('Haydut', 'Bandit', '强盗'),
        kind: 'character',
        category: L('Karakter', 'Character', '角色'),
        description: L('Yakın dövüşçü düşman, yıpranmış deri zırh', 'Melee enemy, worn leather armor', '近战敌人，身着破旧的皮甲'),
        size: '1,75 m',
        priority: 'P0'
      },
      {
        name: L('Okçu haydut', 'Bandit archer', '强盗弓箭手'),
        kind: 'character',
        category: L('Karakter', 'Character', '角色'),
        description: L('Menzilli düşman, yay ve ok sadağı', 'Ranged enemy, bow and quiver', '远程敌人，持弓与箭袋'),
        size: '1,75 m',
        priority: 'P1'
      },
      {
        name: L('Sandık', 'Chest', '宝箱'),
        kind: 'model',
        category: 'Prop',
        description: L('Ganimet sandığı, demir köşeli tahta', 'Loot chest, wood with iron corners', '战利品宝箱，木制箱体配铁制包角'),
        size: '1x0,6x0,6',
        priority: 'P1'
      },
      {
        name: L('Kamp çadırı', 'Camp tent', '营地帐篷'),
        kind: 'model',
        category: L('Yapı', 'Structure', '结构'),
        description: L('Haydut kampı çadırı', 'Bandit camp tent', '强盗营地帐篷'),
        size: '4x4x3',
        priority: 'P1'
      },
      {
        name: L('Kayalık', 'Rock cluster', '岩石群'),
        kind: 'model',
        category: L('Kaya', 'Rock', '岩石'),
        description: L('Arazide kullanılacak orta boy kaya kümesi', 'Medium rock cluster for the terrain', '用于地形的中型岩石群'),
        size: '3x3x2',
        priority: 'P1'
      },
      {
        name: L('Çalı', 'Bush', '灌木'),
        kind: 'model',
        category: L('Bitki', 'Foliage', '植被'),
        description: L('Rüzgârda sallanan yoğun çalı', 'Dense bush that sways in the wind', '随风摇曳的茂密灌木'),
        size: '1,5x1,5x1',
        priority: 'P2'
      },
      {
        name: L('Kılıç savurma sesi', 'Sword swing sound', '挥剑音效'),
        kind: 'sfx',
        category: L('Dövüş', 'Combat', '战斗'),
        description: L('Havayı yaran kılıç savurma, üç varyasyon', 'Sword swing cutting the air, three variations', '划破空气的挥剑声，3 个变体'),
        priority: 'P0'
      },
      {
        name: L('Vuruş kıvılcımı', 'Impact sparks', '撞击火花'),
        kind: 'vfx',
        category: L('Dövüş', 'Combat', '战斗'),
        description: L('Metal metale vuruşta kısa kıvılcım patlaması', 'Short burst of sparks on metal-on-metal hits', '金属与金属碰撞时短暂迸发的火花'),
        priority: 'P1'
      },
      {
        name: L('Savaş müziği', 'Combat music', '战斗音乐'),
        kind: 'music',
        category: L('Müzik', 'Music', '音乐'),
        description: L('Gergin, davullu savaş döngüsü', 'Tense, drum-driven combat loop', '紧张激烈、鼓点驱动的战斗循环音乐'),
        priority: 'P1'
      },
      ...COMMON_AUDIO
    ],
    items: [
      item('sword_iron', L('Demir Kılıç', 'Iron Sword', '铁剑'), 'weapon', L('Dengeli başlangıç kılıcı', 'Balanced starter sword', '属性均衡的初始剑'), { damage: 20, value: 50, weight: 3 }),
      item('potion_small', L('Küçük İksir', 'Small Potion', '小药水'), 'consumable', 'Biraz can doldurur', { heal: 30, value: 15, maxStack: 5 }),
      item('armor_leather', L('Deri Zırh', 'Leather Armor', '皮甲'), 'armor', 'Hafif koruma', { armor: 10, value: 60, weight: 6 }),
      item('coin', L('Altın', 'Gold', '金币'), 'misc', 'Para birimi', { value: 1, weight: 0, maxStack: 999 })
    ],
    enemies: [
      enemy('bandit', 'Haydut', 'melee', L('Gruplar halinde saldıran yakın dövüşçü', 'Melee fighter that attacks in groups', '成群攻击的近战敌人'), {
        health: 80,
        damage: 12,
        speed: 350,
        drops: ['coin', 'potion_small']
      }),
      enemy('bandit_archer', L('Okçu Haydut', 'Bandit Archer', '强盗弓箭手'), 'ranged', 'Mesafeyi korur, ok atar', { health: 60, damage: 15, speed: 300, drops: ['coin'] }),
      enemy('bandit_chief', 'Haydut Reisi', 'boss', L('Kampın lideri, ağır saldırılar', 'The camp leader, heavy attacks', '营地首领，擅长重攻击'), {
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
      'Use the character from Unreal’s Third Person template (BP_ThirdPersonCharacter) as the player.',
      '使用 Unreal 第三人称模板中的角色（BP_ThirdPersonCharacter）作为玩家角色。'
    )
  },
  {
    id: 'fps',
    label: 'FPS',
    hint: L('Birinci şahıs nişancı: silahlar, cephane, koridorlar', 'First-person shooter: guns, ammo, corridors', '第一人称射击：枪械、弹药、走廊'),
    genre: L('Birinci şahıs nişancı', 'First-person shooter', '第一人称射击'),
    pillars: ['Silah hissi: tepme, ses ve isabet geri bildirimi', L('Sıkı seviye tasarımı', 'Tight level design', '紧凑的关卡设计'), L('Taktik seçim', 'Tactical choices', '战术选择')],
    mechanics: [
      {
        name: L('Nişan alma', 'Aiming', '瞄准'),
        description: L('Kalça ateşi ve nişangâh; nişanda yayılma azalır', 'Hip fire and aim down sights; spread is lower when aiming', '腰射与开镜瞄准；瞄准时散布更小')
      },
      {
        name: L('Şarjör ve cephane', 'Magazines and ammo', '弹匣与弹药'),
        description: L('Şarjör değiştirme süresi; cephane sınırlı, haritada toplanır', 'Reload time; ammo is limited and picked up around the map', '换弹耗时；弹药有限，可在地图上拾取')
      },
      { name: L('Siper', 'Cover', '掩体'), description: L('Engellerin arkasından eğilerek ateş etme', 'Lean out and shoot from behind obstacles', '从障碍物后探身射击') },
      {
        name: L('Silah değiştirme', 'Weapon switching', '武器切换'),
        description: L('Birincil ve ikincil silah arasında hızlı geçiş', 'Quick switch between primary and secondary weapons', '在主武器和副武器之间快速切换')
      }
    ],
    loop: [
      [L('İlerle', 'Advance', '推进'), 'action', L('koridor ve odaları temizle', 'clear corridors and rooms', '清理走廊和房间')],
      [L('Çatış', 'Firefight', '交火'), 'challenge', L('düşmanlarla siper alarak savaş', 'fight enemies from cover', '利用掩体与敌人交战')],
      ['Topla', 'reward', 'cephane, can ve yeni silah'],
      [L('Sonraki bölge', 'Next area', '下一个区域'), 'progress', L('kapıyı aç, yeni alana geç', 'open the door, move to a new area', '打开门，前往新的区域')]
    ],
    screens: menus(
      screen('scr_hud', 'Oyun HUD', 'hud', L('Çatışma sırasında silah ve can', 'Weapon and health during firefights', '交火时的武器与生命'), L('oyun sırasında', 'during play', '游戏中'), [
        w('bar', L('Can', 'Health', '生命'), 'Player.Health'),
        w('bar', L('Zırh', 'Armor', '护甲'), 'Player.Armor'),
        w('text', L('Cephane', 'Ammo', '弹药'), 'Weapon.Ammo'),
        w('text', L('Silah', 'Weapon', '武器'), 'Weapon.Name')
      ]),
      { name: L('Görev Başarısız', 'Mission Failed', '任务失败'), widgets: [w('text', L('Görev başarısız', 'Mission failed', '任务失败')), w('text', L('Öldürme', 'Kills', '击杀'), 'Stats.Kills')] }
    ),
    assets: [
      {
        name: L('Tüfek', 'Rifle', '步枪'),
        kind: 'weapon',
        category: L('Silah', 'Weapon', '武器'),
        description: L(
          'Birinci şahıs görünüm için ayrıntılı saldırı tüfeği, şarjörü ayrı parça',
          'Detailed assault rifle for first-person view, magazine as a separate part',
          '用于第一人称视角的精细突击步枪，弹匣为独立部件'
        ),
        size: '0,9 m',
        priority: 'P0',
        triBudget: 20000
      },
      {
        name: L('Tabanca', 'Pistol', '手枪'),
        kind: 'weapon',
        category: L('Silah', 'Weapon', '武器'),
        description: L('Yan silah tabanca', 'Sidearm pistol', '副武器手枪'),
        size: '0,2 m',
        priority: 'P0'
      },
      {
        name: L('Asker', 'Soldier', '士兵'),
        kind: 'character',
        category: L('Karakter', 'Character', '角色'),
        description: L('Düşman asker, taktik yelek ve kask', 'Enemy soldier, tactical vest and helmet', '敌方士兵，配战术背心与头盔'),
        size: '1,80 m',
        priority: 'P0'
      },
      {
        name: L('Taret', 'Turret', '炮塔'),
        kind: 'model',
        category: 'Prop',
        description: L('Sabit otomatik taret düşman', 'Stationary automatic turret enemy', '固定式自动炮塔敌人'),
        size: '1x1x1,2',
        priority: 'P2'
      },
      {
        name: L('Cephane kutusu', 'Ammo box', '弹药箱'),
        kind: 'model',
        category: 'Prop',
        description: L('Toplanabilir cephane kutusu', 'Pickup ammo box', '可拾取的弹药箱'),
        size: '0,4x0,25x0,2',
        priority: 'P0'
      },
      {
        name: L('Sağlık çantası', 'Medkit', '医疗包'),
        kind: 'model',
        category: 'Prop',
        description: L('Toplanabilir ilk yardım çantası', 'Pickup first aid kit', '可拾取的急救箱'),
        size: '0,4x0,3x0,15',
        priority: 'P0'
      },
      {
        name: L('Beton siper', 'Concrete cover', '混凝土掩体'),
        kind: 'model',
        category: L('Yapı', 'Structure', '结构'),
        description: L('Arkasına saklanılan beton blok', 'Concrete block to hide behind', '可供藏身的混凝土块'),
        size: '2x0,5x1,1',
        priority: 'P1'
      },
      {
        name: L('Patlayan varil', 'Explosive barrel', '爆炸桶'),
        kind: 'model',
        category: 'Prop',
        description: L('Vurulunca patlayan kırmızı varil', 'Red barrel that explodes when shot', '中弹后爆炸的红色油桶'),
        size: '0,6x0,6x0,9',
        priority: 'P1'
      },
      {
        name: L('Tüfek atış sesi', 'Rifle shot sound', '步枪射击音效'),
        kind: 'sfx',
        category: L('Silah', 'Weapon', '武器'),
        description: L('Güçlü tüfek atışı, iç ve dış mekân varyasyonları', 'Powerful rifle shot, indoor and outdoor variations', '强劲的步枪射击声，含室内、室外变体'),
        priority: 'P0'
      },
      {
        name: L('Şarjör değiştirme sesi', 'Reload sound', '换弹音效'),
        kind: 'sfx',
        category: L('Silah', 'Weapon', '武器'),
        description: L('Şarjör çıkarma, takma ve horoz çekme', 'Magazine out, magazine in and charging handle', '卸下弹匣、装上弹匣与拉动枪栓'),
        priority: 'P1'
      },
      {
        name: L('Namlu alevi', 'Muzzle flash', '枪口火焰'),
        kind: 'vfx',
        category: L('Silah', 'Weapon', '武器'),
        description: L('Kısa namlu alevi ve duman', 'Short muzzle flash and smoke', '短暂的枪口火焰与烟雾'),
        priority: 'P0'
      },
      {
        name: L('Mermi izi', 'Bullet impact', '子弹命中特效'),
        kind: 'vfx',
        category: L('Silah', 'Weapon', '武器'),
        description: L('Duvarda mermi çarpma tozu ve kıvılcım', 'Bullet impact dust and sparks on walls', '子弹击中墙壁时的粉尘与火花'),
        priority: 'P1'
      },
      ...COMMON_AUDIO
    ],
    items: [
      item('rifle', L('Tüfek', 'Rifle', '步枪'), 'weapon', L('Otomatik saldırı tüfeği', 'Automatic assault rifle', '自动突击步枪'), { damage: 18, value: 200, weight: 4 }),
      item('pistol', 'Tabanca', 'weapon', L('Yarı otomatik yan silah', 'Semi-automatic sidearm', '半自动副武器'), { damage: 25, value: 80, weight: 1 }),
      item('ammo_rifle', L('Tüfek Mermisi', 'Rifle Ammo', '步枪弹药'), 'consumable', L('30’luk şarjör', '30-round magazine', '30 发弹匣'), { value: 5, weight: 0.3, maxStack: 300 }),
      item('medkit', L('Sağlık Çantası', 'Medkit', '医疗包'), 'consumable', L('Canı büyük ölçüde doldurur', 'Restores most of your health', '恢复大部分生命'), {
        heal: 60,
        value: 30,
        maxStack: 3
      })
    ],
    enemies: [
      enemy('soldier', 'Asker', 'ranged', L('Siper alıp ateş eden düşman', 'Enemy that takes cover and shoots', '会利用掩体射击的敌人'), {
        health: 100,
        damage: 12,
        speed: 380,
        drops: ['ammo_rifle']
      }),
      enemy('heavy', L('Ağır Asker', 'Heavy Soldier', '重装士兵'), 'ranged', L('Yavaş, dayanıklı, ağır silahlı', 'Slow, tough, heavily armed', '行动缓慢、防御坚固、全副武装'), {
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
      'Use the character (BP_FirstPersonCharacter) and weapon component from Unreal’s First Person template.',
      '使用 Unreal 第一人称模板中的角色（BP_FirstPersonCharacter）和武器组件。'
    )
  },
  {
    id: 'topdown',
    label: L('Top-down', 'Top-down', '俯视'),
    hint: L('Yukarıdan kamera, tıkla-yürü ya da çift çubuk, kalabalık düşman', 'Top-down camera, click-to-move or twin-stick, crowds of enemies', '俯视相机、点击移动或双摇杆、成群的敌人'),
    genre: L('Yukarıdan bakışlı aksiyon RPG', 'Top-down action RPG', '俯视动作 RPG'),
    pillars: [
      L('Okunaklı sahne: her şey bir bakışta anlaşılır', 'A readable scene: everything is clear at a glance', '画面清晰易读：一切一目了然'),
      L('Çok düşman, güçlü yetenekler', 'Many enemies, powerful skills', '大量敌人，强力技能'),
      L('Kısa ve tekrar oynanabilir koşular', 'Short, replayable runs', '短小、可反复游玩的单局')
    ],
    mechanics: [
      {
        name: L('Tıkla ve yürü', 'Click to move', '点击移动'),
        description: L('Fareyle hedef seçip yürüme ve saldırma', 'Pick a target with the mouse to walk and attack', '用鼠标选择目标，移动过去并攻击')
      },
      { name: L('Yetenekler', 'Skills', '技能'), description: L('Bekleme süreli 3-4 yetenek; alan hasarı', '3-4 skills with cooldowns; area damage', '3–4 个带冷却的技能；范围伤害') },
      {
        name: L('Seviye atlama', 'Leveling up', '升级'),
        description: L('Deneyimle seviye atlayıp yetenek puanı kazanma', 'Level up with experience and earn skill points', '通过经验升级并获得技能点')
      },
      { name: L('Ganimet nadirliği', 'Loot rarity', '战利品稀有度'), description: L('Renkle ayrılan nadirlik seviyeleri', 'Rarity tiers told apart by color', '通过颜色区分稀有度等级') }
    ],
    loop: [
      ['Zindana gir', 'action', L('rastgele odalardan geç', 'go through random rooms', '穿过随机的房间')],
      [L('Sürüyle savaş', 'Fight the horde', '与敌群战斗'), 'challenge', L('kalabalık düşman dalgaları', 'crowded enemy waves', '密集的敌人波次')],
      ['Ganimet', 'reward', L('nadir eşyalar ve altın', 'rare items and gold', '稀有物品与金币')],
      [L('Yetenek seç', 'Pick a skill', '选择技能'), 'decision', L('seviye atlayınca yetenek geliştir', 'upgrade a skill on level up', '升级时强化技能')]
    ],
    screens: menus(
      screen('scr_hud', 'Oyun HUD', 'hud', 'Yetenekler ve kaynaklar', L('oyun sırasında', 'during play', '游戏中'), [
        w('bar', L('Can', 'Health', '生命'), 'Player.Health'),
        w('bar', 'Mana', 'Player.Mana'),
        w('bar', L('Deneyim', 'Experience', '经验'), 'Player.XP'),
        w('icon', L('Yetenek 1', 'Ability 1', '技能 1'), 'Skills.Slot1'),
        w('icon', L('Yetenek 2', 'Ability 2', '技能 2'), 'Skills.Slot2'),
        w('text', L('Altın', 'Gold', '金币'), 'Player.Gold')
      ]),
      { name: L('Koşu Bitti', 'Run Over', '本局结束'), widgets: [w('text', L('Koşu bitti', 'Run over', '本局结束')), w('text', L('Ulaşılan kat', 'Floor reached', '到达层数'), 'Run.Floor')] }
    ),
    assets: [
      {
        name: L('Kahraman', 'Hero', '英雄'),
        kind: 'character',
        category: L('Karakter', 'Character', '角色'),
        description: L('Yukarıdan okunaklı büyücü-savaşçı, belirgin renkli pelerin', 'Battle mage readable from above, with a boldly colored cloak', '俯视下清晰可辨的战斗法师，斗篷色彩醒目'),
        size: '1,80 m',
        priority: 'P0'
      },
      {
        name: L('İskelet', 'Skeleton', '骷髅'),
        kind: 'character',
        category: L('Karakter', 'Character', '角色'),
        description: L('Sürü halinde gelen iskelet düşman', 'Skeleton enemy that comes in hordes', '成群涌来的骷髅敌人'),
        size: '1,70 m',
        priority: 'P0'
      },
      {
        name: L('Zindan duvar kiti', 'Dungeon wall kit', '地牢墙壁套件'),
        kind: 'model',
        category: L('Yapı', 'Structure', '结构'),
        description: L('Modüler zindan duvarı, köşe ve kapı parçaları, 4 m ızgara', 'Modular dungeon wall, corner and door pieces, 4 m grid', '模块化地牢墙、转角与门部件，4 米网格'),
        size: '4x0,5x4',
        priority: 'P0'
      },
      {
        name: L('Zindan zemini', 'Dungeon floor', '地牢地面'),
        kind: 'texture',
        category: L('Doku', 'Texture', '纹理'),
        description: L('Taş döşeme zemin, kesintisiz döşenebilir', 'Flagstone floor, seamlessly tileable', '石板地面，可无缝平铺'),
        priority: 'P0'
      },
      { name: L('Meşale', 'Torch', '火把'), kind: 'model', category: 'Prop', description: L('Duvar meşalesi', 'Wall torch', '壁挂火把'), size: '0,2x0,2x0,6', priority: 'P1' },
      {
        name: L('Hazine sandığı', 'Treasure chest', '宝箱'),
        kind: 'model',
        category: 'Prop',
        description: L('Altın süslemeli sandık', 'Chest with gold trim', '带金色饰边的宝箱'),
        size: '1x0,6x0,6',
        priority: 'P1'
      },
      {
        name: L('Ateş topu', 'Fireball', '火球'),
        kind: 'vfx',
        category: L('Yetenek', 'Skill', '技能'),
        description: L('Fırlatılan ateş topu ve çarpma patlaması', 'Thrown fireball and impact explosion', '投掷的火球与命中爆炸'),
        priority: 'P0'
      },
      {
        name: L('Seviye atlama efekti', 'Level up effect', '升级特效'),
        kind: 'vfx',
        category: L('Yetenek', 'Skill', '技能'),
        description: L('Karakterin etrafında yükselen altın ışık', 'Golden light rising around the character', '角色周身升起的金色光芒'),
        priority: 'P2'
      },
      {
        name: L('Yetenek ikonları', 'Skill icons', '技能图标'),
        kind: 'icon',
        category: L('Arayüz', 'UI'),
        description: L('Ateş topu, kalkan, atılma ve şifa yetenek ikonları', 'Fireball, shield, dash and heal skill icons', '火球、护盾、冲刺与治疗技能图标'),
        priority: 'P1'
      },
      {
        name: L('Zindan ambiyansı', 'Dungeon ambience', '地牢环境音'),
        kind: 'music',
        category: L('Müzik', 'Music', '音乐'),
        description: L('Karanlık, yankılı zindan ambiyansı', 'Dark, echoing dungeon ambience', '阴暗、带有回声的地牢环境音'),
        priority: 'P1'
      },
      ...COMMON_AUDIO
    ],
    items: [
      item('staff_oak', L('Meşe Asa', 'Oak Staff', '橡木法杖'), 'weapon', L('Büyü gücünü artırır', 'Increases spell power', '提升法术强度'), { damage: 12, value: 40, weight: 2 }),
      item('ring_fire', L('Ateş Yüzüğü', 'Ring of Fire', '火焰指环'), 'armor', L('Ateş hasarını artırır', 'Increases fire damage', '提升火焰伤害'), {
        rarity: 'rare',
        armor: 2,
        value: 250,
        weight: 0.1
      }),
      item('potion_mana', L('Mana İksiri', 'Mana Potion', '法力药水'), 'consumable', 'Mana doldurur', { value: 15, maxStack: 10 }),
      item('gold', L('Altın', 'Gold', '金币'), 'misc', 'Para birimi', { value: 1, weight: 0, maxStack: 9999 })
    ],
    enemies: [
      enemy('skeleton', L('İskelet', 'Skeleton', '骷髅'), 'swarm', L('Sürüyle gelen zayıf düşman', 'Weak enemy that comes in hordes', '成群出现的弱小敌人'), {
        health: 40,
        damage: 6,
        speed: 320,
        xp: 5,
        drops: ['gold']
      }),
      enemy('skeleton_mage', L('İskelet Büyücü', 'Skeleton Mage', '骷髅法师'), 'caster', L('Uzaktan büyü atar', 'Casts spells from afar', '从远处施放法术'), {
        health: 60,
        damage: 14,
        speed: 260,
        xp: 15,
        drops: ['potion_mana']
      }),
      enemy('lich', 'Lich', 'boss', L('Zindanın efendisi', 'Lord of the dungeon', '地牢之主'), { level: 10, health: 1500, damage: 40, speed: 250, xp: 1000, drops: ['ring_fire'] })
    ],
    gameplay: ['BP_AF_EnemyBase', 'BP_AF_Pickup', 'BP_AF_Breakable', 'BP_AF_DamageZone'],
    ueNote: L(
      'Unreal’ın Top Down şablonundaki kamera ve tıkla-yürü kontrolcüsünü kullanın.',
      'Use the camera and click-to-move controller from Unreal’s Top Down template.',
      '使用 Unreal Top Down 模板中的相机和点击移动控制器。'
    )
  },
  {
    id: 'survival',
    label: L('Hayatta kalma', 'Survival', '生存'),
    hint: L('Toplama, üretim, açlık / susuzluk, gece tehlikesi', 'Gathering, crafting, hunger / thirst, danger at night', '采集、制作、饥饿与口渴、夜间危险'),
    genre: L('Açık dünya hayatta kalma', 'Open-world survival', '开放世界生存'),
    pillars: [
      L('Kaynak baskısı: her karar bir şeyden vazgeçmek', 'Resource pressure: every choice means giving something up', '资源压力：每个选择都意味着有所取舍'),
      L('Kendi sığınağını kurmanın tatmini', 'The satisfaction of building your own shelter', '亲手建造庇护所的满足感'),
      L('Gece ile gündüz arasındaki gerilim', 'Tension between night and day', '白天与黑夜之间的紧张感')
    ],
    mechanics: [
      { name: L('Toplama', 'Gathering', '采集'), description: L('Ağaç kesme, taş kırma, bitki toplama', 'Chopping trees, breaking stone, gathering plants', '砍树、敲石、采集植物') },
      {
        name: L('Üretim', 'Crafting', '制作'),
        description: L('Tariflerle alet, silah ve yapı parçası üretme', 'Craft tools, weapons and building parts from recipes', '按配方制作工具、武器和建筑部件')
      },
      {
        name: L('Açlık ve susuzluk', 'Hunger and thirst', '饥饿与口渴'),
        description: L('Zamanla azalır; sıfırda can kaybı', 'Drops over time; health is lost at zero', '随时间下降；归零时会损失生命')
      },
      { name: L('Gece döngüsü', 'Night cycle', '夜晚循环'), description: L('Gece daha tehlikeli yaratıklar çıkar', 'More dangerous creatures come out at night', '夜间会出现更危险的生物') },
      {
        name: L('Barınak', 'Shelter', '庇护所'),
        description: L('Duvar, kapı ve ateş yakarak güvenli alan kurma', 'Build a safe area with walls, doors and a fire', '用墙、门和篝火搭建安全区域')
      }
    ],
    loop: [
      ['Topla', 'action', L('odun, taş, yiyecek', 'wood, stone, food', '木材、石头、食物')],
      [L('Üret', 'Craft', '制作'), 'progress', L('alet ve yapı parçası', 'tools and building parts', '工具和建筑部件')],
      [L('İnşa et', 'Build', '建造'), 'reward', L('barınağı genişlet', 'expand the shelter', '扩建庇护所')],
      ['Geceyi atlat', 'challenge', L('yaratıklara karşı savun', 'defend against creatures', '抵御生物')],
      [L('Uzaklaş', 'Venture out', '外出探索'), 'decision', L('daha zengin ama tehlikeli bölgelere git', 'go to richer but more dangerous areas', '前往更富饶但更危险的区域')]
    ],
    screens: menus(
      screen('scr_hud', 'Oyun HUD', 'hud', L('Hayati değerler ve hızlı erişim', 'Vitals and quick access', '生命状态与快捷栏'), L('oyun sırasında', 'during play', '游戏中'), [
        w('bar', L('Can', 'Health', '生命'), 'Player.Health'),
        w('bar', L('Açlık', 'Hunger', '饥饿'), 'Player.Hunger'),
        w('bar', L('Susuzluk', 'Thirst', '口渴'), 'Player.Thirst'),
        w('bar', L('Dayanıklılık', 'Stamina', '体力'), 'Player.Stamina'),
        w('list', L('Hızlı erişim', 'Quick access', '快捷栏'), 'Inventory.Hotbar'),
        w('text', L('Gün', 'Day', '天数'), 'World.Day')
      ]),
      {
        name: L('Hayatta Kalamadın', 'You Did Not Survive', '你没能活下来'),
        widgets: [w('text', L('Hayatta kalamadın', 'You did not survive', '你没能活下来')), w('text', L('Gün', 'Day', '天数'), 'World.Day')]
      }
    ),
    assets: [
      {
        name: L('Hayatta kalan', 'Survivor', '幸存者'),
        kind: 'character',
        category: L('Karakter', 'Character', '角色'),
        description: L('Sade giysili oyuncu karakteri, sırt çantası', 'Plainly dressed player character with a backpack', '衣着朴素的玩家角色，背着背包'),
        size: '1,75 m',
        priority: 'P0'
      },
      {
        name: L('Kurt', 'Wolf', '狼'),
        kind: 'creature',
        category: L('Yaratık', 'Creature', '生物'),
        description: L('Gece avlanan gri kurt', 'Gray wolf that hunts at night', '夜间狩猎的灰狼'),
        size: '1,4 m',
        priority: 'P0'
      },
      {
        name: L('Çam ağacı', 'Pine tree', '松树'),
        kind: 'model',
        category: L('Ağaç', 'Tree', '树'),
        description: L('Kesilebilir çam ağacı, rüzgârda sallanır', 'Choppable pine tree that sways in the wind', '可砍伐、随风摇曳的松树'),
        size: '3x3x10',
        priority: 'P0'
      },
      {
        name: L('Taş yığını', 'Stone pile', '石堆'),
        kind: 'model',
        category: L('Kaya', 'Rock', '岩石'),
        description: L('Kırılıp taş veren kaya yığını', 'Rock pile that breaks into stone', '击碎后可获得石头的岩堆'),
        size: '2x2x1,2',
        priority: 'P0'
      },
      {
        name: L('Böğürtlen çalısı', 'Blackberry bush', '黑莓灌木'),
        kind: 'model',
        category: L('Bitki', 'Foliage', '植被'),
        description: L('Meyve toplanan çalı', 'Bush you pick berries from', '可采摘浆果的灌木'),
        size: '1x1x0,8',
        priority: 'P1'
      },
      {
        name: L('Taş balta', 'Stone axe', '石斧'),
        kind: 'weapon',
        category: L('Alet', 'Tool', '工具'),
        description: L('İlkel taş balta', 'Primitive stone axe', '原始石斧'),
        size: '0,6 m',
        priority: 'P0'
      },
      {
        name: L('Kamp ateşi', 'Campfire', '篝火'),
        kind: 'model',
        category: L('Yapı', 'Structure', '结构'),
        description: L('Taş çemberli kamp ateşi', 'Campfire with a stone ring', '围有石圈的篝火'),
        size: '1,2x1,2x0,5',
        priority: 'P0'
      },
      {
        name: L('Ahşap duvar', 'Wooden wall', '木墙'),
        kind: 'model',
        category: L('Yapı', 'Structure', '结构'),
        description: L('Modüler ahşap barınak duvarı, 3 m', 'Modular wooden shelter wall, 3 m', '模块化木质庇护所墙体，3 米'),
        size: '3x0,3x3',
        priority: 'P1'
      },
      {
        name: L('Ateş ve duman', 'Fire and smoke', '火焰与烟雾'),
        kind: 'vfx',
        category: L('Çevre', 'Environment', '环境'),
        description: L('Kamp ateşi alevi ve yükselen duman', 'Campfire flames and rising smoke', '篝火火焰与升腾的烟雾'),
        priority: 'P0'
      },
      {
        name: L('Orman ambiyansı', 'Forest ambience', '森林环境音'),
        kind: 'sfx',
        category: L('Çevre', 'Environment', '环境'),
        description: L('Gündüz kuş sesleri ve rüzgâr, döngü', 'Daytime birdsong and wind, loop', '白天的鸟鸣与风声，循环'),
        priority: 'P1'
      },
      {
        name: L('Kurt uluması', 'Wolf howl', '狼嚎'),
        kind: 'sfx',
        category: L('Yaratık', 'Creature', '生物'),
        description: L('Uzaktan gece uluması', 'Distant howl at night', '夜晚远处的嚎叫'),
        priority: 'P1'
      },
      ...COMMON_AUDIO
    ],
    items: [
      item('wood', 'Odun', 'material', L('Temel yapı malzemesi', 'Basic building material', '基础建筑材料'), { value: 1, weight: 1, maxStack: 50 }),
      item('stone', L('Taş', 'Stone', '石头'), 'material', L('Alet ve yapı malzemesi', 'Tool and building material', '工具与建筑材料'), { value: 1, weight: 1.5, maxStack: 50 }),
      item('berries', L('Böğürtlen', 'Blackberry', '黑莓'), 'consumable', L('Biraz açlık giderir', 'Eases hunger a little', '略微缓解饥饿'), { heal: 5, value: 2, weight: 0.1, maxStack: 30 }),
      item('stone_axe', L('Taş Balta', 'Stone Axe', '石斧'), 'weapon', L('Ağaç keser, savunmada iş görür', 'Chops trees, handy for defense', '可砍树，也能用于防身'), {
        damage: 10,
        value: 10,
        weight: 2
      }),
      item('waterskin', 'Su Tulumu', 'consumable', L('Susuzluğu giderir', 'Quenches thirst', '缓解口渴'), { value: 5, maxStack: 3 })
    ],
    enemies: [
      enemy('wolf', 'Kurt', 'melee', L('Gece sürüyle avlanır', 'Hunts in packs at night', '夜间成群狩猎'), { health: 70, damage: 12, speed: 500, xp: 15, drops: [] }),
      enemy('deer', 'Geyik', 'passive', L('Avlanabilir, kaçar', 'Huntable, runs away', '可猎杀，会逃跑'), { health: 50, damage: 0, speed: 550, xp: 5, drops: [] })
    ],
    gameplay: ['BP_AF_Pickup', 'BP_AF_Breakable', 'BP_AF_EnemyBase', 'BP_AF_DamageZone'],
    ueNote: L(
      'Unreal’ın Third Person şablonuyla başlayın; açık arazi için Evren → Arazi ve bölge dağıtımını kullanın.',
      'Start with Unreal’s Third Person template; for open terrain use World → Terrain and region scattering.',
      '以 Unreal 第三人称模板开始；开放地形请使用“世界 → 地形”和区域散布功能。'
    )
  },
  {
    id: 'racing',
    label: L('Yarış', 'Racing', '竞速'),
    hint: L('Araç rigi, pist, tur zamanı ve rakipler', 'Vehicle rig, track, lap times and rivals', '车辆绑定、赛道、单圈时间与对手'),
    genre: L('Arcade yarış', 'Arcade racing', '街机竞速'),
    pillars: [
      L('Hız hissi', 'A sense of speed', '速度感'),
      L('Kolay öğrenilen, ustalaşması zor sürüş', 'Driving that is easy to learn and hard to master', '易于上手、难以精通的驾驶'),
      L('Kıl payı bitişler', 'Photo finishes', '毫厘之差的冲线')
    ],
    mechanics: [
      { name: L('Sürüş', 'Driving', '驾驶'), description: L('Gaz, fren, el freni ile drift', 'Throttle, brake, drifting with the handbrake', '油门、刹车，以及用手刹漂移') },
      { name: 'Nitro', description: L('Drift ve yakın geçişle dolan hız takviyesi', 'Speed boost that fills up from drifting and near misses', '通过漂移和惊险擦过积攒的加速') },
      { name: L('Tur zamanı', 'Lap time', '单圈时间'), description: L('Kontrol noktaları ve en iyi tur kaydı', 'Checkpoints and best lap record', '检查点与最佳单圈记录') },
      {
        name: L('Araç geliştirme', 'Vehicle upgrades', '车辆升级'),
        description: L('Kazanılan parayla motor ve lastik yükseltme', 'Upgrade the engine and tires with earned money', '用赚到的钱升级发动机和轮胎')
      }
    ],
    loop: [
      [L('Yarış', 'Racing', '竞速'), 'challenge', L('rakiplere karşı turlar', 'laps against rivals', '与对手跑圈对决')],
      [L('Ödül', 'Reward', '奖励'), 'reward', L('para ve sıralama', 'money and ranking', '金钱与排名')],
      ['Garaj', 'decision', L('aracı geliştir ya da yenisini al', 'upgrade the car or buy a new one', '升级车辆或购买新车')],
      ['Yeni pist', 'progress', 'sonraki kupa']
    ],
    screens: menus(
      screen('scr_hud', L('Yarış HUD', 'Race HUD', '竞速 HUD'), 'hud', L('Hız, tur ve sıralama', 'Speed, lap and position', '速度、圈数与名次'), L('yarış sırasında', 'during a race', '比赛中'), [
        w('text', L('Hız', 'Speed', '速度'), 'Vehicle.Speed'),
        w('bar', 'Nitro', 'Vehicle.Nitro'),
        w('text', L('Tur', 'Lap', '圈数'), 'Race.Lap'),
        w('text', L('Sıra', 'Position', '名次'), 'Race.Position'),
        w('text', L('Süre', 'Time', '时间'), 'Race.Time')
      ]),
      {
        name: L('Yarış Sonucu', 'Race Result', '比赛结果'),
        widgets: [w('text', L('Sıralama', 'Standings', '排名'), 'Race.Position'), w('text', L('En iyi tur', 'Best lap', '最佳单圈'), 'Race.BestLap'), w('button', L('Garaj', 'Garage', '车库'))]
      }
    ),
    assets: [
      {
        name: L('Oyuncu aracı', 'Player car', '玩家车辆'),
        kind: 'vehicle',
        category: L('Araç', 'Vehicle', '车辆'),
        description: L(
          'Spor yarış arabası, tekerlekler ayrı parça, sürülebilir araç rigine hazır',
          'Sports race car, wheels as separate parts, ready for a drivable vehicle rig',
          '运动型竞速赛车，车轮为独立部件，可直接用于可驾驶车辆绑定'
        ),
        size: '4,4x1,9x1,3',
        priority: 'P0',
        triBudget: 40000
      },
      {
        name: L('Rakip aracı', 'Rival car', '对手车辆'),
        kind: 'vehicle',
        category: L('Araç', 'Vehicle', '车辆'),
        description: L('Farklı silüetli rakip yarış arabası', 'Rival race car with a different silhouette', '轮廓不同的对手赛车'),
        size: '4,5x1,9x1,3',
        priority: 'P1',
        triBudget: 30000
      },
      {
        name: L('Pist bariyeri', 'Track barrier', '赛道护栏'),
        kind: 'model',
        category: L('Pist', 'Track', '赛道'),
        description: L('Kırmızı-beyaz beton pist bariyeri, modüler', 'Red-and-white concrete track barrier, modular', '红白相间的模块化混凝土赛道护栏'),
        size: '4x0,6x1',
        priority: 'P0'
      },
      {
        name: L('Lastik yığını', 'Tire stack', '轮胎堆'),
        kind: 'model',
        category: L('Pist', 'Track', '赛道'),
        description: L('Viraj kenarı lastik bariyeri', 'Tire barrier at the corner edge', '弯道边缘的轮胎护栏'),
        size: '1,2x1,2x1',
        priority: 'P1'
      },
      {
        name: L('Başlangıç kapısı', 'Start gate', '起跑门'),
        kind: 'model',
        category: L('Pist', 'Track', '赛道'),
        description: L('Başlangıç-bitiş takı, ışıklı', 'Start-finish arch with lights', '带灯光的起终点拱门'),
        size: '14x2x7',
        priority: 'P0'
      },
      {
        name: L('Asfalt', 'Asphalt', '沥青'),
        kind: 'texture',
        category: L('Doku', 'Texture', '纹理'),
        description: L('Yarış asfaltı, lastik izli, kesintisiz', 'Race asphalt with tire marks, seamless', '带轮胎痕迹的赛道沥青，可无缝平铺'),
        priority: 'P0'
      },
      {
        name: L('Motor sesi', 'Engine sound', '发动机声'),
        kind: 'sfx',
        category: L('Araç', 'Vehicle', '车辆'),
        description: L('Devirle değişen motor sesi döngüleri (rölanti, orta, yüksek)', 'Engine sound loops that change with RPM (idle, mid, high)', '随转速变化的发动机声循环（怠速、中速、高速）'),
        priority: 'P0'
      },
      {
        name: L('Lastik sürtünme sesi', 'Tire screech', '轮胎尖啸'),
        kind: 'sfx',
        category: L('Araç', 'Vehicle', '车辆'),
        description: L('Drift lastik bağırması', 'Drift tire squeal', '漂移时的轮胎尖啸'),
        priority: 'P1'
      },
      {
        name: L('Egzoz alevi', 'Exhaust flame', '排气尾焰'),
        kind: 'vfx',
        category: L('Araç', 'Vehicle', '车辆'),
        description: L('Nitro sırasında egzozdan çıkan mavi alev', 'Blue flame from the exhaust during nitro', '使用氮气时排气管喷出的蓝色火焰'),
        priority: 'P1'
      },
      {
        name: L('Lastik dumanı', 'Tire smoke', '轮胎烟雾'),
        kind: 'vfx',
        category: L('Araç', 'Vehicle', '车辆'),
        description: L('Drift sırasında beyaz lastik dumanı', 'White tire smoke while drifting', '漂移时的白色轮胎烟雾'),
        priority: 'P1'
      },
      {
        name: L('Yarış müziği', 'Race music', '竞速音乐'),
        kind: 'music',
        category: L('Müzik', 'Music', '音乐'),
        description: L('Enerjik elektronik yarış müziği', 'Energetic electronic race music', '充满活力的电子竞速音乐'),
        priority: 'P1'
      },
      ...COMMON_AUDIO.slice(1)
    ],
    items: [
      item('upgrade_engine', L('Motor Yükseltmesi', 'Engine Upgrade', '发动机升级'), 'misc', L('Azami hızı artırır', 'Increases top speed', '提高最高速度'), { value: 500, weight: 0, maxStack: 3 }),
      item('upgrade_tires', L('Yarış Lastiği', 'Racing Tires', '竞速轮胎'), 'misc', L('Yol tutuşu artırır', 'Increases grip', '提升抓地力'), { value: 300, weight: 0, maxStack: 3 }),
      item('nitro', L('Nitro Tüpü', 'Nitro Tank', '氮气罐'), 'consumable', 'Nitro kapasitesi', { value: 100, weight: 0, maxStack: 5 })
    ],
    enemies: [],
    gameplay: ['BP_AF_Pickup', 'BP_AF_DamageZone'],
    ueNote: L(
      'Oyuncu aracını “Sürülebilir araç” hattıyla (Chaos Vehicle rigi) üretin; Unreal’ın Vehicle şablonundaki kontrolcüyü kullanın.',
      'Generate the player car with the “Drivable vehicle” pipeline (Chaos Vehicle rig); use the controller from Unreal’s Vehicle template.',
      '使用“可驾驶车辆”管线（Chaos Vehicle 绑定）生成玩家车辆，并使用 Unreal 车辆模板中的控制器。'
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
    name: L('Çekirdek döngü', 'Core loop', '核心循环'),
    scope: 'core',
    description: L(`${g.label}: dakika dakika tekrar eden ana döngü`, `${g.label}: the main loop that repeats minute to minute`, `${g.label}：每分钟不断重复的主循环`),
    nodes,
    edges: nodes.map((n, i) => ({ id: `e${i + 1}`, from: n.id, to: nodes[(i + 1) % nodes.length].id, label: '' }))
  }
}

/** Şablonu uygular: boş alanları doldurur, eksik asset / eşya / düşmanı ekler; var olanlara dokunmaz */
export function applyGenre(p: Project, id: GenreId, now = Date.now()): GenreApplyResult {
  const g = genreById(id)
  if (!g) throw new Error(L(`Bilinmeyen tür şablonu: ${id}`, `Unknown genre template: ${id}`, `未知的游戏类型模板：${id}`))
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
      source: L(`Tür şablonu: ${g.label}`, `Genre template: ${g.label}`, `游戏类型模板：${g.label}`),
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
