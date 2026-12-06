// SPDX-License-Identifier: AGPL-3.0-only
// THIRD_PARTY_NOTICES.md üretir: yapay zekâ servisleri/modelleri + uygulamayla dağıtılan npm paketleri.
// THIRD_PARTY_LICENSES.txt: o paketlerin tam lisans metinleri. Paketler out/'a gömülü dağıtıldığından (node_modules
// kuruluma girmez) lisans metinleri kurulumla bu dosyada gider (package.json build.extraFiles).
//   node scripts/third-party-notices.mjs          → dosyaları yazar
//   node scripts/third-party-notices.mjs --check  → dosyalar güncel değilse hata verir (CI)
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const read = (f) => readFileSync(new URL(f, root), 'utf8')
const OUT = 'THIRD_PARTY_NOTICES.md'
const LICENSES = 'THIRD_PARTY_LICENSES.txt'

const HEADER = `# Third-party notices

AssetForge is licensed under the [GNU AGPL-3.0](LICENSE) (see also [COMMERCIAL.md](COMMERCIAL.md)). It talks to AI services and local tools that have their own licenses and terms, and it ships open-source npm packages.

**The AGPL covers AssetForge's code, not the assets you make with it.** What you may do with generated models, textures, sounds and animations depends on the terms of the service or model that produced them. Check them before commercial use.

## AI services (online, your own account)

AssetForge calls these with **your** API keys. Your use, and the ownership and allowed use of their output, are governed by each provider's terms.

| Service | Used for | Terms |
|---|---|---|
| Anthropic Claude | Prompt engine, brief chat, vision QA, Producer agent | [Commercial Terms](https://www.anthropic.com/legal/commercial-terms) |
| Meshy | Text/image to 3D, retexture, rigging | [Terms of Use](https://www.meshy.ai/terms-of-use) |
| ElevenLabs | Sound effects, engine audio, music, speech | [Terms of Use](https://elevenlabs.io/terms-of-use) |
| OpenRouter (optional) | Other LLMs | [Terms](https://openrouter.ai/terms) |

## Models and tools (run on your machine, downloaded by you)

AssetForge does not include these. Its setup steps download them from their official sources, and their licenses apply.

| Component | Used for | License |
|---|---|---|
| NVIDIA Kimodo (code) | Text to motion | Apache-2.0 — [nv-tlabs/kimodo](https://github.com/nv-tlabs/kimodo) |
| Kimodo-SOMA-RP-v1.2 (default model weights) | Text to motion | [NVIDIA Open Model License](https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-open-model-license/) (commercial use allowed). Other Kimodo checkpoints may use other NVIDIA licenses: check the model card before switching. |
| Meta Llama 3 8B Instruct | Kimodo's text encoder | [Meta Llama 3 Community License](https://www.llama.com/llama3/license/) (accepted on Hugging Face) |
| Blender | Cleanup, LODs, retargeting (headless) | GPL-2.0-or-later. AssetForge's Blender scripts (\`resources/python\`) are AGPL-3.0, which is compatible. |
| ComfyUI | Images, textures, 3D, audio (HTTP API) | GPL-3.0 |
| ComfyUI workflow templates | Bundled workflows in \`resources/comfyui/workflows\` are converted from [Comfy-Org/workflow_templates](https://github.com/Comfy-Org/workflow_templates) | MIT |
| FLUX.1 [schnell] | Bundled image workflow (model downloaded on request) | Apache-2.0 |
| Stable Diffusion XL base 1.0 | Bundled image workflow | [CreativeML Open RAIL++-M](https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/blob/main/LICENSE.md) |
| Hunyuan3D 2.1 | Bundled image-to-3D workflow | [Tencent Hunyuan 3D 2.1 Community License](https://huggingface.co/tencent/Hunyuan3D-2.1/blob/main/LICENSE) — not licensed for use in the EU, the UK and South Korea |
| TRELLIS.2, Pixal3D, MoGe-2, BiRefNet, DINOv3 | Bundled textured image-to-3D workflow | Each model's own license (see its Hugging Face page under Comfy-Org); DINOv3 uses the [DINOv3 License](https://ai.meta.com/resources/models-and-libraries/dinov3-license/) |
| ACE-Step v1 3.5B | Bundled music workflow | Apache-2.0 |
| Stable Audio Open 1.0 | Bundled sound-effect workflow | [Stability AI Community License](https://huggingface.co/stabilityai/stable-audio-open-1.0/blob/main/LICENSE.md) (commercial use free under 1 M USD annual revenue) |
| Unreal Engine 5 | Import and animation systems (Python Remote Execution) | [Unreal Engine EULA](https://www.unrealengine.com/eula) |

Product names are trademarks of their owners. AssetForge is not affiliated with or endorsed by them.

## Electron and Chromium

The Windows app is built on [Electron](https://www.electronjs.org/) (MIT), which includes Chromium and other components. Their licenses ship with the app as \`LICENSE.electron.txt\` and \`LICENSES.chromium.html\` in the installation folder.

## npm packages shipped with the app

Generated from \`package-lock.json\` by \`node scripts/third-party-notices.mjs\`. These packages are bundled into the app's code. Their full license and notice texts ship as [\`THIRD_PARTY_LICENSES.txt\`](THIRD_PARTY_LICENSES.txt) in the installation folder.
`

function pkgInfo(path, entry) {
  const name = entry.name ?? path.replace(/^.*node_modules\//, '')
  let license = entry.license
  let repo = ''
  const pj = new URL(`${path}/package.json`, root)
  if (existsSync(pj)) {
    const p = JSON.parse(readFileSync(pj, 'utf8'))
    license ??= typeof p.license === 'string' ? p.license : p.license?.type
    const r = typeof p.repository === 'string' ? p.repository : p.repository?.url
    repo = (r ?? p.homepage ?? '')
      .replace(/^git\+/, '')
      .replace(/\.git$/, '')
      .replace(/^git:\/\//, 'https://')
      .replace(/^github:/, 'https://github.com/')
    if (repo && !/^https?:/.test(repo) && /^[\w.-]+\/[\w.-]+$/.test(repo)) repo = `https://github.com/${repo}`
  }
  return { name, version: entry.version, license: license ?? 'not declared', repo, path }
}

// Paket klasöründeki lisans ve bildirim dosyaları (LICENSE, LICENCE.md, LICENSE-MIT, COPYING, NOTICE…)
const LICENSE_FILE = /^(licen[cs]e|copying|notice)([.-].*)?$/i
function licenseTexts(path) {
  const dir = new URL(`${path}/`, root)
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((f) => LICENSE_FILE.test(f))
    .sort()
    .map((f) => ({ file: f, text: readFileSync(new URL(f, dir), 'utf8').replace(/\r\n?/g, '\n').trimEnd() }))
}

const lock = JSON.parse(read('package-lock.json'))
const rows = Object.entries(lock.packages)
  .filter(([path, e]) => path && !e.dev && !e.devOptional && !e.link)
  .map(([path, e]) => pkgInfo(path, e))
  .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version))

const unique = [...new Map(rows.map((r) => [`${r.name}@${r.version}`, r])).values()]
const counts = {}
for (const r of unique) counts[r.license] = (counts[r.license] ?? 0) + 1
const summary = Object.entries(counts)
  .sort((a, b) => b[1] - a[1])
  .map(([l, n]) => `${l} (${n})`)
  .join(', ')

const table = unique.map((r) => `| ${r.repo ? `[${r.name}](${r.repo})` : r.name} | ${r.version} | ${r.license} |`).join('\n')
const undeclared = unique.filter((r) => r.license === 'not declared')
const note = undeclared.length
  ? `\n\nPackages without a declared license (kept as transitive dependencies of the packages above; their authors are credited here): ${undeclared.map((r) => `\`${r.name}\``).join(', ')}.`
  : ''

const out = `${HEADER}\n${unique.length} packages: ${summary}.\n\n| Package | Version | License |\n|---|---|---|\n${table}${note}\n`

const RULE = '='.repeat(78)
const blocks = unique.map((r) => {
  const texts = licenseTexts(r.path)
  const body = texts.length ? texts.map((t) => (texts.length > 1 ? `--- ${t.file} ---\n${t.text}` : t.text)).join('\n\n') : `(The package contains no license file. Declared license: ${r.license}.)`
  return `${RULE}\n${r.name} ${r.version} (${r.license})${r.repo ? `\n${r.repo}` : ''}\n${RULE}\n\n${body}\n`
})
const licenses = `Third-party licenses\n\nFull license and notice texts of the ${unique.length} open-source npm packages bundled into AssetForge.\nThe summary table is in THIRD_PARTY_NOTICES.md. Generated by scripts/third-party-notices.mjs; do not edit.\n\n${blocks.join('\n')}`

const files = [
  [OUT, out],
  [LICENSES, licenses]
]
if (process.argv.includes('--check')) {
  let stale = false
  for (const [f, want] of files) {
    const cur = existsSync(new URL(f, root)) ? read(f).replace(/\r\n/g, '\n') : ''
    if (cur !== want) {
      console.error(`${f} güncel değil. Çalıştır: node scripts/third-party-notices.mjs`)
      stale = true
    }
  }
  if (stale) process.exit(1)
  console.log(`${OUT} ve ${LICENSES} güncel (${unique.length} paket)`)
} else {
  for (const [f, want] of files) writeFileSync(new URL(f, root), want)
  console.log(`${OUT} + ${LICENSES}: ${unique.length} paket — ${summary}`)
}
