// SPDX-License-Identifier: AGPL-3.0-only
// Yapay zekâ bağlantısı (v0.47 test raporu: "API anahtarı giremiyorum", "Claude anahtarı giriyorum ama hiçbir şey olmuyor"):
//   - görev kullanılamayan bir sağlayıcıya atanmışsa (anahtarsız Claude) en iyi kullanılabilir olan devreye girer,
//   - bu bilgisayardaki giriş yapılmış Claude Code / Codex, hiçbir şey bağlı değilken kendiliğinden seçilir,
//   - elle girilen anahtar kaydedilmeden önce servise sorulur; Claude anahtarı bağlanınca görevler ona geçer,
//   - metin kutularında sağ tık menüsü (Yapıştır) vardır.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { isLocalUrl, pickProvider, providerUsable, rolesInUse } from '../src/shared/llmReady'
import type { CliStatus, LlmProvider } from '../src/shared/types'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-llmconnect-'))
vi.mock('electron', async (orig) => {
  const real = await orig<typeof import('./stubs/electron')>()
  return { ...real, app: { ...real.app, getPath: () => tmp } }
})
const cli = vi.hoisted(() => ({ status: [] as CliStatus[] }))
vi.mock('../src/main/ai/cli', () => ({ cliStatus: async () => cli.status }))

const settings = await import('../src/main/settings')
const { autoPickLlm, saveKey } = await import('../src/main/ai/autoLlm')
const { contextMenuItems } = await import('../src/main/contextMenu')

const KEY = 'sk-ant-api03-' + 'a'.repeat(40)
const claudeCode: CliStatus = { engine: 'claude', name: 'Claude Code', installed: true, loggedIn: true, install: '' }
const codex: CliStatus = { engine: 'codex', name: 'Codex', installed: true, loggedIn: true, install: '' }

function reply(status: number, body: unknown = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

beforeEach(() => {
  settings.setSettings({ secrets: { anthropic: '' }, llmProviders: [], llmRoles: { assistant: 'claude', prompts: 'claude', vision: 'claude' } })
  cli.status = []
  vi.unstubAllGlobals()
})
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

describe('sağlayıcı seçimi (ortak kural)', () => {
  const builtin = { id: 'claude', name: 'Claude', kind: 'anthropic', baseUrl: '', model: 'm', vision: true, builtin: true } as LlmProvider
  const cc = { id: 'cli_claude', name: 'Claude Code', kind: 'cli', cli: 'claude', baseUrl: '', model: '', vision: true } as LlmProvider
  const cx = { id: 'cli_codex', name: 'Codex', kind: 'cli', cli: 'codex', baseUrl: '', model: '', vision: true } as LlmProvider
  const ollama = { id: 'o', name: 'Ollama', kind: 'openai', baseUrl: 'http://127.0.0.1:11434/v1', model: 'q', vision: false } as LlmProvider
  const router = { id: 'r', name: 'OpenRouter', kind: 'openai', baseUrl: 'https://openrouter.ai/api/v1', model: 'x', vision: true } as LlmProvider

  it('yerel sunucu anahtarsız çalışır; uzak olan anahtar ister; anahtarsız Claude kullanılamaz', () => {
    expect(isLocalUrl('http://127.0.0.1:1234/v1')).toBe(true)
    expect(isLocalUrl('http://localhost:11434')).toBe(true)
    expect(isLocalUrl('https://openrouter.ai/api/v1')).toBe(false)
    expect(isLocalUrl('')).toBe(false)
    expect(providerUsable(ollama, false)).toBe(true)
    expect(providerUsable(router, false)).toBe(false)
    expect(providerUsable(router, true)).toBe(true)
    expect(providerUsable(builtin, false)).toBe(false)
    expect(providerUsable(cc, false)).toBe(true)
  })

  it('anahtarsız Claude’a atanan görev Claude Code’la, o yoksa Codex’le çalışır; görsel görev görsel destekleyeni seçer', () => {
    const none = () => false
    expect(pickProvider([builtin, cx, cc], 'claude', 'prompts', none).id).toBe('cli_claude')
    expect(pickProvider([builtin, cx], 'claude', 'prompts', none).id).toBe('cli_codex')
    expect(pickProvider([builtin, ollama], 'claude', 'prompts', none).id).toBe('o')
    expect(pickProvider([builtin, ollama], 'claude', 'vision', none).id).toBe('claude')
    // atanan çalışıyorsa ona dokunulmaz
    expect(pickProvider([builtin, cc, ollama], 'o', 'prompts', none).id).toBe('o')
    // silinmiş kayıt: ilk kullanılabilir
    expect(pickProvider([builtin, cc], 'gone', 'prompts', none).id).toBe('cli_claude')
  })

  it('ayarlar sayfası atananla gerçekte kullanılanı ayırır', () => {
    const keys = { anthropic: false, meshy: false, elevenlabs: false, huggingface: false, comfy: false }
    const s = { hasKeys: keys, claudeModel: 'm', llmProviders: [cc], llmRoles: { assistant: 'claude', prompts: 'claude', vision: 'cli_claude' } }
    const u = rolesInUse(s)
    expect(u.prompts).toMatchObject({ usable: true })
    expect(u.prompts.assigned.id).toBe('claude')
    expect(u.prompts.used.id).toBe('cli_claude')
    expect(u.vision.used.id).toBe('cli_claude')
    expect(rolesInUse({ ...s, llmProviders: [] }).prompts.usable).toBe(false)
  })
})

describe('otomatik seçim', () => {
  it('hiçbir şey bağlı değilken giriş yapılmış Claude Code seçilir ve görevler ona geçer', async () => {
    cli.status = [codex, claudeCode]
    const r = await autoPickLlm()
    expect(r?.provider.id).toBe('cli_claude')
    expect(settings.getSettings().llmRoles).toEqual({ assistant: 'cli_claude', prompts: 'cli_claude', vision: 'cli_claude' })
    expect(settings.providerFor('prompts').id).toBe('cli_claude')
  })

  it('giriş yapılmamış CLI seçilmez; çalışan bir seçim varken hiçbir şey değişmez', async () => {
    cli.status = [
      { ...claudeCode, loggedIn: false },
      { ...codex, installed: false }
    ]
    expect(await autoPickLlm()).toBeNull()
    settings.setSettings({ secrets: { anthropic: KEY } })
    cli.status = [claudeCode]
    expect(await autoPickLlm()).toBeNull()
    expect(settings.getSettings().llmRoles.prompts).toBe('claude')
  })

  it('anahtarsız Claude’a atanmış görev, kayıtlı CLI varsa ona düşer (rol değişmeden)', () => {
    settings.setSettings({ llmProviders: [settings.cliProvider('codex')] })
    expect(settings.getSettings().llmRoles.prompts).toBe('claude')
    expect(settings.providerFor('prompts').id).toBe('cli_codex')
  })

  it('"Otomatik seç": Claude anahtarı varsa üç görev de Claude API’ye', async () => {
    settings.setSettings({ secrets: { anthropic: KEY }, llmProviders: [settings.cliProvider('claude')], llmRoles: { assistant: 'cli_claude', prompts: 'cli_claude', vision: 'cli_claude' } })
    const r = await autoPickLlm({ force: true })
    expect(r?.provider.id).toBe('claude')
    expect(settings.getSettings().llmRoles).toEqual({ assistant: 'claude', prompts: 'claude', vision: 'claude' })
  })
})

describe('anahtarı doğrulayıp kaydetme', () => {
  it('geçerli Claude anahtarı kaydedilir; CLI’daki görevler Claude API’ye geçer, çalışan yerel sağlayıcı kalır', async () => {
    const fetchMock = vi.fn(async () => reply(200, { data: [] }))
    vi.stubGlobal('fetch', fetchMock)
    const ollama: LlmProvider = { id: 'llm_o', name: 'Ollama', kind: 'openai', baseUrl: 'http://127.0.0.1:11434/v1', model: 'q', vision: false }
    settings.setSettings({ llmProviders: [settings.cliProvider('claude'), ollama], llmRoles: { assistant: 'llm_o', prompts: 'cli_claude', vision: 'cli_claude' } })
    const r = await saveKey('anthropic', `  ANTHROPIC_API_KEY=${KEY}\n`)
    expect(r.warn).toBeFalsy()
    expect(settings.getSecret('anthropic')).toBe(KEY)
    expect(settings.getSettings().llmRoles).toEqual({ assistant: 'llm_o', prompts: 'claude', vision: 'claude' })
    expect(r.settings.hasKeys.anthropic).toBe(true)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain('api.anthropic.com')
    expect((init.headers as Record<string, string>)['x-api-key']).toBe(KEY)
  })

  it('reddedilen anahtar kaydedilmez ve nedeni söylenir', async () => {
    vi.stubGlobal('fetch', async () => reply(401, { error: { type: 'authentication_error' } }))
    await expect(saveKey('anthropic', KEY)).rejects.toThrow(/reddetti|rejected/)
    expect(settings.getSecret('anthropic')).toBeUndefined()
    expect(settings.getSettings().llmRoles.prompts).toBe('claude')
  })

  it('ağ yoksa kaydedilir ama uyarılır; abonelik token’ı ve boşluklu metin reddedilir', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('fetch failed')
    })
    const r = await saveKey('meshy', 'msy_' + 'b'.repeat(24))
    expect(r.warn).toBe(true)
    expect(settings.getSecret('meshy')).toBe('msy_' + 'b'.repeat(24))
    await expect(saveKey('anthropic', 'sk-ant-oat01-' + 'c'.repeat(40))).rejects.toThrow(/sk-ant-oat/)
    await expect(saveKey('anthropic', 'merhaba dünya')).rejects.toThrow()
    expect(settings.getSecret('anthropic')).toBeUndefined()
  })

  it('Claude anahtarı silinince bulunan CLI seçilir', async () => {
    vi.stubGlobal('fetch', async () => reply(200, { data: [] }))
    await saveKey('anthropic', KEY)
    cli.status = [claudeCode]
    const r = await saveKey('anthropic', '')
    expect(settings.getSecret('anthropic')).toBeUndefined()
    expect(r.message).toContain('Claude Code')
    expect(settings.providerFor('assistant').id).toBe('cli_claude')
  })
})

describe('sağ tık menüsü', () => {
  const flags = { canCut: false, canCopy: false, canPaste: true, canSelectAll: true, canUndo: false, canRedo: false, canDelete: false, canEditRichly: false }
  it('yazılabilir alanda Yapıştır var (parola alanında kesme/kopyalama kapalı)', () => {
    const items = contextMenuItems({ isEditable: true, selectionText: '', editFlags: flags })
    expect(items.map((i) => i.role ?? i.type)).toEqual(['cut', 'copy', 'paste', 'separator', 'selectAll'])
    expect(items.find((i) => i.role === 'paste')?.enabled).toBe(true)
    expect(items.find((i) => i.role === 'copy')?.enabled).toBe(false)
  })
  it('seçili metinde yalnız Kopyala; başka yerde menü yok', () => {
    expect(contextMenuItems({ isEditable: false, selectionText: 'merhaba', editFlags: flags }).map((i) => i.role)).toEqual(['copy'])
    expect(contextMenuItems({ isEditable: false, selectionText: '  ', editFlags: flags })).toEqual([])
  })
})
