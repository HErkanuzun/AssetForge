// SPDX-License-Identifier: AGPL-3.0-only
// Mağaza görselleri kartı: anahtar görsel (üretilmiş görsellerden ya da dosyadan), odak (önizlemeye tıkla),
// başlık / logo → Steam ve itch.io kapsülleri.
import { useEffect, useState } from 'react'
import type { ReleaseSettings } from '../../../shared/build'
import { keyArtAsset, nextPromoId, STORE_ASSETS, type PromoResult, type StoreId } from '../../../shared/promo'
import { AsyncButton, Field, TextInput } from '../components/ui'
import { forgeUrl, useStore } from '../store'

const STORES: { id: StoreId; label: string }[] = [
  { id: 'steam', label: `Steam (${STORE_ASSETS.filter((a) => a.store === 'steam').length} görsel)` },
  { id: 'itch', label: `itch.io (${STORE_ASSETS.filter((a) => a.store === 'itch').length} görsel)` }
]

export default function StoreArtCard() {
  const { project, update, toast, saveNow, jobs } = useStore()
  const rs: ReleaseSettings = project?.release ?? {}
  const set = (p: Partial<ReleaseSettings>) => update((pr) => ({ ...pr, release: { ...pr.release, ...p } }))
  const [images, setImages] = useState<{ assetId: string; name: string; file: string; category: string }[]>([])
  const [result, setResult] = useState<PromoResult | null>(null)
  const [stamp, setStamp] = useState(0)
  const [previewOk, setPreviewOk] = useState(true)
  const [shots, setShots] = useState<{ files: { file: string; camera: string }[]; warnings: string[]; dir: string } | null>(null)
  const [shotRes, setShotRes] = useState('1920x1080')

  useEffect(() => {
    if (!project) return
    let alive = true
    window.forge.release.images(project).then(
      (r) => alive && setImages(r),
      () => undefined
    )
    return () => {
      alive = false
    }
    // İş bitince yeni görseller listeye girer
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobs.length])
  useEffect(() => setPreviewOk(true), [rs.keyArt])

  if (!project) return null
  const title = rs.title ?? project.bible.projectName ?? project.name
  const stores = rs.stores?.length ? rs.stores : (['steam', 'itch'] as StoreId[])
  const focus = rs.focus?.split(',').map(Number)
  const hasKeyArtAsset = project.assets.some((a) => a.role === 'key_art')

  return (
    <section className="card">
      <div className="row between">
        <h3>Mağaza görselleri (Steam / itch.io)</h3>
        <AsyncButton
          className="primary"
          disabled={!rs.keyArt || (!title.trim() && !rs.logo)}
          onClick={async () => {
            await saveNow()
            const r = await window.forge.release.promo(project, { keyArt: rs.keyArt!, title, subtitle: rs.subtitle, logo: rs.logo, font: rs.font, accent: rs.accent, focus: rs.focus, stores })
            setResult(r)
            setStamp(Date.now())
            toast(`${r.files.length} mağaza görseli hazır`, r.warnings.length ? 'info' : 'ok')
          }}
        >
          Görselleri üret
        </AsyncButton>
      </div>
      <p className="muted small">
        Tek anahtar görselden tüm kapsüller: konu üçte bire, oyun adı karşı tarafa yerleşir; dikey kapsüllerde ad alta iner. Library Hero ve sayfa arka planı metinsizdir, logo ayrıca saydam PNG olarak
        çıkar. En iyi sonuç için en az 3840×2160 anahtar görsel.
      </p>
      <div className="grid2">
        <div>
          <Field label="Anahtar görsel" help="Üretilmiş görsellerden seçin ya da dosya verin">
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <select className="gd-in" value={images.some((i) => i.file === rs.keyArt) ? rs.keyArt : ''} onChange={(e) => e.target.value && set({ keyArt: e.target.value, focus: '' })}>
                <option value="">{rs.keyArt && !images.some((i) => i.file === rs.keyArt) ? rs.keyArt.split(/[\\/]/).pop() : '— üretilmiş görsel seçin —'}</option>
                {images.map((i) => (
                  <option key={i.file} value={i.file}>
                    {i.name} ({i.category})
                  </option>
                ))}
              </select>
              <button
                className="btn ghost small"
                onClick={async () => {
                  const [f] = await window.forge.pickFiles([{ name: 'Görsel', extensions: ['png', 'jpg', 'jpeg', 'webp', 'tga', 'exr'] }])
                  if (f) set({ keyArt: f, focus: '' })
                }}
              >
                Dosya
              </button>
              {!hasKeyArtAsset && (
                <button
                  className="btn ghost small"
                  title="Proje Kitabı’ndan metinsiz, geniş bir anahtar görsel asset’i ekler (OpenAI uyumlu görsel hattı). Asset’ler sayfasından üretin."
                  onClick={() => {
                    update((p) => ({ ...p, assets: [...p.assets, keyArtAsset(p, nextPromoId(p.assets))] }))
                    toast('“Anahtar görsel (key art)” asset’i eklendi; Asset’ler sayfasından üretin', 'ok')
                  }}
                >
                  + Anahtar görsel üret
                </button>
              )}
            </div>
          </Field>
          {rs.keyArt && previewOk && (
            <div
              className="promo-focus"
              title="Konunun üzerine tıklayın: kırpma ona göre yapılır"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))
                const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))
                set({ focus: `${x.toFixed(3)},${y.toFixed(3)}` })
              }}
            >
              <img src={forgeUrl(rs.keyArt)} alt="" onError={() => setPreviewOk(false)} />
              {focus && focus.length === 2 && <span className="promo-dot" style={{ left: `${focus[0] * 100}%`, top: `${focus[1] * 100}%` }} />}
            </div>
          )}
          <div className="row small" style={{ gap: 8, alignItems: 'center' }}>
            <span className="muted">Odak: {rs.focus ? rs.focus : 'otomatik'}</span>
            {rs.focus && (
              <button className="btn ghost small" onClick={() => set({ focus: '' })}>
                Otomatik
              </button>
            )}
          </div>
        </div>
        <div>
          <Field label="Oyun adı" help="Logo PNG verilmezse bu ad çizilir (uzun adlar iki satıra bölünür)">
            <TextInput value={title} onChange={(v) => set({ title: v })} />
          </Field>
          <Field label="Alt başlık" help="İsteğe bağlı; küçük kapsüllerde okunmayabilir">
            <TextInput value={rs.subtitle ?? ''} placeholder="ör. Bir kule, bin gölge" onChange={(v) => set({ subtitle: v })} />
          </Field>
          <div className="row" style={{ gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <Field label="Logo PNG" help="Saydam logo; verilirse ad yerine kullanılır">
              <div className="row" style={{ gap: 6 }}>
                <span className="small muted">{rs.logo ? rs.logo.split(/[\\/]/).pop() : 'yok'}</span>
                <button
                  className="btn ghost small"
                  onClick={async () => {
                    const [f] = await window.forge.pickFiles([{ name: 'PNG', extensions: ['png'] }])
                    if (f) set({ logo: f })
                  }}
                >
                  Seç
                </button>
                {rs.logo && (
                  <button className="btn ghost small" onClick={() => set({ logo: '' })}>
                    Kaldır
                  </button>
                )}
              </div>
            </Field>
            <Field label="Yazı tipi" help="Boş = Blender’ın açık lisanslı yazı tipi; kendi fontunuzun lisansına dikkat">
              <div className="row" style={{ gap: 6 }}>
                <span className="small muted">{rs.font ? rs.font.split(/[\\/]/).pop() : 'varsayılan'}</span>
                <button
                  className="btn ghost small"
                  onClick={async () => {
                    const [f] = await window.forge.pickFiles([{ name: 'Yazı tipi', extensions: ['ttf', 'otf'] }])
                    if (f) set({ font: f })
                  }}
                >
                  Seç
                </button>
                {rs.font && (
                  <button className="btn ghost small" onClick={() => set({ font: '' })}>
                    Kaldır
                  </button>
                )}
              </div>
            </Field>
            <Field label="Vurgu rengi">
              <input type="color" value={rs.accent || '#ffc46b'} onChange={(e) => set({ accent: e.target.value })} />
            </Field>
          </div>
          <div className="row" style={{ gap: 14, marginTop: 8 }}>
            {STORES.map((s) => (
              <label key={s.id} className="small">
                <input
                  type="checkbox"
                  checked={stores.includes(s.id)}
                  onChange={(e) => {
                    const next = e.target.checked ? [...new Set([...stores, s.id])] : stores.filter((x) => x !== s.id)
                    if (next.length) set({ stores: next })
                  }}
                />{' '}
                {s.label}
              </label>
            ))}
          </div>
        </div>
      </div>
      {result && (
        <div className="pack-result">
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <span className="small">
              {result.files.length} görsel · anahtar görsel {result.keyArt[0]}×{result.keyArt[1]} · odak {result.focus.map((v) => v.toFixed(2)).join(', ')}
            </span>
            <button className="btn ghost small" onClick={() => window.forge.openPath(result.dir)}>
              Klasörü aç
            </button>
          </div>
          <div className="promo-grid">
            {result.files.map((f) => (
              <figure key={f.id} className={f.id === 'steam_lib_logo' ? 'promo-logo' : ''}>
                <img src={`${forgeUrl(f.file)}?t=${stamp}`} alt={f.label} loading="lazy" />
                <figcaption className="small muted">
                  {f.store === 'itch' ? 'itch · ' : ''}
                  {f.label} · {f.w}×{f.h}
                </figcaption>
              </figure>
            ))}
          </div>
          {result.warnings.length > 0 && (
            <ul className="small gd-issues">
              {result.warnings.map((w, i) => (
                <li key={i}>⚠ {w}</li>
              ))}
            </ul>
          )}
          <div className="small muted">Yükleme yerleri ve kontrol listesi: STORE_ASSETS.md</div>
        </div>
      )}
      <div className="row between" style={{ marginTop: 14 }}>
        <h4 style={{ margin: 0 }}>Ekran görüntüleri (Unreal)</h4>
        <div className="row" style={{ gap: 8, alignItems: 'center' }}>
          <select className="gd-in" value={shotRes} onChange={(e) => setShotRes(e.target.value)}>
            <option value="1920x1080">1920×1080 (Steam en az)</option>
            <option value="2560x1440">2560×1440</option>
            <option value="3840x2160">3840×2160</option>
          </select>
          <AsyncButton
            title="Açık seviyedeki her CameraActor / CineCameraActor’dan bir görüntü (kamera yoksa mevcut görünüm). Görünüm kamerası sonra eski yerine konur; seviye değişmez."
            onClick={async () => {
              const [w, h] = shotRes.split('x').map(Number)
              const r = await window.forge.release.shots({ width: w, height: h })
              setShots(r)
              setStamp(Date.now())
              toast(`${r.files.length} ekran görüntüsü alındı`, r.warnings.length ? 'info' : 'ok')
            }}
          >
            Görüntüleri al
          </AsyncButton>
        </div>
      </div>
      <p className="muted small">Seviyeye mağaza açılarından kameralar koyun (en az 5); her kameradan oyun görünümünde, editör simgeleri olmadan bir görüntü alınır.</p>
      {shots && (
        <div className="pack-result">
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <span className="small">{shots.files.length} görüntü</span>
            <button className="btn ghost small" onClick={() => window.forge.openPath(shots.dir)}>
              Klasörü aç
            </button>
          </div>
          <div className="promo-grid">
            {shots.files.map((f) => (
              <figure key={f.file}>
                <img src={`${forgeUrl(f.file)}?t=${stamp}`} alt={f.camera} loading="lazy" />
                <figcaption className="small muted">{f.camera}</figcaption>
              </figure>
            ))}
          </div>
          {shots.warnings.length > 0 && (
            <ul className="small gd-issues">
              {shots.warnings.map((w, i) => (
                <li key={i}>⚠ {w}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
