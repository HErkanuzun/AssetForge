// SPDX-License-Identifier: AGPL-3.0-only
// "Yapay zekâ ile doldur": formun kendi tarifinden (alanlar, seçenekler, şimdiki değerler) şemayı kurar,
// gerekiyorsa önce birkaç çoktan seçmeli soru sorar, sonra proje bağlamıyla en uygun değerleri döndürür.
// Hiçbir şeyi kaydetmez: kullanıcı önizlemede seçtiğini uygular.
import { z } from 'zod'
import { cleanAnswers, coerceRow, dropDuplicates, maxItemsOf, type AiAnswer, type AiEngine, type AiField, type AiFillResult, type AiFormSpec, type AiQuestion } from '../../shared/aiFill'
import { designContext, normalizeDesign } from '../../shared/design'
import type { LlmProvider, Project } from '../../shared/types'
import { aiLang, L } from '../../shared/i18n'
import { cliProvider, providerFor } from '../settings'
import { bibleContext, structured } from '../providers/claude'

export interface AiFillInput {
  spec: AiFormSpec
  prompt: string
  answers?: AiAnswer[]
  engine: AiEngine
  /** Bağlam için (Proje Kitabı, tasarım, evren, asset adları) */
  project?: Project
}

const MAX_CONTEXT = 12000

export function providerOf(engine: AiEngine): LlmProvider {
  if (engine === 'claude-code') return cliProvider('claude')
  if (engine === 'codex') return cliProvider('codex')
  return providerFor('prompts')
}

/** Alan için zod türü; açıklaması modele etiketi, seçeneklerin anlamını ve yönergeyi anlatır */
export function fieldSchema(f: AiField): z.ZodType {
  const desc = [f.label, f.hint, f.min !== undefined || f.max !== undefined ? `range ${f.min ?? '-∞'}..${f.max ?? '∞'}` : ''].filter(Boolean).join(' — ')
  switch (f.type) {
    case 'number':
      return z.number().describe(desc)
    case 'bool':
      return z.boolean().describe(desc)
    case 'list':
      return z.array(z.string()).describe(`${desc} (list of short items)`)
    case 'select': {
      const values = [...new Set((f.options ?? []).map((o) => o.value))]
      if (!values.length) return z.string().describe(desc)
      const meaning = (f.options ?? []).map((o) => `"${o.value}" = ${o.label}`).join('; ')
      return z.enum(values as [string, ...string[]]).describe(`${desc}. Values: ${meaning}`)
    }
    case 'color':
      return z.string().describe(`${desc} (hex color like #A83F2B)`)
    default:
      return z.string().describe(desc)
  }
}

export function rowSchema(fields: AiField[]): z.ZodObject<Record<string, z.ZodType>> {
  return z.object(Object.fromEntries(fields.map((f) => [f.key, fieldSchema(f)])))
}

export function fillSchema(spec: AiFormSpec): z.ZodType {
  const note = z.string().describe(`1-2 ${aiLang()} sentences for the developer: what you chose and why`)
  if (spec.mode === 'list') return z.object({ items: z.array(rowSchema(spec.fields)).describe(`At most ${maxItemsOf(spec)} new rows`), note })
  return z.object({ values: rowSchema(spec.fields), note })
}

const AskSchema = z.object({
  questions: z
    .array(
      z.object({
        question: z.string().describe(`Short ${aiLang()} question`),
        options: z.array(z.string()).describe(`2-4 concrete ${aiLang()} answers, each a few words`),
        recommended: z.number().int().describe('0-based index of the option you recommend for this project')
      })
    )
    .describe('0-4 questions; empty when the request and the context are enough')
})

/** Proje Kitabı, tasarım, evren ve asset adları: modelin projeye özgü yazması için */
export function projectContext(p?: Project): string {
  if (!p) return ''
  const parts: string[] = []
  const b = p.bible
  if (b && (b.projectName || b.genre || b.setting || b.artDirection)) parts.push(`PROJECT BIBLE\n${bibleContext(b)}`)
  const d = designContext(normalizeDesign(p.design))
  if (d) parts.push(d)
  const w = p.world
  if (w && (w.factions.length || w.regions.length)) {
    const lines = [
      ...w.factions.map((f) => `FACTION ${f.name}: ${[f.description, f.colors, f.style].filter(Boolean).join(' · ')}`),
      ...w.regions.map((r) => `REGION ${r.name} (${r.biome}, ${r.time}): ${r.description}`)
    ]
    parts.push(`WORLD\n${lines.join('\n')}`)
  }
  const assets = (p.assets ?? []).filter((a) => !a.parentId)
  if (assets.length) {
    const names = assets.slice(0, 120).map((a) => `${a.name} (${a.kind}${a.category ? ', ' + a.category : ''})`)
    parts.push(`ASSET LIST (${assets.length}): ${names.join('; ')}${assets.length > 120 ? '; …' : ''}`)
  }
  const out = parts.join('\n\n')
  return out.length > MAX_CONTEXT ? `${out.slice(0, MAX_CONTEXT)}\n…` : out
}

function fieldLines(spec: AiFormSpec): string {
  return spec.fields
    .map((f) => {
      const opts = f.type === 'select' && f.options?.length ? ` [${f.options.map((o) => `${o.value}=${o.label}`).join(', ')}]` : ''
      return `- ${f.key} (${f.type}): ${f.label}${f.hint ? ` — ${f.hint}` : ''}${opts}`
    })
    .join('\n')
}

function formBlock(spec: AiFormSpec): string {
  const lines = [`FORM: ${spec.title}`, `PURPOSE: ${spec.goal}`, `FIELDS:\n${fieldLines(spec)}`]
  if (spec.mode === 'single' && spec.current) lines.push(`CURRENT VALUES:\n${JSON.stringify(spec.current, null, 1)}`)
  if (spec.mode === 'list') {
    const ex = (spec.existing ?? []).slice(0, 80)
    lines.push(ex.length ? `ROWS ALREADY IN THE LIST (${spec.existing!.length}; do not repeat them):\n${JSON.stringify(ex)}` : 'The list is empty.')
  }
  return lines.join('\n\n')
}

function requestBlock(prompt: string, answers: AiAnswer[]): string {
  const r = prompt.trim() ? `DEVELOPER'S REQUEST: ${prompt.trim()}` : "DEVELOPER'S REQUEST: (none) Choose the best values for this project yourself, based on the context."
  const a = cleanAnswers(answers)
  return a.length ? `${r}\n\nDEVELOPER'S ANSWERS TO YOUR QUESTIONS:\n${a.map((x) => `- ${x.question} → ${x.answer}`).join('\n')}` : r
}

const SYSTEM = () => `You are AssetForge's form assistant. AssetForge is a desktop app that helps an indie developer build an Unreal Engine 5 game and generate its assets with AI.
You fill in forms for the developer. Write free text in ${aiLang()} unless a field's hint asks for another language; JSON keys and enum values stay exactly as given.
Be specific to THIS project: use its genre, setting, mood, palette, design and existing rows. No placeholders, no generic filler, no lorem ipsum.
Values must be realistic for a small team making a UE5 game (budgets, sizes, counts).`

/** Gerekirse soru sorar; istek ve bağlam yeterliyse boş liste döner */
export async function aiAsk(o: AiFillInput): Promise<{ questions: AiQuestion[]; usd: number }> {
  const prompt = [
    formBlock(o.spec),
    projectContext(o.project),
    requestBlock(o.prompt, []),
    `TASK: Before filling this form, decide whether you need to ask the developer anything.
Ask at most 4 short multiple-choice questions, and only about choices that (a) change the result a lot and (b) cannot be inferred from the request or the project context.
Each question has 2-4 concrete options; "recommended" is the option that fits this project best. Do not ask about things you can decide well yourself.
If the request and the context are already enough, return an empty list.`
  ]
    .filter(Boolean)
    .join('\n\n')
  const r = await structured(AskSchema, [{ type: 'text', text: SYSTEM() }], [{ type: 'text', text: prompt }], 'low', 4000, 'prompts', providerOf(o.engine))
  const questions = r.data.questions
    .slice(0, 4)
    .map((q) => {
      const options = q.options
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 4)
      return { question: q.question.trim(), options, recommended: Math.min(Math.max(0, Math.round(q.recommended)), Math.max(0, options.length - 1)) }
    })
    .filter((q) => q.question && q.options.length >= 2)
  return { questions, usd: r.usd }
}

/** Formu doldurur; değerler alan türlerine zorlanır, listede tekrar edenler ayıklanır */
export async function aiFill(o: AiFillInput): Promise<AiFillResult> {
  const spec = o.spec
  if (!spec.fields.length) throw new Error(L('Formda doldurulacak alan yok', 'The form has no fields to fill', '表单中没有可填写的字段'))
  const task =
    spec.mode === 'list'
      ? `TASK: Propose up to ${maxItemsOf(spec)} NEW rows for this list that fit the request and the project. Do not repeat rows already in the list. Fill every field of every row.`
      : `TASK: Return a value for every field. Keep a current value unchanged when it is already good and the request does not concern it; fill empty fields; improve weak ones.`
  const prompt = [formBlock(spec), projectContext(o.project), requestBlock(o.prompt, o.answers ?? []), task].filter(Boolean).join('\n\n')
  const r = await structured(fillSchema(spec), [{ type: 'text', text: SYSTEM() }], [{ type: 'text', text: prompt }], 'medium', spec.mode === 'list' ? 16000 : 8000, 'prompts', providerOf(o.engine))
  const data = r.data as { values?: unknown; items?: unknown[]; note?: string }
  if (spec.mode === 'list') {
    const items = dropDuplicates(
      spec,
      (data.items ?? []).slice(0, maxItemsOf(spec)).map((x) => coerceRow(spec.fields, x))
    )
    return { items, note: String(data.note ?? ''), usd: r.usd }
  }
  return { values: coerceRow(spec.fields, data.values), note: String(data.note ?? ''), usd: r.usd }
}
