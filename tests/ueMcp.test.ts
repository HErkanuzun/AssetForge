// SPDX-License-Identifier: AGPL-3.0-only
// Unreal Python sarmalayıcı: ExecuteFile kipi komuttaki ilk ".py"ye kadarını dosya yolu sanır (base64 ile sarılır);
// betik kendi ad alanında çalışır ve sonunda boşaltılır (paylaşılan __main__'de Unreal nesnesi kalmasın).
import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { mcpSafeCode } from '../src/main/integrations/ue'

function python(): string | null {
  for (const p of ['python', 'python3']) {
    try {
      execFileSync(p, ['-c', 'pass'], { stdio: 'ignore' })
      return p
    } catch {
      // sonraki
    }
  }
  return null
}

describe('Unreal Python sarmalayıcı', () => {
  it('".py" geçen betik güvenli komuta dönüşür ve aynen çözülür', () => {
    const code = '# ue_import.py — örnek\nimport unreal\nprint("çalıştı: x.py")\n'
    const wrapped = mcpSafeCode(code)
    expect(wrapped).not.toContain('.py')
    const b64 = /b64decode\("([A-Za-z0-9+/=]+)"\)/.exec(wrapped)![1]
    expect(Buffer.from(b64, 'base64').toString('utf8')).toBe(code)
  })

  const py = python()
  it.skipIf(!py)('betik değişkenleri ana ad alanına sızmaz; hata yayılır ve ad alanı yine boşalır', () => {
    // Unreal'ın ExecuteFile'ı gibi: iki komut aynı __main__ içinde arka arkaya
    const first = mcpSafeCode('bp = object()\ndef f():\n    return bp\nprint("ic", f() is bp)\n')
    const second = mcpSafeCode('raise RuntimeError("bilerek")\n')
    const probe = [
      'g = {"__name__": "__main__", "__builtins__": __builtins__}',
      `exec(${JSON.stringify(first)}, g)`,
      'try:',
      `    exec(${JSON.stringify(second)}, g)`,
      'except RuntimeError as e:',
      '    print("hata", e)',
      'print("sizan", sorted(k for k in g if not k.startswith("__") and k != "_af_b64"))'
    ].join('\n')
    const out = execFileSync(py!, ['-c', probe], { encoding: 'utf8' })
    expect(out).toContain('ic True')
    expect(out).toContain('hata bilerek')
    expect(out).toContain('sizan []')
  })
})
