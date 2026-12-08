// SPDX-License-Identifier: AGPL-3.0-only
// Belge sitesi üreticisi (scripts/docs-site.mjs): Markdown dönüşümü, temiz adresler, diller, sürümler, kırık bağlantı
// denetimi ve uygulamanın yardım bağlantıları
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, afterEach, describe, expect, it } from 'vitest'
import { buildSite, LANGS, NAV, PAGES, pageUrl, relUrl, renderMarkdown, SITE_URL, slug, sourceHash } from '../scripts/docs-site.mjs'
import { DOCS_LANGS, DOCS_PAGE, DOCS_URL, docsUrl, setDocsVersion } from '../src/shared/docs'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'af-docs-'))
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }))
const DOCS = path.join(__dirname, '..', 'docs')
const read = (...p: string[]): string => fs.readFileSync(path.join(...p), 'utf8')

describe('Markdown dönüşümü', () => {
  it('başlık bağlantıları GitHub ile aynı; {#kimlik} bağlantıyı sabitler', () => {
    expect(slug('License ledger and commercial mode')).toBe('license-ledger-and-commercial-mode')
    expect(slug('<code>forge-project.json</code>')).toBe('forge-projectjson')
    expect(slug('Store art (Steam / itch.io)')).toBe('store-art-steam--itchio')
    const r = renderMarkdown('# T\n\n## A\n\n## A\n\n## Hizmetleri bağlayın {#connect-services}\n', 'guide/x.md')
    expect(r.headings.map((h) => h.id)).toEqual(['t', 'a', 'a-1', 'connect-services'])
    expect(r.headings[3].text).toBe('Hizmetleri bağlayın')
  })

  it('temiz adresler: sayfa → klasör, göreli bağlantı', () => {
    expect(pageUrl('guide/index.md')).toBe('guide/')
    expect(pageUrl('guide/install.md')).toBe('guide/install/')
    expect(pageUrl('FORMAT.md')).toBe('format/')
    expect(pageUrl('CHANGELOG.md')).toBe('changelog/')
    expect(relUrl('guide/install/', 'guide/workshop/')).toBe('../workshop/')
    expect(relUrl('guide/', 'reference/mcp/')).toBe('../reference/mcp/')
  })

  it('bağlantılar: site sayfası → temiz adres, sürüm notları site içinde, docs dışı → GitHub, dış adres aynen', () => {
    const { html } = renderMarkdown('[a](install.md#updates) [b](../reference/mcp.md) [c](../../LICENSE) [d](https://example.com) [e](../../CHANGELOG.md)', 'guide/index.md')
    expect(html).toContain('href="install/#updates"')
    expect(html).toContain('href="../reference/mcp/"')
    expect(html).toContain('href="https://github.com/HErkanuzun/AssetForge/blob/main/LICENSE"')
    expect(html).toContain('href="https://example.com" rel="noreferrer"')
    expect(html).toContain('href="../changelog/"')
    expect(html).not.toContain('.html')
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

  it('Çince satır sonu boşluğa dönüşmez, Latin metinde boşluk kalır', () => {
    expect(renderMarkdown('游戏资产：\n带 LOD。\nAnd more', 'guide/x.md').html).toBe('<p>游戏资产：带 LOD。 And more</p>')
    expect(renderMarkdown('- 第一行\n  第二行', 'guide/x.md').html).toBe('<ul><li>第一行第二行</li></ul>')
  })

  it('otomatik bağlantı ve HTML yorumları', () => {
    expect(renderMarkdown('See <https://example.com/a>.', 'guide/x.md').html).toBe('<p>See <a href="https://example.com/a" rel="noreferrer">https://example.com/a</a>.</p>')
    expect(renderMarkdown('<!-- gizli -->\nText', 'guide/x.md').html).toBe('<p>Text</p>')
  })
})

describe('site', () => {
  const result = buildSite(tmp)
  const langs = Object.keys(LANGS)

  it('kırık iç bağlantı ya da eksik başlık yok (her dilde)', () => {
    expect(result.errors).toEqual([])
    expect(result.pages).toBe(PAGES.length)
    expect(result.langs).toEqual(langs)
  })

  it('docs/guide ve docs/reference altındaki her sayfa menüde', () => {
    const onDisk = ['guide', 'reference'].flatMap((d) =>
      fs
        .readdirSync(path.join(DOCS, d))
        .filter((f) => f.endsWith('.md'))
        .map((f) => `${d}/${f}`)
    )
    expect(onDisk.filter((p) => !PAGES.includes(p))).toEqual([])
    expect(new Set(PAGES).size).toBe(PAGES.length)
    expect(NAV.every((s) => s.pages.length > 0)).toBe(true)
  })

  it('her dilde her sayfa temiz adreste; güncel sürümün kopyası /v/ altında ve asıl adresi gösterir', () => {
    const minor = result.versions[0]
    for (const lang of langs)
      for (const p of PAGES) {
        expect(fs.existsSync(path.join(tmp, lang, pageUrl(p), 'index.html')), `${lang}/${p}`).toBe(true)
        expect(fs.existsSync(path.join(tmp, 'v', minor, lang, pageUrl(p), 'index.html')), `v/${minor}/${lang}/${p}`).toBe(true)
      }
    const copy = read(tmp, 'v', minor, 'tr', 'guide', 'install', 'index.html')
    expect(copy).toContain(`<link rel="canonical" href="${SITE_URL}tr/guide/install/">`)
    const install = read(tmp, 'en', 'guide', 'install', 'index.html')
    expect(install).toContain('<title>Install and set up · AssetForge docs</title>')
    expect(install).toContain('class="on" aria-current="page"')
    expect(install).toMatch(/<a class="next" href="\.\.\/workshop\/">/)
    for (const l of langs) expect(install).toContain(`<link rel="alternate" hreflang="${l}" href="${SITE_URL}${l}/guide/install/">`)
  })

  it('çevrilen sayfa kendi dilinde; çevrilmemiş sayfa İngilizce ve bunu söyler', () => {
    const tr = read(tmp, 'tr', 'guide', 'install', 'index.html')
    expect(tr).toContain('<html lang="tr">')
    expect(tr).toContain('<title>Kurulum ve ayarlar · AssetForge belgeleri</title>')
    expect(tr).toContain('id="connect-services"')
    const translated = fs.existsSync(path.join(DOCS, 'i18n', 'tr', 'guide', 'sound.md'))
    if (!translated) {
      const sound = read(tmp, 'tr', 'guide', 'sound', 'index.html')
      expect(sound).toContain('class="banner info"')
      expect(sound).toContain('<h1 id="sound-studio">Sound Studio</h1>')
    }
  })

  it('arama dizini her dilde, kök dosyalar ve eski .html adresleri yönlendirme olarak yazılır', () => {
    for (const lang of langs) {
      const index = JSON.parse(read(tmp, lang, 'search.json')) as { url: string; headings: unknown[] }[]
      expect(index).toHaveLength(PAGES.length)
      expect(index.find((p) => p.url === 'reference/mcp/')?.headings.length).toBeGreaterThan(20)
    }
    for (const f of ['index.html', '404.html', '.nojekyll', 'style.css', 'search.js', 'icon.png']) expect(fs.existsSync(path.join(tmp, f))).toBe(true)
    const stub = read(tmp, 'guide', 'install.html')
    expect(stub).toContain('location.replace("../"+pick+"/guide/install/"+location.hash)')
    expect(stub).toContain('url=../en/guide/install/')
    // Kök: giriş sayfası. Tarayıcıda aç (app/ Docs iş akışında eklenir), indir, belgeler; göreli bağlantıların hepsi var
    const landing = read(tmp, 'index.html')
    expect(landing).toContain('href="app/"')
    expect(landing).toContain('https://github.com/HErkanuzun/AssetForge/releases/latest')
    expect(landing).toContain('data-href-tr="tr/guide/"')
    expect(landing).not.toMatch(/https?:\/\/(?!github\.com\/HErkanuzun)[^"']+\.(js|css|woff2?)/)
    const rel = [...landing.matchAll(/(?:href|src|data-src-tr|data-src-en|data-href-tr|data-href-en)="([^"]+)"/g)]
      .map((m) => m[1].split('#')[0])
      .filter((u) => u && !/^[a-z]+:/.test(u) && u.split('?')[0] !== 'app/' && u !== './')
    expect(rel.length).toBeGreaterThan(10)
    for (const u of rel) expect(fs.existsSync(path.join(tmp, u.endsWith('/') ? u + 'index.html' : u)), u).toBe(true)
    // dil ve sürüm kökleri (…/tr/, …/v/<sürüm>/, …/v/<sürüm>/tr/) rehberin girişine gider (v0.39 raporu: 404'tü)
    const minor = result.versions[0]
    for (const lang of langs) {
      expect(read(tmp, lang, 'index.html')).toContain("location.replace('guide/'+location.hash)")
      expect(read(tmp, 'v', minor, lang, 'index.html')).toContain("location.replace('guide/'+location.hash)")
    }
    expect(read(tmp, 'v', minor, 'index.html')).toContain("pick:'en')+'/guide/'+location.hash)")
  })

  it('eski sürüm: kendi sayfaları, uyarı şeridi, güncele ve sürüm notlarına bağlantı; sürüm listesinde görünür', () => {
    const fx = fs.mkdtempSync(path.join(os.tmpdir(), 'af-docs-fx-'))
    const out = path.join(fx, 'site')
    try {
      fs.mkdirSync(path.join(fx, 'docs', 'guide'), { recursive: true })
      fs.writeFileSync(path.join(fx, 'docs', 'guide', 'index.md'), '# Old docs\n\nSee [install](install.md#connect-services).\n')
      fs.writeFileSync(path.join(fx, 'docs', 'guide', 'install.md'), '# Install\n\n## Connect services\n\nOld text.\n')
      fs.writeFileSync(path.join(fx, 'CHANGELOG.md'), '# Changelog\n\n## [0.1.0]\n\n- First.\n')
      const r = buildSite(out, { snapshots: [{ minor: '0.1', version: '0.1.0', docs: path.join(fx, 'docs'), changelog: path.join(fx, 'CHANGELOG.md') }] })
      expect(r.errors).toEqual([])
      expect(r.warnings).toEqual([])
      expect(r.versions).toEqual([result.versions[0], '0.1'])
      const old = read(out, 'v', '0.1', 'en', 'guide', 'install', 'index.html')
      expect(old).toContain('Old text.')
      expect(old).toContain('class="banner"')
      expect(old).toContain('href="../../../../../en/guide/install/"')
      expect(old).toContain('href="../../../../../en/changelog/"')
      expect(old).not.toContain('rel="canonical"')
      // Eski sürümde yalnız İngilizce var; diğer diller oradan İngilizceye düşer
      expect(fs.existsSync(path.join(out, 'v', '0.1', 'tr'))).toBe(false)
      expect(read(out, 'v', '0.1', 'index.html')).toContain(`["en"].indexOf(pick)>=0?pick:'en'`)
      expect(read(out, 'v', '0.1', 'en', 'index.html')).toContain("location.replace('guide/'")
      expect(read(out, 'tr', 'guide', 'install', 'index.html')).toContain('value="../../../v/0.1/en/guide/install/"')
      expect(read(out, '404.html')).toContain('"0.1":{"langs":["en"]')
    } finally {
      fs.rmSync(fx, { recursive: true, force: true })
    }
  })
})

describe('çeviriler', () => {
  const files = translationFiles()

  function translationFiles(): { lang: string; page: string }[] {
    const root = path.join(DOCS, 'i18n')
    if (!fs.existsSync(root)) return []
    const out: { lang: string; page: string }[] = []
    for (const lang of fs.readdirSync(root)) {
      const walk = (dir: string, rel: string): void => {
        for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
          if (f.isDirectory()) walk(path.join(dir, f.name), `${rel}${f.name}/`)
          else if (f.name.endsWith('.md')) out.push({ lang, page: rel + f.name })
        }
      }
      walk(path.join(root, lang), '')
    }
    return out
  }

  it('her çeviri bilinen bir dilde, var olan bir sayfanın karşılığı ve kaynak işareti taşır', () => {
    expect(files.length).toBeGreaterThan(0)
    for (const { lang, page } of files) {
      expect(Object.keys(LANGS), lang).toContain(lang)
      expect(PAGES, `${lang}/${page}`).toContain(page)
      expect(read(DOCS, 'i18n', lang, page), `${lang}/${page}`).toMatch(/^<!--\s*source:\s*[0-9a-f]{10}\b/)
    }
  })

  it('çevirinin başlık bağlantıları İngilizce sayfanınkilerle aynı (uygulamadan ve diğer sayfalardan gelen bağlantılar çalışsın)', () => {
    for (const { lang, page } of files) {
      const ids = (md: string): string[] =>
        renderMarkdown(md, page)
          .headings.filter((h) => h.level > 1)
          .map((h) => h.id)
      expect(ids(read(DOCS, 'i18n', lang, page)), `${lang}/${page}`).toEqual(ids(read(DOCS, page)))
    }
  })

  it('kaynak özeti satır sonundan bağımsız', () => {
    expect(sourceHash('a\r\nb')).toBe(sourceHash('a\nb'))
    expect(sourceHash('a')).toHaveLength(10)
  })
})

describe('uygulamanın yardım bağlantıları', () => {
  afterEach(() => setDocsVersion(''))

  it('dil ve sürüm adrese girer; bilinmeyen dil İngilizceye, bilinmeyen sayfa girişe düşer', () => {
    expect(DOCS_URL).toBe(SITE_URL)
    expect([...DOCS_LANGS]).toEqual(Object.keys(LANGS))
    expect(docsUrl(undefined, { lang: 'en' })).toBe(SITE_URL + 'en/guide/')
    expect(docsUrl('yok', { lang: 'tr' })).toBe(SITE_URL + 'tr/guide/')
    expect(docsUrl('settings', { lang: 'de' })).toBe(SITE_URL + 'en/guide/install/#connect-services')
    setDocsVersion('0.37.2')
    expect(docsUrl('settings', { lang: 'tr' })).toBe(SITE_URL + 'v/0.37/tr/guide/install/#connect-services')
    expect(docsUrl('home', { lang: 'en', version: '' })).toBe(SITE_URL + 'en/guide/workshop/')
    setDocsVersion('dev')
    expect(docsUrl('home', { lang: 'en' })).toBe(SITE_URL + 'en/guide/workshop/')
  })

  it('her hedef sayfa ve başlık her dilde var', () => {
    for (const lang of DOCS_LANGS)
      for (const [page, target] of Object.entries(DOCS_PAGE)) {
        const [dir, hash] = target.split('#')
        const file = path.join(tmp, lang, dir, 'index.html')
        expect(fs.existsSync(file), `${lang}: ${page} → ${target}`).toBe(true)
        if (hash) expect(read(file), `${lang}: ${page} → ${target}`).toContain(`id="${hash}"`)
      }
  })
})
