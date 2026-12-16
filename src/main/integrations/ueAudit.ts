// SPDX-License-Identifier: AGPL-3.0-only
// "Unreal'ı denetle": AssetForge asset'lerinin açık Unreal projesindeki durumu (src/shared/ueAudit.ts) ve bir listeyi
// Content Browser'da gösterme. Unreal'da hiçbir şey değişmez. Unreal tarafı resources/python/ue_audit.py.
import fs from 'node:fs'
import { auditPlan, auditReport, type UeAuditPlan, type UeAuditRaw, type UeAuditReport } from '../../shared/ueAudit'
import type { Project } from '../../shared/types'
import { L } from '../../shared/i18n'
import { resourcePath } from '../util'
import { runInUe } from './ue'

const b64 = (v: unknown): string => Buffer.from(JSON.stringify(v), 'utf8').toString('base64')

export function auditScript(plan: UeAuditPlan, helper: string): string {
  return `${helper}
import base64, json
C = json.loads(base64.b64decode("${b64(plan)}").decode("utf-8"))
print("OUT " + json.dumps(forge_audit(C)))
`
}

export function showScript(paths: string[], helper: string): string {
  return `${helper}
import base64, json
P = json.loads(base64.b64decode("${b64(paths)}").decode("utf-8"))
print("OUT " + json.dumps({"shown": forge_show(P)}))
`
}

async function run<T>(code: string, timeout: number): Promise<T> {
  const r = await runInUe(code, timeout)
  const line = r.output.split('\n').find((l) => l.startsWith('OUT '))
  if (!r.success || !line)
    throw new Error(
      L(`Unreal denetlenemedi: ${r.result || r.output.slice(-300)}`, `Could not check Unreal: ${r.result || r.output.slice(-300)}`, `无法检查 Unreal：${r.result || r.output.slice(-300)}`)
    )
  return JSON.parse(line.slice(4)) as T
}

const helper = (): string => fs.readFileSync(resourcePath('python', 'ue_audit.py'), 'utf8')

export async function auditUe(project: Pick<Project, 'bible' | 'assets'>): Promise<UeAuditReport> {
  const plan = auditPlan(project)
  const raw = await run<UeAuditRaw>(auditScript(plan, helper()), 180_000)
  return auditReport(project, plan, raw)
}

/** Yalnız Unreal içerik yolları (/Game/…, /<Eklenti>/…); en çok 200 */
export async function showInUe(paths: string[]): Promise<{ shown: number }> {
  const clean = [...new Set((Array.isArray(paths) ? paths : []).map(String).filter((p) => /^\/[A-Za-z0-9_][^\s"'\\]*$/.test(p)))].slice(0, 200)
  if (!clean.length) return { shown: 0 }
  return run<{ shown: number }>(showScript(clean, helper()), 60_000)
}
