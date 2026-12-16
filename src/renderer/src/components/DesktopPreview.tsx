// SPDX-License-Identifier: AGPL-3.0-only
// Web sürümünde masaüstünde çalışan bir sayfa açılınca: ne yaptığı, ekran görüntüsü ve nasıl kullanılacağı. Hesapsıza
// ücretsiz hesap, hesabı olana Windows uygulaması ve "Masaüstünde üret" gösterilir. İçerik: cloud/tour.ts.
import { useState } from 'react'
import { L } from '../../../shared/i18n'
import { DESKTOP_TOUR, tourShot } from '../cloud/tour'
import { useAccount } from './AccountGate'
import { Icon } from './icons'
import { RELEASES_URL } from './RemoteCard'

export default function DesktopPreview({ page, title, onPipelines }: { page: string; title: string; onPipelines: () => void }) {
  const tour = DESKTOP_TOUR[page]
  const acct = useAccount()
  const guest = acct?.state.status === 'guest'
  const [shotOk, setShotOk] = useState(true)
  return (
    <div className="dpv">
      <div className="dpv-text">
        <span className="chip cyan dpv-chip">
          <Icon name="monitor" size={12} /> {L('Masaüstü uygulamasında', 'In the desktop app', '在桌面应用中使用')}
        </span>
        <h1>{title}</h1>
        {tour && <p className="dpv-lead">{tour.lead}</p>}
        {tour && (
          <ul className="dpv-points">
            {tour.points.map((p) => (
              <li key={p}>
                <Icon name="check" size={13} />
                {p}
              </li>
            ))}
          </ul>
        )}
        <p className="dim small dpv-how">
          {guest
            ? L(
                'Ücretsiz bir hesapla web’de tasarladığın proje masaüstüne gelir; burası orada açılır ve üretilen dosyalar kendi bilgisayarına kaydedilir.',
                'With a free account, the project you design on the web comes to the desktop; this page opens there and the produced files are saved on your own computer.',
                '使用免费账号后，你在网页上设计的项目会同步到桌面端；这个页面会在桌面端打开，生成的文件会保存在你自己的电脑上。'
              )
            : L(
                'Aynı hesapla masaüstünde giriş yap: proje oraya gelir. Üretimi buradan da başlatabilirsin: Hatlar → Masaüstünde üret.',
                'Sign in with the same account on the desktop and the project is there. You can also start production from here: Pipelines → Produce on desktop.',
                '在桌面端用同一账号登录，项目就会出现在那里。你也可以从这里开始生成：生成管线 → 在桌面端生成。'
              )}
        </p>
        <div className="row wrap dpv-cta">
          {guest ? (
            <button className="btn primary" onClick={() => acct?.openSignIn('signUp')}>
              <Icon name="user" size={14} /> {L('Ücretsiz kayıt ol', 'Sign up free', '免费注册')}
            </button>
          ) : (
            <button className="btn primary" onClick={onPipelines}>
              <Icon name="monitor" size={14} /> {L('Masaüstünde üret', 'Produce on desktop', '在桌面端生成')}
            </button>
          )}
          <a className="btn" href={RELEASES_URL} target="_blank" rel="noreferrer">
            <Icon name="download" size={14} /> {L('Windows için indir (ücretsiz)', 'Download for Windows (free)', '下载 Windows 版（免费）')}
          </a>
        </div>
      </div>
      {tour?.shot && shotOk && (
        <figure className="dpv-shot">
          <img src={tourShot(tour.shot)} alt={title} loading="lazy" decoding="async" onError={() => setShotOk(false)} />
        </figure>
      )}
    </div>
  )
}
