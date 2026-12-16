// SPDX-License-Identifier: AGPL-3.0-only
// Efekt Laboratuvarı: tek tıkla oyun ses efekti (para, lazer, patlama…), düğmelerle ince ayar, Claude'a tarif,
// ses bankası, WAV ve varyasyon seti olarak dışa aktarma, miks kanalına ekleme. Sentez shared/sfx.ts'te.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { AiEngine } from '../../../../shared/aiFill'
import {
  GROUP_LABEL,
  KIND_LABEL,
  MAX_SFX,
  PARAMS,
  SFX_KINDS,
  SFX_RATE,
  SFX_WAVES,
  WAVE_LABEL,
  generate,
  mutate,
  normalizeSfx,
  renderSfx,
  sfxPeaks,
  sfxSeconds,
  type SfxGroup
} from '../../../../shared/sfx'
import { normalizeStudio } from '../../../../shared/mix'
import { writeWav } from '../../../../shared/audioDsp'
import { newId } from '../../../../shared/design'
import { L } from '../../../../shared/i18n'
import type { MixTrack, SfxDesign, SfxKind, SfxParams } from '../../../../shared/types'
import { useStore } from '../../store'
import { Icon } from '../icons'
import { Modal, confirmDialog } from '../overlay'
import { readEngine, saveEngine } from '../AiFill'
import { Knob } from './Controls'
import { engineOptions } from '../../needs'

const GLYPH: Record<SfxKind | 'random', string> = {
  coin: '🪙',
  laser: '⚡',
  explosion: '💥',
  powerup: '⏫',
  hit: '🥊',
  jump: '🦘',
  blip: '🔹',
  magic: '✨',
  click: '🖱️',
  random: '🎲'
}

const newSeed = () => Math.floor(Math.random() * 2 ** 30) + 1

interface Draft {
  name: string
  kind: SfxKind
  params: SfxParams
  /** Bankadaki kaydı düzenliyorsa onun kimliği */
  id?: string
}

// Sekmeler arası geçişte taslak kaybolmasın
let lastDraft: Draft | null = null
const counters: Partial<Record<SfxKind, number>> = {}

let ctx: AudioContext | null = null
let current: AudioBufferSourceNode | null = null
function play(samples: Float32Array): void {
  ctx ??= new AudioContext()
  void ctx.resume()
  current?.stop()
  const b = ctx.createBuffer(1, samples.length, SFX_RATE)
  b.copyToChannel(samples as Float32Array<ArrayBuffer>, 0)
  const s = ctx.createBufferSource()
  s.buffer = b
  s.connect(ctx.destination)
  s.start()
  current = s
  s.onended = () => {
    if (current === s) current = null
  }
}

const fmtVal = (v: number, unit: string) => {
  if (unit === 'Hz') return v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k` : `${Math.round(v)}`
  if (unit === 's') return v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(2)} s`
  if (unit === 'dB') return `${v > 0 ? '+' : ''}${v.toFixed(1)}`
  if (unit === '×') return `×${v.toFixed(2)}`
  if (unit === 'bit') return `${Math.round(v)}`
  if (Math.abs(v) >= 10) return v.toFixed(0)
  return v.toFixed(2)
}

export function SfxLab(props: { tracks: MixTrack[]; defaultTrack?: string; onRendered: (file: string, trackId: string) => Promise<void> }) {
  const { project, update, toast } = useStore()
  const bank = normalizeStudio(project!.soundStudio).sfx ?? []
  const [d, setD] = useState<Draft>(() => lastDraft ?? { name: `${KIND_LABEL('coin')} 1`, kind: 'coin', params: generate('coin', newSeed()) })
  useEffect(() => {
    lastDraft = d
  }, [d])
  const samples = useMemo(() => renderSfx(d.params), [d.params])
  const [trackId, setTrackId] = useState(props.defaultTrack ?? props.tracks[0]?.id ?? '')
  const [busy, setBusy] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)

  // Dalga biçimi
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
    const pk = sfxPeaks(samples, Math.max(1, Math.floor(w / 2)))
    const grad = g.createLinearGradient(0, 0, w, 0)
    grad.addColorStop(0, '#ff6a2b')
    grad.addColorStop(0.5, '#ffb547')
    grad.addColorStop(1, '#f472b6')
    g.fillStyle = grad
    const mid = h / 2
    for (let i = 0; i < pk.length; i++) {
      const a = Math.max(0.5, pk[i] * (h / 2 - 4))
      g.fillRect(i * 2, mid - a, 1.4, a * 2)
    }
    g.fillStyle = 'rgba(255,255,255,0.08)'
    g.fillRect(0, mid, w, 1)
  }, [samples])

  const make = (kind: SfxKind | 'random') => {
    const params = generate(kind, newSeed())
    const k: SfxKind = kind === 'random' ? 'blip' : kind
    const n = (counters[k] = (counters[k] ?? bank.filter((b) => b.kind === k).length) + 1)
    setD({ name: `${KIND_LABEL(kind)} ${n}`, kind: k, params })
    play(renderSfx(params))
  }
  const setParam = (patch: Partial<SfxParams>) => setD((x) => ({ ...x, params: normalizeSfx({ ...x.params, ...patch }) }))
  const commit = () => play(samples)

  // Klavye: Boşluk dinlet
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined)
  keys.current = (e) => {
    const el = e.target as HTMLElement
    if (el.closest?.('input, textarea, select, [contenteditable]') || document.querySelector('.ov')) return
    if (e.code === 'Space') {
      e.preventDefault()
      commit()
    }
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => keys.current(e)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])

  // ---- banka
  const setBank = (fn: (b: SfxDesign[]) => SfxDesign[]) =>
    update((pr) => {
      const st = normalizeStudio(pr.soundStudio)
      return { ...pr, soundStudio: { ...st, sfx: fn(st.sfx ?? []) } }
    })
  const save = (asNew: boolean) => {
    const id = !asNew && d.id && bank.some((b) => b.id === d.id) ? d.id : newId('sfx')
    if (id !== d.id && bank.length >= MAX_SFX) return toast(L(`Bankada en fazla ${MAX_SFX} ses`, `At most ${MAX_SFX} sounds in the bank`, `音效库中最多可保存 ${MAX_SFX} 个音效`), 'info')
    const item: SfxDesign = { id, name: d.name.trim() || KIND_LABEL(d.kind), kind: d.kind, params: d.params, at: Date.now() }
    setBank((b) => (b.some((x) => x.id === id) ? b.map((x) => (x.id === id ? item : x)) : [item, ...b]))
    setD((x) => ({ ...x, id }))
    toast(L(`"${item.name}" bankaya kaydedildi`, `"${item.name}" saved to the bank`, `“${item.name}”已保存到音效库`), 'ok')
  }

  const writeOne = async (name: string, p: SfxParams) => window.forge.sound.saveSfx(name, writeWav({ sampleRate: SFX_RATE, channels: [renderSfx(p)] }))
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

  const groups: SfxGroup[] = ['env', 'pitch', 'tone', 'filter', 'fx']
  const secs = sfxSeconds(d.params)

  return (
    <div className="fx">
      <aside className="fx-side">
        <h4>{L('Üret', 'Generate', '生成')}</h4>
        <div className="fx-kinds">
          {SFX_KINDS.map((k) => (
            <button key={k} className={`fx-kind ${d.kind === k ? 'on' : ''}`} onClick={() => make(k)}>
              <span>{GLYPH[k]}</span>
              {KIND_LABEL(k)}
            </button>
          ))}
        </div>
        <div className="fx-two">
          <button className="fx-kind" onClick={() => make('random')}>
            <span>{GLYPH.random}</span>
            {KIND_LABEL('random')}
          </button>
          <button
            className="fx-kind"
            onClick={() => {
              const params = mutate(d.params, newSeed())
              setD((x) => ({ ...x, params }))
              play(renderSfx(params))
            }}
          >
            <span>±</span>
            {L('Biraz değiştir', 'Mutate', '随机微调')}
          </button>
        </div>
        <button className="btn ai-fill-btn fx-ai" onClick={() => setAiOpen(true)}>
          <Icon name="wand" size={14} /> {L('Yapay zekâya tarif et', 'Describe it to AI', '向 AI 描述')}
        </button>
        <p className="fx-tip">
          {L(
            'Her tıklama yeni bir varyasyon üretir ve çalar. Boşluk: yeniden dinlet.',
            'Every click makes and plays a new variation. Space: play again.',
            '每次点击都会生成并播放一个新变体。空格：再次播放。'
          )}
        </p>
      </aside>

      <section className="fx-main">
        <div className="fx-hero">
          <button className="tp-play" onClick={commit} title={L('Dinle (Boşluk)', 'Play (Space)', '播放（空格键）')}>
            <Icon name="play" size={16} />
          </button>
          <div className="fx-title">
            <input value={d.name} onChange={(e) => setD((x) => ({ ...x, name: e.target.value }))} />
            <small>
              {GLYPH[d.kind]} {KIND_LABEL(d.kind)} · {WAVE_LABEL(d.params.wave)} · {secs < 1 ? `${Math.round(secs * 1000)} ms` : `${secs.toFixed(2)} s`}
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
              <Icon name="plus" size={14} /> {L('Bankaya kaydet', 'Save to bank', '保存到音效库')}
            </button>
          )}
        </div>
        <canvas ref={canvas} className="fx-wave" onClick={commit} />

        <div className="fx-params">
          {groups.map((g) => (
            <div key={g} className={`fx-group g-${g}`}>
              <h5>{GROUP_LABEL(g)}</h5>
              {g === 'tone' && (
                <div className="seg fx-waves">
                  {SFX_WAVES.map((w) => (
                    <button
                      key={w}
                      className={d.params.wave === w ? 'on' : ''}
                      onClick={() => {
                        const params = normalizeSfx({ ...d.params, wave: w })
                        setD((x) => ({ ...x, params }))
                        play(renderSfx(params))
                      }}
                    >
                      {WAVE_LABEL(w)}
                    </button>
                  ))}
                </div>
              )}
              <div className="fx-knobs">
                {PARAMS.filter((s) => s.group === g).map((s) => (
                  <div key={s.key} className={`fx-k ${d.params[s.key] !== s.def ? 'set' : ''}`} onPointerUp={commit}>
                    <Knob
                      label={s.label}
                      value={d.params[s.key]}
                      min={s.min}
                      max={s.max}
                      def={s.def}
                      step={s.step}
                      log={s.log}
                      size={36}
                      fmt={(v) => `${fmtVal(v, s.unit)} ${s.unit === 'Hz' || s.unit === 's' || s.unit === 'dB' || s.unit === '×' ? '' : s.unit}`.trim()}
                      onChange={(v) => setParam({ [s.key]: v } as Partial<SfxParams>)}
                    />
                    <small>{fmtVal(d.params[s.key], s.unit)}</small>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="fx-foot">
          <button
            className="btn ghost"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const f = await writeOne(d.name || KIND_LABEL(d.kind), d.params)
                toast(L(`WAV yazıldı: ${f.split(/[\\/]/).pop()}`, `WAV written: ${f.split(/[\\/]/).pop()}`, `已导出 WAV：${f.split(/[\\/]/).pop()}`), 'ok')
              })
            }
          >
            <Icon name="download" size={14} /> {L('WAV yaz', 'Write WAV', '导出 WAV')}
          </button>
          <button
            className="btn ghost"
            disabled={busy}
            title={L(
              'Aynı sesin dört hafif farklı hali: oyunda tekrar hissini önler',
              'Four slightly different takes of the same sound, so it does not feel repetitive in game',
              '同一音效的 4 个细微变体，避免游戏中反复播放时显得单调'
            )}
            onClick={() =>
              run(async () => {
                const base = d.name || KIND_LABEL(d.kind)
                for (let i = 1; i <= 4; i++) await writeOne(`${base} ${String(i).padStart(2, '0')}`, i === 1 ? d.params : mutate(d.params, d.params.seed + i * 7919, 0.04))
                toast(L(`4 varyasyon yazıldı (audio/sfx)`, `4 variations written (audio/sfx)`, '已导出 4 个变体（audio/sfx）'), 'ok')
              })
            }
          >
            <Icon name="list" size={14} /> {L('4 varyasyon', '4 variations', '导出 4 个变体')}
          </button>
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
            disabled={busy || !trackId}
            onClick={() =>
              run(async () => {
                const f = await writeOne(d.name || KIND_LABEL(d.kind), d.params)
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
          {L('Ses bankası', 'Sound bank', '音效库')} <span>{bank.length}</span>
        </h4>
        {!bank.length && (
          <p className="fx-tip">
            {L(
              'Beğendiğiniz sesleri "Bankaya kaydet" ile saklayın; proje dosyasında kalırlar, sonra yeniden ayarlanabilirler.',
              'Keep the sounds you like with "Save to bank"; they stay in the project file and can be tweaked later.',
              '用“保存到音效库”保留你喜欢的声音；它们会留在项目文件中，之后还可以重新调整。'
            )}
          </p>
        )}
        <div className="fx-list">
          {bank.map((b) => (
            <div key={b.id} className={`fx-item ${d.id === b.id ? 'on' : ''}`}>
              <button className="sb-play" onClick={() => play(renderSfx(b.params))} aria-label={L('Dinle', 'Listen', '试听')}>
                <Icon name="play" size={10} />
              </button>
              <button
                className="fx-item-name"
                onClick={() => {
                  setD({ name: b.name, kind: b.kind, params: b.params, id: b.id })
                  play(renderSfx(b.params))
                }}
              >
                <b>{b.name}</b>
                <small>
                  {GLYPH[b.kind]} {KIND_LABEL(b.kind)} · {Math.round(sfxSeconds(b.params) * 1000)} ms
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

      <SfxAiDialog
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        base={d.params}
        onResult={(r) => {
          setD({ name: r.name, kind: r.kind, params: r.params })
          play(renderSfx(r.params))
        }}
      />
    </div>
  )
}

const AI_EXAMPLES = [
  L('Kristal toplanınca çıkan parlak, iki notalı çınlama', 'A bright two-note chime for collecting a crystal', '收集水晶时响起的明亮双音提示音'),
  L('Uzaktan gelen boğuk top atışı', 'A muffled cannon shot in the distance', '远处传来的沉闷炮声'),
  L('Robotun hasar alınca çıkardığı cızırtılı ses', 'A crackly robot taking damage', '机器人受伤时的电流杂音'),
  L('Menüde imleç gezinirken yumuşak tık', 'A soft tick for moving through a menu', '在菜单中移动光标时的轻柔咔哒声'),
  L('Kalkan açılırken yükselen büyülü uğultu', 'A rising magical hum as a shield powers up', '护盾充能时逐渐升高的魔法嗡鸣')
]

function SfxAiDialog(props: { open: boolean; onClose: () => void; base: SfxParams; onResult: (r: { name: string; kind: SfxKind; params: SfxParams }) => void }) {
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
      const r = await window.forge.sound.sfxAi({ project: project!, engine, prompt: text, base: useBase ? props.base : undefined })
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
        'Duymak istediğiniz sesi anlatın; Claude sentez ayarlarını seçer, ses hemen çalar. İstediğiniz kadar deneyin.',
        'Describe the sound you want to hear; Claude picks the synth settings and it plays right away. Try as often as you like.',
        '描述你想听到的声音；Claude 会选择合成参数并立即播放。想试多少次都可以。'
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
          placeholder={L('Nasıl bir ses? Ne zaman çalıyor, neye benziyor…', 'What sound? When does it play, what is it like…', '想要什么声音？什么时候播放，听感如何……')}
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
          {L('Açık olan sesi temel al (istenen yönde değiştirilir)', 'Start from the open sound (changed as asked)', '以当前声音为基础（按描述修改）')}
        </label>
        {busy && (
          <div className="lm-ai-wait">
            <span className="spinner" /> {L('Ses tasarlanıyor…', 'Designing the sound…', '正在设计声音…')}
          </div>
        )}
        {error && <div className="ai-error">{error}</div>}
        {note && <p className="ai-note">{note}</p>}
      </div>
    </Modal>
  )
}
