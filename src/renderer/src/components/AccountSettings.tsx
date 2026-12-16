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

const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(L('tr-TR', 'en-GB', 'zh-CN'), { day: 'numeric', month: 'long', year: 'numeric' }) : '')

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
          title={L('Hesabım', 'My account', '我的账号')}
          desc={
            <>
              {user.email}
              {user.createdAt ? L(` · ${day(user.createdAt)} tarihinden beri üye`, ` · member since ${day(user.createdAt)}`, ` · 自 ${day(user.createdAt)} 起成为会员`) : ''}
              {user.admin ? L(' · yönetici', ' · admin', ' · 管理员') : ''}
            </>
          }
        />
        {offline && (
          <div className="set-note small">
            {L(
              `Üyelik sunucusuna ulaşılamıyor: AssetForge ${state.offlineDaysLeft ?? 0} gün daha çevrimdışı açılır. Değişiklikler için internete bağlanın.`,
              `The account server cannot be reached: AssetForge keeps opening offline for ${state.offlineDaysLeft ?? 0} more days. Connect to the internet to make changes.`,
              `无法连接到账号服务器：造物工坊仍可离线使用 ${state.offlineDaysLeft ?? 0} 天。如需修改，请连接互联网。`
            )}
          </div>
        )}
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <Field label={L('Ad', 'Name', '名称')}>
            <TextInput value={name} onChange={setName} />
          </Field>
          <AsyncButton
            disabled={offline || !name.trim() || name.trim() === user.name}
            onClick={() => run(async () => setState(await window.forge.account.update({ name })), L('Ad kaydedildi', 'Name saved', '名称已保存'))}
          >
            {L('Kaydet', 'Save', '保存')}
          </AsyncButton>
        </div>
        <Field
          label={L('Kullanım paylaşımı', 'Usage sharing', '使用情况分享')}
          help={L(
            'Açıkken hangi sayfaları açtığınız (yalnızca sayfa adı ve zamanı) gönderilir. Kapatınca geçmiş sayfa kayıtlarınız da silinir. Açılış ve son görülme her hesapta tutulur.',
            'When on, which pages you open (only the page name and time) is sent. Turning it off also deletes your past page records. Opens and last seen are kept for every account.',
            '开启后，会上传你打开了哪些页面（仅页面名称和时间）。关闭后，还会删除你过去的页面记录。每个账号都会保留启动记录和最后在线时间。'
          )}
        >
          <Toggle
            value={user.usageStats}
            label={L('Hangi sayfaları açtığımı paylaş', 'Share which pages I open', '分享我打开的页面')}
            onChange={(v) => {
              if (!offline) void run(async () => setState(await window.forge.account.update({ usageStats: v })))
            }}
          />
        </Field>
        <AnonToggle />
        <p className="dim small">
          {L('Neyin saklandığı: ', 'What is stored: ', '存储的内容：')}
          <a href={state.privacyUrl} target="_blank" rel="noreferrer">
            {L('Gizlilik bildirimi', 'Privacy notice', '隐私声明')}
          </a>
        </p>
      </section>

      <CloudCard offline={offline} />
      <RemoteCard offline={offline} />

      <section className="card">
        <CardHead title={L('Şifre ve oturum', 'Password and session', '密码和会话')} />
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <Field label={L('Yeni şifre', 'New password', '新密码')} help={L('En az 8 karakter', 'At least 8 characters', '至少 8 个字符')}>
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
                L('Şifre değiştirildi', 'Password changed', '密码已更改')
              )
            }
          >
            {L('Şifreyi değiştir', 'Change password', '更改密码')}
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
            {L('Çıkış yap', 'Sign out', '退出登录')}
          </AsyncButton>
          {!confirmDelete ? (
            <button className="btn ghost danger" disabled={offline} onClick={() => setConfirmDelete(true)}>
              {L('Hesabı sil…', 'Delete account…', '删除账号…')}
            </button>
          ) : (
            <span className="row" style={{ gap: 8 }}>
              <span className="small">
                {L(
                  'Hesabınız, kullanım kayıtlarınız ve buluttaki projeleriniz kalıcı olarak silinir. Bu bilgisayardaki proje klasörleri kalır.',
                  'Your account, usage records and cloud projects are deleted for good. Project folders on this computer stay.',
                  '你的账号、使用记录和云端项目将被永久删除。此电脑上的项目文件夹会保留。'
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
                {L('Evet, sil', 'Yes, delete', '确认删除')}
              </AsyncButton>
              <button className="btn ghost" onClick={() => setConfirmDelete(false)}>
                {L('Vazgeç', 'Cancel', '取消')}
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
      label={L('Anonim kurulum sayımı', 'Anonymous install count', '匿名安装统计')}
      help={L(
        'Açıkken günde bir kez bu kurulumun rastgele kimliği, AssetForge sürümü, işletim sistemi, arayüz dili ve hesapla mı açık olduğu gönderilir; ad, e-posta ve dosya gitmez. Kapatınca bu kurulumun sunucudaki kaydı ve ilk giriş yanıtları silinir.',
        'When on, once a day this install’s random id, AssetForge version, operating system, interface language and whether it is signed in are sent; no name, email or files. Turning it off deletes this install’s record and first-run answers from the server.',
        '开启后，每天会发送一次本安装的随机 ID、造物工坊版本、操作系统、界面语言以及是否已登录；不会发送姓名、电子邮箱或文件。关闭后，会删除服务器上本安装的记录和首次运行时的回答。'
      )}
    >
      <Toggle
        value={acct.state.anonStats !== false}
        label={L('Kaç kişinin kullandığını saymaya katıl', 'Count this install', '将此安装计入统计')}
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
          title={L('Hesabım', 'My account', '我的账号')}
          desc={L(
            'Hesapsız deniyorsun: projelerin yalnız bu bilgisayarda.',
            'You are trying AssetForge without an account: your projects live only on this computer.',
            '你尚未登录账号，正在试用造物工坊：项目只保存在这台电脑上。'
          )}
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
                    `${trialLeft(t)} / ${t.limit} free tries left (an AI request or starting production). Browsing, editing and saving are unlimited.`,
                    `剩余 ${trialLeft(t)} / ${t.limit} 次免费试用（用于 AI 请求或开始生成）。浏览、编辑和保存不限次数。`
                  )
                : L(
                    'Ücretsiz deneme hakların bitti. Yapay zekâ ve üretim için ücretsiz hesap aç; gezinmek, düzenlemek ve kaydetmek yine açık.',
                    'Your free tries are used up. Create a free account for AI and production; browsing, editing and saving stay open.',
                    '免费试用次数已用完。创建免费账号即可使用 AI 和生成功能；浏览、编辑和保存仍然可用。'
                  )}
            </span>
          </div>
        )}
        <p className="small" style={{ margin: '0 0 8px' }}>
          {L('Ücretsiz bir hesapla:', 'With a free account:', '使用免费账号：')}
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
            {L('Ücretsiz kayıt ol', 'Sign up free', '免费注册')}
          </button>
          <button className="btn ghost" onClick={() => acct.openSignIn('signIn')}>
            {L('Hesabım var, giriş yap', 'I have an account, sign in', '我有账号，去登录')}
          </button>
        </div>
      </section>
      <section className="card">
        <CardHead title={L('Gizlilik', 'Privacy', '隐私')} />
        <AnonToggle />
        <p className="dim small">
          {L('Neyin gönderildiği: ', 'What is sent: ', '发送的内容：')}
          <a href={acct.state.privacyUrl} target="_blank" rel="noreferrer">
            {L('Gizlilik bildirimi', 'Privacy notice', '隐私声明')}
          </a>
        </p>
      </section>
    </>
  )
}
