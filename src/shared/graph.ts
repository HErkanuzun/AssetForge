// SPDX-License-Identifier: AGPL-3.0-only
// Pipeline grafiği üzerinde saf yardımcılar (Electron'a bağımlı değil, test edilir).
import type { Pipeline } from './types'
import { L } from './i18n'

/** Kaynaktan hedefe çalışma sırası; eşit seviyede soldan sağa (x konumu). Döngü varsa hata. */
export function topoSort(p: Pipeline): string[] {
  const indeg = new Map(p.nodes.map((n) => [n.id, 0]))
  for (const e of p.edges) if (indeg.has(e.target) && indeg.has(e.source)) indeg.set(e.target, (indeg.get(e.target) ?? 0) + 1)
  const order: string[] = []
  const queue = [...p.nodes]
    .sort((a, b) => a.position.x - b.position.x)
    .filter((n) => indeg.get(n.id) === 0)
    .map((n) => n.id)
  while (queue.length) {
    const id = queue.shift()!
    order.push(id)
    for (const e of p.edges.filter((e) => e.source === id)) {
      const d = (indeg.get(e.target) ?? 0) - 1
      indeg.set(e.target, d)
      if (d === 0) queue.push(e.target)
    }
  }
  if (order.length !== p.nodes.length)
    throw new Error(L('Pipeline döngü içeriyor (bir node kendine geri bağlanmış)', 'The pipeline has a cycle (a node is connected back to itself)', '管线中存在循环（某个节点连接回自己）'))
  return order
}

/** Bir node'u besleyen tüm üst node'lar */
export function ancestors(p: Pipeline, id: string): Set<string> {
  const out = new Set<string>()
  const stack = [id]
  while (stack.length) {
    const cur = stack.pop()!
    for (const e of p.edges) {
      if (e.target === cur && !out.has(e.source)) {
        out.add(e.source)
        stack.push(e.source)
      }
    }
  }
  return out
}

/** Bir node'un etkilediği tüm alt node'lar */
export function descendants(p: Pipeline, id: string): Set<string> {
  const out = new Set<string>()
  const stack = [id]
  while (stack.length) {
    const cur = stack.pop()!
    for (const e of p.edges) {
      if (e.source === cur && !out.has(e.target)) {
        out.add(e.target)
        stack.push(e.target)
      }
    }
  }
  return out
}

/** Kalite kontrol geri bildirimini kabul eden düğümler: Prompt Motoru, kendi promptunu yazan Kimodo ve Ajan Görevi */
export const FEEDBACK_NODES = new Set(['prompt.generate', 'anim.kimodo', 'agent.task', 'rig.assembly'])

/** QA node'una en yakın, geri bildirim alabilen üst düğüm (geriye doğru BFS) */
export function nearestPrompt(p: Pipeline, qaId: string): string | null {
  const types = new Map(p.nodes.map((n) => [n.id, n.type]))
  const seen = new Set<string>([qaId])
  let frontier = [qaId]
  while (frontier.length) {
    const next: string[] = []
    for (const cur of frontier)
      for (const e of p.edges)
        if (e.target === cur && !seen.has(e.source)) {
          if (FEEDBACK_NODES.has(types.get(e.source) ?? '')) return e.source
          seen.add(e.source)
          next.push(e.source)
        }
    frontier = next
  }
  return null
}

/** Kaynak düğümler: yeniden üretilmesi anlamsız (asset girişi, hazır dosya) */
const SOURCE_NODES = new Set(['asset.input', 'model.file', 'image.file'])

/**
 * Aday üretiminde yeniden çalışacak düğümler: QA'yı besleyen, (varsa) prompt düğümünden sonra gelen üretim adımları.
 * Prompt'un kendisi ve kaynak düğümler aynı kalır.
 */
export function candidateBranch(p: Pipeline, qaId: string, promptId: string | null): Set<string> {
  const types = new Map(p.nodes.map((n) => [n.id, n.type]))
  const up = ancestors(p, qaId)
  const after = promptId ? descendants(p, promptId) : null
  return new Set([...up].filter((id) => id !== promptId && !SOURCE_NODES.has(types.get(id) ?? '') && (!after || after.has(id))))
}
