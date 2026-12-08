// SPDX-License-Identifier: AGPL-3.0-only
// Sitenin düğmesinden gelen istek (web: app/?start=signup | signin | guest). AccountGate bir kez okur; adresten silinir
// ki sayfa yenilenince ya da yer imine eklenince yeniden uygulanmasın.

export type StartIntent = 'signup' | 'signin' | 'guest'

export function readStart(): StartIntent | null {
  try {
    const u = new URL(window.location.href)
    const v = u.searchParams.get('start')
    if (!v) return null
    u.searchParams.delete('start')
    window.history.replaceState(null, '', u.pathname + u.search + u.hash)
    return v === 'signup' || v === 'signin' || v === 'guest' ? v : null
  } catch {
    return null
  }
}
