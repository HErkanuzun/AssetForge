// SPDX-License-Identifier: AGPL-3.0-only
// Satış paketi: plan (üretilmemiş / ticari kullanılamayan dışarıda), dosya toplama, alıcı belgeleri,
// ZIP yazıcı (bağımsız okuyucuyla doğrulanır) ve Unreal / Blender olmadan uçtan uca paket
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { packAiDisclosure, packFilesOfJob, packReadme, planPack, type PackOptions } from '../src/shared/pack'
import { defaultProject } from '../src/shared/templates'
import type { AssetSpec, Job, NodeRunState } from '../src/shared/types'
import { crc32, writeZip } from '../src/main/release/zip'
import { buildPack } from '../src/main/release/pack'

const ueCalls: string[] = []
vi.mock('../src/main/integrations/ue', () => ({
  runInUe: async (code: string) => {
    ueCalls.push(code)
    throw new Error('Unreal açık değil')
  }
}))

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-pack-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))
const file = (name: string, body = name) => {
  const f = path.join(tmp, 'src', name)
  fs.mkdirSync(path.dirname(f), { recursive: true })
  fs.writeFileSync(f, body)
  return f
}

const asset = (id: string, name: string, kind: string, category = 'Props'): AssetSpec => ({ id, name, kind, category, subcategory: '', description: '', extra: {} }) as unknown as AssetSpec
const done = (outputs: NodeRunState['outputs'], provenance?: NodeRunState['provenance']): NodeRunState => ({ status: 'done', progress: 100, logs: [], attempts: 1, outputs, provenance })
const job = (id: string, assetId: string, nodes: Record<string, NodeRunState>): Job => ({
  id,
  pipelineId: 'p',
  pipelineName: '',
  assetId,
  assetName: '',
  status: 'done',
  createdAt: 0,
  finishedAt: 1000,
  outDir: '',
  nodes,
  cost: { claudeUsd: 0, meshyCredits: 0, audioChars: 0 },
  warnings: []
})

function setup() {
  const p = defaultProject('Çöl')
  p.assets = [asset('W001', 'Kılıç', 'weapon', 'Silah'), asset('W002', 'Fıçı', 'model'), asset('W003', 'Rüzgâr', 'sfx', 'Ses'), asset('W004', 'Boş', 'model'), asset('W005', 'Dokunma', 'texture')]
  const raw = file('raw.glb')
  const fbx = file('a/SM_Kilic.fbx')
  const tex = file('b/T_Kilic_BaseColor.png')
  const tex2 = file('c/T_Kilic_BaseColor.png', 'other')
  const jobs = [
    job('j1', 'W001', {
      gen: done({ model: { kind: 'model', file: raw } }, { service: 'meshy', model: 'meshy-text3d' }),
      blend: done({ model: { kind: 'model', file: fbx, glb: raw, textures: { BaseColor: tex, Alt: tex2 }, stats: { tris: 4200 } as never } }, { service: 'local' })
    }),
    job('j2', 'W002', { gen: done({ model: { kind: 'model', file: file('SM_Fici.fbx') } }, { service: 'comfyui', model: 'trellis2' }) }),
    job('j3', 'W003', { gen: done({ audio: { kind: 'audio', files: [file('S_Ruzgar.wav')] } }, { service: 'elevenlabs' }) }),
    job('j5', 'W005', { img: done({ image: { kind: 'image', files: [file('T_Doku.png')], maps: { Normal: file('T_Doku_N.png') } } }, { service: 'comfyui', model: 'flux-schnell' }) })
  ]
  return { p, jobs }
}

describe('paket planı', () => {
  it('her türün son artifact’ı, aynı adlı dosyalar ayrışır', () => {
    const { jobs } = setup()
    const f = packFilesOfJob(jobs[0])
    expect(f.files.map((x) => x.name)).toEqual(['SM_Kilic.fbx', 'raw.glb', 'T_Kilic_BaseColor.png', 'T_Kilic_BaseColor_2.png'])
    expect(f.previewModel).toMatch(/raw\.glb$/)
    expect(f.tris).toBe(4200)
  })
  it('üretilmemiş ve ticari kullanılamayan dışarıda, koşullu uyarı', () => {
    const { p, jobs } = setup()
    const plan = planPack(p, jobs, { paidPlans: [] }, ['W001', 'W002', 'W003', 'W004', 'W005'])
    expect(plan.items.map((i) => i.asset.id)).toEqual(['W001', 'W002', 'W005'])
    expect(plan.skipped).toEqual([
      { name: 'Rüzgâr', reason: expect.stringMatching(/ticari kullanılamaz/) },
      { name: 'Boş', reason: 'henüz üretilmedi' }
    ])
    expect(plan.warnings).toHaveLength(1)
    expect(plan.warnings[0]).toMatch(/^Kılıç: Koşullu — .*CC BY 4\.0/)
    expect(plan.items[0]).toMatchObject({ base: 'W001_Kilic', category: 'Silah' })
    // ücretli planlarla ses de girer, uyarı kalmaz
    const paid = planPack(p, jobs, { paidPlans: ['meshy', 'elevenlabs'] }, ['W001', 'W003'])
    expect(paid.items).toHaveLength(2)
    expect(paid.warnings).toEqual([])
  })
  it('README ve AI beyanı', () => {
    const { p, jobs } = setup()
    const plan = planPack(p, jobs, { paidPlans: [] }, ['W001', 'W005'])
    const o = { name: 'Desert Pack' } as PackOptions
    const md = packReadme(p, o, plan.items, { engine: '5.8', folder: 'AssetForge/Col', files: 12 })
    expect(md).toContain('# Desert Pack')
    expect(md).toContain('| Kılıç | Weapon | 4,200 | SM_Kilic.fbx, raw.glb, T_Kilic_BaseColor.png, T_Kilic_BaseColor_2.png |')
    expect(md).toContain('Unreal Engine 5.8 project with 12 asset files under `Content/AssetForge/Col/`')
    expect(md).toContain('2 of 2 assets were created with generative AI')
    expect(md).toContain('## Attributions')
    expect(md).toContain('CC BY 4.0')
    expect(packAiDisclosure(plan.items)).toContain('| Dokunma | ComfyUI (yerel model) / FLUX.1 [schnell] | Apache 2.0 |')
  })
})

/** Bağımsız ZIP okuyucu: merkez dizinden giriş, yerel başlıktan veri */
function readZip(zipFile: string): Map<string, Buffer> {
  const b = fs.readFileSync(zipFile)
  const eocd = b.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  const n = b.readUInt16LE(eocd + 10)
  let cd = b.readUInt32LE(eocd + 16)
  const out = new Map<string, Buffer>()
  for (let i = 0; i < n; i++) {
    expect(b.readUInt32LE(cd)).toBe(0x02014b50)
    const method = b.readUInt16LE(cd + 10)
    const crc = b.readUInt32LE(cd + 16)
    const csize = b.readUInt32LE(cd + 20)
    const nameLen = b.readUInt16LE(cd + 28)
    const extraLen = b.readUInt16LE(cd + 30)
    const commentLen = b.readUInt16LE(cd + 32)
    const local = b.readUInt32LE(cd + 42)
    const name = b.subarray(cd + 46, cd + 46 + nameLen).toString('utf8')
    expect(b.readUInt32LE(local)).toBe(0x04034b50)
    const start = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28)
    const raw = b.subarray(start, start + csize)
    const data = method === 8 ? zlib.inflateRawSync(raw) : Buffer.from(raw)
    expect(crc32(data)).toBe(crc)
    out.set(name, data)
    cd += 46 + nameLen + extraLen + commentLen
  }
  return out
}

describe('ZIP', () => {
  it('crc32 bilinen değer', () => {
    expect(crc32(Buffer.from('123456789'))).toBe(0xcbf43926)
  })
  it('yazılan arşiv bağımsız okuyucuyla aynen açılır (sıkıştırılan, saklanan, UTF-8 ad)', () => {
    const big = file('big.txt', 'abc'.repeat(5000))
    const tiny = file('t.bin', 'x')
    const tr = file('ğüşİ.txt', 'Türkçe')
    const z = path.join(tmp, 'out', 'a.zip')
    const r = writeZip(z, [
      { file: big, name: 'Source/big.txt' },
      { file: tiny, name: 't.bin' },
      { file: tr, name: 'Belgeler/ğüşİ.txt' }
    ])
    expect(r.files).toBe(3)
    const m = readZip(z)
    expect(m.get('Source/big.txt')!.toString()).toBe('abc'.repeat(5000))
    expect(m.get('t.bin')!.toString()).toBe('x')
    expect(m.get('Belgeler/ğüşİ.txt')!.toString()).toBe('Türkçe')
    expect(fs.statSync(z).size).toBeLessThan(2000)
  })
})

describe('uçtan uca paket (Unreal kapalı, önizleme yok)', () => {
  it('klasörler, belgeler, ZIP ve uyarılar', async () => {
    const { p, jobs } = setup()
    const dir = path.join(tmp, 'proj')
    const o: PackOptions = { name: 'Çöl Paketi', assetIds: ['W001', 'W002', 'W003'], unreal: true, includeData: false, previews: false, turntable: false, zip: true }
    const r = await buildPack(p, dir, jobs, { paidPlans: [] }, o)
    expect(r.dir).toBe(path.join(dir, 'release', 'packs', 'ColPaketi'))
    expect(r).toMatchObject({ assets: 2, sourceFiles: 5, ueFiles: 0, previews: 0 })
    expect(r.skipped.map((s) => s.name)).toEqual(['Rüzgâr'])
    expect(r.warnings.some((w) => /Unreal içeriği alınamadı.*Unreal açık değil/.test(w))).toBe(true)
    const pk = JSON.parse(Buffer.from(/b64decode\("([^"]+)"\)/.exec(ueCalls[0])![1], 'base64').toString('utf8'))
    expect(pk).toMatchObject({ bases: ['W001_Kilic', 'W002_Fici'], folders: [] })
    expect(pk.forge_root).toBe(p.bible.technical.ueContentRoot.replace(/\/$/, ''))
    expect(fs.existsSync(path.join(r.dir, 'Source', 'Silah', 'W001_Kilic', 'SM_Kilic.fbx'))).toBe(true)
    expect(fs.readFileSync(path.join(r.dir, 'SATICI_NOTLARI.md'), 'utf8')).toMatch(/Rüzgâr: ticari kullanılamaz/)
    expect(r.zips.map((z) => path.basename(z))).toEqual(['ColPaketi_Source.zip'])
    const m = readZip(r.zips[0])
    expect([...m.keys()]).toEqual([
      'README.md',
      'AI_DISCLOSURE.md',
      'CONTENTS.csv',
      'Source/Props/W002_Fici/SM_Fici.fbx',
      'Source/Silah/W001_Kilic/SM_Kilic.fbx',
      'Source/Silah/W001_Kilic/T_Kilic_BaseColor.png',
      'Source/Silah/W001_Kilic/T_Kilic_BaseColor_2.png',
      'Source/Silah/W001_Kilic/raw.glb'
    ])
    // ikinci çalıştırma klasörü baştan kurar
    fs.writeFileSync(path.join(r.dir, 'eski.txt'), 'x')
    await buildPack(p, dir, jobs, { paidPlans: [] }, { ...o, zip: false })
    expect(fs.existsSync(path.join(r.dir, 'eski.txt'))).toBe(false)
  })
  it('girecek asset yoksa hata', async () => {
    const { p, jobs } = setup()
    await expect(
      buildPack(p, path.join(tmp, 'p2'), jobs, { paidPlans: [] }, { name: 'X', assetIds: ['W003', 'W004'], unreal: false, includeData: false, previews: false, turntable: false, zip: false })
    ).rejects.toThrow(/Pakete girecek asset yok: Rüzgâr .*Boş \(henüz üretilmedi\)/)
  })
})
