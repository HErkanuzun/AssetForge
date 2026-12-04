// SPDX-License-Identifier: AGPL-3.0-only
// Kapanış koruması: neyin yarıda kalacağının listesi, süren isteklerin izlenmesi (kısa ve kullanıcıyı bekleyen
// istekler sayılmaz) ve "İşler bitince kapat" seçeneğinin ne zaman sunulduğu
import { describe, expect, it } from 'vitest'
import { areaLabel, beginCall, canWaitFor, describeBusy, longCalls, type BusyState } from '../src/main/closeGuard'

const idle: BusyState = { running: 0, queued: 0, build: false, trailer: false, calls: [], deferred: 0, unsaved: false }

describe('close guard', () => {
  it('lets the app close without asking when nothing is running', () => {
    expect(describeBusy(idle)).toEqual([])
    expect(canWaitFor(idle)).toBe(false)
  })

  it('lists running and queued jobs, builds, waiting jobs, long tasks and an unsaved change', () => {
    const lines = describeBusy({ running: 2, queued: 3, build: true, trailer: true, calls: ['music:ai', 'music:ue', 'comfy:generate'], deferred: 4, unsaved: true })
    expect(lines.map((l) => l.kind)).toEqual(['running', 'queued', 'deferred', 'build', 'trailer', 'task', 'task', 'unsaved'])
    const text = lines.map((l) => l.text)
    expect(text[0]).toMatch(/2/)
    expect(text[1]).toMatch(/3/)
    expect(text[2]).toMatch(/4/)
    expect(text.some((l) => l.startsWith(areaLabel('music:ai')) && l.includes('2'))).toBe(true)
    expect(text.some((l) => l.startsWith('ComfyUI'))).toBe(true)
    expect(canWaitFor({ ...idle, running: 1 })).toBe(true)
    expect(canWaitFor({ ...idle, calls: ['ue:send'] })).toBe(true)
    expect(canWaitFor({ ...idle, unsaved: true })).toBe(false)
  })

  it('counts only tasks that have run for a while and are not quick or waiting on the user', () => {
    const t0 = 1_000_000
    const a = beginCall('uistudio:ue', t0)
    const b = beginCall('dialog:open', t0)
    const c = beginCall('settings:get', t0)
    const d = beginCall('agent:send', t0 + 900)
    expect(longCalls(1000, t0 + 500)).toEqual([])
    expect(longCalls(1000, t0 + 1500)).toEqual(['uistudio:ue'])
    expect(longCalls(1000, t0 + 2000)).toEqual(['uistudio:ue', 'agent:send'])
    a()
    d()
    b()
    c()
    expect(longCalls(1000, t0 + 5000)).toEqual([])
  })

  it('names the area of a task, with a fallback for unknown ones', () => {
    expect(areaLabel('comfy:generate')).toBe('ComfyUI')
    expect(areaLabel('zzz:thing').length).toBeGreaterThan(0)
  })
})
