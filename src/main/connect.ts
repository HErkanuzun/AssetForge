// SPDX-License-Identifier: AGPL-3.0-only
// Hızlı bağlantı: servisin giriş / anahtar sayfasını tarayıcıda açar.
// - OpenRouter: gerçek "giriş yap → onayla" akışı (OAuth PKCE), anahtar kendiliğinden gelir.
// - Diğerleri: kullanıcı sayfada anahtarı kopyalar, panodan yakalanır, API'ye sorularak doğrulanır, kaydedilir.
// - OpenAI uyumlu dil modeli servisleri (OpenAI, Gemini, Grok, DeepSeek, Mistral, Groq): anahtar aynı yolla yakalanır;
//   doğrulanınca servis sağlayıcı olarak eklenir, model /models listesinden seçilir (shared/aiCatalog.ts).
import { clipboard, shell } from 'electron'
import http from 'node:http'
import crypto from 'node:crypto'
import type { AddressInfo } from 'node:net'
import type { ConnectEvent, ConnectService, LlmProvider } from '../shared/types'
import { writeLog } from './log'
import { getSettings, setSettings, assignClaudeApi, providerFor, usableProvider } from './settings'
import { L } from '../shared/i18n'
import { isLlmKeyService, LLM_SERVICES, llmServiceOf, pickModel, type LlmKeyService } from '../shared/aiCatalog'

/** Anahtarı ayarların gizli alanında tutulan servisler */
export type KeyService = 'anthropic' | 'meshy' | 'elevenlabs' | 'huggingface'
/** Panodan anahtar yakalanan her servis */
type ClipService = KeyService | LlmKeyService

const TIMEOUT_MS = 10 * 60 * 1000

export const KEY_PAGES: Record<KeyService, { name: string; url: string; key: string; hint: string }> = {
  // sk-ant-oat… Claude Code abonelik token'ıdır, API anahtarı değil: yakalanmaz
  anthropic: { name: 'Claude', url: 'https://platform.claude.com/settings/keys', key: 'sk-ant-(?!oat)[A-Za-z0-9_-]{20,}', hint: 'sk-ant-' },
  meshy: { name: 'Meshy', url: 'https://www.meshy.ai/settings/api', key: 'msy_[A-Za-z0-9_-]{16,}', hint: 'msy_' },
  elevenlabs: { name: 'ElevenLabs', url: 'https://elevenlabs.io/app/settings/api-keys', key: 'sk_[A-Za-z0-9]{30,}|[a-f0-9]{32}', hint: 'sk_' },
  huggingface: { name: 'Hugging Face', url: 'https://huggingface.co/settings/tokens/new?tokenType=read&tokenName=AssetForge', key: 'hf_[A-Za-z0-9]{20,}', hint: 'hf_' }
}

const KEY_CHAR = '[A-Za-z0-9_-]'

/**
 * Metnin içindeki bu servise ait anahtar. Kopyala düğmeleri bazen tırnak, satır sonu ya da
 * `MESHY_API_KEY=…` gibi bir satır kopyalar; anahtar bunların içinden de bulunur.
 */
export function findKey(service: ClipService, text: string): string | null {
  if (text.length > 4000) return null
  const body = isLlmKeyService(service) ? LLM_SERVICES[service].key : KEY_PAGES[service].key
  return text.match(new RegExp(`(?<!${KEY_CHAR})(?:${body})(?!${KEY_CHAR})`))?.[0] ?? null
}

/** Sayfa bilgisi: ad, anahtar sayfası, anahtarın başlangıcı */
function keyPage(service: ClipService): { name: string; url: string; hint: string } {
  if (isLlmKeyService(service)) {
    const x = LLM_SERVICES[service]
    return { name: x.name, url: x.keyUrl, hint: x.hint }
  }
  return KEY_PAGES[service]
}

/** Panodaki metnin tamamı bu servisin anahtarı mı? (doğrulama ayrıca API ile yapılır) */
export function looksLikeKey(service: ClipService, text: string): boolean {
  const t = text.trim()
  return findKey(service, t) === t
}

/** "Panodakini dene" ile elle denenebilecek, tek parça anahtar benzeri metin */
export function plausibleToken(text: string): boolean {
  return /^[A-Za-z0-9_.:-]{16,300}$/.test(text.trim())
}

/** Servis anahtarı açıkça reddetti (ağ hatasından farklı: aynı anahtar bir daha denenmez) */
export class KeyRejected extends Error {}

const log = (service: ConnectService, text: string) => writeLog('info', `[connect] ${service}: ${text}`)

const OPENROUTER_PRESET: Omit<LlmProvider, 'id'> = {
  name: 'OpenRouter',
  kind: 'openai',
  baseUrl: 'https://openrouter.ai/api/v1',
  model: 'meta-llama/llama-4-maverick',
  vision: true
}

let active: { service: ConnectService; stop: () => void; tryNow?: () => Promise<void> } | null = null

export function connectCancel(): void {
  if (!active) return
  const a = active
  active = null
  a.stop()
}

/** Bekleyen bağlantıda panodaki metni hemen dene (biçimi tanınmasa da) */
export async function connectTryClipboard(): Promise<void> {
  await active?.tryNow?.()
}

export async function connectStart(service: ConnectService, emit: (e: ConnectEvent) => void, onDone: () => void): Promise<void> {
  connectCancel()
  if (service === 'openrouter') return startOAuth(emit, onDone)
  if (!(service in KEY_PAGES) && !isLlmKeyService(service)) throw new Error(L('Bilinmeyen servis', 'Unknown service'))
  return startClipboard(service, emit, onDone)
}

// ── Anahtarı panodan yakala ─────────────────────────────────────────

async function startClipboard(service: ClipService, emit: (e: ConnectEvent) => void, onDone: () => void): Promise<void> {
  const page = keyPage(service)
  const tried = new Set<string>()
  let last = ''
  let checking = false
  let timer: NodeJS.Timeout | undefined
  let deadline: NodeJS.Timeout | undefined

  const stop = (canceled = true) => {
    clearInterval(timer)
    clearTimeout(deadline)
    if (canceled) emit({ service, phase: 'canceled', message: L('İptal edildi', 'Canceled') })
  }
  const finish = () => {
    if (active === me) active = null
    stop(false)
  }

  /**
   * Otomatik yakalamada yalnızca servisin anahtar biçimi kabul edilir (girişte kopyalanan
   * parola servise gönderilmesin). Elle "Panodakini dene"de tek parça her metin denenir.
   */
  const check = async (text: string, manual = false) => {
    const raw = text.trim()
    const key = findKey(service, raw) ?? (manual && plausibleToken(raw) ? raw : null)
    if (!key) {
      if (!raw && !manual) return
      log(service, raw ? `panoda anahtara benzemeyen metin (${raw.length} karakter)` : 'pano boş')
      emit({
        service,
        phase: 'waiting',
        message: raw
          ? L(
              `Kopyalanan metin ${page.name} anahtarına benzemiyor${page.hint ? ` (“${page.hint}” ile başlar)` : ''}. Anahtarın kendisini kopyalayın; emin değilseniz “Panodakini dene”ye basın.`,
              `The copied text does not look like a ${page.name} key${page.hint ? ` (it starts with “${page.hint}”)` : ''}. Copy the key itself; if unsure, press “Try clipboard”.`
            )
          : L('Pano boş. Sayfadaki anahtarı kopyalayıp tekrar deneyin.', 'The clipboard is empty. Copy the key on the page and try again.')
      })
      return
    }
    if (!manual && tried.has(key)) {
      emit({
        service,
        phase: 'error',
        pending: true,
        message: L(`Bu anahtarı ${page.name} az önce reddetti. Yeni bir anahtar oluşturup onu kopyalayın.`, `${page.name} just rejected this key. Create a new key and copy it.`)
      })
      return
    }
    checking = true
    log(service, `anahtar yakalandı (${manual ? 'elle' : 'otomatik'}), doğrulanıyor`)
    emit({ service, phase: 'checking', message: L('Anahtar yakalandı, doğrulanıyor…', 'Key captured, checking…') })
    try {
      let info: string
      if (isLlmKeyService(service)) {
        const v = await verifyLlmKey(service, key)
        if (active !== me) return
        info = `${v.message} · ${saveLlmProvider(service, key, v.model).message}`
      } else {
        info = await verifyKey(service, key)
        if (active !== me) return
        setSettings({ secrets: { [service]: key } })
        if (service === 'anthropic') assignClaudeApi()
      }
      // Anahtar panoda açıkta kalmasın
      if ((await clipboard.readText()).includes(key)) clipboard.clear()
      log(service, 'bağlandı')
      finish()
      emit({ service, phase: 'done', message: info })
      onDone()
    } catch (e) {
      // Ağ hatasında aynı anahtar tekrar kopyalanınca yeniden denenir
      if (e instanceof KeyRejected) tried.add(key)
      log(service, `doğrulanamadı: ${(e as Error).message}`)
      if (active === me)
        emit({
          service,
          phase: 'error',
          pending: true,
          message: L(`${(e as Error).message} — başka bir anahtar kopyalayabilirsiniz, beklemeye devam ediyorum.`, `${(e as Error).message} — you can copy another key, still waiting.`)
        })
    } finally {
      checking = false
    }
  }

  const me = {
    service,
    stop: () => stop(true),
    tryNow: async () => {
      if (checking) return
      last = await clipboard.readText().catch(() => '')
      await check(last, true)
    }
  }
  active = me

  // Kullanıcı anahtarı önceden kopyalamış olabilir
  last = await clipboard.readText().catch(() => '')
  log(service, 'anahtar sayfası açılıyor, pano izleniyor')
  await shell.openExternal(page.url)
  emit({
    service,
    phase: 'waiting',
    message: L(
      'Tarayıcıda giriş yapın, yeni anahtar oluşturup Kopyala’ya basın — AssetForge otomatik yakalar.',
      'Sign in in the browser, create a new key and press Copy — AssetForge captures it automatically.'
    )
  })
  if (findKey(service, last.trim())) void check(last)

  timer = setInterval(async () => {
    if (checking || active !== me) return
    const t = await clipboard.readText().catch(() => last)
    if (t === last) return
    last = t
    void check(t)
  }, 500)
  deadline = setTimeout(() => {
    if (active !== me) return
    finish()
    emit({
      service,
      phase: 'error',
      message: L('Süre doldu (10 dk). Tekrar “Bağlan”a basın ya da anahtarı elle yapıştırın.', 'Time ran out (10 min). Press “Connect” again or paste the key by hand.')
    })
  }, TIMEOUT_MS)
}

export async function verifyKey(service: KeyService, key: string): Promise<string> {
  const get = (url: string, headers: Record<string, string>) => fetch(url, { headers, signal: AbortSignal.timeout(15000) })
  const fail = async (r: Response) => {
    const body = await r.text().catch(() => '')
    return r.status === 401 || r.status === 403
      ? new KeyRejected(L('Anahtar reddedildi', 'The key was rejected'))
      : new Error(L(`Servis yanıtı ${r.status} ${body.slice(0, 120)}`, `Service replied ${r.status} ${body.slice(0, 120)}`))
  }
  switch (service) {
    case 'anthropic': {
      const r = await get('https://api.anthropic.com/v1/models?limit=1', { 'x-api-key': key, 'anthropic-version': '2023-06-01' })
      if (!r.ok) throw await fail(r)
      return L('Claude bağlandı', 'Claude connected')
    }
    case 'meshy': {
      const r = await get('https://api.meshy.ai/openapi/v1/balance', { Authorization: `Bearer ${key}` })
      if (!r.ok) throw await fail(r)
      const j = (await r.json()) as { balance?: number }
      return L(`Meshy bağlandı · ${j.balance ?? '?'} kredi`, `Meshy connected · ${j.balance ?? '?'} credits`)
    }
    case 'elevenlabs': {
      const r = await get('https://api.elevenlabs.io/v1/user/subscription', { 'xi-api-key': key })
      if (r.ok) {
        const j = (await r.json()) as { tier?: string }
        return `ElevenLabs bağlandı${j.tier ? ` · ${j.tier}` : ''}`
      }
      // Kısıtlı anahtar: geçerli ama abonelik okuma izni yok
      const body = await r.text().catch(() => '')
      if (body.includes('missing_permissions')) return L('ElevenLabs bağlandı (kısıtlı anahtar)', 'ElevenLabs connected (restricted key)')
      throw r.status === 401 ? new KeyRejected(L('Anahtar reddedildi', 'The key was rejected')) : new Error(L(`Servis yanıtı ${r.status}`, `Service replied ${r.status}`))
    }
    case 'huggingface': {
      const r = await get('https://huggingface.co/api/whoami-v2', { Authorization: `Bearer ${key}` })
      if (!r.ok) throw await fail(r)
      const j = (await r.json()) as { name?: string }
      return `Hugging Face bağlandı${j.name ? ` · ${j.name}` : ''}`
    }
  }
}

// ── OpenAI uyumlu dil modeli servisleri ─────────────────────────────

/** Anahtarla /models listesini ister: reddedilirse KeyRejected; kabul edilirse önerilen model */
export async function verifyLlmKey(service: LlmKeyService, key: string): Promise<{ message: string; model: string }> {
  const spec = LLM_SERVICES[service]
  const r = await fetch(`${spec.baseUrl}/models`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(15000) })
  if (!r.ok) {
    const body = await r.text().catch(() => '')
    // Gemini geçersiz anahtara 400 API_KEY_INVALID döner
    if (r.status === 401 || r.status === 403 || /API_KEY_INVALID|API key not valid|invalid.api.key|Incorrect API key/i.test(body))
      throw new KeyRejected(L('Anahtar reddedildi', 'The key was rejected'))
    throw new Error(L(`Servis yanıtı ${r.status} ${body.slice(0, 120)}`, `Service replied ${r.status} ${body.slice(0, 120)}`))
  }
  const j = (await r.json().catch(() => ({}))) as { data?: { id?: string }[]; models?: { name?: string }[] }
  const ids = [...(j.data ?? []).map((m) => m.id ?? ''), ...(j.models ?? []).map((m) => m.name ?? '')].filter(Boolean)
  const model = pickModel(service, ids)
  return { message: L(`${spec.name} bağlandı${model ? ` · ${model}` : ''}`, `${spec.name} connected${model ? ` · ${model}` : ''}`), model }
}

/**
 * Servisi sağlayıcı olarak ekler (varsa anahtarını ve boş modelini günceller). Hiçbir sağlayıcıya ulaşamayan görevler
 * (asistan, prompt, görsel denetim) ona atanır; çalışan atamalara dokunulmaz.
 */
export function saveLlmProvider(service: LlmKeyService, key: string, model: string): { provider: LlmProvider; message: string } {
  const spec = LLM_SERVICES[service]
  // Hangi görevler hiçbir sağlayıcıya ulaşamıyor: eklemeden önce bakılır (sonra yedek seçim onu zaten bulur)
  const idle = (['assistant', 'prompts', 'vision'] as const).filter((r) => !usableProvider(providerFor(r)))
  const list = getSettings().llmProviders
  let p = list.find((x) => x.kind === 'openai' && llmServiceOf(x.baseUrl) === service)
  if (!p) {
    p = { id: `llm_${crypto.randomBytes(3).toString('hex')}`, name: spec.name, kind: 'openai', baseUrl: spec.baseUrl, model, vision: spec.vision }
    setSettings({ llmProviders: [...list, p] })
  } else if (!p.model && model) {
    const id = p.id
    p = { ...p, model }
    setSettings({ llmProviders: list.map((x) => (x.id === id ? { ...x, model } : x)) })
  }
  setSettings({ providerKeys: { [p.id]: key } })
  const roles = { ...getSettings().llmRoles }
  const assigned: string[] = []
  for (const r of idle) {
    if (r === 'vision' && !p.vision) continue
    roles[r] = p.id
    assigned.push(r)
  }
  if (assigned.length) setSettings({ llmRoles: roles })
  const message = !p.model
    ? L('model seçilemedi: Ayarlar → Yapay zeka modelleri’nden seçin', 'no model picked: choose one under Settings → AI models')
    : assigned.length
      ? L('boştaki yapay zekâ görevleri ona atandı', 'idle AI tasks were assigned to it')
      : L('Görev atamalarından seçebilirsiniz', 'you can pick it in Task assignments')
  return { provider: p, message }
}

// ── OpenRouter: giriş yap → onayla (OAuth PKCE) ─────────────────────

const b64url = (b: Buffer) => b.toString('base64url')

function page(title: string, text: string, ok: boolean): string {
  return `<!doctype html><meta charset="utf-8"><title>AssetForge</title>
<body style="margin:0;height:100vh;display:grid;place-items:center;background:#07080c;color:#eef0f5;font-family:Segoe UI,system-ui,sans-serif">
<div style="text-align:center;max-width:420px;padding:24px">
<div style="font-size:44px;color:${ok ? '#34d399' : '#e2235f'}">${ok ? '✓' : '✕'}</div>
<h2 style="margin:8px 0">${title}</h2><p style="color:#8a91a3">${text}</p></div></body>`
}

async function startOAuth(emit: (e: ConnectEvent) => void, onDone: () => void): Promise<void> {
  const service = 'openrouter' as const
  const verifier = b64url(crypto.randomBytes(32))
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest())
  const state = b64url(crypto.randomBytes(16))
  let deadline: NodeJS.Timeout | undefined

  const server = http.createServer()
  const close = () => {
    clearTimeout(deadline)
    server.close()
    server.closeAllConnections()
  }
  const me = {
    service,
    stop: () => {
      close()
      emit({ service, phase: 'canceled', message: L('İptal edildi', 'Canceled') })
    }
  }
  const finish = () => {
    if (active === me) active = null
    close()
  }

  server.on('request', async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (url.pathname !== '/callback') {
      res.writeHead(404).end()
      return
    }
    const reply = (status: number, html: string) => res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' }).end(html)
    const code = url.searchParams.get('code')
    if (!code || url.searchParams.get('state') !== state) {
      reply(
        400,
        page(L('Bağlantı onaylanmadı', 'Connection not approved'), L('Bu pencereyi kapatıp AssetForge’da tekrar deneyebilirsiniz.', 'You can close this window and try again in AssetForge.'), false)
      )
      finish()
      emit({ service, phase: 'error', message: L('OpenRouter onayı alınamadı (reddedildi ya da geçersiz yanıt).', 'Could not get OpenRouter approval (denied or invalid reply).') })
      return
    }
    emit({ service, phase: 'checking', message: L('Onay alındı, anahtar oluşturuluyor…', 'Approved, creating the key…') })
    try {
      const r = await fetch('https://openrouter.ai/api/v1/auth/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
        signal: AbortSignal.timeout(20000)
      })
      if (!r.ok) throw new Error(L(`OpenRouter yanıtı ${r.status}`, `OpenRouter replied ${r.status}`))
      const { key } = (await r.json()) as { key?: string }
      if (!key) throw new Error(L('OpenRouter anahtar döndürmedi', 'OpenRouter returned no key'))
      saveOpenRouterKey(key)
      reply(
        200,
        page(
          L('AssetForge bağlandı', 'AssetForge connected'),
          L('OpenRouter hesabınız bağlandı. Bu sekmeyi kapatıp uygulamaya dönebilirsiniz.', 'Your OpenRouter account is connected. You can close this tab and go back to the app.'),
          true
        )
      )
      finish()
      emit({ service, phase: 'done', message: L('OpenRouter bağlandı — Görev atamalarından kullanabilirsiniz.', 'OpenRouter connected — you can use it from Task assignments.') })
      onDone()
    } catch (e) {
      reply(500, page('Bir sorun oldu', (e as Error).message, false))
      finish()
      emit({ service, phase: 'error', message: (e as Error).message })
    }
  })

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve())
  })
  active = me
  const port = (server.address() as AddressInfo).port
  const auth = new URL('https://openrouter.ai/auth')
  auth.searchParams.set('callback_url', `http://localhost:${port}/callback`)
  auth.searchParams.set('code_challenge', challenge)
  auth.searchParams.set('code_challenge_method', 'S256')
  auth.searchParams.set('state', state)
  auth.searchParams.set('key_label', 'AssetForge')
  await shell.openExternal(auth.toString())
  emit({
    service,
    phase: 'waiting',
    message: L('Tarayıcıda OpenRouter’a giriş yapıp “Authorize”a basın — gerisi otomatik.', 'Sign in to OpenRouter in the browser and press “Authorize” — the rest is automatic.')
  })
  deadline = setTimeout(() => {
    if (active !== me) return
    finish()
    emit({ service, phase: 'error', message: L('Süre doldu (10 dk). Tekrar deneyin.', 'Time ran out (10 min). Try again.') })
  }, TIMEOUT_MS)
}

function saveOpenRouterKey(key: string): void {
  const list = getSettings().llmProviders
  let p = list.find((x) => x.baseUrl.includes('openrouter.ai'))
  if (!p) {
    p = { ...OPENROUTER_PRESET, id: `llm_${crypto.randomBytes(3).toString('hex')}` }
    setSettings({ llmProviders: [...list, p] })
  }
  setSettings({ providerKeys: { [p.id]: key } })
}
