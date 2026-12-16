// SPDX-License-Identifier: AGPL-3.0-only
// Ritim ve Melodi Makinesi: adım dizici davullar + gamaya kilitli piyano rulosu. Sesler uygulamada sentezlenir;
// döngü WAV olarak audio/loops'a yazılıp miksin seçili kanalına eklenir. Claude tarif edilen tarzda desen önerir.
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import type { AiEngine } from '../../../../shared/aiFill'
import {
  DRUM_LABEL,
  DRUM_VOICES,
  MAX_DRUMS,
  MAX_LOOPS,
  MAX_SYNTHS,
  NOTE_NAMES,
  PRESET_LABEL,
  SCALE_IDS,
  SCALE_LABEL,
  SCALES,
  SYNTH_PRESETS,
  changeScale,
  changeSteps,
  degreeToMidi,
  newPattern,
  normalizeDrum,
  normalizePattern,
  normalizeSynth,
  noteName,
  patternSeconds,
  rowsFor,
  type LoopAiResult
} from '../../../../shared/loops'
import { normalizeStudio } from '../../../../shared/mix'
import { newId } from '../../../../shared/design'
import { enPlural, L } from '../../../../shared/i18n'
import type { DrumLane, DrumVoice, LoopPattern, MixTrack, SynthLane, SynthNote, SynthPreset } from '../../../../shared/types'
import { useStore } from '../../store'
import { Icon } from '../icons'
import { Modal, confirmDialog } from '../overlay'
import { readEngine, saveEngine } from '../AiFill'
import { Knob } from './Controls'
import { LoopPlayer, previewDrum, previewNote, renderLoop } from './loopsynth'
import { engineOptions } from '../../needs'

const HEAD_W = 232
const cellW = (steps: number) => (steps === 32 ? 28 : 48)
const ROW_H = 18

export function LoopMaker(props: { tracks: MixTrack[]; defaultTrack?: string; bpm: number; onRendered: (file: string, trackId: string) => Promise<void> }) {
  const { project, update, toast } = useStore()
  const studio = normalizeStudio(project!.soundStudio)
  const loops = studio.loops ?? []
  const cur = loops.find((l) => l.id === studio.currentLoop) ?? loops[0]
  const player = useMemo(() => new LoopPlayer(), [])
  useEffect(() => () => player.dispose(), [player])
  const [playing, setPlaying] = useState(false)
  const [now, setNow] = useState(-1)
  const [lane, setLane] = useState(0)
  const [repeats, setRepeats] = useState(4)
  const [trackId, setTrackId] = useState(props.defaultTrack ?? props.tracks[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)

  // ---- kayıt
  const setStudioLoops = (fn: (l: LoopPattern[]) => { loops: LoopPattern[]; current?: string }) =>
    update((pr) => {
      const st = normalizeStudio(pr.soundStudio)
      const r = fn(st.loops ?? [])
      return { ...pr, soundStudio: { ...st, loops: r.loops, currentLoop: r.current ?? st.currentLoop } }
    })
  const setPattern = (fn: (p: LoopPattern) => LoopPattern) =>
    update((pr) => {
      const st = normalizeStudio(pr.soundStudio)
      const id = (st.loops ?? []).find((l) => l.id === st.currentLoop)?.id ?? st.loops?.[0]?.id
      return { ...pr, soundStudio: { ...st, loops: (st.loops ?? []).map((l) => (l.id === id ? normalizePattern({ ...fn(l), updatedAt: Date.now() }) : l)) } }
    })
  const addLoop = (p: LoopPattern) => {
    if (loops.length >= MAX_LOOPS) return toast(L(`En fazla ${MAX_LOOPS} döngü`, `At most ${MAX_LOOPS} loops`, `最多 ${MAX_LOOPS} 个循环`), 'info')
    setStudioLoops((l) => ({ loops: [...l, p], current: p.id }))
    setLane(0)
  }

  // ---- çalma
  useEffect(() => {
    if (cur) player.set(cur)
  }, [cur, player])
  useEffect(() => {
    if (!playing) return setNow(-1)
    let raf = 0
    let last = -2
    const tick = () => {
      const s = player.step()
      if (s !== last) setNow((last = s))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, player])
  const toggle = () => {
    if (!cur) return
    if (playing) {
      player.stop()
      setPlaying(false)
    } else {
      void player.play(cur)
      setPlaying(true)
    }
  }
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined)
  keys.current = (e) => {
    const el = e.target as HTMLElement
    if (el.closest?.('input, textarea, select, [contenteditable]') || document.querySelector('.ov')) return
    if (e.code === 'Space') {
      e.preventDefault()
      toggle()
    }
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => keys.current(e)
    window.addEventListener('keydown', k)
    return () => {
      window.removeEventListener('keydown', k)
    }
  }, [])
  useEffect(() => () => player.stop(), [player])

  const exportLoop = async () => {
    if (!cur || !trackId) return
    setBusy(true)
    try {
      const r = await renderLoop(cur, repeats)
      const file = await window.forge.sound.saveLoop(`${cur.name} ${cur.bpm}bpm`, r.wav)
      await props.onRendered(file, trackId)
      toast(
        L(
          `"${cur.name}" miksin kanalına eklendi (${r.seconds.toFixed(1)} sn)`,
          `"${cur.name}" added to the mix (${r.seconds.toFixed(1)} s)`,
          `“${cur.name}”已添加到混音（${r.seconds.toFixed(1)} 秒）`
        ),
        'ok'
      )
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setBusy(false)
    }
  }

  if (!cur)
    return (
      <div className="lm-empty">
        <div className="lm-empty-art">
          {Array.from({ length: 16 }, (_, i) => (
            <span key={i} className={[0, 3, 6, 8, 10, 12, 14].includes(i) ? 'on' : ''} />
          ))}
        </div>
        <h3>{L('Ritim ve Melodi Makinesi', 'Beat & Melody Maker', '节拍与旋律制作')}</h3>
        <p>
          {L(
            'Davulları adım adım dizin, bas ve melodiyi gamaya kilitli ızgarada yazın. Sesler uygulamada üretilir; döngüyü tek tıkla miksin kanalına ekleyin.',
            'Program drums step by step, write bass and melody on a scale-locked grid. The sounds are made in the app; add the loop to a mix track in one click.',
            '逐步编排鼓点，在锁定音阶的网格上写低音和旋律。声音在应用内合成；一键即可把循环加到混音音轨。'
          )}
        </p>
        <div className="row" style={{ gap: 8, justifyContent: 'center' }}>
          <button className="btn primary" onClick={() => addLoop(newPattern(undefined, props.bpm))}>
            <Icon name="plus" size={14} /> {L('Yeni döngü', 'New loop', '新建循环')}
          </button>
          <button className="btn ai-fill-btn" onClick={() => setAiOpen(true)}>
            <Icon name="wand" size={14} /> {L('Yapay zekâ ile öner', 'Suggest with AI', '用 AI 推荐')}
          </button>
        </div>
        <LoopAiDialog open={aiOpen} onClose={() => setAiOpen(false)} player={player} onApply={(p) => addLoop(p)} />
      </div>
    )

  const synth = cur.synths[Math.min(lane, cur.synths.length - 1)]
  const cw = cellW(cur.steps)

  return (
    <div className="lm">
      <div className="lm-bar">
        <button className={`tp-play ${playing ? 'on' : ''}`} onClick={toggle} title={L('Çal / durdur (Boşluk)', 'Play / stop (Space)', '播放 / 停止（空格）')}>
          <Icon name={playing ? 'pause' : 'play'} size={16} />
        </button>
        <div className="lm-pick">
          <select
            value={cur.id}
            onChange={(e) => {
              setStudioLoops((l) => ({ loops: l, current: e.target.value }))
              setLane(0)
            }}
          >
            {loops.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <button className="tp-btn" title={L('Yeni döngü', 'New loop', '新建循环')} onClick={() => addLoop(newPattern(undefined, cur.bpm))}>
            <Icon name="plus" size={14} />
          </button>
          <button className="tp-btn" title={L('Çoğalt', 'Duplicate', '创建副本')} onClick={() => addLoop(normalizePattern({ ...cur, id: newId('loop'), name: `${cur.name} 2` }))}>
            <Icon name="copy" size={13} />
          </button>
          <button
            className="tp-btn"
            title={L('Döngüyü sil', 'Delete the loop', '删除循环')}
            onClick={async () => {
              if (
                !(await confirmDialog({
                  title: L(`"${cur.name}" silinsin mi?`, `Delete "${cur.name}"?`, `删除“${cur.name}”？`),
                  message: L('Miks kanallarına eklenmiş WAV dosyaları kalır.', 'WAV files already added to the mix stay.', '已经添加到混音的 WAV 文件会保留。'),
                  danger: true,
                  ok: L('Sil', 'Delete', '删除')
                }))
              )
                return
              player.stop()
              setPlaying(false)
              setStudioLoops((l) => {
                const rest = l.filter((x) => x.id !== cur.id)
                return { loops: rest, current: rest[0]?.id }
              })
            }}
          >
            <Icon name="trash" size={13} />
          </button>
        </div>
        <input className="lm-name" value={cur.name} onChange={(e) => setPattern((p) => ({ ...p, name: e.target.value }))} />
        <label className="tp-bpm">
          <input type="number" min={40} max={220} value={cur.bpm} onChange={(e) => setPattern((p) => ({ ...p, bpm: Number(e.target.value) || 120 }))} />
          BPM
        </label>
        <div className="seg lm-seg">
          {([16, 32] as const).map((n) => (
            <button key={n} className={cur.steps === n ? 'on' : ''} onClick={() => setPattern((p) => changeSteps(p, n))}>
              {n}
            </button>
          ))}
        </div>
        <Knob
          label={L('Swing', 'Swing', '摇摆')}
          value={cur.swing}
          min={0}
          max={0.5}
          def={0}
          step={0.01}
          size={30}
          fmt={(v) => `${Math.round(50 + v * 50)}%`}
          onChange={(v) => setPattern((p) => ({ ...p, swing: v }))}
        />
        <div className="lm-key">
          <select value={cur.root} onChange={(e) => setPattern((p) => ({ ...p, root: Number(e.target.value) }))} title={L('Ton', 'Key', '调性')}>
            {NOTE_NAMES.map((n, i) => (
              <option key={n} value={i}>
                {n}
              </option>
            ))}
          </select>
          <select value={cur.scale} onChange={(e) => setPattern((p) => changeScale(p, e.target.value as LoopPattern['scale']))} title={L('Gama', 'Scale', '音阶')}>
            {SCALE_IDS.map((s) => (
              <option key={s} value={s}>
                {SCALE_LABEL(s)}
              </option>
            ))}
          </select>
        </div>
        <span className="grow" />
        <button className="btn ai-fill-btn" onClick={() => setAiOpen(true)}>
          <Icon name="wand" size={14} /> {L('Yapay zekâ ile öner', 'Suggest with AI', '用 AI 推荐')}
        </button>
      </div>

      <div className="lm-body">
        <section className="lm-card">
          <header className="lm-head">
            <h4>{L('Davul', 'Drums', '鼓')}</h4>
            <span className="lm-sub">
              {L(
                'Tıkla: aç / kapat · Shift: vurgu · sağ tık: güç · sürükle: boya',
                'Click: on / off · Shift: accent · right-click: velocity · drag: paint',
                '点击：开/关 · Shift：重音 · 右键：力度 · 拖动：涂绘'
              )}
            </span>
            <span className="grow" />
            <select
              className="lm-add"
              value=""
              disabled={cur.drums.length >= MAX_DRUMS}
              onChange={(e) => {
                const voice = e.target.value as DrumVoice
                if (!voice) return
                setPattern((p) => ({ ...p, drums: [...p.drums, normalizeDrum({ voice }, p.steps)] }))
              }}
            >
              <option value="">+ {L('Ses ekle', 'Add a voice', '添加音色')}</option>
              {DRUM_VOICES.map((v) => (
                <option key={v} value={v}>
                  {DRUM_LABEL(v)}
                </option>
              ))}
            </select>
          </header>
          <div className="lm-grid" style={{ ['--cw' as string]: `${cw}px`, ['--head' as string]: `${HEAD_W}px` }}>
            <StepRuler steps={cur.steps} now={now} />
            {cur.drums.map((d) => (
              <DrumRow
                key={d.id}
                d={d}
                steps={cur.steps}
                now={now}
                player={player}
                set={(patch) => setPattern((p) => ({ ...p, drums: p.drums.map((x) => (x.id === d.id ? { ...x, ...patch } : x)) }))}
                remove={() => setPattern((p) => ({ ...p, drums: p.drums.filter((x) => x.id !== d.id) }))}
              />
            ))}
          </div>
        </section>

        <section className="lm-card">
          <header className="lm-head">
            <div className="lm-tabs">
              {cur.synths.map((s, i) => (
                <button key={s.id} className={s === synth ? 'on' : ''} onClick={() => setLane(i)}>
                  {PRESET_LABEL(s.preset)} <small>{s.notes.length}</small>
                </button>
              ))}
              {cur.synths.length < MAX_SYNTHS && (
                <button
                  className="lm-tab-add"
                  title={L('Synth kanalı ekle', 'Add a synth lane', '添加合成器音轨')}
                  onClick={() => {
                    setPattern((p) => ({ ...p, synths: [...p.synths, normalizeSynth({ preset: 'keys', octave: 4 }, p.steps, rowsFor(p.scale))] }))
                    setLane(cur.synths.length)
                  }}
                >
                  <Icon name="plus" size={12} />
                </button>
              )}
            </div>
            <span className="grow" />
            {synth && (
              <SynthControls
                s={synth}
                set={(patch) => setPattern((p) => ({ ...p, synths: p.synths.map((x) => (x.id === synth.id ? { ...x, ...patch } : x)) }))}
                remove={() => {
                  setPattern((p) => ({ ...p, synths: p.synths.filter((x) => x.id !== synth.id) }))
                  setLane(0)
                }}
              />
            )}
          </header>
          {synth ? (
            <PianoRoll
              p={cur}
              s={synth}
              now={now}
              player={player}
              setNotes={(fn) => setPattern((p) => ({ ...p, synths: p.synths.map((x) => (x.id === synth.id ? { ...x, notes: fn(x.notes) } : x)) }))}
            />
          ) : (
            <div className="lm-none">{L('Synth kanalı yok. + ile ekleyin.', 'No synth lane. Add one with +.', '没有合成器音轨，点击 + 添加。')}</div>
          )}
        </section>
      </div>

      <div className="lm-foot">
        <span className="lm-meta">
          {NOTE_NAMES[cur.root]} {SCALE_LABEL(cur.scale)} · {cur.bpm} BPM · {patternSeconds(cur).toFixed(2)} {L('sn', 's', '秒')}
        </span>
        <span className="grow" />
        <label className="lm-inline">
          {L('Tekrar', 'Repeat', '重复')}
          <select value={repeats} onChange={(e) => setRepeats(Number(e.target.value))}>
            {[1, 2, 4, 8].map((n) => (
              <option key={n} value={n}>
                ×{n} · {(patternSeconds(cur) * n).toFixed(1)} {L('sn', 's', '秒')}
              </option>
            ))}
          </select>
        </label>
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
        <button className="btn primary" disabled={busy || !trackId} onClick={() => void exportLoop()}>
          {busy ? <span className="spinner" /> : <Icon name="download" size={14} />} {L('Mikse ekle', 'Add to the mix', '添加到混音')}
        </button>
      </div>

      <LoopAiDialog
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        player={player}
        base={cur}
        onApply={(p, replace) => {
          if (replace) {
            setPattern(() => ({ ...p, id: cur.id }))
            setLane(0)
          } else addLoop(p)
        }}
        onListen={() => setPlaying(true)}
        onStop={() => {
          player.stop()
          setPlaying(false)
        }}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------

function StepRuler({ steps, now }: { steps: number; now: number }) {
  return (
    <div className="lm-row lm-ruler">
      <div className="lm-rhead" />
      <div className="lm-cells">
        {Array.from({ length: steps }, (_, i) => (
          <span key={i} className={`lm-tick ${i % 4 === 0 ? 'beat' : ''} ${i === now ? 'now' : ''}`}>
            {i % 4 === 0 ? i / 4 + 1 : '·'}
          </span>
        ))}
      </div>
    </div>
  )
}

const paint = { on: false, val: 0, lane: '' }
if (typeof window !== 'undefined') window.addEventListener('pointerup', () => (paint.on = false))

function DrumRow({ d, steps, now, player, set, remove }: { d: DrumLane; steps: number; now: number; player: LoopPlayer; set: (p: Partial<DrumLane>) => void; remove: () => void }) {
  const put = (i: number, v: number) => {
    if (d.steps[i] === v) return
    const next = [...d.steps]
    next[i] = v
    set({ steps: next })
    if (v > 0) previewDrum(player, d, v)
  }
  return (
    <div className={`lm-row ${d.mute ? 'muted' : ''}`}>
      <div className="lm-rhead">
        <button className={`lm-voice v-${d.voice}`} onClick={() => previewDrum(player, d)} title={L('Dinle', 'Listen', '试听')}>
          {DRUM_LABEL(d.voice)}
        </button>
        <button className={`ms m ${d.mute ? 'on' : ''}`} onClick={() => set({ mute: !d.mute })} title={L('Sustur', 'Mute', '静音')}>
          M
        </button>
        <Knob label={L('Ses', 'Level', '音量')} value={d.gain} min={-30} max={6} def={0} step={0.5} size={24} fmt={(v) => `${v.toFixed(1)} dB`} onChange={(v) => set({ gain: v })} />
        <Knob label={L('Ton', 'Tune', '音高')} value={d.tune} min={-12} max={12} def={0} step={1} size={24} fmt={(v) => `${v > 0 ? '+' : ''}${v}`} onChange={(v) => set({ tune: v })} />
        <Knob label={L('Sönüm', 'Decay', '衰减')} value={d.decay} min={0.3} max={2} def={1} step={0.05} size={24} fmt={(v) => `×${v.toFixed(2)}`} onChange={(v) => set({ decay: v })} />
        <button className="lm-x" onClick={remove} title={L('Kaldır', 'Remove', '移除')}>
          <Icon name="x" size={11} />
        </button>
      </div>
      <div className="lm-cells">
        {Array.from({ length: steps }, (_, i) => {
          const v = d.steps[i] ?? 0
          return (
            <button
              key={i}
              className={`lm-cell v-${d.voice} ${v > 0 ? 'on' : ''} ${v >= 0.95 ? 'acc' : ''} ${Math.floor(i / 4) % 2 ? 'odd' : ''} ${i === now ? 'now' : ''}`}
              style={{ ['--v' as string]: v }}
              onPointerDown={(e) => {
                if (e.button !== 0) return
                paint.on = true
                paint.lane = d.id
                paint.val = v > 0 ? 0 : e.shiftKey ? 1 : 0.8
                put(i, paint.val)
              }}
              onPointerEnter={() => paint.on && paint.lane === d.id && put(i, paint.val)}
              onContextMenu={(e) => {
                e.preventDefault()
                put(i, v === 0 ? 0.8 : v >= 0.95 ? 0.45 : v >= 0.6 ? 1 : 0.8)
              }}
              aria-label={`${DRUM_LABEL(d.voice)} ${i + 1}`}
            />
          )
        })}
      </div>
    </div>
  )
}

function SynthControls({ s, set, remove }: { s: SynthLane; set: (p: Partial<SynthLane>) => void; remove: () => void }) {
  return (
    <div className="lm-sctl">
      <select value={s.preset} onChange={(e) => set({ preset: e.target.value as SynthPreset })} title={L('Ses rengi', 'Sound', '音色')}>
        {SYNTH_PRESETS.map((p) => (
          <option key={p} value={p}>
            {PRESET_LABEL(p)}
          </option>
        ))}
      </select>
      <span className="lm-oct" title={L('Oktav', 'Octave', '八度')}>
        <button title={L('Oktavı düşür', 'Octave down', '降低八度')} aria-label={L('Oktavı düşür', 'Octave down', '降低八度')} onClick={() => set({ octave: Math.max(1, s.octave - 1) })}>
          −
        </button>
        <b>{L(`Oktav ${s.octave}`, `Octave ${s.octave}`, `八度 ${s.octave}`)}</b>
        <button title={L('Oktavı yükselt', 'Octave up', '升高八度')} aria-label={L('Oktavı yükselt', 'Octave up', '升高八度')} onClick={() => set({ octave: Math.min(6, s.octave + 1) })}>
          +
        </button>
      </span>
      <Knob label={L('Ses', 'Level', '音量')} value={s.gain} min={-30} max={6} def={0} step={0.5} size={26} fmt={(v) => `${v.toFixed(1)} dB`} onChange={(v) => set({ gain: v })} />
      <Knob label={L('Parlak', 'Bright', '明亮度')} value={s.cutoff} min={0} max={1} def={0.6} step={0.01} size={26} fmt={(v) => `${Math.round(v * 100)}%`} onChange={(v) => set({ cutoff: v })} />
      <Knob
        label={L('Pan', 'Pan', '声像')}
        value={s.pan}
        min={-1}
        max={1}
        def={0}
        step={0.02}
        size={26}
        fmt={(v) => (Math.abs(v) < 0.01 ? 'C' : v < 0 ? `L${Math.round(-v * 100)}` : `R${Math.round(v * 100)}`)}
        onChange={(v) => set({ pan: v })}
      />
      <button className={`ms m ${s.mute ? 'on' : ''}`} onClick={() => set({ mute: !s.mute })} title={L('Sustur', 'Mute', '静音')}>
        M
      </button>
      <button className="lm-x" onClick={() => set({ notes: [] })} title={L('Notaları temizle', 'Clear the notes', '清除音符')}>
        <Icon name="refresh" size={11} />
      </button>
      <button className="lm-x" onClick={remove} title={L('Kanalı kaldır', 'Remove the lane', '移除音轨')}>
        <Icon name="trash" size={11} />
      </button>
    </div>
  )
}

type RollDrag = { mode: 'resize' | 'move'; step: number; deg: number; downStep: number; downDeg: number; origStep: number; origDeg: number; moved: boolean }

function PianoRoll({ p, s, now, player, setNotes }: { p: LoopPattern; s: SynthLane; now: number; player: LoopPlayer; setNotes: (fn: (n: SynthNote[]) => SynthNote[]) => void }) {
  const rows = rowsFor(p.scale)
  const cw = cellW(p.steps)
  const per = SCALES[p.scale].length
  const roll = useRef<HTMLDivElement>(null)
  const drag = useRef<RollDrag | null>(null)
  const at = (e: { clientX: number; clientY: number }) => {
    const r = roll.current!.getBoundingClientRect()
    const step = Math.max(0, Math.min(p.steps - 1, Math.floor((e.clientX - r.left) / cw)))
    const deg = Math.max(0, Math.min(rows - 1, rows - 1 - Math.floor((e.clientY - r.top) / ROW_H)))
    return { step, deg, x: e.clientX - r.left }
  }
  const down = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const { step, deg, x } = at(e)
    const hitNote = s.notes.find((n) => n.deg === deg && step >= n.step && step < n.step + n.len)
    try {
      roll.current!.setPointerCapture(e.pointerId)
    } catch {
      /* sentetik olay */
    }
    if (hitNote) {
      const edge = (hitNote.step + hitNote.len) * cw - x < 9
      drag.current = { mode: edge ? 'resize' : 'move', step: hitNote.step, deg: hitNote.deg, downStep: step, downDeg: deg, origStep: hitNote.step, origDeg: hitNote.deg, moved: false }
      return
    }
    setNotes((ns) => [...ns, { step, deg, len: 1, vel: 0.8 }])
    previewNote(player, p, s, deg)
    drag.current = { mode: 'resize', step, deg, downStep: step, downDeg: deg, origStep: step, origDeg: deg, moved: true }
  }
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const g = drag.current
    if (!g) return
    const { step, deg } = at(e)
    if (g.mode === 'resize') {
      const len = Math.max(1, Math.min(p.steps - g.step, step - g.step + 1))
      setNotes((ns) => ns.map((n) => (n.step === g.step && n.deg === g.deg ? { ...n, len } : n)))
      return
    }
    const ns = Math.max(0, Math.min(p.steps - 1, g.origStep + step - g.downStep))
    const nd = Math.max(0, Math.min(rows - 1, g.origDeg + deg - g.downDeg))
    if (ns === g.step && nd === g.deg) return
    if (s.notes.some((n) => n.step === ns && n.deg === nd)) return
    setNotes((list) => list.map((n) => (n.step === g.step && n.deg === g.deg ? { ...n, step: ns, deg: nd, len: Math.min(n.len, p.steps - ns) } : n)))
    if (nd !== g.deg) previewNote(player, p, s, nd, 1)
    g.step = ns
    g.deg = nd
    g.moved = true
  }
  const up = () => {
    const g = drag.current
    drag.current = null
    // Notaya tıklayıp bırakmak onu siler
    if (g && g.mode === 'move' && !g.moved) setNotes((ns) => ns.filter((n) => !(n.step === g.step && n.deg === g.deg)))
  }
  return (
    <div className="lm-roll-wrap" style={{ ['--cw' as string]: `${cw}px`, ['--rh' as string]: `${ROW_H}px`, ['--head' as string]: `${HEAD_W}px` }}>
      <div className="lm-keys">
        {Array.from({ length: rows }, (_, r) => {
          const deg = rows - 1 - r
          const midi = degreeToMidi(deg, p.root, p.scale, s.octave)
          return (
            <button key={r} className={`lm-pk ${deg % per === 0 ? 'root' : ''}`} onClick={() => previewNote(player, p, s, deg)}>
              {noteName(midi)}
            </button>
          )
        })}
      </div>
      <div ref={roll} className={`lm-roll p-${s.preset}`} style={{ width: p.steps * cw, height: rows * ROW_H }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {Array.from({ length: rows }, (_, r) => {
          const deg = rows - 1 - r
          return <div key={r} className={`lm-lane ${deg % per === 0 ? 'root' : ''}`} style={{ top: r * ROW_H }} />
        })}
        {now >= 0 && <div className="lm-now" style={{ left: now * cw, width: cw }} />}
        {s.notes.map((n) => (
          <div
            key={`${n.step}:${n.deg}`}
            className={`lm-note ${now >= n.step && now < n.step + n.len ? 'live' : ''}`}
            style={{ left: n.step * cw + 1, top: (rows - 1 - n.deg) * ROW_H + 1, width: n.len * cw - 2, height: ROW_H - 2, opacity: 0.45 + n.vel * 0.55 }}
          />
        ))}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------

const AI_EXAMPLES = [
  L('Karanlık synthwave kovalamaca, 110 BPM', 'Dark synthwave chase, 110 BPM', '黑暗合成波追逐，110 BPM'),
  L('Lo-fi köy akşamı, yumuşak swing', 'Lo-fi village evening, soft swing', 'Lo-fi 乡村夜晚，轻柔摇摆'),
  L('Epik boss savaşı, ağır tomlar', 'Epic boss battle, heavy toms', '史诗 Boss 战，厚重通鼓'),
  L('Neşeli 8-bit platform teması', 'Cheerful 8-bit platformer theme', '欢快的 8-bit 平台游戏主题'),
  L('Gizlilik bölümü: minimal, gergin', 'Stealth level: minimal, tense', '潜行关卡：极简、紧张')
]

function LoopAiDialog(props: {
  open: boolean
  onClose: () => void
  player: LoopPlayer
  base?: LoopPattern
  onApply: (p: LoopPattern, replace: boolean) => void
  onListen?: () => void
  onStop?: () => void
}) {
  const { project, toast } = useStore()
  const [text, setText] = useState('')
  const [useBase, setUseBase] = useState(false)
  const [steps, setSteps] = useState<16 | 32>(16)
  const [engine, setEngine] = useState<AiEngine>(readEngine)
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<LoopAiResult | null>(null)
  const [error, setError] = useState('')
  const [listening, setListening] = useState(false)
  useEffect(() => {
    if (!props.open) return
    setRes(null)
    setError('')
    setSteps(props.base?.steps ?? 16)
  }, [props.open]) // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => {
    if (listening) {
      props.player.stop()
      props.onStop?.()
      setListening(false)
    }
    props.onClose()
  }
  const run = async () => {
    setBusy(true)
    setError('')
    setRes(null)
    try {
      const r = await window.forge.sound.loopAi({ project: project!, engine, prompt: text, steps, base: useBase ? props.base : undefined })
      setRes(r)
      void props.player.play(r.pattern)
      setListening(true)
      props.onListen?.()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const apply = (replace: boolean) => {
    if (!res) return
    props.onApply(normalizePattern({ ...res.pattern, id: newId('loop') }), replace)
    if (res.usd) toast(`$${res.usd.toFixed(3)}`, 'info')
    close()
  }
  return (
    <Modal
      open={props.open}
      onClose={close}
      title={L('Yapay zekâ ile döngü öner', 'Suggest a loop with AI', '用 AI 推荐循环')}
      sub={L(
        'Tarzı tarif edin: davul, bas ve melodi gelir, hemen dinlersiniz. Beğenirseniz eklersiniz.',
        'Describe the style: drums, bass and melody come back and play right away. Keep it if you like it.',
        '描述风格：鼓、低音和旋律会立刻生成并播放。喜欢就留下。'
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
          {res ? (
            <>
              {props.base && (
                <button className="btn ghost" onClick={() => apply(true)}>
                  {L('Bununla değiştir', 'Replace current', '替换当前')}
                </button>
              )}
              <button className="btn primary" onClick={() => apply(false)}>
                <Icon name="plus" size={14} /> {L('Yeni döngü olarak ekle', 'Add as a new loop', '添加为新循环')}
              </button>
            </>
          ) : (
            <button className="btn primary" disabled={busy || (!text.trim() && !useBase)} onClick={() => void run()}>
              {busy ? <span className="spinner" /> : <Icon name="wand" size={14} />} {L('Öner', 'Suggest', '推荐')}
            </button>
          )}
        </>
      }
    >
      <div className="gen">
        <textarea
          className="input"
          rows={3}
          autoFocus
          value={text}
          placeholder={L('Nasıl bir döngü? Tarz, tempo, duygu, sahne…', 'What kind of loop? Style, tempo, mood, scene…', '想要什么样的循环？风格、节奏、情绪、场景…')}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="chip-row">
          {AI_EXAMPLES.map((x) => (
            <button key={x} type="button" className="chip soft ai-example" onClick={() => setText(x)}>
              {x}
            </button>
          ))}
        </div>
        <div className="gen-row" style={{ gridTemplateColumns: 'auto 1fr' }}>
          <div className="seg lm-seg">
            {([16, 32] as const).map((n) => (
              <button key={n} className={steps === n ? 'on' : ''} onClick={() => setSteps(n)}>
                {L(`${n} adım`, `${n} ${enPlural(n, 'step')}`, `${n} 步`)}
              </button>
            ))}
          </div>
          {props.base && (
            <label className="lm-check">
              <input type="checkbox" checked={useBase} onChange={(e) => setUseBase(e.target.checked)} />
              {L(`"${props.base.name}" temel alınsın (istenen yönde değiştirilir)`, `Start from "${props.base.name}" (changed as asked)`, `以“${props.base.name}”为基础（按描述修改）`)}
            </label>
          )}
        </div>
        {busy && (
          <div className="lm-ai-wait">
            <span className="spinner" /> {L('Desen yazılıyor…', 'Writing the pattern…', '正在编写节奏型…')}
          </div>
        )}
        {error && <div className="ai-error">{error}</div>}
        {res && (
          <div className="lm-ai-res">
            <div className="lm-ai-top">
              <button
                className={`tp-play small ${listening ? 'on' : ''}`}
                title={listening ? L('Durdur', 'Stop', '停止') : L('Dinle', 'Listen', '试听')}
                aria-label={listening ? L('Durdur', 'Stop', '停止') : L('Dinle', 'Listen', '试听')}
                onClick={() => {
                  if (listening) {
                    props.player.stop()
                    props.onStop?.()
                    setListening(false)
                  } else {
                    void props.player.play(res.pattern)
                    props.onListen?.()
                    setListening(true)
                  }
                }}
              >
                <Icon name={listening ? 'pause' : 'play'} size={13} />
              </button>
              <div>
                <b>{res.pattern.name}</b>
                <small>
                  {NOTE_NAMES[res.pattern.root]} {SCALE_LABEL(res.pattern.scale)} · {res.pattern.bpm} BPM · {res.pattern.drums.length} {L('davul', 'drums', '鼓')} ·{' '}
                  {res.pattern.synths.map((s) => PRESET_LABEL(s.preset)).join(', ')}
                </small>
              </div>
            </div>
            <MiniPattern p={res.pattern} />
            {res.note && <p className="ai-note">{res.note}</p>}
          </div>
        )}
      </div>
    </Modal>
  )
}

/** Önerinin küçük önizlemesi: davul vuruşları ve nota yoğunluğu */
function MiniPattern({ p }: { p: LoopPattern }) {
  return (
    <div className="lm-mini" style={{ ['--n' as string]: p.steps }}>
      {p.drums.map((d) => (
        <div key={d.id} className="lm-mini-row">
          <span>{DRUM_LABEL(d.voice)}</span>
          <div>
            {d.steps.map((v, i) => (
              <i key={i} className={`v-${d.voice} ${v > 0 ? 'on' : ''}`} style={{ ['--v' as string]: v }} />
            ))}
          </div>
        </div>
      ))}
      {p.synths.map((s) => (
        <div key={s.id} className="lm-mini-row">
          <span>{PRESET_LABEL(s.preset)}</span>
          <div>
            {Array.from({ length: p.steps }, (_, i) => (
              <i key={i} className={`syn ${s.notes.some((n) => i >= n.step && i < n.step + n.len) ? 'on' : ''}`} />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
