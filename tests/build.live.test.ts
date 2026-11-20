// SPDX-License-Identifier: AGPL-3.0-only
// Canlı: gerçek UE 5.8 RunUAT ile boş bir Blueprint projesini Win64 Development olarak paketler (AF_UAT_LIVE=1).
// Kullanıcının projesine dokunmaz; geçici klasörde proje kurar, sonunda siler. İlk çalıştırma uzun sürebilir.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { expect, it, vi } from 'vitest'

vi.mock('../src/main/integrations/ue', () => ({ runInUe: vi.fn(async () => Promise.reject(new Error('editör kullanılmıyor'))) }))

import { runBuild } from '../src/main/release/build'
import { defaultProject } from '../src/shared/templates'

const ENGINE = process.env.AF_UE_ENGINE || 'C:\\Program Files\\Epic Games\\UE_5.8\\Engine'
const live = process.env.AF_UAT_LIVE === '1' && fs.existsSync(path.join(ENGINE, 'Build', 'BatchFiles', 'RunUAT.bat'))

it.skipIf(!live)(
  'boş Blueprint projesi → çalışan Win64 paketi',
  async () => {
    const root = fs.mkdtempSync(path.join(process.env.AF_UAT_TMP || os.tmpdir(), 'af-uat-'))
    try {
      const pdir = path.join(root, 'BosOyun')
      fs.mkdirSync(path.join(pdir, 'Config'), { recursive: true })
      fs.mkdirSync(path.join(pdir, 'Content'), { recursive: true })
      const up = path.join(pdir, 'BosOyun.uproject')
      fs.writeFileSync(up, JSON.stringify({ FileVersion: 3, EngineAssociation: '5.8', Category: '', Description: '', Plugins: [] }, null, 2))
      fs.writeFileSync(path.join(pdir, 'Config', 'DefaultGame.ini'), '[/Script/EngineSettings.GeneralProjectSettings]\nProjectID=0F0E0D0C0B0A09080706050403020100\nProjectVersion=0.0.1\n')
      const project = defaultProject('UAT Canlı')
      project.bible.projectName = 'Bos Oyun'
      const stages: string[] = []
      const r = await runBuild(
        project,
        path.join(root, 'af'),
        { uproject: up, engineDir: ENGINE, steamAppId: '480', steamDepotId: '481' },
        { config: 'Development', version: '', clean: false, zip: true },
        (l) => /COMMAND STARTED|ExitCode|BUILD (SUCCESSFUL|FAILED)|Error:/.test(l) && console.log(l),
        (s) => stages.push(s)
      )
      console.log(
        JSON.stringify({ ok: r.ok, stages, exe: r.exe, files: r.files, mb: Math.round(r.bytes / 1048576), seconds: r.seconds, zip: !!r.zip, warnings: r.warnings, errors: r.errors.slice(-5) })
      )
      expect(r.ok).toBe(true)
      expect(r.exe).toBe('BosOyun.exe')
      expect(stages).toContain('cook')
      expect(fs.existsSync(path.join(r.gameDir, 'BosOyun', 'Content', 'Paks'))).toBe(true)
      expect(r.zip && fs.statSync(r.zip).size).toBeGreaterThan(1e6)
      expect(r.steam && fs.existsSync(r.steam.vdf)).toBe(true)
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  },
  90 * 60 * 1000
)
