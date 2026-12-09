// SPDX-License-Identifier: AGPL-3.0-only
// Mağaza görselleri kartı: anahtar görsel (üretilmiş görsellerden ya da dosyadan), odak (önizlemeye tıkla),
// başlık / logo → Steam ve itch.io kapsülleri, Google Play / App Store görselleri ve Android / iOS uygulama simgeleri.
import { CardHead } from '../components/overlay'
import { useEffect, useState } from 'react'
import type { ReleaseSettings } from '../../../shared/build'
import { keyArtAsset, nextPromoId, STORE_ASSETS, STORE_LABEL, type PromoResult, type StoreId } from '../../../shared/promo'
import { isMobile } from '../../../shared/platform'
import { AsyncButton, Field, TextInput } from '../components/ui'
import { forgeUrl, useStore } from '../store'

import { enPlural, L } from '../../../shared/i18n'
const count = (s: StoreId) => STORE_ASSETS.filter((a) => a.store === s).length
const STORES: { id: StoreId; label: string }[] = (['steam', 'itch', 'gplay', 'appstore'] as StoreId[]).map((id) => ({
  id,
  label: L(`${STORE_LABEL[id]} (${count(id)} görsel)`, `${STORE_LABEL[id]} (${count(id)} images)`)
}))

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
  // mobil hedefli projede Google Play ve App Store, diğerlerinde Steam ve itch.io seçili gelir
  const stores = rs.stores?.length ? rs.stores : ((isMobile(project.bible) ? ['gplay', 'appstore'] : ['steam', 'itch']) as StoreId[])
  const focus = rs.focus?.split(',').map(Number)
  const hasKeyArtAsset = project.assets.some((a) => a.role === 'key_art')

  return (
    <section className="card">
      <CardHead
        title={L('Mağaza görselleri (Steam, itch.io, Google Play, App Store)', 'Store art (Steam, itch.io, Google Play, App Store)')}
        sub={L('Tek anahtar görselden tüm kapsüller, mobil mağaza görselleri ve uygulama simgeleri.', 'Every capsule, mobile store graphic and app icon from one key art image.')}
        info={
          <>
            {L(
              'Tek anahtar görselden tüm kapsüller: konu üçte bire, oyun adı karşı tarafa yerleşir; dikey kapsüllerde ad alta iner. Library Hero ve sayfa arka planı metinsizdir, logo ayrıca saydam PNG olarak çıkar. Google Play: 512 simge, 1024×500 tanıtım görseli ve Android başlatıcı simgeleri (res/mipmap-*). App Store: Xcode’un AppIcon seti (1024, saydamlıksız). En iyi sonuç için en az 3840×2160 anahtar görsel.',
              'All capsules from one key art image: the subject sits on a third and the game name on the other side; in vertical capsules the name moves to the bottom. Library Hero and the page background have no text, and the logo comes out as a separate transparent PNG. Google Play: the 512 icon, the 1024×500 feature graphic and Android launcher icons (res/mipmap-*). App Store: Xcode’s AppIcon set (1024, no transparency). For best results, use key art of at least 3840×2160.'
            )}
          </>
        }
      >
        <AsyncButton
          className="primary"
          disabled={!rs.keyArt || (!title.trim() && !rs.logo)}
          onClick={async () => {
            await saveNow()
            const r = await window.forge.release.promo(project, { keyArt: rs.keyArt!, title, subtitle: rs.subtitle, logo: rs.logo, font: rs.font, accent: rs.accent, focus: rs.focus, stores })
            setResult(r)
            setStamp(Date.now())
            toast(L(`${r.files.length} mağaza görseli hazır`, `${r.files.length} store images ready`), r.warnings.length ? 'info' : 'ok')
          }}
        >
          {L('Görselleri üret', 'Make images')}
        </AsyncButton>
      </CardHead>
      <div className="grid2">
        <div>
          <Field label={L('Anahtar görsel', 'Key art')} help={L('Üretilmiş görsellerden seçin ya da dosya verin', 'Pick from generated images or give a file')}>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <select className="gd-in" value={images.some((i) => i.file === rs.keyArt) ? rs.keyArt : ''} onChange={(e) => e.target.value && set({ keyArt: e.target.value, focus: '' })}>
                <option value="">{rs.keyArt && !images.some((i) => i.file === rs.keyArt) ? rs.keyArt.split(/[\\/]/).pop() : L('— üretilmiş görsel seçin —', '— pick a generated image —')}</option>
                {images.map((i) => (
                  <option key={i.file} value={i.file}>
                    {i.name} ({i.category})
                  </option>
                ))}
              </select>
              <button
                className="btn ghost small"
                onClick={async () => {
                  const [f] = await window.forge.pickFiles([{ name: L('Görsel', 'Image'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'tga', 'exr'] }])
                  if (f) set({ keyArt: f, focus: '' })
                }}
              >
                {L('Dosya', 'File')}
              </button>
              {!hasKeyArtAsset && (
                <button
                  className="btn ghost small"
                  title={L(
                    'Proje Kitabı’ndan metinsiz, geniş bir anahtar görsel asset’i ekler (OpenAI uyumlu görsel hattı). Asset’ler sayfasından üretin.',
                    'Adds a wide, text-free key art asset from the Project Bible (OpenAI-compatible image pipeline). Generate it from the Assets page.'
                  )}
                  onClick={() => {
                    update((p) => ({ ...p, assets: [...p.assets, keyArtAsset(p, nextPromoId(p.assets))] }))
                    toast(L('“Anahtar görsel (key art)” asset’i eklendi; Asset’ler sayfasından üretin', '“Key art” asset added; generate it from the Assets page'), 'ok')
                  }}
                >
                  {L('+ Anahtar görsel üret', '+ Make key art')}
                </button>
              )}
            </div>
          </Field>
          {rs.keyArt && previewOk && (
            <div
              className="promo-focus"
              title={L('Konunun üzerine tıklayın: kırpma ona göre yapılır', 'Click on the subject: crops are centered on it')}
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
                {L('Otomatik', 'Automatic')}
              </button>
            )}
          </div>
        </div>
        <div>
          <Field label={L('Oyun adı', 'Game name')} help={L('Logo PNG verilmezse bu ad çizilir (uzun adlar iki satıra bölünür)', 'Drawn when no logo PNG is given (long names split over two lines)')}>
            <TextInput value={title} onChange={(v) => set({ title: v })} />
          </Field>
          <Field label={L('Alt başlık', 'Subtitle')} help={L('İsteğe bağlı; küçük kapsüllerde okunmayabilir', 'Optional; may be unreadable on small capsules')}>
            <TextInput value={rs.subtitle ?? ''} placeholder={L('ör. Bir kule, bin gölge', 'e.g. One tower, a thousand shadows')} onChange={(v) => set({ subtitle: v })} />
          </Field>
          <div className="row" style={{ gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <Field label="Logo PNG" help={L('Saydam logo; verilirse ad yerine kullanılır', 'Transparent logo; used instead of the name when given')}>
              <div className="row" style={{ gap: 6 }}>
                <span className="small muted">{rs.logo ? rs.logo.split(/[\\/]/).pop() : 'yok'}</span>
                <button
                  className="btn ghost small"
                  onClick={async () => {
                    const [f] = await window.forge.pickFiles([{ name: 'PNG', extensions: ['png'] }])
                    if (f) set({ logo: f })
                  }}
                >
                  {L('Seç', 'Choose')}
                </button>
                {rs.logo && (
                  <button className="btn ghost small" onClick={() => set({ logo: '' })}>
                    {L('Kaldır', 'Remove')}
                  </button>
                )}
              </div>
            </Field>
            <Field
              label={L('Yazı tipi', 'Font')}
              help={L('Boş = Blender’ın açık lisanslı yazı tipi; kendi fontunuzun lisansına dikkat', 'Empty = Blender’s openly licensed font; mind your own font’s license')}
            >
              <div className="row" style={{ gap: 6 }}>
                <span className="small muted">{rs.font ? rs.font.split(/[\\/]/).pop() : L('varsayılan', 'default')}</span>
                <button
                  className="btn ghost small"
                  onClick={async () => {
                    const [f] = await window.forge.pickFiles([{ name: L('Yazı tipi', 'Font'), extensions: ['ttf', 'otf'] }])
                    if (f) set({ font: f })
                  }}
                >
                  {L('Seç', 'Choose')}
                </button>
                {rs.font && (
                  <button className="btn ghost small" onClick={() => set({ font: '' })}>
                    {L('Kaldır', 'Remove')}
                  </button>
                )}
              </div>
            </Field>
            <Field label={L('Vurgu rengi', 'Accent color')}>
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
              {L(
                `${result.files.length} görsel · anahtar görsel ${result.keyArt[0]}×${result.keyArt[1]} · odak`,
                `${result.files.length} images · key art ${result.keyArt[0]}×${result.keyArt[1]} · focus`
              )}{' '}
              {result.focus.map((v) => v.toFixed(2)).join(', ')}
            </span>
            <button className="btn ghost small" onClick={() => window.forge.openPath(result.dir)}>
              {L('Klasörü aç', 'Open folder')}
            </button>
          </div>
          <div className="promo-grid">
            {result.files.map((f) => (
              <figure key={f.id} className={f.id === 'steam_lib_logo' ? 'promo-logo' : ''}>
                <img src={`${forgeUrl(f.file)}?t=${stamp}`} alt={f.label} loading="lazy" />
                <figcaption className="small muted">
                  {f.store !== 'steam' ? `${STORE_LABEL[f.store]} · ` : ''}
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
          <div className="small muted">{L('Yükleme yerleri ve kontrol listesi: STORE_ASSETS.md', 'Where to upload and checklist: STORE_ASSETS.md')}</div>
        </div>
      )}
      <div className="row between" style={{ marginTop: 14 }}>
        <h4 style={{ margin: 0 }}>{L('Ekran görüntüleri (Unreal)', 'Screenshots (Unreal)')}</h4>
        <div className="row" style={{ gap: 8, alignItems: 'center' }}>
          <select className="gd-in" value={shotRes} onChange={(e) => setShotRes(e.target.value)}>
            <option value="1920x1080">{L('1920×1080 (Steam en az)', '1920×1080 (Steam minimum)')}</option>
            <option value="2560x1440">2560×1440</option>
            <option value="3840x2160">3840×2160</option>
          </select>
          <AsyncButton
            title={L(
              'Açık seviyedeki her CameraActor / CineCameraActor’dan bir görüntü (kamera yoksa mevcut görünüm). Görünüm kamerası sonra eski yerine konur; seviye değişmez.',
              'One image from every CameraActor / CineCameraActor in the open level (the current view if there are no cameras). The viewport camera is put back afterwards; the level is not changed.'
            )}
            onClick={async () => {
              const [w, h] = shotRes.split('x').map(Number)
              const r = await window.forge.release.shots({ width: w, height: h })
              setShots(r)
              setStamp(Date.now())
              toast(L(`${r.files.length} ekran görüntüsü alındı`, `${r.files.length} screenshots taken`), r.warnings.length ? 'info' : 'ok')
            }}
          >
            {L('Görüntüleri al', 'Take screenshots')}
          </AsyncButton>
        </div>
      </div>
      <p className="muted small">
        {L(
          'Seviyeye mağaza açılarından kameralar koyun (en az 5); her kameradan oyun görünümünde, editör simgeleri olmadan bir görüntü alınır.',
          'Place cameras in the level at store-worthy angles (at least 5); one image is taken from each in game view, without editor icons.'
        )}
      </p>
      {shots && (
        <div className="pack-result">
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <span className="small">{L(`${shots.files.length} görüntü`, `${shots.files.length} ${enPlural(shots.files.length, 'image')}`)}</span>
            <button className="btn ghost small" onClick={() => window.forge.openPath(shots.dir)}>
              {L('Klasörü aç', 'Open folder')}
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
