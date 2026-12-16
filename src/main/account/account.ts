// SPDX-License-Identifier: AGPL-3.0-only
// Üyelik: account.config.json'da sunucu tanımlıysa AssetForge hesapla açılır (kayıt, e-posta kodu, giriş, şifre sıfırlama).
// Oturum bu bilgisayarda şifreli saklanır ve açılışta arka planda yenilenir; sunucuya ulaşılamazsa son doğrulamadan
// sonra OFFLINE_DAYS gün çevrimdışı kullanılabilir. Sunucuya giden: hesap (e-posta, ad), açılış ve son görülme, uygulama
// sürümü, işletim sistemi, arayüz dili; yalnızca kabul edenin hangi sayfaları açtığı. Bulut depolama açıksa proje dosyası ve
// gizli olmayan ayarlar da gider (cloud.ts); API anahtarları, token'lar ve model / görsel / ses dosyaları hiç gitmez.
// Hesapsız da denenebilir ("Ücretsiz dene"): her sayfa açık, yapay zekâ istekleri ve üretim GUEST_TRIAL kez ücretsiz
// (sayaç bu bilgisayarda, src/shared/trial.ts); sonrası ücretsiz hesapla. Hesapsızken yalnızca bu kurulumun anonim
// sayımı (rastgele kimlik, sürüm, sistem, dil; kapatılabilir) ve kullanıcı doldurursa ilk giriş soruları gider (server/guests.sql).
import { app, safeStorage } from 'electron'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import fileConfig from '../../../account.config.json'
import { docsUrl } from '../../shared/docs'
import { getLang, L } from '../../shared/i18n'
import { cleanSurvey, toAdminInstalls } from '../../shared/survey'
import { GUEST_TRIAL } from '../../shared/trial'
import type { AccountResult, AccountSignUp, AccountState, AccountStatus, AccountUser, AdminInstalls, AdminUserRow, SurveyAnswers } from '../../shared/types'
import * as api from './client'
import { AccountError, type AccountConfig, type Session } from './client'

export const OFFLINE_DAYS = 14
const DAY = 86_400_000
const FLUSH_MS = 2 * 60_000
const ACTIVE_CHECK_MS = 30 * 60_000
const MAX_QUEUE = 500
const BATCH = 200
const MIN_PASSWORD = 8
const PAGE_RE = /^[a-z][a-z0-9:_-]{0,39}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface Stored {
  session: Session
  /** Sunucunun oturumu son onayladığı an (ms) */
  verifiedAt: number
  name: string
  admin: boolean
  usageStats: boolean
  /** Son "açık" kaydının günü (YYYY-AA-GG) */
  activeDay?: string
}

interface PageEvent {
  name: string
  at: string
}

/** Bu kurulum (install.json): hesaptan bağımsız, adı ve e-postası olmayan rastgele bir kimlik ve tercihler */
interface Install {
  id: string
  /** "Hesapsız devam et" seçildi: giriş ekranı yerine uygulama açılır */
  guest?: boolean
  /** Anonim sayım (varsayılan açık) */
  anonStats?: boolean
  /** İlk giriş soruları yanıtlandı ya da geçildi */
  survey?: 'done' | 'skipped'
  /** Son sayımın günü (YYYY-AA-GG) */
  pingDay?: string
  /** Gönderilemeyen yanıtlar: sonraki sayımda gider */
  queued?: SurveyAnswers
  /** Sayım kapatıldı ama eski kaydın silinmesi sunucuya henüz ulaşmadı */
  forgetId?: string
  /** "İlk üretimin hazır, hesap aç" kartı kapatıldı */
  nudged?: boolean
  /** Hesapsız denemede kullanılan hak (yapay zekâ isteği ya da üretim başlatma) */
  trialUsed?: number
}
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

let cfg: AccountConfig | null = null
let stored: Stored | null = null
let recoverySession: Session | null = null
let queue: PageEvent[] = []
let state: AccountState = { required: false, status: 'off', privacyUrl: docsUrl('privacy') }
let emitFn: (s: AccountState) => void = () => undefined
let timers: NodeJS.Timeout[] = []
let activeWaiters: (() => void)[] = []
let refreshing: Promise<Session> | null = null
let flushing: Promise<void> | null = null
let inst: Install = { id: '' }
/** Bu oturumda deneme hakkı bitmişken istenen işlem sayısı (arayüz artışta hesap penceresini açar) */
let trialAsk = 0

/**
 * Sunucu: account.config.json (derlemeye gömülür). Geliştirmede FORGE_ACCOUNT_URL / FORGE_ACCOUNT_KEY ile değiştirilebilir,
 * FORGE_ACCOUNT_URL=off kapatır; testlerde ortam vermeden kapalıdır.
 */
export function loadConfig(): AccountConfig | null {
  const dev = !app.isPackaged
  const envUrl = dev ? process.env.FORGE_ACCOUNT_URL : undefined
  if (envUrl === 'off' || (process.env.VITEST && !envUrl)) return null
  const file = fileConfig as { url?: string; key?: string }
  const url = (envUrl || file.url || '').trim()
  const key = ((dev && process.env.FORGE_ACCOUNT_KEY) || file.key || '').trim()
  if (key && api.isSecretKey(key)) {
    console.error('[account] account.config.json gizli (service_role) anahtar içeriyor: üyelik kapalı. Yayınlanabilir (publishable) anahtarı kullanın.')
    return null
  }
  return /^https?:\/\//.test(url) && key ? { url, key } : null
}

const sessionFile = () => path.join(app.getPath('userData'), 'account.json')
const queueFile = () => path.join(app.getPath('userData'), 'usage-queue.json')
const installFile = () => path.join(app.getPath('userData'), 'install.json')
const today = () => new Date().toISOString().slice(0, 10)
const osLabel = () => `${os.version()} (${os.release()}, ${process.arch})`.slice(0, 64)

function readStored(): Stored | null {
  try {
    const raw = JSON.parse(fs.readFileSync(sessionFile(), 'utf8')) as { url?: string; enc?: string; plain?: Stored }
    // Başka bir sunucunun oturumu bu sunucuda geçmez
    if (raw.url && raw.url !== cfg?.url) return null
    const s = (raw.enc ? JSON.parse(safeStorage.decryptString(Buffer.from(raw.enc, 'base64'))) : raw.plain) as Stored | undefined
    return s?.session?.refresh_token ? s : null
  } catch {
    return null
  }
}

function writeStored(): void {
  try {
    if (!stored) return fs.rmSync(sessionFile(), { force: true })
    const json = JSON.stringify(stored)
    const body = safeStorage.isEncryptionAvailable() ? { url: cfg?.url, enc: safeStorage.encryptString(json).toString('base64') } : { url: cfg?.url, plain: stored }
    fs.mkdirSync(path.dirname(sessionFile()), { recursive: true })
    fs.writeFileSync(sessionFile(), JSON.stringify(body))
  } catch (e) {
    console.error('[account] oturum kaydedilemedi:', (e as Error).message)
  }
}

function readInstall(): Install {
  try {
    const r = JSON.parse(fs.readFileSync(installFile(), 'utf8')) as Install
    if (r && typeof r.id === 'string' && UUID_RE.test(r.id)) return r
  } catch {
    /* ilk açılış ya da bozuk dosya: yeni kimlik */
  }
  return { id: randomUUID() }
}

function writeInstall(): void {
  try {
    fs.mkdirSync(path.dirname(installFile()), { recursive: true })
    fs.writeFileSync(installFile(), JSON.stringify(inst))
  } catch (e) {
    console.warn('[account] kurulum bilgisi kaydedilemedi:', (e as Error).message)
  }
}

function readQueue(): PageEvent[] {
  try {
    const q = JSON.parse(fs.readFileSync(queueFile(), 'utf8')) as PageEvent[]
    return Array.isArray(q) ? q.filter((e) => PAGE_RE.test(e?.name) && typeof e.at === 'string').slice(-MAX_QUEUE) : []
  } catch {
    return []
  }
}

function writeQueue(): void {
  try {
    if (!queue.length || !stored?.usageStats) return fs.rmSync(queueFile(), { force: true })
    fs.writeFileSync(queueFile(), JSON.stringify(queue))
  } catch {
    /* önemsiz: kayıtlar kaybolur */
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
  const required = !!cfg
  const st: AccountState = { required, status: required ? status : 'off', privacyUrl: docsUrl('privacy') }
  if (required && stored && status !== 'signedOut') st.user = userOf(stored)
  if (status === 'offline' && stored) st.offlineDaysLeft = Math.max(0, Math.ceil((stored.verifiedAt + OFFLINE_DAYS * DAY - Date.now()) / DAY))
  if (notice) st.notice = notice
  if (required) {
    st.anonStats = inst.anonStats !== false
    st.survey = !inst.survey
    st.guestNudge = status === 'guest' && !inst.nudged
    if (status === 'guest') st.trial = { used: Math.min(GUEST_TRIAL, inst.trialUsed ?? 0), limit: GUEST_TRIAL }
    if (trialAsk) st.trialAsk = trialAsk
  }
  state = st
  emitFn(state)
  if (accountActive()) {
    const w = activeWaiters
    activeWaiters = []
    for (const f of w) f()
  }
}

export const accountState = (): AccountState => state

/** Bulut depolama için sunucu ve geçerli erişim anahtarı; üyelik kapalıysa, giriş yoksa ya da çevrimdışıysa null */
export async function cloudAuth(): Promise<{ cfg: AccountConfig; token: string; userId: string } | null> {
  if (!cfg || !stored || state.status !== 'signedIn') return null
  const s = await freshSession()
  return { cfg, token: s.access_token, userId: s.user.id }
}

/** Web'den bağlananlar ana bilgisayarın hesabını görmez; onların girişi web sunucusunun kendi kullanıcılarıyla */
export const accountStateForWeb = (): AccountState => ({ required: false, status: 'off', privacyUrl: state.privacyUrl })

/** Uygulama kullanılabilir mi: üyelik kapalı, giriş yapılmış, çevrimdışı süre içinde, kayıtlı oturum doğrulanıyor ya da hesapsız */
export const accountActive = (): boolean => !cfg || state.status === 'signedIn' || state.status === 'offline' || state.status === 'checking' || state.status === 'guest'

/** Giriş yapılınca (ya da zaten yapılmışsa hemen) çalışır: MCP ve web sunucusu gibi arka plan hizmetleri */
export function whenAccountActive(fn: () => void): void {
  if (accountActive()) fn()
  else activeWaiters.push(fn)
}

/** Girişten önce açık işlemler: hesap, güncelleme ve tanılama */
const OPEN = /^(account|update|diag):/
export const accountAllows = (channel: string): boolean => accountActive() || OPEN.test(channel)

function need(): AccountConfig {
  if (!cfg) throw new Error(L('Bu sürümde üyelik kapalı', 'Accounts are off in this build', '此版本的账号功能已关闭'))
  return cfg
}

function cleanEmail(email: string): string {
  const e = String(email ?? '')
    .trim()
    .toLowerCase()
  if (!EMAIL_RE.test(e)) throw new Error(L('Geçerli bir e-posta adresi yazın', 'Enter a valid email address', '请输入有效的邮箱地址'))
  return e
}

function checkPassword(password: string): void {
  if (String(password ?? '').length < MIN_PASSWORD)
    throw new Error(L(`Şifre en az ${MIN_PASSWORD} karakter olmalı`, `The password must be at least ${MIN_PASSWORD} characters`, `密码长度至少为 ${MIN_PASSWORD} 个字符`))
}

/** Geçerli erişim anahtarı (süresi dolmak üzereyse yenilenir; aynı anda tek yenileme) */
async function freshSession(force = false): Promise<Session> {
  if (!cfg || !stored) throw new AccountError(L('Giriş yapılmamış', 'Not signed in', '尚未登录'), 'not_signed_in', 401)
  if (!force && stored.session.expires_at * 1000 - 60_000 > Date.now()) return stored.session
  const c = cfg
  const rt = stored.session.refresh_token
  refreshing ??= api
    .refresh(c, rt)
    .then((s) => {
      if (stored) {
        stored.session = s
        stored.verifiedAt = Date.now()
        writeStored()
      }
      return s
    })
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

/** Sunucuya "buradayım": son görülme, sürüm, işletim sistemi, dil; rolü ve tercihleri geri alır */
async function checkin(open: boolean): Promise<void> {
  if (!cfg || !stored) return
  const s = await freshSession()
  const r = await api.rpc<{ role?: string; usage_stats?: boolean; name?: string } | null>(cfg, s.access_token, 'af_checkin', {
    p_version: app.getVersion(),
    p_os: osLabel(),
    p_locale: getLang(),
    p_open: open
  })
  if (!stored) return
  stored.admin = r?.role === 'admin'
  if (typeof r?.usage_stats === 'boolean') stored.usageStats = r.usage_stats
  if (r?.name) stored.name = r.name
  stored.activeDay = today()
  stored.verifiedAt = Date.now()
  writeStored()
}

const logCheckin = (e: unknown) => console.warn('[account] kullanım kaydı gönderilemedi:', (e as Error).message)

/** Açılışta kayıtlı oturumu doğrular */
async function validate(): Promise<void> {
  if (!cfg || !stored) return
  try {
    await freshSession(true)
  } catch (e) {
    if (e instanceof AccountError && e.network) {
      if (stored && Date.now() - stored.verifiedAt < OFFLINE_DAYS * DAY) return setState('offline')
      return setState(
        'signedOut',
        L(
          `Üyelik sunucusuna ${OFFLINE_DAYS} günden uzun süredir ulaşılamadı: internete bağlanıp yeniden giriş yapın`,
          `The account server could not be reached for more than ${OFFLINE_DAYS} days: connect to the internet and sign in again`,
          `已超过 ${OFFLINE_DAYS} 天无法连接账号服务器：请联网后重新登录`
        )
      )
    }
    // Oturum geçersiz: hesap silinmiş, askıya alınmış ya da oturum kapatılmış
    stored = null
    writeStored()
    return setState('signedOut', (e as Error).message)
  }
  await checkin(true).catch(logCheckin)
  // Önceki oturumdan kalan sayfa kayıtları hemen gitsin
  void flushUsage().catch(() => undefined)
  setState('signedIn')
}

const logPing = (e: unknown) => console.warn('[account] anonim sayım gönderilemedi:', (e as Error).message)
const counted = () => state.status === 'guest' || state.status === 'signedIn' || state.status === 'offline'
const member = () => state.status === 'signedIn' || state.status === 'offline'

/** Anonim sayım: bu kurulumun kimliği, sürüm, sistem, dil ve hesapla mı açık (ad, e-posta, kullanıcı kimliği yok) */
export async function pingInstall(open: boolean): Promise<void> {
  if (!cfg || inst.anonStats === false || !counted()) return
  const c = cfg
  await api.rpc(c, '', 'af_guest_ping', { p_install: inst.id, p_version: app.getVersion(), p_os: osLabel(), p_locale: getLang(), p_member: member(), p_open: open }, 10_000)
  inst.pingDay = today()
  const q = inst.queued
  if (q) {
    await sendSurvey(q)
    if (inst.queued === q) delete inst.queued
  }
  writeInstall()
}

/** Sayım kapatıldıysa eski kaydı sunucudan sil (çevrimdışıysa sonra yeniden denenir) */
async function forgetOld(): Promise<void> {
  const id = inst.forgetId
  if (!cfg || !id) return
  await api.rpc(cfg, '', 'af_guest_forget', { p_install: id }, 10_000)
  if (inst.forgetId === id) delete inst.forgetId
  writeInstall()
}

async function sendSurvey(a: SurveyAnswers): Promise<void> {
  if (!cfg) return
  await api.rpc(
    cfg,
    '',
    'af_guest_survey',
    {
      p_install: inst.id,
      p_purpose: a.purpose,
      p_org_size: a.orgSize ?? null,
      p_org_name: a.orgName ?? null,
      p_heard: a.heard ?? null,
      p_heard_other: a.heardOther ?? null,
      p_member: member()
    },
    10_000
  )
}

/** Giriş ekranında "Hesapsız devam et": uygulama açılır, her yerel özellik çalışır; hesap istenince Ayarlar → Hesabım */
export function continueAsGuest(): AccountState {
  need()
  if (stored) return state
  inst.guest = true
  writeInstall()
  setState('guest')
  void pingInstall(true).catch(logPing)
  return state
}

/** Deneme hakkı bitti: işlem yapılmaz, arayüz "ücretsiz hesap aç" penceresini açar */
export class TrialError extends Error {
  readonly trial = true
}

/**
 * Hesapsız denemede bir hak ayırır (yapay zekâ isteği ya da üretim başlatma). Hak kalmadıysa TrialError atar.
 * Dönen işlev hakkı geri verir: istek hata verirse çağrılır, başarısız deneme sayılmaz. Giriş yapılmışken,
 * çevrimdışı hesapta ve üyelik kapalıyken hiçbir şey yapmaz.
 */
export function reserveTrial(cost: number): () => void {
  const none = () => undefined
  if (!cfg || state.status !== 'guest' || !(cost > 0)) return none
  const used = inst.trialUsed ?? 0
  if (used + cost > GUEST_TRIAL) {
    trialAsk++
    setState(state.status, state.notice)
    throw new TrialError(
      L(
        `Ücretsiz deneme hakların bitti (${GUEST_TRIAL}/${GUEST_TRIAL}). Ücretsiz hesap aç, sınırsız devam et: yaptıkların kaybolmaz.`,
        `Your free tries are used up (${GUEST_TRIAL}/${GUEST_TRIAL}). Create a free account to carry on without limits: nothing you made is lost.`,
        `免费试用次数已用完（${GUEST_TRIAL}/${GUEST_TRIAL}）。注册免费账号即可无限制继续，你的作品不会丢失。`
      )
    )
  }
  inst.trialUsed = used + cost
  writeInstall()
  setState(state.status, state.notice)
  let back = false
  return () => {
    if (back) return
    back = true
    inst.trialUsed = Math.max(0, (inst.trialUsed ?? 0) - cost)
    writeInstall()
    setState(state.status, state.notice)
  }
}

/** Hesapsızken ilk üretimden sonra çıkan hesap kartı kapatıldı: bir daha gösterilmez */
export function dismissNudge(): AccountState {
  need()
  inst.nudged = true
  writeInstall()
  setState(state.status, state.notice)
  return state
}

/** İlk giriş soruları: answers null ise geçildi. Gönderilemezse sonraki sayımda yeniden denenir; kullanıcı beklemez */
export async function submitSurvey(answers: SurveyAnswers | null): Promise<AccountState> {
  need()
  const a = cleanSurvey(answers)
  inst.survey = a ? 'done' : 'skipped'
  writeInstall()
  if (a) {
    try {
      await sendSurvey(a)
      delete inst.queued
    } catch (e) {
      inst.queued = a
      logPing(e)
    }
    writeInstall()
  }
  setState(state.status, state.notice)
  return state
}

/** Anonim sayımı aç / kapat. Kapatınca bu kurulumun sunucudaki kaydı ve yanıtları silinir, kimlik yenilenir */
export async function setAnonStats(on: boolean): Promise<AccountState> {
  need()
  const was = inst.anonStats !== false
  inst.anonStats = on === true
  if (was && !inst.anonStats) {
    inst.forgetId = inst.id
    inst.id = randomUUID()
    delete inst.queued
    delete inst.pingDay
  }
  writeInstall()
  setState(state.status, state.notice)
  if (inst.anonStats) await pingInstall(false).catch(logPing)
  else await forgetOld().catch(logPing)
  return state
}

/** Uygulama açılışı: yapılandırmayı ve kayıtlı oturumu okur; oturum varsa doğrulama arka planda sürer */
export async function initAccount(emit: (s: AccountState) => void): Promise<void> {
  for (const t of timers) clearInterval(t)
  timers = []
  emitFn = () => undefined
  activeWaiters = []
  trialAsk = 0
  refreshing = null
  recoverySession = null
  cfg = loadConfig()
  stored = cfg ? readStored() : null
  queue = cfg && stored?.usageStats ? readQueue() : []
  inst = cfg ? readInstall() : { id: '' }
  if (cfg && !fs.existsSync(installFile())) writeInstall()
  setState(!cfg ? 'off' : stored ? 'checking' : inst.guest ? 'guest' : 'signedOut')
  emitFn = emit
  if (!cfg) return
  console.info(`[account] üyelik açık (${new URL(cfg.url).host}); ${stored ? 'kayıtlı oturum doğrulanıyor' : 'giriş bekleniyor'}`)
  timers.push(
    setInterval(() => void flushUsage().catch(() => undefined), FLUSH_MS),
    setInterval(() => void activeCheck(), ACTIVE_CHECK_MS)
  )
  for (const t of timers) t.unref?.()
  void forgetOld().catch(logPing)
  if (stored) await validate()
  void pingInstall(true).catch(logPing)
}

/** Gün değişince "bugün de açık" kaydı; çevrimdışıyken sunucu dönünce yeniden çevrimiçi */
export async function activeCheck(): Promise<void> {
  if (inst.forgetId) void forgetOld().catch(logPing)
  if (inst.pingDay !== today()) void pingInstall(false).catch(logPing)
  if (!stored || (state.status !== 'signedIn' && state.status !== 'offline')) return
  if (state.status === 'signedIn' && stored.activeDay === today()) return
  try {
    await checkin(state.status === 'offline')
    if (state.status === 'offline') setState('signedIn')
  } catch (e) {
    if (e instanceof AccountError && !e.network) return validate()
  }
}

/** Kapanırken: bekleyen sayfa kayıtları dosyaya (sonraki açılışta gönderilir) */
export function shutdownAccount(): void {
  for (const t of timers) clearInterval(t)
  timers = []
  if (cfg) writeQueue()
}

async function begin(s: Session, o: { name?: string; usageStats?: boolean } = {}): Promise<void> {
  const meta = s.user.user_metadata ?? {}
  stored = {
    session: s,
    verifiedAt: Date.now(),
    name: o.name ?? String(meta.name ?? ''),
    admin: false,
    usageStats: o.usageStats ?? meta.usage_stats === true
  }
  recoverySession = null
  writeStored()
  // Hesap açılınca bir dahaki çıkışta yine giriş ekranı gelir
  if (inst.guest) {
    delete inst.guest
    writeInstall()
  }
  await checkin(true).catch(logCheckin)
  setState('signedIn')
  // Sayım: bu kurulum artık hesapla açık (misafirken hesap açanlar yönetici özetinde ayrıca sayılır)
  void pingInstall(false).catch(logPing)
}

export async function signUpAccount(input: AccountSignUp): Promise<AccountResult> {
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
  // E-posta doğrulaması açıkken kayıtlı bir adrese sunucu kimliksiz bir kullanıcı döndürür
  const ids = (r.user as { identities?: unknown[] } | undefined)?.identities
  if (Array.isArray(ids) && ids.length === 0)
    throw new Error(
      L('Bu e-postayla zaten bir hesap var: giriş yapın ya da şifrenizi sıfırlayın', 'An account with this email already exists: sign in or reset your password', '该邮箱已注册账号：请登录或重置密码')
    )
  return { state, next: 'verify', info: L(`${email} adresine bir doğrulama kodu gönderdik`, `We sent a verification code to ${email}`, `我们已向 ${email} 发送验证码`) }
}

export async function signInAccount(email: string, password: string): Promise<AccountResult> {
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

export async function verifyAccount(email: string, code: string, kind: 'signup' | 'recovery'): Promise<AccountResult> {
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
    recoverySession = s
    return { state, next: 'reset' }
  }
  await begin(s)
  return { state }
}

export async function resendAccount(email: string): Promise<void> {
  await api.resendSignup(need(), cleanEmail(email))
}

export async function recoverAccount(email: string): Promise<void> {
  await api.sendRecovery(need(), cleanEmail(email))
}

/** Şifre sıfırlamanın son adımı (ya da giriş yapmışken şifre değiştirme) */
export async function setNewPassword(password: string): Promise<AccountResult> {
  const c = need()
  checkPassword(password)
  const s = recoverySession ?? (stored ? await freshSession() : null)
  if (!s) throw new Error(L('Önce e-postadaki kodu girin', 'Enter the code from the email first', '请先输入邮件中的验证码'))
  await api.updateUser(c, s.access_token, { password })
  if (recoverySession) await begin(recoverySession)
  return { state }
}

export async function updateAccount(patch: { name?: string; usageStats?: boolean }): Promise<AccountState> {
  const c = need()
  const s = await freshSession()
  const name = typeof patch?.name === 'string' ? patch.name.trim().slice(0, 80) : undefined
  if (name === '') throw new Error(L('Ad boş olamaz', 'The name cannot be empty', '名字不能为空'))
  const usage = typeof patch?.usageStats === 'boolean' ? patch.usageStats : undefined
  await api.rpc(c, s.access_token, 'af_set_profile', { p_name: name ?? null, p_usage_stats: usage ?? null })
  if (stored) {
    if (name) stored.name = name
    if (usage !== undefined) stored.usageStats = usage
    if (usage === false) queue = []
    writeStored()
  }
  setState(state.status === 'offline' ? 'offline' : 'signedIn')
  return state
}

export async function signOutAccount(): Promise<AccountState> {
  await flushUsage().catch(() => undefined)
  if (cfg && stored) await api.signOut(cfg, stored.session.access_token)
  stored = null
  recoverySession = null
  queue = []
  writeStored()
  if (cfg) writeQueue()
  setState('signedOut')
  return state
}

/** Hesabı ve kullanım kayıtlarını sunucudan siler */
export async function deleteAccount(): Promise<AccountState> {
  const c = need()
  const s = await freshSession()
  await api.rpc(c, s.access_token, 'af_delete_account')
  stored = null
  queue = []
  writeStored()
  writeQueue()
  setState('signedOut', L('Hesabınız ve kullanım kayıtlarınız silindi', 'Your account and its usage records were deleted', '你的账号及使用记录已删除'))
  return state
}

const str = (v: unknown) => (v === null || v === undefined || v === '' ? undefined : String(v))

export function toAdminRow(r: Record<string, unknown>): AdminUserRow {
  const pages = r.pages_30 && typeof r.pages_30 === 'object' ? (r.pages_30 as Record<string, unknown>) : {}
  return {
    id: String(r.id ?? ''),
    email: String(r.email ?? ''),
    name: String(r.name ?? ''),
    role: r.role === 'admin' ? 'admin' : 'user',
    confirmed: r.confirmed === true,
    usageStats: r.usage_stats === true,
    createdAt: String(r.created_at ?? ''),
    lastSeenAt: str(r.last_seen_at),
    appVersion: str(r.app_version),
    os: str(r.os),
    locale: str(r.locale),
    opens: Number(r.opens ?? 0) || 0,
    activeDays30: Number(r.active_days_30 ?? 0) || 0,
    pages30: Object.fromEntries(Object.entries(pages).map(([k, v]) => [k, Number(v) || 0]))
  }
}

/** Yönetici görünümü: tüm kullanıcılar ve kullanım özeti (sunucu yönetici olmayanı reddeder) */
export async function adminUsers(): Promise<AdminUserRow[]> {
  const c = need()
  const s = await freshSession()
  const rows = await api.rpc<Record<string, unknown>[] | null>(c, s.access_token, 'af_admin_users')
  return (rows ?? []).map(toAdminRow)
}

/** Yönetici görünümü: anonim kurulum sayımı ve ilk giriş sorularının özeti (sunucu yönetici olmayanı reddeder) */
export async function adminInstalls(): Promise<AdminInstalls> {
  const c = need()
  const s = await freshSession()
  return toAdminInstalls(await api.rpc<unknown>(c, s.access_token, 'af_admin_installs'))
}

/** Sayfa açılışı: yalnızca kullanıcı paylaşmayı kabul ettiyse sıraya girer, birkaç dakikada bir toplu gider */
export function trackPage(page: string): void {
  if (!cfg || !stored?.usageStats || typeof page !== 'string' || !PAGE_RE.test(page)) return
  if (queue[queue.length - 1]?.name === page) return
  queue.push({ name: page, at: new Date().toISOString() })
  if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE)
}

export function flushUsage(): Promise<void> {
  flushing ??= (async () => {
    if (!cfg || !stored || !queue.length) return
    if (!stored.usageStats) {
      queue = []
      return
    }
    const q = queue
    const batch = q.slice(0, BATCH)
    const s = await freshSession()
    await api.rpc(cfg, s.access_token, 'af_track', { p_events: batch, p_version: app.getVersion() }, 10_000)
    // Bu arada çıkış yapıldıysa sıra zaten boşaltıldı
    if (queue === q) q.splice(0, batch.length)
  })().finally(() => {
    flushing = null
  })
  return flushing
}
