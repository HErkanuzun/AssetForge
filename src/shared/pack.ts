// SPDX-License-Identifier: AGPL-3.0-only
// Satış paketi (Fab / mağaza): hangi asset'ler girer, hangi dosyalar kopyalanır, alıcıya giden belgeler
// (README, AI beyanı, içerik listesi) ve satıcı kontrol listesi. Dosya işlemleri main/release/pack.ts'te.
import { buildLedger, COMMERCIAL_LABEL, type LedgerEntry, type PlanInfo } from './licenses'
import { assetBaseName, safeName } from './templates'
import type { Artifact, AssetSpec, Job, Project } from './types'
import { L } from './i18n'

export interface PackOptions {
  name: string
  assetIds: string[]
  /** Unreal içeriği (açık Unreal Editor'dan kopyalanır) */
  unreal: boolean
  /** Oyun verisi ve oynanış şablonu klasörleri de girer */
  includeData: boolean
  previews: boolean
  turntable: boolean
  zip: boolean
}

export interface PackResult {
  dir: string
  zips: string[]
  assets: number
  sourceFiles: number
  ueFiles: number
  previews: number
  skipped: { name: string; reason: string }[]
  warnings: string[]
}

export interface PackFile {
  src: string
  /** Source/<Kategori>/<Taban>/ içindeki ad */
  name: string
}

export interface PackItem {
  asset: AssetSpec
  base: string
  category: string
  ledger: LedgerEntry
  files: PackFile[]
  /** Önizleme kaynağı: model (render edilir) ya da hazır görsel */
  previewModel?: string
  previewImage?: string
  tris?: number
}

export interface PackPlan {
  items: PackItem[]
  skipped: { name: string; reason: string }[]
  warnings: string[]
}

export const packFolderName = (name: string) => safeName(name).replace(/^_+|_+$/g, '') || 'AssetPack'

/** Bir işin son çıktılarından pakete girecek dosyalar (her türün son artifact'ı: işlenmiş son hâli) */
export function packFilesOfJob(job: Job): Omit<PackItem, 'asset' | 'base' | 'category' | 'ledger'> {
  const last = new Map<Artifact['kind'], Artifact>()
  for (const st of Object.values(job.nodes)) {
    if (st.status !== 'done') continue
    for (const a of Object.values(st.outputs ?? {})) if (a) last.set(a.kind, a)
  }
  const srcs: string[] = []
  let previewModel: string | undefined
  let previewImage: string | undefined
  let tris: number | undefined
  const m = last.get('model')
  if (m?.kind === 'model') {
    srcs.push(m.file, ...(m.glb ? [m.glb] : []), ...Object.values(m.textures ?? {}), ...Object.values(m.animations ?? {}), ...(m.parts ?? []).map((p) => p.file))
    previewModel = m.glb ?? m.file
    tris = m.stats?.tris
  }
  const img = last.get('image')
  if (img?.kind === 'image') {
    srcs.push(...img.files, ...Object.values(img.maps ?? {}))
    previewImage = img.files[0]
  }
  for (const k of ['audio', 'musicset', 'audioset', 'animation'] as const) {
    const a = last.get(k)
    if (a?.kind === 'audio') srcs.push(...a.files)
    else if (a?.kind === 'musicset') srcs.push(...a.states.map((s) => s.file))
    else if (a?.kind === 'audioset') srcs.push(...a.layers.map((l) => l.file))
    else if (a?.kind === 'animation') srcs.push(a.fbx)
  }
  const seen = new Set<string>()
  const files: PackFile[] = []
  for (const src of srcs) {
    if (!src || seen.has(src)) continue
    seen.add(src)
    const base = src.replace(/\\/g, '/').split('/').pop() ?? src
    let name = base
    for (let i = 2; files.some((f) => f.name.toLowerCase() === name.toLowerCase()); i++) name = base.replace(/(\.[^.]*)?$/, `_${i}$1`)
    files.push({ src, name })
  }
  return { files, previewModel, previewImage, tris }
}

/** Paket planı: üretilmemiş ve ticari kullanılamayan asset'ler dışarıda kalır, koşullu / bilinmeyenler uyarı olur */
export function planPack(project: Project, jobs: Job[], plans: PlanInfo, assetIds: string[]): PackPlan {
  const ledger = new Map(buildLedger(project, jobs, plans).map((e) => [e.assetId, e]))
  const byId = new Map(jobs.map((j) => [j.id, j]))
  const plan: PackPlan = { items: [], skipped: [], warnings: [] }
  for (const id of assetIds) {
    const asset = project.assets.find((a) => a.id === id)
    const le = ledger.get(id)
    if (!asset || !le) continue
    if (!le.produced || !le.jobId) {
      const reason = le.produced
        ? L('iş kaydı yok, dosyaları bilinmiyor', 'no job record, so its files are unknown', '没有任务记录，无法确定其文件')
        : L('henüz üretilmedi', 'not generated yet', '尚未生成')
      plan.skipped.push({ name: asset.name, reason })
      continue
    }
    if (le.commercial === 'no') {
      plan.skipped.push({ name: asset.name, reason: L(`ticari kullanılamaz (${le.notes.join('; ')})`, `not for commercial use (${le.notes.join('; ')})`, `不可商用（${le.notes.join('; ')}）`) })
      continue
    }
    if (le.commercial !== 'yes') plan.warnings.push(`${asset.name}: ${COMMERCIAL_LABEL[le.commercial]} — ${le.notes.join('; ') || L('lisansı kontrol edin', 'check the license', '请检查许可证')}`)
    const f = packFilesOfJob(byId.get(le.jobId)!)
    if (!f.files.length)
      plan.warnings.push(L(`${asset.name}: işin çıktısında pakete girecek dosya yok`, `${asset.name}: the job output has no files to put in the pack`, `${asset.name}：任务输出中没有可打包的文件`))
    plan.items.push({ asset, base: assetBaseName(asset), category: safeName(asset.category || 'Misc'), ledger: le, ...f })
  }
  return plan
}

const KIND_EN: Record<string, string> = {
  model: '3D model',
  weapon: 'Weapon',
  vehicle: 'Vehicle',
  character: 'Character',
  creature: 'Creature',
  texture: 'Texture',
  image: 'Image',
  icon: 'Icon',
  ui: 'UI',
  sprite: 'Sprite',
  tileset: 'Tileset',
  sfx: 'Sound effect',
  music: 'Music',
  vfx: 'VFX',
  animation: 'Animation'
}

const ATTRIBUTION: Record<string, string> = {
  'meshy-free': 'Some 3D models were generated with Meshy (https://www.meshy.ai) and are licensed under CC BY 4.0.'
}

export interface PackUeInfo {
  engine: string
  folder: string
  files: number
}

/** Alıcıya giden README (İngilizce) */
export function packReadme(project: Project, o: PackOptions, items: PackItem[], ue?: PackUeInfo): string {
  const kinds = [...new Set(items.map((i) => KIND_EN[i.asset.kind] ?? i.asset.kind))]
  const ai = items.filter((i) => i.ledger.ai)
  const attributions = [...new Set(items.flatMap((i) => i.ledger.steps.map((s) => ATTRIBUTION[s.license.id]).filter(Boolean)))]
  const lines = [
    `# ${o.name}`,
    '',
    `${items.length} game-ready assets (${kinds.join(', ')}) from the ${project.name} project.`,
    '',
    '## Contents',
    '',
    '| Asset | Type | Triangles | Files |',
    '|---|---|---|---|',
    ...items.map((i) => `| ${i.asset.name} | ${KIND_EN[i.asset.kind] ?? i.asset.kind} | ${i.tris ? i.tris.toLocaleString('en-US') : '—'} | ${i.files.map((f) => f.name).join(', ') || '—'} |`),
    '',
    '## Folders',
    '',
    '- `Source/<Category>/<Asset>/`: engine-independent files (FBX / GLB models, PNG textures, WAV / OGG audio).'
  ]
  if (ue) {
    lines.push(
      `- \`Unreal/${packFolderName(o.name)}/\`: Unreal Engine ${ue.engine} project with ${ue.files} asset files under \`Content/${ue.folder}/\`. Open the .uproject, or copy the \`Content/${ue.folder.split('/')[0]}\` folder into your project's Content folder.`
    )
  }
  lines.push('', '## AI-generated content', '')
  if (ai.length) {
    lines.push(
      `${ai.length} of ${items.length} assets were created with generative AI tools and then cleaned up, optimised and checked by hand. See AI_DISCLOSURE.md for the tool and model behind each asset.`
    )
  } else lines.push('No generative AI tools were used for the content of this pack.')
  if (attributions.length) lines.push('', '## Attributions', '', ...attributions.map((a) => `- ${a}`))
  return lines.join('\n') + '\n'
}

/** Asset başına araç / model / lisans listesi (İngilizce) */
export function packAiDisclosure(items: PackItem[]): string {
  const lines = ['# AI disclosure', '', '| Asset | AI tools / models | License |', '|---|---|---|']
  for (const i of items) {
    const ai = i.ledger.steps.filter((s) => s.ai)
    const tools = [...new Set(ai.map((s) => (s.model ? `${s.service} / ${s.model}` : s.service)))]
    const lic = [...new Set(ai.map((s) => s.license.name))]
    lines.push(`| ${i.asset.name} | ${tools.join(', ') || 'none'} | ${lic.join(', ') || '—'} |`)
  }
  return lines.join('\n') + '\n'
}

const csvq = (v: unknown) => {
  const s = String(v ?? '')
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function packContentsCsv(items: PackItem[]): string {
  const rows = [['AssetId', 'Asset', 'Kind', 'Category', 'Triangles', 'Files', 'AI', 'Commercial']]
  for (const i of items) rows.push([i.asset.id, i.asset.name, i.asset.kind, i.category, String(i.tris ?? ''), i.files.map((f) => f.name).join('; '), i.ledger.ai ? 'yes' : 'no', i.ledger.commercial])
  return rows.map((r) => r.map(csvq).join(',')).join('\n') + '\n'
}

/** Satıcı kontrol listesi (Türkçe) */
export function packSellerNotes(o: PackOptions, plan: PackPlan, extra: string[]): string {
  const ai = plan.items.some((i) => i.ledger.ai)
  const lines = [
    `# ${o.name}: satış öncesi kontrol listesi`,
    '',
    `Pakette ${plan.items.length} asset var.${plan.skipped.length ? ` Dışarıda kalan: ${plan.skipped.length}.` : ''}`,
    '',
    L(
      '- [ ] Önizleme görsellerini ve videoyu mağaza sayfasına yükleyin (Previews/). Mağazanın güncel görsel ölçülerini kontrol edin.',
      '- [ ] Upload the preview images and video to the store page (Previews/). Check the store’s current image sizes.',
      '- [ ] 将预览图和视频上传到商店页面（Previews/）。请检查商店当前的图片尺寸。'
    ),
    L(
      '- [ ] Unreal projesini bir kez açın: eksik referans, kırmızı materyal ya da uyarı olmadığını görün.',
      '- [ ] Open the Unreal project once: check there are no missing references, red materials or warnings.',
      '- [ ] 打开一次 Unreal 项目：确认没有缺失引用、红色材质或警告。'
    ),
    ai
      ? '- [ ] Mağazada “yapay zekâ ile üretildi” beyanını işaretleyin; AI_DISCLOSURE.md alıcıya gider.'
      : L('- [ ] Yapay zekâ beyanı gerekmiyor (yapay zekâ kullanılmadı).', '- [ ] No AI disclosure needed (no AI was used).', '- [ ] 无需披露 AI（未使用 AI）。'),
    L(
      '- [ ] Lisans notlarını okuyun; koşullu lisanslarda koşulları sağladığınızdan emin olun.',
      '- [ ] Read the license notes; for conditional licenses make sure you meet the conditions.',
      '- [ ] 阅读许可证说明；如有条件许可证，请确认已满足条件。'
    ),
    ''
  ]
  if (plan.skipped.length) lines.push('## Dışarıda kalan asset’ler', '', ...plan.skipped.map((s) => `- ${s.name}: ${s.reason}`), '')
  const warns = [...plan.warnings, ...extra]
  if (warns.length) lines.push('## Uyarılar', '', ...warns.map((w) => `- ${w}`), '')
  return lines.join('\n')
}
