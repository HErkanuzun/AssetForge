// SPDX-License-Identifier: AGPL-3.0-only
// Üyelik kapısı: sunucu tanımlıysa uygulama giriş ekranıyla açılır. Giriş, kayıt, e-postadaki kodla doğrulama ve
// şifre sıfırlama burada; "Ücretsiz dene" de uygulamayı açar (her sayfa açık, yapay zekâ ve üretim GUEST_TRIAL kez;
// hak bitince TrialEnded penceresi ücretsiz hesap önerir). Giriş yapılınca ya da
// hesapsız devam edilince uygulamanın kendisi (StoreProvider + App) yüklenir. Asıl denetim ana süreçte: girişten önce
// yalnızca hesap, güncelleme ve tanılama işlemleri çalışır. Hesapsız kullanan sonradan uygulamanın içinden hesap açabilir.
import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { AccountResult, AccountState } from '../../../shared/types'
import { L } from '../../../shared/i18n'
import { ForgeMark, Icon } from './icons'
import { DOCS_URL } from '../../../shared/docs'
import { getLang } from '../../../shared/i18n'
import { BUILTIN_FEED, pickText, type NewsFeed, type NewsKind } from '../../../shared/news'
import WelcomeSurvey from './WelcomeSurvey'
import { TrialCompare, TrialEnded } from './Trial'
import { EVERYTHING } from '../cloud/tour'
import { bootDone } from '../boot'
import { readStart, type StartIntent } from '../cloud/startIntent'

/** Bu bilgisayarda (tarayıcıda) bir kez hesapla girildi: giriş ekranı "Giriş yap" ile açılır, yoksa "Ücretsiz kayıt ol" ile */
const HAD = 'forge.account.had'
const hadAccount = (): boolean => {
  try {
    return localStorage.getItem(HAD) === '1'
  } catch {
    return false
  }
}

interface AccountCtxValue {
  state: AccountState
  setState: (s: AccountState) => void
  /** Hesapsız kullanırken giriş / kayıt ekranını uygulamanın üstünde açar */
  openSignIn: (mode?: 'signIn' | 'signUp') => void
}
const AccountCtx = createContext<AccountCtxValue | null>(null)
/** Hesap durumu (üyelik kapalıysa required: false) */
export const useAccount = (): AccountCtxValue | null => useContext(AccountCtx)

export const accountOpen = (s: AccountState) => !s.required || s.status === 'signedIn' || s.status === 'offline' || s.status === 'checking' || s.status === 'guest'

export default function AccountGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AccountState | null>(null)
  const [failed, setFailed] = useState(false)
  const [asked, setAsked] = useState<'signIn' | 'signUp' | null>(null)
  const [trialEnded, setTrialEnded] = useState(false)
  const seenAsk = useRef<number | undefined>(undefined)
  const [start, setStart] = useState<StartIntent | null>(readStart)
  const [joining, setJoining] = useState(false)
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
  // Hesap açıldı ya da giriş yapıldı: uygulamanın üstündeki giriş ekranı kapanır
  const status = state?.status
  // Siteden "Ücretsiz kayıt ol" / "Hesapsız dene" ile gelindi: durum belli olunca bir kez uygulanır
  useEffect(() => {
    if (!start || !status || status === 'checking') return
    setStart(null)
    if (start === 'guest') {
      if (status === 'signedOut') {
        // Giriş ekranı hiç görünmeden hesapsız açılır
        setJoining(true)
        void window.forge.account
          .guest()
          .then(setState, () => undefined)
          .finally(() => setJoining(false))
      }
      return
    }
    // Hesapsız kullanırken kayıt / giriş ekranı uygulamanın üstünde açılır; çıkış yapılmışsa giriş ekranı zaten açık
    if (status === 'guest') setAsked(start === 'signin' ? 'signIn' : 'signUp')
  }, [start, status])
  useEffect(() => {
    if (status !== 'guest') {
      setAsked(null)
      setTrialEnded(false)
    }
    if (status === 'signedIn') {
      try {
        localStorage.setItem(HAD, '1')
      } catch {
        /* depolama kapalı */
      }
    }
  }, [status])
  // Deneme hakkı bitmişken yapay zekâ ya da üretim istendi: ücretsiz hesap penceresi (açılıştaki eski sayı sayılmaz)
  const ask = state?.trialAsk ?? 0
  useEffect(() => {
    if (seenAsk.current !== undefined && ask > seenAsk.current && status === 'guest') setTrialEnded(true)
    seenAsk.current = ask
  }, [ask, status])
  // Durum okunamadıysa uygulama açılır; girişin denetimi zaten ana süreçte
  if (failed) return <>{children}</>
  if (!state || joining || (start === 'guest' && state.status === 'signedOut')) return <div className="gate-loading">{<span className="spinner" />}</div>
  const open = accountOpen(state)
  // Web'den bağlananlar ana bilgisayarın hesabını görmez (durum 'off'); sorular yalnızca masaüstünde
  const survey = open && !!state.survey && state.required && !window.forge.isWeb && state.status !== 'checking'
  const signIn = (m?: 'signIn' | 'signUp') => {
    setTrialEnded(false)
    setAsked(m ?? 'signUp')
  }
  return (
    <AccountCtx.Provider value={{ state, setState, openSignIn: signIn }}>
      {open ? children : <SignIn state={state} onState={setState} initial={start === 'signup' ? 'signUp' : start === 'signin' || hadAccount() ? 'signIn' : 'signUp'} />}
      {open && state.status === 'guest' && asked && <SignIn state={state} onState={setState} initial={asked} onClose={() => setAsked(null)} />}
      {open && state.status === 'guest' && trialEnded && !asked && <TrialEnded state={state} onClose={() => setTrialEnded(false)} onSignIn={signIn} />}
      {survey && !asked && !trialEnded && <WelcomeSurvey guest={state.status === 'guest'} onDone={setState} />}
    </AccountCtx.Provider>
  )
}

type Mode = 'signIn' | 'signUp' | 'verify' | 'forgot' | 'reset'

function SignIn({
  state,
  onState,
  initial = 'signIn',
  onClose
}: {
  state: AccountState
  onState: (s: AccountState) => void
  initial?: 'signIn' | 'signUp'
  /** Hesapsız kullanırken uygulamanın üstünde açıldı: kapatılabilir, "Hesapsız devam et" gösterilmez */
  onClose?: () => void
}) {
  const [mode, setMode] = useState<Mode>(initial)
  // Web sürümü: giriş ekranı çizildi, açılış perdesi kalkar
  useEffect(() => bootDone(), [])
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
        setInfo(L(`${email} adresine bir sıfırlama kodu gönderdik`, `We sent a reset code to ${email}`, `我们已向 ${email} 发送重置验证码`))
        setMode('verify')
      })
    else void run(() => window.forge.account.setPassword(password))
  }

  const guest = () => run(async () => onState(await window.forge.account.guest()))

  const resend = () =>
    run(async () => {
      if (verifyKind === 'recovery') await window.forge.account.recover(email)
      else await window.forge.account.resend(email)
      setInfo(
        L(
          'Yeni bir kod gönderdik. Gelmediyse gereksiz (spam) klasörüne bakın.',
          'We sent a new code. If it does not arrive, check your spam folder.',
          '我们已发送新的验证码。如果没有收到，请检查垃圾邮件文件夹。'
        )
      )
    })

  const title = {
    signIn: L('Hesabınızla giriş yapın', 'Sign in to your account', '登录你的账号'),
    signUp: L('Ücretsiz hesap oluşturun', 'Create a free account', '创建免费账号'),
    verify: verifyKind === 'recovery' ? L('Şifre sıfırlama kodu', 'Password reset code', '重置密码验证码') : L('E-postanızı doğrulayın', 'Verify your email', '验证你的邮箱'),
    forgot: L('Şifremi unuttum', 'Forgot password', '忘记密码'),
    reset: L('Yeni şifre', 'New password', '新密码')
  }[mode]

  const lead = {
    signIn: L(
      'Kaldığın yerden devam et. Projelerin ve ayarların seni bekliyor.',
      'Pick up where you left off. Your projects and settings are waiting.',
      '接着上次的进度继续。你的项目和设置都在等你。'
    ),
    signUp: onClose
      ? L(
          'Sınırsız yapay zekâ ve üretim, buluta yedeklenen projeler. Ücretsiz, kart gerekmez; yaptıkların kaybolmaz.',
          'Unlimited AI and production, projects backed up to the cloud. Free, no card needed; nothing you made is lost.',
          'AI 与生成不设上限，项目备份到云端。免费，无需信用卡；你的作品不会丢失。'
        )
      : L(
          'Bir dakikada hazır: ücretsiz, açık kaynak, kart gerekmez. Bütün stüdyolar ve hatlar sınırsız.',
          'Ready in a minute: free, open source, no card needed. Every studio and pipeline, unlimited.',
          '一分钟即可上手：免费、开源，无需信用卡。所有创作工具与生成管线都不限次数。'
        ),
    verify: '',
    forgot: L('E-posta adresine bir sıfırlama kodu gönderelim.', 'We will send a reset code to your email address.', '我们会向你的邮箱发送重置验证码。'),
    reset: L('En az 8 karakterlik yeni bir şifre seç.', 'Choose a new password of at least 8 characters.', '请设置至少 8 个字符的新密码。')
  }[mode]

  return (
    <div className={`gate${onClose ? ' gate-over' : ''}`} role={onClose ? 'dialog' : undefined} aria-modal={onClose ? true : undefined}>
      <GateStory />
      <main className="gate-panel">
        <form className="gate-card" onSubmit={submit}>
          {onClose && (
            <button type="button" className="btn ghost small gate-close" onClick={onClose}>
              <Icon name="back" size={14} /> {L('Uygulamaya dön', 'Back to the app', '返回应用')}
            </button>
          )}
          <div className="gate-brand gate-brand-compact">
            <ForgeMark size={36} />
            <b>{L('AssetForge', 'AssetForge', '造物工坊')}</b>
          </div>
          {(mode === 'signIn' || mode === 'signUp') && (
            <div className="gate-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={mode === 'signIn'} className={mode === 'signIn' ? 'active' : ''} onClick={() => go('signIn')}>
                {L('Giriş yap', 'Sign in', '登录')}
              </button>
              <button type="button" role="tab" aria-selected={mode === 'signUp'} className={mode === 'signUp' ? 'active' : ''} onClick={() => go('signUp')}>
                {L('Ücretsiz kayıt ol', 'Sign up free', '免费注册')}
              </button>
            </div>
          )}
          <h1 className="gate-title">{title}</h1>
          {lead && <p className="gate-lead">{lead}</p>}
          {info && <div className="set-note plain small">{info}</div>}
          {error && (
            <div className="set-note warn small" role="alert">
              {error}
            </div>
          )}

          {mode === 'signUp' && (
            <label className="field">
              <span className="field-label">{L('Adınız', 'Your name', '你的名字')}</span>
              <input className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            </label>
          )}
          {(mode === 'signIn' || mode === 'signUp' || mode === 'forgot') && (
            <label className="field">
              <span className="field-label">{L('E-posta', 'Email', '邮箱')}</span>
              <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus={mode !== 'signUp'} />
            </label>
          )}
          {(mode === 'signIn' || mode === 'signUp' || mode === 'reset') && (
            <label className="field">
              <span className="field-label">{mode === 'reset' ? L('Yeni şifre', 'New password', '新密码') : L('Şifre', 'Password', '密码')}</span>
              <input
                className="input"
                type="password"
                autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus={mode === 'reset'}
              />
              {mode !== 'signIn' && <span className="field-help">{L('En az 8 karakter', 'At least 8 characters', '至少 8 个字符')}</span>}
            </label>
          )}
          {mode === 'verify' && (
            <>
              <p className="muted small">
                {L(`${email} adresine gelen e-postadaki 6 haneli kodu girin.`, `Enter the 6-digit code from the email sent to ${email}.`, `请输入发送到 ${email} 的邮件中的 6 位验证码。`)}{' '}
                {L(
                  'E-postada kod yerine bağlantı varsa: bağlantıya sağ tıklayıp adresini kopyalayın ve buraya yapıştırın.',
                  'If the email holds a link instead of a code: right-click the link, copy its address and paste it here.',
                  '如果邮件里是链接而不是验证码：右键点击链接，复制地址后粘贴到这里。'
                )}
              </p>
              <label className="field">
                <span className="field-label">{L('Kod ya da bağlantı', 'Code or link', '验证码或链接')}</span>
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
                    'Share which pages I open to help improve AssetForge (optional, can be turned off later in Settings)',
                    '分享我打开的页面，帮助改进造物工坊（可选，之后可在设置中关闭）'
                  )}
                </span>
              </label>
              <details className="gate-privacy small">
                <summary>{L('Hesabım için neler saklanır?', 'What is stored for my account?', '我的账号会保存哪些信息？')}</summary>
                {L(
                  'Hesabınız için e-posta adresiniz, adınız, kayıt ve son giriş zamanınız, AssetForge sürümünüz, işletim sisteminiz ve arayüz diliniz saklanır. Bulut yedeği açıkken (Ayarlar → Hesabım’dan kapatılabilir) proje dosyanız ve tercihleriniz yalnız sizin görebileceğiniz şekilde hesabınıza kaydedilir. API anahtarları, token’lar, klasör yolları ve model / görsel / ses dosyaları hiç gönderilmez. ',
                  'For your account we store your email address, name, sign-up and last sign-in time, AssetForge version, operating system and interface language. While cloud backup is on (you can turn it off in Settings → My account), your project file and preferences are saved to your account where only you can see them. API keys, tokens, folder paths and model / image / sound files are never sent. ',
                  '我们会为你的账号保存邮箱、姓名、注册时间、最近登录时间、造物工坊版本、操作系统和界面语言。开启云备份时（可在设置 → 我的账号中关闭），项目文件和偏好设置会保存到你的账号中，只有你自己可见。API 密钥、令牌、文件夹路径以及模型、图像、音频文件绝不会发送。'
                )}
                <a href={state.privacyUrl} target="_blank" rel="noreferrer">
                  {L('Gizlilik bildirimi', 'Privacy notice', '隐私声明')}
                </a>
              </details>
            </>
          )}

          <button className="btn primary gate-submit" type="submit" disabled={busy}>
            {busy && <span className="spinner" />}
            {
              {
                signIn: L('Giriş yap', 'Sign in', '登录'),
                signUp: L('Ücretsiz kayıt ol', 'Sign up free', '免费注册'),
                verify: L('Doğrula', 'Verify', '验证'),
                forgot: L('Sıfırlama kodu gönder', 'Send reset code', '发送重置验证码'),
                reset: L('Şifreyi kaydet ve giriş yap', 'Save password and sign in', '保存密码并登录')
              }[mode]
            }
          </button>
          {/* E-postada kod yerine bağlantı geldiyse: tıklayınca adres doğrulanır, girilen şifreyle giriş yapılır */}
          {mode === 'verify' && verifyKind === 'signup' && password && (
            <button type="button" className="btn ghost gate-submit" disabled={busy} onClick={() => void run(() => window.forge.account.signIn(email, password))}>
              {L('E-postadaki bağlantıya tıkladım, giriş yap', 'I clicked the link in the email, sign me in', '我已点击邮件中的链接，帮我登录')}
            </button>
          )}

          <div className="gate-links small">
            {mode === 'signIn' && (
              <button type="button" className="link" onClick={() => go('forgot')}>
                {L('Şifremi unuttum', 'Forgot password', '忘记密码')}
              </button>
            )}
            {mode === 'verify' && (
              <button type="button" className="link" disabled={busy} onClick={() => void resend()}>
                {L('Kodu yeniden gönder', 'Send the code again', '重新发送验证码')}
              </button>
            )}
            {(mode === 'verify' || mode === 'forgot' || mode === 'reset') && (
              <button type="button" className="link" onClick={() => go('signIn')}>
                {L('Girişe dön', 'Back to sign in', '返回登录')}
              </button>
            )}
          </div>
          {!onClose && (mode === 'signIn' || mode === 'signUp') && (
            <div className="gate-guest">
              <span className="gate-or small">{L('ya da', 'or', '或')}</span>
              <TrialCompare web={!!window.forge.isCloud} />
              <button type="button" className="btn ghost gate-submit" disabled={busy} onClick={() => void guest()}>
                {L('Hesapsız ücretsiz dene', 'Try it free without an account', '无需账号，免费试用')}
              </button>
              <p className="dim small">
                {window.forge.isCloud
                  ? L(
                      'Her sayfayı gez; projen bu tarayıcıda kalır, sunucuya hiçbir şey gitmez. Ücretsiz hesap açınca buluta taşınır; masaüstündeki AssetForge’a üretim göndermek de hesapla olur.',
                      'Browse every page; your project stays in this browser and nothing is sent to the server. A free account moves it to the cloud; sending production to AssetForge on your desktop also needs an account.',
                      '浏览所有页面；项目只保存在这个浏览器中，不会向服务器发送任何内容。创建免费账号后即可迁移到云端；要向桌面端的造物工坊发送生成任务，也需要账号。'
                    )
                  : L(
                      'Her sayfayı ve stüdyoyu gez; yapay zekâ ve üretimi ücretsiz dene. Hak bitince ücretsiz hesapla sınırsız devam edersin, yaptıkların kaybolmaz. Hesapsızken yalnızca bu kurulumun anonim sayımı gider (rastgele kimlik, sürüm, sistem, dil; ad ve e-posta yok, Ayarlar’dan kapatılır).',
                      'Browse every page and studio and try AI and production for free. When the tries run out, carry on without limits with a free account; nothing you made is lost. Without an account only an anonymous count of this install is sent (a random id, version, system, language; no name or email; turn it off in Settings).',
                      '浏览所有页面和创作工具，免费试用 AI 与生成功能。试用次数用完后，可以用免费账号继续无限制使用，你的作品不会丢失。不登录时只会发送本安装的匿名统计（随机 ID、版本、系统、语言；不含姓名和邮箱；可在设置中关闭）。'
                    )}{' '}
                <a href={state.privacyUrl} target="_blank" rel="noreferrer">
                  {L('Gizlilik', 'Privacy', '隐私')}
                </a>
              </p>
            </div>
          )}
          <p className="gate-trust small">
            <Icon name="check" size={12} />{' '}
            {window.forge.isCloud
              ? L('Üretilen dosyalar kendi bilgisayarında kalır', 'Produced files stay on your own computer', '生成的文件保存在你自己的电脑上')
              : L('Anahtarların ve dosyaların bu bilgisayarda kalır', 'Your keys and files stay on this computer', '密钥和文件都保存在这台电脑上')}
          </p>
        </form>
      </main>
    </div>
  )
}

const REPO_URL = 'https://github.com/HErkanuzun/AssetForge'

const KIND_LABEL = (k: NewsKind): string => ({ news: L('Yenilik', 'New', '新闻'), promo: L('Kampanya', 'Offer', '优惠'), event: L('Etkinlik', 'Event', '活动'), tip: L('İpucu', 'Tip', '提示') })[k]

/** Giriş ekranının sol yarısı: ne olduğu, ne yaptığı, duyurular (siteden) ve planlar */
function GateStory() {
  const [feed, setFeed] = useState<NewsFeed>(BUILTIN_FEED)
  const [version, setVersion] = useState('')
  const [at, setAt] = useState(0)
  const hover = useRef(false)
  const lang = getLang()
  useEffect(() => {
    let alive = true
    window.forge.account.news().then(
      (f) => alive && (f.items.length || f.plans.length) && setFeed(f),
      () => undefined
    )
    window.forge.update.state().then(
      (u) => alive && setVersion(u.current),
      () => undefined
    )
    return () => {
      alive = false
    }
  }, [])
  const items = feed.items
  // Duyurular kendiliğinden döner; fare üstündeyken ya da hareket azaltılmışsa durur
  useEffect(() => {
    if (items.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => !hover.current && setAt((i) => (i + 1) % items.length), 8000)
    return () => clearInterval(t)
  }, [items.length])
  const item = items[at % Math.max(1, items.length)]
  const features: { icon: Parameters<typeof Icon>[0]['name']; title: string; text: string }[] = [
    {
      icon: 'chat',
      title: L('Anlat', 'Describe', '描述'),
      text: L('Atölye’de oyununun neye ihtiyacı olduğunu yaz; bir plana dönüşsün.', 'Tell the Workshop what your game needs; it becomes a plan.', '告诉工作台你的游戏需要什么，它会整理成一份方案。')
    },
    {
      icon: 'flow',
      title: L('Üret', 'Generate', '生成'),
      text: L(
        'Her parça seçtiğin araca gider: bulut, yerel model ya da ComfyUI.',
        'Each part goes to the tool you choose: hosted, local or ComfyUI.',
        '每个部分都会交给所选工具：云端托管、本地或 ComfyUI。'
      )
    },
    {
      icon: 'gauge',
      title: L('Denetle', 'Check', '检查'),
      text: L('Sonuçlar Proje Kitabı’na göre puanlanır; tutmayan durdurulur.', 'Results are scored against your Project Bible; misses are stopped.', '结果会对照项目设定集评分，不达标的内容会被拦下。')
    },
    {
      icon: 'cube',
      title: L('Teslim et', 'Deliver', '交付'),
      text: L(
        'Oyuna hazır asset’ler Unreal Engine 5’te doğru klasörlerde.',
        'Game-ready assets land in the right folders in Unreal Engine 5.',
        '可直接用于游戏的资产会归入 Unreal Engine 5 的对应文件夹。'
      )
    }
  ]
  return (
    <aside className="gate-story">
      <header className="gate-brand">
        <ForgeMark size={40} />
        <div>
          <b>{L('AssetForge', 'AssetForge', '造物工坊')}</b>
          <span>{L('Yapay zekâ destekli oyun üretim stüdyosu', 'AI-assisted game production studio', 'AI 辅助的游戏制作工坊')}</span>
        </div>
      </header>

      <div className="gate-hero">
        <h1>
          {L('Oyununun neye ihtiyacı olduğunu anlat.', 'Describe what your game needs.', '描述你的游戏需要什么。')}
          <em>{L('Gerisini AssetForge üretsin.', 'AssetForge makes the rest.', '其余交给造物工坊。')}</em>
        </h1>
        <p>
          {L(
            'Planlar, seçtiğin yapay zekâ araçlarıyla üretir, kalitesini denetler ve oyuna hazır halde Unreal Engine’e teslim eder. Modeller, dokular, ses, müzik, hareket, VFX ve arayüz tek bir yerde.',
            'It plans, generates with the AI tools you choose, checks the quality and delivers game-ready results into Unreal Engine. Models, textures, sound, music, motion, VFX and UI in one place.',
            '它会规划，用你选择的 AI 工具生成，检查质量，并把可直接用于游戏的结果交付到 Unreal Engine。模型、纹理、声音、音乐、动作、VFX 和 UI 全都集中在一处。'
          )}
        </p>
      </div>

      <ol className="gate-features">
        {features.map((f, i) => (
          <li key={f.title} style={{ animationDelay: `${0.08 * i + 0.1}s` }}>
            <span className="gate-feat-icon">
              <Icon name={f.icon} size={16} />
            </span>
            <b>{f.title}</b>
            <span>{f.text}</span>
          </li>
        ))}
      </ol>

      <section className="gate-all">
        <b>{L('Ücretsiz hesapta hepsi açık', 'All included in the free account', '免费账号全部可用')}</b>
        <ul>
          {EVERYTHING.map((x) => (
            <li key={x.label}>
              <Icon name={x.icon} size={12} />
              {x.label}
            </li>
          ))}
        </ul>
      </section>

      {item && (
        <section className="gate-news" aria-live="polite" onMouseEnter={() => (hover.current = true)} onMouseLeave={() => (hover.current = false)}>
          <div className="gate-news-item" key={item.id}>
            <span className={`gate-tag k-${item.kind}`}>{KIND_LABEL(item.kind)}</span>
            <b>{pickText(item.title, lang)}</b>
            <p>{pickText(item.body, lang)}</p>
            {item.url && (
              <a className="gate-news-cta" href={item.url} target="_blank" rel="noreferrer">
                {pickText(item.cta, lang) || L('Ayrıntılar', 'Learn more', '了解更多')} →
              </a>
            )}
          </div>
          {items.length > 1 && (
            <div className="gate-dots" role="tablist" aria-label={L('Duyurular', 'Announcements', '公告')}>
              {items.map((x, i) => (
                <button
                  key={x.id}
                  type="button"
                  role="tab"
                  aria-selected={i === at % items.length}
                  aria-label={pickText(x.title, lang)}
                  className={i === at % items.length ? 'on' : ''}
                  onClick={() => setAt(i)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {feed.plans.length > 0 && (
        <section className={`gate-plans${feed.plans.length === 1 ? ' solo' : ''}`}>
          {feed.plans.map((p) => (
            <div key={p.id} className={`gate-plan${p.highlight ? ' hl' : ''}`}>
              <div className="gate-plan-head">
                <b>{pickText(p.name, lang)}</b>
                {p.price && <span className="gate-price">{pickText(p.price, lang)}</span>}
              </div>
              {p.note && <p className="gate-plan-note">{pickText(p.note, lang)}</p>}
              <ul>
                {p.features.map((f, i) => (
                  <li key={i}>
                    <Icon name="check" size={12} />
                    {pickText(f, lang)}
                  </li>
                ))}
              </ul>
              {p.url && (
                <a className="btn ghost small" href={p.url} target="_blank" rel="noreferrer">
                  {pickText(p.cta, lang) || L('İncele', 'See more', '查看更多')}
                </a>
              )}
            </div>
          ))}
        </section>
      )}

      <footer className="gate-foot">
        {version && <span>v{version}</span>}
        <span>{L('Açık kaynak · AGPL-3.0', 'Open source · AGPL-3.0', '开源 · AGPL-3.0')}</span>
        <a href={`${DOCS_URL}${lang}/guide/`} target="_blank" rel="noreferrer">
          {L('Belgeler', 'Docs', '文档')}
        </a>
        <a href={REPO_URL} target="_blank" rel="noreferrer">
          GitHub
        </a>
      </footer>
    </aside>
  )
}
