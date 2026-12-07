// SPDX-License-Identifier: AGPL-3.0-only
// Web'den istenen üretim: sahte bir Supabase (Auth + bulut + iş kuyruğu RPC'leri) ile masaüstünün kendini bildirmesi,
// işi alması, projeyi bu bilgisayara indirmesi ya da eşitlemesi, üretimi başlatması, ilerleme ve sonucu yazması;
// kapalıyken iş almaması, hatalı işin "başarısız" yazılması, sunucuda kuyruk yokken sessiz kalması.
// SQL'in kendisi: server/remote.sql (PGlite ile ayrıca denetlenir). Ortak yardımcılar: src/shared/remote.ts
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// Ev klasörü bir bağlantı (junction / symlink) üzerinden verilir: CI'daki kısa adlı (RUNNER~1) geçici klasör ya da
// başka yere yönlendirilmiş Belgeler gibi, gerçek yolu (realpath) bağ anahtarından farklı olan bir klasör
const realHome = fs.mkdtempSync(path.join(os.tmpdir(), 'af-remote-'))
const home = `${realHome}-link`
fs.symlinkSync(realHome, home, 'junction')
vi.mock('electron', () => ({
  app: { getPath: () => home, isPackaged: false, getVersion: () => '0.57.0' },
  safeStorage: { isEncryptionAvailable: () => false }
}))

import * as account from '../src/main/account/account'
import * as cloud from '../src/main/account/cloud'
import * as remote from '../src/main/account/remote'
import { loadProject, saveProject } from '../src/main/project'
import { cleanRunPayload, pickDevice, REMOTE_MAX_ASSETS, summarize, toRemoteDevice, toRemoteJob } from '../src/shared/remote'
import { defaultProject } from '../src/shared/templates'
import type { Job, Project, RemoteState } from '../src/shared/types'

// --- Sahte Supabase -------------------------------------------------------------------------------------------
interface Row {
  id: string
  owner: string
  name: string
  data: Project
  rev: number
}
interface JobRow {
  id: string
  user_id: string
  project_id: string
  device_id: string | null
  kind: string
  payload: Record<string, unknown>
  status: string
  result: unknown
  error: string | null
  created_at: string
  updated_at: string
}
const KEY = 'pk_test_remote'
const S = {
  users: new Map<string, { id: string; email: string; password: string }>(),
  access: new Map<string, string>(),
  projects: new Map<string, Row>(),
  devices: new Map<string, { id: string; user: string; name: string; version: string; accepts: boolean }>(),
  jobs: [] as JobRow[],
  updates: [] as { status: string; result: unknown; error: string | null }[],
  noRemote: false,
  n: 0
}
const uuid = () => `00000000-0000-4000-8000-${String(++S.n).padStart(12, '0')}`
const authUser = (u: { id: string; email: string }) => ({
  id: u.id,
  email: u.email,
  created_at: '2026-01-01T00:00:00Z',
  email_confirmed_at: '2026-01-01T00:00:00Z',
  user_metadata: {},
  identities: [{}]
})

function jobJson(j: JobRow) {
  return { ...j, project_name: S.projects.get(j.project_id)?.name ?? '', device_name: j.device_id ? (S.devices.get(j.device_id)?.name ?? null) : null }
}

function rpc(fn: string, b: Record<string, unknown>, uid: string): [number, unknown] {
  if (S.noRemote && (fn.startsWith('af_remote') || fn.startsWith('af_device'))) return [404, { code: 'PGRST202', message: `Could not find the function public.${fn}` }]
  const mineProject = (id: unknown) => {
    const r = S.projects.get(String(id))
    return r && r.owner === uid ? r : undefined
  }
  switch (fn) {
    case 'af_checkin':
      return [200, { role: 'user', usage_stats: false, name: '' }]
    case 'af_projects_list':
      return [200, [...S.projects.values()].filter((r) => r.owner === uid).map((r) => ({ id: r.id, name: r.name, rev: r.rev, bytes: 10, source: 'web', created_at: '', updated_at: '' }))]
    case 'af_project_get': {
      const r = mineProject(b.p_id)
      if (!r) return [400, { code: 'P0002', message: 'project not found' }]
      return [200, { id: r.id, name: r.name, rev: r.rev, data: structuredClone(r.data), updated_at: '' }]
    }
    case 'af_project_save': {
      const r = mineProject(b.p_id)
      if (!r) return [400, { code: 'P0002', message: 'project not found' }]
      if (b.p_base_rev !== r.rev) return [200, { id: r.id, rev: r.rev, conflict: true, created: false }]
      r.data = structuredClone(b.p_data as Project)
      r.rev++
      return [200, { id: r.id, rev: r.rev, conflict: false, created: false }]
    }
    case 'af_device_hello': {
      const old = S.devices.get(String(b.p_device))
      if (old && old.user !== uid) return [400, { code: '42501', message: 'device belongs to another account' }]
      S.devices.set(String(b.p_device), { id: String(b.p_device), user: uid, name: String(b.p_name), version: String(b.p_version), accepts: b.p_accepts === true })
      return [200, null]
    }
    case 'af_devices_list':
      return [
        200,
        [...S.devices.values()].filter((d) => d.user === uid).map((d) => ({ id: d.id, name: d.name, app_version: d.version, accepts: d.accepts, last_seen: new Date().toISOString(), online: true }))
      ]
    case 'af_remote_claim': {
      const j = S.jobs.find((x) => x.user_id === uid && x.status === 'queued' && (!x.device_id || x.device_id === b.p_device))
      if (!j) return [200, null]
      Object.assign(j, { status: 'running', device_id: String(b.p_device), updated_at: new Date().toISOString() })
      return [200, jobJson(j)]
    }
    case 'af_remote_update': {
      const j = S.jobs.find((x) => x.id === b.p_id && x.user_id === uid && x.device_id === b.p_device && x.status === 'running')
      if (!j) return [200, false]
      S.updates.push({ status: String(b.p_status), result: b.p_result, error: (b.p_error as string) ?? null })
      Object.assign(j, { status: b.p_status, result: b.p_result ?? j.result, error: b.p_error ?? null })
      return [200, true]
    }
    case 'af_remote_list':
      return [200, S.jobs.filter((x) => x.user_id === uid).map(jobJson)]
    case 'af_remote_cancel': {
      const j = S.jobs.find((x) => x.id === b.p_id && x.user_id === uid && x.status === 'queued')
      if (j) j.status = 'canceled'
      return [200, !!j]
    }
  }
  return [404, { code: 'PGRST202', message: `Could not find the function public.${fn}` }]
}

function handle(method: string, url: string, body: Record<string, unknown>, auth: string | undefined, apikey: string | undefined): [number, unknown] {
  if (apikey !== KEY) return [401, { message: 'Invalid API key' }]
  const route = `${method} ${url.split('?')[0]}`
  if (route === 'POST /auth/v1/token') {
    const u = [...S.users.values()].find((x) => x.email === body.email)
    if (!u || u.password !== body.password) return [400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' }]
    const a = `at_${++S.n}`
    S.access.set(a, u.id)
    return [200, { access_token: a, refresh_token: `rt_${S.n}`, expires_in: 3600, token_type: 'bearer', user: authUser(u) }]
  }
  if (route === 'POST /auth/v1/logout') return [204, null]
  if (route.startsWith('POST /rest/v1/rpc/')) {
    const uid = S.access.get(String(auth).replace('Bearer ', ''))
    if (!uid) return [401, { code: '28000', message: 'sign in first' }]
    return rpc(route.slice('POST /rest/v1/rpc/'.length), body, uid)
  }
  return [404, { message: 'not found' }]
}

let server: http.Server
beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (d) => (raw += d))
    req.on('end', () => {
      const [status, body] = handle(req.method!, req.url!, raw ? JSON.parse(raw) : {}, req.headers.authorization, req.headers.apikey as string)
      res.writeHead(status, { 'content-type': 'application/json' }).end(body === null ? '' : JSON.stringify(body))
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  process.env.FORGE_ACCOUNT_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  process.env.FORGE_ACCOUNT_KEY = KEY
})
afterAll(() => {
  server.close()
  delete process.env.FORGE_ACCOUNT_URL
  delete process.env.FORGE_ACCOUNT_KEY
  remote.stopRemote()
  cloud.stopCloud()
  account.shutdownAccount()
  fs.rmSync(home, { force: true })
  fs.rmSync(realHome, { recursive: true, force: true })
})

// --- Masaüstü tarafı ------------------------------------------------------------------------------------------
let openDir = ''
let cloudOn = true
let started: { dir: string; pipelineId: string; assetIds: string[]; project: Project }[] = []
let finished: { dir: string; done: string[] }[] = []
let notes: string[] = []
let states: RemoteState[] = []
let startFails = false

function fakeJobs(assetIds: string[]): Job[] {
  return assetIds.map((id, i) => ({
    id: `job_${i}_${id}`,
    pipelineId: 'pl',
    pipelineName: 'Hat',
    assetId: id,
    assetName: id,
    status: 'queued',
    createdAt: Date.now(),
    outDir: '',
    nodes: {},
    cost: { claudeUsd: 0, meshyCredits: 0, audioChars: 0 },
    warnings: []
  }))
}
let lastJobs: Job[] = []

/** Web'de açılmış bir bulut projesi: iki asset ve bir hat */
function webProject(name: string): Row {
  const p = defaultProject(name)
  const asset = (id: string, n: string) => ({
    id,
    name: n,
    kind: 'prop',
    category: '',
    subcategory: '',
    description: '',
    size: '',
    materials: '',
    variants: '',
    triBudget: 0,
    budgetNote: '',
    priority: ''
  })
  p.assets = [asset('hero', 'Kahraman'), asset('crate', 'Sandık')] as unknown as Project['assets']
  const row: Row = { id: uuid(), owner: 'u1', name, data: p, rev: 1 }
  S.projects.set(row.id, row)
  return row
}
function enqueue(project: Row, payload: Record<string, unknown>, device: string | null = null): JobRow {
  const j: JobRow = {
    id: uuid(),
    user_id: 'u1',
    project_id: project.id,
    device_id: device,
    kind: 'run',
    payload,
    status: 'queued',
    result: null,
    error: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  }
  S.jobs.push(j)
  return j
}

beforeEach(async () => {
  S.users.clear()
  S.access.clear()
  S.projects.clear()
  S.devices.clear()
  S.jobs = []
  S.updates = []
  S.noRemote = false
  started = []
  finished = []
  notes = []
  states = []
  startFails = false
  cloudOn = true
  remote.resetRemoteForTests()
  for (const f of ['cloud', 'account.json', 'remote.json', 'AssetForge']) fs.rmSync(path.join(home, f), { recursive: true, force: true })
  openDir = fs.mkdtempSync(path.join(home, 'open-'))
  S.users.set('u1', { id: 'u1', email: 'ayse@ornek.com', password: 'gizli-sifre' })
  cloud.initCloud({ enabled: () => cloudOn, dir: () => openDir, onPulled: () => undefined, emit: () => undefined })
  remote.initRemote({
    cloudOn: () => cloudOn,
    prepare: cloud.prepareCloudProject,
    start: (project, dir, pipelineId, assetIds) => {
      if (startFails) throw new Error('Pipeline bulunamadı')
      started.push({ dir, pipelineId, assetIds, project })
      lastJobs = fakeJobs(assetIds)
      return lastJobs
    },
    finished: (dir, done) => finished.push({ dir, done }),
    notify: (title, body) => notes.push(`${title}: ${body}`),
    emit: (s) => states.push(s)
  })
  remote.stopRemote() // testler yoklamayı kendisi çağırır
  await remote.remoteTick() // açılıştaki yoklama (önceki testin oturumuyla) bitsin
  await account.initAccount(() => undefined)
  await account.signInAccount('ayse@ornek.com', 'gizli-sifre')
  expect(account.accountState().status).toBe('signedIn')
  S.devices.clear()
  S.updates = []
  remote.resetRemoteForTests()
})

const pipelineOf = (r: Row) => r.data.pipelines[0].id
const finishAll = (status: Job['status'] = 'done') => {
  for (const j of lastJobs) remote.remoteOnJob({ ...j, status })
}
const settle = () => new Promise((r) => setTimeout(r, 60))

describe('web’den istenen üretim (masaüstü)', () => {
  it('yoklama bu bilgisayarı hesaba bildirir; durum "hazır" olur', async () => {
    await remote.remoteTick()
    const devs = [...S.devices.values()]
    expect(devs).toHaveLength(1)
    expect(devs[0]).toMatchObject({ user: 'u1', version: '0.57.0', accepts: true })
    expect(devs[0].name).toBe(os.hostname().slice(0, 60))
    expect(remote.remoteState()).toMatchObject({ available: true, enabled: true })
    // Aynı kimlik tekrar kullanılır
    await remote.remoteTick()
    expect(S.devices.size).toBe(1)
    expect((await remote.remoteDevices())[0].online).toBe(true)
  })

  it('bu bilgisayarda olmayan projeyi Belgeler/AssetForge altına indirir, üretir, sonucu ve durumu yazar', async () => {
    const row = webProject('Kırılma: Kayıp/Şehir')
    const job = enqueue(row, { pipelineId: pipelineOf(row), assetIds: ['hero', 'crate', 'yok'] })
    await remote.remoteTick()
    expect(started).toHaveLength(1)
    const dir = started[0].dir
    expect(path.dirname(dir)).toBe(path.join(home, 'AssetForge'))
    expect(path.basename(dir)).toBe('Kırılma  Kayıp Şehir')
    expect(loadProject(dir).name).toBe('Kırılma: Kayıp/Şehir')
    expect(fs.existsSync(path.join(dir, '.forge-cloud.json'))).toBe(true)
    expect(started[0].assetIds).toEqual(['hero', 'crate'])
    expect(job.status).toBe('running')
    expect(S.updates.at(-1)).toMatchObject({ status: 'running', result: { total: 2, done: 0 } })
    expect(remote.remoteState().active?.id).toBe(job.id)
    expect(notes.join()).toMatch(/indirildi/)
    // Bir asset biter: ilerleme yoklamada yazılır, iş sürüyor
    remote.remoteOnJob({ ...lastJobs[0], status: 'done' })
    await remote.remoteTick()
    expect(S.updates.at(-1)).toMatchObject({ status: 'running', result: { done: 1 } })
    expect(job.status).toBe('running')
    // Hepsi biter
    remote.remoteOnJob({ ...lastJobs[1], status: 'failed' })
    await settle()
    expect(job.status).toBe('done')
    expect(job.result).toMatchObject({
      total: 2,
      done: 1,
      failed: 1,
      assets: [
        { id: 'hero', name: 'Kahraman', status: 'done' },
        { id: 'crate', status: 'failed' }
      ]
    })
    expect(JSON.stringify(job.result)).not.toContain(home.slice(3))
    expect(finished).toEqual([{ dir, done: ['hero'] }])
    expect(remote.remoteState().active).toBeUndefined()
  })

  it('aynı proje ikinci kez istenince yeniden indirmez, web’deki değişikliği alır', async () => {
    const row = webProject('Proje')
    enqueue(row, { pipelineId: pipelineOf(row), assetIds: ['hero'] })
    await remote.remoteTick()
    finishAll()
    await settle()
    const dir = started[0].dir
    // Web'de asset adı değişti
    row.data.assets[0].name = 'Yeni Kahraman'
    row.rev++
    enqueue(row, { pipelineId: pipelineOf(row), assetIds: ['hero'] })
    await remote.remoteTick()
    expect(started).toHaveLength(2)
    expect(started[1].dir).toBe(dir)
    expect(started[1].project.assets.find((a) => a.id === 'hero')?.name).toBe('Yeni Kahraman')
    expect(fs.readdirSync(path.join(home, 'AssetForge'))).toHaveLength(1)
  })

  it('eski bağ (klasör yazılışı kayıtlı değil) da aynı klasörü kullanır, bulutta yeni kopya açmaz', async () => {
    const row = webProject('Eski')
    enqueue(row, { pipelineId: pipelineOf(row), assetIds: ['hero'] })
    await remote.remoteTick()
    finishAll()
    await settle()
    const dir = started[0].dir
    const store = path.join(home, 'cloud', 'links.json')
    const s = JSON.parse(fs.readFileSync(store, 'utf8'))
    for (const l of Object.values(s.links) as { dir?: string }[]) delete l.dir
    fs.writeFileSync(store, JSON.stringify(s))
    enqueue(row, { pipelineId: pipelineOf(row), assetIds: ['crate'] })
    await remote.remoteTick()
    expect(started).toHaveLength(2)
    expect(started[1].dir.toLowerCase()).toBe(dir.toLowerCase())
    expect(S.projects.size).toBe(1)
    expect(fs.readdirSync(path.join(home, 'AssetForge'))).toHaveLength(1)
  })

  it('aynı adlı dolu klasör varsa numaralı yeni klasör açar', async () => {
    fs.mkdirSync(path.join(home, 'AssetForge', 'Proje'), { recursive: true })
    fs.writeFileSync(path.join(home, 'AssetForge', 'Proje', 'not.txt'), 'başka şey')
    const row = webProject('Proje')
    enqueue(row, { pipelineId: pipelineOf(row), assetIds: ['hero'] })
    await remote.remoteTick()
    expect(path.basename(started[0].dir)).toBe('Proje (2)')
    expect(fs.readFileSync(path.join(home, 'AssetForge', 'Proje', 'not.txt'), 'utf8')).toBe('başka şey')
  })

  it('açık proje işin projesiyse onu kullanır', async () => {
    const row = webProject('Açık')
    saveProject(openDir, row.data)
    // Açık klasör buluta bağlı (işaret dosyası; ilk eşitlemede bağlanır)
    fs.writeFileSync(path.join(openDir, '.forge-cloud.json'), JSON.stringify({ id: row.id, userId: 'u1' }))
    await cloud.syncCloud()
    enqueue(row, { pipelineId: pipelineOf(row), assetIds: ['crate'] })
    await remote.remoteTick()
    expect(started[0].dir).toBe(openDir)
    expect(fs.existsSync(path.join(home, 'AssetForge'))).toBe(false)
  })

  it('kapalıyken iş almaz ve sunucuya "kabul etmiyor" bildirir; açınca alır', async () => {
    const row = webProject('Proje')
    const job = enqueue(row, { pipelineId: pipelineOf(row), assetIds: ['hero'] })
    const st = await remote.setRemoteEnabled(false)
    expect(st.enabled).toBe(false)
    expect([...S.devices.values()][0].accepts).toBe(false)
    expect(job.status).toBe('queued')
    expect(started).toHaveLength(0)
    await remote.setRemoteEnabled(true)
    expect(job.status).toBe('running')
  })

  it('bulut yedeği kapalıysa ya da çıkış yapılmışsa sunucuya hiç gitmez', async () => {
    cloudOn = false
    await remote.remoteTick()
    expect(S.devices.size).toBe(0)
    cloudOn = true
    await account.signOutAccount()
    await remote.remoteTick()
    expect(S.devices.size).toBe(0)
    expect(remote.remoteState().available).toBe(false)
  })

  it('hatalı iş başlatılamazsa "başarısız" yazılır ve sıradaki iş alınabilir', async () => {
    const row = webProject('Proje')
    const bad = enqueue(row, { pipelineId: 'pl_yok', assetIds: ['hero'] })
    await remote.remoteTick()
    expect(bad.status).toBe('failed')
    expect(bad.error).toMatch(/pl_yok/)
    const noAssets = enqueue(row, { pipelineId: pipelineOf(row), assetIds: ['yok1'] })
    await remote.remoteTick()
    expect(noAssets.status).toBe('failed')
    const junk = enqueue(row, { pipelineId: '../../x y', assetIds: [] })
    await remote.remoteTick()
    expect(junk.status).toBe('failed')
    startFails = true
    const thrown = enqueue(row, { pipelineId: pipelineOf(row), assetIds: ['hero'] })
    await remote.remoteTick()
    expect(thrown.status).toBe('failed')
    expect(thrown.error).toMatch(/Pipeline/)
    expect(started).toHaveLength(0)
    expect(remote.remoteState().active).toBeUndefined()
  })

  it('hiçbir asset üretilemezse iş "başarısız" biter', async () => {
    const row = webProject('Proje')
    const job = enqueue(row, { pipelineId: pipelineOf(row), assetIds: ['hero'] })
    await remote.remoteTick()
    finishAll('canceled')
    await settle()
    expect(job.status).toBe('failed')
    expect(finished[0].done).toEqual([])
  })

  it('iş sürerken yeni iş almaz', async () => {
    const row = webProject('Proje')
    enqueue(row, { pipelineId: pipelineOf(row), assetIds: ['hero'] })
    const second = enqueue(row, { pipelineId: pipelineOf(row), assetIds: ['crate'] })
    await remote.remoteTick()
    await remote.remoteTick()
    expect(second.status).toBe('queued')
    finishAll()
    await settle()
    await remote.remoteTick()
    expect(second.status).toBe('running')
  })

  it('sunucuda kuyruk kurulu değilse sessizce bekler', async () => {
    S.noRemote = true
    await remote.remoteTick()
    expect(remote.remoteState().available).toBe(false)
    expect(remote.remoteState().error).toBeUndefined()
    S.noRemote = false
    await remote.remoteTick() // 10 dakika beklemede
    expect(S.devices.size).toBe(0)
  })

  it('liste ve iptal', async () => {
    const row = webProject('Proje')
    const job = enqueue(row, { pipelineId: pipelineOf(row), assetIds: ['hero', 'crate'] })
    const list = await remote.remoteJobs()
    expect(list[0]).toMatchObject({ id: job.id, projectName: 'Proje', status: 'queued', assetIds: ['hero', 'crate'] })
    expect(await remote.remoteCancel(job.id)).toBe(true)
    expect(job.status).toBe('canceled')
    expect(await remote.remoteCancel(job.id)).toBe(false)
  })
})

describe('web’den üretim: ortak yardımcılar', () => {
  it('iş yükü temizlenir', () => {
    expect(cleanRunPayload({ pipelineId: 'pl_1', assetIds: ['a', 'a', 'b', 5, '../x y', ''] })).toEqual({ pipelineId: 'pl_1', assetIds: ['a', 'b'] })
    expect(cleanRunPayload({ pipelineId: 'pl 1', assetIds: ['a'] })).toBeNull()
    expect(cleanRunPayload({ pipelineId: 'pl', assetIds: [] })).toBeNull()
    expect(cleanRunPayload(null)).toBeNull()
    const many = Array.from({ length: 80 }, (_, i) => `a${i}`)
    expect(cleanRunPayload({ pipelineId: 'pl', assetIds: many })!.assetIds).toHaveLength(REMOTE_MAX_ASSETS)
  })

  it('sunucu satırları okunur; bozuk alanlar güvenli değerlere döner', () => {
    const j = toRemoteJob({
      id: 'j1',
      project_id: 'p',
      project_name: 'P',
      status: 'weird',
      payload: { pipelineId: 'pl', assetIds: ['a'] },
      result: { total: 1, done: 'x', assets: [{ id: 'a' }, null] }
    })
    expect(j).toMatchObject({ id: 'j1', status: 'failed', pipelineId: 'pl', assetIds: ['a'], result: { total: 1, done: 0, failed: 0, assets: [{ id: 'a', name: 'a', status: '' }] } })
    expect(toRemoteJob({ status: 'queued', payload: 'x' })).toMatchObject({ status: 'queued', pipelineId: '', assetIds: [] })
    expect(toRemoteDevice({ id: 'd', name: '', accepts: null, online: 'yes' })).toMatchObject({ name: 'AssetForge', accepts: true, online: false })
  })

  it('özet ve cihaz seçimi', () => {
    const s = summarize(
      [
        { id: 'a', name: 'A' },
        { id: 'b', name: 'B' },
        { id: 'c', name: 'C' }
      ],
      (id) => ({ a: 'done', b: 'canceled' })[id]
    )
    expect(s).toMatchObject({ total: 3, done: 1, failed: 1 })
    expect(s.assets[2].status).toBe('queued')
    const d = (id: string, accepts: boolean, online: boolean) => ({ id, name: id, accepts, online, lastSeen: '' })
    expect(pickDevice([d('off', true, false), d('on', true, true)])?.id).toBe('on')
    expect(pickDevice([d('no', false, true), d('off', true, false)])?.id).toBe('off')
    expect(pickDevice([d('no', false, true)])).toBeUndefined()
  })
})
