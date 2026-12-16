// SPDX-License-Identifier: AGPL-3.0-only
// Komut paleti (Ctrl+K): sayfalar, sekmeler, ayar bölümleri, asset'ler ve sık eylemler tek kutudan. Yazdıkça bulanık
// arama (Türkçe harfler fark etmez, "sst" → Ses Stüdyosu), ok tuşları ve Enter; boşken son kullanılanlar üstte.
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { L } from '../../../shared/i18n'
import { rank, type Ranked } from '../../../shared/fuzzy'
import type { AssetSpec } from '../../../shared/types'
import type { Page } from '../App'
import { Icon, type IconName } from './icons'
import { KIND_THEME } from './KindArt'
import { NAV_GROUPS } from './Sidebar'

export interface Command {
  id: string
  title: string
  /** Sağda soluk yazılan bağlam (grup, tür, kısayol) */
  hint?: string
  keywords?: string
  icon: IconName
  section: string
  boost?: number
  run: () => void
}

/** Bir sayfanın sekmesi: sayfa açılınca okuduğu tercih anahtarı */
interface TabDef {
  page: Page
  key: string
  value: string
  label: string
  icon: IconName
  keywords?: string
}

const TABS: TabDef[] = [
  { page: 'sound', key: 'forge.sound.tab', value: 'mix', label: L('Miks', 'Mix', '混音'), icon: 'sliders', keywords: 'mixer track kanal parça' },
  { page: 'sound', key: 'forge.sound.tab', value: 'loops', label: L('Ritim Makinesi', 'Beat Maker', '节拍'), icon: 'beat', keywords: 'beat drum davul loop sequencer' },
  { page: 'sound', key: 'forge.sound.tab', value: 'sfx', label: L('Efekt Lab', 'SFX Lab', '音效'), icon: 'bolt', keywords: 'sfx efekt retro jump coin' },
  { page: 'sound', key: 'forge.sound.tab', value: 'amb', label: L('Ortam Sesi', 'Ambience', '环境音'), icon: 'waves', keywords: 'ambience yağmur rüzgâr rain wind fire ateş' },
  { page: 'design', key: 'forge.design.tab', value: 'core', label: L('Özet', 'Core', '概览'), icon: 'spark', keywords: 'pitch mekanik mechanics sütun pillar' },
  { page: 'design', key: 'forge.design.tab', value: 'loops', label: L('Döngüler', 'Loops', '循环'), icon: 'refresh', keywords: 'core loop oynanış gameplay' },
  { page: 'design', key: 'forge.design.tab', value: 'story', label: L('Hikâye', 'Story', '故事'), icon: 'quill', keywords: 'perde act karakter character' },
  { page: 'design', key: 'forge.design.tab', value: 'screens', label: L('Arayüz', 'Screens', '界面'), icon: 'grid', keywords: 'ui hud menü ekran screen' },
  { page: 'design', key: 'forge.design.tab', value: 'unreal', label: 'Unreal', icon: 'cube', keywords: 'umg gdd agent skill' },
  { page: 'bible', key: 'forge.bible.tab', value: 'identity', label: L('Kimlik ve atmosfer', 'Identity and mood', '定位与氛围'), icon: 'spark', keywords: 'tür genre sanat art lore' },
  { page: 'bible', key: 'forge.bible.tab', value: 'tech', label: L('Teknik kurallar', 'Technical rules', '技术规范'), icon: 'settings', keywords: 'poly tri texture çözünürlük naming adlandırma' },
  { page: 'bible', key: 'forge.bible.tab', value: 'voices', label: L('Ses kadrosu', 'Voice cast', '配音阵容'), icon: 'sound', keywords: 'voice seslendirme elevenlabs' },
  { page: 'bible', key: 'forge.bible.tab', value: 'categories', label: L('Kategoriler', 'Categories', '类别'), icon: 'grid' },
  { page: 'bible', key: 'forge.bible.tab', value: 'palette', label: L('Palet ve malzeme', 'Palette and materials', '调色板与材质'), icon: 'texture', keywords: 'renk color material' },
  { page: 'story', key: 'forge.story.tab', value: 'desk', label: L('Yazı masası', 'Writing desk', '写作台'), icon: 'quill', keywords: 'bölüm chapter' },
  { page: 'story', key: 'forge.story.tab', value: 'board', label: L('Mantar pano', 'Cork board', '软木板'), icon: 'grid', keywords: 'kart card board' },
  { page: 'story', key: 'forge.story.tab', value: 'loops', label: L('Döngüler', 'Loops', '循环'), icon: 'refresh' },
  { page: 'release', key: 'forge.release.tab', value: 'license', label: L('Lisans ve beyan', 'License and disclosure', '许可证与披露'), icon: 'book', keywords: 'steam ai disclosure lisans' },
  { page: 'release', key: 'forge.release.tab', value: 'pack', label: L('Satış paketi', 'Sales pack', '销售包'), icon: 'cube', keywords: 'fab marketplace' },
  { page: 'release', key: 'forge.release.tab', value: 'store', label: L('Mağaza görselleri', 'Store art', '商店素材'), icon: 'image', keywords: 'capsule kapsül' },
  { page: 'release', key: 'forge.release.tab', value: 'trailer', label: L('Fragman', 'Trailer', '预告片'), icon: 'play', keywords: 'video' },
  { page: 'release', key: 'forge.release.tab', value: 'build', label: L('Oyun derlemesi', 'Game build', '游戏构建'), icon: 'bolt', keywords: 'package paketle exe' },
  { page: 'anim', key: 'forge.animMode', value: 'systems', label: L('Animasyon sistemleri', 'Animation systems', '动画系统'), icon: 'anim', keywords: 'blend space montage motion matching' },
  { page: 'anim', key: 'forge.animMode', value: 'clips', label: L('Hareket klipleri', 'Motion clips', '动画片段'), icon: 'anim', keywords: 'kimodo text to motion' }
]

const SETTINGS: { id: string; label: string; icon: IconName; keywords?: string }[] = [
  { id: 'account', label: L('Hesabım', 'My account', '我的账号'), icon: 'user', keywords: 'üyelik giriş sign in' },
  { id: 'connect', label: L('Hesaplar ve API', 'Accounts and API', '账号与 API'), icon: 'link', keywords: 'api key anahtar meshy elevenlabs anthropic' },
  { id: 'models', label: L('Yapay zekâ modelleri', 'AI models', 'AI 模型'), icon: 'spark', keywords: 'llm claude codex openai model' },
  { id: 'project', label: L('Genel ve proje', 'General and project', '常规与项目'), icon: 'folder', keywords: 'dil language klasör folder 中文 界面语言 项目文件夹' },
  { id: 'tools', label: L('Yerel araçlar', 'Local tools', '本地工具'), icon: 'terminal', keywords: 'blender comfyui krita gimp aseprite' },
  { id: 'anim', label: L('Animasyon', 'Animation', '动画'), icon: 'anim', keywords: 'kimodo' },
  { id: 'unreal', label: 'Unreal', icon: 'cube', keywords: 'ue5 editör plugin' },
  { id: 'mcp', label: L('MCP ve dış araçlar', 'MCP and external tools', 'MCP 与外部工具'), icon: 'terminal', keywords: 'claude desktop agent' },
  { id: 'web', label: L('Web ve paylaşım', 'Web and sharing', '网页与共享'), icon: 'globe', keywords: 'ekip team davet invite' },
  { id: 'about', label: L('Hakkında ve güncellemeler', 'About and updates', '关于'), icon: 'info', keywords: 'sürüm version update güncelle' }
]

const RECENT_KEY = 'forge.cmdk.recent'
const readRecent = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 6) : []
  } catch {
    return []
  }
}
const pushRecent = (id: string) => {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...readRecent().filter((x) => x !== id)].slice(0, 6)))
  } catch {
    /* depolama kapalı */
  }
}

/** Komut listesini kurar (App içinden; gezinme ve eylemler dışarıdan gelir) */
export function buildCommands(o: {
  allowed: (p: Page) => boolean
  canSettings: boolean
  go: (p: Page) => void
  openTab: (page: Page, key: string, value: string) => void
  openSettings: (section: string) => void
  openAsset: (a: AssetSpec) => void
  assets: AssetSpec[]
  actions: Command[]
}): Command[] {
  const out: Command[] = []
  const pageLabel = new Map<Page, string>()
  for (const g of NAV_GROUPS)
    for (const it of g.items) {
      pageLabel.set(it.id, it.label)
      if (!o.allowed(it.id)) continue
      out.push({ id: `page:${it.id}`, title: it.label, hint: g.label || undefined, icon: it.icon, section: L('Sayfalar', 'Pages', '页面'), boost: 30, run: () => o.go(it.id) })
    }
  if (o.canSettings && o.allowed('settings')) {
    out.push({ id: 'page:settings', title: L('Ayarlar', 'Settings', '设置'), icon: 'settings', section: L('Sayfalar', 'Pages', '页面'), boost: 30, run: () => o.go('settings') })
    for (const s of SETTINGS)
      out.push({
        id: `set:${s.id}`,
        title: `${L('Ayarlar', 'Settings', '设置')} › ${s.label}`,
        keywords: s.keywords,
        icon: s.icon,
        section: L('Bölümler', 'Sections', '分区'),
        boost: 10,
        run: () => o.openSettings(s.id)
      })
  }
  for (const t of TABS) {
    if (!o.allowed(t.page)) continue
    out.push({
      id: `tab:${t.page}:${t.value}`,
      title: `${pageLabel.get(t.page) ?? t.page} › ${t.label}`,
      keywords: t.keywords,
      icon: t.icon,
      section: L('Bölümler', 'Sections', '分区'),
      boost: 15,
      run: () => o.openTab(t.page, t.key, t.value)
    })
  }
  out.push(...o.actions)
  if (o.allowed('library'))
    for (const a of o.assets)
      out.push({
        id: `asset:${a.id}`,
        title: a.name || a.id,
        hint: KIND_THEME[a.kind]?.label ?? a.kind,
        keywords: `${a.id} ${a.category ?? ''}`,
        icon: 'cube',
        section: L('Asset’ler', 'Assets', '资产'),
        run: () => o.openAsset(a)
      })
  return out
}

function Highlight({ text, hits }: { text: string; hits: number[] }) {
  if (!hits.length) return <>{text}</>
  const set = new Set(hits)
  const parts: { s: string; on: boolean }[] = []
  for (let i = 0; i < text.length; i++) {
    const on = set.has(i)
    const last = parts[parts.length - 1]
    if (last && last.on === on) last.s += text[i]
    else parts.push({ s: text[i], on })
  }
  return <>{parts.map((p, i) => (p.on ? <mark key={i}>{p.s}</mark> : <Fragment key={i}>{p.s}</Fragment>))}</>
}

export function CommandPalette({ open, onClose, commands }: { open: boolean; onClose: () => void; commands: Command[] }) {
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    setQ('')
    setActive(0)
    const t = setTimeout(() => input.current?.focus(), 0)
    return () => clearTimeout(t)
  }, [open])

  // Boşken: son kullanılanlar, sonra sayfalar; yazınca: tüm komutlar puana göre (asset'ler en fazla 8)
  const rows = useMemo((): (Ranked<Command> & { section: string })[] => {
    if (!q.trim()) {
      const byId = new Map(commands.map((c) => [c.id, c]))
      const recent = readRecent()
        .map((id) => byId.get(id))
        .filter((c): c is Command => !!c)
      const rest = commands.filter((c) => c.id.startsWith('page:') && !recent.includes(c))
      return [
        ...recent.map((item) => ({ item, score: 0, hits: [], section: L('Son kullanılanlar', 'Recent', '最近使用') })),
        ...rest.map((item) => ({ item, score: 0, hits: [], section: item.section })),
        ...commands.filter((c) => c.id.startsWith('act:') && !recent.includes(c)).map((item) => ({ item, score: 0, hits: [], section: item.section }))
      ]
    }
    const ranked = rank(q, commands, 80)
    const assetIds = new Set(
      ranked
        .filter((r) => r.item.id.startsWith('asset:'))
        .slice(0, 8)
        .map((r) => r.item.id)
    )
    return ranked
      .filter((r) => !r.item.id.startsWith('asset:') || assetIds.has(r.item.id))
      .slice(0, 40)
      .map((r) => ({ ...r, section: r.item.section }))
  }, [q, commands])

  useEffect(() => setActive(0), [q])
  useEffect(() => {
    list.current?.querySelector('.cmdk-item.on')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  if (!open) return null
  const run = (c: Command | undefined) => {
    if (!c) return
    pushRecent(c.id)
    onClose()
    c.run()
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => (rows.length ? (a + 1) % rows.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => (rows.length ? (a - 1 + rows.length) % rows.length : 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      run(rows[active]?.item)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    }
  }

  return createPortal(
    <div className="cmdk-back" onMouseDown={onClose}>
      <div className="cmdk" role="dialog" aria-label={L('Komut paleti', 'Command palette', '命令面板')} onMouseDown={(e) => e.stopPropagation()} onKeyDown={onKey}>
        <div className="cmdk-input">
          <Icon name="search" size={17} />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={L('Sayfa, sekme, ayar ya da asset ara…', 'Search pages, tabs, settings or assets…', '搜索页面、标签、设置或资产…')}
            aria-controls="cmdk-list"
            aria-activedescendant={rows[active] ? `cmdk-${active}` : undefined}
          />
          <kbd>Esc</kbd>
        </div>
        <div className="cmdk-list" id="cmdk-list" role="listbox" ref={list}>
          {rows.length === 0 && (
            <div className="cmdk-none">
              <Icon name="search" size={22} />
              <span>{L(`"${q}" için sonuç yok`, `No results for "${q}"`, `未找到“${q}”相关的结果`)}</span>
            </div>
          )}
          {rows.map((r, i) => {
            // Bölüm başlığı: yalnız bölüm değiştiğinde
            const head = rows[i - 1]?.section !== r.section ? r.section : ''
            return (
              <Fragment key={`${r.section}:${r.item.id}`}>
                {head && <div className="cmdk-sec">{head}</div>}
                <button
                  id={`cmdk-${i}`}
                  role="option"
                  aria-selected={i === active}
                  className={`cmdk-item ${i === active ? 'on' : ''}`}
                  onMouseMove={() => i !== active && setActive(i)}
                  onClick={() => run(r.item)}
                >
                  <span className="cmdk-ic">
                    <Icon name={r.item.icon} size={15} />
                  </span>
                  <span className="cmdk-title">
                    <Highlight text={r.item.title} hits={r.hits} />
                  </span>
                  {r.item.hint && <span className="cmdk-hint">{r.item.hint}</span>}
                  <span className="cmdk-enter">↵</span>
                </button>
              </Fragment>
            )
          })}
        </div>
        <div className="cmdk-foot">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> {L('seç', 'select', '选择')}
          </span>
          <span>
            <kbd>↵</kbd> {L('aç', 'open', '打开')}
          </span>
          <span>
            <kbd>Ctrl</kbd>
            <kbd>K</kbd> {L('aç / kapat', 'toggle', '切换')}
          </span>
        </div>
      </div>
    </div>,
    document.body
  )
}
