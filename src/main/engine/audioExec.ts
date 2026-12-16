// SPDX-License-Identifier: AGPL-3.0-only
// Ses ve müzik düğümleri: Müzik (ElevenLabs Music / ComfyUI ACE-Step), Ses İşleme (yerel DSP), ElevenLabs Konuşma.
import fs from 'node:fs'
import path from 'node:path'
import type { Artifact, AudioMeta, ParamValue } from '../../shared/types'
import { assetBaseName } from '../../shared/templates'
import { estimateBpm, fade, LOUDNESS_TARGETS, loudness, makeLoop, normalizeLoudness, purposeOf, readWav, seconds as lengthOf, trimSilence, writeWav, type Audio } from '../../shared/audioDsp'
import { castFor, speakerOf } from '../../shared/voices'
import { toWav } from '../integrations/blender'
import { resolveWorkflow } from '../integrations/comfyLibrary'
import { comfyProvenance } from './provenance'
import { withComfyServer } from '../integrations/comfyServers'
import { comfyRun } from '../providers/comfyui'
import { composeMusic, elevenSpeech } from '../providers/elevenlabs'
import { getSecret, getSettings } from '../settings'
import { ensureDir } from '../util'
import type { ExecCtx, ExecResult } from './executors'
import { L } from '../../shared/i18n'

type Params = Record<string, ParamValue>
type Inputs = Record<string, Artifact | undefined>

const str = (v: ParamValue | undefined, d = '') => (v === undefined ? d : String(v))
const num = (v: ParamValue | undefined, d = 0) => (v === undefined || v === '' ? d : Number(v))
const bool = (v: ParamValue | undefined, d = false) => (v === undefined ? d : v === true || v === 'true')

/** Oyun durumu → müzikal tarif eki (Türkçe ya da İngilizce durum adları) */
export function stateModifier(state: string): string {
  const s = state.toLocaleLowerCase('tr')
  if (/keşif|kesif|explor|calm|sakin|huzur|peace|ambient/.test(s)) return 'calm exploration variation: sparse arrangement, soft dynamics, gentle pads, minimal percussion'
  if (/gerilim|tension|stealth|gizli|suspense|tehlike|danger/.test(s)) return 'tension variation: pulsing ostinato, low strings, muted percussion, building suspense, restrained'
  if (/savaş|savas|combat|battle|fight|dövüş|boss|chase|kovala/.test(s)) return 'combat variation: full arrangement, driving percussion, high energy, powerful brass and drums'
  if (/zafer|victory|win|kazan/.test(s)) return 'victory variation: triumphant, bright, major key resolution'
  if (/menü|menu|title|başlık/.test(s)) return 'menu theme variation: memorable motif, welcoming, medium energy'
  return `${state} variation`
}

export function parseStates(text: string): string[] {
  return text
    .split(/[,;\n]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 6)
}

/** Ses biçimini Ayarlar'dan; müzik için PCM önerilir (yerel işleme MP3'ü Blender'la çevirir) */
function musicFormat(): string {
  const f = getSettings().audioFormat
  return f.startsWith('pcm_') ? (f === 'pcm_24000' || f === 'pcm_16000' ? 'pcm_44100' : f) : f
}

async function generateTrack(ctx: ExecCtx, p: Params, text: string, secs: number, seed: number, file: string): Promise<string> {
  if (str(p.provider, 'elevenlabs') === 'comfy') {
    const wf = resolveWorkflow(str(p.workflow, 'builtin:ace_step_music'))
    ctx.log(`Workflow: ${wf.name}`)
    ctx.provenance?.({ ...comfyProvenance(wf), seed })
    const r = await withComfyServer({ choice: str(p.server), workflowServer: wf.serverId, workflowPath: wf.path, log: ctx.log, warn: ctx.warn, signal: ctx.signal }, (srv) =>
      comfyRun({
        url: srv.url,
        token: srv.token,
        apiKey: getSecret('comfy'),
        workflowPath: wf.path,
        values: { prompt: text, seed, seconds: secs },
        outDir: ctx.dir,
        baseName: path.basename(file).replace(/\.[^.]+$/, ''),
        log: ctx.log,
        warn: ctx.warn,
        progress: () => undefined,
        signal: ctx.signal,
        timeoutMin: num(p.timeout, 30)
      })
    )
    const got = r.files.audio[0]
    if (!got)
      throw new Error(
        L(
          'ComfyUI ses döndürmedi (workflow’da Save Audio düğümü var mı?)',
          'ComfyUI returned no audio (does the workflow have a Save Audio node?)',
          'ComfyUI 未返回音频（工作流中是否有 Save Audio 节点？）'
        )
      )
    return got
  }
  const { data, ext } = await composeMusic({ prompt: text, seconds: secs, instrumental: bool(p.instrumental, true), outputFormat: musicFormat() }, ctx.signal)
  const out = file.replace(/\.[^.]+$/, `.${ext}`)
  fs.writeFileSync(out, data)
  ctx.cost({ usd: 0 })
  return out
}

export async function runMusic(ctx: ExecCtx, p: Params, inputs: Inputs): Promise<ExecResult> {
  const pr = inputs.prompt?.kind === 'prompt' ? inputs.prompt.prompt : undefined
  const base = (pr?.prompt || str(p.text)).trim()
  if (!base)
    throw new Error(
      L(
        'Müzik tarifi yok: Prompt Motoru’nu (Oyun Müziği hedefi) bağlayın ya da “Tarif” alanını doldurun',
        'No music description: connect the Prompt Engine (Game Music target) or fill in the “Description” field',
        '没有音乐描述：请连接提示词引擎（游戏音乐目标），或填写“描述”字段'
      )
    )
  const secs = Math.min(300, Math.max(10, num(p.seconds, 0) || pr?.duration_seconds || 60))
  const loop = pr?.loop ?? true
  const states = parseStates(str(p.states))
  const seedP = num(p.seed, -1)
  const seed = seedP >= 0 ? seedP + ctx.feedback.length * 7919 + (ctx.candidate ?? 0) * 104729 : Math.floor(Math.random() * 2 ** 31)
  const prefix = `${ctx.bible.technical.naming.sound}MUS_${assetBaseName(ctx.asset)}`
  const fixes = ctx.feedback.length ? `, ${ctx.feedback[ctx.feedback.length - 1]}` : ''
  if (!states.length) {
    ctx.log(L(`Müzik (${secs} sn${loop ? ', döngü' : ''}): ${base}`, `Music (${secs} s${loop ? ', loop' : ''}): ${base}`, `音乐（${secs} 秒${loop ? '，循环' : ''}）：${base}`))
    const f = await generateTrack(ctx, p, base + fixes, secs, seed, path.join(ctx.dir, `${prefix}.wav`))
    ctx.progress(100)
    ctx.log(L(`Müzik: ${path.basename(f)}`, `Music: ${path.basename(f)}`, `音乐：${path.basename(f)}`))
    return { outputs: { audio: { kind: 'audio', files: [f], target: { seconds: secs, loop }, meta: { purpose: 'music', loop } } } }
  }
  const out: { file: string; label: string }[] = []
  for (const [i, st] of states.entries()) {
    const text = `${base}, ${stateModifier(st)}${fixes}`
    ctx.log(`Durum ${i + 1}/${states.length} — ${st}: ${text}`)
    const f = await generateTrack(ctx, p, text, secs, seed, path.join(ctx.dir, `${prefix}_S${i}.wav`))
    out.push({ file: f, label: st })
    ctx.progress(((i + 1) / states.length) * 100)
  }
  return { outputs: { audio: { kind: 'musicset', states: out, target: { seconds: secs, loop: true }, meta: { purpose: 'music', loop: true } } } }
}

export interface ProcessOptions {
  purpose: NonNullable<AudioMeta['purpose']>
  normalize: boolean
  targetLufs: number
  trim: boolean
  loop: boolean
  bars: number
  crossfadeMs: number
  bpm?: number
  targetSeconds?: number
}

/** Tek ses: kırp → (müzikse BPM) → döngü ya da fade → normalleştir. Saf fonksiyon (test edilir). */
export function processAudio(a: Audio, o: ProcessOptions): { audio: Audio; meta: AudioMeta; notes: string[] } {
  const notes: string[] = []
  let cur = a
  if (o.trim) {
    const before = lengthOf(cur)
    cur = trimSilence(cur)
    const cut = before - lengthOf(cur)
    if (cut > 0.05) notes.push(L(`sessizlik kırpıldı (${cut.toFixed(2)} sn)`, `silence trimmed (${cut.toFixed(2)} s)`, `已裁掉静音（${cut.toFixed(2)} 秒）`))
  }
  let bpm = o.bpm
  let bars = 0
  if (o.purpose === 'music' && !bpm) {
    const e = estimateBpm(cur)
    if (e.bpm && e.confidence > 0.05) {
      bpm = e.bpm
      notes.push(`tempo ${e.bpm} BPM`)
    }
  }
  if (o.loop) {
    const r = makeLoop(cur, { bpm: o.purpose === 'music' ? bpm : undefined, bars: o.bars || undefined, targetSeconds: o.targetSeconds, crossfadeMs: o.crossfadeMs })
    cur = r.audio
    bars = r.bars
    notes.push(`döngü ${r.seconds.toFixed(2)} sn${r.bars ? ` (${r.bars} ölçü)` : ''}, geçiş ${o.crossfadeMs} ms`)
  } else if (o.purpose !== 'music') {
    cur = fade(cur, 3, 25)
  } else {
    cur = fade(cur, 5, 1500)
  }
  let lufs = loudness(cur)
  if (o.normalize && Number.isFinite(lufs)) {
    const n = normalizeLoudness(cur, o.targetLufs)
    cur = n.audio
    notes.push(
      L(
        `yükseklik ${n.before.toFixed(1)} → ${n.after.toFixed(1)} LUFS${n.limited ? ' (tepe sınırı)' : ''}`,
        `loudness ${n.before.toFixed(1)} → ${n.after.toFixed(1)} LUFS${n.limited ? ' (peak limited)' : ''}`,
        `响度 ${n.before.toFixed(1)} → ${n.after.toFixed(1)} LUFS${n.limited ? '（峰值限制）' : ''}`
      )
    )
    lufs = n.after
  }
  return { audio: cur, meta: { purpose: o.purpose, bpm, bars: bars || undefined, lufs: Number.isFinite(lufs) ? Math.round(lufs * 10) / 10 : undefined, loop: o.loop }, notes }
}

export async function runProcess(ctx: ExecCtx, p: Params, inputs: Inputs): Promise<ExecResult> {
  const src = inputs.audio
  if (!src || (src.kind !== 'audio' && src.kind !== 'musicset'))
    throw new Error(L('Ses İşleme: “Ses” girişi bağlı değil ya da ses değil', 'Audio Processing: the “Audio” input is not connected or is not audio', '音频处理：“音频”输入未连接，或输入的不是音频'))
  const pp = str(p.purpose, 'auto')
  const purpose = (pp === 'auto' ? (src.meta?.purpose ?? purposeOf(ctx.asset.kind, ctx.asset.role ?? ctx.asset.name)) : pp) as ProcessOptions['purpose']
  const loopP = str(p.loop, 'auto')
  const loop = loopP === 'yes' ? true : loopP === 'no' ? false : src.kind === 'musicset' || (src.target?.loop ?? (purpose === 'music' || purpose === 'ambience'))
  const trimP = str(p.trim, 'auto')
  const trim = trimP === 'yes' ? true : trimP === 'no' ? false : !loop
  const opts: ProcessOptions = {
    purpose,
    normalize: bool(p.normalize, true),
    targetLufs: num(p.target_lufs, 0) || LOUDNESS_TARGETS[purpose],
    trim,
    loop,
    bars: Math.max(0, Math.round(num(p.bars, 0))),
    crossfadeMs: num(p.crossfade_ms, 0) || (purpose === 'music' ? 150 : 40),
    targetSeconds: purpose === 'music' ? undefined : src.target?.seconds
  }
  const outDir = ensureDir(path.join(ctx.dir, 'processed'))
  const files = src.kind === 'audio' ? src.files : src.states.map((s) => s.file)
  const done: string[] = []
  let meta: AudioMeta = { ...src.meta, purpose }
  for (const [i, f] of files.entries()) {
    const wav = await toWav({ blenderPath: getSettings().blenderPath, input: f, outDir: path.join(ctx.dir, 'wav'), signal: ctx.signal })
    const a = readWav(fs.readFileSync(wav))
    if (!a) throw new Error(L(`WAV okunamadı: ${path.basename(wav)}`, `Could not read WAV: ${path.basename(wav)}`, `无法读取 WAV：${path.basename(wav)}`))
    // Durum döngüleri aynı tempo ve ölçü sayısıyla kesilir (birbirine geçiş için)
    const r = processAudio(a, { ...opts, bpm: src.kind === 'musicset' && i > 0 ? meta.bpm : undefined, bars: src.kind === 'musicset' && i > 0 && meta.bars ? meta.bars : opts.bars })
    const out = path.join(outDir, path.basename(f).replace(/\.[^.]+$/, '') + '.wav')
    fs.writeFileSync(out, writeWav(r.audio))
    done.push(out)
    if (i === 0) meta = { ...meta, ...r.meta }
    ctx.log(
      L(
        `${path.basename(out)}: ${r.notes.join(' · ') || 'değişiklik yok'}`,
        `${path.basename(out)}: ${r.notes.join(' · ') || 'no changes'}`,
        `${path.basename(out)}：${r.notes.join(' · ') || '无变化'}`
      )
    )
    ctx.progress(((i + 1) / files.length) * 100)
  }
  meta = { ...meta, purpose, loop }
  if (src.kind === 'musicset') return { outputs: { audio: { ...src, states: src.states.map((s, i) => ({ ...s, file: done[i] })), meta } } }
  return { outputs: { audio: { ...src, files: done, meta } } }
}

export async function runVoiceEleven(ctx: ExecCtx, p: Params, inputs: Inputs): Promise<ExecResult> {
  const pr = inputs.prompt?.kind === 'prompt' ? inputs.prompt.prompt : undefined
  const text = (pr?.prompt || str(p.text)).trim()
  if (!text)
    throw new Error(
      L(
        'Seslendirilecek metin yok: Prompt Motoru’nu (Ses Satırı hedefi) bağlayın ya da “Metin” alanını doldurun',
        'No text to voice: connect the Prompt Engine (Voice Line target) or fill in the “Text” field',
        '没有可朗读的文本：请连接提示词引擎（Voice Line 目标），或填写“文本”字段'
      )
    )
  const cast = castFor(ctx.bible, ctx.asset, ctx.parent, 'elevenlabs')
  const voiceId = str(p.voice_id).trim() || cast?.voice || ''
  const character = speakerOf(ctx.asset, ctx.parent)
  ctx.log(`ElevenLabs${character ? ` · ${character}` : ''}${cast && !str(p.voice_id).trim() ? ' (ses kadrosu)' : ''}: “${text.slice(0, 80)}${text.length > 80 ? '…' : ''}”`)
  const fmt = getSettings().audioFormat.startsWith('pcm_') ? getSettings().audioFormat : 'pcm_44100'
  const { data, ext } = await elevenSpeech(
    {
      voiceId,
      text,
      modelId: cast?.model || str(p.model_id, 'eleven_multilingual_v2'),
      stability: num(p.stability, 0.5),
      similarity: num(p.similarity, 0.75),
      style: num(p.style, 0.2),
      outputFormat: fmt
    },
    ctx.signal
  )
  const out = path.join(ctx.dir, `${ctx.bible.technical.naming.sound}VO_${assetBaseName(ctx.asset)}.${ext}`)
  fs.writeFileSync(out, data)
  ctx.cost({ chars: text.length })
  ctx.progress(100)
  return { outputs: { audio: { kind: 'audio', files: [out], meta: { purpose: 'voice', text, character: character || undefined } } } }
}
