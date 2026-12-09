// SPDX-License-Identifier: AGPL-3.0-only
import { Empty, PageHead } from '../components/overlay'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { AnimSegment, AssetSpec, KimodoPrecheck, KimodoStatus } from '../../../shared/types'
import { NeedsBar, useFixNeed } from '../components/Needs'
import { refreshNeeds } from '../needs'
import { useNav } from '../App'
import SystemsView from '../components/AnimSystems'
import BvhViewer from '../components/BvhViewer'
import { Icon } from '../components/icons'
import { AssetThumb, hashSeed, jobProgress } from '../components/Thumb'
import { Select, Toggle } from '../components/ui'
import { forgeUrl, useStore } from '../store'

import { L } from '../../../shared/i18n'
const PIPELINE = 'tpl_anim_kimodo'

interface Draft {
  id?: string
  name: string
  idea: string
  segments: AnimSegment[]
  loop: boolean
  rootMotion: string
}
const EMPTY: Draft = {
  name: '',
  idea: '',
  segments: [],
  loop: false,
  rootMotion: 'root'
}

function draftFrom(a: AssetSpec): Draft {
  const texts = (a.extra['Kimodo'] ?? '').split(/\r?\n/).filter(Boolean)
  const secs = (a.extra['Süre'] ?? '')
    .split(/[\s,;]+/)
    .map(Number)
    .filter((x) => x > 0)
  return {
    id: a.id,
    name: a.name,
    idea: a.description.split('\n')[0] ?? '',
    segments: texts.map((t, i) => ({
      text: t,
      seconds: secs[Math.min(i, secs.length - 1)] || 4
    })),
    loop: a.extra['Döngü'] === 'evet',
    rootMotion: a.extra['RootMotion'] || (a.extra['Döngü'] === 'evet' ? 'inplace' : 'root')
  }
}

/** Kurulumun servis dışındaki eksik adımları */
const missingOf = (st: KimodoStatus | null) => (st ? st.steps.filter((x) => x.id !== 'start' && !x.done) : [])

/**
 * Kimodo durumu (Üret düğmesi ve kurulum kutusu aynı durumu görür). Sorgu PowerShell çalıştırır: kurulum kutusu
 * görünürken 8 sn'de, değilken dakikada bir yenilenir.
 */
function useKimodoStatus(visible: boolean) {
  const [st, setSt] = useState<KimodoStatus | null>(null)
  const refresh = useCallback(
    () =>
      window.forge.kimodo.status().then(setSt, (e: Error) =>
        setSt({
          backend: 'native',
          steps: [],
          running: false,
          healthy: false,
          error: e.message
        })
      ),
    []
  )
  useEffect(() => {
    refresh()
    // Pencere simge durumundayken sorulmaz; geri gelince hemen tazelenir
    const t = window.setInterval(() => !document.hidden && refresh(), visible ? 8000 : 60000)
    const back = () => !document.hidden && refresh()
    document.addEventListener('visibilitychange', back)
    return () => {
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', back)
    }
  }, [refresh, visible])
  return { st, refresh }
}

function KimodoPanel({ st, refresh }: { st: KimodoStatus | null; refresh: () => void }) {
  const { settings, setSettings, toast } = useStore()
  const fixNeed = useFixNeed()
  const [busyStep, setBusyStep] = useState('')
  const [lines, setLines] = useState<string[]>([])
  const [pre, setPre] = useState<KimodoPrecheck | null>(null)
  const [installErr, setInstallErr] = useState('')

  useEffect(() => window.forge.kimodo.onLog((l) => setLines((x) => [...x.slice(-300), l])), [])
  const missing = missingOf(st)
  const installed = !!st && !missing.length
  // Kurulu değilken ön denetim (ekran kartı, disk, Hugging Face, Blender); anahtar ya da klasör değişince yenilenir
  const loaded = !!st
  useEffect(() => {
    if (!loaded || installed) return
    let live = true
    window.forge.kimodo.precheck().then(
      (r) => live && setPre(r),
      () => undefined
    )
    return () => {
      live = false
    }
  }, [loaded, installed, settings?.hasKeys.huggingface, settings?.kimodoHome, settings?.blenderPath])

  const install = async () => {
    setBusyStep('all')
    setInstallErr('')
    setLines((x) => [...x, L('▶ Kimodo kuruluyor', '▶ Installing Kimodo')])
    try {
      await window.forge.kimodo.install()
      toast(L('Kimodo kuruldu ve servis hazır', 'Kimodo is installed and the service is ready'), 'ok')
    } catch (e) {
      setInstallErr((e as Error).message)
    } finally {
      setBusyStep('')
      refresh()
      void refreshNeeds()
    }
  }

  const moveHome = async (to: string) => {
    await window.forge.settings.set({ kimodoHome: to })
    setSettings(await window.forge.settings.get())
    toast(L(`Kimodo klasörü: ${to}`, `Kimodo folder: ${to}`), 'ok')
    refresh()
  }

  const step = async (id: string) => {
    setBusyStep(id)
    setLines((x) => [...x, `▶ ${id}`])
    try {
      await window.forge.kimodo.step(id)
      toast(L(`Kimodo: ${id} tamam`, `Kimodo: ${id} done`), 'ok')
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusyStep('')
      refresh()
    }
  }

  const led = st?.healthy ? 'on' : st?.running ? 'wait' : ''
  const next = st?.steps.find((s) => !s.done)
  return (
    <section className="panel" id="kimodo-setup">
      <div className="panel-head">
        <Icon name="cube" size={16} />
        <h3>NVIDIA Kimodo</h3>
        <span className="spacer" />
        <span className="chip">{st?.backend === 'wsl' ? 'WSL2 + Docker' : L('Yerel Windows', 'Native Windows')}</span>
        <button className="btn ghost" style={{ height: 28, padding: '0 6px' }} onClick={refresh} title={L('Durumu yenile', 'Refresh the status')} aria-label={L('Durumu yenile', 'Refresh the status')}>
          <Icon name="refresh" size={14} />
        </button>
      </div>
      <div className="panel-body">
        <div className="svc">
          <span className={`led ${led}`} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{st?.healthy ? L('Servis hazır', 'Service ready') : st?.running ? L('Servis açılıyor…', 'Service starting…') : L('Servis kapalı', 'Service stopped')}</b>
            <div className="muted small ellipsis">
              {st?.healthy
                ? `${st.model ?? 'Kimodo'} · ${st.device ?? ''}${st.busy ? L(' · üretiyor', ' · generating') : ''}`
                : (st?.error ?? L('Metinden hareket üretimi (yerel GPU)', 'Motion generation from text (local GPU)'))}
            </div>
          </div>
          {st?.healthy || st?.running ? (
            <button className="btn" disabled={!!busyStep} onClick={() => step('stop')}>
              {L('Durdur', 'Stop')}
            </button>
          ) : (
            <button className="btn primary" disabled={!!busyStep || (st?.steps.some((s) => s.id !== 'start' && !s.done) ?? true)} onClick={() => step('start')}>
              <Icon name="play" size={13} /> {L('Başlat', 'Start')}
            </button>
          )}
        </div>
        {st && !installed && st.backend === 'native' && (
          <div className="km-install">
            <b>{L('Kimodo bu bilgisayarda kurulu değil', 'Kimodo is not installed on this computer')}</b>
            <p className="muted small">
              {L(
                'Tek düğme: Python + PyTorch, NVIDIA’nın Kimodo deposu ve bağımlılıklar iner, Hugging Face erişimi denetlenir ve servis açılır. Toplam ~25 GB; bağlantına göre 15–40 dakika sürer. Yarıda kalırsa aynı düğme kaldığı yerden sürdürür.',
                'One button: Python + PyTorch, NVIDIA’s Kimodo repository and dependencies download, Hugging Face access is checked and the service starts. About 25 GB in total; 15–40 minutes depending on your connection. If it stops, the same button continues where it left off.'
              )}
            </p>
            {pre && (
              <div className="km-checks">
                <div className={`km-check ${pre.gpu ? 'ok' : 'bad'}`}>
                  <Icon name={pre.gpu ? 'check' : 'alert'} size={13} />
                  <span>
                    {pre.gpu
                      ? L(`Ekran kartı: ${pre.gpu.name}${pre.gpu.vramGb ? ` (${pre.gpu.vramGb} GB)` : ''}`, `Graphics card: ${pre.gpu.name}${pre.gpu.vramGb ? ` (${pre.gpu.vramGb} GB)` : ''}`)
                      : L('NVIDIA ekran kartı bulunamadı: Kimodo CUDA ister, bu bilgisayarda çalışmayabilir.', 'No NVIDIA graphics card found: Kimodo needs CUDA and may not run on this computer.')}
                  </span>
                </div>
                <div className={`km-check ${(pre.diskFreeGb ?? 0) >= pre.needsGb ? 'ok' : 'bad'}`}>
                  <Icon name={(pre.diskFreeGb ?? 0) >= pre.needsGb ? 'check' : 'alert'} size={13} />
                  <span>
                    {L(
                      `Disk: ${pre.home.slice(0, 2)} sürücüsünde ${pre.diskFreeGb ?? '?'} GB boş (gereken ~25 GB)`,
                      `Disk: ${pre.diskFreeGb ?? '?'} GB free on ${pre.home.slice(0, 2)} (needs ~25 GB)`
                    )}
                  </span>
                  {pre.suggestHome && (
                    <button className="btn" disabled={!!busyStep} onClick={() => moveHome(pre.suggestHome!.path)} title={pre.suggestHome.path}>
                      {L(
                        `${pre.suggestHome.path.slice(0, 2)} diskine kur (${Math.round(pre.suggestHome.freeGb)} GB boş)`,
                        `Install on ${pre.suggestHome.path.slice(0, 2)} (${Math.round(pre.suggestHome.freeGb)} GB free)`
                      )}
                    </button>
                  )}
                </div>
                <div className={`km-check ${pre.huggingface ? 'ok' : 'bad'}`}>
                  <Icon name={pre.huggingface ? 'check' : 'alert'} size={13} />
                  <span>
                    {pre.huggingface
                      ? L('Hugging Face bağlı (Llama-3 lisansı kurulumda denetlenir)', 'Hugging Face connected (the Llama-3 license is checked during setup)')
                      : L(
                          'Hugging Face anahtarı yok: kurulumun son adımı için gerekli, indirmeler beklemeden başlar.',
                          'No Hugging Face key: needed for the last step; downloads start without waiting.'
                        )}
                  </span>
                  {!pre.huggingface && (
                    <button className="btn" onClick={() => fixNeed('huggingface')}>
                      {L('Bağla', 'Connect')}
                    </button>
                  )}
                  <a className="btn ghost" href="https://huggingface.co/meta-llama/Meta-Llama-3-8B-Instruct" target="_blank" rel="noreferrer">
                    {L('Lisans ↗', 'License ↗')}
                  </a>
                </div>
                <div className={`km-check ${pre.blender ? 'ok' : 'bad'}`}>
                  <Icon name={pre.blender ? 'check' : 'alert'} size={13} />
                  <span>
                    {pre.blender
                      ? L('Blender hazır (hareketi FBX’e çevirir)', 'Blender ready (converts the motion to FBX)')
                      : L('Blender yok: üretilen hareket Unreal için FBX’e Blender’da çevrilir.', 'No Blender: the generated motion is converted to FBX for Unreal in Blender.')}
                  </span>
                  {!pre.blender && (
                    <button className="btn" onClick={() => fixNeed('blender')}>
                      {L('Blender’ı göster', 'Set Blender')}
                    </button>
                  )}
                </div>
              </div>
            )}
            <button className="btn primary big km-go" disabled={!!busyStep} onClick={install}>
              {busyStep === 'all' ? <span className="spinner" /> : <Icon name="download" size={15} />}{' '}
              {busyStep === 'all'
                ? L('Kuruluyor… (aşağıdaki çıktıyı izleyebilirsin)', 'Installing… (watch the output below)')
                : st.steps.some((x) => x.done)
                  ? L('Kuruluma devam et', 'Continue setup')
                  : L('Kimodo’yu kur', 'Install Kimodo')}
            </button>
            {installErr && (
              <div className="kimodo-warn small" style={{ marginTop: 10 }}>
                <Icon name="alert" size={14} />
                <div>{installErr}</div>
              </div>
            )}
          </div>
        )}
        <div className="steps">
          {st?.steps.map((s, i) => (
            <div key={s.id} className={`step ${s.done ? 'done' : ''}`}>
              <span className="dot">{s.done ? <Icon name="check" size={11} strokeWidth={3} /> : i + 1}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div>{s.label}</div>
                {s.hint && <div className="dim small">{s.hint}</div>}
              </div>
              {s.id === 'token' && !settings?.hasKeys.huggingface ? (
                <button className="btn" onClick={() => fixNeed('huggingface')}>
                  {L('Anahtar', 'Key')}
                </button>
              ) : (
                <button className={`btn ${next?.id === s.id && installed ? 'primary' : ''}`} disabled={!!busyStep} onClick={() => step(s.id)} style={{ height: 28 }}>
                  {busyStep === s.id ? <span className="spinner" /> : s.done ? L('Tekrar', 'Again') : L('Kur', 'Install')}
                </button>
              )}
            </div>
          ))}
        </div>
        {st?.backend === 'wsl' && st.virtualization === false && (
          <p className="small" style={{ color: 'var(--warn)', marginTop: 10 }}>
            {L(
              'BIOS’ta sanallaştırma (SVM / VT-x) kapalı. WSL yolu için açılmalı — ya da Ayarlar’dan “Yerel Windows” arka ucunu seç.',
              'Virtualization (SVM / VT-x) is off in the BIOS. Turn it on for the WSL path — or pick the “Native Windows” backend in Settings.'
            )}
          </p>
        )}
        <div className="console">{lines.length ? lines.join('\n') : L('Kurulum çıktısı burada görünecek.', 'Setup output will appear here.')}</div>
        <button className="btn ghost" style={{ marginTop: 6 }} onClick={async () => setLines((await window.forge.kimodo.logs()).split(/\r?\n/).slice(-200))}>
          <Icon name="terminal" size={14} /> {L('Servis günlüğü', 'Service log')}
        </button>
      </div>
    </section>
  )
}

export default function AnimPage() {
  const { project, jobs, update, toast, startRun } = useStore()
  const nav = useNav()
  const p = project!
  const characters = useMemo(() => p.assets.filter((a) => a.kind === 'character'), [p.assets])
  const [charId, setCharId] = useState(characters[0]?.id ?? '')
  const char = characters.find((c) => c.id === charId) ?? characters[0]
  const clips = useMemo(() => p.assets.filter((a) => a.kind === 'animation' && a.parentId === char?.id), [p.assets, char?.id])
  const [d, setD] = useState<Draft>(EMPTY)
  const [suggesting, setSuggesting] = useState(false)
  const [mode, setModeState] = useState<'clips' | 'systems'>(() => {
    try {
      return localStorage.getItem('forge.animMode') === 'clips' ? 'clips' : 'systems'
    } catch {
      return 'systems'
    }
  })
  const setMode = (m: 'clips' | 'systems') => {
    setModeState(m)
    try {
      localStorage.setItem('forge.animMode', m)
    } catch {
      /* yok say */
    }
  }

  const [showSetup, setShowSetup] = useState(false)
  const kimodo = useKimodoStatus(mode === 'clips' || showSetup)
  const kMissing = missingOf(kimodo.st)

  /** Kimodo kurulum kutusunu gösterir (Sistemler'de açılır, Tek kliplerde sağdadır) */
  const openSetup = useCallback(() => {
    setShowSetup(true)
    window.setTimeout(() => document.getElementById('kimodo-setup')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120)
  }, [])
  // Başka bir sayfadaki "Kimodo'yu kur" düğmesinden gelindi
  useEffect(() => {
    try {
      if (sessionStorage.getItem('forge.kimodoSetup')) {
        sessionStorage.removeItem('forge.kimodoSetup')
        openSetup()
      }
    } catch {
      /* depolama kapalı */
    }
    const on = () => {
      try {
        sessionStorage.removeItem('forge.kimodoSetup')
      } catch {
        /* depolama kapalı */
      }
      openSetup()
    }
    window.addEventListener('forge:kimodo-setup', on)
    return () => window.removeEventListener('forge:kimodo-setup', on)
  }, [openSetup])

  useEffect(() => setD(EMPTY), [char?.id])

  const jobFor = (id: string) => jobs.filter((j) => j.assetId === id).sort((a, b) => b.createdAt - a.createdAt)[0]
  const bvhFor = (id: string) => {
    for (const j of jobs.filter((x) => x.assetId === id && x.status === 'done').sort((a, b) => b.createdAt - a.createdAt))
      for (const n of Object.values(j.nodes)) for (const o of Object.values(n.outputs ?? {})) if (o.kind === 'animation') return o
    return undefined
  }
  const art = d.id ? bvhFor(d.id) : clips.map((c) => bvhFor(c.id)).find(Boolean)
  const curJob = d.id ? jobFor(d.id) : undefined
  const total = d.segments.reduce((s, x) => s + x.seconds, 0)

  const suggest = async () => {
    if (!d.idea.trim() || !char) return
    setSuggesting(true)
    try {
      const r = await window.forge.kimodo.suggest(d.idea, `${char.name}: ${char.description}`)
      setD((cur) => ({
        ...cur,
        segments: r.segments,
        loop: r.loop,
        name: cur.name || r.name,
        rootMotion: r.loop ? 'inplace' : cur.rootMotion
      }))
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setSuggesting(false)
    }
  }

  const produce = async () => {
    if (!char) return
    // Kurulum eksikse iş kuyruğa girip "servis çalışmıyor" diye düşmesin
    if (kMissing.length) {
      openSetup()
      return toast(L('Önce Kimodo’yu kurun: sağdaki NVIDIA Kimodo kutusu', 'Install Kimodo first: the NVIDIA Kimodo box on the right'), 'error')
    }
    const segs = d.segments.length ? d.segments : d.idea.trim() ? [{ text: d.idea.trim(), seconds: 4 }] : []
    if (!segs.length) return toast(L('Önce ne yapacağını yaz', 'First write what it should do'), 'error')
    const used = new Set(p.assets.map((a) => a.id))
    let id = d.id
    if (!id) {
      let n = 1
      while (used.has(`ANM${String(n).padStart(3, '0')}`)) n++
      id = `ANM${String(n).padStart(3, '0')}`
    }
    const asset: AssetSpec = {
      ...(p.assets.find((a) => a.id === id) ?? {
        id,
        kind: 'animation',
        category: char.category,
        subcategory: 'animasyon',
        size: '',
        materials: '',
        variants: '',
        triBudget: 0,
        budgetNote: '',
        priority: 'P1',
        source: 'Animasyon Stüdyosu'
      }),
      name: d.name.trim() || `${char.name} ${segs[0].text.split(' ').slice(0, 3).join(' ')}`,
      description: d.idea || segs.map((s) => s.text).join(' → '),
      status: 'Sırada',
      parentId: char.id,
      extra: {
        Kimodo: segs.map((s) => s.text).join('\n'),
        Süre: segs.map((s) => s.seconds).join(','),
        Döngü: d.loop ? 'evet' : 'hayır',
        RootMotion: d.rootMotion
      }
    } as AssetSpec
    update((pr) => ({
      ...pr,
      assets: pr.assets.some((a) => a.id === id) ? pr.assets.map((a) => (a.id === id ? asset : a)) : [...pr.assets, asset]
    }))
    setD({ ...d, id, name: asset.name, segments: segs })
    const charBusy = jobs.some((j) => j.assetId === char.id && (j.status === 'running' || j.status === 'queued'))
    try {
      await startRun(PIPELINE, [id], charBusy ? char.id : undefined)
      toast(charBusy ? L('Karakter üretimi bitince animasyon başlayacak', 'The animation starts when the character is done') : L('Kimodo üretimi başladı', 'Kimodo generation started'), 'ok')
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }

  const setSeg = (i: number, patch: Partial<AnimSegment>) =>
    setD({
      ...d,
      segments: d.segments.map((s, j) => (j === i ? { ...s, ...patch } : s))
    })

  // Diğer stüdyolarla aynı başlık (simge, başlık, açıklama); boş durumda da görünür
  const head = (
    <PageHead
      icon={<Icon name="anim" size={22} />}
      title={L('Animasyon Stüdyosu', 'Animation Studio')}
      lead={L(
        'Karakterlere NVIDIA Kimodo ile animasyon: tek klipler ya da oyun için hazır animasyon sistemleri',
        'Animate characters with NVIDIA Kimodo: single clips or game-ready animation systems'
      )}
      info={L(
        'Kimodo yazdığın tarifi insan iskeletinde (SOMA) harekete çevirir; sonuç Unreal’ın Manny iskeletine aktarılır. Sistemler: Blend Space, Montage, Aim Offset, durum makinesi ve Motion Matching için birbirine uyan klip setleri. Kimodo bu sayfadaki NVIDIA Kimodo kutusundan kurulur; kurulum klasörü ve yöntemi Ayarlar → Animasyon’dadır.',
        'Kimodo turns your description into motion on a human skeleton (SOMA); the result is retargeted to Unreal’s Manny skeleton. Systems: matching clip sets for Blend Space, Montage, Aim Offset, state machine and Motion Matching. Kimodo is installed from the NVIDIA Kimodo box on this page; its folder and method are in Settings → Animation.'
      )}
    />
  )

  if (!characters.length)
    return (
      <div className="anim-wrap">
        {head}
        <div className="stage-empty" style={{ position: 'relative', flex: 1 }}>
          <Empty
            icon={<Icon name="anim" size={26} />}
            title={L('Henüz karakter yok', 'No characters yet')}
            text={L('Kimodo insan iskeletiyle (SOMA → Manny) çalışır. Önce Atölye’de bir karakter üret.', 'Kimodo works with a human skeleton (SOMA → Manny). Make a character in the Workshop first.')}
          >
            <button className="btn primary" onClick={() => nav.go('home')}>
              <Icon name="spark" size={15} /> {L('Karakter üret', 'Make a character')}
            </button>
          </Empty>
        </div>
      </div>
    )

  const tabs = (
    <div className="anim-tabs">
      <div className="seg">
        <button className={mode === 'systems' ? 'on' : ''} onClick={() => setMode('systems')}>
          <Icon name="grid" size={13} /> {L('Sistemler', 'Systems')} <span className="n">{(p.animSystems ?? []).length}</span>
        </button>
        <button className={mode === 'clips' ? 'on' : ''} onClick={() => setMode('clips')}>
          <Icon name="anim" size={13} /> {L('Tek klipler', 'Single clips')}
        </button>
      </div>
      <span className="dim small">
        {mode === 'systems'
          ? L('Blend Space, Montage, Aim Offset, durum makinesi, Motion Matching — senkron klip setleri', 'Blend Space, Montage, Aim Offset, state machine, Motion Matching — synchronized clip sets')
          : L('Serbest tarifle tek animasyon üret', 'Make a single animation from a free description')}
      </span>
    </div>
  )

  if (mode === 'systems')
    return (
      <div className="anim-wrap">
        {head}
        {tabs}
        <NeedsBar pipelines={[PIPELINE]} title={L('Animasyon üretmek için kurulum eksik', 'Setup is missing to make animations')} onFix={{ kimodo: openSetup }} />
        {showSetup && kMissing.length > 0 && (
          <div className="kimodo-need-wrap">
            <KimodoPanel st={kimodo.st} refresh={kimodo.refresh} />
            <button className="btn ghost" style={{ justifySelf: 'start' }} onClick={() => setShowSetup(false)}>
              {L('Kurulumu gizle', 'Hide setup')}
            </button>
          </div>
        )}
        <SystemsView characters={characters} charId={char?.id ?? ''} setCharId={setCharId} />
      </div>
    )

  return (
    <div className="anim-wrap">
      {head}
      {tabs}
      <NeedsBar pipelines={[PIPELINE]} title={L('Animasyon üretmek için kurulum eksik', 'Setup is missing to make animations')} onFix={{ kimodo: openSetup }} />
      <div className="anim">
        <section className="panel">
          <div className="panel-head">
            <Icon name="anim" size={16} />
            <h3>{L('Karakterler', 'Characters')}</h3>
          </div>
          <div className="panel-body">
            {characters.map((c) => (
              <div key={c.id} className={`char-item ${c.id === char?.id ? 'on' : ''}`} onClick={() => setCharId(c.id)}>
                <div className="av">
                  <AssetThumb id={c.id} kind="character" seed={hashSeed(c.id)} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <b className="ellipsis" style={{ display: 'block' }}>
                    {c.name}
                  </b>
                  <span className="muted small">
                    {p.assets.filter((a) => a.kind === 'animation' && a.parentId === c.id).length} klip · {c.status || 'bekliyor'}
                  </span>
                </div>
              </div>
            ))}
            <div className="section-title" style={{ margin: '18px 4px 8px', fontSize: 12.5 }}>
              {L('Klipler', 'Clips')}
              <span className="spacer" />
              <button className="btn ghost" style={{ height: 26, padding: '0 6px' }} onClick={() => setD(EMPTY)} title={L('Yeni klip', 'New clip')}>
                <Icon name="plus" size={14} />
              </button>
            </div>
            {clips.map((c) => {
              const j = jobFor(c.id)
              return (
                <div key={c.id} className={`clip ${d.id === c.id ? 'on' : ''}`} onClick={() => setD(draftFrom(c))}>
                  <b className="ellipsis" style={{ display: 'block', fontSize: 12.5 }}>
                    {c.name}
                  </b>
                  <div className="row between small muted">
                    <span>
                      {(c.extra['Süre'] ?? '')
                        .split(',')
                        .filter(Boolean)
                        .reduce((s, x) => s + Number(x), 0) || '?'}{' '}
                      {L('sn', 's')}
                    </span>
                    <span>
                      {j
                        ? {
                            queued: L('sırada', 'queued'),
                            running: `%${jobProgress(j)}`,
                            done: L('hazır', 'ready'),
                            failed: L('hata', 'failed'),
                            canceled: L('iptal', 'canceled')
                          }[j.status]
                        : L('üretilmedi', 'not generated')}
                    </span>
                  </div>
                </div>
              )
            })}
            {!clips.length && (
              <p className="dim small" style={{ padding: '0 4px' }}>
                {L('Bu karakterin henüz klibi yok.', 'This character has no clips yet.')}
              </p>
            )}
          </div>
        </section>

        <section className="panel">
          {art ? (
            <BvhViewer key={art.bvh} url={forgeUrl(art.bvh)} />
          ) : (
            <div className="stage">
              <div className="stage-empty">
                <div>
                  <Icon name="anim" size={42} style={{ color: '#ff4f9a' }} />
                  <h2 style={{ marginTop: 10 }}>{L('Hareketi tarif et', 'Describe the motion')}</h2>
                  <p className="muted">
                    {L(
                      '“Yorgun adımlarla yürür, durur ve etrafına bakınır” gibi. Üretilen hareket burada 3B oynar.',
                      'For example “walks with tired steps, stops and looks around”. The generated motion plays here in 3D.'
                    )}
                  </p>
                </div>
              </div>
            </div>
          )}
          <div style={{ padding: 14, borderTop: '1px solid var(--line)' }}>
            <div className="row" style={{ marginBottom: 8 }}>
              <input
                className="input"
                style={{ flex: 1 }}
                placeholder={L('Klip adı (ör. Yürüyüş döngüsü)', 'Clip name (e.g. Walk loop)')}
                value={d.name}
                onChange={(e) => setD({ ...d, name: e.target.value })}
              />
              <div style={{ width: 160 }}>
                <Select
                  value={d.rootMotion}
                  onChange={(v) => setD({ ...d, rootMotion: v })}
                  options={[
                    { value: 'root', label: 'Root motion' },
                    { value: 'inplace', label: L('Yerinde', 'In place') },
                    { value: 'raw', label: L('Ham', 'Raw') }
                  ]}
                />
              </div>
              <Toggle value={d.loop} onChange={(v) => setD({ ...d, loop: v })} label={L('Döngü', 'Loop')} />
            </div>
            <div className="composer" style={{ maxWidth: 'none' }}>
              <textarea
                rows={2}
                placeholder={L('Ne yapsın? Türkçe yazabilirsin — yapay zekâ Kimodo’nun anlayacağı segmentlere çevirir.', 'What should it do? AI turns your text into segments Kimodo understands.')}
                value={d.idea}
                onChange={(e) => setD({ ...d, idea: e.target.value })}
              />
              <button className="btn" disabled={suggesting || !d.idea.trim()} onClick={suggest} title={L('Yapay zekâ ile segmentlere çevir', 'Split into segments with AI')}>
                {suggesting ? <span className="spinner" /> : <Icon name="wand" size={15} />} {L('Segmentle', 'Segment')}
              </button>
            </div>
            {d.segments.length > 0 && (
              <>
                <div className="timeline">
                  {d.segments.map((s, i) => (
                    <div key={i} className="seg-block" style={{ flex: s.seconds }} title={s.text}>
                      <b>
                        {i + 1} · {s.seconds} sn
                      </b>
                      <span className="ellipsis" style={{ display: 'block' }}>
                        {s.text}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="col" style={{ gap: 6 }}>
                  {d.segments.map((s, i) => (
                    <div key={i} className="row">
                      <span className="chip pink" style={{ width: 30, justifyContent: 'center' }}>
                        {i + 1}
                      </span>
                      <input className="input" style={{ flex: 1 }} value={s.text} onChange={(e) => setSeg(i, { text: e.target.value })} />
                      <input
                        className="input"
                        type="number"
                        min={1}
                        max={10}
                        step={0.5}
                        style={{ width: 70 }}
                        value={s.seconds}
                        onChange={(e) => setSeg(i, { seconds: Number(e.target.value) || 1 })}
                      />
                      <button
                        className="btn ghost"
                        title={L('Bölümü sil', 'Delete the segment')}
                        aria-label={L('Bölümü sil', 'Delete the segment')}
                        onClick={() =>
                          setD({
                            ...d,
                            segments: d.segments.filter((_, j) => j !== i)
                          })
                        }
                      >
                        <Icon name="x" size={13} />
                      </button>
                    </div>
                  ))}
                  <button
                    className="btn ghost"
                    style={{ alignSelf: 'flex-start' }}
                    onClick={() =>
                      setD({
                        ...d,
                        segments: [...d.segments, { text: '', seconds: 3 }]
                      })
                    }
                  >
                    <Icon name="plus" size={13} /> {L('Segment ekle', 'Add segment')}
                  </button>
                </div>
              </>
            )}
            <div className="row" style={{ marginTop: 12 }}>
              <span className="muted small">
                {d.segments.length
                  ? L(`${d.segments.length} segment · ${total.toFixed(1)} sn`, `${d.segments.length} segments · ${total.toFixed(1)} s`)
                  : L('Segment yoksa açıklama tek parça kullanılır', 'Without segments, the description is used as one piece')}{' '}
                · {L(`${char?.name} iskeletine otomatik retarget`, `auto-retarget to the ${char?.name} skeleton`)}
              </span>
              <span className="spacer" />
              {curJob && (curJob.status === 'running' || curJob.status === 'queued') ? (
                <span className="chip accent">
                  <span className="pulse" /> {L(`üretiliyor %${jobProgress(curJob)}`, `generating ${jobProgress(curJob)}%`)}
                </span>
              ) : (
                <button className="btn primary big" disabled={!d.idea.trim() && !d.segments.length} onClick={produce}>
                  <Icon name="bolt" size={16} /> {d.id ? L('Yeniden üret', 'Regenerate') : L('Üret', 'Generate')}
                </button>
              )}
            </div>
            {kimodo.st && !kMissing.length && !kimodo.st.healthy && (
              <p className="muted small" style={{ marginTop: 8 }}>
                {L(
                  'Kimodo servisi kapalı: “Üret”e basınca kendiliğinden açılır (ilk açılışta modeller iner, birkaç dakika sürebilir).',
                  'The Kimodo service is stopped: it starts by itself when you press “Generate” (models download on the first start, this can take a few minutes).'
                )}
              </p>
            )}
            {curJob?.status === 'failed' && (
              <p className="small" style={{ color: 'var(--err)', marginTop: 8 }}>
                {curJob.error}
              </p>
            )}
          </div>
        </section>

        <KimodoPanel st={kimodo.st} refresh={kimodo.refresh} />
      </div>
    </div>
  )
}
