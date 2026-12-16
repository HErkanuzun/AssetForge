// SPDX-License-Identifier: AGPL-3.0-only
// Gezegen üret: tür seç, canlı önizlemede güneşi ve iklimi ayarla, yeni harita olarak oluştur. Biyomlar Evren'e bölge olarak eklenir.
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { PlanetBiome, PlanetForm, PlanetLiquid, PlanetRecipe, PlanetType, Region, WorldMap } from '../../../../shared/types'
import {
  MAX_PLANET_BIOMES,
  PLANET_FORMS,
  PLANET_FORM_ORDER,
  PLANET_LIQUIDS,
  PLANET_LIQUID_ORDER,
  PLANET_TYPES,
  PLANET_TYPE_ORDER,
  biomeColor,
  peakFor,
  planetRecipe
} from '../../../../shared/planetModel'
import { planetToMap } from '../../../../shared/planet'
import { MAP_RESOLUTIONS, POI_KINDS } from '../../../../shared/worldMap'
import { L } from '../../../../shared/i18n'
import { Modal } from '../overlay'
import { Field, Select, TextInput } from '../ui'
import { Icon } from '../icons'
import { planetFull, planetPreview, planetThumb, type PlanetPreview } from './planetCompute'

export interface NewPlanet {
  map: WorldMap
  regions: Region[]
  height: Uint16Array
  paint: Uint8Array
  paintSize: number
}

const PREVIEW = 512
const SIZES = [2000, 4000, 8000, 12000, 16000, 24000]
const css = (c: [number, number, number]) => `rgb(${c.join(',')})`
const draw = (c: HTMLCanvasElement | null, p: PlanetPreview) => {
  if (!c) return
  c.width = p.size
  c.height = p.size
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(p.px.buffer as ArrayBuffer, p.px.byteOffset, p.px.length), p.size, p.size), 0, 0)
}
const pct = (v: number) => L(`%${Math.round(v * 100)}`, `${Math.round(v * 100)}%`, `${Math.round(v * 100)}%`)
const randomSeed = () => 1 + Math.floor(Math.random() * 99999)

/** Tür kartlarının resimleri oturum boyunca saklanır */
const thumbs = new Map<PlanetType, string>()

function TypeCard({ type, on, onPick }: { type: PlanetType; on: boolean; onPick: () => void }) {
  const [url, setUrl] = useState(thumbs.get(type) ?? '')
  useEffect(() => {
    if (thumbs.has(type)) return
    let gone = false
    planetThumb(planetRecipe(type, 21))
      .then((p) => {
        const c = document.createElement('canvas')
        draw(c, p)
        thumbs.set(type, c.toDataURL('image/png'))
        if (!gone) setUrl(thumbs.get(type)!)
      })
      .catch(() => undefined)
    return () => {
      gone = true
    }
  }, [type])
  return (
    <button type="button" className={`planet-type ${on ? 'on' : ''}`} onClick={onPick} title={PLANET_TYPES[type].help} aria-pressed={on}>
      <span className="planet-globe" style={url ? { backgroundImage: `url(${url})` } : undefined} />
      <span>{PLANET_TYPES[type].label}</span>
    </button>
  )
}

/** İklim tablosu: sağ sıcak, yukarı nemli. Nokta biyomun yeri; alan büyüdükçe biyom haritada daha çok yer kaplar */
function ClimatePad({ biomes, onMove }: { biomes: PlanetBiome[]; onMove: (i: number, temp: number, wet: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const drag = useRef(-1)
  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const n = 96
    c.width = n
    c.height = n
    const img = new ImageData(n, n)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const t = x / (n - 1)
        const w = 1 - y / (n - 1)
        let best = 0
        let bd = Infinity
        biomes.forEach((b, k) => {
          const d = (t - b.temp) ** 2 + ((w - b.wet) * 0.8) ** 2
          if (d < bd) {
            bd = d
            best = k
          }
        })
        img.data.set([...biomeColor(biomes[best]), 255], (y * n + x) * 4)
      }
    c.getContext('2d')!.putImageData(img, 0, 0)
  }, [biomes])
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current < 0) return
    const r = e.currentTarget.getBoundingClientRect()
    const at = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 100) / 100
    onMove(drag.current, at((e.clientX - r.left) / r.width), at(1 - (e.clientY - r.top) / r.height))
  }
  return (
    <div className="planet-climate">
      <span className="planet-axis top">{L('nemli', 'wet', '湿润')}</span>
      <div className="planet-pad" onPointerMove={move} onPointerUp={() => (drag.current = -1)} onPointerCancel={() => (drag.current = -1)}>
        <canvas ref={canvas} />
        {biomes.map((b, i) => (
          <span
            key={i}
            className="planet-pin"
            title={b.name}
            style={{ left: `${b.temp * 100}%`, top: `${(1 - b.wet) * 100}%` }}
            onPointerDown={(e) => {
              drag.current = i
              e.currentTarget.parentElement!.setPointerCapture(e.pointerId)
            }}
          >
            {i + 1}
          </span>
        ))}
      </div>
      <span className="planet-axis">
        <i>{L('soğuk', 'cold', '寒冷')}</i>
        <i>{L('kuru', 'dry', '干燥')}</i>
        <i>{L('sıcak', 'hot', '炎热')}</i>
      </span>
    </div>
  )
}

export function PlanetDialog(props: { open: boolean; onClose: () => void; from?: PlanetRecipe; onCreate: (p: NewPlanet) => Promise<void> }) {
  const { open } = props
  const [r, setR] = useState<PlanetRecipe>(() => planetRecipe('living', randomSeed()))
  const [res, setRes] = useState(2017)
  const [named, setNamed] = useState(false)
  const [preview, setPreview] = useState<PlanetPreview | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)
  const from = useRef(props.from)
  from.current = props.from

  useEffect(() => {
    if (!open) return
    setErr('')
    if (from.current) {
      setR(from.current)
      setNamed(true)
    }
  }, [open])

  const set = useCallback((patch: Partial<PlanetRecipe>) => setR((x) => ({ ...x, ...patch })), [])
  const setBiome = useCallback((i: number, patch: Partial<PlanetBiome>) => setR((x) => ({ ...x, biomes: x.biomes.map((b, k) => (k === i ? { ...b, ...patch } : b)) })), [])
  const pickType = (type: PlanetType) => {
    const d = planetRecipe(type, r.seed, named ? r.name : '')
    setR({ ...d, sizeM: r.sizeM, peakM: peakFor(type, r.sizeM) })
  }
  const setSize = (sizeM: number) => setR((x) => ({ ...x, sizeM, peakM: peakFor(x.type, sizeM) }))

  // önizleme: yalnız araziyi değiştiren alanlar
  const sig = useMemo(() => JSON.stringify({ ...r, name: '', gravity: 0, dayMin: 0, hazard: '', biomes: r.biomes.map((b) => ({ ...b, name: '' })) }), [r])
  const latest = useRef(r)
  latest.current = r
  useEffect(() => {
    if (!open) return
    let gone = false
    const t = window.setTimeout(() => {
      planetPreview(latest.current, 257, PREVIEW)
        .then((p) => {
          if (gone || !p) return
          setPreview(p)
          draw(canvas.current, p)
        })
        .catch((e) => !gone && setErr((e as Error).message))
    }, 180)
    return () => {
      gone = true
      window.clearTimeout(t)
    }
  }, [open, sig])

  const create = async () => {
    setBusy(true)
    setErr('')
    try {
      const recipe = { ...r, name: r.name.trim() || PLANET_TYPES[r.type].label }
      const p = await planetFull(recipe, res)
      const height = new Uint16Array(p.h.length)
      for (let i = 0; i < height.length; i++) height[i] = Math.round(p.h[i] * 65535)
      await props.onCreate({ ...planetToMap(recipe, p), height, paint: p.paint, paintSize: p.paintSize })
      props.onClose()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const s = preview?.result.stats
  const total = s ? s.areaKm2 * s.land : 0
  const free = PLANET_FORM_ORDER.filter((f) => !PLANET_FORMS[f].sea)
  const seas = PLANET_FORM_ORDER.filter((f) => PLANET_FORMS[f].sea)
  return (
    <Modal
      open={open}
      onClose={props.onClose}
      size="xl"
      icon={<Icon name="globe" size={18} />}
      title={L('Gezegen üret', 'Generate a planet', '生成行星')}
      sub={L(
        'Bir tür seçin, önizlemeye bakarak iklimi ayarlayın. Dünya yeni bir harita olur; biyomları Evren’e bölge olarak eklenir.',
        'Pick a type and tune the climate while watching the preview. The world becomes a new map; its biomes are added to World as regions.',
        '选择一种类型，边看预览边调整气候。生成时会创建一张新地图，并把生物群系作为区域加入“世界”。'
      )}
      footer={
        <>
          {err && <span className="error-text planet-err">{err}</span>}
          <button className="btn ghost" onClick={props.onClose}>
            {L('Vazgeç', 'Cancel', '取消')}
          </button>
          <button className="btn primary" disabled={busy} onClick={() => void create()}>
            <Icon name="globe" size={14} /> {busy ? L('Dünya kuruluyor…', 'Building the world…', '正在生成世界…') : L('Yeni harita olarak oluştur', 'Create as a new map', '创建为新地图')}
          </button>
        </>
      }
    >
      <div className="planet-types">
        {PLANET_TYPE_ORDER.map((t) => (
          <TypeCard key={t} type={t} on={t === r.type} onPick={() => pickType(t)} />
        ))}
      </div>
      <div className="planet-body">
        <div className="planet-left">
          <div
            className={`planet-view ${r.sun === 'fixed' ? 'aim' : ''}`}
            onClick={(e) => {
              if (r.sun !== 'fixed') return
              const b = e.currentTarget.getBoundingClientRect()
              set({ sunX: Math.round(((e.clientX - b.left) / b.width) * 100) / 100, sunY: Math.round(((e.clientY - b.top) / b.height) * 100) / 100 })
            }}
          >
            <canvas ref={canvas} />
            {preview?.result.places
              .filter((p) => p.kind !== 'resource')
              .map((p, i) => (
                <i key={i} className="planet-dot" title={p.name} style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, background: POI_KINDS[p.kind].color }} />
              ))}
            {r.sun === 'fixed' && (
              <i
                className="planet-sun"
                style={{ left: `${r.sunX * 100}%`, top: `${r.sunY * 100}%` }}
                title={L('Sabit güneşin altı: en sıcak yer', 'Under the fixed sun: the hottest place', '固定太阳正下方：最热的地方')}
              />
            )}
          </div>
          {s && preview && (
            <p className="muted small planet-facts">
              {[
                `${Math.round(s.areaKm2)} km²`,
                `${pct(s.land)} ${L('kara', 'land', '陆地')}`,
                L(`zirve ${s.peakM} m`, `peak ${s.peakM} m`, `最高峰 ${s.peakM} m`),
                L(`${preview.result.rivers.length} nehir`, `${preview.result.rivers.length} rivers`, `${preview.result.rivers.length} 条河流`),
                L(`${preview.result.lakes.length} göl`, `${preview.result.lakes.length} lakes`, `${preview.result.lakes.length} 个湖泊`),
                L(`${preview.result.caves.length} mağara`, `${preview.result.caves.length} caves`, `${preview.result.caves.length} 个洞穴`)
              ].join(' · ')}
            </p>
          )}
          {r.sun === 'fixed' && <p className="muted small">{L('Güneşi taşımak için önizlemeye tıklayın.', 'Click the preview to move the sun.', '点击预览即可移动太阳。')}</p>}
        </div>

        <div className="planet-right">
          <div className="grid2">
            <Field label={L('Adı', 'Name', '名称')}>
              <TextInput
                value={r.name}
                onChange={(v) => {
                  setNamed(!!v)
                  set({ name: v })
                }}
              />
            </Field>
            <Field label={L('Tohum', 'Seed', '种子')}>
              <div className="map-inline">
                <input className="input" type="number" value={r.seed} onChange={(e) => set({ seed: Math.max(0, Math.round(Number(e.target.value)) || 0) })} />
                <button className="btn ghost small" onClick={() => set({ seed: randomSeed() })} title={L('Aynı türden başka bir dünya', 'Another world of the same type', '同类型的另一个世界')}>
                  <Icon name="refresh" size={13} />
                </button>
              </div>
            </Field>
            <Field label={L('Kenar uzunluğu', 'Edge length', '边长')}>
              <Select
                value={String(r.sizeM)}
                onChange={(v) => setSize(Number(v))}
                options={[...new Set([...SIZES, r.sizeM])].sort((a, b) => a - b).map((n) => ({ value: String(n), label: `${n / 1000} km · ${Math.round((n / 1000) ** 2)} km²` }))}
              />
            </Field>
            <Field label={L('Çözünürlük', 'Resolution', '分辨率')}>
              <Select value={String(res)} onChange={(v) => setRes(Number(v))} options={MAP_RESOLUTIONS.map((n) => ({ value: String(n), label: `${n}² · ${(r.sizeM / (n - 1)).toFixed(1)} m/px` }))} />
            </Field>
            <Field label={L('Güneş', 'Sun', '太阳')}>
              <Select
                value={r.sun}
                onChange={(v) => set({ sun: v as PlanetRecipe['sun'], dayMin: v === 'fixed' ? 0 : PLANET_TYPES[r.type].dayMin || 40 })}
                options={[
                  { value: 'turning', label: L('Doğup batar (kuzey soğuk)', 'Rises and sets (north is cold)', '东升西落（北面寒冷）') },
                  { value: 'fixed', label: L('Hep aynı yerde durur', 'Always in the same place', '始终位于同一位置') }
                ]}
              />
            </Field>
            <Field label={L('En yüksek dağ (m)', 'Highest mountain (m)', '最高山峰（米）')}>
              <input className="input" type="number" min={40} max={4000} step={10} value={r.peakM} onChange={(e) => set({ peakM: Math.min(4000, Math.max(40, Number(e.target.value) || 40)) })} />
            </Field>
          </div>
          <div className="planet-sliders">
            <label className="map-range">
              <span>{L('Deniz', 'Sea', '海洋')}</span>
              <input type="range" min={0} max={0.9} step={0.02} value={r.water} onChange={(e) => set({ water: Number(e.target.value), ...(r.depthM ? {} : { depthM: 80 }) })} />
              <b>{pct(r.water)}</b>
            </label>
            <label className="map-range">
              <span>{L('Sıcaklık', 'Warmth', '温暖度')}</span>
              <input type="range" min={-1} max={1} step={0.05} value={r.warmth} onChange={(e) => set({ warmth: Number(e.target.value) })} />
              <b>{r.warmth > 0 ? `+${r.warmth}` : r.warmth}</b>
            </label>
            <label className="map-range" title={L('Yağmur vadileri oyar', 'Rain carves the valleys', '雨水会冲刷出山谷')}>
              <span>{L('Erozyon', 'Erosion', '侵蚀')}</span>
              <input type="range" min={0} max={1} step={0.05} value={r.erosion} onChange={(e) => set({ erosion: Number(e.target.value) })} />
              <b>{r.erosion}</b>
            </label>
            <label className="map-range">
              <span>{L('Nehir ve göl', 'Rivers and lakes', '河流和湖泊')}</span>
              <input type="range" min={0} max={16} step={1} value={r.rivers} onChange={(e) => set({ rivers: Number(e.target.value) })} />
              <b>{r.rivers}</b>
            </label>
            <label className="map-range">
              <span>{L('Mağara', 'Caves', '洞穴')}</span>
              <input type="range" min={0} max={40} step={1} value={r.caves} onChange={(e) => set({ caves: Number(e.target.value) })} />
              <b>{r.caves}</b>
            </label>
          </div>

          <div className="planet-biomes">
            <ClimatePad biomes={r.biomes} onMove={(i, temp, wet) => setBiome(i, { temp, wet })} />
            <div className="planet-biome-list">
              {r.biomes.map((b, i) => (
                <div key={i} className="planet-biome">
                  <span className="map-dot" style={{ background: css(biomeColor(b)) }}>
                    {i + 1}
                  </span>
                  <input
                    className="input"
                    value={b.name}
                    aria-label={L('Biyom adı', 'Biome name', '生物群系名称')}
                    title={PLANET_FORMS[b.form].help}
                    onChange={(e) => setBiome(i, { name: e.target.value })}
                  />
                  <span className="muted small">{s && total ? pct((s.biomesKm2[i] ?? 0) / total) : ''}</span>
                  <button
                    className="btn ghost small"
                    disabled={r.biomes.length < 2}
                    title={L('Çıkar', 'Remove', '移除')}
                    onClick={() => setR((x) => ({ ...x, biomes: x.biomes.filter((_, k) => k !== i) }))}
                  >
                    <Icon name="x" size={12} />
                  </button>
                </div>
              ))}
              {r.biomes.length < MAX_PLANET_BIOMES && (
                <Select
                  value=""
                  onChange={(v) => v && setR((x) => ({ ...x, biomes: [...x.biomes, { form: v as PlanetForm, name: PLANET_FORMS[v as PlanetForm].label, temp: 0.5, wet: 0.5 }] }))}
                  options={[{ value: '', label: L('+ Biyom ekle', '+ Add biome', '+ 添加生物群系') }, ...free.map((f) => ({ value: f, label: PLANET_FORMS[f].label }))]}
                />
              )}
            </div>
          </div>
          <p className="muted small">
            {L(
              'Noktaları sürükleyerek biyomun nerede çıkacağını seçin: sağ sıcak, yukarı nemli. Birinci biyom başlangıç bölgesidir.',
              'Drag the dots to choose where a biome appears: right is hot, up is wet. The first biome is the starting area.',
              '拖动圆点来选择生物群系出现的位置：越靠右越热，越靠上越湿润。第一个生物群系是起始区域。'
            )}
          </p>

          <div className="grid2">
            {r.water > 0 && (
              <Field label={L('Deniz tabanı', 'Sea floor', '海床')}>
                <Select
                  value={r.sea?.form ?? ''}
                  onChange={(v) => set({ sea: v ? { form: v as PlanetForm, name: PLANET_FORMS[v as PlanetForm].label } : undefined })}
                  options={[{ value: '', label: L('Sade', 'Plain', '平原') }, ...seas.map((f) => ({ value: f, label: PLANET_FORMS[f].label }))]}
                />
              </Field>
            )}
            {(r.water > 0 || r.rivers > 0) && (
              <Field label={L('Denizi ne dolduruyor?', 'What fills the sea?', '海洋由什么构成？')}>
                <Select value={r.liquid ?? 'water'} onChange={(v) => set({ liquid: v as PlanetLiquid })} options={PLANET_LIQUID_ORDER.map((k) => ({ value: k, label: PLANET_LIQUIDS[k].label }))} />
              </Field>
            )}
            <Field label={L('Yer çekimi (Dünya = 1)', 'Gravity (Earth = 1)', '重力（地球 = 1）')}>
              <input className="input" type="number" min={0.01} max={10} step={0.1} value={r.gravity} onChange={(e) => set({ gravity: Math.min(10, Math.max(0.01, Number(e.target.value) || 1)) })} />
            </Field>
            {r.sun === 'turning' && (
              <Field label={L('Bir gün (oyunda dakika)', 'One day (minutes of play)', '一天（游戏内分钟）')}>
                <input className="input" type="number" min={1} value={r.dayMin} onChange={(e) => set({ dayMin: Math.max(1, Number(e.target.value) || 1) })} />
              </Field>
            )}
            <Field label={L('Tehlikesi', 'Its danger', '危险')}>
              <TextInput value={r.hazard} onChange={(v) => set({ hazard: v })} placeholder={L('ör. radyasyon fırtınaları', 'e.g. radiation storms', '例如：辐射风暴')} />
            </Field>
          </div>
        </div>
      </div>
    </Modal>
  )
}
