// SPDX-License-Identifier: AGPL-3.0-only
// Model önizleyici: GLB/GLTF/FBX/OBJ, yörünge kamera, tel kafes, UCX çarpışma parçaları ve gerçek ölçü ızgarası
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

import { L, locale } from '../../../shared/i18n'
import { makeRenderer, NoWebGL } from './webgl'
type View = 'lit' | 'wire' | 'normals'

export interface ModelInfo {
  tris: number
  meshes: number
  collision: number
  size: [number, number, number]
}

export function loadModel(url: string, ext: string): Promise<THREE.Object3D> {
  if (ext === 'fbx') return new FBXLoader().loadAsync(url)
  if (ext === 'obj') return new OBJLoader().loadAsync(url)
  return new GLTFLoader().loadAsync(url).then((g) => g.scene)
}

export default function ModelViewer({ url, file, height = 320 }: { url: string; file: string; height?: number }) {
  const host = useRef<HTMLDivElement>(null)
  const apply = useRef<((view: View, ucx: boolean) => void) | null>(null)
  const [view, setView] = useState<View>('lit')
  const [showUcx, setShowUcx] = useState(true)
  const [info, setInfo] = useState<ModelInfo | null>(null)
  const [err, setErr] = useState('')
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
    el.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 1000)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    // İsteğe bağlı çizim: sahne yalnız bir şey değişince çizilir (kamera, boyut, model, görünüm). Eskiden duran bir
    // model de saniyede 60 kez çiziliyordu. Sönümlü dönüşte update() kamera durulana dek true döner.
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
    scene.add(new THREE.HemisphereLight(0xffffff, 0x30343f, 1.4))
    const key = new THREE.DirectionalLight(0xffffff, 2.4)
    key.position.set(3, 6, 4)
    scene.add(key)
    const fill = new THREE.DirectionalLight(0x9fb7ff, 0.8)
    fill.position.set(-4, 2, -3)
    scene.add(fill)
    let disposed = false
    const mats = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>()

    const ext = (file.split('.').pop() || 'glb').toLowerCase()
    loadModel(url, ext)
      .then((root) => {
        if (disposed) return
        // FBX santimetre gelebilir: ölçüyü metre gibi göstermek için Blender çıktısında birim 1 m'dir
        const ucx: THREE.Object3D[] = []
        let tris = 0
        let meshes = 0
        root.traverse((o) => {
          const m = o as THREE.Mesh
          if (!m.isMesh) return
          if (/^UCX_/i.test(m.name)) {
            m.material = new THREE.MeshBasicMaterial({ color: 0x22d3ee, wireframe: true, transparent: true, opacity: 0.7 })
            ucx.push(m)
            return
          }
          meshes++
          const g = m.geometry as THREE.BufferGeometry
          tris += g.index ? g.index.count / 3 : (g.attributes.position?.count ?? 0) / 3
          mats.set(m, m.material)
        })
        const wire = new THREE.MeshBasicMaterial({ color: 0xe5e7eb, wireframe: true })
        const normals = new THREE.MeshNormalMaterial()
        apply.current = (v, showCollision) => {
          for (const [m, orig] of mats) m.material = v === 'lit' ? orig : v === 'wire' ? wire : normals
          for (const u of ucx) u.visible = showCollision
          invalidate()
        }
        scene.add(root)
        const box = new THREE.Box3()
        root.traverse((o) => {
          if ((o as THREE.Mesh).isMesh && !/^UCX_/i.test(o.name)) box.expandByObject(o)
        })
        const size = box.getSize(new THREE.Vector3())
        const center = box.getCenter(new THREE.Vector3())
        const radius = Math.max(size.length() / 2, 0.01)
        const grid = new THREE.GridHelper(Math.max(2, Math.ceil(radius * 4)), Math.max(2, Math.ceil(radius * 4)), 0xff6a2b, 0x2a2f3d)
        grid.position.y = box.min.y
        scene.add(grid)
        controls.target.copy(center)
        camera.position.copy(center).add(new THREE.Vector3(1, 0.6, 1.3).normalize().multiplyScalar(radius * 3))
        camera.near = radius / 100
        camera.far = radius * 100
        camera.updateProjectionMatrix()
        invalidate()
        setInfo({ tris: Math.round(tris), meshes, collision: ucx.length, size: [size.x, size.y, size.z].map((v) => Math.round(v * 100) / 100) as [number, number, number] })
      })
      .catch((e: Error) => setErr(e.message || L('Model okunamadı', 'Could not read the model', '无法读取模型')))

    const resize = () => {
      const w = el.clientWidth
      renderer.setSize(w, height)
      camera.aspect = w / height
      camera.updateProjectionMatrix()
      invalidate()
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(el)
    invalidate()
    return () => {
      disposed = true
      ro.disconnect()
      stopped = true
      renderer.setAnimationLoop(null)
      controls.removeEventListener('change', invalidate)
      controls.dispose()
      renderer.dispose()
      el.removeChild(renderer.domElement)
      apply.current = null
    }
  }, [url, file, height])

  useEffect(() => {
    apply.current?.(view, showUcx)
  }, [view, showUcx, info])

  return (
    <div className="model-viewer">
      <div style={{ position: 'relative' }}>
        <div ref={host} style={{ height, borderRadius: 10, overflow: 'hidden', background: 'radial-gradient(circle at 50% 40%, #1d2130, #0b0d13)' }}>
          {noGl && <NoWebGL height={height} compact />}
        </div>
        {!info && !err && !noGl && (
          <div className="mv-loading" role="status">
            <span className="spinner" /> {L('Model yükleniyor…', 'Loading the model…', '正在加载模型…')}
          </div>
        )}
      </div>
      <div className="row wrap small" style={{ gap: 8, marginTop: 6, alignItems: 'center' }}>
        <div className="seg">
          {(['lit', 'wire', 'normals'] as View[]).map((v) => (
            <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
              {{ lit: L('Dokulu', 'Textured', '带纹理'), wire: L('Tel kafes', 'Wireframe', '线框'), normals: L('Normaller', 'Normals', '法线') }[v]}
            </button>
          ))}
        </div>
        {info && info.collision > 0 && (
          <label className="row" style={{ gap: 4 }}>
            <input type="checkbox" checked={showUcx} onChange={(e) => setShowUcx(e.target.checked)} /> {L('Çarpışma', 'Collision', '碰撞')} ({info.collision})
          </label>
        )}
        {info && (
          <span className="muted">
            {info.tris.toLocaleString(locale())} {L('üçgen', 'tris', '个三角形')} · {info.meshes} {L('mesh ·', 'meshes ·', '个网格体 ·')} {info.size.join(' × ')}
          </span>
        )}
        {err && <span style={{ color: 'var(--err, #f87171)' }}>{err}</span>}
      </div>
    </div>
  )
}
