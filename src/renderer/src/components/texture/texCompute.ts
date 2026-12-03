// SPDX-License-Identifier: AGPL-3.0-only
// İşçiye iş gönderip sonucu bekler; tek işçi, sırayla. Önizleme isteklerinde yalnız en sonuncusu çalışır.
import type { TexMap } from '../../../../shared/texture'
import type { TexParams } from '../../../../shared/types'
import type { TexJob, TexResult } from './texWorker'

let worker: Worker | null = null
let seq = 0
const waiting = new Map<number, (r: TexResult) => void>()

function get(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./texWorker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<TexResult>) => {
      const cb = waiting.get(e.data.id)
      waiting.delete(e.data.id)
      cb?.(e.data)
    }
  }
  return worker
}

export function computeTex(params: TexParams, size: number, maps: TexMap[], normalGl: boolean): Promise<TexResult> {
  const id = ++seq
  return new Promise((resolve) => {
    waiting.set(id, resolve)
    get().postMessage({ id, params, size, maps, normalGl } satisfies TexJob, [])
  })
}

/** Sonucu bir tuvale çizer (gerekirse boyutlandırır) */
export function paint(canvas: HTMLCanvasElement, size: number, buf: ArrayBuffer): void {
  if (canvas.width !== size) canvas.width = size
  if (canvas.height !== size) canvas.height = size
  canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(buf), size, size), 0, 0)
}

export async function toPng(size: number, buf: ArrayBuffer): Promise<Uint8Array> {
  const c = document.createElement('canvas')
  paint(c, size, buf)
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'))
  if (!blob) throw new Error('PNG')
  return new Uint8Array(await blob.arrayBuffer())
}
