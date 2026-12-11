// SPDX-License-Identifier: AGPL-3.0-only
// Doku Laboratuvarı 3B önizleme: küre, küp ya da zemin üzerinde PBR malzeme (renk, normal, ORM, yükseklik)
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { TexMap } from '../../../../shared/texture'
import { watchAmbient } from '../ambient'
import { makeRenderer, NoWebGL } from '../webgl'

export type TexShape = 'sphere' | 'cube' | 'plane'

export function TexPreview3D(props: { canvases: Record<TexMap, HTMLCanvasElement>; version: number; shape: TexShape; normalGl: boolean; height?: number }) {
  const host = useRef<HTMLDivElement>(null)
  const api = useRef<{ refresh: () => void; shape: (s: TexShape) => void; flip: (gl: boolean) => void } | null>(null)
  const h = props.height ?? 340
  const [noGl, setNoGl] = useState(false)

  useEffect(() => {
    const el = host.current!
    const renderer = makeRenderer({ antialias: true, alpha: true })
    if (!renderer) {
      setNoGl(true)
      return
    }
    renderer.setPixelRatio(window.devicePixelRatio)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    el.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(renderer)
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = env
    scene.environmentIntensity = 0.55
    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50)
    camera.position.set(0, 0.65, 4.8)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.enablePan = false
    controls.minDistance = 2
    controls.maxDistance = 8
    controls.autoRotateSpeed = 0.8
    // Kendiliğinden dönüş: kullanıcı tutunca kapanır; bakılmıyorken (odak yok, ekranda değil, 1 dk girdi yok) durur
    let spin = true
    let looking = true
    const syncSpin = (): void => {
      controls.autoRotate = spin && looking
    }
    syncSpin()
    controls.addEventListener('start', () => ((spin = false), syncSpin()))
    const key = new THREE.DirectionalLight(0xfff1e0, 2.6)
    key.position.set(3, 4, 3)
    scene.add(key)
    const rim = new THREE.DirectionalLight(0x9fb7ff, 1.1)
    rim.position.set(-4, 1, -3)
    scene.add(rim)

    const tex = (c: HTMLCanvasElement, color: boolean) => {
      const t = new THREE.CanvasTexture(c)
      t.wrapS = THREE.RepeatWrapping
      t.wrapT = THREE.RepeatWrapping
      t.anisotropy = 8
      t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace
      return t
    }
    const c = props.canvases
    const maps = { BaseColor: tex(c.BaseColor, true), Normal: tex(c.Normal, false), ORM: tex(c.ORM, false), Height: tex(c.Height, false) }
    const mat = new THREE.MeshStandardMaterial({
      map: maps.BaseColor,
      normalMap: maps.Normal,
      aoMap: maps.ORM,
      roughnessMap: maps.ORM,
      metalnessMap: maps.ORM,
      roughness: 1,
      metalness: 1,
      displacementMap: maps.Height
    })
    let mesh: THREE.Mesh | null = null
    // İsteğe bağlı çizim (ModelViewer gibi): yalnız kamera, boyut, şekil ya da doku değişince çizilir
    // Sahne durulunca döngü tamamen kapanır (boştayken kare istenmez); ilk değişiklikte invalidate yeniden açar.
    let dirty = true
    let looping = false
    let stopped = false
    const frame = (): void => {
      if (!controls.update() && !dirty) {
        renderer.setAnimationLoop(null)
        looping = false
        return
      }
      dirty = false
      renderer.render(scene, camera)
    }
    const invalidate = (): void => {
      dirty = true
      if (looping || stopped) return
      looping = true
      renderer.setAnimationLoop(frame)
    }
    controls.addEventListener('change', invalidate)
    const setShape = (s: TexShape) => {
      if (mesh) {
        scene.remove(mesh)
        mesh.geometry.dispose()
      }
      let g: THREE.BufferGeometry
      let rep: [number, number]
      if (s === 'sphere') {
        g = new THREE.SphereGeometry(1, 256, 128)
        rep = [3, 1.5]
        mat.displacementScale = 0.035
        mat.displacementBias = -0.0175
      } else if (s === 'cube') {
        g = new THREE.BoxGeometry(1.5, 1.5, 1.5)
        rep = [1, 1]
        mat.displacementScale = 0
        mat.displacementBias = 0
      } else {
        g = new THREE.PlaneGeometry(3.2, 3.2, 320, 320)
        g.rotateX(-Math.PI / 2)
        rep = [2, 2]
        mat.displacementScale = 0.03
        mat.displacementBias = -0.015
      }
      for (const t of Object.values(maps)) t.repeat.set(rep[0], rep[1])
      mesh = new THREE.Mesh(g, mat)
      if (s === 'plane') mesh.position.y = -0.4
      if (s === 'cube') mesh.rotation.set(0.35, 0.6, 0)
      scene.add(mesh)
      // Küre / küp biraz uzakta ve kadrajın altına yakın: üstteki görünüm sekmeleri nesnenin tepesini örtmesin
      camera.position.set(0, s === 'plane' ? 2.4 : 0.65, s === 'plane' ? 3.4 : 4.8)
      controls.target.set(0, s === 'plane' ? -0.4 : 0.12, 0)
      invalidate()
    }
    api.current = {
      refresh: () => {
        for (const t of Object.values(maps)) t.needsUpdate = true
        invalidate()
      },
      shape: setShape,
      flip: (gl) => {
        mat.normalScale.set(1, gl ? 1 : -1)
        invalidate()
      }
    }

    const resize = () => {
      const w = el.clientWidth
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      invalidate()
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    const unwatch = watchAmbient(el, (on) => {
      looking = on
      syncSpin()
      invalidate()
    })
    invalidate()
    return () => {
      ro.disconnect()
      unwatch()
      stopped = true
      renderer.setAnimationLoop(null)
      controls.removeEventListener('change', invalidate)
      controls.dispose()
      mesh?.geometry.dispose()
      mat.dispose()
      for (const t of Object.values(maps)) t.dispose()
      env.dispose()
      pmrem.dispose()
      renderer.dispose()
      el.removeChild(renderer.domElement)
      api.current = null
    }
  }, [props.canvases, h])

  useEffect(() => {
    api.current?.shape(props.shape)
  }, [props.shape, props.canvases, h])
  useEffect(() => {
    api.current?.flip(props.normalGl)
  }, [props.normalGl, props.canvases, h])
  useEffect(() => {
    api.current?.refresh()
  }, [props.version])

  return (
    <div ref={host} className="tx-3d" style={{ height: h }}>
      {noGl && <NoWebGL height={h} />}
    </div>
  )
}
