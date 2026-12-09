// SPDX-License-Identifier: AGPL-3.0-only
// AssetForge araç kaydı — hem uygulama içi Yapımcı asistanı hem de dışarıya açılan MCP sunucusu bu araçları kullanır.
import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import type { AssetKind, AssetSpec, Bible, Job, Project } from '../../shared/types'
import { designMarkdown } from '../../shared/design'
import { suggestPipeline } from '../../shared/templates'
import type { Runner } from '../engine/runner'
import { kimodoSetupProblem, kimodoStatus } from '../integrations/kimodo'
import { missingNeeds, missingText } from '../needs'
import { discoverUe, runInUe } from '../integrations/ue'
import { listBriefs, listJobs, loadBrief, loadProject, saveProject } from '../project'
import { ANIM_SYSTEMS, animSystemInfo, newAnimSystem, stylePrompt } from '../../shared/animSystems'
import { applyPlan, buildSystemInUe, getSystem, listSystems, produceSystem, saveSystem, systemStates } from '../anim/systems'
import { planAnimSystem } from '../providers/claude'
import { assetContext, bibleContext } from '../providers/claude'
import { getSecret, getSettings } from '../settings'
import { L, locale } from '../../shared/i18n'
import { appSkills, skillInfo } from './skillRegistry'
import { runProjectSkill, skillRunText } from './skills'

const HAS = L('var', 'yes')
const NONE = L('YOK', 'NONE')
const NONE_LC = L('yok', 'none')

export interface ToolCtx {
  dir: string
  runner: Runner
  /** Proje diskte değişti → arayüz yenilensin */
  notify: (p: Project) => void
  source: 'assistant' | 'mcp'
}

export interface ToolResult {
  text: string
  /** Proje klasörü içindeki görsel dosyaları (modele görsel olarak gider) */
  images?: string[]
  isError?: boolean
}

export interface AgentTool {
  name: string
  description: string
  inputSchema: Record<string, unknown>
  /** Girdiyi doğrula */
  parse: (input: unknown) => { ok: true; data: unknown } | { ok: false; error: string }
  /** Onay gerekiyorsa kullanıcıya gösterilecek metin; null = onaysız */
  confirm?: (data: unknown) => string | null
  readOnly?: boolean
  run: (ctx: ToolCtx, data: unknown) => Promise<ToolResult>
}

function tool<S extends z.ZodObject>(def: {
  name: string
  description: string
  schema: S
  readOnly?: boolean
  confirm?: (d: z.infer<S>) => string | null
  run: (ctx: ToolCtx, d: z.infer<S>) => Promise<ToolResult | string>
}): AgentTool {
  const json = z.toJSONSchema(def.schema) as Record<string, unknown>
  delete json.$schema
  return {
    name: def.name,
    description: def.description,
    inputSchema: json,
    readOnly: def.readOnly,
    parse: (input) => {
      const r = def.schema.safeParse(input ?? {})
      return r.success ? { ok: true, data: r.data } : { ok: false, error: r.error.message }
    },
    confirm: def.confirm ? (d) => def.confirm!(d as z.infer<S>) : undefined,
    run: async (ctx, d) => {
      const r = await def.run(ctx, d as z.infer<S>)
      return typeof r === 'string' ? { text: r } : r
    }
  }
}

const KINDS = ['model', 'character', 'creature', 'vehicle', 'weapon', 'texture', 'image', 'sfx', 'music', 'vfx', 'animation', 'icon', 'ui', 'sprite', 'tileset'] as const
const PREFIX: Record<string, string> = {
  character: 'KAR',
  creature: 'YRT',
  vehicle: 'ARA',
  weapon: 'SLH',
  model: 'PRP',
  texture: 'DOK',
  image: 'GRS',
  sfx: 'SES',
  music: 'MZK',
  vfx: 'VFX',
  animation: 'ANM'
}

function nextId(p: Project, kind: string): string {
  const pre = PREFIX[kind] ?? 'AST'
  let n = 1
  while (p.assets.some((a) => a.id === `${pre}${String(n).padStart(3, '0')}`)) n++
  return `${pre}${String(n).padStart(3, '0')}`
}

function clip(s: string, n: number): string {
  return s.length > n ? s.slice(0, n) + `… (+${s.length - n} karakter)` : s
}

function jobsFor(dir: string, assetId: string): Job[] {
  return listJobs(dir, 500)
    .filter((j) => j.assetId === assetId)
    .sort((a, b) => b.createdAt - a.createdAt)
}

/** İşin çıktılarını (dosyalar, istatistik, QA) özetler */
function jobSummary(j: Job, withLogs = false): string {
  const lines = [
    L(
      `İş ${j.id} · ${j.pipelineName} (${j.pipelineId}) · durum: ${j.status} · ${new Date(j.createdAt).toLocaleString(locale())}`,
      `Job ${j.id} · ${j.pipelineName} (${j.pipelineId}) · status: ${j.status} · ${new Date(j.createdAt).toLocaleString(locale())}`
    )
  ]
  if (j.error) lines.push(`Hata: ${j.error}`)
  if (j.warnings.length) lines.push(L(`Uyarılar: ${j.warnings.join(' | ')}`, `Warnings: ${j.warnings.join(' | ')}`))
  lines.push(`Maliyet: Claude $${j.cost.claudeUsd.toFixed(3)} · Meshy ${j.cost.meshyCredits} kredi · ses ${j.cost.audioChars} karakter`)
  for (const [nodeId, st] of Object.entries(j.nodes)) {
    const outs = Object.entries(st.outputs ?? {}).map(([port, o]) => {
      switch (o.kind) {
        case 'model':
          return `${port}=model ${o.file}${o.stats ? ` (${o.stats.tris} ${L('üçgen', 'tris')}, UV ${o.stats.hasUV ? L('var', 'yes') : L('yok', 'no')}, ${o.stats.dims.map((d) => d.toFixed(2)).join('×')} m${o.rigged ? L(', rigli', ', rigged') : ''})` : ''}`
        case 'image':
          return L(`${port}=görsel ${o.files.join(', ')}`, `${port}=image ${o.files.join(', ')}`)
        case 'audio':
          return `${port}=ses ${o.files.join(', ')}`
        case 'audioset':
          return `${port}=dinamik ses ${o.layers.length} katman`
        case 'animation':
          return `${port}=animasyon ${o.clip} ${o.seconds.toFixed(1)} sn`
        case 'report':
          return `${port}=QA ${o.report.score}/10 ${o.report.pass ? L('GEÇTİ', 'PASS') : L('KALDI', 'FAIL')} — ${o.report.summary}${o.report.issues.length ? ` ${L('Sorunlar', 'Issues')}: ${o.report.issues.join('; ')}` : ''}`
        case 'prompt':
          return `${port}=prompt "${clip(o.prompt.prompt, 300)}"`
        default:
          return `${port}=${o.kind}`
      }
    })
    lines.push(`- ${nodeId}: ${st.status}${st.attempts > 1 ? ` (${st.attempts}. deneme)` : ''}${st.error ? ` HATA: ${st.error}` : ''}${outs.length ? ' → ' + outs.join(' · ') : ''}`)
    if (withLogs && (st.status === 'failed' || st.status === 'running' || st.status === 'retrying')) lines.push(...st.logs.slice(-12).map((l) => `    ${l}`))
  }
  return lines.join('\n')
}

function previewsOf(j: Job): string[] {
  const out: string[] = []
  for (const st of Object.values(j.nodes))
    for (const o of Object.values(st.outputs ?? {})) {
      if (o.kind === 'model') out.push(...(o.previews ?? []), ...(o.thumbnail ? [o.thumbnail] : []))
      if (o.kind === 'image') out.push(...o.files)
    }
  return [...new Set(out)].filter((f) => /\.(png|jpe?g|webp)$/i.test(f) && fs.existsSync(f))
}

function mutate(ctx: ToolCtx, fn: (p: Project) => void): Project {
  const p = loadProject(ctx.dir)
  fn(p)
  saveProject(ctx.dir, p)
  ctx.notify(p)
  return p
}

const AssetFields = z.object({
  id: z.string().optional().describe(L('Var olan asset id’si (güncelleme). Boşsa yeni asset oluşturulur.', 'Existing asset id (update). Leave empty to create a new asset.')),
  name: z.string().optional(),
  kind: z.enum(KINDS).optional(),
  category: z.string().optional(),
  subcategory: z.string().optional(),
  description: z
    .string()
    .optional()
    .describe(
      L(
        'Görsel/işitsel tarif — prompt motoru bunu okur. Somut olun: biçim, malzeme, yıpranma, ölçek, renk.',
        'Visual/audio description; the prompt engine reads it. Be concrete: shape, material, wear, scale, colour.'
      )
    ),
  size: z.string().optional().describe(L('ör. "5.2x2.0x1.9" metre ya da "1,80 m"', 'e.g. "5.2x2.0x1.9" metres or "1.80 m"')),
  materials: z.string().optional(),
  variants: z.string().optional(),
  triBudget: z.number().optional().describe(L('Üçgen bütçesi (0 = Proje Kitabı varsayılanı)', 'Triangle budget (0 = Project Bible default)')),
  priority: z.string().optional(),
  status: z.string().optional(),
  parentId: z.string().optional().describe(L('Kit üyesiyse ana asset id’si (ör. animasyon → karakter)', 'Parent asset id if it belongs to a kit (e.g. animation → character)')),
  style: z.string().optional(),
  tier: z.string().optional(),
  links: z.array(z.string()).optional().describe(L('İlişkili kütüphane asset id’leri', 'Related library asset ids')),
  extra: z
    .record(z.string(), z.string())
    .optional()
    .describe(
      L(
        'Ek alanlar. Animasyon için: Kimodo (satır başına segment), Süre (virgülle saniyeler), Döngü (evet/hayır), RootMotion (root|inplace|raw)',
        'Extra fields. For animation: Kimodo (one segment per line), Süre (seconds, comma-separated), Döngü (evet/hayır), RootMotion (root|inplace|raw)'
      )
    )
})

export function builtinTools(): AgentTool[] {
  return [
    tool({
      name: 'get_game_design',
      description: L(
        'Oyun tasarım dokümanı (GDD, Markdown): tek cümlelik fikir, tasarım sütunları, mekanikler, oyun / hikâye döngüleri (akış şeması), hikâye (perdeler, karakterler) ve arayüz ekranları (öğeler, veri bağlantıları, geçişler). Oyun içine bir şey eklerken, UI kurarken ya da kit önerirken önce oku.',
        'Game design document (GDD, Markdown): one-line pitch, design pillars, mechanics, gameplay / story loops (flowcharts), story (acts, characters) and UI screens (elements, data bindings, transitions). Read it first when adding something to the game, building UI or suggesting a kit.'
      ),
      schema: z.object({}),
      readOnly: true,
      run: async (ctx) => {
        const p = loadProject(ctx.dir)
        return p.design ? designMarkdown(p) : L('Bu projede henüz oyun tasarımı yok (AssetForge → Oyun Tasarımı).', 'This project has no game design yet (AssetForge → Game Design).')
      }
    }),

    tool({
      name: 'project_overview',
      description: L(
        'Projenin genel durumu: Proje Kitabı özeti, asset sayıları (tür/durum), hatlar, süren ve son başarısız işler, bağlı servisler (anahtarlar, Blender, Kimodo, Unreal). Bir işe başlamadan önce çağır.',
        'Project overview: Project Bible summary, asset counts (kind/status), pipelines, running and recently failed jobs, connected services (keys, Blender, Kimodo, Unreal). Call it before starting a task.'
      ),
      schema: z.object({}),
      readOnly: true,
      run: async (ctx) => {
        const p = loadProject(ctx.dir)
        const jobs = listJobs(ctx.dir, 100)
        const by = (f: (a: AssetSpec) => string) => Object.entries(p.assets.reduce<Record<string, number>>((m, a) => ((m[f(a) || '—'] = (m[f(a) || '—'] ?? 0) + 1), m), {}))
        const s = getSettings()
        const [ue, km] = await Promise.all([discoverUe(800).catch(() => []), kimodoStatus().catch(() => null)])
        return [
          `${L('PROJE', 'PROJECT')}: ${p.bible.projectName || p.name} · ${p.bible.genre} · ${p.bible.setting}`,
          L(`Sanat yönü: ${clip(p.bible.artDirection, 400)}`, `Art direction: ${clip(p.bible.artDirection, 400)}`),
          L(`Gerçekçilik: ${p.bible.realism}`, `Realism: ${p.bible.realism}`),
          p.bible.style?.summary ? L(`Tasarım dili: ${clip(p.bible.style.summary, 300)}`, `Design language: ${clip(p.bible.style.summary, 300)}`) : '',
          `Asset: ${p.assets.length} — ${L('türler', 'kinds')}: ${by((a) => a.kind)
            .map(([k, n]) => `${k} ${n}`)
            .join(', ')} — ${L('durumlar', 'statuses')}: ${by((a) => a.status)
            .map(([k, n]) => `${k} ${n}`)
            .join(', ')}`,
          `${L('Hatlar', 'Pipelines')}: ${p.pipelines.map((x) => `${x.id} (${x.name})`).join('; ')}`,
          `${L('Süren işler', 'Running jobs')}: ${
            jobs
              .filter((j) => j.status === 'running' || j.status === 'queued')
              .map((j) => `${j.assetName} [${j.pipelineName}]`)
              .join('; ') || NONE_LC
          }`,
          `${L('Son başarısızlar', 'Recent failures')}: ${
            jobs
              .filter((j) => j.status === 'failed')
              .slice(0, 5)
              .map((j) => `${j.assetName}: ${clip(j.error ?? '', 120)}`)
              .join(' | ') || NONE_LC
          }`,
          `${L("Brief'ler", 'Briefs')}: ${
            listBriefs(ctx.dir)
              .slice(0, 8)
              .map((b) => `${b.id} "${b.spec.name || b.title}" (${b.status})`)
              .join('; ') || NONE_LC
          }`,
          `${L('Servisler: Claude anahtarı', 'Services: Claude key')} ${getSecret('anthropic') ? HAS : NONE} · Meshy ${getSecret('meshy') ? HAS : NONE} · ElevenLabs ${getSecret('elevenlabs') ? HAS : NONE} · Blender ${s.blenderPath && fs.existsSync(s.blenderPath) ? L('bulundu', 'found') : NONE} · Kimodo ${km?.healthy ? L('hazır', 'ready') : km?.running ? L('açılıyor', 'starting') : L('kapalı', 'off')} · Unreal ${ue.length ? ue.map((n) => `${n.projectName} (UE ${n.engineVersion})`).join(', ') : L('açık değil', 'not open')}`
        ]
          .filter(Boolean)
          .join('\n')
      }
    }),

    tool({
      name: 'list_assets',
      description: L(
        'Kütüphanedeki asset’leri listeler (id | ad | tür | durum | kategori | ana asset). Filtreler isteğe bağlı.',
        "Lists the library's assets (id | name | kind | status | category | parent). Filters are optional."
      ),
      schema: z.object({
        kind: z.enum(KINDS).optional(),
        status: z.string().optional(),
        query: z.string().optional().describe(L('ad/açıklama/kategori içinde ara', 'search in name / description / category')),
        limit: z.number().int().min(1).max(500).optional()
      }),
      readOnly: true,
      run: async (ctx, d) => {
        const p = loadProject(ctx.dir)
        const q = d.query?.toLocaleLowerCase('tr')
        const list = p.assets.filter(
          (a) => (!d.kind || a.kind === d.kind) && (!d.status || a.status === d.status) && (!q || `${a.id} ${a.name} ${a.description} ${a.category}`.toLocaleLowerCase('tr').includes(q))
        )
        const rows = list
          .slice(0, d.limit ?? 120)
          .map(
            (a) =>
              `${a.id} | ${a.name} | ${a.kind} | ${a.status || '—'} | ${a.category}${a.parentId ? ` | ${L('ana', 'parent')}: ${a.parentId}` : ''}${a.triBudget ? ` | ${a.triBudget} ${L('üçgen', 'tris')}` : ''}`
          )
        return `${list.length} asset${list.length > rows.length ? ` (ilk ${rows.length})` : ''}\n${rows.join('\n')}`
      }
    }),

    tool({
      name: 'get_asset',
      description: L(
        'Bir asset’in tüm tanımı ve son üretim işlerinin çıktıları (dosyalar, üçgen sayısı, QA puanı ve sorunları).',
        "An asset's full definition and the outputs of its latest jobs (files, triangle count, QA score and issues)."
      ),
      schema: z.object({ id: z.string() }),
      readOnly: true,
      run: async (ctx, d) => {
        const p = loadProject(ctx.dir)
        const a = p.assets.find((x) => x.id === d.id)
        if (!a) return { text: L(`Asset bulunamadı: ${d.id}`, `Asset not found: ${d.id}`), isError: true }
        const jobs = jobsFor(ctx.dir, a.id).slice(0, 3)
        const kids = p.assets.filter((x) => x.parentId === a.id).map((x) => `${x.id} ${x.name} (${x.kind}, ${x.status})`)
        return [
          assetContext(a),
          `${L('Durum', 'Status')}: ${a.status || '—'}${a.pipelineId ? ` · ${L('önerilen hat', 'suggested pipeline')}: ${a.pipelineId}` : ''}${a.parentId ? ` · ${L('ana asset', 'parent asset')}: ${a.parentId}` : ''}`,
          kids.length ? `${L('Kit üyeleri', 'Kit members')}: ${kids.join('; ')}` : '',
          jobs.length ? `\n${L('SON İŞLER', 'LATEST JOBS')}:\n${jobs.map((j) => jobSummary(j)).join('\n\n')}` : L('\nHenüz üretilmedi.', '\nNot generated yet.')
        ]
          .filter(Boolean)
          .join('\n')
      }
    }),

    tool({
      name: 'view_asset',
      description: L(
        'Asset’in üretilmiş önizleme görsellerini getirir (3B model render’ları, doku/görsel). Sonucu gözle değerlendirmek, kalite eleştirisi yapmak için kullan.',
        "Returns the asset's generated preview images (3D model renders, textures / images). Use it to judge the result visually and critique quality."
      ),
      schema: z.object({ id: z.string(), max: z.number().int().min(1).max(6).optional() }),
      readOnly: true,
      run: async (ctx, d) => {
        const done = jobsFor(ctx.dir, d.id).filter((j) => j.status === 'done' || previewsOf(j).length)
        for (const j of done) {
          const imgs = previewsOf(j)
          if (imgs.length)
            return {
              text: L(
                `${d.id} önizlemeleri (iş ${j.id}, ${j.pipelineName}): ${imgs.map((f) => path.basename(f)).join(', ')}`,
                `${d.id} previews (job ${j.id}, ${j.pipelineName}): ${imgs.map((f) => path.basename(f)).join(', ')}`
              ),
              images: imgs.slice(0, d.max ?? 4)
            }
        }
        return L(`${d.id} için önizleme görseli yok (henüz üretilmemiş ya da ses/animasyon asset’i).`, `No preview image for ${d.id} (not generated yet, or an audio / animation asset).`)
      }
    }),

    tool({
      name: 'upsert_asset',
      description: L(
        'Asset oluşturur ya da günceller. id verilirse yalnızca verilen alanlar değişir; verilmezse yeni asset (name ve kind zorunlu) oluşur ve id döner. Açıklamayı prompt motoru okur: somut, görsel, ölçülü yaz.',
        'Creates or updates an asset. With an id only the given fields change; without one a new asset is created (name and kind required) and its id is returned. The prompt engine reads the description: write it concrete, visual and measured.'
      ),
      schema: AssetFields,
      run: async (ctx, d) => {
        let out: AssetSpec | undefined
        let created = false
        mutate(ctx, (p) => {
          const cur = d.id ? p.assets.find((a) => a.id === d.id) : undefined
          if (cur) {
            const { id: _id, extra, ...rest } = d
            Object.assign(cur, Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)))
            if (extra) cur.extra = { ...cur.extra, ...extra }
            out = cur
            return
          }
          if (!d.name || !d.kind) throw new Error(L('Yeni asset için name ve kind gerekli', 'A new asset needs name and kind'))
          created = true
          out = {
            id: d.id || nextId(p, d.kind),
            name: d.name,
            kind: d.kind as AssetKind,
            category: d.category ?? '',
            subcategory: d.subcategory ?? '',
            description: d.description ?? '',
            size: d.size ?? '',
            materials: d.materials ?? '',
            variants: d.variants ?? '',
            triBudget: d.triBudget ?? 0,
            budgetNote: '',
            priority: d.priority ?? 'P1',
            status: d.status ?? 'Bekliyor',
            source: ctx.source === 'mcp' ? 'Claude (MCP)' : 'Yapımcı',
            extra: d.extra ?? {},
            parentId: d.parentId,
            style: d.style,
            tier: d.tier,
            links: d.links
          }
          out.pipelineId = suggestPipeline(out)
          p.assets.push(out)
        })
        return L(
          `${created ? 'Oluşturuldu' : 'Güncellendi'}: ${out!.id} "${out!.name}" (${out!.kind}) · önerilen hat ${out!.pipelineId ?? suggestPipeline(out!)}`,
          `${created ? 'Created' : 'Updated'}: ${out!.id} "${out!.name}" (${out!.kind}) · suggested pipeline ${out!.pipelineId ?? suggestPipeline(out!)}`
        )
      }
    }),

    tool({
      name: 'delete_asset',
      description: L('Asset’i kütüphaneden siler (üretilmiş dosyalar diskte kalır).', 'Deletes the asset from the library (generated files stay on disk).'),
      schema: z.object({ id: z.string() }),
      confirm: (d) => L(`${d.id} kütüphaneden silinsin mi?`, `Delete ${d.id} from the library?`),
      run: async (ctx, d) => {
        let found = false
        mutate(ctx, (p) => {
          found = p.assets.some((a) => a.id === d.id)
          p.assets = p.assets.filter((a) => a.id !== d.id)
        })
        return found ? `Silindi: ${d.id}` : { text: L(`Bulunamadı: ${d.id}`, `Not found: ${d.id}`), isError: true }
      }
    }),

    tool({
      name: 'get_bible',
      description: L(
        'Proje Kitabı: sanat yönü, gerçekçilik, palet, malzemeler, kategori kuralları, teknik bütçeler ve isimlendirme.',
        'Project Bible: art direction, realism, palette, materials, category rules, technical budgets and naming.'
      ),
      schema: z.object({}),
      readOnly: true,
      run: async (ctx) => {
        const b = loadProject(ctx.dir).bible
        return L(`${bibleContext(b)}\n\nTEKNİK: ${JSON.stringify(b.technical)}`, `${bibleContext(b)}\n\nTECHNICAL: ${JSON.stringify(b.technical)}`)
      }
    }),

    tool({
      name: 'update_bible',
      description: L(
        'Proje Kitabı alanlarını günceller (yalnızca verilenler). Sanat yönü tüm üretimi etkiler; değiştirmeden önce kullanıcıyla netleştir.',
        'Updates Project Bible fields (only the given ones). Art direction affects all production; confirm with the user before changing it.'
      ),
      schema: z.object({
        projectName: z.string().optional(),
        genre: z.string().optional(),
        setting: z.string().optional(),
        loreSummary: z.string().optional(),
        artDirection: z.string().optional(),
        realism: z.string().optional(),
        moodKeywords: z.array(z.string()).optional(),
        forbidden: z.array(z.string()).optional(),
        audioDirection: z.string().optional(),
        palette: z
          .array(z.object({ code: z.string(), group: z.string(), name: z.string(), hex: z.string(), usage: z.string() }))
          .optional()
          .describe(L('Verilirse paletin tamamının yerine geçer', 'If given, replaces the whole palette')),
        defaultTriBudget: z.number().optional(),
        ueContentRoot: z.string().optional(),
        masterMaterial: z.string().optional(),
        platform: z
          .enum(['pc', 'mobile'])
          .optional()
          .describe(L('Hedef platform: mobile = Android / iOS (Nanite yok, LOD, doku sınırı, güvenli alan)', 'Target platform: mobile = Android / iOS (no Nanite, LODs, texture cap, safe zone)'))
      }),
      confirm: (d) => L(`Proje Kitabı güncellensin mi? Alanlar: ${Object.keys(d).join(', ')}`, `Update the Project Bible? Fields: ${Object.keys(d).join(', ')}`),
      run: async (ctx, d) => {
        mutate(ctx, (p) => {
          const { defaultTriBudget, ueContentRoot, masterMaterial, platform, ...rest } = d
          Object.assign(p.bible, Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)) as Partial<Bible>)
          if (defaultTriBudget !== undefined) p.bible.technical.defaultTriBudget = defaultTriBudget
          if (ueContentRoot !== undefined) p.bible.technical.ueContentRoot = ueContentRoot
          if (masterMaterial !== undefined) p.bible.technical.masterMaterial = masterMaterial
          if (platform !== undefined) p.bible.technical.platform = platform
        })
        return L(`Proje Kitabı güncellendi: ${Object.keys(d).join(', ')}`, `Project Bible updated: ${Object.keys(d).join(', ')}`)
      }
    }),

    tool({
      name: 'list_pipelines',
      description: L(
        'Üretim hatları (pipeline) ve düğüm zincirleri. Hangi asset için hangi hattın uygun olduğunu seçmek için.',
        'Production pipelines and their node chains. Use it to choose the right pipeline for an asset.'
      ),
      schema: z.object({}),
      readOnly: true,
      run: async (ctx) =>
        loadProject(ctx.dir)
          .pipelines.map((x) =>
            L(
              `${x.id} — ${x.name}\n  ${x.description}\n  düğümler: ${x.nodes.map((n) => n.type).join(' → ')}`,
              `${x.id} — ${x.name}\n  ${x.description}\n  nodes: ${x.nodes.map((n) => n.type).join(' → ')}`
            )
          )
          .join('\n')
    }),

    tool({
      name: 'list_skills',
      description: L(
        'AssetForge’un becerileri: dar işler için sürümlü, doğrulanan yapay zekâ adımları (ör. asset brief denetimi, hat seçimi). Risk sınıfı R0 olanlar yalnızca okur ve onaysız çalışır.',
        "AssetForge's skills: versioned, validated AI steps for narrow jobs (e.g. asset brief check, pipeline choice). Risk class R0 skills only read and run without approval."
      ),
      schema: z.object({}),
      readOnly: true,
      run: async () => {
        const { skills, errors } = appSkills()
        const rows = skills.map((s) => {
          const i = skillInfo(s)
          return `${i.id} ${i.version} · ${i.risk} · ${i.capabilities.join(', ')}\n  ${i.title}: ${i.summary}`
        })
        return [rows.join('\n') || L('Beceri yok.', 'No skills.'), errors.length ? `${L('Yüklenemeyenler', 'Not loaded')}: ${errors.join('; ')}` : ''].filter(Boolean).join('\n')
      }
    }),

    tool({
      name: 'run_skill',
      description: L(
        'Bir beceriyi bir asset için çalıştırır ve doğrulanmış sonucunu döndürür. asset-intake: brief üretime hazır mı, eksikler ve önerilen değerler, bütçe, stil. pipeline-selection: projedeki hatlardan en uygunu, nedeni, gereken ve bağlı olmayan servisler. Yalnızca okur: hiçbir şey üretmez, değiştirmez ya da başlatmaz; küçük bir yapay zekâ isteği harcar.',
        "Runs a skill for one asset and returns its validated result. asset-intake: whether the brief is ready for production, what is missing with suggested values, budget, style. pipeline-selection: the best of the project's pipelines, why, and the services it needs that are not connected. Read-only: it makes, changes and starts nothing; it spends one small AI request."
      ),
      schema: z.object({ skill: z.enum(['asset-intake', 'pipeline-selection']), assetId: z.string() }),
      readOnly: true,
      run: async (ctx, d) => {
        const p = loadProject(ctx.dir)
        const a = p.assets.find((x) => x.id === d.assetId)
        if (!a) return { text: L(`Asset bulunamadı: ${d.assetId}`, `Asset not found: ${d.assetId}`), isError: true }
        const r = await runProjectSkill(d.skill, p, ctx.dir, a)
        return { text: skillRunText(r), isError: !r.ok }
      }
    }),

    tool({
      name: 'run_pipeline',
      description: L(
        'Seçilen asset’ler için bir üretim hattı başlatır (Meshy/ElevenLabs/Claude kredisi harcar). İş id’leri döner; durum için get_job / wait_for_job. Animasyonları ana karakter üretildikten SONRA çalıştır (retarget karakter iskeletine yapılır).',
        'Starts a production pipeline for the selected assets (spends Meshy / ElevenLabs / Claude credits). Returns job ids; use get_job / wait_for_job for status. Run animations AFTER the parent character is produced (they are retargeted to its skeleton).'
      ),
      schema: z.object({ pipelineId: z.string(), assetIds: z.array(z.string()).min(1) }),
      confirm: (d) =>
        L(
          `"${d.pipelineId}" hattı ${d.assetIds.length} asset için çalıştırılsın mı? (${d.assetIds.join(', ')}) — servis kredisi harcar.`,
          `Run the "${d.pipelineId}" pipeline for ${d.assetIds.length} assets? (${d.assetIds.join(', ')}). This spends service credits.`
        ),
      run: async (ctx, d) => {
        const p = loadProject(ctx.dir)
        // Eksik kurulumla iş kuyruğa girip yarıda düşmesin: ne eksikse söylenir
        const miss = missingText(missingNeeds(p, { pipelineIds: [d.pipelineId] }))
        if (miss) return miss
        const jobs = ctx.runner.start(p, ctx.dir, d.pipelineId, d.assetIds)
        return `${L('Başladı', 'Started')}: ${jobs.map((j) => `${j.id} (${j.assetName})`).join(', ')}`
      }
    }),

    tool({
      name: 'list_jobs',
      description: L('Üretim işlerini listeler (en yeni önce).', 'Lists production jobs (newest first).'),
      schema: z.object({ status: z.enum(['queued', 'running', 'done', 'failed', 'canceled']).optional(), assetId: z.string().optional(), limit: z.number().int().min(1).max(100).optional() }),
      readOnly: true,
      run: async (ctx, d) => {
        const list = listJobs(ctx.dir, 300).filter((j) => (!d.status || j.status === d.status) && (!d.assetId || j.assetId === d.assetId))
        return (
          list
            .slice(0, d.limit ?? 25)
            .map((j) => `${j.id} | ${j.assetName} (${j.assetId}) | ${j.pipelineName} | ${j.status}${j.error ? ` | ${clip(j.error, 100)}` : ''}`)
            .join('\n') || L('İş yok.', 'No jobs.')
        )
      }
    }),

    tool({
      name: 'get_job',
      description: L('Bir işin ayrıntısı: düğüm durumları, çıktılar, QA raporu, hata ve son loglar.', "A job's details: node states, outputs, QA report, error and latest log lines."),
      schema: z.object({ id: z.string() }),
      readOnly: true,
      run: async (ctx, d) => {
        const j = listJobs(ctx.dir, 500).find((x) => x.id === d.id)
        return j ? jobSummary(j, true) : { text: L(`İş bulunamadı: ${d.id}`, `Job not found: ${d.id}`), isError: true }
      }
    }),

    tool({
      name: 'wait_for_job',
      description: L(
        'İş bitene (done/failed/canceled) ya da süre dolana kadar bekler, sonra özetini döndürür. Uzun işler için birkaç kez çağırılabilir.',
        'Waits until the job ends (done / failed / canceled) or the timeout passes, then returns its summary. Call it several times for long jobs.'
      ),
      schema: z.object({ id: z.string(), timeoutSec: z.number().int().min(5).max(600).optional() }),
      readOnly: true,
      run: async (ctx, d) => {
        const end = Date.now() + (d.timeoutSec ?? 180) * 1000
        for (;;) {
          const j = listJobs(ctx.dir, 500).find((x) => x.id === d.id)
          if (!j) return { text: L(`İş bulunamadı: ${d.id}`, `Job not found: ${d.id}`), isError: true }
          if (['done', 'failed', 'canceled'].includes(j.status)) return jobSummary(j, true)
          if (Date.now() > end) return L(`Hâlâ sürüyor:\n${jobSummary(j, true)}`, `Still running:\n${jobSummary(j, true)}`)
          await new Promise((r) => setTimeout(r, 3000))
        }
      }
    }),

    tool({
      name: 'cancel_job',
      description: L('Süren bir işi iptal eder.', 'Cancels a running job.'),
      schema: z.object({ id: z.string() }),
      run: async (ctx, d) => {
        ctx.runner.cancel(d.id)
        return L(`İptal istendi: ${d.id}`, `Cancel requested: ${d.id}`)
      }
    }),

    tool({
      name: 'generate_animation',
      description: L(
        'NVIDIA Kimodo ile metinden insan animasyonu üretir ve karakterin Manny iskeletine retarget eder. segments: İngilizce, kısa, fiziksel hareket tarifleri ("A person walks forward slowly, then stops."), her biri 2-10 sn. Döngü klipleri için rootMotion=inplace.',
        'Generates human animation from text with NVIDIA Kimodo and retargets it to the character\'s Manny skeleton. segments: short physical motion descriptions in English ("A person walks forward slowly, then stops."), 2–10 s each. Use rootMotion=inplace for loops.'
      ),
      schema: z.object({
        characterId: z.string(),
        name: z.string(),
        segments: z
          .array(z.object({ text: z.string(), seconds: z.number().min(1).max(10) }))
          .min(1)
          .max(8),
        loop: z.boolean().optional(),
        rootMotion: z.enum(['root', 'inplace', 'raw']).optional()
      }),
      confirm: (d) =>
        L(
          `"${d.name}" animasyonu üretilsin mi? ${d.segments.length} segment, ${d.segments.reduce((s, x) => s + x.seconds, 0)} sn (yerel GPU).`,
          `Generate the "${d.name}" animation? ${d.segments.length} segments, ${d.segments.reduce((s, x) => s + x.seconds, 0)} s (local GPU).`
        ),
      run: async (ctx, d) => {
        let id = ''
        const p = mutate(ctx, (pr) => {
          const ch = pr.assets.find((a) => a.id === d.characterId)
          if (!ch) throw new Error(L(`Karakter bulunamadı: ${d.characterId}`, `Character not found: ${d.characterId}`))
          id = nextId(pr, 'animation')
          pr.assets.push({
            id,
            name: d.name,
            kind: 'animation',
            category: ch.category,
            subcategory: 'animasyon',
            description: d.segments.map((s) => s.text).join(' → '),
            size: '',
            materials: '',
            variants: '',
            triBudget: 0,
            budgetNote: '',
            priority: 'P1',
            status: 'Sırada',
            source: ctx.source === 'mcp' ? 'Claude (MCP)' : 'Yapımcı',
            parentId: ch.id,
            extra: {
              Kimodo: d.segments.map((s) => s.text).join('\n'),
              Süre: d.segments.map((s) => s.seconds).join(','),
              Döngü: d.loop ? 'evet' : 'hayır',
              RootMotion: d.rootMotion ?? (d.loop ? 'inplace' : 'root')
            },
            pipelineId: 'tpl_anim_kimodo'
          })
        })
        const miss = missingText(missingNeeds(p, { pipelineIds: ['tpl_anim_kimodo'] }))
        if (miss) return L(`Animasyon ${id} oluşturuldu ama üretilmedi.\n`, `Animation ${id} was created but not generated.\n`) + miss
        const jobs = ctx.runner.start(p, ctx.dir, 'tpl_anim_kimodo', [id])
        return L(`Animasyon ${id} oluşturuldu, iş ${jobs[0].id} başladı.`, `Animation ${id} created, job ${jobs[0].id} started.`)
      }
    }),

    tool({
      name: 'list_anim_systems',
      description: L(
        'Animasyon sistemlerini listeler (Blend Space 1D/2D, Montage, Aim Offset, zıplama durum makinesi, Motion Matching). Her klibin durumu, ölçülen hızı ve sync marker sayısı. systemId verilirse ayrıntı.',
        "Lists animation systems (Blend Space 1D/2D, Montage, Aim Offset, jump state machine, Motion Matching) with each clip's state, measured speed and sync marker count. Pass systemId for details."
      ),
      schema: z.object({ characterId: z.string().optional(), systemId: z.string().optional() }),
      readOnly: true,
      run: async (ctx, d) => {
        if (d.systemId) {
          const sys = getSystem(ctx.dir, d.systemId)
          const st = new Map(systemStates(ctx.dir, sys).map((x) => [x.key, x]))
          const lines = [
            L(
              `${sys.id} · ${sys.name} · ${animSystemInfo(sys.kind).title} (${animSystemInfo(sys.kind).ue}) · stil: "${sys.style}" · karakter ${sys.characterId}${sys.producing ? ' · ÜRETİLİYOR' : ''}`,
              `${sys.id} · ${sys.name} · ${animSystemInfo(sys.kind).title} (${animSystemInfo(sys.kind).ue}) · style: "${sys.style}" · character ${sys.characterId}${sys.producing ? ' · PRODUCING' : ''}`
            )
          ]
          for (const c of sys.clips) {
            const s = st.get(c.key)
            const m = s?.motion?.measured
            lines.push(
              `- ${c.key} [${c.role}${c.loop ? L(', döngü', ', loop') : ''}${c.enabled ? '' : L(', KAPALI', ', OFF')}] ${c.label}: ${L('hedef', 'target')} ${c.speed}${c.speedEnd !== undefined ? '→' + c.speedEnd : ''} m/s ${L('yön', 'dir')} ${c.moveDir}° ${L('dönüş', 'turn')} ${c.turn}°${c.from ? ` ←${c.from}` : ''}${c.to ? ` →${c.to}` : ''} · ${s?.status ?? 'none'}${m ? ` · ${L('ölçülen', 'measured')} ${m.speed.toFixed(2)} m/s, ${m.turn}°, L${s!.motion!.markers.L.length}/R${s!.motion!.markers.R.length}` : ''}${s?.error ? L(' · HATA ', ' · ERROR ') + s.error : ''}\n    "${stylePrompt(c.prompt, sys.style)}"`
            )
          }
          if (sys.lastBuild) lines.push(`Son Unreal kurulumu: ${sys.lastBuild.ok ? 'tamam' : 'sorunlu'} — ${[...sys.lastBuild.errors, ...sys.lastBuild.notes].join(' | ')}`)
          return lines.join('\n')
        }
        const all = listSystems(ctx.dir, d.characterId)
        const kinds = ANIM_SYSTEMS.map((k) => `${k.kind} = ${k.title} (${k.ue}): ${k.short}`).join('\n')
        const list = all.map((x) => `${x.id} · ${x.name} · ${x.kind} · ${x.clips.filter((c) => c.enabled).length} klip · karakter ${x.characterId}`).join('\n')
        return L(`${list || 'Henüz sistem yok.'}\n\nKurulabilecek türler:\n${kinds}`, `${list || 'No systems yet.'}\n\nKinds you can create:\n${kinds}`)
      }
    }),

    tool({
      name: 'create_anim_system',
      description: L(
        'Karakter için animasyon sistemi oluşturur (şablon klip seti). request verilirse Claude seti karaktere/tarife göre uyarlar (hız, prompt, ek/çıkarılan klipler). Üretim başlatmaz — sonra produce_anim_system.',
        'Creates an animation system for a character (a template clip set). With request, Claude adapts the set to the character and the request (speeds, prompts, added or removed clips). Does not start production; call produce_anim_system next.'
      ),
      schema: z.object({
        characterId: z.string(),
        kind: z.enum(['single', 'montage', 'blendspace1d', 'blendspace2d', 'statemachine', 'aimoffset', 'motionmatching']),
        name: z.string().optional(),
        style: z.string().optional().describe(L('Kimodo özne ifadesi, ör. "A tired soldier"', 'Kimodo subject phrase, e.g. "A tired soldier"')),
        request: z.string().optional().describe("Request in the user's language: the character's motion style, wanted/unwanted clips")
      }),
      run: async (ctx, d) => {
        const p = loadProject(ctx.dir)
        const ch = p.assets.find((a) => a.id === d.characterId)
        if (!ch) throw new Error(L(`Karakter bulunamadı: ${d.characterId}`, `Character not found: ${d.characterId}`))
        let sys = saveSystem(ctx, newAnimSystem(d.kind, ch.id, d.name || `${ch.name} · ${animSystemInfo(d.kind).title}`, d.style || 'A person'))
        let note = ''
        if (d.request) {
          const { data } = await planAnimSystem(p.bible, { kind: sys.kind, title: animSystemInfo(sys.kind).title, style: sys.style, clips: sys.clips }, `${ch.name}: ${ch.description}`, d.request)
          sys = saveSystem(ctx, { ...applyPlan(sys, data), description: d.request })
          note = `\nPlan: ${data.rationale}`
        }
        return L(
          `Sistem ${sys.id} oluşturuldu: ${sys.name} · ${sys.clips.filter((c) => c.enabled).length} klip · stil "${sys.style}".${note}\nAnimasyon → Sistemler sekmesinde görünür.`,
          `System ${sys.id} created: ${sys.name} · ${sys.clips.filter((c) => c.enabled).length} clips · style "${sys.style}".${note}\nIt shows up under Animation → Systems.`
        )
      }
    }),

    tool({
      name: 'produce_anim_system',
      description: L(
        'Sistemin kliplerini Kimodo ile poz eşleme sırasıyla üretir (önce bekleme/döngüler, sonra geçişler). Arka planda çalışır; list_anim_systems ile izle. keys verilirse yalnızca o klipler (force ile yeniden).',
        "Produces the system's clips with Kimodo in pose-matching order (idle and loops first, then transitions). Runs in the background; follow it with list_anim_systems. With keys only those clips are produced (force regenerates them)."
      ),
      schema: z.object({ systemId: z.string(), keys: z.array(z.string()).optional(), force: z.boolean().optional() }),
      confirm: (d) =>
        L(
          `Animasyon sistemi ${d.systemId} üretilsin mi?${d.keys?.length ? ` (${d.keys.join(', ')})` : ''} Yerel GPU’da uzun sürebilir.`,
          `Produce animation system ${d.systemId}?${d.keys?.length ? ` (${d.keys.join(', ')})` : ''} This can take a long time on the local GPU.`
        ),
      run: async (ctx, d) => {
        const why = kimodoSetupProblem()
        if (why) return why
        const r = produceSystem(ctx, d.systemId, { keys: d.keys, force: d.force })
        return r.clips
          ? `${r.clips} klip ${r.phases} fazda sıraya alındı.`
          : L('Üretilecek eksik klip yok (force ile yeniden üretebilirsin).', 'No missing clips to produce (use force to regenerate).')
      }
    }),

    tool({
      name: 'build_anim_system',
      description: L(
        'Üretilmiş klipleri Unreal’da sisteme dönüştürür: Blend Space (ölçülen hızlarla), Aim Offset (additive), Montage, Pose Search Schema + Database (Motion Matching), döngü bayrakları ve L/R sync marker’lar. Unreal açık olmalı.',
        'Builds the produced clips into a system in Unreal: Blend Space (with measured speeds), Aim Offset (additive), Montage, Pose Search Schema + Database (Motion Matching), loop flags and L/R sync markers. Unreal must be open.'
      ),
      schema: z.object({ systemId: z.string() }),
      confirm: (d) =>
        L(`${d.systemId} Unreal’da kurulsun mu? (mevcut aynı adlı sistem asset’leri yeniden oluşturulur)`, `Build ${d.systemId} in Unreal? (existing system assets with the same names are recreated)`),
      run: async (ctx, d) => {
        const b = await buildSystemInUe(ctx, d.systemId)
        const lines = [...b.errors.map((e) => '✕ ' + e), ...b.notes].join('\n')
        return {
          text: L(`${b.ok ? 'Kuruldu' : 'Sorunlar var'}\n${lines}\nBetik: ${b.script}`, `${b.ok ? 'Built' : 'There are problems'}\n${lines}\nScript: ${b.script}`),
          isError: !b.ok && !b.notes.length
        }
      }
    }),

    tool({
      name: 'list_briefs',
      description: L('Atölye’deki tasarım brief’leri (Brief sohbetinden çıkan tasarımlar ve üretim kitleri).', 'Design briefs in the Workshop (designs and production kits from the brief chat).'),
      schema: z.object({}),
      readOnly: true,
      run: async (ctx) =>
        listBriefs(ctx.dir)
          .map((b) => `${b.id} | ${b.spec.name || b.title} | ${b.spec.kind} | ${b.status} | kit ${b.kit.filter((k) => k.include).length}/${b.kit.length}`)
          .join('\n') || L('Brief yok.', 'No briefs.')
    }),

    tool({
      name: 'get_brief',
      description: L(
        'Bir brief’in tasarım kartı (stil, seviye, bütçe, palet, oyun dünyası) ve üretim kiti.',
        "A brief's design card (style, detail level, budget, palette, game world) and its production kit."
      ),
      schema: z.object({ id: z.string() }),
      readOnly: true,
      run: async (ctx, d) => {
        const b = loadBrief(ctx.dir, d.id)
        if (!b) return { text: L(`Brief bulunamadı: ${d.id}`, `Brief not found: ${d.id}`), isError: true }
        return `${JSON.stringify(b.spec, null, 1)}\n${L('KİT', 'KIT')}:\n${b.kit.map((k) => `${k.include ? '[x]' : '[ ]'} ${k.group}/${k.kind} ${k.name} — ${k.purpose}${k.dynamic ? L(' (dinamik motor sesi)', ' (dynamic engine sound)') : ''}${k.motion ? ` (Kimodo: ${k.motion.prompt})` : ''}`).join('\n')}${b.summary ? `\n${L('ÖZET', 'SUMMARY')}: ${b.summary}` : ''}`
      }
    }),

    tool({
      name: 'kimodo_status',
      description: L('NVIDIA Kimodo animasyon servisinin kurulum adımları ve durumu.', 'Setup steps and status of the NVIDIA Kimodo animation service.'),
      schema: z.object({}),
      readOnly: true,
      run: async () => {
        const s = await kimodoStatus()
        return `${s.healthy ? L('HAZIR', 'READY') : s.running ? L('açılıyor', 'starting') : L('kapalı', 'off')} (${s.backend})${s.model ? ` · ${s.model} ${s.device ?? ''}` : ''}\n${s.steps.map((x) => `${x.done ? '✓' : '✗'} ${x.label}${x.hint ? ` — ${x.hint}` : ''}`).join('\n')}`
      }
    }),

    tool({
      name: 'unreal_status',
      description: L('Açık Unreal Editor örneklerini bulur (Python Remote Execution açık olmalı).', 'Finds open Unreal Editor instances (Python Remote Execution must be on).'),
      schema: z.object({}),
      readOnly: true,
      run: async () => {
        const n = await discoverUe(1500)
        return n.length ? n.map((x) => `${x.projectName} · UE ${x.engineVersion} · ${x.machine} · ${x.nodeId}`).join('\n') : L('Açık Unreal Editor bulunamadı.', 'No open Unreal Editor found.')
      }
    }),

    tool({
      name: 'unreal_python',
      description: L(
        'Açık Unreal Editor’de Python çalıştırır (unreal modülü). Sahne kurma, asset düzenleme, materyal/Niagara/Blueprint işleri, sorgular için. print() çıktısı döner. Değişiklikten önce ne yapacağını açıkla.',
        'Runs Python in the open Unreal Editor (unreal module): setting up scenes, editing assets, material / Niagara / Blueprint work, queries. Returns print() output. Explain what you will do before changing anything.'
      ),
      schema: z.object({ code: z.string().describe(L('Çalıştırılacak Python kodu', 'Python code to run')) }),
      confirm: (d) => L(`Unreal’da şu Python çalıştırılsın mı?\n\n${clip(d.code, 1500)}`, `Run this Python in Unreal?\n\n${clip(d.code, 1500)}`),
      run: async (_ctx, d) => {
        const r = await runInUe(d.code)
        return {
          text: `${r.success ? L('Başarılı', 'Succeeded') : L('HATA', 'ERROR')}\n${clip(r.output, 6000)}${r.result && r.result !== 'None' ? `\n${L('Sonuç', 'Result')}: ${clip(r.result, 2000)}` : ''}`,
          isError: !r.success
        }
      }
    })
  ]
}
