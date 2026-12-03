// SPDX-License-Identifier: AGPL-3.0-only
// Canlı: "Yapay zekâ ile doldur" bu bilgisayardaki Claude Code ile (giriş yapılmış olmalı). Normalde atlanır:
//   AF_AIFILL_LIVE=1 npx vitest run tests/aiFill.live.test.ts
// Aboneliğinizden birkaç küçük istek kullanır (en ucuz model).
import { describe, expect, it, vi } from 'vitest'
import { bibleIdentitySpec, paletteSpec } from '../src/shared/aiForms'
import { defaultProject } from '../src/shared/templates'

vi.mock('../src/main/settings', async (orig) => ({
  ...(await orig<typeof import('../src/main/settings')>()),
  cliProvider: (cli: 'claude' | 'codex') => ({ id: `cli_${cli}`, name: cli, kind: 'cli', cli, baseUrl: '', model: cli === 'claude' ? 'haiku' : '', vision: true })
}))

const LIVE = process.env.AF_AIFILL_LIVE === '1'
const MIN = 60_000

describe.skipIf(!LIVE)('yapay zekâ ile doldur (canlı, Claude Code)', () => {
  const p = defaultProject('/tmp/aifill')

  it(
    'belirsiz istekte soru sorar',
    async () => {
      const { aiAsk } = await import('../src/main/ai/formFill')
      const r = await aiAsk({ spec: bibleIdentitySpec(p.bible), prompt: 'bir oyun', engine: 'claude-code', project: p })
      console.log(`[ask] ${JSON.stringify(r.questions)}`)
      expect(r.questions.length).toBeGreaterThan(0)
      for (const q of r.questions) expect(q.options.length).toBeGreaterThanOrEqual(2)
    },
    3 * MIN
  )

  it(
    'Proje Kitabı kimliğini doldurur',
    async () => {
      const { aiFill } = await import('../src/main/ai/formFill')
      const r = await aiFill({
        spec: bibleIdentitySpec(p.bible),
        prompt: 'Kıyamet sonrası Anadolu’da geçen, araç odaklı bir hayatta kalma oyunu',
        answers: [{ question: 'Görsel stil?', answer: 'Stilize gerçekçi' }],
        engine: 'claude-code',
        project: p
      })
      console.log(`[fill] ${JSON.stringify(r)}`)
      const v = r.values ?? {}
      expect(String(v.genre)).not.toBe('')
      expect(Array.isArray(v.moodKeywords)).toBe(true)
      expect((v.moodKeywords as string[]).length).toBeGreaterThan(1)
      expect(String(v.artDirection).length).toBeGreaterThan(40)
    },
    3 * MIN
  )

  it(
    'palete yeni renkler ekler',
    async () => {
      const { aiFill } = await import('../src/main/ai/formFill')
      p.bible.artDirection = 'Rusty post-apocalyptic Anatolia, sun-bleached, dusty'
      const r = await aiFill({ spec: { ...paletteSpec(p.bible), maxItems: 5 }, prompt: '5 renk', engine: 'claude-code', project: p })
      console.log(`[palette] ${JSON.stringify(r.items)}`)
      expect(r.items!.length).toBeGreaterThan(0)
      expect(r.items!.length).toBeLessThanOrEqual(5)
      for (const it of r.items!) expect(String(it.hex)).toMatch(/^#[0-9A-F]{6}$/)
    },
    3 * MIN
  )
})
