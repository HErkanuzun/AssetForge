// SPDX-License-Identifier: AGPL-3.0-only
// Sahneli menü: oyunun menü ekranları (Oyun Tasarımı → Arayüz) bir 3B sahnenin önünde durur; her ekranın bir kamera
// çekimi vardır ve ekranlar arasında geçerken kamera o çekime uçar, kayar, döner ya da kararıp açılır (Warframe'in
// girişinin gemi içine geçmesi gibi). Sahne Harita Masası'ndaki bir harita ya da hazır bir set olabilir.
// Koordinatlar metre: x doğu, y yukarı, z güney; harita sahnesinde merkez haritanın ortası, y = 0 deniz seviyesi
// (Unreal'da Landscape ile aynı yer: X = x, Y = z, Z = y, santimetre).
import type { AssetSpec, Job, MenuScene, MenuShot, MenuSide, SceneSet, ShotIdle, ShotMove, UiScreen, WorldMap } from './types'
import { L } from './i18n'

export type V3 = [number, number, number]

export const SCENE_SETS: Record<SceneSet, { label: string; help: string }> = {
  hangar: {
    label: L('Hangar / gemi içi', 'Hangar / ship interior', '机库 / 飞船内部'),
    help: L('Işık şeritli metal bir salon, ortada bir araç', 'A metal hall with light strips and a craft in the middle', '金属大厅，配有灯带，中央停放着一架飞行器')
  },
  campfire: { label: L('Kamp ateşi', 'Campfire', '营火'), help: L('Gece, ağaçların arasında bir ateş, yıldızlar', 'Night, a fire among trees, stars', '夜晚，树林间燃着篝火，头顶是星空') },
  hall: { label: L('Taht salonu', 'Throne hall', '王座大厅'), help: L('Sütunlar, sancaklar ve meşaleler', 'Columns, banners and torches', '立柱、旗帜和火炬') },
  orbit: { label: L('Yörünge', 'Orbit', '轨道'), help: L('Uzayda bir gezegen ve atmosferi', 'A planet and its atmosphere in space', '太空中一颗行星及其大气层') },
  map: { label: L('Harita Masası haritası', 'Map Table map', '自建地图'), help: L('Kendi haritanızın üstünde uçuş', 'A flight over your own map', '在你自己的地图上空飞行') }
}

export const SHOT_MOVES: Record<ShotMove, { label: string; help: string; ms: number }> = {
  fly: { label: L('Uç', 'Fly', '飞行'), help: L('Yükselip kavis çizerek uçar', 'Rises and flies along an arc', '沿弧线升起并飞行'), ms: 1600 },
  dolly: { label: L('Kay', 'Dolly', '推拉'), help: L('Düz bir çizgide kayar', 'Slides in a straight line', '沿直线平移'), ms: 900 },
  orbit: { label: L('Dön', 'Orbit', '环绕'), help: L('Odağın etrafında döner', 'Circles around the focus', '围绕焦点旋转'), ms: 1300 },
  whip: { label: L('Savur', 'Whip pan', '甩镜'), help: L('Bulanıklaşarak hızla döner', 'Turns fast with a blur', '快速旋转并带有动态模糊'), ms: 450 },
  fade: { label: L('Karart', 'Fade', '淡入淡出'), help: L('Kararıp yeni çekimde açılır', 'Fades to black and opens on the new shot', '渐隐至黑场，再在新镜头中淡入'), ms: 900 },
  cut: { label: L('Kes', 'Cut', '硬切'), help: L('Anında geçer', 'Switches at once', '瞬间切换'), ms: 0 }
}

export const SHOT_IDLES: Record<ShotIdle, string> = {
  still: L('Sabit', 'Still', '静止'),
  drift: L('Süzülme', 'Drift', '漂移'),
  orbit: L('Yavaş dönüş', 'Slow orbit', '缓慢环绕'),
  sway: L('Elde çekim', 'Handheld', '手持')
}

export const MENU_SIDES: Record<MenuSide, string> = { left: L('Solda', 'Left', '左'), center: L('Ortada', 'Centre', '中间'), right: L('Sağda', 'Right', '右') }

export type ShotRole = 'title' | 'main' | 'settings' | 'character' | 'inventory' | 'map' | 'loading' | 'credits' | 'pause' | 'other'

const ROLE_RX: [ShotRole, RegExp][] = [
  ['title', /(başlık|title|splash|açılış|press start|giriş ekranı|intro)/iu],
  ['main', /(ana menü|main menu|ana ekran|home|lobby|lobi)/iu],
  ['settings', /(ayar|setting|option|seçenek|grafik|graphics|ses ayar|controls|kontrol)/iu],
  ['character', /(karakter|character|hero|kahraman|sınıf|class select|customi[sz]|özelleştir|loadout|ekipman|equipment)/iu],
  ['inventory', /(envanter|inventory|çanta|bag|mağaza|shop|store|market|craft|üret)/iu],
  ['map', /(harita|map|world|dünya|görev seç|mission select|level select|bölüm seç)/iu],
  ['loading', /(yükleniyor|loading|bekle)/iu],
  ['credits', /(emeği geçen|credits|jenerik|hakkında|about)/iu],
  ['pause', /(duraklat|pause|durdur)/iu]
]

export function shotRole(s: Pick<UiScreen, 'name' | 'purpose'>): ShotRole {
  const t = `${s.name} ${s.purpose}`
  for (const [role, rx] of ROLE_RX) if (rx.test(t)) return role
  return 'other'
}

/** Sahneli menüye giren ekranlar: tam ekran menüler ve açılır pencereler (HUD hariç) */
export const menuScreens = (screens: UiScreen[] | undefined): UiScreen[] => (screens ?? []).filter((s) => s.layer !== 'hud')

interface RoleShot {
  /** Odaktan yatay uzaklık ve yükseklik (sahne ölçeği çarpanı) */
  r: number
  h: number
  /** Odağın yüksekliği (ölçek çarpanı) */
  lookH: number
  fov: number
  blur: number
  side: MenuSide
  move: ShotMove
  idle: ShotIdle
  /** Yön (radyan, 0 = doğu) */
  angle: number
}

const ROLE_SHOT: Record<ShotRole, RoleShot> = {
  title: { r: 2.2, h: 0.9, lookH: 0.15, fov: 50, blur: 0, side: 'center', move: 'fade', idle: 'drift', angle: 1.9 },
  main: { r: 1.3, h: 0.32, lookH: 0.12, fov: 45, blur: 0.2, side: 'left', move: 'fly', idle: 'drift', angle: 2.6 },
  settings: { r: 0.55, h: 0.18, lookH: 0.1, fov: 40, blur: 0.7, side: 'right', move: 'dolly', idle: 'sway', angle: 3.4 },
  character: { r: 0.75, h: 0.1, lookH: 0.12, fov: 40, blur: 0.4, side: 'right', move: 'orbit', idle: 'orbit', angle: 1.2 },
  inventory: { r: 0.55, h: 0.22, lookH: 0.1, fov: 40, blur: 0.45, side: 'right', move: 'orbit', idle: 'sway', angle: 0.4 },
  map: { r: 0.25, h: 1.6, lookH: 0, fov: 50, blur: 0, side: 'left', move: 'fly', idle: 'drift', angle: 2.2 },
  loading: { r: 1.4, h: 0.8, lookH: 0.1, fov: 55, blur: 0.2, side: 'center', move: 'fade', idle: 'orbit', angle: 5.0 },
  credits: { r: 2.6, h: 1.2, lookH: 0.1, fov: 55, blur: 0, side: 'center', move: 'fly', idle: 'orbit', angle: 4.2 },
  pause: { r: 0.7, h: 0.25, lookH: 0.1, fov: 45, blur: 0.6, side: 'center', move: 'dolly', idle: 'sway', angle: 5.6 },
  other: { r: 0.8, h: 0.3, lookH: 0.1, fov: 45, blur: 0.35, side: 'right', move: 'dolly', idle: 'drift', angle: 0 }
}

export interface SceneFrame {
  /** Odak (merkez parçanın durduğu yer) */
  focus: V3
  /** Sahnenin ölçeği (metre): çekim uzaklıkları bununla çarpılır */
  scale: number
  /** Zemin yüksekliği (metre); kamera altına inmesin */
  ground?: (x: number, z: number) => number
  /** Kameranın zeminden en az yüksekliği (metre, varsayılan 0,6) */
  clear?: number
}

/** Hazır setlerin ölçeği: odak ortada (0, 0, 0), çekim uzaklıkları sete sığacak kadar */
export const SET_FRAME: SceneFrame = { focus: [0, 0, 0], scale: 10 }
export const SET_FRAMES: Record<Exclude<SceneSet, 'map'>, SceneFrame> = {
  hangar: { focus: [0, 0.8, 0], scale: 8, ground: () => 0 },
  campfire: { focus: [0, 0, 0], scale: 9, ground: () => 0 },
  hall: { focus: [0, 1, 0], scale: 6, ground: () => 0 },
  orbit: { focus: [0, 0, 0], scale: 10 }
}

/** Harita sahnesi: odak başlangıç noktası (yoksa orta), ölçek haritanın boyutuna göre, zemin yükseklik haritasından */
export function mapFrame(m: Pick<WorldMap, 'sizeM' | 'heightM' | 'seaM' | 'pois'>, height01: (x01: number, y01: number) => number): SceneFrame {
  const spawn = m.pois.find((p) => p.kind === 'spawn') ?? { x: 0.5, y: 0.5 }
  const zero = m.seaM ?? 0
  const ground = (x: number, z: number) => height01(Math.min(1, Math.max(0, x / m.sizeM + 0.5)), Math.min(1, Math.max(0, z / m.sizeM + 0.5))) * m.heightM - zero
  const fx = (spawn.x - 0.5) * m.sizeM
  const fz = (spawn.y - 0.5) * m.sizeM
  return { focus: [fx, ground(fx, fz) + 2, fz], scale: Math.max(40, m.sizeM * 0.1), ground, clear: Math.max(8, m.heightM * 0.45) }
}

export const frameOf = (set: SceneSet, map?: SceneFrame): SceneFrame => (set === 'map' ? (map ?? SET_FRAME) : SET_FRAMES[set])

const r2 = (v: number) => Math.round(v * 100) / 100

/** Her ekrana rolüne göre bir çekim: farklı yönlerden, rolün uzaklığı, yüksekliği, alan derinliği ve geçişiyle */
export function autoShots(screens: UiScreen[], frame: SceneFrame = SET_FRAME): MenuShot[] {
  const used = new Map<ShotRole, number>()
  return menuScreens(screens).map((s) => {
    const role = shotRole(s)
    const n = used.get(role) ?? 0
    used.set(role, n + 1)
    const R = ROLE_SHOT[role]
    const a = R.angle + n * 2.399963
    const S = frame.scale
    const [fx, fy, fz] = frame.focus
    const x = fx + Math.cos(a) * R.r * S
    const z = fz + Math.sin(a) * R.r * S
    const g = frame.ground ? frame.ground(x, z) : fy
    const y = Math.max(g + (frame.clear ?? 0.6), fy + R.h * S)
    // üçte bir kuralı: menü bir yandaysa bakış o yana kayar, konu öbür üçte birde kalır
    const dx = fx - x
    const dz = fz - z
    const len = Math.hypot(dx, dz) || 1
    const k = R.side === 'center' ? 0 : (R.side === 'left' ? -1 : 1) * len * 0.2
    const rx = -dz / len
    const rz = dx / len
    return {
      screen: s.id,
      pos: [r2(x), r2(y), r2(z)],
      look: [r2(fx + rx * k), r2(fy + R.lookH * S), r2(fz + rz * k)],
      fov: R.fov,
      blur: R.blur,
      side: R.side,
      move: R.move,
      ms: SHOT_MOVES[R.move].ms,
      idle: R.idle
    }
  })
}

export function newMenuScene(screens: UiScreen[], set: SceneSet = 'hangar', frame?: SceneFrame): MenuScene {
  return { set, time: set === 'campfire' || set === 'orbit' ? 'night' : 'sunset', shots: autoShots(screens, frame ?? frameOf(set)), updatedAt: Date.now() }
}

/** Örnek menü ekranları (Oyun Tasarımı'nda menü yoksa): başlık, ana menü, ayarlar, karakter, emeği geçenler */
export function sampleMenuScreens(): UiScreen[] {
  const id = (k: string) => `scr_${k}_${Math.random().toString(36).slice(2, 7)}`
  const title = id('title')
  const main = id('main')
  const settings = id('settings')
  const character = id('char')
  const credits = id('credits')
  const btn = (label: string) => ({ type: 'button' as const, label, binding: '' })
  return [
    {
      id: title,
      name: L('Başlık ekranı', 'Title screen', '标题画面'),
      purpose: L('Oyunun açılışı', 'The game opens', '游戏启动'),
      when: L('Oyun açılınca', 'On launch', '启动时'),
      layer: 'menu',
      widgets: [btn(L('Ana menü', 'Main menu', '主菜单'))],
      next: [main]
    },
    {
      id: main,
      name: L('Ana menü', 'Main menu', '主菜单'),
      purpose: L('Oyuna başla, ayarlar, karakter', 'Start, settings, character', '开始、设置、角色'),
      when: L('Başlıktan sonra', 'After the title', '标题画面之后'),
      layer: 'menu',
      widgets: [
        btn(L('Oyna', 'Play', '开始游戏')),
        btn(L('Karakter', 'Character', '角色')),
        btn(L('Ayarlar', 'Settings', '设置')),
        btn(L('Emeği geçenler', 'Credits', '制作人员')),
        btn(L('Çıkış', 'Quit', '退出'))
      ],
      next: [character, settings, credits]
    },
    {
      id: settings,
      name: L('Ayarlar', 'Settings', '设置'),
      purpose: L('Görüntü ve ses', 'Video and audio', '视频和音频'),
      when: L('Ana menüden', 'From the main menu', '从主菜单'),
      layer: 'menu',
      widgets: [btn(L('Geri', 'Back', '返回'))],
      next: []
    },
    {
      id: character,
      name: L('Karakter', 'Character', '角色'),
      purpose: L('Karakteri ve ekipmanı seç', 'Pick the character and gear', '选择角色和装备'),
      when: L('Ana menüden', 'From the main menu', '从主菜单'),
      layer: 'menu',
      widgets: [btn(L('Geri', 'Back', '返回'))],
      next: []
    },
    {
      id: credits,
      name: L('Emeği geçenler', 'Credits', '制作人员'),
      purpose: L('Yapanlar', 'Who made it', '制作人员'),
      when: L('Ana menüden', 'From the main menu', '从主菜单'),
      layer: 'menu',
      widgets: [btn(L('Geri', 'Back', '返回'))],
      next: []
    }
  ]
}

const num = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d
}
const v3 = (v: unknown, d: V3): V3 => (Array.isArray(v) && v.length === 3 ? [num(v[0], -1e6, 1e6, d[0]), num(v[1], -1e6, 1e6, d[1]), num(v[2], -1e6, 1e6, d[2])] : d)
const pick = <T extends string>(v: unknown, keys: Record<T, unknown>, d: NoInfer<T>): T => (typeof v === 'string' && v in keys ? (v as T) : d)
const TIMES: Record<MenuScene['time'], 1> = { day: 1, sunset: 1, night: 1 }

export function normalizeMenuScene(raw: unknown): MenuScene | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  const set = pick(r.set, SCENE_SETS, 'hangar')
  const shots: MenuShot[] = (Array.isArray(r.shots) ? r.shots : [])
    .filter((s): s is Record<string, unknown> => !!s && typeof s === 'object' && typeof (s as MenuShot).screen === 'string')
    .slice(0, 64)
    .map((s) => {
      const move = pick(s.move, SHOT_MOVES, 'dolly')
      return {
        screen: String(s.screen).slice(0, 80),
        pos: v3(s.pos, [5, 2, 5]),
        look: v3(s.look, [0, 1, 0]),
        fov: num(s.fov, 10, 120, 45),
        blur: num(s.blur, 0, 1, 0),
        side: pick(s.side, MENU_SIDES, 'left'),
        move,
        ms: num(s.ms, 0, 10000, SHOT_MOVES[move].ms),
        idle: pick(s.idle, SHOT_IDLES, 'still')
      }
    })
  const out: MenuScene = { set, time: pick(r.time, TIMES, 'sunset'), shots }
  if (set === 'map' && typeof r.mapId === 'string') out.mapId = r.mapId.slice(0, 80)
  if (typeof r.centerpiece === 'string' && r.centerpiece) out.centerpiece = r.centerpiece.slice(0, 80)
  if (typeof r.updatedAt === 'number') out.updatedAt = r.updatedAt
  return out
}

/** Ekranlar değişince çekimleri eşitler: olanlar kalır, yeni ekrana çekim eklenir, silinen ekranınki çıkar */
export function syncShots(scene: MenuScene, screens: UiScreen[], frame: SceneFrame = SET_FRAME): MenuScene {
  const list = menuScreens(screens)
  const auto = autoShots(list, frame)
  const shots = list.map((s, i) => scene.shots.find((x) => x.screen === s.id) ?? auto[i])
  const same = shots.length === scene.shots.length && shots.every((s, i) => s === scene.shots[i])
  return same ? scene : { ...scene, shots }
}

// ---------------------------------------------------------------------------
// Kamera: geçiş ve bekleme hareketi

export interface CamState {
  pos: V3
  look: V3
  fov: number
  /** Alan derinliği bulanıklığı 0..1 */
  blur: number
  /** Karartma 0..1 */
  fade: number
  /** Savurma bulanıklığı 0..1 */
  whip: number
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const lv = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
/** Yumuşak başlayıp yumuşak biten eğri */
export const smoother = (t: number) => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * x * (x * (x * 6 - 15) + 10)
}
const quint = (t: number) => {
  const x = Math.min(1, Math.max(0, t))
  return x < 0.5 ? 16 * x ** 5 : 1 - (-2 * x + 2) ** 5 / 2
}

export const camOf = (s: Pick<MenuShot, 'pos' | 'look' | 'fov' | 'blur'>): CamState => ({ pos: s.pos, look: s.look, fov: s.fov, blur: s.blur, fade: 0, whip: 0 })

/** a çekiminden b çekimine geçişin t (0..1) anı; hareketi b belirler (oraya nasıl gidildiği) */
export function shotLerp(a: CamState, b: MenuShot, t: number): CamState {
  const move = b.move
  if (move === 'cut' || t >= 1) return camOf(b)
  if (t <= 0) return a
  if (move === 'fade') {
    const f = Math.min(1, Math.max(0, t))
    const cam = f < 0.5 ? a : camOf(b)
    return { ...cam, fade: smoother(1 - Math.abs(f * 2 - 1)) }
  }
  const e = move === 'whip' ? quint(t) : smoother(t)
  const look = lv(a.look, b.look, e)
  const fov = lerp(a.fov, b.fov, e)
  const blur = lerp(a.blur, b.blur, e)
  let pos: V3
  if (move === 'fly') {
    // kavis: orta noktanın üstünde bir denetim noktası (uzaklığın üçte biri kadar yüksek)
    const d = dist(a.pos, b.pos)
    const mid = lv(a.pos, b.pos, 0.5)
    const c: V3 = [mid[0], Math.max(a.pos[1], b.pos[1]) + d * 0.35, mid[2]]
    const u = 1 - e
    pos = [u * u * a.pos[0] + 2 * u * e * c[0] + e * e * b.pos[0], u * u * a.pos[1] + 2 * u * e * c[1] + e * e * b.pos[1], u * u * a.pos[2] + 2 * u * e * c[2] + e * e * b.pos[2]]
  } else if (move === 'orbit') {
    // odağın etrafında: açı (kısa yoldan), yatay uzaklık ve yükseklik ayrı ayrı
    const pa = Math.atan2(a.pos[2] - a.look[2], a.pos[0] - a.look[0])
    let pb = Math.atan2(b.pos[2] - b.look[2], b.pos[0] - b.look[0])
    while (pb - pa > Math.PI) pb -= Math.PI * 2
    while (pb - pa < -Math.PI) pb += Math.PI * 2
    const ra = Math.hypot(a.pos[0] - a.look[0], a.pos[2] - a.look[2])
    const rb = Math.hypot(b.pos[0] - b.look[0], b.pos[2] - b.look[2])
    const ang = lerp(pa, pb, e)
    const rr = lerp(ra, rb, e)
    pos = [look[0] + Math.cos(ang) * rr, lerp(a.pos[1] - a.look[1], b.pos[1] - b.look[1], e) + look[1], look[2] + Math.sin(ang) * rr]
  } else pos = lv(a.pos, b.pos, e)
  return { pos, look, fov, blur, fade: 0, whip: move === 'whip' ? Math.sin(Math.PI * Math.min(1, Math.max(0, t))) : 0 }
}

/** Çekimde beklerken kameranın hafif hareketi (saniye) */
export function idleCam(s: MenuShot, sec: number): CamState {
  const base = camOf(s)
  const d = dist(s.pos, s.look)
  if (s.idle === 'still') return base
  if (s.idle === 'orbit') {
    const a = sec * 0.05
    const dx = s.pos[0] - s.look[0]
    const dz = s.pos[2] - s.look[2]
    return { ...base, pos: [s.look[0] + dx * Math.cos(a) - dz * Math.sin(a), s.pos[1], s.look[2] + dx * Math.sin(a) + dz * Math.cos(a)] }
  }
  if (s.idle === 'drift') {
    // hepsi 0'dan başlar: çekime varınca sıçrama olmaz
    const k = d * 0.03
    return { ...base, pos: [s.pos[0] + Math.sin(sec * 0.21) * k, s.pos[1] + Math.sin(sec * 0.17) * k * 0.5, s.pos[2] + Math.sin(sec * 0.19) * k] }
  }
  // elde çekim: iki frekansın toplamı (0'dan başlar), odak da biraz oynar
  const k = d * 0.006
  const w = (f: number, p: number) => Math.sin(sec * f + p) - Math.sin(p) + 0.5 * (Math.sin(sec * f * 2.3 + p * 1.7) - Math.sin(p * 1.7))
  return {
    ...base,
    pos: [s.pos[0] + w(0.9, 0) * k, s.pos[1] + w(1.3, 1) * k, s.pos[2] + w(0.7, 2) * k],
    look: [s.look[0] + w(0.6, 3) * k * 0.6, s.look[1] + w(0.8, 4) * k * 0.6, s.look[2] + w(0.5, 5) * k * 0.6]
  }
}

// ---------------------------------------------------------------------------
// Unreal

/** Sahne metresi → Unreal santimetresi (X doğu, Y güney, Z yukarı) */
export const toUeCm = (v: V3): [number, number, number] => [Math.round(v[0] * 100), Math.round(v[2] * 100), Math.round(v[1] * 100)]

/** Bakış yönünden Unreal dönüşü (derece): yaw X'ten Y'ye, pitch yukarı artı */
export function ueRotation(pos: V3, look: V3): { pitch: number; yaw: number } {
  const [x0, y0, z0] = toUeCm(pos)
  const [x1, y1, z1] = toUeCm(look)
  const dx = x1 - x0
  const dy = y1 - y0
  const dz = z1 - z0
  return { yaw: Math.round(((Math.atan2(dy, dx) * 180) / Math.PI) * 100) / 100, pitch: Math.round(((Math.atan2(dz, Math.hypot(dx, dy)) * 180) / Math.PI) * 100) / 100 }
}

/** Yatay görüş açısından odak uzaklığı (mm, Unreal'ın varsayılan 23,76 mm film genişliğiyle) */
export const focalFromFov = (fovDeg: number, sensorMm = 23.76) => Math.round((sensorMm / 2 / Math.tan((fovDeg * Math.PI) / 360)) * 10) / 10

/** Bulanıklık → diyafram (f sayısı): 0 = f/16 (her yer net), 1 = f/1.2 */
export const apertureFromBlur = (b: number) => Math.round(16 * Math.pow(1.2 / 16, Math.min(1, Math.max(0, b))) * 10) / 10

export interface MenuSceneUeResult {
  cameras: number
  created: number
  updated: number
  removed: number
  level: string
  errors: string[]
  /** Menü widget'ları yeniden kurulduysa UMG sonucu */
  umg?: import('./umg').UmgResult | null
  /** Odaktaki model: konan / taşınan Unreal asset'i, Unreal'da bulunamadıysa null */
  centerpiece?: { asset: string; status: 'created' | 'updated' } | null
}

export interface MenuCamPlan {
  screen: string
  /** Kameranın etiketi: AF.MenuShot.<widget asset adı> */
  tag: string
  label: string
  loc: [number, number, number]
  rot: { pitch: number; yaw: number }
  focal: number
  aperture: number
  /** Odak uzaklığı (cm) */
  focus: number
  /** Bu çekime geçiş süresi (sn) ve Unreal karışım işlevi */
  blend: number
  func: 'VTBlend_Linear' | 'VTBlend_Cubic' | 'VTBlend_EaseInOut'
  move: ShotMove
}

/** Unreal'da çekim kameraları; asset: ekranın UMG widget adı (umg planıyla aynı) */
export function menuCamPlan(scene: MenuScene, screens: UiScreen[], assetOf: (s: UiScreen) => string): MenuCamPlan[] {
  return scene.shots.flatMap((s) => {
    const sc = screens.find((x) => x.id === s.screen)
    if (!sc) return []
    const asset = assetOf(sc)
    return [
      {
        screen: s.screen,
        tag: `AF.MenuShot.${asset}`,
        label: `CAM_Menu_${asset.replace(/^WBP_/, '')}`,
        loc: toUeCm(s.pos),
        rot: ueRotation(s.pos, s.look),
        focal: focalFromFov(s.fov),
        aperture: apertureFromBlur(s.blur),
        focus: Math.round(dist(s.pos, s.look) * 100),
        blend: s.move === 'cut' ? 0 : Math.round(s.ms) / 1000,
        func: s.move === 'whip' ? 'VTBlend_EaseInOut' : s.move === 'dolly' ? 'VTBlend_Cubic' : 'VTBlend_EaseInOut',
        move: s.move
      }
    ]
  })
}

// ---- odaktaki model: projede üretilmiş bir 3B asset setin ortasında durur

/** Modelin yeri (set merkezine göre metre; yaw: radyan, y ekseni çevresinde). Boyu (en uzun kenarı) min..max arasına
 *  sığdırılır: gerçek ölçülü bir model olduğu gibi kalır, çok küçük ya da büyük olan sete göre ölçeklenir. */
export interface CenterSlot {
  pos: V3
  yaw: number
  min: number
  max: number
  /** Setin kendi odak nesnesi (hangarda gemi) yerine geçer */
  replaces?: boolean
}

export const CENTER_SLOTS: Partial<Record<SceneSet, CenterSlot>> = {
  // iniş pistinin üstünde, geminin yerinde
  hangar: { pos: [0, 0.12, 0], yaw: 0.5, min: 2.5, max: 7, replaces: true },
  // ateşin yanında, ateşe dönük
  campfire: { pos: [1.7, 0, -0.9], yaw: Math.atan2(-1.7, 0.9), min: 0.6, max: 2.2 },
  // kürsünün üstünde, tahtın önünde
  hall: { pos: [0, 0.75, 1.1], yaw: 0, min: 0.6, max: 2.2 },
  // gezegenin önünde süzülür
  orbit: { pos: [2.9, 0.9, 2.8], yaw: -0.6, min: 0.6, max: 1.4 }
}

/** Modelin sahnedeki boyu (metre): en uzun kenar min..max arasına */
export const fitSize = (size: number, slot: Pick<CenterSlot, 'min' | 'max'>): number => (size > 0 ? Math.min(slot.max, Math.max(slot.min, size)) : slot.max)

export interface MenuModel {
  assetId: string
  name: string
  file: string
}

const VIEW3D = /\.(glb|gltf|fbx|obj)$/i

/** Projede üretilmiş 3B modeller: her asset'in en son biten işinin son model çıktısı (GLB tercih edilir) */
export function menuModels(jobs: Job[], assets: Pick<AssetSpec, 'id' | 'name'>[] = []): MenuModel[] {
  const best = new Map<string, { file: string; at: number; name: string }>()
  for (const j of jobs) {
    if (j.status !== 'done' || j.external) continue
    let file = ''
    for (const n of Object.values(j.nodes ?? {}))
      for (const a of Object.values(n.outputs ?? {})) {
        if (a.kind !== 'model') continue
        const f = a.glb && VIEW3D.test(a.glb) ? a.glb : VIEW3D.test(a.file) ? a.file : ''
        if (f) file = f
      }
    if (!file) continue
    const at = j.finishedAt ?? j.createdAt
    const old = best.get(j.assetId)
    if (!old || at >= old.at) best.set(j.assetId, { file, at, name: assets.find((a) => a.id === j.assetId)?.name ?? j.assetName })
  }
  return [...best.entries()].map(([assetId, v]) => ({ assetId, name: v.name, file: v.file })).sort((a, b) => a.name.localeCompare(b.name))
}

export interface MenuCenterpiecePlan {
  assetId: string
  /** Unreal'da mesh'in aranacağı klasörler (asset'in kendi klasörü önce) */
  folders: string[]
  /** Klasörlerde yoksa içerik kökünün altında bu adlarla aranır (SM_<ad>, SK_<ad>) */
  names: string[]
  root: string
  /** Tabanın ortası (cm) */
  loc: [number, number, number]
  yaw: number
  min: number
  max: number
}

/** Odaktaki modelin Unreal planı; folders: asset'in Unreal klasörleri (uePaths) */
export function menuCenterpiecePlan(scene: MenuScene, where: Pick<MenuCenterpiecePlan, 'folders' | 'names' | 'root'>): MenuCenterpiecePlan | null {
  const slot = CENTER_SLOTS[scene.set]
  if (!slot || !scene.centerpiece || !where.folders.length) return null
  // three.js'te y çevresinde θ dönüş, Unreal'da (X = x, Y = z) yaw = −θ
  return { assetId: scene.centerpiece, ...where, loc: toUeCm(slot.pos), yaw: r2((-slot.yaw * 180) / Math.PI), min: slot.min, max: slot.max }
}
