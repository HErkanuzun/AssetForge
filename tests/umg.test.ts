// SPDX-License-Identifier: AGPL-3.0-only
// Tasarım ekranları → UMG planı: asset / widget adları, düğme eylemleri, ana menü, çubuk renkleri; MCP çıktısı
// kaybolursa sonuç dosyasından okuma. AF_UE_LIVE=1: /Game/__AFTest/UI altında gerçek widget'lar ve BP_AF_HUD kurulur,
// derleme durumu ve olay grafiği denetlenir, sonra silinir.
import fs from 'node:fs'
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { Project, UiScreen } from '../src/shared/types'

const live = process.env.AF_UE_LIVE === '1'
let mode: 'ok' | 'lost' | 'fail' = 'ok'

vi.mock('../src/main/integrations/ue', async (orig) => {
  const m = await orig<typeof import('../src/main/integrations/ue')>()
  if (process.env.AF_UE_LIVE === '1') return m
  return {
    ...m,
    runInUe: vi.fn(async (code: string) => {
      const um = JSON.parse(Buffer.from(/b64decode\("([A-Za-z0-9+/=]+)"\)/.exec(code)![1], 'base64').toString('utf8'))
      const res = JSON.stringify({ widgets: um.screens.map((s: { name: string; asset: string }) => ({ screen: s.name, asset: s.asset, status: 'created' })), hud: null, errors: [], notes: [] })
      if (mode === 'fail') throw new Error('MCP hata')
      // MCP: yakalanmış araç seti hatasında çıktı kaybolur; betik sonucu yine dosyaya yazmıştır
      fs.writeFileSync(um.out, res)
      if (mode === 'lost') throw new Error('Script error')
      return { success: true, result: '', via: 'mcp', output: `FORGE_RESULT ${res}\n` }
    })
  }
})

import { buildUmg } from '../src/main/integrations/ueUmg'
import { defaultProject } from '../src/shared/templates'
import { barColor, buttonAction, gameOverOf, mainMenuOf, pascalAscii, pauseScreenOf, srgbToLinear, statOf, umgPlan } from '../src/shared/umg'

const scr = (id: string, name: string, layer: UiScreen['layer'], widgets: UiScreen['widgets'], next: string[] = []): UiScreen => ({ id, name, purpose: '', when: '', layer, widgets, next })

function sample(root = '/Game/Kule/'): Project {
  const p = defaultProject('Kule')
  p.bible.technical.ueContentRoot = root
  p.design = {
    ...(p.design ?? { pitch: '', fantasy: '', audience: '', pillars: [], mechanics: [], loops: [], story: { premise: '', themes: [], acts: [], characters: [] } }),
    screens: [
      scr(
        'm',
        'Ana Menü',
        'menu',
        [
          { type: 'button', label: 'Yeni Oyun', binding: '' },
          { type: 'button', label: 'Ayarlar', binding: '' },
          { type: 'button', label: 'Çıkış', binding: '' }
        ],
        ['h', 'a']
      ),
      scr('a', 'Ayarlar', 'popup', [
        { type: 'text', label: 'Ses', binding: 'Settings.Volume' },
        { type: 'button', label: 'Geri', binding: '' }
      ]),
      scr(
        'h',
        'Oyun HUD',
        'hud',
        [
          { type: 'bar', label: 'Can', binding: 'Player.Health' },
          { type: 'bar', label: 'Dayanıklılık', binding: 'Player.Stamina' },
          { type: 'text', label: 'Puan', binding: 'Player.Score' },
          { type: 'list', label: 'Görevler', binding: 'Quests.Active' },
          { type: 'button', label: 'Duraklat', binding: '' }
        ],
        ['p']
      ),
      scr(
        'p',
        'Duraklatma',
        'popup',
        [
          { type: 'button', label: 'Devam', binding: '' },
          { type: 'button', label: 'Yeniden Başla', binding: '' },
          { type: 'button', label: 'Ana menüye dön', binding: '' }
        ],
        ['m']
      )
    ]
  }
  return p
}

describe('UMG planı', () => {
  it('ASCII PascalCase adlar', () => {
    expect(pascalAscii('Ana Menü')).toBe('AnaMenu')
    expect(pascalAscii('çıkış / ŞÖĞÜ')).toBe('CikisSOGU')
    expect(pascalAscii('3. bölüm')).toBe('N3Bolum')
    expect(pascalAscii('日本')).toBe('')
  })
  it('renkler', () => {
    expect(srgbToLinear('#ffffff')).toEqual([1, 1, 1])
    expect(srgbToLinear('#808080')![0]).toBeCloseTo(0.216, 2)
    expect(srgbToLinear('kırmızı')).toBeNull()
    const acc: [number, number, number] = [0.1, 0.2, 0.3]
    expect(barColor('Can', '', acc)).toEqual([0.8, 0.08, 0.06])
    expect(barColor('', 'Player.Stamina', acc)[1]).toBeGreaterThan(0.5)
    expect(barColor('Yakıt', 'Vehicle.Fuel', acc)).toBe(acc)
  })
  it('ana menü ve düğme eylemleri', () => {
    const p = sample()
    const screens = p.design!.screens
    expect(mainMenuOf(screens)!.id).toBe('m')
    // adı yoksa: kimsenin geçmediği menü
    expect(mainMenuOf([scr('x', 'Başlık', 'menu', [], ['y']), scr('y', 'Seçenekler', 'menu', [])])!.id).toBe('x')
    const asset = (s: UiScreen) => `WBP_${s.id}`
    const [m, a, h, pause] = screens
    expect(buttonAction('Yeni Oyun', m, screens, asset)).toBe('start')
    expect(buttonAction('Ayarlar', m, screens, asset)).toBe('open:WBP_a')
    expect(buttonAction('Çıkış', m, screens, asset)).toBe('quit')
    expect(buttonAction('Geri', a, screens, asset)).toBe('open:WBP_m')
    expect(buttonAction('Duraklat', h, screens, asset)).toBe('open:WBP_p')
    expect(buttonAction('Devam', pause, screens, asset)).toBe('start')
    expect(buttonAction('Ana menüye dön', pause, screens, asset)).toBe('open:WBP_m')
    expect(buttonAction('Envanter', m, screens, asset)).toBe('')
    expect(buttonAction('Yeniden Başla', pause, screens, asset)).toBe('restart')
    expect(buttonAction('Tekrar dene', m, screens, asset)).toBe('restart')
    expect(buttonAction('Tamam', pause, screens, asset)).toBe('start')
    // duraklatma: adından, yoksa HUD'dan geçilen ilk menü dışı ekran
    expect(pauseScreenOf(screens, m)!.id).toBe('p')
    expect(pauseScreenOf([scr('h', 'HUD', 'hud', [], ['e']), scr('e', 'Envanter', 'popup', [])])!.id).toBe('e')
    expect(pauseScreenOf([scr('h', 'HUD', 'hud', [])])).toBeUndefined()
  })
  it('plan: kök, asset adları, widget adları, HUD', () => {
    const plan = umgPlan(sample(), { rebuild: true })
    expect(plan.root).toBe('/Game/Kule/UI')
    expect(plan.rebuild).toBe(true)
    expect(plan.screens.map((s) => s.asset)).toEqual(['WBP_AF_AnaMenu', 'WBP_AF_Ayarlar', 'WBP_AF_OyunHUD', 'WBP_AF_Duraklatma'])
    expect(plan.screens[0].title).toBe('Kule')
    expect(plan.screens[1].title).toBe('Ayarlar')
    const hud = plan.screens[2]
    expect(hud.widgets.map((w) => w.name)).toEqual(['Bar_Health', 'Bar_Stamina', 'Txt_Score', 'List_Active', 'Btn_Duraklat'])
    expect(hud.widgets[0].color).toEqual([0.8, 0.08, 0.06])
    expect(hud.widgets[4].action).toBe('open:WBP_AF_Duraklatma')
    expect(plan.hud).toEqual({ name: 'BP_AF_HUD', show: ['WBP_AF_OyunHUD'], menu: 'WBP_AF_AnaMenu', pause: 'WBP_AF_Duraklatma', gameOver: null })
    // HUD öğeleri oyuncu verisine bağlanır; liste ve menü öğeleri bağlanmaz
    expect(hud.widgets.map((w) => w.stat ?? '')).toEqual(['Health', 'Stamina', 'Score', '', ''])
    expect(plan.screens[1].widgets[0].stat).toBeUndefined()
    expect(plan.stats).toEqual({
      path: '/Game/Kule/Gameplay/BP_AF_PlayerStats',
      vars: [
        { name: 'Health', kind: 'bar' },
        { name: 'Score', kind: 'count' },
        { name: 'Stamina', kind: 'bar' }
      ]
    })
  })
  it('oyuncu verisi bağlaması ve ölüm ekranı', () => {
    expect(statOf('bar', 'Can', '')).toBe('Health')
    expect(statOf('bar', 'HP', 'Player.HP')).toBe('Health')
    expect(statOf('text', 'Altın', 'Player.Gold')).toBe('Score')
    expect(statOf('text', 'Jeton', '')).toBe('Score')
    expect(statOf('bar', 'Mana', 'player.mana')).toBe('Mana')
    expect(statOf('text', 'Öldürme', 'Player.Kills')).toBe('Kills')
    expect(statOf('text', 'Cephane', 'Weapon.Ammo')).toBe('')
    expect(statOf('bar', 'Nitro', 'Vehicle.Nitro')).toBe('')
    expect(statOf('list', 'Can', 'Player.Health')).toBe('')
    const p = sample()
    p.design!.screens.push(
      scr('d', 'Öldün', 'popup', [{ type: 'button', label: 'Tekrar dene', binding: '' }]),
      scr('x', 'Oyun HUD 2', 'hud', [
        { type: 'text', label: 'Dayanıklılık', binding: 'Player.Stamina' },
        { type: 'text', label: 'Öldürme', binding: 'Player.Kills' }
      ])
    )
    const plan = umgPlan(p)
    expect(plan.hud.gameOver).toBe('WBP_AF_Oldun')
    // aynı değer bir yerde çubuk, bir yerde metinse çubuk kalır (Ad + MaxAd)
    expect(plan.stats.vars).toEqual([
      { name: 'Health', kind: 'bar' },
      { name: 'Score', kind: 'count' },
      { name: 'Stamina', kind: 'bar' },
      { name: 'Kills', kind: 'count' }
    ])
    expect(gameOverOf([scr('g', 'Game Over', 'hud', [])])).toBeUndefined()
    expect(gameOverOf([scr('g', 'Görev Başarısız', 'menu', [])])!.id).toBe('g')
  })
  it('çakışan adlar numaralanır', () => {
    const p = sample()
    p.design!.screens = [
      scr('1', 'Menü', 'menu', [
        { type: 'button', label: 'Tamam', binding: '' },
        { type: 'button', label: 'Tamam', binding: '' }
      ]),
      scr('2', 'menü', 'menu', []),
      scr('3', '???', 'hud', [])
    ]
    const plan = umgPlan(p)
    expect(plan.screens.map((s) => s.asset)).toEqual(['WBP_AF_Menu', 'WBP_AF_Menu2', 'WBP_AF_Ekran'])
    expect(plan.screens[0].widgets.map((w) => w.name)).toEqual(['Btn_Tamam', 'Btn_Tamam2'])
  })
})

describe.skipIf(live)('UMG kurulumu (taklit Unreal)', () => {
  it('çıktı varsa ondan, MCP çıktıyı kaybederse sonuç dosyasından; dosya silinir', async () => {
    mode = 'ok'
    const r = await buildUmg(sample())
    expect(r).toMatchObject({ root: '/Game/Kule/UI', via: 'mcp' })
    expect(r.widgets).toHaveLength(4)
    mode = 'lost'
    const r2 = await buildUmg(sample())
    expect(r2.widgets[0]).toMatchObject({ asset: 'WBP_AF_AnaMenu', status: 'created' })
    mode = 'fail'
    await expect(buildUmg(sample())).rejects.toThrow(/MCP hata/)
    const p = sample()
    p.design!.screens = []
    await expect(buildUmg(p)).rejects.toThrow(/ekran yok/)
  })
})

const DUMP = `
import unreal, json
from editor_toolset.toolsets.blueprint import BlueprintTools as BT
eal = unreal.EditorAssetLibrary
o = {}
for a in ["WBP_AF_AnaMenu", "WBP_AF_Ayarlar", "WBP_AF_OyunHUD", "WBP_AF_Duraklatma", "BP_AF_HUD"]:
    bp = unreal.load_asset("/Game/__AFTest/UI/" + a)
    if not bp:
        o[a] = None
        continue
    o[a] = {"status": str(bp.get_editor_property("status")), "dsl": BT.read_graph_dsl(BT.get_graph(bp, "EventGraph"))}
    if a.startswith("WBP"):
        T = unreal.get_default_object(unreal.UMGToolSet)
        o[a]["tree"] = str(T.call_method("GetWidgetDescription", (bp, None, -1)).get_editor_property("description"))
print("UMGDUMP " + json.dumps(o))
`

describe.skipIf(!live)('UMG (canlı Unreal)', () => {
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
  it('widget’lar ve BP_AF_HUD kurulur, derlenir, düğmeler bağlanır', async () => {
    const { runInUe } = await import('../src/main/integrations/ue')
    const p = sample('/Game/__AFTest')
    const r = await buildUmg(p)
    console.log(JSON.stringify(r))
    expect(r.errors).toEqual([])
    expect(r.widgets.map((w) => w.status)).toEqual(['created', 'created', 'created', 'created'])
    for (const w of r.widgets) expect(w.compile).toMatch(/UP_TO_DATE/)
    expect(r.hud).toMatchObject({ path: '/Game/__AFTest/UI/BP_AF_HUD', status: 'created', shows: ['WBP_AF_OyunHUD'], menu: 'WBP_AF_AnaMenu', pause: 'WBP_AF_Duraklatma' })
    expect(r.hud!.compile).toMatch(/UP_TO_DATE/)
    expect(r.game_mode).toMatchObject({ path: '/Game/__AFTest/UI/BP_AF_GameMode', status: 'created' })
    expect(r.game_mode!.compile).toMatch(/UP_TO_DATE/)
    expect(r.game_mode!.hud_class).toBe('/Game/__AFTest/UI/BP_AF_HUD.BP_AF_HUD_C')
    const d = await runInUe(DUMP, 120_000)
    const line = d.output.split('\n').find((l) => l.startsWith('UMGDUMP '))
    expect(line, d.result || d.output.slice(-600)).toBeTruthy()
    const o = JSON.parse(line!.slice(8))
    const menu = o.WBP_AF_AnaMenu
    expect(menu.tree).toMatch(/Button Btn_YeniOyun/)
    expect(menu.tree).toMatch(/TextBlock Title/)
    const dsl = String(menu.dsl).toLowerCase()
    expect(dsl).toMatch(/onclicked\(btn_yenioyun\)/)
    expect(dsl).toMatch(/onclicked\(btn_ayarlar\)/)
    expect(dsl).toMatch(/quitgame/)
    const pauseDsl = String(o.WBP_AF_Duraklatma.dsl).toLowerCase()
    expect(pauseDsl).toMatch(/onclicked\(btn_yenidenbasla\)[\s\S]*openlevel/)
    expect(dsl).toMatch(/setinputmode_?uionly/)
    expect(dsl).toMatch(/createwidget/)
    const hudDsl = String(o.BP_AF_HUD.dsl).toLowerCase()
    expect(hudDsl).toMatch(/eventbeginplay/)
    // başlangıçta HUD + ana menü, Esc / P ile duraklatma
    expect(hudDsl.match(/createwidget/g)?.length).toBe(3)
    expect(hudDsl).toMatch(/wasinputkeyjustpressed[^\n]*"escape"/)
    expect(hudDsl).toContain('wbp_af_duraklatma')
    expect(dsl).toMatch(/setgamepaused true/)
    // HUD'dan açılan duraklatma HUD'u kaldırmaz
    const hudW = String(o.WBP_AF_OyunHUD.dsl).toLowerCase()
    expect(hudW).toMatch(/onclicked\(btn_duraklat\)/)
    expect(hudW).not.toMatch(/removefromparent/)
    expect(o.WBP_AF_OyunHUD.tree).toMatch(/ProgressBar Bar_Health/)
    // HUD menü değil: imleç / giriş moduna dokunmaz
    expect(String(o.WBP_AF_OyunHUD.dsl).toLowerCase()).not.toMatch(/setinputmode/)
    // ikinci çalıştırma: var olanlara dokunulmaz
    const again = await buildUmg(p)
    expect(again.widgets.map((w) => w.status)).toEqual(['exists', 'exists', 'exists', 'exists'])
    expect(again.hud).toMatchObject({ status: 'exists' })
    expect(again.game_mode).toMatchObject({ status: 'exists' })
  }, 600_000)
})
