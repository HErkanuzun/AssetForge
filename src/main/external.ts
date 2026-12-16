// SPDX-License-Identifier: AGPL-3.0-only
// Dış araçlar: projedeki bir dosyayı bu bilgisayarda kurulu bir uygulamada açar ve kaydedilince arayüze haber verir.
// Blender köprüsü: model blender/<ad>/ altında bir .blend çalışma dosyasına alınır; Blender'da her kaydetmede GLB
// (ve teslim dosyası FBX ise FBX) olarak geri aktarılır. Ardından arka planda bir Blender ile istatistik ve önizleme
// çıkarılır, iş kaydındaki model düzenlenmiş sürümle değişir. Orijinal saklanır, "Orijinale dön" ile geri gelir.
// Uygulama yolları yalnızca burada bulunur; arayüz yalnızca araç kimliği gönderir, dosya proje klasöründe olmalıdır.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import type { Artifact, Job, ModelStats } from '../shared/types'
import { fileKind, type ExternalChange, type ExternalTool, type ToolKind } from '../shared/external'
import { safeFileName } from '../shared/mix'
import { L } from '../shared/i18n'
import { isInside } from './security'
import { resourcePath } from './util'
import { runBlender } from './integrations/blender'

type ModelArtifact = Extract<Artifact, { kind: 'model' }>
export type FoundTool = ExternalTool & { path: string }

// ---------------------------------------------------------------- Araçları bul

const roots = (): string[] =>
  [process.env.ProgramFiles || 'C:\\Program Files', process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Programs') : '']
    .filter(Boolean)
    .filter((r, i, a) => a.indexOf(r) === i)

const under = (...sub: string[]) => roots().map((r) => path.join(r, ...sub))

/** Sürüm numaralı klasörler (GIMP 2, GIMP 3…): en yenisi önce */
function versioned(dir: RegExp, bin: string, exe: RegExp): string[] {
  const out: string[] = []
  for (const r of roots()) {
    let ds: string[] = []
    try {
      ds = fs.readdirSync(r).filter((d) => dir.test(d))
    } catch {
      continue
    }
    for (const d of ds.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))) {
      try {
        const files = fs.readdirSync(path.join(r, d, bin)).filter((f) => exe.test(f))
        files.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
        out.push(...files.map((f) => path.join(r, d, bin, f)))
      } catch {
        /* bin yok */
      }
    }
  }
  return out
}

const CANDIDATES: { id: string; name: string; kinds: ToolKind[]; paths: () => string[] }[] = [
  { id: 'krita', name: 'Krita', kinds: ['image'], paths: () => [...under('Krita (x64)', 'bin', 'krita.exe'), '/usr/bin/krita'] },
  { id: 'gimp', name: 'GIMP', kinds: ['image'], paths: () => [...versioned(/^GIMP \d/i, 'bin', /^gimp-\d[\d.]*\.exe$/i), '/usr/bin/gimp'] },
  {
    id: 'aseprite',
    name: 'Aseprite',
    kinds: ['image'],
    paths: () => [...under('Aseprite', 'Aseprite.exe'), ...under('Steam', 'steamapps', 'common', 'Aseprite', 'Aseprite.exe'), '/usr/bin/aseprite']
  },
  { id: 'inkscape', name: 'Inkscape', kinds: ['vector'], paths: () => [...under('Inkscape', 'bin', 'inkscape.exe'), '/usr/bin/inkscape'] },
  { id: 'audacity', name: 'Audacity', kinds: ['audio'], paths: () => [...under('Audacity', 'Audacity.exe'), '/usr/bin/audacity'] }
]

const isFile = (f: string) => {
  try {
    return fs.statSync(f).isFile()
  } catch {
    return false
  }
}

let cache: { at: number; blender: string; list: FoundTool[] } | null = null

export function detectTools(blenderPath: string, fresh = false): FoundTool[] {
  if (!fresh && cache && cache.blender === blenderPath && Date.now() - cache.at < 30_000) return cache.list
  const list: FoundTool[] = []
  if (blenderPath && isFile(blenderPath)) list.push({ id: 'blender', name: 'Blender', kinds: ['model'], path: blenderPath })
  for (const c of CANDIDATES) {
    const p = c.paths().find(isFile)
    if (p) list.push({ id: c.id, name: c.name, kinds: c.kinds, path: p })
  }
  cache = { at: Date.now(), blender: blenderPath, list }
  return list
}

export const publicTools = (list: FoundTool[]): ExternalTool[] => list.map(({ id, name, kinds }) => ({ id, name, kinds }))

// ---------------------------------------------------------------- Dosya izleme

const watched = new Map<string, () => void>()

/** Dosya değişince (kaydedilince) bir kez haber ver; yazma bitsin diye kısa bekler. 12 saat sonra bırakılır. */
export function watchFile(file: string, onChange: () => void): void {
  watched.get(file)?.()
  let timer: NodeJS.Timeout | undefined
  const listener = (cur: fs.Stats, old: fs.Stats) => {
    if (cur.mtimeMs === old.mtimeMs || cur.size === 0) return
    clearTimeout(timer)
    timer = setTimeout(onChange, 900)
  }
  fs.watchFile(file, { interval: 1200, persistent: false }, listener)
  const expire = setTimeout(() => stop(), 12 * 3600_000)
  expire.unref?.()
  const stop = () => {
    clearTimeout(timer)
    clearTimeout(expire)
    fs.unwatchFile(file, listener)
    if (watched.get(file) === stop) watched.delete(file)
  }
  watched.set(file, stop)
  // En eskiler bırakılır
  while (watched.size > 40) watched.values().next().value?.()
}

export function stopWatching(): void {
  for (const stop of watched.values()) stop()
}

// ---------------------------------------------------------------- Blender köprüsü

export interface BridgePaths {
  folder: string
  blend: string
  glb: string
  fbx: string
  marker: string
}

/** Çalışma klasörü: blender/<dosya adı>-<iş kimliği sonu>/; düzenlenmiş model zaten oradaysa aynı klasör */
export function bridgePaths(dir: string, source: string, jobId?: string): BridgePaths {
  const root = path.join(dir, 'blender')
  const name = safeFileName(path.basename(source).replace(/\.[^.]+$/, ''), 'model')
  const folder = isInside(root, source) ? path.dirname(source) : path.join(root, jobId ? `${name}-${jobId.replace(/[^a-zA-Z0-9]/g, '').slice(-6)}` : name)
  return {
    folder,
    blend: path.join(folder, `${name}.blend`),
    glb: path.join(folder, `${name}.glb`),
    fbx: path.join(folder, `${name}.fbx`),
    marker: path.join(folder, 'forge-bridge.json')
  }
}

/** Blender'ı arayüzüyle başlatma argümanları (çalışma dosyası varsa o açılır) */
export function bridgeArgs(p: BridgePaths, source: string, wantFbx: boolean, lang: string): string[] {
  const script = resourcePath('python', 'blender_bridge.py')
  const common = ['--blend', p.blend, '--glb', p.glb, ...(wantFbx ? ['--fbx', p.fbx] : []), '--marker', p.marker, '--lang', lang === 'tr' ? 'tr' : 'en']
  return fs.existsSync(p.blend) ? [p.blend, '-P', script, '--', ...common] : ['-P', script, '--', '--in', source, ...common]
}

const jobFile = (dir: string, jobId: string) => {
  if (!/^[\w-]{1,80}$/.test(jobId)) throw new Error(L('Geçersiz iş kimliği', 'Invalid job id', '无效的任务 ID'))
  return path.join(dir, 'jobs', `${jobId}.json`)
}

function modelArtifacts(job: Job): ModelArtifact[] {
  const out: ModelArtifact[] = []
  for (const st of Object.values(job.nodes ?? {})) for (const a of Object.values(st.outputs ?? {})) if (a?.kind === 'model') out.push(a)
  return out
}

/** İşteki modeli bulur: teslim dosyası, önizleme GLB'si ya da (düzenlenmişse) orijinali eşleşir */
export function findModel(job: Job, file: string): ModelArtifact | undefined {
  return modelArtifacts(job).find((a) => a.file === file || a.glb === file || a.original?.file === file)
}

export function readJob(dir: string, jobId: string): Job {
  return JSON.parse(fs.readFileSync(jobFile(dir, jobId), 'utf8')) as Job
}

const writeJob = (dir: string, job: Job) => fs.writeFileSync(jobFile(dir, job.id), JSON.stringify(job, null, 2))

/** Düzenlenmiş modeli iş kaydına işler (orijinal bir kez saklanır). Eşleşen model yoksa null. */
export function applyModelEdit(dir: string, jobId: string, source: string, edit: { file: string; glb: string; blend: string; stats?: ModelStats; previews?: string[]; at?: number }): Job | null {
  const job = readJob(dir, jobId)
  let hit = false
  for (const a of modelArtifacts(job)) {
    if (a.file !== source && a.glb !== source && a.edited?.blend !== edit.blend) continue
    a.original ??= { file: a.file, glb: a.glb, stats: a.stats, previews: a.previews, thumbnail: a.thumbnail }
    a.file = edit.file
    a.glb = edit.glb
    a.edited = { tool: 'blender', blend: edit.blend, at: edit.at ?? Date.now() }
    if (edit.stats) a.stats = edit.stats
    // Eski render'lar düzenlenmiş modeli göstermez: yenisi çıkmadıysa arayüz 3D önizlemeye geçer
    a.previews = edit.previews ?? []
    if (!a.previews.length) delete a.thumbnail
    hit = true
  }
  if (!hit) return null
  writeJob(dir, job)
  return job
}

/** Orijinale dön: Blender çalışma dosyası diskte kalır (yeniden açınca kaldığı yerden sürer) */
export function revertModelEdit(dir: string, jobId: string, file: string): Job {
  const job = readJob(dir, jobId)
  let hit = false
  for (const a of modelArtifacts(job)) {
    if (!a.original || (a.file !== file && a.glb !== file && a.original.file !== file)) continue
    const o = a.original
    a.file = o.file
    a.glb = o.glb
    a.stats = o.stats
    a.previews = o.previews
    a.thumbnail = o.thumbnail
    delete a.original
    delete a.edited
    hit = true
  }
  if (!hit) throw new Error(L('Bu modelin düzenlenmiş bir sürümü yok', 'This model has no edited version', '此模型没有编辑过的版本'))
  writeJob(dir, job)
  return job
}

// ---------------------------------------------------------------- Aç

export interface OpenDeps {
  dir: string
  blenderPath: string
  lang: string
  emit: (channel: string, payload: unknown) => void
  log?: (m: string) => void
}

/** Projedeki dosya mı ve var mı? */
function checkFile(dir: string, file: unknown): string {
  if (typeof file !== 'string' || !file) throw new Error(L('Dosya yok', 'No file', '无文件'))
  const f = path.resolve(file)
  if (!isInside(dir, f)) throw new Error(L('Yalnızca proje klasöründeki dosyalar açılabilir', 'Only files in the project folder can be opened', '只能打开项目文件夹中的文件'))
  if (!isFile(f)) throw new Error(L(`Dosya bulunamadı: ${path.basename(f)}`, `File not found: ${path.basename(f)}`, `找不到文件：${path.basename(f)}`))
  return f
}

/** Bir araçla aç; "system" = işletim sisteminin varsayılan uygulaması (açma işini çağıran yapar) */
export async function openWith(toolId: string, file: string, jobId: string | undefined, deps: OpenDeps, openDefault: (f: string) => Promise<void>): Promise<{ tool: string; blend?: string }> {
  const f = checkFile(deps.dir, file)
  const notify = (files: string[], tool: string) => deps.emit('external:changed', { files, at: Date.now(), tool, jobId } satisfies ExternalChange)
  if (toolId === 'system') {
    await openDefault(f)
    watchFile(f, () => notify([f], 'system'))
    return { tool: 'system' }
  }
  const tool = detectTools(deps.blenderPath).find((t) => t.id === toolId)
  if (!tool) throw new Error(L('Bu uygulama bu bilgisayarda bulunamadı', 'That application was not found on this computer', '在这台电脑上找不到该应用'))
  const kind = fileKind(f)
  if (!kind || !tool.kinds.includes(kind)) throw new Error(L(`${tool.name} bu dosyayı açamaz`, `${tool.name} can't open this file`, `${tool.name} 无法打开此文件`))
  if (tool.id === 'blender') return openInBlender(f, jobId, tool.path, deps)
  launch(tool.path, [f])
  watchFile(f, () => notify([f], tool.id))
  return { tool: tool.id }
}

function launch(exe: string, args: string[]): void {
  const child = spawn(exe, args, { detached: true, stdio: 'ignore' })
  child.on('error', (e) => console.error('[external] başlatılamadı:', exe, e.message))
  child.unref()
}

interface Session {
  dir: string
  jobId?: string
  source: string
  wantFbx: boolean
  p: BridgePaths
  busy: boolean
  again: boolean
}
const sessions = new Map<string, Session>()

function openInBlender(file: string, jobId: string | undefined, blender: string, deps: OpenDeps): { tool: string; blend: string } {
  // İşteki modelin güncel teslim dosyası açılır: düzenlenmişse köprü klasöründedir, aynı .blend sürer
  let source = file
  if (jobId) {
    const a = findModel(readJob(deps.dir, jobId), file)
    if (a && isFile(a.file)) source = a.file
  }
  const p = bridgePaths(deps.dir, source, jobId)
  const wantFbx = /\.fbx$/i.test(source)
  fs.mkdirSync(p.folder, { recursive: true })
  // Blender'ın konsol penceresi açılmasın: yanında başlatıcı varsa o kullanılır
  const launcher = path.join(path.dirname(blender), 'blender-launcher.exe')
  launch(isFile(launcher) ? launcher : blender, bridgeArgs(p, source, wantFbx, deps.lang))
  const s: Session = { dir: deps.dir, jobId, source, wantFbx, p, busy: false, again: false }
  sessions.set(p.marker, s)
  watchFile(p.marker, () => void bridgeSaved(s, deps))
  deps.log?.(`Blender: ${path.basename(source)} → ${path.relative(deps.dir, p.blend)}`)
  return { tool: 'blender', blend: p.blend }
}

/** Blender'da kaydedildi: istatistik + önizleme çıkar, iş kaydını güncelle, arayüze bildir */
async function bridgeSaved(s: Session, deps: OpenDeps): Promise<void> {
  if (s.busy) {
    s.again = true
    return
  }
  s.busy = true
  try {
    if (!isFile(s.p.glb)) return
    const file = s.wantFbx && isFile(s.p.fbx) ? s.p.fbx : s.p.glb
    const qaRoot = path.join(s.p.folder, 'qa')
    const qaDir = path.join(qaRoot, String(Date.now()))
    let stats: ModelStats | undefined
    let previews: string[] | undefined
    let error: string | undefined
    try {
      const r = await runBlender({
        blenderPath: deps.blenderPath,
        input: s.p.glb,
        outDir: qaDir,
        name: 'qa',
        format: 'glb',
        targetTris: 0,
        targetSize: [],
        origin: 'keep',
        preview: true,
        log: () => undefined
      })
      stats = r.stats
      previews = r.previews
      fs.rmSync(r.file, { force: true })
    } catch (e) {
      error = (e as Error).message.split('\n')[0]
    }
    try {
      for (const d of fs.readdirSync(qaRoot)) if (path.join(qaRoot, d) !== qaDir) fs.rmSync(path.join(qaRoot, d), { recursive: true, force: true })
    } catch {
      /* qa klasörü yok */
    }
    let applied = false
    if (s.jobId) {
      const job = applyModelEdit(s.dir, s.jobId, s.source, { file, glb: s.p.glb, blend: s.p.blend, stats, previews })
      if (job) {
        applied = true
        deps.emit('job:update', job)
      }
    }
    deps.emit('external:changed', { files: [s.p.glb, ...(file !== s.p.glb ? [file] : [])], at: Date.now(), tool: 'blender', jobId: s.jobId, applied, error } satisfies ExternalChange)
  } finally {
    s.busy = false
    if (s.again) {
      s.again = false
      void bridgeSaved(s, deps)
    }
  }
}
