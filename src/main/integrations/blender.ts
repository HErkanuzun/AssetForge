// SPDX-License-Identifier: AGPL-3.0-only
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import type { ModelStats } from '../../shared/types'
import { ensureDir, resourcePath } from '../util'
import { run } from './process'
import { L } from '../../shared/i18n'

export interface BlenderResult {
  file: string
  previews: string[]
  stats: ModelStats
}

export function runBlender(opts: {
  blenderPath: string
  input: string
  outDir: string
  name: string
  format: 'fbx' | 'glb'
  targetTris: number
  targetSize: number[]
  origin: string
  preview: boolean
  skeleton?: 'none' | 'manny'
  /** ucx = dışbükey çarpışma parçaları (UCX_) FBX'e eklenir */
  collision?: 'none' | 'ucx'
  maxHulls?: number
  /** Texel yoğunluğu hesabı için doku kenarı (px) */
  texRes?: number
  log: (m: string) => void
  signal?: AbortSignal
}): Promise<BlenderResult> {
  if (!opts.blenderPath || !fs.existsSync(opts.blenderPath)) {
    return Promise.reject(
      new Error(L('Blender bulunamadı. Ayarlar → Yerel araçlar → Blender', 'Blender not found. Settings → Local tools → Blender', '未找到 Blender。请前往“设置 → 本地工具 → Blender”配置。'))
    )
  }
  ensureDir(opts.outDir)
  const out = path.join(opts.outDir, `${opts.name}.${opts.format}`)
  const statsFile = path.join(opts.outDir, 'blender_stats.json')
  const previewDir = opts.preview ? path.join(opts.outDir, 'previews') : ''
  const args = [
    '-b',
    '--factory-startup',
    '-P',
    resourcePath('python', 'blender_process.py'),
    '--',
    '--in',
    opts.input,
    '--out',
    out,
    '--name',
    opts.name,
    '--format',
    opts.format,
    '--target-tris',
    String(Math.max(0, Math.round(opts.targetTris))),
    '--target-size',
    opts.targetSize.join(','),
    '--origin',
    opts.origin,
    '--preview-dir',
    previewDir,
    '--stats',
    statsFile,
    '--skeleton',
    opts.skeleton ?? 'none',
    '--collision',
    opts.collision ?? 'none',
    '--max-hulls',
    String(Math.max(1, Math.min(16, Math.round(opts.maxHulls ?? 6)))),
    '--tex-res',
    String(opts.texRes ?? 2048)
  ]
  return new Promise((resolve, reject) => {
    const proc = spawn(opts.blenderPath, args, { windowsHide: true })
    let tail = ''
    const onData = (d: Buffer) => {
      const text = d.toString()
      tail = (tail + text).slice(-4000)
      for (const line of text.split(/\r?\n/)) if (line.startsWith('[FORGE] ')) opts.log('Blender: ' + line.slice(8))
    }
    proc.stdout.on('data', onData)
    proc.stderr.on('data', onData)
    opts.signal?.addEventListener('abort', () => proc.kill(), { once: true })
    proc.on('error', reject)
    proc.on('close', (code) => {
      if (code !== 0 || !fs.existsSync(statsFile)) {
        return reject(
          new Error(
            L(
              `Blender hata ile bitti (kod ${code}). Son çıktı:\n${tail.slice(-1200)}`,
              `Blender exited with an error (code ${code}). Last output:\n${tail.slice(-1200)}`,
              `Blender 出错退出（代码 ${code}）。最后输出：
${tail.slice(-1200)}`
            )
          )
        )
      }
      const raw = JSON.parse(fs.readFileSync(statsFile, 'utf8')) as ModelStats & { previews: string[] }
      const { previews, ...stats } = raw
      resolve({ file: out, previews, stats })
    })
  })
}

export interface AnimResult {
  file: string
  frames: number
  fps: number
  duration: number
}

/** Kimodo BVH → Manny adlı iskelet + root motion → FBX animasyon */
export function runBlenderAnim(opts: { blenderPath: string; bvh: string; out: string; rootMotion: string; log: (m: string) => void; signal?: AbortSignal }): Promise<AnimResult> {
  if (!opts.blenderPath || !fs.existsSync(opts.blenderPath)) {
    return Promise.reject(
      new Error(L('Blender bulunamadı. Ayarlar → Yerel araçlar → Blender', 'Blender not found. Settings → Local tools → Blender', '未找到 Blender。请前往“设置 → 本地工具 → Blender”配置。'))
    )
  }
  ensureDir(path.dirname(opts.out))
  const statsFile = opts.out.replace(/\.fbx$/i, '') + '_stats.json'
  const args = ['-b', '--factory-startup', '-P', resourcePath('python', 'blender_anim.py'), '--', '--in', opts.bvh, '--out', opts.out, '--stats', statsFile, '--root-motion', opts.rootMotion]
  return new Promise((resolve, reject) => {
    const proc = spawn(opts.blenderPath, args, { windowsHide: true })
    let tail = ''
    const onData = (d: Buffer) => {
      const text = d.toString()
      tail = (tail + text).slice(-4000)
      for (const line of text.split(/\r?\n/)) if (line.startsWith('[FORGE] ')) opts.log('Blender: ' + line.slice(8))
    }
    proc.stdout.on('data', onData)
    proc.stderr.on('data', onData)
    opts.signal?.addEventListener('abort', () => proc.kill(), { once: true })
    proc.on('error', reject)
    proc.on('close', (code) => {
      if (code !== 0 || !fs.existsSync(statsFile))
        return reject(
          new Error(
            L(
              `Blender animasyon dönüşümü başarısız (kod ${code}):\n${tail.slice(-1200)}`,
              `Blender animation conversion failed (code ${code}):\n${tail.slice(-1200)}`,
              `Blender 动画转换失败（代码 ${code}）：
${tail.slice(-1200)}`
            )
          )
        )
      const st = JSON.parse(fs.readFileSync(statsFile, 'utf8')) as { frames: number; fps: number; duration: number }
      resolve({ file: opts.out, ...st })
    })
  })
}

/** forge_assembly.py: analyze (ölçülü görünüşler) ya da build (parçala, rigle, hasar, klipler) */
export async function runAssembly(opts: {
  blenderPath: string
  cmd: 'analyze' | 'build'
  input: string
  outDir: string
  name: string
  front?: string
  plan?: Record<string, unknown>
  log: (m: string) => void
  signal?: AbortSignal
}): Promise<Record<string, unknown>> {
  if (!opts.blenderPath || !fs.existsSync(opts.blenderPath))
    throw new Error(L('Blender bulunamadı. Ayarlar → Yerel araçlar → Blender', 'Blender not found. Settings → Local tools → Blender', '未找到 Blender。请前往“设置 → 本地工具 → Blender”配置。'))
  ensureDir(opts.outDir)
  const args = ['-b', '--factory-startup', '-P', resourcePath('python', 'forge_assembly.py'), '--', opts.cmd, '--in', opts.input, '--out', opts.outDir, '--name', opts.name]
  if (opts.front) args.push(`--front=${opts.front}`)
  if (opts.plan) {
    const planFile = path.join(opts.outDir, 'plan.json')
    fs.writeFileSync(planFile, JSON.stringify(opts.plan, null, 1))
    args.push('--plan', planFile)
  }
  const r = await run(opts.blenderPath, args, {
    log: (l) => {
      if (l.startsWith('[FORGE]')) opts.log(l.slice(8))
    },
    signal: opts.signal,
    timeoutMs: 20 * 60 * 1000
  })
  const file = path.join(opts.outDir, opts.cmd === 'analyze' ? 'analysis.json' : 'assembly.json')
  if (r.code !== 0 || !fs.existsSync(file)) {
    const err = r.out
      .split(/\r?\n/)
      .filter((l) => /Error|Traceback|SystemExit|raise/.test(l))
      .slice(-4)
      .join(' | ')
    throw new Error(
      L(
        `Blender montaj adımı (${opts.cmd}) başarısız: ${err || r.out.slice(-400)}`,
        `Blender assembly step (${opts.cmd}) failed: ${err || r.out.slice(-400)}`,
        `Blender 装配步骤（${opts.cmd}）失败：${err || r.out.slice(-400)}`
      )
    )
  }
  return JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
}

export interface PbrResult {
  files: Record<string, string>
  size: [number, number]
  seamBefore: number
  seamAfter: number
  seamless: boolean
}

/** blender_pbr.py: albedo → BaseColor, Normal, Roughness, AO, Height, ORM (+ Metallic) */
/** Genel Blender betiği: istatistik JSON'unu yazar, [FORGE] satırları günlüğe gider */
export async function runBlenderScript<T>(opts: {
  blenderPath: string
  script: string
  args: string[]
  stats: string
  what: string
  log: (m: string) => void
  signal?: AbortSignal
  timeoutMs?: number
}): Promise<T> {
  if (!opts.blenderPath || !fs.existsSync(opts.blenderPath))
    throw new Error(L('Blender bulunamadı. Ayarlar → Yerel araçlar → Blender', 'Blender not found. Settings → Local tools → Blender', '未找到 Blender。请前往“设置 → 本地工具 → Blender”配置。'))
  ensureDir(path.dirname(opts.stats))
  fs.rmSync(opts.stats, { force: true })
  const r = await run(opts.blenderPath, ['-b', '--factory-startup', '-P', resourcePath('python', opts.script), '--', ...opts.args, '--stats', opts.stats], {
    log: (l) => {
      if (l.startsWith('[FORGE]')) opts.log('Blender: ' + l.slice(8))
    },
    signal: opts.signal,
    timeoutMs: opts.timeoutMs ?? 10 * 60 * 1000
  })
  if (r.code !== 0 || !fs.existsSync(opts.stats)) throw new Error(`${opts.what} (kod ${r.code}): ${r.out.slice(-600)}`)
  return JSON.parse(fs.readFileSync(opts.stats, 'utf8')) as T
}

export async function runBlenderPbr(opts: {
  blenderPath: string
  input: string
  outDir: string
  name: string
  seamless: 0 | 1 | 2
  normalStrength: number
  roughness: number
  metallic: number
  size: number
  log: (m: string) => void
  signal?: AbortSignal
}): Promise<PbrResult> {
  if (!opts.blenderPath || !fs.existsSync(opts.blenderPath))
    throw new Error(L('Blender bulunamadı. Ayarlar → Yerel araçlar → Blender', 'Blender not found. Settings → Local tools → Blender', '未找到 Blender。请前往“设置 → 本地工具 → Blender”配置。'))
  ensureDir(opts.outDir)
  const statsFile = path.join(opts.outDir, `${opts.name}_pbr.json`)
  const args = [
    '-b',
    '--factory-startup',
    '-P',
    resourcePath('python', 'blender_pbr.py'),
    '--',
    '--in',
    opts.input,
    '--out-dir',
    opts.outDir,
    '--name',
    opts.name,
    '--stats',
    statsFile,
    '--seamless',
    String(opts.seamless),
    '--normal-strength',
    String(opts.normalStrength),
    '--roughness',
    String(opts.roughness),
    '--metallic',
    String(opts.metallic),
    '--size',
    String(Math.max(0, Math.round(opts.size)))
  ]
  const r = await run(opts.blenderPath, args, {
    log: (l) => {
      if (l.startsWith('[FORGE]')) opts.log('Blender: ' + l.slice(8))
    },
    signal: opts.signal,
    timeoutMs: 10 * 60 * 1000
  })
  if (r.code !== 0 || !fs.existsSync(statsFile))
    throw new Error(
      L(
        `PBR haritaları üretilemedi (kod ${r.code}): ${r.out.slice(-600)}`,
        `Could not generate PBR maps (code ${r.code}): ${r.out.slice(-600)}`,
        `无法生成 PBR 贴图（代码 ${r.code}）：${r.out.slice(-600)}`
      )
    )
  return JSON.parse(fs.readFileSync(statsFile, 'utf8')) as PbrResult
}

/** Her ses biçimini 16 bit WAV'a çevirir (Blender aud / FFmpeg). Zaten WAV ise dosyanın kendisi döner. */
export async function toWav(opts: { blenderPath: string; input: string; outDir: string; signal?: AbortSignal }): Promise<string> {
  if (/\.wav$/i.test(opts.input)) return opts.input
  if (!opts.blenderPath || !fs.existsSync(opts.blenderPath))
    throw new Error(
      L(
        'MP3 / OGG / FLAC sesi işlemek için Blender gerekiyor (Ayarlar → Yerel araçlar → Blender) ya da sesi WAV olarak üretin',
        'Processing MP3 / OGG / FLAC audio needs Blender (Settings → Local tools → Blender), or generate the audio as WAV',
        '处理 MP3、OGG 或 FLAC 音频需要 Blender（设置 → 本地工具 → Blender），也可以直接生成 WAV 格式的音频。'
      )
    )
  ensureDir(opts.outDir)
  const out = path.join(opts.outDir, path.basename(opts.input).replace(/\.[^.]+$/, '') + '.wav')
  const r = await run(opts.blenderPath, ['-b', '--factory-startup', '-P', resourcePath('python', 'blender_audio.py'), '--', opts.input, out], { signal: opts.signal, timeoutMs: 5 * 60 * 1000 })
  if (r.code !== 0 || !fs.existsSync(out))
    throw new Error(
      L(
        `Ses WAV'a çevrilemedi (${path.basename(opts.input)}): ${r.out.slice(-300)}`,
        `Could not convert the audio to WAV (${path.basename(opts.input)}): ${r.out.slice(-300)}`,
        `无法将音频转换为 WAV（${path.basename(opts.input)}）：${r.out.slice(-300)}`
      )
    )
  return out
}
