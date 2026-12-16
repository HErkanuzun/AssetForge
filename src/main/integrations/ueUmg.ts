// SPDX-License-Identifier: AGPL-3.0-only
// Tasarım ekranları → Unreal UMG Widget Blueprint'leri + BP_AF_HUD (ue_umg.py; 5.8: UMG Toolset, 5.9+: WidgetBlueprintEditorSubsystem).
// Unreal MCP, araç setinin yakaladığı betik hatalarında yazdırılan çıktıyı döndürmeyebilir: betik sonucu ayrıca
// geçici bir JSON dosyasına yazar, çıktıda FORGE_RESULT yoksa oradan okunur.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Project } from '../../shared/types'
import { umgPlan, type UmgResult } from '../../shared/umg'
import { resourcePath } from '../util'
import { runInUe } from './ue'
import { L } from '../../shared/i18n'

export async function buildUmg(project: Project, o: { rebuild?: boolean } = {}): Promise<UmgResult> {
  const plan = umgPlan(project, o)
  if (!plan.screens.length)
    throw new Error(
      L(
        'Tasarım sayfasında ekran yok: önce Arayüz sekmesinde ekran ekleyin ya da ürettirin',
        'There are no screens on the Design page: add or generate screens on the UI tab first',
        '设计页面中没有屏幕：请先在 UI 标签页中添加或生成屏幕'
      )
    )
  const out = path.join(os.tmpdir(), `af-umg-${process.pid}-${Date.now()}.json`)
  const b64 = Buffer.from(JSON.stringify({ ...plan, out: out.replaceAll('\\', '/') }), 'utf8').toString('base64')
  const script = `import base64, json\nUM = json.loads(base64.b64decode("${b64}").decode("utf-8"))\n` + fs.readFileSync(resourcePath('python', 'ue_umg.py'), 'utf8')
  let failure: unknown = null
  let text = ''
  let via = ''
  try {
    const r = await runInUe(script, 10 * 60 * 1000)
    via = r.via
    text =
      r.output
        .split('\n')
        .find((l) => l.startsWith('FORGE_RESULT '))
        ?.slice(13) ?? ''
    if (!text) failure = new Error(r.result || r.output.slice(-400) || L('Unreal UMG betiği çalışmadı', 'The Unreal UMG script did not run', 'Unreal UMG 脚本未运行'))
  } catch (e) {
    failure = e
  }
  try {
    if (!text && fs.existsSync(out)) text = fs.readFileSync(out, 'utf8')
  } finally {
    fs.rmSync(out, { force: true })
  }
  if (!text)
    throw failure instanceof Error
      ? failure
      : new Error(
          L(
            'Unreal UMG betiği çalışmadı (5.8: UMG Toolset eklentisi, 5.9+: Blueprint Toolsets eklentisi açık mı?)',
            'The Unreal UMG script did not run (is the UMG Toolset plugin (5.8) or the Blueprint Toolsets plugin (5.9+) enabled?)',
            'Unreal UMG 脚本未运行（是否已启用 UMG Toolset 插件（5.8）或 Blueprint Toolsets 插件（5.9+）？）'
          )
        )
  const res = JSON.parse(text) as Omit<UmgResult, 'root' | 'via'>
  return { ...res, root: plan.root, via }
}
