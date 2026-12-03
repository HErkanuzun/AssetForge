// SPDX-License-Identifier: AGPL-3.0-only
// Ortam Sesi yapay zekâsını gerçek bir motorla dener. Normalde atlanır:
//   AF_AMB_ENGINE=claude-code npx vitest run tests/ambience.live.test.ts
import { describe, expect, it } from 'vitest'
import { ambAi } from '../src/main/ai/ambience'
import { AMB_KINDS, MAX_LAYERS, renderScene, sceneStats } from '../src/shared/ambience'
import { defaultProject } from '../src/shared/templates'

const engine = process.env.AF_AMB_ENGINE as 'api' | 'claude-code' | 'codex' | undefined

describe.skipIf(!engine)('canlı ortam sesi', () => {
  it('tarif edilen yer için geçerli, duyulur bir sahne kurar', async () => {
    const r = await ambAi({ project: defaultProject('Kum'), engine: engine!, prompt: 'Yağmurlu gecede liman, uzakta gök gürültüsü' })
    console.log('[ortam]', r.scene.name, r.scene.length, r.scene.layers.map((l) => `${l.kind}@${l.gain}`).join(' '), '|', r.note)
    expect(r.scene.layers.length).toBeGreaterThanOrEqual(2)
    expect(r.scene.layers.length).toBeLessThanOrEqual(MAX_LAYERS)
    expect(r.scene.layers.every((l) => AMB_KINDS.includes(l.kind))).toBe(true)
    expect(r.scene.layers.map((l) => l.kind)).toEqual(expect.arrayContaining(['rain']))
    const st = sceneStats(renderScene({ ...r.scene, length: 8 }, 22050))
    expect(st.rms).toBeGreaterThan(0.005)
  }, 600_000)
})
