// SPDX-License-Identifier: AGPL-3.0-only
// Proje dosyası biçimi: eski dosyalar yedeklenip yükseltilir, daha yeni biçim açılmaz ve üzerine yazılmaz.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { formatOf, headFormat, MIGRATIONS, PROJECT_FORMAT, ProjectTooNewError, serializeProject, upgradeProject } from '../src/shared/projectFormat'
import { defaultProject, PIPELINE_TEMPLATES } from '../src/shared/templates'
import { loadProject, saveProject } from '../src/main/project'

const dirs: string[] = []
function tmpProject(content?: unknown): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'af-format-'))
  dirs.push(d)
  if (content !== undefined) fs.writeFileSync(path.join(d, 'forge-project.json'), typeof content === 'string' ? content : JSON.stringify(content, null, 2))
  return d
}
afterEach(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true })
})

/** v0.1–v0.6 döneminden: `version` alanı yok, Proje Kitabı eksik alanlı */
const LEGACY = {
  name: 'Eski Proje',
  bible: { projectName: 'Kırılma', genre: 'Aksiyon', technical: { polyBudget: '20k' } },
  assets: [{ id: 'KAR001', name: 'Savaşçı', kind: 'character', status: 'Bekliyor', description: '', extra: { Biyom: 'Çöl' } }]
}

describe('proje biçimi', () => {
  it('her biçimden bir sonrakine yükseltme adımı var', () => {
    for (let v = 0; v < PROJECT_FORMAT; v++) expect(typeof MIGRATIONS[v]).toBe('function')
  })

  it('biçim numarası dosyanın başında yazılır', () => {
    const text = serializeProject({ ...defaultProject('x'), rev: 7 } as never)
    expect(text.startsWith(`{\n  "version": ${PROJECT_FORMAT},`)).toBe(true)
    expect(headFormat(text.slice(0, 64))).toBe(PROJECT_FORMAT)
    expect(JSON.parse(text).rev).toBeUndefined()
    expect(headFormat('{"name":"x","version":3}')).toBe(0)
  })

  it('formatOf: alan yoksa ya da geçersizse 0', () => {
    expect(formatOf({})).toBe(0)
    expect(formatOf({ version: '1' })).toBe(0)
    expect(formatOf({ version: -2 })).toBe(0)
    expect(formatOf({ version: 1 })).toBe(1)
  })

  it('eski dosya yükseltilir; eksik alanlar ve hazır hatlar tamamlanır, veri değişmez', () => {
    const { project, from, upgraded } = upgradeProject(structuredClone(LEGACY))
    expect(from).toBe(0)
    expect(upgraded).toBe(true)
    expect(project.version).toBe(PROJECT_FORMAT)
    expect(project.bible.projectName).toBe('Kırılma')
    expect(project.bible.technical.polyBudget).toBe('20k')
    expect(project.bible.technical.naming).toBeTruthy()
    expect(project.assets[0].extra?.Biyom).toBe('Çöl')
    expect(project.pipelines.length).toBe(PIPELINE_TEMPLATES.length)
    expect(project.clips).toEqual([])
  })

  it('daha yeni biçim açılmaz', () => {
    expect(() => upgradeProject({ ...LEGACY, version: PROJECT_FORMAT + 1 })).toThrow(ProjectTooNewError)
    expect(() => upgradeProject([])).toThrow()
  })
})

describe('diskte', () => {
  it('eski dosya bir kez yedeklenir ve yeni biçimle yazılır', () => {
    const d = tmpProject(LEGACY)
    const original = fs.readFileSync(path.join(d, 'forge-project.json'), 'utf8')
    const p = loadProject(d)
    expect(p.version).toBe(PROJECT_FORMAT)
    const backup = path.join(d, 'forge-project.format0.backup.json')
    expect(fs.readFileSync(backup, 'utf8')).toBe(original)
    const disk = fs.readFileSync(path.join(d, 'forge-project.json'), 'utf8')
    expect(headFormat(disk)).toBe(PROJECT_FORMAT)
    // İkinci açılış: yükseltme yok, yedek değişmez
    fs.writeFileSync(backup, 'ilk yedek')
    loadProject(d)
    expect(fs.readFileSync(backup, 'utf8')).toBe('ilk yedek')
  })

  it('güncel biçimdeki dosyaya yükleme sırasında dokunulmaz', () => {
    const d = tmpProject()
    saveProject(d, defaultProject('yeni'))
    const file = path.join(d, 'forge-project.json')
    const before = fs.statSync(file).mtimeMs
    const text = fs.readFileSync(file, 'utf8')
    loadProject(d)
    expect(fs.readFileSync(file, 'utf8')).toBe(text)
    expect(fs.statSync(file).mtimeMs).toBe(before)
    expect(fs.readdirSync(d).filter((f) => f.includes('backup'))).toEqual([])
  })

  it('yeni proje güncel biçimle oluşur', () => {
    const d = tmpProject()
    const p = loadProject(d)
    expect(p.version).toBe(PROJECT_FORMAT)
    expect(headFormat(fs.readFileSync(path.join(d, 'forge-project.json'), 'utf8'))).toBe(PROJECT_FORMAT)
  })

  it('daha yeni sürümün kaydettiği dosya açılmaz ve üzerine yazılmaz', () => {
    const future = { version: PROJECT_FORMAT + 1, name: 'Gelecek', bible: {}, assets: [], pipelines: [], newField: { x: 1 } }
    const d = tmpProject(future)
    const file = path.join(d, 'forge-project.json')
    const text = fs.readFileSync(file, 'utf8')
    expect(() => loadProject(d)).toThrow(ProjectTooNewError)
    expect(() => saveProject(d, defaultProject('eski'))).toThrow(/daha yeni/)
    expect(fs.readFileSync(file, 'utf8')).toBe(text)
  })
})
