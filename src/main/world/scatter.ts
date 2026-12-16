// SPDX-License-Identifier: AGPL-3.0-only
// Bölge dağıtımı (main): bölgenin arazisini ve üretilmiş kaya / bitki / dekor modellerini bulur, yükseklik haritası ve
// maskeden noktaları hesaplar, Unreal'da açık seviyeye örneklenmiş mesh olarak koyar.
import fs from 'node:fs'
import { regionScatterLayers, scatterPoints, sizedRule, type HeightField, type ScatterLayerPlan } from '../../shared/scatter'
import { assetBaseName } from '../../shared/templates'
import { uePaths } from '../../shared/ueLayout'
import type { AssetSpec, Job, Project, TerrainMeta } from '../../shared/types'
import { runInUe, saveDirtyIn } from '../integrations/ue'
import { resourcePath } from '../util'
import { readPng } from './png'
import { L } from '../../shared/i18n'

export interface ScatterOptions {
  /** Yoğunluk çarpanı (1 = kural) */
  density?: number
  /** Önceki dağıtımı sil (varsayılan) */
  rebuild?: boolean
  /** Arazi seviyede yoksa koy (varsayılan) */
  placeTerrain?: boolean
  seed?: number
}

export interface ScatterPlan {
  region: string
  label: string
  terrainMesh: string
  terrain: TerrainMeta
  layers: ScatterLayerPlan[]
  skipped: string[]
}

const meshPathOf = (project: Project, a: AssetSpec) => {
  const parent = a.parentId ? project.assets.find((x) => x.id === a.parentId) : null
  return `${uePaths(project.bible, a, parent).flat}/${project.bible.technical.naming.staticMesh}${assetBaseName(a)}`
}

function latestModel(jobs: Job[], assetId: string) {
  const done = jobs.filter((j) => j.assetId === assetId && j.status === 'done').sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))
  for (const j of done) for (const st of Object.values(j.nodes)) for (const out of Object.values(st.outputs ?? {})) if (out?.kind === 'model') return out
  return undefined
}

export function loadHeightField(t: TerrainMeta): HeightField {
  const hm = readPng(t.heightmap)
  if (hm.channels !== 1 || hm.width !== hm.height)
    throw new Error(L('Yükseklik haritası kare ve tek kanallı olmalı', 'The heightmap must be square and single-channel', '高度图必须是正方形且为单通道'))
  const max = hm.bits === 16 ? 65535 : 255
  const h = new Float32Array(hm.data.length)
  for (let i = 0; i < h.length; i++) h[i] = hm.data[i] / max
  let splat: Uint8Array | undefined
  if (t.splat && fs.existsSync(t.splat)) {
    const sp = readPng(t.splat)
    if (sp.channels === 4 && sp.bits === 8 && sp.width === hm.width) splat = sp.data as Uint8Array
  }
  return { res: hm.width, sizeM: t.sizeM, heightM: t.heightM, h, splat, seaLevelM: t.seaLevelM }
}

export function planScatter(project: Project, jobs: Job[], regionId: string, o: ScatterOptions = {}): ScatterPlan {
  const region = project.world?.regions.find((r) => r.id === regionId)
  if (!region) throw new Error(L('Bölge bulunamadı', 'Region not found', '未找到区域'))
  const tAsset = project.assets.find((a) => a.extra?.Evren === `${regionId}:terrain`)
  const tModel = tAsset ? latestModel(jobs, tAsset.id) : undefined
  if (!tAsset || !tModel?.terrain) throw new Error(L('Önce bölgenin arazisini üretin (Arazi hattı)', 'Generate the region’s terrain first (Terrain pipeline)', '请先生成该区域的地形（地形管线）'))
  const field = loadHeightField(tModel.terrain)
  const produced = new Set(project.assets.filter((a) => latestModel(jobs, a.id)).map((a) => a.id))
  const regionAssets = project.assets.filter((a) => a.extra?.Evren?.startsWith(`${regionId}:`) && a.kind === 'model')
  const layers = regionScatterLayers(regionId, project.assets, produced, (a) => meshPathOf(project, a))
  const skipped = regionAssets.filter((a) => !produced.has(a.id) && a.extra?.Evren !== `${regionId}:terrain` && a.role !== 'modular_kit').map((a) => a.name)
  const k = Math.max(0.05, o.density ?? 1)
  const plans: ScatterLayerPlan[] = layers.map((l, i) => {
    const rule = sizedRule(l.rule, l.asset.name)
    const scaled = { ...rule, density: rule.density * k }
    return { assetId: l.asset.id, name: l.asset.name, category: l.asset.category, mesh: l.mesh, rule: scaled, points: scatterPoints(field, scaled, (o.seed ?? 1) * 1000 + i) }
  })
  const label = `AF_Dagitim_${assetBaseName({ id: '', name: region.name })}`
  return { region: regionId, label, terrainMesh: meshPathOf(project, tAsset), terrain: tModel.terrain, layers: plans, skipped }
}

export async function runScatter(project: Project, jobs: Job[], regionId: string, o: ScatterOptions = {}) {
  const plan = planScatter(project, jobs, regionId, o)
  if (!plan.layers.length)
    throw new Error(
      L(
        `Dağıtılacak model yok: bölgenin kaya / bitki / dekor asset’lerini üretip Unreal’a aktarın${plan.skipped.length ? ` (üretilmemiş: ${plan.skipped.join(', ')})` : ''}`,
        `No models to scatter: generate the region’s rock / plant / decor assets and export them to Unreal${plan.skipped.length ? ` (not generated: ${plan.skipped.join(', ')})` : ''}`,
        `没有可散布的模型：请先生成该区域的岩石 / 植物 / 装饰资产并导出到 Unreal${plan.skipped.length ? `（未生成：${plan.skipped.join(', ')}）` : ''}`
      )
    )
  const sc = {
    region: regionId,
    label: plan.label,
    terrain: o.placeTerrain === false ? '' : plan.terrainMesh,
    rebuild: o.rebuild !== false,
    layers: plan.layers.map((l) => ({ mesh: l.mesh, slope_max: l.rule.slopeMax, align: l.rule.align, sink_cm: l.rule.sink * 100, points: l.points }))
  }
  const b64 = Buffer.from(JSON.stringify(sc), 'utf8').toString('base64')
  const script = `import base64, json\nSC = json.loads(base64.b64decode("${b64}").decode("utf-8"))\n` + fs.readFileSync(resourcePath('python', 'ue_scatter.py'), 'utf8')
  const r = await runInUe(script, 10 * 60 * 1000)
  const line = r.output.split('\n').find((l) => l.startsWith('FORGE_RESULT '))
  if (!line) throw new Error(r.result || r.output.slice(-400) || L('Unreal betiği çalışmadı', 'The Unreal script did not run', 'Unreal 脚本未运行'))
  const res = JSON.parse(line.slice(13)) as {
    actor: string
    terrain: string
    layers: { mesh: string; placed: number; rejected: number; missing: boolean }[]
    materials?: string[]
    errors: string[]
    notes: string[]
  }
  // Örneklenmiş mesh kullanım bayrağı materyali kirletir (editör bunu bileşeni çizerken, betikten sonra da yapar);
  // kaydedilmezse paketli oyunda kayalar varsayılan materyalle görünür
  const folders = [...new Set((res.materials ?? []).map((m) => m.slice(0, m.lastIndexOf('/'))))]
  try {
    const saved = await saveDirtyIn(folders)
    if (saved.length)
      res.notes.push(
        L(
          `materyal kaydedildi: ${saved.map((n) => n.split('/').pop()).join(', ')}`,
          `material saved: ${saved.map((n) => n.split('/').pop()).join(', ')}`,
          `已保存材质：${saved.map((n) => n.split('/').pop()).join(', ')}`
        )
      )
  } catch {
    /* editör meşgul: kullanıcı kaydederken materyal de kaydedilir */
  }
  return { ...res, planned: plan.layers.map((l) => ({ name: l.name, points: l.points.length })), skipped: plan.skipped, via: r.via }
}
