// SPDX-License-Identifier: AGPL-3.0-only
// Sitenin giriş sayfası (scripts/landing.mjs ve scripts/landing/*.js): sayfa, betikler ve ekran görüntüleri yazılır;
// her metin iki dilde; 3B asset'ler ve demo üreticileri tarayıcı olmadan da doğru geometri ve görüntü üretir.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { APP_SHOTS, EXPLAIN_STEP_SECONDS, LANDING_SHOTS, landingHtml, SITE_ASSETS, SITE_MODELS, webpSize, writeLanding } from '../scripts/landing.mjs'
import { ASSETS, buildAsset, buildFloaters, buildIsland, Geo, hammer, LOD_SUBS, noise3 } from '../scripts/landing/scene.js'
import { coplanarOverlaps } from './helpers/zfight'
import { ANIMS, gait, knight, makeTexture, PALETTES, TEXTURES } from '../scripts/landing/demos.js'
import { edgeLines, kmeans, lowPoly, parseGlb, sampler, voxelize } from '../scripts/landing/glb.js'
import { SCENES, STEP_SECONDS } from '../scripts/landing/explain.js'

const ROOT = path.join(__dirname, '..')
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-landing-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

describe('giriş sayfası', () => {
  writeLanding(tmp, ROOT, '9.9.9')
  const html = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8')

  it('betikler ve stil assets/ altına yazılır; modül içe aktarmaları da orada', () => {
    for (const f of SITE_ASSETS) expect(fs.existsSync(path.join(tmp, 'assets', f)), f).toBe(true)
    expect(html).toContain('<script type="module" src="assets/site.js"></script>')
    expect(html).toContain('<link rel="stylesheet" href="assets/site.css">')
    for (const f of SITE_ASSETS.filter((x) => x.endsWith('.js'))) {
      const src = fs.readFileSync(path.join(tmp, 'assets', f), 'utf8')
      for (const m of src.matchAll(/from '\.\/([\w.]+)'/g)) expect(fs.existsSync(path.join(tmp, 'assets', m[1])), `${f} → ${m[1]}`).toBe(true)
      // dışarıdan hiçbir şey yüklenmez: tek istisna aynı klasördeki vitrin modelleri (new URL(…, import.meta.url))
      const local = src.replace(/fetch\(new URL\(`models\/[^`]*`, import\.meta\.url\)\)/g, '')
      expect(local).not.toMatch(/https?:\/\/|fetch\(|import\(/)
    }
  })

  it('kalite vitrininin modelleri ve konsept görseli assets/models altına kopyalanır', () => {
    for (const m of SITE_MODELS) expect(fs.existsSync(path.join(tmp, 'assets', 'models', `${m}.glb`)), m).toBe(true)
    expect(fs.existsSync(path.join(tmp, 'assets', 'models', 'chest_concept.webp'))).toBe(true)
    for (const m of SITE_MODELS) expect(html, m).toContain(`data-asset="${m}"`)
  })

  it('her stüdyoda kısa/ayrıntılı metin ve bölüm sayısı sahnelerle aynı açıklayıcı canlandırma var', () => {
    expect(EXPLAIN_STEP_SECONDS).toBe(STEP_SECONDS)
    const ids = [...html.matchAll(/data-explain="([\w-]+)"/g)].map((m) => m[1])
    expect(ids.sort()).toEqual(Object.keys(SCENES).sort())
    for (const id of ids) {
      const pane = html.slice(html.indexOf(`id="pane-${id}"`))
      const steps = pane.slice(pane.indexOf('<ol class="ex-steps">'), pane.indexOf('</ol>'))
      const n = (steps.match(/<li>/g) || []).length
      expect(n, id).toBe(SCENES[id]({}).length)
      expect((pane.slice(0, pane.indexOf('class="ex-segs"') + 4000).match(/class="ex-seg"/g) || []).length, id).toBe(n)
      expect(pane.indexOf('class="lead d-short"'), id).toBeGreaterThan(0)
      expect(pane.indexOf('class="d-long"'), id).toBeGreaterThan(0)
      for (const [name, opt] of SCENES[id]({})) {
        expect(typeof name).toBe('string')
        expect(typeof opt).toBe('object')
      }
    }
    expect((html.match(/data-depth="short"/g) || []).length).toBe(Object.keys(SCENES).length)
  })

  it('müziğin dört kalite basamağı var (8-bit → gerçekçi)', () => {
    const music = html.slice(html.indexOf('data-for="music"'))
    for (let k = 0; k < 4; k++) expect(music, String(k)).toContain(`data-q="${k}"`)
    expect(music).toContain('id="mstyle"')
  })

  it('ekran görüntüleri iki dilde kopyalanır ve boyutları yazılır (sayfa yüklenirken kaymaz)', () => {
    for (const s of [...LANDING_SHOTS, ...APP_SHOTS]) {
      expect(fs.existsSync(path.join(tmp, 'shots', `${s}.webp`)), s).toBe(true)
      expect(fs.existsSync(path.join(tmp, 'shots', 'tr', `${s}.webp`)), `tr/${s}`).toBe(true)
    }
    expect(webpSize(path.join(ROOT, 'docs', 'screenshots', 'home.webp'))).toEqual([1584, 992])
    const imgs = [...html.matchAll(/<img src="shots\/[^>]+>/g)].map((m) => m[0])
    expect(imgs.length).toBeGreaterThan(10)
    for (const i of imgs) expect(i, i).toMatch(/ width="\d+" height="\d+"/)
  })

  it('her çevrilebilir öğenin Türkçesi ve İngilizcesi var; Türkçe metinler gerçekten Türkçe', () => {
    const pairs = [...html.matchAll(/data-tr="([^"]*)" data-en="([^"]*)"/g)]
    expect(pairs.length).toBeGreaterThan(300)
    for (const [, tr, en] of pairs) {
      expect(tr.trim(), en).not.toBe('')
      expect(en.trim(), tr).not.toBe('')
    }
    const trText = pairs.map((p) => p[1]).join(' ')
    expect(trText).toMatch(/ü|ş|ğ|ı|ç|ö/)
    for (const a of ['alt', 'title', 'aria-label', 'placeholder'])
      for (const m of html.matchAll(new RegExp(` ${a}="([^"]*)" data-${a}-tr="([^"]*)" data-${a}-en="([^"]*)"`, 'g'))) expect(m[1]).toBe(m[3])
  })

  it('bölümler, stüdyo demoları, ücretsiz deneme ve sürüm', () => {
    for (const id of ['start', 'tell', 'make', 'check', 'ship', 'design', 'web', 'free', 'faq']) expect(html).toContain(`id="${id}"`)
    for (const c of ['viewer', 'scope', 'beat', 'bars', 'pixel', 'tex', 'vfx', 'anim', 'gameui', 'lod', 'truck', 'world']) expect(html, c).toContain(`id="${c}"`)
    expect(html).toContain('10 ücretsiz deneme')
    expect(html).toContain('Ücretsiz kayıt ol')
    expect(html).toContain('Sürüm')
    expect(landingHtml({ version: '1.2.3' })).toContain('1.2.3')
    // izleyici, çerez ya da dış yazı tipi yok
    expect(html).not.toMatch(/googletagmanager|analytics|fonts\.googleapis|document\.cookie/)
  })
})

describe('3B sahne (scene.js)', () => {
  it('her asset sonlu, boş olmayan geometri üretir ve tabanı y = 0 civarında', () => {
    for (const name of Object.keys(ASSETS)) {
      const g = buildAsset(name)
      expect(g.tris, name).toBeGreaterThan(20)
      expect(g.pos.length).toBe(g.tris * 9)
      expect(g.col.length).toBe(g.tris * 12)
      expect(g.lines.length).toBe(g.tris * 18)
      expect([...g.pos].every(Number.isFinite), name).toBe(true)
      expect([...g.nrm].every(Number.isFinite), name).toBe(true)
      expect(g.min[1], name).toBeGreaterThan(-0.15)
      expect(g.max[1], name).toBeLessThan(2)
    }
  })

  it('yüz normalleri dışarı bakar (kaya: her yüz merkezden uzaklaşır; arka yüz ayıklamada delik olmaz)', () => {
    for (const lod of LOD_SUBS) {
      const g = buildAsset('rock', { seed: 2, lod })
      for (let i = 0; i < g.pos.length; i += 9) {
        const c = [0, 1, 2].map((k) => (g.pos[i + k] + g.pos[i + 3 + k] + g.pos[i + 6 + k]) / 3)
        expect(c[0] * g.nrm[i] + (c[1] - 0.3) * g.nrm[i + 1] + c[2] * g.nrm[i + 2]).toBeGreaterThan(0)
      }
    }
  })

  it('z-fighting denetimi üst üste binen eş düzlemli yüzleri bulur; yalnız kenardan değenleri ya da 1 cm aralıklıları saymaz', () => {
    const tri = (dx: number, dz: number, y = 0) => [dx, y, dz, dx, y, dz + 1, dx + 1, y, dz]
    expect(coplanarOverlaps(new Float32Array([...tri(0, 0), ...tri(0.3, 0.1)]))).toHaveLength(1)
    expect(coplanarOverlaps(new Float32Array([...tri(0, 0), ...tri(0.3, 0.1, 0.01)]))).toHaveLength(0)
    expect(coplanarOverlaps(new Float32Array([...tri(0, 0), ...tri(1, 0)]))).toHaveLength(0)
  })

  it('hiçbir asset, ada, çekiç ya da uçan kayada aynı düzlemde üst üste binen yüz yok (dönerken kenarlarda titreme olmaz)', () => {
    const all: [string, { pos: Float32Array }][] = [
      ...Object.keys(ASSETS).map((k): [string, { pos: Float32Array }] => [k, buildAsset(k)]),
      ['island', buildIsland()],
      ['floaters', buildFloaters()],
      ['hammer', hammer(new Geo()).build()]
    ]
    for (const [k, g] of all) expect(coplanarOverlaps(g.pos).length, k).toBe(0)
  })

  it('LOD: ayrıntı azaldıkça üçgen sayısı dörtte bire iner; ada ve gürültü kararlı', () => {
    const tris = LOD_SUBS.map((lod) => buildAsset('rock', { seed: 5, lod }).tris)
    expect(tris).toEqual([1280, 320, 80, 20])
    expect(buildIsland().tris).toBeGreaterThan(1000)
    expect(noise3(1.3, 2.7, 0.4)).toBe(noise3(1.3, 2.7, 0.4))
    for (let i = 0; i < 50; i++) {
      const v = noise3(i * 0.37, i * 0.11, i * 0.73)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(1)
    }
  })
})

describe('demolar (demos.js)', () => {
  it('piksel şövalye: her kare 20×20, konturlu ve palette sığar', () => {
    for (const [anim, n] of Object.entries(ANIMS))
      for (let f = 0; f < n; f++) {
        const g = knight(anim, f)
        expect(g).toHaveLength(20)
        expect(g.every((r) => r.length === 20)).toBe(true)
        const flat = g.flat()
        expect(flat.some((v) => v === 12)).toBe(true)
        expect(Math.max(...flat)).toBeLessThanOrEqual(PALETTES[0].length)
      }
    // kareler birbirinden farklı (gerçekten canlanıyor)
    expect(JSON.stringify(knight('walk', 0))).not.toBe(JSON.stringify(knight('walk', 2)))
  })

  it('dokular: her tür doluyor, normal haritası geçerli, kenarlar dikişsiz', () => {
    for (const kind of TEXTURES) {
      const t = makeTexture(kind, 3, 64)
      expect(t.albedo.length).toBe(64 * 64 * 4)
      expect(t.normal.length).toBe(64 * 64 * 4)
      // normal haritasının mavi kanalı hep yukarı bakar
      for (let i = 2; i < t.normal.length; i += 4) expect(t.normal[i]).toBeGreaterThan(127)
      // dikiş: kenardan kenara geçiş, komşu sütun/satır farklarının ortalamasından belirgin büyük değil
      const H = (x: number, y: number) => t.height[y * 64 + x]
      const diff = (f: (i: number) => number, g: (i: number) => number) => Array.from({ length: 64 }, (_, i) => Math.abs(f(i) - g(i))).reduce((a, b) => a + b) / 64
      for (const axis of ['x', 'y']) {
        const at = (k: number) => (i: number) => (axis === 'x' ? H(k, i) : H(i, k))
        const mean = Array.from({ length: 63 }, (_, k) => diff(at(k), at(k + 1))).reduce((a, b) => a + b) / 63
        expect(diff(at(63), at(0)), `${kind} ${axis}`).toBeLessThan(mean * 3 + 0.05)
      }
    }
  })

  it('blend space: bekle → yürü → koş arasında yumuşak geçiş', () => {
    expect(gait(0).cad).toBeLessThan(gait(0.5).cad)
    expect(gait(0.5).cad).toBeLessThan(gait(1).cad)
    expect(gait(0.25).thigh).toBeGreaterThan(gait(0).thigh)
    expect(gait(0.25).thigh).toBeLessThan(gait(0.5).thigh)
    expect(gait(2)).toEqual(gait(1))
  })
})

describe('vitrin modelleri (glb.js)', () => {
  const buf = fs.readFileSync(path.join(ROOT, 'scripts', 'landing', 'models', 'chest.glb'))
  const glb = parseGlb(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))

  it('GLB üç ayrıntı düzeyi ve PBR dokularıyla okunur; düzeyler ayrıntıya göre sıralı', () => {
    const tris = (['low', 'mid', 'real'] as const).map((k) => glb.meshes[k].idx.length / 3)
    expect(tris[0]).toBeLessThan(tris[1])
    expect(tris[1]).toBeLessThan(tris[2])
    for (const k of ['low', 'mid', 'real'] as const) {
      const m = glb.meshes[k]
      const verts = m.pos.length / 3
      // low poly'nin UV'si yok: renkleri orta ağdan okunur
      if (k !== 'low') expect(m.uv.length / 2, k).toBe(verts)
      expect(Math.max(...m.idx), k).toBeLessThan(verts)
      expect([...m.pos].every(Number.isFinite), k).toBe(true)
    }
    expect(glb.images.base.mime).toMatch(/image\/(jpeg|png)/)
    expect(glb.images.normal).toBeTruthy()
  })

  // 2×2 dokunun sol yarısı kırmızı, sağ yarısı mavi; küp üst yüzü kırmızıdan, geri kalanı maviden örnekler
  const tex = new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 255, 255, 255, 0, 0, 255, 0, 0, 255, 255])
  const sample = sampler(tex, 2, 2)
  const cube = () => {
    const pos: number[] = []
    const uv: number[] = []
    const idx: number[] = []
    const faces = [
      [
        [0, 1, 0],
        [
          [0, 1, 1],
          [1, 1, 1],
          [1, 1, 0],
          [0, 1, 0]
        ]
      ],
      [
        [0, -1, 0],
        [
          [0, 0, 0],
          [1, 0, 0],
          [1, 0, 1],
          [0, 0, 1]
        ]
      ],
      [
        [1, 0, 0],
        [
          [1, 0, 0],
          [1, 1, 0],
          [1, 1, 1],
          [1, 0, 1]
        ]
      ],
      [
        [-1, 0, 0],
        [
          [0, 0, 1],
          [0, 1, 1],
          [0, 1, 0],
          [0, 0, 0]
        ]
      ],
      [
        [0, 0, 1],
        [
          [1, 0, 1],
          [1, 1, 1],
          [0, 1, 1],
          [0, 0, 1]
        ]
      ],
      [
        [0, 0, -1],
        [
          [0, 0, 0],
          [0, 1, 0],
          [1, 1, 0],
          [1, 0, 0]
        ]
      ]
    ] as const
    faces.forEach(([n, q], f) => {
      const base = pos.length / 3
      for (const p of q) {
        pos.push(...p)
        uv.push(n[1] === 1 ? 0.25 : 0.75, 0.25)
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
      void f
    })
    return { pos: new Float32Array(pos), uv: new Float32Array(uv), idx: new Uint32Array(idx) }
  }

  it('örnekleyici ve k-ortalama: renkler doğru okunur, iki küme ayrılır', () => {
    expect(sample(0.25, 0.25)).toEqual([1, 0, 0])
    expect(sample(0.75, 0.25)).toEqual([0, 0, 1])
    const { palette, assign } = kmeans(
      [
        [1, 0, 0],
        [0.9, 0.1, 0],
        [0, 0, 1],
        [0, 0.1, 0.9]
      ],
      null,
      2
    )
    expect(palette).toHaveLength(2)
    expect(assign[0]).toBe(assign[1])
    expect(assign[2]).toBe(assign[3])
    expect(assign[0]).not.toBe(assign[2])
  })

  it('low poly: üçgen başına tek renk, üst yüz kırmızı, yan yüzler mavi', () => {
    const lp = lowPoly(cube(), sample, 2)
    expect(lp.tris).toBe(12)
    const colorOf = (t: number) => [lp.col[t * 12], lp.col[t * 12 + 1], lp.col[t * 12 + 2]]
    // ilk iki üçgen üst yüz
    expect(colorOf(0)[0]).toBeGreaterThan(colorOf(0)[2])
    expect(colorOf(4)[2]).toBeGreaterThan(colorOf(4)[0])
    expect(lp.lines.length).toBe(lp.tris * 18)
  })

  it('voksel: yalnızca açıkta kalan yüzler; normaller dışarı bakar', () => {
    const vx = voxelize(cube(), sample, 4, 2)
    expect(vx.voxels).toBeGreaterThan(8)
    expect(vx.tris % 2).toBe(0)
    // her üçgenin normali, küpün merkezinden yüz merkezine giden yönle aynı tarafta
    for (let i = 0; i < vx.pos.length; i += 9) {
      const c = [0, 1, 2].map((k) => (vx.pos[i + k] + vx.pos[i + 3 + k] + vx.pos[i + 6 + k]) / 3 - 0.5)
      expect(c[0] * vx.nrm[i] + c[1] * vx.nrm[i + 1] + c[2] * vx.nrm[i + 2]).toBeGreaterThan(0)
    }
    // kabuğun içine bakan yüzler üretilmez: 5×5×5 ızgarada yüzey en çok 6×25 kare
    expect(vx.tris).toBeLessThanOrEqual(6 * 25 * 2)
  })

  it('tel çerçeve: her kenar bir kez', () => {
    const lines = edgeLines(cube())
    // 6 kare × 5 kenar (4 dış + 1 köşegen), komşu yüzler ortak kenar paylaşmaz (köşeler ayrı)
    expect(lines.length / 6).toBe(30)
  })
})
