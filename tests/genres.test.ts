// SPDX-License-Identifier: AGPL-3.0-only
// Tür başlangıç şablonları: içerik tutarlılığı, yalnız boşu doldurma, tekrar uygulamada çoğaltmama, UMG planına uyum.
import { afterAll, describe, expect, it } from 'vitest'
import { GAMEPLAY_BLUEPRINTS } from '../src/shared/gamedata'
import { GENRES, applyGenre } from '../src/shared/genres'
import { defaultProject } from '../src/shared/templates'
import { umgPlan } from '../src/shared/umg'

describe('tür şablonları', () => {
  it('beş tür, tutarlı içerik', () => {
    expect(GENRES.map((g) => g.id)).toEqual(['tps', 'fps', 'topdown', 'survival', 'racing'])
    const bps = new Set(GAMEPLAY_BLUEPRINTS.map((b) => b.name))
    for (const g of GENRES) {
      expect(g.pillars.length, g.id).toBeGreaterThanOrEqual(3)
      expect(g.loop.length, g.id).toBeGreaterThanOrEqual(4)
      expect(g.assets.length, g.id).toBeGreaterThanOrEqual(8)
      expect(new Set(g.assets.map((a) => a.name)).size, `${g.id} asset adları tekil`).toBe(g.assets.length)
      expect(new Set(g.items.map((x) => x.id)).size, `${g.id} eşya id tekil`).toBe(g.items.length)
      for (const id of g.gameplay) expect(bps.has(id), `${g.id}: ${id}`).toBe(true)
      // düşman ganimetleri şablonun eşyalarından
      const items = new Set(g.items.map((x) => x.id))
      for (const e of g.enemies) for (const d of e.drops) expect(items.has(d), `${g.id}/${e.id} → ${d}`).toBe(true)
      // ekran geçişleri var olan ekranlara
      const ids = new Set(g.screens.map((s) => s.id))
      for (const s of g.screens) for (const n of s.next) expect(ids.has(n), `${g.id}/${s.id} → ${n}`).toBe(true)
      expect(
        g.assets.some((a) => a.priority === 'P0'),
        g.id
      ).toBe(true)
    }
    expect(GENRES.find((g) => g.id === 'racing')!.assets.find((a) => a.kind === 'vehicle')).toBeTruthy()
  })

  it('boş projeye uygulanınca her şey eklenir; UMG planı çalışır', () => {
    for (const g of GENRES) {
      const p = defaultProject('T')
      const { project, added } = applyGenre(p, g.id, 1000)
      expect(added).toMatchObject({ pillars: g.pillars.length, mechanics: g.mechanics.length, loops: 1, screens: 5, assets: g.assets.length, items: g.items.length, enemies: g.enemies.length })
      expect(project.bible.genre).toBe(g.genre)
      expect(project.design!.loops[0].edges).toHaveLength(g.loop.length)
      expect(project.assets.every((a) => a.pipelineId && a.source === `Tür şablonu: ${g.label}`)).toBe(true)
      const plan = umgPlan(project)
      expect(plan.hud.menu, g.id).toBe('WBP_AF_AnaMenu')
      expect(plan.hud.pause, g.id).toBe('WBP_AF_Duraklatma')
      expect(plan.hud.show, g.id).toHaveLength(1)
      // menü düğmelerinin hepsi bir eyleme bağlı
      const menu = plan.screens.find((s) => s.asset === 'WBP_AF_AnaMenu')!
      expect(menu.widgets.map((w) => w.action)).toEqual(['start', 'open:WBP_AF_Ayarlar', 'quit'])
      const pause = plan.screens.find((s) => s.asset === 'WBP_AF_Duraklatma')!
      expect(pause.widgets.map((w) => w.action)).toEqual(['start', 'open:WBP_AF_AnaMenu'])
      const over = plan.screens.find((s) => s.id === 'scr_over')!
      expect(
        over.widgets
          .filter((w) => w.type === 'button')
          .map((w) => w.action)
          .slice(-2)
      ).toEqual(['restart', 'open:WBP_AF_AnaMenu'])
      const settings = plan.screens.find((s) => s.asset === 'WBP_AF_Ayarlar')!
      expect(settings.widgets.find((w) => w.type === 'button')!.action).toBe('open:WBP_AF_AnaMenu')
    }
  })

  it('yalnız boşu doldurur, tekrar uygulamada çoğaltmaz', () => {
    const p = defaultProject('T')
    p.bible.genre = 'Benim türüm'
    p.design = { pitch: 'x', fantasy: '', audience: '', pillars: ['Benim sütunum'], mechanics: [], loops: [], story: { premise: '', themes: [], acts: [], characters: [] }, screens: [] }
    p.assets = [{ ...applyGenre(defaultProject('T'), 'fps').project.assets[0], id: 'mine', name: 'tüfek', description: 'benim tüfeğim' }]
    p.gameData = { items: [{ ...applyGenre(defaultProject('T'), 'fps').project.gameData!.items[0], name: 'Benim tüfeğim' }], enemies: [], quests: [], dialogue: [] }
    const { project, added } = applyGenre(p, 'fps', 2000)
    expect(project.bible.genre).toBe('Benim türüm')
    expect(project.design!.pillars).toEqual(['Benim sütunum'])
    expect(project.design!.pitch).toBe('x')
    expect(added.pillars).toBe(0)
    expect(added.mechanics).toBeGreaterThan(0)
    // "Tüfek" büyük/küçük harf farkıyla zaten var
    expect(project.assets.filter((a) => a.name.toLocaleLowerCase('tr') === 'tüfek')).toHaveLength(1)
    expect(project.assets.find((a) => a.id === 'mine')!.description).toBe('benim tüfeğim')
    expect(project.gameData!.items.find((x) => x.id === 'rifle')!.name).toBe('Benim tüfeğim')
    const again = applyGenre(project, 'fps', 3000)
    expect(Object.values(again.added).every((n) => n === 0)).toBe(true)
    expect(again.project.assets).toHaveLength(project.assets.length)
    // başka bir tür: yalnız yeni adlı asset'ler eklenir, tasarım dolu olduğu için değişmez
    const tps = applyGenre(project, 'tps', 4000)
    expect(tps.added.screens).toBe(0)
    expect(tps.added.assets).toBeGreaterThan(0)
    expect(tps.project.assets.filter((a) => a.name === 'Ana tema')).toHaveLength(1)
  })

  it('bilinmeyen tür hata verir', () => {
    expect(() => applyGenre(defaultProject('T'), 'mmo' as never)).toThrow(/Bilinmeyen/)
  })
})

describe.skipIf(process.env.AF_UE_LIVE !== '1')('tür arayüzü (canlı Unreal)', () => {
  afterAll(async () => {
    const { runInUe } = await import('../src/main/integrations/ue')
    await runInUe(
      `import unreal
eal = unreal.EditorAssetLibrary
for _ in range(2):
    objs = [o for o in (unreal.load_asset(p.split(".")[0]) for p in eal.list_assets("/Game/__AFTest", recursive=True, include_folder=False)) if o]
    if objs:
        eal.delete_loaded_assets(objs)
    objs = None
    eal.delete_directory("/Game/__AFTest")
`,
      120_000
    )
  }, 180_000)
  it('top-down ve hayatta kalma ekranları (çubuk, ikon, liste) kurulur ve derlenir', async () => {
    const { buildUmg } = await import('../src/main/integrations/ueUmg')
    for (const id of ['topdown', 'survival'] as const) {
      const p = applyGenre(defaultProject('T'), id).project
      p.bible.technical.ueContentRoot = `/Game/__AFTest/${id}`
      const r = await buildUmg(p)
      expect(r.errors, id).toEqual([])
      expect(
        r.widgets.map((w) => w.status),
        id
      ).toEqual(Array(5).fill('created'))
      for (const w of r.widgets) expect(w.compile, `${id}/${w.asset}`).toMatch(/UP_TO_DATE/)
      expect(r.hud, id).toMatchObject({ status: 'created', pause: 'WBP_AF_Duraklatma' })
    }
  }, 600_000)
})
