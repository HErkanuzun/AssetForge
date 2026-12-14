// SPDX-License-Identifier: AGPL-3.0-only
// Canlı Harita Masası testi (AF_MAP_LIVE=1): geçici bir UE 5.8 projesine AssetForge Editor Helper eklentisi konur, World
// Partition seviyesi açılır, Harita Masası'nda hazırlanmış bir harita gönderilir. Denetlenen: Landscape (16 bit yükseklik
// ve boya katmanları, eksen yönü ve yükseklik ölçeği: noktaların altına ışın atılır), su, oynanış alanları, noktalar,
// yollar, ikinci gönderimde aynı Landscape'in güncellenmesi. AF_MAP_KEEP=1: proje ve seviye kaydedilip bırakılır.
// AF_UE_MCP_ONLY=1: yalnız Unreal MCP sunucusu üzerinden (helpers/ueSession.ts).
import fs from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { defaultBible, defaultProject } from '../src/shared/templates'
import type { Project, Region, WorldMap } from '../src/shared/types'
import { newMap, PAINT_RES, toUe } from '../src/shared/worldMap'
import { applyBrush, carveRivers, generateHeight, sampleHeight, type HeightGrid } from '../src/shared/mapRaster'
import { helperStatus, mapLevelStatus, removeMapFromUe, saveMapRasters, sendMapToUe } from '../src/main/world/maps'
import { closeTempEditor, MCP_ONLY, MIN, openTempEditor, py, sleep, type UeSession } from './helpers/ueSession'
import { UE_59 } from './helpers/ueTemp'

const LIVE = process.env.AF_MAP_LIVE === '1'
const KEEP = process.env.AF_MAP_KEEP === '1'
const NAME = 'AFMapTest'
const ROOT = '/Game/AFMap'
// Kullanıcının o anda açık olan seviyesi ve haritanın kendi seviyesi
const USER_LEVEL = '/Game/Maps/L_AFMapTest'
const OWN = `${ROOT}/Maps/KirikVadi/L_KirikVadi`
const PLUGIN = path.join(import.meta.dirname, '..', 'resources', 'unreal', 'AssetForgeEditor')

let s: UeSession | undefined
let dir = ''
let project: Project
let map: WorldMap
let grid: HeightGrid

const level = () => mapLevelStatus(project, map.id)
const openLevel = (p: string) =>
  py(`import unreal
print("OUT 1" if unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).load_level("${p}") else "OUT 0")`)

function copyDir(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true })
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const a = path.join(src, e.name)
    const b = path.join(dest, e.name)
    if (e.isDirectory()) copyDir(a, b)
    else fs.copyFileSync(a, b)
  }
}

/** Haritadaki noktanın altındaki zemin (Unreal'da yukarıdan ışın) */
async function traceZ(points: [number, number][]): Promise<(number | null)[]> {
  return py<(number | null)[]>(`import json, unreal
PTS = ${JSON.stringify(points)}
world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
out = []
for x, y in PTS:
    hit = unreal.SystemLibrary.line_trace_single(world, unreal.Vector(x, y, 1000000.0), unreal.Vector(x, y, -1000000.0), unreal.TraceTypeQuery.TRACE_TYPE_QUERY1, False, [], unreal.DrawDebugTrace.NONE, True)
    out.append(round(hit.to_tuple()[4].z, 1) if hit and hit.to_tuple()[0] else None)
print("OUT " + json.dumps(out))`)
}

describe.skipIf(!LIVE)('Harita Masası → Unreal (canlı)', () => {
  beforeAll(async () => {
    // 5.9+: Landscape motorun kendi Python desteğiyle kurulur; 5.8 için derlenmiş eklenti konmaz (açılışta derleme ister)
    s = await openTempEditor(NAME, {
      prefix: 'AFMap-',
      prepare: (pdir) => (UE_59 ? undefined : copyDir(PLUGIN, path.join(pdir, 'Plugins', 'AssetForgeEditor')))
    })
    dir = path.join(s.tmp, 'forge')
    fs.mkdirSync(dir, { recursive: true })

    // World Partition seviyesi + ışık (kullanıcı bakınca görsün)
    await py(`import json, unreal
les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
ok = les.new_level("/Game/Maps/L_AFMapTest", True)
eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
sun = eas.spawn_actor_from_class(unreal.DirectionalLight, unreal.Vector(0, 0, 50000), unreal.Rotator(-35, 40, 0))
sun.light_component.set_atmosphere_sun_light(True)
eas.spawn_actor_from_class(unreal.SkyAtmosphere, unreal.Vector(0, 0, 0))
sky = eas.spawn_actor_from_class(unreal.SkyLight, unreal.Vector(0, 0, 60000))
sky.light_component.set_editor_property("real_time_capture", True)
eas.spawn_actor_from_class(unreal.ExponentialHeightFog, unreal.Vector(0, 0, 0))
w = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
print("OUT " + json.dumps({"ok": bool(ok), "wp": unreal.WorldPartitionBlueprintLibrary.get_editor_world_bounds() is not None, "world": w.get_path_name()}))`)

    const regions: Region[] = [
      { id: 'r_forest', name: 'Orman', biome: 'forest', description: '', time: 'day', density: 'normal' },
      { id: 'r_snow', name: 'Karlı Tepeler', biome: 'snow', description: '', time: 'day', density: 'normal' }
    ]
    const bible = defaultBible()
    bible.technical.ueContentRoot = ROOT
    project = { ...defaultProject('MapLive'), bible, world: { factions: [], regions } }
    map = newMap('Kırık Vadi', { sizeM: 1000, heightM: 200, res: 505, seaM: 12 })
    map.regionIds = ['r_forest', 'r_snow']
    map.stages = [
      { id: 's1', name: 'Uyanış' },
      { id: 's2', name: 'Kırılma' }
    ]
    map.zones = [
      {
        id: 'z_gate',
        name: 'Kuzey',
        kind: 'story',
        points: [
          { x: 0, y: 0 },
          { x: 1, y: 0 },
          { x: 1, y: 0.35 },
          { x: 0, y: 0.35 }
        ],
        minLevel: 5,
        maxLevel: 10,
        opensAt: 's2',
        hard: true,
        note: ''
      }
    ]
    map.pois = [
      { id: 'p_spawn', name: 'Kamp', kind: 'spawn', x: 0.3, y: 0.62, stage: '', note: '' },
      { id: 'p_tower', name: 'Kule', kind: 'story', x: 0.62, y: 0.55, stage: 's1', note: '' },
      { id: 'p_break', name: 'Çatlak', kind: 'breaking', x: 0.5, y: 0.45, stage: 's1', unlocks: 's2', note: '' },
      { id: 'p_peak', name: 'Zirve', kind: 'vista', x: 0.4, y: 0.2, stage: 's2', note: '' }
    ]
    map.paths = [
      {
        id: 'pa1',
        name: 'Ana yol',
        kind: 'road',
        points: [
          { x: 0.3, y: 0.62 },
          { x: 0.5, y: 0.45 },
          { x: 0.4, y: 0.2 }
        ],
        width: 6
      }
    ]
    map.rivers = [
      {
        id: 'rv1',
        name: 'Gümüş',
        points: [
          { x: 0.15, y: 0.3 },
          { x: 0.3, y: 0.5 },
          { x: 0.35, y: 0.85 }
        ],
        width: 16,
        depth: 3
      }
    ]
    map.lakes = []
    project.maps = [map]

    const h = generateHeight(map.res, 11, 'island', 0.5)
    grid = { res: map.res, h }
    // bölge boyası: üst üçte bir karlı, altı orman
    const paint = new Uint8Array(PAINT_RES * PAINT_RES)
    for (let y = 0; y < PAINT_RES; y++) for (let x = 0; x < PAINT_RES; x++) paint[y * PAINT_RES + x] = y < PAINT_RES * 0.35 ? 2 : 1
    saveMapRasters(
      dir,
      map.id,
      map.res,
      Uint16Array.from(h, (v) => Math.round(v * 65535)),
      paint
    )
  }, 30 * MIN)

  afterAll(async () => {
    if (s && KEEP)
      await py(`import json, unreal
ok = unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True, True)
print("OUT " + json.dumps({"saved": bool(ok)}))`).catch((e) => console.log(`[map] kaydedilemedi: ${(e as Error).message}`))
    await closeTempEditor(s, KEEP)
    if (KEEP && s) console.log(`[map] proje: ${s.uproject}`)
  }, 5 * MIN)

  it('eklenti yüklü (5.9+: gerekmiyor)', async () => {
    const st = await helperStatus()
    if (UE_59) {
      expect(st.native).toBe(true)
      return
    }
    expect(st.loaded).toBe(true)
    expect(st.version).toBeGreaterThanOrEqual(1)
  })

  it(
    'açık seviyede kaydedilmemiş değişiklik varsa hiçbir şey yapmaz',
    async () => {
      const was = await level()
      expect([was.level, was.unsaved, was.ownExists]).toEqual([USER_LEVEL, true, false])
      await expect(sendMapToUe(dir, project, map.id)).rejects.toThrow(/L_AFMapTest.*kaydedilmemiş/)
      expect(await level()).toEqual(was)
      await py(`import unreal\nunreal.EditorLoadingAndSavingUtils.save_dirty_packages(True, False)\nprint("OUT 1")`)
      expect((await level()).unsaved).toBe(false)
    },
    5 * MIN
  )

  it(
    'harita Landscape, su, alan, nokta ve yol olarak kurulur',
    async () => {
      const r = await sendMapToUe(dir, project, map.id)
      expect([r.level, r.created, r.saved]).toEqual([OWN, true, true])
      expect((await level()).unsaved).toBe(false)
      console.log('[map] notlar:', r.notes, 'hatalar:', r.errors)
      expect(r.errors).toEqual([])
      expect(r.helper).toBe(true)
      expect(r.via).toBe(MCP_ONLY ? 'mcp' : 'remote')
      expect(r.landscape).toMatch(/Landscape/)
      expect(r.actors).toBeGreaterThan(5)

      const info = await py<{ landscapes: { label: string; comps: number; layers: string[]; tags: string[] }[]; tags: Record<string, string[]>; layerInfos: string[] }>(`import json, unreal
eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
out = {"landscapes": [], "tags": {}, "layerInfos": []}
for a in eas.get_all_level_actors():
    tags = [str(t) for t in a.tags]
    if not any(t.startswith("AF.Map=") for t in tags):
        continue
    out["tags"][a.get_actor_label()] = tags
    if isinstance(a, unreal.LandscapeProxy):
        # World Partition: bileşenler akış parçalarında (LandscapeStreamingProxy)
        comps = [c for p in eas.get_all_level_actors() if isinstance(p, unreal.LandscapeProxy) for c in p.get_components_by_class(unreal.LandscapeComponent)]
        mat = a.get_editor_property("landscape_material")
        out["landscapes"].append({"label": a.get_actor_label(), "comps": len(comps), "layers": [], "tags": tags, "material": mat.get_name() if mat else None})
ar = unreal.AssetRegistryHelpers.get_asset_registry()
for d in ar.get_assets_by_path("${ROOT}", True):
    if str(d.asset_class_path.asset_name) == "LandscapeLayerInfoObject":
        out["layerInfos"].append(str(d.asset_name))
print("OUT " + json.dumps(out))`)
      console.log('[map] Landscape:', JSON.stringify(info.landscapes), 'katmanlar:', info.layerInfos.join(', '))
      expect(info.landscapes.length).toBe(1)
      expect(info.landscapes[0].comps).toBeGreaterThan(0)
      expect(info.layerInfos.length).toBeGreaterThanOrEqual(3)
      const labels = Object.keys(info.tags)
      expect(labels.some((l) => /Sea/.test(l))).toBe(true)
      expect(labels.some((l) => /River/.test(l))).toBe(true)
      const gate = Object.entries(info.tags).find(([, t]) => t.includes('AF.Zone.Id=z_gate'))
      expect(gate?.[1]).toEqual(expect.arrayContaining(['AF.Zone.OpensAt=Kırılma', 'AF.Zone.Walled', 'AF.Zone.MinLevel=5']))
      const brk = Object.entries(info.tags).find(([, t]) => t.includes('AF.POI.Id=p_break'))
      expect(brk?.[1]).toEqual(expect.arrayContaining(['AF.POI.Kind=breaking', 'AF.POI.Unlocks=Kırılma']))
      expect(labels.some((l) => l.startsWith('AF_Story_'))).toBe(true)
    },
    20 * MIN
  )

  it(
    'eksenler ve yükseklik ölçeği doğru (ışın, nokta altındaki zemin)',
    async () => {
      // Nehir yatağı da kazıldığı için beklenen yükseklik aynı kazımla hesaplanır; alanlar ve su ışını kesmesin diye
      // yalnız Landscape'in görünür olduğu noktalar seçilir (su ve alan hacimleri çarpışmasız / yalnız Pawn'ı durdurur)
      const carved = carveRivers(map, grid)
      const probes = [
        { x: 0.3, y: 0.62 },
        { x: 0.62, y: 0.55 },
        { x: 0.5, y: 0.45 },
        { x: 0.7, y: 0.75 },
        { x: 0.25, y: 0.5 }
      ]
      const want = probes.map((p) => toUe(map, p.x, p.y, sampleHeight(carved, p.x, p.y)))
      const got = await traceZ(want.map(([x, y]) => [x, y]))
      console.log(
        '[map] beklenen / ölçülen Z (cm):',
        want.map((w, i) => `${Math.round(w[2])}/${got[i]}`)
      )
      for (let i = 0; i < probes.length; i++) {
        expect(got[i]).not.toBeNull()
        // en çok 1 m (2 m çözünürlükte üçgen ağı ve bilinear örnekleme farkı)
        expect(Math.abs(got[i]! - want[i][2])).toBeLessThan(100)
      }
      // ayna / döndürme denetimi: ters köşelerdeki yükseklikler farklı olmalı ki eksen hatası yakalansın
      const a = sampleHeight(carved, 0.7, 0.75)
      const b = sampleHeight(carved, 0.75, 0.7)
      expect(Math.abs(a - b) * map.heightM).toBeGreaterThan(0.5)
    },
    5 * MIN
  )

  it(
    'ikinci gönderim aynı Landscape’i günceller',
    async () => {
      const g: HeightGrid = { res: grid.res, h: grid.h.slice() }
      applyBrush(g, 0.7, 0.75, 0.05, 1, 'raise')
      applyBrush(g, 0.7, 0.75, 0.05, 1, 'raise')
      const first = (await level()).actors
      await openLevel(USER_LEVEL)
      expect((await level()).maps).toEqual([])
      saveMapRasters(
        dir,
        map.id,
        map.res,
        Uint16Array.from(g.h, (v) => Math.round(v * 65535)),
        null
      )
      const r = await sendMapToUe(dir, project, map.id)
      console.log('[map] 2. gönderim:', r.notes, r.errors)
      expect(r.errors).toEqual([])
      expect(r.notes.join(' ')).toMatch(/güncellendi|updated/)
      expect([r.level, r.created, r.saved]).toEqual([OWN, false, true])
      expect((await level()).actors).toBe(first)
      const carved = carveRivers(map, g)
      const want = toUe(map, 0.7, 0.75, sampleHeight(carved, 0.7, 0.75))
      const [got] = await traceZ([[want[0], want[1]]])
      expect(Math.abs(got! - want[2])).toBeLessThan(100)
      const count = await py<number>(`import json, unreal
# World Partition: bir Landscape + akış parçaları; Landscape'in kendisi tek olmalı
n = len([a for a in unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors() if isinstance(a, unreal.Landscape)])
print("OUT " + json.dumps(n))`)
      expect(count).toBe(1)
    },
    20 * MIN
  )

  it(
    'başka bir harita kendi seviyesine gider; dolu seviyeye kurulmaz',
    async () => {
      const other = { ...map, id: 'map_other', name: 'Öteki' }
      const both = { ...project, maps: [map, other] }
      saveMapRasters(
        dir,
        other.id,
        other.res,
        Uint16Array.from(grid.h, (v) => Math.round(v * 65535)),
        new Uint8Array(PAINT_RES * PAINT_RES)
      )
      // kendi seviyesi açık: 'open' ile öteki harita aynı yere binerdi
      await expect(sendMapToUe(dir, both, other.id, { target: 'open' })).rejects.toThrow(/Kırık Vadi/)
      const r = await sendMapToUe(dir, both, other.id)
      expect([r.errors, r.level, r.created, r.saved]).toEqual([[], `${ROOT}/Maps/Oteki/L_Oteki`, true, true])
      expect((await level()).maps).toEqual(['map_other'])
    },
    20 * MIN
  )

  it(
    'açık seviyeye: yalnız onaylanan seviyeye kurulur, geri al mesh’leri bozmaz, kaldırınca seviye eski hâline döner',
    async () => {
      await openLevel(USER_LEVEL)
      const was = await level()
      expect(was.maps).toEqual([])
      await expect(sendMapToUe(dir, project, map.id, { target: 'open', openLevel: OWN })).rejects.toThrow(/değişti/)
      const r = await sendMapToUe(dir, project, map.id, { target: 'open', openLevel: USER_LEVEL })
      expect([r.errors, r.level, r.saved]).toEqual([[], USER_LEVEL, false])
      const sent = await level()
      expect([sent.unsaved, sent.maps]).toEqual([true, [map.id]])

      // Ctrl+Z (betiğin dışında, sonraki karede)
      await py(`import json, unreal
h = []
def tick(dt):
    unreal.unregister_slate_post_tick_callback(h[0])
    unreal.SystemLibrary.execute_console_command(None, "TRANSACTION UNDO")
h.append(unreal.register_slate_post_tick_callback(tick))
print("OUT 1")`)
      await sleep(5000)
      const mesh = await py<Record<string, boolean>>(`import json, unreal
ms = [p.split(".")[0] for p in unreal.EditorAssetLibrary.list_assets("${ROOT}", True) if "/SM_" in p]
print("OUT " + json.dumps({p: unreal.load_asset(p).get_static_mesh_description(0) is not None for p in ms}))`)
      console.log('[map] geri aldıktan sonra:', JSON.stringify(mesh))
      expect(Object.values(mesh).length).toBeGreaterThan(0)
      expect(Object.values(mesh)).not.toContain(false)

      const gone = await removeMapFromUe(project, map.id)
      const now = await level()
      console.log('[map] kaldırıldı:', JSON.stringify(gone), was.actors, '→', sent.actors, '→', now.actors)
      expect([now.level, now.maps, now.actors]).toEqual([USER_LEVEL, [], was.actors])
    },
    20 * MIN
  )
})
