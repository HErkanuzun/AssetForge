// SPDX-License-Identifier: AGPL-3.0-only
// Canlı Unreal testleri için ortak oturum: geçici projeyi kurar, editörü açar ve Remote Execution'da görünmesini bekler,
// Python çalıştırır, sonunda editörü kapatıp klasörü siler. Editör yalnız kendi proje adıyla hedeflenir
// (FORGE_UE_PROJECT); MCP gerekiyorsa editör kendi portunda açılır, kullanıcının editörüyle çakışmaz.
import type { ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { discoverUe, runInUe } from '../../src/main/integrations/ue'
import { setSettings } from '../../src/main/settings'
import { editorLog, launchEditor, logReader, writeTempProject, type TempProjectOptions } from './ueTemp'

export const MIN = 60_000
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Python çalıştırır, "<tag> {json}" satırını çözer */
export async function py<T = Record<string, unknown>>(code: string, tag = 'OUT', timeoutMs = 2 * MIN): Promise<T> {
  const r = await runInUe(code, timeoutMs)
  const line = r.output.split('\n').find((l) => l.startsWith(`${tag} `))
  if (!line) throw new Error(r.result || r.output.slice(-800) || `${tag} satırı yok`)
  return JSON.parse(line.slice(tag.length + 1)) as T
}

/** waitFor içinde atılırsa beklemeyi hemen bitirir (ör. süreç kapandı) */
export class StopWait extends Error {}

export async function waitFor<T>(what: string, timeoutMs: number, fn: () => Promise<T | null | undefined | false>, stepMs = 1000): Promise<T> {
  const until = Date.now() + timeoutMs
  let last: unknown = null
  while (Date.now() < until) {
    try {
      const v = await fn()
      if (v) return v
    } catch (e) {
      if (e instanceof StopWait) throw new Error(`${what}: ${e.message}`, { cause: e })
      last = e
    }
    await sleep(stepMs)
  }
  throw new Error(`${what}: zaman aşımı${last ? ` (${(last as Error).message})` : ''}`)
}

export interface UeSession {
  name: string
  tmp: string
  uproject: string
  proc: ChildProcess | null
  /** Editör günlüğünün son okumadan sonraki kısmı */
  log: () => string
  /** MCP açıldıysa adresi */
  mcpUrl: string
}

export interface SessionOptions extends TempProjectOptions {
  /** Geçici klasörün öneki (D:\GameDev altında, yoksa sistem geçicisinde) */
  prefix: string
  /** Unreal MCP sunucusunu bu portta başlat (ModelContextProtocol eklentisi açılır) */
  mcpPort?: number
  /** Editör açılmadan önce proje klasörüne dosya koymak için (ör. eklenti, şablon içerik) */
  prepare?: (projectDir: string) => void
}

/** AF_UE_MCP_ONLY=1: Remote Execution kapalı, her şey Unreal MCP sunucusu üzerinden gider (yeni projelerdeki durum) */
export const MCP_ONLY = process.env.AF_UE_MCP_ONLY === '1'

/** Geçici projeyi kurar, editörü açar ve hazır olmasını bekler */
export async function openTempEditor(name: string, opts: SessionOptions): Promise<UeSession> {
  const o: SessionOptions = MCP_ONLY ? { ...opts, remote: false, mcpPort: opts.mcpPort ?? 8132 } : opts
  const plugins = [...(o.plugins ?? []), ...(o.mcpPort ? ['ModelContextProtocol'] : [])]
  const mcpUrl = o.mcpPort ? `http://127.0.0.1:${o.mcpPort}/mcp` : ''
  // test ayarları geçici klasörde; MCP yalnız bu editörün portuna gider (yoksa hiç kullanılmaz)
  setSettings({ ueMcpUrl: mcpUrl })
  process.env.FORGE_UE_PROJECT = name
  const base = process.env.AF_UE_TMP || (fs.existsSync('D:\\GameDev') ? 'D:\\GameDev' : os.tmpdir())
  const tmp = fs.mkdtempSync(path.join(base, o.prefix))
  const uproject = writeTempProject(tmp, name, { ...o, plugins })
  o.prepare?.(path.dirname(uproject))
  const proc = launchEditor(uproject, undefined, o.mcpPort ? ['-ModelContextProtocolStartServer', `-ModelContextProtocolPort=${o.mcpPort}`] : [])
  console.log(`[ue] editör açılıyor: ${uproject} (pid ${proc.pid})`)
  const s: UeSession = { name, tmp, uproject, proc, log: logReader(editorLog(uproject)), mcpUrl }
  await waitFor(
    o.remote === false ? 'editör MCP' : 'editör Remote Execution',
    25 * MIN,
    async () => {
      if (proc.exitCode !== null) throw new StopWait(`editör kapandı (kod ${proc.exitCode})`)
      if (o.remote === false) return (await runInUe('print("AF_READY")', 30_000)).output.includes('AF_READY')
      return (await discoverUe(1200)).some((n) => n.projectName === name)
    },
    3000
  )
  s.log() // açılış günlüğü atlanır
  return s
}

/** Editörü kapatır, klasörü siler (keep: kalsın) */
export async function closeTempEditor(s: UeSession | undefined, keep = false): Promise<void> {
  if (!s) return
  await runInUe('import unreal\nunreal.SystemLibrary.quit_editor()', 30_000).catch(() => undefined)
  const t = Date.now()
  while (s.proc && s.proc.exitCode === null && Date.now() - t < 90_000) await sleep(1000)
  if (s.proc && s.proc.exitCode === null) s.proc.kill()
  await sleep(2000)
  delete process.env.FORGE_UE_PROJECT
  if (!keep) fs.rmSync(s.tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 1000 })
  else console.log(`[ue] geçici klasör duruyor: ${s.tmp}`)
}

/** Kök altındaki kaydedilmemiş paketler */
export const dirtyUnder = (root: string) =>
  py<string[]>(
    `import json, unreal\nprint("OUT " + json.dumps([p.get_name() for p in unreal.EditorLoadingAndSavingUtils.get_dirty_content_packages() if p.get_name().startswith(${JSON.stringify(root)})]))`
  )
