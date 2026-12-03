// SPDX-License-Identifier: AGPL-3.0-only
// Üyelik: sahte bir Supabase (Auth + RPC) sunucusuyla kayıt, e-posta kodu, giriş, oturum yenileme, çevrimdışı süre,
// şifre sıfırlama, kullanım kayıtları, yönetici listesi, çıkış ve hesap silme. SQL'in kendisi: server/accounts.sql
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'af-account-'))
vi.mock('electron', () => ({
  app: { getPath: () => home, isPackaged: false, getVersion: () => '0.23.0' },
  safeStorage: { isEncryptionAvailable: () => false }
}))

import * as account from '../src/main/account/account'
import { friendlyError } from '../src/main/account/client'
import { ago, summarize, usersCsv } from '../src/shared/accountStats'
import type { AccountState, AdminUserRow } from '../src/shared/types'

// --- Sahte Supabase -------------------------------------------------------------------------------------------
interface FakeUser {
  id: string
  email: string
  password: string
  confirmed: boolean
  meta: Record<string, unknown>
  created_at: string
  role: 'user' | 'admin'
  usage_stats: boolean
  name: string
  opens: number
  version?: string
}
const S = {
  users: new Map<string, FakeUser>(),
  codes: new Map<string, string>(),
  access: new Map<string, string>(),
  refresh: new Map<string, string>(),
  events: [] as { user: string; kind: string; name?: string }[],
  autoconfirm: false,
  down: false,
  calls: [] as string[],
  n: 0
}
const KEY = 'pk_test_123'

function issue(u: FakeUser) {
  const a = `at_${++S.n}`
  const r = `rt_${S.n}`
  S.access.set(a, u.id)
  S.refresh.set(r, u.id)
  return { access_token: a, refresh_token: r, expires_in: 3600, token_type: 'bearer', user: authUser(u) }
}
const authUser = (u: FakeUser) => ({ id: u.id, email: u.email, created_at: u.created_at, email_confirmed_at: u.confirmed ? u.created_at : null, user_metadata: u.meta, identities: [{}] })
const byEmail = (e: string) => [...S.users.values()].find((u) => u.email === e)

function handle(method: string, url: string, body: Record<string, unknown>, auth: string | undefined, apikey: string | undefined): [number, unknown] {
  if (apikey !== KEY) return [401, { message: 'Invalid API key' }]
  const route = `${method} ${url.split('?')[0]}`
  S.calls.push(route + (url.includes('grant_type=') ? `?${url.split('grant_type=')[1]}` : ''))
  const me = auth ? S.users.get(S.access.get(auth.replace('Bearer ', '')) ?? '') : undefined
  const err = (status: number, code: string, msg: string): [number, unknown] => [status, { code: status, error_code: code, msg }]
  switch (route) {
    case 'POST /auth/v1/signup': {
      const email = String(body.email)
      const old = byEmail(email)
      if (old) return S.autoconfirm ? err(422, 'user_already_exists', 'User already registered') : [200, { ...authUser(old), identities: [] }]
      const meta = (body.data ?? {}) as Record<string, unknown>
      const u: FakeUser = {
        id: `u${++S.n}`,
        email,
        password: String(body.password),
        confirmed: S.autoconfirm,
        meta,
        created_at: new Date().toISOString(),
        role: 'user',
        usage_stats: meta.usage_stats === true,
        name: String(meta.name ?? ''),
        opens: 0
      }
      S.users.set(u.id, u)
      if (S.autoconfirm) return [200, issue(u)]
      S.codes.set(`signup:${email}`, '123456')
      return [200, authUser(u)]
    }
    case 'POST /auth/v1/verify': {
      const type = String(body.type)
      if (body.token_hash !== undefined) {
        // E-postadaki bağlantı: th-<tür>-<e-posta>; yeni sunucu gibi kayıt için 'email' de kabul edilir
        const [, kind, ...rest] = String(body.token_hash).split('-')
        const email = rest.join('-')
        const want = type === 'recovery' ? 'recovery' : 'signup'
        if (kind !== want || !S.codes.has(`${want}:${email}`)) return err(403, 'otp_expired', 'Email link is invalid or has expired')
        S.codes.delete(`${want}:${email}`)
        const u = byEmail(email)!
        u.confirmed = true
        return [200, issue(u)]
      }
      const email = String(body.email)
      const key = `${type === 'recovery' ? 'recovery' : 'signup'}:${email}`
      // Eski sunucu gibi: kayıt için yalnızca 'signup' türünü tanır
      if (type === 'email') return err(400, 'validation_failed', 'unsupported type')
      if (S.codes.get(key) !== body.token) return err(403, 'otp_expired', 'Token has expired or is invalid')
      S.codes.delete(key)
      const u = byEmail(email)!
      u.confirmed = true
      return [200, issue(u)]
    }
    case 'POST /auth/v1/resend':
      S.codes.set(`signup:${body.email}`, '123456')
      return [200, {}]
    case 'POST /auth/v1/recover':
      if (byEmail(String(body.email))) S.codes.set(`recovery:${body.email}`, '654321')
      return [200, {}]
    case 'POST /auth/v1/token': {
      if (url.includes('grant_type=password')) {
        const u = byEmail(String(body.email))
        if (!u || u.password !== body.password) return err(400, 'invalid_credentials', 'Invalid login credentials')
        if (!u.confirmed) return err(400, 'email_not_confirmed', 'Email not confirmed')
        return [200, issue(u)]
      }
      const id = S.refresh.get(String(body.refresh_token))
      if (!id || !S.users.has(id)) return err(400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found')
      S.refresh.delete(String(body.refresh_token))
      return [200, issue(S.users.get(id)!)]
    }
    case 'PUT /auth/v1/user':
      if (!me) return err(401, 'bad_jwt', 'invalid JWT')
      if (body.password) me.password = String(body.password)
      return [200, authUser(me)]
    case 'POST /auth/v1/logout':
      if (auth) S.access.delete(auth.replace('Bearer ', ''))
      return [204, null]
  }
  if (route.startsWith('POST /rest/v1/rpc/')) {
    if (!me) return [401, { code: '28000', message: 'sign in first' }]
    const fn = route.slice('POST /rest/v1/rpc/'.length)
    if (fn === 'af_checkin') {
      me.opens += body.p_open ? 1 : 0
      me.version = String(body.p_version)
      S.events.push({ user: me.id, kind: body.p_open ? 'open' : 'active' })
      return [200, { role: me.role, usage_stats: me.usage_stats, name: me.name }]
    }
    if (fn === 'af_track') {
      if (!me.usage_stats) return [200, 0]
      const ev = body.p_events as { name: string }[]
      for (const e of ev) S.events.push({ user: me.id, kind: 'page', name: e.name })
      return [200, ev.length]
    }
    if (fn === 'af_set_profile') {
      if (body.p_name) me.name = String(body.p_name)
      if (typeof body.p_usage_stats === 'boolean') me.usage_stats = body.p_usage_stats
      return [204, null]
    }
    if (fn === 'af_delete_account') {
      S.users.delete(me.id)
      return [204, null]
    }
    if (fn === 'af_admin_users') {
      if (me.role !== 'admin') return [403, { code: '42501', message: 'admins only' }]
      return [
        200,
        [...S.users.values()].map((u) => ({
          id: u.id,
          email: u.email,
          name: u.name,
          role: u.role,
          confirmed: u.confirmed,
          usage_stats: u.usage_stats,
          created_at: u.created_at,
          last_seen_at: new Date().toISOString(),
          app_version: u.version ?? null,
          os: 'Windows 11',
          locale: 'tr',
          opens: u.opens,
          active_days_30: 1,
          pages_30: Object.fromEntries(S.events.filter((e) => e.user === u.id && e.kind === 'page').reduce((m, e) => m.set(e.name!, (m.get(e.name!) ?? 0) + 1), new Map<string, number>()))
        }))
      ]
    }
    return [404, { code: 'PGRST202', message: `Could not find the function public.${fn}` }]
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
})
afterAll(() => {
  server.close()
  delete process.env.FORGE_ACCOUNT_URL
  delete process.env.FORGE_ACCOUNT_KEY
  account.shutdownAccount()
  fs.rmSync(home, { recursive: true, force: true })
})

const states: AccountState[] = []
const init = () => account.initAccount((s) => states.push(s))
const sessionFile = path.join(home, 'account.json')
const queueFile = path.join(home, 'usage-queue.json')
const fresh = () => {
  S.users.clear()
  S.codes.clear()
  S.access.clear()
  S.refresh.clear()
  S.events = []
  S.autoconfirm = false
  S.down = false
  S.calls = []
  states.length = 0
  fs.rmSync(sessionFile, { force: true })
  fs.rmSync(queueFile, { force: true })
}

/** Doğrulanmış bir kullanıcıyla giriş yapılmış durum */
async function signedUp(email = 'ayse@ornek.com', usageStats = false) {
  await init()
  await account.signUpAccount({ name: 'Ayşe', email, password: 'gizli-sifre', usageStats })
  return account.verifyAccount(email, '123 456', 'signup')
}

describe('üyelik', () => {
  beforeEach(fresh)

  it('sunucu tanımlı değilse kapalı: her işlem açık, hesap işlemleri anlaşılır hata verir', async () => {
    const url = process.env.FORGE_ACCOUNT_URL
    process.env.FORGE_ACCOUNT_URL = 'off'
    try {
      await init()
      expect(account.accountState()).toMatchObject({ required: false, status: 'off' })
      expect(account.accountAllows('project:load')).toBe(true)
      await expect(account.signInAccount('a@b.co', 'x')).rejects.toThrow(/üyelik kapalı|Accounts are off/)
    } finally {
      process.env.FORGE_ACCOUNT_URL = url
    }
  })

  it('girişten önce yalnızca hesap, güncelleme ve tanılama işlemleri', async () => {
    await init()
    expect(account.accountState()).toMatchObject({ required: true, status: 'signedOut' })
    expect(account.accountAllows('project:load')).toBe(false)
    expect(account.accountAllows('run:start')).toBe(false)
    expect(account.accountAllows('account:signIn')).toBe(true)
    expect(account.accountAllows('update:check')).toBe(true)
    expect(account.accountAllows('diag:save')).toBe(true)
    const ran: string[] = []
    account.whenAccountActive(() => ran.push('mcp'))
    expect(ran).toEqual([])
    S.autoconfirm = true
    await account.signUpAccount({ name: 'Can', email: 'can@ornek.com', password: '12345678', usageStats: false })
    expect(ran).toEqual(['mcp'])
    expect(account.accountAllows('project:load')).toBe(true)
  })

  it('kayıt → e-postadaki kod → giriş yapılmış; açılış sunucuya yazılır', async () => {
    await init()
    const r = await account.signUpAccount({ name: '  Ayşe ', email: ' Ayse@Ornek.com ', password: 'gizli-sifre', usageStats: false })
    expect(r.next).toBe('verify')
    expect(r.info).toMatch(/ayse@ornek\.com/)
    expect(account.accountState().status).toBe('signedOut')
    await expect(account.verifyAccount('ayse@ornek.com', '000000', 'signup')).rejects.toThrow(/Kod yanlış|code is wrong/)
    await expect(account.verifyAccount('ayse@ornek.com', 'abc', 'signup')).rejects.toThrow(/6 haneli|6-digit/)
    const ok = await account.verifyAccount('ayse@ornek.com', '123 456', 'signup')
    expect(ok.state).toMatchObject({ status: 'signedIn', user: { email: 'ayse@ornek.com', name: 'Ayşe', admin: false, usageStats: false } })
    const u = byEmail('ayse@ornek.com')!
    expect(u).toMatchObject({ opens: 1, version: '0.23.0', name: 'Ayşe' })
    // Oturum diskte (şifreleme yoksa düz), sunucu adresiyle
    expect(JSON.parse(fs.readFileSync(sessionFile, 'utf8')).url).toBe(process.env.FORGE_ACCOUNT_URL)
  })

  it('kayıt denetimleri: ad, e-posta, şifre uzunluğu; kayıtlı e-posta', async () => {
    await init()
    await expect(account.signUpAccount({ name: '', email: 'a@b.co', password: '12345678', usageStats: false })).rejects.toThrow(/Adınızı|name/)
    await expect(account.signUpAccount({ name: 'A', email: 'yok', password: '12345678', usageStats: false })).rejects.toThrow(/e-posta|email/)
    await expect(account.signUpAccount({ name: 'A', email: 'a@b.co', password: 'kısa', usageStats: false })).rejects.toThrow(/8/)
    await account.signUpAccount({ name: 'A', email: 'a@b.co', password: '12345678', usageStats: false })
    await expect(account.signUpAccount({ name: 'A', email: 'a@b.co', password: '12345678', usageStats: false })).rejects.toThrow(/zaten bir hesap|already exists/)
  })

  it('giriş: yanlış şifre anlaşılır; doğrulanmamış e-postada yeni kod gönderilir', async () => {
    await init()
    await account.signUpAccount({ name: 'Bora', email: 'bora@ornek.com', password: 'gizli-sifre', usageStats: false })
    S.codes.clear()
    const r = await account.signInAccount('bora@ornek.com', 'gizli-sifre')
    expect(r.next).toBe('verify')
    expect(S.codes.get('signup:bora@ornek.com')).toBe('123456')
    await account.verifyAccount('bora@ornek.com', '123456', 'signup')
    await account.signOutAccount()
    await expect(account.signInAccount('bora@ornek.com', 'yanlis-sifre')).rejects.toThrow(/E-posta ya da şifre yanlış|Wrong email or password/)
    expect((await account.signInAccount('bora@ornek.com', 'gizli-sifre')).state.status).toBe('signedIn')
  })

  it('yeniden açılış: kayıtlı oturum hemen açılır ve arka planda yenilenir', async () => {
    await signedUp()
    states.length = 0
    const p = init()
    // Doğrulama sürerken uygulama açık
    expect(account.accountState().status).toBe('checking')
    expect(account.accountAllows('project:load')).toBe(true)
    await p
    expect(account.accountState()).toMatchObject({ status: 'signedIn', user: { name: 'Ayşe' } })
    expect(S.calls).toContain('POST /auth/v1/token?refresh_token')
    expect(byEmail('ayse@ornek.com')!.opens).toBe(2)
  })

  it('sunucuya ulaşılamazsa 14 gün çevrimdışı açılır; süre geçince giriş ister; sunucu dönünce çevrimiçi', async () => {
    await signedUp()
    S.down = true
    await init()
    expect(account.accountState()).toMatchObject({ status: 'offline', offlineDaysLeft: account.OFFLINE_DAYS })
    expect(account.accountAllows('run:start')).toBe(true)
    S.down = false
    await account.activeCheck()
    expect(account.accountState().status).toBe('signedIn')

    // Son doğrulama 15 gün önce
    S.down = true
    const raw = JSON.parse(fs.readFileSync(sessionFile, 'utf8'))
    raw.plain.verifiedAt = Date.now() - 15 * 86_400_000
    fs.writeFileSync(sessionFile, JSON.stringify(raw))
    await init()
    expect(account.accountState().status).toBe('signedOut')
    expect(account.accountState().notice).toMatch(/14/)
    expect(account.accountAllows('run:start')).toBe(false)
  })

  it('oturum sunucuda geçersizse (hesap silindi) giriş ister ve yerel oturum silinir', async () => {
    await signedUp()
    S.refresh.clear()
    await init()
    expect(account.accountState().status).toBe('signedOut')
    expect(account.accountState().notice).toMatch(/süresi doldu|expired/)
    expect(fs.existsSync(sessionFile)).toBe(false)
  })

  it('başka sunucunun kayıtlı oturumu kullanılmaz', async () => {
    await signedUp()
    const raw = JSON.parse(fs.readFileSync(sessionFile, 'utf8'))
    fs.writeFileSync(sessionFile, JSON.stringify({ ...raw, url: 'https://baska.supabase.co' }))
    await init()
    expect(account.accountState().status).toBe('signedOut')
  })

  it('şifre sıfırlama: kod → yeni şifre → giriş yapılmış; yeni şifre çalışır', async () => {
    await signedUp()
    await account.signOutAccount()
    await account.recoverAccount('ayse@ornek.com')
    const r = await account.verifyAccount('ayse@ornek.com', '654321', 'recovery')
    expect(r.next).toBe('reset')
    expect(account.accountState().status).toBe('signedOut')
    await expect(account.setNewPassword('kisa')).rejects.toThrow(/8/)
    expect((await account.setNewPassword('yeni-sifre-9')).state.status).toBe('signedIn')
    await account.signOutAccount()
    await expect(account.signInAccount('ayse@ornek.com', 'gizli-sifre')).rejects.toThrow(/yanlış|Wrong/)
    expect((await account.signInAccount('ayse@ornek.com', 'yeni-sifre-9')).state.status).toBe('signedIn')
  })

  it('kod yerine e-postadaki bağlantı yapıştırılabilir (kayıt ve şifre sıfırlama)', async () => {
    const base = process.env.FORGE_ACCOUNT_URL!
    await account.signUpAccount({ name: 'Ayşe', email: 'ayse@ornek.com', password: 'gizli-sifre', usageStats: false })
    const link = (kind: string, type: string) => `${base}/auth/v1/verify?token=th-${kind}-ayse@ornek.com&type=${type}&redirect_to=http://localhost:3000`
    await expect(account.verifyAccount('ayse@ornek.com', link('signup', 'recovery'), 'signup')).rejects.toThrow(/şifre sıfırlama|password reset/)
    await expect(account.verifyAccount('ayse@ornek.com', 'https://baska.supabase.co/auth/v1/verify?token=th-signup-ayse@ornek.com&type=signup', 'signup')).rejects.toThrow(
      /başka bir hesap sunucusuna|another account server/
    )
    await expect(account.verifyAccount('ayse@ornek.com', 'http://localhost:3000/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid', 'signup')).rejects.toThrow(
      /süresi dolmuş|expired/
    )
    await expect(account.verifyAccount('ayse@ornek.com', 'https://ornek.com/hosgeldin', 'signup')).rejects.toThrow(/doğrulama bilgisi yok|no verification data/)
    expect((await account.verifyAccount('ayse@ornek.com', `  ${link('signup', 'signup')}  `, 'signup')).state.status).toBe('signedIn')
    // Aynı bağlantı ikinci kez çalışmaz
    await account.signOutAccount()
    await expect(account.verifyAccount('ayse@ornek.com', link('signup', 'signup'), 'signup')).rejects.toThrow(/süresi dolmuş|expired/)

    await account.recoverAccount('ayse@ornek.com')
    await expect(account.verifyAccount('ayse@ornek.com', link('recovery', 'signup'), 'recovery')).rejects.toThrow(/şifre sıfırlama bağlantısı değil|not a password reset link/)
    const r = await account.verifyAccount('ayse@ornek.com', link('recovery', 'recovery'), 'recovery')
    expect(r.next).toBe('reset')
    expect((await account.setNewPassword('yeni-sifre-9')).state.status).toBe('signedIn')
  })

  it('tıklandıktan sonra tarayıcının açtığı adres de olur (#refresh_token)', async () => {
    await signedUp()
    const st = JSON.parse(fs.readFileSync(sessionFile, 'utf8'))
    expect(st.url).toBe(process.env.FORGE_ACCOUNT_URL)
    await account.recoverAccount('ayse@ornek.com')
    const u = byEmail('ayse@ornek.com')!
    const { refresh_token } = issue(u)
    await account.signOutAccount()
    const r = await account.verifyAccount('ayse@ornek.com', `http://localhost:3000/#access_token=x&expires_in=3600&refresh_token=${refresh_token}&token_type=bearer&type=recovery`, 'recovery')
    expect(r.next).toBe('reset')
  })

  it('yerleşik e-postanın ulaşamadığı adres anlaşılır', () => {
    expect(friendlyError('email_address_not_authorized', 'Email address "x@y.com" cannot be used as it is not authorized', 400)).toMatch(/yöneticisine|admin/)
  })

  it('sayfa kayıtları yalnızca paylaşım açıkken; geçersiz ve art arda aynı sayfa atılır; kapanışta saklanıp sonra gider', async () => {
    await signedUp()
    account.trackPage('library')
    await account.flushUsage()
    expect(S.events.filter((e) => e.kind === 'page')).toEqual([])

    await account.updateAccount({ usageStats: true })
    expect(byEmail('ayse@ornek.com')!.usage_stats).toBe(true)
    for (const p of ['library', 'library', 'BAD PAGE!', 'world', 'settings']) account.trackPage(p)
    await account.flushUsage()
    expect(S.events.filter((e) => e.kind === 'page').map((e) => e.name)).toEqual(['library', 'world', 'settings'])

    account.trackPage('anim')
    account.shutdownAccount()
    expect(JSON.parse(fs.readFileSync(queueFile, 'utf8')).map((e: { name: string }) => e.name)).toEqual(['anim'])
    await init()
    await account.flushUsage()
    expect(S.events.filter((e) => e.kind === 'page').map((e) => e.name)).toContain('anim')

    // Paylaşım kapanınca sıra boşalır
    account.trackPage('jobs')
    await account.updateAccount({ usageStats: false })
    await account.flushUsage()
    expect(S.events.filter((e) => e.name === 'jobs')).toEqual([])
  })

  it('profil: ad değişir, boş ad reddedilir', async () => {
    await signedUp()
    const st = await account.updateAccount({ name: '  Ayşe Kaya ' })
    expect(st.user?.name).toBe('Ayşe Kaya')
    expect(byEmail('ayse@ornek.com')!.name).toBe('Ayşe Kaya')
    await expect(account.updateAccount({ name: '  ' })).rejects.toThrow(/boş|empty/)
  })

  it('yönetici listesi: yönetici olmayana kapalı; yöneticiye kullanıcılar ve sayfa sayıları', async () => {
    await signedUp('ayse@ornek.com', true)
    await expect(account.adminUsers()).rejects.toThrow(/yöneticilere|admins/)
    byEmail('ayse@ornek.com')!.role = 'admin'
    // Rol açılışta / günlük kayıtta öğrenilir
    await init()
    expect(account.accountState().user?.admin).toBe(true)
    account.trackPage('library')
    account.trackPage('world')
    account.trackPage('library')
    await account.flushUsage()
    const rows = await account.adminUsers()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ email: 'ayse@ornek.com', role: 'admin', confirmed: true, usageStats: true, opens: 2, appVersion: '0.23.0', pages30: { library: 2, world: 1 } })
  })

  it('çıkış ve hesap silme', async () => {
    await signedUp()
    expect((await account.signOutAccount()).status).toBe('signedOut')
    expect(fs.existsSync(sessionFile)).toBe(false)
    expect(account.accountAllows('project:load')).toBe(false)
    await account.signInAccount('ayse@ornek.com', 'gizli-sifre')
    const st = await account.deleteAccount()
    expect(st.status).toBe('signedOut')
    expect(st.notice).toMatch(/silindi|deleted/)
    expect(byEmail('ayse@ornek.com')).toBeUndefined()
  })

  it('kurulu olmayan şema ve sunucu hataları anlaşılır', () => {
    expect(friendlyError('PGRST202', 'Could not find the function', 404)).toMatch(/server\/accounts\.sql/)
    expect(friendlyError('over_email_send_rate_limit', 'email rate limit exceeded', 429)).toMatch(/çok fazla e-posta|Too many emails/i)
    expect(friendlyError('503', 'down', 503)).toMatch(/503/)
  })

  it('aynı ağdan günlük hesap sınırı tek dilde ve "yarın" diye gösterilir', () => {
    // server/signup-limit.sql'in döndürdüğü mesajla aynı
    const raw = 'Bu ağdan bugün çok fazla hesap açıldı: yarın yeniden deneyin. / Too many accounts were created from this network today: try again tomorrow.'
    for (const code of ['403', 'unexpected_failure', 'hook_error']) {
      const m = friendlyError(code, raw, 403)
      expect(m).toMatch(/yarın|tomorrow/i)
      expect(m).not.toContain(' / ')
    }
  })
})

describe('yönetici özeti', () => {
  const now = Date.parse('2026-12-02T12:00:00Z')
  const row = (o: Partial<AdminUserRow>): AdminUserRow => ({
    id: 'x',
    email: 'a@b.co',
    name: 'A',
    role: 'user',
    confirmed: true,
    usageStats: false,
    createdAt: '2026-01-01T00:00:00Z',
    opens: 0,
    activeDays30: 0,
    pages30: {},
    ...o
  })

  it('sayılar, "önce" metni ve CSV', () => {
    const rows = [row({ lastSeenAt: '2026-12-02T11:00:00Z', createdAt: '2026-11-30T00:00:00Z' }), row({ lastSeenAt: '2026-11-20T00:00:00Z', confirmed: false }), row({})]
    expect(summarize(rows, now)).toEqual({ total: 3, active7: 1, active30: 2, new7: 1, unconfirmed: 1 })
    expect(ago('2026-12-02T11:59:30Z', now)).toMatch(/şimdi|just now/)
    expect(ago('2026-12-02T09:00:00Z', now)).toMatch(/3/)
    expect(ago(undefined, now)).toMatch(/hiç|never/)
    const csv = usersCsv([row({ name: 'Kaya, Ayşe', pages30: { library: 2, world: 1 } })])
    expect(csv.split('\n')[0]).toMatch(/^email,name,role/)
    expect(csv).toContain('"Kaya, Ayşe"')
    expect(csv).toContain('library:2 world:1')
  })
})

describe('anahtar güvenliği', () => {
  const jwt = (role: string) => `x.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.y`
  it('gizli anahtar tanınır ve uygulamada üyeliği açmaz', async () => {
    const { isSecretKey } = await import('../src/main/account/client')
    expect(isSecretKey('sb_secret_abc')).toBe(true)
    expect(isSecretKey(jwt('service_role'))).toBe(true)
    expect(isSecretKey(jwt('anon'))).toBe(false)
    expect(isSecretKey('sb_publishable_abc')).toBe(false)
    const key = process.env.FORGE_ACCOUNT_KEY
    process.env.FORGE_ACCOUNT_KEY = 'sb_secret_abc'
    try {
      expect(account.loadConfig()).toBeNull()
    } finally {
      process.env.FORGE_ACCOUNT_KEY = key
    }
  })
})
