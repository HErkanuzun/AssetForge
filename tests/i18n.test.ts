// SPDX-License-Identifier: AGPL-3.0-only
// Arayüz dili: dil seçimi, L() / locale / durum etiketleri ve İngilizce açılışta paylaşılan modüllerin
// İngilizce oluşup Türkçe yazılmış verileri yine tanıması.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { aiLang, getLang, L, langFromSetting, locale, resolveLang, setLang, setSystemLocale, statusLabel, systemLang, systemLocale } from '../src/shared/i18n'

const TR_CHARS = /[çğıöşüÇĞİÖŞÜ]/

afterEach(() => setLang('tr'))

describe('dil seçimi', () => {
  it('sistem dili tek kaynaktan: ana sürecin verdiği dil, arayüzde preload’un aktardığı dil, en son tarayıcı dili', () => {
    const g = globalThis as { forgeSystemLocale?: string }
    const forced = process.env.FORGE_LANG
    try {
      delete process.env.FORGE_LANG
      // v0.39 raporu: ekran dili İngilizce, bölge Türkiye → arayüz İngilizce, hata mesajları Türkçe çıkıyordu
      g.forgeSystemLocale = 'en-US'
      expect(systemLocale()).toBe('en-US')
      expect(langFromSetting('auto')).toBe('en')
      setSystemLocale('tr-TR')
      expect(systemLocale()).toBe('tr-TR')
      expect(langFromSetting('auto')).toBe('tr')
      process.env.FORGE_LANG = 'en'
      expect(langFromSetting('auto')).toBe('en')
    } finally {
      setSystemLocale('')
      delete g.forgeSystemLocale
      if (forced === undefined) delete process.env.FORGE_LANG
      else process.env.FORGE_LANG = forced
    }
  })

  it('sistem yereli Türkçe ise Türkçe, değilse İngilizce', () => {
    expect(systemLang('tr-TR')).toBe('tr')
    expect(systemLang('tr')).toBe('tr')
    expect(systemLang('en-US')).toBe('en')
    expect(systemLang('de-DE')).toBe('en')
    expect(systemLang('')).toBe('en')
    expect(systemLang(undefined)).toBe('en')
  })

  it('ayardaki açık seçim sistem dilini ezer', () => {
    expect(resolveLang('en', 'tr-TR')).toBe('en')
    expect(resolveLang('tr', 'en-US')).toBe('tr')
    expect(resolveLang('auto', 'tr-TR')).toBe('tr')
    expect(resolveLang(undefined, 'fr-FR')).toBe('en')
  })

  it('resolves Simplified Chinese locales and respects the explicit setting', () => {
    for (const tag of ['zh', 'zh-CN', 'zh_SG', 'zh-Hans', 'zh-Hans-CN']) {
      expect(systemLang(tag)).toBe('zh-CN')
    }
    expect(systemLang('zh-Hant-CN')).toBe('en')
    expect(systemLang('zh-TW')).toBe('en')
    expect(resolveLang('zh-CN', 'tr-TR')).toBe('zh-CN')
    expect(resolveLang('en', 'zh-CN')).toBe('en')
    expect(resolveLang('tr', 'zh-CN')).toBe('tr')
  })

  it('FORGE_LANG sistem dilinin yerine geçer (testler Türkçe çalışır)', () => {
    expect(process.env.FORGE_LANG).toBe('tr')
    expect(langFromSetting('auto')).toBe('tr')
    expect(langFromSetting('en')).toBe('en')
  })
})

describe('metin yardımcıları', () => {
  it('L, locale ve aiLang etkin dili izler', () => {
    setLang('tr')
    expect(getLang()).toBe('tr')
    expect(L('Kaydet', 'Save')).toBe('Kaydet')
    expect(locale()).toBe('tr-TR')
    expect(aiLang()).toBe('Turkish')
    setLang('en')
    expect(L('Kaydet', 'Save')).toBe('Save')
    expect(locale()).toBe('en-US')
    expect(aiLang()).toBe('English')
    setLang('zh-CN')
    expect(L('Kaydet', 'Save', '保存')).toBe('保存')
    expect(L('Kaydet', 'Save')).toBe('Save')
    expect(locale()).toBe('zh-CN')
    expect(aiLang()).toBe('Simplified Chinese')
  })

  it('durum değerleri veri olarak Türkçe kalır, İngilizcede gösterilirken çevrilir', () => {
    setLang('tr')
    expect(statusLabel('Üretildi')).toBe('Üretildi')
    setLang('en')
    expect(statusLabel('Üretildi')).toBe('Generated')
    expect(statusLabel('Bekliyor')).toBe('Pending')
    expect(statusLabel('Sırada')).toBe('Queued')
    expect(statusLabel('Hata')).toBe('Error')
    expect(statusLabel('kendi notum')).toBe('kendi notum')
    setLang('zh-CN')
    expect(statusLabel('Üretildi')).toBe('已生成')
    expect(statusLabel('My custom status')).toBe('My custom status')
  })
})

describe('İngilizce açılış', () => {
  afterEach(() => {
    process.env.FORGE_LANG = 'tr'
    vi.resetModules()
  })

  async function english() {
    vi.resetModules()
    process.env.FORGE_LANG = 'en'
    const i18n = await import('../src/shared/i18n')
    expect(i18n.getLang()).toBe('en')
    return i18n
  }

  it('düğüm kataloğu ve kategoriler İngilizce oluşur', async () => {
    await english()
    const { CATEGORY_META, NODE_DEFS } = await import('../src/shared/nodes')
    for (const c of Object.values(CATEGORY_META)) expect(c.label).not.toMatch(TR_CHARS)
    const turkish = NODE_DEFS.filter((d) => TR_CHARS.test(d.label) || TR_CHARS.test(d.description))
    expect(turkish.map((d) => d.type)).toEqual([])
  })

  it('tür şablonları ve dünya biyomları İngilizce', async () => {
    await english()
    const { GENRES } = await import('../src/shared/genres')
    const { BIOMES } = await import('../src/shared/world')
    for (const g of GENRES) expect(g.label).not.toMatch(TR_CHARS)
    for (const b of Object.values(BIOMES)) expect(b.label).not.toMatch(TR_CHARS)
  })

  it('Türkçe arayüzde yazılmış biyom etiketi İngilizce açılışta da tanınır', async () => {
    await english()
    const { biomeOf } = await import('../src/shared/world')
    expect(biomeOf({ extra: { Biyom: 'Çöl' } })).toBe('desert')
    expect(biomeOf({ extra: { Biyom: 'Desert' } })).toBe('desert')
    expect(biomeOf({ extra: { Biyom: '沙漠' } })).toBe('desert')
    expect(biomeOf({ extra: { Biyom: 'Karlı tundra' } })).toBe('snow')
    expect(biomeOf({})).toBe('grassland')
  })

  it('dağıtma kuralları iki dildeki kategori adlarıyla çalışır', async () => {
    await english()
    const { SCATTER_RULES, sizedRule } = await import('../src/shared/scatter')
    const { FOLIAGE_CATEGORIES } = await import('../src/shared/material')
    expect(SCATTER_RULES.Rock).toBe(SCATTER_RULES.Kaya)
    expect(SCATTER_RULES.Foliage).toBe(SCATTER_RULES.Bitki)
    expect(SCATTER_RULES.Props).toBe(SCATTER_RULES.Dekor)
    expect(SCATTER_RULES.岩石).toBe(SCATTER_RULES.Kaya)
    expect(FOLIAGE_CATEGORIES.has('植被')).toBe(true)
    expect(FOLIAGE_CATEGORIES.has('Bitki') && FOLIAGE_CATEGORIES.has('Foliage')).toBe(true)
    const r = SCATTER_RULES.Rock
    expect(sizedRule(r, 'Rock (large)').density).toBeLessThan(r.density)
    expect(sizedRule(r, 'Kaya (büyük)').density).toBeLessThan(r.density)
    expect(sizedRule(r, 'Rock (small)').density).toBeGreaterThan(r.density)
    expect(sizedRule(r, '岩石（大型）').density).toBeLessThan(r.density)
    expect(sizedRule(r, '岩石（小型）').density).toBeGreaterThan(r.density)
  })

  it('yapay zekâ istemleri arayüz dilinde yanıt ister', async () => {
    const i18n = await english()
    expect(i18n.aiLang()).toBe('English')
    expect(i18n.L(' (Önerilen)', ' (Recommended)')).toBe(' (Recommended)')
  })
})

describe('Simplified Chinese startup', () => {
  it('initializes built-in labels in Chinese before the interface renders', async () => {
    const forced = process.env.FORGE_LANG
    vi.resetModules()
    process.env.FORGE_LANG = 'zh-CN'
    try {
      const { getLang } = await import('../src/shared/i18n')
      const { CATEGORY_META, NODE_DEFS } = await import('../src/shared/nodes')
      const { BIOMES } = await import('../src/shared/world')
      expect(getLang()).toBe('zh-CN')
      expect(CATEGORY_META.input.label).toBe('输入')
      expect(NODE_DEFS.some((node) => node.label === '资产')).toBe(true)
      expect(BIOMES.desert.label).toBe('沙漠')
    } finally {
      if (forced === undefined) delete process.env.FORGE_LANG
      else process.env.FORGE_LANG = forced
      vi.resetModules()
    }
  })
})
