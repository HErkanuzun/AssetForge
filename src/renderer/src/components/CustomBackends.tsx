// SPDX-License-Identifier: AGPL-3.0-only
// Ayarlar → Yerel araçlar → Özel arka uçlar: git deposundan bir yapay zekâ projesi ekle, kurulum tarifini gözden geçir,
// onaylayıp kur, başlat/durdur. Gradio uygulamalarının uç noktalarını ve girişlerin nasıl eşleneceğini gösterir.
import { useCallback, useEffect, useState } from 'react'
import type { BackendStatus, CustomBackend, GradioEndpointInfo } from '../../../shared/types'
import { recipeToJson } from '../../../shared/backends'
import { useStore } from '../store'
import { Icon } from './icons'

import { L } from '../../../shared/i18n'
const ROLE_LABEL: Record<string, string> = {
  prompt: 'prompt',
  negative: L('negatif', 'negative', '负面提示词'),
  seed: 'seed',
  seconds: L('süre', 'duration', '时长'),
  image: L('görsel', 'image', '图像'),
  model: '3D model',
  audio: L('ses', 'audio', '音频'),
  file: L('dosya', 'file', '文件')
}
const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')

function Endpoints({ list }: { list: GradioEndpointInfo[] }) {
  if (!list.length) return <div className="dim small">{L('API’ye açık uç nokta yok.', 'No endpoints are open to the API.', '没有向 API 开放的端点。')}</div>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
      {list.map((ep) => (
        <div key={ep.name} className="small">
          <code>{ep.name}</code>{' '}
          <span className="muted">
            {ep.params.map((p) => `${p.name}${p.role ? ` ← ${ROLE_LABEL[p.role] ?? p.role}` : p.hasDefault ? ` = ${JSON.stringify(p.default)?.slice(0, 24)}` : ''}`).join(' · ') ||
              L('giriş yok', 'no inputs', '无输入')}
            {' → '}
            {ep.returns.map((r) => r.component || r.label).join(', ') || '?'}
          </span>
        </div>
      ))}
      <div className="dim small">
        {L(
          '“← prompt” gibi oklar AssetForge’un o girişe ne yazacağını gösterir; diğerleri varsayılanla gider. Düğümdeki “Sabit değerler (JSON)” ile değiştirebilirsiniz.',
          'Arrows like “← prompt” show what AssetForge writes into that input; the others use their defaults. You can change them with “Fixed values (JSON)” on the node.',
          '像“← prompt”这样的箭头表示造物工坊要写入该输入的内容；其余输入使用默认值。可在节点上用“Fixed values (JSON)”修改。'
        )}
      </div>
    </div>
  )
}

function Row({ b, st, refresh }: { b: CustomBackend; st?: BackendStatus; refresh: () => Promise<void> }) {
  const { setSettings, toast } = useStore()
  const [json, setJson] = useState(() => recipeToJson(b.recipe))
  const [open, setOpen] = useState(!st?.installed)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState('')
  const [lines, setLines] = useState<string[]>([])
  const [eps, setEps] = useState<GradioEndpointInfo[] | null>(null)
  useEffect(() => setJson(recipeToJson(b.recipe)), [b.recipe])
  useEffect(() => window.forge.backends.onLog((m) => m.id === b.id && setLines((x) => [...x.slice(-400), m.line])), [b.id])

  const act = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key)
    try {
      await fn()
      if (ok) toast(ok, 'ok')
    } catch (e) {
      toast(clean(e), 'error')
    } finally {
      setBusy('')
      setSettings(await window.forge.settings.get())
      await refresh()
    }
  }
  const dirty = json.trim() !== recipeToJson(b.recipe).trim()
  const saveRecipe = () => act('save', () => window.forge.backends.setRecipe(b.id, json), 'Tarif kaydedildi')
  const led = st?.healthy ? 'on' : st?.running ? 'wait' : ''
  const state = !st
    ? '…'
    : st.healthy
      ? L(`çalışıyor · ${st.url}`, `running · ${st.url}`, `运行中 · ${st.url}`)
      : st.running
        ? L('açılıyor…', 'starting…', '正在启动…')
        : st.installed
          ? st.stale
            ? L('tarif değişti: yeniden kurun', 'recipe changed: reinstall', '安装配置已更改：请重新安装')
            : L('kurulu · kapalı', 'installed · stopped', '已安装 · 已停止')
          : st.cloned
            ? L('indirildi · kurulmadı', 'downloaded · not installed', '已下载 · 未安装')
            : L('depo yok', 'no repository', '无仓库')

  return (
    <div className="mcp-row">
      <div className="row">
        <span className="svc" style={{ padding: 0, margin: 0, border: 0, background: 'none' }}>
          <span className={`led ${led}`} />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{b.name}</b> <span className="chip">{b.recipe.api === 'gradio' ? 'Gradio' : 'HTTP'}</span>
          <div className="muted small ellipsis">
            {state} · {b.recipe.repo}
          </div>
        </div>
        {st?.installed && !st.stale && (st.running || st.healthy) ? (
          <button className="btn" disabled={!!busy} onClick={() => act('stop', () => window.forge.backends.stop(b.id))}>
            {L('Durdur', 'Stop', '停止')}
          </button>
        ) : (
          st?.installed &&
          !st.stale && (
            <button className="btn primary" disabled={!!busy} onClick={() => act('start', () => window.forge.backends.start(b.id), L(`${b.name} hazır`, `${b.name} is ready`, `${b.name} 已就绪`))}>
              {busy === 'start' ? <span className="spinner" /> : <Icon name="play" size={13} />} {L('Başlat', 'Start', '启动')}
            </button>
          )
        )}
        {st?.healthy && (
          <button className="btn" title={L('Uygulamayı tarayıcıda aç', 'Open the app in the browser', '在浏览器中打开应用')} onClick={() => window.forge.backends.open(b.id)}>
            <Icon name="link" size={13} /> {L('Aç', 'Open', '打开')}
          </button>
        )}
        <button
          className={`btn ${!st?.installed || st.stale ? 'primary' : ''}`}
          disabled={!!busy || dirty}
          title={dirty ? L('Önce tarifi kaydedin', 'Save the recipe first', '请先保存安装配置') : undefined}
          onClick={() => setConfirm(true)}
        >
          {busy === 'install' ? <span className="spinner" /> : st?.installed ? L('Yeniden kur', 'Reinstall', '重新安装') : L('Kur', 'Install', '安装')}
        </button>
        <button className="btn ghost" title={L('Tarif', 'Recipe', '安装配置')} onClick={() => setOpen(!open)}>
          <Icon name="settings" size={14} />
        </button>
        <button className="btn ghost" title={L('Klasörü aç', 'Open folder', '打开文件夹')} onClick={() => window.forge.backends.folder(b.id)}>
          <Icon name="folder" size={14} />
        </button>
        <button
          className="btn ghost"
          title={L('Kaldır (klasörü ve indirilen dosyaları siler)', 'Remove (deletes the folder and downloaded files)', '移除（会删除文件夹和已下载的文件）')}
          disabled={!!busy}
          onClick={() => act('remove', () => window.forge.backends.remove(b.id), L(`${b.name} kaldırıldı`, `${b.name} removed`, `${b.name} 已移除`))}
        >
          <Icon name="trash" size={14} />
        </button>
      </div>

      {confirm && (
        <div className="set-note warn" style={{ flexDirection: 'column', alignItems: 'stretch', marginTop: 8 }}>
          <b>
            {L(
              'Bu komutlar bilgisayarınızda, deponun klasöründe tam yetkiyle çalışacak:',
              'These commands will run on your computer, in the repository folder, with full rights:',
              '这些命令将以完整权限在这台电脑的仓库文件夹中运行：'
            )}
          </b>
          <div className="console" style={{ maxHeight: 160 }}>
            {[
              `git clone ${b.recipe.repo}${b.recipe.ref ? ` (${b.recipe.ref})` : ''}`,
              ...(b.recipe.python ? [`uv venv --python ${b.recipe.python}`] : []),
              ...b.recipe.install,
              L(`başlatma: ${b.recipe.start}`, `start: ${b.recipe.start}`, `启动：${b.recipe.start}`)
            ].join('\n')}
          </div>
          <span className="small">
            {L(
              'Yalnızca güvendiğiniz depoları kurun. Kurulum indirme boyutuna göre uzun sürebilir.',
              'Only install repositories you trust. Installing can take a while depending on download size.',
              '只安装你信任的仓库。安装耗时取决于下载大小，可能需要一段时间。'
            )}
          </span>
          <div className="row">
            <span className="spacer" />
            <button className="btn ghost" onClick={() => setConfirm(false)}>
              {L('Vazgeç', 'Cancel', '取消')}
            </button>
            <button
              className="btn primary"
              onClick={() => {
                setConfirm(false)
                setLines([])
                void act('install', () => window.forge.backends.install(b.id), L(`${b.name} kuruldu`, `${b.name} installed`, `${b.name} 已安装`))
              }}
            >
              {L('Onayla ve kur', 'Confirm and install', '确认并安装')}
            </button>
          </div>
        </div>
      )}

      {open && (
        <div style={{ marginTop: 8 }}>
          <textarea
            className="input"
            rows={14}
            spellCheck={false}
            style={{ width: '100%', fontFamily: 'Cascadia Mono, Consolas, monospace', fontSize: 12 }}
            value={json}
            onChange={(e) => setJson(e.target.value)}
          />
          <div className="row" style={{ marginTop: 6, flexWrap: 'wrap' }}>
            <span className="dim small" style={{ flex: 1, minWidth: 240 }}>
              <code>{'{uv}'}</code> <code>{'{python}'}</code> <code>{'{port}'}</code> <code>{'{repo}'}</code>{' '}
              {L(' yer tutucuları doldurulur. Modeller ', ' placeholders are filled in. Models go into the shared ', ' 占位符会被替换。模型会下载到共享 ')}
              <code>_hf</code>
              {L(' ortak önbelleğine iner. Bu tarifi depoya ', ' cache. Put this recipe in the repository as ', ' 缓存中。把配置命名为 ')}
              <code>assetforge.json</code>
              {L(' olarak koyarsanız herkes tek tıkla kurar.', ' and anyone can install it in one click.', ' 放进仓库，任何人都能一键安装。')}
            </span>
            {dirty && (
              <button className="btn ghost" onClick={() => setJson(recipeToJson(b.recipe))}>
                {L('Geri al', 'Revert', '还原')}
              </button>
            )}
            <button className="btn" disabled={!dirty || busy === 'save'} onClick={saveRecipe}>
              {L('Tarifi kaydet', 'Save recipe', '保存安装配置')}
            </button>
          </div>
        </div>
      )}

      <div className="row" style={{ marginTop: 6 }}>
        {b.recipe.api === 'gradio' && st?.healthy && (
          <button
            className="btn ghost"
            disabled={busy === 'eps'}
            onClick={async () => {
              setBusy('eps')
              try {
                setEps(await window.forge.backends.inspect(st.url))
              } catch (e) {
                toast(clean(e), 'error')
              } finally {
                setBusy('')
              }
            }}
          >
            {busy === 'eps' ? <span className="spinner" /> : <Icon name="list" size={13} />} {L('Uç noktaları göster', 'Show endpoints', '显示端点')}
          </button>
        )}
        <button className="btn ghost" onClick={async () => setLines((await window.forge.backends.logs(b.id)).split(/\r?\n/).slice(-200))}>
          <Icon name="terminal" size={13} /> {L('Sunucu günlüğü', 'Server log', '服务器日志')}
        </button>
      </div>
      {eps && <Endpoints list={eps} />}
      {lines.length > 0 && <div className="console">{lines.join('\n')}</div>}
    </div>
  )
}

export default function CustomBackends() {
  const { settings, setSettings, toast } = useStore()
  const s = settings!
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState('')
  const [notes, setNotes] = useState<string[]>([])
  const [lines, setLines] = useState<string[]>([])
  const [status, setStatus] = useState<Record<string, BackendStatus>>({})
  const [probe, setProbe] = useState('')
  const [eps, setEps] = useState<GradioEndpointInfo[] | null>(null)

  const refresh = useCallback(async () => {
    try {
      const list = await window.forge.backends.status()
      setStatus(Object.fromEntries(list.map((x) => [x.id, x])))
    } catch {
      /* bir sonraki turda */
    }
  }, [])
  useEffect(() => {
    void refresh()
    const t = window.setInterval(refresh, 8000)
    const off = window.forge.backends.onLog((m) => m.id === '_add' && setLines((x) => [...x.slice(-100), m.line]))
    return () => {
      window.clearInterval(t)
      off()
    }
  }, [refresh])

  const add = async () => {
    setBusy('add')
    setLines([])
    setNotes([])
    try {
      const r = await window.forge.backends.add(url)
      setNotes(r.notes)
      setUrl('')
      setSettings(await window.forge.settings.get())
      toast(
        L(
          `${r.backend.name} indirildi; tarifi gözden geçirip “Kur”a basın`,
          `${r.backend.name} downloaded; review the recipe and press “Install”`,
          `${r.backend.name} 已下载；请检查安装配置后点击“安装”。`
        ),
        'ok'
      )
    } catch (e) {
      toast(clean(e), 'error')
    } finally {
      setBusy('')
      void refresh()
    }
  }

  return (
    <div>
      <div className="row" style={{ marginBottom: 8 }}>
        <input
          className="input"
          style={{ flex: 1 }}
          placeholder={L('https://github.com/kullanıcı/proje', 'https://github.com/user/project', 'https://github.com/user/project')}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && url.trim() && add()}
        />
        <button className="btn primary" disabled={!url.trim() || busy === 'add'} onClick={add}>
          {busy === 'add' ? <span className="spinner" /> : <Icon name="plus" size={13} />} {L('Depodan ekle', 'Add from repository', '从仓库添加')}
        </button>
      </div>
      {busy === 'add' && lines.length > 0 && <div className="console">{lines.join('\n')}</div>}
      {notes.length > 0 && (
        <div className="set-note">
          <Icon name="book" size={15} />
          <span>
            {notes.map((n) => (
              <div key={n}>{n}</div>
            ))}
          </span>
        </div>
      )}
      {s.customBackends.map((b) => (
        <Row key={b.id} b={b} st={status[b.id]} refresh={refresh} />
      ))}

      <div className="row" style={{ marginTop: 10 }}>
        <input
          className="input"
          style={{ flex: 1 }}
          placeholder={L(
            'Çalışan bir Gradio uygulamasını incele: http://127.0.0.1:7860 ya da https://…hf.space',
            'Inspect a running Gradio app: http://127.0.0.1:7860 or https://…hf.space',
            '检查运行中的 Gradio 应用：http://127.0.0.1:7860 或 https://…hf.space'
          )}
          value={probe}
          onChange={(e) => setProbe(e.target.value)}
        />
        <button
          className="btn"
          disabled={!probe.trim() || busy === 'probe'}
          onClick={async () => {
            setBusy('probe')
            try {
              setEps(await window.forge.backends.inspect(probe))
            } catch (e) {
              setEps(null)
              toast(clean(e), 'error')
            } finally {
              setBusy('')
            }
          }}
        >
          {busy === 'probe' ? <span className="spinner" /> : <Icon name="search" size={13} />} {L('İncele', 'Inspect', '检查')}
        </button>
      </div>
      {eps && <Endpoints list={eps} />}
      <p className="dim small" style={{ marginTop: 8 }}>
        {L(
          'Kurulan arka uçlar ve adresini bildiğiniz Gradio uygulamaları (Pinokio, başka bir bilgisayar, Hugging Face Space) hatlarda Gradio Uygulaması düğümüyle kullanılır. Depo kodu bu bilgisayarda sizin yetkinizle çalışır; yalnızca güvendiğiniz projeleri kurun.',
          'Installed backends and Gradio apps whose address you know (Pinokio, another computer, a Hugging Face Space) are used in pipelines with the Gradio App node. Repository code runs on this computer with your rights; only install projects you trust.',
          '已安装的后端，以及你知道地址的 Gradio 应用（Pinokio、另一台电脑、Hugging Face Space），都可以在管线中通过 Gradio App 节点使用。仓库代码会在这台电脑上以你的权限运行；请只安装你信任的项目。'
        )}
      </p>
    </div>
  )
}
