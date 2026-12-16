// SPDX-License-Identifier: AGPL-3.0-only
// Gereksinim durumunun arayüzdeki önbelleği (main/needs.ts): uygulama açılınca, ayarlar değişince ve bağlantı
// bitince yenilenir. Motor seçicileri (Claude Code / Codex / API) kurulu olmayanı "kurulu değil" diye gösterir.
import { useEffect, useState } from 'react'
import type { AiEngine } from '../../shared/aiFill'
import { L } from '../../shared/i18n'
import { usableEngine, type NeedId, type NeedsQuery, type NeedsReport, type NeedState } from '../../shared/needs'

let report: NeedsReport | null = null
const subs = new Set<(r: NeedsReport | null) => void>()
let inflight: Promise<NeedsReport | null> | null = null

export function needsNow(): NeedsReport | null {
  return report
}

/** Durumu yeniden sorar (aynı anda birden çok çağrı tek istekte birleşir) */
export function refreshNeeds(): Promise<NeedsReport | null> {
  if (inflight) return inflight
  inflight = window.forge.needs
    .status()
    .then(
      (r) => {
        report = r ?? null
        for (const f of subs) f(report)
        return report
      },
      () => report
    )
    .finally(() => {
      inflight = null
    })
  return inflight
}

/** Durum değişince yeniden çizilir */
export function useNeeds(): NeedsReport | null {
  const [r, setR] = useState(report)
  useEffect(() => {
    subs.add(setR)
    if (!report) refreshNeeds()
    return () => {
      subs.delete(setR)
    }
  }, [])
  return r
}

const ENGINE_LABELS = (): Record<AiEngine, string> => ({
  'claude-code': L('Claude Code (abonelik)', 'Claude Code (subscription)', 'Claude Code（订阅）'),
  codex: L('Codex (abonelik)', 'Codex (subscription)', 'Codex（订阅）'),
  api: L('API (Ayarlar’daki model)', 'API (model in Settings)', 'API（设置中的模型）')
})

/** Motor seçeneği; hazır değilse adında söylenir (seçicide seçili duranın üstünde de görünür) */
export function engineOptions(r: NeedsReport | null = report): { value: AiEngine; label: string; ok: boolean; why?: string }[] {
  const names = ENGINE_LABELS()
  return (['claude-code', 'codex', 'api'] as AiEngine[]).map((value) => {
    const st = r?.engines[value]
    const ok = st ? st.ok : true
    return { value, label: ok ? names[value] : `${names[value]} — ${L('kurulu değil', 'not set up', '未配置')}`, ok, why: st?.why }
  })
}

/** Kayıtlı motor bu bilgisayarda hazır değilse hazır olan ilki */
export const engineFor = (saved: AiEngine): AiEngine => usableEngine(saved, report?.engines)

// ── Hat başlamadan önceki denetim (pencereyi components/Needs.tsx NeedsHost çizer) ─────────────────────────────────

export interface NeedsPending {
  miss: NeedState[]
  res: (start: boolean) => void
}
let prompt: ((p: NeedsPending) => void) | null = null
/** NeedsHost kaydolur; dönen işlev kaydı siler */
export function setNeedsPrompt(fn: (p: NeedsPending) => void): () => void {
  prompt = fn
  return () => {
    if (prompt === fn) prompt = null
  }
}

/** "Yine de başlat" denen eksikler bir süre yeniden sorulmaz (Atölye aynı anda birkaç hat başlatır) */
const accepted = new Map<NeedId, number>()
const ACCEPT_MS = 2 * 60 * 1000
export function acceptNeeds(miss: NeedState[]): void {
  for (const m of miss) accepted.set(m.id, Date.now())
}

/** Hat(lar) başlamadan önce: eksik yoksa ya da kullanıcı "Yine de başlat" derse true */
export async function ensureNeeds(q: NeedsQuery): Promise<boolean> {
  let miss: NeedState[]
  try {
    miss = (await window.forge.needs.check(q)) ?? []
  } catch {
    return true // denetim çalışmazsa üretimi engellemez
  }
  miss = miss.filter((m) => Date.now() - (accepted.get(m.id) ?? 0) > ACCEPT_MS)
  if (!miss.length || !prompt) return true
  const show = prompt
  return new Promise((res) => show({ miss, res }))
}
