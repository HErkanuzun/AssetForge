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
  negative: L('negatif', 'negative'),
  seed: 'seed',
  seconds: L('süre', 'duration'),
  image: L('görsel', 'image'),
  model: '3D model',
  audio: L('ses', 'audio'),
  file: L('dosya', 'file')
}
const clean = (e: unknown) => (e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')

function Endpoints({ list }: { list: GradioEndpointInfo[] }) {
  if (!list.length) return <div className="dim small">{L('API’ye açık uç nokta yok.', 'No endpoints are open to the API.')}</div>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 6 }}>
      {list.map((ep) => (
        <div key={ep.name} className="small">
          <code>{ep.name}</code>{' '}
          <span className="muted">
            {ep.params.map((p) => `${p.name}${p.role ? ` ← ${ROLE_LABEL[p.role] ?? p.role}` : p.hasDefault ? ` = ${JSON.stringify(p.default)?.slice(0, 24)}` : ''}`).join(' · ') ||
              L('giriş yok', 'no inputs')}
            {' → '}
            {ep.returns.map((r) => r.component || r.label).join(', ') || '?'}
          </span>
        </div>
      ))}
      <div className="dim small">
        {L(
          '“← prompt” gibi oklar AssetForge’un o girişe ne yazacağını gösterir; diğerleri varsayılanla gider. Düğümdeki “Sabit değerler (JSON)” ile değiştirebilirsiniz.',
          'Arrows like “← prompt” show what AssetForge writes into that input; the others use their defaults. You can change them with “Fixed values (JSON)” on the node.'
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
      ? L(`çalışıyor · ${st.url}`, `running · ${st.url}`)
      : st.running
        ? L('açılıyor…', 'starting…')
        : st.installed
          ? st.stale
            ? L('tarif değişti: yeniden kurun', 'recipe changed: reinstall')
            : L('kurulu · kapalı', 'installed · stopped')
          : st.cloned
            ? L('indirildi · kurulmadı', 'downloaded · not installed')
            : L('depo yok', 'no repository')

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
            {L('Durdur', 'Stop')}
          </button>
        ) : (
          st?.installed &&
          !st.stale && (
            <button className="btn primary" disabled={!!busy} onClick={() => act('start', () => window.forge.backends.start(b.id), L(`${b.name} hazır`, `${b.name} is ready`))}>
              {busy === 'start' ? <span className="spinner" /> : <Icon name="play" size={13} />} {L('Başlat', 'Start')}
            </button>
          )
        )}
        {st?.healthy && (
          <button className="btn" title={L('Uygulamayı tarayıcıda aç', 'Open the app in the browser')} onClick={() => window.forge.backends.open(b.id)}>
            <Icon name="link" size={13} /> {L('Aç', 'Open')}
          </button>
        )}
        <button
          className={`btn ${!st?.installed || st.stale ? 'primary' : ''}`}
          disabled={!!busy || dirty}
          title={dirty ? L('Önce tarifi kaydedin', 'Save the recipe first') : undefined}
          onClick={() => setConfirm(true)}
        >
          {busy === 'install' ? <span className="spinner" /> : st?.installed ? L('Yeniden kur', 'Reinstall') : L('Kur', 'Install')}
        </button>
        <button className="btn ghost" title={L('Tarif', 'Recipe')} onClick={() => setOpen(!open)}>
          <Icon name="settings" size={14} />
        </button>
        <button className="btn ghost" title={L('Klasörü aç', 'Open folder')} onClick={() => window.forge.backends.folder(b.id)}>
          <Icon name="folder" size={14} />
        </button>
        <button
          className="btn ghost"
          title={L('Kaldır (klasörü ve indirilen dosyaları siler)', 'Remove (deletes the folder and downloaded files)')}
          disabled={!!busy}
          onClick={() => act('remove', () => window.forge.backends.remove(b.id), L(`${b.name} kaldırıldı`, `${b.name} removed`))}
        >
          <Icon name="trash" size={14} />
        </button>
      </div>

      {confirm && (
        <div className="set-note warn" style={{ flexDirection: 'column', alignItems: 'stretch', marginTop: 8 }}>
          <b>{L('Bu komutlar bilgisayarınızda, deponun klasöründe tam yetkiyle çalışacak:', 'These commands will run on your computer, in the repository folder, with full rights:')}</b>
          <div className="console" style={{ maxHeight: 160 }}>
            {[
              `git clone ${b.recipe.repo}${b.recipe.ref ? ` (${b.recipe.ref})` : ''}`,
              ...(b.recipe.python ? [`uv venv --python ${b.recipe.python}`] : []),
              ...b.recipe.install,
              L(`başlatma: ${b.recipe.start}`, `start: ${b.recipe.start}`)
            ].join('\n')}
          </div>
          <span className="small">
            {L('Yalnızca güvendiğiniz depoları kurun. Kurulum indirme boyutuna göre uzun sürebilir.', 'Only install repositories you trust. Installing can take a while depending on download size.')}
          </span>
          <div className="row">
            <span className="spacer" />
            <button className="btn ghost" onClick={() => setConfirm(false)}>
              {L('Vazgeç', 'Cancel')}
            </button>
            <button
              className="btn primary"
              onClick={() => {
                setConfirm(false)
                setLines([])
                void act('install', () => window.forge.backends.install(b.id), L(`${b.name} kuruldu`, `${b.name} installed`))
              }}
            >
              {L('Onayla ve kur', 'Confirm and install')}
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
              {L(' yer tutucuları doldurulur. Modeller ', ' placeholders are filled in. Models go into the shared ')}
              <code>_hf</code>
              {L(' ortak önbelleğine iner. Bu tarifi depoya ', ' cache. Put this recipe in the repository as ')}
              <code>assetforge.json</code>
              {L(' olarak koyarsanız herkes tek tıkla kurar.', ' and anyone can install it in one click.')}
            </span>
            {dirty && (
              <button className="btn ghost" onClick={() => setJson(recipeToJson(b.recipe))}>
                {L('Geri al', 'Revert')}
              </button>
            )}
            <button className="btn" disabled={!dirty || busy === 'save'} onClick={saveRecipe}>
              {L('Tarifi kaydet', 'Save recipe')}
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
            {busy === 'eps' ? <span className="spinner" /> : <Icon name="list" size={13} />} {L('Uç noktaları göster', 'Show endpoints')}
          </button>
        )}
        <button className="btn ghost" onClick={async () => setLines((await window.forge.backends.logs(b.id)).split(/\r?\n/).slice(-200))}>
          <Icon name="terminal" size={13} /> {L('Sunucu günlüğü', 'Server log')}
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
      toast(L(`${r.backend.name} indirildi; tarifi gözden geçirip “Kur”a basın`, `${r.backend.name} downloaded; review the recipe and press “Install”`), 'ok')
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
          placeholder={L('https://github.com/kullanıcı/proje', 'https://github.com/user/project')}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && url.trim() && add()}
        />
        <button className="btn primary" disabled={!url.trim() || busy === 'add'} onClick={add}>
          {busy === 'add' ? <span className="spinner" /> : <Icon name="plus" size={13} />} {L('Depodan ekle', 'Add from repository')}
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
          placeholder={L('Çalışan bir Gradio uygulamasını incele: http://127.0.0.1:7860 ya da https://…hf.space', 'Inspect a running Gradio app: http://127.0.0.1:7860 or https://…hf.space')}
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
          {busy === 'probe' ? <span className="spinner" /> : <Icon name="search" size={13} />} {L('İncele', 'Inspect')}
        </button>
      </div>
      {eps && <Endpoints list={eps} />}
      <p className="dim small" style={{ marginTop: 8 }}>
        {L(
          'Kurulan arka uçlar ve adresini bildiğiniz Gradio uygulamaları (Pinokio, başka bir bilgisayar, Hugging Face Space) hatlarda Gradio Uygulaması düğümüyle kullanılır. Depo kodu bu bilgisayarda sizin yetkinizle çalışır; yalnızca güvendiğiniz projeleri kurun.',
          'Installed backends and Gradio apps whose address you know (Pinokio, another computer, a Hugging Face Space) are used in pipelines with the Gradio App node. Repository code runs on this computer with your rights; only install projects you trust.'
        )}
      </p>
    </div>
  )
}
