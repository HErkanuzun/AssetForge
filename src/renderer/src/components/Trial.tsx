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
  [
    'bolt',
    L('Sınırsız yapay zekâ ve üretim: kendi anahtarların ya da yerel modellerle', 'Unlimited AI and production: with your own keys or local models', 'AI 与生成不限次数：用你自己的密钥或本地模型')
  ],
  [
    'cloud',
    L(
      'Projelerin buluta yedeklenir, başka bilgisayarda kaldığın yerden devam edersin',
      'Your projects are backed up to the cloud; carry on from another computer',
      '项目会自动备份到云端，换台电脑也能接着做'
    )
  ],
  ['monitor', L('Web’de tasarla, kendi bilgisayarında üret', 'Design on the web, produce on your own computer', '在网页上设计，在自己的电脑上生成')],
  [
    'check',
    L('Ücretsiz, kart gerekmez; anahtarların ve dosyaların bu bilgisayarda kalır', 'Free, no card needed; your keys and files stay on this computer', '免费，无需银行卡；密钥和文件都保存在这台电脑上')
  ]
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
        title={L('Projelerin bu tarayıcıda; hesapla buluta taşınır', 'Your projects are in this browser; an account moves them to the cloud', '项目保存在此浏览器中；登录账号后可迁移到云端')}
      >
        <Icon name="user" size={13} />
        {L('Ücretsiz kayıt ol', 'Sign up free', '免费注册')}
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
        `Trying without an account: AI requests and production are free ${t.limit} times. Unlimited with a free account.`,
        `无账号试用：AI 请求和生成可免费使用 ${t.limit} 次。注册免费账号后不限次数。`
      )}
    >
      <span className="trial-meter" aria-hidden>
        <i style={{ width: `${(left / t.limit) * 100}%` }} />
      </span>
      {left === 0 ? L('Deneme bitti · Ücretsiz kayıt ol', 'Tries used up · Sign up free', '试用次数已用完 · 免费注册') : L(`${left} deneme kaldı`, `${left} tries left`, `剩余 ${left} 次试用`)}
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
      title={L('Ücretsiz denemen bitti', 'Your free tries are used up', '免费试用次数已用完')}
      sub={L(
        `Hesapsız ${limit} denemeyi kullandın. Ücretsiz bir hesapla sınırsız devam et: 30 saniye sürer, yaptıkların kaybolmaz.`,
        `You used the ${limit} tries without an account. Carry on without limits with a free account: it takes 30 seconds and nothing you made is lost.`,
        `你已在无账号状态下用了 ${limit} 次试用。注册免费账号即可继续，不限次数：只需 30 秒，已制作的内容不会丢失。`
      )}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            {L('Şimdilik gezin', 'Just look around', '先随便看看')}
          </button>
          <button className="btn" onClick={() => onSignIn('signIn')}>
            {L('Hesabım var', 'I have an account', '我有账号')}
          </button>
          <button className="btn primary" onClick={() => onSignIn('signUp')}>
            {L('Ücretsiz kayıt ol', 'Sign up free', '免费注册')}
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
          'Without an account you can still browse every page and edit and save your project; only AI requests and production need an account.',
          '没有账号也可以浏览所有页面，编辑并保存项目；只有 AI 请求和生成需要账号。'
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
        <b>{L('Hesapsız', 'Without an account', '不使用账号')}</b>
        <span>
          {web
            ? L(
                `Her sayfayı gez · bu tarayıcıda ${WEB_GUEST_PROJECTS} proje`,
                `Browse every page · ${WEB_GUEST_PROJECTS} project in this browser`,
                `浏览所有页面 · 此浏览器中可建 ${WEB_GUEST_PROJECTS} 个项目`
              )
            : L(`Her şeyi gez · ${GUEST_TRIAL} ücretsiz deneme`, `Browse everything · ${GUEST_TRIAL} free tries`, `浏览所有页面 · ${GUEST_TRIAL} 次免费试用`)}
        </span>
      </div>
      <div className="hl">
        <b>{L('Ücretsiz hesap', 'Free account', '免费账号')}</b>
        <span>
          {web
            ? L('Sınırsız proje · bulut · masaüstünde üret', 'Unlimited projects · cloud · produce on desktop', '项目不限 · 云端 · 桌面端生成')
            : L('Sınırsız · bulut yedeği · web + masaüstü', 'Unlimited · cloud backup · web + desktop', '不限次数 · 云备份 · 网页 + 桌面端')}
        </span>
      </div>
    </div>
  )
}
