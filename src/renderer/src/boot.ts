// SPDX-License-Identifier: AGPL-3.0-only
// Web sürümünün açılış perdesi: siteden gelirken kapanan perde (scripts/landing/site.css #wipe) burada kapalı başlar
// (vite.cloud.config.ts index.html'e #boot olarak ekler) ve uygulama ilk kez çizilince sağa kayarak açılır; ardından
// menü ve sayfa kısa bir girişle belirir. Masaüstü sürümünde #boot yoktur, bu çağrılar hiçbir şey yapmaz.

let done = false

/** Uygulama (ya da giriş ekranı) çizildi: perde açılır, birkaç yüz milisaniye sonra kaldırılır */
export function bootDone(): void {
  if (done) return
  done = true
  const boot = document.getElementById('boot')
  if (!boot) return
  const root = document.documentElement
  // İki kare bekle: React'in ilk çizimi ekrana geçsin, perde boş bir sayfanın üstünden açılmasın
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      boot.classList.add('out')
      root.classList.add('arrive')
      setTimeout(() => boot.remove(), 900)
      setTimeout(() => root.classList.remove('arrive'), 1600)
    })
  )
}

/** Bir şey takılırsa perde yine de açılır */
export function bootFallback(ms = 8000): void {
  setTimeout(bootDone, ms)
}
