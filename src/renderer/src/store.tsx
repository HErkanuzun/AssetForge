// SPDX-License-Identifier: AGPL-3.0-only
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Job, Project, SettingsPublic, WebMe } from '../../shared/types'

import { L } from '../../shared/i18n'
import { syncLanguage } from './lang'
import { ensureNeeds } from './needs'

/** Eksik kurulum penceresinde vazgeçilince */
const NOT_STARTED = () => L('Üretim başlamadı: önce eksik kurulumu tamamlayın.', 'Not started: finish the missing setup first.', '未开始：请先补全缺少的设置。')
interface Toast {
  id: number
  text: string
  kind: 'info' | 'error' | 'ok'
}

interface Store {
  project: Project | null
  settings: SettingsPublic | null
  jobs: Job[]
  selectedAssets: string[]
  setSelectedAssets: (ids: string[]) => void
  update: (fn: (p: Project) => Project) => void
  saveNow: () => Promise<void>
  reload: () => Promise<void>
  setSettings: (s: SettingsPublic) => void
  setProject: (p: Project) => void
  toast: (text: string, kind?: Toast['kind']) => void
  toasts: Toast[]
  refreshJobs: () => Promise<void>
  /** asset id → önizleme görseli (iş çıktılarından) */
  thumbs: Record<string, string>
  refreshThumbs: () => Promise<void>
  /** Hat başlat; parentId verilirse ana asset'in işi bitene kadar bekletir */
  startRun: (pipelineId: string, assetIds: string[], waitFor?: string, group?: string) => Promise<void>
  deferredCount: number
  /** \"İşler bitince kapat\" seçildi: son iş bitince uygulama kapanacak */
  closePending: boolean
  /** Kim bağlı: masaüstünde sahip; tarayıcıda giriş yapan kişi ve rolü */
  me: WebMe | null
  /** İzleyici: değişiklik yapamaz */
  readOnly: boolean
  /** Proje açılamadı (ör. daha yeni bir sürümle kaydedilmiş) */
  loadError: string | null
  /** Dış uygulamada bir dosya kaydedildikçe artar (önizlemeler yenilensin) */
  fileTick: number
}

const Ctx = createContext<Store | null>(null)

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('StoreProvider eksik')
  return s
}

/** Dış uygulamada kaydedilen dosyalar: adres sürüm alır, önbellekteki eski hali gösterilmez */
const fileVer = new Map<string, number>()
export const forgeUrl = (file: string) => (window.forge.isWeb ? '/files/' : 'forge://local/') + encodeURIComponent(file) + (fileVer.has(file) ? `?v=${fileVer.get(file)}` : '')

export function StoreProvider({ children }: { children: ReactNode }) {
  const [project, setProjectState] = useState<Project | null>(null)
  const [settings, setSettings] = useState<SettingsPublic | null>(null)
  const [jobs, setJobs] = useState<Job[]>([])
  const [selectedAssets, setSelectedAssets] = useState<string[]>([])
  const [toasts, setToasts] = useState<Toast[]>([])
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const deferred = useRef(new Map<string, { pipelineId: string; assetIds: string[]; group?: string }[]>())
  const [deferredCount, setDeferredCount] = useState(0)
  const saveTimer = useRef<number | undefined>(undefined)
  const latest = useRef<Project | null>(null)
  const [me, setMe] = useState<WebMe | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [fileTick, setFileTick] = useState(0)
  const readOnly = me?.role === 'viewer'
  const readOnlyRef = useRef(false)
  readOnlyRef.current = readOnly
  /** Başkasının değişikliği geldiğinde artar: o sırada yoldaki kaydın sürüm bilgisi artık geçersiz */
  const externalSeq = useRef(0)
  const pending = useRef(false)

  const toast = useCallback((text: string, kind: Toast['kind'] = 'info') => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, text, kind }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 9000 : 4500)
  }, [])

  /**
   * Kaydeder. Sunucu başkalarının değişikliklerini birleştirdiyse yeni hali alır; bu arada yeni bir yerel
   * düzenleme yapıldıysa eski sürüm numarası korunur, böylece sonraki kayıt da doğru birleştirilir.
   */
  const persist = useCallback(async (p: Project) => {
    pending.current = false
    if (readOnlyRef.current) return
    const seq = externalSeq.current
    const r = await window.forge.project.save(p)
    const cur = latest.current
    if (!cur || seq !== externalSeq.current) return
    if (r.project) {
      if (cur === p) {
        latest.current = r.project
        setProjectState(r.project)
      }
    } else latest.current = { ...cur, rev: r.rev }
  }, [])

  const saveNow = useCallback(async () => {
    window.clearTimeout(saveTimer.current)
    if (latest.current) await persist(latest.current)
  }, [persist])

  const setProject = useCallback((p: Project) => {
    latest.current = p
    setProjectState(p)
  }, [])

  const update = useCallback(
    (fn: (p: Project) => Project) => {
      if (!latest.current) return
      const next = fn(latest.current)
      latest.current = next
      setProjectState(next)
      window.clearTimeout(saveTimer.current)
      pending.current = true
      saveTimer.current = window.setTimeout(() => {
        persist(next).catch((e: Error) => toast(L('Kaydedilemedi: ', 'Could not save: ', '保存失败：') + e.message, 'error'))
      }, 500)
    },
    [toast, persist]
  )

  // Kapanış: ana süreç kapanmadan önce bunu çağırır; bekleyen kayıt hemen yazılır, başka işi bekleyen işler bildirilir
  useEffect(() => {
    const w = window as unknown as { __forgeBeforeClose?: () => Promise<{ deferred: number; saved: boolean }> }
    w.__forgeBeforeClose = async () => {
      let saved = true
      if (pending.current && latest.current && !readOnlyRef.current) {
        try {
          await saveNow()
        } catch {
          saved = false
        }
      }
      const deferredJobs = [...deferred.current.values()].reduce((n, l) => n + l.reduce((m, x) => m + x.assetIds.length, 0), 0)
      return { deferred: deferredJobs, saved }
    }
    return () => {
      delete w.__forgeBeforeClose
    }
  }, [saveNow])
  const [closePending, setClosePending] = useState(false)
  useEffect(() => window.forge.closing?.on((s) => setClosePending(s.waiting)), [])

  /** İşlerin son bilinen durumu: "hazır" bildirimi yalnızca gerçekten yeni biten işte çıksın */
  const lastStatus = useRef(new Map<string, string>())
  const refreshJobs = useCallback(async () => {
    const list = await window.forge.jobs()
    for (const j of list) if (!lastStatus.current.has(j.id)) lastStatus.current.set(j.id, j.status)
    setJobs(list)
  }, [])
  const refreshThumbs = useCallback(async () => setThumbs(await window.forge.library.thumbs()), [])
  const countDeferred = () => setDeferredCount([...deferred.current.values()].reduce((n, l) => n + l.reduce((m, x) => m + x.assetIds.length, 0), 0))

  const startRun = useCallback(
    async (pipelineId: string, assetIds: string[], waitFor?: string, group?: string) => {
      if (!assetIds.length) return
      if (waitFor) {
        // Bekleyen iş de şimdiden denetlenir: karakter bitince yarıda düşmesin
        if (!(await ensureNeeds({ pipelineIds: [pipelineId] }))) throw new Error(NOT_STARTED())
        const list = deferred.current.get(waitFor) ?? []
        list.push({ pipelineId, assetIds, group })
        deferred.current.set(waitFor, list)
        countDeferred()
        return
      }
      // Eksik kurulum varsa iş kuyruğa girmeden söylenir (components/Needs.tsx)
      if (!(await ensureNeeds({ pipelineIds: [pipelineId] }))) throw new Error(NOT_STARTED())
      await saveNow()
      const started = await window.forge.run.start(pipelineId, assetIds, group)
      setJobs((l) => [...started, ...l.filter((j) => !started.some((s) => s.id === j.id))])
    },
    [saveNow]
  )

  const reload = useCallback(async () => {
    const [s, j, who] = await Promise.all([window.forge.settings.get(), window.forge.jobs(), window.forge.web.me()])
    if (syncLanguage(s.language)) return
    setSettings(s)
    for (const x of j) if (!lastStatus.current.has(x.id)) lastStatus.current.set(x.id, x.status)
    setJobs(j)
    setMe(who)
    // Proje açılamasa da ayarlar yüklü kalsın: hata ekranından başka bir klasör seçilebilir
    try {
      setProject(await window.forge.project.load())
      setLoadError(null)
    } catch (e) {
      setLoadError((e as Error).message)
      return
    }
    window.forge.library.thumbs().then(setThumbs, () => undefined)
  }, [setProject])

  useEffect(() => {
    reload().catch((e: Error) => toast(e.message, 'error'))
    // Asistan, MCP istemcisi ya da başka bir kişi projeyi değiştirdi
    const offProject = window.forge.onProjectChanged((p) => {
      if (pending.current && latest.current && !readOnlyRef.current) {
        // Kaydedilmemiş yerel düzenleme var: hemen kaydet; sunucu iki tarafı birleştirip döndürür
        window.clearTimeout(saveTimer.current)
        persist(latest.current).catch((e: Error) => toast(L('Kaydedilemedi: ', 'Could not save: ', '保存失败：') + e.message, 'error'))
        return
      }
      externalSeq.current++
      setProject(p)
    })
    const offExternal = window.forge.agent.onExternal((name) => toast(`Claude (MCP) → ${name}`, 'info'))
    // Dış uygulamada kaydedildi: önizlemeler yeni sürümü göstersin
    const offTool = window.forge.external.onChanged((c) => {
      for (const f of c.files) fileVer.set(f, c.at)
      setFileTick((t) => t + 1)
      window.forge.library.thumbs().then(setThumbs, () => undefined)
      const name = c.files[c.files.length - 1]?.split(/[\\/]/).pop() ?? ''
      if (c.tool === 'blender')
        toast(
          c.applied
            ? c.error
              ? L(`Blender’dan alındı: ${name} (önizleme çıkarılamadı)`, `Back from Blender: ${name} (no preview renders)`, `已从 Blender 同步：${name}（无法生成预览）`)
              : L(`Blender’dan alındı: ${name} güncellendi`, `Back from Blender: ${name} updated`, `已从 Blender 同步：${name} 已更新`)
            : L(`Blender’da kaydedildi: ${name}`, `Saved in Blender: ${name}`, `已在 Blender 中保存：${name}`),
          'ok'
        )
      else toast(L(`${name} değişti, önizleme yenilendi`, `${name} changed; preview refreshed`, `${name} 已更改，预览已刷新`), 'info')
    })
    // Ayarlar arka planda değişti (ör. bu bilgisayarda ilk girişte buluttaki tercihler alındı)
    const offSettings = window.forge.settings.onChanged(setSettings)
    // Dil modeli bağlı değildi: bu bilgisayardaki Claude Code / Codex kendiliğinden seçildi
    const offLlmAuto = window.forge.llm.onAuto((e) => toast(e.message, 'ok'))
    let pendingJobs = new Map<string, Job>()
    let jobFlush: number | undefined
    const flushJobs = () => {
      jobFlush = undefined
      const batch = pendingJobs
      pendingJobs = new Map()
      setJobs((list) => {
        const fresh = [...batch.values()].filter((j) => !list.some((x) => x.id === j.id)).reverse()
        return [...fresh, ...list.map((j) => batch.get(j.id) ?? j)]
      })
    }
    const offJobs = window.forge.onJobUpdate((job) => {
      const prev = lastStatus.current.get(job.id)
      lastStatus.current.set(job.id, job.status)
      if (job.status === 'done' && prev !== 'done' && job.external) {
        // Web'den istenen, başka bir projenin işi: durumu o projenin dosyasına ana süreç yazar
        toast(L(`✓ ${job.assetName} hazır (${job.external}, web’den)`, `✓ ${job.assetName} is ready (${job.external}, from the web)`, `${job.assetName} 已就绪（${job.external}，来自网页）`), 'ok')
      } else if (job.status === 'done' && prev !== 'done') {
        update((p) => ({ ...p, assets: p.assets.map((a) => (a.id === job.assetId ? { ...a, status: 'Üretildi' } : a)) }))
        toast(L(`✓ ${job.assetName} hazır (${job.pipelineName})`, `✓ ${job.assetName} is ready (${job.pipelineName})`, `${job.assetName} 已就绪（${job.pipelineName}）`), 'ok')
        window.forge.library.thumbs().then(setThumbs, () => undefined)
        const waiting = deferred.current.get(job.assetId)
        if (waiting) {
          deferred.current.delete(job.assetId)
          countDeferred()
          for (const w of waiting)
            window.forge.run
              .start(w.pipelineId, w.assetIds, w.group)
              .catch((e: Error) => toast(L('Bekleyen iş başlatılamadı: ', 'Could not start the waiting job: ', '无法启动等待中的任务：') + e.message, 'error'))
        }
      }
      if ((job.status === 'failed' || job.status === 'canceled') && prev !== job.status && deferred.current.has(job.assetId)) {
        const n = deferred.current.get(job.assetId)!.reduce((m, x) => m + x.assetIds.length, 0)
        deferred.current.delete(job.assetId)
        countDeferred()
        toast(
          L(
            `${job.assetName} bitmediği için ${n} bekleyen animasyon işi iptal edildi`,
            `${job.assetName} did not finish, so ${n} waiting animation job(s) were cancelled`,
            `${job.assetName} 未完成，因此 ${n} 个等待中的动画任务已取消`
          ),
          'error'
        )
      }
      if (job.status === 'failed' && prev !== 'failed') toast(`✗ ${job.assetName}: ${job.error ?? L('hata', 'error', '错误')}`, 'error')
      // Bildirimler anında; liste güncellemeleri kısa bir pencerede tek çizime toplanır (paralel işler sayfayı saniyede
      // onlarca kez yeniden çizdirmesin)
      pendingJobs.set(job.id, job)
      if (jobFlush === undefined) jobFlush = window.setTimeout(flushJobs, 150)
    })
    return () => {
      if (jobFlush !== undefined) window.clearTimeout(jobFlush)
      offJobs()
      offProject()
      offExternal()
      offTool()
      offSettings()
      offLlmAuto()
    }
  }, [reload, toast, update, setProject, persist])

  return (
    <Ctx.Provider
      value={{
        project,
        settings,
        jobs,
        selectedAssets,
        setSelectedAssets,
        update,
        saveNow,
        reload,
        setSettings,
        setProject,
        toast,
        toasts,
        refreshJobs,
        thumbs,
        refreshThumbs,
        startRun,
        deferredCount,
        closePending,
        me,
        readOnly,
        loadError,
        fileTick
      }}
    >
      {children}
    </Ctx.Provider>
  )
}
