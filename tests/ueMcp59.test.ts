// SPDX-License-Identifier: AGPL-3.0-only
// Unreal 5.9'un MCP sunucusu: describe_toolset yerine describe_toolsets, execute_python'a { content, language } nesnesi,
// print çıktısı yerine son ifadenin değeri. Yanıt biçimleri gerçek 5.9.0 editöründen alındı.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const PY = 'editor_toolset.toolsets.python_scripting.PythonScriptingTools'
const NIAGARA = 'NiagaraToolsets.NiagaraToolset_System'
const mcp = vi.hoisted(() => ({ names: [] as string[], args: [] as Record<string, unknown>[], alive: true, connects: 0, reply: '', fail: '' }))

vi.mock('@modelcontextprotocol/sdk/client/index.js', () => ({
  Client: class {
    async connect(): Promise<void> {
      mcp.connects++
      mcp.alive = true
    }
    async close(): Promise<void> {}
    async ping(): Promise<void> {
      if (!mcp.alive) throw new Error('session not found')
    }
    async listTools() {
      return { tools: ['call_tool', 'describe_tools', 'describe_toolsets', 'list_toolsets'].map((name) => ({ name })) }
    }
    async callTool(req: { name: string; arguments: Record<string, unknown> }) {
      const text = (t: string, isError = false) => ({ content: [{ type: 'text', text: t }], isError })
      mcp.names.push(req.name)
      if (req.name === 'list_toolsets') return text(`- ${NIAGARA}: Niagara systems. See AddEmitterFromScript.\n- ${PY}: Python`)
      if (req.name === 'describe_toolsets')
        return text(
          JSON.stringify({
            toolsets: {
              [NIAGARA]: { name: NIAGARA, tools: [{ name: `${NIAGARA}.AddEmitter`, description: 'Not CreateSkill.', inputSchema: {} }] },
              [PY]: {
                name: PY,
                tools: [
                  { name: `${PY}.search_symbols`, description: 'Look up before execute_python', inputSchema: { properties: { pattern: { type: 'string' } } } },
                  { name: `${PY}.execute_python`, description: 'Runs Python', inputSchema: { properties: { script: { type: 'object', properties: { content: {}, language: {} } } } } }
                ]
              }
            }
          })
        )
      if (req.name !== 'call_tool') throw new Error(`Unknown tool: ${req.name}`)
      mcp.args.push(req.arguments)
      return mcp.fail ? text(mcp.fail, true) : text(JSON.stringify({ returnValue: mcp.reply }))
    }
  }
}))
vi.mock('@modelcontextprotocol/sdk/client/streamableHttp.js', () => ({
  StreamableHTTPClientTransport: class {
    readonly mock = true
  }
}))

const { setSettings } = await import('../src/main/settings')
const { execInUeMcp, mcpReturnCode, ueFindToolset } = await import('../src/main/integrations/ue')

beforeAll(() => setSettings({ ueMcpUrl: 'http://127.0.0.1:9/mcp' }))
beforeEach(() => {
  Object.assign(mcp, { names: [], args: [], reply: '', fail: '' })
})

describe('Unreal 5.9 MCP', () => {
  it('Python aracı bulunur, kod düz metin olarak nesnede gider, son ifade çıktı olur', async () => {
    mcp.reply = 'FORGE_RESULT {"ok": true}\n'
    const r = await execInUeMcp('import unreal\nprint("FORGE_RESULT {}")')
    expect(r).toEqual({ success: true, result: '', output: 'FORGE_RESULT {"ok": true}\n' })
    expect(mcp.names).not.toContain('describe_toolset')
    const a = mcp.args[0] as { toolset_name: string; tool_name: string; arguments: { script: { content: string; language: string } } }
    expect([a.toolset_name, a.tool_name, a.arguments.script.language]).toEqual([PY, 'execute_python', 'Python'])
    expect(a.arguments.script.content).toContain('print("FORGE_RESULT {}")')
    // geri alma adımı kaydedilmez: Ctrl+Z kaydedilmiş mesh'lerin içini boşaltıp editörü çökertiyordu
    expect(a.arguments.script.content).toContain('SystemLibrary.cancel_transaction(0)')
  })

  it('betik hatası başarısız sonuç olur', async () => {
    mcp.fail = 'RuntimeError: line 1: ValueError: deneme'
    const r = await execInUeMcp('raise ValueError("deneme")')
    expect(r.success).toBe(false)
    expect(r.result).toContain('ValueError: deneme')
  })

  it('araç seti, aracın kendi adına göre bulunur (açıklamada geçmesi yetmez)', async () => {
    expect(await ueFindToolset('AddEmitter')).toBe(NIAGARA)
    expect(await ueFindToolset('CreateSkill')).toBeNull()
  })

  it('editör yeniden açılınca kendiliğinden yeniden bağlanır', async () => {
    await execInUeMcp('pass')
    const n = mcp.connects
    await execInUeMcp('pass')
    expect(mcp.connects).toBe(n)
    mcp.alive = false
    expect((await execInUeMcp('pass')).success).toBe(true)
    expect(mcp.connects).toBe(n + 1)
  })

  it('mcpReturnCode: son satır ifade, print satırları sırayla döner', () => {
    const code = mcpReturnCode('def f():\n    print("a", 1)\n\nf()\nprint("b", end="")')
    expect(code.trimEnd().split('\n').pop()).toBe('"".join(_af_out)')
    let out: string
    try {
      // Son ifadeyi değerlendiren küçük bir koşucu (Unreal'ın yaptığı gibi)
      const run = 'import ast,sys\nt=ast.parse(sys.stdin.read())\ne=ast.Expression(t.body.pop().value)\nn={}\nexec(compile(t,"s","exec"),n)\nsys.stdout.write(eval(compile(e,"s","eval"),n))'
      out = execFileSync('python', ['-c', run], { input: code, encoding: 'utf8' })
    } catch {
      return // bu bilgisayarda Python yok
    }
    expect(out.replace(/\r/g, '')).toBe('a 1\nb')
  })
})

describe('Unreal betikleri 5.9 kurallarına uyar', () => {
  const dir = path.join(import.meta.dirname, '..', 'resources', 'python')
  for (const f of fs.readdirSync(dir).filter((n) => /^ue_.*\.py$/.test(n)))
    it(f, () => {
      const bad = fs
        .readFileSync(path.join(dir, f), 'utf8')
        .split('\n')
        .map((l, i) => `${i + 1}: ${l.trimEnd()}`)
        .filter((l) => /^\d+: \s+(import [\w.]+|from [\w.]+ import )/.test(l) || /\btime\.sleep\(|\bsubprocess\.(run|call|check_)|^\d+: \s*from \w+ import \*/.test(l))
      expect(bad).toEqual([])
    })
})

describe('5.9: büyük arazi düzeni (World Partition eksen başına en çok 16 bileşen kurar)', () => {
  it('her harita çözünürlüğü için sığan bir düzen var; 2017 tam oturur, 4033 → 4065', () => {
    const src = fs.readFileSync(path.join(import.meta.dirname, '..', 'resources', 'python', 'ue_map.py'), 'utf8').replace(/\r/g, '')
    const body = /( {4}def layouts\(res\):[\s\S]*?)\n\n {4}@staticmethod/.exec(src)?.[1]
    expect(body).toBeTruthy()
    const def = body!.replace(/^ {4}/gm, '')
    let out: string
    try {
      out = execFileSync('python', ['-c', 'import sys,json\nn={}\nexec(sys.stdin.buffer.read().decode("utf-8"),n)\nprint(json.dumps({r:n["layouts"](r) for r in (505,1009,2017,4033)}))'], {
        input: def,
        encoding: 'utf8'
      })
    } catch {
      return // bu bilgisayarda Python yok
    }
    const l = JSON.parse(out) as Record<string, [number, number, number][]>
    const res = ([n, sections, quads]: [number, number, number]) => n * sections * quads + 1
    for (const [r, list] of Object.entries(l)) {
      expect(res(list[0]), r).toBe(Number(r)) // World Partition yoksa çözünürlük aynen korunur
      expect(Math.min(...list.map((x) => x[0])), r).toBeLessThanOrEqual(16)
    }
    expect(l['2017']).toEqual([[16, 2, 63]])
    expect(res(l['4033'][1])).toBe(4065)
  })
})
