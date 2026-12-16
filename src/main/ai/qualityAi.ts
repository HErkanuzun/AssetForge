// SPDX-License-Identifier: AGPL-3.0-only
// Ayarlar → Kalite için yapay zekâ: "sesler esnek olsun, 3D modelde 2 hatada dur" gibi bir tarifi kalite ayarlarına çevirir.
// Kaydetmez: arayüz önizler, kullanıcı uygular.
import { z } from 'zod'
import { aiLang, L } from '../../shared/i18n'
import { normalizeQuality, PRODUCTION_KINDS, QUALITY_CRITERIA, type QualityAiRequest, type QualityAiResult } from '../../shared/quality'
import { scorecards, type QualityEntry } from '../../shared/modelScore'
import { structured } from '../providers/claude'

export type { QualityAiRequest, QualityAiResult }

const KIND_TEXT =
  'model3d = 3D models, image = 2D images and concept art, texture = PBR textures, sound = sound effects and voice, music = music, animation = character motion, vfx = particle flipbooks, other'

const SYSTEM = () => `You configure the quality control of an AI game asset production tool. Every generated asset is reviewed by a vision model that scores it 0-10 against the brief.
Settings per production kind (${KIND_TEXT}):
- stopAfter: in one production batch, stop the remaining items of this kind after this many quality failures in a row (0 = never stop). Saves credits when a model clearly cannot deliver. Typical 2-5.
- minScore: pass threshold 1-10, or 0 to keep each pipeline's own value. 7 = usable after minor touch-ups; 5-6 lenient; 8+ strict.
- retries: how many times a failed item is regenerated with the reviewer's feedback (0-6), or -1 to keep the pipeline's value. Each retry costs credits.
- onFail: what to do when the tries run out: "pipeline" = keep the pipeline's setting, "stop" = fail the job, "best" = continue with the highest-scoring try and a warning.
Global: strictness (lenient | balanced | strict), criteria emphasis (ignore | normal | important) for ${QUALITY_CRITERIA.join(', ')}, and free-text notes for the reviewer (English, short).
Change only what the request asks for and keep everything else as it is. The note explains what you changed in 1-3 short ${aiLang()} sentences.`

export async function qualityAi(o: QualityAiRequest, ledger: QualityEntry[]): Promise<QualityAiResult> {
  const prompt = (o.prompt ?? '').trim()
  if (!prompt) throw new Error(L('Nasıl bir kalite kontrolü istediğinizi yazın', 'Describe the quality control you want', '描述你想要的质量检查'))
  const rule = z.object({
    stopAfter: z.number().int(),
    minScore: z.number().describe('0 = pipeline value'),
    retries: z.number().int().describe('-1 = pipeline value'),
    onFail: z.enum(['pipeline', 'stop', 'best'])
  })
  const emphasis = z.enum(['ignore', 'normal', 'important'])
  const schema = z.object({
    rules: z.object(Object.fromEntries(PRODUCTION_KINDS.map((k) => [k, rule])) as Record<(typeof PRODUCTION_KINDS)[number], typeof rule>),
    strictness: z.enum(['lenient', 'balanced', 'strict']),
    criteria: z.object(Object.fromEntries(QUALITY_CRITERIA.map((c) => [c, emphasis])) as Record<(typeof QUALITY_CRITERIA)[number], typeof emphasis>),
    notes: z.string(),
    note: z.string()
  })
  const cur = o.current
  const current = {
    rules: Object.fromEntries(
      PRODUCTION_KINDS.map((k) => {
        const r = cur.rules[k]
        return [k, { stopAfter: r.stopAfter, minScore: r.minScore ?? 0, retries: r.retries ?? -1, onFail: r.onFail ?? 'pipeline' }]
      })
    ),
    strictness: cur.strictness,
    criteria: cur.criteria,
    notes: cur.notes
  }
  const cards = scorecards(ledger)
    .slice(0, 8)
    .map(
      (c) =>
        `- ${c.label}: ${c.tries} reviews, ${Math.round(c.rate * 100)}% passed, average ${c.avg}/10${
          c.tags.length
            ? `, common issues: ${c.tags
                .slice(0, 3)
                .map((t) => t.tag)
                .join(', ')}`
            : ''
        }`
    )
  const task = [`CURRENT SETTINGS\n${JSON.stringify(current, null, 1)}`, cards.length ? `RECENT RESULTS BY MODEL\n${cards.join('\n')}` : '', `REQUEST: ${prompt}`].filter(Boolean).join('\n\n')
  const res = await structured(schema, [{ type: 'text', text: SYSTEM() }], [{ type: 'text', text: task }], 'low', 3000, 'prompts')
  const d = res.data as z.infer<typeof schema>
  const settings = normalizeQuality({
    rules: Object.fromEntries(
      PRODUCTION_KINDS.map((k) => {
        const r = d.rules[k]
        return [
          k,
          { stopAfter: r.stopAfter, ...(r.minScore > 0 ? { minScore: r.minScore } : {}), ...(r.retries >= 0 ? { retries: r.retries } : {}), ...(r.onFail !== 'pipeline' ? { onFail: r.onFail } : {}) }
        ]
      })
    ),
    strictness: d.strictness,
    criteria: d.criteria,
    notes: d.notes
  })
  return { settings, note: String(d.note ?? ''), usd: res.usd }
}
