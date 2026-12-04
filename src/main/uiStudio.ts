// SPDX-License-Identifier: AGPL-3.0-only
// Arayüz Stüdyosu: temanın dokularını, seslerini ve bilgi dosyasını projeye yazar (ui/<Ad>/) ve Unreal'a gönderir:
// 9 dilimli UI dokuları + Slate fırçaları, SC_UI sınıfına bağlı UI sesleri, düğme / onay kutusu / kaydırıcı için Slate
// Widget Style varlıkları (düğmede üzerine gelme ve basma sesleri bağlı) ve açıksa Common UI düğme stili.
import fs from 'node:fs'
import path from 'node:path'
import { safeName } from '../shared/templates'
import { EVENT_FILE, NINE_PARTS, PART_FILE, UI_EVENTS, UI_PARTS, normalizeUiTheme, uiThemeInfo, type UiSaved, type UiUeResult } from '../shared/uiStudio'
import type { Project, UiEvent } from '../shared/types'
import type { UiPart } from '../shared/uiStudio'
import { L } from '../shared/i18n'
import { isInside } from './security'
import { resourcePath } from './util'
import { runInUe, saveDirtyIn } from './integrations/ue'

export const uiBase = (name: string): string => safeName(name) || 'Interface'
const PNG = [137, 80, 78, 71, 13, 10, 26, 10]

type Quad = [number, number, number, number]
interface TexInfo {
  file: string
  size: [number, number]
  nine: Quad
  padding: Quad
  scale: number
}
export interface UiInfo {
  name: string
  base: string
  motion: { pressDepth: number }
  textures: Partial<Record<UiPart, TexInfo>>
  soundFiles: Partial<Record<UiEvent, string>>
}

const int = (v: unknown, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v))) : lo)
const quad = (v: unknown, hi: number): Quad => (Array.isArray(v) ? ([0, 1, 2, 3].map((i) => int(v[i], 0, hi)) as Quad) : [0, 0, 0, 0])
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})

function clean(folder: string, ext: string): void {
  if (!fs.existsSync(folder)) return
  for (const f of fs.readdirSync(folder)) if (f.toLowerCase().endsWith(ext)) fs.rmSync(path.join(folder, f), { force: true })
}

/** Temayı yazar: textures/<Parça>.png, sounds/<Olay>.wav ve <Ad>_ui.json (renkler, biçim, hareket, dosyalar) */
export function saveUi(dir: string, name: string, themeRaw: unknown, textures: unknown, sounds: unknown): UiSaved {
  const theme = normalizeUiTheme(themeRaw)
  const texList = (Array.isArray(textures) ? textures : []).map(obj)
  const sndList = (Array.isArray(sounds) ? sounds : []).map(obj)
  for (const t of texList) {
    const png = t.png
    if (!UI_PARTS.includes(t.part as UiPart)) throw new Error(L('Bilinmeyen arayüz parçası', 'Unknown interface part'))
    if (!(png instanceof Uint8Array) || png.byteLength < 16 || png.byteLength > 16 * 1024 * 1024 || PNG.some((b, i) => png[i] !== b)) throw new Error(L('PNG değil', 'Not a PNG file'))
  }
  for (const s of sndList) {
    const wav = s.wav
    if (!UI_EVENTS.includes(s.event as UiEvent)) throw new Error(L('Bilinmeyen arayüz olayı', 'Unknown interface event'))
    if (!(wav instanceof Uint8Array) || wav.byteLength < 44 || wav.byteLength > 16 * 1024 * 1024) throw new Error(L('Geçersiz ses verisi', 'Invalid audio data'))
    const head = Buffer.from(wav.buffer, wav.byteOffset, 12).toString('latin1')
    if (head.slice(0, 4) !== 'RIFF' || head.slice(8, 12) !== 'WAVE') throw new Error(L('WAV değil', 'Not a WAV file'))
  }
  if (!texList.length) throw new Error(L('Yazılacak doku yok', 'No textures to write'))
  const base = uiBase(String(name ?? ''))
  const folder = path.join(dir, 'ui', base)
  const texDir = path.join(folder, 'textures')
  const sndDir = path.join(folder, 'sounds')
  fs.mkdirSync(texDir, { recursive: true })
  fs.mkdirSync(sndDir, { recursive: true })
  // kapatılan olayların eski sesleri Unreal'a gitmesin
  clean(texDir, '.png')
  clean(sndDir, '.wav')
  const texInfo: Partial<Record<UiPart, TexInfo>> = {}
  for (const t of texList) {
    const part = t.part as UiPart
    const file = `textures/${PART_FILE[part]}.png`
    fs.writeFileSync(path.join(folder, file), t.png as Uint8Array)
    const sz = Array.isArray(t.size) ? t.size : []
    texInfo[part] = { file, size: [int(sz[0], 1, 4096), int(sz[1], 1, 4096)], nine: quad(t.nine, 2048), padding: quad(t.padding, 512), scale: int(t.scale, 1, 4) }
  }
  const soundFiles: Partial<Record<UiEvent, string>> = {}
  for (const s of sndList) {
    const ev = s.event as UiEvent
    const file = `sounds/${EVENT_FILE[ev]}.wav`
    fs.writeFileSync(path.join(folder, file), s.wav as Uint8Array)
    soundFiles[ev] = file
  }
  const info = { ...uiThemeInfo(theme, String(name ?? '').slice(0, 60)), base, textures: texInfo, soundFiles }
  fs.writeFileSync(path.join(folder, `${base}_ui.json`), JSON.stringify(info, null, 2))
  return { folder, textures: texList.length, sounds: sndList.length }
}

/** Yazılmış temanın bilgisi: yalnız ui/<Ad>/ içindeki ve gerçekten var olan dosyalar */
export function readUiInfo(dir: string, name: string): UiInfo {
  const base = uiBase(String(name ?? ''))
  const folder = path.join(dir, 'ui', base)
  const file = path.join(folder, `${base}_ui.json`)
  if (!fs.existsSync(file)) throw new Error(L('Önce dosyaları yazın', 'Write the files first'))
  const raw = obj(JSON.parse(fs.readFileSync(file, 'utf8')))
  const tex = obj(raw.textures)
  const snd = obj(raw.soundFiles)
  const inside = (rel: unknown): string | null => {
    if (typeof rel !== 'string') return null
    const abs = path.resolve(folder, rel)
    return isInside(folder, abs) && fs.existsSync(abs) ? abs : null
  }
  const textures: Partial<Record<UiPart, TexInfo>> = {}
  for (const part of UI_PARTS) {
    const t = obj(tex[part])
    const abs = inside(t.file)
    if (!abs) continue
    const sz = Array.isArray(t.size) ? t.size : []
    textures[part] = { file: abs, size: [int(sz[0], 1, 4096), int(sz[1], 1, 4096)], nine: quad(t.nine, 2048), padding: quad(t.padding, 512), scale: int(t.scale, 1, 4) }
  }
  const soundFiles: Partial<Record<UiEvent, string>> = {}
  for (const e of UI_EVENTS) {
    const abs = inside(snd[e])
    if (abs && /\.wav$/i.test(abs)) soundFiles[e] = abs
  }
  for (const need of ['button', 'buttonHover', 'buttonPressed', 'buttonDisabled'] as UiPart[])
    if (!textures[need]) throw new Error(L('Düğme dokuları eksik: dosyaları yeniden yazın', 'Button textures are missing: write the files again'))
  return { name: typeof raw.name === 'string' ? raw.name : base, base, motion: { pressDepth: int(obj(raw.motion).pressDepth, 0, 6) }, textures, soundFiles }
}

/** Unreal manifest öğeleri: dokular (+ 9 dilimli fırça), UI sesleri, sonra bunlara bağlanan stiller */
export function buildUiManifest(info: UiInfo, t: Project['bible']['technical']) {
  const root = (t.ueContentRoot || '/Game/AssetForge').replace(/\/$/, '')
  const dest = `${root}/UI/${info.base}`
  const sndDest = `${dest}/Sounds`
  const texName = (p: UiPart) => `${t.naming.texture || 'T_'}UI_${info.base}_${PART_FILE[p]}`
  const sndName = (e: UiEvent) => `${t.naming.sound || ''}UI_${info.base}_${EVENT_FILE[e]}`
  const items: Record<string, unknown>[] = []
  const assets: string[] = []
  const textures: Record<string, { path: string; size: [number, number]; nine: Quad }> = {}
  for (const part of UI_PARTS) {
    const x = info.textures[part]
    if (!x) continue
    const nine = NINE_PARTS.includes(part) && x.nine.some((v) => v > 0)
    const name = texName(part)
    items.push({
      type: 'ui_texture',
      file: x.file,
      name,
      dest,
      pixel: false,
      nine: nine ? x.nine : null,
      width: x.size[0],
      height: x.size[1],
      brush: nine ? `SB_UI_${info.base}_${PART_FILE[part]}` : ''
    })
    textures[part] = { path: `${dest}/${name}`, size: x.size, nine: nine ? x.nine : [0, 0, 0, 0] }
    assets.push(`${dest}/${name}`)
  }
  const sounds: Partial<Record<UiEvent, string>> = {}
  for (const e of UI_EVENTS) {
    const f = info.soundFiles[e]
    if (!f) continue
    const name = sndName(e)
    items.push({ type: 'sound', file: f, dest: sndDest, name, purpose: 'ui', loop: false })
    sounds[e] = `${sndDest}/${name}`
    assets.push(`${sndDest}/${name}`)
  }
  const styles = [`WS_UI_${info.base}_Button`, `WS_UI_${info.base}_CheckBox`, `WS_UI_${info.base}_Slider`, `BP_UI_${info.base}_ButtonStyle`]
  items.push({
    type: 'ui_style',
    name: `WS_UI_${info.base}`,
    file: '',
    dest,
    textures,
    sounds,
    padding: info.textures.button?.padding ?? [16, 8, 16, 8],
    press_depth: info.motion.pressDepth,
    button: styles[0],
    checkbox: styles[1],
    slider: styles[2],
    common: styles[3]
  })
  return { items, assets, styles: styles.map((s) => `${dest}/${s}`), dest, sndDest, root }
}

export async function sendUiToUe(dir: string, project: Project, name: string): Promise<UiUeResult> {
  const info = readUiInfo(dir, name)
  const t = project.bible.technical
  const m = buildUiManifest(info, t)
  const manifest = { master_material: t.masterMaterial, forge_root: m.root, items: m.items }
  const b64 = Buffer.from(JSON.stringify(manifest), 'utf8').toString('base64')
  const script = `import base64, json\nMANIFEST = json.loads(base64.b64decode("${b64}").decode("utf-8"))\n` + fs.readFileSync(resourcePath('python', 'ue_import.py'), 'utf8')
  const r = await runInUe(script)
  if (!r.success) throw new Error(L(`Unreal içe aktarma hatası: ${r.result || r.output.slice(-400)}`, `Unreal import error: ${r.result || r.output.slice(-400)}`))
  const line = r.output.split('\n').find((l) => l.startsWith('FORGE_RESULT '))
  const res = JSON.parse(line ? line.slice(13) : '[]') as { errors: string[]; notes?: string[]; styles?: string[] }[]
  const notes: string[] = []
  const warnings: string[] = []
  const styles: string[] = []
  for (const e of res) {
    for (const n of e.notes ?? []) (n.startsWith('! ') ? warnings : notes).push(n.replace(/^[!·] /, ''))
    warnings.push(...e.errors)
    styles.push(...(e.styles ?? []))
  }
  try {
    await saveDirtyIn([m.dest, m.sndDest])
  } catch {
    /* editör meşgul: içe aktarma yine de tamam */
  }
  return { assets: m.assets, styles, notes, warnings }
}
