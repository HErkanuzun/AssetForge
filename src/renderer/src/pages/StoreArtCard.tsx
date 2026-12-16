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
  label: L(`${STORE_LABEL[id]} (${count(id)} görsel)`, `${STORE_LABEL[id]} (${count(id)} images)`, `${STORE_LABEL[id]}（${count(id)} 张图像）`)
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
        title={L('Mağaza görselleri (Steam, itch.io, Google Play, App Store)', 'Store art (Steam, itch.io, Google Play, App Store)', '商店素材（Steam、itch.io、Google Play、App Store）')}
        sub={L(
          'Tek anahtar görselden tüm kapsüller, mobil mağaza görselleri ve uygulama simgeleri.',
          'Every capsule, mobile store graphic and app icon from one key art image.',
          '一张主视觉图即可生成所有胶囊图、移动商店素材和应用图标。'
        )}
        info={
          <>
            {L(
              'Tek anahtar görselden tüm kapsüller: konu üçte bire, oyun adı karşı tarafa yerleşir; dikey kapsüllerde ad alta iner. Library Hero ve sayfa arka planı metinsizdir, logo ayrıca saydam PNG olarak çıkar. Google Play: 512 simge, 1024×500 tanıtım görseli ve Android başlatıcı simgeleri (res/mipmap-*). App Store: Xcode’un AppIcon seti (1024, saydamlıksız). En iyi sonuç için en az 3840×2160 anahtar görsel.',
              'All capsules from one key art image: the subject sits on a third and the game name on the other side; in vertical capsules the name moves to the bottom. Library Hero and the page background have no text, and the logo comes out as a separate transparent PNG. Google Play: the 512 icon, the 1024×500 feature graphic and Android launcher icons (res/mipmap-*). App Store: Xcode’s AppIcon set (1024, no transparency). For best results, use key art of at least 3840×2160.',
              '一张主视觉图生成全部胶囊图：主体位于画面三分之一处，游戏名称放在另一侧；竖版胶囊图中名称下移到底部。Library Hero 与页面背景不带文字，标志会单独导出为透明 PNG。Google Play：512 图标、1024×500 宣传图以及 Android 启动器图标（res/mipmap-*）。App Store：Xcode 的 AppIcon 图标集（1024，无透明通道）。为获得最佳效果，请使用至少 3840×2160 的主视觉图。'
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
            toast(L(`${r.files.length} mağaza görseli hazır`, `${r.files.length} store images ready`, `已生成 ${r.files.length} 张商店素材`), r.warnings.length ? 'info' : 'ok')
          }}
        >
          {L('Görselleri üret', 'Make images', '生成素材')}
        </AsyncButton>
      </CardHead>
      <div className="grid2">
        <div>
          <Field
            label={L('Anahtar görsel', 'Key art', '主视觉图')}
            help={L('Üretilmiş görsellerden seçin ya da dosya verin', 'Pick from generated images or give a file', '从已生成的图像中选择，或指定文件')}
          >
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <select className="gd-in" value={images.some((i) => i.file === rs.keyArt) ? rs.keyArt : ''} onChange={(e) => e.target.value && set({ keyArt: e.target.value, focus: '' })}>
                <option value="">
                  {rs.keyArt && !images.some((i) => i.file === rs.keyArt) ? rs.keyArt.split(/[\\/]/).pop() : L('— üretilmiş görsel seçin —', '— pick a generated image —', '— 选择已生成的图像 —')}
                </option>
                {images.map((i) => (
                  <option key={i.file} value={i.file}>
                    {i.name} ({i.category})
                  </option>
                ))}
              </select>
              <button
                className="btn ghost small"
                onClick={async () => {
                  const [f] = await window.forge.pickFiles([{ name: L('Görsel', 'Image', '图像'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'tga', 'exr'] }])
                  if (f) set({ keyArt: f, focus: '' })
                }}
              >
                {L('Dosya', 'File', '文件')}
              </button>
              {!hasKeyArtAsset && (
                <button
                  className="btn ghost small"
                  title={L(
                    'Proje Kitabı’ndan metinsiz, geniş bir anahtar görsel asset’i ekler (OpenAI uyumlu görsel hattı). Asset’ler sayfasından üretin.',
                    'Adds a wide, text-free key art asset from the Project Bible (OpenAI-compatible image pipeline). Generate it from the Assets page.',
                    '从“项目设定集”添加一张宽幅、无文字的主视觉图资产（OpenAI 兼容图像管线）。在“资产列表”中生成。'
                  )}
                  onClick={() => {
                    update((p) => ({ ...p, assets: [...p.assets, keyArtAsset(p, nextPromoId(p.assets))] }))
                    toast(
                      L(
                        '“Anahtar görsel (key art)” asset’i eklendi; Asset’ler sayfasından üretin',
                        '“Key art” asset added; generate it from the Assets page',
                        '“主视觉图”资产已添加；请在“资产列表”中生成'
                      ),
                      'ok'
                    )
                  }}
                >
                  {L('+ Anahtar görsel üret', '+ Make key art', '+ 生成主视觉图')}
                </button>
              )}
            </div>
          </Field>
          {rs.keyArt && previewOk && (
            <div
              className="promo-focus"
              title={L('Konunun üzerine tıklayın: kırpma ona göre yapılır', 'Click on the subject: crops are centered on it', '点击主体：裁剪会以它为中心')}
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
            <span className="muted">
              {L('Odak:', 'Focus:', '焦点：')} {rs.focus ? rs.focus : 'otomatik'}
            </span>
            {rs.focus && (
              <button className="btn ghost small" onClick={() => set({ focus: '' })}>
                {L('Otomatik', 'Automatic', '自动')}
              </button>
            )}
          </div>
        </div>
        <div>
          <Field
            label={L('Oyun adı', 'Game name', '游戏名称')}
            help={L(
              'Logo PNG verilmezse bu ad çizilir (uzun adlar iki satıra bölünür)',
              'Drawn when no logo PNG is given (long names split over two lines)',
              '未提供标志 PNG 时绘制此名称（长名称分两行显示）'
            )}
          >
            <TextInput value={title} onChange={(v) => set({ title: v })} />
          </Field>
          <Field
            label={L('Alt başlık', 'Subtitle', '副标题')}
            help={L('İsteğe bağlı; küçük kapsüllerde okunmayabilir', 'Optional; may be unreadable on small capsules', '可选；在小胶囊图上可能看不清')}
          >
            <TextInput value={rs.subtitle ?? ''} placeholder={L('ör. Bir kule, bin gölge', 'e.g. One tower, a thousand shadows', '例如：一座塔，千道阴影')} onChange={(v) => set({ subtitle: v })} />
          </Field>
          <div className="row" style={{ gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <Field
              label={L('Logo PNG', 'Logo PNG', '标志 PNG')}
              help={L('Saydam logo; verilirse ad yerine kullanılır', 'Transparent logo; used instead of the name when given', '透明标志；提供后将代替名称使用')}
            >
              <div className="row" style={{ gap: 6 }}>
                <span className="small muted">{rs.logo ? rs.logo.split(/[\\/]/).pop() : 'yok'}</span>
                <button
                  className="btn ghost small"
                  onClick={async () => {
                    const [f] = await window.forge.pickFiles([{ name: 'PNG', extensions: ['png'] }])
                    if (f) set({ logo: f })
                  }}
                >
                  {L('Seç', 'Choose', '选择')}
                </button>
                {rs.logo && (
                  <button className="btn ghost small" onClick={() => set({ logo: '' })}>
                    {L('Kaldır', 'Remove', '移除')}
                  </button>
                )}
              </div>
            </Field>
            <Field
              label={L('Yazı tipi', 'Font', '字体')}
              help={L(
                'Boş = Blender’ın açık lisanslı yazı tipi; kendi fontunuzun lisansına dikkat',
                'Empty = Blender’s openly licensed font; mind your own font’s license',
                '留空则使用 Blender 的开源字体；使用自己的字体时请注意许可证'
              )}
            >
              <div className="row" style={{ gap: 6 }}>
                <span className="small muted">{rs.font ? rs.font.split(/[\\/]/).pop() : L('varsayılan', 'default', '默认')}</span>
                <button
                  className="btn ghost small"
                  onClick={async () => {
                    const [f] = await window.forge.pickFiles([{ name: L('Yazı tipi', 'Font', '字体'), extensions: ['ttf', 'otf'] }])
                    if (f) set({ font: f })
                  }}
                >
                  {L('Seç', 'Choose', '选择')}
                </button>
                {rs.font && (
                  <button className="btn ghost small" onClick={() => set({ font: '' })}>
                    {L('Kaldır', 'Remove', '移除')}
                  </button>
                )}
              </div>
            </Field>
            <Field label={L('Vurgu rengi', 'Accent color', '强调色')}>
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
                `${result.files.length} images · key art ${result.keyArt[0]}×${result.keyArt[1]} · focus`,
                `${result.files.length} 张图像 · 主视觉图 ${result.keyArt[0]}×${result.keyArt[1]} · 焦点`
              )}{' '}
              {result.focus.map((v) => v.toFixed(2)).join(', ')}
            </span>
            <button className="btn ghost small" onClick={() => window.forge.openPath(result.dir)}>
              {L('Klasörü aç', 'Open folder', '打开文件夹')}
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
          <div className="small muted">{L('Yükleme yerleri ve kontrol listesi: STORE_ASSETS.md', 'Where to upload and checklist: STORE_ASSETS.md', '上传位置和检查清单见 STORE_ASSETS.md')}</div>
        </div>
      )}
      <div className="row between" style={{ marginTop: 14 }}>
        <h4 style={{ margin: 0 }}>{L('Ekran görüntüleri (Unreal)', 'Screenshots (Unreal)', '截图（Unreal）')}</h4>
        <div className="row" style={{ gap: 8, alignItems: 'center' }}>
          <select className="gd-in" value={shotRes} onChange={(e) => setShotRes(e.target.value)}>
            <option value="1920x1080">{L('1920×1080 (Steam en az)', '1920×1080 (Steam minimum)', '1920×1080（Steam 最低要求）')}</option>
            <option value="2560x1440">2560×1440</option>
            <option value="3840x2160">3840×2160</option>
          </select>
          <AsyncButton
            title={L(
              'Açık seviyedeki her CameraActor / CineCameraActor’dan bir görüntü (kamera yoksa mevcut görünüm). Görünüm kamerası sonra eski yerine konur; seviye değişmez.',
              'One image from every CameraActor / CineCameraActor in the open level (the current view if there are no cameras). The viewport camera is put back afterwards; the level is not changed.',
              '从打开的关卡中每个 CameraActor / CineCameraActor 拍摄一张图像（没有相机时使用当前视图）。之后会恢复视口相机；不会改动关卡。'
            )}
            onClick={async () => {
              const [w, h] = shotRes.split('x').map(Number)
              const r = await window.forge.release.shots({ width: w, height: h })
              setShots(r)
              setStamp(Date.now())
              toast(L(`${r.files.length} ekran görüntüsü alındı`, `${r.files.length} screenshots taken`, `已截取 ${r.files.length} 张截图`), r.warnings.length ? 'info' : 'ok')
            }}
          >
            {L('Görüntüleri al', 'Take screenshots', '截取图像')}
          </AsyncButton>
        </div>
      </div>
      <p className="muted small">
        {L(
          'Seviyeye mağaza açılarından kameralar koyun (en az 5); her kameradan oyun görünümünde, editör simgeleri olmadan bir görüntü alınır.',
          'Place cameras in the level at store-worthy angles (at least 5); one image is taken from each in game view, without editor icons.',
          '在关卡中以适合商店展示的角度放置相机（至少 5 个）；每台相机会在游戏视图中各截取一张图像，不包含编辑器图标。'
        )}
      </p>
      {shots && (
        <div className="pack-result">
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <span className="small">{L(`${shots.files.length} görüntü`, `${shots.files.length} ${enPlural(shots.files.length, 'image')}`, `${shots.files.length} 张图像`)}</span>
            <button className="btn ghost small" onClick={() => window.forge.openPath(shots.dir)}>
              {L('Klasörü aç', 'Open folder', '打开文件夹')}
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
