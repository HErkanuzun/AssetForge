// SPDX-License-Identifier: AGPL-3.0-only
// İlk açılış kurulum kartı: üretim için gerekenler hazır mı (anahtarlar, Blender, Unreal, ComfyUI, hazır modeller).
// Her adım neyi açtığını söyler; zorunlu olan yalnız bir dil modeli. Tamamlanınca ya da kapatılınca gizlenir.
import { useEffect, useState } from 'react'
import { useNav } from '../App'
import { useStore } from '../store'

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
  const llm = settings.hasKeys.anthropic || settings.llmProviders.some((p) => p.hasKey)
  const steps: Step[] = [
    {
      id: 'llm',
      title: 'Dil modeli anahtarı',
      what: 'Prompt motoru, brief sohbeti ve görsel kalite kontrol için (Claude ya da OpenAI uyumlu bir sağlayıcı)',
      ok: llm,
      optional: false,
      page: 'settings'
    },
    { id: 'blender', title: 'Blender', what: 'Mesh temizliği, çarpışma, PBR haritaları, ses dönüştürme (ücretsiz, yerel)', ok: extra.blender, optional: false, page: 'settings' },
    {
      id: 'ue',
      title: 'Unreal Engine bağlantısı',
      what: 'Asset’leri materyal, LOD, çarpışma ve ses ayarlarıyla projeye aktarmak için (Python Remote Execution açık)',
      ok: extra.ue,
      optional: true,
      page: 'settings'
    },
    {
      id: 'meshy',
      title: '3D: Meshy anahtarı ya da yerel ComfyUI',
      what: 'Bulut (Meshy) ya da kendi GPU’nda ücretsiz (TRELLIS.2, Hunyuan3D)',
      ok: settings.hasKeys.meshy || extra.pack > 0,
      optional: true,
      page: 'settings'
    },
    {
      id: 'audio',
      title: 'Ses: ElevenLabs anahtarı ya da yerel ComfyUI',
      what: 'Efekt, müzik ve konuşma; yerelde ACE-Step ve Stable Audio ücretsiz',
      ok: settings.hasKeys.elevenlabs || extra.pack > 0,
      optional: true,
      page: 'settings'
    },
    {
      id: 'comfy',
      title: 'ComfyUI sunucusu',
      what: 'Yerel görsel, doku, 3D ve ses üretimi; hazır workflow paketinin modelleri Ayarlar’dan tek tıkla iner',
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
      <div className="row between">
        <div>
          <b>Kurulum</b>{' '}
          <span className="muted small">
            {done}/{steps.length} hazır · zorunlu olan yalnız dil modeli ve Blender
          </span>
        </div>
        <button className="btn ghost small" onClick={dismiss}>
          Gizle
        </button>
      </div>
      <div className="setup-steps">
        {steps.map((s) => (
          <button key={s.id} className={`setup-step ${s.ok ? 'ok' : ''}`} onClick={() => nav.go(s.page)} title={s.what}>
            <span className="setup-mark">{s.ok ? '✓' : s.optional ? '○' : '!'}</span>
            <span>
              <b>{s.title}</b>
              <span className="muted small">{s.what}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
