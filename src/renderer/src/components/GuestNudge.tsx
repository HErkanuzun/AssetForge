// SPDX-License-Identifier: AGPL-3.0-only
// Hesapsız denerken ilk üretim bitince bir kez: kalan deneme hakkı ve ücretsiz hesabın kazandırdıkları.
// Kapatılınca bir daha görünmez (ana süreç install.json'a yazar). Hak bitince TrialEnded penceresi açılır.
import { useState } from 'react'
import { L } from '../../../shared/i18n'
import { trialLeft } from '../../../shared/trial'
import { useStore } from '../store'
import { useAccount } from './AccountGate'
import { Icon } from './icons'

export default function GuestNudge() {
  const acct = useAccount()
  const { jobs } = useStore()
  const [hidden, setHidden] = useState(false)
  if (hidden || window.forge.isWeb || acct?.state.status !== 'guest' || !acct.state.guestNudge || !jobs.some((j) => j.status === 'done')) return null
  const left = trialLeft(acct.state.trial)
  const close = () => {
    setHidden(true)
    window.forge.account.nudged().then(acct.setState, () => undefined)
  }
  return (
    <aside className="guest-nudge" role="status">
      <span className="guest-nudge-icon">
        <Icon name="cloud" size={16} />
      </span>
      <div>
        <b>{L('İlk üretimin hazır', 'Your first result is ready', '你的第一个结果已就绪')}</b>
        <p>
          {left === 0
            ? L(
                'Ücretsiz deneme hakların bitti. Ücretsiz hesapla sınırsız üretirsin; projelerin buluta yedeklenir, başka bilgisayarda da devam edersin.',
                'Your free tries are used up. A free account makes it unlimited; your projects are backed up to the cloud and you can carry on from another computer.',
                '免费试用次数已用完。注册免费账号即可无限制生成；项目会备份到云端，你还可以在其他电脑上继续。'
              )
            : Number.isFinite(left)
              ? L(
                  `${left} ücretsiz deneme hakkın kaldı. Ücretsiz hesapla sınırsız üretirsin; projelerin buluta yedeklenir, başka bilgisayarda da devam edersin.`,
                  `You have ${left} free tries left. A free account makes it unlimited; your projects are backed up to the cloud and you can carry on from another computer.`,
                  `你还剩 ${left} 次免费试用。注册免费账号即可无限制生成；项目会备份到云端，你还可以在其他电脑上继续。`
                )
              : L(
                  'Projelerin şu an yalnız bu bilgisayarda. Ücretsiz hesap açarsan buluta yedeklenir ve başka bilgisayarda kaldığın yerden devam edersin.',
                  'Your projects live only on this computer right now. With a free account they are backed up to the cloud and you can carry on from another computer.',
                  '你的项目目前只保存在这台电脑上。注册免费账号后，项目会备份到云端，你可以在其他电脑上接着做。'
                )}
        </p>
        <div className="row" style={{ gap: 8 }}>
          <button
            className="btn primary small"
            onClick={() => {
              close()
              acct.openSignIn('signUp')
            }}
          >
            {L('Ücretsiz kayıt ol', 'Sign up free', '免费注册')}
          </button>
          <button className="btn ghost small" onClick={close}>
            {L('Şimdi değil', 'Not now', '暂不')}
          </button>
        </div>
      </div>
      <button className="icon-btn guest-nudge-x" onClick={close} aria-label={L('Kapat', 'Close', '关闭')}>
        <Icon name="x" size={14} />
      </button>
    </aside>
  )
}
