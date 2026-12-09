// SPDX-License-Identifier: AGPL-3.0-only
// Anlık bağlantı kopması ücretli bir Meshy görevini düşürmemeli: görev Meshy'de sürerken tek bir "fetch failed" işi
// bitiriyordu (kredi ödenmiş, sonuç kayıp). Okumalar yinelenir; görev açan POST yalnızca istek sunucuya hiç gitmediyse.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir(), isPackaged: false }, safeStorage: { isEncryptionAvailable: () => false } }))
vi.mock('../src/main/settings', () => ({ getSecret: () => 'test-key', getSettings: () => ({}) }))

const { createTask, getTask, waitTask } = await import('../src/main/providers/meshy')
const { downloadTo, isNetworkError, requestNeverSent } = await import('../src/main/util')

const netError = (code: string) => new TypeError('fetch failed', { cause: Object.assign(new Error(code), { code }) })
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })

let fetchMock: ReturnType<typeof vi.fn>
beforeEach(() => {
  vi.useFakeTimers()
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

/** Sözü bekler, bu sırada sahte saatteki bekleme sürelerini ilerletir */
async function settle<T>(p: Promise<T>): Promise<T> {
  const state: { done: boolean; v?: T; e?: unknown; failed?: boolean } = { done: false }
  p.then(
    (v) => Object.assign(state, { done: true, v }),
    (e) => Object.assign(state, { done: true, e, failed: true })
  )
  for (let i = 0; i < 400; i++) {
    if (state.done) break
    await vi.advanceTimersByTimeAsync(5000)
  }
  if (!state.done) throw new Error('bitmedi')
  if (state.failed) throw state.e
  return state.v as T
}

describe('ağ hatası sınıflandırma', () => {
  it('bağlantı kopması ağ hatasıdır, iptal değildir', () => {
    expect(isNetworkError(netError('ECONNRESET'))).toBe(true)
    expect(isNetworkError(new TypeError('fetch failed'))).toBe(true)
    expect(isNetworkError(Object.assign(new Error('x'), { name: 'AbortError' }))).toBe(false)
    expect(isNetworkError(new Error('Meshy hatası (400)'))).toBe(false)
  })
  it('istek sunucuya hiç gitmediyse (DNS, ret) yinelemek güvenli', () => {
    expect(requestNeverSent(netError('ENOTFOUND'))).toBe(true)
    expect(requestNeverSent(netError('ECONNREFUSED'))).toBe(true)
    expect(requestNeverSent(netError('ECONNRESET'))).toBe(false)
  })
})

describe('Meshy istekleri', () => {
  it('görev okuması bağlantı koptuğunda yeniden denenir', async () => {
    fetchMock.mockRejectedValueOnce(netError('ECONNRESET')).mockResolvedValueOnce(ok({ id: 't1', status: 'IN_PROGRESS', progress: 40 }))
    const t = await settle(getTask('image-to-3d', 't1'))
    expect(t.progress).toBe(40)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('görev açan POST, istek sunucuya ulaşmış olabilirse yinelenmez (çift ücret yok)', async () => {
    fetchMock.mockRejectedValueOnce(netError('ECONNRESET')).mockResolvedValueOnce(ok({ result: 'dup' }))
    await expect(settle(createTask('image-to-3d', { image_url: 'x' }))).rejects.toThrow('fetch failed')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('görev açan POST, DNS hatasında (istek gitmedi) yinelenir', async () => {
    fetchMock.mockRejectedValueOnce(netError('ENOTFOUND')).mockResolvedValueOnce(ok({ result: 'task9' }))
    await expect(settle(createTask('image-to-3d', { image_url: 'x' }))).resolves.toBe('task9')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('bekleme, uzun bağlantı kopmasında görevi bırakmaz; görev bitince sonucu alır', async () => {
    const notes: string[] = []
    // İstek içi yinelemeleri (6 deneme) aşan bir kopma, sonra görev bitmiş
    for (let i = 0; i < 8; i++) fetchMock.mockRejectedValueOnce(netError('ECONNRESET'))
    fetchMock.mockResolvedValueOnce(ok({ id: 't2', status: 'SUCCEEDED', progress: 100, consumed_credits: 30 }))
    const t = await settle(waitTask('image-to-3d', 't2', (_, n) => notes.push(n)))
    expect(t.status).toBe('SUCCEEDED')
    expect(notes.some((n) => /bağlantı koptu|connection lost/.test(n))).toBe(true)
  })

  it('kalıcı hata (400) beklenmeden iletilir', async () => {
    fetchMock.mockResolvedValueOnce(new Response('bad', { status: 400 }))
    await expect(settle(getTask('image-to-3d', 't3'))).rejects.toThrow('(400)')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('downloadTo', () => {
  it('bağlantı kopmasında yeniden indirir', async () => {
    const dest = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'forge-dl-')), 'a', 'm.glb')
    fetchMock.mockRejectedValueOnce(netError('ECONNRESET')).mockResolvedValueOnce(new Response('glb!', { status: 200 }))
    await settle(downloadTo('https://example.invalid/m.glb', dest))
    expect(fs.readFileSync(dest, 'utf8')).toBe('glb!')
  })
})
