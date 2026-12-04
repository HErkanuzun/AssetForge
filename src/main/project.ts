// SPDX-License-Identifier: AGPL-3.0-only
import fs from 'node:fs'
import path from 'node:path'
import type { Brief, Job, Project } from '../shared/types'
import { defaultProject } from '../shared/templates'
import { formatOf, headFormat, PROJECT_FILE, PROJECT_FORMAT, ProjectTooNewError, serializeProject, upgradeProject } from '../shared/projectFormat'
import { ensureDir } from './util'
import { L } from '../shared/i18n'

export function loadProject(dir: string): Project {
  ensureDir(dir)
  const file = path.join(dir, PROJECT_FILE)
  // Yeni proje de diskten okunup aynı tamamlamadan geçer (ilk yükleme ile sonrakiler aynı olsun)
  if (!fs.existsSync(file)) saveProject(dir, defaultProject(path.basename(dir)))
  const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown
  const { project, from, upgraded } = upgradeProject(raw)
  if (upgraded) {
    // Eski biçimli dosya: yükseltmeden önce bir kez yedekle (eski sürümle açmak isteyen geri dönebilsin)
    const backup = path.join(dir, `forge-project.format${from}.backup.json`)
    if (!fs.existsSync(backup)) fs.copyFileSync(file, backup)
    saveProject(dir, project)
    console.info(`[project] proje biçimi ${from} → ${PROJECT_FORMAT} yükseltildi (yedek: ${path.basename(backup)})`)
  }
  return project
}

/** Diskteki dosyanın biçimi (yalnızca başını okur; dosya yoksa 0) */
function diskFormat(file: string): number {
  let fd: number | null = null
  try {
    fd = fs.openSync(file, 'r')
    const buf = Buffer.alloc(256)
    const n = fs.readSync(fd, buf, 0, buf.length, 0)
    return headFormat(buf.subarray(0, n).toString('utf8'))
  } catch {
    return 0
  } finally {
    if (fd !== null) fs.closeSync(fd)
  }
}

const saveListeners = new Set<(dir: string) => void>()
/** Proje diske her yazıldığında (arayüz, asistan, MCP, bulut) çağrılır: bulut eşitlemesi bunu dinler */
export function onProjectSaved(fn: (dir: string) => void): () => void {
  saveListeners.add(fn)
  return () => saveListeners.delete(fn)
}

export function saveProject(dir: string, project: Project): void {
  ensureDir(dir)
  const file = path.join(dir, PROJECT_FILE)
  // Bu arada daha yeni bir AssetForge kaydettiyse üzerine yazma (yeni biçimdeki alanlar kaybolmasın)
  const onDisk = Math.max(diskFormat(file), formatOf(project))
  if (onDisk > PROJECT_FORMAT) throw new ProjectTooNewError(onDisk)
  const tmp = file + '.tmp'
  fs.writeFileSync(tmp, serializeProject(project))
  fs.renameSync(tmp, file)
  for (const fn of saveListeners) {
    try {
      fn(dir)
    } catch {
      /* dinleyici hatası kaydı bozmasın */
    }
  }
}

export function jobsDir(dir: string): string {
  return ensureDir(path.join(dir, 'jobs'))
}

export function saveJob(dir: string, job: Job): void {
  fs.writeFileSync(path.join(jobsDir(dir), `${job.id}.json`), JSON.stringify(job, null, 2))
}

/** Bu oturumda gerçekten süren işler (Runner kaydeder); yoksa eski kayıtlara dokunulmaz */
let liveJob: ((id: string) => boolean) | null = null
export function setLiveJobCheck(fn: ((id: string) => boolean) | null): void {
  liveJob = fn
}

/**
 * AssetForge iş sürerken kapandıysa kayıt "sırada / çalışıyor" kalır ve sonsuza dek sürüyor görünür.
 * Bu oturumda süren bir iş değilse iptal edilmiş olarak düzeltilip yazılır.
 */
function settleStale(file: string, job: Job): Job {
  if (!liveJob || (job.status !== 'running' && job.status !== 'queued') || liveJob(job.id)) return job
  job.status = 'canceled'
  job.error = L('AssetForge kapandığı için yarıda kaldı', 'Stopped halfway because AssetForge was closed')
  try {
    job.finishedAt = Math.round(fs.statSync(file).mtimeMs)
  } catch {
    job.finishedAt = Date.now()
  }
  for (const s of Object.values(job.nodes ?? {})) if (s.status === 'running' || s.status === 'retrying' || s.status === 'idle') s.status = 'skipped'
  try {
    fs.writeFileSync(file, JSON.stringify(job, null, 2))
  } catch {
    /* salt okunur klasör: yalnız listede düzeltilir */
  }
  return job
}

export function listJobs(dir: string, limit = 200): Job[] {
  const jd = jobsDir(dir)
  return fs
    .readdirSync(jd)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        return settleStale(path.join(jd, f), JSON.parse(fs.readFileSync(path.join(jd, f), 'utf8')) as Job)
      } catch {
        return null
      }
    })
    .filter((j): j is Job => !!j)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit)
}

// ---------------------------------------------------------------------------
// Brief kayıtları: <proje>/briefs/<id>.json

export function briefsDir(dir: string): string {
  return ensureDir(path.join(dir, 'briefs'))
}

export function saveBrief(dir: string, brief: Brief): void {
  const file = path.join(briefsDir(dir), `${brief.id}.json`)
  fs.writeFileSync(file + '.tmp', JSON.stringify(brief))
  fs.renameSync(file + '.tmp', file)
}

export function loadBrief(dir: string, id: string): Brief | null {
  try {
    return JSON.parse(fs.readFileSync(path.join(briefsDir(dir), `${id}.json`), 'utf8')) as Brief
  } catch {
    return null
  }
}

export function listBriefs(dir: string): Brief[] {
  const bd = briefsDir(dir)
  return fs
    .readdirSync(bd)
    .filter((f) => f.endsWith('.json'))
    .map((f) => loadBrief(dir, f.slice(0, -5)))
    .filter((b): b is Brief => !!b)
    .map((b) => ({ ...b, history: [] }))
    .sort((a, b) => b.updatedAt - a.updatedAt)
}

export function deleteBrief(dir: string, id: string): void {
  fs.rmSync(path.join(briefsDir(dir), `${id}.json`), { force: true })
}
