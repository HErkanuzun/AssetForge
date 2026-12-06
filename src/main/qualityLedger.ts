// SPDX-License-Identifier: AGPL-3.0-only
// Kalite defteri: her kalite kontrolünün sonucu (model, tür, stil, puan, sorun türleri) bu bilgisayarda saklanır.
// Projeden bağımsızdır: bir modelin neyi iyi yaptığı her projede işe yarar. Son 3000 kayıt tutulur.
import fs from 'node:fs'
import path from 'node:path'
import { app } from 'electron'
import type { QualityEntry } from '../shared/modelScore'

const MAX = 3000
const file = (): string => path.join(app.getPath('userData'), 'quality-ledger.json')
let cache: QualityEntry[] | null = null

export function readLedger(): QualityEntry[] {
  if (cache) return cache
  try {
    const v = JSON.parse(fs.readFileSync(file(), 'utf8')) as unknown
    cache = Array.isArray(v) ? (v as QualityEntry[]).filter((e) => e && typeof e.gen === 'string' && typeof e.score === 'number') : []
  } catch {
    cache = []
  }
  return cache
}

function persist(): void {
  // Kalite kontrolü en sık birkaç saniyede bir biter: anında yazmak, kapanışta kaydın kaybolmasını önler
  try {
    const tmp = file() + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(readLedger()))
    fs.renameSync(tmp, file())
  } catch (e) {
    console.error('[quality] defter yazılamadı', (e as Error).message)
  }
}

export function appendLedger(e: QualityEntry): void {
  const list = readLedger()
  list.push(e)
  if (list.length > MAX) list.splice(0, list.length - MAX)
  persist()
}

export function clearLedger(): void {
  cache = []
  persist()
}
