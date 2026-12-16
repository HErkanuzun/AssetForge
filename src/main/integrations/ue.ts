// SPDX-License-Identifier: AGPL-3.0-only
// Unreal Editor köprüsü: Python Remote Execution, yoksa Unreal MCP sunucusu.
// UE tarafında: Python Editor Script Plugin açık + Project Settings → Python → "Enable Remote Execution".
// Protokol: UDP multicast (239.0.0.1:6766) ile keşif, ardından UE bizim açtığımız TCP sunucusuna bağlanır.
import { randomUUID } from 'node:crypto'
import dgram from 'node:dgram'
import net from 'node:net'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import type { UeNode } from '../../shared/types'
import { getSettings } from '../settings'
import { L } from '../../shared/i18n'

const GROUP = '239.0.0.1'
const PORT = 6766
const BIND = '127.0.0.1'
const MAGIC = 'ue_py'

interface Msg {
  version: number
  magic: string
  type: string
  source: string
  dest?: string
  data?: Record<string, unknown>
}

const nodeId = randomUUID()

function openUdp(onMsg: (m: Msg) => void): Promise<dgram.Socket> {
  return new Promise((resolve, reject) => {
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true })
    sock.on('error', reject)
    sock.on('message', (buf) => {
      try {
        const m = JSON.parse(buf.toString('utf8')) as Msg
        if (m.magic === MAGIC && m.source !== nodeId && (!m.dest || m.dest === nodeId)) onMsg(m)
      } catch {
        /* yabancı paket */
      }
    })
    sock.bind(PORT, () => {
      try {
        sock.setMulticastInterface(BIND)
        sock.addMembership(GROUP, BIND)
        sock.setMulticastLoopback(true)
        sock.setMulticastTTL(0)
      } catch (e) {
        return reject(e)
      }
      resolve(sock)
    })
  })
}

function send(sock: dgram.Socket, m: Omit<Msg, 'version' | 'magic' | 'source'>): void {
  const payload = Buffer.from(JSON.stringify({ version: 1, magic: MAGIC, source: nodeId, ...m }))
  sock.send(payload, PORT, GROUP)
}

export async function discoverUe(timeoutMs = 1500): Promise<UeNode[]> {
  const found = new Map<string, UeNode>()
  const sock = await openUdp((m) => {
    if (m.type !== 'pong') return
    const d = m.data ?? {}
    found.set(m.source, {
      nodeId: m.source,
      projectName: String(d.project_name ?? ''),
      engineVersion: String(d.engine_version ?? ''),
      machine: String(d.machine ?? '')
    })
  })
  try {
    send(sock, { type: 'ping' })
    await new Promise((r) => setTimeout(r, timeoutMs / 2))
    send(sock, { type: 'ping' })
    await new Promise((r) => setTimeout(r, timeoutMs / 2))
  } finally {
    sock.close()
  }
  return [...found.values()]
}

export interface UeExecResult {
  success: boolean
  result: string
  output: string
}

/**
 * Komutların gideceği Unreal projesi (FApp::GetProjectName, ör. "KirilmaProto"). Birden çok editör açıkken yanlış
 * projeye asset / Blueprint kurulmasın diye: FORGE_UE_PROJECT (testler) ya da Ayarlar → Unreal Engine → Hedef proje.
 * Boş = ilk bulunan editör.
 */
export function ueTargetProject(): string {
  return (process.env.FORGE_UE_PROJECT ?? getSettings().ueProject ?? '').trim()
}

/** Hedef proje adıyla eşleşen editör (büyük / küçük harf fark etmez); hedef yoksa ilki */
export function pickUeNode(nodes: UeNode[], want = ueTargetProject()): UeNode | undefined {
  if (!want) return nodes[0]
  const w = want.toLowerCase()
  return nodes.find((n) => n.projectName.toLowerCase() === w)
}

function notTarget(want: string, open: string[]): Error {
  return new Error(
    L(
      `Açık Unreal editörlerinden hiçbiri “${want}” projesi değil (açık: ${open.join(', ') || 'yok'}). Ayarlar → Unreal Engine → Hedef proje.`,
      `None of the open Unreal editors is the “${want}” project (open: ${open.join(', ') || 'none'}). Settings → Unreal Engine → Target project.`,
      `打开的 Unreal 编辑器中没有“${want}”项目（已打开：${open.join(', ') || '无'}）。请检查“设置 → Unreal Engine → 目标 Unreal 项目”。`
    )
  )
}

/** Python kodunu açık Unreal Editor'de çalıştırır. */
export async function execInUe(code: string, target?: string, timeoutMs = 10 * 60 * 1000): Promise<UeExecResult> {
  const nodes = await discoverUe()
  const ue = target ? nodes.find((n) => n.nodeId === target) : pickUeNode(nodes)
  if (!ue && !target && nodes.length && ueTargetProject())
    throw notTarget(
      ueTargetProject(),
      nodes.map((n) => n.projectName)
    )
  if (!ue)
    throw new Error(
      L(
        'Açık bir Unreal Editor bulunamadı (Python Remote Execution açık mı?)',
        'No open Unreal Editor found (is Python Remote Execution enabled?)',
        '未找到打开的 Unreal 编辑器（是否已启用 Python 远程执行？）'
      )
    )

  const server = net.createServer()
  await new Promise<void>((r) => server.listen(0, BIND, () => r()))
  const port = (server.address() as net.AddressInfo).port
  const sock = await openUdp(() => {})

  try {
    const conn = await new Promise<net.Socket>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(L('Unreal komut bağlantısı açmadı', 'Unreal did not open a command connection', 'Unreal 未能建立命令连接'))), 8000)
      server.once('connection', (c) => {
        clearTimeout(t)
        resolve(c)
      })
      send(sock, { type: 'open_connection', dest: ue.nodeId, data: { command_ip: BIND, command_port: port } })
    })

    const result = await new Promise<UeExecResult>((resolve, reject) => {
      let buf = ''
      const t = setTimeout(() => reject(new Error(L('Unreal komutu zaman aşımına uğradı', 'The Unreal command timed out', 'Unreal 命令超时'))), timeoutMs)
      conn.on('data', (d) => {
        buf += d.toString('utf8')
        try {
          const m = JSON.parse(buf) as Msg
          if (m.type !== 'command_result') return
          clearTimeout(t)
          const data = (m.data ?? {}) as { success?: boolean; result?: string; output?: { type: string; output: string }[] }
          resolve({
            success: !!data.success,
            result: String(data.result ?? ''),
            output: (data.output ?? []).map((o) => o.output).join('\n')
          })
        } catch {
          /* mesaj henüz tamamlanmadı */
        }
      })
      conn.on('error', reject)
      const msg: Msg = {
        version: 1,
        magic: MAGIC,
        type: 'command',
        source: nodeId,
        dest: ue.nodeId,
        // Remote Execution da ExecuteFile kipinde: aynı ".py" ve paylaşılan __main__ sorunları
        data: { command: mcpSafeCode(code), unattended: true, exec_mode: 'ExecuteFile' }
      }
      conn.write(JSON.stringify(msg))
    })
    conn.destroy()
    return result
  } finally {
    send(sock, { type: 'close_connection', dest: ue.nodeId })
    sock.close()
    server.close()
  }
}

// ---------------------------------------------------------------------------
// Yedek yol: Unreal'ın MCP sunucusu (Project Settings → Unreal MCP). Remote Execution
// kapalıysa Python, adında "python" geçen bir araç seti aracıyla (ör. ExecutePython) çalıştırılır.

interface McpConn {
  url: string
  client: Client
  /** 5.9+: describe_toolset yerine describe_toolsets, Python çıktısı print yerine son ifadeden döner */
  v59: boolean
  python?: PythonTool | null
  /** MCP sunucusunun bağlı olduğu editörün projesi (hedef proje denetimi için, bir kez sorulur) */
  project?: string
  /** Araç seti açıklamaları (araç arama için) */
  described?: Toolset[]
}

/** block: kod düz metin değil, 5.9'un { content, language } nesnesi olarak verilir */
interface PythonTool {
  toolset: string
  tool: string
  arg: string
  block?: boolean
}

interface Toolset {
  name: string
  text: string
  /** 5.9+: araçların kısa adları */
  tools?: string[]
}

let mcpConn: McpConn | null = null

async function ueMcp(): Promise<McpConn> {
  const url = getSettings().ueMcpUrl
  if (!url)
    throw new Error(L('Unreal MCP adresi ayarlı değil (Ayarlar → Unreal Engine)', 'The Unreal MCP address is not set (Settings → Unreal Engine)', '尚未设置 Unreal MCP 地址（设置 → Unreal Engine）。'))
  // Editör kapanıp açıldıysa eski oturum geçersizdir: yanıt yoksa yeniden bağlan
  if (
    mcpConn &&
    mcpConn.url === url &&
    (await mcpConn.client.ping({ timeout: 5000 }).then(
      () => true,
      () => false
    ))
  )
    return mcpConn
  await mcpConn?.client.close().catch(() => undefined)
  mcpConn = null
  const client = new Client({ name: 'assetforge', version: '0.5.0' })
  const timer = new Promise<never>((_, rej) => setTimeout(() => rej(new Error(L('Unreal MCP sunucusu yanıt vermedi', 'The Unreal MCP server did not respond', 'Unreal MCP 服务器没有响应'))), 5000))
  await Promise.race([client.connect(new StreamableHTTPClientTransport(new URL(url))), timer])
  const tools = (await client.listTools(undefined, { timeout: 15_000 })).tools.map((t) => t.name)
  mcpConn = { url, client, v59: tools.includes('describe_toolsets') }
  return mcpConn
}

function mcpText(r: unknown): { text: string; isError: boolean } {
  const res = r as { content?: { type: string; text?: string }[]; isError?: boolean }
  return { text: (res.content ?? []).map((c) => c.text ?? '').join('\n'), isError: !!res.isError }
}

/** Unreal MCP araç seti aracını çağırır (call_tool meta-aracı). JSON dönerse çözülmüş hali döner. */
export async function ueTool(toolset: string, tool: string, args: Record<string, unknown>, timeoutMs = 10 * 60 * 1000): Promise<unknown> {
  const c = await ueMcp()
  // Hedef proje ayarlıysa MCP'nin bağlı olduğu editör de o olmalı (Python Remote Execution ile hedefe giderken araç
  // çağrısı başka bir projeyi değiştirmesin). Python aracı yoksa proje sorulamaz; eski davranış sürer.
  const want = ueTargetProject()
  if (want) {
    const py = await mcpPythonTool(c).catch(() => null)
    const project = py ? await mcpProject(c, py) : ''
    if (py && project.toLowerCase() !== want.toLowerCase()) throw notTarget(want, [project ? `${project} (MCP)` : 'MCP'])
  }
  return callMcpTool(c, toolset, tool, args, timeoutMs)
}

async function callMcpTool(c: McpConn, toolset: string, tool: string, args: Record<string, unknown>, timeoutMs: number): Promise<unknown> {
  let r: unknown
  try {
    r = await c.client.callTool({ name: 'call_tool', arguments: { toolset_name: toolset, tool_name: tool, arguments: args } }, undefined, { timeout: timeoutMs })
  } catch (e) {
    mcpConn = null // editör yeniden başlamış olabilir; bir sonraki çağrı yeniden bağlansın
    throw e
  }
  const { text, isError } = mcpText(r)
  if (isError) throw new Error(`${tool}: ${text.slice(0, 600)}`)
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

/** list_toolsets çıktısından araç seti adlarını ("- Ad: açıklama") çıkarır */
export function parseToolsets(text: string): { name: string; desc: string }[] {
  return text
    .split('\n')
    .map((l) => /^- ([\w.]+):\s*(.*)$/.exec(l.trim()))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => ({ name: m[1], desc: m[2] }))
}

/** describe_toolset çıktısında Python çalıştıran aracı ve kod parametresinin adını bulur */
export function findPythonTool(describe: string): { tool: string; arg: string } | null {
  const m = /\b((?:Execute|Run|Exec)_?Python(?:Code|Script)?|(?:execute|run|exec)_python(?:_code|_script)?)\b/i.exec(describe)
  if (!m) return null
  const after = describe.slice(m.index, m.index + 1500)
  const arg = /["'`]?(code|python_code|script|command|source)["'`]?\s*[:(]/.exec(after)?.[1] ?? 'code'
  return { tool: m[1], arg }
}

/** describe_toolsets (5.9+) çıktısı: { toolsets: { "<Ad>": { tools: [{ name: "<Ad>.<Araç>", description, inputSchema }] } } } */
export function parseToolsets59(text: string): Toolset[] {
  const d = JSON.parse(text) as { toolsets?: Record<string, { tools?: { name: string }[] }> }
  return Object.entries(d.toolsets ?? {}).map(([name, s]) => ({ name, text: JSON.stringify(s), tools: (s.tools ?? []).map((t) => t.name.split('.').pop() ?? t.name) }))
}

/** 5.9+ Python aracı: execute_python, script: { content, language } */
export function findPythonTool59(sets: Toolset[]): PythonTool | null {
  for (const s of sets) {
    const tool = s.tools?.find((t) => /^(execute|run|exec)_?python(_?(code|script))?$/i.test(t))
    if (!tool) continue
    const def = (JSON.parse(s.text) as { tools: { name: string; inputSchema?: { properties?: Record<string, { type?: string }> } }[] }).tools.find((t) => t.name.split('.').pop() === tool)
    const [arg, schema] = Object.entries(def?.inputSchema?.properties ?? {}).find(([k]) => /^(script|code|python_code|command|source)$/.test(k)) ?? ['script', { type: 'object' }]
    return { toolset: s.name, tool, arg, block: schema.type === 'object' }
  }
  return null
}

/** Tüm araç setlerinin açıklamalarını bir kez okur (Python/editör/araç geçenler önce) */
async function describeAll(c: McpConn, stopWhen?: (text: string) => boolean): Promise<Toolset[]> {
  if (c.described) return c.described
  const list = mcpText(await c.client.callTool({ name: 'list_toolsets', arguments: {} })).text
  if (c.v59) {
    const names = parseToolsets(list).map((s) => s.name)
    const r = mcpText(await c.client.callTool({ name: 'describe_toolsets', arguments: { toolset_names: names, include_schemas: true } }, undefined, { timeout: 60_000 }))
    if (r.isError) throw new Error(`describe_toolsets: ${r.text.slice(0, 600)}`)
    return (c.described = parseToolsets59(r.text))
  }
  const rank = (s: { name: string; desc: string }) => (/python|script|vehicle|editor/i.test(`${s.name} ${s.desc}`) ? 0 : 1)
  const out: { name: string; text: string }[] = []
  for (const s of parseToolsets(list).sort((a, b) => rank(a) - rank(b))) {
    const text = mcpText(await c.client.callTool({ name: 'describe_toolset', arguments: { toolset_name: s.name } })).text
    out.push({ name: s.name, text })
    if (stopWhen?.(text)) return out // erken bulundu; tam liste değil, önbelleğe alma
  }
  c.described = out
  return out
}

async function mcpPythonTool(c: McpConn): Promise<NonNullable<McpConn['python']>> {
  if (c.python) return c.python
  if (c.v59) {
    const f = findPythonTool59(await describeAll(c))
    if (f) return (c.python = f)
  } else
    for (const d of await describeAll(c, (t) => !!findPythonTool(t))) {
      const f = findPythonTool(d.text)
      if (f) return (c.python = { toolset: d.name, ...f })
    }
  c.python = null
  throw new Error(
    L(
      'Unreal MCP sunucusunda Python çalıştıran bir araç yok (ör. ExecutePython)',
      'The Unreal MCP server has no tool that runs Python (e.g. ExecutePython)',
      'Unreal MCP 服务器没有可执行 Python 的工具（例如 ExecutePython）'
    )
  )
}

/** Adı verilen aracı (ör. CreateVehiclePhysicsAsset) içeren araç setini bulur; yoksa null */
export async function ueFindToolset(tool: string): Promise<string | null> {
  const c = await ueMcp()
  const re = new RegExp(`\\b${tool}\\b`)
  for (const d of await describeAll(c)) if (d.tools ? d.tools.includes(tool) : re.test(d.text)) return d.name
  return null
}

/**
 * MCP araçlarının çoğu kodu Unreal'ın ExecuteFile kipinde çalıştırır; bu kip komutta ilk ".py" geçen yere kadarını
 * dosya yolu sanar (ör. yorumda "ue_import.py" geçen betik "Could not load Python file" hatası verir). Kod base64
 * ile sarılır: base64 alfabesinde nokta olmadığından komutta ".py" geçemez.
 */
export function mcpSafeCode(code: string): string {
  const b64 = Buffer.from(code, 'utf8').toString('base64')
  // Kendi ad alanında çalışır ve sonunda boşaltılır: aksi halde betiğin genel değişkenleri (bp, mesh, …) her çağrıda
  // paylaşılan __main__'de kalır, Unreal nesneleri GC'ye takılır ve asset'ler "in use" diye silinemez / adlandırılamaz.
  return [
    'import base64 as _af_b64',
    '_af_ns = {"__name__": "__assetforge__", "__builtins__": __builtins__}',
    'try:',
    `    exec(compile(_af_b64.b64decode("${b64}").decode("utf-8"), "<assetforge>", "exec"), _af_ns)`,
    'finally:',
    '    _af_ns.clear()',
    '    del _af_ns'
  ].join('\n')
}

/**
 * 5.9+: print çıktısı araca dönmez (yalnız Output Log), betiğin son ifadesi döner. Betiğin kendi ad alanındaki print bir
 * listeye yazar, liste son ifade olarak döner. Kod düz gider: Unreal onu çalıştırmadan önce denetler (import'lar yalnız
 * en üstte, time.sleep yok) ve hatada satır numarası verir.
 */
export function mcpReturnCode(code: string): string {
  return ['_af_out = []', 'def print(*a, sep=" ", end="\\n", **_):', '    _af_out.append(sep.join(str(x) for x in a) + end)', '', code, '', '"".join(_af_out)'].join('\n')
}

/**
 * Unreal'ın MCP aracı betiği bir geri alma adımına sarar. Ctrl+Z o zaman yalnız aktörleri değil, diske kaydedilmiş yeni
 * mesh'lerin içeriğini de bellekte boşaltır ve mesh açılınca editör çöker (StaticMeshDescriptionBulkData). Adım, Remote
 * Execution'daki gibi, hiç kaydedilmez; yapılanlar geri alınmaz, yalnız kayıt bırakılır.
 */
const NO_UNDO = 'import unreal as _af_ue\n_af_ue.SystemLibrary.cancel_transaction(0)\n'

function pythonArgs(py: PythonTool, raw: string): Record<string, unknown> {
  const code = NO_UNDO + raw
  return py.block ? { [py.arg]: { content: mcpReturnCode(code), language: 'Python' } } : { [py.arg]: mcpSafeCode(code) }
}

/** MCP sunucusunun editöründeki proje adı (bağlantı başına bir kez) */
async function mcpProject(c: McpConn, py: NonNullable<McpConn['python']>): Promise<string> {
  if (c.project !== undefined) return c.project
  const r = await callMcpTool(c, py.toolset, py.tool, pythonArgs(py, 'import unreal\nprint("AF_PROJECT=" + unreal.SystemLibrary.get_game_name())'), 60_000)
  const text = typeof r === 'string' ? r : JSON.stringify(r)
  c.project = /AF_PROJECT=([^\s"\\]+)/.exec(text)?.[1] ?? ''
  return c.project
}

/** Python'u Unreal MCP üzerinden çalıştırır; print çıktısı output'a gelir */
export async function execInUeMcp(code: string, timeoutMs = 10 * 60 * 1000): Promise<UeExecResult> {
  const c = await ueMcp()
  const py = await mcpPythonTool(c)
  const want = ueTargetProject()
  if (want) {
    const project = await mcpProject(c, py)
    if (project.toLowerCase() !== want.toLowerCase()) throw notTarget(want, [project ? `${project} (MCP)` : 'MCP'])
  }
  try {
    const r = await callMcpTool(c, py.toolset, py.tool, pythonArgs(py, code), timeoutMs)
    const out = typeof r === 'string' ? r : String((r as { returnValue?: unknown }).returnValue ?? JSON.stringify(r))
    return { success: !/^Traceback|\nTraceback \(most recent/m.test(out), result: '', output: out.replace(/\r\n?/g, '\n').replace(/\n\n/g, '\n') }
  } catch (e) {
    return { success: false, result: (e as Error).message, output: '' }
  }
}

/** Önce Remote Execution, bulunamazsa Unreal MCP. Hedef proje ayarlıysa yalnız o projenin editörü kullanılır. */
export async function runInUe(code: string, timeoutMs = 10 * 60 * 1000): Promise<UeExecResult & { via: 'remote' | 'mcp' }> {
  const nodes = await discoverUe().catch(() => [])
  const node = pickUeNode(nodes)
  if (node) return { ...(await execInUe(code, node.nodeId, timeoutMs)), via: 'remote' }
  // Başka projelerin editörleri açık: MCP de muhtemelen onlardan birine bağlı, yine de proje adı denetlenir
  const want = ueTargetProject()
  let connected = false
  try {
    await ueMcp()
    connected = true
    return { ...(await execInUeMcp(code, timeoutMs)), via: 'mcp' }
  } catch (e) {
    // Editör yanıt verdiyse "açık değil" demek yanıltır: asıl nedeni söyle
    if (connected)
      throw new Error(
        L(
          `Unreal açık, ama komut çalıştırılamadı: ${(e as Error).message}`,
          `Unreal is open, but the command could not run: ${(e as Error).message}`,
          `Unreal 已打开，但命令无法执行：${(e as Error).message}`
        ),
        { cause: e }
      )
    if (want && nodes.length)
      throw notTarget(
        want,
        nodes.map((n) => n.projectName)
      )
    throw new Error(
      L(
        `Açık bir Unreal Editor bulunamadı: Remote Execution yanıt vermedi, MCP: ${(e as Error).message}`,
        `No open Unreal Editor found: Remote Execution did not respond, MCP: ${(e as Error).message}`,
        `未找到打开的 Unreal 编辑器：远程执行未响应，MCP：${(e as Error).message}`
      ),
      { cause: e }
    )
  }
}

/** Python: klasörlerin doğrudan içindeki kirli paketleri kaydeder, kaydedilenleri FORGE_RESULT ile yazar */
export function saveDirtyInPy(folders: string[]): string {
  return [
    'import json, unreal',
    `F = set(${JSON.stringify(folders.map((f) => f.replace(/\/+$/, '')))})`,
    'out = []',
    'for p in unreal.EditorLoadingAndSavingUtils.get_dirty_content_packages():',
    '    n = str(p.get_name())',
    '    if n.rsplit("/", 1)[0] in F and unreal.EditorAssetLibrary.save_asset(n, only_if_is_dirty=True):',
    '        out.append(n)',
    'print("FORGE_RESULT " + json.dumps(out))'
  ].join('\n')
}

/** İçe aktarmadan kısa süre sonra hedef klasörlerde kirli kalanları kaydeder (Interchange bazı asset'leri sonradan bitirir) */
export async function saveDirtyIn(folders: string[], delayMs = 1500): Promise<string[]> {
  if (!folders.length) return []
  await new Promise((r) => setTimeout(r, delayMs))
  const r = await runInUe(saveDirtyInPy(folders), 60_000)
  const line = r.output.split('\n').find((l) => l.startsWith('FORGE_RESULT '))
  return line ? (JSON.parse(line.slice(13)) as string[]) : []
}

/** Unreal'a herhangi bir yoldan ulaşılabiliyor mu (ayarlar ekranı için) */
export async function ueStatus(): Promise<{ remote: UeNode[]; mcp: boolean; python: string }> {
  const remote = await discoverUe(1200).catch(() => [])
  try {
    const c = await ueMcp()
    const py = await mcpPythonTool(c).catch(() => null)
    return { remote, mcp: true, python: py ? `${py.toolset}.${py.tool}` : '' }
  } catch {
    return { remote, mcp: false, python: '' }
  }
}
