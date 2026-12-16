// SPDX-License-Identifier: AGPL-3.0-only
// Bulut projeleri. Masaüstü: Ayarlar → Hesabım → Bulut yedeği (projeler ve tercihler hesaba yedeklenir, başka bilgisayara
// indirilir). Web sürümü: aynı liste üst çubuktaki proje seçicide; proje "açılır" ve yeni boş proje oluşturulur.
// Anahtarlar, token'lar ve model / görsel / ses dosyaları gitmez (shared/cloudData.ts ayıklar).
import { useCallback, useEffect, useState } from 'react'
import { ago } from '../../../shared/accountStats'
import { L } from '../../../shared/i18n'
import type { CloudProject, CloudState } from '../../../shared/types'
import { useStore } from '../store'
import { Icon } from './icons'
import { WEB_GUEST_PROJECTS } from '../../../shared/trial'
import { CardHead, confirmDialog, Empty, Modal, Tip } from './overlay'
import { AsyncButton, Toggle } from './ui'
import { useAccount } from './AccountGate'

const size = (b: number) => (b < 1024 ? `${b} B` : b < 1024 * 1024 ? `${Math.round(b / 1024)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`)
const norm = (p?: string) =>
  (p ?? '')
    .replace(/[\\/]+$/, '')
    .replace(/\\/g, '/')
    .toLowerCase()
const isCloud = () => !!window.forge.isCloud

function statusLine(s: CloudState | null): { text: string; tone: 'ok' | 'busy' | 'warn' | 'dim' } {
  if (!s) return { text: '…', tone: 'dim' }
  switch (s.status) {
    case 'off':
      return { text: L('Kapalı: projeler yalnız bu bilgisayarda', 'Off: projects stay on this computer only', '关闭：项目只保存在这台电脑上'), tone: 'dim' }
    case 'signedOut':
      return { text: L('Giriş bekleniyor', 'Waiting for sign-in', '等待登录'), tone: 'dim' }
    case 'syncing':
      return { text: L('Eşitleniyor…', 'Syncing…', '同步中…'), tone: 'busy' }
    case 'offline':
      return { text: L('Çevrimdışı: bağlantı gelince gönderilecek', 'Offline: will upload when back online', '离线：恢复联网后会自动上传'), tone: 'warn' }
    case 'missing':
    case 'error':
      return { text: s.error ?? L('Eşitlenemedi', 'Could not sync', '无法同步'), tone: 'warn' }
    default:
      return s.lastSync
        ? {
            text: L(`Eşitlendi · ${ago(new Date(s.lastSync).toISOString())}`, `Synced · ${ago(new Date(s.lastSync).toISOString())}`, `已同步 · ${ago(new Date(s.lastSync).toISOString())}`),
            tone: 'ok'
          }
        : { text: L('Hazır', 'Ready', '就绪'), tone: 'ok' }
  }
}

/** Buluttaki projeler: aç / indir, sil; web sürümünde yeni proje */
export function CloudProjectList({ offline = false, onOpened, refreshKey = 0 }: { offline?: boolean; onOpened?: () => void; refreshKey?: number }) {
  const { settings, toast, reload, saveNow } = useStore()
  const [list, setList] = useState<CloudProject[] | null>(null)
  const [newName, setNewName] = useState('')
  const cloud = isCloud()
  const account = useAccount()
  // Web, hesapsız: projeler bu tarayıcıda
  const local = cloud && account?.state.status === 'guest'

  const refresh = useCallback(async () => {
    try {
      setList(await window.forge.cloud.list())
    } catch (e) {
      setList([])
      if (cloud) toast((e as Error).message, 'error')
    }
  }, [cloud, toast])

  useEffect(() => {
    void refresh()
  }, [refresh, refreshKey])
  useEffect(() => window.forge.cloud.onState((s) => s.status === 'idle' && void refresh()), [refresh])

  const here = norm(settings?.projectDir)
  const switchTo = async (fn: () => Promise<{ name: string } | null>, done: (name: string) => string) => {
    try {
      await saveNow().catch(() => undefined)
      const r = await fn()
      if (!r) return
      await reload()
      toast(done(r.name), 'ok')
      void refresh()
      onOpened?.()
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }

  return (
    <div className="cloud-list">
      <div className="cloud-list-head">
        <b>{local ? L('Bu tarayıcıdaki projeler', 'Projects in this browser', '此浏览器中的项目') : L('Buluttaki projeler', 'Projects in the cloud', '云端项目')}</b>
        {list && <span className="count">{list.length}</span>}
      </div>
      {local && (
        <p className="dim small">
          {L(
            'Hesapsızken projeler yalnızca bu tarayıcıda durur. Ücretsiz hesap açınca buluta taşınır, her cihazdan açılır ve masaüstünde üretilebilir. ',
            'Without an account, projects live only in this browser. Open a free account to move them to the cloud, open them from any device and produce them on your desktop. ',
            '没有账号时，项目只保存在此浏览器中。注册免费账号后，项目会移到云端，可从任意设备打开，并在桌面端生成。 '
          )}
          <button type="button" className="link" onClick={() => account?.openSignIn('signUp')}>
            {L('Ücretsiz hesap aç', 'Open a free account', '注册免费账号')}
          </button>
        </p>
      )}
      {local && list && list.length >= WEB_GUEST_PROJECTS ? (
        <div className="trial-row">
          <Icon name="user" size={14} />
          <span className="small">
            {L(
              `Hesapsız denerken ${WEB_GUEST_PROJECTS} proje. Yeni proje için ücretsiz kayıt ol: sınırsız proje, bu proje de buluta taşınır.`,
              `${WEB_GUEST_PROJECTS} project while trying without an account. Sign up free to start more: unlimited projects, and this one moves to the cloud too.`,
              `未登录试用时最多可创建 ${WEB_GUEST_PROJECTS} 个项目。免费注册即可创建更多：项目数量不限，当前项目也会移到云端。`
            )}
          </span>
          <button type="button" className="btn primary small" onClick={() => account?.openSignIn('signUp')}>
            {L('Ücretsiz kayıt ol', 'Sign up free', '免费注册')}
          </button>
        </div>
      ) : (
        cloud && (
          <form
            className="cloud-new"
            onSubmit={(e) => {
              e.preventDefault()
              void switchTo(
                async () => {
                  const p = await window.forge.cloud.create(newName)
                  setNewName('')
                  return p
                },
                (n) => L(`“${n}” oluşturuldu`, `“${n}” was created`, `“${n}”已创建`)
              )
            }}
          >
            <input className="input" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={L('Yeni proje adı', 'New project name', '新项目名称')} maxLength={120} />
            <button className="btn small" type="submit" disabled={offline}>
              <Icon name="plus" size={15} /> {L('Yeni proje', 'New project', '新建项目')}
            </button>
          </form>
        )
      )}
      {list === null ? (
        <p className="dim small">{L('Yükleniyor…', 'Loading…', '正在加载…')}</p>
      ) : list.length === 0 ? (
        <Empty
          icon={<Icon name="cloud" size={26} />}
          title={L('Henüz bulutta proje yok', 'No projects in the cloud yet', '云端还没有项目')}
          text={
            cloud
              ? L('Yukarıdan bir ad yazıp yeni proje açın.', 'Type a name above to start a new project.', '在上方输入名称即可新建项目。')
              : L('Açık proje bir sonraki kayıtta otomatik gönderilir.', 'The open project is uploaded automatically on the next save.', '当前打开的项目会在下次保存时自动上传。')
          }
        />
      ) : (
        <ul className="cloud-rows">
          {list.map((p) => {
            // Web sürümünde köprü yalnız açık projeye localDir verir
            const isHere = cloud ? !!p.localDir : !!p.localDir && norm(p.localDir) === here
            return (
              <li key={p.id} className={isHere ? 'here' : ''}>
                <span className="cr-icon">
                  <Icon name={p.source === 'web' ? 'globe' : 'folder'} size={18} />
                </span>
                <span className="cr-main">
                  <b>{p.name || L('Adsız proje', 'Untitled project', '未命名项目')}</b>
                  <span className="dim small">
                    {ago(p.updatedAt)} · {size(p.bytes)} · {p.source === 'web' ? L('son: web', 'last: web', '最近：网页版') : L('son: masaüstü', 'last: desktop', '最近：桌面端')}
                  </span>
                </span>
                {isHere ? (
                  <span className="chip ok">{L('Açık proje', 'Open project', '已打开')}</span>
                ) : p.localDir && !cloud ? (
                  <Tip text={p.localDir}>
                    <span className="chip soft">{L('Bu bilgisayarda', 'On this computer', '在这台电脑上')}</span>
                  </Tip>
                ) : (
                  <AsyncButton
                    className="ghost small"
                    disabled={offline}
                    title={
                      cloud
                        ? L('Bu projeye geç', 'Switch to this project', '切换到此项目')
                        : L('Boş bir klasöre indirip açar', 'Downloads into an empty folder and opens it', '下载到一个空文件夹并打开')
                    }
                    onClick={() =>
                      switchTo(
                        () => window.forge.cloud.download(p.id),
                        (n) => (cloud ? L(`“${n}” açıldı`, `“${n}” is open`, `“${n}”已打开`) : L(`“${n}” indirildi ve açıldı`, `“${n}” was downloaded and opened`, `“${n}”已下载并打开`))
                      )
                    }
                  >
                    <Icon name={cloud ? 'folder' : 'download'} size={15} /> {cloud ? L('Aç', 'Open', '打开') : L('İndir', 'Download', '下载')}
                  </AsyncButton>
                )}
                <button
                  className="btn ghost small danger icon-only"
                  disabled={offline}
                  aria-label={L('Buluttan sil', 'Delete from the cloud', '从云端删除')}
                  title={L('Buluttan sil', 'Delete from the cloud', '从云端删除')}
                  onClick={async () => {
                    const name = p.name || L('Adsız proje', 'Untitled project', '未命名项目')
                    const ok = await confirmDialog({
                      title: L(`“${name}” buluttan silinsin mi?`, `Delete “${name}” from the cloud?`, `要从云端删除“${name}”吗？`),
                      message: cloud
                        ? L(
                            'Proje kalıcı olarak silinir ve geri alınamaz. Masaüstünde indirilmiş bir kopyası varsa o klasör kalır.',
                            'The project is deleted for good and cannot be restored. A copy downloaded to a desktop stays in its folder.',
                            '项目会永久删除，无法恢复。已下载到桌面端的副本仍会保留在其文件夹中。'
                          )
                        : L(
                            'Yalnız bulut kopyası silinir; bu bilgisayardaki proje klasörü olduğu gibi kalır. Yedek açıksa açık proje bir sonraki kayıtta yeniden gönderilir.',
                            'Only the cloud copy is deleted; the project folder on this computer stays as it is. If backup is on, the open project is uploaded again on the next save.',
                            '只会删除云端副本，这台电脑上的项目文件夹保持原样。如果已开启备份，当前打开的项目会在下次保存时重新上传。'
                          ),
                      ok: L('Buluttan sil', 'Delete from cloud', '从云端删除'),
                      danger: true
                    })
                    if (!ok) return
                    try {
                      await window.forge.cloud.remove(p.id)
                      toast(L('Bulut kopyası silindi', 'Cloud copy deleted', '云端副本已删除'), 'ok')
                      if (cloud && isHere) await reload()
                      void refresh()
                    } catch (e) {
                      toast((e as Error).message, 'error')
                    }
                  }}
                >
                  <Icon name="trash" size={15} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** Web sürümü: üst çubuktaki proje adına tıklayınca açılan seçici */
export function CloudProjectsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      icon={<Icon name="cloud" size={18} />}
      title={L('Projelerim', 'My projects', '我的项目')}
      sub={L('Bulutta, hesabınızda saklanır', 'Stored in the cloud, in your account', '保存在云端你的账号下')}
    >
      {open && <CloudProjectList onOpened={onClose} />}
    </Modal>
  )
}

export default function CloudCard({ offline }: { offline: boolean }) {
  const { settings, setSettings, toast, saveNow } = useStore()
  const [state, setState] = useState<CloudState | null>(null)
  const [tick, setTick] = useState(0)
  const on = settings?.cloudSync !== false
  const cloud = isCloud()

  useEffect(() => {
    void window.forge.cloud.state().then(setState, () => undefined)
    return window.forge.cloud.onState(setState)
  }, [])

  const line = statusLine(state)

  return (
    <section className="card cloud-card">
      <CardHead
        title={cloud ? L('Projelerim', 'My projects', '我的项目') : L('Bulut yedeği', 'Cloud backup', '云备份')}
        info={
          cloud
            ? L(
                'Projeleriniz hesabınızda saklanır. Masaüstü uygulamasında aynı hesapla giriş yapıp Ayarlar → Hesabım’dan indirebilir, üretimi orada başlatabilirsiniz; iki yerde değişiklik yapılırsa birleştirilir.',
                'Your projects are stored in your account. Sign in with the same account in the desktop app to download them from Settings → My account and start production there; changes made in two places are merged.',
                '项目保存在你的账号中。在桌面端用同一账号登录，即可从“设置 → 我的账号”下载项目并在那里开始生成；两处所做的更改会合并。'
              )
            : L(
                'Proje dosyası (Proje Kitabı, asset listesi, hatlar, tasarım, evren, oyun verisi) ve tercihler (dil, model, ticari mod…) hesabınıza kaydedilir. Başka bir bilgisayarda aynı hesapla giriş yapınca projeyi indirebilirsiniz; iki yerde değişiklik yapılırsa birleştirilir. API anahtarları, token’lar, klasör yolları ve model / görsel / ses dosyaları gönderilmez.',
                'The project file (Project Bible, asset list, pipelines, design, world, game data) and preferences (language, model, commercial mode…) are saved to your account. Sign in on another computer to download the project; changes made in two places are merged. API keys, tokens, folder paths and model / image / sound files are never sent.',
                '项目文件（项目设定集、资产列表、管线、设计、世界、游戏数据）和偏好设置（语言、模型、商业模式…）会保存到你的账号中。在另一台电脑上用同一账号登录即可下载项目；两处所做的更改会合并。API 密钥、令牌、文件夹路径以及模型、图像和声音文件绝不会发送。'
              )
        }
        sub={<span className={`cloud-status ${line.tone}`}>{line.text}</span>}
      >
        <AsyncButton
          className="ghost small"
          disabled={!on || offline}
          onClick={async () => {
            await saveNow().catch(() => undefined)
            const s = await window.forge.cloud.sync()
            setState(s)
            setTick((t) => t + 1)
            if (s.status === 'idle')
              toast(s.merged ? L('Eşitlendi: buluttaki değişiklikler eklendi', 'Synced: changes from the cloud were added', '已同步：已并入云端的更改') : L('Eşitlendi', 'Synced', '已同步'), 'ok')
            else if (s.error) toast(s.error, 'error')
          }}
        >
          <Icon name="refresh" size={15} /> {L('Şimdi eşitle', 'Sync now', '立即同步')}
        </AsyncButton>
      </CardHead>

      {!cloud && (
        <div className="cloud-toggle">
          <Toggle
            value={on}
            label={L('Projelerimi ve tercihlerimi hesabıma yedekle', 'Back up my projects and preferences to my account', '将项目和偏好设置备份到账号')}
            onChange={async (v) => setSettings(await window.forge.settings.set({ cloudSync: v }))}
          />
          {!!state?.dropped && on && (
            <Tip
              text={L(
                'Bu alanlar gizli bilgi (anahtar, token) ya da gömülü dosya içeriyordu; bu bilgisayarda duruyorlar ama buluta gönderilmediler.',
                'These fields held secrets (keys, tokens) or embedded files; they stay on this computer but were not uploaded.',
                '这些字段包含机密信息（密钥、令牌）或内嵌文件；它们会保留在这台电脑上，但不会上传到云端。'
              )}
            >
              <span className="chip soft">{L(`${state.dropped} gizli alan ayıklandı`, `${state.dropped} private field(s) left out`, `${state.dropped} 个私密字段未同步`)}</span>
            </Tip>
          )}
        </div>
      )}

      {on || cloud ? (
        <CloudProjectList offline={offline} refreshKey={tick} />
      ) : (
        <Empty
          icon={<Icon name="cloud" size={26} />}
          title={L('Bulut yedeği kapalı', 'Cloud backup is off', '云备份已关闭')}
          text={L('Açınca açık proje hesabınıza yedeklenir.', 'Turn it on to back up the open project to your account.', '开启后，当前打开的项目会备份到你的账号。')}
        />
      )}
    </section>
  )
}
