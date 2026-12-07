// SPDX-License-Identifier: AGPL-3.0-only
// Hesapsız deneme: üst çubukta kalan hak, hak bitince "ücretsiz hesap aç" penceresi ve giriş ekranındaki
// hesapsız / ücretsiz hesap karşılaştırması. Kurallar src/shared/trial.ts'te, sayacı ana süreç tutar.
import { L } from '../../../shared/i18n'
import { GUEST_TRIAL, WEB_GUEST_PROJECTS, trialLeft } from '../../../shared/trial'
import type { AccountState } from '../../../shared/types'
import { useAccount } from './AccountGate'
import { Icon, type IconName } from './icons'
import { Modal } from './overlay'

/** Ücretsiz hesabın kazandırdıkları (pencere ve ayarlar aynı listeyi gösterir) */
export const accountPerks = (): [IconName, string][] => [
  ['bolt', L('Sınırsız yapay zekâ ve üretim: kendi anahtarların ya da yerel modellerle', 'Unlimited AI and production: with your own keys or local models')],
  ['cloud', L('Projelerin buluta yedeklenir, başka bilgisayarda kaldığın yerden devam edersin', 'Your projects are backed up to the cloud; carry on from another computer')],
  ['monitor', L('Web’de tasarla, kendi bilgisayarında üret', 'Design on the web, produce on your own computer')],
  ['check', L('Ücretsiz, kart gerekmez; anahtarların ve dosyaların bu bilgisayarda kalır', 'Free, no card needed; your keys and files stay on this computer')]
]

/** Üst çubuk: hesapsızken kalan deneme hakkı; tıklayınca ücretsiz kayıt */
export function TrialChip() {
  const acct = useAccount()
  if (!acct || acct.state.status !== 'guest') return null
  const t = acct.state.trial
  if (!t) {
    // Web sürümü: deneme sayacı yok (yapay zekâ ve üretim masaüstünde); projeler bu tarayıcıda
    return (
      <button
        className="trial-chip"
        onClick={() => acct.openSignIn('signUp')}
        title={L('Projelerin bu tarayıcıda; hesapla buluta taşınır', 'Your projects are in this browser; an account moves them to the cloud')}
      >
        <Icon name="user" size={13} />
        {L('Ücretsiz kayıt ol', 'Sign up free')}
      </button>
    )
  }
  const left = trialLeft(t)
  return (
    <button
      className={`trial-chip${left === 0 ? ' out' : left <= 3 ? ' low' : ''}`}
      onClick={() => acct.openSignIn('signUp')}
      title={L(
        `Hesapsız deneme: yapay zekâ istekleri ve üretim ${t.limit} kez ücretsiz. Ücretsiz hesapla sınırsız.`,
        `Trying without an account: AI requests and production are free ${t.limit} times. Unlimited with a free account.`
      )}
    >
      <span className="trial-meter" aria-hidden>
        <i style={{ width: `${(left / t.limit) * 100}%` }} />
      </span>
      {left === 0 ? L('Deneme bitti · Ücretsiz kayıt ol', 'Tries used up · Sign up free') : L(`${left} deneme kaldı`, `${left} tries left`)}
    </button>
  )
}

/** Deneme hakkı bitmişken bir yapay zekâ ya da üretim isteği yapıldı */
export function TrialEnded({ state, onClose, onSignIn }: { state: AccountState; onClose: () => void; onSignIn: (mode: 'signIn' | 'signUp') => void }) {
  const limit = state.trial?.limit ?? GUEST_TRIAL
  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      icon={<Icon name="spark" size={18} />}
      title={L('Ücretsiz denemen bitti', 'Your free tries are used up')}
      sub={L(
        `Hesapsız ${limit} denemeyi kullandın. Ücretsiz bir hesapla sınırsız devam et: 30 saniye sürer, yaptıkların kaybolmaz.`,
        `You used the ${limit} tries without an account. Carry on without limits with a free account: it takes 30 seconds and nothing you made is lost.`
      )}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            {L('Şimdilik gezin', 'Just look around')}
          </button>
          <button className="btn" onClick={() => onSignIn('signIn')}>
            {L('Hesabım var', 'I have an account')}
          </button>
          <button className="btn primary" onClick={() => onSignIn('signUp')}>
            {L('Ücretsiz kayıt ol', 'Sign up free')}
          </button>
        </>
      }
    >
      <ul className="guest-perks">
        {accountPerks().map(([icon, text]) => (
          <li key={icon}>
            <Icon name={icon} size={14} />
            <span>{text}</span>
          </li>
        ))}
      </ul>
      <p className="dim small" style={{ margin: '12px 0 0' }}>
        {L(
          'Hesapsızken de her sayfayı gezebilir, projeni düzenleyip kaydedebilirsin; yalnızca yapay zekâ istekleri ve üretim hesap ister.',
          'Without an account you can still browse every page and edit and save your project; only AI requests and production need an account.'
        )}
      </p>
    </Modal>
  )
}

/** Giriş ekranı: hesapsız deneme ile ücretsiz hesap yan yana */
export function TrialCompare({ web }: { web: boolean }) {
  return (
    <div className="trial-compare">
      <div>
        <b>{L('Hesapsız', 'Without an account')}</b>
        <span>
          {web
            ? L(`Her sayfayı gez · bu tarayıcıda ${WEB_GUEST_PROJECTS} proje`, `Browse every page · ${WEB_GUEST_PROJECTS} project in this browser`)
            : L(`Her şeyi gez · ${GUEST_TRIAL} ücretsiz deneme`, `Browse everything · ${GUEST_TRIAL} free tries`)}
        </span>
      </div>
      <div className="hl">
        <b>{L('Ücretsiz hesap', 'Free account')}</b>
        <span>
          {web
            ? L('Sınırsız proje · bulut · masaüstünde üret', 'Unlimited projects · cloud · produce on desktop')
            : L('Sınırsız · bulut yedeği · web + masaüstü', 'Unlimited · cloud backup · web + desktop')}
        </span>
      </div>
    </div>
  )
}
