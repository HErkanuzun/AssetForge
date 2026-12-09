// SPDX-License-Identifier: AGPL-3.0-only
// Brief kitindeki ek modeller (karakterin tüfeği gibi) kendi ölçüsünü ve malzemesini almalı: eskiden boyut boş kalıyordu
// (Meshy modeli ~2 m'lik kutusunda kalıp 0,9 m'lik tüfek 1,9 m çıkıyordu) ve malzeme ana karakterden (tulum kumaşı,
// solunum maskesi) kopyalanıyordu.
import os from 'node:os'
import { describe, expect, it, vi } from 'vitest'
import { assetSize, parseSizeMeters, sizeFromText } from '../src/shared/templates'
import type { Brief, KitItem } from '../src/shared/types'

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir(), isPackaged: false }, safeStorage: { isEncryptionAvailable: () => false } }))

const { briefToAssets } = await import('../src/main/providers/brief')

describe('sizeFromText', () => {
  it.each([
    ['Yaklaşık 0,9 m boyunda, kompakt bir saha tüfeği. 6-8k üçgen, 2k PBR.', '0,9 m'],
    ['Adult colonist, 1.78 m tall, broad shoulders', '1.78 m'],
    ['Boyu yaklaşık 1,8 m olan bir dolap', '1,8 m'],
    ['about 90 cm long rifle', '90 cm'],
    ['1,2 metre uzunluğunda masa', '1,2 m'],
    ['120 × 60 × 80 cm sandık', '120 × 60 × 80 cm'],
    // Ölçü sözcüğü olmayan sayılar boyut değildir
    ['Menzil 10 m, 6-8k üçgen', ''],
    ['A person walks 3 m ahead', ''],
    ['0,9 m boyalı bir boru', ''],
    ['', '']
  ])('%s → %j', (text, want) => {
    expect(sizeFromText(text)).toBe(want)
  })

  it('parseSizeMeters ile metreye çevrilir', () => {
    expect(parseSizeMeters(sizeFromText('about 90 cm long'))).toEqual([0.9])
  })
})

describe('assetSize', () => {
  it('boyut alanı doluysa o kullanılır', () => {
    expect(assetSize({ kind: 'weapon', size: '1 m', description: '0,9 m boyunda' })).toBe('1 m')
  })
  it('boşsa fiziksel türlerde açıklamadaki ölçü', () => {
    expect(assetSize({ kind: 'weapon', size: '', description: 'Yaklaşık 0,9 m boyunda tüfek' })).toBe('0,9 m')
  })
  it('animasyon ve ses gibi türlerde açıklamadan ölçü okunmaz', () => {
    expect(assetSize({ kind: 'animation', size: '', description: 'A person 1,8 m tall walks' })).toBe('')
    expect(assetSize({ kind: 'sfx', size: '', description: '2 m long pipe rattle' })).toBe('')
  })
})

const kit = (over: Partial<KitItem>): KitItem => ({
  key: 'k',
  group: 'model',
  kind: 'weapon',
  name: 'Kolonist tüfeği',
  role: 'weapon_rifle',
  purpose: 'Nöbet',
  description: 'Yaklaşık 0,9 m boyunda, kompakt saha tüfeği.',
  priority: 'P0',
  include: true,
  ...over
})

const brief = (items: KitItem[]): Brief =>
  ({
    id: 'brief_t',
    title: 'Kolonist',
    status: 'ready',
    createdAt: 0,
    updatedAt: 0,
    spec: {
      name: 'Kolonist',
      kind: 'character',
      category: 'Karakter',
      description: 'Uyandırılan kolonist',
      style: 'Gerçekçi',
      tier: 'hero',
      triBudget: 22000,
      size: '1,78 m',
      palette: ['P1', 'P6'],
      materials: 'Islak tulum kumaşı; solunum maskesi',
      world: '',
      notes: ''
    },
    kit: items,
    refs: [],
    links: [],
    view: [],
    history: [],
    costUsd: 0,
    mode: 'guided'
  }) as unknown as Brief

describe('briefToAssets: kit modelleri', () => {
  const run = (items: KitItem[]) => briefToAssets(brief(items), [], () => 'tpl')

  it('ek model ölçüsünü açıklamadan alır, ana karakterin malzemesini değil paletini alır', () => {
    const [, rifle] = run([kit({})])
    expect(rifle.size).toBe('0,9 m')
    expect(rifle.materials).toBe('P1, P6')
    expect(rifle.materials).not.toContain('tulum')
  })

  it('direktörün verdiği ölçü ve malzeme kullanılır', () => {
    const [, rifle] = run([kit({ size: '0,85 m', materials: 'Mat polimer gövde, çelik namlu' })])
    expect(rifle.size).toBe('0,85 m')
    expect(rifle.materials).toBe('P1, P6 · Mat polimer gövde, çelik namlu')
  })

  it('aynı türdeki model (ikinci karakter) ana asset malzemesini korur; animasyon ölçü almaz', () => {
    const [main, other, anim] = run([
      kit({ key: 'b', kind: 'character', name: 'Kadın kolonist', description: 'Kadın model, 1,68 m boyunda' }),
      kit({ key: 'c', group: 'animasyon', kind: 'animation', name: 'Yürüme', description: 'A person 1,8 m tall walks' })
    ])
    expect(other.materials).toBe(main.materials)
    expect(other.size).toBe('1,68 m')
    expect(anim.size).toBe('')
    expect(anim.materials).toBe(main.materials)
  })
})
