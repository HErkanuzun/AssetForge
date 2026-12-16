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
  { value: 'pc', label: L('PC / konsol', 'PC / console', 'PC / 主机') },
  { value: 'mobile', label: L('Mobil (Android / iOS)', 'Mobile (Android / iOS)', '移动端（Android / iOS）') }
]
const RES: { value: TextureRes; label: string }[] = [
  { value: '1k', label: '1K' },
  { value: '2k', label: '2K' },
  { value: '4k', label: '4K' },
  { value: '8k', label: '8K' }
]

const MATERIAL: { value: '' | MaterialVariant; label: string }[] = [
  { value: '', label: L('Otomatik', 'Automatic', '自动') },
  { value: 'Standard', label: L('Opak', 'Opaque', '不透明') },
  { value: 'Masked', label: L('Alfa kesmeli', 'Alpha masked', '透明度遮罩') },
  { value: 'Foliage', label: L('Bitki (rüzgâr)', 'Foliage (wind)', '植被（风动）') }
]

const COLLISION: { value: CollisionMode; label: string }[] = [
  { value: 'auto', label: L('Otomatik', 'Automatic', '自动') },
  { value: 'box', label: L('Kutu', 'Box', '方框') },
  { value: 'convex', label: L('Dışbükey', 'Convex', '凸包') },
  { value: 'complex', label: L('Karmaşık', 'Complex', '复杂') },
  { value: 'none', label: L('Yok', 'None', '无') }
]

const list = (s: string) =>
  s
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)

type BibleTab = 'identity' | 'tech' | 'voices' | 'categories' | 'palette'
const BIBLE_TABS: { id: BibleTab; label: string; icon: IconName; n: (b: Bible) => number }[] = [
  { id: 'identity', label: L('Kimlik ve atmosfer', 'Identity and mood', '定位与氛围'), icon: 'spark', n: () => 0 },
  { id: 'tech', label: L('Teknik kurallar', 'Technical rules', '技术规范'), icon: 'settings', n: () => 0 },
  { id: 'voices', label: L('Ses kadrosu', 'Voice cast', '配音阵容'), icon: 'sound', n: (b) => b.voices?.length ?? 0 },
  { id: 'categories', label: L('Kategoriler', 'Categories', '类别'), icon: 'grid', n: (b) => b.categories.length },
  { id: 'palette', label: L('Palet ve malzeme', 'Palette and materials', '调色板与材质'), icon: 'texture', n: (b) => b.palette.length + b.materials.length }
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
        title: L('Mobil için önerilen bütçe uygulansın mı?', 'Apply the suggested mobile budget?', '应用建议的移动端预算？'),
        message: (
          <div>
            <ul>
              {sug.lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
            <p className="muted">
              {L(
                'Kategori kurallarındaki bütçeler değişmez; onları ayrıca gözden geçirin.',
                'Budgets in category rules do not change; review them separately.',
                '类别规则中的预算不会改变，请另行检查。'
              )}
            </p>
          </div>
        ),
        ok: L('Uygula', 'Apply', '应用'),
        cancel: L('Yalnızca platformu değiştir', 'Only change the platform', '只更改平台')
      }))
    update((p) => ({ ...p, bible: { ...p.bible, technical: { ...p.bible.technical, platform, ...(apply ? sug.patch : {}) } } }))
  }
  /** Klasik → düzenli: önce önizleme, onaydan sonra Unreal'da taşıma, ardından düzen ayarı */
  const tidy = async () => {
    try {
      const pre = await window.forge.ueTidy(false)
      if (!pre.moves.length) {
        const ok = await confirmDialog({
          title: L('Taşınacak asset yok', 'Nothing to move', '没有可移动的资产'),
          message: L(
            `Unreal'da klasik düzende AssetForge asset'i bulunmadı${pre.clashes.length ? ` (${pre.clashes.length} asset hedefte aynı adla zaten var)` : ''}. Yeni aktarılanlar için düzenli düzene geçilsin mi?`,
            `No AssetForge assets were found in the classic layout in Unreal${pre.clashes.length ? ` (${pre.clashes.length} already exist at the destination)` : ''}. Switch to the organized layout for new imports?`,
            `在 Unreal 的经典布局中未找到造物工坊资产${pre.clashes.length ? `（目标位置已有 ${pre.clashes.length} 个同名资产）` : ''}。是否为新导入切换到整理布局？`
          ),
          ok: L('Düzenli düzene geç', 'Switch to organized', '切换到整理布局')
        })
        if (ok) setLayout('organized')
        return
      }
      const sample = pre.moves.slice(0, 6)
      const ok = await confirmDialog({
        title: L(`${pre.moves.length} asset düzenli düzene taşınacak`, `${pre.moves.length} assets will move to the organized layout`, `${pre.moves.length} 个资产会移至整理布局`),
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
              {pre.moves.length > sample.length && (
                <li className="muted">
                  {L(`…ve ${pre.moves.length - sample.length} asset daha`, `…and ${pre.moves.length - sample.length} more`, `…以及另外 ${pre.moves.length - sample.length} 个`)}
                </li>
              )}
            </ul>
            {pre.clashes.length > 0 && (
              <p className="muted">
                {L(
                  `${pre.clashes.length} asset hedefte aynı adla olduğu için yerinde kalır.`,
                  `${pre.clashes.length} stay in place because the destination already has an asset with that name.`,
                  `${pre.clashes.length} 个资产会留在原地，因为目标位置已有同名资产。`
                )}
              </p>
            )}
            <p>
              {L(
                'Unreal’ın kendi taşıma işlemi kullanılır: bu asset’leri kullanan haritalar ve Blueprint’ler yeni yola bağlanıp kaydedilir. Önce Unreal’da her şeyi kaydedin; kaynak kontrolü kullanıyorsanız değişiklikler orada görünür.',
                'Unreal’s own move is used: maps and Blueprints that use these assets are relinked to the new paths and saved. Save everything in Unreal first; if you use source control, the changes show up there.',
                '使用 Unreal 自带的移动操作：引用这些资产的地图和蓝图会重新链接到新路径并保存。请先在 Unreal 中保存所有内容；如果使用版本控制，更改会出现在版本控制中。'
              )}
            </p>
          </div>
        ),
        ok: L('Taşı', 'Move', '移动')
      })
      if (!ok) return
      const r = await window.forge.ueTidy(true)
      setLayout('organized')
      if (r.errors.length)
        toast(
          L(
            `${r.moved} asset taşındı, ${r.errors.length} sorun: ${r.errors[0]}`,
            `${r.moved} assets moved, ${r.errors.length} problems: ${r.errors[0]}`,
            `${r.moved} 个资产已移动，${r.errors.length} 个问题：${r.errors[0]}`
          ),
          'error'
        )
      else toast(L(`${r.moved} asset düzenli düzene taşındı`, `${r.moved} assets moved to the organized layout`, `${r.moved} 个资产已移至整理布局`), 'ok')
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
        toast(
          L(
            'Unreal’da bu projenin asset’i bulunamadı (AssetForge kök klasörüne bakıldı)',
            'No assets of this project were found in Unreal (looked in the AssetForge root folder)',
            '在 Unreal 中未找到此项目的资产（已查看 AssetForge 根文件夹）'
          ),
          'error'
        )
      else
        toast(
          L(
            `${r.matched} asset ${n} koleksiyonda; ${r.added} yeni eklendi`,
            `${r.matched} assets in ${n} collections; ${r.added} newly added`,
            `${r.matched} 个资产位于 ${n} 个集合中；新增 ${r.added} 个`
          ),
          'ok'
        )
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }
  /** AssetForge.* metaverisini Unreal'da Asset Registry etiketi yapar: Content Browser'da AssetForge.Id=… ile aranır */
  const makeSearchable = async () => {
    try {
      if (!searchOn(b)) {
        const ok = await confirmDialog({
          title: L('AssetForge asset’leri Unreal’da aranabilir olsun mu?', 'Make AssetForge assets searchable in Unreal?', '要让造物工坊资产在 Unreal 中可搜索吗？'),
          message: (
            <div>
              <p>
                {L(
                  'Content Browser’ın arama kutusunda asset’in AssetForge kimliğiyle, türüyle ya da kitiyle aranır:',
                  'In the Content Browser’s search box you can then search by AssetForge id, kind or kit:',
                  '在 Content Browser 的搜索框中，可以按造物工坊的 ID、类型或套件搜索：'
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
                  <code>AssetForge.Parent=P01</code> <span className="muted">{L('(kitin üyeleri)', '(the kit’s members)', '（套件成员）')}</span>
                </li>
              </ul>
              <p className="muted">
                {L(
                  'Açık Unreal projesinde Proje Ayarları → Asset Manager → Metadata Tags For Asset Registry’ye AssetForge’un 6 etiketi eklenir ve Config/DefaultGame.ini’ye yazılır (kaynak denetimi kullanıyorsanız orada görünür). Daha önce aktarılmış asset’ler etiketleri okunsun diye yeniden kaydedilir; hiçbiri taşınmaz ya da değişmez.',
                  'In the open Unreal project, AssetForge’s 6 tags are added to Project Settings → Asset Manager → Metadata Tags For Asset Registry and written to Config/DefaultGame.ini (it shows up in source control if you use it). Assets imported earlier are saved again so their tags are read; none are moved or changed.',
                  '在打开的 Unreal 项目中，造物工坊的 6 个标签会添加到 Project Settings → Asset Manager → Metadata Tags For Asset Registry，并写入 Config/DefaultGame.ini（如使用版本控制，可在其中查看）。此前导入的资产会重新保存，以便读取这些标签；不会移动或修改任何资产。'
                )}
              </p>
            </div>
          ),
          ok: L('Aranabilir yap', 'Make searchable', '设为可搜索')
        })
        if (!ok) return
      }
      const r = await window.forge.ueSearchable()
      setTech({ ueSearchTags: true })
      toast(
        L(
          `Unreal’da aranabilir: ${r.tagged + r.resaved} asset etiketli${r.resaved ? ` (${r.resaved} yeniden kaydedildi)` : ''}${r.written.length ? '; DefaultGame.ini güncellendi' : ''}`,
          `Searchable in Unreal: ${r.tagged + r.resaved} assets tagged${r.resaved ? ` (${r.resaved} saved again)` : ''}${r.written.length ? '; DefaultGame.ini updated' : ''}`,
          `Unreal 中已可搜索：${r.tagged + r.resaved} 个资产已添加标签${r.resaved ? `（重新保存了 ${r.resaved} 个）` : ''}${r.written.length ? '；已更新 DefaultGame.ini' : ''}`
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
    toast(
      L(`Yapay zekâ ${pdfs.length} belgeyi okuyor… (1-3 dk sürebilir)`, `The AI is reading ${pdfs.length} documents… (may take 1-3 min)`, `AI 正在阅读 ${pdfs.length} 个文件…（可能需要 1–3 分钟）`)
    )
    try {
      const { data, usd } = await window.forge.extractBible(pdfs, b, usedCategories.join(', '))
      set({ ...data, technical: { ...b.technical, ...data.technical } })
      const cost = usd > 0 ? ` ($${usd.toFixed(3)})` : ''
      toast(L(`Proje Kitabı güncellendi${cost}`, `Project Bible updated${cost}`, `项目设定集已更新${cost}`), 'ok')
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
        title={L('Proje Kitabı', 'Project Bible', '项目设定集')}
        lead={L(
          'Üretimin kimliği: atmosfer, teknik kurallar, sesler, kategoriler ve palet',
          'The identity of every generation: mood, technical rules, voices, categories and palette',
          '每次生成的身份设定：氛围、技术规范、声音、类别与调色板'
        )}
        info={L(
          'Prompt motoru ve kalite kontrol her üretimde bu bilgileri kullanır. Ne kadar net olursa çıktı o kadar tutarlı olur.',
          'The prompt engine and quality check use this in every generation. The clearer it is, the more consistent the output.',
          '提示词引擎和质量检查在每次生成时都会使用这些信息。设定越清晰，输出越一致。'
        )}
      >
        {!isCloudMode() && (
          <AsyncButton className="primary" onClick={extract} title={L("Evren el kitabı / GDD PDF'lerini seç", 'Choose world handbook / GDD PDFs', '选择世界手册 / GDD PDF')}>
            📄 {L("PDF'lerden doldur", 'Fill from PDFs', '从 PDF 填充')}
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
              title={L('Kimlik', 'Identity', '身份')}
              desc={L('Projenin adı, türü, geçtiği yer ve havası', 'The project’s name, genre, setting and mood', '项目名称、类型、背景设定与氛围')}
              progress={filled([b.projectName, b.genre, b.setting, b.realism, b.moodKeywords])}
              preview={[b.projectName, b.genre, b.moodKeywords.join(', ')].filter(Boolean).join(' · ')}
              actions={<AiFillButton spec={() => bibleIdentitySpec(b)} onApply={(r) => r.values && set(applyBibleIdentity(r.values))} />}
            >
              <div className="grid2 loose">
                <Field label={L('Proje adı', 'Project name', '项目名称')}>
                  <TextInput value={b.projectName} onChange={(v) => set({ projectName: v })} placeholder={project?.name} />
                </Field>
                <Field label={L('Tür', 'Genre', '类型')}>
                  <TextInput value={b.genre} onChange={(v) => set({ genre: v })} placeholder={L('Coop TPS hayatta kalma', 'Coop TPS survival', '合作 TPS 生存')} />
                </Field>
                <Field label={L('Mekân / dönem', 'Setting / era', '背景设定 / 时代')} wide>
                  <TextArea
                    rows={2}
                    value={b.setting}
                    onChange={(v) => set({ setting: v })}
                    placeholder={L(
                      'ör. Kuruyan bir denizin dibinde kurulmuş kasabalar, buhar çağı sonrası',
                      'e.g. Towns built on the bed of a dried-up sea, after the age of steam',
                      '例如：建在干涸海床上的城镇，蒸汽时代之后'
                    )}
                  />
                </Field>
                <Field label={L('Gerçekçilik seviyesi', 'Realism level', '写实程度')}>
                  <TextInput value={b.realism} onChange={(v) => set({ realism: v })} />
                </Field>
                <Field label={L('Atmosfer kelimeleri', 'Mood words', '氛围词')} help={L('Virgülle ayırın', 'Separate with commas', '用逗号分隔')}>
                  <TextInput value={b.moodKeywords.join(', ')} onChange={(v) => set({ moodKeywords: list(v) })} />
                </Field>
              </div>
            </Fold>
            <Fold
              id="bible.direction"
              icon="image"
              title={L('Sanat ve ses yönü', 'Art and audio direction', '美术与音频方向')}
              desc={L('Üretilen her görsel ve sesin uyacağı tarif', 'The brief every generated image and sound follows', '生成的每张图像和每段声音都遵循这份简报')}
              progress={filled([b.artDirection, b.audioDirection])}
              preview={b.artDirection || b.audioDirection}
            >
              <div className="grid2 loose">
                <Field
                  label={L('Sanat yönü (İngilizce önerilir)', 'Art direction (English recommended)', '美术方向（建议使用英语）')}
                  help={L(
                    'Şekil dili, yapım mantığı, yıpranma, ışık atmosferi, referanslar',
                    'Shape language, construction logic, wear, lighting mood, references',
                    '造型语言、结构逻辑、磨损、光照氛围、参考图'
                  )}
                >
                  <TextArea rows={4} value={b.artDirection} onChange={(v) => set({ artDirection: v })} />
                </Field>
                <Field
                  label={L('Ses yönü', 'Audio direction', '音频方向')}
                  help={L('Enstrümanlar, doku, mekân yankısı, referanslar', 'Instruments, texture, room sound, references', '乐器、质感、空间环境声、参考音频')}
                >
                  <TextArea rows={4} value={b.audioDirection} onChange={(v) => set({ audioDirection: v })} />
                </Field>
              </div>
            </Fold>
            <Fold
              id="bible.lore"
              icon="book"
              title={L('Lore ve yasaklar', 'Lore and forbidden', '世界观与禁忌')}
              desc={L(
                'Görünüşü ve sesi etkileyen hikâye, asla görünmemesi gerekenler',
                'Story that shapes the look and sound, and what must never appear',
                '塑造外观和声音的故事，以及绝不能出现的内容'
              )}
              progress={filled([b.loreSummary, b.forbidden])}
              preview={b.loreSummary || b.forbidden.join(', ')}
            >
              <div className="grid2 loose">
                <Field label={L('Lore özeti (görsel/işitsel tasarımı etkileyen)', 'Lore summary (what shapes the look and sound)', '世界观摘要（塑造外观和声音的设定）')} wide>
                  <TextArea rows={3} value={b.loreSummary} onChange={(v) => set({ loreSummary: v })} />
                </Field>
                <Field
                  label={L('Yasaklar', 'Forbidden', '禁止内容')}
                  help={L('Asla görünmemesi gerekenler, virgülle', 'Things that must never appear, comma separated', '绝不能出现的内容，用逗号分隔')}
                  wide
                >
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
              title={L('Üretim kuralları', 'Production rules', '生成规则')}
              desc={L('Üçgen bütçesi, doku, materyal ve Unreal klasörü', 'Triangle budget, textures, material and Unreal folder', '三角面预算、纹理、材质与 Unreal 文件夹')}
              actions={<AiFillButton spec={() => bibleTechSpec(b)} onApply={(r) => r.values && setTech(applyBibleTech(r.values, b.technical))} />}
              preview={`${isMobile(b) ? L('Mobil', 'Mobile', '移动端') + ' · ' : ''}${b.technical.defaultTriBudget.toLocaleString(locale())} tri · ${b.technical.textureRes.toUpperCase()} · ${b.technical.ueContentRoot}`}
            >
              <div className="grid3">
                <Field
                  label={L('Hedef platform', 'Target platform', '目标平台')}
                  help={L(
                    `Mobil (Android / iOS): Unreal'a aktarırken Nanite kapanır ve yerine LOD'lar kurulur (mobil işleyici Nanite çizmez), dokular Unreal'da en çok ${MOBILE.maxTextureSize} px olur, menü ve HUD ekranları güvenli alana (çentik, yuvarlak köşe) yerleşir ve parmakla basılacak boyutta kurulur; müzik çalınınca yüklenir, arayüz sesleri bellekte durur. Mağaza görsellerinde Google Play ve App Store seçilir.`,
                    `Mobile (Android / iOS): on Unreal import Nanite is turned off and LODs are built instead (the mobile renderer does not draw Nanite), textures are at most ${MOBILE.maxTextureSize} px in Unreal, menu and HUD screens sit inside the safe zone (notch, rounded corners) at finger size, music loads when it plays and UI sounds stay in memory. Store art offers Google Play and App Store.`,
                    `移动端（Android / iOS）：导入 Unreal 时会关闭 Nanite 并改用 LOD（移动端渲染器不绘制 Nanite），纹理在 Unreal 中最大为 ${MOBILE.maxTextureSize} px；菜单和 HUD 界面放在安全区域（刘海、圆角）内，尺寸适合手指点按；音乐在播放时加载，界面音效常驻内存。商店素材提供 Google Play 与 App Store 选项。`
                  )}
                >
                  <Select value={platformOf(b)} onChange={(v) => void choosePlatform(v as Platform)} options={PLATFORMS} />
                </Field>
                <Field label={L('Varsayılan üçgen bütçesi', 'Default triangle budget', '默认三角面预算')}>
                  <NumberInput value={b.technical.defaultTriBudget} onChange={(v) => setTech({ defaultTriBudget: v })} />
                </Field>
                <Field label={L('Doku çözünürlüğü', 'Texture resolution', '纹理分辨率')}>
                  <Select value={b.technical.textureRes} onChange={(v) => setTech({ textureRes: v as TextureRes })} options={RES} />
                </Field>
                <Field label="PBR">
                  <Toggle value={b.technical.pbr} onChange={(v) => setTech({ pbr: v })} />
                </Field>
                <Field label={L('UE içerik kökü', 'UE content root', 'UE 内容根目录')}>
                  <TextInput value={b.technical.ueContentRoot} onChange={(v) => setTech({ ueContentRoot: v })} />
                </Field>
                <Field
                  label={L('Unreal klasör düzeni', 'Unreal folder layout', 'Unreal 文件夹布局')}
                  help={L(
                    'Düzenli: her asset kendi klasöründe, türüne ve kategorisine göre (ör. Vehicles/Arac/V01_PasliKamyonet/); kitteki sesler, efektler ve animasyonlar ana asset’in Audio / VFX / Animations alt klasörüne. Klasik: <kök>/<kategori>/. Seçimi değiştirmek Unreal’daki eski asset’leri taşımaz; yeni aktarılanlar yeni düzene gider. Eski asset’leri taşımak için “Unreal’da düzenle…”.',
                    'Organized: every asset in its own folder, by kind and category (e.g. Vehicles/Arac/V01_RustyPickup/); the kit’s sounds, effects and animations go into the main asset’s Audio / VFX / Animations subfolders. Classic: <root>/<category>/. Changing the choice does not move assets already in Unreal; new imports use the new layout. To move existing assets, use “Tidy up in Unreal…”.',
                    '整理布局：每个资产都放在自己的文件夹中，按类型和类别划分（例如 Vehicles/Arac/V01_RustyPickup/）；套件中的声音、特效和动画放入主资产的 Audio / VFX / Animations 子文件夹。经典布局：<root>/<category>/。更改布局不会移动 Unreal 中已有的资产；新导入的资产会使用新布局。要移动已有资产，请使用“在 Unreal 中整理…”。'
                  )}
                >
                  <div className="row-inline">
                    <Select
                      value={b.technical.ueLayout === 'organized' ? 'organized' : 'classic'}
                      onChange={(v) => setTech({ ueLayout: v as 'organized' | 'classic' })}
                      options={[
                        { value: 'organized', label: L('Düzenli (asset başına klasör)', 'Organized (folder per asset)', '整理（每个资产一个文件夹）') },
                        { value: 'classic', label: L('Klasik (kategori klasörü)', 'Classic (category folder)', '经典（每个类别一个文件夹）') }
                      ]}
                    />
                    {canUe && b.technical.ueLayout !== 'organized' && (
                      <AsyncButton
                        onClick={tidy}
                        title={L(
                          'Unreal’daki AssetForge asset’lerini her asset’in kendi klasörüne taşır (önce önizleme gösterir)',
                          'Moves the AssetForge assets in Unreal into a folder per asset (shows a preview first)',
                          '将 Unreal 中的造物工坊资产移到各自的文件夹（先显示预览）'
                        )}
                      >
                        <Icon name="folder" size={14} /> {L('Unreal’da düzenle…', 'Tidy up in Unreal…', '在 Unreal 中整理…')}
                      </AsyncButton>
                    )}
                  </div>
                </Field>
                <Field
                  label={L('Unreal koleksiyonları', 'Unreal collections', 'Unreal 集合')}
                  help={L(
                    'Açık: içe aktarılan her asset, Content Browser’ın Collections panelinde AssetForge → proje → tür (…_Props, …_Characters, …_Audio_SFX) koleksiyonuna da eklenir; bir projenin bütün sesleri ya da karakterleri klasör aramadan listelenir. Koleksiyonlar bu bilgisayarda tutulur, projeye dosya eklemez. Daha önce aktarılanlar için “Koleksiyonları güncelle”.',
                    'On: every imported asset is also added to the AssetForge → project → kind (…_Props, …_Characters, …_Audio_SFX) collection in the Content Browser’s Collections panel, so all of a project’s sounds or characters are listed without searching folders. Collections are kept on this computer and add no files to the project. For assets imported earlier, use “Update collections”.',
                    '开启：每个导入的资产还会添加到 Content Browser 的 Collections 面板中的 AssetForge → 项目 → 类型（…_Props、…_Characters、…_Audio_SFX）集合，这样无需搜索文件夹就能列出项目的全部声音或角色。集合保存在本机，不会向项目添加文件。此前导入的资产，请使用“更新集合”。'
                  )}
                >
                  <div className="row-inline">
                    <Select
                      value={b.technical.ueCollections === false ? 'off' : 'on'}
                      onChange={(v) => setTech({ ueCollections: v === 'on' })}
                      options={[
                        { value: 'on', label: L('Açık', 'On', '开启') },
                        { value: 'off', label: L('Kapalı', 'Off', '关闭') }
                      ]}
                    />
                    {canUe && b.technical.ueCollections !== false && (
                      <AsyncButton
                        onClick={syncCollections}
                        title={L(
                          'Unreal’a daha önce aktarılmış asset’leri koleksiyonlarına ekler (hiçbir asset taşınmaz)',
                          'Adds assets imported earlier to their collections (no asset is moved)',
                          '将此前导入的资产添加到对应集合（不会移动任何资产）'
                        )}
                      >
                        <Icon name="grid" size={14} /> {L('Koleksiyonları güncelle', 'Update collections', '更新集合')}
                      </AsyncButton>
                    )}
                  </div>
                </Field>
                <Field
                  label={L('Unreal’da arama', 'Search in Unreal', '在 Unreal 中搜索')}
                  help={L(
                    'Unreal’a aktarılan her asset’te AssetForge kimliği metaveri olarak durur. “Aranabilir yap” bunu Unreal projesinde aranabilir etiket yapar: Content Browser’ın arama kutusuna AssetForge.Id=P01, AssetForge.Kind=sfx ya da AssetForge.Parent=P01 (kitin üyeleri) yazılır. Kütüphane’de her asset’in arama satırı kopyalanabilir.',
                    'Every asset imported into Unreal carries its AssetForge identity as metadata. “Make searchable” turns it into searchable tags in the Unreal project: type AssetForge.Id=P01, AssetForge.Kind=sfx or AssetForge.Parent=P01 (the kit’s members) into the Content Browser’s search box. The Library can copy each asset’s search line.',
                    '导入 Unreal 的每个资产都会以元数据形式携带造物工坊的标识信息。“设为可搜索”会把它变成 Unreal 项目中的可搜索标签：在 Content Browser 的搜索框中输入 AssetForge.Id=P01、AssetForge.Kind=sfx 或 AssetForge.Parent=P01（套件成员）。资产库可复制每个资产的搜索行。'
                  )}
                >
                  <div className="row-inline">
                    <span>
                      <span className={searchOn(b) ? 'pill s-done' : 'pill'}>{searchOn(b) ? L('Açık', 'On', '开启') : L('Kapalı', 'Off', '关闭')}</span>
                    </span>
                    {canUe && (
                      <AsyncButton
                        onClick={makeSearchable}
                        title={L(
                          'Açık Unreal projesinde AssetForge etiketlerini aranabilir yapar; daha önce aktarılanları yeniden kaydeder',
                          'Makes the AssetForge tags searchable in the open Unreal project; saves assets imported earlier again',
                          '让造物工坊标签在打开的 Unreal 项目中可搜索，并重新保存此前导入的资产'
                        )}
                      >
                        <Icon name="search" size={14} /> {searchOn(b) ? L('Etiketleri güncelle', 'Update tags', '更新标签') : L('Aranabilir yap…', 'Make searchable…', '设为可搜索…')}
                      </AsyncButton>
                    )}
                  </div>
                </Field>
                <Field
                  label={L('Master materyal', 'Master material', '主材质')}
                  help={L(
                    'Boş = AssetForge kendi M_AF_Standard materyalini kurar ve her model için MI_ oluşturur. Kendi materyalinde doku parametre adları rol adlarıyla aynı olmalı (BaseColor, Normal, Roughness, Metallic, AO, ORM, Emissive). “none” = FBX materyali kalsın',
                    'Empty = AssetForge builds its own M_AF_Standard material and makes an MI_ per model. In your own material, texture parameter names must match the role names (BaseColor, Normal, Roughness, Metallic, AO, ORM, Emissive). “none” = keep the FBX material',
                    '留空 = 造物工坊会创建自己的 M_AF_Standard 材质，并为每个模型生成一个 MI_。使用你自己的材质时，纹理参数名称必须与对应的用途名称一致（BaseColor、Normal、Roughness、Metallic、AO、ORM、Emissive）。“none” = 保留 FBX 材质。'
                  )}
                >
                  <TextInput
                    value={b.technical.masterMaterial}
                    onChange={(v) => setTech({ masterMaterial: v })}
                    placeholder={L('Boş = M_AF_Standard', 'Empty = M_AF_Standard', '留空 = M_AF_Standard')}
                  />
                </Field>
                <Field
                  label={L('Hedef texel yoğunluğu (px/m)', 'Target texel density (px/m)', '目标纹素密度（px/m）')}
                  help={L(
                    'Kalite kontrol bunun yarısının altını uyarır. 0 = kontrol yok. Üçüncü şahıs oyunlar için 512 iyi bir başlangıç',
                    'Quality check warns below half of this. 0 = no check. 512 is a good start for third-person games',
                    '低于此值一半时，质量检查会发出警告。0 = 不检查。第三人称游戏可从 512 起步'
                  )}
                >
                  <NumberInput value={b.technical.texelDensity ?? 0} onChange={(v) => setTech({ texelDensity: v })} />
                </Field>
              </div>
            </Fold>
            <Fold
              id="bible.naming"
              icon="list"
              title={L('Adlandırma önekleri', 'Naming prefixes', '命名前缀')}
              desc={L('Unreal’a giden dosya adlarının başı', 'The start of every file name sent to Unreal', '发送到 Unreal 的文件名前缀')}
              defaultOpen={false}
              preview={Object.values(b.technical.naming).join(' · ')}
            >
              <div className="grid5">
                {(Object.keys(b.technical.naming) as (keyof Bible['technical']['naming'])[]).map((k) => (
                  <Field
                    key={k}
                    label={`${L('Önek', 'Prefix', '前缀')}: ${{ staticMesh: 'Static mesh', skeletalMesh: 'Skeletal mesh', texture: L('Doku', 'Texture', '纹理'), materialInstance: L('Materyal inst.', 'Material inst.', '材质实例'), sound: L('Ses', 'Sound', '声音') }[k]}`}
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
              title={L('Ses kadrosu', 'Voice cast', '配音阵容')}
              sub={L('Her karakter hep aynı sesle konuşur.', 'Each character always speaks with the same voice.', '每个角色始终使用同一个声音。')}
              info={
                <>
                  {L(
                    'Her karakter hep aynı sesle konuşur. Asset listesinde “Karakter” (ya da Konuşan / Speaker) sütunu ya da kit üyesinin ana karakteri eşleşir. OpenAI uyumlu için ses adı (alloy, nova, af_bella…), ElevenLabs için voice ID.',
                    'Each character always speaks with the same voice. The “Karakter” (or Konuşan / Speaker) column in the asset list, or the kit member’s main character, is matched. For OpenAI-compatible, use a voice name (alloy, nova, af_bella…); for ElevenLabs, a voice ID.',
                    '每个角色始终使用同一个声音。系统会按资产列表中的“Karakter”（或 Konuşan / Speaker）列或套件成员的主要角色来匹配。OpenAI 兼容服务使用语音名称（alloy、nova、af_bella…）；ElevenLabs 使用 voice ID。'
                  )}
                </>
              }
            >
              <button className="btn" onClick={() => setVoices([...voices, { character: '', provider: 'elevenlabs', voice: '' }])}>
                {L('+ Karakter sesi', '+ Character voice', '+ 角色语音')}
              </button>
            </CardHead>
            {voices.length > 0 && (
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: 180 }}>{L('Karakter', 'Character', '角色')}</th>
                    <th style={{ width: 150 }}>{L('Sağlayıcı', 'Provider', '服务商')}</th>
                    <th style={{ width: 200 }}>{L('Ses', 'Voice', '语音')}</th>
                    <th style={{ width: 160 }}>{L('Model', 'Model', '模型')}</th>
                    <th>{L('Söyleyiş talimatı', 'Delivery instructions', '语气说明')}</th>
                    <th style={{ width: 36 }} />
                  </tr>
                </thead>
                <tbody>
                  {voices.map((v, i) => (
                    <tr key={i}>
                      <td>
                        <TextInput value={v.character} onChange={(x) => setVoice(i, { character: x })} placeholder={L('ör. Kaptan Arda', 'e.g. Captain Arda', '例如：阿尔达上尉')} />
                      </td>
                      <td>
                        <Select
                          value={v.provider}
                          onChange={(x) => setVoice(i, { provider: x as VoiceCast['provider'] })}
                          options={[
                            { value: 'elevenlabs', label: 'ElevenLabs' },
                            { value: 'openai', label: L('OpenAI uyumlu', 'OpenAI-compatible', 'OpenAI 兼容') }
                          ]}
                        />
                      </td>
                      <td>
                        <TextInput value={v.voice} onChange={(x) => setVoice(i, { voice: x })} placeholder={v.provider === 'elevenlabs' ? 'voice ID' : 'alloy'} />
                      </td>
                      <td>
                        <TextInput value={v.model ?? ''} onChange={(x) => setVoice(i, { model: x })} placeholder={L('varsayılan', 'default', '默认')} />
                      </td>
                      <td>
                        <TextInput
                          value={v.instructions ?? ''}
                          onChange={(x) => setVoice(i, { instructions: x })}
                          placeholder={L('ör. yorgun, kısık sesli yaşlı asker', 'e.g. tired old soldier with a hoarse voice', '例如：疲惫沙哑的老兵')}
                        />
                      </td>
                      <td>
                        <button
                          className="icon-btn"
                          title={L('Satırı sil', 'Delete the row', '删除行')}
                          aria-label={L('Satırı sil', 'Delete the row', '删除行')}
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
              <h2>{L('Kategori kuralları', 'Category rules', '类别规则')}</h2>
              <div className="row">
                <button className="btn" onClick={addMissingCategories} disabled={!usedCategories.length}>
                  {L('+ Asset listesindeki kategorileri ekle', '+ Add categories from the asset list', '+ 从资产列表添加类别')}
                </button>
                <AiFillButton
                  label={L('Yapay zekâ ile kural yaz', 'Write rules with AI', '用 AI 编写规则')}
                  spec={() => categoriesSpec(b, usedCategories)}
                  onApply={(r) => r.items && set({ categories: [...b.categories, ...r.items.map((x) => toCategory(x, b.technical.textureRes))] })}
                />
              </div>
            </div>
            {b.categories.length === 0 ? (
              <p className="muted">
                {L(
                  "Henüz kategori yok. Asset listesini içe aktarıp yukarıdaki butona basın ya da PDF'lerden doldurun.",
                  'No categories yet. Import the asset list and press the button above, or fill them from PDFs.',
                  '还没有类别。导入资产列表后点击上方按钮，或从 PDF 填充。'
                )}
              </p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: 80 }}>{L('Kod', 'Code', '代码')}</th>
                    <th style={{ width: 180 }}>{L('Ad', 'Name', '名称')}</th>
                    <th>{L('Stil notları (İngilizce önerilir)', 'Style notes (English recommended)', '风格备注（建议使用英语）')}</th>
                    <th style={{ width: 110 }}>{L('Üçgen', 'Tris', '三角面')}</th>
                    <th style={{ width: 80 }}>{L('Doku', 'Texture', '纹理')}</th>
                    <th style={{ width: 150 }}>{L('Çarpışma', 'Collision', '碰撞')}</th>
                    <th style={{ width: 70 }}>Nanite</th>
                    <th style={{ width: 120 }}>{L('LOD oranları', 'LOD ratios', 'LOD 比例')}</th>
                    <th
                      style={{ width: 130 }}
                      title={L(
                        'AssetForge master materyali. Otomatik: Bitki kategorisi rüzgârlı bitki materyali, diğerleri opak',
                        'AssetForge master material. Automatic: the Plants category gets the wind foliage material, others opaque',
                        '造物工坊主材质。自动：植被类别使用风动植被材质，其他类别为不透明'
                      )}
                    >
                      {L('Materyal', 'Material', '材质')}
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
                          title={L('Satırı sil', 'Delete the row', '删除行')}
                          aria-label={L('Satırı sil', 'Delete the row', '删除行')}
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
                {L('Palet', 'Palette', '调色板')} ({b.palette.length})
              </h2>
              <AiFillButton
                label={L('Yapay zekâ ile palet öner', 'Suggest a palette with AI', '用 AI 推荐调色板')}
                spec={() => paletteSpec(b)}
                onApply={(r) => r.items && set({ palette: [...b.palette, ...r.items.map(toPalette)] })}
              />
            </div>
            {b.palette.length === 0 ? (
              <p className="muted">
                {L(
                  'Asset listesi Excel\'inde "Palet" sayfası varsa içe aktarırken otomatik dolar.',
                  'Filled automatically on import if the asset list Excel has a "Palet" sheet.',
                  '如果资产列表 Excel 中有“Palet”工作表，导入时会自动填充。'
                )}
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
                    <button className="icon-btn swatch-x" title={L('Sil', 'Delete', '删除')} onClick={() => set({ palette: b.palette.filter((_, j) => j !== i) })}>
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
                {L('Malzeme kütüphanesi', 'Material library', '材质库')} ({b.materials.length})
              </h2>
              <AiFillButton
                label={L('Yapay zekâ ile malzeme öner', 'Suggest materials with AI', '用 AI 推荐材质')}
                spec={() => materialsSpec(b)}
                onApply={(r) => r.items && set({ materials: [...b.materials, ...r.items.map(toMaterial)] })}
              />
            </div>
            {b.materials.length === 0 ? (
              <p className="muted">
                {L('Excel\'deki "Malzemeler" sayfasından otomatik dolar.', 'Filled automatically from the "Malzemeler" sheet in Excel.', '从 Excel 的“Malzemeler”工作表自动填充。')}
              </p>
            ) : (
              <table className="table compact">
                <thead>
                  <tr>
                    <th>{L('Materyal', 'Material', '材质')}</th>
                    <th>{L('Açıklama', 'Description', '描述')}</th>
                    <th>{L('Palet', 'Palette', '调色板')}</th>
                    <th>{L('Not', 'Note', '备注')}</th>
                    <th>{L('Öncelik', 'Priority', '优先级')}</th>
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
                        <button className="icon-btn" title={L('Sil', 'Delete', '删除')} onClick={() => set({ materials: b.materials.filter((_, j) => j !== i) })}>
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
