// SPDX-License-Identifier: AGPL-3.0-only
// Canlı Arayüz Stüdyosu → Unreal (AF_UISTUDIO_LIVE=1): iki başlangıç teması (Fantastik altın: eğimli, Retro piksel) gerçek
// PNG dokular ve WAV seslerle ui/<Ad>/ altına yazılır, "Unreal'a gönder" ile geçici ve boş bir UE 5.8 projesine (Common UI
// açık) kurulur. Editörde denetlenir: UI dokuları (mip yok, UI sıkıştırma, UI grubu), 9 dilimli Slate fırçaları, SC_UI
// sınıfındaki sesler, düğme ve onay kutusu Slate Widget Style varlıkları (düğmede üzerine gelme ve basma, onay kutusunda
// aç / kapat sesi bağlı), kaydırıcı için not (UE 5.8'de kaydırıcı stili varlığı yok) ve Common UI düğme stili.
// Kullanıcının projelerine dokunulmaz: proje AF_UE_TMP (varsayılan D:\GameDev) altında kurulur, sonunda kapatılıp silinir
// (AF_UISTUDIO_KEEP=1: kalsın).
//   AF_UISTUDIO_LIVE=1 npx vitest run tests/uiStudio.live.test.ts
import fs from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { saveUi, sendUiToUe, uiBase } from '../src/main/uiStudio'
import { writeWav } from '../src/shared/audioDsp'
import { defaultProject } from '../src/shared/templates'
import { PART_FILE, presetTheme, rasterUi, renderUiSound, UI_EVENTS, UI_PARTS, UI_RATE, type UiPreset } from '../src/shared/uiStudio'
import type { Project } from '../src/shared/types'
import { pngBuffer } from './helpers/media'
import { closeTempEditor, MIN, openTempEditor, py, type UeSession } from './helpers/ueSession'

const LIVE = process.env.AF_UISTUDIO_LIVE === '1'
const NAME = 'AFUiStudioTest'
const ROOT = '/Game/AFU'
const TEX = defaultProject(NAME).bible.technical.naming.texture || 'T_'

let s: UeSession | undefined
let afDir = ''

function project(): Project {
  const p = defaultProject(NAME)
  p.bible.technical.ueContentRoot = ROOT
  return p
}

/** Arayüz Stüdyosu sayfasının "Dosyaları yaz" adımı: dokular 2x, açık olan her olay için bir WAV */
function writeTheme(name: string, preset: UiPreset) {
  const t = presetTheme(preset)
  const textures = UI_PARTS.map((part) => {
    const im = rasterUi(t, part, 2)
    const png = pngBuffer(im.w, im.h, (x, y) => {
      const i = (y * im.w + x) * 4
      return [im.data[i], im.data[i + 1], im.data[i + 2], im.data[i + 3]]
    })
    return { part, png: new Uint8Array(png), size: im.size, nine: im.nine, padding: im.padding, scale: 2 }
  })
  const on = UI_EVENTS.filter((e) => t.sounds.events[e].on)
  const sounds = on.map((event) => ({ event, wav: writeWav({ sampleRate: UI_RATE, channels: [renderUiSound(t.sounds, event)] }) }))
  return { theme: t, saved: saveUi(afDir, name, t, textures, sounds), events: on }
}

interface Inspect {
  names: string[]
  textures: Record<string, { lod: string; comp: string; mip: string; w: number; h: number }>
  brushes: Record<string, { margin: number[]; draw: string }>
  sounds: Record<string, string>
  button: { hover: string; pressed: string; normal: string }
  checkbox: { cls: string; on: string; off: string; image: string }
  slider: boolean
  common: { parent: string; hover: string; pressed: string } | null
}

const inspect = (dest: string, base: string) =>
  py<Inspect>(
    `
import unreal, json
dest = ${JSON.stringify(dest)}
base = ${JSON.stringify(base)}
ar = unreal.AssetRegistryHelpers.get_asset_registry()
out = {"names": sorted(str(a.asset_name) for a in ar.get_assets_by_path(dest, recursive=True)), "textures": {}, "brushes": {}, "sounds": {}}
for n in out["names"]:
    a = unreal.load_asset(dest + "/" + n) or unreal.load_asset(dest + "/Sounds/" + n)
    if isinstance(a, unreal.Texture2D):
        out["textures"][n] = {"lod": str(a.get_editor_property("lod_group")), "comp": str(a.get_editor_property("compression_settings")), "mip": str(a.get_editor_property("mip_gen_settings")), "w": a.blueprint_get_size_x(), "h": a.blueprint_get_size_y()}
    elif isinstance(a, unreal.SoundWave):
        sc = a.get_editor_property("sound_class_object")
        out["sounds"][n] = sc.get_name() if sc else ""
    elif isinstance(a, unreal.SlateBrushAsset):
        b = a.get_editor_property("brush")
        m = b.get_editor_property("margin")
        out["brushes"][n] = {"margin": [round(m.left, 3), round(m.top, 3), round(m.right, 3), round(m.bottom, 3)], "draw": str(b.get_editor_property("draw_as"))}
def snd(x):
    r = x.get_editor_property("resource_object")
    return r.get_name() if r else ""
def res(brush):
    r = brush.get_editor_property("resource_object")
    return r.get_name() if r else ""
# SlateWidgetStyleAsset ve CheckBoxWidgetStyle Python'a tür olarak açık değil: alanlar C++ adıyla okunur
ws = unreal.load_asset(dest + "/WS_UI_" + base + "_Button")
bs = ws.get_editor_property("CustomStyle").get_editor_property("button_style")
out["button"] = {"hover": snd(bs.get_editor_property("hovered_slate_sound")), "pressed": snd(bs.get_editor_property("pressed_slate_sound")), "normal": res(bs.get_editor_property("normal"))}
cb = unreal.load_asset(dest + "/WS_UI_" + base + "_CheckBox")
cs = cb.get_editor_property("CustomStyle").get_editor_property("CheckBoxStyle")
out["checkbox"] = {"cls": cb.get_class().get_name(), "on": snd(cs.get_editor_property("checked_slate_sound")), "off": snd(cs.get_editor_property("unchecked_slate_sound")), "image": res(cs.get_editor_property("checked_image"))}
out["slider"] = unreal.EditorAssetLibrary.does_asset_exist(dest + "/WS_UI_" + base + "_Slider")
bp = unreal.load_asset(dest + "/BP_UI_" + base + "_ButtonStyle")
if bp:
    cdo = unreal.get_default_object(bp.generated_class())
    out["common"] = {"parent": bp.generated_class().get_super_class().get_name() if hasattr(bp.generated_class(), "get_super_class") else "", "hover": snd(cdo.get_editor_property("hovered_slate_sound")), "pressed": snd(cdo.get_editor_property("pressed_slate_sound"))}
else:
    out["common"] = None
print("OUT " + json.dumps(out))
`,
    'OUT',
    3 * MIN
  )

describe.skipIf(!LIVE)('canlı Arayüz Stüdyosu → Unreal (geçici Unreal projesi)', () => {
  beforeAll(async () => {
    s = await openTempEditor(NAME, { prefix: 'af-uistudio-', plugins: ['CommonUI'] })
    afDir = path.join(s.tmp, 'af')
    fs.mkdirSync(afDir, { recursive: true })
  }, 30 * MIN)

  afterAll(async () => {
    await closeTempEditor(s, process.env.AF_UISTUDIO_KEEP === '1')
  }, 5 * MIN)

  for (const [label, preset] of [
    ['Kale menüsü', 'fantasy'],
    ['Retro menü', 'retro']
  ] as const) {
    it(
      `${preset}: dokular, fırçalar, sesler ve stiller kurulur`,
      async () => {
        const base = uiBase(label)
        const { saved, events } = writeTheme(label, preset)
        expect(saved.textures).toBe(UI_PARTS.length)
        const r = await sendUiToUe(afDir, project(), label)
        console.log(`[${preset}] uyarılar:`, r.warnings, 'notlar:', r.notes)
        expect(r.warnings).toEqual([])
        const dest = `${ROOT}/UI/${base}`
        const x = await inspect(dest, base)

        // dokular: her parça bir UI dokusu, 2x boyutta
        for (const part of UI_PARTS) {
          const n = `${TEX}UI_${base}_${PART_FILE[part]}`
          expect(x.textures[n], n).toBeTruthy()
          expect(x.textures[n].lod).toContain('UI')
          // UserInterface2D, Python'da TC_EDITOR_ICON adıyla görünür
          expect(x.textures[n].comp).toMatch(/TC_EDITOR_ICON|USER_INTERFACE/i)
          expect(x.textures[n].mip).toMatch(/NO_MIPMAPS/i)
        }
        // 9 dilimli parçalar için kenar payları olan fırçalar
        const brushes = Object.entries(x.brushes)
        expect(brushes.length).toBeGreaterThan(0)
        for (const [n, b] of brushes) {
          expect(b.draw, n).toMatch(/BOX/i)
          expect(
            b.margin.some((v) => v > 0 && v < 0.5),
            n
          ).toBe(true)
        }
        // sesler: açık her olay için bir ses, hepsi SC_UI sınıfında
        expect(Object.keys(x.sounds).length).toBe(events.length)
        for (const [n, sc] of Object.entries(x.sounds)) expect(sc, n).toBe('SC_UI')
        // stiller: düğmede üzerine gelme ve basma sesi bağlı, normal hâl düğme dokusunda
        expect(x.button.hover).toMatch(/_Hover$/)
        expect(x.button.pressed).toMatch(/_Click$/)
        expect(x.button.normal).toBe(`${TEX}UI_${base}_${PART_FILE.button}`)
        expect(x.checkbox.cls).toBe('SlateWidgetStyleAsset')
        expect(x.checkbox.on).toMatch(/_ToggleOn$/)
        expect(x.checkbox.off).toMatch(/_ToggleOff$/)
        expect(x.checkbox.image).toBe(`${TEX}UI_${base}_${PART_FILE.checkOn}`)
        // UE 5.8'de kaydırıcı için stil varlığı türü yok: varlık yerine ne yapılacağını söyleyen bir not
        expect(x.slider).toBe(false)
        expect(r.notes.some((n) => n.startsWith('kaydırıcı:') && n.includes(`SB_UI_${base}_Slider`))).toBe(true)
        // Common UI açık: düğme stili Blueprint'i, sesleri bağlı
        expect(x.common).not.toBeNull()
        expect(x.common!.hover).toMatch(/_Hover$/)
        expect(x.common!.pressed).toMatch(/_Click$/)
        console.log(`[${preset}] ${x.names.length} asset:`, x.names.join(', '))
      },
      10 * MIN
    )
  }
})
