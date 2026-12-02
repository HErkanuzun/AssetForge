// SPDX-License-Identifier: AGPL-3.0-only
// Aynı projeyi birden çok kişi düzenlerken kaydetme: her yüklemeye bir sürüm numarası (rev) verilir.
// Kaydeden istemcinin sürümü eskiyse, onun değişiklikleri (yüklediği sürüme göre) diskteki güncel hale işlenir:
// farklı asset'leri, hatları, düğümleri düzenleyen kişilerin değişiklikleri birbirini silmez.
// Aynı alanı iki kişi aynı anda değiştirirse son kaydeden kazanır.
import type { Project } from '../shared/types'
import { merge3, same } from '../shared/merge'
import { loadProject, saveProject } from './project'

const HISTORY = 60
let counter = 0
const history = new Map<number, { dir: string; project: Project }>()

const strip = (p: Project): Project => {
  const { rev: _rev, ...rest } = p
  return rest as Project
}

function remember(dir: string, p: Project): number {
  const rev = ++counter
  history.set(rev, { dir, project: structuredClone(strip(p)) })
  for (const k of history.keys()) {
    if (history.size <= HISTORY) break
    history.delete(k)
  }
  return rev
}

export { merge3, same } from '../shared/merge'

/** Diskten yükler ve bu hale bir sürüm numarası verir */
export function loadSynced(dir: string): Project {
  const p = loadProject(dir)
  return { ...p, rev: remember(dir, p) }
}

/**
 * İstemcinin kaydı. Sürümü güncelse doğrudan yazılır; değilse güncel hale birleştirilir.
 * merged=true ise istemci dönen projeyi almalıdır (başkalarının değişiklikleri eklendi).
 */
export function saveSynced(dir: string, client: Project): { project: Project; rev: number; merged: boolean } {
  const mine = strip(client)
  const base = client.rev ? history.get(client.rev) : undefined
  let out = mine
  let merged = false
  if (base && base.dir === dir) {
    const theirs = loadProject(dir)
    if (!same(theirs, base.project)) {
      out = merge3(base.project, mine, theirs)
      merged = !same(out, mine)
    }
  }
  saveProject(dir, out)
  const rev = remember(dir, out)
  return { project: { ...out, rev }, rev, merged }
}

/** Asistan, MCP ya da sistem projeyi kendisi kaydetti: yayınlanacak hale sürüm numarası ver */
export function adoptSynced(dir: string, p: Project): Project {
  return { ...strip(p), rev: remember(dir, p) }
}
