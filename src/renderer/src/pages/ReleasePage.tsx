// SPDX-License-Identifier: AGPL-3.0-only
// Yayın: köken ve lisans defteri (her asset hangi servis / modelle, hangi lisansla üretildi), ticari mod,
// Steam AI içerik beyanı taslağı ve dışa aktarım.
import { CardHead, PageHead } from '../components/overlay'
import { Icon, type IconName } from '../components/icons'
import { useEffect, useMemo, useState } from 'react'
import { COMMERCIAL_LABEL, type Commercial, type LedgerEntry } from '../../../shared/licenses'
import type { PackResult } from '../../../shared/pack'
import { AsyncButton, Toggle } from '../components/ui'
import { useStore } from '../store'
import BuildCard from './BuildCard'
import StoreArtCard from './StoreArtCard'
import TrailerCard from './TrailerCard'

import { L, locale } from '../../../shared/i18n'
const PILL: Record<Commercial, string> = { yes: 's-done', conditional: 's-retrying', unknown: 's-canceled', no: 's-failed' }
const PLANS = [
  { id: 'meshy', label: L('Meshy ücretli plan', 'Meshy paid plan', 'Meshy 付费方案') },
  { id: 'elevenlabs', label: L('ElevenLabs ücretli plan', 'ElevenLabs paid plan', 'ElevenLabs 付费方案') }
]

type ReleaseTab = 'license' | 'pack' | 'store' | 'trailer' | 'build'
const RELEASE_TABS: { id: ReleaseTab; label: string; icon: IconName }[] = [
  { id: 'license', label: L('Lisans ve beyan', 'License and disclosure', '许可证与披露'), icon: 'book' },
  { id: 'pack', label: L('Satış paketi', 'Sales pack', '销售包'), icon: 'cube' },
  { id: 'store', label: L('Mağaza görselleri', 'Store art', '商店素材'), icon: 'image' },
  { id: 'trailer', label: L('Fragman', 'Trailer', '预告片'), icon: 'play' },
  { id: 'build', label: L('Oyun derlemesi', 'Game build', '游戏构建'), icon: 'bolt' }
]

export default function ReleasePage() {
  const { project, settings, setSettings, jobs, toast, saveNow } = useStore()
  const [data, setData] = useState<{ entries: LedgerEntry[]; steam: string } | null>(null)
  const [filter, setFilter] = useState<'all' | 'issues' | 'ai'>('issues')
  const [tab, setTab] = useState<ReleaseTab>(() => {
    try {
      const v = localStorage.getItem('forge.release.tab') as ReleaseTab | null
      return v && RELEASE_TABS.some((t) => t.id === v) ? v : 'license'
    } catch {
      return 'license'
    }
  })
  const go = (t: ReleaseTab) => {
    setTab(t)
    try {
      localStorage.setItem('forge.release.tab', t)
    } catch {
      /* tercih saklanamadı */
    }
  }
  const plansKey = (settings?.paidPlans ?? []).join(',')

  useEffect(() => {
    if (!project) return
    let alive = true
    window.forge.release
      .ledger(project)
      .then((r) => alive && setData(r))
      .catch((e: Error) => toast(e.message, 'error'))
    return () => {
      alive = false
    }
    // İş bitince ve plan değişince defter yenilenir
  }, [project, jobs.length, plansKey, toast])

  const rows = useMemo(() => {
    const all = data?.entries ?? []
    if (filter === 'ai') return all.filter((e) => e.ai)
    if (filter === 'issues') return all.filter((e) => e.produced && e.commercial !== 'yes')
    return all
  }, [data, filter])

  if (!project || !settings) return null
  const produced = data?.entries.filter((e) => e.produced) ?? []
  const issues = produced.filter((e) => e.commercial !== 'yes').length
  const count = (c: Commercial) => produced.filter((e) => e.commercial === c).length
  const patch = async (p: Parameters<typeof window.forge.settings.set>[0]) => setSettings(await window.forge.settings.set(p))

  return (
    <div className="page">
      <PageHead
        icon={<Icon name="check" size={22} />}
        title={L('Yayın', 'Release', '发布')}
        lead={L(
          'Lisans defteri, satış paketi, mağaza görselleri, fragman ve oyun derlemesi',
          'License ledger, sales pack, store art, trailer and game build',
          '许可证记录、销售包、商店素材、预告片和游戏构建'
        )}
        info={L(
          'Köken ve lisans defteri: her asset’in hangi servis ve modelle, hangi lisansla üretildiği, prompt’u ve seed’i. Steam ve Fab’ın istediği yapay zekâ beyanı bu defterden hazırlanır. Lisans notları yol göstericidir; yayından önce güncel lisans metinlerini okuyun.',
          'Provenance and license ledger: which service and model made each asset, under which license, with its prompt and seed. The AI disclosure Steam and Fab ask for is prepared from this ledger. License notes are guidance; read the current license texts before you release.',
          '来源与许可证记录：每项资产由哪个服务和模型、依据何种许可证生成，以及对应的提示词和种子。Steam 和 Fab 要求的 AI 披露内容会根据此记录准备。许可证说明仅供参考；发布前请阅读最新的许可证文本。'
        )}
      >
        <AsyncButton
          className="primary"
          onClick={async () => {
            await saveNow()
            const dir = await window.forge.release.export(project)
            toast(L(`Defter ve beyan yazıldı: ${dir}`, `Ledger and disclosure written: ${dir}`, `记录和披露已写入：${dir}`), 'ok')
          }}
        >
          {L('Defteri dışa aktar', 'Export ledger', '导出记录')}
        </AsyncButton>
      </PageHead>

      <div className="seg seg-tabs">
        {RELEASE_TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => go(t.id)}>
            <Icon name={t.icon} size={14} />
            {t.label}
            {t.id === 'license' && issues > 0 && <span className="n">{issues}</span>}
          </button>
        ))}
      </div>

      <div key={tab} className="tab-pane">
        {tab === 'license' && (
          <>
            <div className="grid2">
              <section className="card">
                <CardHead
                  title={L('Ticari kullanım', 'Commercial use', '商业用途')}
                  info={L(
                    'Açıkken ticari kullanılamayan servis ya da modelle hat başlatılmaz; koşullu lisanslar işe uyarı olarak yazılır. Ücretsiz planlarda Meshy varlıkları atıf ister (CC BY 4.0), ElevenLabs çıktıları ticari kullanılamaz.',
                    'While on, pipelines with a service or model that cannot be used commercially do not start; conditional licenses are added to the job as warnings. On free plans, Meshy assets require attribution (CC BY 4.0) and ElevenLabs outputs cannot be used commercially.',
                    '开启后，使用不可商用服务或模型的管线不会启动；有条件的许可证会作为警告写入任务。免费方案下，Meshy 资产需要署名（CC BY 4.0），ElevenLabs 的输出不可用于商业用途。'
                  )}
                />
                <div className="row" style={{ gap: 10, alignItems: 'center', marginBottom: 12 }}>
                  <Toggle
                    value={settings.commercialMode}
                    onChange={(v) => patch({ commercialMode: v })}
                    label={settings.commercialMode ? L('Ticari mod açık', 'Commercial mode on', '商用模式已开启') : L('Ticari mod kapalı', 'Commercial mode off', '商用模式已关闭')}
                  />
                </div>
                <div className="row" style={{ gap: 14, flexWrap: 'wrap' }}>
                  {PLANS.map((pl) => (
                    <label key={pl.id} className="small">
                      <input
                        type="checkbox"
                        checked={settings.paidPlans.includes(pl.id)}
                        onChange={(e) => patch({ paidPlans: e.target.checked ? [...settings.paidPlans, pl.id] : settings.paidPlans.filter((x) => x !== pl.id) })}
                      />{' '}
                      {pl.label}
                    </label>
                  ))}
                </div>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
                  {(['yes', 'conditional', 'unknown', 'no'] as Commercial[]).map((c) => (
                    <span key={c} className={`pill ${PILL[c]}`}>
                      {COMMERCIAL_LABEL[c]}: {count(c)}
                    </span>
                  ))}
                  <span className="muted small">
                    {L(
                      `${produced.length} üretilen asset · ${produced.filter((e) => e.ai).length} yapay zekâ ile`,
                      `${produced.length} generated assets · ${produced.filter((e) => e.ai).length} with AI`,
                      `${produced.length} 项已生成资产 · 其中 ${produced.filter((e) => e.ai).length} 项由 AI 生成`
                    )}
                  </span>
                </div>
              </section>

              <section className="card">
                <CardHead
                  title={L('Steam AI içerik beyanı (taslak)', 'Steam AI content disclosure (draft)', 'Steam AI 内容披露（草案）')}
                  info={L(
                    'Steamworks → Yayın formu → “AI Generated Content Disclosure” bölümüne yapıştırıp kendi sürecinize göre düzenleyin.',
                    'Paste it into Steamworks → release form → “AI Generated Content Disclosure” and edit it to match your process.',
                    '把它粘贴到 Steamworks → 发布表单 → “AI Generated Content Disclosure”，再按你的流程调整。'
                  )}
                >
                  <button
                    className="btn ghost small"
                    onClick={async () => {
                      await navigator.clipboard.writeText(data?.steam ?? '')
                      toast(L('Kopyalandı', 'Copied', '已复制'), 'ok')
                    }}
                  >
                    {L('Kopyala', 'Copy', '复制')}
                  </button>
                </CardHead>
                <textarea className="gd-in gd-text" rows={10} readOnly value={data?.steam ?? ''} />
              </section>
            </div>

            <section className="card">
              <CardHead title={L('Defter', 'Ledger', '记录')} sub={L(`${produced.length} üretilen asset`, `${produced.length} generated assets`, `${produced.length} 项已生成资产`)}>
                <div className="seg">
                  {(
                    [
                      ['issues', L('Dikkat gerekenler', 'Needs attention', '需关注')],
                      ['ai', L('Yapay zekâ ile', 'Made with AI', '由 AI 生成')],
                      ['all', L('Tümü', 'All', '全部')]
                    ] as const
                  ).map(([k, l]) => (
                    <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>
                      {l}
                    </button>
                  ))}
                </div>
              </CardHead>
              {!rows.length && (
                <p className="muted">
                  {filter === 'issues'
                    ? L('Dikkat gerektiren üretilmiş asset yok.', 'No generated assets need attention.', '没有需要关注的已生成资产。')
                    : L('Gösterilecek asset yok.', 'No assets to show.', '没有可显示的资产。')}
                </p>
              )}
              {rows.length > 0 && (
                <table className="table">
                  <thead>
                    <tr>
                      <th>{L('Asset', 'Asset', '资产')}</th>
                      <th>{L('Servis / model', 'Service / model', '服务 / 模型')}</th>
                      <th>{L('Lisans', 'License', '许可证')}</th>
                      <th>{L('Ticari', 'Commercial', '商用')}</th>
                      <th>{L('Not', 'Note', '备注')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((e) => {
                      const content = e.steps.filter((s) => s.ai)
                      return (
                        <tr key={e.assetId}>
                          <td>
                            <div>{e.assetName}</div>
                            <div className="muted small">
                              {e.kind}
                              {e.date ? ` · ${new Date(e.date).toLocaleDateString(locale())}` : ''}
                            </div>
                          </td>
                          <td className="small">{[...new Set(content.map((s) => (s.model ? `${s.service} / ${s.model}` : s.service)))].join(', ') || '—'}</td>
                          <td className="small">{[...new Set(content.map((s) => s.license.name))].join(', ') || '—'}</td>
                          <td>
                            <span className={`pill ${PILL[e.commercial]}`}>{e.produced ? COMMERCIAL_LABEL[e.commercial] : L('Üretilmedi', 'Not generated', '未生成')}</span>
                          </td>
                          <td className="small muted">{e.notes.join(' · ')}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </section>
          </>
        )}
        {tab === 'pack' && <PackCard entries={data?.entries ?? []} />}
        {tab === 'store' && <StoreArtCard />}
        {tab === 'trailer' && <TrailerCard />}
        {tab === 'build' && <BuildCard />}
      </div>
    </div>
  )
}

const PACK_OPTS: { key: 'unreal' | 'includeData' | 'previews' | 'turntable' | 'zip'; label: string; hint: string }[] = [
  {
    key: 'unreal',
    label: L('Unreal içeriği', 'Unreal content', 'Unreal 内容'),
    hint: L(
      'Açık Unreal projesinden paket dosyaları kopyalanır (proje değişmez)',
      'Package files are copied from the open Unreal project (the project is not changed)',
      '从已打开的 Unreal 项目复制打包文件（不会改动项目）'
    )
  },
  {
    key: 'includeData',
    label: L('Oyun verisi ve oynanış şablonları', 'Game data and gameplay templates', '游戏数据与玩法模板'),
    hint: L('Data / Gameplay klasörleri', 'Data / Gameplay folders', 'Data / Gameplay 文件夹')
  },
  { key: 'previews', label: L('Önizleme görselleri', 'Preview images', '预览图'), hint: L('Blender ile render', 'Rendered with Blender', '使用 Blender 渲染') },
  { key: 'turntable', label: L('Dönen tabla videosu', 'Turntable video', '转盘视频'), hint: L('Her model için 4 sn MP4 (yavaş)', 'A 4 s MP4 per model (slow)', '每个模型一段 4 秒 MP4（较慢）') },
  { key: 'zip', label: 'ZIP', hint: L('Source ve Unreal için ayrı alıcı ZIP’leri', 'Separate buyer ZIPs for Source and Unreal', '为 Source 和 Unreal 分别提供买家 ZIP') }
]

function PackCard({ entries }: { entries: LedgerEntry[] }) {
  const { project, toast, saveNow } = useStore()
  const produced = entries.filter((e) => e.produced)
  const [name, setName] = useState(() => `${project?.name ?? 'Asset'} Pack`)
  const [picked, setPicked] = useState<Set<string>>(() => new Set())
  const [opts, setOpts] = useState({ unreal: true, includeData: false, previews: true, turntable: false, zip: true })
  const [result, setResult] = useState<PackResult | null>(null)
  if (!project) return null
  const pickWhere = (f: (e: LedgerEntry) => boolean) => setPicked(new Set(produced.filter(f).map((e) => e.assetId)))
  return (
    <section className="card">
      <CardHead
        title={L('Satış paketi (Fab / mağaza)', 'Sales pack (Fab / store)', '销售包（Fab / 商店）')}
        sub={L('Seçili asset’ler tek klasörde, satışa hazır.', 'The selected assets in one folder, ready to sell.', '所选资产集中在一个文件夹中，可直接出售。')}
        info={
          <>
            {L(
              'Seçili asset’lerin dosyaları, önizlemeleri, README ve yapay zekâ beyanı tek klasörde toplanır. Ticari kullanılamayanlar pakete girmez; koşullu lisanslar satıcı notuna yazılır.',
              'The selected assets’ files, previews, README and AI disclosure are gathered in one folder. Assets that cannot be used commercially are left out; conditional licenses go into the seller notes.',
              '所选资产的文件、预览、README 和 AI 披露会集中到一个文件夹。不可商用的资产不会包含在内；有条件的许可证会写入卖家说明。'
            )}
          </>
        }
      >
        <AsyncButton
          className="primary"
          disabled={!picked.size || !name.trim()}
          onClick={async () => {
            await saveNow()
            const r = await window.forge.release.pack(project, { name: name.trim(), assetIds: [...picked], ...opts })
            setResult(r)
            toast(L(`Paket hazır: ${r.assets} asset`, `Pack ready: ${r.assets} assets`, `销售包已就绪：${r.assets} 项资产`), r.warnings.length ? 'info' : 'ok')
          }}
        >
          {L('Paketi oluştur', 'Build pack', '生成销售包')}
        </AsyncButton>
      </CardHead>
      <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <input className="gd-in" style={{ minWidth: 260 }} value={name} onChange={(e) => setName(e.target.value)} placeholder={L('Paket adı', 'Pack name', '销售包名称')} />
        <button className="btn ghost small" onClick={() => pickWhere((e) => e.commercial === 'yes')}>
          {L('Ticari uygun olanlar', 'Commercially usable', '可商用')}
        </button>
        <button className="btn ghost small" onClick={() => pickWhere((e) => e.commercial !== 'no')}>
          {L('Tümü (ticari kullanılamayanlar hariç)', 'All (except non-commercial)', '全部（不含不可商用）')}
        </button>
        <button className="btn ghost small" onClick={() => setPicked(new Set())}>
          {L('Temizle', 'Clear', '清除')}
        </button>
        <span className="muted small">{L(`${picked.size} seçili`, `${picked.size} selected`, `已选 ${picked.size} 项`)}</span>
      </div>
      <div className="pack-list">
        {!produced.length && <p className="muted small">{L('Henüz üretilmiş asset yok.', 'No generated assets yet.', '还没有已生成的资产。')}</p>}
        {produced.map((e) => (
          <label key={e.assetId} className="pack-row small">
            <input
              type="checkbox"
              checked={picked.has(e.assetId)}
              disabled={e.commercial === 'no'}
              onChange={(ev) => {
                const next = new Set(picked)
                if (ev.target.checked) next.add(e.assetId)
                else next.delete(e.assetId)
                setPicked(next)
              }}
            />
            <span>{e.assetName}</span>
            <span className="muted">{e.kind}</span>
            <span className={`pill ${PILL[e.commercial]}`}>{COMMERCIAL_LABEL[e.commercial]}</span>
          </label>
        ))}
      </div>
      <div className="row" style={{ gap: 14, flexWrap: 'wrap' }}>
        {PACK_OPTS.map((o) => (
          <label key={o.key} className="small" title={o.hint}>
            <input type="checkbox" checked={opts[o.key]} onChange={(e) => setOpts({ ...opts, [o.key]: e.target.checked })} /> {o.label}
          </label>
        ))}
      </div>
      {result && (
        <div className="pack-result">
          <div className="small">
            <b>{result.assets}</b>{' '}
            {L(
              `asset · ${result.sourceFiles} kaynak dosya · ${result.ueFiles} Unreal dosyası · ${result.previews} önizleme · ${result.zips.length} ZIP`,
              `assets · ${result.sourceFiles} source files · ${result.ueFiles} Unreal files · ${result.previews} previews · ${result.zips.length} ZIPs`,
              `${result.sourceFiles} 个源文件 · ${result.ueFiles} 个 Unreal 文件 · ${result.previews} 张预览图 · ${result.zips.length} 个 ZIP`
            )}
          </div>
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <code className="small">{result.dir}</code>
            <button className="btn ghost small" onClick={() => window.forge.openPath(result.dir)}>
              {L('Klasörü aç', 'Open folder', '打开文件夹')}
            </button>
          </div>
          {result.skipped.length > 0 && (
            <div className="small muted">
              {L('Dışarıda kalan:', 'Left out:', '已排除：')} {result.skipped.map((s) => `${s.name} (${s.reason})`).join(', ')}
            </div>
          )}
          {result.warnings.length > 0 && (
            <ul className="small gd-issues">
              {result.warnings.map((w, i) => (
                <li key={i}>⚠ {w}</li>
              ))}
            </ul>
          )}
          <div className="small muted">{L('Satış öncesi kontrol listesi: SATICI_NOTLARI.md', 'Pre-sale checklist: SATICI_NOTLARI.md', '售前检查清单：SATICI_NOTLARI.md')}</div>
        </div>
      )}
    </section>
  )
}
