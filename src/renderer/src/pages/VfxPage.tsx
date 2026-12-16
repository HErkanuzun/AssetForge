// SPDX-License-Identifier: AGPL-3.0-only
// VFX Laboratuvarı: parçacık efektlerinden Niagara flipbook'u. Hazırdan başla, düğmelerle ayarla, ömür boyu renk ve
// saydamlığı düzenle, canlı önizlemede oynat; Claude'a tarif et; bankada sakla; atlası vfx/ altına yaz ya da tek
// tıkla açık Unreal editörüne gönder (doku → flipbook malzemesi → Niagara sistemi).
import { useEffect, useMemo, useRef, useState } from 'react'
import type { AiEngine } from '../../../shared/aiFill'
import {
  BEHAVIOR_NAME,
  MAX_ATLAS,
  MAX_VFX,
  VFX_BEHAVIORS,
  VFX_CELLS,
  VFX_GRIDS,
  VFX_GROUP_LABEL,
  VFX_PARAMS,
  VFX_PRESETS,
  fitCell,
  flipbookMeta,
  fromVfxPreset,
  normalizeVfx,
  normalizeVfxBank,
  normalizeVfxRamp,
  randomVfx,
  renderVfxFrame,
  simulateVfx,
  vfxFrames,
  vfxLut,
  type VfxGroup,
  type VfxUeResult
} from '../../../shared/vfxLab'
import { newId } from '../../../shared/design'
import { L } from '../../../shared/i18n'
import type { VfxBehavior, VfxDesign, VfxParams, VfxStop } from '../../../shared/types'
import { useStore } from '../store'
import { Icon } from '../components/icons'
import { Modal, PageHead, confirmDialog } from '../components/overlay'
import { readEngine, saveEngine } from '../components/AiFill'
import { Knob } from '../components/sound/Controls'
import { atlasPng, computeVfx, paintAtlas } from '../components/vfx/vfxCompute'
import type { VfxResult } from '../components/vfx/vfxWorker'
import '../sound.css'
import '../texture.css'
import '../vfx.css'
import { engineOptions } from '../needs'

interface Draft {
  name: string
  params: VfxParams
  id?: string
}

let lastDraft: Draft | null = null
const newSeed = () => Math.floor(Math.random() * 2 ** 30) + 1
const PREVIEW_CELL = 128
type Bg = 'dark' | 'checker' | 'scene'

/** Küçük resim (eşzamanlı, 64 px): tek kare, koyu zemin üzerinde */
const thumbCache = new Map<string, string>()
function thumb(key: string, p: VfxParams): string {
  const hit = thumbCache.get(key)
  if (hit) return hit
  const n = 64
  const px = new Uint8ClampedArray(n * n * 4)
  renderVfxFrame(simulateVfx(p), p.emit === 'burst' ? 0.22 : 0.5, n, px)
  const add = p.blend === 'additive'
  for (let i = 0; i < px.length; i += 4) {
    const a = add ? 1 : px[i + 3] / 255
    for (let c = 0; c < 3; c++) px[i + c] = 16 + (add ? px[i + c] : px[i + c] * a + 22 * (1 - a))
    px[i + 3] = 255
  }
  const c = document.createElement('canvas')
  c.width = n
  c.height = n
  c.getContext('2d')!.putImageData(new ImageData(px, n, n), 0, 0)
  const url = c.toDataURL()
  if (thumbCache.size > 300) thumbCache.clear()
  thumbCache.set(key, url)
  return url
}

const EMIT_ICON = { burst: '💥', stream: '🔁' } as const

export default function VfxPage() {
  const { project, update, toast } = useStore()
  const bank = normalizeVfxBank(project!.vfxLab)
  const [d, setD] = useState<Draft>(() => lastDraft ?? { name: VFX_PRESETS[0].name, params: fromVfxPreset(VFX_PRESETS[0], newSeed()) })
  useEffect(() => {
    lastDraft = d
  }, [d])
  const p = d.params
  const setP = (patch: Partial<VfxParams>) => setD((x) => ({ ...x, params: normalizeVfx({ ...x.params, ...patch }) }))

  const [bg, setBg] = useState<Bg>(() => (localStorage.getItem('forge.vfx.bg') as Bg) || 'dark')
  const [view, setView] = useState<'play' | 'atlas'>('play')
  const [cell, setCell] = useState<number>(() => Number(localStorage.getItem('forge.vfx.cell')) || 256)
  useEffect(() => {
    localStorage.setItem('forge.vfx.bg', bg)
    localStorage.setItem('forge.vfx.cell', String(cell))
  }, [bg, cell])

  // ---- önizleme atlası (işçide; yalnız en son istek çalışır)
  const atlas = useMemo(() => document.createElement('canvas'), [])
  const result = useRef<VfxResult | null>(null)
  const [version, setVersion] = useState(0)
  const [busy, setBusy] = useState(false)
  const pending = useRef<VfxParams | null>(null)
  const running = useRef(false)
  useEffect(() => {
    pending.current = p
    const pump = async () => {
      if (running.current) return
      running.current = true
      const slow = setTimeout(() => setBusy(true), 150)
      while (pending.current) {
        const job = pending.current
        pending.current = null
        const r = await computeVfx(job, PREVIEW_CELL)
        paintAtlas(atlas, r, job.blend === 'additive')
        result.current = r
        setVersion((v) => v + 1)
      }
      clearTimeout(slow)
      setBusy(false)
      running.current = false
    }
    void pump()
  }, [p, atlas])

  // ---- oynatma
  const stage = useRef<HTMLCanvasElement>(null)
  const [playing, setPlaying] = useState(true)
  const [frame, setFrame] = useState(0)
  const frameRef = useRef(0)
  const view$ = useRef({ view, bg, playing, add: p.blend === 'additive', cols: p.cols, rows: p.rows, frames: vfxFrames(p), duration: p.duration, burst: p.emit === 'burst' })
  view$.current = { view, bg, playing, add: p.blend === 'additive', cols: p.cols, rows: p.rows, frames: vfxFrames(p), duration: p.duration, burst: p.emit === 'burst' }
  useEffect(() => {
    let raf = 0
    let start = performance.now()
    let lastShown = -1
    // Görüntü değişmediyse yeniden boyanmaz: eskiden kare sayısından bağımsız saniyede 60 kez boyanıyordu (durakken,
    // atlas görünümünde de). Anahtar: boyut + görünüm + arka plan + karışım + ızgara + kare; sonuç her üretimde yenidir.
    let lastKey = ''
    let lastR: VfxResult | null = null
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw)
      const cv = stage.current
      const r = result.current
      if (!cv || !r) return
      const s = view$.current
      const dpr = window.devicePixelRatio || 1
      const w = Math.round(cv.clientWidth * dpr)
      const h = Math.round(cv.clientHeight * dpr)
      if (cv.width !== w || cv.height !== h) {
        cv.width = w
        cv.height = h
        lastKey = ''
      }
      const fresh = (k: string): boolean => {
        if (k === lastKey && r === lastR) return false
        lastKey = k
        lastR = r
        return true
      }
      const base = `${w}x${h}|${s.view}|${s.bg}|${s.add}|${s.cols}x${s.rows}`
      const g = cv.getContext('2d')!
      if (s.view === 'atlas') {
        if (!fresh(base)) return
        paintBg(g, w, h, s.bg)
        const k = Math.min(w / r.w, h / r.h) * 0.92
        const aw = r.w * k
        const ah = r.h * k
        const x0 = (w - aw) / 2
        const y0 = (h - ah) / 2
        g.globalCompositeOperation = s.add ? 'lighter' : 'source-over'
        g.drawImage(atlas, x0, y0, aw, ah)
        g.globalCompositeOperation = 'source-over'
        g.strokeStyle = 'rgba(255,255,255,0.18)'
        g.lineWidth = 1
        for (let c = 0; c <= s.cols; c++) line(g, x0 + (aw * c) / s.cols, y0, x0 + (aw * c) / s.cols, y0 + ah)
        for (let rr = 0; rr <= s.rows; rr++) line(g, x0, y0 + (ah * rr) / s.rows, x0 + aw, y0 + (ah * rr) / s.rows)
        return
      }
      // Patlamada sonda kısa bir boşluk: tekrar başladığı görülsün
      const cycle = s.duration + (s.burst ? 0.45 : 0)
      let f = frameRef.current
      if (s.playing) {
        const tt = (((now - start) / 1000) % cycle) / s.duration
        f = tt >= 1 ? -1 : Math.min(s.frames - 1, Math.floor(tt * s.frames))
        frameRef.current = Math.max(0, f)
        if (f !== lastShown && f >= 0 && f % 2 === 0) setFrame(f)
      } else start = now - (frameRef.current / s.frames) * s.duration * 1000
      lastShown = f
      if (!fresh(`${base}|${f}`)) return
      paintBg(g, w, h, s.bg)
      if (f < 0) return
      const side = Math.min(w, h) * 0.94
      const cellPx = r.cell
      g.globalCompositeOperation = s.add ? 'lighter' : 'source-over'
      g.drawImage(atlas, (f % s.cols) * cellPx, Math.floor(f / s.cols) * cellPx, cellPx, cellPx, (w - side) / 2, (h - side) / 2, side, side)
      g.globalCompositeOperation = 'source-over'
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [atlas])

  // ---- banka
  const setBank = (fn: (b: VfxDesign[]) => VfxDesign[]) => update((pr) => ({ ...pr, vfxLab: fn(normalizeVfxBank(pr.vfxLab)) }))
  const save = (asNew: boolean) => {
    const id = !asNew && d.id && bank.some((b) => b.id === d.id) ? d.id : newId('vfx')
    if (id !== d.id && bank.length >= MAX_VFX) return toast(L(`Bankada en fazla ${MAX_VFX} efekt`, `At most ${MAX_VFX} effects in the bank`, `效果库最多保存 ${MAX_VFX} 个效果`), 'info')
    const item: VfxDesign = { id, name: d.name.trim() || L('Efekt', 'Effect', '效果'), params: p, at: Date.now() }
    setBank((b) => (b.some((x) => x.id === id) ? b.map((x) => (x.id === id ? item : x)) : [item, ...b]))
    setD((x) => ({ ...x, id }))
    toast(L(`"${item.name}" bankaya kaydedildi`, `"${item.name}" saved to the bank`, `“${item.name}”已保存到效果库`), 'ok')
  }

  // ---- dışa aktarma
  const [written, setWritten] = useState<{ file: string; key: string } | null>(null)
  const [work, setWork] = useState<'' | 'png' | 'ue'>('')
  const [ueResult, setUeResult] = useState<VfxUeResult | null>(null)
  const name = d.name.trim() || L('Efekt', 'Effect', '效果')
  const exportKey = JSON.stringify([name, p, cell])
  const writePng = async (): Promise<string> => {
    const r = await computeVfx(p, cell)
    const png = await atlasPng(r, p.blend === 'additive')
    const res = await window.forge.vfx.save(name, png, flipbookMeta(p))
    setWritten({ file: res.file, key: exportKey })
    return res.file
  }
  const exportPng = async () => {
    setWork('png')
    try {
      const file = await writePng()
      toast(
        L(
          `Flipbook yazıldı: vfx/${file.split(/[\\/]/).slice(-2).join('/')}`,
          `Flipbook written: vfx/${file.split(/[\\/]/).slice(-2).join('/')}`,
          `Flipbook 已写入：vfx/${file.split(/[\\/]/).slice(-2).join('/')}`
        ),
        'ok'
      )
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setWork('')
    }
  }
  const sendUe = async () => {
    setWork('ue')
    setUeResult(null)
    try {
      const file = written && written.key === exportKey ? written.file : await writePng()
      const r = await window.forge.vfx.ue(file, flipbookMeta(p))
      setUeResult(r)
      toast(
        r.warnings.length
          ? L('Unreal’a aktarıldı (uyarılarla)', 'Imported into Unreal (with warnings)', '已导入 Unreal（有警告）')
          : L(`Unreal’a aktarıldı: ${r.system}`, `Imported into Unreal: ${r.system}`, `已导入 Unreal：${r.system}`),
        r.warnings.length ? 'info' : 'ok'
      )
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setWork('')
    }
  }

  const [aiOpen, setAiOpen] = useState(false)
  const groups: VfxGroup[] = ['emit', 'motion', 'look']
  const frames = vfxFrames(p)
  const outCell = fitCell(p, cell)

  return (
    <div className="page texlab vfxlab">
      <PageHead
        icon={<Icon name="fire" size={22} />}
        title={L('VFX Laboratuvarı', 'VFX Lab', '特效')}
        lead={L('Parçacık efektleri: Niagara için flipbook atlası', 'Particle effects: flipbook atlases for Niagara', '粒子效果：用于 Niagara 的 Flipbook 图集')}
        info={L(
          'Efektler uygulamada bir parçacık simülasyonundan çizilir: dosya ya da servis gerekmez. Atlas proje klasöründe vfx/<ad>/ altına yazılır; “Unreal’a gönder” açık editörde dokuyu, flipbook malzemesini ve bir Niagara sistemini kurar. Döngü kipindeki efektler son kareden ilk kareye kesintisiz geçer.',
          'Effects are drawn in the app from a particle simulation: no files or services needed. The atlas is written under vfx/<name>/ in the project folder; “Send to Unreal” sets up the texture, a flipbook material and a Niagara system in the open editor. Effects in loop mode run from the last frame into the first without a seam.',
          '效果由应用内的粒子模拟绘制，无需文件或服务。图集会写入项目文件夹的 vfx/<name>/ 下；“发送到 Unreal”会在已打开的编辑器中创建纹理、Flipbook 材质和 Niagara 系统。循环模式下的效果会从最后一帧无缝衔接回第一帧。'
        )}
      />
      <div className="tx">
        <aside className="fx-side tx-side">
          <h4>{L('Başlangıçlar', 'Starters', '起始预设')}</h4>
          <div className="tx-presets">
            {VFX_PRESETS.map((pr) => (
              <button key={pr.id} className="tx-preset" title={pr.name} onClick={() => setD({ name: pr.name, params: fromVfxPreset(pr, newSeed()) })}>
                <img src={thumb(`preset:${pr.id}`, fromVfxPreset(pr, 7))} alt="" />
                <span>{pr.name}</span>
              </button>
            ))}
          </div>
          <div className="fx-two">
            <button className="fx-kind" onClick={() => setD({ name: L('Rastgele efekt', 'Random effect', '随机效果'), params: randomVfx(newSeed()) })}>
              <span>🎲</span>
              {L('Rastgele', 'Random', '随机')}
            </button>
            <button className="fx-kind" title={L('Aynı efekt, farklı dağılım', 'Same effect, different scatter', '相同效果，不同分布')} onClick={() => setP({ seed: newSeed() })}>
              <span>🌱</span>
              {L('Yeni tohum', 'New seed', '新种子')}
            </button>
          </div>
          <button className="btn ai-fill-btn fx-ai" onClick={() => setAiOpen(true)}>
            <Icon name="wand" size={14} /> {L('Yapay zekâya tarif et', 'Describe it to AI', '向 AI 描述')}
          </button>
        </aside>

        <section className="fx-main">
          <div className="fx-hero">
            <span className="tx-swatch" style={{ backgroundImage: `url(${thumb(`draft:${JSON.stringify(p)}`, p)})` }} />
            <div className="fx-title">
              <input value={d.name} onChange={(e) => setD((x) => ({ ...x, name: e.target.value }))} />
              <small>
                {EMIT_ICON[p.emit]} {p.emit === 'burst' ? L('Tek seferlik', 'One-shot', '单次播放') : L('Döngü', 'Loop', '循环')} · {frames} {L('kare', 'frames', '帧')} · {L('tohum', 'seed', '种子')}{' '}
                {p.seed}
              </small>
            </div>
            <span className="grow" />
            {d.id && bank.some((b) => b.id === d.id) ? (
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
                <Icon name="plus" size={14} /> {L('Bankaya kaydet', 'Save to bank', '保存到效果库')}
              </button>
            )}
          </div>

          <div className="tx-stage vx-stage">
            <div className="seg tx-views">
              <button className={view === 'play' ? 'on' : ''} onClick={() => setView('play')}>
                {L('Oynat', 'Play', '播放')}
              </button>
              <button className={view === 'atlas' ? 'on' : ''} onClick={() => setView('atlas')}>
                {L('Atlas', 'Atlas', '图集')}
              </button>
            </div>
            <div className="seg vx-bgs" title={L('Arka plan', 'Background', '背景')}>
              {(
                [
                  ['dark', L('Koyu', 'Dark', '深色')],
                  ['checker', L('Dama', 'Checker', '棋盘格')],
                  ['scene', L('Sahne', 'Scene', '场景')]
                ] as const
              ).map(([v, label]) => (
                <button key={v} className={bg === v ? 'on' : ''} onClick={() => setBg(v)}>
                  {label}
                </button>
              ))}
            </div>
            {busy && <span className="spinner tx-busy" />}
            <canvas ref={stage} className="vx-canvas" data-version={version} />
            {view === 'play' && (
              <div className="vx-transport">
                <button className="lm-x" title={playing ? L('Duraklat', 'Pause', '暂停') : L('Oynat', 'Play', '播放')} onClick={() => setPlaying((x) => !x)}>
                  <Icon name={playing ? 'pause' : 'play'} size={13} />
                </button>
                <input
                  type="range"
                  min={0}
                  max={frames - 1}
                  value={Math.min(frame, frames - 1)}
                  onChange={(e) => {
                    setPlaying(false)
                    frameRef.current = Number(e.target.value)
                    setFrame(Number(e.target.value))
                  }}
                />
                <small>
                  {Math.min(frame, frames - 1) + 1} / {frames}
                </small>
              </div>
            )}
          </div>

          <div className="vx-modes">
            <div className="seg">
              <button className={p.emit === 'burst' ? 'on' : ''} onClick={() => setP({ emit: 'burst', behavior: p.behavior === 'loop' || p.behavior === 'ambient' ? 'burst' : p.behavior })}>
                💥 {L('Tek seferlik', 'One-shot', '单次播放')}
              </button>
              <button className={p.emit === 'stream' ? 'on' : ''} onClick={() => setP({ emit: 'stream', behavior: p.behavior === 'burst' || p.behavior === 'sparks' ? 'loop' : p.behavior })}>
                🔁 {L('Döngü', 'Loop', '循环')}
              </button>
            </div>
            <div className="seg" title={L('Unreal malzemesinin karışım kipi', 'Blend mode of the Unreal material', 'Unreal 材质的混合模式')}>
              <button className={p.blend === 'additive' ? 'on' : ''} onClick={() => setP({ blend: 'additive' })}>
                ✨ {L('Işık (toplamalı)', 'Light (additive)', '发光（叠加）')}
              </button>
              <button className={p.blend === 'translucent' ? 'on' : ''} onClick={() => setP({ blend: 'translucent' })}>
                🌫️ {L('Madde (saydam)', 'Matter (translucent)', '半透明')}
              </button>
            </div>
            <label className="lm-inline" title={L('Unreal’da eklenecek Niagara emitter şablonu', 'The Niagara emitter template added in Unreal', '在 Unreal 中添加的 Niagara 发射器模板')}>
              Niagara
              <select value={p.behavior} onChange={(e) => setP({ behavior: e.target.value as VfxBehavior })}>
                {VFX_BEHAVIORS.map((b) => (
                  <option key={b} value={b}>
                    {BEHAVIOR_NAME(b)}
                  </option>
                ))}
              </select>
            </label>
            <label className="lm-inline">
              {L('Izgara', 'Grid', '网格')}
              <select
                value={`${p.cols}x${p.rows}`}
                onChange={(e) => {
                  const [cols, rows] = e.target.value.split('x').map(Number)
                  setP({ cols, rows })
                }}
              >
                {VFX_GRIDS.map(([c, r]) => (
                  <option key={`${c}x${r}`} value={`${c}x${r}`}>
                    {c} × {r} · {c * r} {L('kare', 'frames', '帧')}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <VfxRamp ramp={p.ramp} onChange={(ramp) => setP({ ramp })} />

          <div className="fx-params tx-params">
            {groups.map((g) => (
              <div key={g} className={`fx-group g-${g}`}>
                <h5>{VFX_GROUP_LABEL(g)}</h5>
                <div className="fx-knobs">
                  {VFX_PARAMS.filter((s) => s.group === g).map((s) => (
                    <div key={s.key} className={`fx-k ${p[s.key] !== s.def ? 'set' : ''}`} title={s.hint}>
                      <Knob
                        label={s.label}
                        value={p[s.key]}
                        min={s.min}
                        max={s.max}
                        def={s.def}
                        step={s.step}
                        size={36}
                        fmt={(v) => (s.int ? String(Math.round(v)) : v.toFixed(2))}
                        onChange={(v) => setP({ [s.key]: s.int ? Math.round(v) : v } as Partial<VfxParams>)}
                      />
                      <small>{s.int ? Math.round(p[s.key]) : p[s.key].toFixed(2)}</small>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="fx-foot">
            <label className="lm-inline">
              {L('Kare boyutu', 'Frame size', '帧尺寸')}
              <select value={cell} onChange={(e) => setCell(Number(e.target.value))}>
                {VFX_CELLS.map((c) => (
                  <option key={c} value={c} disabled={c * Math.max(p.cols, p.rows) > MAX_ATLAS}>
                    {c} px · {L('atlas', 'atlas', '图集')} {c * p.cols} × {c * p.rows}
                  </option>
                ))}
              </select>
            </label>
            {outCell !== cell && <small className="vx-note">{L(`Bu ızgarada ${outCell} px yazılır`, `${outCell} px is written for this grid`, `此网格会按 ${outCell} px 写入`)}</small>}
            <span className="grow" />
            {written && (
              <button className="btn ghost" onClick={() => void window.forge.texture.show(written.file).catch((e: Error) => toast(e.message, 'error'))}>
                <Icon name="folder" size={14} /> {L('Klasörde göster', 'Show in folder', '在文件夹中显示')}
              </button>
            )}
            <button className="btn" disabled={!!work} onClick={() => void exportPng()}>
              {work === 'png' ? <span className="spinner" /> : <Icon name="download" size={14} />} {L('Flipbook PNG yaz', 'Write flipbook PNG', '写入 Flipbook PNG')}
            </button>
            <button
              className="btn primary"
              disabled={!!work}
              onClick={() => void sendUe()}
              title={L(
                'Açık Unreal editörüne: doku, flipbook malzemesi ve Niagara sistemi',
                'Into the open Unreal editor: texture, flipbook material and Niagara system',
                '发送到已打开的 Unreal 编辑器：纹理、Flipbook 材质和 Niagara 系统'
              )}
            >
              {work === 'ue' ? <span className="spinner" /> : <Icon name="send" size={14} />} {L('Unreal’a gönder', 'Send to Unreal', '发送到 Unreal')}
            </button>
          </div>
          {ueResult && (
            <div className="vx-ue">
              <b>
                <Icon name="check" size={13} /> {ueResult.system}
              </b>
              <small>
                {ueResult.texture} → {ueResult.material}
              </small>
              {ueResult.notes.map((n, i) => (
                <small key={`n${i}`}>✓ {n}</small>
              ))}
              {ueResult.warnings.map((n, i) => (
                <small key={`w${i}`} className="warn">
                  ! {n}
                </small>
              ))}
            </div>
          )}
        </section>

        <aside className="fx-bank">
          <h4>
            {L('Efekt bankası', 'Effect bank', '效果库')} <span>{bank.length}</span>
          </h4>
          {!bank.length && (
            <p className="fx-tip">
              {L(
                'Beğendiğiniz efektleri "Bankaya kaydet" ile saklayın; ayarlar proje dosyasında kalır, sonra açıp değiştirebilirsiniz.',
                'Keep the effects you like with "Save to bank"; the settings stay in the project file so you can open and change them later.',
                '用“保存到效果库”留住你喜欢的效果；设置会保存在项目文件中，之后可以打开修改。'
              )}
            </p>
          )}
          <div className="fx-list">
            {bank.map((b) => (
              <div key={b.id} className={`fx-item ${d.id === b.id ? 'on' : ''}`}>
                <img className="tx-thumb" src={thumb(`bank:${b.id}:${b.at}`, b.params)} alt="" />
                <button className="fx-item-name" onClick={() => setD({ name: b.name, params: b.params, id: b.id })}>
                  <b>{b.name}</b>
                  <small>
                    {EMIT_ICON[b.params.emit]} {BEHAVIOR_NAME(b.params.behavior)}
                  </small>
                </button>
                <button
                  className="lm-x"
                  title={L('Sil', 'Delete', '删除')}
                  onClick={async () => {
                    if (
                      await confirmDialog({
                        title: L(`"${b.name}" silinsin mi?`, `Delete "${b.name}"?`, `删除“${b.name}”？`),
                        message: L('Yazılmış PNG dosyaları ve Unreal’daki asset’ler kalır.', 'PNG files already written and assets in Unreal stay.', '已写入的 PNG 文件和 Unreal 中的资产会保留。'),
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
      </div>
      <VfxAiDialog open={aiOpen} onClose={() => setAiOpen(false)} base={p} onResult={(r) => setD({ name: r.name, params: r.params })} />
    </div>
  )
}

function line(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number): void {
  g.beginPath()
  g.moveTo(Math.round(x0) + 0.5, Math.round(y0) + 0.5)
  g.lineTo(Math.round(x1) + 0.5, Math.round(y1) + 0.5)
  g.stroke()
}

function paintBg(g: CanvasRenderingContext2D, w: number, h: number, bg: Bg): void {
  g.globalCompositeOperation = 'source-over'
  if (bg === 'checker') {
    const s = Math.max(8, Math.round(Math.min(w, h) / 24))
    for (let y = 0; y < h; y += s)
      for (let x = 0; x < w; x += s) {
        g.fillStyle = ((x / s + y / s) & 1) === 0 ? '#3a3d44' : '#2b2e34'
        g.fillRect(x, y, s, s)
      }
    return
  }
  if (bg === 'scene') {
    const sky = g.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#2c3e5c')
    sky.addColorStop(0.62, '#7d8ea3')
    sky.addColorStop(0.62, '#4a4237')
    sky.addColorStop(1, '#2a251f')
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    return
  }
  const r = g.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, Math.max(w, h) * 0.7)
  r.addColorStop(0, '#151a24')
  r.addColorStop(1, '#07080b')
  g.fillStyle = r
  g.fillRect(0, 0, w, h)
}

// ---------------------------------------------------------------------------
// Ömür boyu renk ve saydamlık (soldaki doğum, sağdaki ölüm)

const rgba = (s: VfxStop) => {
  const n = parseInt(s.color.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${s.alpha.toFixed(3)})`
}

function VfxRamp(props: { ramp: VfxStop[]; onChange: (r: VfxStop[]) => void }) {
  const bar = useRef<HTMLDivElement>(null)
  const [sel, setSel] = useState(0)
  const ramp = props.ramp
  const i = Math.min(sel, ramp.length - 1)
  const grad = `linear-gradient(90deg, ${ramp.map((s) => `${rgba(s)} ${(s.at * 100).toFixed(1)}%`).join(', ')})`
  const posOf = (clientX: number) => {
    const r = bar.current!.getBoundingClientRect()
    return Math.min(1, Math.max(0, (clientX - r.left) / r.width))
  }
  const set = (k: number, patch: Partial<VfxStop>) => props.onChange(ramp.map((s, j) => (j === k ? { ...s, ...patch } : s)))
  return (
    <div className="tx-ramp">
      <div className="tx-ramp-head">
        <h5>{L('Ömür boyu renk', 'Color over life', '生命周期颜色')}</h5>
        <small>{L('Sol: doğum · Sağ: ölüm. Boş yere tıklayınca durak eklenir.', 'Left: birth · Right: death. Click an empty spot to add a stop.', '左：出生 · 右：消亡。点击空白处添加色标。')}</small>
        <span className="grow" />
        <label className="tx-color">
          <input type="color" value={ramp[i].color} onChange={(e) => set(i, { color: e.target.value })} />
          <code>{ramp[i].color}</code>
        </label>
        <label className="vx-alpha" title={L('Saydamlık', 'Opacity', '不透明度')}>
          α
          <input type="range" min={0} max={100} value={Math.round(ramp[i].alpha * 100)} onChange={(e) => set(i, { alpha: Number(e.target.value) / 100 })} />
          <code>{Math.round(ramp[i].alpha * 100)}%</code>
        </label>
        <button
          className="lm-x"
          disabled={ramp.length <= 2}
          title={L('Durağı sil', 'Remove the stop', '删除该色标')}
          onClick={() => {
            props.onChange(ramp.filter((_, j) => j !== i))
            setSel(Math.max(0, i - 1))
          }}
        >
          <Icon name="trash" size={12} />
        </button>
      </div>
      <div
        ref={bar}
        className="tx-ramp-bar vx-ramp-bar"
        style={{ backgroundImage: `${grad}, repeating-conic-gradient(#3a3d44 0% 25%, #2b2e34 0% 50%)` }}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).classList.contains('tx-stop') || ramp.length >= 8) return
          const at = posOf(e.clientX)
          const lut = vfxLut(ramp)
          const k = Math.round(at * 255) * 4
          const hex =
            '#' +
            [lut[k], lut[k + 1], lut[k + 2]]
              .map((v) =>
                Math.round(v * 255)
                  .toString(16)
                  .padStart(2, '0')
              )
              .join('')
          const next = normalizeVfxRamp([...ramp, { at, color: hex, alpha: lut[k + 3] }])
          setSel(next.findIndex((s) => s.at === at))
          props.onChange(next)
        }}
      >
        {ramp.map((s, k) => (
          <span
            key={k}
            className={`tx-stop ${k === i ? 'on' : ''}`}
            style={{ left: `${s.at * 100}%`, background: s.color, opacity: 0.45 + 0.55 * s.alpha }}
            onPointerDown={(e) => {
              e.stopPropagation()
              setSel(k)
              const el = e.currentTarget
              el.setPointerCapture(e.pointerId)
              const local = ramp.map((x) => ({ ...x }))
              const moving = local[k]
              const move = (ev: PointerEvent) => {
                moving.at = posOf(ev.clientX)
                local.sort((a, b) => a.at - b.at)
                setSel(local.indexOf(moving))
                props.onChange(local.map((x) => ({ ...x })))
              }
              const up = () => {
                el.removeEventListener('pointermove', move)
                el.removeEventListener('pointerup', up)
              }
              el.addEventListener('pointermove', move)
              el.addEventListener('pointerup', up)
            }}
          />
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------

const AI_EXAMPLES = [
  L('Mavi büyü füzesi çarpması', 'A blue magic missile impact', '蓝色魔法飞弹命中'),
  L('Yeşil zehir bulutu', 'A green poison cloud', '绿色毒云'),
  L('Meşale alevi, döngü', 'A looping torch flame', '循环的火把火焰'),
  L('Altın para toplama parıltısı', 'A golden coin pickup sparkle', '拾取金币时的闪光'),
  L('Kum fırtınası tozu', 'Sandstorm dust', '沙尘暴中的浮尘')
]

function VfxAiDialog(props: { open: boolean; onClose: () => void; base: VfxParams; onResult: (r: { name: string; params: VfxParams }) => void }) {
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
      const r = await window.forge.vfx.ai({ project: project!, engine, prompt: text, base: useBase ? props.base : undefined })
      props.onResult(r)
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
        'Efekti anlatın; Claude yayım, hareket, renk ve Niagara ayarlarını seçer, önizleme hemen değişir.',
        'Describe the effect; Claude picks the emission, motion, colors and Niagara settings and the preview changes at once.',
        '描述想要的效果；Claude 会选好发射、运动、颜色和 Niagara 设置，预览会立即更新。'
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
          placeholder={L('Nasıl bir efekt? Ne oluyor, rengi, tek seferlik mi döngü mü…', 'What effect? What happens, its color, one-shot or loop…', '想要什么效果？发生什么、颜色、单次还是循环…')}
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
          {L('Açık olan efekti temel al (istenen yönde değiştirilir)', 'Start from the open effect (changed as asked)', '以当前打开的效果为基础（按描述修改）')}
        </label>
        {busy && (
          <div className="lm-ai-wait">
            <span className="spinner" /> {L('Efekt tasarlanıyor…', 'Designing the effect…', '正在设计效果…')}
          </div>
        )}
        {error && <div className="ai-error">{error}</div>}
        {note && <p className="ai-note">{note}</p>}
      </div>
    </Modal>
  )
}
