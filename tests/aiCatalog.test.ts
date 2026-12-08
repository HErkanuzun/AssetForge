// SPDX-License-Identifier: AGPL-3.0-only
// Hızlı bağlantı kataloğu: kategoriler ve durumlar tutarlı, arama Türkçe karakterleri sadeleştirir; OpenAI uyumlu dil
// modeli servisleri (OpenAI, Gemini, Grok, DeepSeek, Mistral, Groq) anahtarla doğrulanır, sağlayıcı olarak eklenir,
// /models listesinden uygun sohbet modeli seçilir ve yalnızca boştaki görevlere atanır.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { CATALOG, CATALOG_GROUPS, chatOnlyHost, fold, LLM_SERVICES, llmServiceOf, pickModel, searchCatalog, type LlmKeyService } from '../src/shared/aiCatalog'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-aicatalog-'))
vi.mock('electron', async (orig) => {
  const real = await orig<typeof import('./stubs/electron')>()
  return { ...real, app: { ...real.app, getPath: () => tmp } }
})

const settings = await import('../src/main/settings')
const { findKey, KeyRejected, saveLlmProvider, verifyLlmKey } = await import('../src/main/connect')
const keyOf = (id: string) => settings.providerKey(settings.getSettings().llmProviders.find((p) => p.id === id)!)

function reply(status: number, body: unknown = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

beforeEach(() => {
  settings.setSettings({ secrets: { anthropic: '' }, llmProviders: [], llmRoles: { assistant: 'claude', prompts: 'claude', vision: 'claude' } })
  vi.unstubAllGlobals()
})
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

describe('model seçimi (/models listesinden)', () => {
  it('her servis için sohbet modeli: en yeni kararlı sürüm, gömme / ses / görsel / önizleme modelleri değil', () => {
    expect(pickModel('openai', ['text-embedding-3-large', 'gpt-4o', 'gpt-5', 'gpt-5.1', 'gpt-5.1-mini', 'gpt-image-1', 'whisper-1', 'gpt-4o-realtime-preview'])).toBe('gpt-5.1')
    expect(pickModel('gemini', ['models/embedding-001', 'models/gemini-2.5-pro', 'models/gemini-2.5-flash', 'models/gemini-3.0-flash-preview', 'models/gemini-2.5-flash-image'])).toBe(
      'gemini-2.5-flash'
    )
    expect(pickModel('gemini', ['models/gemini-3.0-flash', 'models/gemini-2.5-flash'])).toBe('gemini-3.0-flash')
    expect(pickModel('xai', ['grok-2-image', 'grok-4', 'grok-4.5', 'grok-imagine-video'])).toBe('grok-4.5')
    expect(pickModel('deepseek', ['deepseek-reasoner', 'deepseek-chat'])).toBe('deepseek-chat')
    expect(pickModel('mistral', ['mistral-small-latest', 'mistral-embed', 'mistral-medium-latest'])).toBe('mistral-medium-latest')
    expect(pickModel('groq', ['whisper-large-v3', 'llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'meta-llama/llama-guard-4-12b'])).toBe('openai/gpt-oss-120b')
  })

  it('uygun model yoksa boş döner (sağlayıcı yine eklenir, model elle seçilir)', () => {
    expect(pickModel('openai', ['whisper-1', 'dall-e-3'])).toBe('')
    expect(pickModel('gemini', [])).toBe('')
  })
})

describe('anahtar biçimleri ve adresler', () => {
  const KEYS: Record<LlmKeyService, string> = {
    openai: 'sk-proj-' + 'A1b2'.repeat(10),
    gemini: 'AIza' + 'S'.repeat(35),
    xai: 'xai-' + 'k'.repeat(40),
    deepseek: 'sk-' + 'f0'.repeat(16),
    mistral: 'M'.repeat(32),
    groq: 'gsk_' + 'g'.repeat(52)
  }

  it('panoda kopyalanan satırın içinden servisin anahtarı bulunur; Claude anahtarı OpenAI sanılmaz', () => {
    for (const [svc, key] of Object.entries(KEYS) as [LlmKeyService, string][]) expect(findKey(svc, `API_KEY="${key}"\n`), svc).toBe(key)
    expect(findKey('openai', 'sk-ant-api03-' + 'a'.repeat(40))).toBeNull()
    expect(findKey('gemini', 'merhaba dünya')).toBeNull()
  })

  it('sağlayıcı adresinden servis bulunur; görsel / ses düğümünün varsayılanı yalnızca sohbet sunan uçlar olmaz', () => {
    for (const k of Object.keys(LLM_SERVICES) as LlmKeyService[]) expect(llmServiceOf(LLM_SERVICES[k].baseUrl)).toBe(k)
    expect(llmServiceOf('http://127.0.0.1:11434/v1')).toBeNull()
    expect(chatOnlyHost(LLM_SERVICES.gemini.baseUrl)).toBe(true)
    expect(chatOnlyHost('https://openrouter.ai/api/v1')).toBe(true)
    expect(chatOnlyHost(LLM_SERVICES.openai.baseUrl)).toBe(false)
    expect(chatOnlyHost('http://127.0.0.1:8880/v1')).toBe(false)
  })
})

describe('dil modeli servisini bağlama', () => {
  it('doğrulama /models ister: kabul edilirse önerilen model, 401 ya da Gemini’nin API_KEY_INVALID’i reddedilir', async () => {
    const seen: { url: string; auth: string }[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      seen.push({ url, auth: (init.headers as Record<string, string>).Authorization })
      return reply(200, { data: [{ id: 'models/gemini-2.5-flash' }, { id: 'models/gemini-2.5-pro' }] })
    })
    const ok = await verifyLlmKey('gemini', 'AIza-key')
    expect(ok.model).toBe('gemini-2.5-flash')
    expect(seen[0]).toEqual({ url: `${LLM_SERVICES.gemini.baseUrl}/models`, auth: 'Bearer AIza-key' })

    vi.stubGlobal('fetch', async () => reply(400, { error: { status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } }))
    await expect(verifyLlmKey('gemini', 'bad')).rejects.toBeInstanceOf(KeyRejected)
    vi.stubGlobal('fetch', async () => reply(400, [{ error: { code: 400, message: 'API key not valid. Please pass a valid API key.' } }]))
    await expect(verifyLlmKey('gemini', 'bad')).rejects.toBeInstanceOf(KeyRejected)
    vi.stubGlobal('fetch', async () => reply(401))
    await expect(verifyLlmKey('xai', 'bad')).rejects.toBeInstanceOf(KeyRejected)
    vi.stubGlobal('fetch', async () => reply(503, { error: 'busy' }))
    await expect(verifyLlmKey('groq', 'k')).rejects.not.toBeInstanceOf(KeyRejected)
  })

  it('sağlayıcı eklenir, anahtarı kaydedilir ve hiçbir şeye ulaşamayan görevler ona atanır; ikinci bağlantı kopya açmaz', () => {
    const { provider, message } = saveLlmProvider('gemini', 'AIza-key', 'gemini-2.5-flash')
    const s = settings.getSettings()
    expect(s.llmProviders).toHaveLength(1)
    expect(provider).toMatchObject({ kind: 'openai', baseUrl: LLM_SERVICES.gemini.baseUrl, model: 'gemini-2.5-flash', vision: true })
    expect(keyOf(provider.id)).toBe('AIza-key')
    expect(s.llmRoles).toEqual({ assistant: provider.id, prompts: provider.id, vision: provider.id })
    expect(message).toMatch(/atandı/)

    saveLlmProvider('gemini', 'AIza-new', 'gemini-3.0-flash')
    const again = settings.getSettings()
    expect(again.llmProviders).toHaveLength(1)
    expect(keyOf(provider.id)).toBe('AIza-new')
    // var olan modele dokunulmaz (kullanıcı seçmiş olabilir)
    expect(again.llmProviders[0].model).toBe('gemini-2.5-flash')
  })

  it('çalışan atamalara dokunulmaz; görselleri anlamayan model görsel denetime atanmaz', () => {
    settings.setSettings({ secrets: { anthropic: 'sk-ant-api03-' + 'a'.repeat(40) } })
    const a = saveLlmProvider('xai', 'xai-key', 'grok-4.5')
    expect(settings.getSettings().llmRoles).toEqual({ assistant: 'claude', prompts: 'claude', vision: 'claude' })
    expect(a.message).toMatch(/Görev atamalarından/)

    settings.setSettings({ secrets: { anthropic: '' }, llmProviders: [], llmRoles: { assistant: 'claude', prompts: 'claude', vision: 'claude' } })
    const d = saveLlmProvider('deepseek', 'sk-key', 'deepseek-chat')
    expect(d.provider.vision).toBe(false)
    expect(settings.getSettings().llmRoles).toEqual({ assistant: d.provider.id, prompts: d.provider.id, vision: 'claude' })
  })
})

describe('katalog', () => {
  const all = CATALOG()
  const groups = CATALOG_GROUPS()

  it('kimlikler benzersiz; bağlanan girişin akışı, yereldekinin Ayarlar bölümü var; her kategori dolu, en çok bir öneri', () => {
    expect(new Set(all.map((e) => e.id)).size).toBe(all.length)
    const flows = ['anthropic', 'meshy', 'elevenlabs', 'huggingface', 'openrouter', ...Object.keys(LLM_SERVICES)]
    for (const e of all) {
      if (e.status === 'ready') expect(flows, e.id).toContain(e.connect)
      else expect(e.connect, e.id).toBeUndefined()
      if (e.status === 'local') expect(['models', 'tools', 'anim', 'clis'], e.id).toContain(e.jump)
      expect(e.url, e.id).toMatch(/^https:\/\//)
      expect(e.best.length, e.id).toBeGreaterThan(0)
    }
    for (const g of groups) {
      const list = all.filter((e) => e.group === g.id)
      expect(list.length, g.id).toBeGreaterThan(0)
      expect(list.filter((e) => e.pick).length, g.id).toBeLessThanOrEqual(1)
    }
    // OpenAI uyumlu her servisin bir kartı var
    for (const k of Object.keys(LLM_SERVICES))
      expect(
        all.some((e) => e.connect === k),
        k
      ).toBe(true)
  })

  it('henüz bağlanmayanlar bunu açıkça söyler (Suno: herkese açık API yok)', () => {
    for (const e of all.filter((x) => x.status === 'planned')) expect(e.note, e.id).toBeTruthy()
    expect(all.find((e) => e.id === 'suno')?.note).toMatch(/API/)
  })

  it('arama: Türkçe karakterler sadeleşir, her kelime aranır, kategori adı da eşleşir', () => {
    expect(fold('Müzik ÇİLEK ışık')).toBe('muzik cilek isik')
    const music = searchCatalog(all, 'muzik', groups).map((e) => e.id)
    expect(music).toEqual(expect.arrayContaining(['music-room', 'elevenlabs-music', 'suno', 'lyria']))
    expect(searchCatalog(all, 'gemini', groups).map((e) => e.id)).toEqual(expect.arrayContaining(['gemini', 'gemini-cli', 'lyria']))
    const free3d = searchCatalog(all, '3d ücretsiz', groups).map((e) => e.id)
    expect(free3d).toContain('open3d')
    expect(free3d).not.toContain('meshy')
    expect(searchCatalog(all, '   ', groups)).toHaveLength(all.length)
    expect(searchCatalog(all, 'xyzzy', groups)).toHaveLength(0)
  })
})
