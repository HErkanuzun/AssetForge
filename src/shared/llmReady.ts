// SPDX-License-Identifier: AGPL-3.0-only
// Dil modeli hazır mı: Claude anahtarı, anahtarlı bir sağlayıcı ya da bu bilgisayardaki Claude Code / Codex CLI.
// Atölye ("Başla"), kurulum kartı ve ayarlar aynı kuralı kullanır. Bir görev kullanılamayan bir sağlayıcıya atanmışsa
// (ör. anahtarsız Claude) kullanılabilir olanların en iyisi devreye girer: ana süreç (settings.ts providerFor) ve
// ayarlar sayfası aynı sırayı izler: Claude API anahtarı, Claude Code, Codex, anahtarlı ya da yerel diğer sağlayıcılar.
import type { LlmProvider, LlmRoles, SettingsPublic } from './types'

export function llmReady(s: Pick<SettingsPublic, 'hasKeys' | 'llmProviders'>): boolean {
  return s.hasKeys.anthropic || s.llmProviders.some((p) => p.kind === 'cli' || (!p.builtin && providerUsable(p, !!p.hasKey)))
}

/** Bu bilgisayarda çalışan sunucu (Ollama, LM Studio…): anahtar istemez */
export function isLocalUrl(url: string): boolean {
  try {
    const h = new URL(url).hostname.replace(/^\[|\]$/g, '')
    return h === 'localhost' || h === '::1' || h.startsWith('127.') || h.endsWith('.localhost')
  } catch {
    return false
  }
}

/** Yerleşik Claude kaydı (ana süreçteki allProviders ile aynı kimlik) */
export const BUILTIN_CLAUDE_ID = 'claude'

/**
 * Sağlayıcı şu an çağrılabilir mi: yerleşik Claude anahtarla; CLI kendi girişiyle (eklenmişse algılanmıştır); diğerleri
 * anahtarla ya da bu bilgisayardaysa anahtarsız. hasKey: o sağlayıcının anahtarı kayıtlı mı.
 */
export function providerUsable(p: Pick<LlmProvider, 'kind' | 'baseUrl' | 'builtin'>, hasKey: boolean): boolean {
  if (p.builtin) return hasKey
  if (p.kind === 'cli') return true
  return hasKey || isLocalUrl(p.baseUrl)
}

const rank = (p: LlmProvider): number => (p.builtin ? 0 : p.kind === 'cli' ? (p.cli === 'codex' ? 2 : 1) : 3)

/** Görevin kullanacağı sağlayıcı: atanan kullanılabilirse o, değilse kullanılabilirlerin en iyisi; hiçbiri yoksa atanan */
export function pickProvider(all: LlmProvider[], assigned: string, role: keyof LlmRoles, hasKey: (p: LlmProvider) => boolean): LlmProvider {
  const own = all.find((p) => p.id === assigned) ?? all[0]
  if (providerUsable(own, hasKey(own))) return own
  const alt = all.filter((p) => (role !== 'vision' || p.vision) && providerUsable(p, hasKey(p))).sort((a, b) => rank(a) - rank(b))[0]
  return alt ?? own
}

export interface RoleUse {
  /** görevin atandığı */
  assigned: LlmProvider
  /** gerçekte kullanılan (atanan kullanılamıyorsa yerine geçen) */
  used: LlmProvider
  /** kullanılan çağrılabilir mi (hiçbiri yoksa hayır) */
  usable: boolean
}

/** Ayarlar sayfası için: her görevin atandığı ve gerçekte kullandığı sağlayıcı */
export function rolesInUse(s: Pick<SettingsPublic, 'hasKeys' | 'llmProviders' | 'llmRoles' | 'claudeModel'>): Record<keyof LlmRoles, RoleUse> {
  const builtin: LlmProvider = { id: BUILTIN_CLAUDE_ID, name: 'Claude (Anthropic)', kind: 'anthropic', baseUrl: '', model: s.claudeModel, vision: true, builtin: true }
  const all = [builtin, ...s.llmProviders.filter((p) => !p.builtin)]
  const hasKey = (p: LlmProvider): boolean => (p.builtin ? s.hasKeys.anthropic : !!p.hasKey)
  const one = (role: keyof LlmRoles): RoleUse => {
    const assigned = all.find((p) => p.id === s.llmRoles[role]) ?? builtin
    const used = pickProvider(all, s.llmRoles[role], role, hasKey)
    return { assigned, used, usable: providerUsable(used, hasKey(used)) }
  }
  return { assistant: one('assistant'), prompts: one('prompts'), vision: one('vision') }
}
