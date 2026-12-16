// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { AssetKind, Brief, BriefMode, StyleProfile } from '../../../shared/types'
import { useNav } from '../App'
import { Icon } from '../components/icons'
import KindArt, { KIND_THEME } from '../components/KindArt'
import { ago, jobProgress } from '../components/Thumb'
import { forgeUrl, useStore } from '../store'
import SetupCard from '../components/SetupCard'
import { useAmbientMotion } from '../components/ambient'
import { llmReady } from '../../../shared/llmReady'
import StyleWizard, { type WizardStep } from '../components/StyleWizard'
import { genreProfile, styleRefPath } from '../../../shared/gameStyle'

import { L } from '../../../shared/i18n'
const TILES: { kind: AssetKind; hint: string; start: string }[] = [
  { kind: 'character', hint: 'Rig + LOD + Manny', start: L('Oyunum için bir karakter tasarlamak istiyorum.', 'I want to design a character for my game.', '我想为我的游戏设计一个角色。') },
  {
    kind: 'vehicle',
    hint: L('Gövde, ses, toz, hasar', 'Body, sound, dust, damage', '车身、声音、尘土、损伤'),
    start: L('Oyunum için sürülebilir bir araç üretmek istiyorum.', 'I want to make a drivable vehicle for my game.', '我想为我的游戏制作一辆可驾驶的车辆。')
  },
  {
    kind: 'creature',
    hint: L('Yaratık / hayvan', 'Creature / animal', '生物/动物'),
    start: L('Oyunum için bir yaratık tasarlamak istiyorum.', 'I want to design a creature for my game.', '我想为我的游戏设计一种生物。')
  },
  {
    kind: 'weapon',
    hint: L('Silah + sesleri', 'Weapon + its sounds', '武器 + 音效'),
    start: L('Oyunum için bir silah üretmek istiyorum.', 'I want to make a weapon for my game.', '我想为我的游戏制作武器。')
  },
  {
    kind: 'model',
    hint: L('Prop, yapı, çevre', 'Prop, building, environment', '道具、建筑、环境'),
    start: L('Oyun dünyam için bir prop / yapı üretmek istiyorum.', 'I want to make a prop / building for my game world.', '我想为我的游戏世界制作一个道具/建筑。')
  },
  {
    kind: 'texture',
    hint: L('Zemin, PBR, tileable', 'Ground, PBR, tileable', '地面、PBR、可平铺'),
    start: L('Oyun dünyam için bir zemin dokusu üretmek istiyorum.', 'I want to make a ground texture for my game world.', '我想为我的游戏世界制作一张地面纹理。')
  },
  {
    kind: 'sfx',
    hint: L('Dinamik motor, efekt', 'Dynamic engine, effects', '动态引擎声、音效'),
    start: L('Oyunum için ses efektleri üretmek istiyorum.', 'I want to make sound effects for my game.', '我想为我的游戏制作音效。')
  },
  {
    kind: 'vfx',
    hint: L('Duman, toz, kıvılcım', 'Smoke, dust, sparks', '烟雾、尘土、火花'),
    start: L('Oyunum için bir görsel efekt (VFX) üretmek istiyorum.', 'I want to make a visual effect (VFX) for my game.', '我想为我的游戏制作视觉效果（VFX）。')
  },
  {
    kind: 'animation',
    hint: L('Metinden hareket', 'Motion from text', '从文本生成动作'),
    start: L('Karakterim için animasyon seti üretmek istiyorum.', 'I want to make an animation set for my character.', '我想为我的角色制作一套动画。')
  },
  {
    kind: 'music',
    hint: L('Döngü, ambiyans', 'Loops, ambience', '循环、环境音'),
    start: L('Oyunum için müzik / ambiyans üretmek istiyorum.', 'I want to make music / ambience for my game.', '我想为我的游戏制作音乐/环境音。')
  }
]

const QUICK = [
  L('Çölde giden paslı bir pikap — toz, motor sesi, çarpışma', 'A rusty pickup driving through the desert — dust, engine sound, collision', '一辆生锈的皮卡驶过沙漠——尘土、引擎声、碰撞'),
  L('Low poly, sevimli bir köy çiftçisi karakteri', 'A cute low-poly village farmer character', '一个可爱的低多边形乡村农夫角色'),
  L('Sci-fi koridor için modüler duvar seti', 'A modular wall set for a sci-fi corridor', '科幻走廊的模块化墙面'),
  L('Ormanda gezen kurt — yürüyüş ve uluma', 'A wolf roaming the forest — walk and howl', '一只狼在森林里游荡——行走与嚎叫')
]

/** Kahraman görselinin bütün katmanları aynı koordinat sistemini paylaşır: üst üste birebir oturur */
const HA_BOX = { viewBox: '0 0 600 400', preserveAspectRatio: 'xMaxYMid slice' } as const
const SPARKS = Array.from({ length: 18 }, (_, i) => ({
  x: 420 + Math.cos(i * 1.7) * (60 + (i % 5) * 26),
  y: 140 + Math.sin(i * 2.3) * 50,
  r: 1.5 + (i % 3),
  rise: 70 + (i % 4) * 20,
  dur: 2.4 + (i % 5) * 0.5,
  delay: (i % 7) * 0.35
}))

/** SVG kullanıcı biriminde bir noktaya oturan HTML katmanı (styles.css .ha-at: aynı xMaxYMid slice ölçeği) */
const at = (x: number, y: number, w: number, h: number, extra?: Record<string, string | number>): CSSProperties => ({ '--x': x, '--y': y, '--w': w, '--h': h, ...extra }) as CSSProperties

/**
 * Katmanlı çizim: durağan parçalar (ışık, altıgen, kartlar) SVG olarak bir kez çizilir. Oynayan yörüngeler ve kıvılcımlar
 * HTML katmanlarıdır ve yalnız transform/opacity ile oynar: animasyonu bileşimci (GPU) yürütür, arayüz iş parçacığında her
 * karede stil/yerleşim hesaplanmaz. Eskiden hepsi tek SVG'deydi ve kıvılcımlar SMIL ile `cy` değiştiriyordu: her karede
 * bütün SVG, içindeki HTML kartlar ve büyük gradyanla birlikte yeniden yerleşip çiziliyordu (görünür pencerede saniyede
 * ~3000 yerleşim, ~1,9 çekirdek). SVG içi CSS animasyonu da bileşimciye geçmez (~%35 çekirdek), bu yüzden HTML.
 * Bileşimcide de 60 kare/sn ~%38 çekirdek tutar; bu yüzden yalnız bakılırken oynar (useAmbientMotion).
 */
function HeroArt() {
  // Yalnız bakılırken oynar (pencere odakta, görsel ekranda, son 1 dk'da girdi var): components/ambient.ts
  const ref = useRef<HTMLDivElement>(null)
  useAmbientMotion(ref)
  return (
    <div ref={ref} className="hero-art" aria-hidden="true">
      <svg {...HA_BOX}>
        <defs>
          <radialGradient id="ha-core" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="#fff3d6" />
            <stop offset=".25" stopColor="#ffb547" />
            <stop offset=".6" stopColor="#ff6a2b" stopOpacity=".55" />
            <stop offset="1" stopColor="#e2235f" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="390" cy="200" r="190" fill="url(#ha-core)" opacity=".45" />
      </svg>
      <div className="ha-at ha-orbit" style={at(390, 200, 462, 142)}>
        <svg viewBox="-231 -71 462 142">
          <ellipse rx="230" ry="70" fill="none" stroke="#ffb98a" strokeOpacity=".22" />
        </svg>
      </div>
      <div className="ha-at ha-orbit rev" style={at(390, 200, 342, 242)}>
        <svg viewBox="-171 -121 342 242">
          <ellipse rx="170" ry="120" fill="none" stroke="#ffb98a" strokeOpacity=".22" strokeDasharray="4 10" />
        </svg>
      </div>
      <svg {...HA_BOX}>
        <defs>
          <linearGradient id="ha-hex" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffb547" />
            <stop offset=".55" stopColor="#ff6a2b" />
            <stop offset="1" stopColor="#e2235f" />
          </linearGradient>
        </defs>
        <circle cx="390" cy="200" r="140" fill="none" stroke="#ffb98a" strokeOpacity=".22" strokeDasharray="1 8" />
        {/* tel kafes altıgen + örs */}
        <g transform="translate(390 200)">
          <path d="M0-118 102-59v118L0 118-102 59v-118z" fill="url(#ha-hex)" opacity=".92" />
          <path d="M0-118 102-59v118L0 118-102 59v-118z" fill="none" stroke="#fff" strokeOpacity=".35" />
          {/* küpün iç kenarları (Y); fill="none" olmazsa SVG açık yolu siyaha boyar ve üstte siyah bir üçgen çıkar */}
          <path d="M102-59 0 0-102-59M0 0v118" fill="none" stroke="#000" strokeOpacity=".22" strokeWidth="2" />
          <path d="M-60-12h92c0 18 11 26 26 26v12H18l11 33h-66l11-33h-15c-11 0-19-11-19-22z" fill="#14070a" fillOpacity=".9" />
        </g>
      </svg>
      {/* kıvılcımlar */}
      {SPARKS.map((s, i) => (
        <i key={i} className="ha-at ha-spark" style={at(s.x, s.y, s.r * 2, s.r * 2, { '--rise': -s.rise, animationDuration: `${s.dur}s`, animationDelay: `${s.delay}s` })} />
      ))}
      {/* yörüngedeki küçük asset kartları: hepsi altıgenin sağında, başlık metnine binmesin (geniş ekranda araba kartı
          eskiden başlığın son kelimesini kapatıyordu) */}
      <svg {...HA_BOX}>
        {(['vehicle', 'character', 'sfx'] as const).map((k, i) => (
          <g key={k} transform={`translate(${[536, 520, 470][i]} ${[200, 70, 300][i]}) rotate(${[-8, 6, -4][i]})`} opacity=".9">
            <rect x="-34" y="-40" width="68" height="80" rx="12" fill="#0c0d13" stroke="#fff" strokeOpacity=".15" />
            <foreignObject x="-34" y="-40" width="68" height="80">
              <div style={{ width: 68, height: 80, borderRadius: 12, overflow: 'hidden' }}>
                <KindArt kind={k} />
              </div>
            </foreignObject>
          </g>
        ))}
      </svg>
    </div>
  )
}

/** Atölye: oyunun tasarım dili. Yoksa "oyununu tanıt" çağrısı, varsa özeti, görselleri ve paleti */
function StyleCard({ open }: { open: (step: WizardStep, source?: StyleProfile['source']) => void }) {
  const { project, settings } = useStore()
  const st = project?.bible.style
  if (!st?.promptStyle)
    return (
      <div className="style-card">
        <div className="sc-icon">
          <Icon name="wand" size={22} />
        </div>
        <div className="sc-body">
          <b>{L('Oyununu tanıt', 'Introduce your game', '介绍你的游戏')}</b>
          <p>
            {L(
              'Elinde oyun varsa tasarımlarından birkaç görsel yükle: tasarım dilini tanıyayım, yeni karakter, efekt, ses ve müzik o tarzda üretilsin. Oyunun yoksa tasarım dilini sıfırdan birlikte kuralım.',
              'If you have a game, upload a few images of its designs: I learn its design language and new characters, effects, sounds and music follow it. No game yet? Set up the design language together from scratch.',
              '如果你已经有一个游戏，上传几张它的设计图：我会学习它的设计语言，让新的角色、特效、声音和音乐都遵循这一风格。还没有游戏？那就一起从零开始设定设计语言。'
            )}
          </p>
        </div>
        <div className="row">
          <button className="btn primary" onClick={() => open('about', 'existing')}>
            <Icon name="image" size={15} /> {L('Oyunum var', 'I have a game', '我有一个游戏')}
          </button>
          <button className="btn" onClick={() => open('about', 'scratch')}>
            <Icon name="spark" size={15} /> {L('Sıfırdan başla', 'Start from scratch', '从头开始')}
          </button>
        </div>
      </div>
    )
  return (
    <div className="style-card">
      {st.refs.length > 0 ? (
        <div className="sc-refs">
          {st.refs.slice(0, 4).map((f) => (
            <img key={f} src={forgeUrl(styleRefPath(settings?.projectDir, f))} alt="" />
          ))}
        </div>
      ) : (
        <div className="sc-icon">
          <Icon name="wand" size={22} />
        </div>
      )}
      <div className="sc-body">
        <b>
          {L('Tasarım dili', 'Design language', '设计语言')} · {genreProfile(st.genreProfile).label}
          {!!project?.bible.palette.length && (
            <span className="sc-dots">
              {project.bible.palette.slice(0, 8).map((p) => (
                <i key={p.code} style={{ background: p.hex }} />
              ))}
            </span>
          )}
        </b>
        <p className="ellipsis2">{st.summary || st.promptStyle}</p>
      </div>
      <div className="row">
        <button className="btn" onClick={() => open('review')}>
          <Icon name="edit" size={14} /> {L('Düzenle', 'Edit', '编辑')}
        </button>
        <button className="btn primary" onClick={() => open('make')}>
          <Icon name="bolt" size={15} /> {L('Bu tarzda üret', 'Make in this style', '按这种风格生成')}
        </button>
      </div>
    </div>
  )
}

export default function HomePage() {
  const { jobs, toast, project, settings, me } = useStore()
  const nav = useNav()
  const [text, setText] = useState('')
  const [briefs, setBriefs] = useState<Brief[]>([])
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<BriefMode>('guided')
  const [wizard, setWizard] = useState<{ step: WizardStep; source?: StyleProfile['source'] } | null>(null)
  const ta = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    window.forge.brief.list().then(setBriefs, (e: Error) => toast(e.message, 'error'))
  }, [toast])

  // Dil modeli yoksa fikir gönderilmez: aynı hata sohbette ve bildirimlerde tekrar etmesin, kullanıcı doğrudan bağlasın
  const noLlm = !import.meta.env.VITE_FORGE_CLOUD && !!settings && !llmReady(settings)
  const canSettings = !me || me.role === 'owner'
  const connectLlm = () => nav.openSettings('connect')

  const start = async (msg: string, kind?: AssetKind, how: BriefMode = mode) => {
    const m = msg.trim()
    if (!m || busy) return
    if (noLlm) {
      if (canSettings) connectLlm()
      else
        toast(
          L(
            'Bu projede dil modeli bağlı değil; proje sahibinin bağlaması gerekiyor.',
            'No language model is connected in this project; the project owner needs to connect one.',
            '本项目未连接语言模型，需要项目所有者连接。'
          ),
          'info'
        )
      return
    }
    setBusy(true)
    try {
      const b = await window.forge.brief.create({ title: m.length > 48 ? m.slice(0, 46) + '…' : m, kind, mode: how })
      nav.openBrief(b.id, m)
    } catch (e) {
      toast((e as Error).message, 'error')
      setBusy(false)
    }
  }

  const active = jobs.filter((j) => j.status === 'running' || j.status === 'queued')
  const recent = [...active, ...jobs.filter((j) => j.status !== 'running' && j.status !== 'queued')].slice(0, 6)

  if (wizard)
    return (
      <div className="home">
        <StyleWizard initial={wizard} onClose={() => setWizard(null)} onStart={(m, kind, how) => start(m, kind, how)} />
      </div>
    )

  return (
    <div className="home">
      <section className="hero">
        <HeroArt />
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div className="hero-kicker">
            <Icon name="bolt" size={14} /> {L('Asset fabrikası', 'Asset factory', '资产工坊')} · {project?.bible.projectName || L('Yeni proje', 'New project', '新建项目')}
          </div>
          <h1>
            {L('Ne üretelim?', 'What shall we make?', '我们做点什么？')}
            <br />
            <span className="grad-text">{L('Anlat, gerisini fabrika yapsın.', 'Describe it, the factory does the rest.', '描述一下，其余交给造物工坊。')}</span>
          </h1>
          <p>
            {L(
              'Fikrini yaz ya da bir görsel bırak. Yönetmen sana birkaç soru sorar: stil, renk, poligon bütçesi, oyun dünyası. Sonra modelden sese, tozdan animasyona kadar bütün seti tek seferde üretir.',
              'Write your idea or drop an image. The director asks you a few questions: style, colors, polygon budget, game world. Then it makes the whole set in one go, from the model to the sound, from dust to animation.',
              '写下你的想法，或者放一张图片。导演会问你几个问题：风格、颜色、多边形预算、游戏世界。然后它会一次性生成整套内容，从模型到声音，从尘土到动画。'
            )}
          </p>
          <div className="composer">
            <textarea
              ref={ta}
              rows={1}
              value={text}
              placeholder={L('ör. Kumlu çölde giden, paslı ama sevimli bir pikap…', 'e.g. A rusty but cute pickup driving across a sandy desert…', '例如：一辆生锈但可爱的皮卡驶过沙漠…')}
              onChange={(e) => {
                setText(e.target.value)
                e.target.style.height = 'auto'
                e.target.style.height = e.target.scrollHeight + 'px'
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  start(text)
                }
              }}
            />
            {noLlm && canSettings ? (
              <button className="btn primary big" onClick={connectLlm} title={L('Ayarlar → Hesaplar ve API', 'Settings → Accounts and API', '设置 → 账号与 API')}>
                <Icon name="link" size={17} />
                {L('Önce bir dil modeli bağla', 'Connect a language model first', '先连接一个语言模型')}
              </button>
            ) : (
              <button className="btn primary big" disabled={!text.trim() || busy} onClick={() => start(text)}>
                {busy ? <span className="spinner" /> : <Icon name="send" size={17} />}
                {L('Başla', 'Start', '开始')}
              </button>
            )}
          </div>
          {noLlm && (
            <p className="hero-need">
              <Icon name="info" size={14} />
              {L(
                'Fikirleri yönetmenin anlaması için bir dil modeli gerekiyor. En kolayı bu bilgisayardaki Claude Code ya da Codex (anahtarsız, aboneliğinizle); ya da bir API anahtarı.',
                'The director needs a language model to understand your idea. Easiest: Claude Code or Codex on this computer (no key, your subscription); or an API key.',
                '导演需要语言模型来理解你的想法。最方便的方式：使用本机的 Claude Code 或 Codex（无需密钥，用你的订阅即可），或填写 API 密钥。'
              )}
            </p>
          )}
          <div className="mode-switch">
            <div className="seg small">
              <button className={mode === 'guided' ? 'on' : ''} onClick={() => setMode('guided')}>
                <Icon name="chat" size={13} /> {L('Konuşarak', 'Guided', '引导')}
              </button>
              <button className={mode === 'auto' ? 'on' : ''} onClick={() => setMode('auto')}>
                <Icon name="bolt" size={13} /> {L('Otomatik', 'Auto', '自动')}
              </button>
            </div>
            <span>
              {mode === 'guided'
                ? L('Yönetmen adım adım sorar.', 'The director asks step by step.', '导演会一步步提问。')
                : L('Her şeyi yazdıysan sormadan kiti çıkarır.', 'If you wrote it all, it builds the kit without asking.', '如果你已经写全了，它会直接生成套件，不再提问。')}
            </span>
          </div>
          <div className="quick">
            {QUICK.map((q) => (
              <button key={q} onClick={() => start(q)}>
                {q}
              </button>
            ))}
          </div>
        </div>
      </section>

      <SetupCard />

      <StyleCard open={(step, source) => setWizard({ step, source })} />

      <div className="section-title">
        {L('Ne tür bir şey?', 'What kind of thing?', '要做什么类型的？')}{' '}
        <span className="muted">{L('Bir karoya tıkla, yönetmen oradan başlasın', 'Click a tile and the director starts from there', '点击一个选项，导演就从那里开始')}</span>
      </div>
      <div className="tiles">
        {TILES.map((t, i) => (
          <div key={t.kind} className="tile" onClick={() => start(t.start, t.kind)}>
            <KindArt kind={t.kind} seed={i} />
            <div className="tile-label">
              <b>{KIND_THEME[t.kind].label}</b>
              <span>{t.hint}</span>
            </div>
          </div>
        ))}
      </div>

      {briefs.length > 0 && (
        <>
          <div className="section-title">
            {L("Brief'ler", 'Briefs', '需求简报')} <span className="muted">{L(`${briefs.length} tasarım konuşması`, `${briefs.length} design conversations`, `${briefs.length} 设计对话`)}</span>
          </div>
          <div className="cards-row">
            {briefs.slice(0, 9).map((b, i) => (
              <div key={b.id} className="brief-card" onClick={() => nav.openBrief(b.id)}>
                <div className="bc-art">
                  <KindArt kind={b.spec.kind} seed={i} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <b className="ellipsis" style={{ display: 'block' }}>
                    {b.spec.name || b.title}
                  </b>
                  <div className="muted small ellipsis">{b.spec.style || b.spec.description || L('Tasarım konuşması', 'Design conversation', '设计对话')}</div>
                  <div className="row wrap" style={{ marginTop: 8, rowGap: 6 }}>
                    <span className={`chip ${b.status === 'committed' ? 'ok' : b.status === 'ready' ? 'accent' : ''}`}>
                      {b.status === 'committed' ? L('Üretime gitti', 'Sent to production', '已提交生成') : b.status === 'ready' ? L('Hazır', 'Ready', '就绪') : L('Taslak', 'Draft', '草稿')}
                    </span>
                    {b.kit.length > 0 && (
                      <span className="chip">
                        {b.kit.filter((k) => k.include).length} {L('parça', 'items', '项')}
                      </span>
                    )}
                    <span className="dim small">{ago(b.updatedAt)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {recent.length > 0 && (
        <>
          <div className="section-title">
            {L('Üretim bandı', 'Production line', '生成动态')}{' '}
            <span className="muted">
              {active.length ? L(`${active.length} iş sürüyor`, `${active.length} jobs running`, `${active.length} 个任务运行中`) : L('son işler', 'recent jobs', '最近的任务')}
            </span>
            <span className="spacer" />
            <button className="btn ghost" onClick={() => nav.go('jobs')}>
              {L('Tümü', 'All', '全部')} <Icon name="chevron" size={14} />
            </button>
          </div>
          <div className="job-strip">
            {recent.map((j) => (
              <div key={j.id} className="job-mini">
                <div className="row between">
                  <b className="ellipsis">{j.assetName}</b>
                  <span className={`chip ${j.status === 'done' ? 'ok' : j.status === 'failed' ? 'pink' : j.status === 'running' ? 'accent' : ''}`}>
                    {
                      {
                        queued: L('sırada', 'queued', '排队中'),
                        running: L('üretiliyor', 'generating', '生成中'),
                        done: L('hazır', 'ready', '已就绪'),
                        failed: L('hata', 'failed', '失败'),
                        canceled: L('iptal', 'canceled', '已取消')
                      }[j.status]
                    }
                  </span>
                </div>
                <div className="muted small ellipsis">{j.pipelineName}</div>
                <div className="bar">
                  <div style={{ width: `${jobProgress(j)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
