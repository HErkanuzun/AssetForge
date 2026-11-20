// SPDX-License-Identifier: AGPL-3.0-only
// ComfyUI arayüz biçimi → API biçimi dönüştürücü ve hazır workflow paketi
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { isUiWorkflow, mapWidgets, missingInputs, uiToApi, type ObjectInfo } from '../src/shared/comfyConvert'
import { BUILTIN_WORKFLOWS } from '../src/shared/builtinWorkflows'
import { analyzeWorkflow } from '../src/main/providers/comfyui'

const INFO: ObjectInfo = {
  CheckpointLoaderSimple: { input: { required: { ckpt_name: [['a.safetensors', 'b.safetensors']] } }, output: ['MODEL', 'CLIP', 'VAE'] },
  CLIPTextEncode: { input: { required: { text: ['STRING', { multiline: true }], clip: ['CLIP'] } }, output: ['CONDITIONING'] },
  KSampler: {
    input: {
      required: {
        model: ['MODEL'],
        seed: ['INT', { control_after_generate: true }],
        steps: ['INT'],
        cfg: ['FLOAT'],
        sampler_name: [['euler', 'dpmpp_2m']],
        scheduler: [['normal', 'karras']],
        positive: ['CONDITIONING'],
        negative: ['CONDITIONING'],
        latent_image: ['LATENT'],
        denoise: ['FLOAT']
      }
    },
    output: ['LATENT']
  },
  EmptyLatentImage: { input: { required: { width: ['INT'], height: ['INT'], batch_size: ['INT'] } }, output: ['LATENT'] },
  VAEDecode: { input: { required: { samples: ['LATENT'], vae: ['VAE'] } }, output: ['IMAGE'] },
  ImageScale: { input: { required: { image: ['IMAGE'], upscale_method: [['nearest']], width: ['INT'], height: ['INT'], crop: [['disabled']] } }, output: ['IMAGE'] },
  PreviewImage: { input: { required: { images: ['IMAGE'] } }, output: ['IMAGE'], output_node: true },
  SaveImage: { input: { required: { images: ['IMAGE'], filename_prefix: ['STRING'] } }, output: [], output_node: true },
  Remesh: {
    input: {
      required: {
        mesh: ['MESH'],
        mode: [
          'COMFY_DYNAMICCOMBO_V3',
          {
            options: [
              { key: 'fast', inputs: { required: {} } },
              { key: 'solid', inputs: { required: { fill: ['INT'], qef: ['BOOLEAN'] } } }
            ]
          }
        ],
        smooth: ['INT']
      }
    },
    output: ['MESH']
  }
}

/** Ana grafik: model yükleyici → alt grafik (metin + örnekleyici) → reroute → atlanan ölçekleme → önizleme → kayıt */
const UI = {
  nodes: [
    {
      id: 1,
      type: 'CheckpointLoaderSimple',
      mode: 0,
      widgets_values: ['b.safetensors'],
      outputs: [
        { name: 'MODEL', links: [1] },
        { name: 'CLIP', links: [2] },
        { name: 'VAE', links: [6] }
      ]
    },
    {
      id: 2,
      type: 'sg-1',
      mode: 0,
      title: 'Örnekleme',
      inputs: [
        { name: 'model', type: 'MODEL', link: 1 },
        { name: 'clip', type: 'CLIP', link: 2 },
        { name: 'text', type: 'STRING', link: 10, widget: { name: 'text' } },
        { name: 'steps', type: 'INT', link: null, widget: { name: 'steps' } }
      ],
      widgets_values: ['(bağlı)', 33],
      outputs: [{ name: 'LATENT', links: [3] }]
    },
    { id: 3, type: 'Reroute', mode: 0, inputs: [{ name: '', type: '*', link: 3 }], outputs: [{ name: '', links: [4] }] },
    {
      id: 4,
      type: 'VAEDecode',
      mode: 0,
      inputs: [
        { name: 'samples', type: 'LATENT', link: 4 },
        { name: 'vae', type: 'VAE', link: 6 }
      ],
      outputs: [{ name: 'IMAGE', type: 'IMAGE', links: [7] }]
    },
    {
      id: 5,
      type: 'ImageScale',
      mode: 4,
      inputs: [{ name: 'image', type: 'IMAGE', link: 7 }],
      widgets_values: ['nearest', 512, 512, 'disabled'],
      outputs: [{ name: 'IMAGE', type: 'IMAGE', links: [8] }]
    },
    { id: 6, type: 'PreviewImage', mode: 0, inputs: [{ name: 'images', type: 'IMAGE', link: 8 }], outputs: [{ name: 'images', type: 'IMAGE', links: [9] }] },
    { id: 7, type: 'SaveImage', mode: 0, title: 'AF:image', inputs: [{ name: 'images', type: 'IMAGE', link: 9 }], widgets_values: ['forge'] },
    { id: 8, type: 'PrimitiveNode', mode: 0, widgets_values: ['kırmızı sandık'], outputs: [{ name: 'STRING', links: [10] }] },
    { id: 9, type: 'MarkdownNote', mode: 0, widgets_values: ['not'] },
    { id: 10, type: 'PreviewImage', mode: 0, inputs: [{ name: 'images', type: 'IMAGE', link: null }] }
  ],
  links: [
    [1, 1, 0, 2, 0, 'MODEL'],
    [2, 1, 1, 2, 1, 'CLIP'],
    [3, 2, 0, 3, 0, 'LATENT'],
    [4, 3, 0, 4, 0, 'LATENT'],
    [6, 1, 2, 4, 1, 'VAE'],
    [7, 4, 0, 5, 0, 'IMAGE'],
    [8, 5, 0, 6, 0, 'IMAGE'],
    [9, 6, 0, 7, 0, 'IMAGE'],
    [10, 8, 0, 2, 2, 'STRING']
  ],
  definitions: {
    subgraphs: [
      {
        id: 'sg-1',
        inputs: [
          { name: 'model', type: 'MODEL' },
          { name: 'clip', type: 'CLIP' },
          { name: 'text', type: 'STRING' },
          { name: 'steps', type: 'INT' }
        ],
        outputs: [{ name: 'LATENT', type: 'LATENT' }],
        nodes: [
          {
            id: 11,
            type: 'CLIPTextEncode',
            mode: 0,
            inputs: [
              { name: 'clip', type: 'CLIP', link: 22 },
              { name: 'text', type: 'STRING', link: 23, widget: { name: 'text' } }
            ],
            widgets_values: ['iç metin']
          },
          { id: 12, type: 'CLIPTextEncode', mode: 0, title: 'negatif', inputs: [{ name: 'clip', type: 'CLIP', link: 24 }], widgets_values: ['bulanık'] },
          { id: 13, type: 'EmptyLatentImage', mode: 0, widgets_values: [768, 512, 1] },
          {
            id: 14,
            type: 'KSampler',
            mode: 0,
            inputs: [
              { name: 'model', type: 'MODEL', link: 21 },
              { name: 'positive', type: 'CONDITIONING', link: 25 },
              { name: 'negative', type: 'CONDITIONING', link: 26 },
              { name: 'latent_image', type: 'LATENT', link: 27 },
              { name: 'steps', type: 'INT', link: 28, widget: { name: 'steps' } }
            ],
            widgets_values: [123, 'randomize', 20, 6.5, 'euler', 'karras', 1]
          }
        ],
        links: [
          { id: 21, origin_id: -10, origin_slot: 0, target_id: 14, target_slot: 0 },
          { id: 22, origin_id: -10, origin_slot: 1, target_id: 11, target_slot: 0 },
          { id: 24, origin_id: -10, origin_slot: 1, target_id: 12, target_slot: 0 },
          { id: 23, origin_id: -10, origin_slot: 2, target_id: 11, target_slot: 1 },
          { id: 28, origin_id: -10, origin_slot: 3, target_id: 14, target_slot: 4 },
          { id: 25, origin_id: 11, origin_slot: 0, target_id: 14, target_slot: 1 },
          { id: 26, origin_id: 12, origin_slot: 0, target_id: 14, target_slot: 2 },
          { id: 27, origin_id: 13, origin_slot: 0, target_id: 14, target_slot: 3 },
          { id: 29, origin_id: 14, origin_slot: 0, target_id: -20, target_slot: 0 }
        ]
      }
    ]
  }
}

describe('uiToApi', () => {
  const r = uiToApi(UI as never, INFO)
  const wf = r.workflow

  it('arayüz biçimini tanır', () => {
    expect(isUiWorkflow(UI)).toBe(true)
    expect(isUiWorkflow({ '1': { class_type: 'X', inputs: {} } })).toBe(false)
  })
  it('alt grafiği açar, bağlantıları ve widget değerlerini eşler', () => {
    expect(Object.keys(wf).sort()).toEqual(['1', '2:11', '2:12', '2:13', '2:14', '4', '7'])
    expect(wf['2:14'].inputs).toMatchObject({
      seed: 123,
      cfg: 6.5,
      sampler_name: 'euler',
      scheduler: 'karras',
      denoise: 1,
      model: ['1', 0],
      positive: ['2:11', 0],
      negative: ['2:12', 0],
      latent_image: ['2:13', 0]
    })
    expect(missingInputs(wf, INFO)).toEqual([])
  })
  it('alt grafik girişine dışarıdan verilen widget değeri ve PrimitiveNode değeri iç düğüme geçer', () => {
    expect(wf['2:14'].inputs.steps).toBe(33)
    expect(wf['2:11'].inputs.text).toBe('kırmızı sandık')
    expect(wf['2:12'].inputs.text).toBe('bulanık')
  })
  it('Reroute, atlanan düğüm ve çıkışı kullanılan önizleme üzerinden geçer; notları ve boşta kalan önizlemeyi atar', () => {
    expect(wf['4'].inputs.samples).toEqual(['2:14', 0])
    expect(wf['7'].inputs.images).toEqual(['4', 0])
    expect(wf['7']._meta?.title).toBe('AF:image')
    expect(wf['5']).toBeUndefined()
    expect(wf['10']).toBeUndefined()
  })
  it('sunucuda olmayan düğüm türünü açıkça bildirir', () => {
    const bad = { nodes: [{ id: 1, type: 'YokBoyle', mode: 0 }], links: [] }
    expect(() => uiToApi(bad as never, INFO)).toThrow(/YokBoyle/)
  })
})

describe('mapWidgets', () => {
  it('dinamik seçimin alt girişlerini "ad.alt" olarak yazar', () => {
    expect(mapWidgets(INFO.Remesh, ['solid', 20, false, 3], [{ name: 'mesh', link: 5 }])).toEqual({ mode: 'solid', 'mode.fill': 20, 'mode.qef': false, smooth: 3 })
    expect(mapWidgets(INFO.Remesh, ['fast', 3], [{ name: 'mesh', link: 5 }])).toEqual({ mode: 'fast', smooth: 3 })
  })
  it('sözlük biçimindeki widget değerlerini adıyla alır', () => {
    expect(mapWidgets(INFO.EmptyLatentImage, { width: 64, height: 32, batch_size: 2, extra: 1 })).toEqual({ width: 64, height: 32, batch_size: 2 })
  })
})

describe('hazır workflow paketi', () => {
  const root = path.join(__dirname, '..', 'resources', 'comfyui')
  for (const b of BUILTIN_WORKFLOWS) {
    it(`${b.id}: API biçiminde, girişleri ve çıktısı tanınıyor, modellerin adresi var`, () => {
      const text = fs.readFileSync(path.join(root, ...b.file.split('/')), 'utf8')
      expect(isUiWorkflow(JSON.parse(text))).toBe(false)
      const sum = analyzeWorkflow(text)
      expect(sum.produces).toContain(b.kind)
      if (b.kind === 'model') expect(sum.roles).toContain('image')
      else expect(sum.roles).toContain('prompt')
      for (const m of b.models) {
        expect(m.url).toMatch(/^https:\/\/huggingface\.co\//)
        expect(text.includes(m.name) || b.id === 'builtin:sdxl', m.name).toBe(true)
      }
    })
  }
})
