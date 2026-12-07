// SPDX-License-Identifier: AGPL-3.0-only
// Herkese açık web sürümünün köprüsü (src/renderer/src/cloud): sahte bir Supabase'e karşı giriş, ilk proje, kayıt,
// masaüstüyle aynı anda değişen projenin birleştirilmesi, proje listesi / açma / silme ve masaüstüne kalan işlemler.
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { ForgeApi } from '../src/preload/api'
import type { Project } from '../src/shared/types'

// --- Tarayıcı ortamı (yalnız köprünün kullandıkları) --------------------------------------------------------
const store = new Map<string, string>()
const g = globalThis as Record<string, unknown>
g.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear()
}
g.document = { visibilityState: 'hidden', addEventListener: () => undefined }
g.location = { reload: () => undefined }
g.window = globalThis
g.__APP_VERSION__ = '0.24.0'

// --- Sahte Supabase ---------------------------------------------------------------------------------------
interface Row {
  id: string
  owner: string
  name: string
  data: Record<string, unknown>
  rev: number
  source: string
  updated_at: string
}
const KEY = 'pk_test_web'
const S = {
  projects: new Map<string, Row>(),
  settings: new Map<string, Record<string, unknown>>(),
  n: 0,
  tokens: new Map<string, string>(),
  devices: [] as Record<string, unknown>[],
  jobs: [] as Record<string, unknown>[],
  saveCalls: 0
}
const user = { id: 'u-web', email: 'ayse@ornek.com', created_at: '2026-01-01T00:00:00Z', email_confirmed_at: '2026-01-01T00:00:00Z', user_metadata: { name: 'Ayşe' }, identities: [{}] }
function issue() {
  const a = `at_${++S.n}`
  S.tokens.set(a, user.id)
  return { access_token: a, refresh_token: `rt_${S.n}`, expires_in: 3600, token_type: 'bearer', user }
}
const uuid = () => `00000000-0000-4000-8000-${String(++S.n).padStart(12, '0')}`

function rpc(fn: string, b: Record<string, unknown>, uid: string): [number, unknown] {
  const mine = (id: unknown) => {
    const r = S.projects.get(String(id))
    return r && r.owner === uid ? r : undefined
  }
  switch (fn) {
    case 'af_checkin':
      return [200, { role: 'user', usage_stats: false, name: 'Ayşe' }]
    case 'af_projects_list':
      return [
        200,
        [...S.projects.values()].filter((r) => r.owner === uid).map((r) => ({ id: r.id, name: r.name, rev: r.rev, bytes: 10, source: r.source, created_at: r.updated_at, updated_at: r.updated_at }))
      ]
    case 'af_project_get': {
      const r = mine(b.p_id)
      return r ? [200, { id: r.id, name: r.name, rev: r.rev, data: structuredClone(r.data), source: r.source, updated_at: r.updated_at }] : [400, { code: 'P0002', message: 'project not found' }]
    }
    case 'af_project_save': {
      const cur = b.p_id ? mine(b.p_id) : undefined
      if (!cur) {
        const id = b.p_id && !S.projects.has(String(b.p_id)) ? String(b.p_id) : uuid()
        S.projects.set(id, {
          id,
          owner: uid,
          name: String(b.p_name),
          data: structuredClone(b.p_data as Record<string, unknown>),
          rev: 1,
          source: String(b.p_source),
          updated_at: new Date().toISOString()
        })
        return [200, { id, rev: 1, conflict: false, created: true }]
      }
      if (b.p_base_rev !== cur.rev) return [200, { id: cur.id, rev: cur.rev, conflict: true, created: false }]
      Object.assign(cur, { name: String(b.p_name), data: structuredClone(b.p_data as Record<string, unknown>), rev: cur.rev + 1, source: String(b.p_source) })
      return [200, { id: cur.id, rev: cur.rev, conflict: false, created: false }]
    }
    case 'af_project_delete': {
      const r = mine(b.p_id)
      if (r) S.projects.delete(r.id)
      return [200, !!r]
    }
    case 'af_settings_get':
      return [200, { data: S.settings.get(uid) ?? {}, updated_at: S.settings.has(uid) ? '2026-11-01T00:00:00Z' : null }]
    case 'af_settings_save':
      S.settings.set(uid, b.p_data as Record<string, unknown>)
      return [200, new Date().toISOString()]
    case 'af_devices_list':
      return [200, S.devices]
    case 'af_remote_enqueue': {
      if (!mine(b.p_project)) return [400, { code: 'P0002', message: 'project not found' }]
      const j = {
        id: uuid(),
        project_id: b.p_project,
        project_name: mine(b.p_project)!.name,
        device_id: b.p_device,
        kind: b.p_kind,
        payload: b.p_payload,
        status: 'queued',
        created_at: new Date().toISOString(),
        // Gönderildiği an projenin buluttaki sürümü: masaüstü bu hali alır
        rev: mine(b.p_project)!.rev
      }
      S.jobs.unshift(j)
      return [200, j]
    }
    case 'af_remote_list':
      return [200, S.jobs]
    case 'af_remote_cancel': {
      const j = S.jobs.find((x) => x.id === b.p_id && x.status === 'queued')
      if (j) j.status = 'canceled'
      return [200, !!j]
    }
  }
  return [404, { code: 'PGRST202', message: `Could not find the function public.${fn}` }]
}

let server: http.Server
let forge: ForgeApi
beforeAll(async () => {
  server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (d) => (raw += d))
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : {}
      const url = req.url!.split('?')[0]
      let out: [number, unknown] = [404, { message: 'not found' }]
      if (req.headers.apikey !== KEY) out = [401, { message: 'Invalid API key' }]
      else if (url === '/auth/v1/token') out = body.password === 'gizli-sifre' || body.refresh_token ? [200, issue()] : [400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' }]
      else if (url === '/auth/v1/logout') out = [204, null]
      else if (url.startsWith('/rest/v1/rpc/')) {
        const uid = S.tokens.get(String(req.headers.authorization).replace('Bearer ', ''))
        out = uid ? rpc(url.slice('/rest/v1/rpc/'.length), body, uid) : [401, { code: '28000', message: 'sign in first' }]
      }
      res.writeHead(out[0], { 'content-type': 'application/json' }).end(out[1] === null ? '' : JSON.stringify(out[1]))
    })
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  vi.stubEnv('VITE_FORGE_ACCOUNT_URL', `http://127.0.0.1:${(server.address() as AddressInfo).port}`)
  vi.stubEnv('VITE_FORGE_ACCOUNT_KEY', KEY)
  const { installCloudBridge } = await import('../src/renderer/src/cloud/cloudBridge')
  installCloudBridge()
  forge = (globalThis as unknown as { forge: ForgeApi }).forge
})
afterAll(() => {
  server.close()
  vi.unstubAllEnvs()
})

/** Masaüstünden kaydedilmiş gibi: bulut kopyası değişir, sürüm artar */
function desktopEdit(id: string, fn: (d: Record<string, unknown>) => void) {
  const r = S.projects.get(id)!
  fn(r.data)
  r.rev++
  r.source = 'desktop'
}

describe('web sürümü köprüsü', () => {
  it('giriş yapılmadan hesap ister; girişten sonra ilk proje kendiliğinden açılır', async () => {
    expect(forge.isCloud).toBe(true)
    expect((await forge.account.state()).status).toBe('signedOut')
    await expect(forge.account.signIn('ayse@ornek.com', 'yanlis')).rejects.toThrow()
    const r = await forge.account.signIn('ayse@ornek.com', 'gizli-sifre')
    expect(r.state.status).toBe('signedIn')
    expect(r.state.user?.email).toBe('ayse@ornek.com')
    const p = await forge.project.load()
    expect(p.name).toBe('İlk projem')
    expect(p.pipelines.length).toBeGreaterThan(0)
    expect(S.projects.size).toBe(1)
    expect([...S.projects.values()][0].source).toBe('web')
  })

  it('kayıt sürümü artırır; gizli alanlar buluta gitmez', async () => {
    const p = await forge.project.load()
    const r = await forge.project.save({ ...p, name: 'Kum Kuryesi', token: 'sk-ant-api03-abcdefghijk' } as Project)
    expect(r.rev).toBe(p.rev! + 1)
    expect(r.project).toBeUndefined()
    const row = [...S.projects.values()][0]
    expect(row.name).toBe('Kum Kuryesi')
    expect(JSON.stringify(row.data)).not.toContain('sk-ant')
  })

  it('masaüstünde aynı anda yapılan değişiklik web’deki düzenlemeyle birleşir', async () => {
    const p = await forge.project.load()
    const id = [...S.projects.keys()][0]
    desktopEdit(id, (d) => (d.assets as unknown[]).push({ id: 'D1', name: 'Masaüstünden kılıç' }))
    // Web, eski sürüme dayalı düzenlemesini kaydeder
    const r = await forge.project.save({ ...p, assets: [...p.assets, { id: 'W1', name: 'Webden kalkan' } as never] })
    expect(r.project).toBeDefined()
    const ids = (x: { assets: { id: string }[] }) => x.assets.map((a) => a.id).sort()
    expect(ids(r.project!)).toEqual(['D1', 'W1'])
    expect(ids(S.projects.get(id)!.data as never)).toEqual(['D1', 'W1'])
    expect(r.rev).toBe(S.projects.get(id)!.rev)
  })

  it('başka yerdeki değişiklik "eşitle" ile arayüze gelir', async () => {
    const id = [...S.projects.keys()][0]
    const seen: Project[] = []
    const off = forge.onProjectChanged((p) => seen.push(p))
    desktopEdit(id, (d) => (d.name = 'Masaüstünde yeniden adlandı'))
    await forge.cloud.sync()
    off()
    expect(seen.at(-1)?.name).toBe('Masaüstünde yeniden adlandı')
  })

  it('yeni proje, liste, açma ve silme', async () => {
    const first = [...S.projects.keys()][0]
    const p = await forge.cloud.create('Orman Kalesi')
    expect(p.name).toBe('Orman Kalesi')
    let list = await forge.cloud.list()
    expect(list).toHaveLength(2)
    expect(list.filter((x) => x.localDir).map((x) => x.name)).toEqual(['Orman Kalesi'])
    const back = await forge.cloud.download(first)
    expect(back?.name).toBe('Masaüstünde yeniden adlandı')
    list = await forge.cloud.list()
    expect(list.find((x) => x.localDir)?.id).toBe(first)
    await forge.cloud.remove(first)
    // Açık proje silindi: sonraki yükleme kalan projeyi açar
    expect((await forge.project.load()).name).toBe('Orman Kalesi')
  })

  it('tercihler hesaba yazılır (yol ve anahtar olmadan)', async () => {
    const s = await forge.settings.set({ commercialMode: true, projectDir: 'C:/gizli', blenderPath: 'C:/b.exe' })
    expect(s.commercialMode).toBe(true)
    expect(S.settings.get('u-web')).toEqual({ commercialMode: true })
  })

  it('masaüstüne kalan işlemler anlaşılır hata verir; durum sorguları boş yanıt döner', async () => {
    await expect(forge.run.start('p', ['a'])).rejects.toThrow(/masaüstü uygulamasında/)
    await expect(forge.design.generate({} as Project, 'core', 'x', 'api')).rejects.toThrow(/masaüstü/)
    expect(await forge.jobs()).toEqual([])
    expect(await forge.library.thumbs()).toEqual({})
    expect((await forge.ueStatus()).mcp).toBe(false)
    expect((await forge.web.me()).role).toBe('owner')
  })

  it('üretim masaüstüne gönderilir: bekleyen kayıt önce biter, iş açık projeye bağlanır', async () => {
    expect((await forge.remote.state()).available).toBe(true)
    expect(await forge.remote.devices()).toEqual([])
    S.devices.push({ id: 'd1', name: 'HERKAN-PC', accepts: true, last_seen: new Date().toISOString(), online: true })
    expect((await forge.remote.devices())[0]).toMatchObject({ id: 'd1', name: 'HERKAN-PC', online: true, accepts: true })
    const p = await forge.project.load()
    const pending = forge.project.save({ ...p, name: 'Gönderilmeden önce' })
    const job = await forge.remote.send({ pipelineId: 'pl_1', assetIds: ['a', 'a', 'b'], deviceId: 'd1' })
    await pending
    const row = S.projects.get(job.projectId)!
    expect(row.name).toBe('Gönderilmeden önce')
    expect(S.jobs[0]).toMatchObject({ rev: row.rev, device_id: 'd1', kind: 'run', payload: { pipelineId: 'pl_1', assetIds: ['a', 'b'] } })
    expect(job).toMatchObject({ status: 'queued', projectName: 'Gönderilmeden önce', pipelineId: 'pl_1', assetIds: ['a', 'b'] })
    await expect(forge.remote.send({ pipelineId: 'pl_1', assetIds: [] })).rejects.toThrow(/asset/)
    expect((await forge.remote.jobs())[0].id).toBe(job.id)
    expect(await forge.remote.cancel(job.id)).toBe(true)
    expect((await forge.remote.jobs())[0].status).toBe('canceled')
    // Masaüstü anahtarı web'de yok
    await expect(forge.remote.setEnabled(true)).rejects.toThrow(/masaüstü/)
  })

  it('çıkış yapınca bulut işlemleri giriş ister', async () => {
    await forge.account.signOut()
    expect((await forge.account.state()).status).toBe('signedOut')
    await expect(forge.project.load()).rejects.toThrow(/Giriş yapılmamış|Not signed in/)
  })

  it('hesapsız: projeler bu tarayıcıda; hesap açılınca buluta taşınır ve açık olan bulutta açılır', async () => {
    const before = S.projects.size
    const st = await forge.account.guest()
    expect(st.status).toBe('guest')
    expect(store.get('forge.cloud.guest')).toBe('1')
    const first = await forge.project.load()
    expect(first.name).toBe('İlk projem')
    const saved = await forge.project.save({ ...first, name: 'Tarayıcıda düzenlendi' })
    expect(saved.rev).toBe(2)
    // Hesapsız: bu tarayıcıda tek proje; ikincisi ücretsiz hesap ister
    await expect(forge.cloud.create('İkinci')).rejects.toThrow(/kayıt ol|Sign up free/)
    let list = await forge.cloud.list()
    expect(list.map((x) => x.name)).toEqual(['Tarayıcıda düzenlendi'])
    // 0.57'den kalan, tarayıcısında iki projesi olan misafir: açabilir, hesap açınca ikisi de taşınır
    const local = JSON.parse(store.get('forge.cloud.local')!)
    const [firstId] = Object.keys(local.projects)
    const old = structuredClone(local.projects[firstId])
    old.name = old.data.name = 'İkinci'
    local.projects['local-eski'] = old
    store.set('forge.cloud.local', JSON.stringify(local))
    expect((await forge.cloud.download('local-eski'))?.name).toBe('İkinci')
    list = await forge.cloud.list()
    expect(list.find((x) => x.localDir)?.name).toBe('İkinci')
    const back = await forge.cloud.download(firstId)
    expect(back?.name).toBe('Tarayıcıda düzenlendi')
    // Sunucuya hiçbir şey gitmedi
    expect(S.projects.size).toBe(before)
    expect((await forge.cloud.state()).status).toBe('off')
    // Masaüstüne iş göndermek hesap ister
    expect(await forge.remote.devices()).toEqual([])
    await expect(forge.remote.send({ pipelineId: 'pl', assetIds: ['a'] })).rejects.toThrow(/hesap/)
    // Hesap açılır (giriş): iki proje hesaba taşınır, açık olan bulutta açılır
    const changed: Project[] = []
    const off = forge.onProjectChanged((p) => changed.push(p))
    await forge.account.signIn('ayse@ornek.com', 'gizli-sifre')
    await vi.waitFor(() => expect(changed).toHaveLength(1))
    off()
    expect(changed[0].name).toBe('Tarayıcıda düzenlendi')
    expect(S.projects.size).toBe(before + 2)
    expect(store.has('forge.cloud.local')).toBe(false)
    expect(store.has('forge.cloud.guest')).toBe(false)
    list = await forge.cloud.list()
    expect(list.find((x) => x.localDir)?.name).toBe('Tarayıcıda düzenlendi')
    expect((await forge.project.load()).name).toBe('Tarayıcıda düzenlendi')
  })
})
