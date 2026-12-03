// SPDX-License-Identifier: AGPL-3.0-only
// Ortam Sesi işçisi: sahneyi arayüzü dondurmadan sentezler; ham katmanları önbellekte tutar
import { renderScene, type LayerCache } from '../../../../shared/ambience'
import type { AmbScene } from '../../../../shared/types'

export interface AmbJob {
  id: number
  scene: AmbScene
  solo?: string
}
export interface AmbResult {
  id: number
  l: Float32Array
  r: Float32Array
  env: { id: string; v: number[] }[]
  error?: string
}

const cache: LayerCache = new Map()

self.onmessage = (e: MessageEvent<AmbJob>) => {
  const { id, scene, solo } = e.data
  try {
    const a = renderScene(scene, undefined, solo, cache)
    ;(self as unknown as Worker).postMessage({ id, l: a.l, r: a.r, env: a.env } satisfies AmbResult, [a.l.buffer, a.r.buffer])
  } catch (err) {
    ;(self as unknown as Worker).postMessage({ id, l: new Float32Array(0), r: new Float32Array(0), env: [], error: String((err as Error)?.message ?? err) } satisfies AmbResult, [])
  }
}
