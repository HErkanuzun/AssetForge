// SPDX-License-Identifier: AGPL-3.0-only
// "Unreal'da aranabilir yap": AssetForge.* metaverisini açık Unreal projesinde Asset Registry etiketi yapar (Proje Ayarları
// → Asset Manager → Metadata Tags For Asset Registry, Config/DefaultGame.ini'ye de yazılır) ve önceden aktarılmış asset'leri
// yeniden kaydeder. Sonra Content Browser'da "AssetForge.Id=P01" ya da "AssetForge.Kind=sfx" ile aranır. Unreal tarafı
// resources/python/ue_search.py.
import fs from 'node:fs'
import { UE_SEARCH_TAGS } from '../../shared/ueSearch'
import type { Project } from '../../shared/types'
import { L } from '../../shared/i18n'
import { resourcePath } from '../util'
import { runInUe } from './ue'

export interface UeSearchResult {
  /** DefaultGame.ini'ye yeni yazılan etiketler */
  written: string[]
  /** ayar dosyası */
  config: string
  /** etiketleri çıkarılsın diye yeniden kaydedilen asset'ler */
  resaved: number
  /** zaten etiketli olanlar */
  tagged: number
}

export function searchScript(root: string, helper: string): string {
  const cfg = Buffer.from(JSON.stringify({ root, tags: UE_SEARCH_TAGS }), 'utf8').toString('base64')
  return `${helper}
import base64, json
C = json.loads(base64.b64decode("${cfg}").decode("utf-8"))
config, written, _present = forge_search_ini(C["tags"])
forge_search_live()
resaved, tagged = forge_search_resave(C["root"], C["tags"][0])
print("OUT " + json.dumps({"written": written, "config": config, "resaved": resaved, "tagged": tagged}))
`
}

export async function makeUeSearchable(project: Pick<Project, 'bible'>): Promise<UeSearchResult> {
  const root = (project.bible.technical.ueContentRoot || '/Game/AssetForge').replace(/\/+$/, '')
  const helper = fs.readFileSync(resourcePath('python', 'ue_search.py'), 'utf8')
  const r = await runInUe(searchScript(root, helper), 300_000)
  const line = r.output.split('\n').find((l) => l.startsWith('OUT '))
  if (!r.success || !line)
    throw new Error(
      L(
        `Unreal'da arama açılamadı: ${r.result || r.output.slice(-300)}`,
        `Could not turn on search in Unreal: ${r.result || r.output.slice(-300)}`,
        `无法在 Unreal 中启用搜索：${r.result || r.output.slice(-300)}`
      )
    )
  return JSON.parse(line.slice(4)) as UeSearchResult
}
