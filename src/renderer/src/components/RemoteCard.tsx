// SPDX-License-Identifier: AGPL-3.0-only
// Web'den (ya da başka bir bilgisayardan) istenen üretim. Web sürümü işi sıraya koyar; aynı hesapla açık masaüstü alır,
// üretir ve dosyaları kendi diskine kaydeder. Bu kart hesabın masaüstlerini ve son işleri gösterir; masaüstünde
// "web'den gelen işleri bu bilgisayarda çalıştır" anahtarı da buradadır (server/remote.sql).
import { useCallback, useEffect, useState } from 'react'
import { ago } from '../../../shared/accountStats'
import { L } from '../../../shared/i18n'
import { pickDevice, remoteStatusLabel } from '../../../shared/remote'
import type { RemoteDevice, RemoteJob, RemoteState } from '../../../shared/types'
import { useStore } from '../store'
import { Icon } from './icons'
import { CardHead, Empty } from './overlay'
import { AsyncButton, Toggle } from './ui'

export const RELEASES_URL = 'https://github.com/HErkanuzun/AssetForge/releases/latest'
const REFRESH_MS = 10_000
const isCloud = () => !!window.forge.isCloud

/** Hesabın masaüstleri ve son web işleri; açıkken birkaç saniyede bir yenilenir */
export function useRemote(active = true): { devices: RemoteDevice[] | null; jobs: RemoteJob[] | null; error?: string; refresh: () => Promise<void> } {
  const [devices, setDevices] = useState<RemoteDevice[] | null>(null)
  const [jobs, setJobs] = useState<RemoteJob[] | null>(null)
  const [error, setError] = useState<string | undefined>()
  const refresh = useCallback(async () => {
    try {
      const [d, j] = await Promise.all([window.forge.remote.devices(), window.forge.remote.jobs()])
      setDevices(d)
      setJobs(j)
      setError(undefined)
    } catch (e) {
      setDevices((d) => d ?? [])
      setJobs((j) => j ?? [])
      setError((e as Error).message)
    }
  }, [])
  useEffect(() => {
    if (!active) return
    void refresh()
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh()
    }, REFRESH_MS)
    return () => window.clearInterval(t)
  }, [active, refresh])
  return { devices, jobs, error, refresh }
}

/** "İşi hangi bilgisayar yapacak": çevrimiçi masaüstü, kapalı masaüstü ya da hiç masaüstü yok */
export function RemoteDeviceLine({ devices, onSignUp, error }: { devices: RemoteDevice[] | null; onSignUp?: () => void; error?: string }) {
  // Hesapsız (web): masaüstüne iş göndermek hesap ister
  if (onSignUp)
    return (
      <div className="remote-line warn">
        <Icon name="monitor" size={16} />
        <span>
          {L(
            'Üretim bilgisayarında yapılır: ücretsiz bir hesap açın, masaüstündeki AssetForge’da aynı hesapla giriş yapın; buradan gönderdiğiniz işler oraya kaydedilir. ',
            'Production happens on your computer: open a free account and sign in with it in AssetForge on your desktop; jobs you send from here are saved there. '
          )}
          <button type="button" className="link" onClick={onSignUp}>
            {L('Ücretsiz hesap aç', 'Open a free account')}
          </button>
          {' · '}
          <a href={RELEASES_URL} target="_blank" rel="noreferrer">
            {L('AssetForge’u indir', 'Download AssetForge')}
          </a>
        </span>
      </div>
    )
  if (devices === null) return <p className="dim small">{L('Masaüstleri aranıyor…', 'Looking for desktops…')}</p>
  // Sunucuya ulaşılamadı ya da kuyruk kurulu değil: "masaüstü yok" demek yanıltır
  if (error && !devices.length)
    return (
      <div className="remote-line warn">
        <Icon name="monitor" size={16} />
        <span>{error}</span>
      </div>
    )
  const d = pickDevice(devices)
  if (!d)
    return (
      <div className="remote-line warn">
        <Icon name="monitor" size={16} />
        <span>
          {devices.length
            ? L('Masaüstlerinizde web’den gelen işler kapalı (masaüstünde Ayarlar → Hesabım).', 'Work from the web is turned off on your desktops (Settings → My account on the desktop).')
            : L('Bu hesapla açılmış bir masaüstü yok. Üretim bir bilgisayarda yapılır: ', 'No desktop has signed in with this account yet. Production happens on a computer: ')}
          {!devices.length && (
            <a href={RELEASES_URL} target="_blank" rel="noreferrer">
              {L('AssetForge’u indirin', 'download AssetForge')}
            </a>
          )}
        </span>
      </div>
    )
  return (
    <div className={`remote-line ${d.online ? 'ok' : 'dim'}`}>
      <Icon name="monitor" size={16} />
      <span>
        <b>{d.name}</b>{' '}
        {d.online
          ? L('açık: iş birkaç saniye içinde başlar, dosyalar o bilgisayara kaydedilir.', 'is on: the job starts within seconds and the files are saved on that computer.')
          : L(`kapalı (son görülme ${ago(d.lastSeen)}): açıldığında sıradaki işleri alır.`, `is off (last seen ${ago(d.lastSeen)}): it picks up queued jobs when it opens.`)}
      </span>
    </div>
  )
}

const TONE: Record<RemoteJob['status'], string> = { queued: 'soft', running: 'busy', done: 'ok', failed: 'warn', canceled: 'soft' }

/** Son web işleri: durum, bilgisayar, kaç asset bitti; sıradaki iş iptal edilebilir */
export function RemoteJobList({ jobs, onChanged, limit = 8 }: { jobs: RemoteJob[] | null; onChanged: () => void; limit?: number }) {
  const { toast } = useStore()
  if (jobs === null) return null
  if (!jobs.length)
    return (
      <Empty
        icon={<Icon name="monitor" size={24} />}
        title={L('Henüz web’den iş gönderilmedi', 'No work has been sent from the web yet')}
        text={L('Web sürümünde Hatlar → Çalıştır ile masaüstüne iş gönderilir.', 'In the web version, Pipelines → Run sends work to a desktop.')}
      />
    )
  return (
    <ul className="remote-jobs">
      {jobs.slice(0, limit).map((j) => (
        <li key={j.id}>
          <span className="rj-main">
            <b>{j.projectName || L('Adsız proje', 'Untitled project')}</b>
            <span className="dim small">
              {j.result ? L(`${j.result.done}/${j.result.total} asset`, `${j.result.done}/${j.result.total} asset(s)`) : L(`${j.assetIds.length} asset`, `${j.assetIds.length} asset(s)`)}
              {j.deviceName ? ` · ${j.deviceName}` : ''} · {ago(j.updatedAt)}
            </span>
            {j.error && <span className="small warn-text">{j.error}</span>}
          </span>
          <span className={`chip ${TONE[j.status]}`}>{remoteStatusLabel(j.status)}</span>
          {j.status === 'queued' && (
            <AsyncButton
              className="ghost small"
              title={L('Masaüstü almadan iptal et', 'Cancel before a desktop picks it up')}
              onClick={async () => {
                try {
                  if (!(await window.forge.remote.cancel(j.id)))
                    toast(L('İş çoktan başladı; masaüstünde Üretim sayfasından durdurun', 'The job has already started; stop it on the desktop’s Jobs page'), 'info')
                } catch (e) {
                  toast((e as Error).message, 'error')
                }
                onChanged()
              }}
            >
              {L('İptal', 'Cancel')}
            </AsyncButton>
          )}
        </li>
      ))}
    </ul>
  )
}

/** Ayarlar → Hesabım: web'den üretim */
export default function RemoteCard({ offline = false }: { offline?: boolean }) {
  const cloud = isCloud()
  const { toast } = useStore()
  const [st, setSt] = useState<RemoteState | null>(null)
  const { devices, jobs, error, refresh } = useRemote(!offline)
  useEffect(() => {
    if (cloud) return
    void window.forge.remote.state().then(setSt, () => undefined)
    return window.forge.remote.onState(setSt)
  }, [cloud])
  return (
    <section className="card remote-card">
      <CardHead
        title={L('Web’den üretim', 'Production from the web')}
        desc={
          cloud
            ? L(
                'Tarayıcıda çalışırken üretimi masaüstünüz yapar: işi gönderin, aynı hesapla açık AssetForge alır, üretir ve dosyaları o bilgisayara kaydeder. Sonuçlar projeye buradan da görünür.',
                'While you work in the browser, your desktop does the production: send the job, AssetForge signed in with the same account picks it up, produces and saves the files on that computer. Results show up in the project here too.'
              )
            : L(
                'Web sürümünden (ya da telefondan) istenen üretimi bu bilgisayar yapar. Proje bu bilgisayarda yoksa Belgeler/AssetForge altına indirilir; dosyalar burada kalır, sunucuya yalnızca durum gider.',
                'This computer does the production requested from the web version (or a phone). If the project is not on this computer it is downloaded under Documents/AssetForge; the files stay here, only the status goes to the server.'
              )
        }
      />
      {!cloud && st && (
        <>
          <Toggle
            value={st.enabled}
            label={L(`Web’den gelen üretimi bu bilgisayarda (${st.deviceName}) çalıştır`, `Run production from the web on this computer (${st.deviceName})`)}
            onChange={(v) =>
              void window.forge.remote.setEnabled(v).then(
                (s) => {
                  setSt(s)
                  void refresh()
                },
                (e: Error) => toast(e.message, 'error')
              )
            }
          />
          {st.active && (
            <p className="remote-line busy small">
              <Icon name="refresh" size={14} /> {L(`Şu an üretiliyor: ${st.active.projectName}`, `Producing now: ${st.active.projectName}`)}
            </p>
          )}
          {st.error && <p className="small warn-text">{st.error}</p>}
        </>
      )}
      {cloud && <RemoteDeviceLine devices={devices} error={error} />}
      {error && !cloud && <p className="small warn-text">{error}</p>}
      {!cloud && devices && devices.length > 1 && (
        <p className="dim small">
          {L('Bu hesaptaki masaüstleri: ', 'Desktops on this account: ')}
          {devices.map((d) => `${d.name}${d.online ? ' ●' : ''}`).join(', ')}
        </p>
      )}
      <RemoteJobList jobs={jobs} onChanged={() => void refresh()} />
    </section>
  )
}
