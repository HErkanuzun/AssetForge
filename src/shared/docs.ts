// SPDX-License-Identifier: AGPL-3.0-only
// Belge sitesi (docs/ → GitHub Pages, scripts/docs-site.mjs). Uygulamanın her sayfası kendi rehber bölümünü açar.
export const DOCS_URL = 'https://herkanuzun.github.io/AssetForge/'

/** Uygulama sayfası → rehber sayfası (site köküne göre). tests/docsSite.test.ts her hedefin var olduğunu denetler */
export const DOCS_PAGE: Record<string, string> = {
  home: 'guide/workshop.html',
  library: 'guide/workshop.html#3-the-library',
  anim: 'guide/animation.html',
  sound: 'guide/sound.html',
  texture: 'guide/texture-lab.html',
  pixel: 'guide/pixel-studio.html',
  pipeline: 'guide/pipelines.html',
  jobs: 'guide/workshop.html#2-follow-production',
  design: 'guide/game.html#game-design',
  story: 'guide/story.html',
  world: 'guide/world.html',
  gamedata: 'guide/game.html#game-data',
  release: 'guide/release.html',
  bible: 'guide/workshop.html#4-the-project-bible',
  settings: 'guide/install.html#connect-services',
  account: 'guide/accounts.html',
  privacy: 'guide/accounts.html#privacy'
}

export const docsUrl = (page?: string): string => DOCS_URL + ((page && DOCS_PAGE[page]) || 'guide/index.html')
