// SPDX-License-Identifier: AGPL-3.0-only
// Meshy texture_prompt sınırı: konsept görsel hedefi 1500 karakterlik prompt yazar ama Görsel→3D en çok 800 kabul eder
import { describe, expect, it } from 'vitest'
import { meshyTexture } from '../src/main/engine/executors'
import { MESHY_TEXTURE_MAX, PROMPT_TARGETS, textureLimit } from '../src/shared/nodes'

describe('Meshy texture prompt limit', () => {
  it('every target that writes a texture prompt for Meshy stays within the Meshy limit', () => {
    for (const t of Object.values(PROMPT_TARGETS)) {
      if (!t.usesTexturePrompt) continue
      expect(textureLimit(t), t.id).toBeLessThanOrEqual(MESHY_TEXTURE_MAX)
    }
  })

  it('concept image targets keep their long image prompt', () => {
    expect(PROMPT_TARGETS.meshy_image_ref.maxChars).toBeGreaterThan(MESHY_TEXTURE_MAX)
    expect(textureLimit(PROMPT_TARGETS.meshy_image_ref)).toBe(MESHY_TEXTURE_MAX)
    expect(textureLimit(PROMPT_TARGETS.meshy_image_character)).toBe(MESHY_TEXTURE_MAX)
  })

  it('shortens an over-long texture prompt on a word boundary and logs it', () => {
    const long = Array.from({ length: 200 }, (_, i) => `wet${i}`).join(' ')
    expect(long.length).toBeGreaterThan(MESHY_TEXTURE_MAX)
    const logs: string[] = []
    const out = meshyTexture(long, (m) => logs.push(m))!
    expect(out.length).toBeLessThanOrEqual(MESHY_TEXTURE_MAX)
    expect(long.startsWith(out)).toBe(true)
    expect(long[out.length]).toBe(' ')
    expect(logs).toHaveLength(1)
  })

  it('leaves short and empty prompts alone', () => {
    const logs: string[] = []
    expect(meshyTexture('dark wet basalt', (m) => logs.push(m))).toBe('dark wet basalt')
    expect(meshyTexture('', (m) => logs.push(m))).toBeUndefined()
    expect(meshyTexture(undefined)).toBeUndefined()
    expect(logs).toHaveLength(0)
  })
})
