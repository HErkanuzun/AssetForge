// SPDX-License-Identifier: AGPL-3.0-only
// Ritim ve Melodi Makinesi yapay zekâsını gerçek bir motorla dener. Normalde atlanır:
//   AF_LOOPS_ENGINE=claude-code npx vitest run tests/loops.live.test.ts
import { describe, expect, it } from 'vitest'
import { loopAi } from '../src/main/ai/loops'
import { describePattern } from '../src/shared/loops'
import { defaultProject } from '../src/shared/templates'

const engine = process.env.AF_LOOPS_ENGINE as 'api' | 'claude-code' | 'codex' | undefined

describe.skipIf(!engine)('canlı döngü önerisi', () => {
  it('tarif edilen tarzda davul, bas ve melodi önerir; temel desenden değişiklik yapar', async () => {
    const p = defaultProject('Kum')
    p.bible.projectName = 'Kum Yolu'
    p.bible.genre = 'Çölde hayatta kalma'
    const r = await loopAi({ project: p, engine: engine!, prompt: 'Gece çölünde gergin bir kovalamaca, 100 BPM, hafif swing', steps: 16 })
    console.log('[döngü]', r.pattern.name, '|', r.note, '\n' + describePattern(r.pattern))
    expect(r.pattern.drums.length).toBeGreaterThanOrEqual(2)
    expect(r.pattern.drums.some((d) => d.steps.some((v) => v > 0))).toBe(true)
    expect(r.pattern.synths.some((s) => s.notes.length > 0)).toBe(true)
    expect(r.pattern.bpm).toBeGreaterThanOrEqual(80)
    expect(r.pattern.bpm).toBeLessThanOrEqual(120)
    const v = await loopAi({ project: p, engine: engine!, prompt: 'Aynı döngü ama 32 adım, ikinci yarıda melodi yükselsin', steps: 32, base: r.pattern })
    console.log('[değişiklik]', v.pattern.name, '|', v.note, '\n' + describePattern(v.pattern))
    expect(v.pattern.id).toBe(r.pattern.id)
    expect(v.pattern.steps).toBe(32)
    expect(v.pattern.synths.some((s) => s.notes.some((n) => n.step >= 16))).toBe(true)
  }, 600_000)
})
