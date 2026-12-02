// SPDX-License-Identifier: AGPL-3.0-only
// Canlı: uygulamanın kendi akışları bu bilgisayardaki CLI ile (anahtar yok): prompt motoru ve brief sohbeti. Normalde atlanır:
//   AF_CLI_LIVE=1 npx vitest run tests/cliApp.live.test.ts            (Claude Code, en ucuz model)
//   AF_CLI_LIVE=1 AF_CLI_ENGINE=codex npx vitest run tests/cliApp.live.test.ts
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'af-cliapp-'))
vi.mock('electron', () => ({ app: { getPath: () => home, isPackaged: false }, safeStorage: { isEncryptionAvailable: () => false } }))
// Gerçek anahtar ortamdan gelmesin: akış yalnızca CLI ile yürümeli
delete process.env.ANTHROPIC_API_KEY

import { createBrief, sendBrief } from '../src/main/providers/brief'
import { generatePrompt } from '../src/main/providers/claude'
import { cliProvider, setSettings } from '../src/main/settings'
import { defaultBible, defaultProject } from '../src/shared/templates'
import type { AssetSpec, BriefEvent, CliEngine } from '../src/shared/types'

const LIVE = process.env.AF_CLI_LIVE === '1'
const ENGINE = (process.env.AF_CLI_ENGINE as CliEngine) || 'claude'
const MIN = 60_000

describe.skipIf(!LIVE)(`uygulama akışları CLI ile (${ENGINE})`, () => {
  afterAll(() => fs.rmSync(home, { recursive: true, force: true }))

  it(
    'tek tıkla seçim: sağlayıcı eklenir, üç görev ona atanır',
    () => {
      const p = { ...cliProvider(ENGINE), model: ENGINE === 'claude' ? 'haiku' : '' }
      setSettings({ llmProviders: [p], llmRoles: { assistant: p.id, prompts: p.id, vision: p.id } })
      expect(p).toMatchObject({ id: `cli_${ENGINE}`, kind: 'cli', cli: ENGINE, vision: true })
    },
    MIN
  )

  it(
    'prompt motoru: asset satırından Meshy prompt’u',
    async () => {
      const asset = { id: 'PRP01', name: 'Paslı pikap', kind: 'model', category: 'Araç', subcategory: '', description: 'Çölde giden paslı, sevimli bir pikap', extra: {} } as unknown as AssetSpec
      const r = await generatePrompt({ bible: defaultBible(), asset, targetId: 'meshy_text3d', extra: '', feedback: [] })
      console.log(`[cliapp] prompt ${JSON.stringify(r)}`)
      expect(r.data.prompt.length).toBeGreaterThan(20)
      expect(r.data.prompt.length).toBeLessThanOrEqual(800)
      expect(r.usd).toBe(0)
    },
    5 * MIN
  )

  it(
    'brief sohbeti: yönetmen soru sorar ya da brief’i doldurur',
    async () => {
      const dir = path.join(home, 'proj')
      fs.mkdirSync(dir, { recursive: true })
      const project = defaultProject('CLI')
      const b = createBrief(dir, { title: 'Pikap' })
      const events: BriefEvent[] = []
      const out = await sendBrief(dir, project, b.id, { text: 'Çölde giden paslı ama sevimli bir pikap — toz, motor sesi, çarpışma' }, (e) => events.push(e))
      console.log(`[cliapp] brief view ${JSON.stringify(out.view).slice(0, 1500)}`)
      const errors = events.filter((e) => e.type === 'error')
      expect(errors, JSON.stringify(errors)).toEqual([])
      // Yönetmen ya soru sorar (ask_question) ya da alanları / kiti doldurup konuşur
      expect(out.view.some((v) => v.kind === 'question' || v.kind === 'assistant')).toBe(true)
      expect(out.view.some((v) => v.kind === 'event' && /yanıtlamadı|did not answer/i.test(v.text))).toBe(false)
    },
    8 * MIN
  )
})
