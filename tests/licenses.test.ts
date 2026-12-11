// SPDX-License-Identifier: AGPL-3.0-only
// Köken ve lisans defteri: model tespiti, düğüm kökeni, plana göre lisans, defter, CSV / Markdown, Steam beyanı,
// ticari mod (hat denetimi ve iş açmayı engelleme)
import { describe, expect, it } from 'vitest'
import { buildLedger, detectComfyModel, ledgerCsv, ledgerMarkdown, licenseOf, nodeProvenance, steamDisclosure, worst } from '../src/shared/licenses'
import { checkPipelineLicenses } from '../src/main/engine/provenance'
import { Runner } from '../src/main/engine/runner'
import { defaultProject } from '../src/shared/templates'
import type { AssetSpec, Job, NodeRunState, Pipeline, Project } from '../src/shared/types'

const asset = (id: string, name: string, kind: string): AssetSpec => ({ id, name, kind, category: '', subcategory: '', description: '', extra: {} }) as unknown as AssetSpec
const done = (extra: Partial<NodeRunState> = {}): NodeRunState => ({ status: 'done', progress: 100, logs: [], attempts: 1, ...extra })
const job = (id: string, assetId: string, nodes: Record<string, NodeRunState>, finishedAt = 1000, pipelineId = 'p'): Job => ({
  id,
  pipelineId,
  pipelineName: '',
  assetId,
  assetName: '',
  status: 'done',
  createdAt: 0,
  finishedAt,
  outDir: '',
  nodes,
  cost: { claudeUsd: 0.5, meshyCredits: 0, audioChars: 0 },
  warnings: []
})

describe('model ve köken', () => {
  it('ComfyUI workflow metninden modeli bulur', () => {
    expect(detectComfyModel('{"ckpt_name": "flux1-schnell-fp8.safetensors"}')).toBe('flux-schnell')
    expect(detectComfyModel('"unet_name":"flux1-dev.safetensors"')).toBe('flux-dev')
    expect(detectComfyModel('sd_xl_base_1.0.safetensors')).toBe('sdxl')
    expect(detectComfyModel('hunyuan3d-dit-v2-1 ... also sdxl')).toBe('hunyuan3d-2.1')
    expect(detectComfyModel('ace_step_v1_3.5b.safetensors')).toBe('ace-step')
    expect(detectComfyModel('stable_audio_open_1.0.safetensors')).toBe('stable-audio-open')
    expect(detectComfyModel('my_custom_model.ckpt')).toBeUndefined()
  })
  it('düğüm türünden servis', () => {
    expect(nodeProvenance('model.meshy.text3d')).toEqual({ service: 'meshy', model: 'meshy-text3d' })
    expect(nodeProvenance('audio.music', { provider: 'comfy' })).toEqual({ service: 'comfyui' })
    expect(nodeProvenance('audio.music', {})).toMatchObject({ service: 'elevenlabs' })
    expect(nodeProvenance('image.openai', { provider: 'local-sd' }).service).toBe('custom')
    expect(nodeProvenance('blender.process').service).toBe('local')
    expect(nodeProvenance('image.file').service).toBe('user')
  })
  it('lisans plana ve modele göre', () => {
    expect(licenseOf({ service: 'meshy' }, { paidPlans: [] }).commercial).toBe('conditional')
    expect(licenseOf({ service: 'meshy' }, { paidPlans: ['meshy'] }).commercial).toBe('yes')
    expect(licenseOf({ service: 'elevenlabs' }, { paidPlans: [] }).commercial).toBe('no')
    expect(licenseOf({ service: 'comfyui', model: 'hunyuan3d-2.1' }, { paidPlans: [] }).note).toMatch(/AB, Birleşik Krallık/)
    expect(licenseOf({ service: 'comfyui' }, { paidPlans: [] }).commercial).toBe('unknown')
    expect(worst(['yes', 'conditional', 'unknown'])).toBe('unknown')
    expect(worst(['yes', 'no', 'conditional'])).toBe('no')
  })
})

describe('defter', () => {
  function setup(): { p: Project; jobs: Job[] } {
    const p = defaultProject('Satış')
    p.assets = [asset('A1', 'Kılıç', 'weapon'), asset('A2', 'Orman müziği', 'music'), asset('A3', 'Fıçı', 'model'), asset('A4', 'Taş doku', 'texture')]
    p.pipelines.push({ id: 'old', name: 'Eski', nodes: [{ id: 'gen', type: 'audio.elevenlabs', x: 0, y: 0, params: {} }], edges: [] } as unknown as Pipeline)
    const jobs = [
      job('j1', 'A1', {
        prompt: done({ provenance: { service: 'llm' }, outputs: { prompt: { kind: 'prompt', prompt: { prompt: 'iron sword, low poly' } as never } } }),
        model: done({ provenance: { service: 'meshy', model: 'meshy-text3d' } }),
        blend: done({ provenance: { service: 'local' } })
      }),
      job('j0', 'A1', { model: done({ provenance: { service: 'elevenlabs' } }) }, 500),
      job('j2', 'A2', { gen: done() }, 2000, 'old'),
      job('j3', 'A4', { img: done({ provenance: { service: 'comfyui', model: 'flux-schnell', workflow: 'FLUX', seed: 42 } }) })
    ]
    return { p, jobs }
  }
  it('her asset’in son başarılı işinden servis, model, lisans ve ticari durum', () => {
    const { p, jobs } = setup()
    const l = buildLedger(p, jobs, { paidPlans: [] })
    const by = (id: string) => l.find((e) => e.assetId === id)!
    expect(by('A1')).toMatchObject({ jobId: 'j1', ai: true, commercial: 'conditional', prompt: 'iron sword, low poly' })
    expect(by('A1').steps.map((s) => s.service)).toEqual(['Dil modeli', 'Meshy'])
    expect(by('A1').notes[0]).toMatch(/CC BY 4.0/)
    // köken kaydı olmayan eski iş: düğüm türü hattan bulunur
    expect(by('A2')).toMatchObject({ commercial: 'no', ai: true })
    expect(by('A3')).toMatchObject({ produced: false, commercial: 'unknown', notes: ['Henüz üretilmedi'] })
    expect(by('A4')).toMatchObject({ commercial: 'yes' })
    expect(by('A4').steps[0]).toMatchObject({ model: 'FLUX.1 [schnell]', seed: 42 })
    expect(buildLedger(p, jobs, { paidPlans: ['meshy', 'elevenlabs'] }).every((e) => !e.produced || e.commercial === 'yes')).toBe(true)
  })
  it('CSV, Markdown ve Steam beyanı', () => {
    const { p, jobs } = setup()
    const l = buildLedger(p, jobs, { paidPlans: [] })
    const csv = ledgerCsv(l).split('\n')
    expect(csv[0]).toBe('AssetId,Asset,Kind,Category,Produced,Date,AI,Services,Models,Licenses,Commercial,Seeds,Prompt,Notes,JobId')
    expect(csv.find((r) => r.startsWith('A4,'))).toMatch(/FLUX\.1 \[schnell\],Apache 2\.0,yes,42,/)
    const md = ledgerMarkdown(p, l)
    expect(md).toContain('Üretilen: 3 · Yapay zekâ ile: 3')
    expect(md).toContain('[Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0)')
    const steam = steamDisclosure(l)
    expect(steam).toContain('- 3D models and props (1 asset; Meshy / Text to 3D)')
    expect(steam).toContain('- textures and 2D art (1 asset; ComfyUI / FLUX.1 [schnell])')
    expect(steam).toContain('Live-Generated AI content:\nNone.')
    expect(steamDisclosure([])).toBe('This game does not contain AI-generated content.')
  })
  it('kaynağı izlenemeyen iş "yapay zekâsız, ticari serbest" sayılmaz', () => {
    const { p } = setup()
    // adım kaydı yok ve hattı da silinmiş: hiçbir adımın kaynağı bilinmiyor
    const lost = buildLedger(p, [job('jx', 'A3', {}, 1000, 'silinen-hat'), job('jy', 'A4', { a: done() }, 1000, 'silinen-hat')], { paidPlans: [] })
    const by = (id: string) => lost.find((e) => e.assetId === id)!
    expect(by('A3')).toMatchObject({ produced: true, ai: false, commercial: 'unknown', untraced: true })
    expect(by('A3').notes.join()).toMatch(/kayıtlı değil/)
    expect(by('A4')).toMatchObject({ commercial: 'unknown', untraced: true })
    expect(steamDisclosure(lost)).toMatch(/^\[Check before submitting: 2 generated assets have no record/)
    expect(steamDisclosure(lost)).toContain('This game does not contain AI-generated content.')
    // tamamen yerel bir hat izlenebilir: ticari serbest kalır
    const local = buildLedger(p, [job('jz', 'A3', { b: done({ provenance: { service: 'local' } }) })], { paidPlans: [] })
    expect(local.find((e) => e.assetId === 'A3')).toMatchObject({ ai: false, commercial: 'yes' })
    expect(local.find((e) => e.assetId === 'A3')?.untraced).toBeUndefined()
  })
  it('“Üretildi” işaretli ama işi olmayan asset üretilmiş ve kaynağı bilinmez sayılır, beyan taslağı uyarır', () => {
    const { p } = setup()
    p.assets[2] = { ...p.assets[2], status: 'Üretildi' }
    const l = buildLedger(p, [], { paidPlans: [] })
    const a3 = l.find((e) => e.assetId === 'A3')!
    expect(a3).toMatchObject({ produced: true, ai: false, commercial: 'unknown', untraced: true })
    expect(a3.notes.join()).toMatch(/iş kaydı yok/)
    expect(l.find((e) => e.assetId === 'A1')).toMatchObject({ produced: false })
    expect(steamDisclosure(l)).toMatch(/^\[Check before submitting: 1 generated asset has no record/)
  })
})

describe('ticari mod', () => {
  const pipeline = (types: string[]): Pipeline => ({ id: 'x', name: 'X', nodes: types.map((t, i) => ({ id: `n${i}`, type: t, x: 0, y: 0, params: {} })), edges: [] }) as unknown as Pipeline
  it('ticari kullanılamayanı engeller, koşulluyu uyarır, yerel adımları yok sayar', () => {
    const r = checkPipelineLicenses(pipeline(['asset.input', 'model.meshy.text3d', 'audio.elevenlabs', 'blender.process']), { paidPlans: [] })
    expect(r.blocked).toHaveLength(1)
    expect(r.blocked[0]).toMatch(/ElevenLabs \(ücretsiz plan\)/)
    expect(r.warnings).toHaveLength(1)
    expect(r.warnings[0]).toMatch(/CC BY 4.0/)
    expect(checkPipelineLicenses(pipeline(['model.meshy.text3d', 'audio.elevenlabs']), { paidPlans: ['meshy', 'elevenlabs'] })).toEqual({ blocked: [], warnings: [] })
  })
  it('engellenen hatla iş açılmaz, uyarılar işe yazılır', () => {
    const p = defaultProject('T')
    p.assets = [asset('A1', 'Kılıç', 'weapon')]
    const pl = p.pipelines[0]
    const blocked = new Runner(() => undefined, { concurrency: () => 0, licenseGate: () => ({ blocked: ['ElevenLabs: ücretsiz plan'], warnings: [] }) })
    expect(() => blocked.start(p, '/tmp/x', pl.id, ['A1'])).toThrow(/Ticari mod açık: .*ElevenLabs/)
    const warned = new Runner(() => undefined, { concurrency: () => 0, licenseGate: () => ({ blocked: [], warnings: ['Lisans — Meshy: atıf'] }) })
    const [j] = warned.start(p, '/tmp/x', pl.id, ['A1'])
    expect(j.warnings).toEqual(['Lisans — Meshy: atıf'])
  })
})
