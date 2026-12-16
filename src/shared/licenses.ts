// SPDX-License-Identifier: AGPL-3.0-only
// Köken ve lisans defteri: hangi asset hangi servis / modelle, hangi lisansla üretildi; ticari kullanım durumu,
// Steam AI içerik beyanı taslağı. Lisanslar değişebilir: notlar yol göstericidir, yayından önce güncel metni okuyun.
import type { AssetKind, AssetSpec, Job, ParamValue, Pipeline, Project, Provenance } from './types'
import { L } from './i18n'
import { PRODUCED } from './ueAudit'

export type Commercial = 'yes' | 'conditional' | 'no' | 'unknown'

export interface LicenseInfo {
  id: string
  name: string
  url: string
  commercial: Commercial
  /** Türkçe kısa koşul notu */
  note: string
}

const lic = (id: string, name: string, url: string, commercial: Commercial, note: string): LicenseInfo => ({ id, name, url, commercial, note })

export const LICENSES: Record<string, LicenseInfo> = {
  none: lic('none', 'Kendi işiniz', '', 'yes', 'Yapay zekâ kullanılmadı (yerel işleme ya da sizin dosyanız).'),
  'apache-2.0': lic('apache-2.0', 'Apache 2.0', 'https://www.apache.org/licenses/LICENSE-2.0', 'yes', 'Ticari kullanım serbest.'),
  mit: lic('mit', 'MIT', 'https://opensource.org/license/mit', 'yes', 'Ticari kullanım serbest.'),
  'openrail++': lic(
    'openrail++',
    'CreativeML Open RAIL++-M',
    'https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/blob/main/LICENSE.md',
    'yes',
    L('Ticari kullanım serbest; lisanstaki kullanım kısıtlamaları geçerli.', 'Commercial use allowed; the license’s use restrictions apply.', '允许商业使用；许可证中的使用限制仍然适用。')
  ),
  'flux-dev': lic(
    'flux-dev',
    'FLUX.1 [dev] Non-Commercial License',
    'https://huggingface.co/black-forest-labs/FLUX.1-dev/blob/main/LICENSE.md',
    'conditional',
    L(
      'Model ticari olmayan lisansla gelir; lisans çıktıların ticari kullanımına izin verir, modeli ticari bir hizmette çalıştırmak ayrı lisans ister.',
      'The model comes with a non-commercial license; the license allows commercial use of outputs, but running the model in a commercial service needs a separate license.',
      '该模型采用非商业许可证；许可证允许对生成结果进行商业使用，但在商业服务中运行该模型需要单独的许可证。'
    )
  ),
  'stability-community': lic(
    'stability-community',
    'Stability AI Community License',
    'https://stability.ai/community-license-agreement',
    'conditional',
    L(
      'Yıllık geliri 1 M USD altındaki kişi ve şirketlere ticari kullanım ücretsiz; üstü kurumsal lisans ister.',
      'Commercial use is free for people and companies under $1M yearly revenue; above that an enterprise license is needed.',
      '年收入低于 100 万美元的个人和公司可免费用于商业用途；超过则需获得企业许可证。'
    )
  ),
  'hunyuan3d-community': lic(
    'hunyuan3d-community',
    'Tencent Hunyuan 3D 2.1 Community License',
    'https://huggingface.co/tencent/Hunyuan3D-2.1/blob/main/LICENSE',
    'conditional',
    L(
      'AB, Birleşik Krallık ve Güney Kore’de kullanım lisansa dahil değil; aylık 1 M üstü aktif kullanıcıda Tencent’ten lisans gerekir.',
      'Use in the EU, UK and South Korea is not covered by the license; above 1M monthly active users a license from Tencent is needed.',
      '欧盟、英国和韩国的使用不在该许可证覆盖范围内；月活跃用户超过 100 万时需向 Tencent 获得许可证。'
    )
  ),
  'nvidia-open-model': lic(
    'nvidia-open-model',
    'NVIDIA Open Model License',
    'https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-open-model-license/',
    'yes',
    'Ticari kullanım serbest.'
  ),
  'meshy-paid': lic('meshy-paid', 'Meshy (ücretli plan)', 'https://www.meshy.ai/terms-of-use', 'yes', 'Ücretli planda üretilen varlıklar size aittir ve gizlidir.'),
  'meshy-free': lic(
    'meshy-free',
    L('Meshy (ücretsiz plan, CC BY 4.0)', 'Meshy (free plan, CC BY 4.0)', 'Meshy（免费方案，CC BY 4.0）'),
    'https://www.meshy.ai/terms-of-use',
    'conditional',
    L(
      'Ücretsiz planda varlıklar CC BY 4.0 ile herkese açıktır: Meshy’ye atıf gerekir.',
      'On the free plan, assets are public under CC BY 4.0: attribution to Meshy is required.',
      '免费方案下，资产以 CC BY 4.0 公开：需要署名 Meshy。'
    )
  ),
  'elevenlabs-paid': lic('elevenlabs-paid', 'ElevenLabs (ücretli plan)', 'https://elevenlabs.io/terms-of-use', 'yes', 'Ücretli planlarda ticari kullanım serbest.'),
  'elevenlabs-free': lic('elevenlabs-free', 'ElevenLabs (ücretsiz plan)', 'https://elevenlabs.io/terms-of-use', 'no', 'Ücretsiz planda ticari kullanım yok ve atıf gerekir.'),
  openai: lic('openai', 'OpenAI kullanım koşulları', 'https://openai.com/policies/terms-of-use', 'yes', 'Çıktılar size aittir; kullanım politikaları geçerli.'),
  llm: lic('llm', 'Dil modeli (yalnızca metin)', '', 'yes', 'Prompt yazımı ve kalite kontrolü; oyuna giren içerik değildir.'),
  unknown: lic('unknown', 'Bilinmiyor', '', 'unknown', 'Servisin ya da modelin lisansını kontrol edip defterde not edin.')
}

export interface ServiceInfo {
  label: string
  /** Oyuna giren içeriği yapay zekâ üretir */
  ai: boolean
  /** Yalnızca yardımcı (prompt, kalite kontrol): içerik üretmez */
  assist?: boolean
  license: string
}

export const SERVICES: Record<string, ServiceInfo> = {
  meshy: { label: 'Meshy', ai: true, license: 'meshy-paid' },
  'openai-image': { label: L('OpenAI görsel', 'OpenAI image', 'OpenAI 图像'), ai: true, license: 'openai' },
  'openai-audio': { label: L('OpenAI ses', 'OpenAI audio', 'OpenAI 音频'), ai: true, license: 'openai' },
  elevenlabs: { label: 'ElevenLabs', ai: true, license: 'elevenlabs-paid' },
  comfyui: { label: L('ComfyUI (yerel model)', 'ComfyUI (local model)', 'ComfyUI（本地模型）'), ai: true, license: 'unknown' },
  kimodo: { label: 'NVIDIA Kimodo', ai: true, license: 'nvidia-open-model' },
  llm: { label: L('Dil modeli', 'Language model', '语言模型'), ai: false, assist: true, license: 'llm' },
  custom: { label: L('Özel servis', 'Custom service', '自定义服务'), ai: true, license: 'unknown' },
  local: { label: L('Yerel işleme', 'Local processing', '本地处理'), ai: false, license: 'none' },
  user: { label: L('Sizin dosyanız', 'Your file', '你的文件'), ai: false, license: 'none' }
}

export interface ModelInfo {
  label: string
  license: string
}

export const MODELS: Record<string, ModelInfo> = {
  'flux-schnell': { label: 'FLUX.1 [schnell]', license: 'apache-2.0' },
  'flux-dev': { label: 'FLUX.1 [dev]', license: 'flux-dev' },
  sdxl: { label: 'Stable Diffusion XL', license: 'openrail++' },
  sd35: { label: 'Stable Diffusion 3.5', license: 'stability-community' },
  'hunyuan3d-2.1': { label: 'Hunyuan3D 2.1', license: 'hunyuan3d-community' },
  trellis2: { label: 'TRELLIS.2', license: 'mit' },
  'ace-step': { label: 'ACE-Step', license: 'apache-2.0' },
  'stable-audio-open': { label: 'Stable Audio Open 1.0', license: 'stability-community' },
  'qwen-image': { label: 'Qwen-Image', license: 'apache-2.0' },
  wan: { label: 'Wan 2.x', license: 'apache-2.0' },
  hidream: { label: 'HiDream-I1', license: 'mit' },
  // Servise özgü modeller (lisans servisten / plandan gelir)
  'meshy-image': { label: L('Text to Image', 'Text to Image', '文生图'), license: 'meshy-paid' },
  'meshy-text3d': { label: L('Text to 3D', 'Text to 3D', '文生 3D'), license: 'meshy-paid' },
  'meshy-image3d': { label: L('Image to 3D', 'Image to 3D', '图生 3D'), license: 'meshy-paid' },
  'meshy-retexture': { label: L('Retexture', 'Retexture', '重绘纹理'), license: 'meshy-paid' },
  'meshy-remesh': { label: L('Remesh', 'Remesh', '重构网格'), license: 'meshy-paid' },
  'meshy-rig': { label: L('Auto-rig', 'Auto-rig', '自动绑定'), license: 'meshy-paid' },
  'eleven-music': { label: 'Eleven Music', license: 'elevenlabs-paid' },
  'kimodo-soma': { label: 'Kimodo SOMA', license: 'nvidia-open-model' }
}

/** ComfyUI workflow metnindeki model dosya adlarından modeli bulur (ilk eşleşen) */
const COMFY_RULES: [RegExp, string][] = [
  [/hunyuan3d/i, 'hunyuan3d-2.1'],
  [/trellis/i, 'trellis2'],
  [/ace[_-]?step/i, 'ace-step'],
  [/stable[_-]?audio/i, 'stable-audio-open'],
  [/flux1?[_.-]?schnell/i, 'flux-schnell'],
  [/flux1?[_.-]?dev/i, 'flux-dev'],
  [/qwen[_-]?image/i, 'qwen-image'],
  [/hidream/i, 'hidream'],
  [/wan2[._]?\d/i, 'wan'],
  [/sd3\.?5|stable[_-]?diffusion[_-]?3/i, 'sd35'],
  [/sd_?xl|sdxl/i, 'sdxl']
]

export function detectComfyModel(workflowText: string): string | undefined {
  return COMFY_RULES.find(([re]) => re.test(workflowText))?.[1]
}

/** Düğüm türünden varsayılan köken (çalışırken yürütücü model / workflow / seed ekler) */
export function nodeProvenance(type: string, params: Record<string, ParamValue> = {}): Provenance {
  if (type === 'image.meshy') return { service: 'meshy', model: 'meshy-image' }
  if (type.startsWith('model.meshy.')) return { service: 'meshy', model: type.replace(/^model\.meshy\./, 'meshy-') }
  if (type === 'image.openai') return { service: params.provider ? 'custom' : 'openai-image', model: String(params.model || '') || undefined }
  if (type === 'audio.speech') return { service: params.provider ? 'custom' : 'openai-audio' }
  if (type === 'audio.elevenlabs' || type === 'audio.engine' || type === 'audio.voice_eleven') return { service: 'elevenlabs' }
  if (type === 'audio.music') return params.provider === 'comfy' ? { service: 'comfyui' } : { service: 'elevenlabs', model: 'eleven-music' }
  if (type === 'image.comfyui' || type === 'comfy.workflow') return { service: 'comfyui' }
  if (type === 'anim.kimodo') return { service: 'kimodo', model: 'kimodo-soma' }
  if (type === 'prompt.generate' || type === 'qa.review') return { service: 'llm' }
  if (type === 'gradio.app' || type === 'http.request' || type === 'agent.task') return { service: 'custom' }
  if (type === 'image.file' || type === 'model.file') return { service: 'user' }
  return { service: 'local' }
}

export interface PlanInfo {
  /** Ücretli planı olan servisler (ör. meshy, elevenlabs) */
  paidPlans: string[]
}

/** Kökenin lisansı: model bilinirse modelinki, Meshy / ElevenLabs'te plana göre */
export function licenseOf(p: Provenance, plans: PlanInfo): LicenseInfo {
  if (p.service === 'meshy') return LICENSES[plans.paidPlans.includes('meshy') ? 'meshy-paid' : 'meshy-free']
  if (p.service === 'elevenlabs') return LICENSES[plans.paidPlans.includes('elevenlabs') ? 'elevenlabs-paid' : 'elevenlabs-free']
  const m = p.model ? MODELS[p.model] : undefined
  if (m) return LICENSES[m.license]
  return LICENSES[SERVICES[p.service]?.license ?? 'unknown'] ?? LICENSES.unknown
}

const RANK: Record<Commercial, number> = { yes: 0, conditional: 1, unknown: 2, no: 3 }
export const worst = (xs: Commercial[]): Commercial => xs.reduce<Commercial>((a, b) => (RANK[b] > RANK[a] ? b : a), 'yes')

export const COMMERCIAL_LABEL: Record<Commercial, string> = {
  yes: L('Ticari kullanılabilir', 'Commercial use OK', '可商用'),
  conditional: L('Koşullu', 'Conditional', '有条件的'),
  no: L('Ticari kullanılamaz', 'No commercial use', '不可商用'),
  unknown: L('Bilinmiyor', 'Unknown', '未知')
}

export const modelLabel = (p: Provenance) => (p.model ? (MODELS[p.model]?.label ?? p.model) : '')

// ---------------------------------------------------------------------------
// Defter

export interface LedgerStep {
  node: string
  service: string
  model: string
  workflow?: string
  license: LicenseInfo
  ai: boolean
  seed?: number
}

export interface LedgerEntry {
  assetId: string
  assetName: string
  kind: AssetKind
  category: string
  /** Son başarılı iş */
  jobId?: string
  date?: number
  produced: boolean
  /** Oyuna giren içeriği yapay zekâ üretti */
  ai: boolean
  steps: LedgerStep[]
  commercial: Commercial
  prompt?: string
  notes: string[]
  usd: number
  /** Üretilmiş ama hiçbir adımının kaynağı bilinmiyor (adım kaydı yok, hattı silinmiş) */
  untraced?: boolean
}

/** Eski işlerde köken yoksa düğüm türü hattan bulunur */
function provFor(job: Job, nodeId: string, pipelines: Pipeline[]): Provenance | undefined {
  const st = job.nodes[nodeId]
  if (st?.provenance) return st.provenance
  const node = pipelines.find((p) => p.id === job.pipelineId)?.nodes.find((n) => n.id === nodeId)
  return node ? nodeProvenance(node.type, node.params) : undefined
}

export function buildLedger(project: Project, jobs: Job[], plans: PlanInfo): LedgerEntry[] {
  const latest = new Map<string, Job>()
  for (const j of jobs) if (j.status === 'done' && (!latest.has(j.assetId) || (j.finishedAt ?? 0) > (latest.get(j.assetId)!.finishedAt ?? 0))) latest.set(j.assetId, j)
  return project.assets.map((a: AssetSpec) => {
    const job = latest.get(a.id)
    // "Üretildi" işaretli ama başarılı işi yok (elle işaretlenmiş ya da işi kuyruktan silinmiş): üretilmiş sayılır,
    // kaynağı bilinmez; yoksa Steam taslağı yapay zekâyla yapılmış bir asset için "yapay zekâ içermez" diyebilirdi
    const marked = !job && a.status === PRODUCED
    const steps: LedgerStep[] = []
    let prompt: string | undefined
    // Hiçbir adımın kaynağı bilinmiyorsa (adım kaydı yok, hattı da silinmiş) "yapay zekâsız, ticari serbest" sayılmaz
    let traced = false
    if (job) {
      for (const [nodeId, st] of Object.entries(job.nodes)) {
        if (st.status !== 'done') continue
        const out = Object.values(st.outputs ?? {}).find((x) => x?.kind === 'prompt')
        if (out?.kind === 'prompt' && !prompt) prompt = out.prompt.prompt
        const p = provFor(job, nodeId, project.pipelines)
        if (p) traced = true
        if (!p || p.service === 'local') continue
        const svc = SERVICES[p.service] ?? SERVICES.custom
        steps.push({ node: nodeId, service: svc.label, model: modelLabel(p), workflow: p.workflow, license: licenseOf(p, plans), ai: svc.ai, seed: p.seed })
      }
    }
    const ai = steps.some((s) => s.ai)
    const content = steps.filter((s) => s.ai || s.service === SERVICES.user.label)
    const commercial = job && traced ? worst(content.map((s) => s.license.commercial)) : 'unknown'
    const notes = [...new Set(content.filter((s) => s.license.commercial !== 'yes').map((s) => `${s.service}${s.model ? ` / ${s.model}` : ''}: ${s.license.note}`))]
    if (marked)
      notes.push(
        L(
          '“Üretildi” olarak işaretli ama iş kaydı yok (elle işaretlenmiş ya da iş kuyruktan silinmiş): üreten aracı elle kontrol edin',
          'Marked “Generated” but has no job record (marked by hand, or its job was deleted from the queue): check the tool that made it by hand',
          '标记为“已生成”但没有任务记录（手动标记，或任务已从队列中删除）：请手动检查生成它的工具'
        )
      )
    else if (!job) notes.push(L('Henüz üretilmedi', 'Not generated yet', '尚未生成'))
    else if (!traced)
      notes.push(
        L(
          'Üreten araç kayıtlı değil (iş kaydında adım bilgisi yok ya da hattı silinmiş): elle kontrol edin',
          'The tool that made it is not recorded (the job has no step records, or its pipeline was deleted): check it by hand',
          '生成它的工具没有记录（该任务没有步骤记录，或其管线已被删除）：请手动检查'
        )
      )
    return {
      assetId: a.id,
      assetName: a.name,
      kind: a.kind,
      category: a.category,
      jobId: job?.id,
      date: job?.finishedAt,
      produced: !!job || marked,
      ai,
      steps,
      commercial,
      prompt,
      notes,
      usd: job?.cost.claudeUsd ?? 0,
      ...((job && !traced) || marked ? { untraced: true } : {})
    }
  })
}

const csvq = (v: unknown) => {
  const s = String(v ?? '')
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function ledgerCsv(entries: LedgerEntry[]): string {
  const head = ['AssetId', 'Asset', 'Kind', 'Category', 'Produced', 'Date', 'AI', 'Services', 'Models', 'Licenses', 'Commercial', 'Seeds', 'Prompt', 'Notes', 'JobId']
  const rows = entries.map((e) => [
    e.assetId,
    e.assetName,
    e.kind,
    e.category,
    e.produced ? 'yes' : 'no',
    e.date ? new Date(e.date).toISOString() : '',
    e.ai ? 'yes' : 'no',
    [...new Set(e.steps.map((s) => s.service))].join('; '),
    [...new Set(e.steps.map((s) => s.model).filter(Boolean))].join('; '),
    [...new Set(e.steps.map((s) => s.license.name))].join('; '),
    e.commercial,
    e.steps
      .map((s) => s.seed)
      .filter((x) => x !== undefined)
      .join('; '),
    e.prompt ?? '',
    e.notes.join(' | '),
    e.jobId ?? ''
  ])
  return [head, ...rows].map((r) => r.map(csvq).join(',')).join('\n') + '\n'
}

export function ledgerMarkdown(project: Project, entries: LedgerEntry[]): string {
  const produced = entries.filter((e) => e.produced)
  const count = (c: Commercial) => produced.filter((e) => e.commercial === c).length
  const lines = [
    `# Köken ve lisans defteri — ${project.name}`,
    '',
    L(
      `Tarih: ${new Date().toISOString().slice(0, 10)} · Asset: ${entries.length} · Üretilen: ${produced.length} · Yapay zekâ ile: ${produced.filter((e) => e.ai).length}`,
      `Date: ${new Date().toISOString().slice(0, 10)} · Assets: ${entries.length} · Generated: ${produced.length} · With AI: ${produced.filter((e) => e.ai).length}`,
      `日期：${new Date().toISOString().slice(0, 10)} · 资产：${entries.length} · 已生成：${produced.length} · AI 参与：${produced.filter((e) => e.ai).length}`
    ),
    '',
    `Ticari durum: ${COMMERCIAL_LABEL.yes} ${count('yes')} · ${COMMERCIAL_LABEL.conditional} ${count('conditional')} · ${COMMERCIAL_LABEL.unknown} ${count('unknown')} · ${COMMERCIAL_LABEL.no} ${count('no')}`,
    '',
    L(
      '> Lisans notları yol göstericidir. Yayından önce her servis ve modelin güncel lisansını okuyun.',
      '> License notes are guidance. Read the current license of every service and model before release.',
      '> 许可证说明仅供参考。发布前请阅读每个服务和模型的最新许可证。'
    ),
    '',
    L('| Asset | Tür | Servis / model | Lisans | Ticari | Not |', '| Asset | Kind | Service / model | License | Commercial | Note |', '| 资产 | 类型 | 服务 / 模型 | 许可证 | 商业用途 | 备注 |'),
    '|---|---|---|---|---|---|'
  ]
  for (const e of entries) {
    const svc = e.steps.filter((s) => s.ai || s.service === SERVICES.user.label).map((s) => (s.model ? `${s.service} / ${s.model}` : s.service))
    const lic = [...new Set(e.steps.filter((s) => s.ai).map((s) => (s.license.url ? `[${s.license.name}](${s.license.url})` : s.license.name)))]
    lines.push(
      `| ${e.assetName} | ${e.kind} | ${[...new Set(svc)].join('<br>') || '—'} | ${lic.join('<br>') || '—'} | ${COMMERCIAL_LABEL[e.commercial]} | ${e.notes.join('<br>').replace(/\|/g, '/')} |`
    )
  }
  return lines.join('\n') + '\n'
}

const CONTENT_TYPE: Record<AssetKind, string> = {
  model: '3D models and props',
  weapon: '3D models and props',
  vehicle: '3D models and props',
  character: 'characters and creatures',
  creature: 'characters and creatures',
  texture: 'textures and 2D art',
  image: 'textures and 2D art',
  icon: 'icons and UI art',
  ui: 'icons and UI art',
  sprite: 'textures and 2D art',
  tileset: 'textures and 2D art',
  sfx: 'sound effects',
  music: 'music',
  vfx: 'visual effects',
  animation: 'animations'
}

/** Steam yayın formundaki AI içerik beyanı için İngilizce taslak */
export function steamDisclosure(entries: LedgerEntry[]): string {
  const ai = entries.filter((e) => e.produced && e.ai)
  const untraced = entries.filter((e) => e.produced && e.untraced).length
  // Kaynağı bilinmeyen asset varken "yapay zekâ içermez" diye kesin konuşulmaz: taslağın başına kontrol notu
  const check = untraced ? [`[Check before submitting: ${untraced} generated asset${untraced > 1 ? 's have' : ' has'} no record of the tool that made ${untraced > 1 ? 'them' : 'it'}.]`, ''] : []
  if (!ai.length) return [...check, 'This game does not contain AI-generated content.'].join('\n')
  const groups = new Map<string, { n: number; tools: Set<string> }>()
  for (const e of ai) {
    const g = groups.get(CONTENT_TYPE[e.kind]) ?? { n: 0, tools: new Set<string>() }
    g.n++
    for (const s of e.steps.filter((x) => x.ai)) g.tools.add(s.model ? `${s.service.replace(' (yerel model)', '')} / ${s.model}` : s.service)
    groups.set(CONTENT_TYPE[e.kind], g)
  }
  const list = [...groups.entries()].map(([k, g]) => `- ${k} (${g.n} asset${g.n > 1 ? 's' : ''}; ${[...g.tools].join(', ')})`)
  return [
    ...check,
    'Pre-Generated AI content:',
    'We used AI tools during development to create part of the game content:',
    ...list,
    '',
    'All prompts were written by our team from the game’s art and audio direction. Every generated asset was checked by an automated quality review and by the developers, then edited and integrated by hand (cleanup, LODs, collision, materials, audio mastering). For each asset we keep a record of the tool, model, license and prompt that produced it.',
    '',
    'Live-Generated AI content:',
    'None. The game does not generate content with AI while it is running.'
  ].join('\n')
}
