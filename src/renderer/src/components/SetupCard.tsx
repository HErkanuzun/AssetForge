// SPDX-License-Identifier: AGPL-3.0-only
// İlk açılış kurulum kartı: üretim için gerekenler hazır mı (anahtarlar, Blender, Unreal, ComfyUI, hazır modeller).
// Her adım neyi açtığını söyler; zorunlu olan yalnız bir dil modeli. Tamamlanınca ya da kapatılınca gizlenir.
import { useEffect, useState } from 'react'
import { useNav } from '../App'
import { useStore } from '../store'
import { Tip } from './overlay'

import { L } from '../../../shared/i18n'
interface Step {
  id: string
  title: string
  what: string
  ok: boolean
  optional: boolean
  page: 'settings' | 'library'
}

const KEY = 'af.setup.dismissed'

export default function SetupCard() {
  const { settings } = useStore()
  const nav = useNav()
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(KEY) === '1'
    } catch {
      return false
    }
  })
  const [extra, setExtra] = useState<{ blender: boolean; ue: boolean; comfy: number; pack: number } | null>(null)

  useEffect(() => {
    if (dismissed) return
    let live = true
    Promise.all([
      window.forge.setupStatus().catch(() => ({ blender: false })),
      window.forge.ueStatus().catch(() => ({ remote: [], mcp: false, python: '' })),
      window.forge.comfy.servers().catch(() => []),
      window.forge.comfy.pack.status().catch(() => [])
    ]).then(([s, ue, servers, pack]) => {
      if (!live) return
      setExtra({ blender: s.blender, ue: ue.remote.length > 0 || ue.mcp, comfy: servers.filter((x) => x.online).length, pack: pack.filter((x) => x.ready).length })
    })
    return () => {
      live = false
    }
  }, [dismissed])

  if (dismissed || !settings || !extra) return null
  const llm = settings.hasKeys.anthropic || settings.llmProviders.some((p) => p.kind === 'cli' || (!p.builtin && p.hasKey))
  const steps: Step[] = [
    {
      id: 'llm',
      title: L('Dil modeli', 'Language model'),
      what: L(
        'Prompt motoru, brief sohbeti ve kalite kontrol için. En kolayı: bilgisayardaki Claude Code ya da Codex (anahtarsız, aboneliğinizle); ya da bir API anahtarı',
        'For the prompt engine, brief chat and quality check. Easiest: Claude Code or Codex on this computer (no key, your subscription); or an API key'
      ),
      ok: llm,
      optional: false,
      page: 'settings'
    },
    {
      id: 'blender',
      title: 'Blender',
      what: L('Mesh temizliği, çarpışma, PBR haritaları, ses dönüştürme (ücretsiz, yerel)', 'Mesh cleanup, collision, PBR maps, audio conversion (free, local)'),
      ok: extra.blender,
      optional: false,
      page: 'settings'
    },
    {
      id: 'ue',
      title: L('Unreal Engine bağlantısı', 'Unreal Engine connection'),
      what: L(
        'Asset’leri materyal, LOD, çarpışma ve ses ayarlarıyla projeye aktarmak için (Python Remote Execution açık)',
        'To import assets into the project with material, LOD, collision and sound settings (Python Remote Execution on)'
      ),
      ok: extra.ue,
      optional: true,
      page: 'settings'
    },
    {
      id: 'meshy',
      title: L('3D: Meshy anahtarı ya da yerel ComfyUI', '3D: Meshy key or local ComfyUI'),
      what: L('Bulut (Meshy) ya da kendi GPU’nda ücretsiz (TRELLIS.2, Hunyuan3D)', 'Cloud (Meshy) or free on your own GPU (TRELLIS.2, Hunyuan3D)'),
      ok: settings.hasKeys.meshy || extra.pack > 0,
      optional: true,
      page: 'settings'
    },
    {
      id: 'audio',
      title: L('Ses: ElevenLabs anahtarı ya da yerel ComfyUI', 'Audio: ElevenLabs key or local ComfyUI'),
      what: L('Efekt, müzik ve konuşma; yerelde ACE-Step ve Stable Audio ücretsiz', 'Effects, music and speech; ACE-Step and Stable Audio are free locally'),
      ok: settings.hasKeys.elevenlabs || extra.pack > 0,
      optional: true,
      page: 'settings'
    },
    {
      id: 'comfy',
      title: L('ComfyUI sunucusu', 'ComfyUI server'),
      what: L(
        'Yerel görsel, doku, 3D ve ses üretimi; hazır workflow paketinin modelleri Ayarlar’dan tek tıkla iner',
        'Local image, texture, 3D and audio generation; the bundled workflow pack’s models download in one click from Settings'
      ),
      ok: extra.comfy > 0,
      optional: true,
      page: 'settings'
    }
  ]
  const done = steps.filter((s) => s.ok).length
  if (done === steps.length) return null
  const dismiss = () => {
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      // tarayıcı depolaması kapalıysa yalnız bu oturumda gizlenir
    }
    setDismissed(true)
  }
  return (
    <section className="setup-card">
      <div className="row between setup-top">
        <div className="setup-title">
          <b>{L('Kurulum', 'Setup')}</b>
          <span className="setup-count">
            {done}/{steps.length}
          </span>
          <Tip text={L('Zorunlu olan yalnız dil modeli ve Blender; diğerleri isteğe bağlı.', 'Only the language model and Blender are required; the rest are optional.')} />
        </div>
        <div className="setup-bar" aria-hidden>
          <span style={{ width: `${(done / steps.length) * 100}%` }} />
        </div>
        <button className="btn ghost small" onClick={dismiss}>
          {L('Gizle', 'Hide')}
        </button>
      </div>
      <div className="setup-steps">
        {steps.map((s) => (
          <Tip key={s.id} text={s.what} className="setup-tip">
            <button className={`setup-step ${s.ok ? 'ok' : s.optional ? 'opt' : 'need'}`} onClick={() => nav.go(s.page)}>
              <span className="setup-mark">{s.ok ? '✓' : s.optional ? '○' : '!'}</span>
              <b>{s.title}</b>
              {!s.ok && <span className="setup-tag">{s.optional ? L('isteğe bağlı', 'optional') : L('gerekli', 'required')}</span>}
            </button>
          </Tip>
        ))}
      </div>
    </section>
  )
}
