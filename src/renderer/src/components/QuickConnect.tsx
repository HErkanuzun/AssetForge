// SPDX-License-Identifier: AGPL-3.0-only
// Ayarlar → Hızlı bağlantı: tek tıkla servisin giriş/anahtar sayfasını açar, anahtar kendiliğinden kaydedilir
import { CardHead } from './overlay'
import { useEffect, useState } from 'react'
import type { ConnectEvent, ConnectService } from '../../../shared/types'
import { useStore } from '../store'

import { L } from '../../../shared/i18n'
interface Tile {
  id: ConnectService
  name: string
  what: string
  steps: string
  extra?: { label: string; url: string }
}

const TILES: Tile[] = [
  {
    id: 'anthropic',
    name: 'Claude',
    what: L('Prompt motoru, brief sohbeti, kalite kontrol', 'Prompt engine, brief chat, quality check'),
    steps: L('Giriş yap → “Create Key” → Kopyala', 'Sign in → “Create Key” → Copy')
  },
  { id: 'meshy', name: 'Meshy', what: L('3D model, doku, rig', '3D models, textures, rigging'), steps: L('Giriş yap → “Create API Key” → Kopyala', 'Sign in → “Create API Key” → Copy') },
  {
    id: 'elevenlabs',
    name: 'ElevenLabs',
    what: L('Ses efektleri, motor sesi', 'Sound effects, engine sounds'),
    steps: L('Giriş yap → “Create API key” → Kopyala', 'Sign in → “Create API key” → Copy')
  },
  {
    id: 'huggingface',
    name: 'Hugging Face',
    what: L('Kimodo animasyon (Llama-3 lisansı gerekir)', 'Kimodo animation (requires the Llama-3 license)'),
    steps: L('Giriş yap → “Create token” → Kopyala', 'Sign in → “Create token” → Copy'),
    extra: { label: L('Llama-3 lisansını kabul et ↗', 'Accept the Llama-3 license ↗'), url: 'https://huggingface.co/meta-llama/Meta-Llama-3-8B-Instruct' }
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    what: L('Yüzlerce model tek hesapla (isteğe bağlı)', 'Hundreds of models with one account (optional)'),
    steps: L('Giriş yap → “Authorize” — anahtar gerekmez', 'Sign in → “Authorize” — no key needed')
  }
]

/** Rozet için kısa ad: "Claude Code (bu bilgisayar)" → "Claude Code" (tam adı rozetin ipucunda) */
const shortName = (name: string): string => name.replace(/\s*\([^)]*\)\s*$/, '')

export default function QuickConnect() {
  const { settings, setSettings, toast } = useStore()
  const s = settings!
  const [ev, setEv] = useState<ConnectEvent | null>(null)

  useEffect(
    () =>
      window.forge.connect.onEvent(async (e) => {
        setEv(e)
        if (e.phase === 'done') {
          setSettings(await window.forge.settings.get())
          toast(e.message, 'ok')
        }
      }),
    [setSettings, toast]
  )

  // Claude anahtarı yokken görevler bu bilgisayardaki CLI'da çalışıyor olabilir: kart bunu söyler
  const cliInUse = s.llmProviders.find((p) => p.kind === 'cli' && Object.values(s.llmRoles).includes(p.id))
  const connected = (id: ConnectService) => (id === 'openrouter' ? s.llmProviders.some((p) => p.baseUrl.includes('openrouter.ai') && p.hasKey) : s.hasKeys[id])

  const start = async (id: ConnectService) => {
    setEv({ service: id, phase: 'waiting', message: L('Tarayıcı açılıyor…', 'Opening the browser…') })
    try {
      await window.forge.connect.start(id)
    } catch (e) {
      setEv({ service: id, phase: 'error', message: (e as Error).message })
    }
  }

  const busy = ev && (ev.phase === 'waiting' || ev.phase === 'checking' || ev.pending) ? ev.service : null

  return (
    <section className="card">
      <CardHead
        title={L('Hızlı bağlantı', 'Quick connect')}
        desc={L(
          '“Bağlan”a basın: servisin sayfası tarayıcıda açılır. Giriş yapıp anahtarı kopyalamanız yeterli (sayfadaki Kopyala düğmesi de Ctrl+C de olur) — AssetForge panodan yakalar, doğrular ve şifreli kaydeder. Yakalanmazsa “Panodakini dene”ye basın ya da aşağıdaki alanlara elle yapıştırın.',
          'Press “Connect”: the service’s page opens in the browser. Sign in and copy the key (the page’s Copy button or Ctrl+C both work) — AssetForge picks it up from the clipboard, checks it and saves it encrypted. If it is not picked up, press “Try clipboard” or paste it into the fields below.'
        )}
      />
      <div className="qc-grid">
        {TILES.map((t) => {
          const on = connected(t.id)
          const mine = ev?.service === t.id ? ev : null
          const active = busy === t.id
          return (
            <div key={t.id} className={`qc-tile ${on ? 'on' : ''} ${active ? 'active' : ''}`}>
              {/* Başlık satırı sarar, rozet kartın içinde kalır (uzun sağlayıcı adı rozeti kartın dışına taşırıyordu) */}
              <div className="qc-head">
                <b>{t.name}</b>
                <span
                  className={`chip ${on || (t.id === 'anthropic' && cliInUse) ? 'ok' : ''}`}
                  title={t.id === 'anthropic' && !on && cliInUse ? L(`${cliInUse.name} kullanılıyor`, `Using ${cliInUse.name}`) : undefined}
                >
                  {on
                    ? L('✓ bağlı', '✓ connected')
                    : t.id === 'anthropic' && cliInUse
                      ? L(`✓ ${shortName(cliInUse.name)} ile`, `✓ via ${shortName(cliInUse.name)}`)
                      : L('bağlı değil', 'not connected')}
                </span>
              </div>
              <div className="muted small">{t.what}</div>
              <div className="dim small">{t.steps}</div>
              {mine && mine.phase !== 'done' && mine.phase !== 'canceled' && (
                <div className={`qc-status small ${mine.phase === 'error' ? 'err' : ''}`}>
                  {active && <span className="spinner" />} {mine.message}
                </div>
              )}
              <div className="row" style={{ marginTop: 'auto' }}>
                {active ? (
                  <>
                    <button
                      className="btn"
                      disabled={mine?.phase === 'checking'}
                      title={L('Anahtarı kopyaladınız ama yakalanmadıysa panodaki metni şimdi doğrular', 'If you copied the key but it was not picked up, checks the clipboard text now')}
                      onClick={() => window.forge.connect.tryClipboard()}
                    >
                      {L('Panodakini dene', 'Try clipboard')}
                    </button>
                    <button className="btn ghost" onClick={() => window.forge.connect.cancel()}>
                      {L('İptal', 'Cancel')}
                    </button>
                  </>
                ) : (
                  <button className={`btn ${on ? '' : 'primary'}`} disabled={!!busy} onClick={() => start(t.id)}>
                    {on ? L('Yeniden bağla', 'Reconnect') : t.id === 'openrouter' ? L('Giriş yap ve bağlan', 'Sign in and connect') : L('Bağlan', 'Connect')}
                  </button>
                )}
              </div>
              {/* ek bağlantı (ör. Llama-3 lisansı) düğmenin altında; satır her kartta ayrılır ki düğmeler hizalı kalsın */}
              <div className="qc-extra small">
                {t.extra && (
                  <a href={t.extra.url} target="_blank" rel="noreferrer">
                    {t.extra.label}
                  </a>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
