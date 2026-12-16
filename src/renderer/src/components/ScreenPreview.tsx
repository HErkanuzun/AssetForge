// SPDX-License-Identifier: AGPL-3.0-only
// Ekran önizlemesi: bir arayüz ekranının Unreal'da (resources/python/ue_umg.py) nasıl kurulacağı, seçilen cihazın
// çerçevesinde. Unreal arayüzü kısa kenarı 1080 birim sayar; önizleme de aynı birimlerle çizer: telefonda çentik, yuvarlak
// köşeler ve güvenli alan (SafeZone), PC'de 16:9. Mobil hedefte öğeler büyüktür (umgPlan.scale) ve düğmeler parmakla
// basılacak boyuttadır (umgPlan.touch); PC ölçeğindeki bir ekranın telefonda ne kadar küçük kaldığı da görülür.
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { UmgPlan, UmgScreenPlan, UmgWidgetPlan } from '../../../shared/umg'
import { L } from '../../../shared/i18n'

export type PreviewDevice = 'pc' | 'phone' | 'tablet'

interface DeviceSpec {
  /** Unreal birimi (kısa kenar 1080) */
  w: number
  h: number
  /** güvenli alan payı: üst, sağ, alt, sol */
  inset: [number, number, number, number]
  radius: number
  notch: boolean
  /** ekranın gerçek yüksekliği (cm): birimlerin fiziksel boyutu */
  cm: number
  label: string
}

export const DEVICES: Record<PreviewDevice, DeviceSpec> = {
  pc: { w: 1920, h: 1080, inset: [0, 0, 0, 0], radius: 0, notch: false, cm: 30, label: L('PC (16:9)', 'PC (16:9)', '电脑（16:9）') },
  phone: { w: 2340, h: 1080, inset: [0, 132, 63, 132], radius: 150, notch: true, cm: 6.5, label: L('Telefon (yatay)', 'Phone (landscape)', '手机（横屏）') },
  tablet: { w: 1440, h: 1080, inset: [34, 0, 28, 0], radius: 70, notch: false, cm: 15, label: L('Tablet (4:3)', 'Tablet (4:3)', '平板电脑（4:3）') }
}

/** Unreal punto değeri → birim (Slate 96 / 72); başlıklar en çok 1,5 kat büyür (ue_umg.py text()) */
const fontUnits = (size: number, k: number) => Math.round(size * (size < 40 ? k : Math.min(k, 1.5))) * (4 / 3)

const toHex = (rgb: [number, number, number]) =>
  '#' +
  rgb
    .map((c) => {
      const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
      return Math.round(Math.max(0, Math.min(1, v)) * 255)
        .toString(16)
        .padStart(2, '0')
    })
    .join('')

/** birim → milimetre, seçilen cihazda */
export const unitsToMm = (units: number, device: PreviewDevice) => (units / 1080) * DEVICES[device].cm * 10

export function ScreenPreview({ plan, screen, device }: { plan: Pick<UmgPlan, 'scale' | 'touch' | 'accent'>; screen: UmgScreenPlan; device: PreviewDevice }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(560)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  const d = DEVICES[device]
  const k = plan.scale
  const accent = toHex(plan.accent)
  const fs = (n: number): CSSProperties => ({ fontSize: fontUnits(n, k) })
  const [top, right, bottom, left] = d.inset
  const safe: CSSProperties = { position: 'absolute', top, right, bottom, left }

  const button = (w: UmgWidgetPlan, size: number, fill: boolean, i: number) => (
    <div
      key={i}
      className="sp-button"
      style={{ background: accent, minWidth: plan.touch || undefined, minHeight: plan.touch || undefined, padding: `${4 * k}px ${12 * k}px`, ...(fill ? { alignSelf: 'stretch' } : {}), ...fs(size) }}
    >
      {w.label || '…'}
    </div>
  )
  const item = (w: UmgWidgetPlan, menu: boolean, i: number): ReactNode => {
    switch (w.type) {
      case 'button':
        return button(w, menu ? 24 : 18, menu, i)
      case 'bar':
        return (
          <div key={i} className="sp-bar" style={{ alignSelf: menu ? 'stretch' : undefined }}>
            <div style={fs(14)}>{w.label}</div>
            <div className="sp-bar-track" style={{ width: menu ? '100%' : 320 * k, height: 18 * k }}>
              <div style={{ background: w.color ? toHex(w.color) : accent }} />
            </div>
          </div>
        )
      case 'image':
      case 'icon': {
        const n = (w.type === 'icon' ? 64 : 160) * k
        return <div key={i} className="sp-image" style={{ width: n, height: n, alignSelf: menu ? 'center' : undefined }} />
      }
      case 'list':
        return (
          <div key={i} className="sp-list">
            <div style={{ ...fs(18), color: accent }}>{w.label}</div>
            {[0, 1, 2].map((j) => (
              <div key={j} style={fs(15)}>
                —
              </div>
            ))}
          </div>
        )
      case 'input':
        return (
          <div key={i} className="sp-input" style={{ width: menu ? undefined : 360 * k, alignSelf: menu ? 'stretch' : undefined, padding: `${6 * k}px ${10 * k}px`, ...fs(16) }}>
            {w.label}
          </div>
        )
      case 'panel':
        return (
          <div key={i} className="sp-panel" style={{ padding: `${12 * k}px ${16 * k}px`, alignSelf: menu ? 'stretch' : undefined, ...fs(16) }}>
            {w.label}
          </div>
        )
      default:
        return (
          <div key={i} style={{ ...fs(menu ? 22 : 18), textAlign: menu ? 'center' : undefined }}>
            {w.label}
          </div>
        )
    }
  }

  let body: ReactNode
  if (screen.layer === 'hud') {
    const g = (types: string[]) => screen.widgets.filter((w) => types.includes(w.type))
    const gap = 8 * k
    body = (
      <div style={safe}>
        <div className="sp-col" style={{ position: 'absolute', left: 40 * k, top: 40 * k, gap }}>
          {g(['bar', 'text']).map((w, i) => item(w, false, i))}
        </div>
        <div className="sp-col" style={{ position: 'absolute', right: 40 * k, top: 40 * k, gap, alignItems: 'flex-end' }}>
          {g(['list', 'icon', 'image']).map((w, i) => item(w, false, i))}
        </div>
        <div className="sp-row" style={{ position: 'absolute', left: '50%', bottom: 40 * k, transform: 'translateX(-50%)', gap: 12 * k }}>
          {g(['button', 'input', 'panel']).map((w, i) => item(w, false, i))}
        </div>
      </div>
    )
  } else {
    const menu = screen.layer === 'menu'
    body = (
      <>
        <div className="sp-dim" style={{ opacity: menu ? 0.85 : 0.5 }} />
        <div style={safe}>
          <div className={menu ? 'sp-col sp-center' : 'sp-col sp-center sp-popup'} style={{ width: menu ? 460 * k : undefined, gap: 12 * k, padding: menu ? 0 : `${28 * k}px ${32 * k}px` }}>
            <div style={{ ...fs(menu ? 56 : 32), color: accent, textAlign: 'center', marginBottom: (menu ? 28 : 16) * k }}>{screen.title}</div>
            {screen.widgets.map((w, i) => item(w, true, i))}
          </div>
        </div>
      </>
    )
  }

  const scale = width / d.w
  return (
    <div ref={box} className="sp-frame" style={{ aspectRatio: `${d.w} / ${d.h}`, borderRadius: d.radius * scale }}>
      <div className="sp-stage" style={{ width: d.w, height: d.h, transform: `scale(${scale})`, borderRadius: d.radius }}>
        <div className="sp-game" />
        {body}
        {d.inset.some(Boolean) && <div className="sp-safe" style={safe} />}
        {d.notch && <div className="sp-notch" />}
        {device === 'phone' && <div className="sp-home" />}
      </div>
    </div>
  )
}

/** Önizlemenin altındaki ölçü notu: en küçük yazı ve düğme yüksekliği seçilen cihazda kaç milimetre */
export function previewMeasures(plan: Pick<UmgPlan, 'scale' | 'touch'>, screen: UmgScreenPlan, device: PreviewDevice) {
  const hud = screen.layer === 'hud'
  const sizes = screen.widgets.map((w) => (w.type === 'bar' ? 14 : w.type === 'list' ? 15 : w.type === 'button' ? (hud ? 18 : 24) : w.type === 'text' ? (hud ? 18 : 22) : 16))
  const minFont = sizes.length ? Math.min(...sizes) : hud ? 18 : 22
  const textMm = unitsToMm(fontUnits(minFont, plan.scale) * 0.72, device) // büyük harf yüksekliği ≈ punto × 0,72
  const hasButton = screen.widgets.some((w) => w.type === 'button')
  const buttonUnits = Math.max(plan.touch, fontUnits(hud ? 18 : 24, plan.scale) * 1.25 + 8 * plan.scale)
  return { textMm, buttonMm: hasButton ? unitsToMm(buttonUnits, device) : null }
}
