// SPDX-License-Identifier: AGPL-3.0-only
// Bulut depolama: sahte bir Supabase (Auth + bulut RPC'leri) ile ilk gönderim, değişmeyince gönderilmemesi,
// başka cihazdaki değişikliğin alınıp birleştirilmesi, gönderirken çakışma, gizli alanların ayıklanması,
// liste / indirme / silme, ayarlar ve hata durumları. SQL'in kendisi: server/cloud.sql (PGlite ile ayrıca denetlenir)
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'af-cloud-'))
vi.mock('electron', () => ({
  app: { getPath: () => home, isPackaged: false, getVersion: () => '0.24.0' },
  safeStorage: { isEncryptionAvailable: () => false }
}))

import * as account from '../src/main/account/account'
import * as cloud from '../src/main/account/cloud'
import { loadProject, onProjectSaved, saveProject } from '../src/main/project'
import type { CloudState, Project } from '../src/shared/types'

// --- Sahte Supabase -------------------------------------------------------------------------------------------
interface Row {
  id: string
  owner: string
  name: string
  data: Record<string, unknown>
  rev: number
  source: string
  updated_at: string
}
const KEY = 'pk_test_cloud'
const S = {
  users: new Map<string, { id: string; email: string; password: string }>(),
  access: new Map<string, string>(),
  projects: new Map<string, Row>(),
  settings: new Map<string, { data: Record<string, unknown>; updated_at: string }>(),
  saves: 0,
  noCloud: false,
  down: false,
  n: 0
}
const authUser = (u: { id: string; email: string }) => ({
  id: u.id,
  email: u.email,
  created_at: '2026-01-01T00:00:00Z',
  email_confirmed_at: '2026-01-01T00:00:00Z',
  user_metadata: {},
  identities: [{}]
})
function issue(u: { id: string; email: string }) {
  const a = `at_${++S.n}`
  S.access.set(a, u.id)
  return { access_token: a, refresh_token: `rt_${S.n}`, expires_in: 3600, token_type: 'bearer', user: authUser(u) }
}
const uuid = () => `00000000-0000-4000-8000-${String(++S.n).padStart(12, '0')}`

function rpc(fn: string, b: Record<string, unknown>, uid: string): [number, unknown] {
  const mine = (id: unknown) => {
    const r = S.projects.get(String(id))
    return r && r.owner === uid ? r : undefined
  }
  switch (fn) {
    case 'af_checkin':
      return [200, { role: 'user', usage_stats: false, name: '' }]
    case 'af_projects_list':
      return [
        200,
        [...S.projects.values()]
          .filter((r) => r.owner === uid)
          .map((r) => ({ id: r.id, name: r.name, rev: r.rev, bytes: JSON.stringify(r.data).length, source: r.source, created_at: r.updated_at, updated_at: r.updated_at }))
      ]
    case 'af_project_get': {
      const r = mine(b.p_id)
      if (!r) return [400, { code: 'P0002', message: 'project not found' }]
      return [200, { id: r.id, name: r.name, rev: r.rev, data: structuredClone(r.data), source: r.source, updated_at: r.updated_at }]
    }
    case 'af_project_save': {
      S.saves++
      const cur = b.p_id ? mine(b.p_id) : undefined
      if (!cur) {
        const id = b.p_id && !S.projects.has(String(b.p_id)) ? String(b.p_id) : uuid()
        S.projects.set(id, {
          id,
          owner: uid,
          name: String(b.p_name ?? ''),
          data: structuredClone(b.p_data as Record<string, unknown>),
          rev: 1,
          source: String(b.p_source),
          updated_at: new Date().toISOString()
        })
        return [200, { id, rev: 1, conflict: false, created: true }]
      }
      if (b.p_base_rev !== cur.rev) return [200, { id: cur.id, rev: cur.rev, conflict: true, created: false }]
      Object.assign(cur, {
        name: String(b.p_name ?? cur.name),
        data: structuredClone(b.p_data as Record<string, unknown>),
        rev: cur.rev + 1,
        source: String(b.p_source),
        updated_at: new Date().toISOString()
      })
      return [200, { id: cur.id, rev: cur.rev, conflict: false, created: false }]
    }
    case 'af_project_delete': {
      const r = mine(b.p_id)
      if (r) S.projects.delete(r.id)
      return [200, !!r]
    }
    case 'af_settings_get': {
      const s = S.settings.get(uid)
      return [200, { data: s?.data ?? {}, updated_at: s?.updated_at ?? null }]
    }
    case 'af_settings_save': {
      const at = new Date().toISOString()
      S.settings.set(uid, { data: structuredClone(b.p_data as Record<string, unknown>), updated_at: at })
      return [200, at]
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
    return [200, issue(u)]
  }
  if (route === 'POST /auth/v1/logout') return [204, null]
  if (route.startsWith('POST /rest/v1/rpc/')) {
    const uid = S.access.get(String(auth).replace('Bearer ', ''))
    if (!uid) return [401, { code: '28000', message: 'sign in first' }]
    const fn = route.slice('POST /rest/v1/rpc/'.length)
    if (S.noCloud && fn !== 'af_checkin') return [404, { code: 'PGRST202', message: `Could not find the function public.${fn}` }]
    return rpc(fn, body, uid)
  }
  return [404, { message: 'not found' }]
}

let server: http.Server
beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (d) => (raw += d))
    req.on('end', () => {
      if (S.down) {
        res.writeHead(503).end('down')
        return
      }
      const [status, body] = handle(req.method!, req.url!, raw ? JSON.parse(raw) : {}, req.headers.authorization, req.headers.apikey as string)
      res.writeHead(status, { 'content-type': 'application/json' }).end(body === null ? '' : JSON.stringify(body))
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  process.env.FORGE_ACCOUNT_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  process.env.FORGE_ACCOUNT_KEY = KEY
  onProjectSaved(cloud.noteProjectSaved)
})
afterAll(() => {
  server.close()
  delete process.env.FORGE_ACCOUNT_URL
  delete process.env.FORGE_ACCOUNT_KEY
  cloud.stopCloud()
  account.shutdownAccount()
  fs.rmSync(home, { recursive: true, force: true })
})

let dir = ''
let enabled = true
const pulled: Project[] = []
const states: CloudState[] = []
const remoteOf = (id = cloud.cloudState().projectId!) => S.projects.get(id)!

/** Bulut kopyasını "başka bir cihaz" değiştirir */
function remoteEdit(fn: (d: Record<string, unknown>) => void) {
  const r = remoteOf()
  fn(r.data)
  r.rev++
  r.source = 'web'
}

beforeEach(async () => {
  S.users.clear()
  S.access.clear()
  S.projects.clear()
  S.settings.clear()
  S.saves = 0
  S.noCloud = false
  S.down = false
  pulled.length = 0
  states.length = 0
  enabled = true
  fs.rmSync(path.join(home, 'cloud'), { recursive: true, force: true })
  fs.rmSync(path.join(home, 'account.json'), { force: true })
  dir = fs.mkdtempSync(path.join(home, 'proj-'))
  S.users.set('u1', { id: 'u1', email: 'ayse@ornek.com', password: 'gizli-sifre' })
  cloud.initCloud({ enabled: () => enabled, dir: () => dir, onPulled: (_d, p) => pulled.push(p), emit: (s) => states.push(s) })
  await account.initAccount(() => undefined)
  await account.signInAccount('ayse@ornek.com', 'gizli-sifre')
  expect(account.accountState().status).toBe('signedIn')
})

const edit = (fn: (p: Project & Record<string, unknown>) => void) => {
  const p = loadProject(dir) as Project & Record<string, unknown>
  fn(p)
  saveProject(dir, p)
}

describe('bulut depolama', () => {
  it('ilk eşitleme projeyi gönderir; gizli alanlar ve gömülü dosyalar buluta gitmez', async () => {
    edit((p) => {
      p.name = 'Kırılma'
      p.cloudTest = { api_key: 'sk-ant-api03-abcdefghijklmnop', note: 'kalsın', image: 'data:image/png;base64,AAAA', headers: 'Accept: */*\nAuthorization: Bearer zzz' }
    })
    const st = await cloud.syncCloud()
    expect(st.status).toBe('idle')
    expect(st.projectId).toBeTruthy()
    expect(st.dropped).toBe(3)
    const r = remoteOf(st.projectId)
    expect(r.name).toBe('Kırılma')
    expect(r.source).toBe('desktop')
    expect(r.data.cloudTest).toEqual({ note: 'kalsın', image: '', headers: 'Accept: */*' })
    expect(JSON.stringify(r.data)).not.toMatch(/sk-ant|Bearer|base64/)
    expect('rev' in r.data).toBe(false)
    // Yerel dosyada gizli alan duruyor
    expect((loadProject(dir) as unknown as { cloudTest: { api_key: string } }).cloudTest.api_key).toMatch(/^sk-ant/)
  })

  it('değişiklik yoksa yeniden göndermez; kayıt sonrası bekleyen gönderim yeni sürüm yazar', async () => {
    await cloud.syncCloud()
    const saves = S.saves
    await cloud.syncCloud()
    expect(S.saves).toBe(saves)
    edit((p) => (p.name = 'Yeni ad'))
    await cloud.flushCloud()
    expect(S.saves).toBe(saves + 1)
    expect(remoteOf().rev).toBe(2)
    expect(remoteOf().name).toBe('Yeni ad')
  })

  it('başka cihazdaki değişiklik alınır ve yereldeki farklı değişiklikle birleşir', async () => {
    edit((p) => (p.notesA = 'eski'))
    await cloud.syncCloud()
    remoteEdit((d) => (d.fromWeb = 'webden'))
    edit((p) => (p.notesA = 'yerel'))
    // Yereldeki kayıt bekliyor; önce bulut alınır
    const st = await cloud.syncCloud()
    expect(st.status).toBe('idle')
    expect(st.merged).toBe(true)
    const local = loadProject(dir) as unknown as Record<string, unknown>
    expect(local.fromWeb).toBe('webden')
    expect(local.notesA).toBe('yerel')
    expect(pulled.length).toBeGreaterThan(0)
    // Birleşen hal buluta da gitti
    expect(remoteOf().data).toMatchObject({ fromWeb: 'webden', notesA: 'yerel' })
  })

  it('gönderirken bulut daha yeniyse çakışma birleştirilir ve yeniden gönderilir', async () => {
    await cloud.syncCloud()
    edit((p) => (p.localOnly = 1))
    remoteEdit((d) => (d.remoteOnly = 2))
    await cloud.flushCloud()
    expect(cloud.cloudState()).toMatchObject({ status: 'idle', merged: true })
    expect(remoteOf().data).toMatchObject({ localOnly: 1, remoteOnly: 2 })
    expect(remoteOf().rev).toBe(3)
    expect(loadProject(dir)).toMatchObject({ localOnly: 1, remoteOnly: 2 })
  })

  it('liste bağlı klasörü gösterir; indirme boş klasör ister; silme bağı koparır', async () => {
    edit((p) => (p.name = 'Liste'))
    await cloud.syncCloud()
    const list = await cloud.listCloudProjects()
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ name: 'Liste', rev: 1, source: 'desktop' })
    expect(list[0].localDir).toBeTruthy()

    await expect(cloud.downloadCloudProject(list[0].id, dir)).rejects.toThrow(/boş bir klasör|empty folder/)
    const other = fs.mkdtempSync(path.join(home, 'indir-'))
    const p = await cloud.downloadCloudProject(list[0].id, other)
    expect(p.name).toBe('Liste')
    expect(loadProject(other).name).toBe('Liste')

    await cloud.deleteCloudProject(list[0].id)
    expect(S.projects.size).toBe(0)
    expect(cloud.cloudState().projectId).toBeUndefined()
    expect(await cloud.listCloudProjects()).toEqual([])
  })

  it('bulutta silinen proje yerelde kalır; sonraki eşitleme yeni kopya açar', async () => {
    await cloud.syncCloud()
    const first = cloud.cloudState().projectId!
    S.projects.clear()
    await cloud.syncCloud()
    expect(fs.existsSync(path.join(dir, 'forge-project.json'))).toBe(true)
    await cloud.syncCloud()
    expect(S.projects.size).toBe(1)
    expect(cloud.cloudState().projectId).not.toBe(first)
  })

  it('yeniden kurulumdan sonra klasör aynı bulut kopyasına bağlanır ve iki taraf birleşir', async () => {
    edit((p) => (p.assets = [{ id: 'A1', name: 'Kılıç' }] as never))
    await cloud.syncCloud()
    const id = cloud.cloudState().projectId!
    expect(JSON.parse(fs.readFileSync(path.join(dir, '.forge-cloud.json'), 'utf8'))).toMatchObject({ id, userId: 'u1' })
    // Uygulama verisi silindi (yeniden kurulum); bu arada web'de bir asset eklendi, yerelde başka bir asset
    fs.rmSync(path.join(home, 'cloud'), { recursive: true, force: true })
    remoteEdit((d) => (d.assets as unknown[]).push({ id: 'W1', name: 'Webden kalkan' }))
    edit((p) => p.assets.push({ id: 'L1', name: 'Yerel yay' } as never))
    const st = await cloud.syncCloud()
    expect(st.projectId).toBe(id)
    expect(S.projects.size).toBe(1)
    const ids = (p: { assets: { id: string }[] }) => p.assets.map((x) => x.id).sort()
    expect(ids(loadProject(dir))).toEqual(['A1', 'L1', 'W1'])
    expect(ids(remoteOf().data as never)).toEqual(['A1', 'L1', 'W1'])
  })

  it('kopyalanan klasör ayrı bir bulut projesi olur', async () => {
    await cloud.syncCloud()
    const first = cloud.cloudState().projectId!
    const copy = fs.mkdtempSync(path.join(home, 'kopya-'))
    for (const f of fs.readdirSync(dir)) fs.cpSync(path.join(dir, f), path.join(copy, f), { recursive: true })
    dir = copy
    await cloud.syncCloud()
    expect(S.projects.size).toBe(2)
    expect(cloud.cloudState().projectId).not.toBe(first)
    expect(JSON.parse(fs.readFileSync(path.join(copy, '.forge-cloud.json'), 'utf8')).id).toBe(cloud.cloudState().projectId)
  })

  it('ayarlar: yalnız tercihler gider; bu bilgisayarda ilk girişte buluttakiler bir kez alınır', async () => {
    S.settings.set('u1', { data: { language: 'en', commercialMode: true, projectDir: 'C:/baskasi' }, updated_at: '2026-11-01T00:00:00Z' })
    expect(await cloud.takeCloudSettingsOnce()).toEqual({ language: 'en', commercialMode: true })
    expect(await cloud.takeCloudSettingsOnce()).toBeNull()

    cloud.noteSettingsChanged({ language: 'tr', claudeModel: 'claude-sonnet-5-5', projectDir: 'D:/gizli', blenderPath: 'C:/b.exe' } as never)
    await cloud.flushCloud()
    expect(S.settings.get('u1')!.data).toEqual({ language: 'tr', claudeModel: 'claude-sonnet-5-5' })
  })

  it('sunucuya ulaşılamazsa çevrimdışı; şema kurulu değilse açıklama; kapalıysa hiç gitmez', async () => {
    S.down = true
    expect((await cloud.syncCloud()).status).toBe('offline')
    S.down = false
    S.noCloud = true
    const st = await cloud.syncCloud()
    expect(st.status).toBe('missing')
    expect(st.error).toMatch(/cloud\.sql/)
    S.noCloud = false
    enabled = false
    const saves = S.saves
    expect((await cloud.syncCloud()).status).toBe('off')
    edit((p) => (p.name = 'gitmesin'))
    await cloud.flushCloud()
    expect(S.saves).toBe(saves)
  })

  it('çıkış yapılınca gönderilmez', async () => {
    await account.signOutAccount()
    expect((await cloud.syncCloud()).status).toBe('signedOut')
    expect(S.projects.size).toBe(0)
  })
})
