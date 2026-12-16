// SPDX-License-Identifier: AGPL-3.0-only
// Mağaza görselleri: anahtar görsel + başlık / logo → Steam ve itch.io kapsülleri (Blender + numpy).
import fs from 'node:fs'
import path from 'node:path'
import { IOS_APPICON_CONTENTS, promoReadme, STORE_ASSETS, storeFolders, type PromoOptions, type PromoResult, type StoreId } from '../../shared/promo'
import type { Job, Project } from '../../shared/types'
import { runBlenderScript } from '../integrations/blender'
import { isMobile } from '../../shared/platform'
import { getSettings } from '../settings'
import { L } from '../../shared/i18n'

/** Tanıtım asset'lerinin kategorisi (Türkçe ya da İngilizce arayüzle oluşturulmuş) */
const PROMO_CATS = new Set([L('Tanıtım', 'Promo', '宣传素材'), 'Promo'])

/** Üretilmiş görseller (her asset'in son başarılı işinden), en yeni önce */
export function producedImages(project: Project, jobs: Job[]): { assetId: string; name: string; file: string; category: string }[] {
  const out: { assetId: string; name: string; file: string; category: string; at: number }[] = []
  const seen = new Set<string>()
  for (const j of [...jobs].filter((x) => x.status === 'done').sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))) {
    if (seen.has(j.assetId)) continue
    const asset = project.assets.find((a) => a.id === j.assetId)
    if (!asset) continue
    let file: string | undefined
    for (const st of Object.values(j.nodes)) for (const a of Object.values(st.outputs ?? {})) if (a?.kind === 'image' && a.files[0]) file = a.files[0]
    if (!file || !fs.existsSync(file)) continue
    seen.add(j.assetId)
    out.push({ assetId: asset.id, name: asset.name, file, category: asset.category, at: j.finishedAt ?? 0 })
  }
  // Tanıtım kategorisi önce
  return out.sort((a, b) => Number(PROMO_CATS.has(b.category)) - Number(PROMO_CATS.has(a.category)) || b.at - a.at).map(({ at: _at, ...r }) => r)
}

export async function runPromo(project: Project, projectDir: string, o: PromoOptions, log: (m: string) => void = () => undefined): Promise<PromoResult> {
  if (!o.keyArt || !fs.existsSync(o.keyArt)) throw new Error(L('Anahtar görsel seçilmedi ya da bulunamadı', 'No key art selected or found', '未选择或找不到主视觉图'))
  if (o.logo && !fs.existsSync(o.logo)) throw new Error(L(`Logo bulunamadı: ${o.logo}`, `Logo not found: ${o.logo}`, `找不到 Logo：${o.logo}`))
  if (!o.title.trim() && !o.logo)
    throw new Error(
      L('Oyun adı ya da logo PNG gerekli (kapsüllerde logo zorunlu)', 'A game name or logo PNG is needed (capsules require a logo)', '需要游戏名称或 Logo PNG（商店胶囊图必须提供 Logo）')
    )
  const stores: StoreId[] = o.stores?.length ? o.stores : isMobile(project.bible) ? ['gplay', 'appstore'] : ['steam', 'itch']
  const spec = STORE_ASSETS.filter((a) => stores.includes(a.store))
  const dir = path.join(projectDir, 'release', 'store')
  for (const s of stores) for (const f of storeFolders(s)) fs.rmSync(path.join(dir, f), { recursive: true, force: true })
  fs.mkdirSync(dir, { recursive: true })
  const specFile = path.join(dir, '_spec.json')
  fs.writeFileSync(specFile, JSON.stringify(spec))
  const accent = o.accent || project.bible.palette.find((p) => /^#?[0-9a-f]{6}$/i.test(p.hex))?.hex || '#ffc46b'
  const args = [
    '--key-art',
    o.keyArt,
    '--spec',
    specFile,
    '--out-dir',
    dir,
    '--title',
    o.title.trim(),
    '--accent',
    accent.startsWith('#') ? accent : `#${accent}`,
    '--focus',
    o.focus?.trim() || 'auto'
  ]
  if (o.subtitle?.trim()) args.push('--subtitle', o.subtitle.trim())
  if (o.logo) args.push('--logo', o.logo)
  if (o.font) args.push('--font', o.font)
  try {
    const st = await runBlenderScript<{ files: { id: string; file: string; w: number; h: number }[]; focus: [number, number]; key_art: [number, number]; warnings: string[] }>({
      blenderPath: getSettings().blenderPath,
      script: 'blender_promo.py',
      args,
      stats: path.join(dir, '_stats.json'),
      what: L('Mağaza görselleri', 'Store art', '商店素材'),
      log,
      timeoutMs: 10 * 60 * 1000
    })
    const files = st.files.map((f) => {
      const a = STORE_ASSETS.find((x) => x.id === f.id)!
      return { id: f.id, label: a.label, store: a.store, file: f.file, w: f.w, h: f.h }
    })
    const warnings = [...st.warnings]
    for (const f of files) {
      const a = STORE_ASSETS.find((x) => x.id === f.id)!
      if (a.logo !== 'only' && (f.w !== a.w || f.h !== a.h))
        warnings.push(
          L(`${a.label} ${f.w}×${f.h} çıktı, ${a.w}×${a.h} bekleniyordu`, `${a.label} came out ${f.w}×${f.h}, expected ${a.w}×${a.h}`, `${a.label} 实际输出 ${f.w}×${f.h}，预期 ${a.w}×${a.h}`)
        )
    }
    // iOS: Xcode'un okuduğu simge seti tanımı (tek 1024 görsel)
    const ios = files.find((f) => f.id === 'appstore_icon')
    if (ios) fs.writeFileSync(path.join(path.dirname(ios.file), 'Contents.json'), JSON.stringify(IOS_APPICON_CONTENTS, null, 2) + '\n')
    const res: PromoResult = { dir, files, focus: st.focus, keyArt: st.key_art, warnings }
    fs.writeFileSync(path.join(dir, 'STORE_ASSETS.md'), promoReadme(project, res))
    return res
  } finally {
    fs.rmSync(specFile, { force: true })
    fs.rmSync(path.join(dir, '_stats.json'), { force: true })
  }
}
