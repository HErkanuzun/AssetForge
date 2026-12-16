// SPDX-License-Identifier: AGPL-3.0-only
// Bu bilgisayardaki Claude Code ya da Codex CLI'sı dil modeli olarak. API anahtarı istemez: CLI kendi girişini kullanır
// (Claude / ChatGPT aboneliği ya da CLI'ya verilmiş anahtar). Her çağrı ayrı ve kaydedilmeyen bir oturumdur; kullanıcının
// CLAUDE.md'si, hook'ları, eklentileri, MCP sunucuları ve CLI araçları kapalıdır. Yanıt JSON şemasıyla alınır, zod ile denetlenir.
// Araç kullanan sohbetler (brief, Yapımcı asistanı) için her tur geçmişle birlikte verilir ve {metin, araç çağrıları} istenir;
// araçları AssetForge çalıştırır, sonuçlar sonraki turda geçmişe eklenir.
import { spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { z } from 'zod'
import type { CliEngine, CliStatus, LlmProvider } from '../../shared/types'
import { L } from '../../shared/i18n'

export const CLI_INFO: Record<CliEngine, { name: string; install: string; login: string[] }> = {
  claude: { name: 'Claude Code', install: 'https://claude.com/claude-code', login: ['auth', 'login'] },
  codex: { name: 'Codex', install: 'https://developers.openai.com/codex', login: ['login'] }
}

/** CLI'yi PATH'te ya da bilinen kurulum yerlerinde bulur */
export function findCli(name: CliEngine): string {
  const exe = `${name}.exe`
  for (const d of (process.env.PATH ?? '').split(path.delimiter)) {
    if (d && fs.existsSync(path.join(d, exe))) return path.join(d, exe)
  }
  const home = process.env.USERPROFILE ?? ''
  const local = process.env.LOCALAPPDATA ?? ''
  const known = name === 'claude' ? [path.join(home, '.local', 'bin', exe)] : [path.join(local, 'Programs', 'OpenAI', 'Codex', 'bin', exe)]
  for (const f of known) if (fs.existsSync(f)) return f
  throw new Error(
    name === 'claude'
      ? L(
          'Claude Code bulunamadı. Kurulum: https://claude.com/claude-code (sonra Ayarlar → Hesaplar ve API’den giriş yapın)',
          'Claude Code not found. Install: https://claude.com/claude-code (then sign in from Settings → Accounts and API)',
          '未找到 Claude Code。请访问 https://claude.com/claude-code 安装，完成后在“设置 → 账号与 API”登录。'
        )
      : L(
          'Codex CLI bulunamadı. Kurulum: https://developers.openai.com/codex (sonra Ayarlar → Hesaplar ve API’den giriş yapın)',
          'Codex CLI not found. Install: https://developers.openai.com/codex (then sign in from Settings → Accounts and API)',
          '未找到 Codex CLI。请访问 https://developers.openai.com/codex 安装，完成后在“设置 → 账号与 API”登录。'
        )
  )
}

// --------------------------------------------------------------------------- süreç

export interface CliRun {
  code: number
  stdout: string
  stderr: string
}

const MAX_OUT = 64 * 1024 * 1024

/** AssetForge bir Claude Code oturumundan açıldıysa iç içe çalıştırma kilidi kalksın */
function cliEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env }
  delete env.CLAUDECODE
  delete env.CLAUDE_CODE_ENTRYPOINT
  return env
}

/** Çıktının tamamını toplar (uzun yapılandırılmış yanıtlar kesilmesin) */
export function spawnCli(exe: string, args: string[], o: { input?: string; cwd?: string; timeoutMs?: number; signal?: AbortSignal } = {}): Promise<CliRun> {
  return new Promise((resolve) => {
    if (o.signal?.aborted) return resolve({ code: -1, stdout: '', stderr: 'canceled' })
    const proc = spawn(exe, args, { cwd: o.cwd, env: cliEnv(), windowsHide: true })
    const out: Buffer[] = []
    let size = 0
    let err = ''
    proc.stdout.on('data', (d: Buffer) => {
      if (size >= MAX_OUT) return
      out.push(d)
      size += d.length
    })
    proc.stderr.on('data', (d: Buffer) => {
      err = (err + d.toString('utf8')).slice(-8000)
    })
    proc.stdin.on('error', () => undefined)
    proc.stdin.end(o.input ?? '')
    const timer = o.timeoutMs ? setTimeout(() => proc.kill(), o.timeoutMs) : null
    const onAbort = () => proc.kill()
    o.signal?.addEventListener('abort', onAbort, { once: true })
    let done = false
    const finish = (code: number | null) => {
      if (done) return
      done = true
      if (timer) clearTimeout(timer)
      o.signal?.removeEventListener('abort', onAbort)
      resolve({ code: code ?? -1, stdout: Buffer.concat(out).toString('utf8'), stderr: err })
    }
    proc.on('error', (e) => {
      err += String(e)
      finish(-1)
    })
    proc.on('close', finish)
  })
}

function tmpDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'af-cli-'))
}

function rmDir(d: string): void {
  try {
    fs.rmSync(d, { recursive: true, force: true })
  } catch {
    /* Windows dosyayı bir an tutabilir; geçici klasör */
  }
}

const aborted = () => Object.assign(new Error(L('İptal edildi', 'Canceled', '已取消')), { name: 'AbortError' })

/** CLI'nın hata çıktısını yeni başlayan birinin anlayacağı mesaja çevirir */
export function cliError(engine: CliEngine, text: string, code: number): Error {
  const name = CLI_INFO[engine].name
  const t = text.slice(-3000)
  if (/not logged in|please (run|use) .{0,20}login|\/login|invalid api key|invalid x-api-key|oauth token|authentication[_ ]?(error|failed)|unauthori[sz]ed|\b401\b/i.test(t))
    return new Error(
      L(
        `${name} bu bilgisayarda giriş yapılmamış ya da girişin süresi dolmuş. Ayarlar → Hesaplar ve API → “Bu bilgisayardaki yapay zekâ” → Giriş yap`,
        `${name} is not signed in on this computer, or the sign-in has expired. Settings → Accounts and API → “AI on this computer” → Sign in`,
        `${name} 尚未在此电脑上登录，或登录已过期。前往“设置 → 账号与 API → 此电脑上的 AI → 登录”。`
      )
    )
  if (/usage limit|rate[_ ]limit|limit reached|quota|too many requests|\b429\b/i.test(t))
    return new Error(
      L(
        `${name}: kullanım sınırı doldu. Sınır sıfırlanınca tekrar deneyin ya da Ayarlar’dan başka bir sağlayıcı seçin`,
        `${name}: the usage limit is reached. Try again when it resets, or pick another provider in Settings`,
        `${name}：已达到使用限额。请在限额重置后重试，或在设置中改用其他服务商`
      )
    )
  const tail = t.trim().slice(-600) || L('çıktı yok', 'no output', '无输出')
  return new Error(L(`${name} hata verdi (kod ${code}): ${tail}`, `${name} failed (code ${code}): ${tail}`, `${name} 运行失败（代码 ${code}）：${tail}`))
}

// --------------------------------------------------------------------------- içerik

/** Anthropic biçimli içerik bloğu (metin, görsel, belge, araç çağrısı / sonucu) */
export type Block = { type: string; [k: string]: unknown }

type ImageSource = { type?: string; media_type?: string; data?: string }

const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }

/** Codex için: görselleri dosyaya yazar, metni tek parça yapar (belgeler okunamaz, not düşülür) */
export function flattenForCodex(content: Block[], dir: string): { text: string; images: string[] } {
  const parts: string[] = []
  const images: string[] = []
  for (const b of content) {
    if (b.type === 'text') parts.push(String(b.text ?? ''))
    else if (b.type === 'image') {
      const src = b.source as ImageSource | undefined
      if (src?.type !== 'base64' || !src.data) continue
      const f = path.join(dir, `image_${images.length + 1}.${EXT[src.media_type ?? ''] ?? 'png'}`)
      fs.writeFileSync(f, Buffer.from(src.data, 'base64'))
      images.push(f)
      parts.push(`[image ${images.length} attached]`)
    } else if (b.type === 'document') {
      parts.push(`[document "${String(b.title ?? 'PDF')}" could not be attached: this connection reads only text and images]`)
    }
  }
  return { text: parts.join('\n'), images }
}

/** Yanıt metnindeki JSON nesnesi (kod çiti ya da açıklama arasında olsa da) */
export function extractJson(text: string): unknown {
  const t = text.trim()
  try {
    return JSON.parse(t)
  } catch {
    /* aşağıda aranır */
  }
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(t)
  if (fence) {
    try {
      return JSON.parse(fence[1])
    } catch {
      /* aşağıda aranır */
    }
  }
  const a = t.indexOf('{')
  const b = t.lastIndexOf('}')
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1))
  throw new Error('no JSON object in the reply')
}

// --------------------------------------------------------------------------- şema

const DROP = new Set([
  '$schema',
  'default',
  'title',
  'examples',
  'minLength',
  'maxLength',
  'minItems',
  'maxItems',
  'pattern',
  'format',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
  'uniqueItems',
  'propertyNames'
])

/**
 * Codex (OpenAI katı yapılandırılmış çıktı) için şema: her nesnede tüm alanlar zorunlu ve ek alan yok; isteğe bağlı
 * alanlar null alabilir; desteklenmeyen kısıtlar atılır (zod yanıtı yine de tam denetler).
 */
export function strictSchema(s: unknown): unknown {
  if (Array.isArray(s)) return s.map(strictSchema)
  if (!s || typeof s !== 'object') return s
  const o: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(s as Record<string, unknown>)) if (!DROP.has(k)) o[k] = k === 'properties' ? v : strictSchema(v)
  if (o.type === 'object' || o.properties) {
    const props: Record<string, unknown> = {}
    const req = new Set((o.required as string[] | undefined) ?? [])
    for (const [k, v] of Object.entries((o.properties as Record<string, unknown>) ?? {})) {
      const sv = strictSchema(v)
      props[k] = req.has(k) ? sv : { anyOf: [sv, { type: 'null' }] }
    }
    o.properties = props
    o.required = Object.keys(props)
    o.additionalProperties = false
  }
  return o
}

/** Değeri null olan nesne alanlarını atar (katı şemada isteğe bağlı alanlar null gelir) */
export function stripNulls(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stripNulls)
  if (!v || typeof v !== 'object') return v
  const o: Record<string, unknown> = {}
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) if (x !== null) o[k] = stripNulls(x)
  return o
}

function parseWith<S extends z.ZodType>(schema: S, raw: unknown): { success: true; data: z.infer<S> } | { success: false; error: string } {
  const a = schema.safeParse(raw)
  if (a.success) return { success: true, data: a.data }
  const b = schema.safeParse(stripNulls(raw))
  if (b.success) return { success: true, data: b.data }
  return { success: false, error: a.error.message.slice(0, 800) }
}

// --------------------------------------------------------------------------- çağrılar

interface CallOut {
  data?: unknown
  text: string
  model: string
  usd: number
}

interface CallIn {
  system: string
  content: Block[]
  schema?: Record<string, unknown>
  signal?: AbortSignal
  timeoutMs: number
}

/** Komut satırına sığmayacak kadar büyük şema sistem talimatına yazılır (Windows sınırı 32K karakter) */
const MAX_ARG_SCHEMA = 20000

/** stream-json satırları (bozuk satırlar atlanır) */
export function parseEvents(stdout: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = []
  for (const line of stdout.split(/\r?\n/)) {
    if (!line.startsWith('{')) continue
    try {
      out.push(JSON.parse(line) as Record<string, unknown>)
    } catch {
      /* yarım satır */
    }
  }
  return out
}

export function claudeArgs(p: LlmProvider, sysFile: string, schema?: string): string[] {
  return [
    '-p',
    '--input-format',
    'stream-json',
    '--output-format',
    'stream-json',
    '--verbose',
    '--safe-mode',
    '--strict-mcp-config',
    '--tools',
    '',
    '--no-session-persistence',
    '--system-prompt-file',
    sysFile,
    ...(p.model ? ['--model', p.model] : []),
    ...(schema ? ['--json-schema', schema] : [])
  ]
}

async function claudeCall(p: LlmProvider, o: CallIn): Promise<CallOut> {
  const exe = findCli('claude')
  const dir = tmpDir()
  try {
    const sysFile = path.join(dir, 'system.md')
    fs.writeFileSync(sysFile, o.system)
    const schema = o.schema ? JSON.stringify(o.schema) : ''
    const input = `${JSON.stringify({ type: 'user', message: { role: 'user', content: o.content } })}\n`
    const r = await spawnCli(exe, claudeArgs(p, sysFile, schema || undefined), { input, cwd: dir, timeoutMs: o.timeoutMs, signal: o.signal })
    if (o.signal?.aborted) throw aborted()
    const ev = parseEvents(r.stdout)
    const res = [...ev].reverse().find((e) => e.type === 'result')
    const init = ev.find((e) => e.type === 'system' && e.subtype === 'init')
    if (!res) throw cliError('claude', `${r.stderr}\n${r.stdout}`, r.code)
    if (res.is_error || res.subtype !== 'success') throw cliError('claude', `${String(res.result ?? '')} ${String(res.subtype ?? '')} ${r.stderr}`, r.code)
    // Abonelikle (apiKeySource: none) ücret ayrıca ödenmez; CLI'ya API anahtarı verilmişse maliyet gösterilir
    const billed = !!init?.apiKeySource && init.apiKeySource !== 'none'
    return { data: res.structured_output ?? undefined, text: String(res.result ?? ''), model: String(init?.model ?? p.model ?? ''), usd: billed ? Number(res.total_cost_usd) || 0 : 0 }
  } finally {
    rmDir(dir)
  }
}

export function codexArgs(p: LlmProvider, dir: string, last: string, schemaFile: string | undefined, images: string[]): string[] {
  return [
    'exec',
    '--skip-git-repo-check',
    '--ephemeral',
    '--ignore-user-config',
    '-s',
    'read-only',
    '-C',
    dir,
    '-o',
    last,
    ...(schemaFile ? ['--output-schema', schemaFile] : []),
    ...(p.model ? ['-m', p.model] : []),
    // Görev standart girdiden; görseller en sonda (-i birden çok değer alır)
    '-',
    ...images.flatMap((f) => ['-i', f])
  ]
}

async function codexCall(p: LlmProvider, o: CallIn): Promise<CallOut> {
  const exe = findCli('codex')
  const dir = tmpDir()
  try {
    const { text, images } = flattenForCodex(o.content, dir)
    const last = path.join(dir, 'last.txt')
    let schemaFile: string | undefined
    if (o.schema) {
      schemaFile = path.join(dir, 'schema.json')
      fs.writeFileSync(schemaFile, JSON.stringify(strictSchema(o.schema)))
    }
    // Codex sistem talimatı almaz; görevin başına eklenir
    const r = await spawnCli(exe, codexArgs(p, dir, last, schemaFile, images), { input: `${o.system}\n\n${text}`, cwd: dir, timeoutMs: o.timeoutMs, signal: o.signal })
    if (o.signal?.aborted) throw aborted()
    const reply = fs.existsSync(last) ? fs.readFileSync(last, 'utf8').trim() : ''
    if (r.code !== 0 || !reply) throw cliError('codex', `${r.stderr}\n${r.stdout}`, r.code)
    let data: unknown
    if (o.schema) {
      try {
        data = extractJson(reply)
      } catch {
        data = undefined
      }
    }
    return { data, text: reply, model: p.model || '', usd: 0 }
  } finally {
    rmDir(dir)
  }
}

/** CLI'dan şemaya uyan yanıt (uymazsa hatayı söyleyip bir kez daha ister) */
export async function cliStructured<S extends z.ZodType>(
  p: LlmProvider,
  schema: S,
  system: string,
  content: Block[],
  o: { signal?: AbortSignal; timeoutMs?: number } = {}
): Promise<{ data: z.infer<S>; usd: number; model: string }> {
  const engine = p.cli ?? 'claude'
  const json = z.toJSONSchema(schema) as Record<string, unknown>
  delete json.$schema
  const inline = engine === 'claude' && JSON.stringify(json).length > MAX_ARG_SCHEMA
  const sys = inline ? `${system}\n\nReturn ONLY a JSON object (no prose, no code fences) matching this JSON Schema:\n${JSON.stringify(json)}` : system
  const timeoutMs = o.timeoutMs ?? 15 * 60 * 1000
  let note = ''
  let usd = 0
  for (let attempt = 0; attempt < 2; attempt++) {
    const c: Block[] = note ? [...content, { type: 'text', text: note }] : content
    const call = { system: sys, content: c, schema: inline ? undefined : json, signal: o.signal, timeoutMs }
    const r = engine === 'codex' ? await codexCall(p, call) : await claudeCall(p, call)
    usd += r.usd
    let raw = r.data
    if (raw === undefined) {
      try {
        raw = extractJson(r.text)
      } catch (e) {
        note = `Your previous reply had no valid JSON (${(e as Error).message}). Return ONLY the JSON object.`
        continue
      }
    }
    const v = parseWith(schema, raw)
    if (v.success) return { data: v.data, usd, model: r.model }
    note = `Your previous JSON did not match the schema: ${v.error}. Return the corrected JSON object.`
  }
  throw new Error(L(`${CLI_INFO[engine].name}: şemaya uygun yanıt alınamadı`, `${CLI_INFO[engine].name}: no reply matching the schema`, `${CLI_INFO[engine].name}：未收到符合结构的回复`))
}

// --------------------------------------------------------------------------- araçlı sohbet turu

export interface TurnTool {
  name: string
  description?: string
  input_schema?: unknown
}

export interface TurnMsg {
  role: 'user' | 'assistant'
  content: string | Block[]
}

export interface TurnResult {
  content: Block[]
  stop_reason: 'tool_use' | 'end_turn'
  usage: { input_tokens: number; output_tokens: number }
  usd: number
}

/**
 * Araçlar CLI'ya "uygulamanın senin için yaptığı eylemler" olarak anlatılır: gerçek araç gibi tarif edilince model onları
 * CLI içinde doğrudan çağırmaya çalışıyor, CLI "böyle bir araç yok" deyince de vazgeçiyordu.
 */
export function toolProtocol(tools: TurnTool[]): string {
  if (!tools.length) return 'Reply with your message to the user in "text".'
  return [
    '# ACTIONS THE APP CAN RUN FOR YOU',
    'You are inside the AssetForge app. You have no functions or tools to call in this session. Instead, your reply is a JSON object: "text" is your message to the user (may be empty), "actions" is the list of actions you want the app to run now. The app runs them and shows you each result in the next turn as an [ACTION RESULT] entry.',
    'Wherever your instructions mention a tool, they mean the action with the same name below. "arguments_json" is a string holding the JSON object of the arguments, e.g. {"question": "…"}. Return an empty "actions" list when you need nothing more: that ends your turn. Do not tell the user about this mechanism.',
    '',
    ...tools.flatMap((t) => [`## action: ${t.name}`, t.description ?? '', `arguments (JSON Schema): ${JSON.stringify(t.input_schema ?? { type: 'object' })}`, ''])
  ].join('\n')
}

function resultText(c: unknown): { text: string; images: Block[] } {
  if (typeof c === 'string') return { text: c, images: [] }
  const text: string[] = []
  const images: Block[] = []
  for (const b of (c as Block[] | undefined) ?? []) {
    if (b.type === 'text') text.push(String(b.text ?? ''))
    else if (b.type === 'image') images.push(b)
  }
  return { text: text.join('\n'), images }
}

/**
 * Sohbet geçmişini tek bir kullanıcı içeriğine çevirir: metinler başlıklarla, araç çağrıları ve sonuçları okunur
 * satırlarla; görsellerin yalnızca son `maxImages` tanesi gönderilir (eskiler yer tutucu olur).
 */
export function transcript(messages: TurnMsg[], maxImages = 6, withActions = false): Block[] {
  const blocks: Block[] = []
  let buf: string[] = ['# CONVERSATION SO FAR']
  const flush = () => {
    if (buf.length) blocks.push({ type: 'text', text: buf.join('\n') })
    buf = []
  }
  let total = 0
  for (const m of messages) if (Array.isArray(m.content)) for (const b of m.content) total += b.type === 'image' ? 1 : b.type === 'tool_result' ? resultText(b.content).images.length : 0
  let seen = 0
  const image = (b: Block) => {
    seen++
    if (seen <= total - maxImages) {
      buf.push('[image omitted]')
      return
    }
    flush()
    blocks.push(b)
  }
  for (const m of messages) {
    buf.push('', m.role === 'user' ? '## USER' : '## ASSISTANT (you)')
    if (typeof m.content === 'string') {
      buf.push(m.content)
      continue
    }
    for (const b of m.content) {
      if (b.type === 'text') buf.push(String(b.text ?? ''))
      else if (b.type === 'image') image(b)
      else if (b.type === 'document') {
        flush()
        blocks.push(b)
      } else if (b.type === 'tool_use') buf.push(`[you requested action ${String(b.name)} (id ${String(b.id)}) with ${JSON.stringify(b.input ?? {})}]`)
      else if (b.type === 'tool_result') {
        const r = resultText(b.content)
        buf.push(`[ACTION RESULT for ${String(b.tool_use_id)}${b.is_error ? ' — ERROR' : ''}]`, r.text)
        for (const img of r.images) image(img)
      }
    }
  }
  buf.push('', '## NOW', withActions ? 'Write your next turn as the assistant: "text" for the user and "actions" for the app (empty when none).' : 'Write your next turn as the assistant.')
  flush()
  return blocks
}

function parseInput(s: string): unknown {
  try {
    const v = JSON.parse(s) as unknown
    return v && typeof v === 'object' && !Array.isArray(v) ? v : { value: v }
  } catch {
    return { invalid_json: s }
  }
}

/** Bir sohbet turu: Anthropic biçiminde metin + tool_use blokları döndürür (araç döngüleri değişmeden çalışsın) */
export async function cliTurn(p: LlmProvider, o: { system: string; messages: TurnMsg[]; tools: TurnTool[]; signal?: AbortSignal; maxImages?: number }): Promise<TurnResult> {
  const names = o.tools.map((t) => t.name)
  const text = z.string().describe('Your message to the user (may be empty when you only request actions)')
  const schema = names.length
    ? z.object({
        text,
        actions: z.array(z.object({ action: z.enum(names as [string, ...string[]]), arguments_json: z.string().describe('JSON object with the action arguments') }))
      })
    : z.object({ text })
  const { data, usd } = await cliStructured(p, schema, `${o.system}\n\n${toolProtocol(o.tools)}`, transcript(o.messages, o.maxImages, names.length > 0), { signal: o.signal })
  const d = data as { text: string; actions?: { action: string; arguments_json: string }[] }
  const content: Block[] = []
  if (d.text.trim()) content.push({ type: 'text', text: d.text.trim() })
  for (const c of d.actions ?? []) content.push({ type: 'tool_use', id: `toolu_cli_${crypto.randomBytes(9).toString('hex')}`, name: c.action, input: parseInput(c.arguments_json) })
  return { content, stop_reason: content.some((b) => b.type === 'tool_use') ? 'tool_use' : 'end_turn', usage: { input_tokens: 0, output_tokens: 0 }, usd }
}

/** Bağlantı testi: kısa bir yapılandırılmış yanıt */
export async function cliTest(p: LlmProvider): Promise<string> {
  const r = await cliStructured(p, z.object({ reply: z.string() }), 'You answer very briefly.', [{ type: 'text', text: 'Reply with the single word OK.' }], { timeoutMs: 3 * 60 * 1000 })
  return `${CLI_INFO[p.cli ?? 'claude'].name}${r.model ? ` (${r.model})` : ''}: ${r.data.reply}`
}

// --------------------------------------------------------------------------- durum ve giriş

/** `claude auth status` (JSON) ya da `codex login status` (metin) çıktısından giriş durumu */
export function parseLogin(engine: CliEngine, r: CliRun): { loggedIn?: boolean; method?: string } {
  if (engine === 'claude') {
    try {
      const j = JSON.parse(r.stdout.slice(r.stdout.indexOf('{'))) as { loggedIn?: boolean; authMethod?: string }
      const method =
        j.authMethod === 'claude.ai'
          ? L('Claude hesabı', 'Claude account', 'Claude 账号')
          : j.authMethod === 'api_key' || j.authMethod === 'apiKey'
            ? L('API anahtarı', 'API key', 'API 密钥')
            : j.authMethod
      return { loggedIn: !!j.loggedIn, method: j.loggedIn ? method : undefined }
    } catch {
      return { loggedIn: /logged in/i.test(r.stdout) && !/not logged in/i.test(r.stdout) ? true : undefined }
    }
  }
  const t = `${r.stdout}\n${r.stderr}`
  if (/not logged in/i.test(t)) return { loggedIn: false }
  const m = /logged in using (.+)/i.exec(t)
  if (m) return { loggedIn: true, method: m[1].trim() }
  return { loggedIn: r.code === 0 ? undefined : false }
}

/** İki CLI kurulu mu, sürümü ne, giriş yapılmış mı? Hiçbir şey kurmaz ve giriş yapmaz. */
export async function cliStatus(): Promise<CliStatus[]> {
  return Promise.all(
    (Object.keys(CLI_INFO) as CliEngine[]).map(async (engine): Promise<CliStatus> => {
      const info = CLI_INFO[engine]
      let exe: string
      try {
        exe = findCli(engine)
      } catch {
        return { engine, name: info.name, installed: false, install: info.install }
      }
      const [v, s] = await Promise.all([spawnCli(exe, ['--version'], { timeoutMs: 15_000 }), spawnCli(exe, engine === 'claude' ? ['auth', 'status'] : ['login', 'status'], { timeoutMs: 20_000 })])
      const version = v.stdout.trim().split(/\r?\n/)[0]?.slice(0, 80)
      return { engine, name: info.name, installed: true, version: version || undefined, ...parseLogin(engine, s), install: info.install }
    })
  )
}

/** Giriş penceresini açar (kendi konsolunda: tarayıcıda giriş yapılır, bitince kapanır) */
export function cliLogin(engine: CliEngine): void {
  const exe = findCli(engine)
  const proc = spawn(exe, CLI_INFO[engine].login, { detached: true, stdio: 'ignore', windowsHide: false, env: cliEnv() })
  proc.on('error', () => undefined)
  proc.unref()
}
