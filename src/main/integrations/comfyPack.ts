// SPDX-License-Identifier: AGPL-3.0-only
// Hazır workflow paketi: hangi modeller bu bilgisayardaki (AssetForge'un kurduğu) ComfyUI'da var, eksikleri indir.
// Başka bilgisayardaki sunucular için durum /object_info'dan okunur (Ayarlar → "Sunucularda denetle").
import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { BUILTIN_WORKFLOWS, builtinById, type BuiltinModel } from '../../shared/builtinWorkflows'
import type { BuiltinPackStatus } from '../../shared/types'
import { getSecret, getSettings } from '../settings'
import { ensureDir } from '../util'
import { L } from '../../shared/i18n'

export const modelsRoot = (): string => path.join(getSettings().comfyHome, 'ComfyUI', 'models')
const modelFile = (m: BuiltinModel) => path.join(modelsRoot(), m.dir, m.name)

/** ComfyUI aynı modeli alt klasörlerde de bulur (models/<dir> altında her derinlikte) */
function present(m: BuiltinModel): boolean {
  if (fs.existsSync(modelFile(m))) return true
  const dir = path.join(modelsRoot(), m.dir)
  if (!fs.existsSync(dir)) return false
  try {
    return (fs.readdirSync(dir, { recursive: true }) as string[]).some((f) => path.basename(String(f)) === m.name)
  } catch {
    return false
  }
}

export function packStatus(): BuiltinPackStatus[] {
  const installed = fs.existsSync(path.join(getSettings().comfyHome, 'ComfyUI', 'main.py'))
  return BUILTIN_WORKFLOWS.map((b) => {
    const missing = installed ? b.models.filter((m) => !present(m)).map((m) => m.name) : b.models.map((m) => m.name)
    return { id: b.id, localInstalled: installed, missing, ready: installed && !missing.length }
  })
}

export interface DownloadProgress {
  id: string
  file: string
  done: number
  total: number
}

/** Eksik model dosyalarını indirir (.part'a yazıp bitince adlandırır; yarım kalan indirme baştan başlar) */
export async function downloadPack(id: string, log: (m: string) => void, progress: (p: DownloadProgress) => void, signal?: AbortSignal): Promise<void> {
  const b = builtinById(id)
  if (!b) throw new Error(L(`Hazır workflow yok: ${id}`, `No ready workflow: ${id}`, `没有现成的工作流：${id}`))
  if (!fs.existsSync(path.join(getSettings().comfyHome, 'ComfyUI', 'main.py')))
    throw new Error(
      L(
        'Bu bilgisayarda AssetForge’un kurduğu ComfyUI yok (Ayarlar → Yerel araçlar → ComfyUI → Kur). Başka bir sunucu için modelleri o bilgisayara indirin.',
        'There is no AssetForge-installed ComfyUI on this computer (Settings → Local tools → ComfyUI → Install). For another server, download the models on that computer.',
        '本机没有造物工坊安装的 ComfyUI（设置 → 本地工具 → ComfyUI → 安装）。如果使用其他服务器，请在那台电脑上下载模型。'
      )
    )
  const token = getSecret('huggingface')
  for (const m of b.models) {
    if (present(m)) {
      log(`✓ ${m.name} zaten var`)
      continue
    }
    const dest = modelFile(m)
    ensureDir(path.dirname(dest))
    const part = `${dest}.part`
    log(`↓ ${m.name} → models/${m.dir}`)
    const res = await fetch(m.url, { signal, redirect: 'follow', headers: token ? { Authorization: `Bearer ${token}` } : {} })
    if (!res.ok || !res.body) {
      const hint =
        res.status === 401 || res.status === 403
          ? L(
              ' (bu model için Hugging Face hesabı ve lisans onayı gerekebilir: Ayarlar → Hesaplar ve API → Hugging Face)',
              ' (this model may need a Hugging Face account and licence approval: Settings → Accounts and API → Hugging Face)',
              '（此模型可能需要 Hugging Face 账号并接受许可证：设置 → 账号与 API → Hugging Face）'
            )
          : ''
      throw new Error(`${m.name} indirilemedi: HTTP ${res.status}${hint}`)
    }
    const total = Number(res.headers.get('content-length') ?? 0)
    let done = 0
    let last = 0
    const body = Readable.fromWeb(res.body as never)
    body.on('data', (chunk: Buffer) => {
      done += chunk.length
      const now = Date.now()
      if (now - last > 500) {
        last = now
        progress({ id, file: m.name, done, total })
      }
    })
    try {
      await pipeline(body, fs.createWriteStream(part), { signal })
    } catch (e) {
      fs.rmSync(part, { force: true })
      throw e
    }
    if (total && fs.statSync(part).size !== total) {
      fs.rmSync(part, { force: true })
      throw new Error(`${m.name} eksik indi (${done}/${total} bayt); yeniden deneyin`)
    }
    fs.renameSync(part, dest)
    progress({ id, file: m.name, done: total || done, total: total || done })
    log(`✓ ${m.name} (${((total || done) / 1e9).toFixed(2)} GB)`)
  }
  log(
    L(
      `${b.name}: modeller hazır. ComfyUI açıksa model listesini tazelemek için yeniden başlatın.`,
      `${b.name}: models ready. If ComfyUI is running, restart it to refresh the model list.`,
      `${b.name}: 模型已就绪。如果 ComfyUI 正在运行，请重启它以刷新模型列表。`
    )
  )
}
