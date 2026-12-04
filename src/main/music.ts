// SPDX-License-Identifier: AGPL-3.0-only
// Müzik Odası: parçayı projeye yazar (audio/music/<Ad>/<Ad>.wav + bilgi dosyası) ve Unreal'a gönderir. Tek parça döngülü
// SoundWave olur (SC_Music sınıfına bağlı); aynı tempo ve uzunluktaki 2-4 döngü uyarlanabilir müzik MetaSound'u olur
// ("State" girişi aralarında yumuşak geçiş yapar).
import fs from 'node:fs'
import path from 'node:path'
import { safeName } from '../shared/templates'
import { MUSIC_ROLES, canStateSet, type MusicSaved, type MusicUeItem, type MusicUeResult } from '../shared/music'
import type { MusicRole, Project } from '../shared/types'
import { L } from '../shared/i18n'
import { isInside } from './security'
import { resourcePath } from './util'
import { runInUe, saveDirtyIn } from './integrations/ue'

export const musicBase = (name: string): string => safeName(name) || 'Music'

export interface MusicMeta {
  role: MusicRole
  bpm: number
  bars: number
  loop: boolean
  key: string
  seconds: number
}

function checkMeta(v: unknown): MusicMeta {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const n = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d)
  return {
    role: MUSIC_ROLES.includes(o.role as MusicRole) ? (o.role as MusicRole) : 'battle',
    bpm: Math.round(n(o.bpm, 50, 180, 120)),
    bars: Math.round(n(o.bars, 1, 64, 16)),
    loop: o.loop === true,
    key: typeof o.key === 'string' ? o.key.slice(0, 40) : '',
    seconds: Math.round(n(o.seconds, 0, 600, 0) * 100) / 100
  }
}

export function saveMusic(dir: string, name: string, wav: Uint8Array, meta: unknown): MusicSaved {
  if (!(wav instanceof Uint8Array) || wav.byteLength < 44 || wav.byteLength > 512 * 1024 * 1024) throw new Error(L('Geçersiz ses verisi', 'Invalid audio data'))
  const head = Buffer.from(wav.buffer, wav.byteOffset, 12).toString('latin1')
  if (head.slice(0, 4) !== 'RIFF' || head.slice(8, 12) !== 'WAVE') throw new Error(L('WAV değil', 'Not a WAV file'))
  const base = musicBase(String(name ?? ''))
  const folder = path.join(dir, 'audio', 'music', base)
  fs.mkdirSync(folder, { recursive: true })
  const file = path.join(folder, `${base}.wav`)
  fs.writeFileSync(file, wav)
  fs.writeFileSync(path.join(folder, `${base}_music.json`), JSON.stringify({ name: String(name ?? '').slice(0, 60), file: `${base}.wav`, ...checkMeta(meta) }, null, 2))
  return { file, folder }
}

function checkItem(dir: string, v: unknown): MusicUeItem {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const abs = path.resolve(String(o.file ?? ''))
  if (!isInside(path.join(dir, 'audio', 'music'), abs) || !/\.wav$/i.test(abs) || !fs.existsSync(abs)) throw new Error(L('Önce parçayı WAV olarak yazın', 'Write the cue as a WAV first'))
  const m = checkMeta(o)
  return { file: abs, name: musicBase(String(o.name ?? path.basename(abs, '.wav'))), role: m.role, loop: m.loop, bpm: m.bpm, bars: m.bars }
}

export async function sendMusicToUe(dir: string, project: Project, list: unknown): Promise<MusicUeResult> {
  const raw = Array.isArray(list) ? list.slice(0, 4) : []
  if (!raw.length) throw new Error(L('Gönderilecek parça yok', 'No cue to send'))
  const items = raw.map((x) => checkItem(dir, x))
  const t = project.bible.technical
  const root = (t.ueContentRoot || '/Game/AssetForge').replace(/\/$/, '')
  const dest = `${root}/Audio/Music`
  const prefix = t.naming.sound || ''
  const manifestItems: Record<string, unknown>[] = []
  const sounds: string[] = []
  let metasound: string | undefined
  if (items.length > 1 && canStateSet(items)) {
    const base = items[0].name
    const states = items.map((it, i) => ({ file: it.file, name: `${prefix}MUS_${base}_S${i}`, label: it.role }))
    metasound = `${dest}/MS_MUS_${base}`
    manifestItems.push({ type: 'music_states', name: `MS_MUS_${base}`, dest, file: '', states, bpm: items[0].bpm })
    sounds.push(...states.map((s) => `${dest}/States/${s.name}`))
  } else {
    for (const it of items) {
      const name = `${prefix}MUS_${it.name}`
      manifestItems.push({ type: 'sound', file: it.file, dest, name, purpose: 'music', loop: it.loop })
      sounds.push(`${dest}/${name}`)
    }
  }
  const manifest = { master_material: t.masterMaterial, forge_root: root, items: manifestItems }
  const b64 = Buffer.from(JSON.stringify(manifest), 'utf8').toString('base64')
  const script = `import base64, json\nMANIFEST = json.loads(base64.b64decode("${b64}").decode("utf-8"))\n` + fs.readFileSync(resourcePath('python', 'ue_import.py'), 'utf8')
  const r = await runInUe(script)
  if (!r.success) throw new Error(L(`Unreal içe aktarma hatası: ${r.result || r.output.slice(-400)}`, `Unreal import error: ${r.result || r.output.slice(-400)}`))
  const line = r.output.split('\n').find((l) => l.startsWith('FORGE_RESULT '))
  const res = JSON.parse(line ? line.slice(13) : '[]') as { errors: string[]; notes?: string[] }[]
  const notes: string[] = []
  const warnings: string[] = []
  for (const e of res) {
    for (const n of e.notes ?? []) (n.startsWith('! ') ? warnings : notes).push(n.replace(/^[!·] /, ''))
    warnings.push(...e.errors)
  }
  if (items.length > 1 && !metasound)
    warnings.push(L('Parçaların temposu, uzunluğu ya da döngüsü farklı: ayrı SoundWave olarak gönderildi', 'The cues differ in tempo, length or looping: sent as separate SoundWaves'))
  try {
    await saveDirtyIn([dest])
  } catch {
    /* editör meşgul: içe aktarma yine de tamam */
  }
  return { sounds, metasound, notes, warnings }
}
