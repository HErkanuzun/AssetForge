// SPDX-License-Identifier: AGPL-3.0-only
// Resim içinde resim üretim görünümü: üretime gönderilen işlerin özeti, şu an çalışan iş ve adımları.
// Arayüzden bağımsız (testler kullanır).
import { NODE_DEF_MAP } from './nodes'
import type { Job, NodeRunState, Pipeline } from './types'
import { L } from './i18n'

export interface PipStep {
  id: string
  label: string
  status: NodeRunState['status']
  progress: number
}

export interface PipSession {
  jobs: Job[]
  total: number
  done: number
  failed: number
  canceled: number
  running: number
  queued: number
  /** Gösterilecek iş: çalışan (en ilerlemiş), yoksa sıradaki, yoksa son biten */
  current?: Job
  next?: Job
  finished: boolean
}

const ACTIVE = new Set<Job['status']>(['running', 'queued'])

/** `since` anından beri başlatılan işler (bitenler dahil: "7'de 3 bitti" doğru sayılsın) */
export function pipSession(jobs: Job[], since: number): PipSession {
  const list = jobs.filter((j) => j.createdAt >= since).sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
  const count = (s: Job['status']) => list.filter((j) => j.status === s).length
  const running = list.filter((j) => j.status === 'running')
  const queued = list.filter((j) => j.status === 'queued')
  const finishedJobs = list.filter((j) => !ACTIVE.has(j.status)).sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))

  // Aynı anda birden çok iş çalışırken kart aralarında gidip gelmesin: en eski çalışan iş, bitene kadar gösterilir
  const current = running[0] ?? queued[0] ?? finishedJobs[0]
  return {
    jobs: list,
    total: list.length,
    done: count('done'),
    failed: count('failed'),
    canceled: count('canceled'),
    running: running.length,
    queued: queued.length,
    current,
    next: queued.find((j) => j.id !== current?.id),
    finished: list.length > 0 && running.length === 0 && queued.length === 0
  }
}

/** Kısa adım adı: kartta yer dar */
export function shortStepLabel(type: string): string {
  if (type === 'prompt.generate') return 'Prompt'
  if (type === 'qa.review') return L('Kalite', 'Quality', '质量')
  if (type === 'blender.process') return 'Blender'
  if (type === 'export.ue') return 'Unreal'
  if (type === 'model.meshy.rig' || type === 'rig.assembly') return 'Rig'
  if (/^(model\.|kit\.)/.test(type)) return '3D'
  if (type.startsWith('image.')) return L('Görsel', 'Image', '图像')
  if (type === 'audio.music') return L('Müzik', 'Music', '音乐')
  if (type === 'audio.process') return L('Ses işleme', 'Audio fx', '音频处理')
  if (type.startsWith('audio.')) return L('Ses', 'Sound', '音效')
  if (type.startsWith('anim.')) return L('Hareket', 'Motion', '动作')
  if (type.startsWith('texture.')) return L('Doku', 'Texture', '纹理')
  if (type.startsWith('vfx.')) return 'VFX'
  if (type === 'world.terrain') return L('Arazi', 'Terrain', '地形')
  if (type === 'agent.task') return L('Ajan', 'Agent', '智能体')
  return NODE_DEF_MAP[type]?.label ?? type
}

/** İşin adımları hat sırasıyla (girdi düğümü hariç) */
export function jobSteps(job: Job, pipeline?: Pick<Pipeline, 'nodes'>): PipStep[] {
  const types = new Map((pipeline?.nodes ?? []).map((n) => [n.id, n.type]))
  return Object.entries(job.nodes)
    .filter(([id]) => (types.get(id) ?? id) !== 'asset.input' && id !== 'asset')
    .map(([id, s]) => ({ id, label: types.has(id) ? shortStepLabel(types.get(id)!) : id, status: s.status, progress: Math.round(s.progress) }))
}

/** Şu anki adım: çalışan / yeniden denenen, yoksa ilk bekleyen, yoksa son adım */
export function activeStep(steps: PipStep[]): PipStep | undefined {
  return steps.find((s) => s.status === 'running' || s.status === 'retrying') ?? steps.find((s) => s.status === 'idle') ?? steps[steps.length - 1]
}
