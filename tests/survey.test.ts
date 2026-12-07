// SPDX-License-Identifier: AGPL-3.0-only
// İlk giriş soruları: temizleme, yönetici özetini okuma ve seçeneklerin sunucudaki izin listesiyle aynı kalması
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { HEARD, ORG_SIZES, PURPOSES, cleanSurvey, ranked, toAdminInstalls } from '../src/shared/survey'

const sql = fs.readFileSync(path.join(__dirname, '..', 'server', 'guests.sql'), 'utf8')
/** guests.sql'deki "<değişken> ... array['a', 'b']" listesi */
const allowed = (marker: string): string[] => {
  const at = sql.indexOf(marker)
  const m = /array\[([^\]]*)\]/.exec(sql.slice(at))
  return m ? [...m[1].matchAll(/'([^']*)'/g)].map((x) => x[1]) : []
}

describe('ilk giriş soruları', () => {
  it('seçenekler sunucunun kabul ettikleriyle aynı', () => {
    expect(allowed('where x = any')).toEqual([...PURPOSES])
    expect(allowed('sz text :=')).toEqual([...ORG_SIZES])
    expect(allowed('hd text :=')).toEqual([...HEARD])
  })

  it('temizleme: tanınmayan seçenek, yinelenen, denetim karakteri ve fazla metin atılır', () => {
    expect(cleanSurvey({ purpose: ['mod', 'x', 'mod', 'game'], orgSize: '2-5', orgName: '\tAy\u0000Stüdyo  ', heard: 'ai', heardOther: 'yok sayılır' })).toEqual({
      purpose: ['mod', 'game'],
      orgSize: '2-5',
      orgName: 'Ay Stüdyo',
      heard: 'ai',
      heardOther: undefined
    })
    expect(cleanSurvey({ purpose: [], heard: 'other', heardOther: 'y'.repeat(300) })?.heardOther).toHaveLength(80)
  })

  it('boş ya da bozuk yanıt gönderilmez', () => {
    expect(cleanSurvey(null)).toBeNull()
    expect(cleanSurvey({ purpose: [] })).toBeNull()
    expect(cleanSurvey({ purpose: 'game' as unknown as string[], orgSize: 'huge', orgName: '  ' })).toBeNull()
  })

  it('yönetici özeti: eksik alanlar sıfır, sayılar sayıya çevrilir, bozuk satırlar atılır', () => {
    const r = toAdminInstalls({ installs: '4', guests: 3, purpose: { game: '2' }, orgs: [{ name: 'A', member: true, at: 'x' }, 5, { name: 3 }], heardOther: ['p', 2] })
    expect(r).toMatchObject({ installs: 4, guests: 3, members: 0, purpose: { game: 2 }, versions: {}, heardOther: ['p'] })
    expect(r.orgs).toEqual([{ name: 'A', size: undefined, member: true, at: 'x' }])
    expect(toAdminInstalls(null).installs).toBe(0)
  })

  it('sıralama: çoktan aza, eşitlikte ada göre', () => {
    expect(ranked({ b: 1, a: 1, c: 5 })).toEqual([
      ['c', 5],
      ['a', 1],
      ['b', 1]
    ])
  })
})
