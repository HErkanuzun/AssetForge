// SPDX-License-Identifier: AGPL-3.0-only
// Süs animasyonları yalnız bakılırken oynasın: pencere odakta, sekme görünür, öğe ekranda ve kullanıcı son AMBIENT_IDLE_MS
// içinde fareyi ya da klavyeyi kullanmış. Değilse öğeye data-still konur ve CSS animation-play-state: paused ile durur;
// geri gelinince kaldığı yerden sürer. Ölçüm (RTX 3070, 1484×942): Ana sayfa görseli oynarken ~%38 çekirdek, dururken %0.
// Unreal'da çalışırken yan ekranda açık duran AssetForge böylece hiç işlemci harcamaz. Doku önizlemesinin kendiliğinden
// dönüşü de aynı kuralla durur (watchAmbient); kullanıcının kendi döndürmesi her zaman çalışır.
import { useEffect, type RefObject } from 'react'

export const AMBIENT_IDLE_MS = 60_000

export interface AmbientState {
  focused: boolean
  visible: boolean
  inView: boolean
  idleFor: number
}

export function ambientActive(s: AmbientState, idleMs = AMBIENT_IDLE_MS): boolean {
  return s.focused && s.visible && s.inView && s.idleFor < idleMs
}

const INPUT = ['pointermove', 'pointerdown', 'keydown', 'wheel'] as const

/** Öğenin "bakılıyor" durumunu izler; değiştikçe cb(on) çağrılır (ilk değer hemen). Dönen işlev izlemeyi bırakır. */
export function watchAmbient(el: Element, cb: (on: boolean) => void, idleMs = AMBIENT_IDLE_MS): () => void {
  let inView = true
  let last = Date.now()
  let timer = 0
  let shown: boolean | null = null
  const apply = (): void => {
    const on = ambientActive({ focused: document.hasFocus(), visible: !document.hidden, inView, idleFor: Date.now() - last }, idleMs)
    if (on === shown) return
    shown = on
    cb(on)
  }
  // Tek zamanlayıcı: her girdide yeniden kurulmaz; süresi dolunca kalan süreye göre yeniden kurulur
  const arm = (): void => {
    window.clearTimeout(timer)
    timer = window.setTimeout(
      () => {
        if (Date.now() - last >= idleMs) apply()
        else arm()
      },
      Math.max(0, idleMs - (Date.now() - last)) + 50
    )
  }
  const onInput = (): void => {
    const wasIdle = Date.now() - last >= idleMs
    last = Date.now()
    if (wasIdle) {
      apply()
      arm()
    }
  }
  const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver((es) => ((inView = es.some((e) => e.isIntersecting)), apply())) : null
  io?.observe(el)
  for (const ev of INPUT) window.addEventListener(ev, onInput, { passive: true, capture: true })
  window.addEventListener('focus', apply)
  window.addEventListener('blur', apply)
  document.addEventListener('visibilitychange', apply)
  apply()
  arm()
  return () => {
    window.clearTimeout(timer)
    io?.disconnect()
    for (const ev of INPUT) window.removeEventListener(ev, onInput, { capture: true })
    window.removeEventListener('focus', apply)
    window.removeEventListener('blur', apply)
    document.removeEventListener('visibilitychange', apply)
  }
}

/** CSS animasyonları için: bakılmıyorken öğeye data-still konur (stilde animation-play-state: paused) */
export function useAmbientMotion(ref: RefObject<HTMLElement | null>, idleMs = AMBIENT_IDLE_MS): void {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    return watchAmbient(el, (on) => el.toggleAttribute('data-still', !on), idleMs)
  }, [ref, idleMs])
}
