// SPDX-License-Identifier: AGPL-3.0-only
// Bölge ortamı (main): açık seviyeye güneş, gökyüzü, sis ve bulutu bölgenin saatine ve biyomuna göre kurar (ue_env.py).
import fs from 'node:fs'
import { L } from '../../shared/i18n'
import type { Region } from '../../shared/types'
import { envFor } from '../../shared/world'
import { runInUe } from '../integrations/ue'
import { resourcePath } from '../util'

export interface EnvResult {
  notes: string[]
  errors: string[]
  via: 'remote' | 'mcp'
}

export function envScript(region: Region): string {
  const b64 = Buffer.from(JSON.stringify(envFor(region)), 'utf8').toString('base64')
  return `import base64, json\nENV = json.loads(base64.b64decode("${b64}").decode("utf-8"))\n` + fs.readFileSync(resourcePath('python', 'ue_env.py'), 'utf8')
}

export async function applyEnvironment(region: Region): Promise<EnvResult> {
  const r = await runInUe(envScript(region), 2 * 60 * 1000)
  const line = r.output.split('\n').find((l) => l.startsWith('FORGE_RESULT '))
  if (!line) throw new Error(r.result || r.output.slice(-400) || L('Unreal betiği çalışmadı', 'The Unreal script did not run', 'Unreal 脚本未运行'))
  return { ...(JSON.parse(line.slice(13)) as { notes: string[]; errors: string[] }), via: r.via }
}
