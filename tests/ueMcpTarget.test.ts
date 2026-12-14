// SPDX-License-Identifier: AGPL-3.0-only
// Unreal MCP araç çağrıları hedef projeyi denetler: MCP başka bir projenin editörüne bağlıysa araç çağrılmaz.
import { afterAll, describe, expect, it, vi } from 'vitest'

const mcp = vi.hoisted(() => ({ project: 'OtherGame', calls: [] as string[] }))

vi.mock('@modelcontextprotocol/sdk/client/index.js', () => ({
  Client: class {
    async connect(): Promise<void> {}
    async close(): Promise<void> {}
    async ping(): Promise<void> {}
    async listTools() {
      return { tools: [{ name: 'call_tool' }, { name: 'describe_toolset' }, { name: 'list_toolsets' }] }
    }
    async callTool(req: { name: string; arguments: Record<string, unknown> }) {
      const text = (t: string) => ({ content: [{ type: 'text', text: t }] })
      if (req.name === 'list_toolsets') return text('- PythonToolset: editor python\n- NiagaraToolset_System: niagara systems')
      if (req.name === 'describe_toolset') return text(req.arguments.toolset_name === 'PythonToolset' ? 'ExecutePythonCode(code: string): runs python' : 'AddEmitter(System, Emitter)')
      const tool = String(req.arguments.tool_name)
      mcp.calls.push(tool)
      if (tool === 'ExecutePythonCode') return text(`AF_PROJECT=${mcp.project}`)
      return text('{"ok":true}')
    }
  }
}))
vi.mock('@modelcontextprotocol/sdk/client/streamableHttp.js', () => ({
  StreamableHTTPClientTransport: class {
    readonly mock = true
  }
}))

const { setSettings } = await import('../src/main/settings')
const { ueTool } = await import('../src/main/integrations/ue')

afterAll(() => {
  delete process.env.FORGE_UE_PROJECT
})

describe('ueTool hedef proje denetimi', () => {
  it('MCP başka projedeyse araç çağrılmaz', async () => {
    setSettings({ ueMcpUrl: 'http://127.0.0.1:9/mcp' })
    process.env.FORGE_UE_PROJECT = 'MyGame'
    await expect(ueTool('NiagaraToolset_System', 'AddEmitter', {})).rejects.toThrow(/MyGame/)
    expect(mcp.calls).toEqual(['ExecutePythonCode'])
  })

  it('hedef aynıysa (büyük / küçük harf fark etmez) ya da hedef yoksa çağrılır; proje bir kez sorulur', async () => {
    process.env.FORGE_UE_PROJECT = 'othergame'
    expect(await ueTool('NiagaraToolset_System', 'AddEmitter', {})).toEqual({ ok: true })
    delete process.env.FORGE_UE_PROJECT
    expect(await ueTool('NiagaraToolset_System', 'AddEmitter', {})).toEqual({ ok: true })
    expect(mcp.calls).toEqual(['ExecutePythonCode', 'AddEmitter', 'AddEmitter'])
  })
})
