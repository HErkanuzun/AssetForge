// SPDX-License-Identifier: AGPL-3.0-only
// Canlı içerik turu (AF_CONTENT_LIVE=1): Unreal Export düğümünün her içerik türü, gerçek dosyalarla geçici ve boş bir UE 5.8
// projesine kurulur ve sonuç asset'ler editörde denetlenir: efekt varyasyonları (MetaSound), konuşma (altyazı), döngülü müzik,
// uyarlanabilir müzik (State), motor sesi (RPM), VFX flipbook (MI + Niagara, MCP üzerinden), 9-slice UI ve ikonlar, Paper2D
// sprite / tileset, PBR materyal, iskeletli karakter (LOD + IK Rig), modüler kit ve arazi.
// Kullanıcının projelerine dokunulmaz: proje AF_UE_TMP (varsayılan D:\GameDev) altında kurulur, editör kendi proje adıyla ve
// kendi MCP portuyla hedeflenir, sonunda kapatılıp silinir (AF_CONTENT_KEEP=1: kalsın).
import fs from 'node:fs'
import path from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { getExecutor } from '../src/main/engine/executors'
import { ueTool } from '../src/main/integrations/ue'
import { applyEnvironment } from '../src/main/world/env'
import { runScatter } from '../src/main/world/scatter'
import { assetBaseName, defaultBible, defaultProject } from '../src/shared/templates'
import type { Artifact, AssetSpec, Job, Region, TerrainMeta } from '../src/shared/types'
import { writeBoxGlb, writeSkinnedGlb } from './helpers/glb'
import { atlasPx, buttonPx, writeGrayPng16, writePng, writeWav } from './helpers/media'
import { closeTempEditor, dirtyUnder, MCP_ONLY, MIN, openTempEditor, py, type UeSession } from './helpers/ueSession'
import { UE_59 } from './helpers/ueTemp'

const LIVE = process.env.AF_CONTENT_LIVE === '1'
const NAME = 'AFContentTest'
const ROOT = '/Game/AFC'
const MCP_PORT = Number(process.env.AF_CONTENT_MCP_PORT || 8131)

let s: UeSession | undefined
let files = ''
let afDir = ''
const bible = defaultBible()
bible.technical.ueContentRoot = ROOT
bible.technical.ueLayout = 'classic' // aşağıdaki yollar tür klasörlerine göre; düzenli düzen: ueLayout.live.test.ts

type Info = Record<string, unknown> & { class: string }

/** Asset'lerin türüne göre özellikleri (yoksa null) */
async function info(paths: string[]): Promise<Record<string, Info | null>> {
  return py<Record<string, Info | null>>(`import json, unreal
PATHS = ${JSON.stringify(paths)}
eal = unreal.EditorAssetLibrary
def nm(o):
    return o.get_name() if o else None
def en(v):
    return getattr(v, "name", str(v))
def ep(o, k):
    try:
        return o.get_editor_property(k)
    except Exception as e:
        return "ERR " + str(e)[:80]
out = {}
for p in PATHS:
    if not eal.does_asset_exist(p):
        out[p] = None
        continue
    a = unreal.load_asset(p)
    d = {"class": a.get_class().get_name()}
    if isinstance(a, unreal.SoundWave):
        d.update(sound_class=nm(ep(a, "sound_class_object")), attenuation=nm(ep(a, "attenuation_settings")), looping=ep(a, "looping"), subtitles=[str(c.get_editor_property("text")) for c in (ep(a, "subtitles") or [])], duration=round(float(ep(a, "duration")), 2), channels=ep(a, "num_channels"))
    elif isinstance(a, unreal.Texture2D):
        d.update(lod_group=en(ep(a, "lod_group")), compression=en(ep(a, "compression_settings")), mips=en(ep(a, "mip_gen_settings")), filter=en(ep(a, "filter")), srgb=ep(a, "srgb"), size=[a.blueprint_get_size_x(), a.blueprint_get_size_y()])
    elif isinstance(a, unreal.MaterialInstanceConstant):
        d["parent"] = nm(ep(a, "parent"))
        d["textures"] = {str(x.parameter_info.name): nm(x.parameter_value) for x in ep(a, "texture_parameter_values")}
        d["scalars"] = {str(x.parameter_info.name): x.parameter_value for x in ep(a, "scalar_parameter_values")}
    elif isinstance(a, unreal.Material):
        d.update(blend=en(ep(a, "blend_mode")), shading=en(ep(a, "shading_model")), niagara=ep(a, "used_with_niagara_sprites"))
    elif isinstance(a, unreal.SlateBrushAsset):
        b = ep(a, "brush")
        m = b.get_editor_property("margin")
        d.update(draw_as=en(b.get_editor_property("draw_as")), margin=[round(m.left, 3), round(m.top, 3), round(m.right, 3), round(m.bottom, 3)], resource=nm(b.get_editor_property("resource_object")))
    elif isinstance(a, unreal.PaperTileSet):
        t = ep(a, "tile_size")
        d.update(tile=[t.x, t.y], sheet=nm(ep(a, "tile_sheet")))
    elif isinstance(a, unreal.PaperSprite):
        dim = ep(a, "source_dimension")
        st = ep(a, "source_texture")
        d.update(texture=nm(st.get_asset() if hasattr(st, "get_asset") else st), size=[round(dim.x), round(dim.y)])
    elif isinstance(a, unreal.SkeletalMesh):
        sub = unreal.get_editor_subsystem(unreal.SkeletalMeshEditorSubsystem)
        d.update(skeleton=nm(ep(a, "skeleton")), lods=sub.get_lod_count(a), verts=sub.get_num_verts(a, 0), physics=nm(ep(a, "physics_asset")), lod_settings=nm(ep(a, "lod_settings")), materials=[nm(m.get_editor_property("material_interface")) for m in ep(a, "materials")])
    elif isinstance(a, unreal.StaticMesh):
        sm = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
        body = ep(a, "body_setup")
        d.update(nanite=ep(a, "nanite_settings").get_editor_property("enabled"), lods=sm.get_lod_count(a), hulls=sm.get_simple_collision_count(a) + sm.get_convex_collision_count(a), trace=en(ep(body, "collision_trace_flag")) if body else None, material=nm(a.get_material(0)))
    elif isinstance(a, unreal.IKRigDefinition):
        c = unreal.IKRigController.get_controller(a)
        d.update(mesh=nm(c.get_skeletal_mesh()), chains=len(c.get_retarget_chains()))
    out[p] = d
print("OUT " + json.dumps(out, default=str))`)
}

function asset(id: string, name: string, kind: string, category: string): AssetSpec {
  return { id, name, kind, category, subcategory: '', description: '', extra: {} } as unknown as AssetSpec
}

/** Unreal Export düğümünü gerçek editöre karşı çalıştırır */
async function exportUe(a: AssetSpec, subject: Artifact, params: Record<string, string | number | boolean> = {}) {
  const logs: string[] = []
  const warns: string[] = []
  const ctx = {
    job: { id: `j_${a.id}` } as Job,
    nodeId: 'ue',
    asset: a,
    bible,
    projectDir: afDir,
    dir: afDir,
    feedback: [],
    signal: new AbortController().signal,
    log: (m: string) => logs.push(m),
    warn: (m: string) => warns.push(m),
    progress: () => undefined,
    cost: () => undefined
  }
  await getExecutor('export.ue')(ctx, { auto_import: true, ...params }, { subject })
  const all = [...logs, ...warns.map((w) => `UYARI ${w}`)].join('\n')
  console.log(`[${a.id}]\n${all}`)
  return { logs, warns, all }
}

const f = (name: string) => path.join(files, name)
const base = (a: AssetSpec) => assetBaseName(a)
// ses kurulumundaki "kurulamadı / eklenemedi / atlandı" notları başarısızlıktır (iş uyarısı olmadan not düşülür)
const FAILED = /kurulamadı|eklenemedi|oluşturulamadı|içe aktarılamadı|üretilemedi|could not|failed/i

describe.skipIf(!LIVE)('canlı içerik turu (geçici Unreal projesi)', () => {
  beforeAll(async () => {
    s = await openTempEditor(NAME, { prefix: 'af-content-', plugins: ['NiagaraToolsets'], mcpPort: MCP_PORT })
    files = path.join(s.tmp, 'files')
    afDir = path.join(s.tmp, 'af')
    fs.mkdirSync(files, { recursive: true })
    fs.mkdirSync(afDir, { recursive: true })
  }, 30 * MIN)

  afterEach(async (ctx) => {
    const d = await dirtyUnder(ROOT).catch(() => null)
    console.log(`[dirty] ${ctx.task.name.slice(0, 40)}: ${JSON.stringify(d)}`)
  })

  afterAll(async () => {
    await closeTempEditor(s, process.env.AF_CONTENT_KEEP === '1')
  }, 5 * MIN)

  it(
    'ses: efekt varyasyonları → SoundWave’ler + rastgele seçen MetaSound',
    async () => {
      const a = asset('SFX01', 'Footstep Stone', 'sfx', 'Audio')
      const names = [1, 2, 3].map((i) => `S_${base(a)}_0${i}`)
      const wavs = names.map((n, i) => writeWav(f(`${n}.wav`), 0.35, 180 + i * 40))
      const r = await exportUe(a, { kind: 'audio', files: wavs, meta: { purpose: 'sfx' } })
      expect(r.warns).toEqual([])
      expect(r.all).not.toMatch(FAILED)
      const dest = `${ROOT}/Audio`
      const inf = await info([...names.map((n) => `${dest}/${n}`), `${dest}/MS_${base(a)}`])
      for (const n of names) expect(inf[`${dest}/${n}`]).toMatchObject({ class: 'SoundWave', sound_class: 'SC_SFX', attenuation: 'ATT_SFX', looping: false })
      expect(inf[`${dest}/MS_${base(a)}`]?.class).toBe('MetaSoundSource')
    },
    10 * MIN
  )

  it(
    'ses: konuşma satırı → ses sınıfı, 3B ses ve altyazı',
    async () => {
      const a = asset('VO01', 'Guard Line 1', 'voice', 'Audio')
      const n = `S_${base(a)}`
      const r = await exportUe(a, { kind: 'audio', files: [writeWav(f(`${n}.wav`), 1.2, 220)], meta: { purpose: 'voice', text: 'Dur! Kimsin sen?', character: 'Muhafız' } })
      expect(r.warns).toEqual([])
      expect(r.all).not.toMatch(FAILED)
      const p = `${ROOT}/Audio/${n}`
      expect((await info([p]))[p]).toMatchObject({ class: 'SoundWave', sound_class: 'SC_Voice', attenuation: 'ATT_Voice', subtitles: ['Dur! Kimsin sen?'] })
    },
    10 * MIN
  )

  it(
    'müzik: döngülü stereo parça → SC_Music, 2B, döngü',
    async () => {
      const a = asset('MUS01', 'Forest Theme', 'music', 'Music')
      const n = `S_MUS_${base(a)}`
      const r = await exportUe(a, { kind: 'audio', files: [writeWav(f(`${n}.wav`), 4, 330, { stereo: true })], meta: { purpose: 'music', loop: true, bpm: 90 } })
      expect(r.warns).toEqual([])
      const p = `${ROOT}/Music/${n}`
      expect((await info([p]))[p]).toMatchObject({ class: 'SoundWave', sound_class: 'SC_Music', attenuation: null, looping: true, channels: 2 })
    },
    10 * MIN
  )

  it(
    'uyarlanabilir müzik: 3 durum döngüsü → State girişli MetaSound',
    async () => {
      const a = asset('MUS02', 'Cave Combat', 'music', 'Music')
      const labels = ['keşif', 'gerilim', 'savaş']
      const states = labels.map((label, i) => ({ file: writeWav(f(`cave_${i}.wav`), 4, 220 + i * 55, { stereo: true }), label }))
      const r = await exportUe(a, { kind: 'musicset', states, meta: { purpose: 'music', bpm: 100 } })
      expect(r.warns).toEqual([])
      expect(r.all).toMatch(/uyarlanabilir müzik: State/)
      expect(r.all).not.toMatch(FAILED)
      const dest = `${ROOT}/Music`
      const waves = labels.map((_, i) => `${dest}/States/S_MUS_${base(a)}_S${i}`)
      const inf = await info([...waves, `${dest}/MS_MUS_${base(a)}`])
      for (const w of waves) expect(inf[w]).toMatchObject({ class: 'SoundWave', sound_class: 'SC_Music', looping: true })
      expect(inf[`${dest}/MS_MUS_${base(a)}`]?.class).toBe('MetaSoundSource')
    },
    10 * MIN
  )

  it(
    'motor sesi: 3 devir katmanı → RPM / Throttle girişli MetaSound',
    async () => {
      const a = asset('ENG01', 'Rally Engine', 'sfx', 'Vehicles')
      const rpm = [1000, 2500, 4500]
      const layers = rpm.map((baseRpm, i) => ({ file: writeWav(f(`eng_${i}.wav`), 2, 60 + i * 50), baseRpm, label: `${baseRpm} rpm` }))
      const r = await exportUe(a, { kind: 'audioset', layers, dynamic: { type: 'engine', layers: 3, idleRpm: 900, maxRpm: 6000, engine: 'inline-4 petrol' } })
      expect(r.warns).toEqual([])
      expect(r.all).toMatch(/MetaSound: 3 devir katmanı/)
      const dest = `${ROOT}/Vehicles`
      const inf = await info([...rpm.map((_, i) => `${dest}/Layers/SW_${base(a)}_L${i}`), `${dest}/MS_${base(a)}`])
      for (let i = 0; i < rpm.length; i++) expect(inf[`${dest}/Layers/SW_${base(a)}_L${i}`]).toMatchObject({ class: 'SoundWave', looping: true })
      expect(inf[`${dest}/MS_${base(a)}`]?.class).toBe('MetaSoundSource')
    },
    10 * MIN
  )

  it(
    'VFX: flipbook atlası → doku + parçacık materyali + Niagara sistemi (emitter MCP ile)',
    async () => {
      const a = asset('FX01', 'Torch Flame', 'vfx', 'FX')
      const png = writePng(f('flame.png'), 512, 512, atlasPx(512, 4, 4))
      const r = await exportUe(a, { kind: 'image', files: [png], flipbook: { rows: 4, cols: 4, frames: 16, blend: 'additive', behavior: 'loop', loop: true, loops: 1 } })
      expect(r.warns).toEqual([])
      expect(r.all).not.toMatch(FAILED)
      const dest = `${ROOT}/FX`
      const b = base(a)
      const inf = await info([`${dest}/T_${b}_Flipbook`, `${dest}/MI_${b}`, `${dest}/NS_${b}`, `${ROOT}/_Forge/Materials/M_AF_FX_Additive`])
      expect(inf[`${dest}/T_${b}_Flipbook`]).toMatchObject({ class: 'Texture2D', lod_group: 'TEXTUREGROUP_EFFECTS', size: [512, 512] })
      expect(inf[`${dest}/MI_${b}`]).toMatchObject({ parent: 'M_AF_FX_Additive', textures: { Atlas: `T_${b}_Flipbook` }, scalars: { Rows: 4, Cols: 4, Loops: 1 } })
      expect(inf[`${ROOT}/_Forge/Materials/M_AF_FX_Additive`]).toMatchObject({ blend: 'BLEND_ADDITIVE', shading: 'MSM_UNLIT', niagara: true })
      expect(inf[`${dest}/NS_${b}`]?.class).toBe('NiagaraSystem')
      // emitter MCP araç setiyle eklendi (aksi halde "Niagara emitter’ı kurulamadı" uyarısı)
      expect(r.logs.some((l) => /✓/.test(l) && /emitter|Emitter|renderer|Renderer/.test(l))).toBe(true)
      if (UE_59) {
        const ns = `${dest}/NS_${b}`
        const d = await ueTool('NiagaraToolsets.NiagaraToolset_System', 'GetRendererData', { rendererRef: { system: { refPath: `${ns}.NS_${b}` }, emitterName: b, rendererIndex: 0 } })
        expect(JSON.stringify(d)).toContain(`MI_${b}`)
      }
    },
    10 * MIN
  )

  it(
    'UI: 9-slice düğme (fırça) ve iki boyutlu ikon',
    async () => {
      const btn = asset('UI01', 'Main Button', 'ui', 'UI')
      const r1 = await exportUe(btn, { kind: 'image', files: [writePng(f('button.png'), 128, 64, buttonPx(128, 64, 16))], ui: { use: 'ui', width: 128, height: 64, nine: [16, 16, 16, 16] } })
      expect(r1.warns).toEqual([])
      expect(r1.all).not.toMatch(FAILED)
      const icon = asset('ICO01', 'Health Potion', 'icon', 'UI')
      const ipx = (x: number, y: number): [number, number, number, number] => [200, 30 + x, 40 + y, 255]
      const r2 = await exportUe(icon, {
        kind: 'image',
        files: [writePng(f('icon64.png'), 64, 64, ipx), writePng(f('icon128.png'), 128, 128, ipx)],
        ui: { use: 'icon', width: 128, height: 128, sizes: [64, 128] }
      })
      expect(r2.warns).toEqual([])
      const dest = `${ROOT}/UI`
      const inf = await info([`${dest}/T_${base(btn)}`, `${dest}/SB_${base(btn)}`, `${dest}/T_${base(icon)}_Icon_64`, `${dest}/T_${base(icon)}_Icon_128`])
      expect(inf[`${dest}/T_${base(btn)}`]).toMatchObject({ class: 'Texture2D', lod_group: 'TEXTUREGROUP_UI', mips: 'TMGS_NO_MIPMAPS', size: [128, 64] })
      expect(inf[`${dest}/SB_${base(btn)}`]).toMatchObject({ class: 'SlateBrushAsset', draw_as: 'BOX', margin: [0.125, 0.25, 0.125, 0.25], resource: `T_${base(btn)}` })
      expect(inf[`${dest}/T_${base(icon)}_Icon_64`]).toMatchObject({ lod_group: 'TEXTUREGROUP_UI', size: [64, 64] })
      expect(inf[`${dest}/T_${base(icon)}_Icon_128`]).toMatchObject({ lod_group: 'TEXTUREGROUP_UI', size: [128, 128] })
    },
    10 * MIN
  )

  it(
    '2D: Paper2D sprite (piksel sanat) ve tileset',
    async () => {
      const sp = asset('SPR01', 'Hero Idle', 'sprite', 'Sprites')
      const px = (x: number, y: number): [number, number, number, number] => ((x + y) % 8 < 4 ? [40, 200, 90, 255] : [0, 0, 0, 0])
      const r1 = await exportUe(sp, { kind: 'image', files: [writePng(f('hero.png'), 64, 64, px)], ui: { use: 'sprite', width: 64, height: 64, pixel: true } })
      expect(r1.warns).toEqual([])
      expect(r1.all).not.toMatch(FAILED)
      const ts = asset('TS01', 'Dungeon Tiles', 'tileset', 'Sprites')
      const tpx = (x: number, y: number): [number, number, number, number] => [((x >> 5) * 60) % 255, ((y >> 5) * 60) % 255, 120, 255]
      const r2 = await exportUe(ts, { kind: 'image', files: [writePng(f('tiles.png'), 128, 128, tpx)], ui: { use: 'tileset', width: 128, height: 128, tile: 32, cols: 4, rows: 4, pixel: true } })
      expect(r2.warns).toEqual([])
      const dest = `${ROOT}/Sprites`
      const inf = await info([`${dest}/T_${base(sp)}`, `${dest}/SPR_${base(sp)}`, `${dest}/TS_${base(ts)}`])
      expect(inf[`${dest}/T_${base(sp)}`]).toMatchObject({ filter: 'TF_NEAREST', lod_group: 'TEXTUREGROUP_PIXELS2D' })
      expect(inf[`${dest}/SPR_${base(sp)}`]).toMatchObject({ class: 'PaperSprite', texture: `T_${base(sp)}`, size: [64, 64] })
      expect(inf[`${dest}/TS_${base(ts)}`]).toMatchObject({ class: 'PaperTileSet', tile: [32, 32], sheet: `T_${base(ts)}` })
    },
    10 * MIN
  )

  it(
    'materyal: PBR seti (BaseColor, Normal, ORM) → master materyalden instance',
    async () => {
      const a = asset('MAT01', 'Mossy Stone', 'texture', 'Materials')
      const maps = {
        BaseColor: writePng(f('bc.png'), 256, 256, (x, y) => [90 + (x % 32), 110 + (y % 32), 80, 255]),
        Normal: writePng(f('n.png'), 256, 256, () => [128, 128, 255, 255]),
        ORM: writePng(f('orm.png'), 256, 256, () => [255, 200, 0, 255])
      }
      const r = await exportUe(a, { kind: 'image', files: [maps.BaseColor], maps })
      expect(r.warns).toEqual([])
      expect(r.all).not.toMatch(FAILED)
      const b = base(a)
      const tex = (role: string) => `${ROOT}/Materials/Textures/T_${b}_${role}`
      const inf = await info([`${ROOT}/Materials/MI_${b}`, tex('BaseColor'), tex('Normal'), tex('ORM')])
      expect(inf[`${ROOT}/Materials/MI_${b}`]).toMatchObject({
        class: 'MaterialInstanceConstant',
        textures: { BaseColor: `T_${b}_BaseColor`, Normal: `T_${b}_Normal`, Roughness: `T_${b}_ORM`, Metallic: `T_${b}_ORM` }
      })
      expect(String(inf[`${ROOT}/Materials/MI_${b}`]?.parent)).toMatch(/^M_AF_/)
      expect(inf[tex('Normal')]).toMatchObject({ compression: 'TC_NORMALMAP', srgb: false })
      expect(inf[tex('ORM')]).toMatchObject({ compression: 'TC_MASKS', srgb: false })
      expect(inf[tex('BaseColor')]).toMatchObject({ srgb: true })
    },
    10 * MIN
  )

  it(
    'karakter: iskeletli GLB → SkeletalMesh, LOD’lar, IK Rig',
    async () => {
      const a = asset('CH01', 'Stone Golem', 'character', 'Characters')
      const r = await exportUe(a, { kind: 'model', file: writeSkinnedGlb(f('golem.glb')), rigged: true })
      expect(r.warns).toEqual([])
      expect(r.all).not.toMatch(/beklenen yerde değil|bulunamadı; LOD|içe aktarılamadı|LOD üretilemedi/)
      const dest = `${ROOT}/Characters`
      const b = base(a)
      const inf = await info([`${dest}/SK_${b}`, `${dest}/IK_${b}`, `${dest}/LODS_${b}`])
      const sk = inf[`${dest}/SK_${b}`]
      expect(sk).toMatchObject({ class: 'SkeletalMesh', lods: 4, lod_settings: `LODS_${b}` })
      expect(sk?.skeleton).toBeTruthy()
      expect(sk?.materials).toEqual([`M_${b}`])
      expect(inf[`${dest}/IK_${b}`]).toMatchObject({ class: 'IKRigDefinition', mesh: `SK_${b}` })
    },
    10 * MIN
  )

  it(
    'modüler kit: 3 parça ayrı statik mesh, ortak materyal',
    async () => {
      const a = asset('KIT01', 'Ruin Kit', 'kit', 'Kits')
      const parts = [
        { key: 'wall', name: 'SM_RuinKit_Wall', file: writeBoxGlb(f('wall.glb'), [2, 3, 0.2], [0.5, 0.5, 0.5], 'Wall'), tris: 12, collision: 1 },
        { key: 'floor', name: 'SM_RuinKit_Floor', file: writeBoxGlb(f('floor.glb'), [2, 0.1, 2], [0.4, 0.4, 0.4], 'Floor'), tris: 12, collision: 1 },
        { key: 'pillar', name: 'SM_RuinKit_Pillar', file: writeBoxGlb(f('pillar.glb'), [0.4, 3, 0.4], [0.6, 0.6, 0.6], 'Pillar'), tris: 12, collision: 1 }
      ]
      const tex = { BaseColor: writePng(f('kit_bc.png'), 128, 128, () => [120, 115, 100, 255]) }
      const r = await exportUe(a, { kind: 'model', file: parts[0].file, parts, textures: tex, grid: { module: 2, height: 3 } })
      expect(r.warns).toEqual([])
      expect(r.all).not.toMatch(FAILED)
      const dest = `${ROOT}/Kits/${base(a)}`
      const inf = await info(parts.map((p) => `${dest}/${p.name}`))
      for (const p of parts) expect(inf[`${dest}/${p.name}`], p.name).toMatchObject({ class: 'StaticMesh', material: `MI_${base(a)}` })
      for (const p of parts) expect(Number(inf[`${dest}/${p.name}`]?.hulls)).toBeGreaterThan(0)
    },
    10 * MIN
  )

  it(
    'arazi: Nanite statik mesh, karmaşık çarpışma; Landscape dosyaları export klasöründe',
    async () => {
      const a = asset('TER01', 'Highland Valley', 'terrain', 'Terrain')
      const hm = writePng(f('height.png'), 64, 64, (x, y) => [x * 4, y * 4, 0, 255])
      const splat = writePng(f('splat.png'), 64, 64, () => [255, 0, 0, 0])
      const terrain = { biome: 'temperate', heightmap: hm, splat, sizeM: 200, heightM: 40, water: false, landscape: { resolution: 64, scaleXyCm: 317, scaleZ: 78, locationZCm: 2000 }, coverage: {} }
      const r = await exportUe(a, { kind: 'model', file: writeBoxGlb(f('terrain.glb'), [20, 1, 20], [0.3, 0.5, 0.25], 'Terrain'), terrain })
      expect(r.warns).toEqual([])
      expect(r.all).not.toMatch(FAILED)
      const p = `${ROOT}/Terrain/SM_${base(a)}`
      expect((await info([p]))[p]).toMatchObject({ class: 'StaticMesh', nanite: true, trace: 'CTF_USE_COMPLEX_AS_SIMPLE' })
      expect(fs.existsSync(path.join(afDir, 'export', 'Terrain', base(a), `H_${base(a)}.png`))).toBe(true)
    },
    10 * MIN
  )

  it(
    'dünya: bölge ortamı (gün batımı) yeni seviyeye güneş, gök, sis kurar',
    async () => {
      const lvl = await py<{ ok: boolean; level: string }>(`import json, unreal
les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
ok = les.new_level("${ROOT}/Maps/L_World")
w = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
print("OUT " + json.dumps({"ok": bool(ok), "level": w.get_path_name()}))`)
      expect(lvl.ok, JSON.stringify(lvl)).toBe(true)
      const region: Region = { id: 'r1', name: 'Highland Valley', biome: 'forest', description: '', time: 'sunset', density: 'normal' }
      const r = await applyEnvironment(region)
      console.log(`[env] ${JSON.stringify(r)}`)
      expect(r.errors).toEqual([])
      expect(r.via).toBe(MCP_ONLY ? 'mcp' : 'remote')
      const env = await py<Record<string, number>>(`import json, unreal
out = {}
for a in unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors():
    n = a.get_class().get_name()
    out[n] = out.get(n, 0) + 1
    if n == "DirectionalLight":
        out["sun_pitch"] = round(a.get_actor_rotation().pitch, 1)
print("OUT " + json.dumps(out))`)
      console.log(`[env] actors ${JSON.stringify(env)}`)
      for (const c of ['DirectionalLight', 'SkyAtmosphere', 'SkyLight', 'ExponentialHeightFog']) expect(env[c], c).toBe(1)
      // gün batımı: güneş ufka yakın (ue_env.py TIME["sunset"] = -6°)
      expect(Math.abs(env.sun_pitch + 6)).toBeLessThan(1)
    },
    10 * MIN
  )

  it(
    'dünya: bölge dağıtımı arazi ve kayaları örneklenmiş mesh olarak koyar',
    async () => {
      const rock = asset('RCK01', 'Mossy Boulder', 'model', 'Kaya')
      rock.extra = { Evren: 'r1:rock' }
      const r1 = await exportUe(rock, { kind: 'model', file: writeBoxGlb(f('rock.glb'), [0.8, 0.6, 0.7], [0.4, 0.42, 0.38], 'Rock') })
      expect(r1.warns).toEqual([])
      const ground = asset('TER02', 'Valley Floor', 'model', 'Terrain')
      ground.extra = { Evren: 'r1:terrain' }
      const r2 = await exportUe(ground, { kind: 'model', file: writeBoxGlb(f('ground.glb'), [24, 0.2, 24], [0.3, 0.5, 0.25], 'Ground') })
      expect(r2.warns).toEqual([])
      const terrain: TerrainMeta = {
        biome: 'forest',
        heightmap: writeGrayPng16(f('valley_h16.png'), 65, () => 0.5),
        splat: writePng(f('valley_splat.png'), 65, 65, () => [0, 255, 0, 0]),
        sizeM: 20,
        heightM: 0.4,
        water: false,
        landscape: { resolution: 65, scaleXyCm: 31, scaleZ: 1, locationZCm: 0 },
        coverage: {}
      }
      const model = (file: string, t?: TerrainMeta): Artifact => ({ kind: 'model', file, ...(t ? { terrain: t } : {}) })
      const job = (a: AssetSpec, out: Artifact) =>
        ({ id: `job_${a.id}`, assetId: a.id, status: 'done', finishedAt: Date.now(), nodes: { ue: { status: 'done', logs: [], outputs: { model: out } } } }) as unknown as Job
      const project = defaultProject('İçerik')
      project.bible = bible
      project.assets = [rock, ground]
      project.world = { factions: [], regions: [{ id: 'r1', name: 'Highland Valley', biome: 'forest', description: '', time: 'sunset', density: 'normal' }] }
      const res = await runScatter(project, [job(rock, model(f('rock.glb'))), job(ground, model(f('ground.glb'), terrain))], 'r1', { density: 15 })
      console.log(`[scatter] ${JSON.stringify(res)}`)
      expect(res.errors).toEqual([])
      expect(res.terrain).toBeTruthy()
      expect(res.planned[0].points).toBeGreaterThan(2)
      expect(res.notes.join(' ')).toMatch(/materyal kaydedildi: .*M_RCK01_MossyBoulder/)
      expect(res.layers).toEqual([{ mesh: `${ROOT}/Kaya/SM_${base(rock)}`, placed: res.planned[0].points, rejected: 0, missing: false }])
      const inst = await py<{ count: number; mesh: string | null }>(`import json, unreal
acts = [a for a in unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors() if "AFScatter:r1" in [str(t) for t in a.tags]]
comps = acts[0].get_components_by_class(unreal.HierarchicalInstancedStaticMeshComponent) if acts else []
print("OUT " + json.dumps({"count": sum(c.get_instance_count() for c in comps), "mesh": comps[0].get_editor_property("static_mesh").get_name() if comps else None}))`)
      expect(inst).toEqual({ count: res.planned[0].points, mesh: `SM_${base(rock)}` })
      // örneklenmiş mesh kullanımı materyali kirletir: kayıtlı kalmalı; proje içindeki ana materyalde bayrak açık olmalı
      const usage = await py<{ dirty: boolean; base: string; ism: boolean; auto: boolean; nanite: boolean }>(`import json, unreal
m = unreal.EditorAssetLibrary.load_asset("${ROOT}/Kaya/M_${base(rock)}")
b = m.get_base_material()
dirty = [str(p.get_name()) for p in unreal.EditorLoadingAndSavingUtils.get_dirty_content_packages()]
sm = unreal.EditorAssetLibrary.load_asset("${ROOT}/Kaya/SM_${base(rock)}")
print("OUT " + json.dumps({"dirty": m.get_outermost().get_name() in dirty, "base": b.get_path_name(), "ism": bool(b.get_editor_property("used_with_instanced_static_meshes")), "auto": bool(b.get_editor_property("automatically_set_usage_in_editor")), "nanite": bool(sm.get_editor_property("nanite_settings").enabled)}))`)
      console.log(`[scatter] material ${JSON.stringify(usage)}`)
      expect(usage.dirty).toBe(false)
      if (usage.base.startsWith('/Game/')) expect(usage.ism).toBe(true)
      // betik seviyeyi kaydetmez (kullanıcı gözden geçirip kaydeder); test kaydeder
      await py(`import json, unreal\nunreal.get_editor_subsystem(unreal.LevelEditorSubsystem).save_current_level()\nprint("OUT {}")`)
    },
    10 * MIN
  )

  it('tur sonunda kök altında kaydedilmemiş asset yok', async () => {
    expect(await dirtyUnder(ROOT)).toEqual([])
  })
})
