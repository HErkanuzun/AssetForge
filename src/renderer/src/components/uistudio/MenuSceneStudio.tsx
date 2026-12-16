// SPDX-License-Identifier: AGPL-3.0-only
// Arayüz Stüdyosu → Sahneli menü: Oyun Tasarımı'ndaki menü ekranları temanın düğmeleriyle bir 3B sahnenin önünde;
// her ekranın kamera çekimi var, düğmeye basınca kamera bir sonraki ekranın çekimine uçar / kayar / döner / kararır.
// Serbest kamerayla açı ayarlanıp çekime kaydedilir; Unreal'a çekimler sinema kamerası olarak gider ve menü düğmeleri
// görüşü o kameraya karıştırır.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as RKeyboardEvent } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { MenuScene, MenuShot, SceneSet, UiEvent, UiTheme } from '../../../../shared/types'
import {
  CENTER_SLOTS,
  MENU_SIDES,
  SCENE_SETS,
  SHOT_IDLES,
  SHOT_MOVES,
  autoShots,
  camOf,
  fitSize,
  frameOf,
  idleCam,
  mapFrame,
  menuModels,
  menuScreens,
  newMenuScene,
  normalizeMenuScene,
  sampleMenuScreens,
  shotLerp,
  shotRole,
  syncShots,
  type CamState,
  type MenuSceneUeResult,
  type SceneFrame,
  type ShotRole
} from '../../../../shared/menuScene'
import { normalizeMap } from '../../../../shared/worldMap'
import { umgPlan } from '../../../../shared/umg'
import { L } from '../../../../shared/i18n'
import { forgeUrl, useStore } from '../../store'
import { loadModel } from '../ModelViewer'
import { makeRenderer, NoWebGL } from '../webgl'
import { AsyncButton, Select, Toggle } from '../ui'
import { Icon } from '../icons'
import { confirmDialog } from '../overlay'
import { UiBtn, skinVars, type Skin } from './Preview'
import { buildSet, fogFor, type MapInput, type SetHandle } from './sceneSets'

const ROLE_GLYPH: Record<ShotRole, string> = {
  title: '✦',
  main: '☰',
  settings: '⚙',
  character: '☺',
  inventory: '▣',
  map: '⌖',
  loading: '◌',
  credits: '♪',
  pause: '❚❚',
  other: '◇'
}

const SET_ORDER: SceneSet[] = ['hangar', 'campfire', 'hall', 'orbit', 'map']
const TIMES: { value: MenuScene['time']; label: string }[] = [
  { value: 'day', label: L('Gündüz', 'Day', '白天') },
  { value: 'sunset', label: L('Gün batımı', 'Sunset', '日落') },
  { value: 'night', label: L('Gece', 'Night', '夜晚') }
]

/** Yansıma ortamının gücü: kapalı ve gece setlerde az */
const ENV: Record<SceneSet, number> = { hangar: 0.55, hall: 0.3, campfire: 0.12, orbit: 0.04, map: 0.12 }

/** Yatay görüş açısından three.js'in dikey açısı */
const vfov = (h: number, aspect: number) => (2 * Math.atan(Math.tan((h * Math.PI) / 360) / Math.max(0.1, aspect)) * 180) / Math.PI

export function MenuSceneStudio(props: { theme: UiTheme; skin: Skin; play: (e: UiEvent, pitch?: number) => void; title: string }) {
  const { project, update, toast, jobs } = useStore()
  const p = project!
  const screens = useMemo(() => p.design?.screens ?? [], [p.design?.screens])
  const menus = useMemo(() => menuScreens(screens), [screens])
  const scene = useMemo(() => normalizeMenuScene(p.menuScene), [p.menuScene])
  const plan = useMemo(() => umgPlan(p), [p])
  const idOfAsset = useCallback((a: string) => plan.screens.find((s) => s.asset === a)?.id, [plan])
  const maps = p.maps ?? []
  const models = useMemo(() => menuModels(jobs, p.assets), [jobs, p.assets])
  const { theme: t, skin, play } = props

  const save = useCallback(
    (fn: (s: MenuScene) => MenuScene) =>
      update((pp) => {
        const cur = normalizeMenuScene(pp.menuScene) ?? newMenuScene(menuScreens(pp.design?.screens))
        return { ...pp, menuScene: { ...fn(cur), updatedAt: Date.now() } }
      }),
    [update]
  )

  // ---- harita sahnesi: yükseklik verisi
  const mapRef = scene?.set === 'map' ? (maps.find((m) => m.id === scene.mapId) ?? maps[0]) : undefined
  const mapKey = mapRef ? `${mapRef.id}:${mapRef.updatedAt ?? 0}` : ''
  const [mapData, setMapData] = useState<MapInput | null>(null)
  useEffect(() => {
    if (!mapRef) {
      setMapData(null)
      return
    }
    let dead = false
    void window.forge.map.load(mapRef.id).then((r) => {
      if (dead) return
      const res = r.res || 257
      const h = new Float32Array(res * res)
      if (r.height) for (let i = 0; i < h.length; i++) h[i] = r.height[i] / 65535
      setMapData({ map: normalizeMap(mapRef) ?? mapRef, res, h })
    })
    return () => {
      dead = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapKey])
  const frame: SceneFrame = useMemo(() => {
    if (scene?.set === 'map' && mapData) {
      const { res, h } = mapData
      return mapFrame(mapData.map, (x, y) => h[Math.round(y * (res - 1)) * res + Math.round(x * (res - 1))])
    }
    return frameOf(scene?.set ?? 'hangar')
  }, [scene?.set, mapData])

  // harita yüklenince (ya da set değişince) çekimler o sahneye göre yeniden önerilir; kullanıcının seçtiği hareketler kalır
  const refit = useRef(false)
  const refitShots = useCallback(
    (fr: SceneFrame) =>
      save((s) => ({
        ...s,
        shots: autoShots(menus, fr).map((a) => {
          const old = s.shots.find((x) => x.screen === a.screen)
          return old ? { ...a, side: old.side, move: old.move, ms: old.ms, idle: old.idle } : a
        })
      })),
    [save, menus]
  )
  useEffect(() => {
    if (refit.current && (scene?.set !== 'map' || mapData)) {
      refit.current = false
      refitShots(frame)
    }
  }, [frame, mapData, scene?.set, refitShots])

  // ekranlar değişince çekimler eşitlenir
  useEffect(() => {
    if (!scene) return
    const next = syncShots(scene, screens, frame)
    if (next !== scene) save(() => next)
  }, [scene, screens, frame, save])

  // ---- gezinme
  const first = useMemo(() => idOfAsset(plan.hud.menu ?? '') ?? menus[0]?.id ?? '', [idOfAsset, plan.hud.menu, menus])
  const [cur, setCur] = useState('')
  const curId = menus.some((m) => m.id === cur) ? cur : first
  const [focus, setFocus] = useState(0)
  const [free, setFree] = useState(false)
  const [notice, setNotice] = useState('')
  const [touring, setTouring] = useState(false)
  const shot = scene?.shots.find((s) => s.screen === curId)
  const sp = plan.screens.find((s) => s.id === curId)
  const buttons = sp?.widgets.filter((w) => w.type === 'button') ?? []

  // ---- 3B
  const host = useRef<HTMLDivElement>(null)
  const fadeEl = useRef<HTMLDivElement>(null)
  const [noGl, setNoGl] = useState(false)
  const three = useRef<{
    renderer: THREE.WebGLRenderer
    scene: THREE.Scene
    camera: THREE.PerspectiveCamera
    controls: OrbitControls
    set: SetHandle | null
  } | null>(null)
  const trans = useRef<{ from: CamState; to: MenuShot; start: number } | null>(null)
  const last = useRef<CamState | null>(null)
  const idleT0 = useRef(0)
  const shotRef = useRef<MenuShot | undefined>(shot)
  shotRef.current = shot
  const freeRef = useRef(free)
  freeRef.current = free

  const hasScene = scene !== undefined
  useEffect(() => {
    const el = host.current
    if (!el) return
    const renderer = makeRenderer({ antialias: true })
    if (!renderer) {
      setNoGl(true)
      return
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    el.prepend(renderer.domElement)
    const sc = new THREE.Scene()
    sc.background = new THREE.Color(0x05060a)
    // metal ve cam yüzeyler için yansıma ortamı (dosyasız, three'nin oda ortamı)
    const pmrem = new THREE.PMREMGenerator(renderer)
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
    sc.environment = env
    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 1000)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.enabled = false
    three.current = { renderer, scene: sc, camera, controls, set: null }
    const resize = () => {
      const w = el.clientWidth
      const h = el.clientHeight
      renderer.setSize(w, h, false)
      camera.aspect = w / Math.max(1, h)
    }
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    resize()
    let raf = 0
    const t0 = performance.now()
    const loop = () => {
      raf = requestAnimationFrame(loop)
      if (document.hidden) return
      const x = three.current!
      const sec = (performance.now() - t0) / 1000
      x.set?.tick(sec)
      if (freeRef.current) {
        controls.update()
        renderer.domElement.style.filter = ''
        if (fadeEl.current) fadeEl.current.style.opacity = '0'
      } else {
        const tr = trans.current
        let cam: CamState | null = null
        if (tr) {
          const k = (performance.now() - tr.start) / Math.max(1, tr.to.ms)
          cam = shotLerp(tr.from, tr.to, k)
          if (k >= 1) {
            trans.current = null
            idleT0.current = sec
          }
        } else if (shotRef.current) cam = idleCam(shotRef.current, sec - idleT0.current)
        if (cam) {
          last.current = cam
          camera.position.set(...cam.pos)
          camera.lookAt(...cam.look)
          camera.fov = vfov(cam.fov, camera.aspect)
          camera.updateProjectionMatrix()
          const blur = cam.blur * 4 + cam.whip * 12
          renderer.domElement.style.filter = blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : ''
          if (fadeEl.current) fadeEl.current.style.opacity = cam.fade.toFixed(3)
        }
      }
      renderer.render(sc, camera)
    }
    loop()
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      controls.dispose()
      env.dispose()
      three.current?.set?.dispose()
      renderer.dispose()
      renderer.domElement.remove()
      three.current = null
    }
  }, [hasScene])

  // set değişince sahne yeniden kurulur
  const setKey = scene ? `${scene.set}|${scene.time}|${t.palette.accent}|${scene.set === 'map' ? mapKey + (mapData ? '+' : '') : ''}` : ''
  useEffect(() => {
    const x = three.current
    if (!x || !scene) return
    if (scene.set === 'map' && !mapData) return
    x.set?.dispose()
    if (x.set) x.scene.remove(x.set.group)
    const h = buildSet(scene, t.palette.accent, mapData)
    x.set = h
    x.scene.add(h.group)
    x.scene.fog = fogFor(scene, h.far)
    x.scene.environmentIntensity = ENV[scene.set] * (scene.time === 'night' ? 0.5 : 1)
    x.camera.far = h.far * 2
    x.camera.near = h.far / 4000
    x.camera.updateProjectionMatrix()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setKey, noGl])

  // odaktaki model: projede üretilmiş 3B asset setteki yerine boyu sığdırılarak konur
  const slot = scene ? CENTER_SLOTS[scene.set] : undefined
  const cpFile = (slot && models.find((m) => m.assetId === scene?.centerpiece)?.file) || ''
  const [cpErr, setCpErr] = useState('')
  const [cpLoading, setCpLoading] = useState(false)
  useEffect(() => {
    const x = three.current
    setCpErr('')
    setCpLoading(false)
    if (!x || !x.set || !slot || !cpFile) return
    setCpLoading(true)
    const hero = slot.replaces ? x.set.hero : undefined
    // setin kendi aracı model yüklenirken görünüp sonra birden değişmesin
    showObj(hero, false)
    let dead = false
    let holder: THREE.Group | null = null
    let raf = 0
    loadModel(forgeUrl(cpFile), cpFile.split('.').pop()!.toLowerCase())
      .then((obj) => {
        if (dead) return disposeObj(obj)
        setCpLoading(false)
        const box = new THREE.Box3().setFromObject(obj)
        const sz = box.getSize(new THREE.Vector3())
        const c = box.getCenter(new THREE.Vector3())
        const size = Math.max(sz.x, sz.y, sz.z)
        obj.position.set(-c.x, -box.min.y, -c.z)
        obj.traverse((o) => {
          const m = o as THREE.Mesh
          if (m.isMesh) m.castShadow = m.receiveShadow = true
        })
        holder = new THREE.Group()
        holder.add(obj)
        holder.scale.setScalar(size > 0 ? fitSize(size, slot) / size : 1)
        holder.position.set(...slot.pos)
        holder.rotation.y = slot.yaw
        x.scene.add(holder)
        // yumuşak beliriş: malzemeler saydamdan tama, model hafifçe yükselerek yerine oturur
        const mats: { m: THREE.Material; o: number; t: boolean }[] = []
        obj.traverse((o) => {
          const m = (o as THREE.Mesh).material
          for (const mm of Array.isArray(m) ? m : m ? [m] : []) mats.push({ m: mm, o: mm.opacity, t: mm.transparent })
        })
        for (const q of mats) q.m.transparent = true
        const h = holder
        const t0 = performance.now()
        const step = () => {
          const k = Math.min(1, (performance.now() - t0) / 700)
          const e = 1 - (1 - k) ** 3
          for (const q of mats) q.m.opacity = q.o * e
          h.position.y = slot.pos[1] - 0.3 * (1 - e)
          if (k < 1) raf = requestAnimationFrame(step)
          else for (const q of mats) q.m.transparent = q.t
        }
        step()
      })
      .catch((e: unknown) => {
        if (dead) return
        setCpLoading(false)
        showObj(hero, true)
        setCpErr(e instanceof Error ? e.message : String(e))
      })
    return () => {
      dead = true
      cancelAnimationFrame(raf)
      showObj(hero, true)
      if (holder) {
        x.scene.remove(holder)
        disposeObj(holder)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cpFile, setKey, noGl])

  const go = useCallback(
    (id: string, o: { instant?: boolean; sound?: UiEvent | null } = {}) => {
      const s = scene?.shots.find((x) => x.screen === id)
      setCur(id)
      setFocus(0)
      setNotice('')
      if (o.sound !== null) play(o.sound ?? 'open')
      if (!s) return
      if (o.instant) {
        trans.current = null
        last.current = camOf(s)
        idleT0.current = performance.now() / 1000
        return
      }
      trans.current = { from: last.current ?? camOf(s), to: s, start: performance.now() }
    },
    [scene, play]
  )

  // ilk açılış: başlık çekimine kararıp açılarak gel
  const started = useRef(false)
  useEffect(() => {
    if (started.current || !scene || !first) return
    const s = scene.shots.find((x) => x.screen === first)
    if (!s) return
    started.current = true
    setCur(first)
    trans.current = { from: { ...camOf(s), fade: 1 }, to: { ...s, move: 'fade', ms: 1400 }, start: performance.now() }
  }, [scene, first])

  // serbest kamera: kamerayı ve odağı şimdiki çekimden başlat
  useEffect(() => {
    const x = three.current
    if (!x) return
    x.controls.enabled = free
    if (free && last.current) {
      x.camera.position.set(...last.current.pos)
      x.controls.target.set(...last.current.look)
      x.controls.update()
    }
  }, [free])

  const back = useCallback(() => {
    const parent = menus.find((s) => s.next.includes(curId))
    if (parent) go(parent.id, { sound: 'back' })
  }, [menus, curId, go])

  const act = (i: number) => {
    const w = buttons[i]
    if (!w) return
    const a = w.action
    if (a.startsWith('open:')) {
      const id = idOfAsset(a.slice(5))
      if (id) {
        play('confirm')
        go(id, { sound: null })
        return
      }
    }
    if (a === 'start' || a === 'restart') {
      play('confirm')
      setNotice(L('Oyun başlıyor… (Unreal’da kamera oyuncuya döner)', 'The game starts… (in Unreal the camera returns to the player)', '游戏开始…（在 Unreal 中相机会切回玩家）'))
      setTimeout(() => setNotice(''), 1800)
      return
    }
    if (a === 'quit') {
      play('back')
      setNotice(L('Oyundan çıkılır', 'The game quits', '游戏退出'))
      setTimeout(() => setNotice(''), 1500)
      return
    }
    play('error')
  }

  // klavye
  const stageEl = useRef<HTMLDivElement>(null)
  const onKey = (e: RKeyboardEvent) => {
    if (free) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      setFocus((f) => (f + 1) % Math.max(1, buttons.length))
      play('move')
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      setFocus((f) => (f - 1 + buttons.length) % Math.max(1, buttons.length))
      play('move')
    } else if (e.key === 'Enter' || e.key === ' ') act(focus)
    else if (e.key === 'Escape') back()
    else return
    e.preventDefault()
  }

  // tur: bütün ekranlar sırayla, kendi geçişleriyle
  useEffect(() => {
    if (!touring || !scene) return
    let i = Math.max(
      0,
      menus.findIndex((m) => m.id === curId)
    )
    let timer = 0
    const step = () => {
      i = (i + 1) % menus.length
      const s = scene.shots.find((x) => x.screen === menus[i].id)
      go(menus[i].id, { sound: 'open' })
      timer = window.setTimeout(step, (s?.ms ?? 1000) + 2600)
    }
    timer = window.setTimeout(step, 1200)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [touring])

  const setShot = (patch: Partial<MenuShot>) => save((s) => ({ ...s, shots: s.shots.map((x) => (x.screen === curId ? { ...x, ...patch } : x)) }))
  const saveAngle = () => {
    const x = three.current
    if (!x) return
    const r2 = (v: number) => Math.round(v * 100) / 100
    setShot({ pos: [r2(x.camera.position.x), r2(x.camera.position.y), r2(x.camera.position.z)], look: [r2(x.controls.target.x), r2(x.controls.target.y), r2(x.controls.target.z)] })
    last.current = { ...camOf({ ...shot!, pos: [x.camera.position.x, x.camera.position.y, x.camera.position.z], look: [x.controls.target.x, x.controls.target.y, x.controls.target.z] }) }
    setFree(false)
    toast(L('Açı çekime kaydedildi', 'The angle is saved to the shot', '已将角度保存到镜头'), 'ok')
  }
  const replay = () => {
    const i = menus.findIndex((m) => m.id === curId)
    const prev = menus.find((m) => m.next.includes(curId)) ?? menus[(i - 1 + menus.length) % menus.length]
    const ps = scene?.shots.find((x) => x.screen === prev?.id)
    if (!shot || !ps || prev.id === curId) return
    trans.current = { from: camOf(ps), to: shot, start: performance.now() }
  }

  // ---- Unreal
  const [rebuild, setRebuild] = useState(false)
  const [ue, setUe] = useState<MenuSceneUeResult | null>(null)

  // ---------------------------------------------------------------------------
  if (!menus.length)
    return (
      <div className="mss-intro">
        <b>{L('Henüz menü ekranı yok', 'No menu screens yet', '还没有菜单界面')}</b>
        <p className="muted small">
          {L(
            'Sahneli menü, Oyun Tasarımı → Arayüz’deki menü ekranlarını kullanır. Orada ekran ekleyin ya da burada örnek bir menü setiyle başlayın.',
            'The scene menu uses the menu screens from Game Design → UI. Add screens there or start here with a sample menu set.',
            '场景菜单会使用“游戏设计 → 界面”中的菜单界面。可以在那里添加界面，或在这里用一组示例菜单开始。'
          )}
        </p>
        <button
          className="btn primary"
          onClick={() =>
            update((pp) => {
              const add = sampleMenuScreens()
              const all = [...(pp.design?.screens ?? []), ...add]
              return { ...pp, design: { ...pp.design!, screens: all }, menuScene: newMenuScene(all) }
            })
          }
        >
          <Icon name="plus" size={14} /> {L('Örnek menü ekranları ekle', 'Add sample menu screens', '添加示例菜单界面')}
        </button>
      </div>
    )

  if (!scene)
    return (
      <div className="mss-intro">
        <b>{L('Menünüzün arkasında bir sahne', 'A scene behind your menu', '菜单背后的场景')}</b>
        <p className="muted small">
          {L(
            `${menus.length} menü ekranının her biri bir kamera çekimi alır; ekranlar arasında kamera sahnede uçar. Bir set seçin:`,
            `Each of the ${menus.length} menu screens gets a camera shot; the camera flies through the scene between screens. Pick a set:`,
            `${menus.length} 个菜单界面各自配有一个镜头；切换界面时，相机会在场景中飞向对应镜头。请选择一个场景：`
          )}
        </p>
        <div className="mss-sets">
          {SET_ORDER.map((k) => (
            <button
              key={k}
              className={`mss-set mss-set-${k}`}
              disabled={k === 'map' && !maps.length}
              onClick={() => {
                if (k === 'map') refit.current = true
                update((pp) => ({ ...pp, menuScene: { ...newMenuScene(menuScreens(pp.design?.screens), k), ...(k === 'map' ? { mapId: maps[0]?.id } : {}) } }))
              }}
            >
              <b>{SCENE_SETS[k].label}</b>
              <small>{k === 'map' && !maps.length ? L('Önce Harita Masası’nda bir harita yapın', 'Make a map in the Map Table first', '请先创建一张地图') : SCENE_SETS[k].help}</small>
            </button>
          ))}
        </div>
      </div>
    )

  const style = { ...skinVars(t, skin), '--mss-ms': `${shot?.ms ?? 600}ms` } as CSSProperties
  const side = shot?.side ?? 'left'
  const isMain = curId === first
  const pitch = (p.design?.pitch ?? '').trim()
  return (
    <div className="mss">
      <div className="mss-main">
        <div ref={stageEl} className={`mss-stage ${free ? 'free' : ''}`} tabIndex={0} onKeyDown={onKey} style={style}>
          <div ref={host} className="mss-canvas" />
          {noGl && <NoWebGL height={360} />}
          <div ref={fadeEl} className="mss-fade" />
          {cpLoading && (
            <div className="mss-loading" role="status">
              <span className="spinner" /> {L('Model yükleniyor…', 'Loading the model…', '正在加载模型…')}
            </div>
          )}
          {!free && sp && (
            <div key={curId} className={`mss-menu side-${side}`}>
              <h2 className="uip-title">{isMain ? props.title : sp.title}</h2>
              {isMain && pitch && <p className="uip-sub mss-pitch">{pitch}</p>}
              <div className="mss-buttons">
                {buttons.map((w, i) => (
                  <UiBtn
                    key={w.name}
                    label={w.label}
                    focus={focus === i}
                    off={!w.action}
                    ripple={t.motion.ripple}
                    skin={skin}
                    radius={t.shape.radius}
                    onHover={() => {
                      if (focus !== i) play('move')
                      setFocus(i)
                    }}
                    onAct={() => act(i)}
                  />
                ))}
              </div>
            </div>
          )}
          {notice && <div className="mss-notice">{notice}</div>}
          {free && (
            <div className="mss-freebar">
              <span>{L('Sürükle: döndür · Sağ tık: kaydır · Tekerlek: yaklaş', 'Drag: rotate · Right-drag: pan · Wheel: zoom', '拖动：旋转 · 右键拖动：平移 · 滚轮：缩放')}</span>
              <button className="btn primary small" onClick={saveAngle}>
                <Icon name="check" size={13} /> {L('Bu açıyı kaydet', 'Save this angle', '保存此角度')}
              </button>
              <button className="btn ghost small" onClick={() => setFree(false)}>
                {L('Vazgeç', 'Cancel', '取消')}
              </button>
            </div>
          )}
        </div>
        <div className="mss-strip">
          <button className={`btn small ${touring ? 'primary' : ''}`} onClick={() => setTouring((v) => !v)} title={L('Bütün ekranları sırayla gez', 'Visit every screen in turn', '依次浏览所有界面')}>
            <Icon name={touring ? 'pause' : 'play'} size={13} /> {L('Tur', 'Tour', '巡览')}
          </button>
          {menus.map((m) => {
            const s = scene.shots.find((x) => x.screen === m.id)
            return (
              <button key={m.id} className={`mss-chip ${m.id === curId ? 'on' : ''}`} onClick={() => go(m.id)} title={s ? `${SHOT_MOVES[s.move].label} · ${s.ms} ms` : ''}>
                <span className="g">{ROLE_GLYPH[shotRole(m)]}</span> {m.name}
                {s && <small>{SHOT_MOVES[s.move].label}</small>}
              </button>
            )
          })}
        </div>
      </div>

      <aside className="mss-side">
        <h5>{L('Sahne', 'Scene', '场景')}</h5>
        <div className="mss-sets small">
          {SET_ORDER.map((k) => (
            <button
              key={k}
              className={`mss-set mss-set-${k} ${scene.set === k ? 'on' : ''}`}
              disabled={k === 'map' && !maps.length}
              title={SCENE_SETS[k].help}
              onClick={() => {
                if (k === scene.set) return
                refit.current = true
                save((s) => ({ ...s, set: k, ...(k === 'map' ? { mapId: s.mapId ?? maps[0]?.id } : {}) }))
              }}
            >
              <b>{SCENE_SETS[k].label}</b>
            </button>
          ))}
        </div>
        {scene.set === 'map' && maps.length > 1 && (
          <Select
            value={scene.mapId ?? maps[0].id}
            onChange={(v) => {
              refit.current = true
              save((s) => ({ ...s, mapId: v }))
            }}
            options={maps.map((m) => ({ value: m.id, label: m.name }))}
          />
        )}
        {slot && (
          <label className="mss-row">
            <span>{L('Odaktaki model', 'Centerpiece', '中心模型')}</span>
            <Select
              value={scene.centerpiece ?? ''}
              onChange={(v) => save((s) => ({ ...s, centerpiece: v || undefined }))}
              options={[
                { value: '', label: slot.replaces ? L('Setin kendi aracı', 'The set’s own craft', '场景自带的飞行器') : L('Yok', 'None', '无') },
                ...models.map((m) => ({ value: m.assetId, label: m.name }))
              ]}
            />
          </label>
        )}
        {slot && !models.length && (
          <p className="muted small">
            {L('Projede üretilmiş bir 3B model olunca buraya koyabilirsiniz.', 'Once the project has a produced 3D model, you can place it here.', '项目中有已生成的 3D 模型后，就可以放在这里。')}
          </p>
        )}
        {cpErr && (
          <p className="small warn-text">
            {L('Model açılamadı', 'The model could not be opened', '无法打开模型')}: {cpErr}
          </p>
        )}
        {scene.set !== 'orbit' && (
          <div className="seg">
            {TIMES.map((x) => (
              <button key={x.value} className={scene.time === x.value ? 'on' : ''} onClick={() => save((s) => ({ ...s, time: x.value }))}>
                {x.label}
              </button>
            ))}
          </div>
        )}

        {shot && (
          <>
            <h5>
              {L('Çekim', 'Shot', '镜头')}: {menus.find((m) => m.id === curId)?.name}
            </h5>
            <label className="mss-row">
              <span>{L('Menü', 'Menu', '菜单')}</span>
              <div className="seg">
                {(Object.keys(MENU_SIDES) as (keyof typeof MENU_SIDES)[]).map((k) => (
                  <button key={k} className={shot.side === k ? 'on' : ''} onClick={() => setShot({ side: k })}>
                    {MENU_SIDES[k]}
                  </button>
                ))}
              </div>
            </label>
            <div className="mss-row col">
              <span>{L('Buraya geçiş', 'Transition here', '此处的过渡')}</span>
              <div className="seg wrap">
                {(Object.keys(SHOT_MOVES) as (keyof typeof SHOT_MOVES)[]).map((k) => (
                  <button key={k} className={shot.move === k ? 'on' : ''} title={SHOT_MOVES[k].help} onClick={() => setShot({ move: k, ms: SHOT_MOVES[k].ms })}>
                    {SHOT_MOVES[k].label}
                  </button>
                ))}
              </div>
            </div>
            {shot.move !== 'cut' && (
              <label className="mss-row">
                <span>{L('Süre', 'Duration', '时长')}</span>
                <input type="range" min={200} max={4000} step={50} value={shot.ms} onChange={(e) => setShot({ ms: Number(e.target.value) })} />
                <small>{(shot.ms / 1000).toFixed(2)} s</small>
              </label>
            )}
            <label className="mss-row">
              <span>{L('Görüş açısı', 'Field of view', '视野角度')}</span>
              <input type="range" min={20} max={90} step={1} value={shot.fov} onChange={(e) => setShot({ fov: Number(e.target.value) })} />
              <small>{shot.fov}°</small>
            </label>
            <label className="mss-row">
              <span>{L('Arka plan bulanıklığı', 'Background blur', '背景模糊')}</span>
              <input type="range" min={0} max={1} step={0.05} value={shot.blur} onChange={(e) => setShot({ blur: Number(e.target.value) })} />
              <small>{Math.round(shot.blur * 100)}%</small>
            </label>
            <label className="mss-row">
              <span>{L('Beklerken', 'While idle', '空闲时')}</span>
              <Select
                value={shot.idle}
                onChange={(v) => setShot({ idle: v as MenuShot['idle'] })}
                options={(Object.keys(SHOT_IDLES) as MenuShot['idle'][]).map((k) => ({ value: k, label: SHOT_IDLES[k] }))}
              />
            </label>
            <div className="mss-actions">
              <button className={`btn small ${free ? 'primary' : ''}`} onClick={() => setFree((v) => !v)}>
                <Icon name="move" size={13} /> {L('Açıyı ayarla', 'Frame the shot', '调整取景')}
              </button>
              <button
                className="btn ghost small"
                onClick={replay}
                title={L('Bir önceki ekrandan bu çekime geçişi yeniden oynat', 'Replay the transition from the previous screen', '重放从上一个界面到这里的过渡')}
              >
                <Icon name="play" size={13} /> {L('Geçişi oynat', 'Replay', '重放')}
              </button>
            </div>
          </>
        )}
        <button
          className="btn ghost small"
          onClick={async () => {
            if (
              await confirmDialog({
                title: L('Çekimler yeniden önerilsin mi?', 'Suggest the shots again?', '要重新推荐镜头吗？'),
                message: L(
                  'Kamera konumları sahneye göre yeniden hesaplanır; seçtiğiniz geçişler ve menü yerleri kalır.',
                  'Camera positions are worked out again for the scene; your transitions and menu sides stay.',
                  '会根据场景重新计算相机位置；你选择的过渡方式和菜单所在侧会保留。'
                ),
                ok: L('Yeniden öner', 'Suggest again', '重新推荐')
              })
            )
              refitShots(frame)
          }}
        >
          {L('Çekimleri yeniden öner', 'Suggest the shots again', '重新推荐镜头')}
        </button>

        <h5>Unreal</h5>
        <p className="muted small">
          {scene.set === 'map'
            ? L(
                'Çekimler açık seviyeye sinema kamerası olarak yerleşir; harita Landscape’iyle aynı yerdedir.',
                'The shots are placed in the open level as cine cameras, in the same place as the map’s Landscape.',
                '镜头会作为电影摄影机放入当前打开的关卡，位置与地图的 Landscape 一致。'
              )
            : L(
                'Çekimler açık seviyeye, sahnenin ortası dünya merkezinde olacak şekilde sinema kamerası olarak yerleşir; arkasına kendi setinizi (ör. gemi içi) kurun.',
                'The shots are placed in the open level as cine cameras around the world origin; build your own set (for example a ship interior) behind them.',
                '镜头会作为电影摄影机放进当前打开的关卡，场景中心位于世界原点；请自行搭建背景场景（例如飞船内部）。'
              )}
        </p>
        <Toggle value={rebuild} onChange={setRebuild} label={L('Menü widget’larını yeniden kur', 'Rebuild the menu widgets', '重建菜单控件')} />
        <p className="muted small">
          {L(
            'Geçişler menü düğmelerine bağlanır (görüş, çekimin kamerasına süresi ve eğrisiyle karışır). Widget’larda elle yaptığınız değişiklikler silinir; kapalıyken yalnız kameralar güncellenir.',
            'The transitions are wired into the menu buttons (the view blends to the shot’s camera with its duration and curve). Changes you made to the widgets by hand are lost; when off only the cameras are updated.',
            '过渡会接入菜单按钮（界面会按所设时长和曲线过渡到该镜头的相机）。你手动修改的控件内容会丢失；关闭此项时只更新相机。'
          )}
        </p>
        <AsyncButton
          className="primary small"
          onClick={async () => {
            const r = await window.forge.menuScene.ue({ rebuildMenus: rebuild })
            setUe(r)
            toast(
              L(
                `Unreal: ${r.cameras} kamera${r.umg ? `, ${r.umg.widgets.length} widget` : ''}`,
                `Unreal: ${r.cameras} cameras${r.umg ? `, ${r.umg.widgets.length} widgets` : ''}`,
                `Unreal：${r.cameras} 个镜头${r.umg ? `，${r.umg.widgets.length} 个控件` : ''}`
              ),
              r.errors.length ? 'info' : 'ok'
            )
          }}
        >
          <Icon name="send" size={13} /> {L('Unreal’a gönder', 'Send to Unreal', '发送到 Unreal')}
        </AsyncButton>
        {ue && (
          <div className="mss-ue small">
            <div>
              ✓ {L(`${ue.created} kamera eklendi, ${ue.updated} güncellendi`, `${ue.created} cameras added, ${ue.updated} updated`, `新增 ${ue.created} 个镜头，更新 ${ue.updated} 个`)}
              {ue.removed > 0 && L(`, ${ue.removed} kaldırıldı`, `, ${ue.removed} removed`, `，移除 ${ue.removed} 个`)} {ue.level && <span className="muted">· {ue.level}</span>}
            </div>
            {ue.centerpiece && (
              <div>
                ✓ {L(`Odaktaki model: ${ue.centerpiece.asset.split('/').pop()}`, `Centerpiece: ${ue.centerpiece.asset.split('/').pop()}`, `中心模型：${ue.centerpiece.asset.split('/').pop()}`)}
              </div>
            )}
            {ue.centerpiece === null && scene.centerpiece && slot && (
              <div className="warn">
                !{' '}
                {L(
                  'Odaktaki model Unreal projesinde bulunamadı: önce asset’i Unreal’a aktarın',
                  'The centerpiece was not found in the Unreal project: send the asset to Unreal first',
                  '在 Unreal 项目中找不到中心模型：请先把资产发送到 Unreal'
                )}
              </div>
            )}
            {ue.umg && <div>✓ {L(`${ue.umg.widgets.length} menü widget’ı yeniden kuruldu`, `${ue.umg.widgets.length} menu widgets rebuilt`, `${ue.umg.widgets.length} 个菜单控件已重建`)}</div>}
            {[...ue.errors, ...(ue.umg?.errors ?? [])].map((e, i) => (
              <div key={i} className="warn">
                ! {e}
              </div>
            ))}
          </div>
        )}
      </aside>
    </div>
  )
}

/** Setin kendi nesnesini gösterir / gizler (odaktaki model onun yerine geçerken) */
function showObj(o: THREE.Object3D | undefined, v: boolean): void {
  if (o) o.visible = v
}

/** Yüklenen modelin geometri, malzeme ve dokularını bırakır */
function disposeObj(o: THREE.Object3D): void {
  o.traverse((n) => {
    const m = n as THREE.Mesh
    if (!m.isMesh) return
    m.geometry?.dispose()
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      if (!mat) continue
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose()
      mat.dispose()
    }
  })
}
