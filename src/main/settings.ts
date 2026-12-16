// SPDX-License-Identifier: AGPL-3.0-only
import { app, safeStorage } from 'electron'
import { defaultQuality, normalizeQuality, type QualitySettings } from '../shared/quality'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { setLogSecrets } from './log'
import type { CliEngine, ComfyServer, ComfyWorkflowEntry, CustomBackend, LlmProvider, LlmRoles, McpExpose, McpServerConfig, SettingsPatch, SettingsPublic, WebConfig } from '../shared/types'
import { migrateComfyServers } from '../shared/comfyServers'
import { pickProvider, providerUsable } from '../shared/llmReady'
import { isLang, L, langFromSetting, setLang, type LangSetting } from '../shared/i18n'

type SecretName = 'anthropic' | 'meshy' | 'elevenlabs' | 'huggingface' | 'comfy' | `llm:${string}` | `comfy:${string}`

interface SettingsFile {
  claudeModel: string
  /** Arayüz dili: 'auto' = sistem dili */
  language: LangSetting
  /** Eski tek adres (yalnızca geçiş için okunur) */
  comfyUrl?: string
  /** Eski varsayılan workflow yolu (kitaplığa taşınınca boşalır) */
  comfyWorkflow?: string
  comfyServers: ComfyServer[]
  comfyDefaultServer: string
  comfyWorkflows: ComfyWorkflowEntry[]
  comfyDefaultWorkflow: string
  customBackends: CustomBackend[]
  /** Özel arka uçların klasörü (depo + sanal ortam + günlük) */
  backendsHome: string
  /** AssetForge'un kurduğu yerel ComfyUI klasörü (venv + ComfyUI deposu) */
  comfyHome: string
  blenderPath: string
  /** Unreal MCP sunucusu (Remote Execution yoksa yedek yol) */
  ueMcpUrl: string
  /** Komutların gideceği Unreal projesi (birden çok editör açıkken); boş = ilk bulunan */
  ueProject: string
  projectDir: string
  audioFormat: string
  concurrency: number
  /** Bir işin içinde aynı anda çalışabilecek bağımsız adım sayısı */
  parallelSteps: number
  /** Aynı girdiyle tekrar çalışan düğümde önceki sonucu kullan */
  nodeCache: boolean
  commercialMode: boolean
  paidPlans: string[]
  mannyIkRig: string
  wslDistro: string
  kimodoUrl: string
  kimodoBackend: 'native' | 'wsl'
  kimodoHome: string
  /** Ek LLM sağlayıcıları (yerleşik Claude hariç) */
  llmProviders: LlmProvider[]
  llmRoles: LlmRoles
  mcpServers: McpServerConfig[]
  mcpExpose: McpExpose
  quality: QualitySettings
  /** Paylaşım için web sunucusu (tarayıcıdan aynı uygulama) */
  web: WebConfig
  /** Claude için web araması (referans araştırması) */
  webSearch: boolean
  /** Açılışta yeni sürüm denetimi */
  updateCheck: boolean
  /** Projeler ve gizli olmayan ayarlar hesaba (Supabase) yedeklenir */
  cloudSync: boolean
  /** safeStorage ile şifrelenmiş, base64 */
  secrets: Partial<Record<SecretName, string>>
}

const file = () => path.join(app.getPath('userData'), 'settings.json')

function detectBlender(): string {
  const root = 'C:\\Program Files\\Blender Foundation'
  try {
    const dirs = fs
      .readdirSync(root)
      .filter((d) => fs.existsSync(path.join(root, d, 'blender.exe')))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
    if (dirs.length) return path.join(root, dirs[0], 'blender.exe')
  } catch {
    /* Blender kurulu değil */
  }
  return ''
}

/** İlk projenin klasörü; adı arayüz dilinde ("Projem" / "My project"). Eski sürümün "Projem" klasörü varsa o kalır */
function defaultProjectDir(): string {
  const root = path.join(app.getPath('documents'), 'AssetForge')
  const legacy = path.join(root, 'Projem')
  return fs.existsSync(legacy) ? legacy : path.join(root, L('Projem', 'My project', '我的项目'))
}

function defaults(): SettingsFile {
  return {
    claudeModel: 'claude-opus-5-5',
    language: 'auto',
    comfyServers: [],
    comfyDefaultServer: 'auto',
    comfyWorkflows: [],
    comfyDefaultWorkflow: '',
    customBackends: [],
    backendsHome: path.join(app.getPath('userData'), 'backends'),
    comfyHome: path.join(app.getPath('userData'), 'comfyui'),
    blenderPath: detectBlender(),
    ueMcpUrl: 'http://127.0.0.1:8000/mcp',
    ueProject: '',
    projectDir: defaultProjectDir(),
    // 44.1 kHz PCM ElevenLabs Pro plan ister; 24 kHz tüm planlarda çalışır
    audioFormat: 'pcm_24000',
    concurrency: 2,
    parallelSteps: 3,
    nodeCache: true,
    commercialMode: false,
    paidPlans: [],
    // GASP / Third Person şablonundaki Manny IK Rig'i
    mannyIkRig: '/Game/Characters/Mannequins/Rigs/IK_Mannequin',
    wslDistro: 'Ubuntu-24.04',
    kimodoUrl: 'http://127.0.0.1:9551',
    // BIOS sanallaştırması gerektirmeyen yol varsayılan
    kimodoBackend: 'native',
    // Modeller ~25 GB: Ayarlar → Animasyon'dan büyük bir diske taşınabilir
    kimodoHome: path.join(app.getPath('userData'), 'kimodo'),
    llmProviders: [],
    llmRoles: { assistant: 'claude', prompts: 'claude', vision: 'claude' },
    mcpServers: [],
    mcpExpose: { enabled: true, port: 9560, token: crypto.randomBytes(18).toString('base64url') },
    web: { enabled: false, port: 9570, lan: false, headless: false },
    quality: defaultQuality(),
    webSearch: true,
    updateCheck: true,
    cloudSync: true,
    secrets: {}
  }
}

let cache: SettingsFile | null = null

export function getSettings(): SettingsFile {
  if (cache) return cache
  let loaded: Partial<SettingsFile> = {}
  try {
    loaded = JSON.parse(fs.readFileSync(file(), 'utf8'))
  } catch (e) {
    // Dosya yoksa ilk açılış. Bozuksa sessizce sıfırlama: yedeğini al ki anahtarlar kurtarılabilsin
    if (fs.existsSync(file())) {
      const backup = file().replace(/\.json$/, `.broken-${Date.now()}.json`)
      fs.copyFileSync(file(), backup)
      console.error(`[settings] ayar dosyası okunamadı, yedeklendi: ${backup}`, (e as Error).message)
    }
  }
  const d = defaults()
  cache = { ...d, ...loaded, secrets: { ...loaded.secrets } }
  savedProjectDir = cache.projectDir
  // Geliştirme kancası: yalnızca bu oturum için; dosyaya yazılmaz
  if (process.env.FORGE_PROJECT_DIR) cache.projectDir = process.env.FORGE_PROJECT_DIR
  if (!cache.blenderPath) cache.blenderPath = d.blenderPath
  // Kimodo büyük bir diske taşındıysa ComfyUI de yanına kurulur
  cache.comfyServers = migrateComfyServers(loaded)
  if (!Array.isArray(cache.comfyWorkflows)) cache.comfyWorkflows = []
  cache.web = { ...d.web, ...loaded.web }
  cache.quality = normalizeQuality(loaded.quality)
  if (!Array.isArray(cache.customBackends)) cache.customBackends = []
  // Kimodo ve ComfyUI ile aynı büyük diske
  if (!loaded.backendsHome) cache.backendsHome = path.join(path.dirname(cache.kimodoHome), 'backends')
  if (!loaded.comfyHome) cache.comfyHome = path.join(path.dirname(cache.kimodoHome), 'comfyui')
  if (!isLang(cache.language)) cache.language = 'auto'
  setLang(langFromSetting(cache.language))
  if (!loaded.mcpExpose) persist() // MCP token'ı bir kez üretilip saklansın
  refreshLogSecrets()
  return cache
}

let savedProjectDir = ''

function persist(): void {
  fs.mkdirSync(path.dirname(file()), { recursive: true })
  const out = process.env.FORGE_PROJECT_DIR ? { ...cache, projectDir: savedProjectDir } : cache
  // Önce geçici dosyaya yaz, sonra değiştir: yazma yarıda kalırsa eski ayarlar bozulmaz
  const tmp = file() + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(out, null, 2))
  try {
    fs.renameSync(tmp, file())
  } catch (e) {
    // Windows: virüs tarayıcısı ya da dizinleyici hedefi kısa süre kilitlerse yeniden adlandırma reddedilir; kopyala
    if ((e as NodeJS.ErrnoException).code !== 'EPERM' && (e as NodeJS.ErrnoException).code !== 'EACCES') throw e
    fs.copyFileSync(tmp, file())
    fs.rmSync(tmp, { force: true })
  }
  refreshLogSecrets()
}

/** Günlükte maskelenecek gerçek değerler: kayıtlı anahtarlar, MCP token'ı, dış MCP başlık/ortam değerleri */
function refreshLogSecrets(): void {
  if (!cache) return
  const values: string[] = [cache.mcpExpose.token]
  for (const enc of Object.values(cache.secrets)) {
    try {
      if (enc) values.push(safeStorage.decryptString(Buffer.from(enc, 'base64')))
    } catch {
      /* başka kullanıcıya ait şifreli değer */
    }
  }
  for (const m of cache.mcpServers) {
    for (const line of [...m.env.split(/\r?\n/), ...m.headers.split(/\r?\n/)]) {
      const v = line.split(/[=:]/).slice(1).join(':').trim()
      if (v) values.push(v.replace(/^Bearer\s+/i, ''))
    }
  }
  setLogSecrets(values)
}

export function getSecret(name: SecretName): string | undefined {
  const enc = getSettings().secrets[name]
  if (!enc) {
    const env = ({ anthropic: 'ANTHROPIC_API_KEY', meshy: 'MESHY_API_KEY', elevenlabs: 'ELEVENLABS_API_KEY', huggingface: 'HF_TOKEN', comfy: 'COMFY_API_KEY' } as Record<string, string>)[name]
    return env ? process.env[env] || undefined : undefined
  }
  try {
    return safeStorage.decryptString(Buffer.from(enc, 'base64'))
  } catch {
    return undefined
  }
}

export function setSettings(patch: SettingsPatch): void {
  const s = getSettings()
  const { secrets, providerKeys, comfyTokens, ...rest } = patch
  for (const [id, v] of Object.entries(comfyTokens ?? {})) {
    if (v === '') delete s.secrets[`comfy:${id}`]
    else s.secrets[`comfy:${id}`] = safeStorage.encryptString(v.trim()).toString('base64')
  }
  if (rest.comfyServers) {
    rest.comfyServers = migrateComfyServers({ comfyServers: rest.comfyServers.map(({ id, name, url, enabled, managed }) => ({ id, name, url, enabled, managed })) })
    // Silinen sunucunun token'ı kalmasın
    const ids = new Set(rest.comfyServers.map((x) => x.id))
    for (const k of Object.keys(s.secrets)) if (k.startsWith('comfy:') && !ids.has(k.slice(6))) delete s.secrets[k as SecretName]
  }
  for (const [id, v] of Object.entries(providerKeys ?? {})) {
    if (v === '') delete s.secrets[`llm:${id}`]
    else s.secrets[`llm:${id}`] = safeStorage.encryptString(v.trim()).toString('base64')
  }
  if (rest.quality) rest.quality = normalizeQuality(rest.quality)
  if (rest.llmProviders) rest.llmProviders = rest.llmProviders.filter((p) => !p.builtin).map(({ hasKey: _h, builtin: _b, ...p }) => p)
  Object.assign(s, Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)))
  if (rest.language) setLang(langFromSetting(s.language))
  if (secrets) {
    for (const [k, v] of Object.entries(secrets) as [SecretName, string | undefined][]) {
      if (v === undefined) continue
      if (v === '') delete s.secrets[k]
      else s.secrets[k] = safeStorage.encryptString(v.trim()).toString('base64')
    }
  }
  persist()
}

export function publicSettings(): SettingsPublic {
  const s = getSettings()
  return {
    claudeModel: s.claudeModel,
    language: s.language,
    comfyServers: s.comfyServers.map((x) => ({ ...x, hasToken: !!getSecret(`comfy:${x.id}`) })),
    comfyDefaultServer: s.comfyDefaultServer,
    comfyWorkflows: s.comfyWorkflows,
    comfyDefaultWorkflow: s.comfyDefaultWorkflow,
    customBackends: s.customBackends,
    backendsHome: s.backendsHome,
    comfyHome: s.comfyHome,
    blenderPath: s.blenderPath,
    ueMcpUrl: s.ueMcpUrl,
    ueProject: s.ueProject ?? '',
    projectDir: s.projectDir,
    audioFormat: s.audioFormat,
    concurrency: s.concurrency,
    parallelSteps: s.parallelSteps ?? 3,
    nodeCache: s.nodeCache ?? true,
    commercialMode: s.commercialMode ?? false,
    paidPlans: s.paidPlans ?? [],
    mannyIkRig: s.mannyIkRig,
    wslDistro: s.wslDistro,
    kimodoUrl: s.kimodoUrl,
    kimodoBackend: s.kimodoBackend,
    kimodoHome: s.kimodoHome,
    llmProviders: allProviders().map((p) => ({ ...p, hasKey: p.builtin ? !!getSecret('anthropic') : !!getSecret(`llm:${p.id}`) })),
    llmRoles: s.llmRoles,
    mcpServers: s.mcpServers,
    mcpExpose: s.mcpExpose,
    web: s.web,
    quality: s.quality,
    webSearch: s.webSearch,
    updateCheck: s.updateCheck ?? true,
    cloudSync: s.cloudSync ?? true,
    hasKeys: {
      anthropic: !!getSecret('anthropic'),
      meshy: !!getSecret('meshy'),
      elevenlabs: !!getSecret('elevenlabs'),
      huggingface: !!getSecret('huggingface'),
      comfy: !!getSecret('comfy')
    }
  }
}

/** Yerleşik Claude + kullanıcının eklediği sağlayıcılar */
export function allProviders(): LlmProvider[] {
  const s = getSettings()
  return [{ id: 'claude', name: 'Claude (Anthropic)', kind: 'anthropic', baseUrl: '', model: s.claudeModel, vision: true, builtin: true }, ...s.llmProviders]
}

/** Bu bilgisayardaki CLI için sağlayıcı kaydı (varsa modeli korunur) */
export function cliProvider(engine: CliEngine): LlmProvider {
  const id = `cli_${engine}`
  const old = getSettings().llmProviders.find((p) => p.id === id)
  const name = engine === 'codex' ? L('Codex (bu bilgisayar)', 'Codex (this computer)', 'Codex（本机）') : L('Claude Code (bu bilgisayar)', 'Claude Code (this computer)', 'Claude Code（本机）')
  return { id, name, kind: 'cli', cli: engine, baseUrl: '', model: old?.model ?? '', vision: true }
}

/** Sağlayıcının anahtarı kayıtlı mı (yerleşik Claude: Claude API anahtarı) */
export function providerHasKey(p: LlmProvider): boolean {
  return !!providerKey(p)
}

/** Sağlayıcı şu an çağrılabilir mi (src/shared/llmReady.ts providerUsable) */
export function usableProvider(p: LlmProvider): boolean {
  return providerUsable(p, providerHasKey(p))
}

/**
 * Claude API anahtarı yeni bağlandı: kullanıcının son açık tercihi o. Bu bilgisayardaki CLI'da ya da kullanılamayan bir
 * sağlayıcıda duran görevler Claude API'ye geçer; kullanıcının elle kurduğu çalışan sağlayıcılara (ör. Ollama) dokunulmaz.
 * all: üç görev de Claude API'ye.
 */
export function assignClaudeApi(all = false): void {
  const s = getSettings()
  const byId = new Map(allProviders().map((p) => [p.id, p]))
  const roles = { ...s.llmRoles }
  for (const r of Object.keys(roles) as (keyof LlmRoles)[]) {
    const p = byId.get(roles[r])
    if (all || !p || p.kind === 'cli' || !usableProvider(p)) roles[r] = 'claude'
  }
  setSettings({ llmRoles: roles })
}

/**
 * Görevin sağlayıcısı. Atanan kullanılamıyorsa (ör. anahtarsız Claude, silinmiş kayıt) kullanılabilirlerin en iyisi:
 * Claude API anahtarı, Claude Code, Codex, sonra anahtarlı / yerel diğerleri. Hiçbiri yoksa atanan (hatası anlaşılır olsun).
 */
export function providerFor(role: keyof LlmRoles): LlmProvider {
  return pickProvider(allProviders(), getSettings().llmRoles[role], role, providerHasKey)
}

export function providerKey(p: LlmProvider): string | undefined {
  return p.builtin ? getSecret('anthropic') : getSecret(`llm:${p.id}`)
}

/** Kitaplık listesini yazar (yalnızca workflow kitaplığı modülü kullanır) */
export function saveComfyWorkflows(list: ComfyWorkflowEntry[], defaultId?: string): void {
  const s = getSettings()
  s.comfyWorkflows = list
  if (defaultId !== undefined) s.comfyDefaultWorkflow = defaultId
  if (s.comfyDefaultWorkflow && !list.some((w) => w.id === s.comfyDefaultWorkflow)) s.comfyDefaultWorkflow = ''
  persist()
}

/** Eski varsayılan workflow yolu kitaplığa taşındıktan sonra temizlenir */
export function clearLegacyComfyWorkflow(): void {
  const s = getSettings()
  delete s.comfyWorkflow
  persist()
}
