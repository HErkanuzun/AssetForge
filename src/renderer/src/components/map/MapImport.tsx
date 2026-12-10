// SPDX-License-Identifier: AGPL-3.0-only
// Harita içe aktarma: gri / 16 bit yükseklik haritası doğrudan; renkli çizim harita (el çizimi, oyun haritası taslağı)
// renk kümelerine ayrılır, her renge bir arazi sınıfı ve isteğe bağlı bölge verilir, yükseklik bundan üretilir.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Region, WorldMap } from '../../../../shared/types'
import { MAP_RESOLUTIONS, PAINT_RES, snapRes } from '../../../../shared/worldMap'
import { PAINT_CLASSES, guessClass, kmeans, normalizeHeights, resample, synthHeightFromClasses, type PaintClass } from '../../../../shared/mapRaster'
import { L } from '../../../../shared/i18n'
import { Modal } from '../overlay'
import { Field, Select, Toggle } from '../ui'
import { Icon } from '../icons'

type Decoded = Awaited<ReturnType<typeof window.forge.map.readImage>>

export interface MapImportResult {
  res: number
  height: Float32Array
  /** Boya (PAINT_RES²) ya da null; değerler map.regionIds sırasıyla (1..n) */
  paint: Uint8Array | null
  regionIds?: string[]
  seaM?: number
  source: string
}

const CLASS_OPTIONS = (Object.keys(PAINT_CLASSES) as PaintClass[]).map((k) => ({ value: k, label: PAINT_CLASSES[k].label }))
const WORK = 512

export function MapImport(props: { open: boolean; onClose: () => void; map: WorldMap; regions: Region[]; onApply: (r: MapImportResult) => void }) {
  const [file, setFile] = useState('')
  const [img, setImg] = useState<Decoded | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [res, setRes] = useState(props.map.res)
  const [invert, setInvert] = useState(false)
  const [stretch, setStretch] = useState(true)
  const [k, setK] = useState(6)
  const [classes, setClasses] = useState<PaintClass[]>([])
  const [regionOf, setRegionOf] = useState<string[]>([])
  const preview = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!props.open) {
      setFile('')
      setImg(null)
      setErr('')
    }
  }, [props.open])

  const pick = async () => {
    const [f] = await window.forge.pickFiles([{ name: L('Harita görseli', 'Map image'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'r16', 'raw'] }])
    if (!f) return
    setBusy(true)
    setErr('')
    try {
      const d = await window.forge.map.readImage(f)
      setFile(f)
      setImg(d)
      setRes(snapRes(Math.max(d.width, d.height)))
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  // renkli görsel: küçültülmüş RGBA ve kümeler
  const small = useMemo(() => {
    if (!img || img.channels !== 4) return null
    const s = Math.min(1, WORK / Math.max(img.width, img.height))
    const w = Math.max(1, Math.round(img.width * s))
    const h = Math.max(1, Math.round(img.height * s))
    const out = new Uint8ClampedArray(w * h * 4)
    const src = img.data as Uint8Array
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const sx = Math.min(img.width - 1, Math.floor(x / s))
        const sy = Math.min(img.height - 1, Math.floor(y / s))
        const i = (sy * img.width + sx) * 4
        out.set(src.subarray(i, i + 4), (y * w + x) * 4)
      }
    return { w, h, rgba: out }
  }, [img])
  const clusters = useMemo(() => (small ? kmeans(small.rgba, k, 3) : null), [small, k])
  useEffect(() => {
    if (!clusters) return
    setClasses(clusters.centers.map((c) => guessClass(c)))
    setRegionOf(clusters.centers.map(() => ''))
  }, [clusters])

  // önizleme
  useEffect(() => {
    const c = preview.current
    if (!c || !img) return
    const s = Math.min(1, 360 / Math.max(img.width, img.height))
    c.width = Math.max(1, Math.round(img.width * s))
    c.height = Math.max(1, Math.round(img.height * s))
    const ctx = c.getContext('2d')!
    const id = ctx.createImageData(c.width, c.height)
    for (let y = 0; y < c.height; y++)
      for (let x = 0; x < c.width; x++) {
        const sx = Math.min(img.width - 1, Math.floor(x / s))
        const sy = Math.min(img.height - 1, Math.floor(y / s))
        const i = sy * img.width + sx
        const o = (y * c.width + x) * 4
        if (img.channels === 1) {
          const v = img.bits === 16 ? (img.data[i] as number) / 257 : (img.data[i] as number)
          id.data[o] = id.data[o + 1] = id.data[o + 2] = invert ? 255 - v : v
          id.data[o + 3] = 255
        } else id.data.set((img.data as Uint8Array).subarray(i * 4, i * 4 + 4), o)
      }
    ctx.putImageData(id, 0, 0)
  }, [img, invert])

  const apply = () => {
    if (!img) return
    setBusy(true)
    // ağır işi çizimden sonraya bırak (düğme durumu görünsün)
    setTimeout(() => {
      try {
        if (img.channels === 1) {
          const max = img.bits === 16 ? 65535 : 255
          const src = Float32Array.from(img.data as ArrayLike<number>, (v) => (invert ? 1 - v / max : v / max))
          const h = img.width === res && img.height === res ? src : resample(src, img.width, img.height, res)
          if (stretch) normalizeHeights(h)
          props.onApply({ res, height: h, paint: null, source: file })
        } else if (small && clusters) {
          const { h, seaLevel } = synthHeightFromClasses(clusters.labels, small.w, small.h, (l) => classes[l] ?? 'lowland', res)
          // bölge boyası: kümeye verilen bölgeler
          const used = [...new Set(regionOf.filter(Boolean))]
          let paint: Uint8Array | null = null
          if (used.length) {
            paint = new Uint8Array(PAINT_RES * PAINT_RES)
            for (let y = 0; y < PAINT_RES; y++)
              for (let x = 0; x < PAINT_RES; x++) {
                const sx = Math.min(small.w - 1, Math.floor((x / PAINT_RES) * small.w))
                const sy = Math.min(small.h - 1, Math.floor((y / PAINT_RES) * small.h))
                const rid = regionOf[clusters.labels[sy * small.w + sx]]
                paint[y * PAINT_RES + x] = rid ? used.indexOf(rid) + 1 : 0
              }
          }
          const hasWater = classes.includes('water')
          props.onApply({ res, height: h, paint, regionIds: used.length ? used : undefined, seaM: hasWater ? seaLevel * props.map.heightM : undefined, source: file })
        }
        props.onClose()
      } catch (e) {
        setErr((e as Error).message)
      } finally {
        setBusy(false)
      }
    }, 30)
  }

  const gray = img?.channels === 1
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      size="lg"
      icon={<Icon name="download" size={18} />}
      title={L('Harita içe aktar', 'Import a map')}
      sub={L(
        'Gri ya da 16 bit yükseklik haritası (PNG, R16, RAW) doğrudan arazi olur. Renkli çizim haritada her renge arazi türü ve bölge seçersiniz.',
        'A grayscale or 16-bit heightmap (PNG, R16, RAW) becomes the terrain as is. For a drawn color map, you pick a terrain type and region for each color.'
      )}
      footer={
        <>
          <button className="btn ghost" onClick={props.onClose}>
            {L('Vazgeç', 'Cancel')}
          </button>
          <button className="btn primary" disabled={!img || busy} onClick={apply}>
            {busy ? L('Hazırlanıyor…', 'Working…') : L('Haritaya uygula', 'Apply to the map')}
          </button>
        </>
      }
    >
      <div className="map-import">
        <div className="map-import-left">
          <button className="btn" onClick={pick} disabled={busy}>
            <Icon name="folder" size={14} /> {file ? L('Başka görsel seç', 'Pick another image') : L('Görsel seç', 'Pick an image')}
          </button>
          {file && <div className="map-import-file">{file.split(/[\\/]/).pop()}</div>}
          {img && (
            <div className="map-import-meta">
              {img.width}×{img.height} · {gray ? L(`${img.bits} bit gri → yükseklik`, `${img.bits}-bit gray → height`) : L('renkli → çizim harita', 'color → drawn map')}
              {img.width !== img.height && <div className="warn-text">{L('Kare değil: kareye esnetilir.', 'Not square: it will be stretched to a square.')}</div>}
              {gray && img.bits === 8 && <div className="muted">{L('8 bit yükseklikte basamaklar görünebilir; 16 bit daha iyidir.', '8-bit heights may show steps; 16-bit is better.')}</div>}
            </div>
          )}
          <canvas ref={preview} className="map-import-preview" />
          {err && <div className="error-text">{err}</div>}
        </div>
        <div className="map-import-right">
          <Field label={L('Çözünürlük (Unreal Landscape)', 'Resolution (Unreal Landscape)')}>
            <Select value={String(res)} onChange={(v) => setRes(Number(v))} options={MAP_RESOLUTIONS.map((r) => ({ value: String(r), label: `${r} × ${r}` }))} />
          </Field>
          {gray && (
            <>
              <Toggle value={invert} onChange={setInvert} label={L('Ters çevir (koyu = yüksek)', 'Invert (dark = high)')} />
              <Toggle value={stretch} onChange={setStretch} label={L('Tüm aralığa yay (en alçak 0, en yüksek 1)', 'Stretch to full range (lowest 0, highest 1)')} />
            </>
          )}
          {!gray && clusters && (
            <>
              <Field label={L('Renk sayısı', 'Number of colors')}>
                <Select value={String(k)} onChange={(v) => setK(Number(v))} options={[3, 4, 5, 6, 7, 8, 10].map((n) => ({ value: String(n), label: String(n) }))} />
              </Field>
              <div className="map-clusters">
                {clusters.centers.map((c, i) => (
                  <div key={i} className="map-cluster">
                    <span className="map-dot" style={{ background: `rgb(${c.map(Math.round).join(',')})` }} />
                    <span className="pct">{Math.round((clusters.counts[i] / clusters.labels.length) * 100)}%</span>
                    <Select value={classes[i] ?? 'lowland'} onChange={(v) => setClasses((a) => a.map((x, j) => (j === i ? (v as PaintClass) : x)))} options={CLASS_OPTIONS} />
                    <Select
                      value={regionOf[i] ?? ''}
                      onChange={(v) => setRegionOf((a) => a.map((x, j) => (j === i ? v : x)))}
                      options={[{ value: '', label: L('— bölge yok —', '— no region —') }, ...props.regions.map((r) => ({ value: r.id, label: r.name }))]}
                    />
                  </div>
                ))}
              </div>
              <p className="muted small">
                {L(
                  'Yükseklik renk sınıfından üretilir (su en alçak, zirve en yüksek) ve doğal görünsün diye gürültü eklenir. Sonra fırçalarla düzeltebilirsiniz.',
                  'Heights come from the color classes (water lowest, peaks highest) with noise added so it looks natural. Touch it up with the brushes afterwards.'
                )}
              </p>
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}
