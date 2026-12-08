// SPDX-License-Identifier: AGPL-3.0-only
// Sağ tık menüsü: koşullu öğeler (false / null) atlanır, ayraçlar başta, sonda ve art arda görünmez
import { describe, expect, it } from 'vitest'
import { menuRows } from '../src/renderer/src/components/ContextMenu'

describe('menuRows', () => {
  it('drops skipped entries and tidies separators', () => {
    const a = { label: 'A' }
    const b = { label: 'B' }
    expect(menuRows(['sep', a, false, 'sep', null, 'sep', undefined, b, 'sep'])).toEqual([a, 'sep', b])
  })

  it('returns nothing when every entry is skipped', () => {
    expect(menuRows([false, 'sep', null, 'sep'])).toEqual([])
  })
})
