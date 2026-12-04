// SPDX-License-Identifier: AGPL-3.0-only
// Müzik işçisine iş gönderip sonucu bekler; tek işçi, sırayla
import type { MusicLayer, MusicParams } from '../../../../shared/types'
import type { MusicJob, MusicResult } from './musicWorker'

let worker: Worker | null = null
let seq = 0
const waiting = new Map<number, (r: MusicResult) => void>()

function get(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./musicWorker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<MusicResult>) => {
      const cb = waiting.get(e.data.id)
      waiting.delete(e.data.id)
      cb?.(e.data)
    }
  }
  return worker
}

export function computeMusic(params: MusicParams, sampleRate: number, o: { only?: MusicLayer[]; cache?: boolean } = {}): Promise<MusicResult> {
  const id = ++seq
  return new Promise((resolve, reject) => {
    waiting.set(id, (r) => (r.error ? reject(new Error(r.error)) : resolve(r)))
    get().postMessage({ id, params, sampleRate, only: o.only, cache: o.cache ?? true } satisfies MusicJob, [])
  })
}
