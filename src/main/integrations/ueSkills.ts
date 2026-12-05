// SPDX-License-Identifier: AGPL-3.0-only
// Unreal'daki yapay zekâya (Unreal MCP'ye bağlanan herhangi bir ajan) projeyi öğretir:
// oyunun tasarımı ve AssetForge'un asset kuralları Unreal Agent Skill (UAsset) olarak yazılır.
import { designMarkdown } from '../../shared/design'
import type { Project } from '../../shared/types'
import { ueFindToolset, ueTool } from './ue'
import { aiLang, L } from '../../shared/i18n'
import { isMobile, MOBILE } from '../../shared/platform'
import { layoutOf } from '../../shared/ueLayout'
import { COLLECTION_ROOT, collectionsOn, projectCollection } from '../../shared/ueCollections'
import { searchOn } from '../../shared/ueSearch'

export interface SkillSpec {
  assetName: string
  description: string
  instructions: string
}

const MAX = 14000

function clip(s: string, n = MAX): string {
  return s.length > n ? `${s.slice(0, n)}\n\n${L('(… kısaltıldı; tamamı AssetForge’daki get_game_design aracında)', '(… shortened; the full text is in AssetForge’s get_game_design tool)')}` : s
}

/** Asset adı: PascalCase, yalnızca harf/rakam */
export function skillName(...parts: string[]): string {
  const tr: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'C', Ğ: 'G', İ: 'I', Ö: 'O', Ş: 'S', Ü: 'U' }
  return parts
    .join(' ')
    .replace(/[çğıöşüÇĞİÖŞÜ]/g, (c) => tr[c])
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join('')
}

/** Projeden Unreal skill'lerini üretir */
export function buildSkills(p: Project): SkillSpec[] {
  const game = p.bible.projectName || p.name
  const t = p.bible.technical
  const root = t.ueContentRoot.replace(/\/$/, '')
  const n = t.naming
  const out: SkillSpec[] = []

  if (p.design) {
    out.push({
      assetName: skillName('AF', game, 'Game Design'),
      description: L(
        `${game} oyununun tasarımı (tasarım sütunları, oyun ve hikâye döngüleri, karakterler, arayüz ekranları). Oyuna mekanik, seviye, görev, UI ya da içerik eklerken ve bir özelliğin oyuna uyup uymadığına karar verirken kullan.`,
        `The design of ${game} (design pillars, gameplay and story loops, characters, UI screens). Use it when adding mechanics, levels, quests, UI or content to the game and when deciding whether a feature fits.`
      ),
      instructions: clip(
        [
          L('Bu oyunun tasarım dokümanı aşağıda. Kurallar:', 'The design document of this game is below. Rules:'),
          L(
            '- Eklediğin her şey tasarım sütunlarından en az birine hizmet etmeli; çelişiyorsa kullanıcıya söyle.',
            '- Everything you add must serve at least one design pillar; if it conflicts, tell the user.'
          ),
          L(
            '- Oyun döngülerindeki adımlar (eylem → zorluk → ödül → ilerleme) oyunda karşılığı olan sistemlerdir; bir adımı kuruyorsan bağlı olduğu döngüyü bozma.',
            '- The steps of the gameplay loops (action → challenge → reward → progression) are systems in the game; when you build a step, do not break the loop it belongs to.'
          ),
          L(
            '- UI kurarken ekran adlarını, öğeleri ve veri bağlantılarını buradaki listeden al; ekranlar arası geçişler buradaki akışa uysun.',
            '- When building UI, take screen names, elements and data bindings from the list here; transitions between screens follow the flow here.'
          ),
          L(
            `- Hikâye olayları ve karakter adları buradakiyle tutarlı olsun. Kullanıcı ${aiLang()} konuşur (yanıtları bu dilde ver).`,
            `- Story events and character names stay consistent with this. The user speaks ${aiLang()} (reply in that language).`
          ),
          '',
          designMarkdown(p)
        ].join('\n')
      )
    })
  }

  out.push({
    assetName: skillName('AF', game, 'Asset Rules'),
    description: L(
      `${game} için AssetForge’un ürettiği asset’lerin klasör, adlandırma ve kurulum kuralları; oyuna asset yerleştirirken, içe aktarılan asset’leri optimize ederken ya da araç / hareketli obje kurarken kullan.`,
      `Folder, naming and setup rules for the assets AssetForge makes for ${game}; use it when placing assets in the game, optimizing imported assets or setting up vehicles / moving objects.`
    ),
    instructions: [
      L(
        `${layoutOf(p.bible) === 'organized' ? `Her asset kendi klasöründe: ${root}/<Tür>/<kategori>/<id_Ad>/ (dokular Textures/, kitteki sesler Audio/, efektler VFX/, animasyonlar Animations/ alt klasöründe). Her asset AssetForge.Id metaverisi taşır.` : `Asset’ler ${root}/<kategori>/ altında.`} Adlandırma: statik mesh ${n.staticMesh}, iskeletli mesh ${n.skeletalMesh}, doku ${n.texture}, materyal örneği ${n.materialInstance}, ses ${n.sound}.`,
        `${layoutOf(p.bible) === 'organized' ? `Every asset has its own folder: ${root}/<Kind>/<category>/<id_Name>/ (textures in Textures/, kit sounds in Audio/, effects in VFX/, animations in Animations/). Every asset carries AssetForge.Id metadata.` : `Assets are under ${root}/<category>/.`} Naming: static mesh ${n.staticMesh}, skeletal mesh ${n.skeletalMesh}, texture ${n.texture}, material instance ${n.materialInstance}, sound ${n.sound}.`
      ),
      ...(collectionsOn(p.bible)
        ? [
            L(
              `Content Browser → Collections: ${COLLECTION_ROOT} → ${projectCollection(p.bible)} → "${projectCollection(p.bible)}_Props", "${projectCollection(p.bible)}_Characters", "${projectCollection(p.bible)}_Audio_SFX"… her türün asset’leri burada listelenir (yerel koleksiyonlar).`,
              `Content Browser → Collections: ${COLLECTION_ROOT} → ${projectCollection(p.bible)} → "${projectCollection(p.bible)}_Props", "${projectCollection(p.bible)}_Characters", "${projectCollection(p.bible)}_Audio_SFX"… list each kind's assets (local collections).`
            )
          ]
        : []),
      ...(searchOn(p.bible)
        ? [
            L(
              `Content Browser araması: AssetForge.Id=<id> (asset), AssetForge.Parent=<id> (kitin üyeleri), AssetForge.Kind=<tür> (ör. sfx, model, music). Asset Registry'de AssetForge.Id etiketiyle de sorgulanır.`,
              `Content Browser search: AssetForge.Id=<id> (the asset), AssetForge.Parent=<id> (its kit members), AssetForge.Kind=<kind> (e.g. sfx, model, music). The Asset Registry can also be queried by the AssetForge.Id tag.`
            )
          ]
        : []),
      isMobile(p.bible)
        ? L(
            `Hedef platform mobil (Android / iOS): Nanite kullanma, LOD kur, dokular en çok ${MOBILE.maxTextureSize} px, arayüzü SafeZone içine koy.`,
            `Target platform is mobile (Android / iOS): do not use Nanite, build LODs, textures at most ${MOBILE.maxTextureSize} px, put UI inside a SafeZone.`
          )
        : L('Hedef platform: PC / konsol.', 'Target platform: PC / console.'),
      L(
        `Bütçe: varsayılan ${t.defaultTriBudget} üçgen, doku ${t.textureRes}${t.masterMaterial ? `, master materyal ${t.masterMaterial}` : ''}. Kategori kuralları:`,
        `Budget: ${t.defaultTriBudget} triangles by default, textures ${t.textureRes}${t.masterMaterial ? `, master material ${t.masterMaterial}` : ''}. Category rules:`
      ),
      ...p.bible.categories.map((c) => `- ${c.code} ${c.name}: ${c.triBudget || t.defaultTriBudget} ${L('üçgen', 'triangles')}, ${c.textureRes}${c.styleNotes ? ` — ${c.styleNotes}` : ''}`),
      '',
      L('Montajlı araçlar ve hareketli objeler (AssetForge montaj rigi):', 'Assembled vehicles and moving objects (AssetForge assembly rig):'),
      L(
        '- Klasörleri <kategori>/<asset>/: iskeletli mesh, PA_ fizik asset’i, ABP_ araç Anim Blueprint’i, BP_ araç Blueprint’i, Anims/ (açılma/kapanma klipleri), Audio/ (kit sesleri, MS_*_Engine motor MetaSound’u).',
        '- Their folder is <category>/<asset>/: skeletal mesh, PA_ physics asset, ABP_ vehicle Anim Blueprint, BP_ vehicle Blueprint, Anims/ (open / close clips), Audio/ (kit sounds, MS_*_Engine engine MetaSound).'
      ),
      L(
        '- Kemikler: root, her hareketli parça için bir kemik (tekerlek, kapı, kaput, bagaj…; pivot menteşede), efekt noktaları fx_* kemikleri (egzoz, far, toz, kıvılcım). Efekt eklerken bu kemiklere bağla.',
        '- Bones: root, one bone per moving part (wheel, door, hood, trunk…; pivot at the hinge), effect points are fx_* bones (exhaust, headlight, dust, sparks). Attach effects to these bones.'
      ),
      L(
        '- Ezilme: dmg_* morph target’ları (ön, arka, sol, sağ…) ve vertex color R kanalı = hasar maskesi. Çarpışma hasarını morph ağırlığıyla ve materyalde maskeyle göster; tekerleklerde maske yok.',
        '- Denting: dmg_* morph targets (front, rear, left, right…) and the vertex color R channel = damage mask. Show crash damage with the morph weight and the mask in the material; wheels have no mask.'
      ),
      L(
        '- Motor sesi MetaSound’unun girişleri: RPM, Throttle ve RPMAlpha (0-1 devir oranı). Araç yalnızca oran gönderiyorsa RPMAlpha’yı kullan.',
        '- Engine sound MetaSound inputs: RPM, Throttle and RPMAlpha (0-1 rev ratio). If the vehicle only sends a ratio, use RPMAlpha.'
      ),
      L(
        '- Araç Blueprint’leri projedeki KV araç şablonlarından türetilir: tekerlek yarıçapı/genişliği, kapılar, koltuklar, farlar ve egzoz montajdan ayarlıdır; elle değiştirirken montajla çelişme.',
        '- Vehicle Blueprints derive from the project’s KV vehicle templates: wheel radius / width, doors, seats, headlights and exhaust come from the assembly; when editing by hand, do not contradict the assembly.'
      ),
      '',
      L('İçe aktarılan asset’leri optimize ederken:', 'When optimizing imported assets:'),
      L(
        '- Üçgen sayısını bütçeyle karşılaştır; statik mesh’lerde Nanite uygunsa aç, iskeletli mesh’lerde LOD’ları (≈%50/%25/%10) kontrol et.',
        '- Compare the triangle count with the budget; turn on Nanite for static meshes where it fits, check LODs (≈50%/25%/10%) on skeletal meshes.'
      ),
      L(
        '- Çarpışma: statik mesh’lerde basit çarpışma; iskeletli mesh’lerde fizik asset’i kutuları gövdeyi sarmalı, tekerlekler fizik asset’ine girmez.',
        '- Collision: simple collision on static meshes; on skeletal meshes the physics asset boxes wrap the body, wheels are not in the physics asset.'
      ),
      L(
        '- Dokular: renk sRGB, normal/maske doğrusal ve doğru sıkıştırma; gereksiz yüksek çözünürlüğü düşür.',
        '- Textures: color sRGB, normal / mask linear with the right compression; lower needlessly high resolutions.'
      ),
      L('- Değişiklikten önce ve sonra kaydet; birden fazla asset’e dokunan işleri tek tek yap.', '- Save before and after changes; do jobs that touch several assets one by one.'),
      L(
        '- AssetForge’un deneme haritası (Maps/L_AF_Slice) AF_Slice etiketli aktörlerle kurulur; yeniden kurulumda yalnız onlar yenilenir, haritaya eklediğin başka aktörler korunur.',
        '- AssetForge’s test level (Maps/L_AF_Slice) is built from actors tagged AF_Slice; building it again only renews those, other actors you add to the map are kept.'
      ),
      '',
      L(
        'Yeni asset gerekiyorsa (model, ses, doku, efekt): kullanıcıya AssetForge’da üretmesini öner ya da AssetForge MCP araçları erişilebilirse onları kullan.',
        'If a new asset is needed (model, sound, texture, effect): suggest making it in AssetForge, or use the AssetForge MCP tools if they are available.'
      )
    ].join('\n')
  })
  return out
}

function textOf(r: unknown): string {
  return typeof r === 'string' ? r : JSON.stringify(r)
}

/** Skill'leri Unreal'a yazar (varsa günceller). Dönen: yapılanların listesi */
export async function teachUe(p: Project): Promise<string[]> {
  const ts = await ueFindToolset('CreateSkill')
  if (!ts)
    throw new Error(
      L('Unreal’da Agent Skill araç seti yok (Unreal MCP ve Toolset Registry eklentisi açık mı?)', 'Unreal has no Agent Skill toolset (are Unreal MCP and the Toolset Registry plugin enabled?)')
    )
  const folder = `${p.bible.technical.ueContentRoot.replace(/\/$/, '')}/Skills/`
  const existing = textOf(await ueTool(ts, 'ListSkills', {}).catch(() => ''))
  const done: string[] = []
  for (const s of buildSkills(p)) {
    const found = new RegExp(`[\\w/]*/${s.assetName}\\.${s.assetName}(?:_C)?`).exec(existing)?.[0]
    if (found) {
      await callEither(ts, 'UpdateSkill', { skillPath: found, description: s.description, details: { instructions: s.instructions } })
      done.push(L(`güncellendi: ${found}`, `updated: ${found}`))
    } else {
      await callEither(ts, 'CreateSkill', { folderPath: folder, assetName: s.assetName, description: s.description, details: { instructions: s.instructions } })
      done.push(L(`oluşturuldu: ${folder}${s.assetName}`, `created: ${folder}${s.assetName}`))
    }
  }
  return done
}

/** Araç parametre adları camelCase ya da PascalCase olabilir: önce biri, olmazsa öteki */
async function callEither(ts: string, tool: string, args: Record<string, unknown>): Promise<unknown> {
  try {
    return await ueTool(ts, tool, args)
  } catch (e) {
    const pascal = (o: unknown): unknown => (o && typeof o === 'object' && !Array.isArray(o) ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k[0].toUpperCase() + k.slice(1), pascal(v)])) : o)
    try {
      return await ueTool(ts, tool, pascal(args) as Record<string, unknown>)
    } catch {
      throw e
    }
  }
}
