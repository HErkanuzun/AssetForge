// SPDX-License-Identifier: AGPL-3.0-only
// Maliyet ve süre tahmini: düğüm türüne göre varsayılanlar, geçmiş işlerden öğrenilen ortalamalar,
// aday ve yeniden deneme çarpanları. Süre, bağımsız adımlar aynı anda çalıştığı için kritik yoldan hesaplanır.
import { ancestors, candidateBranch, descendants, nearestPrompt, topoSort } from './graph'
import type { Job, ParamValue, Pipeline } from './types'

export interface Cost {
  usd: number
  credits: number
  chars: number
  seconds: number
}

/** Yaklaşık birim fiyatlar: Meshy Pro ≈ 20 $ / 1000 kredi, ElevenLabs Creator ≈ 22 $ / 100 bin karakter */
export const RATES = { creditUsd: 0.02, charUsd: 0.00022 }

export const ZERO: Cost = { usd: 0, credits: 0, chars: 0, seconds: 0 }
export const usdOf = (c: { usd: number; credits: number; chars: number }): number => c.usd + c.credits * RATES.creditUsd + c.chars * RATES.charUsd
export const jobUsd = (j: Pick<Job, 'cost'>): number => usdOf({ usd: j.cost.claudeUsd, credits: j.cost.meshyCredits, chars: j.cost.audioChars })

const add = (a: Cost, b: Cost, k = 1): Cost => ({ usd: a.usd + b.usd * k, credits: a.credits + b.credits * k, chars: a.chars + b.chars * k, seconds: a.seconds + b.seconds * k })
const num = (v: ParamValue | undefined, d: number) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v))

type Params = Record<string, ParamValue>

/** Varsayılan tahminler (geçmiş iş yokken). Yerel üreticiler (ComfyUI, Blender, Kimodo) para harcamaz, yalnız süre. */
const DEFAULTS: Record<string, (p: Params, audioSubject: boolean) => Partial<Cost>> = {
  'asset.input': () => ({ seconds: 0 }),
  'model.file': () => ({ seconds: 1 }),
  'image.file': () => ({ seconds: 1 }),
  'prompt.generate': () => ({ usd: 0.012, seconds: 15 }),
  'qa.review': (_p, audio) => (audio ? { seconds: 3 } : { usd: 0.02, seconds: 25 }),
  'image.meshy': () => ({ credits: 6, seconds: 40 }),
  'image.comfyui': () => ({ seconds: 60 }),
  'comfy.workflow': () => ({ seconds: 120 }),
  'image.openai': () => ({ usd: 0.04, seconds: 30 }),
  'audio.speech': () => ({ usd: 0.003, seconds: 8 }),
  'gradio.app': () => ({ seconds: 120 }),
  'http.request': () => ({ seconds: 10 }),
  'agent.task': () => ({ usd: 0.15, seconds: 180 }),
  'model.meshy.text3d': (p) => ({ credits: p.enable_refine === false ? 20 : 30, seconds: 300 }),
  'model.meshy.image3d': () => ({ credits: 30, seconds: 240 }),
  'model.meshy.retexture': () => ({ credits: 10, seconds: 150 }),
  'model.meshy.remesh': () => ({ credits: 5, seconds: 60 }),
  'model.meshy.rig': () => ({ credits: 5, seconds: 90 }),
  'blender.process': () => ({ seconds: 30 }),
  'vfx.flipbook': () => ({ seconds: 15 }),
  'kit.modular': () => ({ seconds: 20 }),
  'image.ui': () => ({ seconds: 10 }),
  'image.icon_render': () => ({ seconds: 30 }),
  'texture.pbr': () => ({ seconds: 20 }),
  'rig.assembly': () => ({ seconds: 60 }),
  'audio.elevenlabs': (p) => ({ chars: 200 * Math.max(1, num(p.variations, 1)), seconds: 15 }),
  'audio.engine': (p) => ({ chars: 200 * Math.max(1, num(p.layers, 5)), seconds: 60 }),
  'audio.music': (p) => {
    const states = String(p.states ?? '')
      .split(/[,;\n]+/)
      .filter((x) => x.trim()).length
    const n = Math.max(1, states)
    const secs = num(p.seconds, 0) || 60
    return String(p.provider ?? 'elevenlabs') === 'comfy' ? { seconds: 90 * n } : { chars: Math.round(secs * 27) * n, seconds: 60 * n }
  },
  'audio.process': () => ({ seconds: 5 }),
  'audio.voice_eleven': () => ({ chars: 120, seconds: 8 }),
  'anim.kimodo': () => ({ seconds: 120 }),
  'export.ue': () => ({ seconds: 30 })
}

/** Geçmişten öğrenilen düğüm ortalaması (yalnız önbellekten gelmeyen çalışmalar) */
export type History = Record<string, { usd: number; credits: number; chars: number; seconds: number; n: number }>

export function learnHistory(jobs: Job[], pipelines: Pipeline[]): History {
  const types = new Map<string, string>()
  for (const p of pipelines) for (const n of p.nodes) types.set(`${p.id}/${n.id}`, n.type)
  const h: History = {}
  for (const j of jobs) {
    if (j.status !== 'done') continue
    for (const [id, s] of Object.entries(j.nodes)) {
      const type = types.get(`${j.pipelineId}/${id}`)
      if (!type || s.cached || !s.ms || !s.cost || s.attempts < 1) continue
      const e = (h[type] ??= { usd: 0, credits: 0, chars: 0, seconds: 0, n: 0 })
      // Deneme başına ortalama
      e.usd += s.cost.usd / s.attempts
      e.credits += s.cost.credits / s.attempts
      e.chars += s.cost.chars / s.attempts
      e.seconds += s.ms / 1000 / s.attempts
      e.n++
    }
  }
  return h
}

export function nodeCost(type: string, params: Params, audioSubject = false, history?: History): Cost {
  const h = history?.[type]
  if (h && h.n >= 3) return { usd: h.usd / h.n, credits: h.credits / h.n, chars: h.chars / h.n, seconds: h.seconds / h.n }
  return { ...ZERO, ...(DEFAULTS[type]?.(params, audioSubject) ?? { seconds: 30 }) }
}

export interface PipelineEstimate {
  expected: Cost
  worst: Cost
}

/** Beklenen: aday sayısı × (1 + %25 yeniden deneme olasılığı). En kötü: aday + tüm yeniden denemeler. */
export function estimatePipeline(p: Pipeline, history?: History): PipelineEstimate {
  const order = topoSort(p)
  const byId = new Map(p.nodes.map((n) => [n.id, n]))
  const expMul = new Map(order.map((id) => [id, 1]))
  const worstMul = new Map(order.map((id) => [id, 1]))
  for (const n of p.nodes) {
    if (n.type !== 'qa.review') continue
    const promptId = nearestPrompt(p, n.id)
    const cands = Math.max(1, Math.min(6, Math.round(num(n.params.candidates, 1))))
    const retries = Math.max(0, num(n.params.max_retries, 2))
    const branch = candidateBranch(p, n.id, promptId)
    for (const id of [...branch, n.id]) {
      expMul.set(id, expMul.get(id)! * cands)
      worstMul.set(id, worstMul.get(id)! * cands)
    }
    if (promptId && retries > 0) {
      const ups = ancestors(p, n.id)
      const rerun = new Set([...descendants(p, promptId)].filter((id) => ups.has(id)))
      rerun.add(promptId)
      rerun.add(n.id)
      for (const id of rerun) {
        expMul.set(id, expMul.get(id)! * 1.25)
        worstMul.set(id, worstMul.get(id)! * (1 + retries))
      }
    }
  }
  const audioIn = (id: string) => {
    const e = p.edges.find((x) => x.target === id && x.targetHandle === 'subject')
    const src = e ? byId.get(e.source)?.type : ''
    return !!src && src.startsWith('audio.')
  }
  let expected = { ...ZERO }
  let worst = { ...ZERO }
  const finishExp = new Map<string, number>()
  const finishWorst = new Map<string, number>()
  for (const id of order) {
    const n = byId.get(id)!
    const c = nodeCost(n.type, n.params, n.type === 'qa.review' && audioIn(id), history)
    expected = add(expected, { ...c, seconds: 0 }, expMul.get(id)!)
    worst = add(worst, { ...c, seconds: 0 }, worstMul.get(id)!)
    const preds = p.edges.filter((e) => e.target === id).map((e) => e.source)
    finishExp.set(id, Math.max(0, ...preds.map((x) => finishExp.get(x) ?? 0)) + c.seconds * expMul.get(id)!)
    finishWorst.set(id, Math.max(0, ...preds.map((x) => finishWorst.get(x) ?? 0)) + c.seconds * worstMul.get(id)!)
  }
  expected.seconds = Math.max(0, ...finishExp.values())
  worst.seconds = Math.max(0, ...finishWorst.values())
  return { expected, worst }
}

/** Saniye → "1 sa 20 dk" */
export function fmtDuration(sec: number): string {
  const s = Math.round(sec)
  if (s < 60) return `${s} sn`
  const m = Math.round(s / 60)
  if (m < 60) return `${m} dk`
  const h = Math.floor(m / 60)
  return `${h} sa${m % 60 ? ` ${m % 60} dk` : ''}`
}
