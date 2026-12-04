// SPDX-License-Identifier: AGPL-3.0-only
// Atölye'deki "Başla" düğmesi, kurulum kartı ve ayarlar aynı kuralla dil modelinin hazır olup olmadığına bakar.
import { describe, expect, it } from 'vitest'
import { llmReady } from '../src/shared/llmReady'
import type { LlmProvider } from '../src/shared/types'

const keys = (anthropic = false) => ({ anthropic, meshy: false, elevenlabs: false, huggingface: false, comfy: false })
const prov = (p: Partial<LlmProvider>) => p as LlmProvider

describe('llmReady', () => {
  it('nothing connected: not ready', () => {
    expect(llmReady({ hasKeys: keys(), llmProviders: [] })).toBe(false)
  })
  it('a Claude key is enough', () => {
    expect(llmReady({ hasKeys: keys(true), llmProviders: [] })).toBe(true)
  })
  it('a CLI on this computer counts without a key', () => {
    expect(llmReady({ hasKeys: keys(), llmProviders: [prov({ kind: 'cli', builtin: true, hasKey: false })] })).toBe(true)
  })
  it('a built-in provider without a key does not count; an added one with a key does', () => {
    expect(llmReady({ hasKeys: keys(), llmProviders: [prov({ kind: 'openai', builtin: true, hasKey: false })] })).toBe(false)
    expect(llmReady({ hasKeys: keys(), llmProviders: [prov({ kind: 'openai', builtin: false, hasKey: true })] })).toBe(true)
  })
})
