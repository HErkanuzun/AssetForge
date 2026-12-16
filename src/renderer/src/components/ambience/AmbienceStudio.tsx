// SPDX-License-Identifier: AGPL-3.0-only
// Ortam Sesi Stüdyosu: yağmur, rüzgâr, ateş, deniz… katmanlarını karıştırıp kesintisiz döngü üretir. Hazır sahneler,
// katman başına seviye / pan / yoğunluk / ton / genişlik, Claude'a tarif, sahne bankası, WAV ve mikse ekleme.
// Sentez shared/ambience.ts'te, bir işçide çalışır; çalarken değişiklikler kesintisiz geçişle duyulur.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { AiEngine } from '../../../../shared/aiFill'
import {
  AMB_COLOR,
  AMB_GLYPH,
  AMB_KINDS,
  AMB_LABEL,
  AMB_PARAMS,
  AMB_PRESETS,
  AMB_RATE,
  ENV_POINTS,
  MAX_LAYERS,
  MAX_SCENES,
  newLayer,
  normalizeScene,
  presetScene,
  type AmbParamKey
} from '../../../../shared/ambience'
import { normalizeStudio } from '../../../../shared/mix'
import { writeWav } from '../../../../shared/audioDsp'
import { newId } from '../../../../shared/design'
import { enPlural, L } from '../../../../shared/i18n'
import type { AmbKind, AmbLayer, AmbScene, MixTrack } from '../../../../shared/types'
import { useStore } from '../../store'
import { Icon } from '../icons'
import { Modal, confirmDialog } from '../overlay'
import { readEngine, saveEngine } from '../AiFill'
import { Knob } from '../sound/Controls'
import type { AmbJob, AmbResult } from './ambWorker'
import { engineOptions } from '../../needs'

const newSeed = () => Math.floor(Math.random() * 2 ** 30) + 1
const LENGTHS = [12, 20, 30, 45, 60]

// Sekmeler arası geçişte taslak kaybolmasın
let lastDraft: AmbScene | null = null

// ---- işçi
let worker: Worker | null = null
let seq = 0
const waiting = new Map<number, (r: AmbResult) => void>()
function render(scene: AmbScene, solo?: string): Promise<AmbResult> {
  if (!worker) {
    worker = new Worker(new URL('./ambWorker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<AmbResult>) => {
      const fn = waiting.get(e.data.id)
      waiting.delete(e.data.id)
      fn?.(e.data)
    }
  }
  const id = ++seq
  return new Promise((res, rej) => {
    waiting.set(id, (r) => (r.error ? rej(new Error(r.error)) : res(r)))
    worker!.postMessage({ id, scene, solo } satisfies AmbJob, [])
  })
}

// ---- çalma: döngü, değişiklikte 0,25 sn çapraz geçiş, konum korunur
let ctx: AudioContext | null = null
let src: AudioBufferSourceNode | null = null
let amp: GainNode | null = null
let startAt = 0
let dur = 0
function playLoop(l: Float32Array, r: Float32Array, keep: boolean): void {
  if (!l.length) return
  ctx ??= new AudioContext()
  void ctx.resume()
  const b = ctx.createBuffer(2, l.length, AMB_RATE)
  b.copyToChannel(l as Float32Array<ArrayBuffer>, 0)
  b.copyToChannel(r as Float32Array<ArrayBuffer>, 1)
  const now = ctx.currentTime
  const offset = keep && src && dur ? (((now - startAt) % dur) + dur) % b.duration : 0
  const g = ctx.createGain()
  g.connect(ctx.destination)
  const s = ctx.createBufferSource()
  s.buffer = b
  s.loop = true
  s.connect(g)
  if (src && amp) {
    amp.gain.setValueAtTime(amp.gain.value, now)
    amp.gain.linearRampToValueAtTime(0, now + 0.25)
    src.stop(now + 0.3)
    g.gain.setValueAtTime(0, now)
    g.gain.linearRampToValueAtTime(1, now + 0.25)
  }
  s.start(now, offset)
  src = s
  amp = g
  startAt = now - offset
  dur = b.duration
}
function stopLoop(): void {
  if (!ctx || !src || !amp) return
  const now = ctx.currentTime
  amp.gain.setValueAtTime(amp.gain.value, now)
  amp.gain.linearRampToValueAtTime(0, now + 0.2)
  src.stop(now + 0.25)
  src = null
  amp = null
}
const position = () => (ctx && src && dur ? ((((ctx.currentTime - startAt) % dur) + dur) % dur) / dur : -1)

const fmtParam = (k: AmbParamKey, v: number) => {
  if (k === 'gain') return `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`
  if (k === 'pan') return Math.abs(v) < 0.02 ? 'C' : `${v < 0 ? 'L' : 'R'}${Math.round(Math.abs(v) * 100)}`
  return `${Math.round(v * 100)}%`
}

/** Katman zarfından yumuşak SVG alanı (kart arka planı) */
function sparkPath(v: number[], w: number, h: number): string {
  if (!v.length) return ''
  const pts = v.map((y, i) => [(i / (v.length - 1)) * w, h - Math.min(1, y) * (h - 2)])
  let d = `M0 ${h} L${pts[0][0]} ${pts[0][1]}`
  for (let i = 1; i < pts.length; i++) {
    const mx = (pts[i - 1][0] + pts[i][0]) / 2
    const my = (pts[i - 1][1] + pts[i][1]) / 2
    d += ` Q${pts[i - 1][0]} ${pts[i - 1][1]} ${mx} ${my}`
  }
  return `${d} L${w} ${pts[pts.length - 1][1]} L${w} ${h}Z`
}

export function AmbienceStudio(props: { tracks: MixTrack[]; defaultTrack?: string; onRendered: (file: string, trackId: string) => Promise<void> }) {
  const { project, update, toast } = useStore()
  const bank = normalizeStudio(project!.soundStudio).ambience ?? []
  const [d, setD] = useState<AmbScene>(() => lastDraft ?? presetScene(AMB_PRESETS[0], newSeed()))
  useEffect(() => {
    lastDraft = d
  }, [d])
  const [env, setEnv] = useState<AmbResult['env']>([])
  const [rendering, setRendering] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [solo, setSolo] = useState<string | null>(null)
  const [trackId, setTrackId] = useState(props.defaultTrack ?? props.tracks[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const playingRef = useRef(playing)
  playingRef.current = playing
  const canvas = useRef<HTMLCanvasElement>(null)
  const head = useRef<HTMLDivElement>(null)

  // Ses yalnız sentezi etkileyen alanlar değişince yeniden üretilir (ad değil)
  const audioKey = useMemo(() => JSON.stringify([d.length, d.master, d.layers, solo]), [d.length, d.master, d.layers, solo])
  const latest = useRef(0)
  useEffect(() => {
    const scene = d
    const t = setTimeout(() => {
      const my = ++latest.current
      setRendering(true)
      render(scene, solo ?? undefined).then(
        (r) => {
          if (my !== latest.current) return
          setRendering(false)
          setEnv(r.env)
          if (playingRef.current) playLoop(r.l, r.r, true)
        },
        (e: Error) => {
          if (my !== latest.current) return
          setRendering(false)
          toast(e.message, 'error')
        }
      )
    }, 140)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioKey])

  // Sayfadan çıkınca sustur
  useEffect(() => () => stopLoop(), [])

  const toggle = async () => {
    if (playing) {
      stopLoop()
      setPlaying(false)
      return
    }
    setPlaying(true)
    try {
      const r = await render(d, solo ?? undefined)
      playLoop(r.l, r.r, false)
    } catch (e) {
      setPlaying(false)
      toast((e as Error).message, 'error')
    }
  }
  const startWith = (scene: AmbScene) => {
    setD(scene)
    setSolo(null)
    if (!playing) {
      setPlaying(true)
      render(scene).then(
        (r) => playLoop(r.l, r.r, false),
        (e: Error) => toast(e.message, 'error')
      )
    }
  }

  // Akış grafiği: katman zarfları üst üste, ortaya hizalı
  useEffect(() => {
    const cv = canvas.current
    if (!cv) return
    const w = cv.clientWidth
    const h = cv.clientHeight
    const dpr = window.devicePixelRatio || 1
    cv.width = Math.round(w * dpr)
    cv.height = Math.round(h * dpr)
    const g = cv.getContext('2d')!
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, w, h)
    // ızgara: her 5 saniyede bir çizgi
    g.fillStyle = 'rgba(255,255,255,0.05)'
    for (let s = 5; s < d.length; s += 5) g.fillRect(Math.round((s / d.length) * w), 0, 1, h)
    const rows = env.map((e) => ({ e, ly: d.layers.find((x) => x.id === e.id) })).filter((x) => x.ly)
    if (!rows.length) return
    const tot = Array.from({ length: ENV_POINTS }, () => 0)
    for (const r of rows) for (let i = 0; i < ENV_POINTS; i++) tot[i] += r.e.v[i] ?? 0
    const scale = (h * 0.42) / Math.max(0.25, ...tot)
    const x = (i: number) => (i / (ENV_POINTS - 1)) * w
    const base = tot.map((t) => h / 2 - (t * scale) / 2)
    const acc = Array.from({ length: ENV_POINTS }, () => 0)
    for (const r of rows) {
      const top = acc.map((a, i) => base[i] + a * scale)
      for (let i = 0; i < ENV_POINTS; i++) acc[i] += r.e.v[i] ?? 0
      const bot = acc.map((a, i) => base[i] + a * scale)
      const col = AMB_COLOR[r.ly!.kind]
      const grad = g.createLinearGradient(0, 0, 0, h)
      grad.addColorStop(0, col + 'cc')
      grad.addColorStop(0.5, col + 'ff')
      grad.addColorStop(1, col + 'aa')
      g.fillStyle = grad
      g.globalAlpha = r.ly!.mute && !solo ? 0.18 : 0.85
      g.beginPath()
      g.moveTo(x(0), top[0])
      for (let i = 1; i < ENV_POINTS; i++) g.quadraticCurveTo(x(i - 1), top[i - 1], (x(i - 1) + x(i)) / 2, (top[i - 1] + top[i]) / 2)
      g.lineTo(x(ENV_POINTS - 1), bot[ENV_POINTS - 1])
      for (let i = ENV_POINTS - 2; i >= 0; i--) g.quadraticCurveTo(x(i + 1), bot[i + 1], (x(i + 1) + x(i)) / 2, (bot[i + 1] + bot[i]) / 2)
      g.closePath()
      g.fill()
    }
    g.globalAlpha = 1
  }, [env, d.layers, d.length, solo])

  // Oynatma çizgisi
  useEffect(() => {
    if (!playing) {
      if (head.current) head.current.style.opacity = '0'
      return
    }
    let raf = 0
    const tick = () => {
      const p = position()
      if (head.current && canvas.current) {
        head.current.style.opacity = p < 0 ? '0' : '1'
        head.current.style.transform = `translateX(${Math.max(0, p) * canvas.current.clientWidth}px)`
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing])

  // Klavye: Boşluk çal / durdur
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined)
  keys.current = (e) => {
    const el = e.target as HTMLElement
    if (el.closest?.('input, textarea, select, [contenteditable]') || document.querySelector('.ov')) return
    if (e.code === 'Space') {
      e.preventDefault()
      void toggle()
    }
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => keys.current(e)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])

  // ---- katmanlar
  const setLayer = (id: string, patch: Partial<AmbLayer>) => setD((x) => normalizeScene({ ...x, layers: x.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)) }))
  const addLayer = (kind: AmbKind) => {
    if (d.layers.length >= MAX_LAYERS) return toast(L(`Bir sahnede en fazla ${MAX_LAYERS} katman`, `At most ${MAX_LAYERS} layers in a scene`, `一个场景最多 ${MAX_LAYERS} 层`), 'info')
    const quiet = kind === 'birds' || kind === 'crickets' || kind === 'drips' || kind === 'thunder'
    setD((x) => normalizeScene({ ...x, layers: [...x.layers, newLayer(kind, newSeed(), { gain: quiet ? -8 : -12, pan: quiet ? Math.round((Math.random() * 1.2 - 0.6) * 100) / 100 : 0 })] }))
  }
  const removeLayer = (id: string) => {
    if (solo === id) setSolo(null)
    setD((x) => ({ ...x, layers: x.layers.filter((l) => l.id !== id) }))
  }

  // ---- banka
  const setBank = (fn: (b: AmbScene[]) => AmbScene[]) =>
    update((pr) => {
      const st = normalizeStudio(pr.soundStudio)
      return { ...pr, soundStudio: { ...st, ambience: fn(st.ambience ?? []) } }
    })
  const inBank = bank.some((b) => b.id === d.id)
  const save = (asNew: boolean) => {
    const id = !asNew && inBank ? d.id : newId('ambs')
    if (id !== d.id && bank.length >= MAX_SCENES) return toast(L(`Bankada en fazla ${MAX_SCENES} sahne`, `At most ${MAX_SCENES} scenes in the bank`, `场景库最多可保存 ${MAX_SCENES} 个场景`), 'info')
    const item = normalizeScene({ ...d, id, name: d.name.trim() || L('Ortam', 'Ambience', '环境音'), at: Date.now() })
    setBank((b) => (b.some((x) => x.id === id) ? b.map((x) => (x.id === id ? item : x)) : [item, ...b]))
    setD(item)
    toast(L(`"${item.name}" bankaya kaydedildi`, `"${item.name}" saved to the bank`, `“${item.name}”已保存到场景库`), 'ok')
  }

  const writeLoop = async () => {
    const r = await render(d)
    return window.forge.sound.saveAmbience(d.name.trim() || L('Ortam', 'Ambience', '环境音'), writeWav({ sampleRate: AMB_RATE, channels: [r.l, r.r] }))
  }
  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const envOf = (id: string) => env.find((e) => e.id === id)?.v ?? []

  return (
    <div className="fx amb">
      <aside className="fx-side">
        <h4>{L('Hazır sahneler', 'Scenes', '预设场景')}</h4>
        <div className="amb-presets">
          {AMB_PRESETS.map((p) => (
            <button key={p.id} className="amb-preset" onClick={() => startWith(presetScene(p, newSeed()))}>
              <span className="amb-glyphs">
                {[...new Set(p.layers.map((l) => l[0]))].slice(0, 3).map((k) => (
                  <i key={k} style={{ background: AMB_COLOR[k] }} />
                ))}
              </span>
              {p.name}
            </button>
          ))}
        </div>
        <h4>{L('Katman ekle', 'Add a layer', '添加音层')}</h4>
        <div className="fx-kinds">
          {AMB_KINDS.map((k) => (
            <button key={k} className="fx-kind" disabled={d.layers.length >= MAX_LAYERS} onClick={() => addLayer(k)}>
              <span>{AMB_GLYPH[k]}</span>
              {AMB_LABEL(k)}
            </button>
          ))}
        </div>
        <button className="btn ai-fill-btn fx-ai" onClick={() => setAiOpen(true)}>
          <Icon name="wand" size={14} /> {L('Yapay zekâya tarif et', 'Describe it to AI', '向 AI 描述')}
        </button>
        <p className="fx-tip">
          {L(
            'Döngü kesintisizdir: sonu başına karışır, oyunda tekrar ettiğinde dikiş duyulmaz. Boşluk: çal / durdur.',
            'The loop is seamless: its end blends into its start, so no seam is heard when it repeats in game. Space: play / stop.',
            '循环是无缝的：结尾自然过渡到开头，在游戏中重复播放时听不到接缝。空格键：播放 / 停止。'
          )}
        </p>
      </aside>

      <section className="fx-main">
        <div className="fx-hero">
          <button className={`tp-play ${playing ? 'on' : ''}`} onClick={() => void toggle()} title={L('Çal / durdur (Boşluk)', 'Play / stop (Space)', '播放 / 停止（空格键）')}>
            <Icon name={playing ? 'pause' : 'play'} size={16} />
          </button>
          <div className="fx-title">
            <input value={d.name} onChange={(e) => setD((x) => ({ ...x, name: e.target.value }))} />
            <small>
              {L(`${d.layers.length} katman`, `${d.layers.length} ${enPlural(d.layers.length, 'layer')}`, `${d.layers.length} 层`)} ·{' '}
              {L(`${d.length} sn döngü`, `${d.length} s loop`, `${d.length} 秒循环`)}
              {rendering && (
                <span className="amb-busy">
                  <span className="spinner" /> {L('hazırlanıyor', 'rendering', '渲染中')}
                </span>
              )}
            </small>
          </div>
          <span className="grow" />
          <label className="lm-inline" title={L('Döngü uzunluğu', 'Loop length', '循环长度')}>
            {L('Uzunluk', 'Length', '长度')}
            <select value={d.length} onChange={(e) => setD((x) => ({ ...x, length: Number(e.target.value) }))}>
              {[...new Set([...LENGTHS, d.length])]
                .sort((a, b) => a - b)
                .map((s) => (
                  <option key={s} value={s}>
                    {s} {L('sn', 's', '秒')}
                  </option>
                ))}
            </select>
          </label>
          <div className="amb-master" title={L('Ana seviye', 'Master level', '总音量')}>
            <Knob
              label={L('Ana', 'Master', '总音量')}
              value={d.master}
              min={-24}
              max={6}
              def={0}
              step={0.5}
              size={38}
              fmt={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`}
              onChange={(v) => setD((x) => ({ ...x, master: v }))}
            />
          </div>
          {inBank ? (
            <>
              <button className="btn ghost" onClick={() => save(true)}>
                {L('Kopya kaydet', 'Save a copy', '保存副本')}
              </button>
              <button className="btn" onClick={() => save(false)}>
                <Icon name="check" size={14} /> {L('Kaydet', 'Save', '保存')}
              </button>
            </>
          ) : (
            <button className="btn" onClick={() => save(true)}>
              <Icon name="plus" size={14} /> {L('Bankaya kaydet', 'Save to bank', '保存到场景库')}
            </button>
          )}
        </div>

        <div className="amb-stage" onClick={() => void toggle()}>
          <canvas ref={canvas} className="amb-stream" />
          <div ref={head} className="amb-head" />
          <div className="amb-legend">
            {d.layers.map((l) => (
              <span key={l.id} className={l.mute || (solo && solo !== l.id) ? 'off' : ''}>
                <i style={{ background: AMB_COLOR[l.kind] }} />
                {AMB_LABEL(l.kind)}
              </span>
            ))}
          </div>
          <span className="amb-time l">0:00</span>
          <span className="amb-time r">
            {Math.floor(d.length / 60)}:{String(d.length % 60).padStart(2, '0')} ↺
          </span>
          {!d.layers.length && <div className="amb-empty">{L('Soldan bir sahne seçin ya da katman ekleyin', 'Pick a scene or add a layer on the left', '在左侧选择一个场景，或添加音层')}</div>}
        </div>

        <div className="amb-layers">
          {d.layers.map((l) => {
            const v = envOf(l.id)
            const off = l.mute || (!!solo && solo !== l.id)
            return (
              <div key={l.id} className={`amb-layer ${off ? 'off' : ''}`} style={{ ['--c' as string]: AMB_COLOR[l.kind] }}>
                <svg className="amb-spark" viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden>
                  <path d={sparkPath(v, 200, 40)} />
                </svg>
                <div className="amb-lh">
                  <div className="amb-name">
                    <span className="amb-glyph">{AMB_GLYPH[l.kind]}</span>
                    <select className="amb-kind" value={l.kind} onChange={(e) => setLayer(l.id, { kind: e.target.value as AmbKind })}>
                      {AMB_KINDS.map((k) => (
                        <option key={k} value={k}>
                          {AMB_LABEL(k)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="amb-btns">
                    <button className={`ms ${l.mute ? 'on m' : ''}`} title={L('Sessiz', 'Mute', '静音')} onClick={() => setLayer(l.id, { mute: !l.mute })}>
                      M
                    </button>
                    <button
                      className={`ms ${solo === l.id ? 'on s' : ''}`}
                      title={L('Yalnız bunu dinle', 'Listen to this alone', '单独试听')}
                      onClick={() => setSolo((s) => (s === l.id ? null : l.id))}
                    >
                      S
                    </button>
                    <button
                      className="lm-x"
                      title={L('Yeni varyasyon (aynı ayarlar, başka rastlantı)', 'New variation (same settings, different randomness)', '新变体（相同设置，不同随机结果）')}
                      onClick={() => setLayer(l.id, { seed: newSeed() })}
                    >
                      <Icon name="refresh" size={12} />
                    </button>
                    <button className="lm-x" title={L('Katmanı sil', 'Remove layer', '移除层')} onClick={() => removeLayer(l.id)}>
                      <Icon name="x" size={12} />
                    </button>
                  </div>
                </div>
                <div className="amb-knobs">
                  {AMB_PARAMS.map((p) => (
                    <div key={p.key} className={`fx-k ${l[p.key] !== p.def ? 'set' : ''}`}>
                      <Knob
                        label={p.label}
                        value={l[p.key]}
                        min={p.min}
                        max={p.max}
                        def={p.def}
                        step={p.step}
                        size={50}
                        color={AMB_COLOR[l.kind]}
                        fmt={(x) => fmtParam(p.key, x)}
                        onChange={(x) => setLayer(l.id, { [p.key]: x } as Partial<AmbLayer>)}
                      />
                      <small>{fmtParam(p.key, l[p.key])}</small>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>

        <div className="fx-foot">
          <button
            className="btn ghost"
            disabled={busy || !d.layers.length}
            onClick={() =>
              run(async () => {
                const f = await writeLoop()
                toast(L(`Döngü yazıldı: ${f.split(/[\\/]/).pop()}`, `Loop written: ${f.split(/[\\/]/).pop()}`, `循环已导出：${f.split(/[\\/]/).pop()}`), 'ok')
              })
            }
          >
            <Icon name="download" size={14} /> {L('WAV döngü yaz', 'Write WAV loop', '导出 WAV 循环')}
          </button>
          <span className="fx-tip">{L('audio/ambience klasörüne, 44,1 kHz stereo', 'to audio/ambience, 44.1 kHz stereo', '保存到 audio/ambience，44.1 kHz 立体声')}</span>
          <span className="grow" />
          <label className="lm-inline">
            {L('Kanal', 'Track', '音轨')}
            <select value={trackId} onChange={(e) => setTrackId(e.target.value)}>
              {props.tracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <button
            className="btn primary"
            disabled={busy || !trackId || !d.layers.length}
            onClick={() =>
              run(async () => {
                const f = await writeLoop()
                await props.onRendered(f, trackId)
                toast(L(`"${d.name}" miksin kanalına eklendi`, `"${d.name}" added to the mix`, `“${d.name}”已添加到混音`), 'ok')
              })
            }
          >
            {busy ? <span className="spinner" /> : <Icon name="plus" size={14} />} {L('Mikse ekle', 'Add to the mix', '添加到混音')}
          </button>
        </div>
      </section>

      <aside className="fx-bank">
        <h4>
          {L('Sahne bankası', 'Scene bank', '场景库')} <span>{bank.length}</span>
        </h4>
        {!bank.length && (
          <p className="fx-tip">
            {L(
              'Beğendiğiniz sahneleri "Bankaya kaydet" ile saklayın; proje dosyasında kalırlar, sonra yeniden ayarlanabilirler.',
              'Keep the scenes you like with "Save to bank"; they stay in the project file and can be tweaked later.',
              '用“保存到场景库”保存喜欢的场景；它们会留在项目文件中，之后可以继续调整。'
            )}
          </p>
        )}
        <div className="fx-list">
          {bank.map((b) => (
            <div key={b.id} className={`fx-item ${d.id === b.id ? 'on' : ''}`}>
              <span className="amb-glyphs">
                {[...new Set(b.layers.map((l) => l.kind))].slice(0, 3).map((k) => (
                  <i key={k} style={{ background: AMB_COLOR[k] }} />
                ))}
              </span>
              <button className="fx-item-name" onClick={() => startWith(b)}>
                <b>{b.name}</b>
                <small>
                  {L(`${b.layers.length} katman`, `${b.layers.length} ${enPlural(b.layers.length, 'layer')}`, `${b.layers.length} 层`)} · {b.length} {L('sn', 's', '秒')}
                </small>
              </button>
              <button
                className="lm-x"
                title={L('Sil', 'Delete', '删除')}
                onClick={async () => {
                  if (
                    await confirmDialog({
                      title: L(`"${b.name}" silinsin mi?`, `Delete "${b.name}"?`, `删除“${b.name}”？`),
                      message: L('Yazılmış WAV dosyaları kalır.', 'WAV files already written stay.', '已导出的 WAV 文件会保留。'),
                      danger: true,
                      ok: L('Sil', 'Delete', '删除')
                    })
                  )
                    setBank((x) => x.filter((y) => y.id !== b.id))
                }}
              >
                <Icon name="x" size={11} />
              </button>
            </div>
          ))}
        </div>
      </aside>

      <AmbAiDialog open={aiOpen} onClose={() => setAiOpen(false)} base={d} onResult={(sc) => startWith(sc)} />
    </div>
  )
}

const AI_EXAMPLES = [
  L('Gece yarısı terk edilmiş bir tren istasyonu, uzakta fırtına', 'An abandoned train station at midnight, a storm far away', '午夜时分的废弃火车站，远处有暴风雨'),
  L('Elf köyü: dere, kuşlar, hafif esinti', 'An elf village: a brook, birds, a light breeze', '精灵村庄：小溪、鸟鸣、微风'),
  L('Yerin altında lav dolu bir demirci ocağı', 'An underground forge full of lava', '满是熔岩的地下锻造坊'),
  L('Kar fırtınasında dağ kulübesi, şöminede ateş', 'A mountain hut in a blizzard, a fire in the hearth', '暴风雪中的山间小屋，壁炉里燃着火'),
  L('Uzay istasyonunun makine dairesi', 'The engine room of a space station', '空间站的引擎室')
]

function AmbAiDialog(props: { open: boolean; onClose: () => void; base: AmbScene; onResult: (s: AmbScene) => void }) {
  const { project, toast } = useStore()
  const [text, setText] = useState('')
  const [useBase, setUseBase] = useState(false)
  const [engine, setEngine] = useState<AiEngine>(readEngine)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  useEffect(() => {
    if (props.open) {
      setError('')
      setNote('')
    }
  }, [props.open])
  const go = async () => {
    setBusy(true)
    setError('')
    setNote('')
    try {
      const r = await window.forge.sound.ambAi({ project: project!, engine, prompt: text, base: useBase ? props.base : undefined })
      props.onResult(r.scene)
      setNote(r.note)
      if (r.usd) toast(`$${r.usd.toFixed(3)}`, 'info')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={L('Yapay zekâya tarif et', 'Describe it to AI', '向 AI 描述')}
      sub={L(
        'Yeri, saati ve havayı anlatın; Claude katmanları seçip ayarlar, sahne hemen çalar. Sonra düğmelerle ince ayar yapabilirsiniz.',
        'Describe the place, the time and the weather; Claude picks and sets the layers and the scene plays right away. Fine-tune it with the knobs afterwards.',
        '描述地点、时间和天气；Claude 会挑选并设置各层，场景会立即播放。之后可以用旋钮微调。'
      )}
      icon={<Icon name="wand" size={18} />}
      size="md"
      footer={
        <>
          <label className="ai-engine" title={L('Yapay zekâ motoru', 'AI engine', 'AI 引擎')}>
            <Icon name="bolt" size={13} />
            <select
              value={engine}
              onChange={(e) => {
                setEngine(e.target.value as AiEngine)
                saveEngine(e.target.value as AiEngine)
              }}
            >
              {engineOptions().map((e) => (
                <option key={e.value} value={e.value}>
                  {e.label}
                </option>
              ))}
            </select>
          </label>
          <span className="grow" />
          <button className="btn ghost" onClick={props.onClose}>
            {L('Kapat', 'Close', '关闭')}
          </button>
          <button className="btn primary" disabled={busy || !text.trim()} onClick={() => void go()}>
            {busy ? <span className="spinner" /> : <Icon name="wand" size={14} />} {note ? L('Yeniden dene', 'Try again', '重试') : L('Üret', 'Make it', '生成')}
          </button>
        </>
      }
    >
      <div className="gen">
        <textarea
          className="input"
          rows={3}
          autoFocus
          value={text}
          placeholder={L('Nerede, ne zaman, hava nasıl…', 'Where, when, what is the weather like…', '在哪里、什么时候、天气如何……')}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="chip-row">
          {AI_EXAMPLES.map((x) => (
            <button key={x} type="button" className="chip soft ai-example" onClick={() => setText(x)}>
              {x}
            </button>
          ))}
        </div>
        <label className="lm-check">
          <input type="checkbox" checked={useBase} onChange={(e) => setUseBase(e.target.checked)} />
          {L('Açık sahneyi temel al (istenen yönde değiştirilir)', 'Start from the open scene (changed as asked)', '以当前场景为基础（按描述修改）')}
        </label>
        {busy && (
          <div className="lm-ai-wait">
            <span className="spinner" /> {L('Sahne kuruluyor…', 'Building the scene…', '正在生成场景…')}
          </div>
        )}
        {error && <div className="ai-error">{error}</div>}
        {note && <p className="ai-note">{note}</p>}
      </div>
    </Modal>
  )
}
