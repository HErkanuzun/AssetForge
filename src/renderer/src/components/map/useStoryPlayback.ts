// SPDX-License-Identifier: AGPL-3.0-only
// Hikâyeyi haritada oynatma: işaretçi başlangıçtan hikâye yolunu (denetimin bulduğu ayaklar) sırayla yürür, her
// durakta bölümün kartını gösterir; kırılma noktasında açtığı aşamaya geçer (erişim katmanı yeni alanları açar).
import { useCallback, useEffect, useRef, useState } from 'react'
import type { MapPoi, MapPoint, WorldMap } from '../../../../shared/types'
import { POI_KINDS, stageIndex } from '../../../../shared/worldMap'
import { npcName, type StorySource } from '../../../../shared/mapStory'
import type { StoryLeg } from '../../../../shared/mapRaster'
import { L } from '../../../../shared/i18n'

export interface PlayCaption {
  poi: MapPoi
  kicker: string
  title: string
  text: string
  npcs: string[]
  quest: string
  /** Kırılma noktası: açılan aşamanın adı */
  breaking: string
  stageName: string
  step: number
  total: number
}

export interface Playback {
  playing: boolean
  paused: boolean
  marker: MapPoint | null
  /** Yürünmüş yollar (her ayak ayrı; ok false = yol bulunamadı) */
  trail: { points: MapPoint[]; ok: boolean }[]
  caption: PlayCaption | null
  start: () => void
  stop: () => void
  toggle: () => void
  next: () => void
}

const HOLD_MS = 3400
const BREAK_MS = 4600

export function useStoryPlayback(o: {
  map: WorldMap
  legs: StoryLeg[]
  src: StorySource
  onStage: (i: number) => void
  onFollow: (p: MapPoint) => void
  /** Bölüm sırası (StoryChapter.id → 1'den başlayan sıra) */
  chapterNo: (id: string) => number
}): Playback {
  const [playing, setPlaying] = useState(false)
  const [paused, setPaused] = useState(false)
  const [marker, setMarker] = useState<MapPoint | null>(null)
  const [trail, setTrail] = useState<{ points: MapPoint[]; ok: boolean }[]>([])
  const [caption, setCaption] = useState<PlayCaption | null>(null)
  const st = useRef({ leg: 0, t: 0, holdUntil: 0, last: 0, done: [] as { points: MapPoint[]; ok: boolean }[] })
  const opts = useRef(o)
  opts.current = o

  const captionFor = useCallback((poi: MapPoi, step: number, total: number): PlayCaption => {
    const { map, src } = opts.current
    const ch = poi.chapter ? src.chapters.find((c) => c.id === poi.chapter) : undefined
    const unlock = poi.kind === 'breaking' && poi.unlocks ? (map.stages[stageIndex(map, poi.unlocks)]?.name ?? '') : ''
    const npcs = map.pois
      .filter((p) => p.kind === 'npc' && p.id !== poi.id && Math.hypot(p.x - poi.x, p.y - poi.y) < 0.06)
      .map((p) => p.name || npcName(src, p.npc))
      .filter(Boolean)
    const quest = poi.quest ? (src.quests.find((q) => q.id === poi.quest)?.title ?? '') : ''
    const no = ch ? opts.current.chapterNo(ch.id) : 0
    return {
      poi,
      kicker: ch ? `${L('Bölüm', 'Chapter', '章节')} ${no}${poi.name && poi.name !== ch.title ? ` · ${ch.title}` : ''}` : POI_KINDS[poi.kind].label,
      title: poi.name || ch?.title || POI_KINDS[poi.kind].label,
      text: (ch?.summary || poi.note || '').slice(0, 260),
      npcs,
      quest,
      breaking: unlock,
      stageName: poi.kind === 'spawn' ? (map.stages[0]?.name ?? '') : (map.stages[stageIndex(map, poi.stage)]?.name ?? ''),
      step,
      total
    }
  }, [])

  const poiById = (id: string) => opts.current.map.pois.find((p) => p.id === id)

  const arrive = useCallback(
    (poiId: string, step: number) => {
      const { legs } = opts.current
      const poi = poiById(poiId)
      if (!poi) return
      const c = captionFor(poi, step, legs.length + 1)
      setCaption(c)
      setMarker({ x: poi.x, y: poi.y })
      opts.current.onFollow(poi)
      if (poi.kind === 'breaking' && poi.unlocks) opts.current.onStage(stageIndex(opts.current.map, poi.unlocks))
      st.current.holdUntil = performance.now() + (c.breaking ? BREAK_MS : HOLD_MS)
    },
    [captionFor]
  )

  const stop = useCallback(() => {
    setPlaying(false)
    setPaused(false)
    setCaption(null)
    setMarker(null)
    setTrail([])
  }, [])

  const start = useCallback(() => {
    const { legs } = opts.current
    if (!legs.length) return
    st.current = { leg: 0, t: 0, holdUntil: 0, last: performance.now(), done: [] }
    setTrail([])
    setPaused(false)
    setPlaying(true)
    opts.current.onStage(0)
    arrive(legs[0].from, 1)
  }, [arrive])

  const next = useCallback(() => {
    st.current.holdUntil = 0
  }, [])

  useEffect(() => {
    if (!playing || paused) return
    let raf = 0
    st.current.last = performance.now()
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const s = st.current
      const dt = now - s.last
      s.last = now
      if (now < s.holdUntil) return
      const { legs, map } = opts.current
      const leg = legs[s.leg]
      if (!leg) {
        // son durağın kartı kapanınca biter
        cancelAnimationFrame(raf)
        setPlaying(false)
        setCaption(null)
        return
      }
      if (s.t === 0) setCaption(null)
      // ayak süresi uzunluğa göre 1,4–6 sn
      const dur = Math.min(6000, Math.max(1400, (leg.lengthM / map.sizeM) * 9000))
      s.t = Math.min(1, s.t + dt / dur)
      const pts = leg.points.length >= 2 ? leg.points : [poiById(leg.from) ?? { x: 0, y: 0 }, poiById(leg.to) ?? { x: 0, y: 0 }]
      // eşit adımlı konum (çizgi boyunca)
      const seg: number[] = [0]
      for (let i = 1; i < pts.length; i++) seg.push(seg[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y))
      const total = seg[seg.length - 1] || 1
      const want = s.t * total
      let k = 1
      while (k < pts.length - 1 && seg[k] < want) k++
      const f = (want - seg[k - 1]) / Math.max(1e-9, seg[k] - seg[k - 1])
      const p = { x: pts[k - 1].x + (pts[k].x - pts[k - 1].x) * f, y: pts[k - 1].y + (pts[k].y - pts[k - 1].y) * f }
      setMarker(p)
      setTrail([...s.done, { points: [...pts.slice(0, k), p], ok: leg.ok }])
      opts.current.onFollow(p)
      if (s.t >= 1) {
        s.done = [...s.done, { points: pts, ok: leg.ok }]
        s.leg++
        s.t = 0
        arrive(leg.to, s.leg + 1)
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, paused, arrive])

  return { playing, paused, marker, trail, caption, start, stop, toggle: () => setPaused((v) => !v), next }
}
