// SPDX-License-Identifier: AGPL-3.0-only
// VFX Laboratuvarı hesap işçisi: flipbook atlasını arayüzü dondurmadan çizer
import { renderVfxAtlas } from '../../../../shared/vfxLab'
import type { VfxParams } from '../../../../shared/types'

export interface VfxJob {
  id: number
  params: VfxParams
  cell: number
}
export interface VfxResult {
  id: number
  w: number
  h: number
  cell: number
  frames: number
  /** RGBA; toplamalıda alfa en parlak kanaldır */
  data: ArrayBuffer
}

self.onmessage = (e: MessageEvent<VfxJob>) => {
  const { id, params, cell } = e.data
  const a = renderVfxAtlas(params, cell)
  const data = a.data.buffer as ArrayBuffer
  ;(self as unknown as Worker).postMessage({ id, w: a.w, h: a.h, cell: a.cell, frames: a.frames, data } satisfies VfxResult, [data])
}
