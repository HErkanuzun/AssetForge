// SPDX-License-Identifier: AGPL-3.0-only
// Kalite politikası ve model karnesi: ayar doğrulama, tür tespiti, kural uygulama, art arda hata sayacı,
// konsept görselin en-boyu ve zemini, karne sıralaması ve öneriler
import { describe, expect, it } from 'vitest'
import { aspectFromSize, applyQualityRules, contrastBackground, defaultQuality, normalizeQuality, productionKind, QualityStreak, qualityFocus, subjectColors } from '../src/shared/quality'
import { generatorOf, modelOf, scorecards, styleBucket, suggestFor, verdict, type QualityEntry } from '../src/shared/modelScore'
import { PIPELINE_TEMPLATES } from '../src/shared/templates'
import type { Pipeline } from '../src/shared/types'

const nodes = (...types: string[]) => ({ nodes: types.map((type, i) => ({ id: `n${i}`, type, position: { x: 0, y: 0 }, params: {} })) })

describe('kalite ayarları', () => {
  it('bozuk ya da eksik değerleri güvenli varsayılana çeker', () => {
    const q = normalizeQuality({
      rules: { model3d: { stopAfter: -4, minScore: 42, retries: 'x', onFail: 'boom' }, sound: { stopAfter: 7.6 } },
      strictness: 'wild',
      criteria: { palette: 'ignore', brief: 'nope' },
      notes: 5
    })
    expect(q.rules.model3d).toEqual({ stopAfter: 0, minScore: 10 })
    expect(q.rules.sound).toEqual({ stopAfter: 8 })
    expect(q.rules.image).toEqual({ stopAfter: 3 })
    expect(q.strictness).toBe('balanced')
    expect(q.criteria.palette).toBe('ignore')
    expect(q.criteria.brief).toBe('normal')
    expect(q.notes).toBe('')
    expect(normalizeQuality(undefined)).toEqual(defaultQuality())
  })

  it('hattın üretim türünü bulur', () => {
    expect(productionKind(nodes('asset.input', 'prompt.generate', 'image.meshy', 'qa.review', 'model.meshy.image3d', 'blender.process'))).toBe('model3d')
    expect(productionKind(nodes('prompt.generate', 'audio.elevenlabs', 'audio.process'))).toBe('sound')
    expect(productionKind(nodes('prompt.generate', 'audio.music'))).toBe('music')
    expect(productionKind(nodes('anim.kimodo', 'model.file'))).toBe('animation')
    expect(productionKind(nodes('prompt.generate', 'image.openai'))).toBe('image')
    expect(productionKind(nodes('texture.pbr'))).toBe('texture')
    expect(productionKind(nodes('vfx.flipbook'))).toBe('vfx')
    // Hazır hatların hepsi bir türe düşer
    for (const t of PIPELINE_TEMPLATES) expect(productionKind(t)).toBeTruthy()
  })

  it('kuralı yalnız kalite kontrol adımlarına uygular, boş alanlar hattakini korur', () => {
    const p = { id: 'p', name: 'p', description: '', edges: [], ...nodes('image.meshy', 'qa.review') } as Pipeline
    p.nodes[1].params = { min_score: 7, max_retries: 2, on_fail: 'stop', focus: 'silüet' }
    const q = defaultQuality()
    expect(applyQualityRules(p, q).nodes[1].params).toEqual(p.nodes[1].params)
    q.rules.image = { stopAfter: 3, minScore: 6 }
    q.strictness = 'strict'
    const out = applyQualityRules(p, q)
    expect(out.nodes[1].params).toMatchObject({ min_score: 6, max_retries: 2, on_fail: 'stop' })
    expect(String(out.nodes[1].params.focus)).toMatch(/^silüet .*strict/)
    expect(out.nodes[0]).toBe(p.nodes[0])
    // Orijinal hat değişmez
    expect(p.nodes[1].params.min_score).toBe(7)
  })

  it('denetçi yönergesi önemli ve önemsiz ölçütleri ve notu içerir', () => {
    const q = defaultQuality()
    expect(qualityFocus(q)).toBe('')
    q.criteria.cleanliness = 'important'
    q.criteria.palette = 'ignore'
    q.notes = 'pas kusur değildir'
    const f = qualityFocus(q)
    expect(f).toMatch(/Weigh these most: clean result/)
    expect(f).toMatch(/Do not lower the score for: palette/)
    expect(f).toMatch(/pas kusur değildir/)
  })

  it('art arda hata sayacı: sınıra gelince tetikler, geçen iş sıfırlar, grup ve tür ayrı sayılır', () => {
    const s = new QualityStreak()
    expect(s.record('g', 'model3d', false, 3).trip).toBe(false)
    expect(s.record('g', 'model3d', false, 3).trip).toBe(false)
    expect(s.record('g', 'sound', false, 3).streak).toBe(1)
    expect(s.record('h', 'model3d', false, 3).streak).toBe(1)
    expect(s.record('g', 'model3d', false, 3)).toEqual({ streak: 3, trip: true })
    expect(s.record('g', 'model3d', true, 3)).toEqual({ streak: 0, trip: false })
    expect(s.record('g', 'model3d', false, 0).trip).toBe(false)
  })
})

describe('konsept görsel', () => {
  it('en-boyu asset boyutundan seçer', () => {
    expect(aspectFromSize('4 m × 3 m × 0,2 m')).toBe('4:3')
    expect(aspectFromSize('4x4x0.3')).toBe('1:1')
    expect(aspectFromSize('0.6 x 0.5 x 1.9')).toBe('9:16')
    expect(aspectFromSize('6 m x 2 m')).toBe('16:9')
    expect(aspectFromSize('1,80 m (ayarlanabilir)')).toBe('1:1')
    expect(aspectFromSize('')).toBe('1:1')
    expect(aspectFromSize('80 x 60 cm')).toBe('4:3')
  })

  it('zemini nesnenin baskın rengine zıt seçer', () => {
    expect(contrastBackground(['#D9D6CF', '#3A3F44']).hex).toBe('#2B2D31')
    expect(contrastBackground(['#D9D6CF', '#F2F2F2']).hex).toBe('#2B2D31')
    expect(contrastBackground(['#2E3135', '#4A4F55']).hex).toBe('#C9CCD1')
    expect(contrastBackground([]).hex).toBe('#C9CCD1')
  })

  it('nesnenin renklerini önce kendi metninden, sonra paletten alır', () => {
    expect(subjectColors({ materials: 'kırık beyaz panel #d9d6cf, çelik #3a3f44', description: '' }, [{ hex: '#ff0000' }, { hex: 'bozuk' }])).toEqual(['#D9D6CF', '#3A3F44', '#FF0000'])
  })
})

describe('model karnesi', () => {
  const e = (gen: string, model: string, score: number, extra: Partial<QualityEntry> = {}): QualityEntry => ({
    at: 0,
    gen,
    model,
    kind: 'model3d',
    style: 'photoreal',
    score,
    pass: score >= 7,
    tags: [],
    asset: 'x',
    jobId: 'j',
    ...extra
  })

  it('kalite kontrolünün değerlendirdiği üreticiyi işleme adımlarını atlayarak bulur', () => {
    const p = {
      nodes: [
        { id: 'img', type: 'image.meshy', position: { x: 0, y: 0 }, params: { ai_model: 'nano-banana-2' } },
        { id: 'gen', type: 'model.meshy.image3d', position: { x: 0, y: 0 }, params: { ai_model: 'meshy-6' } },
        { id: 'bl', type: 'blender.process', position: { x: 0, y: 0 }, params: {} },
        { id: 'qa', type: 'qa.review', position: { x: 0, y: 0 }, params: {} },
        { id: 'qa_img', type: 'qa.review', position: { x: 0, y: 0 }, params: {} }
      ],
      edges: [
        { id: '1', source: 'img', sourceHandle: 'image', target: 'qa_img', targetHandle: 'subject' },
        { id: '2', source: 'qa_img', sourceHandle: 'subject', target: 'gen', targetHandle: 'image' },
        { id: '3', source: 'gen', sourceHandle: 'model', target: 'bl', targetHandle: 'model' },
        { id: '4', source: 'bl', sourceHandle: 'model', target: 'qa', targetHandle: 'subject' }
      ]
    }
    expect(generatorOf(p, 'qa')?.id).toBe('gen')
    expect(generatorOf(p, 'qa_img')?.id).toBe('img')
    expect(modelOf(p.nodes[0])).toBe('nano-banana-2')
  })

  it('stil metnini kümeye çevirir', () => {
    expect(styleBucket('grounded realistic PBR')).toBe('photoreal')
    expect(styleBucket('16-bit pixel art')).toBe('pixel')
    expect(styleBucket('Low-poly flat shaded')).toBe('lowpoly')
    expect(styleBucket('stilize, el boyaması')).toBe('stylized')
    expect(styleBucket('')).toBe('other')
  })

  it('karneleri güvenilirlik sırasına koyar, az denemeli modeli şişirmez', () => {
    const list = [
      e('image.meshy', 'nano-banana-2', 4, { tags: ['holes', 'background'], fixable: false }),
      e('image.meshy', 'nano-banana-2', 3, { tags: ['holes'], fixable: false }),
      e('image.meshy', 'nano-banana-2', 5, { tags: ['palette'] }),
      e('image.meshy', 'gpt-image-2', 8),
      e('image.meshy', 'gpt-image-2', 7.5),
      e('image.meshy', 'gpt-image-2', 6),
      e('image.meshy', 'gpt-image-2', 7.5),
      e('image.openai', 'gpt-image-1', 10)
    ]
    const cards = scorecards(list)
    expect(cards.map((c) => c.model)).toEqual(['gpt-image-2', 'gpt-image-1', 'nano-banana-2'])
    const nano = cards[2]
    expect(nano.tries).toBe(3)
    expect(nano.rate).toBe(0)
    expect(nano.avg).toBe(4)
    expect(nano.tags[0]).toEqual({ tag: 'holes', n: 2 })
    expect(nano.limitRate).toBeCloseTo(2 / 3)
    expect(nano.label).toMatch(/^Meshy \S+ · Nano Banana 2$/)
    expect(verdict(nano)).toBe('struggling')
    expect(verdict(cards[0])).toBe('reliable')
    expect(verdict(cards[1])).toBe('unproven')
    const sug = suggestFor(nano, cards)
    expect(sug.better.map((c) => c.model)).toEqual(['gpt-image-2'])
    expect(sug.untried).toContain('image.comfyui')
    expect(sug.untried).not.toContain('image.openai')
  })
})

describe('hazır hat güncellemesi', () => {
  it('hazır 3D hatlarındaki eski 1:1 varsayılanını bir kez otomatiğe çevirir, kullanıcının sonraki seçimine dokunmaz', async () => {
    const { normalizeProject } = await import('../src/shared/projectFormat')
    const old = structuredClone(PIPELINE_TEMPLATES)
    for (const pl of old) for (const n of pl.nodes) if (n.type === 'image.meshy' && n.params.aspect_ratio === 'auto') n.params.aspect_ratio = '1:1'
    const p = normalizeProject({ name: 'x', assets: [], pipelines: old } as never)
    const aspect = (id: string) => p.pipelines.find((x) => x.id === id)!.nodes.find((n) => n.type === 'image.meshy')!.params.aspect_ratio
    expect(aspect('tpl_prop_concept3d')).toBe('auto')
    // 2D hatları (ikon, sprite) ve açıkça 3:4 / 4:3 seçili hatlar değişmez
    expect(aspect('tpl_icon_2d')).toBe('1:1')
    expect(aspect('tpl_character_rig')).toBe('3:4')
    expect(p.upgrades).toContain('meshy-aspect-auto')
    // Kullanıcı sonra yeniden 1:1 seçerse bir daha değiştirilmez
    p.pipelines.find((x) => x.id === 'tpl_prop_concept3d')!.nodes.find((n) => n.type === 'image.meshy')!.params.aspect_ratio = '1:1'
    const again = normalizeProject(p)
    expect(again.pipelines.find((x) => x.id === 'tpl_prop_concept3d')!.nodes.find((n) => n.type === 'image.meshy')!.params.aspect_ratio).toBe('1:1')
  })
})
