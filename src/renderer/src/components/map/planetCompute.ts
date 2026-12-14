// SPDX-License-Identifier: AGPL-3.0-only
// Gezegen işçisine iş gönderir. Önizleme sırası tek kişilik: biri çalışırken gelen isteklerden yalnız sonuncusu hesaplanır.
import type { PlanetResult } from '../../../../shared/planet'
import type { PlanetRecipe } from '../../../../shared/types'
import type { PlanetDone, PlanetJob } from './planetWorker'

export interface PlanetPreview {
  result: PlanetResult
  size: number
  px: Uint8ClampedArray
}

let worker: Worker | null = null
let seq = 0
const waiting = new Map<number, (r: PlanetDone) => void>()

function run(job: Omit<PlanetJob, 'id'>): Promise<PlanetDone> {
  if (!worker) {
    worker = new Worker(new URL('./planetWorker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<PlanetDone>) => {
      const cb = waiting.get(e.data.id)
      waiting.delete(e.data.id)
      cb?.(e.data)
    }
  }
  const id = ++seq
  return new Promise((resolve) => {
    waiting.set(id, resolve)
    worker!.postMessage({ id, ...job } satisfies PlanetJob, [])
  })
}

async function preview(recipe: PlanetRecipe, res: number, size: number): Promise<PlanetPreview> {
  const r = await run({ recipe, res, view: size })
  if (!r.result || !r.px) throw new Error(r.error || 'planet')
  return { result: r.result, size, px: r.px }
}

let busy = false
let next: { go: () => void; drop: () => void } | null = null

/** Canlı önizleme; daha yeni bir istek yerini aldıysa null */
export function planetPreview(recipe: PlanetRecipe, res: number, size: number): Promise<PlanetPreview | null> {
  return new Promise((resolve, reject) => {
    const go = () => {
      busy = true
      preview(recipe, res, size)
        .then(resolve, reject)
        .finally(() => {
          busy = false
          const n = next
          next = null
          n?.go()
        })
    }
    if (!busy) return go()
    next?.drop()
    next = { go, drop: () => resolve(null) }
  })
}

/** Tür kartı resmi: sıraya girer, atlanmaz */
export const planetThumb = (recipe: PlanetRecipe): Promise<PlanetPreview> => preview(recipe, 129, 128)

/** Tam çözünürlükte dünya */
export async function planetFull(recipe: PlanetRecipe, res: number): Promise<PlanetResult> {
  const r = await run({ recipe, res })
  if (!r.result) throw new Error(r.error || 'planet')
  return r.result
}
