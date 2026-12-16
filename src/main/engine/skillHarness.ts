// SPDX-License-Identifier: AGPL-3.0-only
// Beceri denetleyicisi (harness). Bir beceriyi her seferinde aynı kapılardan geçirir:
//   1. Karar: R0 (salt okuma) kendiliğinden çalışır; R1 ve üstü bu sürümde onay akışı olmadan çalışmaz (fail closed).
//   2. Bağlam: yalnızca okunan proje bilgisi (Proje Kitabı, asset, hatlar, bağlı servisler). Araç, dosya, ağ, terminal yok.
//   3. Sınırlar: süre (policy.timeoutSec), yanıt boyu (policy.maxTokens), harcama (policy.maxUsd).
//   4. Doğrulama: çıktı şeması + anlamsal doğrulayıcı (skillValidators.ts). Geçmeyen çıktı kullanılmaz.
//   5. Kayıt: kabul edilen ya da reddedilen her çalıştırma açıklanabilir bir SkillRunRecord bırakır.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { z } from 'zod'
import type { AssetSpec, Pipeline, Project } from '../../shared/types'
import { OUTPUT_SCHEMAS, RISK_CAPS, type AssetIntake, type PipelinePlan, type SkillDecision, type SkillManifest, type SkillRunRecord, type SkillValidation } from '../../shared/skillContracts'
import { nodeProvenance } from '../../shared/licenses'
import { suggestPipeline } from '../../shared/templates'
import { aiLang, L } from '../../shared/i18n'
import type { LoadedSkill } from '../agent/skillRegistry'
import { ASSET_KINDS, validateIntake, validatePlan } from './skillValidators'

/** Hatların kullanabileceği servisler (bağlantı durumu connectedServices() ile) */
export const SKILL_SERVICES = ['llm', 'meshy', 'elevenlabs', 'comfyui', 'openai', 'blender', 'unreal', 'kimodo'] as const

/** Blender'ı her zaman çalıştıran düğümler (Kimodo'nun BVH'si FBX'e Blender'da çevrilir, PBR haritaları Blender'da çıkar) */
/** Görsel ya da 3D çıktı üreten düğümler */
const VISUAL_NODE = /^(image|model|texture|vfx|kit|world|rig|blender)\./
const BLENDER_NODES = new Set(['blender.process', 'rig.assembly', 'image.icon_render', 'kit.modular', 'texture.pbr', 'anim.kimodo'])

/** Hattın düğümlerinden gerektirdiği servisler (modelin söylediğine değil düğümlere bakılır) */
export function pipelineNeeds(pl: Pick<Pipeline, 'nodes'>): string[] {
  const out = new Set<string>()
  // Kalite kontrolü dil modelini yalnızca görsel / model incelerken kullanır (animasyon ve ses ölçümle denetlenir)
  const visual = pl.nodes.some((x) => VISUAL_NODE.test(x.type))
  for (const n of pl.nodes) {
    const svc = nodeProvenance(n.type, n.params).service
    if (svc === 'llm' && n.type === 'qa.review' && !visual) continue
    if (svc === 'meshy' || svc === 'elevenlabs' || svc === 'comfyui' || svc === 'kimodo' || svc === 'llm') out.add(svc)
    else if (svc === 'openai-image' || svc === 'openai-audio') out.add('openai')
    if (n.type === 'agent.task') out.add('llm')
    if (BLENDER_NODES.has(n.type)) out.add('blender')
    if (n.type === 'export.ue') out.add('unreal')
  }
  return SKILL_SERVICES.filter((s) => out.has(s))
}

export interface SkillInput {
  project: Pick<Project, 'bible' | 'pipelines'>
  asset: AssetSpec
  /** Servis → bu bilgisayarda bağlı mı */
  services: Partial<Record<string, boolean>>
  /** Proje Kitabı ve asset'in prompta konacak metni (providers/claude bibleContext / assetContext) */
  bibleText: string
  assetText: string
}

/** Modeli çağıran işlev: araçsız, yalnızca yapılandırılmış yanıt. Testlerde sahtesi verilir. */
export type SkillLlm = (schema: z.ZodType, system: string, prompt: string, o: { maxTokens: number }) => Promise<{ data: unknown; usd: number }>

export interface SkillRun {
  ok: boolean
  output?: AssetIntake | PipelinePlan
  record: SkillRunRecord
}

/** Risk ve yetkilere göre karar: yalnızca R0 ve sınıfının izin verdiği yetkiler kendiliğinden çalışır */
export function decide(m: SkillManifest): { decision: SkillDecision; reason: string } {
  const allowed = new Set(RISK_CAPS[m.risk])
  const extra = m.capabilities.filter((c) => !allowed.has(c))
  if (extra.length) return { decision: 'denied', reason: `capabilities not allowed for ${m.risk}: ${extra.join(', ')}` }
  if (m.policy.terminal !== false) return { decision: 'denied', reason: 'skills cannot use the terminal' }
  if (m.risk !== 'R0') return { decision: 'approval-required', reason: `${m.risk} skills need an approval for every run; this version has no approval flow for skills, so they do not run` }
  return { decision: 'allowed', reason: 'read-only (R0)' }
}

export function inputHash(m: SkillManifest, input: SkillInput): string {
  const a = input.asset
  const body = {
    skill: [m.id, m.version],
    asset: [a.id, a.name, a.kind, a.category, a.subcategory, a.description, a.size, a.materials, a.variants, a.triBudget, a.budgetNote, a.style ?? '', a.extra],
    bible: input.bibleText,
    pipelines: m.output === 'pipeline-plan' ? input.project.pipelines.map((p) => [p.id, p.name, p.nodes.map((n) => n.type)]) : [],
    services: m.output === 'pipeline-plan' ? SKILL_SERVICES.map((s) => !!input.services[s]) : []
  }
  return crypto.createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 16)
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) + '…' : s)

/** Becerinin modele giden metni: talimat + yalnızca okunan bağlam */
export function skillPrompt(skill: LoadedSkill, input: SkillInput): string {
  const parts = [skill.prompt, `LANGUAGE: ${aiLang()}`, `PROJECT BIBLE\n${clip(input.bibleText, 12000)}`, `ASSET\n${clip(input.assetText, 6000)}`]
  if (skill.manifest.output === 'asset-intake') parts.push(`KNOWN KINDS: ${ASSET_KINDS.join(', ')}`)
  if (skill.manifest.output === 'pipeline-plan') {
    parts.push(`SERVICES (connected on this computer = yes)\n${SKILL_SERVICES.map((s) => `- ${s}: ${input.services[s] ? 'yes' : 'no'}`).join('\n')}`)
    parts.push(
      `PIPELINES\n${input.project.pipelines
        .slice(0, 80)
        .map((p) => `- ${p.id} | ${p.name} | needs: ${pipelineNeeds(p).join(', ') || 'nothing external'} | ${clip(p.description.replace(/\s+/g, ' '), 300)}`)
        .join('\n')}`
    )
    parts.push(`SUGGESTED BY RULES: ${suggestPipeline(input.asset)}`)
  }
  return parts.join('\n\n')
}

const SYSTEM = `You are a skill inside AssetForge, a desktop app that produces game assets for an Unreal Engine 5 game. You have no tools: you only read the context you are given and answer with the requested structure. Follow the skill's instructions exactly. Never invent ids, files or services that are not in the context.`

class SkillTimeout extends Error {}

/** Beceriyi denetleyiciden geçirerek çalıştırır; hata fırlatmaz, sonucu ve kaydı döndürür */
export async function runSkill(skill: LoadedSkill, input: SkillInput, llm: SkillLlm, now: () => number = Date.now): Promise<SkillRun> {
  const m = skill.manifest
  const startedAt = now()
  const base = { skillId: m.id, version: m.version, risk: m.risk, inputHash: inputHash(m, input), assetId: input.asset.id, startedAt }
  const finish = (decision: SkillDecision, reason: string, validation: SkillValidation, usd = 0, output?: SkillRun['output']): SkillRun => ({
    ok: decision === 'allowed' && validation.ok,
    output: decision === 'allowed' && validation.ok ? output : undefined,
    record: { ...base, decision, reason, ms: now() - startedAt, usd, validation }
  })
  const gate = decide(m)
  if (gate.decision !== 'allowed') return finish(gate.decision, gate.reason, { ok: false, errors: [gate.reason], warnings: [] })

  const schema = OUTPUT_SCHEMAS[m.output]
  let res: { data: unknown; usd: number }
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    res = await Promise.race([
      llm(schema, SYSTEM, skillPrompt(skill, input), { maxTokens: m.policy.maxTokens }),
      new Promise<never>((_, rej) => {
        timer = setTimeout(() => rej(new SkillTimeout(`timed out after ${m.policy.timeoutSec} s`)), m.policy.timeoutSec * 1000)
      })
    ])
  } catch (e) {
    return finish('allowed', gate.reason, { ok: false, errors: [`model call failed: ${(e as Error).message}`], warnings: [] })
  } finally {
    clearTimeout(timer)
  }
  const usd = Number.isFinite(res.usd) ? res.usd : 0
  const parsed = schema.safeParse(res.data)
  if (!parsed.success) return finish('allowed', gate.reason, { ok: false, errors: parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`), warnings: [] }, usd)

  let output: AssetIntake | PipelinePlan
  let validation: SkillValidation
  if (m.output === 'asset-intake') {
    output = parsed.data as AssetIntake
    validation = validateIntake(output)
  } else {
    const plan = parsed.data as Omit<PipelinePlan, 'needs' | 'missing'>
    validation = validatePlan(plan, input.project.pipelines)
    const chosen = input.project.pipelines.find((p) => p.id === plan.pipelineId)
    const needs = chosen ? pipelineNeeds(chosen) : []
    output = { ...plan, needs, missing: needs.filter((s) => !input.services[s]) }
  }
  if (usd > m.policy.maxUsd) validation = { ...validation, ok: false, errors: [...validation.errors, `cost $${usd.toFixed(3)} is over the skill's limit of $${m.policy.maxUsd}`] }
  return finish('allowed', gate.reason, validation, usd, output)
}

/** Kayıtlar proje klasöründe jobs/skill-runs.jsonl'e eklenir (en fazla 2000 satır tutulur) */
export function appendSkillRun(projectDir: string, rec: SkillRunRecord): void {
  try {
    const dir = path.join(projectDir, 'jobs')
    fs.mkdirSync(dir, { recursive: true })
    const file = path.join(dir, 'skill-runs.jsonl')
    fs.appendFileSync(file, JSON.stringify(rec) + '\n')
    const st = fs.statSync(file)
    if (st.size > 4 * 1024 * 1024) {
      const lines = fs.readFileSync(file, 'utf8').trim().split('\n')
      fs.writeFileSync(file, lines.slice(-2000).join('\n') + '\n')
    }
  } catch {
    /* kayıt yazılamasa da sonuç döner */
  }
}

/** Kaydın kullanıcıya kısa açıklaması */
export function describeRun(r: SkillRun): string {
  const v = r.record.validation
  if (r.record.decision !== 'allowed') return L(`Beceri çalıştırılmadı: ${r.record.reason}`, `The skill did not run: ${r.record.reason}`, `技能未运行：${r.record.reason}`)
  if (!v.ok) return L(`Beceri çıktısı doğrulanamadı: ${v.errors.join('; ')}`, `The skill's output did not pass validation: ${v.errors.join('; ')}`, `技能输出未通过验证：${v.errors.join('; ')}`)
  return L('Beceri çıktısı doğrulandı', 'The skill output passed validation', '技能输出已通过验证') + (v.warnings.length ? ` (${v.warnings.join('; ')})` : '')
}
