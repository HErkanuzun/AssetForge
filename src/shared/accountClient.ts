// SPDX-License-Identifier: AGPL-3.0-only
// Üyelik sunucusu (Supabase Auth + PostgREST) için küçük REST istemcisi: kayıt, e-posta kodu, giriş, oturum yenileme,
// şifre sıfırlama, çıkış ve veritabanı işlevleri (RPC). Bağımlılık yok, yalnızca fetch: masaüstü (ana süreç) ve web
// sürümü (tarayıcı) aynı istemciyi kullanır. Sunucu tarafı: server/accounts.sql, server/cloud.sql
import { L } from './i18n'

export interface AccountConfig {
  /** https://<proje>.supabase.co */
  url: string
  /** Yayınlanabilir (publishable / anon) anahtar: istemciye gömülmek için tasarlanmıştır, gizli değildir */
  key: string
}

export interface AuthUser {
  id: string
  email: string
  created_at?: string
  email_confirmed_at?: string | null
  user_metadata?: Record<string, unknown>
}

export interface Session {
  access_token: string
  refresh_token: string
  /** Saniye (Unix) */
  expires_at: number
  user: AuthUser
}

export class AccountError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number
  ) {
    super(message)
  }
  /** Sunucuya ulaşılamadı ya da sunucu hata verdi: kayıtlı oturum için çevrimdışı sayılır */
  get network(): boolean {
    return this.status === 0 || this.status >= 500
  }
}

const TIMEOUT_MS = 15_000

/** Sunucunun hata kodunu kullanıcının anlayacağı cümleye çevirir */
export function friendlyError(code: string, raw: string, status: number): string {
  const c = code.toLowerCase()
  const r = raw.toLowerCase()
  if (c === 'invalid_credentials' || r.includes('invalid login credentials')) return L('E-posta ya da şifre yanlış', 'Wrong email or password', '邮箱或密码错误')
  if (c === 'email_not_confirmed' || r.includes('email not confirmed'))
    return L('E-posta adresiniz henüz doğrulanmadı: e-postanıza gelen kodu girin', 'Your email address is not verified yet: enter the code from the email', '你的邮箱尚未验证：请输入邮件中的验证码')
  if (c === 'user_already_exists' || c === 'email_exists' || r.includes('already registered'))
    return L(
      'Bu e-postayla zaten bir hesap var: giriş yapın ya da şifrenizi sıfırlayın',
      'An account with this email already exists: sign in or reset your password',
      '该邮箱已注册账号：请登录或重置密码'
    )
  // server/signup-limit.sql: aynı ağdan günlük hesap sınırı (sunucu iki dilli mesaj döndürür)
  if (r.includes('too many accounts were created from this network'))
    return L('Bu ağdan bugün çok fazla hesap açıldı: yarın yeniden deneyin', 'Too many accounts were created from this network today: try again tomorrow', '今天此网络创建的账号过多：请明天再试')
  if (c === 'weak_password' || r.includes('password should')) return L(`Şifre yeterince güçlü değil (${raw})`, `The password is not strong enough (${raw})`, `密码强度不够（${raw}）`)
  if (c === 'otp_expired' || r.includes('token has expired') || r.includes('otp'))
    return L('Kod yanlış ya da süresi dolmuş: yeni kod isteyin', 'The code is wrong or has expired: ask for a new one', '验证码错误或已过期：请重新获取')
  if (c.startsWith('over_email_send_rate_limit') || r.includes('email rate limit'))
    return L('Kısa sürede çok fazla e-posta istendi: birkaç dakika sonra yeniden deneyin', 'Too many emails were requested: try again in a few minutes', '短时间内请求了过多邮件：请几分钟后再试')
  if (status === 429 || c.startsWith('over_')) return L('Çok fazla deneme: birkaç dakika bekleyin', 'Too many attempts: wait a few minutes', '尝试次数过多：请等待几分钟')
  if (c === 'signup_disabled' || r.includes('signups not allowed')) return L('Yeni kayıtlar şu an kapalı', 'New sign-ups are closed at the moment', '新用户注册目前已关闭')
  // Supabase'in yerleşik e-postası yalnızca proje ekibine gönderir (özel SMTP kurulmamış)
  if (c === 'email_address_not_authorized' || r.includes('not authorized'))
    return L(
      'Hesap sunucusu bu adrese henüz e-posta gönderemiyor. Lütfen AssetForge yöneticisine bildirin.',
      'The account server cannot send email to this address yet. Please tell the AssetForge admin.',
      '账号服务器暂时无法向此地址发送邮件。请联系造物工坊管理员。'
    )
  if (c === 'email_address_invalid' || r.includes('invalid format') || (r.includes('email address') && r.includes('invalid')))
    return L('E-posta adresi geçersiz', 'The email address is not valid', '电子邮件地址无效')
  if (c === 'user_banned') return L('Bu hesap askıya alınmış', 'This account is suspended', '此账号已被停用')
  if (c === 'refresh_token_not_found' || c === 'refresh_token_already_used' || c === 'session_not_found' || r.includes('refresh token'))
    return L('Oturumun süresi doldu: yeniden giriş yapın', 'Your session has expired: sign in again', '你的会话已过期：请重新登录')
  if (c === '42501' || r.includes('admins only')) return L('Bu görünüm yalnızca yöneticilere açık', 'Only admins can open this view', '仅管理员可打开此视图')
  if (c === 'user_not_found') return L('Hesap bulunamadı (silinmiş olabilir)', 'Account not found (it may have been deleted)', '未找到账号（可能已被删除）')
  if (c === 'pgrst202' || c === '42883')
    return L(
      'Üyelik sunucusunda AssetForge tabloları kurulmamış (server/accounts.sql çalıştırılmalı)',
      'The AssetForge tables are not set up on the account server (run server/accounts.sql)',
      '账号服务器尚未初始化造物工坊数据表（请运行 server/accounts.sql）'
    )
  if (status >= 500) return L(`Üyelik sunucusu şu an yanıt vermiyor (${status})`, `The account server is not responding right now (${status})`, `账号服务器暂时无响应（${status}）`)
  return raw || L(`Üyelik sunucusu hata verdi (${status})`, `The account server returned an error (${status})`, `账号服务器返回错误（${status}）`)
}

export const offlineMessage = () =>
  L('Üyelik sunucusuna ulaşılamadı: internet bağlantınızı denetleyin', 'Could not reach the account server: check your internet connection', '无法连接到账号服务器：请检查网络连接')

export async function request<T>(cfg: AccountConfig, method: string, p: string, body?: unknown, token?: string, timeoutMs = TIMEOUT_MS): Promise<T> {
  let res: Response
  try {
    res = await fetch(cfg.url.replace(/\/+$/, '') + p, {
      method,
      headers: { apikey: cfg.key, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs)
    })
  } catch {
    throw new AccountError(offlineMessage(), 'network', 0)
  }
  const text = await res.text().catch(() => '')
  let data: unknown = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text
  }
  if (!res.ok) {
    const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>
    const code = String(d.error_code ?? d.code ?? d.error ?? res.status)
    const raw = String(d.msg ?? d.message ?? d.error_description ?? d.error ?? (typeof data === 'string' ? data : '') ?? '').slice(0, 300)
    throw new AccountError(friendlyError(code, raw, res.status), code, res.status)
  }
  return data as T
}

type TokenReply = Partial<Session> & { expires_in?: number; user?: AuthUser }

/** Sunucunun oturum yanıtı (yoksa null: ör. e-posta doğrulaması bekleyen kayıt) */
export function asSession(r: TokenReply | AuthUser | null): Session | null {
  const t = r as TokenReply | null
  if (!t?.access_token || !t.refresh_token || !t.user) return null
  const exp = t.expires_at ?? Math.floor(Date.now() / 1000) + (t.expires_in ?? 3600)
  return { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: exp, user: t.user }
}

function needSession(r: TokenReply | null): Session {
  const s = asSession(r)
  if (!s) throw new AccountError(L('Sunucu oturum döndürmedi', 'The server returned no session', '服务器未返回会话'), 'no_session', 500)
  return s
}

/** Kayıt: e-posta doğrulaması açıksa oturum gelmez (kod beklenir) */
export async function signUp(cfg: AccountConfig, email: string, password: string, data: Record<string, unknown>): Promise<{ session: Session | null; user?: AuthUser }> {
  const r = await request<TokenReply | AuthUser>(cfg, 'POST', '/auth/v1/signup', { email, password, data })
  const session = asSession(r)
  return { session, user: session?.user ?? (r as AuthUser) }
}

export async function signIn(cfg: AccountConfig, email: string, password: string): Promise<Session> {
  return needSession(await request<TokenReply>(cfg, 'POST', '/auth/v1/token?grant_type=password', { email, password }))
}

export async function refresh(cfg: AccountConfig, refreshToken: string): Promise<Session> {
  return needSession(await request<TokenReply>(cfg, 'POST', '/auth/v1/token?grant_type=refresh_token', { refresh_token: refreshToken }, undefined, 10_000))
}

/** E-postadaki kodla doğrulama: kayıt (yeni sunucular 'email', eskiler 'signup' türünü bekler) ya da şifre sıfırlama */
export async function verifyCode(cfg: AccountConfig, kind: 'signup' | 'recovery', email: string, token: string): Promise<Session> {
  const types = kind === 'signup' ? ['email', 'signup'] : ['recovery']
  const errors: AccountError[] = []
  for (const type of types) {
    try {
      return needSession(await request<TokenReply>(cfg, 'POST', '/auth/v1/verify', { type, email, token }))
    } catch (e) {
      if (!(e instanceof AccountError) || e.network) throw e
      errors.push(e)
    }
  }
  // Kod hatası, sunucunun tanımadığı tür hatasından daha anlamlı
  throw errors.find((e) => e.code === 'otp_expired') ?? errors[errors.length - 1]
}

/** Yapıştırılan bağlantı kod yerine kullanılabilir mi */
export const looksLikeLink = (s: string) => /^https?:\/\/\S+$/i.test(s.trim())

/**
 * E-postadaki bağlantıyla doğrulama (şablonda kod yoksa). İki biçim kabul edilir:
 * e-postadaki bağlantının kendisi (…/auth/v1/verify?token=…&type=…) ya da tıklandıktan sonra tarayıcının
 * açtığı adres (…#access_token=…&refresh_token=…). Belirteçler yalnızca bu yapının sunucusuna gönderilir.
 */
export async function verifyLink(cfg: AccountConfig, kind: 'signup' | 'recovery', link: string): Promise<Session> {
  let u: URL
  try {
    u = new URL(link.trim())
  } catch {
    throw new AccountError(
      L('Bağlantı okunamadı: e-postadaki bağlantıyı tam olarak kopyalayın', 'Could not read the link: copy the whole link from the email', '无法读取链接：请从邮件中复制完整链接'),
      'bad_link',
      400
    )
  }
  const p = new URLSearchParams(u.search)
  for (const [k, v] of new URLSearchParams(u.hash.replace(/^#/, ''))) p.set(k, v)
  const errCode = p.get('error_code') ?? p.get('error')
  if (errCode) throw new AccountError(friendlyError(errCode, p.get('error_description') ?? '', 403), errCode, 403)
  const type = p.get('type') ?? ''
  if (kind === 'recovery' && type && type !== 'recovery')
    throw new AccountError(L('Bu bağlantı şifre sıfırlama bağlantısı değil', 'This is not a password reset link', '这不是密码重置链接'), 'bad_link', 400)
  if (kind === 'signup' && type === 'recovery')
    throw new AccountError(
      L('Bu bir şifre sıfırlama bağlantısı: "Şifremi unuttum" adımında kullanın', 'This is a password reset link: use it under "Forgot password"', '这是密码重置链接：请在“忘记密码”步骤中使用'),
      'bad_link',
      400
    )
  const refreshToken = p.get('refresh_token')
  if (refreshToken) return refresh(cfg, refreshToken)
  const hash = p.get('token_hash') ?? p.get('token')
  if (!hash) throw new AccountError(L('Bu bağlantıda doğrulama bilgisi yok', 'This link holds no verification data', '此链接中不包含验证信息'), 'bad_link', 400)
  if (u.pathname.includes('/auth/v1/') && u.host !== new URL(cfg.url).host)
    throw new AccountError(L('Bu bağlantı başka bir hesap sunucusuna ait', 'This link belongs to another account server', '此链接属于另一个账号服务器'), 'bad_link', 400)
  const types = kind === 'recovery' ? ['recovery'] : [...new Set([type === 'email' || type === 'signup' ? type : 'signup', 'email'])]
  const errors: AccountError[] = []
  for (const t of types) {
    try {
      return needSession(await request<TokenReply>(cfg, 'POST', '/auth/v1/verify', { type: t, token_hash: hash }))
    } catch (e) {
      if (!(e instanceof AccountError) || e.network) throw e
      errors.push(e)
    }
  }
  throw errors.find((e) => e.code === 'otp_expired') ?? errors[errors.length - 1]
}

export const resendSignup = (cfg: AccountConfig, email: string) => request<unknown>(cfg, 'POST', '/auth/v1/resend', { type: 'signup', email })

export const sendRecovery = (cfg: AccountConfig, email: string) => request<unknown>(cfg, 'POST', '/auth/v1/recover', { email })

export const updateUser = (cfg: AccountConfig, token: string, patch: { password?: string; data?: Record<string, unknown> }) => request<AuthUser>(cfg, 'PUT', '/auth/v1/user', patch, token)

/** Yalnızca bu cihazın oturumunu kapatır; hata önemsiz (oturum zaten düşmüş olabilir) */
export async function signOut(cfg: AccountConfig, token: string): Promise<void> {
  await request(cfg, 'POST', '/auth/v1/logout?scope=local', {}, token, 5000).catch(() => undefined)
}

/** Veritabanı işlevi (server/accounts.sql) */
export const rpc = <T>(cfg: AccountConfig, token: string, fn: string, args: Record<string, unknown> = {}, timeoutMs?: number) => request<T>(cfg, 'POST', `/rest/v1/rpc/${fn}`, args, token, timeoutMs)

/** Kurulum denetimi: kimlik sunucusunun ayarları (kayıt açık mı, e-posta doğrulaması var mı) */
export const authSettings = (cfg: AccountConfig) => request<{ disable_signup?: boolean; mailer_autoconfirm?: boolean; external?: Record<string, boolean> }>(cfg, 'GET', '/auth/v1/settings')

/** Gizli anahtar mı (sb_secret_ ya da rolü service_role olan eski JWT): uygulamaya gömülürse herkes tüm veritabanına erişir */
export function isSecretKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true
  const parts = key.split('.')
  if (parts.length !== 3) return false
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const bytes = Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0))
    const role = (JSON.parse(new TextDecoder().decode(bytes)) as { role?: string }).role
    return role === 'service_role' || role === 'supabase_admin'
  } catch {
    return false
  }
}
