// SPDX-License-Identifier: AGPL-3.0-only
// Piksel Atölyesi palet yapay zekâsını gerçek bir motorla dener. Normalde atlanır:
//   AF_PIXEL_ENGINE=claude-code npx vitest run tests/pixel.live.test.ts
import { describe, expect, it } from 'vitest'
import { paletteAi } from '../src/main/ai/pixel'
import { defaultProject } from '../src/shared/templates'

const engine = process.env.AF_PIXEL_ENGINE as 'api' | 'claude-code' | 'codex' | undefined

describe.skipIf(!engine)('canlı palet', () => {
  it('tarif edilen havada istenen sayıda geçerli renk verir', async () => {
    const p = defaultProject('Kum')
    const r = await paletteAi({ project: p, engine: engine!, prompt: 'Karanlık zindan, meşale ışığı', count: 12 })
    console.log('[palet]', r.name, r.colors.join(' '), '|', r.note)
    expect(r.colors.length).toBeGreaterThanOrEqual(8)
    expect(r.colors.length).toBeLessThanOrEqual(12)
    expect(r.colors.every((c) => /^#[0-9a-f]{6}$/.test(c))).toBe(true)
    expect(new Set(r.colors).size).toBe(r.colors.length)
  }, 600_000)
})
