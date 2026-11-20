// SPDX-License-Identifier: AGPL-3.0-only
// Evren Kitabı: fraksiyonlar ve bölgeler. Bölge seçilince biyomuna göre asset listesi önerilir (zemin dokuları,
// kayalar, bitkiler, dekor, modüler yapı kiti, ambiyans, ses, VFX, müzik, yaratık, fraksiyon sancağı ve muhafızı).
import { useMemo, useState } from 'react'
import type { Faction, Region, World } from '../../../shared/types'
import { BIOME_OPTIONS, BIOMES, emptyWorld, planRegionAssets, TIME_LABEL } from '../../../shared/world'
import { suggestPipeline } from '../../../shared/templates'
import { useNav } from '../App'
import { useStore } from '../store'
import { AsyncButton, Field, Select, TextArea, TextInput } from '../components/ui'
import { KIND_LABEL } from './AssetsPage'

const rid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 8)}`
const TIMES = (Object.keys(TIME_LABEL) as Region['time'][]).map((k) => ({ value: k, label: TIME_LABEL[k] }))
const DENSITY = [
  { value: 'sparse', label: 'Seyrek (az asset)' },
  { value: 'normal', label: 'Normal' },
  { value: 'dense', label: 'Yoğun (daha çok varyant)' }
]

export default function WorldPage() {
  const { project, update, toast, saveNow } = useStore()
  const nav = useNav()
  const world: World = project?.world ?? emptyWorld()
  const [sel, setSel] = useState('')
  const [skip, setSkip] = useState<Set<string>>(new Set())
  const region = world.regions.find((r) => r.id === sel) ?? world.regions[0]

  const setWorld = (fn: (w: World) => World) => update((p) => ({ ...p, world: fn(p.world ?? emptyWorld()) }))
  const setRegion = (id: string, patch: Partial<Region>) => setWorld((w) => ({ ...w, regions: w.regions.map((r) => (r.id === id ? { ...r, ...patch } : r)) }))
  const setFaction = (id: string, patch: Partial<Faction>) => setWorld((w) => ({ ...w, factions: w.factions.map((f) => (f.id === id ? { ...f, ...patch } : f)) }))

  const plan = useMemo(() => (project && region ? planRegionAssets(world, region, project.assets, suggestPipeline) : []), [project, region, world])
  const chosen = plan.filter((x) => !skip.has(x.key))

  if (!project) return null

  const addRegion = () => {
    const r: Region = { id: rid('rg'), name: `Bölge ${world.regions.length + 1}`, biome: 'forest', description: '', time: 'day', density: 'normal' }
    setWorld((w) => ({ ...w, regions: [...w.regions, r] }))
    setSel(r.id)
  }
  const addFaction = () => setWorld((w) => ({ ...w, factions: [...w.factions, { id: rid('fx'), name: `Fraksiyon ${w.factions.length + 1}`, description: '', colors: '', style: '' }] }))

  const addAssets = () => {
    const specs = chosen.map((x) => x.spec)
    update((p) => ({ ...p, assets: [...p.assets, ...specs] }))
    setSkip(new Set())
    toast(`${specs.length} asset listeye eklendi; Asset Listesi’nden “⚡ Toplu üret” ile üretebilirsiniz`, 'ok')
  }

  return (
    <div className="page split">
      <div className="split-main">
        <header className="page-head">
          <div>
            <h1>Evren</h1>
            <p className="muted">
              Oyun dünyanızın bölgeleri ve fraksiyonları. Bölgenin biyomu, saati ve mimarisi, o bölgeye gereken asset’leri (zemin, kaya, bitki, dekor, modüler yapı kiti, ses, müzik, VFX, yaratık)
              önerir; Unreal’da ortamını (güneş, gökyüzü, sis) tek tıkla kurar.
            </p>
          </div>
        </header>

        <section className="card">
          <div className="row between">
            <h3>Fraksiyonlar</h3>
            <button className="btn ghost small" onClick={addFaction}>
              + Fraksiyon
            </button>
          </div>
          {world.factions.length === 0 && <p className="muted small">Henüz yok. Fraksiyonlu bölgeler sancak ikonu ve muhafız karakteri de önerir.</p>}
          {world.factions.map((f) => (
            <div key={f.id} className="world-row">
              <div className="grid2">
                <Field label="Ad">
                  <TextInput value={f.name} onChange={(v) => setFaction(f.id, { name: v })} />
                </Field>
                <Field label="Renkler">
                  <TextInput value={f.colors} placeholder="ör. lacivert ve altın" onChange={(v) => setFaction(f.id, { colors: v })} />
                </Field>
                <Field label="Üslup">
                  <TextInput value={f.style} placeholder="ör. ağır plaka zırh, aslan amblemi" onChange={(v) => setFaction(f.id, { style: v })} />
                </Field>
                <Field label="Kim bunlar?">
                  <TextInput value={f.description} onChange={(v) => setFaction(f.id, { description: v })} />
                </Field>
              </div>
              <button
                className="icon-btn"
                title="Sil"
                onClick={() => setWorld((w) => ({ factions: w.factions.filter((x) => x.id !== f.id), regions: w.regions.map((r) => (r.faction === f.id ? { ...r, faction: undefined } : r)) }))}
              >
                ✕
              </button>
            </div>
          ))}
        </section>

        <section className="card">
          <div className="row between">
            <h3>Bölgeler</h3>
            <button className="btn ghost small" onClick={addRegion}>
              + Bölge
            </button>
          </div>
          {world.regions.length === 0 && <p className="muted small">Bir bölge ekleyin: ör. “Çöl kasabası”, “Lanetli bataklık”, “Kuzey kalesi”.</p>}
          <div className="world-chips">
            {world.regions.map((r) => (
              <button key={r.id} className={`chip ${region?.id === r.id ? 'accent' : ''}`} onClick={() => setSel(r.id)}>
                {r.name} · {BIOMES[r.biome]?.label}
              </button>
            ))}
          </div>
          {region && (
            <div className="world-row">
              <div className="grid2">
                <Field label="Ad">
                  <TextInput value={region.name} onChange={(v) => setRegion(region.id, { name: v })} />
                </Field>
                <Field label="Biyom">
                  <Select value={region.biome} onChange={(v) => setRegion(region.id, { biome: v as Region['biome'] })} options={BIOME_OPTIONS} />
                </Field>
                <Field label="Saat / hava">
                  <Select value={region.time} onChange={(v) => setRegion(region.id, { time: v as Region['time'] })} options={TIMES} />
                </Field>
                <Field label="Yoğunluk">
                  <Select value={region.density} onChange={(v) => setRegion(region.id, { density: v as Region['density'] })} options={DENSITY} />
                </Field>
                <Field label="Fraksiyon">
                  <Select
                    value={region.faction ?? ''}
                    onChange={(v) => setRegion(region.id, { faction: v || undefined })}
                    options={[{ value: '', label: 'Yok' }, ...world.factions.map((f) => ({ value: f.id, label: f.name }))]}
                  />
                </Field>
                <Field label="Mimari" help="Boş = biyomun tipik mimarisi">
                  <TextInput value={region.architecture ?? ''} placeholder={BIOMES[region.biome]?.arch} onChange={(v) => setRegion(region.id, { architecture: v })} />
                </Field>
              </div>
              <Field label="Bölge anlatımı" help="Asset açıklamalarına eklenir; prompt motoru bunu okur" wide>
                <TextArea value={region.description} rows={2} onChange={(v) => setRegion(region.id, { description: v })} />
              </Field>
              <div className="row" style={{ gap: 8 }}>
                <AsyncButton
                  title="Açık Unreal seviyesine güneş, gökyüzü ışığı, sis ve bulutları bu bölgeye göre kurar (seviyeyi kaydetmez)"
                  onClick={async () => {
                    await saveNow()
                    const r = await window.forge.world.env(region.id)
                    toast(r.errors.length ? `Ortam kısmen kuruldu: ${r.errors.join('; ')}` : `Unreal ortamı kuruldu: ${r.notes.join(', ')}`, r.errors.length ? 'error' : 'ok')
                  }}
                >
                  ☀ Unreal’da ortamı kur
                </AsyncButton>
                <AsyncButton
                  title="Bölgenin arazisini ve üretilmiş kaya / bitki / dekor modellerini açık Unreal seviyesine yerleştirir: eğim, yükseklik ve katman maskesine göre, örneklenmiş mesh (HISM). Ctrl+Z ile geri alınır; seviyeyi kaydetmez."
                  onClick={async () => {
                    await saveNow()
                    const r = await window.forge.world.scatter(region.id)
                    const placed = r.layers.reduce((n, l) => n + l.placed, 0)
                    const missing = r.layers.filter((l) => l.missing).length
                    toast(
                      `${r.actor}: ${placed} örnek, ${r.layers.length} katman${r.terrain ? ' · arazi kondu' : ''}${missing ? ` · ${missing} mesh Unreal’da yok` : ''}${r.skipped.length ? ` · üretilmemiş: ${r.skipped.length}` : ''}${r.errors.length ? ` · hata: ${r.errors.join('; ')}` : ''}`,
                      r.errors.length ? 'error' : 'ok'
                    )
                  }}
                >
                  🌲 Unreal’da yerleştir
                </AsyncButton>
                <button className="btn ghost" onClick={() => setWorld((w) => ({ ...w, regions: w.regions.filter((x) => x.id !== region.id) }))}>
                  Bölgeyi sil
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      <aside className="split-side">
        <h3>Önerilen asset’ler {region ? `— ${region.name}` : ''}</h3>
        {!region && <p className="muted">Bir bölge seçin.</p>}
        {region && plan.length === 0 && <p className="muted">Bu bölgenin önerilen asset’lerinin hepsi listede.</p>}
        {plan.length > 0 && (
          <>
            <table className="table">
              <tbody>
                {plan.map((x) => (
                  <tr key={x.key}>
                    <td style={{ width: 24 }}>
                      <input
                        type="checkbox"
                        checked={!skip.has(x.key)}
                        onChange={(e) =>
                          setSkip((s) => {
                            const n = new Set(s)
                            if (e.target.checked) n.delete(x.key)
                            else n.add(x.key)
                            return n
                          })
                        }
                      />
                    </td>
                    <td>
                      <div>{x.spec.name}</div>
                      <div className="muted small">
                        {KIND_LABEL[x.spec.kind]} · {x.spec.category}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="row" style={{ gap: 8, marginTop: 8 }}>
              <button className="btn primary" disabled={!chosen.length} onClick={addAssets}>
                + {chosen.length} asset’i listeye ekle
              </button>
              <button className="btn ghost" onClick={() => nav.go('library')}>
                Asset Listesi
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  )
}
