// SPDX-License-Identifier: AGPL-3.0-only
// Gereksinimlerin bu bilgisayardaki durumu (shared/needs.ts): her hat başlamadan önce sorulur, eksik varsa iş
// kuyruğa girmez ve arayüz neyin eksik olduğunu, nereden kurulacağını gösterir. Asistan, MCP ve web'den gelen
// işler de aynı denetimden geçer. Dosyalara ve ayarlara bakar; ağa çıkmaz (CLI durumu 30 sn önbellekte).
import fs from 'node:fs'
import type { Project } from '../shared/types'
import type { AiEngine } from '../shared/aiFill'
import { needInfo, NEED_IDS, type EngineState, type NeedId, type NeedsQuery, type NeedsReport, type NeedState } from '../shared/needs'
import { chatOnlyHost } from '../shared/aiCatalog'
import { isLocalUrl } from '../shared/llmReady'
import { L } from '../shared/i18n'
import { getSecret, getSettings, providerFor, usableProvider } from './settings'
import { pipelineNeeds } from './engine/skillHarness'
import { pipelineFor } from './engine/batch'
import { kimodoSetupProblem } from './integrations/kimodo'
import { cliStatus } from './ai/cli'

const ROLE_NAMES = (): Record<'assistant' | 'prompts' | 'vision', string> => ({
  assistant: L('asistan', 'assistant', '助手'),
  prompts: L('prompt', 'prompts', '提示词'),
  vision: L('görsel denetim', 'visual check', '视觉检查')
})

/** Tek bir gereksinim: hazır mı, değilse neden */
export function needState(id: NeedId): NeedState {
  const s = getSettings()
  switch (id) {
    case 'llm': {
      const idle = (['assistant', 'prompts', 'vision'] as const).filter((r) => !usableProvider(providerFor(r)))
      return idle.length
        ? {
            id,
            ok: false,
            why: L(
              `Çalışan bir dil modeli yok (${idle.map((r) => ROLE_NAMES()[r]).join(', ')}). Claude Code / Codex’i kurun ya da bir API anahtarı bağlayın.`,
              `No working language model (${idle.map((r) => ROLE_NAMES()[r]).join(', ')}). Install Claude Code / Codex or connect an API key.`,
              `没有可用的语言模型（${idle.map((r) => ROLE_NAMES()[r]).join(', ')}）。请安装 Claude Code / Codex，或连接 API 密钥。`
            )
          }
        : { id, ok: true }
    }
    case 'meshy':
    case 'elevenlabs':
    case 'huggingface':
      return getSecret(id)
        ? { id, ok: true }
        : { id, ok: false, why: L(`${needInfo(id).title} anahtarı bağlı değil.`, `No ${needInfo(id).title} key is connected.`, `未连接 ${needInfo(id).title} 密钥。`) }
    case 'openai': {
      const ok = s.llmProviders.some((p) => p.kind === 'openai' && !p.builtin && !chatOnlyHost(p.baseUrl) && (isLocalUrl(p.baseUrl) || !!getSecret(`llm:${p.id}`)))
      return ok
        ? { id, ok: true }
        : {
            id,
            ok: false,
            why: L(
              'Görsel / ses üretebilen OpenAI uyumlu bir sağlayıcı yok (Gemini, Grok, OpenRouter yalnızca sohbet içindir).',
              'No OpenAI-compatible provider that makes images / voice (Gemini, Grok and OpenRouter are chat only).',
              '没有可生成图像 / 语音的 OpenAI 兼容服务商（Gemini、Grok 和 OpenRouter 仅支持对话）。'
            )
          }
    }
    case 'comfyui':
      return s.comfyServers.some((x) => x.enabled) ? { id, ok: true } : { id, ok: false, why: L('Etkin bir ComfyUI sunucusu yok.', 'No ComfyUI server is enabled.', '未启用任何 ComfyUI 服务器。') }
    case 'blender':
      return s.blenderPath && fs.existsSync(s.blenderPath)
        ? { id, ok: true }
        : {
            id,
            ok: false,
            why: s.blenderPath
              ? L('Ayarlardaki Blender yolu bulunamadı.', 'The Blender path in Settings was not found.', '未找到设置中的 Blender 路径。')
              : L('Blender yolu girilmemiş.', 'No Blender path is set.', '未设置 Blender 路径。')
          }
    case 'unreal':
      return s.ueProject
        ? { id, ok: true }
        : {
            id,
            ok: false,
            why: L('Unreal projesi seçilmemiş: dosyalar export klasörüne yazılır.', 'No Unreal project is set: files go to the export folder.', '未设置 Unreal 项目：文件将写入导出文件夹。')
          }
    case 'kimodo': {
      const why = kimodoSetupProblem()
      return why ? { id, ok: false, why } : { id, ok: true }
    }
  }
}

let cliCache: { at: number; v: Awaited<ReturnType<typeof cliStatus>> } | null = null
async function clis() {
  if (!cliCache || Date.now() - cliCache.at > 30_000) cliCache = { at: Date.now(), v: await cliStatus().catch(() => []) }
  return cliCache.v
}

export async function engineStates(): Promise<Record<AiEngine, EngineState>> {
  const list = await clis()
  const cli = (engine: 'claude' | 'codex', name: string): EngineState => {
    const c = list.find((x) => x.engine === engine)
    if (!c?.installed) return { ok: false, why: L(`${name} bu bilgisayarda kurulu değil.`, `${name} is not installed on this computer.`, `此电脑上未安装 ${name}。`) }
    if (!c.loggedIn) return { ok: false, why: L(`${name} kurulu ama giriş yapılmamış.`, `${name} is installed but not signed in.`, `${name} 已安装，但尚未登录。`) }
    return { ok: true }
  }
  const api = usableProvider(providerFor('prompts'))
  return {
    'claude-code': cli('claude', 'Claude Code'),
    codex: cli('codex', 'Codex'),
    api: api ? { ok: true } : { ok: false, why: L('Ayarlarda çalışan bir dil modeli yok.', 'No working language model in Settings.', '设置中没有可用的语言模型。') }
  }
}

export async function needsReport(): Promise<NeedsReport> {
  const needs = Object.fromEntries(NEED_IDS.map((id) => [id, needState(id)])) as Record<NeedId, NeedState>
  return { needs, engines: await engineStates() }
}

/** Sorgudaki hatların gerektirdikleri (Kimodo için Hugging Face Kimodo'nun içinde sayılır) */
export function neededBy(project: Project, q: NeedsQuery): NeedId[] {
  const ids = new Set<string>(q.pipelineIds ?? [])
  for (const id of q.assetIds ?? []) {
    const a = project.assets.find((x) => x.id === id)
    const pl = a ? pipelineFor(project, a, q.pipelineId) : q.pipelineId
    if (pl) ids.add(pl)
  }
  const out = new Set<NeedId>()
  for (const id of ids) {
    const pl = project.pipelines.find((p) => p.id === id)
    if (pl) for (const n of pipelineNeeds(pl)) out.add(n as NeedId)
  }
  return NEED_IDS.filter((n) => out.has(n))
}

/** Eksik olan zorunlu gereksinimler (Unreal gibi isteğe bağlılar sayılmaz: eksikken iş yine çalışır) */
export function missingNeeds(project: Project, q: NeedsQuery): NeedState[] {
  return neededBy(project, q)
    .filter((id) => needInfo(id).required)
    .map(needState)
    .filter((x) => !x.ok)
}

/** Asistan / MCP / web işleri için okunur metin: eksik yoksa null */
export function missingText(missing: NeedState[]): string | null {
  if (!missing.length) return null
  return L(
    `Üretim başlamadı: bu hat için şunlar eksik —\n${missing.map((m) => `- ${needInfo(m.id).title}: ${m.why ?? ''}`).join('\n')}\nAssetForge’da kurup bağladıktan sonra tekrar deneyin.`,
    `Not started: this pipeline needs —\n${missing.map((m) => `- ${needInfo(m.id).title}: ${m.why ?? ''}`).join('\n')}\nSet them up in AssetForge and try again.`,
    `未开始：此管线需要——
${missing.map((m) => `- ${needInfo(m.id).title}: ${m.why ?? ''}`).join('\n')}
请在造物工坊中设置并连接后重试。`
  )
}

/** Asistan, MCP ve web işleri: eksik varsa açıklamalı hata */
export function assertNeeds(project: Project, q: NeedsQuery): void {
  const t = missingText(missingNeeds(project, q))
  if (t) throw new Error(t)
}
