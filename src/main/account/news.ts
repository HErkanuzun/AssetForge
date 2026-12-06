// SPDX-License-Identifier: AGPL-3.0-only
// Giriş ekranının duyuru ve plan akışı: belge sitesindeki news.json (FORGE_NEWS_URL ile değiştirilebilir, "off" kapatır).
// Son başarılı indirme userData/news-cache.json'da tutulur; 6 saatten tazeyse siteye hiç gidilmez. İstek hiçbir
// kişisel bilgi taşımaz (çerez, hesap, sürüm yok); yalnız dosya indirilir.
import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { DOCS_URL } from '../../shared/docs'
import { BUILTIN_FEED, normalizeFeed, type NewsFeed } from '../../shared/news'

const FRESH_MS = 6 * 60 * 60 * 1000
const MAX_BYTES = 64 * 1024
const cacheFile = (): string => path.join(app.getPath('userData'), 'news-cache.json')

export const newsUrl = (env: NodeJS.ProcessEnv = process.env): string | null => {
  const v = env.FORGE_NEWS_URL?.trim()
  if (v === 'off') return null
  return v || new URL('news.json', DOCS_URL).toString()
}

function readCache(): { at: number; raw: unknown } | null {
  try {
    const c = JSON.parse(fs.readFileSync(cacheFile(), 'utf8')) as { at?: unknown; raw?: unknown }
    return typeof c.at === 'number' ? { at: c.at, raw: c.raw } : null
  } catch {
    return null
  }
}

/** Akışı getirir; hiçbir durumda hata fırlatmaz (giriş ekranı her zaman açılır) */
export async function getNews(fetcher: typeof fetch = fetch): Promise<NewsFeed> {
  const src = newsUrl()
  const cached = readCache()
  const fromCache = (): NewsFeed | null => {
    if (!cached) return null
    const f = normalizeFeed(cached.raw)
    return f.items.length || f.plans.length ? { ...f, source: 'cache' } : null
  }
  if (!src) return BUILTIN_FEED
  if (cached && Date.now() - cached.at < FRESH_MS) return fromCache() ?? BUILTIN_FEED
  try {
    const res = await fetcher(src, { signal: AbortSignal.timeout(6000), credentials: 'omit', cache: 'no-store', redirect: 'follow' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const body = await res.text()
    if (body.length > MAX_BYTES) throw new Error('news.json çok büyük')
    const raw = JSON.parse(body) as unknown
    const feed = normalizeFeed(raw)
    try {
      const tmp = `${cacheFile()}.tmp`
      fs.writeFileSync(tmp, JSON.stringify({ at: Date.now(), raw }))
      fs.renameSync(tmp, cacheFile())
    } catch {
      /* önbellek yazılamadı: sorun değil */
    }
    return feed.items.length || feed.plans.length ? { ...feed, source: 'live' } : BUILTIN_FEED
  } catch {
    return fromCache() ?? BUILTIN_FEED
  }
}
