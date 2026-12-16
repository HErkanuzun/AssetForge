// SPDX-License-Identifier: AGPL-3.0-only
// ComfyUI arayüz biçimi (Save) → API biçimi (Export API). Sunucunun /object_info yanıtıyla widget değerleri
// giriş adlarına eşlenir. Alt grafikler (subgraph), Reroute, PrimitiveNode, atlanan (bypass) ve susturulan
// düğümler çözülür; not ve önizleme düğümleri atılır.
import { L } from './i18n'

export interface ObjectInfoEntry {
  input: { required?: Record<string, unknown[]>; optional?: Record<string, unknown[]>; hidden?: Record<string, unknown> }
  input_order?: { required?: string[]; optional?: string[] }
  output?: string[]
  output_node?: boolean
}
export type ObjectInfo = Record<string, ObjectInfoEntry>

export interface ApiNode {
  class_type: string
  inputs: Record<string, unknown>
  _meta?: { title?: string }
}
export type ApiWorkflow = Record<string, ApiNode>

interface UiInput {
  name: string
  type?: string
  link: number | null
  widget?: { name: string }
}
interface UiNode {
  id: number | string
  type: string
  mode?: number
  title?: string
  inputs?: UiInput[]
  outputs?: { name: string; type?: string; links?: number[] | null }[]
  widgets_values?: unknown[] | Record<string, unknown>
  properties?: Record<string, unknown>
}
interface LinkObj {
  id: number
  origin_id: number | string
  origin_slot: number
  target_id: number | string
  target_slot: number
  type?: string
}
type UiLink = LinkObj | [number, number | string, number, number | string, number, string?]
interface UiGraph {
  nodes: UiNode[]
  links: UiLink[]
  definitions?: { subgraphs?: Subgraph[] }
}
interface Subgraph extends UiGraph {
  id: string
  name?: string
  inputs: { name: string; type?: string; linkIds?: number[] }[]
  outputs: { name: string; type?: string; linkIds?: number[] }[]
}

type Ref = { k: 'node'; key: string; slot: number } | { k: 'lit'; v: unknown } | { k: 'none' }
const NONE: Ref = { k: 'none' }

/** Yalnız arayüzde var olan, çalışmayan düğümler */
const VIRTUAL = new Set(['Note', 'MarkdownNote', 'Reroute', 'PrimitiveNode', 'Label (rgthree)', 'Fast Groups Bypasser (rgthree)', 'Fast Groups Muter (rgthree)'])
/** AssetForge çıktıyı Save düğümlerinden toplar; önizlemeler gereksiz iş */
const PREVIEW = new Set(['PreviewImage', 'PreviewAudio', 'Preview3D', 'Preview3DAdvanced', 'Preview3DAnimation', 'MaskPreview', 'PreviewAny', 'PreviewMesh'])
const WIDGET_TYPES = new Set(['INT', 'FLOAT', 'STRING', 'BOOLEAN', 'COMBO'])
const CONTROL_VALUES = new Set(['fixed', 'increment', 'decrement', 'randomize'])

export function isUiWorkflow(v: unknown): v is UiGraph {
  const o = v as Record<string, unknown> | null
  return !!o && Array.isArray(o.nodes) && Array.isArray(o.links)
}

const linkObj = (l: UiLink): LinkObj => (Array.isArray(l) ? { id: l[0], origin_id: l[1], origin_slot: l[2], target_id: l[3], target_slot: l[4], type: l[5] } : l)

function isWidgetSpec(spec: unknown[] | undefined): boolean {
  if (!spec) return false
  const opts = (spec[1] ?? {}) as Record<string, unknown>
  if (opts.forceInput) return false
  return Array.isArray(spec[0]) || (typeof spec[0] === 'string' && WIDGET_TYPES.has(spec[0]))
}

function inputOrder(info: ObjectInfoEntry): string[] {
  const req = info.input_order?.required ?? Object.keys(info.input.required ?? {})
  const opt = info.input_order?.optional ?? Object.keys(info.input.optional ?? {})
  return [...req, ...opt]
}

type Spec = unknown[]
interface DynOption {
  key: string
  inputs?: { required?: Record<string, Spec>; optional?: Record<string, Spec> }
}
const dynOptions = (spec: Spec | undefined): DynOption[] | null => {
  const o = (spec?.[1] ?? {}) as { options?: unknown }
  return spec?.[0] === 'COMFY_DYNAMICCOMBO_V3' && Array.isArray(o.options) && o.options.every((x) => x && typeof x === 'object' && 'key' in x) ? (o.options as DynOption[]) : null
}

/**
 * Widget değerlerini giriş adlarına eşler. Seed’den sonraki "randomize" gibi denetim değerlerini atlar.
 * Dinamik seçimlerin (COMFY_DYNAMICCOMBO_V3) alt girişleri "ad.alt" adıyla yazılır.
 * uiInputs verilirse: arayüzde bağlantı yuvası olarak duran giriş widget sayılmaz, hiç görünmeyen zorunlu giriş
 * (ör. LOAD_3D gibi arayüz widget'ları) widget sayılır.
 */
export function mapWidgets(info: ObjectInfoEntry, values: UiNode['widgets_values'], uiInputs?: UiInput[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (!values) return out
  const req = info.input.required ?? {}
  const specOf = (name: string) => req[name] ?? info.input.optional?.[name]
  const isWidget = (name: string): boolean => {
    const spec = specOf(name)
    if (!uiInputs) return isWidgetSpec(spec) || !!dynOptions(spec)
    const entry = uiInputs.find((x) => x.name === name)
    if (entry) return !!entry.widget
    return isWidgetSpec(spec) || !!dynOptions(spec) || (name in req && !((spec?.[1] ?? {}) as Record<string, unknown>).forceInput)
  }
  if (!Array.isArray(values)) {
    for (const name of inputOrder(info)) if (name in values && isWidget(name)) out[name] = values[name]
    return out
  }
  let i = 0
  const take = (name: string, spec: Spec | undefined) => {
    if (i >= values.length) return
    const v = values[i++]
    out[name] = v
    const opts = (spec?.[1] ?? {}) as Record<string, unknown>
    const numeric = spec?.[0] === 'INT' || spec?.[0] === 'FLOAT'
    if (numeric && (opts.control_after_generate || /seed/i.test(name)) && typeof values[i] === 'string' && CONTROL_VALUES.has(values[i] as string)) i++
    const dyn = dynOptions(spec)
    const chosen = dyn?.find((o) => o.key === v)
    if (chosen) {
      for (const [sub, subSpec] of [...Object.entries(chosen.inputs?.required ?? {}), ...Object.entries(chosen.inputs?.optional ?? {})])
        if (isWidgetSpec(subSpec) || dynOptions(subSpec)) take(`${name}.${sub}`, subSpec)
    }
  }
  for (const name of inputOrder(info)) if (isWidget(name)) take(name, specOf(name))
  return out
}

interface Level {
  prefix: string
  graph: UiGraph
  links: Map<number, LinkObj>
  nodes: Map<string, UiNode>
  parentInput: (slot: number) => Ref
  children: Map<string, Level & { outputRef: (slot: number) => Ref }>
  overrides: Map<string, Record<string, unknown>>
}

export interface ConvertResult {
  workflow: ApiWorkflow
  /** Arayüzdeki model listeleri (properties.models): indirme adresi ve klasörü */
  models: { name: string; url?: string; directory?: string }[]
  notes: string[]
}

/** Arayüz biçimini API biçimine çevirir. Sunucuda olmayan düğüm türü varsa hata verir. */
export function uiToApi(ui: UiGraph, info: ObjectInfo): ConvertResult {
  const subgraphs = new Map((ui.definitions?.subgraphs ?? []).map((s) => [s.id, s]))
  const notes: string[] = []
  const models = new Map<string, { name: string; url?: string; directory?: string }>()

  const makeLevel = (graph: UiGraph, prefix: string, parentInput: (slot: number) => Ref): Level => {
    const lv: Level = {
      prefix,
      graph,
      links: new Map((graph.links ?? []).map((l) => linkObj(l)).map((l) => [l.id, l])),
      nodes: new Map(graph.nodes.map((n) => [String(n.id), n])),
      parentInput,
      children: new Map(),
      overrides: new Map()
    }
    for (const n of graph.nodes) {
      for (const m of (n.properties?.models as { name: string; url?: string; directory?: string }[] | undefined) ?? []) if (m?.name) models.set(m.name, m)
      const sg = subgraphs.get(n.type)
      if (!sg || n.mode === 2 || n.mode === 4) continue
      const widgetInputs = sg.inputs.filter((x) => WIDGET_TYPES.has(String(x.type ?? '').toUpperCase()))
      const proxies = n.properties?.proxyWidgets as [string, string][] | undefined
      const child = makeLevel(sg, `${prefix}${n.id}:`, (slot) => {
        const sgIn = sg.inputs[slot]
        if (!sgIn) return NONE
        const outer = n.inputs?.find((x) => x.name === sgIn.name)
        if (outer && outer.link !== null && outer.link !== undefined) return resolveLink(lv, outer.link)
        if (proxies?.length || !Array.isArray(n.widgets_values)) return NONE
        const idx = widgetInputs.indexOf(sgIn)
        return idx >= 0 && idx < n.widgets_values.length ? { k: 'lit', v: n.widgets_values[idx] } : NONE
      }) as Level & { outputRef: (slot: number) => Ref }
      // Yeni biçim: alt grafikten öne çıkarılan widget'lar (iç düğüm, widget adı) → dış değer
      if (proxies?.length && Array.isArray(n.widgets_values)) {
        proxies.forEach(([inner, wname], i) => {
          if (i >= (n.widgets_values as unknown[]).length) return
          const o = child.overrides.get(String(inner)) ?? {}
          o[wname] = (n.widgets_values as unknown[])[i]
          child.overrides.set(String(inner), o)
        })
      }
      child.outputRef = (slot) => {
        const l = [...child.links.values()].find((x) => String(x.target_id) === '-20' && x.target_slot === slot)
        return l ? resolveLink(child, l.id) : NONE
      }
      lv.children.set(String(n.id), child)
    }
    return lv
  }

  const resolveLink = (lv: Level, linkId: number, seen = new Set<string>()): Ref => {
    const l = lv.links.get(linkId)
    if (!l) return NONE
    if (String(l.origin_id) === '-10') return lv.parentInput(l.origin_slot)
    const tag = `${lv.prefix}${l.origin_id}:${l.origin_slot}`
    if (seen.has(tag)) return NONE
    seen.add(tag)
    const on = lv.nodes.get(String(l.origin_id))
    if (!on) return NONE
    const child = lv.children.get(String(on.id))
    if (child) return child.outputRef(l.origin_slot)
    if (on.mode === 2) return NONE
    if (on.type === 'Reroute') {
      const src = on.inputs?.[0]?.link
      return src === null || src === undefined ? NONE : resolveLink(lv, src, seen)
    }
    if (on.type === 'PrimitiveNode') return Array.isArray(on.widgets_values) && on.widgets_values.length ? { k: 'lit', v: on.widgets_values[0] } : NONE
    if (on.mode === 4 || PREVIEW.has(on.type)) {
      // Atlanan düğüm (ve çıkışı başka düğüme bağlı önizleme): çıkışla aynı türdeki ilk girişi geçirir
      const t = on.outputs?.[l.origin_slot]?.type
      const pass = on.inputs?.find((x) => x.link !== null && x.link !== undefined && (!t || x.type === t || t === '*'))
      return pass ? resolveLink(lv, pass.link!, seen) : NONE
    }
    if (VIRTUAL.has(on.type)) return NONE
    return { k: 'node', key: `${lv.prefix}${on.id}`, slot: l.origin_slot }
  }

  const root = makeLevel(ui, '', () => NONE)
  const workflow: ApiWorkflow = {}
  const missing = new Set<string>()

  const emit = (lv: Level) => {
    for (const n of lv.graph.nodes) {
      const child = lv.children.get(String(n.id))
      if (child) {
        emit(child)
        continue
      }
      if (subgraphs.has(n.type) || n.mode === 2 || n.mode === 4 || VIRTUAL.has(n.type) || PREVIEW.has(n.type)) continue
      const ni = info[n.type]
      if (!ni) {
        missing.add(n.type)
        continue
      }
      const inputs: Record<string, unknown> = { ...mapWidgets(ni, n.widgets_values, n.inputs ?? []), ...lv.overrides.get(String(n.id)) }
      for (const inp of n.inputs ?? []) {
        if (inp.link === null || inp.link === undefined) continue
        const r = resolveLink(lv, inp.link)
        const name = inp.widget?.name ?? inp.name
        if (r.k === 'node') inputs[name] = [r.key, r.slot]
        else if (r.k === 'lit') inputs[name] = r.v
      }
      workflow[`${lv.prefix}${n.id}`] = { class_type: n.type, inputs, _meta: { title: n.title ?? n.type } }
    }
  }
  emit(root)
  if (missing.size)
    throw new Error(
      L(
        `Sunucuda olmayan düğüm türleri: ${[...missing].join(', ')} — ComfyUI-Manager ile eksik custom node’ları kurun`,
        `Node types missing on the server: ${[...missing].join(', ')} — install the missing custom nodes with ComfyUI-Manager`,
        `服务器上缺少以下节点类型：${[...missing].join(', ')} — 请使用 ComfyUI-Manager 安装缺失的自定义节点`
      )
    )

  // Çıkış düğümüne ulaşmayan düğümleri at (önizlemeler atıldıktan sonra boşta kalanlar)
  const needed = new Set<string>()
  const visit = (id: string) => {
    if (needed.has(id) || !workflow[id]) return
    needed.add(id)
    for (const v of Object.values(workflow[id].inputs)) if (Array.isArray(v) && v.length === 2 && typeof v[0] === 'string') visit(v[0])
  }
  for (const [id, n] of Object.entries(workflow)) if (info[n.class_type]?.output_node) visit(id)
  for (const id of Object.keys(workflow))
    if (!needed.has(id)) {
      delete workflow[id]
      notes.push(L(`kullanılmayan düğüm atıldı: ${id}`, `unused node dropped: ${id}`, `已丢弃未使用的节点：${id}`))
    }
  if (!Object.keys(workflow).length) throw new Error(L('Workflow’da kayıt (Save) düğümü yok', 'The workflow has no Save node', '工作流中没有 Save 节点'))
  return { workflow, models: [...models.values()], notes }
}

/** Zorunlu girişi eksik düğümleri bulur (dönüştürme ve hazır paket testi için) */
export function missingInputs(wf: ApiWorkflow, info: ObjectInfo): string[] {
  const out: string[] = []
  for (const [id, n] of Object.entries(wf)) {
    const req = info[n.class_type]?.input.required ?? {}
    for (const name of Object.keys(req)) if (!(name in n.inputs)) out.push(`${id} ${n.class_type}.${name}`)
  }
  return out
}
