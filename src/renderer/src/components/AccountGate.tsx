// SPDX-License-Identifier: AGPL-3.0-only
// Üyelik kapısı: sunucu tanımlıysa uygulama giriş yapılmadan açılmaz. Giriş, kayıt, e-postadaki kodla doğrulama ve
// şifre sıfırlama burada; giriş yapılınca uygulamanın kendisi (StoreProvider + App) yüklenir. Asıl denetim ana süreçte:
// girişten önce yalnızca hesap, güncelleme ve tanılama işlemleri çalışır.
import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { AccountResult, AccountState } from '../../../shared/types'
import { L } from '../../../shared/i18n'
import { ForgeMark } from './icons'

interface AccountCtxValue {
  state: AccountState
  setState: (s: AccountState) => void
}
const AccountCtx = createContext<AccountCtxValue | null>(null)
/** Hesap durumu (üyelik kapalıysa required: false) */
export const useAccount = (): AccountCtxValue | null => useContext(AccountCtx)

export const accountOpen = (s: AccountState) => !s.required || s.status === 'signedIn' || s.status === 'offline' || s.status === 'checking'

export default function AccountGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AccountState | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    window.forge.account
      .state()
      .then((s) => alive && setState(s))
      .catch(() => alive && setFailed(true))
    const off = window.forge.account.onState((s) => setState(s))
    return () => {
      alive = false
      off()
    }
  }, [])
  // Durum okunamadıysa uygulama açılır; girişin denetimi zaten ana süreçte
  if (failed) return <>{children}</>
  if (!state) return <div className="gate-loading">{<span className="spinner" />}</div>
  return <AccountCtx.Provider value={{ state, setState }}>{accountOpen(state) ? children : <SignIn state={state} onState={setState} />}</AccountCtx.Provider>
}

type Mode = 'signIn' | 'signUp' | 'verify' | 'forgot' | 'reset'

function SignIn({ state, onState }: { state: AccountState; onState: (s: AccountState) => void }) {
  const [mode, setMode] = useState<Mode>('signIn')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [usage, setUsage] = useState(false)
  const [code, setCode] = useState('')
  const [verifyKind, setVerifyKind] = useState<'signup' | 'recovery'>('signup')
  const [error, setError] = useState('')
  const [info, setInfo] = useState(state.notice ?? '')
  const [busy, setBusy] = useState(false)

  const go = (m: Mode) => {
    setMode(m)
    setError('')
    if (m !== 'verify' && m !== 'reset') setInfo('')
    if (m !== 'reset') setPassword('')
  }

  const run = async (fn: () => Promise<AccountResult | void>) => {
    setBusy(true)
    setError('')
    try {
      const r = await fn()
      if (r) {
        if (r.info) setInfo(r.info)
        if (r.next === 'verify') {
          setVerifyKind('signup')
          setCode('')
          setMode('verify')
        } else if (r.next === 'reset') {
          setPassword('')
          setMode('reset')
        }
        onState(r.state)
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (mode === 'signIn') void run(() => window.forge.account.signIn(email, password))
    else if (mode === 'signUp') void run(() => window.forge.account.signUp({ name, email, password, usageStats: usage }))
    else if (mode === 'verify') void run(() => window.forge.account.verify(email, code, verifyKind))
    else if (mode === 'forgot')
      void run(async () => {
        await window.forge.account.recover(email)
        setVerifyKind('recovery')
        setCode('')
        setInfo(L(`${email} adresine bir sıfırlama kodu gönderdik`, `We sent a reset code to ${email}`))
        setMode('verify')
      })
    else void run(() => window.forge.account.setPassword(password))
  }

  const resend = () =>
    run(async () => {
      if (verifyKind === 'recovery') await window.forge.account.recover(email)
      else await window.forge.account.resend(email)
      setInfo(L('Yeni bir kod gönderdik. Gelmediyse gereksiz (spam) klasörüne bakın.', 'We sent a new code. If it does not arrive, check your spam folder.'))
    })

  const title = {
    signIn: L('Hesabınızla giriş yapın', 'Sign in to your account'),
    signUp: L('Ücretsiz hesap oluşturun', 'Create a free account'),
    verify: verifyKind === 'recovery' ? L('Şifre sıfırlama kodu', 'Password reset code') : L('E-postanızı doğrulayın', 'Verify your email'),
    forgot: L('Şifremi unuttum', 'Forgot password'),
    reset: L('Yeni şifre', 'New password')
  }[mode]

  return (
    <div className="gate">
      <form className="gate-card" onSubmit={submit}>
        <div className="gate-brand">
          <ForgeMark size={44} />
          <div>
            <b>AssetForge</b>
            <span className="muted small">{L('Oyun asset fabrikası', 'Game asset factory')}</span>
          </div>
        </div>
        {(mode === 'signIn' || mode === 'signUp') && (
          <div className="gate-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={mode === 'signIn'} className={mode === 'signIn' ? 'active' : ''} onClick={() => go('signIn')}>
              {L('Giriş yap', 'Sign in')}
            </button>
            <button type="button" role="tab" aria-selected={mode === 'signUp'} className={mode === 'signUp' ? 'active' : ''} onClick={() => go('signUp')}>
              {L('Kayıt ol', 'Sign up')}
            </button>
          </div>
        )}
        <h1 className="gate-title">{title}</h1>
        {info && <div className="set-note plain small">{info}</div>}
        {error && (
          <div className="set-note warn small" role="alert">
            {error}
          </div>
        )}

        {mode === 'signUp' && (
          <label className="field">
            <span className="field-label">{L('Adınız', 'Your name')}</span>
            <input className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </label>
        )}
        {(mode === 'signIn' || mode === 'signUp' || mode === 'forgot') && (
          <label className="field">
            <span className="field-label">{L('E-posta', 'Email')}</span>
            <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus={mode !== 'signUp'} />
          </label>
        )}
        {(mode === 'signIn' || mode === 'signUp' || mode === 'reset') && (
          <label className="field">
            <span className="field-label">{mode === 'reset' ? L('Yeni şifre', 'New password') : L('Şifre', 'Password')}</span>
            <input
              className="input"
              type="password"
              autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus={mode === 'reset'}
            />
            {mode !== 'signIn' && <span className="field-help">{L('En az 8 karakter', 'At least 8 characters')}</span>}
          </label>
        )}
        {mode === 'verify' && (
          <>
            <p className="muted small">
              {L(`${email} adresine gelen e-postadaki 6 haneli kodu girin.`, `Enter the 6-digit code from the email sent to ${email}.`)}{' '}
              {L(
                'E-postada kod yerine bağlantı varsa: bağlantıya sağ tıklayıp adresini kopyalayın ve buraya yapıştırın.',
                'If the email holds a link instead of a code: right-click the link, copy its address and paste it here.'
              )}
            </p>
            <label className="field">
              <span className="field-label">{L('Kod ya da bağlantı', 'Code or link')}</span>
              <input
                className={`input${/^https?:/i.test(code) ? '' : ' gate-code'}`}
                autoComplete="one-time-code"
                maxLength={2048}
                spellCheck={false}
                value={code}
                onChange={(e) => {
                  const v = e.target.value.trim()
                  setCode(/^https?:/i.test(v) ? v : e.target.value.replace(/[^\d\s]/g, ''))
                }}
                autoFocus
              />
            </label>
          </>
        )}
        {mode === 'signUp' && (
          <>
            <label className="gate-check">
              <input type="checkbox" checked={usage} onChange={(e) => setUsage(e.target.checked)} />
              <span>
                {L(
                  'AssetForge’u geliştirmek için hangi sayfaları açtığımı paylaş (isteğe bağlı, sonra Ayarlar’dan kapatılabilir)',
                  'Share which pages I open to help improve AssetForge (optional, can be turned off later in Settings)'
                )}
              </span>
            </label>
            <p className="dim small gate-privacy">
              {L(
                'Hesabınız için e-posta adresiniz, adınız, kayıt ve son giriş zamanınız, AssetForge sürümünüz, işletim sisteminiz ve arayüz diliniz saklanır. Bulut yedeği açıkken (Ayarlar → Hesabım’dan kapatılabilir) proje dosyanız ve tercihleriniz yalnız sizin görebileceğiniz şekilde hesabınıza kaydedilir. API anahtarları, token’lar, klasör yolları ve model / görsel / ses dosyaları hiç gönderilmez. ',
                'For your account we store your email address, name, sign-up and last sign-in time, AssetForge version, operating system and interface language. While cloud backup is on (you can turn it off in Settings → My account), your project file and preferences are saved to your account where only you can see them. API keys, tokens, folder paths and model / image / sound files are never sent. '
              )}
              <a href={state.privacyUrl} target="_blank" rel="noreferrer">
                {L('Gizlilik bildirimi', 'Privacy notice')}
              </a>
            </p>
          </>
        )}

        <button className="btn primary gate-submit" type="submit" disabled={busy}>
          {busy && <span className="spinner" />}
          {
            {
              signIn: L('Giriş yap', 'Sign in'),
              signUp: L('Hesap oluştur', 'Create account'),
              verify: L('Doğrula', 'Verify'),
              forgot: L('Sıfırlama kodu gönder', 'Send reset code'),
              reset: L('Şifreyi kaydet ve giriş yap', 'Save password and sign in')
            }[mode]
          }
        </button>
        {/* E-postada kod yerine bağlantı geldiyse: tıklayınca adres doğrulanır, girilen şifreyle giriş yapılır */}
        {mode === 'verify' && verifyKind === 'signup' && password && (
          <button type="button" className="btn ghost gate-submit" disabled={busy} onClick={() => void run(() => window.forge.account.signIn(email, password))}>
            {L('E-postadaki bağlantıya tıkladım, giriş yap', 'I clicked the link in the email, sign me in')}
          </button>
        )}

        <div className="gate-links small">
          {mode === 'signIn' && (
            <button type="button" className="link" onClick={() => go('forgot')}>
              {L('Şifremi unuttum', 'Forgot password')}
            </button>
          )}
          {mode === 'verify' && (
            <button type="button" className="link" disabled={busy} onClick={() => void resend()}>
              {L('Kodu yeniden gönder', 'Send the code again')}
            </button>
          )}
          {(mode === 'verify' || mode === 'forgot' || mode === 'reset') && (
            <button type="button" className="link" onClick={() => go('signIn')}>
              {L('Girişe dön', 'Back to sign in')}
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
