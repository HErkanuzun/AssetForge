// SPDX-License-Identifier: AGPL-3.0-only
// Eksik kurulum baştan söylenir (kullanıcı isteği, 2026-12-09: "işlem iptal olduktan sonra değil, baştan uyar"):
//   - her hat, düğümlerine göre neye ihtiyaç duyduğunu bilir (Kimodo hareketi FBX'e Blender'da çevrilir, PBR Blender'da),
//   - eksik olan zorunlu gereksinimler hat başlamadan bulunur; Unreal gibi isteğe bağlılar engellemez,
//   - asistan / MCP / web işleri açıklamalı bir hatayla durur,
//   - kurulu olmayan yapay zekâ motoru seçili gelmez.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultProject, PIPELINE_TEMPLATES } from '../src/shared/templates'
import { needInfo, NEED_IDS, usableEngine } from '../src/shared/needs'
import type { CliStatus } from '../src/shared/types'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-needs-'))
vi.mock('electron', async (orig) => {
  const real = await orig<typeof import('./stubs/electron')>()
  return { ...real, app: { ...real.app, getPath: () => tmp } }
})
const cli = vi.hoisted(() => ({ status: [] as CliStatus[] }))
vi.mock('../src/main/ai/cli', async (orig) => ({ ...(await orig<typeof import('../src/main/ai/cli')>()), cliStatus: async () => cli.status }))

const settings = await import('../src/main/settings')
const { pipelineNeeds } = await import('../src/main/engine/skillHarness')
const { assertNeeds, engineStates, missingNeeds, missingText, needState, neededBy } = await import('../src/main/needs')

const tpl = (id: string) => PIPELINE_TEMPLATES.find((p) => p.id === id)!
const blender = path.join(tmp, 'blender.exe')
const project = defaultProject('Needs')

beforeEach(() => {
  settings.setSettings({
    secrets: { meshy: '', elevenlabs: '', huggingface: '', anthropic: '' },
    blenderPath: '',
    ueProject: '',
    comfyServers: [],
    llmProviders: [],
    llmRoles: { assistant: 'claude', prompts: 'claude', vision: 'claude' },
    kimodoBackend: 'native',
    kimodoHome: path.join(tmp, 'kimodo')
  })
  cli.status = []
})
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

describe('hattın gereksinimleri', () => {
  it('Kimodo hattı Kimodo ve Blender ister (hareket FBX’e Blender’da çevrilir); dil modeli istemez (animasyon ölçümle denetlenir)', () => {
    const n = pipelineNeeds(tpl('tpl_anim_kimodo'))
    expect(n).toEqual(expect.arrayContaining(['kimodo', 'blender', 'unreal']))
    expect(n).not.toContain('llm')
  })

  it('prop hattı dil modeli, Meshy ve Blender ister; ses efekti hattı ElevenLabs ve prompt için dil modeli', () => {
    expect(pipelineNeeds(tpl('tpl_prop_text3d'))).toEqual(expect.arrayContaining(['llm', 'meshy', 'blender', 'unreal']))
    expect(pipelineNeeds(tpl('tpl_sfx'))).toEqual(expect.arrayContaining(['llm', 'elevenlabs']))
    expect(pipelineNeeds(tpl('tpl_sfx'))).not.toContain('meshy')
  })

  it('hat, asset’in kendi hattından da bulunur', () => {
    const p = { ...project, assets: [{ ...project.assets[0], id: 'A1', kind: 'animation', pipelineId: 'tpl_anim_kimodo' } as never] }
    expect(neededBy(p, { assetIds: ['A1'] })).toEqual(expect.arrayContaining(['kimodo', 'blender']))
  })
})

describe('durum', () => {
  it('anahtarlar, Blender yolu, ComfyUI ve Unreal ayarlardan okunur', () => {
    expect(needState('meshy').ok).toBe(false)
    expect(needState('blender')).toMatchObject({ ok: false, why: expect.stringMatching(/girilmemiş/) })
    fs.writeFileSync(blender, '')
    settings.setSettings({
      secrets: { meshy: 'msy_x' },
      blenderPath: blender,
      comfyServers: [{ id: 'c', name: 'Bu bilgisayar', url: 'http://127.0.0.1:8188', enabled: true }] as never,
      ueProject: 'C:/P/P.uproject'
    })
    expect(needState('meshy').ok).toBe(true)
    expect(needState('blender').ok).toBe(true)
    expect(needState('comfyui').ok).toBe(true)
    expect(needState('unreal').ok).toBe(true)
    settings.setSettings({ blenderPath: path.join(tmp, 'yok.exe') })
    expect(needState('blender')).toMatchObject({ ok: false, why: expect.stringMatching(/bulunamadı/) })
  })

  it('OpenAI görsel / ses: yalnızca sohbet sunan uçlar sayılmaz, anahtarsız yerel sunucu sayılır', () => {
    settings.setSettings({
      llmProviders: [{ id: 'g', name: 'Gemini', kind: 'openai', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'm', vision: true }],
      providerKeys: { g: 'AIza' }
    })
    expect(needState('openai').ok).toBe(false)
    settings.setSettings({ llmProviders: [{ id: 'k', name: 'Kokoro', kind: 'openai', baseUrl: 'http://127.0.0.1:8880/v1', model: 'kokoro', vision: false }] })
    expect(needState('openai').ok).toBe(true)
  })

  it('Kimodo kurulu değilse eksikleri, dil modeli yoksa hangi görevlerin boşta olduğunu söyler', () => {
    expect(needState('kimodo')).toMatchObject({ ok: false, why: expect.stringMatching(/kurulu değil/) })
    expect(needState('llm')).toMatchObject({ ok: false, why: expect.stringMatching(/asistan, prompt, görsel denetim/) })
  })
})

describe('hat başlamadan önce', () => {
  it('eksik zorunlular bulunur; Unreal isteğe bağlıdır ve engellemez', () => {
    const miss = missingNeeds(project, { pipelineIds: ['tpl_anim_kimodo'] }).map((m) => m.id)
    expect(miss).toEqual(['blender', 'kimodo'])
    expect(needInfo('unreal').required).toBe(false)
  })

  it('her şey hazırsa eksik yok', () => {
    fs.writeFileSync(blender, '')
    settings.setSettings({ secrets: { elevenlabs: 'el', anthropic: 'sk-ant-api03-' + 'a'.repeat(40) }, blenderPath: blender })
    expect(missingNeeds(project, { pipelineIds: ['tpl_sfx'] })).toEqual([])
  })

  it('asistan / MCP / web için okunur metin ve hata', () => {
    const miss = missingNeeds(project, { pipelineIds: ['tpl_sfx'] })
    expect(miss.map((m) => m.id)).toEqual(['llm', 'elevenlabs'])
    const t = missingText(miss)!
    expect(t).toMatch(/Üretim başlamadı/)
    expect(t).toContain('ElevenLabs')
    expect(missingText([])).toBeNull()
    expect(() => assertNeeds(project, { pipelineIds: ['tpl_sfx'] })).toThrow(/ElevenLabs/)
  })

  it('her gereksinimin adı, ne işe yaradığı ve düzeltme yeri var', () => {
    for (const id of NEED_IDS) {
      const i = needInfo(id)
      expect(i.title && i.what && i.fixLabel, id).toBeTruthy()
    }
    expect(needInfo('meshy').fix).toEqual({ kind: 'connect', service: 'meshy' })
    expect(needInfo('kimodo').fix).toEqual({ kind: 'kimodo' })
  })
})

describe('yapay zekâ motoru', () => {
  it('kurulu olmayan CLI “kurulu değil”, giriş yapılmamış olan “giriş yapılmamış” diye bildirilir', async () => {
    cli.status = [
      { engine: 'claude', name: 'Claude Code', installed: false, loggedIn: false, install: '' },
      { engine: 'codex', name: 'Codex', installed: true, loggedIn: false, install: '' }
    ]
    const e = await engineStates()
    expect(e['claude-code']).toMatchObject({ ok: false, why: expect.stringMatching(/kurulu değil/) })
    expect(e.codex).toMatchObject({ ok: false, why: expect.stringMatching(/giriş yapılmamış/) })
  })

  it('kayıtlı motor hazır değilse hazır olan ilki seçilir; hiçbiri hazır değilse kayıtlı kalır', () => {
    const st = { 'claude-code': { ok: false }, codex: { ok: true }, api: { ok: true } }
    expect(usableEngine('claude-code', st)).toBe('codex')
    expect(usableEngine('api', st)).toBe('api')
    expect(usableEngine('claude-code', { 'claude-code': { ok: false }, codex: { ok: false }, api: { ok: false } })).toBe('claude-code')
    expect(usableEngine('codex', null)).toBe('codex')
  })
})
