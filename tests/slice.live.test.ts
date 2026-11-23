// SPDX-License-Identifier: AGPL-3.0-only
// Canlı uçtan uca dikey dilim (AF_SLICE_LIVE=1): geçici, boş bir UE 5.8 projesi açılır ve AssetForge'un gerçek kod yollarıyla
//   asset (Yerel Model → Unreal Export, Interchange import) → oyun verisi → oynanış şablonları → UMG (HUD, menüler, GameMode)
//   → deneme haritası (NavMesh dahil) → PIE'de oynanış (menü düğmesi, eşya toplama, kapı, kırılma, hasar alanı, düşman)
//   → Win64 paket → paketli oyunun haritayı açması
// denetlenir. Kullanıcının projelerine dokunulmaz: proje AF_SLICE_TMP (varsayılan D:\GameDev, yoksa sistem geçicisi) altında
// kurulur, editör yalnız kendi proje adıyla hedeflenir (FORGE_UE_PROJECT), sonunda kapatılıp silinir (AF_SLICE_KEEP=1: kalsın).
// Hızlı deneme: AF_SLICE_REUSE=<ProjeAdı> açık bir editörü kullanır (açmaz, kapatmaz, paketlemez).
import { spawn, type ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { Runner } from '../src/main/engine/runner'
import { discoverUe, runInUe } from '../src/main/integrations/ue'
import { buildGameplay, exportGameDataToUe } from '../src/main/integrations/ueGame'
import { buildSlice } from '../src/main/integrations/ueSlice'
import { buildUmg } from '../src/main/integrations/ueUmg'
import { runBuild } from '../src/main/release/build'
import { killUnder } from '../src/main/release/launchTest'
import { restrictPluginsToEditor } from '../src/main/release/uePlugins'
import { setSettings } from '../src/main/settings'
import { seedGameData } from '../src/shared/gamedata'
import { assetBaseName, defaultProject } from '../src/shared/templates'
import type { AssetSpec, Job, Pipeline, Project, UiScreen } from '../src/shared/types'
import { writeBoxGlb } from './helpers/glb'
import { editorLog, launchEditor, logReader, UE_ENGINE, writeTempProject } from './helpers/ueTemp'

const LIVE = process.env.AF_SLICE_LIVE === '1'
const REUSE = process.env.AF_SLICE_REUSE ?? ''
const NAME = REUSE || 'AFSliceTest'
const ROOT = '/Game/Slice'
const MAP = `${ROOT}/Maps/L_AF_Slice`
const MIN = 60_000
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const s: { tmp: string; uproject: string; proc: ChildProcess | null; project: Project; afDir: string; log: () => string; pieLog: string } = {
  tmp: '',
  uproject: '',
  proc: null,
  project: null as unknown as Project,
  afDir: '',
  log: () => '',
  pieLog: ''
}

async function py<T = Record<string, unknown>>(code: string, tag = 'OUT', timeoutMs = 2 * MIN): Promise<T> {
  const r = await runInUe(code, timeoutMs)
  const line = r.output.split('\n').find((l) => l.startsWith(`${tag} `))
  if (!line) throw new Error(r.result || r.output.slice(-800) || `${tag} satırı yok`)
  return JSON.parse(line.slice(tag.length + 1)) as T
}

/** waitFor içinde atılırsa beklemeyi hemen bitirir (ör. süreç kapandı) */
class StopWait extends Error {}

async function waitFor<T>(what: string, timeoutMs: number, fn: () => Promise<T | null | undefined | false>, stepMs = 1000): Promise<T> {
  const until = Date.now() + timeoutMs
  let last: unknown = null
  while (Date.now() < until) {
    try {
      const v = await fn()
      if (v) return v
    } catch (e) {
      if (e instanceof StopWait) throw new Error(`${what}: ${e.message}`, { cause: e })
      last = e
    }
    await sleep(stepMs)
  }
  throw new Error(`${what}: zaman aşımı${last ? ` (${(last as Error).message})` : ''}`)
}

const scr = (id: string, name: string, layer: UiScreen['layer'], widgets: UiScreen['widgets'], next: string[] = []): UiScreen => ({ id, name, purpose: '', when: '', layer, widgets, next })

function sliceProject(): Project {
  const p = defaultProject('Dikey Dilim')
  p.bible.projectName = 'Dikey Dilim'
  p.bible.technical.ueContentRoot = ROOT
  p.assets = [
    { id: 'PRP01', name: 'Wooden Crate', kind: 'model', category: 'Props', subcategory: '', description: 'ahşap sandık', extra: {} } as unknown as AssetSpec,
    { id: 'CR01', name: 'Mağara Örümceği', kind: 'creature', category: 'Creatures', subcategory: '', description: '', extra: {} } as unknown as AssetSpec
  ]
  p.gameData = seedGameData(p)
  p.design = {
    ...(p.design ?? { pitch: '', fantasy: '', audience: '', pillars: [], mechanics: [], loops: [], story: { premise: '', themes: [], acts: [], characters: [] } }),
    screens: [
      scr(
        'm',
        'Ana Menü',
        'menu',
        [
          { type: 'button', label: 'Yeni Oyun', binding: '' },
          { type: 'button', label: 'Çıkış', binding: '' }
        ],
        ['h']
      ),
      scr(
        'h',
        'Oyun HUD',
        'hud',
        [
          { type: 'bar', label: 'Can', binding: 'Player.Health' },
          { type: 'text', label: 'Puan', binding: 'Player.Score' }
        ],
        ['p']
      ),
      scr(
        'p',
        'Duraklatma',
        'popup',
        [
          { type: 'button', label: 'Devam', binding: '' },
          { type: 'button', label: 'Ana menüye dön', binding: '' }
        ],
        ['m']
      )
    ]
  }
  return p
}

// PIE dünyasının durumu ve oynanış adımları (STEP)
const PIE_PY = `import json, unreal
w = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_game_world()
gs = unreal.GameplayStatics
o = {"pie": unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).is_in_play_in_editor(), "world": w.get_path_name() if w else None}
def of(name):
    return [a for a in gs.get_all_actors_of_class(w, unreal.Actor) if a.get_class().get_name() == name + "_C"]
if w:
    pawn = gs.get_player_pawn(w, 0)
    pc = gs.get_player_controller(w, 0)
    o["pawn"] = pawn.get_class().get_name() if pawn else None
    o["gm"] = gs.get_game_mode(w).get_class().get_name() if gs.get_game_mode(w) else None
    o["hud"] = pc.get_hud().get_class().get_name() if pc and pc.get_hud() else None
    o["paused"] = gs.is_game_paused(w)
    o["widgets"] = sorted(x.get_class().get_name() for x in unreal.WidgetLibrary.get_all_widgets_of_class(w, unreal.UserWidget, True))
    o["counts"] = {n: len(of(n)) for n in ("BP_AF_Pickup", "BP_AF_Breakable", "BP_AF_Door", "BP_AF_DamageZone", "BP_AF_EnemyBase")}
    enemy = (of("BP_AF_EnemyBase") or [None])[0]
    if enemy:
        l = enemy.get_actor_location()
        o["enemy"] = {"x": l.x, "y": l.y, "hp": enemy.get_editor_property("Health"), "state": enemy.get_editor_property("State")}
    door = (of("BP_AF_Door") or [None])[0]
    if door:
        dc = [c for c in door.get_components_by_class(unreal.StaticMeshComponent) if c.get_name() == "Door"][0]
        o["door"] = {"yaw": dc.get_editor_property("relative_rotation").yaw, "open": door.get_editor_property("IsOpen")}
    step = globals().get("STEP", "")
    if step == "start":
        menu = [x for x in unreal.WidgetLibrary.get_all_widgets_of_class(w, unreal.UserWidget, True) if x.get_class().get_name() == "WBP_AF_AnaMenu_C"][0]
        menu.get_editor_property("Btn_YeniOyun").on_clicked.broadcast()
    elif step == "pickup":
        pawn.set_actor_location(of("BP_AF_Pickup")[0].get_actor_location(), False, True)
    elif step == "door":
        pawn.set_actor_location(unreal.Vector(-120.0, 0.0, 100.0), False, True)
    elif step == "break":
        gs.apply_damage(of("BP_AF_Breakable")[0], 100.0, None, None, unreal.DamageType)
    elif step == "zone":
        enemy.set_actor_location(of("BP_AF_DamageZone")[0].get_actor_location(), False, True)
print("PIE " + json.dumps(o))
`
type PieState = {
  pie: boolean
  world: string | null
  pawn?: string
  gm?: string
  hud?: string
  paused?: boolean
  widgets?: string[]
  counts?: Record<string, number>
  enemy?: { x: number; y: number; hp: number; state: number }
  door?: { yaw: number; open: boolean }
}
const pie = (step = '') => py<PieState>(`STEP = ${JSON.stringify(step)}\n${PIE_PY}`, 'PIE')

describe.skipIf(!LIVE)('canlı dikey dilim (geçici Unreal projesi)', () => {
  beforeAll(async () => {
    setSettings({ ueMcpUrl: '' }) // test ayarları geçici klasörde; MCP yedeği başka bir editöre gitmesin
    process.env.FORGE_UE_PROJECT = NAME
    s.project = sliceProject()
    const base = process.env.AF_SLICE_TMP || (fs.existsSync('D:\\GameDev') ? 'D:\\GameDev' : os.tmpdir())
    s.tmp = fs.mkdtempSync(path.join(base, 'af-slice-'))
    s.afDir = path.join(s.tmp, 'af')
    fs.mkdirSync(s.afDir, { recursive: true })
    if (REUSE) {
      // yalnız bu testin geçici projeleri: /Game/Slice silinip baştan kurulur
      if (!REUSE.startsWith('AFSlice')) throw new Error('AF_SLICE_REUSE yalnız AFSlice* adlı geçici projeler için')
      const info = await py<{ uproject: string }>(`import json, unreal
P = unreal.Paths
les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
if les.is_in_play_in_editor():
    les.editor_request_end_play()
les.load_level("/Engine/Maps/Templates/Template_Default")
eal = unreal.EditorAssetLibrary
for _ in range(2):
    objs = [o for o in (unreal.load_asset(p.split(".")[0]) for p in eal.list_assets("${ROOT}", recursive=True, include_folder=False)) if o]
    if objs:
        eal.delete_loaded_assets(objs)
    objs = None
    eal.delete_directory("${ROOT}")
print("OUT " + json.dumps({"uproject": P.convert_relative_path_to_full(P.get_project_file_path())}))`)
      s.uproject = path.normalize(info.uproject)
    } else {
      s.uproject = writeTempProject(s.tmp, NAME)
      s.proc = launchEditor(s.uproject)
      console.log(`[slice] editör açılıyor: ${s.uproject} (pid ${s.proc.pid})`)
    }
    s.log = logReader(editorLog(s.uproject))
    await waitFor(
      'editör Remote Execution',
      25 * MIN,
      async () => {
        if (s.proc && s.proc.exitCode !== null) throw new Error(`editör kapandı (kod ${s.proc.exitCode})`)
        return (await discoverUe(1200)).some((n) => n.projectName === NAME)
      },
      3000
    )
    s.log() // açılış günlüğü atlanır
  }, 30 * MIN)

  // hangi adım asset'leri kaydedilmemiş bırakıyor (derleme diskteki hâli kullanır)
  afterEach(async (ctx) => {
    const d = await py<string[]>(
      `import json, unreal
print("OUT " + json.dumps([p.get_name() for p in unreal.EditorLoadingAndSavingUtils.get_dirty_content_packages() if p.get_name().startswith("${ROOT}")]))`
    ).catch(() => null)
    console.log(`[dirty] ${ctx.task.name.slice(0, 40)}: ${JSON.stringify(d)}`)
  })

  afterAll(async () => {
    if (!REUSE) {
      await runInUe('import unreal\nunreal.SystemLibrary.quit_editor()', 30_000).catch(() => undefined)
      const t = Date.now()
      while (s.proc && s.proc.exitCode === null && Date.now() - t < 90_000) await sleep(1000)
      if (s.proc && s.proc.exitCode === null) s.proc.kill()
      await sleep(2000)
    }
    delete process.env.FORGE_UE_PROJECT
    if (process.env.AF_SLICE_KEEP !== '1') fs.rmSync(s.tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 1000 })
    else console.log(`[slice] geçici klasör duruyor: ${s.tmp}`)
  }, 5 * MIN)

  it(
    'asset: Yerel Model → Unreal Export, açık editöre import',
    async () => {
      const glb = writeBoxGlb(path.join(s.tmp, 'crate.glb'))
      const pipeline: Pipeline = {
        id: 'slice-import',
        name: 'Yerel model → Unreal',
        description: '',
        nodes: [
          { id: 'asset', type: 'asset.input', position: { x: 0, y: 0 }, params: {} },
          { id: 'model', type: 'model.file', position: { x: 0, y: 100 }, params: { file: glb } },
          { id: 'ue', type: 'export.ue', position: { x: 300, y: 100 }, params: { auto_import: true } }
        ],
        edges: [{ id: 'e1', source: 'model', sourceHandle: 'model', target: 'ue', targetHandle: 'subject' }]
      }
      s.project.pipelines = [pipeline]
      const job = await new Promise<Job>((resolve) => {
        const r = new Runner(() => undefined, { concurrency: () => 1, parallelSteps: () => 1, useCache: () => false })
        r.onFinish(resolve)
        r.start(s.project, s.afDir, pipeline.id, ['PRP01'])
      })
      const logs = [...Object.values(job.nodes).flatMap((n) => n.logs), ...job.warnings].join('\n')
      console.log(logs)
      expect(job.status, job.error).toBe('done')
      expect(logs).not.toMatch(/import hatası|import error|yapılamadı|beklenen yerde değil/i)
      const name = `SM_${assetBaseName(s.project.assets[0])}`
      const mesh = await py<{
        exists: boolean
        verts: number
        lods: number
        hulls: number
        material: string
        size: number[]
        folders: string[]
        pipeline: boolean[]
        dirty: string[]
        dirtyProps: string[]
      }>(`import json, unreal
sm = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
eal = unreal.EditorAssetLibrary
m = unreal.load_asset("${ROOT}/Props/${name}")
o = {"exists": isinstance(m, unreal.StaticMesh), "verts": 0, "lods": 0, "hulls": 0, "material": "", "size": []}
if o["exists"]:
    o["verts"] = sm.get_number_verts(m, 0)
    o["lods"] = sm.get_lod_count(m)
    o["hulls"] = sm.get_simple_collision_count(m) + sm.get_convex_collision_count(m)
    mat = m.get_material(0)
    o["material"] = mat.get_path_name().split(".")[0] if mat else ""
    e = m.get_bounds().box_extent
    o["size"] = [round(e.x * 2), round(e.y * 2), round(e.z * 2)]
o["folders"] = [p for p in eal.list_assets("${ROOT}/Props", recursive=True, include_folder=True) if p.endswith("/")]
g = unreal.load_asset("/Interchange/Pipelines/DefaultGLTFAssetsPipeline")
o["pipeline"] = [g.get_editor_property("scene_name_sub_folder"), g.get_editor_property("asset_type_sub_folders")] if g else []
o["dirty"] = [p.get_name() for p in unreal.EditorLoadingAndSavingUtils.get_dirty_content_packages() if p.get_name().startswith("/Interchange")]
o["dirtyProps"] = [p.get_name() for p in unreal.EditorLoadingAndSavingUtils.get_dirty_content_packages() if p.get_name().startswith("${ROOT}/Props")]
print("OUT " + json.dumps(o))`)
      console.log(`[slice] ${name}: ${JSON.stringify(mesh)}`)
      // UE 5.8 glTF varsayılanı alt klasör açardı (SM_X/StaticMeshes/SM_X): mesh beklenen yerde, kurulum uygulanmış
      expect(mesh.exists).toBe(true)
      expect(mesh.folders).toEqual([])
      expect(mesh.verts).toBeGreaterThan(0)
      expect(mesh.lods).toBe(4)
      expect(mesh.hulls).toBeGreaterThan(0)
      // GLB'deki "CrateMat" asset'e özgü ada döner
      expect(mesh.material).toBe(`${ROOT}/Props/M_${assetBaseName(s.project.assets[0])}`)
      // motorun glTF pipeline'ı eski haline döner ve kirli işaretlenmez
      expect(mesh.pipeline).toEqual([true, true])
      expect(mesh.dirty).toEqual([])
      // içe aktarılan materyal / mesh diskte (derleme diskteki hâli kullanır)
      expect(mesh.dirtyProps).toEqual([])
      // 0,8 m'lik sandık Unreal'da ~80 cm
      for (const d of mesh.size) expect(d).toBeGreaterThan(60)
      for (const d of mesh.size) expect(d).toBeLessThan(100)
    },
    10 * MIN
  )

  it(
    'oyun verisi ve oynanış şablonları kurulur, derlenir',
    async () => {
      const gd = await exportGameDataToUe(s.project)
      expect(gd.errors).toEqual([])
      expect(gd.via).toBe('remote')
      const gp = await buildGameplay(s.project)
      expect(gp.errors).toEqual([])
      expect(gp.blueprints).toHaveLength(5)
      for (const b of gp.blueprints) expect(b.compile, b.name).toMatch(/UP_TO_DATE/)
    },
    15 * MIN
  )

  it(
    'UMG: menü, HUD, duraklatma, BP_AF_HUD ve BP_AF_GameMode',
    async () => {
      const r = await buildUmg(s.project)
      expect(r.errors).toEqual([])
      expect(r.widgets.map((w) => w.status)).toEqual(['created', 'created', 'created'])
      expect(r.game_mode).toMatchObject({ path: `${ROOT}/UI/BP_AF_GameMode`, status: 'created' })
    },
    10 * MIN
  )

  it(
    'deneme haritası: yerleşim, NavMesh, GameMode, açılış haritası',
    async () => {
      const r = await buildSlice(s.project, { defaultMap: true })
      console.log(`[slice] ${JSON.stringify(r)}`)
      expect(r.errors).toEqual([])
      expect(r.status).toBe('created')
      expect(r.nav).toBe(true)
      expect(r.actors).toEqual({ BP_AF_Pickup: 3, BP_AF_Breakable: 2, BP_AF_Door: 1, BP_AF_DamageZone: 1, BP_AF_EnemyBase: 1 })
      expect(r.game_mode).toBe(`${ROOT}/UI/BP_AF_GameMode.BP_AF_GameMode_C`)
      // import edilen sandık kırılabilir objenin görünümü olur
      expect(r.notes.join('\n')).toContain(`${ROOT}/Props/SM_${assetBaseName(s.project.assets[0])}`)
      const ini = fs.readFileSync(path.join(path.dirname(s.uproject), 'Config', 'DefaultEngine.ini'), 'utf8')
      expect(ini).toContain(`GameDefaultMap=${MAP}.L_AF_Slice`)
      expect(ini).toContain('bRemoteExecution=True')
      // yeniden kurulum: yalnız AF_Slice aktörleri yenilenir, sayılar aynı kalır
      const again = await buildSlice(s.project)
      expect(again.status).toBe('updated')
      expect(again.actors).toEqual(r.actors)
      expect(again.nav).toBe(true)
    },
    10 * MIN
  )

  it(
    'PIE: ana menü → Yeni Oyun, eşya, kapı, kırılma, hasar alanı, düşman devriyesi; günlükte Blueprint hatası yok',
    async () => {
      s.log()
      await py('import json, unreal\nunreal.get_editor_subsystem(unreal.LevelEditorSubsystem).editor_request_begin_play()\nprint("OUT {}")')
      try {
        const st = await waitFor('PIE başlaması', 2 * MIN, async () => {
          const x = await pie()
          return x.pawn ? x : null
        })
        console.log(`[pie] ${JSON.stringify(st)}`)
        expect(st.world).toMatch(/UEDPIE_\d+_L_AF_Slice/)
        expect(st.gm).toBe('BP_AF_GameMode_C')
        expect(st.hud).toBe('BP_AF_HUD_C')
        expect(st.widgets).toEqual(['WBP_AF_AnaMenu_C', 'WBP_AF_OyunHUD_C'])
        expect(st.paused).toBe(true)
        expect(st.counts).toEqual({ BP_AF_Pickup: 3, BP_AF_Breakable: 2, BP_AF_Door: 1, BP_AF_DamageZone: 1, BP_AF_EnemyBase: 1 })

        await pie('start')
        const started = await waitFor('menü kapanır, oyun sürer', 20_000, async () => {
          const x = await pie()
          return !x.paused && !x.widgets?.includes('WBP_AF_AnaMenu_C') ? x : null
        })
        expect(started.widgets).toEqual(['WBP_AF_OyunHUD_C'])
        const home = started.enemy!

        await pie('pickup')
        await waitFor('eşya toplanır', 15_000, async () => (await pie()).counts?.BP_AF_Pickup === 2)

        await pie('door')
        const door = await waitFor('kapı açılır', 15_000, async () => {
          const x = await pie()
          return x.door && x.door.open && x.door.yaw > 60 ? x.door : null
        })
        console.log(`[pie] kapı ${JSON.stringify(door)}`)

        await pie('break')
        await waitFor('obje kırılır', 15_000, async () => (await pie()).counts?.BP_AF_Breakable === 1)

        // düşman NavMesh üzerinde devriye gezer (ya da kovalar): yeri değişir
        const moved = await waitFor('düşman hareket eder', 30_000, async () => {
          const e = (await pie()).enemy
          return e && Math.hypot(e.x - home.x, e.y - home.y) > 100 ? e : null
        })
        console.log(`[pie] düşman ${JSON.stringify(home)} → ${JSON.stringify(moved)}`)

        await pie('zone')
        const hurt = await waitFor('hasar alanı düşmana hasar verir', 15_000, async () => {
          const e = (await pie()).enemy
          return e && e.hp < home.hp ? e : null
        })
        console.log(`[pie] hasar ${JSON.stringify(hurt)}`)
      } finally {
        await py('import json, unreal\nunreal.get_editor_subsystem(unreal.LevelEditorSubsystem).editor_request_end_play()\nprint("OUT {}")').catch(() => undefined)
        await waitFor('PIE durur', MIN, async () => !(await pie()).pie).catch(() => undefined)
        s.pieLog = s.log()
      }
      const lines = s.pieLog.split(/\r?\n/)
      expect(
        lines.some((l) => /Eşya alındı/.test(l)),
        'eşya mesajı (PrintString) günlükte'
      ).toBe(true)
      const bad = lines.filter((l) => /Accessed None|Blueprint Runtime Error|LogScript: (Warning|Error)|AttachTo: .* Aborting|Infinite loop/.test(l))
      expect(bad).toEqual([])
    },
    10 * MIN
  )

  it.skipIf(!!REUSE)(
    'paket: Win64 Development derlemesi açık editörle; paketli oyun deneme haritasını ve GameMode’u açar',
    async () => {
      const build = async () => {
        const stages: string[] = []
        const r = await runBuild(
          s.project,
          s.afDir,
          { uproject: s.uproject, engineDir: UE_ENGINE },
          { config: 'Development', version: '', clean: false, zip: false },
          (l) => /BUILD (SUCCESSFUL|FAILED)|ExitCode=|Error:|\[AssetForge\] (?!")/.test(l) && console.log(`[uat] ${l.slice(0, 300)}`),
          (st) => stages.push(st)
        )
        console.log(
          `[build] ${JSON.stringify({ ok: r.ok, stages, exe: r.exe, mb: Math.round(r.bytes / 1048576), seconds: r.seconds, launch: r.launch, plugins: r.pluginIssues?.map((i) => i.chain.join('>')), warnings: r.warnings, errors: r.errors.slice(-5) })}`
        )
        return { r, stages }
      }
      // 1) Toolset eklentileri (ve bu makinede Fab'den kurulu Cargo) .uproject'te oyun için de açık: UE 5.8'de paketli oyun
      // açılışta düşer. Derleme, UBT makbuzu yazılınca pişirmeye girmeden durmalı ve düzeltilebilir sorunları söylemeli.
      const first = await build()
      expect(first.r.ok).toBe(false)
      expect(first.stages).not.toContain('launch')
      const issues = first.r.pluginIssues ?? []
      expect(issues.map((i) => i.plugin)).toEqual(expect.arrayContaining(['EditorToolset', 'UMGToolSet']))
      expect(issues.every((i) => i.editorOnly)).toBe(true)
      // 2) "`.uproject`'i düzelt" düğmesi
      const fix = restrictPluginsToEditor(s.uproject, [...new Set(issues.map((i) => i.plugin))])
      console.log(`[fix] ${JSON.stringify(fix)}`)
      expect(fs.existsSync(fix.backup)).toBe(true)
      // 3) yeniden derleme: açılış denemesi haritayı ve GameMode'u görür
      const { r, stages } = await build()
      expect(r.ok).toBe(true)
      expect(stages).toContain('launch')
      expect(r.launch).toMatchObject({ ok: true, gameMode: 'BP_AF_GameMode_C' })
      expect(r.launch?.map).toMatch(/L_AF_Slice$/)
      expect(r.exe).toBe(`${NAME}.exe`)
      const gameLog = path.join(r.gameDir, NAME, 'Saved', 'Logs', `${NAME}.log`)
      fs.rmSync(gameLog, { force: true })
      const game = spawn(path.join(r.gameDir, r.exe!), ['-windowed', '-ResX=960', '-ResY=540', '-unattended', '-NoSound'], { stdio: 'ignore' })
      try {
        const text = await waitFor(
          'paketli oyun haritayı açar',
          3 * MIN,
          async () => {
            if (game.exitCode !== null) {
              const t = fs.existsSync(gameLog) ? fs.readFileSync(gameLog, 'utf8') : '(günlük yok)'
              const tail = t.split(/\r?\n/).slice(-60).join('\n')
              console.log(`[game] kapandı, kod ${game.exitCode}; günlük sonu:\n${tail}`)
              throw new StopWait(`oyun kapandı (kod ${game.exitCode})`)
            }
            const t = fs.existsSync(gameLog) ? fs.readFileSync(gameLog, 'utf8') : ''
            return /L_AF_Slice/.test(t) && /BP_AF_GameMode_C/.test(t) ? t : null
          },
          2000
        )
        await sleep(8000)
        const all = fs.readFileSync(gameLog, 'utf8')
        console.log(
          `[game] ${all
            .split(/\r?\n/)
            .filter((l) => /LoadMap|Game class is|Browse:|Fatal|Error/.test(l))
            .slice(0, 12)
            .join('\n')}`
        )
        expect(text).toMatch(/BP_AF_GameMode_C/)
        expect(game.exitCode).toBeNull()
        expect(all).not.toMatch(/Fatal error|Assertion failed|Unhandled Exception/)
        expect(all.split(/\r?\n/).filter((l) => /Accessed None|Blueprint Runtime Error/.test(l))).toEqual([])
      } finally {
        game.kill()
        // başlatıcının açtığı asıl oyun süreci de kapanmalı (yoksa geçici klasör silinemez)
        await killUnder(r.gameDir)
      }
    },
    60 * MIN
  )
})
