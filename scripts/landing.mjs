// SPDX-License-Identifier: AGPL-3.0-only
// Sitenin giriş sayfası (GitHub Pages kökü): ne olduğu, tarayıcıda açma (app/ = npm run build:cloud), Windows için indirme,
// web ile masaüstünün birlikte çalışması. Bağımlılıksız tek HTML; dış yazı tipi, betik ya da izleyici yok. Dil tarayıcıdan
// seçilir (Türkçe ya da İngilizce), üstteki düğmeyle değişir ve hatırlanır. scripts/docs-site.mjs çağırır.
import fs from 'node:fs'
import path from 'node:path'

export const RELEASES = 'https://github.com/HErkanuzun/AssetForge/releases/latest'
const REPO = 'https://github.com/HErkanuzun/AssetForge'
/** Giriş sayfasında gösterilen ekran görüntüleri (docs/screenshots ve tr/ kopyası) */
export const LANDING_SHOTS = ['home', 'pipeline', 'design', 'story', 'gamedata', 'jobs']
/** Web sürümünde masaüstü stüdyolarının tanıtımında gösterilenler (app/ → ../shots/; src/renderer/src/cloud/tour.ts) */
export const APP_SHOTS = ['anim', 'sound', 'beatmaker', 'sfxlab', 'ambience', 'music', 'uistudio', 'texture', 'vfx', 'pixel-ai', 'quality']

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/** Her metin iki dilde: [tr, en] */
const T = {
  title: ['AssetForge: oyun evreni fabrikası', 'AssetForge: a game universe factory'],
  desc: [
    'Ücretsiz, açık kaynak, yapay zekâ destekli oyun üretim stüdyosu. Tarayıcıda tasarla, kendi bilgisayarında üret, Unreal Engine 5’e hazır teslim al.',
    'A free, open-source, AI-assisted game production studio. Design in the browser, produce on your own computer, get it game-ready in Unreal Engine 5.'
  ],
  tag: ['Ücretsiz · açık kaynak · alfa', 'Free · open source · alpha'],
  h1a: ['Oyununun neye ihtiyacı olduğunu anlat,', 'Describe what your game needs,'],
  h1b: ['gerisini AssetForge yapsın.', 'AssetForge makes the rest.'],
  lead: [
    'Tasarım belgesi, evren, hikâye, oyun verisi ve üretim hatları tek projede. Modeli, sesi, müziği, efekti ve animasyonu seçtiğin yapay zekâ araçlarıyla üretir, projenin stiline ve bütçesine göre denetler, Unreal Engine 5’e hazır teslim eder.',
    'Design document, world, story, game data and production pipelines in one project. It makes models, sound, music, effects and animation with the AI tools you choose, checks them against your project’s style and budgets, and delivers them game-ready into Unreal Engine 5.'
  ],
  open: ['Tarayıcıda aç', 'Open in your browser'],
  openSub: ['Kurulum yok · her cihazda · hesapsız denenir', 'No install · any device · try without an account'],
  download: ['Windows için indir', 'Download for Windows'],
  downloadSub: ['Üretim burada yapılır · Windows 10 / 11', 'Production happens here · Windows 10 / 11'],
  docs: ['Belgeler', 'Docs'],
  howTitle: ['Web ve masaüstü birlikte çalışır', 'The web and the desktop work together'],
  howLead: [
    'Tasarlamak için hiçbir şey kurman gerekmez. Üretim ise ağır iş: Blender, Unreal, yerel modeller ve dosyalar senin bilgisayarında kalır. İkisini aynı hesap bağlar.',
    'You don’t need to install anything to design. Production is heavy work: Blender, Unreal, local models and the files stay on your computer. One account connects the two.'
  ],
  s1: ['Tarayıcıda tasarla', 'Design in the browser'],
  s1t: [
    'Telefon, tablet, Mac, Linux ya da başka bir bilgisayar: tasarım, evren, hikâye, oyun verisi, Proje Kitabı ve hatlar web’de düzenlenir. Hesapsız denersen projelerin o tarayıcıda kalır.',
    'Phone, tablet, Mac, Linux or another PC: design, world, story, game data, the Project Bible and pipelines are edited on the web. Trying without an account keeps your projects in that browser.'
  ],
  s2: ['“Masaüstünde üret” de', 'Press “Produce on desktop”'],
  s2t: [
    'Hatlar sayfasında asset’leri seç ve gönder. Aynı hesapla açık olan AssetForge birkaç saniye içinde işi alır; bilgisayar kapalıysa açıldığında sıradakileri yapar.',
    'Pick the assets on the Pipelines page and send them. AssetForge signed in with the same account picks the job up within seconds; if the computer is off, it does the queue when it opens.'
  ],
  s3: ['Dosyalar senin bilgisayarına kaydedilir', 'The files are saved on your computer'],
  s3t: [
    'Proje o bilgisayarda yoksa Belgeler/AssetForge altına indirilir. Modeller, sesler ve görseller sunucuya hiç gelmez; web’de yalnızca durumu ve hangi asset’in bittiğini görürsün.',
    'If the project isn’t on that computer it is downloaded under Documents/AssetForge. Models, sounds and images never reach the server; on the web you only see the status and which assets are done.'
  ],
  featTitle: ['Neler yapabilirsin', 'What you can do'],
  f: [
    [
      ['Atölye', 'Workshop'],
      [
        '“Çölde giden paslı bir kamyonet” yaz: yapay zekâ yönetmen birkaç tıklanır soru sorar, modeli, motor sesini, efektleri ve animasyonları içeren bir üretim seti kurar.',
        'Type “a rusty pickup driving through the desert”: the AI director asks a few clickable questions and builds a production kit with the model, engine sound, effects and animations.'
      ]
    ],
    [
      ['Tasarım ve evren', 'Design and world'],
      [
        'Oyun tasarım belgesi, bölgeler, gruplar, hikâye odası, diyaloglar ve oyun verisi tek yerde; hepsi üretimin girdisi olur.',
        'Game design document, regions, factions, a story room, dialogue and game data in one place; all of it feeds production.'
      ]
    ],
    [
      ['Görsel üretim hatları', 'Visual pipelines'],
      [
        'Düğümleri sürükleyip bağla: Meshy, ComfyUI, ElevenLabs, Blender ya da uygulamanın kendi stüdyoları. 27 hazır hat var.',
        'Drag and connect nodes: Meshy, ComfyUI, ElevenLabs, Blender or the app’s own studios. 27 ready-made pipelines included.'
      ]
    ],
    [
      ['Kalite denetimi', 'Quality checks'],
      [
        'Her sonuç teknik ölçülere ve yapay zekâ görüşüne göre puanlanır; eşiğin altında kalırsa daha iyi bir istemle yeniden denenir.',
        'Every result is scored on technical measures and AI vision; below your threshold it is retried with a better prompt.'
      ]
    ],
    [
      ['Unreal Engine 5’e teslim', 'Delivered into Unreal Engine 5'],
      [
        'Blender temizliği, LOD’lar, malzemeler ve koleksiyonlarla oyuna hazır içe aktarım; mobil hedef için ayrı bütçeler.',
        'Blender cleanup, LODs, materials and collections for a game-ready import; separate budgets for a mobile target.'
      ]
    ],
    [
      ['İstediğin yapay zekâ', 'Any AI you like'],
      [
        'Claude, OpenAI uyumlu ya da yerel modeller; Claude Code / Codex aboneliğin de olur. MCP ile ajanlardan yönetilir.',
        'Claude, OpenAI-compatible or local models; your Claude Code / Codex subscription works too. Agents drive it over MCP.'
      ]
    ]
  ],
  whereTitle: ['Nerede ne çalışır', 'What works where'],
  colWeb: ['Web (tarayıcı)', 'Web (browser)'],
  colDesk: ['Masaüstü (Windows)', 'Desktop (Windows)'],
  rows: [
    [['Tasarım, evren, hikâye, oyun verisi, Proje Kitabı', 'Design, world, story, game data, Project Bible'], 1, 1],
    [['Üretim hatlarını düzenleme', 'Editing production pipelines'], 1, 1],
    [['Üretimi başlatma', 'Starting production'], 2, 1],
    [['Model, ses, görsel ve animasyon üretimi', 'Producing models, sound, images and animation'], 0, 1],
    [['Unreal Engine 5’e aktarım, Blender', 'Unreal Engine 5 import, Blender'], 0, 1],
    [['Yapay zekâ ile doldurma ve sohbet', 'Fill with AI and chat'], 0, 1],
    [['Bulut yedeği ve cihazlar arası eşitleme', 'Cloud backup and sync across devices'], 1, 1]
  ],
  yes: ['Var', 'Yes'],
  no: ['Masaüstünde', 'On desktop'],
  send: ['Masaüstüne gönderir', 'Sends to your desktop'],
  privTitle: ['Senin verin, senin bilgisayarın', 'Your data, your computer'],
  priv: [
    [
      'API anahtarların ve üretilen dosyalar bilgisayarından çıkmaz. Bulut yedeğine yalnızca proje metinleri gider; anahtarlar ayıklanır.',
      'Your API keys and produced files never leave your computer. Only project text goes to the cloud backup; keys are stripped out.'
    ],
    [
      'Hesap zorunlu değil: masaüstünde ve web’de hesapsız devam edebilirsin. Hesap, yedek ve masaüstüne iş göndermek içindir.',
      'An account is optional: continue without one on the desktop and on the web. The account is for backup and sending work to your desktop.'
    ],
    ['Kaynak kodu açık (AGPL-3.0): ne yaptığını herkes görebilir. Ticari lisans da var.', 'The source is open (AGPL-3.0): anyone can see what it does. A commercial license is available too.']
  ],
  ctaTitle: ['Hemen dene', 'Try it now'],
  ctaText: ['Tarayıcıda aç, bir proje kur; üretmeye hazır olunca masaüstü uygulamasını indir.', 'Open it in your browser and set up a project; download the desktop app when you’re ready to produce.'],
  privacy: ['Gizlilik', 'Privacy'],
  license: ['Lisans', 'License'],
  changelog: ['Yenilikler', 'What’s new'],
  version: ['Sürüm', 'Version'],
  shot: ['AssetForge ekran görüntüsü', 'AssetForge screenshot'],
  lang: ['English', 'Türkçe']
}

/** data-tr / data-en taşıyan öğe: betik dili değiştirir, betik yoksa İngilizce görünür */
const t = (key, tag = 'span', attrs = '') => {
  const [tr, en] = Array.isArray(key) ? key : T[key]
  return `<${tag}${attrs ? ' ' + attrs : ''} data-tr="${esc(tr)}" data-en="${esc(en)}">${esc(en)}</${tag}>`
}

const CSS = `
:root{--bg:#07080c;--panel:#0e1018;--panel2:#141722;--line:#1f2331;--line2:#2b3042;--text:#e8eaf2;--muted:#9aa1b5;--accent:#ff6a2b;--accent2:#ff9a5c;--ok:#34d399;--font:system-ui,-apple-system,"Segoe UI",Roboto,Ubuntu,sans-serif}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 var(--font);-webkit-font-smoothing:antialiased}
a{color:var(--accent2);text-decoration:none}a:hover{text-decoration:underline}
.wrap{max-width:1120px;margin:0 auto;padding:0 24px}
header{position:sticky;top:0;z-index:5;background:rgba(7,8,12,.82);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
.bar{display:flex;align-items:center;gap:18px;height:60px}
.brand{display:flex;align-items:center;gap:10px;color:var(--text);font-weight:700;font-size:17px}.brand:hover{text-decoration:none}
.brand img{width:28px;height:28px;border-radius:7px}
.bar nav{margin-left:auto;display:flex;gap:18px;align-items:center;font-size:14px}.bar nav a{color:var(--muted)}.bar nav a:hover{color:var(--text);text-decoration:none}
.langbtn{background:none;border:1px solid var(--line2);color:var(--muted);border-radius:8px;padding:4px 10px;font:inherit;font-size:13px;cursor:pointer}.langbtn:hover{color:var(--text)}
.hero{position:relative;padding:84px 0 56px;overflow:hidden}
.hero:before{content:"";position:absolute;inset:-40% -10% auto;height:620px;background:radial-gradient(closest-side,rgba(255,106,43,.22),transparent 70%),radial-gradient(closest-side at 80% 40%,rgba(76,201,255,.10),transparent 70%);pointer-events:none}
.pill{display:inline-block;border:1px solid rgba(255,140,80,.35);background:rgba(255,106,43,.08);color:var(--accent2);border-radius:999px;padding:4px 12px;font-size:13px}
h1{position:relative;font-size:clamp(34px,5.4vw,60px);line-height:1.08;margin:18px 0 18px;letter-spacing:-.02em}
h1 em{font-style:normal;background:linear-gradient(90deg,var(--accent),#ffc07a);-webkit-background-clip:text;background-clip:text;color:transparent}
.lead{position:relative;max-width:760px;color:#c3c8d6;font-size:18px;margin:0 0 30px}
.cta{position:relative;display:flex;flex-wrap:wrap;gap:14px}
.btn{display:inline-flex;flex-direction:column;gap:2px;padding:13px 22px;border-radius:12px;border:1px solid var(--line2);background:var(--panel2);color:var(--text);font-weight:650;min-width:230px}
.btn small{font-weight:400;color:var(--muted);font-size:12.5px}
.btn:hover{text-decoration:none;border-color:#3a4058;transform:translateY(-1px)}
.btn.primary{background:linear-gradient(180deg,#ff7a3d,#f05a1c);border-color:#ff8a52;color:#fff;box-shadow:0 8px 28px rgba(255,106,43,.28)}
.btn.primary small{color:rgba(255,255,255,.85)}
.shot{position:relative;margin:54px auto 0;border-radius:16px;border:1px solid var(--line2);overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.55)}
.shot img{display:block;width:100%;height:auto}
section{padding:64px 0;border-top:1px solid var(--line)}
h2{font-size:clamp(26px,3.4vw,36px);margin:0 0 10px;letter-spacing:-.01em}
.sub{color:var(--muted);max-width:760px;margin:0 0 34px}
.steps{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;counter-reset:s}
.step{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:22px}
.step b{display:block;font-size:17px;margin-bottom:8px}
.step b:before{counter-increment:s;content:counter(s);display:inline-grid;place-items:center;width:28px;height:28px;margin-right:10px;border-radius:8px;background:rgba(255,106,43,.14);color:var(--accent2);font-size:14px}
.step p,.card p{margin:0;color:#b9bfce;font-size:15px}
.flow{display:flex;align-items:center;justify-content:center;gap:10px;margin:26px 0 0;color:var(--muted);font-size:14px;flex-wrap:wrap}
.flow span{border:1px solid var(--line2);border-radius:10px;padding:6px 12px;background:var(--panel)}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:22px;transition:border-color .2s}
.card:hover{border-color:var(--line2)}
.card b{display:block;font-size:17px;margin-bottom:8px}
.gallery{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:30px}
.gallery img{width:100%;height:auto;border-radius:10px;border:1px solid var(--line);display:block}
table{width:100%;border-collapse:collapse;background:var(--panel);border:1px solid var(--line);border-radius:14px;overflow:hidden;font-size:15px}
th,td{padding:12px 16px;border-bottom:1px solid var(--line);text-align:left}
th{color:var(--muted);font-weight:600;background:var(--panel2)}
tr:last-child td{border-bottom:none}
td.c{text-align:center;white-space:nowrap}
.y{color:var(--ok)}.n{color:var(--muted)}.s{color:var(--accent2)}
.priv{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
.priv p{margin:0;padding:20px 22px;background:var(--panel);border:1px solid var(--line);border-radius:14px;color:#c3c8d6}
.final{text-align:center}
.final .cta{justify-content:center;margin-top:24px}
footer{border-top:1px solid var(--line);padding:30px 0 40px;color:var(--muted);font-size:14px}
footer .wrap{display:flex;flex-wrap:wrap;gap:18px;align-items:center}
footer nav{display:flex;gap:16px;flex-wrap:wrap;margin-left:auto}footer a{color:var(--muted)}
@media (max-width:860px){.steps,.grid,.priv,.gallery{grid-template-columns:1fr}.bar nav a.hide{display:none}.btn{min-width:0;flex:1}.hero{padding-top:56px}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}.btn:hover{transform:none}}
`

const JS = `(function(){var k='forge.site.lang',s=null;try{s=localStorage.getItem(k)}catch(e){}
var nav=(navigator.languages&&navigator.languages[0]||navigator.language||'en').toLowerCase();
var q=/[?&]lang=(tr|en)/.exec(location.search);var lang=q?q[1]:s||(nav.indexOf('tr')===0?'tr':'en');
function apply(l){lang=l;document.documentElement.lang=l;var els=document.querySelectorAll('[data-'+l+']');
for(var i=0;i<els.length;i++){els[i].textContent=els[i].getAttribute('data-'+l)}
var hs=document.querySelectorAll('[data-href-'+l+']');for(var j=0;j<hs.length;j++){hs[j].setAttribute('href',hs[j].getAttribute('data-href-'+l))}
var im=document.querySelectorAll('img[data-src-'+l+']');for(var m=0;m<im.length;m++){im[m].setAttribute('src',im[m].getAttribute('data-src-'+l))}
var d=document.querySelector('meta[name=description]');if(d)d.setAttribute('content',d.getAttribute('data-'+l));
document.title=document.querySelector('title').getAttribute('data-'+l)}
apply(lang);document.getElementById('lang').addEventListener('click',function(){var n=lang==='tr'?'en':'tr';try{localStorage.setItem(k,n)}catch(e){}apply(n)})})()`

/** Belge bağlantısı: dile göre */
const docLink = (page, label, attrs = '') => `<a href="en/${page}" data-href-tr="tr/${page}" data-href-en="en/${page}"${attrs ? ' ' + attrs : ''}>${t(label)}</a>`

const shotImg = (name, cls = '') =>
  `<img${cls ? ` class="${cls}"` : ''} src="shots/${name}.webp" data-src-en="shots/${name}.webp" data-src-tr="shots/tr/${name}.webp" alt="${esc(T.shot[1])}" loading="lazy" decoding="async">`

/** Giriş sayfasının HTML'i */
export function landingHtml({ version }) {
  const mark = (v) => (v === 1 ? t('yes', 'span', 'class="y"') : v === 2 ? t('send', 'span', 'class="s"') : t('no', 'span', 'class="n"'))
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title data-tr="${esc(T.title[0])}" data-en="${esc(T.title[1])}">${esc(T.title[1])}</title>
<meta name="description" content="${esc(T.desc[1])}" data-tr="${esc(T.desc[0])}" data-en="${esc(T.desc[1])}">
<meta property="og:title" content="AssetForge">
<meta property="og:description" content="${esc(T.desc[1])}">
<meta property="og:image" content="shots/home.webp">
<meta name="theme-color" content="#07080c">
<link rel="icon" href="icon.png">
<style>${CSS}</style>
</head>
<body>
<header><div class="wrap bar">
<a class="brand" href="./"><img src="icon.png" alt=""><span>AssetForge</span></a>
<nav>
<a class="hide" href="#how">${t(['Nasıl çalışır', 'How it works'])}</a>
<a class="hide" href="#features">${t(['Özellikler', 'Features'])}</a>
${docLink('guide/', T.docs)}
<a href="${REPO}">GitHub</a>
<button class="langbtn" id="lang" type="button">${t('lang')}</button>
</nav>
</div></header>

<main>
<div class="hero"><div class="wrap">
${t('tag', 'span', 'class="pill"')}
<h1>${t('h1a')}<br><em>${t('h1b')}</em></h1>
${t('lead', 'p', 'class="lead"')}
<div class="cta">
<a class="btn primary" href="app/">${t('open')}${t('openSub', 'small')}</a>
<a class="btn" href="${RELEASES}">${t('download')}${t('downloadSub', 'small')}</a>
</div>
<div class="shot">${shotImg('home')}</div>
</div></div>

<section id="how"><div class="wrap">
${t('howTitle', 'h2')}
${t('howLead', 'p', 'class="sub"')}
<div class="steps">
<div class="step">${t('s1', 'b')}${t('s1t', 'p')}</div>
<div class="step">${t('s2', 'b')}${t('s2t', 'p')}</div>
<div class="step">${t('s3', 'b')}${t('s3t', 'p')}</div>
</div>
<div class="flow"><span>${t(['Tarayıcı', 'Browser'])}</span>→<span>${t(['Hesabın', 'Your account'])}</span>→<span>${t(['Masaüstündeki AssetForge', 'AssetForge on your desktop'])}</span>→<span>${t(['Dosyalar o bilgisayarda', 'Files on that computer'])}</span></div>
</div></section>

<section id="features"><div class="wrap">
${t('featTitle', 'h2')}
<div class="grid">
${T.f.map(([h, p]) => `<div class="card">${t(h, 'b')}${t(p, 'p')}</div>`).join('\n')}
</div>
<div class="gallery">${LANDING_SHOTS.slice(1)
    .map((s) => shotImg(s))
    .join('')}</div>
</div></section>

<section id="where"><div class="wrap">
${t('whereTitle', 'h2')}
<table>
<thead><tr><th></th><th class="c">${t('colWeb')}</th><th class="c">${t('colDesk')}</th></tr></thead>
<tbody>
${T.rows.map(([label, web, desk]) => `<tr><td>${t(label)}</td><td class="c">${mark(web)}</td><td class="c">${mark(desk)}</td></tr>`).join('\n')}
</tbody>
</table>
</div></section>

<section id="privacy"><div class="wrap">
${t('privTitle', 'h2')}
<div class="priv">${T.priv.map((p) => t(p, 'p')).join('')}</div>
</div></section>

<section class="final"><div class="wrap">
${t('ctaTitle', 'h2')}
${t('ctaText', 'p', 'class="sub" style="margin:0 auto"')}
<div class="cta">
<a class="btn primary" href="app/">${t('open')}${t('openSub', 'small')}</a>
<a class="btn" href="${RELEASES}">${t('download')}${t('downloadSub', 'small')}</a>
</div>
</div></section>
</main>

<footer><div class="wrap">
<span>AssetForge · ${t('version')} ${esc(version)}</span>
<nav>
${docLink('guide/', T.docs)}
${docLink('guide/accounts/#privacy', T.privacy)}
<a href="${REPO}/blob/main/CHANGELOG.md">${t('changelog')}</a>
<a href="${REPO}/blob/main/LICENSE">${t('license')}</a>
<a href="${REPO}">GitHub</a>
</nav>
</div></footer>
<script>${JS}</script>
</body>
</html>
`
}

/** Giriş sayfasını ve ekran görüntülerini siteye yazar */
export function writeLanding(out, root, version) {
  fs.writeFileSync(path.join(out, 'index.html'), landingHtml({ version }))
  for (const lang of ['', 'tr']) {
    const dir = path.join(out, 'shots', lang)
    fs.mkdirSync(dir, { recursive: true })
    for (const s of [...LANDING_SHOTS, ...APP_SHOTS]) {
      const src = path.join(root, 'docs', 'screenshots', lang, `${s}.webp`)
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dir, `${s}.webp`))
    }
  }
}
