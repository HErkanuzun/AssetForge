// SPDX-License-Identifier: AGPL-3.0-only
// Oynanabilir deneme haritası (ue_slice.py): seviyeyi kurar, gezinme ağını (NavMesh) kurdurur, kurulunca kaydeder.
// Editör NavMesh'i kendiliğinden kurmayabilir (otomatik güncelleme kapalıysa düşman yerinden kıpırdamaz); RebuildNavigation
// ardından kurulum bitene ve oyuncu başlangıcı ağa düşene dek beklenir. Kurulum Python'un içinde beklenemez: iş parçacıkları
// editörün tick'inde tamamlanır, betik o sırada oyun iş parçacığını tutar.
import fs from 'node:fs'
import { L } from '../../shared/i18n'
import { sliceManifest, type SliceOptions, type SliceResult } from '../../shared/slice'
import type { Project } from '../../shared/types'
import { resourcePath } from '../util'
import { runInUe } from './ue'

function forgeResult<T>(r: { output: string; result: string }, what: string): T {
  const line = r.output.split('\n').find((l) => l.startsWith('FORGE_RESULT '))
  if (!line) throw new Error(r.result || r.output.slice(-400) || what)
  return JSON.parse(line.slice(13)) as T
}

/** Açık seviye hâlâ deneme haritasıysa gezinme ağını yeniden kurdurur */
export const navStartPy = (map: string): string => `import json, unreal
w = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
same = w is not None and w.get_path_name().split(".")[0] == ${JSON.stringify(map)}
if same:
    unreal.SystemLibrary.execute_console_command(w, "RebuildNavigation")
print("FORGE_RESULT " + json.dumps({"same": same}))
`

/** Kurulum bitti ve oyuncu başlangıcı ağın üstündeyse seviyeyi kaydeder */
export const navCheckPy = (map: string): string => `import json, unreal
les = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
w = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
o = {"same": w is not None and w.get_path_name().split(".")[0] == ${JSON.stringify(map)}, "building": False, "ok": False, "saved": False}
if o["same"]:
    nav = unreal.NavigationSystemV1
    o["building"] = bool(nav.is_navigation_being_built_or_locked(w))
    start = next((a for a in unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors() if isinstance(a, unreal.PlayerStart)), None)
    loc = start.get_actor_location() if start else unreal.Vector(0.0, 0.0, 0.0)
    o["ok"] = not o["building"] and nav.project_point_to_navigation(w, loc, None, None, unreal.Vector(100.0, 100.0, 300.0)) is not None
    if o["ok"]:
        o["saved"] = bool(les.save_current_level())
print("FORGE_RESULT " + json.dumps(o))
`

export interface SliceDeps {
  run?: typeof runInUe
  sleep?: (ms: number) => Promise<void>
  /** NavMesh kurulumunu en çok bu kadar bekle */
  navTimeoutMs?: number
}

export async function buildSlice(project: Project, o: SliceOptions = {}, deps: SliceDeps = {}): Promise<SliceResult> {
  const run = deps.run ?? runInUe
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const manifest = sliceManifest(project, o)
  const b64 = Buffer.from(JSON.stringify(manifest), 'utf8').toString('base64')
  const script = `import base64, json\nSL = json.loads(base64.b64decode("${b64}").decode("utf-8"))\n` + fs.readFileSync(resourcePath('python', 'ue_slice.py'), 'utf8')
  const r = await run(script, 5 * 60 * 1000)
  const res = forgeResult<Omit<SliceResult, 'nav' | 'via'>>(r, L('Unreal deneme haritası betiği çalışmadı', 'The Unreal test level script did not run', 'Unreal 测试关卡脚本未运行'))
  const out: SliceResult = { ...res, nav: false, via: r.via }
  if (!res.status) return out

  const start = forgeResult<{ same: boolean }>(await run(navStartPy(manifest.map), 60_000), 'RebuildNavigation')
  if (start.same) {
    const until = Date.now() + (deps.navTimeoutMs ?? 90_000)
    while (Date.now() < until) {
      await sleep(1500)
      const s = forgeResult<{ same: boolean; building: boolean; ok: boolean; saved: boolean }>(await run(navCheckPy(manifest.map), 60_000), 'NavMesh')
      if (!s.same) break
      if (s.ok) {
        out.nav = true
        if (!s.saved) out.errors.push(L('Seviye gezinme ağıyla kaydedilemedi', 'Could not save the level with its navigation mesh', '无法将关卡及其导航网格一起保存'))
        break
      }
    }
  }
  if (!out.nav)
    out.notes.push(
      L(
        'Gezinme ağı (NavMesh) kurulamadı: düşman devriye gezmez. Unreal’da Build → Build Paths, ardından seviyeyi kaydedin.',
        'The navigation mesh (NavMesh) was not built: the enemy will not patrol. In Unreal use Build → Build Paths, then save the level.',
        '未构建导航网格（NavMesh）：敌人不会巡逻。请在 Unreal 中执行 Build → Build Paths，然后保存关卡。'
      )
    )
  return out
}
