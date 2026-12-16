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
  return s.length > n
    ? `${s.slice(0, n)}\n\n${L('(… kısaltıldı; tamamı AssetForge’daki get_game_design aracında)', '(… shortened; the full text is in AssetForge’s get_game_design tool)', '（… 已截断；完整内容见造物工坊的 get_game_design 工具）')}`
    : s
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
        `The design of ${game} (design pillars, gameplay and story loops, characters, UI screens). Use it when adding mechanics, levels, quests, UI or content to the game and when deciding whether a feature fits.`,
        `${game} 的设计（设计支柱、玩法与故事循环、角色、UI 界面）。在游戏中添加机制、关卡、任务、UI 或内容时，以及判断某项功能是否契合时使用。`
      ),
      instructions: clip(
        [
          L('Bu oyunun tasarım dokümanı aşağıda. Kurallar:', 'The design document of this game is below. Rules:', '本游戏的设计文档如下。规则：'),
          L(
            '- Eklediğin her şey tasarım sütunlarından en az birine hizmet etmeli; çelişiyorsa kullanıcıya söyle.',
            '- Everything you add must serve at least one design pillar; if it conflicts, tell the user.',
            '- 你添加的所有内容都必须至少服务于一个设计支柱；如果有冲突，请告知用户。'
          ),
          L(
            '- Oyun döngülerindeki adımlar (eylem → zorluk → ödül → ilerleme) oyunda karşılığı olan sistemlerdir; bir adımı kuruyorsan bağlı olduğu döngüyü bozma.',
            '- The steps of the gameplay loops (action → challenge → reward → progression) are systems in the game; when you build a step, do not break the loop it belongs to.',
            '- 玩法循环中的步骤（行动 → 挑战 → 奖励 → 成长）对应游戏中的系统；在构建某个步骤时，不要破坏它所属的循环。'
          ),
          L(
            '- UI kurarken ekran adlarını, öğeleri ve veri bağlantılarını buradaki listeden al; ekranlar arası geçişler buradaki akışa uysun.',
            '- When building UI, take screen names, elements and data bindings from the list here; transitions between screens follow the flow here.',
            '- 构建 UI 时，屏幕名称、元素和数据绑定都取自这里的列表；屏幕之间的切换要遵循这里的流程。'
          ),
          L(
            `- Hikâye olayları ve karakter adları buradakiyle tutarlı olsun. Kullanıcı ${aiLang()} konuşur (yanıtları bu dilde ver).`,
            `- Story events and character names stay consistent with this. The user speaks ${aiLang()} (reply in that language).`,
            `- 故事事件和角色名称与此保持一致。用户使用 ${aiLang()} 交流（请用该语言回复）。`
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
      `Folder, naming and setup rules for the assets AssetForge makes for ${game}; use it when placing assets in the game, optimizing imported assets or setting up vehicles / moving objects.`,
      `造物工坊为 ${game} 制作的资产所遵循的文件夹、命名和设置规则；在把资产放入游戏、优化导入的资产或设置车辆/移动对象时使用。`
    ),
    instructions: [
      L(
        `${layoutOf(p.bible) === 'organized' ? `Her asset kendi klasöründe: ${root}/<Tür>/<kategori>/<id_Ad>/ (dokular Textures/, kitteki sesler Audio/, efektler VFX/, animasyonlar Animations/ alt klasöründe). Her asset AssetForge.Id metaverisi taşır.` : `Asset’ler ${root}/<kategori>/ altında.`} Adlandırma: statik mesh ${n.staticMesh}, iskeletli mesh ${n.skeletalMesh}, doku ${n.texture}, materyal örneği ${n.materialInstance}, ses ${n.sound}.`,
        `${layoutOf(p.bible) === 'organized' ? `Every asset has its own folder: ${root}/<Kind>/<category>/<id_Name>/ (textures in Textures/, kit sounds in Audio/, effects in VFX/, animations in Animations/). Every asset carries AssetForge.Id metadata.` : `Assets are under ${root}/<category>/.`} Naming: static mesh ${n.staticMesh}, skeletal mesh ${n.skeletalMesh}, texture ${n.texture}, material instance ${n.materialInstance}, sound ${n.sound}.`,
        `${layoutOf(p.bible) === 'organized' ? `每个资产都有自己的文件夹：${root}/<Kind>/<category>/<id_Name>/（纹理放在 Textures/、套件声音放在 Audio/、特效放在 VFX/、动画放在 Animations/ 子文件夹中）。每个资产都带有 AssetForge.Id 元数据。` : `资产位于 ${root}/<category>/ 下。`} 命名：静态网格体 ${n.staticMesh}，骨骼网格体 ${n.skeletalMesh}，纹理 ${n.texture}，材质实例 ${n.materialInstance}，声音 ${n.sound}。`
      ),
      ...(collectionsOn(p.bible)
        ? [
            L(
              `Content Browser → Collections: ${COLLECTION_ROOT} → ${projectCollection(p.bible)} → "${projectCollection(p.bible)}_Props", "${projectCollection(p.bible)}_Characters", "${projectCollection(p.bible)}_Audio_SFX"… her türün asset’leri burada listelenir (yerel koleksiyonlar).`,
              `Content Browser → Collections: ${COLLECTION_ROOT} → ${projectCollection(p.bible)} → "${projectCollection(p.bible)}_Props", "${projectCollection(p.bible)}_Characters", "${projectCollection(p.bible)}_Audio_SFX"… list each kind's assets (local collections).`,
              `Content Browser → Collections：${COLLECTION_ROOT} → ${projectCollection(p.bible)} → "${projectCollection(p.bible)}_Props"、"${projectCollection(p.bible)}_Characters"、"${projectCollection(p.bible)}_Audio_SFX"……列出每种类型的资产（本地集合）。`
            )
          ]
        : []),
      ...(searchOn(p.bible)
        ? [
            L(
              `Content Browser araması: AssetForge.Id=<id> (asset), AssetForge.Parent=<id> (kitin üyeleri), AssetForge.Kind=<tür> (ör. sfx, model, music). Asset Registry'de AssetForge.Id etiketiyle de sorgulanır.`,
              `Content Browser search: AssetForge.Id=<id> (the asset), AssetForge.Parent=<id> (its kit members), AssetForge.Kind=<kind> (e.g. sfx, model, music). The Asset Registry can also be queried by the AssetForge.Id tag.`,
              '内容浏览器搜索：AssetForge.Id=<id>（资产本身）、AssetForge.Parent=<id>（其套件成员）、AssetForge.Kind=<kind>（如 sfx、model、music）。也可通过 AssetForge.Id 标签查询资产注册表。'
            )
          ]
        : []),
      isMobile(p.bible)
        ? L(
            `Hedef platform mobil (Android / iOS): Nanite kullanma, LOD kur, dokular en çok ${MOBILE.maxTextureSize} px, arayüzü SafeZone içine koy.`,
            `Target platform is mobile (Android / iOS): do not use Nanite, build LODs, textures at most ${MOBILE.maxTextureSize} px, put UI inside a SafeZone.`,
            `目标平台为移动端（Android / iOS）：不要使用 Nanite，要构建 LOD，纹理最大 ${MOBILE.maxTextureSize} px，UI 放在 SafeZone 内。`
          )
        : L('Hedef platform: PC / konsol.', 'Target platform: PC / console.', '目标平台：PC / 主机。'),
      L(
        `Bütçe: varsayılan ${t.defaultTriBudget} üçgen, doku ${t.textureRes}${t.masterMaterial ? `, master materyal ${t.masterMaterial}` : ''}. Kategori kuralları:`,
        `Budget: ${t.defaultTriBudget} triangles by default, textures ${t.textureRes}${t.masterMaterial ? `, master material ${t.masterMaterial}` : ''}. Category rules:`,
        `预算：默认 ${t.defaultTriBudget} 个三角面，纹理 ${t.textureRes}${t.masterMaterial ? `，主材质 ${t.masterMaterial}` : ''}。类别规则：`
      ),
      ...p.bible.categories.map((c) => `- ${c.code} ${c.name}: ${c.triBudget || t.defaultTriBudget} ${L('üçgen', 'triangles', '三角面')}, ${c.textureRes}${c.styleNotes ? ` — ${c.styleNotes}` : ''}`),
      '',
      L('Montajlı araçlar ve hareketli objeler (AssetForge montaj rigi):', 'Assembled vehicles and moving objects (AssetForge assembly rig):', '装配式车辆和可移动物体（造物工坊装配绑定）：'),
      L(
        '- Klasörleri <kategori>/<asset>/: iskeletli mesh, PA_ fizik asset’i, ABP_ araç Anim Blueprint’i, BP_ araç Blueprint’i, Anims/ (açılma/kapanma klipleri), Audio/ (kit sesleri, MS_*_Engine motor MetaSound’u).',
        '- Their folder is <category>/<asset>/: skeletal mesh, PA_ physics asset, ABP_ vehicle Anim Blueprint, BP_ vehicle Blueprint, Anims/ (open / close clips), Audio/ (kit sounds, MS_*_Engine engine MetaSound).',
        '- 文件夹为 <category>/<asset>/，其中包含骨骼网格体、PA_ 物理资产、ABP_ 车辆动画蓝图、BP_ 车辆蓝图、Anims/（开合片段）和 Audio/（套件声音、MS_*_Engine 发动机 MetaSound）。'
      ),
      L(
        '- Kemikler: root, her hareketli parça için bir kemik (tekerlek, kapı, kaput, bagaj…; pivot menteşede), efekt noktaları fx_* kemikleri (egzoz, far, toz, kıvılcım). Efekt eklerken bu kemiklere bağla.',
        '- Bones: root, one bone per moving part (wheel, door, hood, trunk…; pivot at the hinge), effect points are fx_* bones (exhaust, headlight, dust, sparks). Attach effects to these bones.',
        '- 骨骼包括根骨骼和各活动部件的独立骨骼（车轮、车门、引擎盖、后备箱等，轴心在铰链处）。把尾气、车灯、扬尘、火花等特效附加到对应的 fx_* 骨骼。'
      ),
      L(
        '- Ezilme: dmg_* morph target’ları (ön, arka, sol, sağ…) ve vertex color R kanalı = hasar maskesi. Çarpışma hasarını morph ağırlığıyla ve materyalde maskeyle göster; tekerleklerde maske yok.',
        '- Denting: dmg_* morph targets (front, rear, left, right…) and the vertex color R channel = damage mask. Show crash damage with the morph weight and the mask in the material; wheels have no mask.',
        '- 碰撞变形：dmg_* 变形目标（前、后、左、右……）和顶点颜色 R 通道 = 损伤遮罩。用变形权重和材质中的遮罩表现碰撞损伤；车轮没有遮罩。'
      ),
      L(
        '- Motor sesi MetaSound’unun girişleri: RPM, Throttle ve RPMAlpha (0-1 devir oranı). Araç yalnızca oran gönderiyorsa RPMAlpha’yı kullan.',
        '- Engine sound MetaSound inputs: RPM, Throttle and RPMAlpha (0-1 rev ratio). If the vehicle only sends a ratio, use RPMAlpha.',
        '- 发动机声音 MetaSound 的输入：RPM、Throttle 和 RPMAlpha（0-1 的转速比例）。如果车辆只发送比例值，请使用 RPMAlpha。'
      ),
      L(
        '- Araç Blueprint’leri projedeki KV araç şablonlarından türetilir: tekerlek yarıçapı/genişliği, kapılar, koltuklar, farlar ve egzoz montajdan ayarlıdır; elle değiştirirken montajla çelişme.',
        '- Vehicle Blueprints derive from the project’s KV vehicle templates: wheel radius / width, doors, seats, headlights and exhaust come from the assembly; when editing by hand, do not contradict the assembly.',
        '- 车辆蓝图派生自项目的 KV 车辆模板：车轮半径/宽度、车门、座椅、前灯和排气管由装配决定；手动编辑时不要与装配结果冲突。'
      ),
      '',
      L('İçe aktarılan asset’leri optimize ederken:', 'When optimizing imported assets:', '优化导入的资产时：'),
      L(
        '- Üçgen sayısını bütçeyle karşılaştır; statik mesh’lerde Nanite uygunsa aç, iskeletli mesh’lerde LOD’ları (≈%50/%25/%10) kontrol et.',
        '- Compare the triangle count with the budget; turn on Nanite for static meshes where it fits, check LODs (≈50%/25%/10%) on skeletal meshes.',
        '- 将三角面数量与预算对比；静态网格体适合时启用 Nanite，骨骼网格体检查 LOD（约 50%/25%/10%）。'
      ),
      L(
        '- Çarpışma: statik mesh’lerde basit çarpışma; iskeletli mesh’lerde fizik asset’i kutuları gövdeyi sarmalı, tekerlekler fizik asset’ine girmez.',
        '- Collision: simple collision on static meshes; on skeletal meshes the physics asset boxes wrap the body, wheels are not in the physics asset.',
        '- 碰撞：静态网格体使用简单碰撞；骨骼网格体的物理资产盒要包住车身，车轮不包含在物理资产中。'
      ),
      L(
        '- Dokular: renk sRGB, normal/maske doğrusal ve doğru sıkıştırma; gereksiz yüksek çözünürlüğü düşür.',
        '- Textures: color sRGB, normal / mask linear with the right compression; lower needlessly high resolutions.',
        '- 纹理：颜色使用 sRGB，法线/遮罩使用线性并选择正确的压缩格式；降低不必要的高分辨率。'
      ),
      L(
        '- Değişiklikten önce ve sonra kaydet; birden fazla asset’e dokunan işleri tek tek yap.',
        '- Save before and after changes; do jobs that touch several assets one by one.',
        '- 每次更改前后都要保存；涉及多个资产的修改请逐个处理。'
      ),
      L(
        '- AssetForge’un deneme haritası (Maps/L_AF_Slice) AF_Slice etiketli aktörlerle kurulur; yeniden kurulumda yalnız onlar yenilenir, haritaya eklediğin başka aktörler korunur.',
        '- AssetForge’s test level (Maps/L_AF_Slice) is built from actors tagged AF_Slice; building it again only renews those, other actors you add to the map are kept.',
        '- 造物工坊的测试关卡（Maps/L_AF_Slice）由带 AF_Slice 标签的 Actor 构建；重新构建时只会更新这些 Actor，你在关卡中添加的其他 Actor 会保留。'
      ),
      '',
      L(
        'Yeni asset gerekiyorsa (model, ses, doku, efekt): kullanıcıya AssetForge’da üretmesini öner ya da AssetForge MCP araçları erişilebilirse onları kullan.',
        'If a new asset is needed (model, sound, texture, effect): suggest making it in AssetForge, or use the AssetForge MCP tools if they are available.',
        '如果需要新资产（模型、声音、纹理、特效）：建议用户在造物工坊中生成，或在造物工坊 MCP 工具可用时直接调用。'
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
      L(
        'Unreal’da Agent Skill araç seti yok (Unreal MCP ve Toolset Registry eklentisi açık mı?)',
        'Unreal has no Agent Skill toolset (are Unreal MCP and the Toolset Registry plugin enabled?)',
        'Unreal 中没有智能体技能工具集（Unreal MCP 和 Toolset Registry 插件是否已启用？）'
      )
    )
  const folder = `${p.bible.technical.ueContentRoot.replace(/\/$/, '')}/Skills/`
  const existing = textOf(await ueTool(ts, 'ListSkills', {}).catch(() => ''))
  const done: string[] = []
  for (const s of buildSkills(p)) {
    const found = new RegExp(`[\\w/]*/${s.assetName}\\.${s.assetName}(?:_C)?`).exec(existing)?.[0]
    if (found) {
      await callEither(ts, 'UpdateSkill', { skillPath: found, description: s.description, details: { instructions: s.instructions } })
      done.push(L(`güncellendi: ${found}`, `updated: ${found}`, `已更新：${found}`))
    } else {
      await callEither(ts, 'CreateSkill', { folderPath: folder, assetName: s.assetName, description: s.description, details: { instructions: s.instructions } })
      done.push(L(`oluşturuldu: ${folder}${s.assetName}`, `created: ${folder}${s.assetName}`, `已创建：${folder}${s.assetName}`))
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
