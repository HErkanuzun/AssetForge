// SPDX-License-Identifier: AGPL-3.0-only
// MCP API dondurma: dışarıya açılan araçların adları ve parametreleri docs/api/mcp-tools.json'da sabit.
// Geriye uyumsuz değişiklik (araç silme / yeniden adlandırma, parametre silme ya da türünü değiştirme,
// yeni zorunlu parametre, enum değeri silme, salt okunur aracın yazar hale gelmesi) test hatasıdır.
// Ekleme serbest; dosyayı güncellemek için: npm run api:snapshot
// Bilerek uyumsuz değişiklik (ana sürüm): AF_API_BREAKING=1 npm run api:snapshot
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { builtinTools } from '../src/main/agent/tools'

const FILE = path.join(import.meta.dirname, '../docs/api/mcp-tools.json')

interface Param {
  type: string
  required: boolean
  enum?: string[]
}
interface ToolShape {
  name: string
  readOnly: boolean
  confirm: boolean
  params: Record<string, Param>
}

function typeOf(s: Record<string, unknown>): string {
  if (typeof s.type === 'string') return s.type === 'integer' ? 'number' : s.type
  if (Array.isArray(s.type)) return [...new Set((s.type as string[]).map((t) => (t === 'integer' ? 'number' : t)))].sort().join('|')
  const alt = (s.anyOf ?? s.oneOf) as Record<string, unknown>[] | undefined
  if (alt) return [...new Set(alt.map(typeOf))].sort().join('|')
  if (s.enum) return 'string'
  return 'any'
}

function shape(): ToolShape[] {
  return builtinTools()
    .map((t) => {
      const props = (t.inputSchema.properties ?? {}) as Record<string, Record<string, unknown>>
      const req = new Set((t.inputSchema.required ?? []) as string[])
      const params: Record<string, Param> = {}
      for (const k of Object.keys(props).sort()) {
        const p = props[k]
        params[k] = { type: typeOf(p), required: req.has(k), ...(Array.isArray(p.enum) ? { enum: (p.enum as string[]).map(String).sort() } : {}) }
      }
      return { name: t.name, readOnly: !!t.readOnly, confirm: !!t.confirm, params }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** Dondurulmuş API'ye göre geriye uyumsuz değişiklikler */
export function breakingChanges(frozen: ToolShape[], now: ToolShape[]): string[] {
  const out: string[] = []
  const cur = new Map(now.map((t) => [t.name, t]))
  for (const f of frozen) {
    const t = cur.get(f.name)
    if (!t) {
      out.push(`araç kaldırıldı: ${f.name}`)
      continue
    }
    if (f.readOnly && !t.readOnly) out.push(`${f.name}: salt okunur değil artık`)
    for (const [k, p] of Object.entries(f.params)) {
      const q = t.params[k]
      if (!q) out.push(`${f.name}.${k}: parametre kaldırıldı`)
      else {
        if (q.type !== p.type && !q.type.split('|').includes(p.type)) out.push(`${f.name}.${k}: tür ${p.type} → ${q.type}`)
        if (q.required && !p.required) out.push(`${f.name}.${k}: zorunlu oldu`)
        for (const e of p.enum ?? []) if (q.enum && !q.enum.includes(e)) out.push(`${f.name}.${k}: '${e}' değeri kaldırıldı`)
      }
    }
    for (const [k, q] of Object.entries(t.params)) if (q.required && !f.params[k]) out.push(`${f.name}.${k}: yeni zorunlu parametre`)
  }
  return out
}

const frozen: ToolShape[] | null = fs.existsSync(FILE) ? (JSON.parse(fs.readFileSync(FILE, 'utf8')) as { tools: ToolShape[] }).tools : null

describe('MCP API dondurma', () => {
  const now = shape()

  it('araç adları benzersiz ve snake_case', () => {
    const names = now.map((t) => t.name)
    expect(new Set(names).size).toBe(names.length)
    for (const n of names) expect(n).toMatch(/^[a-z][a-z0-9_]*$/)
  })

  it('dondurulmuş API ile geriye uyumlu', () => {
    if (!frozen) return
    const br = breakingChanges(frozen, now)
    if (process.env.AF_API_BREAKING === '1') return
    expect(br, 'Geriye uyumsuz MCP API değişikliği. Bilerek yapıldıysa: AF_API_BREAKING=1 npm run api:snapshot').toEqual([])
  })

  it('docs/api/mcp-tools.json güncel (npm run api:snapshot)', async () => {
    const doc = { api: 1, note: 'AssetForge MCP araçları (tests/apiFreeze.test.ts üretir; elle düzenleme)', tools: now }
    await expect(JSON.stringify(doc, null, 2) + '\n').toMatchFileSnapshot(FILE)
  })

  it('uyumsuzluk denetimi değişiklikleri yakalar', () => {
    const base: ToolShape[] = [{ name: 'a', readOnly: true, confirm: false, params: { x: { type: 'string', required: true }, k: { type: 'string', required: false, enum: ['p', 'q'] } } }]
    expect(breakingChanges(base, base)).toEqual([])
    expect(breakingChanges(base, [])).toEqual(['araç kaldırıldı: a'])
    const changed: ToolShape[] = [
      { name: 'a', readOnly: false, confirm: false, params: { x: { type: 'number', required: true }, k: { type: 'string', required: true, enum: ['p'] }, y: { type: 'string', required: true } } }
    ]
    expect(breakingChanges(base, changed)).toEqual(['a: salt okunur değil artık', 'a.x: tür string → number', 'a.k: zorunlu oldu', "a.k: 'q' değeri kaldırıldı", 'a.y: yeni zorunlu parametre'])
    // Ekleme ve genişletme serbest
    const added: ToolShape[] = [
      { ...base[0], params: { ...base[0].params, z: { type: 'string', required: false }, x: { type: 'number|string', required: true } } },
      { name: 'b', readOnly: false, confirm: true, params: {} }
    ]
    expect(breakingChanges(base, added)).toEqual([])
  })
})
