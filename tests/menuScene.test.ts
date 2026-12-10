// SPDX-License-Identifier: AGPL-3.0-only
// Sahneli menü: rol tahmini, çekim önerisi, geçiş eğrileri, bekleme hareketi, Unreal kamera planı ve UMG bağlantısı
import { describe, expect, it } from 'vitest'
import type { Job, MenuShot, Project, UiScreen } from '../src/shared/types'
import {
  apertureFromBlur,
  autoShots,
  CENTER_SLOTS,
  fitSize,
  menuCenterpiecePlan,
  menuModels,
  camOf,
  focalFromFov,
  idleCam,
  mapFrame,
  menuCamPlan,
  menuScreens,
  newMenuScene,
  normalizeMenuScene,
  sampleMenuScreens,
  shotLerp,
  shotRole,
  syncShots,
  toUeCm,
  ueRotation,
  SET_FRAMES
} from '../src/shared/menuScene'
import { umgPlan } from '../src/shared/umg'

const scr = (id: string, name: string, layer: UiScreen['layer'] = 'menu', next: string[] = []): UiScreen => ({ id, name, purpose: '', when: '', layer, widgets: [], next })
const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

describe('roles and shots', () => {
  it('guesses the role from the screen name', () => {
    expect(shotRole(scr('a', 'Ana menü'))).toBe('main')
    expect(shotRole(scr('a', 'Main Menu'))).toBe('main')
    expect(shotRole(scr('a', 'Ayarlar'))).toBe('settings')
    expect(shotRole(scr('a', 'Karakter seçimi'))).toBe('character')
    expect(shotRole(scr('a', 'Envanter'))).toBe('inventory')
    expect(shotRole(scr('a', 'Başlık ekranı'))).toBe('title')
    expect(shotRole(scr('a', 'Emeği geçenler'))).toBe('credits')
    expect(shotRole(scr('a', 'Gizli oda'))).toBe('other')
  })

  it('gives every menu screen (not HUDs) a shot from a different direction, framed by the rule of thirds', () => {
    const screens = [...sampleMenuScreens(), scr('h', 'HUD', 'hud')]
    expect(menuScreens(screens)).toHaveLength(5)
    const shots = autoShots(screens, SET_FRAMES.hangar)
    expect(shots.map((s) => s.screen)).toEqual(menuScreens(screens).map((s) => s.id))
    const main = shots[1]
    expect(main.side).toBe('left')
    expect(main.move).toBe('fly')
    // kamera zeminin üstünde, sette, odaktan uzakta
    for (const s of shots) {
      expect(s.pos[1]).toBeGreaterThanOrEqual(0.6)
      expect(Math.hypot(s.pos[0], s.pos[2])).toBeLessThan(21)
    }
    // menü soldaysa bakış odağın soluna kayar (konu sağ üçte birde): odak kameranın sağında kalır
    const d = [main.look[0] - main.pos[0], main.look[2] - main.pos[2]]
    const toFocus = [0 - main.pos[0], 0 - main.pos[2]]
    const cross = d[0] * toFocus[1] - d[1] * toFocus[0]
    expect(cross).toBeGreaterThan(0)
    // farklı yönler
    const angles = shots.map((s) => Math.atan2(s.pos[2], s.pos[0]).toFixed(2))
    expect(new Set(angles).size).toBe(shots.length)
  })

  it('keeps map shots above the terrain', () => {
    const hill = (x: number, y: number) => 0.5 + 0.5 * Math.sin(x * 6) * Math.cos(y * 6)
    const fr = mapFrame({ sizeM: 4000, heightM: 300, seaM: 20, pois: [{ id: 's', name: '', kind: 'spawn', x: 0.3, y: 0.6, stage: '', note: '' }] }, hill)
    expect(fr.focus[0]).toBeCloseTo(-800)
    expect(fr.focus[2]).toBeCloseTo(400)
    for (const s of autoShots(sampleMenuScreens(), fr)) expect(s.pos[1]).toBeGreaterThanOrEqual(fr.ground!(s.pos[0], s.pos[2]) + 100)
  })

  it('normalizes, keeps edits when screens change and adds shots for new screens', () => {
    const screens = sampleMenuScreens()
    const sc = newMenuScene(screens, 'campfire')
    expect(sc.time).toBe('night')
    const edited = { ...sc, shots: sc.shots.map((s, i) => (i === 1 ? { ...s, move: 'whip' as const, ms: 400 } : s)) }
    expect(syncShots(edited, screens)).toBe(edited)
    const more = [...screens, scr('inv', 'Envanter')]
    const synced = syncShots(edited, more)
    expect(synced.shots).toHaveLength(6)
    expect(synced.shots[1].move).toBe('whip')
    expect(syncShots(edited, screens.slice(1)).shots).toHaveLength(4)
    const n = normalizeMenuScene({ set: 'nope', time: 'x', shots: [{ screen: 'a', pos: [1, 2], fov: 500, move: 'fly', ms: -5, blur: 3 }, { bad: true }] })!
    expect(n.set).toBe('hangar')
    expect(n.time).toBe('sunset')
    expect(n.shots).toHaveLength(1)
    expect(n.shots[0]).toMatchObject({ fov: 120, ms: 0, blur: 1, pos: [5, 2, 5] })
    expect(normalizeMenuScene(null)).toBeUndefined()
  })
})

describe('camera', () => {
  const a: MenuShot = { screen: 'a', pos: [10, 2, 0], look: [0, 1, 0], fov: 40, blur: 0, side: 'left', move: 'dolly', ms: 1000, idle: 'still' }
  const b: MenuShot = { ...a, screen: 'b', pos: [0, 2, 10], fov: 60, blur: 1 }

  it('starts and ends exactly on the shots for every move', () => {
    for (const move of ['fly', 'dolly', 'orbit', 'whip', 'fade', 'cut'] as const) {
      const to = { ...b, move }
      const end = shotLerp(camOf(a), to, 1)
      expect(dist(end.pos, b.pos)).toBeLessThan(1e-6)
      expect(end.fov).toBe(60)
      if (move !== 'cut') expect(dist(shotLerp(camOf(a), to, 0).pos, a.pos)).toBeLessThan(1e-6)
    }
  })

  it('flies along an arc, orbits at a steady radius, fades through black and blurs a whip', () => {
    const fly = shotLerp(camOf(a), { ...b, move: 'fly' }, 0.5)
    expect(fly.pos[1]).toBeGreaterThan(4)
    const orb = shotLerp(camOf(a), { ...b, move: 'orbit' }, 0.5)
    expect(Math.hypot(orb.pos[0], orb.pos[2])).toBeCloseTo(10, 5)
    const dolly = shotLerp(camOf(a), { ...b, move: 'dolly' }, 0.5)
    expect(Math.hypot(dolly.pos[0], dolly.pos[2])).toBeCloseTo(Math.hypot(5, 5), 5)
    const fade = shotLerp(camOf(a), { ...b, move: 'fade' }, 0.5)
    expect(fade.fade).toBeCloseTo(1, 5)
    expect(shotLerp(camOf(a), { ...b, move: 'fade' }, 0.25).pos).toEqual(a.pos)
    expect(shotLerp(camOf(a), { ...b, move: 'fade' }, 0.75).pos).toEqual(b.pos)
    expect(shotLerp(camOf(a), { ...b, move: 'whip' }, 0.5).whip).toBeCloseTo(1, 5)
    expect(shotLerp(camOf(a), { ...b, move: 'fly' }, 0.5).whip).toBe(0)
  })

  it('idles without a jump on arrival and stays near the shot', () => {
    for (const idle of ['still', 'drift', 'orbit', 'sway'] as const) {
      const s = { ...a, idle }
      expect(dist(idleCam(s, 0).pos, s.pos)).toBeLessThan(1e-9)
      for (const t of [3, 17, 60]) expect(dist(idleCam(s, t).look, s.look)).toBeLessThan(0.5)
    }
    // yavaş dönüş odak çevresinde yarıçapı korur
    const o = idleCam({ ...a, idle: 'orbit' }, 20)
    expect(Math.hypot(o.pos[0], o.pos[2])).toBeCloseTo(10, 5)
  })
})

describe('Unreal', () => {
  it('converts metres (y up, z south) to Unreal centimetres and rotations', () => {
    expect(toUeCm([1, 2, 3])).toEqual([100, 300, 200])
    // doğuya (+X) bakış: yaw 0; güneye (+z → +Y): yaw 90; aşağı bakış: eksi pitch
    expect(ueRotation([0, 0, 0], [5, 0, 0])).toEqual({ yaw: 0, pitch: 0 })
    expect(ueRotation([0, 0, 0], [0, 0, 5]).yaw).toBeCloseTo(90)
    expect(ueRotation([0, 5, 0], [5, 0, 0]).pitch).toBeCloseTo(-45)
    expect(focalFromFov(90)).toBeCloseTo(11.9, 1)
    expect(apertureFromBlur(0)).toBe(16)
    expect(apertureFromBlur(1)).toBe(1.2)
  })

  it('plans one tagged cine camera per shot and wires the menu widgets to them', () => {
    const screens = sampleMenuScreens()
    const scene = newMenuScene(screens, 'hangar')
    const p = {
      name: 'Test',
      bible: { projectName: 'Kırık Vadi', technical: { ueContentRoot: '/Game/Test' }, palette: [] },
      design: { screens },
      menuScene: scene
    } as unknown as Project
    const plan = umgPlan(p)
    const cams = menuCamPlan(scene, screens, (s) => plan.screens.find((x) => x.id === s.id)!.asset)
    expect(cams).toHaveLength(5)
    expect(cams[1].tag).toBe('AF.MenuShot.WBP_AF_AnaMenu')
    expect(cams[1].label).toBe('CAM_Menu_AF_AnaMenu')
    expect(cams[1].blend).toBeCloseTo(1.6)
    expect(cams.find((c) => c.move === 'cut')).toBeUndefined()
    // UMG planı her ekranın çekimini bilir; ana menünün "Ayarlar" düğmesi ayarlar ekranını açar
    expect(Object.keys(plan.shots)).toHaveLength(5)
    expect(plan.shots.WBP_AF_Ayarlar.tag).toBe('AF.MenuShot.WBP_AF_Ayarlar')
    const main = plan.screens.find((s) => s.asset === 'WBP_AF_AnaMenu')!
    expect(main.widgets.find((w) => w.label === 'Ayarlar')?.action).toBe('open:WBP_AF_Ayarlar')
    expect(main.widgets.find((w) => w.label === 'Oyna')?.action).toBe('start')
    expect(umgPlan({ ...p, menuScene: undefined }).shots).toEqual({})
  })
})

describe('centerpiece', () => {
  const job = (id: string, assetId: string, at: number, out: Record<string, unknown>, status: Job['status'] = 'done') =>
    ({ id, assetId, assetName: assetId, status, createdAt: at, finishedAt: at, nodes: { a: { status: 'done', progress: 1, logs: [], attempts: 1, outputs: out } } }) as unknown as Job

  it('lists the latest produced model of each asset, preferring the GLB', () => {
    const jobs = [
      job('1', 'A', 1, { m: { kind: 'model', file: 'a_old.fbx' } }),
      job('2', 'A', 5, { m: { kind: 'model', file: 'a.fbx', glb: 'a.glb' } }),
      job('3', 'B', 9, { m: { kind: 'model', file: 'b.blend' } }),
      job('4', 'C', 9, { m: { kind: 'model', file: 'c.obj' } }, 'failed'),
      job('5', 'D', 3, { i: { kind: 'image', files: ['d.png'] } }),
      job('6', 'E', 2, { m: { kind: 'model', file: 'e1.glb' }, n: { kind: 'model', file: 'e2.glb' } })
    ]
    expect(menuModels(jobs, [{ id: 'A', name: 'Sandık' }])).toEqual([
      { assetId: 'E', name: 'E', file: 'e2.glb' },
      { assetId: 'A', name: 'Sandık', file: 'a.glb' }
    ])
  })

  it('keeps real sizes inside the slot range and plans the Unreal placement', () => {
    const slot = CENTER_SLOTS.hangar!
    expect(fitSize(4, slot)).toBe(4)
    expect(fitSize(1, slot)).toBe(slot.min)
    expect(fitSize(40, slot)).toBe(slot.max)
    expect(fitSize(0, slot)).toBe(slot.max)
    expect(CENTER_SLOTS.map).toBeUndefined()
    const sc = { ...newMenuScene(sampleMenuScreens(), 'hangar'), centerpiece: 'A' }
    const where = { folders: ['/Game/X/Props/A'], names: ['SM_A'], root: '/Game/X' }
    const cp = menuCenterpiecePlan(sc, where)!
    expect(cp.loc).toEqual(toUeCm(slot.pos))
    expect(cp.yaw).toBeCloseTo((-slot.yaw * 180) / Math.PI, 1)
    expect(menuCenterpiecePlan({ ...sc, centerpiece: undefined }, where)).toBeNull()
    expect(menuCenterpiecePlan({ ...sc, set: 'map' }, where)).toBeNull()
  })
})
