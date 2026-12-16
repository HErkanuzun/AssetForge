// SPDX-License-Identifier: AGPL-3.0-only
import { createContext, Fragment, lazy, Suspense, useContext, useEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'
import AssistantPanel from './components/AssistantPanel'
import ProductionPip from './components/ProductionPip'
import { pipSession } from '../../shared/pipView'
import { useAccount } from './components/AccountGate'
import { ConfirmHost, Tip } from './components/overlay'
import { NeedsHost } from './components/Needs'
import { refreshNeeds } from './needs'
import { ContextMenuHost } from './components/ContextMenu'
import { PageBoundary } from './components/ErrorBoundary'
import { settingsSectionOf } from './settingsLink'
import { CloudProjectsModal } from './components/CloudCard'
import { CLOUD_PAGES, desktopOnlyMessage } from './cloud/desktopOnly'
import { Icon } from './components/icons'
import GuestNudge from './components/GuestNudge'
import DesktopPreview from './components/DesktopPreview'
import { TrialChip } from './components/Trial'
import { Sidebar, groupOf } from './components/Sidebar'
import { CommandPalette, buildCommands, type Command } from './components/CommandPalette'
import BriefPage from './pages/BriefPage'
import HomePage from './pages/HomePage'
import WebHome from './components/WebHome'
import { bootDone } from './boot'
import { updatePending, useUpdate } from './components/UpdateCard'
import { useStore } from './store'
import type { WebRole } from '../../shared/types'

import { L } from '../../shared/i18n'
import { docsUrl } from '../../shared/docs'

// Atölye (ana sayfa) ve brif hemen yüklenir; diğer sayfalar açıldıklarında ayrı dosyadan gelir (3D önizleme, hat
// düzenleyici, müzik motoru gibi ağır kütüphaneler açılışı yavaşlatmasın)
const PAGE_LOADERS = {
  AnimPage: () => import('./pages/AnimPage'),
  BiblePage: () => import('./pages/BiblePage'),
  DesignPage: () => import('./pages/DesignPage'),
  StoryPage: () => import('./pages/StoryPage'),
  SoundPage: () => import('./pages/SoundPage'),
  TexturePage: () => import('./pages/TexturePage'),
  VfxPage: () => import('./pages/VfxPage'),
  MusicPage: () => import('./pages/MusicPage'),
  UiStudioPage: () => import('./pages/UiStudioPage'),
  PixelPage: () => import('./pages/PixelPage'),
  WorldPage: () => import('./pages/WorldPage'),
  MapPage: () => import('./pages/MapPage'),
  GameDataPage: () => import('./pages/GameDataPage'),
  ReleasePage: () => import('./pages/ReleasePage'),
  JobsPage: () => import('./pages/JobsPage'),
  LibraryPage: () => import('./pages/LibraryPage'),
  PipelinePage: () => import('./pages/PipelinePage'),
  SettingsPage: () => import('./pages/SettingsPage')
}
const AnimPage = lazy(PAGE_LOADERS.AnimPage)
const BiblePage = lazy(PAGE_LOADERS.BiblePage)
const DesignPage = lazy(PAGE_LOADERS.DesignPage)
const StoryPage = lazy(PAGE_LOADERS.StoryPage)
const SoundPage = lazy(PAGE_LOADERS.SoundPage)
const TexturePage = lazy(PAGE_LOADERS.TexturePage)
const VfxPage = lazy(PAGE_LOADERS.VfxPage)
const MusicPage = lazy(PAGE_LOADERS.MusicPage)
const UiStudioPage = lazy(PAGE_LOADERS.UiStudioPage)
const PixelPage = lazy(PAGE_LOADERS.PixelPage)
const WorldPage = lazy(PAGE_LOADERS.WorldPage)
const MapPage = lazy(PAGE_LOADERS.MapPage)
const GameDataPage = lazy(PAGE_LOADERS.GameDataPage)
const ReleasePage = lazy(PAGE_LOADERS.ReleasePage)
const JobsPage = lazy(PAGE_LOADERS.JobsPage)
const LibraryPage = lazy(PAGE_LOADERS.LibraryPage)
const PipelinePage = lazy(PAGE_LOADERS.PipelinePage)
const SettingsPage = lazy(PAGE_LOADERS.SettingsPage)
/** Açılıştan sonra boşta: sayfa dosyaları önceden yüklenir, sayfa değiştirmek beklemesin */
function preloadPages() {
  for (const load of Object.values(PAGE_LOADERS)) void load().catch(() => undefined)
}
const ROLE_LABEL: Record<WebRole, string> = { owner: L('Sahip', 'Owner', '所有者'), editor: L('Editör', 'Editor', '编辑者'), viewer: L('İzleyici', 'Viewer', '查看者') }

export type Page =
  | 'home'
  | 'library'
  | 'anim'
  | 'sound'
  | 'texture'
  | 'vfx'
  | 'music'
  | 'uistudio'
  | 'pixel'
  | 'pipeline'
  | 'jobs'
  | 'design'
  | 'story'
  | 'world'
  | 'map'
  | 'gamedata'
  | 'release'
  | 'bible'
  | 'settings'

interface Nav {
  page: Page
  go: (p: Page) => void
  /** Atölye'de bir brief aç (isteğe bağlı ilk mesajla) */
  openBrief: (id: string, firstMessage?: string) => void
  briefId?: string
  /** Yapımcı panelini aç */
  openAssistant: () => void
  /** Ayarları belirli bir bölümde aç (ör. 'connect' = Hesaplar ve API) */
  openSettings: (section: string) => void
  /** Üretim kuyruğunu resim içinde resim penceresine küçült (üretim sürerken; yoksa undefined) */
  minimizeJobs?: () => void
}
const NavCtx = createContext<Nav | null>(null)
export const useNav = (): Nav => useContext(NavCtx)!

const TITLES: Record<Page, string> = {
  home: import.meta.env.VITE_FORGE_CLOUD ? L('Başlangıç', 'Start', '开始') : L('Atölye', 'Workshop', '工作台'),
  library: L('Kütüphane', 'Library', '资产库'),
  anim: L('Animasyon Stüdyosu', 'Animation Studio', '动画'),
  sound: L('Ses Stüdyosu', 'Sound Studio', '音频'),
  texture: L('Doku Laboratuvarı', 'Texture Lab', '纹理'),
  vfx: L('VFX Laboratuvarı', 'VFX Lab', '特效'),
  music: L('Müzik Odası', 'Music Room', '音乐'),
  uistudio: L('Arayüz Stüdyosu', 'UI Studio', '界面'),
  pixel: L('Piksel Atölyesi', 'Pixel Studio', '像素画'),
  pipeline: L('Üretim Hatları', 'Production Pipelines', '生成管线'),
  jobs: L('Üretim Kuyruğu', 'Production Queue', '生成队列'),
  design: L('Oyun Tasarımı', 'Game Design', '游戏设计'),
  story: L('Hikâye Odası', 'Story Room', '故事'),
  world: L('Evren', 'World', '世界'),
  map: L('Harita Masası', 'Map Table', '地图'),
  gamedata: L('Oyun Verisi', 'Game Data', '游戏数据'),
  release: L('Yayın', 'Release', '发布'),
  bible: L('Proje Kitabı', 'Project Bible', '项目设定集'),
  settings: L('Ayarlar', 'Settings', '设置')
}

// Herkese açık web sürümü: projeyi düzenleyen sayfalar çalışır; masaüstüne kalanlar (üretim, kütüphane, stüdyolar,
// yayın) menüde görünür ve açılınca ne yaptıklarını tanıtır (DesktopPreview)
const cloud = !!import.meta.env.VITE_FORGE_CLOUD
const allowed = (p: Page) => !cloud || (CLOUD_PAGES as readonly string[]).includes(p)
const desktopOnly = (p: Page) => cloud && !allowed(p)
const everyPage = () => true

export default function App() {
  const { project, settings, jobs, toasts, deferredCount, closePending, me, readOnly, loadError, reload, toast } = useStore()
  // Kurulum / bağlantı durumu: ayarlar değişince (anahtar, Blender yolu, sağlayıcı …) yeniden sorulur
  useEffect(() => {
    if (settings) void refreshNeeds()
  }, [settings])
  const [projectsOpen, setProjectsOpen] = useState(false)
  // Tarayıcıdan bağlanan editör/izleyici Ayarlar'ı görmez
  const canSettings = !me || me.role === 'owner'
  // #library, #anim … ya da #brief:<id> (geliştirme/test için doğrudan açılış)
  const hash = decodeURIComponent(window.location.hash.slice(1))
  const initial = (hash.startsWith('brief:') ? 'home' : hash) as Page
  const [page, setPage] = useState<Page>(initial in TITLES && allowed(initial) ? initial : 'home')
  const [brief, setBrief] = useState<{ id: string; first?: string } | null>(hash.startsWith('brief:') ? { id: hash.slice(6) } : null)
  useEffect(() => {
    const t = setTimeout(preloadPages, 2500)
    return () => clearTimeout(t)
  }, [])
  const [assistant, setAssistant] = useState(() => {
    try {
      return localStorage.getItem('forge.assistant') === '1' || hash === 'assistant'
    } catch {
      return false
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('forge.assistant', assistant ? '1' : '0')
    } catch {
      /* depolama kapalı */
    }
  }, [assistant])
  // Görev çubuğu sağ tık kısayolları (uygulama zaten açıkken)
  useEffect(
    () =>
      window.forge.onNavigate((p) => {
        if (p in TITLES) {
          setBrief(null)
          setPage(p as Page)
        }
      }),
    []
  )
  // Komut paleti (Ctrl+K); sekmeye atlarken aynı sayfa yeniden kurulur ki sekmeyi tercihinden okusun
  const [cmdk, setCmdk] = useState(false)
  const [remount, setRemount] = useState(0)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key.toLowerCase() === 'j') {
        e.preventDefault()
        setAssistant((x) => !x)
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCmdk((x) => !x)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // Üyelik: sayfa açılışı (kullanıcı paylaşmayı kabul ettiyse; ana süreç yine denetler)
  const acct = useAccount()
  const account = acct?.state.required ? acct.state : null
  const shareUsage = !!account?.user?.usageStats && !window.forge.isWeb
  // Web'de hesapsız: menüde "ücretsiz hesapla açılır" ayrı renkte görünür
  const webGuest = cloud && acct?.state.status === 'guest'
  // Web sürümü: proje (ya da hata) gelince açılış perdesi kalkar
  useEffect(() => {
    if (project || loadError) bootDone()
  }, [project, loadError])
  useEffect(() => {
    if (shareUsage) window.forge.account.track(page).catch(() => undefined)
  }, [page, shareUsage])
  const running = jobs.filter((j) => j.status === 'running' || j.status === 'queued').length

  // Resim içinde resim üretim penceresi: üretim başlayınca sağ altta belirir, tıklayınca kuyruğa büyür
  const [pipSince, setPipSince] = useState<number | null>(null)
  const [pipHiddenAt, setPipHiddenAt] = useState(0)
  const [prevPage, setPrevPage] = useState<Page>('home')
  useEffect(() => {
    const active = jobs.filter((j) => j.status === 'running' || j.status === 'queued')
    if (active.length) {
      if (pipSince === null) setPipSince(Math.min(...active.map((j) => j.createdAt)))
      return
    }
    if (pipSince === null) return
    // Hepsi bitince özet bir süre görünür, sonra pencere kendiliğinden kapanır
    const t = setTimeout(() => setPipSince(null), 12_000)
    return () => clearTimeout(t)
  }, [jobs, pipSince])
  const pip = useMemo(() => (pipSince === null ? null : pipSession(jobs, pipSince)), [jobs, pipSince])
  const pipVisible = !cloud && !!pip && pip.total > 0 && page !== 'jobs' && pip.jobs.some((j) => j.createdAt > pipHiddenAt)
  // Kart görünür olunca kuyruk sayfası önceden yüklenir: büyüme geçişi "Yükleniyor…" ekranına dönüşmesin
  useEffect(() => {
    if (pipVisible) void PAGE_LOADERS.JobsPage().catch(() => undefined)
  }, [pipVisible])
  /**
   * Sayfa değişimini görünüm geçişiyle yapar: aynı adı taşıyan öğe (PiP kartı ↔ kuyruk) birbirine dönüşür.
   * Yeni sayfa tembel yükleniyorsa geçiş, hedef öğe ekrana gelene kadar (en çok 1,5 sn) bekler.
   */
  const withTransition = (change: () => void, ready: () => boolean): void => {
    const d = document as Document & { startViewTransition?: (cb: () => Promise<void>) => { finished: Promise<void> } }
    if (!d.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return change()
    const root = document.documentElement
    root.classList.add('vt-run')
    const t = d.startViewTransition(async () => {
      flushSync(change)
      const until = performance.now() + 1500
      while (!ready() && performance.now() < until) await new Promise((r) => requestAnimationFrame(r))
    })
    void t.finished.finally(() => root.classList.remove('vt-run'))
  }
  const expandPip = (): void =>
    withTransition(
      () => {
        try {
          if (pip?.current) sessionStorage.setItem('forge.jobs.focus', pip.current.id)
        } catch {
          /* depolama kapalı */
        }
        setPrevPage(page)
        setPage('jobs')
      },
      () => !!document.querySelector('.jobs-list')
    )
  const minimizeJobs =
    pip && !pip.finished
      ? (): void =>
          withTransition(
            () => setPage(prevPage === 'jobs' ? 'home' : prevPage),
            () => !!document.querySelector('.pip')
          )
      : undefined
  const missingKeys = !cloud && settings && (!settings.hasKeys.anthropic || !settings.hasKeys.meshy || !settings.hasKeys.elevenlabs)
  const update = useUpdate()
  // Arka planda inen güncelleme hazır olunca bir kez haber ver
  const readyVersion = update?.status === 'ready' ? update.version : undefined
  useEffect(() => {
    if (readyVersion)
      toast(
        L(
          `AssetForge v${readyVersion} indirildi: uygulamayı kapattığında kurulur. Hemen kurmak için üstteki düğmeye tıkla.`,
          `AssetForge v${readyVersion} is downloaded: it installs when you close the app. Click the button at the top to install now.`,
          `造物工坊 v${readyVersion} 已下载，将在关闭应用时安装。点击顶部按钮可立即安装。`
        ),
        'info'
      )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readyVersion])
  const openUpdate = () => {
    // Ayarlar açılırken (eksik anahtar olsa bile) doğrudan Hakkında; açıksa bölüm değişsin
    try {
      sessionStorage.setItem('forge.settingsJump', 'about')
    } catch {
      /* depolama kapalı */
    }
    window.dispatchEvent(new CustomEvent('forge:settings-section', { detail: 'about' }))
    setPage('settings')
  }

  const openAccount = () => {
    try {
      sessionStorage.setItem('forge.settingsJump', 'account')
    } catch {
      /* depolama kapalı */
    }
    window.dispatchEvent(new CustomEvent('forge:settings-section', { detail: 'account' }))
    setPage('settings')
  }

  /** Bildirimdeki "Ayarlar → …" yönlendirmesinin bölümünü açar */
  const openSettingsSection = (section: string) => {
    try {
      sessionStorage.setItem('forge.settingsJump', section)
    } catch {
      /* depolama kapalı */
    }
    window.dispatchEvent(new CustomEvent('forge:settings-section', { detail: section }))
    setPage('settings')
  }

  const nav: Nav = {
    page,
    go: (p) => {
      if (p === 'home' && page === 'home') setBrief(null)
      setPage(p)
    },
    openBrief: (id, first) => {
      setBrief({ id, first })
      setPage('home')
    },
    briefId: page === 'home' ? brief?.id : undefined,
    openAssistant: () => setAssistant(true),
    openSettings: (section) => openSettingsSection(section),
    minimizeJobs
  }

  const commands = useMemo(() => {
    const store = (k: string, v: string, session = false) => {
      try {
        ;(session ? sessionStorage : localStorage).setItem(k, v)
      } catch {
        /* depolama kapalı */
      }
    }
    const show = (p: Page) => {
      if (!allowed(p)) return toast(desktopOnlyMessage(), 'info')
      setBrief(null)
      if (p === page) setRemount((n) => n + 1)
      else setPage(p)
    }
    const act = (id: string, title: string, icon: Command['icon'], run: () => void, hint?: string, keywords?: string): Command => ({
      id: `act:${id}`,
      title,
      icon,
      hint,
      keywords,
      section: L('Eylemler', 'Actions', '操作'),
      boost: 5,
      run
    })
    const actions: Command[] = [
      act('brief', L('Yeni brief başlat', 'Start a new brief', '新建需求简报'), 'chat', () => show('home'), L('Atölye', 'Workshop', '工作台'), 'yeni asset üret generate'),
      act('menu', L('Menüyü daralt / genişlet', 'Collapse / expand the menu', '折叠 / 展开菜单'), 'chevron', () => window.dispatchEvent(new Event('forge:side-toggle')), 'Ctrl+B', 'sidebar kenar'),
      act('help', L('Bu sayfanın yardımı', 'Help for this page', '本页帮助'), 'book', () => window.open(docsUrl(page), '_blank'), undefined, 'docs belge kılavuz guide')
    ]
    if (!cloud) {
      actions.splice(
        1,
        0,
        act('producer', L('Yapımcı asistanını aç / kapat', 'Toggle the Producer assistant', '打开或关闭制作人助手'), 'spark', () => setAssistant((x) => !x), 'Ctrl+J', 'assistant ajan agent')
      )
      if (settings?.projectDir) {
        const dir = settings.projectDir
        actions.push(
          act('folder', L('Proje klasörünü aç', 'Open the project folder', '打开项目文件夹'), 'folder', () => void window.forge.openPath(dir).catch(() => undefined), undefined, 'explorer gezgin')
        )
      }
    }
    return buildCommands({
      allowed,
      canSettings,
      go: nav.go,
      openTab: (p, key, value) => {
        store(key, value)
        show(p)
      },
      openSettings: (section) => {
        store('forge.settingsJump', section, true)
        window.dispatchEvent(new CustomEvent('forge:settings-section', { detail: section }))
        setPage('settings')
      },
      openAsset: (a) => {
        store('forge.library.q', a.name || a.id, true)
        show('library')
      },
      assets: project?.assets ?? [],
      actions
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, project?.assets, settings?.projectDir, canSettings])

  let body
  // Proje açılamadıysa yalnızca Ayarlar açılabilir (güncelleme, başka klasör)
  const settingsOnly = !project && page === 'settings' && !!settings
  if (!project && loadError && !settingsOnly)
    body = (
      <div className="stage-empty">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, maxWidth: 620 }}>
          <b style={{ color: 'var(--text)', fontSize: 16 }}>{L('Proje açılamadı', 'Could not open the project', '无法打开项目')}</b>
          <span className="small">{loadError}</span>
          <code className="small">{settings?.projectDir}</code>
          {canSettings && (
            <div className="row" style={{ justifyContent: 'center', marginTop: 6 }}>
              <button
                className="btn"
                onClick={() =>
                  window.forge.project
                    .pickDir()
                    .then((p) => p && reload())
                    .catch((e: Error) => toast(e.message, 'error'))
                }
              >
                {L('Başka proje klasörü seç', 'Choose another project folder', '选择其他项目文件夹')}
              </button>
              <button className="btn ghost" onClick={openUpdate}>
                {L('Güncellemeleri denetle', 'Check for updates', '检查更新')}
              </button>
            </div>
          )}
        </div>
      </div>
    )
  else if (!project && !settingsOnly) body = <div className="stage-empty">{L('Yükleniyor…', 'Loading…', '正在加载…')}</div>
  else if (page === 'settings' && !canSettings)
    body = <div className="stage-empty">{L('Ayarlar yalnızca proje sahibine açık.', 'Only the project owner can open Settings.', '仅项目所有者可打开设置。')}</div>
  else if (desktopOnly(page)) body = <DesktopPreview key={page} page={page} title={TITLES[page]} onPipelines={() => setPage('pipeline')} />
  else if (page === 'home' && cloud) body = <WebHome go={nav.go} />
  else if (page === 'home') body = brief ? <BriefPage key={brief.id} id={brief.id} firstMessage={brief.first} onBack={() => setBrief(null)} /> : <HomePage />
  else if (page === 'library') body = <LibraryPage />
  else if (page === 'anim') body = <AnimPage />
  else if (page === 'sound')
    body = (
      <div className="legacy">
        <SoundPage />
      </div>
    )
  else if (page === 'texture')
    body = (
      <div className="legacy">
        <TexturePage />
      </div>
    )
  else if (page === 'vfx')
    body = (
      <div className="legacy">
        <VfxPage />
      </div>
    )
  else if (page === 'music')
    body = (
      <div className="legacy">
        <MusicPage />
      </div>
    )
  else if (page === 'uistudio')
    body = (
      <div className="legacy">
        <UiStudioPage />
      </div>
    )
  else if (page === 'pixel')
    body = (
      <div className="legacy">
        <PixelPage />
      </div>
    )
  else
    body = (
      <div className="legacy">
        {page === 'design' ? (
          <DesignPage />
        ) : page === 'story' ? (
          <StoryPage />
        ) : page === 'world' ? (
          <WorldPage />
        ) : page === 'map' ? (
          <MapPage />
        ) : page === 'gamedata' ? (
          <GameDataPage />
        ) : page === 'release' ? (
          <ReleasePage />
        ) : page === 'bible' ? (
          <BiblePage />
        ) : page === 'pipeline' ? (
          <PipelinePage goJobs={() => setPage('jobs')} />
        ) : page === 'jobs' ? (
          <JobsPage />
        ) : (
          <SettingsPage />
        )}
      </div>
    )

  return (
    <NavCtx.Provider value={nav}>
      <div className={`app ${pipVisible ? 'has-pip' : ''}`}>
        <Sidebar
          page={page}
          go={nav.go}
          allowed={cloud ? everyPage : allowed}
          desktopOnly={cloud ? desktopOnly : undefined}
          tier={cloud ? (p) => (!desktopOnly(p) ? 'open' : webGuest && p === 'jobs' ? 'account' : 'desk') : undefined}
          guest={webGuest}
          canSettings={canSettings}
          running={running}
          missingKeys={!!missingKeys}
          updateWaiting={updatePending(update)}
          projectName={project?.bible.projectName || project?.name || '…'}
          projectDir={settings?.projectDir}
          assets={project?.assets.length ?? 0}
          produced={project?.assets.filter((a) => a.status === 'Üretildi').length ?? 0}
          onSwitchProject={
            cloud
              ? () => setProjectsOpen(true)
              : canSettings
                ? () =>
                    window.forge.project
                      .pickDir()
                      .then((p) => {
                        if (!p) return
                        reload()
                        toast(L('Proje açıldı: ', 'Project opened: ', '项目已打开： ') + p.name, 'ok')
                      })
                      .catch((e: Error) => toast(e.message, 'error'))
                : undefined
          }
          onLogo={() => nav.go('home')}
        />
        <div className="main">
          <header className="topbar">
            <span className="crumb">
              {groupOf(page)?.label && <span className="crumb-group">{groupOf(page)!.label}</span>}
              {page === 'home' && brief ? L('Atölye · Brief', 'Workshop · Brief', '工作台 · 需求简报') : TITLES[page]}
            </span>
            {cloud ? (
              <button className="proj proj-btn" onClick={() => setProjectsOpen(true)} title={L('Projelerim: aç, yeni proje, sil', 'My projects: open, new, delete', '我的项目：打开、新建、删除')}>
                <Icon name="cloud" size={14} />
                <span className="proj-name">{project?.bible.projectName || project?.name || '…'}</span>
                <Icon name="chevron" size={12} className="proj-caret" />
              </button>
            ) : (
              <span className="proj" title={settings?.projectDir}>
                <Icon name="folder" size={14} />
                <span className="proj-name">{project?.bible.projectName || project?.name || '…'}</span>
              </span>
            )}
            {cloud && (
              <Tip
                wide
                text={L(
                  'Web sürümü: Oyun Tasarımı, Evren, Oyun Verisi, Proje Kitabı ve Hatlar burada düzenlenir ve hesabınıza kaydedilir. Üretim (Blender, Unreal, ComfyUI, Meshy, ElevenLabs), yapay zekâ ile doldurma, Kütüphane, Animasyon ve Yayın masaüstü uygulamasındadır: aynı hesapla giriş yapınca proje oraya gelir.',
                  'Web version: Game Design, World, Game Data, Project Bible and Pipelines are edited here and saved to your account. Production (Blender, Unreal, ComfyUI, Meshy, ElevenLabs), AI fill-in, Library, Animation and Release are in the desktop app: sign in with the same account and the project is there.',
                  '网页版：游戏设计、世界、游戏数据、项目设定集和生成管线可在这里编辑，并保存到你的账号。生成（Blender、Unreal、ComfyUI、Meshy、ElevenLabs）、AI 填充、资产库、动画和发布都在桌面应用中：用同一账号登录后就能看到项目。'
                )}
              >
                <span className="chip cyan web-badge">Web</span>
              </Tip>
            )}
            <span className="spacer" />
            <button className="cmdk-trigger" onClick={() => setCmdk(true)} title={L('Komut paleti (Ctrl+K)', 'Command palette (Ctrl+K)', '命令面板（Ctrl+K）')}>
              <Icon name="search" size={13} />
              <span>{L('Ara ya da git…', 'Search or jump to…', '搜索或跳转到…')}</span>
              <kbd>Ctrl K</kbd>
            </button>
            <span className="spacer" />
            <TrialChip />
            <a
              className="btn ghost small"
              href={docsUrl(page)}
              target="_blank"
              rel="noreferrer"
              title={L('Bu sayfanın yardımı (kurulu sürümün belgesi)', 'Help for this page (docs for your version)', '本页帮助（对应当前版本的文档）')}
            >
              <Icon name="book" size={14} />
              {L('Yardım', 'Help', '帮助')}
            </a>
            {canSettings && updatePending(update) && (
              <button className="btn ghost small" onClick={openUpdate} title={L('Ayarlar → Hakkında → Güncellemeler', 'Settings → About → Updates', '设置 → 关于 → 更新')}>
                {update!.status === 'ready'
                  ? L(`v${update!.version} kurulmaya hazır`, `v${update!.version} ready to install`, `v${update!.version} 已可安装`)
                  : update!.status === 'downloading'
                    ? L(`v${update!.version} iniyor %${update!.percent ?? 0}`, `Downloading v${update!.version} ${update!.percent ?? 0}%`, `正在下载 v${update!.version}，${update!.percent ?? 0}%`)
                    : L(`Yeni sürüm: v${update!.version}`, `New version: v${update!.version}`, `新版本：v${update!.version}`)}
              </button>
            )}
            {readOnly && (
              <span
                className="chip pink"
                title={L(
                  'Proje sahibi size izleyici rolü verdi: değişiklikler kaydedilmez, üretim başlatılamaz',
                  'The project owner gave you the viewer role: changes are not saved and production cannot be started',
                  '项目所有者已将你设为查看者：更改不会保存，也无法启动生成。'
                )}
              >
                {L('Yalnızca görüntüleme', 'View only', '仅查看')}
              </span>
            )}
            {(running > 0 || deferredCount > 0) && (
              <span className="queue-chip" onClick={() => setPage('jobs')}>
                <span className="pulse" />
                {L(`${running} iş üretimde`, `${running} in production`, `${running} 项正在生成`)}
                {deferredCount ? L(` · ${deferredCount} bekliyor`, ` · ${deferredCount} waiting`, ` · ${deferredCount} 项等待中`) : ''}
              </span>
            )}
            {!cloud && (
              <button
                className={`as-toggle ${assistant ? 'on' : ''}`}
                onClick={() => setAssistant(!assistant)}
                title={L('Yapımcı asistanı (Ctrl+J)', 'Producer assistant (Ctrl+J)', '制作人助手（Ctrl+J）')}
              >
                <Icon name="spark" size={15} /> {L('Yapımcı', 'Producer', '制作人')}
              </button>
            )}
            {account?.status === 'offline' && (
              <span
                className="chip pink"
                title={L(
                  `Üyelik sunucusuna ulaşılamıyor; AssetForge ${account.offlineDaysLeft ?? 0} gün daha çevrimdışı açılır`,
                  `The account server cannot be reached; AssetForge keeps opening offline for ${account.offlineDaysLeft ?? 0} more days`,
                  `无法连接账号服务器。造物工坊仍可离线启动 ${account.offlineDaysLeft ?? 0} 天。`
                )}
              >
                {L('Çevrimdışı', 'Offline', '离线')}
              </span>
            )}
            {account?.user && !me?.web && (
              <button className="web-user account-chip" onClick={openAccount} title={L(`${account.user.email} · Hesabım`, `${account.user.email} · My account`, `${account.user.email} · 我的账号`)}>
                <span className="web-avatar">{(account.user.name || account.user.email).slice(0, 1).toLocaleUpperCase('tr')}</span>
                <span className="small">{account.user.name || account.user.email}</span>
              </button>
            )}
            {me?.web && (
              <span className="web-user" title={L(`Tarayıcıdan bağlısınız (${ROLE_LABEL[me.role]})`, `Connected from a browser (${ROLE_LABEL[me.role]})`, `已从浏览器连接（${ROLE_LABEL[me.role]}）`)}>
                <span className="web-avatar">{me.name.slice(0, 1).toLocaleUpperCase('tr')}</span>
                <span className="small">
                  {me.name} · <span className="muted">{ROLE_LABEL[me.role]}</span>
                </span>
                <a className="btn ghost" href="/logout">
                  {L('Çıkış', 'Sign out', '退出登录')}
                </a>
              </span>
            )}
          </header>
          <div className="content">
            {/* Sayfa değişince yumuşak geçiş (anahtar değişir → giriş animasyonu yeniden oynar) */}
            <div key={page + (page === 'home' && brief ? ':' + brief.id : '')} className="page-anim">
              <PageBoundary resetKey={page + (page === 'home' && brief ? ':' + brief.id : '')}>
                <Suspense fallback={<div className="stage-empty">{L('Yükleniyor…', 'Loading…', '正在加载…')}</div>}>
                  <Fragment key={remount}>{body}</Fragment>
                </Suspense>
              </PageBoundary>
            </div>
            {pipVisible && pip && <ProductionPip session={pip} onExpand={expandPip} onClose={() => setPipHiddenAt(Date.now())} shifted={assistant} />}
            {assistant && !cloud && <AssistantPanel onClose={() => setAssistant(false)} />}
          </div>
        </div>
        {cloud && <CloudProjectsModal open={projectsOpen} onClose={() => setProjectsOpen(false)} />}
        <CommandPalette open={cmdk} onClose={() => setCmdk(false)} commands={commands} />
        <ConfirmHost />
        <NeedsHost />
        <ContextMenuHost />
        {!cloud && <GuestNudge />}
        <div className="toasts">
          {closePending && (
            <div className="toast info close-pending">
              <span>{L('İşler bitince AssetForge kapanacak', 'AssetForge will close when the work is done', '任务完成后，造物工坊将关闭')}</span>
              <button className="btn ghost sm" onClick={() => void window.forge.closing.cancel()}>
                {L('Vazgeç', 'Cancel', '取消')}
              </button>
            </div>
          )}
          {toasts.map((t) => {
            const section = canSettings ? settingsSectionOf(t.text) : null
            return (
              <div key={t.id} className={`toast ${t.kind} ${section ? 'has-action' : ''}`}>
                <span>{t.text}</span>
                {section && (
                  <button className="btn ghost sm" onClick={() => openSettingsSection(section)}>
                    {L('Ayarları aç', 'Open settings', '打开设置')}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </NavCtx.Provider>
  )
}
