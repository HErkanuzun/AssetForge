// SPDX-License-Identifier: AGPL-3.0-only
// Yönetici görünümü (Ayarlar → Hesabım): kimler kayıtlı, kimler kullanıyor, hangi sürümde, en çok hangi sayfalara bakılıyor.
// Veriyi sunucudaki af_admin_users işlevi verir; yönetici olmayana sunucu boş değil hata döndürür.
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { AdminUserRow } from '../../../shared/types'
import { L } from '../../../shared/i18n'
import { useStore } from '../store'
import { Icon } from './icons'
import { ago, summarize, usersCsv } from '../../../shared/accountStats'

const PAGE_LABEL: Record<string, string> = {
  home: L('Atölye', 'Workshop'),
  library: L('Kütüphane', 'Library'),
  anim: L('Animasyon', 'Animation'),
  pipeline: L('Hatlar', 'Pipelines'),
  jobs: L('Üretim', 'Production'),
  design: L('Oyun Tasarımı', 'Game Design'),
  world: L('Evren', 'World'),
  gamedata: L('Oyun Verisi', 'Game Data'),
  release: L('Yayın', 'Release'),
  bible: L('Proje Kitabı', 'Project Bible'),
  settings: L('Ayarlar', 'Settings')
}

export default function AdminUsers() {
  const { toast } = useStore()
  const [rows, setRows] = useState<AdminUserRow[] | null>(null)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setBusy(true)
    setError('')
    try {
      setRows(await window.forge.account.admin())
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const shown = useMemo(() => {
    const t = q.trim().toLocaleLowerCase('tr')
    return (rows ?? []).filter((r) => !t || `${r.email} ${r.name} ${r.appVersion ?? ''} ${r.os ?? ''}`.toLocaleLowerCase('tr').includes(t))
  }, [rows, q])
  const sum = summarize(rows ?? [])

  const tiles: [string, number][] = [
    [L('Kayıtlı', 'Registered'), sum.total],
    [L('Son 7 gün', 'Last 7 days'), sum.active7],
    [L('Son 30 gün', 'Last 30 days'), sum.active30],
    [L('Bu hafta katılan', 'Joined this week'), sum.new7],
    [L('E-postasını doğrulamayan', 'Email not verified'), sum.unconfirmed]
  ]

  return (
    <section className="card">
      <div className="row between">
        <h2 style={{ margin: 0 }}>{L('Kullanıcılar', 'Users')}</h2>
        <span className="row" style={{ gap: 8 }}>
          <button
            className="btn ghost small"
            disabled={!rows?.length}
            onClick={() =>
              navigator.clipboard.writeText(usersCsv(shown)).then(
                () => toast(L('CSV panoya kopyalandı', 'CSV copied to the clipboard'), 'ok'),
                () => toast(L('Panoya kopyalanamadı', 'Could not copy to the clipboard'), 'error')
              )
            }
          >
            {L('CSV kopyala', 'Copy CSV')}
          </button>
          <button className="btn ghost small" disabled={busy} onClick={() => void load()}>
            {busy ? <span className="spinner" /> : <Icon name="refresh" size={13} />} {L('Yenile', 'Refresh')}
          </button>
        </span>
      </div>
      <p className="muted small">
        {L(
          'Yalnızca yöneticiler görür. "Son görülme" uygulamanın son açık olduğu an; sayfa sayıları yalnızca paylaşmayı kabul edenler için ve son 30 günü kapsar.',
          'Only admins see this. "Last seen" is when the app was last open; page counts only cover people who agreed to share them, for the last 30 days.'
        )}
      </p>
      {error && <div className="set-note small">{error}</div>}
      {rows && (
        <>
          <div className="admin-tiles">
            {tiles.map(([label, n]) => (
              <div key={label} className="admin-tile">
                <b>{n}</b>
                <span className="muted small">{label}</span>
              </div>
            ))}
          </div>
          <input
            className="input"
            style={{ margin: '10px 0' }}
            placeholder={L('E-posta, ad, sürüm ya da sistem ara', 'Search email, name, version or system')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <div className="table-wrap">
            <table className="table compact admin-table">
              <thead>
                <tr>
                  <th>{L('Kullanıcı', 'User')}</th>
                  <th>{L('Kayıt', 'Joined')}</th>
                  <th>{L('Son görülme', 'Last seen')}</th>
                  <th>{L('Sürüm', 'Version')}</th>
                  <th>{L('Açılış', 'Opens')}</th>
                  <th title={L('Son 30 günde uygulamanın açık olduğu gün', 'Days the app was open in the last 30 days')}>{L('Aktif gün', 'Active days')}</th>
                  <th>{L('En çok bakılan', 'Most viewed')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const top = Object.entries(r.pages30)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 3)
                  return (
                    <tr key={r.id}>
                      <td>
                        <b>{r.name || '—'}</b>
                        {r.role === 'admin' && (
                          <span className="chip accent" style={{ marginLeft: 6 }}>
                            {L('yönetici', 'admin')}
                          </span>
                        )}
                        {!r.confirmed && (
                          <span className="chip pink" style={{ marginLeft: 6 }}>
                            {L('doğrulanmadı', 'unverified')}
                          </span>
                        )}
                        <div className="dim small">{r.email}</div>
                      </td>
                      <td className="small" title={r.createdAt}>
                        {ago(r.createdAt)}
                      </td>
                      <td className="small" title={r.lastSeenAt}>
                        {ago(r.lastSeenAt)}
                      </td>
                      <td className="small" title={[r.os, r.locale].filter(Boolean).join(' · ')}>
                        {r.appVersion ?? '—'}
                      </td>
                      <td className="small">{r.opens}</td>
                      <td className="small">{r.activeDays30}</td>
                      <td className="small">
                        {top.length ? top.map(([k, v]) => `${PAGE_LABEL[k] ?? k} ${v}`).join(' · ') : r.usageStats ? '—' : <span className="dim">{L('paylaşmıyor', 'not shared')}</span>}
                      </td>
                    </tr>
                  )
                })}
                {!shown.length && (
                  <tr>
                    <td colSpan={7} className="dim small">
                      {L('Kullanıcı yok', 'No users')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
      {!rows && !error && <span className="spinner" />}
    </section>
  )
}
