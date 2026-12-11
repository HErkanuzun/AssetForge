// SPDX-License-Identifier: AGPL-3.0-only
import { isCloudMode } from '../cloud/DesktopNote'
import { useState } from 'react'
import type { Bible, CategoryRule, CollisionMode, MaterialVariant, TextureRes, VoiceCast } from '../../../shared/types'
import { AsyncButton, Field, NumberInput, Select, TextArea, TextInput, Toggle } from '../components/ui'
import { useStore } from '../store'
import { CardHead, PageHead, confirmDialog } from '../components/overlay'
import { Icon, type IconName } from '../components/icons'
import { AiFillButton } from '../components/AiFill'
import { Fold, filled } from '../components/Fold'
import { applyBibleIdentity, applyBibleTech, bibleIdentitySpec, bibleTechSpec, categoriesSpec, materialsSpec, paletteSpec, toCategory, toMaterial, toPalette } from '../../../shared/aiForms'

import { L, locale } from '../../../shared/i18n'
import { isMobile, MOBILE, mobileSuggestions, platformOf, type Platform } from '../../../shared/platform'
import { searchOn } from '../../../shared/ueSearch'

const PLATFORMS: { value: Platform; label: string }[] = [
  { value: 'pc', label: L('PC / konsol', 'PC / console') },
  { value: 'mobile', label: L('Mobil (Android / iOS)', 'Mobile (Android / iOS)') }
]
const RES: { value: TextureRes; label: string }[] = [
  { value: '1k', label: '1K' },
  { value: '2k', label: '2K' },
  { value: '4k', label: '4K' },
  { value: '8k', label: '8K' }
]

const MATERIAL: { value: '' | MaterialVariant; label: string }[] = [
  { value: '', label: L('Otomatik', 'Automatic') },
  { value: 'Standard', label: L('Opak', 'Opaque') },
  { value: 'Masked', label: L('Alfa kesmeli', 'Alpha masked') },
  { value: 'Foliage', label: L('Bitki (rüzgâr)', 'Foliage (wind)') }
]

const COLLISION: { value: CollisionMode; label: string }[] = [
  { value: 'auto', label: L('Otomatik', 'Automatic') },
  { value: 'box', label: L('Kutu', 'Box') },
  { value: 'convex', label: L('Dışbükey', 'Convex') },
  { value: 'complex', label: L('Karmaşık', 'Complex') },
  { value: 'none', label: L('Yok', 'None') }
]

const list = (s: string) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)

type BibleTab = 'identity' | 'tech' | 'voices' | 'categories' | 'palette'
const BIBLE_TABS: { id: BibleTab; label: string; icon: IconName; n: (b: Bible) => number }[] = [
  { id: 'identity', label: L('Kimlik ve atmosfer', 'Identity and mood'), icon: 'spark', n: () => 0 },
  { id: 'tech', label: L('Teknik kurallar', 'Technical rules'), icon: 'settings', n: () => 0 },
  { id: 'voices', label: L('Ses kadrosu', 'Voice cast'), icon: 'sound', n: (b) => b.voices?.length ?? 0 },
  { id: 'categories', label: L('Kategoriler', 'Categories'), icon: 'grid', n: (b) => b.categories.length },
  { id: 'palette', label: L('Palet ve malzeme', 'Palette and materials'), icon: 'texture', n: (b) => b.palette.length + b.materials.length }
]

export default function BiblePage() {
  const { project, update, toast, me } = useStore()
  const b = project!.bible
  // Unreal'daki asset'leri taşımak bu bilgisayardaki editörde çalışır: masaüstünde ya da web'den bağlanan sahipte
  const canUe = !isCloudMode() && (!me || me.role === 'owner')
  const setLayout = (ueLayout: 'organized' | 'classic') => update((p) => ({ ...p, bible: { ...p.bible, technical: { ...p.bible.technical, ueLayout } } }))
  /** Mobile geçerken bütçe önerisi (yalnızca düşürenler); kabul edilmezse yalnızca platform değişir */
  const choosePlatform = async (platform: Platform) => {
    if (platform !== 'mobile') return setTech({ platform })
    const sug = mobileSuggestions(b)
    const apply =
      sug.lines.length > 0 &&
      (await confirmDialog({
        title: L('Mobil için önerilen bütçe uygulansın mı?', 'Apply the suggested mobile budget?'),
        message: (
          <div>
            <ul>
              {sug.lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            <p className="muted">{L('Kategori kurallarındaki bütçeler değişmez; onları ayrıca gözden geçirin.', 'Budgets in category rules do not change; review them separately.')}</p>
          </div>
        ),
        ok: L('Uygula', 'Apply'),
        cancel: L('Yalnızca platformu değiştir', 'Only change the platform')
      }))
    update((p) => ({ ...p, bible: { ...p.bible, technical: { ...p.bible.technical, platform, ...(apply ? sug.patch : {}) } } }))
  }
  /** Klasik → düzenli: önce önizleme, onaydan sonra Unreal'da taşıma, ardından düzen ayarı */
  const tidy = async () => {
    try {
      const pre = await window.forge.ueTidy(false)
      if (!pre.moves.length) {
        const ok = await confirmDialog({
          title: L('Taşınacak asset yok', 'Nothing to move'),
          message: L(
            `Unreal'da klasik düzende AssetForge asset'i bulunmadı${pre.clashes.length ? ` (${pre.clashes.length} asset hedefte aynı adla zaten var)` : ''}. Yeni aktarılanlar için düzenli düzene geçilsin mi?`,
            `No AssetForge assets were found in the classic layout in Unreal${pre.clashes.length ? ` (${pre.clashes.length} already exist at the destination)` : ''}. Switch to the organized layout for new imports?`
          ),
          ok: L('Düzenli düzene geç', 'Switch to organized')
        })
        if (ok) setLayout('organized')
        return
      }
      const sample = pre.moves.slice(0, 6)
      const ok = await confirmDialog({
        title: L(`${pre.moves.length} asset düzenli düzene taşınacak`, `${pre.moves.length} assets will move to the organized layout`),
        message: (
          <div className="tidy-preview">
            <ul>
              {sample.map((m) => (
                <li key={m.from}>
                  <code>{m.from.replace(/^\/Game\//, '')}</code>
                  <span>→</span>
                  <code>{m.to.replace(/^\/Game\//, '')}</code>
                </li>
              ))}
              {pre.moves.length > sample.length && <li className="muted">{L(`…ve ${pre.moves.length - sample.length} asset daha`, `…and ${pre.moves.length - sample.length} more`)}</li>}
            </ul>
            {pre.clashes.length > 0 && (
              <p className="muted">
                {L(`${pre.clashes.length} asset hedefte aynı adla olduğu için yerinde kalır.`, `${pre.clashes.length} stay in place because the destination already has an asset with that name.`)}
              </p>
            )}
            <p>
              {L(
                'Unreal’ın kendi taşıma işlemi kullanılır: bu asset’leri kullanan haritalar ve Blueprint’ler yeni yola bağlanıp kaydedilir. Önce Unreal’da her şeyi kaydedin; kaynak kontrolü kullanıyorsanız değişiklikler orada görünür.',
                'Unreal’s own move is used: maps and Blueprints that use these assets are relinked to the new paths and saved. Save everything in Unreal first; if you use source control, the changes show up there.'
              )}
            </p>
          </div>
        ),
        ok: L('Taşı', 'Move')
      })
      if (!ok) return
      const r = await window.forge.ueTidy(true)
      setLayout('organized')
      if (r.errors.length) toast(L(`${r.moved} asset taşındı, ${r.errors.length} sorun: ${r.errors[0]}`, `${r.moved} assets moved, ${r.errors.length} problems: ${r.errors[0]}`), 'error')
      else toast(L(`${r.moved} asset düzenli düzene taşındı`, `${r.moved} assets moved to the organized layout`), 'ok')
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }
  /** Unreal'a önceden aktarılmış asset'leri AssetForge → proje → tür koleksiyonlarına ekler (hiçbir şey taşınmaz) */
  const syncCollections = async () => {
    try {
      const r = await window.forge.ueCollections()
      const n = Object.keys(r.collections).length
      if (!r.matched)
        toast(L('Unreal’da bu projenin asset’i bulunamadı (AssetForge kök klasörüne bakıldı)', 'No assets of this project were found in Unreal (looked in the AssetForge root folder)'), 'error')
      else toast(L(`${r.matched} asset ${n} koleksiyonda; ${r.added} yeni eklendi`, `${r.matched} assets in ${n} collections; ${r.added} newly added`), 'ok')
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }
  /** AssetForge.* metaverisini Unreal'da Asset Registry etiketi yapar: Content Browser'da AssetForge.Id=… ile aranır */
  const makeSearchable = async () => {
    try {
      if (!searchOn(b)) {
        const ok = await confirmDialog({
          title: L('AssetForge asset’leri Unreal’da aranabilir olsun mu?', 'Make AssetForge assets searchable in Unreal?'),
          message: (
            <div>
              <p>
                {L(
                  'Content Browser’ın arama kutusunda asset’in AssetForge kimliğiyle, türüyle ya da kitiyle aranır:',
                  'In the Content Browser’s search box you can then search by AssetForge id, kind or kit:'
                )}
              </p>
              <ul>
                <li>
                  <code>AssetForge.Id=P01</code>
                </li>
                <li>
                  <code>AssetForge.Kind=sfx</code>
                </li>
                <li>
                  <code>AssetForge.Parent=P01</code> <span className="muted">{L('(kitin üyeleri)', '(the kit’s members)')}</span>
                </li>
              </ul>
              <p className="muted">
                {L(
                  'Açık Unreal projesinde Proje Ayarları → Asset Manager → Metadata Tags For Asset Registry’ye AssetForge’un 6 etiketi eklenir ve Config/DefaultGame.ini’ye yazılır (kaynak denetimi kullanıyorsanız orada görünür). Daha önce aktarılmış asset’ler etiketleri okunsun diye yeniden kaydedilir; hiçbiri taşınmaz ya da değişmez.',
                  'In the open Unreal project, AssetForge’s 6 tags are added to Project Settings → Asset Manager → Metadata Tags For Asset Registry and written to Config/DefaultGame.ini (it shows up in source control if you use it). Assets imported earlier are saved again so their tags are read; none are moved or changed.'
                )}
              </p>
            </div>
          ),
          ok: L('Aranabilir yap', 'Make searchable')
        })
        if (!ok) return
      }
      const r = await window.forge.ueSearchable()
      setTech({ ueSearchTags: true })
      toast(
        L(
          `Unreal’da aranabilir: ${r.tagged + r.resaved} asset etiketli${r.resaved ? ` (${r.resaved} yeniden kaydedildi)` : ''}${r.written.length ? '; DefaultGame.ini güncellendi' : ''}`,
          `Searchable in Unreal: ${r.tagged + r.resaved} assets tagged${r.resaved ? ` (${r.resaved} saved again)` : ''}${r.written.length ? '; DefaultGame.ini updated' : ''}`
        ),
        'ok'
      )
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }
  const [tab, setTab] = useState<BibleTab>(() => {
    try {
      const v = localStorage.getItem('forge.bible.tab') as BibleTab | null
      return v && BIBLE_TABS.some((t) => t.id === v) ? v : 'identity'
    } catch {
      return 'identity'
    }
  })
  const go = (t: BibleTab) => {
    setTab(t)
    try {
      localStorage.setItem('forge.bible.tab', t)
    } catch {
      /* tercih saklanamadı */
    }
  }
  const set = (patch: Partial<Bible>) => update((p) => ({ ...p, bible: { ...p.bible, ...patch } }))
  const setTech = (patch: Partial<Bible['technical']>) => set({ technical: { ...b.technical, ...patch } })
  const voices = b.voices ?? []
  const setVoices = (v: VoiceCast[]) => set({ voices: v })
  const setVoice = (i: number, patch: Partial<VoiceCast>) => setVoices(voices.map((v, j) => (j === i ? { ...v, ...patch } : v)))
  const setCat = (i: number, patch: Partial<CategoryRule>) => set({ categories: b.categories.map((c, j) => (j === i ? { ...c, ...patch } : c)) })

  const usedCategories = [...new Set(project!.assets.map((a) => a.category).filter(Boolean))]

  const extract = async () => {
    const pdfs = await window.forge.pickFiles([{ name: 'PDF', extensions: ['pdf'] }], true)
    if (!pdfs.length) return
    // Belgeleri seçili yapay zekâ motoru okur (Claude, Codex, OpenAI uyumlu…): metin motor adı vermez
    toast(L(`Yapay zekâ ${pdfs.length} belgeyi okuyor… (1-3 dk sürebilir)`, `The AI is reading ${pdfs.length} documents… (may take 1-3 min)`))
    try {
      const { data, usd } = await window.forge.extractBible(pdfs, b, usedCategories.join(', '))
      set({ ...data, technical: { ...b.technical, ...data.technical } })
      const cost = usd > 0 ? ` ($${usd.toFixed(3)})` : ''
      toast(L(`Proje Kitabı güncellendi${cost}`, `Project Bible updated${cost}`), 'ok')
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }

  const addMissingCategories = () => {
    const have = new Set(b.categories.map((c) => c.code))
    const add = usedCategories.filter((c) => !have.has(c)).map((code): CategoryRule => ({ code, name: code, styleNotes: '', triBudget: 0, textureRes: b.technical.textureRes }))
    set({ categories: [...b.categories, ...add] })
  }

  return (
    <div className="page doc">
      <PageHead
        icon={<Icon name="book" size={22} />}
        title={L('Proje Kitabı', 'Project Bible')}
        lead={L('Üretimin kimliği: atmosfer, teknik kurallar, sesler, kategoriler ve palet', 'The identity of every generation: mood, technical rules, voices, categories and palette')}
        info={L(
          'Prompt motoru ve kalite kontrol her üretimde bu bilgileri kullanır. Ne kadar net olursa çıktı o kadar tutarlı olur.',
          'The prompt engine and quality check use this in every generation. The clearer it is, the more consistent the output.'
        )}
      >
        {!isCloudMode() && (
          <AsyncButton className="primary" onClick={extract} title={L("Evren el kitabı / GDD PDF'lerini seç", 'Choose world handbook / GDD PDFs')}>
            📄 {L("PDF'lerden doldur", 'Fill from PDFs')}
          </AsyncButton>
        )}
      </PageHead>

      <div className="seg seg-tabs">
        {BIBLE_TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => go(t.id)}>
            <Icon name={t.icon} size={14} />
            {t.label}
            {t.n(b) > 0 && <span className="n">{t.n(b)}</span>}
          </button>
        ))}
      </div>

      <div key={tab} className="tab-pane">
        {tab === 'identity' && (
          <>
            <Fold
              id="bible.identity"
              icon="spark"
              title={L('Kimlik', 'Identity')}
              desc={L('Projenin adı, türü, geçtiği yer ve havası', 'The project’s name, genre, setting and mood')}
              progress={filled([b.projectName, b.genre, b.setting, b.realism, b.moodKeywords])}
              preview={[b.projectName, b.genre, b.moodKeywords.join(', ')].filter(Boolean).join(' · ')}
              actions={<AiFillButton spec={() => bibleIdentitySpec(b)} onApply={(r) => r.values && set(applyBibleIdentity(r.values))} />}
            >
              <div className="grid2 loose">
                <Field label={L('Proje adı', 'Project name')}>
                  <TextInput value={b.projectName} onChange={(v) => set({ projectName: v })} placeholder={project?.name} />
                </Field>
                <Field label={L('Tür', 'Genre')}>
                  <TextInput value={b.genre} onChange={(v) => set({ genre: v })} placeholder={L('Coop TPS hayatta kalma', 'Coop TPS survival')} />
                </Field>
                <Field label={L('Mekân / dönem', 'Setting / era')} wide>
                  <TextArea
                    rows={2}
                    value={b.setting}
                    onChange={(v) => set({ setting: v })}
                    placeholder={L('ör. Kuruyan bir denizin dibinde kurulmuş kasabalar, buhar çağı sonrası', 'e.g. Towns built on the bed of a dried-up sea, after the age of steam')}
                  />
                </Field>
                <Field label={L('Gerçekçilik seviyesi', 'Realism level')}>
                  <TextInput value={b.realism} onChange={(v) => set({ realism: v })} />
                </Field>
                <Field label={L('Atmosfer kelimeleri', 'Mood words')} help={L('Virgülle ayırın', 'Separate with commas')}>
                  <TextInput value={b.moodKeywords.join(', ')} onChange={(v) => set({ moodKeywords: list(v) })} />
                </Field>
              </div>
            </Fold>
            <Fold
              id="bible.direction"
              icon="image"
              title={L('Sanat ve ses yönü', 'Art and audio direction')}
              desc={L('Üretilen her görsel ve sesin uyacağı tarif', 'The brief every generated image and sound follows')}
              progress={filled([b.artDirection, b.audioDirection])}
              preview={b.artDirection || b.audioDirection}
            >
              <div className="grid2 loose">
                <Field
                  label={L('Sanat yönü (İngilizce önerilir)', 'Art direction (English recommended)')}
                  help={L('Şekil dili, yapım mantığı, yıpranma, ışık atmosferi, referanslar', 'Shape language, construction logic, wear, lighting mood, references')}
                >
                  <TextArea rows={4} value={b.artDirection} onChange={(v) => set({ artDirection: v })} />
                </Field>
                <Field label={L('Ses yönü', 'Audio direction')} help={L('Enstrümanlar, doku, mekân yankısı, referanslar', 'Instruments, texture, room sound, references')}>
                  <TextArea rows={4} value={b.audioDirection} onChange={(v) => set({ audioDirection: v })} />
                </Field>
              </div>
            </Fold>
            <Fold
              id="bible.lore"
              icon="book"
              title={L('Lore ve yasaklar', 'Lore and forbidden')}
              desc={L('Görünüşü ve sesi etkileyen hikâye, asla görünmemesi gerekenler', 'Story that shapes the look and sound, and what must never appear')}
              progress={filled([b.loreSummary, b.forbidden])}
              preview={b.loreSummary || b.forbidden.join(', ')}
            >
              <div className="grid2 loose">
                <Field label={L('Lore özeti (görsel/işitsel tasarımı etkileyen)', 'Lore summary (what shapes the look and sound)')} wide>
                  <TextArea rows={3} value={b.loreSummary} onChange={(v) => set({ loreSummary: v })} />
                </Field>
                <Field label={L('Yasaklar', 'Forbidden')} help={L('Asla görünmemesi gerekenler, virgülle', 'Things that must never appear, comma separated')} wide>
                  <TextInput value={b.forbidden.join(', ')} onChange={(v) => set({ forbidden: list(v) })} />
                </Field>
              </div>
            </Fold>
          </>
        )}

        {tab === 'tech' && (
          <>
            <Fold
              id="bible.tech"
              icon="settings"
              title={L('Üretim kuralları', 'Production rules')}
              desc={L('Üçgen bütçesi, doku, materyal ve Unreal klasörü', 'Triangle budget, textures, material and Unreal folder')}
              actions={<AiFillButton spec={() => bibleTechSpec(b)} onApply={(r) => r.values && setTech(applyBibleTech(r.values, b.technical))} />}
              preview={`${isMobile(b) ? L('Mobil', 'Mobile') + ' · ' : ''}${b.technical.defaultTriBudget.toLocaleString(locale())} tri · ${b.technical.textureRes.toUpperCase()} · ${b.technical.ueContentRoot}`}
            >
              <div className="grid3">
                <Field
                  label={L('Hedef platform', 'Target platform')}
                  help={L(
                    `Mobil (Android / iOS): Unreal'a aktarırken Nanite kapanır ve yerine LOD'lar kurulur (mobil işleyici Nanite çizmez), dokular Unreal'da en çok ${MOBILE.maxTextureSize} px olur, menü ve HUD ekranları güvenli alana (çentik, yuvarlak köşe) yerleşir ve parmakla basılacak boyutta kurulur; müzik çalınınca yüklenir, arayüz sesleri bellekte durur. Mağaza görsellerinde Google Play ve App Store seçilir.`,
                    `Mobile (Android / iOS): on Unreal import Nanite is turned off and LODs are built instead (the mobile renderer does not draw Nanite), textures are at most ${MOBILE.maxTextureSize} px in Unreal, menu and HUD screens sit inside the safe zone (notch, rounded corners) at finger size, music loads when it plays and UI sounds stay in memory. Store art offers Google Play and App Store.`
                  )}
                >
                  <Select value={platformOf(b)} onChange={(v) => void choosePlatform(v as Platform)} options={PLATFORMS} />
                </Field>
                <Field label={L('Varsayılan üçgen bütçesi', 'Default triangle budget')}>
                  <NumberInput value={b.technical.defaultTriBudget} onChange={(v) => setTech({ defaultTriBudget: v })} />
                </Field>
                <Field label={L('Doku çözünürlüğü', 'Texture resolution')}>
                  <Select value={b.technical.textureRes} onChange={(v) => setTech({ textureRes: v as TextureRes })} options={RES} />
                </Field>
                <Field label="PBR">
                  <Toggle value={b.technical.pbr} onChange={(v) => setTech({ pbr: v })} />
                </Field>
                <Field label={L('UE içerik kökü', 'UE content root')}>
                  <TextInput value={b.technical.ueContentRoot} onChange={(v) => setTech({ ueContentRoot: v })} />
                </Field>
                <Field
                  label={L('Unreal klasör düzeni', 'Unreal folder layout')}
                  help={L(
                    'Düzenli: her asset kendi klasöründe, türüne ve kategorisine göre (ör. Vehicles/Arac/V01_PasliKamyonet/); kitteki sesler, efektler ve animasyonlar ana asset’in Audio / VFX / Animations alt klasörüne. Klasik: <kök>/<kategori>/. Seçimi değiştirmek Unreal’daki eski asset’leri taşımaz; yeni aktarılanlar yeni düzene gider. Eski asset’leri taşımak için “Unreal’da düzenle…”.',
                    'Organized: every asset in its own folder, by kind and category (e.g. Vehicles/Arac/V01_RustyPickup/); the kit’s sounds, effects and animations go into the main asset’s Audio / VFX / Animations subfolders. Classic: <root>/<category>/. Changing the choice does not move assets already in Unreal; new imports use the new layout. To move existing assets, use “Tidy up in Unreal…”.'
                  )}
                >
                  <div className="row-inline">
                    <Select
                      value={b.technical.ueLayout === 'organized' ? 'organized' : 'classic'}
                      onChange={(v) => setTech({ ueLayout: v as 'organized' | 'classic' })}
                      options={[
                        { value: 'organized', label: L('Düzenli (asset başına klasör)', 'Organized (folder per asset)') },
                        { value: 'classic', label: L('Klasik (kategori klasörü)', 'Classic (category folder)') }
                      ]}
                    />
                    {canUe && b.technical.ueLayout !== 'organized' && (
                      <AsyncButton
                        onClick={tidy}
                        title={L(
                          'Unreal’daki AssetForge asset’lerini her asset’in kendi klasörüne taşır (önce önizleme gösterir)',
                          'Moves the AssetForge assets in Unreal into a folder per asset (shows a preview first)'
                        )}
                      >
                        <Icon name="folder" size={14} /> {L('Unreal’da düzenle…', 'Tidy up in Unreal…')}
                      </AsyncButton>
                    )}
                  </div>
                </Field>
                <Field
                  label={L('Unreal koleksiyonları', 'Unreal collections')}
                  help={L(
                    'Açık: içe aktarılan her asset, Content Browser’ın Collections panelinde AssetForge → proje → tür (…_Props, …_Characters, …_Audio_SFX) koleksiyonuna da eklenir; bir projenin bütün sesleri ya da karakterleri klasör aramadan listelenir. Koleksiyonlar bu bilgisayarda tutulur, projeye dosya eklemez. Daha önce aktarılanlar için “Koleksiyonları güncelle”.',
                    'On: every imported asset is also added to the AssetForge → project → kind (…_Props, …_Characters, …_Audio_SFX) collection in the Content Browser’s Collections panel, so all of a project’s sounds or characters are listed without searching folders. Collections are kept on this computer and add no files to the project. For assets imported earlier, use “Update collections”.'
                  )}
                >
                  <div className="row-inline">
                    <Select
                      value={b.technical.ueCollections === false ? 'off' : 'on'}
                      onChange={(v) => setTech({ ueCollections: v === 'on' })}
                      options={[
                        { value: 'on', label: L('Açık', 'On') },
                        { value: 'off', label: L('Kapalı', 'Off') }
                      ]}
                    />
                    {canUe && b.technical.ueCollections !== false && (
                      <AsyncButton
                        onClick={syncCollections}
                        title={L('Unreal’a daha önce aktarılmış asset’leri koleksiyonlarına ekler (hiçbir asset taşınmaz)', 'Adds assets imported earlier to their collections (no asset is moved)')}
                      >
                        <Icon name="grid" size={14} /> {L('Koleksiyonları güncelle', 'Update collections')}
                      </AsyncButton>
                    )}
                  </div>
                </Field>
                <Field
                  label={L('Unreal’da arama', 'Search in Unreal')}
                  help={L(
                    'Unreal’a aktarılan her asset’te AssetForge kimliği metaveri olarak durur. “Aranabilir yap” bunu Unreal projesinde aranabilir etiket yapar: Content Browser’ın arama kutusuna AssetForge.Id=P01, AssetForge.Kind=sfx ya da AssetForge.Parent=P01 (kitin üyeleri) yazılır. Kütüphane’de her asset’in arama satırı kopyalanabilir.',
                    'Every asset imported into Unreal carries its AssetForge identity as metadata. “Make searchable” turns it into searchable tags in the Unreal project: type AssetForge.Id=P01, AssetForge.Kind=sfx or AssetForge.Parent=P01 (the kit’s members) into the Content Browser’s search box. The Library can copy each asset’s search line.'
                  )}
                >
                  <div className="row-inline">
                    <span>
                      <span className={searchOn(b) ? 'pill s-done' : 'pill'}>{searchOn(b) ? L('Açık', 'On') : L('Kapalı', 'Off')}</span>
                    </span>
                    {canUe && (
                      <AsyncButton
                        onClick={makeSearchable}
                        title={L(
                          'Açık Unreal projesinde AssetForge etiketlerini aranabilir yapar; daha önce aktarılanları yeniden kaydeder',
                          'Makes the AssetForge tags searchable in the open Unreal project; saves assets imported earlier again'
                        )}
                      >
                        <Icon name="search" size={14} /> {searchOn(b) ? L('Etiketleri güncelle', 'Update tags') : L('Aranabilir yap…', 'Make searchable…')}
                      </AsyncButton>
                    )}
                  </div>
                </Field>
                <Field
                  label={L('Master materyal', 'Master material')}
                  help={L(
                    'Boş = AssetForge kendi M_AF_Standard materyalini kurar ve her model için MI_ oluşturur. Kendi materyalinde doku parametre adları rol adlarıyla aynı olmalı (BaseColor, Normal, Roughness, Metallic, AO, ORM, Emissive). “none” = FBX materyali kalsın',
                    'Empty = AssetForge builds its own M_AF_Standard material and makes an MI_ per model. In your own material, texture parameter names must match the role names (BaseColor, Normal, Roughness, Metallic, AO, ORM, Emissive). “none” = keep the FBX material'
                  )}
                >
                  <TextInput value={b.technical.masterMaterial} onChange={(v) => setTech({ masterMaterial: v })} placeholder={L('Boş = M_AF_Standard', 'Empty = M_AF_Standard')} />
                </Field>
                <Field
                  label={L('Hedef texel yoğunluğu (px/m)', 'Target texel density (px/m)')}
                  help={L(
                    'Kalite kontrol bunun yarısının altını uyarır. 0 = kontrol yok. Üçüncü şahıs oyunlar için 512 iyi bir başlangıç',
                    'Quality check warns below half of this. 0 = no check. 512 is a good start for third-person games'
                  )}
                >
                  <NumberInput value={b.technical.texelDensity ?? 0} onChange={(v) => setTech({ texelDensity: v })} />
                </Field>
              </div>
            </Fold>
            <Fold
              id="bible.naming"
              icon="list"
              title={L('Adlandırma önekleri', 'Naming prefixes')}
              desc={L('Unreal’a giden dosya adlarının başı', 'The start of every file name sent to Unreal')}
              defaultOpen={false}
              preview={Object.values(b.technical.naming).join(' · ')}
            >
              <div className="grid5">
                {(Object.keys(b.technical.naming) as (keyof Bible['technical']['naming'])[]).map((k) => (
                  <Field
                    key={k}
                    label={`${L('Önek', 'Prefix')}: ${{ staticMesh: 'Static mesh', skeletalMesh: 'Skeletal mesh', texture: L('Doku', 'Texture'), materialInstance: L('Materyal inst.', 'Material inst.'), sound: L('Ses', 'Sound') }[k]}`}
                  >
                    <TextInput value={b.technical.naming[k]} onChange={(v) => setTech({ naming: { ...b.technical.naming, [k]: v } })} />
                  </Field>
                ))}
              </div>
            </Fold>
          </>
        )}

        {tab === 'voices' && (
          <section className="card">
            <CardHead
              title={L('Ses kadrosu', 'Voice cast')}
              sub={L('Her karakter hep aynı sesle konuşur.', 'Each character always speaks with the same voice.')}
              info={
                <>
                  {L(
                    'Her karakter hep aynı sesle konuşur. Asset listesinde “Karakter” (ya da Konuşan / Speaker) sütunu ya da kit üyesinin ana karakteri eşleşir. OpenAI uyumlu için ses adı (alloy, nova, af_bella…), ElevenLabs için voice ID.',
                    'Each character always speaks with the same voice. The “Karakter” (or Konuşan / Speaker) column in the asset list, or the kit member’s main character, is matched. For OpenAI-compatible, use a voice name (alloy, nova, af_bella…); for ElevenLabs, a voice ID.'
                  )}
                </>
              }
            >
              <button className="btn" onClick={() => setVoices([...voices, { character: '', provider: 'elevenlabs', voice: '' }])}>
                {L('+ Karakter sesi', '+ Character voice')}
              </button>
            </CardHead>
            {voices.length > 0 && (
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: 180 }}>{L('Karakter', 'Character')}</th>
                    <th style={{ width: 150 }}>{L('Sağlayıcı', 'Provider')}</th>
                    <th style={{ width: 200 }}>{L('Ses', 'Voice')}</th>
                    <th style={{ width: 160 }}>Model</th>
                    <th>{L('Söyleyiş talimatı', 'Delivery instructions')}</th>
                    <th style={{ width: 36 }} />
                  </tr>
                </thead>
                <tbody>
                  {voices.map((v, i) => (
                    <tr key={i}>
                      <td>
                        <TextInput value={v.character} onChange={(x) => setVoice(i, { character: x })} placeholder={L('ör. Kaptan Arda', 'e.g. Captain Arda')} />
                      </td>
                      <td>
                        <Select
                          value={v.provider}
                          onChange={(x) => setVoice(i, { provider: x as VoiceCast['provider'] })}
                          options={[
                            { value: 'elevenlabs', label: 'ElevenLabs' },
                            { value: 'openai', label: L('OpenAI uyumlu', 'OpenAI-compatible') }
                          ]}
                        />
                      </td>
                      <td>
                        <TextInput value={v.voice} onChange={(x) => setVoice(i, { voice: x })} placeholder={v.provider === 'elevenlabs' ? 'voice ID' : 'alloy'} />
                      </td>
                      <td>
                        <TextInput value={v.model ?? ''} onChange={(x) => setVoice(i, { model: x })} placeholder={L('varsayılan', 'default')} />
                      </td>
                      <td>
                        <TextInput
                          value={v.instructions ?? ''}
                          onChange={(x) => setVoice(i, { instructions: x })}
                          placeholder={L('ör. yorgun, kısık sesli yaşlı asker', 'e.g. tired old soldier with a hoarse voice')}
                        />
                      </td>
                      <td>
                        <button
                          className="icon-btn"
                          title={L('Satırı sil', 'Delete the row')}
                          aria-label={L('Satırı sil', 'Delete the row')}
                          onClick={() => setVoices(voices.filter((_, j) => j !== i))}
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}

        {tab === 'categories' && (
          <section className="card">
            <div className="row between">
              <h2>{L('Kategori kuralları', 'Category rules')}</h2>
              <div className="row">
                <button className="btn" onClick={addMissingCategories} disabled={!usedCategories.length}>
                  {L('+ Asset listesindeki kategorileri ekle', '+ Add categories from the asset list')}
                </button>
                <AiFillButton
                  label={L('Yapay zekâ ile kural yaz', 'Write rules with AI')}
                  spec={() => categoriesSpec(b, usedCategories)}
                  onApply={(r) => r.items && set({ categories: [...b.categories, ...r.items.map((x) => toCategory(x, b.technical.textureRes))] })}
                />
              </div>
            </div>
            {b.categories.length === 0 ? (
              <p className="muted">
                {L(
                  "Henüz kategori yok. Asset listesini içe aktarıp yukarıdaki butona basın ya da PDF'lerden doldurun.",
                  'No categories yet. Import the asset list and press the button above, or fill them from PDFs.'
                )}
              </p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: 80 }}>{L('Kod', 'Code')}</th>
                    <th style={{ width: 180 }}>Ad</th>
                    <th>{L('Stil notları (İngilizce önerilir)', 'Style notes (English recommended)')}</th>
                    <th style={{ width: 110 }}>{L('Üçgen', 'Tris')}</th>
                    <th style={{ width: 80 }}>{L('Doku', 'Texture')}</th>
                    <th style={{ width: 150 }}>{L('Çarpışma', 'Collision')}</th>
                    <th style={{ width: 70 }}>Nanite</th>
                    <th style={{ width: 120 }}>{L('LOD oranları', 'LOD ratios')}</th>
                    <th
                      style={{ width: 130 }}
                      title={L(
                        'AssetForge master materyali. Otomatik: Bitki kategorisi rüzgârlı bitki materyali, diğerleri opak',
                        'AssetForge master material. Automatic: the Plants category gets the wind foliage material, others opaque'
                      )}
                    >
                      {L('Materyal', 'Material')}
                    </th>
                    <th style={{ width: 36 }} />
                  </tr>
                </thead>
                <tbody>
                  {b.categories.map((c, i) => (
                    <tr key={i}>
                      <td>
                        <TextInput value={c.code} onChange={(v) => setCat(i, { code: v })} />
                      </td>
                      <td>
                        <TextInput value={c.name} onChange={(v) => setCat(i, { name: v })} />
                      </td>
                      <td>
                        <TextInput value={c.styleNotes} onChange={(v) => setCat(i, { styleNotes: v })} />
                      </td>
                      <td>
                        <NumberInput value={c.triBudget} onChange={(v) => setCat(i, { triBudget: v })} />
                      </td>
                      <td>
                        <Select value={c.textureRes} onChange={(v) => setCat(i, { textureRes: v as TextureRes })} options={RES} />
                      </td>
                      <td>
                        <Select value={c.collision ?? 'auto'} onChange={(v) => setCat(i, { collision: v as CollisionMode })} options={COLLISION} />
                      </td>
                      <td>
                        <Toggle value={!!c.nanite} onChange={(v) => setCat(i, { nanite: v })} />
                      </td>
                      <td>
                        <TextInput value={c.lods ?? ''} onChange={(v) => setCat(i, { lods: v })} placeholder="0.5,0.25,0.1" />
                      </td>
                      <td>
                        <Select value={c.material ?? ''} onChange={(v) => setCat(i, { material: (v || undefined) as MaterialVariant | undefined })} options={MATERIAL} />
                      </td>
                      <td>
                        <button
                          className="icon-btn"
                          title={L('Satırı sil', 'Delete the row')}
                          aria-label={L('Satırı sil', 'Delete the row')}
                          onClick={() => set({ categories: b.categories.filter((_, j) => j !== i) })}
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}

        {tab === 'palette' && (
          <section className="card">
            <div className="row between">
              <h2>
                {L('Palet', 'Palette')} ({b.palette.length})
              </h2>
              <AiFillButton
                label={L('Yapay zekâ ile palet öner', 'Suggest a palette with AI')}
                spec={() => paletteSpec(b)}
                onApply={(r) => r.items && set({ palette: [...b.palette, ...r.items.map(toPalette)] })}
              />
            </div>
            {b.palette.length === 0 ? (
              <p className="muted">
                {L('Asset listesi Excel\'inde "Palet" sayfası varsa içe aktarırken otomatik dolar.', 'Filled automatically on import if the asset list Excel has a "Palet" sheet.')}
              </p>
            ) : (
              <div className="swatches">
                {b.palette.map((p, i) => (
                  <div key={`${p.code}-${i}`} className="swatch" title={p.usage}>
                    <span className="swatch-color" style={{ background: /^#[0-9a-f]{3,8}$/i.test(p.hex) ? p.hex : '#333' }} />
                    <div>
                      <b>{p.code}</b> {p.name}
                      <div className="muted small">{p.hex}</div>
                    </div>
                    <button className="icon-btn swatch-x" title={L('Sil', 'Delete')} onClick={() => set({ palette: b.palette.filter((_, j) => j !== i) })}>
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'palette' && (
          <section className="card">
            <div className="row between">
              <h2>
                {L('Malzeme kütüphanesi', 'Material library')} ({b.materials.length})
              </h2>
              <AiFillButton
                label={L('Yapay zekâ ile malzeme öner', 'Suggest materials with AI')}
                spec={() => materialsSpec(b)}
                onApply={(r) => r.items && set({ materials: [...b.materials, ...r.items.map(toMaterial)] })}
              />
            </div>
            {b.materials.length === 0 ? (
              <p className="muted">{L('Excel\'deki "Malzemeler" sayfasından otomatik dolar.', 'Filled automatically from the "Malzemeler" sheet in Excel.')}</p>
            ) : (
              <table className="table compact">
                <thead>
                  <tr>
                    <th>{L('Materyal', 'Material')}</th>
                    <th>{L('Açıklama', 'Description')}</th>
                    <th>{L('Palet', 'Palette')}</th>
                    <th>{L('Not', 'Note')}</th>
                    <th>{L('Öncelik', 'Priority')}</th>
                    <th style={{ width: 36 }} />
                  </tr>
                </thead>
                <tbody>
                  {b.materials.map((m, i) => (
                    <tr key={`${m.name}-${i}`}>
                      <td className="mono">{m.name}</td>
                      <td>{m.description}</td>
                      <td>{m.palette}</td>
                      <td className="muted">{m.notes}</td>
                      <td>{m.priority}</td>
                      <td>
                        <button className="icon-btn" title={L('Sil', 'Delete')} onClick={() => set({ materials: b.materials.filter((_, j) => j !== i) })}>
                          ✕
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
