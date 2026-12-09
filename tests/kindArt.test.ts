// SPDX-License-Identifier: AGPL-3.0-only
// Küçük resmi olmayan silah asset'leri adlarına göre çizilir (önceden kılıç ve kalkan da tüfek görünüyordu)
import { describe, expect, it } from 'vitest'
import { weaponShape } from '../src/renderer/src/components/KindArt'

describe('silah küçük resmi', () => {
  it('ad ya da alt kategoriden biçim seçer', () => {
    expect(weaponShape('kılıç Uzun Kılıç (Paslı)')).toBe('sword')
    expect(weaponShape('Rusty Longsword')).toBe('sword')
    expect(weaponShape('HANÇER')).toBe('sword')
    expect(weaponShape('kalkan Yuvarlak Kalkan')).toBe('shield')
    expect(weaponShape('Round shield')).toBe('shield')
    expect(weaponShape('Savaş Baltası')).toBe('axe')
    expect(weaponShape('Av tüfeği')).toBe('gun')
    expect(weaponShape('')).toBe('gun')
  })
})
