// SPDX-License-Identifier: AGPL-3.0-only
// Canlı araç kurulumu (AF_VEHICLE_LIVE=1): Blender'da parçalı bir test arabası yapılır, Montaj Rigi düğümü elle planla
// (yapay zekâsız) iskeletli araca çevirir, Unreal Export düğümü geçici bir UE 5.8 projesine kurar: iskeletli mesh,
// ezilme hedefleri, fizik asset'i ve araç Anim BP'si (MCP araçlarıyla), şablondan araç Blueprint'i (tekerlek, kapı, koltuk,
// far, egzoz). Sonra Play in Editor'da araç zemine oturur ve gaz verilince ileri gider.
//
// Araç şablonu ve araç araçları (KVDoor, KVSeat, CreateVehiclePhysicsAsset…) KirilmaVehicles eklentisinden gelir. Eklenti ve
// şablon içeriği AF_VEHICLE_SOURCE ile verilen Unreal projesinden geçici projeye KOPYALANIR; kaynak projeye dokunulmaz:
//   AF_VEHICLE_LIVE=1 AF_VEHICLE_SOURCE="C:/…/MyProject" npx vitest run tests/vehicle.live.test.ts
// AF_BLENDER: blender.exe (varsayılan Blender 5.2), AF_VEHICLE_KEEP=1: geçici proje kalsın, AF_VEHICLE_MCP_PORT (8132).
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getExecutor } from '../src/main/engine/executors'
import { setSettings } from '../src/main/settings'
import { assetBaseName, defaultBible } from '../src/shared/templates'
import type { Artifact, AssetSpec, Job } from '../src/shared/types'
import { uePaths } from '../src/shared/ueLayout'
import { closeTempEditor, MIN, openTempEditor, py, sleep, waitFor, type UeSession } from './helpers/ueSession'

const LIVE = process.env.AF_VEHICLE_LIVE === '1'
const SOURCE = process.env.AF_VEHICLE_SOURCE ?? ''
const BLENDER = process.env.AF_BLENDER || 'C:\\Program Files\\Blender Foundation\\Blender 5.2\\blender.exe'
const NAME = 'AFVehicleTest'
const ROOT = '/Game/AFV'
const TEMPLATE = '/Game/Vehicles/KirilmaVehicles/Blueprints/BP_KV_SportsCar'
const MCP_PORT = Number(process.env.AF_VEHICLE_MCP_PORT || 8132)

let s: UeSession | undefined
let work = ''
const bible = defaultBible()
bible.technical.ueContentRoot = ROOT

const asset = {
  id: 'ARA950',
  name: 'Test Sedan',
  kind: 'vehicle',
  category: 'Vehicles',
  subcategory: '',
  description: 'Kırmızı, iki kapılı basit sedan. Tekerlekler döner, kapılar ve bagaj açılır.',
  size: '4,2 m',
  extra: {}
} as unknown as AssetSpec
const BASE = assetBaseName(asset)
// Asset'in Unreal klasörü uygulamanın kendi düzeninden (tür / kategori / asset): elle yazılmış yol düzen değişince eskiyordu
const HOME = uePaths(bible, asset).own

/** Parçaları ayrı objeler olan basit araba (metre, ön +X, sol +Y, taban z=0) */
const CAR_PY = `import bpy, math, sys
out = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
paint = bpy.data.materials.new("M_Paint")
def finish(o, name):
    o.name = name
    o.data.name = name
    o.data.materials.append(paint)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
def box(name, ctr, size):
    bpy.ops.mesh.primitive_cube_add(size=1, location=ctr)
    o = bpy.context.active_object
    o.scale = size
    finish(o, name)
def wheel(name, ctr):
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.34, depth=0.24, location=ctr, rotation=(math.pi / 2, 0, 0))
    finish(bpy.context.active_object, name)
box("Body", (0, 0, 0.75), (4.2, 1.76, 0.8))
# Ezilme bölgesinin değeceği noktalar olsun: gövdeyi düz böl (şekli değişmez)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.mesh.subdivide(number_cuts=6)
bpy.ops.object.mode_set(mode="OBJECT")
box("Cabin", (-0.25, 0, 1.4), (2.1, 1.5, 0.5))
for n, x, y in (("Wheel_FL", 1.35, 0.82), ("Wheel_FR", 1.35, -0.82), ("Wheel_RL", -1.35, 0.82), ("Wheel_RR", -1.35, -0.82)):
    wheel(n, (x, y, 0.34))
box("Door_FL", (0.3, 0.9, 0.85), (1.0, 0.04, 0.6))
box("Door_FR", (0.3, -0.9, 0.85), (1.0, 0.04, 0.6))
box("Trunk", (-1.8, 0, 1.17), (0.55, 1.5, 0.04))
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB")
print("CAR_OK")
`

const wheelPart = (name: string, obj: string, x: number, y: number) => ({
  name,
  role: 'wheel',
  select: { objects: [obj] },
  pivot: [x, y, 0.34],
  motion: { type: 'rotate', axis: 'Y', min: -360, max: 360 }
})

const PLAN = {
  front: '+X',
  parts: [
    wheelPart('wheel_fl', 'Wheel_FL', 1.35, 0.82),
    wheelPart('wheel_fr', 'Wheel_FR', 1.35, -0.82),
    wheelPart('wheel_rl', 'Wheel_RL', -1.35, 0.82),
    wheelPart('wheel_rr', 'Wheel_RR', -1.35, -0.82),
    { name: 'door_fl', role: 'door', select: { objects: ['Door_FL'] }, pivot: [0.8, 0.9, 0.85], motion: { type: 'rotate', axis: 'Z', min: 0, max: 70 } },
    { name: 'door_fr', role: 'door', select: { objects: ['Door_FR'] }, pivot: [0.8, -0.9, 0.85], motion: { type: 'rotate', axis: 'Z', min: -70, max: 0 } },
    { name: 'trunk', role: 'trunk', select: { objects: ['Trunk'] }, pivot: [-1.53, 0, 1.19], motion: { type: 'rotate', axis: 'Y', min: -60, max: 0 } }
  ],
  sockets: [
    { name: 'fx_exhaust', location: [-2.1, -0.5, 0.45], direction: [-1, 0, 0] },
    { name: 'fx_headlight_l', location: [2.1, 0.6, 0.85], direction: [1, 0, 0] },
    { name: 'fx_headlight_r', location: [2.1, -0.6, 0.85], direction: [1, 0, 0] }
  ],
  damage: [{ name: 'front', center: [2.1, 0, 0.75], radius: 0.7, depth: 0.1 }],
  clips: [
    {
      name: 'door_fl_open',
      seconds: 1.0,
      loop: false,
      tracks: [
        {
          part: 'door_fl',
          keys: [
            [0, 0],
            [0.8, 70],
            [1.0, 68]
          ]
        }
      ]
    }
  ]
}

function copyDir(src: string, dest: string, skip: (name: string) => boolean = () => false) {
  fs.mkdirSync(dest, { recursive: true })
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (skip(e.name)) continue
    const a = path.join(src, e.name)
    const b = path.join(dest, e.name)
    if (e.isDirectory()) copyDir(a, b, skip)
    else fs.copyFileSync(a, b)
  }
}

/** Kaynak projeden eklentinin derlenmiş hâlini ve şablon içeriğini geçici projeye kopyalar (yalnızca okur) */
function prepareProject(dir: string) {
  const plug = path.join(SOURCE, 'Plugins', 'KirilmaVehicles')
  const to = path.join(dir, 'Plugins', 'KirilmaVehicles')
  fs.mkdirSync(to, { recursive: true })
  fs.copyFileSync(path.join(plug, 'KirilmaVehicles.uplugin'), path.join(to, 'KirilmaVehicles.uplugin'))
  // Yalnızca güncel ikililer: eski yedekler (.old_*) ve hata ayıklama dosyaları gerekmez; kaynak kodu yok → yeniden derlenmez
  copyDir(path.join(plug, 'Binaries'), path.join(to, 'Binaries'), (n) => n.includes('.old_') || n.endsWith('.pdb'))
  // Şablonun bağımlılıkları (tekerlek sınıfları, giriş eylemleri, etkileşim bileşeni, yüzey malzemeleri). AF_VEHICLE_BARE=1:
  // kopyalanmaz, şablonun tekerlek sınıfı yüklenemez ve AssetForge tekerlekleri ChaosVehicleWheel'den kendisi kurar.
  const deps = process.env.AF_VEHICLE_BARE === '1' ? [] : ['VehicleTemplate', 'Blueprints/Mechanics/InteractionSystem', 'FeelFX/Surfaces/PhysicalMaterials']
  for (const sub of ['Vehicles/KirilmaVehicles', 'Vehicles/SportsCar', 'Vehicles/PhysicsMaterials', ...deps]) {
    const src = path.join(SOURCE, 'Content', ...sub.split('/'))
    if (fs.existsSync(src)) copyDir(src, path.join(dir, 'Content', ...sub.split('/')))
  }
}

async function runNode(id: string, p: Record<string, unknown>, inputs: Record<string, Artifact>) {
  const logs: string[] = []
  const warns: string[] = []
  const dir = path.join(work, id)
  fs.mkdirSync(dir, { recursive: true })
  const ctx = {
    job: { id: `j_${id}` } as Job,
    nodeId: id,
    asset,
    bible,
    projectDir: path.join(work, 'af'),
    dir,
    feedback: [],
    signal: new AbortController().signal,
    log: (m: string) => logs.push(m),
    warn: (m: string) => warns.push(m),
    progress: () => undefined,
    cost: () => undefined
  }
  const r = await getExecutor(id)(ctx, p, inputs)
  console.log(`[${id}]\n${[...logs, ...warns.map((w) => `UYARI ${w}`)].join('\n')}`)
  return { r, logs, warns }
}

interface CarState {
  found: boolean
  loc?: number[]
  rot?: number[]
  speed?: number
  forward?: number[]
  /** tekerlekler: [temas 1/0, süspansiyon ofseti cm] */
  wheels?: (number[] | string)[]
  /** bizim araç: tekerlek kemiklerinin (Anim BP sonrası) alt noktasının zeminden yüksekliği, cm */
  gaps?: number[]
}

/** PIE dünyasındaki araçların konumu (cm), dönüşü (pitch, yaw, roll) ve hızı (km/sa). ours: AssetForge'un aracı, tmpl: kıyas için şablon */
const carStates = () =>
  py<{ ours: CarState; tmpl: CarState }>(`import json, unreal
w = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_game_world()
cars = list(unreal.GameplayStatics.get_all_actors_of_class(w, unreal.WheeledVehiclePawn)) if w else []
out = {"ours": {"found": False}, "tmpl": {"found": False}}
for c in cars:
    ours = c.get_class().get_name() == "BP_${BASE}_C"
    l = c.get_actor_location()
    r = c.get_actor_rotation()
    f = c.get_actor_forward_vector()
    v = c.get_velocity()
    wheels = []
    mv = c.get_component_by_class(unreal.ChaosWheeledVehicleMovementComponent)
    try:
        for wo in mv.get_editor_property("wheels"):
            wheels.append([0 if wo.is_in_air() else 1, round(wo.get_suspension_offset(), 1)])
    except Exception as ex:
        wheels.append(str(ex)[:80])
    gaps = []
    if ours:
        m = c.get_component_by_class(unreal.SkeletalMeshComponent)
        for bn in ("wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"):
            gaps.append(round(m.get_socket_location(bn).z - 34, 1))
    out["ours" if ours else "tmpl"] = {"found": True, "wheels": wheels, "gaps": gaps, "loc": [l.x, l.y, l.z], "rot": [r.pitch, r.yaw, r.roll], "forward": [f.x, f.y, f.z], "speed": (v.x * v.x + v.y * v.y + v.z * v.z) ** 0.5 * 0.036}
print("OUT " + json.dumps(out))`)
const carState = async () => (await carStates()).ours
const fmt = (st: CarState) =>
  st.found
    ? `x=${st.loc![0].toFixed(0)} y=${st.loc![1].toFixed(0)} z=${st.loc![2].toFixed(1)} rot=${st.rot!.map((x) => x.toFixed(1)).join('/')} hız=${st.speed!.toFixed(0)} tekerlek=${JSON.stringify(st.wheels)}${st.gaps?.length ? ` boşluk=${JSON.stringify(st.gaps)}` : ''}`
    : 'yok'

describe.skipIf(!LIVE || !SOURCE)('canlı araç kurulumu (geçici Unreal projesi)', () => {
  beforeAll(async () => {
    if (!fs.existsSync(path.join(SOURCE, 'Plugins', 'KirilmaVehicles', 'KirilmaVehicles.uplugin'))) throw new Error(`KirilmaVehicles eklentisi yok: ${SOURCE}`)
    if (!fs.existsSync(BLENDER)) throw new Error(`Blender yok: ${BLENDER}`)
    s = await openTempEditor(NAME, { prefix: 'af-vehicle-', plugins: ['ChaosVehiclesPlugin', 'ToolsetRegistry', 'KirilmaVehicles'], mcpPort: MCP_PORT, prepare: prepareProject })
    setSettings({ blenderPath: BLENDER })
    work = path.join(s.tmp, 'work')
    fs.mkdirSync(path.join(work, 'af'), { recursive: true })
  }, 30 * MIN)

  afterAll(async () => {
    await closeTempEditor(s, process.env.AF_VEHICLE_KEEP === '1')
  }, 5 * MIN)

  let model: Artifact | undefined

  it(
    'Blender: parçalı araba → montaj rigi (4 tekerlek, 2 kapı, bagaj, soketler, ezilme, klip)',
    async () => {
      const glb = path.join(work, 'car.glb')
      const scriptFile = path.join(work, 'make_car.py')
      fs.writeFileSync(scriptFile, CAR_PY)
      const b = spawnSync(BLENDER, ['-b', '--factory-startup', '-P', scriptFile, '--', glb], { encoding: 'utf8', timeout: 5 * MIN })
      expect(b.stdout).toContain('CAR_OK')
      const { r, warns } = await runNode('rig.assembly', { plan: JSON.stringify(PLAN) }, { model: { kind: 'model', file: glb } as Artifact })
      expect(warns).toEqual([])
      model = r.outputs.model
      expect(model?.kind).toBe('model')
      if (model?.kind !== 'model') return
      const asm = JSON.parse(fs.readFileSync(model.assembly!, 'utf8')) as { parts: { name: string; role: string }[]; bones: string[] }
      expect(asm.parts.filter((p) => p.role === 'wheel').map((p) => p.name)).toEqual(['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'])
      expect(asm.bones).toEqual(expect.arrayContaining(['root', 'wheel_fl', 'door_fl', 'trunk']))
    },
    10 * MIN
  )

  it(
    'Unreal: iskeletli mesh, fizik, Anim BP ve şablondan araç Blueprint’i',
    async () => {
      expect(model?.kind).toBe('model')
      const { logs, warns } = await runNode('export.ue', { auto_import: true, template: TEMPLATE, kit_wait: 0 }, { subject: model! })
      expect(warns).toEqual([])
      const bpPath = `${HOME}/BP_${BASE}`
      expect(logs.join('\n')).toContain(bpPath)
      const bp = await py<Record<string, unknown>>(`import json, unreal
bp = unreal.load_asset(${JSON.stringify(bpPath)})
gen = unreal.BlueprintEditorLibrary.generated_class(bp)
cdo = unreal.get_default_object(gen)
comp = cdo.get_editor_property("mesh")
mesh = comp.get_editor_property("skeletal_mesh_asset")
anim = comp.get_editor_property("anim_class")
mv = cdo.get_editor_property("vehicle_movement_component")
wheels = []
for ws in mv.get_editor_property("wheel_setups"):
    wc = ws.get_editor_property("wheel_class")
    wd = unreal.get_default_object(wc)
    wheels.append({"bone": str(ws.get_editor_property("bone_name")), "cls": wc.get_name(), "r": round(wd.get_editor_property("wheel_radius")), "w": round(wd.get_editor_property("wheel_width"))})
doors = [str(d.get_editor_property("bone_name")) for d in cdo.get_editor_property("doors")]
seats = [{"name": str(x.get_editor_property("seat_name")), "driver": x.get_editor_property("is_driver"), "door": x.get_editor_property("door_index")} for x in cdo.get_editor_property("seats")]
pa = mesh.get_editor_property("physics_asset") if mesh else None
morphs = [m.get_name() for m in mesh.get_editor_property("morph_targets")] if mesh else []
b = mesh.get_bounds()
diag = {"extent": [round(b.box_extent.x), round(b.box_extent.y), round(b.box_extent.z)], "origin": [round(b.origin.x), round(b.origin.y), round(b.origin.z)], "comp_rot": str(comp.get_editor_property("relative_rotation")), "comp_loc": str(comp.get_editor_property("relative_location"))}
try:
    ref = unreal.AnimPoseExtensions.get_reference_pose(mesh.get_editor_property("skeleton"))
    for bn in ("root", "wheel_fl", "wheel_rr", "door_fl"):
        t = unreal.AnimPoseExtensions.get_bone_pose(ref, bn, unreal.AnimPoseSpaces.WORLD)
        l = t.translation
        r = t.rotation.rotator()
        diag["bone_" + bn] = [round(l.x), round(l.y), round(l.z), round(r.roll), round(r.pitch), round(r.yaw)]
    # kök kemiğin kendi ölçeği 1 olmalı (Chaos tekerlek konumlarını kök gövde matrisiyle böler)
    rs = unreal.AnimPoseExtensions.get_bone_pose(ref, "root", unreal.AnimPoseSpaces.LOCAL).scale3d
    diag["root_scale"] = [round(rs.x, 3), round(rs.y, 3), round(rs.z, 3)]
except Exception as e:
    diag["bone_err"] = str(e)[:160]
try:
    wc = unreal.get_default_object(mv.get_editor_property("wheel_setups")[0].get_editor_property("wheel_class"))
    diag["wheel_cdo"] = {k: str(wc.get_editor_property(k)) for k in ("suspension_max_raise", "suspension_max_drop", "spring_rate", "spring_preload", "suspension_axis", "wheel_radius", "affected_by_steering", "max_steer_angle")}
    diag["wheel_offset"] = str(mv.get_editor_property("wheel_setups")[0].get_editor_property("additional_offset"))
except Exception as e:
    diag["wheel_err"] = str(e)[:160]
try:
    sds = unreal.get_engine_subsystem(unreal.SubobjectDataSubsystem)
    lib = unreal.SubobjectDataBlueprintFunctionLibrary
    subs = []
    for h in sds.k2_gather_subobject_data_for_blueprint(bp):
        d = lib.get_data(h)
        o = lib.get_object(d)
        if isinstance(o, unreal.StaticMeshComponent):
            sm = o.get_editor_property("static_mesh")
            subs.append([str(lib.get_variable_name(d)), lib.is_inherited_component(d), sm.get_name() if sm else None, bool(o.get_editor_property("visible")), o.get_outer().get_name()])
    diag["static_subs"] = subs
except Exception as e:
    diag["subs_err"] = str(e)[:200]
try:
    chain = []
    cur = bp
    for _ in range(6):
        pc = cur.get_editor_property("parent_class")
        if not pc:
            break
        chain.append(pc.get_path_name())
        nxt = pc.get_path_name().rsplit(".", 1)[0]
        cur = unreal.load_asset(nxt) if nxt.startswith("/Game") else None
        if not isinstance(cur, unreal.Blueprint):
            break
    diag["parents"] = chain
except Exception as e:
    diag["parents_err"] = str(e)[:200]
try:
    tcdo = unreal.get_default_object(unreal.EditorAssetLibrary.load_blueprint_class(${JSON.stringify(TEMPLATE)}))
    for k, c in (("ours", cdo), ("tmpl", tcdo)):
        diag["entry_" + k] = {"radius": c.get_editor_property("entry_radius"), "seats": [[str(x.get_editor_property("seat_offset")), str(x.get_editor_property("entry_offset"))] for x in c.get_editor_property("seats")]}
except Exception as e:
    diag["entry_err"] = str(e)[:200]
try:
    diag["mass"] = mv.get_editor_property("mass")
    diag["com"] = str(mv.get_editor_property("center_of_mass_override"))
    diag["enable_com"] = mv.get_editor_property("enable_center_of_mass_override")
except Exception as e:
    diag["mv_err"] = str(e)[:100]
print("OUT " + json.dumps({"diag": diag,"parent": gen.get_super_class().get_name() if hasattr(gen, "get_super_class") else "", "mesh": mesh.get_name() if mesh else None, "anim": anim.get_name() if anim else None, "physics": pa.get_name() if pa else None, "wheels": wheels, "doors": doors, "seats": seats, "morphs": morphs}))`)
      console.log(JSON.stringify(bp, null, 1))
      if (process.env.AF_VEHICLE_DIAG) fs.writeFileSync(process.env.AF_VEHICLE_DIAG, JSON.stringify(bp, null, 1))
      expect(bp.mesh).toBe(`SK_${BASE}`)
      expect(bp.physics).toBe(`PA_${BASE}`)
      expect(String(bp.anim)).toContain(`ABP_${BASE}`)
      const wheels = bp.wheels as { bone: string; cls: string; r: number; w: number }[]
      expect(wheels.map((w) => w.bone)).toEqual(['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'])
      expect(wheels.map((w) => w.cls)).toEqual([`WC_${BASE}_Front_C`, `WC_${BASE}_Front_C`, `WC_${BASE}_Rear_C`, `WC_${BASE}_Rear_C`])
      for (const w of wheels) {
        expect(w.r).toBeGreaterThanOrEqual(32)
        expect(w.r).toBeLessThanOrEqual(36)
        expect(w.w).toBeGreaterThanOrEqual(22)
        expect(w.w).toBeLessThanOrEqual(26)
      }
      expect(bp.doors).toEqual(['door_fl', 'door_fr', 'trunk'])
      expect(bp.seats).toEqual([
        { name: 'Driver', driver: true, door: 0 },
        { name: 'Passenger', driver: false, door: 1 }
      ])
      expect((bp.morphs as string[]).length).toBeGreaterThan(0)
      // şablonun kendi görsel parçaları (gövde, tekerlek, cam) üretilen modelin üstünde görünmez
      const diag = bp.diag as { static_subs?: [string, boolean, string | null, boolean][]; root_scale?: number[] }
      expect(diag.root_scale).toEqual([1, 1, 1])
      expect((diag.static_subs ?? []).filter((x) => x[2] || x[3])).toEqual([])
    },
    20 * MIN
  )

  it(
    'Play in Editor: araç tekerleklerine oturur, gaz verilince ileri gider, devrilmez',
    async () => {
      const bpPath = `${HOME}/BP_${BASE}`
      // Kıyas: şablon araç da aynı zemine konur ve aynı gazı alır (şablonun kendi ayarlarının davranışı ölçüt olur)
      await py(`import json, unreal
les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
les.new_level("${ROOT}/L_AFV_Drive")
eas = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
floor = eas.spawn_actor_from_object(unreal.load_asset("/Engine/BasicShapes/Cube"), unreal.Vector(0, 0, -50))
floor.set_actor_scale3d(unreal.Vector(3000, 3000, 1))
eas.spawn_actor_from_class(unreal.DirectionalLight, unreal.Vector(0, 0, 800))
# oyuncu aracın altında (dünya merkezinde) doğmasın: çarpışma küresi tekerleğe ve gövdeye değer
eas.spawn_actor_from_class(unreal.PlayerStart, unreal.Vector(-3000, -3000, 120))
cls =unreal.EditorAssetLibrary.load_blueprint_class(${JSON.stringify(bpPath)})
car = eas.spawn_actor_from_class(cls, unreal.Vector(0, 0, 60), unreal.Rotator(0, 0, 0))
tcls = unreal.EditorAssetLibrary.load_blueprint_class(${JSON.stringify(TEMPLATE)})
tcar = eas.spawn_actor_from_class(tcls, unreal.Vector(0, 3000, 60), unreal.Rotator(0, 0, 0)) if tcls else None
les.save_current_level()
les.editor_request_begin_play()
print("OUT " + json.dumps({"car": car.get_name() if car else None, "tmpl": tcar.get_name() if tcar else None}))`)
      try {
        await waitFor('PIE aracı', 3 * MIN, async () => (await carState()).found, 300)
        console.log(`[pie] ilk: ${fmt(await carState())}`)
        // oyuncu yaklaşınca olduğu gibi: fizik gövdeleri uyandırılır (uyuyan araç ilk konumunda donar)
        await py(`import json, unreal
w = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_game_world()
for car in unreal.GameplayStatics.get_all_actors_of_class(w, unreal.WheeledVehiclePawn):
    car.get_component_by_class(unreal.SkeletalMeshComponent).wake_all_rigid_bodies()
print("OUT " + json.dumps({"ok": True}))`)
        // fizik birkaç saniye geç başlayabilir: araç durulana kadar bekle (z 1 sn boyunca değişmez)
        let prev = 1e9
        let rest = await carState()
        for (let i = 0; i < 30; i++) {
          await sleep(1000)
          const both = await carStates()
          console.log(`[pie] oturma t${i} biz: ${fmt(both.ours)} | şablon: ${fmt(both.tmpl)}`)
          rest = both.ours
          if (i >= 3 && Math.abs(rest.loc![2] - prev) < 0.5 && rest.speed! < 1) break
          prev = rest.loc![2]
        }
        console.log('[pie] duruş', JSON.stringify(rest))
        // Tanılama: AF_VEHICLE_PROBE=<betik.py> PIE'de çalıştırılır, "OUT {...}" satırı günlüğe yazılır
        if (process.env.AF_VEHICLE_PROBE) {
          const probe = await py(fs.readFileSync(process.env.AF_VEHICLE_PROBE, 'utf8').replaceAll('__BASE__', BASE)).catch((e) => ({ err: String(e).slice(0, 600) }))
          console.log('[pie] sonda', JSON.stringify(probe))
        }
        const [pitch, , roll] = rest.rot!
        expect(Math.abs(pitch)).toBeLessThan(5)
        expect(Math.abs(roll)).toBeLessThan(5)
        expect(rest.loc![2]).toBeGreaterThan(-20) // zeminden düşmedi
        expect(rest.loc![2]).toBeLessThan(80)
        expect(rest.speed!).toBeLessThan(3)
        expect(rest.wheels!.every((w) => Array.isArray(w) && w[0] === 1)).toBe(true) // dört tekerlek yerde
        // görünen tekerlekler de zemine değiyor (Chaos tekerlekleri kemiklerin olduğu yerde sanıyor)
        if (!process.env.AF_VEHICLE_PROBE) for (const g of rest.gaps!) expect(Math.abs(g)).toBeLessThan(8)

        const inp = await py<{ cars: number; notes: string[] }>(`import json, unreal
w = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_game_world()
notes = []
cars = list(unreal.GameplayStatics.get_all_actors_of_class(w, unreal.WheeledVehiclePawn))
for car in cars:
    mv = car.get_component_by_class(unreal.ChaosWheeledVehicleMovementComponent)
    try:
        mv.set_requires_controller_for_inputs(False)
    except Exception as e:
        try:
            mv.set_editor_property("requires_controller_for_inputs", False)
        except Exception as e2:
            notes.append("denetleyici şartı: " + str(e2)[:120])
    mv.set_handbrake_input(False)
    mv.set_brake_input(0.0)
    mv.set_throttle_input(1.0)
print("OUT " + json.dumps({"cars": len(cars), "notes": notes}))`)
        console.log('[pie] gaz', JSON.stringify(inp))
        const maxRoll = { ours: 0, tmpl: 0 }
        let go = rest
        for (let i = 0; i < 6; i++) {
          await sleep(500)
          const both = await carStates()
          for (const k of ['ours', 'tmpl'] as const) if (both[k].found) maxRoll[k] = Math.max(maxRoll[k], Math.abs(both[k].rot![2]))
          console.log(`[pie] sürüş t${i} biz: ${fmt(both.ours)} | şablon: ${fmt(both.tmpl)}`)
          go = both.ours
        }
        console.log('[pie] en büyük yatma', JSON.stringify(maxRoll))
        const d = [0, 1].reduce((acc, i) => acc + (go.loc![i] - rest.loc![i]) * rest.forward![i], 0)
        expect(d).toBeGreaterThan(150) // en az 1,5 m ileri
        // düz giderken yan yatmadı, devrilmedi (şablon da aynı gazda yatıyorsa onun kadarına izin)
        expect(maxRoll.ours).toBeLessThan(Math.max(15, maxRoll.tmpl + 5))
      } finally {
        await py(`import json, unreal
unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).editor_request_end_play()
print("OUT " + json.dumps({"ok": True}))`).catch(() => undefined)
        const log = s!.log()
        const errs = log.split('\n').filter((l) => /Error/.test(l) && /KV|Vehicle|Chaos|BP_/.test(l))
        if (errs.length) console.log('[ue günlüğü]\n' + errs.slice(0, 30).join('\n'))
      }
    },
    10 * MIN
  )
})
