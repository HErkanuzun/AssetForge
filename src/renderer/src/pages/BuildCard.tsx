// SPDX-License-Identifier: AGPL-3.0-only
// Oyun derlemesi kartı: Unreal projesi, sürüm / yapılandırma, Steam ve itch.io kimlikleri; canlı aşama ve günlük.
import { useEffect, useRef, useState } from 'react'
import { STAGE_LABEL, type BuildConfig, type BuildResult, type BuildStage, type ReleaseSettings, type UeProjectInfo } from '../../../shared/build'
import { AsyncButton, Field, Select, TextInput } from '../components/ui'
import { useStore } from '../store'

const STAGES: BuildStage[] = ['prepare', 'build', 'cook', 'stage', 'package', 'archive', 'done']
const MAX_LOG = 400

function stageClass(i: number, cur: BuildStage, at: number): string {
  if (cur === 'done') return 's-done'
  if (cur === 'failed') return i < at ? 's-done' : i === at ? 's-failed' : ''
  return i < at ? 's-done' : i === at ? 's-running' : ''
}

export default function BuildCard() {
  const { project, update, toast, saveNow } = useStore()
  const rs: ReleaseSettings = project?.release ?? {}
  const set = (p: Partial<ReleaseSettings>) => update((pr) => ({ ...pr, release: { ...pr.release, ...p } }))
  const [info, setInfo] = useState<UeProjectInfo | null>(null)
  const [stage, setStage] = useState<BuildStage | null>(null)
  const [last, setLast] = useState<BuildStage>('prepare')
  // Yalnızca Blueprint projede C++ derleme aşaması yok: gelmedikçe gösterilmez
  const [sawBuild, setSawBuild] = useState(false)
  const [busy, setBusy] = useState(false)
  const [log, setLog] = useState<string[]>([])
  const [result, setResult] = useState<BuildResult | null>(null)
  const [opts, setOpts] = useState({ clean: false, zip: true })
  const logRef = useRef<HTMLPreElement>(null)

  useEffect(() => {
    const offLog = window.forge.release.onBuildLog((lines) => setLog((l) => [...l, ...lines].slice(-MAX_LOG)))
    const offStage = window.forge.release.onBuildStage((s) => {
      setStage(s)
      if (s === 'build') setSawBuild(true)
      if (s !== 'done' && s !== 'failed') setLast(s)
    })
    window.forge.release.buildRunning().then(
      (r) => r && setBusy(true),
      () => undefined
    )
    return () => {
      offLog()
      offStage()
    }
  }, [])
  useEffect(() => {
    const el = logRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [log])

  if (!project) return null
  const config: BuildConfig = rs.config ?? 'Shipping'
  const stages = STAGES.filter((s) => s !== 'build' || sawBuild || (info && !info.blueprintOnly))
  const at = Math.max(0, stages.indexOf(stage === 'failed' || stage === 'done' ? last : (stage ?? 'prepare')))
  const issues = result ? [...result.warnings, ...(result.ok ? [] : result.errors.slice(-6))] : []

  return (
    <section className="card">
      <div className="row between">
        <h3>Oyun derlemesi (Win64)</h3>
        <div className="row" style={{ gap: 8 }}>
          {busy && (
            <button className="btn ghost" onClick={() => window.forge.release.cancelBuild()}>
              İptal
            </button>
          )}
          <AsyncButton
            className="primary"
            disabled={busy}
            onClick={async () => {
              await saveNow()
              setBusy(true)
              setLog([])
              setResult(null)
              setStage('prepare')
              setLast('prepare')
              setSawBuild(false)
              try {
                const r = await window.forge.release.build(project, rs, { config, version: rs.version ?? '', ...opts })
                setResult(r)
                setStage(r.stage)
                toast(
                  r.ok ? `Derleme hazır: ${(r.bytes / 1048576).toFixed(0)} MB, ${Math.max(1, Math.round(r.seconds / 60))} dk` : `Derleme başarısız: ${r.warnings[0] ?? r.errors.at(-1) ?? ''}`,
                  r.ok ? 'ok' : 'error'
                )
              } catch (e) {
                setStage('failed')
                throw e
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? 'Derleniyor…' : 'Derle'}
          </AsyncButton>
        </div>
      </div>
      <p className="muted small">
        Unreal’ın “Package Project” komutuyla aynı derleme (RunUAT BuildCookRun): pişirme, pak / IoStore, önkoşullar. Çıktı <code>release/builds/</code> altına; ZIP, Steam (SteamPipe) ve itch.io
        (butler) yükleme betikleri yanına yazılır. İlk derleme gölgelendiriciler yüzünden uzun sürebilir.
      </p>
      <div className="grid2">
        <Field label="Unreal projesi (.uproject)" help="Boş = açık editördeki proje">
          <div className="row" style={{ gap: 6 }}>
            <TextInput value={rs.uproject ?? ''} placeholder={info?.uproject ?? 'Açık editörden'} onChange={(v) => set({ uproject: v })} />
            <button
              className="btn ghost small"
              onClick={async () => {
                const [f] = await window.forge.pickFiles([{ name: 'Unreal projesi', extensions: ['uproject'] }])
                if (f) set({ uproject: f })
              }}
            >
              Seç
            </button>
            <AsyncButton
              className="ghost small"
              title="Projeyi, motoru ve kaydedilmemiş paketleri denetler"
              onClick={async () => {
                const i = await window.forge.release.ueProject(rs)
                setInfo(i)
                const kind = i.blueprintOnly ? 'yalnızca Blueprint' : `C++ (${i.gameTarget ?? 'hedef ?'})`
                toast(`${i.uproject.split(/[\\/]/).pop()} · ${kind}${i.dirty.length ? ` · ${i.dirty.length} kaydedilmemiş paket` : ''}`, i.dirty.length ? 'info' : 'ok')
              }}
            >
              Denetle
            </AsyncButton>
          </div>
        </Field>
        <div className="row" style={{ gap: 10 }}>
          <Field label="Sürüm" help="Boş = DefaultGame.ini ProjectVersion, yoksa 1.0.0">
            <TextInput value={rs.version ?? ''} placeholder={info?.projectVersion ?? '1.0.0'} onChange={(v) => set({ version: v })} />
          </Field>
          <Field label="Yapılandırma" help="Shipping = mağaza; Development = konsol ve hata ayıklama açık">
            <Select
              value={config}
              onChange={(v) => set({ config: v as BuildConfig })}
              options={[
                { value: 'Shipping', label: 'Shipping (mağaza)' },
                { value: 'Development', label: 'Development (test)' }
              ]}
            />
          </Field>
        </div>
        <div className="row" style={{ gap: 10 }}>
          <Field label="Steam App ID">
            <TextInput value={rs.steamAppId ?? ''} placeholder="ör. 480" onChange={(v) => set({ steamAppId: v.trim() })} />
          </Field>
          <Field label="Steam Depot ID">
            <TextInput value={rs.steamDepotId ?? ''} placeholder="ör. 481" onChange={(v) => set({ steamDepotId: v.trim() })} />
          </Field>
          <Field label="Steam dalı" help="Boş = yalnızca yükle; varsayılan dala Steamworks’ten alınır">
            <TextInput value={rs.steamBranch ?? ''} placeholder="beta" onChange={(v) => set({ steamBranch: v.trim() })} />
          </Field>
        </div>
        <div className="row" style={{ gap: 10 }}>
          <Field label="itch.io hedefi" help="kullanıcı/oyun (butler push)">
            <TextInput value={rs.itchTarget ?? ''} placeholder="kullanici/oyunum" onChange={(v) => set({ itchTarget: v.trim() })} />
          </Field>
          <Field label="Motor klasörü" help="Boş = otomatik (Epic Launcher kurulumu ya da açık editör)">
            <TextInput value={rs.engineDir ?? ''} placeholder={info?.engineDir ?? 'otomatik'} onChange={(v) => set({ engineDir: v })} />
          </Field>
        </div>
      </div>
      <div className="row" style={{ gap: 14, flexWrap: 'wrap' }}>
        <label className="small" title="Önceki pişirilmiş içeriği silip baştan pişirir (yavaş; garip hatalarda)">
          <input type="checkbox" checked={opts.clean} onChange={(e) => setOpts({ ...opts, clean: e.target.checked })} /> Temiz derleme
        </label>
        <label className="small" title="itch.io ya da elle yükleme için tek dosya">
          <input type="checkbox" checked={opts.zip} onChange={(e) => setOpts({ ...opts, zip: e.target.checked })} /> ZIP
        </label>
        {info && (
          <span className="muted small">
            {info.engineVersion ?? info.engineDir} · {info.via === 'editor' ? 'açık editörden' : 'dosyadan'}
          </span>
        )}
      </div>
      {stage && (
        <div className="build-stages">
          {stages.map((s, i) => (
            <span key={s} className={`pill ${stageClass(i, stage, at)}`}>
              {STAGE_LABEL[s]}
            </span>
          ))}
        </div>
      )}
      {log.length > 0 && (
        <pre ref={logRef} className="build-log">
          {log.join('\n')}
        </pre>
      )}
      {result && (
        <div className="pack-result">
          <div className="small">
            {result.ok ? (
              <>
                <b>{result.exe}</b> · {result.files} dosya · {(result.bytes / 1048576).toFixed(1)} MB · {Math.max(1, Math.round(result.seconds / 60))} dk{result.zip ? ' · ZIP' : ''}
                {result.steam ? ' · Steam betiği' : ''}
                {result.itch ? ' · itch.io betiği' : ''}
              </>
            ) : (
              <b>Derleme başarısız</b>
            )}
          </div>
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <code className="small">{result.dir}</code>
            <button className="btn ghost small" onClick={() => window.forge.openPath(result.dir)}>
              Klasörü aç
            </button>
          </div>
          {issues.length > 0 && (
            <ul className="small gd-issues">
              {issues.map((w, i) => (
                <li key={i}>⚠ {w}</li>
              ))}
            </ul>
          )}
          <div className="small muted">Yükleme adımları ve kontrol listesi: BUILD_INFO.md</div>
        </div>
      )}
    </section>
  )
}
