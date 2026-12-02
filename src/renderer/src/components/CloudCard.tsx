// SPDX-License-Identifier: AGPL-3.0-only
// Ayarlar → Hesabım → Bulut: projeler ve tercihler hesaba yedeklenir; başka bilgisayarda ya da web'de aynı hesapla açılır.
// Anahtarlar, token'lar ve model / görsel / ses dosyaları gitmez (shared/cloudData.ts ayıklar).
import { useCallback, useEffect, useState } from 'react'
import { ago } from '../../../shared/accountStats'
import { L } from '../../../shared/i18n'
import type { CloudProject, CloudState } from '../../../shared/types'
import { useStore } from '../store'
import { Icon } from './icons'
import { CardHead, confirmDialog, Empty, Tip } from './overlay'
import { AsyncButton, Toggle } from './ui'

const size = (b: number) => (b < 1024 ? `${b} B` : b < 1024 * 1024 ? `${Math.round(b / 1024)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`)
const norm = (p?: string) =>
  (p ?? '')
    .replace(/[\\/]+$/, '')
    .replace(/\\/g, '/')
    .toLowerCase()

function statusLine(s: CloudState | null): { text: string; tone: 'ok' | 'busy' | 'warn' | 'dim' } {
  if (!s) return { text: '…', tone: 'dim' }
  switch (s.status) {
    case 'off':
      return { text: L('Kapalı: projeler yalnız bu bilgisayarda', 'Off: projects stay on this computer only'), tone: 'dim' }
    case 'signedOut':
      return { text: L('Giriş bekleniyor', 'Waiting for sign-in'), tone: 'dim' }
    case 'syncing':
      return { text: L('Eşitleniyor…', 'Syncing…'), tone: 'busy' }
    case 'offline':
      return { text: L('Çevrimdışı: bağlantı gelince gönderilecek', 'Offline: will upload when back online'), tone: 'warn' }
    case 'missing':
    case 'error':
      return { text: s.error ?? L('Eşitlenemedi', 'Could not sync'), tone: 'warn' }
    default:
      return s.lastSync
        ? { text: L(`Eşitlendi · ${ago(new Date(s.lastSync).toISOString())}`, `Synced · ${ago(new Date(s.lastSync).toISOString())}`), tone: 'ok' }
        : { text: L('Hazır', 'Ready'), tone: 'ok' }
  }
}

export default function CloudCard({ offline }: { offline: boolean }) {
  const { settings, setSettings, toast, reload, saveNow } = useStore()
  const [state, setState] = useState<CloudState | null>(null)
  const [list, setList] = useState<CloudProject[] | null>(null)
  const on = settings?.cloudSync !== false

  const refresh = useCallback(async () => {
    try {
      setList(await window.forge.cloud.list())
    } catch {
      setList([])
    }
  }, [])

  useEffect(() => {
    void window.forge.cloud.state().then(setState, () => undefined)
    void refresh()
    return window.forge.cloud.onState((s) => {
      setState(s)
      if (s.status === 'idle') void refresh()
    })
  }, [refresh])

  const line = statusLine(state)
  const here = norm(settings?.projectDir)

  return (
    <section className="card cloud-card">
      <CardHead
        title={L('Bulut yedeği', 'Cloud backup')}
        info={L(
          'Proje dosyası (Proje Kitabı, asset listesi, hatlar, tasarım, evren, oyun verisi) ve tercihler (dil, model, ticari mod…) hesabınıza kaydedilir. Başka bir bilgisayarda aynı hesapla giriş yapınca projeyi indirebilirsiniz; iki yerde değişiklik yapılırsa birleştirilir. API anahtarları, token’lar, klasör yolları ve model / görsel / ses dosyaları gönderilmez.',
          'The project file (Project Bible, asset list, pipelines, design, world, game data) and preferences (language, model, commercial mode…) are saved to your account. Sign in on another computer to download the project; changes made in two places are merged. API keys, tokens, folder paths and model / image / sound files are never sent.'
        )}
        sub={<span className={`cloud-status ${line.tone}`}>{line.text}</span>}
      >
        <AsyncButton
          className="ghost small"
          disabled={!on || offline}
          onClick={async () => {
            await saveNow().catch(() => undefined)
            const s = await window.forge.cloud.sync()
            setState(s)
            if (s.status === 'idle') toast(s.merged ? L('Eşitlendi: buluttaki değişiklikler eklendi', 'Synced: changes from the cloud were added') : L('Eşitlendi', 'Synced'), 'ok')
            else if (s.error) toast(s.error, 'error')
          }}
        >
          <Icon name="refresh" size={15} /> {L('Şimdi eşitle', 'Sync now')}
        </AsyncButton>
      </CardHead>

      <div className="cloud-toggle">
        <Toggle
          value={on}
          label={L('Projelerimi ve tercihlerimi hesabıma yedekle', 'Back up my projects and preferences to my account')}
          onChange={async (v) => setSettings(await window.forge.settings.set({ cloudSync: v }))}
        />
        {!!state?.dropped && on && (
          <Tip
            text={L(
              'Bu alanlar gizli bilgi (anahtar, token) ya da gömülü dosya içeriyordu; bu bilgisayarda duruyorlar ama buluta gönderilmediler.',
              'These fields held secrets (keys, tokens) or embedded files; they stay on this computer but were not uploaded.'
            )}
          >
            <span className="chip soft">{L(`${state.dropped} gizli alan ayıklandı`, `${state.dropped} private field(s) left out`)}</span>
          </Tip>
        )}
      </div>

      <div className="cloud-list">
        <div className="cloud-list-head">
          <b>{L('Buluttaki projeler', 'Projects in the cloud')}</b>
          {list && <span className="count">{list.length}</span>}
        </div>
        {list === null ? (
          <p className="dim small">{L('Yükleniyor…', 'Loading…')}</p>
        ) : list.length === 0 ? (
          <Empty
            icon={<Icon name="cloud" size={26} />}
            title={on ? L('Henüz bulutta proje yok', 'No projects in the cloud yet') : L('Bulut yedeği kapalı', 'Cloud backup is off')}
            text={
              on
                ? L('Açık proje bir sonraki kayıtta otomatik gönderilir.', 'The open project is uploaded automatically on the next save.')
                : L('Açınca açık proje hesabınıza yedeklenir.', 'Turn it on to back up the open project to your account.')
            }
          />
        ) : (
          <ul className="cloud-rows">
            {list.map((p) => {
              const isHere = !!p.localDir && norm(p.localDir) === here
              return (
                <li key={p.id} className={isHere ? 'here' : ''}>
                  <span className="cr-icon">
                    <Icon name={p.source === 'web' ? 'globe' : 'folder'} size={18} />
                  </span>
                  <span className="cr-main">
                    <b>{p.name || L('Adsız proje', 'Untitled project')}</b>
                    <span className="dim small">
                      {ago(p.updatedAt)} · {size(p.bytes)} · {p.source === 'web' ? L('son: web', 'last: web') : L('son: masaüstü', 'last: desktop')}
                    </span>
                  </span>
                  {isHere ? (
                    <span className="chip ok">{L('Açık proje', 'Open project')}</span>
                  ) : p.localDir ? (
                    <Tip text={p.localDir}>
                      <span className="chip soft">{L('Bu bilgisayarda', 'On this computer')}</span>
                    </Tip>
                  ) : (
                    <AsyncButton
                      className="ghost small"
                      disabled={offline}
                      title={L('Boş bir klasöre indirip açar', 'Downloads into an empty folder and opens it')}
                      onClick={async () => {
                        try {
                          await saveNow().catch(() => undefined)
                          const r = await window.forge.cloud.download(p.id)
                          if (!r) return
                          await reload()
                          toast(L(`“${r.name}” indirildi ve açıldı`, `“${r.name}” was downloaded and opened`), 'ok')
                          void refresh()
                        } catch (e) {
                          toast((e as Error).message, 'error')
                        }
                      }}
                    >
                      <Icon name="download" size={15} /> {L('İndir', 'Download')}
                    </AsyncButton>
                  )}
                  <button
                    className="btn ghost small danger icon-only"
                    disabled={offline}
                    aria-label={L('Buluttan sil', 'Delete from the cloud')}
                    title={L('Buluttan sil', 'Delete from the cloud')}
                    onClick={async () => {
                      const ok = await confirmDialog({
                        title: L(`“${p.name || 'Adsız proje'}” buluttan silinsin mi?`, `Delete “${p.name || 'Untitled project'}” from the cloud?`),
                        message: L(
                          'Yalnız bulut kopyası silinir; bu bilgisayardaki proje klasörü olduğu gibi kalır. Yedek açıksa açık proje bir sonraki kayıtta yeniden gönderilir.',
                          'Only the cloud copy is deleted; the project folder on this computer stays as it is. If backup is on, the open project is uploaded again on the next save.'
                        ),
                        ok: L('Buluttan sil', 'Delete from cloud'),
                        danger: true
                      })
                      if (!ok) return
                      try {
                        await window.forge.cloud.remove(p.id)
                        toast(L('Bulut kopyası silindi', 'Cloud copy deleted'), 'ok')
                        void refresh()
                      } catch (e) {
                        toast((e as Error).message, 'error')
                      }
                    }}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
