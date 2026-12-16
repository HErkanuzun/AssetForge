// SPDX-License-Identifier: AGPL-3.0-only
// Ajan Görevi izni. Dış MCP araçlarını ya da terminali onay sormadan kullanacak bir Ajan Görevi, bu bilgisayarda bu
// proje için açıkça izin verilmeden çalışmaz (çalıştırma başlarken masaüstünde bir kez sorulur ya da düğümden verilir).
// İzin içeriğe bağlıdır: proje klasörü, görev metni, araçlar (sunucu ayarlarıyla), terminal, motor ve beceri değişirse
// izin düşer. İzinler projede değil bu bilgisayarda tutulur: başkasından gelen bir proje izin taşıyamaz.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { app } from 'electron'
import type { McpServerConfig, ParamValue, Pipeline, Project } from '../../shared/types'
import { L } from '../../shared/i18n'

type Params = Record<string, ParamValue | undefined>

/** '' = tüm etkin sunucular, 'none' = hiçbiri, yoksa sunucu id'si (yalnızca etkinse) */
export function pickServers(sel: string, all: McpServerConfig[]): McpServerConfig[] {
  if (sel === 'none') return []
  return all.filter((s) => s.enabled && (!sel || s.id === sel))
}

export interface AgentPower {
  servers: McpServerConfig[]
  shell: boolean
}

const flag = (v: ParamValue | undefined) => v === true || v === 'true'

/** Düğümün onay sormadan kullanacağı güç: dış MCP sunucuları ve terminal */
export function agentPower(params: Params, all: McpServerConfig[]): AgentPower {
  return { servers: pickServers(String(params.mcp ?? ''), all), shell: flag(params.shell) }
}

export const needsTrust = (p: AgentPower) => p.servers.length > 0 || p.shell

function normDir(dir: string): string {
  let d = path.resolve(dir)
  try {
    d = fs.realpathSync.native(d)
  } catch {
    /* klasör henüz yoksa çözümlenmiş yol yeter */
  }
  return process.platform === 'win32' ? d.toLowerCase() : d
}

/** İznin bağlı olduğu içerik → anahtar (sha256). Aynı içerik aynı anahtarı verir; tek harf değişse anahtar değişir. */
export function trustKey(projectDir: string, params: Params, all: McpServerConfig[]): string {
  const power = agentPower(params, all)
  const body = {
    v: 1,
    project: normDir(projectDir),
    engine: String(params.engine ?? 'api'),
    task: String(params.task ?? '').trim(),
    skill: String(params.skill ?? ''),
    shell: power.shell,
    servers: power.servers.map((s) => [s.id, s.name, s.transport, s.command, s.args, s.url]).sort((a, b) => a[0].localeCompare(b[0]))
  }
  return crypto.createHash('sha256').update(JSON.stringify(body)).digest('hex')
}

interface Grant {
  key: string
  at: number
  label: string
}

const MAX_GRANTS = 1000
const file = () => path.join(app.getPath('userData'), 'agent-trust.json')

function readGrants(): Grant[] {
  try {
    const j = JSON.parse(fs.readFileSync(file(), 'utf8')) as { v?: number; grants?: Grant[] }
    return Array.isArray(j.grants) ? j.grants.filter((g) => g && typeof g.key === 'string' && /^[0-9a-f]{64}$/.test(g.key)) : []
  } catch {
    return []
  }
}

function writeGrants(grants: Grant[]): void {
  fs.mkdirSync(path.dirname(file()), { recursive: true })
  const tmp = file() + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify({ v: 1, grants: grants.slice(-MAX_GRANTS) }, null, 1))
  fs.renameSync(tmp, file())
}

export const isTrusted = (key: string) => readGrants().some((g) => g.key === key)

export function grantTrust(key: string, label: string): void {
  const grants = readGrants().filter((g) => g.key !== key)
  grants.push({ key, at: Date.now(), label: label.slice(0, 160) })
  writeGrants(grants)
}

export function revokeTrust(key: string): void {
  const grants = readGrants()
  if (grants.some((g) => g.key === key)) writeGrants(grants.filter((g) => g.key !== key))
}

export interface TrustItem {
  pipelineId: string
  pipelineName: string
  nodeId: string
  /** Onaysız kullanacağı dış MCP sunucularının adları */
  servers: string[]
  shell: boolean
  task: string
  needs: boolean
  granted: boolean
  key: string
}

export function trustItem(projectDir: string, pipeline: Pick<Pipeline, 'id' | 'name'>, nodeId: string, params: Params, all: McpServerConfig[]): TrustItem {
  const power = agentPower(params, all)
  const key = trustKey(projectDir, params, all)
  const needs = needsTrust(power)
  return {
    pipelineId: pipeline.id,
    pipelineName: pipeline.name,
    nodeId,
    servers: power.servers.map((s) => s.name),
    shell: power.shell,
    task: String(params.task ?? '').trim(),
    needs,
    granted: needs && isTrusted(key),
    key
  }
}

/** Bu hatlardaki izin bekleyen Ajan Görevleri */
export function pendingTrust(project: Project, projectDir: string, pipelineIds: Iterable<string>, all: McpServerConfig[]): TrustItem[] {
  const ids = new Set(pipelineIds)
  const out: TrustItem[] = []
  for (const pl of project.pipelines)
    if (ids.has(pl.id))
      for (const n of pl.nodes) {
        if (n.type !== 'agent.task') continue
        const it = trustItem(projectDir, pl, n.id, n.params, all)
        if (it.needs && !it.granted) out.push(it)
      }
  return out
}

/** Kullanıcıya ne onaylatıldığını anlatan metin (masaüstü onay penceresi) */
export function describeTrust(items: TrustItem[]): string {
  return items
    .map((it) => {
      const what = [
        it.servers.length ? L(`dış araçlar: ${it.servers.join(', ')}`, `external tools: ${it.servers.join(', ')}`, `外部工具：${it.servers.join(', ')}`) : '',
        it.shell ? L('terminal (bu bilgisayarda komut çalıştırma)', 'terminal (running commands on this computer)', '终端（在这台电脑上运行命令）') : ''
      ]
        .filter(Boolean)
        .join(' · ')
      const task =
        it.task.length > 400 ? it.task.slice(0, 400) + '…' : it.task || L('(görev boş: Prompt girişinden gelir)', '(empty task: comes from the Prompt input)', '（任务为空：来自提示词输入）')
      return `• ${it.pipelineName} → ${it.nodeId}\n  ${what}\n  ${L('Görev', 'Task', '任务')}: ${task}`
    })
    .join('\n\n')
}

export function untrustedError(power: AgentPower): Error {
  const what = [
    power.servers.length
      ? L(
          `dış araçları (${power.servers.map((s) => s.name).join(', ')})`,
          `external tools (${power.servers.map((s) => s.name).join(', ')})`,
          `外部工具（${power.servers.map((s) => s.name).join(', ')}）`
        )
      : '',
    power.shell ? L('terminali', 'the terminal', '终端') : ''
  ]
    .filter(Boolean)
    .join(L(' ve ', ' and ', '和'))
  return new Error(
    L(
      `Bu Ajan Görevi ${what} onay sormadan kullanacak, ama bu bilgisayarda bu proje için izin verilmedi ya da izin verildikten sonra görev, araçlar veya terminal ayarı değişti. Hattı masaüstünde başlatınca izin sorulur; ya da Hatlar’da düğümü seçip “İzin ver”e bas.`,
      `This Agent Task would use ${what} without asking, but it has no permission on this computer for this project, or the task, tools or terminal setting changed after permission was given. Start the pipeline on the desktop to be asked, or select the node in Pipelines and press “Allow”.`,
      `此智能体任务会不经询问就使用${what}，但它在这台电脑上没有此项目的权限，或者授权后任务、工具或终端设置发生了变化。在桌面端启动管线时会询问权限；也可以在“管线”中选择该节点并按“允许”。`
    )
  )
}
