// SPDX-License-Identifier: AGPL-3.0-only
// Özel arka uçlar: git deposundan kurulan yapay zekâ projeleri (Gradio demosu ya da HTTP sunucusu).
// Kurulum tarifi (assetforge.json) deponun kökünde olabilir; yoksa AssetForge dosyalara bakıp bir taslak önerir.
// Bu modül saf: tarifi okur, denetler, yer tutucuları doldurur, taslak çıkarır (Electron'a bağlı değil).
import type { BackendRecipe, ComfyOutputKind } from './types'
import { L } from './i18n'

export const RECIPE_FILE = 'assetforge.json'

const KINDS: ComfyOutputKind[] = ['image', 'model', 'audio', 'anim']

/** https / ssh git adresi mi? Yerel yol ve file:// kabul edilmez (ne çalıştırılacağı belli olsun) */
export function isGitUrl(url: string): boolean {
  return /^(https:\/\/[\w.-]+\/[\w.~/-]+?(\.git)?\/?|git@[\w.-]+:[\w.~/-]+?(\.git)?)$/i.test(url.trim())
}

/** Depo adından okunur bir kimlik: "https://github.com/a/TRELLIS.2.git" → "trellis-2" */
export function slugFromRepo(url: string): string {
  const last =
    url
      .trim()
      .replace(/\.git\/?$/i, '')
      .split(/[/:]/)
      .filter(Boolean)
      .pop() ?? 'backend'
  return (
    last
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'backend'
  )
}

/** Tarif JSON'unu okur ve denetler; eksik alanlar varsayılanla dolar, hatalı olanlar anlaşılır hatayla reddedilir */
export function parseRecipe(input: string | object, repoFallback = ''): BackendRecipe {
  let o: Record<string, unknown>
  if (typeof input === 'string') {
    try {
      o = JSON.parse(input.replace(/^﻿/, '')) as Record<string, unknown>
    } catch (e) {
      throw new Error(L(`Tarif JSON okunamadı: ${(e as Error).message}`, `Could not read the recipe JSON: ${(e as Error).message}`, `无法读取配置 JSON：${(e as Error).message}`), { cause: e })
    }
  } else o = input as Record<string, unknown>
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error(L('Tarif bir JSON nesnesi olmalı', 'The recipe must be a JSON object', '配置必须是 JSON 对象'))
  const str = (k: string) => (typeof o[k] === 'string' ? (o[k] as string).trim() : '')
  const repo = str('repo') || repoFallback
  if (!repo || !isGitUrl(repo)) throw new Error(L('Tarifte geçerli bir "repo" (https git adresi) yok', 'The recipe has no valid "repo" (https git URL)', '配置缺少有效的 "repo"（https Git 地址）'))
  const install = Array.isArray(o.install) ? o.install.map((x) => String(x).trim()).filter(Boolean) : typeof o.install === 'string' ? [o.install.trim()].filter(Boolean) : []
  const start = str('start')
  if (!start) throw new Error(L('Tarifte "start" (başlatma komutu) yok', 'The recipe has no "start" (start command)', '配置缺少 "start"（启动命令）'))
  const port = Number(o.port ?? 7860)
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw new Error(L('"port" 1024–65535 arasında bir sayı olmalı', '"port" must be a number between 1024 and 65535', '"port" 必须是 1024–65535 之间的数字'))
  const api = str('api') || 'gradio'
  if (api !== 'gradio' && api !== 'http') throw new Error(L('"api" gradio ya da http olmalı', '"api" must be gradio or http', '"api" 必须为 gradio 或 http'))
  const python = str('python')
  if (python && !/^3\.\d{1,2}$/.test(python))
    throw new Error(
      L(
        '"python" 3.10, 3.11, 3.12 gibi bir sürüm olmalı (boş = sanal ortam yok)',
        '"python" must be a version such as 3.10, 3.11, 3.12 (empty = no virtual environment)',
        '"python" 必须是 3.10、3.11、3.12 这样的版本号（留空 = 不使用虚拟环境）'
      )
    )
  const env: Record<string, string> = {}
  if (o.env && typeof o.env === 'object' && !Array.isArray(o.env)) for (const [k, v] of Object.entries(o.env)) if (/^[A-Z_][A-Z0-9_]*$/i.test(k)) env[k] = String(v)
  const produces = Array.isArray(o.produces) ? (o.produces.filter((k) => KINDS.includes(k as ComfyOutputKind)) as ComfyOutputKind[]) : []
  const ready = str('ready') || '/'
  const startTimeout = Number(o.startTimeout ?? 600)
  return {
    name: str('name') || slugFromRepo(repo),
    repo,
    ...(str('ref') ? { ref: str('ref') } : {}),
    python,
    install,
    start,
    port,
    api,
    env,
    ready: ready.startsWith('/') ? ready : `/${ready}`,
    startTimeout: Number.isFinite(startTimeout) && startTimeout > 0 ? Math.min(startTimeout, 3600) : 600,
    produces,
    ...(str('notes') ? { notes: str('notes') } : {})
  }
}

export interface RecipeVars {
  port: number
  python: string
  uv: string
  repo: string
}

/** Komutlardaki {port} {python} {uv} {repo} yer tutucularını doldurur; yollar boşluk içerebilir diye tırnaklanır */
export function fillCommand(cmd: string, v: RecipeVars): string {
  const q = (p: string) => (/\s/.test(p) ? `"${p}"` : p)
  return cmd.replaceAll('{port}', String(v.port)).replaceAll('{python}', q(v.python)).replaceAll('{uv}', q(v.uv)).replaceAll('{repo}', q(v.repo))
}

export interface RepoProbe {
  /** Kök dizindeki dosya adları */
  files: string[]
  /** requirements.txt içeriği (varsa) */
  requirements?: string
  /** Olası başlatma dosyalarının ilk birkaç KB'ı: ad → içerik */
  entries: Record<string, string>
}

const ENTRY_CANDIDATES = ['app.py', 'gradio_app.py', 'demo.py', 'webui.py', 'app_gradio.py', 'run_gradio.py', 'server.py', 'api.py', 'main.py']

/** Deponun dosyalarına bakarak bir tarif taslağı önerir; kullanıcı kurmadan önce görür ve düzenler */
export function guessRecipe(repo: string, p: RepoProbe): { recipe: BackendRecipe; notes: string[] } {
  const notes: string[] = []
  const files = new Set(p.files.map((f) => f.toLowerCase()))
  const req = p.requirements ?? ''
  const entry = ENTRY_CANDIDATES.find((f) => files.has(f))
  const entryText = entry ? (p.entries[entry] ?? '') : ''
  const gradio = /gradio/i.test(req) || /import gradio|from gradio/.test(entryText)
  const fastapi = /fastapi|flask|uvicorn/i.test(req) || /FastAPI\(|Flask\(|uvicorn/.test(entryText)
  const install: string[] = []
  if (/^torch\b|\btorch[=<>~! ]|\btorch$/im.test(req)) {
    install.push('{uv} pip install torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu128')
    notes.push(
      L(
        'PyTorch CUDA 12.8 sürümüyle kurulur; depo başka bir sürüm istiyorsa bu satırı değiştirin.',
        'PyTorch is installed with CUDA 12.8; change this line if the repository wants another version.',
        'PyTorch 会安装 CUDA 12.8 版本；如果仓库需要其他版本，请修改这一行。'
      )
    )
  }
  if (files.has('requirements.txt')) install.push('{uv} pip install -r requirements.txt')
  else if (files.has('pyproject.toml') || files.has('setup.py')) install.push('{uv} pip install -e .')
  else
    notes.push(
      L(
        'requirements.txt / pyproject.toml bulunamadı: kurulum komutlarını README’ye bakarak yazın.',
        'requirements.txt / pyproject.toml not found: write the install commands from the README.',
        '找不到 requirements.txt / pyproject.toml：请参照 README 填写安装命令。'
      )
    )
  if (gradio && !/gradio/i.test(req)) install.push('{uv} pip install gradio')
  let start = ''
  if (entry) start = `{python} ${entry}${gradio ? '' : ' --port {port}'}`
  else
    notes.push(
      L(
        'Başlatma dosyası bulunamadı (app.py, demo.py …): "start" komutunu README’ye bakarak yazın.',
        'No start file found (app.py, demo.py …): write the "start" command from the README.',
        '找不到启动文件（app.py、demo.py 等）：请参照 README 填写 "start" 命令。'
      )
    )
  if (!gradio && !fastapi)
    notes.push(
      L(
        'Gradio ya da HTTP sunucusu görünmüyor: proje yalnızca komut satırından çalışıyorsa önce küçük bir sunucu sarmalayıcı gerekir.',
        'No Gradio or HTTP server found: if the project only runs from the command line, it needs a small server wrapper first.',
        '未找到 Gradio 或 HTTP 服务器：如果项目只能从命令行运行，需要先加一个小的服务器包装器。'
      )
    )
  if (entry && gradio && !/server_port|GRADIO_SERVER_PORT/.test(entryText))
    notes.push(
      L(
        'Gradio portu GRADIO_SERVER_PORT ortam değişkeniyle verilir; uygulama kendi portunu sabitliyorsa "port" alanını ona göre değiştirin.',
        'The Gradio port is passed with the GRADIO_SERVER_PORT environment variable; if the app hard-codes its own port, change the "port" field to match.',
        'Gradio 端口通过 GRADIO_SERVER_PORT 环境变量传入；如果应用写死了自己的端口，请相应修改 "port" 字段。'
      )
    )
  return {
    recipe: {
      name: slugFromRepo(repo),
      repo,
      python: '3.11',
      install,
      start: start || '{python} app.py',
      port: 7860,
      api: gradio || !fastapi ? 'gradio' : 'http',
      env: {},
      ready: '/',
      startTimeout: 600,
      produces: []
    },
    notes
  }
}

/** Ayarlar'da gösterilecek düzenlenebilir JSON (repo hariç her şey) */
export function recipeToJson(r: BackendRecipe): string {
  return JSON.stringify(r, null, 2)
}
