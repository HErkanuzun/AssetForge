// SPDX-License-Identifier: AGPL-3.0-only
// Hesapsız deneme kuralları: hak harcayan her kanal ana süreçte gerçekten var (yazım hatası denetimsiz kalmasın),
// kaydetme / dışa aktarma / hesap gibi işlemler ücretsiz. Sayacın kendisi: tests/account.test.ts.
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { GUEST_TRIAL, TRIAL_CHANNELS, WEB_GUEST_PROJECTS, trialCost, trialLeft } from '../src/shared/trial'

const main = fs.readFileSync(path.join(__dirname, '..', 'src', 'main', 'index.ts'), 'utf8')
const channels = new Set([...main.matchAll(/handle\('([\w:]+)'/g)].map((m) => m[1]))

describe('hesapsız deneme', () => {
  it('hak harcayan her kanal ana süreçte tanımlı', () => {
    expect(channels.size).toBeGreaterThan(100)
    for (const c of TRIAL_CHANNELS) expect(channels.has(c), c).toBe(true)
  })

  it('üretim ve yapay zekâ bir hak; kaydetme, dışa aktarma, hesap, ayarlar ve testler ücretsiz', () => {
    for (const c of ['run:start', 'brief:send', 'design:generate', 'pixel:sprite', 'agent:send']) expect(trialCost(c)).toBe(1)
    for (const c of [
      'project:save',
      'project:load',
      'settings:set',
      'account:signUp',
      'account:guest',
      'gamedata:exportUe',
      'ue:status',
      'test:claude',
      'llm:test',
      'run:cancel',
      'update:check',
      'cloud:sync'
    ])
      expect(trialCost(c), c).toBe(0)
    // Hesap ve güncelleme işlemleri girişten önce de açık: hiçbiri hak harcamaz
    for (const c of channels) if (/^(account|update|diag|cloud|remote):/.test(c)) expect(trialCost(c), c).toBe(0)
  })

  it('kalan hak', () => {
    expect(GUEST_TRIAL).toBeGreaterThanOrEqual(5)
    expect(WEB_GUEST_PROJECTS).toBeGreaterThanOrEqual(1)
    expect(trialLeft(undefined)).toBe(Infinity)
    expect(trialLeft({ used: 3, limit: 10 })).toBe(7)
    expect(trialLeft({ used: 12, limit: 10 })).toBe(0)
  })
})
