// SPDX-License-Identifier: AGPL-3.0-only
// Web sürümünün karşılama sayfası ('home'): siteden gelen ilk burayı görür. Neyin tarayıcıda hemen açık olduğu,
// neyin ücretsiz hesapla açıldığı ve neyin masaüstü uygulamasında çalıştığı üç renkli şeritte; menüdeki renklerle aynı.
import { L } from '../../../shared/i18n'
import { WEB_GUEST_PROJECTS } from '../../../shared/trial'
import type { Page } from '../App'
import { useStore } from '../store'
import { useAccount } from './AccountGate'
import { ForgeMark, Icon, type IconName } from './icons'
import { RELEASES_URL } from './RemoteCard'

interface Item {
  page?: Page
  icon: IconName
  title: string
  text: string
}

const OPEN: () => Item[] = () => [
  { page: 'design', icon: 'spark', title: L('Oyun Tasarımı', 'Game Design'), text: L('Fikir, döngüler, mekanikler ve ekranlar', 'Idea, loops, mechanics and screens') },
  { page: 'story', icon: 'quill', title: L('Hikâye Odası', 'Story Room'), text: L('Bölüm bölüm yazı, sahne panosu', 'Chapter by chapter, a scene board') },
  { page: 'world', icon: 'globe', title: L('Evren', 'World'), text: L('Gruplar ve bölgeler', 'Factions and regions') },
  { page: 'gamedata', icon: 'list', title: L('Oyun Verisi', 'Game Data'), text: L('Eşyalar, düşmanlar, görevler, diyaloglar', 'Items, enemies, quests, dialogue') },
  { page: 'bible', icon: 'book', title: L('Proje Kitabı', 'Project Bible'), text: L('Tarz, bütçeler, platform ve kurallar', 'Style, budgets, platform and rules') },
  { page: 'pipeline', icon: 'flow', title: L('Hatlar', 'Pipelines'), text: L('Üretim hatlarını gör ve düzenle', 'See and edit the production pipelines') }
]

const ACCOUNT: () => Item[] = () => [
  { icon: 'cloud', title: L('Buluta yedek', 'Cloud backup'), text: L('Projelerin her cihazda; kaldığın yerden devam', 'Your projects on every device; carry on where you left off') },
  {
    icon: 'folder',
    title: L('Sınırsız proje', 'Unlimited projects'),
    text: L(`Hesapsız bu tarayıcıda ${WEB_GUEST_PROJECTS} proje tutulur`, `Without an account this browser keeps ${WEB_GUEST_PROJECTS} project`)
  },
  { page: 'jobs', icon: 'monitor', title: L('Masaüstünde üret', 'Produce on your desktop'), text: L('Buradan başlat, kendi bilgisayarında üretilsin', 'Start it here; it runs on your own computer') },
  {
    icon: 'bolt',
    title: L('Sınırsız yapay zekâ ve üretim', 'Unlimited AI and production'),
    text: L('Masaüstünde kendi anahtarların ya da yerel modellerle', 'On the desktop, with your own keys or local models')
  }
]

const DESK: () => Item[] = () => [
  { page: 'library', icon: 'library', title: L('Kütüphane', 'Library'), text: L('Üretilen bütün asset’ler', 'Every produced asset') },
  { page: 'anim', icon: 'anim', title: L('Animasyon', 'Animation'), text: L('Metinden hareket, Blend Space', 'Motion from text, Blend Spaces') },
  { page: 'sound', icon: 'sliders', title: L('Ses Stüdyosu', 'Sound Studio'), text: L('Efekt, ortam, miks, ritim', 'Effects, ambience, mix, beats') },
  { page: 'music', icon: 'music', title: L('Müzik Odası', 'Music Room'), text: L('Orkestral oyun müziği', 'Orchestral game music') },
  { page: 'uistudio', icon: 'uistudio', title: L('Arayüz Stüdyosu', 'UI Studio'), text: L('Tema, 9-slice, arayüz sesleri', 'Theme, 9-slice, UI sounds') },
  { page: 'texture', icon: 'texture', title: L('Doku Lab', 'Texture Lab'), text: L('Dikişsiz PBR dokular', 'Seamless PBR textures') },
  { page: 'vfx', icon: 'fire', title: L('VFX Lab', 'VFX Lab'), text: L('Flipbook ve Niagara', 'Flipbooks and Niagara') },
  { page: 'pixel', icon: 'pixel', title: L('Piksel', 'Pixel'), text: L('Sprite ve animasyon', 'Sprites and animation') },
  { page: 'release', icon: 'check', title: L('Yayın', 'Release'), text: L('Paketle ve mağazaya hazırla', 'Package and get store-ready') }
]

export default function WebHome({ go }: { go: (p: Page) => void }) {
  const { project } = useStore()
  const acct = useAccount()
  const guest = acct?.state.status === 'guest'
  const first = acct?.state.user?.name?.trim().split(/\s+/)[0]
  const projectName = project?.bible.projectName || project?.name
  const signUp = () => acct?.openSignIn('signUp')

  const card = (x: Item, i: number, tone: 'open' | 'account' | 'desk') => {
    const body = (
      <>
        <span className="wh-ic">
          <Icon name={x.icon} size={17} />
        </span>
        <span className="wh-tx">
          <b>{x.title}</b>
          <small>{x.text}</small>
        </span>
        {tone === 'account' && guest && <Icon name="lock" size={12} className="wh-tag" />}
        {tone === 'account' && !guest && <Icon name="check" size={13} className="wh-tag ok" />}
        {tone === 'desk' && <Icon name="monitor" size={12} className="wh-tag" />}
      </>
    )
    const style = { ['--i' as string]: i }
    return x.page ? (
      <button key={x.title} className="wh-card" style={style} onClick={() => go(x.page!)}>
        {body}
      </button>
    ) : (
      <div key={x.title} className="wh-card static" style={style}>
        {body}
      </div>
    )
  }

  return (
    <div className="wh">
      <header className="wh-hero">
        <div className="wh-mark">
          <ForgeMark size={64} />
        </div>
        <div className="wh-copy">
          <span className={`chip ${guest ? 'warn' : 'cyan'} wh-chip`}>
            <Icon name={guest ? 'user' : 'cloud'} size={12} /> {guest ? L('Hesapsız deniyorsun', 'Trying without an account') : L('Hesabınla bağlısın', 'Signed in')}
          </span>
          <h1>{first ? L(`Hoş geldin, ${first}`, `Welcome, ${first}`) : L('Atölyeye hoş geldin', 'Welcome to the forge')}</h1>
          <p>
            {L(
              'Oyununu burada tasarla: fikir, hikâye, evren ve veriler. Üretim masaüstü uygulamasında yapılır ve tek tıkla Unreal’a gider.',
              'Design your game here: the idea, story, world and data. Production runs in the desktop app and goes to Unreal in one click.'
            )}
          </p>
          <div className="row wrap wh-cta">
            <button className="btn primary" onClick={() => go('design')}>
              <Icon name="spark" size={14} /> {projectName ? L(`${projectName} üzerinde çalış`, `Work on ${projectName}`) : L('Tasarlamaya başla', 'Start designing')}
            </button>
            {guest && (
              <button className="btn" onClick={signUp}>
                <Icon name="user" size={14} /> {L('Ücretsiz kayıt ol', 'Sign up free')}
              </button>
            )}
            <a className="btn ghost" href={RELEASES_URL} target="_blank" rel="noreferrer">
              <Icon name="download" size={14} /> {L('Windows için indir', 'Download for Windows')}
            </a>
          </div>
        </div>
      </header>

      <div className="wh-lanes">
        <section className="wh-lane wh-open">
          <header>
            <i className="wh-dot" />
            <div>
              <h2>{L('Tarayıcında, hemen', 'In your browser, now')}</h2>
              <p>
                {guest
                  ? L('Hesap gerekmez; bu tarayıcıda saklanır', 'No account needed; saved in this browser')
                  : L('Buluta kaydedilir, her cihazda açılır', 'Saved to the cloud, opens on any device')}
              </p>
            </div>
          </header>
          <div className="wh-grid">{OPEN().map((x, i) => card(x, i, 'open'))}</div>
        </section>

        <section className={`wh-lane wh-account ${guest ? '' : 'wh-unlocked'}`}>
          <header>
            <Icon name={guest ? 'lock' : 'check'} size={15} className="wh-lane-ic" />
            <div>
              <h2>{guest ? L('Ücretsiz hesapla açılır', 'Opens with a free account') : L('Hesabınla açık', 'Open with your account')}</h2>
              <p>
                {guest
                  ? L('Kart gerekmez, bir dakika sürer; yaptıkların kaybolmaz', 'No card, takes a minute; nothing you made is lost')
                  : L('Ücretsiz hesabın bunları açtı', 'Your free account opened these')}
              </p>
            </div>
          </header>
          <div className="wh-grid">{ACCOUNT().map((x, i) => card(x, i + 6, 'account'))}</div>
          {guest && (
            <button className="btn primary wh-lane-cta" onClick={signUp}>
              {L('Ücretsiz kayıt ol', 'Sign up free')}
            </button>
          )}
        </section>

        <section className="wh-lane wh-desk">
          <header>
            <Icon name="monitor" size={15} className="wh-lane-ic" />
            <div>
              <h2>{L('Masaüstü uygulamasında', 'In the desktop app')}</h2>
              <p>{L('Windows, ücretsiz: üretim, stüdyolar ve Unreal', 'Windows, free: production, studios and Unreal')}</p>
            </div>
          </header>
          <div className="wh-grid">{DESK().map((x, i) => card(x, i + 10, 'desk'))}</div>
        </section>
      </div>
    </div>
  )
}
