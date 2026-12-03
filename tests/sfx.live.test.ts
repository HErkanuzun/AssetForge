// SPDX-License-Identifier: AGPL-3.0-only
// Efekt Laboratuvarı yapay zekâsını gerçek bir motorla dener. Normalde atlanır:
//   AF_SFX_ENGINE=claude-code npx vitest run tests/sfx.live.test.ts
import { describe, expect, it } from 'vitest'
import { sfxAi } from '../src/main/ai/sfx'
import { renderSfx, sfxSeconds } from '../src/shared/sfx'
import { defaultProject } from '../src/shared/templates'

const engine = process.env.AF_SFX_ENGINE as 'api' | 'claude-code' | 'codex' | undefined

describe.skipIf(!engine)('canlı efekt tasarımı', () => {
  it('tarif edilen sesi parametrelere çevirir; mevcut sesi istenen yönde değiştirir', async () => {
    const p = defaultProject('Kum')
    p.bible.projectName = 'Kum Yolu'
    const r = await sfxAi({ project: p, engine: engine!, prompt: 'Uzaktan gelen boğuk, uzun bir patlama' })
    console.log('[efekt]', r.name, r.kind, r.params.wave, sfxSeconds(r.params).toFixed(2), '|', r.note)
    expect(r.params.wave).toBe('noise')
    expect(sfxSeconds(r.params)).toBeGreaterThan(0.4)
    expect(renderSfx(r.params).some((v) => Math.abs(v) > 0.05)).toBe(true)
    const v = await sfxAi({ project: p, engine: engine!, prompt: 'Aynısı ama çok daha kısa ve tiz, küçük bir çatırtı', base: r.params })
    console.log('[değişiklik]', v.name, v.params.wave, sfxSeconds(v.params).toFixed(2), '|', v.note)
    expect(sfxSeconds(v.params)).toBeLessThan(sfxSeconds(r.params))
    expect(v.params.seed).toBe(r.params.seed)
  }, 600_000)
})
