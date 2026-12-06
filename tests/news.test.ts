// SPDX-License-Identifier: AGPL-3.0-only
// Giriş ekranının duyuru ve plan akışı: doğrulama, dil seçimi, indirme / önbellek ve sitedeki news.json
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'af-news-'))
afterAll(() => fs.rmSync(home, { recursive: true, force: true }))
vi.mock('electron', () => ({ app: { getPath: () => home, isPackaged: false, getVersion: () => '0.52.0' } }))

import { BUILTIN_FEED, NEWS_LIMITS, normalizeFeed, pickText } from '../src/shared/news'
import { getNews, newsUrl } from '../src/main/account/news'

const item = (over: Record<string, unknown> = {}) => ({ id: 'a', kind: 'news', title: 'Başlık', body: 'Metin', ...over })

describe('akış doğrulaması', () => {
  it('başlığı ya da metni olmayanı atar, bilinmeyen türü yenilik sayar, kimliği temizler', () => {
    const f = normalizeFeed({ items: [item({ title: '' }), item({ body: { tr: ' ' } }), item({ id: 'x y/<z>', kind: 'reklam' }), 'çöp', null] })
    expect(f.items).toHaveLength(1)
    expect(f.items[0]).toMatchObject({ id: 'xyz', kind: 'news' })
  })

  it('yalnız https bağlantı kabul eder; düğme yazısı yalnız bağlantı varsa kalır', () => {
    const f = normalizeFeed({
      items: [
        item({ id: 'h', url: 'http://site/x', cta: 'Git' }),
        item({ id: 'j', url: 'javascript:alert(1)' }),
        item({ id: 'u', url: 'https://user:pw@site/x' }),
        item({ id: 's', url: 'https://site/x?a=1', cta: { en: 'Go' } })
      ]
    })
    expect(f.items.map((i) => i.url)).toEqual([undefined, undefined, undefined, 'https://site/x?a=1'])
    expect(f.items[0].cta).toBeUndefined()
    expect(f.items[3].cta).toEqual({ en: 'Go' })
  })

  it('denetim karakterlerini temizler, uzunlukları ve sayıları sınırlar', () => {
    const long = 'a'.repeat(1000)
    const f = normalizeFeed({
      items: Array.from({ length: 20 }, (_, i) => item({ id: `i${i}`, title: `Baş\u0007lık${long}`, body: long })),
      plans: Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, name: 'Pro', features: Array.from({ length: 12 }, () => long) }))
    })
    expect(f.items).toHaveLength(NEWS_LIMITS.items)
    expect(pickText(f.items[0].title, 'tr').startsWith('Baş lık')).toBe(true)
    expect(pickText(f.items[0].title, 'tr')).toHaveLength(NEWS_LIMITS.title)
    expect(pickText(f.items[0].body, 'tr')).toHaveLength(NEWS_LIMITS.body)
    expect(f.plans).toHaveLength(NEWS_LIMITS.plans)
    expect(f.plans[0].features).toHaveLength(NEWS_LIMITS.features)
  })

  it('başlamamış ya da süresi geçmiş duyuruyu göstermez', () => {
    const now = Date.parse('2026-12-06T12:00:00Z')
    const f = normalizeFeed(
      {
        items: [
          item({ id: 'eski', until: '2026-12-05' }),
          item({ id: 'bugun', from: '2026-12-06', until: '2026-12-06' }),
          item({ id: 'yarin', from: '2026-12-07' }),
          item({ id: 'bozuk', from: 'yarın' })
        ]
      },
      now
    )
    expect(f.items.map((i) => i.id)).toEqual(['bugun', 'bozuk'])
  })

  it('arayüz dilini, yoksa öteki dili seçer', () => {
    expect(pickText({ tr: 'Merhaba', en: 'Hello' }, 'en')).toBe('Hello')
    expect(pickText({ en: 'Hello' }, 'tr')).toBe('Hello')
    expect(pickText('Tek', 'en')).toBe('Tek')
    expect(pickText(undefined, 'tr')).toBe('')
  })
})

describe('indirme ve önbellek', () => {
  const cache = path.join(home, 'news-cache.json')
  const ok = (body: unknown) => vi.fn(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: 200 }))
  beforeEach(() => {
    fs.rmSync(cache, { force: true })
    delete process.env.FORGE_NEWS_URL
  })

  it('adres: varsayılan belge sitesi, ortamla değişir, off kapatır', () => {
    expect(newsUrl({})).toMatch(/^https:\/\/.+\/news\.json$/)
    expect(newsUrl({ FORGE_NEWS_URL: 'http://127.0.0.1:1/n.json' })).toBe('http://127.0.0.1:1/n.json')
    expect(newsUrl({ FORGE_NEWS_URL: 'off' })).toBeNull()
  })

  it('siteden alır ve saklar; 6 saat içinde yeniden indirmez', async () => {
    const f1 = ok({ items: [item()] })
    const a = await getNews(f1 as unknown as typeof fetch)
    expect(a.source).toBe('live')
    expect(a.items).toHaveLength(1)
    expect(fs.existsSync(cache)).toBe(true)
    const f2 = ok({ items: [] })
    const b = await getNews(f2 as unknown as typeof fetch)
    expect(f2).not.toHaveBeenCalled()
    expect(b.source).toBe('cache')
  })

  it('indirilemezse eski önbelleği, o da yoksa yerleşik içeriği verir; hiç hata fırlatmaz', async () => {
    const fail = vi.fn(async () => {
      throw new Error('ağ yok')
    })
    expect(await getNews(fail as unknown as typeof fetch)).toBe(BUILTIN_FEED)
    fs.writeFileSync(cache, JSON.stringify({ at: Date.now() - 7 * 3600_000, raw: { items: [item({ id: 'kept' })] } }))
    const r = await getNews(fail as unknown as typeof fetch)
    expect(r.source).toBe('cache')
    expect(r.items[0].id).toBe('kept')
    const big = ok('x'.repeat(70 * 1024))
    expect((await getNews(big as unknown as typeof fetch)).source).toBe('cache')
    const notFound = vi.fn(async () => new Response('', { status: 404 }))
    expect((await getNews(notFound as unknown as typeof fetch)).source).toBe('cache')
  })

  it('kapalıyken siteye hiç gitmez', async () => {
    process.env.FORGE_NEWS_URL = 'off'
    const f = ok({ items: [item()] })
    expect(await getNews(f as unknown as typeof fetch)).toBe(BUILTIN_FEED)
    expect(f).not.toHaveBeenCalled()
  })
})

describe('sitedeki news.json', () => {
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'news.json'), 'utf8')) as {
    items: Record<string, unknown>[]
    plans: Record<string, unknown>[]
  }
  it('geçerli: hiçbir öğe atılmıyor ya da kısaltılmıyor, bağlantılar https, iki dil de var', () => {
    const f = normalizeFeed(raw, Date.parse('2026-12-06T12:00:00Z'))
    expect(f.items).toHaveLength(raw.items.length)
    expect(f.plans).toHaveLength(raw.plans.length)
    expect(JSON.stringify(f.items.map((i) => [i.title, i.body]))).toBe(JSON.stringify(raw.items.map((i) => [i.title, i.body])))
    for (const i of f.items) {
      for (const t of [i.title, i.body]) expect(typeof t === 'object' && t.tr && t.en).toBeTruthy()
      if (i.url) expect(i.url.startsWith('https://')).toBe(true)
    }
  })
})
