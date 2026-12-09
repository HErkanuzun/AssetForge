// SPDX-License-Identifier: AGPL-3.0-only
// Tek düğümü düzelten bir güncelleme yalnızca o düğümün önbelleğini geçersiz kılmalı: Blender adımı düzelince eski
// (küçültülmüş karakter) sonucu önbellekten gelmesin, ama Meshy adımları yeniden ücretlendirilmesin.
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => '', isPackaged: false } }))

const { cacheKey } = await import('../src/main/engine/nodeCache')

const parts = (type: string) => ({ type, params: { a: 1 }, inputs: {}, feedback: [], candidate: 0, asset: { id: 'X' }, parent: null, bible: {} })

describe('düğüm önbelleği sürümü', () => {
  it('Meshy düğümlerinin anahtarı sürüm 1 biçiminde kalır (önceki önbellek geçerli)', async () => {
    const { createHash } = await import('node:crypto')
    const { fingerprint } = await import('../src/main/engine/nodeCache')
    const old = createHash('sha256')
      .update(JSON.stringify(fingerprint({ v: 1, ...parts('model.meshy.image3d') })))
      .digest('hex')
      .slice(0, 40)
    expect(cacheKey(parts('model.meshy.image3d'))).toBe(old)
  })

  it('düzeltilen Blender adımının anahtarı değişir', async () => {
    const { createHash } = await import('node:crypto')
    const { fingerprint } = await import('../src/main/engine/nodeCache')
    const old = createHash('sha256')
      .update(JSON.stringify(fingerprint({ v: 1, ...parts('blender.process') })))
      .digest('hex')
      .slice(0, 40)
    expect(cacheKey(parts('blender.process'))).not.toBe(old)
    expect(cacheKey(parts('blender.process'))).toBe(cacheKey(parts('blender.process')))
  })
})
