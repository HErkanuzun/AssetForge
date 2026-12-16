// SPDX-License-Identifier: AGPL-3.0-only
// Yönetici görünümü (Ayarlar → Hesabım): hesapsız ve hesaplı kurulumlar, etkinlik, sürümler ve ilk giriş sorularının
// özeti. Veriyi sunucudaki af_admin_installs verir (server/guests.sql); yönetici olmayana sunucu hata döndürür.
import { useCallback, useEffect, useState } from 'react'
import type { AdminInstalls } from '../../../shared/types'
import { L } from '../../../shared/i18n'
import { heardLabel, orgSizeLabel, purposeLabel, ranked } from '../../../shared/survey'
import { Icon } from './icons'

function Bars({ title, counts, label, total }: { title: string; counts: Record<string, number>; label: (k: string) => string; total: number }) {
  const rows = ranked(counts)
  const max = Math.max(1, ...rows.map(([, n]) => n))
  return (
    <div className="admin-bars">
      <b className="small">{title}</b>
      {rows.length === 0 ? (
        <span className="dim small">{L('Henüz yanıt yok', 'No answers yet', '暂无回答')}</span>
      ) : (
        rows.map(([k, n]) => (
          <div key={k} className="admin-bar" title={total ? `${Math.round((n / total) * 100)}%` : undefined}>
            <span className="admin-bar-label">{label(k)}</span>
            <span className="admin-bar-track">
              <span style={{ width: `${(n / max) * 100}%` }} />
            </span>
            <span className="admin-bar-n">{n}</span>
          </div>
        ))
      )}
    </div>
  )
}

export default function AdminInstallsView() {
  const [data, setData] = useState<AdminInstalls | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setBusy(true)
    setError('')
    try {
      setData(await window.forge.account.adminInstalls())
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const tiles: [string, number, string?][] = data
    ? [
        [L('Kurulum', 'Installs', '安装数'), data.installs],
        [L('Hesapsız', 'Without account', '无账号'), data.guests],
        [L('Hesaplı', 'Signed in', '已登录'), data.members],
        [L('Hesapsızken hesap açan', 'Guests who signed up', '注册账号的访客'), data.converted],
        [L('Son 7 gün açık', 'Open in last 7 days', '最近 7 天活跃'), data.active7],
        [L('Bu hafta yeni', 'New this week', '本周新增'), data.new7]
      ]
    : []

  return (
    <section className="card">
      <div className="row between">
        <h2 style={{ margin: 0 }}>{L('Kurulumlar ve ilk giriş soruları', 'Installs and first-run questions', '安装量与首次启动问卷')}</h2>
        <button className="btn ghost small" disabled={busy} onClick={() => void load()}>
          {busy ? <span className="spinner" /> : <Icon name="refresh" size={13} />} {L('Yenile', 'Refresh', '刷新')}
        </button>
      </div>
      <p className="muted small">
        {L(
          'Yalnızca yöneticiler görür. Anonim sayım: her kurulumun rastgele kimliği; ad ve e-posta yok, hesapla eşleştirilmez. Sayımı kapatan kurulumlar burada görünmez.',
          'Only admins see this. Anonymous count: a random id per install; no name or email, never matched to an account. Installs that turned counting off do not appear.',
          '仅管理员可见。匿名统计：每次安装生成随机 ID，不含姓名或邮箱，也不会与账号关联。关闭统计的安装不会显示在这里。'
        )}
      </p>
      {error && <div className="set-note small">{error}</div>}
      {data && (
        <>
          <div className="admin-tiles">
            {tiles.map(([label, n]) => (
              <div key={label} className="admin-tile">
                <b>{n}</b>
                <span className="muted small">{label}</span>
              </div>
            ))}
          </div>
          <p className="dim small" style={{ margin: '10px 0 4px' }}>
            {L(`${data.answered} kurulum soruları yanıtladı.`, `${data.answered} installs answered the questions.`, `已有 ${data.answered} 个安装回答了问卷。`)}
          </p>
          <div className="admin-bars-grid">
            <Bars title={L('Ne için', 'Used for', '用途')} counts={data.purpose} label={purposeLabel} total={data.answered} />
            <Bars title={L('Ekip büyüklüğü', 'Team size', '团队规模')} counts={data.orgSize} label={orgSizeLabel} total={data.answered} />
            <Bars title={L('Nereden duydu', 'Heard from', '从何处得知')} counts={data.heard} label={heardLabel} total={data.answered} />
            <Bars title={L('Sürüm (son 30 gün)', 'Version (last 30 days)', '版本（最近 30 天）')} counts={data.versions} label={(k) => k} total={data.active30} />
          </div>
          {data.orgs.length > 0 && (
            <details className="small" style={{ marginTop: 10 }}>
              <summary>{L(`Stüdyo / ekip adları (${data.orgs.length})`, `Studio / team names (${data.orgs.length})`, `工作室 / 团队名称（${data.orgs.length}）`)}</summary>
              <ul className="admin-orgs">
                {data.orgs.map((o, i) => (
                  <li key={i}>
                    <b>{o.name}</b>
                    {o.size && <span className="dim"> · {orgSizeLabel(o.size)}</span>}
                    {o.member && <span className="dim"> · {L('hesaplı', 'signed in', '已登录')}</span>}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {data.heardOther.length > 0 && (
            <details className="small" style={{ marginTop: 6 }}>
              <summary>{L(`"Başka" yanıtları (${data.heardOther.length})`, `"Somewhere else" answers (${data.heardOther.length})`, `“其他”回答（${data.heardOther.length}）`)}</summary>
              <ul className="admin-orgs">
                {data.heardOther.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </section>
  )
}
