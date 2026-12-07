// SPDX-License-Identifier: AGPL-3.0-only
// Canlı Unreal klasör düzeni (AF_UELAYOUT_LIVE=1): düzenli düzende bir model ve kitindeki bir ses, Unreal Export düğümüyle
// geçici ve boş bir UE 5.8 projesine aktarılır. Editörde denetlenir: model kendi klasöründe (tür / kategori / asset; Unreal'ın
// reddettiği karakterler temizlenmiş), dokular onun Textures alt klasöründe, kit sesi ana asset'in Audio alt klasöründe,
// her asset'te AssetForge metaverisi; "Unreal'da bul" betiği hepsini bulur; "Unreal'da aranabilir yap" metaveriyi Asset
// Registry etiketi yapar (ayar, DefaultGame.ini, eski asset'lerin yeniden kaydı). "Unreal'ı denetle" yerinde, taşınmış, eksik ve
// kalıntı asset'leri ayırır; Content Browser'ı taşınana götürür.
// Kullanıcının projelerine dokunulmaz: proje AF_UE_TMP (varsayılan D:\GameDev) altında kurulur, sonunda kapatılıp silinir.
//   AF_UELAYOUT_LIVE=1 npx vitest run tests/ueLayout.live.test.ts
import fs from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getExecutor } from '../src/main/engine/executors'
import { runInUe } from '../src/main/integrations/ue'
import { revealScript } from '../src/main/integrations/ueReveal'
import { tidyUe } from '../src/main/integrations/ueTidy'
import { assetBaseName, defaultBible } from '../src/shared/templates'
import { uePaths } from '../src/shared/ueLayout'
import { syncUeCollections } from '../src/main/integrations/ueCollections'
import { makeUeSearchable } from '../src/main/integrations/ueSearch'
import { auditUe, showInUe } from '../src/main/integrations/ueAudit'
import { PRODUCED } from '../src/shared/ueAudit'
import { UE_SEARCH_TAGS } from '../src/shared/ueSearch'
import type { Artifact, AssetSpec, Job, Project } from '../src/shared/types'
import { writeBoxGlb } from './helpers/glb'
import { writePng, writeWav } from './helpers/media'
import { closeTempEditor, MIN, openTempEditor, py, type UeSession } from './helpers/ueSession'

const LIVE = process.env.AF_UELAYOUT_LIVE === '1'
const ROOT = '/Game/AFL'
const bible = defaultBible()
bible.technical.ueContentRoot = ROOT
bible.technical.ueLayout = 'organized'
bible.projectName = 'Kum Yolu'

let s: UeSession | undefined
let afDir = ''

function asset(id: string, name: string, kind: string, category: string, parentId?: string): AssetSpec {
  return { id, name, kind, category, subcategory: '', description: '', extra: {}, parentId } as unknown as AssetSpec
}

async function exportUe(a: AssetSpec, subject: Artifact, parent?: AssetSpec, b = bible) {
  const warns: string[] = []
  const ctx = {
    job: { id: `j_${a.id}` } as Job,
    nodeId: 'ue',
    asset: a,
    parent,
    bible: b,
    projectDir: afDir,
    dir: afDir,
    feedback: [],
    signal: new AbortController().signal,
    log: () => undefined,
    warn: (m: string) => warns.push(m),
    progress: () => undefined,
    cost: () => undefined
  }
  await getExecutor('export.ue')(ctx as never, { auto_import: true }, { subject })
  return warns
}

async function collections(names: string[]) {
  return py<{ exists: Record<string, boolean>; items: Record<string, string[]> }>(`
import unreal, json
sub = unreal.get_editor_subsystem(unreal.CollectionManagerSubsystem)
L = unreal.CollectionShareType.LOCAL
src = unreal.CollectionContainerSource()
def items(n):
    r = unreal.Collection()
    r.set_editor_property("name", n)
    r.set_editor_property("share_type", L)
    return sorted(str(d.asset_name) for d in (sub.get_assets_in_collection(r) or []))
names = ${JSON.stringify(names)}
print("OUT " + json.dumps({"exists": {n: sub.collection_exists(src, n, L) for n in ["AssetForge", "KumYolu"] + names}, "items": {n: items(n) for n in names}}))
`)
}

describe.skipIf(!LIVE)('canlı Unreal klasör düzeni (geçici Unreal projesi)', () => {
  beforeAll(async () => {
    s = await openTempEditor('AFLayoutTest', { prefix: 'af-layout-' })
    afDir = path.join(s.tmp, 'af')
    fs.mkdirSync(afDir, { recursive: true })
  }, 30 * MIN)

  afterAll(async () => {
    await closeTempEditor(s, process.env.AF_UELAYOUT_KEEP === '1')
  }, 5 * MIN)

  it(
    'model kendi klasöründe, kit sesi Audio alt klasöründe, metaveri yazılı ve "Unreal’da bul" buluyor',
    async () => {
      const files = path.join(afDir, 'in')
      fs.mkdirSync(files, { recursive: true })
      const box = asset('P01', 'Ahşap kutu', 'model', 'Sandık & Kutu, v2')
      const glb = writeBoxGlb(path.join(files, 'box.glb'), [1, 1, 1], [0.6, 0.4, 0.2], 'Box')
      const tex = { BaseColor: writePng(path.join(files, 'bc.png'), 32, 32, (x, y) => [150 + (x % 8) * 4, 100, 60 + (y % 8) * 4, 255]) }
      expect(await exportUe(box, { kind: 'model', file: glb, textures: tex } as Artifact)).toEqual([])
      const hit = asset('S01', 'Kutu kırılma', 'sfx', 'Ses', 'P01')
      expect(await exportUe(hit, { kind: 'audio', files: [writeWav(path.join(files, 'hit.wav'), 0.4, 200)], meta: { purpose: 'sfx' } } as Artifact, box)).toEqual([])

      const home = uePaths(bible, box).own
      expect(home).toBe('/Game/AFL/Props/SandikKutuV2/P01_AhsapKutu')
      const x = await py<{ assets: Record<string, string>; meta: Record<string, Record<string, string>> }>(`
import unreal, json
ar = unreal.AssetRegistryHelpers.get_asset_registry()
ads = ar.get_assets(unreal.ARFilter(package_paths=[${JSON.stringify(ROOT)}], recursive_paths=True, include_only_on_disk_assets=True))
out = {"assets": {str(d.asset_name): str(d.package_path) for d in ads}, "meta": {}}
for d in ads:
    a = unreal.load_asset(str(d.package_name))
    out["meta"][str(d.asset_name)] = {k: unreal.EditorAssetLibrary.get_metadata_tag(a, "AssetForge." + k) for k in ["Id", "Kind", "Category", "Parent", "Project"]}
print("OUT " + json.dumps(out))
`)
      console.log('[düzen]', JSON.stringify(x.assets, null, 1))
      const bb = assetBaseName(box)
      const sm = `${bible.technical.naming.staticMesh}${bb}`
      expect(x.assets[sm]).toBe(home)
      // doku ve materyal modelin klasöründe (dokular Textures alt klasöründe)
      const texName = Object.keys(x.assets).find((n) => n.startsWith(bible.technical.naming.texture) && n.includes(bb))
      expect(texName && x.assets[texName]).toBe(`${home}/Textures`)
      // kit sesi ana asset'in Audio klasöründe
      const snd = Object.keys(x.assets).find((n) => n.includes(assetBaseName(hit)))
      expect(snd && x.assets[snd]).toBe(`${home}/Audio`)
      // metaveri
      expect(x.meta[sm]).toMatchObject({ Id: 'P01', Kind: 'model', Category: 'Sandık & Kutu, v2', Project: 'Kum Yolu' })
      expect(x.meta[snd!]).toMatchObject({ Id: 'S01', Kind: 'sfx', Parent: 'P01' })
      // her yol Unreal'da geçerli (boşluk, virgül, & yok)
      for (const p of Object.values(x.assets)) expect(p).not.toMatch(/[ ,&!]/)
      // PC hedefi, kategori kuralı yok: düğümün LOD'ları kurulur ve Nanite kapalıdır (Unreal 5.8 içe aktarıcısı açsa da)
      const mesh = await py<{ nanite: boolean; lods: number }>(`
import unreal, json
m = unreal.load_asset(${JSON.stringify(`${home}/${sm}`)})
print("OUT " + json.dumps({"nanite": m.get_editor_property("nanite_settings").get_editor_property("enabled"), "lods": unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem).get_lod_count(m)}))
`)
      expect(mesh).toEqual({ nanite: false, lods: 4 })

      // koleksiyonlar: AssetForge → KumYolu → "KumYolu_Props" (model, malzeme, dokular), "KumYolu_Audio_SFX" (kit sesi)
      const c = await collections(['KumYolu_Props', 'KumYolu_Audio_SFX'])
      console.log('[koleksiyonlar]', JSON.stringify(c))
      expect(c.exists).toEqual({ AssetForge: true, KumYolu: true, KumYolu_Props: true, KumYolu_Audio_SFX: true })
      expect(c.items['KumYolu_Props']).toContain(sm)
      expect(c.items['KumYolu_Props']).toContain(texName)
      expect(c.items['KumYolu_Audio_SFX']).toContain(snd)
      // zincir: yerel koleksiyon dosyalarında ebeveyn bağı (Saved/Collections)
      const file = (n: string) => fs.readFileSync(path.join(path.dirname(s!.uproject), 'Saved', 'Collections', `${n}.collection`), 'utf8')
      const guid = (txt: string, key: string) => new RegExp(`^${key}:\\s*(\\S+)`, 'm').exec(txt)?.[1]
      expect(guid(file('KumYolu_Props'), 'ParentGuid')).toBe(guid(file('KumYolu'), 'Guid'))
      expect(guid(file('KumYolu'), 'ParentGuid')).toBe(guid(file('AssetForge'), 'Guid'))

      // "Unreal'da bul"
      const r = await runInUe(revealScript(ROOT, bb, home), 60_000)
      const line = r.output.split('\n').find((l) => l.startsWith('OUT '))!
      const found = JSON.parse(line.slice(4)) as { found: number; paths: string[] }
      expect(found.found).toBeGreaterThanOrEqual(2)
      expect(found.paths[0]).toBe(`${home}/${sm}`)
    },
    15 * MIN
  )

  it(
    'klasik düzendeki asset önizlenir, onaydan sonra kendi klasörüne taşınır; başvurular korunur, eski klasör silinir',
    async () => {
      const files = path.join(afDir, 'in2')
      fs.mkdirSync(files, { recursive: true })
      const classic = structuredClone(bible)
      classic.technical.ueLayout = 'classic'
      classic.technical.ueCollections = false
      const safe = asset('P02', 'Demir kasa', 'model', 'Kasalar')
      const glb = writeBoxGlb(path.join(files, 'safe.glb'), [1, 1.4, 1], [0.3, 0.3, 0.35], 'Safe')
      const tex = { BaseColor: writePng(path.join(files, 'bc.png'), 32, 32, (x) => [60 + (x % 8) * 6, 64, 70, 255]) }
      expect(await exportUe(safe, { kind: 'model', file: glb, textures: tex } as Artifact, undefined, classic)).toEqual([])
      const project = { name: 'af', bible: classic, assets: [safe], pipelines: [], clips: [] } as unknown as Project
      const sm = `${classic.technical.naming.staticMesh}${assetBaseName(safe)}`
      const exists = async (p: string) =>
        (
          await py<{ e: boolean }>(`import unreal, json
print("OUT " + json.dumps({"e": unreal.EditorAssetLibrary.does_asset_exist(${JSON.stringify(p)})}))`)
        ).e

      // önizleme: hiçbir şey değişmez
      const pre = await tidyUe(project, false)
      console.log('[taşıma önizleme]', JSON.stringify(pre.moves, null, 1))
      expect(pre.applied).toBe(false)
      expect(pre.moves.length).toBeGreaterThanOrEqual(3) // SM, MI, T_ (Interchange'in M_'si de)
      expect(await exists(`${ROOT}/Kasalar/${sm}`)).toBe(true)

      const r = await tidyUe(project, true)
      console.log('[taşıma]', JSON.stringify(r))
      expect(r.errors).toEqual([])
      expect(r.moved).toBe(pre.moves.length)
      const home = uePaths({ technical: { ...classic.technical, ueLayout: 'organized' } }, safe).own
      expect(home).toBe('/Game/AFL/Props/Kasalar/P02_DemirKasa')
      const x = await py<{ mat: string; tex: string[]; reds: number; old: boolean }>(`
import unreal, json
EAL = unreal.EditorAssetLibrary
m = unreal.load_asset(${JSON.stringify(`${home}/${sm}`)})
mi = m.get_material(0)
tex = [str(v.parameter_value.get_path_name()) for v in mi.get_editor_property("texture_parameter_values")] if isinstance(mi, unreal.MaterialInstanceConstant) else []
ar = unreal.AssetRegistryHelpers.get_asset_registry()
reds = ar.get_assets(unreal.ARFilter(package_paths=[${JSON.stringify(ROOT)}], recursive_paths=True, class_paths=[unreal.TopLevelAssetPath("/Script/CoreUObject", "ObjectRedirector")]))
print("OUT " + json.dumps({"mat": mi.get_path_name() if mi else "", "tex": tex, "reds": len(reds), "old": EAL.does_directory_exist(${JSON.stringify(`${ROOT}/Kasalar`)})}))
`)
      console.log('[taşıma sonrası]', JSON.stringify(x))
      // mesh yeni klasörde ve yeni klasördeki malzemeyi, malzeme de yeni klasördeki dokuyu kullanıyor
      expect(x.mat.startsWith(`${home}/MI_`)).toBe(true)
      expect(x.tex.some((t) => t.startsWith(`${home}/Textures/`))).toBe(true)
      expect(x.reds).toBe(0)
      expect(x.old).toBe(false)
      // ikinci kez: taşınacak bir şey kalmadı
      expect((await tidyUe(project, false)).moves).toEqual([])

      // koleksiyonlar kapalıyken aktarılmıştı: "Koleksiyonları güncelle" adından ve klasöründen bulup ekler
      expect((await collections(['KumYolu_Props'])).items['KumYolu_Props']).not.toContain(sm)
      const organizedProject = { ...project, bible: { ...classic, technical: { ...classic.technical, ueLayout: 'organized', ueCollections: true } } } as Project
      const sync = await syncUeCollections(organizedProject)
      console.log('[koleksiyon güncelle]', JSON.stringify(sync))
      expect(sync.matched).toBe(1)
      expect(sync.added).toBeGreaterThanOrEqual(3)
      const after = await collections(['KumYolu_Props'])
      expect(after.items['KumYolu_Props']).toContain(sm)
      expect(after.items['KumYolu_Props'].some((n) => n.startsWith('MI_'))).toBe(true)
      // ikinci kez: yeni bir şey eklenmez
      expect((await syncUeCollections(organizedProject)).added).toBe(0)
    },
    15 * MIN
  )

  it(
    '"Unreal’da aranabilir yap": etiketler ayara ve DefaultGame.ini’ye yazılır, eski asset yeniden kaydedilir, yenisi etiketli gelir',
    async () => {
      const files = path.join(afDir, 'in3')
      fs.mkdirSync(files, { recursive: true })
      const glb = (n: string) => writeBoxGlb(path.join(files, `${n}.glb`), [1, 1, 1], [0.3, 0.5, 0.7], n)
      const before = asset('P03', 'Eski fıçı', 'model', 'Fici')
      expect(await exportUe(before, { kind: 'model', file: glb('old') } as Artifact)).toEqual([])
      const tagOf = async (pkgs: string[]) =>
        py<Record<string, string | null>>(`
import unreal, json
ar = unreal.AssetRegistryHelpers.get_asset_registry()
out = {}
for p in ${JSON.stringify(pkgs)}:
    ds = ar.get_assets_by_package_name(p)
    out[p] = unreal.AssetRegistryHelpers.get_tag_value(ds[0], "AssetForge.Id") if ds else "<yok>"
print("OUT " + json.dumps(out))
`)
      const smOf = (a: AssetSpec) => `${uePaths(bible, a).own}/${bible.technical.naming.staticMesh}${assetBaseName(a)}`
      // açılmadan önce metaveri var ama Asset Registry etiketi yok
      expect((await tagOf([smOf(before)]))[smOf(before)]).toBeFalsy()

      const r = await makeUeSearchable({ bible })
      console.log('[aranabilir]', JSON.stringify(r))
      expect([...r.written].sort()).toEqual([...UE_SEARCH_TAGS].sort())
      expect(r.resaved).toBeGreaterThanOrEqual(1)
      expect((await tagOf([smOf(before)]))[smOf(before)]).toBe('P03')
      // ayar dosyası: Asset Manager bölümünde her etiket bir kez
      const ini = fs.readFileSync(path.join(path.dirname(s!.uproject), 'Config', 'DefaultGame.ini'), 'utf8')
      const section = ini.slice(ini.indexOf('[/Script/Engine.AssetManagerSettings]'))
      for (const t of UE_SEARCH_TAGS) expect(section.split(`+MetaDataTagsForAssetRegistry=${t}`).length - 1).toBe(1)
      // projenin kendi ayarları yerinde (ProjectID vb.)
      expect(ini).toContain('[/Script/EngineSettings.GeneralProjectSettings]')

      // ikinci kez: hiçbir şey değişmez
      const again = await makeUeSearchable({ bible })
      expect(again).toMatchObject({ written: [], resaved: 0 })
      expect(again.tagged).toBeGreaterThanOrEqual(r.tagged + r.resaved)
      expect(fs.readFileSync(path.join(path.dirname(s!.uproject), 'Config', 'DefaultGame.ini'), 'utf8')).toBe(ini)

      // açıldıktan sonra aktarılan asset doğrudan etiketli
      const after = asset('P04', 'Yeni fıçı', 'model', 'Fici')
      expect(await exportUe(after, { kind: 'model', file: glb('new') } as Artifact)).toEqual([])
      expect((await tagOf([smOf(after)]))[smOf(after)]).toBe('P04')
    },
    15 * MIN
  )

  it(
    '"Unreal’ı denetle": yerinde, taşınmış, eksik, gönderilmemiş ve kalıntı; taşınan Content Browser’da gösterilir',
    async () => {
      // Önceki adımlar: P01 + kit sesi S01, düzenlenmiş P02, etiketli P03 ve P04. P04'ün mesh'ini kullanıcı başka klasöre taşır.
      const done = (a: AssetSpec) => ({ ...a, status: PRODUCED }) as AssetSpec
      const box = done(asset('P01', 'Ahşap kutu', 'model', 'Sandık & Kutu, v2'))
      const hit = done(asset('S01', 'Kutu kırılma', 'sfx', 'Ses', 'P01'))
      const safe = done(asset('P02', 'Demir kasa', 'model', 'Kasalar'))
      const moved = done(asset('P04', 'Yeni fıçı', 'model', 'Fici'))
      const lost = done(asset('P05', 'Kayıp sandık', 'model', 'Sandık'))
      const later = asset('P06', 'Sonraki çit', 'model', 'Cit')
      const sm = `${bible.technical.naming.staticMesh}${assetBaseName(moved)}`
      const from = `${uePaths(bible, moved).own}/${sm}`
      const to = `/Game/Tasinan/${sm}`
      const mv = await py<{ ok: boolean }>(`
import unreal, json
EAL = unreal.EditorAssetLibrary
ok = EAL.rename_asset(${JSON.stringify(from)}, ${JSON.stringify(to)})
EAL.save_directory("/Game/Tasinan", only_if_is_dirty=True, recursive=True)
EAL.save_directory(${JSON.stringify(ROOT)}, only_if_is_dirty=True, recursive=True)
print("OUT " + json.dumps({"ok": bool(ok)}))
`)
      expect(mv.ok).toBe(true)

      // P03 projeden silinmiş sayılır: Unreal'daki dosyaları kalıntı
      const tagged = { ...bible, technical: { ...bible.technical, ueSearchTags: true } }
      const project = { bible: tagged, assets: [box, hit, safe, moved, lost, later] } as unknown as Project
      const r = await auditUe(project)
      console.log('[denetim]', JSON.stringify(r, null, 1))
      const st = Object.fromEntries(r.rows.map((x) => [x.id, x.state]))
      expect(st).toEqual({ P01: 'ok', S01: 'ok', P02: 'ok', P04: 'moved', P05: 'missing', P06: 'pending' })
      expect(r.rows.find((x) => x.id === 'P04')!.outside).toEqual([to])
      expect(r.orphans.map((o) => o.id)).toEqual(['P03'])
      expect(r.tags).toBe(true)
      expect(r.scanned).toBeGreaterThan(5)

      // Etiketsiz: yalnız AssetForge kökü, dosya adından; kökten taşınan mesh görünmez, kalıntı aranmaz
      const plain = await auditUe({ ...project, bible: { ...bible, technical: { ...bible.technical, ueSearchTags: false } } })
      const pst = Object.fromEntries(plain.rows.map((x) => [x.id, x.state]))
      expect(pst).toMatchObject({ P01: 'ok', S01: 'ok', P02: 'ok', P05: 'missing', P06: 'pending' })
      expect(plain.rows.find((x) => x.id === 'P04')!.paths).not.toContain(to)
      expect(plain.orphans).toEqual([])

      // "Göster": taşınan seçilir; olmayan yol sayılmaz
      expect(await showInUe([to, '/Game/Yok/SM_Yok'])).toEqual({ shown: 1 })
    },
    10 * MIN
  )
})
