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

import { L } from '../../../shared/i18n'
const rid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 8)}`
const TIMES = (Object.keys(TIME_LABEL) as Region['time'][]).map((k) => ({ value: k, label: TIME_LABEL[k] }))
const DENSITY = [
  { value: 'sparse', label: L('Seyrek (az asset)', 'Sparse (few assets)') },
  { value: 'normal', label: 'Normal' },
  { value: 'dense', label: L('Yoğun (daha çok varyant)', 'Dense (more variants)') }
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
    const r: Region = { id: rid('rg'), name: L(`Bölge ${world.regions.length + 1}`, `Region ${world.regions.length + 1}`), biome: 'forest', description: '', time: 'day', density: 'normal' }
    setWorld((w) => ({ ...w, regions: [...w.regions, r] }))
    setSel(r.id)
  }
  const addFaction = () =>
    setWorld((w) => ({ ...w, factions: [...w.factions, { id: rid('fx'), name: L(`Fraksiyon ${w.factions.length + 1}`, `Faction ${w.factions.length + 1}`), description: '', colors: '', style: '' }] }))

  const addAssets = () => {
    const specs = chosen.map((x) => x.spec)
    update((p) => ({ ...p, assets: [...p.assets, ...specs] }))
    setSkip(new Set())
    toast(
      L(
        `${specs.length} asset listeye eklendi; Asset Listesi’nden “⚡ Toplu üret” ile üretebilirsiniz`,
        `${specs.length} assets added to the list; generate them from the Asset List with “⚡ Batch generate”`
      ),
      'ok'
    )
  }

  return (
    <div className="page split">
      <div className="split-main">
        <header className="page-head">
          <div>
            <h1>{L('Evren', 'World')}</h1>
            <p className="muted">
              {L(
                'Oyun dünyanızın bölgeleri ve fraksiyonları. Bölgenin biyomu, saati ve mimarisi, o bölgeye gereken asset’leri (zemin, kaya, bitki, dekor, modüler yapı kiti, ses, müzik, VFX, yaratık) önerir; Unreal’da ortamını (güneş, gökyüzü, sis) tek tıkla kurar.',
                'The regions and factions of your game world. A region’s biome, time of day and architecture suggest the assets it needs (ground, rocks, plants, props, a modular building kit, sound, music, VFX, creatures) and set up its environment in Unreal (sun, sky, fog) in one click.'
              )}
            </p>
          </div>
        </header>

        <section className="card">
          <div className="row between">
            <h3>{L('Fraksiyonlar', 'Factions')}</h3>
            <button className="btn ghost small" onClick={addFaction}>
              + Fraksiyon
            </button>
          </div>
          {world.factions.length === 0 && (
            <p className="muted small">
              {L('Henüz yok. Fraksiyonlu bölgeler sancak ikonu ve muhafız karakteri de önerir.', 'None yet. Regions with a faction also suggest a banner icon and a guard character.')}
            </p>
          )}
          {world.factions.map((f) => (
            <div key={f.id} className="world-row">
              <div className="grid2">
                <Field label="Ad">
                  <TextInput value={f.name} onChange={(v) => setFaction(f.id, { name: v })} />
                </Field>
                <Field label={L('Renkler', 'Colors')}>
                  <TextInput value={f.colors} placeholder={L('ör. lacivert ve altın', 'e.g. navy and gold')} onChange={(v) => setFaction(f.id, { colors: v })} />
                </Field>
                <Field label={L('Üslup', 'Style')}>
                  <TextInput value={f.style} placeholder={L('ör. ağır plaka zırh, aslan amblemi', 'e.g. heavy plate armor, lion emblem')} onChange={(v) => setFaction(f.id, { style: v })} />
                </Field>
                <Field label={L('Kim bunlar?', 'Who are they?')}>
                  <TextInput value={f.description} onChange={(v) => setFaction(f.id, { description: v })} />
                </Field>
              </div>
              <button
                className="icon-btn"
                title={L('Sil', 'Delete')}
                onClick={() => setWorld((w) => ({ factions: w.factions.filter((x) => x.id !== f.id), regions: w.regions.map((r) => (r.faction === f.id ? { ...r, faction: undefined } : r)) }))}
              >
                ✕
              </button>
            </div>
          ))}
        </section>

        <section className="card">
          <div className="row between">
            <h3>{L('Bölgeler', 'Regions')}</h3>
            <button className="btn ghost small" onClick={addRegion}>
              {L('+ Bölge', '+ Region')}
            </button>
          </div>
          {world.regions.length === 0 && (
            <p className="muted small">{L('Bir bölge ekleyin: ör. “Çöl kasabası”, “Lanetli bataklık”, “Kuzey kalesi”.', 'Add a region: e.g. “Desert town”, “Cursed swamp”, “Northern fortress”.')}</p>
          )}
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
                <Field label={L('Biyom', 'Biome')}>
                  <Select value={region.biome} onChange={(v) => setRegion(region.id, { biome: v as Region['biome'] })} options={BIOME_OPTIONS} />
                </Field>
                <Field label={L('Saat / hava', 'Time / weather')}>
                  <Select value={region.time} onChange={(v) => setRegion(region.id, { time: v as Region['time'] })} options={TIMES} />
                </Field>
                <Field label={L('Yoğunluk', 'Density')}>
                  <Select value={region.density} onChange={(v) => setRegion(region.id, { density: v as Region['density'] })} options={DENSITY} />
                </Field>
                <Field label={L('Fraksiyon', 'Faction')}>
                  <Select
                    value={region.faction ?? ''}
                    onChange={(v) => setRegion(region.id, { faction: v || undefined })}
                    options={[{ value: '', label: L('Yok', 'None') }, ...world.factions.map((f) => ({ value: f.id, label: f.name }))]}
                  />
                </Field>
                <Field label={L('Mimari', 'Architecture')} help={L('Boş = biyomun tipik mimarisi', 'Empty = the biome’s typical architecture')}>
                  <TextInput value={region.architecture ?? ''} placeholder={BIOMES[region.biome]?.arch} onChange={(v) => setRegion(region.id, { architecture: v })} />
                </Field>
              </div>
              <Field
                label={L('Bölge anlatımı', 'Region description')}
                help={L('Asset açıklamalarına eklenir; prompt motoru bunu okur', 'Added to asset descriptions; the prompt engine reads it')}
                wide
              >
                <TextArea value={region.description} rows={2} onChange={(v) => setRegion(region.id, { description: v })} />
              </Field>
              <div className="row" style={{ gap: 8 }}>
                <AsyncButton
                  title={L(
                    'Açık Unreal seviyesine güneş, gökyüzü ışığı, sis ve bulutları bu bölgeye göre kurar (seviyeyi kaydetmez)',
                    'Sets up the sun, sky light, fog and clouds in the open Unreal level for this region (does not save the level)'
                  )}
                  onClick={async () => {
                    await saveNow()
                    const r = await window.forge.world.env(region.id)
                    toast(
                      r.errors.length
                        ? L(`Ortam kısmen kuruldu: ${r.errors.join('; ')}`, `Environment partly set up: ${r.errors.join('; ')}`)
                        : L(`Unreal ortamı kuruldu: ${r.notes.join(', ')}`, `Unreal environment set up: ${r.notes.join(', ')}`),
                      r.errors.length ? 'error' : 'ok'
                    )
                  }}
                >
                  ☀ {L('Unreal’da ortamı kur', 'Set up the environment in Unreal')}
                </AsyncButton>
                <AsyncButton
                  title={L(
                    'Bölgenin arazisini ve üretilmiş kaya / bitki / dekor modellerini açık Unreal seviyesine yerleştirir: eğim, yükseklik ve katman maskesine göre, örneklenmiş mesh (HISM). Ctrl+Z ile geri alınır; seviyeyi kaydetmez.',
                    'Places the region’s terrain and the generated rock / plant / prop models in the open Unreal level, by slope, height and layer mask, as instanced meshes (HISM). Undo with Ctrl+Z; does not save the level.'
                  )}
                  onClick={async () => {
                    await saveNow()
                    const r = await window.forge.world.scatter(region.id)
                    const placed = r.layers.reduce((n, l) => n + l.placed, 0)
                    const missing = r.layers.filter((l) => l.missing).length
                    toast(
                      L(
                        `${r.actor}: ${placed} örnek, ${r.layers.length} katman${r.terrain ? ' · arazi kondu' : ''}${missing ? ` · ${missing} mesh Unreal’da yok` : ''}${r.skipped.length ? ` · üretilmemiş: ${r.skipped.length}` : ''}${r.errors.length ? ` · hata: ${r.errors.join('; ')}` : ''}`,
                        `${r.actor}: ${placed} instances, ${r.layers.length} layers${r.terrain ? ' · terrain placed' : ''}${missing ? ` · ${missing} meshes not in Unreal` : ''}${r.skipped.length ? ` · not generated: ${r.skipped.length}` : ''}${r.errors.length ? ` · error: ${r.errors.join('; ')}` : ''}`
                      ),
                      r.errors.length ? 'error' : 'ok'
                    )
                  }}
                >
                  🌲 {L('Unreal’da yerleştir', 'Place in Unreal')}
                </AsyncButton>
                <button className="btn ghost" onClick={() => setWorld((w) => ({ ...w, regions: w.regions.filter((x) => x.id !== region.id) }))}>
                  {L('Bölgeyi sil', 'Delete region')}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      <aside className="split-side">
        <h3>
          {L('Önerilen asset’ler', 'Suggested assets')} {region ? `— ${region.name}` : ''}
        </h3>
        {!region && <p className="muted">{L('Bir bölge seçin.', 'Select a region.')}</p>}
        {region && plan.length === 0 && <p className="muted">{L('Bu bölgenin önerilen asset’lerinin hepsi listede.', 'All suggested assets for this region are already in the list.')}</p>}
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
                {L(`+ ${chosen.length} asset’i listeye ekle`, `+ Add ${chosen.length} assets to the list`)}
              </button>
              <button className="btn ghost" onClick={() => nav.go('library')}>
                {L('Asset Listesi', 'Asset List')}
              </button>
            </div>
          </>
        )}
      </aside>
    </div>
  )
}
