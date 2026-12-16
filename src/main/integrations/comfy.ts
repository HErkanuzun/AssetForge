// SPDX-License-Identifier: AGPL-3.0-only
// Yerel ComfyUI: AssetForge kurar (Python 3.12 + CUDA PyTorch + ComfyUI + Manager), arka planda başlatır,
// gerektiğinde kendiliğinden açar. Kullanıcının kendi ComfyUI'ı aynı adreste çalışıyorsa ona dokunulmaz.
import type { ComfyLocalStatus, ComfyServer } from '../../shared/types'
import { DEFAULT_COMFY_URL, isLocalUrl, normalizeComfyUrl, portOf } from '../../shared/comfyServers'
import { comfyInfo } from '../providers/comfyui'
import { getSettings } from '../settings'
import { resourcePath, sleep } from '../util'
import { run, type LogFn } from './process'
import { L } from '../../shared/i18n'

const script = () => resourcePath('comfyui', 'setup_native.ps1')

export { isLocalUrl, portOf }

/** AssetForge'un kurduğu "bu bilgisayar" kaydı (listede her zaman bir tane bulunur) */
export function managedServer(): ComfyServer {
  const list = getSettings().comfyServers
  return list.find((x) => x.managed) ?? { id: 'local', name: 'Bu bilgisayar', url: DEFAULT_COMFY_URL, enabled: true, managed: true }
}

const managedUrl = () => normalizeComfyUrl(managedServer().url) || DEFAULT_COMFY_URL

function step(name: string, log?: LogFn, timeoutMs?: number) {
  const s = getSettings()
  return run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script(), '-Step', name, '-Root', s.comfyHome, '-Port', String(portOf(managedUrl()))], { log, timeoutMs })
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

export async function comfyLocalStatus(): Promise<ComfyLocalStatus> {
  const s = getSettings()
  const url = managedUrl()
  const remote = !isLocalUrl(url)
  let info: string | undefined
  try {
    info = await comfyInfo(url)
  } catch {
    info = undefined
  }
  const base = { healthy: !!info, info, home: s.comfyHome, url, remote }
  if (remote) return { ...base, running: !!info, steps: [] }
  const st = parseJson<Record<string, boolean>>((await step('status', undefined, 60000)).out) ?? {}
  return {
    ...base,
    running: !!info || !!st.running,
    steps: [
      {
        id: 'env',
        label: 'Python 3.12 + PyTorch (CUDA)',
        done: !!(st.venv && st.torch),
        hint: L('~3 GB indirme (önbellekte varsa hızlı)', '~3 GB download (fast if cached)', '约需下载 3 GB（有缓存时较快）')
      },
      { id: 'clone', label: 'ComfyUI', done: !!st.cloned, hint: st.cloned ? L('Tekrar = güncelle', 'Repeat to update', '再次运行即可更新') : undefined },
      { id: 'deps', label: L('ComfyUI bağımlılıkları + Manager', 'ComfyUI dependencies + Manager', 'ComfyUI 依赖和 Manager'), done: !!st.deps },
      {
        id: 'start',
        label: L('ComfyUI sunucusu', 'ComfyUI server', 'ComfyUI 服务器'),
        done: !!info,
        hint:
          st.running && !info
            ? L('açılıyor…', 'Starting…', '正在启动…')
            : info
              ? undefined
              : L('İş akışı çalışınca kendiliğinden de açılır', 'Also starts by itself when a workflow runs', '运行工作流时也会自动启动')
      }
    ]
  }
}

/** Tek kurulum adımı; satır satır log akar */
export async function comfyLocalStep(name: string, log: LogFn): Promise<void> {
  if (!['env', 'clone', 'deps', 'start', 'stop'].includes(name)) throw new Error(L(`Bilinmeyen adım: ${name}`, `Unknown step: ${name}`, `未知步骤：${name}`))
  if (!isLocalUrl(managedUrl()))
    throw new Error(
      L(
        '“Bu bilgisayar” kaydının adresi bu bilgisayarı göstermiyor; kurulum yalnızca yerel adreste (127.0.0.1) yapılabilir.',
        'The “This computer” entry’s address does not point to this computer; installing only works on the local address (127.0.0.1).',
        '“此电脑”条目的地址并非本机地址；安装仅支持本地地址（127.0.0.1）。'
      )
    )
  const r = await step(name, log, 2 * 60 * 60 * 1000)
  if (r.code !== 0)
    throw new Error(
      L(`ComfyUI adımı başarısız (${name}). Ayrıntı yukarıdaki çıktıda.`, `ComfyUI step failed (${name}). See the output above for details.`, `ComfyUI 步骤失败（${name}）。详情请参见上方输出。`)
    )
  if (name === 'start') await waitReady(log, 180)
}

export async function comfyLocalLogs(): Promise<string> {
  return (await step('logs', undefined, 30000)).out
}

async function waitReady(log: LogFn, seconds: number, signal?: AbortSignal): Promise<string> {
  const url = managedUrl()
  const until = Date.now() + seconds * 1000
  let last = ''
  while (Date.now() < until) {
    try {
      const info = await comfyInfo(url)
      log(L(`${info} hazır`, `${info} ready`, `${info} 已就绪`))
      return info
    } catch (e) {
      last = (e as Error).message
    }
    await sleep(2000, signal)
  }
  const tail = (await comfyLocalLogs().catch(() => ''))
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .slice(-6)
    .join(' | ')
  throw new Error(
    L(
      `ComfyUI ${seconds} sn içinde açılmadı (${last}). Son günlük: ${tail.slice(0, 500)}`,
      `ComfyUI did not start within ${seconds} s (${last}). Last log: ${tail.slice(0, 500)}`,
      `ComfyUI 未在 ${seconds} 秒内启动（${last}）。最后的日志：${tail.slice(0, 500)}`
    )
  )
}

/** Yerel kurulum tamam mı (başlatılabilir mi)? */
export async function managedInstalled(): Promise<boolean> {
  if (!isLocalUrl(managedUrl())) return false
  const st = parseJson<Record<string, boolean>>((await step('status', undefined, 60000)).out) ?? {}
  return !!(st.venv && st.torch && st.cloned && st.deps)
}

/**
 * "Bu bilgisayar" kaydı için, iş akışı çalışmadan önce: sunucu yanıt veriyorsa hiçbir şey yapma; yerel kurulum
 * hazırsa başlat ve bekle; değilse ne yapılacağını söyleyen bir hata ver.
 */
export async function ensureComfy(log: LogFn, signal?: AbortSignal): Promise<void> {
  const url = managedUrl()
  try {
    await comfyInfo(url)
    return
  } catch {
    /* kapalı */
  }
  if (!isLocalUrl(url))
    throw new Error(L(`ComfyUI'a ulaşılamadı (${url}). Uzak sunucu açık mı?`, `Could not reach ComfyUI (${url}). Is the remote server running?`, `无法连接 ComfyUI（${url}）。远程服务器是否已启动？`))
  const st = parseJson<Record<string, boolean>>((await step('status', undefined, 60000)).out) ?? {}
  if (!(st.venv && st.torch && st.cloned && st.deps)) {
    throw new Error(
      L(
        'ComfyUI kapalı ve bu bilgisayarda kurulu değil. Ayarlar → Yerel araçlar → ComfyUI’dan “Kur” adımlarını çalıştırın ya da kendi ComfyUI’ınızı açın.',
        'ComfyUI is off and not installed on this computer. Run the “Install” steps under Settings → Local tools → ComfyUI, or start your own ComfyUI.',
        '本机尚未安装或启动 ComfyUI。请在“设置 → 本地工具 → ComfyUI”中安装，或启动自己的 ComfyUI。'
      )
    )
  }
  log(L('ComfyUI kapalı; başlatılıyor…', 'ComfyUI is off; starting it…', 'ComfyUI 未启动，正在启动…'))
  const r = await step('start', log, 60000)
  if (r.code !== 0)
    throw new Error(
      L(
        'ComfyUI başlatılamadı (Ayarlar → Yerel araçlar → ComfyUI → Günlük)',
        'Could not start ComfyUI (Settings → Local tools → ComfyUI → Log)',
        '无法启动 ComfyUI。请在“设置 → 本地工具 → ComfyUI → 日志”中查看详情。'
      )
    )
  await waitReady(log, 180, signal)
}
