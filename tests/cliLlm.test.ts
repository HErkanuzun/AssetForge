// SPDX-License-Identifier: AGPL-3.0-only
// Bu bilgisayardaki CLI'yı dil modeli olarak kullanma: şema, geçmiş, argümanlar, giriş durumu ve hata mesajları
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { claudeArgs, cliError, codexArgs, extractJson, flattenForCodex, parseEvents, parseLogin, strictSchema, stripNulls, toolProtocol, transcript, type Block } from '../src/main/ai/cli'
import { findKey } from '../src/main/connect'
import type { LlmProvider } from '../src/shared/types'

const claude: LlmProvider = { id: 'cli_claude', name: 'Claude Code', kind: 'cli', cli: 'claude', baseUrl: '', model: '', vision: true }
const img = (data = 'AAAA'): Block => ({ type: 'image', source: { type: 'base64', media_type: 'image/png', data } })

describe('CLI dil modeli', () => {
  it('Codex için katı şema: tüm alanlar zorunlu, isteğe bağlılar null alabilir, desteklenmeyen kısıtlar atılır', () => {
    const s = strictSchema({
      $schema: 'x',
      type: 'object',
      properties: { a: { type: 'string', minLength: 1 }, b: { type: 'array', items: { type: 'object', properties: { c: { type: 'number' } } }, maxItems: 3 } },
      required: ['a']
    })
    expect(s).toEqual({
      type: 'object',
      properties: {
        a: { type: 'string' },
        b: {
          anyOf: [{ type: 'array', items: { type: 'object', properties: { c: { anyOf: [{ type: 'number' }, { type: 'null' }] } }, required: ['c'], additionalProperties: false } }, { type: 'null' }]
        }
      },
      required: ['a', 'b'],
      additionalProperties: false
    })
    // "title" gibi kısıt adları alan adı olarak korunur
    expect((strictSchema({ type: 'object', properties: { title: { type: 'string' } }, required: ['title'] }) as { required: string[] }).required).toEqual(['title'])
    expect(stripNulls({ a: 1, b: null, c: [{ d: null, e: 2 }] })).toEqual({ a: 1, c: [{ e: 2 }] })
  })

  it('geçmiş tek içeriğe çevrilir: araç çağrıları ve sonuçları okunur, yalnızca son görseller gider', () => {
    const blocks = transcript(
      [
        { role: 'user', content: [img('old'), { type: 'text', text: 'Bir kılıç yap' }] },
        {
          role: 'assistant',
          content: [
            { type: 'thinking', thinking: 'gizli' },
            { type: 'text', text: 'Soruyorum' },
            { type: 'tool_use', id: 't1', name: 'ask_question', input: { question: 'Renk?' } }
          ]
        },
        { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: 'kırmızı' }, img('new')] }
      ],
      1
    )
    const text = blocks.map((b) => (b.type === 'text' ? String(b.text) : `<${b.type}>`)).join('\n')
    expect(text).toContain('## USER')
    expect(text).toContain('[you requested action ask_question (id t1) with {"question":"Renk?"}]')
    expect(text).toContain('[ACTION RESULT for t1]\nkırmızı')
    expect(text).toContain('[image omitted]')
    expect(text).not.toContain('gizli')
    expect(blocks.filter((b) => b.type === 'image')).toEqual([img('new')])
    expect(text.trim().endsWith('Write your next turn as the assistant.')).toBe(true)
  })

  it('araç protokolü adları ve şemaları listeler', () => {
    const t = toolProtocol([{ name: 'set_kit', description: 'Kiti yazar', input_schema: { type: 'object', properties: { items: { type: 'array' } } } }])
    expect(t).toContain('## action: set_kit')
    expect(t).toContain('"actions"')
    expect(t).toContain('{"type":"object","properties":{"items":{"type":"array"}}}')
  })

  it('Claude Code: kişisel ayarlar ve araçlar kapalı, oturum kaydedilmez; şema ve model verilir', () => {
    const a = claudeArgs({ ...claude, model: 'sonnet' }, 'C:/t/system.md', '{"type":"object"}')
    expect(a).toEqual(expect.arrayContaining(['-p', '--safe-mode', '--strict-mcp-config', '--no-session-persistence']))
    expect(a[a.indexOf('--tools') + 1]).toBe('')
    expect(a[a.indexOf('--system-prompt-file') + 1]).toBe('C:/t/system.md')
    expect(a[a.indexOf('--model') + 1]).toBe('sonnet')
    expect(a[a.indexOf('--json-schema') + 1]).toBe('{"type":"object"}')
    expect(claudeArgs(claude, 'x')).not.toContain('--model')
  })

  it('Codex: kullanıcı ayarı yok sayılır, salt okunur; görev standart girdiden, görseller en sonda', () => {
    const a = codexArgs({ ...claude, cli: 'codex' }, 'C:/t', 'C:/t/last.txt', 'C:/t/schema.json', ['C:/t/a.png', 'C:/t/b.png'])
    expect(a.slice(0, 2)).toEqual(['exec', '--skip-git-repo-check'])
    expect(a).toEqual(expect.arrayContaining(['--ephemeral', '--ignore-user-config', '--output-schema', 'C:/t/schema.json']))
    expect(a[a.indexOf('-s') + 1]).toBe('read-only')
    expect(a.slice(a.indexOf('-'))).toEqual(['-', '-i', 'C:/t/a.png', '-i', 'C:/t/b.png'])
  })

  it('Codex için içerik: görseller dosyaya yazılır, PDF okunamaz notu düşülür', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'af-cli-test-'))
    try {
      const r = flattenForCodex([{ type: 'text', text: 'bak' }, img(Buffer.from('png').toString('base64')), { type: 'document', title: 'GDD.pdf', source: {} }], dir)
      expect(r.images).toHaveLength(1)
      expect(fs.readFileSync(r.images[0], 'utf8')).toBe('png')
      expect(r.text).toBe('bak\n[image 1 attached]\n[document "GDD.pdf" could not be attached: this connection reads only text and images]')
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('yanıt ve olay ayrıştırma', () => {
    expect(extractJson('Tamam:\n```json\n{"a":1}\n```')).toEqual({ a: 1 })
    expect(extractJson('önce {"b":2} sonra')).toEqual({ b: 2 })
    const ev = parseEvents('{"type":"system","subtype":"init"}\nyarım {\n{"type":"result","structured_output":{"ok":true}}\n')
    expect(ev.map((e) => e.type)).toEqual(['system', 'result'])
  })

  it('giriş durumu: Claude Code JSON, Codex metin', () => {
    expect(parseLogin('claude', { code: 0, stdout: '{"loggedIn": true, "authMethod": "claude.ai"}', stderr: '' })).toEqual({ loggedIn: true, method: 'Claude hesabı' })
    expect(parseLogin('claude', { code: 1, stdout: '{"loggedIn": false}', stderr: '' })).toEqual({ loggedIn: false, method: undefined })
    expect(parseLogin('codex', { code: 0, stdout: 'Logged in using ChatGPT\n', stderr: '' })).toEqual({ loggedIn: true, method: 'ChatGPT' })
    expect(parseLogin('codex', { code: 1, stdout: '', stderr: 'Not logged in' })).toEqual({ loggedIn: false })
  })

  it('hata mesajları: giriş yok, kullanım sınırı, diğerleri', () => {
    expect(cliError('claude', 'Invalid API key · Please run /login', 1).message).toMatch(/giriş yapılmamış.*Giriş yap/)
    expect(cliError('codex', 'You have hit your usage limit', 1).message).toMatch(/^Codex: kullanım sınırı doldu/)
    expect(cliError('claude', 'boom', 2).message).toBe('Claude Code hata verdi (kod 2): boom')
  })

  it('hızlı bağlantı abonelik token’ını (sk-ant-oat…) API anahtarı sanmaz', () => {
    expect(findKey('anthropic', `sk-ant-oat01-${'x'.repeat(40)}`)).toBeNull()
    expect(findKey('anthropic', `sk-ant-api03-${'x'.repeat(40)}`)).toBe(`sk-ant-api03-${'x'.repeat(40)}`)
  })
})
