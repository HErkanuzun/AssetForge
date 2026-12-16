// SPDX-License-Identifier: AGPL-3.0-only
// Ayarlar → Yerel araçlar → ComfyUI sunucuları: bu bilgisayar, ağdaki diğer bilgisayarlar, uzak GPU.
// Her satırda ad ve adres doğrudan düzenlenir; token şifreli saklanır. Düğümler "Otomatik" ya da bir sunucu seçer.
import { useCallback, useEffect, useState } from 'react'
import type { ComfyServer, ComfyServerState, SettingsPatch } from '../../../shared/types'
import { normalizeComfyUrl } from '../../../shared/comfyServers'
import { useStore } from '../store'
import { Icon } from './icons'
import { Toggle } from './ui'

import { L } from '../../../shared/i18n'
const rid = () => `cs_${Math.random().toString(36).slice(2, 8)}`
const strip = (list: (ComfyServer & { hasToken?: boolean })[]): ComfyServer[] => list.map(({ id, name, url, enabled, managed }) => ({ id, name, url, enabled, managed }))

export default function ComfyServers() {
  const { settings, setSettings, toast } = useStore()
  const s = settings!
  const [states, setStates] = useState<Record<string, ComfyServerState>>({})
  const [found, setFound] = useState<{ url: string; info: string; known: boolean }[] | null>(null)
  const [tokens, setTokens] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState('')

  const patch = async (p: SettingsPatch) => setSettings(await window.forge.settings.set(p))
  const setServers = (list: (ComfyServer & { hasToken?: boolean })[]) => patch({ comfyServers: strip(list) })
  const edit = (id: string, ch: Partial<ComfyServer>) => setServers(s.comfyServers.map((x) => (x.id === id ? { ...x, ...ch } : x)))

  const refresh = useCallback(async () => {
    try {
      const list = await window.forge.comfy.servers()
      setStates(Object.fromEntries(list.map((x) => [x.id, x])))
    } catch {
      /* bir sonraki turda */
    }
  }, [])
  useEffect(() => {
    void refresh()
    const t = window.setInterval(refresh, 10000)
    return () => window.clearInterval(t)
  }, [refresh])

  const test = async (x: ComfyServer) => {
    setBusy(`test:${x.id}`)
    try {
      const info = await window.forge.testComfy(x.id, { url: x.url, token: tokens[x.id] || undefined })
      toast(`${x.name}: ${info}`, 'ok')
    } catch (e) {
      toast(`${x.name}: ${(e as Error).message}`, 'error')
    } finally {
      setBusy('')
      void refresh()
    }
  }

  const saveToken = async (id: string, value: string) => {
    await patch({ comfyTokens: { [id]: value } })
    setTokens((t) => ({ ...t, [id]: '' }))
    toast(value ? L('Token kaydedildi', 'Token saved', '令牌已保存') : L('Token silindi', 'Token removed', '令牌已删除'), 'ok')
    void refresh()
  }

  const discover = async () => {
    setBusy('discover')
    try {
      const list = await window.forge.comfy.discover()
      setFound(list)
      if (!list.length)
        toast(
          L(
            'Bu bilgisayarda çalışan ComfyUI bulunamadı (8188, 8000, 8189, 8190, 8001)',
            'No running ComfyUI found on this computer (8188, 8000, 8189, 8190, 8001)',
            '这台电脑上未发现正在运行的 ComfyUI（8188、8000、8189、8190、8001）'
          ),
          'info'
        )
    } finally {
      setBusy('')
    }
  }

  const add = (url = '', name = '') => {
    const n = s.comfyServers.filter((x) => !x.managed).length + 1
    void setServers([...s.comfyServers, { id: rid(), name: name || `ComfyUI ${n}`, url, enabled: true }])
  }

  return (
    <div className="comfy-servers">
      {s.comfyServers.map((x) => {
        const st = states[x.id]
        const led = st?.online ? 'on' : ''
        return (
          <div key={x.id} className="mcp-row">
            <div className="row" style={{ marginBottom: 8 }}>
              <span className="svc" style={{ padding: 0, margin: 0, border: 0, background: 'none' }}>
                <span className={`led ${led}`} title={st?.online ? L('Açık', 'Online', '在线') : (st?.error ?? L('Kapalı', 'Offline', '离线'))} />
              </span>
              <input className="input" style={{ width: 200 }} value={x.name} title={L('Ad', 'Name', '名称')} onChange={(e) => edit(x.id, { name: e.target.value })} />
              <input
                className="input"
                style={{ flex: 1 }}
                value={x.url}
                placeholder="http://192.168.1.20:8188"
                title={L('Adres', 'Address', '地址')}
                onChange={(e) => edit(x.id, { url: e.target.value })}
                onBlur={(e) => {
                  const v = normalizeComfyUrl(e.target.value)
                  if (v !== x.url) void edit(x.id, { url: v })
                }}
              />
              <button className="btn" disabled={busy === `test:${x.id}` || !x.url.trim()} onClick={() => test(x)}>
                {busy === `test:${x.id}` ? <span className="spinner" /> : L('Test et', 'Test', '测试')}
              </button>
              {st?.online && (
                <button
                  className="btn"
                  title={L('ComfyUI’ın düğüm editörünü tarayıcıda açar', 'Opens the ComfyUI node editor in the browser', '在浏览器中打开 ComfyUI 节点编辑器')}
                  onClick={() => window.forge.comfy.open(x.id)}
                >
                  <Icon name="link" size={13} /> {L('Aç', 'Open', '打开')}
                </button>
              )}
              {!x.managed && (
                <button className="btn ghost" title={L('Sunucuyu kaldır', 'Remove server', '移除服务器')} onClick={() => setServers(s.comfyServers.filter((y) => y.id !== x.id))}>
                  <Icon name="trash" size={14} />
                </button>
              )}
            </div>
            <div className="row">
              <Toggle value={x.enabled} onChange={(v) => edit(x.id, { enabled: v })} label={L('Etkin', 'Enabled', '已启用')} />
              {x.managed && <span className="chip">{L('AssetForge kurulumu', 'AssetForge install', '造物工坊自带')}</span>}
              {st?.online ? (
                <span className="chip ok ellipsis" style={{ maxWidth: 340 }} title={st.info}>
                  {st.info}
                  {st.queue ? L(` · kuyruk ${st.queue}`, ` · queue ${st.queue}`, ` · 队列 ${st.queue}`) : ''}
                </span>
              ) : (
                st?.error && (
                  <span className={`chip ${x.managed ? '' : 'pink'} ellipsis`} style={{ maxWidth: 340 }} title={st.error}>
                    {/token|reddetti|refused|ComfyUI değil|not ComfyUI/i.test(st.error)
                      ? st.error
                      : x.managed
                        ? L('kapalı · kuruluysa gerekince kendiliğinden açılır', 'off · starts by itself when needed if installed', '已关闭 · 已安装时会在需要时自动启动')
                        : L('kapalı / ulaşılamıyor', 'off / unreachable', '已关闭 / 无法连接')}
                  </span>
                )
              )}
              <span className="spacer" />
              {!x.managed &&
                (x.hasToken ? (
                  <>
                    <span className="chip ok">{L('token kayıtlı', 'token saved', '令牌已保存')}</span>
                    <button className="btn ghost" onClick={() => saveToken(x.id, '')}>
                      {L('Sil', 'Delete', '删除')}
                    </button>
                  </>
                ) : (
                  <>
                    <input
                      className="input"
                      type="password"
                      style={{ width: 200 }}
                      placeholder={L('Token (isteğe bağlı)', 'Token (optional)', '令牌（可选）')}
                      title={L(
                        'Sunucu bir parola/token istiyorsa (ters vekil, kiralık GPU). Authorization: Bearer olarak gönderilir.',
                        'If the server asks for a password/token (reverse proxy, rented GPU). Sent as Authorization: Bearer.',
                        '如果服务器要求输入密码/令牌（反向代理、租用的 GPU），会以 Authorization: Bearer 方式发送。'
                      )}
                      value={tokens[x.id] ?? ''}
                      onChange={(e) => setTokens((t) => ({ ...t, [x.id]: e.target.value }))}
                    />
                    <button className="btn" disabled={!tokens[x.id]?.trim()} onClick={() => saveToken(x.id, tokens[x.id])}>
                      {L('Kaydet', 'Save', '保存')}
                    </button>
                  </>
                ))}
            </div>
          </div>
        )
      })}

      <div className="row" style={{ flexWrap: 'wrap', margin: '4px 0 10px' }}>
        <button className="btn" onClick={() => add()}>
          <Icon name="plus" size={13} /> {L('Sunucu ekle', 'Add server', '添加服务器')}
        </button>
        <button
          className="btn"
          disabled={busy === 'discover'}
          onClick={discover}
          title={L(
            '8188 (ComfyUI), 8000 (ComfyUI Desktop) ve yakın portları dener',
            'Tries 8188 (ComfyUI), 8000 (ComfyUI Desktop) and nearby ports',
            '尝试 8188（ComfyUI）、8000（ComfyUI Desktop）及相邻端口'
          )}
        >
          {busy === 'discover' ? <span className="spinner" /> : <Icon name="search" size={13} />} {L('Bu bilgisayarda ara', 'Search this computer', '搜索这台电脑')}
        </button>
        <span className="spacer" />
        <span className="dim small">{L('Varsayılan sunucu', 'Default server', '默认服务器')}</span>
        <select className="input" style={{ width: 220 }} value={s.comfyDefaultServer || 'auto'} onChange={(e) => patch({ comfyDefaultServer: e.target.value })}>
          <option value="auto">{L('Otomatik', 'Automatic', '自动')}</option>
          {s.comfyServers.map((x) => (
            <option key={x.id} value={x.id}>
              {x.enabled ? x.name : L(`${x.name} (kapalı)`, `${x.name} (off)`, `${x.name}（已关闭）`)}
            </option>
          ))}
        </select>
      </div>

      {found && found.length > 0 && (
        <div className="set-note" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
          {found.map((f) => (
            <div key={f.url} className="row">
              <Icon name="check" size={14} />
              <span style={{ flex: 1 }}>
                <b>{f.url}</b> <span className="muted small">{f.info}</span>
              </span>
              {f.known ? (
                <span className="dim small">{L('listede var', 'already listed', '列表中已有')}</span>
              ) : (
                <button
                  className="btn"
                  onClick={() => {
                    add(f.url, f.url.endsWith(':8000') ? 'ComfyUI Desktop' : L('Bu bilgisayar (kendi ComfyUI’ım)', 'This computer (my own ComfyUI)', '这台电脑（我自己的 ComfyUI）'))
                    setFound(found.map((y) => (y.url === f.url ? { ...y, known: true } : y)))
                  }}
                >
                  <Icon name="plus" size={13} /> {L('Ekle', 'Add', '添加')}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <p className="dim small">
        <b>{L('Otomatik', 'Automatic', '自动')}</b>
        {L(
          ': açık, workflow’un düğüm ve modelleri kurulu, kuyruğu en kısa sunucu seçilir; uymayanlar iş günlüğünde nedeniyle yazılır. Başka bir bilgisayardaki ComfyUI’ı kullanmak için orada ComfyUI’ı ',
          ': picks the server that is online, has the workflow’s nodes and models, and has the shortest queue; the ones that do not fit are logged in the job with the reason. To use ComfyUI on another computer, start it there with ',
          ': 选择在线、已安装该工作流的节点和模型且队列最短的服务器；不符合条件的服务器会在任务日志中记录原因。要使用另一台电脑上的 ComfyUI，请在那边用 '
        )}
        <code>--listen 0.0.0.0</code>
        {L(
          ' ile başlatın ve güvenlik duvarında portuna (ör. 8188) izin verin. ComfyUI’ın kendi parolası yoktur; yalnızca güvendiğiniz ev/ofis ağında açın, internete açacaksanız token isteyen bir vekilin arkasına koyun.',
          ' and allow its port (e.g. 8188) in the firewall. ComfyUI has no password of its own; only open it on a home/office network you trust, and put it behind a token-checking proxy if you expose it to the internet.',
          ' 启动，并在防火墙中放行其端口（例如 8188）。ComfyUI 本身没有密码；只在你信任的家庭或办公网络中开放，如需暴露到互联网，请放在会校验令牌的代理后面。'
        )}
      </p>
    </div>
  )
}
