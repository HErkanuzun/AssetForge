// SPDX-License-Identifier: AGPL-3.0-only
// Beceri sözleşmeleri. Beceri: dar bir iş için sürümlü talimat + giriş/çıkış şeması + doğrulama (ör. "asset'in
// brief'i üretime hazır mı", "bu asset için hangi hat"). Uygulamayla gelir (resources/skills/<id>/skill.json),
// başka yerden yüklenmez. Her becerinin bir risk sınıfı ve isteyebileceği yetkiler vardır; denetleyici katman
// (main/engine/skillHarness.ts) izin, süre, bütçe ve çıktı doğrulamasını her çalıştırmada aynı biçimde uygular.
import { z } from 'zod'

/** Bir becerinin isteyebileceği yetkiler */
export const SKILL_CAPS = ['read_project', 'propose_pipeline', 'run_pipeline', 'write_output', 'external_mcp', 'shell', 'unreal_python'] as const
export type SkillCap = (typeof SKILL_CAPS)[number]

/**
 * Risk sınıfları: R0 salt okuma (kendiliğinden çalışır), R1 projeye yazma, R2 ücretli/harici servis,
 * R3 terminal / Unreal / dış MCP yazma, R4 silme / yayın. R1 ve üstü her çalıştırmada açık onay ister.
 */
export const SKILL_RISKS = ['R0', 'R1', 'R2', 'R3', 'R4'] as const
export type SkillRisk = (typeof SKILL_RISKS)[number]

/** Risk sınıfının izin verdiği en geniş yetki kümesi */
export const RISK_CAPS: Record<SkillRisk, readonly SkillCap[]> = {
  R0: ['read_project', 'propose_pipeline'],
  R1: ['read_project', 'propose_pipeline', 'write_output', 'run_pipeline'],
  R2: ['read_project', 'propose_pipeline', 'write_output', 'run_pipeline'],
  R3: SKILL_CAPS,
  R4: SKILL_CAPS
}

/** Çıktı türleri: her birinin şeması aşağıda ve anlamsal doğrulayıcısı skillValidators.ts'te */
export const SKILL_OUTPUTS = ['asset-intake', 'pipeline-plan'] as const
export type SkillOutputKind = (typeof SKILL_OUTPUTS)[number]

const LocalizedText = (max: number) => {
  const text = z.string().trim().min(1).max(max)
  return z.object({ tr: text, en: text, 'zh-CN': text.optional() }).strict()
}

export const SkillManifestSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9-]{1,40}$/),
    version: z.string().regex(/^\d{1,3}\.\d{1,3}\.\d{1,3}$/),
    title: LocalizedText(80),
    summary: LocalizedText(600),
    risk: z.enum(SKILL_RISKS),
    capabilities: z.array(z.enum(SKILL_CAPS)).min(1).max(SKILL_CAPS.length),
    /** v1: tek bir asset (projenin Proje Kitabı, hatları ve bağlantılarıyla birlikte) */
    input: z.literal('asset'),
    output: z.enum(SKILL_OUTPUTS),
    policy: z
      .object({
        timeoutSec: z.number().int().min(10).max(900),
        maxUsd: z.number().min(0).max(5),
        maxTokens: z.number().int().min(500).max(16000),
        /** Becerilerin terminal izni yok (ileride R3 beceriler için ayrı onay akışı gerekir) */
        terminal: z.literal(false)
      })
      .strict(),
    prompt: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,40}\.md$/),
    fixtures: z
      .array(z.string().regex(/^[a-z0-9][a-z0-9_-]{0,40}\.json$/))
      .max(20)
      .default([])
  })
  .strict()
  .superRefine((m, ctx) => {
    const allowed = new Set(RISK_CAPS[m.risk])
    for (const c of m.capabilities) if (!allowed.has(c)) ctx.addIssue({ code: 'custom', message: `${m.risk} cannot ask for "${c}"`, path: ['capabilities'] })
    if (new Set(m.capabilities).size !== m.capabilities.length) ctx.addIssue({ code: 'custom', message: 'duplicate capability', path: ['capabilities'] })
  })
export type SkillManifest = z.infer<typeof SkillManifestSchema>

// --------------------------------------------------------------------------- çıktı şemaları
// Modelin dolduracağı şemalar sade tutulur (yapılandırılmış çıktı her JSON Schema kuralını desteklemez);
// sınırlar ve proje ile tutarlılık skillValidators.ts'te denetlenir.

export const TEXTURE_RES = ['512', '1k', '2k', '4k'] as const

export const AssetIntakeSchema = z.object({
  summary: z.string().describe('2-3 sentences: what this asset is and what production needs to know'),
  kind: z.string().describe('The asset kind, exactly one of the kinds listed in the prompt'),
  triBudget: z.number().int().describe('Triangle budget for the final game mesh; 0 for assets without a mesh (audio, textures, UI, 2D)'),
  textureRes: z.enum(TEXTURE_RES),
  platform: z.string().describe('Target platform(s) from the project, e.g. "PC", "PC and console", "Mobile"'),
  style: z.string().describe('The style constraints that apply to this asset, in one or two sentences'),
  missing: z
    .array(
      z.object({
        field: z.string().describe('Which piece of information is missing or unclear, e.g. "size", "materials", "moving parts"'),
        why: z.string().describe('Why production needs it'),
        suggestion: z.string().describe('A concrete value that fits the project, which the developer can accept')
      })
    )
    .describe('Missing or unclear information, most important first; empty when nothing is missing'),
  risks: z.array(z.string()).describe('Production risks (budget, style clash, licensing, rig needs); empty when none'),
  ready: z.boolean().describe('true when production can start now; false only when something in "missing" blocks it')
})
export type AssetIntake = z.infer<typeof AssetIntakeSchema>

export const PipelinePlanSchema = z.object({
  pipelineId: z.string().describe('The id of the best pipeline, exactly as listed'),
  reason: z.string().describe('Why this pipeline fits this asset and this project, in 1-3 sentences'),
  alternatives: z
    .array(z.object({ pipelineId: z.string().describe('Another listed pipeline id'), why: z.string().describe('When this one would be the better choice') }))
    .describe('Up to 3 other listed pipelines worth considering; empty when none'),
  confidence: z.number().describe('0 to 1')
})
/** Modelin önerisi + hattın gerçekten gerektirdiği servisler ve bağlı olmayanlar (modelden değil, hattın düğümlerinden hesaplanır) */
export type PipelinePlan = z.infer<typeof PipelinePlanSchema> & { needs: string[]; missing: string[] }

export const OUTPUT_SCHEMAS: Record<SkillOutputKind, z.ZodType> = {
  'asset-intake': AssetIntakeSchema,
  'pipeline-plan': PipelinePlanSchema
}

/** Test fixtürü: bir örnek asset ve beklenen sonucun özellikleri (gerçek proje ya da anahtar içermez) */
export const SkillFixtureSchema = z
  .object({
    title: z.string().min(1).max(120),
    asset: z.object({ name: z.string().min(1), kind: z.string().min(1), description: z.string(), size: z.string().default('') }).strict(),
    /** Doğrulayıcının kabul etmesi gereken örnek çıktı */
    good: z.record(z.string(), z.unknown()),
    /** Doğrulayıcının reddetmesi gereken örnek çıktı (ve beklenen hata parçası) */
    bad: z.object({ output: z.record(z.string(), z.unknown()), error: z.string().min(1) }).strict()
  })
  .strict()
export type SkillFixture = z.infer<typeof SkillFixtureSchema>

// --------------------------------------------------------------------------- kayıtlar

export type SkillDecision = 'allowed' | 'approval-required' | 'denied'

export interface SkillValidation {
  ok: boolean
  errors: string[]
  warnings: string[]
}

/** Her beceri çalıştırmasının açıklanabilir kaydı (reddedilen de kaydedilir) */
export interface SkillRunRecord {
  skillId: string
  version: string
  risk: SkillRisk
  decision: SkillDecision
  reason: string
  /** Girdinin özeti (sha256, ilk 16 hane): aynı girdi aynı özeti verir */
  inputHash: string
  assetId?: string
  startedAt: number
  ms: number
  usd: number
  validation: SkillValidation
}

/** Arayüz ve araç listesi için beceri özeti */
export interface SkillInfo {
  id: string
  version: string
  title: string
  summary: string
  risk: SkillRisk
  capabilities: SkillCap[]
  output: SkillOutputKind
}
