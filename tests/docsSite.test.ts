// SPDX-License-Identifier: AGPL-3.0-only
// Belge sitesi üreticisi (scripts/docs-site.mjs): Markdown dönüşümü, kırık bağlantı denetimi, menüde olmayan sayfa
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { buildSite, NAV, PAGES, renderMarkdown, SITE_URL, slug } from '../scripts/docs-site.mjs'
import { DOCS_PAGE, DOCS_URL, docsUrl } from '../src/shared/docs'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-docs-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))

describe('Markdown dönüşümü', () => {
  it('başlık bağlantıları GitHub ile aynı', () => {
    expect(slug('License ledger and commercial mode')).toBe('license-ledger-and-commercial-mode')
    expect(slug('<code>forge-project.json</code>')).toBe('forge-projectjson')
    expect(slug('Store art (Steam / itch.io)')).toBe('store-art-steam--itchio')
    const r = renderMarkdown('# T\n\n## A\n\n## A\n', 'guide/x.md')
    expect(r.headings.map((h) => h.id)).toEqual(['t', 'a', 'a-1'])
  })

  it('bağlantılar: site sayfası → .html, docs dışı → GitHub, dış adres aynen', () => {
    const { html } = renderMarkdown('[a](install.md#updates) [b](../reference/mcp.md) [c](../../LICENSE) [d](https://example.com)', 'guide/index.md')
    expect(html).toContain('href="install.html#updates"')
    expect(html).toContain('href="../reference/mcp.html"')
    expect(html).toContain('href="https://github.com/HErkanuzun/AssetForge/blob/main/LICENSE"')
    expect(html).toContain('href="https://example.com" rel="noreferrer"')
  })

  it('tablo, kaçışlı dikey çizgi, kod ve satırı aşan kalın yazı', () => {
    const md = ['| A | B |', '|---|---|', '| `x \\| y` | a \\| b |', '', 'Some **bold', 'text** and `<tag>` here.'].join('\n')
    const { html } = renderMarkdown(md, 'guide/x.md')
    expect(html).toContain('<td><code>x | y</code></td><td>a | b</td>')
    expect(html).toContain('<strong>bold text</strong>')
    expect(html).toContain('<code>&lt;tag&gt;</code>')
    expect(html).not.toContain('<tag>')
  })

  it('listeler, devam satırları, iç içe liste ve kod bloğu', () => {
    const md = ['1. One', '   continues', '2. Two', '   - nested', '', '```sh', 'echo "<hi>"', '```'].join('\n')
    const { html } = renderMarkdown(md, 'guide/x.md')
    expect(html).toContain('<ol><li>One continues</li><li>Two<ul><li>nested</li></ul></li></ol>')
    expect(html).toContain('<pre><code class="lang-sh">echo &quot;&lt;hi&gt;&quot;</code></pre>')
  })

  it('otomatik bağlantı', () => {
    expect(renderMarkdown('See <https://example.com/a>.', 'guide/x.md').html).toBe('<p>See <a href="https://example.com/a" rel="noreferrer">https://example.com/a</a>.</p>')
  })

  it('HTML yorumları atılır', () => {
    expect(renderMarkdown('<!-- gizli -->\nText', 'guide/x.md').html).toBe('<p>Text</p>')
  })
})

describe('site', () => {
  const result = buildSite(tmp)

  it('kırık iç bağlantı ya da eksik başlık yok', () => {
    expect(result.errors).toEqual([])
    expect(result.pages).toBe(PAGES.length)
  })

  it('docs/guide ve docs/reference altındaki her sayfa menüde', () => {
    const root = path.join(__dirname, '..', 'docs')
    const onDisk = ['guide', 'reference'].flatMap((d) =>
      fs
        .readdirSync(path.join(root, d))
        .filter((f) => f.endsWith('.md'))
        .map((f) => `${d}/${f}`)
    )
    expect(onDisk.filter((p) => !PAGES.includes(p))).toEqual([])
    expect(new Set(PAGES).size).toBe(PAGES.length)
    expect(NAV.every((s) => s.pages.length > 0)).toBe(true)
  })

  it('sayfalar, arama dizini ve GitHub Pages dosyaları yazılır', () => {
    for (const p of PAGES) expect(fs.existsSync(path.join(tmp, p.replace(/\.md$/, '.html')))).toBe(true)
    for (const f of ['index.html', '404.html', '.nojekyll', 'style.css', 'search.js', 'icon.png']) expect(fs.existsSync(path.join(tmp, f))).toBe(true)
    const index = JSON.parse(fs.readFileSync(path.join(tmp, 'search.json'), 'utf8')) as { url: string; title: string; headings: unknown[] }[]
    expect(index).toHaveLength(PAGES.length)
    expect(index.find((p) => p.url === 'reference/mcp.html')?.headings.length).toBeGreaterThan(20)
    const install = fs.readFileSync(path.join(tmp, 'guide/install.html'), 'utf8')
    expect(install).toContain('<title>Install and set up · AssetForge docs</title>')
    expect(install).toContain('class="on" aria-current="page"')
    expect(install).toMatch(/<a class="next" href="workshop\.html">/)
  })

  it('uygulamanın yardım bağlantıları var olan sayfa ve başlıklara gider', () => {
    expect(DOCS_URL).toBe(SITE_URL)
    expect(docsUrl()).toBe(SITE_URL + 'guide/index.html')
    expect(docsUrl('yok')).toBe(SITE_URL + 'guide/index.html')
    for (const [page, target] of Object.entries(DOCS_PAGE)) {
      const [file, hash] = target.split('#')
      const html = fs.readFileSync(path.join(tmp, file), 'utf8')
      if (hash) expect(html, `${page} → ${target}`).toContain(`id="${hash}"`)
    }
  })
})
