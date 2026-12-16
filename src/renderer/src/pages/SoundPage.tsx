// SPDX-License-Identifier: AGPL-3.0-only
// Ses Stüdyosu: projedeki seslerden çok kanallı miks; klipleri yerleştir, kırp, fade, kanal EQ / pan / yankı,
// master limiter; doğrudan bir kanala ses üret; WAV olarak dışa aktar (istenirse hedef yüksekliğe).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AssetSpec, MixClip, MixSession, MixTrack } from '../../../shared/types'
import {
  MAX_TRACKS,
  SOUND_EXTS,
  fmtTime,
  jobSounds,
  newSession,
  newTrack,
  normalizeSession,
  normalizeStudio,
  placeClip,
  sessionLength,
  splitClip,
  toProjectPath,
  type SoundFile
} from '../../../shared/mix'
import { nextAssetIds } from '../../../shared/aiForms'
import { suggestPipeline } from '../../../shared/templates'
import { newId } from '../../../shared/design'
import { enPlural, L } from '../../../shared/i18n'
import { useStore } from '../store'
import { Icon, type IconName } from '../components/icons'
import { Empty, Modal, PageHead, confirmDialog } from '../components/overlay'
import { MixEngine } from '../components/sound/engine'
import { Browser } from '../components/sound/Browser'
import { Knob, Meter } from '../components/sound/Controls'
import { Timeline, type Pending } from '../components/sound/Timeline'
import { LoopMaker } from '../components/sound/LoopMaker'
import { SfxLab } from '../components/sound/SfxLab'
import { AmbienceStudio } from '../components/ambience/AmbienceStudio'
import '../sound.css'

const ZOOMS = [8, 14, 24, 40, 64, 100, 160]
const pref = (k: string, d: number) => {
  try {
    const v = Number(localStorage.getItem(k))
    return Number.isFinite(v) && v > 0 ? v : d
  } catch {
    return d
  }
}
const savePref = (k: string, v: number) => {
  try {
    localStorage.setItem(k, String(v))
  } catch {
    /* depolama kapalı */
  }
}

/** Ses Stüdyosu'nun araçları (boş ekranda başlangıç kartları) */
const SOUND_TOOLS = (): { id: 'mix' | 'loops' | 'sfx' | 'amb'; icon: IconName; title: string; text: string }[] => [
  {
    id: 'mix',
    icon: 'sliders',
    title: L('Miks', 'Mix', '混音'),
    text: L('Sesleri kanallara diz, kırp, EQ ve yankı ver, WAV çıkar', 'Lay sounds on tracks, trim, EQ and reverb, export a WAV', '把声音排到轨道上，修剪、调整 EQ 和混响，导出 WAV')
  },
  {
    id: 'sfx',
    icon: 'spark',
    title: L('Efekt Lab', 'SFX Lab', '音效'),
    text: L('Tek tıkla oyun efekti: para, lazer, patlama, adım', 'One-click game sound effects: coin, laser, explosion, step', '一键生成游戏音效：金币、激光、爆炸、脚步声')
  },
  {
    id: 'loops',
    icon: 'beat',
    title: L('Ritim Makinesi', 'Beat Maker', '节拍'),
    text: L('Davul, bas ve melodiyle dikişsiz döngü', 'A seamless loop with drums, bass and melody', '带鼓、贝斯和旋律的无缝循环')
  },
  {
    id: 'amb',
    icon: 'waves',
    title: L('Ortam Sesi', 'Ambience', '环境音'),
    text: L('Rüzgâr, yağmur, orman, şehir katmanlarıyla sahne', 'A scene from wind, rain, forest and city layers', '用风声、雨声、森林和城市等多层声音构成的场景')
  }
]

export default function SoundPage() {
  const { project, update, toast, settings, jobs, startRun } = useStore()
  const p = project!
  const dir = settings?.projectDir ?? ''
  const engine = useMemo(() => new MixEngine(dir), [dir])
  useEffect(() => () => engine.dispose(), [engine])

  const studio = useMemo(() => normalizeStudio(p.soundStudio), [p.soundStudio])
  const s = studio.sessions.find((x) => x.id === studio.current) ?? studio.sessions[0]

  const [files, setFiles] = useState<SoundFile[] | null>(null)
  const [auditioning, setAuditioning] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [activeTrack, setActiveTrack] = useState<string | null>(null)
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [pps, setPps] = useState(() => (ZOOMS.includes(pref('forge.sound.zoom', 40)) ? pref('forge.sound.zoom', 40) : 40))
  const [playing, setPlaying] = useState(false)
  const [pending, setPending] = useState<Pending[]>([])
  const [genOpen, setGenOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [tab, setTab] = useState<'mix' | 'loops' | 'sfx' | 'amb'>(() => {
    const t = localStorage.getItem('forge.sound.tab')
    return t === 'loops' || t === 'sfx' || t === 'amb' ? t : 'mix'
  })
  const tabRef = useRef(tab)
  tabRef.current = tab
  const playhead = useRef<HTMLDivElement>(null)
  const timeText = useRef<HTMLSpanElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const sRef = useRef(s)
  sRef.current = s

  const refresh = useCallback(() => {
    window.forge.sound.list().then(setFiles, (e: Error) => toast(e.message, 'error'))
  }, [toast])
  useEffect(refresh, [refresh])

  // Ses Audacity gibi bir uygulamada kaydedildi: yeniden çöz, dalga biçimlerini yeniden çiz
  const [wavesVer, setWavesVer] = useState(0)
  useEffect(
    () =>
      window.forge.external.onChanged((c) => {
        for (const f of c.files) engine.forget(f)
        setWavesVer((v) => v + 1)
        refresh()
      }),
    [engine, refresh]
  )

  // ---- oturum güncelleme
  const setStudio = (fn: (st: ReturnType<typeof normalizeStudio>) => ReturnType<typeof normalizeStudio>) => update((pr) => ({ ...pr, soundStudio: fn(normalizeStudio(pr.soundStudio)) }))
  const setSession = (fn: (x: MixSession) => MixSession) =>
    setStudio((st) => {
      const cur = st.sessions.find((x) => x.id === (st.current ?? st.sessions[0]?.id))
      if (!cur) return st
      return { ...st, sessions: st.sessions.map((x) => (x.id === cur.id ? normalizeSession({ ...fn(x), updatedAt: Date.now() }) : x)) }
    })
  const setTrack = (id: string, patch: Partial<MixTrack>) => setSession((x) => ({ ...x, tracks: x.tracks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }))
  const setClip = (c: MixClip) => setSession((x) => ({ ...x, clips: x.clips.map((k) => (k.id === c.id ? c : k)) }))
  const addSession = () => {
    const n = newSession(L(`Miks ${studio.sessions.length + 1}`, `Mix ${studio.sessions.length + 1}`, `混音 ${studio.sessions.length + 1}`))
    setStudio((st) => ({ sessions: [...st.sessions, n], current: n.id }))
    stop()
  }

  // Çalarken değişiklikleri motora ilet
  useEffect(() => {
    if (s) void engine.update(s)
  }, [s, engine])

  // ---- taşıma
  const now = () => engine.time
  const drawHead = useCallback(
    (t: number) => {
      if (playhead.current) playhead.current.style.transform = `translateX(${t * pps}px)`
      if (timeText.current) timeText.current.textContent = fmtTime(t)
    },
    [pps]
  )
  useEffect(() => drawHead(engine.time), [drawHead, engine])
  useEffect(() => {
    if (!playing) return
    let raf = 0
    const tick = () => {
      const cur = sRef.current
      if (cur && engine.ended(cur)) {
        engine.pause()
        engine.seek(0)
        setPlaying(false)
        drawHead(0)
        return
      }
      const t = engine.time
      drawHead(t)
      // Çalma çizgisi görünür kalsın
      const sc = scroller.current
      if (sc) {
        const x = t * pps + 236
        if (x > sc.scrollLeft + sc.clientWidth - 60) sc.scrollLeft = x - 240
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, engine, drawHead, pps])

  const play = async () => {
    if (!s) return
    if (playing) {
      drawHead(engine.pause())
      setPlaying(false)
      return
    }
    if (!s.clips.length) {
      toast(L('Önce bir kanala ses ekleyin', 'Add a sound to a track first', '请先在轨道上添加声音'), 'info')
      return
    }
    void engine.audition(null)
    setAuditioning(null)
    const from = engine.time >= sessionLength(s) ? 0 : engine.time
    const missing = await engine.play(s, from)
    setPlaying(true)
    if (missing.length) toast(L(`${missing.length} ses dosyası bulunamadı`, `${missing.length} sound file(s) not found`, `有 ${missing.length} 个声音文件未找到`), 'error')
  }
  const stop = () => {
    engine.pause()
    engine.seek(0)
    setPlaying(false)
    drawHead(0)
  }
  const seek = (t: number) => {
    engine.seek(t)
    drawHead(t)
  }

  // ---- klip ekleme
  const addSound = async (file: string, trackId?: string, at?: number) => {
    if (!s) return
    const tid = trackId ?? activeTrack ?? s.tracks[0]?.id
    if (!tid) return
    try {
      const buf = await engine.load(file)
      const rel = toProjectPath(dir, file)
      const name =
        files?.find((f) => f.file === file)?.name ??
        rel
          .split('/')
          .pop()!
          .replace(/\.[a-z0-9]+$/i, '')
      const c = placeClip(sRef.current ?? s, tid, rel, name, buf.duration, at ?? engine.time)
      setSession((x) => ({ ...x, clips: [...x.clips, c] }))
      setSelected(c.id)
      setActiveTrack(tid)
    } catch (e) {
      toast(L(`Ses açılamadı: ${(e as Error).message}`, `Could not open the sound: ${(e as Error).message}`, `无法打开声音：${(e as Error).message}`), 'error')
    }
  }
  const importFiles = async (paths: string[], trackId?: string, at?: number) => {
    if (!paths.length) return
    try {
      const added = await window.forge.sound.import(paths)
      refresh()
      toast(L(`${added.length} ses eklendi`, `${added.length} sound(s) added`, `已添加 ${added.length} 个声音`), 'ok')
      if (trackId !== undefined) {
        let t = at ?? 0
        for (const f of added) {
          const buf = await engine.load(f)
          await addSound(f, trackId, t)
          t += buf.duration
        }
      }
    } catch (e) {
      toast((e as Error).message, 'error')
    }
  }

  // ---- seçili klip işlemleri
  const sel = s?.clips.find((c) => c.id === selected)
  const removeClip = (id: string) => {
    setSession((x) => ({ ...x, clips: x.clips.filter((c) => c.id !== id) }))
    setSelected(null)
  }
  const duplicate = (c: MixClip) => {
    const d = { ...c, id: newId('clip'), start: c.start + c.length }
    setSession((x) => ({ ...x, clips: [...x.clips, d] }))
    setSelected(d.id)
  }
  const split = (c: MixClip) => {
    const parts = splitClip(c, engine.time)
    if (!parts) {
      toast(L('Çalma çizgisini klibin içine getirin', 'Put the playhead inside the clip', '请将播放头移到片段内'), 'info')
      return
    }
    setSession((x) => ({ ...x, clips: x.clips.flatMap((k) => (k.id === c.id ? parts : [k])) }))
    setSelected(parts[1].id)
  }

  // Klavye: boşluk çal / durdur, Delete sil, S böl, Ctrl+D çoğalt
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined)
  keys.current = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement
    if (el.closest?.('input, textarea, select, [contenteditable]') || document.querySelector('.ov') || tabRef.current !== 'mix') return
    if (e.code === 'Space') {
      e.preventDefault()
      void play()
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) removeClip(sel.id)
    else if (e.key.toLowerCase() === 's' && !e.ctrlKey && sel) split(sel)
    else if (e.key.toLowerCase() === 'd' && e.ctrlKey && sel) {
      e.preventDefault()
      duplicate(sel)
    }
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => keys.current(e)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])

  // ---- üretim: iş bitince ses kendi kanalına düşer
  useEffect(() => {
    if (!pending.length) return
    for (const g of pending) {
      const j = jobs.find((x) => x.assetId === g.id)
      if (!j) continue
      if (j.status === 'done') {
        const f = jobSounds(j)[0]
        setPending((l) => l.filter((x) => x.id !== g.id))
        refresh()
        if (f) void addSound(f.file, g.trackId, g.at)
      } else if (j.status === 'failed' || j.status === 'canceled') {
        setPending((l) => l.filter((x) => x.id !== g.id))
      }
    }
  }, [jobs]) // eslint-disable-line react-hooks/exhaustive-deps

  const generate = async (o: { kind: 'sfx' | 'music' | 'ambience'; text: string; seconds: number; trackId: string }) => {
    const [id] = nextAssetIds(p.assets, 1)
    const name =
      o.text
        .split(/[.,;\n]/)[0]
        .trim()
        .slice(0, 48) || L('Yeni ses', 'New sound', '新声音')
    const asset: AssetSpec = {
      id,
      name,
      kind: o.kind === 'music' ? 'music' : 'sfx',
      category: L('Ses', 'Audio', '音频'),
      subcategory: o.kind === 'ambience' ? L('Ortam', 'Ambience', '环境音') : '',
      description: `${o.text.trim()}. ${L(`Süre: yaklaşık ${o.seconds} saniye.`, `Length: about ${o.seconds} seconds.`, `时长：约 ${o.seconds} 秒。`)}${o.kind === 'ambience' ? L(' Kesintisiz döngü.', ' Seamless loop.', ' 无缝循环。') : ''}`,
      size: '',
      materials: '',
      variants: '',
      triBudget: 0,
      budgetNote: '',
      priority: 'P1',
      status: '',
      source: L('Ses Stüdyosu', 'Sound Studio', '音频'),
      extra: {},
      ...(o.kind === 'ambience' ? { role: 'ambience' } : {})
    }
    asset.pipelineId = suggestPipeline(asset)
    update((pr) => ({ ...pr, assets: [...pr.assets, asset] }))
    setPending((l) => [...l, { id, trackId: o.trackId, at: engine.time, name }])
    try {
      await startRun(asset.pipelineId, [id])
      toast(L(`Üretiliyor: ${name}. Bitince kanala düşecek.`, `Generating: ${name}. It lands on the track when it's done.`, `正在生成：${name}。完成后会自动添加到轨道上。`), 'info')
    } catch (e) {
      setPending((l) => l.filter((x) => x.id !== id))
      toast((e as Error).message, 'error')
    }
  }

  const exportMix = async (name: string, lufs?: number) => {
    if (!s) return
    const r = await engine.render(s, { lufs })
    const file = await window.forge.sound.saveMix(name, r.wav)
    refresh()
    toast(
      L(
        `Miks kaydedildi: ${file.split(/[\\/]/).pop()} (${fmtTime(r.seconds)}${r.lufs !== undefined ? `, ${r.lufs.toFixed(1)} LUFS` : ''})`,
        `Mix saved: ${file.split(/[\\/]/).pop()} (${fmtTime(r.seconds)}${r.lufs !== undefined ? `, ${r.lufs.toFixed(1)} LUFS` : ''})`,
        `混音已保存：${file.split(/[\\/]/).pop()}（${fmtTime(r.seconds)}${r.lufs !== undefined ? `，${r.lufs.toFixed(1)} LUFS` : ''}）`
      ),
      'ok'
    )
    if (r.missing.length)
      toast(
        L(
          `${r.missing.length} ses dosyası bulunamadı, miksin dışında kaldı`,
          `${r.missing.length} sound file(s) not found and left out of the mix`,
          `有 ${r.missing.length} 个声音文件未找到，已从混音中排除`
        ),
        'error'
      )
  }

  const zoom = (d: number) => {
    const i = Math.min(ZOOMS.length - 1, Math.max(0, ZOOMS.indexOf(pps) + d))
    setPps(ZOOMS[i])
    savePref('forge.sound.zoom', ZOOMS[i])
  }

  const head = (
    <PageHead
      icon={<Icon name="sliders" size={22} />}
      title={L('Ses Stüdyosu', 'Sound Studio', '音频')}
      lead={
        s
          ? `${s.name} · ${fmtTime(sessionLength(s))} · ${L(`${s.tracks.length} kanal`, `${s.tracks.length} ${enPlural(s.tracks.length, 'track')}`, `${s.tracks.length} 条音轨`)} · ${L(`${s.clips.length} klip`, `${s.clips.length} ${enPlural(s.clips.length, 'clip')}`, `${s.clips.length} 个片段`)}`
          : L('Çok kanallı miks', 'Multitrack mixing', '多轨混音')
      }
      info={L(
        'Projede üretilen ve dışarıdan eklenen sesleri kanallara dizin; kırpın, fade verin, kanal başına EQ, pan ve yankı ayarlayın. "Ses üret" yeni sesi doğrudan seçili kanala üretir. Dışa aktarılan miks proje klasöründe audio/mixes altına WAV olarak yazılır.',
        'Lay out the sounds generated in the project or added from your computer on tracks; trim them, fade them, set EQ, pan and reverb per track. "Generate sound" makes a new sound straight onto a track. An exported mix is written as a WAV under audio/mixes in the project folder.',
        '把项目中生成的、或从电脑添加的音频排到轨道上，可修剪、添加淡入淡出，并按轨道设置 EQ、声像和混响。“生成声音”会把新声音直接生成到所选轨道。导出的混音以 WAV 格式写入项目文件夹下的 audio/mixes。'
      )}
    >
      {studio.sessions.length > 0 && (
        <div className="seg sound-tabs">
          {(['mix', 'loops', 'sfx', 'amb'] as const).map((t) => (
            <button
              key={t}
              className={tab === t ? 'on' : ''}
              onClick={() => {
                if (t === tab) return
                if (playing) {
                  engine.pause()
                  setPlaying(false)
                }
                setTab(t)
                try {
                  localStorage.setItem('forge.sound.tab', t)
                } catch {
                  /* depolama kapalı */
                }
              }}
            >
              <Icon name={t === 'mix' ? 'sliders' : t === 'loops' ? 'beat' : t === 'sfx' ? 'spark' : 'waves'} size={13} />{' '}
              {t === 'mix'
                ? L('Miks', 'Mix', '混音')
                : t === 'loops'
                  ? L('Ritim Makinesi', 'Beat Maker', '节拍')
                  : t === 'sfx'
                    ? L('Efekt Lab', 'SFX Lab', '音效')
                    : L('Ortam Sesi', 'Ambience', '环境音')}
            </button>
          ))}
        </div>
      )}
      {studio.sessions.length > 0 && tab === 'mix' && (
        <div className="mix-pick">
          <select
            value={s?.id}
            onChange={(e) => {
              stop()
              setSelected(null)
              setStudio((st) => ({ ...st, current: e.target.value }))
            }}
          >
            {studio.sessions.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          <button className="btn ghost icon-only" title={L('Yeni miks', 'New mix', '新建混音')} onClick={addSession}>
            <Icon name="plus" size={14} />
          </button>
          <button
            className="btn ghost icon-only"
            title={L('Miksi sil', 'Delete the mix', '删除混音')}
            onClick={async () => {
              if (
                !s ||
                !(await confirmDialog({
                  title: L(`"${s.name}" silinsin mi?`, `Delete "${s.name}"?`, `删除“${s.name}”？`),
                  message: L('Ses dosyaları silinmez; yalnızca bu miksin düzeni gider.', 'The sound files stay; only this mix layout goes.', '声音文件会保留，只会删除这个混音的编排。'),
                  danger: true,
                  ok: L('Sil', 'Delete', '删除')
                }))
              )
                return
              stop()
              setStudio((st) => ({ sessions: st.sessions.filter((x) => x.id !== s.id) }))
            }}
          >
            <Icon name="trash" size={14} />
          </button>
        </div>
      )}
    </PageHead>
  )

  if (!s)
    return (
      <div className="page sound">
        {head}
        <Empty
          icon={<Icon name="sliders" size={30} />}
          title={L('Ne yapmak istersin?', 'What would you like to do?', '你想做什么？')}
          text={L(
            'Dört araç da yaptığını tek tıkla bir miksin kanalına ekler; ilk açtığında müzik, ortam, efekt ve ses için dört kanallı boş bir miks hazırlanır.',
            'All four tools add what you make to a mix track in one click; the first time, a blank mix with four tracks for music, ambience, effects and voice is set up.',
            '四种工具都能一键把做好的声音加到混音轨道上；首次打开时会创建一个空白混音，已含音乐、环境音、特效和人声四条轨道。'
          )}
        >
          <div className="snd-start">
            {SOUND_TOOLS().map((t) => (
              <button
                key={t.id}
                className="snd-start-card"
                onClick={() => {
                  addSession()
                  setTab(t.id)
                  try {
                    localStorage.setItem('forge.sound.tab', t.id)
                  } catch {
                    /* depolama kapalı */
                  }
                }}
              >
                <Icon name={t.icon} size={18} />
                <b>{t.title}</b>
                <span>{t.text}</span>
              </button>
            ))}
          </div>
        </Empty>
      </div>
    )

  const len = sessionLength(s)
  const canGen = !!(settings?.hasKeys.elevenlabs || settings?.hasKeys.comfy)

  if (tab === 'sfx')
    return (
      <div className="page sound loops-tab">
        {head}
        <SfxLab
          tracks={s.tracks}
          defaultTrack={activeTrack ?? s.tracks.find((t) => /efekt|sfx|effect/i.test(t.name))?.id ?? s.tracks[0]?.id}
          onRendered={async (file, trackId) => {
            refresh()
            await addSound(file, trackId, engine.time)
          }}
        />
      </div>
    )

  if (tab === 'amb')
    return (
      <div className="page sound loops-tab">
        {head}
        <AmbienceStudio
          tracks={s.tracks}
          defaultTrack={s.tracks.find((t) => /ortam|ambien|atmos/i.test(t.name))?.id ?? activeTrack ?? s.tracks[0]?.id}
          onRendered={async (file, trackId) => {
            refresh()
            await addSound(file, trackId, engine.time)
          }}
        />
      </div>
    )

  if (tab === 'loops')
    return (
      <div className="page sound loops-tab">
        {head}
        <LoopMaker
          tracks={s.tracks}
          defaultTrack={activeTrack ?? s.tracks[0]?.id}
          bpm={s.bpm}
          onRendered={async (file, trackId) => {
            refresh()
            await addSound(file, trackId, engine.time)
          }}
        />
      </div>
    )

  return (
    <div className="page sound">
      {head}
      <div className="transport">
        <div className="tp-main">
          <button className={`tp-play ${playing ? 'on' : ''}`} onClick={() => void play()} title={L('Çal / duraklat (Boşluk)', 'Play / pause (Space)', '播放 / 暂停（空格）')}>
            <Icon name={playing ? 'pause' : 'play'} size={16} />
          </button>
          <button className="tp-btn" onClick={stop} title={L('Başa dön', 'Back to start', '回到开头')}>
            <span className="tp-stop" />
          </button>
          <div className="tp-time">
            <span ref={timeText}>{fmtTime(now())}</span>
            <small>/ {fmtTime(len)}</small>
          </div>
        </div>
        <div className="tp-group">
          <label className="tp-bpm" title={L('Tempo (ızgara)', 'Tempo (grid)', '速度（网格）')}>
            <input type="number" min={30} max={300} value={s.bpm} onChange={(e) => setSession((x) => ({ ...x, bpm: Number(e.target.value) || 120 }))} />
            BPM
          </label>
          <button className={`tp-btn ${s.snap ? 'on' : ''}`} title={L('Izgaraya yapıştır', 'Snap to grid', '与网格对齐')} onClick={() => setSession((x) => ({ ...x, snap: !x.snap }))}>
            <Icon name="grid" size={14} />
          </button>
          <span className="tp-zoom">
            <button className="tp-btn" onClick={() => zoom(-1)} title={L('Uzaklaş', 'Zoom out', '缩小')}>
              −
            </button>
            <button className="tp-btn" onClick={() => zoom(1)} title={L('Yakınlaş', 'Zoom in', '放大')}>
              +
            </button>
          </span>
        </div>
        <span className="grow" />
        <div className="tp-master">
          <span className="tp-label">{L('Master', 'Master', '主输出')}</span>
          <Knob
            label={L('Ses', 'Level', '音量')}
            value={s.master.volume}
            min={-30}
            max={6}
            def={0}
            step={0.5}
            fmt={(v) => `${v.toFixed(1)} dB`}
            onChange={(v) => setSession((x) => ({ ...x, master: { ...x.master, volume: v } }))}
          />
          <Knob
            label={L('Oda', 'Room', '空间')}
            value={s.master.reverbSeconds}
            min={0.3}
            max={8}
            def={2.2}
            step={0.1}
            fmt={(v) => `${v.toFixed(1)} s`}
            onChange={(v) => setSession((x) => ({ ...x, master: { ...x.master, reverbSeconds: v } }))}
          />
          <button
            className={`tp-btn lim ${s.master.limiter ? 'on' : ''}`}
            title={L('Limiter: tepeler -2 dB’de tutulur', 'Limiter: peaks held at -2 dB', '限制器：峰值保持在 -2 dB')}
            onClick={() => setSession((x) => ({ ...x, master: { ...x.master, limiter: !x.master.limiter } }))}
          >
            LIM
          </button>
          <Meter read={() => engine.meter()} />
        </div>
        <button className="btn primary" disabled={!s.clips.length} onClick={() => setExportOpen(true)}>
          <Icon name="download" size={14} /> {L('Dışa aktar', 'Export', '导出')}
        </button>
      </div>

      <div className="studio">
        <Browser
          files={files}
          playing={auditioning}
          audition={(f) => {
            setAuditioning(f)
            if (f && playing) {
              engine.pause()
              setPlaying(false)
            }
            engine.audition(f).catch((e: Error) => {
              setAuditioning(null)
              toast(e.message, 'error')
            })
          }}
          add={(f) => void addSound(f.file)}
          onImport={async () => {
            const picked = await window.forge.pickFiles([{ name: L('Ses', 'Audio', '音频'), extensions: SOUND_EXTS.map((x) => x.slice(1)) }], true)
            await importFiles(picked)
          }}
          onGenerate={() => setGenOpen(true)}
          onRefresh={refresh}
        />
        <div className="tl-wrap">
          <div className="tl-scroll" ref={scroller}>
            <Timeline
              key={wavesVer}
              s={s}
              engine={engine}
              pxPerSec={pps}
              selected={selected}
              pending={pending}
              open={open}
              toggleOpen={(id) =>
                setOpen((o) => {
                  const n = new Set(o)
                  if (n.has(id)) n.delete(id)
                  else n.add(id)
                  return n
                })
              }
              select={(id) => {
                setSelected(id)
                const c = s.clips.find((x) => x.id === id)
                if (c) setActiveTrack(c.trackId)
              }}
              setTrack={setTrack}
              removeTrack={async (id) => {
                const n = s.clips.filter((c) => c.trackId === id).length
                if (
                  n &&
                  !(await confirmDialog({
                    title: L('Kanal silinsin mi?', 'Delete the track?', '删除音轨？'),
                    message: L(`Üzerindeki ${n} klip de gider.`, `Its ${n} clip(s) go too.`, `其上的 ${n} 个片段也会一起删除。`),
                    danger: true,
                    ok: L('Sil', 'Delete', '删除')
                  }))
                )
                  return
                setSession((x) => ({ ...x, tracks: x.tracks.filter((t) => t.id !== id), clips: x.clips.filter((c) => c.trackId !== id) }))
              }}
              setClip={setClip}
              seek={seek}
              playheadRef={playhead}
              onDropSound={(trackId, at, file) => void addSound(file, trackId, at)}
              onDropFiles={(trackId, at, list) => void importFiles(list.map((f) => window.forge.pathForFile(f)).filter(Boolean), trackId, at)}
            />
            <button className="add-track" disabled={s.tracks.length >= MAX_TRACKS} onClick={() => setSession((x) => ({ ...x, tracks: [...x.tracks, newTrack(x.tracks.length)] }))}>
              <Icon name="plus" size={13} /> {L('Kanal', 'Track', '音轨')}
            </button>
          </div>
          {sel ? (
            <div className="mx-ins">
              <span className="mx-ins-name" title={sel.file}>
                {sel.name}
              </span>
              <span className="mx-ins-meta">
                {fmtTime(sel.start)} → {fmtTime(sel.start + sel.length)}
              </span>
              <Knob
                label={L('Kazanç', 'Gain', '增益')}
                value={sel.gain}
                min={-24}
                max={12}
                def={0}
                step={0.5}
                size={30}
                fmt={(v) => `${v.toFixed(1)} dB`}
                onChange={(v) => setClip({ ...sel, gain: v })}
              />
              <label className="mx-ins-num">
                {L('Giriş', 'In', '淡入')}
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={Number(sel.fadeIn.toFixed(2))}
                  onChange={(e) => setClip({ ...sel, fadeIn: Math.min(sel.length / 2, Math.max(0, Number(e.target.value) || 0)) })}
                />
                s
              </label>
              <label className="mx-ins-num">
                {L('Çıkış', 'Out', '淡出')}
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={Number(sel.fadeOut.toFixed(2))}
                  onChange={(e) => setClip({ ...sel, fadeOut: Math.min(sel.length / 2, Math.max(0, Number(e.target.value) || 0)) })}
                />
                s
              </label>
              <span className="grow" />
              <button className="tool" onClick={() => split(sel)} title={L('Çalma çizgisinden böl (S)', 'Split at the playhead (S)', '在播放头处分割（S）')}>
                <Icon name="edit" size={13} /> {L('Böl', 'Split', '分割')}
              </button>
              <button className="tool" onClick={() => duplicate(sel)} title="Ctrl+D">
                <Icon name="plus" size={13} /> {L('Çoğalt', 'Duplicate', '复制')}
              </button>
              <button className="tool danger" onClick={() => removeClip(sel.id)} title={L('Delete', 'Delete', '删除')}>
                <Icon name="trash" size={13} /> {L('Sil', 'Delete', '删除')}
              </button>
            </div>
          ) : (
            <div className="mx-ins hint">
              {L(
                'Sesleri soldan kanallara sürükleyin · klibin kenarından kırpın, üst köşesinden fade verin · Boşluk: çal · S: böl · Ctrl+D: çoğalt',
                'Drag sounds from the left onto tracks · trim from a clip edge, fade from its top corner · Space: play · S: split · Ctrl+D: duplicate',
                '从左侧把声音拖到轨道上 · 拖动片段边缘可修剪，从顶部角拖动可调整淡入淡出 · 空格：播放 · S：分割 · Ctrl+D：复制'
              )}
            </div>
          )}
        </div>
      </div>

      <GenerateDialog open={genOpen} onClose={() => setGenOpen(false)} tracks={s.tracks} defaultTrack={activeTrack ?? s.tracks[0]?.id} canGen={canGen} onSubmit={generate} />
      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} name={s.name} seconds={len} onExport={exportMix} />
    </div>
  )
}

// ---------------------------------------------------------------------------

const GEN_EXAMPLES: Record<'sfx' | 'music' | 'ambience', string[]> = {
  sfx: [
    L('Ağır ahşap kapı gıcırdayarak açılır', 'A heavy wooden door creaks open', '沉重的木门吱呀打开'),
    L('Kılıç kınından çekilir, metalik çınlama', 'A sword is drawn, metallic ring', '长剑出鞘，发出金属鸣响'),
    L('Sihirli iksir köpürür ve parlar', 'A magic potion bubbles and glows', '魔法药水冒着气泡并发出微光')
  ],
  music: [
    L('Gerilimli keşif müziği, düşük yaylılar, yavaş tempo', 'Tense exploration music, low strings, slow tempo', '紧张的探索音乐，低音弦乐，节奏缓慢'),
    L('Neşeli köy teması, flüt ve gitar', 'Cheerful village theme, flute and guitar', '欢快的村庄主题，笛子与吉他'),
    L('Epik boss savaşı, davullar ve koro', 'Epic boss battle, drums and choir', '史诗级 Boss 战配乐，鼓与合唱')
  ],
  ambience: [
    L('Gece çölü: rüzgâr, uzak çakal sesleri', 'Desert night: wind, distant jackals', '沙漠之夜：风声与远处的胡狼嚎叫'),
    L('Yağmurlu orman, damlalar ve kuşlar', 'Rainy forest, drips and birds', '雨中的森林，水滴声与鸟鸣'),
    L('Kalabalık ortaçağ pazarı', 'Busy medieval market', '热闹的中世纪集市')
  ]
}

function GenerateDialog(props: {
  open: boolean
  onClose: () => void
  tracks: MixTrack[]
  defaultTrack?: string
  canGen: boolean
  onSubmit: (o: { kind: 'sfx' | 'music' | 'ambience'; text: string; seconds: number; trackId: string }) => Promise<void>
}) {
  const [kind, setKind] = useState<'sfx' | 'music' | 'ambience'>('sfx')
  const [text, setText] = useState('')
  const [seconds, setSeconds] = useState(4)
  const [trackId, setTrackId] = useState(props.defaultTrack ?? '')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (props.open) setTrackId(props.defaultTrack ?? props.tracks[0]?.id ?? '')
  }, [props.open]) // eslint-disable-line react-hooks/exhaustive-deps
  const pickKind = (k: typeof kind) => {
    setKind(k)
    setSeconds(k === 'sfx' ? 4 : k === 'music' ? 60 : 30)
  }
  const submit = async () => {
    if (!text.trim()) return
    setBusy(true)
    try {
      await props.onSubmit({ kind, text, seconds, trackId })
      setText('')
      props.onClose()
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={L('Ses üret', 'Generate sound', '生成声音')}
      sub={L(
        'Asset Listesi’ne bir ses satırı eklenir ve üretim hattı başlar; bitince ses seçtiğiniz kanala, çalma çizgisinin olduğu yere düşer.',
        'A sound row is added to the Asset List and its pipeline starts; when it is done, the sound lands on the track you pick, at the playhead.',
        '会在资产列表中新增一行声音并启动对应管线；生成完成后，声音会添加到所选轨道的播放头位置。'
      )}
      icon={<Icon name="wand" size={18} />}
      size="md"
      footer={
        <>
          <span className="grow" />
          <button className="btn ghost" onClick={props.onClose}>
            {L('Vazgeç', 'Cancel', '取消')}
          </button>
          <button className="btn primary" disabled={!text.trim() || busy || !trackId} onClick={() => void submit()}>
            <Icon name="wand" size={14} /> {L('Üret', 'Generate', '生成')}
          </button>
        </>
      }
    >
      <div className="gen">
        <div className="seg">
          {(['sfx', 'music', 'ambience'] as const).map((k) => (
            <button key={k} className={kind === k ? 'on' : ''} onClick={() => pickKind(k)}>
              {k === 'sfx' ? L('Efekt', 'Effect', '音效') : k === 'music' ? L('Müzik', 'Music', '音乐') : L('Ortam', 'Ambience', '环境音')}
            </button>
          ))}
        </div>
        <textarea className="input" rows={3} autoFocus value={text} placeholder={L('Ne duyulsun?', 'What should it sound like?', '想让它听起来像什么？')} onChange={(e) => setText(e.target.value)} />
        <div className="chip-row">
          {GEN_EXAMPLES[kind].map((x) => (
            <button key={x} type="button" className="chip soft ai-example" onClick={() => setText(x)}>
              {x}
            </button>
          ))}
        </div>
        <div className="gen-row">
          <label>
            {L('Süre (sn)', 'Length (s)', '时长（秒）')}
            <input className="input" type="number" min={1} max={300} value={seconds} onChange={(e) => setSeconds(Math.max(1, Math.min(300, Number(e.target.value) || 1)))} />
          </label>
          <label>
            {L('Kanal', 'Track', '音轨')}
            <select className="input" value={trackId} onChange={(e) => setTrackId(e.target.value)}>
              {props.tracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!props.canGen && (
          <p className="gen-warn">
            <Icon name="alert" size={13} />{' '}
            {L(
              'Ses üretmek için Ayarlar’da ElevenLabs anahtarı ya da bir ComfyUI sunucusu gerekir.',
              'Generating sound needs an ElevenLabs key or a ComfyUI server in Settings.',
              '生成声音需要在设置中配置 ElevenLabs 密钥或 ComfyUI 服务器。'
            )}
          </p>
        )}
      </div>
    </Modal>
  )
}

const LOUDNESS = [
  { v: '', label: L('Olduğu gibi', 'As is', '保持原样') },
  { v: '-14', label: L('-14 LUFS · yayın platformları', '-14 LUFS · streaming', '-14 LUFS · 流媒体') },
  { v: '-16', label: L('-16 LUFS · efekt', '-16 LUFS · effects', '-16 LUFS · 音效') },
  { v: '-18', label: L('-18 LUFS · oyun müziği', '-18 LUFS · game music', '-18 LUFS · 游戏音乐') },
  { v: '-23', label: L('-23 LUFS · ortam / TV', '-23 LUFS · ambience / TV', '-23 LUFS · 环境音/电视') }
]

function ExportDialog(props: { open: boolean; onClose: () => void; name: string; seconds: number; onExport: (name: string, lufs?: number) => Promise<void> }) {
  const [name, setName] = useState(props.name)
  const [lufs, setLufs] = useState('-18')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (props.open) setName(props.name)
  }, [props.open, props.name])
  return (
    <Modal
      open={props.open}
      onClose={() => !busy && props.onClose()}
      title={L('Miksi dışa aktar', 'Export the mix', '导出混音')}
      sub={L(
        `${fmtTime(props.seconds)} · 48 kHz stereo WAV · proje klasöründe audio/mixes`,
        `${fmtTime(props.seconds)} · 48 kHz stereo WAV · audio/mixes in the project folder`,
        `${fmtTime(props.seconds)} · 48 kHz 立体声 WAV · 项目文件夹中的 audio/mixes`
      )}
      icon={<Icon name="download" size={18} />}
      size="sm"
      footer={
        <>
          <span className="grow" />
          <button className="btn ghost" disabled={busy} onClick={props.onClose}>
            {L('Vazgeç', 'Cancel', '取消')}
          </button>
          <button
            className="btn primary"
            disabled={busy || !name.trim()}
            onClick={async () => {
              setBusy(true)
              try {
                await props.onExport(name.trim(), lufs ? Number(lufs) : undefined)
                props.onClose()
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? <span className="spinner" /> : <Icon name="download" size={14} />} {L('WAV yaz', 'Write WAV', '保存 WAV')}
          </button>
        </>
      }
    >
      <div className="gen">
        <label className="gen-field">
          {L('Dosya adı', 'File name', '文件名')}
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="gen-field">
          {L('Yükseklik (loudness)', 'Loudness', '响度')}
          <select className="input" value={lufs} onChange={(e) => setLufs(e.target.value)}>
            {LOUDNESS.map((x) => (
              <option key={x.v} value={x.v}>
                {x.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </Modal>
  )
}
