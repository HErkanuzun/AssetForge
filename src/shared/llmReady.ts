// SPDX-License-Identifier: AGPL-3.0-only
// Dil modeli hazır mı: Claude anahtarı, anahtarlı bir sağlayıcı ya da bu bilgisayardaki Claude Code / Codex CLI.
// Atölye ("Başla"), kurulum kartı ve ayarlar aynı kuralı kullanır.
import type { SettingsPublic } from './types'

export function llmReady(s: Pick<SettingsPublic, 'hasKeys' | 'llmProviders'>): boolean {
  return s.hasKeys.anthropic || s.llmProviders.some((p) => p.kind === 'cli' || (!p.builtin && p.hasKey))
}
