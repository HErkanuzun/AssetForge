// SPDX-License-Identifier: AGPL-3.0-only
// Canlı sahneli menü testi (AF_MENU_LIVE=1): geçici ve boş bir UE 5.8 projesinde (Editor Toolset + UMG Toolset açık)
// - sahneli menünün çekimleri açık seviyeye CineCameraActor olarak konur: etiket, konum, dönüş, odak ve diyafram;
// - ikinci gönderim kameraları çoğaltmaz, silinen ekranın kamerası kalkar;
// - odaktaki model: asset'in Unreal klasöründeki mesh hangarın pistine boyu sığdırılarak konur, model kaldırılınca gider;
// - menü widget'ları yeniden kurulur: ekran açan düğmelerin ve HUD'un grafiğinde görüş karışımı (SetViewTargetWithBlend)
//   var, Blueprint'ler derleniyor.
//   AF_MENU_LIVE=1 npx vitest run tests/menuScene.live.test.ts   (AF_MENU_KEEP=1: proje bırakılır)
import fs from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { defaultProject } from '../src/shared/templates'
import { CENTER_SLOTS, menuCamPlan, newMenuScene, sampleMenuScreens, toUeCm } from '../src/shared/menuScene'
import { uePaths } from '../src/shared/ueLayout'
import type { AssetSpec } from '../src/shared/types'
import { umgPlan } from '../src/shared/umg'
import { sendMenuSceneToUe } from '../src/main/integrations/ueMenuScene'
import { closeTempEditor, MIN, openTempEditor, py, type UeSession } from './helpers/ueSession'

const LIVE = process.env.AF_MENU_LIVE === '1'
const ROOT = '/Game/AFMenu'
const project = defaultProject('Sahne')
project.bible.technical.ueContentRoot = ROOT
const screens = sampleMenuScreens()
project.design = { ...(project.design as object), screens } as never
project.menuScene = newMenuScene(screens, 'hangar')

let s: UeSession | undefined

interface Cam {
  label: string
  tags: string[]
  loc: [number, number, number]
  rot: [number, number]
  focal: number
  aperture: number
  focus: number
}

async function cams(): Promise<Cam[]> {
  return py<Cam[]>(`import json, unreal
out = []
for a in unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors():
    tags = [str(t) for t in a.tags]
    if "AF.MenuShot" not in tags:
        continue
    l = a.get_actor_location()
    r = a.get_actor_rotation()
    c = a.get_cine_camera_component()
    out.append({"label": a.get_actor_label(), "tags": tags, "loc": [round(l.x), round(l.y), round(l.z)], "rot": [round(r.pitch, 1), round(r.yaw, 1)],
        "focal": round(c.get_editor_property("current_focal_length"), 1), "aperture": round(c.get_editor_property("current_aperture"), 1),
        "focus": round(c.get_editor_property("focus_settings").get_editor_property("manual_focus_distance"))})
print("OUT " + json.dumps(out))`)
}

describe.skipIf(!LIVE)('Sahneli menü → Unreal (canlı)', () => {
  beforeAll(async () => {
    s = await openTempEditor('AFMenuTest', { prefix: 'AFMenu-', plugins: ['EditorToolset', 'UMGToolSet'] })
    await py(`import json, unreal
les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
les.new_level("/Game/Maps/L_AFMenu", False)
eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
eas.spawn_actor_from_class(unreal.DirectionalLight, unreal.Vector(0, 0, 500), unreal.Rotator(0, -40, 30))
eas.spawn_actor_from_class(unreal.SkyLight, unreal.Vector(0, 0, 300), unreal.Rotator(0, 0, 0))
print("OUT " + json.dumps(True))`)
  }, 30 * MIN)

  afterAll(async () => {
    if (s && process.env.AF_MENU_KEEP === '1') await py('import unreal\nunreal.get_editor_subsystem(unreal.LevelEditorSubsystem).save_current_level()\nprint("OUT 1")').catch(() => undefined)
    await closeTempEditor(s, process.env.AF_MENU_KEEP === '1')
  }, 5 * MIN)

  it(
    'çekimler etiketli sinema kameraları olur',
    async () => {
      const r = await sendMenuSceneToUe(project)
      console.log('[menü kameraları]', JSON.stringify(r))
      expect(r.errors).toEqual([])
      expect(r.created).toBe(5)
      const got = await cams()
      expect(got).toHaveLength(5)
      const plan = umgPlan(project)
      const want = menuCamPlan(project.menuScene!, screens, (x) => plan.screens.find((p) => p.id === x.id)!.asset)
      for (const w of want) {
        const c = got.find((g) => g.tags.includes(w.tag))!
        expect(c, w.tag).toBeTruthy()
        expect(c.label).toBe(w.label)
        for (let i = 0; i < 3; i++) expect(Math.abs(c.loc[i] - w.loc[i])).toBeLessThanOrEqual(1)
        expect(Math.abs(c.rot[0] - w.rot.pitch)).toBeLessThan(0.2)
        const dy = Math.abs(((c.rot[1] - w.rot.yaw + 540) % 360) - 180)
        expect(dy).toBeLessThan(0.2)
        expect(c.focal).toBeCloseTo(w.focal, 0)
        expect(c.aperture).toBeCloseTo(w.aperture, 0)
        expect(Math.abs(c.focus - w.focus)).toBeLessThanOrEqual(1)
      }
    },
    5 * MIN
  )

  it(
    'ikinci gönderim günceller; silinen ekranın kamerası kalkar',
    async () => {
      const shots = project.menuScene!.shots
      project.menuScene = { ...project.menuScene!, shots: shots.map((x, i) => (i === 0 ? { ...x, pos: [x.pos[0] + 1, x.pos[1], x.pos[2]] as [number, number, number] } : x)).slice(0, 4) }
      const r = await sendMenuSceneToUe(project)
      expect(r).toMatchObject({ created: 0, updated: 4, removed: 1, errors: [] })
      expect(await cams()).toHaveLength(4)
      project.menuScene = { ...project.menuScene, shots }
      await sendMenuSceneToUe(project)
    },
    5 * MIN
  )

  it(
    'menü düğmeleri görüşü çekimin kamerasına karıştırır',
    async () => {
      const r = await sendMenuSceneToUe(project, { rebuildMenus: true })
      console.log('[menü umg]', JSON.stringify(r.umg))
      expect(r.umg?.errors).toEqual([])
      expect(r.umg?.widgets.every((w) => w.status === 'created' && /UP_TO_DATE/.test(w.compile ?? ''))).toBe(true)
      const g = await py<Record<string, string>>(`import json, unreal
from editor_toolset.toolsets.blueprint import BlueprintTools as BT
out = {}
for a in ["WBP_AF_AnaMenu", "WBP_AF_Ayarlar", "BP_AF_HUD"]:
    bp = unreal.load_asset("${ROOT}/UI/%s" % a)
    out[a] = BT.read_graph_dsl(BT.get_graph(bp, "EventGraph")) if bp else ""
print("OUT " + json.dumps(out))`)
      const main = g.WBP_AF_AnaMenu.toLowerCase()
      // Ana menü → Ayarlar / Karakter / Emeği geçenler: üç karışım; Oyna → oyuncuya dönüş
      expect((main.match(/setviewtarget/g) ?? []).length).toBeGreaterThanOrEqual(4)
      expect(main).toContain('af.menushot.wbp_af_ayarlar')
      expect(main).toContain('getplayerpawn')
      // Ayarlar → Geri: ana menünün kamerası
      expect(g.WBP_AF_Ayarlar.toLowerCase()).toContain('af.menushot.wbp_af_anamenu')
      // HUD: oyun açılınca başlık ekranının kamerasına kesme
      expect(g.BP_AF_HUD.toLowerCase()).toContain('af.menushot.wbp_af_baslikekrani')
      fs.writeFileSync(
        path.join(s!.tmp, 'graphs.txt'),
        Object.entries(g)
          .map(([k, v]) => `## ${k}\n${v}`)
          .join('\n\n')
      )
    },
    10 * MIN
  )

  it(
    'odaktaki model pistin üstüne, boyu sığdırılarak konur; seçim kalkınca gider',
    async () => {
      const crate = { id: 'CP1', name: 'Sandik', kind: 'model', category: 'Props', description: '', extra: {} } as unknown as AssetSpec
      project.assets = [crate]
      const own = uePaths(project.bible, crate).own
      const sm = `${project.bible.technical.naming.staticMesh}Sandik`
      // motorun 1 m'lik küpü asset'in klasörüne: pivot ortada, boyu 1 m → hangarda en az 2,5 m'ye büyür
      await py(`import json, unreal
unreal.EditorAssetLibrary.duplicate_asset("/Engine/BasicShapes/Cube", "${own}/${sm}")
print("OUT " + json.dumps(True))`)
      project.menuScene = { ...project.menuScene!, centerpiece: crate.id }
      const r = await sendMenuSceneToUe(project)
      expect(r.errors).toEqual([])
      expect(r.centerpiece).toMatchObject({ asset: `${own}/${sm}`, status: 'created' })
      const got = await py<{ loc: number[]; scale: number; yaw: number; n: number }>(`import json, unreal
xs = [a for a in unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors() if "AF.MenuCenterpiece" in [str(t) for t in a.tags]]
a = xs[0]
l = a.get_actor_location()
print("OUT " + json.dumps({"loc": [round(l.x), round(l.y), round(l.z)], "scale": round(a.get_actor_scale3d().x, 3), "yaw": round(a.get_actor_rotation().yaw, 1), "n": len(xs)}))`)
      const slot = CENTER_SLOTS.hangar!
      const base = toUeCm(slot.pos)
      expect(got.n).toBe(1)
      expect(got.scale).toBeCloseTo(slot.min, 2)
      // küpün tabanı pistte: merkez yarım boy (1,25 m) yukarıda
      expect(got.loc[0]).toBeCloseTo(base[0], -1)
      expect(got.loc[1]).toBeCloseTo(base[1], -1)
      expect(Math.abs(got.loc[2] - (base[2] + 125))).toBeLessThanOrEqual(1)
      expect(got.yaw).toBeCloseTo((-slot.yaw * 180) / Math.PI, 0)
      // ikinci gönderim çoğaltmaz; seçim kalkınca kaldırılır
      expect((await sendMenuSceneToUe(project)).centerpiece).toMatchObject({ status: 'updated' })
      project.menuScene = { ...project.menuScene, centerpiece: undefined }
      expect((await sendMenuSceneToUe(project)).centerpiece).toBeNull()
      const left = await py<number>(`import json, unreal
print("OUT " + json.dumps(len([a for a in unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors() if "AF.MenuCenterpiece" in [str(t) for t in a.tags]])))`)
      expect(left).toBe(0)
    },
    5 * MIN
  )
})
