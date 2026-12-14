// SPDX-License-Identifier: AGPL-3.0-only
// Harita Masası → Unreal: harita kendi seviyesine gider; kullanıcının seviyesine sormadan / yanlışlıkla kurulmaz.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultBible, defaultProject } from '../src/shared/templates'
import type { Project } from '../src/shared/types'
import { newMap } from '../src/shared/worldMap'

const ue = vi.hoisted(() => ({ calls: [] as string[], own: '', state: {} as Record<string, unknown> }))
vi.mock('../src/main/integrations/ue', () => ({
  saveDirtyIn: async () => [],
  runInUe: async (code: string) => {
    const [, name, b64] = /^(LV|MP) = json\.loads\(base64\.b64decode\("([^"]+)"/m.exec(code)!
    const p = JSON.parse(Buffer.from(b64, 'base64').toString('utf8')) as { action?: string; own?: string }
    ue.calls.push(name === 'MP' ? 'kur' : p.action!)
    if (p.own) ue.own = p.own
    const r = name === 'MP' ? { notes: [], errors: [], landscape: 'L', helper: true, actors: 3 } : { ...ue.state, ...(p.action === 'save' ? { saved: true } : {}) }
    return { success: true, result: '', output: `FORGE_RESULT ${JSON.stringify(r)}\n`, via: 'mcp' }
  }
}))
const { saveMapRasters, sendMapToUe } = await import('../src/main/world/maps')

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'af-maplevel-'))
const bible = defaultBible()
bible.technical.ueContentRoot = '/Game/K'
const map = { ...newMap('Kül', { sizeM: 500, heightM: 100, res: 127 }), id: 'm1' }
const project: Project = { ...defaultProject('T'), bible, maps: [map, { ...map, id: 'm2', name: 'Ayaz' }] }
saveMapRasters(dir, map.id, map.res, new Uint16Array(map.res * map.res).fill(30000), null)
const MINE = { level: '/Game/Maps/Benim', name: 'Benim', actors: 9, unsaved: false, playing: false, maps: [], overlap: [], ownExists: false }

beforeEach(() => Object.assign(ue, { calls: [], own: '', state: MINE }))
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))

describe('haritanın kurulacağı seviye', () => {
  it('varsayılan: kendi seviyesi oluşturulur, kurulur, kaydedilir', async () => {
    ue.state = { ...MINE, level: '/Game/K/Maps/Kul/L_Kul', result: 'created', unsaved: true }
    const r = await sendMapToUe(dir, project, 'm1')
    expect([ue.calls, ue.own]).toEqual([['own', 'kur', 'save'], '/Game/K/Maps/Kul/L_Kul'])
    expect([r.level, r.created, r.saved]).toEqual(['/Game/K/Maps/Kul/L_Kul', true, true])
  })

  it('kendi seviyesinde kullanıcının kaydedilmemiş değişikliği varsa güncellenir ama kaydedilmez', async () => {
    ue.state = { ...MINE, level: '/Game/K/Maps/Kul/L_Kul', result: 'open', unsaved: true }
    expect((await sendMapToUe(dir, project, 'm1')).saved).toBe(false)
    expect(ue.calls).toEqual(['own', 'kur'])
  })

  it('açık seviyede kaydedilmemiş değişiklik ya da çalışan oyun varsa hiçbir şey kurulmaz', async () => {
    ue.state = { ...MINE, result: 'unsaved', unsaved: true }
    await expect(sendMapToUe(dir, project, 'm1')).rejects.toThrow(/Benim/)
    ue.state = { ...MINE, result: 'playing', playing: true }
    await expect(sendMapToUe(dir, project, 'm1')).rejects.toThrow(/Play/)
    expect(ue.calls).not.toContain('kur')
  })

  it('açık seviyeye: onaylanan seviye değişmişse ya da başka harita varsa kurulmaz, kurulunca seviye kaydedilmez', async () => {
    await expect(sendMapToUe(dir, project, 'm1', { target: 'open', openLevel: '/Game/Maps/Eski' })).rejects.toThrow(/Benim/)
    ue.state = { ...MINE, maps: ['m2'], overlap: ['m2'] }
    await expect(sendMapToUe(dir, project, 'm1', { target: 'open', openLevel: MINE.level })).rejects.toThrow(/Ayaz/)
    expect(ue.calls).not.toContain('kur')
    Object.assign(ue, { calls: [], state: MINE })
    const r = await sendMapToUe(dir, project, 'm1', { target: 'open', openLevel: MINE.level })
    expect([ue.calls, r.level, r.saved]).toEqual([['status', 'here', 'kur'], MINE.level, false])
  })
})
