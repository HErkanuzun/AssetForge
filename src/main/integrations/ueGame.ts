// SPDX-License-Identifier: AGPL-3.0-only
// Oyun verisi (ue_gamedata.py: veri sınıfları, Data Asset'ler, StringTable) ve oynanış Blueprint şablonları
// (ue_gameplay.py) açık Unreal projesine. Uygulama (IPC) ve canlı testler aynı yolu kullanır.
import fs from 'node:fs'
import path from 'node:path'
import { normalizeGameData, ueGameDataManifest, ueGameplayManifest } from '../../shared/gamedata'
import { L } from '../../shared/i18n'
import type { GameDataTable, Project } from '../../shared/types'
import { resourcePath } from '../util'
import { runInUe } from './ue'

const withVar = (name: string, data: unknown, file: string): string =>
  `import base64, json\n${name} = json.loads(base64.b64decode("${Buffer.from(JSON.stringify(data), 'utf8').toString('base64')}").decode("utf-8"))\n` +
  fs.readFileSync(resourcePath('python', file), 'utf8')

function forgeResult<T>(r: { output: string; result: string }, fallback: string): T {
  const line = r.output.split('\n').find((l) => l.startsWith('FORGE_RESULT '))
  if (!line) throw new Error(r.result || r.output.slice(-400) || fallback)
  return JSON.parse(line.slice(13)) as T
}

export interface GameDataUeResult {
  tables: { key: string; class: string; created: number; updated: number; missing_refs: string[] }[]
  errors: string[]
  notes: string[]
  root: string
  via: string
}

/** saveDir verilirse betik oraya da yazılır (Unreal kapalıyken elle çalıştırmak için) */
export async function exportGameDataToUe(project: Project, tables?: GameDataTable[], saveDir?: string): Promise<GameDataUeResult> {
  const manifest = ueGameDataManifest(project, normalizeGameData(project.gameData), tables)
  if (!manifest.tables.length) throw new Error(L('Aktarılacak oyun verisi yok', 'No game data to export', '没有可导出的游戏数据'))
  const script = withVar('GD', manifest, 'ue_gamedata.py')
  if (saveDir) {
    fs.mkdirSync(saveDir, { recursive: true })
    fs.writeFileSync(path.join(saveDir, 'ue_gamedata.py'), script)
  }
  const r = await runInUe(script, 5 * 60 * 1000)
  const res = forgeResult<Omit<GameDataUeResult, 'root' | 'via'>>(r, L('Unreal betiği çalışmadı', 'The Unreal script did not run', 'Unreal 脚本未运行'))
  return { ...res, root: manifest.root, via: r.via }
}

export interface GameplayUeResult {
  blueprints: { name: string; path: string; status: string; compile?: string }[]
  errors: string[]
  via: string
}

export async function buildGameplay(project: Project, o?: { only?: string[]; rebuild?: boolean }): Promise<GameplayUeResult> {
  const r = await runInUe(withVar('GP', ueGameplayManifest(project, o), 'ue_gameplay.py'), 10 * 60 * 1000)
  const res = forgeResult<Omit<GameplayUeResult, 'via'>>(
    r,
    L(
      'Unreal betiği çalışmadı (5.8: Editor Toolset eklentisi, 5.9+: Blueprint Toolsets eklentisi açık mı?)',
      'The Unreal script did not run (is the Editor Toolset plugin (5.8) or the Blueprint Toolsets plugin (5.9+) enabled?)',
      'Unreal 脚本未运行（是否已启用 Editor Toolset 插件（5.8）或 Blueprint Toolsets 插件（5.9+）？）'
    )
  )
  return { ...res, via: r.via }
}
