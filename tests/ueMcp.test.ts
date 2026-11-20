// SPDX-License-Identifier: AGPL-3.0-only
// Unreal MCP: ExecuteFile kipi komuttaki ilk ".py"ye kadarını dosya yolu sanır; kod base64 ile sarılmalı
import { describe, expect, it } from 'vitest'
import { mcpSafeCode } from '../src/main/integrations/ue'

describe('MCP Python sarmalayıcı', () => {
  it('".py" geçen betik güvenli komuta dönüşür ve aynen çözülür', () => {
    const code = '# ue_import.py — örnek\nimport unreal\nprint("çalıştı: x.py")\n'
    const wrapped = mcpSafeCode(code)
    expect(wrapped).not.toContain('.py')
    expect(wrapped.split('\n')).toHaveLength(2)
    const b64 = /b64decode\("([A-Za-z0-9+/=]+)"\)/.exec(wrapped)![1]
    expect(Buffer.from(b64, 'base64').toString('utf8')).toBe(code)
  })
})
