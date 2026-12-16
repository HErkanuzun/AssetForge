// SPDX-License-Identifier: AGPL-3.0-only
// Becerileri uygulamaya bağlar: bağlı servisleri okur, modeli (Ayarlar'daki prompt sağlayıcısı) çağırır, kaydı
// projeye yazar. Yapımcı asistanı, MCP araçları ve Ajan Görevi'nin ön kontrolü buradan çalıştırır.
import fs from 'node:fs'
import type { AssetSpec, Project } from '../../shared/types'
import type { AssetIntake, PipelinePlan } from '../../shared/skillContracts'
import { L } from '../../shared/i18n'
import { llmWorks } from '../ai/autoLlm'
import { assetContext, bibleContext, structured } from '../providers/claude'
import { getSecret, getSettings } from '../settings'
import { appendSkillRun, describeRun, runSkill, type SkillLlm, type SkillRun } from '../engine/skillHarness'
import { appSkills, findSkill, SKILL_ALLOWLIST } from './skillRegistry'
import { kimodoInstalled } from '../integrations/kimodo'

/** Servis → bu bilgisayarda bağlı/kurulu mu (anahtar ya da yol var mı; sunucunun açık olup olmadığına bakmaz) */
export function connectedServices(): Record<string, boolean> {
  const s = getSettings()
  return {
    llm: llmWorks(),
    meshy: !!getSecret('meshy'),
    elevenlabs: !!getSecret('elevenlabs'),
    comfyui: s.comfyServers.some((x) => x.enabled),
    openai: s.llmProviders.some((p) => p.kind === 'openai' && !p.builtin && !!getSecret(`llm:${p.id}`)),
    blender: !!s.blenderPath && fs.existsSync(s.blenderPath),
    unreal: !!s.ueProject,
    kimodo: kimodoInstalled()
  }
}

/** Araçsız, yapılandırılmış yanıt: Ayarlar → Yapay zeka modelleri'ndeki "prompt" görevi sağlayıcısı */
export const appSkillLlm: SkillLlm = async (schema, system, prompt, o) => structured(schema, [{ type: 'text', text: system }], [{ type: 'text', text: prompt }], 'low', o.maxTokens, 'prompts')

/** Beceriyi bir asset için çalıştırır ve kaydı projeye ekler. Bilinmeyen beceri de kaydedilmiş bir red döner. */
export async function runProjectSkill(id: string, project: Project, projectDir: string, asset: AssetSpec, llm: SkillLlm = appSkillLlm): Promise<SkillRun> {
  const skill = SKILL_ALLOWLIST.includes(id) ? findSkill(id) : undefined
  if (!skill) {
    const reason = `unknown or unavailable skill "${id}"${appSkills().errors.length ? ` (${appSkills().errors.join('; ')})` : ''}`
    const run: SkillRun = {
      ok: false,
      record: {
        skillId: id,
        version: '',
        risk: 'R4',
        decision: 'denied',
        reason,
        inputHash: '',
        assetId: asset.id,
        startedAt: Date.now(),
        ms: 0,
        usd: 0,
        validation: { ok: false, errors: [reason], warnings: [] }
      }
    }
    appendSkillRun(projectDir, run.record)
    return run
  }
  const run = await runSkill(skill, { project, asset, services: connectedServices(), bibleText: bibleContext(project.bible), assetText: assetContext(asset) }, llm)
  appendSkillRun(projectDir, run.record)
  return run
}

/** Sonucun okunur metni (asistan, MCP ve iş günlüğü için) */
export function skillRunText(run: SkillRun): string {
  const head = `${run.record.skillId} ${run.record.version} · ${describeRun(run)} · $${run.record.usd.toFixed(3)} · ${run.record.ms} ms`
  if (!run.ok || !run.output) return head
  if (run.record.skillId === 'asset-intake') {
    const o = run.output as AssetIntake
    return [
      head,
      `${L('Hazır', 'Ready', '就绪')}：${o.ready ? L('evet', 'yes', '是') : L('hayır', 'no', '否')} · ${o.kind} · ${o.triBudget} ${L('üçgen', 'tris', '三角面')} · ${o.textureRes} · ${o.platform}`,
      o.summary,
      `${L('Stil', 'Style', '风格')}：${o.style}`,
      o.missing.length
        ? `${L('Eksik', 'Missing', '缺失')}：\n${o.missing.map((m) => `- ${m.field}: ${m.why} → ${L('öneri', 'suggestion', '建议')}：${m.suggestion}`).join('\n')}`
        : L('Eksik bilgi yok.', 'Nothing missing.', '没有缺失项。'),
      o.risks.length ? `${L('Riskler', 'Risks', '风险')}：\n${o.risks.map((r) => `- ${r}`).join('\n')}` : ''
    ]
      .filter(Boolean)
      .join('\n')
  }
  const o = run.output as PipelinePlan
  return [
    head,
    `${L('Önerilen hat', 'Recommended pipeline', '推荐的管线')}：${o.pipelineId}（${L('güven', 'confidence', '置信度')} ${Math.round(o.confidence * 100)}%）`,
    o.reason,
    `${L('Gereken servisler', 'Services needed', '所需服务')}：${o.needs.join(', ') || L('yok', 'none', '无')}${o.missing.length ? ` · ${L('bağlı değil', 'not connected', '未连接')}：${o.missing.join(', ')}` : ''}`,
    o.alternatives.length ? `${L('Alternatifler', 'Alternatives', '备选方案')}：\n${o.alternatives.map((a) => `- ${a.pipelineId}: ${a.why}`).join('\n')}` : ''
  ]
    .filter(Boolean)
    .join('\n')
}
