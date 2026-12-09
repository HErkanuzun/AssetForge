// SPDX-License-Identifier: AGPL-3.0-only
// Atölye → "Oyununu tanıt": elinde oyunu olan tasarımlarını yükler (kaç görsel gerektiğini söyleriz), görsel model
// tasarım dilini çıkarır, kullanıcı "böyle anladım"ı onaylar ya da düzeltir; sıfırdan başlayan aynı profili birkaç
// seçimle kurar. Sonra "ne üretelim?": yönetmen bu tasarım diliyle ya konuşarak (adım adım sorar) ya da otomatik
// (her şey verildiyse sormadan kiti çıkarır) çalışır. Kurallar ve tür aralıkları: src/shared/gameStyle.ts.
import { useMemo, useState } from 'react'
import type { AssetKind, BriefMode, StyleProfile } from '../../../shared/types'
import {
  applyStyleToBible,
  emptyStyle,
  fmtRange,
  genreProfile,
  genreProfiles,
  matchGenreProfile,
  playbookFor,
  REF_MAX,
  REF_MIN,
  REF_RECOMMENDED,
  refSlots,
  refStatus,
  styleDirections,
  styleRefPath,
  type RefSlotId,
  type StyleAnalyzeResult,
  type StyleRef
} from '../../../shared/gameStyle'
import { forgeUrl, useStore } from '../store'
import { Icon } from './icons'
import KindArt, { KIND_THEME } from './KindArt'
import { enPlural, L } from '../../../shared/i18n'
import { docsUrl } from '../../../shared/docs'
import '../stylewiz.css'

export type WizardStep = 'start' | 'about' | 'refs' | 'review' | 'make'

/** Kayıtlı grubu geri okur; eski / bilinmeyen kayıtta sırayla karakter → ortam → eşya */
const slotOf = (g: string | undefined, i: number): RefSlotId => refSlots().find((s) => s.id === g)?.id ?? refSlots()[Math.min(i, 2)].id

const IMG_EXT = /\.(png|jpe?g|webp|gif)$/i

const MAKE_KINDS: AssetKind[] = ['character', 'creature', 'vehicle', 'weapon', 'model', 'texture', 'animation', 'vfx', 'sfx', 'music', 'ui', 'sprite']

const START: Partial<Record<AssetKind, string>> = {
  character: L('Oyunuma yeni bir karakter eklemek istiyorum.', 'I want to add a new character to my game.'),
  creature: L('Oyunuma yeni bir yaratık / düşman eklemek istiyorum.', 'I want to add a new creature / enemy to my game.'),
  vehicle: L('Oyunuma yeni bir araç eklemek istiyorum.', 'I want to add a new vehicle to my game.'),
  weapon: L('Oyunuma yeni bir silah eklemek istiyorum.', 'I want to add a new weapon to my game.'),
  model: L('Oyunuma yeni bir prop / yapı eklemek istiyorum.', 'I want to add a new prop / building to my game.'),
  texture: L('Oyunum için yeni bir zemin / yüzey dokusu istiyorum.', 'I want a new ground / surface texture for my game.'),
  animation: L('Karakterim için yeni animasyonlar istiyorum.', 'I want new animations for my character.'),
  vfx: L('Oyunum için yeni bir efekt istiyorum.', 'I want a new effect for my game.'),
  sfx: L('Oyunum için ses efektleri istiyorum.', 'I want sound effects for my game.'),
  music: L('Oyunum için müzik istiyorum.', 'I want music for my game.'),
  ui: L('Oyunum için arayüz öğeleri istiyorum.', 'I want interface elements for my game.'),
  sprite: L('Oyunum için 2D bir sprite istiyorum.', 'I want a 2D sprite for my game.')
}

function confidenceChip(c: number): { cls: string; text: string } {
  if (c >= 0.75) return { cls: 'ok', text: L('Güvenle tanıdım', 'Confident') }
  if (c >= 0.5) return { cls: 'accent', text: L('Büyük ölçüde tanıdım', 'Mostly confident') }
  return { cls: 'pink', text: L('Emin değilim: daha çok görsel iyi olur', 'Not sure: more images would help') }
}

/** Tür profilinin aralıkları, tek satır */
export function rangesLine(id: string): string {
  const g = genreProfile(id)
  if (g.dimension === '2d') return L('2D: üçgen bütçesi yok; sprite boyutu ve kare sayısı · ', '2D: no triangle budgets; sprite size and frame counts · ') + g.animations.slice(0, 5).join(', ')
  return L(
    `Kahraman ${fmtRange(g.tris.hero)} · NPC ${fmtRange(g.tris.npc)} · araç ${fmtRange(g.tris.vehicle)} · prop ${fmtRange(g.tris.prop)} üçgen · doku ${g.textureRes}`,
    `Hero ${fmtRange(g.tris.hero)} · NPC ${fmtRange(g.tris.npc)} · vehicle ${fmtRange(g.tris.vehicle)} · props ${fmtRange(g.tris.prop)} tris · textures ${g.textureRes}`
  )
}

export default function StyleWizard({
  initial,
  onClose,
  onStart
}: {
  initial: { step: WizardStep; source?: StyleProfile['source'] }
  onClose: () => void
  onStart: (msg: string, kind: AssetKind | undefined, mode: BriefMode) => void
}) {
  const { project, update, saveNow, toast, settings } = useStore()
  const bible = project?.bible
  const cur = bible?.style
  const [step, setStep] = useState<WizardStep>(initial.step)
  const [source, setSource] = useState<StyleProfile['source']>(initial.source ?? cur?.source ?? 'existing')
  const [name, setName] = useState(bible?.projectName ?? '')
  const [genre, setGenre] = useState(bible?.genre ?? '')
  const [genreId, setGenreId] = useState(cur?.genreProfile || matchGenreProfile(bible?.genre ?? ''))
  const [genrePicked, setGenrePicked] = useState(!!cur?.genreProfile)
  const [about, setAbout] = useState(bible?.setting ?? '')
  const [directions, setDirections] = useState<string[]>([])
  const [refs, setRefs] = useState<StyleRef[]>(() => (cur?.refs ?? []).map((f, i) => ({ path: styleRefPath(settings?.projectDir, f), slot: slotOf(cur?.refGroups?.[i], i) })))
  const [busy, setBusy] = useState<'' | 'import' | 'analyze'>('')
  const [result, setResult] = useState<StyleAnalyzeResult | null>(null)
  const [draft, setDraft] = useState<StyleProfile>(cur ?? emptyStyle(source))
  const [correction, setCorrection] = useState('')
  const [how, setHow] = useState<'empty' | 'all' | 'none'>('empty')
  const [mode, setMode] = useState<BriefMode>('guided')
  const [text, setText] = useState('')
  const [dragSlot, setDragSlot] = useState<RefSlotId | null>(null)

  const counts = useMemo(() => {
    const c: Partial<Record<RefSlotId, number>> = {}
    for (const r of refs) c[r.slot] = (c[r.slot] ?? 0) + 1
    return c
  }, [refs])
  const status = refStatus(counts)

  const addFiles = async (paths: string[], slot: RefSlotId) => {
    const list = paths.filter((p) => IMG_EXT.test(p))
    if (!list.length) return toast(L('Yalnız görsel dosyaları (PNG, JPG, WebP, GIF) eklenebilir', 'Only image files (PNG, JPG, WebP, GIF) can be added'))
    setBusy('import')
    try {
      const got = await window.forge.style.import(list)
      setRefs((r) => [...r, ...got.filter((g) => !r.some((x) => x.path === g)).map((g) => ({ path: g, slot }))])
      if (got.length < list.length) toast(L(`${list.length - got.length} dosya okunamadı`, `${list.length - got.length} files could not be read`), 'info')
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusy('')
    }
  }

  const pick = async (slot: RefSlotId) => {
    const files = await window.forge.pickFiles([{ name: L('Görseller', 'Images'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }], true)
    if (files.length) addFiles(files, slot)
  }

  const drop = async (e: React.DragEvent, slot: RefSlotId) => {
    e.preventDefault()
    setDragSlot(null)
    const files = [...e.dataTransfer.files].filter((f) => IMG_EXT.test(f.name))
    if (!files.length) return toast(L('Görsel dosyası bırak', 'Drop image files'))
    addFiles(await Promise.all(files.map((f) => window.forge.dropFile(f))), slot)
  }

  const analyze = async (withCorrection = false) => {
    setBusy('analyze')
    try {
      const r = await window.forge.style.analyze({
        source,
        name,
        genre,
        genreProfile: genrePicked ? genreId : undefined,
        description: about,
        refs: refs.slice(0, REF_MAX),
        directions: directions.length ? directions : undefined,
        correction: withCorrection ? correction : undefined,
        prev: withCorrection ? draft : undefined
      })
      setResult(r)
      setDraft(r.profile)
      setGenreId(r.profile.genreProfile)
      setCorrection('')
      setStep('review')
      if (r.skipped.length) toast(L(`Atlanan görseller: ${r.skipped.join(', ')}`, `Skipped images: ${r.skipped.join(', ')}`), 'info')
    } catch (e) {
      toast(L('Tanıma başarısız: ', 'Recognition failed: ') + (e as Error).message, 'error')
    } finally {
      setBusy('')
    }
  }

  const save = async () => {
    const style: StyleProfile = { ...draft, source, genreProfile: genreId, confirmedAt: Date.now() }
    update((p) => ({ ...p, bible: applyStyleToBible(p.bible, style, { name, genre, ...result?.suggest }, result ? how : 'none') }))
    await saveNow()
    toast(L('Tasarım dili Proje Kitabı’na kaydedildi', 'Design language saved to the Project Bible'), 'ok')
    setStep('make')
  }

  const start = (msg: string, kind?: AssetKind) => {
    const m = msg.trim()
    if (!m) return
    onStart(m, kind, mode)
  }

  const tile = (kind: AssetKind) => {
    const topics = playbookFor(kind)?.topics() ?? []
    if (mode === 'guided') return start(START[kind] ?? '', kind)
    // Otomatik: her şeyi tek seferde vermek için doldurulacak bir şablon
    setText(`${START[kind] ?? ''}\n${topics.map((t) => `${t}: `).join('\n')}`)
  }

  const set = (k: keyof StyleProfile, v: string) => setDraft((d) => ({ ...d, [k]: v }))
  const steps: { id: WizardStep; label: string }[] = [
    { id: 'about', label: L('Oyun', 'Game') },
    ...(source === 'existing' ? [{ id: 'refs' as const, label: L('Tasarımlar', 'Designs') }] : []),
    { id: 'review', label: L('Tasarım dili', 'Design language') },
    { id: 'make', label: L('Üret', 'Make') }
  ]
  const at = steps.findIndex((s) => s.id === step)
  const palette = result?.suggest.palette.length ? result.suggest.palette : (bible?.palette ?? []).slice(0, 10)

  return (
    <div className="style-wiz">
      <div className="sw-head">
        <button className="btn ghost" onClick={onClose} title={L('Atölye', 'Workshop')}>
          <Icon name="back" size={16} />
        </button>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h2>{L('Oyununun tasarım dili', "Your game's design language")}</h2>
          <div className="muted small">{L('Önce oyununu tanıyayım, sonra her şeyi o tarzda üretelim.', 'Let me learn your game first, then everything is made in its style.')}</div>
        </div>
        {step !== 'start' && (
          <div className="sw-steps">
            {steps.map((s, i) => (
              <span key={s.id} className={`sw-step ${i < at ? 'done' : i === at ? 'on' : ''}`}>
                <i>{i < at ? <Icon name="check" size={11} /> : i + 1}</i>
                {s.label}
              </span>
            ))}
          </div>
        )}
        <a className="btn ghost" href={docsUrl('style')} target="_blank" rel="noreferrer" title={L('Bu sayfanın yardımı', 'Help for this page')}>
          <Icon name="book" size={15} />
        </a>
      </div>

      {step === 'start' && (
        <div className="sw-choice">
          <button
            className="sw-big"
            onClick={() => {
              setSource('existing')
              setStep('about')
            }}
          >
            <Icon name="image" size={26} />
            <b>{L('Oyunum var', 'I have a game')}</b>
            <span>
              {L(
                `Tasarımlarından ${REF_MIN}–${REF_RECOMMENDED} görsel yükle: karakter, ortam, eşya… Tasarım dilini tanıyayım; yeni karakter, efekt, ses ve müzik o tarzda üretilsin.`,
                `Upload ${REF_MIN}–${REF_RECOMMENDED} images of your designs: characters, scenes, items… I learn the design language and new characters, effects, sounds and music follow it.`
              )}
            </span>
          </button>
          <button
            className="sw-big"
            onClick={() => {
              setSource('scratch')
              setStep('about')
            }}
          >
            <Icon name="spark" size={26} />
            <b>{L('Sıfırdan başlıyorum', "I'm starting from scratch")}</b>
            <span>
              {L(
                'Birkaç seçim ve birkaç cümleyle tasarım dilini birlikte kuralım. İstersen ilham görselleri de ekle.',
                'Set up the design language together with a few choices and sentences. Add inspiration images if you like.'
              )}
            </span>
          </button>
        </div>
      )}

      {step === 'about' && (
        <div className="card sw-card">
          <div className="grid2">
            <label className="field">
              <span className="field-label">{L('Oyunun adı', 'Game name')}</span>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={L('ör. Kum Kervanı', 'e.g. Sand Caravan')} />
            </label>
            <label className="field">
              <span className="field-label">{L('Tür', 'Genre')}</span>
              <input
                className="input"
                value={genre}
                onChange={(e) => {
                  setGenre(e.target.value)
                  if (!genrePicked) setGenreId(matchGenreProfile(e.target.value))
                }}
                placeholder={L('ör. üçüncü şahıs aksiyon macera', 'e.g. third-person action adventure')}
              />
            </label>
          </div>
          <div className="field">
            <span className="field-label">{L('Tür profili: bütçeler, temel animasyon ve ses setleri buna göre', 'Genre profile: budgets and base animation and sound sets follow it')}</span>
            <div className="sw-genres">
              {genreProfiles().map((g) => (
                <button
                  key={g.id}
                  className={`chip-btn ${genreId === g.id ? 'on' : ''}`}
                  onClick={() => {
                    setGenreId(g.id)
                    setGenrePicked(true)
                  }}
                >
                  {g.label}
                </button>
              ))}
            </div>
            <span className="field-help">{rangesLine(genreId)}</span>
          </div>
          <label className="field">
            <span className="field-label">{L('Oyunun kısaca', 'Your game in short')}</span>
            <textarea
              className="input"
              rows={3}
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              placeholder={L(
                'Ne oluyor, nasıl hissettiriyor, kime hitap ediyor? ör. Çölde kervan yöneten sıcak, sevimli bir keşif oyunu.',
                'What happens, how does it feel, who is it for? e.g. A warm, cute exploration game about leading a caravan through the desert.'
              )}
            />
          </label>
          {source === 'scratch' && (
            <div className="field">
              <span className="field-label">{L('Nasıl görünsün? (birkaç tane seçebilirsin)', 'How should it look? (pick a few)')}</span>
              <div className="sw-genres">
                {styleDirections().map((d) => (
                  <button
                    key={d.value}
                    className={`chip-btn ${directions.includes(d.value) ? 'on' : ''}`}
                    onClick={() => setDirections((x) => (x.includes(d.value) ? x.filter((y) => y !== d.value) : [...x, d.value]))}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <div className="row" style={{ marginTop: 8 }}>
                <button className="btn" onClick={() => pick('characters')} disabled={!!busy}>
                  <Icon name="image" size={15} /> {L('İlham görseli ekle (isteğe bağlı)', 'Add inspiration images (optional)')}
                </button>
                {refs.length > 0 && <span className="muted small">{L(`${refs.length} görsel`, `${refs.length} ${enPlural(refs.length, 'image')}`)}</span>}
              </div>
            </div>
          )}
          <div className="row between" style={{ marginTop: 6 }}>
            <button className="btn ghost" onClick={() => setStep('start')}>
              <Icon name="back" size={14} /> {L('Geri', 'Back')}
            </button>
            {source === 'existing' ? (
              <button className="btn primary" onClick={() => setStep('refs')}>
                {L('Tasarımları yükle', 'Upload designs')} <Icon name="chevron" size={14} />
              </button>
            ) : (
              <button className="btn primary" disabled={!!busy || (!about.trim() && !directions.length)} onClick={() => analyze()}>
                {busy === 'analyze' ? <span className="spinner" /> : <Icon name="wand" size={15} />} {L('Tasarım dilini kur', 'Set up the design language')}
              </button>
            )}
          </div>
        </div>
      )}

      {step === 'refs' && (
        <div className="card sw-card">
          <div className="sw-need">
            <div>
              <b>
                {L(
                  `Tasarım dilini doğru tanımam için en az ${REF_MIN}, ideal olarak ${REF_RECOMMENDED} görsel gerekiyor.`,
                  `To learn the design language reliably I need at least ${REF_MIN}, ideally ${REF_RECOMMENDED} images.`
                )}
              </b>
              <p className="muted small">
                {L(
                  `Tek görselden stil tahmin edilir; farklı türden birkaç görselden ortak olan öğrenilir. En çok ${REF_MAX} görsel birlikte incelenir. Oyun içi ekran görüntüsü, konsept ve model görüntüsü hepsi olur.`,
                  `One image gives a guess; several images of different kinds show what is common. Up to ${REF_MAX} images are studied together. In-game screenshots, concepts and model renders all work.`
                )}
              </p>
            </div>
            <div className={`sw-meter ${status.level}`}>
              <div className="bar">
                <div style={{ width: `${Math.min(100, (status.total / REF_RECOMMENDED) * 100)}%` }} />
                <i style={{ left: `${(REF_MIN / REF_RECOMMENDED) * 100}%` }} />
              </div>
              <span>
                {status.total} / {REF_RECOMMENDED} ·{' '}
                {status.level === 'good'
                  ? L('harika', 'great')
                  : status.level === 'ok'
                    ? L('yeterli', 'enough')
                    : status.level === 'low'
                      ? L('biraz daha', 'a few more')
                      : L('başlayalım', "let's start")}
              </span>
            </div>
          </div>
          <div className="sw-slots">
            {refSlots().map((s) => {
              const mine = refs.filter((r) => r.slot === s.id)
              const short = mine.length < s.min
              return (
                <div
                  key={s.id}
                  className={`sw-slot ${dragSlot === s.id ? 'drag' : ''} ${short ? 'short' : mine.length >= s.recommended ? 'full' : ''}`}
                  onDragOver={(e) => {
                    e.preventDefault()
                    if (dragSlot !== s.id) setDragSlot(s.id)
                  }}
                  onDragLeave={(e) => {
                    if (e.currentTarget === e.target) setDragSlot(null)
                  }}
                  onDrop={(e) => drop(e, s.id)}
                >
                  <div className="row between">
                    <b>{s.label}</b>
                    <span className="muted small">
                      {mine.length} · {s.min ? L(`en az ${s.min}`, `min ${s.min}`) : L('isteğe bağlı', 'optional')} · {L(`önerilen ${s.recommended}`, `suggested ${s.recommended}`)}
                    </span>
                  </div>
                  <div className="muted small">{s.hint}</div>
                  <div className="sw-thumbs">
                    {mine.map((r) => (
                      <div key={r.path} className="sw-thumb">
                        <img src={forgeUrl(r.path)} alt="" />
                        <button title={L('Çıkar', 'Remove')} onClick={() => setRefs((x) => x.filter((y) => y.path !== r.path))}>
                          <Icon name="x" size={12} />
                        </button>
                      </div>
                    ))}
                    <button className="sw-add" onClick={() => pick(s.id)} disabled={!!busy} title={L('Görsel ekle ya da buraya bırak', 'Add images or drop them here')}>
                      {busy === 'import' ? <span className="spinner" /> : <Icon name="plus" size={18} />}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
          {status.over > 0 && <p className="muted small">{L(`İlk ${REF_MAX} görsel incelenir; ${status.over} fazla.`, `The first ${REF_MAX} images are studied; ${status.over} extra.`)}</p>}
          <div className="row between" style={{ marginTop: 6 }}>
            <button className="btn ghost" onClick={() => setStep('about')}>
              <Icon name="back" size={14} /> {L('Geri', 'Back')}
            </button>
            <div className="row">
              {status.level === 'low' && status.total > 0 && (
                <span className="muted small">{L('Az görselle de tanırım ama daha az güvenilir olur.', 'I can work with fewer, but it is less reliable.')}</span>
              )}
              <button className="btn primary" disabled={!!busy || !status.total} onClick={() => analyze()}>
                {busy === 'analyze' ? <span className="spinner" /> : <Icon name="wand" size={15} />} {L('Tasarım dilini tanı', 'Learn the design language')}
              </button>
            </div>
          </div>
          {busy === 'analyze' && <p className="muted small">{L('Görsellere birlikte bakıyorum; bu bir iki dakika sürebilir…', 'Looking at the images together; this can take a minute or two…')}</p>}
        </div>
      )}

      {step === 'review' && (
        <div className="card sw-card">
          <div className="row between wrap">
            <h3 style={{ margin: 0 }}>{L('Böyle anladım', "Here's what I understood")}</h3>
            <div className="row">
              {result && <span className={`chip ${confidenceChip(result.confidence).cls}`}>{confidenceChip(result.confidence).text}</span>}
              <span className="chip">{genreProfile(genreId).label}</span>
            </div>
          </div>
          <textarea className="input sw-summary" rows={3} value={draft.summary} onChange={(e) => set('summary', e.target.value)} />
          {refs.length > 0 && (
            <div className="sw-thumbs strip">
              {refs.slice(0, REF_MAX).map((r) => (
                <div key={r.path} className="sw-thumb">
                  <img src={forgeUrl(r.path)} alt="" />
                </div>
              ))}
            </div>
          )}
          {palette.length > 0 && (
            <div className="sw-palette">
              {palette.map((p) => (
                <span key={p.hex + p.name} title={`${p.name} · ${p.hex} · ${p.usage}`}>
                  <i style={{ background: p.hex }} />
                  {p.name}
                </span>
              ))}
            </div>
          )}
          {result && result.gaps.length > 0 && (
            <div className="sw-gaps">
              <Icon name="info" size={14} />
              <div>
                <b>{L('Şunları da görsem daha iyi tanırdım:', 'I would learn it better if I also saw:')}</b> {result.gaps.join(' · ')}
              </div>
              {source === 'existing' && (
                <button className="btn small" onClick={() => setStep('refs')}>
                  <Icon name="plus" size={13} /> {L('Görsel ekle', 'Add images')}
                </button>
              )}
            </div>
          )}
          <label className="field">
            <span className="field-label">{L('Her üretime eklenecek stil cümlesi (İngilizce, üreticilere gider)', 'Style sentence added to every generation (English, goes to the generators)')}</span>
            <textarea className="input" rows={2} value={draft.promptStyle} onChange={(e) => set('promptStyle', e.target.value)} />
          </label>
          <div className="grid2">
            {(
              [
                ['shapes', L('Şekil dili', 'Shapes')],
                ['colors', L('Renkler', 'Colours')],
                ['materials', L('Malzeme / yüzey', 'Materials / surfaces')],
                ['lighting', L('Işık', 'Lighting')],
                ['detail', L('Detay yoğunluğu', 'Detail density')],
                ['proportions', L('Oranlar', 'Proportions')],
                ['ui', L('Arayüz', 'Interface')],
                ['vfx', L('Efektler', 'Effects')],
                ['audio', L('Ses ve müzik', 'Sound and music')]
              ] as [keyof StyleProfile, string][]
            ).map(([k, label]) => (
              <label key={k} className="field">
                <span className="field-label">{label}</span>
                <textarea className="input" rows={2} value={String(draft[k] ?? '')} onChange={(e) => set(k, e.target.value)} />
              </label>
            ))}
            <label className="field">
              <span className="field-label">{L('Asla olmasın (virgülle)', 'Never (comma separated)')}</span>
              <input
                className="input"
                value={draft.avoid.join(', ')}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    avoid: e.target.value
                      .split(',')
                      .map((x) => x.trimStart())
                      .filter((x, i, a) => x || i === a.length - 1)
                  }))
                }
              />
            </label>
          </div>
          <div className="field">
            <span className="field-label">{L('Tür profili', 'Genre profile')}</span>
            <select
              className="input"
              value={genreId}
              onChange={(e) => {
                setGenreId(e.target.value)
                setGenrePicked(true)
              }}
            >
              {genreProfiles().map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
            <span className="field-help">{rangesLine(genreId)}</span>
          </div>
          <div className="sw-fix">
            <textarea
              className="input"
              rows={2}
              value={correction}
              onChange={(e) => setCorrection(e.target.value)}
              placeholder={L(
                'Yanlış anladığım bir şey varsa yaz: ör. "Karakterler daha kısa ve tombul; renkler daha soluk."',
                'Tell me what I got wrong: e.g. "Characters are shorter and chubbier; colours are more muted."'
              )}
            />
            <button className="btn" disabled={!!busy || !correction.trim()} onClick={() => analyze(true)}>
              {busy === 'analyze' ? <span className="spinner" /> : <Icon name="refresh" size={14} />} {L('Düzelterek tekrar tanı', 'Re-learn with this fix')}
            </button>
          </div>
          {result && (
            <div className="row wrap" style={{ gap: 10, marginTop: 4 }}>
              <span className="muted small">{L('Proje Kitabı:', 'Project Bible:')}</span>
              <div className="seg small">
                <button className={how === 'empty' ? 'on' : ''} onClick={() => setHow('empty')}>
                  {L('Boş alanları doldur', 'Fill empty fields')}
                </button>
                <button className={how === 'all' ? 'on' : ''} onClick={() => setHow('all')}>
                  {L('Hepsini yenile', 'Refresh all')}
                </button>
                <button className={how === 'none' ? 'on' : ''} onClick={() => setHow('none')}>
                  {L('Yalnız tasarım dili', 'Design language only')}
                </button>
              </div>
            </div>
          )}
          <div className="row between" style={{ marginTop: 12 }}>
            <button className="btn ghost" onClick={() => setStep(source === 'existing' ? 'refs' : 'about')}>
              <Icon name="back" size={14} /> {L('Geri', 'Back')}
            </button>
            <button className="btn primary" disabled={!!busy || !draft.promptStyle.trim()} onClick={save}>
              <Icon name="check" size={15} /> {L('Doğru, kaydet', "That's right, save")}
            </button>
          </div>
        </div>
      )}

      {step === 'make' && (
        <div className="sw-make">
          <div className="card sw-card">
            <h3 style={{ marginTop: 0 }}>{L('Tasarım dilin hazır. Şimdi ne üretelim?', 'Your design language is ready. What shall we make?')}</h3>
            {(bible?.style?.summary || draft.summary) && <p className="muted small sw-clamp">{bible?.style?.summary || draft.summary}</p>}
            <div className="row wrap" style={{ gap: 10 }}>
              <div className="seg">
                <button className={mode === 'guided' ? 'on' : ''} onClick={() => setMode('guided')}>
                  <Icon name="chat" size={14} /> {L('Konuşarak', 'Guided')}
                </button>
                <button className={mode === 'auto' ? 'on' : ''} onClick={() => setMode('auto')}>
                  <Icon name="bolt" size={14} /> {L('Otomatik', 'Auto')}
                </button>
              </div>
              <span className="muted small">
                {mode === 'guided'
                  ? L('Yönetmen adım adım sorar, her soruda tıklanabilir seçenekler sunar.', 'The director asks step by step, with clickable options for each question.')
                  : L(
                      'Her şeyi şimdi yaz: yönetmen sormadan eksikleri tasarım dilinden doldurur ve kiti tek seferde çıkarır.',
                      'Write it all now: the director fills the gaps from the design language without asking and builds the kit in one go.'
                    )}
              </span>
            </div>
            <div className="composer" style={{ marginTop: 12 }}>
              <textarea
                rows={mode === 'auto' ? 6 : 2}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && mode === 'guided') {
                    e.preventDefault()
                    start(text)
                  }
                }}
                placeholder={
                  mode === 'guided'
                    ? L('ör. Yeni bir düşman karakteri istiyorum, tasarımı mevcut haydutlara benzesin.', 'e.g. I want a new enemy character that looks like the existing bandits.')
                    : L(
                        'ör. Yeni karakter: çöl tüccarı, kısa ve tombul, turuncu pelerinli. Yetenekleri: kum fırtınası, hızlı atılma. Ağır adımlarla yavaş koşar. Animasyonlar: idle, yürüyüş, koşu, iki yetenek. Efektler: kum girdabı, toz. Sesler: adımlar, pelerin hışırtısı.',
                        'e.g. New character: a desert merchant, short and chubby, orange cloak. Abilities: sandstorm, quick dash. Runs slowly with heavy steps. Animations: idle, walk, run, both abilities. Effects: sand swirl, dust. Sounds: footsteps, cloak rustle.'
                      )
                }
              />
              <button className="btn primary big" disabled={!text.trim()} onClick={() => start(text)}>
                <Icon name="send" size={17} /> {L('Başla', 'Start')}
              </button>
            </div>
          </div>
          <div className="section-title">
            {L('Ya da bir tür seç', 'Or pick a kind')}{' '}
            <span className="muted">
              {mode === 'guided' ? L('Yönetmen bunları soracak', 'The director will ask about these') : L('Tıklayınca doldurman için bir şablon gelir', 'Click to get a template to fill in')}
            </span>
          </div>
          <div className="sw-kinds">
            {MAKE_KINDS.map((kind, i) => (
              <button key={kind} className="sw-kind" onClick={() => tile(kind)}>
                <div className="sw-kind-art">
                  <KindArt kind={kind} seed={i} />
                </div>
                <div>
                  <b>{KIND_THEME[kind]?.label ?? kind}</b>
                  <span>{(playbookFor(kind)?.topics() ?? []).join(' · ')}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
