// SPDX-License-Identifier: AGPL-3.0-only
// Canlı: oyun verisini ve oynanış Blueprint'lerini açık Unreal Editor'e kurar, doğrular ve siler.
// Unreal 5.8 açık olmalı (Remote Execution ya da Unreal MCP, Editor Toolset eklentisi):
//   AF_UE_LIVE=1 npx vitest run tests/gameplay.live.test.ts
// Geçici kök: /Game/__AFTest (test sonunda silinir)
import fs from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { runInUe } from '../src/main/integrations/ue'
import { seedGameData, ueGameDataManifest, ueGameplayManifest } from '../src/shared/gamedata'
import { defaultProject } from '../src/shared/templates'
import { READ_GRAPH_PY } from './helpers/ueTemp'
import type { AssetSpec } from '../src/shared/types'

const live = describe.skipIf(!process.env.AF_UE_LIVE)
const ROOT = '/Game/__AFTest'

async function run(file: string, varName: string, data: unknown) {
  const b64 = Buffer.from(JSON.stringify(data), 'utf8').toString('base64')
  const script = `import base64, json\n${varName} = json.loads(base64.b64decode("${b64}").decode("utf-8"))\n` + fs.readFileSync(path.join(__dirname, '../resources/python', file), 'utf8')
  const r = await runInUe(script, 10 * 60 * 1000)
  const line = r.output.split('\n').find((l) => l.startsWith('FORGE_RESULT '))
  if (!line) throw new Error(r.result || r.output.slice(-600))
  return JSON.parse(line.slice(13))
}

live('canlı Unreal oynanış kurulumu', () => {
  afterAll(async () => {
    await runInUe(
      `import os, unreal
eal = unreal.EditorAssetLibrary
for _ in range(2):
    objs = [unreal.load_asset(p.split(".")[0]) for p in eal.list_assets("${ROOT}", recursive=True, include_folder=False)]
    objs = [o for o in objs if o]
    if objs:
        eal.delete_loaded_assets(objs)
    eal.delete_directory("${ROOT}")
d = os.path.join(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_content_dir()), "${ROOT.split('/').pop()}")
for base, dirs, files in sorted(os.walk(d), key=lambda x: -len(x[0])):
    if not files and not os.listdir(base):
        os.rmdir(base)
`,
      120_000
    )
  }, 180_000)

  it(
    'veri sınıfları, Data Asset’ler ve derlenen Blueprint şablonları',
    async () => {
      const p = defaultProject('Live')
      p.bible.technical.ueContentRoot = ROOT
      p.assets = [{ id: 'C1', name: 'Mağara Örümceği', kind: 'creature', category: '', subcategory: '', description: '', extra: {} } as unknown as AssetSpec]
      p.gameData = seedGameData(p)
      const gd = await run('ue_gamedata.py', 'GD', ueGameDataManifest(p, p.gameData))
      expect(gd.errors).toEqual([])
      expect(gd.tables.map((t: { key: string }) => t.key)).toEqual(['items', 'enemies', 'quests', 'dialogue'])

      const gp = await run('ue_gameplay.py', 'GP', ueGameplayManifest(p))
      expect(gp.errors).toEqual([])
      expect(gp.blueprints).toHaveLength(5)
      for (const b of gp.blueprints) expect(b.compile, b.name).toMatch(/BS_UP_TO_DATE/)

      const again = await run('ue_gameplay.py', 'GP', ueGameplayManifest(p))
      expect(again.blueprints.every((b: { status: string }) => b.status === 'exists')).toBe(true)

      const check = await runInUe(
        `import unreal
bp = unreal.load_asset("${ROOT}/Gameplay/BP_AF_EnemyBase")
cdo = unreal.get_default_object(unreal.BlueprintEditorLibrary.generated_class(bp))
da = unreal.load_asset("${ROOT}/Data/Enemies/DA_Enemy_${p.gameData.enemies[0].id}")
cdo.set_editor_property("EnemyData", da)
print("LINK", cdo.get_editor_property("EnemyData") == da, da.get_editor_property("Behavior"))
`,
        60_000
      )
      expect(check.output).toMatch(/LINK True swarm/)

      // Düşman durum makinesi: uyarısız derlenir, CDO ayarları tutar (AI kendiliğinden ele geçirir, harekete döner)
      const ai = await runInUe(
        `import json, unreal
${READ_GRAPH_PY}
bp = unreal.load_asset("${ROOT}/Gameplay/BP_AF_EnemyBase")
warn = compile_warnings(bp)
cdo = unreal.get_default_object(unreal.BlueprintEditorLibrary.generated_class(bp))
mv = cdo.get_editor_property("character_movement")
dsl = read_graph(bp).lower()
V59 = "\`self." in dsl
print("FORGE_RESULT " + json.dumps({
    "warn": warn,
    "possess": str(cdo.get_editor_property("auto_possess_ai")),
    "yaw": cdo.get_editor_property("use_controller_rotation_yaw"),
    "orient": mv.get_editor_property("orient_rotation_to_movement"),
    "speed": mv.get_editor_property("max_walk_speed"),
    "think": ("(event \`think\`" if V59 else "custom|think") in dsl,
    "nodes": [n for n in (["LineOfSightTo", "K2_GetRandomReachablePointInRadius", "SimpleMoveToActor", "K2_ClearTimer", "PlayAnimMontage", "BP_AF_EnemyData.Behavior", "BP_AF_EnemyData.Speed", "BP_AF_EnemyData.Health"] if V59 else
        ["LineOfSightTo", "GetRandomReachablePointinRadius", "SimpleMovetoActor", "ClearTimerbyFunctionName", "PlayAnimMontage", "GetBehavior _EnemyData", "GetSpeed _EnemyData", "GetHealth _EnemyData"]) if n.lower() not in dsl],
    "sight": cdo.get_editor_property("SightAngle"),
}))
`,
        60_000
      )
      const aiLine = ai.output.split('\n').find((l) => l.startsWith('FORGE_RESULT '))
      expect(aiLine, ai.result || ai.output.slice(-600)).toBeTruthy()
      const r = JSON.parse(aiLine!.slice(13))
      expect(r).toMatchObject({ warn: '', yaw: false, orient: true, speed: 180, think: true, nodes: [], sight: 60 })
      expect(r.possess).toMatch(/PLACED_IN_WORLD_OR_SPAWNED/)
    },
    15 * 60 * 1000
  )
})
