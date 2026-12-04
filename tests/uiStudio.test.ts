// SPDX-License-Identifier: AGPL-3.0-only
// Arayüz Stüdyosu: tema düzeltme, hazır temaların okunurluğu, 9 dilimli dokular (boyut, saydam köşe, durumların farkı,
// piksel biçimde sert kenar), UI sesleri (tepe dengesi, yumuşak bitiş, belirlenimcilik, tını / uzunluk / perde etkisi),
// dosyaların ui/<ad>/ altına yazılması ve Unreal manifestinin dokuları, sesleri ve stilleri birbirine bağlaması
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import {
  EVENT_GAIN,
  MAX_UI,
  NINE_PARTS,
  UI_EVENTS,
  UI_PARTS,
  UI_PRESETS,
  UI_RATE,
  UI_TIMBRES,
  buttonFill,
  buttonText,
  contrast,
  normalizeUiBank,
  normalizeUiTheme,
  partBox,
  presetTheme,
  randomUiTheme,
  rasterUi,
  renderUiSound,
  textOn,
  uiPad,
  uiThemeInfo
} from '../src/shared/uiStudio'
import { buildUiManifest, readUiInfo, saveUi, uiBase } from '../src/main/uiStudio'
import type { Project, UiSoundSet } from '../src/shared/types'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-ui-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

const peak = (x: Float32Array) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
const crossings = (x: Float32Array) => {
  let n = 0
  for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 !== x[i] < 0) n++
  return n
}

describe('themes', () => {
  it('keeps presets as they are and repairs broken settings', () => {
    for (const p of UI_PRESETS) {
      const t = presetTheme(p, 5)
      expect(normalizeUiTheme(t)).toEqual(t)
    }
    const bad = normalizeUiTheme({
      preset: 'scifi',
      palette: { accent: 'red', text: '#ABCDEF' },
      shape: { style: 'blob', radius: 99, border: -3 },
      motion: { duration: 5, ease: 'wobbly', pressScale: 2 },
      sounds: { timbre: 'kazoo', root: 40, events: { click: { on: false, gain: 3 } } }
    })
    expect(bad.palette.accent).toBe(presetTheme('scifi').palette.accent)
    expect(bad.palette.text).toBe('#abcdef')
    expect(bad.shape).toMatchObject({ style: 'glass', radius: 32, border: 0 })
    expect(bad.motion).toMatchObject({ duration: 40, ease: 'snappy', pressScale: 1 })
    expect(bad.sounds.timbre).toBe('digital')
    expect(bad.sounds.root).toBe(12)
    expect(bad.sounds.events.click).toEqual({ on: false, gain: 1, pitch: 0 })
    expect(bad.sounds.events.hover.on).toBe(true)
    expect(normalizeUiBank(Array.from({ length: MAX_UI + 5 }, (_, i) => ({ id: `u${i}`, name: 'x' })))).toHaveLength(MAX_UI)
  })

  it('makes the same random theme from the same seed, already in range', () => {
    expect(randomUiTheme(42)).toEqual(randomUiTheme(42))
    expect(randomUiTheme(42)).not.toEqual(randomUiTheme(43))
    for (let s = 1; s < 30; s++) {
      const t = randomUiTheme(s)
      expect(normalizeUiTheme(t)).toEqual(t)
    }
  })

  it('keeps every starter theme readable', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 1)
    expect(textOn('#ffcd75', '#f4f4f4')).toBe('#111111')
    expect(textOn('#1d4ed8', '#1c1917')).toBe('#ffffff')
    for (const p of UI_PRESETS) {
      const t = presetTheme(p)
      expect(contrast(t.palette.panel, t.palette.text), p).toBeGreaterThanOrEqual(4.5)
      expect(contrast(buttonFill(t), buttonText(t)), p).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('textures', () => {
  it('draws every part at the asked density with transparent corners and 9-slice edges inside the image', () => {
    for (const p of UI_PRESETS) {
      const t = presetTheme(p)
      const pad = uiPad(t)
      for (const part of UI_PARTS) {
        const im = rasterUi(t, part, 2)
        const [bw, bh] = partBox(part)
        expect(im.size).toEqual([bw + pad * 2, bh + pad * 2])
        expect([im.w, im.h]).toEqual([im.size[0] * 2, im.size[1] * 2])
        expect(im.data[3]).toBe(0)
        expect(im.data[im.data.length - 1]).toBe(0)
        if (NINE_PARTS.includes(part)) {
          expect(Math.max(im.nine[0], im.nine[2]) * 2).toBeLessThan(im.size[0])
          expect(Math.max(im.nine[1], im.nine[3]) * 2).toBeLessThan(im.size[1])
          expect(im.nine.every((v) => v > pad)).toBe(true)
        } else expect(im.nine).toEqual([0, 0, 0, 0])
      }
    }
  })

  it('gives each button state its own look and ticks the check box', () => {
    for (const p of UI_PRESETS) {
      const t = presetTheme(p)
      const states = ['button', 'buttonHover', 'buttonPressed', 'buttonDisabled'] as const
      const data = states.map((s) => Buffer.from(rasterUi(t, s, 1).data).toString('base64'))
      expect(new Set(data).size, p).toBe(4)
      const off = rasterUi(t, 'checkOff', 2)
      const on = rasterUi(t, 'checkOn', 2)
      expect(Buffer.from(off.data).equals(Buffer.from(on.data))).toBe(false)
    }
  })

  it('fills the button body solidly, and keeps pixel-art edges hard', () => {
    const t = presetTheme('minimal')
    const im = rasterUi(t, 'button', 1)
    const mid = (Math.floor(im.h / 2) * im.w + Math.floor(im.w / 2)) * 4
    expect(im.data[mid + 3]).toBe(255)
    const alphas = (x: Uint8ClampedArray) => new Set(Array.from({ length: x.length / 4 }, (_, i) => x[i * 4 + 3])).size
    const pixel = presetTheme('retro')
    expect(alphas(rasterUi(pixel, 'button', 2).data)).toBeLessThan(6)
    expect(alphas(rasterUi(presetTheme('cozy'), 'button', 2).data)).toBeGreaterThan(20)
  })
})

describe('sounds', () => {
  const base = presetTheme('fantasy').sounds
  it('renders every event of every timbre at its level, ending softly', () => {
    for (const timbre of UI_TIMBRES) {
      const set: UiSoundSet = { ...base, timbre }
      for (const e of UI_EVENTS) {
        const x = renderUiSound(set, e, 22050)
        expect(x.length, `${timbre} ${e}`).toBeGreaterThan(200)
        expect(peak(x)).toBeCloseTo(0.89 * EVENT_GAIN[e] * set.events[e].gain * set.volume, 3)
        expect(Math.abs(x[x.length - 1])).toBeLessThan(1e-3)
      }
    }
  })

  it('is deterministic, and the seed, timbre, length and pitch change it', () => {
    const a = renderUiSound(base, 'click', 22050)
    expect(renderUiSound(base, 'click', 22050)).toEqual(a)
    expect(renderUiSound({ ...base, seed: base.seed + 1 }, 'click', 22050)).not.toEqual(a)
    expect(renderUiSound({ ...base, timbre: 'glass' }, 'click', 22050)).not.toEqual(a)
    expect(renderUiSound({ ...base, length: 2 }, 'confirm', 22050).length).toBeGreaterThan(renderUiSound({ ...base, length: 0.5 }, 'confirm', 22050).length)
    const dry: UiSoundSet = { ...base, space: 0, timbre: 'soft' }
    expect(crossings(renderUiSound(dry, 'hover', UI_RATE, { pitch: 12 }))).toBeGreaterThan(crossings(renderUiSound(dry, 'hover', UI_RATE)) * 1.6)
  })

  it('follows each event’s level and turns quieter with the set volume', () => {
    const set: UiSoundSet = { ...base, events: { ...base.events, error: { on: true, gain: 0.5, pitch: 0 } } }
    expect(peak(renderUiSound(set, 'error', 22050))).toBeCloseTo(0.89 * EVENT_GAIN.error * 0.5 * set.volume, 3)
    expect(peak(renderUiSound({ ...base, volume: 0.4 }, 'tab', 22050))).toBeCloseTo(0.89 * EVENT_GAIN.tab * 0.4, 3)
  })
})

describe('writing and sending', () => {
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, ...Array.from({ length: 32 }, () => 0)])
  const wav = new Uint8Array([...Buffer.from('RIFF'), 0, 0, 0, 0, ...Buffer.from('WAVE'), ...Array.from({ length: 64 }, () => 0)])
  const theme = presetTheme('scifi')
  const textures = UI_PARTS.map((part) => {
    const im = rasterUi(theme, part, 1)
    return { part, png, size: im.size, nine: im.nine, padding: im.padding, scale: 2 }
  })
  const project = { bible: { technical: { ueContentRoot: '/Game/X', naming: { texture: 'T_', sound: 'A_' }, masterMaterial: '' } } } as unknown as Project

  it('writes textures, sounds and theme info under ui/<name>/ and drops sounds that were turned off', () => {
    expect(uiBase('Kale menüsü')).toBe('KaleMenusu')
    const r = saveUi(
      tmp,
      'Kale menüsü',
      theme,
      textures,
      UI_EVENTS.map((event) => ({ event, wav }))
    )
    expect(r).toMatchObject({ folder: path.join(tmp, 'ui', 'KaleMenusu'), textures: UI_PARTS.length, sounds: UI_EVENTS.length })
    expect(fs.existsSync(path.join(r.folder, 'textures', 'Button_Hovered.png'))).toBe(true)
    expect(fs.existsSync(path.join(r.folder, 'sounds', 'ToggleOn.wav'))).toBe(true)
    const info = JSON.parse(fs.readFileSync(path.join(r.folder, 'KaleMenusu_ui.json'), 'utf8'))
    expect(info.palette.accent).toBe(theme.palette.accent)
    expect(info.motion.bezier).toEqual([0.2, 0, 0, 1])
    expect(info.textures.button.nine).toEqual(textures[0].nine)
    saveUi(tmp, 'Kale menüsü', theme, textures, [{ event: 'click', wav }])
    expect(fs.readdirSync(path.join(r.folder, 'sounds'))).toEqual(['Click.wav'])
    const off = { ...theme, sounds: { ...theme.sounds, events: { ...theme.sounds.events, hover: { on: false, gain: 1, pitch: 0 } } } }
    expect(Object.keys(uiThemeInfo(off, 'x').sounds.events)).not.toContain('hover')
  })

  it('refuses files that are not PNG or WAV, and unknown parts or events', () => {
    expect(() => saveUi(tmp, 'x', theme, [{ ...textures[0], png: new Uint8Array(40) }], [])).toThrow()
    expect(() => saveUi(tmp, 'x', theme, [{ ...textures[0], part: 'evil' }], [])).toThrow()
    expect(() => saveUi(tmp, 'x', theme, textures, [{ event: 'click', wav: new Uint8Array(80) }])).toThrow()
    expect(() => saveUi(tmp, 'x', theme, textures, [{ event: 'boom', wav }])).toThrow()
    expect(() => saveUi(tmp, 'x', theme, [], [])).toThrow()
    expect(() => readUiInfo(tmp, 'Missing')).toThrow()
  })

  it('reads only files inside the theme folder', () => {
    saveUi(tmp, 'Safe', theme, textures, [{ event: 'hover', wav }])
    const file = path.join(tmp, 'ui', 'Safe', 'Safe_ui.json')
    const info = JSON.parse(fs.readFileSync(file, 'utf8'))
    fs.writeFileSync(path.join(tmp, 'evil.wav'), wav)
    info.soundFiles.click = '../../evil.wav'
    fs.writeFileSync(file, JSON.stringify(info))
    const read = readUiInfo(tmp, 'Safe')
    expect(read.soundFiles.click).toBeUndefined()
    expect(read.soundFiles.hover).toBe(path.join(tmp, 'ui', 'Safe', 'sounds', 'Hover.wav'))
  })

  it('builds an Unreal manifest that links the styles to the imported textures and sounds', () => {
    saveUi(
      tmp,
      'Kale menüsü',
      theme,
      textures,
      UI_EVENTS.map((event) => ({ event, wav }))
    )
    const m = buildUiManifest(readUiInfo(tmp, 'Kale menüsü'), project.bible.technical)
    const tex = m.items.filter((i) => i.type === 'ui_texture')
    const snd = m.items.filter((i) => i.type === 'sound')
    expect(tex).toHaveLength(UI_PARTS.length)
    expect(snd).toHaveLength(UI_EVENTS.length)
    expect(snd.every((s) => s.purpose === 'ui' && s.dest === '/Game/X/UI/KaleMenusu/Sounds')).toBe(true)
    expect(tex.find((i) => i.name === 'T_UI_KaleMenusu_Button_Normal')).toMatchObject({ brush: 'SB_UI_KaleMenusu_Button_Normal', dest: '/Game/X/UI/KaleMenusu' })
    expect(tex.find((i) => i.name === 'T_UI_KaleMenusu_Slider_Thumb')).toMatchObject({ brush: '', nine: null })
    const style = m.items[m.items.length - 1] as { type: string; textures: Record<string, { path: string }>; sounds: Record<string, string>; button: string }
    expect(style.type).toBe('ui_style')
    expect(style.textures.buttonHover.path).toBe('/Game/X/UI/KaleMenusu/T_UI_KaleMenusu_Button_Hovered')
    expect(style.sounds.hover).toBe('/Game/X/UI/KaleMenusu/Sounds/A_UI_KaleMenusu_Hover')
    expect(style.sounds.click).toBe('/Game/X/UI/KaleMenusu/Sounds/A_UI_KaleMenusu_Click')
    expect(style.button).toBe('WS_UI_KaleMenusu_Button')
    expect(m.styles).toContain('/Game/X/UI/KaleMenusu/BP_UI_KaleMenusu_ButtonStyle')
  })
})
