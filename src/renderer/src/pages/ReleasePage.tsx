// SPDX-License-Identifier: AGPL-3.0-only
// Yayın: köken ve lisans defteri (her asset hangi servis / modelle, hangi lisansla üretildi), ticari mod,
// Steam AI içerik beyanı taslağı ve dışa aktarım.
import { useEffect, useMemo, useState } from 'react'
import { COMMERCIAL_LABEL, type Commercial, type LedgerEntry } from '../../../shared/licenses'
import type { PackResult } from '../../../shared/pack'
import { AsyncButton, Toggle } from '../components/ui'
import { useStore } from '../store'
import BuildCard from './BuildCard'
import StoreArtCard from './StoreArtCard'
import TrailerCard from './TrailerCard'

const PILL: Record<Commercial, string> = { yes: 's-done', conditional: 's-retrying', unknown: 's-canceled', no: 's-failed' }
const PLANS = [
  { id: 'meshy', label: 'Meshy ücretli plan' },
  { id: 'elevenlabs', label: 'ElevenLabs ücretli plan' }
]

export default function ReleasePage() {
  const { project, settings, setSettings, jobs, toast, saveNow } = useStore()
  const [data, setData] = useState<{ entries: LedgerEntry[]; steam: string } | null>(null)
  const [filter, setFilter] = useState<'all' | 'issues' | 'ai'>('issues')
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
  const count = (c: Commercial) => produced.filter((e) => e.commercial === c).length
  const patch = async (p: Parameters<typeof window.forge.settings.set>[0]) => setSettings(await window.forge.settings.set(p))

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Yayın</h1>
          <p className="muted">
            Köken ve lisans defteri: her asset’in hangi servis ve modelle, hangi lisansla üretildiği, prompt’u ve seed’i. Steam ve Fab’ın istediği yapay zekâ beyanı bu defterden hazırlanır. Lisans
            notları yol göstericidir; yayından önce güncel lisans metinlerini okuyun.
          </p>
        </div>
        <AsyncButton
          className="primary"
          onClick={async () => {
            await saveNow()
            const dir = await window.forge.release.export(project)
            toast(`Defter ve beyan yazıldı: ${dir}`, 'ok')
          }}
        >
          Defteri dışa aktar
        </AsyncButton>
      </header>

      <div className="grid2">
        <section className="card">
          <h3>Ticari kullanım</h3>
          <div className="row" style={{ gap: 10, alignItems: 'center' }}>
            <Toggle value={settings.commercialMode} onChange={(v) => patch({ commercialMode: v })} label={settings.commercialMode ? 'Ticari mod açık' : 'Ticari mod kapalı'} />
          </div>
          <p className="muted small">Açıkken ticari kullanılamayan servis ya da modelle hat başlatılmaz; koşullu lisanslar işe uyarı olarak yazılır.</p>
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
          <p className="muted small">Ücretsiz planlarda Meshy varlıkları atıf ister (CC BY 4.0), ElevenLabs çıktıları ticari kullanılamaz.</p>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            {(['yes', 'conditional', 'unknown', 'no'] as Commercial[]).map((c) => (
              <span key={c} className={`pill ${PILL[c]}`}>
                {COMMERCIAL_LABEL[c]}: {count(c)}
              </span>
            ))}
            <span className="muted small">
              {produced.length} üretilen asset · {produced.filter((e) => e.ai).length} yapay zekâ ile
            </span>
          </div>
        </section>

        <section className="card">
          <div className="row between">
            <h3>Steam AI içerik beyanı (taslak)</h3>
            <button
              className="btn ghost small"
              onClick={async () => {
                await navigator.clipboard.writeText(data?.steam ?? '')
                toast('Kopyalandı', 'ok')
              }}
            >
              Kopyala
            </button>
          </div>
          <textarea className="gd-in gd-text" rows={10} readOnly value={data?.steam ?? ''} />
          <p className="muted small">Steamworks → Yayın formu → “AI Generated Content Disclosure” bölümüne yapıştırıp kendi sürecinize göre düzenleyin.</p>
        </section>
      </div>

      <PackCard entries={data?.entries ?? []} />

      <StoreArtCard />
      <TrailerCard />

      <BuildCard />

      <section className="card">
        <div className="row between">
          <h3>Defter</h3>
          <div className="seg">
            {(
              [
                ['issues', 'Dikkat gerekenler'],
                ['ai', 'Yapay zekâ ile'],
                ['all', 'Tümü']
              ] as const
            ).map(([k, l]) => (
              <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>
                {l}
              </button>
            ))}
          </div>
        </div>
        {!rows.length && <p className="muted">{filter === 'issues' ? 'Dikkat gerektiren üretilmiş asset yok.' : 'Gösterilecek asset yok.'}</p>}
        {rows.length > 0 && (
          <table className="table">
            <thead>
              <tr>
                <th>Asset</th>
                <th>Servis / model</th>
                <th>Lisans</th>
                <th>Ticari</th>
                <th>Not</th>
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
                        {e.date ? ` · ${new Date(e.date).toLocaleDateString('tr-TR')}` : ''}
                      </div>
                    </td>
                    <td className="small">{[...new Set(content.map((s) => (s.model ? `${s.service} / ${s.model}` : s.service)))].join(', ') || '—'}</td>
                    <td className="small">{[...new Set(content.map((s) => s.license.name))].join(', ') || '—'}</td>
                    <td>
                      <span className={`pill ${PILL[e.commercial]}`}>{e.produced ? COMMERCIAL_LABEL[e.commercial] : 'Üretilmedi'}</span>
                    </td>
                    <td className="small muted">{e.notes.join(' · ')}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}

const PACK_OPTS: { key: 'unreal' | 'includeData' | 'previews' | 'turntable' | 'zip'; label: string; hint: string }[] = [
  { key: 'unreal', label: 'Unreal içeriği', hint: 'Açık Unreal projesinden paket dosyaları kopyalanır (proje değişmez)' },
  { key: 'includeData', label: 'Oyun verisi ve oynanış şablonları', hint: 'Data / Gameplay klasörleri' },
  { key: 'previews', label: 'Önizleme görselleri', hint: 'Blender ile render' },
  { key: 'turntable', label: 'Dönen tabla videosu', hint: 'Her model için 4 sn MP4 (yavaş)' },
  { key: 'zip', label: 'ZIP', hint: 'Source ve Unreal için ayrı alıcı ZIP’leri' }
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
      <div className="row between">
        <h3>Satış paketi (Fab / mağaza)</h3>
        <AsyncButton
          className="primary"
          disabled={!picked.size || !name.trim()}
          onClick={async () => {
            await saveNow()
            const r = await window.forge.release.pack(project, { name: name.trim(), assetIds: [...picked], ...opts })
            setResult(r)
            toast(`Paket hazır: ${r.assets} asset`, r.warnings.length ? 'info' : 'ok')
          }}
        >
          Paketi oluştur
        </AsyncButton>
      </div>
      <p className="muted small">
        Seçili asset’lerin dosyaları, önizlemeleri, README ve yapay zekâ beyanı tek klasörde toplanır. Ticari kullanılamayanlar pakete girmez; koşullu lisanslar satıcı notuna yazılır.
      </p>
      <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <input className="gd-in" style={{ minWidth: 260 }} value={name} onChange={(e) => setName(e.target.value)} placeholder="Paket adı" />
        <button className="btn ghost small" onClick={() => pickWhere((e) => e.commercial === 'yes')}>
          Ticari uygun olanlar
        </button>
        <button className="btn ghost small" onClick={() => pickWhere((e) => e.commercial !== 'no')}>
          Tümü (ticari kullanılamayanlar hariç)
        </button>
        <button className="btn ghost small" onClick={() => setPicked(new Set())}>
          Temizle
        </button>
        <span className="muted small">{picked.size} seçili</span>
      </div>
      <div className="pack-list">
        {!produced.length && <p className="muted small">Henüz üretilmiş asset yok.</p>}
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
            <b>{result.assets}</b> asset · {result.sourceFiles} kaynak dosya · {result.ueFiles} Unreal dosyası · {result.previews} önizleme · {result.zips.length} ZIP
          </div>
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <code className="small">{result.dir}</code>
            <button className="btn ghost small" onClick={() => window.forge.openPath(result.dir)}>
              Klasörü aç
            </button>
          </div>
          {result.skipped.length > 0 && <div className="small muted">Dışarıda kalan: {result.skipped.map((s) => `${s.name} (${s.reason})`).join(', ')}</div>}
          {result.warnings.length > 0 && (
            <ul className="small gd-issues">
              {result.warnings.map((w, i) => (
                <li key={i}>⚠ {w}</li>
              ))}
            </ul>
          )}
          <div className="small muted">Satış öncesi kontrol listesi: SATICI_NOTLARI.md</div>
        </div>
      )}
    </section>
  )
}
