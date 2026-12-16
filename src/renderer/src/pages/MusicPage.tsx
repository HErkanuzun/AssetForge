// SPDX-License-Identifier: AGPL-3.0-only
// Müzik Odası: giriş, ana menü, keşif, savaş, boss, gerilim, zafer ve yenilgi müzikleri uygulamada bestelenir ve
// çalınır. Rolle başla, ton / gama / akor yürüyüşü / tempo seç, katmanları karıştır, Claude'a tarif et; partisyonda
// notaları, akorları ve dalgayı gör. Bankada sakla, WAV yaz, Unreal'a döngülü SoundWave ya da aynı temanın
// katmanlarından uyarlanabilir müzik MetaSound'u olarak gönder.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { AiEngine } from '../../../shared/aiFill'
import {
  LAYER_COLOR,
  LAYER_LABEL,
  MAX_MUSIC,
  MODE_LABEL,
  MUSIC_BARS,
  MUSIC_LAYERS,
  MUSIC_LEADS,
  MUSIC_MODES,
  MUSIC_RATE,
  MUSIC_ROLES,
  ROLE_GLYPH,
  ROLE_HINT,
  ROLE_LABEL,
  STATE_ROLES,
  canStateSet,
  fromRole,
  keyName,
  musicPeaks,
  musicSeconds,
  noteNameIn,
  normalizeMusic,
  normalizeMusicBank,
  progressionLabel,
  progressionsFor,
  randomMusic,
  themeVariant,
  type MusicUeItem,
  type MusicUeResult
} from '../../../shared/music'
import { writeWav } from '../../../shared/audioDsp'
import { newId } from '../../../shared/design'
import { L } from '../../../shared/i18n'
import type { MusicCue, MusicLayer, MusicLead, MusicMode, MusicParams } from '../../../shared/types'
import { useStore } from '../store'
import { Icon } from '../components/icons'
import { Modal, PageHead, confirmDialog } from '../components/overlay'
import { readEngine, saveEngine } from '../components/AiFill'
import { Knob } from '../components/sound/Controls'
import { computeMusic } from '../components/music/musicCompute'
import type { MusicResult } from '../components/music/musicWorker'
import '../sound.css'
import '../texture.css'
import '../music.css'
import { engineOptions } from '../needs'

interface Draft {
  name: string
  params: MusicParams
  id?: string
}

let lastDraft: Draft | null = null
const newSeed = () => Math.floor(Math.random() * 2 ** 30) + 1
/** Önizleme örnekleme hızı: dinlemek için yeterli, iki kat hızlı; WAV tam hızda yazılır */
const PREVIEW_RATE = 24000
const LEAD_LABEL = (l: MusicLead): string => LAYER_LABEL(l === 'winds' ? 'winds' : l)
const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export default function MusicPage() {
  const { project, update, toast } = useStore()
  const bank = normalizeMusicBank(project!.musicRoom)
  const [d, setD] = useState<Draft>(() => lastDraft ?? { name: ROLE_LABEL('battle'), params: fromRole('battle', newSeed()) })
  useEffect(() => {
    lastDraft = d
  }, [d])
  const p = d.params
  const setP = (patch: Partial<MusicParams>) => setD((x) => ({ ...x, params: normalizeMusic({ ...x.params, ...patch }) }))
  const setLevel = (l: MusicLayer, v: number) => setD((x) => ({ ...x, params: normalizeMusic({ ...x.params, levels: { ...x.params.levels, [l]: v } }) }))
  const [solo, setSolo] = useState<MusicLayer | null>(null)

  // ---- önizleme (işçide; yalnız en son istek çalışır)
  const result = useRef<MusicResult | null>(null)
  const [version, setVersion] = useState(0)
  const [busy, setBusy] = useState(false)
  const [peaks, setPeaks] = useState<Float32Array | null>(null)
  const pending = useRef<{ params: MusicParams; solo: MusicLayer | null } | null>(null)
  const running = useRef(false)
  const onResult = useRef<(r: MusicResult) => void>(() => {})
  useEffect(() => {
    pending.current = { params: p, solo }
    const t = setTimeout(() => {
      const pump = async () => {
        if (running.current) return
        running.current = true
        setBusy(true)
        while (pending.current) {
          const job = pending.current
          pending.current = null
          try {
            const r = await computeMusic(job.params, PREVIEW_RATE, { only: job.solo ? [job.solo] : undefined })
            result.current = r
            onResult.current(r)
            setPeaks(musicPeaks(r, 900))
            setVersion((v) => v + 1)
          } catch (e) {
            toast((e as Error).message, 'error')
          }
        }
        setBusy(false)
        running.current = false
      }
      void pump()
    }, 120)
    return () => clearTimeout(t)
  }, [p, solo, toast])

  // ---- çalma (Web Audio): yeni sonuç gelince aynı yerden kısa geçişle devam
  const ac = useRef<AudioContext | null>(null)
  const voice = useRef<{ node: AudioBufferSourceNode; gain: GainNode; startedAt: number; offset: number; dur: number; loop: boolean } | null>(null)
  const [playing, setPlaying] = useState(false)
  const position = useCallback((): number => {
    const v = voice.current
    const ctx = ac.current
    if (!v || !ctx) return 0
    const t = v.offset + ctx.currentTime - v.startedAt
    return v.loop ? t % v.dur : Math.min(t, v.dur)
  }, [])
  const startAt = useCallback((r: MusicResult, from: number, fade = 0.03) => {
    const ctx = (ac.current ??= new AudioContext())
    void ctx.resume()
    const buf = ctx.createBuffer(2, Math.max(1, r.l.length), r.sampleRate)
    buf.copyToChannel(new Float32Array(r.l), 0)
    buf.copyToChannel(new Float32Array(r.r), 1)
    const node = ctx.createBufferSource()
    node.buffer = buf
    node.loop = r.loop
    const gain = ctx.createGain()
    node.connect(gain).connect(ctx.destination)
    const now = ctx.currentTime
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(1, now + fade)
    const old = voice.current
    if (old) {
      old.gain.gain.cancelScheduledValues(now)
      old.gain.gain.setValueAtTime(old.gain.gain.value, now)
      old.gain.gain.linearRampToValueAtTime(0, now + fade)
      old.node.onended = null
      old.node.stop(now + fade + 0.01)
    }
    const at = Math.max(0, Math.min(from, r.seconds - 0.01))
    node.start(now, at)
    const v = { node, gain, startedAt: now, offset: at, dur: r.seconds, loop: r.loop }
    node.onended = () => {
      if (voice.current === v) {
        voice.current = null
        setPlaying(false)
      }
    }
    voice.current = v
    setPlaying(true)
  }, [])
  const stop = useCallback(() => {
    const v = voice.current
    voice.current = null
    if (v) {
      v.node.onended = null
      const now = ac.current!.currentTime
      v.gain.gain.setValueAtTime(v.gain.gain.value, now)
      v.gain.gain.linearRampToValueAtTime(0, now + 0.05)
      v.node.stop(now + 0.06)
    }
    setPlaying(false)
  }, [])
  onResult.current = (r) => {
    if (voice.current) startAt(r, position() * (r.seconds / Math.max(0.01, voice.current.dur)), 0.08)
  }
  const toggle = useCallback(() => {
    if (voice.current) stop()
    else if (result.current) startAt(result.current, 0)
  }, [startAt, stop])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.code !== 'Space' || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(el.tagName) || el.isContentEditable) return
      e.preventDefault()
      toggle()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [toggle])
  useEffect(
    () => () => {
      voice.current?.node.stop()
      voice.current = null
      void ac.current?.close()
      ac.current = null
    },
    []
  )

  // ---- partisyon tuvali
  const stage = useRef<HTMLCanvasElement>(null)
  const [clock, setClock] = useState(0)
  useEffect(() => {
    let raf = 0
    let last = -1
    const draw = () => {
      raf = requestAnimationFrame(draw)
      const cv = stage.current
      const r = result.current
      if (!cv || !r) return
      const dpr = window.devicePixelRatio || 1
      const w = Math.round(cv.clientWidth * dpr)
      const h = Math.round(cv.clientHeight * dpr)
      if (cv.width !== w || cv.height !== h) {
        cv.width = w
        cv.height = h
        last = -1
      }
      const pos = voice.current ? position() : -1
      const key = Math.round(pos * 30)
      if (key === last && pos < 0 && cv.dataset.v === String(version)) return
      last = key
      cv.dataset.v = String(version)
      paintScore(cv.getContext('2d')!, w, h, dpr, r, peaks, pos)
      if (voice.current) setClock(pos)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [version, peaks, position])
  const seek = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = result.current
    if (!r) return
    const box = e.currentTarget.getBoundingClientRect()
    const x = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width))
    startAt(r, x * r.seconds, 0.03)
  }

  // ---- banka
  const setBank = (fn: (b: MusicCue[]) => MusicCue[]) => update((pr) => ({ ...pr, musicRoom: fn(normalizeMusicBank(pr.musicRoom)) }))
  const save = (asNew: boolean) => {
    const id = !asNew && d.id && bank.some((b) => b.id === d.id) ? d.id : newId('mus')
    if (id !== d.id && bank.length >= MAX_MUSIC) return toast(L(`Bankada en fazla ${MAX_MUSIC} parça`, `At most ${MAX_MUSIC} cues in the bank`, `音乐库最多保存 ${MAX_MUSIC} 首曲目`), 'info')
    const item: MusicCue = { id, name: d.name.trim() || L('Müzik', 'Music', '音乐'), params: p, at: Date.now() }
    setBank((b) => (b.some((x) => x.id === id) ? b.map((x) => (x.id === id ? item : x)) : [item, ...b]))
    setD((x) => ({ ...x, id }))
    toast(L(`"${item.name}" bankaya kaydedildi`, `"${item.name}" saved to the bank`, `“${item.name}”已保存到音乐库`), 'ok')
  }
  const [picked, setPicked] = useState<string[]>([])
  const pickedCues = picked.map((id) => bank.find((b) => b.id === id)).filter((x): x is MusicCue => !!x)
  const setReady = canStateSet(pickedCues.map((c) => ({ loop: c.params.loop, bpm: c.params.bpm, bars: c.params.bars })))
  const makeLayers = () => {
    if (bank.length + STATE_ROLES.length > MAX_MUSIC) return toast(L(`Bankada en fazla ${MAX_MUSIC} parça`, `At most ${MAX_MUSIC} cues in the bank`, `音乐库最多保存 ${MAX_MUSIC} 首曲目`), 'info')
    const base = d.name.trim() || L('Tema', 'Theme', '主题')
    const now = Date.now()
    const items: MusicCue[] = STATE_ROLES.map((role, i) => ({ id: newId('mus'), name: `${base} · ${ROLE_LABEL(role)}`, params: themeVariant(p, role), at: now + i }))
    setBank((b) => [...items, ...b])
    setPicked(items.map((x) => x.id))
    setD({ name: items[STATE_ROLES.length - 1].name, params: items[STATE_ROLES.length - 1].params, id: items[STATE_ROLES.length - 1].id })
    toast(
      L(
        `${items.length} katman bankada ve seçili: aynı ton, tempo, akor ve melodi. "Unreal'a set olarak gönder" ile tek MetaSound olur.`,
        `${items.length} layers in the bank and selected: same key, tempo, chords and tune. "Send to Unreal as a set" makes them one MetaSound.`,
        `${items.length} 个图层已加入音乐库并全部选中：调性、速度、和弦和旋律都相同。使用“作为组合发送到 Unreal”即可将它们合成为一个 MetaSound。`
      ),
      'ok'
    )
  }

  // ---- dışa aktarma
  const [written, setWritten] = useState<{ file: string; key: string } | null>(null)
  const [work, setWork] = useState<'' | 'wav' | 'ue' | 'set'>('')
  const [ueResult, setUeResult] = useState<MusicUeResult | null>(null)
  const name = d.name.trim() || L('Müzik', 'Music', '音乐')
  const exportKey = JSON.stringify([name, p])
  const writeCue = async (cueName: string, q: MusicParams): Promise<string> => {
    const r = await computeMusic(q, MUSIC_RATE, { cache: false })
    const wav = writeWav({ sampleRate: r.sampleRate, channels: [r.l, r.r] })
    const res = await window.forge.music.save(cueName, wav, { role: q.role, bpm: q.bpm, bars: q.bars, loop: q.loop, key: keyName(q.mode, q.root), seconds: r.seconds })
    return res.file
  }
  const exportWav = async () => {
    setWork('wav')
    try {
      const file = await writeCue(name, p)
      setWritten({ file, key: exportKey })
      toast(
        L(
          `WAV yazıldı: audio/music/${file.split(/[\\/]/).slice(-2).join('/')}`,
          `WAV written: audio/music/${file.split(/[\\/]/).slice(-2).join('/')}`,
          `WAV 已写入：audio/music/${file.split(/[\\/]/).slice(-2).join('/')}`
        ),
        'ok'
      )
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setWork('')
    }
  }
  const item = (file: string, n: string, q: MusicParams): MusicUeItem => ({ file, name: n, role: q.role, loop: q.loop, bpm: q.bpm, bars: q.bars })
  const report = (r: MusicUeResult) => {
    setUeResult(r)
    toast(
      r.warnings.length
        ? L('Unreal’a aktarıldı (uyarılarla)', 'Imported into Unreal (with warnings)', '已导入 Unreal（有警告）')
        : L(`Unreal’a aktarıldı: ${r.metasound ?? r.sounds[0]}`, `Imported into Unreal: ${r.metasound ?? r.sounds[0]}`, `已导入 Unreal：${r.metasound ?? r.sounds[0]}`),
      r.warnings.length ? 'info' : 'ok'
    )
  }
  const sendUe = async () => {
    setWork('ue')
    setUeResult(null)
    try {
      let file = written && written.key === exportKey ? written.file : ''
      if (!file) {
        file = await writeCue(name, p)
        setWritten({ file, key: exportKey })
      }
      report(await window.forge.music.ue([item(file, name, p)]))
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setWork('')
    }
  }
  const sendSet = async () => {
    setWork('set')
    setUeResult(null)
    try {
      const items: MusicUeItem[] = []
      for (const c of pickedCues) items.push(item(await writeCue(c.name, c.params), c.name, c.params))
      report(await window.forge.music.ue(items))
    } catch (e) {
      toast((e as Error).message, 'error')
    } finally {
      setWork('')
    }
  }

  const [aiOpen, setAiOpen] = useState(false)
  const r = result.current
  const progs = progressionsFor(p.mode)
  const secs = musicSeconds(p)

  return (
    <div className="page texlab musicroom">
      <PageHead
        icon={<Icon name="music" size={22} />}
        title={L('Müzik Odası', 'Music Room', '音乐')}
        lead={L(
          'Giriş, menü, keşif, savaş ve boss müzikleri: uygulamada bestelenir',
          'Intro, menu, exploration, battle and boss music, composed in the app',
          '片头、菜单、探索、战斗与 Boss 音乐，均在应用内创作'
        )}
        info={L(
          'Müzik burada bestelenir ve orkestra sesleriyle (yaylılar, bakırlar, koro, piyano, arp, flüt, epik davullar, braam) çalınır: dosya ya da servis gerekmez. Döngüler sondan başa kesintisiz geçer. WAV proje klasöründe audio/music/<ad>/ altına yazılır; “Unreal’a gönder” döngülü bir SoundWave kurar, aynı temanın katmanları ise oyunda “State” ile geçiş yapan tek bir MetaSound olur.',
          'Music is composed here and played with orchestral sounds (strings, brass, choir, piano, harp, flute, epic drums, braams): no files or services needed. Loops run from the end back to the start without a seam. The WAV is written under audio/music/<name>/ in the project folder; “Send to Unreal” sets up a looping SoundWave, and the layers of one theme become a single MetaSound that switches with “State” in the game.',
          '音乐在这里创作，并使用管弦乐音色（弦乐、铜管、合唱、钢琴、竖琴、长笛、史诗鼓、braam）演奏：不需要任何文件或服务。循环首尾无缝衔接。WAV 会写入项目文件夹的 audio/music/<name>/ 下；点击“发送到 Unreal”会创建一个循环 SoundWave，而同一主题的多个图层会合并为一个 MetaSound，在游戏中通过“State”切换。'
        )}
      />
      <div className="tx">
        <aside className="fx-side tx-side">
          <h4>{L('Oyundaki yeri', 'Where it plays', '播放场景')}</h4>
          <div className="mu-roles">
            {MUSIC_ROLES.map((role) => (
              <button key={role} className={`mu-role ${p.role === role ? 'on' : ''}`} title={ROLE_HINT(role)} onClick={() => setD({ name: ROLE_LABEL(role), params: fromRole(role, newSeed()) })}>
                <span>{ROLE_GLYPH[role]}</span>
                {ROLE_LABEL(role)}
              </button>
            ))}
          </div>
          <div className="fx-two">
            <button className="fx-kind" onClick={() => setD({ name: L('Rastgele parça', 'Random cue', '随机曲目'), params: randomMusic(newSeed()) })}>
              <span>🎲</span>
              {L('Rastgele', 'Random', '随机')}
            </button>
            <button className="fx-kind" title={L('Aynı ayarlar, yeni melodi ve ritim', 'Same settings, a new tune and rhythm', '相同的设置，新的旋律和节奏')} onClick={() => setP({ seed: newSeed() })}>
              <span>🎼</span>
              {L('Yeni melodi', 'New tune', '新旋律')}
            </button>
          </div>
          <button className="btn ai-fill-btn fx-ai" onClick={() => setAiOpen(true)}>
            <Icon name="wand" size={14} /> {L('Yapay zekâya tarif et', 'Describe it to AI', '向 AI 描述')}
          </button>
          <div className="mu-adapt">
            <h4>{L('Uyarlanabilir müzik', 'Adaptive music', '自适应音乐')}</h4>
            <p className="fx-tip">
              {L(
                'Bu parçadan aynı ton, tempo, akor ve melodiyle Keşif, Gerilim ve Savaş katmanları üretir. Unreal’da birlikte çalar; oyunda “State” 0 → 2 arasında yumuşakça geçer.',
                'Makes Exploration, Tension and Battle layers of this cue with the same key, tempo, chords and tune. In Unreal they play together and “State” 0 → 2 cross-fades between them in the game.',
                '为该曲目生成探索、紧张和战斗图层，调性、速度、和弦和旋律都相同。它们在 Unreal 中一起播放，游戏内的“State”会在 0 → 2 之间平滑过渡。'
              )}
            </p>
            <button className="btn" onClick={makeLayers}>
              <Icon name="beat" size={14} /> {L('Bu temadan katmanlar', 'Layers from this theme', '用此主题生成图层')}
            </button>
          </div>
        </aside>

        <section className="fx-main">
          <div className="fx-hero">
            <span className="mu-glyph">{ROLE_GLYPH[p.role]}</span>
            <div className="fx-title">
              <input value={d.name} onChange={(e) => setD((x) => ({ ...x, name: e.target.value }))} />
              <small>
                {ROLE_LABEL(p.role)} · {keyName(p.mode, p.root)} · {p.bpm} BPM · {p.bars} {L('ölçü', 'bars', '小节')} · {fmtTime(secs)} ·{' '}
                {p.loop ? `🔁 ${L('döngü', 'loop', '循环')}` : `⏹ ${L('tek sefer', 'one-shot', '单次')}`}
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
                <Icon name="plus" size={14} /> {L('Bankaya kaydet', 'Save to bank', '保存到音乐库')}
              </button>
            )}
          </div>

          <div className="mu-stage">
            <div className="mu-transport">
              <button className={`tp-play ${playing ? 'on' : ''}`} disabled={!r} onClick={toggle} title={L('Çal / durdur (Boşluk)', 'Play / stop (Space)', '播放 / 停止（空格键）')}>
                <Icon name={playing ? 'pause' : 'play'} size={16} />
              </button>
              <code className="mu-clock">
                {fmtTime(playing ? clock : 0)} / {fmtTime(r?.seconds ?? secs)}
              </code>
              {busy && <span className="spinner" title={L('Besteleniyor…', 'Composing…', '正在编曲…')} />}
              {solo && (
                <button className="chip soft" onClick={() => setSolo(null)}>
                  {L('Solo', 'Solo', '独奏')}: {LAYER_LABEL(solo)} ✕
                </button>
              )}
              <span className="grow" />
              {r && Number.isFinite(r.lufs) && (
                <small
                  className="mu-meter"
                  title={L('Oyun müziği hedefi -18 LUFS; tepe -1 dBFS altında', 'Game music target -18 LUFS; peaks below -1 dBFS', '游戏音乐目标 -18 LUFS；峰值低于 -1 dBFS')}
                >
                  {r.lufs.toFixed(1)} LUFS · {L('tepe', 'peak', '峰值')} {(20 * Math.log10(Math.max(1e-6, r.peak))).toFixed(1)} dB
                </small>
              )}
            </div>
            <canvas ref={stage} className="mu-score" onPointerDown={seek} />
          </div>

          <div className="vx-modes mu-modes">
            <label className="lm-inline">
              {L('Ton', 'Key', '调性')}
              <select value={p.root} onChange={(e) => setP({ root: Number(e.target.value) })}>
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i} value={i}>
                    {noteNameIn(p.mode, i, i)}
                  </option>
                ))}
              </select>
            </label>
            <label className="lm-inline">
              {L('Gama', 'Mode', '调式')}
              <select value={p.mode} onChange={(e) => setP({ mode: e.target.value as MusicMode })}>
                {MUSIC_MODES.map((m) => (
                  <option key={m} value={m}>
                    {MODE_LABEL(m)}
                  </option>
                ))}
              </select>
            </label>
            <label className="lm-inline mu-prog">
              {L('Akorlar', 'Chords', '和弦')}
              <select value={p.progression} onChange={(e) => setP({ progression: Number(e.target.value) })}>
                {progs.map((_, i) => (
                  <option key={i} value={i}>
                    {progressionLabel(p.mode, p.root, i)}
                  </option>
                ))}
              </select>
            </label>
            <div className="seg" title={L('Her akor kaç ölçü sürer', 'How many bars each chord lasts', '每个和弦持续几小节')}>
              {([1, 2] as const).map((n) => (
                <button key={n} className={p.chordBars === n ? 'on' : ''} onClick={() => setP({ chordBars: n })}>
                  {n === 1 ? L('Akor / 1 ölçü', 'Chord / 1 bar', '和弦 / 1 小节') : L('Akor / 2 ölçü', 'Chord / 2 bars', '和弦 / 2 小节')}
                </button>
              ))}
            </div>
            <label className="lm-inline">
              {L('Uzunluk', 'Length', '长度')}
              <select value={p.bars} onChange={(e) => setP({ bars: Number(e.target.value) })}>
                {MUSIC_BARS.map((b) => (
                  <option key={b} value={b} disabled={musicSeconds({ bars: b, bpm: p.bpm }) > 150}>
                    {b} {L('ölçü', 'bars', '小节')} · {fmtTime(musicSeconds({ bars: b, bpm: p.bpm }))}
                  </option>
                ))}
              </select>
            </label>
            <label className="lm-inline">
              {L('Melodi', 'Tune', '旋律')}
              <select value={p.lead} onChange={(e) => setP({ lead: e.target.value as MusicLead })}>
                {MUSIC_LEADS.map((l) => (
                  <option key={l} value={l}>
                    {LEAD_LABEL(l)}
                  </option>
                ))}
              </select>
            </label>
            <div className="seg">
              <button className={p.loop ? 'on' : ''} onClick={() => setP({ loop: true })}>
                🔁 {L('Döngü', 'Loop', '循环')}
              </button>
              <button className={!p.loop ? 'on' : ''} onClick={() => setP({ loop: false })}>
                ⏹ {L('Tek sefer', 'One-shot', '单次播放')}
              </button>
            </div>
          </div>

          <div className="fx-params mu-params">
            <div className="fx-group">
              <h5>{L('Parça', 'Cue', '曲目')}</h5>
              <div className="fx-knobs">
                <div className="fx-k">
                  <Knob
                    label="BPM"
                    value={p.bpm}
                    min={50}
                    max={180}
                    def={fromRole(p.role, 1).bpm}
                    step={1}
                    size={36}
                    fmt={(v) => String(Math.round(v))}
                    onChange={(v) => setP({ bpm: Math.round(v) })}
                  />
                  <small>{p.bpm}</small>
                </div>
                <div className="fx-k" title={L('Katmanların ne kadar erken girdiği ve davul yoğunluğu', 'How early layers come in and how busy the drums are', '图层进入的早晚和鼓点的密集程度')}>
                  <Knob
                    label={L('Yoğunluk', 'Intensity', '强度')}
                    value={p.intensity}
                    min={0}
                    max={1}
                    def={fromRole(p.role, 1).intensity}
                    step={0.01}
                    size={36}
                    fmt={(v) => v.toFixed(2)}
                    onChange={(v) => setP({ intensity: v })}
                  />
                  <small>{Math.round(p.intensity * 100)}%</small>
                </div>
                <div className="fx-k" title={L('Melodinin yoğunluğu (0 = melodi yok)', 'How busy the tune is (0 = no tune)', '旋律的密度（0 = 无旋律）')}>
                  <Knob
                    label={L('Melodi', 'Tune', '旋律')}
                    value={p.melody}
                    min={0}
                    max={1}
                    def={fromRole(p.role, 1).melody}
                    step={0.01}
                    size={36}
                    fmt={(v) => v.toFixed(2)}
                    onChange={(v) => setP({ melody: v })}
                  />
                  <small>{Math.round(p.melody * 100)}%</small>
                </div>
                <div className="fx-k">
                  <Knob
                    label={L('Salon', 'Hall', '大厅')}
                    value={p.reverb}
                    min={0}
                    max={1}
                    def={fromRole(p.role, 1).reverb}
                    step={0.01}
                    size={36}
                    fmt={(v) => v.toFixed(2)}
                    onChange={(v) => setP({ reverb: v })}
                  />
                  <small>{Math.round(p.reverb * 100)}%</small>
                </div>
              </div>
            </div>
          </div>

          <div className="mu-mixer">
            {MUSIC_LAYERS.map((l) => (
              <div key={l} className={`mu-strip ${p.levels[l] <= 0 ? 'off' : ''} ${solo === l ? 'solo' : ''}`} style={{ ['--c' as string]: LAYER_COLOR[l] }}>
                <Knob
                  label={LAYER_LABEL(l)}
                  value={p.levels[l]}
                  min={0}
                  max={1}
                  def={fromRole(p.role, 1).levels[l]}
                  step={0.01}
                  size={34}
                  fmt={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => setLevel(l, v)}
                />
                <div className="mu-ms">
                  <button
                    className={p.levels[l] <= 0 ? 'on' : ''}
                    title={L('Kapat / aç', 'Off / on', '关闭 / 打开')}
                    onClick={() => setLevel(l, p.levels[l] > 0 ? 0 : fromRole(p.role, 1).levels[l] || 0.6)}
                  >
                    M
                  </button>
                  <button
                    className={solo === l ? 'on' : ''}
                    disabled={p.levels[l] <= 0}
                    title={L('Yalnız bunu dinle', 'Listen to this alone', '单独试听')}
                    onClick={() => setSolo((x) => (x === l ? null : l))}
                  >
                    S
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="fx-foot">
            <span className="grow" />
            {written && (
              <button className="btn ghost" onClick={() => void window.forge.texture.show(written.file).catch((e: Error) => toast(e.message, 'error'))}>
                <Icon name="folder" size={14} /> {L('Klasörde göster', 'Show in folder', '在文件夹中显示')}
              </button>
            )}
            <button className="btn" disabled={!!work} onClick={() => void exportWav()}>
              {work === 'wav' ? <span className="spinner" /> : <Icon name="download" size={14} />} {L('WAV yaz', 'Write WAV', '导出 WAV')}
            </button>
            <button
              className="btn primary"
              disabled={!!work}
              onClick={() => void sendUe()}
              title={L(
                'Açık Unreal editörüne: SC_Music sınıfına bağlı SoundWave',
                'Into the open Unreal editor: a SoundWave in the SC_Music class',
                '发送到当前打开的 Unreal 编辑器：属于 SC_Music 类的 SoundWave'
              )}
            >
              {work === 'ue' ? <span className="spinner" /> : <Icon name="send" size={14} />} {L('Unreal’a gönder', 'Send to Unreal', '发送到 Unreal')}
            </button>
          </div>
          {ueResult && (
            <div className="vx-ue">
              <b>
                <Icon name="check" size={13} /> {ueResult.metasound ?? ueResult.sounds.join(', ')}
              </b>
              {ueResult.metasound && <small>{ueResult.sounds.join(' · ')}</small>}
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
            {L('Müzik bankası', 'Music bank', '音乐库')} <span>{bank.length}</span>
          </h4>
          {!bank.length && (
            <p className="fx-tip">
              {L(
                'Beğendiğiniz parçaları "Bankaya kaydet" ile saklayın; ayarlar proje dosyasında kalır. Aynı tempo ve uzunluktaki 2-4 döngüyü işaretleyip Unreal’a uyarlanabilir set olarak gönderebilirsiniz.',
                'Keep the cues you like with "Save to bank"; the settings stay in the project file. Tick 2-4 loops of the same tempo and length to send them to Unreal as an adaptive set.',
                '用“保存到音乐库”留住你喜欢的曲目；设置会保存在项目文件中。勾选 2–4 个速度和长度相同的循环，即可将它们作为自适应组合发送到 Unreal。'
              )}
            </p>
          )}
          <div className="fx-list">
            {bank.map((b) => (
              <div key={b.id} className={`fx-item mu-item ${d.id === b.id ? 'on' : ''}`}>
                <input
                  type="checkbox"
                  title={L('Uyarlanabilir sete ekle', 'Add to the adaptive set', '添加到自适应组合')}
                  checked={picked.includes(b.id)}
                  disabled={!b.params.loop || (!picked.includes(b.id) && picked.length >= 4)}
                  onChange={(e) => setPicked((x) => (e.target.checked ? [...x, b.id] : x.filter((y) => y !== b.id)))}
                />
                <button className="fx-item-name" onClick={() => setD({ name: b.name, params: b.params, id: b.id })}>
                  <b>
                    {ROLE_GLYPH[b.params.role]} {b.name}
                  </b>
                  <small>
                    {keyName(b.params.mode, b.params.root)} · {b.params.bpm} BPM · {b.params.bars} {L('ölçü', 'bars', '小节')}
                  </small>
                </button>
                <button
                  className="lm-x"
                  title={L('Sil', 'Delete', '删除')}
                  onClick={async () => {
                    if (
                      await confirmDialog({
                        title: L(`"${b.name}" silinsin mi?`, `Delete "${b.name}"?`, `删除“${b.name}”？`),
                        message: L('Yazılmış WAV dosyaları ve Unreal’daki asset’ler kalır.', 'WAV files already written and assets in Unreal stay.', '已写入的 WAV 文件和 Unreal 中的资产会保留。'),
                        danger: true,
                        ok: L('Sil', 'Delete', '删除')
                      })
                    ) {
                      setBank((x) => x.filter((y) => y.id !== b.id))
                      setPicked((x) => x.filter((y) => y !== b.id))
                    }
                  }}
                >
                  <Icon name="x" size={11} />
                </button>
              </div>
            ))}
          </div>
          {picked.length > 0 && (
            <div className="mu-set">
              <small>
                {setReady
                  ? L(
                      `${pickedCues.length} döngü: State 0 → ${pickedCues.length - 1}`,
                      `${pickedCues.length} loops: State 0 → ${pickedCues.length - 1}`,
                      `${pickedCues.length} 个循环：State 0 → ${pickedCues.length - 1}`
                    )
                  : L('Set için aynı tempo ve uzunlukta 2-4 döngü seçin', 'Pick 2-4 loops of the same tempo and length for a set', '请选择 2–4 个速度和长度相同的循环来组成一组')}
              </small>
              <button className="btn primary" disabled={!setReady || !!work} onClick={() => void sendSet()}>
                {work === 'set' ? <span className="spinner" /> : <Icon name="send" size={14} />} {L('Unreal’a set olarak gönder', 'Send to Unreal as a set', '作为组合发送到 Unreal')}
              </button>
            </div>
          )}
        </aside>
      </div>
      <MusicAiDialog open={aiOpen} onClose={() => setAiOpen(false)} base={p} onResult={(x) => setD({ name: x.name, params: x.params })} />
    </div>
  )
}

/** Partisyon: üstte akorlar ve bölümler, ortada katman renginde notalar, altta davul / efekt şeridi ve dalga */
function paintScore(g: CanvasRenderingContext2D, w: number, h: number, dpr: number, r: MusicResult, peaks: Float32Array | null, pos: number): void {
  const s = r.score
  g.clearRect(0, 0, w, h)
  g.fillStyle = '#0b0d12'
  g.fillRect(0, 0, w, h)
  if (!s.beats || r.seconds <= 0) return
  // Zaman ekseni saniye: döngüde tam döngü, tek seferlikte kapanış kuyruğu da görünür
  const x = (beat: number) => ((beat * 60) / r.bpm / r.seconds) * w
  const top = 20 * dpr
  const waveH = 34 * dpr
  const drumH = 22 * dpr
  const rollTop = top + 4 * dpr
  const rollBot = h - waveH - drumH - 6 * dpr
  // Bölümler ve ölçüler
  s.bars.forEach((b, i) => {
    const x0 = x(i * 4)
    const x1 = x(i * 4 + 4)
    g.fillStyle = b.section === 'B' ? 'rgba(255,255,255,0.035)' : b.section === 'end' ? 'rgba(251,191,36,0.07)' : 'rgba(255,255,255,0.012)'
    g.fillRect(x0, top, x1 - x0, h - top)
    g.fillStyle = `rgba(255,140,60,${0.12 + 0.35 * b.energy})`
    g.fillRect(x0, top - 3 * dpr, Math.max(1, (x1 - x0) * b.energy), 2 * dpr)
    g.fillStyle = 'rgba(255,255,255,0.08)'
    g.fillRect(Math.round(x0), top, 1, h - top)
    g.fillStyle = 'rgba(229,231,235,0.85)'
    g.font = `${11 * dpr}px system-ui, sans-serif`
    const prev = s.bars[i - 1]
    if (!prev || prev.name !== b.name || i % 4 === 0) g.fillText(b.name, x0 + 4 * dpr, 13 * dpr)
  })
  // Notalar
  const pitched = s.notes.filter((n) => n.layer !== 'drums' && n.layer !== 'fx')
  let lo = 127
  let hi = 0
  for (const n of pitched) {
    lo = Math.min(lo, n.m)
    hi = Math.max(hi, n.m)
  }
  if (lo > hi) {
    lo = 36
    hi = 84
  }
  const y = (m: number) => rollBot - ((m - lo + 1) / (hi - lo + 2)) * (rollBot - rollTop)
  const nh = Math.max(2 * dpr, Math.min(5 * dpr, (rollBot - rollTop) / (hi - lo + 2)))
  for (const n of pitched) {
    g.globalAlpha = 0.35 + 0.6 * n.v
    g.fillStyle = LAYER_COLOR[n.layer]
    g.fillRect(x(n.t), y(n.m) - nh / 2, Math.max(2 * dpr, x(n.t + n.d) - x(n.t) - dpr), nh)
  }
  // Davul ve efekt şeridi
  const dTop = rollBot + 4 * dpr
  for (const n of s.notes) {
    if (n.layer === 'fx') {
      g.globalAlpha = 0.28
      g.fillStyle = LAYER_COLOR.fx
      g.fillRect(x(n.t), dTop, Math.max(3 * dpr, x(n.t + n.d) - x(n.t)), drumH)
    } else if (n.layer === 'drums') {
      g.globalAlpha = 0.3 + 0.7 * n.v
      g.fillStyle = n.kind === 'crash' || n.kind === 'swell' ? '#fde68a' : n.kind === 'timp' ? '#f87171' : LAYER_COLOR.drums
      const big = n.kind === 'taiko' || n.kind === 'crash' || n.kind === 'timp'
      g.fillRect(x(n.t), dTop + (big ? 0 : drumH / 2), Math.max(1.5 * dpr, 2 * dpr), big ? drumH : drumH / 2)
    }
  }
  g.globalAlpha = 1
  // Dalga (kuyruk dahil tüm ses)
  if (peaks) {
    const wy = h - waveH / 2 - 2 * dpr
    g.fillStyle = 'rgba(148,163,184,0.55)'
    for (let i = 0; i < peaks.length; i++) {
      const v = peaks[i] * (waveH / 2)
      g.fillRect((i / peaks.length) * w, wy - v, Math.max(1, w / peaks.length), Math.max(1, v * 2))
    }
  }
  // Çalma çizgisi
  if (pos >= 0) {
    const px = (pos / r.seconds) * w
    g.fillStyle = '#ffffff'
    g.fillRect(Math.round(px), 0, Math.max(1, dpr * 1.5), h)
  }
}

// ---------------------------------------------------------------------------

const AI_EXAMPLES = [
  L('Ejderhaya karşı epik boss savaşı, koro ve davullar', 'Epic boss fight against a dragon, choir and drums', '与龙的史诗 Boss 战配乐，合唱与鼓'),
  L('Karlı dağ köyünde sakin ana menü', 'A calm main menu in a snowy mountain village', '雪山村庄里平静的主菜单'),
  L('Kale kuşatması, kahramanca bakırlar', 'A castle siege with heroic brass', '城堡围攻，英勇的铜管'),
  L('Zindanda gizlilik ve gerilim', 'Stealth and tension in a dungeon', '地牢中的潜行与紧张感'),
  L('Oyunun açılış jeneriği, büyüyüp patlayan', 'The opening titles, building to a big hit', '游戏开场片头，逐步推向高潮')
]

function MusicAiDialog(props: { open: boolean; onClose: () => void; base: MusicParams; onResult: (r: { name: string; params: MusicParams }) => void }) {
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
      const r = await window.forge.music.ai({ project: project!, engine, prompt: text, base: useBase ? props.base : undefined })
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
        'Müziği anlatın; Claude rolü, tonu, gamayı, tempoyu, akorları ve katmanları seçer, parça hemen yeniden bestelenir.',
        'Describe the music; Claude picks the role, key, mode, tempo, chords and layers, and the cue is composed again at once.',
        '描述你想要的音乐；Claude 会选好用途、调性、调式、速度、和弦和图层，并立即重新创作这首曲目。'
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
          placeholder={L('Nerede çalıyor, nasıl bir duygu, hangi çalgılar…', 'Where it plays, the mood, which instruments…', '在哪里播放、什么情绪、哪些乐器…')}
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
          {L('Açık olan parçayı temel al (istenen yönde değiştirilir)', 'Start from the open cue (changed as asked)', '基于当前打开的曲目（会按你的要求修改）')}
        </label>
        {busy && (
          <div className="lm-ai-wait">
            <span className="spinner" /> {L('Besteleniyor…', 'Composing…', '正在编曲…')}
          </div>
        )}
        {error && <div className="ai-error">{error}</div>}
        {note && <p className="ai-note">{note}</p>}
      </div>
    </Modal>
  )
}
