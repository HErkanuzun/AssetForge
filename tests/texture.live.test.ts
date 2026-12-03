// SPDX-License-Identifier: AGPL-3.0-only
// Doku Laboratuvarı yapay zekâsını gerçek bir motorla dener. Normalde atlanır:
//   AF_TEX_ENGINE=claude-code npx vitest run tests/texture.live.test.ts
import { describe, expect, it } from 'vitest'
import { texAi } from '../src/main/ai/texture'
import { describeTexParams } from '../src/shared/texture'
import { defaultProject } from '../src/shared/templates'

const engine = process.env.AF_TEX_ENGINE as 'api' | 'claude-code' | 'codex' | undefined

describe.skipIf(!engine)('canlı doku tasarımı', () => {
  it('tarif edilen yüzeyi ayarlara çevirir; mevcut dokuyu istenen yönde değiştirir', async () => {
    const p = defaultProject('Kum')
    p.bible.projectName = 'Kum Yolu'
    const r = await texAi({ project: p, engine: engine!, prompt: 'Eski, kırmızı tuğla duvar; derzler açık gri' })
    console.log('[doku]', r.name, '|', r.note, '\n' + describeTexParams(r.params))
    expect(r.params.pattern).toBe('bricks')
    expect(r.params.ramp.length).toBeGreaterThanOrEqual(2)
    const v = await texAi({ project: p, engine: engine!, prompt: 'Aynı duvar ama tuğlalar daha küçük ve daha çok, yüzey daha yıpranmış', base: r.params })
    console.log('[değişiklik]', v.name, '|', v.note)
    expect(v.params.pattern).toBe('bricks')
    expect(v.params.cols * v.params.rows).toBeGreaterThan(r.params.cols * r.params.rows)
    expect(v.params.seed).toBe(r.params.seed)
  }, 600_000)
})
