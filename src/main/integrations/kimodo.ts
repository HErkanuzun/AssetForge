// SPDX-License-Identifier: AGPL-3.0-only
// NVIDIA Kimodo (metinden insan hareketi) — kurulum, servis yönetimi ve üretim istemcisi.
// İki çalıştırma yolu:
//   native : Windows'ta doğrudan Python 3.12 + CUDA PyTorch (BIOS sanallaştırması gerekmez)
//   wsl    : WSL2 Ubuntu içinde Docker + NVIDIA Container Toolkit
// Her iki yol da aynı forge_kimodo_server.py servisini (port 9551) çalıştırır.
// Üretimden önce ensureKimodo: kurulum eksikse ne eksik olduğunu söyler, kuruluysa kapalı servisi kendisi açar.
import fs from 'node:fs'
import path from 'node:path'
import type { KimodoPrecheck, KimodoSetupStep, KimodoStatus } from '../../shared/types'
import { getSecret, getSettings } from '../settings'
import { resourcePath } from '../util'
import { run, type LogFn } from './process'
import { L } from '../../shared/i18n'

const nativeScript = () => resourcePath('kimodo', 'setup_native.ps1')
const wslScript = () => resourcePath('kimodo', 'setup_wsl.sh')

function toWslPath(p: string): string {
  const abs = path.resolve(p)
  return `/mnt/${abs[0].toLowerCase()}${abs.slice(2).replace(/\\/g, '/')}`
}

function tokenEnv(): Record<string, string> {
  const t = getSecret('huggingface')
  return t ? { HF_TOKEN: t, WSLENV: 'HF_TOKEN/u' } : {}
}

/**
 * "status" betiği her seferinde PowerShell açar (~0,5 sn işlemci) ve Animasyon Stüdyosu açıkken 8 sn'de bir sorulur.
 * Kurulum durumu ancak bir adım çalışınca değişir: sonuç 60 sn saklanır, herhangi bir adım çalışınca unutulur.
 * Servisin sağlığı (HTTP) her çağrıda tazedir.
 */
let statusCache: { key: string; at: number; r: Promise<{ code: number; out: string }> } | null = null
const STATUS_TTL_MS = 60_000

/** Testler ve ayar değişiklikleri için: saklanan kurulum durumunu unut */
export function forgetKimodoStatus(): void {
  statusCache = null
}

function native(step: string, log?: LogFn, timeoutMs?: number) {
  const s = getSettings()
  const go = () =>
    run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', nativeScript(), '-Step', step, '-Root', s.kimodoHome], {
      env: tokenEnv(),
      log,
      timeoutMs
    })
  if (step === 'status') {
    const key = `${s.kimodoHome}|${!!getSecret('huggingface')}`
    if (statusCache && statusCache.key === key && Date.now() - statusCache.at < STATUS_TTL_MS) return statusCache.r
    const r = go()
    statusCache = { key, at: Date.now(), r }
    void r.then((x) => {
      if (x.code !== 0 && statusCache?.r === r) statusCache = null
    })
    return r
  }
  if (step === 'logs') return go()
  statusCache = null
  return go().finally(() => {
    statusCache = null
  })
}

function wsl(step: string, log?: LogFn, timeoutMs?: number) {
  const s = getSettings()
  const script = toWslPath(wslScript())
  const src = toWslPath(path.dirname(wslScript()))
  const cmd = `tr -d '\\r' < '${script}' > /tmp/forge_setup.sh && bash /tmp/forge_setup.sh ${step} '${src}'`
  return run('wsl.exe', ['-d', s.wslDistro, '-u', 'root', '--', 'bash', '-c', cmd], { env: tokenEnv(), log, timeoutMs })
}

function parseJson<T>(out: string): T | null {
  const line = out
    .split(/\r?\n/)
    .reverse()
    .find((l) => l.trim().startsWith('{'))
  try {
    return line ? (JSON.parse(line) as T) : null
  } catch {
    return null
  }
}

async function health(): Promise<{ ok: boolean; model?: string; device?: string; busy?: boolean; postprocess?: boolean }> {
  try {
    const r = await fetch(getSettings().kimodoUrl.replace(/\/$/, '') + '/health', { signal: AbortSignal.timeout(2500) })
    if (!r.ok) return { ok: false }
    return { ok: true, ...((await r.json()) as object) }
  } catch {
    return { ok: false }
  }
}

/** Kurulum klasörünün diskindeki boş alan (GB); klasör henüz yoksa en yakın var olan üst klasöre bakılır */
export function diskFreeGb(dir: string): number | undefined {
  let d = path.resolve(dir)
  while (!fs.existsSync(d)) {
    const up = path.dirname(d)
    if (up === d) return undefined
    d = up
  }
  try {
    const s = fs.statfsSync(d)
    return Math.round(((s.bavail * s.bsize) / 1024 ** 3) * 10) / 10
  } catch {
    return undefined
  }
}

/** Kurulum ~25 GB (PyTorch, Kimodo ve Llama-3 metin kodlayıcısı); altında uyarılır */
export const KIMODO_NEEDS_GB = 30

/**
 * Bu bilgisayarda kurulu mu (sunucuya ve PowerShell'e sormadan, dosyalara bakarak). Yerel Windows yolunda Python
 * ortamı ve NVIDIA deposu olmalı: yalnızca klasörün var olması yetmez (durum sorgusu bile klasörü oluştururdu).
 */
export function kimodoInstalled(): boolean {
  const s = getSettings()
  if (!s.kimodoHome) return false
  if (s.kimodoBackend === 'wsl') return fs.existsSync(s.kimodoHome)
  return fs.existsSync(path.join(s.kimodoHome, 'venv', 'Scripts', 'python.exe')) && fs.existsSync(path.join(s.kimodoHome, 'kimodo', '.git'))
}

/**
 * Üretim kuyruğa girmeden önceki hızlı denetim (dosyalara ve anahtara bakar, PowerShell çalıştırmaz): kurulum eksikse
 * kullanıcıya gösterilecek açıklama, değilse null. Servisin açık olup olmadığına bakmaz; onu ensureKimodo açar.
 */
export function kimodoSetupProblem(): string | null {
  const s = getSettings()
  const missing: string[] = []
  if (s.kimodoBackend === 'wsl') {
    if (!s.kimodoHome || !fs.existsSync(s.kimodoHome)) missing.push(L('Kimodo kurulumu (WSL2 + Docker)', 'Kimodo setup (WSL2 + Docker)', 'Kimodo 安装（WSL2 + Docker）'))
  } else {
    if (!s.kimodoHome || !fs.existsSync(path.join(s.kimodoHome, 'venv', 'Scripts', 'python.exe'))) missing.push('Python 3.12 + PyTorch (CUDA)')
    if (!s.kimodoHome || !fs.existsSync(path.join(s.kimodoHome, 'kimodo', '.git'))) missing.push(L('Kimodo deposu (NVIDIA)', 'Kimodo repository (NVIDIA)', 'Kimodo 仓库（NVIDIA）'))
  }
  if (!getSecret('huggingface')) missing.push(L('Hugging Face erişimi (Llama-3-8B)', 'Hugging Face access (Llama-3-8B)', 'Hugging Face 访问权限（Llama-3-8B）'))
  return missing.length ? notInstalledMessage(missing) : null
}

async function virtualizationEnabled(): Promise<boolean> {
  const r = await run('powershell.exe', ['-NoProfile', '-Command', '(Get-CimInstance Win32_Processor | Select-Object -First 1).VirtualizationFirmwareEnabled'], { timeoutMs: 15000 })
  return /true/i.test(r.out)
}

export async function kimodoStatus(): Promise<KimodoStatus> {
  const s = getSettings()
  const h = await health()
  const base = { running: h.ok, healthy: h.ok, model: h.model, device: h.device, busy: h.busy, postprocess: h.postprocess, diskFreeGb: diskFreeGb(s.kimodoHome) }
  const hasToken = !!getSecret('huggingface')

  if (s.kimodoBackend === 'native') {
    const st = parseJson<Record<string, boolean>>((await native('status', undefined, 60000)).out) ?? {}
    const steps: KimodoSetupStep[] = [
      { id: 'env', label: 'Python 3.12 + PyTorch (CUDA)', done: !!(st.venv && st.torch), hint: L('~3 GB indirme', '~3 GB download', '约需下载 3 GB') },
      { id: 'clone', label: L('Kimodo deposu (NVIDIA)', 'Kimodo repository (NVIDIA)', 'Kimodo 仓库（NVIDIA）'), done: !!st.cloned },
      { id: 'deps', label: L('Kimodo bağımlılıkları', 'Kimodo dependencies', 'Kimodo 依赖'), done: !!st.kimodo },
      {
        id: 'token',
        label: L('Hugging Face erişimi (Llama-3-8B)', 'Hugging Face access (Llama-3-8B)', 'Hugging Face 访问权限（Llama-3-8B）'),
        done: !!st.token && hasToken,
        hint: hasToken ? undefined : L('Ayarlar → Hesaplar ve API → Hugging Face', 'Settings → Accounts and API → Hugging Face', '设置 → 账号与 API → Hugging Face')
      },
      {
        id: 'start',
        label: L('Üretim servisi', 'Generation service', '生成服务'),
        done: h.ok || !!st.running,
        hint: st.running && !h.ok ? L('yükleniyor… (ilk açılışta modeller iner)', 'Loading… (models download on the first start)', '正在加载…（首次启动时会下载模型）') : undefined
      }
    ]
    return { backend: 'native', steps, ...base, running: h.ok || !!st.running }
  }

  const virt = await virtualizationEnabled()
  const list = await run('wsl.exe', ['-l', '-q'], { timeoutMs: 15000 })
  const hasDistro = list.out.split(/\r?\n/).some((l) => l.replace(/\0/g, '').trim() === s.wslDistro)
  const st = hasDistro ? (parseJson<Record<string, boolean>>((await wsl('status', undefined, 60000)).out) ?? {}) : {}
  const steps: KimodoSetupStep[] = [
    {
      id: 'vm',
      label: L('Sanal Makine Platformu + Ubuntu', 'Virtual Machine Platform + Ubuntu', '虚拟机平台 + Ubuntu'),
      done: hasDistro,
      hint: virt
        ? L('yönetici onayı + yeniden başlatma', 'Administrator approval and restart', '需要管理员批准并重启')
        : L('BIOS’ta SVM/VT-x kapalı — önce açılmalı', 'SVM/VT-x is off in the BIOS — it must be turned on first', 'BIOS 中的 SVM/VT-x 已关闭，需要先启用')
    },
    { id: 'docker', label: 'Docker + NVIDIA Container Toolkit', done: !!(st.docker && st.toolkit) },
    { id: 'clone', label: L('Kimodo depoları', 'Kimodo repositories', 'Kimodo 仓库'), done: !!st.cloned },
    {
      id: 'token',
      label: L('Hugging Face erişimi (Llama-3-8B)', 'Hugging Face access (Llama-3-8B)', 'Hugging Face 访问权限（Llama-3-8B）'),
      done: !!st.token && hasToken,
      hint: hasToken ? undefined : L('Ayarlar → Hesaplar ve API → Hugging Face', 'Settings → Accounts and API → Hugging Face', '设置 → 账号与 API → Hugging Face')
    },
    { id: 'build', label: L('Docker imajı (~15 GB)', 'Docker image (~15 GB)', 'Docker 镜像（约 15 GB）'), done: !!st.image },
    { id: 'start', label: L('Üretim servisi', 'Generation service', '生成服务'), done: h.ok || !!st.running }
  ]
  return { backend: 'wsl', steps, virtualization: virt, ...base, running: h.ok || !!st.running }
}

/** Tek bir kurulum adımını çalıştırır; satır satır log akar. */
export async function kimodoStep(step: string, log: LogFn): Promise<void> {
  const s = getSettings()
  if (s.kimodoBackend === 'native') {
    const r = await native(step, log, 3 * 60 * 60 * 1000)
    if (r.code !== 0) throw new Error(L(`Adım başarısız (${step}, kod ${r.code})`, `Step failed (${step}, code ${r.code})`, `步骤失败（${step}，代码 ${r.code}）`))
    return
  }
  if (step === 'vm') {
    if (!(await virtualizationEnabled())) {
      throw new Error(
        L(
          'BIOS’ta sanallaştırma kapalı (AMD: SVM Mode, Intel: VT-x). Bilgisayarı yeniden başlatıp BIOS’tan açın ya da Kimodo’yu "Yerel Windows" yoluyla çalıştırın.',
          'Virtualization is off in the BIOS (AMD: SVM Mode, Intel: VT-x). Restart and turn it on in the BIOS, or run Kimodo the "Local Windows" way.',
          'BIOS 中已关闭虚拟化（AMD：SVM Mode，Intel：VT-x）。请重启电脑并在 BIOS 中启用，或者使用“原生 Windows”方式运行 Kimodo。'
        )
      )
    }
    log(
      L('Sanal Makine Platformu etkinleştiriliyor (yönetici onayı istenecek)…', 'Enabling Virtual Machine Platform (administrator approval will be asked)…', '正在启用虚拟机平台（会请求管理员批准）…')
    )
    await run('powershell.exe', ['-NoProfile', '-Command', "Start-Process wsl.exe -ArgumentList '--install','--no-distribution' -Verb RunAs -Wait"], { log })
    log(`${s.wslDistro} kuruluyor…`)
    const r = await run('wsl.exe', ['--install', '-d', s.wslDistro, '--no-launch'], { log, timeoutMs: 30 * 60 * 1000 })
    if (r.code !== 0)
      throw new Error(
        L(
          'Ubuntu kurulamadı; Windows yeniden başlatma isteyebilir. Yeniden başlattıktan sonra adımı tekrarlayın.',
          'Could not install Ubuntu; Windows may need a restart. Repeat the step after restarting.',
          '无法安装 Ubuntu；Windows 可能需要重启。重启后请重新执行该步骤。'
        )
      )
    return
  }
  const r = await wsl(step, log, 3 * 60 * 60 * 1000)
  if (r.code !== 0) throw new Error(L(`Adım başarısız (${step}, kod ${r.code})`, `Step failed (${step}, code ${r.code})`, `步骤失败（${step}，代码 ${r.code}）`))
}

// ── Tek tıkla kurulum ──────────────────────────────────────────────────────────────────────────────────────────────

/** Bu bilgisayarın Windows sürücüleri ve boş alanları (GB) */
function drives(): { root: string; freeGb: number }[] {
  if (process.platform !== 'win32') return []
  const out: { root: string; freeGb: number }[] = []
  for (const c of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
    const root = `${c}:\\`
    if (!fs.existsSync(root)) continue
    const gb = diskFreeGb(root)
    if (gb !== undefined) out.push({ root, freeGb: gb })
  }
  return out
}

/** Kurulumdan önce: ekran kartı, disk, Hugging Face anahtarı, Blender; disk dar ise önerilen klasör */
export async function kimodoPrecheck(): Promise<KimodoPrecheck> {
  const s = getSettings()
  const g = await run('nvidia-smi', ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits'], { timeoutMs: 8000 }).catch(() => ({ code: -1, out: '' }))
  const line = g.code === 0 ? g.out.split(/\r?\n/).find((l) => l.trim()) : undefined
  const [gpuName, mem] = line ? line.split(',').map((x) => x.trim()) : []
  const free = diskFreeGb(s.kimodoHome)
  const installed = kimodoInstalled()
  let suggestHome: KimodoPrecheck['suggestHome']
  if (!installed && (free ?? 0) < KIMODO_NEEDS_GB) {
    const best = drives()
      .filter((d) => !s.kimodoHome.toUpperCase().startsWith(d.root.toUpperCase()))
      .sort((a, b) => b.freeGb - a.freeGb)[0]
    if (best && best.freeGb >= KIMODO_NEEDS_GB) suggestHome = { path: path.join(best.root, 'AssetForge', 'kimodo'), freeGb: best.freeGb }
  }
  return {
    backend: s.kimodoBackend,
    home: s.kimodoHome,
    diskFreeGb: free,
    needsGb: KIMODO_NEEDS_GB,
    suggestHome,
    gpu: gpuName ? { name: gpuName, vramGb: mem ? Math.round(Number(mem) / 1024) : undefined } : undefined,
    huggingface: !!getSecret('huggingface'),
    blender: !!s.blenderPath && fs.existsSync(s.blenderPath),
    installed
  }
}

/** Hugging Face Llama-3 lisans sayfası (token adımı erişim yoksa buraya yönlendirir) */
export const LLAMA_LICENSE_URL = 'https://huggingface.co/meta-llama/Meta-Llama-3-8B-Instruct'

/**
 * Eksik kurulum adımlarını sırayla çalıştırır ve servisi açar ("Kimodo'yu kur" düğmesi). Yapılmış adımlar atlanır, böylece
 * yarıda kalan kurulum aynı düğmeyle devam eder. Hugging Face anahtarı yoksa büyük indirmeler yine yapılır ve anahtar
 * adımında açık bir mesajla durur. Yerel Windows yolu içindir; WSL yolunda adımlar tek tek kurulur.
 */
export async function kimodoInstall(log: LogFn): Promise<void> {
  const s = getSettings()
  if (s.kimodoBackend !== 'native')
    throw new Error(
      L(
        'Tek tıkla kurulum “Yerel Windows” yolu içindir. WSL2 + Docker yolunda adımları sırayla “Kur” ile çalıştırın.',
        'One-click setup is for the “Native Windows” way. On the WSL2 + Docker way, run the steps one by one with “Install”.',
        '一键安装适用于“原生 Windows”方式。在 WSL2 + Docker 方式下，请用“安装”逐个执行步骤。'
      )
    )
  forgetKimodoStatus() // hangi adımların kalacağı taze durumdan
  const st = await kimodoStatus()
  const todo = st.steps.filter((x) => !x.done)
  for (const [i, step] of todo.entries()) {
    log(`▶ ${L(`Adım ${i + 1}/${todo.length}`, `Step ${i + 1}/${todo.length}`, `步骤 ${i + 1}/${todo.length}`)}: ${step.label}`)
    if (step.id === 'token' && !getSecret('huggingface'))
      throw new Error(
        L(
          `Büyük indirmeler bitti; son olarak Hugging Face anahtarı gerekiyor. Ayarlar → Hesaplar ve API’den Hugging Face’i bağlayın, ${LLAMA_LICENSE_URL} sayfasında lisansı kabul edin, sonra “Kuruluma devam et”e basın.`,
          `The big downloads are done; a Hugging Face key is needed last. Connect Hugging Face under Settings → Accounts and API, accept the license at ${LLAMA_LICENSE_URL}, then press “Continue setup”.`,
          `大文件已下载完成；最后还需要 Hugging Face 密钥。请在“设置 → 账号与 API”中连接 Hugging Face，并在 ${LLAMA_LICENSE_URL} 接受许可证，然后点击“继续安装”。`
        )
      )
    const r = await native(step.id, log, 3 * 60 * 60 * 1000)
    if (r.code === 0) continue
    if (step.id === 'token' && r.code === 3)
      throw new Error(
        L(
          `Hugging Face anahtarı Llama-3’e erişemiyor: ${LLAMA_LICENSE_URL} sayfasında aynı hesapla lisansı kabul edin (onay birkaç dakika sürebilir), sonra “Kuruluma devam et”e basın.`,
          `The Hugging Face key cannot reach Llama-3: accept the license at ${LLAMA_LICENSE_URL} with the same account (approval can take a few minutes), then press “Continue setup”.`,
          `Hugging Face 密钥无法访问 Llama-3：请使用同一账号在 ${LLAMA_LICENSE_URL} 接受许可证（审批可能需要几分钟），然后点击“继续安装”。`
        )
      )
    throw new Error(
      L(
        `“${step.label}” adımı başarısız (kod ${r.code}). Aşağıdaki kurulum çıktısına bakın; “Kuruluma devam et” kaldığı yerden sürdürür.`,
        `The “${step.label}” step failed (code ${r.code}). See the setup output below; “Continue setup” picks up where it stopped.`,
        `“${step.label}”步骤失败（代码 ${r.code}）。请查看下方的安装输出；“继续安装”会从上次中断的位置继续。`
      )
    )
  }
  log(
    L(
      '✓ Kimodo kuruldu; servis açılıyor (ilk açılışta modeller iner)',
      '✓ Kimodo is installed; the service is starting (models download on the first start)',
      '✓ Kimodo 已安装；服务正在启动（首次启动时会下载模型）'
    )
  )
}

export async function kimodoLogs(): Promise<string> {
  const s = getSettings()
  const r = s.kimodoBackend === 'native' ? await native('logs', undefined, 30000) : await wsl('logs', undefined, 30000)
  return r.out
}

export interface KimodoRequest {
  texts: string[]
  durations: number[]
  seed?: number
  steps?: number
  numSamples?: number
  loop?: boolean
  loop_min?: number
  loop_max?: number
  loop_keep_turn?: boolean
  constraints?: Record<string, unknown>[]
}

export interface KimodoResult {
  bvh: string[]
  fps: number
  frames: number[]
  seconds: number
  /** Döngü/ölçüm/ayak basışları/uç pozlar (forge_motion.py) */
  motion?: Record<string, unknown>[]
}

/** Kurulumun servis dışındaki eksik adımları */
export const missingSteps = (st: KimodoStatus): KimodoSetupStep[] => st.steps.filter((x) => x.id !== 'start' && !x.done)

export function notInstalledMessage(missing: string[]): string {
  const list = missing.join(', ')
  return L(
    `Kimodo bu bilgisayarda henüz kurulu değil (eksik: ${list}). Animasyon Stüdyosu’ndaki “NVIDIA Kimodo” kutusunda adımları sırayla “Kur” ile tamamlayın; sonra üretim servisi kendiliğinden açılır.`,
    `Kimodo is not installed on this computer yet (missing: ${list}). Finish the steps in the “NVIDIA Kimodo” box in the Animation Studio with “Install”; the generation service then starts by itself.`,
    `这台电脑上尚未安装 Kimodo（缺少：${list}）。请在「动画」页的“NVIDIA Kimodo”卡片中点击“安装”逐步完成设置，之后生成服务会自动启动。`
  )
}

/**
 * Üretimden önce: servis hazırsa hemen döner. Kurulum eksikse ne eksik olduğunu söyleyen bir hata verir. Kuruluysa ama
 * servis kapalıysa açar ve hazır olmasını bekler (ilk açılışta modeller iner, dakikalar sürebilir).
 */
export async function ensureKimodo(signal?: AbortSignal, log?: LogFn, o: { waitMs?: number; pollMs?: number } = {}): Promise<void> {
  if ((await health()).ok) return
  forgetKimodoStatus() // karar taze duruma göre verilir (servisi açmak ya da kurulumu istemek)
  const st = await kimodoStatus()
  if (st.healthy) return
  const missing = missingSteps(st)
  if (missing.length) throw new Error(notInstalledMessage(missing.map((x) => x.label)))
  if (!st.running) {
    log?.(L('Kimodo servisi kapalı; açılıyor…', 'The Kimodo service is stopped; starting it…', 'Kimodo 服务已停止，正在启动…'))
    await kimodoStep('start', (l) => log?.(l))
  }
  log?.(
    L(
      'Kimodo servisinin hazır olması bekleniyor (ilk açılışta modeller iner)…',
      'Waiting for the Kimodo service (models download on the first start)…',
      '正在等待 Kimodo 服务就绪（首次启动时会下载模型）…'
    )
  )
  const waitMs = o.waitMs ?? 15 * 60 * 1000
  const until = Date.now() + waitMs
  while (Date.now() < until) {
    if (signal?.aborted) throw new Error(L('İptal edildi', 'Canceled', '已取消'))
    if ((await health()).ok) {
      log?.(L('Kimodo servisi hazır', 'The Kimodo service is ready', 'Kimodo 服务已就绪'))
      return
    }
    await new Promise((r) => setTimeout(r, o.pollMs ?? 3000))
  }
  throw new Error(
    L(
      `Kimodo servisi ${Math.round(waitMs / 60000)} dakikada hazır olmadı. Animasyon Stüdyosu’ndaki “NVIDIA Kimodo” kutusunda “Servis günlüğü”ne bakın.`,
      `The Kimodo service was not ready after ${Math.round(waitMs / 60000)} minutes. See “Service log” in the “NVIDIA Kimodo” box in the Animation Studio.`,
      `Kimodo 服务在 ${Math.round(waitMs / 60000)} 分钟后仍未就绪。请查看「动画」页“NVIDIA Kimodo”卡片中的“服务日志”。`
    )
  )
}

export async function kimodoGenerate(req: KimodoRequest, signal?: AbortSignal): Promise<KimodoResult> {
  const h = await health()
  if (!h.ok)
    throw new Error(
      L(
        'Kimodo servisi çalışmıyor. Animasyon Stüdyosu’ndaki “NVIDIA Kimodo” kutusunda kurulumu tamamlayıp “Başlat”a basın.',
        'The Kimodo service is not running. Finish the setup in the “NVIDIA Kimodo” box in the Animation Studio and press “Start”.',
        'Kimodo 服务未运行。请在「动画」页的“NVIDIA Kimodo”卡片中完成安装设置，然后点击“启动”。'
      )
    )
  const url = getSettings().kimodoUrl.replace(/\/$/, '') + '/generate'
  const body = {
    texts: req.texts,
    durations: req.durations,
    seed: req.seed !== undefined && req.seed >= 0 ? req.seed : undefined,
    steps: req.steps ?? 100,
    num_samples: req.numSamples ?? 1,
    loop: req.loop ?? false,
    loop_min: req.loop_min,
    loop_max: req.loop_max,
    loop_keep_turn: req.loop_keep_turn,
    constraints: req.constraints ?? []
  }
  const timeout = AbortSignal.timeout(20 * 60 * 1000)
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout
  })
  const data = (await r.json()) as KimodoResult & { error?: string }
  if (!r.ok || data.error) throw new Error(`Kimodo: ${data.error ?? r.status}`)
  return data
}
