// SPDX-License-Identifier: AGPL-3.0-only
// Müzik Odası işçisi: besteler ve sentezler, arayüzü dondurmaz. Seviye ve yankı değişiminde katmanlar önbellekten
// yeniden karıştırılır (aynı beste için); dışa aktarma önbelleksiz tam örnekleme hızında çalışır.
import { composeMusic, musicSeconds, renderMusic, type MusicCache, type MusicScore } from '../../../../shared/music'
import type { MusicLayer, MusicParams } from '../../../../shared/types'

export interface MusicJob {
  id: number
  params: MusicParams
  sampleRate: number
  only?: MusicLayer[]
  cache: boolean
}
export interface MusicResult {
  id: number
  l: Float32Array
  r: Float32Array
  sampleRate: number
  bpm: number
  seconds: number
  loop: boolean
  lufs: number
  peak: number
  score: MusicScore
  error?: string
}

const cache: MusicCache = new Map()
let cacheOf = ''

self.onmessage = (e: MessageEvent<MusicJob>) => {
  const { id, params, sampleRate, only } = e.data
  try {
    // Önbellek yalnız tek bir beste için tutulur (bellek): beste değişince boşaltılır
    const key = `${sampleRate}|${JSON.stringify({ ...params, levels: null, reverb: 0 })}`
    if (key !== cacheOf) {
      cache.clear()
      cacheOf = key
    }
    const useCache = e.data.cache && musicSeconds(params) <= 75
    const score = composeMusic(params)
    const a = renderMusic(params, { sampleRate, only, cache: useCache ? cache : undefined }, score)
    ;(self as unknown as Worker).postMessage({ id, l: a.l, r: a.r, sampleRate, bpm: params.bpm, seconds: a.seconds, loop: a.loop, lufs: a.lufs, peak: a.peak, score } satisfies MusicResult, [
      a.l.buffer,
      a.r.buffer
    ])
  } catch (err) {
    ;(self as unknown as Worker).postMessage(
      {
        id,
        l: new Float32Array(0),
        r: new Float32Array(0),
        sampleRate,
        bpm: params.bpm,
        seconds: 0,
        loop: false,
        lufs: -Infinity,
        peak: 0,
        score: { beats: 0, bars: [], notes: [] },
        error: String((err as Error)?.message ?? err)
      } satisfies MusicResult,
      []
    )
  }
}
