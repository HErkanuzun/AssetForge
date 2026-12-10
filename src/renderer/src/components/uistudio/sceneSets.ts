// SPDX-License-Identifier: AGPL-3.0-only
// Sahneli menünün 3B setleri (three.js, dosyasız): hangar, kamp ateşi, taht salonu, yörünge ve Harita Masası haritası.
// Hepsi odak (0, 0, 0) çevresinde metre ölçeğinde; harita sahnesi haritanın gerçek boyutunda. tick(sn) canlı parçaları
// (alev, toz, gezegen, ışık titremesi) oynatır.
import * as THREE from 'three'
import type { MenuScene, WorldMap } from '../../../../shared/types'

export interface SetHandle {
  group: THREE.Group
  /** Kamera uzak düzlemi ve sis */
  far: number
  tick: (sec: number) => void
  dispose: () => void
  /** Setin odaktaki nesnesi: projeden bir model seçilince gizlenir (CENTER_SLOTS.replaces) */
  hero?: THREE.Object3D
}

export interface MapInput {
  map: WorldMap
  res: number
  /** 0..1 yükseklik (res²) */
  h: Float32Array
}

type Time = MenuScene['time']

const SKY: Record<Time, { top: number; bottom: number; fog: number; hemiSky: number; hemiGround: number; hemi: number; sun: number; sunI: number }> = {
  day: { top: 0x5d8fc9, bottom: 0xcfe0ee, fog: 0xb8cde0, hemiSky: 0xdfe8ff, hemiGround: 0x4a4030, hemi: 1.2, sun: 0xfff3e0, sunI: 2.6 },
  sunset: { top: 0x1d1a3a, bottom: 0xff8a55, fog: 0x6a3b48, hemiSky: 0xffb38a, hemiGround: 0x24162a, hemi: 0.8, sun: 0xff9a5a, sunI: 2.2 },
  night: { top: 0x02030a, bottom: 0x0d1630, fog: 0x0a1024, hemiSky: 0x4a5c94, hemiGround: 0x0c0c14, hemi: 0.55, sun: 0x9fb4ff, sunI: 0.8 }
}

/** Tekrarlanabilir rastgele (tohumlu) */
function rng(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
}

function skyDome(radius: number, time: Time): THREE.Mesh {
  const c = SKY[time]
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { top: { value: new THREE.Color(c.top) }, bottom: { value: new THREE.Color(c.bottom) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader:
      'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = normalize(vP).y; float k = pow(clamp(h * 1.2 + 0.05, 0.0, 1.0), 0.55); gl_FragColor = vec4(mix(bottom, top, k), 1.0); }'
  })
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 16), mat)
  m.renderOrder = -1
  return m
}

function stars(count: number, radius: number, seed: number, upper = true): THREE.Points {
  const r = rng(seed)
  const p = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const u = r() * 2 - 1
    const y = upper ? Math.abs(u) : u
    const a = r() * Math.PI * 2
    const q = Math.sqrt(1 - y * y)
    p.set([Math.cos(a) * q * radius, y * radius, Math.sin(a) * q * radius], i * 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(p, 3))
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfe6ff, size: radius * 0.004, sizeAttenuation: true, transparent: true, opacity: 0.85, fog: false, depthWrite: false }))
}

/** Yavaşça yükselen toz / kıvılcım */
function motes(count: number, box: [number, number, number], color: number, size: number, seed: number) {
  const r = rng(seed)
  const p = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) p.set([(r() - 0.5) * box[0], r() * box[1], (r() - 0.5) * box[2]], i * 3)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(p, 3))
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color, size, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }))
  const tick = (dt: number, rise: number) => {
    const a = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < count; i++) {
      let y = a.getY(i) + rise * dt * (0.5 + ((i * 7919) % 100) / 100)
      if (y > box[1]) y = 0
      a.setY(i, y)
      a.setX(i, a.getX(i) + Math.sin(y * 1.3 + i) * dt * 0.05)
    }
    a.needsUpdate = true
  }
  return { pts, tick }
}

let flameTex: THREE.CanvasTexture | null = null
/** Yumuşak, katmanlı alev / ışık: radyal geçişli, toplamalı karışımlı sprite */
function flame(color: THREE.ColorRepresentation, size: number, opacity = 1): THREE.Sprite {
  if (!flameTex) {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 64
    const c = cv.getContext('2d')!
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, 64, 64)
    flameTex = new THREE.CanvasTexture(cv)
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }))
  s.scale.setScalar(size)
  return s
}

const std = (color: number, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, ...o })
const glow = (color: THREE.ColorRepresentation, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, blending: opacity < 1 ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: opacity >= 1 })

function lights(g: THREE.Group, time: Time, sunDir: [number, number, number], scale = 1) {
  const c = SKY[time]
  g.add(new THREE.HemisphereLight(c.hemiSky, c.hemiGround, c.hemi))
  const sun = new THREE.DirectionalLight(c.sun, c.sunI)
  sun.position.set(sunDir[0] * scale, sunDir[1] * scale, sunDir[2] * scale)
  g.add(sun)
}

function disposeAll(g: THREE.Object3D) {
  g.traverse((o) => {
    const m = o as THREE.Mesh
    m.geometry?.dispose()
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []
    for (const x of mats) {
      for (const v of Object.values(x)) if (v instanceof THREE.Texture) v.dispose()
      x.dispose()
    }
  })
}

// ---------------------------------------------------------------------------

function hangar(time: Time, accent: THREE.Color): SetHandle {
  const g = new THREE.Group()
  const sky = SKY[time]
  g.add(new THREE.HemisphereLight(0xb8c8ff, 0x101218, 0.45))
  const metal = std(0x2a2f38, { metalness: 0.55, roughness: 0.42 })
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64).rotateX(-Math.PI / 2), metal)
  g.add(floor)
  const grid = new THREE.GridHelper(44, 44, accent, accent)
  ;(grid.material as THREE.Material).transparent = true
  ;(grid.material as THREE.Material).opacity = 0.12
  grid.position.y = 0.01
  g.add(grid)
  // salon: on köşeli yarım küre gibi kubbe, kaburgalar, ışık halkaları
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, 12, 10, 1, true), std(0x15181e, { metalness: 0.6, roughness: 0.55, side: THREE.BackSide }))
  hull.position.y = 6
  g.add(hull)
  const roof = new THREE.Mesh(new THREE.SphereGeometry(22, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), std(0x111318, { metalness: 0.5, roughness: 0.6, side: THREE.BackSide }))
  roof.position.y = 12
  roof.scale.y = 0.35
  g.add(roof)
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 10
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.5, 12.5, 0.9), std(0x262b34, { metalness: 0.8, roughness: 0.3 }))
    rib.position.set(Math.cos(a) * 21.4, 6, Math.sin(a) * 21.4)
    rib.rotation.y = -a
    g.add(rib)
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 9, 0.08), glow(accent))
    strip.position.set(Math.cos(a) * 20.9, 5.5, Math.sin(a) * 20.9)
    g.add(strip)
  }
  for (const y of [0.15, 11.6]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(20.8, 0.05, 6, 96).rotateX(Math.PI / 2), glow(accent))
    ring.position.y = y
    g.add(ring)
  }
  // açık hangar kapısı: dışarıdaki gökyüzü
  const door = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), new THREE.MeshBasicMaterial({ color: sky.bottom, fog: false }))
  door.position.set(0, 4, -21.7)
  g.add(door)
  const doorLight = new THREE.DirectionalLight(sky.bottom, 1.4)
  doorLight.position.set(0, 4, -20)
  g.add(doorLight)
  // iniş pisti
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.4, 0.12, 64), std(0x23272f, { metalness: 0.7, roughness: 0.35 }))
  pad.position.y = 0.06
  g.add(pad)
  const padRing = new THREE.Mesh(new THREE.TorusGeometry(4.25, 0.04, 6, 96).rotateX(Math.PI / 2), glow(accent))
  padRing.position.y = 0.14
  g.add(padRing)
  // gemi
  const ship = new THREE.Group()
  const hullMat = std(0xb9c1cc, { metalness: 0.75, roughness: 0.28 })
  const dark = std(0x30343c, { metalness: 0.6, roughness: 0.4 })
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.75, 4.2, 8, 20).rotateZ(Math.PI / 2), hullMat)
  ship.add(body)
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.6, 20).rotateZ(-Math.PI / 2), hullMat)
  nose.position.x = 3.6
  ship.add(nose)
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.6, 20, 12), std(0x0b1622, { metalness: 0.2, roughness: 0.05, emissive: accent, emissiveIntensity: 0.15 }))
  glass.scale.set(1.5, 0.55, 0.75)
  glass.position.set(1.9, 0.5, 0)
  ship.add(glass)
  for (const sgn of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 3.2), dark)
    wing.position.set(-0.6, -0.1, sgn * 2)
    wing.rotation.y = sgn * 0.35
    ship.add(wing)
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 0.08), hullMat)
    tip.position.set(-1.1, 0.15, sgn * 3.5)
    ship.add(tip)
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.3, 20).rotateZ(Math.PI / 2), dark)
    eng.position.set(-2.6, 0, sgn * 0.7)
    ship.add(eng)
    const flame = new THREE.Mesh(new THREE.CircleGeometry(0.28, 20).rotateY(-Math.PI / 2), glow(accent))
    flame.position.set(-3.26, 0, sgn * 0.7)
    ship.add(flame)
  }
  const fin = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 0.08), hullMat)
  fin.position.set(-2, 0.8, 0)
  fin.rotation.z = -0.4
  ship.add(fin)
  ship.position.y = 1.7
  ship.rotation.y = 0.5
  g.add(ship)
  const key = new THREE.SpotLight(0xffffff, 140, 30, 0.55, 0.6, 2)
  key.position.set(0, 11, 0)
  key.target = ship
  g.add(key)
  const fills: THREE.PointLight[] = []
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    const l = new THREE.PointLight(accent, 12, 26, 2)
    l.position.set(Math.cos(a) * 14, 8, Math.sin(a) * 14)
    g.add(l)
    fills.push(l)
  }
  const dust = motes(500, [36, 11, 36], 0xcad6ff, 0.05, 7)
  g.add(dust.pts)
  let last = 0
  return {
    group: g,
    far: 200,
    tick: (t) => {
      const dt = Math.min(0.1, t - last)
      last = t
      ship.position.y = 1.7 + Math.sin(t * 0.8) * 0.08
      ship.rotation.z = Math.sin(t * 0.5) * 0.02
      dust.tick(dt, 0.12)
      fills.forEach((l, i) => (l.intensity = 11 + Math.sin(t * 1.7 + i * 2) * 2))
    },
    dispose: () => disposeAll(g),
    hero: ship
  }
}

function campfire(time: Time, accent: THREE.Color): SetHandle {
  const g = new THREE.Group()
  g.add(skyDome(300, time))
  lights(g, time, [-30, 40, -20])
  if (time !== 'day') g.add(stars(1600, 280, 3))
  const r = rng(11)
  const geo = new THREE.PlaneGeometry(160, 160, 80, 80).rotateX(-Math.PI / 2)
  const pos = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const d = Math.hypot(x, z)
    pos.setY(i, d < 6 ? 0 : Math.sin(x * 0.11) * Math.cos(z * 0.09) * Math.min(3, (d - 6) * 0.12) + Math.sin(x * 0.4 + z * 0.3) * 0.15)
  }
  geo.computeVertexNormals()
  g.add(new THREE.Mesh(geo, std(time === 'day' ? 0x4c6232 : 0x27321e, { roughness: 1 })))
  // ateş: taşlar, kütükler, alevler, ışık
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22 + r() * 0.08), std(0x55524c, { roughness: 0.95 }))
    s.position.set(Math.cos(a) * 0.9, 0.1, Math.sin(a) * 0.9)
    s.rotation.set(r() * 3, r() * 3, r() * 3)
    g.add(s)
  }
  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.4, 8), std(0x3b2a1c))
    log.rotation.z = Math.PI / 2 - 0.5
    log.rotation.y = (i / 4) * Math.PI * 2
    log.position.y = 0.3
    g.add(log)
  }
  // alev: üst üste yumuşak ışık katmanları (altta geniş turuncu, ortada sarı, çekirdekte beyazımsı)
  const flames: { s: THREE.Sprite; y: number; size: number; ph: number }[] = []
  for (const [y, size, c, o] of [
    [0.45, 1.5, 0xff4a10, 0.75],
    [0.7, 1.15, 0xff7a20, 0.85],
    [0.95, 0.85, 0xffb040, 0.9],
    [0.6, 0.6, 0xfff0b0, 1],
    [1.3, 0.55, 0xff6a20, 0.6],
    [1.6, 0.35, 0xffa040, 0.5]
  ] as const) {
    const f = flame(c, size, o)
    f.position.y = y
    g.add(f)
    flames.push({ s: f, y, size, ph: flames.length * 1.7 })
  }
  const pool = flame(0xff7a30, 7, 0.22)
  pool.position.y = 0.05
  g.add(pool)
  const fire = new THREE.PointLight(0xff8a3a, 60, 28, 2)
  fire.position.y = 1.2
  g.add(fire)
  const embers = motes(70, [1.4, 6, 1.4], 0xffa040, 0.06, 5)
  g.add(embers.pts)
  // çadır, kütük sıra, ağaçlar
  const tent = new THREE.Mesh(new THREE.ConeGeometry(2.2, 2.6, 4), std(0x6b5a3a, { roughness: 0.95 }))
  tent.position.set(4.2, 1.3, -3)
  tent.rotation.y = 0.4
  g.add(tent)
  const bench = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 2.4, 10).rotateZ(Math.PI / 2), std(0x4a3524))
  bench.position.set(-2.1, 0.22, 1.2)
  bench.rotation.y = 0.9
  g.add(bench)
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.4), std(accent.getHex(), { side: THREE.DoubleSide }))
  banner.position.set(2.4, 2.4, 2.2)
  g.add(banner)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.2, 6), std(0x3b2a1c))
  pole.position.set(2.05, 1.6, 2.2)
  g.add(pole)
  const trunk = new THREE.CylinderGeometry(0.2, 0.3, 2, 6)
  const crown = new THREE.ConeGeometry(1.6, 4.2, 7)
  const trunkMat = std(0x3a2a1e)
  const crownMat = std(time === 'day' ? 0x2f5a2c : 0x17301c, { roughness: 1 })
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2
    const d = 10 + r() * 45
    const s = 0.7 + r() * 0.9
    const t = new THREE.Group()
    const tr = new THREE.Mesh(trunk, trunkMat)
    tr.position.y = 1
    const cr = new THREE.Mesh(crown, crownMat)
    cr.position.y = 3.6
    t.add(tr, cr)
    t.position.set(Math.cos(a) * d, 0, Math.sin(a) * d)
    t.scale.setScalar(s)
    g.add(t)
  }
  if (time !== 'day') {
    const moon = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 16), new THREE.MeshBasicMaterial({ color: 0xe8ecff, fog: false }))
    moon.position.set(-90, 120, -160)
    g.add(moon)
  }
  let last = 0
  return {
    group: g,
    far: 700,
    tick: (t) => {
      const dt = Math.min(0.1, t - last)
      last = t
      flames.forEach((f, i) => {
        const k = 1 + Math.sin(t * (9 + i * 3) + f.ph) * 0.12 + Math.sin(t * (17 + i) + f.ph) * 0.06
        f.s.scale.set(f.size * (2 - k) * 0.9, f.size * k * 1.15, 1)
        f.s.position.set(Math.sin(t * (5 + i) + f.ph) * 0.04, f.y + Math.sin(t * (7 + i)) * 0.05, Math.cos(t * (6 + i) + f.ph) * 0.04)
      })
      fire.intensity = 55 + Math.sin(t * 11) * 8 + Math.sin(t * 23) * 5
      embers.tick(dt, 1.2)
      banner.rotation.y = Math.sin(t * 1.2) * 0.15
    },
    dispose: () => disposeAll(g)
  }
}

function hall(time: Time, accent: THREE.Color): SetHandle {
  const g = new THREE.Group()
  g.add(new THREE.HemisphereLight(0xffd9b0, 0x1a1210, 0.35))
  const cv = document.createElement('canvas')
  cv.width = cv.height = 256
  const c = cv.getContext('2d')!
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      c.fillStyle = (x + y) % 2 ? '#3a342e' : '#26221e'
      c.fillRect(x * 32, y * 32, 32, 32)
    }
  const tex = new THREE.CanvasTexture(cv)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(8, 8)
  tex.colorSpace = THREE.SRGBColorSpace
  g.add(new THREE.Mesh(new THREE.CircleGeometry(17, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.1 })))
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 14, 24, 1, true), std(0x2a241f, { side: THREE.BackSide, roughness: 0.9 }))
  wall.position.y = 7
  g.add(wall)
  const dome = new THREE.Mesh(new THREE.SphereGeometry(17, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), std(0x1e1a17, { side: THREE.BackSide }))
  dome.position.y = 14
  dome.scale.y = 0.6
  g.add(dome)
  // sütun halkası, meşaleler, sancaklar
  const col = new THREE.CylinderGeometry(0.55, 0.65, 12, 16)
  const colMat = std(0x8b8075, { roughness: 0.7 })
  const torches: THREE.PointLight[] = []
  const flames: THREE.Sprite[] = []
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    const x = Math.cos(a) * 11
    const z = Math.sin(a) * 11
    const cc = new THREE.Mesh(col, colMat)
    cc.position.set(x, 6, z)
    g.add(cc)
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.5, 1.6), colMat)
    cap.position.set(x, 12, z)
    g.add(cap)
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 4.2), std(accent.getHex(), { side: THREE.DoubleSide, roughness: 0.9 }))
    ban.position.set(x * 0.94, 7.5, z * 0.94)
    ban.lookAt(0, 7.5, 0)
    g.add(ban)
    if (i % 2 === 0) {
      const f = flame(0xffa040, 0.7, 0.9)
      f.position.set(x * 0.9, 3.45, z * 0.9)
      g.add(f)
      flames.push(f)
      const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.5, 8), std(0x2a2420, { metalness: 0.6 }))
      holder.position.set(x * 0.9, 3.05, z * 0.9)
      g.add(holder)
      const l = new THREE.PointLight(0xff9a4a, 14, 14, 2)
      l.position.set(x * 0.88, 3.6, z * 0.88)
      g.add(l)
      torches.push(l)
    }
  }
  // kürsü ve taht
  const gold = std(0xc9a24a, { metalness: 0.85, roughness: 0.3 })
  for (let i = 0; i < 3; i++) {
    const step = new THREE.Mesh(new THREE.CylinderGeometry(3.2 - i * 0.7, 3.3 - i * 0.7, 0.25, 48), std(0x4a4038, { roughness: 0.6 }))
    step.position.y = 0.125 + i * 0.25
    g.add(step)
  }
  const throne = new THREE.Group()
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.25, 1.1), gold)
  seat.position.y = 0.6
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.6, 0.2), gold)
  back.position.set(0, 1.8, -0.5)
  const cush = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.9), std(accent.getHex(), { roughness: 0.95 }))
  cush.position.y = 0.78
  throne.add(seat, back, cush)
  for (const sx of [-0.62, 0.62]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.5, 1.1), gold)
    arm.position.set(sx, 0.9, 0)
    throne.add(arm)
  }
  throne.position.y = 0.75
  g.add(throne)
  // yüksek pencereden ışık huzmesi
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 3.2, 16, 24, 1, true), glow(time === 'night' ? 0x6f86c8 : 0xffd8a0, 0.06))
  beam.position.set(0, 8, 0)
  beam.rotation.z = 0.35
  g.add(beam)
  const key = new THREE.SpotLight(time === 'night' ? 0x9fb4ff : 0xffe2b8, 160, 30, 0.35, 0.7, 2)
  key.position.set(-5, 15, 0)
  key.target = throne
  g.add(key)
  const dust = motes(300, [22, 12, 22], 0xffe0b0, 0.04, 9)
  g.add(dust.pts)
  let last = 0
  return {
    group: g,
    far: 200,
    tick: (t) => {
      const dt = Math.min(0.1, t - last)
      last = t
      torches.forEach((l, i) => (l.intensity = 12 + Math.sin(t * 9 + i) * 2 + Math.sin(t * 17 + i * 3) * 1.5))
      flames.forEach((f, i) => f.scale.set(0.6 + Math.sin(t * 11 + i) * 0.05, 0.8 + Math.sin(t * 13 + i * 2) * 0.1, 1))
      dust.tick(dt, 0.05)
    },
    dispose: () => disposeAll(g)
  }
}

function planetTexture(seed: number, accent: THREE.Color, clouds = false): THREE.CanvasTexture {
  const W = 512
  const H = 256
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const c = cv.getContext('2d')!
  const img = c.createImageData(W, H)
  const r = rng(seed)
  // birkaç rastgele dalganın toplamı: küresel, dikişsiz (boylamda sin / cos)
  const waves = Array.from({ length: 9 }, () => ({ a: r() * 6, b: r() * 6, f: 1 + Math.floor(r() * 5), g: 1 + Math.floor(r() * 4), w: 0.3 + r() }))
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const lon = (x / W) * Math.PI * 2
      const lat = (y / H) * Math.PI
      let n = 0
      for (const q of waves) n += Math.sin(lon * q.f + q.a) * Math.sin(lat * q.g + q.b) * q.w
      n = n / 3 + Math.sin(lon * 13 + lat * 7) * 0.05
      const i = (y * W + x) * 4
      if (clouds) {
        const k = Math.max(0, n * 1.6 - 0.1)
        img.data.set([255, 255, 255, Math.min(255, k * 255)], i)
        continue
      }
      const polar = Math.abs(y / H - 0.5) * 2
      let col: [number, number, number]
      if (polar > 0.86) col = [230, 236, 245]
      else if (n < 0.02) col = [16 + n * 20, 48 + n * 40, 96 + n * 60]
      else if (n < 0.08) col = [194, 178, 128]
      else if (n < 0.32) col = [60 + accent.r * 40, 110 + accent.g * 30, 52]
      else col = [120, 106, 92]
      img.data.set([col[0], col[1], col[2], 255], i)
    }
  c.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function orbit(_time: Time, accent: THREE.Color): SetHandle {
  const g = new THREE.Group()
  g.add(stars(3000, 300, 17, false))
  g.add(new THREE.AmbientLight(0x223044, 0.35))
  const sun = new THREE.DirectionalLight(0xfff2e0, 3)
  sun.position.set(40, 12, 25)
  g.add(sun)
  const planet = new THREE.Mesh(new THREE.SphereGeometry(2.4, 96, 64), new THREE.MeshStandardMaterial({ map: planetTexture(23, accent), roughness: 0.9 }))
  planet.rotation.z = 0.35
  g.add(planet)
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(2.45, 64, 48), new THREE.MeshStandardMaterial({ map: planetTexture(41, accent, true), transparent: true, depthWrite: false }))
  clouds.rotation.z = 0.35
  g.add(clouds)
  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(2.75, 64, 48),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { tint: { value: new THREE.Color(0x5aa0ff).lerp(accent, 0.25) } },
      vertexShader:
        'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 tint; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.2); gl_FragColor = vec4(tint, 1.0) * f * 1.4; }'
    })
  )
  g.add(atmo)
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 24), std(0x9a968e, { roughness: 1 }))
  g.add(moon)
  const rr = rng(5)
  const N = 1600
  const p = new Float32Array(N * 3)
  for (let i = 0; i < N; i++) {
    const a = rr() * Math.PI * 2
    const d = 3.6 + rr() * 1.4
    p.set([Math.cos(a) * d, (rr() - 0.5) * 0.06, Math.sin(a) * d], i * 3)
  }
  const ringGeo = new THREE.BufferGeometry()
  ringGeo.setAttribute('position', new THREE.BufferAttribute(p, 3))
  const ring = new THREE.Points(ringGeo, new THREE.PointsMaterial({ color: 0xc8bfae, size: 0.025, transparent: true, opacity: 0.8 }))
  ring.rotation.x = 0.35
  ring.rotation.z = 0.2
  g.add(ring)
  // güneş parlaması
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const c = cv.getContext('2d')!
  const grd = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  grd.addColorStop(0, 'rgba(255,250,235,1)')
  grd.addColorStop(0.2, 'rgba(255,220,170,0.6)')
  grd.addColorStop(1, 'rgba(255,200,150,0)')
  c.fillStyle = grd
  c.fillRect(0, 0, 128, 128)
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false }))
  flare.position.set(120, 36, 75)
  flare.scale.setScalar(26)
  g.add(flare)
  return {
    group: g,
    far: 600,
    tick: (t) => {
      planet.rotation.y = t * 0.02
      clouds.rotation.y = t * 0.03
      moon.position.set(Math.cos(t * 0.07) * 6.5, Math.sin(t * 0.07) * 1.2, Math.sin(t * 0.07) * 6.5)
      ring.rotation.y = t * 0.01
    },
    dispose: () => disposeAll(g)
  }
}

/** Harita: yükseklikten metre ölçeğinde arazi, deniz, hikâye noktaları ışık sütunu olarak */
function mapSet(time: Time, accent: THREE.Color, mi: MapInput): SetHandle {
  const { map, res, h } = mi
  const g = new THREE.Group()
  const S = map.sizeM
  const zero = map.seaM ?? 0
  g.add(skyDome(S * 2.5, time))
  lights(g, time, [-0.4, 0.6, -0.3], S)
  if (time === 'night') g.add(stars(2000, S * 2.3, 9))
  const M = Math.min(257, res)
  const geo = new THREE.PlaneGeometry(S, S, M - 1, M - 1).rotateX(-Math.PI / 2)
  const pos = geo.attributes.position as THREE.BufferAttribute
  const colors = new Float32Array(pos.count * 3)
  const at = (x01: number, y01: number) => h[Math.round(Math.min(1, Math.max(0, y01)) * (res - 1)) * res + Math.round(Math.min(1, Math.max(0, x01)) * (res - 1))]
  const col = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const x01 = pos.getX(i) / S + 0.5
    const y01 = pos.getZ(i) / S + 0.5
    const v = at(x01, y01)
    const y = v * map.heightM - zero
    pos.setY(i, y)
    const slope = Math.abs(at(x01 + 1 / M, y01) - at(x01 - 1 / M, y01)) + Math.abs(at(x01, y01 + 1 / M) - at(x01, y01 - 1 / M))
    const steep = (slope * map.heightM) / ((2 * S) / M)
    const sr = THREE.SRGBColorSpace
    if (y < 1.5 && map.seaM !== undefined) col.setRGB(0.72, 0.66, 0.48, sr)
    else if (steep > 0.9) col.setRGB(0.4, 0.38, 0.36, sr)
    else if (v > 0.82) col.setRGB(0.9, 0.92, 0.95, sr)
    else if (v > 0.6) col.setRGB(0.38, 0.4, 0.3, sr)
    else col.setRGB(0.2 + v * 0.25, 0.34 + v * 0.12, 0.16, sr)
    colors.set([col.r, col.g, col.b], i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })))
  if (map.seaM !== undefined) {
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(S * 4, S * 4).rotateX(-Math.PI / 2), std(0x1f4f66, { roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.85 }))
    g.add(sea)
  }
  const beams: THREE.Mesh[] = []
  for (const p of map.pois) {
    if (!['spawn', 'story', 'breaking', 'boss', 'settlement', 'landmark'].includes(p.kind)) continue
    const y = at(p.x, p.y) * map.heightM - zero
    const color = p.kind === 'breaking' ? 0xff4060 : p.kind === 'spawn' ? 0x4ade80 : p.kind === 'boss' ? 0xff8a3a : accent.getHex()
    const hgt = S * (p.kind === 'breaking' ? 0.12 : 0.06)
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(S * 0.0016, S * 0.004, hgt, 12, 1, true), glow(color, 0.45))
    beam.position.set((p.x - 0.5) * S, y + hgt / 2, (p.y - 0.5) * S)
    g.add(beam)
    beams.push(beam)
  }
  return {
    group: g,
    far: S * 6,
    tick: (t) => beams.forEach((b, i) => ((b.material as THREE.MeshBasicMaterial).opacity = 0.32 + Math.sin(t * 2 + i) * 0.12)),
    dispose: () => disposeAll(g)
  }
}

export function buildSet(scene: Pick<MenuScene, 'set' | 'time'>, accentHex: string, map?: MapInput | null): SetHandle {
  const accent = new THREE.Color(accentHex || '#ff7a2a')
  if (scene.set === 'map' && map) return mapSet(scene.time, accent, map)
  if (scene.set === 'campfire') return campfire(scene.time, accent)
  if (scene.set === 'hall') return hall(scene.time, accent)
  if (scene.set === 'orbit') return orbit(scene.time, accent)
  return hangar(scene.time, accent)
}

export function fogFor(scene: Pick<MenuScene, 'set' | 'time'>, far: number): THREE.Fog | null {
  if (scene.set === 'orbit') return null
  if (scene.set === 'hangar') return new THREE.Fog(0x0a0c10, far * 0.15, far * 0.6)
  if (scene.set === 'hall') return new THREE.Fog(0x120e0c, far * 0.12, far * 0.5)
  return new THREE.Fog(SKY[scene.time].fog, far * 0.08, far * 0.55)
}
