// SPDX-License-Identifier: AGPL-3.0-only
// Ayarlar → Hızlı bağlantı: yapay zekâ servisleri kategori kategori (shared/aiCatalog.ts), her birinin en iyi olduğu alanla.
// "Bağlan": servisin anahtar sayfası tarayıcıda açılır, kopyalanan anahtar panodan yakalanır, doğrulanır ve şifreli
// kaydedilir. Bu bilgisayarda çalışanlar Ayarlar'ın ilgili bölümünü, AssetForge'un içindekiler kendi sayfasını açar;
// henüz bağlanmayanlar yalnızca bilgi ve site bağlantısıdır. Üstte arama ve kategori süzgeci.
import { CardHead } from './overlay'
import { useEffect, useMemo, useState } from 'react'
import type { ConnectEvent, ConnectService } from '../../../shared/types'
import { CATALOG, CATALOG_GROUPS, isLlmKeyService, llmServiceOf, searchCatalog, type CatalogEntry, type CatalogGroup } from '../../../shared/aiCatalog'
import { useStore } from '../store'
import { useNav, type Page } from '../App'
import { Icon, type IconName } from './icons'

import { L } from '../../../shared/i18n'

const GROUP_ICON: Record<CatalogGroup, IconName> = {
  llm: 'chat',
  model3d: 'cube',
  image: 'image',
  sfx: 'sound',
  music: 'music',
  voice: 'waves',
  anim: 'anim'
}

/** AssetForge'un içindeki araçların sayfası */
const BUILTIN_PAGE: Record<string, Page> = { 'music-room': 'music', 'sound-studio': 'sound' }

/** Rozet için kısa ad: "Claude Code (bu bilgisayar)" → "Claude Code" (tam adı rozetin ipucunda) */
const shortName = (name: string): string => name.replace(/\s*\([^)]*\)\s*$/, '')

export default function QuickConnect() {
  const { settings, setSettings, toast } = useStore()
  const nav = useNav()
  const s = settings!
  const [ev, setEv] = useState<ConnectEvent | null>(null)
  /** Bağlantının başlatıldığı kart (aynı servis birden çok kartta olabilir: Meshy 3D / görsel / animasyon) */
  const [from, setFrom] = useState('')
  const [q, setQ] = useState('')
  const [group, setGroup] = useState<CatalogGroup | 'all'>('all')
  const groups = useMemo(() => CATALOG_GROUPS(), [])
  const all = useMemo(() => CATALOG(), [])
  /** Başka bir sayfadaki "Bağla" düğmesinden gelindi: o servisin kartı gösterilip vurgulanır */
  const [focus, setFocus] = useState('')

  useEffect(() => {
    const show = (service: string) => {
      const e = all.find((x) => x.connect === service && x.status === 'ready')
      if (!e) return
      setQ('')
      setGroup('all')
      setFocus(e.id)
      window.setTimeout(() => document.getElementById(`qc-${e.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150)
      window.setTimeout(() => setFocus(''), 2600)
    }
    try {
      const pending = sessionStorage.getItem('forge.qcFocus')
      if (pending) {
        sessionStorage.removeItem('forge.qcFocus')
        show(pending)
      }
    } catch {
      /* depolama kapalı */
    }
    const on = (ev: Event) => {
      try {
        sessionStorage.removeItem('forge.qcFocus')
      } catch {
        /* depolama kapalı */
      }
      show(String((ev as CustomEvent).detail ?? ''))
    }
    window.addEventListener('forge:qc-focus', on)
    return () => window.removeEventListener('forge:qc-focus', on)
  }, [all])

  useEffect(
    () =>
      window.forge.connect.onEvent(async (e) => {
        setEv(e)
        if (e.phase === 'done') {
          setSettings(await window.forge.settings.get())
          toast(e.message, 'ok')
        }
      }),
    [setSettings, toast]
  )

  // Claude anahtarı yokken görevler bu bilgisayardaki CLI'da çalışıyor olabilir: kart bunu söyler
  const cliInUse = s.llmProviders.find((p) => p.kind === 'cli' && Object.values(s.llmRoles).includes(p.id))
  const connected = (id: ConnectService): boolean => {
    if (id === 'openrouter') return s.llmProviders.some((p) => p.baseUrl.includes('openrouter.ai') && p.hasKey)
    if (isLlmKeyService(id)) return s.llmProviders.some((p) => p.kind === 'openai' && llmServiceOf(p.baseUrl) === id && p.hasKey)
    return s.hasKeys[id]
  }

  const start = async (e: CatalogEntry) => {
    const id = e.connect!
    setFrom(e.id)
    setEv({ service: id, phase: 'waiting', message: L('Tarayıcı açılıyor…', 'Opening the browser…', '正在打开浏览器…') })
    try {
      await window.forge.connect.start(id)
    } catch (err) {
      setEv({ service: id, phase: 'error', message: (err as Error).message })
    }
  }

  const jump = (e: CatalogEntry) => {
    if (e.jump === 'clis') {
      document.querySelector('.agent-clis')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    window.dispatchEvent(new CustomEvent('forge:settings-section', { detail: e.jump }))
  }

  const busy = ev && (ev.phase === 'waiting' || ev.phase === 'checking' || ev.pending) ? ev.service : null
  const found = searchCatalog(all, q, groups)
  const shown = found.filter((e) => group === 'all' || e.group === group)
  const count = (g: CatalogGroup | 'all') => found.filter((e) => g === 'all' || e.group === g).length
  // Claude, anahtar yerine Claude Code / Codex aboneliğiyle kullanılıyorsa da bağlı sayılır (kartında "✓ … ile" yazar)
  const linked = new Set(all.filter((e) => e.status === 'ready' && (connected(e.connect!) || (e.connect === 'anthropic' && !!cliInUse))).map((e) => e.connect)).size

  const chip = (e: CatalogEntry) => {
    if (e.status === 'ready') {
      if (connected(e.connect!)) return <span className="chip ok">{L('✓ bağlı', '✓ connected', '✓ 已连接')}</span>
      if (e.connect === 'anthropic' && cliInUse)
        return (
          <span className="chip ok" title={L(`${cliInUse.name} kullanılıyor`, `Using ${cliInUse.name}`, `正在使用 ${cliInUse.name}`)}>
            {L(`✓ ${shortName(cliInUse.name)} ile`, `✓ via ${shortName(cliInUse.name)}`, `✓ 通过 ${shortName(cliInUse.name)}`)}
          </span>
        )
      return <span className="chip">{L('bağlı değil', 'not connected', '未连接')}</span>
    }
    if (e.status === 'local') return <span className="chip cyan">{L('bu bilgisayarda', 'on this computer', '在这台电脑上')}</span>
    if (e.status === 'builtin') return <span className="chip ok">{L('✓ AssetForge içinde', '✓ built in', '✓ 内置')}</span>
    return <span className="chip qc-soon">{L('henüz bağlanmıyor', 'not connected yet', '尚未连接')}</span>
  }

  const card = (e: CatalogEntry) => {
    const on = e.status === 'ready' && connected(e.connect!)
    const mine = e.connect && ev?.service === e.connect && from === e.id ? ev : null
    const active = !!e.connect && busy === e.connect && from === e.id
    return (
      <div key={e.id} id={`qc-${e.id}`} className={`qc-card st-${e.status} ${on ? 'on' : ''} ${active ? 'active' : ''} ${focus === e.id ? 'focus' : ''}`}>
        <div className="qc-head">
          <div className="qc-name">
            <b>{e.name}</b>
            <span className="dim small">{e.maker}</span>
          </div>
          {chip(e)}
        </div>
        {e.pick && (
          <span className="qc-pick small" title={L('Bu alanda başlamak için önerilen', 'Recommended to start with in this area', '推荐作为该领域的入门选择')}>
            ★ {L('Başlamak için', 'Start here', '从这里开始')}
          </span>
        )}
        <div className="qc-what small">{e.what}</div>
        <ul className="qc-best">
          {e.best.map((b) => (
            <li key={b}>
              <Icon name="check" size={11} />
              <span>{b}</span>
            </li>
          ))}
        </ul>
        {e.note && (
          <div className="qc-note small">
            <Icon name="info" size={12} />
            <span>{e.note}</span>
          </div>
        )}
        {mine && mine.phase !== 'done' && mine.phase !== 'canceled' && (
          <div className={`qc-status small ${mine.phase === 'error' ? 'err' : ''}`}>
            {active && <span className="spinner" />} {mine.message}
          </div>
        )}
        <div className="qc-actions">
          {e.status === 'ready' &&
            (active ? (
              <>
                <button
                  className="btn"
                  disabled={mine?.phase === 'checking'}
                  title={L(
                    'Anahtarı kopyaladınız ama yakalanmadıysa panodaki metni şimdi doğrular',
                    'If you copied the key but it was not picked up, checks the clipboard text now',
                    '密钥已复制但未自动识别时，点击可立即检查剪贴板内容'
                  )}
                  onClick={() => window.forge.connect.tryClipboard()}
                >
                  {L('Panodakini dene', 'Try clipboard', '读取剪贴板')}
                </button>
                <button className="btn ghost" onClick={() => window.forge.connect.cancel()}>
                  {L('İptal', 'Cancel', '取消')}
                </button>
              </>
            ) : (
              <button className={`btn ${on ? '' : 'primary'}`} disabled={!!busy} onClick={() => start(e)}>
                {on ? L('Yeniden bağla', 'Reconnect', '重新连接') : e.connect === 'openrouter' ? L('Giriş yap ve bağlan', 'Sign in and connect', '登录并连接') : L('Bağlan', 'Connect', '连接')}
              </button>
            ))}
          {e.status === 'local' && (
            <button className="btn" onClick={() => jump(e)}>
              <Icon name="settings" size={13} /> {e.jump === 'clis' ? L('Yukarıda gör', 'See above', '见上文') : L('Ayarlarda aç', 'Open in Settings', '在设置中打开')}
            </button>
          )}
          {e.status === 'builtin' && BUILTIN_PAGE[e.id] && (
            <button className="btn" onClick={() => nav.go(BUILTIN_PAGE[e.id])}>
              <Icon name="play" size={13} /> {L('Aç', 'Open', '打开')}
            </button>
          )}
          <a
            className={`btn ${e.status === 'planned' ? '' : 'ghost icon-only'}`}
            href={e.url}
            target="_blank"
            rel="noreferrer"
            title={L('Sitesini aç', 'Open its website', '打开网站')}
            aria-label={L(`${e.name} sitesini aç`, `Open the ${e.name} website`, `打开 ${e.name} 网站`)}
          >
            {e.status === 'planned' ? L('Siteyi aç ↗', 'Open site ↗', '打开网站 ↗') : '↗'}
          </a>
        </div>
      </div>
    )
  }

  return (
    <section className="card qc">
      <CardHead
        title={L('Hızlı bağlantı', 'Quick connect', '快速连接')}
        desc={L(
          '“Bağlan”a basın: servisin sayfası tarayıcıda açılır. Giriş yapıp anahtarı kopyalamanız yeterli (sayfadaki Kopyala düğmesi de Ctrl+C de olur) — AssetForge panodan yakalar, doğrular ve şifreli kaydeder. Yakalanmazsa “Panodakini dene”ye basın ya da aşağıdaki alanlara elle yapıştırın.',
          'Press “Connect”: the service’s page opens in the browser. Sign in and copy the key (the page’s Copy button or Ctrl+C both work) — AssetForge picks it up from the clipboard, checks it and saves it encrypted. If it is not picked up, press “Try clipboard” or paste it into the fields below.',
          '点击“连接”：服务页面会在浏览器中打开。登录并复制密钥（页面上的“复制”按钮或 Ctrl+C 都可以）——造物工坊会从剪贴板获取密钥，验证后加密保存。如果没有自动识别，请点击“读取剪贴板”，或手动粘贴到下方输入框。'
        )}
      />
      <div className="qc-bar">
        <label className="qc-search">
          <Icon name="search" size={15} />
          <input
            type="search"
            value={q}
            onChange={(x) => setQ(x.target.value)}
            placeholder={L('Ara: müzik, 3D, ücretsiz, yerel, Gemini …', 'Search: music, 3D, free, local, Gemini …', '搜索：音乐、3D、免费、本地、Gemini…')}
            aria-label={L('Servislerde ara', 'Search services', '搜索服务')}
          />
          {q && (
            <button className="qc-clear" onClick={() => setQ('')} aria-label={L('Aramayı temizle', 'Clear search', '清除搜索')}>
              <Icon name="x" size={13} />
            </button>
          )}
        </label>
        <span className="qc-sum small">{L(`${linked} servis bağlı`, `${linked} ${linked === 1 ? 'service' : 'services'} connected`, `${linked} 个${linked === 1 ? '服务' : '服务'}已连接`)}</span>
      </div>
      <div className="qc-filters" role="tablist" aria-label={L('Kategori', 'Category', '类别')}>
        {(['all', ...groups.map((g) => g.id)] as (CatalogGroup | 'all')[]).map((g) => {
          const n = count(g)
          const info = groups.find((x) => x.id === g)
          return (
            <button key={g} role="tab" aria-selected={group === g} className={`qc-filter ${group === g ? 'on' : ''}`} disabled={!n && group !== g} onClick={() => setGroup(g)}>
              {g !== 'all' && <Icon name={GROUP_ICON[g]} size={13} />}
              {info?.title ?? L('Tümü', 'All', '全部')}
              <i>{n}</i>
            </button>
          )
        })}
      </div>
      <div className="qc-legend small">
        <span className="lg-ready">{L('Bağlanır ve kullanılır', 'Connects and is used', '已连接并可使用')}</span>
        <span className="lg-local">{L('Bu bilgisayarda çalışır', 'Runs on this computer', '在这台电脑上运行')}</span>
        <span className="lg-builtin">{L('AssetForge’un içinde', 'Built into AssetForge', '内置于造物工坊')}</span>
        <span className="lg-planned">{L('Henüz bağlanmıyor: bilgi ve site', 'Not connected yet: info and website', '尚未接入：仅提供信息与网站链接')}</span>
      </div>
      {groups.map((g) => {
        const list = shown.filter((e) => e.group === g.id)
        if (!list.length) return null
        return (
          <div key={g.id} className="qc-group">
            <div className="qc-group-head">
              <span className="qc-group-ic">
                <Icon name={GROUP_ICON[g.id]} size={15} />
              </span>
              <b>{g.title}</b>
              <span className="dim small">{g.desc}</span>
            </div>
            <div className="qc-grid">{list.map(card)}</div>
          </div>
        )
      })}
      {!shown.length && (
        <div className="qc-empty">
          <Icon name="search" size={18} />
          <span>{L(`“${q}” için servis bulunamadı`, `No service found for “${q}”`, `未找到与“${q}”匹配的服务`)}</span>
          <button
            className="btn ghost"
            onClick={() => {
              setQ('')
              setGroup('all')
            }}
          >
            {L('Hepsini göster', 'Show all', '全部显示')}
          </button>
        </div>
      )}
    </section>
  )
}
