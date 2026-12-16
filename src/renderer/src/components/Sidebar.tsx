// SPDX-License-Identifier: AGPL-3.0-only
// Sol menü: gruplanmış, açılır kapanır bölümler; dar (yalnız simge) ve geniş görünüm. Grupların açık / kapalı hali
// ve menü genişliği hatırlanır. Ctrl+B menüyü daraltır / genişletir.
import { useEffect, useRef, useState } from 'react'
import { enPlural, L } from '../../../shared/i18n'
import { ForgeMark, Icon, type IconName } from './icons'
import type { Page } from '../App'
import { openMenuAt, type MenuEntry } from './ContextMenu'

export type Tier = 'open' | 'account' | 'desk'

export interface NavItem {
  id: Page
  label: string
  icon: IconName
}
export interface NavGroup {
  id: string
  /** Boş: başlıksız üst grup */
  label: string
  items: NavItem[]
}

const it = (id: Page, label: string, icon: IconName): NavItem => ({ id, label, icon })
/** Web sürümünde 'home' Atölye değil karşılama sayfasıdır */
const webBuild = !!import.meta.env.VITE_FORGE_CLOUD
export const NAV_GROUPS: NavGroup[] = [
  { id: 'top', label: '', items: [it('home', webBuild ? L('Başlangıç', 'Start', '开始') : L('Atölye', 'Workshop', '工作台'), 'home')] },
  {
    id: 'make',
    label: L('Üretim', 'Production', '生成'),
    items: [it('jobs', L('Üretim kuyruğu', 'Queue', '生成队列'), 'jobs'), it('pipeline', L('Hatlar', 'Pipelines', '生成管线'), 'flow'), it('library', L('Kütüphane', 'Library', '资产库'), 'library')]
  },
  {
    id: 'studios',
    label: L('Stüdyolar', 'Studios', '创作'),
    items: [
      it('anim', L('Animasyon', 'Animation', '动画'), 'anim'),
      it('sound', L('Ses Stüdyosu', 'Sound Studio', '音频'), 'sliders'),
      it('music', L('Müzik Odası', 'Music Room', '音乐'), 'music'),
      it('uistudio', L('Arayüz Stüdyosu', 'UI Studio', '界面'), 'uistudio'),
      it('texture', L('Doku Lab', 'Texture Lab', '纹理'), 'texture'),
      it('vfx', L('VFX Lab', 'VFX Lab', '特效'), 'fire'),
      it('pixel', L('Piksel', 'Pixel', '像素画'), 'pixel')
    ]
  },
  {
    id: 'story',
    label: L('Tasarım ve Hikâye', 'Design & Story', '设计与剧情'),
    items: [
      it('design', L('Oyun Tasarımı', 'Game Design', '游戏设计'), 'spark'),
      it('story', L('Hikâye Odası', 'Story Room', '故事'), 'quill'),
      it('world', L('Evren', 'World', '世界'), 'globe'),
      it('map', L('Harita Masası', 'Map Table', '地图'), 'map'),
      it('bible', L('Proje Kitabı', 'Project Bible', '项目设定集'), 'book')
    ]
  },
  {
    id: 'ship',
    label: L('Oyun ve Yayın', 'Game & Release', '游戏与发布'),
    items: [it('gamedata', L('Oyun Verisi', 'Game Data', '游戏数据'), 'list'), it('release', L('Yayın', 'Release', '发布'), 'check')]
  }
]

/** Sayfanın grubu (üst çubuktaki yol için) */
export const groupOf = (p: Page): NavGroup | undefined => NAV_GROUPS.find((g) => g.items.some((x) => x.id === p))

const read = <T,>(k: string, def: T): T => {
  try {
    const v = localStorage.getItem(k)
    return v ? (JSON.parse(v) as T) : def
  } catch {
    return def
  }
}
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v))
  } catch {
    /* depolama kapalı */
  }
}

export function Sidebar(props: {
  page: Page
  go: (p: Page) => void
  allowed: (p: Page) => boolean
  /** Web sürümünde masaüstünde çalışan sayfa: menüde işaretlenir, açılınca tanıtılır */
  desktopOnly?: (p: Page) => boolean
  /**
   * Web sürümü: sayfanın erişimi. open = tarayıcıda hemen; account = ücretsiz hesapla açılır; desk = masaüstü uygulamasında.
   * Verilirse menü öğeleri renklenir ve altta kısa bir açıklama (legend) görünür.
   */
  tier?: (p: Page) => Tier
  /** Açıklamada "ücretsiz hesapla" satırı (hesapsız kullanırken) */
  guest?: boolean
  canSettings: boolean
  running: number
  missingKeys: boolean
  updateWaiting: boolean
  projectName: string
  projectDir?: string
  assets: number
  /** Üretilmiş asset sayısı (proje kutusundaki özet) */
  produced: number
  /** Başka proje aç (yetki yoksa verilmez) */
  onSwitchProject?: () => void
  onLogo: () => void
}) {
  const [projOpen, setProjOpen] = useState(false)
  // Proje kutusu: projenin bölümlerine kısa yol + klasör / proje değiştirme
  const projectMenu = (el: HTMLElement) => {
    const go = (p: Page) => props.allowed(p) && (() => props.go(p))
    const nav = (p: Page, label: string, icon: IconName, hint?: string): MenuEntry => {
      const f = go(p)
      return f ? { label, icon, hint, onSelect: f } : null
    }
    setProjOpen(true)
    openMenuAt(
      el,
      [
        nav('library', L('Asset’ler', 'Assets', '资产'), 'library', `${props.produced}/${props.assets}`),
        nav('bible', L('Proje Kitabı', 'Project Bible', '项目设定集'), 'book'),
        nav('design', L('Oyun Tasarımı', 'Game Design', '游戏设计'), 'quill'),
        nav('jobs', L('Üretim kuyruğu', 'Production queue', '生成队列'), 'jobs', props.running ? L(`${props.running} sürüyor`, `${props.running} running`, `${props.running} 项运行中`) : undefined),
        'sep',
        !!props.projectDir && {
          label: L('Proje klasörünü aç', 'Open the project folder', '打开项目文件夹'),
          icon: 'folder',
          onSelect: () => void window.forge.openPath(props.projectDir!).catch(() => undefined)
        },
        props.onSwitchProject && { label: L('Başka proje aç…', 'Open another project…', '打开其他项目…'), icon: 'refresh', onSelect: props.onSwitchProject },
        props.canSettings && nav('settings', L('Proje ayarları', 'Project settings', '项目设置'), 'settings')
      ],
      'above',
      () => setProjOpen(false)
    )
  }
  const [narrow, setNarrow] = useState(() => read('forge.side.narrow', false))
  const [closed, setClosed] = useState<string[]>(() => read('forge.side.closed', []))
  useEffect(() => write('forge.side.narrow', narrow), [narrow])
  useEffect(() => write('forge.side.closed', closed), [closed])
  // Menü pencereye sığmıyorsa altta solma + ok: kaydırma çubuğu gizli olduğundan alttaki bölümler fark edilmiyordu
  const navRef = useRef<HTMLElement>(null)
  const [more, setMore] = useState(false)
  const measure = () => {
    const n = navRef.current
    if (n) setMore(n.scrollTop + n.clientHeight < n.scrollHeight - 6)
  }
  useEffect(() => {
    const n = navRef.current
    if (!n) return
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(n)
    if (n.firstElementChild) for (const c of n.children) ro.observe(c)
    // Grup açılıp kapanırken yükseklik geçişle değişir; geçiş bitince yeniden ölç
    const t = window.setTimeout(measure, 260)
    return () => {
      ro.disconnect()
      window.clearTimeout(t)
    }
  }, [closed, narrow])
  // Açık sayfa menüde hep görünsün: kısa pencerede menü kayıyorsa seçili öğeye kaydır
  useEffect(() => {
    const el = navRef.current?.querySelector<HTMLElement>('.side-item.active')
    el?.scrollIntoView({ block: 'nearest' })
  }, [props.page, narrow])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') {
        const el = e.target as HTMLElement
        if (el.closest?.('input, textarea, [contenteditable]')) return
        e.preventDefault()
        setNarrow((v) => !v)
      }
    }
    const t = () => setNarrow((v) => !v)
    window.addEventListener('keydown', k)
    window.addEventListener('forge:side-toggle', t)
    return () => {
      window.removeEventListener('keydown', k)
      window.removeEventListener('forge:side-toggle', t)
    }
  }, [])

  const tierOf = (id: Page): Tier | undefined => props.tier?.(id) ?? (props.desktopOnly?.(id) ? 'desk' : undefined)
  const badge = (id: Page) => (
    <>
      {tierOf(id) === 'desk' && (
        <span className="side-desk" title={L('Masaüstü uygulamasında çalışır', 'Runs in the desktop app', '在桌面应用中运行')}>
          <Icon name="monitor" size={11} />
        </span>
      )}
      {tierOf(id) === 'account' && (
        <span className="side-lock" title={L('Ücretsiz hesapla açılır', 'Opens with a free account', '使用免费账号打开')}>
          <Icon name="lock" size={11} />
        </span>
      )}
      {id === 'jobs' && props.running > 0 && <span className="side-badge">{props.running}</span>}
      {id === 'settings' && props.missingKeys && <span className="side-badge warn">!</span>}
      {id === 'settings' && !props.missingKeys && props.updateWaiting && <span className="side-badge">↑</span>}
    </>
  )
  const item = (n: NavItem) => (
    <button
      key={n.id}
      className={`side-item ${props.page === n.id ? 'active' : ''} ${tierOf(n.id) ? `tier-${tierOf(n.id)}` : ''}`}
      onClick={() => props.go(n.id)}
      title={narrow ? n.label : undefined}
      aria-current={props.page === n.id ? 'page' : undefined}
    >
      <Icon name={n.icon} size={narrow ? 20 : 17} />
      <span className="side-label">{n.label}</span>
      {badge(n.id)}
    </button>
  )
  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((x) => props.allowed(x.id)) })).filter((g) => g.items.length)

  return (
    <aside className={`side ${narrow ? 'narrow' : ''}`}>
      <div className="side-head">
        <button className="side-logo" onClick={props.onLogo} title={L('AssetForge', 'AssetForge', '造物工坊')}>
          <ForgeMark size={narrow ? 34 : 30} />
          <span className="side-brand">
            {L('AssetForge', 'AssetForge', '造物工坊')}
            <small>{L('Oyun asset fabrikası', 'Game asset factory', '游戏资产工坊')}</small>
          </span>
        </button>
      </div>

      <div className={`side-scroll-wrap ${more ? 'more' : ''}`}>
        <nav className="side-scroll" ref={navRef} onScroll={measure}>
          {groups.map((g) => {
            const open = narrow || !g.label || !closed.includes(g.id)
            const hasActive = g.items.some((x) => x.id === props.page)
            const busy = g.items.some((x) => x.id === 'jobs') && props.running > 0
            return (
              <div key={g.id} className={`side-group ${open ? 'open' : ''}`}>
                {g.label &&
                  (narrow ? (
                    <div className="side-sep" />
                  ) : (
                    <button className="side-gh" onClick={() => setClosed((c) => (c.includes(g.id) ? c.filter((x) => x !== g.id) : [...c, g.id]))} aria-expanded={open}>
                      <span>{g.label}</span>
                      {!open && (hasActive || busy) && <i className="side-dot" />}
                      {!open && <em>{g.items.length}</em>}
                      <Icon name="chevron" size={12} className="side-caret" />
                    </button>
                  ))}
                <div className="side-items">
                  <div>{g.items.map(item)}</div>
                </div>
              </div>
            )
          })}
        </nav>
        {more && (
          <button
            className="side-more"
            title={L('Menünün devamı', 'More of the menu', '更多菜单项')}
            aria-label={L('Menünün devamı', 'More of the menu', '更多菜单项')}
            onClick={() => navRef.current?.scrollBy({ top: 220, behavior: 'smooth' })}
          >
            <Icon name="chevron" size={14} />
          </button>
        )}
      </div>

      <div className="side-foot">
        {!narrow && props.tier && (
          <div className="side-legend" aria-label={L('Menüdeki renkler', 'Menu colours', '菜单配色')}>
            <span className="lg-open">
              <i />
              {L('Tarayıcında, hemen', 'In your browser, now', '在浏览器中直接使用')}
            </span>
            {props.guest && (
              <span className="lg-account">
                <Icon name="lock" size={11} />
                {L('Ücretsiz hesapla', 'With a free account', '使用免费账号')}
              </span>
            )}
            <span className="lg-desk">
              <Icon name="monitor" size={11} />
              {L('Masaüstü uygulamasında', 'In the desktop app', '在桌面应用中使用')}
            </span>
          </div>
        )}
        {!narrow && (
          <button
            className="side-proj"
            title={[props.projectDir, L('Proje menüsü (sağ tık da açar)', 'Project menu (right-click works too)', '项目菜单（也可右键打开）')].filter(Boolean).join(' · ')}
            aria-haspopup="menu"
            aria-expanded={projOpen}
            onClick={(e) => projectMenu(e.currentTarget)}
            onContextMenu={(e) => {
              e.preventDefault()
              projectMenu(e.currentTarget)
            }}
          >
            <Icon name="folder" size={14} />
            <span>
              <b>{props.projectName}</b>
              <small>
                {props.produced
                  ? L(`${props.produced}/${props.assets} asset üretildi`, `${props.produced}/${props.assets} assets produced`, `已生成 ${props.produced}/${props.assets} 项资产`)
                  : L(`${props.assets} asset`, `${props.assets} ${enPlural(props.assets, 'asset')}`, `${props.assets} 项资产`)}
                {props.running > 0 && <span className="side-proj-run"> · {L(`${props.running} sürüyor`, `${props.running} running`, `${props.running} 项运行中`)}</span>}
              </small>
            </span>
            <Icon name="chevron" size={12} className="side-proj-caret" />
          </button>
        )}
        {props.canSettings && props.allowed('settings') && item({ id: 'settings', label: L('Ayarlar', 'Settings', '设置'), icon: 'settings' })}
        <button
          className="side-collapse"
          onClick={() => setNarrow((v) => !v)}
          title={narrow ? L('Menüyü genişlet (Ctrl+B)', 'Expand the menu (Ctrl+B)', '展开菜单（Ctrl+B）') : L('Menüyü daralt (Ctrl+B)', 'Collapse the menu (Ctrl+B)', '折叠菜单（Ctrl+B）')}
        >
          <Icon name="chevron" size={14} className={narrow ? 'flip-r' : 'flip-l'} />
          <span className="side-label">{L('Daralt', 'Collapse', '折叠')}</span>
        </button>
      </div>
    </aside>
  )
}
