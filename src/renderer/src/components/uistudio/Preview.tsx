// SPDX-License-Identifier: AGPL-3.0-only
// Arayüz Stüdyosu önizlemesi: temanın dokuları (9 dilimli, Unreal'a gidenlerin aynısı), hareketi ve sesleriyle çalışan
// küçük bir oyun menüsü. Fare ve klavye (↑ ↓ ← → Enter Esc) ile gezilir; Ayarlar'daki kaydırıcılar önizlemenin müzik ve
// efekt sesini gerçekten değiştirir.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { FONT_STACK, buttonText, easeCss, luminance, type UiImage, type UiPart } from '../../../../shared/uiStudio'
import { L } from '../../../../shared/i18n'
import type { UiEvent, UiTheme } from '../../../../shared/types'

export interface Skin {
  imgs: Record<UiPart, UiImage>
  urls: Record<UiPart, string>
  pad: number
}
type Play = (e: UiEvent, pitch?: number) => void
type Screen = 'menu' | 'settings' | 'quit' | 'loading'
const SLIDER_STEP = 0.05

const px = (q: number[]) => q.map((v) => `${v}px`).join(' ')
/** border-image dilimi: dokular 2 kat yoğunlukta çizilir */
const slice = (img: UiImage) => `${img.nine.map((v) => Math.round((v * img.w) / img.size[0])).join(' ')} fill`

export function skinVars(t: UiTheme, s: Skin): CSSProperties {
  const b = s.imgs.button
  const p = s.imgs.panel
  const tr = s.imgs.sliderBar
  const th = s.imgs.sliderThumb
  const ck = s.imgs.checkOff
  const M = t.motion
  const upper = t.font === 'condensed' || t.font === 'mono'
  return {
    '--bg': t.palette.bg,
    '--panel': t.palette.panel,
    '--accent': t.palette.accent,
    '--text': t.palette.text,
    '--muted': t.palette.muted,
    '--danger': t.palette.danger,
    '--success': t.palette.success,
    '--btn-text': buttonText(t),
    '--font': FONT_STACK[t.font],
    '--tt': upper ? 'uppercase' : 'none',
    '--ls': upper ? '0.08em' : '0.01em',
    '--dur': `${M.duration}ms`,
    '--ease': easeCss(M.ease),
    '--hs': String(M.hoverScale),
    '--hl': `${-M.hoverLift}px`,
    '--ps': String(M.pressScale),
    '--pd': `${M.pressDepth}px`,
    '--pad': `${s.pad}px`,
    '--radius': `${t.shape.radius}px`,
    '--b-n': `url(${s.urls.button})`,
    '--b-h': `url(${s.urls.buttonHover})`,
    '--b-p': `url(${s.urls.buttonPressed})`,
    '--b-d': `url(${s.urls.buttonDisabled})`,
    '--b-slice': slice(b),
    '--b-width': px(b.nine),
    '--b-height': `${b.size[1]}px`,
    '--b-minw': `${b.size[0]}px`,
    '--p-img': `url(${s.urls.panel})`,
    '--p-slice': slice(p),
    '--p-width': px(p.nine),
    '--t-img': `url(${s.urls.sliderBar})`,
    '--f-img': `url(${s.urls.sliderFill})`,
    '--s-slice': slice(tr),
    '--s-width': px(tr.nine),
    '--s-height': `${tr.size[1]}px`,
    '--s-edge': `${tr.nine[0] + tr.nine[2]}px`,
    '--th-size': `${th.size[0]}px`,
    '--ck-size': `${ck.size[0]}px`,
    '--p-in': `${Math.max(0, p.nine[1] - s.pad) + 4}px`,
    '--vig': luminance(t.palette.bg) > 0.45 ? 'rgba(0, 0, 0, 0.07)' : 'rgba(0, 0, 0, 0.45)'
  } as CSSProperties
}

export function UiBtn(props: {
  label: string
  focus: boolean
  off?: boolean
  selected?: boolean
  small?: boolean
  ripple: boolean
  skin: Skin
  radius: number
  onHover: () => void
  onAct: () => void
}) {
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number }[]>([])
  const seq = useRef(0)
  const [shake, setShake] = useState(0)
  const pad = props.skin.pad
  const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!props.ripple || props.off) return
    const box = e.currentTarget.getBoundingClientRect()
    const id = ++seq.current
    setRipples((r) => [...r.slice(-3), { id, x: e.clientX - box.left - pad, y: e.clientY - box.top - pad }])
    setTimeout(() => setRipples((r) => r.filter((x) => x.id !== id)), 650)
  }
  return (
    <button
      type="button"
      tabIndex={-1}
      className={`uip-btn ${props.focus ? 'focus' : ''} ${props.off ? 'off' : ''} ${props.selected ? 'sel' : ''} ${props.small ? 'small' : ''} ${shake ? 'shake' : ''}`}
      aria-disabled={props.off || undefined}
      onPointerEnter={props.onHover}
      onPointerDown={down}
      onClick={() => {
        if (props.off) {
          setShake((x) => x + 1)
          setTimeout(() => setShake(0), 420)
        }
        props.onAct()
      }}
    >
      {props.ripple && (
        <span className="uip-ripples" style={{ borderRadius: props.radius }}>
          {ripples.map((r) => (
            <i key={r.id} style={{ left: r.x, top: r.y }} />
          ))}
        </span>
      )}
      <span className="uip-label">{props.label}</span>
    </button>
  )
}

export function UiSlider(props: { label: string; value: number; focus: boolean; skin: Skin; onHover: () => void; onChange: (v: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef(false)
  const pad = props.skin.pad
  const at = (clientX: number) => {
    const box = ref.current!.getBoundingClientRect()
    const v = (clientX - box.left - pad) / Math.max(1, box.width - pad * 2)
    props.onChange(Math.round(Math.min(1, Math.max(0, v)) / SLIDER_STEP) * SLIDER_STEP)
  }
  return (
    <div className={`uip-row ${props.focus ? 'focus' : ''}`} onPointerEnter={props.onHover}>
      <span className="uip-row-label">{props.label}</span>
      <div
        ref={ref}
        className="uip-slider"
        onPointerDown={(e) => {
          drag.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
          at(e.clientX)
        }}
        onPointerMove={(e) => drag.current && at(e.clientX)}
        onPointerUp={() => (drag.current = false)}
      >
        <div className="uip-track" />
        <div className="uip-fill" style={{ width: `calc(var(--s-edge) + (100% - var(--s-edge)) * ${props.value})` }} />
        <img className="uip-thumb" src={props.skin.urls.sliderThumb} alt="" draggable={false} style={{ left: `calc(${pad}px + (100% - ${pad * 2}px) * ${props.value})` }} />
      </div>
      <code className="uip-val">{Math.round(props.value * 100)}</code>
    </div>
  )
}

export function UiCheck(props: { label: string; on: boolean; focus: boolean; skin: Skin; onHover: () => void; onToggle: () => void }) {
  return (
    <div className={`uip-row ${props.focus ? 'focus' : ''}`} onPointerEnter={props.onHover}>
      <span className="uip-row-label">{props.label}</span>
      <button type="button" tabIndex={-1} className="uip-check" onClick={props.onToggle}>
        <img src={props.on ? props.skin.urls.checkOn : props.skin.urls.checkOff} alt="" draggable={false} />
      </button>
    </div>
  )
}

interface PreviewProps {
  theme: UiTheme
  skin: Skin
  title: string
  play: Play
  musicVol: number
  uiVol: number
  setMusicVol: (v: number) => void
  setUiVol: (v: number) => void
  onScreen?: (s: Screen) => void
}

const DIFF = () => [L('Kolay', 'Easy', '简单'), L('Normal', 'Normal', '普通'), L('Zor', 'Hard', '困难')]

export default function UiPreview(props: PreviewProps) {
  const { theme, skin, play } = props
  const [screen, setScreenRaw] = useState<Screen>('menu')
  const [focus, setFocus] = useState(0)
  const [subs, setSubs] = useState(true)
  const [diff, setDiff] = useState(1)
  const [load, setLoad] = useState(0)
  const onScreen = props.onScreen
  const setScreen = (s: Screen) => {
    setScreenRaw(s)
    setFocus(0)
    onScreen?.(s)
  }
  // Yükleme ekranı: çubuk dolar, menüye döner
  useEffect(() => {
    if (screen !== 'loading') return
    let v = 0
    const t = setInterval(() => {
      v = Math.min(1, v + 0.06)
      setLoad(v)
      if (v >= 1) {
        clearInterval(t)
        setTimeout(() => {
          setScreenRaw('menu')
          setFocus(0)
          onScreen?.('menu')
        }, 250)
      }
    }, 70)
    return () => clearInterval(t)
  }, [screen, onScreen])

  const menu = [
    { id: 'new', label: L('Yeni oyun', 'New game', '新游戏') },
    { id: 'continue', label: L('Devam et', 'Continue', '继续'), off: true },
    { id: 'settings', label: L('Ayarlar', 'Settings', '设置') },
    { id: 'quit', label: L('Çıkış', 'Quit', '退出') }
  ]
  const items: Record<Screen, string[]> = {
    menu: menu.map((m) => m.id),
    settings: ['music', 'sfx', 'subs', 'diff', 'back'],
    quit: ['yes', 'no'],
    loading: []
  }
  const list = items[screen]
  const hover = (i: number) => {
    if (i === focus) return
    setFocus(i)
    play('hover')
  }
  const sliderSet = (which: 'music' | 'sfx', v: number) => {
    const old = which === 'music' ? props.musicVol : props.uiVol
    if (Math.abs(v - old) < 1e-6) return
    if (which === 'music') props.setMusicVol(v)
    else props.setUiVol(v)
    play('slider', Math.round(v * 12))
  }
  const act = (id: string) => {
    if (id === 'new') {
      play('confirm')
      setLoad(0)
      setScreen('loading')
    } else if (id === 'continue') play('error')
    else if (id === 'settings') {
      play('open')
      setScreen('settings')
    } else if (id === 'quit') {
      play('open')
      setScreen('quit')
    } else if (id === 'subs') {
      play(subs ? 'toggleOff' : 'toggleOn')
      setSubs(!subs)
    } else if (id === 'back' || id === 'no') {
      play('back')
      setTimeout(() => play('close'), 40)
      setScreen('menu')
    } else if (id === 'yes') {
      play('confirm')
      setScreen('menu')
    }
  }
  const key = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (screen === 'loading') return
    const k = e.key
    if (k === 'ArrowDown' || k === 'ArrowUp' || ((k === 'ArrowLeft' || k === 'ArrowRight') && screen === 'quit')) {
      e.preventDefault()
      const d = k === 'ArrowDown' || k === 'ArrowRight' ? 1 : -1
      const n = (focus + d + list.length) % list.length
      setFocus(n)
      play('move')
    } else if (k === 'ArrowLeft' || k === 'ArrowRight') {
      e.preventDefault()
      const d = k === 'ArrowRight' ? 1 : -1
      const id = list[focus]
      if (id === 'music' || id === 'sfx') {
        const v = id === 'music' ? props.musicVol : props.uiVol
        sliderSet(id, Math.round(Math.min(1, Math.max(0, v + d * SLIDER_STEP)) / SLIDER_STEP) * SLIDER_STEP)
      } else if (id === 'diff') {
        const n = Math.min(2, Math.max(0, diff + d))
        if (n !== diff) {
          setDiff(n)
          play('tab')
        } else play('error')
      }
    } else if (k === 'Enter' || k === ' ') {
      e.preventDefault()
      act(list[focus])
    } else if (k === 'Escape') {
      e.preventDefault()
      if (screen !== 'menu') act('back')
    }
  }
  const btn = (id: string, label: string, i: number, o: { off?: boolean; small?: boolean } = {}) => (
    <UiBtn key={id} label={label} focus={focus === i} off={o.off} small={o.small} ripple={theme.motion.ripple} skin={skin} radius={theme.shape.radius} onHover={() => hover(i)} onAct={() => act(id)} />
  )
  return (
    <div className={`uip focus-${theme.motion.focus}`} tabIndex={0} onKeyDown={key} style={skinVars(theme, skin)}>
      <div className="uip-bg" />
      {(screen === 'menu' || screen === 'quit') && (
        <div className="uip-menu">
          <h1 className="uip-title">{props.title}</h1>
          <p className="uip-sub">{L('Bir tuşa basın ya da seçin', 'Press a key or choose', '按任意键或选择')}</p>
          {menu.map((m, i) =>
            screen === 'menu' ? (
              btn(m.id, m.label, i, { off: m.off })
            ) : (
              <UiBtn key={m.id} label={m.label} focus={false} off={m.off} ripple={false} skin={skin} radius={theme.shape.radius} onHover={() => {}} onAct={() => {}} />
            )
          )}
        </div>
      )}
      {screen === 'settings' && (
        <div className="uip-panel">
          <h2>{L('Ayarlar', 'Settings', '设置')}</h2>
          <UiSlider label={L('Müzik', 'Music', '音乐')} value={props.musicVol} focus={focus === 0} skin={skin} onHover={() => hover(0)} onChange={(v) => sliderSet('music', v)} />
          <UiSlider label={L('Efektler', 'Effects', '音效')} value={props.uiVol} focus={focus === 1} skin={skin} onHover={() => hover(1)} onChange={(v) => sliderSet('sfx', v)} />
          <UiCheck label={L('Altyazılar', 'Subtitles', '字幕')} on={subs} focus={focus === 2} skin={skin} onHover={() => hover(2)} onToggle={() => act('subs')} />
          <div className={`uip-row ${focus === 3 ? 'focus' : ''}`} onPointerEnter={() => hover(3)}>
            <span className="uip-row-label">{L('Zorluk', 'Difficulty', '难度')}</span>
            <div className="uip-tabs">
              {DIFF().map((d, i) => (
                <UiBtn
                  key={d}
                  label={d}
                  small
                  selected={diff === i}
                  focus={false}
                  ripple={theme.motion.ripple}
                  skin={skin}
                  radius={theme.shape.radius}
                  onHover={() => {}}
                  onAct={() => {
                    if (i !== diff) {
                      setDiff(i)
                      play('tab')
                    }
                  }}
                />
              ))}
            </div>
          </div>
          <div className="uip-foot">{btn('back', L('Geri', 'Back', '返回'), 4, { small: true })}</div>
        </div>
      )}
      {screen === 'quit' && (
        <>
          <div className="uip-dim" />
          <div className="uip-panel uip-dialog">
            <h2>{L('Oyundan çıkılsın mı?', 'Quit the game?', '要退出游戏吗？')}</h2>
            <p>{L('Kaydedilmemiş ilerleme kaybolur.', 'Unsaved progress will be lost.', '未保存的进度会丢失。')}</p>
            <div className="uip-foot">
              {btn('yes', L('Evet', 'Yes', '是'), 0, { small: true })}
              {btn('no', L('Hayır', 'No', '否'), 1, { small: true })}
            </div>
          </div>
        </>
      )}
      {screen === 'loading' && (
        <div className="uip-loading">
          <h2>{L('Yükleniyor…', 'Loading…', '正在加载…')}</h2>
          <div className="uip-slider static">
            <div className="uip-track" />
            <div className="uip-fill" style={{ width: `calc(var(--s-edge) + (100% - var(--s-edge)) * ${load})` }} />
          </div>
        </div>
      )}
      <div className="uip-hint">↑ ↓ ← → · Enter · Esc</div>
    </div>
  )
}
