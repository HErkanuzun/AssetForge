// SPDX-License-Identifier: AGPL-3.0-only
// İşçiye iş gönderip sonucu bekler; tek işçi, sırayla
import type { VfxParams } from '../../../../shared/types'
import type { VfxJob, VfxResult } from './vfxWorker'

let worker: Worker | null = null
let seq = 0
const waiting = new Map<number, (r: VfxResult) => void>()

function get(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./vfxWorker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<VfxResult>) => {
      const cb = waiting.get(e.data.id)
      waiting.delete(e.data.id)
      cb?.(e.data)
    }
  }
  return worker
}

export function computeVfx(params: VfxParams, cell: number): Promise<VfxResult> {
  const id = ++seq
  return new Promise((resolve) => {
    waiting.set(id, resolve)
    get().postMessage({ id, params, cell } satisfies VfxJob, [])
  })
}

/** Atlası tuvale çizer. opaque: toplamalı önizleme için alfa 255 (tuval 'lighter' ile üst üste toplar) */
export function paintAtlas(canvas: HTMLCanvasElement, r: Pick<VfxResult, 'w' | 'h' | 'data'>, opaque = false): void {
  if (canvas.width !== r.w) canvas.width = r.w
  if (canvas.height !== r.h) canvas.height = r.h
  const px = new Uint8ClampedArray(r.data.slice(0))
  if (opaque) for (let i = 3; i < px.length; i += 4) px[i] = 255
  canvas.getContext('2d')!.putImageData(new ImageData(px, r.w, r.h), 0, 0)
}

/** PNG. Toplamalı atlas siyah zemin üzerine renk olarak yazılır (alfa 255): Unreal'ın toplamalı malzemesi yalnız
 * rengi kullanır ve tuvalin önçarpımı soluk pikselleri bozmaz */
export async function atlasPng(r: Pick<VfxResult, 'w' | 'h' | 'data'>, opaque: boolean): Promise<Uint8Array> {
  const c = document.createElement('canvas')
  paintAtlas(c, r, opaque)
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'))
  if (!blob) throw new Error('PNG')
  return new Uint8Array(await blob.arrayBuffer())
}
