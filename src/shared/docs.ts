// SPDX-License-Identifier: AGPL-3.0-only
// Belge sitesi (docs/ → GitHub Pages, scripts/docs-site.mjs). Uygulamanın her sayfası kendi rehber bölümünü,
// kurulu sürümün belgesinde ve arayüz dilinde açar: …/v/0.37/tr/guide/install/#connect-services
import { getLang } from './i18n'

export const DOCS_URL = 'https://herkanuzun.github.io/AssetForge/'

/** Belgenin yazıldığı diller (scripts/docs-site.mjs LANGS ile aynı) */
export const DOCS_LANGS = ['en', 'tr', 'es', 'zh-CN'] as const
export type DocsLang = (typeof DOCS_LANGS)[number]

/** Uygulama sayfası → rehber sayfası (dil klasörüne göre). tests/docsSite.test.ts her hedefin her dilde var olduğunu denetler */
export const DOCS_PAGE: Record<string, string> = {
  home: 'guide/workshop/',
  library: 'guide/workshop/#3-the-library',
  style: 'guide/game-style/',
  anim: 'guide/animation/',
  sound: 'guide/sound/',
  texture: 'guide/texture-lab/',
  vfx: 'guide/vfx-lab/',
  music: 'guide/music-room/',
  uistudio: 'guide/ui-studio/',
  pixel: 'guide/pixel-studio/',
  pipeline: 'guide/pipelines/',
  jobs: 'guide/workshop/#2-follow-production',
  design: 'guide/game/#game-design',
  story: 'guide/story/',
  world: 'guide/world/',
  map: 'guide/map-designer/',
  gamedata: 'guide/game/#game-data',
  release: 'guide/release/',
  bible: 'guide/workshop/#4-the-project-bible',
  settings: 'guide/install/#connect-services',
  shortcuts: 'guide/shortcuts/',
  account: 'guide/accounts/',
  privacy: 'guide/accounts/#privacy'
}

let docsVersion = ''

/** Yardım bağlantılarının açacağı sürüm ("0.37.2" → "0.37"); boş ya da geçersizse güncel belge */
export function setDocsVersion(version?: string): void {
  const m = /^(\d+)\.(\d+)\./.exec(version ?? '')
  docsVersion = m ? `${Number(m[1])}.${m[2]}` : ''
}

/** Uygulama sayfasının yardım adresi. Sürüm ve dil verilmezse kurulu sürüm ve arayüz dili kullanılır;
 *  sitede olmayan bir sürüm açılırsa sitenin 404 sayfası aynı sayfanın güncel belgesine yönlendirir. */
export function docsUrl(page?: string, opts: { version?: string; lang?: string } = {}): string {
  const target = (page && DOCS_PAGE[page]) || 'guide/'
  const version = opts.version ?? docsVersion
  const want = opts.lang ?? getLang()
  const lang = (DOCS_LANGS as readonly string[]).includes(want) ? want : 'en'
  return DOCS_URL + (version ? `v/${version}/` : '') + lang + '/' + target
}
