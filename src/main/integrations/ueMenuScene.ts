// SPDX-License-Identifier: AGPL-3.0-only
// Sahneli menü → Unreal: her menü ekranının çekimi açık seviyede bir CineCameraActor (etiket AF.MenuShot.<widget>,
// AF/MenuScene klasörü, odak uzaklığı ve diyafram çekimin bulanıklığından). İstenirse menü widget'ları yeniden kurulur:
// düğmeler ekranı açarken görüşü o ekranın kamerasına karıştırır (ue_umg.py, umgPlan.shots).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Project } from '../../shared/types'
import { menuCamPlan, menuCenterpiecePlan, normalizeMenuScene, type MenuSceneUeResult } from '../../shared/menuScene'
import { uePaths } from '../../shared/ueLayout'
import { assetBaseName } from '../../shared/templates'
import { umgPlan } from '../../shared/umg'
import { resourcePath } from '../util'
import { runInUe } from './ue'
import { buildUmg } from './ueUmg'
import { L } from '../../shared/i18n'

export function menuScenePlan(project: Project) {
  const scene = normalizeMenuScene(project.menuScene)
  if (!scene || !scene.shots.length)
    throw new Error(L('Sahneli menü henüz kurulmadı: Arayüz Stüdyosu → Sahneli menü', 'The scene menu is not set up yet: UI Studio → Scene menu', '场景菜单尚未配置：界面 → 场景菜单'))
  const plan = umgPlan(project)
  const screens = project.design?.screens ?? []
  const assetOf = (s: { id: string }) => plan.screens.find((x) => x.id === s.id)?.asset ?? 'WBP_AF_Ekran'
  // odaktaki model: asset'in Unreal klasörü (kit parçasıysa kitin altında)
  const a = project.assets.find((x) => x.id === scene.centerpiece)
  const parent = a?.parentId ? project.assets.find((x) => x.id === a.parentId) : null
  const folders = a ? [...new Set([uePaths(project.bible, a, parent).own, uePaths(project.bible, a, parent).flat])] : []
  const n = project.bible.technical.naming
  const names = a ? [`${n.staticMesh}${assetBaseName(a)}`, `${n.skeletalMesh}${assetBaseName(a)}`] : []
  const root = (project.bible.technical.ueContentRoot || '/Game/AssetForge').replace(/\/$/, '')
  return { cams: menuCamPlan(scene, screens, assetOf), set: scene.set, centerpiece: menuCenterpiecePlan(scene, { folders, names, root }) }
}

export async function sendMenuSceneToUe(project: Project, o: { rebuildMenus?: boolean } = {}): Promise<MenuSceneUeResult> {
  const plan = menuScenePlan(project)
  const out = path.join(os.tmpdir(), `af-menuscene-${process.pid}-${Date.now()}.json`)
  const b64 = Buffer.from(JSON.stringify({ ...plan, out: out.replaceAll('\\', '/') }), 'utf8').toString('base64')
  const script = `import base64, json\nMS = json.loads(base64.b64decode("${b64}").decode("utf-8"))\n` + fs.readFileSync(resourcePath('python', 'ue_menuscene.py'), 'utf8')
  let text = ''
  let failure: unknown = null
  try {
    const r = await runInUe(script, 3 * 60 * 1000)
    text =
      r.output
        .split('\n')
        .find((l) => l.startsWith('FORGE_RESULT '))
        ?.slice(13) ?? ''
    if (!text) failure = new Error(r.result || r.output.slice(-400) || L('Unreal betiği çalışmadı', 'The Unreal script did not run', 'Unreal 脚本未运行'))
  } catch (e) {
    failure = e
  }
  try {
    if (!text && fs.existsSync(out)) text = fs.readFileSync(out, 'utf8')
  } finally {
    fs.rmSync(out, { force: true })
  }
  if (!text) throw failure instanceof Error ? failure : new Error(L('Unreal betiği çalışmadı', 'The Unreal script did not run', 'Unreal 脚本未运行'))
  const res = JSON.parse(text) as MenuSceneUeResult
  if (o.rebuildMenus) res.umg = await buildUmg(project, { rebuild: true })
  return res
}
