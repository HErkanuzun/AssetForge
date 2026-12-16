// SPDX-License-Identifier: AGPL-3.0-only
// Ses kadrosu: asset'in konuşan karakterini bulur ve Proje Kitabı'ndaki sabit sesini döndürür.
import type { AssetSpec, Bible, VoiceCast } from './types'
import { L } from './i18n'

const SPEAKER_KEYS = ['Karakter', L('Konuşan', 'Speaker', '发言者'), 'Konusan', 'Character', 'Speaker', 'NPC']

/** Konuşan: tablo sütunu → ana asset (kit üyesiyse) → yok */
export function speakerOf(asset: AssetSpec, parent?: AssetSpec): string {
  for (const k of SPEAKER_KEYS) {
    const hit = Object.entries(asset.extra ?? {}).find(([key]) => key.toLocaleLowerCase('tr') === k.toLocaleLowerCase('tr'))
    if (hit && hit[1].trim()) return hit[1].trim()
  }
  if (parent && (parent.kind === 'character' || parent.kind === 'creature')) return parent.name
  return ''
}

const norm = (s: string) => s.toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim()

export function castFor(bible: Bible, asset: AssetSpec, parent?: AssetSpec, provider?: VoiceCast['provider']): VoiceCast | undefined {
  const who = norm(speakerOf(asset, parent))
  if (!who) return undefined
  return (bible.voices ?? []).find((v) => norm(v.character) === who && (!provider || v.provider === provider))
}
