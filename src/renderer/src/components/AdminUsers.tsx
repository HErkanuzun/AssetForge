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
  home: L('Atölye', 'Workshop', '工作台'),
  library: L('Kütüphane', 'Library', '资产库'),
  anim: L('Animasyon', 'Animation', '动画'),
  pipeline: L('Hatlar', 'Pipelines', '生成管线'),
  jobs: L('Üretim', 'Production', '生成队列'),
  design: L('Oyun Tasarımı', 'Game Design', '游戏设计'),
  world: L('Evren', 'World', '世界'),
  gamedata: L('Oyun Verisi', 'Game Data', '游戏数据'),
  release: L('Yayın', 'Release', '发布'),
  bible: L('Proje Kitabı', 'Project Bible', '项目设定集'),
  settings: L('Ayarlar', 'Settings', '设置')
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
    [L('Kayıtlı', 'Registered', '已注册'), sum.total],
    [L('Son 7 gün', 'Last 7 days', '最近 7 天'), sum.active7],
    [L('Son 30 gün', 'Last 30 days', '最近 30 天'), sum.active30],
    [L('Bu hafta katılan', 'Joined this week', '本周加入'), sum.new7],
    [L('E-postasını doğrulamayan', 'Email not verified', '邮箱未验证'), sum.unconfirmed]
  ]

  return (
    <section className="card">
      <div className="row between">
        <h2 style={{ margin: 0 }}>{L('Kullanıcılar', 'Users', '用户')}</h2>
        <span className="row" style={{ gap: 8 }}>
          <button
            className="btn ghost small"
            disabled={!rows?.length}
            onClick={() =>
              navigator.clipboard.writeText(usersCsv(shown)).then(
                () => toast(L('CSV panoya kopyalandı', 'CSV copied to the clipboard', 'CSV 已复制到剪贴板'), 'ok'),
                () => toast(L('Panoya kopyalanamadı', 'Could not copy to the clipboard', '无法复制到剪贴板'), 'error')
              )
            }
          >
            {L('CSV kopyala', 'Copy CSV', '复制 CSV')}
          </button>
          <button className="btn ghost small" disabled={busy} onClick={() => void load()}>
            {busy ? <span className="spinner" /> : <Icon name="refresh" size={13} />} {L('Yenile', 'Refresh', '刷新')}
          </button>
        </span>
      </div>
      <p className="muted small">
        {L(
          'Yalnızca yöneticiler görür. "Son görülme" uygulamanın son açık olduğu an; sayfa sayıları yalnızca paylaşmayı kabul edenler için ve son 30 günü kapsar.',
          'Only admins see this. "Last seen" is when the app was last open; page counts only cover people who agreed to share them, for the last 30 days.',
          '仅管理员可见。“最后出现”指应用最后一次打开的时间；页面统计仅包含同意分享的用户，统计范围为最近 30 天。'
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
            placeholder={L('E-posta, ad, sürüm ya da sistem ara', 'Search email, name, version or system', '搜索邮箱、姓名、版本或系统')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <div className="table-wrap">
            <table className="table compact admin-table">
              <thead>
                <tr>
                  <th>{L('Kullanıcı', 'User', '用户')}</th>
                  <th>{L('Kayıt', 'Joined', '加入时间')}</th>
                  <th>{L('Son görülme', 'Last seen', '最后出现')}</th>
                  <th>{L('Sürüm', 'Version', '版本')}</th>
                  <th>{L('Açılış', 'Opens', '打开次数')}</th>
                  <th title={L('Son 30 günde uygulamanın açık olduğu gün', 'Days the app was open in the last 30 days', '最近 30 天内应用处于打开状态的天数')}>
                    {L('Aktif gün', 'Active days', '活动天数')}
                  </th>
                  <th>{L('En çok bakılan', 'Most viewed', '最常访问')}</th>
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
                            {L('yönetici', 'admin', '管理员')}
                          </span>
                        )}
                        {!r.confirmed && (
                          <span className="chip pink" style={{ marginLeft: 6 }}>
                            {L('doğrulanmadı', 'unverified', '未验证')}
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
                        {top.length ? top.map(([k, v]) => `${PAGE_LABEL[k] ?? k} ${v}`).join(' · ') : r.usageStats ? '—' : <span className="dim">{L('paylaşmıyor', 'not shared', '未分享')}</span>}
                      </td>
                    </tr>
                  )
                })}
                {!shown.length && (
                  <tr>
                    <td colSpan={7} className="dim small">
                      {L('Kullanıcı yok', 'No users', '暂无用户')}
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
