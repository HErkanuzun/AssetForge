// SPDX-License-Identifier: AGPL-3.0-only
// Gezegen üretim işçisi: dünya hesabı birkaç saniye sürer, arayüz donmasın
import { generatePlanet, planetView, type PlanetResult } from '../../../../shared/planet'
import type { PlanetRecipe } from '../../../../shared/types'

export interface PlanetJob {
  id: number
  recipe: PlanetRecipe
  res: number
  /** Önizleme kenarı (piksel); yoksa tam üretim: harita verisi döner */
  view?: number
}
export interface PlanetDone {
  id: number
  error?: string
  result?: PlanetResult
  /** Önizleme görüntüsü (RGBA) */
  px?: Uint8ClampedArray
}

self.onmessage = (e: MessageEvent<PlanetJob>) => {
  const { id, recipe, res, view } = e.data
  const post = (m: PlanetDone, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t)
  try {
    const result = generatePlanet(recipe, res, view ? { paintSize: Math.min(view, res * 2) } : {})
    const px = view ? planetView(recipe, result, view) : undefined
    post({ id, result, px }, [result.h.buffer, result.paint.buffer, ...(px ? [px.buffer] : [])] as Transferable[])
  } catch (err) {
    post({ id, error: (err as Error).message })
  }
}
