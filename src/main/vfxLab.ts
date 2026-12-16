// SPDX-License-Identifier: AGPL-3.0-only
// VFX Laboratuvarı çıktısı: flipbook atlasını vfx/<ad>/T_<ad>_Flipbook.png olarak yazar (aynı ad yeniden yazılır) ve
// istenirse açık Unreal editörüne aktarır: doku → flipbook malzeme örneği → Niagara sistemi (emitter ve sprite malzemesi).
import fs from 'node:fs'
import path from 'node:path'
import { safeName } from '../shared/templates'
import { VFX_BEHAVIORS, VFX_GRIDS, type VfxSaved, type VfxUeResult } from '../shared/vfxLab'
import type { FlipbookMeta, Project } from '../shared/types'
import { L } from '../shared/i18n'
import { isInside } from './security'
import { importScript, projectManifest } from './integrations/ueImport'
import { runInUe, saveDirtyIn } from './integrations/ue'
import { buildNiagara } from './engine/ueNiagara'
import { NIAGARA_TEMPLATE } from '../shared/vfx'

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** Unreal asset adına uygun ASCII ad: "Büyü pırıltısı" → BuyuPiriltisi */
export const vfxBase = (name: string): string => safeName(String(name ?? '')) || 'Effect'

/** Gelen meta sınırlı değerlere indirgenir; tanınmayan ızgara reddedilir */
export function checkMeta(v: unknown): FlipbookMeta {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const grid = VFX_GRIDS.find(([c, rw]) => c === r.cols && rw === r.rows)
  if (!grid) throw new Error(L('Geçersiz flipbook ızgarası', 'Invalid flipbook grid', '无效的 Flipbook 网格'))
  return {
    cols: grid[0],
    rows: grid[1],
    frames: grid[0] * grid[1],
    blend: r.blend === 'translucent' ? 'translucent' : 'additive',
    behavior: VFX_BEHAVIORS.includes(r.behavior as FlipbookMeta['behavior']) ? (r.behavior as FlipbookMeta['behavior']) : 'burst',
    loop: r.loop === true,
    loops: 1
  }
}

export function saveVfx(dir: string, name: string, png: Uint8Array, meta: unknown): VfxSaved {
  const m = checkMeta(meta)
  if (!(png instanceof Uint8Array) || png.byteLength < 64 || png.byteLength > 96 * 1024 * 1024 || PNG.some((b, i) => png[i] !== b)) throw new Error(L('PNG değil', 'Not a PNG file', '不是 PNG 文件'))
  const base = vfxBase(name)
  const folder = path.join(dir, 'vfx', base)
  fs.mkdirSync(folder, { recursive: true })
  const file = path.join(folder, `T_${base}_Flipbook.png`)
  const tmp = `${file}.forge-tmp`
  fs.writeFileSync(tmp, png)
  fs.renameSync(tmp, file)
  // Başka bir motor ya da araç için ızgara bilgisi (Unity / Godot flipbook ayarı)
  fs.writeFileSync(path.join(folder, `${base}_flipbook.json`), JSON.stringify({ texture: path.basename(file), ...m }, null, 2) + '\n')
  return { folder, file, base }
}

/** vfx/ altındaki bir atlası açık Unreal editörüne aktarır */
export async function sendVfxToUe(dir: string, project: Project, file: string, meta: unknown): Promise<VfxUeResult> {
  const m = checkMeta(meta)
  const abs = path.resolve(String(file ?? ''))
  if (!isInside(path.join(dir, 'vfx'), abs) || !/_Flipbook\.png$/i.test(abs) || !fs.existsSync(abs))
    throw new Error(L('Önce flipbook PNG’sini yazın', 'Write the flipbook PNG first', '请先写入 Flipbook PNG'))
  const base = path
    .basename(abs)
    .replace(/^T_/, '')
    .replace(/_Flipbook\.png$/i, '')
  const t = project.bible.technical
  const root = (t.ueContentRoot || '/Game/AssetForge').replace(/\/$/, '')
  const dest = `${root}/VFX`
  const tex = `${t.naming.texture}${base}_Flipbook`
  const mi = `${t.naming.materialInstance}${base}`
  const ns = `NS_${base}`
  const item = { type: 'flipbook', file: abs, name: tex, dest, material: mi, niagara: ns, ...m }
  const script = importScript(projectManifest(project, [item], 'vfx'))
  const r = await runInUe(script)
  if (!r.success)
    throw new Error(
      L(`Unreal içe aktarma hatası: ${r.result || r.output.slice(-400)}`, `Unreal import error: ${r.result || r.output.slice(-400)}`, `Unreal 导入错误：${r.result || r.output.slice(-400)}`)
    )
  const line = r.output.split('\n').find((l) => l.startsWith('FORGE_RESULT '))
  const res = JSON.parse(line ? line.slice(13) : '[]') as { errors: string[]; notes?: string[]; niagara?: { system: string; created: boolean } }[]
  const notes: string[] = []
  const warnings: string[] = []
  const out: VfxUeResult = { system: `${dest}/${ns}`, material: `${dest}/${mi}`, texture: `${dest}/${tex}`, notes, warnings }
  for (const e of res) {
    for (const n of e.notes ?? []) (n.startsWith('! ') ? warnings : notes).push(n.replace(/^[!·] /, ''))
    warnings.push(...e.errors)
    if (!e.niagara) continue
    if (!e.niagara.created) {
      notes.push(
        L(
          `${ns} zaten vardı; emitter eklenmedi (yeniden kurmak için Unreal’da silin)`,
          `${ns} already existed; no emitter added (delete it in Unreal to rebuild)`,
          `${ns} 已存在；未添加发射器（如需重建，请在 Unreal 中删除它）`
        )
      )
      continue
    }
    try {
      notes.push(...(await buildNiagara({ system: e.niagara.system, material: `${dest}/${mi}.${mi}`, behavior: m.behavior, emitterName: base })))
    } catch (err) {
      const tpl = NIAGARA_TEMPLATE[m.behavior].split('.').pop()
      warnings.push(
        L(
          `Niagara emitter’ı kurulamadı (${(err as Error).message.slice(0, 200)}). Elle: ${ns} → emitter ekle “${tpl}” → Sprite Renderer → Material = ${mi}`,
          `Could not set up the Niagara emitter (${(err as Error).message.slice(0, 200)}). By hand: ${ns} → add emitter “${tpl}” → Sprite Renderer → Material = ${mi}`,
          `无法设置 Niagara 发射器（${(err as Error).message.slice(0, 200)}）。手动操作：${ns} → 添加发射器“${tpl}” → Sprite Renderer → Material = ${mi}`
        )
      )
    }
  }
  try {
    await saveDirtyIn([dest])
  } catch {
    /* editör meşgul: içe aktarma yine de tamam */
  }
  return out
}
