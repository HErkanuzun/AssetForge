// SPDX-License-Identifier: AGPL-3.0-only
// ElevenLabs ses efekti API'si (https://elevenlabs.io/docs/api-reference/text-to-sound-effects/convert)
import { getSecret } from '../settings'
import { pcmToWav, sleep } from '../util'
import { L } from '../../shared/i18n'

export interface SfxRequest {
  text: string
  durationSeconds?: number
  loop: boolean
  promptInfluence: number
  modelId: string
  outputFormat: string
}

export async function soundEffect(req: SfxRequest, signal?: AbortSignal): Promise<{ data: Buffer; ext: 'wav' | 'mp3' | 'opus' }> {
  const key = getSecret('elevenlabs')
  if (!key) throw new Error(L('ElevenLabs API anahtarı yok (Ayarlar)', 'No ElevenLabs API key (Settings)', '没有 ElevenLabs API 密钥（设置）'))
  const body: Record<string, unknown> = {
    text: req.text,
    loop: req.loop,
    prompt_influence: Math.min(1, Math.max(0, req.promptInfluence)),
    model_id: req.modelId
  }
  if (req.durationSeconds && req.durationSeconds > 0) body.duration_seconds = Math.min(30, Math.max(0.5, req.durationSeconds))

  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`https://api.elevenlabs.io/v1/sound-generation?output_format=${encodeURIComponent(req.outputFormat)}`, {
      method: 'POST',
      signal,
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    if (res.ok) {
      const data = Buffer.from(await res.arrayBuffer())
      if (req.outputFormat.startsWith('pcm_')) {
        const rate = Number(req.outputFormat.split('_')[1]) || 24000
        return { data: pcmToWav(data, rate), ext: 'wav' }
      }
      if (req.outputFormat.startsWith('wav_')) return { data, ext: 'wav' }
      if (req.outputFormat.startsWith('opus_')) return { data, ext: 'opus' }
      return { data, ext: 'mp3' }
    }
    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      await sleep(3000 * 2 ** attempt, signal)
      continue
    }
    const detail = await res.text().catch(() => '')
    const hint =
      res.status === 401
        ? L('ElevenLabs API anahtarı geçersiz (Ayarlar → Hesaplar ve API)', 'The ElevenLabs API key is invalid (Settings → Accounts and API)', 'ElevenLabs API 密钥无效（设置 → 账号与 API）。')
        : res.status === 403
          ? L(
              'Bu çıktı biçimi planınızda olmayabilir (Ayarlar → Genel ve proje → ses biçimi)',
              'This output format may not be in your plan (Settings → General and project → audio format)',
              '当前套餐可能不支持此输出格式（设置 → 常规与项目 → 音频输出格式）。'
            )
          : L('ElevenLabs hatası', 'ElevenLabs error', 'ElevenLabs 错误')
    throw new Error(`${hint} (${res.status}) ${detail.slice(0, 300)}`)
  }
}

/** İstek → ses; 429/5xx'te üstel bekleme. pcm_* biçimi WAV'a sarılır. */
async function elevenAudio(url: string, body: Record<string, unknown>, outputFormat: string, what: string, signal?: AbortSignal): Promise<{ data: Buffer; ext: 'wav' | 'mp3' | 'opus' }> {
  const key = getSecret('elevenlabs')
  if (!key) throw new Error(L('ElevenLabs API anahtarı yok (Ayarlar)', 'No ElevenLabs API key (Settings)', '没有 ElevenLabs API 密钥（设置）'))
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}output_format=${encodeURIComponent(outputFormat)}`, {
      method: 'POST',
      signal,
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    if (res.ok) {
      const data = Buffer.from(await res.arrayBuffer())
      if (outputFormat.startsWith('pcm_')) return { data: pcmToWav(data, Number(outputFormat.split('_')[1]) || 44100), ext: 'wav' }
      if (outputFormat.startsWith('wav_')) return { data, ext: 'wav' }
      if (outputFormat.startsWith('opus_')) return { data, ext: 'opus' }
      return { data, ext: 'mp3' }
    }
    if ((res.status === 429 || res.status >= 500) && attempt < 3) {
      await sleep(4000 * 2 ** attempt, signal)
      continue
    }
    const detail = await res.text().catch(() => '')
    const hint =
      res.status === 401
        ? L('API anahtarı geçersiz', 'Invalid API key', '无效的 API 密钥')
        : res.status === 403
          ? L(`${what}: bu özellik ya da çıktı biçimi planınızda yok olabilir`, `${what}: this feature or output format may not be in your plan`, `${what}：当前套餐可能不支持此功能或输出格式`)
          : res.status === 422
            ? `${what}: istek reddedildi`
            : L(`${what}: ElevenLabs hatası`, `${what}: ElevenLabs error`, `${what}：ElevenLabs 错误`)
    throw new Error(`${hint} (${res.status}) ${detail.slice(0, 300)}`)
  }
}

export interface MusicRequest {
  prompt: string
  seconds: number
  instrumental: boolean
  outputFormat: string
  modelId?: string
}

/** ElevenLabs Music (https://elevenlabs.io/docs/api-reference/music/compose): metinden müzik, 10 sn – 5 dk */
export function composeMusic(req: MusicRequest, signal?: AbortSignal): Promise<{ data: Buffer; ext: 'wav' | 'mp3' | 'opus' }> {
  const ms = Math.round(Math.min(300, Math.max(10, req.seconds || 60)) * 1000)
  return elevenAudio(
    'https://api.elevenlabs.io/v1/music',
    { prompt: req.prompt, music_length_ms: ms, model_id: req.modelId || 'music_v1', force_instrumental: req.instrumental },
    req.outputFormat,
    'ElevenLabs Music',
    signal
  )
}

export interface SpeechRequest {
  voiceId: string
  text: string
  modelId: string
  stability: number
  similarity: number
  style: number
  outputFormat: string
}

/** ElevenLabs metinden konuşma (çok dilli modeller Türkçe de okur) */
export function elevenSpeech(req: SpeechRequest, signal?: AbortSignal): Promise<{ data: Buffer; ext: 'wav' | 'mp3' | 'opus' }> {
  if (!req.voiceId)
    throw new Error(
      L(
        'ElevenLabs ses kimliği (voice ID) boş: düğümde girin ya da Proje Kitabı → Ses kadrosunda karaktere atayın',
        'The ElevenLabs voice ID is empty: enter it on the node or assign one to the character in Project Bible → Voice cast',
        'ElevenLabs 语音 ID 为空：请在节点上填写，或在项目设定集 → 配音阵容中为角色指定'
      )
    )
  return elevenAudio(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(req.voiceId)}`,
    {
      text: req.text,
      model_id: req.modelId || 'eleven_multilingual_v2',
      voice_settings: { stability: clamp01(req.stability), similarity_boost: clamp01(req.similarity), style: clamp01(req.style) }
    },
    req.outputFormat,
    L('ElevenLabs konuşma', 'ElevenLabs speech', 'ElevenLabs 语音'),
    signal
  )
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0.5))
