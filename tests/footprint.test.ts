// SPDX-License-Identifier: AGPL-3.0-only
// Hafiflik korumaları: v0.48'de ölçülüp düzeltilen kayıplar geri gelmesin.
// - Boştaki işlemci: sonsuz CSS animasyonları yalnız bileşimcide oynayan özellikleri (transform, opacity) değiştirir;
//   box-shadow, SMIL <animate> gibi her karede yeniden boyatanlar görünür pencerede 0,4–1,9 çekirdek yakıyordu.
// - Paket: ham node_modules kuruluma girmez (bağımlılıklar out/'a gömülü), lisans metinleri ayrı dosyada gider,
//   yalnız arayüz dillerinin Chromium dil paketleri taşınır.
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import pkg from '../package.json'
import { AMBIENT_IDLE_MS, ambientActive } from '../src/renderer/src/components/ambient'

const root = path.resolve(__dirname, '..')
const rendererDir = path.join(root, 'src/renderer/src')
const files = (dir: string, ext: RegExp): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(path.join(dir, d.name), ext) : ext.test(d.name) ? [path.join(dir, d.name)] : []))

describe('boştaki işlemci', () => {
  const css = files(rendererDir, /\.css$/).map((f) => ({ f: path.basename(f), s: fs.readFileSync(f, 'utf8') }))
  const keyframes = new Map<string, Set<string>>()
  for (const { s } of css) for (const m of s.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g)) keyframes.set(m[1], new Set([...m[2].matchAll(/([a-z-]+)\s*:/g)].map((p) => p[1])))

  // transform ve ayrı dönüşüm özellikleri (translate, rotate, scale) ile opacity bileşimcide oynar
  const COMPOSITED = new Set(['transform', 'translate', 'rotate', 'scale', 'opacity', 'offset'])
  it('sonsuz CSS animasyonları yalnız bileşimci özelliklerini değiştirir (transform, opacity)', () => {
    const bad: string[] = []
    let infinite = 0
    for (const { f, s } of css)
      for (const rule of s.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const body = rule[2]
        if (!/\binfinite\b/.test(body)) continue
        const names = [...body.matchAll(/animation(?:-name)?\s*:\s*([^;]+)/g)].flatMap((d) => d[1].split(/[\s,]+/)).filter((n) => keyframes.has(n))
        for (const n of names) {
          infinite++
          const props = [...keyframes.get(n)!].filter((p) => !COMPOSITED.has(p))
          if (props.length) bad.push(`${f} ${rule[1].trim()} → @keyframes ${n}: ${props.join(', ')}`)
        }
      }
    expect(infinite).toBeGreaterThan(5)
    expect(bad).toEqual([])
  })

  it('arayüzde SMIL animasyonu yok (her karede yerleşim ve stil hesabı)', () => {
    const smil = files(rendererDir, /\.tsx$/).filter((f) => /<animate(Transform|Motion)?\b/.test(fs.readFileSync(f, 'utf8')))
    expect(smil.map((f) => path.relative(root, f))).toEqual([])
  })

  it('süs animasyonları yalnız bakılırken oynar', () => {
    const now = { focused: true, visible: true, inView: true, idleFor: 0 }
    expect(ambientActive(now)).toBe(true)
    expect(ambientActive({ ...now, focused: false })).toBe(false)
    expect(ambientActive({ ...now, visible: false })).toBe(false)
    expect(ambientActive({ ...now, inView: false })).toBe(false)
    expect(ambientActive({ ...now, idleFor: AMBIENT_IDLE_MS - 1 })).toBe(true)
    expect(ambientActive({ ...now, idleFor: AMBIENT_IDLE_MS })).toBe(false)
    const styles = fs.readFileSync(path.join(rendererDir, 'styles.css'), 'utf8')
    expect(styles).toMatch(/\.hero-art\[data-still\] \.ha-orbit,\s*\.hero-art\[data-still\] \.ha-spark \{\s*animation-play-state: paused;/)
  })

  it('3B önizlemeler boştayken kare istemez (isteğe bağlı çizim)', () => {
    for (const f of ['components/ModelViewer.tsx', 'components/texture/TexPreview3D.tsx']) {
      const s = fs.readFileSync(path.join(rendererDir, f), 'utf8')
      expect(s, f).toMatch(/if \(!controls\.update\(\) && !dirty\) \{\s*renderer\.setAnimationLoop\(null\)/)
      expect(s, f).toContain("controls.addEventListener('change', invalidate)")
    }
  })
})

describe('paket', () => {
  const b = pkg.build as typeof pkg.build & { electronLanguages: string[] }

  it("ham node_modules ve bulut derlemesi app.asar'a girmez; ana süreç bağımlılıkları gömülü", () => {
    expect(b.files).toContain('!node_modules/**')
    expect(b.files).toContain('!out/cloud/**')
    expect(b.files).toContain('out/**/*')
    const vite = fs.readFileSync(path.join(root, 'electron.vite.config.ts'), 'utf8')
    expect(vite).toMatch(/main: \{[\s\S]*?externalizeDeps: false/)
    // Yerel (native) modül gömülemez: biri eklenirse bu düzen gözden geçirilmeli
    const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8')) as {
      packages: Record<string, { dev?: boolean; devOptional?: boolean; hasInstallScript?: boolean; gypfile?: boolean }>
    }
    const native = Object.entries(lock.packages).filter(([p, e]) => p && !e.dev && !e.devOptional && (e.hasInstallScript || e.gypfile))
    expect(native.map(([p]) => p)).toEqual([])
  })

  it('gömülü paketlerin tam lisans metinleri kurulumla gider', () => {
    expect(b.extraFiles).toContainEqual({ from: 'THIRD_PARTY_LICENSES.txt', to: 'THIRD_PARTY_LICENSES.txt' })
    const txt = fs.readFileSync(path.join(root, 'THIRD_PARTY_LICENSES.txt'), 'utf8')
    for (const dep of Object.keys(pkg.dependencies)) expect(txt, dep).toContain(`\n${dep} `)
    expect(fs.readFileSync(path.join(root, 'THIRD_PARTY_NOTICES.md'), 'utf8')).toContain('THIRD_PARTY_LICENSES.txt')
  })

  it('Chromium dil paketleri arayüz dilleriyle aynı (tr, en)', () => {
    expect([...b.electronLanguages].sort()).toEqual(['en-US', 'tr', 'zh-CN'])
  })
})
