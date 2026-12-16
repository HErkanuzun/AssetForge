// SPDX-License-Identifier: AGPL-3.0-only
// Satış paketi oluşturma: kaynak dosyalar, önizleme render'ları ve dönen tabla videosu, açık Unreal projesinden
// paketlerin kopyası (yalnızca okuma), alıcı belgeleri, satıcı kontrol listesi ve ZIP'ler.
import fs from 'node:fs'
import path from 'node:path'
import type { PlanInfo } from '../../shared/licenses'
import { packAiDisclosure, packContentsCsv, packFolderName, packReadme, packSellerNotes, planPack, type PackOptions, type PackResult, type PackUeInfo } from '../../shared/pack'
import type { Job, Project } from '../../shared/types'
import { runBlenderScript } from '../integrations/blender'
import { runInUe } from '../integrations/ue'
import { getSettings } from '../settings'
import { resourcePath } from '../util'
import { listFiles, writeZip } from './zip'
import { L } from '../../shared/i18n'

interface UePackResult {
  packages: string[]
  files: { package: string; file: string; rel: string }[]
  errors: string[]
  missing: string[]
  external: string[]
  dirty: string[]
  /** ör. 5.8.4-12345+++UE5+Release-5.8 */
  engine: string
}

export async function resolveUe(project: Project, bases: string[], includeData: boolean): Promise<UePackResult> {
  const root = project.bible.technical.ueContentRoot.replace(/\/$/, '')
  const pk = { forge_root: root, bases, folders: includeData ? [`${root}/Data`, `${root}/Gameplay`] : [] }
  const b64 = Buffer.from(JSON.stringify(pk), 'utf8').toString('base64')
  const script = `import base64, json\nPK = json.loads(base64.b64decode("${b64}").decode("utf-8"))\n` + fs.readFileSync(resourcePath('python', 'ue_pack.py'), 'utf8')
  const r = await runInUe(script, 5 * 60 * 1000)
  const line = r.output.split('\n').find((l) => l.startsWith('FORGE_RESULT '))
  if (!line) throw new Error(r.result || r.output.slice(-400) || L('Unreal betiği çalışmadı', 'The Unreal script did not run', 'Unreal 脚本未运行'))
  return JSON.parse(line.slice(13)) as UePackResult
}

export async function buildPack(project: Project, projectDir: string, jobs: Job[], plans: PlanInfo, o: PackOptions, log: (m: string) => void = () => undefined): Promise<PackResult> {
  const plan = planPack(project, jobs, plans, o.assetIds)
  if (!plan.items.length) throw new Error(`Pakete girecek asset yok${plan.skipped.length ? `: ${plan.skipped.map((s) => `${s.name} (${s.reason})`).join(', ')}` : ''}`)
  const folder = packFolderName(o.name)
  const out = path.join(projectDir, 'release', 'packs', folder)
  // Paket klasörü her seferinde baştan kurulur (yalnızca AssetForge'un yazdığı klasör)
  fs.rmSync(out, { recursive: true, force: true })
  fs.mkdirSync(out, { recursive: true })
  const warnings: string[] = []
  const res: PackResult = { dir: out, zips: [], assets: plan.items.length, sourceFiles: 0, ueFiles: 0, previews: 0, skipped: plan.skipped, warnings }

  // 1) Motordan bağımsız dosyalar
  for (const it of plan.items) {
    const dest = path.join(out, 'Source', it.category, it.base)
    for (const f of it.files) {
      if (!fs.existsSync(f.src)) {
        warnings.push(L(`${it.asset.name}: dosya bulunamadı — ${f.src}`, `${it.asset.name}: file not found — ${f.src}`, `${it.asset.name}：找不到文件 — ${f.src}`))
        continue
      }
      fs.mkdirSync(dest, { recursive: true })
      fs.copyFileSync(f.src, path.join(dest, f.name))
      res.sourceFiles++
    }
  }
  log(`Kaynak dosyalar: ${res.sourceFiles}`)

  // 2) Önizlemeler (mağaza sayfası için; alıcı ZIP'ine girmez)
  if (o.previews || o.turntable) {
    const prev = path.join(out, 'Previews')
    fs.mkdirSync(prev, { recursive: true })
    const blenderPath = getSettings().blenderPath
    for (const it of plan.items) {
      try {
        if (it.previewModel && fs.existsSync(it.previewModel)) {
          const render = async (file: string, extra: string[]) => {
            await runBlenderScript({
              blenderPath,
              script: 'blender_icon.py',
              args: ['--in', it.previewModel!, '--out', file, ...extra],
              stats: path.join(prev, '.render.json'),
              what: L('Önizleme render edilemedi', 'Could not render the preview', '无法渲染预览'),
              log,
              timeoutMs: 20 * 60 * 1000
            })
            res.previews++
          }
          if (o.previews) await render(path.join(prev, `${it.base}.png`), ['--size', '1600'])
          if (o.turntable) await render(path.join(prev, `${it.base}_turntable.mp4`), ['--size', '1080', '--turntable', '120'])
        } else if (o.previews && it.previewImage && fs.existsSync(it.previewImage)) {
          fs.copyFileSync(it.previewImage, path.join(prev, `${it.base}${path.extname(it.previewImage)}`))
          res.previews++
        }
      } catch (e) {
        warnings.push(
          L(`${it.asset.name}: önizleme yapılamadı — ${(e as Error).message}`, `${it.asset.name}: preview failed — ${(e as Error).message}`, `${it.asset.name}：预览失败 — ${(e as Error).message}`)
        )
      }
    }
    fs.rmSync(path.join(prev, '.render.json'), { force: true })
    log(L(`Önizleme: ${res.previews}`, `Previews: ${res.previews}`, `预览：${res.previews}`))
  }

  // 3) Unreal içeriği: açık projeden paket dosyalarının kopyası
  let ue: PackUeInfo | undefined
  if (o.unreal) {
    try {
      const r = await resolveUe(
        project,
        plan.items.map((i) => i.base),
        o.includeData
      )
      if (r.errors.length) warnings.push(...r.errors.map((e) => `Unreal: ${e}`))
      if (r.missing.length)
        warnings.push(
          L(
            `Unreal’da bulunamadı (önce Unreal’a aktarın): ${r.missing.join(', ')}`,
            `Not found in Unreal (import into Unreal first): ${r.missing.join(', ')}`,
            `在 Unreal 中未找到（请先导入 Unreal）：${r.missing.join(', ')}`
          )
        )
      if (r.dirty.length)
        warnings.push(
          L(
            `Unreal’da kaydedilmemiş değişiklik var; diskteki sürüm kopyalandı: ${r.dirty.join(', ')}`,
            `Unreal has unsaved changes; the version on disk was copied: ${r.dirty.join(', ')}`,
            `Unreal 中有未保存的更改；已复制磁盘上的版本：${r.dirty.join(', ')}`
          )
        )
      if (r.external.length)
        warnings.push(
          L(
            `Paket dışı ${r.external.length} bağımlılık kopyalanmadı (alıcı projesinde eksik kalır): ${r.external.slice(0, 8).join(', ')}${r.external.length > 8 ? ' …' : ''}`,
            `${r.external.length} dependencies outside the pack were not copied (they will be missing in the buyer’s project): ${r.external.slice(0, 8).join(', ')}${r.external.length > 8 ? ' …' : ''}`,
            `${r.external.length} 个包外依赖未复制（买方的项目会缺失）：${r.external.slice(0, 8).join(', ')}${r.external.length > 8 ? ' …' : ''}`
          )
        )
      if (r.files.length) {
        const proj = path.join(out, 'Unreal', folder)
        for (const f of r.files) {
          const dest = path.join(proj, 'Content', ...f.rel.split('/'))
          fs.mkdirSync(path.dirname(dest), { recursive: true })
          fs.copyFileSync(f.file, dest)
          res.ueFiles++
        }
        const engine = (r.engine.match(/^\d+\.\d+/) ?? ['5.4'])[0]
        fs.writeFileSync(path.join(proj, `${folder}.uproject`), JSON.stringify({ FileVersion: 3, EngineAssociation: engine, Category: '', Description: o.name, Plugins: [] }, null, 2) + '\n')
        const rootFolder = project.bible.technical.ueContentRoot.replace(/^\/Game\/?/, '').replace(/\/$/, '')
        ue = { engine, folder: rootFolder, files: res.ueFiles }
      }
      log(L(`Unreal dosyaları: ${res.ueFiles}`, `Unreal files: ${res.ueFiles}`, `Unreal 文件：${res.ueFiles}`))
    } catch (e) {
      warnings.push(
        L(
          `Unreal içeriği alınamadı (Unreal Editor açık mı?): ${(e as Error).message}`,
          `Could not get the Unreal content (is the Unreal Editor open?): ${(e as Error).message}`,
          `无法获取 Unreal 内容（Unreal 编辑器是否已打开？）：${(e as Error).message}`
        )
      )
    }
  }

  // 4) Belgeler
  fs.writeFileSync(path.join(out, 'README.md'), packReadme(project, o, plan.items, ue))
  fs.writeFileSync(path.join(out, 'AI_DISCLOSURE.md'), packAiDisclosure(plan.items))
  fs.writeFileSync(path.join(out, 'CONTENTS.csv'), packContentsCsv(plan.items))

  // 5) ZIP'ler: alıcı indirmeleri (önizlemeler ve satıcı notu girmez)
  if (o.zip) {
    const docs = ['README.md', 'AI_DISCLOSURE.md', 'CONTENTS.csv'].map((n) => ({ file: path.join(out, n), name: n }))
    const src = listFiles(path.join(out, 'Source'), 'Source')
    if (src.length) {
      const z = path.join(out, `${folder}_Source.zip`)
      writeZip(z, [...docs, ...src])
      res.zips.push(z)
    }
    const un = listFiles(path.join(out, 'Unreal', folder), folder)
    if (un.length) {
      const z = path.join(out, `${folder}_Unreal.zip`)
      writeZip(z, [...docs.map((d) => ({ ...d, name: `${folder}/${d.name}` })), ...un])
      res.zips.push(z)
    }
    log(`ZIP: ${res.zips.length}`)
  }
  fs.writeFileSync(path.join(out, 'SATICI_NOTLARI.md'), packSellerNotes(o, plan, warnings))
  return res
}
