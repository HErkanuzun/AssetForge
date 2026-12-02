// SPDX-License-Identifier: AGPL-3.0-only
// Uygulama güncellemesi: kurulum türünün algılanması, sürüm karşılaştırma, sürüm notları ve hata mesajları.
import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CHECK_EVERY_MS, friendlyError, newer, notesText, RELEASES_URL, shouldAutoDownload, updateMode } from '../src/main/updater'
import pkg from '../package.json'

describe('güncelleme', () => {
  it('kurulum türü: geliştirme, taşınabilir, kurulu', () => {
    expect(updateMode({}, false)).toBe('dev')
    expect(updateMode({ PORTABLE_EXECUTABLE_DIR: 'D:\\Araçlar' }, true)).toBe('portable')
    expect(updateMode({ PORTABLE_EXECUTABLE_FILE: 'D:\\AssetForge.exe' }, true)).toBe('portable')
    expect(updateMode({}, true)).toBe('installed')
  })

  it('otomatik güncelleme: kurulu sürüm bulduğunu kendiliğinden indirir, taşınabilir ve geliştirme indirmez', () => {
    expect(shouldAutoDownload('installed', true)).toBe(true)
    expect(shouldAutoDownload('installed', false)).toBe(false)
    expect(shouldAutoDownload('portable', true)).toBe(false)
    expect(shouldAutoDownload('dev', true)).toBe(false)
    // Günde bir değil, birkaç saatte bir
    expect(CHECK_EVERY_MS).toBeLessThanOrEqual(6 * 3600_000)
  })

  it('sürüm karşılaştırma', () => {
    expect(newer('0.18.0', '0.17.0')).toBe(true)
    expect(newer('v0.17.10', '0.17.9')).toBe(true)
    expect(newer('1.0.0', '0.99.99')).toBe(true)
    expect(newer('0.17.0', '0.17.0')).toBe(false)
    expect(newer('0.16.5', '0.17.0')).toBe(false)
    expect(newer('0.18.0-beta.1', '0.17.0')).toBe(true)
  })

  it('GitHub sürüm notları düz metne çevrilir', () => {
    const html = '<h3>Added</h3><ul><li><strong>Otomatik güncelleme</strong> &amp; imza</li><li>Biçim &lt;1&gt;</li></ul><p>Son</p>'
    expect(notesText(html)).toBe('Added\n- Otomatik güncelleme & imza\n- Biçim <1>\n\nSon')
    expect(notesText([{ version: '0.18.0', note: '<p>a</p>' }])).toBe('0.18.0\na')
    expect(notesText(null)).toBe('')
    expect(notesText('x'.repeat(50), 10)).toBe('x'.repeat(10) + '\n…')
  })

  it('hata mesajları kısa ve anlaşılır', () => {
    expect(friendlyError(new Error('Cannot find latest.yml in the latest release artifacts (https://github.com/…): HttpError: 404'))).toMatch(/güncelleme bilgisi yok/)
    expect(friendlyError(new Error('net::ERR_INTERNET_DISCONNECTED'))).toMatch(/ulaşılamadı/)
    expect(friendlyError(new Error('sha512 checksum mismatch, expected abc, got def'))).toMatch(/doğrulanamadı/)
    expect(friendlyError(new Error('New version 0.18.0 is not signed by the application owner: publisherNames: X'))).toMatch(/imzası/)
    expect(friendlyError('düz metin')).toBe('düz metin')
  })

  it('sürüm sayfası ve yayın ayarı aynı depoyu gösterir', () => {
    const pub = (pkg.build.publish as { provider: string; owner: string; repo: string }[])[0]
    expect(pub.provider).toBe('github')
    expect(RELEASES_URL).toBe(`https://github.com/${pub.owner}/${pub.repo}/releases`)
    expect(pkg.repository.url).toContain(`${pub.owner}/${pub.repo}`)
    // Yerel derleme hiçbir şeyi yayımlamaz
    expect(pkg.scripts.dist).toContain('dist.mjs')
  })

  it('GitHub yayın iş akışı güncelleme dosyalarını da yükler', () => {
    const wf = fs.readFileSync(new URL('../.github/workflows/release.yml', import.meta.url), 'utf8')
    for (const f of ['dist/latest.yml', 'dist/AssetForge-Setup-*.exe.blockmap', 'dist/AssetForge-Setup-*.exe']) expect(wf).toContain(f)
    expect(wf).toContain('--publish never')
  })
})
