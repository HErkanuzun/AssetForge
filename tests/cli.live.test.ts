// SPDX-License-Identifier: AGPL-3.0-only
// Canlı: bu bilgisayardaki Claude Code ve Codex (giriş yapılmış olmalı) dil modeli olarak. Normalde atlanır:
//   AF_CLI_LIVE=1 npx vitest run tests/cli.live.test.ts
// Aboneliğinizden birkaç küçük istek kullanır (Claude tarafında en ucuz model).
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { cliStatus, cliStructured, cliTurn, type Block } from '../src/main/ai/cli'
import type { CliEngine, LlmProvider } from '../src/shared/types'
import { pngBuffer } from './helpers/media'

const LIVE = process.env.AF_CLI_LIVE === '1'
const MIN = 60_000

const provider = (cli: CliEngine): LlmProvider => ({ id: `cli_${cli}`, name: cli, kind: 'cli', cli, baseUrl: '', model: cli === 'claude' ? 'haiku' : '', vision: true })
const red: Block = { type: 'image', source: { type: 'base64', media_type: 'image/png', data: pngBuffer(32, 32, () => [220, 20, 20, 255]).toString('base64') } }
const WEATHER = { name: 'get_weather', description: 'Returns the current weather of a city', input_schema: { type: 'object', properties: { city: { type: 'string' } }, required: ['city'] } }

describe.skipIf(!LIVE)('bu bilgisayardaki CLI dil modeli olarak', () => {
  it(
    'iki CLI de kurulu ve giriş yapılmış',
    async () => {
      const s = await cliStatus()
      console.log(`[cli] ${JSON.stringify(s)}`)
      for (const c of s) expect(c, c.name).toMatchObject({ installed: true, loggedIn: true })
    },
    MIN
  )

  for (const engine of ['claude', 'codex'] as CliEngine[]) {
    it(
      `${engine}: görselli yapılandırılmış yanıt (isteğe bağlı alanlı şema)`,
      async () => {
        const schema = z.object({ color: z.enum(['red', 'green', 'blue']), shade: z.string().optional().describe('optional shade name') })
        const r = await cliStructured(provider(engine), schema, 'You classify images. Answer in the JSON format.', [{ type: 'text', text: 'What is the main color of this image?' }, red])
        console.log(`[cli] ${engine} structured ${JSON.stringify(r)}`)
        expect(r.data.color).toBe('red')
      },
      5 * MIN
    )

    it(
      `${engine}: araç çağrısı ve sonucun ardından yanıt`,
      async () => {
        const sys = 'You are a helpful assistant. Use the tools when needed.'
        const user = { role: 'user' as const, content: [{ type: 'text', text: 'What is the weather in Ankara right now? Use the tool.' }] }
        const t1 = await cliTurn(provider(engine), { system: sys, messages: [user], tools: [WEATHER] })
        console.log(`[cli] ${engine} turn1 ${JSON.stringify(t1.content)}`)
        expect(t1.stop_reason).toBe('tool_use')
        const call = t1.content.find((b) => b.type === 'tool_use')!
        expect(call).toMatchObject({ name: 'get_weather', input: { city: expect.stringMatching(/ankara/i) } })
        const t2 = await cliTurn(provider(engine), {
          system: sys,
          messages: [user, { role: 'assistant', content: t1.content }, { role: 'user', content: [{ type: 'tool_result', tool_use_id: String(call.id), content: 'Sunny, 31 °C' }] }],
          tools: [WEATHER]
        })
        console.log(`[cli] ${engine} turn2 ${JSON.stringify(t2.content)}`)
        expect(t2.stop_reason).toBe('end_turn')
        expect(t2.content.map((b) => String(b.text ?? '')).join(' ')).toMatch(/31/)
      },
      8 * MIN
    )
  }
})
