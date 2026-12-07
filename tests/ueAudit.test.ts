// SPDX-License-Identifier: AGPL-3.0-only
// "Unreal'ı denetle": plan (beklenen klasörler), Unreal'ın döndürdüğünün sınıflanması (yerinde / taşınmış / yok /
// gönderilmedi / kalıntı), betiğe gömme ve "Unreal'da göster"in yalnız içerik yollarını geçirmesi. Canlı Unreal denemesi
// tests/ueLayout.live.test.ts içinde.
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultBible } from '../src/shared/templates'
import { auditPlan, auditReport, PRODUCED, type UeAuditRaw } from '../src/shared/ueAudit'
import { uePaths } from '../src/shared/ueLayout'
import type { AssetSpec, Project } from '../src/shared/types'

vi.mock('electron', () => ({ app: { isPackaged: false, getAppPath: () => path.resolve(__dirname, '..') } }))
const runInUe = vi.fn()
vi.mock('../src/main/integrations/ue', () => ({ runInUe: (...a: unknown[]) => runInUe(...a) }))
const { auditScript, auditUe, showInUe } = await import('../src/main/integrations/ueAudit')

const asset = (id: string, name: string, kind: string, category: string, status = '', parentId?: string) =>
  ({ id, name, kind, category, subcategory: '', description: '', extra: {}, status, parentId }) as unknown as AssetSpec

function project(tags = false): Pick<Project, 'bible' | 'assets'> {
  const bible = defaultBible()
  bible.projectName = 'Kum Yolu'
  bible.technical.ueContentRoot = '/Game/AFL/'
  bible.technical.ueLayout = 'organized'
  bible.technical.ueSearchTags = tags
  const box = asset('P01', 'Ahşap kutu', 'model', 'Sandık', PRODUCED)
  return {
    bible,
    assets: [box, asset('S01', 'Kutu kırılma', 'sfx', 'Ses', PRODUCED, 'P01'), asset('P02', 'Demir kasa', 'model', 'Kasalar', PRODUCED), asset('P03', 'Fıçı', 'model', 'Fici')]
  }
}

describe('Unreal denetimi: plan', () => {
  it('kök sondaki / olmadan, her asset beklenen klasörüyle; kit üyesi ana asset’in klasöründe', () => {
    const p = project()
    const plan = auditPlan(p)
    expect(plan.root).toBe('/Game/AFL')
    expect(plan.project).toBe('Kum Yolu')
    expect(plan.tags).toBe(false)
    const byId = Object.fromEntries(plan.assets.map((a) => [a.id, a]))
    expect(byId.P01).toEqual({ id: 'P01', base: 'P01_AhsapKutu', folder: uePaths(p.bible, p.assets[0]).flat })
    expect(byId.S01.folder).toBe(`${byId.P01.folder}/Audio`)
    expect(auditPlan(project(true)).tags).toBe(true)
  })
})

describe('Unreal denetimi: sınıflama', () => {
  const p = project(true)
  const plan = auditPlan(p)
  const home = plan.assets[0].folder
  const raw: UeAuditRaw = {
    found: {
      // yerinde: model ve dokusu kendi klasöründe, ortak master materyal _Forge'da (taşınmış sayılmaz)
      P01: [`${home}/SM_P01_AhsapKutu`, `${home}/Textures/T_P01_AhsapKutu_BC`, '/Game/AFL/_Forge/M_ForgeMaster', `${home}/SM_P01_AhsapKutu`],
      S01: [`${home}/Audio/SW_S01_KutuKirilma`],
      // taşınmış: kullanıcı başka klasöre almış
      P02: ['/Game/Maps/Props/SM_P02_DemirKasa', `${plan.assets[2].folder}/MI_P02_DemirKasa`]
    },
    orphans: { P09: ['/Game/AFL/Props/Eski/SM_P09_Eski', '/Game/AFL/Props/Eski/SM_P09_Eski'], P07: ['/Game/AFL/Props/X/SM_P07'] },
    scanned: 42
  }
  const r = auditReport(p, plan, raw)
  const row = (id: string) => r.rows.find((x) => x.id === id)!

  it('yerinde, taşınmış, yok ve gönderilmedi', () => {
    expect(row('P01')).toMatchObject({ state: 'ok', outside: [] })
    expect(row('P01').paths).toHaveLength(3) // aynı paket bir kez
    expect(row('S01').state).toBe('ok')
    expect(row('P02')).toMatchObject({ state: 'moved', outside: ['/Game/Maps/Props/SM_P02_DemirKasa'] })
    // P03 hiç üretilmedi: eksik değil, henüz gönderilmedi
    expect(row('P03').state).toBe('pending')
    expect(r.counts).toEqual({ ok: 2, moved: 1, missing: 0, pending: 1 })
    expect(r.scanned).toBe(42)
  })

  it('üretildiği hâlde Unreal’da olmayan "yok" sayılır', () => {
    const r2 = auditReport(p, plan, { found: {}, orphans: {}, scanned: 0 })
    expect(r2.counts).toEqual({ ok: 0, moved: 0, missing: 3, pending: 1 })
  })

  it('kalıntılar kimliğe göre sıralı, yollar tekil', () => {
    expect(r.orphans).toEqual([
      { id: 'P07', paths: ['/Game/AFL/Props/X/SM_P07'] },
      { id: 'P09', paths: ['/Game/AFL/Props/Eski/SM_P09_Eski'] }
    ])
  })
})

describe('Unreal denetimi: Unreal tarafı', () => {
  beforeEach(() => runInUe.mockReset())

  it('plan betiğe base64 gömülür: tırnaklı adlar betiği bozamaz', () => {
    const p = project()
    p.assets[0].name = 'Kutu "x"\n import os'
    const plan = auditPlan(p)
    const code = auditScript(plan, '# yardımcı')
    expect(code.startsWith('# yardımcı\n')).toBe(true)
    expect(code).not.toContain('import os')
    const b64 = /b64decode\("([A-Za-z0-9+/=]+)"\)/.exec(code)![1]
    expect(JSON.parse(Buffer.from(b64, 'base64').toString('utf8'))).toEqual(plan)
  })

  it('denetim: Unreal betiği ue_audit.py ile çalışır, sonuç sınıflanır', async () => {
    runInUe.mockResolvedValue({
      success: true,
      result: '',
      output: `LogPython: x\nOUT ${JSON.stringify({ found: { P01: ['/Game/AFL/Props/Sandik/P01_AhsapKutu/SM_P01_AhsapKutu'] }, orphans: {}, scanned: 5 })}`
    })
    const r = await auditUe(project())
    const code = runInUe.mock.calls[0][0] as string
    expect(code).toContain('def forge_audit(cfg)')
    expect(code).toContain('print("OUT " + json.dumps(forge_audit(C)))')
    expect(r.rows.find((x) => x.id === 'P01')!.state).toBe('ok')
    expect(r.counts.missing).toBe(2)
  })

  it('Unreal yanıt vermezse anlaşılır hata', async () => {
    runInUe.mockResolvedValue({ success: false, result: 'Remote Execution kapalı', output: '' })
    await expect(auditUe(project())).rejects.toThrow(/Unreal denetlenemedi: Remote Execution kapalı/)
  })

  it('"Unreal’da göster" yalnız içerik yollarını geçirir (en çok 200, tekil)', async () => {
    expect(await showInUe(['C:/Windows/x', 'x" ; import os', '', 'Game/x'])).toEqual({ shown: 0 })
    expect(runInUe).not.toHaveBeenCalled()
    runInUe.mockResolvedValue({ success: true, result: '', output: 'OUT {"shown": 2}' })
    const many = Array.from({ length: 250 }, (_, i) => `/Game/AFL/P${i}`)
    expect(await showInUe(['/Game/AFL/A', '/Game/AFL/A', '/Game/AFL/B b', ...many])).toEqual({ shown: 2 })
    const code = runInUe.mock.calls[0][0] as string
    const b64 = /b64decode\("([A-Za-z0-9+/=]+)"\)/.exec(code)![1]
    const sent = JSON.parse(Buffer.from(b64, 'base64').toString('utf8')) as string[]
    expect(sent).toHaveLength(200)
    expect(sent[0]).toBe('/Game/AFL/A')
    expect(sent).not.toContain('/Game/AFL/B b')
    expect(await showInUe('nope' as unknown as string[])).toEqual({ shown: 0 })
  })
})
