// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest'
import { CLOUD_SETTINGS_KEYS, jsonBytes, pickCloudSettings, sanitizeProject } from '../src/shared/cloudData'
import type { Project, SettingsPublic } from '../src/shared/types'

const project = (extra: Record<string, unknown> = {}): Project => ({ version: 1, rev: 7, name: 'Demo', bible: {}, assets: [], pipelines: [], ...extra }) as unknown as Project

describe('sanitizeProject', () => {
  it('drops the session revision', () => {
    const { data } = sanitizeProject(project())
    expect('rev' in data).toBe(false)
    expect(data.name).toBe('Demo')
  })

  it('removes secret-named fields but keeps flags and empty values', () => {
    const p = project({ pipelines: [{ id: 'p', nodes: [{ params: { api_key: 'abc', token: 'x', apiKey: 'y', useToken: true, password: '' } }] }] })
    const { data, dropped } = sanitizeProject(p)
    const params = (data as unknown as { pipelines: { nodes: { params: Record<string, unknown> }[] }[] }).pipelines[0].nodes[0].params
    expect(params).toEqual({ useToken: true, password: '' })
    expect(dropped).toEqual(expect.arrayContaining(['pipelines.0.nodes.0.params.api_key', 'pipelines.0.nodes.0.params.token', 'pipelines.0.nodes.0.params.apiKey']))
  })

  it('blanks values that look like keys, embedded files and huge strings', () => {
    const p = project({
      notes: 'sk-ant-api03-abcdefghijklmnop',
      hf: 'hf_abcdefghijklmnop',
      jwt: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3OCJ9.sig',
      img: 'data:image/png;base64,AAAA',
      log: 'x'.repeat(200_001),
      plain: 'a normal sentence'
    })
    const { data, dropped } = sanitizeProject(p)
    const d = data as unknown as Record<string, string>
    expect([d.notes, d.hf, d.jwt, d.img, d.log]).toEqual(['', '', '', '', ''])
    expect(d.plain).toBe('a normal sentence')
    expect(dropped).toHaveLength(5)
  })

  it('strips credential lines from header text and keeps the rest', () => {
    const p = project({ headers: 'Accept: application/json\nAuthorization: Bearer abc\nX-Api-Key: k\nX-Trace: 1' })
    const { data } = sanitizeProject(p)
    expect((data as unknown as { headers: string }).headers).toBe('Accept: application/json\nX-Trace: 1')
  })

  it('does not mutate the input', () => {
    const p = project({ token: 'secret-value' })
    sanitizeProject(p)
    expect((p as unknown as { token: string }).token).toBe('secret-value')
    expect(p.rev).toBe(7)
  })
})

describe('pickCloudSettings', () => {
  it('keeps only preference keys', () => {
    const s = {
      language: 'tr',
      claudeModel: 'claude-sonnet-5-5',
      projectDir: 'D:/secret/path',
      blenderPath: 'C:/Blender/blender.exe',
      hasKeys: { anthropic: true },
      comfyServers: [{ id: 'a', url: 'http://x' }],
      commercialMode: true
    } as unknown as Partial<SettingsPublic>
    expect(pickCloudSettings(s)).toEqual({ language: 'tr', claudeModel: 'claude-sonnet-5-5', commercialMode: true })
  })

  it('never lists machine paths or secrets as cloud keys', () => {
    for (const k of CLOUD_SETTINGS_KEYS) expect(k).not.toMatch(/dir|path|home|key|token|server|url|secret/i)
  })
})

describe('jsonBytes', () => {
  it('counts UTF-8 bytes', () => {
    expect(jsonBytes({ a: 'ğ' })).toBe(JSON.stringify({ a: 'ğ' }).length + 1)
  })
})
