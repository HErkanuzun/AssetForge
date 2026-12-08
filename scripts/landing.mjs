// SPDX-License-Identifier: AGPL-3.0-only
// Sitenin giriş sayfası (GitHub Pages kökü): oyun gibi bölüm bölüm ilerleyen bir tanıtım. Arkada WebGL ile çizilen bir örs
// adası, tarayıcıda sentezlenen uyarlanabilir müzik ve efektler, stüdyoların canlı demoları (3B vitrin, efekt pedleri, ritim
// makinesi, piksel sprite, dikişsiz doku, VFX, blend space), kalite denetimi ve Unreal teslimi canlandırmaları.
// Bağımlılıksız: dış yazı tipi, betik, izleyici ya da çerez yok; asset'ler koddan üretilir (scripts/landing/*.js).
// Dil tarayıcıdan seçilir (Türkçe ya da İngilizce), üstteki düğmeyle değişir ve hatırlanır. scripts/docs-site.mjs çağırır.
import fs from 'node:fs'
import path from 'node:path'

export const RELEASES = 'https://github.com/HErkanuzun/AssetForge/releases/latest'
const REPO = 'https://github.com/HErkanuzun/AssetForge'
/** Giriş sayfasında gösterilen ekran görüntüleri (docs/screenshots ve tr/ kopyası) */
export const LANDING_SHOTS = ['home', 'pipeline', 'design', 'story', 'gamedata', 'jobs', 'pixel', 'signin']
/** Web sürümünde masaüstü stüdyolarının tanıtımında da gösterilenler (app/ → ../shots/; src/renderer/src/cloud/tour.ts) */
export const APP_SHOTS = ['anim', 'sound', 'beatmaker', 'sfxlab', 'ambience', 'music', 'uistudio', 'texture', 'vfx', 'pixel-ai', 'quality']
/** Sitenin betik ve stil dosyaları (scripts/landing → assets/) */
export const SITE_ASSETS = ['site.css', 'site.js', 'scene.js', 'audio.js', 'demos.js', 'glb.js', 'explain.js']
/** Kalite skalası vitrininin modelleri (scripts/landing/models/*.glb → assets/models/) */
export const SITE_MODELS = ['chest', 'anvil', 'barrel', 'shield']

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/** data-tr / data-en taşıyan öğe: betik dili değiştirir, betik yoksa İngilizce görünür */
const t = ([tr, en], tag = 'span', attrs = '') => `<${tag}${attrs ? ' ' + attrs : ''} data-tr="${esc(tr)}" data-en="${esc(en)}">${esc(en)}</${tag}>`
/** Öznitelik çevirisi (title, aria-label, placeholder, alt) */
const ta = (name, [tr, en]) => `${name}="${esc(en)}" data-${name}-tr="${esc(tr)}" data-${name}-en="${esc(en)}"`
const docLink = (page, label, attrs = '') => `<a href="en/${page}" data-href-tr="tr/${page}" data-href-en="en/${page}"${attrs ? ' ' + attrs : ''}>${t(label)}</a>`
/** Ekran görüntülerinin boyutları (writeLanding doldurur): genişlik/yükseklik yazılınca sayfa yüklenirken kaymaz */
const SIZES = new Map()
const dims = (name) => (SIZES.has(name) ? ` width="${SIZES.get(name)[0]}" height="${SIZES.get(name)[1]}"` : '')
const shotImg = (name, alt) => `<img src="shots/${name}.webp" data-src-en="shots/${name}.webp" data-src-tr="shots/tr/${name}.webp" ${ta('alt', alt)}${dims(name)} loading="lazy" decoding="async">`

/** WebP başlığından boyut (VP8, VP8L, VP8X) */
export function webpSize(file) {
  const b = fs.readFileSync(file)
  if (b.length < 30 || b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') return null
  const fmt = b.toString('ascii', 12, 16)
  if (fmt === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]
  if (fmt === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
  if (fmt === 'VP8L') {
    const n = b.readUInt32LE(21)
    return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]
  }
  return null
}

// --- İkonlar (satır içi SVG, currentColor) ---------------------------------------------------------------------------------
const P = {
  play: '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" stroke="none"/>',
  film: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10.5 9.5v5l4-2.5z" fill="currentColor"/>',
  down: '<path d="M12 4v12m0 0-5-5m5 5 5-5M5 20h14"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" stroke="none"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  cube: '<path d="M12 3 4 7.5v9L12 21l8-4.5v-9z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/>',
  wave: '<path d="M3 12h3l2-6 4 12 3-9 2 3h4"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  pixel: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" fill="currentColor" stroke="none" opacity=".9"/>',
  texture: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v6M15 9v6M9 15v6"/>',
  fire: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 2 1 3 3 3 3s1-3 0-6z"/>',
  run: '<circle cx="14" cy="4.5" r="2"/><path d="m8 21 3-6 3 2v5M6 11l3-3 4 1 3 4h3M11 15l-1-5"/>',
  ui: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h6M7 17h4"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
  cloud: '<path d="M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  shield: '<path d="M12 3 5 6v6c0 4 3 7.5 7 9 4-1.5 7-5 7-9V6z"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  book: '<path d="M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-5a3 3 0 0 0-3 3"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  github:
    '<path d="M9 19c-4 1.5-4-2-6-2.5M15 21v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.3 4.3 0 0 0-.1-3.2s-1-.3-3.4 1.3a11.6 11.6 0 0 0-6 0C6.8 2.8 5.8 3.1 5.8 3.1a4.3 4.3 0 0 0-.1 3.2A4.6 4.6 0 0 0 4.4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="m12 7.2 1.4 2.9 3.1.4-2.3 2.2.6 3.1-2.8-1.5-2.8 1.5.6-3.1-2.3-2.2 3.1-.4z" fill="currentColor" stroke="none"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  voxel: '<path d="M4 8h8v8H4zM12 8h8v8h-8zM8 4h8v4H8zM4 16h8v4H4z"/>',
  lowpoly: '<path d="M12 3 4 9l8 12 8-12z"/><path d="M4 9h16M12 3 9 9l3 12 3-12z"/>',
  sphere: '<circle cx="12" cy="12" r="8.5"/><ellipse cx="12" cy="12" rx="8.5" ry="3.4"/>',
  real: '<circle cx="12" cy="12" r="8.5"/><path d="M7.6 10.2a4.8 4.8 0 0 1 3.6-3.4" stroke-width="2.4"/><circle cx="12" cy="12" r="8.5" fill="currentColor" opacity=".18" stroke="none"/>',
  chip8: '<rect x="3" y="7" width="18" height="11" rx="4"/><path d="M7 12.5h4M9 10.5v4"/><path d="M15.5 11.5h.01M17.5 13.5h.01" stroke-width="2.6"/>',
  note: '<path d="M9 17V5.5l8-1.8"/><circle cx="6.5" cy="17" r="2.5"/>',
  orchestra: '<path d="M5 20 14.5 10.5M13 5l6 6M11.5 6.5c-2-.5-4 1-4 3.2 0 1.2-.8 2-2 2.3l2.5 2.5 2.5 2.5c.3-1.2 1.1-2 2.3-2 2.2 0 3.7-2 3.2-4z"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/>'
}
const icon = (n) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`

// --- Bölümler (oyunun "level"ları) ---------------------------------------------------------------------------------------------
const LEVELS = [
  ['start', ['Başla', 'Start']],
  ['tell', ['Anlat', 'Describe']],
  ['make', ['Üret', 'Make']],
  ['check', ['Denetle', 'Check']],
  ['ship', ['Teslim et', 'Ship']],
  ['design', ['Tasarla', 'Design']],
  ['web', ['Web + masaüstü', 'Web + desktop']],
  ['free', ['Ücretsiz', 'Free']],
  ['faq', ['SSS', 'FAQ']]
]
const kicker = (n, label) => `<div class="kicker rv">${t([`Bölüm ${n}`, `Level ${n}`], 'span', 'class="lv mono"')}${t(label)}</div>`
const btn = (attrs, label, ic) => `<button type="button" class="chip" ${attrs}>${ic ? icon(ic) : ''}${t(label)}</button>`
const ticks = (list) => `<ul class="ticks">${list.map((p) => `<li>${icon('check')}${t(p)}</li>`).join('')}</ul>`
/** Kısa öz / ayrıntılı metin seçici (bütün stüdyolarda aynı anda değişir, tercih saklanır) */
const depthToggle = () =>
  `<div class="depth" role="group" ${ta('aria-label', ['Açıklama uzunluğu', 'Description length'])}><button type="button" data-depth="short" aria-pressed="true">${t(['Kısa', 'Short'])}</button><button type="button" data-depth="long" aria-pressed="false">${t(['Ayrıntılı', 'Detailed'])}</button></div>`
/** Açıklayıcı canlandırmanın bir bölümünün süresi (saniye; explain.js STEP_SECONDS ile aynı) */
export const EXPLAIN_STEP_SECONDS = 4.2
/** Açıklayıcı canlandırma: tuval, altyazı, bölüm çubuğu ve bölüm listesi (sahneler explain.js'te) */
function explainer(s) {
  const steps = DEEP[s.id].steps
  const sec = String(Math.round(steps.length * EXPLAIN_STEP_SECONDS)).padStart(2, '0')
  return `<div class="explain-wrap">
<div class="explain" data-explain="${s.id}">
<div class="ex-screen"><canvas ${ta('aria-label', [`${s.title[0]}: üretim akışının canlandırması`, `${s.title[1]}: an animation of how it is made`])}></canvas></div>
<div class="ex-cap"><span class="ex-n mono">1/${steps.length}</span><div class="ex-t">${t(steps[0][0], 'b')}${t(steps[0][1])}</div></div>
<div class="ex-bar"><button type="button" class="ex-play" aria-pressed="true" ${ta('aria-label', ['Oynat ya da duraklat', 'Play or pause'])}>${icon('pause')}${icon('play')}</button><div class="ex-segs">${steps
    .map((st, k) => `<button type="button" class="ex-seg" ${ta('aria-label', [`Bölüm ${k + 1}: ${st[0][0]}`, `Part ${k + 1}: ${st[0][1]}`])}><i></i></button>`)
    .join('')}</div><span class="ex-time mono">0:00 / 0:${sec}</span></div>
</div>
<div class="ex-side">
<div class="ex-head">${icon('film')}${t(['Nasıl üretilir', 'How it is made'], 'b')}<span class="mono">${steps.length} ${t(['bölüm', 'parts'])} · 0:${sec}</span></div>
<ol class="ex-steps">${steps.map(([h, b]) => `<li>${t(h, 'b')}${t(b)}</li>`).join('')}</ol>
</div>
</div>`
}
const card = (ic, h, p) => `<div class="card">${ic ? icon(ic) : ''}${t(h, 'b')}${t(p, 'p')}</div>`

// --- Stüdyo sekmeleri ------------------------------------------------------------------------------------------------------------
/** Stüdyoların kısa özü, ayrıntılı metni ve açıklayıcı canlandırmanın bölümleri (bölüm sayısı explain.js SCENES ile aynı) */
const DEEP = {
  '3d': {
    lead: ['Bir satırlık tarif → konsept görsel → denetlenmiş, ölçekli, LOD’lu bir 3B model.', 'A one-line recipe → a concept image → a checked, scaled 3D model with LODs.'],
    more: [
      [
        'Kaliteyi sen seçersin: Proje Kitabı’nda stilize low poly, el boyaması, çizgi film, anime, yarı gerçekçi, gerçekçi PBR, piksel art ya da voksel tarzını işaretlersin; üçgen bütçesi ve doku boyutu her işe uygulanır. Mobil hedefte bütçeler kendiliğinden küçülür.',
        'You choose the quality: tick stylized low poly, hand-painted, cartoon, anime, semi-realistic, realistic PBR, pixel art or voxel in your Project Bible; the triangle budget and texture size apply to every job. For a mobile target the budgets shrink on their own.'
      ],
      [
        'Önce bir konsept görsel üretilir ve yapay zekâ görüşüyle puanlanır; eşiği geçemeyen görsel nedeni yazılarak yeniden üretilir. Model buna bakarak yapılır, Blender gerçek ölçüye getirir, pivotu tabana koyar, UV’yi, açık kenarları ve çarpışmayı ölçer. Yukarıdaki sandık tam bu yoldan geçti: konsept 7,5, model 6,5 puan aldı.',
        'A concept image is made first and scored with AI vision; an image below the threshold is made again with the reason written down. The model is built from it, and Blender brings it to real size, puts the pivot on the base and measures the UVs, open edges and collision. The chest above went exactly this way: the concept scored 7.5, the model 6.5.'
      ]
    ],
    steps: [
      [
        ['Tarif', 'Recipe'],
        ['Asset listesindeki bir satır: ne olduğu, ölçüsü ve tarzı.', 'One row in the asset list: what it is, its size and its style.']
      ],
      [
        ['Konsept görsel', 'Concept image'],
        ['Görsel üretilir ve puanlanır; eşiğin altındaysa yeniden denenir.', 'An image is made and scored; below the threshold it is tried again.']
      ],
      [
        ['3B model', '3D model'],
        ['Görselden model ve PBR haritaları: renk, normal, metal, pürüzlülük.', 'A model and PBR maps from the image: color, normal, metal, roughness.']
      ],
      [
        ['Blender', 'Blender'],
        ['Gerçek ölçü, tabanda pivot, adlandırma ve %50, %25, %12 LOD’lar.', 'Real size, pivot on the base, naming and 50%, 25% and 12% LODs.']
      ],
      [
        ['Denetim ve Unreal', 'Check and Unreal'],
        ['Ölçüler Proje Kitabı’yla karşılaştırılır; geçen model Unreal’a gider.', 'The measures are compared with the Project Bible; a passing model goes to Unreal.']
      ]
    ]
  },
  sfx: {
    lead: ['Tek tıkla oyun sesi: ayarlardan sentezlenir, dört varyasyonla yazılır.', 'Game sounds in one click: synthesized from settings, written with four variations.'],
    more: [
      [
        'Efekt Lab’de her kategori düğmesi yeni bir varyasyon yapar: zarf, perde, dalga, filtre ve efekt düğmeleriyle ince ayar yaparsın. “Claude’a anlat” bir cümleyi (“uzakta boğuk bir top atışı”) ayarlara çevirir. Hiçbir şey indirilmez, ücreti yoktur.',
        'In the SFX Lab each category button makes a new variation: fine-tune it with the envelope, pitch, wave, filter and effect knobs. “Describe it to Claude” turns a sentence (“a muffled cannon in the distance”) into settings. Nothing is downloaded and nothing costs money.'
      ],
      [
        'Gerçekçi efekt ve konuşma için ElevenLabs ya da ComfyUI bağlanır. Her ses yükseklik hedefine getirilir (efektlerde -16 LUFS), baştaki ve sondaki sessizlik kırpılır; Unreal’a ses sınıfı, zayıflama ve eşzamanlılık ayarlarıyla gider.',
        'ElevenLabs or ComfyUI plug in for realistic effects and speech. Every sound is brought to a loudness target (-16 LUFS for effects) and silence is trimmed from both ends; it reaches Unreal with its sound class, attenuation and concurrency settings.'
      ]
    ],
    steps: [
      [
        ['Tarif', 'Recipe'],
        ['Ne duymak istediğini yaz ya da bir kategori seç.', 'Write what you want to hear or pick a category.']
      ],
      [
        ['Katmanlar', 'Layers'],
        ['Gürültü, tını ve zarf birleşip tek sesi oluşturur.', 'Noise, timbre and envelope combine into one sound.']
      ],
      [
        ['Varyasyonlar', 'Variations'],
        ['Aynı tariften dört ayrı çekim: sık çalan ses tekrar etmez.', 'Four takes from one recipe, so a sound played often does not repeat.']
      ],
      [
        ['Ses seviyesi', 'Loudness'],
        ['Hedefe getirilir, kırpılma ve sessizlik temizlenir.', 'Brought to the target; clipping and silence are cleaned up.']
      ],
      [
        ['Unreal', 'Unreal'],
        ['WAV’lar ses sınıfı ve zayıflamayla içe aktarılır.', 'The WAVs are imported with a sound class and attenuation.']
      ]
    ]
  },
  beat: {
    lead: ['Davul ve synth’leri uygulamanın içinde olan bir adım sıralayıcı.', 'A step sequencer whose drums and synths live inside the app.'],
    more: [
      [
        'Davullar (kick, snare, clap, hi-hat, tom, shaker…) ve synth’ler (bas, pluck, klavye, pad, lead) çalarken üretilir. Her satırın seviye, akort ve sönüm ayarı vardır; Shift ile vurgulu adım, sağ tıkla vuruş gücü.',
        'The drums (kick, snare, clap, hi-hat, tom, shaker…) and synths (bass, pluck, keys, pad, lead) are made as they play. Every row has level, tune and decay; Shift-click for an accent, right-click for how hard it hits.'
      ],
      [
        'Bas ve ezgi ızgarası bir gama kilitlidir, yani her nota uyar. Yapay zekâ davul, bas ve ezgiyi birlikte yazabilir; döngü dikişsiz kesilir ve Ses Stüdyosu’nda doğrudan bir kanala gider.',
        'The bass and melody grid is locked to a scale, so every note fits. AI can write drums, bass and melody together; the loop is cut without a seam and goes straight onto a Sound Studio track.'
      ]
    ],
    steps: [
      [
        ['Adımlar', 'Steps'],
        ['Her kare bir on altılık nota: tıkla, aç, kapat.', 'Each cell is a 16th note: click to switch it on or off.']
      ],
      [
        ['Groove', 'Groove'],
        ['Vuruş gücü ve swing ritme insan dokunuşu katar.', 'Velocity and swing give the rhythm a human feel.']
      ],
      [
        ['Katmanlar', 'Layers'],
        ['Davulun üstüne gama kilitli bas ve ezgi.', 'Scale-locked bass and melody on top of the drums.']
      ],
      [
        ['Miks', 'Mix'],
        ['Döngü WAV olarak yazılır ve miksa eklenir.', 'The loop is written as a WAV and added to the mix.']
      ]
    ]
  },
  music: {
    lead: ['Oyun müziği uygulamada bestelenir: 8-bit’ten orkestraya, uyarlanabilir katmanlarla.', 'Game music is composed in the app: from 8-bit to orchestral, with adaptive layers.'],
    more: [
      [
        'Müzik Odası akorları, ezgiyi, ostinatoları, bas hattını ve davulları yazar, sonra sentezlenmiş orkestra sesleriyle çalar: yaylılar, bakır üflemeliler, koro, piyano, arp, flüt, taiko ve timpani, hepsi bir konser salonunda. Giriş, menü, keşif, savaş, boss, gerilim, zafer ve yenilgi için sekiz rol vardır.',
        'The Music Room writes the chords, tune, ostinatos, bass line and drums, then plays them with synthesized orchestral sounds: strings, brass, choir, piano, harp, flute, taiko and timpani, all in a concert hall. There are eight roles: intro, menu, exploration, battle, boss, tension, victory and defeat.'
      ],
      [
        'Her parça -18 LUFS’a getirilir, döngüler dikişsiz kapanır (salonun yankısı başa taşınır). Aynı temadan Keşif, Gerilim ve Savaş katmanları çıkar; Unreal’a tek bir MetaSound olarak gider ve oyunda “State” parametresiyle aralarında geçiş yapılır. Şarkı için ACE-Step gibi yerel modeller de bağlanabilir.',
        'Every cue is brought to -18 LUFS and loops close without a seam (the hall’s tail is carried to the start). One theme gives Exploration, Tension and Battle layers; they reach Unreal as one MetaSound and the game cross-fades between them with a “State” parameter. Local models such as ACE-Step can be connected for songs.'
      ]
    ],
    steps: [
      [
        ['Sahne', 'Scene'],
        ['Rol ve ruh hali seçilir ya da bir cümleyle anlatılır.', 'Pick a role and mood, or describe it in a sentence.']
      ],
      [
        ['Armoni ve ezgi', 'Harmony and tune'],
        ['Moda uygun akorlar, üstüne ezgi yazılır.', 'Chords that fit the mode, with a tune on top.']
      ],
      [
        ['Orkestrasyon', 'Orchestration'],
        ['Yaylılar, piyano, davullar ve ezgi katman katman girer.', 'Strings, piano, drums and the tune come in layer by layer.']
      ],
      [
        ['Ses seviyesi', 'Loudness'],
        ['-18 LUFS, tepeler -1 dBFS altında.', '-18 LUFS, peaks below -1 dBFS.']
      ],
      [
        ['Unreal', 'Unreal'],
        ['Katmanlar tek MetaSound: oyun gerildikçe değişir.', 'The layers become one MetaSound that changes as the game heats up.']
      ]
    ]
  },
  pixel: {
    lead: ['Elle çiz, yapay zekâya çizdir ya da bir görseli piksele çevir.', 'Draw by hand, let AI draw, or turn a picture into pixels.'],
    more: [
      [
        'Boyutlar 16×16’dan 256×256’ya kadar: 16×16 cesur siluetli 8-bit görünüm, 32×32 16-bit, 64 ve üstü 3–4 tonlu ayrıntı, 96 ve üstü illüstrasyona yakın HD piksel art. PICO-8, Sweetie 16, Endesga 32 ve Game Boy paletleri hazır; Claude kontur, ışık ve gölge rampalarıyla yeni palet de kurar.',
        'Sizes go from 16×16 to 256×256: 16×16 is an 8-bit look with a bold silhouette, 32×32 is 16-bit, 64 and up has 3–4 tones per material and 96 and up is HD pixel art close to an illustration. PICO-8, Sweetie 16, Endesga 32 and Game Boy palettes are ready; Claude can also build a palette with outline, highlight and shading ramps.'
      ],
      [
        'Pixel-perfect kalem, dama ve gölgelendirme fırçaları, ayna, soğan zarı ve kare süreleri var. Dışa aktarım: 16 kata kadar bulanıklaşmadan büyütülmüş sprite sheet, Godot, Phaser ve Unity’nin okuduğu Aseprite düzeninde JSON, döngülü GIF.',
        'There is a pixel-perfect pencil, dither and shading brushes, mirror, onion skin and frame durations. Export: a sprite sheet scaled up to 16× without blur, JSON in the Aseprite layout that Godot, Phaser and Unity read, and a looping GIF.'
      ]
    ],
    steps: [
      [
        ['Tarif', 'Recipe'],
        ['Boyut, palet ve ne çizileceği.', 'Size, palette and what to draw.']
      ],
      [
        ['Palet', 'Palette'],
        ['Gölgeden ışığa ton rampası ve kontur rengi.', 'A shadow-to-light ramp and an outline color.']
      ],
      [
        ['Piksel piksel', 'Pixel by pixel'],
        ['Izgara senin paletinle dolar, sonra kontur eklenir.', 'The grid fills in your palette, then the outline is added.']
      ],
      [
        ['Animasyon', 'Animation'],
        ['Kareler, süreleri ve etiketleri.', 'Frames, their durations and tags.']
      ],
      [
        ['Dışa aktar', 'Export'],
        ['Sprite sheet, Aseprite JSON ve GIF.', 'Sprite sheet, Aseprite JSON and GIF.']
      ]
    ]
  },
  texture: {
    lead: ['Dikişsiz PBR dokular: renk, normal, ORM ve yükseklik haritaları tek tıkla.', 'Seamless PBR textures: color, normal, ORM and height maps in one click.'],
    more: [
      [
        'On iki hazır başlangıç (taş duvar, tuğla, arnavut kaldırımı, toprak, kum, kayalık, ahşap, mermer, karo, paslı metal, kumaş, lav) ve desen, renk rampası, yerleşim ve yüzey düğmeleri. Her desen döşemenin kenarında birebir tekrar eden gürültüden kurulur, bu yüzden dikiş görünmez.',
        'Twelve starters (stone wall, brick, cobblestone, soil, sand, cliff, wood, marble, tiles, rusty metal, fabric, lava) and knobs for the pattern, color ramp, layout and surface. Every pattern is built from noise that repeats exactly at the tile’s edge, so no seam shows.'
      ],
      [
        'Önizleme küre, küp ya da zemin üstünde ışıkla döner; döşeme görünümü tekrarı ele verir. 512, 1024 ya da 2048 piksel; Unreal için DirectX, Unity, Godot ve Blender için OpenGL normal biçimi. Unreal’da malzeme örneği olarak kurulur.',
        'The preview turns a sphere, cube or floor under light; the tiling view gives away any repeat. 512, 1024 or 2048 pixels; DirectX normals for Unreal, OpenGL for Unity, Godot and Blender. In Unreal it is set up as a material instance.'
      ]
    ],
    steps: [
      [
        ['Malzeme', 'Material'],
        ['Bir başlangıç seç ya da yüzeyi anlat.', 'Pick a starter or describe the surface.']
      ],
      [
        ['Yükseklik', 'Height'],
        ['Gürültü oktavları katman katman ayrıntı ekler.', 'Noise octaves add detail layer by layer.']
      ],
      [
        ['Haritalar', 'Maps'],
        ['Renk, normal, ORM ve yükseklik çıkarılır.', 'Color, normal, ORM and height are derived.']
      ],
      [
        ['Döşeme', 'Tiling'],
        ['Kenarlar birbirine oturur: dikiş yok.', 'The edges meet: no seam.']
      ],
      [
        ['Unreal', 'Unreal'],
        ['Dokular ve malzeme örneği kurulur.', 'The textures and a material instance are set up.']
      ]
    ]
  },
  vfx: {
    lead: ['Parçacık efektleri flipbook atlası olur, Unreal’da Niagara sistemi kurulur.', 'Particle effects become flipbook atlases, set up as a Niagara system in Unreal.'],
    more: [
      [
        'Kıvılcım, patlama, alev, duman, büyü, iyileştirme aurası, şok dalgası, vuruş, kan, zehir, portal ve toz için on iki başlangıç. Küçük bir parçacık simülasyonu her kareyi çizer; aynı ayar ve tohum her zaman aynı atlası verir.',
        'Twelve starters for sparks, explosions, flames, smoke, magic, heal auras, shockwaves, hits, blood, poison, portals and dust. A small particle simulation draws every frame; the same settings and seed always give the same atlas.'
      ],
      [
        'Tek seferlik ya da dikişsiz döngü, ışık (additive) ya da madde (translucent). Yayım, hareket ve görünüm düğmeleri; 4×4’ten 8×8’e ızgara. Unreal’da doku, satır ve sütunları dolu bir malzeme örneği ve seçtiğin yayıcı şablonuyla bir Niagara sistemi oluşur.',
        'One-shot or seamless loop, light (additive) or matter (translucent). Emission, motion and look knobs; a grid from 4×4 to 8×8. In Unreal you get the texture, a material instance with the rows and columns filled in and a Niagara system with the emitter template you chose.'
      ]
    ],
    steps: [
      [
        ['Efekt', 'Effect'],
        ['Başlangıç seç ya da efekti anlat.', 'Pick a starter or describe the effect.']
      ],
      [
        ['Simülasyon', 'Simulation'],
        ['Yerçekimi, renk ve boy eğrileriyle parçacıklar.', 'Particles with gravity, color and size curves.']
      ],
      [
        ['Atlas', 'Atlas'],
        ['Kareler satır satır tek dokuya yazılır.', 'The frames are written row by row into one texture.']
      ],
      [
        ['Unreal', 'Unreal'],
        ['Doku, malzeme örneği ve Niagara sistemi.', 'Texture, material instance and Niagara system.']
      ]
    ]
  },
  anim: {
    lead: ['Metinden insan hareketi; Unreal’da hazır animasyon sistemleri.', 'Human motion from text; ready animation systems in Unreal.'],
    more: [
      [
        'NVIDIA Kimodo GPU’nda yerel olarak çalışır. Klipler UE5 Manny kemik adlarına çevrilir, kök hareketi Blender’da düzenlenir ve karakterine Unreal’da hedeflenir. Döngüler sol ayak basışından sol ayak basışına kesilir, kalan dikiş hatası klibe yayılır.',
        'NVIDIA Kimodo runs locally on your GPU. Clips are renamed to UE5 Manny bones, root motion is set up in Blender and they are retargeted to your character in Unreal. Loops are cut from left-foot plant to left-foot plant and the remaining seam error is spread across the clip.'
      ],
      [
        'Sistemler sekmesi tek sekans, Montage, Blend Space 1D ve 2D, zıplama durum makinesi, Aim Offset ve 26 klipli Motion Matching kurar. Gerçek hız ve yön ölçülüp Blend Space’e yazılır; ayak kayması, zemine girme ve titreme denetlenir, kötü klip yeni tohumla yeniden üretilir.',
        'The Systems tab builds a single sequence, Montage, Blend Space 1D and 2D, a jump state machine, Aim Offset and 26-clip Motion Matching. Real speed and direction are measured and written into the Blend Space; foot sliding, floor penetration and jitter are checked, and a bad clip is made again with a new seed.'
      ]
    ],
    steps: [
      [
        ['Hareket tarifi', 'Motion recipe'],
        ['Hareketi yaz; döngü, yerinde ya da serbest kök.', 'Write the motion; loop, in place or raw root.']
      ],
      [
        ['Pozlar', 'Poses'],
        ['Geçişlerin ilk ve son kareleri komşu klibe kilitlenir.', 'Transitions have their first and last frames locked to the next clip.']
      ],
      [
        ['Döngü', 'Loop'],
        ['Ayak basışından ayak basışına dikişsiz kesim.', 'A seamless cut from footfall to footfall.']
      ],
      [
        ['Blend Space', 'Blend Space'],
        ['Ölçülen hızlarla bekle, yürü, koş.', 'Idle, walk and run at measured speeds.']
      ],
      [
        ['Unreal', 'Unreal'],
        ['Klipler, Blend Space ve senkron işaretleri.', 'Clips, Blend Space and sync markers.']
      ]
    ]
  },
  ui: {
    lead: ['Arayüzün görünüşü, hareketi ve sesi tek bir tema olarak.', 'How your interface looks, moves and sounds, as one theme.'],
    more: [
      [
        'Fantastik altın, bilimkurgu neon, sade modern, pastel, karanlık korku ve retro piksel başlangıçları. Renkler, düğme ve panel biçimi (düz, eğimli, cam, çizgi, piksel), köşe, kenar, parlama ve gölge; okunabilirlik çizgisi kontrast düşükse uyarır.',
        'Fantasy gold, sci-fi neon, clean modern, cozy pastel, dark horror and retro pixel starters. Colors, button and panel shape (flat, bevel, glass, outline, pixel), corner, border, glow and shadow; the readability line warns when the contrast is low.'
      ],
      [
        'On iki arayüz sesi aynı tınıdan yapılır (cam, ahşap, dijital, yumuşak, metal ya da 8-bit), böylece set birbirine yakışır. Canlı menü klavye ve gamepad gibi gezilir. Unreal’a 9-slice fırçalarıyla arayüz dokuları, SC_UI sesleri ve sesleri bağlanmış Slate stilleri olarak gider.',
        'Twelve UI sounds are made from one timbre (glass, wood, digital, soft, metal or 8-bit), so the set belongs together. The live menu can be driven like a keyboard or gamepad. It reaches Unreal as UI textures with 9-slice brushes, SC_UI sounds and Slate styles with the sounds linked.'
      ]
    ],
    steps: [
      [
        ['Tema', 'Theme'],
        ['Bir başlangıç seç ya da oyununu anlat.', 'Pick a starter or describe your game.']
      ],
      [
        ['9-slice', '9-slice'],
        ['Köşeler sabit kalır, kenarlar her boya esner.', 'The corners stay fixed, the edges stretch to any size.']
      ],
      [
        ['Durumlar', 'States'],
        ['Normal, üzerinde, basılı ve kapalı.', 'Normal, hover, pressed and disabled.']
      ],
      [
        ['Sesler', 'Sounds'],
        ['On iki olay, hepsi aynı tınıdan.', 'Twelve events, all from the same timbre.']
      ],
      [
        ['Unreal', 'Unreal'],
        ['Dokular, fırçalar, sesler ve Slate stilleri.', 'Textures, brushes, sounds and Slate styles.']
      ]
    ]
  }
}

const STUDIOS = [
  {
    id: '3d',
    icon: 'cube',
    tab: ['3B model', '3D model'],
    title: ['3B model ve kitler', '3D models and kits'],
    text: [
      'Metinden ya da görselden 3B model: Meshy, ComfyUI (TRELLIS.2, Hunyuan3D…) ya da kendi arka ucun. Blender arka planda temizler, ölçekler, adlandırır ve LOD’ları çıkarır; Unreal’a statik mesh, malzeme ve çarpışmayla gider.',
      'A 3D model from text or an image: Meshy, ComfyUI (TRELLIS.2, Hunyuan3D…) or your own backend. Blender cleans, scales and names it in the background and makes the LODs; it reaches Unreal as a static mesh with materials and collision.'
    ],
    points: [
      ['Karakterler Meshy rig’iyle ve UE5 Manny/Quinn adlandırmasıyla', 'Characters with a Meshy rig and UE5 Manny/Quinn naming'],
      ['Modüler kitler ve araçlar: parçalar, soketler, hasar', 'Modular kits and vehicles: parts, sockets, damage'],
      [
        'Vitrindeki modelleri AssetForge, Meshy ile üretti; beş kalite basamağı tarayıcında hesaplanıyor',
        'AssetForge made the models here with Meshy; the five quality levels are computed in your browser'
      ]
    ],
    shot: null
  },
  {
    id: 'sfx',
    icon: 'wave',
    tab: ['Ses efekti', 'Sound effects'],
    title: ['Efekt Lab ve Ses Stüdyosu', 'SFX Lab and Sound Studio'],
    text: [
      'Ayarlardan retro oyun ses efektleri: her kategori için tek tık, varyasyon setleri ve ses bankası. Metinden efekt ve konuşma için ElevenLabs ya da ComfyUI bağlanır; motor sesi devir katmanlı bir MetaSound olarak kurulur.',
      'Retro game sound effects from presets: one click per category, variation sets and a sound bank. ElevenLabs or ComfyUI plug in for effects and speech from text; an engine sound is set up as a MetaSound with RPM layers.'
    ],
    points: [
      ['Ortam Sesi: yağmur, rüzgâr, ateş, kuşlar, okyanus… katmanlı dikişsiz döngüler', 'Ambience: rain, wind, fire, birds, ocean… layered seamless loops'],
      ['Ses Stüdyosu: müzik, ortam, efekt ve konuşma için çok kanallı mikser', 'Sound Studio: a multitrack mixer for music, ambience, effects and voice'],
      ['Pedlere bas: her ses o an tarayıcında sentezleniyor', 'Hit the pads: every sound is synthesized in your browser right now']
    ],
    shot: 'sfxlab'
  },
  {
    id: 'beat',
    icon: 'grid',
    tab: ['Ritim', 'Beats'],
    title: ['Ritim Makinesi', 'Beat Maker'],
    text: [
      'Yerleşik davul ve synth’lerle adım sıralayıcı; gamı kilitli melodi ve yapay zekâ önerileri. Döngüler doğrudan Ses Stüdyosu’ndaki miksa gider.',
      'A step sequencer with built-in drums and synths; scale-locked melodies and AI suggestions. Loops go straight into the mix in Sound Studio.'
    ],
    points: [
      ['Kutulara tıkla, çal düğmesine bas', 'Click the cells, press play'],
      ['Hazır kalıplar: dört vuruş, breakbeat, yarım tempo', 'Presets: four on the floor, breakbeat, half time']
    ],
    shot: 'beatmaker'
  },
  {
    id: 'music',
    icon: 'music',
    tab: ['Müzik', 'Music'],
    title: ['Müzik Odası', 'Music Room'],
    text: [
      'Menü, keşif, savaş, boss ve zafer müzikleri uygulamada bestelenir. Dikişsiz döngüler ve uyarlanabilir katmanlar Unreal’a tek bir MetaSound olarak gider: oyun gerildikçe yeni katman girer.',
      'Menu, exploration, combat, boss and victory music is composed in the app. Seamless loops and adaptive layers reach Unreal as a single MetaSound: as the game heats up, a new layer comes in.'
    ],
    points: [
      ['Bu sayfanın müziği de uyarlanabilir: bölümler ilerledikçe katman eklenir', 'This page’s music is adaptive too: layers come in as the levels go on'],
      ['ACE-Step gibi yerel modellerle şarkı da üretebilirsin', 'You can also make songs with local models such as ACE-Step']
    ],
    shot: 'music'
  },
  {
    id: 'pixel',
    icon: 'pixel',
    tab: ['Piksel', 'Pixel'],
    title: ['Piksel Atölyesi', 'Pixel Studio'],
    text: [
      'Paletler, dama ve gölgelendirme fırçaları, pixel-perfect çizgi, otomatik kontur, kare süreleri ve etiketlerle sprite ve animasyon. Yapay zekâ ızgarayı senin paletinle piksel piksel çizip canlandırabilir. Sprite sheet, Aseprite JSON ve GIF olarak dışa aktarır.',
      'Sprites and animation with palettes, dither and shading brushes, pixel-perfect lines, automatic outlines, frame durations and tags. AI can draw the grid pixel by pixel in your palette and animate it. Exports a sprite sheet, Aseprite JSON and GIF.'
    ],
    points: [
      ['Bekle, yürü, saldır: kareleri alttaki sprite sheet’te gör', 'Idle, walk, attack: see the frames in the sprite sheet below'],
      ['Paleti değiştir: aynı sprite yeni bir renk takımıyla', 'Swap the palette: the same sprite in a new colorway']
    ],
    shot: 'pixel-ai'
  },
  {
    id: 'texture',
    icon: 'texture',
    tab: ['Doku', 'Textures'],
    title: ['Doku Lab', 'Texture Lab'],
    text: [
      'Ayarlardan dikişsiz PBR dokular: tuğla, taş, ahşap, kum, metal, çimen… Kenarlar birbirine oturur, normal haritası çıkarılır, ışıkla denenir ve Unreal’a malzeme örneği olarak gider.',
      'Seamless PBR textures from presets: brick, stone, wood, sand, metal, grass… The edges meet, a normal map is derived, it is tried under light and it reaches Unreal as a material instance.'
    ],
    points: [
      ['Soldaki dört kopya kesintisiz birleşiyor: dikiş yok', 'The four copies on the left join without a seam'],
      ['Zar at: aynı ayarla yeni bir varyasyon', 'Roll the dice: a new variation with the same preset']
    ],
    shot: 'texture'
  },
  {
    id: 'vfx',
    icon: 'fire',
    tab: ['VFX', 'VFX'],
    title: ['VFX Lab', 'VFX Lab'],
    text: [
      'Ateş, duman, kıvılcım, büyü ve patlama dikişsiz flipbook atlası olarak üretilir; tek tıkla Unreal’da doku, malzeme ve Niagara sistemi kurulur.',
      'Fire, smoke, sparks, magic and explosions are made as seamless flipbook atlases; one click sets up the texture, material and Niagara system in Unreal.'
    ],
    points: [
      ['Alttaki şerit canlı bir flipbook: kareler o an yakalanıyor', 'The strip below is a live flipbook: frames are captured as you watch'],
      ['Mobil hedef için atlas boyutu ve parçacık bütçesi ayrı', 'Separate atlas size and particle budget for a mobile target']
    ],
    shot: 'vfx'
  },
  {
    id: 'anim',
    icon: 'run',
    tab: ['Animasyon', 'Animation'],
    title: ['Animasyon Stüdyosu', 'Animation Studio'],
    text: [
      'NVIDIA Kimodo ile metinden hareket; ayak basışından ayak basışına kesilen dikişsiz döngüler. Unreal’da Blend Space, Montage, Aim Offset, zıplama durum makinesi ve Motion Matching kurulur.',
      'Motion from text with NVIDIA Kimodo; seamless loops cut from footfall to footfall. Blend Space, Montage, Aim Offset, a jump state machine and Motion Matching are set up in Unreal.'
    ],
    points: [
      ['Kaydırıcı bir Blend Space: bekle, yürü ve koş arasında yumuşak geçiş', 'The slider is a Blend Space: a smooth blend between idle, walk and run'],
      ['Zıpla bir Montage gibi oynar, sonra döngüye döner', 'Jump plays like a Montage, then returns to the loop']
    ],
    shot: 'anim'
  },
  {
    id: 'ui',
    icon: 'ui',
    tab: ['Arayüz', 'Game UI'],
    title: ['Arayüz Stüdyosu', 'UI Studio'],
    text: [
      'Eksiksiz bir oyun arayüzü teması: renkler, 9-slice düğme ve paneller, hareket, uyumlu bir arayüz ses seti ve oynanabilir canlı bir menü. Unreal’a doku, ses ve Slate stilleri olarak gider.',
      'A complete game UI theme: colors, 9-slice buttons and panels, motion, a matching UI sound set and a live playable menu. It reaches Unreal as textures, sounds and Slate styles.'
    ],
    points: [
      ['Temayı değiştir, düğmelerin üzerine gel ve tıkla', 'Switch the theme, hover the buttons and click'],
      ['Mobil hedefte dokunmaya uygun boyutlar', 'Touch-friendly sizes for a mobile target']
    ],
    shot: 'uistudio'
  }
]

const chips = (list, attr) => list.map(([k, l]) => btn(`data-${attr}="${k}"`, l)).join('')

/** Kalite skalası: kaydırıcı + tıklanabilir basamaklar (ikon, ad, alt bilgi); alt bilgiyi betik doldurur */
const qscale = (id, input, value, stops) => `<div class="qscale" data-for="${id}" style="--n:${stops.length}">
<div class="qs-head">${t(['Kalite', 'Quality'], 'b')}${t(['Aynı asset, istediğin seviyede: kaydır ya da bir basamağa tıkla', 'Same asset, at the level you want: slide or pick a step'], 'span')}</div>
<div class="qs-track"><input type="range" id="${input}" min="0" max="${stops.length - 1}" step="1" value="${value}" ${ta('aria-label', ['Kalite seviyesi', 'Quality level'])}><i class="qs-fill"></i></div>
<div class="qs-stops">${stops.map(([ic, name, sub], k) => `<button type="button" data-q="${k}">${icon(ic)}${t(name, 'b')}${t(sub, 'small', `class="mono" data-qsub="${k}"`)}</button>`).join('')}</div>
</div>`

/** Her stüdyonun canlı demo alanı */
function demo(id) {
  if (id === '3d')
    return `<div class="stage q3d" id="q3d"><canvas id="viewer" ${ta('aria-label', ['Döndürülebilir 3B model vitrini: kalite skalası', 'Rotatable 3D model showcase: quality scale'])}></canvas>
<div class="q-badge" aria-live="polite"><b id="qName">${t(['Gerçekçi', 'Realistic'])}</b><span id="qSpec"></span></div>
<div class="stage-hud"><span class="mono"><b id="tris">0</b> <span id="trisUnit">${t(['üçgen', 'triangles'])}</span></span></div>
<div class="stage-load" id="qLoad">${t(['Model dövülüyor…', 'Forging the model…'])}</div>
<div class="stage-note">${t(['AssetForge + Meshy ile üretildi', 'Made with AssetForge + Meshy'])}</div></div>
${qscale('q3d', 'quality', 4, [
  ['pixel', ['Piksel sanat', 'Pixel art'], ['2B sprite', '2D sprite']],
  ['voxel', ['Voksel', 'Voxel'], ['küp küp', 'cube by cube']],
  ['lowpoly', ['Low poly', 'Low poly'], ['düz renk', 'flat color']],
  ['sphere', ['Orta', 'Mid poly'], ['basit doku', 'simple texture']],
  ['real', ['Gerçekçi', 'Realistic'], ['tam PBR', 'full PBR']]
])}
<div class="row" id="assets">${chips(
      [
        ['chest', ['Hazine sandığı', 'Treasure chest']],
        ['anvil', ['Örs', 'Anvil']],
        ['barrel', ['Fıçı', 'Barrel']],
        ['shield', ['Kalkan', 'Shield']]
      ],
      'asset'
    )}<button type="button" class="chip alt" id="wire" aria-pressed="false">${icon('grid')}${t(['Tel çerçeve', 'Wireframe'])}</button></div>`
  if (id === 'sfx')
    return `<div class="stage short"><canvas id="scope" ${ta('aria-label', ['Ses dalgası', 'Waveform'])}></canvas></div>
<div class="pads">${[
      ['laser', ['Lazer', 'Laser']],
      ['coin', ['Para', 'Coin']],
      ['jump', ['Zıplama', 'Jump']],
      ['boom', ['Patlama', 'Explosion']],
      ['sword', ['Kılıç', 'Sword']],
      ['magic', ['Büyü', 'Magic']],
      ['power', ['Güçlenme', 'Power-up']],
      ['fire', ['Ateş', 'Fire']]
    ]
      .map(([k, l], i) => `<button type="button" class="pad" data-sfx="${k}"><span class="mono">${['Q', 'W', 'E', 'R', 'A', 'S', 'D', 'F'][i]}</span>${t(l, 'b')}</button>`)
      .join('')}</div>`
  if (id === 'beat')
    return `<div class="beat" id="beat"></div>
<div class="row"><button type="button" class="chip hot" id="beatPlay">${icon('play')}${t(['Çal', 'Play'], 'span', 'id="beatLabel"')}</button>${chips(
      [
        ['four', ['Dört vuruş', 'Four on the floor']],
        ['break', ['Breakbeat', 'Breakbeat']],
        ['half', ['Yarım tempo', 'Half time']],
        ['clear', ['Temizle', 'Clear']]
      ],
      'beat'
    )}</div>`
  if (id === 'music')
    return `<div class="stage short mstage"><canvas id="bars" ${ta('aria-label', ['Frekans çubukları', 'Frequency bars'])}></canvas><div class="q-badge"><b id="mName">${t(['Synth', 'Synth'])}</b><span id="mSpec"></span></div></div>
${qscale('music', 'mstyle', 2, [
  ['chip8', ['8-bit', '8-bit'], ['kare dalga', 'square waves']],
  ['note', ['Basit notalar', 'Simple notes'], ['müzik kutusu', 'music box']],
  ['wave', ['Synth', 'Synth'], ['katmanlı', 'layered']],
  ['orchestra', ['Gerçekçi', 'Realistic'], ['yaylılar, piyano', 'strings, piano']]
])}
<div class="layers" id="mlayers">${[
      ['Pad', 'Pad'],
      ['Arpej', 'Arpeggio'],
      ['Davul ve bas', 'Drums and bass'],
      ['Ezgi', 'Lead']
    ]
      .map((l, i) => `<span data-layer="${i}">${t(l)}</span>`)
      .join('')}</div>
<div class="row"><button type="button" class="chip hot" id="mplay">${icon('play')}${t(['Müziği çal', 'Play music'], 'span', 'id="mplayLabel"')}</button>${chips(
      [
        [0, ['Menü', 'Menu']],
        [1, ['Keşif', 'Explore']],
        [2, ['Gerilim', 'Tension']],
        [3, ['Savaş', 'Combat']]
      ],
      'mlevel'
    )}</div>`
  if (id === 'pixel')
    return `<div class="stage pix"><canvas id="pixel" ${ta('aria-label', ['Canlanan piksel şövalye', 'Animated pixel knight'])}></canvas></div>
<canvas id="sheet" class="sheet" aria-hidden="true"></canvas>
<div class="row">${chips(
      [
        ['idle', ['Bekle', 'Idle']],
        ['walk', ['Yürü', 'Walk']],
        ['attack', ['Saldır', 'Attack']]
      ],
      'anim'
    )}<button type="button" class="chip alt" id="palette">${icon('spark')}${t(['Palet değiştir', 'Swap palette'])}</button></div>`
  if (id === 'texture')
    return `<div class="tex"><canvas id="tex" ${ta('aria-label', ['Dört kez döşenmiş dikişsiz doku', 'A seamless texture tiled four times'])}></canvas>
<div class="tex-side"><figure><canvas id="sphere"></canvas>${t(['Işıkla önizleme', 'Lit preview'], 'figcaption')}</figure><figure><canvas id="normal"></canvas>${t(['Normal haritası', 'Normal map'], 'figcaption')}</figure></div></div>
<div class="row">${chips(
      [
        ['brick', ['Tuğla', 'Brick']],
        ['stone', ['Taş', 'Stone']],
        ['wood', ['Ahşap', 'Wood']],
        ['sand', ['Kum', 'Sand']],
        ['metal', ['Metal', 'Metal']],
        ['grass', ['Çimen', 'Grass']]
      ],
      'tex'
    )}<button type="button" class="chip alt" id="reroll">${icon('dice')}${t(['Zar at', 'Roll'])}</button></div>`
  if (id === 'vfx')
    return `<div class="stage vfx"><canvas id="vfx" ${ta('aria-label', ['Parçacık efekti', 'Particle effect'])}></canvas></div>
<canvas id="strip" class="sheet" aria-hidden="true"></canvas>
<div class="row">${chips(
      [
        ['fire', ['Ateş', 'Fire']],
        ['smoke', ['Duman', 'Smoke']],
        ['sparks', ['Kıvılcım', 'Sparks']],
        ['magic', ['Büyü', 'Magic']],
        ['explosion', ['Patlama', 'Explosion']]
      ],
      'vfx'
    )}</div>`
  if (id === 'anim')
    return `<div class="stage"><canvas id="anim" ${ta('aria-label', ['Yürüyüp koşan manken', 'A walking and running mannequin'])}></canvas></div>
<div class="blend"><div class="blend-labels">${t(['Bekle', 'Idle'])}${t(['Yürü', 'Walk'])}${t(['Koş', 'Run'])}</div>
<input type="range" id="speed" min="0" max="100" value="50" ${ta('aria-label', ['Hız (Blend Space)', 'Speed (Blend Space)'])}></div>
<div class="row"><button type="button" class="chip hot" id="jump">${icon('arrow')}${t(['Zıpla', 'Jump'])}</button></div>`
  return `<div class="gameui" id="gameui" data-theme="fantasy">
<div class="gu-top"><div class="gu-bars"><div class="gu-bar hp"><i></i></div><div class="gu-bar mp"><i></i></div></div><span class="gu-gold">${icon('coin')}<b class="mono" id="guGold">1250</b></span></div>
<div class="gu-panel"><div class="gu-title">${t(['Kayıp Örs', 'The Lost Anvil'])}</div>
<button type="button" class="gu-btn" data-gu="play">${t(['Oyna', 'Play'])}</button><button type="button" class="gu-btn" data-gu="opt">${t(['Ayarlar', 'Settings'])}</button><button type="button" class="gu-btn" data-gu="quit">${t(['Çıkış', 'Quit'])}</button></div>
<div class="gu-slots"><span>${icon('fire')}</span><span>${icon('shield')}</span><span>${icon('bolt')}</span><span>${icon('coin')}</span></div></div>
<div class="row">${chips(
    [
      ['fantasy', ['Fantastik', 'Fantasy']],
      ['scifi', ['Bilimkurgu', 'Sci-fi']],
      ['retro', ['Retro', 'Retro']]
    ],
    'theme'
  )}</div>`
}

const FAQ = [
  [
    ['AssetForge gerçekten ücretsiz mi?', 'Is AssetForge really free?'],
    [
      'Evet. Açık kaynaklıdır (AGPL-3.0) ve ticari oyun yapan stüdyolar dahil herkes için ücretsizdir. Kullandığın yapay zekâ servisi ücretliyse ücretini o servise ödersin; yerel modellerle ve uygulamanın kendi stüdyolarıyla hiç ücret ödemeden çalışabilirsin.',
      'Yes. It is open source (AGPL-3.0) and free for everyone, including studios making commercial games. If an AI service you use is paid, you pay that service; with local models and the app’s own studios you can work without paying anything.'
    ]
  ],
  [
    ['Ürettiğim asset’ler kimin?', 'Who owns the assets I make?'],
    [
      'Senin. Asset’leri, onları üreten yapay zekâ servislerinin koşullarına göre kullanırsın. Ticari lisans yalnızca AssetForge’un kodunu kapalı kaynaklı bir ürüne koymak istersen gerekir.',
      'You do. You use them under the terms of the AI services that made them. A commercial license is only needed if you want to put AssetForge’s code into a closed-source product.'
    ]
  ],
  [
    ['Hesapsız ne kadar kullanabilirim?', 'How much can I use it without an account?'],
    [
      'Gezinmek, düzenlemek ve kaydetmek sınırsız. Masaüstü uygulamasında 10 ücretsiz deneme hakkın var: bir yapay zekâ isteği ya da bir üretim başlatmak bir hak sayılır, başarısız olan geri verilir. Web’de hesapsız denerken bu tarayıcıda 1 proje tutulur. Haklar bitince ücretsiz bir hesapla sınırsız devam edersin.',
      'Browsing, editing and saving are unlimited. The desktop app gives you 10 free tries: one AI request or one production start counts as a try, and a failed one is given back. On the web, trying without an account keeps 1 project in that browser. When the tries run out, a free account lets you continue without limits.'
    ]
  ],
  [
    ['Hangi bilgisayarda çalışır?', 'Which computers does it run on?'],
    [
      'Masaüstü uygulaması Windows 10 ve 11’de çalışır. Web sürümü her tarayıcıda açılır: Mac, Linux, tablet ya da telefonda tasarlayıp üretimi Windows bilgisayarına gönderebilirsin.',
      'The desktop app runs on Windows 10 and 11. The web version opens in any browser: design on a Mac, Linux, a tablet or a phone and send production to your Windows PC.'
    ]
  ],
  [
    ['Yapay zekâ anahtarı gerekir mi?', 'Do I need an AI key?'],
    [
      'Doku, VFX, efekt, ritim, ortam sesi ve müzik stüdyoları anahtar istemez. Yapay zekâ için kendi anahtarlarını (Claude, OpenAI uyumlu servisler, Meshy, ElevenLabs…) ya da Ollama, LM Studio gibi yerel modelleri kullanırsın; Claude Code veya Codex aboneliğin varsa anahtarsız da çalışır.',
      'The texture, VFX, effects, beat, ambience and music studios need no key. For AI you use your own keys (Claude, OpenAI-compatible services, Meshy, ElevenLabs…) or local models such as Ollama and LM Studio; with a Claude Code or Codex subscription it works without a key too.'
    ]
  ],
  [
    ['Unreal Engine şart mı?', 'Do I need Unreal Engine?'],
    [
      'Hayır. Ürettiklerin dosya olarak da dışa aktarılır (FBX, GLB, PNG, WAV, sprite sheet, Aseprite JSON, GIF…). Unreal Engine 5 açıksa AssetForge doğrudan aktarır ve kurar.',
      'No. What you make can be exported as files too (FBX, GLB, PNG, WAV, sprite sheets, Aseprite JSON, GIF…). If Unreal Engine 5 is open, AssetForge imports and sets everything up directly.'
    ]
  ],
  [
    ['Verilerim nereye gider?', 'Where does my data go?'],
    [
      'API anahtarların ve ürettiğin dosyalar bilgisayarından çıkmaz. Hesabın varsa bulut yedeğine yalnızca proje metinleri gider; anahtarlar ayıklanır. Bu site izleyici ya da çerez kullanmaz.',
      'Your API keys and the files you make never leave your computer. With an account, only project text goes to the cloud backup; keys are stripped out. This site uses no trackers or cookies.'
    ]
  ],
  [
    ['İnternet olmadan çalışır mı?', 'Does it work offline?'],
    [
      'Yerel modellerle ve uygulamanın kendi stüdyolarıyla evet. Bulut servisleri, hesap ve web’den masaüstüne gönderme için internet gerekir.',
      'With local models and the app’s own studios, yes. Hosted services, the account and sending from the web to the desktop need the internet.'
    ]
  ],
  [
    ['Hangi dilleri destekliyor?', 'Which languages does it support?'],
    [
      'Arayüz Türkçe ve İngilizce. Belgeler ve README Türkçe, İngilizce, İspanyolca ve Çince.',
      'The interface is in Turkish and English. The docs and the README are in Turkish, English, Spanish and Chinese.'
    ]
  ]
]

const SLIDES = [
  [
    'design',
    ['Oyun Tasarımı', 'Game Design'],
    [
      'Öncül, tasarım sütunları, mekanikler, oyun döngüleri, hikâye perdeleri, karakterler ve arayüz ekranları; tür şablonları ve GDD dışa aktarma.',
      'Premise, design pillars, mechanics, gameplay loops, story acts, characters and UI screens; genre templates and GDD export.'
    ]
  ],
  [
    'story',
    ['Hikâye Odası', 'Story Room'],
    [
      'Yapay zekâyla yazılan bölümler, kartlar ve kırmızı ipli bir mantar pano; Kahramanın Yolculuğu, Kishōtenketsu gibi hikâye döngüleri.',
      'Chapters written with AI, cards and a corkboard with red string; story cycles such as the Hero’s Journey and Kishōtenketsu.'
    ]
  ],
  [
    'gamedata',
    ['Oyun Verisi ve diyalog haritası', 'Game data and dialogue map'],
    [
      'Eşyalar, düşmanlar, görevler ve dallanan diyaloglar; oynatarak dene, Unreal’a Data Asset ve String Table olarak gönder.',
      'Items, enemies, quests and branching dialogue; play it through and send it to Unreal as Data Assets and String Tables.'
    ]
  ],
  [
    'pipeline',
    ['Görsel üretim hatları', 'Visual pipelines'],
    [
      'Düğümleri sürükleyip bağla: Meshy, ComfyUI, ElevenLabs, Blender ya da uygulamanın kendi stüdyoları. 27 hazır hat var; her adım değiştirilebilir.',
      'Drag and connect nodes: Meshy, ComfyUI, ElevenLabs, Blender or the app’s own studios. 27 ready-made pipelines; every step can be swapped.'
    ]
  ],
  [
    'jobs',
    ['Üretim kuyruğu', 'Production queue'],
    [
      'Her iş adım adım bir zaman çizelgesi: durum, süre, deneme sayısı, çıktılar ve maliyet. Kalite kontrolden geçemeyen iş nedenini gösterir.',
      'Every job is a step-by-step timeline: status, duration, attempts, outputs and cost. A job that fails quality control shows why.'
    ]
  ],
  [
    'home',
    ['Atölye', 'Workshop'],
    ['Bir cümleyle başla; yönetmen soruları sorar, üretim kitini kurar ve kuyruğa ekler.', 'Start with a sentence; the director asks the questions, builds the production kit and queues it.']
  ]
]

const ROWS = [
  [['Tasarım, evren, hikâye, oyun verisi, Proje Kitabı', 'Design, world, story, game data, Project Bible'], 1, 1],
  [['Üretim hatlarını düzenleme', 'Editing production pipelines'], 1, 1],
  [['Bütün stüdyoları gezme ve tanıma', 'Browsing and exploring every studio'], 1, 1],
  [['Üretimi başlatma', 'Starting production'], 2, 1],
  [['Model, ses, doku, VFX ve animasyon üretimi', 'Producing models, sound, textures, VFX and animation'], 0, 1],
  [['Unreal Engine 5’e aktarım, Blender', 'Unreal Engine 5 import, Blender'], 0, 1],
  [['Yapay zekâ ile doldurma ve sohbet', 'Fill with AI and chat'], 0, 1],
  [['Bulut yedeği ve cihazlar arası eşitleme', 'Cloud backup and sync across devices'], 1, 1]
]

const UE_CELLS = [
  [
    ['Mesh ve rig', 'Meshes and rigs'],
    ['Statik ve skeletal mesh, IK Rig ve retargeter', 'Static and skeletal meshes, IK Rig and retargeter']
  ],
  [
    ['Malzemeler', 'Materials'],
    ['Malzeme örnekleri ve PBR haritaları', 'Material instances and PBR maps']
  ],
  [
    ['Efektler', 'Effects'],
    ['Niagara sistemleri ve flipbook malzemeleri', 'Niagara systems and flipbook materials']
  ],
  [
    ['Ses', 'Audio'],
    ['MetaSound: motor sesi ve uyarlanabilir müzik', 'MetaSound: engine sound and adaptive music']
  ],
  [
    ['Animasyon', 'Animation'],
    ['Blend Space, Montage, Pose Search veritabanı', 'Blend Space, Montage, Pose Search database']
  ],
  [
    ['Oyun verisi', 'Game data'],
    ['Data Asset ve String Table: eşyalar, görevler, diyaloglar', 'Data Assets and String Tables: items, quests, dialogue']
  ],
  [
    ['Mobil', 'Mobile'],
    ['Mobil hedef için ayrı bütçeler ve mağaza görselleri', 'Separate budgets and store images for a mobile target']
  ],
  [
    ['Düzen', 'Tidy'],
    ['Asset başına klasör, koleksiyonlar, Unreal’da bul ve ara', 'A folder per asset, collections, find and search in Unreal']
  ]
]

/** Giriş sayfasının HTML'i */
export function landingHtml({ version }) {
  const title = ['AssetForge: oyun asset fabrikası', 'AssetForge: a game asset factory']
  const desc = [
    'Ücretsiz, açık kaynak, yapay zekâ destekli oyun üretim stüdyosu: 3B model, doku, ses, müzik, animasyon, VFX, arayüz ve piksel sanat. Tarayıcıda tasarla, kendi bilgisayarında üret, Unreal Engine 5’e hazır teslim al.',
    'A free, open-source, AI-assisted game production studio: 3D models, textures, sound, music, animation, VFX, UI and pixel art. Design in the browser, produce on your own computer, get it game-ready in Unreal Engine 5.'
  ]
  const open = ['Tarayıcıda başla', 'Start in your browser']
  const openSub = ['Kurulum yok · hesapsız ücretsiz dene', 'No install · try free without an account']
  const dl = ['Windows için indir', 'Download for Windows']
  const dlSub = ['Üretim burada yapılır · ücretsiz', 'Production happens here · free']
  const mark = (v) =>
    v === 1
      ? `<span class="y">${icon('check')}${t(['Var', 'Yes'])}</span>`
      : v === 2
        ? `<span class="s">${icon('arrow')}${t(['Masaüstüne gönderir', 'Sends to your desktop'])}</span>`
        : `<span class="n">${icon('monitor')}${t(['Masaüstünde', 'On desktop'])}</span>`
  const cta = `<div class="cta rv" style="--d:3">
<a class="btn primary" href="app/" data-leave>${icon('play')}<span>${t(open, 'b')}${t(openSub, 'small')}</span></a>
<a class="btn" href="${RELEASES}">${icon('down')}<span>${t(dl, 'b')}${t(dlSub, 'small')}</span></a>
</div>`
  const head = (n, label, h, p) => `${kicker(n, label)}\n${t(h, 'h2', 'class="rv"')}\n${t(p, 'p', 'class="sub rv"')}`
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title data-tr="${esc(title[0])}" data-en="${esc(title[1])}">${esc(title[1])}</title>
<meta name="description" content="${esc(desc[1])}" data-tr="${esc(desc[0])}" data-en="${esc(desc[1])}">
<meta property="og:title" content="AssetForge">
<meta property="og:description" content="${esc(desc[1])}">
<meta property="og:image" content="shots/home.webp">
<meta name="theme-color" content="#07080c">
<link rel="icon" href="icon.png">
<link rel="stylesheet" href="assets/site.css">
<script>document.documentElement.className='js'</script>
</head>
<body>
<div id="loader" aria-hidden="true"><div class="ld"><img src="icon.png" alt=""><b>AssetForge</b>${t(['Dünya kuruluyor…', 'Building the world…'], 'span', 'class="ld-t"')}<i><u id="ldbar"></u></i></div></div>
<div class="sky" aria-hidden="true"></div>
<canvas id="world" aria-hidden="true"></canvas>
<div class="veil" aria-hidden="true"></div>
<div id="wipe" aria-hidden="true"><i></i><i></i><i></i></div>
<div id="banner" aria-hidden="true"></div>
<div id="toast" role="status"></div>

<header class="hud"><div class="hud-in">
<a class="brand" href="#start" data-go="start"><img src="icon.png" alt=""><span>AssetForge</span></a>
<nav class="hud-nav">
<a class="hide" href="#make" data-go="make">${t(['Stüdyolar', 'Studios'])}</a>
<a class="hide" href="#free" data-go="free">${t(['Ücretsiz', 'Free'])}</a>
${docLink('guide/', ['Belgeler', 'Docs'], 'class="hide"')}
<a class="hide gh" href="${REPO}" aria-label="GitHub">${icon('github')}</a>
<button class="hud-btn" id="sound" type="button" ${ta('title', ['Müzik ve efektler (M)', 'Music and effects (M)'])} aria-pressed="false"><span class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>${t(['Ses kapalı', 'Sound off'], 'span', 'id="soundLabel"')}</button>
<button class="hud-btn" id="lang" type="button">${t(['English', 'Türkçe'])}</button>
<a class="hud-cta" href="app/" data-leave>${icon('play')}${t(['Başla', 'Start'])}</a>
</nav>
</div><div class="xp" aria-hidden="true"><i id="xp"></i></div></header>

<nav class="levels" ${ta('aria-label', ['Bölümler', 'Levels'])}>
${LEVELS.map(([id, label], i) => `<a href="#${id}" data-go="${id}" data-lv="${i}"><b>${t(label)}</b><i></i></a>`).join('\n')}
</nav>

<main>
<section id="start" class="hero" data-music="0">
<div class="wrap hero-in">
<div class="hero-copy">
${t(['Ücretsiz · açık kaynak · alfa', 'Free · open source · alpha'], 'span', 'class="pill rv"')}
<h1 class="rv" style="--d:1">${t(['Oyununun neye ihtiyacı olduğunu anlat.', 'Describe what your game needs.'])} <em>${t(['Gerisini AssetForge üretsin.', 'AssetForge makes the rest.'])}</em></h1>
${t(
  [
    '3B modeller, dokular, ses efektleri, müzik, animasyon, VFX, arayüz ve piksel sanat tek bir projede, oyununun tarzına uygun üretilir, denetlenir ve Unreal Engine 5’e hazır teslim edilir. Yapay zekâ araçlarını sen seçersin; dosyaların senin bilgisayarında kalır.',
    '3D models, textures, sound effects, music, animation, VFX, UI and pixel art are made in one project to match your game’s style, checked, and delivered game-ready into Unreal Engine 5. You choose the AI tools; your files stay on your computer.'
  ],
  'p',
  'class="lead rv" style="--d:2"'
)}
${cta}
<button type="button" class="tour rv" id="tour" style="--d:4">${icon('sound')}<span>${t(['Sesli turu başlat', 'Start the tour with sound'], 'b')}${t(['Müzik ve efektler tarayıcında üretilir', 'Music and effects are made in your browser'], 'small')}</span></button>
<div class="stats rv" style="--d:5">
<div><b class="mono">11</b>${t(['stüdyo', 'studios'])}</div>
<div><b class="mono">27</b>${t(['hazır üretim hattı', 'ready-made pipelines'])}</div>
<div><b class="mono">10</b>${t(['hesapsız ücretsiz deneme', 'free tries, no account'])}</div>
<div><b class="mono">UE5</b>${t(['oyuna hazır teslim', 'game-ready delivery'])}</div>
</div>
<div class="hotbar rv" style="--d:6" role="toolbar" ${ta('aria-label', ['Envanter: bir stüdyo seç (1–9)', 'Inventory: pick a studio (1–9)'])}>
${STUDIOS.map((s, i) => `<button type="button" data-hot="${s.id}" ${ta('title', s.title)}><span class="mono">${i + 1}</span>${icon(s.icon)}</button>`).join('')}
</div>
</div>
</div>
<a class="scroll-hint" href="#tell" data-go="tell">${t(['Kaydır ve keşfet', 'Scroll to explore'])}<i></i></a>
</section>

<section id="tell" class="lvl" data-music="1"><div class="wrap">
${head(
  1,
  ['Anlat', 'Describe'],
  ['Bir cümle yaz, yönetmen bütün seti kursun', 'Write one sentence, the director builds the whole kit'],
  [
    'Atölye’ye ne istediğini kendi kelimelerinle yaz. Yapay zekâ yönetmen birkaç tıklanabilir soru sorar: stil, hedef platform, hareket hissi, renk paleti, poligon bütçesi. Sonra tek bir model değil, oyunun gerçekten ihtiyaç duyduğu her şeyi içeren bir üretim kiti hazırlar ve tek tıkla kuyruğa ekler.',
    'Tell the Workshop what you want in your own words. The AI director asks a few clickable questions: style, target platform, feel, color palette, polygon budget. Then, instead of a single model, it prepares a production kit with everything the game really needs and queues it with one click.'
  ]
)}
<div class="split">
<div class="panel chat rv" id="chat">
<div class="chat-head">${icon('chat')}${t(['Atölye', 'Workshop'], 'b')}${t(['Örnek akış', 'Sample flow'], 'span', 'class="tag"')}</div>
<div class="chat-log" id="chatLog" aria-live="polite"></div>
<form class="chat-in" id="chatForm"><input id="chatInput" maxlength="80" autocomplete="off" ${ta('placeholder', ['Kendi fikrini yaz: “buzdan bir ejderha”', 'Write your own idea: “an ice dragon”'])} ${ta('aria-label', ['Atölye’ye yaz', 'Write to the Workshop'])}><button type="submit" class="chip hot" ${ta('aria-label', ['Gönder', 'Send'])}>${icon('arrow')}</button></form>
</div>
<div class="rv" style="--d:2">
<div class="stage tall"><canvas id="truck" ${ta('aria-label', ['Paslı pikap modeli', 'Rusty pickup model'])}></canvas><div class="stage-hud">${t(['Pikap · tarayıcında üretildi', 'Pickup · generated in your browser'], 'span', 'class="mono"')}</div></div>
<div class="mini-cards">
${card('book', ['Oyununu tanıt', 'Introduce your game'], ['Elinde oyun mu var? 4–10 ekran görüntüsünden tasarım dilini öğrenir; yenileri aynı tarzda üretilir.', 'Already have a game? It learns the design language from 4–10 screenshots; new assets follow the same style.'])}
${card('bolt', ['Otomatik mod', 'Auto mode'], ['Her şeyi tek seferde mi yazdın? Yönetmen eksikleri doldurur, soru sormadan kurar.', 'Wrote it all at once? The director fills the gaps and builds the kit without questions.'])}
${card('shield', ['Proje Kitabı', 'Project Bible'], ['Sanat yönü, palet, malzemeler ve bütçeler tek yerde; her üretim buna göre yapılır.', 'Art direction, palette, materials and budgets in one place; every asset follows it.'])}
</div>
</div>
</div>
</div></section>

<section id="make" class="lvl" data-music="2"><div class="wrap">
${head(
  2,
  ['Üret', 'Make'],
  ['Uygulamanın içinde üret: on bir stüdyo', 'Make it inside the app: eleven studios'],
  [
    'Pek çok içerik dış bir servise gerek kalmadan, uygulamanın kendi stüdyolarında prosedürel olarak ya da yapay zekâyla üretilir ve tek tıkla Unreal’a gider. Aşağıdakiler gerçek demolar: şu an tarayıcında üretiliyorlar. Dokun, dinle, değiştir.',
    'Much of the content is made in the app’s own studios, procedurally or with AI, without an outside service, and goes to Unreal in one click. The demos below are real: they are being generated in your browser right now. Touch, listen, change.'
  ]
)}
<div class="tabs rv" role="tablist">
${STUDIOS.map((s, i) => `<button type="button" role="tab" id="tab-${s.id}" data-tab="${s.id}" aria-controls="pane-${s.id}" aria-selected="${i ? 'false' : 'true'}" ${ta('title', [`${s.title[0]} (${i + 1})`, `${s.title[1]} (${i + 1})`])}>${icon(s.icon)}${t(s.tab)}</button>`).join('\n')}
</div>
${STUDIOS.map(
  (s, i) => `<div class="pane panel" role="tabpanel" id="pane-${s.id}" aria-labelledby="tab-${s.id}"${i ? ' hidden' : ''}>
<div class="pane-demo">${demo(s.id)}</div>
<div class="pane-copy">
<div class="pane-head">${t(s.title, 'h3')}${depthToggle()}</div>
${t(DEEP[s.id].lead, 'p', 'class="lead d-short"')}
<div class="d-long">${t(s.text, 'p')}${DEEP[s.id].more.map((m) => t(m, 'p')).join('')}</div>
${ticks(s.points)}
${s.shot ? `<button type="button" class="shot-btn" data-shot="${s.shot}">${shotImg(s.shot, [`${s.title[0]}: uygulamadaki görünümü`, `${s.title[1]} in the app`])}${t(['Uygulamada böyle görünür', 'This is how it looks in the app'])}</button>` : ''}
</div>
${explainer(s)}
</div>`
).join('\n')}
</div></section>

<section id="check" class="lvl" data-music="2"><div class="wrap">
${head(
  3,
  ['Denetle', 'Check'],
  ['Her sonuç denetlenir, kötüsü yeniden üretilir', 'Every result is checked; a bad one is made again'],
  [
    'Üretilen her asset teknik ölçülere (poligon, doku boyutu, ölçek, ses seviyesi, döngü dikişi…) ve yapay zekâ görüşüne göre Proje Kitabı’nla karşılaştırılır. Eşiğin altında kalırsa nedeni yazılır, istem iyileştirilir ve yeniden denenir. Art arda hata olursa üretim durur, en iyi deneme korunur.',
    'Every asset is compared with your Project Bible on technical measures (polygons, texture size, scale, loudness, loop seams…) and AI vision. Below your threshold, the reason is written down, the prompt is improved and it is tried again. After repeated failures production stops and the best attempt is kept.'
  ]
)}
<div class="split">
<div class="panel qc rv" id="qc">
<div class="qc-head"><div class="ring"><svg viewBox="0 0 120 120" aria-hidden="true"><defs><linearGradient id="qcg"><stop offset="0" stop-color="#ff6a2b"/><stop offset="1" stop-color="#ffc07a"/></linearGradient></defs><circle cx="60" cy="60" r="50" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="10"/><circle id="qcRing" cx="60" cy="60" r="50" fill="none" stroke="url(#qcg)" stroke-width="10" stroke-linecap="round" stroke-dasharray="314.2" stroke-dashoffset="314.2" transform="rotate(-90 60 60)"/></svg><b class="mono" id="qcScore">0</b></div>
<div class="qc-title">${t(['Paslı pikap', 'Rusty pickup'], 'b')}<span class="mono" id="qcTry"></span>${t(['Örnek akış', 'Sample flow'], 'span', 'class="tag"')}</div></div>
<ul class="qc-list" id="qcList"></ul>
<div class="qc-foot" id="qcFoot"></div>
</div>
<div class="feature-list rv" style="--d:2">
${card('shield', ['Proje Kitabı’na göre', 'Against your Project Bible'], ['Sanat yönü, palet ve kategori kuralları her denetimin ölçütü olur.', 'Art direction, palette and category rules become the measure of every check.'])}
${card('bolt', ['Akıllı yeniden deneme', 'Smart retries'], ['Başarısız denemenin nedeni bir sonraki istemi düzeltir; boşa harcama durdurulur.', 'The reason a try failed fixes the next prompt; waste is stopped.'])}
${card('grid', ['Model karnesi', 'Model scorecard'], ['Hangi aracın senin projende hangi işte daha iyi olduğunu puanlarla görürsün; işler en iyisine gider.', 'See with scores which tool does which job best in your project; work goes to the best one.'])}
${card('wave', ['Ses ve hareket de ölçülür', 'Sound and motion are measured too'], ['Ses seviyesi, döngü dikişi, ayak kayması ve dikiş hatası sayılarla denetlenir.', 'Loudness, loop seams, foot sliding and seam error are checked with numbers.'])}
</div>
</div>
</div></section>

<section id="ship" class="lvl" data-music="3"><div class="wrap">
${head(
  4,
  ['Teslim et', 'Ship'],
  ['Oyuna hazır, doğru klasörde', 'Game-ready, in the right folder'],
  [
    'Blender arka planda temizler, ölçekler, adlandırır ve LOD’ları üretir. AssetForge Unreal Engine 5’e Python Remote Execution ve MCP ile bağlanır; asset başına bir klasör açar, malzemeleri, çarpışmayı, sesleri ve efektleri kurar.',
    'Blender cleans, scales and names everything in the background and makes the LODs. AssetForge connects to Unreal Engine 5 over Python Remote Execution and MCP; it opens a folder per asset and sets up materials, collision, sounds and effects.'
  ]
)}
<div class="split">
<div class="rv">
<div class="stage lod"><canvas id="lod" ${ta('aria-label', ['Dört ayrıntı seviyesinde kaya', 'A rock at four levels of detail'])}></canvas><div class="lod-labels" id="lodLabels"></div></div>
${t(['Aynı kayanın dört ayrıntı seviyesi, tarayıcında üretildi. AssetForge LOD’ları Blender’da %50, %25 ve %10 olarak çıkarır.', 'The same rock at four levels of detail, generated in your browser. AssetForge makes LODs in Blender at 50%, 25% and 10%.'], 'p', 'class="cap"')}
</div>
<div class="panel ue rv" style="--d:2"><div class="ue-head">${icon('folder')}<b class="mono">Content Browser</b></div><pre class="mono" id="ueTree"></pre></div>
</div>
<div class="grid4 rv">
${UE_CELLS.map(([h, p]) => `<div class="cell">${t(h, 'b')}${t(p, 'span')}</div>`).join('\n')}
</div>
</div></section>

<section id="design" class="lvl" data-music="1"><div class="wrap">
${head(
  5,
  ['Tasarla', 'Design'],
  ['Oyunun beyni de burada', 'Your game’s brain lives here too'],
  [
    'Tasarım belgesi, evren, hikâye, oyun verisi ve üretim hatları aynı projede yaşar ve hepsi üretimin girdisi olur. Bunların hepsini tarayıcıda, hesapsız bile düzenleyebilirsin.',
    'The design document, world, story, game data and production pipelines live in the same project, and all of it feeds production. You can edit all of it in the browser, even without an account.'
  ]
)}
<div class="carousel panel rv" id="carousel">
<div class="car-track">${SLIDES.map(
    ([s, h, p], i) =>
      `<figure class="slide${i ? '' : ' on'}" data-i="${i}"><button type="button" class="shot-btn bare" data-shot="${s}">${shotImg(s, [`${h[0]} ekranı`, `${h[1]} screen`])}</button><figcaption>${t(h, 'b')}${t(p, 'span')}</figcaption></figure>`
  ).join('')}</div>
<div class="car-nav"><button type="button" class="chip" id="carPrev" ${ta('aria-label', ['Önceki', 'Previous'])}>‹</button><div class="car-dots">${SLIDES.map((_, i) => `<button type="button" data-dot="${i}" aria-label="${i + 1}"></button>`).join('')}</div><button type="button" class="chip" id="carNext" ${ta('aria-label', ['Sonraki', 'Next'])}>›</button></div>
</div>
<div class="grid3 rv">
${card('spark', ['İstediğin yapay zekâ', 'Any AI you like'], ['Claude, OpenAI uyumlu ya da yerel modeller (Ollama, LM Studio, vLLM, OpenRouter). Claude Code veya Codex aboneliğinle anahtarsız da çalışır.', 'Claude, OpenAI-compatible or local models (Ollama, LM Studio, vLLM, OpenRouter). Works without a key with a Claude Code or Codex subscription.'])}
${card('chat', ['Yapımcı asistanı', 'Producer assistant'], ['Ctrl+J ile açılır: asset yazar, hat çalıştırır, önizlemeleri inceler, Unreal’da Python çalıştırır. Para harcayan ya da geri alınamayan her işlemden önce sorar.', 'Opens with Ctrl+J: writes assets, runs pipelines, reviews previews, runs Python in Unreal. It always asks before anything that costs money or can’t be undone.'])}
${card('bolt', ['Ajanlar için MCP', 'MCP for agents'], ['Claude Code, Claude Desktop ya da başka bir MCP istemcisi üretimi yönetebilir; Blender ve Unreal gibi dış MCP sunucuları araç olarak eklenir.', 'Claude Code, Claude Desktop or any MCP client can drive production; outside MCP servers such as Blender and Unreal plug in as tools.'])}
</div>
</div></section>

<section id="web" class="lvl" data-music="1"><div class="wrap">
${head(
  6,
  ['Web + masaüstü', 'Web + desktop'],
  ['Her yerde tasarla, kendi bilgisayarında üret', 'Design anywhere, produce on your own computer'],
  [
    'Tasarlamak için hiçbir şey kurman gerekmez. Üretim ise ağır iş: Blender, Unreal, yerel modeller ve dosyalar senin bilgisayarında kalır. İkisini aynı hesap bağlar.',
    'You don’t need to install anything to design. Production is heavy work: Blender, Unreal, local models and the files stay on your computer. One account connects the two.'
  ]
)}
<div class="flow rv" id="flow">
<div class="node">${icon('phone')}${t(['Tarayıcı', 'Browser'], 'b')}${t(['Telefon, tablet, Mac, Linux', 'Phone, tablet, Mac, Linux'])}</div>
<div class="wire"><i></i></div>
<div class="node">${icon('cloud')}${t(['Hesabın', 'Your account'], 'b')}${t(['Proje metni ve iş sırası', 'Project text and the job queue'])}</div>
<div class="wire"><i></i></div>
<div class="node">${icon('monitor')}${t(['Masaüstündeki AssetForge', 'AssetForge on your desktop'], 'b')}${t(['İşi birkaç saniyede alır', 'Picks the job up in seconds'])}</div>
<div class="wire"><i></i></div>
<div class="node">${icon('folder')}${t(['Dosyalar orada kalır', 'Files stay there'], 'b')}${t(['Belgeler/AssetForge', 'Documents/AssetForge'])}</div>
</div>
<div class="grid3 steps rv">
${card('', ['Tarayıcıda tasarla', 'Design in the browser'], ['Tasarım, evren, hikâye, oyun verisi, Proje Kitabı ve hatlar web’de düzenlenir; bütün stüdyoları da gezebilirsin. Hesapsız denersen projen o tarayıcıda kalır.', 'Design, world, story, game data, the Project Bible and pipelines are edited on the web, and you can browse every studio. Trying without an account keeps your project in that browser.'])}
${card('', ['“Masaüstünde üret” de', 'Press “Produce on desktop”'], ['Hatlar sayfasında asset’leri seç ve gönder. Aynı hesapla açık olan AssetForge işi birkaç saniyede alır; bilgisayar kapalıysa açıldığında sıradakileri yapar.', 'Pick the assets on the Pipelines page and send them. AssetForge signed in with the same account picks the job up within seconds; if the computer is off, it works through the queue when it starts.'])}
${card('', ['Dosyalar senin bilgisayarına kaydedilir', 'Files are saved on your computer'], ['Proje o bilgisayarda yoksa Belgeler/AssetForge altına indirilir. Modeller, sesler ve görseller sunucuya hiç gelmez; web’de yalnızca durumu görürsün.', 'If the project isn’t on that computer, it is downloaded under Documents/AssetForge. Models, sounds and images never reach the server; on the web you only see the status.'])}
</div>
<div class="table rv">
<table>
<thead><tr><th>${t(['Nerede ne çalışır', 'What works where'])}</th><th class="c">${icon('globe')}${t(['Web', 'Web'])}</th><th class="c">${icon('monitor')}${t(['Masaüstü (Windows)', 'Desktop (Windows)'])}</th></tr></thead>
<tbody>
${ROWS.map(([label, web, desk]) => `<tr><td>${t(label)}</td><td class="c">${mark(web)}</td><td class="c">${mark(desk)}</td></tr>`).join('\n')}
</tbody>
</table>
</div>
${t(['Masaüstü uygulaması şimdilik Windows 10 ve 11 içindir. Mac ve Linux’ta web sürümüyle tasarlayıp üretimi bir Windows bilgisayarına gönderebilirsin.', 'The desktop app is for Windows 10 and 11 for now. On a Mac or Linux, design with the web version and send production to a Windows PC.'], 'p', 'class="cap"')}
</div></section>

<section id="free" class="lvl" data-music="2"><div class="wrap">
${head(
  7,
  ['Ücretsiz', 'Free'],
  ['Hesapsız dene, beğenirsen ücretsiz kayıt ol', 'Try it without an account, sign up free if you like it'],
  [
    'Kayıt olmadan bütün sayfaları gez ve düzenle. Masaüstü uygulamasında 10 ücretsiz deneme hakkın var: bir yapay zekâ isteği ya da bir üretim başlatmak bir hak sayılır, kaç asset olursa olsun. Başarısız olan istek hakkından düşmez. Haklar bitince ücretsiz bir hesapla sınırsız devam edersin; yaptıkların kaybolmaz.',
    'Browse and edit every page without signing up. The desktop app gives you 10 free tries: one AI request or one production start counts as one try, however many assets it makes. A request that fails doesn’t use a try. When they run out, a free account lets you go on without limits; nothing you made is lost.'
  ]
)}
<div class="coins rv" id="coins">${Array.from({ length: 10 }, (_, i) => `<span class="coin" style="--i:${i}" aria-hidden="true">${icon('coin')}</span>`).join('')}${t(['× 10 ücretsiz deneme', '× 10 free tries'], 'b', 'class="mono coins-l"')}</div>
<div class="plans rv">
<div class="plan">
<div class="plan-h">${t(['Hesapsız', 'No account'], 'b')}${t(['Hemen, kayıtsız', 'Right now, no sign-up'])}</div>
${ticks([
  ['Her sayfayı ve stüdyoyu gez', 'Browse every page and studio'],
  ['Masaüstünde 10 ücretsiz deneme', '10 free tries on the desktop'],
  ['Web’de bu tarayıcıda 1 proje', '1 project in this browser on the web'],
  ['Kaydetmek ve düzenlemek sınırsız', 'Saving and editing are unlimited']
])}
<a class="btn" href="app/?start=guest" data-leave>${icon('play')}<span>${t(['Hesapsız ücretsiz dene', 'Try free without an account'], 'b')}</span></a>
</div>
<div class="plan hl">
<div class="plan-h">${t(['Ücretsiz hesap', 'Free account'], 'b')}${t(['Kart gerekmez · açık kaynak', 'No card · open source'])}</div>
${ticks([
  ['Sınırsız üretim ve yapay zekâ', 'Unlimited production and AI'],
  ['Sınırsız proje ve bulut yedeği', 'Unlimited projects and cloud backup'],
  ['Web’den masaüstüne üretim gönder', 'Send production from the web to your desktop'],
  ['Bütün stüdyolar ve hatlar açık', 'Every studio and pipeline unlocked']
])}
<a class="btn primary" href="app/?start=signup" data-leave>${icon('arrow')}<span>${t(['Ücretsiz kayıt ol', 'Sign up free'], 'b')}</span></a>
</div>
</div>
<div class="grid3 rv">
${card('shield', ['Senin verin, senin bilgisayarın', 'Your data, your computer'], ['API anahtarların ve üretilen dosyalar bilgisayarından çıkmaz. Bulut yedeğine yalnızca proje metinleri gider; anahtarlar ayıklanır.', 'Your API keys and produced files never leave your computer. Only project text goes to the cloud backup; keys are stripped out.'])}
${card('coin', ['Deneme sayısı sende', 'The try count stays with you'], ['Deneme hakkı yalnızca bilgisayarında sayılır ve hiçbir yere gönderilmez.', 'Tries are counted only on your computer and sent nowhere.'])}
${card('github', ['Kaynak kodu açık', 'The source is open'], ['AGPL-3.0: ne yaptığını herkes görebilir. Kapalı ürünler için ticari lisans da var.', 'AGPL-3.0: anyone can see what it does. A commercial license is available for closed products.'])}
</div>
</div></section>

<section id="faq" class="lvl" data-music="1"><div class="wrap narrow">
${kicker(8, ['SSS', 'FAQ'])}
${t(['Sık sorulanlar', 'Frequently asked'], 'h2', 'class="rv"')}
<div class="faq">
${FAQ.map(([q, a], i) => `<details class="rv"${i ? '' : ' open'}><summary>${t(q)}</summary>${t(a, 'p')}</details>`).join('\n')}
</div>
</div></section>

<section class="final lvl" data-music="3"><div class="wrap">
${t(['Oyuna hazır mısın?', 'Ready to play?'], 'h2', 'class="rv"')}
${t(['Tarayıcıda hemen başla; üretmeye hazır olunca masaüstü uygulamasını indir. İkisi de ücretsiz.', 'Start in your browser right away; download the desktop app when you’re ready to produce. Both are free.'], 'p', 'class="sub rv"')}
${cta}
</div></section>
</main>

<footer><div class="wrap">
<span class="brand"><img src="icon.png" alt=""><span>AssetForge · ${t(['Sürüm', 'Version'])} ${esc(version)}</span></span>
<nav>
${docLink('guide/', ['Belgeler', 'Docs'])}
${docLink('guide/accounts/#privacy', ['Gizlilik', 'Privacy'])}
<a href="${REPO}/blob/main/CHANGELOG.md">${t(['Yenilikler', 'What’s new'])}</a>
<a href="${REPO}/blob/main/LICENSE">${t(['Lisans', 'License'])}</a>
<a href="${REPO}">GitHub</a>
</nav>
</div></footer>

<div id="lightbox" hidden><button type="button" class="chip" id="lbClose" ${ta('aria-label', ['Kapat', 'Close'])}>${icon('x')}</button><img alt=""></div>
<noscript><style>.js .rv{opacity:1!important;transform:none!important}#loader{display:none}</style></noscript>
<script>${LANG_JS}</script>
<script type="module" src="assets/site.js"></script>
</body>
</html>
`
}

/** Dil: tarayıcıdan, ?lang= ya da kayıtlı seçimden; metinleri, bağlantıları, görselleri ve öznitelikleri değiştirir */
const LANG_JS = `(function(){var k='forge.site.lang',s=null;try{s=localStorage.getItem(k)}catch(e){}
var nav=(navigator.languages&&navigator.languages[0]||navigator.language||'en').toLowerCase();
var q=/[?&]lang=(tr|en)/.exec(location.search);var lang=q?q[1]:s||(nav.indexOf('tr')===0?'tr':'en');
function each(sel,f){var els=document.querySelectorAll(sel);for(var i=0;i<els.length;i++)f(els[i])}
function apply(l){lang=l;document.documentElement.lang=l;
each('[data-'+l+']',function(e){if(e.tagName!=='META'&&e.tagName!=='TITLE')e.textContent=e.getAttribute('data-'+l)});
each('[data-href-'+l+']',function(e){e.setAttribute('href',e.getAttribute('data-href-'+l))});
each('img[data-src-'+l+']',function(e){e.setAttribute('src',e.getAttribute('data-src-'+l))});
['alt','title','aria-label','placeholder'].forEach(function(a){each('[data-'+a+'-'+l+']',function(e){e.setAttribute(a,e.getAttribute('data-'+a+'-'+l))})});
var d=document.querySelector('meta[name=description]');if(d)d.setAttribute('content',d.getAttribute('data-'+l));
document.title=document.querySelector('title').getAttribute('data-'+l);
try{document.dispatchEvent(new CustomEvent('langchange',{detail:l}))}catch(e){}}
window.forgeLang=function(){return lang};apply(lang);
document.getElementById('lang').addEventListener('click',function(){var n=lang==='tr'?'en':'tr';try{localStorage.setItem(k,n)}catch(e){}apply(n)})})()`

/** Giriş sayfasını, betiklerini ve ekran görüntülerini siteye yazar */
export function writeLanding(out, root, version) {
  for (const s of [...LANDING_SHOTS, ...APP_SHOTS]) {
    const f = path.join(root, 'docs', 'screenshots', `${s}.webp`)
    const d = fs.existsSync(f) ? webpSize(f) : null
    if (d) SIZES.set(s, d)
  }
  fs.writeFileSync(path.join(out, 'index.html'), landingHtml({ version }))
  const assets = path.join(out, 'assets')
  fs.mkdirSync(assets, { recursive: true })
  for (const f of SITE_ASSETS) fs.copyFileSync(path.join(root, 'scripts', 'landing', f), path.join(assets, f))
  fs.mkdirSync(path.join(assets, 'models'), { recursive: true })
  for (const m of SITE_MODELS) {
    const src = path.join(root, 'scripts', 'landing', 'models', `${m}.glb`)
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(assets, 'models', `${m}.glb`))
  }
  // 3B açıklayıcının konsept görseli (sandığın gerçek üretim işinden)
  const concept = path.join(root, 'scripts', 'landing', 'models', 'chest_concept.webp')
  if (fs.existsSync(concept)) fs.copyFileSync(concept, path.join(assets, 'models', 'chest_concept.webp'))
  for (const lang of ['', 'tr']) {
    const dir = path.join(out, 'shots', lang)
    fs.mkdirSync(dir, { recursive: true })
    for (const s of [...LANDING_SHOTS, ...APP_SHOTS]) {
      const src = path.join(root, 'docs', 'screenshots', lang, `${s}.webp`)
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dir, `${s}.webp`))
    }
  }
}
