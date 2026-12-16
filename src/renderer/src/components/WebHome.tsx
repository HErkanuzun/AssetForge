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
  {
    page: 'design',
    icon: 'spark',
    title: L('Oyun Tasarımı', 'Game Design', '游戏设计'),
    text: L('Fikir, döngüler, mekanikler ve ekranlar', 'Idea, loops, mechanics and screens', '创意、游戏循环、机制与界面')
  },
  { page: 'story', icon: 'quill', title: L('Hikâye Odası', 'Story Room', '故事'), text: L('Bölüm bölüm yazı, sahne panosu', 'Chapter by chapter, a scene board', '逐章写作，配合场景板') },
  { page: 'world', icon: 'globe', title: L('Evren', 'World', '世界'), text: L('Gruplar ve bölgeler', 'Factions and regions', '阵营与区域') },
  {
    page: 'gamedata',
    icon: 'list',
    title: L('Oyun Verisi', 'Game Data', '游戏数据'),
    text: L('Eşyalar, düşmanlar, görevler, diyaloglar', 'Items, enemies, quests, dialogue', '物品、敌人、任务、对话')
  },
  {
    page: 'bible',
    icon: 'book',
    title: L('Proje Kitabı', 'Project Bible', '项目设定集'),
    text: L('Tarz, bütçeler, platform ve kurallar', 'Style, budgets, platform and rules', '风格、预算、平台与规则')
  },
  { page: 'pipeline', icon: 'flow', title: L('Hatlar', 'Pipelines', '管线'), text: L('Üretim hatlarını gör ve düzenle', 'See and edit the production pipelines', '查看并编辑生成管线') }
]

const ACCOUNT: () => Item[] = () => [
  {
    icon: 'cloud',
    title: L('Buluta yedek', 'Cloud backup', '云备份'),
    text: L('Projelerin her cihazda; kaldığın yerden devam', 'Your projects on every device; carry on where you left off', '多设备可用，接着上次的进度继续')
  },
  {
    icon: 'folder',
    title: L('Sınırsız proje', 'Unlimited projects', '项目数量不限'),
    text: L(
      `Hesapsız bu tarayıcıda ${WEB_GUEST_PROJECTS} proje tutulur`,
      `Without an account this browser keeps ${WEB_GUEST_PROJECTS} project`,
      `未登录时，此浏览器最多保存 ${WEB_GUEST_PROJECTS} 个项目`
    )
  },
  {
    page: 'jobs',
    icon: 'monitor',
    title: L('Masaüstünde üret', 'Produce on your desktop', '在桌面应用中生成'),
    text: L('Buradan başlat, kendi bilgisayarında üretilsin', 'Start it here; it runs on your own computer', '在这里启动，由本机完成生成')
  },
  {
    icon: 'bolt',
    title: L('Sınırsız yapay zekâ ve üretim', 'Unlimited AI and production', 'AI 与生成不限量'),
    text: L('Masaüstünde kendi anahtarların ya da yerel modellerle', 'On the desktop, with your own keys or local models', '在桌面应用中使用你自己的密钥或本地模型')
  }
]

const DESK: () => Item[] = () => [
  { page: 'library', icon: 'library', title: L('Kütüphane', 'Library', '资产库'), text: L('Üretilen bütün asset’ler', 'Every produced asset', '所有已生成的资产') },
  { page: 'anim', icon: 'anim', title: L('Animasyon', 'Animation', '动画'), text: L('Metinden hareket, Blend Space', 'Motion from text, Blend Spaces', '文本生成动作与混合空间') },
  { page: 'sound', icon: 'sliders', title: L('Ses Stüdyosu', 'Sound Studio', '音频'), text: L('Efekt, ortam, miks, ritim', 'Effects, ambience, mix, beats', '音效、环境音、混音、节拍') },
  { page: 'music', icon: 'music', title: L('Müzik Odası', 'Music Room', '音乐'), text: L('Orkestral oyun müziği', 'Orchestral game music', '管弦乐游戏音乐') },
  { page: 'uistudio', icon: 'uistudio', title: L('Arayüz Stüdyosu', 'UI Studio', '界面'), text: L('Tema, 9-slice, arayüz sesleri', 'Theme, 9-slice, UI sounds', '主题、九宫格、界面音效') },
  { page: 'texture', icon: 'texture', title: L('Doku Lab', 'Texture Lab', '纹理'), text: L('Dikişsiz PBR dokular', 'Seamless PBR textures', '无缝 PBR 纹理') },
  { page: 'vfx', icon: 'fire', title: L('VFX Lab', 'VFX Lab', '特效'), text: L('Flipbook ve Niagara', 'Flipbooks and Niagara', '序列帧与 Niagara') },
  { page: 'pixel', icon: 'pixel', title: L('Piksel', 'Pixel', '像素画'), text: L('Sprite ve animasyon', 'Sprites and animation', '精灵图与动画') },
  { page: 'release', icon: 'check', title: L('Yayın', 'Release', '发布'), text: L('Paketle ve mağazaya hazırla', 'Package and get store-ready', '打包并准备上架') }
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
            <Icon name={guest ? 'user' : 'cloud'} size={12} /> {guest ? L('Hesapsız deniyorsun', 'Trying without an account', '未登录体验中') : L('Hesabınla bağlısın', 'Signed in', '已登录')}
          </span>
          <h1>{first ? L(`Hoş geldin, ${first}`, `Welcome, ${first}`, `欢迎，${first}`) : L('Atölyeye hoş geldin', 'Welcome to the forge', '欢迎来到造物工坊')}</h1>
          <p>
            {L(
              'Oyununu burada tasarla: fikir, hikâye, evren ve veriler. Üretim masaüstü uygulamasında yapılır ve tek tıkla Unreal’a gider.',
              'Design your game here: the idea, story, world and data. Production runs in the desktop app and goes to Unreal in one click.',
              '在这里设计你的游戏：创意、故事、世界和数据。生成在桌面应用中进行，可一键发送到 Unreal。'
            )}
          </p>
          <div className="row wrap wh-cta">
            <button className="btn primary" onClick={() => go('design')}>
              <Icon name="spark" size={14} />{' '}
              {projectName ? L(`${projectName} üzerinde çalış`, `Work on ${projectName}`, `继续制作 ${projectName}`) : L('Tasarlamaya başla', 'Start designing', '开始设计')}
            </button>
            {guest && (
              <button className="btn" onClick={signUp}>
                <Icon name="user" size={14} /> {L('Ücretsiz kayıt ol', 'Sign up free', '免费注册')}
              </button>
            )}
            <a className="btn ghost" href={RELEASES_URL} target="_blank" rel="noreferrer">
              <Icon name="download" size={14} /> {L('Windows için indir', 'Download for Windows', '下载 Windows 版')}
            </a>
          </div>
        </div>
      </header>

      <div className="wh-lanes">
        <section className="wh-lane wh-open">
          <header>
            <i className="wh-dot" />
            <div>
              <h2>{L('Tarayıcında, hemen', 'In your browser, now', '在浏览器中即刻可用')}</h2>
              <p>
                {guest
                  ? L('Hesap gerekmez; bu tarayıcıda saklanır', 'No account needed; saved in this browser', '无需账号，保存在此浏览器中')
                  : L('Buluta kaydedilir, her cihazda açılır', 'Saved to the cloud, opens on any device', '保存到云端，可在任意设备上打开')}
              </p>
            </div>
          </header>
          <div className="wh-grid">{OPEN().map((x, i) => card(x, i, 'open'))}</div>
        </section>

        <section className={`wh-lane wh-account ${guest ? '' : 'wh-unlocked'}`}>
          <header>
            <Icon name={guest ? 'lock' : 'check'} size={15} className="wh-lane-ic" />
            <div>
              <h2>{guest ? L('Ücretsiz hesapla açılır', 'Opens with a free account', '注册免费账号后可用') : L('Hesabınla açık', 'Open with your account', '已用你的账号解锁')}</h2>
              <p>
                {guest
                  ? L('Kart gerekmez, bir dakika sürer; yaptıkların kaybolmaz', 'No card, takes a minute; nothing you made is lost', '无需绑卡，一分钟即可完成；你制作的内容不会丢失')
                  : L('Ücretsiz hesabın bunları açtı', 'Your free account opened these', '这些已通过你的免费账号解锁')}
              </p>
            </div>
          </header>
          <div className="wh-grid">{ACCOUNT().map((x, i) => card(x, i + 6, 'account'))}</div>
          {guest && (
            <button className="btn primary wh-lane-cta" onClick={signUp}>
              {L('Ücretsiz kayıt ol', 'Sign up free', '免费注册')}
            </button>
          )}
        </section>

        <section className="wh-lane wh-desk">
          <header>
            <Icon name="monitor" size={15} className="wh-lane-ic" />
            <div>
              <h2>{L('Masaüstü uygulamasında', 'In the desktop app', '在桌面应用中')}</h2>
              <p>{L('Windows, ücretsiz: üretim, stüdyolar ve Unreal', 'Windows, free: production, studios and Unreal', 'Windows 版，免费：生成、创作与 Unreal')}</p>
            </div>
          </header>
          <div className="wh-grid">{DESK().map((x, i) => card(x, i + 10, 'desk'))}</div>
        </section>
      </div>
    </div>
  )
}
