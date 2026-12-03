// SPDX-License-Identifier: AGPL-3.0-only
// Doku Laboratuvarı hesap işçisi: alanları ve haritaları arayüzü dondurmadan üretir
import { texFields, texMap, type TexMap } from '../../../../shared/texture'
import type { TexParams } from '../../../../shared/types'

export interface TexJob {
  id: number
  params: TexParams
  size: number
  maps: TexMap[]
  normalGl: boolean
}
export interface TexResult {
  id: number
  size: number
  maps: Partial<Record<TexMap, ArrayBuffer>>
}

self.onmessage = (e: MessageEvent<TexJob>) => {
  const { id, params, size, maps, normalGl } = e.data
  const f = texFields(params, size)
  const out: Partial<Record<TexMap, ArrayBuffer>> = {}
  for (const m of maps) out[m] = texMap(params, f, m, normalGl).buffer as ArrayBuffer
  ;(self as unknown as Worker).postMessage({ id, size, maps: out } satisfies TexResult, Object.values(out))
}
