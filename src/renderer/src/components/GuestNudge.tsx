// SPDX-License-Identifier: AGPL-3.0-only
// Hesapsız kullanırken ilk üretim bitince bir kez: "projelerin yalnız bu bilgisayarda; hesapla buluta yedeklenir".
// Kapatılınca bir daha görünmez (ana süreç install.json'a yazar). Hiçbir özelliği kilitlemez.
import { useState } from 'react'
import { L } from '../../../shared/i18n'
import { useStore } from '../store'
import { useAccount } from './AccountGate'
import { Icon } from './icons'

export default function GuestNudge() {
  const acct = useAccount()
  const { jobs } = useStore()
  const [hidden, setHidden] = useState(false)
  if (hidden || window.forge.isWeb || acct?.state.status !== 'guest' || !acct.state.guestNudge || !jobs.some((j) => j.status === 'done')) return null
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
        <b>{L('İlk üretimin hazır', 'Your first result is ready')}</b>
        <p>
          {L(
            'Projelerin şu an yalnız bu bilgisayarda. Ücretsiz hesap açarsan buluta yedeklenir ve başka bilgisayarda kaldığın yerden devam edersin.',
            'Your projects live only on this computer right now. With a free account they are backed up to the cloud and you can carry on from another computer.'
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
            {L('Hesap oluştur', 'Create account')}
          </button>
          <button className="btn ghost small" onClick={close}>
            {L('Şimdi değil', 'Not now')}
          </button>
        </div>
      </div>
      <button className="icon-btn guest-nudge-x" onClick={close} aria-label={L('Kapat', 'Close')}>
        <Icon name="x" size={14} />
      </button>
    </aside>
  )
}
