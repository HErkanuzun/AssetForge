// SPDX-License-Identifier: AGPL-3.0-only
// Oyun derlemesi kartı: Unreal projesi, sürüm / yapılandırma, Steam ve itch.io kimlikleri; canlı aşama ve günlük.
import { CardHead } from '../components/overlay'
import { useEffect, useRef, useState } from 'react'
import { STAGE_LABEL, describePluginIssue, type BuildConfig, type BuildResult, type BuildStage, type ReleaseSettings, type UeProjectInfo } from '../../../shared/build'
import { AsyncButton, Field, Select, TextInput } from '../components/ui'
import { useStore } from '../store'

import { L } from '../../../shared/i18n'
const STAGES: BuildStage[] = ['prepare', 'build', 'cook', 'stage', 'package', 'archive', 'launch', 'done']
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
  const [opts, setOpts] = useState({ clean: false, zip: true, launchTest: true })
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
  const stages = STAGES.filter((s) => (s !== 'build' || sawBuild || (info && !info.blueprintOnly)) && (s !== 'launch' || opts.launchTest || !!result?.launch))
  const at = Math.max(0, stages.indexOf(stage === 'failed' || stage === 'done' ? last : (stage ?? 'prepare')))
  const pluginIssues = result?.pluginIssues ?? info?.pluginIssues ?? []
  const fixable = [...new Set(pluginIssues.filter((i) => i.editorOnly).map((i) => i.plugin))]
  // eklenti sorunu ayrı kutuda gösterilir
  const issues = result ? [...result.warnings, ...(result.ok || result.pluginIssues?.length ? [] : result.errors.slice(-6))] : []

  return (
    <section className="card">
      <CardHead
        title={L('Oyun derlemesi (Win64)', 'Game build (Win64)')}
        sub={L('Unreal’ın Package Project derlemesi, yükleme betikleriyle.', 'Unreal’s Package Project build, with upload scripts.')}
        info={
          <>
            {L(
              'Unreal’ın “Package Project” komutuyla aynı derleme (RunUAT BuildCookRun): pişirme, pak / IoStore, önkoşullar. Çıktı ',
              'The same build as Unreal’s “Package Project” command (RunUAT BuildCookRun): cook, pak / IoStore, prerequisites. Output goes to '
            )}
            <code>release/builds/</code>
            {L(
              '; ZIP, Steam (SteamPipe) ve itch.io (butler) yükleme betikleri yanına yazılır. İlk derleme gölgelendiriciler yüzünden uzun sürebilir.',
              '; ZIP, Steam (SteamPipe) and itch.io (butler) upload scripts are written next to it. The first build can take long because of shaders.'
            )}
          </>
        }
      >
        <div className="row" style={{ gap: 8 }}>
          {busy && (
            <button className="btn ghost" onClick={() => window.forge.release.cancelBuild()}>
              {L('İptal', 'Cancel')}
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
                  r.ok
                    ? L(
                        `Derleme hazır: ${(r.bytes / 1048576).toFixed(0)} MB, ${Math.max(1, Math.round(r.seconds / 60))} dk`,
                        `Build ready: ${(r.bytes / 1048576).toFixed(0)} MB, ${Math.max(1, Math.round(r.seconds / 60))} min`
                      )
                    : L(`Derleme başarısız: ${r.warnings[0] ?? r.errors.at(-1) ?? ''}`, `Build failed: ${r.warnings[0] ?? r.errors.at(-1) ?? ''}`),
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
            {busy ? L('Derleniyor…', 'Building…') : L('Derle', 'Build')}
          </AsyncButton>
        </div>
      </CardHead>
      <div className="grid2">
        <Field label={L('Unreal projesi (.uproject)', 'Unreal project (.uproject)')} help={L('Boş = açık editördeki proje', 'Empty = the project open in the editor')}>
          <div className="row" style={{ gap: 6 }}>
            <TextInput value={rs.uproject ?? ''} placeholder={info?.uproject ?? L('Açık editörden', 'From the open editor')} onChange={(v) => set({ uproject: v })} />
            <button
              className="btn ghost small"
              onClick={async () => {
                const [f] = await window.forge.pickFiles([{ name: 'Unreal projesi', extensions: ['uproject'] }])
                if (f) set({ uproject: f })
              }}
            >
              {L('Seç', 'Choose')}
            </button>
            <AsyncButton
              className="ghost small"
              title={L('Projeyi, motoru ve kaydedilmemiş paketleri denetler', 'Checks the project, the engine and unsaved packages')}
              onClick={async () => {
                const i = await window.forge.release.ueProject(rs)
                setInfo(i)
                const kind = i.blueprintOnly ? L('yalnızca Blueprint', 'Blueprint only') : `C++ (${i.gameTarget ?? L('hedef ?', 'target ?')})`
                toast(
                  `${i.uproject.split(/[\\/]/).pop()} · ${kind}${i.dirty.length ? L(` · ${i.dirty.length} kaydedilmemiş paket`, ` · ${i.dirty.length} unsaved packages`) : ''}`,
                  i.dirty.length ? 'info' : 'ok'
                )
              }}
            >
              {L('Denetle', 'Check')}
            </AsyncButton>
          </div>
        </Field>
        <div className="row" style={{ gap: 10 }}>
          <Field label={L('Sürüm', 'Version')} help={L('Boş = DefaultGame.ini ProjectVersion, yoksa 1.0.0', 'Empty = DefaultGame.ini ProjectVersion, else 1.0.0')}>
            <TextInput value={rs.version ?? ''} placeholder={info?.projectVersion ?? '1.0.0'} onChange={(v) => set({ version: v })} />
          </Field>
          <Field label={L('Yapılandırma', 'Configuration')} help={L('Shipping = mağaza; Development = konsol ve hata ayıklama açık', 'Shipping = store; Development = console and debugging on')}>
            <Select
              value={config}
              onChange={(v) => set({ config: v as BuildConfig })}
              options={[
                { value: 'Shipping', label: L('Shipping (mağaza)', 'Shipping (store)') },
                { value: 'Development', label: 'Development (test)' }
              ]}
            />
          </Field>
        </div>
        <div className="row" style={{ gap: 10 }}>
          <Field label="Steam App ID">
            <TextInput value={rs.steamAppId ?? ''} placeholder={L('ör. 480', 'e.g. 480')} onChange={(v) => set({ steamAppId: v.trim() })} />
          </Field>
          <Field label="Steam Depot ID">
            <TextInput value={rs.steamDepotId ?? ''} placeholder={L('ör. 481', 'e.g. 481')} onChange={(v) => set({ steamDepotId: v.trim() })} />
          </Field>
          <Field
            label={L('Steam dalı', 'Steam branch')}
            help={L('Boş = yalnızca yükle; varsayılan dala Steamworks’ten alınır', 'Empty = upload only; set it live on the default branch in Steamworks')}
          >
            <TextInput value={rs.steamBranch ?? ''} placeholder="beta" onChange={(v) => set({ steamBranch: v.trim() })} />
          </Field>
        </div>
        <div className="row" style={{ gap: 10 }}>
          <Field label={L('itch.io hedefi', 'itch.io target')} help={L('kullanıcı/oyun (butler push)', 'user/game (butler push)')}>
            <TextInput value={rs.itchTarget ?? ''} placeholder={L('kullanici/oyunum', 'user/my-game')} onChange={(v) => set({ itchTarget: v.trim() })} />
          </Field>
          <Field label={L('Motor klasörü', 'Engine folder')} help={L('Boş = otomatik (Epic Launcher kurulumu ya da açık editör)', 'Empty = automatic (Epic Launcher install or the open editor)')}>
            <TextInput value={rs.engineDir ?? ''} placeholder={info?.engineDir ?? L('otomatik', 'automatic')} onChange={(v) => set({ engineDir: v })} />
          </Field>
        </div>
      </div>
      <div className="row" style={{ gap: 14, flexWrap: 'wrap' }}>
        <label
          className="small"
          title={L('Önceki pişirilmiş içeriği silip baştan pişirir (yavaş; garip hatalarda)', 'Deletes previously cooked content and cooks from scratch (slow; for odd errors)')}
        >
          <input type="checkbox" checked={opts.clean} onChange={(e) => setOpts({ ...opts, clean: e.target.checked })} /> {L('Temiz derleme', 'Clean build')}
        </label>
        <label className="small" title={L('itch.io ya da elle yükleme için tek dosya', 'One file for itch.io or manual upload')}>
          <input type="checkbox" checked={opts.zip} onChange={(e) => setOpts({ ...opts, zip: e.target.checked })} /> ZIP
        </label>
        <label
          className="small"
          title={L(
            'Derlemeden sonra oyunu penceresiz birkaç saniye açar; açılışta çöken derleme “hazır” sayılmaz',
            'Starts the game for a few seconds without a window after the build; a build that crashes at startup is not reported as ready'
          )}
        >
          <input type="checkbox" checked={opts.launchTest} onChange={(e) => setOpts({ ...opts, launchTest: e.target.checked })} /> {L('Açılış denemesi', 'Launch test')}
        </label>
        {info && (
          <span className="muted small">
            {info.engineVersion ?? info.engineDir} · {info.via === 'editor' ? L('açık editörden', 'from the open editor') : L('dosyadan', 'from file')}
          </span>
        )}
      </div>
      {pluginIssues.length > 0 && (
        <div className="pack-result">
          <div className="small">
            <b>{L('Paketli oyun açılışta kapanır: eklenti bağımlılığı pakette yok', 'The packaged game closes at startup: a plugin dependency is not in the build')}</b>
          </div>
          <ul className="small gd-issues">
            {pluginIssues.map((i, k) => (
              <li key={k}>⚠ {describePluginIssue(i)}</li>
            ))}
          </ul>
          {fixable.length > 0 && (
            <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <AsyncButton
                className="small"
                disabled={busy}
                onClick={async () => {
                  const r = await window.forge.release.fixPlugins(rs, fixable)
                  toast(
                    r.changed.length
                      ? L(
                          `${r.changed.join(', ')} editörle sınırlandı; yedek: ${r.backup.split(/[\\/]/).pop()}`,
                          `${r.changed.join(', ')} limited to the editor; backup: ${r.backup.split(/[\\/]/).pop()}`
                        )
                      : L('.uproject zaten düzgün', 'The .uproject is already fine'),
                    'ok'
                  )
                  setResult(null)
                  setInfo(await window.forge.release.ueProject(rs))
                }}
              >
                {L('.uproject’i düzelt', 'Fix the .uproject')}
              </AsyncButton>
              <span className="muted small">
                {L(
                  `${fixable.join(', ')} yalnızca editörde yüklenir (TargetAllowList: Editor). Editörde açık kalırlar; önce yedek alınır. Sonra yeniden derleyin.`,
                  `${fixable.join(', ')} load only in the editor (TargetAllowList: Editor). They stay on in the editor; a backup is made first. Then build again.`
                )}
              </span>
            </div>
          )}
        </div>
      )}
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
                <b>{result.exe}</b> · {result.files} {L('dosya', 'files')} · {(result.bytes / 1048576).toFixed(1)} MB · {Math.max(1, Math.round(result.seconds / 60))} {L('dk', 'min')}
                {result.zip ? ' · ZIP' : ''}
                {result.steam ? L(' · Steam betiği', ' · Steam script') : ''}
                {result.itch ? L(' · itch.io betiği', ' · itch.io script') : ''}
                {result.launch?.ok
                  ? result.launch.map
                    ? L(` · açılış denendi: ${result.launch.map.split('/').pop()}`, ` · launch tested: ${result.launch.map.split('/').pop()}`)
                    : L(' · açılış denendi', ' · launch tested')
                  : ''}
              </>
            ) : (
              <b>{L('Derleme başarısız', 'Build failed')}</b>
            )}
          </div>
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <code className="small">{result.dir}</code>
            <button className="btn ghost small" onClick={() => window.forge.openPath(result.dir)}>
              {L('Klasörü aç', 'Open folder')}
            </button>
          </div>
          {issues.length > 0 && (
            <ul className="small gd-issues">
              {issues.map((w, i) => (
                <li key={i}>⚠ {w}</li>
              ))}
            </ul>
          )}
          <div className="small muted">{L('Yükleme adımları ve kontrol listesi: BUILD_INFO.md', 'Upload steps and checklist: BUILD_INFO.md')}</div>
        </div>
      )}
    </section>
  )
}
