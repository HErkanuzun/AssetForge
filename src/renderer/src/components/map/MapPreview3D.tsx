// SPDX-License-Identifier: AGPL-3.0-only
// Harita Masası 3B önizleme: arazi (≤257² ağ, harita görüntüsü doku olarak), deniz düzlemi ve önemli noktalar
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { WorldMap } from '../../../../shared/types'
import { planetLiquid } from '../../../../shared/planetModel'
import { POI_KINDS } from '../../../../shared/worldMap'
import { downsample, lakeCells, sampleHeight, type HeightGrid } from '../../../../shared/mapRaster'
import { makeRenderer, NoWebGL } from '../webgl'

const MESH = 257

export function MapPreview3D(props: { map: WorldMap; grid: HeightGrid; image: HTMLCanvasElement | null; version: number; height?: number }) {
  const host = useRef<HTMLDivElement>(null)
  const api = useRef<{ update: (map: WorldMap, g: HeightGrid, image: HTMLCanvasElement | null) => void } | null>(null)
  const [noGl, setNoGl] = useState(false)
  const h = props.height ?? 420

  useEffect(() => {
    const el = host.current!
    const renderer = makeRenderer({ antialias: true })
    if (!renderer) {
      setNoGl(true)
      return
    }
    renderer.setPixelRatio(window.devicePixelRatio)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    el.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x0e1116)
    scene.fog = new THREE.Fog(0x0e1116, 3, 9)
    const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 50)
    camera.position.set(0, 1, 1.45)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.maxPolarAngle = Math.PI * 0.49
    controls.minDistance = 0.3
    controls.maxDistance = 5
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3020, 1.1))
    const sun = new THREE.DirectionalLight(0xfff0dc, 2.2)
    sun.position.set(-2, 3, -1.5)
    scene.add(sun)

    const geo = new THREE.PlaneGeometry(1, 1, MESH - 1, MESH - 1)
    geo.rotateX(-Math.PI / 2)
    // harita boyanana kadar arazi siyah değil, gri görünür
    const blank = document.createElement('canvas')
    const bx = blank.getContext('2d')!
    bx.fillStyle = '#7d8078'
    bx.fillRect(0, 0, blank.width, blank.height)
    const tex = new THREE.CanvasTexture(blank)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0 })
    const terrain = new THREE.Mesh(geo, mat)
    scene.add(terrain)
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1c4a5c, transparent: true, opacity: 0.72, roughness: 0.1 }))
    scene.add(sea)
    const pins = new THREE.Group()
    scene.add(pins)

    api.current = {
      update(map, g, image) {
        const mesh = g.res > MESH ? downsample(g, MESH) : g.res === MESH ? { res: g.res, h: g.h.slice() } : null
        // göller: su altındaki köşeler su yüzeyine çekilir; rengi doku zaten veriyor
        if (mesh) for (const l of map.lakes) for (const i of lakeCells(mesh, l.x, l.y, l.level, map.heightM)) mesh.h[i] = l.level / map.heightM
        const vScale = map.heightM / map.sizeM
        const pos = geo.attributes.position as THREE.BufferAttribute
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i) + 0.5
          const z = pos.getZ(i) + 0.5
          const hv = mesh ? mesh.h[Math.round(z * (MESH - 1)) * MESH + Math.round(x * (MESH - 1))] : sampleHeight(g, x, z)
          pos.setY(i, hv * vScale)
        }
        pos.needsUpdate = true
        geo.computeVertexNormals()
        if (image) {
          // boyutu değişen doku aynı GPU belleğine yazılamaz (siyah kalır): eskisi bırakılır, yeniden yüklenir
          if (tex.image !== image) tex.dispose()
          tex.image = image
          tex.needsUpdate = true
        }
        sea.visible = map.seaM !== undefined
        const liquid = planetLiquid(map.planet)?.deep
        sea.material.color.setStyle(liquid ? `rgb(${liquid.join(',')})` : '#1c4a5c')
        sea.material.opacity = liquid ? 0.9 : 0.72
        sea.position.y = ((map.seaM ?? 0) / map.sizeM) * 1
        pins.clear()
        for (const p of map.pois) {
          const y = sampleHeight(g, p.x, p.y) * vScale
          const c = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.04, 8).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: POI_KINDS[p.kind].color }))
          c.position.set(p.x - 0.5, y + 0.025, p.y - 0.5)
          pins.add(c)
        }
      }
    }

    let raf = 0
    const resize = () => {
      const w = el.clientWidth
      const hh = el.clientHeight
      renderer.setSize(w, hh, false)
      camera.aspect = w / Math.max(1, hh)
      camera.updateProjectionMatrix()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    resize()
    const loop = () => {
      raf = requestAnimationFrame(loop)
      controls.update()
      renderer.render(scene, camera)
    }
    loop()
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      controls.dispose()
      geo.dispose()
      mat.dispose()
      tex.dispose()
      renderer.dispose()
      el.removeChild(renderer.domElement)
      api.current = null
    }
  }, [])

  useEffect(() => {
    api.current?.update(props.map, props.grid, props.image)
  }, [props.map, props.grid, props.image, props.version])

  if (noGl) return <NoWebGL height={h} />
  return <div ref={host} className="map-3d" style={{ height: h }} />
}
