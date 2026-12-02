// SPDX-License-Identifier: AGPL-3.0-only
// Ayarlar → Hakkında: uygulama güncellemesi (denetle, indir, yeniden başlat ve kur)
import { CardHead } from './overlay'
import { useEffect, useState } from 'react'
import type { UpdateState } from '../../../shared/types'
import { L, locale } from '../../../shared/i18n'
import { useStore } from '../store'
import { AsyncButton, Toggle } from './ui'

/** Güncelleme durumu (yalnızca masaüstünde; web'den bağlananlarda null) */
export function useUpdate(): UpdateState | null {
  const [st, setSt] = useState<UpdateState | null>(null)
  useEffect(() => {
    if (window.forge.isWeb) return
    let live = true
    window.forge.update
      .state()
      .then((s) => live && setSt(s))
      .catch(() => undefined)
    const off = window.forge.update.onState((s) => setSt(s))
    return () => {
      live = false
      off()
    }
  }, [])
  return st
}

export const updatePending = (s: UpdateState | null): boolean => !!s && (s.status === 'available' || s.status === 'downloading' || s.status === 'ready')

function statusLine(s: UpdateState): string {
  const when = s.checkedAt ? new Date(s.checkedAt).toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' }) : ''
  switch (s.status) {
    case 'checking':
      return L('Denetleniyor…', 'Checking…')
    case 'none':
      return L(`Güncel (son denetim ${when})`, `Up to date (last checked ${when})`)
    case 'available':
      return L(`Yeni sürüm var: v${s.version}`, `New version available: v${s.version}`)
    case 'downloading':
      return L(`v${s.version} indiriliyor… %${s.percent ?? 0}`, `Downloading v${s.version}… ${s.percent ?? 0}%`)
    case 'ready':
      return L(`v${s.version} indirildi ve doğrulandı`, `v${s.version} downloaded and verified`)
    case 'error':
      return L(`Denetlenemedi: ${s.error}`, `Could not check: ${s.error}`)
    default:
      return L('Henüz denetlenmedi', 'Not checked yet')
  }
}

export default function UpdateCard() {
  const { settings, setSettings, toast } = useStore()
  const st = useUpdate()
  if (!st || !settings) return null
  const fail = (e: unknown) => toast((e as Error).message, 'error')

  if (st.mode === 'dev') {
    return (
      <section className="card">
        <h2>{L('Güncellemeler', 'Updates')}</h2>
        <p className="muted small" style={{ margin: 0 }}>
          {L('Geliştirme sürümünde güncelleme denetlenmez.', 'Updates are not checked in a development build.')}
        </p>
      </section>
    )
  }

  return (
    <section className="card">
      <CardHead
        title={L('Güncellemeler', 'Updates')}
        desc={
          <>
            {st.mode === 'portable'
              ? L(
                  'Taşınabilir sürüm kendini güncelleyemez: yeni sürüm çıkınca haber verir, indirmeyi sürüm sayfasından yaparsın. Ayarların ve projelerin yeni sürümde de kalır.',
                  'The portable version cannot update itself: it tells you when a new version is out and you download it from the release page. Your settings and projects carry over.'
                )
              : L(
                  'Yeni sürüm GitHub Releases’ten indirilir ve kurulmadan önce SHA-512 ile doğrulanır (imzalı sürümlerde yayıncı imzası da). Kurulum iş yokken yapılır; ayarlar, anahtarlar ve projeler korunur.',
                  'New versions are downloaded from GitHub Releases and verified with SHA-512 before installing (signed releases also check the publisher signature). Installing waits until no job is running; settings, keys and projects are kept.'
                )}
          </>
        }
      />
      <div className="row" style={{ alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <span className="small" style={{ flex: '1 1 260px', color: st.status === 'error' ? 'var(--err)' : undefined }}>
          {statusLine(st)}
        </span>
        {(st.status === 'idle' || st.status === 'none' || st.status === 'error' || st.status === 'checking') && (
          <AsyncButton className="ghost" disabled={st.status === 'checking'} onClick={() => window.forge.update.check().catch(fail)}>
            {L('Şimdi denetle', 'Check now')}
          </AsyncButton>
        )}
        {st.status === 'available' && st.mode === 'installed' && <AsyncButton onClick={() => window.forge.update.download().catch(fail)}>{L('İndir', 'Download')}</AsyncButton>}
        {st.status === 'available' && st.pageUrl && (
          <a className={`btn ${st.mode === 'portable' ? '' : 'ghost'}`} href={st.pageUrl} target="_blank" rel="noreferrer">
            {L('Sürüm sayfası', 'Release page')}
          </a>
        )}
        {st.status === 'ready' && <AsyncButton onClick={() => window.forge.update.install().catch(fail)}>{L('Yeniden başlat ve kur', 'Restart and install')}</AsyncButton>}
      </div>
      {st.status === 'downloading' && (
        <div className="progress" style={{ marginTop: 10 }}>
          <div style={{ width: `${st.percent ?? 0}%` }} />
        </div>
      )}
      {st.status === 'ready' && (
        <p className="muted small" style={{ marginBottom: 0 }}>
          {L('Şimdi kurmazsan uygulamayı kapattığında kurulur.', 'If you do not install now, it installs when you close the app.')}
        </p>
      )}
      {(st.status === 'available' || st.status === 'ready') && st.notes && (
        <details style={{ marginTop: 10 }}>
          <summary className="small">{L('Sürüm notları', 'Release notes')}</summary>
          <div className="small" style={{ whiteSpace: 'pre-wrap', maxHeight: 260, overflow: 'auto', marginTop: 6 }}>
            {st.notes}
          </div>
        </details>
      )}
      <div style={{ marginTop: 12 }}>
        <Toggle
          value={settings.updateCheck}
          onChange={async (v) => setSettings(await window.forge.settings.set({ updateCheck: v }))}
          label={L(
            'Açılışta ve günde bir yeni sürümü denetle (yalnızca github.com’a sürüm bilgisi sorulur)',
            'Check for a new version at startup and once a day (only asks github.com for release info)'
          )}
        />
      </div>
    </section>
  )
}
