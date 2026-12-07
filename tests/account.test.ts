// SPDX-License-Identifier: AGPL-3.0-only
// Üyelik: sahte bir Supabase (Auth + RPC) sunucusuyla kayıt, e-posta kodu, giriş, oturum yenileme, çevrimdışı süre,
// şifre sıfırlama, kullanım kayıtları, yönetici listesi, çıkış ve hesap silme; hesapsız kullanım, anonim kurulum sayımı ve
// ilk giriş soruları. SQL'in kendisi: server/accounts.sql, server/guests.sql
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
import { GUEST_TRIAL } from '../src/shared/trial'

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
interface FakeInstall {
  opens: number
  member: boolean
  wasGuest: boolean
  version: string
}
const S = {
  installs: new Map<string, FakeInstall>(),
  surveys: new Map<string, Record<string, unknown>>(),
  guestCalls: [] as { fn: string; auth: boolean }[],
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
  // Anonim sayım: hesapsız da çağrılır (server/guests.sql)
  if (route.startsWith('POST /rest/v1/rpc/af_guest_')) {
    const fn = route.slice('POST /rest/v1/rpc/'.length)
    S.guestCalls.push({ fn, auth: !!auth })
    const id = String(body.p_install)
    const rec = () => S.installs.get(id) ?? { opens: 0, member: false, wasGuest: false, version: '' }
    if (fn === 'af_guest_ping') {
      const r = rec()
      r.opens += body.p_open ? 1 : 0
      r.member = body.p_member === true
      r.wasGuest ||= !r.member
      r.version = String(body.p_version)
      S.installs.set(id, r)
      return [204, null]
    }
    if (fn === 'af_guest_survey') {
      S.installs.set(id, rec())
      S.surveys.set(id, body)
      return [204, null]
    }
    if (fn === 'af_guest_forget') {
      S.installs.delete(id)
      S.surveys.delete(id)
      return [204, null]
    }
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
    if (fn === 'af_admin_installs') {
      if (me.role !== 'admin') return [403, { code: '42501', message: 'admins only' }]
      const all = [...S.installs.values()]
      return [
        200,
        {
          installs: all.length,
          guests: all.filter((i) => !i.member).length,
          members: all.filter((i) => i.member).length,
          converted: all.filter((i) => i.member && i.wasGuest).length,
          answered: S.surveys.size,
          purpose: { game: 2, mod: '1' },
          orgs: [{ name: 'Kuzey', size: 'solo', member: false, at: '2026-12-01' }, { bad: true }]
        }
      ]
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
const installFile = path.join(home, 'install.json')
const fresh = () => {
  S.installs.clear()
  S.surveys.clear()
  S.guestCalls = []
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
  fs.rmSync(installFile, { force: true })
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

describe('hesapsız kullanım ve anonim sayım', () => {
  // Sayım arka planda gider: önceki testin yoldaki isteği bitsin, sonra sahte sunucu boşalsın
  beforeEach(async () => {
    await new Promise((r) => setTimeout(r, 40))
    fresh()
  })
  const only = () => [...S.installs.entries()][0]

  it('"Hesapsız devam et": uygulama açılır ve öyle kalır; sayım kimliksiz gider, bulut kapalı', async () => {
    await init()
    expect(account.accountState()).toMatchObject({ status: 'signedOut', anonStats: true, survey: true })
    expect(account.accountAllows('project:load')).toBe(false)
    const ran: string[] = []
    account.whenAccountActive(() => ran.push('mcp'))
    const st = account.continueAsGuest()
    expect(st.status).toBe('guest')
    expect(st.user).toBeUndefined()
    expect(ran).toEqual(['mcp'])
    expect(account.accountAllows('project:load')).toBe(true)
    expect(await account.cloudAuth()).toBeNull()
    await vi.waitFor(() => expect(S.installs.size).toBe(1))
    const [id, rec] = only()
    expect(rec).toMatchObject({ member: false, opens: 1, version: '0.23.0' })
    expect(S.guestCalls.every((c) => !c.auth)).toBe(true)
    // Bu bilgisayarda yalnızca rastgele kimlik ve tercihler; e-posta, ad yok
    await vi.waitFor(() => expect(JSON.parse(fs.readFileSync(installFile, 'utf8')).pingDay).toBeTruthy())
    const file = JSON.parse(fs.readFileSync(installFile, 'utf8'))
    expect(file).toMatchObject({ id, guest: true })
    expect(Object.keys(file).sort()).toEqual(['guest', 'id', 'pingDay'])
    // Yeniden açılış: giriş ekranı yerine yine hesapsız, aynı kimlik
    await init()
    expect(account.accountState().status).toBe('guest')
    await vi.waitFor(() => expect(S.installs.get(id)?.opens).toBe(2))
    expect(S.installs.size).toBe(1)
  })

  it('hesapsız deneme: yapay zekâ ve üretim sınırlı; hata veren istek hak harcamaz; sayaç bu bilgisayarda; hesapla sınırsız', async () => {
    await init()
    // Giriş ekranında ve hesapsız seçilmeden sayaç yok
    expect(account.accountState().trial).toBeUndefined()
    account.reserveTrial(1)()
    expect(account.continueAsGuest().trial).toEqual({ used: 0, limit: GUEST_TRIAL })
    // Ücretsiz işlem hak harcamaz; hata veren istek hakkını geri alır (iki kez çağrılsa da bir kez)
    account.reserveTrial(0)
    const refund = account.reserveTrial(1)
    expect(account.accountState().trial?.used).toBe(1)
    refund()
    refund()
    expect(account.accountState().trial?.used).toBe(0)
    for (let i = 0; i < GUEST_TRIAL; i++) account.reserveTrial(1)
    expect(account.accountState().trial).toEqual({ used: GUEST_TRIAL, limit: GUEST_TRIAL })
    expect(account.accountState().trialAsk).toBeUndefined()
    // Hak bitti: işlem yapılmaz, arayüz hesap penceresini açsın diye sayı artar
    expect(() => account.reserveTrial(1)).toThrow(account.TrialError)
    expect(() => account.reserveTrial(1)).toThrow(/ücretsiz hesap|free account/i)
    expect(account.accountState().trialAsk).toBe(2)
    expect(account.accountState().trial?.used).toBe(GUEST_TRIAL)
    // Sayaç kalıcı (install.json) ve sunucuya gitmez
    expect(JSON.parse(fs.readFileSync(installFile, 'utf8')).trialUsed).toBe(GUEST_TRIAL)
    await init()
    expect(account.accountState()).toMatchObject({ status: 'guest', trial: { used: GUEST_TRIAL } })
    expect(account.accountState().trialAsk).toBeUndefined()
    expect(JSON.stringify(S.guestCalls)).not.toMatch(/trial/i)
    // Ücretsiz hesap: sınırsız
    S.autoconfirm = true
    await account.signUpAccount({ name: 'Can', email: 'can@ornek.com', password: '12345678', usageStats: false })
    expect(account.accountState().status).toBe('signedIn')
    expect(account.accountState().trial).toBeUndefined()
    for (let i = 0; i < 3; i++) account.reserveTrial(1)()
    expect(JSON.parse(fs.readFileSync(installFile, 'utf8')).trialUsed).toBe(GUEST_TRIAL)
  })

  it('"hesap aç" kartı yalnızca hesapsızken; kapatılınca yeniden açılışta da kapalı', async () => {
    await init()
    expect(account.accountState().guestNudge).toBe(false)
    expect(account.continueAsGuest().guestNudge).toBe(true)
    expect(account.dismissNudge().guestNudge).toBe(false)
    await init()
    expect(account.accountState()).toMatchObject({ status: 'guest', guestNudge: false })
  })

  it('hesapsızken hesap açınca sayım "hesaplı" olur; çıkışta yine giriş ekranı gelir', async () => {
    await init()
    account.continueAsGuest()
    await vi.waitFor(() => expect(S.installs.size).toBe(1))
    S.autoconfirm = true
    await account.signUpAccount({ name: 'Can', email: 'can@ornek.com', password: '12345678', usageStats: false })
    expect(account.accountState().status).toBe('signedIn')
    await vi.waitFor(() => expect(only()[1]).toMatchObject({ member: true, wasGuest: true }))
    expect(S.installs.size).toBe(1)
    await account.signOutAccount()
    expect(account.accountState().status).toBe('signedOut')
    await init()
    expect(account.accountState().status).toBe('signedOut')
  })

  it('ilk giriş soruları: tanınmayan seçenek ve fazla metin atılır, bir kez sorulur', async () => {
    await init()
    account.continueAsGuest()
    const st = await account.submitSurvey({
      purpose: ['game', 'bogus', 'game'],
      orgSize: 'huge',
      orgName: '  Kuzey\nStüdyo ' + 'x'.repeat(200),
      heard: 'other',
      heardOther: 'bir podcast'
    })
    expect(st.survey).toBe(false)
    const sv = [...S.surveys.values()][0]
    expect(sv).toMatchObject({ p_purpose: ['game'], p_org_size: null, p_heard: 'other', p_heard_other: 'bir podcast', p_member: false })
    expect(String(sv.p_org_name)).toMatch(/^Kuzey Stüdyo x+$/)
    expect(String(sv.p_org_name)).toHaveLength(80)
    await init()
    expect(account.accountState().survey).toBe(false)
  })

  it('geçilen ya da boş bırakılan sorular gönderilmez', async () => {
    await init()
    account.continueAsGuest()
    expect((await account.submitSurvey({ purpose: [], orgName: '   ' })).survey).toBe(false)
    expect((await account.submitSurvey(null)).survey).toBe(false)
    expect(S.surveys.size).toBe(0)
  })

  it('sunucuya ulaşılamazsa yanıtlar saklanır, kullanıcı beklemez; sonraki sayımda gider', async () => {
    await init()
    account.continueAsGuest()
    await vi.waitFor(() => expect(S.installs.size).toBe(1))
    S.down = true
    expect((await account.submitSurvey({ purpose: ['learning'] })).survey).toBe(false)
    expect(S.surveys.size).toBe(0)
    S.down = false
    await account.pingInstall(false)
    expect([...S.surveys.values()][0]).toMatchObject({ p_purpose: ['learning'] })
    expect(JSON.parse(fs.readFileSync(installFile, 'utf8')).queued).toBeUndefined()
  })

  it('sayım kapatılınca kayıt ve yanıtlar sunucudan silinir, kimlik yenilenir; çevrimdışıysa sonra silinir', async () => {
    await init()
    account.continueAsGuest()
    await vi.waitFor(() => expect(S.installs.size).toBe(1))
    const [oldId] = only()
    await account.submitSurvey({ purpose: ['mod'] })
    S.down = true
    expect((await account.setAnonStats(false)).anonStats).toBe(false)
    expect(S.installs.size).toBe(1)
    S.down = false
    await account.activeCheck()
    await vi.waitFor(() => expect(S.installs.size).toBe(0))
    expect(S.surveys.size).toBe(0)
    // Kapalıyken hiçbir sayım gitmez
    const pings = () => S.guestCalls.filter((c) => c.fn === 'af_guest_ping').length
    const n = pings()
    await account.pingInstall(true)
    await init()
    await new Promise((r) => setTimeout(r, 30))
    expect(pings()).toBe(n)
    // Yeniden açınca yeni bir kimlikle sayılır
    expect((await account.setAnonStats(true)).anonStats).toBe(true)
    expect(S.installs.size).toBe(1)
    expect(only()[0]).not.toBe(oldId)
  })

  it('hesapla açıkken de sayılır; yönetici özeti yalnızca yöneticiye', async () => {
    await signedUp()
    await vi.waitFor(() => expect(only()?.[1]).toMatchObject({ member: true, wasGuest: false }))
    await expect(account.adminInstalls()).rejects.toThrow()
    ;[...S.users.values()][0].role = 'admin'
    const r = await account.adminInstalls()
    expect(r).toMatchObject({ installs: 1, members: 1, guests: 0, converted: 0, purpose: { game: 2, mod: 1 }, versions: {}, heardOther: [] })
    expect(r.orgs).toEqual([{ name: 'Kuzey', size: 'solo', member: false, at: '2026-12-01' }])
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
