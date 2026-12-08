// SPDX-License-Identifier: AGPL-3.0-only
// Siteden web sürümüne geçiş: "Ücretsiz kayıt ol" / "Hesapsız dene" düğmeleri isteği adresle taşır, uygulama bir kez
// okuyup adresten siler; uygulama sitenin kapanan perdesiyle aynı perdeyle açılır.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { readStart } from '../src/renderer/src/cloud/startIntent'
import { BOOT_HTML, BOOT_STYLE } from '../vite.cloud.config'
import { writeLanding } from '../scripts/landing.mjs'

const ROOT = path.join(__dirname, '..')

function fakeWindow(href: string) {
  const replaced: string[] = []
  vi.stubGlobal('window', {
    location: { href },
    history: { replaceState: (_s: unknown, _t: string, url: string) => replaced.push(url) }
  })
  return replaced
}
afterEach(() => vi.unstubAllGlobals())

describe('başlangıç isteği (?start=)', () => {
  it('kayıt, giriş ve hesapsız isteğini okur ve adresten siler; diğer parametreler ve # kalır', () => {
    let r = fakeWindow('https://x.test/app/?start=signup')
    expect(readStart()).toBe('signup')
    expect(r).toEqual(['/app/'])
    r = fakeWindow('https://x.test/app/?lang=en&start=guest#design')
    expect(readStart()).toBe('guest')
    expect(r).toEqual(['/app/?lang=en#design'])
    fakeWindow('https://x.test/app/?start=signin')
    expect(readStart()).toBe('signin')
  })

  it('istek yoksa adrese dokunmaz; bilinmeyen değer yok sayılır ama yine silinir', () => {
    let r = fakeWindow('https://x.test/app/')
    expect(readStart()).toBeNull()
    expect(r).toEqual([])
    r = fakeWindow('https://x.test/app/?start=admin')
    expect(readStart()).toBeNull()
    expect(r).toEqual(['/app/'])
  })
})

describe('siteden uygulamaya geçiş', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-webstart-'))
  afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))
  writeLanding(tmp, ROOT, '9.9.9')
  const html = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8')
  const css = fs.readFileSync(path.join(tmp, 'assets', 'site.css'), 'utf8')

  it('"Ücretsiz kayıt ol" kayıt ekranını, "Hesapsız dene" hesapsız açılışı ister', () => {
    expect(html).toMatch(/href="app\/\?start=signup"[^>]*>.*Ücretsiz kayıt ol/)
    expect(html).toMatch(/href="app\/\?start=guest"[^>]*>.*Hesapsız ücretsiz dene/)
  })

  it('iki sayfa da aynı kökenli sayfa geçişini açar; uygulama perdesi sitenin perdesiyle aynı şeritlerle başlar', () => {
    expect(css).toMatch(/@view-transition\s*\{\s*navigation:\s*auto;?\s*\}/)
    expect(BOOT_STYLE).toContain('@view-transition{navigation:auto}')
    expect(BOOT_HTML.match(/<i><\/i>/g)?.length).toBe(4) // üç şerit + ilerleme çubuğu
    const flat = (x: string) => x.replace(/\s+/g, '')
    const stripe = flat('linear-gradient(90deg,#ff6a2b,#ff9a4d 40%,#1a1d2b 40.5%,#10121b)')
    expect(flat(css)).toContain(stripe)
    expect(flat(BOOT_STYLE)).toContain(stripe)
    // betik yok: sayfanın güvenlik politikası satır içi betiğe izin vermez
    expect(BOOT_HTML + BOOT_STYLE).not.toMatch(/<script|on\w+=/)
  })
})
