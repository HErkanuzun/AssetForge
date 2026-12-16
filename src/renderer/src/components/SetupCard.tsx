// SPDX-License-Identifier: AGPL-3.0-only
// İlk açılış kurulum kartı: üretim için gerekenler hazır mı (anahtarlar, Blender, Unreal, ComfyUI, hazır modeller).
// Her adım neyi açtığını söyler; zorunlu olan yalnız bir dil modeli. Tamamlanınca ya da kapatılınca gizlenir.
import { useEffect, useState } from 'react'
import { useNav } from '../App'
import { useStore } from '../store'
import { Tip } from './overlay'
import { llmReady } from '../../../shared/llmReady'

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
  const llm = llmReady(settings)
  const steps: Step[] = [
    {
      id: 'llm',
      title: L('Dil modeli', 'Language model', '语言模型'),
      what: L(
        'Prompt motoru, brief sohbeti ve kalite kontrol için. En kolayı: bilgisayardaki Claude Code ya da Codex (anahtarsız, aboneliğinizle); ya da bir API anahtarı',
        'For the prompt engine, brief chat and quality check. Easiest: Claude Code or Codex on this computer (no key, your subscription); or an API key',
        '用于提示词引擎、需求简报对话和质量检查。最简单的方式：使用本机上的 Claude Code 或 Codex（无需密钥，使用你的订阅），或填写 API 密钥'
      ),
      ok: llm,
      optional: false,
      page: 'settings'
    },
    {
      id: 'blender',
      title: 'Blender',
      what: L(
        'Mesh temizliği, çarpışma, PBR haritaları, ses dönüştürme (ücretsiz, yerel)',
        'Mesh cleanup, collision, PBR maps, audio conversion (free, local)',
        '网格体清理、碰撞、PBR 贴图、音频转换（免费、本地）'
      ),
      ok: extra.blender,
      optional: false,
      page: 'settings'
    },
    {
      id: 'ue',
      title: L('Unreal Engine bağlantısı', 'Unreal Engine connection', 'Unreal Engine 连接'),
      what: L(
        'Asset’leri materyal, LOD, çarpışma ve ses ayarlarıyla projeye aktarmak için (Python Remote Execution açık)',
        'To import assets into the project with material, LOD, collision and sound settings (Python Remote Execution on)',
        '用于将资产连同材质、LOD、碰撞和声音设置导入项目（需开启 Python Remote Execution）。'
      ),
      ok: extra.ue,
      optional: true,
      page: 'settings'
    },
    {
      id: 'meshy',
      title: L('3D: Meshy anahtarı ya da yerel ComfyUI', '3D: Meshy key or local ComfyUI', '3D：Meshy 密钥或本地 ComfyUI'),
      what: L(
        'Bulut (Meshy) ya da kendi GPU’nda ücretsiz (TRELLIS.2, Hunyuan3D)',
        'Cloud (Meshy) or free on your own GPU (TRELLIS.2, Hunyuan3D)',
        '云端（Meshy）或使用自己的 GPU 免费生成（TRELLIS.2、Hunyuan3D）'
      ),
      ok: settings.hasKeys.meshy || extra.pack > 0,
      optional: true,
      page: 'settings'
    },
    {
      id: 'audio',
      title: L('Ses: ElevenLabs anahtarı ya da yerel ComfyUI', 'Audio: ElevenLabs key or local ComfyUI', '音频：ElevenLabs 密钥或本地 ComfyUI'),
      what: L(
        'Efekt, müzik ve konuşma; yerelde ACE-Step ve Stable Audio ücretsiz',
        'Effects, music and speech; ACE-Step and Stable Audio are free locally',
        '音效、音乐和语音；ACE-Step 与 Stable Audio 可在本地免费使用'
      ),
      ok: settings.hasKeys.elevenlabs || extra.pack > 0,
      optional: true,
      page: 'settings'
    },
    {
      id: 'comfy',
      title: L('ComfyUI sunucusu', 'ComfyUI server', 'ComfyUI 服务器'),
      what: L(
        'Yerel görsel, doku, 3D ve ses üretimi; hazır workflow paketinin modelleri Ayarlar’dan tek tıkla iner',
        'Local image, texture, 3D and audio generation; the bundled workflow pack’s models download in one click from Settings',
        '本地图像、纹理、3D 和音频生成；内置工作流包中的模型可在设置中一键下载'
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
          <b>{L('Kurulum', 'Setup', '初始设置')}</b>
          <span className="setup-count">
            {done}/{steps.length}
          </span>
          <Tip
            text={L(
              'Zorunlu olan yalnız dil modeli ve Blender; diğerleri isteğe bağlı.',
              'Only the language model and Blender are required; the rest are optional.',
              '仅语言模型和 Blender 为必需项，其余为可选。'
            )}
          />
        </div>
        <div className="setup-bar" aria-hidden>
          <span style={{ width: `${(done / steps.length) * 100}%` }} />
        </div>
        <button className="btn ghost small" onClick={dismiss}>
          {L('Gizle', 'Hide', '隐藏')}
        </button>
      </div>
      <div className="setup-steps">
        {steps.map((s) => (
          <Tip key={s.id} text={s.what} className="setup-tip">
            <button className={`setup-step ${s.ok ? 'ok' : s.optional ? 'opt' : 'need'}`} onClick={() => nav.go(s.page)}>
              <span className="setup-mark">{s.ok ? '✓' : s.optional ? '○' : '!'}</span>
              <b>{s.title}</b>
              {!s.ok && <span className="setup-tag">{s.optional ? L('isteğe bağlı', 'optional', '可选') : L('gerekli', 'required', '必需')}</span>}
            </button>
          </Tip>
        ))}
      </div>
    </section>
  )
}
