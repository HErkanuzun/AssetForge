// SPDX-License-Identifier: AGPL-3.0-only
// Ekran görüntüleri: kamera başına bir çağrı, dosya beklenir, sonra görünüm ve "arka planda az CPU" ayarı geri konur;
// kamera yoksa görünüm yakalanır, görünüm geri konmaz; dosyalar Saved/Screenshots'tan taşınır.
// AF_UE_LIVE=1: açık editörde gerçek yakalama (kamera yoksa görünüm değişmez).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'

const live = process.env.AF_UE_LIVE === '1'
const calls: string[] = []
let cameras: { label: string; path: string }[] = []
let throttle: boolean | null = true
const saved = fs.mkdtempSync(path.join(os.tmpdir(), 'af-shots-saved-'))
const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'af-shots-proj-'))
afterAll(() => {
  fs.rmSync(saved, { recursive: true, force: true })
  fs.rmSync(proj, { recursive: true, force: true })
})

/** Geri koyma çağrısını kısaltır: restore:<görünüm konumu | ->:<ayar | -> */
function restoreCall(code: string): string {
  const v = code.match(/Vector\(([^)]*)\)/)
  const t = code.match(/bThrottleCPUWhenNotForeground", (True|False)\)/)
  return `restore:${v ? v[1] : '-'}:${t ? t[1] : '-'}`
}

vi.mock('../src/main/integrations/ue', async (orig) => {
  const m = await orig<typeof import('../src/main/integrations/ue')>()
  if (process.env.AF_UE_LIVE === '1') return m
  return {
    ...m,
    runInUe: vi.fn(async (code: string) => {
      const ok = { success: true, result: '', via: 'mcp', output: 'FORGE_RESULT {"ok": true}\n' }
      if (code.includes('get_level_viewport_camera_info')) {
        calls.push('info')
        return { ...ok, output: `FORGE_RESULT ${JSON.stringify({ saved, view: [1, 2, 3, -10, 90, 0], cameras, throttle })}\n` }
      }
      if (code.includes('take_high_res_screenshot')) {
        const name = code.match(/take_high_res_screenshot\(\d+, \d+, "([^"]+)"/)![1]
        const cam = code.match(/get_path_name\(\) == "([^"]+)"/)
        calls.push(cam ? `shot:${cam[1]}` : 'shot:view')
        // Unreal bir sonraki karede yazar
        setTimeout(() => fs.writeFileSync(path.join(saved, `${name}.png`), 'png'), 150)
        return ok
      }
      if (code.includes('set_level_viewport_camera_info') || code.includes('set_editor_property')) {
        calls.push(restoreCall(code))
        return ok
      }
      calls.push('nudge')
      return ok
    })
  }
})

import { captureScreenshots, restorePy, shotPy } from '../src/main/release/shots'

describe.skipIf(live)('ekran görüntüleri (taklit Unreal)', () => {
  it('betikler', () => {
    expect(shotPy('A', 1920, 1080)).toContain('take_high_res_screenshot(1920, 1080, "A", camera=cam, force_game_view=True)')
    expect(shotPy('A', 1920, 1080)).toContain('editor_invalidate_viewports()')
    expect(shotPy('A', 1920, 1080, '/Game/L.L:PersistentLevel.Cam')).toContain('a.get_path_name() == "/Game/L.L:PersistentLevel.Cam"')
    expect(restoreCall(restorePy([1, 2, 3, -10, 90, 0], null))).toBe('restore:1, 2, 3:-')
    expect(restorePy([1, 2, 3, -10, 90, 0], null)).toContain('unreal.Rotator(roll=0, pitch=-10, yaw=90)')
    expect(restoreCall(restorePy(null, true))).toBe('restore:-:True')
  })
  it('iki kamera: sırayla çekim, sonra görünüm ve ayar geri; dosyalar taşınır', async () => {
    calls.length = 0
    cameras = [
      { label: 'Cam Giriş', path: '/L:P.CamA' },
      { label: 'Cam Kule', path: '/L:P.CamB' }
    ]
    throttle = true
    const r = await captureScreenshots(proj, { width: 1920, height: 1080 })
    expect(calls.filter((c) => c !== 'nudge')).toEqual(['info', 'shot:/L:P.CamA', 'shot:/L:P.CamB', 'restore:1, 2, 3:True'])
    expect(r.files.map((f) => path.basename(f.file))).toEqual(['shot_01_Cam_Giri_.png', 'shot_02_Cam_Kule.png'])
    expect(r.files.every((f) => fs.existsSync(f.file))).toBe(true)
    expect(fs.readdirSync(saved)).toEqual([])
    expect(r.warnings.join(' ')).toMatch(/en az 5/)
  }, 30000)
  it('kamera yok: görünüm yakalanır; görünüm geri konmaz, ayar okunamadıysa hiçbir şey', async () => {
    calls.length = 0
    cameras = []
    throttle = null
    const r = await captureScreenshots(proj, { width: 100, height: 100 })
    expect(calls.filter((c) => c !== 'nudge')).toEqual(['info', 'shot:view'])
    expect(r.files).toHaveLength(1)
    expect(r.files[0]).toMatchObject({ camera: 'görünüm', w: 320, h: 180 })
    expect(r.warnings[0]).toMatch(/kamera yok/)
  }, 30000)
  it('ayar kapalıydıysa da önceki değeri geri yazılır', async () => {
    calls.length = 0
    cameras = []
    throttle = false
    await captureScreenshots(proj, { width: 640, height: 360 })
    expect(calls.filter((c) => c !== 'nudge')).toEqual(['info', 'shot:view', 'restore:-:False'])
  }, 30000)
})

describe.skipIf(!live)('ekran görüntüleri (canlı Unreal)', () => {
  it('açık seviyeden 1280×720 görüntü', async () => {
    const r = await captureScreenshots(proj, { width: 1280, height: 720, max: 2 })
    console.log(JSON.stringify(r))
    expect(r.files.length).toBeGreaterThan(0)
    const b = fs.readFileSync(r.files[0].file)
    expect(b.readUInt32BE(0)).toBe(0x89504e47)
    expect(b.readUInt32BE(16)).toBe(1280)
    expect(b.readUInt32BE(20)).toBe(720)
  }, 120000)
})
