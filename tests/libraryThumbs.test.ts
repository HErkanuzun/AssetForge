// SPDX-License-Identifier: AGPL-3.0-only
// Kütüphane küçük resimleri: asset başına en yeni işin görseli / model önizlemesi. Art arda biten iki işin ikincisi de
// hemen görünmeli (eskiden 4 sn'lik süreli önbellek ikinciyi gizliyordu); silinen dosya atlanır, eski işe düşülür.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir(), isPackaged: false }, safeStorage: { isEncryptionAvailable: () => false } }))

const { libraryThumbnails } = await import('../src/main/providers/brief')
const { saveJob } = await import('../src/main/project')
import type { Artifact, Job } from '../src/shared/types'

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'forge-thumbs-'))
const png = (dir: string, name: string) => {
  const f = path.join(dir, name)
  fs.writeFileSync(f, 'x')
  return f
}
const job = (id: string, assetId: string, createdAt: number, outputs: Record<string, Artifact>): Job => ({
  id,
  pipelineId: 'p',
  pipelineName: 'P',
  assetId,
  assetName: assetId,
  status: 'done',
  createdAt,
  outDir: '',
  nodes: { n: { status: 'done', progress: 1, logs: [], attempts: 1, outputs } },
  cost: { claudeUsd: 0, meshyCredits: 0, audioChars: 0 },
  warnings: []
})
const image = (f: string) => ({ kind: 'image', files: [f] }) as unknown as Artifact
const model = (f: string, preview: string) => ({ kind: 'model', file: f, previews: [preview] }) as unknown as Artifact

describe('kütüphane küçük resimleri', () => {
  it('en yeni işin görseli; art arda biten ikinci iş de hemen görünür', () => {
    const dir = tmp()
    const a1 = png(dir, 'a1.png')
    saveJob(dir, job('j1', 'A', 1, { img: image(a1) }))
    expect(libraryThumbnails(dir)).toEqual({ A: a1 })
    const b1 = png(dir, 'b1.png')
    saveJob(dir, job('j2', 'B', 2, { img: image(b1) }))
    expect(libraryThumbnails(dir)).toEqual({ A: a1, B: b1 })
    const a2 = png(dir, 'a2.png')
    saveJob(dir, job('j3', 'A', 3, { m: model(path.join(dir, 'a.glb'), a2) }))
    expect(libraryThumbnails(dir).A).toBe(a2)
  })

  it('dosyası silinen görsel atlanır, daha eski işinkine düşülür', () => {
    const dir = tmp()
    const old = png(dir, 'old.png')
    saveJob(dir, job('j1', 'A', 1, { img: image(old) }))
    saveJob(dir, job('j2', 'A', 2, { img: image(path.join(dir, 'gone.png')) }))
    expect(libraryThumbnails(dir)).toEqual({ A: old })
  })

  it('iş klasörü yoksa boş döner ve klasör oluşturmaz', () => {
    const dir = tmp()
    expect(libraryThumbnails(dir)).toEqual({})
    expect(fs.existsSync(path.join(dir, 'jobs'))).toBe(false)
  })
})
