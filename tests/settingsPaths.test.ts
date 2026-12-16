// SPDX-License-Identifier: AGPL-3.0-only
// Hata ve yardım metinlerindeki "Ayarlar → <bölüm>" / "Settings → <section>" yönlendirmeleri gerçek bir ayar
// bölümüne gitmeli (v0.39 test raporu: "Ayarlar → Bağlantılar" diye bir bölüm yoktu). Bildirimdeki "Ayarları aç"
// düğmesi de aynı adlardan bölümü bulur.
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { settingsSectionOf } from '../src/renderer/src/settingsLink'

const root = path.join(__dirname, '..')
const settingsSrc = fs.readFileSync(path.join(root, 'src/renderer/src/pages/SettingsPage.tsx'), 'utf8')
const sections = [...settingsSrc.matchAll(/id: '(\w+)',\s*label: (?:L\('([^']+)', '([^']+)', '([^']+)'\)|'([^']+)')/g)].map((m) => ({
  id: m[1],
  Ayarlar: m[2] ?? m[5],
  Settings: m[3] ?? m[5],
  设置: m[4] ?? m[5]
}))

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [path.join(dir, e.name)] : []))
}

describe('settings paths in messages', () => {
  it('reads the settings sections', () => {
    expect(sections.map((s) => s.id)).toEqual(['account', 'connect', 'models', 'quality', 'project', 'tools', 'anim', 'unreal', 'mcp', 'web', 'about'])
  })

  it('every "Settings → …" in a message starts with a real section name', () => {
    const bad: string[] = []
    for (const f of files(path.join(root, 'src'))) {
      const lines = fs.readFileSync(f, 'utf8').split('\n')
      lines.forEach((line, i) => {
        const t = line.trim()
        if (t.startsWith('//') || t.startsWith('/*') || t.startsWith('*')) return
        for (const m of line.matchAll(/(Ayarlar|Settings|设置) → /g)) {
          const before = line.slice(Math.max(0, m.index - 24), m.index)
          // başka sitelerin ayarları (ör. "huggingface.co → Settings → Access Tokens")
          if (/\.(co|com|io|ai|org) → $/.test(before)) continue
          // Unreal'ın kendi ayarları (World Settings, Project Settings, Editor Preferences → Plugins)
          if (/(World |Project |Editor |Proje |Dünya |项目|世界|关卡|编辑器)$/.test(before)) continue
          const rest = line.slice(m.index + m[0].length)
          const names = sections.map((s) => s[m[1] as 'Ayarlar' | 'Settings' | '设置'])
          if (!names.some((n) => rest.startsWith(n))) bad.push(`${path.relative(root, f)}:${i + 1}  ${m[0]}${rest.slice(0, 40)}`)
        }
      })
    }
    expect(bad).toEqual([])
  })

  it('finds the section to open from a message', () => {
    expect(settingsSectionOf('Claude API anahtarı geçersiz (Ayarlar → Hesaplar ve API).')).toBe('connect')
    expect(settingsSectionOf('Blender not found. Settings → Local tools → Blender')).toBe('tools')
    expect(settingsSectionOf('The selected LLM provider was not found (Settings → AI models)')).toBe('models')
    expect(settingsSectionOf('未找到 Blender。请在设置 → 本地工具 → Blender 中选择路径。')).toBe('tools')
    expect(settingsSectionOf('Hesaplar ve API')).toBeNull()
    expect(settingsSectionOf('Bir şey ters gitti')).toBeNull()
  })
})
