// SPDX-License-Identifier: AGPL-3.0-only
// Tasarım dili ve konuşarak üretim: görsel sayısı kuralları, tür profilleri, soru listeleri, yönetmen metni,
// Proje Kitabı'na yazma ve görsel tanıma (görsel model taklit edilir).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import {
  applyStyleToBible,
  directorContext,
  emptyStyle,
  GENRE_IDS,
  genrePipeline,
  genreProfile,
  genreProfiles,
  matchGenreProfile,
  modeInstruction,
  PLAYBOOKS,
  playbookFor,
  projectGenre,
  REF_MAX,
  REF_MIN,
  REF_RECOMMENDED,
  refSlots,
  refStatus,
  styleContext,
  styleRefPath
} from '../src/shared/gameStyle'
import { defaultProject } from '../src/shared/templates'
import type { AssetKind, StyleProfile } from '../src/shared/types'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'af-style-'))
afterAll(() => fs.rmSync(home, { recursive: true, force: true }))

vi.mock('electron', () => ({ app: { getPath: () => home, isPackaged: false } }))
const structured = vi.fn()
vi.mock('../src/main/providers/claude', () => ({ structured: (...a: unknown[]) => structured(...a) }))

const { analyzeStyle, importStyleRefs } = await import('../src/main/providers/style')

const style = (o: Partial<StyleProfile> = {}): StyleProfile => ({
  ...emptyStyle('existing'),
  genreProfile: 'action3p',
  summary: 'Oyunun yumuşak, tombul, el boyaması bir dili var.',
  promptStyle: 'stylized hand-painted low poly, chunky rounded silhouettes, warm palette',
  shapes: 'rounded, chunky',
  colors: 'warm saturated oranges',
  avoid: ['photoreal skin pores', 'neon colours'],
  analyzedAt: 1,
  ...o
})

describe('tanıma için görsel sayısı', () => {
  it('bölmelerin en az / önerilen toplamı sabitlerle aynı', () => {
    const slots = refSlots()
    expect(slots.reduce((n, s) => n + s.min, 0)).toBe(REF_MIN)
    expect(slots.reduce((n, s) => n + s.recommended, 0)).toBe(REF_RECOMMENDED)
    expect(REF_MAX).toBeGreaterThanOrEqual(REF_RECOMMENDED)
    for (const s of slots) expect(s.recommended, s.id).toBeGreaterThanOrEqual(s.min)
  })

  it('düzey: yok → az → yeterli → iyi; eksik bölmeler ve fazlalık', () => {
    expect(refStatus({}).level).toBe('none')
    const low = refStatus({ characters: 3 })
    expect(low.level).toBe('low')
    expect(low.missing).toEqual(['environment', 'props'])
    // toplam yetse de zorunlu bölme eksikse az
    expect(refStatus({ characters: 6 }).level).toBe('low')
    expect(refStatus({ characters: 2, environment: 1, props: 1 }).level).toBe('ok')
    expect(refStatus({ characters: 3, environment: 3, props: 2, ui: 1, vfx: 1 }).level).toBe('good')
    expect(refStatus({ characters: 10, environment: 5, props: 3 }).over).toBe(18 - REF_MAX)
  })
})

describe('tür profilleri', () => {
  it('id listesi tablo ile aynı, sonuncusu genel', () => {
    expect(genreProfiles().map((g) => g.id)).toEqual([...GENRE_IDS])
    expect(genreProfile('yok').id).toBe('general')
    expect(genreProfile(undefined).id).toBe('general')
  })

  it('serbest türü (TR / EN) doğru profile eşler', () => {
    const cases: [string, string][] = [
      ['2D piksel platform', 'pixel2d'],
      ['retro metroidvania', 'pixel2d'],
      ['araba yarışı', 'racing'],
      ['go-kart racing', 'racing'],
      ['mobil casual bulmaca', 'mobile'],
      ['kart oyunu', 'mobile'],
      ['psikolojik korku', 'horror'],
      ['FPS', 'shooter'],
      ['askeri nişancı', 'shooter'],
      ['açık dünya hayatta kalma', 'openworld'],
      ['izometrik ARPG', 'topdown'],
      ['strateji', 'topdown'],
      ['üçüncü şahıs aksiyon macera', 'action3p'],
      ['fantasy RPG', 'action3p'],
      ['', 'general'],
      ['simülasyon', 'general'],
      // Güçlü sözcük zayıf ipucunu geçer; eşitlikte listede önce gelen
      ['sevimli çiftlik macerası, üçüncü şahıs', 'cozy'],
      ['cozy farming sim', 'cozy'],
      ['mobilya dekorasyonlu kasaba', 'cozy'],
      ['third person adventure', 'action3p'],
      ['üçüncü şahıs nişancı', 'shooter'],
      ['2D cozy farming', 'pixel2d'],
      ['platform', 'pixel2d'],
      // Sözcük içinde geçen parçalar eşleşmez
      ['cross-platform shooter', 'shooter'],
      ['çok platformlu korku', 'horror'],
      ['hyper-realistic horror', 'horror'],
      ['otomobil yarışı', 'racing'],
      ['sports game', 'general'],
      ['satış simülasyonu', 'general']
    ]
    for (const [t, id] of cases) expect(matchGenreProfile(t), t).toBe(id)
  })

  it('aralıklar mantıklı; 2D profilde üçgen yok', () => {
    for (const g of genreProfiles()) {
      for (const [k, r] of Object.entries(g.tris)) {
        expect(r[0], `${g.id}.${k}`).toBeLessThanOrEqual(r[1])
        if (g.dimension === '2d') expect(r, `${g.id}.${k}`).toEqual([0, 0])
        else expect(r[1], `${g.id}.${k}`).toBeGreaterThan(0)
      }
      expect(g.animations.length, g.id).toBeGreaterThanOrEqual(4)
      expect(g.audio.length, g.id).toBeGreaterThanOrEqual(4)
    }
  })

  it('tercih edilen hatlar şablon hatlarında var; tasarım dilindeki seçim türden önce gelir', () => {
    const ids = new Set(defaultProject('x').pipelines.map((p) => p.id))
    for (const g of genreProfiles()) for (const [kind, pl] of Object.entries(g.pipelines)) expect(ids.has(pl), `${g.id}.${kind} → ${pl}`).toBe(true)
    const b = defaultProject('x').bible
    b.genre = 'pixel platformer'
    expect(projectGenre(b).id).toBe('pixel2d')
    expect(genrePipeline(b, 'character')).toBe('tpl_sprite_2d')
    b.style = style({ genreProfile: 'racing' })
    expect(projectGenre(b).id).toBe('racing')
    expect(genrePipeline(b, 'character')).toBeUndefined()
  })
})

describe('soru listeleri ve yönetmen metni', () => {
  it('yönetmenin bütün asset türleri bir soru listesine düşer', () => {
    const kinds: AssetKind[] = ['model', 'character', 'creature', 'vehicle', 'weapon', 'texture', 'image', 'sfx', 'music', 'vfx', 'animation', 'icon', 'ui', 'sprite', 'tileset']
    for (const k of kinds) expect(playbookFor(k), k).toBeDefined()
    const seen = PLAYBOOKS.flatMap((p) => p.kinds)
    expect(new Set(seen).size, 'bir tür tek listede').toBe(seen.length)
    for (const p of PLAYBOOKS) expect(p.topics().length, p.id).toBeGreaterThanOrEqual(3)
  })

  it('karakter listesi yetenekleri animasyon + efekt + ses grubuna çevirir; müzik eklenen animasyondan tempo çıkarır', () => {
    expect(playbookFor('character')!.prompt).toMatch(/abilit/i)
    expect(playbookFor('character')!.prompt).toMatch(/animation clip.*VFX item.*SFX item/)
    expect(playbookFor('music')!.prompt).toMatch(/LIBRARY animation/)
    expect(playbookFor('music')!.prompt).toMatch(/Sample A/)
  })

  it('tasarım dili varsa yönetmen onu kullanır, yoksa erken sorar; tür aralıkları ve listeler hep var', () => {
    const b = defaultProject('x').bible
    b.genre = 'pixel art platformer'
    const none = directorContext(b)
    expect(none).toMatch(/not set up yet/)
    expect(none).toMatch(/GENRE RANGES \(2D/)
    expect(none).toMatch(/kind "sprite"/)
    expect(none).toMatch(/QUESTION PLAYBOOKS/)
    b.style = style()
    const withStyle = directorContext(b)
    expect(withStyle).toMatch(/DESIGN LANGUAGE USE/)
    expect(withStyle).toMatch(/hand-painted|el boyaması/)
    expect(withStyle).toMatch(/Triangles: hero character 40k-60k/)
  })

  it('otomatik mod soru sormadan kiti bitirir; konuşarak mod "sen seç" deyince bitirir', () => {
    expect(modeInstruction('auto')).toMatch(/Do not call ask_question/)
    expect(modeInstruction('auto')).toMatch(/set_kit.*finalize_brief/)
    expect(modeInstruction('guided')).toMatch(/one question at a time/)
    expect(modeInstruction('guided')).toMatch(/sen seç/)
  })

  it('üretim promptlarına giden tasarım dili bloğu', () => {
    const t = styleContext(style())
    expect(t).toMatch(/^DESIGN LANGUAGE \(learned from the game's own art/)
    expect(t).toMatch(/- Shapes: rounded, chunky/)
    expect(t).toMatch(/- Never: photoreal skin pores, neon colours/)
    expect(t).not.toMatch(/- Lighting:/)
    expect(styleContext(style({ source: 'scratch' }))).toMatch(/set up by the team/)
  })
})

describe("Proje Kitabı'na yazma", () => {
  const extra = {
    name: 'Kum Kervanı',
    genre: 'macera',
    artDirection: 'Warm hand-painted desert.',
    realism: 'stylized',
    mood: ['sıcak', 'sevimli'],
    audioDirection: 'Soft acoustic.',
    palette: [
      { name: 'Kum', hex: '#e8c07a', usage: 'zemin' },
      { name: 'Bozuk', hex: 'kırmızı', usage: '' }
    ]
  }

  it('boş alanları doldurur, dolu olana dokunmaz; palet kodlanır; yasaklar tekrar etmez', () => {
    const b = defaultProject('x').bible
    b.projectName = ''
    b.artDirection = 'Mevcut yön'
    b.forbidden = ['Neon colours']
    const out = applyStyleToBible(b, style(), extra, 'empty')
    expect(out.style?.promptStyle).toMatch(/hand-painted/)
    expect(out.projectName).toBe('Kum Kervanı')
    expect(out.artDirection).toBe('Mevcut yön')
    expect(out.realism).toBe(b.realism.trim() ? b.realism : 'stylized')
    expect(out.palette.map((p) => [p.code, p.hex])).toEqual(b.palette.length ? b.palette.map((p) => [p.code, p.hex]) : [['S01', '#E8C07A']])
    expect(out.forbidden).toEqual(['Neon colours', 'photoreal skin pores'])
  })

  it('"hepsini yenile" üstüne yazar, "yalnız tasarım dili" yalnız profili ekler', () => {
    const b = defaultProject('x').bible
    b.artDirection = 'Eski'
    b.palette = [{ code: 'A1', group: 'g', name: 'n', hex: '#000000', usage: '' }]
    const all = applyStyleToBible(b, style(), extra, 'all')
    expect(all.artDirection).toBe('Warm hand-painted desert.')
    expect(all.palette).toHaveLength(1)
    expect(all.palette[0].code).toBe('S01')
    const only = applyStyleToBible(b, style(), extra, 'none')
    expect(only.artDirection).toBe('Eski')
    expect(only.palette[0].code).toBe('A1')
    expect(only.style).toBeDefined()
  })

  it('görsel yolu projeye göreli saklanır, tam yola çevrilir', () => {
    expect(styleRefPath('D:/Oyun/', 'style_refs/a.png')).toBe('D:/Oyun/style_refs/a.png')
    expect(styleRefPath('D:/Oyun', 'C:\\x\\a.png')).toBe('C:\\x\\a.png')
    expect(styleRefPath(undefined, 'style_refs/a.png')).toBe('style_refs/a.png')
  })
})

describe('görsel tanıma', () => {
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3])
  const proj = path.join(home, 'proj')
  const src = path.join(home, 'src')
  fs.mkdirSync(proj, { recursive: true })
  fs.mkdirSync(src, { recursive: true })
  fs.writeFileSync(path.join(src, 'hero art.png'), PNG)
  fs.writeFileSync(path.join(src, 'notes.txt'), 'not an image')

  it('görselleri style_refs/ altına kopyalar, aynı adı çoğaltmaz, görsel olmayanı atlar, küçültmeyi kullanır', () => {
    const a = importStyleRefs(proj, [path.join(src, 'hero art.png'), path.join(src, 'notes.txt'), path.join(src, 'yok.png')])
    expect(a).toHaveLength(1)
    expect(path.basename(a[0])).toBe('hero_art.png')
    const b = importStyleRefs(proj, [path.join(src, 'hero art.png')])
    expect(path.basename(b[0])).toBe('hero_art-2.png')
    // zaten projedeki dosya aynen döner
    expect(importStyleRefs(proj, a)).toEqual(a)
    const c = importStyleRefs(proj, [path.join(src, 'hero art.png')], () => ({ buf: Buffer.from([0xff, 0xd8, 0xff]), ext: '.jpg' }))
    expect(path.basename(c[0])).toBe('hero_art.jpg')
  })

  it('yalnız projeye alınan görseller modele gider; sonuç profile çevrilir', async () => {
    const inside = importStyleRefs(proj, [path.join(src, 'hero art.png')])[0]
    structured.mockResolvedValueOnce({
      usd: 0.02,
      data: {
        summary: ' Oyununun yumuşak bir dili var. ',
        prompt_style: 'soft hand-painted low poly ',
        shapes: 'rounded',
        colors: 'warm',
        materials: 'painted',
        lighting: 'soft',
        detail: 'low',
        proportions: '3 heads',
        ui: '',
        vfx: 'painterly',
        audio: 'acoustic',
        avoid: [' neon ', ''],
        palette: [
          { name: 'Kum', hex: ' #e8c07a', usage: 'zemin' },
          { name: 'Bozuk', hex: 'sarı', usage: '' }
        ],
        art_direction: 'Warm.',
        realism: 'stylized',
        mood: ['sıcak'],
        audio_direction: 'Soft.',
        genre_profile: 'action3p',
        confidence: 1.7,
        gaps: ['a', 'b', 'c', 'd', 'e']
      }
    })
    const r = await analyzeStyle(proj, {
      source: 'existing',
      name: 'Kum',
      genre: 'macera',
      description: 'sıcak bir keşif oyunu',
      refs: [
        { path: inside, slot: 'characters' },
        { path: path.join(src, 'hero art.png'), slot: 'props' }
      ],
      correction: 'karakterler daha kısa'
    })
    const [, , content, , , role] = structured.mock.calls[0] as [unknown, unknown, { type: string; text?: string }[], unknown, unknown, string]
    expect(role).toBe('vision')
    expect(content.filter((c) => c.type === 'image')).toHaveLength(1)
    expect(content.at(-1)!.text).toMatch(/THE DEVELOPER CORRECTS/)
    expect(r.skipped).toEqual(['hero art.png'])
    expect(r.profile.summary).toBe('Oyununun yumuşak bir dili var.')
    expect(r.profile.promptStyle).toBe('soft hand-painted low poly')
    expect(r.profile.avoid).toEqual(['neon'])
    expect(r.profile.refs).toEqual([path.relative(proj, inside).split(path.sep).join('/')])
    expect(r.profile.refGroups).toEqual(['characters'])
    expect(r.profile.genreProfile).toBe('action3p')
    expect(r.suggest.palette).toEqual([{ name: 'Kum', hex: '#E8C07A', usage: 'zemin' }])
    expect(r.confidence).toBe(1)
    expect(r.gaps).toHaveLength(4)
  })

  it('görselsiz (sıfırdan) tanıma metin modeline gider; kullanıcının tür seçimi korunur', async () => {
    structured.mockResolvedValueOnce({
      usd: 0,
      data: {
        summary: 's',
        prompt_style: 'p',
        shapes: '',
        colors: '',
        materials: '',
        lighting: '',
        detail: '',
        proportions: '',
        ui: '',
        vfx: '',
        audio: '',
        avoid: [],
        palette: [],
        art_direction: '',
        realism: '',
        mood: [],
        audio_direction: '',
        genre_profile: 'general',
        confidence: 0.4,
        gaps: []
      }
    })
    const r = await analyzeStyle(proj, { source: 'scratch', name: '', genre: '', genreProfile: 'pixel2d', description: 'sevimli', refs: [], directions: ['pixel art, limited palette, crisp pixels'] })
    const call = structured.mock.calls.at(-1) as unknown[]
    expect(call[5]).toBe('prompts')
    expect((call[2] as { text: string }[])[0].text).toMatch(/starting a new game from scratch/)
    expect((call[2] as { text: string }[])[0].text).toMatch(/CHOSEN STYLE DIRECTIONS: pixel art/)
    expect(r.profile.source).toBe('scratch')
    expect(r.profile.genreProfile).toBe('pixel2d')
  })
})
