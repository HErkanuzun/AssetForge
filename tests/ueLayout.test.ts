// SPDX-License-Identifier: AGPL-3.0-only
// Unreal klasör düzeni: her asset kendi klasöründe, kit üyeleri ana asset'in yanında, klasör adları Unreal'da geçerli;
// eski projeler klasik düzende kalır.
import { describe, expect, it } from 'vitest'
import { normalizeProject, upgradeProject } from '../src/shared/projectFormat'
import { defaultBible, defaultProject } from '../src/shared/templates'
import { layoutOf, ueFolderName, uePaths } from '../src/shared/ueLayout'
import type { AssetKind, Project } from '../src/shared/types'

const bible = (ueLayout: 'organized' | 'classic') => {
  const b = defaultBible()
  b.technical.ueLayout = ueLayout
  return b
}
const asset = (id: string, name: string, kind: AssetKind, category: string) => ({ id, name, kind, category })
// Unreal'ın paket yolunda kabul etmediği karakterler
const INVALID = /[\\:*?"<>|' ,.&!~@#]/

describe('düzenli düzen', () => {
  const b = bible('organized')
  const truck = asset('V01', 'Paslı kamyonet', 'vehicle', 'Araç')

  it('her asset türünün ve kategorisinin altında kendi klasöründe', () => {
    expect(uePaths(b, truck)).toEqual({ flat: '/Game/AssetForge/Vehicles/Arac/V01_PasliKamyonet', own: '/Game/AssetForge/Vehicles/Arac/V01_PasliKamyonet' })
    expect(uePaths(b, asset('C02', 'Köylü', 'character', 'Karakter')).flat).toBe('/Game/AssetForge/Characters/Karakter/C02_Koylu')
    expect(uePaths(b, asset('M01', 'Çöl müziği', 'music', 'Müzik')).flat).toBe('/Game/AssetForge/Audio/Music/Muzik/M01_ColMuzigi')
  })

  it('kit üyeleri ana asset’in klasöründe, türlerinin alt klasöründe', () => {
    const home = uePaths(b, truck).own
    expect(uePaths(b, asset('S01', 'Motor sesi', 'sfx', 'Ses'), truck).flat).toBe(`${home}/Audio`)
    expect(uePaths(b, asset('X01', 'Toz', 'vfx', 'Efekt'), truck).flat).toBe(`${home}/VFX`)
    expect(uePaths(b, asset('A01', 'Kapı açılır', 'animation', 'Anim'), truck).flat).toBe(`${home}/Animations`)
    // kitteki bir model (ör. hasarlı varyant) kendi alt klasöründe
    expect(uePaths(b, asset('V02', 'Hasarlı', 'model', 'Araç'), truck).flat).toBe(`${home}/Parts/V02_Hasarli`)
  })

  it('klasör adları Unreal paket yolunda geçerli', () => {
    const p = uePaths(b, asset('P01', 'Kutu', 'model', 'Sci-Fi Props & Crates, v2!'))
    expect(p.flat).toBe('/Game/AssetForge/Props/SciFiPropsCratesV2/P01_Kutu')
    expect(p.flat.slice(1)).not.toMatch(INVALID)
    expect(ueFolderName('')).toBe('Misc')
    expect(uePaths(b, asset('P02', 'Kaya', 'model', '')).flat).toBe('/Game/AssetForge/Props/Misc/P02_Kaya')
  })

  it('içerik kökü proje kitabından; düğümdeki içerik yolu klasik anlamıyla geçerli', () => {
    const c = bible('organized')
    c.technical.ueContentRoot = '/Game/Kirilma/'
    expect(uePaths(c, truck).flat).toBe('/Game/Kirilma/Vehicles/Arac/V01_PasliKamyonet')
    expect(uePaths(c, truck, null, '/Game/Ozel')).toEqual({ flat: '/Game/Ozel', own: '/Game/Ozel/V01_PasliKamyonet' })
  })
})

describe('klasik düzen', () => {
  const b = bible('classic')
  it('önceki yollar aynen kalır', () => {
    const truck = asset('V01', 'Paslı kamyonet', 'vehicle', 'Araç')
    expect(uePaths(b, truck)).toEqual({ flat: '/Game/AssetForge/Araç', own: '/Game/AssetForge/Araç/V01_PasliKamyonet' })
    // kit üyesi de kendi kategorisinde (önceki gibi)
    expect(uePaths(b, asset('S01', 'Motor', 'sfx', 'Ses'), truck).flat).toBe('/Game/AssetForge/Ses')
  })
  it('yalnızca Unreal’ın reddedeceği kategori adları düzeltilir', () => {
    expect(uePaths(b, asset('P01', 'Kutu', 'model', 'Sci-Fi Props')).flat).toBe('/Game/AssetForge/SciFiProps')
  })
})

describe('proje dosyası', () => {
  it('yeni projeler düzenli başlar', () => {
    expect(layoutOf(defaultProject('x').bible)).toBe('organized')
  })
  it('düzen ayarı gelmeden kaydedilmiş projeler klasik kalır (Unreal’daki asset’ler yer değiştirmesin)', () => {
    const old = JSON.parse(JSON.stringify(defaultProject('eski'))) as Project
    delete old.bible.technical.ueLayout
    expect(normalizeProject(old).bible.technical.ueLayout).toBe('classic')
    const raw = { assets: [], bible: { technical: { ueContentRoot: '/Game/Eski' } } }
    expect(upgradeProject(raw).project.bible.technical.ueLayout).toBe('classic')
  })
  it('seçilen düzen korunur', () => {
    const p = defaultProject('y')
    p.bible.technical.ueLayout = 'classic'
    expect(normalizeProject(p).bible.technical.ueLayout).toBe('classic')
  })
})

describe('klasikten düzenliye taşıma eşlemesi', () => {
  it('her asset için klasik ve düzenli klasörler; kit üyesi ana asset’in klasörüne', async () => {
    const { tidyMap } = await import('../src/main/integrations/ueTidy')
    const p = defaultProject('t')
    p.bible.technical.ueLayout = 'classic'
    p.assets = [
      { ...asset('V01', 'Kamyonet', 'vehicle', 'Araç'), subcategory: '', description: '', extra: {} },
      { ...asset('S01', 'Motor', 'sfx', 'Ses'), subcategory: '', description: '', extra: {}, parentId: 'V01' }
    ] as Project['assets']
    const [truck, motor] = tidyMap(p)
    expect(truck).toEqual({
      id: 'V01',
      base: 'V01_Kamyonet',
      cf: '/Game/AssetForge/Araç',
      co: '/Game/AssetForge/Araç/V01_Kamyonet',
      nf: '/Game/AssetForge/Vehicles/Arac/V01_Kamyonet',
      no: '/Game/AssetForge/Vehicles/Arac/V01_Kamyonet'
    })
    expect(motor.cf).toBe('/Game/AssetForge/Ses')
    expect(motor.nf).toBe('/Game/AssetForge/Vehicles/Arac/V01_Kamyonet/Audio')
  })
})
