// SPDX-License-Identifier: AGPL-3.0-only
// Kurulum sihirbazı (build/installer.nsh): her metin iki dilde var, metinlerdeki değişkenler tanımlı ve elle açılan
// güncellemenin "doğrudan kuruluma geç" adımı sayfa sırasıyla tutarlı. Sihirbazın kendisi Windows'ta, ayrı bir
// uygulama kimliğiyle derlenip denendi (kurulu sürüm, güncelleme, yeniden kurma, eski sürüm uyarısı, ilk kurulum).
import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import pkg from '../package.json'

const nsh = fs.readFileSync(new URL('../build/installer.nsh', import.meta.url), 'utf8')

describe('kurulum sihirbazı', () => {
  it('her metin Türkçe (1055) ve İngilizce (1033) var', () => {
    const langs = new Map<string, Set<string>>()
    for (const m of nsh.matchAll(/LangString (\w+) (\d+) "/g)) {
      if (!langs.has(m[1])) langs.set(m[1], new Set())
      langs.get(m[1])!.add(m[2])
    }
    expect(langs.size).toBeGreaterThan(10)
    for (const [name, ids] of langs) expect([...ids].sort(), name).toEqual(['1033', '1055'])
  })

  it('metinlerde ve sayfalarda kullanılan $af… değişkenleri tanımlı', () => {
    const declared = new Set([...nsh.matchAll(/^\s*Var (af\w+)/gm)].map((m) => m[1]))
    const used = new Set([...nsh.matchAll(/\$(af[A-Z]\w*)/g)].map((m) => m[1]))
    for (const v of used) expect(declared.has(v), v).toBe(true)
  })

  it('güncellemede atlanan sayfa sayısı sihirbazın sayfa sırasıyla aynı', () => {
    // Karşılama → Lisans → Kurulum türü → Klasör → Seçenekler → Kurulum
    expect(pkg.build.nsis.license).toBeTruthy()
    expect(pkg.build.nsis.allowToChangeInstallationDirectory).toBe(true)
    expect((pkg.build.nsis as { perMachine?: boolean }).perMachine).toBeFalsy()
    expect(nsh).toContain('customPageAfterChangeDir')
    expect(nsh).toMatch(/SendMessage \$HWNDPARENT 0x408 5 ""/)
  })

  it('kurulu sürüm kaldırma kaydından okunur; sessiz ve otomatik güncelleme bu akışa girmez', () => {
    expect(nsh).toMatch(/ReadRegStr \$afOldVer HKCU "\$\{UNINSTALL_REGISTRY_KEY\}" DisplayVersion/)
    expect(nsh).toMatch(/\$\{ifNot\} \$\{isUpdated\}\s+\$\{andIfNot\} \$\{Silent\}/)
    expect(nsh).toMatch(/\$\{VersionCompare\} "\$\{VERSION\}" "\$afOldVer"/)
  })
})
