// SPDX-License-Identifier: AGPL-3.0-only
// Paketli oyunun açılışta çökmesine yol açan eklenti zincirleri. Oyun açılırken oyun için açık her eklentinin (pakette
// varsayılan açık olan ya da .uproject'te açılmış) oyuna uygulanan bağımlılıklarını arar; biri pakette yoksa
// "Unable to load plugin … has a dependency that is missing on disk" ile kapanır. Epic'in eklentileri editör
// bağımlılıklarını TargetAllowList ["Editor"] ya da Optional ile işaretler; bazı üçüncü taraf (ör. Fab'den Cargo →
// USDImporter) ve deneysel eklentiler (EditorToolset → ToolsetRegistry) işaretlemez.
// Paketteki eklentiler: UAT'nin sahnelemede yazdığı .upluginmanifest (oyunun okuduğu liste, tanımlar içinde) ya da UBT
// proje için hedef derlediyse makbuzu (Binaries/<platform>/<hedef>.target, RuntimeDependencies içindeki .uplugin'ler;
// pişirmeden önce yazılır, manifest'le aynıdır). Yalnızca Blueprint projede UBT çalışmaz, makbuz olmaz.
// Çözüm: yalnızca editör modülü olan bu eklentileri .uproject'te editör hedefiyle sınırlamak.
import fs from 'node:fs'
import path from 'node:path'
import { describePluginIssue, type PluginIssue } from '../../shared/build'
import { L } from '../../shared/i18n'

export interface PluginRef {
  Name: string
  Enabled?: boolean
  Optional?: boolean
  TargetAllowList?: string[]
  TargetDenyList?: string[]
  PlatformAllowList?: string[]
  PlatformDenyList?: string[]
  [k: string]: unknown
}

export interface PluginModule {
  Name: string
  Type: string
  TargetAllowList?: string[]
  TargetDenyList?: string[]
  PlatformAllowList?: string[]
  PlatformDenyList?: string[]
}

export interface PluginDesc {
  EnabledByDefault?: boolean
  Modules?: PluginModule[]
  Plugins?: PluginRef[]
}

export interface Uproject {
  Plugins?: PluginRef[]
  DisableEnginePluginsByDefault?: boolean
  [k: string]: unknown
}

export type PluginSet = Map<string, { desc: PluginDesc; engine?: boolean }>

/** Oyun hedefinde yüklenen modül türleri (Editor, UncookedOnly, Program… yüklenmez) */
const GAME_MODULE_TYPES = new Set(['runtime', 'runtimenocommandlet', 'runtimeandprogram', 'cookedonly', 'clientonly', 'clientonlynocommandlet', 'developer', 'developertool'])

const lc = (a?: string[]) => (a ?? []).map((s) => s.toLowerCase())

function appliesTo(x: { TargetAllowList?: string[]; TargetDenyList?: string[]; PlatformAllowList?: string[]; PlatformDenyList?: string[] }, platform: string): boolean {
  const p = platform.toLowerCase()
  if (x.TargetAllowList && !lc(x.TargetAllowList).includes('game')) return false
  if (lc(x.TargetDenyList).includes('game')) return false
  if (x.PlatformAllowList && !lc(x.PlatformAllowList).includes(p)) return false
  if (lc(x.PlatformDenyList).includes(p)) return false
  return true
}

/** Bağımlılık / .uproject girdisi oyun derlemesinde geçerli mi */
export function refForGame(r: PluginRef, platform = 'Win64'): boolean {
  return r.Enabled !== false && !r.Optional && appliesTo(r, platform)
}

/** Eklentinin oyunda yüklenen modülü var mı (yoksa editörle sınırlamak güvenli) */
export function hasGameModules(d: PluginDesc, platform = 'Win64'): boolean {
  return (d.Modules ?? []).some((m) => GAME_MODULE_TYPES.has(m.Type.toLowerCase()) && appliesTo(m, platform))
}

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')) as T
}

export const readUprojectJson = (uproject: string) => readJson<Uproject>(uproject)

/**
 * Oyun açılışındaki eklenti denetimi: `staged` paketteki eklentiler. Kökler: .uproject'te oyun için açılanlar ve pakette
 * varsayılan açık olanlar. Her kökün oyuna uygulanan bağımlılık zinciri pakette olmalı.
 * `lookup`: pakette olmayan bir kökün tanımı (düzeltilebilir mi diye), bulunamazsa düzeltilemez sayılır.
 */
export function checkPlugins(project: Uproject, staged: PluginSet, o: { platform?: string; lookup?: (name: string) => PluginDesc | undefined } = {}): PluginIssue[] {
  const platform = o.platform ?? 'Win64'
  const refs = new Map((project.Plugins ?? []).map((r) => [r.Name.toLowerCase(), r]))
  const roots: { name: string; source: 'project' | 'default' }[] = []
  for (const r of project.Plugins ?? []) if (refForGame(r, platform)) roots.push({ name: r.Name, source: 'project' })
  for (const [name, p] of staged) {
    if (refs.has(name.toLowerCase()) || !p.desc.EnabledByDefault) continue
    if (p.engine && project.DisableEnginePluginsByDefault) continue
    roots.push({ name, source: 'default' })
  }
  const issues: PluginIssue[] = []
  const seen = new Set<string>()
  for (const root of roots) {
    const rootDesc = staged.get(root.name)?.desc ?? o.lookup?.(root.name)
    const visit = (name: string, chain: string[]) => {
      const p = staged.get(name)
      if (!p) {
        const key = `${root.name}>${name}`
        if (seen.has(key)) return
        seen.add(key)
        issues.push({ plugin: root.name, missing: name, chain, source: root.source, editorOnly: !!rootDesc && !hasGameModules(rootDesc, platform) })
        return
      }
      for (const dep of p.desc.Plugins ?? []) if (refForGame(dep, platform) && !chain.includes(dep.Name)) visit(dep.Name, [...chain, dep.Name])
    }
    visit(root.name, [root.name])
  }
  return issues
}

interface Receipt {
  TargetType?: string
  Platform?: string
  RuntimeDependencies?: { Path: string }[]
}

/** <proje>/Binaries/<platform>/ içindeki en yeni oyun hedefi makbuzu (since'ten eski değilse) */
export function findReceipt(uproject: string, since = 0, platform = 'Win64'): string | undefined {
  const dir = path.join(path.dirname(uproject), 'Binaries', platform)
  let best: { file: string; t: number } | undefined
  try {
    for (const f of fs.readdirSync(dir)) {
      if (!f.toLowerCase().endsWith('.target')) continue
      const file = path.join(dir, f)
      const t = fs.statSync(file).mtimeMs
      if (t < since || (best && best.t >= t)) continue
      try {
        if (readJson<Receipt>(file).TargetType?.toLowerCase() === 'game') best = { file, t }
      } catch {
        // okunamayan makbuz
      }
    }
  } catch {
    return undefined
  }
  return best?.file
}

/** Makbuzdaki .uplugin'ler (pakete girecek eklentiler) ve tanımları */
export function receiptPlugins(receipt: string, engineDir: string, projectDir: string): PluginSet {
  const r = readJson<Receipt>(receipt)
  const out: PluginSet = new Map()
  for (const d of r.RuntimeDependencies ?? []) {
    if (!d.Path.toLowerCase().endsWith('.uplugin')) continue
    const engine = d.Path.startsWith('$(EngineDir)')
    const file = d.Path.replace('$(EngineDir)', engineDir).replace('$(ProjectDir)', projectDir)
    const name = path.basename(file.replace(/\\/g, '/'), '.uplugin')
    try {
      out.set(name, { desc: readJson<PluginDesc>(file), engine })
    } catch {
      out.set(name, { desc: {}, engine })
    }
  }
  return out
}

/** Motor ve proje Plugins klasörlerinde ada göre .uplugin (pakette olmayan kökün tanımı için) */
export function findPluginDesc(name: string, dirs: string[]): PluginDesc | undefined {
  const want = `${name.toLowerCase()}.uplugin`
  const skip = new Set(['binaries', 'content', 'intermediate', 'resources', 'source', 'shaders', 'saved'])
  const walk = (dir: string, depth: number): PluginDesc | undefined => {
    let ents: fs.Dirent[]
    try {
      ents = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return undefined
    }
    const hit = ents.find((e) => e.isFile() && e.name.toLowerCase() === want)
    if (hit) {
      try {
        return readJson<PluginDesc>(path.join(dir, hit.name))
      } catch {
        return undefined
      }
    }
    if (depth > 6 || ents.some((e) => e.isFile() && e.name.toLowerCase().endsWith('.uplugin'))) return undefined
    for (const e of ents) {
      if (!e.isDirectory() || skip.has(e.name.toLowerCase())) continue
      const r = walk(path.join(dir, e.name), depth + 1)
      if (r) return r
    }
    return undefined
  }
  for (const d of dirs) {
    const r = walk(d, 0)
    if (r) return r
  }
  return undefined
}

/** UAT'nin sahnelemede yazdığı eklenti listesi (oyun bunu okur): <proje>/Intermediate/Staging/<platform>/<ad>.upluginmanifest */
export function manifestFile(uproject: string, platform = 'Win64'): string {
  return path.join(path.dirname(uproject), 'Intermediate', 'Staging', platform, `${path.basename(uproject, '.uproject')}.upluginmanifest`)
}

/** Manifest'teki eklentiler; tanımlar dosyanın içinde (Descriptor) */
export function manifestPlugins(file: string): PluginSet {
  const j = readJson<{ Contents?: { File: string; Descriptor?: PluginDesc }[] }>(file)
  const out: PluginSet = new Map()
  for (const c of j.Contents ?? []) {
    const f = c.File.replace(/\\/g, '/')
    out.set(path.basename(f, '.uplugin'), { desc: c.Descriptor ?? {}, engine: /(^|\/)Engine\/Plugins\//i.test(f) })
  }
  return out
}

export type StagedSource = 'manifest' | 'receipt'

/**
 * Paketteki eklenti listesiyle tam denetim. Önce sahneleme manifest'i (her projede, sahnelemeden sonra), yoksa UBT makbuzu
 * (C++ / kendi hedefi derlenen projede, pişirmeden önce). `since` verilirse ondan eski dosya kullanılmaz; verilmezse
 * .uproject dosyadan yeniyse (ör. düzeltildi) sonuç bilinmiyor sayılır. Liste yoksa undefined.
 */
export function stagedPluginIssues(
  uproject: string,
  engineDir: string,
  o: { since?: number; platform?: string; only?: StagedSource } = {}
): { issues: PluginIssue[]; source: StagedSource } | undefined {
  const projectDir = path.dirname(uproject)
  const upTime = fs.statSync(uproject).mtimeMs
  const fresh = (f: string) => {
    try {
      const t = fs.statSync(f).mtimeMs
      return o.since !== undefined ? t >= o.since : t >= upTime
    } catch {
      return false
    }
  }
  let staged: PluginSet | undefined
  let source: StagedSource = 'manifest'
  const mf = manifestFile(uproject, o.platform)
  if (o.only !== 'receipt' && fresh(mf)) {
    try {
      staged = manifestPlugins(mf)
    } catch {
      staged = undefined
    }
  }
  if (!staged && o.only !== 'manifest') {
    const receipt = findReceipt(uproject, o.since ?? 0, o.platform)
    if (receipt && fresh(receipt)) {
      staged = receiptPlugins(receipt, engineDir, projectDir)
      source = 'receipt'
    }
  }
  if (!staged) return undefined
  const issues = checkPlugins(readUprojectJson(uproject), staged, {
    platform: o.platform,
    lookup: (n) => findPluginDesc(n, [path.join(projectDir, 'Plugins'), path.join(engineDir, 'Plugins')])
  })
  return { issues, source }
}

/**
 * Oyunun kendi hata satırından sorun: "Unable to load plugin 'X'. It was requested by … The missing dependency is Y
 * (ReferenceChain: X -> A -> Y)". Liste bulunamadığında (ör. eski motor) son çare.
 */
export function issueFromGameError(text: string, uproject: string, engineDir: string): PluginIssue | undefined {
  const m = /Unable to load plugin '([^']+)'/.exec(text)
  if (!m) return undefined
  const plugin = m[1]
  const chainText = /ReferenceChain:\s*([^)]+)\)/.exec(text)?.[1]
  const chain = chainText ? chainText.split(/\s*->\s*/).map((s) => s.trim()) : [plugin]
  const missing = /missing dependency is (\S+)/.exec(text)?.[1] ?? chain.at(-1) ?? plugin
  const desc = findPluginDesc(plugin, [path.join(path.dirname(uproject), 'Plugins'), path.join(engineDir, 'Plugins')])
  return { plugin, missing, chain, source: /enabled by default/.test(text) ? 'default' : 'project', editorOnly: !!desc && !hasGameModules(desc) }
}

/** Sorunların derleme hatası metni: ne olur, nasıl düzelir */
export function pluginIssuesMessage(issues: PluginIssue[]): string {
  const fix = [...new Set(issues.filter((i) => i.editorOnly).map((i) => i.plugin))]
  const other = issues.filter((i) => !i.editorOnly)
  return [
    L('Paketli oyun açılışta kapanır (“Unable to load plugin”):', 'The packaged game would close at startup (“Unable to load plugin”):', '打包后的游戏会在启动时关闭（“Unable to load plugin”）：'),
    ...issues.map((i) => `- ${describePluginIssue(i)}`),
    fix.length
      ? L(
          `Düzeltme: “.uproject’i düzelt” ${fix.join(', ')} eklentilerini editörle sınırlar (yedek alınır, editörde açık kalırlar).`,
          `Fix: “Fix the .uproject” limits ${fix.join(', ')} to the editor (a backup is kept; they stay on in the editor).`,
          `修复：选择“Fix the .uproject”可将 ${fix.join(', ')} 限制为仅在编辑器中启用（会保留备份；这些插件在编辑器中仍保持启用）。`
        )
      : '',
    other.length
      ? L(
          `${[...new Set(other.map((i) => i.plugin))].join(', ')} oyunda da çalışan bir eklenti: eksik bağımlılığı .uproject’te açın ya da eklentiyi kapatın.`,
          `${[...new Set(other.map((i) => i.plugin))].join(', ')} also runs in the game: enable the missing dependency in the .uproject or turn the plugin off.`,
          `${[...new Set(other.map((i) => i.plugin))].join(', ')} 也会在游戏中运行：请在 .uproject 中启用缺失的依赖项，或关闭该插件。`
        )
      : ''
  ]
    .filter(Boolean)
    .join('\n')
}

/**
 * Yalnızca editör modülü olan eklentileri .uproject'te editör hedefiyle sınırlar (TargetAllowList ["Editor"]).
 * Editörde açık kalırlar; oyun onları yüklemez. Önce zaman damgalı yedek alınır. Dönen: değişen adlar ve yedek.
 */
export function restrictPluginsToEditor(uproject: string, names: string[], now = new Date()): { changed: string[]; backup: string } {
  const raw = fs.readFileSync(uproject, 'utf8')
  const bom = raw.startsWith('﻿') ? '﻿' : ''
  const eol = raw.includes('\r\n') ? '\r\n' : '\n'
  const indent = /\n\t+"/.test(raw) ? '\t' : (/\n( +)"/.exec(raw)?.[1] ?? '\t')
  const j = JSON.parse(raw.replace(/^﻿/, '')) as Uproject
  const list = (j.Plugins ??= [])
  const changed: string[] = []
  for (const name of new Set(names)) {
    const ref = list.find((r) => r.Name.toLowerCase() === name.toLowerCase())
    if (ref) {
      if (ref.Enabled === false || lc(ref.TargetAllowList).join() === 'editor') continue
      ref.TargetAllowList = ['Editor']
      delete ref.TargetDenyList
    } else list.push({ Name: name, Enabled: true, TargetAllowList: ['Editor'] })
    changed.push(name)
  }
  if (!changed.length) return { changed, backup: '' }
  const stamp = now.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15)
  const backup = `${uproject}.${stamp}.bak`
  fs.copyFileSync(uproject, backup)
  fs.writeFileSync(uproject, bom + JSON.stringify(j, null, indent).replace(/\n/g, eol) + eol)
  return { changed, backup }
}
