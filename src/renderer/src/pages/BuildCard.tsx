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
        title={L('Oyun derlemesi (Win64)', 'Game build (Win64)', '游戏构建（Win64）')}
        sub={L('Unreal’ın Package Project derlemesi, yükleme betikleriyle.', 'Unreal’s Package Project build, with upload scripts.', 'Unreal 的 Package Project 构建，并附带上传脚本。')}
        info={
          <>
            {L(
              'Unreal’ın “Package Project” komutuyla aynı derleme (RunUAT BuildCookRun): pişirme, pak / IoStore, önkoşullar. Çıktı ',
              'The same build as Unreal’s “Package Project” command (RunUAT BuildCookRun): cook, pak / IoStore, prerequisites. Output goes to ',
              '与 Unreal 的“Package Project”命令（RunUAT BuildCookRun）执行相同的构建：烘焙、pak / IoStore、先决条件。输出到 '
            )}
            <code>release/builds/</code>
            {L(
              '; ZIP, Steam (SteamPipe) ve itch.io (butler) yükleme betikleri yanına yazılır. İlk derleme gölgelendiriciler yüzünden uzun sürebilir.',
              '; ZIP, Steam (SteamPipe) and itch.io (butler) upload scripts are written next to it. The first build can take long because of shaders.',
              '；ZIP、Steam（SteamPipe）和 itch.io（butler）上传脚本也会写入该目录。首次构建可能因着色器而耗时较久。'
            )}
          </>
        }
      >
        <div className="row" style={{ gap: 8 }}>
          {busy && (
            <button className="btn ghost" onClick={() => window.forge.release.cancelBuild()}>
              {L('İptal', 'Cancel', '取消')}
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
                        `Build ready: ${(r.bytes / 1048576).toFixed(0)} MB, ${Math.max(1, Math.round(r.seconds / 60))} min`,
                        `构建完成：${(r.bytes / 1048576).toFixed(0)} MB，耗时 ${Math.max(1, Math.round(r.seconds / 60))} 分钟`
                      )
                    : L(
                        `Derleme başarısız: ${r.warnings[0] ?? r.errors.at(-1) ?? ''}`,
                        `Build failed: ${r.warnings[0] ?? r.errors.at(-1) ?? ''}`,
                        `构建失败：${r.warnings[0] ?? r.errors.at(-1) ?? ''}`
                      ),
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
            {busy ? L('Derleniyor…', 'Building…', '构建中…') : L('Derle', 'Build', '构建')}
          </AsyncButton>
        </div>
      </CardHead>
      <div className="grid2">
        <Field
          label={L('Unreal projesi (.uproject)', 'Unreal project (.uproject)', 'Unreal 项目（.uproject）')}
          help={L('Boş = açık editördeki proje', 'Empty = the project open in the editor', '留空 = 使用编辑器中打开的项目')}
        >
          <div className="row" style={{ gap: 6 }}>
            <TextInput value={rs.uproject ?? ''} placeholder={info?.uproject ?? L('Açık editörden', 'From the open editor', '使用已打开的编辑器')} onChange={(v) => set({ uproject: v })} />
            <button
              className="btn ghost small"
              onClick={async () => {
                const [f] = await window.forge.pickFiles([{ name: 'Unreal projesi', extensions: ['uproject'] }])
                if (f) set({ uproject: f })
              }}
            >
              {L('Seç', 'Choose', '选择')}
            </button>
            <AsyncButton
              className="ghost small"
              title={L('Projeyi, motoru ve kaydedilmemiş paketleri denetler', 'Checks the project, the engine and unsaved packages', '检查项目、引擎和未保存的包')}
              onClick={async () => {
                const i = await window.forge.release.ueProject(rs)
                setInfo(i)
                const kind = i.blueprintOnly ? L('yalnızca Blueprint', 'Blueprint only', '仅蓝图') : `C++ (${i.gameTarget ?? L('hedef ?', 'target ?', '目标？')})`
                toast(
                  `${i.uproject.split(/[\\/]/).pop()} · ${kind}${i.dirty.length ? L(` · ${i.dirty.length} kaydedilmemiş paket`, ` · ${i.dirty.length} unsaved packages`, ` · ${i.dirty.length} 个未保存的包`) : ''}`,
                  i.dirty.length ? 'info' : 'ok'
                )
              }}
            >
              {L('Denetle', 'Check', '检查')}
            </AsyncButton>
          </div>
        </Field>
        <div className="row" style={{ gap: 10 }}>
          <Field
            label={L('Sürüm', 'Version', '版本')}
            help={L(
              'Boş = DefaultGame.ini ProjectVersion, yoksa 1.0.0',
              'Empty = DefaultGame.ini ProjectVersion, else 1.0.0',
              '留空时使用 DefaultGame.ini 中的 ProjectVersion，若未设置则使用 1.0.0。'
            )}
          >
            <TextInput value={rs.version ?? ''} placeholder={info?.projectVersion ?? '1.0.0'} onChange={(v) => set({ version: v })} />
          </Field>
          <Field
            label={L('Yapılandırma', 'Configuration', '配置')}
            help={L('Shipping = mağaza; Development = konsol ve hata ayıklama açık', 'Shipping = store; Development = console and debugging on', 'Shipping = 商店；Development = 开启控制台与调试')}
          >
            <Select
              value={config}
              onChange={(v) => set({ config: v as BuildConfig })}
              options={[
                { value: 'Shipping', label: L('Shipping (mağaza)', 'Shipping (store)', 'Shipping（商店）') },
                { value: 'Development', label: L('Development (test)', 'Development (test)', 'Development（测试）') }
              ]}
            />
          </Field>
        </div>
        <div className="row" style={{ gap: 10 }}>
          <Field label="Steam App ID">
            <TextInput value={rs.steamAppId ?? ''} placeholder={L('ör. 480', 'e.g. 480', '例如 480')} onChange={(v) => set({ steamAppId: v.trim() })} />
          </Field>
          <Field label="Steam Depot ID">
            <TextInput value={rs.steamDepotId ?? ''} placeholder={L('ör. 481', 'e.g. 481', '例如 481')} onChange={(v) => set({ steamDepotId: v.trim() })} />
          </Field>
          <Field
            label={L('Steam dalı', 'Steam branch', 'Steam 分支')}
            help={L(
              'Boş = yalnızca yükle; varsayılan dala Steamworks’ten alınır',
              'Empty = upload only; set it live on the default branch in Steamworks',
              '留空 = 仅上传；需要在 Steamworks 中将默认分支设为上线状态'
            )}
          >
            <TextInput value={rs.steamBranch ?? ''} placeholder="beta" onChange={(v) => set({ steamBranch: v.trim() })} />
          </Field>
        </div>
        <div className="row" style={{ gap: 10 }}>
          <Field label={L('itch.io hedefi', 'itch.io target', 'itch.io 目标')} help={L('kullanıcı/oyun (butler push)', 'user/game (butler push)', '用户/游戏（butler push）')}>
            <TextInput value={rs.itchTarget ?? ''} placeholder={L('kullanici/oyunum', 'user/my-game', '用户/我的游戏')} onChange={(v) => set({ itchTarget: v.trim() })} />
          </Field>
          <Field
            label={L('Motor klasörü', 'Engine folder', '引擎文件夹')}
            help={L(
              'Boş = otomatik (Epic Launcher kurulumu ya da açık editör)',
              'Empty = automatic (Epic Launcher install or the open editor)',
              '留空 = 自动（Epic 启动器安装的版本或已打开的编辑器）'
            )}
          >
            <TextInput value={rs.engineDir ?? ''} placeholder={info?.engineDir ?? L('otomatik', 'automatic', '自动')} onChange={(v) => set({ engineDir: v })} />
          </Field>
        </div>
      </div>
      <div className="row" style={{ gap: 14, flexWrap: 'wrap' }}>
        <label
          className="small"
          title={L(
            'Önceki pişirilmiş içeriği silip baştan pişirir (yavaş; garip hatalarda)',
            'Deletes previously cooked content and cooks from scratch (slow; for odd errors)',
            '删除此前烘焙的内容并从头开始烘焙（较慢；用于排查异常错误）'
          )}
        >
          <input type="checkbox" checked={opts.clean} onChange={(e) => setOpts({ ...opts, clean: e.target.checked })} /> {L('Temiz derleme', 'Clean build', '清理构建')}
        </label>
        <label className="small" title={L('itch.io ya da elle yükleme için tek dosya', 'One file for itch.io or manual upload', '用于 itch.io 或手动上传的单个文件')}>
          <input type="checkbox" checked={opts.zip} onChange={(e) => setOpts({ ...opts, zip: e.target.checked })} /> ZIP
        </label>
        <label
          className="small"
          title={L(
            'Derlemeden sonra oyunu penceresiz birkaç saniye açar; açılışta çöken derleme “hazır” sayılmaz',
            'Starts the game for a few seconds without a window after the build; a build that crashes at startup is not reported as ready',
            '构建完成后以无窗口方式启动游戏几秒；启动时崩溃的构建不会标记为就绪'
          )}
        >
          <input type="checkbox" checked={opts.launchTest} onChange={(e) => setOpts({ ...opts, launchTest: e.target.checked })} /> {L('Açılış denemesi', 'Launch test', '启动测试')}
        </label>
        {info && (
          <span className="muted small">
            {info.engineVersion ?? info.engineDir} · {info.via === 'editor' ? L('açık editörden', 'from the open editor', '来自已打开的编辑器') : L('dosyadan', 'from file', '来自文件')}
          </span>
        )}
      </div>
      {pluginIssues.length > 0 && (
        <div className="pack-result">
          <div className="small">
            <b>
              {L(
                'Paketli oyun açılışta kapanır: eklenti bağımlılığı pakette yok',
                'The packaged game closes at startup: a plugin dependency is not in the build',
                '打包后的游戏在启动时会退出：构建中缺少某个插件依赖'
              )}
            </b>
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
                          `${r.changed.join(', ')} limited to the editor; backup: ${r.backup.split(/[\\/]/).pop()}`,
                          `${r.changed.join(', ')} 已限制为仅在编辑器加载；备份：${r.backup.split(/[\\/]/).pop()}`
                        )
                      : L('.uproject zaten düzgün', 'The .uproject is already fine', '.uproject 无需修复'),
                    'ok'
                  )
                  setResult(null)
                  setInfo(await window.forge.release.ueProject(rs))
                }}
              >
                {L('.uproject’i düzelt', 'Fix the .uproject', '修复 .uproject')}
              </AsyncButton>
              <span className="muted small">
                {L(
                  `${fixable.join(', ')} yalnızca editörde yüklenir (TargetAllowList: Editor). Editörde açık kalırlar; önce yedek alınır. Sonra yeniden derleyin.`,
                  `${fixable.join(', ')} load only in the editor (TargetAllowList: Editor). They stay on in the editor; a backup is made first. Then build again.`,
                  `${fixable.join(', ')} 仅会在编辑器中加载（TargetAllowList: Editor）。它们在编辑器中仍保持启用；会先备份，然后请重新构建。`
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
                <b>{result.exe}</b> · {result.files} {L('dosya', 'files', '文件')} · {(result.bytes / 1048576).toFixed(1)} MB · {Math.max(1, Math.round(result.seconds / 60))} {L('dk', 'min', '分钟')}
                {result.zip ? ' · ZIP' : ''}
                {result.steam ? L(' · Steam betiği', ' · Steam script', ' · Steam 脚本') : ''}
                {result.itch ? L(' · itch.io betiği', ' · itch.io script', ' · itch.io 脚本') : ''}
                {result.launch?.ok
                  ? result.launch.map
                    ? L(` · açılış denendi: ${result.launch.map.split('/').pop()}`, ` · launch tested: ${result.launch.map.split('/').pop()}`, ` · 启动测试：${result.launch.map.split('/').pop()}`)
                    : L(' · açılış denendi', ' · launch tested', ' · 已测试启动')
                  : ''}
              </>
            ) : (
              <b>{L('Derleme başarısız', 'Build failed', '构建失败')}</b>
            )}
          </div>
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <code className="small">{result.dir}</code>
            <button className="btn ghost small" onClick={() => window.forge.openPath(result.dir)}>
              {L('Klasörü aç', 'Open folder', '打开文件夹')}
            </button>
          </div>
          {issues.length > 0 && (
            <ul className="small gd-issues">
              {issues.map((w, i) => (
                <li key={i}>⚠ {w}</li>
              ))}
            </ul>
          )}
          <div className="small muted">{L('Yükleme adımları ve kontrol listesi: BUILD_INFO.md', 'Upload steps and checklist: BUILD_INFO.md', '上传步骤与检查清单：BUILD_INFO.md')}</div>
        </div>
      )}
    </section>
  )
}
