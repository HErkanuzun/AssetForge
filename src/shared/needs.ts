// SPDX-License-Identifier: AGPL-3.0-only
// Gereksinimler: bir hattın ya da stüdyonun çalışması için bu bilgisayarda kurulu / bağlı olması gerekenler.
// Amaç: iş kuyruğa girip yarıda "anahtar yok", "Blender bulunamadı", "servis çalışmıyor" diye düşmeden ÖNCE
// neyin eksik olduğunu söylemek ve tek tıkla düzeltecek yere götürmek. Durumu ana süreç hesaplar (main/needs.ts);
// burası adlar, ne işe yaradıkları ve nereden düzeltileceği.
import { L } from './i18n'
import type { AiEngine } from './aiFill'
import type { ConnectService } from './types'

export type NeedId = 'llm' | 'meshy' | 'elevenlabs' | 'openai' | 'comfyui' | 'blender' | 'unreal' | 'kimodo' | 'huggingface'

export const NEED_IDS: NeedId[] = ['llm', 'meshy', 'elevenlabs', 'openai', 'comfyui', 'blender', 'kimodo', 'huggingface', 'unreal']

/** Düzeltme: Hızlı bağlantı kartı, Ayarlar bölümü ya da Kimodo kurulumu */
export type NeedFix = { kind: 'connect'; service: ConnectService } | { kind: 'settings'; section: 'connect' | 'tools' | 'unreal' | 'anim' } | { kind: 'kimodo' }

export interface NeedInfo {
  id: NeedId
  title: string
  /** Neyi açar: "3D model, doku ve rig" */
  what: string
  fix: NeedFix
  fixLabel: string
  /** false: eksikken iş yine çalışır, yalnızca bir adım atlanır (Unreal: dosyalar export klasörüne yazılır) */
  required: boolean
}

export function needInfo(id: NeedId): NeedInfo {
  const connect = L('Bağla', 'Connect')
  switch (id) {
    case 'llm':
      return {
        id,
        title: L('Dil modeli', 'Language model'),
        what: L('Prompt yazımı ve kalite kontrolü', 'Prompt writing and quality checks'),
        fix: { kind: 'settings', section: 'connect' },
        fixLabel: connect,
        required: true
      }
    case 'meshy':
      return {
        id,
        title: 'Meshy',
        what: L('3D model, doku, rig ve görsel', '3D models, textures, rigs and images'),
        fix: { kind: 'connect', service: 'meshy' },
        fixLabel: connect,
        required: true
      }
    case 'elevenlabs':
      return {
        id,
        title: 'ElevenLabs',
        what: L('Ses efekti, müzik ve seslendirme', 'Sound effects, music and voice'),
        fix: { kind: 'connect', service: 'elevenlabs' },
        fixLabel: connect,
        required: true
      }
    case 'openai':
      return {
        id,
        title: L('OpenAI (görsel / ses)', 'OpenAI (image / voice)'),
        what: L('OpenAI görsel ve seslendirme düğümleri', 'OpenAI image and voice nodes'),
        fix: { kind: 'connect', service: 'openai' },
        fixLabel: connect,
        required: true
      }
    case 'comfyui':
      return {
        id,
        title: 'ComfyUI',
        what: L('Yerel görsel, doku ve müzik iş akışları', 'Local image, texture and music workflows'),
        fix: { kind: 'settings', section: 'tools' },
        fixLabel: L('Kur / ekle', 'Install / add'),
        required: true
      }
    case 'blender':
      return {
        id,
        title: 'Blender',
        what: L('Model temizliği, PBR doku, montaj ve animasyonun FBX’e çevrilmesi', 'Model cleanup, PBR textures, assembly and converting animation to FBX'),
        fix: { kind: 'settings', section: 'tools' },
        fixLabel: L('Blender’ı göster', 'Set Blender'),
        required: true
      }
    case 'unreal':
      return {
        id,
        title: 'Unreal Engine',
        what: L('Asset’lerin Unreal’a otomatik aktarılması', 'Importing assets into Unreal automatically'),
        fix: { kind: 'settings', section: 'unreal' },
        fixLabel: L('Projeyi seç', 'Pick the project'),
        required: false
      }
    case 'kimodo':
      return {
        id,
        title: 'NVIDIA Kimodo',
        what: L('Metinden karakter animasyonu (kendi ekran kartında)', 'Character animation from text (on your graphics card)'),
        fix: { kind: 'kimodo' },
        fixLabel: L('Kimodo’yu kur', 'Install Kimodo'),
        required: true
      }
    case 'huggingface':
      return {
        id,
        title: 'Hugging Face',
        what: L('Kimodo’nun metin kodlayıcısı (Llama-3)', 'Kimodo’s text encoder (Llama-3)'),
        fix: { kind: 'connect', service: 'huggingface' },
        fixLabel: connect,
        required: true
      }
  }
}

export interface NeedState {
  id: NeedId
  ok: boolean
  /** Neden hazır değil (ör. Kimodo'nun eksik adımları) */
  why?: string
}

export interface EngineState {
  ok: boolean
  why?: string
}

export interface NeedsReport {
  needs: Record<NeedId, NeedState>
  /** Yapay zekâ yardımcılarındaki motor seçimi (Claude Code, Codex, Ayarlar'daki model) */
  engines: Record<AiEngine, EngineState>
}

/** Bir hattı başlatmadan önce sorulur: ya hatlar ya da asset'ler (hattı asset'in kendisinden seçilir) */
export interface NeedsQuery {
  pipelineIds?: string[]
  assetIds?: string[]
  /** assetIds ile: hepsi bu hatla */
  pipelineId?: string
}

/** Kayıtlı motor hazır değilse hazır olan ilk motor (sıra: Claude Code, Codex, API); hiçbiri hazır değilse kendisi */
export function usableEngine(saved: AiEngine, engines: Record<AiEngine, EngineState> | null | undefined, order: AiEngine[] = ['claude-code', 'codex', 'api']): AiEngine {
  if (!engines || engines[saved]?.ok) return saved
  return order.find((e) => engines[e]?.ok) ?? saved
}
