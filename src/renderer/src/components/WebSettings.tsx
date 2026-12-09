// SPDX-License-Identifier: AGPL-3.0-only
// Ayarlar → Web ve paylaşım: tarayıcıdan aynı arayüz, sahip hesabı, davet bağlantıları, kişiler ve roller
import { CardHead, confirmDialog } from './overlay'
import { useCallback, useEffect, useState } from 'react'
import type { WebRole, WebStatus } from '../../../shared/types'
import { useStore } from '../store'
import { AsyncButton, Field, Select, TextInput, Toggle } from './ui'
import { Icon } from './icons'

import { L } from '../../../shared/i18n'
const ROLE: Record<WebRole, string> = { owner: L('Sahip', 'Owner'), editor: L('Editör', 'Editor'), viewer: L('İzleyici', 'Viewer') }
const ROLE_HELP: Record<WebRole, string> = {
  owner: L('Her şey, Ayarlar dahil', 'Everything, including Settings'),
  editor: L(
    'Asset, hat, brief, tasarım düzenler ve üretim başlatır. Ayarlar, anahtarlar, kurulumlar ve Unreal Python’a dokunamaz.',
    'Edits assets, pipelines, briefs and designs and starts generation. Cannot touch Settings, keys, installs or Unreal Python.'
  ),
  viewer: L('Yalnızca görüntüler', 'View only')
}

const ago = (t?: number) => {
  if (!t) return L('hiç', 'never')
  const m = Math.round((Date.now() - t) / 60_000)
  if (m < 1) return L('şimdi', 'now')
  if (m < 60) return L(`${m} dk önce`, `${m} min ago`)
  const h = Math.round(m / 60)
  return h < 48 ? L(`${h} sa önce`, `${h} h ago`) : L(`${Math.round(h / 24)} gün önce`, `${Math.round(h / 24)} days ago`)
}
const left = (t: number) => {
  const h = Math.max(0, Math.round((t - Date.now()) / 3600_000))
  return h < 48 ? L(`${h} sa`, `${h} h`) : L(`${Math.round(h / 24)} gün`, `${Math.round(h / 24)} days`)
}

function Card({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <CardHead title={title} desc={desc} />
      {children}
    </section>
  )
}

export default function WebSettings() {
  const { settings, setSettings, toast } = useStore()
  const s = settings!
  const cfg = s.web
  const [st, setSt] = useState<WebStatus | null>(null)
  const [port, setPort] = useState(String(cfg.port))
  const [owner, setOwner] = useState({ name: '', password: '' })
  const [inv, setInv] = useState<{ role: WebRole; hours: string; uses: string }>({ role: 'editor', hours: '72', uses: '1' })
  const [lastLink, setLastLink] = useState('')

  const refresh = useCallback(() => window.forge.web.status().then(setSt, () => undefined), [])
  useEffect(() => {
    refresh()
    const t = window.setInterval(refresh, 4000)
    return () => window.clearInterval(t)
  }, [refresh])

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn()
      if (ok) toast(ok, 'ok')
    } catch (e) {
      toast((e as Error).message, 'error')
    }
    await refresh()
  }
  const patchWeb = (p: Partial<typeof cfg>) => run(async () => setSettings(await window.forge.settings.set({ web: { ...cfg, ...p } })))
  const copy = (text: string) =>
    navigator.clipboard.writeText(text).then(
      () => toast(L('Panoya kopyalandı', 'Copied to clipboard'), 'ok'),
      () => toast(text, 'info')
    )

  const users = st?.users ?? []
  const onlineNames = new Set((st?.online ?? []).map((o) => o.name))
  const portNum = Number(port)
  const portOk = Number.isInteger(portNum) && portNum >= 1024 && portNum <= 65535

  return (
    <>
      <Card
        title={L('Web sunucusu', 'Web server')}
        desc={L(
          'AssetForge’u tarayıcıdan da açın: aynı proje, aynı işler, aynı arayüz. Ekip arkadaşlarınız davet bağlantısıyla katılır; herkesin yaptığı değişiklik diğerlerine anında yansır. Üretim bu bilgisayarda ve bu bilgisayarın anahtarlarıyla yapılır.',
          'Open AssetForge in a browser too: same project, same jobs, same UI. Teammates join with an invite link; everyone’s changes show up for the others right away. Generation runs on this computer with this computer’s keys.'
        )}
      >
        <div className="row" style={{ flexWrap: 'wrap', gap: 18 }}>
          <Toggle value={cfg.enabled} onChange={(v) => patchWeb({ enabled: v })} label={L('Sunucu açık', 'Server on')} />
          <Toggle value={cfg.lan} onChange={(v) => patchWeb({ lan: v })} label={L('Yerel ağa aç (diğer bilgisayarlar)', 'Open to the local network (other computers)')} />
          <Toggle value={cfg.headless} onChange={(v) => patchWeb({ headless: v })} label={L('Açılışta pencere açılmasın (yalnızca sunucu)', 'No window at startup (server only)')} />
        </div>
        <div className="grid2" style={{ marginTop: 12 }}>
          <Field label="Port" help={L('1024–65535. Değiştirince sunucu yeniden başlar.', '1024–65535. The server restarts when changed.')}>
            <div className="row">
              <TextInput value={port} onChange={setPort} />
              <AsyncButton disabled={!portOk || portNum === cfg.port} onClick={() => patchWeb({ port: portNum })}>
                {L('Uygula', 'Apply')}
              </AsyncButton>
            </div>
          </Field>
          <Field label={L('Durum', 'Status')}>
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <span className={`web-led ${st?.running ? 'on' : st?.error ? 'err' : ''}`} />
              <span className="small">{st?.running ? L(`Açık · ${st.online.length} bağlı`, `On · ${st.online.length} connected`) : st?.error ? st.error : L('Kapalı', 'Off')}</span>
            </div>
          </Field>
        </div>
        {st?.running && (
          <div className="set-note" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
            {st.urls.map((u, i) => (
              <div key={u} className="row">
                <Icon name="link" size={14} />
                <b className="ellipsis">{u}</b>
                <span className="muted small">{i === 0 ? L('bu bilgisayar', 'this computer') : L('yerel ağ', 'local network')}</span>
                <span className="spacer" />
                <button className="btn" onClick={() => copy(u)}>
                  {L('Kopyala', 'Copy')}
                </button>
              </div>
            ))}
            {!cfg.lan && (
              <span className="dim small">
                {L(
                  'Yalnızca bu bilgisayardan açılır. Başkaları katılacaksa “Yerel ağa aç”ı açın ya da aşağıdaki tünel yollarından birini kullanın.',
                  'Only opens from this computer. If others will join, turn on “Open to the local network” or use one of the tunnel options below.'
                )}
              </span>
            )}
          </div>
        )}
        {cfg.enabled && !st?.ownerSet && (
          <div className="set-note">
            <Icon name="x" size={15} />
            <span>{L('Tarayıcıdan girebilmek için önce aşağıdan sahip hesabını oluşturun.', 'To sign in from a browser, first create the owner account below.')}</span>
          </div>
        )}
        {!window.forge.isWeb && (
          <div className="row" style={{ marginTop: 10, flexWrap: 'wrap' }}>
            <AsyncButton
              disabled={!st?.running}
              title={L(
                'Pencere kapanır; sunucu bildirim alanında (saatin yanında) çalışmaya devam eder. Simgeye tıklayınca pencere geri gelir.',
                'The window closes; the server keeps running in the notification area (next to the clock). Click the icon to bring the window back.'
              )}
              onClick={() => run(() => window.forge.web.headless())}
            >
              {L('Pencereyi kapat, sunucu çalışsın', 'Close the window, keep the server running')}
            </AsyncButton>
            <span className="dim small">{L('Komut satırından: AssetForge.exe --headless', 'From the command line: AssetForge.exe --headless')}</span>
          </div>
        )}
      </Card>

      <Card
        title={L('Sahip hesabı', 'Owner account')}
        desc={L(
          'Tarayıcıdan sizin girişiniz. Sahip her şeyi yapabilir (Ayarlar dahil). Parolayı değiştirmek eski oturumları kapatır.',
          'Your sign-in from the browser. The owner can do everything (including Settings). Changing the password signs out old sessions.'
        )}
      >
        <div className="grid2">
          <Field label={L('Ad', 'Name')}>
            <TextInput value={owner.name} onChange={(v) => setOwner({ ...owner, name: v })} placeholder={users.find((u) => u.role === 'owner')?.name ?? L('ör. Deniz', 'e.g. Alex')} />
          </Field>
          <Field label={L('Parola', 'Password')} help={L('En az 8 karakter', 'At least 8 characters')}>
            <TextInput type="password" value={owner.password} onChange={(v) => setOwner({ ...owner, password: v })} />
          </Field>
        </div>
        <AsyncButton
          className="primary"
          disabled={owner.name.trim().length < 2 || owner.password.length < 8}
          onClick={() =>
            run(
              async () => {
                await window.forge.web.setOwner(owner.name, owner.password)
                setOwner({ name: '', password: '' })
              },
              st?.ownerSet ? L('Sahip hesabı güncellendi', 'Owner account updated') : L('Sahip hesabı oluşturuldu', 'Owner account created')
            )
          }
        >
          {st?.ownerSet ? L('Güncelle', 'Update') : L('Oluştur', 'Create')}
        </AsyncButton>
      </Card>

      <Card
        title={L('Davet bağlantıları', 'Invite links')}
        desc={L(
          'Bağlantıyı açan kişi kendi adını ve parolasını seçip katılır. Bağlantıyı yalnızca güvendiğiniz kişilerle paylaşın.',
          'Whoever opens the link picks their own name and password and joins. Only share the link with people you trust.'
        )}
      >
        <div className="row" style={{ flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <Field label={L('Rol', 'Role')} help={ROLE_HELP[inv.role]} wide>
            <Select
              value={inv.role}
              onChange={(v) => setInv({ ...inv, role: v as WebRole })}
              options={[
                { value: 'editor', label: L('Editör — üretir ve düzenler', 'Editor — generates and edits') },
                { value: 'viewer', label: L('İzleyici — yalnızca bakar', 'Viewer — looks only') }
              ]}
            />
          </Field>
        </div>
        <div className="grid2">
          <Field label={L('Geçerlilik', 'Valid for')}>
            <Select
              value={inv.hours}
              onChange={(v) => setInv({ ...inv, hours: v })}
              options={[
                { value: '1', label: L('1 saat', '1 hour') },
                { value: '24', label: L('1 gün', '1 day') },
                { value: '72', label: L('3 gün', '3 days') },
                { value: '168', label: L('1 hafta', '1 week') }
              ]}
            />
          </Field>
          <Field label={L('Kaç kişi kullanabilir', 'How many people can use it')}>
            <Select
              value={inv.uses}
              onChange={(v) => setInv({ ...inv, uses: v })}
              options={[
                { value: '1', label: L('1 kişi', '1 person') },
                { value: '5', label: L('5 kişi', '5 people') },
                { value: '20', label: L('20 kişi', '20 people') }
              ]}
            />
          </Field>
        </div>
        <AsyncButton
          className="primary"
          disabled={!st?.running}
          title={st?.running ? undefined : L('Önce sunucuyu açın', 'Turn on the server first')}
          onClick={() =>
            run(
              async () => {
                const link = await window.forge.web.invite(inv.role, Number(inv.hours), Number(inv.uses))
                setLastLink(link)
                await navigator.clipboard.writeText(link).catch(() => undefined)
              },
              L('Davet bağlantısı oluşturuldu ve kopyalandı', 'Invite link created and copied')
            )
          }
        >
          {L('Davet oluştur', 'Create invite')}
        </AsyncButton>
        {lastLink && (
          <div className="set-note ok" style={{ marginTop: 10 }}>
            <Icon name="check" size={15} />
            <b className="ellipsis" style={{ flex: 1 }}>
              {lastLink}
            </b>
            <button className="btn" onClick={() => copy(lastLink)}>
              {L('Kopyala', 'Copy')}
            </button>
          </div>
        )}
        {!!st?.invites.length && (
          <div style={{ marginTop: 12 }}>
            {st.invites.map((i) => (
              <div key={i.token} className="mcp-row row">
                <span className="chip">{ROLE[i.role]}</span>
                <span className="small muted">{L(`${i.uses}/${i.maxUses} kullanıldı · ${left(i.expiresAt)} kaldı`, `${i.uses}/${i.maxUses} used · ${left(i.expiresAt)} left`)}</span>
                <span className="spacer" />
                <button className="btn" onClick={() => copy(i.url)}>
                  {L('Bağlantıyı kopyala', 'Copy link')}
                </button>
                <button className="btn ghost" onClick={() => run(() => window.forge.web.revokeInvite(i.token), 'Davet iptal edildi')}>
                  {L('İptal', 'Revoke')}
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card
        title={L('Kişiler', 'People')}
        desc={L(
          'Rol değişince ya da kişi kaldırılınca açık bağlantısı kapanır; yeni rolle yeniden bağlanır.',
          'When a role changes or a person is removed, their open connection closes; they reconnect with the new role.'
        )}
      >
        {!users.length && <p className="dim small">{L('Henüz hesap yok.', 'No accounts yet.')}</p>}
        {users.map((u) => (
          <div key={u.id} className="mcp-row row">
            <span className={`web-led ${onlineNames.has(u.name) ? 'on' : ''}`} title={onlineNames.has(u.name) ? L('Şu an bağlı', 'Connected now') : L('Bağlı değil', 'Not connected')} />
            <b>{u.name}</b>
            <span className="small muted">
              {L('son görülme', 'last seen')}: {onlineNames.has(u.name) ? L('şimdi', 'now') : ago(u.lastSeen)}
            </span>
            <span className="spacer" />
            {u.role === 'owner' ? (
              <span className="chip ok">{L('Sahip', 'Owner')}</span>
            ) : (
              <>
                <select
                  className="input"
                  style={{ width: 150 }}
                  value={u.role}
                  onChange={(e) => run(() => window.forge.web.setRole(u.id, e.target.value as WebRole), `${u.name}: ${ROLE[e.target.value as WebRole]}`)}
                >
                  <option value="editor">{L('Editör', 'Editor')}</option>
                  <option value="viewer">{L('İzleyici', 'Viewer')}</option>
                </select>
                <button
                  className="btn ghost"
                  title={L('Hesabı kaldır', 'Remove account')}
                  onClick={async () =>
                    (await confirmDialog({
                      title: L(`${u.name} kaldırılsın mı?`, `Remove ${u.name}?`),
                      message: L('Bu kişi artık projeye web’den erişemez.', 'This person can no longer reach the project from the web.'),
                      ok: L('Kaldır', 'Remove'),
                      danger: true
                    })) && run(() => window.forge.web.removeUser(u.id), L(`${u.name} kaldırıldı`, `${u.name} removed`))
                  }
                >
                  <Icon name="trash" size={13} />
                </button>
              </>
            )}
          </div>
        ))}
      </Card>

      <Card title={L('İnternetten erişim ve güvenlik', 'Access over the internet and security')}>
        <ol className="set-steps small">
          <li>
            <b>{L('Aynı ağ (ofis, ev):', 'Same network (office, home):')}</b>{' '}
            {L(
              '“Yerel ağa aç”ı açıp yukarıdaki ağ adresini paylaşın. Windows ilk seferde güvenlik duvarı izni sorar; “Özel ağlar”a izin verin.',
              'Turn on “Open to the local network” and share the network address above. Windows asks for firewall permission the first time; allow “Private networks”.'
            )}
          </li>
          <li>
            <b>{L('Tailscale (önerilen):', 'Tailscale (recommended):')}</b>{' '}
            {L('herkes Tailscale’i kurup aynı ağa (tailnet) katılır; adres ', 'everyone installs Tailscale and joins the same network (tailnet); the address is ')}
            <code>
              http://{L('bilgisayar-adı', 'computer-name')}:{cfg.port}
            </code>
            {L(' olur. Trafik şifrelidir ve dışarıya açık port yoktur.', '. Traffic is encrypted and no port is open to the outside.')}
          </li>
          <li>
            <b>Cloudflare Tunnel:</b> <code>cloudflared tunnel --url http://127.0.0.1:{cfg.port}</code>
            {L(
              ' komutu size bir https adresi verir. “Yerel ağa aç” kapalı kalabilir. Davet bağlantılarındaki adresi tünel adresiyle değiştirin.',
              ' gives you an https address. “Open to the local network” can stay off. Replace the address in invite links with the tunnel address.'
            )}
          </li>
        </ol>
        <p className="dim small">
          {L(
            'Yerel ağda bağlantı şifresiz HTTP’dir; parolalar aynı ağdaki biri tarafından görülebilir. Güvenmediğiniz ağlarda Tailscale ya da tünel kullanın. Editörlerin başlattığı üretimler bu bilgisayardaki API anahtarlarıyla ve kredisiyle yapılır. Editörler proje klasörü dışındaki dosyaları okutamaz, Ayarlar’a ve Unreal Python’a erişemez.',
            'On the local network the connection is unencrypted HTTP; someone on the same network could see passwords. Use Tailscale or a tunnel on networks you do not trust. Generation started by editors uses this computer’s API keys and credits. Editors cannot read files outside the project folder and cannot reach Settings or Unreal Python.'
          )}
        </p>
      </Card>
    </>
  )
}
