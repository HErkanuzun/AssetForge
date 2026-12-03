// SPDX-License-Identifier: AGPL-3.0-only
// Hikâye Odası yapay zekâsını gerçek bir motorla dener. Normalde atlanır:
//   AF_STORY_ENGINE=claude-code npx vitest run tests/story.live.test.ts
import { describe, expect, it } from 'vitest'
import { storyAi } from '../src/main/ai/story'
import { CARD_COLORS, makeCards, newCircle } from '../src/shared/story'
import { defaultProject } from '../src/shared/templates'

const engine = process.env.AF_STORY_ENGINE as 'api' | 'claude-code' | 'codex' | undefined
const live = describe.skipIf(!engine)

const project = () => {
  const p = defaultProject('Kum')
  p.bible.projectName = 'Kum Yolu'
  p.bible.genre = 'Hikâye odaklı hayatta kalma'
  p.storyRoom = {
    chapters: [
      {
        id: 'c1',
        title: 'Rüzgârın Dindiği Gece',
        summary: '',
        status: 'draft',
        text: 'Rüzgâr dindiğinde kimse sevinmedi. Selim deri haritayı ateşin başına getirdi. "Bu harita hiçbir yere çıkmıyor," dedi. Leyla babasının sözünü hatırladı: Çölde yalan, sudan önce biter.'
      }
    ],
    cards: makeCards([], [{ title: 'Kuyudaki ses', text: 'Ses Leyla’nın adını biliyor.', color: 'white' }]),
    links: [],
    circles: [newCircle('quest', 'Ana döngü')],
    voice: 'Üçüncü şahıs, geçmiş zaman'
  }
  return p
}

live('canlı Hikâye Odası', () => {
  it('bölümü özetler ve panoya kart önerir', async () => {
    const p = project()
    const sum = await storyAi({ action: 'summarize', project: p, engine: engine!, chapterId: 'c1' })
    console.log('[özet]', sum.summary, '|', sum.note)
    expect(sum.summary!.length).toBeGreaterThan(20)
    const cards = await storyAi({ action: 'cards', project: p, engine: engine!, count: 3 })
    console.log('[kartlar]', JSON.stringify(cards.cards))
    expect(cards.cards!.length).toBeGreaterThan(0)
    for (const c of cards.cards!) expect(CARD_COLORS).toContain(c.color)
  }, 600_000)
})
