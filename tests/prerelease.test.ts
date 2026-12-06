// SPDX-License-Identifier: AGPL-3.0-only
// development dalı ön sürümleri: numaralama, güncelleme kanalı ve sürüm notu
import { execFileSync } from 'node:child_process'
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getVersion: () => '0.0.0', isPackaged: false } }))

describe('ön sürüm', () => {
  it('kararlı sürümden sonraki ilk ön sürüm bir sonraki küçük sürümün dev.0ı, sonrakiler artar', async () => {
    const { nextPrerelease } = await import('../scripts/release-pre.mjs')
    expect(nextPrerelease('0.51.1')).toBe('0.52.0-dev.0')
    expect(nextPrerelease('0.52.0-dev.0')).toBe('0.52.0-dev.1')
    expect(nextPrerelease('0.52.0-dev.9')).toBe('0.52.0-dev.10')
    expect(nextPrerelease('0.52.0-beta.3')).toBe('0.52.0-dev.0')
    expect(() => nextPrerelease('sürüm')).toThrow()
  })

  it('yalnız ön sürüm kurulumu ön sürüm kanalını izler', async () => {
    const { isPrerelease } = await import('../src/main/updater')
    expect(isPrerelease('0.52.0-dev.1')).toBe(true)
    expect(isPrerelease('0.51.1')).toBe(false)
    expect(isPrerelease('0.51.1-')).toBe(false)
  })

  it('ön sürüm notu uyarıyla başlar ve önceki sürümleri özetlemez', () => {
    const notes = execFileSync(process.execPath, ['scripts/release-notes.mjs', 'v9.9.9-dev.0'], { encoding: 'utf8' })
    expect(notes.startsWith('> **Development pre-release**')).toBe(true)
    expect(notes).toContain('/releases/latest')
    expect(notes).not.toContain('## Also new since')
  })
})
