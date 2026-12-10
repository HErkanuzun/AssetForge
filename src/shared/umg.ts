// SPDX-License-Identifier: AGPL-3.0-only
// Tasarım sayfasındaki ekranlardan Unreal UMG widget planı: asset / widget adları, düğme eylemleri (başla, çıkış,
// geri, başka ekrana geç), çubuk renkleri. ue_umg.py bu planı kurar (UMG Toolset ile widget ağacı + olay grafiği).
import { isMobile, MOBILE } from './platform'
import type { Project, UiScreen, UiWidgetType } from './types'
import { menuCamPlan, normalizeMenuScene } from './menuScene'

export type UmgAction = '' | 'start' | 'quit' | 'restart' | `open:${string}`

export interface UmgWidgetPlan {
  type: UiWidgetType
  label: string
  binding: string
  /** Widget değişken adı (Blueprint'ten erişilir) */
  name: string
  action: UmgAction
  /** Çubuk dolgu rengi (doğrusal RGB) */
  color?: [number, number, number]
  /** HUD'da oyuncu verisine bağlı: BP_AF_PlayerStats değişkeni (çubuk: Ad / MaxAd, metin: Ad) */
  stat?: string
}

export type StatKind = 'bar' | 'count'

/** BP_AF_PlayerStats: oyuncuya oyun başlarken eklenen veri bileşeni (can, puan ve HUD'un gösterdiği Player.* değerleri) */
export interface PlayerStatsPlan {
  path: string
  vars: { name: string; kind: StatKind }[]
}

export interface UmgScreenPlan {
  id: string
  asset: string
  name: string
  layer: UiScreen['layer']
  title: string
  widgets: UmgWidgetPlan[]
}

export interface UmgPlan {
  root: string
  accent: [number, number, number]
  /** Mobil hedef: ekranlar SafeZone içinde (çentik, yuvarlak köşe) */
  mobile: boolean
  /** Yazı ve öğe ölçeği (mobilde MOBILE.uiScale, yoksa 1) */
  scale: number
  /** Düğmelerin en küçük dokunma alanı, Unreal birimi (mobilde MOBILE.touchMin, yoksa 0) */
  touch: number
  screens: UmgScreenPlan[]
  /**
   * BP_AF_HUD: oyun başlarken gösterilecek widget'lar (HUD'lar, sonra en üstte ana menü); Esc / P ile açılan duraklatma ekranı;
   * can bitince açılan ekran (yoksa seviye baştan yüklenir)
   */
  hud: { name: string; show: string[]; menu: string | null; pause: string | null; gameOver: string | null }
  stats: PlayerStatsPlan
  rebuild: boolean
  /**
   * Sahneli menü: widget asset adı → çekim kamerasının etiketi, karışım süresi (sn) ve eğrisi. Ekran açılınca görüş o kameraya
   * karışır; oyuna dönülünce oyuncuya. Boş = sahneli menü yok
   */
  shots: Record<string, { tag: string; blend: number; func: string }>
}

/** Her projede olan oyuncu verisi: hasar alanı ve düşman canı düşürür, toplanan eşya puanı artırır */
export const BASE_STATS: PlayerStatsPlan['vars'] = [
  { name: 'Health', kind: 'bar' },
  { name: 'Score', kind: 'count' }
]

export const playerStatsPath = (contentRoot: string) => `${contentRoot.replace(/\/$/, '')}/Gameplay/BP_AF_PlayerStats`

const HEALTH = /(can\b|sağlık|health|\bhp\b|life|yaşam)/iu
const SCORE = /(puan|skor|score|altın|gold|para|money|coin|sikke|jeton)/iu
const GAME_OVER = /(öldün|you died|game over|oyun bitti|görev başarısız|mission failed|koşu bitti|run over|hayatta kalamadın|did not survive|kaybettin|you lose|you lost|defeat|yenildin)/iu

/**
 * HUD öğesinin bağlandığı oyuncu değeri: "Player.X" bağlaması → X; bağlaması olmayan can çubuğu → Health, puan / altın metni → Score.
 * Başka bağlamalar (Weapon.Ammo, Vehicle.Speed…) oyuncu verisi değildir, elle bağlanır.
 */
export function statOf(type: UiWidgetType, label: string, binding: string): string {
  if (type !== 'bar' && type !== 'text') return ''
  const m = /^\s*player\.([A-Za-z0-9_]+)\s*$/i.exec(binding)
  if (m) {
    // Toplanan eşyalar puanı artırır: altın / para / jeton gösteren metin de puana bağlanır
    const n = pascalAscii(m[1], 28)
    return HEALTH.test(n) ? 'Health' : type === 'text' && SCORE.test(n) ? 'Score' : n
  }
  if (binding.trim()) return ''
  if (type === 'bar' && HEALTH.test(label)) return 'Health'
  if (type === 'text' && SCORE.test(label)) return 'Score'
  return ''
}

/** Can bitince açılacak ekran: adı "öldün / game over / görev başarısız…" olan HUD dışı ekran */
export const gameOverOf = (screens: UiScreen[]): UiScreen | undefined => screens.find((s) => s.layer !== 'hud' && GAME_OVER.test(s.name))

const TR: Record<string, string> = { ç: 'c', Ç: 'C', ğ: 'g', Ğ: 'G', ı: 'i', İ: 'I', ö: 'o', Ö: 'O', ş: 's', Ş: 'S', ü: 'u', Ü: 'U', â: 'a', î: 'i', û: 'u' }

/** "Ana Menü" → "AnaMenu"; Unreal asset / değişken adı için ASCII PascalCase */
export function pascalAscii(s: string, max = 32): string {
  const ascii = s
    .replace(/[çÇğĞıİöÖşŞüÜâîû]/g, (c) => TR[c] ?? c)
    .normalize('NFKD')
    .replace(/[^\x20-\x7e]/g, '')
  const words = ascii.split(/[^A-Za-z0-9]+/).filter(Boolean)
  const out = words.map((w) => w[0].toUpperCase() + w.slice(1)).join('')
  return (/^[0-9]/.test(out) ? `N${out}` : out).slice(0, max)
}

const low = (s: string) => s.toLocaleLowerCase('tr').trim()

const PREFIX: Record<UiWidgetType, string> = { text: 'Txt', button: 'Btn', image: 'Img', bar: 'Bar', list: 'List', icon: 'Ico', input: 'In', panel: 'Pnl' }

const QUIT = /(çıkış|oyundan çık|masaüstüne|\bçık\b|quit|exit)/iu
const BACK = /^(geri|kapat|iptal|vazgeç|tamam|back|close|cancel|ok)\b/iu
const PAUSE = /(duraklat|duraklama|pause|esc\b)/iu
const RESTART = /^(yeniden başla|baştan başla|tekrar dene|tekrar oyna|yeniden dene|restart|retry|try again|play again)/iu
const START = /^(başla|oyna|yeni oyun|devam|sürdür|start|play|new game|continue|resume)/iu

export function srgbToLinear(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  const f = (c: number) => {
    const v = c / 255
    return Math.round((v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * 1000) / 1000
  }
  return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)]
}

/** Çubuk rengi bağlamından: can kırmızı, dayanıklılık yeşil, mana mavi, deneyim sarı; yoksa vurgu */
export function barColor(label: string, binding: string, accent: [number, number, number]): [number, number, number] {
  const t = low(`${label} ${binding}`)
  if (/(can\b|sağlık|health|\bhp\b|life)/u.test(t)) return [0.8, 0.08, 0.06]
  if (/(dayanıklılık|stamina|enerji|energy|yorgunluk)/u.test(t)) return [0.12, 0.6, 0.18]
  if (/(mana|büyü|magic)/u.test(t)) return [0.1, 0.25, 0.9]
  if (/(deneyim|tecrübe|\bxp\b|experience|seviye|level)/u.test(t)) return [0.9, 0.65, 0.08]
  return accent
}

/** Ana menü: adı "ana menü / main menu / başlık" olan, yoksa kimsenin geçmediği ilk menü ekranı */
export function mainMenuOf(screens: UiScreen[]): UiScreen | undefined {
  const menus = screens.filter((s) => s.layer === 'menu')
  const named = menus.find((s) => /(ana menü|main menu|başlık ekranı|title)/iu.test(s.name))
  if (named) return named
  const incoming = new Set(screens.flatMap((s) => s.next))
  return menus.find((s) => !incoming.has(s.id))
}

/** Duraklatma ekranı: adı "duraklat / pause" olan menü dışı ekran, yoksa bir HUD'dan geçilen ilk menü / açılır pencere */
export function pauseScreenOf(screens: UiScreen[], main?: UiScreen): UiScreen | undefined {
  const cands = screens.filter((s) => s.layer !== 'hud' && s !== main)
  const named = cands.find((s) => PAUSE.test(s.name))
  if (named) return named
  const fromHud = new Set(screens.filter((s) => s.layer === 'hud').flatMap((s) => s.next))
  return cands.find((s) => fromHud.has(s.id))
}

/**
 * Düğme eylemi: çıkış → oyunu kapat; yeniden başla → seviyeyi baştan yükle; geri → bu ekrana geçen menüye dön (HUD'dan açıldıysa oyuna dön);
 * adı bir sonraki ekranın adını içeriyorsa o ekrana geç; başla / devam → menüyü kapatıp oyuna dön.
 */
export function buttonAction(label: string, screen: UiScreen, screens: UiScreen[], assetOf: (s: UiScreen) => string): UmgAction {
  const l = low(label)
  if (QUIT.test(l)) return 'quit'
  if (RESTART.test(l)) return 'restart'
  if (BACK.test(l)) {
    const parent = screens.find((s) => s.next.includes(screen.id) && s.layer !== 'hud')
    return parent ? `open:${assetOf(parent)}` : 'start'
  }
  const nexts = screen.next.map((id) => screens.find((s) => s.id === id)).filter((s): s is UiScreen => !!s)
  const target = nexts.find((s) => {
    const n = low(s.name)
    return n && (l.includes(n) || n.includes(l))
  })
  if (target) return target.layer === 'hud' ? 'start' : `open:${assetOf(target)}`
  if (START.test(l)) return 'start'
  return ''
}

export function umgPlan(p: Project, o: { rebuild?: boolean } = {}): UmgPlan {
  const screens = p.design?.screens ?? []
  const root = `${p.bible.technical.ueContentRoot.replace(/\/$/, '')}/UI`
  const accent = srgbToLinear(p.bible.palette?.[0]?.hex ?? '') ?? [0.9, 0.45, 0.1]
  const used = new Set<string>()
  const assets = new Map<string, string>()
  for (const s of screens) {
    let base = `WBP_AF_${pascalAscii(s.name) || 'Ekran'}`
    for (let i = 2; used.has(base.toLowerCase()); i++) base = `WBP_AF_${pascalAscii(s.name) || 'Ekran'}${i}`
    used.add(base.toLowerCase())
    assets.set(s.id, base)
  }
  const assetOf = (s: UiScreen) => assets.get(s.id)!
  const main = mainMenuOf(screens)
  const pause = pauseScreenOf(screens, main)
  const title = p.bible.projectName?.trim() || p.name
  const plans: UmgScreenPlan[] = screens.map((s) => {
    const names = new Set<string>()
    const widgets = s.widgets.map((w): UmgWidgetPlan => {
      const key = pascalAscii(w.binding.split('.').pop() || w.label || w.type, 28) || pascalAscii(w.label, 28) || 'Oge'
      let name = `${PREFIX[w.type]}_${key}`
      for (let i = 2; names.has(name.toLowerCase()); i++) name = `${PREFIX[w.type]}_${key}${i}`
      names.add(name.toLowerCase())
      const stat = s.layer === 'hud' ? statOf(w.type, w.label, w.binding) : ''
      return {
        type: w.type,
        label: w.label,
        binding: w.binding,
        name,
        action: w.type === 'button' ? buttonAction(w.label, s, screens, assetOf) : '',
        ...(w.type === 'bar' ? { color: barColor(w.label, w.binding, accent) } : {}),
        ...(stat ? { stat } : {})
      }
    })
    return { id: s.id, asset: assetOf(s), name: s.name, layer: s.layer, title: s === main ? title : s.name, widgets }
  })
  // Çubuk olarak da kullanılan değer çubuk (Ad + MaxAd) olur; adlar büyük / küçük harf farkı gözetmeden tekil
  const vars = [...BASE_STATS]
  for (const w of plans.flatMap((s) => s.widgets)) {
    if (!w.stat) continue
    const kind: StatKind = w.type === 'bar' ? 'bar' : 'count'
    const i = vars.findIndex((v) => v.name.toLowerCase() === w.stat!.toLowerCase())
    if (i < 0) vars.push({ name: w.stat, kind })
    else if (kind === 'bar' && vars[i].kind !== 'bar' && i >= BASE_STATS.length) vars[i] = { name: vars[i].name, kind }
  }
  const over = gameOverOf(screens)
  return {
    root,
    accent,
    mobile: isMobile(p.bible),
    scale: isMobile(p.bible) ? MOBILE.uiScale : 1,
    touch: isMobile(p.bible) ? MOBILE.touchMin : 0,
    screens: plans,
    hud: {
      name: 'BP_AF_HUD',
      show: screens.filter((s) => s.layer === 'hud').map(assetOf),
      menu: main ? assetOf(main) : null,
      pause: pause ? assetOf(pause) : null,
      gameOver: over ? assetOf(over) : null
    },
    stats: { path: playerStatsPath(p.bible.technical.ueContentRoot), vars },
    rebuild: !!o.rebuild,
    shots: menuShotsOf(p, screens, assetOf)
  }
}

function menuShotsOf(p: Project, screens: UiScreen[], assetOf: (s: UiScreen) => string): UmgPlan['shots'] {
  const scene = normalizeMenuScene(p.menuScene)
  if (!scene) return {}
  return Object.fromEntries(
    menuCamPlan(scene, screens, assetOf).map((c) => {
      const sc = screens.find((s) => s.id === c.screen)!
      return [assetOf(sc), { tag: c.tag, blend: c.blend, func: c.func }]
    })
  )
}

export interface UmgWidgetResult {
  screen: string
  asset: string
  path: string
  layer: UiScreen['layer']
  /** created | exists | error */
  status: string
  /** Blueprint derleme durumu (BS_UP_TO_DATE vb.) */
  compile?: string
  actions: UmgAction[]
}

export interface UmgResult {
  widgets: UmgWidgetResult[]
  hud: { path: string; status: string; compile?: string; shows?: string[]; menu?: string | null; pause?: string | null } | null
  /** BP_AF_GameMode: projenin varsayılan GameMode'undan türer, HUD sınıfı BP_AF_HUD */
  game_mode?: { path: string; status: string; compile?: string; parent?: string; hud_class?: string } | null
  errors: string[]
  notes: string[]
  root: string
  via: string
}
