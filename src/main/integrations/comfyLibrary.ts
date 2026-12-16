// SPDX-License-Identifier: AGPL-3.0-only
// ComfyUI workflow kitaplığı: kullanıcının eklediği API formatı workflow'lar AssetForge'un veri klasöründe
// saklanır (asıl dosya taşınsa da bozulmaz). Düğümler kitaplıktan seçer; her workflow bir sunucu tercih edebilir.
import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import type { ComfyFit, ComfyWorkflowEntry } from '../../shared/types'
import { BUILTIN_WORKFLOWS } from '../../shared/builtinWorkflows'
import { isUiWorkflow } from '../../shared/comfyConvert'
import { analyzeWorkflow, ensureApiFormat } from '../providers/comfyui'
import { clearLegacyComfyWorkflow, getSettings, saveComfyWorkflows } from '../settings'
import { ensureDir, newId, resourcePath } from '../util'
import { fitOn, listServers } from './comfyServers'
import { L } from '../../shared/i18n'

const dir = () => ensureDir(path.join(app.getPath('userData'), 'comfy-workflows'))
const fileOf = (id: string) => path.join(dir(), `${id.replace(/[^\w-]/g, '')}.json`)
export const BUILTIN_WORKFLOW = () => resourcePath('comfyui', 'default_workflow_api.json')

export function builtinWorkflowPath(id: string): string | undefined {
  const b = BUILTIN_WORKFLOWS.find((w) => w.id === id)
  return b ? resourcePath('comfyui', ...b.file.split('/')) : undefined
}

export const listWorkflows = (): ComfyWorkflowEntry[] => getSettings().comfyWorkflows

function uniqueName(want: string): string {
  const names = new Set(listWorkflows().map((w) => w.name))
  if (!names.has(want)) return want
  for (let i = 2; ; i++) if (!names.has(`${want} (${i})`)) return `${want} (${i})`
}

/** Arayüz biçimini (ComfyUI → Save) açık ilk sunucunun düğüm şemasıyla API biçimine çevirir */
async function toApiText(raw: string): Promise<string> {
  const text = raw.replace(/^\uFEFF/, '')
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return text
  }
  if (!isUiWorkflow(parsed)) return text
  const errors: string[] = []
  for (const s of listServers().filter((x) => x.enabled)) {
    try {
      return JSON.stringify(JSON.parse(await ensureApiFormat(text, s.url, s.token)), null, 1)
    } catch (e) {
      const msg = (e as Error).message
      // Eksik custom node gibi workflow'a ait hatalar diğer sunucuda da aynıdır: hemen bildir
      if (/Sunucuda olmayan düğüm|Save\) düğümü yok/.test(msg)) throw new Error(`${msg} (${s.name})`, { cause: e })
      errors.push(`${s.name}: ${msg.slice(0, 80)}`)
    }
  }
  throw new Error(
    L(
      'Bu dosya ComfyUI’ın arayüz biçiminde. Çevirmek için açık bir ComfyUI sunucusu gerekiyor (Ayarlar → Yerel araçlar → ComfyUI) ya da ComfyUI’da Workflow → Export (API) ile kaydedin.',
      'This file is in ComfyUI’s UI format. Converting it needs a running ComfyUI server (Settings → Local tools → ComfyUI), or save it in ComfyUI with Workflow → Export (API).',
      '这是 ComfyUI 的界面格式文件。请在“设置 → 本地工具 → ComfyUI”中连接正在运行的服务器以转换文件，或在 ComfyUI 中使用 Workflow → Export (API) 保存。'
    ) + (errors.length ? ` (${errors.join('; ')})` : '')
  )
}

/** Dosyadan ya da yapıştırılan JSON'dan ekler. Arayüz biçimi açık bir sunucuyla API biçimine çevrilir. */
export async function importWorkflow(o: { file?: string; json?: string; name?: string }): Promise<ComfyWorkflowEntry> {
  const raw = o.json ?? (o.file ? fs.readFileSync(o.file, 'utf8') : '')
  if (!raw.trim()) throw new Error(L('Workflow boş', 'The workflow is empty', '工作流为空'))
  const text = await toApiText(raw)
  const sum = analyzeWorkflow(text)
  const fallback = o.file
    ? path
        .basename(o.file)
        .replace(/\.json$/i, '')
        .replace(/[_-]+/g, ' ')
    : `Workflow ${listWorkflows().length + 1}`
  const entry: ComfyWorkflowEntry = {
    id: newId('wf'),
    name: uniqueName((o.name ?? '').trim() || fallback),
    ...sum,
    serverId: '',
    addedAt: Date.now(),
    source: o.file
  }
  fs.writeFileSync(fileOf(entry.id), text)
  saveComfyWorkflows([...listWorkflows(), entry])
  return entry
}

export function updateWorkflow(id: string, patch: { name?: string; serverId?: string }): ComfyWorkflowEntry {
  const list = listWorkflows()
  const w = list.find((x) => x.id === id)
  if (!w) throw new Error(L('Workflow bulunamadı', 'Workflow not found', '找不到工作流'))
  const next = { ...w, ...(patch.name?.trim() ? { name: patch.name.trim() } : {}), ...(patch.serverId !== undefined ? { serverId: patch.serverId } : {}) }
  saveComfyWorkflows(list.map((x) => (x.id === id ? next : x)))
  return next
}

/** Dosyayı yeniden okuyup özetini tazeler (kullanıcı ComfyUI'da yeniden dışa aktarıp yerine koyduysa) */
export async function replaceWorkflow(id: string, o: { file?: string; json?: string }): Promise<ComfyWorkflowEntry> {
  const list = listWorkflows()
  const w = list.find((x) => x.id === id)
  if (!w) throw new Error(L('Workflow bulunamadı', 'Workflow not found', '找不到工作流'))
  const text = await toApiText(o.json ?? (o.file ? fs.readFileSync(o.file, 'utf8') : ''))
  const next = { ...w, ...analyzeWorkflow(text), source: o.file ?? w.source }
  fs.writeFileSync(fileOf(id), text)
  saveComfyWorkflows(list.map((x) => (x.id === id ? next : x)))
  return next
}

export function removeWorkflow(id: string): void {
  saveComfyWorkflows(listWorkflows().filter((x) => x.id !== id))
  fs.rmSync(fileOf(id), { force: true })
}

export function duplicateWorkflow(id: string): ComfyWorkflowEntry {
  const w = listWorkflows().find((x) => x.id === id)
  if (!w) throw new Error(L('Workflow bulunamadı', 'Workflow not found', '找不到工作流'))
  const copy = { ...w, id: newId('wf'), name: uniqueName(`${w.name} kopya`), addedAt: Date.now() }
  fs.copyFileSync(fileOf(id), fileOf(copy.id))
  saveComfyWorkflows([...listWorkflows(), copy])
  return copy
}

export function setDefaultWorkflow(id: string): void {
  if (id && !listWorkflows().some((w) => w.id === id)) throw new Error(L('Workflow bulunamadı', 'Workflow not found', '找不到工作流'))
  saveComfyWorkflows(listWorkflows(), id)
}

export function workflowText(id: string): string {
  return fs.readFileSync(id ? fileOf(id) : BUILTIN_WORKFLOW(), 'utf8')
}

export function workflowFilePath(id: string): string {
  return id ? fileOf(id) : BUILTIN_WORKFLOW()
}

/**
 * Düğümdeki "workflow" değerinden dosya: kitaplık kimliği, eski sürümlerden kalan dosya yolu ya da boş (= varsayılan).
 * Boşsa Ayarlar'daki varsayılan, o da yoksa yerleşik SDXL şablonu.
 */
export function resolveWorkflow(param: string): { path: string; name: string; serverId: string } {
  const v = param.trim().replace(/^"|"$/g, '')
  const lib = listWorkflows()
  const pick = (w: ComfyWorkflowEntry) => ({ path: fileOf(w.id), name: w.name, serverId: w.serverId })
  if (v) {
    const w = lib.find((x) => x.id === v)
    if (w) return pick(w)
    const builtin = builtinWorkflowPath(v)
    if (builtin) return { path: builtin, name: BUILTIN_WORKFLOWS.find((x) => x.id === v)!.name, serverId: '' }
    if (fs.existsSync(v)) return { path: v, name: path.basename(v), serverId: '' }
    throw new Error(
      L(
        `ComfyUI workflow bulunamadı: ${v}. Düğümde kitaplıktan bir workflow seçin.`,
        `ComfyUI workflow not found: ${v}. Pick a workflow from the library on the node.`,
        `未找到 ComfyUI 工作流：${v}。请在节点上从库中选择一个工作流。`
      )
    )
  }
  const s = getSettings()
  const d = lib.find((x) => x.id === s.comfyDefaultWorkflow)
  if (d) return pick(d)
  if (s.comfyWorkflow && fs.existsSync(s.comfyWorkflow)) return { path: s.comfyWorkflow, name: path.basename(s.comfyWorkflow), serverId: '' }
  return { path: BUILTIN_WORKFLOW(), name: L('Yerleşik SDXL', 'Built-in SDXL', '内置 SDXL'), serverId: '' }
}

/** Her sunucuda: açık mı, eksik düğüm/model var mı (Ayarlar'daki "Sunucularda denetle") */
export async function fitWorkflow(id: string): Promise<ComfyFit[]> {
  const text = workflowText(id)
  return Promise.all(listServers().map((s) => fitOn(s, text, true)))
}

/** Eski sürümlerin "varsayılan workflow" dosya yolu kitaplığa bir kez taşınır */
export async function migrateLegacyWorkflow(): Promise<void> {
  const s = getSettings()
  if (!s.comfyWorkflow) return
  try {
    if (fs.existsSync(s.comfyWorkflow)) {
      const w = await importWorkflow({ file: s.comfyWorkflow })
      setDefaultWorkflow(w.id)
    }
    clearLegacyComfyWorkflow()
  } catch (e) {
    // Bozuk ya da arayüz formatında: yolu bırak, kullanıcı Ayarlar'da görüp düzeltsin
    console.error('[comfy] eski varsayılan workflow taşınamadı:', (e as Error).message)
  }
}
