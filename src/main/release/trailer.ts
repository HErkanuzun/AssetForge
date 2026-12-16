// SPDX-License-Identifier: AGPL-3.0-only
// Mağaza fragmanı (main): Unreal'da Level Sequence kurar; istenirse Movie Render Queue (PIE) ile MP4'e render eder.
// Render Unreal'da arka planda sürer: durum birkaç saniyede bir sorulur, MP4 boyutu sabitlenince biter. Render
// süresince "arka planda az CPU" ayarı kapalıdır (yalnız bellekte) ve her durumda (iptal, hata) geri konur.
import fs from 'node:fs'
import path from 'node:path'
import { TRAILER_NAME, trailerManifest, type TrailerOptions, type TrailerResult, type TrailerSound } from '../../shared/trailer'
import type { Project } from '../../shared/types'
import { runInUe } from '../integrations/ue'
import { resourcePath, sleep } from '../util'
import { L } from '../../shared/i18n'

type UeOut<T> = T & { errors: string[]; warnings: string[] }

/** Testler kısaltabilsin */
export const TRAILER_TIMING = { poll: 3000, grace: 20000 }

async function ueTrailer<T>(tr: Record<string, unknown>, timeoutMs = 120_000): Promise<UeOut<T>> {
  const b64 = Buffer.from(JSON.stringify(tr), 'utf8').toString('base64')
  const script = `import base64, json\nTR = json.loads(base64.b64decode("${b64}").decode("utf-8"))\n` + fs.readFileSync(resourcePath('python', 'ue_trailer.py'), 'utf8')
  const r = await runInUe(script, timeoutMs)
  const line = r.output.split('\n').find((l) => l.startsWith('FORGE_RESULT '))
  if (!line) throw new Error(r.result || r.output.slice(-400) || L('Unreal fragman betiği çalışmadı', 'The Unreal trailer script did not run', 'Unreal 预告片脚本未运行'))
  const res = JSON.parse(line.slice(13)) as UeOut<T>
  if (res.errors?.length) throw new Error(res.errors.join('; '))
  return res
}

let active: { cancel: boolean } | null = null

export function trailerRunning(): boolean {
  return !!active
}

/** Sürmekte olan fragman işini (render dahil) durdurur */
export function cancelTrailer(): boolean {
  if (active) active.cancel = true
  return !!active
}

export async function trailerSounds(project: Project): Promise<TrailerSound[]> {
  return (await ueTrailer<{ sounds: TrailerSound[] }>(trailerManifest(project, {}, 'sounds'), 60_000)).sounds
}

function mp4s(dir: string): string[] {
  try {
    return fs
      .readdirSync(dir)
      .filter((f) => /\.mp4$/i.test(f))
      .map((f) => path.join(dir, f))
  } catch {
    return []
  }
}

export async function buildTrailer(project: Project, projectDir: string, o: TrailerOptions, progress: (msg: string) => void = () => {}): Promise<TrailerResult> {
  if (active) throw new Error(L('Bir fragman işi zaten sürüyor', 'A trailer job is already running', '已有预告片任务在运行'))
  const job = { cancel: false }
  active = job
  try {
    progress('Sekans kuruluyor…')
    const built = await ueTrailer<Omit<TrailerResult, 'warnings' | 'video'>>(trailerManifest(project, o, 'build'))
    const res: TrailerResult = { ...built, warnings: [...built.warnings] }
    if (!o.render) return res

    const outDir = path.join(projectDir, 'release', 'store', 'trailer')
    fs.mkdirSync(outDir, { recursive: true })
    for (const f of mp4s(outDir)) fs.rmSync(f, { force: true })
    progress(L('Render başlıyor (Unreal oyun görünümünde oynatır)…', 'Render starting (Unreal plays it in the game view)…', '开始渲染（Unreal 会在游戏视图中播放）…'))
    const st = await ueTrailer<{ throttle: boolean | null }>(trailerManifest(project, o, 'render', { out_dir: outDir.replace(/\\/g, '/') }))
    const t0 = Date.now()
    // Kare başına en fazla 3 sn, en az 10 dk
    const limit = Math.max(10 * 60_000, res.duration * res.fps * 3000)
    try {
      let last = -1
      let stableFor = 0
      for (;;) {
        await sleep(TRAILER_TIMING.poll)
        if (job.cancel) {
          await ueTrailer({ mode: 'cancel' }, 30_000).catch(() => undefined)
          throw new Error('Render iptal edildi')
        }
        const s = await ueTrailer<{ rendering: boolean }>({ mode: 'status' }, 30_000)
        const file = mp4s(outDir)[0]
        const size = file ? fs.statSync(file).size : 0
        const secs = Math.round((Date.now() - t0) / 1000)
        if (s.rendering) {
          progress(L(`Render sürüyor… ${secs} sn`, `Rendering… ${secs} s`, `正在渲染… ${secs} 秒`) + (size ? `, ${(size / 1e6).toFixed(1)} MB` : ''))
        } else if (file && size > 0) {
          // Kodlayıcı dosyayı kapatana dek boyut değişebilir: iki ölçüm sabit
          stableFor = size === last ? stableFor + 1 : 0
          last = size
          progress(L('Render bitti, dosya kapanıyor…', 'Render finished, closing the file…', '渲染完成，正在关闭文件…'))
          if (stableFor >= 1) {
            const dest = path.join(outDir, `${TRAILER_NAME}.mp4`)
            if (path.resolve(file) !== path.resolve(dest)) fs.renameSync(file, dest)
            res.video = dest
            break
          }
        } else if (Date.now() - t0 > TRAILER_TIMING.grace) {
          throw new Error(
            L(
              'Render bitti ama MP4 oluşmadı. Unreal Output Log’da Movie Render Queue hatasına bakın (seviye açık ve kaydedilebilir olmalı).',
              'Render finished but no MP4 was made. Check the Movie Render Queue error in Unreal’s Output Log (the level must be open and saveable).',
              '渲染完成，但没有生成 MP4。请检查 Unreal 输出日志中的 Movie Render Queue 错误（关卡必须处于打开状态且可保存）。'
            )
          )
        }
        if (Date.now() - t0 > limit) {
          await ueTrailer({ mode: 'cancel' }, 30_000).catch(() => undefined)
          throw new Error(L('Render zaman aşımına uğradı', 'Render timed out', '渲染超时'))
        }
      }
    } finally {
      if (st.throttle !== null && st.throttle !== undefined)
        await ueTrailer({ mode: 'finish', throttle: st.throttle }, 30_000).catch((e) =>
          res.warnings.push(L(`Editör ayarı geri konamadı: ${(e as Error).message}`, `Could not restore the editor setting: ${(e as Error).message}`, `无法恢复编辑器设置：${(e as Error).message}`))
        )
    }
    if (res.duration > 120) res.warnings.push(L('Steam fragmanları için 2 dakikadan kısa olması önerilir', 'Steam trailers should be shorter than 2 minutes', 'Steam 预告片建议控制在 2 分钟以内'))
    return res
  } finally {
    active = null
  }
}
