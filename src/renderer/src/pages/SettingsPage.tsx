// SPDX-License-Identifier: AGPL-3.0-only
// Ayarlar: solda kategori menüsü (arama ile), sağda yalnızca seçili kategori
import { CardHead, Modal } from '../components/overlay'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AsyncButton, Field, NumberInput, Select, TextInput, Toggle } from '../components/ui'
import { Icon, type IconName } from '../components/icons'
import { useStore } from '../store'
import { McpSettings, ModelSettings } from '../components/ConnectionsSettings'
import QuickConnect from '../components/QuickConnect'
import ComfyLocal from '../components/ComfyLocal'
import ComfyServers from '../components/ComfyServers'
import ComfyLibrary from '../components/ComfyLibrary'
import ComfyPack from '../components/ComfyPack'
import CustomBackends from '../components/CustomBackends'
import AgentClis from '../components/AgentClis'
import WebSettings from '../components/WebSettings'
import UpdateCard from '../components/UpdateCard'
import QualitySettingsPanel from '../components/QualitySettings'
import AccountSettings from '../components/AccountSettings'
import { useAccount } from '../components/AccountGate'
import { syncLanguage } from '../lang'
import { llmReady } from '../../../shared/llmReady'
import { L, locale, type LangSetting } from '../../../shared/i18n'
import { docsUrl } from '../../../shared/docs'

type Section = 'account' | 'connect' | 'models' | 'quality' | 'project' | 'tools' | 'anim' | 'unreal' | 'mcp' | 'web' | 'about'

const SECTIONS: { id: Section; label: string; icon: IconName; desc: string; keywords: string }[] = [
  {
    id: 'account',
    label: L('Hesabım', 'My account', '我的账号'),
    icon: 'user',
    desc: L(
      'AssetForge hesabı, bulut yedeği, kullanım paylaşımı, şifre, çıkış; yöneticiye kullanıcı listesi',
      'AssetForge account, cloud backup, usage sharing, password, sign out; user list for admins',
      '造物工坊账号、云备份、用量共享、密码、退出登录，以及管理员端的用户列表'
    ),
    keywords: 'hesap account üyelik membership e-posta email şifre password çıkış sign out gizlilik privacy kullanıcı users yönetici admin istatistik bulut cloud yedek backup eşitle sync'
  },
  {
    id: 'connect',
    label: L('Hesaplar ve API', 'Accounts and API', '账号与 API'),
    icon: 'link',
    desc: L(
      'Dil modelleri, 3D, görsel, ses ve animasyon servislerinin bağlantıları',
      'Connections to language model, 3D, image, sound and animation services',
      '连接语言模型、3D、图像、声音和动画服务'
    ),
    keywords: 'anahtar key api giriş sign in login claude anthropic meshy elevenlabs hugging face openrouter bağlan connect token'
  },
  {
    id: 'models',
    label: L('Yapay zeka modelleri', 'AI models', 'AI 模型'),
    icon: 'spark',
    desc: L('Claude modeli, yerel ve ek modeller, görev atamaları', 'Claude model, local and extra models, task assignments', 'Claude 模型、本地与扩展模型、任务分配'),
    keywords: 'model claude ollama lm studio openrouter llm görev task atama assign asistan assistant prompt görsel vision web arama claude code codex cli ajan abonelik'
  },
  {
    id: 'quality',
    label: L('Kalite', 'Quality', '质量'),
    icon: 'gauge',
    desc: L(
      'Kalite eşiği, yeniden deneme, art arda hatada durma, denetçinin ölçütleri, yapay zekâyla ayarlama ve model karnesi',
      'Quality threshold, retries, stopping after failures in a row, reviewer criteria, AI setup and the model scorecard',
      '质量阈值、重试、连续失败后停止、审核标准、AI 调整和模型评分卡'
    ),
    keywords:
      'kalite quality eşik threshold puan score deneme retry dur stop art arda consecutive denetçi reviewer kontrol check model karne scorecard yetenek capability gerçekçi photoreal pixel 3d 2d ses sound'
  },
  {
    id: 'project',
    label: L('Genel ve proje', 'General and project', '常规与项目'),
    icon: 'folder',
    desc: L('Arayüz dili, proje klasörü, eşzamanlı iş sayısı, ses formatı', 'Interface language, project folder, concurrent jobs, audio format', '界面语言、项目文件夹、并发任务数和音频格式'),
    keywords: 'dil language english türkçe 简体中文 arayüz interface proje project klasör folder iş sayısı jobs concurrency ses audio format wav mp3 çıktı output önbellek cache'
  },
  {
    id: 'tools',
    label: L('Yerel araçlar', 'Local tools', '本地工具'),
    icon: 'wand',
    desc: L('Blender ve ComfyUI', 'Blender and ComfyUI', 'Blender 和 ComfyUI'),
    keywords:
      'blender comfyui gradio git depo repository arka uç backend pinokio hugging face space workflow kitaplık sunucu adres endpoint uzak ağ bilgisayar token doku texture yerel 3d ses partner comfy hesabı'
  },
  {
    id: 'anim',
    label: L('Animasyon', 'Animation', '动画'),
    icon: 'anim',
    desc: L('NVIDIA Kimodo kurulumu ve servis', 'NVIDIA Kimodo setup and service', 'NVIDIA Kimodo 的安装和服务'),
    keywords: 'kimodo animasyon animation hareket motion wsl docker cuda hugging face llama'
  },
  {
    id: 'unreal',
    label: 'Unreal Engine',
    icon: 'cube',
    desc: L('Remote Execution bağlantısı ve IK Rig', 'Remote Execution connection and IK Rig', '远程执行连接与 IK Rig'),
    keywords: 'unreal ue5 remote execution python ik rig manny quinn retarget'
  },
  {
    id: 'mcp',
    label: L('MCP ve dış araçlar', 'MCP and external tools', 'MCP 与外部工具'),
    icon: 'terminal',
    desc: L('Claude Code / Desktop bağlantısı, dış MCP sunucuları', 'Claude Code / Desktop connection, external MCP servers', 'Claude Code / Desktop 连接与外部 MCP 服务器'),
    keywords: 'mcp claude code desktop sunucu server token port blender mcp araç'
  },
  {
    id: 'web',
    label: L('Web ve paylaşım', 'Web and sharing', '网页与共享'),
    icon: 'globe',
    desc: L('Tarayıcıdan erişim, ekip davetleri ve roller, yalnızca sunucu modu', 'Browser access, team invites and roles, server-only mode', '浏览器访问、团队邀请与角色、仅服务器模式'),
    keywords: 'web tarayıcı browser paylaş share ekip team davet invite katıl rol editör izleyici sahip parola sunucu headless pencere tailscale cloudflare tünel ağ lan'
  },
  {
    id: 'about',
    label: L('Hakkında', 'About', '关于'),
    icon: 'gauge',
    desc: L('Sürüm, güncellemeler, lisans, destek ve tanılama', 'Version, updates, license, support and diagnostics', '版本、更新、许可证、支持与诊断'),
    keywords: 'sürüm version versiyon hakkında about lisans license github hata bildir destek tanılama günlük log sorun güncelle güncelleme update upgrade otomatik'
  }
]

const AUDIO = [
  { value: 'pcm_24000', label: L('WAV 24 kHz (tüm planlar)', 'WAV 24 kHz (all plans)', 'WAV 24 kHz（所有方案）') },
  { value: 'pcm_44100', label: L('WAV 44.1 kHz (Pro plan)', 'WAV 44.1 kHz (Pro plan)', 'WAV 44.1 kHz（专业方案）') },
  { value: 'pcm_22050', label: 'WAV 22 kHz' },
  { value: 'mp3_44100_128', label: L('MP3 128 kbps (Unreal import etmeyebilir)', 'MP3 128 kbps (Unreal may not import it)', 'MP3 128 kbps（Unreal 可能无法导入）') }
]

const STORE_KEY = 'forge.settingsSection'

type KeyName = 'anthropic' | 'meshy' | 'elevenlabs' | 'huggingface' | 'comfy'

function KeyField({ name, label, has, link }: { name: KeyName; label: string; has: boolean; link: string }) {
  const { setSettings, toast } = useStore()
  const [v, setV] = useState('')
  const save = async (value: string) => {
    // ComfyUI anahtarı doğrulanmadan kaydedilir; ötekiler önce servise sorulur (reddedilirse kaydedilmez, nedeni söylenir)
    if (name === 'comfy') {
      setSettings(await window.forge.settings.set({ secrets: { [name]: value } }))
      setV('')
      toast(value ? L(`${label} anahtarı kaydedildi`, `${label} key saved`, `已保存 ${label} 密钥`) : L(`${label} anahtarı silindi`, `${label} key removed`, `已移除 ${label} 密钥`), 'ok')
      return
    }
    try {
      const r = await window.forge.keys.save(name, value)
      setSettings(r.settings)
      setV('')
      toast(r.message, r.warn ? 'info' : 'ok')
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }
  return (
    <Field
      label={L(`${label} API anahtarı`, `${label} API key`, `${label} API 密钥`)}
      help={
        has
          ? L('✓ Kayıtlı (Windows şifrelemesiyle saklanır)', '✓ Saved (stored with Windows encryption)', '✓ 已保存（Windows 加密存储）')
          : name === 'comfy'
            ? L(`Yok — ${link}`, `None — ${link}`, `未设置 — ${link}`)
            : L(`Yok — yukarıdan “Bağlan” ya da ${link}`, `None — use “Connect” above or ${link}`, `未设置 — 使用上方的“连接”，或 ${link}`)
      }
    >
      <div className="row">
        <TextInput
          type="password"
          value={v}
          onChange={setV}
          onEnter={() => v && void save(v)}
          placeholder={
            has
              ? L('•••••••• (değiştirmek için yazın)', '•••••••• (type to change)', '••••••••（输入新值即可更改）')
              : L('anahtarı yapıştırın (Ctrl+V ya da sağ tık)', 'paste the key (Ctrl+V or right-click)', '粘贴密钥（Ctrl+V 或右键）')
          }
        />
        <AsyncButton onClick={() => save(v)} disabled={!v}>
          {name === 'comfy' ? L('Kaydet', 'Save', '保存') : L('Doğrula ve kaydet', 'Check and save', '验证并保存')}
        </AsyncButton>
        {has && (
          <AsyncButton className="ghost" onClick={() => save('')}>
            {L('Sil', 'Remove', '移除')}
          </AsyncButton>
        )}
      </div>
    </Field>
  )
}

function Card({ title, desc, children }: { title: string; desc?: ReactNode; children: ReactNode }) {
  return (
    <section className="card">
      <CardHead title={title} desc={desc} />
      {children}
    </section>
  )
}

function LanguageCard({ value, onChange }: { value: LangSetting; onChange: (v: LangSetting) => void }) {
  return (
    <Card title={L('Dil / Language', 'Dil / Language', '语言')}>
      <Field
        label={L('Arayüz dili', 'Interface language', '界面语言')}
        help={L(
          'Dil değişince arayüz yenilenir. Geliştirme modunda veya bir iş sürüyorsa diğer bileşenler sonraki açılışta yeni dile geçer. Otomatik: desteklenen sistem dili, diğer dillerde İngilizce.',
          'The interface reloads in the selected language. In development or while a job is running, other components switch on the next app start. Automatic uses the system language when supported and English otherwise.',
          '切换后，界面会按所选语言重新加载。在开发模式下或有任务正在运行时，其余部分会在下次启动时切换。“自动”优先使用系统语言，不支持时改用英语。'
        )}
      >
        <Select
          value={value}
          onChange={(v) => onChange(v as LangSetting)}
          options={[
            { value: 'auto', label: L('Otomatik (sistem dili)', 'Automatic (system language)', '自动（系统语言）') },
            { value: 'tr', label: 'Türkçe' },
            { value: 'en', label: 'English' },
            { value: 'zh-CN', label: '简体中文' }
          ]}
        />
      </Field>
    </Card>
  )
}

export default function SettingsPage() {
  const { settings, setSettings, setProject, toast } = useStore()
  const s = settings!
  const patch = async (p: Parameters<typeof window.forge.settings.set>[0]) => setSettings(await window.forge.settings.set(p))
  // Dil modeli: Claude anahtarı, anahtarlı bir sağlayıcı ya da bu bilgisayardaki CLI
  const llmOk = llmReady(s)
  const missingCore = !llmOk || !s.hasKeys.meshy || !s.hasKeys.elevenlabs
  const keyCount = [llmOk, s.hasKeys.meshy, s.hasKeys.elevenlabs, s.hasKeys.huggingface].filter(Boolean).length

  // Eksik anahtar varsa doğrudan bağlantılar açılır; yoksa son bakılan bölüm
  const [section, setSection] = useState<Section>(() => {
    // Başka sayfadan belirli bir bölüme gelindi (ör. güncelleme bildirimi → Hakkında)
    try {
      const jump = sessionStorage.getItem('forge.settingsJump') as Section | null
      sessionStorage.removeItem('forge.settingsJump')
      if (jump && SECTIONS.some((x) => x.id === jump)) return jump
    } catch {
      /* depolama kapalı */
    }
    if (missingCore) return 'connect'
    try {
      const v = localStorage.getItem(STORE_KEY) as Section | null
      if (v && SECTIONS.some((x) => x.id === v)) return v
    } catch {
      /* depolama kapalı */
    }
    return 'connect'
  })
  useEffect(() => {
    const onJump = (e: Event) => {
      const id = (e as CustomEvent<Section>).detail
      try {
        sessionStorage.removeItem('forge.settingsJump')
      } catch {
        /* depolama kapalı */
      }
      if (SECTIONS.some((x) => x.id === id)) setSection(id)
    }
    window.addEventListener('forge:settings-section', onJump)
    return () => window.removeEventListener('forge:settings-section', onJump)
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, section)
    } catch {
      /* depolama kapalı */
    }
  }, [section])

  // Hesabım yalnızca üyelik açıkken (hesapsız kullanana hesap açma ve anonim sayım)
  const acct = useAccount()
  const hasAccount = !!acct?.state.required && (!!acct.state.user || acct.state.status === 'guest')
  // Web sürümünde yalnız hesap ve dil (anahtarlar, araçlar, Unreal, MCP masaüstünde)
  const cloud = !!window.forge.isCloud
  const sections = useMemo(() => (cloud ? SECTIONS.filter((x) => x.id === 'account' || x.id === 'project') : hasAccount ? SECTIONS : SECTIONS.filter((x) => x.id !== 'account')), [hasAccount, cloud])
  const [q, setQ] = useState('')
  const shown = useMemo(() => {
    const t = q.trim().toLocaleLowerCase(locale())
    if (!t) return sections
    return sections.filter((x) => `${x.label} ${x.desc} ${x.keywords}`.toLocaleLowerCase(locale()).includes(t))
  }, [q, sections])

  const badge = (id: Section): ReactNode => {
    if (id === 'connect') return missingCore ? <span className="set-dot warn" title={L('Eksik anahtar var', 'A key is missing', '缺少密钥')} /> : <span className="set-count">{keyCount}/4</span>
    if (id === 'mcp' && s.mcpExpose.enabled) return <span className="set-dot ok" title={L('MCP sunucusu açık', 'MCP server is on', 'MCP 服务器已开启')} />
    if (id === 'web' && s.web.enabled) return <span className="set-dot ok" title={L('Web sunucusu açık', 'Web server is on', 'Web 服务器已开启')} />
    return null
  }

  const [keysOpen, setKeysOpen] = useState(false)
  const test = async (fn: () => Promise<unknown>, label: string) => {
    try {
      const r = await fn()
      toast(L(`${label}: bağlantı tamam (${String(r).slice(0, 60)})`, `${label}: connection OK (${String(r).slice(0, 60)})`, `${label}：连接成功（${String(r).slice(0, 60)}）`), 'ok')
    } catch (e) {
      toast(`${label}: ${(e as Error).message}`, 'error')
    }
  }

  const active: Section = cloud ? (section === 'project' ? 'project' : 'account') : section === 'account' && !hasAccount ? 'connect' : section
  const current = SECTIONS.find((x) => x.id === active)!
  let body: ReactNode
  switch (active) {
    case 'account':
      body = <AccountSettings />
      break
    case 'connect':
      body = (
        <>
          <AgentClis />
          <QuickConnect />
          <Card
            title={L('Anahtarları elle gir', 'Enter keys manually', '手动输入密钥')}
            desc={L(
              'Anahtarınız zaten varsa buraya yapıştırabilirsiniz. Proje dosyasına yazılmaz; bu bilgisayarda şifreli saklanır.',
              'If you already have a key, paste it here. It is never written to the project file; it is stored encrypted on this computer.',
              '如果已有密钥，请粘贴到这里。密钥加密保存在本机，不会写入项目文件。'
            )}
          >
            <div className="row wrap" style={{ gap: 8 }}>
              {(
                [
                  ['anthropic', 'Claude'],
                  ['meshy', 'Meshy'],
                  ['elevenlabs', 'ElevenLabs'],
                  ['huggingface', 'Hugging Face']
                ] as const
              ).map(([k, label]) => (
                <span key={k} className={`chip soft key-chip ${s.hasKeys[k] ? 'ok' : ''}`}>
                  {s.hasKeys[k] ? '✓' : '○'} {label}
                </span>
              ))}
              <span style={{ flex: 1 }} />
              <button className="btn" onClick={() => setKeysOpen(true)}>
                <Icon name="edit" size={14} /> {L('Anahtarları düzenle', 'Edit keys', '编辑密钥')}
              </button>
            </div>
            <Modal
              open={keysOpen}
              onClose={() => setKeysOpen(false)}
              side
              icon={<Icon name="link" size={18} />}
              title={L('Anahtarları elle gir', 'Enter keys manually', '手动输入密钥')}
              sub={L('Bu bilgisayarda şifreli saklanır; proje dosyasına yazılmaz.', 'Stored encrypted on this computer; never written to the project file.', '密钥加密保存在本机，不会写入项目文件。')}
              footer={
                <>
                  <AsyncButton onClick={() => test(window.forge.testClaude, 'Claude')}>{L('Claude’u test et', 'Test Claude', '测试 Claude')}</AsyncButton>
                  <AsyncButton
                    onClick={() => test(async () => L(`${await window.forge.testMeshy()} kredi`, `${await window.forge.testMeshy()} credits`, `${await window.forge.testMeshy()} 额度`), 'Meshy')}
                  >
                    {L('Meshy bakiyesi', 'Meshy balance', 'Meshy 余额')}
                  </AsyncButton>
                  <button className="btn primary" onClick={() => setKeysOpen(false)}>
                    {L('Bitti', 'Done', '完成')}
                  </button>
                </>
              }
            >
              <KeyField name="anthropic" label="Claude (Anthropic)" has={s.hasKeys.anthropic} link="platform.claude.com → API Keys" />
              <KeyField name="meshy" label="Meshy" has={s.hasKeys.meshy} link="meshy.ai → Settings → API" />
              <KeyField name="elevenlabs" label="ElevenLabs" has={s.hasKeys.elevenlabs} link="elevenlabs.io → Profile → API keys" />
              <KeyField name="huggingface" label="Hugging Face" has={s.hasKeys.huggingface} link="huggingface.co → Settings → Access Tokens" />
            </Modal>
          </Card>
        </>
      )
      break
    case 'models':
      body = (
        <>
          <ModelSettings />
          <AgentClis />
        </>
      )
      break
    case 'quality':
      body = <QualitySettingsPanel />
      break
    case 'project':
      body = (
        <>
          <LanguageCard
            value={s.language ?? 'auto'}
            onChange={async (v) => {
              await patch({ language: v })
              syncLanguage(v)
            }}
          />
          {!cloud && <div style={{ height: 14 }} />}
          {!cloud && (
            <Card title={L('Proje', 'Project', '项目')}>
              <Field
                label={L('Proje klasörü', 'Project folder', '项目文件夹')}
                help={L(
                  'forge-project.json, çıktılar (output/), export/ ve iş kayıtları burada tutulur',
                  'forge-project.json, outputs (output/), export/ and job records live here',
                  '此处存放 forge-project.json、生成产物（output/）、export/ 和任务记录'
                )}
              >
                <div className="row">
                  <TextInput value={s.projectDir} onChange={() => {}} />
                  <AsyncButton
                    onClick={async () => {
                      const p = await window.forge.project.pickDir()
                      if (p) {
                        setProject(p)
                        setSettings(await window.forge.settings.get())
                        toast(L('Proje açıldı: ', 'Project opened: ', '已打开项目： ') + p.name, 'ok')
                      }
                    }}
                  >
                    {L('Klasör seç…', 'Choose folder…', '选择文件夹…')}
                  </AsyncButton>
                  <AsyncButton className="ghost" onClick={() => window.forge.openPath(s.projectDir)}>
                    {L('Aç', 'Open', '打开')}
                  </AsyncButton>
                </div>
              </Field>
              <div className="grid2">
                <Field
                  label={L('Aynı anda çalışacak iş sayısı', 'Concurrent jobs', '并发任务数')}
                  help={L('Meshy ve Claude istek sınırlarına göre 1-4 önerilir', '1-4 is recommended for Meshy and Claude rate limits', '考虑到 Meshy 和 Claude 的速率限制，建议设为 1–4')}
                >
                  <NumberInput value={s.concurrency} onChange={(v) => patch({ concurrency: Math.min(8, Math.max(1, v)) })} />
                </Field>
                <Field
                  label={L('Bir işte aynı anda çalışan adım', 'Parallel steps per job', '单个任务的并行步骤数')}
                  help={L(
                    'Birbirini beklemeyen adımlar (ör. 3D ve ses) aynı anda yürür; 1 = sırayla',
                    'Steps that do not wait on each other (e.g. 3D and audio) run at the same time; 1 = one by one',
                    '互不依赖的步骤（如 3D 和音频）会同时运行；设为 1 时逐个执行。'
                  )}
                >
                  <NumberInput value={s.parallelSteps} onChange={(v) => patch({ parallelSteps: Math.min(8, Math.max(1, v)) })} />
                </Field>
                <Field
                  label={L('Düğüm önbelleği', 'Node cache', '节点缓存')}
                  help={L(
                    'Aynı girdiyle tekrar çalışan adım önceki sonucu kullanır: yarıda kalan üretim yeniden başlatılınca kredi ve süre tekrar harcanmaz',
                    'A step that runs again with the same input reuses the previous result, so restarting an interrupted run does not spend credits and time twice',
                    '输入相同时，重新运行的步骤会复用上次结果，因此重新运行中断的生成时，不会重复消耗额度和时间。'
                  )}
                >
                  <div className="row" style={{ gap: 10 }}>
                    <Toggle value={s.nodeCache} onChange={(v) => patch({ nodeCache: v })} label={s.nodeCache ? L('Açık', 'On', '开启') : L('Kapalı', 'Off', '关闭')} />
                    <AsyncButton
                      className="ghost small"
                      onClick={async () => {
                        const n = await window.forge.clearCache()
                        toast(L(`${n} önbellek kaydı silindi`, `${n} cache entries removed`, `已清除 ${n} 项缓存`), 'ok')
                      }}
                    >
                      {L('Önbelleği temizle', 'Clear cache', '清除缓存')}
                    </AsyncButton>
                  </div>
                </Field>
                <Field
                  label={L('Ses çıktı formatı', 'Audio output format', '音频输出格式')}
                  help={L('ElevenLabs çıktıları bu formatta kaydedilir', 'ElevenLabs outputs are saved in this format', 'ElevenLabs 输出按此格式保存')}
                >
                  <Select value={s.audioFormat} onChange={(v) => patch({ audioFormat: v })} options={AUDIO} />
                </Field>
              </div>
            </Card>
          )}
        </>
      )
      break
    case 'tools':
      body = (
        <>
          <Card
            title="Blender"
            desc={L(
              'Temizlik, ölçekleme, LOD, export ve önizleme render için arka planda çalışır.',
              'Runs in the background for cleanup, scaling, LODs, export and preview renders.',
              '在后台执行清理、缩放、LOD 生成、导出和预览渲染。'
            )}
          >
            <Field
              label={L('blender.exe yolu', 'blender.exe path', 'blender.exe 路径')}
              help={
                s.blenderPath
                  ? undefined
                  : L(
                      'Bulunamadı — Blender kurulu değilse blender.org’dan indirin',
                      'Not found — if Blender is not installed, download it from blender.org',
                      '未找到 Blender。若尚未安装，可从 blender.org 下载。'
                    )
              }
            >
              <div className="row">
                <TextInput value={s.blenderPath} onChange={(v) => patch({ blenderPath: v })} />
                <AsyncButton
                  onClick={async () => {
                    const [f] = await window.forge.pickFiles([{ name: 'Blender', extensions: ['exe'] }])
                    if (f) await patch({ blenderPath: f })
                  }}
                >
                  {L('Seç…', 'Choose…', '选择…')}
                </AsyncButton>
              </div>
            </Field>
          </Card>
          <Card
            title={L('ComfyUI sunucuları', 'ComfyUI servers', 'ComfyUI 服务器')}
            desc={L(
              'Görsel, doku, 3D model, ses ve animasyon üreten ComfyUI workflow’larını çalıştırır. Birden çok bilgisayar ekleyebilirsiniz: örneğin 3D’yi güçlü GPU’lu bilgisayarda, sesi diğerinde üretin. Yerel modeller (TRELLIS.2, Hunyuan3D, ACE-Step, Kimodo …) ücretsizdir; partner düğümleri (Meshy, Tripo, Rodin, ElevenLabs …) Comfy hesabı kredisiyle çalışır.',
              'Runs ComfyUI workflows that make images, textures, 3D models, audio and animation. You can add several computers: for example, make 3D on the machine with the strong GPU and audio on another. Local models (TRELLIS.2, Hunyuan3D, ACE-Step, Kimodo …) are free; partner nodes (Meshy, Tripo, Rodin, ElevenLabs …) use Comfy account credits.',
              '运行用于生成图像、纹理、3D 模型、音频和动画的 ComfyUI 工作流。你可以添加多台电脑：例如在配备强劲 GPU 的电脑上生成 3D，在另一台电脑上生成音频。本地模型（TRELLIS.2、Hunyuan3D、ACE-Step、Kimodo…）免费；合作节点（Meshy、Tripo、Rodin、ElevenLabs…）会消耗 Comfy 账号额度。'
            )}
          >
            <ComfyServers />
            <KeyField
              name="comfy"
              label={L('Comfy hesabı', 'Comfy account', 'Comfy 账号')}
              has={s.hasKeys.comfy}
              link={L('platform.comfy.org → API Keys (yalnızca partner düğümleri için)', 'platform.comfy.org → API Keys (partner nodes only)', 'platform.comfy.org → API Keys（仅限合作节点）')}
            />
          </Card>
          <Card
            title={L('Hazır workflow paketi', 'Bundled workflow pack', '内置工作流包')}
            desc={L(
              'AssetForge ile gelen, resmî ComfyUI şablonlarından hazırlanmış workflow’lar: Flux ve SDXL görsel, Hunyuan3D 2.1 ve TRELLIS.2 görselden 3D, ACE-Step müzik, Stable Audio ses efekti. Modeller bir kez indirilir; sonrasında üretim ücretsizdir.',
              'Workflows that ship with AssetForge, built from the official ComfyUI templates: Flux and SDXL images, Hunyuan3D 2.1 and TRELLIS.2 image-to-3D, ACE-Step music, Stable Audio sound effects. Models download once; after that, generation is free.',
              '造物工坊自带的工作流，基于官方 ComfyUI 模板制作：Flux 与 SDXL 图像、Hunyuan3D 2.1 与 TRELLIS.2 图像转 3D、ACE-Step 音乐、Stable Audio 音效。模型只需下载一次，之后即可免费生成。'
            )}
          >
            <ComfyPack />
          </Card>
          <Card
            title={L('ComfyUI workflow kitaplığı', 'ComfyUI workflow library', 'ComfyUI 工作流库')}
            desc={L(
              'ComfyUI’da kurduğunuz workflow’ları (Workflow → Export (API) ya da normal Save) burada saklayın; ComfyUI düğümleri buradan seçer. Her workflow’un tercih ettiği sunucuyu belirleyebilir, sunucularda eksik düğüm ve model olup olmadığını denetleyebilirsiniz.',
              'Keep the workflows you built in ComfyUI here (Workflow → Export (API) or a normal Save); ComfyUI nodes pick from this list. You can set a preferred server per workflow and check servers for missing nodes and models.',
              '可将你在 ComfyUI 中构建的工作流保存在这里（通过 Workflow → Export (API) 或普通保存）；ComfyUI 节点会从此列表中选取。你可以为每个工作流指定首选服务器，并检查服务器是否缺少节点和模型。'
            )}
          >
            <ComfyLibrary />
          </Card>
          <Card
            title={L('Bu bilgisayara ComfyUI kurulumu (isteğe bağlı)', 'Install ComfyUI on this computer (optional)', '在本机安装 ComfyUI（可选）')}
            desc={L(
              'Kendi ComfyUI’ınız yoksa AssetForge bu bilgisayara kurup gerektiğinde arka planda başlatır (Windows + NVIDIA). Listedeki “Bu bilgisayar” kaydını kullanır.',
              'If you have no ComfyUI of your own, AssetForge installs it on this computer and starts it in the background when needed (Windows + NVIDIA). It uses the “This computer” entry in the list.',
              '如果你还没有自己的 ComfyUI，造物工坊会将其安装到本机，并在需要时于后台启动（Windows + NVIDIA）。它会使用列表中的“此计算机”条目。'
            )}
          >
            <ComfyLocal />
            <Field
              label={L('Kurulum klasörü', 'Install folder', '安装文件夹')}
              help={L(
                'AssetForge ComfyUI’ı buraya kurar (Python ortamı, ComfyUI, modeller). Modeller büyüdükçe birkaç on GB olabilir.',
                'AssetForge installs ComfyUI here (Python environment, ComfyUI, models). Models can grow to several tens of GB.',
                '造物工坊会在此安装 ComfyUI（Python 环境、ComfyUI、模型）。模型体积可能达到几十 GB。'
              )}
            >
              <TextInput value={s.comfyHome} onChange={(v) => patch({ comfyHome: v })} />
            </Field>
          </Card>
          <Card
            title={L('Özel arka uçlar ve Gradio uygulamaları', 'Custom backends and Gradio apps', '自定义后端与 Gradio 应用')}
            desc={L(
              'ComfyUI’a henüz gelmemiş bir yapay zekâ projesini git deposundan kurun: AssetForge depoyu indirir, kurulum tarifini (assetforge.json ya da önerdiği taslak) gösterir, onaylayınca kendi Python ortamına kurar ve gerektiğinde arka planda başlatır. Hatlarda Gradio Uygulaması düğümüyle kullanılır.',
              'Install an AI project that has not reached ComfyUI yet from its git repository: AssetForge downloads the repository, shows the install recipe (assetforge.json or a suggested draft), installs it into its own Python environment once you approve, and starts it in the background when needed. Use it in pipelines with the Gradio App node.',
              '可从 Git 仓库安装尚未接入 ComfyUI 的 AI 项目：造物工坊会下载仓库并显示安装配置（assetforge.json 或推荐的草稿），确认后将其安装到自己的 Python 环境，并在需要时于后台启动。可在管线中通过“Gradio 应用”节点使用。'
            )}
          >
            <CustomBackends />
            <Field
              label={L('Kurulum klasörü', 'Install folder', '安装文件夹')}
              help={L(
                'Her arka uç burada kendi klasöründe durur (depo, Python ortamı, günlük); Hugging Face modelleri _hf alt klasöründe ortak önbelleğe iner.',
                'Each backend lives in its own folder here (repository, Python environment, log); Hugging Face models go into a shared cache in the _hf subfolder.',
                '每个后端在此都有自己的文件夹（仓库、Python 环境、日志）；Hugging Face 模型会下载到 _hf 子文件夹的共享缓存中。'
              )}
            >
              <TextInput value={s.backendsHome} onChange={(v) => patch({ backendsHome: v })} />
            </Field>
          </Card>
        </>
      )
      break
    case 'anim':
      body = (
        <Card
          title="NVIDIA Kimodo"
          desc={
            <>
              {L(
                'Kimodo metinden insan hareketi üretir; metni anlamak için Meta Llama-3-8B-Instruct kullanır. Kurulum adımları ',
                'Kimodo generates human motion from text and uses Meta Llama-3-8B-Instruct to understand the text. Setup steps are on the ',
                'Kimodo 根据文本生成人体动作，并用 Meta Llama-3-8B-Instruct 理解文本。安装步骤见 '
              )}
              <b>{L('Animasyon', 'Animation', '动画')}</b>
              {L(' sayfasındadır.', ' page.', ' 页面。')}
            </>
          }
        >
          <div className={`set-note ${s.hasKeys.huggingface ? 'ok' : ''}`}>
            <Icon name={s.hasKeys.huggingface ? 'check' : 'link'} size={15} />
            <span>
              {s.hasKeys.huggingface
                ? L('Hugging Face bağlı.', 'Hugging Face is connected.', '已连接 Hugging Face。')
                : L(
                    'Hugging Face token’ı gerekli (Llama-3 lisansı kabul edilmiş hesap).',
                    'A Hugging Face token is required (an account that accepted the Llama-3 license).',
                    '需要 Hugging Face 令牌（账号需已接受 Llama-3 许可证）。'
                  )}
            </span>
            {!s.hasKeys.huggingface && (
              <button className="btn primary" onClick={() => setSection('connect')}>
                {L('Bağlan', 'Connect', '连接')}
              </button>
            )}
          </div>
          <Field
            label={L('Çalışma yolu', 'Runtime', '运行环境')}
            help={L(
              'Yerel Windows: BIOS sanallaştırması gerekmez (önerilen). WSL2 + Docker: BIOS’ta SVM/VT-x açık olmalı.',
              'Native Windows: no BIOS virtualization needed (recommended). WSL2 + Docker: SVM/VT-x must be enabled in the BIOS.',
              'Windows 原生模式（推荐）无需开启 BIOS 虚拟化。使用 WSL2 + Docker 时，须在 BIOS 中启用 SVM/VT-x。'
            )}
          >
            <Select
              value={s.kimodoBackend}
              onChange={(v) => patch({ kimodoBackend: v as 'native' | 'wsl' })}
              options={[
                { value: 'native', label: L('Yerel Windows (Python + CUDA)', 'Native Windows (Python + CUDA)', 'Windows 原生模式（Python + CUDA）') },
                { value: 'wsl', label: 'WSL2 + Docker' }
              ]}
            />
          </Field>
          <Field
            label={L('Kimodo kurulum klasörü', 'Kimodo install folder', 'Kimodo 安装文件夹')}
            help={L(
              '~25 GB (PyTorch + modeller). Boş alanı bol bir diskte olmalı.',
              '~25 GB (PyTorch + models). Put it on a disk with plenty of free space.',
              '约 25 GB（PyTorch 与模型）。请选择可用空间充足的磁盘。'
            )}
          >
            <TextInput value={s.kimodoHome} onChange={(v) => patch({ kimodoHome: v })} />
          </Field>
          <Field label={L('Servis adresi', 'Service address', '服务地址')}>
            <TextInput value={s.kimodoUrl} onChange={(v) => patch({ kimodoUrl: v })} />
          </Field>
        </Card>
      )
      break
    case 'unreal':
      body = (
        <Card title={L('Unreal Engine bağlantısı', 'Unreal Engine connection', 'Unreal Engine 连接')}>
          <ol className="set-steps small">
            <li>
              {L('', 'Enable ', '启用 ')}
              <b>Edit → Plugins → Python Editor Script Plugin</b>
              {L('’i açın.', '.', '。')}
            </li>
            <li>
              {L('', 'Tick ', '勾选 ')}
              <b>Project Settings → Plugins → Python → Enable Remote Execution</b>
              {L('’ı işaretleyin.', '.', '。')}
            </li>
            <li>
              {L(
                'Editör açıkken “Unreal’ı bul”a basın. Unreal Export node’u asset’leri otomatik import eder.',
                'With the editor open, press “Find Unreal”. The Unreal Export node imports assets automatically.',
                '保持 Unreal 编辑器打开，点击“查找 Unreal”。“导出到 Unreal”节点会自动导入资产。'
              )}
            </li>
            <li>
              {L('Remote Execution yoksa ', 'Without Remote Execution, the ', '未启用远程执行时，将使用 ')}
              <b>Unreal MCP</b>
              {L(
                ' sunucusu kullanılır (Python çalıştıran bir araç gerekir, ör. ExecutePython). Montajlı araçlarda fizik asset’i ve Anim BP de buradaki araç setiyle kurulur.',
                ' server is used (it needs a tool that runs Python, e.g. ExecutePython). For assembled vehicles, the physics asset and Anim BP are also set up with that toolset.',
                ' 服务器（需要 ExecutePython 等可运行 Python 的工具）。组装车辆时，也会用这组工具设置物理资产和动画蓝图。'
              )}
            </li>
          </ol>
          <AsyncButton
            className="primary"
            onClick={async () => {
              try {
                const st = await window.forge.ueStatus()
                const parts = [
                  st.remote.length ? `Remote Execution: ${st.remote.map((n) => `${n.projectName} (UE ${n.engineVersion})`).join(', ')}` : '',
                  st.mcp ? L('MCP: bağlı', 'MCP: connected', 'MCP：已连接') + (st.python ? ` · Python: ${st.python}` : L(' · Python aracı yok', ' · no Python tool', ' · 没有 Python 工具')) : ''
                ].filter(Boolean)
                if (!parts.length)
                  toast(
                    L(
                      'Açık Unreal Editor bulunamadı (Remote Execution ya da Unreal MCP açık mı?)',
                      'No open Unreal Editor found (is Remote Execution or Unreal MCP on?)',
                      '找不到已打开的 Unreal 编辑器（是否已开启远程执行或 Unreal MCP？）'
                    ),
                    'error'
                  )
                else toast(parts.join(' · '), 'ok')
              } catch (e) {
                toast((e as Error).message, 'error')
              }
            }}
          >
            {L('Unreal’ı bul', 'Find Unreal', '查找 Unreal')}
          </AsyncButton>
          <div style={{ height: 14 }} />
          <Field
            label={L('Hedef Unreal projesi', 'Target Unreal project', '目标 Unreal 项目')}
            help={L(
              'Birden çok editör açıkken komutlar yalnız bu projeye gider (ör. KirilmaProto; “Unreal’ı bul” adları gösterir). Boş = ilk bulunan editör.',
              'With several editors open, commands go only to this project (e.g. KirilmaProto; “Find Unreal” shows the names). Empty = the first editor found.',
              '同时打开多个编辑器时，命令只会发送到此项目（例如 KirilmaProto；“查找 Unreal”会显示名称列表）。留空 = 第一个找到的编辑器。'
            )}
          >
            <TextInput value={s.ueProject} onChange={(v) => patch({ ueProject: v.trim() })} />
          </Field>
          <Field
            label={L('Unreal MCP adresi', 'Unreal MCP address', 'Unreal MCP 地址')}
            help={L('Remote Execution yoksa yedek yol; boş = kullanma', 'Fallback when Remote Execution is off; empty = do not use', '远程执行关闭时的备用方式；留空 = 不使用。')}
          >
            <TextInput value={s.ueMcpUrl} onChange={(v) => patch({ ueMcpUrl: v })} />
          </Field>
          <Field
            label={L('Manny/Quinn IK Rig yolu', 'Manny/Quinn IK Rig path', 'Manny/Quinn IK Rig 路径')}
            help={L(
              'Karakterler bu IK Rig’ten retarget alır (UE5 Third Person şablonundaki varsayılan)',
              'Characters retarget from this IK Rig (the default in the UE5 Third Person template)',
              '角色会从此 IK Rig 重定向动画（UE5 第三人称模板中的默认设置）。'
            )}
          >
            <TextInput value={s.mannyIkRig} onChange={(v) => patch({ mannyIkRig: v })} />
          </Field>
        </Card>
      )
      break
    case 'mcp':
      body = <McpSettings />
      break
    case 'web':
      body = <WebSettings />
      break
    case 'about':
      body = (
        <Card title={L('AssetForge', 'AssetForge', '造物工坊')}>
          <div className="kv2" style={{ gridTemplateColumns: '140px 1fr' }}>
            <span className="muted">{L('Sürüm', 'Version', '版本')}</span>
            <span>
              v{__APP_VERSION__} {L('(alpha)', '(alpha)', '（alpha）')}
            </span>
            <span className="muted">{L('Lisans', 'License', '许可证')}</span>
            <span>
              {L(
                'GNU AGPL-3.0 — ücretsiz ve açık kaynak, ticari oyun projeleri dahil',
                'GNU AGPL-3.0 — free and open source, including commercial game projects',
                'GNU AGPL-3.0 — 免费开源，包括商业游戏项目'
              )}
            </span>
            <span className="muted">{L('Üretilen asset’ler', 'Generated assets', '生成的资产')}</span>
            <span>
              {L(
                'Sizindir; onları üreten servislerin (Meshy, ElevenLabs…) koşullarına tabidir',
                'Yours, subject to the terms of the services that made them (Meshy, ElevenLabs…)',
                '归你所有，但须遵守生成这些资产的服务（Meshy、ElevenLabs…）的条款。'
              )}
            </span>
            <span className="muted">{L('Anahtarlar', 'Keys', '密钥')}</span>
            <span>{L('Windows DPAPI ile bu bilgisayarda şifreli', 'Encrypted on this computer with Windows DPAPI', '用 Windows DPAPI 加密并保存在本机')}</span>
          </div>
          <div className="row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
            <a className="btn" href={docsUrl()} target="_blank" rel="noreferrer">
              {L('Belgeler', 'Documentation', '文档')}
            </a>
            <a className="btn" href="https://github.com/HErkanuzun/AssetForge" target="_blank" rel="noreferrer">
              GitHub
            </a>
            <a className="btn" href="https://github.com/HErkanuzun/AssetForge/issues/new/choose" target="_blank" rel="noreferrer">
              {L('Sorun bildir', 'Report a problem', '报告问题')}
            </a>
            <a className="btn ghost" href="https://github.com/HErkanuzun/AssetForge/releases" target="_blank" rel="noreferrer">
              {L('Sürüm notları', 'Release notes', '更新日志')}
            </a>
            <a className="btn ghost" href="https://github.com/HErkanuzun/AssetForge/blob/main/LICENSE" target="_blank" rel="noreferrer">
              {L('Lisans metni', 'License text', '许可证正文')}
            </a>
            <a className="btn ghost" href="https://github.com/HErkanuzun/AssetForge/blob/main/THIRD_PARTY_NOTICES.md" target="_blank" rel="noreferrer">
              {L('Üçüncü taraf lisansları', 'Third-party licenses', '第三方许可证')}
            </a>
            <a className="btn ghost" href="https://github.com/HErkanuzun/AssetForge/blob/main/COMMERCIAL.md" target="_blank" rel="noreferrer">
              {L('Ticari lisans', 'Commercial license', '商业许可证')}
            </a>
          </div>
        </Card>
      )
      body = (
        <>
          {body}
          <div style={{ height: 14 }} />
          <UpdateCard />
          <div style={{ height: 14 }} />
          <Card title={L('Sorun bildirme', 'Reporting problems', '问题报告')}>
            <p className="muted small" style={{ marginTop: 0 }}>
              {L(
                'Bir şey ters gittiyse tanılama dosyasını kaydedip GitHub’daki hata bildirimine ekle. Dosyada sürümler, sistem bilgisi, ayar özeti ve son günlük satırları bulunur. API anahtarları, token’lar ve kullanıcı adın otomatik olarak gizlenir.',
                'If something went wrong, save a diagnostics file and attach it to a GitHub bug report. It holds versions, system info, a settings summary and the latest log lines. API keys, tokens and your user name are hidden automatically.',
                '如果出现问题，请保存诊断文件并附加到 GitHub 的问题报告中。其中包含版本、系统信息、设置摘要和最近的日志。API 密钥、令牌和你的用户名会自动隐藏。'
              )}
            </p>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <AsyncButton
                onClick={async () => {
                  try {
                    const f = await window.forge.diag.save()
                    if (f) toast(L(`Tanılama dosyası kaydedildi: ${f}`, `Diagnostics file saved: ${f}`, `诊断文件已保存：${f}`), 'ok')
                  } catch (e) {
                    toast(
                      L(`Tanılama dosyası kaydedilemedi: ${(e as Error).message}`, `Could not save the diagnostics file: ${(e as Error).message}`, `无法保存诊断文件：${(e as Error).message}`),
                      'error'
                    )
                  }
                }}
              >
                {L('Tanılama dosyası kaydet', 'Save diagnostics file', '保存诊断文件')}
              </AsyncButton>
              <AsyncButton className="ghost" onClick={() => window.forge.diag.openLogs().catch((e: Error) => toast(e.message, 'error'))}>
                {L('Günlük klasörünü aç', 'Open log folder', '打开日志文件夹')}
              </AsyncButton>
              <a className="btn ghost" href="https://github.com/HErkanuzun/AssetForge/issues/new?template=bug_report.yml" target="_blank" rel="noreferrer">
                {L('Hata bildir', 'Report a bug', '报告错误')}
              </a>
            </div>
          </Card>
        </>
      )
      break
  }

  return (
    <div className="page split set-page">
      <nav className="set-nav" aria-label={L('Ayar kategorileri', 'Settings categories', '设置分类')}>
        <h1>{L('Ayarlar', 'Settings', '设置')}</h1>
        <div className="set-search">
          <Icon name="search" size={14} />
          <input
            className="input"
            placeholder={L('Ayar ara…', 'Search settings…', '搜索设置…')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && shown[0]) {
                setSection(shown[0].id)
                setQ('')
              }
              if (e.key === 'Escape') setQ('')
            }}
          />
        </div>
        {shown.map((x) => (
          <button key={x.id} className={`set-item ${active === x.id ? 'active' : ''}`} aria-current={active === x.id ? 'page' : undefined} onClick={() => setSection(x.id)}>
            <Icon name={x.icon} size={17} />
            <span className="ellipsis">{x.label}</span>
            {badge(x.id)}
          </button>
        ))}
        {!shown.length && (
          <div className="dim small" style={{ padding: '6px 10px' }}>
            {L('Sonuç yok', 'No results', '没有结果')}
          </div>
        )}
        <div className="set-foot dim small">
          v{__APP_VERSION__} ·{' '}
          {cloud
            ? L('Web sürümü: projeler hesabınızda saklanır.', 'Web version: projects are stored in your account.', '网页版：项目保存在你的账号中。')
            : L('Anahtarlar bu bilgisayarda şifreli saklanır.', 'Keys are stored encrypted on this computer.', '密钥加密保存在本机。')}
        </div>
      </nav>
      <div className="split-main set-main">
        <header className="set-head">
          <CardHead title={current.label} desc={current.desc} />
        </header>
        {body}
      </div>
    </div>
  )
}
