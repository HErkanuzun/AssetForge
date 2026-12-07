// SPDX-License-Identifier: AGPL-3.0-only
// Sitenin giriş sayfası (scripts/landing.mjs ve scripts/landing/*.js): sayfa, betikler ve ekran görüntüleri yazılır;
// her metin iki dilde; 3B asset'ler ve demo üreticileri tarayıcı olmadan da doğru geometri ve görüntü üretir.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { APP_SHOTS, LANDING_SHOTS, landingHtml, SITE_ASSETS, webpSize, writeLanding } from '../scripts/landing.mjs'
import { ASSETS, buildAsset, buildIsland, LOD_SUBS, noise3 } from '../scripts/landing/scene.js'
import { ANIMS, gait, knight, makeTexture, PALETTES, TEXTURES } from '../scripts/landing/demos.js'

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
      // dışarıdan hiçbir şey yüklenmez
      expect(src).not.toMatch(/https?:\/\/|fetch\(|import\(/)
    }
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
