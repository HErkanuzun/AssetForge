// SPDX-License-Identifier: AGPL-3.0-only
// Sitenin oyun mantığı: yükleme ekranı, bölümler arası perde geçişi ve afiş, ilerleme çubuğu, uyarlanabilir müzik,
// stüdyo sekmeleri ve canlı demolar, Atölye sohbeti, kalite denetimi ve Unreal klasörü canlandırmaları.
import { Sound } from './audio.js'
import { createWorld, createViewer, createLod, createQualityViewer } from './scene.js'
import { createPixel, createTexture, createVfx, createAnim, createScope } from './demos.js'
import { createExplainer, SCENES } from './explain.js'

const $ = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => [...r.querySelectorAll(s)]
const lang = () => (window.forgeLang ? window.forgeLang() : document.documentElement.lang === 'tr' ? 'tr' : 'en')
const L = (tr, en) => (lang() === 'tr' ? tr : en)
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

const sound = new Sound()
const SOUND_KEY = 'forge.site.sound'

// --- Yükleme ekranı -------------------------------------------------------------------------------------------------------------
const bar = $('#ldbar')
const setLoad = (p) => bar && (bar.style.width = `${Math.round(p * 100)}%`)
setLoad(0.2)

// --- Arka plan dünyası ------------------------------------------------------------------------------------------------------------
let world = null
try {
  world = createWorld($('#world'), {
    reduced,
    // çekiç sesi yalnızca başlangıç ekranındayken
    onStrike: () => sound.on && scrollY < innerHeight * 0.6 && sound.sfx('clank'),
    onPop: () => sound.on && sound.ui('pop')
  })
} catch {
  $('#world').remove()
}
setLoad(0.75)

// --- Ses düğmesi --------------------------------------------------------------------------------------------------------------------
const soundBtn = $('#sound')
const tourBtn = $('#tour')
function setSound(on) {
  sound.on = on
  soundBtn.setAttribute('aria-pressed', String(on))
  tourBtn?.classList.toggle('on', on)
  const label = $('#soundLabel')
  label.dataset.tr = on ? 'Ses açık' : 'Ses kapalı'
  label.dataset.en = on ? 'Sound on' : 'Sound off'
  label.textContent = L(label.dataset.tr, label.dataset.en)
  if (on) {
    sound.ensure()
    sound.setLevel(currentMusic)
    sound.startMusic()
  } else sound.stopMusic()
  syncMusicUi()
  try {
    localStorage.setItem(SOUND_KEY, on ? '1' : '0')
  } catch {
    /* gizli sekme */
  }
}
soundBtn.addEventListener('click', () => setSound(!sound.on))
tourBtn?.addEventListener('click', () => {
  if (!sound.on) setSound(true)
  sound.ui('chime')
  go('tell')
})
// eşitleyici çubukları: çalarken analizörden
const eq = $$('.eq i')
let eqBuf = null
function eqTick() {
  if (sound.analyser && (sound.on || sound.beat)) {
    eqBuf = eqBuf || new Uint8Array(sound.analyser.frequencyBinCount)
    sound.analyser.getByteFrequencyData(eqBuf)
    eq.forEach((e, i) => (e.style.height = `${3 + (eqBuf[[3, 10, 30, 80][i]] / 255) * 11}px`))
  } else eq.forEach((e) => (e.style.height = '4px'))
  requestAnimationFrame(eqTick)
}
requestAnimationFrame(eqTick)

// arayüz sesleri (ses açıkken)
document.addEventListener(
  'pointerover',
  (e) => {
    const b = e.target.closest?.('.btn, .chip, .tabs button, .hotbar button, .levels a, .hud-cta, .gu-btn, .pad')
    if (b && !b.contains(e.relatedTarget)) sound.ui('hover')
  },
  true
)
document.addEventListener('click', (e) => {
  if (e.target.closest?.('.btn, .chip, .tabs button, .hotbar button, .hud-btn, .gu-btn')) sound.ui('click')
})

// --- Bölümler: geçiş perdesi, afiş, ilerleme ----------------------------------------------------------------------------------------
const LEVELS = $$('.levels a').map((a) => ({ id: a.dataset.go, a, el: document.getElementById(a.dataset.go), label: a.querySelector('b span') }))
const wipe = $('#wipe')
const banner = $('#banner')
let busy = false

async function go(id, { instant = false } = {}) {
  const el = document.getElementById(id)
  if (!el || busy) return
  if (reduced || instant) {
    el.scrollIntoView({ behavior: 'instant' })
    return
  }
  busy = true
  sound.ui('whoosh')
  wipe.className = 'in'
  await sleep(380)
  el.scrollIntoView({ behavior: 'instant' })
  wipe.className = 'out'
  await sleep(460)
  wipe.className = ''
  busy = false
}
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('[data-go]')
  if (!a) return
  e.preventDefault()
  go(a.dataset.go)
  history.replaceState(null, '', `#${a.dataset.go}`)
})
// Uygulamaya giderken perde tamamen kapanır, sonra sayfa değişir; uygulama aynı perdeyle açılır (app/ #boot)
let prefetched = false
const prefetchApp = (e) => {
  const a = e.target.closest?.('a[data-leave]')
  if (!a || prefetched) return
  prefetched = true
  const l = document.createElement('link')
  l.rel = 'prefetch'
  l.href = new URL('app/', location.href).href
  document.head.append(l)
}
document.addEventListener('pointerover', prefetchApp, { passive: true })
document.addEventListener('focusin', prefetchApp)
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[data-leave]')
  if (!a || reduced || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return
  e.preventDefault()
  sound.ui('whoosh')
  wipe.className = 'in'
  // son şerit 0,08 sn gecikmeyle 0,34 sn'de kapanır
  setTimeout(() => (location.href = a.href), 460)
})
window.addEventListener('pageshow', () => (wipe.className = ''))

let shownLevel = -1
let bannerT = 0
function showBanner(i) {
  if (i <= 0 || i === shownLevel) return
  shownLevel = i
  const lv = LEVELS[i]
  banner.innerHTML = `<span class="lv">${esc(L(`BÖLÜM ${i}`, `LEVEL ${i}`))}</span>${esc(lv.label?.textContent ?? '')}`
  banner.classList.add('show')
  clearTimeout(bannerT)
  bannerT = setTimeout(() => banner.classList.remove('show'), 1800)
}

let currentMusic = 0
let musicPinned = false
const xp = $('#xp')
function onScroll() {
  const h = document.documentElement.scrollHeight - innerHeight
  const y = scrollY
  xp.style.width = `${h > 0 ? (y / h) * 100 : 0}%`
  // dünya: kahramanda tam, sonra soluk
  const p = Math.min(1, y / innerHeight)
  document.documentElement.style.setProperty('--world', String(1 - p * 0.62))
  world?.scroll(p)
  // hangi bölümdeyiz
  let idx = 0
  for (let i = 0; i < LEVELS.length; i++) if (LEVELS[i].el && LEVELS[i].el.getBoundingClientRect().top < innerHeight * 0.45) idx = i
  LEVELS.forEach((l, i) => {
    l.a.classList.toggle('on', i === idx)
    l.a.classList.toggle('done', i < idx)
  })
  if (idx !== lastIdx) {
    lastIdx = idx
    showBanner(idx)
  }
  // müzik yoğunluğu: görünen bölümün data-music değeri
  const secs = $$('main > section')
  let m = 0
  for (const s of secs) if (s.getBoundingClientRect().top < innerHeight * 0.5) m = Number(s.dataset.music || 0)
  if (m !== currentMusic && !musicPinned) {
    currentMusic = m
    sound.setLevel(m)
    syncMusicUi()
  }
}
let lastIdx = 0
addEventListener('scroll', onScroll, { passive: true })
addEventListener('resize', onScroll)

// görünce beliren öğeler
const io = new IntersectionObserver(
  (es) =>
    es.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add('in')
        io.unobserve(e.target)
      }
    }),
  { rootMargin: '0px 0px -8% 0px' }
)
$$('.rv').forEach((el) => io.observe(el))

// imleçle dünya paralaksı
addEventListener('pointermove', (e) => world?.pointer((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1), { passive: true })

// --- Görünürken çalışan tuvaller (görünmeyen durur) ------------------------------------------------------------------------------------
const live = new Map()
const vis = new IntersectionObserver((es) =>
  es.forEach((e) => {
    const d = live.get(e.target)
    if (!d) return
    if (e.isIntersecting && !document.hidden) d.start()
    else d.stop()
  })
)
function watch(el, d) {
  if (!el || !d) return d
  live.set(el, d)
  vis.observe(el)
  return d
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    world?.stop()
    live.forEach((d) => d.stop())
  } else {
    world?.start()
    vis.takeRecords()
    live.forEach((d, el) => {
      const r = el.getBoundingClientRect()
      if (r.bottom > 0 && r.top < innerHeight && el.offsetParent) d.start()
    })
  }
})

// --- Atölye sohbeti -----------------------------------------------------------------------------------------------------------------
const chatLog = $('#chatLog')
let chatRun = 0
const KIT = [
  ['cube', ['Pikap modeli', 'Pickup model'], ['3B · 4 LOD · çarpışma', '3D · 4 LODs · collision']],
  ['wave', ['Motor sesi', 'Engine sound'], ['Devir katmanlı MetaSound', 'MetaSound with RPM layers']],
  ['wave', ['Kapı, korna ve çarpışma', 'Door, horn and crash'], ['6 ses efekti', '6 sound effects']],
  ['fire', ['Toz ve egzoz dumanı', 'Dust and exhaust smoke'], ['Niagara VFX', 'Niagara VFX']],
  ['shield', ['Hasar varyantları', 'Damage variants'], ['Çizik, ezik, kırık cam', 'Scratches, dents, broken glass']],
  ['run', ['Süspansiyon ve direksiyon', 'Suspension and steering'], ['Araç rig’i', 'Vehicle rig']],
  ['texture', ['Pas ve boya dokuları', 'Rust and paint textures'], ['PBR malzeme', 'PBR material']]
]
const QS = [
  [
    ['Stil?', 'Style?'],
    [
      ['Low-poly', 'Low-poly'],
      ['Stilize', 'Stylized'],
      ['Gerçekçi', 'Realistic']
    ]
  ],
  [
    ['Hedef?', 'Target?'],
    [
      ['Mobil', 'Mobile'],
      ['PC ve konsol', 'PC and console']
    ]
  ],
  [
    ['Sürüş hissi?', 'Driving feel?'],
    [
      ['Arcade', 'Arcade'],
      ['Simülasyon', 'Simulation']
    ]
  ]
]
/** Sayfadaki ikonlardan birinin kopyası (SVG'ler HTML'de bir kez yazılır) */
function iconFor(n) {
  const map = { cube: '3d', wave: 'sfx', grid: 'beat', music: 'music', pixel: 'pixel', texture: 'texture', fire: 'vfx', run: 'anim', ui: 'ui' }
  if (map[n]) return $(`[data-tab="${map[n]}"] svg`)?.outerHTML ?? ''
  if (n === 'check') return $('.ticks svg')?.outerHTML ?? ''
  if (n === 'shield') return $('.mini-cards .card:nth-child(3) svg')?.outerHTML ?? ''
  return ''
}
const icn = Object.fromEntries(['cube', 'wave', 'fire', 'shield', 'run', 'texture', 'music'].map((n) => [n, iconFor(n)]))
function msg(cls, html) {
  const d = document.createElement('div')
  d.className = `msg ${cls}`
  d.innerHTML = html
  chatLog.appendChild(d)
  chatLog.scrollTop = chatLog.scrollHeight
  return d
}
async function typing(ms, run) {
  const d = msg('ai typing', '<i></i><i></i><i></i>')
  await sleep(ms)
  d.remove()
  return run === chatRun
}
async function playChat(prompt) {
  const run = ++chatRun
  chatLog.innerHTML = ''
  const custom = Boolean(prompt)
  const text = prompt || L('Çölde giden paslı bir pikap', 'A rusty pickup driving through the desert')
  await sleep(300)
  if (run !== chatRun) return
  msg('me', esc(text))
  if (!(await typing(900, run))) return
  msg('ai', esc(L('Güzel fikir! Birkaç şey soracağım, seçmen yeterli:', 'Nice idea! A few quick questions, just pick one:')))
  for (const [q, opts] of custom ? QS.slice(0, 2) : QS) {
    if (!(await typing(600, run))) return
    const d = msg('ai', `<b>${esc(L(...q))}</b><div class="opts">${opts.map((o, i) => `<button type="button" class="chip" data-i="${i}">${esc(L(...o))}</button>`).join('')}</div>`)
    const pick = await new Promise((res) => {
      const t = setTimeout(() => res(0), 1500)
      d.addEventListener('click', (e) => {
        const b = e.target.closest('button')
        if (!b) return
        clearTimeout(t)
        res(Number(b.dataset.i))
      })
    })
    if (run !== chatRun) return
    $$('button', d).forEach((b, i) => {
      b.classList.toggle('on', i === pick)
      b.disabled = true
    })
    sound.ui('click')
  }
  if (!(await typing(1000, run))) return
  const items = custom
    ? [
        ['cube', [`${text}: 3B model`, `${text}: 3D model`], ['LOD’lar ve çarpışma', 'LODs and collision']],
        ['texture', ['Dokular ve malzeme', 'Textures and material'], ['PBR, dikişsiz', 'PBR, seamless']],
        ['wave', ['Ses efektleri', 'Sound effects'], ['Varyasyon seti', 'Variation set']],
        ['fire', ['Görsel efektler', 'Visual effects'], ['Niagara VFX', 'Niagara VFX']],
        ['run', ['Animasyonlar', 'Animations'], ['Döngüler ve geçişler', 'Loops and transitions']],
        ['music', ['Tema müziği', 'Theme music'], ['Uyarlanabilir katmanlar', 'Adaptive layers']]
      ]
    : KIT
  const d = msg('ai', `<b>${esc(L(`Üretim kiti hazır: ${items.length} asset`, `Production kit ready: ${items.length} assets`))}</b><div class="kit"></div>`)
  const kit = $('.kit', d)
  for (const [ic, n, s] of items) {
    await sleep(170)
    if (run !== chatRun) return
    const row = document.createElement('div')
    row.innerHTML = `${icn[ic] || ''}<b>${esc(L(...n))}</b><small>${esc(L(...s))}</small>`
    kit.appendChild(row)
    chatLog.scrollTop = chatLog.scrollHeight
    sound.ui('hover')
  }
  await sleep(400)
  if (run !== chatRun) return
  const q = document.createElement('div')
  q.className = 'opts'
  q.innerHTML = `<button type="button" class="chip hot">${esc(L('Hepsini kuyruğa ekle', 'Queue them all'))}</button>`
  d.appendChild(q)
  chatLog.scrollTop = chatLog.scrollHeight
  q.querySelector('button').addEventListener('click', (e) => {
    e.target.replaceWith(
      Object.assign(document.createElement('span'), {
        className: 'queued',
        textContent: L(`✓ ${items.length} iş kuyrukta. Uygulamada üretim başlar.`, `✓ ${items.length} jobs queued. Production starts in the app.`)
      })
    )
    sound.ui('chime')
  })
}
const chatObs = new IntersectionObserver((es) => {
  if (es[0].isIntersecting) {
    chatObs.disconnect()
    playChat()
  }
})
if (chatLog) chatObs.observe(chatLog)
$('#chatForm')?.addEventListener('submit', (e) => {
  e.preventDefault()
  const v = $('#chatInput').value.trim()
  if (!v) return
  $('#chatInput').value = ''
  playChat(v)
})

// --- 3B vitrinler ---------------------------------------------------------------------------------------------------------------------
let viewer = null
let truck = null
try {
  truck = watch($('#truck'), createViewer($('#truck'), { reduced }))
  truck?.show('pickup')
  viewer = watch($('#viewer'), createQualityViewer($('#viewer'), { reduced }))
} catch {
  /* WebGL yok: tuval boş kalır */
}
const trisEl = $('#tris')
const fmt = (n) => Math.round(n).toLocaleString(lang() === 'tr' ? 'tr-TR' : 'en-US')
/** Çevrilebilir metni yerleştir (dil değişince site.js'deki çevirici data-tr/data-en'i kullanır) */
const setT = (el, tr, en) => {
  if (!el) return
  el.dataset.tr = tr
  el.dataset.en = en
  el.textContent = L(tr, en)
}
const QNAME = [
  ['Piksel sanat', 'Pixel art'],
  ['Voksel', 'Voxel'],
  ['Low poly', 'Low poly'],
  ['Orta kalite', 'Mid poly'],
  ['Gerçekçi', 'Realistic']
]
const QSPEC = [
  (i) => [`${i.sprite[0]}×${i.sprite[1]} px sprite · 24 renk · 8 yön, aynı modelden`, `${i.sprite[0]}×${i.sprite[1]} px sprite · 24 colors · 8 directions, from the same model`],
  (i) => [`${fmt(i.voxels)} voksel · 14 renk · Minecraft tarzı oyunlar`, `${fmt(i.voxels)} voxels · 14 colors · blocky games`],
  (i) => [`${i.colors} düz renk, doku yok · mobil ve stilize oyunlar`, `${i.colors} flat colors, no texture · mobile and stylized games`],
  () => ['256 px renk dokusu, normal haritası yok · mobil, uzak LOD', '256 px color texture, no normal map · mobile, far LOD'],
  () => ['1K PBR: renk, normal, metal ve pürüzlülük · PC ve konsol', '1K PBR: color, normal, metal and roughness · PC and console']
]
let qInfo = null
function qUi(info, flash = false) {
  if (info?.ready) qInfo = info
  const lvl = Number($('#quality')?.value ?? 4)
  const badge = $('.q-badge')
  setT($('#qName'), ...QNAME[lvl])
  if (qInfo) {
    setT($('#qSpec'), ...QSPEC[lvl]({ ...qInfo, sprite: viewer.info().sprite || qInfo.sprite }))
    const sp = viewer.info().sprite || qInfo.sprite
    trisEl.textContent = lvl === 0 ? `${sp[0]}×${sp[1]}` : fmt([0, ...qInfo.all][lvl])
    setT($('#trisUnit'), ...(lvl === 0 ? ['piksel', 'pixels'] : ['üçgen', 'triangles']))
    const subs = [
      [`${sp[0]}×${sp[1]} px`, `${sp[0]}×${sp[1]} px`],
      [`${fmt(qInfo.voxels)} voksel`, `${fmt(qInfo.voxels)} voxels`],
      [`${fmt(qInfo.all[1])} üçgen`, `${fmt(qInfo.all[1])} tris`],
      [`${fmt(qInfo.all[2])} üçgen`, `${fmt(qInfo.all[2])} tris`],
      [`${fmt(qInfo.all[3])} üçgen`, `${fmt(qInfo.all[3])} tris`]
    ]
    $$('[data-qsub]').forEach((el) => {
      const k = Number(el.dataset.qsub)
      if (el.closest('.qscale')?.dataset.for === 'q3d') setT(el, ...subs[k])
    })
  }
  const sc = $('.qscale[data-for="q3d"]')
  sc?.style.setProperty('--v', String(lvl / 4))
  $$('.qscale[data-for="q3d"] [data-q]').forEach((b) => b.classList.toggle('on', Number(b.dataset.q) === lvl))
  if (flash && badge) {
    badge.classList.remove('flash')
    void badge.offsetWidth
    badge.classList.add('flash')
  }
}
let assetRun = 0
async function showAsset(name) {
  if (!viewer) return
  const run = ++assetRun
  $$('[data-asset]').forEach((b) => b.classList.toggle('on', b.dataset.asset === name))
  const stage = $('#q3d')
  stage?.classList.add('loading')
  setT($('#qLoad'), 'Model dövülüyor…', 'Forging the model…')
  try {
    const info = await viewer.show(name)
    if (run !== assetRun) return
    stage?.classList.remove('loading')
    viewer.setLevel(Number($('#quality')?.value ?? 4))
    qUi(info || viewer.info(), true)
    // sprite boyu model yerine oturunca ölçülür
    setTimeout(() => run === assetRun && qUi(viewer.info()), 700)
  } catch {
    if (run !== assetRun) return
    setT($('#qLoad'), 'Model yüklenemedi', 'The model could not be loaded')
  }
}
// model ilk kez görünmeye yaklaşınca indirilir (sayfa açılışını yavaşlatmaz)
const q3d = $('#q3d')
if (q3d && viewer) {
  const io = new IntersectionObserver(
    (es) => {
      if (!es.some((e) => e.isIntersecting)) return
      io.disconnect()
      showAsset('chest')
    },
    { rootMargin: '700px 0px' }
  )
  io.observe(q3d)
}
$('#assets')?.addEventListener('click', (e) => {
  const b = e.target.closest('[data-asset]')
  if (b) showAsset(b.dataset.asset)
})
$('#assets')?.addEventListener('pointerover', (e) => {
  const b = e.target.closest('[data-asset]')
  if (b) viewer?.preload(b.dataset.asset)
})
function setQuality(v, user = true) {
  const inp = $('#quality')
  if (!inp) return
  inp.value = String(v)
  viewer?.setLevel(v)
  qUi(viewer?.info(), true)
  if (v === 0) setTimeout(() => qUi(viewer?.info()), 1300)
  if (user) sound.ui('pop')
}
$('#quality')?.addEventListener('input', (e) => setQuality(Number(e.target.value)))
$$('.qscale[data-for="q3d"] [data-q]').forEach((b) => b.addEventListener('click', () => setQuality(Number(b.dataset.q))))
$('#wire')?.addEventListener('click', (e) => {
  const b = e.currentTarget
  const on = b.getAttribute('aria-pressed') !== 'true'
  b.setAttribute('aria-pressed', String(on))
  viewer?.wire(on)
})
qUi(null)

// LOD
try {
  const lod = watch($('#lod'), createLod($('#lod'), { reduced }))
  const labels = $('#lodLabels')
  const fill = () =>
    (labels.innerHTML = lod.tris.map((n, i) => `<div><b>LOD${i}</b><span>${n.toLocaleString(lang() === 'tr' ? 'tr-TR' : 'en-US')} ${esc(L('üçgen', 'triangles'))}</span></div>`).join(''))
  fill()
  document.addEventListener('langchange', fill)
} catch {
  /* WebGL yok */
}

// --- Stüdyo sekmeleri ----------------------------------------------------------------------------------------------------------------
const tabs = $$('[data-tab]')
function openTab(id, focus = false) {
  tabs.forEach((t) => {
    const on = t.dataset.tab === id
    t.setAttribute('aria-selected', String(on))
    t.tabIndex = on ? 0 : -1
    if (on && focus) t.focus()
  })
  $$('.pane').forEach((p) => (p.hidden = p.id !== `pane-${id}`))
  // görünmeyen tuvaller durur, açılan başlar
  live.forEach((d, el) => {
    const pane = el.closest('.pane')
    if (!pane) return
    if (pane.hidden) d.stop()
    else d.start()
  })
  if (id === 'texture') texInit()
}
tabs.forEach((t) => t.addEventListener('click', () => openTab(t.dataset.tab)))
$('.tabs')?.addEventListener('keydown', (e) => {
  const i = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true')
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault()
    const n = (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
    openTab(tabs[n].dataset.tab, true)
  }
})
$$('[data-hot]').forEach((b) =>
  b.addEventListener('click', async () => {
    await go('make')
    openTab(b.dataset.hot)
  })
)
// klavye: 1–9 sekmeler, M ses, Q..F pedler
const PADKEYS = { q: 'laser', w: 'coin', e: 'jump', r: 'boom', a: 'sword', s: 'magic', d: 'power', f: 'fire' }
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea')) return
  const k = e.key.toLowerCase()
  if (/^[1-9]$/.test(k) && tabs[Number(k) - 1]) {
    const id = tabs[Number(k) - 1].dataset.tab
    const sec = document.getElementById('make').getBoundingClientRect()
    if (sec.top > innerHeight || sec.bottom < 0) go('make').then(() => openTab(id))
    else openTab(id)
  } else if (k === 'm') setSound(!sound.on)
  else if (PADKEYS[k] && !$('#pane-sfx').hidden) hitPad(PADKEYS[k])
})

// Efekt pedleri
const scope = watch($('#scope'), createScope($('#scope'), sound, 'wave'))
function hitPad(kind) {
  sound.sfx(kind)
  const b = $(`[data-sfx="${kind}"]`)
  b?.classList.add('hit')
  setTimeout(() => b?.classList.remove('hit'), 120)
  scope?.start()
}
$$('[data-sfx]').forEach((b) => b.addEventListener('pointerdown', () => hitPad(b.dataset.sfx)))

// Ritim makinesi
const ROWS = [
  ['kick', ['Davul', 'Kick'], '#ff6a2b'],
  ['snare', ['Trampet', 'Snare'], '#ffb36b'],
  ['hat', ['Zil', 'Hi-hat'], '#5fe3ff'],
  ['bass', ['Bas', 'Bass'], '#b48cff']
]
const PRESETS = {
  four: { kick: '1000100010001000', snare: '0000100000001000', hat: '0010001000100010', bass: '1001000010010000' },
  break: { kick: '1000001000100000', snare: '0000100100001001', hat: '1010101010101010', bass: '1000001000100010' },
  half: { kick: '1000000000100000', snare: '0000000010000000', hat: '1010101010101010', bass: '1000000100000000' },
  clear: { kick: '0'.repeat(16), snare: '0'.repeat(16), hat: '0'.repeat(16), bass: '0'.repeat(16) }
}
const pattern = {}
const beatEl = $('#beat')
function buildBeat() {
  if (!beatEl) return
  beatEl.innerHTML = ROWS.map(
    ([k, l, c]) =>
      `<div class="beat-row" style="--c:${c}"><span data-tr="${l[0]}" data-en="${l[1]}">${L(...l)}</span>${Array.from({ length: 16 }, (_, i) => `<button type="button" data-row="${k}" data-step="${i}" aria-label="${k} ${i + 1}" aria-pressed="false"></button>`).join('')}</div>`
  ).join('')
}
function setPattern(p) {
  for (const [k] of ROWS) pattern[k] = [...PRESETS[p][k]].map(Number)
  $$('#beat button').forEach((b) => {
    const on = !!pattern[b.dataset.row][b.dataset.step]
    b.classList.toggle('on', on)
    b.setAttribute('aria-pressed', String(on))
  })
}
buildBeat()
setPattern('four')
beatEl?.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  const r = pattern[b.dataset.row]
  r[b.dataset.step] = r[b.dataset.step] ? 0 : 1
  b.classList.toggle('on', !!r[b.dataset.step])
  b.setAttribute('aria-pressed', String(!!r[b.dataset.step]))
  if (r[b.dataset.step] && !sound.beat) sound.sfx(b.dataset.row === 'kick' ? 'jump' : 'coin')
})
$$('[data-beat]').forEach((b) => b.addEventListener('click', () => setPattern(b.dataset.beat)))
const beatPlay = $('#beatPlay')
let soundResume = false
function beatUi() {
  const lbl = $('#beatLabel')
  const on = Boolean(sound.beat)
  lbl.dataset.tr = on ? 'Durdur' : 'Çal'
  lbl.dataset.en = on ? 'Stop' : 'Play'
  lbl.textContent = L(lbl.dataset.tr, lbl.dataset.en)
  beatPlay.classList.toggle('playing', on)
}
beatPlay?.addEventListener('click', () => {
  if (sound.beat) {
    sound.stopBeat()
    $$('#beat button.now').forEach((x) => x.classList.remove('now'))
  } else {
    if (sound.on) {
      sound.stopMusic()
      soundResume = true
    }
    sound.startBeat(pattern, (i) => {
      $$('#beat button.now').forEach((x) => x.classList.remove('now'))
      $$(`#beat button[data-step="${i}"]`).forEach((x) => x.classList.add('now'))
    })
  }
  beatUi()
  if (!sound.beat && soundResume && sound.on) {
    soundResume = false
    sound.startMusic()
  }
})

// Müzik odası
const bars = watch($('#bars'), createScope($('#bars'), sound, 'bars'))
function syncMusicUi() {
  $$('[data-mlevel]').forEach((b) => b.classList.toggle('on', Number(b.dataset.mlevel) === currentMusic && sound.playing))
  $$('#mlayers > span').forEach((s) => s.classList.toggle('on', sound.playing && Number(s.dataset.layer) <= currentMusic))
  const lbl = $('#mplayLabel')
  if (lbl) {
    lbl.dataset.tr = sound.playing ? 'Müziği durdur' : 'Müziği çal'
    lbl.dataset.en = sound.playing ? 'Stop music' : 'Play music'
    lbl.textContent = L(lbl.dataset.tr, lbl.dataset.en)
    $('#mplay').classList.toggle('playing', sound.playing)
  }
}
$$('[data-mlevel]').forEach((b) =>
  b.addEventListener('click', () => {
    musicPinned = true
    currentMusic = Number(b.dataset.mlevel)
    if (!sound.on) setSound(true)
    sound.setLevel(currentMusic)
    syncMusicUi()
    bars?.start()
  })
)
$('#mplay')?.addEventListener('click', () => {
  if (sound.beat) {
    sound.stopBeat()
    beatUi()
  }
  setSound(!sound.on)
  bars?.start()
})

// Müziğin kalite basamakları: aynı ezgi 8-bit'ten gerçekçi orkestraya
const MSTYLE = [
  {
    name: ['8-bit', '8-bit'],
    spec: ['Darbe dalgası ezgi, üçgen bas, gürültü davul · retro ve piksel oyunlar', 'Pulse-wave melody, triangle bass, noise drums · retro and pixel games'],
    layers: [
      ['Akor arpeji', 'Chord arpeggio'],
      ['Darbe arpeji', 'Pulse arpeggio'],
      ['Gürültü davul ve üçgen bas', 'Noise drums and triangle bass'],
      ['Darbe ezgi', 'Pulse melody']
    ]
  },
  {
    name: ['Basit notalar', 'Simple notes'],
    spec: ['Müzik kutusu ezgisi ve sade bas, davul yok · menü, bulmaca, mobil', 'Music-box melody and plain bass, no drums · menus, puzzles, mobile'],
    layers: [
      ['Sessiz akor', 'Soft chord'],
      ['Kırık akor', 'Broken chord'],
      ['Bas', 'Bass'],
      ['Ezgi', 'Melody']
    ]
  },
  {
    name: ['Synth', 'Synth'],
    spec: ['Katmanlı synth: pad, arpej, davul ve bas, yankılı ezgi · aksiyon ve indie', 'Layered synth: pad, arpeggio, drums and bass, echoing lead · action and indie'],
    layers: [
      ['Pad', 'Pad'],
      ['Arpej', 'Arpeggio'],
      ['Davul ve bas', 'Drums and bass'],
      ['Ezgi', 'Lead']
    ]
  },
  {
    name: ['Gerçekçi', 'Realistic'],
    spec: ['Yaylı grubu, piyano, korno, timpani ve oda yankısı · sinematik ve AAA', 'String section, piano, horn, timpani and room reverb · cinematic and AAA'],
    layers: [
      ['Yaylılar', 'Strings'],
      ['Piyano', 'Piano'],
      ['Timpani ve pizzicato', 'Timpani and pizzicato'],
      ['Korno', 'Horn']
    ]
  }
]
function mstyleUi(flash = false) {
  const k = sound.style
  const st = MSTYLE[k]
  setT($('#mName'), ...st.name)
  setT($('#mSpec'), ...st.spec)
  for (const el of document.querySelectorAll('#mlayers > span')) setT(el, ...st.layers[Number(el.dataset.layer)])
  const inp = $('#mstyle')
  if (inp) inp.value = String(k)
  $('.qscale[data-for="music"]')?.style.setProperty('--v', String(k / 3))
  for (const b of document.querySelectorAll('.qscale[data-for="music"] [data-q]')) b.classList.toggle('on', Number(b.dataset.q) === k)
  const badge = $('.mstage .q-badge')
  if (flash && badge) {
    badge.classList.remove('flash')
    void badge.offsetWidth
    badge.classList.add('flash')
  }
}
function setMusicStyle(k) {
  sound.setStyle(k)
  if (!sound.on) setSound(true)
  musicPinned = true
  if (currentMusic < 3) {
    // farkı duymak için bütün katmanlar açılır
    currentMusic = 3
    sound.setLevel(3)
  }
  mstyleUi(true)
  syncMusicUi()
  bars?.start()
}
$('#mstyle')?.addEventListener('input', (e) => setMusicStyle(Number(e.target.value)))
for (const b of document.querySelectorAll('.qscale[data-for="music"] [data-q]')) b.addEventListener('click', () => setMusicStyle(Number(b.dataset.q)))
mstyleUi()

// Piksel
const pixel = watch(
  $('#pixel'),
  safe(() => createPixel($('#pixel'), $('#sheet'), { reduced }))
)
let pal = 0
$$('[data-anim]').forEach((b) =>
  b.addEventListener('click', () => {
    pixel?.set(b.dataset.anim)
    $$('[data-anim]').forEach((x) => x.classList.toggle('on', x === b))
    if (b.dataset.anim === 'attack') sound.sfx('sword')
  })
)
$('[data-anim="walk"]')?.classList.add('on')
$('#palette')?.addEventListener('click', () => pixel?.palette(++pal))

// Doku
const tex = watch(
  $('#sphere'),
  safe(() => createTexture($('#tex'), $('#normal'), $('#sphere'), { reduced }))
)
let texReady = false
function texInit() {
  if (texReady || !tex) return tex?.resize()
  texReady = true
  tex.init()
  $('[data-tex="brick"]')?.classList.add('on')
}
$$('[data-tex]').forEach((b) =>
  b.addEventListener('click', () => {
    texInit()
    tex?.set(b.dataset.tex)
    $$('[data-tex]').forEach((x) => x.classList.toggle('on', x === b))
  })
)
$('#reroll')?.addEventListener('click', () => {
  texInit()
  tex?.reroll()
  sound.sfx('coin')
})
addEventListener('resize', () => texReady && tex?.resize())

// VFX
const vfx = watch(
  $('#vfx'),
  safe(() => createVfx($('#vfx'), $('#strip'), { reduced, onBurst: () => sound.on && !$('#pane-vfx').hidden && sound.sfx('boom') }))
)
$$('[data-vfx]').forEach((b) =>
  b.addEventListener('click', () => {
    vfx?.set(b.dataset.vfx)
    $$('[data-vfx]').forEach((x) => x.classList.toggle('on', x === b))
    const s = { fire: 'fire', sparks: 'power', magic: 'magic', explosion: 'boom', smoke: 'fire' }[b.dataset.vfx]
    if (s && b.dataset.vfx !== 'explosion') sound.sfx(s)
  })
)
$('[data-vfx="fire"]')?.classList.add('on')

// Animasyon
const anim = watch(
  $('#anim'),
  safe(() => createAnim($('#anim'), { reduced }))
)
$('#speed')?.addEventListener('input', (e) => anim?.speed(e.target.value / 100))
$('#jump')?.addEventListener('click', () => {
  anim?.jump()
  sound.sfx('jump')
})

// Arayüz teması
const gameui = $('#gameui')
$$('[data-theme]').forEach((b) => {
  if (b === gameui) return
  b.addEventListener('click', () => {
    gameui.dataset.theme = b.dataset.theme
    $$('.chip[data-theme]').forEach((x) => x.classList.toggle('on', x === b))
    sound.sfx('power')
  })
})
$('.chip[data-theme="fantasy"]')?.classList.add('on')
gameui?.addEventListener('click', (e) => {
  const b = e.target.closest('.gu-btn')
  if (!b) return
  sound.sfx(b.dataset.gu === 'play' ? 'coin' : 'jump')
  const g = $('#guGold')
  if (b.dataset.gu === 'play' && g) g.textContent = String(Number(g.textContent) + 50)
  const hp = $('.gu-bar.hp i', gameui)
  if (hp) hp.style.width = `${30 + Math.random() * 70}%`
})
gameui?.addEventListener('pointerover', (e) => {
  const b = e.target.closest('.gu-btn')
  if (b && !b.contains(e.relatedTarget)) sound.ui('hover')
})

function safe(f) {
  try {
    return f()
  } catch {
    return null
  }
}

// --- Kalite denetimi canlandırması ---------------------------------------------------------------------------------------------------
const qcList = $('#qcList')
let qcRun = 0
async function playQc() {
  const run = ++qcRun
  const ring = $('#qcRing')
  const score = $('#qcScore')
  const tryEl = $('#qcTry')
  const foot = $('#qcFoot')
  const C = 314.2
  const setScore = (v) => {
    ring.style.strokeDashoffset = String(C * (1 - v / 100))
    let n = Number(score.textContent) || 0
    const step = () => {
      if (run !== qcRun) return
      n += Math.sign(v - n) * Math.max(1, Math.round(Math.abs(v - n) / 6))
      if (Math.abs(v - n) < 1) n = v
      score.textContent = String(n)
      if (n !== v) requestAnimationFrame(step)
    }
    step()
  }
  const okIcon = iconFor('check')
  const badIcon = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>`
  const waitIcon = `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3a9 9 0 1 0 9 9"/></svg>`
  const row = async (label, val, ok) => {
    const li = document.createElement('li')
    li.className = 'wait'
    li.innerHTML = `${waitIcon}<span>${esc(label)}</span><span class="v">…</span>`
    qcList.appendChild(li)
    await sleep(520)
    if (run !== qcRun) return false
    li.className = ok ? 'ok' : 'bad'
    li.innerHTML = `${ok ? okIcon : badIcon}<span>${esc(label)}</span><span class="v">${esc(val)}</span>`
    sound.ui(ok ? 'hover' : 'click')
    return true
  }
  qcList.innerHTML = ''
  foot.textContent = ''
  score.textContent = '0'
  setScore(0)
  tryEl.textContent = L('· deneme 1', '· try 1')
  const base = [
    [L('Poligon bütçesi', 'Polygon budget'), '18.4k / 20k', true],
    [L('Doku çözünürlüğü', 'Texture resolution'), '2048²', true],
    [L('Ölçek', 'Scale'), '4.6 m', true]
  ]
  for (const [l, v, ok] of base) if (!(await row(l, v, ok))) return
  setScore(58)
  if (!(await row(L('Stil uyumu (yapay zekâ görüşü)', 'Style match (AI vision)'), L('61 · palet fazla doygun', '61 · palette too saturated'), false))) return
  foot.textContent = L('Eşik 75. İstem düzeltiliyor: “daha soluk, tozlu paslı tonlar”…', 'Threshold 75. Fixing the prompt: “paler, dusty rust tones”…')
  await sleep(1800)
  if (run !== qcRun) return
  qcList.innerHTML = ''
  tryEl.textContent = L('· deneme 2', '· try 2')
  setScore(0)
  for (const [l, v, ok] of base) if (!(await row(l, v, ok))) return
  if (!(await row(L('Stil uyumu (yapay zekâ görüşü)', 'Style match (AI vision)'), '86', true))) return
  setScore(86)
  foot.innerHTML = `<b>✓ ${esc(L('Geçti', 'Passed'))}</b> · ${esc(L('Unreal’a aktarılmaya hazır.', 'Ready to import into Unreal.'))}`
  sound.ui('chime')
  await sleep(5000)
  if (run === qcRun && qcVisible) playQc()
}
let qcVisible = false
if (qcList)
  new IntersectionObserver((es) => {
    const v = es[0].isIntersecting
    if (v && !qcVisible) {
      qcVisible = true
      playQc()
    } else if (!v) {
      qcVisible = false
      qcRun++
    }
  }).observe($('#qc'))

// --- Unreal klasörü canlandırması -----------------------------------------------------------------------------------------------------
const ueTree = $('#ueTree')
let ueRun = 0
async function playUe() {
  const run = ++ueRun
  const lines = [
    ['d', 'Content/'],
    ['d', '  AssetForge/'],
    ['d', '    Vehicles/RustyPickup/'],
    ['f', '      SM_RustyPickup', L('Statik mesh · LOD0–3', 'Static mesh · LOD0–3')],
    ['f', '      MI_RustyPickup', L('Malzeme örneği', 'Material instance')],
    ['f', '      T_RustyPickup_BC · _N · _ORM', L('Dokular', 'Textures')],
    ['f', '      MS_PickupEngine', L('MetaSound · devir katmanları', 'MetaSound · RPM layers')],
    ['f', '      NS_PickupDust', L('Niagara sistemi', 'Niagara system')],
    ['f', '      DA_RustyPickup', L('Data Asset', 'Data Asset')],
    ['d', '    Audio/'],
    ['f', '      SW_Door_01 … 06', L('Ses efektleri', 'Sound waves')],
    ['ok', '', L('✓ 7 asset içe aktarıldı · koleksiyon: Pikap kiti', '✓ 7 assets imported · collection: Pickup kit')]
  ]
  ueTree.innerHTML = ''
  for (const [k, name, note] of lines) {
    if (run !== ueRun) return
    const target = k === 'ok' ? note : name
    const span = document.createElement('span')
    span.className = k === 'd' ? 'd' : k === 'ok' ? 'y' : ''
    ueTree.appendChild(span)
    const cur = Object.assign(document.createElement('span'), { className: 'cur' })
    ueTree.appendChild(cur)
    for (let i = 1; i <= target.length; i += 2) {
      span.textContent = target.slice(0, i)
      await sleep(14)
      if (run !== ueRun) return
    }
    span.textContent = target
    cur.remove()
    if (note && k === 'f') ueTree.appendChild(Object.assign(document.createElement('span'), { className: 'k', textContent: `  ${note}` }))
    ueTree.appendChild(document.createTextNode('\n'))
    if (k === 'ok') sound.ui('chime')
    await sleep(110)
  }
}
if (ueTree)
  new IntersectionObserver((es) => {
    if (es[0].isIntersecting) playUe()
    else ueRun++
  }).observe(ueTree)

// --- Tasarım karuseli -------------------------------------------------------------------------------------------------------------------
const slides = $$('.slide')
const dots = $$('[data-dot]')
let slide = 0
let carT = 0
function showSlide(i) {
  slide = (i + slides.length) % slides.length
  slides.forEach((s, k) => s.classList.toggle('on', k === slide))
  dots.forEach((d, k) => d.classList.toggle('on', k === slide))
  clearTimeout(carT)
  if (!reduced) carT = setTimeout(() => carVisible && showSlide(slide + 1), 5200)
}
let carVisible = false
if (slides.length) {
  showSlide(0)
  new IntersectionObserver((es) => {
    carVisible = es[0].isIntersecting
    if (carVisible) showSlide(slide)
  }).observe($('#carousel'))
  $('#carPrev').addEventListener('click', () => showSlide(slide - 1))
  $('#carNext').addEventListener('click', () => showSlide(slide + 1))
  dots.forEach((d) => d.addEventListener('click', () => showSlide(Number(d.dataset.dot))))
}

// --- Jetonlar ----------------------------------------------------------------------------------------------------------------------------
const coins = $('#coins')
if (coins)
  new IntersectionObserver((es) => {
    if (es[0].isIntersecting) {
      coins.classList.add('in')
      if (sound.on) $$('.coin', coins).forEach((_, i) => setTimeout(() => sound.sfx('coin'), i * 70))
    }
  }).observe(coins)

// --- Işık kutusu -------------------------------------------------------------------------------------------------------------------------
const lb = $('#lightbox')
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-shot]')
  if (!b) return
  const img = b.querySelector('img')
  $('img', lb).src = img.currentSrc || img.src
  $('img', lb).alt = img.alt
  lb.hidden = false
  $('#lbClose').focus()
})
lb.addEventListener('click', (e) => {
  if (e.target === lb || e.target.closest('#lbClose')) lb.hidden = true
})
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') lb.hidden = true
})

// --- Kısa öz / ayrıntılı açıklama ------------------------------------------------------------------------------------------------
const DEPTH_KEY = 'forge.site.depth'
function setDepth(v, save = true) {
  document.body.classList.toggle('depth-long', v === 'long')
  for (const b of $$('[data-depth]')) b.setAttribute('aria-pressed', String(b.dataset.depth === v))
  if (!save) return
  try {
    localStorage.setItem(DEPTH_KEY, v)
  } catch {}
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-depth]')
  if (!b) return
  setDepth(b.dataset.depth)
  sound.ui('click')
})
let savedDepth = 'short'
try {
  savedDepth = localStorage.getItem(DEPTH_KEY) === 'long' ? 'long' : 'short'
} catch {}
setDepth(savedDepth, false)

// --- Stüdyoların açıklayıcı canlandırmaları (görünürken oynar) -----------------------------------------------------------------
const exAssets = { concept: new Image() }
exAssets.concept.decoding = 'async'
const explainers = []
for (const el of $$('.explain')) {
  const make = SCENES[el.dataset.explain]
  if (!make) continue
  const ex = safe(() => createExplainer(el, make(exAssets), { lang, reduced }))
  if (!ex) continue
  explainers.push(ex)
  watch(el.querySelector('canvas'), {
    start() {
      // konsept görseli ilk kez görünürken yüklenir
      if (!exAssets.concept.src) exAssets.concept.src = new URL('models/chest_concept.webp', import.meta.url).href
      ex.start()
    },
    stop: () => ex.stop()
  })
}

// --- Dil değişince üretilen metinler -------------------------------------------------------------------------------------------------------
document.addEventListener('langchange', () => {
  $$('#beat [data-tr]').forEach((s) => (s.textContent = L(s.dataset.tr, s.dataset.en)))
  if (qInfo) qUi(null)
  mstyleUi()
  explainers.forEach((x) => x.redraw())
  if (chatLog && chatRun) playChat()
  if (qcVisible) playQc()
  shownLevel = -1
})

// --- Başlat ----------------------------------------------------------------------------------------------------------------------------------
world?.start()
onScroll()
openTab('3d')
setLoad(1)
setTimeout(() => $('#loader').classList.add('done'), reduced ? 0 : 350)
if (location.hash) setTimeout(() => go(location.hash.slice(1), { instant: true }), 50)
// Ses tercihi hatırlanır ama tarayıcılar sesi ancak bir dokunuştan sonra açar: ilk dokunuşta başlar
try {
  if (localStorage.getItem(SOUND_KEY) === '1') addEventListener('pointerdown', () => !sound.on && setSound(true), { once: true })
} catch {
  /* gizli sekme */
}
