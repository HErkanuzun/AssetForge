// SPDX-License-Identifier: AGPL-3.0-only
// Ayarlar → Hesabım: ad, sayfa paylaşımı, anonim sayım, bulut yedeği, şifre, çıkış ve hesabı silme. Yöneticiye kullanıcı
// listesi ve kurulum özeti de görünür. Hesapsız kullanana hesabın ne kazandırdığı ve hesap açma / giriş düğmeleri.
import { CardHead } from './overlay'
import { useEffect, useState } from 'react'
import { L } from '../../../shared/i18n'
import { useStore } from '../store'
import { useAccount } from './AccountGate'
import AdminInstallsView from './AdminInstalls'
import AdminUsers from './AdminUsers'
import CloudCard from './CloudCard'
import RemoteCard from './RemoteCard'
import { accountPerks } from './Trial'
import { trialLeft } from '../../../shared/trial'
import { Icon } from './icons'
import { AsyncButton, Field, TextInput, Toggle } from './ui'

const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(L('tr-TR', 'en-GB'), { day: 'numeric', month: 'long', year: 'numeric' }) : '')

export default function AccountSettings() {
  const acct = useAccount()
  const { toast, saveNow } = useStore()
  const user = acct?.state.user
  const [name, setName] = useState(user?.name ?? '')
  const [password, setPassword] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  useEffect(() => setName(user?.name ?? ''), [user?.name])
  if (!acct) return null
  if (!user) return acct.state.status === 'guest' ? <GuestAccount /> : null
  const { state, setState } = acct
  const offline = state.status === 'offline'

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn()
      if (ok) toast(ok, 'ok')
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }

  return (
    <>
      <section className="card">
        <CardHead
          title={L('Hesabım', 'My account')}
          desc={
            <>
              {user.email}
              {user.createdAt ? L(` · ${day(user.createdAt)} tarihinden beri üye`, ` · member since ${day(user.createdAt)}`) : ''}
              {user.admin ? L(' · yönetici', ' · admin') : ''}
            </>
          }
        />
        {offline && (
          <div className="set-note small">
            {L(
              `Üyelik sunucusuna ulaşılamıyor: AssetForge ${state.offlineDaysLeft ?? 0} gün daha çevrimdışı açılır. Değişiklikler için internete bağlanın.`,
              `The account server cannot be reached: AssetForge keeps opening offline for ${state.offlineDaysLeft ?? 0} more days. Connect to the internet to make changes.`
            )}
          </div>
        )}
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <Field label={L('Ad', 'Name')}>
            <TextInput value={name} onChange={setName} />
          </Field>
          <AsyncButton
            disabled={offline || !name.trim() || name.trim() === user.name}
            onClick={() => run(async () => setState(await window.forge.account.update({ name })), L('Ad kaydedildi', 'Name saved'))}
          >
            {L('Kaydet', 'Save')}
          </AsyncButton>
        </div>
        <Field
          label={L('Kullanım paylaşımı', 'Usage sharing')}
          help={L(
            'Açıkken hangi sayfaları açtığınız (yalnızca sayfa adı ve zamanı) gönderilir. Kapatınca geçmiş sayfa kayıtlarınız da silinir. Açılış ve son görülme her hesapta tutulur.',
            'When on, which pages you open (only the page name and time) is sent. Turning it off also deletes your past page records. Opens and last seen are kept for every account.'
          )}
        >
          <Toggle
            value={user.usageStats}
            label={L('Hangi sayfaları açtığımı paylaş', 'Share which pages I open')}
            onChange={(v) => {
              if (!offline) void run(async () => setState(await window.forge.account.update({ usageStats: v })))
            }}
          />
        </Field>
        <AnonToggle />
        <p className="dim small">
          {L('Neyin saklandığı: ', 'What is stored: ')}
          <a href={state.privacyUrl} target="_blank" rel="noreferrer">
            {L('Gizlilik bildirimi', 'Privacy notice')}
          </a>
        </p>
      </section>

      <CloudCard offline={offline} />
      <RemoteCard offline={offline} />

      <section className="card">
        <CardHead title={L('Şifre ve oturum', 'Password and session')} />
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <Field label={L('Yeni şifre', 'New password')} help={L('En az 8 karakter', 'At least 8 characters')}>
            <TextInput type="password" value={password} onChange={setPassword} />
          </Field>
          <AsyncButton
            disabled={offline || password.length < 8}
            onClick={() =>
              run(
                async () => {
                  await window.forge.account.setPassword(password)
                  setPassword('')
                },
                L('Şifre değiştirildi', 'Password changed')
              )
            }
          >
            {L('Şifreyi değiştir', 'Change password')}
          </AsyncButton>
        </div>
        <div className="row wrap" style={{ marginTop: 6 }}>
          <AsyncButton
            onClick={() =>
              run(async () => {
                await saveNow().catch(() => undefined)
                setState(await window.forge.account.signOut())
              })
            }
          >
            {L('Çıkış yap', 'Sign out')}
          </AsyncButton>
          {!confirmDelete ? (
            <button className="btn ghost danger" disabled={offline} onClick={() => setConfirmDelete(true)}>
              {L('Hesabı sil…', 'Delete account…')}
            </button>
          ) : (
            <span className="row" style={{ gap: 8 }}>
              <span className="small">
                {L(
                  'Hesabınız, kullanım kayıtlarınız ve buluttaki projeleriniz kalıcı olarak silinir. Bu bilgisayardaki proje klasörleri kalır.',
                  'Your account, usage records and cloud projects are deleted for good. Project folders on this computer stay.'
                )}
              </span>
              <AsyncButton
                className="danger"
                onClick={() =>
                  run(async () => {
                    await saveNow().catch(() => undefined)
                    setState(await window.forge.account.remove())
                  })
                }
              >
                {L('Evet, sil', 'Yes, delete')}
              </AsyncButton>
              <button className="btn ghost" onClick={() => setConfirmDelete(false)}>
                {L('Vazgeç', 'Cancel')}
              </button>
            </span>
          )}
        </div>
      </section>

      {user.admin && <AdminInstallsView />}
      {user.admin && <AdminUsers />}
    </>
  )
}

/** Anonim kurulum sayımı: hesaplı ya da hesapsız, her kurulumda */
function AnonToggle() {
  const acct = useAccount()
  const { toast } = useStore()
  // Web sürümünde kurulum yok (ana süreç durumu göndermez)
  if (!acct || acct.state.anonStats === undefined) return null
  return (
    <Field
      label={L('Anonim kurulum sayımı', 'Anonymous install count')}
      help={L(
        'Açıkken günde bir kez bu kurulumun rastgele kimliği, AssetForge sürümü, işletim sistemi, arayüz dili ve hesapla mı açık olduğu gönderilir; ad, e-posta ve dosya gitmez. Kapatınca bu kurulumun sunucudaki kaydı ve ilk giriş yanıtları silinir.',
        'When on, once a day this install’s random id, AssetForge version, operating system, interface language and whether it is signed in are sent; no name, email or files. Turning it off deletes this install’s record and first-run answers from the server.'
      )}
    >
      <Toggle
        value={acct.state.anonStats !== false}
        label={L('Kaç kişinin kullandığını saymaya katıl', 'Count this install')}
        onChange={(v) =>
          void window.forge.account.setAnon(v).then(acct.setState, (e: Error) => {
            toast(e.message, 'error')
          })
        }
      />
    </Field>
  )
}

/** Hesapsız kullanırken: hesabın ne kazandırdığı, hesap açma / giriş ve anonim sayım */
function GuestAccount() {
  const acct = useAccount()
  if (!acct) return null
  const perks = accountPerks()
  const t = acct.state.trial
  return (
    <>
      <section className="card">
        <CardHead
          title={L('Hesabım', 'My account')}
          desc={L('Hesapsız deniyorsun: projelerin yalnız bu bilgisayarda.', 'You are trying AssetForge without an account: your projects live only on this computer.')}
        />
        {t && (
          <div className="trial-row">
            <span className="trial-meter big" aria-hidden>
              <i style={{ width: `${(trialLeft(t) / t.limit) * 100}%` }} />
            </span>
            <span className="small">
              {trialLeft(t) > 0
                ? L(
                    `${trialLeft(t)} / ${t.limit} ücretsiz deneme kaldı (yapay zekâ isteği ya da üretim başlatma). Gezinmek, düzenlemek ve kaydetmek sınırsız.`,
                    `${trialLeft(t)} / ${t.limit} free tries left (an AI request or starting production). Browsing, editing and saving are unlimited.`
                  )
                : L(
                    'Ücretsiz deneme hakların bitti. Yapay zekâ ve üretim için ücretsiz hesap aç; gezinmek, düzenlemek ve kaydetmek yine açık.',
                    'Your free tries are used up. Create a free account for AI and production; browsing, editing and saving stay open.'
                  )}
            </span>
          </div>
        )}
        <p className="small" style={{ margin: '0 0 8px' }}>
          {L('Ücretsiz bir hesapla:', 'With a free account:')}
        </p>
        <ul className="guest-perks">
          {perks.map(([icon, text]) => (
            <li key={icon}>
              <Icon name={icon} size={14} />
              <span>{text}</span>
            </li>
          ))}
        </ul>
        <div className="row wrap" style={{ marginTop: 12 }}>
          <button className="btn primary" onClick={() => acct.openSignIn('signUp')}>
            {L('Ücretsiz kayıt ol', 'Sign up free')}
          </button>
          <button className="btn ghost" onClick={() => acct.openSignIn('signIn')}>
            {L('Hesabım var, giriş yap', 'I have an account, sign in')}
          </button>
        </div>
      </section>
      <section className="card">
        <CardHead title={L('Gizlilik', 'Privacy')} />
        <AnonToggle />
        <p className="dim small">
          {L('Neyin gönderildiği: ', 'What is sent: ')}
          <a href={acct.state.privacyUrl} target="_blank" rel="noreferrer">
            {L('Gizlilik bildirimi', 'Privacy notice')}
          </a>
        </p>
      </section>
    </>
  )
}
