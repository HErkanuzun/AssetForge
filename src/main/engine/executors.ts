// SPDX-License-Identifier: AGPL-3.0-only
// Her node tipinin çalıştırıcısı.
import fs from 'node:fs'
import path from 'node:path'
import { materialVariant } from '../../shared/material'
import type {
  Artifact,
  AssetSpec,
  Bible,
  CategoryRule,
  CollisionMode,
  GeneratedPrompt,
  HarnessRecord,
  Job,
  LlmProvider,
  MeshyResource,
  ParamValue,
  Provenance,
  QAReport,
  VfxBehavior
} from '../../shared/types'
import type { AssetIntake } from '../../shared/skillContracts'
import { assetBaseName, assetSize, parseSizeMeters, safeName } from '../../shared/templates'
import { aspectFromSize, contrastBackground, subjectColors } from '../../shared/quality'
import { layoutOf, uePaths } from '../../shared/ueLayout'
import { ueCollectionPlan } from '../../shared/ueCollections'
import type { UeMetaKey } from '../../shared/ueSearch'
import { isMobile, mobileManifest, MOBILE } from '../../shared/platform'
import { runAssembly, runBlender, runBlenderAnim, runBlenderPbr } from '../integrations/blender'
import { planAssembly, reviewAssembly, RIGGER_GUIDE, toForgePlan, type LlmPlan } from '../agent/assemblyPlanner'
import { loadProject } from '../project'
import { ensureKimodo, kimodoGenerate, type KimodoRequest } from '../integrations/kimodo'
import { buildKimodoRequest, type KimodoSpec } from '../anim/motion'
import { decodeWav, judgeAudio, measureAudio } from '../../shared/audioQa'
import { estimateBpm, loudness, purposeOf, readWav } from '../../shared/audioDsp'
import { castFor, speakerOf } from '../../shared/voices'
import { runMusic, runProcess, runVoiceEleven } from './audioExec'
import { parseBvh } from '../../shared/bvh'
import { judgeMotion, measureMotion } from '../../shared/motionQa'
import { loadMotion, motionInfo, saveMotion, type StoredMotion } from '../anim/store'
import { runInUe, saveDirtyIn } from '../integrations/ue'
import { importScript } from '../integrations/ueImport'
import { exportAssemblyToUe } from './ueAssembly'
import { runFlipbook, runIconRender, runModularKit, runUiPrep } from './image2dExec'
import { buildNiagara } from './ueNiagara'
import { NIAGARA_TEMPLATE } from '../../shared/vfx'
import { assetContext, bibleContext, generatePrompt, reviewAsset } from '../providers/claude'
import { comfyRun, kindOfFile, type ComfyRunOptions } from '../providers/comfyui'
import { runTaskAgent, walk, type AgentEngine } from '../agent/taskAgent'
import { agentPower, isTrusted, needsTrust, trustKey, untrustedError } from '../agent/trust'
import { runProjectSkill, skillRunText } from '../agent/skills'
import { sanitizeFeedback, validateOutputFiles } from './skillValidators'
import { resolveWorkflow } from '../integrations/comfyLibrary'
import { comfyProvenance } from './provenance'
import { runTerrain } from './terrainExec'
import { withComfyServer } from '../integrations/comfyServers'
import { ensureBackend } from '../integrations/backends'
import { gradioRun } from '../providers/gradio'
import { normalizeComfyUrl } from '../../shared/comfyServers'
import { soundEffect } from '../providers/elevenlabs'
import { createTask, downloadModelTask, waitTask, type MeshyTask } from '../providers/meshy'
import { allProviders, getSecret, getSettings, providerKey } from '../settings'
import { openaiImage, openaiSpeech } from '../providers/openaiMedia'
import { httpRun, type HttpKind } from '../providers/httpGeneric'
import { renameGltfAssets } from './gltfNames'
import { downloadTo, ensureDir, fileToDataUri, resourcePath, truncateWords } from '../util'
import { MESHY_TEXTURE_MAX } from '../../shared/nodes'
import { aiLang } from '../../shared/i18n'
import { chatOnlyHost } from '../../shared/aiCatalog'
import { L } from '../../shared/i18n'

export interface ExecCtx {
  job: Job
  nodeId: string
  asset: AssetSpec
  /** Kit üyesi ise ana asset (ör. animasyon → karakter) */
  parent?: AssetSpec
  bible: Bible
  projectDir: string
  dir: string
  feedback: string[]
  /** Aday üretiminde kaçıncı aday (0 = ilk); sabit seed'ler buna göre kaydırılır */
  candidate?: number
  signal: AbortSignal
  log: (m: string) => void
  progress: (p: number) => void
  cost: (c: { usd?: number; credits?: number; chars?: number }) => void
  warn: (m: string) => void
  /** Köken bilgisi (model, workflow, seed); lisans defterine yazılır */
  provenance?: (p: Partial<Provenance>) => void
  /** Denetleyici kaydı (Ajan Görevi); iş kaydına yazılır */
  harness?: (r: HarnessRecord) => void
}

export interface ExecResult {
  outputs: Record<string, Artifact>
  /** retry false: yeniden denemek işe yaramaz (üreticinin ya da hat ayarının sınırı), denemeler boşa harcanmaz */
  qa?: { pass: boolean; feedback: string; retry?: boolean }
}

type Params = Record<string, ParamValue>
type Inputs = Record<string, Artifact | undefined>
export type Executor = (ctx: ExecCtx, params: Params, inputs: Inputs) => Promise<ExecResult>

const str = (v: ParamValue | undefined, d = '') => (v === undefined ? d : String(v))
const num = (v: ParamValue | undefined, d = 0) => (v === undefined || v === '' ? d : Number(v))
const bool = (v: ParamValue | undefined, d = false) => (v === undefined ? d : v === true || v === 'true')

function need<K extends Artifact['kind']>(inputs: Inputs, port: string, kind: K): Extract<Artifact, { kind: K }> {
  const a = inputs[port]
  if (!a) throw new Error(L(`"${port}" girişi bağlı değil veya boş`, `The "${port}" input is not connected or is empty`, `“${port}”输入未连接或为空`))
  if (a.kind !== kind)
    throw new Error(L(`"${port}" girişi ${kind} bekliyor, ${a.kind} geldi`, `The "${port}" input expects ${kind} but got ${a.kind}`, `“${port}”输入需要 ${kind}，但收到的是 ${a.kind}`))
  return a as Extract<Artifact, { kind: K }>
}

function promptOf(inputs: Inputs, port = 'prompt'): GeneratedPrompt | undefined {
  const a = inputs[port]
  return a?.kind === 'prompt' ? a.prompt : undefined
}

/** Asset → Proje Kitabı kategorisi → varsayılan sırasıyla üçgen bütçesi */
function triBudget(ctx: ExecCtx, explicit: number): number {
  if (explicit > 0) return explicit
  if (ctx.asset.triBudget > 0) return ctx.asset.triBudget
  const cat = ctx.bible.categories.find((c) => c.code === ctx.asset.category)
  if (cat?.triBudget) return cat.triBudget
  return ctx.bible.technical.defaultTriBudget
}

function categoryRule(ctx: ExecCtx): CategoryRule | undefined {
  return ctx.bible.categories.find((c) => c.code === ctx.asset.category)
}

/** Kategori → Proje Kitabı doku çözünürlüğü (px) */
export function textureRes(bible: Bible, rule?: CategoryRule): number {
  const r = rule?.textureRes || bible.technical.textureRes || '2k'
  return { '1k': 1024, '2k': 2048, '4k': 4096, '8k': 8192 }[r] ?? 2048
}

/** "0.5, 0.25;0.1" → [0.5, 0.25, 0.1] (yalnız 0-1 arası) */
export function parseLods(text: string): number[] {
  return text
    .split(/[\s,;]+/)
    .map(Number)
    .filter((x) => x > 0 && x < 1)
}

/** Unreal Export: düğüm seçimi → kategori kuralı → türe göre varsayılan. Mobil hedefte Nanite yok, LOD her zaman var */
export function staticMeshSetup(
  params: { lods: string; collision: string; nanite: string },
  rule: CategoryRule | undefined,
  mobile = false
): { lods: number[]; collision: CollisionMode; nanite: boolean } {
  const nanite = !mobile && (params.nanite === 'yes' ? true : params.nanite === 'no' ? false : !!rule?.nanite)
  const collision = (params.collision === 'category' || !params.collision ? rule?.collision || 'auto' : params.collision) as CollisionMode
  const parsed = nanite ? [] : parseLods(rule?.lods?.trim() ? rule.lods : params.lods)
  const lods = mobile && !parsed.length ? MOBILE.lods : parsed
  return { lods, collision, nanite }
}

function localPath(ctx: ExecCtx, v: ParamValue | undefined): string {
  const file = str(v).trim().replace(/^"|"$/g, '').replaceAll('{id}', ctx.asset.id)
  if (!file) throw new Error(L('Dosya yolu boş', 'File path is empty', '文件路径为空'))
  if (!fs.existsSync(file)) throw new Error(L(`Dosya bulunamadı: ${file}`, `File not found: ${file}`, `找不到文件：${file}`))
  return file
}

function poseFor(param: string, prompt?: GeneratedPrompt): string | undefined {
  if (param === 'auto') return prompt && prompt.pose !== 'none' ? prompt.pose : undefined
  return param || undefined
}

async function meshyRun(ctx: ExecCtx, resource: MeshyResource, body: Record<string, unknown>, from: number, to: number): Promise<MeshyTask> {
  const id = await createTask(resource, body, ctx.signal)
  ctx.log(L(`Meshy ${resource} görevi: ${id}`, `Meshy ${resource} task: ${id}`, `Meshy ${resource} 任务：${id}`))
  let lastNote = ''
  const task = await waitTask(
    resource,
    id,
    (p, note) => {
      ctx.progress(from + ((to - from) * p) / 100)
      if (note !== lastNote) ctx.log(`Meshy: ${note}`)
      lastNote = note
    },
    ctx.signal
  )
  ctx.cost({ credits: task.consumed_credits ?? 0 })
  return task
}

const TEXTURE_ROLES: Record<string, string> = {
  basecolor: 'BaseColor',
  albedo: 'BaseColor',
  normal: 'Normal',
  roughness: 'Roughness',
  metallic: 'Metallic',
  orm: 'ORM',
  ao: 'AO',
  emissive: 'Emissive',
  opacity: 'Opacity'
}

/** Model dosyasıyla aynı adı taşıyan dokular: <ad>_BaseColor.png ya da T_<ad>_Roughness.png → { BaseColor, Roughness… } */
export function siblingTextures(file: string): Record<string, string> {
  const dir = path.dirname(file)
  const base = path.basename(file, path.extname(file)).toLowerCase()
  const out: Record<string, string> = {}
  let names: string[] = []
  try {
    names = fs.readdirSync(dir)
  } catch {
    return out
  }
  for (const f of names) {
    const m = /^(?:t_)?(.+)_([a-z]+)\.(png|jpe?g|tga)$/i.exec(f)
    const role = m && TEXTURE_ROLES[m[2].toLowerCase()]
    if (role && m[1].toLowerCase() === base && !out[role]) out[role] = path.join(dir, f)
  }
  return out
}

/** Meshy'ye giden doku metni: sınırı aşarsa kelime sınırında kısaltılır (yoksa Meshy 400 verir ve krediler boşa gider) */
export function meshyTexture(s: string | undefined, log?: (m: string) => void): string | undefined {
  if (!s) return undefined
  if (s.length <= MESHY_TEXTURE_MAX) return s
  log?.(
    L(
      `Doku promptu ${s.length} karakter; Meshy sınırı için ${MESHY_TEXTURE_MAX} karaktere kısaltıldı`,
      `The texture prompt was ${s.length} characters; shortened to ${MESHY_TEXTURE_MAX} for Meshy's limit`,
      `纹理提示词长度为 ${s.length} 个字符，已按 Meshy 的限制缩短到 ${MESHY_TEXTURE_MAX} 个字符`
    )
  )
  return truncateWords(s, MESHY_TEXTURE_MAX)
}

function modelSource(m: Extract<Artifact, { kind: 'model' }>): Record<string, unknown> {
  if (m.meshyTaskId) return { input_task_id: m.meshyTaskId }
  const file = m.glb ?? m.file
  const size = fs.statSync(file).size
  if (size > 95 * 1024 * 1024)
    throw new Error(L('Model 100 MB üstünde; Meshy data URI sınırı aşılıyor', 'The model is over 100 MB; it exceeds the Meshy data URI limit', '模型超过 100 MB，超出了 Meshy 的数据 URI 限制'))
  return { model_url: fileToDataUri(file) }
}

function clampPoly(model: string, n: number): number {
  if (model === 'meshy-t2') return Math.min(15000, Math.max(100, n))
  if (model === 'meshy-t2.5') return Math.min(30000, Math.max(100, n))
  return Math.min(300000, Math.max(100, n))
}

async function modelArtifact(ctx: ExecCtx, task: MeshyTask, resource: MeshyResource, textured: boolean): Promise<Artifact> {
  const base = assetBaseName(ctx.asset)
  const d = await downloadModelTask(task, ctx.dir, base, ctx.signal)
  const file = d.glb ?? d.fbx
  if (!file) throw new Error(L('Meshy görevi model dosyası döndürmedi', 'The Meshy task returned no model file', 'Meshy 任务未返回模型文件'))
  return { kind: 'model', file, glb: d.glb, meshyTaskId: task.id, meshyResource: resource, thumbnail: d.thumbnail, textures: d.textures, textured }
}

/** Düğümdeki workflow → Ayarlardaki varsayılan → yerleşik SDXL şablonu */
/** İndirilen dosyaları türlerine göre hat çıktılarına çevirir; BVH gerekirse Blender ile FBX'e dönüştürülür */
async function mediaOutputs(ctx: ExecCtx, f: Record<'image' | 'model' | 'audio' | 'anim', string[]>, want: { seconds?: number; loop?: boolean }): Promise<Record<string, Artifact>> {
  const s = getSettings()
  const base = assetBaseName(ctx.asset)
  const seconds = want.seconds
  const pr = { loop: want.loop }
  const outputs: Record<string, Artifact> = {}
  if (f.image.length) outputs.image = { kind: 'image', files: f.image }
  const mesh = f.model.find((x) => x.endsWith('.glb')) ?? f.model[0]
  if (mesh) outputs.model = { kind: 'model', file: mesh, glb: mesh.endsWith('.glb') ? mesh : undefined, thumbnail: f.image[0] }
  if (f.audio.length) outputs.audio = { kind: 'audio', files: f.audio, target: seconds ? { seconds, loop: pr?.loop } : undefined }
  const bvh = f.anim.find((x) => x.endsWith('.bvh'))
  let fbx = f.anim.find((x) => x.endsWith('.fbx'))
  if (bvh || fbx) {
    const clip = `AS_${base}`
    const rootMotion = ctx.asset.extra['RootMotion'] || 'root'
    let seconds = 0
    if (bvh) {
      const b = parseBvh(fs.readFileSync(bvh, 'utf8'))
      seconds = Math.round(b.frames * b.frameTime * 100) / 100
      ctx.log(`BVH: ${b.frames} kare, ${seconds} sn`)
    }
    if (!fbx && bvh) {
      if (!s.blenderPath)
        throw new Error(
          L(
            'BVH’yi Unreal’a aktarmak için FBX’e çevirmek gerekiyor; Ayarlar → Yerel araçlar’dan Blender yolunu girin',
            'The BVH has to be converted to FBX for Unreal; set the Blender path under Settings → Local tools',
            '将 BVH 导入 Unreal 前需要先转换为 FBX。请在“设置 → 本地工具”中设置 Blender 路径。'
          )
        )
      const a = await runBlenderAnim({ blenderPath: s.blenderPath, bvh, out: path.join(ctx.dir, `${clip}.fbx`), rootMotion, log: ctx.log, signal: ctx.signal })
      fbx = a.file
      seconds = a.duration
    }
    outputs.anim = { kind: 'animation', clip, bvh: bvh ?? '', fbx: fbx!, seconds, rootMotion, loop: pr?.loop }
  }
  return outputs
}

/** Düğümde seçilen OpenAI uyumlu sağlayıcı; boşsa ilk OpenAI uyumlu kayıt */
function openaiProvider(id: string): LlmProvider {
  const list = getSettings().llmProviders.filter((x) => x.kind === 'openai')
  // Seçim yoksa yalnızca sohbet sunan uçlar (Gemini, Grok, OpenRouter …) varsayılan olmaz: görsel / ses isteği onlara gitmesin
  const found = id ? list.find((x) => x.id === id) : (list.find((x) => !chatOnlyHost(x.baseUrl)) ?? list[0])
  if (found) return found
  throw new Error(
    id
      ? L(
          'Seçilen OpenAI uyumlu sağlayıcı artık yok; düğümde başka bir sağlayıcı seçin',
          'The selected OpenAI-compatible provider no longer exists; pick another provider on the node',
          '所选的 OpenAI 兼容服务商已不存在，请在节点上选择其他服务商'
        )
      : L(
          'OpenAI uyumlu sağlayıcı yok. Ayarlar → Yapay zeka modelleri’nden ekleyin (ör. OpenAI: https://api.openai.com/v1, yerel Kokoro: http://127.0.0.1:8880/v1)',
          'No OpenAI-compatible provider. Add one under Settings → AI models (e.g. OpenAI: https://api.openai.com/v1, local Kokoro: http://127.0.0.1:8880/v1)',
          '没有配置 OpenAI 兼容服务商。请在“设置 → AI 模型”中添加，例如 OpenAI（https://api.openai.com/v1）或本地 Kokoro（http://127.0.0.1:8880/v1）。'
        )
  )
}

/** Workflow'u kitaplıktan bulur, uygun ComfyUI sunucusunu seçer ve işi orada çalıştırır */
async function runComfy(ctx: ExecCtx, p: Params, opts: Omit<ComfyRunOptions, 'url' | 'token' | 'apiKey' | 'workflowPath' | 'log' | 'warn' | 'signal'>) {
  const wf = resolveWorkflow(str(p.workflow))
  ctx.log(`Workflow: ${wf.name}`)
  ctx.provenance?.({ ...comfyProvenance(wf), seed: typeof opts.values?.seed === 'number' ? opts.values.seed : undefined })
  return withComfyServer({ choice: str(p.server), workflowServer: wf.serverId, workflowPath: wf.path, log: ctx.log, warn: ctx.warn, signal: ctx.signal }, (srv) =>
    comfyRun({ ...opts, url: srv.url, token: srv.token, apiKey: getSecret('comfy'), workflowPath: wf.path, log: ctx.log, warn: ctx.warn, signal: ctx.signal })
  )
}

/** -1 = her çalıştırmada yeni; sabit seed kalite döngüsünde her denemede kaydırılır */
function comfySeed(ctx: ExecCtx, p: Params): number {
  const fixed = num(p.seed, -1)
  return fixed >= 0 ? fixed + ctx.feedback.length * 7919 + (ctx.candidate ?? 0) * 104729 : Math.floor(Math.random() * 2 ** 31)
}

// ---------------------------------------------------------------------------

/** Mesh ölçümlerinden uyarılar (puanı düşürmez; görsel inceleme ve kullanıcı için) */
export function meshWarnings(s: NonNullable<Extract<Artifact, { kind: 'model' }>['stats']>, targetDensity: number): string[] {
  const out: string[] = []
  if ((s.uvOverlap ?? 0) > 0.15)
    out.push(
      L(
        `UV’lerin %${Math.round((s.uvOverlap ?? 0) * 100)}'i üst üste biniyor: dokuda tekrar eden lekeler ve ışık haritası hataları olabilir`,
        `${Math.round((s.uvOverlap ?? 0) * 100)}% of the UVs overlap: there may be repeated blotches in the texture and lightmap errors`,
        `${Math.round((s.uvOverlap ?? 0) * 100)}% 的 UV 存在重叠：纹理中可能出现重复斑块，并导致光照贴图错误`
      )
    )
  if (s.uvCoverage !== undefined && s.hasUV && s.uvCoverage < 0.25)
    out.push(
      L(
        `UV alanı dokunun yalnızca %${Math.round(s.uvCoverage * 100)}'ini kullanıyor: doku çözünürlüğü boşa gidiyor`,
        `The UVs use only ${Math.round(s.uvCoverage * 100)}% of the texture: texture resolution is wasted`,
        `UV 只使用了纹理的 ${Math.round(s.uvCoverage * 100)}%：浪费了纹理分辨率`
      )
    )
  if (targetDensity > 0 && s.texelDensity && s.texelDensity < targetDensity / 2)
    out.push(
      L(
        `Texel yoğunluğu düşük: ${s.texelDensity} px/m (hedef ${targetDensity}); yakından bulanık görünür`,
        `Low texel density: ${s.texelDensity} px/m (target ${targetDensity}); looks blurry up close`,
        `纹素密度偏低：${s.texelDensity} px/m（目标 ${targetDensity}），近距离观看会模糊`
      )
    )
  if ((s.nonManifoldEdges ?? 0) > 50)
    out.push(
      L(
        `${s.nonManifoldEdges} manifold olmayan kenar: gölge ve Nanite hatası çıkarabilir`,
        `${s.nonManifoldEdges} non-manifold edges: may cause shadow and Nanite errors`,
        `${s.nonManifoldEdges} 条非流形边：可能导致阴影和 Nanite 错误`
      )
    )
  return out
}

function writeReport(ctx: ExecCtx, report: QAReport): void {
  fs.writeFileSync(path.join(ctx.dir, `qa_report_${Date.now()}.json`), JSON.stringify(report, null, 2))
  ctx.log(
    L(
      `Puan ${report.score}/10 → ${report.pass ? 'GEÇTİ' : 'KALDI'}: ${report.summary}`,
      `Score ${report.score}/10 → ${report.pass ? 'PASSED' : 'FAILED'}: ${report.summary}`,
      `得分 ${report.score}/10 → ${report.pass ? '通过' : '未通过'}：${report.summary}`
    )
  )
  for (const t of report.technical ?? []) ctx.log(`  · ${t}`)
  for (const i of report.issues) ctx.log(`  • ${i}`)
}

/** Animasyon: BVH'den ayak kayması, zemine girme, titreme + sistem klibinin hedef hız/yön/dönüşü */
function reviewAnimation(ctx: ExecCtx, subject: Extract<Artifact, { kind: 'animation' }>, minScore: number): ExecResult {
  let spec: KimodoSpec | null = null
  try {
    spec = ctx.asset.extra['KimodoSpec'] ? (JSON.parse(ctx.asset.extra['KimodoSpec']) as KimodoSpec) : null
  } catch {
    spec = null
  }
  if (!subject.bvh || !fs.existsSync(subject.bvh)) {
    ctx.log(
      L(
        'Animasyonun BVH dosyası yok (yalnızca FBX); hareket ölçülemedi, kontrol atlandı',
        'The animation has no BVH file (FBX only); motion could not be measured, check skipped',
        '动画没有 BVH 文件（仅 FBX），无法测量运动，已跳过检查'
      )
    )
    return { outputs: { subject }, qa: { pass: true, feedback: '' } }
  }
  const measured = subject.motion?.measured
  const metrics = measureMotion(parseBvh(fs.readFileSync(subject.bvh, 'utf8')))
  const qa = judgeMotion(
    metrics,
    {
      ...(spec && measured
        ? {
            speed: Math.round(((spec.speed + (spec.speedEnd ?? spec.speed)) / 2) * 100) / 100,
            measuredSpeed: measured.speed,
            direction: spec.speed > 0.2 ? spec.moveDir : undefined,
            measuredDirection: measured.direction,
            turn: spec.turn,
            measuredTurn: measured.turn
          }
        : {}),
      loopCost: subject.motion?.loop?.cost,
      stationary: spec ? spec.role === 'idle' || spec.role === 'aim' : false
    },
    minScore
  )
  const report: QAReport = {
    score: qa.score,
    pass: qa.pass,
    issues: qa.issues,
    strengths: qa.issues.length ? [] : [L('Ayaklar yerde sabit, hareket akıcı', 'Feet planted, motion smooth', '双脚贴地，动作流畅')],
    prompt_fix: qa.promptFix,
    summary: qa.issues.length ? qa.issues[0] : L('Hareket teknik kontrolleri geçti', 'Motion passed the technical checks', '动作通过技术检查'),
    technical: qa.technical
  }
  writeReport(ctx, report)
  return { outputs: { subject, report: { kind: 'report', report } }, qa: { pass: qa.pass, feedback: qa.promptFix } }
}

/** Ses: her dosyada sessizlik, kırpılma, seviye, baş boşluğu, süre ve döngü dikişi */
function reviewAudio(ctx: ExecCtx, subject: Extract<Artifact, { kind: 'audio' | 'audioset' | 'musicset' }>, minScore: number): ExecResult {
  const files = subject.kind === 'audio' ? subject.files : subject.kind === 'musicset' ? subject.states.map((s) => s.file) : subject.layers.map((l) => l.file)
  const technical: string[] = []
  const issues: string[] = []
  const fixes = new Set<string>()
  const scores: number[] = []
  let skipped = 0
  for (const f of files) {
    const pcm = f.toLowerCase().endsWith('.wav') ? decodeWav(fs.readFileSync(f)) : null
    if (!pcm) {
      skipped++
      continue
    }
    const r = judgeAudio(path.basename(f), measureAudio(pcm), subject.target)
    scores.push(r.score)
    technical.push(...r.technical)
    const full = readWav(fs.readFileSync(f))
    if (full) {
      const lu = loudness(full)
      if (Number.isFinite(lu)) technical.push(`${path.basename(f)}: ${lu.toFixed(1)} LUFS`)
      const meta = subject.kind === 'audioset' ? undefined : subject.meta
      if (subject.kind === 'musicset' || meta?.purpose === 'music' || ctx.asset.kind === 'music') {
        const b = meta?.bpm ? { bpm: meta.bpm, confidence: 1 } : estimateBpm(full)
        if (b.bpm) technical.push(`${path.basename(f)}: ~${b.bpm} BPM`)
      }
    }
    issues.push(...r.issues)
    for (const x of r.fixes) fixes.add(x)
  }
  if (skipped)
    technical.push(
      L(
        `${skipped} dosya WAV değil (ör. MP3); ölçülmedi. Ayarlar → Genel ve proje’den PCM biçimini seçersen hepsi incelenir.`,
        `${skipped} files are not WAV (e.g. MP3) and were not measured. Pick the PCM format under Settings → General and project to check them all.`,
        `有 ${skipped} 个文件为 MP3 等非 WAV 格式，未参与测量。请在“设置 → 常规与项目”中选择 PCM 格式，以检查所有文件。`
      )
    )
  // Varyasyonlu SFX'te en iyi dosya, motor katmanlarında en kötü katman belirleyicidir (hepsi kullanılır)
  const score = scores.length ? (subject.kind === 'audioset' || subject.kind === 'musicset' ? Math.min(...scores) : Math.max(...scores)) : 10
  const pass = score >= minScore
  const report: QAReport = {
    score,
    pass,
    issues,
    strengths: issues.length ? [] : [L('Seviye, süre ve dikişler temiz', 'Level, duration and seams are clean', '电平、时长和接缝都很干净')],
    prompt_fix: [...fixes].join(', '),
    summary: !scores.length ? 'Ölçülebilir WAV dosyası yok' : issues.length ? issues[0] : L('Ses teknik kontrolleri geçti', 'Audio passed the technical checks', '音频通过技术检查'),
    technical
  }
  writeReport(ctx, report)
  return { outputs: { subject, report: { kind: 'report', report } }, qa: { pass, feedback: report.prompt_fix } }
}

const executors: Record<string, Executor> = {
  'asset.input': async (ctx) => ({ outputs: { asset: { kind: 'asset', asset: ctx.asset } } }),

  'model.file': async (ctx, p) => {
    const file = localPath(ctx, p.file)
    const ext = path.extname(file).toLowerCase()
    if (!['.glb', '.gltf', '.fbx', '.obj'].includes(ext)) throw new Error(L(`Desteklenmeyen model formatı: ${ext}`, `Unsupported model format: ${ext}`, `不支持的模型格式：${ext}`))
    ctx.log(`Yerel model: ${file}`)
    // Yanındaki dokular (ör. önceki bir Meshy çıktısı: T_<ad>_BaseColor.png…) Unreal malzemesine gitsin; yoksa
    // Unreal FBX'teki eski Phong malzemesini kurar, pürüzlülük kaybolur
    const textures = siblingTextures(file)
    if (Object.keys(textures).length) ctx.log(L(`Dokular: ${Object.keys(textures).join(', ')}`, `Textures: ${Object.keys(textures).join(', ')}`, `纹理：${Object.keys(textures).join(', ')}`))
    return { outputs: { model: { kind: 'model', file, glb: ext === '.glb' ? file : undefined, rigged: bool(p.rigged), textured: true, textures } } }
  },

  'image.file': async (ctx, p) => {
    const file = localPath(ctx, p.file)
    ctx.log(L(`Yerel görsel: ${file}`, `Local image: ${file}`, `本地图像：${file}`))
    return { outputs: { image: { kind: 'image', files: [file] } } }
  },

  'prompt.generate': async (ctx, p) => {
    const { data, usd } = await generatePrompt({
      bible: ctx.bible,
      asset: ctx.asset,
      targetId: str(p.target, 'meshy_text3d'),
      extra: str(p.extra),
      feedback: ctx.feedback
    })
    ctx.cost({ usd })
    ctx.log(`Prompt (${data.prompt.length} kr): ${data.prompt}`)
    if (data.texture_prompt) ctx.log(`Doku promptu: ${data.texture_prompt}`)
    if (data.negative_prompt) ctx.log(`Negatif: ${data.negative_prompt}`)
    ctx.log(L(`Gerekçe: ${data.rationale}`, `Rationale: ${data.rationale}`, `理由：${data.rationale}`))
    fs.writeFileSync(path.join(ctx.dir, 'prompt.json'), JSON.stringify(data, null, 2))
    return { outputs: { prompt: { kind: 'prompt', prompt: data } } }
  },

  'image.meshy': async (ctx, p, inputs) => {
    const pr = need(inputs, 'prompt', 'prompt').prompt
    const multi = bool(p.multi_view)
    const pose = poseFor(str(p.pose_mode, 'auto'), pr)
    const aspect = str(p.aspect_ratio, 'auto') === 'auto' ? aspectFromSize(assetSize(ctx.asset)) : str(p.aspect_ratio, '1:1')
    // Zemin nesneye zıt renkte: aynı tonda olunca arka plan temizliği yüzeyleri de siliyordu (delikli paneller)
    const bg = contrastBackground(subjectColors(ctx.asset, ctx.bible.palette))
    const bgLine = `Background: plain seamless ${bg.name} (${bg.hex}), clearly separated from the object; every surface of the object is solid.`
    const prompt = `${pr.prompt.slice(0, Math.max(200, 1500 - bgLine.length - 1))}
${bgLine}`
    if (!multi) ctx.log(L(`En-boy ${aspect} · zemin ${bg.hex}`, `Aspect ${aspect} · background ${bg.hex}`, `宽高比 ${aspect} · 背景 ${bg.hex}`))
    const task = await meshyRun(
      ctx,
      'text-to-image',
      {
        ai_model: str(p.ai_model, 'nano-banana-2'),
        prompt,
        ...(multi ? { generate_multi_view: true } : { aspect_ratio: aspect }),
        pose_mode: pose,
        remove_background: bool(p.remove_background, true)
      },
      0,
      95
    )
    const urls = task.image_urls ?? []
    if (!urls.length) throw new Error(L('Meshy görsel döndürmedi', 'Meshy returned no image', 'Meshy 未返回图像'))
    const base = assetBaseName(ctx.asset)
    const files: string[] = []
    for (const [i, u] of urls.entries()) files.push(await downloadTo(u, path.join(ctx.dir, `${base}_ref_${i + 1}.png`), ctx.signal))
    return { outputs: { image: { kind: 'image', files, meshyTaskId: task.id, meshyResource: 'text-to-image' } } }
  },

  'image.comfyui': async (ctx, p, inputs) => {
    const pr = need(inputs, 'prompt', 'prompt').prompt
    const r = await runComfy(ctx, p, {
      values: { prompt: pr.prompt, negative: pr.negative_prompt, seed: comfySeed(ctx, p) },
      outDir: ctx.dir,
      baseName: assetBaseName(ctx.asset),
      progress: ctx.progress
    })
    if (!r.files.image.length)
      throw new Error(
        L(
          'ComfyUI görsel döndürmedi (workflow’da Save Image düğümü var mı?)',
          'ComfyUI returned no image (does the workflow have a Save Image node?)',
          'ComfyUI 未返回图像（工作流中是否有 Save Image 节点？）'
        )
      )
    return { outputs: { image: { kind: 'image', files: r.files.image } } }
  },

  'gradio.app': async (ctx, p, inputs) => {
    const pr = promptOf(inputs)
    const text = pr?.prompt || str(p.text).trim() || undefined
    const backend = str(p.backend).trim()
    const url = backend ? await ensureBackend(backend, ctx.log, ctx.signal) : normalizeComfyUrl(str(p.url))
    if (!url)
      throw new Error(
        L('Gradio Uygulaması: bir özel arka uç seçin ya da uygulamanın adresini girin', 'Gradio App: pick a custom backend or enter the app’s address', 'Gradio App：请选择自定义后端，或输入应用地址')
      )
    let overrides: Record<string, unknown> | undefined
    if (str(p.values).trim()) {
      try {
        overrides = JSON.parse(str(p.values)) as Record<string, unknown>
      } catch (e) {
        throw new Error(
          L(`“Sabit değerler” geçerli JSON değil: ${(e as Error).message}`, `“Fixed values” is not valid JSON: ${(e as Error).message}`, `“固定值”不是有效的 JSON：${(e as Error).message}`),
          { cause: e }
        )
      }
    }
    const img = inputs.image
    const model = inputs.model
    const audio = inputs.audio
    const seconds = pr?.duration_seconds || num(p.seconds, 0) || undefined
    // Hugging Face Space'leri için kayıtlı HF token'ı (özel Space'ler ve kota)
    const token = /\.hf\.space$/i.test(new URL(url).hostname) ? getSecret('huggingface') : undefined
    const r = await gradioRun({
      url,
      token,
      endpoint: str(p.endpoint),
      values: { prompt: text, negative: pr?.negative_prompt || undefined, seed: comfySeed(ctx, p), seconds },
      uploads: {
        image: img?.kind === 'image' ? img.files[0] : undefined,
        model: model?.kind === 'model' ? (model.glb ?? model.file) : undefined,
        audio: audio?.kind === 'audio' ? audio.files[0] : undefined
      },
      overrides,
      outDir: ctx.dir,
      baseName: assetBaseName(ctx.asset),
      log: ctx.log,
      warn: ctx.warn,
      progress: ctx.progress,
      signal: ctx.signal,
      timeoutMin: num(p.timeout, 30)
    })
    const outputs: Record<string, Artifact> = {}
    const f = r.files
    if (f.image.length) outputs.image = { kind: 'image', files: f.image }
    const mesh = f.model.find((x) => x.endsWith('.glb')) ?? f.model[0]
    if (mesh) outputs.model = { kind: 'model', file: mesh, glb: mesh.endsWith('.glb') ? mesh : undefined, thumbnail: f.image[0] }
    if (f.audio.length) outputs.audio = { kind: 'audio', files: f.audio, target: seconds ? { seconds, loop: pr?.loop } : undefined }
    if (!Object.keys(outputs).length)
      throw new Error(
        L('Gradio uygulaması görsel, model ya da ses döndürmedi', 'The Gradio app returned no image, model or sound', 'Gradio 应用没有返回图像、模型或声音') +
          (r.text.length ? L(` (metin: ${r.text[0].slice(0, 120)})`, ` (text: ${r.text[0].slice(0, 120)})`, `（文本：${r.text[0].slice(0, 120)}）`) : '')
      )
    return { outputs }
  },

  'comfy.workflow': async (ctx, p, inputs) => {
    const pr = promptOf(inputs)
    const text = pr?.prompt || str(p.text).trim() || undefined
    const img = inputs.image
    const model = inputs.model
    const audio = inputs.audio
    const seconds = pr?.duration_seconds || num(p.seconds, 0) || undefined
    const base = assetBaseName(ctx.asset)
    const r = await runComfy(ctx, p, {
      values: { prompt: text, negative: pr?.negative_prompt || undefined, seed: comfySeed(ctx, p), seconds },
      uploads: {
        image: img?.kind === 'image' ? img.files[0] : undefined,
        model: model?.kind === 'model' ? (model.glb ?? model.file) : undefined,
        audio: audio?.kind === 'audio' ? audio.files[0] : undefined
      },
      outDir: ctx.dir,
      baseName: base,
      progress: (v) => ctx.progress(Math.min(90, v * 0.9)),
      timeoutMin: num(p.timeout, 30)
    })
    if (r.skipped.length) ctx.log(L(`Tanınmayan çıktılar atlandı: ${r.skipped.join(', ')}`, `Unrecognized outputs skipped: ${r.skipped.join(', ')}`, `已跳过无法识别的输出：${r.skipped.join(', ')}`))
    const f = r.files
    const outputs = await mediaOutputs(ctx, f, { seconds, loop: pr?.loop })
    if (!Object.keys(outputs).length)
      throw new Error(
        L(
          'ComfyUI çıktı vermedi. Workflow’da Save Image / Save Audio / Save 3D gibi bir kaydetme düğümü olmalı.',
          'ComfyUI gave no output. The workflow needs a save node such as Save Image / Save Audio / Save 3D.',
          'ComfyUI 没有产生输出。工作流中需要包含 Save Image、Save Audio 或 Save 3D 之类的保存节点。'
        )
      )
    ctx.log(
      L('Çıktılar: ', 'Outputs: ', '输出：') +
        Object.entries(f)
          .filter(([, v]) => v.length)
          .map(([k, v]) => `${k} ×${v.length}`)
          .join(', ')
    )
    ctx.progress(100)
    return { outputs }
  },

  'image.openai': async (ctx, p, inputs) => {
    const pr = need(inputs, 'prompt', 'prompt').prompt
    const provider = openaiProvider(str(p.provider))
    const src = inputs.image?.kind === 'image' ? inputs.image.files[0] : undefined
    const model = str(p.model).trim() || 'gpt-image-1'
    ctx.log(
      L(
        `${provider.name} · ${model}${src ? ' · görselden düzenleme' : ''}`,
        `${provider.name} · ${model}${src ? ' · edit from image' : ''}`,
        `${provider.name} · ${model}${src ? ' · 基于图像编辑' : ''}`
      )
    )
    ctx.progress(10)
    const files = await openaiImage({
      provider,
      model,
      prompt: pr.prompt,
      image: src,
      n: num(p.n, 1),
      size: str(p.size) || undefined,
      quality: str(p.quality) || undefined,
      outDir: ctx.dir,
      baseName: assetBaseName(ctx.asset),
      signal: ctx.signal
    })
    ctx.progress(100)
    return { outputs: { image: { kind: 'image', files } } }
  },

  'audio.speech': async (ctx, p, inputs) => {
    const pr = promptOf(inputs)
    const text = (pr?.prompt || str(p.text)).trim()
    if (!text)
      throw new Error(
        L(
          'Seslendirilecek metin yok: Prompt Motoru’nu (Ses Satırı hedefi) bağlayın ya da “Metin” alanını doldurun',
          'No text to voice: connect the Prompt Engine (Voice Line target) or fill in the “Text” field',
          '没有可配音的文本：请连接提示词引擎（语音台词目标），或填写“文本”字段'
        )
      )
    const provider = openaiProvider(str(p.provider))
    const format = str(p.format) || 'wav'
    const cast = bool(p.use_cast, true) ? castFor(ctx.bible, ctx.asset, ctx.parent, 'openai') : undefined
    const model = cast?.model || str(p.model).trim() || 'gpt-4o-mini-tts'
    const voice = cast?.voice || str(p.voice).trim() || 'alloy'
    const character = speakerOf(ctx.asset, ctx.parent)
    ctx.log(`${provider.name} · ${model} · ${voice}${cast ? ` (ses kadrosu: ${cast.character})` : ''}: “${text.slice(0, 80)}${text.length > 80 ? '…' : ''}”`)
    ctx.progress(10)
    const file = await openaiSpeech({
      provider,
      model,
      voice,
      text,
      format,
      speed: num(p.speed, 1),
      instructions: [cast?.instructions, str(p.instructions)].filter(Boolean).join('. '),
      out: path.join(ctx.dir, `${assetBaseName(ctx.asset)}.${format}`),
      signal: ctx.signal
    })
    ctx.progress(100)
    return { outputs: { audio: { kind: 'audio', files: [file], meta: { purpose: 'voice', text, character: character || undefined } } } }
  },

  'http.request': async (ctx, p, inputs) => {
    const pr = promptOf(inputs)
    const kind = (['image', 'model', 'audio', 'anim'].includes(str(p.output)) ? str(p.output) : 'model') as HttpKind
    const img = inputs.image?.kind === 'image' ? inputs.image.files[0] : undefined
    const model = inputs.model?.kind === 'model' ? (inputs.model.glb ?? inputs.model.file) : undefined
    const audio = inputs.audio?.kind === 'audio' ? inputs.audio.files[0] : undefined
    const tpl = `${str(p.url)}\n${str(p.headers)}\n${str(p.body)}\n${str(p.poll_url)}`
    // Büyük dosyalar yalnızca şablonda istendiyse base64'e çevrilir
    const b64 = (f: string | undefined, name: string) => (f && tpl.includes(name) ? fs.readFileSync(f).toString('base64') : undefined)
    const seconds = pr?.duration_seconds || undefined
    const authId = str(p.auth)
    const authProvider = authId ? allProviders().find((x) => x.id === authId) : undefined
    if (authId && !authProvider)
      ctx.warn(
        L(`Kimlik sağlayıcısı bulunamadı (${authId}); anahtarsız gönderiliyor`, `Credentials provider not found (${authId}); sending without a key`, `未找到凭据服务商（${authId}），将不使用密钥发送`)
      )
    const files = await httpRun({
      method: str(p.method) === 'GET' ? 'GET' : 'POST',
      url: str(p.url),
      headers: str(p.headers),
      token: authProvider ? providerKey(authProvider) : undefined,
      bodyType: (['json', 'multipart', 'none'].includes(str(p.body_type)) ? str(p.body_type) : 'json') as 'json' | 'multipart' | 'none',
      body: str(p.body),
      values: {
        PROMPT: pr?.prompt ?? '',
        NEGATIVE: pr?.negative_prompt ?? '',
        SEED: comfySeed(ctx, p),
        SECONDS: seconds ?? '',
        ASSET: ctx.asset.name,
        IMAGE_B64: b64(img, 'IMAGE_B64'),
        IMAGE_DATA_URI: img && tpl.includes('IMAGE_DATA_URI') ? fileToDataUri(img) : undefined,
        AUDIO_B64: b64(audio, 'AUDIO_B64'),
        MODEL_B64: b64(model, 'MODEL_B64')
      },
      files: { image: img, model, audio },
      kind,
      resultPath: str(p.result_path),
      idPath: str(p.id_path),
      pollUrl: str(p.poll_url),
      statusPath: str(p.status_path),
      doneValues: str(p.done_values),
      timeoutMin: num(p.timeout, 30),
      outDir: ctx.dir,
      baseName: assetBaseName(ctx.asset),
      log: ctx.log,
      signal: ctx.signal
    })
    ctx.log(
      L(`İndirildi: ${files.map((f) => path.basename(f)).join(', ')}`, `Downloaded: ${files.map((f) => path.basename(f)).join(', ')}`, `已下载：${files.map((f) => path.basename(f)).join(', ')}`)
    )
    const byKind: Record<HttpKind, string[]> = { image: [], model: [], audio: [], anim: [] }
    byKind[kind] = files
    const outputs = await mediaOutputs(ctx, byKind, { seconds, loop: pr?.loop })
    ctx.progress(100)
    return { outputs }
  },

  'agent.task': async (ctx, p, inputs) => {
    const base = assetBaseName(ctx.asset)
    const expect = str(p.expect, 'model')
    const pr = promptOf(inputs)
    const task = str(p.task).trim().replaceAll('{asset}', ctx.asset.name)
    if (!task && !pr)
      throw new Error(
        L(
          'Görev boş: düğümün "Görev" alanına ne yapacağını yaz ya da bir Prompt bağla',
          'The task is empty: write what to do in the node’s "Task" field or connect a Prompt',
          '任务为空：请在节点的“任务”字段中填写要求，或连接一个提示词'
        )
      )

    // Denetleyici 1: onay sormadan dış araç / terminal yalnızca bu bilgisayarda bu içerik için izin verilmişse
    const servers = getSettings().mcpServers
    const power = agentPower(p, servers)
    if (needsTrust(power) && !isTrusted(trustKey(ctx.projectDir, p, servers))) throw untrustedError(power)
    const record: HarnessRecord = { policy: needsTrust(power) ? 'granted' : 'not-needed', servers: power.servers.map((s) => s.name), shell: power.shell }
    ctx.harness?.(record)

    // Denetleyici 2 (isteğe bağlı): ön kontrol becerisi. Brief üretime hazır değilse pahalı ajan hiç çalışmaz.
    let intake: AssetIntake | undefined
    const skillId = str(p.skill)
    if (skillId) {
      if (skillId !== 'asset-intake')
        throw new Error(
          L(`Bu düğümde ön kontrol olarak kullanılamayan beceri: ${skillId}`, `This skill cannot be used as a pre-check in this node: ${skillId}`, `此技能不能在此节点中用作预检查：${skillId}`)
        )
      ctx.log(L(`Ön kontrol becerisi: ${skillId}`, `Pre-check skill: ${skillId}`, `预检查技能：${skillId}`))
      const run = await runProjectSkill(skillId, loadProject(ctx.projectDir), ctx.projectDir, ctx.asset)
      record.skill = run.record
      ctx.harness?.(record)
      if (run.record.usd) ctx.cost({ usd: run.record.usd })
      ctx.log(skillRunText(run))
      if (!run.ok || !run.output)
        throw new Error(
          L(
            `Ön kontrol geçmedi, ajan çalıştırılmadı: ${run.record.validation.errors.join('; ')}`,
            `The pre-check did not pass, so the agent did not run: ${run.record.validation.errors.join('; ')}`,
            `预检查未通过，智能体未运行：${run.record.validation.errors.join('; ')}`
          )
        )
      intake = run.output as AssetIntake
      if (!intake.ready) {
        const miss = intake.missing.map((m) => `${m.field} (${L('öneri', 'suggestion', '建议')}: ${m.suggestion})`).join('; ')
        throw new Error(
          L(
            `Asset üretime hazır değil (ön kontrol): ${miss}. Asset’in tanımını tamamla ya da düğümde ön kontrolü kapat.`,
            `The asset is not ready for production (pre-check): ${miss}. Complete the asset's description or turn the pre-check off in the node.`,
            `该资产尚未就绪，暂不能进入生成（预检查）：${miss}。请补全资产描述，或在节点中关闭预检查。`
          )
        )
      }
    }
    const feedback = sanitizeFeedback(ctx.feedback)

    // Girdi dosyaları: ajan okuyabilsin diye yolları ve klasörleri ver
    const inFiles: string[] = []
    const lines: string[] = []
    const img = inputs.image
    if (img?.kind === 'image') {
      inFiles.push(...img.files)
      lines.push(`Reference image(s): ${img.files.join(', ')}`)
    }
    const model = inputs.model
    if (model?.kind === 'model') {
      inFiles.push(model.glb ?? model.file)
      lines.push(`Input 3D model: ${model.glb ?? model.file}${model.rigged ? ' (rigged)' : ''}`)
    }
    const audio = inputs.audio
    if (audio?.kind === 'audio') {
      inFiles.push(...audio.files)
      lines.push(`Input audio: ${audio.files.join(', ')}`)
    }
    const want: Record<string, string> = {
      model: `a 3D model saved as ${base}.glb (FBX also accepted: ${base}.fbx), real-world scale in meters, pivot at the bottom centre. Also save a preview render ${base}_preview.png if you can.`,
      image: `image file(s) saved as ${base}.png (or ${base}_01.png, ${base}_02.png …).`,
      audio: `audio file(s) saved as ${base}.wav (or ${base}_01.wav …), 48 kHz.`,
      any: 'whatever files the task needs (models .glb/.fbx, images .png, audio .wav).'
    }
    const taskText = [
      'TASK',
      task || '(see the prompt below)',
      pr && `\nPROMPT FROM THE PIPELINE\n${pr.prompt}${pr.texture_prompt ? `\nTexture: ${pr.texture_prompt}` : ''}`,
      `\nASSET\n${assetContext(ctx.asset)}${ctx.parent ? `\nPart of: ${ctx.parent.name}` : ''}`,
      expect === 'model' && `Triangle budget: about ${triBudget(ctx, 0)}`,
      intake &&
        `\nPRE-CHECK (asset-intake skill)\n${intake.summary}\nStyle: ${intake.style}\nTriangle budget: ${intake.triBudget} · textures ${intake.textureRes} · platform ${intake.platform}${intake.missing.length ? `\nUse these values where the asset description is silent:\n${intake.missing.map((m) => `- ${m.field}: ${m.suggestion}`).join('\n')}` : ''}${intake.risks.length ? `\nWatch out for: ${intake.risks.join('; ')}` : ''}`,
      lines.length && `\nINPUT FILES\n${lines.join('\n')}`,
      `\nOUTPUT FOLDER (absolute path): ${ctx.dir}\nDeliver ${want[expect] ?? want.any} Save final files directly into the output folder with absolute paths; files elsewhere are not picked up.`,
      feedback.length && `\nREVIEWER FEEDBACK ON THE PREVIOUS ATTEMPT — fix every point:\n${feedback.map((f, i) => `${i + 1}. ${f}`).join('\n')}`,
      `\nWhen you are done, reply with a short summary in ${aiLang()}: what you made and the file names.`
    ]
      .filter(Boolean)
      .join('\n')
    const system = `You are a production agent inside AssetForge, a game-asset pipeline for an Unreal Engine 5 game. You complete one pipeline step on your own with the tools you have, without asking questions: make reasonable choices that fit the project bible. Check your result (render or inspect it) before finishing.\n\nPROJECT BIBLE\n${bibleContext(ctx.bible)}`

    let usd = 0
    const before = new Set(walk(ctx.dir))
    const summary = await runTaskAgent({
      engine: str(p.engine, 'api') as AgentEngine,
      providerId: str(p.provider),
      mcp: str(p.mcp),
      system,
      task: taskText,
      images: img?.kind === 'image' ? img.files : [],
      readDirs: [...new Set(inFiles.map((f) => path.dirname(f)))],
      outDir: ctx.dir,
      maxRounds: Math.max(1, num(p.max_rounds, 40)),
      timeoutMin: Math.max(1, num(p.timeout, 30)),
      shell: bool(p.shell),
      cliModel: str(p.cli_model).trim(),
      log: ctx.log,
      cost: (c) => {
        usd += c
        ctx.cost({ usd: c })
      },
      signal: ctx.signal
    })
    if (summary) ctx.log(`Ajan: ${truncateWords(summary, 120)}`)
    if (usd) ctx.log(`Maliyet: $${usd.toFixed(3)}`)

    // Denetleyici 3: yalnızca çıktı klasörünün içinde kalan, türü ve boyutu uygun dosyalar sonuç olur
    const check = validateOutputFiles(
      ctx.dir,
      walk(ctx.dir).filter((f) => !before.has(f))
    )
    record.output = { ok: check.ok, accepted: check.accepted.length, errors: check.errors, warnings: check.warnings }
    ctx.harness?.(record)
    for (const w of check.warnings) ctx.log(`⚠ ${w}`)
    if (!check.ok)
      throw new Error(
        L(
          `Ajanın çıktısı doğrulamadan geçmedi: ${check.errors.join('; ')}`,
          `The agent's output did not pass validation: ${check.errors.join('; ')}`,
          `智能体的输出未通过验证：${check.errors.join('; ')}`
        )
      )
    const made = check.accepted
    const byKind = (k: string) => made.filter((f) => kindOfFile(f) === k).sort()
    const images = byKind('image')
    const models = byKind('model')
    const audios = byKind('audio')
    const outputs: Record<string, Artifact> = {}
    if (models.length) {
      const glb = models.find((f) => f.toLowerCase().endsWith('.glb'))
      const fbx = models.find((f) => f.toLowerCase().endsWith('.fbx'))
      outputs.model = { kind: 'model', file: fbx ?? glb ?? models[0], glb, thumbnail: images[0], previews: images.length ? images : undefined }
    }
    if (images.length) outputs.image = { kind: 'image', files: images }
    if (audios.length) outputs.audio = { kind: 'audio', files: audios }
    ctx.log(
      L(
        `Üretilen dosyalar: ${made.map((f) => path.basename(f)).join(', ') || 'yok'}`,
        `Files made: ${made.map((f) => path.basename(f)).join(', ') || 'none'}`,
        `已生成：${made.map((f) => path.basename(f)).join('、') || '无'}`
      )
    )
    if (expect !== 'any' && !outputs[expect]) {
      const name =
        ({ model: L('3D model (.glb/.fbx)', '3D model (.glb/.fbx)', '3D 模型（.glb/.fbx）'), image: L('görsel', 'image', '图像'), audio: L('ses', 'audio', '音频') } as Record<string, string>)[
          expect
        ] ?? expect
      throw new Error(
        L(
          `Ajan beklenen ${name} dosyasını çıktı klasörüne kaydetmedi. Son mesajı: ${truncateWords(summary || '(yok)', 60)}`,
          `The agent did not save the expected ${name} file to the output folder. Its last message: ${truncateWords(summary || '(none)', 60)}`,
          `智能体未将所需的 ${name} 文件保存到输出文件夹。最后一条消息：${truncateWords(summary || '（无）', 60)}`
        )
      )
    }
    if (!Object.keys(outputs).length) throw new Error(L('Ajan hiç dosya üretmedi', 'The agent made no files', '智能体没有生成任何文件'))
    ctx.progress(100)
    return { outputs }
  },

  'rig.assembly': async (ctx, p, inputs) => {
    const m = need(inputs, 'model', 'model')
    const s = getSettings()
    const base = assetBaseName(ctx.asset)
    const src = m.glb ?? m.file
    const kind = ctx.asset.kind
    const blender = (cmd: 'analyze' | 'build', outDir: string, extra: { front?: string; plan?: Record<string, unknown> }) =>
      runAssembly({ blenderPath: s.blenderPath, cmd, input: src, outDir, name: base, log: ctx.log, signal: ctx.signal, ...extra })

    const finish = (res: Record<string, unknown>, dir: string): ExecResult => {
      const checks = Object.values((res.checks as Record<string, string>) ?? {})
      for (const w of (res.warnings as string[]) ?? []) ctx.warn(`Montaj: ${w}`)
      const dims = (res.dims as number[]) ?? [0, 0, 0]
      const parts = (res.parts as { name: string }[]) ?? []
      ctx.log(
        L(
          `Montaj: ${parts.length} parça (${parts.map((x) => x.name).join(', ') || '—'}), ${(res.sockets as unknown[])?.length ?? 0} soket, ${(res.damage as unknown[])?.length ?? 0} ezilme bölgesi, ${(res.clips as unknown[])?.length ?? 0} klip`,
          `Assembly: ${parts.length} parts (${parts.map((x) => x.name).join(', ') || '—'}), ${(res.sockets as unknown[])?.length ?? 0} sockets, ${(res.damage as unknown[])?.length ?? 0} crush zones, ${(res.clips as unknown[])?.length ?? 0} clips`,
          `装配：${parts.length} 个部件（${parts.map((x) => x.name).join(', ') || '—'}），${(res.sockets as unknown[])?.length ?? 0} 个插槽，${(res.damage as unknown[])?.length ?? 0} 个碰撞变形部位，${(res.clips as unknown[])?.length ?? 0} 个片段`
        )
      )
      ctx.progress(100)
      return {
        outputs: {
          model: {
            kind: 'model',
            file: String(res.mesh),
            rigged: true,
            textured: m.textured,
            thumbnail: checks.find((f) => f.includes('persp')) ?? m.thumbnail,
            previews: checks,
            assembly: path.join(dir, 'assembly.json'),
            stats: {
              tris: Number(res.tris) || 0,
              originalTris: m.stats?.originalTris ?? (Number(res.tris) || 0),
              verts: 0,
              objects: 1,
              materials: m.stats?.materials ?? 0,
              hasUV: m.stats?.hasUV ?? true,
              dims: [dims[0], dims[1], dims[2]],
              rigged: true,
              decimated: m.stats?.decimated ?? false,
              scaled: Number(res.scale) || 1
            }
          }
        }
      }
    }

    // Elle plan: yapay zekâ olmadan doğrudan kur
    const manual = str(p.plan).trim()
    if (manual) {
      let plan: Record<string, unknown>
      try {
        plan = JSON.parse(manual)
      } catch (e) {
        throw new Error(L(`Elle plan geçerli JSON değil: ${(e as Error).message}`, `The manual plan is not valid JSON: ${(e as Error).message}`, `手动方案不是有效的 JSON：${(e as Error).message}`), {
          cause: e
        })
      }
      const dir = path.join(ctx.dir, 'build')
      return finish(await blender('build', dir, { plan }), dir)
    }

    const engine = str(p.engine, 'api') as AgentEngine
    if (engine !== 'api') {
      // CLI ajanı: ölçülü görünüşlere kendisi bakar, plan.json yazar, Blender'ı kendisi çalıştırır, kontrol eder
      const an = await blender('analyze', path.join(ctx.dir, 'analyze'), { front: '-Y' })
      const kit = loadProject(ctx.projectDir)
        .assets.filter((a) => a.parentId === ctx.asset.id && a.role)
        .map((a) => a.role!)
      const script = resourcePath('python', 'forge_assembly.py')
      const buildDir = path.join(ctx.dir, 'build')
      const q = (x: string) => `"${x}"`
      const sizeM = parseSizeMeters(assetSize(ctx.asset))
      const lengthM = num(p.length, 0) || (kind === 'vehicle' && sizeM.length ? Math.max(...sizeM) : 0)
      const task = [
        `Make a game-ready assembly of this model: ${src}`,
        `\nASSET\n${assetContext(ctx.asset)}`,
        `Kit sound roles available for clip sounds: ${kit.join(', ') || '(none)'}`,
        lengthM > 0 ? `Real length: ${lengthM} m (plan "size": {"length": ${lengthM}}).` : '',
        str(p.extra) ? `Extra instructions from the user: ${str(p.extra)}` : '',
        ctx.feedback.length ? `Reviewer feedback on the previous attempt — fix every point:\n${ctx.feedback.map((f, i) => `${i + 1}. ${f}`).join('\n')}` : '',
        `\nMEASURED ANALYSIS (front assumed "-Y"): ${path.join(ctx.dir, 'analyze', 'analysis.json')}`,
        `Renders with a metric grid (look at them): ${Object.values((an.renders as Record<string, string>) ?? {}).join(', ')}`,
        `\nTOOLS (PowerShell):`,
        `- Re-analyze with another front axis (if the front does not point +X in the renders): & ${q(s.blenderPath)} -b --factory-startup -P ${q(script)} -- analyze --in ${q(src)} --out ${q(path.join(ctx.dir, 'analyze'))} --front=<+X|-X|+Y|-Y> (keep the = sign)`,
        `- Build: write ${q(path.join(ctx.dir, 'plan.json'))} then run: & ${q(s.blenderPath)} -b --factory-startup -P ${q(script)} -- build --in ${q(src)} --plan ${q(path.join(ctx.dir, 'plan.json'))} --out ${q(buildDir)} --name ${base}`,
        `- The plan format is documented at the top of ${script} (read it first). "front" in the plan must match the --front you analysed with.`,
        `- After each build look at ${buildDir}\\check_*.png (body grey, every part its own colour, dark spheres = pivots) and ${buildDir}\\assembly.json warnings. Fix the plan and rebuild until it is right (max ${Math.max(1, num(p.rounds, 2) + 1)} builds).`,
        `\nThe final result must be ${buildDir}\\assembly.json from your last build. Reply with a short ${aiLang()} summary.`
      ]
        .filter(Boolean)
        .join('\n')
      const summary = await runTaskAgent({
        engine,
        providerId: '',
        mcp: 'none',
        system: RIGGER_GUIDE,
        task,
        images: [],
        readDirs: [path.dirname(src), path.dirname(script)],
        outDir: ctx.dir,
        maxRounds: 40,
        timeoutMin: 30,
        shell: true,
        cliModel: '',
        log: ctx.log,
        cost: (c) => ctx.cost({ usd: c }),
        signal: ctx.signal
      })
      if (summary) ctx.log(`Ajan: ${truncateWords(summary, 80)}`)
      const file = path.join(buildDir, 'assembly.json')
      if (!fs.existsSync(file))
        throw new Error(L('Ajan montajı tamamlamadı (assembly.json yok)', 'The agent did not finish the assembly (no assembly.json)', '智能体未完成装配（缺少 assembly.json）。'))
      return finish(JSON.parse(fs.readFileSync(file, 'utf8')), buildDir)
    }

    const providerId = str(p.provider)
    const provider = providerId ? allProviders().find((x) => x.id === providerId) : undefined
    if (providerId && !provider)
      throw new Error(
        L('Seçilen LLM sağlayıcısı bulunamadı (Ayarlar → Yapay zeka modelleri)', 'The selected LLM provider was not found (Settings → AI models)', '未找到所选的 LLM 服务商（设置 → AI 模型）。')
      )
    const kitRoles = loadProject(ctx.projectDir)
      .assets.filter((a) => a.parentId === ctx.asset.id && a.role)
      .map((a) => a.role!)
    const sizeM = parseSizeMeters(assetSize(ctx.asset))
    const lengthM = num(p.length, 0) || (kind === 'vehicle' && sizeM.length ? Math.max(...sizeM) : 0)
    const extra = [str(p.extra), lengthM > 0 ? `Real length: ${lengthM} m (set length_m).` : ''].filter(Boolean).join('\n')
    const reference = inputs.image?.kind === 'image' ? inputs.image.files.slice(0, 1) : []
    const feedback = [...ctx.feedback]
    let usd = 0

    let front = '-Y'
    let analysis = await blender('analyze', path.join(ctx.dir, 'analyze'), { front })
    ctx.progress(10)
    const renders = () => Object.values((analysis.renders as Record<string, string>) ?? {})
    const ask = async () => {
      const r = await planAssembly({ provider, bible: ctx.bible, asset: ctx.asset, kitRoles, analysis, renders: renders(), extra, feedback, reference })
      usd += r.usd
      ctx.cost({ usd: r.usd })
      return r.data
    }
    let plan: LlmPlan = await ask()
    if (plan.front !== front) {
      // Ön başka yöne bakıyormuş: görünüşleri doğru yönle yeniden çıkar, koordinatları yeniden okut
      ctx.log(L(`Modelin önü ${plan.front} yönünde; görünüşler yeniden çıkarılıyor`, `The model faces ${plan.front}; rendering the views again`, `模型正面朝向 ${plan.front}，正在重新渲染视图`))
      front = plan.front
      analysis = await blender('analyze', path.join(ctx.dir, 'analyze_2'), { front })
      plan = await ask()
      plan.front = front as LlmPlan['front']
    }
    ctx.log(`Plan: ${plan.notes}`)
    ctx.progress(30)

    const rounds = Math.max(0, Math.min(5, num(p.rounds, 2)))
    let res: Record<string, unknown> = {}
    let dir = ''
    for (let round = 0; ; round++) {
      dir = path.join(ctx.dir, `build_${round + 1}`)
      const forgePlan = toForgePlan(plan, kind)
      res = await blender('build', dir, { plan: forgePlan })
      ctx.progress(Math.min(90, 40 + round * 20))
      if (round >= rounds) break
      const checks = Object.values((res.checks as Record<string, string>) ?? {})
      const rv = await reviewAssembly({ provider, bible: ctx.bible, asset: ctx.asset, kitRoles, analysis, renders: renders(), extra, feedback, plan, result: res, checks })
      usd += rv.usd
      ctx.cost({ usd: rv.usd })
      if (rv.data.ok) {
        ctx.log(L(`Kontrol ${round + 1}: onaylandı`, `Check ${round + 1}: approved`, `检查 ${round + 1}：已通过`))
        break
      }
      ctx.log(`Kontrol ${round + 1}: ${rv.data.problems.join(' · ')}`)
      feedback.push(...rv.data.problems)
      plan = { ...rv.data.plan, front: plan.front }
    }
    if (usd) ctx.log(`Maliyet: $${usd.toFixed(3)}`)
    return finish(res, dir)
  },

  'model.meshy.text3d': async (ctx, p, inputs) => {
    const pr = need(inputs, 'prompt', 'prompt').prompt
    let aiModel = str(p.ai_model, 'latest')
    const smart = aiModel.startsWith('meshy-t')
    const remesh = bool(p.should_remesh, true)
    const budget = triBudget(ctx, num(p.target_polycount))
    const preview = await meshyRun(
      ctx,
      'text-to-3d',
      {
        mode: 'preview',
        prompt: pr.prompt,
        ai_model: aiModel,
        model_type: smart ? 'smart-topology' : 'standard',
        should_remesh: smart ? undefined : remesh,
        target_polycount: smart || remesh ? clampPoly(aiModel, budget) : undefined,
        pose_mode: poseFor(str(p.pose_mode, 'auto'), pr),
        target_formats: ['glb', 'fbx']
      },
      0,
      45
    )
    if (!bool(p.refine, true)) return { outputs: { model: await modelArtifact(ctx, preview, 'text-to-3d', false) } }
    if (smart) aiModel = 'latest'
    const res = str(p.texture_resolution, '2k')
    const refined = await meshyRun(
      ctx,
      'text-to-3d',
      {
        mode: 'refine',
        preview_task_id: preview.id,
        enable_pbr: bool(p.enable_pbr, true),
        texture_resolution: aiModel === 'meshy-6-lite' ? '2k' : res,
        texture_prompt: meshyTexture(pr.texture_prompt, ctx.log),
        target_formats: ['glb', 'fbx']
      },
      45,
      95
    )
    return { outputs: { model: await modelArtifact(ctx, refined, 'text-to-3d', true) } }
  },

  'model.meshy.image3d': async (ctx, p, inputs) => {
    const img = need(inputs, 'image', 'image')
    const pr = promptOf(inputs)
    const aiModel = str(p.ai_model, 'latest')
    const smart = aiModel.startsWith('meshy-t')
    const remesh = bool(p.should_remesh, true)
    const texture = bool(p.should_texture, true)
    const budget = triBudget(ctx, num(p.target_polycount))
    const common = {
      ai_model: aiModel,
      model_type: smart ? 'smart-topology' : 'standard',
      should_texture: texture,
      enable_pbr: texture ? bool(p.enable_pbr, true) : undefined,
      texture_resolution: texture && aiModel !== 'meshy-6-lite' ? str(p.texture_resolution, '2k') : undefined,
      texture_prompt: texture ? meshyTexture(pr?.texture_prompt, ctx.log) : undefined,
      should_remesh: smart ? undefined : remesh,
      target_polycount: smart || remesh ? clampPoly(aiModel, budget) : undefined,
      pose_mode: poseFor(str(p.pose_mode, 'auto'), pr),
      target_formats: ['glb', 'fbx']
    }
    let resource: MeshyResource = 'image-to-3d'
    let body: Record<string, unknown>
    if (img.files.length > 1) {
      resource = 'multi-image-to-3d'
      body = { ...common, image_urls: img.files.slice(0, 4).map(fileToDataUri) }
    } else if (img.meshyResource === 'text-to-image' && img.meshyTaskId) {
      body = { ...common, input_task_id: img.meshyTaskId }
    } else {
      body = { ...common, image_url: fileToDataUri(img.files[0]) }
    }
    const task = await meshyRun(ctx, resource, body, 0, 95)
    return { outputs: { model: await modelArtifact(ctx, task, resource, texture) } }
  },

  'model.meshy.retexture': async (ctx, p, inputs) => {
    const m = need(inputs, 'model', 'model')
    const pr = need(inputs, 'prompt', 'prompt').prompt
    const aiModel = str(p.ai_model, 'latest')
    const task = await meshyRun(
      ctx,
      'retexture',
      {
        ...modelSource(m),
        text_style_prompt: meshyTexture(pr.texture_prompt || pr.prompt, ctx.log),
        ai_model: aiModel,
        enable_original_uv: bool(p.enable_original_uv, true),
        enable_pbr: bool(p.enable_pbr, true),
        texture_resolution: aiModel === 'meshy-6-lite' ? '2k' : str(p.texture_resolution, '2k'),
        target_formats: ['glb', 'fbx']
      },
      0,
      95
    )
    return { outputs: { model: await modelArtifact(ctx, task, 'retexture', true) } }
  },

  'model.meshy.remesh': async (ctx, p, inputs) => {
    const m = need(inputs, 'model', 'model')
    const budget = clampPoly('remesh', triBudget(ctx, num(p.target_polycount)))
    const task = await meshyRun(ctx, 'remesh', { ...modelSource(m), topology: str(p.topology, 'triangle'), target_polycount: budget, target_formats: ['glb', 'fbx'] }, 0, 95)
    const art = await modelArtifact(ctx, task, 'remesh', !!m.textured)
    if (art.kind === 'model' && !Object.keys(art.textures ?? {}).length) art.textures = m.textures
    return { outputs: { model: art } }
  },

  'model.meshy.rig': async (ctx, p, inputs) => {
    const m = need(inputs, 'model', 'model')
    let height = num(p.height_meters)
    if (height <= 0) height = Math.max(...parseSizeMeters(assetSize(ctx.asset)), 0) || 1.7
    const task = await meshyRun(ctx, 'rigging', { ...modelSource(m), height_meters: height }, 0, 90)
    const r = task.result ?? {}
    const base = assetBaseName(ctx.asset)
    const fbx = r.rigged_character_fbx_url ? await downloadTo(r.rigged_character_fbx_url, path.join(ctx.dir, `${base}_rigged.fbx`), ctx.signal) : undefined
    const glb = r.rigged_character_glb_url ? await downloadTo(r.rigged_character_glb_url, path.join(ctx.dir, `${base}_rigged.glb`), ctx.signal) : undefined
    if (!fbx && !glb) throw new Error(L('Meshy rig sonucu dosya döndürmedi', 'The Meshy rig result returned no file', 'Meshy 绑定结果没有返回文件'))
    const animations: Record<string, string> = {}
    for (const [k, url] of Object.entries(r.basic_animations ?? {})) {
      if (url && k.endsWith('_fbx_url')) {
        const label = k.replace('_fbx_url', '')
        animations[label] = await downloadTo(url, path.join(ctx.dir, `${base}_${label}.fbx`), ctx.signal)
      }
    }
    ctx.log(`Rig tamam; animasyonlar: ${Object.keys(animations).join(', ') || 'yok'}`)
    return { outputs: { model: { ...m, kind: 'model', file: fbx ?? glb!, glb, meshyTaskId: task.id, meshyResource: 'rigging', rigged: true, animations } } }
  },

  'blender.process': async (ctx, p, inputs) => {
    const m = need(inputs, 'model', 'model')
    const res = await runBlender({
      blenderPath: getSettings().blenderPath,
      input: m.glb ?? m.file,
      outDir: ctx.dir,
      name: (m.rigged ? ctx.bible.technical.naming.skeletalMesh : ctx.bible.technical.naming.staticMesh) + assetBaseName(ctx.asset),
      format: str(p.format, 'fbx') === 'glb' ? 'glb' : 'fbx',
      targetTris: bool(p.decimate, true) ? triBudget(ctx, 0) : 0,
      targetSize: bool(p.fit_size, true) ? parseSizeMeters(assetSize(ctx.asset)) : [],
      origin: str(p.origin, 'bottom'),
      preview: bool(p.preview, true),
      skeleton: str(p.skeleton, 'none') === 'manny' ? 'manny' : 'none',
      collision: str(p.collision, 'ucx') === 'ucx' ? 'ucx' : 'none',
      maxHulls: num(p.max_hulls, 6),
      texRes: textureRes(ctx.bible, categoryRule(ctx)),
      log: ctx.log,
      signal: ctx.signal
    })
    const s = res.stats
    ctx.log(
      L(
        `Üçgen ${s.tris} (orijinal ${s.originalTris}) · ölçü ${s.dims.join('×')} m · UV ${s.hasUV ? 'var' : 'YOK'}${s.collisionHulls ? ` · ${s.collisionHulls} çarpışma parçası` : ''}`,
        `Triangles ${s.tris} (original ${s.originalTris}) · size ${s.dims.join('×')} m · UVs ${s.hasUV ? 'yes' : 'NONE'}${s.collisionHulls ? ` · ${s.collisionHulls} collision hulls` : ''}`,
        `三角面 ${s.tris}（原始 ${s.originalTris}）· 尺寸 ${s.dims.join('×')} m · UV ${s.hasUV ? '有' : '无'}${s.collisionHulls ? ` · ${s.collisionHulls} 个碰撞凸包` : ''}`
      )
    )
    return {
      outputs: {
        model: { ...m, kind: 'model', file: res.file, glb: res.file.endsWith('.glb') ? res.file : undefined, meshyTaskId: undefined, previews: res.previews, stats: s }
      }
    }
  },

  'texture.pbr': async (ctx, p, inputs) => {
    const img = need(inputs, 'image', 'image')
    const src = img.maps?.BaseColor ?? img.files[0]
    if (!src) throw new Error(L('PBR için görsel yok', 'No image for PBR', '没有可用于 PBR 的图像'))
    const seam = str(p.seamless, 'auto')
    const name = `${ctx.bible.technical.naming.texture}${assetBaseName(ctx.asset)}`
    const r = await runBlenderPbr({
      blenderPath: getSettings().blenderPath,
      input: src,
      outDir: path.join(ctx.dir, 'pbr'),
      name,
      seamless: seam === 'yes' ? 1 : seam === 'no' ? 0 : 2,
      normalStrength: Math.min(20, Math.max(0.1, num(p.normal_strength, 4))),
      roughness: Math.min(1, Math.max(0, num(p.roughness, 0.7))),
      metallic: Math.min(1, Math.max(0, num(p.metallic, 0))),
      size: num(p.size, 0),
      log: ctx.log,
      signal: ctx.signal
    })
    ctx.log(
      `PBR: ${Object.keys(r.files).join(', ')} · ${r.size.join('×')} px` +
        (r.seamless
          ? L(` · döşenebilir yapıldı (dikiş ${r.seamBefore} → ${r.seamAfter})`, ` · made tileable (seam ${r.seamBefore} → ${r.seamAfter})`, ` · 已设为可平铺（接缝 ${r.seamBefore} → ${r.seamAfter}）`)
          : '')
    )
    ctx.progress(100)
    return { outputs: { image: { kind: 'image', files: [r.files.BaseColor, r.files.Normal], maps: r.files } } }
  },

  'vfx.flipbook': async (ctx, p, inputs) => ({ outputs: { image: await runFlipbook(ctx, p, need(inputs, 'image', 'image')) } }),
  'image.ui': async (ctx, p, inputs) => ({ outputs: { image: await runUiPrep(ctx, p, need(inputs, 'image', 'image')) } }),
  'image.icon_render': async (ctx, p, inputs) => ({ outputs: { image: await runIconRender(ctx, p, need(inputs, 'model', 'model')) } }),
  'kit.modular': async (ctx, p, inputs) => ({ outputs: { model: await runModularKit(ctx, p, inputs.image?.kind === 'image' ? inputs.image : undefined) } }),
  'world.terrain': async (ctx, p) => ({ outputs: { model: await runTerrain(ctx, p) } }),

  'qa.review': async (ctx, p, inputs) => {
    const subject = inputs.subject
    if (!subject) throw new Error(L('İncelenecek girdi yok', 'Nothing to review', '没有可审查的内容'))
    const minScore = num(p.min_score, 7)
    const technical: string[] = []
    const hardFails: string[] = []
    let images: string[] = []

    if (subject.kind === 'animation') return reviewAnimation(ctx, subject, minScore)
    if (subject.kind === 'audio' || subject.kind === 'audioset' || subject.kind === 'musicset') return reviewAudio(ctx, subject, minScore)
    if (subject.kind === 'image') images = subject.files
    if (subject.kind === 'model') {
      images = subject.previews?.length ? subject.previews : subject.thumbnail ? [subject.thumbnail] : []
      const s = subject.stats
      if (s) {
        const budget = triBudget(ctx, 0)
        technical.push(`Triangles: ${s.tris} (budget ${budget})`)
        technical.push(`UVs present: ${s.hasUV}`)
        technical.push(`Bounding box (m): ${s.dims.join(' x ')} — brief size: ${assetSize(ctx.asset) || 'n/a'}`)
        technical.push(`Mesh objects: ${s.objects}, materials: ${s.materials}, rigged: ${s.rigged}`)
        if (s.uvCoverage !== undefined) technical.push(`UV coverage: ${Math.round(s.uvCoverage * 100)}%, UV overlap: ${Math.round((s.uvOverlap ?? 0) * 100)}%`)
        if (s.texelDensity) technical.push(`Texel density: ${s.texelDensity} px/m`)
        if (s.boundaryEdges !== undefined) technical.push(`Open edges: ${s.boundaryEdges}, non-manifold edges: ${s.nonManifoldEdges ?? 0}`)
        if (s.collisionHulls !== undefined && !s.rigged) technical.push(`Collision hulls: ${s.collisionHulls}`)
        if (s.tris > budget * 1.5)
          hardFails.push(L(`Üçgen sayısı bütçenin çok üstünde (${s.tris} > ${budget})`, `Triangle count far over budget (${s.tris} > ${budget})`, `三角面数量远超预算（${s.tris} > ${budget}）`))
        if (!s.hasUV) hardFails.push('UV yok')
        for (const w of meshWarnings(s, ctx.bible.technical.texelDensity ?? 0)) ctx.warn(w)
      }
    }

    const { data, usd } = await reviewAsset({
      bible: ctx.bible,
      asset: ctx.asset,
      subjectKind: subject.kind === 'image' ? 'reference image (will be converted to 3D or used as texture)' : '3D model renders',
      images,
      technical,
      focus: str(p.focus)
    })
    ctx.cost({ usd })
    const pass = data.score >= minScore && hardFails.length === 0
    const { prompt_fixable, issue_tags, ...rest } = data
    const tags = [...new Set([...issue_tags, ...(hardFails.length ? ['technical'] : [])])]
    const report: QAReport = { ...rest, issues: [...hardFails, ...data.issues], pass, technical, fixable: prompt_fixable && !hardFails.length, tags }
    fs.writeFileSync(path.join(ctx.dir, `qa_report_${Date.now()}.json`), JSON.stringify(report, null, 2))
    ctx.log(
      L(
        `Puan ${data.score}/10 (eşik ${minScore}) → ${pass ? 'GEÇTİ' : 'KALDI'}: ${data.summary}`,
        `Score ${data.score}/10 (threshold ${minScore}) → ${pass ? 'PASSED' : 'FAILED'}: ${data.summary}`,
        `得分 ${data.score}/10（阈值 ${minScore}）→ ${pass ? '通过' : '未通过'}：${data.summary}`
      )
    )
    for (const i of report.issues) ctx.log(`  • ${i}`)
    const feedback = [data.prompt_fix, ...hardFails].filter(Boolean).join(' ')
    // Ölçülen teknik hatalar (üçgen bütçesi, UV) prompt'la düzelmez; denetçi de üreticinin sınırı diyorsa yeniden deneme boşa kredi
    const retry = !hardFails.length && prompt_fixable
    if (!pass && !retry)
      ctx.log(
        hardFails.length
          ? L(
              'Teknik hata prompt’la düzelmez: yeniden denenmeyecek (hat ayarını değiştirin: hedef üçgen, sadeleştirme, UV)',
              'A technical failure is not fixed by the prompt: no retry (change the pipeline settings: target triangles, decimation, UVs)',
              '技术错误无法通过提示词修复，不会重试（请修改管线设置：目标三角面数、减面、UV）'
            )
          : L(
              'Denetçi: bu sorun üreticinin sınırı, prompt’la düzelmez — yeniden denenmeyecek. Başka bir model deneyin.',
              'Reviewer: this is a limit of the generator, not fixable by the prompt — no retry. Try another model.',
              '审核意见：这是生成器的限制，无法通过提示词修复，不会重试。请尝试其他模型。'
            )
      )
    return { outputs: { subject, report: { kind: 'report', report } }, qa: { pass, feedback, retry } }
  },

  'audio.elevenlabs': async (ctx, p, inputs) => {
    const pr = need(inputs, 'prompt', 'prompt').prompt
    const n = Math.min(8, Math.max(1, Math.round(num(p.variations, 1))))
    const durParam = num(p.duration)
    const loopParam = str(p.loop, 'auto')
    const files: string[] = []
    const base = ctx.bible.technical.naming.sound + assetBaseName(ctx.asset)
    for (let i = 0; i < n; i++) {
      const { data, ext } = await soundEffect(
        {
          text: pr.prompt,
          durationSeconds: durParam > 0 ? durParam : pr.duration_seconds,
          loop: loopParam === 'auto' ? pr.loop : loopParam === 'yes',
          promptInfluence: num(p.prompt_influence, 0.4),
          modelId: str(p.model_id, 'eleven_text_to_sound_v2'),
          outputFormat: getSettings().audioFormat
        },
        ctx.signal
      )
      const f = path.join(ctx.dir, `${base}_${String(i + 1).padStart(2, '0')}.${ext}`)
      fs.writeFileSync(f, data)
      files.push(f)
      ctx.cost({ chars: pr.prompt.length })
      ctx.progress(((i + 1) / n) * 100)
      ctx.log(`Ses ${i + 1}/${n}: ${path.basename(f)}`)
    }
    return { outputs: { audio: { kind: 'audio', files, target: { seconds: durParam > 0 ? durParam : pr.duration_seconds, loop: loopParam === 'auto' ? pr.loop : loopParam === 'yes' } } } }
  },

  'audio.engine': async (ctx, p, inputs) => {
    const pr = need(inputs, 'prompt', 'prompt').prompt
    const n = Math.min(8, Math.max(2, Math.round(num(p.layers, 5))))
    const idle = Math.max(300, num(p.idle_rpm, ctx.asset.dynamic?.idleRpm ?? 900))
    const max = Math.max(idle * 1.5, num(p.max_rpm, ctx.asset.dynamic?.maxRpm ?? 7000))
    // Geometrik aralık: Unreal'daki MetaSound katman aralığını yarım ton cinsinden sabit varsayar
    const ratio = Math.pow(max / idle, 1 / (n - 1))
    const bases = Array.from({ length: n }, (_, i) => Math.round(idle * Math.pow(ratio, i)))
    const timbre = pr.prompt.trim().replace(/[.\s]+$/, '')
    const prefix = ctx.bible.technical.naming.sound + assetBaseName(ctx.asset)
    const layers: { file: string; baseRpm: number; label: string }[] = []
    const load = (i: number) => (i === 0 ? 'idling smoothly, no throttle' : i === n - 1 ? 'near redline under full throttle' : 'held steady under moderate throttle')
    for (const [i, rpm] of bases.entries()) {
      const text = truncateWords(`${timbre}. Steady constant engine note at about ${rpm} RPM, ${load(i)}, no revving, no gear change, no start or stop, seamless loop.`, 450)
      const { data, ext } = await soundEffect(
        {
          text,
          durationSeconds: Math.min(30, Math.max(2, num(p.seconds, 6))),
          loop: true,
          promptInfluence: num(p.prompt_influence, 0.55),
          modelId: str(p.model_id, 'eleven_text_to_sound_v2'),
          outputFormat: getSettings().audioFormat.startsWith('pcm') ? getSettings().audioFormat : 'pcm_24000'
        },
        ctx.signal
      )
      const file = path.join(ctx.dir, `${prefix}_L${i}_${rpm}rpm.${ext}`)
      fs.writeFileSync(file, data)
      layers.push({ file, baseRpm: rpm, label: i === 0 ? 'Rölanti' : i === n - 1 ? 'Kırmızı çizgi' : `${rpm} rpm` })
      ctx.cost({ chars: text.length })
      ctx.progress(((i + 1) / n) * 100)
      ctx.log(`Katman ${i + 1}/${n}: ${rpm} rpm → ${path.basename(file)}`)
    }
    const dynamic = { type: 'engine' as const, layers: n, idleRpm: idle, maxRpm: Math.round(max), engine: timbre }
    return { outputs: { audio: { kind: 'audioset', layers, dynamic, target: { seconds: Math.min(30, Math.max(2, num(p.seconds, 6))), loop: true } } } }
  },

  'audio.music': runMusic,
  'audio.process': runProcess,
  'audio.voice_eleven': runVoiceEleven,

  'anim.kimodo': async (ctx, p) => {
    // Segmentler: parametre > kit (asset.extra) > Claude
    let texts = str(p.prompt)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
    let secs = str(p.seconds)
      .split(/[\s,;]+/)
      .map(Number)
      .filter((x) => x > 0)
    if (!texts.length && ctx.asset.extra['Kimodo']) {
      texts = ctx.asset.extra['Kimodo'].split(/\r?\n/).filter(Boolean)
      if (!secs.length && ctx.asset.extra['Süre'])
        secs = ctx.asset.extra['Süre']
          .split(/[\s,;]+/)
          .map(Number)
          .filter((x) => x > 0)
    }
    // Kalite kontrol geri bildirimi (yeniden deneme): Claude yolu bunu promptu yazarken kullanır,
    // hazır metinlere ise düzeltme eklenir
    const retry = ctx.feedback.length
    if (retry && texts.length) {
      const fix = ctx.feedback[retry - 1]
      texts = texts.map((t) => `${t.replace(/[.,\s]+$/, '')}, ${fix}.`)
      ctx.log(L(`Kalite kontrol düzeltmesi prompta eklendi: ${fix}`, `Quality check fix added to the prompt: ${fix}`, `质量检查的修正已加入提示词：${fix}`))
    }
    if (!texts.length) {
      const { data, usd } = await generatePrompt({ bible: ctx.bible, asset: ctx.asset, targetId: 'kimodo_motion', extra: str(p.extra), feedback: ctx.feedback })
      ctx.cost({ usd })
      texts = [data.prompt]
      secs = [Math.min(10, Math.max(2, data.duration_seconds || 4))]
      ctx.log(`Hareket promptu: ${data.prompt} (${secs[0]} sn) — ${data.rationale}`)
    }
    if (!secs.length) secs = [4]
    const durations = texts.map((_, i) => secs[Math.min(i, secs.length - 1)])
    // Sistem klibi: kök yolu + poz eşleme + döngü kesimi
    let spec: KimodoSpec | null = null
    try {
      spec = ctx.asset.extra['KimodoSpec'] ? (JSON.parse(ctx.asset.extra['KimodoSpec']) as KimodoSpec) : null
    } catch {
      ctx.warn(L('KimodoSpec okunamadı; düz üretim yapılıyor', 'Could not read KimodoSpec; generating without it', '无法读取 KimodoSpec，将不使用它继续生成'))
    }
    const seedP = num(p.seed, -1)
    const fixedSeed = spec?.seed !== undefined && spec.seed >= 0 ? spec.seed : seedP
    // Sabit seed aynı hareketi tekrar üretir: yeniden denemede kaydır
    const shift = retry * 7919 + (ctx.candidate ?? 0) * 104729
    const seed = fixedSeed >= 0 && shift ? fixedSeed + shift : fixedSeed
    if (fixedSeed >= 0 && shift) ctx.log(`${retry ? 'Yeniden deneme' : 'Aday'}: seed ${fixedSeed} → ${seed}`)
    const req: KimodoRequest = { texts, durations, seed: seed >= 0 ? seed : undefined, steps: num(p.steps, 100) }
    if (spec) {
      const from = loadMotion(ctx.projectDir, spec.fromAssetId)?.poses?.last
      const to = loadMotion(ctx.projectDir, spec.toAssetId)?.poses?.first
      if (spec.fromAssetId && !from)
        ctx.warn(L('Başlangıç pozu kaynağı henüz üretilmemiş; poz eşleme atlandı', 'The start pose source is not generated yet; pose matching skipped', '起始姿势的来源尚未生成，已跳过姿势匹配'))
      if (spec.toAssetId && !to)
        ctx.warn(L('Bitiş pozu kaynağı henüz üretilmemiş; poz eşleme atlandı', 'The end pose source is not generated yet; pose matching skipped', '结束姿势的来源尚未生成，已跳过姿势匹配'))
      const g = buildKimodoRequest(spec, texts, durations, { from, to })
      Object.assign(req, { durations: g.durations, loop: g.loop, loop_min: g.loop_min, loop_max: g.loop_max, loop_keep_turn: g.loop_keep_turn, constraints: g.constraints })
      const kinds = g.constraints.map((c) => String(c.type))
      ctx.log(
        L(
          `Sistem klibi (${spec.role}${spec.loop ? ', döngü' : ''}): hedef ${spec.speed}${spec.speedEnd !== undefined && spec.speedEnd !== spec.speed ? '→' + spec.speedEnd : ''} m/sn, yön ${spec.moveDir}°, dönüş ${spec.turn}° · kısıtlar: ${kinds.join(', ') || 'yok'}`,
          `System clip (${spec.role}${spec.loop ? ', loop' : ''}): target ${spec.speed}${spec.speedEnd !== undefined && spec.speedEnd !== spec.speed ? '→' + spec.speedEnd : ''} m/s, direction ${spec.moveDir}°, turn ${spec.turn}° · constraints: ${kinds.join(', ') || 'none'}`,
          `系统片段（${spec.role}${spec.loop ? '，循环' : ''}）：目标 ${spec.speed}${spec.speedEnd !== undefined && spec.speedEnd !== spec.speed ? '→' + spec.speedEnd : ''} m/s，方向 ${spec.moveDir}°，转向 ${spec.turn}° · 约束：${kinds.join('、') || '无'}`
        )
      )
    }
    ctx.log(
      L(
        `Kimodo: ${texts.length} segment, ${req.durations.reduce((a, b) => a + b, 0).toFixed(1)} sn üretim`,
        `Kimodo: ${texts.length} segments, ${req.durations.reduce((a, b) => a + b, 0).toFixed(1)} s of motion`,
        `Kimodo：${texts.length} 个片段，共 ${req.durations.reduce((a, b) => a + b, 0).toFixed(1)} 秒动作`
      )
    )
    ctx.progress(5)
    // Kurulum eksikse burada açık bir hatayla durur (kısıtsız tekrar denemeye düşmez); servis kapalıysa açılır
    await ensureKimodo(ctx.signal, (l) => ctx.log(l))
    let res
    try {
      res = await kimodoGenerate(req, ctx.signal)
    } catch (e) {
      if (!req.constraints?.length || ctx.signal.aborted) throw e
      ctx.warn(
        L(
          `Kısıtlı üretim başarısız (${(e as Error).message}); kısıtsız tekrar deneniyor`,
          `Constrained generation failed (${(e as Error).message}); retrying without constraints`,
          `带约束的生成失败（${(e as Error).message}），正在改用无约束重试`
        )
      )
      res = await kimodoGenerate({ ...req, constraints: [] }, ctx.signal)
    }
    ctx.log(
      L(
        `Kimodo üretti: ${res.frames[0]} kare @ ${res.fps} fps (${res.seconds} sn sürdü)`,
        `Kimodo generated ${res.frames[0]} frames @ ${res.fps} fps (took ${res.seconds} s)`,
        `Kimodo 已生成 ${res.frames[0]} 帧 @ ${res.fps} fps（耗时 ${res.seconds} 秒）`
      )
    )
    const motion = (res.motion?.[0] ?? null) as StoredMotion | null
    if (motion) {
      const m = motion.measured
      ctx.log(
        L(
          `Ölçüm: ${m.seconds.toFixed(2)} sn, hız ${m.speed.toFixed(2)} m/sn, yön ${m.direction}°, dönüş ${m.turn}°`,
          `Measured: ${m.seconds.toFixed(2)} s, speed ${m.speed.toFixed(2)} m/s, direction ${m.direction}°, turn ${m.turn}°`,
          `测量：${m.seconds.toFixed(2)} 秒，速度 ${m.speed.toFixed(2)} m/s，方向 ${m.direction}°，转向 ${m.turn}°`
        ) +
          (motion.loop ? ` · döngü ${motion.loop.start}→${motion.loop.end}. kare (fark ${motion.loop.cost})` : '') +
          L(
            ` · basışlar L ${motion.markers.L.length} / R ${motion.markers.R.length}`,
            ` · foot plants L ${motion.markers.L.length} / R ${motion.markers.R.length}`,
            ` · 落脚 L ${motion.markers.L.length} / R ${motion.markers.R.length}`
          )
      )
    }
    ctx.progress(70)
    const clip = `AS_SOMA_${assetBaseName(ctx.asset)}`
    const bvh = path.join(ctx.dir, `${clip}.bvh`)
    fs.writeFileSync(bvh, res.bvh[0])
    const rootMotion = ctx.asset.extra['RootMotion'] || str(p.root_motion, 'root')
    const a = await runBlenderAnim({ blenderPath: getSettings().blenderPath, bvh, out: path.join(ctx.dir, `${clip}.fbx`), rootMotion, log: ctx.log, signal: ctx.signal })
    ctx.log(`FBX animasyon: ${a.frames} kare, ${a.duration.toFixed(2)} sn`)
    const loop = spec ? spec.loop : ctx.asset.extra['Döngü'] === 'evet'
    if (motion) saveMotion(ctx.projectDir, ctx.asset.id, { ...motion, bvh, fbx: a.file, clip, at: Date.now() })
    return { outputs: { anim: { kind: 'animation', clip, bvh, fbx: a.file, seconds: a.duration, rootMotion, loop, motion: motionInfo(motion) } } }
  },

  'export.ue': async (ctx, p, inputs) => {
    const subject = inputs.subject
    if (!subject) throw new Error('Export edilecek girdi yok')
    const t = ctx.bible.technical
    const cat = ctx.asset.category || 'Misc'
    const root = t.ueContentRoot.replace(/\/$/, '')
    // Unreal klasörleri (src/shared/ueLayout.ts): düzenli düzende her asset kendi klasöründe, kit üyeleri ana asset'in yanında
    const ue = uePaths(ctx.bible, ctx.asset, ctx.parent, str(p.content_path))
    const contentPath = ue.flat
    const organized = layoutOf(ctx.bible) === 'organized'
    const exportDir = ensureDir(path.join(ctx.projectDir, 'export', safeName(cat) || 'Misc', assetBaseName(ctx.asset)))
    const base = assetBaseName(ctx.asset)
    const items: Record<string, unknown>[] = []
    let niagara: { mi: string; behavior: VfxBehavior } | null = null
    const copy = (src: string, name: string) => {
      const dest = path.join(exportDir, name + path.extname(src))
      fs.copyFileSync(src, dest)
      return dest
    }

    if (subject.kind === 'model' && subject.assembly && fs.existsSync(subject.assembly)) {
      // Montajlı model: araç / hareketli obje olarak kur (mesh + ezilme + klipler + kit sesleri + fizik + Blueprint)
      const dest = ue.own
      ctx.log(L(`Export klasörü: ${exportDir}`, `Export folder: ${exportDir}`, `导出文件夹：${exportDir}`))
      if (!bool(p.auto_import, true)) {
        fs.copyFileSync(subject.assembly, path.join(exportDir, 'assembly.json'))
        ctx.warn(
          L(
            'Montajlı model yalnızca otomatik import ile kurulabilir (açık Unreal Editor gerekir)',
            'An assembled model can only be set up with auto import (needs an open Unreal Editor)',
            '装配好的模型只能通过自动导入完成设置（需要打开 Unreal 编辑器）'
          )
        )
        return { outputs: {} }
      }
      try {
        const r = await exportAssemblyToUe(ctx, { assemblyFile: subject.assembly, exportDir, dest, name: base, template: str(p.template), kitWaitMin: num(p.kit_wait, 20) })
        for (const n of r.notes) logNote(ctx, base, n)
        ctx.log(r.blueprint ? `Unreal'da hazır: ${r.blueprint}` : L(`Unreal'a aktarıldı → ${dest}`, `Imported into Unreal → ${dest}`, `已导入到 Unreal → ${dest}`))
      } catch (e) {
        if (ctx.signal.aborted) throw e
        ctx.warn(L(`Unreal kurulumu tamamlanamadı: ${(e as Error).message}`, `Unreal setup could not finish: ${(e as Error).message}`, `无法完成 Unreal 设置：${(e as Error).message}`))
      }
      return { outputs: {} }
    }

    if (subject.kind === 'model' && subject.parts?.length) {
      // Modüler kit: her parça ayrı statik mesh, UCX çarpışması Blender'dan, tek materyal hepsine
      const kitDest = ue.own
      const mi = `${t.naming.materialInstance}${base}`
      const textures: Record<string, string> = {}
      for (const [role, f] of Object.entries(subject.textures ?? {})) textures[role] = copy(f, `${t.naming.texture}${base}_${role}`)
      const hasTex = Object.keys(textures).length > 0
      subject.parts.forEach((part, i) => {
        items.push({
          file: copy(part.file, part.name),
          dest: kitDest,
          name: part.name,
          type: 'static_mesh',
          textures: i === 0 ? textures : {},
          variant: materialVariant(str(p.material, 'category'), ctx.asset.category, categoryRule(ctx)),
          mi_name: mi,
          reuse_mi: i > 0 && hasTex ? mi : '',
          lods: [],
          collision: 'auto',
          nanite: false,
          hulls: part.collision
        })
      })
      const g = subject.grid
      ctx.log(
        L(
          `Modüler kit: ${subject.parts.length} parça → ${kitDest}${g ? ` · ızgara ${g.module} m (Unreal’da Grid Snap ${Math.round(g.module * 100)}), yükseklik ${g.height} m` : ''}${hasTex ? ` · materyal ${mi}` : ''}`,
          `Modular kit: ${subject.parts.length} parts → ${kitDest}${g ? ` · grid ${g.module} m (Grid Snap ${Math.round(g.module * 100)} in Unreal), height ${g.height} m` : ''}${hasTex ? ` · material ${mi}` : ''}`,
          `模块化套件：${subject.parts.length} 个部件 → ${kitDest}${g ? ` · 网格 ${g.module} m（Unreal 中 Grid Snap ${Math.round(g.module * 100)}），高度 ${g.height} m` : ''}${hasTex ? ` · 材质 ${mi}` : ''}`
        )
      )
    } else if (subject.kind === 'model') {
      const prefix = subject.rigged ? t.naming.skeletalMesh : t.naming.staticMesh
      const name = prefix + base
      const textures: Record<string, string> = {}
      for (const [role, f] of Object.entries(subject.textures ?? {})) textures[role] = copy(f, `${t.naming.texture}${base}_${role}`)
      const file = copy(subject.file, name)
      // GLB'nin "Material_0" gibi ortak adları aynı klasördeki başka asset'in materyalini ezmesin
      if (renameGltfAssets(file, base, { material: 'M_', texture: t.naming.texture }))
        ctx.log(
          L(
            `GLB materyal / doku adları: M_${base}, ${t.naming.texture}${base}_…`,
            `GLB material / texture names: M_${base}, ${t.naming.texture}${base}_…`,
            `GLB 材质/纹理名称：M_${base}、${t.naming.texture}${base}_…`
          )
        )
      const item: Record<string, unknown> = {
        file,
        dest: contentPath,
        name,
        type: subject.rigged ? 'skeletal_mesh' : 'static_mesh',
        textures,
        variant: materialVariant(str(p.material, 'category'), ctx.asset.category, categoryRule(ctx))
      }
      if (subject.terrain) {
        const tr = subject.terrain
        Object.assign(item, { nanite: true, lods: [], collision: 'complex' })
        const hm = copy(tr.heightmap, `H_${base}`)
        copy(tr.splat, `${t.naming.texture}${base}_Splat`)
        const l = tr.landscape
        ctx.log(
          L(
            `Arazi: Nanite statik mesh, karmaşık çarpışma${tr.water ? ', deniz seviyesi z = 0' : ''}. Landscape için: ${path.basename(hm)} → Landscape modu › Import from File, çözünürlük ${l.resolution}, ölçek X/Y ${l.scaleXyCm} · Z ${l.scaleZ}, konum Z ${l.locationZCm} cm`,
            `Terrain: Nanite static mesh, complex collision${tr.water ? ', sea level z = 0' : ''}. For Landscape: ${path.basename(hm)} → Landscape mode › Import from File, resolution ${l.resolution}, scale X/Y ${l.scaleXyCm} · Z ${l.scaleZ}, location Z ${l.locationZCm} cm`,
            `地形：Nanite 静态网格体，复杂碰撞${tr.water ? '，海平面 z = 0' : ''}。如需使用 Landscape：${path.basename(hm)} → Landscape 模式 › Import from File，分辨率 ${l.resolution}，缩放 X/Y ${l.scaleXyCm} · Z ${l.scaleZ}，位置 Z ${l.locationZCm} cm`
          )
        )
      } else if (!subject.rigged) {
        const setup = staticMeshSetup({ lods: str(p.lods, '0.5,0.25,0.1'), collision: str(p.collision, 'category'), nanite: str(p.nanite, 'category') }, categoryRule(ctx), isMobile(ctx.bible))
        Object.assign(item, setup)
        // Blender UCX parçaları varsa "auto" onları kullanır
        if (subject.stats?.collisionHulls) item.hulls = subject.stats.collisionHulls
        ctx.log(
          `Statik mesh: ${setup.nanite ? 'Nanite' : setup.lods.length ? `LOD ${setup.lods.map((x) => `${Math.round(x * 100)}%`).join('/')}` : 'LOD yok'} · çarpışma ${setup.collision}${subject.stats?.collisionHulls ? ` (${subject.stats.collisionHulls} UCX)` : ''}`
        )
      }
      if (subject.rigged) {
        const lods = parseLods(categoryRule(ctx)?.lods?.trim() || str(p.lods, '0.5,0.25,0.1'))
        if (lods.length) item.lods = lods
        if (bool(p.ik_rig, true)) {
          item.ik_rig = true
          item.retarget_source_ik_rig = getSettings().mannyIkRig
        }
      }
      items.push(item)
      for (const [label, f] of Object.entries(subject.animations ?? {})) copy(f, `A_${base}_${label}`)
    } else if (subject.kind === 'audioset') {
      const layers = subject.layers.map((l, i) => ({ file: copy(l.file, `SW_${base}_L${i}`), name: `SW_${base}_L${i}`, base_rpm: l.baseRpm }))
      items.push({ type: 'dynamic_sound', name: `MS_${base}`, dest: contentPath, file: '', layers, inputs: { idle: subject.dynamic.idleRpm, max: subject.dynamic.maxRpm } })
      ctx.log(
        L(
          `Dinamik ses: ${layers.length} katman → MS_${base} (girişler: RPM, Throttle)`,
          `Dynamic sound: ${layers.length} layers → MS_${base} (inputs: RPM, Throttle)`,
          `动态声音：${layers.length} 层 → MS_${base}（输入：RPM、Throttle）`
        )
      )
    } else if (subject.kind === 'animation') {
      const fbx = copy(subject.fbx, subject.clip)
      const targets: { mesh: string; base: string }[] = []
      const par = ctx.parent
      if (par && (par.kind === 'character' || par.kind === 'creature')) {
        const pbase = assetBaseName(par)
        targets.push({ mesh: `${uePaths(ctx.bible, par).flat}/${t.naming.skeletalMesh}${pbase}`, base: pbase })
      }
      items.push({
        type: 'animation',
        name: subject.clip,
        file: fbx,
        dest: `${root}/${organized ? 'Animations' : 'Animation'}/SOMA`,
        soma_dest: `${root}/${organized ? 'Animations' : 'Animation'}/SOMA`,
        root_motion: subject.rootMotion === 'root',
        loop: !!subject.loop,
        markers: subject.motion?.markers ?? null,
        targets
      })
      ctx.log(
        targets.length
          ? `Animasyon → ${targets[0].base} karakterine retarget edilecek`
          : L(
              'Animasyon ortak SOMA iskeletine aktarılacak (bağlı karakter yok)',
              'The animation will be imported onto the shared SOMA skeleton (no character linked)',
              '动画将导入到共享的 SOMA 骨架上（未关联角色）'
            )
      )
    } else if (subject.kind === 'image' && subject.flipbook) {
      // VFX: atlas → flipbook materyali (MI) → Niagara sistemi
      const fb = subject.flipbook
      const tex = `${t.naming.texture}${base}_Flipbook`
      const mi = `${t.naming.materialInstance}${base}`
      items.push({ type: 'flipbook', file: copy(subject.files[0], tex), name: tex, dest: contentPath, material: mi, niagara: bool(p.niagara, true) ? `NS_${base}` : '', ...fb })
      niagara = { mi: `${contentPath}/${mi}.${mi}`, behavior: fb.behavior }
      ctx.log(
        L(
          `VFX: ${tex} → ${mi} → NS_${base} (${fb.frames} kare, ${fb.blend === 'additive' ? 'toplamalı' : 'saydam'})`,
          `VFX: ${tex} → ${mi} → NS_${base} (${fb.frames} frames, ${fb.blend === 'additive' ? 'additive' : 'translucent'})`,
          `特效：${tex} → ${mi} → NS_${base}（${fb.frames} 帧，${fb.blend === 'additive' ? '叠加' : '半透明'}）`
        )
      )
    } else if (subject.kind === 'image' && subject.ui) {
      const ui = subject.ui
      const pixel = !!ui.pixel
      const tex = `${t.naming.texture}${base}`
      if (ui.use === 'icon') {
        subject.files.forEach((f, i) => {
          const size = ui.sizes?.[i]
          const name = `${tex}_Icon${size ? `_${size}` : ''}`
          items.push({ type: 'ui_texture', file: copy(f, name), name, dest: contentPath, pixel })
        })
        ctx.log(
          L(
            `İkon: ${subject.files.length} boyut${ui.sizes ? ` (${ui.sizes.join(', ')} px)` : ''} → UI dokusu`,
            `Icon: ${subject.files.length} size${subject.files.length === 1 ? '' : 's'}${ui.sizes ? ` (${ui.sizes.join(', ')} px)` : ''} → UI texture`,
            `图标：${subject.files.length} 个尺寸${ui.sizes ? `（${ui.sizes.join('、')} px）` : ''} → UI 纹理`
          )
        )
      } else if (ui.use === 'ui') {
        items.push({
          type: 'ui_texture',
          file: copy(subject.files[0], tex),
          name: tex,
          dest: contentPath,
          pixel,
          nine: ui.nine ?? null,
          width: ui.width,
          height: ui.height,
          brush: ui.nine ? `SB_${base}` : ''
        })
        ctx.log(
          L(
            `Arayüz öğesi: ${tex}${ui.nine ? ` + 9-slice fırça SB_${base} (kenarlar ${ui.nine.join('/')} px)` : ''}`,
            `UI element: ${tex}${ui.nine ? ` + 9-slice brush SB_${base} (borders ${ui.nine.join('/')} px)` : ''}`,
            `UI 元素：${tex}${ui.nine ? ` + 九宫格画刷 SB_${base}（边距 ${ui.nine.join('/')} px）` : ''}`
          )
        )
      } else if (ui.use === 'sprite') {
        items.push({ type: 'paper_sprite', file: copy(subject.files[0], tex), name: tex, dest: contentPath, sprite: `SPR_${base}`, pixel })
        ctx.log(`Paper2D sprite: SPR_${base}`)
      } else {
        items.push({ type: 'paper_tileset', file: copy(subject.files[0], tex), name: tex, dest: contentPath, tileset: `TS_${base}`, tile: ui.tile ?? 32, pixel })
        ctx.log(
          L(
            `Paper2D tileset: TS_${base} (${ui.cols}×${ui.rows} karo, ${ui.tile} px)`,
            `Paper2D tileset: TS_${base} (${ui.cols}×${ui.rows} tiles, ${ui.tile} px)`,
            `Paper2D 瓦片集：TS_${base}（${ui.cols}×${ui.rows} 个瓦片，${ui.tile} px）`
          )
        )
      }
    } else if (subject.kind === 'image' && subject.maps && Object.keys(subject.maps).length) {
      // PBR seti → dokular + master materyalden instance (Height yalnız doku olarak gelir)
      const textures: Record<string, string> = {}
      for (const [role, f] of Object.entries(subject.maps)) textures[role] = copy(f, `${t.naming.texture}${base}_${role}`)
      // ORM ile ayrı haritalar birlikteyse ayrı haritalar yeter; ORM yine doku olarak içe aktarılır
      items.push({
        type: 'material',
        name: `${t.naming.materialInstance}${base}`,
        dest: contentPath,
        file: '',
        textures,
        variant: materialVariant(str(p.material, 'category'), ctx.asset.category, categoryRule(ctx))
      })
      ctx.log(`Materyal: ${t.naming.materialInstance}${base} ← ${Object.keys(textures).join(', ')}`)
    } else if (subject.kind === 'image') {
      subject.files.forEach((f, i) => {
        const name = `${t.naming.texture}${base}${subject.files.length > 1 ? `_${i + 1}` : ''}`
        items.push({ file: copy(f, name), dest: contentPath, name, type: 'texture' })
      })
    } else if (subject.kind === 'audio') {
      const purpose = subject.meta?.purpose ?? purposeOf(ctx.asset.kind, ctx.asset.role ?? ctx.asset.name)
      const loop = subject.meta?.loop ?? subject.target?.loop ?? false
      const names: string[] = []
      subject.files.forEach((f, i) => {
        const stem = path.basename(f, path.extname(f))
        // düzenli düzende her ses asset'in adını taşır (dışarıdan eklenen "hit.wav" → S_P01_Kutu_Hit): Unreal'da bulunabilsin
        const name = organized && !stem.includes(base) ? `${t.naming.sound}${base}_${safeName(stem) || String(i + 1).padStart(2, '0')}` : stem
        names.push(name)
        items.push({ file: copy(f, name), dest: contentPath, name, type: 'sound', purpose, loop, subtitle: subject.meta?.text ?? '', speaker: subject.meta?.character ?? '' })
      })
      // Varyasyonlu efekt: her çalışta rastgele biri (ayak sesi, çarpma, silah)
      if (names.length > 1 && !loop && (purpose === 'sfx' || purpose === 'ui')) {
        items.push({ type: 'sound_variants', name: `MS_${base}`, dest: contentPath, file: '', waves: names.map((n) => `${contentPath}/${n}`), purpose })
        ctx.log(
          L(
            `Varyasyon seti: ${names.length} ses → MS_${base} (rastgele seçim, hafif perde/ses farkı)`,
            `Variation set: ${names.length} sounds → MS_${base} (random pick, slight pitch/volume variation)`,
            `变体集：${names.length} 个声音 → MS_${base}（随机选择，轻微的音高/音量变化）`
          )
        )
      }
    } else if (subject.kind === 'musicset') {
      const states = subject.states.map((st, i) => ({ file: copy(st.file, `${t.naming.sound}MUS_${base}_S${i}`), name: `${t.naming.sound}MUS_${base}_S${i}`, label: st.label }))
      items.push({ type: 'music_states', name: `MS_MUS_${base}`, dest: contentPath, file: '', states, bpm: subject.meta?.bpm ?? 0 })
      ctx.log(L('Uyarlanabilir müzik: ', 'Adaptive music: ', '自适应音乐：') + `${states.map((x, i) => `${i}=${x.label}`).join(', ')} → MS_MUS_${base} (` + L('giriş', 'input', '输入') + ': State)')
    } else {
      throw new Error(`Export desteklenmiyor: ${subject.kind}`)
    }

    // Unreal import betiği: hem otomatik çalıştırılır hem elle çalıştırmak için saklanır
    // meta: içe aktarılan her asset'e AssetForge.<anahtar> metaverisi olarak yazılır (Unreal'da kaynağı belli olsun)
    const meta: Record<UeMetaKey, string> = { Id: ctx.asset.id, Name: ctx.asset.name, Kind: ctx.asset.kind, Category: ctx.asset.category, Parent: ctx.parent?.id ?? '', Project: ctx.bible.projectName }
    // Mobil hedef: mobil işleyici Nanite çizmez → Nanite yerine LOD'lar; Unreal'daki dokular en çok MOBILE.maxTextureSize
    const mobile = isMobile(ctx.bible)
    if (mobile) {
      let n = 0
      for (const it of items) {
        if (it.type !== 'static_mesh' || !it.nanite) continue
        it.nanite = false
        if (!(Array.isArray(it.lods) && it.lods.length)) it.lods = MOBILE.lods
        n++
      }
      const sounds = items.some((it) => ['sound', 'music_states', 'dynamic_sound'].includes(String(it.type)))
      ctx.log(
        L(
          `Mobil hedef: dokular en çok ${MOBILE.maxTextureSize} px${n ? `, ${n} mesh'te Nanite yerine LOD ${MOBILE.lods.map((x) => `${Math.round(x * 100)}%`).join('/')}` : ''}${sounds ? ', sesler mobil yükleme ve sıkıştırmayla' : ''}`,
          `Mobile target: textures at most ${MOBILE.maxTextureSize} px${n ? `, LOD ${MOBILE.lods.map((x) => `${Math.round(x * 100)}%`).join('/')} instead of Nanite on ${n} mesh(es)` : ''}${sounds ? ', sounds with mobile loading and compression' : ''}`,
          `移动端目标：纹理最大 ${MOBILE.maxTextureSize} px${n ? `，对 ${n} 个网格使用 LOD ${MOBILE.lods.map((x) => `${Math.round(x * 100)}%`).join('/')} 代替 Nanite` : ''}${sounds ? '，声音采用移动端加载与压缩' : ''}`
        )
      )
    }
    const collections = ctx.asset ? ueCollectionPlan(ctx.bible, ctx.asset) : null
    const script = importScript({ master_material: t.masterMaterial, forge_root: root, items, meta, mobile: mobileManifest(ctx.bible), collections })
    const scriptFile = path.join(exportDir, `ue_import_${ctx.job.id}.py`)
    fs.writeFileSync(scriptFile, script)
    ctx.log(L(`Export klasörü: ${exportDir}`, `Export folder: ${exportDir}`, `导出文件夹：${exportDir}`))

    if (bool(p.auto_import, true)) {
      try {
        const r = await runInUe(script)
        const line = r.output.split('\n').find((l) => l.startsWith('FORGE_RESULT '))
        if (!r.success)
          ctx.warn(L(`Unreal import hatası: ${r.result || r.output.slice(-400)}`, `Unreal import error: ${r.result || r.output.slice(-400)}`, `Unreal 导入错误：${r.result || r.output.slice(-400)}`))
        else {
          ctx.log(`Unreal'a import edildi → ${contentPath}`)
          try {
            const res = JSON.parse(line ? line.slice(13) : '[]') as { name: string; errors: string[]; notes?: string[]; niagara?: { system: string; created: boolean } }[]
            for (const e of res) {
              for (const n of e.notes ?? []) logNote(ctx, e.name, n)
              for (const er of e.errors) ctx.warn(`${e.name}: ${er}`)
              if (e.niagara && niagara) await setupNiagara(ctx, e.niagara, niagara, base)
            }
          } catch {
            /* sonuç satırı yok */
          }
          // Interchange materyali / dokuları betik bittikten sonra bitirip kirli bırakabilir (derleme diskteki hâli kullanır):
          // hedef klasörlerde kalanlar kaydedilir
          // (bu ek adım başarısız olursa içe aktarma başarısız sayılmaz)
          let saved: string[] = []
          try {
            saved = await saveDirtyIn([...new Set(items.map((i) => String(i.dest ?? '')).filter(Boolean))])
          } catch {
            /* editör meşgul / bağlantı koptu */
          }
          if (saved.length) ctx.log(L(`  ✓ kaydedildi: ${saved.join(', ')}`, `  ✓ saved: ${saved.join(', ')}`, `  ✓ 已保存：${saved.join(', ')}`))
        }
      } catch (e) {
        ctx.warn(
          L(
            `Unreal'a otomatik import yapılamadı (${(e as Error).message}). Elle: Unreal → File → Execute Python Script → ${scriptFile}`,
            `Auto import into Unreal failed (${(e as Error).message}). By hand: Unreal → File → Execute Python Script → ${scriptFile}`,
            `自动导入到 Unreal 失败（${(e as Error).message}）。可手动执行：Unreal → File → Execute Python Script → ${scriptFile}`
          )
        )
      }
    }
    return { outputs: {} }
  }
}

/** Unreal betiğinin notu: "! " ile başlayan başarısızlıktır (uyarı), "· " ile başlayan bilgidir, gerisi tamamlanan adım */
export function logNote(ctx: Pick<ExecCtx, 'log' | 'warn'>, name: string, n: string): void {
  if (n.startsWith('! ')) ctx.warn(`${name}: ${n.slice(2)}`)
  else if (n.startsWith('· ')) ctx.log(`  ${n}`)
  else ctx.log(`  ✓ ${n}`)
}

async function setupNiagara(ctx: ExecCtx, ns: { system: string; created: boolean }, fx: { mi: string; behavior: VfxBehavior }, base: string): Promise<void> {
  const sys = ns.system.split('/').pop()?.split('.')[0] ?? ns.system
  if (!ns.created) {
    ctx.log(
      L(
        `  · ${sys} zaten vardı; emitter eklenmedi (yeniden kurmak için Unreal’da silin)`,
        `  · ${sys} already existed; no emitter added (delete it in Unreal to rebuild)`,
        `  · ${sys} 已存在，未添加发射器（如需重建，请在 Unreal 中删除它）`
      )
    )
    return
  }
  try {
    for (const n of await buildNiagara({ system: ns.system, material: fx.mi, behavior: fx.behavior, emitterName: base })) ctx.log(`  ✓ ${n}`)
  } catch (e) {
    const tpl = NIAGARA_TEMPLATE[fx.behavior].split('.').pop()
    ctx.warn(
      L(
        `Niagara emitter’ı kurulamadı (${(e as Error).message.slice(0, 200)}). Elle: ${sys} → emitter ekle “${tpl}” → Sprite Renderer → Material = ${fx.mi.split('.').pop()}`,
        `Could not set up the Niagara emitter (${(e as Error).message.slice(0, 200)}). By hand: ${sys} → add emitter “${tpl}” → Sprite Renderer → Material = ${fx.mi.split('.').pop()}`,
        `无法设置 Niagara 发射器（${(e as Error).message.slice(0, 200)}）。可手动操作：${sys} → 添加发射器“${tpl}” → Sprite Renderer → Material = ${fx.mi.split('.').pop()}`
      )
    )
  }
}

export function getExecutor(type: string): Executor {
  const ex = executors[type]
  if (!ex) throw new Error(`Bilinmeyen node tipi: ${type}`)
  return ex
}
