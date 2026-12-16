// SPDX-License-Identifier: AGPL-3.0-only
// Niagara sistemi kurulumu: UE 5.8'in NiagaraToolsets araç setiyle (Unreal MCP) boş sisteme davranışa uygun
// emitter şablonu eklenir ve sprite renderer'ın materyali flipbook materyaliyle değiştirilir.
// Araç setinin JSON argüman biçimi sürüme göre değişebildiğinden birkaç biçim sırayla denenir.
import { BEHAVIOR_LABEL, NIAGARA_TEMPLATE } from '../../shared/vfx'
import type { VfxBehavior } from '../../shared/types'
import { runInUe, ueFindToolset, ueTool } from '../integrations/ue'
import { L } from '../../shared/i18n'

type Json = Record<string, unknown>

const upper = (k: string) => k.charAt(0).toUpperCase() + k.slice(1)

/** Anahtarları PascalCase'e çevirir (iç içe nesneler dahil, refPath hariç) */
export function pascalKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(pascalKeys)
  if (!v || typeof v !== 'object') return v
  return Object.fromEntries(Object.entries(v as Json).map(([k, x]) => [k === 'refPath' ? k : upper(k), pascalKeys(x)]))
}

/** Büyük/küçük harf duyarsız alan okuma (bool alanlarda "b" ön eki de denenir) */
export function field(o: unknown, key: string): unknown {
  if (!o || typeof o !== 'object') return undefined
  const want = key.toLowerCase()
  for (const [k, v] of Object.entries(o as Json)) if (k.toLowerCase() === want || k.toLowerCase() === 'b' + want) return v
  return undefined
}

/** Sprite renderer'ın indeksi (yoksa ilk renderer) */
export function spriteRendererIndex(topology: unknown): number {
  const list = (field(topology, 'renderers') as unknown[] | undefined) ?? []
  const sprite = list.find((r) => /sprite/i.test(String(field(r, 'rendererClass') ?? ''))) ?? list[0]
  const idx = Number(field(sprite, 'rendererIndex'))
  return Number.isFinite(idx) && idx >= 0 ? idx : 0
}

async function callVariants(ts: string, tool: string, variants: Json[]): Promise<unknown> {
  let last: Error | null = null
  for (const v of variants)
    for (const args of [v, pascalKeys(v) as Json]) {
      try {
        return await ueTool(ts, tool, args, 2 * 60 * 1000)
      } catch (e) {
        last = e as Error
      }
    }
  throw last ?? new Error(L(`${tool} çağrılamadı`, `Could not call ${tool}`, `无法调用 ${tool}`))
}

export interface NiagaraSpec {
  /** /Game/.../NS_Ad.NS_Ad */
  system: string
  /** /Game/.../MI_Ad.MI_Ad */
  material: string
  behavior: VfxBehavior
  emitterName: string
}

export async function buildNiagara(o: NiagaraSpec): Promise<string[]> {
  const ts = await ueFindToolset('AddEmitter')
  if (!ts)
    throw new Error(
      L(
        'Unreal’da Niagara araç seti açık değil (Edit → Plugins → “Niagara Toolsets”)',
        'The Niagara toolset is not enabled in Unreal (Edit → Plugins → “Niagara Toolsets”)',
        'Unreal 中未启用 Niagara 工具集（Edit → Plugins → “Niagara Toolsets”）'
      )
    )
  const template = NIAGARA_TEMPLATE[o.behavior]
  const added = await callVariants(ts, 'AddEmitter', [
    { system: { refPath: o.system }, templateEmitter: { refPath: template }, emitterName: o.emitterName },
    { system: o.system, templateEmitter: template, emitterName: o.emitterName }
  ])
  const topo = field(added, 'returnValue') ?? added
  const emitterName = String(field(topo, 'emitterName') ?? o.emitterName)
  const rendererIndex = spriteRendererIndex(topo)
  const propertyValues = JSON.stringify({ Material: o.material })
  const ref59 = { system: { refPath: o.system }, emitterName, rendererIndex }
  await callVariants(ts, 'SetRendererData', [
    { renderer: { system: o.system, emitterName, rendererIndex }, rendererData: { propertyValues } },
    { renderer: { system: { refPath: o.system }, emitterName, rendererIndex }, rendererData: { propertyValues } },
    // Unreal 5.9: renderer → rendererRef
    { rendererRef: ref59, rendererData: { propertyValues: JSON.stringify({ Material: { refPath: o.material } }) } },
    { rendererRef: ref59, rendererData: { propertyValues } }
  ])
  const save = await runInUe(`import unreal\nunreal.EditorAssetLibrary.save_asset(${JSON.stringify(o.system.split('.')[0])}, only_if_is_dirty=False)\n`)
  const name = o.system.split('/').pop()?.split('.')[0] ?? o.system
  const notes = [`Niagara: ${name} ← ${template.split('.').pop()} emitter (${BEHAVIOR_LABEL[o.behavior]}), sprite materyali ${o.material.split('.').pop()}`]
  if (!save.success) notes.push('Niagara sistemi kaydedilemedi; Unreal’da elle kaydedin')
  return notes
}
