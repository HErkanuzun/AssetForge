// SPDX-License-Identifier: AGPL-3.0-only
// Web sürümünde üyelik: masaüstündeki akışın (src/main/account/account.ts) tarayıcı karşılığı. Aynı Supabase sunucusu,
// aynı istemci (shared/accountClient.ts). Oturum bu tarayıcıda (localStorage) tutulur. Hesapsız da açılır: projeler bu
// tarayıcıda kalır (cloudBridge.ts), hesap açılınca buluta taşınır; masaüstüne iş göndermek hesap ister.
import fileConfig from '../../../../account.config.json'
import * as api from '../../../shared/accountClient'
import { AccountError, type AccountConfig, type Session } from '../../../shared/accountClient'
import { docsUrl } from '../../../shared/docs'
import { getLang, L } from '../../../shared/i18n'
import type { AccountResult, AccountSignUp, AccountState, AccountStatus, AccountUser } from '../../../shared/types'

const STORE = 'forge.cloud.session'
const GUEST = 'forge.cloud.guest'
const MIN_PASSWORD = 8
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface Stored {
  session: Session
  name: string
  admin: boolean
  usageStats: boolean
}

/** Sunucu: account.config.json (derlemeye gömülür); geliştirmede VITE_FORGE_ACCOUNT_URL / VITE_FORGE_ACCOUNT_KEY */
export function cloudConfig(): AccountConfig | null {
  const env = import.meta.env as Record<string, string | undefined>
  const file = fileConfig as { url?: string; key?: string }
  const url = (env.VITE_FORGE_ACCOUNT_URL || file.url || '').trim().replace(/\/+$/, '')
  const key = (env.VITE_FORGE_ACCOUNT_KEY || file.key || '').trim()
  if (!key || api.isSecretKey(key)) return null
  return /^https?:\/\//.test(url) ? { url, key } : null
}

const cfg = cloudConfig()
let stored: Stored | null = read()
let recovery: Session | null = null
let refreshing: Promise<Session> | null = null
function guestFlag(): boolean {
  try {
    return localStorage.getItem(GUEST) === '1'
  } catch {
    return false
  }
}
function setGuest(on: boolean): void {
  try {
    if (on) localStorage.setItem(GUEST, '1')
    else localStorage.removeItem(GUEST)
  } catch {
    /* depolama kapalı: bu sekmede hesapsız */
  }
}

let state: AccountState = { required: true, status: stored ? 'checking' : guestFlag() ? 'guest' : 'signedOut', privacyUrl: docsUrl('privacy') }
const listeners = new Set<(s: AccountState) => void>()

function read(): Stored | null {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Stored | null
    return s?.session?.refresh_token ? s : null
  } catch {
    return null
  }
}
function write(): void {
  try {
    if (stored) localStorage.setItem(STORE, JSON.stringify(stored))
    else localStorage.removeItem(STORE)
  } catch {
    /* depolama kapalı: oturum yalnız bu sekmede */
  }
}

const userOf = (s: Stored): AccountUser => ({
  id: s.session.user.id,
  email: s.session.user.email,
  name: s.name,
  admin: s.admin,
  usageStats: s.usageStats,
  createdAt: s.session.user.created_at
})

function setState(status: AccountStatus, notice?: string): void {
  const st: AccountState = { required: true, status, privacyUrl: docsUrl('privacy') }
  if (stored && status !== 'signedOut') st.user = userOf(stored)
  if (notice) st.notice = notice
  if (!cfg) st.notice = L('Bu web sürümünde hesap sunucusu tanımlı değil', 'No account server is set up for this web build', '此网页版未配置账号服务器')
  state = st
  for (const fn of listeners) fn(state)
}

export const accountState = (): AccountState => state
export function onAccountState(fn: (s: AccountState) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function need(): AccountConfig {
  if (!cfg) throw new Error(L('Bu web sürümünde hesap sunucusu tanımlı değil', 'No account server is set up for this web build', '此网页版未配置账号服务器'))
  return cfg
}
function cleanEmail(email: string): string {
  const e = String(email ?? '')
    .trim()
    .toLowerCase()
  if (!EMAIL_RE.test(e)) throw new Error(L('Geçerli bir e-posta adresi yazın', 'Enter a valid email address', '请输入有效的电子邮箱地址'))
  return e
}
function checkPassword(password: string): void {
  if (String(password ?? '').length < MIN_PASSWORD)
    throw new Error(L(`Şifre en az ${MIN_PASSWORD} karakter olmalı`, `The password must be at least ${MIN_PASSWORD} characters`, `密码长度至少为 ${MIN_PASSWORD} 个字符`))
}

/** Geçerli erişim anahtarı (süresi dolmak üzereyse yenilenir; aynı anda tek yenileme) */
export async function freshSession(force = false): Promise<Session> {
  if (!cfg || !stored) throw new AccountError(L('Giriş yapılmamış', 'Not signed in', '尚未登录'), 'not_signed_in', 401)
  if (!force && stored.session.expires_at * 1000 - 60_000 > Date.now()) return stored.session
  const c = cfg
  refreshing ??= api
    .refresh(c, stored.session.refresh_token)
    .then((s) => {
      if (stored) {
        stored.session = s
        write()
      }
      return s
    })
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

/** Bulut işlemleri için sunucu ve erişim anahtarı */
export async function cloudAuth(): Promise<{ cfg: AccountConfig; token: string; userId: string }> {
  const s = await freshSession()
  return { cfg: need(), token: s.access_token, userId: s.user.id }
}

function browserLabel(): string {
  const ua = navigator.userAgent
  const b = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  const os = /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Linux/.test(ua) ? 'Linux' : ''
  return `Web · ${b}${os ? ` · ${os}` : ''}`
}

async function checkin(open: boolean): Promise<void> {
  if (!cfg || !stored) return
  const s = await freshSession()
  const r = await api.rpc<{ role?: string; usage_stats?: boolean; name?: string } | null>(cfg, s.access_token, 'af_checkin', {
    p_version: `${__APP_VERSION__}-web`,
    p_os: browserLabel(),
    p_locale: getLang(),
    p_open: open
  })
  if (!stored) return
  stored.admin = r?.role === 'admin'
  if (typeof r?.usage_stats === 'boolean') stored.usageStats = r.usage_stats
  if (r?.name) stored.name = r.name
  write()
}

/** Açılış: kayıtlı oturum varsa doğrulanır */
export async function initCloudAccount(): Promise<void> {
  if (!cfg || !stored) return setState(guestFlag() ? 'guest' : 'signedOut')
  try {
    await freshSession(true)
  } catch (e) {
    if (e instanceof AccountError && e.network) return setState('offline')
    stored = null
    write()
    return setState('signedOut', (e as Error).message)
  }
  await checkin(true).catch(() => undefined)
  setState('signedIn')
}

async function begin(s: Session, o: { name?: string; usageStats?: boolean } = {}): Promise<void> {
  const meta = s.user.user_metadata ?? {}
  stored = { session: s, name: o.name ?? String(meta.name ?? ''), admin: false, usageStats: o.usageStats ?? meta.usage_stats === true }
  recovery = null
  write()
  setGuest(false)
  await checkin(true).catch(() => undefined)
  setState('signedIn')
}

/** Hesapsız devam: projeler bu tarayıcıda tutulur */
export function continueAsGuest(): AccountState {
  if (stored) return state
  setGuest(true)
  setState('guest')
  return state
}

export async function signUp(input: AccountSignUp): Promise<AccountResult> {
  const c = need()
  const name = String(input?.name ?? '')
    .trim()
    .slice(0, 80)
  if (!name) throw new Error(L('Adınızı yazın', 'Enter your name', '请输入你的名字'))
  const email = cleanEmail(input.email)
  checkPassword(input.password)
  const usageStats = input.usageStats === true
  const r = await api.signUp(c, email, input.password, { name, usage_stats: usageStats })
  if (r.session) {
    await begin(r.session, { name, usageStats })
    return { state }
  }
  const ids = (r.user as { identities?: unknown[] } | undefined)?.identities
  if (Array.isArray(ids) && ids.length === 0)
    throw new Error(
      L('Bu e-postayla zaten bir hesap var: giriş yapın ya da şifrenizi sıfırlayın', 'An account with this email already exists: sign in or reset your password', '该邮箱已注册账号：请登录或重置密码')
    )
  return { state, next: 'verify', info: L(`${email} adresine bir doğrulama kodu gönderdik`, `We sent a verification code to ${email}`, `我们已向 ${email} 发送验证码`) }
}

export async function signIn(email: string, password: string): Promise<AccountResult> {
  const c = need()
  const e = cleanEmail(email)
  if (!password) throw new Error(L('Şifrenizi yazın', 'Enter your password', '请输入密码'))
  try {
    await begin(await api.signIn(c, e, password))
    return { state }
  } catch (err) {
    if (err instanceof AccountError && err.code === 'email_not_confirmed') {
      await api.resendSignup(c, e).catch(() => undefined)
      return {
        state,
        next: 'verify',
        info: L(
          `E-posta adresiniz henüz doğrulanmadı: ${e} adresine yeni bir kod gönderdik`,
          `Your email address is not verified yet: we sent a new code to ${e}`,
          `你的邮箱地址尚未验证：我们已向 ${e} 发送了新的验证码`
        )
      }
    }
    throw err
  }
}

export async function verify(email: string, code: string, kind: 'signup' | 'recovery'): Promise<AccountResult> {
  const c = need()
  const which = kind === 'recovery' ? 'recovery' : 'signup'
  const raw = String(code ?? '').trim()
  let s: Session
  if (api.looksLikeLink(raw)) s = await api.verifyLink(c, which, raw)
  else {
    const token = raw.replace(/\s+/g, '')
    if (!/^\d{6,10}$/.test(token))
      throw new Error(L('E-postadaki 6 haneli kodu ya da e-postadaki bağlantıyı yapıştırın', 'Paste the 6-digit code or the link from the email', '请粘贴邮件中的 6 位验证码或链接'))
    s = await api.verifyCode(c, which, cleanEmail(email), token)
  }
  if (kind === 'recovery') {
    recovery = s
    return { state, next: 'reset' }
  }
  await begin(s)
  return { state }
}

export const resend = async (email: string): Promise<void> => void (await api.resendSignup(need(), cleanEmail(email)))
export const recover = async (email: string): Promise<void> => void (await api.sendRecovery(need(), cleanEmail(email)))

export async function setPassword(password: string): Promise<AccountResult> {
  const c = need()
  checkPassword(password)
  const s = recovery ?? (stored ? await freshSession() : null)
  if (!s) throw new Error(L('Önce e-postadaki kodu girin', 'Enter the code from the email first', '请先输入邮件中的验证码'))
  await api.updateUser(c, s.access_token, { password })
  if (recovery) await begin(recovery)
  return { state }
}

export async function update(patch: { name?: string; usageStats?: boolean }): Promise<AccountState> {
  const c = need()
  const s = await freshSession()
  const name = typeof patch?.name === 'string' ? patch.name.trim().slice(0, 80) : undefined
  if (name === '') throw new Error(L('Ad boş olamaz', 'The name cannot be empty', '姓名不能为空'))
  const usage = typeof patch?.usageStats === 'boolean' ? patch.usageStats : undefined
  await api.rpc(c, s.access_token, 'af_set_profile', { p_name: name ?? null, p_usage_stats: usage ?? null })
  if (stored) {
    if (name) stored.name = name
    if (usage !== undefined) stored.usageStats = usage
    write()
  }
  setState('signedIn')
  return state
}

export async function signOut(): Promise<AccountState> {
  if (cfg && stored) await api.signOut(cfg, stored.session.access_token).catch(() => undefined)
  stored = null
  recovery = null
  write()
  setState('signedOut')
  return state
}

export async function remove(): Promise<AccountState> {
  const c = need()
  const s = await freshSession()
  await api.rpc(c, s.access_token, 'af_delete_account')
  stored = null
  write()
  setState('signedOut', L('Hesabınız, kullanım kayıtlarınız ve bulut projeleriniz silindi', 'Your account, usage records and cloud projects were deleted', '你的账号、使用记录和云端项目已删除'))
  return state
}

/** Sayfa açılışı (yalnız kullanıcı paylaşmayı kabul ettiyse); web'de tek tek gönderilir */
export async function track(page: string): Promise<void> {
  if (!cfg || !stored?.usageStats || !/^[a-z][a-z0-9:_-]{0,39}$/.test(page)) return
  const s = await freshSession()
  await api.rpc(cfg, s.access_token, 'af_track', { p_events: [{ name: page, at: new Date().toISOString() }], p_version: `${__APP_VERSION__}-web` }).catch(() => undefined)
}
