// SPDX-License-Identifier: AGPL-3.0-only
// Ayarlar → Hakkında: uygulama güncellemesi (denetle, indir, yeniden başlat ve kur)
import { CardHead } from './overlay'
import { useEffect, useState } from 'react'
import type { UpdateState } from '../../../shared/types'
import { L, locale } from '../../../shared/i18n'
import { useStore } from '../store'
import { AsyncButton, Toggle } from './ui'

/** Güncelleme durumu (yalnızca masaüstünde; web'den bağlananlarda null) */
export function useUpdate(): UpdateState | null {
  const [st, setSt] = useState<UpdateState | null>(null)
  useEffect(() => {
    if (window.forge.isWeb) return
    let live = true
    window.forge.update
      .state()
      .then((s) => live && setSt(s))
      .catch(() => undefined)
    const off = window.forge.update.onState((s) => setSt(s))
    return () => {
      live = false
      off()
    }
  }, [])
  return st
}

export const updatePending = (s: UpdateState | null): boolean => !!s && (s.status === 'available' || s.status === 'downloading' || s.status === 'ready')

function statusLine(s: UpdateState): string {
  const when = s.checkedAt ? new Date(s.checkedAt).toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' }) : ''
  switch (s.status) {
    case 'checking':
      return L('Denetleniyor…', 'Checking…', '正在检查…')
    case 'none':
      return L(`Güncel (son denetim ${when})`, `Up to date (last checked ${when})`, `已是最新（上次检查：${when}）`)
    case 'available':
      return L(`Yeni sürüm var: v${s.version}`, `New version available: v${s.version}`, `有新版本可用：v${s.version}`)
    case 'downloading':
      return L(`v${s.version} indiriliyor… %${s.percent ?? 0}`, `Downloading v${s.version}… ${s.percent ?? 0}%`, `正在下载 v${s.version}… ${s.percent ?? 0}%`)
    case 'ready':
      return L(`v${s.version} indirildi ve doğrulandı`, `v${s.version} downloaded and verified`, `v${s.version} 已下载并验证`)
    case 'error':
      return L(`Denetlenemedi: ${s.error}`, `Could not check: ${s.error}`, `无法检查：${s.error}`)
    default:
      return L('Henüz denetlenmedi', 'Not checked yet', '尚未检查')
  }
}

export default function UpdateCard() {
  const { settings, setSettings, toast } = useStore()
  const st = useUpdate()
  if (!st || !settings) return null
  const fail = (e: unknown) => toast((e as Error).message, 'error')

  if (st.mode === 'dev') {
    return (
      <section className="card">
        <h2>{L('Güncellemeler', 'Updates', '更新')}</h2>
        <p className="muted small" style={{ margin: 0 }}>
          {L('Geliştirme sürümünde güncelleme denetlenmez.', 'Updates are not checked in a development build.', '开发构建中不会检查更新。')}
        </p>
      </section>
    )
  }

  return (
    <section className="card">
      <CardHead
        title={L('Güncellemeler', 'Updates', '更新')}
        desc={
          <>
            {st.mode === 'portable'
              ? L(
                  'Taşınabilir sürüm kendini güncelleyemez: yeni sürüm çıkınca haber verir, indirmeyi sürüm sayfasından yaparsın. Ayarların ve projelerin yeni sürümde de kalır.',
                  'The portable version cannot update itself: it tells you when a new version is out and you download it from the release page. Your settings and projects carry over.',
                  '便携版无法自动更新：有新版本时会提示你，需要到发布页面下载。升级后设置和项目都会保留。'
                )
              : L(
                  'Otomatik güncelleme açıkken yeni sürüm arka planda GitHub Releases’ten indirilir, SHA-512 ile doğrulanır (imzalı sürümlerde yayıncı imzası da) ve uygulamayı kapattığında sessizce kurulur. İstersen hemen yeniden başlatıp kurabilirsin. Ayarlar, anahtarlar ve projeler korunur.',
                  'With automatic updates on, a new version is downloaded from GitHub Releases in the background, verified with SHA-512 (signed releases also check the publisher signature) and installed quietly when you close the app. You can also restart and install right away. Settings, keys and projects are kept.',
                  '开启自动更新后，新版本会在后台从 GitHub Releases 下载，用 SHA-512 校验（带签名的发布还会校验发布者签名），并在关闭应用时静默安装。也可以立即重启并安装。设置、密钥和项目都会保留。'
                )}
          </>
        }
      />
      <div className="row" style={{ alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <span className="small" style={{ flex: '1 1 260px', color: st.status === 'error' ? 'var(--err)' : undefined }}>
          {statusLine(st)}
        </span>
        {(st.status === 'idle' || st.status === 'none' || st.status === 'error' || st.status === 'checking') && (
          <AsyncButton className="ghost" disabled={st.status === 'checking'} onClick={() => window.forge.update.check().catch(fail)}>
            {L('Şimdi denetle', 'Check now', '立即检查')}
          </AsyncButton>
        )}
        {st.status === 'available' && st.mode === 'installed' && <AsyncButton onClick={() => window.forge.update.download().catch(fail)}>{L('İndir', 'Download', '下载')}</AsyncButton>}
        {st.status === 'available' && st.pageUrl && (
          <a className={`btn ${st.mode === 'portable' ? '' : 'ghost'}`} href={st.pageUrl} target="_blank" rel="noreferrer">
            {L('Sürüm sayfası', 'Release page', '发布页面')}
          </a>
        )}
        {st.status === 'ready' && <AsyncButton onClick={() => window.forge.update.install().catch(fail)}>{L('Yeniden başlat ve kur', 'Restart and install', '重启并安装')}</AsyncButton>}
      </div>
      {st.status === 'downloading' && (
        <div className="progress" style={{ marginTop: 10 }}>
          <div style={{ width: `${st.percent ?? 0}%` }} />
        </div>
      )}
      {st.status === 'ready' && (
        <p className="muted small" style={{ marginBottom: 0 }}>
          {L('Şimdi kurmazsan uygulamayı kapattığında kurulur.', 'If you do not install now, it installs when you close the app.', '如果现在不安装，会在关闭应用时自动安装。')}
        </p>
      )}
      {(st.status === 'available' || st.status === 'ready') && st.notes && (
        <details style={{ marginTop: 10 }}>
          <summary className="small">{L('Sürüm notları', 'Release notes', '更新日志')}</summary>
          <div className="small" style={{ whiteSpace: 'pre-wrap', maxHeight: 260, overflow: 'auto', marginTop: 6 }}>
            {st.notes}
          </div>
        </details>
      )}
      <div style={{ marginTop: 12 }}>
        <Toggle
          value={settings.updateCheck}
          onChange={async (v) => setSettings(await window.forge.settings.set({ updateCheck: v }))}
          label={
            st.mode === 'portable'
              ? L(
                  'Açılışta ve birkaç saatte bir yeni sürümü denetle (yalnızca github.com’a sürüm bilgisi sorulur)',
                  'Check for a new version at startup and every few hours (only asks github.com for release info)',
                  '启动时及每隔几小时检查新版本（仅向 github.com 查询发布信息）'
                )
              : L(
                  'Otomatik güncelle: açılışta ve birkaç saatte bir denetle, yeni sürümü indir ve kapanışta kur (yalnızca github.com’a sorulur)',
                  'Update automatically: check at startup and every few hours, download new versions and install on exit (only asks github.com)',
                  '自动更新：启动时及每隔几小时检查一次，下载新版本并在退出时安装（仅向 github.com 查询）'
                )
          }
        />
      </div>
    </section>
  )
}
